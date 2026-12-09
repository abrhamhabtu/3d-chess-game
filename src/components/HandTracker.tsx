import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Camera, FlipHorizontal2, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { OneEuroFilter } from '../utils/oneEuroFilter';

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Comfortable active-zone margins inside camera frame so all 64 squares are effortless to reach
const ZONE_MIN = 0.14;
const ZONE_MAX = 0.86;

// Precision pinch state machine tuning:
// - Requires 2 consecutive frames of thumb+index actually touching to pick up
// - Requires 3 consecutive frames clearly opened (wide hysteresis) to release
// - Holds piece for up to 280ms if hand detection flickers briefly while moving fast
const ENGAGE_CONFIRM_FRAMES = 2;
const RELEASE_CONFIRM_FRAMES = 3;
const RELEASE_HYSTERESIS = 0.16;
const LOST_HAND_GRACE_MS = 280;

function mapToActiveZone(val: number): number {
  const mapped = (val - ZONE_MIN) / (ZONE_MAX - ZONE_MIN);
  return Math.max(0, Math.min(1, mapped));
}

const HandTracker: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const handMirror = useGameStore((s) => s.handMirror);
  const pinchSensitivity = useGameStore((s) => s.pinchSensitivity);
  const handTrackerStatus = useGameStore((s) => s.handTrackerStatus);
  const handTrackerError = useGameStore((s) => s.handTrackerError);
  const handFps = useGameStore((s) => s.handFps);
  const handDelegate = useGameStore((s) => s.handDelegate);
  const hoveredSquare = useGameStore((s) => s.hoveredSquare);
  const selectedSquare = useGameStore((s) => s.selectedSquare);
  const setHandMirror = useGameStore((s) => s.setHandMirror);
  const setPinchSensitivity = useGameStore((s) => s.setPinchSensitivity);
  const setHandTrackingEnabled = useGameStore((s) => s.setHandTrackingEnabled);

  useEffect(() => {
    let cancelled = false;
    let landmarker: HandLandmarker | null = null;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const filterX = new OneEuroFilter(1.5, 0.06, 1.0);
    const filterY = new OneEuroFilter(1.5, 0.06, 1.0);
    const filterRatio = new OneEuroFilter(3.0, 0.1, 1.0);

    let isPinchingState = false;
    let engageFrames = 0;
    let releaseFrames = 0;
    let lastHandSeenMs = 0;
    let lastVideoTime = -1;
    let frameCount = 0;
    let lastFpsStamp = performance.now();

    const { setHandCursor, setHandTrackerMeta } = useGameStore.getState();

    async function init() {
      setHandTrackerMeta({ status: 'loading', error: null });

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable in this browser context (requires HTTPS or localhost).');
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        let vision;
        try {
          vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        } catch {
          vision = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
          );
        }

        if (cancelled) return;

        let activeDelegate: 'GPU' | 'CPU' = 'GPU';
        try {
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.6,
          });
        } catch {
          activeDelegate = 'CPU';
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.6,
          });
        }

        if (cancelled) {
          landmarker.close();
          return;
        }

        setHandTrackerMeta({ status: 'ready', delegate: activeDelegate, error: null });

        const detectLoop = (nowMs: number) => {
          if (cancelled) return;
          rafId = requestAnimationFrame(detectLoop);

          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (!v || !canvas || !landmarker || v.readyState < 2) return;

          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const { handMirror: mirrored, pinchSensitivity: engageThreshold } = useGameStore.getState();

          if (v.currentTime !== lastVideoTime) {
            lastVideoTime = v.currentTime;
            frameCount++;
            if (nowMs - lastFpsStamp >= 700) {
              const fps = Math.round((frameCount * 1000) / (nowMs - lastFpsStamp));
              useGameStore.getState().setHandTrackerMeta({ fps });
              frameCount = 0;
              lastFpsStamp = nowMs;
            }

            const result = landmarker.detectForVideo(v, nowMs);

            ctx.save();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (mirrored) {
              ctx.translate(canvas.width, 0);
              ctx.scale(-1, 1);
            }
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            ctx.restore();

            ctx.fillStyle = 'rgba(7, 10, 18, 0.22)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Active tracking zone frame
            const zx = ZONE_MIN * canvas.width;
            const zy = ZONE_MIN * canvas.height;
            const zw = (ZONE_MAX - ZONE_MIN) * canvas.width;
            const zh = (ZONE_MAX - ZONE_MIN) * canvas.height;
            ctx.strokeStyle = isPinchingState
              ? 'rgba(52, 211, 153, 0.48)'
              : 'rgba(251, 191, 36, 0.28)';
            ctx.lineWidth = isPinchingState ? 2 : 1.5;
            ctx.setLineDash([6, 6]);
            ctx.strokeRect(zx, zy, zw, zh);
            ctx.setLineDash([]);

            if (result.landmarks && result.landmarks.length > 0) {
              lastHandSeenMs = nowMs;
              const lm: NormalizedLandmark[] = result.landmarks[0];
              const confidence = result.handednesses?.[0]?.[0]?.score ?? 0.9;

              const wrist = lm[0];
              const thumbTip = lm[4];
              const indexMcp = lm[5];
              const indexTip = lm[8];
              const middleMcp = lm[9];
              const pinkyMcp = lm[17];

              // Robust 2D palm scale (immune to noisy MediaPipe Z depth and hand pitch)
              const aspect = canvas.width / canvas.height;
              const dist2D = (a: NormalizedLandmark, b: NormalizedLandmark) =>
                Math.hypot((a.x - b.x) * aspect, a.y - b.y);

              const palmLength = dist2D(wrist, middleMcp);
              const palmWidth = dist2D(indexMcp, pinkyMcp) * 1.25;
              const palmScale = Math.max(0.06, palmLength, palmWidth);

              const rawPinchDist = dist2D(thumbTip, indexTip);
              const tSec = nowMs * 0.001;
              const pinchRatio = filterRatio.filter(rawPinchDist / palmScale, tSec);

              const releaseThreshold = engageThreshold + RELEASE_HYSTERESIS;

              // Precision debounced pinch state machine:
              // Never picks up on hover; never drops until fingers clearly separate.
              if (!isPinchingState) {
                if (pinchRatio < engageThreshold) {
                  engageFrames++;
                  if (engageFrames >= ENGAGE_CONFIRM_FRAMES) {
                    isPinchingState = true;
                    engageFrames = 0;
                    releaseFrames = 0;
                  }
                } else {
                  engageFrames = 0;
                }
              } else {
                if (pinchRatio > releaseThreshold) {
                  releaseFrames++;
                  if (releaseFrames >= RELEASE_CONFIRM_FRAMES) {
                    isPinchingState = false;
                    releaseFrames = 0;
                    engageFrames = 0;
                  }
                } else {
                  releaseFrames = 0;
                }
              }

              // Track index tip while hovering; lock to thumb+index midpoint while pinched
              const anchorX = isPinchingState ? (indexTip.x + thumbTip.x) * 0.5 : indexTip.x;
              const anchorY = isPinchingState ? (indexTip.y + thumbTip.y) * 0.5 : indexTip.y;
              const orientedX = mirrored ? 1 - anchorX : anchorX;

              const zoneX = mapToActiveZone(orientedX);
              const zoneY = mapToActiveZone(anchorY);

              const smoothX = filterX.filter(zoneX, tSec);
              const smoothY = filterY.filter(zoneY, tSec);

              setHandCursor({
                x: smoothX,
                y: smoothY,
                pinchRatio,
                isPinching: isPinchingState,
                confidence,
              });

              if (useGameStore.getState().handTrackerStatus !== 'tracking') {
                setHandTrackerMeta({ status: 'tracking' });
              }

              const toCanvas = (p: NormalizedLandmark) => ({
                x: (mirrored ? 1 - p.x : p.x) * canvas.width,
                y: p.y * canvas.height,
              });

              // Draw skeleton
              ctx.lineWidth = 2.2;
              ctx.strokeStyle = isPinchingState
                ? 'rgba(52, 211, 153, 0.9)'
                : 'rgba(56, 189, 248, 0.75)';
              for (const [a, b] of HAND_CONNECTIONS) {
                const pa = toCanvas(lm[a]);
                const pb = toCanvas(lm[b]);
                ctx.beginPath();
                ctx.moveTo(pa.x, pa.y);
                ctx.lineTo(pb.x, pb.y);
                ctx.stroke();
              }

              // Draw landmarks
              for (let i = 0; i < lm.length; i++) {
                const pt = toCanvas(lm[i]);
                const isKey = i === 4 || i === 8;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, isKey ? 6 : 2.6, 0, Math.PI * 2);
                ctx.fillStyle = isKey
                  ? isPinchingState
                    ? '#34d399'
                    : '#fbbf24'
                  : 'rgba(255, 255, 255, 0.85)';
                ctx.fill();
              }

              // Pinch connector & contact ring between thumb and index
              const pThumb = toCanvas(thumbTip);
              const pIndex = toCanvas(indexTip);
              const midX = (pThumb.x + pIndex.x) * 0.5;
              const midY = (pThumb.y + pIndex.y) * 0.5;

              ctx.beginPath();
              ctx.moveTo(pThumb.x, pThumb.y);
              ctx.lineTo(pIndex.x, pIndex.y);
              ctx.strokeStyle = isPinchingState ? '#34d399' : 'rgba(251, 191, 36, 0.75)';
              ctx.lineWidth = isPinchingState ? 4 : 2;
              ctx.stroke();

              // Solid emerald lock ring when pinched; subtle progress arc as fingers approach
              const closeness = Math.max(0, Math.min(1, 1 - (pinchRatio - engageThreshold) / 0.45));
              ctx.beginPath();
              ctx.arc(
                midX,
                midY,
                isPinchingState ? 16 : 12,
                -Math.PI / 2,
                -Math.PI / 2 + Math.PI * 2 * (isPinchingState ? 1 : closeness)
              );
              ctx.strokeStyle = isPinchingState ? '#34d399' : '#38bdf8';
              ctx.lineWidth = isPinchingState ? 3.5 : 2.5;
              ctx.stroke();

              // Compact live pinch meter bar at top of camera feed
              const barW = 140;
              const barH = 6;
              const barX = 12;
              const barY = 12;
              ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
              ctx.fillRect(barX, barY, barW, barH);
              const fillFrac = Math.max(0, Math.min(1, 1 - pinchRatio / 0.75));
              ctx.fillStyle = isPinchingState ? '#34d399' : '#38bdf8';
              ctx.fillRect(barX, barY, barW * fillFrac, barH);
              // Threshold tick mark
              const threshX = barX + barW * Math.max(0, Math.min(1, 1 - engageThreshold / 0.75));
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(threshX - 1, barY - 2, 2, barH + 4);
            } else {
              // Grace period: if hand flickers out briefly while pinching, keep holding!
              if (isPinchingState && nowMs - lastHandSeenMs < LOST_HAND_GRACE_MS) {
                return;
              }
              isPinchingState = false;
              engageFrames = 0;
              releaseFrames = 0;
              filterX.reset();
              filterY.reset();
              filterRatio.reset();
              setHandCursor(null);
              if (useGameStore.getState().handTrackerStatus === 'tracking') {
                setHandTrackerMeta({ status: 'ready' });
              }
            }
          }
        };

        rafId = requestAnimationFrame(detectLoop);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow webcam access in your browser bar and click Retry.'
              : err.name === 'NotFoundError'
                ? 'No camera detected on this device.'
                : err.message
            : 'Unable to initialize hand tracking.';
        setHandTrackerMeta({ status: 'error', error: msg });
      }
    }

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (landmarker) {
        try {
          landmarker.close();
        } catch {
          // ignore
        }
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      setHandCursor(null);
    };
  }, [retryTick]);

  return (
    <div className="glass-panel rounded-2xl overflow-hidden w-72 sm:w-80 shadow-2xl border border-white/10">
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-black/30">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              handTrackerStatus === 'tracking'
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : handTrackerStatus === 'ready'
                  ? 'bg-amber-400'
                  : handTrackerStatus === 'error'
                    ? 'bg-rose-500'
                    : 'bg-sky-400 animate-pulse'
            }`}
          />
          <span className="text-xs font-semibold tracking-wide text-slate-100">
            SPATIAL HAND TRACKING
          </span>
        </div>

        <div className="flex items-center gap-1">
          {handDelegate && (
            <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/20">
              {handDelegate} {handFps > 0 ? `${handFps}fps` : ''}
            </span>
          )}
          <button
            onClick={() => setHandMirror(!handMirror)}
            title="Mirror Camera"
            className={`p-1 rounded-lg transition-colors ${
              handMirror ? 'text-amber-300 bg-amber-400/10' : 'text-slate-400 hover:text-white'
            }`}
          >
            <FlipHorizontal2 size={14} />
          </button>
          <button
            onClick={() => setShowSettings((v) => !v)}
            title="Calibration"
            className={`p-1 rounded-lg transition-colors ${
              showSettings ? 'text-amber-300 bg-amber-400/10' : 'text-slate-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={14} />
          </button>
          <button
            onClick={() => setHandTrackingEnabled(false)}
            title="Disable Camera"
            className="p-1 rounded-lg text-slate-400 hover:text-rose-400 transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Camera Viewport */}
      <div className="relative aspect-[4/3] bg-slate-950">
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover opacity-0 pointer-events-none"
          playsInline
          muted
        />
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          className="w-full h-full object-cover block"
        />

        {(handTrackerStatus === 'loading' || handTrackerStatus === 'error') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-slate-950/85 backdrop-blur-sm">
            {handTrackerStatus === 'loading' ? (
              <>
                <div className="w-8 h-8 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin mb-3" />
                <p className="text-xs font-medium text-slate-200">Loading MediaPipe Hand Engine…</p>
                <p className="text-[11px] text-slate-400 mt-1">Allow camera access when prompted</p>
              </>
            ) : (
              <>
                <Camera className="text-rose-400 mb-2" size={24} />
                <p className="text-xs text-rose-200 mb-3 leading-relaxed">{handTrackerError}</p>
                <button
                  onClick={() => setRetryTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-xs font-medium transition-colors"
                >
                  <RefreshCw size={12} />
                  Retry Camera
                </button>
              </>
            )}
          </div>
        )}

        {handTrackerStatus === 'tracking' && (
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
            <div className="px-2 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-white/10 text-[11px] font-mono-code text-slate-200 flex items-center gap-1.5">
              <span className="text-slate-400">SQ</span>
              <span className="text-amber-300 font-semibold uppercase">{hoveredSquare ?? '--'}</span>
            </div>
            <div
              className={`px-2 py-1 rounded-lg backdrop-blur-md border text-[11px] font-medium ${
                selectedSquare
                  ? 'bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
                  : 'bg-black/65 border-white/10 text-slate-300'
              }`}
            >
              {selectedSquare ? `HOLDING ${selectedSquare.toUpperCase()}` : 'HOVER — Touch fingers to grab'}
            </div>
          </div>
        )}

        {handTrackerStatus === 'ready' && (
          <div className="absolute bottom-2 inset-x-2 text-center pointer-events-none">
            <span className="inline-block px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-white/10 text-[11px] text-amber-200">
              Raise your hand inside the gold frame
            </span>
          </div>
        )}
      </div>

      {showSettings && (
        <div className="px-3 py-2.5 bg-black/40 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Pinch Contact Threshold</span>
            <span className="font-mono-code text-amber-300">{Math.round(pinchSensitivity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.16}
            max={0.38}
            step={0.01}
            value={pinchSensitivity}
            onChange={(e) => setPinchSensitivity(parseFloat(e.target.value))}
            className="w-full accent-amber-400 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
          />
          <p className="text-[10px] text-slate-400 leading-snug">
            Lower = fingers must touch tightly before grabbing. Once grabbed, the piece stays held until you clearly open your fingers.
          </p>
        </div>
      )}
    </div>
  );
};

export default HandTracker;

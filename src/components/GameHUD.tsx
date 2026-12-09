import React, { useEffect, useState } from 'react';
import {
  Bot,
  Camera,
  Crosshair,
  Crown,
  GraduationCap,
  Hand,
  HelpCircle,
  History,
  Lightbulb,
  Palette,
  Redo2,
  RotateCcw,
  Settings2,
  Sparkles,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PieceSymbol } from 'chess.js';
import { BoardTheme, CameraPreset, useGameStore } from '../store/useGameStore';
import { MoveGrade } from '../engine/chessAI';
import HandTracker from './HandTracker';

const PIECE_UNICODE: Record<PieceSymbol, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

const PIECE_POINTS: Record<PieceSymbol, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
  k: 0,
};

const THEMES: { id: BoardTheme; label: string; dot: string }[] = [
  { id: 'obsidian-gold', label: 'Obsidian Gold', dot: 'bg-amber-400' },
  { id: 'emerald-marble', label: 'Emerald Marble', dot: 'bg-emerald-400' },
  { id: 'midnight-cyan', label: 'Cyber Slate', dot: 'bg-sky-400' },
];

const GRADE_STYLES: Record<MoveGrade, { label: string; badge: string }> = {
  best: {
    label: 'Best Move',
    badge: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
  },
  good: {
    label: 'Good Move',
    badge: 'bg-sky-500/20 border-sky-400/40 text-sky-200',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    badge: 'bg-amber-500/20 border-amber-400/40 text-amber-200',
  },
  mistake: {
    label: 'Mistake',
    badge: 'bg-orange-500/20 border-orange-400/40 text-orange-200',
  },
  blunder: {
    label: 'Blunder',
    badge: 'bg-rose-500/25 border-rose-400/50 text-rose-200',
  },
};

const GameHUD: React.FC = () => {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const chess = useGameStore((s) => s.chess);
  const turn = useGameStore((s) => s.turn);
  const moveHistory = useGameStore((s) => s.moveHistory);
  const historyIndex = useGameStore((s) => s.historyIndex);
  const capturedByWhite = useGameStore((s) => s.capturedByWhite);
  const capturedByBlack = useGameStore((s) => s.capturedByBlack);
  const gameMode = useGameStore((s) => s.gameMode);
  const aiDifficulty = useGameStore((s) => s.aiDifficulty);
  const isAiThinking = useGameStore((s) => s.isAiThinking);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const boardTheme = useGameStore((s) => s.boardTheme);
  const cameraPreset = useGameStore((s) => s.cameraPreset);
  const cameraOffCenter = useGameStore((s) => s.cameraOffCenter);
  const handTrackingEnabled = useGameStore((s) => s.handTrackingEnabled);
  const cameraPipCorner = useGameStore((s) => s.cameraPipCorner);
  const pendingPromotion = useGameStore((s) => s.pendingPromotion);
  const coachMode = useGameStore((s) => s.coachMode);
  const evalCp = useGameStore((s) => s.evalCp);
  const lastAnalysis = useGameStore((s) => s.lastAnalysis);
  const hintArrow = useGameStore((s) => s.hintArrow);

  const undoMove = useGameStore((s) => s.undoMove);
  const redoMove = useGameStore((s) => s.redoMove);
  const jumpToHistory = useGameStore((s) => s.jumpToHistory);
  const resetGame = useGameStore((s) => s.resetGame);
  const setGameMode = useGameStore((s) => s.setGameMode);
  const setAiDifficulty = useGameStore((s) => s.setAiDifficulty);
  const setSoundEnabled = useGameStore((s) => s.setSoundEnabled);
  const setBoardTheme = useGameStore((s) => s.setBoardTheme);
  const setCameraPreset = useGameStore((s) => s.setCameraPreset);
  const recenterCamera = useGameStore((s) => s.recenterCamera);
  const setCoachMode = useGameStore((s) => s.setCoachMode);
  const requestHint = useGameStore((s) => s.requestHint);
  const clearHint = useGameStore((s) => s.clearHint);
  const setHandTrackingEnabled = useGameStore((s) => s.setHandTrackingEnabled);
  const confirmPromotion = useGameStore((s) => s.confirmPromotion);
  const cancelPromotion = useGameStore((s) => s.cancelPromotion);

  // Convenient keyboard shortcuts: Z = Undo, R = Recenter Camera, H = Hint
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.metaKey && !e.ctrlKey) {
        undoMove();
      } else if (key === 'r' && !e.metaKey && !e.ctrlKey) {
        recenterCamera();
      } else if (key === 'h') {
        requestHint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoMove, recenterCamera, requestHint]);

  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isDraw = chess.isDraw();
  const isCheck = chess.isCheck();
  const isGameOver = chess.isGameOver();

  const whiteMat = capturedByWhite.reduce((sum, p) => sum + PIECE_POINTS[p], 0);
  const blackMat = capturedByBlack.reduce((sum, p) => sum + PIECE_POINTS[p], 0);
  const matDiff = whiteMat - blackMat;

  // Eval bar percentage (clamped -800..+800 cp -> 5%..95%)
  const clampedCp = Math.max(-800, Math.min(800, evalCp));
  const whiteEvalPct = Math.round(50 + (clampedCp / 800) * 45);
  const evalLabel =
    Math.abs(evalCp) > 9000
      ? 'M'
      : `${evalCp >= 0 ? '+' : ''}${(evalCp / 100).toFixed(1)}`;

  const statusBadge = () => {
    if (isCheckmate) {
      return {
        label: `Checkmate · ${turn === 'w' ? 'Black' : 'White'} Wins`,
        cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
      };
    }
    if (isStalemate || isDraw) {
      return {
        label: isStalemate ? 'Stalemate' : 'Draw',
        cls: 'bg-slate-500/20 border-slate-400/40 text-slate-200',
      };
    }
    if (isAiThinking) {
      return {
        label: 'AI Thinking…',
        cls: 'bg-sky-500/20 border-sky-400/40 text-sky-200 animate-pulse',
      };
    }
    if (isCheck) {
      return {
        label: `${turn === 'w' ? 'White' : 'Black'} in Check`,
        cls: 'bg-rose-500/25 border-rose-400/50 text-rose-200',
      };
    }
    return {
      label: `${turn === 'w' ? 'White' : 'Black'} to Move`,
      cls: 'bg-white/[0.06] border-white/15 text-slate-200',
    };
  };

  const badge = statusBadge();

  const movePairs: { num: number; white?: string; black?: string; wIdx: number; bIdx?: number }[] = [];
  for (let i = 0; i < moveHistory.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: moveHistory[i]?.san,
      wIdx: i + 1,
      black: moveHistory[i + 1]?.san,
      bIdx: i + 1 < moveHistory.length ? i + 2 : undefined,
    });
  }

  const pipPositionClass =
    cameraPipCorner === 'top-right'
      ? 'top-16 right-4'
      : cameraPipCorner === 'bottom-left'
        ? 'bottom-20 left-12'
        : 'bottom-20 right-4';

  const presets: { id: CameraPreset; label: string }[] = [
    { id: 'white', label: 'White' },
    { id: 'black', label: 'Black' },
    { id: 'overhead', label: 'Top' },
    { id: 'cinematic', label: 'Angle' },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      {/* === LEFT EDGE: LIVE EVALUATION BAR === */}
      <div className="pointer-events-auto fixed left-3 top-1/2 -translate-y-1/2 hidden sm:flex flex-col items-center gap-1.5">
        <span className="text-[10px] font-mono-code text-slate-400 bg-black/50 px-1.5 py-0.5 rounded-md border border-white/10">
          {evalLabel}
        </span>
        <div className="w-2.5 h-56 rounded-full overflow-hidden bg-slate-900 border border-white/15 shadow-lg flex flex-col justify-end relative">
          <div
            className="w-full bg-gradient-to-t from-amber-200 via-amber-100 to-white transition-all duration-500 ease-out"
            style={{ height: `${whiteEvalPct}%` }}
          />
          <div className="absolute inset-x-0 top-1/2 h-px bg-amber-400/50" />
        </div>
      </div>

      {/* === TOP-CENTER: SLEEK MINIMAL MATCH HEADER === */}
      <div className="fixed top-3.5 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-2 z-20">
        <div className="glass-panel rounded-full pl-3 pr-2 py-1.5 flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Crown size={15} className="text-amber-400" />
            <span className="text-xs font-bold tracking-wider text-white hidden sm:inline">
              AETHER <span className="gold-gradient-text">CHESS</span>
            </span>
          </div>

          <div className="w-px h-4 bg-white/10 hidden sm:block" />

          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badge.cls}`}>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                turn === 'w' ? 'bg-amber-100' : 'bg-slate-400 ring-1 ring-white/40'
              }`}
            />
            {badge.label}
          </span>

          {(capturedByWhite.length > 0 || capturedByBlack.length > 0) && (
            <>
              <div className="w-px h-4 bg-white/10 hidden md:block" />
              <div className="hidden md:flex items-center gap-2 text-xs">
                {matDiff !== 0 && (
                  <span className="font-mono-code text-[11px] text-emerald-300 font-semibold">
                    {matDiff > 0 ? `W +${matDiff}` : `B +${Math.abs(matDiff)}`}
                  </span>
                )}
                <span className="text-amber-200/80 tracking-tighter text-sm leading-none">
                  {capturedByWhite.slice(0, 5).map((p, i) => (
                    <span key={i}>{PIECE_UNICODE[p]}</span>
                  ))}
                </span>
              </div>
            </>
          )}

          <div className="w-px h-4 bg-white/10" />

          <div className="flex items-center gap-0.5">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Mute Sound' : 'Unmute Sound'}
              className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
            <button
              onClick={() => setSettingsOpen((v) => !v)}
              title="Board & Match Settings"
              className={`p-1.5 rounded-full transition-colors ${
                settingsOpen ? 'bg-amber-400/20 text-amber-300' : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Settings2 size={14} />
            </button>
            <button
              onClick={() => setShowHelp(true)}
              title="Controls & Gestures"
              className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <HelpCircle size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* === SETTINGS POPOVER (under top-center bar) === */}
      {settingsOpen && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-30 glass-panel rounded-2xl p-4 w-80 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Match &amp; Studio Settings
            </span>
            <button
              onClick={() => setSettingsOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>

          {/* Mode */}
          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400">Opponent</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setGameMode('ai')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium border ${
                  gameMode === 'ai'
                    ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-300'
                }`}
              >
                <Bot size={13} /> vs AI
              </button>
              <button
                onClick={() => setGameMode('pvp')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium border ${
                  gameMode === 'pvp'
                    ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-300'
                }`}
              >
                <Users size={13} /> 2-Player
              </button>
            </div>
            {gameMode === 'ai' && (
              <div className="grid grid-cols-3 gap-1 pt-1">
                {(['casual', 'club', 'master'] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => setAiDifficulty(d)}
                    className={`py-1 rounded-lg text-[11px] font-medium capitalize border ${
                      aiDifficulty === d
                        ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                        : 'bg-white/[0.02] border-white/10 text-slate-400'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Camera Angles */}
          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400">Camera Angle</span>
            <div className="grid grid-cols-4 gap-1">
              {presets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setCameraPreset(p.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                    cameraPreset === p.id
                      ? 'bg-white/15 border-white/30 text-white'
                      : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Palette size={11} /> Board Finish
            </span>
            <div className="grid grid-cols-3 gap-1">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setBoardTheme(t.id)}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-medium border ${
                    boardTheme === t.id
                      ? 'bg-white/15 border-white/30 text-white'
                      : 'bg-white/[0.02] border-white/10 text-slate-400'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${t.dot}`} />
                  <span className="truncate">{t.label.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* === AI COACH / LEARNING MODE CARD (sleek compact banner under header on narrow screens, top-left on wide screens) === */}
      {coachMode && (
        <div className="pointer-events-auto fixed top-14 left-1/2 -translate-x-1/2 xl:left-12 xl:translate-x-0 z-10 w-[min(92vw,340px)] xl:w-72">
          <div className="glass-panel rounded-2xl px-3.5 py-2.5 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-amber-300">
                <GraduationCap size={14} />
                <span className="text-[10px] font-semibold uppercase tracking-wider">
                  AI Coach
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {!hintArrow && (
                  <button
                    onClick={requestHint}
                    className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-400/30 transition-colors"
                  >
                    3D Hint
                  </button>
                )}
                <button
                  onClick={() => setCoachMode(false)}
                  className="p-0.5 rounded text-slate-400 hover:text-white"
                  title="Hide Coach"
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            {hintArrow ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200">
                    <Lightbulb size={11} /> Best: {hintArrow.san}
                  </span>
                  <button
                    onClick={clearHint}
                    className="text-[10px] text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">{hintArrow.reason}</p>
              </div>
            ) : lastAnalysis ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      GRADE_STYLES[lastAnalysis.grade].badge
                    }`}
                  >
                    {lastAnalysis.playedSan} · {GRADE_STYLES[lastAnalysis.grade].label}
                  </span>
                  {lastAnalysis.cpLoss > 25 && (
                    <span className="text-[10px] font-mono-code text-slate-400">
                      -{(lastAnalysis.cpLoss / 100).toFixed(1)}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">{lastAnalysis.tip}</p>
                {lastAnalysis.grade !== 'best' && lastAnalysis.grade !== 'good' && (
                  <div className="pt-1 flex items-center justify-between text-[11px] text-amber-300/90 border-t border-white/10">
                    <span>Best was <strong className="font-mono-code">{lastAnalysis.bestSan}</strong></span>
                    <button
                      onClick={undoMove}
                      className="px-2 py-0.5 rounded-md bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-200 font-medium transition-colors"
                    >
                      Undo &amp; Retry
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 leading-snug">
                Make a move for live grading &amp; stronger alternatives, or tap <strong className="text-amber-300">3D Hint</strong>.
              </p>
            )}
          </div>
        </div>
      )}

      {/* === COLLAPSIBLE MOVE HISTORY DRAWER (Bottom-Left above dock) === */}
      {historyOpen && (
        <div className="pointer-events-auto fixed bottom-20 left-12 z-20 glass-panel rounded-2xl w-60 max-h-60 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Move History ({moveHistory.length})
            </span>
            <button
              onClick={() => setHistoryOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
          <div className="overflow-y-auto flex-1 px-2 py-1.5 space-y-0.5 min-h-[70px]">
            {movePairs.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-4">No moves yet</p>
            ) : (
              movePairs.map((pair) => (
                <div
                  key={pair.num}
                  className="grid grid-cols-[26px_1fr_1fr] items-center text-xs font-mono-code"
                >
                  <span className="text-slate-500 text-[11px] pl-1">{pair.num}.</span>
                  <button
                    onClick={() => jumpToHistory(pair.wIdx)}
                    className={`text-left px-2 py-1 rounded transition-colors ${
                      historyIndex === pair.wIdx
                        ? 'bg-amber-400/20 text-amber-200 font-semibold'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {pair.white}
                  </button>
                  {pair.black && pair.bIdx ? (
                    <button
                      onClick={() => jumpToHistory(pair.bIdx!)}
                      className={`text-left px-2 py-1 rounded transition-colors ${
                        historyIndex === pair.bIdx
                          ? 'bg-amber-400/20 text-amber-200 font-semibold'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {pair.black}
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* === CORNER-SNAPPABLE CAMERA PiP === */}
      {handTrackingEnabled && (
        <div className={`pointer-events-auto fixed z-20 transition-all duration-300 ${pipPositionClass}`}>
          <HandTracker />
        </div>
      )}

      {/* === BOTTOM-CENTER: FLOATING SPATIAL ACTION DOCK === */}
      <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        {/* Contextual floating Recenter prompt whenever user orbits board into a weird angle */}
        {cameraOffCenter && (
          <button
            onClick={recenterCamera}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs shadow-[0_8px_25px_rgba(245,158,11,0.45)] transition-all active:scale-95"
          >
            <Crosshair size={13} />
            Recenter Best Angle (R)
          </button>
        )}

        <div className="glass-panel rounded-2xl p-1.5 flex items-center gap-1 shadow-2xl">
          {/* Prominent Undo / Redo group */}
          <button
            onClick={undoMove}
            disabled={historyIndex === 0}
            title="Undo Move (Z)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.14] text-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95"
          >
            <Undo2 size={15} />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            onClick={redoMove}
            disabled={historyIndex >= moveHistory.length}
            title="Redo Move"
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-all"
          >
            <Redo2 size={15} />
          </button>

          <div className="w-px h-6 bg-white/10 mx-0.5" />

          {/* Best Angle / Recenter Button */}
          <button
            onClick={recenterCamera}
            title="Snap to Best Board Angle (R)"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all active:scale-95 ${
              cameraOffCenter
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Crosshair size={15} />
            <span className="hidden md:inline">Best View</span>
          </button>

          {/* 3D Hint Arrow */}
          <button
            onClick={requestHint}
            disabled={isGameOver || isAiThinking}
            title="Show Best Move 3D Arrow (H)"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all active:scale-95 disabled:opacity-35 ${
              hintArrow
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                : 'text-slate-300 hover:text-amber-200 hover:bg-white/10'
            }`}
          >
            <Lightbulb size={15} />
            <span className="hidden md:inline">Hint</span>
          </button>

          {/* Learning / Coach Mode Toggle */}
          <button
            onClick={() => setCoachMode(!coachMode)}
            title="Toggle AI Coach / Learning Mode"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all active:scale-95 ${
              coachMode
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <GraduationCap size={15} />
            <span className="hidden md:inline">Coach</span>
          </button>

          <div className="w-px h-6 bg-white/10 mx-0.5" />

          {/* Spatial Hand Tracking Toggle */}
          <button
            onClick={() => setHandTrackingEnabled(!handTrackingEnabled)}
            title="Toggle Camera Hand Tracking"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
              handTrackingEnabled
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 shadow-[0_0_20px_rgba(52,211,153,0.22)]'
                : 'bg-amber-400/15 text-amber-200 border border-amber-400/35 hover:bg-amber-400/25'
            }`}
          >
            <Hand size={15} />
            <span className="hidden sm:inline">{handTrackingEnabled ? 'Hand On' : 'Hand Track'}</span>
          </button>

          {/* Move History Toggle */}
          <button
            onClick={() => setHistoryOpen((v) => !v)}
            title="Move History"
            className={`p-2 rounded-xl transition-colors ${
              historyOpen ? 'bg-white/15 text-white' : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <History size={15} />
          </button>

          {/* Reset Game */}
          <button
            onClick={resetGame}
            title="New Game"
            className="p-2 rounded-xl text-slate-300 hover:text-rose-300 hover:bg-white/10 transition-colors"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* === PAWN PROMOTION MODAL === */}
      {pendingPromotion && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="glass-panel rounded-2xl p-6 max-w-xs w-full text-center">
            <h3 className="text-lg font-bold text-white mb-1">Promote Pawn</h3>
            <p className="text-xs text-slate-400 mb-4">Choose your new piece</p>
            <div className="grid grid-cols-4 gap-2 mb-4">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((sym) => (
                <button
                  key={sym}
                  onClick={() => confirmPromotion(sym)}
                  className="flex flex-col items-center justify-center py-3 rounded-xl bg-white/[0.06] hover:bg-amber-400/20 border border-white/10 hover:border-amber-400/50 transition-all"
                >
                  <span className="text-3xl leading-none text-amber-200">{PIECE_UNICODE[sym]}</span>
                  <span className="text-[10px] uppercase mt-1 text-slate-300">
                    {sym === 'q' ? 'Queen' : sym === 'r' ? 'Rook' : sym === 'b' ? 'Bishop' : 'Knight'}
                  </span>
                </button>
              ))}
            </div>
            <button onClick={cancelPromotion} className="text-xs text-slate-400 hover:text-white">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* === GAME OVER BANNER === */}
      {isGameOver && (
        <div className="pointer-events-auto fixed top-20 left-1/2 -translate-x-1/2 z-20">
          <div className="glass-panel rounded-2xl px-6 py-4 flex items-center gap-4 border border-amber-400/40 shadow-[0_0_40px_rgba(245,158,11,0.25)]">
            <Sparkles className="text-amber-400 shrink-0" size={24} />
            <div>
              <div className="text-base font-bold text-white">{badge.label}</div>
              <div className="text-xs text-slate-300">
                Completed in {Math.ceil(moveHistory.length / 2)} moves
              </div>
            </div>
            <button
              onClick={resetGame}
              className="ml-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition-colors"
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      {/* === HELP & SHORTCUTS MODAL === */}
      {showHelp && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="glass-panel rounded-3xl max-w-md w-full p-6 relative">
            <button
              onClick={() => setShowHelp(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X size={16} />
            </button>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Camera size={20} className="text-amber-400" />
              Controls, Coach &amp; Gestures
            </h2>

            <div className="space-y-3 text-sm">
              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <h3 className="font-semibold text-amber-300 mb-1.5">Precision Hand Tracking</h3>
                <ul className="space-y-1 text-slate-300 text-xs leading-relaxed">
                  <li>• Hover freely — pieces stay planted until thumb &amp; pointer actually touch.</li>
                  <li>• Pinch thumb + pointer together to lift a piece with a magnetic energy ring.</li>
                  <li>• Hold while gliding across the board; open your fingers to drop cleanly.</li>
                  <li>• Use the corner arrow or minimize icon on the camera box to move it out of the way.</li>
                </ul>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <h3 className="font-semibold text-sky-300 mb-1.5">Shortcuts &amp; AI Coach</h3>
                <ul className="space-y-1 text-slate-300 text-xs leading-relaxed">
                  <li>• <strong className="text-white">Z</strong> — Undo last move &nbsp;·&nbsp; <strong className="text-white">R</strong> — Recenter Best Angle &nbsp;·&nbsp; <strong className="text-white">H</strong> — 3D Best Move Arrow</li>
                  <li>• Coach Mode grades every move and tells you when a stronger move was available.</li>
                </ul>
              </div>
            </div>

            <button
              onClick={() => setShowHelp(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GameHUD;

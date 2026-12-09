import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Square, PieceSymbol, Color } from 'chess.js';
import { useGameStore, CameraPreset, BoardTheme } from '../store/useGameStore';
import { createChessPiece } from '../utils/chessPieceModels';
import { BOARD_THEMES, createCoordinateLabelTexture, createMarbleTexture } from '../utils/boardTextures';
import { soundEngine } from '../utils/soundEffects';

interface ChessScene3DProps {
  attractMode?: boolean;
}

const BOARD_SIZE = 8;
const SQUARE_SIZE = 1;
const BOARD_OFFSET = (BOARD_SIZE * SQUARE_SIZE) / 2 - SQUARE_SIZE / 2;

interface MovingAnimation {
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  startTime: number;
  duration: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

function squareToWorld(square: Square): THREE.Vector3 {
  const file = square.charCodeAt(0) - 97; // 0..7 (a..h)
  const rank = 8 - parseInt(square[1], 10); // 0..7 (8..1)
  return new THREE.Vector3(file * SQUARE_SIZE - BOARD_OFFSET, 0, rank * SQUARE_SIZE - BOARD_OFFSET);
}

function worldToSquare(x: number, z: number): Square | null {
  const fileIdx = Math.round(x + BOARD_OFFSET);
  const rankIdx = Math.round(z + BOARD_OFFSET);
  if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;
  const file = String.fromCharCode(97 + fileIdx);
  const rank = 8 - rankIdx;
  return `${file}${rank}` as Square;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  white: { pos: [0, 9.8, 9.6], target: [0, 0, 0.2] },
  black: { pos: [0, 9.8, -9.6], target: [0, 0, -0.2] },
  overhead: { pos: [0, 14.2, 0.8], target: [0, 0, 0] },
  cinematic: { pos: [7.8, 7.6, 8.2], target: [0, 0.1, 0] },
};

const ChessScene3D: React.FC<ChessScene3DProps> = ({ attractMode = false }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const attractModeRef = useRef(attractMode);
  attractModeRef.current = attractMode;

  const fen = useGameStore((s) => s.fen);
  const selectedSquare = useGameStore((s) => s.selectedSquare);
  const boardTheme = useGameStore((s) => s.boardTheme);
  const cameraPreset = useGameStore((s) => s.cameraPreset);
  const cameraPresetTick = useGameStore((s) => s.cameraPresetTick);

  // Refs shared with the rAF loop
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const boardGroupRef = useRef<THREE.Group>(new THREE.Group());
  const piecesGroupRef = useRef<THREE.Group>(new THREE.Group());
  const highlightsGroupRef = useRef<THREE.Group>(new THREE.Group());
  const particlesGroupRef = useRef<THREE.Group>(new THREE.Group());
  const reticleGroupRef = useRef<THREE.Group>(new THREE.Group());
  const underglowLightRef = useRef<THREE.PointLight | null>(null);

  const pieceMapRef = useRef<Map<Square, THREE.Group>>(new Map());
  const activeAnimRef = useRef<MovingAnimation | null>(null);
  const burstParticlesRef = useRef<BurstParticle[]>([]);
  const lastProcessedMoveTsRef = useRef<number>(0);

  // Camera smooth lerp target
  const camLerpRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(0, 9.8, 9.6),
    targetLook: new THREE.Vector3(0, 0, 0.2),
  });

  // Hand interaction state inside 3D loop (no React re-render lag)
  const handPinchPrevRef = useRef<boolean>(false);
  const handGrabbedSquareRef = useRef<Square | null>(null);
  const handSmoothedWorldRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const lastHoveredSqRef = useRef<Square | null>(null);

  // Helper to spawn capture particle burst
  const spawnCaptureBurst = (pos: THREE.Vector3, accentHex: number) => {
    const geo = new THREE.OctahedronGeometry(0.065, 0);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? accentHex : 0xffffff,
        emissive: accentHex,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        metalness: 0.8,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, 0.35, pos.z);
      const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.3;
      const speed = 1.4 + Math.random() * 2.4;
      particlesGroupRef.current.add(mesh);
      burstParticlesRef.current.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, 2.2 + Math.random() * 2.5, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.3,
      });
    }
  };

  // Build / rebuild the chessboard for a given theme
  const buildBoard = (theme: BoardTheme) => {
    const group = boardGroupRef.current;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    const palette = BOARD_THEMES[theme];
    const lightTex = createMarbleTexture(palette.lightSquare, palette.lightVein, 11);
    const darkTex = createMarbleTexture(palette.darkSquare, palette.darkVein, 27);

    const lightMat = new THREE.MeshStandardMaterial({
      map: lightTex,
      roughness: 0.32,
      metalness: 0.06,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      map: darkTex,
      roughness: 0.28,
      metalness: 0.16,
    });

    const squareGeo = new THREE.BoxGeometry(SQUARE_SIZE, 0.16, SQUARE_SIZE);

    for (let i = 0; i < BOARD_SIZE; i++) {
      for (let j = 0; j < BOARD_SIZE; j++) {
        const isLight = (i + j) % 2 === 0;
        const mesh = new THREE.Mesh(squareGeo, isLight ? lightMat : darkMat);
        mesh.position.set(j * SQUARE_SIZE - BOARD_OFFSET, -0.08, i * SQUARE_SIZE - BOARD_OFFSET);
        mesh.receiveShadow = true;

        const file = String.fromCharCode(97 + j);
        const rank = 8 - i;
        mesh.userData.square = `${file}${rank}` as Square;
        mesh.userData.isSquare = true;
        group.add(mesh);
      }
    }

    // Luxury multi-tier beveled border frame
    const frameMat = new THREE.MeshStandardMaterial({
      color: palette.frameColor,
      roughness: 0.35,
      metalness: 0.45,
    });
    const metalTrimMat = new THREE.MeshStandardMaterial({
      color: palette.accentMetal,
      roughness: 0.22,
      metalness: 0.92,
    });

    // Outer deck
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.26, 9.0), frameMat);
    outerFrame.position.y = -0.22;
    outerFrame.receiveShadow = true;
    outerFrame.castShadow = true;
    group.add(outerFrame);

    // Pedestal plinth underneath
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 8.2), frameMat);
    plinth.position.y = -0.45;
    group.add(plinth);

    // Metallic inlay trim lines around playing field
    const trimThickness = 0.045;
    const trimSpan = 8.12;
    const trimY = -0.085;
    const trimPositions: [number, number, number, number][] = [
      [0, -4.04, trimSpan, trimThickness],
      [0, 4.04, trimSpan, trimThickness],
      [-4.04, 0, trimThickness, trimSpan],
      [4.04, 0, trimThickness, trimSpan],
    ];
    for (const [tx, tz, w, d] of trimPositions) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), metalTrimMat);
      bar.position.set(tx, trimY, tz);
      group.add(bar);
    }

    // Outer metallic corner accents
    const outerTrimSpan = 9.04;
    const outerPositions: [number, number, number, number][] = [
      [0, -4.51, outerTrimSpan, 0.035],
      [0, 4.51, outerTrimSpan, 0.035],
      [-4.51, 0, 0.035, outerTrimSpan],
      [4.51, 0, 0.035, outerTrimSpan],
    ];
    for (const [tx, tz, w, d] of outerPositions) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), metalTrimMat);
      bar.position.set(tx, -0.09, tz);
      group.add(bar);
    }

    // Engraved Algebraic Coordinates (A-H, 1-8)
    const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const labelGeo = new THREE.PlaneGeometry(0.32, 0.32);
    for (let i = 0; i < 8; i++) {
      const fTex = createCoordinateLabelTexture(files[i], palette.accentMetal);
      const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: true, opacity: 0.78 });

      const fSouth = new THREE.Mesh(labelGeo, fMat);
      fSouth.rotation.x = -Math.PI / 2;
      fSouth.position.set(i - BOARD_OFFSET, -0.086, 4.28);
      group.add(fSouth);

      const fNorth = new THREE.Mesh(labelGeo, fMat);
      fNorth.rotation.x = -Math.PI / 2;
      fNorth.rotation.z = Math.PI;
      fNorth.position.set(i - BOARD_OFFSET, -0.086, -4.28);
      group.add(fNorth);

      const rankStr = String(8 - i);
      const rTex = createCoordinateLabelTexture(rankStr, palette.accentMetal);
      const rMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, opacity: 0.78 });

      const rWest = new THREE.Mesh(labelGeo, rMat);
      rWest.rotation.x = -Math.PI / 2;
      rWest.position.set(-4.28, -0.086, i - BOARD_OFFSET);
      group.add(rWest);

      const rEast = new THREE.Mesh(labelGeo, rMat);
      rEast.rotation.x = -Math.PI / 2;
      rEast.rotation.z = Math.PI;
      rEast.position.set(4.28, -0.086, i - BOARD_OFFSET);
      group.add(rEast);
    }

    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(palette.bgHex);
      sceneRef.current.fog = new THREE.FogExp2(palette.bgHex, 0.022);
    }
    if (underglowLightRef.current) {
      underglowLightRef.current.color.setHex(palette.underglow);
    }
  };

  // Sync 3D chess pieces with current chess.js state
  const syncPieces = (theme: BoardTheme) => {
    const group = piecesGroupRef.current;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    pieceMapRef.current.clear();

    const { chess, lastMove } = useGameStore.getState();
    const palette = BOARD_THEMES[theme];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const file = String.fromCharCode(97 + c);
        const rank = 8 - r;
        const sq = `${file}${rank}` as Square;
        const piece = chess.get(sq);
        if (!piece) continue;

        const pieceObj = createChessPiece(piece.type as PieceSymbol, piece.color as Color, theme);
        const worldPos = squareToWorld(sq);
        pieceObj.position.copy(worldPos);
        pieceObj.userData.square = sq;
        pieceObj.userData.piece = piece;
        group.add(pieceObj);
        pieceMapRef.current.set(sq, pieceObj);
      }
    }

    // Animate newly executed move smoothly in a parabolic arc
    if (lastMove && lastMove.timestamp !== lastProcessedMoveTsRef.current) {
      lastProcessedMoveTsRef.current = lastMove.timestamp;
      const movedObj = pieceMapRef.current.get(lastMove.to);
      if (movedObj) {
        const fromPos = squareToWorld(lastMove.from);
        const toPos = squareToWorld(lastMove.to);
        movedObj.position.copy(fromPos);
        activeAnimRef.current = {
          mesh: movedObj,
          from: fromPos,
          to: toPos,
          startTime: performance.now(),
          duration: 280,
        };
      }
      if (lastMove.captured) {
        spawnCaptureBurst(squareToWorld(lastMove.to), palette.accentMetal);
      }
    }
  };

  // Update board highlights (last move, check, selected piece, legal moves)
  const syncHighlights = () => {
    const group = highlightsGroupRef.current;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    const { chess, selectedSquare: sel, lastMove } = useGameStore.getState();

    // Last move subtle golden glow
    if (lastMove) {
      [lastMove.from, lastMove.to].forEach((sq) => {
        const pos = squareToWorld(sq);
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.94, 0.94),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(pos.x, 0.008, pos.z);
        group.add(mesh);
      });
    }

    // King in check pulsing crimson halo
    if (chess.inCheck()) {
      const turn = chess.turn();
      const board = chess.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.type === 'k' && p.color === turn) {
            const kingSq = `${String.fromCharCode(97 + c)}${8 - r}` as Square;
            const pos = squareToWorld(kingSq);
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.32, 0.47, 32),
              new THREE.MeshBasicMaterial({
                color: 0xef4444,
                transparent: true,
                opacity: 0.85,
                side: THREE.DoubleSide,
                depthWrite: false,
              })
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(pos.x, 0.015, pos.z);
            ring.userData.pulse = true;
            group.add(ring);
          }
        }
      }
    }

    if (!sel) return;

    // Selected square glowing cyan/gold ring
    const selPos = squareToWorld(sel);
    const selTile = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.96),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    selTile.rotation.x = -Math.PI / 2;
    selTile.position.set(selPos.x, 0.012, selPos.z);
    group.add(selTile);

    // Legal move markers
    const legalMoves = chess.moves({ square: sel, verbose: true });
    legalMoves.forEach((m) => {
      const pos = squareToWorld(m.to);
      const isCapture = Boolean(m.captured);
      const isCheck = m.san.includes('+') || m.san.includes('#');

      if (isCapture) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.34, 0.45, 32),
          new THREE.MeshBasicMaterial({
            color: isCheck ? 0xf59e0b : 0xf43f5e,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.016, pos.z);
        ring.userData.pulse = true;
        group.add(ring);
      } else {
        const dot = new THREE.Mesh(
          new THREE.CircleGeometry(0.16, 24),
          new THREE.MeshBasicMaterial({
            color: isCheck ? 0xf59e0b : 0x34d399,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          })
        );
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(pos.x, 0.016, pos.z);
        group.add(dot);

        const outer = new THREE.Mesh(
          new THREE.RingGeometry(0.22, 0.27, 24),
          new THREE.MeshBasicMaterial({
            color: isCheck ? 0xf59e0b : 0x34d399,
            transparent: true,
            opacity: 0.38,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        outer.rotation.x = -Math.PI / 2;
        outer.position.set(pos.x, 0.014, pos.z);
        group.add(outer);
      }
    });
  };

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Studio environment map for crisp metallic & marble reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    );
    camera.position.set(0, 9.8, 9.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 21;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minPolarAngle = 0.15;
    controls.target.set(0, 0, 0.2);
    controls.update();
    controlsRef.current = controls;

    // Stop camera preset lerp if user manually drags/zooms
    const stopLerp = () => {
      camLerpRef.current.active = false;
    };
    controls.addEventListener('start', stopLerp);

    // Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.55);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    keyLight.position.set(6, 14, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    keyLight.shadow.camera.left = -6.5;
    keyLight.shadow.camera.right = 6.5;
    keyLight.shadow.camera.top = 6.5;
    keyLight.shadow.camera.bottom = -6.5;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.95);
    rimLight.position.set(-8, 7, -8);
    scene.add(rimLight);

    const underglow = new THREE.PointLight(0xf59e0b, 3.2, 14);
    underglow.position.set(0, -1.3, 0);
    scene.add(underglow);
    underglowLightRef.current = underglow;

    // Ambient floating stardust
    const starCount = 140;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 28;
      starPositions[i * 3 + 1] = Math.random() * 12 - 2;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.045,
      transparent: true,
      opacity: 0.35,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // 3D Holographic Hand Reticle
    const reticle = reticleGroupRef.current;
    reticle.visible = false;

    const reticleOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.46, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    reticleOuter.rotation.x = -Math.PI / 2;
    reticleOuter.position.y = 0.025;
    reticleOuter.name = 'reticleOuter';
    reticle.add(reticleOuter);

    const reticleBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.032, 1.5, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      })
    );
    reticleBeam.position.y = 0.78;
    reticleBeam.name = 'reticleBeam';
    reticle.add(reticleBeam);

    const reticleOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 18, 18),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.9,
        roughness: 0.1,
        metalness: 0.3,
      })
    );
    reticleOrb.position.y = 1.55;
    reticleOrb.name = 'reticleOrb';
    reticle.add(reticleOrb);

    scene.add(boardGroupRef.current);
    scene.add(piecesGroupRef.current);
    scene.add(highlightsGroupRef.current);
    scene.add(particlesGroupRef.current);
    scene.add(reticle);

    // Build initial board, pieces, highlights
    const initialState = useGameStore.getState();
    buildBoard(initialState.boardTheme);
    syncPieces(initialState.boardTheme);
    syncHighlights();

    // Pointer click handling (distinguish clean clicks from OrbitControls drag)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (attractModeRef.current) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // User was orbiting/panning

      const state = useGameStore.getState();
      if (state.isAiThinking || state.pendingPromotion) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);

      let clickedSquare: Square | null = null;
      const pieceHits = raycaster.intersectObjects(piecesGroupRef.current.children, true);
      if (pieceHits.length > 0) {
        let obj: THREE.Object3D | null = pieceHits[0].object;
        while (obj && !obj.userData.square) obj = obj.parent;
        if (obj?.userData.square) clickedSquare = obj.userData.square as Square;
      }

      if (!clickedSquare) {
        const boardHits = raycaster.intersectObjects(boardGroupRef.current.children, false);
        const sqHit = boardHits.find((h) => h.object.userData.isSquare);
        if (sqHit) clickedSquare = sqHit.object.userData.square as Square;
      }

      if (!clickedSquare) {
        state.setSelectedSquare(null);
        return;
      }

      const { chess, selectedSquare: currentSel, setSelectedSquare, attemptMove } = state;

      // If a piece is already selected, try moving to clickedSquare
      if (currentSel && currentSel !== clickedSquare) {
        const legalMoves = chess.moves({ square: currentSel, verbose: true });
        if (legalMoves.some((m) => m.to === clickedSquare)) {
          attemptMove(currentSel, clickedSquare);
          return;
        }
      }

      // Otherwise select piece if it belongs to the active turn (and player in AI mode)
      const clickedPiece = chess.get(clickedSquare);
      const canControl =
        clickedPiece &&
        clickedPiece.color === chess.turn() &&
        (state.gameMode === 'pvp' || clickedPiece.color === state.playerColor);

      if (canControl) {
        setSelectedSquare(clickedSquare === currentSel ? null : clickedSquare);
      } else {
        setSelectedSquare(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize handling
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Main 60fps Animation & Spatial Hand-Tracking Loop
    let rafId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const t = now * 0.001;

      // Subtle stardust drift
      stars.rotation.y = t * 0.015;

      // Attract mode slow cinematic orbit
      if (attractModeRef.current) {
        const radius = 12.2;
        camera.position.x = Math.sin(t * 0.18) * radius;
        camera.position.z = Math.cos(t * 0.18) * radius;
        camera.position.y = 8.4 + Math.sin(t * 0.35) * 0.8;
        camera.lookAt(0, 0, 0);
      } else {
        // Smooth camera preset transition
        if (camLerpRef.current.active) {
          camera.position.lerp(camLerpRef.current.targetPos, 0.08);
          controls.target.lerp(camLerpRef.current.targetLook, 0.08);
          if (camera.position.distanceTo(camLerpRef.current.targetPos) < 0.04) {
            camLerpRef.current.active = false;
          }
        }
        controls.update();
      }

      // Pulse check/capture rings
      highlightsGroupRef.current.children.forEach((child) => {
        if (child.userData.pulse && child instanceof THREE.Mesh) {
          const mat = child.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.45 + Math.sin(t * 5) * 0.35;
        }
      });

      // Parabolic piece move animation
      if (activeAnimRef.current) {
        const anim = activeAnimRef.current;
        const progress = Math.min((now - anim.startTime) / anim.duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        anim.mesh.position.lerpVectors(anim.from, anim.to, eased);
        anim.mesh.position.y = Math.sin(progress * Math.PI) * 0.85;
        if (progress >= 1) {
          anim.mesh.position.copy(anim.to);
          activeAnimRef.current = null;
        }
      }

      // Update capture burst particles
      for (let i = burstParticlesRef.current.length - 1; i >= 0; i--) {
        const p = burstParticlesRef.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particlesGroupRef.current.remove(p.mesh);
          burstParticlesRef.current.splice(i, 1);
          continue;
        }
        p.velocity.y -= 7.5 * dt;
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.rotation.x += dt * 5;
        p.mesh.rotation.y += dt * 4;
        const mat = p.mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = 1 - p.life / p.maxLife;
      }

      // === SPATIAL HAND TRACKING 3D INTERACTION ===
      const state = useGameStore.getState();
      const hand = state.handCursor;

      if (!attractModeRef.current && state.handTrackingEnabled && hand && !state.pendingPromotion) {
        // Compute camera-relative board basis so moving hand right/up always matches screen view
        const camForward = new THREE.Vector3();
        camera.getWorldDirection(camForward);
        camForward.y = 0;
        if (camForward.lengthSq() < 0.0001) camForward.set(0, 0, -1);
        camForward.normalize();
        const camRight = new THREE.Vector3().crossVectors(camForward, new THREE.Vector3(0, 1, 0)).normalize();

        // Map hand (0..1, 0..1) into -4.2..+4.2 along camera-aligned board axes
        const nx = (hand.x - 0.5) * 8.4;
        const ny = (0.5 - hand.y) * 8.4;
        const desiredWorld = new THREE.Vector3()
          .addScaledVector(camRight, nx)
          .addScaledVector(camForward, ny);
        desiredWorld.x = THREE.MathUtils.clamp(desiredWorld.x, -4.1, 4.1);
        desiredWorld.z = THREE.MathUtils.clamp(desiredWorld.z, -4.1, 4.1);

        handSmoothedWorldRef.current.lerp(desiredWorld, 0.35);
        const hoveredSq = worldToSquare(handSmoothedWorldRef.current.x, handSmoothedWorldRef.current.z);

        if (hoveredSq !== lastHoveredSqRef.current) {
          lastHoveredSqRef.current = hoveredSq;
          state.setHoveredSquare(hoveredSq);
        }

        // Update 3D holographic reticle
        reticle.visible = true;
        const snappedPos = hoveredSq ? squareToWorld(hoveredSq) : handSmoothedWorldRef.current;
        reticle.position.x = THREE.MathUtils.lerp(reticle.position.x, snappedPos.x, 0.45);
        reticle.position.z = THREE.MathUtils.lerp(reticle.position.z, snappedPos.z, 0.45);

        const outerMesh = reticle.getObjectByName('reticleOuter') as THREE.Mesh | undefined;
        const beamMesh = reticle.getObjectByName('reticleBeam') as THREE.Mesh | undefined;
        const orbMesh = reticle.getObjectByName('reticleOrb') as THREE.Mesh | undefined;

        // Determine reticle accent color based on context
        let reticleColor = 0x38bdf8; // Cyan hover
        if (handGrabbedSquareRef.current && hoveredSq) {
          const legal = state.chess
            .moves({ square: handGrabbedSquareRef.current, verbose: true })
            .some((m) => m.to === hoveredSq);
          reticleColor =
            hoveredSq === handGrabbedSquareRef.current
              ? 0xf59e0b
              : legal
                ? 0x34d399
                : 0xf43f5e;
        } else if (hoveredSq) {
          const p = state.chess.get(hoveredSq);
          const ownTurn =
            p &&
            p.color === state.chess.turn() &&
            (state.gameMode === 'pvp' || p.color === state.playerColor);
          if (ownTurn) reticleColor = 0xfbbf24; // Gold = grabbable piece!
        }

        if (outerMesh) {
          (outerMesh.material as THREE.MeshBasicMaterial).color.setHex(reticleColor);
          const scale = hand.isPinching ? 0.85 : 1 + Math.sin(t * 4) * 0.05;
          outerMesh.scale.set(scale, scale, 1);
        }
        if (beamMesh) {
          (beamMesh.material as THREE.MeshBasicMaterial).color.setHex(reticleColor);
        }
        if (orbMesh) {
          const mat = orbMesh.material as THREE.MeshStandardMaterial;
          mat.color.setHex(reticleColor);
          mat.emissive.setHex(reticleColor);
          orbMesh.position.y = hand.isPinching ? 1.15 : 1.5 + Math.sin(t * 5) * 0.08;
        }

        // Handle Pinch State Transitions
        const wasPinching = handPinchPrevRef.current;
        const isPinching = hand.isPinching;

        if (isPinching && !wasPinching && hoveredSq && !state.isAiThinking) {
          // Pinch START: try to grab piece at hoveredSq
          const piece = state.chess.get(hoveredSq);
          const canGrab =
            piece &&
            piece.color === state.chess.turn() &&
            (state.gameMode === 'pvp' || piece.color === state.playerColor);

          if (canGrab) {
            handGrabbedSquareRef.current = hoveredSq;
            state.setSelectedSquare(hoveredSq);
            if (state.soundEnabled) soundEngine.playPinchGrab();
          }
        } else if (!isPinching && wasPinching && handGrabbedSquareRef.current) {
          // Pinch RELEASE: drop piece & attempt move
          const fromSq = handGrabbedSquareRef.current;
          const grabbedObj = pieceMapRef.current.get(fromSq);
          handGrabbedSquareRef.current = null;

          if (hoveredSq && hoveredSq !== fromSq) {
            const legal = state.chess
              .moves({ square: fromSq, verbose: true })
              .some((m) => m.to === hoveredSq);
            if (legal) {
              state.attemptMove(fromSq, hoveredSq);
            } else {
              // Snap back
              if (grabbedObj) grabbedObj.position.copy(squareToWorld(fromSq));
              state.setSelectedSquare(null);
              if (state.soundEnabled) soundEngine.playInvalid();
            }
          } else {
            // Released on same square: keep selected or snap down
            if (grabbedObj) grabbedObj.position.copy(squareToWorld(fromSq));
            state.setSelectedSquare(null);
          }
        }
        handPinchPrevRef.current = isPinching;

        // Smoothly float the grabbed piece or gently lift hoverable piece
        pieceMapRef.current.forEach((mesh, sq) => {
          if (activeAnimRef.current && activeAnimRef.current.mesh === mesh) return;
          if (sq === handGrabbedSquareRef.current) {
            const target = new THREE.Vector3(
              handSmoothedWorldRef.current.x,
              0.88,
              handSmoothedWorldRef.current.z
            );
            mesh.position.lerp(target, 0.35);
          } else {
            const base = squareToWorld(sq);
            const isHoverOwn =
              !handGrabbedSquareRef.current &&
              sq === hoveredSq &&
              state.chess.get(sq)?.color === state.chess.turn();
            const targetY = isHoverOwn ? 0.22 : 0;
            mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, base.x, 0.25);
            mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, base.z, 0.25);
            mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, targetY, 0.25);
          }
        });
      } else {
        reticle.visible = false;
        if (handGrabbedSquareRef.current) {
          const fromObj = pieceMapRef.current.get(handGrabbedSquareRef.current);
          if (fromObj) fromObj.position.copy(squareToWorld(handGrabbedSquareRef.current));
          handGrabbedSquareRef.current = null;
        }
        handPinchPrevRef.current = false;

        // Gentle lift for mouse-selected piece
        pieceMapRef.current.forEach((mesh, sq) => {
          if (activeAnimRef.current && activeAnimRef.current.mesh === mesh) return;
          const targetY = sq === state.selectedSquare ? 0.24 : 0;
          mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, targetY, 0.2);
        });
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', stopLerp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild board & pieces when theme changes
  useEffect(() => {
    buildBoard(boardTheme);
    syncPieces(boardTheme);
    syncHighlights();
  }, [boardTheme]);

  // Sync pieces & highlights when FEN changes
  useEffect(() => {
    syncPieces(boardTheme);
    syncHighlights();
  }, [fen]);

  // Sync highlights when selectedSquare changes
  useEffect(() => {
    syncHighlights();
  }, [selectedSquare]);

  // Trigger smooth camera preset animation
  useEffect(() => {
    if (cameraPresetTick === 0) return;
    const preset = CAMERA_PRESETS[cameraPreset];
    camLerpRef.current = {
      active: true,
      targetPos: new THREE.Vector3(...preset.pos),
      targetLook: new THREE.Vector3(...preset.target),
    };
  }, [cameraPreset, cameraPresetTick]);

  return <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />;
};

export default ChessScene3D;

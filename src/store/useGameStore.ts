import { create } from 'zustand';
import { Chess, Color, Move, PieceSymbol, Square } from 'chess.js';
import { AIDifficulty, getBestAIMove } from '../engine/chessAI';
import { soundEngine } from '../utils/soundEffects';

export type GameMode = 'ai' | 'pvp';
export type CameraPreset = 'white' | 'black' | 'overhead' | 'cinematic';
export type BoardTheme = 'obsidian-gold' | 'emerald-marble' | 'midnight-cyan';

export interface HandCursorData {
  // Normalized 0..1 in active tracking space (mirrored so right = right)
  x: number;
  y: number;
  // Pinch ratio (distance / palmScale)
  pinchRatio: number;
  isPinching: boolean;
  confidence: number;
}

export interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

export interface LastMoveInfo {
  from: Square;
  to: Square;
  piece: PieceSymbol;
  color: Color;
  captured?: PieceSymbol;
  san: string;
  timestamp: number;
}

interface GameStore {
  chess: Chess;
  fen: string;
  turn: Color;
  selectedSquare: Square | null;
  hoveredSquare: Square | null;
  lastMove: LastMoveInfo | null;
  moveHistory: Move[];
  historyIndex: number;
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];

  // Settings & Modes
  gameMode: GameMode;
  aiDifficulty: AIDifficulty;
  playerColor: Color;
  isAiThinking: boolean;
  soundEnabled: boolean;
  boardTheme: BoardTheme;
  cameraPreset: CameraPreset;
  cameraPresetTick: number;

  // Promotion
  pendingPromotion: PendingPromotion | null;

  // Hand Tracking State
  handTrackingEnabled: boolean;
  handMirror: boolean;
  pinchSensitivity: number; // 0.32..0.52 (default 0.42)
  handCursor: HandCursorData | null;
  handTrackerStatus: 'idle' | 'loading' | 'ready' | 'tracking' | 'error';
  handTrackerError: string | null;
  handFps: number;
  handDelegate: 'GPU' | 'CPU' | null;

  // Actions
  setSelectedSquare: (sq: Square | null) => void;
  setHoveredSquare: (sq: Square | null) => void;
  attemptMove: (from: Square, to: Square, promotion?: PieceSymbol) => Move | null;
  confirmPromotion: (piece: PieceSymbol) => void;
  cancelPromotion: () => void;
  undoMove: () => void;
  redoMove: () => void;
  jumpToHistory: (index: number) => void;
  resetGame: () => void;
  setGameMode: (mode: GameMode) => void;
  setAiDifficulty: (diff: AIDifficulty) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBoardTheme: (theme: BoardTheme) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setHandTrackingEnabled: (enabled: boolean) => void;
  setHandMirror: (mirror: boolean) => void;
  setPinchSensitivity: (val: number) => void;
  setHandCursor: (cursor: HandCursorData | null) => void;
  setHandTrackerMeta: (meta: {
    status?: 'idle' | 'loading' | 'ready' | 'tracking' | 'error';
    error?: string | null;
    fps?: number;
    delegate?: 'GPU' | 'CPU' | null;
  }) => void;
  triggerAIMoveIfNeeded: () => void;
}

const PIECE_ORDER: Record<PieceSymbol, number> = { q: 1, r: 2, b: 3, n: 4, p: 5, k: 6 };

function computeCaptured(moves: Move[], upToIndex: number) {
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  for (let i = 0; i < upToIndex; i++) {
    const m = moves[i];
    if (m.captured) {
      if (m.color === 'w') capturedByWhite.push(m.captured);
      else capturedByBlack.push(m.captured);
    }
  }
  capturedByWhite.sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b]);
  capturedByBlack.sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b]);
  return { capturedByWhite, capturedByBlack };
}

let aiTimeoutId: number | null = null;

export const useGameStore = create<GameStore>((set, get) => {
  const initialChess = new Chess();

  return {
    chess: initialChess,
    fen: initialChess.fen(),
    turn: 'w',
    selectedSquare: null,
    hoveredSquare: null,
    lastMove: null,
    moveHistory: [],
    historyIndex: 0,
    capturedByWhite: [],
    capturedByBlack: [],

    gameMode: 'ai',
    aiDifficulty: 'club',
    playerColor: 'w',
    isAiThinking: false,
    soundEnabled: true,
    boardTheme: 'obsidian-gold',
    cameraPreset: 'white',
    cameraPresetTick: 0,

    pendingPromotion: null,

    handTrackingEnabled: false,
    handMirror: true,
    pinchSensitivity: 0.25,
    handCursor: null,
    handTrackerStatus: 'idle',
    handTrackerError: null,
    handFps: 0,
    handDelegate: null,

    setSelectedSquare: (sq) => set({ selectedSquare: sq }),
    setHoveredSquare: (sq) => set({ hoveredSquare: sq }),

    attemptMove: (from, to, promotion) => {
      const state = get();
      const { chess, soundEnabled, moveHistory, historyIndex } = state;

      // Check if this move requires pawn promotion choice
      const piece = chess.get(from);
      if (
        piece &&
        piece.type === 'p' &&
        !promotion &&
        ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'))
      ) {
        const legal = chess.moves({ square: from, verbose: true }).some((m) => m.to === to);
        if (legal) {
          set({ pendingPromotion: { from, to, color: piece.color } });
          return null;
        }
      }

      try {
        const result = chess.move({ from, to, promotion: promotion || 'q' });
        if (!result) return null;

        const nextHistory = moveHistory.slice(0, historyIndex);
        nextHistory.push(result);
        const nextIndex = nextHistory.length;
        const { capturedByWhite, capturedByBlack } = computeCaptured(nextHistory, nextIndex);

        if (soundEnabled) {
          if (chess.isCheckmate() || chess.isDraw()) {
            soundEngine.playGameOver();
          } else if (chess.isCheck()) {
            soundEngine.playCheck();
          } else if (result.captured) {
            soundEngine.playCapture();
          } else {
            soundEngine.playMove();
          }
        }

        set({
          fen: chess.fen(),
          turn: chess.turn(),
          selectedSquare: null,
          pendingPromotion: null,
          moveHistory: nextHistory,
          historyIndex: nextIndex,
          capturedByWhite,
          capturedByBlack,
          lastMove: {
            from: result.from,
            to: result.to,
            piece: result.piece,
            color: result.color,
            captured: result.captured,
            san: result.san,
            timestamp: Date.now(),
          },
        });

        get().triggerAIMoveIfNeeded();
        return result;
      } catch {
        if (soundEnabled) soundEngine.playInvalid();
        return null;
      }
    },

    confirmPromotion: (piece) => {
      const pending = get().pendingPromotion;
      if (!pending) return;
      get().attemptMove(pending.from, pending.to, piece);
    },

    cancelPromotion: () => set({ pendingPromotion: null, selectedSquare: null }),

    triggerAIMoveIfNeeded: () => {
      if (aiTimeoutId !== null) {
        window.clearTimeout(aiTimeoutId);
        aiTimeoutId = null;
      }

      const state = get();
      if (
        state.gameMode !== 'ai' ||
        state.chess.isGameOver() ||
        state.chess.turn() === state.playerColor
      ) {
        set({ isAiThinking: false });
        return;
      }

      set({ isAiThinking: true });
      const currentFen = state.chess.fen();
      const difficulty = state.aiDifficulty;

      aiTimeoutId = window.setTimeout(() => {
        const best = getBestAIMove(currentFen, difficulty);
        set({ isAiThinking: false });
        if (best) {
          // Ensure board didn't reset while thinking
          if (get().fen === currentFen) {
            get().attemptMove(best.from, best.to, best.promotion || 'q');
          }
        }
      }, 420);
    },

    undoMove: () => {
      if (aiTimeoutId !== null) {
        window.clearTimeout(aiTimeoutId);
        aiTimeoutId = null;
      }
      const state = get();
      if (state.historyIndex <= 0) return;

      // In AI mode, undo 2 plies (AI + player) if it's currently player's turn and >= 2 moves exist
      const steps =
        state.gameMode === 'ai' &&
        state.chess.turn() === state.playerColor &&
        state.historyIndex >= 2
          ? 2
          : 1;

      const targetIndex = Math.max(0, state.historyIndex - steps);
      get().jumpToHistory(targetIndex);
    },

    redoMove: () => {
      const state = get();
      if (state.historyIndex >= state.moveHistory.length) return;
      get().jumpToHistory(state.historyIndex + 1);
    },

    jumpToHistory: (index) => {
      if (aiTimeoutId !== null) {
        window.clearTimeout(aiTimeoutId);
        aiTimeoutId = null;
      }
      const state = get();
      const clamped = Math.max(0, Math.min(index, state.moveHistory.length));
      const { chess, moveHistory } = state;
      chess.reset();
      let last: Move | null = null;
      for (let i = 0; i < clamped; i++) {
        last = chess.move(moveHistory[i].san);
      }
      const { capturedByWhite, capturedByBlack } = computeCaptured(moveHistory, clamped);
      set({
        fen: chess.fen(),
        turn: chess.turn(),
        historyIndex: clamped,
        selectedSquare: null,
        pendingPromotion: null,
        isAiThinking: false,
        capturedByWhite,
        capturedByBlack,
        lastMove: last
          ? {
              from: last.from,
              to: last.to,
              piece: last.piece,
              color: last.color,
              captured: last.captured,
              san: last.san,
              timestamp: Date.now(),
            }
          : null,
      });
    },

    resetGame: () => {
      if (aiTimeoutId !== null) {
        window.clearTimeout(aiTimeoutId);
        aiTimeoutId = null;
      }
      const { chess } = get();
      chess.reset();
      set({
        fen: chess.fen(),
        turn: 'w',
        selectedSquare: null,
        hoveredSquare: null,
        lastMove: null,
        moveHistory: [],
        historyIndex: 0,
        capturedByWhite: [],
        capturedByBlack: [],
        pendingPromotion: null,
        isAiThinking: false,
      });
    },

    setGameMode: (mode) => {
      set({ gameMode: mode });
      if (mode === 'ai') {
        get().triggerAIMoveIfNeeded();
      }
    },

    setAiDifficulty: (diff) => set({ aiDifficulty: diff }),
    setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),
    setBoardTheme: (theme) => set({ boardTheme: theme }),
    setCameraPreset: (preset) =>
      set((s) => ({ cameraPreset: preset, cameraPresetTick: s.cameraPresetTick + 1 })),
    setHandTrackingEnabled: (enabled) =>
      set({
        handTrackingEnabled: enabled,
        handCursor: enabled ? get().handCursor : null,
        handTrackerStatus: enabled ? 'loading' : 'idle',
        handTrackerError: null,
      }),
    setHandMirror: (mirror) => set({ handMirror: mirror }),
    setPinchSensitivity: (val) => set({ pinchSensitivity: val }),
    setHandCursor: (cursor) => set({ handCursor: cursor }),
    setHandTrackerMeta: (meta) =>
      set((s) => ({
        handTrackerStatus: meta.status ?? s.handTrackerStatus,
        handTrackerError: meta.error !== undefined ? meta.error : s.handTrackerError,
        handFps: meta.fps ?? s.handFps,
        handDelegate: meta.delegate !== undefined ? meta.delegate : s.handDelegate,
      })),
  };
});

import React, { useState } from 'react';
import {
  Bot,
  Camera,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  Hand,
  HelpCircle,
  Palette,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PieceSymbol } from 'chess.js';
import { BoardTheme, CameraPreset, useGameStore } from '../store/useGameStore';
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

const THEME_CYCLE: BoardTheme[] = ['obsidian-gold', 'emerald-marble', 'midnight-cyan'];

const GameHUD: React.FC = () => {
  const [historyOpen, setHistoryOpen] = useState(true);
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
  const handTrackingEnabled = useGameStore((s) => s.handTrackingEnabled);
  const pendingPromotion = useGameStore((s) => s.pendingPromotion);

  const undoMove = useGameStore((s) => s.undoMove);
  const redoMove = useGameStore((s) => s.redoMove);
  const jumpToHistory = useGameStore((s) => s.jumpToHistory);
  const resetGame = useGameStore((s) => s.resetGame);
  const setGameMode = useGameStore((s) => s.setGameMode);
  const setAiDifficulty = useGameStore((s) => s.setAiDifficulty);
  const setSoundEnabled = useGameStore((s) => s.setSoundEnabled);
  const setBoardTheme = useGameStore((s) => s.setBoardTheme);
  const setCameraPreset = useGameStore((s) => s.setCameraPreset);
  const setHandTrackingEnabled = useGameStore((s) => s.setHandTrackingEnabled);
  const confirmPromotion = useGameStore((s) => s.confirmPromotion);
  const cancelPromotion = useGameStore((s) => s.cancelPromotion);

  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isDraw = chess.isDraw();
  const isCheck = chess.isCheck();
  const isGameOver = chess.isGameOver();

  const whiteMat = capturedByWhite.reduce((sum, p) => sum + PIECE_POINTS[p], 0);
  const blackMat = capturedByBlack.reduce((sum, p) => sum + PIECE_POINTS[p], 0);
  const matDiff = whiteMat - blackMat;

  const statusBadge = () => {
    if (isCheckmate) {
      return {
        label: `Checkmate — ${turn === 'w' ? 'Black' : 'White'} Wins`,
        cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
      };
    }
    if (isStalemate || isDraw) {
      return {
        label: isStalemate ? 'Stalemate — Draw' : 'Draw',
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
        label: `${turn === 'w' ? 'White' : 'Black'} in Check!`,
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

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(boardTheme);
    setBoardTheme(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]);
  };

  const presets: { id: CameraPreset; label: string }[] = [
    { id: 'white', label: 'White' },
    { id: 'black', label: 'Black' },
    { id: 'overhead', label: 'Top' },
    { id: 'cinematic', label: 'Angle' },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Brand & Live Turn Status */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center">
              <Crown size={17} className="text-amber-400" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide text-white leading-none">
                AETHER <span className="gold-gradient-text">CHESS</span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border ${badge.cls}`}>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      turn === 'w' ? 'bg-amber-100' : 'bg-slate-400 ring-1 ring-white/40'
                    }`}
                  />
                  {badge.label}
                </span>
              </div>
            </div>
          </div>

          {/* Captured Material Pill */}
          {(capturedByWhite.length > 0 || capturedByBlack.length > 0) && (
            <div className="glass-pill rounded-xl px-3 py-1.5 flex flex-col gap-1 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 text-[10px] uppercase tracking-wider">White</span>
                <div className="flex items-center gap-0.5 text-amber-200/90 text-sm leading-none">
                  {capturedByWhite.map((p, i) => (
                    <span key={i}>{PIECE_UNICODE[p]}</span>
                  ))}
                  {matDiff > 0 && (
                    <span className="ml-1 text-[10px] font-mono-code text-emerald-400">+{matDiff}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 text-[10px] uppercase tracking-wider">Black</span>
                <div className="flex items-center gap-0.5 text-slate-300 text-sm leading-none">
                  {capturedByBlack.map((p, i) => (
                    <span key={i}>{PIECE_UNICODE[p]}</span>
                  ))}
                  {matDiff < 0 && (
                    <span className="ml-1 text-[10px] font-mono-code text-emerald-400">+{Math.abs(matDiff)}</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Primary Controls Toolbar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          {/* Hand Tracking Prominent Toggle */}
          <button
            onClick={() => setHandTrackingEnabled(!handTrackingEnabled)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
              handTrackingEnabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.2)]'
                : 'glass-pill text-amber-200 hover:bg-amber-400/15 hover:border-amber-400/40'
            }`}
          >
            <Hand size={15} />
            <span className="hidden sm:inline">
              {handTrackingEnabled ? 'Hand Tracking On' : 'Enable Hand Tracking'}
            </span>
          </button>

          {/* Mode Toggle */}
          <div className="glass-pill rounded-xl p-1 hidden md:flex items-center gap-1">
            <button
              onClick={() => setGameMode('ai')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                gameMode === 'ai' ? 'bg-amber-400/20 text-amber-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bot size={13} />
              AI
            </button>
            <button
              onClick={() => setGameMode('pvp')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                gameMode === 'pvp' ? 'bg-amber-400/20 text-amber-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users size={13} />
              2P
            </button>
            {gameMode === 'ai' && (
              <select
                value={aiDifficulty}
                onChange={(e) => setAiDifficulty(e.target.value as 'casual' | 'club' | 'master')}
                className="bg-transparent text-sky-300 text-xs font-medium pl-1 pr-1.5 py-1 outline-none cursor-pointer"
                aria-label="AI Difficulty"
              >
                <option value="casual" className="bg-slate-900">Casual</option>
                <option value="club" className="bg-slate-900">Club</option>
                <option value="master" className="bg-slate-900">Master</option>
              </select>
            )}
          </div>

          {/* Camera View Presets */}
          <div className="glass-pill rounded-xl p-1 hidden lg:flex items-center gap-0.5">
            <Eye size={13} className="text-slate-400 mx-1.5" />
            {presets.map((p) => (
              <button
                key={p.id}
                onClick={() => setCameraPreset(p.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  cameraPreset === p.id
                    ? 'bg-white/15 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Utility Icon Buttons */}
          <div className="glass-pill rounded-xl p-1 flex items-center gap-0.5">
            <button
              onClick={cycleTheme}
              title="Switch Board Theme"
              className="p-2 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-white/10 transition-colors"
            >
              <Palette size={15} />
            </button>
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Mute Audio' : 'Enable Audio'}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button
              onClick={() => setShowHelp(true)}
              title="Controls & Gestures"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <HelpCircle size={15} />
            </button>
            <button
              onClick={resetGame}
              title="Reset Game"
              className="p-2 rounded-lg text-slate-300 hover:text-rose-300 hover:bg-white/10 transition-colors"
            >
              <RotateCcw size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Move History (left) + Hand Tracker PiP (right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Collapsible Move History & Undo/Redo Dock */}
        <div className="pointer-events-auto flex items-end gap-2">
          {historyOpen ? (
            <div className="glass-panel rounded-2xl w-60 max-h-64 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Move History
                </span>
                <button
                  onClick={() => setHistoryOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors"
                  title="Collapse History"
                >
                  <ChevronLeft size={14} />
                </button>
              </div>

              <div className="overflow-y-auto flex-1 px-2 py-1.5 space-y-0.5 min-h-[76px]">
                {movePairs.length === 0 ? (
                  <p className="text-[11px] text-slate-500 text-center py-5">
                    Make a move to begin
                  </p>
                ) : (
                  movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[28px_1fr_1fr] items-center text-xs font-mono-code rounded-md"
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

              {/* Undo / Redo Footer */}
              <div className="flex items-center justify-between gap-1 px-2 py-1.5 border-t border-white/10 bg-black/25">
                <button
                  onClick={undoMove}
                  disabled={historyIndex === 0}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  <Undo2 size={13} />
                  Undo
                </button>
                <div className="w-px h-4 bg-white/10" />
                <button
                  onClick={redoMove}
                  disabled={historyIndex >= moveHistory.length}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  Redo
                  <Redo2 size={13} />
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setHistoryOpen(true)}
              className="glass-pill rounded-xl px-3 py-2 text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5"
            >
              <span>Moves ({moveHistory.length})</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>

        {/* Right: Hand Tracker Studio PiP */}
        <div className="pointer-events-auto">
          {handTrackingEnabled && <HandTracker />}
        </div>
      </div>

      {/* PAWN PROMOTION MODAL */}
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
            <button
              onClick={cancelPromotion}
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER BANNER */}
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

      {/* HELP & GESTURE GUIDE MODAL */}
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
              Controls &amp; Hand Gestures
            </h2>

            <div className="space-y-4 text-sm">
              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <h3 className="font-semibold text-amber-300 mb-2">Spatial Hand Tracking</h3>
                <ul className="space-y-1.5 text-slate-300 text-xs leading-relaxed">
                  <li>• Hold your hand inside the gold dashed frame in the camera preview.</li>
                  <li>• Move your index finger to glide the 3D holographic reticle across the board.</li>
                  <li>• <strong className="text-white">Pinch thumb &amp; index together</strong> over one of your pieces to lift it.</li>
                  <li>• Glide to any glowing <span className="text-emerald-300">green</span> or <span className="text-rose-300">red</span> legal square and <strong className="text-white">release</strong> to drop.</li>
                  <li>• Use the slider icon in the camera bar to tune pinch sensitivity or mirror mode.</li>
                </ul>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <h3 className="font-semibold text-sky-300 mb-2">Mouse &amp; Camera</h3>
                <ul className="space-y-1.5 text-slate-300 text-xs leading-relaxed">
                  <li>• Click a piece to see legal moves, click a target square to move.</li>
                  <li>• Drag anywhere to orbit the 3D board, scroll to zoom, right-drag to pan.</li>
                  <li>• Switch camera presets (White / Black / Top / Angle) anytime from the top bar.</li>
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

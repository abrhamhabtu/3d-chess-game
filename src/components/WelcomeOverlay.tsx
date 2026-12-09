import React from 'react';
import { Bot, Crown, Hand, MousePointer2, Sparkles, Users } from 'lucide-react';
import { useGameStore, BoardTheme } from '../store/useGameStore';
import { AIDifficulty } from '../engine/chessAI';

interface WelcomeOverlayProps {
  onStart: (withHandTracking: boolean) => void;
}

const THEMES: { id: BoardTheme; label: string; swatch: string }[] = [
  { id: 'obsidian-gold', label: 'Obsidian Gold', swatch: 'from-amber-300 to-amber-600' },
  { id: 'emerald-marble', label: 'Emerald Marble', swatch: 'from-emerald-300 to-teal-700' },
  { id: 'midnight-cyan', label: 'Cyber Slate', swatch: 'from-sky-300 to-cyan-600' },
];

const DIFFICULTIES: { id: AIDifficulty; label: string }[] = [
  { id: 'casual', label: 'Casual' },
  { id: 'club', label: 'Club' },
  { id: 'master', label: 'Master' },
];

const WelcomeOverlay: React.FC<WelcomeOverlayProps> = ({ onStart }) => {
  const gameMode = useGameStore((s) => s.gameMode);
  const aiDifficulty = useGameStore((s) => s.aiDifficulty);
  const boardTheme = useGameStore((s) => s.boardTheme);
  const setGameMode = useGameStore((s) => s.setGameMode);
  const setAiDifficulty = useGameStore((s) => s.setAiDifficulty);
  const setBoardTheme = useGameStore((s) => s.setBoardTheme);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-gradient-to-b from-[#070a12]/55 via-[#070a12]/40 to-[#070a12]/80 pointer-events-auto">
      <div className="glass-panel rounded-3xl max-w-lg w-full p-7 sm:p-8 text-center relative overflow-hidden">
        {/* Top subtle gold glow bar */}
        <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/25 text-amber-300 text-xs font-medium mb-4">
          <Sparkles size={13} />
          <span>MediaPipe GPU Hand Tracking + 3D Studio Engine</span>
        </div>

        <div className="flex items-center justify-center gap-3 mb-2">
          <Crown className="text-amber-400" size={34} />
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white">
            AETHER <span className="gold-gradient-text">CHESS</span>
          </h1>
        </div>

        <p className="text-slate-300/90 text-sm sm:text-base max-w-md mx-auto mb-6 leading-relaxed">
          Pinch the air to lift sculpted 3D pieces, glide across the board with a holographic reticle, and drop to execute your move.
        </p>

        {/* Mode & AI selector */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <button
            onClick={() => setGameMode('ai')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium border transition-all ${
              gameMode === 'ai'
                ? 'bg-amber-400/15 border-amber-400/50 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.12)]'
                : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
            }`}
          >
            <Bot size={16} />
            Play vs AI
          </button>
          <button
            onClick={() => setGameMode('pvp')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium border transition-all ${
              gameMode === 'pvp'
                ? 'bg-amber-400/15 border-amber-400/50 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.12)]'
                : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
            }`}
          >
            <Users size={16} />
            2-Player Local
          </button>
        </div>

        {gameMode === 'ai' && (
          <div className="flex items-center justify-center gap-2 mb-5">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                onClick={() => setAiDifficulty(d.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  aiDifficulty === d.id
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {d.label} AI
              </button>
            ))}
          </div>
        )}

        {/* Board Aesthetic Selector */}
        <div className="flex items-center justify-center gap-2 mb-7">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => setBoardTheme(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                boardTheme === t.id
                  ? 'bg-white/10 border-white/30 text-white'
                  : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${t.swatch}`} />
              {t.label}
            </button>
          ))}
        </div>

        {/* Primary Launch Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => onStart(true)}
            className="flex-1 inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-semibold text-sm shadow-[0_10px_30px_rgba(245,158,11,0.35)] transition-all active:scale-[0.98]"
          >
            <Hand size={18} />
            Play with Hand Tracking
          </button>
          <button
            onClick={() => onStart(false)}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-100 font-medium text-sm transition-all active:scale-[0.98]"
          >
            <MousePointer2 size={16} />
            Mouse Only
          </button>
        </div>

        <p className="mt-5 text-[11px] text-slate-400">
          Both mouse &amp; hand controls work seamlessly together — toggle camera anytime.
        </p>
      </div>
    </div>
  );
};

export default WelcomeOverlay;

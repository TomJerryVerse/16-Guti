import React from 'react';
import { Flame, Trash2, Trophy, X, Zap } from 'lucide-react';
import type { GameStats } from '../types/game';

interface StatsModalProps {
  stats: GameStats;
  onClear: () => void;
  onClose: () => void;
}

function formatTimeAgo(ts: number): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  stats,
  onClear,
  onClose,
}) => {
  const winRate =
    stats.total > 0 ? Math.round((stats.wins / stats.total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 px-4 py-4 modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label="Match stats and history"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] max-h-[86dvh] rounded-2xl bg-[#261812] border border-[#d99b38]/80 shadow-[0_24px_60px_rgba(0,0,0,0.62)] flex flex-col overflow-hidden modal-card-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#6e4c34]/55">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#d99b38]" />
            <h2 className="font-f4t text-base font-bold text-[#f8efe2]">
              Stats &amp; History
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-[#1c110d] border border-[#6e4c34]/60 text-[#ccb59c] hover:text-[#f8efe2] flex items-center justify-center cursor-pointer transition"
            aria-label="Close stats"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5 overflow-y-auto nice-scroll">
          {/* Summary cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#1c110d] border border-[#6e4c34]/45 px-2.5 py-2 text-center">
              <div className="font-f4t text-[18px] font-bold text-[#f8efe2] tabular-nums leading-tight">
                {stats.wins}–{stats.losses}
              </div>
              <div className="font-f4t text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider mt-0.5">
                W – L
              </div>
            </div>
            <div className="rounded-xl bg-[#1c110d] border border-[#6e4c34]/45 px-2.5 py-2 text-center">
              <div className="font-f4t text-[18px] font-bold text-[#d99b38] tabular-nums leading-tight">
                {winRate}%
              </div>
              <div className="font-f4t text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider mt-0.5">
                Win Rate
              </div>
            </div>
            <div className="rounded-xl bg-[#1c110d] border border-[#6e4c34]/45 px-2.5 py-2 text-center">
              <div className="font-f4t text-[18px] font-bold text-[#f8efe2] tabular-nums leading-tight">
                {stats.draws}
              </div>
              <div className="font-f4t text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider mt-0.5">
                Draws
              </div>
            </div>
          </div>

          {/* Streak & Combo highlights */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#2f1d14] border border-[#d99b38]/40 px-3 py-2 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#d99b38]/18 text-[#d99b38] flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-f4t text-sm font-bold text-[#f8efe2] tabular-nums leading-tight">
                  {stats.currentStreak}
                  <span className="text-[11px] font-normal text-[#ccb59c] ml-1">
                    (Best {stats.bestStreak})
                  </span>
                </div>
                <div className="font-f4t text-[10px] text-[#ccb59c]">
                  Win Streak
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#2f1d14] border border-[#d99b38]/40 px-3 py-2 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#c9563c]/22 text-[#fb923c] flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-f4t text-sm font-bold text-[#f8efe2] tabular-nums leading-tight">
                  {stats.bestCombo >= 2 ? `×${stats.bestCombo}` : '—'}
                </div>
                <div className="font-f4t text-[10px] text-[#ccb59c]">
                  Best Combo
                </div>
              </div>
            </div>
          </div>

          {/* Match history */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-f4t text-[11px] font-semibold uppercase tracking-wider text-[#ccb59c]">
                Recent Matches ({stats.history.length})
              </span>
              {stats.history.length > 0 && (
                <button
                  type="button"
                  onClick={onClear}
                  className="font-f4t text-[11px] text-[#ccb59c] hover:text-[#f87171] inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            {stats.history.length === 0 ? (
              <div className="rounded-xl bg-[#1c110d]/80 border border-[#6e4c34]/30 px-3 py-6 text-center font-f4t text-xs text-[#ccb59c]">
                No matches played yet. Finish a game to see your streak and history!
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[210px] overflow-y-auto nice-scroll pr-0.5">
                {stats.history.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#1c110d] border border-[#6e4c34]/35 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                          m.outcome === 'win'
                            ? 'bg-[#173d2d] text-[#6ee7b7] border border-[#34c77b]/40'
                            : m.outcome === 'loss'
                            ? 'bg-[#461817] text-[#fca5a5] border border-[#e0524e]/40'
                            : 'bg-[#362b0c] text-[#fde68a] border border-[#d99b38]/40'
                        }`}
                      >
                        {m.outcome}
                      </span>
                      <div className="min-w-0">
                        <div className="font-f4t text-xs font-semibold text-[#f8efe2] truncate">
                          vs {m.opponentLabel}
                        </div>
                        <div className="font-f4t text-[10px] text-[#ccb59c] truncate">
                          {m.reason ?? (m.mode === 'solo' ? 'Solo vs Bot' : m.mode === 'local' ? 'Local 2P' : 'Friends Match')}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-f4t text-xs font-bold text-[#e3ad54] tabular-nums">
                        {m.myCaptures} – {m.oppCaptures}
                      </div>
                      <div className="font-f4t text-[10px] text-[#ccb59c]/80">
                        {formatTimeAgo(m.timestamp)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

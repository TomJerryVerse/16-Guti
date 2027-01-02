import type { GameStats, MatchRecord } from '../types/game';

const STATS_STORAGE_KEY = 'guti16_stats_v1';
const MAX_HISTORY_ITEMS = 20;

export const EMPTY_STATS: GameStats = {
  total: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  currentStreak: 0,
  bestStreak: 0,
  bestCombo: 0,
  history: [],
};

export function loadStats(): GameStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATS, history: [] };
    const parsed = JSON.parse(raw) as Partial<GameStats>;
    return {
      total: Number.isFinite(parsed.total) ? Math.max(0, parsed.total!) : 0,
      wins: Number.isFinite(parsed.wins) ? Math.max(0, parsed.wins!) : 0,
      losses: Number.isFinite(parsed.losses) ? Math.max(0, parsed.losses!) : 0,
      draws: Number.isFinite(parsed.draws) ? Math.max(0, parsed.draws!) : 0,
      currentStreak: Number.isFinite(parsed.currentStreak)
        ? Math.max(0, parsed.currentStreak!)
        : 0,
      bestStreak: Number.isFinite(parsed.bestStreak)
        ? Math.max(0, parsed.bestStreak!)
        : 0,
      bestCombo: Number.isFinite(parsed.bestCombo)
        ? Math.max(0, parsed.bestCombo!)
        : 0,
      history: Array.isArray(parsed.history)
        ? parsed.history.slice(0, MAX_HISTORY_ITEMS)
        : [],
    };
  } catch {
    return { ...EMPTY_STATS, history: [] };
  }
}

export function saveStats(stats: GameStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage issues in restricted iframes
  }
}

export function recordMatchResult(
  current: GameStats,
  entry: Omit<MatchRecord, 'id' | 'timestamp'>
): GameStats {
  const isWin = entry.outcome === 'win';
  const isLoss = entry.outcome === 'loss';
  const nextStreak = isWin ? current.currentStreak + 1 : isLoss ? 0 : current.currentStreak;
  const record: MatchRecord = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
  };

  const next: GameStats = {
    total: current.total + 1,
    wins: current.wins + (isWin ? 1 : 0),
    losses: current.losses + (isLoss ? 1 : 0),
    draws: current.draws + (!isWin && !isLoss ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: Math.max(current.bestStreak, nextStreak),
    bestCombo: current.bestCombo,
    history: [record, ...current.history].slice(0, MAX_HISTORY_ITEMS),
  };
  saveStats(next);
  return next;
}

export function recordBestCombo(current: GameStats, comboCount: number): GameStats {
  if (comboCount <= current.bestCombo) return current;
  const next: GameStats = { ...current, bestCombo: comboCount };
  saveStats(next);
  return next;
}

export function clearStats(): GameStats {
  const fresh: GameStats = { ...EMPTY_STATS, history: [] };
  saveStats(fresh);
  return fresh;
}

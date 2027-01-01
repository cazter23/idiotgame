// Shared two-round local PvP match evaluation and round-end bookkeeping.
// Used by both The Auditor's Shift and Keep Your Friend Alive so their rules stay identical.

import type { PlayerSlot } from './coop';

export type TwoRoundEndReason = 'goal' | 'mercy' | 'cutoff';
export type TwoRoundVerdictReason = 'deaths' | 'time' | 'progress' | 'tie';

/** Fields common to every per-round result snapshot used for match scoring. */
export interface TwoRoundResult {
  guardianActor: PlayerSlot;
  deaths: number;
  timeMs: number;
  progress: number;
  reachedGoal: boolean;
  mercyEnded: boolean;
  earlyCutoff: boolean;
}

export interface TwoRoundOutcome {
  winner: PlayerSlot | null;
  loser: PlayerSlot | null;
  reason: TwoRoundVerdictReason;
}

export interface TwoRoundRoundConfig {
  round: 1 | 2;
  targetDeaths?: number;
  round1Clean?: boolean;
}

/** Mutable round-end fields shared by mode runtimes. */
export interface TwoRoundEndState {
  roundEnded: boolean;
  roundEndReason: TwoRoundEndReason | null;
  roundEndedAt: number | null;
  mercyEnded: boolean;
  earlyCutoff: boolean;
}

/**
 * Determine the final 2-round verdict:
 * - Fewest deaths as Guardian wins; tiebreak is fastest completion time (ms).
 * - If both Guardians hit the mercy cap, furthest progress wins (or a tie if equal).
 */
export function evaluateTwoRoundMatch(r1: TwoRoundResult, r2: TwoRoundResult): TwoRoundOutcome {
  const mk = (winner: PlayerSlot | null, reason: TwoRoundVerdictReason): TwoRoundOutcome => ({
    winner,
    loser: winner === 1 ? 2 : winner === 2 ? 1 : null,
    reason,
  });

  const r1Clean = r1.reachedGoal && !r1.mercyEnded && !r1.earlyCutoff;
  const r2Clean = r2.reachedGoal && !r2.mercyEnded && !r2.earlyCutoff;

  if (r1.mercyEnded && r2.mercyEnded) {
    if (Math.abs(r1.progress - r2.progress) > 1e-4) {
      return mk(r1.progress > r2.progress ? r1.guardianActor : r2.guardianActor, 'progress');
    }
    return mk(null, 'tie');
  }

  if (r1Clean && !r2Clean) return mk(r1.guardianActor, 'deaths');
  if (r2Clean && !r1Clean) return mk(r2.guardianActor, 'deaths');

  if (r1.deaths !== r2.deaths) {
    return mk(r1.deaths < r2.deaths ? r1.guardianActor : r2.guardianActor, 'deaths');
  }
  const t1 = Math.round(r1.timeMs);
  const t2 = Math.round(r2.timeMs);
  if (t1 !== t2) {
    return mk(t1 < t2 ? r1.guardianActor : r2.guardianActor, 'time');
  }
  return mk(null, 'tie');
}

/** Apply early-cutoff / mercy-cap round ending after a death. Returns the ending reason, or null if still live. */
export function recordRoundDeathEnd(
  state: TwoRoundEndState,
  config: TwoRoundRoundConfig,
  deaths: number,
  now: number,
  mercyDeathCap: number,
): TwoRoundEndReason | null {
  if (state.roundEnded) return null;
  const earlyCutoff =
    config.round === 2 &&
    Boolean(config.round1Clean) &&
    config.targetDeaths !== undefined &&
    deaths > config.targetDeaths;
  const mercy = deaths >= mercyDeathCap;
  if (!earlyCutoff && !mercy) return null;
  state.roundEnded = true;
  state.mercyEnded = mercy;
  state.earlyCutoff = earlyCutoff;
  state.roundEndReason = earlyCutoff ? 'cutoff' : 'mercy';
  state.roundEndedAt = now;
  return state.roundEndReason;
}

/** Mark a round won at its goal (no-op if already ended). */
export function recordRoundGoalWin(
  state: TwoRoundEndState & { bestX: number },
  goalX: number,
  now: number,
): boolean {
  if (state.roundEnded) return false;
  state.roundEnded = true;
  state.roundEndReason = 'goal';
  state.roundEndedAt = now;
  state.bestX = Math.max(state.bestX, goalX);
  return true;
}

/** Frozen 0..1 progress for a round snapshot toward its goal. */
export function roundProgress(startX: number, goalX: number, bestX: number, reachedGoal: boolean): number {
  if (reachedGoal) return 1;
  return Math.max(0, Math.min(1, (bestX - startX) / Math.max(1, goalX - startX)));
}

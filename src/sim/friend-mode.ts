import { resolveAuditorGoalX, type ShiftLength } from './auditor-shift';
import type { PlayerSlot } from './coop';
import type { LevelDef } from './level';

/** Live player-controlled sabotage input for Playable Gary (pure data, zero DOM). */
export interface FriendInputState {
  /** Horizontal steering: -1 brake/reverse, 0 natural uphill bias, +1 forward sprint. */
  moveX: -1 | 0 | 1;
  /** Edge-triggered jump request (consumed on the next sim tick). */
  jumpPressed: boolean;
  /** Edge-triggered Ragdoll Dive / Hug Lunge request (consumed on the next sim tick). */
  divePressed: boolean;
}

/** Pure match configuration for one round of Keep Your Friend Alive (1v1 local PvP). */
export interface FriendModeConfig {
  guardianActor: PlayerSlot;
  garyActor: PlayerSlot;
  shiftLength: ShiftLength;
  round: 1 | 2;
  /** Round 1 Guardian death count (set on Round 2 for HUD display and early cutoff). */
  targetDeaths?: number;
  /** True when Round 1 finished cleanly without hitting the 10-death mercy cap. */
  round1Clean?: boolean;
}

/** Per-round sabotage tallies recorded for the Playable Gary player. */
export interface FriendSabotageStats {
  jumps: number;
  dives: number;
  sunPulls: number;
}

/** Frozen end-of-round summary used for Shift Change intermission and the final verdict. */
export interface FriendRoundResult {
  round: 1 | 2;
  guardianActor: PlayerSlot;
  garyActor: PlayerSlot;
  deaths: number;
  timeMs: number;
  shrines: number;
  /** 0..1 progress from level start toward the round's goal X. */
  progress: number;
  reachedGoal: boolean;
  mercyEnded: boolean;
  earlyCutoff: boolean;
  garyStats: FriendSabotageStats;
}

export type FriendStamp = 'PROMOTED' | 'FIRED' | 'MUTUALLY DOOMED';

export interface FriendMatchVerdict {
  winner: PlayerSlot | null;
  loser: PlayerSlot | null;
  tied: boolean;
  reason: 'deaths' | 'time' | 'progress' | 'tie';
  stampFor(player: PlayerSlot): FriendStamp;
}

export type FriendRoundEndReason = 'goal' | 'mercy' | 'cutoff';

export function createFriendStats(): FriendSabotageStats {
  return { jumps: 0, dives: 0, sunPulls: 0 };
}

export function friendActorRole(config: FriendModeConfig, actor: PlayerSlot): 'guardian' | 'gary' {
  return actor === config.garyActor ? 'gary' : 'guardian';
}

/** Reuse the shared Quick Shift 2-checkpoint goal calculation. */
export function resolveFriendGoalX(
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
  shiftLength: ShiftLength,
): number {
  return resolveAuditorGoalX(level, shiftLength);
}

/** Build the Round 2 configuration by swapping Guardian and Playable Gary roles on the same mountain. */
export function swapFriendModeForRound2(
  round1Config: FriendModeConfig,
  round1Result: FriendRoundResult,
): FriendModeConfig {
  return {
    guardianActor: round1Config.garyActor,
    garyActor: round1Config.guardianActor,
    shiftLength: round1Config.shiftLength,
    round: 2,
    targetDeaths: round1Result.deaths,
    round1Clean: round1Result.reachedGoal && !round1Result.mercyEnded,
  };
}

/**
 * Determine the final 2-round Keep Your Friend Alive verdict:
 * - Fewest deaths as Guardian wins; tiebreak is fastest completion time (ms).
 * - If both Guardians hit the 10-death mercy cap, furthest progress wins (or MUTUALLY DOOMED if equal).
 */
export function evaluateFriendMatch(r1: FriendRoundResult, r2: FriendRoundResult): FriendMatchVerdict {
  const mk = (
    winner: PlayerSlot | null,
    reason: FriendMatchVerdict['reason'],
  ): FriendMatchVerdict => {
    const loser: PlayerSlot | null = winner === 1 ? 2 : winner === 2 ? 1 : null;
    const tied = winner === null;
    return {
      winner,
      loser,
      tied,
      reason,
      stampFor(player: PlayerSlot): FriendStamp {
        if (winner === null) return 'MUTUALLY DOOMED';
        return player === winner ? 'PROMOTED' : 'FIRED';
      },
    };
  };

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

/** Live per-round Keep Your Friend Alive state owned by Sim. */
export interface FriendModeRuntime {
  readonly config: FriendModeConfig;
  readonly goalX: number;
  input: FriendInputState;
  /** Furthest X reached since the last stall reset (used for anti-stall Sun Pull). */
  stallWatermarkX: number;
  /** Accumulated ms without advancing past `stallWatermarkX + sunPullAdvancePx`. */
  stallMs: number;
  roundEnded: boolean;
  roundEndReason: FriendRoundEndReason | null;
  roundEndedAt: number | null;
  mercyEnded: boolean;
  earlyCutoff: boolean;
  readonly stats: FriendSabotageStats;
  /** Furthest Gary X coordinate reached during this round (used for mercy-cap tiebreak). */
  bestX: number;
}

export function createFriendModeRuntime(
  config: FriendModeConfig,
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
): FriendModeRuntime {
  return {
    config: { ...config },
    goalX: resolveFriendGoalX(level, config.shiftLength),
    input: { moveX: 0, jumpPressed: false, divePressed: false },
    stallWatermarkX: level.start.x,
    stallMs: 0,
    roundEnded: false,
    roundEndReason: null,
    roundEndedAt: null,
    mercyEnded: false,
    earlyCutoff: false,
    stats: createFriendStats(),
    bestX: level.start.x,
  };
}

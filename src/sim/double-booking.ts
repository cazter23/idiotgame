import { resolveAuditorGoalX, type ShiftLength } from './auditor-shift';
import type { PlayerSlot } from './coop';
import type { LevelDef, Pt } from './level';
import { audacity } from './levels/mt-audacity';
import { resort } from './levels/resort';
import type { PowerKind } from './powers';

/** Pure race configuration for Double Booking (2-player same-screen mountain race). */
export interface DoubleBookingConfig {
  shiftLength: ShiftLength;
}

/** Per-player tallies recorded during a Double Booking race. */
export interface DoubleBookingPlayerStats {
  deaths: number;
  warps: number;
  saves: number;
  sabotageKills: number;
  friendlyFireDeaths: number;
  casts: number;
  faithSpent: number;
}

export interface DoubleBookingStats {
  1: DoubleBookingPlayerStats;
  2: DoubleBookingPlayerStats;
}

/** Frozen end-of-race summary used by the 2-column Heaven HR Race Report. */
export interface DoubleBookingResult {
  winner: PlayerSlot | null;
  tied: boolean;
  goalX: number;
  timeMs: number;
  progress: Record<PlayerSlot, number>;
  stats: DoubleBookingStats;
}

/** Live per-race Double Booking state owned by Sim. */
export interface DoubleBookingRuntime {
  readonly config: DoubleBookingConfig;
  readonly goalX: number;
  /** Shared furthest safe checkpoint reached by either racer (used for rubber-band warps). */
  leaderCheckpoint: Pt;
  /** Per-Gary respawn checkpoint (updated independently on shrines, checkpoints, and warps). */
  readonly checkpoints: Record<PlayerSlot, Pt>;
  readonly stats: DoubleBookingStats;
  /** Sim timestamp when each Gary first dropped beyond `maxSeparationPx` behind the leader, or null. */
  readonly trailingSince: Record<PlayerSlot, number | null>;
  raceEnded: boolean;
  winner: PlayerSlot | null;
  tied: boolean;
  endedAt: number | null;
  /** Furthest X reached by each Gary during the race. */
  readonly bestX: Record<PlayerSlot, number>;
  /** `powerContacts[victim][caster]` = latest sim timestamp caster's power touched victim Gary. */
  readonly powerContacts: Record<PlayerSlot, Record<PlayerSlot, number>>;
  /** Most recent power kind that contacted each Gary (for attribution / flavor). */
  readonly lastPowerKind: Record<PlayerSlot, PowerKind | null>;
  /** Independent respawn timer per Gary (null while alive or after race ends). */
  readonly respawnAt: Record<PlayerSlot, number | null>;
  /** Per-player shrine counts (isolated Faith regen in Double Booking). */
  readonly shrineCounts: Record<PlayerSlot, number>;
  /** Per-player devotion streaks (isolated Divine Flow regen/discount in Double Booking). */
  readonly devotionStreaks: Record<PlayerSlot, number>;
}

export function createDoubleBookingStats(): DoubleBookingStats {
  return {
    1: { deaths: 0, warps: 0, saves: 0, sabotageKills: 0, friendlyFireDeaths: 0, casts: 0, faithSpent: 0 },
    2: { deaths: 0, warps: 0, saves: 0, sabotageKills: 0, friendlyFireDeaths: 0, casts: 0, faithSpent: 0 },
  };
}

/** Resolve race goal X: summit for Full Mountain, or 2nd checkpoint for Quick Shift. */
export function resolveDoubleBookingGoalX(
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
  shiftLength: ShiftLength,
): number {
  return resolveAuditorGoalX(level, shiftLength);
}

export function createDoubleBookingRuntime(
  config: DoubleBookingConfig,
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
): DoubleBookingRuntime {
  const start: Pt = { x: level.start.x, y: level.start.y };
  return {
    config: { ...config },
    goalX: resolveDoubleBookingGoalX(level, config.shiftLength),
    leaderCheckpoint: { ...start },
    checkpoints: { 1: { ...start }, 2: { ...start } },
    stats: createDoubleBookingStats(),
    trailingSince: { 1: null, 2: null },
    raceEnded: false,
    winner: null,
    tied: false,
    endedAt: null,
    bestX: { 1: level.start.x, 2: level.start.x },
    powerContacts: {
      1: { 1: -1e9, 2: -1e9 },
      2: { 1: -1e9, 2: -1e9 },
    },
    lastPowerKind: { 1: null, 2: null },
    respawnAt: { 1: null, 2: null },
    shrineCounts: { 1: 0, 2: 0 },
    devotionStreaks: { 1: 0, 2: 0 },
  };
}

/**
 * Evaluate whether either alive racer crossed `goalX` on this tick.
 * If both cross on the exact same tick, the higher X wins (or `tied: true` if equal).
 */
export function evaluateDoubleBookingWinner(
  x1: number,
  x2: number,
  goalX: number,
  alive1: boolean,
  alive2: boolean,
): { won: boolean; winner: PlayerSlot | null; tied: boolean } {
  const crossed1 = alive1 && x1 >= goalX;
  const crossed2 = alive2 && x2 >= goalX;
  if (!crossed1 && !crossed2) return { won: false, winner: null, tied: false };
  if (crossed1 && !crossed2) return { won: true, winner: 1, tied: false };
  if (crossed2 && !crossed1) return { won: true, winner: 2, tied: false };
  if (Math.abs(x1 - x2) <= 1e-4) return { won: true, winner: null, tied: true };
  return { won: true, winner: x1 > x2 ? 1 : 2, tied: false };
}

/**
 * Adjust a desired rubber-band warp X coordinate so it avoids landing directly inside a pond,
 * chasm, lava pit, quicksand pit, or sky void, while staying inside `[minX, maxX]`.
 */
export function findSafeWarpX(
  level: Pick<LevelDef, 'ponds' | 'chasms' | 'lavaPits' | 'quicksands' | 'audacity' | 'resort'>,
  desiredX: number,
  minX: number,
  maxX: number,
): number {
  const lo = Math.min(minX, maxX);
  const hi = Math.max(minX, maxX);
  const clamp = (x: number) => Math.max(lo, Math.min(hi, x));
  const resortPits: ReadonlyArray<{ x1: number; x2: number }> = level.resort
    ? [
        ...resort.gaps.map(([x1, x2]) => ({ x1, x2 })),
        { x1: resort.lake.x, x2: resort.lake.x + resort.lake.width * resort.lake.count },
      ]
    : [];
  const pits: ReadonlyArray<{ x1: number; x2: number }> = [
    ...level.ponds,
    ...level.chasms,
    ...(level.lavaPits ?? []),
    ...(level.quicksands ?? []),
    ...(level.audacity ? audacity.voids : []),
    ...resortPits,
  ];
  const isUnsafe = (x: number) => pits.some((pit) => x > pit.x1 - 22 && x < pit.x2 + 22);

  let candidate = clamp(desiredX);
  if (!isUnsafe(candidate)) return candidate;

  // First try stepping cleanly onto the nearest rim of any overlapping pit.
  for (const pit of pits) {
    if (candidate > pit.x1 - 22 && candidate < pit.x2 + 22) {
      const leftRim = clamp(pit.x1 - 28);
      const rightRim = clamp(pit.x2 + 28);
      if (leftRim >= lo && !isUnsafe(leftRim)) return leftRim;
      if (rightRim <= hi && !isUnsafe(rightRim)) return rightRim;
    }
  }

  // Fallback scan outward in 32 px increments within [lo, hi].
  for (let delta = 32; delta <= Math.max(256, hi - lo); delta += 32) {
    const back = clamp(candidate - delta);
    if (!isUnsafe(back)) return back;
    const fwd = clamp(candidate + delta);
    if (!isUnsafe(fwd)) return fwd;
  }
  return candidate;
}

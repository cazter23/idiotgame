import { REVIEW } from '../sim/config';
import type { DeathKind } from '../sim/gary';
import { DEFAULT_LEVEL_ID, type ReviewTargets, type SprintTargets } from '../sim/level';
import { ALL_POWERS, type PowerKind } from '../sim/powers';

const CAUSE_LABELS: Record<DeathKind, string> = {
  drowned: 'Pond dives',
  mauled: 'Bear hugs',
  spiked: 'Spike landings',
  flattened: 'Rolling boulders',
  snowballed: 'Giant snowballs',
  smitten: 'Sky boulders',
  splat: 'Hard landings',
  flung: 'Divine launches',
  zapped: 'Lightning strikes',
  stung: 'Bee swarms',
  toasted: 'Molten lava',
  chomped: 'Chomper plants',
  quicksunk: 'Quicksand spas',
  scorched: 'Solar laser beams',
  gonged: 'Giant sun pendulums',
};

export interface RunRecords {
  fastestMs: number;
  fewestDeaths: number;
}

export type RecordsByLevel = Record<string, RunRecords>;

function isValidRecords(saved: unknown): saved is RunRecords {
  if (!saved || typeof saved !== 'object') return false;
  const { fastestMs, fewestDeaths } = saved as Partial<RunRecords>;
  return (
    typeof fastestMs === 'number' &&
    Number.isSafeInteger(fastestMs) &&
    fastestMs >= 0 &&
    typeof fewestDeaths === 'number' &&
    Number.isSafeInteger(fewestDeaths) &&
    fewestDeaths >= 0
  );
}

export function tallyDeaths(injuries: readonly DeathKind[]) {
  const counts = new Map<DeathKind, number>();
  for (const kind of injuries) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return (Object.keys(CAUSE_LABELS) as DeathKind[]).flatMap((kind) => {
    const count = counts.get(kind);
    return count ? [{ label: CAUSE_LABELS[kind], count }] : [];
  });
}

export function updateRecords(previous: RunRecords | null, elapsedMs: number, deaths: number) {
  const newTime = !previous || elapsedMs < previous.fastestMs;
  const newDeaths = !previous || deaths < previous.fewestDeaths;
  return {
    records: {
      fastestMs: newTime ? elapsedMs : previous.fastestMs,
      fewestDeaths: newDeaths ? deaths : previous.fewestDeaths,
    },
    newTime,
    newDeaths,
  };
}

/**
 * Parse per-level records from storage. Migrates the legacy single-mountain format
 * (`{ fastestMs, fewestDeaths }`) under `defaultLevelId` so existing players keep their bests.
 */
export function parseAllRecords(raw: string | null, defaultLevelId: string = DEFAULT_LEVEL_ID): RecordsByLevel {
  if (raw === null) return {};
  try {
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    if (isValidRecords(saved)) {
      return { [defaultLevelId]: { fastestMs: saved.fastestMs, fewestDeaths: saved.fewestDeaths } };
    }
    const out: RecordsByLevel = {};
    for (const [id, entry] of Object.entries(saved as Record<string, unknown>)) {
      if (isValidRecords(entry)) {
        out[id] = { fastestMs: entry.fastestMs, fewestDeaths: entry.fewestDeaths };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function formatClimbTime(ms: number) {
  const tenths = Math.floor(ms / 100);
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
  return `${Math.floor(tenths / 600)}:${seconds}.${tenths % 10}`;
}

export type SprintMedal = 'deity' | 'gold' | 'silver' | 'bronze';

export interface SprintRecord {
  fastestMs: number;
  medal: SprintMedal | null;
  peakZeal: number;
  featherLandings: number;
  /** Cumulative ms at each split gate on the PB run. */
  splits?: number[];
  /** Fastest-ever segment ms for each split + final summit segment (for Gold Splits). */
  bestSegments?: number[];
  /** Equipped loadout on the winning PB run (optional for backwards compatibility with legacy records). */
  loadout?: PowerKind[];
}

export type SprintRecordsByLevel = Record<string, SprintRecord>;

export const SPRINT_BESTS_KEY = 'keep-gary-alive:sprint-records';

export function formatSprintTime(ms: number) {
  const centis = Math.floor(Math.max(0, ms) / 10);
  const seconds = String(Math.floor(centis / 100) % 60).padStart(2, '0');
  const hundredths = String(centis % 100).padStart(2, '0');
  return `${Math.floor(centis / 6000)}:${seconds}.${hundredths}`;
}

const SPRINT_MEDALS: readonly SprintMedal[] = ['deity', 'gold', 'silver', 'bronze'];

export function isSprintMedal(value: unknown): value is SprintMedal {
  return typeof value === 'string' && (SPRINT_MEDALS as readonly string[]).includes(value);
}

export function sprintMedalForTime(elapsedMs: number, targets: SprintTargets): SprintMedal | null {
  if (elapsedMs <= targets.deitySeconds * 1000) return 'deity';
  if (elapsedMs <= targets.goldSeconds * 1000) return 'gold';
  if (elapsedMs <= targets.silverSeconds * 1000) return 'silver';
  if (elapsedMs <= targets.bronzeSeconds * 1000) return 'bronze';
  return null;
}

export function nextSprintMedal(
  elapsedMs: number,
  targets: SprintTargets,
): { medal: SprintMedal; deltaMs: number } | null {
  if (elapsedMs <= targets.deitySeconds * 1000) return null;
  let medal: SprintMedal;
  let targetMs: number;
  if (elapsedMs <= targets.goldSeconds * 1000) {
    medal = 'deity';
    targetMs = targets.deitySeconds * 1000;
  } else if (elapsedMs <= targets.silverSeconds * 1000) {
    medal = 'gold';
    targetMs = targets.goldSeconds * 1000;
  } else if (elapsedMs <= targets.bronzeSeconds * 1000) {
    medal = 'silver';
    targetMs = targets.silverSeconds * 1000;
  } else {
    medal = 'bronze';
    targetMs = targets.bronzeSeconds * 1000;
  }
  return { medal, deltaMs: Math.max(0, elapsedMs - targetMs) };
}

function isValidSprintRecord(saved: unknown): saved is SprintRecord {
  if (!saved || typeof saved !== 'object') return false;
  const { fastestMs, medal, peakZeal, featherLandings } = saved as Partial<SprintRecord>;
  return (
    typeof fastestMs === 'number' &&
    Number.isSafeInteger(fastestMs) &&
    fastestMs >= 0 &&
    (medal === null || isSprintMedal(medal)) &&
    typeof peakZeal === 'number' &&
    Number.isFinite(peakZeal) &&
    peakZeal >= 0 &&
    peakZeal <= 1 &&
    typeof featherLandings === 'number' &&
    Number.isSafeInteger(featherLandings) &&
    featherLandings >= 0
  );
}

function validSegmentArray(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n) && Number.isInteger(n) && n >= 0)
  );
}

const VALID_POWERS: ReadonlySet<string> = new Set<PowerKind>(ALL_POWERS);

function validLoadoutArray(value: unknown): value is PowerKind[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((p) => typeof p === 'string' && VALID_POWERS.has(p))
  );
}

export function parseAllSprintRecords(raw: string | null): SprintRecordsByLevel {
  if (raw === null) return {};
  try {
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    const out: SprintRecordsByLevel = {};
    for (const [id, entry] of Object.entries(saved as Record<string, unknown>)) {
      if (isValidSprintRecord(entry)) {
        const record: SprintRecord = {
          fastestMs: entry.fastestMs,
          medal: entry.medal,
          peakZeal: entry.peakZeal,
          featherLandings: entry.featherLandings,
        };
        const candidate = entry as unknown as { splits?: unknown; bestSegments?: unknown; loadout?: unknown };
        if (validSegmentArray(candidate.splits)) record.splits = [...candidate.splits];
        if (validSegmentArray(candidate.bestSegments)) record.bestSegments = [...candidate.bestSegments];
        if (validLoadoutArray(candidate.loadout)) record.loadout = [...candidate.loadout];
        out[id] = record;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function mergeBestSegments(previous?: readonly number[], candidate?: readonly number[]): number[] | undefined {
  if (!previous && !candidate) return undefined;
  const length = Math.max(previous?.length ?? 0, candidate?.length ?? 0);
  const merged: number[] = [];
  for (let i = 0; i < length; i++) {
    const a = previous?.[i];
    const b = candidate?.[i];
    if (a === undefined) merged.push(b as number);
    else if (b === undefined) merged.push(a);
    else merged.push(Math.min(a, b));
  }
  return merged;
}

export function updateSprintRecord(previous: SprintRecord | null, candidate: SprintRecord) {
  const newBest = !previous || candidate.fastestMs < previous.fastestMs;
  const record: SprintRecord = newBest
    ? { ...candidate }
    : { ...previous };
  const bestSegments = mergeBestSegments(previous?.bestSegments, candidate.bestSegments);
  if (bestSegments) record.bestSegments = bestSegments;
  const splits = newBest || previous?.splits === undefined ? candidate.splits : previous.splits;
  if (splits) record.splits = [...splits];
  const loadout = newBest ? candidate.loadout : previous?.loadout;
  if (loadout) record.loadout = [...loadout];
  return { record, newBest };
}

export interface SplitDelta {
  deltaMs: number | null;
  gold: boolean;
}

export function evaluateSplitDelta(
  index: number,
  elapsedMs: number,
  segmentMs: number,
  record: SprintRecord | null,
): SplitDelta {
  const pbSplit = record?.splits?.[index];
  const bestSegment = record?.bestSegments?.[index];
  return {
    deltaMs: pbSplit === undefined ? null : elapsedMs - pbSplit,
    gold: bestSegment !== undefined && segmentMs < bestSegment,
  };
}

/** Format a split delta in seconds, e.g. "-1.42 s", "+0.85 s", or "0.00 s". */
export function formatSplitDelta(deltaMs: number): string {
  const centis = Math.round(Math.abs(deltaMs) / 10);
  if (centis === 0) return '0.00 s';
  const sign = deltaMs < 0 ? '-' : '+';
  return `${sign}${(centis / 100).toFixed(2)} s`;
}

interface ReviewStats {
  deaths: number;
  friendlyFireDeaths: number;
  shrines: number;
  elapsedMs: number;
}

export type ShiftReviewTier = 'exemplary' | 'cleared' | 'incident' | 'workshop';

export interface PerformanceReviewResult {
  verdict: string;
  badges: string[];
  shiftTier: ShiftReviewTier;
  shiftBonusStars: number;
}

export function performanceReview(
  { deaths, friendlyFireDeaths, shrines, elapsedMs }: ReviewStats,
  targets?: ReviewTargets,
): PerformanceReviewResult {
  const speedSeconds = targets?.speedSeconds ?? REVIEW.speedSeconds;
  const miracleShrines = targets?.miracleShrines ?? REVIEW.miracleShrines;
  const maxDeaths = targets?.maxDeaths ?? REVIEW.maxDeaths;
  const fast = elapsedMs < speedSeconds * 1000;
  const miracles = shrines >= miracleShrines;
  const badges: string[] = [];
  if (!friendlyFireDeaths) badges.push('Zero Friendly Fire');
  if (!deaths) badges.push('Deathless');
  if (miracles) badges.push('Miracle Worker');
  if (fast) badges.push('Speed Demon');

  if (friendlyFireDeaths > 0) {
    return {
      verdict: 'Referred to Smite-Control Workshop',
      badges,
      shiftTier: 'workshop',
      shiftBonusStars: 0,
    };
  }
  if (deaths === 0 && (miracles || fast)) {
    return {
      verdict: 'Exemplary Shift',
      badges,
      shiftTier: 'exemplary',
      shiftBonusStars: 15,
    };
  }
  if (deaths <= maxDeaths && (miracles || fast || deaths === 0)) {
    return {
      verdict: 'Cleared Shift',
      badges,
      shiftTier: 'cleared',
      shiftBonusStars: 10,
    };
  }
  return {
    verdict: 'Incident Review Required',
    badges,
    shiftTier: 'incident',
    shiftBonusStars: 0,
  };
}

import { REVIEW } from '../sim/config';
import type { DeathKind } from '../sim/gary';
import { DEFAULT_LEVEL_ID, type ReviewTargets } from '../sim/level';

const CAUSE_LABELS: Record<DeathKind, string> = {
  drowned: 'Pond dives',
  mauled: 'Bear hugs',
  spiked: 'Spike landings',
  flattened: 'Rolling boulders',
  smitten: 'Sky boulders',
  splat: 'Hard landings',
  flung: 'Wind launches',
  zapped: 'Lightning strikes',
  stung: 'Bee swarms',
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

export function parseRecords(raw: string | null): RunRecords | null {
  if (raw === null) return null;
  try {
    const saved: unknown = JSON.parse(raw);
    if (isValidRecords(saved)) {
      return { fastestMs: saved.fastestMs, fewestDeaths: saved.fewestDeaths };
    }
  } catch {
    // A malformed record should behave like a fresh start.
  }
  return null;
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

interface ReviewStats {
  deaths: number;
  friendlyFireDeaths: number;
  shrines: number;
  elapsedMs: number;
}

export function performanceReview(
  { deaths, friendlyFireDeaths, shrines, elapsedMs }: ReviewStats,
  targets?: ReviewTargets,
) {
  const speedSeconds = targets?.speedSeconds ?? REVIEW.speedSeconds;
  const miracleShrines = targets?.miracleShrines ?? REVIEW.miracleShrines;
  const maxDeaths = targets?.maxDeaths ?? REVIEW.maxDeaths;
  const fast = elapsedMs < speedSeconds * 1000;
  const miracles = shrines >= miracleShrines;
  const badges = [];
  if (!friendlyFireDeaths) badges.push('Zero Friendly Fire');
  if (!deaths) badges.push('Deathless');
  if (miracles) badges.push('Miracle Worker');
  if (fast) badges.push('Speed Demon');

  let verdict = 'Kept on Probation';
  if (friendlyFireDeaths) verdict = 'Referred to Smite-Control Workshop';
  else if (!deaths && (miracles || fast)) verdict = 'Promoted to Mid-Level Deity';
  else if (deaths <= maxDeaths && (miracles || fast || !deaths)) verdict = 'Cleared for Unsupervised Miracles';
  return { verdict, badges };
}

import { REVIEW } from '../sim/config';
import type { DeathKind } from '../sim/gary';

const CAUSE_LABELS: Record<DeathKind, string> = {
  drowned: 'Pond dives',
  mauled: 'Bear hugs',
  spiked: 'Spike landings',
  flattened: 'Rolling boulders',
  smitten: 'Sky boulders',
  splat: 'Hard landings',
  flung: 'Wind launches',
  zapped: 'Lightning strikes',
};

export interface RunRecords {
  fastestMs: number;
  fewestDeaths: number;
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
    const saved: Partial<RunRecords> | null = JSON.parse(raw);
    const { fastestMs, fewestDeaths } = saved ?? {};
    if (typeof fastestMs === 'number' && Number.isSafeInteger(fastestMs) && fastestMs >= 0 &&
        typeof fewestDeaths === 'number' && Number.isSafeInteger(fewestDeaths) && fewestDeaths >= 0) {
      return { fastestMs, fewestDeaths };
    }
  } catch {
    // A malformed record should behave like a fresh start.
  }
  return null;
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

export function performanceReview({ deaths, friendlyFireDeaths, shrines, elapsedMs }: ReviewStats) {
  const fast = elapsedMs < REVIEW.speedSeconds * 1000;
  const miracles = shrines >= REVIEW.miracleShrines;
  const badges = [];
  if (!friendlyFireDeaths) badges.push('Zero Friendly Fire');
  if (!deaths) badges.push('Deathless');
  if (miracles) badges.push('Miracle Worker');
  if (fast) badges.push('Speed Demon');

  let verdict = 'Kept on Probation';
  if (friendlyFireDeaths) verdict = 'Referred to Smite-Control Workshop';
  else if (!deaths && (miracles || fast)) verdict = 'Promoted to Mid-Level Deity';
  else if (deaths <= REVIEW.maxDeaths && (miracles || fast || !deaths)) verdict = 'Cleared for Unsupervised Miracles';
  return { verdict, badges };
}

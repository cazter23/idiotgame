import type { GhostSample } from '../sim/sim';

export const SPRINT_GHOSTS_KEY = 'keep-gary-alive:sprint-ghosts';

interface StoredGhost {
  fastestMs: number;
  samples: GhostSample[];
}

type GhostStore = Record<string, StoredGhost>;

export interface GhostPoint {
  x: number;
  y: number;
  vx: number;
  facing: 1 | -1;
  finished: boolean;
}

function isGhostSample(value: unknown): value is GhostSample {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isSafeInteger(n)) &&
    value[0] >= 0
  );
}

function isStoredGhost(value: unknown): value is StoredGhost {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Partial<StoredGhost>;
  return (
    typeof entry.fastestMs === 'number' &&
    Number.isSafeInteger(entry.fastestMs) &&
    entry.fastestMs >= 0 &&
    Array.isArray(entry.samples) &&
    entry.samples.length >= 2 &&
    entry.samples.every(isGhostSample)
  );
}

function readStore(): GhostStore {
  try {
    const raw = localStorage.getItem(SPRINT_GHOSTS_KEY);
    if (!raw) return {};
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    const out: GhostStore = {};
    for (const [id, entry] of Object.entries(saved as Record<string, unknown>)) {
      if (isStoredGhost(entry)) {
        out[id] = { fastestMs: entry.fastestMs, samples: entry.samples.map((s) => [s[0], s[1], s[2]] as const) };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Load the saved Official Sprint PB ghost samples for a mountain, or null if unavailable/malformed. */
export function loadSprintGhost(levelId: string): GhostSample[] | null {
  try {
    const raw = localStorage.getItem(SPRINT_GHOSTS_KEY);
    if (!raw) return null;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
    const entry = (saved as Record<string, unknown>)[levelId];
    if (!isStoredGhost(entry)) return null;
    return entry.samples.map((s) => [s[0], s[1], s[2]] as const);
  } catch {
    return null;
  }
}

/** Save a PB ghost for one mountain, preserving other mountains' ghosts when storage allows. */
export function saveSprintGhost(levelId: string, fastestMs: number, samples: readonly GhostSample[]): void {
  if (
    typeof fastestMs !== 'number' ||
    !Number.isSafeInteger(fastestMs) ||
    fastestMs < 0 ||
    samples.length < 2 ||
    !samples.every(isGhostSample)
  ) {
    return;
  }
  const store = readStore();
  store[levelId] = { fastestMs, samples: samples.map((s) => [s[0], s[1], s[2]] as const) };
  try {
    localStorage.setItem(SPRINT_GHOSTS_KEY, JSON.stringify(store));
  } catch {
    // Storage can be blocked or full; the next run simply plays without a ghost.
  }
}

/** Remove all stored PB ghosts (called alongside clearing Sprint and Casual bests). */
export function clearSprintGhosts(): void {
  try {
    localStorage.removeItem(SPRINT_GHOSTS_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

/** Linearly interpolate the ghost trail at timeMs, clamping before the start and after the finish. */
export function sampleGhostAt(samples: readonly GhostSample[], timeMs: number): GhostPoint | null {
  if (samples.length === 0) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (timeMs < first[0]) {
    return { x: first[1], y: first[2], vx: 0, facing: 1, finished: false };
  }
  if (timeMs >= last[0]) {
    return { x: last[1], y: last[2], vx: 0, facing: 1, finished: true };
  }
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid][0] <= timeMs) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b[0] - a[0];
  const u = span > 0 ? Math.max(0, Math.min(1, (timeMs - a[0]) / span)) : 1;
  const x = a[1] + (b[1] - a[1]) * u;
  const y = a[2] + (b[2] - a[2]) * u;
  const vx = span > 0 ? (b[1] - a[1]) / (span / 1000) : 0;
  const facing: 1 | -1 = b[1] < a[1] - 0.5 ? -1 : 1;
  return { x, y, vx, facing, finished: false };
}

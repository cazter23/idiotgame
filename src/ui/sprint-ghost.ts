import type { GhostSample } from '../sim/sim';
import { courseRevision as revisionFor } from './run-records';
export { sampleGhostAt, type GhostPoint } from '../sim/ghost';

export const SPRINT_GHOSTS_KEY = 'keep-gary-alive:sprint-ghosts';

interface StoredGhost {
  fastestMs: number;
  samples: GhostSample[];
  /** Course layout revision that generated these samples (missing = legacy revision 1). */
  courseRevision?: number;
}

type GhostStore = Record<string, StoredGhost>;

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
        const rev = typeof entry.courseRevision === 'number' && Number.isSafeInteger(entry.courseRevision)
          ? entry.courseRevision
          : undefined;
        out[id] = {
          fastestMs: entry.fastestMs,
          samples: entry.samples.map((s) => [s[0], s[1], s[2]] as const),
          ...(rev !== undefined ? { courseRevision: rev } : {}),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Load the saved Official Sprint PB ghost samples for a mountain at `expectedRevision`,
 * or null if unavailable, malformed, or recorded on an older pre-redesign course revision.
 */
export function loadSprintGhost(levelId: string, expectedRevision = revisionFor(levelId)): GhostSample[] | null {
  try {
    const raw = localStorage.getItem(SPRINT_GHOSTS_KEY);
    if (!raw) return null;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
    const entry = (saved as Record<string, unknown>)[levelId];
    if (!isStoredGhost(entry)) return null;
    const storedRevision = entry.courseRevision ?? 1;
    if (storedRevision !== expectedRevision) return null;
    return entry.samples.map((s) => [s[0], s[1], s[2]] as const);
  } catch {
    return null;
  }
}

/** Save a PB ghost for one mountain, preserving other mountains' ghosts when storage allows. */
export function saveSprintGhost(
  levelId: string,
  fastestMs: number,
  samples: readonly GhostSample[],
  courseRevision = revisionFor(levelId),
): void {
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
  store[levelId] = {
    fastestMs,
    samples: samples.map((s) => [s[0], s[1], s[2]] as const),
    courseRevision,
  };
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

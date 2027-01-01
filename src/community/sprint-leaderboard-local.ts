// localStorage-backed Official Sunset Sprint Leaderboard service used when no
// Cloudflare Pages API URL is configured. Seeds dynamic Heaven HR medal benchmark
// rows from each mountain's own Sprint targets and persists the local player's PB
// per (levelId, courseRevision).

import { getLevel } from '../sim/level';
import { ALL_POWERS, type PowerKind } from '../sim/powers';
import { sprintMedalForTime, type SprintMedal } from '../ui/run-records';
import { getCommunityIdentity } from './host-bridge';
import { CommunityError } from './types';
import type {
  SprintLeaderboardBoard,
  SprintLeaderboardEntry,
  SprintLeaderboardService,
  SprintSubmitInput,
  SprintSubmitResult,
} from './sprint-leaderboard-types';

export const SPRINT_LEADERBOARD_STORAGE_KEY = 'kga:sprint:leaderboard:v1';
const DEFAULT_LIMIT = 25;
const BENCHMARK_ACTOR_PREFIX = 'heaven-hr:';

interface StoredSprintRecord {
  timeMs: number;
  loadout: PowerKind[];
  achievedAt: number;
}

interface StoredBoards {
  [boardKey: string]: StoredSprintRecord;
}

const VALID_POWERS: ReadonlySet<string> = new Set<string>(ALL_POWERS);

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function boardKey(levelId: string, courseRevision: number): string {
  return `${levelId}:${courseRevision}`;
}

function sanitizeLoadout(raw: unknown): PowerKind[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: PowerKind[] = [];
  for (const kind of raw) {
    if (typeof kind !== 'string' || !VALID_POWERS.has(kind)) return null;
    if (!out.includes(kind as PowerKind)) out.push(kind as PowerKind);
  }
  return out;
}

function parseStoredRecord(raw: unknown): StoredSprintRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Partial<StoredSprintRecord>;
  if (typeof record.timeMs !== 'number' || !Number.isFinite(record.timeMs) || record.timeMs <= 0) return null;
  if (typeof record.achievedAt !== 'number' || !Number.isFinite(record.achievedAt) || record.achievedAt < 0) return null;
  const loadout = sanitizeLoadout(record.loadout);
  if (!loadout) return null;
  return {
    timeMs: Math.round(record.timeMs),
    loadout,
    achievedAt: Math.round(record.achievedAt),
  };
}

function readStoredBoards(): StoredBoards {
  const store = getStorage();
  if (!store) return memoryBoards;
  try {
    const raw = store.getItem(SPRINT_LEADERBOARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: StoredBoards = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const record = parseStoredRecord(value);
      if (record) out[key] = record;
    }
    memoryBoards = out;
    return out;
  } catch {
    return {};
  }
}

let memoryBoards: StoredBoards = {};

export function clearLocalSprintLeaderboard(): void {
  memoryBoards = {};
  const store = getStorage();
  if (!store) return;
  try {
    store.removeItem(SPRINT_LEADERBOARD_STORAGE_KEY);
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

function writeStoredBoards(boards: StoredBoards): void {
  memoryBoards = boards;
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(SPRINT_LEADERBOARD_STORAGE_KEY, JSON.stringify(boards));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

function benchmarkRows(levelId: string): SprintLeaderboardEntry[] {
  const entry = getLevel(levelId);
  const targets = entry?.sprint;
  if (!targets) return [];
  const tiers: ReadonlyArray<{ medal: SprintMedal; label: string; seconds: number }> = [
    { medal: 'deity', label: 'Deity', seconds: targets.deitySeconds },
    { medal: 'gold', label: 'Gold', seconds: targets.goldSeconds },
    { medal: 'silver', label: 'Silver', seconds: targets.silverSeconds },
    { medal: 'bronze', label: 'Bronze', seconds: targets.bronzeSeconds },
  ];
  return tiers
    .filter((tier) => Number.isFinite(tier.seconds) && tier.seconds > 0)
    .map((tier) => ({
      rank: 0,
      handle: `Heaven HR · ${tier.label}`,
      actorId: `${BENCHMARK_ACTOR_PREFIX}${tier.medal}`,
      timeMs: Math.round(tier.seconds * 1000),
      loadout: [],
      medal: tier.medal,
      achievedAt: 0,
      isBenchmark: true,
      isMine: false,
      verified: true,
    }));
}

function mergedBoard(
  levelId: string,
  stored: StoredSprintRecord | null,
): { entries: SprintLeaderboardEntry[]; myEntry: SprintLeaderboardEntry | null } {
  const entries: SprintLeaderboardEntry[] = benchmarkRows(levelId);
  if (stored) {
    const identity = getCommunityIdentity();
    const entry = getLevel(levelId);
    entries.push({
      rank: 0,
      handle: identity.handle,
      actorId: identity.id,
      timeMs: stored.timeMs,
      loadout: [...stored.loadout],
      medal: entry?.sprint ? sprintMedalForTime(stored.timeMs, entry.sprint) : null,
      achievedAt: stored.achievedAt,
      isMine: true,
      verified: true,
    });
  }
  entries.sort((a, b) => a.timeMs - b.timeMs || a.achievedAt - b.achievedAt);
  entries.forEach((entry, index) => {
    entry.rank = index + 1;
  });
  const myEntry = entries.find((entry) => entry.isMine) ?? null;
  return { entries, myEntry };
}

export class LocalSprintLeaderboardService implements SprintLeaderboardService {
  readonly mode = 'local' as const;

  async getBoard(levelId: string, courseRevision: number, limit = DEFAULT_LIMIT): Promise<SprintLeaderboardBoard> {
    const boards = readStoredBoards();
    const stored = boards[boardKey(levelId, courseRevision)] ?? null;
    const { entries, myEntry } = mergedBoard(levelId, stored);
    const safeLimit = Math.max(1, Math.floor(Number.isFinite(limit) ? limit : DEFAULT_LIMIT));
    return {
      levelId,
      courseRevision,
      mode: 'local',
      entries: entries.slice(0, safeLimit),
      myEntry,
      totalEntries: entries.length,
    };
  }

  async submitRun(input: SprintSubmitInput): Promise<SprintSubmitResult> {
    const entry = getLevel(input.levelId);
    if (!entry) {
      throw new CommunityError('not_found', `Mountain "${input.levelId}" was not found.`, 404);
    }
    if (!Number.isInteger(input.courseRevision) || input.courseRevision < 1) {
      throw new CommunityError('invalid', 'Course revision must be a positive integer.', 400);
    }
    if (!Number.isFinite(input.timeMs) || input.timeMs <= 0) {
      throw new CommunityError('invalid', 'Run time must be a positive number of milliseconds.', 400);
    }
    const loadout = sanitizeLoadout(input.loadout);
    if (!loadout) {
      throw new CommunityError('invalid', 'Run loadout is invalid.', 400);
    }

    const boards = readStoredBoards();
    const key = boardKey(input.levelId, input.courseRevision);
    const previous = boards[key] ?? null;
    const timeMs = Math.round(input.timeMs);
    const newPersonalBest = !previous || timeMs < previous.timeMs;
    if (newPersonalBest) {
      boards[key] = {
        timeMs,
        loadout,
        achievedAt: Date.now(),
      };
      writeStoredBoards(boards);
    }

    const { entries, myEntry } = mergedBoard(input.levelId, boards[key] ?? null);
    return {
      accepted: true,
      newPersonalBest,
      rank: myEntry?.rank ?? null,
      totalEntries: entries.length,
      previousBestMs: previous?.timeMs ?? null,
      mode: 'local',
    };
  }
}

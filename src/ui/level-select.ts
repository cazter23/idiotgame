import { DEFAULT_LEVEL_ID, getLevel, nextLevel, type GameMode, type LevelEntry } from '../sim/level';
import { ALL_POWERS, DEFAULT_LOADOUT, normalizeLoadout, type PowerKind } from '../sim/powers';
import { getPowerMeta } from './power-meta';
import {
  formatClimbTime,
  formatSprintTime,
  type RecordsByLevel,
  type RunRecords,
  type SprintMedal,
  type SprintRecord,
} from './run-records';

export const LAST_LEVEL_STORAGE_KEY = 'keep-gary-alive.last-level';
export const LOADOUTS_STORAGE_KEY = 'keep-gary-alive:loadouts';
export const LAST_MODE_STORAGE_KEY = 'keep-gary-alive.last-mode';
export const LAST_SPRINT_OFFICIAL_STORAGE_KEY = 'keep-gary-alive.last-sprint-official';

export function parseSavedMode(raw: string | null | undefined): GameMode | null {
  return raw === 'casual' || raw === 'sprint' ? raw : null;
}

export function parseSavedSprintOfficial(raw: string | null | undefined): boolean | null {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return null;
}

export function defaultSelectedMode(
  savedMode: GameMode | null | undefined,
  explicitMode?: GameMode | null,
  sprintUnlocked = true,
): GameMode {
  if (explicitMode === 'casual' || explicitMode === 'sprint') return explicitMode;
  if (savedMode === 'sprint') return sprintUnlocked ? 'sprint' : 'casual';
  if (savedMode === 'casual') return 'casual';
  return 'casual';
}

export function defaultSprintOfficial(
  savedOfficial: boolean | null | undefined,
  explicitOfficial?: boolean | null,
): boolean {
  if (explicitOfficial === true || explicitOfficial === false) return explicitOfficial;
  if (savedOfficial === true || savedOfficial === false) return savedOfficial;
  return true;
}

export type LoadoutsByLevel = Record<string, PowerKind[]>;

const VALID_POWER_SET: ReadonlySet<string> = new Set<PowerKind>(ALL_POWERS);

export function parseSavedLoadouts(raw: string | null): LoadoutsByLevel {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: LoadoutsByLevel = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value) && value.every((p) => typeof p === 'string' && VALID_POWER_SET.has(p))) {
        out[id] = [...normalizeLoadout(value as PowerKind[])];
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function defaultLoadoutForLevel(levelId: string): readonly PowerKind[] {
  const entry = getLevel(levelId);
  return normalizeLoadout(entry?.defaultLoadout ?? DEFAULT_LOADOUT);
}

export function formatLoadoutLabel(loadout: readonly PowerKind[]): string {
  return loadout.map((kind) => getPowerMeta(kind).label).join(' + ');
}

/**
 * Decide which mountain should be pre-selected when opening the picker:
 * 1. An explicit `?level=` query parameter (if valid).
 * 2. The player's last-climbed mountain saved in storage (if valid and unlocked).
 * 3. When savedLastId was locked, clamp to the highest unlocked campaign mountain.
 * 4. If the player already completed the tutorial and the next mountain is unlocked, advance automatically.
 * 5. Otherwise fall back to the default (tutorial) mountain.
 */
export function defaultSelectedLevel(
  records: RecordsByLevel,
  savedLastId: string | null | undefined,
  explicitLevelId?: string | null,
  unlockedLevelIds?: readonly string[],
): string {
  if (explicitLevelId && getLevel(explicitLevelId)) return explicitLevelId;
  const allowed = unlockedLevelIds ? new Set(unlockedLevelIds) : null;
  if (savedLastId && getLevel(savedLastId) && (!allowed || allowed.has(savedLastId))) {
    return savedLastId;
  }
  if (allowed) {
    if (savedLastId && getLevel(savedLastId)) {
      for (let i = unlockedLevelIds!.length - 1; i >= 0; i--) {
        if (getLevel(unlockedLevelIds![i])) return unlockedLevelIds![i];
      }
      return DEFAULT_LEVEL_ID;
    }
    if (records[DEFAULT_LEVEL_ID]) {
      const next = nextLevel(DEFAULT_LEVEL_ID);
      if (next && allowed.has(next.id)) return next.id;
    }
    return DEFAULT_LEVEL_ID;
  }
  if (records[DEFAULT_LEVEL_ID]) {
    const next = nextLevel(DEFAULT_LEVEL_ID);
    if (next) return next.id;
  }
  return DEFAULT_LEVEL_ID;
}

/** Compact metadata chips displayed on a mountain card (e.g. "240 m", "3 Acts · 9 Set Pieces"). */
export function formatLevelMeta(entry: LevelEntry): string[] {
  const chips: string[] = [];
  if (entry.altitudeM !== undefined) chips.push(`${entry.altitudeM} m`);
  if (entry.meta) chips.push(entry.meta);
  return chips;
}

/** Status line shown at the bottom of a mountain card. */
export function formatLevelStatus(
  entry: LevelEntry,
  best: RunRecords | null,
): { text: string; completed: boolean } {
  if (best) {
    return {
      text: `Best ${formatClimbTime(best.fastestMs)} · ${best.fewestDeaths} death${best.fewestDeaths === 1 ? '' : 's'}`,
      completed: true,
    };
  }
  return {
    text: entry.id === DEFAULT_LEVEL_ID ? 'Recommended first climb' : 'Not yet climbed',
    completed: false,
  };
}

/** Primary launch button label for the currently selected mountain. */
export function climbButtonLabel(entry: LevelEntry | undefined, mode: GameMode = 'casual'): string {
  if (!entry) return 'Start climb';
  return mode === 'sprint' ? `Sprint ${entry.name}` : `Climb ${entry.name}`;
}

export function sprintMedalLabel(medal: SprintMedal): string {
  return medal[0].toUpperCase() + medal.slice(1);
}

/** Status line and badge metadata for a mountain card in Sunset Sprint. */
export function formatSprintStatus(
  entry: LevelEntry,
  record: SprintRecord | null,
): { text: string; completed: boolean; medal: SprintMedal | null; loadout?: readonly PowerKind[] } {
  if (record) {
    const medal = record.medal ? ` · ${sprintMedalLabel(record.medal)}` : '';
    const kit = record.loadout && record.loadout.length ? ` · ${formatLoadoutLabel(record.loadout)}` : '';
    return {
      text: `Sprint PB ${formatSprintTime(record.fastestMs)}${medal}${kit}`,
      completed: true,
      medal: record.medal,
      loadout: record.loadout,
    };
  }
  const gold = entry.sprint?.goldSeconds;
  return {
    text: gold !== undefined ? `Gold target ${formatSprintTime(gold * 1000)}` : 'Not yet sprinted',
    completed: false,
    medal: null,
  };
}

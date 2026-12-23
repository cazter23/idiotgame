import { DEFAULT_LEVEL_ID, getLevel, nextLevel, type GameMode, type LevelEntry } from '../sim/level';
import {
  formatClimbTime,
  formatSprintTime,
  type RecordsByLevel,
  type RunRecords,
  type SprintMedal,
  type SprintRecord,
} from './run-records';

export const LAST_LEVEL_STORAGE_KEY = 'keep-gary-alive.last-level';

/**
 * Decide which mountain should be pre-selected when opening the picker:
 * 1. An explicit `?level=` query parameter (if valid).
 * 2. The player's last-climbed mountain saved in storage (if valid).
 * 3. If the player already completed the tutorial, advance to the next mountain automatically.
 * 4. Otherwise fall back to the default (tutorial) mountain.
 */
export function defaultSelectedLevel(
  records: RecordsByLevel,
  savedLastId: string | null | undefined,
  explicitLevelId?: string | null,
): string {
  if (explicitLevelId && getLevel(explicitLevelId)) return explicitLevelId;
  if (savedLastId && getLevel(savedLastId)) return savedLastId;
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
): { text: string; completed: boolean; medal: SprintMedal | null } {
  if (record) {
    const medal = record.medal ? ` · ${sprintMedalLabel(record.medal)}` : '';
    return {
      text: `Sprint PB ${formatSprintTime(record.fastestMs)}${medal}`,
      completed: true,
      medal: record.medal,
    };
  }
  const gold = entry.sprint?.goldSeconds;
  return {
    text: gold !== undefined ? `Gold target ${formatSprintTime(gold * 1000)}` : 'Not yet sprinted',
    completed: false,
    medal: null,
  };
}

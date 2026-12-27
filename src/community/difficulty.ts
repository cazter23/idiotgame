// Auto-computed Geometry Dash-style difficulty ratings derived from clear rate.
// Shared across the Community Board, course playback banner, and tests.

import type { CourseDifficulty } from './types';

export interface DifficultyMeta {
  readonly id: CourseDifficulty;
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
  readonly bg: string;
  readonly ink: string;
}

export const DIFFICULTY_ORDER: readonly CourseDifficulty[] = [
  'breezy',
  'dicey',
  'brutal',
  'nightmare',
  'unrated',
];

export const DIFFICULTY_META: Record<CourseDifficulty, DifficultyMeta> = {
  unrated: {
    id: 'unrated',
    label: 'Unrated',
    shortLabel: 'NEW',
    color: '#64748b',
    bg: '#e5ecf2',
    ink: '#334155',
  },
  breezy: {
    id: 'breezy',
    label: 'Breezy',
    shortLabel: 'BREEZY',
    color: '#16a34a',
    bg: '#dcfce7',
    ink: '#14532d',
  },
  dicey: {
    id: 'dicey',
    label: 'Dicey',
    shortLabel: 'DICEY',
    color: '#d97706',
    bg: '#fef3c7',
    ink: '#78350f',
  },
  brutal: {
    id: 'brutal',
    label: 'Brutal',
    shortLabel: 'BRUTAL',
    color: '#dc2626',
    bg: '#fee2e2',
    ink: '#7f1d1d',
  },
  nightmare: {
    id: 'nightmare',
    label: 'HR Nightmare',
    shortLabel: 'NIGHTMARE',
    color: '#7e22ce',
    bg: '#f3e8ff',
    ink: '#3b0764',
  },
};

export const MIN_PLAYS_FOR_RATING = 5;

/**
 * Derive a course's difficulty from live player clear rate.
 * Requires at least 5 plays so a single creator/friend test doesn't pin a course as Nightmare.
 */
export function computeCourseDifficulty(
  plays: number,
  clears: number,
  _creatorClearMs = 0,
): CourseDifficulty {
  if (!Number.isFinite(plays) || plays < MIN_PLAYS_FOR_RATING) return 'unrated';
  const safeClears = Math.max(0, Math.min(plays, Number.isFinite(clears) ? clears : 0));
  const rate = safeClears / plays;
  if (rate >= 0.55) return 'breezy';
  if (rate >= 0.25) return 'dicey';
  if (rate >= 0.08) return 'brutal';
  return 'nightmare';
}

/**
 * Pure campaign story persistence types, canonical ID allowlists, and Janet commentary selection.
 * Kept strictly free of DOM, Three.js, storage, and cinematic playback state.
 */

import { DAY_SHIFT_CAMPAIGN } from './campaigns';

export type StoryCaseId =
  | 'tutorial'
  | 'mt-blunder'
  | 'mt-wipeout'
  | 'mt-sizzle'
  | 'mt-mirage'
  | 'mt-audacity';

export const STORY_FILMS_BY_CASE: Readonly<Record<StoryCaseId, readonly string[]>> = {
  tutorial: ['001A', '001B', '001C'],
  'mt-blunder': ['002A', '002B'],
  'mt-wipeout': ['003A', '003B'],
  'mt-sizzle': ['004A', '004B'],
  'mt-mirage': ['005A', '005B'],
  'mt-audacity': ['006A', '006B', '006C'],
};

export const STORY_CASE_IDS: readonly StoryCaseId[] = DAY_SHIFT_CAMPAIGN.levelIds.filter(
  (id): id is StoryCaseId => id in STORY_FILMS_BY_CASE,
);

export const STORY_FILM_IDS: readonly string[] = STORY_CASE_IDS.flatMap(
  (caseId) => STORY_FILMS_BY_CASE[caseId],
);

export const STORY_DISCOVERY_IDS: readonly string[] = [
  '001-d1', '001-d2',
  '002-d1', '002-d2',
  '003-d1', '003-d2',
  '004-d1', '004-d2',
  '005-d1', '005-d2',
  '006-d1', '006-d2',
];

export const STORY_DOCUMENT_IDS: readonly string[] = [
  'doc-001-c1', 'doc-001-c2', 'doc-001-d1', 'doc-001-d2',
  'doc-002-c1', 'doc-002-c2', 'doc-002-d1', 'doc-002-d2',
  'doc-003-c1', 'doc-003-c2', 'doc-003-d1', 'doc-003-d2',
  'doc-004-c1', 'doc-004-c2', 'doc-004-d1', 'doc-004-d2',
  'doc-005-c1', 'doc-005-c2', 'doc-005-d1', 'doc-005-d2',
  'doc-006-c1', 'doc-006-c2', 'doc-006-d1', 'doc-006-d2',
];

export interface CareerStoryState {
  version: 1;
  /** Orientation papers exposed by the original Case 001 viewer before its clear. */
  legacyOrientationAccess: boolean;
  /** Legitimate casual campaign entries (also grants opening film access in Archives). */
  enteredCases: string[];
  /** Stable film IDs completed, skipped, or suppressed by film preference. */
  handledFilms: string[];
  /** Registered landmark discovery IDs earned on casual climbs. */
  discoveries: string[];
  /** Opened incident document IDs (independent of unlocks and rewards). */
  readDocuments: string[];
  /** First-clear campaign case IDs awaiting one consolidated title return arrival. */
  pendingArrivals: string[];
}

export function isStoryCaseId(levelId: string): levelId is StoryCaseId {
  return (STORY_CASE_IDS as readonly string[]).includes(levelId);
}

export function emptyStoryState(): CareerStoryState {
  return {
    version: 1,
    legacyOrientationAccess: false,
    enteredCases: [],
    handledFilms: [],
    discoveries: [],
    readDocuments: [],
    pendingArrivals: [],
  };
}

function uniqueAllowed(value: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !allowed.includes(entry) || seen.has(entry)) continue;
    seen.add(entry);
    out.push(entry);
  }
  return out;
}

/**
 * Defensively parse and migrate persisted story state.
 * For pre-story saves (`!storyMigrated`), already-cleared campaign cases are marked entered
 * with their films handled so established players get no surprise cinematic queue or unread flood,
 * and zero discoveries or pending arrivals are ever invented.
 */
export function parseStoryState(
  rawStory: unknown,
  campaignClears: readonly string[],
  storyMigrated: boolean,
): CareerStoryState {
  const validClears = campaignClears.filter(isStoryCaseId);
  const rawObj =
    rawStory && typeof rawStory === 'object' && !Array.isArray(rawStory)
      ? (rawStory as Record<string, unknown>)
      : null;

  if (!storyMigrated || !rawObj) {
    const handledFilms = uniqueAllowed(
      validClears.flatMap((caseId) => STORY_FILMS_BY_CASE[caseId]),
      STORY_FILM_IDS,
    );
    return {
      version: 1,
      legacyOrientationAccess: false,
      enteredCases: [...new Set(validClears)],
      handledFilms,
      discoveries: rawObj ? uniqueAllowed(rawObj.discoveries, STORY_DISCOVERY_IDS) : [],
      readDocuments: rawObj ? uniqueAllowed(rawObj.readDocuments, STORY_DOCUMENT_IDS) : [],
      pendingArrivals: [],
    };
  }

  const enteredCases = uniqueAllowed(rawObj.enteredCases, STORY_CASE_IDS);
  return {
    version: 1,
    legacyOrientationAccess: rawObj.legacyOrientationAccess === true ||
      (rawObj.legacyOrientationAccess === undefined && enteredCases.includes('tutorial')),
    enteredCases,
    handledFilms: uniqueAllowed(rawObj.handledFilms, STORY_FILM_IDS),
    discoveries: uniqueAllowed(rawObj.discoveries, STORY_DISCOVERY_IDS),
    readDocuments: uniqueAllowed(rawObj.readDocuments, STORY_DOCUMENT_IDS),
    pendingArrivals: uniqueAllowed(rawObj.pendingArrivals, STORY_CASE_IDS),
  };
}

/** Add a unique validated ID to a story list without mutating the original state. */
export function appendStoryId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? [...list] : [...list, id];
}

/** Sort pending arrival case IDs into canonical campaign order for consolidated presentation. */
export function sortStoryCaseIds(ids: readonly string[]): string[] {
  const unique = [...new Set(ids.filter(isStoryCaseId))];
  unique.sort((a, b) => STORY_CASE_IDS.indexOf(a) - STORY_CASE_IDS.indexOf(b));
  return unique;
}

export interface JanetReviewStats {
  deaths: number;
  friendlyFireDeaths: number;
  shrines: number;
  clutchSaves: number;
  levelId?: string;
  isFirstCampaignClear?: boolean;
  isRepeatClimb?: boolean;
  shiftTier?: 'exemplary' | 'cleared' | 'incident' | 'workshop';
  elapsedMs?: number;
  fastClear?: boolean;
  rank?: number;
}

const MOUNTAIN_JANET_REMARKS: Readonly<Record<StoryCaseId, string>> = {
  tutorial: 'Fifteen minutes, the form said. I am framing this.',
  'mt-blunder': 'Geological Affairs has filed another complaint.',
  'mt-wipeout': 'Please stop submitting wet paperwork.',
  'mt-sizzle': 'Your spa expenses have been rejected.',
  'mt-mirage': 'You have been promoted into the department investigating you.',
  'mt-audacity': "You're somebody else's problem now. Unfortunately, so am I.",
};

const DRY_HR_POOL: readonly string[] = [
  "I've forwarded this to the miracles department.",
  'Please take your legally mandated break.',
  "You're making the senior gods uncomfortable.",
  'One human returned in serviceable condition.',
];

function pickDeterministic(pool: readonly string[], seed: number): string {
  return pool[Math.abs(seed) % pool.length];
}

/**
 * Priority-ordered Heaven HR performance review commentary from Janet (Mortal Protection).
 * Preserves the six canonical base cases when called with core run counts alone, and enriches
 * campaign climbs with mountain-specific and career-aware dry HR remarks.
 */
export function selectJanetComment(stats: JanetReviewStats): string {
  const hasContext =
    stats.levelId !== undefined ||
    stats.isFirstCampaignClear !== undefined ||
    stats.isRepeatClimb !== undefined ||
    stats.fastClear !== undefined;
  const seed =
    Math.floor((stats.elapsedMs ?? 0) / 1000) +
    stats.deaths * 3 +
    stats.shrines * 5 +
    (stats.rank ?? 0) * 7;

  if (stats.deaths === 0) {
    if (!hasContext || stats.isFirstCampaignClear) {
      return "I've checked twice. Apparently this is correct.";
    }
    return pickDeterministic(
      [
        "I've checked twice. Apparently this is correct.",
        "I've forwarded this to the miracles department.",
        "You're making the senior gods uncomfortable.",
      ],
      seed,
    );
  }
  if (stats.friendlyFireDeaths >= 3) {
    if (!hasContext || !stats.isRepeatClimb) {
      return 'You have read the job description, yes?';
    }
    return pickDeterministic(
      [
        'You have read the job description, yes?',
        'Your job title is under review.',
      ],
      seed,
    );
  }
  if (stats.deaths >= 10) {
    if (!hasContext || !stats.isRepeatClimb) {
      return 'Afterlife Processing would like a word.';
    }
    return pickDeterministic(
      [
        'Afterlife Processing would like a word.',
        'Gary now has a preferred waiting-room chair.',
      ],
      seed,
    );
  }
  if (stats.shrines >= 5) {
    if (!hasContext || !stats.isRepeatClimb) {
      return "We've had to register another religion.";
    }
    return pickDeterministic(
      [
        "We've had to register another religion.",
        'Theology has requested additional staff.',
      ],
      seed,
    );
  }
  if (stats.clutchSaves >= 3) {
    if (!hasContext || !stats.isRepeatClimb) {
      return 'I have developed a nervous twitch.';
    }
    return pickDeterministic(
      [
        'I have developed a nervous twitch.',
        'Please take your legally mandated break.',
      ],
      seed,
    );
  }

  if (stats.levelId && isStoryCaseId(stats.levelId)) {
    const mountainLine = MOUNTAIN_JANET_REMARKS[stats.levelId];
    if (stats.isFirstCampaignClear || !stats.isRepeatClimb) {
      return mountainLine;
    }
    const repeatPool = [
      mountainLine,
      ...(stats.fastClear ? ["At this pace you'll finish before the paperwork dries."] : []),
      ...(stats.shiftTier === 'exemplary' ? ["I've forwarded this to the miracles department."] : []),
      ...DRY_HR_POOL,
    ];
    return pickDeterministic(repeatPool, seed);
  }

  if (stats.fastClear) {
    return "At this pace you'll finish before the paperwork dries.";
  }
  return 'One human returned in serviceable condition.';
}

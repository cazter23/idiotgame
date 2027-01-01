import { CAMPAIGNS, DAY_SHIFT_CAMPAIGN, scopeToDayShift, type CampaignDef } from './campaigns';
import type { SprintMedalTier, SprintRecordsSnapshot } from './citations';
import { LEVELS, getLevel } from './level';
import {
  ALL_POWERS,
  ALL_SPOT_POWERS,
  DEFAULT_LOADOUT,
  POWER_DEFS,
  normalizeLoadout,
  type PowerKind,
  type SpotPowerKind,
} from './powers';

export type HrRankId =
  | 'probationary-intern'
  | 'junior-watchman'
  | 'field-guardian'
  | 'senior-guardian'
  | 'field-director'
  | 'temporal-auditor'
  | 'celestial-executive'
  | 'regional-overseer'
  | 'archangel-of-logistics'
  | 'chief-miracle-officer';

export interface HrRankDef {
  readonly rank: number;
  readonly id: HrRankId;
  readonly title: string;
  readonly payGradeMultiplier: number;
  readonly promoBonusStars: number;
  /** Short plain-English promotion summary for the Career Ladder. */
  readonly requirementSummary: string;
  /** Casual campaign clear required to earn this rank (R1–R4). */
  readonly requiredClearLevelId?: string;
  /** Endgame alternative A: Official Sprint medal required on every mountain (R5–R7). */
  readonly requiredSprintMedal?: SprintMedalTier;
  /** Endgame alternative B: Total Citations unlocked (R7–R9). */
  readonly requiredCitations?: number;
  /** Minimum unlocked Citations belonging to the `sprint` pillar (R9). */
  readonly requiredSprintCitations?: number;
  /** Next mountain Case File opened when reaching this rank, if any. */
  readonly unlocksLevelId: string | null;
  /** Spot power issued globally when reaching this rank, if any. */
  readonly unlocksPower: SpotPowerKind | null;
  /** Mountain whose Sunset Sprint unlocks when reaching this rank, if any. */
  readonly unlocksSprintLevelId: string | null;
}

export interface PowerUnlockDef {
  readonly requiredClearLevelId: string;
  readonly debutLevelId: string;
}

export interface ProgressionState {
  readonly campaignClears: readonly string[];
  readonly claimedRanks?: readonly number[];
  readonly unlockedCitations?: readonly string[];
  readonly progressionUnlockedAll?: boolean;
}

export interface NextRankProgress {
  readonly nextRank: HrRankDef;
  readonly requirement: string;
  readonly current: number;
  readonly target: number;
  readonly fraction: number;
  readonly medalCount?: number;
  readonly medalTarget?: number;
  readonly citationCount?: number;
  readonly citationTarget?: number;
}

/** Sequential Day Shift campaign Case File order derived from the campaign registry. */
export const CAMPAIGN_ORDER: readonly string[] = DAY_SHIFT_CAMPAIGN.levelIds;

/** Spot powers locked behind campaign milestones (derived from the sim power registry). */
export const POWER_UNLOCK_BY_LEVEL: Partial<Record<SpotPowerKind, PowerUnlockDef>> = Object.fromEntries(
  ALL_SPOT_POWERS.flatMap((kind) => {
    const unlock = POWER_DEFS[kind].unlock;
    return unlock
      ? [[kind, { requiredClearLevelId: unlock.requiredClearLevelId, debutLevelId: unlock.debutLevelId }]]
      : [];
  }),
) as Partial<Record<SpotPowerKind, PowerUnlockDef>>;

/** Strictly sequential 10-rank Heaven HR Career Ladder (R0 → R9). */
export const HR_RANKS: readonly HrRankDef[] = [
  {
    rank: 0,
    id: 'probationary-intern',
    title: 'Probationary Intern',
    payGradeMultiplier: 1.0,
    promoBonusStars: 0,
    requirementSummary: 'Starting rank',
    unlocksLevelId: null,
    unlocksPower: null,
    unlocksSprintLevelId: null,
  },
  {
    rank: 1,
    id: 'junior-watchman',
    title: 'Junior Watchman',
    payGradeMultiplier: 1.05,
    promoBonusStars: 25,
    requirementSummary: 'Clear Case #001 (Sunny Foothills)',
    requiredClearLevelId: 'tutorial',
    unlocksLevelId: 'mt-blunder',
    unlocksPower: null,
    unlocksSprintLevelId: 'tutorial',
  },
  {
    rank: 2,
    id: 'field-guardian',
    title: 'Field Guardian',
    payGradeMultiplier: 1.1,
    promoBonusStars: 35,
    requirementSummary: 'Clear Case #002 (Mt. Blunder)',
    requiredClearLevelId: 'mt-blunder',
    unlocksLevelId: 'mt-wipeout',
    unlocksPower: 'nimbus',
    unlocksSprintLevelId: 'mt-blunder',
  },
  {
    rank: 3,
    id: 'senior-guardian',
    title: 'Senior Guardian',
    payGradeMultiplier: 1.15,
    promoBonusStars: 50,
    requirementSummary: 'Clear Case #003 (Mt. Wipeout)',
    requiredClearLevelId: 'mt-wipeout',
    unlocksLevelId: 'mt-sizzle',
    unlocksPower: 'tether',
    unlocksSprintLevelId: 'mt-wipeout',
  },
  {
    rank: 4,
    id: 'field-director',
    title: 'Field Director',
    payGradeMultiplier: 1.2,
    promoBonusStars: 65,
    requirementSummary: 'Clear Case #004 (Mt. Sizzle)',
    requiredClearLevelId: 'mt-sizzle',
    unlocksLevelId: 'mt-mirage',
    unlocksPower: 'chrono',
    unlocksSprintLevelId: 'mt-sizzle',
  },
  {
    rank: 5,
    id: 'temporal-auditor',
    title: 'Temporal Auditor',
    payGradeMultiplier: 1.25,
    promoBonusStars: 80,
    requirementSummary: 'Clear Case #005 (Mt. Mirage)',
    requiredClearLevelId: 'mt-mirage',
    unlocksLevelId: 'mt-audacity',
    unlocksPower: null,
    unlocksSprintLevelId: 'mt-mirage',
  },
  {
    rank: 6,
    id: 'celestial-executive',
    title: 'Celestial Executive',
    payGradeMultiplier: 1.3,
    promoBonusStars: 100,
    requirementSummary: 'Clear Case #006 (Mt. Audacity)',
    requiredClearLevelId: 'mt-audacity',
    unlocksLevelId: null,
    unlocksPower: null,
    unlocksSprintLevelId: 'mt-audacity',
  },
  {
    rank: 7,
    id: 'regional-overseer',
    title: 'Regional Overseer',
    payGradeMultiplier: 1.35,
    promoBonusStars: 110,
    requirementSummary: 'Bronze+ Sprint on all 6 peaks or 15 Citations',
    requiredSprintMedal: 'bronze',
    requiredCitations: 15,
    unlocksLevelId: null,
    unlocksPower: null,
    unlocksSprintLevelId: null,
  },
  {
    rank: 8,
    id: 'archangel-of-logistics',
    title: 'Archangel of Logistics',
    payGradeMultiplier: 1.4,
    promoBonusStars: 130,
    requirementSummary: 'Gold+ Sprint on all 6 peaks or 20 Citations',
    requiredSprintMedal: 'gold',
    requiredCitations: 20,
    unlocksLevelId: null,
    unlocksPower: null,
    unlocksSprintLevelId: null,
  },
  {
    rank: 9,
    id: 'chief-miracle-officer',
    title: 'Chief Miracle Officer',
    payGradeMultiplier: 1.5,
    promoBonusStars: 180,
    requirementSummary: 'Deity Sprint on all 6 peaks or 25 Citations (incl. 2+ Sprint)',
    requiredSprintMedal: 'deity',
    requiredCitations: 25,
    requiredSprintCitations: 2,
    unlocksLevelId: null,
    unlocksPower: null,
    unlocksSprintLevelId: null,
  },
];

const MEDAL_ORDER: readonly SprintMedalTier[] = ['bronze', 'silver', 'gold', 'deity'];

/** IDs of Citations in the `sprint` pillar (kept local to avoid a circular runtime import with citations.ts). */
const SPRINT_CITATION_IDS: ReadonlySet<string> = new Set([
  'bronze-sprinter',
  'gold-standard',
  'silver-ascension',
  'sunset-legend',
]);

function countSprintCitations(unlockedCitations: readonly string[] | undefined): number {
  if (!unlockedCitations || unlockedCitations.length === 0) return 0;
  let count = 0;
  for (const id of unlockedCitations) {
    if (SPRINT_CITATION_IDS.has(id)) count++;
  }
  return count;
}

function medalAtLeast(medal: SprintMedalTier | null | undefined, min: SprintMedalTier): boolean {
  if (!medal) return false;
  return MEDAL_ORDER.indexOf(medal) >= MEDAL_ORDER.indexOf(min);
}

function levelDisplayName(levelId: string): string {
  return getLevel(levelId)?.name ?? levelId;
}

interface CampaignLevelPosition {
  readonly campaign: CampaignDef;
  readonly index: number;
}

function campaignPositionForLevel(
  levelId: string,
  campaigns: readonly CampaignDef[],
): CampaignLevelPosition | null {
  for (const campaign of campaigns) {
    const index = campaign.levelIds.indexOf(levelId);
    if (index >= 0) return { campaign, index };
  }
  return null;
}

/** Human-readable Heaven HR case code number for a campaign mountain (e.g. "Case #002"). */
export function caseNumberForLevel(levelId: string, campaigns: readonly CampaignDef[] = CAMPAIGNS): string | null {
  const position = campaignPositionForLevel(levelId, campaigns);
  if (!position) return null;
  return `${position.campaign.casePrefix} #${String(position.index + 1).padStart(3, '0')}`;
}

export function isLevelUnlocked(
  state: Readonly<ProgressionState>,
  levelId: string,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): boolean {
  if (state.progressionUnlockedAll) return true;
  const position = campaignPositionForLevel(levelId, campaigns);
  if (!position) return true;
  if (position.index === 0) {
    const gate = position.campaign.unlockRequirement;
    return gate ? state.campaignClears.includes(gate.requiredClearLevelId) : true;
  }
  const required = position.campaign.levelIds[position.index - 1];
  return state.campaignClears.includes(required);
}

export function getUnlockedLevelIds(
  state: Readonly<ProgressionState>,
  levelIds: readonly string[] = LEVELS.map((level) => level.id),
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): string[] {
  return levelIds.filter((id) => isLevelUnlocked(state, id, campaigns));
}

export function getHighestUnlockedLevelId(
  state: Readonly<ProgressionState>,
  levelIds: readonly string[] = LEVELS.map((level) => level.id),
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): string {
  const unlocked = getUnlockedLevelIds(state, levelIds, campaigns);
  return unlocked[unlocked.length - 1] ?? levelIds[0] ?? CAMPAIGN_ORDER[0];
}

export function isPowerUnlocked(state: Readonly<ProgressionState>, power: PowerKind): boolean {
  if (state.progressionUnlockedAll) return true;
  if (power === 'gust') return true;
  const def = POWER_UNLOCK_BY_LEVEL[power];
  if (!def) return true;
  return state.campaignClears.includes(def.requiredClearLevelId);
}

export function getUnlockedPowers(state: Readonly<ProgressionState>): PowerKind[] {
  return ALL_POWERS.filter((power) => isPowerUnlocked(state, power));
}

export function isSprintUnlockedForLevel(state: Readonly<ProgressionState>, levelId: string): boolean {
  if (state.progressionUnlockedAll) return true;
  return state.campaignClears.includes(levelId);
}

/**
 * Filter locked powers out of a loadout, fill missing Spot slots from the fallback level's unlocked defaults
 * and then unlocked ALL_SPOT_POWERS, and normalize via normalizeLoadout().
 */
export function sanitizeLoadoutForProgression(
  state: Readonly<ProgressionState>,
  loadout?: readonly PowerKind[] | null,
  fallbackLevelId?: string,
): readonly PowerKind[] {
  const spots: SpotPowerKind[] = [];
  const tryAdd = (kind: PowerKind) => {
    if (spots.length >= 2) return;
    if (kind === 'gust') return;
    if (!(ALL_SPOT_POWERS as readonly string[]).includes(kind)) return;
    if (!isPowerUnlocked(state, kind)) return;
    if (!spots.includes(kind)) spots.push(kind);
  };

  if (loadout) {
    for (const kind of loadout) tryAdd(kind);
  }
  if (spots.length < 2) {
    const levelDefault = fallbackLevelId ? getLevel(fallbackLevelId)?.defaultLoadout : undefined;
    for (const kind of levelDefault ?? DEFAULT_LOADOUT) tryAdd(kind);
  }
  if (spots.length < 2) {
    for (const kind of ALL_SPOT_POWERS) tryAdd(kind);
  }
  return normalizeLoadout(['gust', ...spots]);
}

function isRankRequirementMet(
  rankDef: HrRankDef,
  state: Readonly<ProgressionState>,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): boolean {
  if (rankDef.rank === 0) return true;
  if (rankDef.requiredClearLevelId) {
    return state.campaignClears.includes(rankDef.requiredClearLevelId);
  }
  const hasSprintAll = Boolean(
    rankDef.requiredSprintMedal &&
      allLevelIds.length > 0 &&
      allLevelIds.every((id) => medalAtLeast(sprintRecords[id]?.medal, rankDef.requiredSprintMedal!)),
  );
  const unlockedCitations = state.unlockedCitations;
  const hasCitations = Boolean(
    rankDef.requiredCitations !== undefined &&
      (unlockedCitations?.length ?? 0) >= rankDef.requiredCitations &&
      (rankDef.requiredSprintCitations === undefined ||
        countSprintCitations(unlockedCitations) >= rankDef.requiredSprintCitations),
  );
  return hasSprintAll || hasCitations;
}

/**
 * Evaluate the Heaven HR Career Ladder strictly sequentially (R0 → R9), stopping at the first unmet rank.
 * Ensures migrated saves with preserved Citations/Sprint medals still progress through Cases #001–#006 first.
 */
export function computeCareerRank(
  state: Readonly<ProgressionState>,
  sprintRecords: SprintRecordsSnapshot = {},
  allLevelIds: readonly string[] = DAY_SHIFT_CAMPAIGN.levelIds,
): HrRankDef {
  if (state.progressionUnlockedAll) {
    return HR_RANKS[HR_RANKS.length - 1];
  }
  const scopedIds = scopeToDayShift(allLevelIds);
  const dayShiftIds = scopedIds.length > 0 ? scopedIds : DAY_SHIFT_CAMPAIGN.levelIds;
  let current = HR_RANKS[0];
  for (let i = 1; i < HR_RANKS.length; i++) {
    const candidate = HR_RANKS[i];
    if (!isRankRequirementMet(candidate, state, sprintRecords, dayShiftIds)) break;
    current = candidate;
  }
  return current;
}

export const getCareerRank = computeCareerRank;

export function getNextRankProgress(
  state: Readonly<ProgressionState>,
  sprintRecords: SprintRecordsSnapshot = {},
  allLevelIds: readonly string[] = DAY_SHIFT_CAMPAIGN.levelIds,
): NextRankProgress | null {
  const current = computeCareerRank(state, sprintRecords, allLevelIds);
  const nextRank = HR_RANKS[current.rank + 1];
  if (!nextRank) return null;

  if (nextRank.requiredClearLevelId) {
    const caseCode = caseNumberForLevel(nextRank.requiredClearLevelId);
    const name = levelDisplayName(nextRank.requiredClearLevelId);
    const requirement = caseCode ? `Clear ${caseCode} (${name})` : `Clear ${name}`;
    return {
      nextRank,
      requirement,
      current: 0,
      target: 1,
      fraction: 0,
    };
  }

  const scopedIds = scopeToDayShift(allLevelIds);
  const levelIds = scopedIds.length > 0 ? scopedIds : DAY_SHIFT_CAMPAIGN.levelIds;
  const medalTarget = levelIds.length;
  const medalCount = nextRank.requiredSprintMedal
    ? levelIds.filter((id) => medalAtLeast(sprintRecords[id]?.medal, nextRank.requiredSprintMedal!)).length
    : 0;
  const citationTarget = nextRank.requiredCitations ?? 0;
  const citationCount = Math.min(citationTarget, state.unlockedCitations?.length ?? 0);
  const medalLabel =
    nextRank.requiredSprintMedal === 'deity'
      ? 'Deity'
      : nextRank.requiredSprintMedal === 'gold'
        ? 'Gold'
        : 'Bronze';

  const medalFrac = medalTarget > 0 ? Math.min(1, medalCount / medalTarget) : 0;
  const citeFrac = citationTarget > 0 ? Math.min(1, citationCount / citationTarget) : 0;
  const useCitations = citeFrac >= medalFrac;

  return {
    nextRank,
    requirement: `${medalCount} / ${medalTarget} ${medalLabel} Sprint medals or ${citationCount} / ${citationTarget} Citations`,
    current: useCitations ? citationCount : medalCount,
    target: useCitations ? citationTarget : medalTarget,
    fraction: Math.max(medalFrac, citeFrac),
    medalCount,
    medalTarget,
    citationCount,
    citationTarget,
  };
}

function unlockRequirementLevelId(levelId: string, campaigns: readonly CampaignDef[]): string | null {
  const position = campaignPositionForLevel(levelId, campaigns);
  if (!position) return null;
  if (position.index === 0) {
    return position.campaign.unlockRequirement?.requiredClearLevelId ?? null;
  }
  return position.campaign.levelIds[position.index - 1];
}

export function levelUnlockRequirement(
  levelId: string,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): string | null {
  const reqId = unlockRequirementLevelId(levelId, campaigns);
  if (!reqId) return null;
  const caseCode = caseNumberForLevel(reqId, campaigns);
  const name = levelDisplayName(reqId);
  return caseCode ? `Clear ${caseCode} (${name})` : `Clear ${name}`;
}

export function levelLockStampText(
  levelId: string,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): string | null {
  const reqId = unlockRequirementLevelId(levelId, campaigns);
  if (!reqId) return null;
  const caseCode = caseNumberForLevel(reqId, campaigns);
  return caseCode ? `SEALED · CLEAR ${caseCode.toUpperCase()}` : 'SEALED';
}

export function levelLockButtonLabel(
  levelId: string,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): string | null {
  const reqId = unlockRequirementLevelId(levelId, campaigns);
  if (!reqId) return null;
  return `Locked · Clear ${levelDisplayName(reqId)}`;
}

/** Display names derived from the single sim power registry. */
export const POWER_DISPLAY_NAMES: Record<SpotPowerKind, string> = Object.fromEntries(
  ALL_SPOT_POWERS.map((kind) => [kind, POWER_DEFS[kind].displayName]),
) as Record<SpotPowerKind, string>;

export function powerUnlockRequirement(power: PowerKind): string | null {
  if (power === 'gust') return null;
  const def = POWER_UNLOCK_BY_LEVEL[power];
  if (!def) return null;
  const caseCode = caseNumberForLevel(def.requiredClearLevelId);
  const reqName = levelDisplayName(def.requiredClearLevelId);
  const powerName = POWER_DISPLAY_NAMES[power];
  return caseCode
    ? `Clear ${caseCode} (${reqName}) to unlock ${powerName}`
    : `Clear ${reqName} to unlock ${powerName}`;
}

export function powerChipLockTooltip(power: PowerKind): string | null {
  if (power === 'gust') return null;
  const def = POWER_UNLOCK_BY_LEVEL[power];
  if (!def) return null;
  return `Issued upon unlocking ${levelDisplayName(def.debutLevelId)}`;
}

export function sprintUnlockRequirement(levelId: string): string {
  return `Clear ${levelDisplayName(levelId)} in Casual Stroll to unlock Sunset Sprint`;
}

import type { DeathKind } from '../gary';
import type { GameMode } from '../level';
import type { PowerKind, SpotPowerKind } from '../powers';
import type { HrRankDef } from '../progression';
import type { Modifiers } from '../sim';
import type { CareerStoryState } from '../story-state';
import type { SynergyKind } from '../synergies';

export type { CareerStoryState } from '../story-state';

export type GarySkinId =
  | 'classic'
  | 'marmot'
  | 'tourist'
  | 'beekeeper'
  | 'skipro'
  | 'crashtest'
  | 'tinfoil'
  | 'safety'
  | 'wizard'
  | 'cloudhopper'
  | 'stunt'
  | 'explorer'
  | 'tiki'
  | 'nomad'
  | 'executive'
  | 'silver'
  | 'deity';

export type PowerFxId = 'classic' | 'sakura' | 'aurora' | 'volcanic' | 'inkpop' | 'bureaucracy';

export type EarthSkinId = 'classic' | 'cabinet' | 'pancakes' | 'totem' | 'crystal' | 'obelisk';

export type BoulderSkinId = 'classic' | 'cheese' | 'bowling' | 'disco' | 'meteor' | 'fullMoon';

export type NimbusSkinId = 'classic' | 'trampoline' | 'donut' | 'jello' | 'ufo' | 'cushion';

export type ChronoSkinId = 'classic' | 'grandfather' | 'universe' | 'bubblegum' | 'heaven-hr' | 'hourglass';
export type TetherSkinId = 'classic' | 'vine' | 'lasso' | 'plasma' | 'candy' | 'velvetRope';

export type ShrineMonumentId =
  | 'classic'
  | 'campfire'
  | 'snowman'
  | 'watercooler'
  | 'neonhalo'
  | 'goldengary'
  | 'tikiAltar'
  | 'magmaLamp'
  | 'oasis'
  | 'approvedStamp';

export type CitationId =
  | 'foothills-graduate'
  | 'blunder-survivor'
  | 'wipeout-legend'
  | 'sizzle-survivor'
  | 'mirage-survivor'
  | 'audacity-survivor'
  | 'executive-clearance'
  | 'osha-compliant'
  | 'waiver-signed'
  | 'field-scientist'
  | 'mad-scientist'
  | 'in-the-zone'
  | 'air-mail'
  | 'close-call'
  | 'smooth-operator'
  | 'alley-oop-ace'
  | 'shrine-architect'
  | 'combo-artist'
  | 'slingshot-ace'
  | 'thermal-specialist'
  | 'hr-incident-report'
  | 'full-medical-chart'
  | 'frequent-flyer'
  | 'bronze-sprinter'
  | 'gold-standard'
  | 'silver-ascension'
  | 'sunset-legend';

export type CitationPillar = 'expedition' | 'combo' | 'comedy' | 'sprint';

export type UnlockSource = 'default' | 'stars' | 'citation' | 'secret';

export type SprintMedalTier = 'bronze' | 'silver' | 'gold' | 'deity';

export const INCIDENTS = {
  dizzy: 'Motion Sickness',
  theft: 'Identity Theft',
  sun: 'Workplace Harassment',
  flex: 'Employee of the Month',
  sleep: 'Divine Negligence',
  army: 'Union Formation',
  logo: 'Existential Crisis',
} as const;
export type Incident = keyof typeof INCIDENTS;
export const INCIDENT_IDS = Object.keys(INCIDENTS) as Incident[];

export interface CosmeticSwatch {
  primary: string;
  secondary: string;
  accent: string;
}

export interface GarySkinDef {
  id: GarySkinId;
  name: string;
  tagline: string;
  /** Gold Star cost, 0 for free default, or null for Trophy / Citation-only skins. */
  price: number | null;
  citationId: CitationId | null;
  /** Campaign mountain clear required before this item can be purchased with Gold Stars. */
  requiredClearLevelId?: string;
  /** How this outfit is unlocked; derived from id/price/citationId when omitted. */
  unlockSource?: UnlockSource;
  /** Playful hint shown in the inspector for easter-egg skins without a Citation card. */
  secretText?: string;
}

export interface PowerFxDef {
  id: PowerFxId;
  name: string;
  tagline: string;
  price: number;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export interface EarthSkinDef {
  id: EarthSkinId;
  name: string;
  tagline: string;
  price: number;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export interface BoulderSkinDef {
  id: BoulderSkinId;
  name: string;
  tagline: string;
  price: number;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export interface NimbusSkinDef {
  id: NimbusSkinId;
  name: string;
  tagline: string;
  price: number;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export interface ChronoSkinDef {
  id: ChronoSkinId;
  name: string;
  tagline: string;
  price: number | null;
  citationId?: CitationId;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export interface TetherSkinDef {
  id: TetherSkinId;
  name: string;
  tagline: string;
  price: number;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export interface ShrineMonumentDef {
  id: ShrineMonumentId;
  name: string;
  tagline: string;
  /** Gold Star cost, 0 for default, or null for Trophy-only shrines. */
  price: number | null;
  citationId?: CitationId;
  requiredClearLevelId?: string;
  swatch: CosmeticSwatch;
}

export type TrophyReward =
  | { kind: 'skin'; id: GarySkinId }
  | { kind: 'chrono'; id: ChronoSkinId }
  | { kind: 'shrine'; id: ShrineMonumentId };

export interface CitationDef {
  id: CitationId;
  title: string;
  pillar: CitationPillar;
  description: string;
  rewardStars: number;
  targetCount: number;
  /** Declarative mountain completion target (e.g. 'tutorial', 'mt-blunder', 'mt-wipeout'). */
  readonly levelId?: string;
  /** Optional prestige trophy unlocked immediately alongside the Gold Star reward. */
  readonly trophyReward?: TrophyReward;
}

export type SprintRecordsSnapshot = Record<string, { medal: SprintMedalTier | null }>;

/**
 * Version of the persisted CareerState JSON shape.
 * Bump this whenever parseCareerState() starts migrating, coercing, or adding fields that older
 * saves may lack, so CareerStore can persist the upgraded save once instead of re-migrating on
 * every startup. v1 introduces the explicit schemaVersion marker (superseding legacy field checks).
 */
export const CAREER_SCHEMA_VERSION = 1;

export interface CareerState {
  /** Persisted schema marker; older saves lack it and are migrated once by CareerStore. */
  readonly schemaVersion: number;
  version: 2;
  goldStars: number;
  lifetimeStarsEarned: number;
  incidents: Incident[];
  ownedSkins: GarySkinId[];
  ownedPowerFx: PowerFxId[];
  ownedEarthSkins: EarthSkinId[];
  ownedBoulderSkins: BoulderSkinId[];
  ownedNimbusSkins: NimbusSkinId[];
  ownedTetherSkins: TetherSkinId[];
  ownedChronoSkins: ChronoSkinId[];
  ownedShrines: ShrineMonumentId[];
  equippedSkin: GarySkinId;
  equippedPowerFx: PowerFxId;
  equippedEarthSkin: EarthSkinId;
  equippedBoulderSkin: BoulderSkinId;
  equippedNimbusSkin: NimbusSkinId;
  equippedTetherSkin: TetherSkinId;
  equippedChronoSkin: ChronoSkinId;
  equippedShrine: ShrineMonumentId;
  /** Rotate a fresh unlocked outfit at the start of each climb. */
  shuffleUnlocked: boolean;
  unlockedCitations: CitationId[];
  /** Skins unlocked since the player last opened Locker (for notification dot). */
  unseenSkins: GarySkinId[];
  /** Chrono skins unlocked since the player last opened Locker. */
  unseenChronoSkins: ChronoSkinId[];
  /** Shrines unlocked since the player last opened Locker. */
  unseenShrines: ShrineMonumentId[];
  /** Citations completed since the player last opened Locker. */
  unseenCitations: CitationId[];
  /** Campaign mountains newly unlocked via promotion and not yet started. */
  unseenLevels: string[];
  /** Spot powers newly issued via promotion and not yet successfully cast. */
  unseenPowers: SpotPowerKind[];
  /** Unique DeathKinds witnessed across non-tainted runs. */
  deathKindsSeen: DeathKind[];
  /** Unique SynergyKinds triggered across non-tainted runs. */
  synergiesSeen: SynergyKind[];
  /** Mountain IDs summited at least once. */
  mountainsCleared: string[];
  /** Mountain IDs cleared in non-tainted Casual Stroll under the HR progression system. */
  campaignClears: string[];
  /** Rank numbers (1..7) whose one-time HR Promotion Star Bonus has already been granted. */
  claimedRanks: number[];
  /** Newly unlocked spot powers whose one-time HUD onboarding hint has been shown/completed. */
  seenPowerHints: SpotPowerKind[];
  /** True only when Debug Tools unlockAll() has opened the entire progression ladder. */
  progressionUnlockedAll: boolean;
  /** One-time gate marking that this save has been initialized for Heaven HR progression. */
  progressionMigrated: boolean;
  /** One-time gate marking legacy 8-rank claimedRanks [5, 6, 7] -> [6, 7, 8] remap for Mt. Mirage. */
  mirageRankMigrated: boolean;
  /** One-time gate marking legacy 9-rank claimedRanks [6, 7, 8] -> [7, 8, 9] remap for Mt. Audacity. */
  audacityRankMigrated: boolean;
  /** One-time gate grandfathering heaven-hr Chrono trophy when it moved from mirage-survivor to audacity-survivor. */
  chronoTrophyMigrated: boolean;
  /** One-time gate marking that this save has migrated into versioned campaign story state. */
  storyMigrated: boolean;
  /** Versioned campaign story progress (entered cases, handled films, discoveries, read docs, pending arrivals). */
  story: CareerStoryState;
  /** Mountains whose one-time First Clear star bonus has been paid. */
  firstClearsPaid: string[];
  /** Per-mountain Official Sprint medal tiers whose one-time star bonus has been paid. */
  claimedMedalTiers: Record<string, SprintMedalTier[]>;
  /** One-time gate so v1 → v2 retroactive Citation star payouts never double-pay. */
  v2Migrated: boolean;
  totalDeaths: number;
  friendlyFire: number;
  deathsByKind: Partial<Record<DeathKind, number>>;
  deathsByLevel: Record<string, number>;
  lastShift: { levelId: string; deaths: number; stars: number } | null;
  totalShrines: number;
  totalSynergies: number;
  tetherSynergies: number;
  volcanicSynergies: number;
  totalClutchSaves: number;
  totalFeatherLandings: number;
  totalAlleyOops: number;
  totalDivineFlowRuns: number;
  waiverClears: number;
  airMailLevels: string[];
}

export interface ClimbWinSnapshot {
  levelId: string;
  deaths: number;
  loadout: readonly PowerKind[];
  modifiers: Readonly<Modifiers>;
  bestDevotionStreak: number;
  sprintRecords: SprintRecordsSnapshot;
  allLevelIds: readonly string[];
  shrinesBuilt?: number;
  synergiesCount?: number;
  clutchSavesCount?: number;
  /** Climb mode ('casual' or 'sprint'). Defaults to 'sprint' when officialSprint is true, else 'casual'. */
  mode?: GameMode;
  officialSprint?: boolean;
  /** Optional explicit medal for this climb; falls back to sprintRecords[levelId]?.medal. */
  sprintMedal?: SprintMedalTier | null;
  /** Shift Review Gold Star bonus for Casual climbs (0, 10, or 15). */
  shiftReviewStars?: number;
  /** Shift Review verdict label for Casual climbs. */
  shiftReviewLabel?: string;
  /** True when mid-run devotion Tier 3 events were already fed into applyMidRunEvent. */
  divineFlowRecordedMidRun?: boolean;
}

export interface PromotionEvent {
  readonly rank: HrRankDef;
  readonly bonusStars: number;
  readonly unlockedLevelId: string | null;
  readonly unlockedPower: SpotPowerKind | null;
  readonly unlockedSprintLevelId: string | null;
}

export interface PayoutLineItem {
  label: string;
  stars: number;
}

export interface ClimbStarPayout {
  total: number;
  items: PayoutLineItem[];
  nextFirstClearsPaid: string[];
  nextClaimedMedals: Record<string, SprintMedalTier[]>;
}

export interface CitationProgress {
  current: number;
  target: number;
  done: boolean;
  label: string;
}

export type CareerUpdate = { state: CareerState; newlyUnlocked: CitationId[] };
export type ClimbWinUpdate = {
  state: CareerState;
  newlyUnlocked: CitationId[];
  payout: ClimbStarPayout;
  promotions: PromotionEvent[];
  /** True iff this eligible win added a brand-new casual campaign clear. */
  isFirstCampaignClear: boolean;
};
export type PurchaseResult = { state: CareerState; purchased: boolean };

/** Internal deduplication helper shared by citations submodules. */
export function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

import { SKILL } from './config';
import type { DeathKind } from './gary';
import { LEVELS, getLevel, type GameMode } from './level';
import { ALL_SPOT_POWERS, type PowerKind, type SpotPowerKind } from './powers';
import { countActiveModifiers, waiverStarMultiplier } from './modifiers';
import { HR_RANKS, caseNumberForLevel, computeCareerRank, type HrRankDef } from './progression';
import type { Modifiers, SimEvent } from './sim';
import {
  appendStoryId,
  emptyStoryState,
  isStoryCaseId,
  parseStoryState,
  type CareerStoryState,
} from './story-state';
import { ALL_SYNERGY_KINDS, type SynergyKind } from './synergies';

export type { CareerStoryState } from './story-state';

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

export const GARY_SKINS: readonly GarySkinDef[] = [
  { id: 'classic', name: 'Classic Gary', tagline: 'Original beanie. Zero survival instincts.', price: 0, citationId: null, unlockSource: 'default' },
  { id: 'tourist', name: 'Sunscreen Tourist', tagline: 'Here for the view and several preventable accidents.', price: 55, citationId: null, unlockSource: 'stars' },
  { id: 'beekeeper', name: 'Bee-Keeper Gary', tagline: 'The veil is protective. The hugging is not.', price: 70, citationId: null, unlockSource: 'stars' },
  { id: 'crashtest', name: 'Crash-Test Gary', tagline: 'Seven incidents. Somehow still employee of the month.', price: 75, citationId: null, unlockSource: 'stars' },
  { id: 'safety', name: 'HR Safety Intern', tagline: 'High-vis vest. Low-risk climb. Paperwork immaculate.', price: 90, citationId: null, unlockSource: 'stars' },
  { id: 'tinfoil', name: 'Tin-Foil Gary', tagline: 'The mountain is hiding something. Probably another mountain.', price: 85, citationId: null, requiredClearLevelId: 'tutorial', unlockSource: 'stars' },
  { id: 'wizard', name: 'Combo Wizard', tagline: 'Turns three good saves into one suspicious robe.', price: 100, citationId: null, requiredClearLevelId: 'tutorial', unlockSource: 'stars' },
  { id: 'skipro', name: '80s Ski-Pro', tagline: 'Neon is a legally recognised safety feature.', price: 80, citationId: null, requiredClearLevelId: 'mt-blunder', unlockSource: 'stars' },
  { id: 'cloudhopper', name: 'Cloud Hopper', tagline: 'Fragile cargo. Miraculous delivery.', price: 105, citationId: null, requiredClearLevelId: 'mt-blunder', unlockSource: 'stars' },
  { id: 'stunt', name: 'Stunt Gary', tagline: 'Signed the waiver without reading past “danger”.', price: 120, citationId: null, requiredClearLevelId: 'mt-wipeout', unlockSource: 'stars' },
  { id: 'explorer', name: 'Volcano Explorer', tagline: 'Pith helmet rated for mild lava and severe overconfidence.', price: 95, citationId: null, requiredClearLevelId: 'mt-sizzle', unlockSource: 'stars' },
  { id: 'tiki', name: 'Lava Luau Gary', tagline: 'Tiki headband, hibiscus shirt, zero fear of active calderas.', price: 115, citationId: null, requiredClearLevelId: 'mt-sizzle', unlockSource: 'stars' },
  { id: 'nomad', name: 'Mirage Nomad', tagline: 'Cardboard sun-hood, linen scarf, zero hydration strategy.', price: 95, citationId: null, requiredClearLevelId: 'mt-mirage', unlockSource: 'stars' },
  { id: 'executive', name: 'Executive Gary', tagline: 'Crooked power tie, moon-boot cuffs, pending HR approval.', price: 125, citationId: null, requiredClearLevelId: 'mt-audacity', unlockSource: 'stars' },
  { id: 'silver', name: 'Silver Deity Gary', tagline: 'One mountain perfected. Chrome-plated humility.', price: null, citationId: 'silver-ascension', unlockSource: 'citation' },
  { id: 'deity', name: 'Golden Deity Gary', tagline: 'Every peak perfected. Officially too shiny for HR.', price: null, citationId: 'sunset-legend', unlockSource: 'citation' },
  { id: 'marmot', name: 'Marmot Gary', tagline: 'The promotion went to his head. And his tail.', price: null, citationId: null, unlockSource: 'secret' },
];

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

export const DIVINE_FX_THEMES: readonly PowerFxDef[] = [
  {
    id: 'classic',
    name: 'Classic Heaven',
    tagline: 'Golden gusts, carved stone pillars, sunlit clouds.',
    price: 0,
    swatch: { primary: '#ffc532', secondary: '#7bc9ff', accent: '#f7e6b7' },
  },
  {
    id: 'sakura',
    name: 'Sakura Breeze',
    tagline: 'Petal-swept pink gusts, mossy temple pillars, blossom Nimbus.',
    price: 90,
    swatch: { primary: '#ff8fb8', secondary: '#ffd6e6', accent: '#6d9b65' },
  },
  {
    id: 'aurora',
    name: 'Aurora Borealis',
    tagline: 'Mint/cyan/violet wind ribbons, crystal ice pillars, polar-glow Nimbus.',
    price: 110,
    requiredClearLevelId: 'mt-wipeout',
    swatch: { primary: '#56f0c8', secondary: '#72b8ff', accent: '#b07dff' },
  },
  {
    id: 'volcanic',
    name: 'Volcanic Ember',
    tagline: 'Ember-spark gusts, obsidian magma-veined pillars, glowing boulders.',
    price: 130,
    requiredClearLevelId: 'mt-sizzle',
    swatch: { primary: '#ff6a2b', secondary: '#342b38', accent: '#ffd24a' },
  },
  {
    id: 'inkpop',
    name: 'Ink & Pop',
    tagline: 'Bold comic halftone cyan, gold, and magenta power bursts.',
    price: 150,
    requiredClearLevelId: 'mt-mirage',
    swatch: { primary: '#26d6f5', secondary: '#ff42a1', accent: '#ffe135' },
  },
  {
    id: 'bureaucracy',
    name: 'Celestial Bureaucracy',
    tagline: 'Sticky-note gusts, gold-stamp bursts, crisp parchment pillars.',
    price: 135,
    requiredClearLevelId: 'mt-audacity',
    swatch: { primary: '#f5e6b3', secondary: '#2f4570', accent: '#e84438' },
  },
];

export const EARTH_SKINS: readonly EarthSkinDef[] = [
  {
    id: 'classic',
    name: 'Classic Stone',
    tagline: 'Biome-carved ridge rock. Reliable and OSHA-approved.',
    price: 0,
    swatch: { primary: '#9a6d52', secondary: '#74b739', accent: '#857c6f' },
  },
  {
    id: 'cabinet',
    name: 'HR Filing Cabinet',
    tagline: 'Four drawers of incident reports rising straight out of the mountain.',
    price: 80,
    swatch: { primary: '#efe8d8', secondary: '#465368', accent: '#f1c232' },
  },
  {
    id: 'pancakes',
    name: 'Stack of Pancakes',
    tagline: 'Fluffy buttermilk architecture with load-bearing maple syrup.',
    price: 100,
    swatch: { primary: '#d99a4e', secondary: '#8b4a1a', accent: '#ffd95a' },
  },
  {
    id: 'totem',
    name: 'Mountain Totem',
    tagline: 'Carved faces of Gary, a bear, and one deeply judgmental marmot.',
    price: 115,
    requiredClearLevelId: 'mt-blunder',
    swatch: { primary: '#a66a3e', secondary: '#5d7f3a', accent: '#f2c48a' },
  },
  {
    id: 'crystal',
    name: 'Crystal Geode Spire',
    tagline: 'Faceted alpine amethyst erupting with suspiciously high resale value.',
    price: 135,
    requiredClearLevelId: 'mt-wipeout',
    swatch: { primary: '#7d4ce0', secondary: '#c9a8ff', accent: '#5ff0ff' },
  },
  {
    id: 'obelisk',
    name: 'Sun Obelisk',
    tagline: 'Carved sandstone monolith with a mildly floating golden cap.',
    price: 125,
    requiredClearLevelId: 'mt-mirage',
    swatch: { primary: '#d9a45b', secondary: '#2c9fb8', accent: '#ffd65c' },
  },
];

export const BOULDER_SKINS: readonly BoulderSkinDef[] = [
  {
    id: 'classic',
    name: 'Classic Meteor',
    tagline: 'Standard-issue celestial rock with a gleaming warning halo.',
    price: 0,
    swatch: { primary: '#9aa4c2', secondary: '#fff3a0', accent: '#5c5348' },
  },
  {
    id: 'cheese',
    name: 'Giant Wheel of Cheese',
    tagline: 'Aged alpine cheddar. Terrifying to bears and lactose-intolerant goats.',
    price: 85,
    swatch: { primary: '#ffd24a', secondary: '#f0a91e', accent: '#8a4a14' },
  },
  {
    id: 'bowling',
    name: 'Cosmic Bowling Ball',
    tagline: 'Three finger holes and a 7-10 split attitude.',
    price: 100,
    swatch: { primary: '#2b1a6e', secondary: '#ff42c8', accent: '#5ef2ff' },
  },
  {
    id: 'disco',
    name: 'Mirror Disco Ball',
    tagline: '100% reflective funk rolling downhill at unsafe speeds.',
    price: 125,
    requiredClearLevelId: 'mt-blunder',
    swatch: { primary: '#dfe7f2', secondary: '#9fb2c8', accent: '#ff5fb0' },
  },
  {
    id: 'meteor',
    name: 'Molten Meteor',
    tagline: 'Freshly chipped from the sun. Still sizzling.',
    price: 140,
    requiredClearLevelId: 'mt-sizzle',
    swatch: { primary: '#2d2628', secondary: '#ff5a14', accent: '#ffd24a' },
  },
  {
    id: 'fullMoon',
    name: 'Full Moon',
    tagline: 'Pulled straight out of overtime orbit. Mildly grumpy.',
    price: 135,
    requiredClearLevelId: 'mt-audacity',
    swatch: { primary: '#e8edf7', secondary: '#2e3a6a', accent: '#8fe7ff' },
  },
];

export const NIMBUS_SKINS: readonly NimbusSkinDef[] = [
  {
    id: 'classic',
    name: 'Classic Nimbus',
    tagline: 'Fluffy sunlit cushion with a golden halo rim.',
    price: 0,
    swatch: { primary: '#fffbf0', secondary: '#ffd966', accent: '#dbe8f5' },
  },
  {
    id: 'trampoline',
    name: 'Circus Trampoline',
    tagline: 'Carnival-grade spring mat. No waivers signed.',
    price: 80,
    swatch: { primary: '#e0473c', secondary: '#fff3d6', accent: '#ffd24a' },
  },
  {
    id: 'donut',
    name: 'Frosted Sprinkle Donut',
    tagline: 'Strawberry glaze provides an extra 12% sugar bounce.',
    price: 95,
    swatch: { primary: '#e8a65a', secondary: '#ff8fb8', accent: '#5ef2ff' },
  },
  {
    id: 'jello',
    name: 'Wobbly Jello Mold',
    tagline: 'Translucent lime physics. Certified jiggly.',
    price: 115,
    requiredClearLevelId: 'mt-wipeout',
    swatch: { primary: '#8ce63a', secondary: '#d9ff9e', accent: '#f2f5f8' },
  },
  {
    id: 'ufo',
    name: 'Retro UFO Saucer',
    tagline: 'Chrome flying saucer with a gentle tractor-beam lift.',
    price: 135,
    requiredClearLevelId: 'mt-mirage',
    swatch: { primary: '#cfd8e4', secondary: '#5ef2ff', accent: '#ff42a1' },
  },
  {
    id: 'cushion',
    name: 'Royal Velvet Cushion',
    tagline: 'Plush tufted VIP pillow. Certified soft landings for questionable decisions.',
    price: 125,
    requiredClearLevelId: 'mt-audacity',
    swatch: { primary: '#b5223e', secondary: '#ffd55a', accent: '#7a1228' },
  },
];

export const CHRONO_SKINS: readonly ChronoSkinDef[] = [
  {
    id: 'classic', name: 'Classic', price: 0,
    tagline: 'A little borrowed time. Inherits your Divine FX colours.',
    swatch: { primary: '#52e8ff', secondary: '#ffdf68', accent: '#fff3b8' },
  },
  {
    id: 'grandfather', name: 'Grandfather Clock', price: 85,
    tagline: 'Brass gears, walnut trim and a pendulum older than Gary.',
    swatch: { primary: '#914721', secondary: '#ffc454', accent: '#fff0bd' },
  },
  {
    id: 'universe', name: 'Pocket Universe', price: 140,
    requiredClearLevelId: 'mt-mirage',
    tagline: 'Three planets. One black hole. No forwarding address.',
    swatch: { primary: '#633ab8', secondary: '#85efff', accent: '#ffab65' },
  },
  {
    id: 'bubblegum', name: 'Bubblegum', price: 100,
    tagline: 'Stretch a second until it pops. Strawberry scented.',
    swatch: { primary: '#fa68af', secondary: '#fff1fb', accent: '#77ffea' },
  },
  {
    id: 'heaven-hr', name: 'Heaven HR', price: null, citationId: 'audacity-survivor',
    tagline: 'All overtime requests must be filed in triplicate.',
    swatch: { primary: '#293a59', secondary: '#ffefc0', accent: '#ed4034' },
  },
  {
    id: 'hourglass', name: 'Hourglass Relic', price: null, citationId: 'mirage-survivor',
    tagline: 'Desert sand drifts upward until the overtime clears.',
    swatch: { primary: '#c9953f', secondary: '#f3dfb0', accent: '#45d6cc' },
  },
];

export const TETHER_SKINS: readonly TetherSkinDef[] = [
  {
    id: 'classic',
    name: 'Classic Halo',
    tagline: 'Celestial golden halo ring and elastic beam. Inherits equipped Divine FX theme.',
    price: 0,
    swatch: { primary: '#ffe066', secondary: '#fff6c2', accent: '#ffb833' },
  },
  {
    id: 'vine',
    name: 'Jungle Vine Lasso',
    tagline: 'Braided emerald jungle vine with hibiscus blossoms and snappy vine whip.',
    price: 85,
    swatch: { primary: '#2da85c', secondary: '#ff5e7e', accent: '#ffd24a' },
  },
  {
    id: 'lasso',
    name: 'Rodeo Rope Lasso',
    tagline: 'Braided hemp cowboy lariat with brass cinch knot and taut trail rope.',
    price: 100,
    swatch: { primary: '#d8a45c', secondary: '#8f5c2a', accent: '#ffd44a' },
  },
  {
    id: 'plasma',
    name: 'Cyber Laser Chain',
    tagline: 'Octagonal neon energy emitter firing a crackling cyan-magenta plasma beam.',
    price: 125,
    requiredClearLevelId: 'mt-sizzle',
    swatch: { primary: '#38f2ff', secondary: '#ff3ec8', accent: '#23263d' },
  },
  {
    id: 'candy',
    name: 'Rainbow Candy Ribbon',
    tagline: 'Glossy peppermint candy halo streaming a pastel carnival ribbon and sprinkles.',
    price: 140,
    requiredClearLevelId: 'mt-mirage',
    swatch: { primary: '#ff6ba8', secondary: '#ffe052', accent: '#6ee8ff' },
  },
  {
    id: 'velvetRope',
    name: 'Velvet Rope',
    tagline: 'Pearly Gates intake queue stanchion. No cutting in line.',
    price: 110,
    requiredClearLevelId: 'mt-audacity',
    swatch: { primary: '#b01f3d', secondary: '#ffd45c', accent: '#8a1730' },
  },
];

export const SHRINE_MONUMENTS: readonly ShrineMonumentDef[] = [
  {
    id: 'classic',
    name: 'Classic Cairn',
    tagline: 'Stacked stone altar and golden halo.',
    price: 0,
    swatch: { primary: '#b5ab9e', secondary: '#ffd24a', accent: '#7c746a' },
  },
  {
    id: 'campfire',
    name: 'Campfire & Marshmallows',
    tagline: 'Warm stone firepit with roasting stick.',
    price: 60,
    swatch: { primary: '#ff7b2e', secondary: '#ffd966', accent: '#8c6548' },
  },
  {
    id: 'snowman',
    name: 'Snowman Altar',
    tagline: 'Cheerful mini snowman wearing Gary’s spare beanie.',
    price: 75,
    requiredClearLevelId: 'mt-wipeout',
    swatch: { primary: '#eef6ff', secondary: '#e0473c', accent: '#ff9645' },
  },
  {
    id: 'watercooler',
    name: 'HR Water Cooler',
    tagline: 'Official Heaven HR hydration station with tiny paper cups.',
    price: 95,
    swatch: { primary: '#69c9ff', secondary: '#f2f5f8', accent: '#3d6b99' },
  },
  {
    id: 'neonhalo',
    name: 'Neon Halo Sign',
    tagline: 'Glowing retro roadside halo beacon.',
    price: 120,
    requiredClearLevelId: 'mt-mirage',
    swatch: { primary: '#ff4fd8', secondary: '#3cf2ff', accent: '#ffe14d' },
  },
  {
    id: 'tikiAltar',
    name: 'Tiki Torch Shrine',
    tagline: 'Carved basalt tiki totem crowned with a crackling jungle fire bowl.',
    price: 90,
    requiredClearLevelId: 'mt-sizzle',
    swatch: { primary: '#4e434a', secondary: '#ff8229', accent: '#2ea85e' },
  },
  {
    id: 'magmaLamp',
    name: 'Retro Lava Lamp',
    tagline: 'Groovy 1970s molten wax monument. OSHA has questions.',
    price: 125,
    requiredClearLevelId: 'mt-sizzle',
    swatch: { primary: '#ff6224', secondary: '#ffd24a', accent: '#c8d2de' },
  },
  {
    id: 'goldengary',
    name: 'Golden Gary Statue',
    tagline: 'Solid 24-karat Gary pointing heroically at the sun.',
    price: null,
    citationId: 'gold-standard',
    swatch: { primary: '#ffd24a', secondary: '#fff2a0', accent: '#c98818' },
  },
  {
    id: 'oasis',
    name: 'Desert Oasis',
    tagline: 'Inflatable palm and a suspiciously shimmering mirage puddle.',
    price: 90,
    requiredClearLevelId: 'mt-mirage',
    swatch: { primary: '#d9b37a', secondary: '#45d6cc', accent: '#2f9e72' },
  },
  {
    id: 'approvedStamp',
    name: 'Approved Stamp',
    tagline: 'A towering rubber stamp enshrining Form 27B in gold.',
    price: 115,
    requiredClearLevelId: 'mt-audacity',
    swatch: { primary: '#e6dfd1', secondary: '#ffd24a', accent: '#d9382e' },
  },
];

const DEATH_KINDS: readonly DeathKind[] = [
  'drowned',
  'mauled',
  'spiked',
  'flattened',
  'snowballed',
  'smitten',
  'splat',
  'flung',
  'zapped',
  'stung',
  'toasted',
  'chomped',
  'quicksunk',
  'scorched',
  'gonged',
  'stamped',
  'flared',
  'returned',
];

export const CITATIONS: readonly CitationDef[] = [
  // Expedition (8)
  { id: 'foothills-graduate', title: 'Foothills Graduate', pillar: 'expedition', description: 'Summit Sunny Foothills in any non-tainted mode.', rewardStars: 45, targetCount: 1, levelId: 'tutorial' },
  { id: 'blunder-survivor', title: 'Blunder Survivor', pillar: 'expedition', description: 'Summit Mt. Blunder in any non-tainted mode.', rewardStars: 55, targetCount: 1, levelId: 'mt-blunder' },
  { id: 'wipeout-legend', title: 'Wipeout Legend', pillar: 'expedition', description: 'Summit Mt. Wipeout in any non-tainted mode.', rewardStars: 65, targetCount: 1, levelId: 'mt-wipeout' },
  { id: 'sizzle-survivor', title: 'Sizzle Survivor', pillar: 'expedition', description: 'Summit Mt. Sizzle in any non-tainted mode.', rewardStars: 75, targetCount: 1, levelId: 'mt-sizzle' },
  { id: 'mirage-survivor', title: 'Mirage Survivor', pillar: 'expedition', description: 'Summit Mt. Mirage in any non-tainted mode.', rewardStars: 85, targetCount: 1, levelId: 'mt-mirage', trophyReward: { kind: 'chrono', id: 'hourglass' } },
  { id: 'audacity-survivor', title: 'Executive Ascension', pillar: 'expedition', description: 'Summit Mt. Audacity in any non-tainted mode.', rewardStars: 100, targetCount: 1, levelId: 'mt-audacity', trophyReward: { kind: 'chrono', id: 'heaven-hr' } },
  { id: 'osha-compliant', title: 'OSHA Compliant', pillar: 'expedition', description: 'Summit any mountain with zero deaths.', rewardStars: 75, targetCount: 1 },
  { id: 'waiver-signed', title: 'Waiver Signed', pillar: 'expedition', description: 'Complete 3 climbs with a Challenge Waiver or Official Sprint active.', rewardStars: 75, targetCount: 3 },
  // Combo & Skill Mastery (12)
  { id: 'field-scientist', title: 'Field Scientist', pillar: 'combo', description: 'Trigger 4 distinct power or hazard synergies.', rewardStars: 50, targetCount: 4 },
  { id: 'mad-scientist', title: 'Mad Scientist', pillar: 'combo', description: `Trigger all ${ALL_SYNERGY_KINDS.length} distinct power and hazard synergies.`, rewardStars: 110, targetCount: ALL_SYNERGY_KINDS.length },
  { id: 'in-the-zone', title: 'In The Zone', pillar: 'combo', description: 'Reach Divine Flow (Devotion Tier ×3) 5 times across your career.', rewardStars: 70, targetCount: 5 },
  { id: 'air-mail', title: 'Air Mail', pillar: 'combo', description: 'Summit 2 different mountains with Gust + Nimbus + Boulder, without Earth.', rewardStars: 85, targetCount: 2 },
  { id: 'close-call', title: 'Close Call', pillar: 'combo', description: 'Pull off 15 Clutch Saves across your career.', rewardStars: 75, targetCount: 15 },
  { id: 'smooth-operator', title: 'Smooth Operator', pillar: 'combo', description: 'Land 15 Feather Landings across your career.', rewardStars: 70, targetCount: 15 },
  { id: 'alley-oop-ace', title: 'Alley-Oop Ace', pillar: 'combo', description: 'Chain 20 Nimbus Alley-Oops across your career.', rewardStars: 75, targetCount: 20 },
  { id: 'shrine-architect', title: 'Shrine Architect', pillar: 'combo', description: 'Build 60 Shrines across your career.', rewardStars: 80, targetCount: 60 },
  { id: 'combo-artist', title: 'Combo Artist', pillar: 'combo', description: 'Trigger 30 total synergies across your career.', rewardStars: 75, targetCount: 30 },
  { id: 'slingshot-ace', title: 'Airborne HR Policy', pillar: 'combo', description: 'Land 10 Slingshot or Trapeze synergies with Halo Tether.', rewardStars: 70, targetCount: 10 },
  { id: 'thermal-specialist', title: 'Thermal Hazard Specialist', pillar: 'combo', description: 'Trigger 6 Meteor Catch or Jawbreaker synergies on volcanic climbs.', rewardStars: 75, targetCount: 6 },
  { id: 'executive-clearance', title: 'Executive Clearance', pillar: 'combo', description: 'Trigger all 4 celestial synergies (Paper Jam, Express Mail, Halo Hop, Sunscreen).', rewardStars: 95, targetCount: 4 },
  // Comedy & Chaos (3)
  { id: 'hr-incident-report', title: 'HR Incident Report', pillar: 'comedy', description: 'Witness 7 unique kinds of Gary deaths.', rewardStars: 60, targetCount: 7 },
  { id: 'full-medical-chart', title: 'Full Medical Chart', pillar: 'comedy', description: `Witness all ${DEATH_KINDS.length} unique kinds of Gary deaths.`, rewardStars: 105, targetCount: DEATH_KINDS.length },
  { id: 'frequent-flyer', title: 'Frequent Flyer', pillar: 'comedy', description: 'Witness 50 total Gary deaths across your career.', rewardStars: 65, targetCount: 50 },
  // Sunset Sprint Prestige (4)
  { id: 'bronze-sprinter', title: 'Bronze Sprinter', pillar: 'sprint', description: 'Earn Official Sprint medals (Bronze or better) on every mountain.', rewardStars: 80, targetCount: LEVELS.length },
  {
    id: 'gold-standard',
    title: 'Gold Standard',
    pillar: 'sprint',
    description: 'Earn Gold or Deity on every mountain in Official Sprint.',
    rewardStars: 125,
    targetCount: LEVELS.length,
    trophyReward: { kind: 'shrine', id: 'goldengary' },
  },
  {
    id: 'silver-ascension',
    title: 'Silver Ascension',
    pillar: 'sprint',
    description: 'Earn a Deity medal on any 1 mountain in Official Sprint.',
    rewardStars: 105,
    targetCount: 1,
    trophyReward: { kind: 'skin', id: 'silver' },
  },
  {
    id: 'sunset-legend',
    title: 'Sunset Legend',
    pillar: 'sprint',
    description: 'Earn a Deity medal on every mountain in Official Sprint.',
    rewardStars: 220,
    targetCount: LEVELS.length,
    trophyReward: { kind: 'skin', id: 'deity' },
  },
];

export type SprintRecordsSnapshot = Record<string, { medal: SprintMedalTier | null }>;

export interface CareerState {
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

const MEDAL_ORDER: readonly SprintMedalTier[] = ['bronze', 'silver', 'gold', 'deity'];
const MEDAL_STARS: Record<SprintMedalTier, number> = {
  bronze: 15,
  silver: 25,
  gold: 40,
  deity: 65,
};
const MEDAL_LABELS: Record<SprintMedalTier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  deity: 'Deity',
};

const SUMMIT_BASE_STARS: Record<string, number> = {
  tutorial: 25,
  'mt-blunder': 40,
  'mt-wipeout': 50,
  'mt-sizzle': 60,
  'mt-mirage': 70,
  'mt-audacity': 85,
};
const FALLBACK_SUMMIT_STARS = 35;
const FIRST_CLEAR_BONUS = 25;
const DEATHLESS_BONUS = 20;
const REPEAT_SPRINT_BONUS = 10;
const SHRINE_STARS_EACH = 3;
const SHRINE_STARS_CAP = 15;
const FLAIR_STARS_EACH = 4;
const FLAIR_STARS_CAP = 24;
const DIVINE_FLOW_CLIMB_BONUS = 10;

// In v1, these 10 Citations directly unlocked skins; keep those skins owned on v1 → v2 migration.
const LEGACY_V1_CITATION_SKIN: Partial<Record<CitationId, GarySkinId>> = {
  'foothills-graduate': 'tourist',
  'blunder-survivor': 'beekeeper',
  'wipeout-legend': 'skipro',
  'hr-incident-report': 'crashtest',
  'field-scientist': 'tinfoil',
  'osha-compliant': 'safety',
  'in-the-zone': 'wizard',
  'air-mail': 'cloudhopper',
  'waiver-signed': 'stunt',
  'sunset-legend': 'deity',
};

const CITATION_BY_ID = new Map(CITATIONS.map((citation) => [citation.id, citation]));
const SKIN_BY_ID = new Map(GARY_SKINS.map((skin) => [skin.id, skin]));
const POWER_FX_BY_ID = new Map(DIVINE_FX_THEMES.map((fx) => [fx.id, fx]));
const EARTH_SKIN_BY_ID = new Map(EARTH_SKINS.map((skin) => [skin.id, skin]));
const BOULDER_SKIN_BY_ID = new Map(BOULDER_SKINS.map((skin) => [skin.id, skin]));
const NIMBUS_SKIN_BY_ID = new Map(NIMBUS_SKINS.map((skin) => [skin.id, skin]));
const TETHER_SKIN_BY_ID = new Map(TETHER_SKINS.map((skin) => [skin.id, skin]));
const CHRONO_SKIN_BY_ID = new Map(CHRONO_SKINS.map((skin) => [skin.id, skin]));
const SHRINE_BY_ID = new Map(SHRINE_MONUMENTS.map((shrine) => [shrine.id, shrine]));
const MOUNTAIN_CITATIONS = CITATIONS.filter(
  (citation): citation is CitationDef & { readonly levelId: string } => Boolean(citation.levelId),
);

const ALL_SKIN_IDS = GARY_SKINS.map((skin) => skin.id);
const ALL_POWER_FX_IDS = DIVINE_FX_THEMES.map((fx) => fx.id);
const ALL_EARTH_SKIN_IDS = EARTH_SKINS.map((skin) => skin.id);
const ALL_BOULDER_SKIN_IDS = BOULDER_SKINS.map((skin) => skin.id);
const ALL_NIMBUS_SKIN_IDS = NIMBUS_SKINS.map((skin) => skin.id);
const ALL_TETHER_SKIN_IDS = TETHER_SKINS.map((skin) => skin.id);
const ALL_CHRONO_SKIN_IDS = CHRONO_SKINS.map((skin) => skin.id);
const ALL_SHRINE_IDS = SHRINE_MONUMENTS.map((shrine) => shrine.id);
const ALL_CITATION_IDS = CITATIONS.map((citation) => citation.id);

/** Declaratively find the progression Citation tied to a mountain id, if any. */
export function citationForLevel(levelId: string): CitationDef | undefined {
  return MOUNTAIN_CITATIONS.find((citation) => citation.levelId === levelId);
}

export function skinDefById(id: GarySkinId): GarySkinDef | undefined {
  return SKIN_BY_ID.get(id);
}

export function powerFxById(id: PowerFxId): PowerFxDef | undefined {
  return POWER_FX_BY_ID.get(id);
}

export function earthSkinById(id: EarthSkinId): EarthSkinDef | undefined {
  return EARTH_SKIN_BY_ID.get(id);
}

export function boulderSkinById(id: BoulderSkinId): BoulderSkinDef | undefined {
  return BOULDER_SKIN_BY_ID.get(id);
}

export function nimbusSkinById(id: NimbusSkinId): NimbusSkinDef | undefined {
  return NIMBUS_SKIN_BY_ID.get(id);
}

export function tetherSkinById(id: TetherSkinId): TetherSkinDef | undefined {
  return TETHER_SKIN_BY_ID.get(id);
}

export function chronoSkinById(id: ChronoSkinId): ChronoSkinDef | undefined {
  return CHRONO_SKIN_BY_ID.get(id);
}

export function shrineDefById(id: ShrineMonumentId): ShrineMonumentDef | undefined {
  return SHRINE_BY_ID.get(id);
}

export function citationDefById(id: CitationId): CitationDef | undefined {
  return CITATION_BY_ID.get(id);
}

/** Human-readable name of the Trophy skin or shrine granted by a Citation, or null if star-only. */
export function citationTrophyLabel(citation: CitationDef): string | null {
  const trophy = citation.trophyReward;
  if (!trophy) return null;
  if (trophy.kind === 'chrono') return (CHRONO_SKIN_BY_ID.get(trophy.id)?.name ?? trophy.id) + ' · Chrono';
  if (trophy.kind === 'skin') return SKIN_BY_ID.get(trophy.id)?.name ?? trophy.id;
  return SHRINE_BY_ID.get(trophy.id)?.name ?? trophy.id;
}

export function emptyCareerState(): CareerState {
  return {
    version: 2,
    goldStars: 0,
    lifetimeStarsEarned: 0,
    incidents: [],
    ownedSkins: ['classic'],
    ownedPowerFx: ['classic'],
    ownedEarthSkins: ['classic'],
    ownedBoulderSkins: ['classic'],
    ownedNimbusSkins: ['classic'],
    ownedTetherSkins: ['classic'],
    ownedChronoSkins: ['classic'],
    ownedShrines: ['classic'],
    equippedSkin: 'classic',
    equippedPowerFx: 'classic',
    equippedEarthSkin: 'classic',
    equippedBoulderSkin: 'classic',
    equippedNimbusSkin: 'classic',
    equippedTetherSkin: 'classic',
    equippedChronoSkin: 'classic',
    equippedShrine: 'classic',
    shuffleUnlocked: false,
    unlockedCitations: [],
    unseenSkins: [],
    unseenChronoSkins: [],
    unseenShrines: [],
    unseenCitations: [],
    unseenLevels: [],
    unseenPowers: [],
    deathKindsSeen: [],
    synergiesSeen: [],
    mountainsCleared: [],
    campaignClears: [],
    claimedRanks: [],
    seenPowerHints: [],
    progressionUnlockedAll: false,
    progressionMigrated: true,
    mirageRankMigrated: true,
    audacityRankMigrated: true,
    chronoTrophyMigrated: true,
    storyMigrated: true,
    story: emptyStoryState(),
    firstClearsPaid: [],
    claimedMedalTiers: {},
    v2Migrated: true,
    totalDeaths: 0,
    friendlyFire: 0,
    deathsByKind: {},
    deathsByLevel: {},
    lastShift: null,
    totalShrines: 0,
    totalSynergies: 0,
    tetherSynergies: 0,
    volcanicSynergies: 0,
    totalClutchSaves: 0,
    totalFeatherLandings: 0,
    totalAlleyOops: 0,
    totalDivineFlowRuns: 0,
    waiverClears: 0,
    airMailLevels: [],
  };
}

export function skinUnlockSource(skin: GarySkinDef): UnlockSource {
  if (skin.unlockSource) return skin.unlockSource;
  if (skin.id === 'classic' || (skin.price === 0 && skin.citationId === null)) return 'default';
  if (skin.citationId !== null) return 'citation';
  if (typeof skin.price === 'number' && skin.price > 0) return 'stars';
  return 'default';
}

export function isSkinUnlocked(state: CareerState, skinId: GarySkinId): boolean {
  const skin = SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  if (skinUnlockSource(skin) === 'default') return true;
  if (state.ownedSkins.includes(skinId)) return true;
  return Boolean(skin.citationId && state.unlockedCitations.includes(skin.citationId));
}

export function isPowerFxUnlocked(state: CareerState, fxId: PowerFxId): boolean {
  const fx = POWER_FX_BY_ID.get(fxId);
  if (!fx) return false;
  return fx.price === 0 || state.ownedPowerFx.includes(fxId);
}

export function isEarthSkinUnlocked(state: CareerState, skinId: EarthSkinId): boolean {
  const skin = EARTH_SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  return skin.price === 0 || state.ownedEarthSkins.includes(skinId);
}

export function isBoulderSkinUnlocked(state: CareerState, skinId: BoulderSkinId): boolean {
  const skin = BOULDER_SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  return skin.price === 0 || state.ownedBoulderSkins.includes(skinId);
}

export function isNimbusSkinUnlocked(state: CareerState, skinId: NimbusSkinId): boolean {
  const skin = NIMBUS_SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  return skin.price === 0 || state.ownedNimbusSkins.includes(skinId);
}

export function isTetherSkinUnlocked(state: CareerState, skinId: TetherSkinId): boolean {
  const skin = TETHER_SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  return skin.price === 0 || state.ownedTetherSkins.includes(skinId);
}

export function isChronoSkinUnlocked(state: CareerState, skinId: ChronoSkinId): boolean {
  const skin = CHRONO_SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  if (skin.price === 0) return true;
  if (state.ownedChronoSkins.includes(skinId)) return true;
  return Boolean(skin.citationId && state.unlockedCitations.includes(skin.citationId));
}

export function isShrineUnlocked(state: CareerState, shrineId: ShrineMonumentId): boolean {
  const shrine = SHRINE_BY_ID.get(shrineId);
  if (!shrine) return false;
  if (shrine.price === 0) return true;
  if (state.ownedShrines.includes(shrineId)) return true;
  return Boolean(shrine.citationId && state.unlockedCitations.includes(shrine.citationId));
}

export function unlockedSkinIds(state: CareerState): GarySkinId[] {
  return GARY_SKINS.filter((skin) => isSkinUnlocked(state, skin.id)).map((skin) => skin.id);
}

/** Picks a random unlocked outfit for a climb; skips `avoid` so consecutive climbs feel fresh. */
export function pickShuffleSkin(
  state: CareerState,
  random: () => number,
  avoid?: GarySkinId,
): GarySkinId {
  if (!state.shuffleUnlocked) return state.equippedSkin;
  const unlocked = unlockedSkinIds(state);
  if (unlocked.length < 2) return state.equippedSkin;
  const pool = avoid ? unlocked.filter((id) => id !== avoid) : unlocked;
  const choices = pool.length > 0 ? pool : unlocked;
  const roll = Math.max(0, Math.min(0.999999, random()));
  return choices[Math.floor(roll * choices.length)] ?? state.equippedSkin;
}

/** True when a star-priced cosmetic's campaign progression gate has been met. */
export function isCosmeticProgressionMet(
  state: Readonly<CareerState>,
  requiredClearLevelId?: string,
): boolean {
  if (!requiredClearLevelId) return true;
  if (state.progressionUnlockedAll) return true;
  return state.campaignClears.includes(requiredClearLevelId);
}

/** Plain-English unlock requirement for a mountain-gated cosmetic (e.g. "Clear Case #004 (Mt. Sizzle)"). */
export function cosmeticUnlockRequirement(requiredClearLevelId?: string): string | null {
  if (!requiredClearLevelId) return null;
  const name = getLevel(requiredClearLevelId)?.name ?? requiredClearLevelId;
  const code = caseNumberForLevel(requiredClearLevelId);
  return code ? `Clear ${code} (${name})` : `Clear ${name}`;
}

/** Compact mountain name for card plates and disabled purchase CTAs (e.g. "Mt. Sizzle", "Foothills"). */
export function cosmeticLockShortName(requiredClearLevelId?: string): string | null {
  if (!requiredClearLevelId) return null;
  const name = getLevel(requiredClearLevelId)?.name ?? requiredClearLevelId;
  return name.replace(/^Sunny\s+/i, '');
}

export function buySkin(state: CareerState, skinId: GarySkinId): PurchaseResult {
  const skin = SKIN_BY_ID.get(skinId);
  if (!skin || skin.price === null || skin.price <= 0) return { state, purchased: false };
  if (isSkinUnlocked(state, skinId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < skin.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - skin.price,
      ownedSkins: unique([...state.ownedSkins, skinId]),
      equippedSkin: skinId,
      unseenSkins: state.unseenSkins.filter((id) => id !== skinId),
    },
    purchased: true,
  };
}

export function buyPowerFx(state: CareerState, fxId: PowerFxId): PurchaseResult {
  const fx = POWER_FX_BY_ID.get(fxId);
  if (!fx || fx.price <= 0) return { state, purchased: false };
  if (isPowerFxUnlocked(state, fxId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, fx.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < fx.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - fx.price,
      ownedPowerFx: unique([...state.ownedPowerFx, fxId]),
      equippedPowerFx: fxId,
    },
    purchased: true,
  };
}

export function buyEarthSkin(state: CareerState, skinId: EarthSkinId): PurchaseResult {
  const skin = EARTH_SKIN_BY_ID.get(skinId);
  if (!skin || skin.price <= 0) return { state, purchased: false };
  if (isEarthSkinUnlocked(state, skinId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < skin.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - skin.price,
      ownedEarthSkins: unique([...state.ownedEarthSkins, skinId]),
      equippedEarthSkin: skinId,
    },
    purchased: true,
  };
}

export function buyBoulderSkin(state: CareerState, skinId: BoulderSkinId): PurchaseResult {
  const skin = BOULDER_SKIN_BY_ID.get(skinId);
  if (!skin || skin.price <= 0) return { state, purchased: false };
  if (isBoulderSkinUnlocked(state, skinId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < skin.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - skin.price,
      ownedBoulderSkins: unique([...state.ownedBoulderSkins, skinId]),
      equippedBoulderSkin: skinId,
    },
    purchased: true,
  };
}

export function buyNimbusSkin(state: CareerState, skinId: NimbusSkinId): PurchaseResult {
  const skin = NIMBUS_SKIN_BY_ID.get(skinId);
  if (!skin || skin.price <= 0) return { state, purchased: false };
  if (isNimbusSkinUnlocked(state, skinId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < skin.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - skin.price,
      ownedNimbusSkins: unique([...state.ownedNimbusSkins, skinId]),
      equippedNimbusSkin: skinId,
    },
    purchased: true,
  };
}

export function buyTetherSkin(state: CareerState, skinId: TetherSkinId): PurchaseResult {
  const skin = TETHER_SKIN_BY_ID.get(skinId);
  if (!skin || skin.price <= 0) return { state, purchased: false };
  if (isTetherSkinUnlocked(state, skinId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < skin.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - skin.price,
      ownedTetherSkins: unique([...state.ownedTetherSkins, skinId]),
      equippedTetherSkin: skinId,
    },
    purchased: true,
  };
}

export function buyChronoSkin(state: CareerState, skinId: ChronoSkinId): PurchaseResult {
  const skin = CHRONO_SKIN_BY_ID.get(skinId);
  if (!skin || skin.price === null || skin.price <= 0) return { state, purchased: false };
  if (isChronoSkinUnlocked(state, skinId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < skin.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - skin.price,
      ownedChronoSkins: unique([...state.ownedChronoSkins, skinId]),
      equippedChronoSkin: skinId,
      unseenChronoSkins: state.unseenChronoSkins.filter((id) => id !== skinId),
    },
    purchased: true,
  };
}

export function buyShrine(state: CareerState, shrineId: ShrineMonumentId): PurchaseResult {
  const shrine = SHRINE_BY_ID.get(shrineId);
  if (!shrine || shrine.price === null || shrine.price <= 0) return { state, purchased: false };
  if (isShrineUnlocked(state, shrineId)) return { state, purchased: false };
  if (!isCosmeticProgressionMet(state, shrine.requiredClearLevelId)) return { state, purchased: false };
  if (state.goldStars < shrine.price) return { state, purchased: false };
  return {
    state: {
      ...state,
      goldStars: state.goldStars - shrine.price,
      ownedShrines: unique([...state.ownedShrines, shrineId]),
      equippedShrine: shrineId,
      unseenShrines: state.unseenShrines.filter((id) => id !== shrineId),
    },
    purchased: true,
  };
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function medalRank(medal: SprintMedalTier | null | undefined): number {
  if (!medal) return -1;
  return MEDAL_ORDER.indexOf(medal);
}

function medalAtLeast(medal: SprintMedalTier | null | undefined, min: SprintMedalTier): boolean {
  return medalRank(medal) >= medalRank(min);
}

function cloneClaimedMedals(medals: Record<string, SprintMedalTier[]>): Record<string, SprintMedalTier[]> {
  const copy: Record<string, SprintMedalTier[]> = {};
  for (const [levelId, tiers] of Object.entries(medals)) {
    copy[levelId] = [...tiers];
  }
  return copy;
}

function effectivePreClimbRank(
  state: Readonly<CareerState>,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): HrRankDef {
  const computed = computeCareerRank(state, sprintRecords, allLevelIds);
  if (state.progressionUnlockedAll) return computed;
  // When a career has progressed through R4 via applyClimbWin, cap pre-climb pay-grade at the highest
  // already-claimed rank so a newly crossed R5–R8 promotion doesn't apply retroactively to the climb that earned it.
  if (computed.rank >= 5 && state.claimedRanks.includes(4)) {
    let held = 4;
    for (let r = 5; r <= computed.rank; r++) {
      if (state.claimedRanks.includes(r)) held = r;
      else break;
    }
    return HR_RANKS[held];
  }
  return computed;
}

function collectSequentialPromotions(
  state: CareerState,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
  markUnseen = false,
): { state: CareerState; promotions: PromotionEvent[] } {
  const reached = computeCareerRank(state, sprintRecords, allLevelIds);
  const promotions: PromotionEvent[] = [];
  let addedStars = 0;
  const nextClaimedRanks = [...state.claimedRanks];
  const nextUnseenLevels = [...state.unseenLevels];
  const nextUnseenPowers = [...state.unseenPowers];

  for (let r = 1; r <= reached.rank; r++) {
    if (nextClaimedRanks.includes(r)) continue;
    const rankDef = HR_RANKS[r];
    if (!rankDef) continue;
    nextClaimedRanks.push(r);
    addedStars += rankDef.promoBonusStars;
    if (markUnseen && rankDef.unlocksLevelId && !nextUnseenLevels.includes(rankDef.unlocksLevelId)) {
      nextUnseenLevels.push(rankDef.unlocksLevelId);
    }
    if (markUnseen && rankDef.unlocksPower && !nextUnseenPowers.includes(rankDef.unlocksPower)) {
      nextUnseenPowers.push(rankDef.unlocksPower);
    }
    promotions.push({
      rank: rankDef,
      bonusStars: rankDef.promoBonusStars,
      unlockedLevelId: rankDef.unlocksLevelId,
      unlockedPower: rankDef.unlocksPower,
      unlockedSprintLevelId: rankDef.unlocksSprintLevelId,
    });
  }

  if (!promotions.length) return { state, promotions };
  nextClaimedRanks.sort((a, b) => a - b);
  return {
    state: {
      ...state,
      claimedRanks: nextClaimedRanks,
      unseenLevels: nextUnseenLevels,
      unseenPowers: nextUnseenPowers,
      goldStars: state.goldStars + addedStars,
      lifetimeStarsEarned: state.lifetimeStarsEarned + addedStars,
    },
    promotions,
  };
}

/** Pure itemized Gold Star payout calculation for a completed non-tainted climb. */
export function computeClimbStarPayout(
  state: Readonly<CareerState>,
  snapshot: ClimbWinSnapshot,
): ClimbStarPayout {
  const items: PayoutLineItem[] = [];
  const nextFirstClearsPaid = [...state.firstClearsPaid];
  const nextClaimedMedals = cloneClaimedMedals(state.claimedMedalTiers);
  const isCasual = (snapshot.mode ?? (snapshot.officialSprint ? 'sprint' : 'casual')) === 'casual';
  let scalableSubtotal = 0;

  const addScalable = (label: string, stars: number) => {
    if (stars <= 0) return;
    items.push({ label, stars });
    scalableSubtotal += stars;
  };

  const baseStars = SUMMIT_BASE_STARS[snapshot.levelId] ?? FALLBACK_SUMMIT_STARS;
  addScalable('Summit', baseStars);

  if (!nextFirstClearsPaid.includes(snapshot.levelId)) {
    items.push({ label: 'First Clear', stars: FIRST_CLEAR_BONUS });
    nextFirstClearsPaid.push(snapshot.levelId);
  }

  if (snapshot.deaths === 0) {
    addScalable('Deathless', DEATHLESS_BONUS);
  }

  if (snapshot.officialSprint) {
    const achievedMedal = snapshot.sprintMedal !== undefined
      ? snapshot.sprintMedal
      : (snapshot.sprintRecords[snapshot.levelId]?.medal ?? null);
    const rank = medalRank(achievedMedal);
    const claimed = nextClaimedMedals[snapshot.levelId] ?? [];
    let claimedAnyNew = false;
    if (rank >= 0) {
      for (let i = 0; i <= rank; i++) {
        const tier = MEDAL_ORDER[i];
        if (!claimed.includes(tier)) {
          claimed.push(tier);
          items.push({ label: `${MEDAL_LABELS[tier]} Medal`, stars: MEDAL_STARS[tier] });
          claimedAnyNew = true;
        }
      }
      nextClaimedMedals[snapshot.levelId] = claimed;
    }
    if (!claimedAnyNew) {
      addScalable('Sprint Finish', REPEAT_SPRINT_BONUS);
    }
  } else if (isCasual) {
    const shiftStars = Math.max(0, Math.floor(snapshot.shiftReviewStars ?? 0));
    if (shiftStars > 0) {
      addScalable('Shift Review', shiftStars);
    }
  }

  const shrinesStars = Math.min(
    SHRINE_STARS_CAP,
    Math.max(0, Math.floor(snapshot.shrinesBuilt ?? 0)) * SHRINE_STARS_EACH,
  );
  if (shrinesStars > 0) {
    addScalable('Shrines', shrinesStars);
  }

  const flairActions =
    Math.max(0, Math.floor(snapshot.synergiesCount ?? 0)) +
    Math.max(0, Math.floor(snapshot.clutchSavesCount ?? 0));
  const flairStars = Math.min(FLAIR_STARS_CAP, flairActions * FLAIR_STARS_EACH);
  if (flairStars > 0) {
    addScalable('Flair', flairStars);
  }

  if (snapshot.bestDevotionStreak >= SKILL.devotionTier3) {
    addScalable('Divine Flow', DIVINE_FLOW_CLIMB_BONUS);
  }

  if (isCasual && !snapshot.officialSprint) {
    const waiverCount = countActiveModifiers(snapshot.modifiers);
    if (waiverCount > 0) {
      const multiplier = waiverStarMultiplier(snapshot.modifiers);
      const waiverBonus = Math.round(scalableSubtotal * (multiplier - 1));
      if (waiverBonus > 0) {
        items.push({ label: `Waiver Multiplier ×${multiplier.toFixed(2)}`, stars: waiverBonus });
        scalableSubtotal += waiverBonus;
      }
    }
  }

  const preRank = effectivePreClimbRank(state, snapshot.sprintRecords, snapshot.allLevelIds);
  const payGradeMultiplier = preRank.payGradeMultiplier;
  if (payGradeMultiplier > 1) {
    const payGradeBonus = Math.round(scalableSubtotal * (payGradeMultiplier - 1));
    if (payGradeBonus > 0) {
      items.push({ label: `Pay Grade ×${payGradeMultiplier.toFixed(2)}`, stars: payGradeBonus });
    }
  }

  const total = items.reduce((sum, item) => sum + item.stars, 0);
  return { total, items, nextFirstClearsPaid, nextClaimedMedals };
}

function unlock(state: CareerState, ids: readonly CitationId[]): CareerUpdate {
  const newlyUnlocked = ids.filter((id, index) =>
    ids.indexOf(id) === index && !state.unlockedCitations.includes(id));
  if (!newlyUnlocked.length) return { state, newlyUnlocked: [] };

  let addedStars = 0;
  const newSkins: GarySkinId[] = [];
  const newChronoSkins: ChronoSkinId[] = [];
  const newShrines: ShrineMonumentId[] = [];
  for (const id of newlyUnlocked) {
    const citation = CITATION_BY_ID.get(id);
    if (!citation) continue;
    addedStars += citation.rewardStars;
    if (citation.trophyReward?.kind === 'skin') {
      newSkins.push(citation.trophyReward.id);
    } else if (citation.trophyReward?.kind === 'chrono') {
      newChronoSkins.push(citation.trophyReward.id);
    } else if (citation.trophyReward?.kind === 'shrine') {
      newShrines.push(citation.trophyReward.id);
    }
  }

  return {
    state: {
      ...state,
      goldStars: state.goldStars + addedStars,
      lifetimeStarsEarned: state.lifetimeStarsEarned + addedStars,
      unlockedCitations: [...state.unlockedCitations, ...newlyUnlocked],
      unseenCitations: unique([...state.unseenCitations, ...newlyUnlocked]),
      ownedSkins: newSkins.length ? unique([...state.ownedSkins, ...newSkins]) : state.ownedSkins,
      unseenSkins: newSkins.length ? unique([...state.unseenSkins, ...newSkins]) : state.unseenSkins,
      ownedChronoSkins: newChronoSkins.length ? unique([...state.ownedChronoSkins, ...newChronoSkins]) : state.ownedChronoSkins,
      unseenChronoSkins: newChronoSkins.length ? unique([...state.unseenChronoSkins, ...newChronoSkins]) : state.unseenChronoSkins,
      ownedShrines: newShrines.length ? unique([...state.ownedShrines, ...newShrines]) : state.ownedShrines,
      unseenShrines: newShrines.length ? unique([...state.unseenShrines, ...newShrines]) : state.unseenShrines,
    },
    newlyUnlocked,
  };
}

function sprintCitationCandidates(
  records: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): CitationId[] {
  const candidates: CitationId[] = [];
  if (allLevelIds.length > 0 && allLevelIds.every((id) => medalAtLeast(records[id]?.medal, 'bronze'))) {
    candidates.push('bronze-sprinter');
  }
  if (allLevelIds.length > 0 && allLevelIds.every((id) => medalAtLeast(records[id]?.medal, 'gold'))) {
    candidates.push('gold-standard');
  }
  if (Object.values(records).some((record) => record.medal === 'deity')) {
    candidates.push('silver-ascension');
  }
  if (allLevelIds.length > 0 && allLevelIds.every((id) => records[id]?.medal === 'deity')) {
    candidates.push('sunset-legend');
  }
  return candidates;
}

export function citationProgress(
  state: CareerState,
  id: CitationId,
  sprintRecords: SprintRecordsSnapshot = {},
  allLevelIds: readonly string[] = LEVELS.map((level) => level.id),
): CitationProgress {
  const definition = CITATION_BY_ID.get(id)!;
  const unlocked = state.unlockedCitations.includes(id);
  let target = definition.targetCount;
  let current = 0;
  let label = '0 / 1';

  if (definition.levelId) {
    target = 1;
    current = unlocked || state.mountainsCleared.includes(definition.levelId) ? 1 : 0;
    label = `${current} / 1`;
  } else {
    switch (id) {
      case 'osha-compliant':
        target = 1;
        current = unlocked ? 1 : 0;
        label = `${current} / 1`;
        break;
      case 'waiver-signed':
        current = unlocked ? target : Math.min(target, state.waiverClears);
        label = `${current} / ${target} climbs`;
        break;
      case 'field-scientist':
      case 'mad-scientist':
        current = unlocked ? target : Math.min(target, state.synergiesSeen.length);
        label = `${current} / ${target} tricks`;
        break;
      case 'in-the-zone':
        current = unlocked ? target : Math.min(target, state.totalDivineFlowRuns);
        label = `${current} / ${target} flows`;
        break;
      case 'air-mail':
        current = unlocked ? target : Math.min(target, state.airMailLevels.length);
        label = `${current} / ${target} peaks`;
        break;
      case 'close-call':
        current = unlocked ? target : Math.min(target, state.totalClutchSaves);
        label = `${current} / ${target} saves`;
        break;
      case 'smooth-operator':
        current = unlocked ? target : Math.min(target, state.totalFeatherLandings);
        label = `${current} / ${target} landings`;
        break;
      case 'alley-oop-ace':
        current = unlocked ? target : Math.min(target, state.totalAlleyOops);
        label = `${current} / ${target} alley-oops`;
        break;
      case 'shrine-architect':
        current = unlocked ? target : Math.min(target, state.totalShrines);
        label = `${current} / ${target} shrines`;
        break;
      case 'combo-artist':
        current = unlocked ? target : Math.min(target, state.totalSynergies);
        label = `${current} / ${target} combos`;
        break;
      case 'slingshot-ace':
        current = unlocked ? target : Math.min(target, state.tetherSynergies);
        label = `${current} / ${target} slingshots`;
        break;
      case 'thermal-specialist':
        current = unlocked ? target : Math.min(target, state.volcanicSynergies);
        label = `${current} / ${target} thermal combos`;
        break;
      case 'executive-clearance': {
        const celestial: readonly SynergyKind[] = ['paperJam', 'expressMail', 'haloHop', 'sunscreen'];
        const count = celestial.filter((k) => state.synergiesSeen.includes(k)).length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} celestial`;
        break;
      }
      case 'hr-incident-report':
      case 'full-medical-chart':
        current = unlocked ? target : Math.min(target, state.deathKindsSeen.length);
        label = `${current} / ${target} deaths`;
        break;
      case 'frequent-flyer':
        current = unlocked ? target : Math.min(target, state.totalDeaths);
        label = `${current} / ${target} deaths`;
        break;
      case 'bronze-sprinter': {
        target = Math.max(1, allLevelIds.length);
        const count = allLevelIds.filter((lvl) => medalAtLeast(sprintRecords[lvl]?.medal, 'bronze')).length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} medals`;
        break;
      }
      case 'gold-standard': {
        target = Math.max(1, allLevelIds.length);
        const count = allLevelIds.filter((lvl) => medalAtLeast(sprintRecords[lvl]?.medal, 'gold')).length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} Gold`;
        break;
      }
      case 'silver-ascension': {
        target = 1;
        const anyDeity = Object.values(sprintRecords).some((record) => record.medal === 'deity');
        current = unlocked || anyDeity ? 1 : 0;
        label = `${current} / 1 Deity`;
        break;
      }
      case 'sunset-legend': {
        target = Math.max(1, allLevelIds.length);
        const count = allLevelIds.filter((lvl) => sprintRecords[lvl]?.medal === 'deity').length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} Deity`;
        break;
      }
    }
  }

  return { current, target, done: unlocked || current >= target, label };
}

export function applyMidRunEvent(state: CareerState, event: SimEvent, levelId?: string): CareerUpdate {
  let next = state;
  const candidates: CitationId[] = [];

  switch (event.type) {
    case 'death': {
      const deathKindsSeen = state.deathKindsSeen.includes(event.kind)
        ? state.deathKindsSeen
        : [...state.deathKindsSeen, event.kind];
      const totalDeaths = state.totalDeaths + 1;
      next = {
        ...next, deathKindsSeen, totalDeaths,
        friendlyFire: state.friendlyFire + Number(event.cause.endsWith('(That was you.)')),
        deathsByKind: { ...state.deathsByKind, [event.kind]: (state.deathsByKind[event.kind] ?? 0) + 1 },
        deathsByLevel: levelId
          ? { ...state.deathsByLevel, [levelId]: (state.deathsByLevel[levelId] ?? 0) + 1 }
          : state.deathsByLevel,
      };
      if (deathKindsSeen.length >= 7) candidates.push('hr-incident-report');
      if (deathKindsSeen.length >= DEATH_KINDS.length) candidates.push('full-medical-chart');
      if (totalDeaths >= 50) candidates.push('frequent-flyer');
      break;
    }
    case 'synergy': {
      const synergiesSeen = state.synergiesSeen.includes(event.kind)
        ? state.synergiesSeen
        : [...state.synergiesSeen, event.kind];
      const totalSynergies = state.totalSynergies + 1;
      const tetherSynergies =
        event.kind === 'slingshot' || event.kind === 'trapeze'
          ? state.tetherSynergies + 1
          : state.tetherSynergies;
      const volcanicSynergies =
        event.kind === 'meteorCatch' || event.kind === 'jawbreaker'
          ? state.volcanicSynergies + 1
          : state.volcanicSynergies;
      next = { ...next, synergiesSeen, totalSynergies, tetherSynergies, volcanicSynergies };
      if (synergiesSeen.length >= 4) candidates.push('field-scientist');
      if (synergiesSeen.length >= ALL_SYNERGY_KINDS.length) candidates.push('mad-scientist');
      if (totalSynergies >= 30) candidates.push('combo-artist');
      if (tetherSynergies >= 10) candidates.push('slingshot-ace');
      if (volcanicSynergies >= 6) candidates.push('thermal-specialist');
      if ((['paperJam', 'expressMail', 'haloHop', 'sunscreen'] as const).every((k) => synergiesSeen.includes(k))) {
        candidates.push('executive-clearance');
      }
      break;
    }
    case 'devotion': {
      if (event.tier === 3 && event.streak === SKILL.devotionTier3) {
        const totalDivineFlowRuns = state.totalDivineFlowRuns + 1;
        next = { ...next, totalDivineFlowRuns };
        if (totalDivineFlowRuns >= 5) candidates.push('in-the-zone');
      }
      break;
    }
    case 'clutchSave': {
      const totalClutchSaves = state.totalClutchSaves + 1;
      next = { ...next, totalClutchSaves };
      if (totalClutchSaves >= 15) candidates.push('close-call');
      break;
    }
    case 'featherLanding': {
      const totalFeatherLandings = state.totalFeatherLandings + 1;
      next = { ...next, totalFeatherLandings };
      if (totalFeatherLandings >= 15) candidates.push('smooth-operator');
      break;
    }
    case 'alleyOop': {
      const totalAlleyOops = state.totalAlleyOops + 1;
      next = { ...next, totalAlleyOops };
      if (totalAlleyOops >= 20) candidates.push('alley-oop-ace');
      break;
    }
    case 'shrine': {
      const totalShrines = state.totalShrines + 1;
      next = { ...next, totalShrines };
      if (totalShrines >= 60) candidates.push('shrine-architect');
      break;
    }
  }

  return unlock(next, candidates);
}

export function applyClimbWin(state: CareerState, summary: ClimbWinSnapshot): ClimbWinUpdate {
  const payout = computeClimbStarPayout(state, summary);
  const isCasualClear = (summary.mode ?? (summary.officialSprint ? 'sprint' : 'casual')) === 'casual';
  const isCampaignLevel = isStoryCaseId(summary.levelId);
  const isFirstCampaignClear = isCasualClear && isCampaignLevel && !state.campaignClears.includes(summary.levelId);

  const mountainsCleared = state.mountainsCleared.includes(summary.levelId)
    ? state.mountainsCleared
    : [...state.mountainsCleared, summary.levelId];

  const campaignClears =
    isCasualClear && !state.campaignClears.includes(summary.levelId)
      ? [...state.campaignClears, summary.levelId]
      : state.campaignClears;

  const nextStory: CareerStoryState = isFirstCampaignClear
    ? {
        ...state.story,
        enteredCases: appendStoryId(state.story.enteredCases, summary.levelId),
        pendingArrivals: appendStoryId(state.story.pendingArrivals, summary.levelId),
      }
    : state.story;

  const hasWaiverOrOfficial = Boolean(
    summary.officialSprint || countActiveModifiers(summary.modifiers) > 0,
  );
  const waiverClears = hasWaiverOrOfficial ? state.waiverClears + 1 : state.waiverClears;

  const isAirMailLoadout =
    summary.loadout.includes('gust') &&
    summary.loadout.includes('nimbus') &&
    summary.loadout.includes('boulder') &&
    !summary.loadout.includes('earth');
  const airMailLevels = isAirMailLoadout && !state.airMailLevels.includes(summary.levelId)
    ? [...state.airMailLevels, summary.levelId]
    : state.airMailLevels;

  const totalDivineFlowRuns =
    !summary.divineFlowRecordedMidRun && summary.bestDevotionStreak >= SKILL.devotionTier3
      ? state.totalDivineFlowRuns + 1
      : state.totalDivineFlowRuns;

  const next: CareerState = {
    ...state,
    lastShift: { levelId: summary.levelId, deaths: summary.deaths, stars: payout.total },
    goldStars: state.goldStars + payout.total,
    lifetimeStarsEarned: state.lifetimeStarsEarned + payout.total,
    mountainsCleared,
    campaignClears,
    story: nextStory,
    firstClearsPaid: payout.nextFirstClearsPaid,
    claimedMedalTiers: payout.nextClaimedMedals,
    waiverClears,
    airMailLevels,
    totalDivineFlowRuns,
  };

  const candidates: CitationId[] = [];
  const mountainCitation = citationForLevel(summary.levelId);
  if (mountainCitation) candidates.push(mountainCitation.id);
  if (summary.deaths === 0) candidates.push('osha-compliant');
  if (waiverClears >= 3) candidates.push('waiver-signed');
  if (totalDivineFlowRuns >= 5) candidates.push('in-the-zone');
  if (airMailLevels.length >= 2) candidates.push('air-mail');
  candidates.push(...sprintCitationCandidates(summary.sprintRecords, summary.allLevelIds));

  const updated = unlock(next, candidates);
  const promoted = collectSequentialPromotions(updated.state, summary.sprintRecords, summary.allLevelIds, true);
  return {
    state: promoted.state,
    newlyUnlocked: updated.newlyUnlocked,
    payout,
    promotions: promoted.promotions,
    isFirstCampaignClear,
  };
}

export function reconcileCareerFromRecords(
  state: CareerState,
  casualRecords: Record<string, { fewestDeaths: number }>,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): CareerUpdate {
  const cleared = unique([
    ...state.mountainsCleared,
    ...Object.keys(casualRecords),
    ...Object.keys(sprintRecords),
  ]);

  let retroStars = 0;
  const nextFirstClearsPaid = [...state.firstClearsPaid];
  for (const levelId of cleared) {
    if (!nextFirstClearsPaid.includes(levelId)) {
      retroStars += FIRST_CLEAR_BONUS;
      nextFirstClearsPaid.push(levelId);
    }
  }

  const nextClaimedMedals = cloneClaimedMedals(state.claimedMedalTiers);
  for (const [levelId, record] of Object.entries(sprintRecords)) {
    const rank = medalRank(record.medal);
    if (rank < 0) continue;
    const claimed = nextClaimedMedals[levelId] ?? [];
    for (let i = 0; i <= rank; i++) {
      const tier = MEDAL_ORDER[i];
      if (!claimed.includes(tier)) {
        claimed.push(tier);
        retroStars += MEDAL_STARS[tier];
      }
    }
    nextClaimedMedals[levelId] = claimed;
  }

  const sprintCount = Object.keys(sprintRecords).length;
  const waiverClears = Math.max(state.waiverClears, sprintCount);

  const next: CareerState = {
    ...state,
    goldStars: state.goldStars + retroStars,
    lifetimeStarsEarned: state.lifetimeStarsEarned + retroStars,
    mountainsCleared: cleared,
    firstClearsPaid: nextFirstClearsPaid,
    claimedMedalTiers: nextClaimedMedals,
    waiverClears,
  };

  const candidates: CitationId[] = [];
  for (const citation of MOUNTAIN_CITATIONS) {
    if (cleared.includes(citation.levelId)) candidates.push(citation.id);
  }
  const hasSprintRecord = sprintCount > 0;
  if (Object.values(casualRecords).some((record) => record.fewestDeaths === 0) || hasSprintRecord) {
    candidates.push('osha-compliant');
  }
  if (waiverClears >= 3) candidates.push('waiver-signed');
  candidates.push(...sprintCitationCandidates(sprintRecords, allLevelIds));

  const updated = unlock(next, candidates);
  // Strictly sequential: never backfills campaignClears, and only promotes R5–R7 if R4 is already cleared.
  const promoted = collectSequentialPromotions(updated.state, sprintRecords, allLevelIds);
  return { state: promoted.state, newlyUnlocked: updated.newlyUnlocked };
}

function validIds<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return unique(value.filter((entry): entry is T => typeof entry === 'string' && allowed.includes(entry as T)));
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function validRankNumbers(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const maxRank = HR_RANKS.length - 1;
  return unique(
    value
      .filter((entry): entry is number => typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= maxRank),
  ).sort((a, b) => a - b);
}

function parseClaimedMedals(
  value: unknown,
  allowedLevels: readonly string[],
): Record<string, SprintMedalTier[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, SprintMedalTier[]> = {};
  for (const [levelId, tiers] of Object.entries(value as Record<string, unknown>)) {
    if (!allowedLevels.includes(levelId)) continue;
    const valid = validIds(tiers, MEDAL_ORDER);
    if (valid.length) result[levelId] = valid;
  }
  return result;
}

function parseCounts(counts: Partial<Record<string, number>> | undefined, keys: readonly string[]) {
  return Object.fromEntries(keys.flatMap(key => {
    const count = nonNegInt(counts?.[key]);
    return count ? [[key, count]] : [];
  }));
}

export function parseCareerState(raw: string | null): CareerState {
  const empty = emptyCareerState();
  if (raw === null) return empty;
  try {
    const saved = JSON.parse(raw) as Partial<CareerState> & { version?: number } | null;
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return empty;

    const mountainIds = LEVELS.map((level) => level.id);
    const unlockedCitations = validIds(saved.unlockedCitations, ALL_CITATION_IDS);
    const deathKindsSeen = validIds(saved.deathKindsSeen, DEATH_KINDS);
    const synergiesSeen = validIds(saved.synergiesSeen, ALL_SYNERGY_KINDS);
    const mountainsCleared = validIds(saved.mountainsCleared, mountainIds);

    const isV2 = saved.version === 2 && saved.v2Migrated === true;
    const isProgressionMigrated = saved.progressionMigrated === true;
    const isMirageRankMigrated = saved.mirageRankMigrated === true;
    const isAudacityRankMigrated = saved.audacityRankMigrated === true;
    const isChronoTrophyMigrated = saved.chronoTrophyMigrated === true;
    const isStoryMigrated = saved.storyMigrated === true;
    // Existing saves start cleanly at R0 so players experience the full unlock arc & promotion bonuses fresh.
    // Already-migrated saves keep campaignClears intact and remap legacy prestige ranks cleanly across Case #005 & #006.
    const campaignClears = isProgressionMigrated ? validIds(saved.campaignClears, mountainIds) : [];
    const story = parseStoryState(saved.story, campaignClears, isStoryMigrated);
    const rawClaimedRanks = isProgressionMigrated ? validRankNumbers(saved.claimedRanks) : [];
    const afterMirage =
      isProgressionMigrated && !isMirageRankMigrated
        ? unique(rawClaimedRanks.map((r) => (r >= 5 && r <= 7 ? r + 1 : r))).sort((a, b) => a - b)
        : rawClaimedRanks;
    const claimedRanks =
      isProgressionMigrated && !isAudacityRankMigrated
        ? unique(afterMirage.map((r) => (r >= 6 && r <= 8 ? r + 1 : r))).sort((a, b) => a - b)
        : afterMirage;
    const seenPowerHints = isProgressionMigrated ? validIds(saved.seenPowerHints, ALL_SPOT_POWERS) : [];
    const progressionUnlockedAll = isProgressionMigrated && saved.progressionUnlockedAll === true;

    // Collect owned items: always start with defaults + trophy rewards for unlocked Citations.
    const ownedSkinsList: GarySkinId[] = ['classic', ...validIds(saved.ownedSkins, ALL_SKIN_IDS)];
    const ownedPowerFxList: PowerFxId[] = ['classic', ...validIds(saved.ownedPowerFx, ALL_POWER_FX_IDS)];
    const ownedChronoSkinsList: ChronoSkinId[] = ['classic', ...validIds(saved.ownedChronoSkins, ALL_CHRONO_SKIN_IDS)];
    const ownedShrinesList: ShrineMonumentId[] = ['classic', ...validIds(saved.ownedShrines, ALL_SHRINE_IDS)];

    for (const id of unlockedCitations) {
      const citation = CITATION_BY_ID.get(id);
      if (citation?.trophyReward?.kind === 'skin') ownedSkinsList.push(citation.trophyReward.id);
      if (citation?.trophyReward?.kind === 'chrono') ownedChronoSkinsList.push(citation.trophyReward.id);
      if (citation?.trophyReward?.kind === 'shrine') ownedShrinesList.push(citation.trophyReward.id);
      if (!isV2) {
        const legacySkin = LEGACY_V1_CITATION_SKIN[id];
        if (legacySkin) ownedSkinsList.push(legacySkin);
      }
    }
    // Grandfather heaven-hr Chrono trophy for saves that earned mirage-survivor before it moved to audacity-survivor.
    if (!isChronoTrophyMigrated && unlockedCitations.includes('mirage-survivor')) {
      ownedChronoSkinsList.push('heaven-hr');
    }

    const incidents = validIds(saved.incidents, INCIDENT_IDS);
    if (incidents.length === INCIDENT_IDS.length) ownedSkinsList.push('marmot');
    const ownedSkins = unique(ownedSkinsList);
    const ownedPowerFx = unique(ownedPowerFxList);
    const ownedEarthSkins = unique(['classic' as const, ...validIds(saved.ownedEarthSkins, ALL_EARTH_SKIN_IDS)]);
    const ownedBoulderSkins = unique(['classic' as const, ...validIds(saved.ownedBoulderSkins, ALL_BOULDER_SKIN_IDS)]);
    const ownedNimbusSkins = unique(['classic' as const, ...validIds(saved.ownedNimbusSkins, ALL_NIMBUS_SKIN_IDS)]);
    const ownedTetherSkins = unique(['classic' as const, ...validIds(saved.ownedTetherSkins, ALL_TETHER_SKIN_IDS)]);
    const ownedChronoSkins = unique(ownedChronoSkinsList);
    const ownedShrines = unique(ownedShrinesList);

    let goldStars = nonNegInt(saved.goldStars, 0);
    let lifetimeStarsEarned = nonNegInt(saved.lifetimeStarsEarned, goldStars);
    if (!isV2) {
      let retroCitationStars = 0;
      for (const id of unlockedCitations) {
        retroCitationStars += CITATION_BY_ID.get(id)?.rewardStars ?? 0;
      }
      goldStars += retroCitationStars;
      lifetimeStarsEarned = Math.max(lifetimeStarsEarned, goldStars);
    }

    const candidate: CareerState = {
      ...empty,
      version: 2,
      v2Migrated: true,
      goldStars,
      lifetimeStarsEarned: Math.max(lifetimeStarsEarned, goldStars),
      incidents,
      ownedSkins,
      ownedPowerFx,
      ownedEarthSkins,
      ownedBoulderSkins,
      ownedNimbusSkins,
      ownedTetherSkins,
      ownedChronoSkins,
      ownedShrines,
      unlockedCitations,
      deathKindsSeen,
      synergiesSeen,
      mountainsCleared,
      campaignClears,
      claimedRanks,
      seenPowerHints,
      progressionUnlockedAll,
      progressionMigrated: true,
      mirageRankMigrated: true,
      audacityRankMigrated: true,
      chronoTrophyMigrated: true,
      storyMigrated: true,
      story,
      firstClearsPaid: validIds(saved.firstClearsPaid, mountainIds),
      claimedMedalTiers: parseClaimedMedals(saved.claimedMedalTiers, mountainIds),
      friendlyFire: nonNegInt(saved.friendlyFire),
      deathsByKind: parseCounts(saved.deathsByKind, DEATH_KINDS),
      deathsByLevel: parseCounts(saved.deathsByLevel, mountainIds),
      lastShift: saved.lastShift && mountainIds.includes(saved.lastShift.levelId)
        ? { levelId: saved.lastShift.levelId, deaths: nonNegInt(saved.lastShift.deaths), stars: nonNegInt(saved.lastShift.stars) }
        : null,
      totalDeaths: Math.max(nonNegInt(saved.totalDeaths, 0), deathKindsSeen.length),
      totalShrines: nonNegInt(saved.totalShrines, 0),
      totalSynergies: Math.max(nonNegInt(saved.totalSynergies, 0), synergiesSeen.length),
      tetherSynergies: nonNegInt(saved.tetherSynergies, 0),
      volcanicSynergies: nonNegInt(saved.volcanicSynergies, 0),
      totalClutchSaves: nonNegInt(saved.totalClutchSaves, 0),
      totalFeatherLandings: nonNegInt(saved.totalFeatherLandings, 0),
      totalAlleyOops: nonNegInt(saved.totalAlleyOops, 0),
      totalDivineFlowRuns: nonNegInt(saved.totalDivineFlowRuns, 0),
      waiverClears: nonNegInt(saved.waiverClears, 0),
      airMailLevels: validIds(saved.airMailLevels, mountainIds),
      unseenSkins: validIds(saved.unseenSkins, ALL_SKIN_IDS).filter((id) => ownedSkins.includes(id)),
      unseenChronoSkins: validIds(saved.unseenChronoSkins, ALL_CHRONO_SKIN_IDS).filter((id) => ownedChronoSkins.includes(id)),
      unseenShrines: validIds(saved.unseenShrines, ALL_SHRINE_IDS).filter((id) => ownedShrines.includes(id)),
      unseenCitations: validIds(saved.unseenCitations, ALL_CITATION_IDS).filter((id) => unlockedCitations.includes(id)),
      unseenLevels: validIds(saved.unseenLevels, mountainIds),
      unseenPowers: validIds(saved.unseenPowers, ALL_SPOT_POWERS),
    };

    const equippedSkin = validIds([saved.equippedSkin], ALL_SKIN_IDS)[0];
    candidate.equippedSkin = equippedSkin && isSkinUnlocked(candidate, equippedSkin) ? equippedSkin : 'classic';
    const equippedPowerFx = validIds([saved.equippedPowerFx], ALL_POWER_FX_IDS)[0];
    candidate.equippedPowerFx = equippedPowerFx && isPowerFxUnlocked(candidate, equippedPowerFx) ? equippedPowerFx : 'classic';
    const equippedEarthSkin = validIds([saved.equippedEarthSkin], ALL_EARTH_SKIN_IDS)[0];
    candidate.equippedEarthSkin =
      equippedEarthSkin && isEarthSkinUnlocked(candidate, equippedEarthSkin) ? equippedEarthSkin : 'classic';
    const equippedBoulderSkin = validIds([saved.equippedBoulderSkin], ALL_BOULDER_SKIN_IDS)[0];
    candidate.equippedBoulderSkin =
      equippedBoulderSkin && isBoulderSkinUnlocked(candidate, equippedBoulderSkin) ? equippedBoulderSkin : 'classic';
    const equippedNimbusSkin = validIds([saved.equippedNimbusSkin], ALL_NIMBUS_SKIN_IDS)[0];
    candidate.equippedNimbusSkin =
      equippedNimbusSkin && isNimbusSkinUnlocked(candidate, equippedNimbusSkin) ? equippedNimbusSkin : 'classic';
    const equippedTetherSkin = validIds([saved.equippedTetherSkin], ALL_TETHER_SKIN_IDS)[0];
    candidate.equippedTetherSkin =
      equippedTetherSkin && isTetherSkinUnlocked(candidate, equippedTetherSkin) ? equippedTetherSkin : 'classic';
    const equippedChronoSkin = validIds([saved.equippedChronoSkin], ALL_CHRONO_SKIN_IDS)[0];
    candidate.equippedChronoSkin =
      equippedChronoSkin && isChronoSkinUnlocked(candidate, equippedChronoSkin) ? equippedChronoSkin : 'classic';
    const equippedShrine = validIds([saved.equippedShrine], ALL_SHRINE_IDS)[0];
    candidate.equippedShrine = equippedShrine && isShrineUnlocked(candidate, equippedShrine) ? equippedShrine : 'classic';
    candidate.shuffleUnlocked = saved.shuffleUnlocked === true && unlockedSkinIds(candidate).length >= 2;
    return candidate;
  } catch {
    return empty;
  }
}

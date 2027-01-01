import { getLevel } from '../level';
import { caseNumberForLevel } from '../progression';
import {
  unique,
  type BoulderSkinDef,
  type BoulderSkinId,
  type CareerState,
  type ChronoSkinDef,
  type ChronoSkinId,
  type EarthSkinDef,
  type EarthSkinId,
  type GarySkinDef,
  type GarySkinId,
  type NimbusSkinDef,
  type NimbusSkinId,
  type PowerFxDef,
  type PowerFxId,
  type PurchaseResult,
  type ShrineMonumentDef,
  type ShrineMonumentId,
  type TetherSkinDef,
  type TetherSkinId,
  type UnlockSource,
} from './types';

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

export const SKIN_BY_ID = new Map(GARY_SKINS.map((skin) => [skin.id, skin]));
export const POWER_FX_BY_ID = new Map(DIVINE_FX_THEMES.map((fx) => [fx.id, fx]));
export const EARTH_SKIN_BY_ID = new Map(EARTH_SKINS.map((skin) => [skin.id, skin]));
export const BOULDER_SKIN_BY_ID = new Map(BOULDER_SKINS.map((skin) => [skin.id, skin]));
export const NIMBUS_SKIN_BY_ID = new Map(NIMBUS_SKINS.map((skin) => [skin.id, skin]));
export const TETHER_SKIN_BY_ID = new Map(TETHER_SKINS.map((skin) => [skin.id, skin]));
export const CHRONO_SKIN_BY_ID = new Map(CHRONO_SKINS.map((skin) => [skin.id, skin]));
export const SHRINE_BY_ID = new Map(SHRINE_MONUMENTS.map((shrine) => [shrine.id, shrine]));

export const ALL_SKIN_IDS = GARY_SKINS.map((skin) => skin.id);
export const ALL_POWER_FX_IDS = DIVINE_FX_THEMES.map((fx) => fx.id);
export const ALL_EARTH_SKIN_IDS = EARTH_SKINS.map((skin) => skin.id);
export const ALL_BOULDER_SKIN_IDS = BOULDER_SKINS.map((skin) => skin.id);
export const ALL_NIMBUS_SKIN_IDS = NIMBUS_SKINS.map((skin) => skin.id);
export const ALL_TETHER_SKIN_IDS = TETHER_SKINS.map((skin) => skin.id);
export const ALL_CHRONO_SKIN_IDS = CHRONO_SKINS.map((skin) => skin.id);
export const ALL_SHRINE_IDS = SHRINE_MONUMENTS.map((shrine) => shrine.id);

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

import * as THREE from 'three';
import type {
  CustomFoliageStyle,
  CustomSkyFx,
  CustomWeatherKind,
  LevelVisualTheme,
} from '../sim/custom-theme-contract';
import type { BiomePalette } from './biomes';

export interface AtmoStop {
  /** Normalized climb progress (0 at startX, 1 at summitX) where this look is exactly reached. */
  readonly p: number;
  readonly skyTop: number;
  readonly skyMid: number;
  readonly skyHorizon: number;
  /** Also what the distant mountains and clouds fade into. */
  readonly fog: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly light: number;
  readonly lightIntensity: number;
  /** Where the sunlight comes from, relative to what the camera looks at (units). */
  readonly lightFrom: readonly [number, number, number];
  readonly cloud: number;
  readonly cloudGlow: number;
  readonly sunCore: number;
  readonly sunGlow: number;
  /** The dotted line to whatever Gary's about to die on: redder than the sky behind it at every hour. */
  readonly danger: number;
}

export type PanoramaStyle =
  | 'sunny'
  | 'autumn'
  | 'glacier'
  | 'volcanic'
  | 'desert'
  | 'celestial'
  | 'minimal'
  | 'none'
  | 'city'
  | 'monoliths';
export type CliffStyle =
  | 'alpine'
  | 'glacier'
  | 'volcanic'
  | 'desert'
  | 'celestial'
  | 'grid'
  | 'crystal'
  | 'brick'
  | 'paper'
  | 'striped';
export type ExclusiveBackdrop = 'none' | 'autumn' | 'glacier' | 'volcanic' | 'desert' | 'celestial';
export type WildlifeKind = 'butterflies' | 'fireflies' | 'none';
export type SummitSpectacle = 'petals' | 'lightning' | 'aurora' | 'volcano' | 'solar' | 'grandFinale';
export type BaseCampStyle = 'meadow' | 'ranger' | 'lodge' | 'cabana' | 'oasis' | 'celestial' | 'none';
export type LandmarkStyle = 'alpine' | 'timber' | 'glacier' | 'volcanic' | 'desert' | 'celestial';
export type SummitCrownStyle = 'snowy' | 'volcanic' | 'desert' | 'celestial' | 'none';

export interface TerrainPalettes {
  readonly cliffStyle: CliffStyle;
  readonly grassA: BiomePalette;
  readonly grassB: BiomePalette;
  readonly stone: BiomePalette;
  readonly trailA: BiomePalette;
  readonly trailB: BiomePalette;
  readonly trailVerge: BiomePalette;
  readonly rockTop: BiomePalette;
  readonly rockDeep: BiomePalette;
  /** The scalloped lip along the front edge: grass, dry turf, then a snowy overhang. */
  readonly lip: BiomePalette;
}

export interface ThemeProfile {
  readonly id: LevelVisualTheme;
  /** Biome & weather flags */
  readonly snowEverywhere: boolean;
  readonly coldEverywhere: boolean;
  /** Whether the upper ridge biome gets frost/snow patches and cold breath. */
  readonly ridgeSnow: boolean;
  readonly auroraSky: boolean;
  /** Mountain-specific summit finale spectacle triggered on Gary's Sun Boops. */
  readonly summitSpectacle: SummitSpectacle;
  /** Summit rock crown architecture framing the finish line. */
  readonly summitCrownStyle: SummitCrownStyle;
  /** Pair of cairn rock tones for the alpine and ridge biome border markers. */
  readonly borderCairnTones: readonly [number, number];
  /** Bespoke base camp shelter, hearth, and sign configuration. */
  readonly baseCamp: {
    readonly style: BaseCampStyle;
    readonly signTitle: string;
    readonly signSub: string;
    readonly snowySign: boolean;
    readonly glowColor: number;
  };
  /** Terrain vertex-colour palettes (moved from world-terrain.ts) */
  readonly terrain: TerrainPalettes;
  /** Atmosphere keyframe stops (referenced by atmosphere.ts) */
  readonly atmosphereStops: readonly AtmoStop[];
  /** Meadow / tundra grass config (meadow.ts) */
  readonly meadow: {
    readonly bladePalette: BiomePalette;
    readonly baseShade: readonly [number, number, number];
    readonly stepBase: number;
    readonly stepRand: number;
    readonly minHeight: number;
    readonly heightVariance: number;
    readonly halfCount: number;
    readonly extendToSummit: boolean;
  };
  /** Distant panorama cutouts & snow flurries (panorama.ts) */
  readonly panorama: {
    readonly style: PanoramaStyle;
    readonly flurryOpacity: (climb: number) => number;
    /** Extra high-altitude/dusk starfield opacity (0..1 multiplier) on top of Sunset Sprint dusk. */
    readonly starBoost: (climb: number) => number;
  };
  /** Scenery & foliage palettes (world-scenery.ts, models/props.ts, beehive-view.ts) */
  readonly scenery: {
    readonly mossColor: number;
    readonly broadleafPalette: readonly number[];
    readonly pinePalette: readonly number[];
    readonly alpinePinePalette: readonly number[];
    readonly frostedPinePalette: readonly number[];
    readonly birchPalette: readonly [number, number];
    readonly birchDarkColor: number;
    readonly meadowBushOverride?: readonly number[];
    readonly meadowRockTone?: number;
    readonly alpineBushColor: number;
    readonly alpineRockTone: number;
    readonly meadowTuftColor?: number;
    readonly alpineTuftColors: readonly [number, number];
    readonly flowerColors: {
      readonly green: number;
      readonly yellow: number;
      readonly cyan: number;
      readonly fallback: number;
    };
    readonly leafScatterColors: readonly number[];
    readonly twigColor: number;
    readonly fgGrassColor: number;
    readonly fgFernColor: number;
    readonly fgMeadowLeafColor: number;
    readonly fgMeadowPebbleColor: number;
    readonly fgAlpinePebbleColor: number;
    readonly fgAlpineLeafColor: number;
    readonly beehiveFoliage: 'meadow' | 'autumn' | 'frost';
    readonly snowTipAlpine: boolean;
    readonly snowCoveredProps: boolean;
    readonly exclusiveBackdrop: ExclusiveBackdrop;
  };
  /** Midground accents (midground.ts) */
  readonly midground: {
    readonly waterfallKind: 'water' | 'lava';
    readonly treeStyle: 'pine' | 'palm' | 'butte' | 'none';
    readonly landmarkStyle: LandmarkStyle;
    readonly waterfallTint: number;
    readonly snowRoof: boolean;
    readonly nearTop: BiomePalette;
    readonly nearLow: BiomePalette;
    readonly farTop: BiomePalette;
    readonly farLow: BiomePalette;
    readonly meadowPineColor: number;
    readonly alpinePineColor: number;
    readonly alpineCragColor: number;
    readonly ridgeCragColor: number;
  };
  /** Ambient particle/wildlife palette (ambient.ts, fx.ts) */
  readonly ambient: {
    readonly particleKind: CustomWeatherKind;
    readonly windStreakTint: number;
    readonly wildlifeKind: WildlifeKind;
    readonly birdBaseColor: number;
    readonly driftMeadowColor: number;
    readonly driftAlpineColor: number;
    readonly driftRidgeColor: number;
    readonly foliageBurstColors: readonly number[];
  };
  /** Optional decoupled custom-level overrides synthesized by custom-theme.ts */
  readonly skyFx?: CustomSkyFx;
  readonly fogDensity?: number;
  readonly foliageStyle?: CustomFoliageStyle;
  readonly foliageDensity?: number;
  readonly panoramaTint?: number;
}

// Lights stay close to white and fairly bright so Gary, the hazards and the ink outlines keep their contrast;
// most of the mood is carried by the sky, the fog and the sun.
const SUNNY_STOPS: readonly AtmoStop[] = [
  {
    // Base camp and meadow: crisp, cool morning.
    p: 300 / 6550,
    skyTop: 0x398bd5,
    skyMid: 0xffefce,
    skyHorizon: 0xe6f5ff,
    fog: 0xc4e3f7,
    hemiSky: 0xe0f0ff,
    hemiGround: 0x807496,
    hemiIntensity: 1.45,
    light: 0xffefcf,
    lightIntensity: 2.48,
    lightFrom: [-12, 22, 18],
    cloud: 0xffffff,
    cloudGlow: 0x9ab0c4,
    sunCore: 0xfff6c8,
    sunGlow: 0xfffbe8,
    danger: 0xff4b4b,
  },
  {
    // Mid-lower climb: warm, bright afternoon.
    p: 2650 / 6550,
    skyTop: 0x3d8de3,
    skyMid: 0x84c3f2,
    skyHorizon: 0xfff0d0,
    fog: 0xd5e5ea,
    hemiSky: 0xf2f5ff,
    hemiGround: 0x76604a,
    hemiIntensity: 1.45,
    light: 0xfff0cc,
    lightIntensity: 2.4,
    lightFrom: [-8, 24, 18],
    cloud: 0xffffff,
    cloudGlow: 0xb2bcc6,
    sunCore: 0xffe46a,
    sunGlow: 0xfff0a8,
    danger: 0xff4040,
  },
  {
    // Mid-upper climb: the afternoon starts to warm up.
    p: 3900 / 6550,
    skyTop: 0x4884d6,
    skyMid: 0x9cc3e6,
    skyHorizon: 0xffe2b0,
    fog: 0xdcd8d0,
    hemiSky: 0xfaf0e6,
    hemiGround: 0x74584a,
    hemiIntensity: 1.42,
    light: 0xffe6bc,
    lightIntensity: 2.4,
    lightFrom: [-3, 21, 19],
    cloud: 0xfffaf2,
    cloudGlow: 0xc6b6aa,
    sunCore: 0xffd650,
    sunGlow: 0xffe596,
    danger: 0xff3a3a,
  },
  {
    // Upper climb: golden hour.
    p: 5400 / 6550,
    skyTop: 0x5b78c4,
    skyMid: 0xefb07e,
    skyHorizon: 0xffd79c,
    fog: 0xdcb2a6,
    hemiSky: 0xffe9d4,
    hemiGround: 0x6e4e40,
    hemiIntensity: 1.38,
    light: 0xffd8a2,
    lightIntensity: 2.35,
    lightFrom: [3, 17, 20],
    cloud: 0xfff0e2,
    cloudGlow: 0xd8987c,
    sunCore: 0xffc13c,
    sunGlow: 0xffd98a,
    danger: 0xf21f3c,
  },
  {
    // Cool the ridge on the way into the summit gauntlet, then open back up to gold at the flag.
    p: 6070 / 6550,
    skyTop: 0x483e83,
    skyMid: 0xae91c5,
    skyHorizon: 0xffc9a3,
    fog: 0xbfb1db,
    hemiSky: 0xe1e1ff,
    hemiGround: 0x66527c,
    hemiIntensity: 1.4,
    light: 0xffdfd9,
    lightIntensity: 2.15,
    lightFrom: [7, 15, 19],
    cloud: 0xe0c6ed,
    cloudGlow: 0x705789,
    sunCore: 0xffb749,
    sunGlow: 0xffd788,
    danger: 0xf21f3c,
  },
  {
    // Summit ridge: a blazing sunset.
    p: 6450 / 6550,
    skyTop: 0x4a4b9c,
    skyMid: 0xff8f6e,
    skyHorizon: 0xffc870,
    fog: 0xc89aaa,
    hemiSky: 0xffe0cc,
    hemiGround: 0x5e4248,
    hemiIntensity: 1.28,
    light: 0xffc896,
    lightIntensity: 2.48,
    lightFrom: [9, 13, 20],
    cloud: 0xffe8de,
    cloudGlow: 0xe0887a,
    sunCore: 0xffa02c,
    sunGlow: 0xffc46a,
    danger: 0xe8123c,
  },
];

// Mt. Blunder: moody Pacific Northwest autumn timber highlands -> bruised copper-plum squall -> electric storm-indigo twilight -> blazing sunset break.
const AUTUMN_STORM_STOPS: readonly AtmoStop[] = [
  {
    // Act 1: moody slate-teal & toasted amber autumn highlands (immediately distinct from Sunny Foothills' blue morning!).
    p: 0.05,
    skyTop: 0x276887,
    skyMid: 0xf2a45e,
    skyHorizon: 0xffe3ac,
    fog: 0xffc89b,
    hemiSky: 0xffe2c4,
    hemiGround: 0x5c5370,
    hemiIntensity: 1.42,
    light: 0xffd9a8,
    lightIntensity: 2.45,
    lightFrom: [-10, 20, 18],
    cloud: 0xecd9d2,
    cloudGlow: 0x9b6d72,
    sunCore: 0xffd86e,
    sunGlow: 0xffeba8,
    danger: 0xff3b4e,
  },
  {
    // Act 2: bruised copper-violet dusk gathering across the timber gorges and log flume.
    p: 0.4,
    skyTop: 0x355584,
    skyMid: 0xe58a69,
    skyHorizon: 0xffd29b,
    fog: 0xf8bea2,
    hemiSky: 0xead6f0,
    hemiGround: 0x4f4466,
    hemiIntensity: 1.4,
    light: 0xffcfb8,
    lightIntensity: 2.36,
    lightFrom: [-2, 18, 19],
    cloud: 0xd4bfd8,
    cloudGlow: 0x6f517d,
    sunCore: 0xffc056,
    sunGlow: 0xffda90,
    danger: 0xff3b4e,
  },
  {
    // Act 3: deep electric storm-indigo twilight with crisp storm-lit cloud rims.
    p: 0.72,
    skyTop: 0x212656,
    skyMid: 0x5868a4,
    skyHorizon: 0xe39698,
    fog: 0x9994bf,
    hemiSky: 0xd6dfff,
    hemiGround: 0x403c62,
    hemiIntensity: 1.42,
    light: 0xe2e9ff,
    lightIntensity: 2.32,
    lightFrom: [5, 16, 19],
    cloud: 0xa69cc7,
    cloudGlow: 0x463a6e,
    sunCore: 0xffc856,
    sunGlow: 0xffdf92,
    danger: 0xff3b4e,
  },
  {
    // Hold electric twilight right up to the final spire before breaking open at the summit.
    p: 0.89,
    skyTop: 0x161e48,
    skyMid: 0x505d96,
    skyHorizon: 0xeb9892,
    fog: 0x9391bc,
    hemiSky: 0xdce2ff,
    hemiGround: 0x463f66,
    hemiIntensity: 1.4,
    light: 0xe8e8ff,
    lightIntensity: 2.34,
    lightFrom: [7, 15, 19],
    cloud: 0xb6a8d0,
    cloudGlow: 0x58467a,
    sunCore: 0xffd05a,
    sunGlow: 0xffe69c,
    danger: 0xff3b4e,
  },
  {
    // Summit: dramatic break in the storm clouds opening onto a blazing gold-coral horizon around the sun.
    p: 1.0,
    skyTop: 0x885384,
    skyMid: 0xff9252,
    skyHorizon: 0xffd578,
    fog: 0xffc28c,
    hemiSky: 0xffe8d2,
    hemiGround: 0x5e4a5a,
    hemiIntensity: 1.38,
    light: 0xffd89e,
    lightIntensity: 2.52,
    lightFrom: [9, 14, 20],
    cloud: 0xfff0df,
    cloudGlow: 0xdc9382,
    sunCore: 0xffe066,
    sunGlow: 0xfff2a8,
    danger: 0xff3b4e,
  },
];

// Mt. Wipeout: polar ski timberline -> turquoise thermal crevasse -> indigo aurora twilight -> rose-gold alpenglow summit.
const GLACIER_AURORA_STOPS: readonly AtmoStop[] = [
  {
    // Act 1: crisp polar daylight over snow-covered ski slopes.
    p: 0.05,
    skyTop: 0x21558d,
    skyMid: 0x72b9de,
    skyHorizon: 0xffe7ce,
    fog: 0xb4cee4,
    hemiSky: 0xe6f8ff,
    hemiGround: 0x4b647d,
    hemiIntensity: 1.46,
    light: 0xfff0d9,
    lightIntensity: 2.45,
    lightFrom: [-11, 21, 18],
    cloud: 0xf7fcff,
    cloudGlow: 0x8bbcd2,
    sunCore: 0xfff5d4,
    sunGlow: 0xffeec2,
    danger: 0xff3b52,
  },
  {
    // Act 2: steaming turquoise thermal crevasse under cooling arctic skies.
    p: 0.42,
    skyTop: 0x1e4473,
    skyMid: 0x4788b8,
    skyHorizon: 0xbceef0,
    fog: 0x94bed6,
    hemiSky: 0xd8f6ff,
    hemiGround: 0x3b5870,
    hemiIntensity: 1.42,
    light: 0xe8f6ff,
    lightIntensity: 2.38,
    lightFrom: [-3, 18, 19],
    cloud: 0xe3f7fa,
    cloudGlow: 0x6ca4ba,
    sunCore: 0xffe4a0,
    sunGlow: 0xffd0b0,
    danger: 0xff3b52,
  },
  {
    // Act 3: deep indigo polar twilight beneath shimmering emerald-violet aurora curtains.
    p: 0.72,
    skyTop: 0x1b2754,
    skyMid: 0x253a70,
    skyHorizon: 0x7fd1c7,
    fog: 0x496892,
    hemiSky: 0xc8f4f0,
    hemiGround: 0x324066,
    hemiIntensity: 1.44,
    light: 0xdcf4ff,
    lightIntensity: 2.32,
    lightFrom: [5, 16, 19],
    cloud: 0xb9e3e8,
    cloudGlow: 0x527d96,
    sunCore: 0xffc694,
    sunGlow: 0xff9ec2,
    danger: 0xff3b52,
  },
  {
    // Hold aurora twilight right up to the final spire before opening to rose-gold alpenglow.
    p: 0.89,
    skyTop: 0x1b2754,
    skyMid: 0x354375,
    skyHorizon: 0x95d4ce,
    fog: 0x5c7192,
    hemiSky: 0xd4f4f2,
    hemiGround: 0x3a436b,
    hemiIntensity: 1.42,
    light: 0xffe8ea,
    lightIntensity: 2.36,
    lightFrom: [7, 15, 19],
    cloud: 0xd2e4ef,
    cloudGlow: 0x6a7fa3,
    sunCore: 0xffb88c,
    sunGlow: 0xffd0b8,
    danger: 0xff3b52,
  },
  {
    // Summit: blazing rose-gold alpenglow sun crowning the polar indigo horizon.
    p: 1.0,
    skyTop: 0x272a62,
    skyMid: 0xc96b8e,
    skyHorizon: 0xffcca6,
    fog: 0xc99ab2,
    hemiSky: 0xffe4e6,
    hemiGround: 0x4c4066,
    hemiIntensity: 1.4,
    light: 0xffd2be,
    lightIntensity: 2.52,
    lightFrom: [9, 14, 20],
    cloud: 0xffe6e2,
    cloudGlow: 0xd48496,
    sunCore: 0xffc278,
    sunGlow: 0xffe2be,
    danger: 0xff2e4c,
  },
];

// Ground colours per biome: [meadow, alpine crags, high ridge].
const SUNNY_TERRAIN: TerrainPalettes = {
  cliffStyle: 'alpine',
  grassA: [0x9dd84a, 0x97a653, 0xaab6bf],
  grassB: [0x64b648, 0x87954a, 0x98a4ae],
  stone: [0x9c957f, 0x9c957f, 0x8a8e9c],
  trailA: [0xc49f68, 0xb9ae96, 0xc7d3df],
  trailB: [0xb08a55, 0xa29780, 0xdce5ee],
  trailVerge: [0x89a944, 0x909850, 0xb2bec9],
  rockTop: [0xad7858, 0x8b8070, 0x9a99a2],
  rockDeep: [0x543953, 0x4e463d, 0x56555f],
  lip: [0x74b739, 0x7a8a3a, 0xe9eff3],
};

// Mt. Blunder: warm autumn highlands -> dusk slate crags -> frosted storm glacier.
const AUTUMN_STORM_TERRAIN: TerrainPalettes = {
  cliffStyle: 'alpine',
  grassA: [0xc89a3e, 0x9b7e48, 0xa8b4c4],
  grassB: [0x9e6f34, 0x806a42, 0x94a2b4],
  stone: [0x8c8480, 0x7b7d8e, 0x8a90a2],
  trailA: [0xba9060, 0x9f9998, 0xc3d0df],
  trailB: [0xa37a4e, 0x8d8687, 0xd9e4ef],
  trailVerge: [0xb47e36, 0x8c7048, 0xb0bdd0],
  rockTop: [0x8b7e78, 0x737688, 0x8d93a8],
  rockDeep: [0x453b52, 0x3b3d54, 0x474961],
  lip: [0xb56930, 0x86643d, 0xe4eef8],
};

// Mt. Wipeout: crisp polar snow from x = 0 -> turquoise thermal crevasse -> indigo aurora glacier.
const GLACIER_AURORA_TERRAIN: TerrainPalettes = {
  cliffStyle: 'glacier',
  grassA: [0xedf6fc, 0xd8f1fa, 0xe8f3fc],
  grassB: [0xd5e9f5, 0xb6e3f2, 0xcadcf0],
  stone: [0x5c7c99, 0x4da9c9, 0x4b6488],
  trailA: [0xcde4f2, 0xbfe8f2, 0xd4e6f7],
  trailB: [0xe3f2fa, 0xd8f4fa, 0xe8f2fc],
  trailVerge: [0xb4d5e8, 0x8fd6ea, 0xa8c2df],
  rockTop: [0x47627d, 0x4da9c9, 0x3b5375],
  rockDeep: [0x2e4259, 0x26546e, 0x223052],
  lip: [0xf0f8ff, 0x9ce2f2, 0xe6f2ff],
};

// Mt. Sizzle: tropical volcanic lagoon archipelago -> steaming plum-amber caldera spa -> blazing obsidian inferno.
const VOLCANIC_JUNGLE_STOPS: readonly AtmoStop[] = [
  {
    // Act 1: deep tropical lagoon teal sky + humid golden-coral coastal horizon (distinct from Sunny morning!).
    p: 0.05,
    skyTop: 0x087fae,
    skyMid: 0x44c7df,
    skyHorizon: 0xfff5cf,
    fog: 0x82cacc,
    hemiSky: 0xdffcf5,
    hemiGround: 0x524638,
    hemiIntensity: 1.46,
    light: 0xffe8b8,
    lightIntensity: 2.5,
    lightFrom: [-10, 22, 18],
    cloud: 0xfff6e8,
    cloudGlow: 0xa1dae2,
    sunCore: 0xffe05a,
    sunGlow: 0xfff0a0,
    danger: 0xff2f45,
  },
  {
    // Humid green light through the canopy before sunset at the baths.
    p: 0.21,
    skyTop: 0x246c95, skyMid: 0x63b7b0, skyHorizon: 0xffda97, fog: 0x74afa2,
    hemiSky: 0xe1fff0, hemiGround: 0x385445, hemiIntensity: 1.45,
    light: 0xffeeb4, lightIntensity: 2.5, lightFrom: [-6, 20, 18],
    cloud: 0xffe8ce, cloudGlow: 0x90b6ac, sunCore: 0xffe689, sunGlow: 0xffcd84, danger: 0xff2f45,
  },
  {
    // Golden hour at the mineral baths.
    p: 0.42,
    skyTop: 0x68569c,
    skyMid: 0xf09781,
    skyHorizon: 0xffd681,
    fog: 0xb37579,
    hemiSky: 0xffd8bc,
    hemiGround: 0x452b2c,
    hemiIntensity: 1.4,
    light: 0xffcb94,
    lightIntensity: 2.4,
    lightFrom: [-2, 18, 19],
    cloud: 0xffcca0,
    cloudGlow: 0xf58d62,
    sunCore: 0xffb23c,
    sunGlow: 0xffd278,
    danger: 0xff2b42,
  },
  {
    // Act 3: inside the molten caldera amphitheater — obsidian night violet lit from below by lava!
    p: 0.73,
    skyTop: 0x24133d,
    skyMid: 0x602d65,
    skyHorizon: 0xff7040,
    fog: 0x794161,
    hemiSky: 0xffc6b0,
    hemiGround: 0x853039,
    hemiIntensity: 1.4,
    light: 0xffc098,
    lightIntensity: 2.38,
    lightFrom: [6, 16, 19],
    cloud: 0x322036,
    cloudGlow: 0xff5418,
    sunCore: 0xff942e,
    sunGlow: 0xffc462,
    danger: 0xff2440,
  },
  {
    // Summit: blazing molten-gold caldera crown sun erupting above dark volcanic twilight.
    p: 1.0,
    skyTop: 0x20103a,
    skyMid: 0xb64455,
    skyHorizon: 0xffbc42,
    fog: 0xa45356,
    hemiSky: 0xffdcb2,
    hemiGround: 0x893c48,
    hemiIntensity: 1.44,
    light: 0xffd086,
    lightIntensity: 2.55,
    lightFrom: [9, 14, 20],
    cloud: 0x523042,
    cloudGlow: 0xff7826,
    sunCore: 0xffcb3c,
    sunGlow: 0xffea96,
    danger: 0xff223d,
  },
];

const VOLCANIC_JUNGLE_TERRAIN: TerrainPalettes = {
  cliffStyle: 'volcanic',
  grassA: [0x48bd78, 0x8ca999, 0x38323e],
  grassB: [0x1c996b, 0x557975, 0x2b2530],
  stone: [0x786258, 0x4f484e, 0x36303c],
  trailA: [0xf5c479, 0xe6b780, 0x4a3d46],
  trailB: [0xe6a361, 0xc48564, 0x3d323b],
  trailVerge: [0x3d9458, 0x7a503d, 0x663830],
  rockTop: [0x9b6247, 0x6d5361, 0x443551],
  rockDeep: [0x472d32, 0x2a232b, 0x24192f],
  lip: [0x35b86c, 0xfac993, 0xf48040],
};

export const THEMES: Record<LevelVisualTheme, ThemeProfile> = {
  sunny: {
    id: 'sunny',
    snowEverywhere: false,
    coldEverywhere: false,
    ridgeSnow: true,
    auroraSky: false,
    summitSpectacle: 'petals',
    summitCrownStyle: 'snowy',
    borderCairnTones: [0x8d897c, 0x93908c],
    baseCamp: {
      style: 'meadow',
      signTitle: 'BASE CAMP',
      signSub: 'SUNNY FOOTHILLS',
      snowySign: false,
      glowColor: 0xff9e3d,
    },
    terrain: SUNNY_TERRAIN,
    atmosphereStops: SUNNY_STOPS,
    meadow: {
      bladePalette: [0xc1ec52, 0xf6c859, 0xf5dfae],
      baseShade: [0.25, 0.45, 0.3],
      stepBase: 5,
      stepRand: 10,
      minHeight: 0.09,
      heightVariance: 0.28,
      halfCount: 3,
      extendToSummit: false,
    },
    panorama: {
      style: 'sunny',
      flurryOpacity: (climb) =>
        THREE.MathUtils.smoothstep(climb, 0.68, 0.82) * (1 - 0.35 * THREE.MathUtils.smoothstep(climb, 0.94, 1.0)),
      starBoost: () => 0,
    },
    scenery: {
      mossColor: 0x5cad44,
      broadleafPalette: [0x5fae45, 0x6dbb4c, 0x52a23f, 0x7cc251],
      pinePalette: [0x2f7d44, 0x3b8c4a, 0x4b9944],
      alpinePinePalette: [0x2c6a4e, 0x35755a, 0x3d7d55],
      frostedPinePalette: [0x5d8c7c, 0x6b9888, 0x789f8c],
      birchPalette: [0x67b344, 0x7ac24b],
      birchDarkColor: 0x4b8f38,
      alpineBushColor: 0x7d9246,
      alpineRockTone: 0x9a9384,
      alpineTuftColors: [0xa2a851, 0x8f9a48],
      flowerColors: {
        green: 0x54ad42,
        yellow: 0xffd54f,
        cyan: 0x80d8ff,
        fallback: 0x5cb844,
      },
      leafScatterColors: [0x8bbf4a, 0xb7c35c, 0xd6a544],
      twigColor: 0x7a6246,
      fgGrassColor: 0x78b94a,
      fgFernColor: 0x4f9f48,
      fgMeadowLeafColor: 0x63aa48,
      fgMeadowPebbleColor: 0x9b978f,
      fgAlpinePebbleColor: 0x908b80,
      fgAlpineLeafColor: 0x8f944c,
      beehiveFoliage: 'meadow',
      snowTipAlpine: false,
      snowCoveredProps: false,
      exclusiveBackdrop: 'none',
    },
    midground: {
      waterfallKind: 'water',
      treeStyle: 'pine',
      landmarkStyle: 'alpine',
      waterfallTint: 0x6bc7e6,
      snowRoof: false,
      nearTop: [0x5b9a7d, 0x6c7c7a, 0x8c97ad],
      nearLow: [0x4a8370, 0x58666a, 0x77839c],
      farTop: [0x6b9eb0, 0x7c90a4, 0x9ea7be],
      farLow: [0x57879c, 0x677b90, 0x8792aa],
      meadowPineColor: 0x417a69,
      alpinePineColor: 0x4f6d69,
      alpineCragColor: 0x707b82,
      ridgeCragColor: 0x909ab2,
    },
    ambient: {
      particleKind: 'petals',
      windStreakTint: 0xeaf6ff,
      wildlifeKind: 'butterflies',
      birdBaseColor: 0x263244,
      driftMeadowColor: 0xfff6c4,
      driftAlpineColor: 0xd8c882,
      driftRidgeColor: 0xf2f8ff,
      foliageBurstColors: [0x62b348, 0x84c45a, 0x4e9c3b, 0xb7c76a],
    },
  },
  'autumn-storm': {
    id: 'autumn-storm',
    snowEverywhere: false,
    coldEverywhere: false,
    ridgeSnow: true,
    auroraSky: false,
    summitSpectacle: 'lightning',
    summitCrownStyle: 'snowy',
    borderCairnTones: [0x8d897c, 0x93908c],
    baseCamp: {
      style: 'ranger',
      signTitle: 'RANGER POST',
      signSub: 'MT. BLUNDER TRAIL',
      snowySign: false,
      glowColor: 0xffa640,
    },
    terrain: AUTUMN_STORM_TERRAIN,
    atmosphereStops: AUTUMN_STORM_STOPS,
    meadow: {
      bladePalette: [0xdca33c, 0xc97b36, 0xd8c6a2],
      baseShade: [0.25, 0.45, 0.3],
      stepBase: 5,
      stepRand: 10,
      minHeight: 0.09,
      heightVariance: 0.28,
      halfCount: 3,
      extendToSummit: false,
    },
    panorama: {
      style: 'autumn',
      flurryOpacity: (climb) =>
        (THREE.MathUtils.smoothstep(climb, 0.24, 0.42) * 0.48 +
          THREE.MathUtils.smoothstep(climb, 0.52, 0.72) * 0.52) *
        (1 - 0.22 * THREE.MathUtils.smoothstep(climb, 0.95, 1.0)),
      starBoost: () => 0,
    },
    scenery: {
      mossColor: 0x9c7b38,
      broadleafPalette: [0xd98e2b, 0xc8552a, 0xb5342b, 0xe0aa38],
      pinePalette: [0x185255, 0x236869, 0x203d49],
      alpinePinePalette: [0x185255, 0x236869, 0x203d49],
      frostedPinePalette: [0x4c6e92, 0x5a7ba0, 0x6787aa],
      birchPalette: [0xe3a830, 0xd48328],
      birchDarkColor: 0xb86220,
      meadowBushOverride: [0xc96c2c, 0xb8432b, 0xd49635],
      meadowRockTone: 0x847e82,
      alpineBushColor: 0x826c4c,
      alpineRockTone: 0x7d8094,
      meadowTuftColor: 0xc48a34,
      alpineTuftColors: [0x9b7e48, 0x876c44],
      flowerColors: {
        green: 0x9b7232,
        yellow: 0xffb732,
        cyan: 0xe86b3a,
        fallback: 0xc48a34,
      },
      leafScatterColors: [0xd99432, 0xc75b2d, 0xe5b64a],
      twigColor: 0x6b4f33,
      fgGrassColor: 0xc4933f,
      fgFernColor: 0xa9823e,
      fgMeadowLeafColor: 0xb47e36,
      fgMeadowPebbleColor: 0x837d83,
      fgAlpinePebbleColor: 0x757888,
      fgAlpineLeafColor: 0x8c6a3f,
      beehiveFoliage: 'autumn',
      snowTipAlpine: false,
      snowCoveredProps: false,
      exclusiveBackdrop: 'autumn',
    },
    midground: {
      waterfallKind: 'water',
      treeStyle: 'pine',
      landmarkStyle: 'timber',
      waterfallTint: 0x79b8d4,
      snowRoof: false,
      nearTop: [0x527877, 0x586080, 0x656b89],
      nearLow: [0x46354a, 0x353252, 0x43496e],
      farTop: [0x799191, 0x917f94, 0x9091af],
      farLow: [0x534260, 0x403b60, 0x4f567d],
      meadowPineColor: 0xa85230,
      alpinePineColor: 0x2f4666,
      alpineCragColor: 0x5b6078,
      ridgeCragColor: 0x737c9b,
    },
    ambient: {
      particleKind: 'autumn-leaves',
      windStreakTint: 0xeaf6ff,
      wildlifeKind: 'butterflies',
      birdBaseColor: 0x263244,
      driftMeadowColor: 0xf0b45a,
      driftAlpineColor: 0xc9864c,
      driftRidgeColor: 0xf2f8ff,
      foliageBurstColors: [0xd98e2b, 0xc8552a, 0xe0aa38, 0xb5422b],
    },
  },
  'glacier-aurora': {
    id: 'glacier-aurora',
    snowEverywhere: true,
    coldEverywhere: true,
    ridgeSnow: true,
    auroraSky: true,
    summitSpectacle: 'aurora',
    summitCrownStyle: 'snowy',
    borderCairnTones: [0x8d897c, 0x93908c],
    baseCamp: {
      style: 'lodge',
      signTitle: 'HIGH LODGE',
      signSub: 'MT. WIPEOUT RUN',
      snowySign: true,
      glowColor: 0xffa854,
    },
    terrain: GLACIER_AURORA_TERRAIN,
    atmosphereStops: GLACIER_AURORA_STOPS,
    meadow: {
      bladePalette: [0x9dd8ea, 0xbfeef7, 0xa8dcf2],
      baseShade: [0.48, 0.62, 0.72],
      stepBase: 11,
      stepRand: 16,
      minHeight: 0.07,
      heightVariance: 0.19,
      halfCount: 2,
      extendToSummit: true,
    },
    panorama: {
      style: 'glacier',
      flurryOpacity: (climb) => 0.26 + 0.44 * THREE.MathUtils.smoothstep(climb, 0.25, 0.78),
      starBoost: (climb) => THREE.MathUtils.smoothstep(climb, 0.42, 0.82) * 0.72,
    },
    scenery: {
      mossColor: 0x5cad44,
      broadleafPalette: [0x5fae45, 0x6dbb4c, 0x52a23f, 0x7cc251],
      pinePalette: [0x1f6270, 0x267482, 0x1a5364],
      alpinePinePalette: [0x1f6270, 0x267482, 0x1a5364],
      frostedPinePalette: [0x3d8292, 0x4c93a3, 0x5ba0ae],
      birchPalette: [0x67b344, 0x7ac24b],
      birchDarkColor: 0x4b8f38,
      alpineBushColor: 0x7d9246,
      alpineRockTone: 0x9a9384,
      alpineTuftColors: [0xa2a851, 0x8f9a48],
      flowerColors: {
        green: 0x54ad42,
        yellow: 0xffd54f,
        cyan: 0x80d8ff,
        fallback: 0x5cb844,
      },
      leafScatterColors: [0x8bbf4a, 0xb7c35c, 0xd6a544],
      twigColor: 0x7a6246,
      fgGrassColor: 0x78b94a,
      fgFernColor: 0x4f9f48,
      fgMeadowLeafColor: 0x63aa48,
      fgMeadowPebbleColor: 0x9b978f,
      fgAlpinePebbleColor: 0x908b80,
      fgAlpineLeafColor: 0x8f944c,
      beehiveFoliage: 'frost',
      snowTipAlpine: true,
      snowCoveredProps: true,
      exclusiveBackdrop: 'glacier',
    },
    midground: {
      waterfallKind: 'water',
      treeStyle: 'pine',
      landmarkStyle: 'glacier',
      waterfallTint: 0x62d6f0,
      snowRoof: true,
      nearTop: [0x68abc4, 0x4a92ae, 0x506aa3],
      nearLow: [0x356482, 0x285678, 0x2e3f6e],
      farTop: [0x86c6da, 0x66a8c4, 0x667fb3],
      farLow: [0x4c809e, 0x3a6c90, 0x3d5182],
      meadowPineColor: 0x1e5c6e,
      alpinePineColor: 0x2f7185,
      alpineCragColor: 0x5c96b2,
      ridgeCragColor: 0x7bb4cf,
    },
    ambient: {
      particleKind: 'snow-motes',
      windStreakTint: 0xeaf6ff,
      wildlifeKind: 'none',
      birdBaseColor: 0xdcf4ff,
      driftMeadowColor: 0xf2f8ff,
      driftAlpineColor: 0xf2f8ff,
      driftRidgeColor: 0xf2f8ff,
      foliageBurstColors: [0xbef2ff, 0xe8f9ff, 0x7fd4ee, 0xffffff],
    },
  },
  'volcanic-jungle': {
    id: 'volcanic-jungle',
    snowEverywhere: false,
    coldEverywhere: false,
    ridgeSnow: false,
    auroraSky: false,
    summitSpectacle: 'volcano',
    summitCrownStyle: 'volcanic',
    borderCairnTones: [0x4b424c, 0x38303b],
    baseCamp: {
      style: 'cabana',
      signTitle: 'BASE CABANA',
      signSub: 'MT. SIZZLE CALDERA',
      snowySign: false,
      glowColor: 0xff7824,
    },
    terrain: VOLCANIC_JUNGLE_TERRAIN,
    atmosphereStops: VOLCANIC_JUNGLE_STOPS,
    meadow: {
      bladePalette: [0x39c472, 0x8c6348, 0xc75a2c],
      baseShade: [0.22, 0.42, 0.28],
      stepBase: 5,
      stepRand: 9,
      minHeight: 0.1,
      heightVariance: 0.3,
      halfCount: 3,
      extendToSummit: false,
    },
    panorama: {
      style: 'volcanic',
      flurryOpacity: (climb) =>
        THREE.MathUtils.smoothstep(climb, 0.45, 0.8) * 0.32,
      starBoost: (climb) => THREE.MathUtils.smoothstep(climb, 0.68, 0.96) * 0.55,
    },
    scenery: {
      mossColor: 0x2c9c5e,
      broadleafPalette: [0x249c62, 0x32b56e, 0x1d7d52, 0x48c468],
      pinePalette: [0x1c7554, 0x248a5e, 0x2fa066],
      alpinePinePalette: [0x4a4146, 0x5c4a46, 0x3f383d],
      frostedPinePalette: [0x453b42, 0x524144, 0x382f38],
      birchPalette: [0x35b36a, 0x49c46e],
      birchDarkColor: 0x1f7a4c,
      meadowBushOverride: [0x269e62, 0x3cc26e, 0x1e8050],
      meadowRockTone: 0x6e5c56,
      alpineBushColor: 0x6b4b3d,
      alpineRockTone: 0x4c444c,
      meadowTuftColor: 0x34b068,
      alpineTuftColors: [0x78503e, 0x5e433c],
      flowerColors: {
        green: 0x2ea663,
        yellow: 0xffa62b,
        cyan: 0xff5a6e,
        fallback: 0x35b86c,
      },
      leafScatterColors: [0x32ad66, 0xd68c32, 0xc44c2b],
      twigColor: 0x5e4232,
      fgGrassColor: 0x32b068,
      fgFernColor: 0x1f8a54,
      fgMeadowLeafColor: 0x2ea663,
      fgMeadowPebbleColor: 0x6b5c58,
      fgAlpinePebbleColor: 0x4c454c,
      fgAlpineLeafColor: 0x734a3a,
      beehiveFoliage: 'meadow',
      snowTipAlpine: false,
      snowCoveredProps: false,
      exclusiveBackdrop: 'volcanic',
    },
    midground: {
      waterfallKind: 'lava',
      treeStyle: 'palm',
      landmarkStyle: 'volcanic',
      waterfallTint: 0xff621a,
      snowRoof: false,
      nearTop: [0x1c6858, 0x3d2a38, 0x2c1e2e],
      nearLow: [0x124742, 0x261a26, 0x1b1120],
      farTop: [0x267570, 0x543440, 0x3f2234],
      farLow: [0x185256, 0x36202c, 0x281424],
      meadowPineColor: 0x175a48,
      alpinePineColor: 0x3d2f38,
      alpineCragColor: 0x45313c,
      ridgeCragColor: 0x342130,
    },
    ambient: {
      particleKind: 'embers',
      windStreakTint: 0xffc896,
      wildlifeKind: 'fireflies',
      birdBaseColor: 0x2f222a,
      driftMeadowColor: 0xd8ff96,
      driftAlpineColor: 0xff9b42,
      driftRidgeColor: 0xff6229,
      foliageBurstColors: [0x2ea663, 0x48c468, 0x1f8554, 0xff9b42],
    },
  },
  'desert-mirage': {
    id: 'desert-mirage',
    snowEverywhere: false,
    coldEverywhere: false,
    ridgeSnow: false,
    auroraSky: false,
    summitSpectacle: 'solar',
    summitCrownStyle: 'desert',
    borderCairnTones: [0xc27b48, 0xd4965b],
    baseCamp: {
      style: 'oasis',
      signTitle: 'OASIS CAMP',
      signSub: 'MT. MIRAGE DUNES',
      snowySign: false,
      glowColor: 0xffc14d,
    },
    terrain: {
      cliffStyle: 'desert',
      grassA: [0xd9a25f, 0xc88248, 0xe0b268],
      grassB: [0xe6b570, 0xd49154, 0xebd08c],
      stone: [0xb87644, 0xa26038, 0xc89054],
      trailA: [0xf2ce8d, 0xa49bb5, 0xffe7b0],
      trailB: [0xdeb472, 0x757290, 0xe1b68b],
      trailVerge: [0xc48c50, 0xb07240, 0xd4a05e],
      rockTop: [0xbf6e40, 0x635581, 0xe6bc88],
      rockDeep: [0x7c3f28, 0x282748, 0x925479],
      lip: [0xebbd74, 0xd48e50, 0xf2cd86],
    },
    atmosphereStops: [
      {
        p: 0.25,
        skyTop: 0x147bcf,
        skyMid: 0x75ddee,
        skyHorizon: 0xffedbb,
        fog: 0xffecc6,
        hemiSky: 0xfff2d8,
        hemiGround: 0x9c6742,
        hemiIntensity: 1.48,
        light: 0xffe8bd,
        lightIntensity: 2.55,
        lightFrom: [-10, 22, 18],
        cloud: 0xfff8e8,
        cloudGlow: 0xd9a878,
        sunCore: 0xfff0a4,
        sunGlow: 0xfff6ca,
        danger: 0xe62b3c,
      },
      {
        p: 0.34,
        skyTop: 0x191735,
        skyMid: 0x524570,
        skyHorizon: 0xad6767,
        fog: 0x423763,
        hemiSky: 0xaacaff,
        hemiGround: 0x675884,
        hemiIntensity: 1.44,
        light: 0xffdda6,
        lightIntensity: 2.04,
        lightFrom: [-2, 20, 19],
        cloud: 0xfff0d6,
        cloudGlow: 0xd48d60,
        sunCore: 0xffda64,
        sunGlow: 0xffe99a,
        danger: 0xe6253c,
      },
      {
        p: 0.61,
        skyTop: 0x191735,
        skyMid: 0x524570,
        skyHorizon: 0xad6767,
        fog: 0x423763,
        hemiSky: 0xaacaff,
        hemiGround: 0x675884,
        hemiIntensity: 1.44,
        light: 0xffdda6,
        lightIntensity: 2.04,
        lightFrom: [-2, 20, 19],
        cloud: 0xfff0d6,
        cloudGlow: 0xd48d60,
        sunCore: 0xffda64,
        sunGlow: 0xffe99a,
        danger: 0xe6253c,
      },
      {
        p: 0.70,
        skyTop: 0x7455aa,
        skyMid: 0xff9991,
        skyHorizon: 0xffcc78,
        fog: 0xdda286,
        hemiSky: 0xffe3c8,
        hemiGround: 0x784438,
        hemiIntensity: 1.4,
        light: 0xffcf94,
        lightIntensity: 2.48,
        lightFrom: [6, 16, 20],
        cloud: 0xffe8d2,
        cloudGlow: 0xd67c5c,
        sunCore: 0xffbe3e,
        sunGlow: 0xffde88,
        danger: 0xd91a3c,
      },
      {
        p: 0.94,
        skyTop: 0x171342,
        skyMid: 0x643988,
        skyHorizon: 0xf39284,
        fog: 0x9667b2,
        hemiSky: 0xffecd2,
        hemiGround: 0x824c38,
        hemiIntensity: 1.42,
        light: 0xffdc96,
        lightIntensity: 2.6,
        lightFrom: [9, 14, 20],
        cloud: 0xd297cd,
        cloudGlow: 0x8150a5,
        sunCore: 0xffe86e,
        sunGlow: 0xfff2a8,
        danger: 0xd91238,
      },
    ],
    meadow: {
      bladePalette: [0xcfa054, 0xb88644, 0xdcb464],
      baseShade: [0.58, 0.42, 0.24],
      stepBase: 14,
      stepRand: 18,
      minHeight: 0.06,
      heightVariance: 0.16,
      halfCount: 2,
      extendToSummit: false,
    },
    panorama: {
      style: 'desert',
      flurryOpacity: () => 0,
      starBoost: (climb) => THREE.MathUtils.smoothstep(climb, 0.72, 0.98) * 0.45,
    },
    scenery: {
      mossColor: 0x76964e,
      broadleafPalette: [0x6e8f48, 0x7fa052, 0x5c7c3f, 0x8ca85a],
      pinePalette: [0x587a42, 0x698c4e, 0x4c6b39],
      alpinePinePalette: [0x6b7c46, 0x7b8a50, 0x5c6d3e],
      frostedPinePalette: [0x828e58, 0x909a62, 0x727e4c],
      birchPalette: [0x78984e, 0x8aa858],
      birchDarkColor: 0x5a753d,
      meadowBushOverride: [0x7a9648, 0x96a652, 0x6c8240],
      meadowRockTone: 0xc27848,
      alpineBushColor: 0x9c8b4c,
      alpineRockTone: 0xb2663c,
      meadowTuftColor: 0xc49c54,
      alpineTuftColors: [0xc2924c, 0xa87a40],
      flowerColors: {
        green: 0x6f9448,
        yellow: 0xffcf48,
        cyan: 0xff8c42,
        fallback: 0x8ca650,
      },
      leafScatterColors: [0xd6a456, 0xc27c42, 0xe8bf6e],
      twigColor: 0x8a5b38,
      fgGrassColor: 0xc79d52,
      fgFernColor: 0x759246,
      fgMeadowLeafColor: 0xd4a458,
      fgMeadowPebbleColor: 0xb87446,
      fgAlpinePebbleColor: 0xa6623a,
      fgAlpineLeafColor: 0xc98a4a,
      beehiveFoliage: 'autumn',
      snowTipAlpine: false,
      snowCoveredProps: false,
      exclusiveBackdrop: 'desert',
    },
    midground: {
      waterfallKind: 'water',
      treeStyle: 'butte',
      landmarkStyle: 'desert',
      waterfallTint: 0x72c8d8,
      snowRoof: false,
      nearTop: [0xc87d4b, 0xb5663e, 0xcf8c4e],
      nearLow: [0x945234, 0x82422c, 0x9c5e36],
      farTop: [0xd99b68, 0xc97f54, 0xe0a668],
      farLow: [0xa96b48, 0x96563c, 0xb0754a],
      meadowPineColor: 0x6c8a48,
      alpinePineColor: 0x8c7b48,
      alpineCragColor: 0xb56a3e,
      ridgeCragColor: 0xc9864c,
    },
    ambient: {
      particleKind: 'sand-motes',
      windStreakTint: 0xffe4a8,
      wildlifeKind: 'none',
      birdBaseColor: 0x3b2620,
      driftMeadowColor: 0xf4cf84,
      driftAlpineColor: 0xeba960,
      driftRidgeColor: 0xffe094,
      foliageBurstColors: [0xd9a85a, 0xc98448, 0xffe094, 0x6f9448],
    },
  },
  celestial: {
    id: 'celestial',
    snowEverywhere: false,
    coldEverywhere: false,
    ridgeSnow: false,
    auroraSky: true,
    summitSpectacle: 'grandFinale',
    summitCrownStyle: 'celestial',
    borderCairnTones: [0xe6d9b8, 0xf2ca52],
    baseCamp: {
      style: 'celestial',
      signTitle: 'HEAVEN HR',
      signSub: 'SKY CAMPUS · FLOOR 99',
      snowySign: false,
      glowColor: 0xffe47a,
    },
    terrain: {
      cliffStyle: 'celestial',
      grassA: [0xf7f2e6, 0xebedf7, 0xfff8e2],
      grassB: [0xefe7d4, 0xdfe4f5, 0xf7e7be],
      stone: [0xd8cfae, 0xc4cbe0, 0xe8d08e],
      trailA: [0xfffdf5, 0xf4f7ff, 0xfff7d6],
      trailB: [0xefe3c2, 0xdce4f5, 0xf5dc96],
      trailVerge: [0xe6c873, 0xc8b4e6, 0xf2c952],
      rockTop: [0xe6dfd0, 0xcfd6ec, 0xf0deb0],
      rockDeep: [0x9ea8c4, 0x7d88b0, 0xb89c68],
      lip: [0xf2c952, 0xe8cc78, 0xffe16e],
    },
    atmosphereStops: [
      {
        p: 0.05,
        skyTop: 0x3b86e6,
        skyMid: 0x9cd2ff,
        skyHorizon: 0xfff6dc,
        fog: 0xe6f2ff,
        hemiSky: 0xfffcf2,
        hemiGround: 0xb8c2dc,
        hemiIntensity: 1.52,
        light: 0xfff4d6,
        lightIntensity: 2.55,
        lightFrom: [-8, 22, 18],
        cloud: 0xffffff,
        cloudGlow: 0xffe8b0,
        sunCore: 0xfff5a8,
        sunGlow: 0xfff9d4,
        danger: 0xe6233c,
      },
      {
        p: 0.42,
        skyTop: 0x1e3882,
        skyMid: 0x4b68bd,
        skyHorizon: 0xcedeff,
        fog: 0xb4ccf5,
        hemiSky: 0xe6f0ff,
        hemiGround: 0x7b88b8,
        hemiIntensity: 1.44,
        light: 0xffe8c2,
        lightIntensity: 2.48,
        lightFrom: [0, 20, 19],
        cloud: 0xf4f7ff,
        cloudGlow: 0xc2d8ff,
        sunCore: 0xffe878,
        sunGlow: 0xfff2b2,
        danger: 0xff2846,
      },
      {
        p: 0.74,
        skyTop: 0x161f52,
        skyMid: 0x3c408c,
        skyHorizon: 0xd9a878,
        fog: 0x9690c2,
        hemiSky: 0xdce6ff,
        hemiGround: 0x6b6a94,
        hemiIntensity: 1.38,
        light: 0xffdc9a,
        lightIntensity: 2.52,
        lightFrom: [6, 17, 20],
        cloud: 0xf2ebff,
        cloudGlow: 0xffc688,
        sunCore: 0xffd24a,
        sunGlow: 0xffe994,
        danger: 0xff2142,
      },
      {
        p: 1.0,
        skyTop: 0x262968,
        skyMid: 0xffa84c,
        skyHorizon: 0xfff2a8,
        fog: 0xf5d69a,
        hemiSky: 0xfff7dc,
        hemiGround: 0xa68c64,
        hemiIntensity: 1.56,
        light: 0xfff0b2,
        lightIntensity: 2.75,
        lightFrom: [10, 14, 20],
        cloud: 0xfffaf0,
        cloudGlow: 0xffdb7a,
        sunCore: 0xfff6a8,
        sunGlow: 0xffffd6,
        danger: 0xe61436,
      },
    ],
    meadow: {
      bladePalette: [0xfff8e2, 0xe8edff, 0xffe896],
      baseShade: [0.82, 0.8, 0.72],
      stepBase: 20,
      stepRand: 24,
      minHeight: 0.04,
      heightVariance: 0.1,
      halfCount: 1,
      extendToSummit: false,
    },
    panorama: {
      style: 'celestial',
      flurryOpacity: () => 0,
      starBoost: (climb) => THREE.MathUtils.smoothstep(climb, 0.25, 0.72) * 0.78,
    },
    scenery: {
      mossColor: 0xe6c873,
      broadleafPalette: [0xf7f2e6, 0xffe89c, 0xdce6ff, 0xfffdf5],
      pinePalette: [0xe6dfd0, 0xdce4f5, 0xf2d27a],
      alpinePinePalette: [0xd4dcf2, 0xe6e8f8, 0xf2c952],
      frostedPinePalette: [0xfff8e6, 0xe6eeff, 0xffe07d],
      birchPalette: [0xfffdf5, 0xf2d27a],
      birchDarkColor: 0xc2b294,
      meadowBushOverride: [0xfffaf0, 0xebeffa, 0xfff0c2],
      meadowRockTone: 0xe8e0ce,
      alpineBushColor: 0xdce4f5,
      alpineRockTone: 0xd4daf0,
      meadowTuftColor: 0xf2d27a,
      alpineTuftColors: [0xdce4f5, 0xf2d27a],
      flowerColors: {
        green: 0xf2d27a,
        yellow: 0xffe46b,
        cyan: 0x72e8ff,
        fallback: 0xfff4d0,
      },
      leafScatterColors: [0xffe47a, 0xfff8e2, 0xa8e8ff],
      twigColor: 0xc9a85c,
      fgGrassColor: 0xf2dc94,
      fgFernColor: 0xdce4f5,
      fgMeadowLeafColor: 0xffe47a,
      fgMeadowPebbleColor: 0xe8e0ce,
      fgAlpinePebbleColor: 0xd4daf0,
      fgAlpineLeafColor: 0xffe47a,
      beehiveFoliage: 'meadow',
      snowTipAlpine: false,
      snowCoveredProps: false,
      exclusiveBackdrop: 'celestial',
    },
    midground: {
      waterfallKind: 'water',
      treeStyle: 'none',
      landmarkStyle: 'celestial',
      waterfallTint: 0x9ce8ff,
      snowRoof: false,
      nearTop: [0xf2ece0, 0xd8dff2, 0xf7e4b0],
      nearLow: [0xbec6de, 0x9aa6cc, 0xd4b678],
      farTop: [0xf7f4eb, 0xe0e6fa, 0xfff0c4],
      farLow: [0xc8d2eb, 0xa8b4db, 0xe0c488],
      meadowPineColor: 0xe6dfd0,
      alpinePineColor: 0xd4daf0,
      alpineCragColor: 0xd8dff2,
      ridgeCragColor: 0xf2d27a,
    },
    ambient: {
      particleKind: 'sand-motes',
      windStreakTint: 0xfff2b8,
      wildlifeKind: 'none',
      birdBaseColor: 0xfff8e2,
      driftMeadowColor: 0xfff0a8,
      driftAlpineColor: 0x9eeeff,
      driftRidgeColor: 0xffe066,
      foliageBurstColors: [0xffe47a, 0xfffaf0, 0x8ef2ff, 0xf2c952],
    },
  },
};

export function getTheme(theme?: LevelVisualTheme): ThemeProfile {
  return (theme ? THEMES[theme] : undefined) ?? THEMES.sunny;
}

export { resolveTheme } from './custom-theme';

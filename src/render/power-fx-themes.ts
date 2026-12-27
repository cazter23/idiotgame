import type { PowerFxId } from '../sim/citations';

export interface PowerFxPillarRecipe {
  rock: number;
  rockEmissive: number;
  cap: number;
  capEmissive: number;
  /** Optional accent color for decorative cap chips/trim (e.g. sakura blossoms or comic pop trim). */
  capAccent?: number;
  ghost: number;
  pebble: number;
  dust: number;
  chips: readonly [number, number];
}

export interface PowerFxNimbusRecipe {
  cloud: number;
  cloudEmissive: number;
  under: number;
  underEmissive: number;
  halo: number;
  haloEmissive: number;
  puff: number;
  ring: number;
}

export interface PowerFxBoulderRecipe {
  stone: number;
  stoneEmissive: number;
  halo: number;
  haloEmissive: number;
  impactRing: number;
  impactChips: readonly [number, number];
  impactDust: number;
}

export interface PowerFxRecipe {
  id: PowerFxId;
  /** Ribbon streak colors cycled across a Gust cast. */
  gustStreaks: readonly number[];
  /** Extra floating chips/petals/embers emitted on Gust (empty for classic). */
  gustChips: readonly number[];
  /** Number of accent chips emitted on each Gust cast (0 for classic). */
  gustChipCount: number;
  /** Soft gust puff color used for themed gusts and previews. */
  gustPuff: number;
  /** Earth pillar override; null preserves classic biome-matched stone & cap. */
  pillar: PowerFxPillarRecipe | null;
  /** Nimbus Cloud palette. */
  nimbus: PowerFxNimbusRecipe;
  /** God Sky Boulder palette (natural mountain boulders remain untouched). */
  boulder: PowerFxBoulderRecipe;
  /** 3-color synergy spark / confetti palette. */
  synergy: readonly [number, number, number];
  /** Celebration / stage sparkle palette. */
  sparkles: readonly number[];
}

export const POWER_FX_RECIPES: Record<PowerFxId, PowerFxRecipe> = {
  classic: {
    id: 'classic',
    gustStreaks: [0xeaffff],
    gustChips: [],
    gustChipCount: 0,
    gustPuff: 0xfff8dc,
    pillar: null,
    nimbus: {
      cloud: 0xfffbf0,
      cloudEmissive: 0x26241c,
      under: 0xdbe8f5,
      underEmissive: 0x16202e,
      halo: 0xffd966,
      haloEmissive: 0xd99b1a,
      puff: 0xfffbf0,
      ring: 0xffdf70,
    },
    boulder: {
      stone: 0x9aa4c2,
      stoneEmissive: 0x2a2410,
      halo: 0xfff3a0,
      haloEmissive: 0xffd84a,
      impactRing: 0x995a39,
      impactChips: [0xe2a760, 0x995a39],
      impactDust: 0xd9c8aa,
    },
    synergy: [0xffe356, 0xfffbf0, 0x5ef2ff],
    sparkles: [0xffe36a, 0xfff6c2, 0xffc532],
  },
  sakura: {
    id: 'sakura',
    gustStreaks: [0xff9ec4, 0xffe6f0, 0xffb3d1],
    gustChips: [0xff9ec4, 0xffe6f0, 0xff8fb8],
    gustChipCount: 6,
    gustPuff: 0xffe6f0,
    pillar: {
      rock: 0xc9c2b8,
      rockEmissive: 0x0a0808,
      cap: 0x6d9b65,
      capEmissive: 0x101c0e,
      capAccent: 0xff8fb8,
      ghost: 0xff9ec4,
      pebble: 0xb3aaa0,
      dust: 0xffe6f0,
      chips: [0xff8fb8, 0x6d9b65],
    },
    nimbus: {
      cloud: 0xfff0f6,
      cloudEmissive: 0x2b1721,
      under: 0xf2c4d8,
      underEmissive: 0x2a1420,
      halo: 0xff7db2,
      haloEmissive: 0xd94382,
      puff: 0xfff0f6,
      ring: 0xff7db2,
    },
    boulder: {
      stone: 0xd4c9c3,
      stoneEmissive: 0x29151e,
      halo: 0xff8fb8,
      haloEmissive: 0xe85692,
      impactRing: 0xff8fb8,
      impactChips: [0xff9ec4, 0xd4c9c3],
      impactDust: 0xffe6f0,
    },
    synergy: [0xff8fb8, 0xfff5eb, 0x6d9b65],
    sparkles: [0xff9ec4, 0xffe6f0, 0x89c47f],
  },
  aurora: {
    id: 'aurora',
    gustStreaks: [0x56f0c8, 0x66d9ff, 0xb07dff],
    gustChips: [0x56f0c8, 0x66d9ff, 0xb07dff],
    gustChipCount: 5,
    gustPuff: 0xdafbff,
    pillar: {
      rock: 0x4b6fa8,
      rockEmissive: 0x0c1e38,
      cap: 0x7ff7da,
      capEmissive: 0x1c6656,
      ghost: 0x56f0c8,
      pebble: 0x3b588c,
      dust: 0xdafbff,
      chips: [0x56f0c8, 0xb07dff],
    },
    nimbus: {
      cloud: 0xebfbff,
      cloudEmissive: 0x142c38,
      under: 0x8b7be0,
      underEmissive: 0x241a4d,
      halo: 0x56f0c8,
      haloEmissive: 0x1cb892,
      puff: 0xebfbff,
      ring: 0x56f0c8,
    },
    boulder: {
      stone: 0x74a9e8,
      stoneEmissive: 0x163359,
      halo: 0x56f0c8,
      haloEmissive: 0x1ec79e,
      impactRing: 0x56f0c8,
      impactChips: [0x66d9ff, 0xb07dff],
      impactDust: 0xdafbff,
    },
    synergy: [0x56f0c8, 0x66d9ff, 0xb07dff],
    sparkles: [0x56f0c8, 0x66d9ff, 0xb07dff],
  },
  volcanic: {
    id: 'volcanic',
    gustStreaks: [0xff6a2b, 0xffd24a, 0xff8c2b],
    gustChips: [0xff6a2b, 0xffd24a, 0x4a3b47],
    gustChipCount: 6,
    gustPuff: 0x4a3b47,
    pillar: {
      rock: 0x2e2633,
      rockEmissive: 0x260c05,
      cap: 0xff6a2b,
      capEmissive: 0x8f2906,
      capAccent: 0xffd24a,
      ghost: 0xff8e2b,
      pebble: 0x3d2c38,
      dust: 0x4a3b47,
      chips: [0xff6a2b, 0xffd24a],
    },
    nimbus: {
      cloud: 0x4a3e4d,
      cloudEmissive: 0x1c1218,
      under: 0xa83b1c,
      underEmissive: 0x611906,
      halo: 0xff8e2b,
      haloEmissive: 0xd9470b,
      puff: 0x4a3e4d,
      ring: 0xff6a2b,
    },
    boulder: {
      stone: 0x382c38,
      stoneEmissive: 0x521706,
      halo: 0xff6a2b,
      haloEmissive: 0xe6450a,
      impactRing: 0xff6a2b,
      impactChips: [0xff6a2b, 0xffd24a],
      impactDust: 0x4a3b47,
    },
    synergy: [0xff6a2b, 0xd92626, 0xffd24a],
    sparkles: [0xff6a2b, 0xffd24a, 0xff451a],
  },
  inkpop: {
    id: 'inkpop',
    gustStreaks: [0x26d6f5, 0xff42a1, 0xffe135],
    gustChips: [0x26d6f5, 0xff42a1, 0xffe135],
    gustChipCount: 5,
    gustPuff: 0xffffff,
    pillar: {
      rock: 0xedf2f7,
      rockEmissive: 0x0c1018,
      cap: 0x26d6f5,
      capEmissive: 0x0c4e61,
      capAccent: 0xff42a1,
      ghost: 0xffe135,
      pebble: 0x262b44,
      dust: 0xffffff,
      chips: [0x26d6f5, 0xff42a1],
    },
    nimbus: {
      cloud: 0xffffff,
      cloudEmissive: 0x1c222e,
      under: 0x62e0ff,
      underEmissive: 0x0e475e,
      halo: 0xff42a1,
      haloEmissive: 0xc91873,
      puff: 0xffffff,
      ring: 0xff42a1,
    },
    boulder: {
      stone: 0x262b44,
      stoneEmissive: 0x0d1833,
      halo: 0x26d6f5,
      haloEmissive: 0x0aa8cc,
      impactRing: 0xff42a1,
      impactChips: [0x26d6f5, 0xffe135],
      impactDust: 0xffffff,
    },
    synergy: [0x26d6f5, 0xff42a1, 0xffe135],
    sparkles: [0x26d6f5, 0xff42a1, 0xffe135],
  },
  bureaucracy: {
    id: 'bureaucracy',
    gustStreaks: [0xf5e6b3, 0xe84438, 0x2f4570],
    gustChips: [0xf5e6b3, 0xe84438, 0x2f4570],
    gustChipCount: 6,
    gustPuff: 0xf5e6b3,
    pillar: {
      rock: 0xf5e6b3,
      rockEmissive: 0x352a12,
      cap: 0x2f4570,
      capEmissive: 0x0d1830,
      capAccent: 0xe84438,
      ghost: 0xf5e6b3,
      pebble: 0xd9c58e,
      dust: 0xf5e6b3,
      chips: [0xe84438, 0x2f4570],
    },
    nimbus: {
      cloud: 0xf5e6b3,
      cloudEmissive: 0x302612,
      under: 0x2f4570,
      underEmissive: 0x0a1430,
      halo: 0xf2d07a,
      haloEmissive: 0xb88a1a,
      puff: 0xf5e6b3,
      ring: 0xe84438,
    },
    boulder: {
      stone: 0xf5e6b3,
      stoneEmissive: 0x2e2410,
      halo: 0xf2d07a,
      haloEmissive: 0xd99b1a,
      impactRing: 0xe84438,
      impactChips: [0xf5e6b3, 0xe84438],
      impactDust: 0xf5e6b3,
    },
    synergy: [0xf5e6b3, 0x2f4570, 0xe84438],
    sparkles: [0xf5e6b3, 0xe84438, 0x2f4570],
  },
};

export function getPowerFxRecipe(id: PowerFxId): PowerFxRecipe {
  return POWER_FX_RECIPES[id] ?? POWER_FX_RECIPES.classic;
}

import * as THREE from 'three';
import type { BiomeRanges, CustomLookDef, LevelVisualTheme } from '../sim/level';
import { resolveTheme } from './themes';

// A mountain's three visual looks, by sim x:
//   meadow   x < alpineX    lush grass, flowers, broadleaf trees and pines
//   alpine   up to ridgeX   dry olive grass and stone, sparse wind-bent pines, rock outcrops
//   ridge    beyond         pale frosted rock, snow patches, bare windswept trees

/** Half the default width (px) of the blend between two biomes. */
const BIOME_BLEND = 240;

const DEFAULT_BIOME_RANGES: Readonly<BiomeRanges> = {
  alpineX: 2400,
  ridgeX: 4800,
  blend: BIOME_BLEND,
};

export type Biome = 'meadow' | 'alpine' | 'ridge';

const DECOR_INK: Record<Biome, number> = {
  meadow: 0x203a34,
  alpine: 0x2e353b,
  ridge: 0x3e4c63,
};

/** Softer biome-tinted outline colour for background scenery so Gary pops in #1b1d2b ink. */
export function biomeInk(biome: Biome): number {
  return DECOR_INK[biome];
}

/** One colour per biome. */
export type BiomePalette = readonly [meadow: number, alpine: number, ridge: number];

const ca = new THREE.Color();
const cb = new THREE.Color();
const cc = new THREE.Color();

/** Level-specific biome boundary helper so every mountain can place its own alpine and ridge transitions. */
export class BiomeMap {
  readonly alpineX: number;
  readonly ridgeX: number;
  readonly blend: number;
  readonly theme: LevelVisualTheme;
  readonly themeOverrides?: CustomLookDef;

  constructor(
    ranges: BiomeRanges = DEFAULT_BIOME_RANGES,
    theme: LevelVisualTheme = 'sunny',
    themeOverrides?: CustomLookDef,
  ) {
    this.alpineX = ranges.alpineX;
    this.ridgeX = ranges.ridgeX;
    this.blend = ranges.blend ?? BIOME_BLEND;
    this.theme = theme;
    this.themeOverrides = themeOverrides;
  }

  at(x: number): Biome {
    return x < this.alpineX ? 'meadow' : x < this.ridgeX ? 'alpine' : 'ridge';
  }

  /** How far into the alpine and ridge looks x is (0..1 each), easing across the borders. */
  blendAt(x: number) {
    return {
      alpine: THREE.MathUtils.smoothstep(x, this.alpineX - this.blend, this.alpineX + this.blend),
      ridge: THREE.MathUtils.smoothstep(x, this.ridgeX - this.blend, this.ridgeX + this.blend),
    };
  }

  /** The palette's colour at x, blended across biome borders. */
  color(x: number, palette: BiomePalette, out: THREE.Color) {
    const { alpine, ridge } = this.blendAt(x);
    ca.setHex(palette[0]);
    cb.setHex(palette[1]);
    cc.setHex(palette[2]);
    return out.copy(ca).lerp(cb, alpine).lerp(cc, ridge);
  }

  isSnowy(x: number) {
    const profile = resolveTheme(this.theme, this.themeOverrides);
    if (!profile.ridgeSnow && !profile.snowEverywhere) return false;
    return profile.snowEverywhere || x >= this.ridgeX - this.blend;
  }

  isCold(x: number) {
    const profile = resolveTheme(this.theme, this.themeOverrides);
    if (!profile.ridgeSnow && !profile.coldEverywhere) return false;
    return profile.coldEverywhere || x >= this.ridgeX - 150;
  }
}

export const DEFAULT_BIOME_MAP = new BiomeMap(DEFAULT_BIOME_RANGES);

/** Smooth deterministic 2D value noise in 0..1, for patchy ground (snow, stone) that's the same every run. */
export function patchNoise(x: number, y: number) {
  const hash = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

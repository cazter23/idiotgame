import * as THREE from 'three';

// The mountain's three looks, by sim x. Only the look changes: the ground's shape and physics are the same.
//   meadow   x < ALPINE_X   lush grass, flowers, broadleaf trees and pines
//   alpine   up to RIDGE_X  dry olive grass and stone, sparse wind-bent pines, rock outcrops
//   ridge    beyond         pale frosted rock, snow patches, bare windswept trees

export const ALPINE_X = 2400;
export const RIDGE_X = 4800;
/** Half the width (px) of the blend between two biomes. */
export const BIOME_BLEND = 240;

export type Biome = 'meadow' | 'alpine' | 'ridge';

export function biomeAt(x: number): Biome {
  return x < ALPINE_X ? 'meadow' : x < RIDGE_X ? 'alpine' : 'ridge';
}

const DECOR_INK: Record<Biome, number> = {
  meadow: 0x203a34,
  alpine: 0x2e353b,
  ridge: 0x3e4c63,
};

/** Softer biome-tinted outline colour for background scenery so Gary pops in #1b1d2b ink. */
export function biomeInk(biome: Biome): number {
  return DECOR_INK[biome];
}

/** How far into the alpine and ridge looks x is (0..1 each), easing across the borders. */
export function biomeBlend(x: number) {
  return {
    alpine: THREE.MathUtils.smoothstep(x, ALPINE_X - BIOME_BLEND, ALPINE_X + BIOME_BLEND),
    ridge: THREE.MathUtils.smoothstep(x, RIDGE_X - BIOME_BLEND, RIDGE_X + BIOME_BLEND),
  };
}

/** One colour per biome. */
export type BiomePalette = readonly [meadow: number, alpine: number, ridge: number];

const ca = new THREE.Color();
const cb = new THREE.Color();
const cc = new THREE.Color();

/** The palette's colour at x, blended across biome borders. */
export function biomeColor(x: number, palette: BiomePalette, out: THREE.Color) {
  const { alpine, ridge } = biomeBlend(x);
  ca.setHex(palette[0]);
  cb.setHex(palette[1]);
  cc.setHex(palette[2]);
  return out.copy(ca).lerp(cb, alpine).lerp(cc, ridge);
}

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

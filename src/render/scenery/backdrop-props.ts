import * as THREE from 'three';
import type { CustomLookDef, LevelVisualTheme } from '../../sim/level';
import type { Sim } from '../../sim/sim';
import type { Biome } from '../biomes';
import { part } from '../materials';
import { resolveTheme } from '../themes';
import {
  makeBasaltColumn,
  makeBroadleafTree,
  makeBush,
  makeCharredStump,
  makeCloud,
  makeIceSpire,
  makeJungleFern,
  makePalmTree,
  makeRock,
  makeSkiFence,
  makeSnowDrift,
  makeSnowyRock,
  makeStump,
  makeTree,
  type DecorStyle,
} from '../models';

export type OnDispose = (...fns: (() => void)[]) => void;
/** Lean a tree away from the wind blowing down off the summit. */
export function makeWindswept(tree: THREE.Object3D, amount: number, r: () => number) {
  const wrap = new THREE.Group();
  tree.rotation.y = r() * Math.PI * 2;
  wrap.add(tree);
  wrap.rotation.z = amount;
  return wrap;
}

/**
 * Topmost walkable surface at x (Terrain.heightAt picks the deepest point inside a chasm, which would
 * drop a rim-side spectator to the pit floor).
 */
export function topSurfaceY(sim: Sim, x: number): number {
  const surface = sim.level.surface;
  let best = Infinity;
  for (let i = 0; i < surface.length - 1; i++) {
    const a = surface[i];
    const b = surface[i + 1];
    if (a.x === b.x) continue;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    if (x < lo || x > hi) continue;
    const t = (x - a.x) / (b.x - a.x);
    best = Math.min(best, a.y + t * (b.y - a.y));
  }
  return Number.isFinite(best) ? best : sim.terrain.heightAt(x);
}

const DESERT_COL_SHAFT_GEO = new THREE.CylinderGeometry(0.24, 0.3, 1.9, 8);
const DESERT_COL_BASE_GEO = new THREE.BoxGeometry(0.84, 0.24, 0.84);
const DESERT_COL_CAP_GEO = new THREE.BoxGeometry(0.76, 0.22, 0.76);
const DESERT_ARCH_PILLAR_GEO = new THREE.BoxGeometry(0.34, 1.85, 0.38);
const DESERT_ARCH_LINTEL_GEO = new THREE.BoxGeometry(1.75, 0.32, 0.44);
const VOLC_TORCH_POLE_GEO = new THREE.CylinderGeometry(0.08, 0.11, 2.35, 6);
const VOLC_TORCH_BOWL_GEO = new THREE.CylinderGeometry(0.28, 0.18, 0.34, 7);
const VOLC_TORCH_FLAME_GEO = new THREE.ConeGeometry(0.2, 0.56, 6);
export const VOLC_TORCH_FOOT_GEO = new THREE.DodecahedronGeometry(0.45, 0);
const TIMBER_FENCE_POST_GEO = new THREE.CylinderGeometry(0.075, 0.095, 1.15, 6);
const TIMBER_FENCE_RAIL_GEO = new THREE.CylinderGeometry(0.055, 0.06, 1.85, 6);
const TIMBER_LOG_GEO = new THREE.CylinderGeometry(0.16, 0.17, 1.25, 7);
const TIMBER_LOG_CAP_GEO = new THREE.CylinderGeometry(0.135, 0.135, 1.27, 7);
const MILEPOST_SHAFT_GEO = new THREE.BoxGeometry(0.14, 1.35, 0.14);
const MILEPOST_BLAZE_GEO = new THREE.BoxGeometry(0.24, 0.24, 0.05);
const PISTE_POLE_GEO = new THREE.CylinderGeometry(0.036, 0.044, 1.65, 6);
const PISTE_SIGN_GEO = new THREE.BoxGeometry(0.28, 0.28, 0.04);
const CELESTIAL_COL_GEO = new THREE.CylinderGeometry(0.18, 0.22, 1, 8);
const CELESTIAL_CAP_GEO = new THREE.BoxGeometry(0.54, 0.18, 0.54);
// Shared module-level geometries for non-campaign custom foliage ('crystal' spires & 'mushroom' toadstools).
const CUSTOM_CRYSTAL_MAIN_GEO = new THREE.ConeGeometry(0.32, 1.95, 5);
const CUSTOM_CRYSTAL_SIDE_GEO = new THREE.ConeGeometry(0.2, 1.25, 5);
const CUSTOM_MUSH_STEM_GEO = new THREE.CylinderGeometry(0.16, 0.24, 1.25, 7);
const CUSTOM_MUSH_CAP_GEO = new THREE.SphereGeometry(0.72, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
const CUSTOM_MUSH_SPOT_GEO = new THREE.CircleGeometry(0.13, 6);

export function makeCustomCrystalCluster(scale: number, color: number, style: DecorStyle): THREE.Group {
  const g = new THREE.Group();
  const main = part(CUSTOM_CRYSTAL_MAIN_GEO, color, {
    outline: style.outline,
    ink: style.ink,
    emissive: color,
    castShadow: style.castShadow,
  });
  main.position.y = 0.95;
  main.rotation.z = 0.08;
  const sideL = part(CUSTOM_CRYSTAL_SIDE_GEO, color, {
    outline: style.outline,
    ink: style.ink,
    emissive: color,
    castShadow: false,
  });
  sideL.position.set(-0.34, 0.55, 0.06);
  sideL.rotation.z = 0.36;
  const sideR = part(CUSTOM_CRYSTAL_SIDE_GEO, color, {
    outline: style.outline,
    ink: style.ink,
    emissive: color,
    castShadow: false,
  });
  sideR.position.set(0.32, 0.48, -0.05);
  sideR.rotation.z = -0.34;
  g.add(main, sideL, sideR);
  g.scale.setScalar(scale);
  return g;
}

export function makeCustomGiantMushroom(scale: number, capColor: number, style: DecorStyle): THREE.Group {
  const g = new THREE.Group();
  const stem = part(CUSTOM_MUSH_STEM_GEO, 0xf2ead9, {
    outline: style.outline,
    ink: style.ink,
    castShadow: style.castShadow,
  });
  stem.position.y = 0.62;
  const cap = part(CUSTOM_MUSH_CAP_GEO, capColor, {
    outline: style.outline,
    ink: style.ink,
    castShadow: style.castShadow,
  });
  cap.position.y = 1.12;
  cap.scale.set(1.15, 0.85, 1.15);
  g.add(stem, cap);
  for (const [sx, sy, sz, rx, ry] of [
    [-0.36, 1.48, 0.54, -0.45, -0.5],
    [0.34, 1.54, 0.52, -0.42, 0.45],
    [0.02, 1.66, 0.36, -0.68, 0],
  ] as const) {
    const spot = part(CUSTOM_MUSH_SPOT_GEO, 0xfff8ea, { outline: false, castShadow: false });
    spot.position.set(sx, sy, sz);
    spot.rotation.set(rx, ry, 0);
    g.add(spot);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Dispose every unique BufferGeometry under one or more freshly built subtrees when the level unloads. */
export function disposeSubtreeGeos(onDispose: OnDispose, ...roots: (THREE.Object3D | null | undefined)[]) {
  const geos = new Set<THREE.BufferGeometry>();
  for (const root of roots) {
    if (!root) continue;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) geos.add(m.geometry);
    });
  }
  if (geos.size > 0) {
    onDispose(() => {
      for (const geo of geos) geo.dispose();
    });
  }
}

/** Rustic split-rail cedar timber reserve fence (bespoke Mt. Blunder back-lane prop). */
export function makeTimberFence(scale: number, style: DecorStyle) {
  const g = new THREE.Group();
  for (const px of [-0.72, 0.72]) {
    const post = part(TIMBER_FENCE_POST_GEO, 0x6b4528, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
    post.position.set(px, 0.52, 0);
    post.rotation.z = px < 0 ? 0.04 : -0.05;
    g.add(post);
  }
  for (const [ry, rz] of [
    [0.36, 0.03],
    [0.74, -0.04],
  ] as const) {
    const rail = part(TIMBER_FENCE_RAIL_GEO, 0x875a36, { outline: style.outline, ink: style.ink, castShadow: false });
    rail.rotation.z = Math.PI / 2 + rz;
    rail.position.set(0, ry, 0.06);
    g.add(rail);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Pyramid stack of cut cedar timber logs with warm pale end-grain (bespoke Mt. Blunder timber-reserve prop). */
export function makeStackedLogs(scale: number, style: DecorStyle) {
  const g = new THREE.Group();
  const offsets: readonly [number, number][] = [
    [-0.28, 0.16],
    [0, 0.16],
    [0.28, 0.16],
    [-0.14, 0.42],
    [0.14, 0.42],
    [0, 0.67],
  ];
  for (const [lx, ly] of offsets) {
    const log = part(TIMBER_LOG_GEO, 0x694226, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
    log.rotation.x = Math.PI / 2;
    log.position.set(lx, ly, 0);
    const grain = part(TIMBER_LOG_CAP_GEO, 0xd8b17b, { outline: false, castShadow: false });
    grain.rotation.x = Math.PI / 2;
    grain.position.set(lx, ly, 0);
    g.add(log, grain);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Weathered wooden ranger trail milepost with painted diamond blaze (Mt. Blunder alpine reserve prop). */
export function makeTrailMilepost(scale: number, idx: number, style: DecorStyle) {
  const g = new THREE.Group();
  const post = part(MILEPOST_SHAFT_GEO, 0x64432a, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
  post.position.y = 0.64;
  post.rotation.z = idx % 2 === 0 ? 0.05 : -0.06;
  const blaze = part(MILEPOST_BLAZE_GEO, idx % 2 === 0 ? 0xe59c2c : 0xc9422c, {
    outline: false,
    castShadow: false,
  });
  blaze.position.set(0, 1.05, 0.075);
  blaze.rotation.z = Math.PI / 4;
  g.add(post, blaze);
  g.scale.setScalar(scale);
  return g;
}

/** Alpine ski-piste boundary marker pole with bright diamond trail sign (Mt. Wipeout resort slope prop). */
export function makeSkiPisteMarker(scale: number, idx: number, style: DecorStyle) {
  const g = new THREE.Group();
  const col = idx % 3 === 0 ? 0x1b2232 : idx % 3 === 1 ? 0x2a8be0 : 0xe03d3c;
  const pole = part(PISTE_POLE_GEO, col, { outline: style.outline, ink: style.ink, castShadow: false });
  pole.position.y = 0.78;
  pole.rotation.z = idx % 2 === 0 ? 0.04 : -0.04;
  const diamond = part(PISTE_SIGN_GEO, col, { outline: style.outline, ink: style.ink, castShadow: false });
  diamond.position.set(0, 1.48, 0.03);
  diamond.rotation.z = Math.PI / 4;
  const inner = part(PISTE_SIGN_GEO, 0xf2fbff, { outline: false, castShadow: false });
  inner.scale.set(0.55, 0.55, 1.2);
  inner.position.set(0, 1.48, 0.036);
  inner.rotation.z = Math.PI / 4;
  g.add(pole, diamond, inner);
  g.scale.setScalar(scale);
  return g;
}

/** Grounded obsidian-and-bamboo tiki spa torch standing atop a craggy basalt rock islet in rear caldera lava banks. */
export function makeCalderaTorch(scale: number, style: DecorStyle) {
  const g = new THREE.Group();
  const isletBase = part(VOLC_TORCH_FOOT_GEO, 0x26202d, { outline: style.outline, ink: style.ink, castShadow: false });
  isletBase.scale.set(1.85, 1.55, 1.55);
  isletBase.position.y = 0.18;
  const isletCap = part(VOLC_TORCH_FOOT_GEO, 0x3b3342, { outline: style.outline, ink: style.ink, castShadow: false });
  isletCap.scale.set(1.32, 0.92, 1.18);
  isletCap.position.set(0.06, 0.68, 0.04);
  const pole = part(VOLC_TORCH_POLE_GEO, 0x7c552e, { outline: style.outline, ink: style.ink, castShadow: false });
  pole.position.y = 1.88;
  const bowl = part(VOLC_TORCH_BOWL_GEO, 0x2a2330, { outline: style.outline, ink: style.ink, castShadow: false });
  bowl.position.y = 3.1;
  const flame = part(VOLC_TORCH_FLAME_GEO, 0xff942e, {
    outline: false,
    emissive: 0xe64e10,
    castShadow: false,
  });
  flame.position.y = 3.52;
  g.add(isletBase, isletCap, pole, bowl, flame);
  g.scale.setScalar(scale);
  return g;
}

/** Weathered carved sandstone temple column or ruined archway (100% bespoke desert backdrop, zero palms). */
export function makeSandstoneRuin(scale: number, variant: number, style: DecorStyle) {
  const g = new THREE.Group();
  const stoneColor = variant % 2 === 0 ? 0xd4965b : 0xc48248;
  const trimColor = 0xa36434;
  if (variant % 3 === 0) {
    // Weathered temple arch lintel.
    for (const px of [-0.62, 0.62]) {
      const col = part(DESERT_ARCH_PILLAR_GEO, stoneColor, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
      col.position.set(px, 0.92, 0);
      g.add(col);
    }
    const lintel = part(DESERT_ARCH_LINTEL_GEO, trimColor, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
    lintel.position.set(0, 1.92, 0);
    lintel.rotation.z = variant % 2 === 0 ? 0.04 : -0.05;
    g.add(lintel);
  } else {
    // Broken fluted sandstone temple column.
    const hScale = variant % 3 === 1 ? 1.0 : 0.68;
    const base = part(DESERT_COL_BASE_GEO, trimColor, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
    base.position.set(0, 0.12, 0);
    const shaft = part(DESERT_COL_SHAFT_GEO, stoneColor, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
    shaft.scale.y = hScale;
    shaft.position.set(0, 0.22 + 0.95 * hScale, 0);
    g.add(base, shaft);
    if (hScale > 0.85) {
      const cap = part(DESERT_COL_CAP_GEO, trimColor, { outline: style.outline, ink: style.ink, castShadow: style.castShadow });
      cap.position.set(0, 0.22 + 1.9 * hScale + 0.08, 0);
      g.add(cap);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

/** A few bare rocks huddled together. */
export function makeOutcrop(scale: number, tone: number, variant: number, style: DecorStyle, r: () => number) {
  const g = new THREE.Group();
  g.add(makeRock(scale, false, variant, tone, style));
  const extra = 1 + Math.floor(r() * 2);
  for (let k = 0; k < extra; k++) {
    const rock = makeRock(scale * (0.4 + r() * 0.3), false, variant + k + 1, tone, style);
    rock.position.set((r() < 0.5 ? -1 : 1) * scale * (0.5 + r() * 0.3), 0, (r() - 0.5) * 0.6);
    rock.rotation.y = r() * Math.PI * 2;
    g.add(rock);
  }
  return g;
}

/** Pick one background tree, rock, bush or snow prop for the biome (preserving exact RNG call order). */
export function pickBackdropProp(
  biome: Biome,
  onIce: boolean,
  z: number,
  roll: number,
  idx: number,
  style: DecorStyle,
  farBack: boolean,
  r: () => number,
  theme: LevelVisualTheme,
  themeOverrides?: CustomLookDef,
): { obj: THREE.Object3D; spin: boolean; isClutter: boolean } | null {
  const sc = resolveTheme(theme, themeOverrides).scenery;
  const palTheme = themeOverrides?.palette ?? theme;
  let obj: THREE.Object3D;
  let spin = true;
  let isClutter = farBack;
  if (onIce) {
    // Keep pure flat ice free of rooted trees/bushes; frame only the far back fringe with frosted rocks & drifts.
    if (z > -4.6) return null;
    obj = roll < 0.65 ? makeSnowyRock(0.75 + r() * 0.75, idx, style) : makeSnowDrift(0.85 + r() * 0.65, style);
  } else if (sc.exclusiveBackdrop === 'autumn') {
    // Pacific Northwest Autumn Timber Reserve: flaming maples, tall redwoods, split-rail cedar fences,
    // stacked logging timber piles, and weathered ranger mileposts (distinct from Sunny Foothills!).
    if (biome === 'meadow') {
      if (roll < 0.24) obj = makeBroadleafTree(0.95 + r() * 0.55, idx, style, palTheme);
      else if (roll < 0.44) obj = makeTree(1.0 + r() * 0.72, 0.26 + r() * 0.06, 'pine', idx, style, palTheme);
      else if (roll < 0.56) obj = makeTree(0.95 + r() * 0.6, 0.28 + r() * 0.08, 'birch', idx, style, palTheme);
      else if (roll < 0.68) {
        obj = makeTimberFence(0.86 + r() * 0.28, style);
        spin = false;
      } else if (roll < 0.78) {
        obj = makeStackedLogs(0.82 + r() * 0.3, style);
        isClutter = true;
      } else if (roll < 0.89) {
        const bushColor = sc.meadowBushOverride ? sc.meadowBushOverride[idx % sc.meadowBushOverride.length] : undefined;
        obj = makeBush(0.85 + r() * 0.5, r() < 0.45, bushColor, style);
        isClutter = true;
      } else obj = makeRock(0.65 + r() * 0.7, true, idx, sc.meadowRockTone, style, palTheme);
    } else if (biome === 'alpine') {
      if (roll < 0.34) {
        obj = makeWindswept(makeTree(0.85 + r() * 0.65, 0.26 + r() * 0.08, 'alpine', idx, style, palTheme), 0.08 + r() * 0.1, r);
        spin = false;
      } else if (roll < 0.48) {
        obj = makeTrailMilepost(0.88 + r() * 0.24, idx, style);
        spin = false;
      } else if (roll < 0.6) {
        obj = makeStackedLogs(0.78 + r() * 0.28, style);
        isClutter = true;
      } else if (roll < 0.72) {
        obj = makeBush(0.65 + r() * 0.4, false, sc.alpineBushColor, style);
        isClutter = true;
      } else obj = makeOutcrop(0.8 + r() * 0.9, sc.alpineRockTone, idx, style, r);
    } else {
      if (roll < 0.3) {
        obj = makeWindswept(makeTree(0.72 + r() * 0.55, 0.28, 'dead', idx, style, palTheme), 0.12 + r() * 0.12, r);
        spin = false;
      } else if (roll < 0.46) {
        obj = makeWindswept(makeTree(0.72 + r() * 0.5, 0.28 + r() * 0.08, 'frosted', idx, style, palTheme), 0.08 + r() * 0.08, r);
        spin = false;
      } else if (roll < 0.78) obj = makeSnowyRock(0.78 + r() * 0.82, idx, style);
      else {
        obj = makeSnowDrift(0.9 + r() * 0.7, style);
        isClutter = true;
      }
    }
  } else if (sc.exclusiveBackdrop === 'glacier') {
    // Polar ski-resort pines, snow fences & piste trail markers in Act 1, jagged ice crystal spires in Acts 2–3.
    if (biome === 'meadow') {
      if (roll < 0.34) obj = makeTree(0.95 + r() * 0.7, 0.28 + r() * 0.08, 'pine', idx, style, palTheme);
      else if (roll < 0.48) obj = makeTree(0.85 + r() * 0.55, 0.28 + r() * 0.08, 'frosted', idx, style, palTheme);
      else if (roll < 0.62) {
        obj = makeSkiFence(0.88 + r() * 0.32, style);
        spin = false;
      } else if (roll < 0.72) {
        obj = makeSkiPisteMarker(0.88 + r() * 0.24, idx, style);
        spin = false;
      } else if (roll < 0.89) obj = makeSnowyRock(0.7 + r() * 0.75, idx, style);
      else {
        obj = makeSnowDrift(0.85 + r() * 0.65, style);
        isClutter = true;
      }
    } else if (biome === 'alpine') {
      if (roll < 0.26) {
        obj = makeWindswept(makeTree(0.8 + r() * 0.6, 0.28 + r() * 0.08, 'frosted', idx, style, palTheme), 0.07 + r() * 0.09, r);
        spin = false;
      } else if (roll < 0.34) {
        obj = makeSkiPisteMarker(0.84 + r() * 0.22, idx, style);
        spin = false;
      } else if (roll < 0.62) {
        obj = makeIceSpire(0.78 + r() * 0.62, idx, style);
      } else if (roll < 0.84) obj = makeSnowyRock(0.75 + r() * 0.85, idx, style);
      else {
        obj = makeSnowDrift(0.9 + r() * 0.65, style);
        isClutter = true;
      }
    } else {
      if (roll < 0.2) {
        obj = makeWindswept(makeTree(0.7 + r() * 0.5, 0.28, 'dead', idx, style, palTheme), 0.1 + r() * 0.12, r);
        spin = false;
      } else if (roll < 0.34) {
        obj = makeWindswept(makeTree(0.7 + r() * 0.5, 0.28 + r() * 0.08, 'frosted', idx, style, palTheme), 0.06 + r() * 0.08, r);
        spin = false;
      } else if (roll < 0.64) {
        obj = makeIceSpire(0.85 + r() * 0.7, idx, style);
      } else if (roll < 0.84) obj = makeSnowyRock(0.75 + r() * 0.8, idx, style);
      else {
        obj = makeSnowDrift(0.9 + r() * 0.7, style);
        isClutter = true;
      }
    }
  } else if (sc.exclusiveBackdrop === 'volcanic') {
    // Tropical jungle palms & ferns in Act 1, basalt columns & scorched palms in Act 2, obsidian caldera in Act 3.
    if (biome === 'meadow') {
      if (roll < 0.34) obj = makePalmTree(0.92 + r() * 0.62, idx, style);
      else if (roll < 0.52) obj = makeBroadleafTree(0.95 + r() * 0.5, idx, style, palTheme);
      else if (roll < 0.74) {
        obj = makeJungleFern(0.9 + r() * 0.55, idx, style);
        isClutter = true;
      } else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx, sc.meadowRockTone, style, palTheme);
      else {
        const bushColor = sc.meadowBushOverride ? sc.meadowBushOverride[idx % sc.meadowBushOverride.length] : undefined;
        obj = makeBush(0.85 + r() * 0.5, false, bushColor, style);
        isClutter = true;
      }
    } else if (biome === 'alpine') {
      if (roll < 0.24) {
        obj = makeWindswept(makePalmTree(0.82 + r() * 0.55, idx, style), 0.1 + r() * 0.1, r);
        spin = false;
      } else if (roll < 0.6) {
        obj = makeBasaltColumn(0.8 + r() * 0.65, idx * 2, style);
      } else if (roll < 0.78) {
        obj = makeCharredStump(0.85 + r() * 0.45, style);
        isClutter = true;
      } else {
        obj = makeOutcrop(0.75 + r() * 0.85, sc.alpineRockTone, idx, style, r);
      }
    } else {
      if (roll < 0.44) {
        obj = makeBasaltColumn(0.85 + r() * 0.75, idx * 2 + 1, style);
      } else if (roll < 0.76) {
        obj = makeOutcrop(0.75 + r() * 0.8, 0x3b333d, idx, style, r);
      } else {
        obj = makeCharredStump(0.8 + r() * 0.45, style);
        isClutter = true;
      }
    }
  } else if (sc.exclusiveBackdrop === 'celestial') {
    // Gilded marble columns, sunlit cloud-puffs, and floating ivory plinths (pure celestial sky campus).
    if (roll < 0.36) {
      const colG = new THREE.Group();
      const h = 1.6 + r() * 1.4;
      const shaft = part(CELESTIAL_COL_GEO, 0xf7f2e6, { outline: style.outline ?? 0.014, ink: style.ink, castShadow: false });
      shaft.scale.y = h;
      shaft.position.y = h * 0.5;
      const cap = part(CELESTIAL_CAP_GEO, 0xf2c952, { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false });
      cap.position.y = h + 0.08;
      colG.add(shaft, cap);
      obj = colG;
      spin = false;
    } else if (roll < 0.72) {
      obj = makeCloud(0.55 + r() * 0.45, idx % 3);
      isClutter = true;
    } else {
      obj = makeRock(0.65 + r() * 0.55, false, idx, 0xece6d8, style, theme);
    }
  } else if (sc.exclusiveBackdrop === 'desert') {
    // Low-profile pale-terracotta outcrops, weathered desert rocks, and arid scrub (soft thin outlines so
    // background decor never blends into bold Royal Lapis & Gold interactive temple obstacles).
    const softDesertStyle: DecorStyle = { ...style, outline: 0.007, castShadow: false };
    if (biome === 'meadow') {
      if (roll < 0.44) obj = makeOutcrop(0.55 + r() * 0.52, 0xd4a47c, idx, softDesertStyle, r);
      else if (roll < 0.78) obj = makeRock(0.52 + r() * 0.48, false, idx, 0xc9966e, softDesertStyle, theme);
      else {
        obj = makeBush(0.58 + r() * 0.3, false, 0xa89b62, softDesertStyle);
        isClutter = true;
      }
    } else if (biome === 'alpine') {
      if (roll < 0.46) obj = makeOutcrop(0.55 + r() * 0.54, 0xc89672, idx, softDesertStyle, r);
      else if (roll < 0.82) obj = makeRock(0.52 + r() * 0.48, false, idx, 0xbe8b68, softDesertStyle, theme);
      else {
        obj = makeBush(0.5 + r() * 0.28, false, 0xa89b68, softDesertStyle);
        isClutter = true;
      }
    } else {
      if (roll < 0.52) obj = makeOutcrop(0.58 + r() * 0.55, 0xd29c76, idx, softDesertStyle, r);
      else obj = makeRock(0.55 + r() * 0.48, false, idx, 0xc8906a, softDesertStyle, theme);
    }
  } else if (biome === 'meadow') {
    // Lush meadow (or themed highland palette).
    if (roll < 0.3) obj = makeTree(0.95 + r() * 0.75, 0.28 + r() * 0.08, 'pine', idx, style, palTheme);
    else if (roll < 0.43) obj = makeTree(0.95 + r() * 0.6, 0.28 + r() * 0.08, 'birch', idx, style, palTheme);
    else if (roll < 0.6) obj = makeBroadleafTree(0.95 + r() * 0.5, idx, style, palTheme);
    else if (roll < 0.76) {
      const bushColor = sc.meadowBushOverride ? sc.meadowBushOverride[idx % sc.meadowBushOverride.length] : undefined;
      obj = makeBush(0.85 + r() * 0.55, r() < 0.45, bushColor, style);
      isClutter = true;
    } else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx, sc.meadowRockTone, style, palTheme);
    else {
      obj = makeStump(0.8 + r() * 0.45, style);
      isClutter = true;
    }
  } else if (biome === 'alpine') {
    // Alpine crags: sparse hardy pines bent by the wind, scrubby dry bushes, exposed rock outcrops.
    if (roll < 0.4) {
      obj = makeWindswept(makeTree(0.8 + r() * 0.65, 0.28 + r() * 0.08, 'alpine', idx, style, palTheme), 0.07 + r() * 0.1, r);
      spin = false;
    } else if (roll < 0.52) {
      obj = makeBush(0.65 + r() * 0.4, false, sc.alpineBushColor, style);
      isClutter = true;
    } else obj = makeOutcrop(0.75 + r() * 0.9, sc.alpineRockTone, idx, style, r);
  } else {
    // High ridge: bare windswept trees, a few frost-dusted pines, snow-capped rocks and drifts.
    if (roll < 0.28) {
      obj = makeWindswept(makeTree(0.7 + r() * 0.55, 0.28, 'dead', idx, style, theme), 0.1 + r() * 0.12, r);
      spin = false;
    } else if (roll < 0.42) {
      obj = makeWindswept(makeTree(0.7 + r() * 0.5, 0.28 + r() * 0.08, 'frosted', idx, style, theme), 0.06 + r() * 0.08, r);
      spin = false;
    } else if (roll < 0.76) obj = makeSnowyRock(0.75 + r() * 0.8, idx, style);
    else {
      obj = makeSnowDrift(0.9 + r() * 0.7, style);
      isClutter = true;
    }
  }
  return { obj, spin, isClutter };
}

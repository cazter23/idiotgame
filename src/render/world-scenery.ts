import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LevelVisualTheme } from '../sim/level';
import type { MarmotGag } from '../sim/level';
import type { Sim } from '../sim/sim';
import {
  BACK_Z,
  DECOR_BACK_Z,
  DECOR_FRONT_Z,
  FRONT_Z,
  SUMMIT_FLAG_Z,
  fromX,
  toX,
  toY,
} from './coords';
import { BiomeMap, biomeInk, type Biome } from './biomes';
import { slopeSinkY } from './grounding';
import { glowsEnabled, makeGlowMesh, part, toon } from './materials';
import { seededRng } from './rng';
import { getTheme, type BaseCampStyle } from './themes';
import { buildVignettes, vignetteClearZones } from './vignettes';
import type { PerchPoint } from './wildlife';
import {
  makeBasaltColumn,
  makeBroadleafTree,
  makeBush,
  makeCampPack,
  makeCampTent,
  makeCampfire,
  makeCharredStump,
  makeCloud,
  makeFlowers,
  makeGrassTuft,
  makeIceSpire,
  makeJungleFern,
  makeMarmot,
  makePalmTree,
  makeRock,
  makeSign,
  makeSkiFence,
  makeSnowDrift,
  makeSnowyRock,
  makeStump,
  makeSummitFlag,
  makeTree,
  type DecorStyle,
  type MarmotRig,
} from './models';

/** How far before the finish line (px) the summit flag's origin is (its pole stands ~40 px uphill of that). */
const SUMMIT_FLAG_BACK_PX = 125;

type OnDispose = (...fns: (() => void)[]) => void;

export interface CloudDef {
  baseX: number;
  yOffset: number;
  z: number;
  scale: number;
}

export interface CloudBatch {
  inst: THREE.InstancedMesh;
  defs: CloudDef[];
}

export interface CloudBackdrop {
  batches: CloudBatch[];
  minX: number;
  span: number;
  profile: number[];
}

const _cloudPos = new THREE.Vector3();
const _cloudScale = new THREE.Vector3();
const _cloudQuat = new THREE.Quaternion();
const _cloudMat = new THREE.Matrix4();

/** Merge a cloud template group into a single BufferGeometry for instanced rendering. */
function buildCloudVariantGeo(variant: number): THREE.BufferGeometry | null {
  const sample = makeCloud(1, variant);
  sample.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  sample.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    geos.push(g);
  });
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? null;
}

/** Lean a tree away from the wind blowing down off the summit. */
function makeWindswept(tree: THREE.Object3D, amount: number, r: () => number) {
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
function topSurfaceY(sim: Sim, x: number): number {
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

/** Weathered carved sandstone temple column or ruined archway (100% bespoke desert backdrop, zero palms). */
function makeSandstoneRuin(scale: number, variant: number, style: DecorStyle) {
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
function makeOutcrop(scale: number, tone: number, variant: number, style: DecorStyle, r: () => number) {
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
function pickBackdropProp(
  biome: Biome,
  onIce: boolean,
  z: number,
  roll: number,
  idx: number,
  style: DecorStyle,
  farBack: boolean,
  r: () => number,
  theme: LevelVisualTheme,
): { obj: THREE.Object3D; spin: boolean; isClutter: boolean } | null {
  const sc = getTheme(theme).scenery;
  let obj: THREE.Object3D;
  let spin = true;
  let isClutter = farBack;
  if (onIce) {
    // Keep pure flat ice free of rooted trees/bushes; frame only the far back fringe with frosted rocks & drifts.
    if (z > -4.6) return null;
    obj = roll < 0.65 ? makeSnowyRock(0.75 + r() * 0.75, idx, style) : makeSnowDrift(0.85 + r() * 0.65, style);
  } else if (sc.exclusiveBackdrop === 'glacier') {
    // Polar ski-resort pines & snow fences in Act 1, jagged ice crystal spires in Acts 2–3.
    if (biome === 'meadow') {
      if (roll < 0.38) obj = makeTree(0.95 + r() * 0.7, 0.28 + r() * 0.08, 'pine', idx, style, theme);
      else if (roll < 0.54) obj = makeTree(0.85 + r() * 0.55, 0.28 + r() * 0.08, 'frosted', idx, style, theme);
      else if (roll < 0.68) {
        obj = makeSkiFence(0.88 + r() * 0.32, style);
        spin = false;
      } else if (roll < 0.87) obj = makeSnowyRock(0.7 + r() * 0.75, idx, style);
      else {
        obj = makeSnowDrift(0.85 + r() * 0.65, style);
        isClutter = true;
      }
    } else if (biome === 'alpine') {
      if (roll < 0.28) {
        obj = makeWindswept(makeTree(0.8 + r() * 0.6, 0.28 + r() * 0.08, 'frosted', idx, style, theme), 0.07 + r() * 0.09, r);
        spin = false;
      } else if (roll < 0.58) {
        obj = makeIceSpire(0.78 + r() * 0.62, idx, style);
      } else if (roll < 0.82) obj = makeSnowyRock(0.75 + r() * 0.85, idx, style);
      else {
        obj = makeSnowDrift(0.9 + r() * 0.65, style);
        isClutter = true;
      }
    } else {
      if (roll < 0.2) {
        obj = makeWindswept(makeTree(0.7 + r() * 0.5, 0.28, 'dead', idx, style, theme), 0.1 + r() * 0.12, r);
        spin = false;
      } else if (roll < 0.34) {
        obj = makeWindswept(makeTree(0.7 + r() * 0.5, 0.28 + r() * 0.08, 'frosted', idx, style, theme), 0.06 + r() * 0.08, r);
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
      else if (roll < 0.52) obj = makeBroadleafTree(0.95 + r() * 0.5, idx, style, theme);
      else if (roll < 0.74) {
        obj = makeJungleFern(0.9 + r() * 0.55, idx, style);
        isClutter = true;
      } else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx, sc.meadowRockTone, style, theme);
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
  } else if (sc.exclusiveBackdrop === 'desert') {
    // Carved sandstone temple ruins, terracotta outcrops, and arid desert scrub (zero coconut palm clones).
    if (biome === 'meadow') {
      if (roll < 0.26) {
        obj = makeSandstoneRuin(0.85 + r() * 0.48, idx, style);
        spin = false;
      } else if (roll < 0.58) obj = makeOutcrop(0.72 + r() * 0.82, 0xc27848, idx, style, r);
      else if (roll < 0.82) obj = makeRock(0.65 + r() * 0.65, false, idx, 0xb86d42, style, theme);
      else {
        obj = makeBush(0.68 + r() * 0.36, false, 0x998b44, style);
        isClutter = true;
      }
    } else if (biome === 'alpine') {
      if (roll < 0.34) {
        obj = makeSandstoneRuin(0.9 + r() * 0.55, idx, style);
        spin = false;
      } else if (roll < 0.68) obj = makeOutcrop(0.85 + r() * 0.9, 0xb2663c, idx, style, r);
      else if (roll < 0.88) obj = makeRock(0.7 + r() * 0.68, false, idx, 0xa85e36, style, theme);
      else {
        obj = makeBush(0.58 + r() * 0.32, false, 0x9c8b4c, style);
        isClutter = true;
      }
    } else {
      if (roll < 0.36) {
        obj = makeSandstoneRuin(0.95 + r() * 0.58, idx, style);
        spin = false;
      } else if (roll < 0.72) obj = makeOutcrop(0.88 + r() * 0.95, 0xc8804a, idx, style, r);
      else obj = makeRock(0.7 + r() * 0.65, false, idx, 0xba7040, style, theme);
    }
  } else if (biome === 'meadow') {
    // Lush meadow (or themed highland palette).
    if (roll < 0.3) obj = makeTree(0.95 + r() * 0.75, 0.28 + r() * 0.08, 'pine', idx, style, theme);
    else if (roll < 0.43) obj = makeTree(0.95 + r() * 0.6, 0.28 + r() * 0.08, 'birch', idx, style, theme);
    else if (roll < 0.6) obj = makeBroadleafTree(0.95 + r() * 0.5, idx, style, theme);
    else if (roll < 0.76) {
      const bushColor = sc.meadowBushOverride ? sc.meadowBushOverride[idx % sc.meadowBushOverride.length] : undefined;
      obj = makeBush(0.85 + r() * 0.55, r() < 0.45, bushColor, style);
      isClutter = true;
    } else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx, sc.meadowRockTone, style, theme);
    else {
      obj = makeStump(0.8 + r() * 0.45, style);
      isClutter = true;
    }
  } else if (biome === 'alpine') {
    // Alpine crags: sparse hardy pines bent by the wind, scrubby dry bushes, exposed rock outcrops.
    if (roll < 0.4) {
      obj = makeWindswept(makeTree(0.8 + r() * 0.65, 0.28 + r() * 0.08, 'alpine', idx, style, theme), 0.07 + r() * 0.1, r);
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

/** Deterministic marmot scorecard labels rendered into one shared CanvasTexture atlas. */
export const SCORECARD_LABELS = ['10!', '9.4', '8.7', '7.2', '5.6', '4.1', '2.1', '0.4'] as const;

/** Pick a scorecard cell deterministically from the death count and how Gary died. */
export function scorecardIndex(deaths: number, kind: string): number {
  if (deaths >= 3) return 0;
  let code = 0;
  for (let i = 0; i < kind.length; i++) code = (code * 31 + kind.charCodeAt(i)) % 997;
  return 1 + ((Math.max(0, deaths) * 3 + code) % (SCORECARD_LABELS.length - 1));
}

function makeScorecardAtlas(): { material: THREE.MeshBasicMaterial; dispose: () => void } {
  const cols = 4;
  const rows = 2;
  const cellW = 160;
  const cellH = 120;
  const mat = new THREE.MeshBasicMaterial({ color: 0xe7d2a2 });
  if (typeof document === 'undefined') {
    return { material: mat, dispose: () => mat.dispose() };
  }
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d')!;
  SCORECARD_LABELS.forEach((label, i) => {
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * cellH;
    ctx.fillStyle = '#8e5f35';
    ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
    ctx.fillStyle = '#f4dfb1';
    ctx.fillRect(x + 11, y + 11, cellW - 22, cellH - 22);
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 5;
    ctx.strokeRect(x + 11, y + 11, cellW - 22, cellH - 22);
    ctx.fillStyle = '#3a2415';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${label.length > 2 ? 58 : 68}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(label, x + cellW / 2, y + cellH / 2 + 3);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  mat.map = tex;
  mat.color.setHex(0xffffff);
  mat.needsUpdate = true;
  return {
    material: mat,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

function scorecardGeo(index: number, cols = 4, rows = 2): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.48, 0.36);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const col = index % cols;
  const row = Math.floor(index / cols);
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, (col + u) / cols, 1 - (row + 1 - v) / rows);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Keep a foreground clutter prop strictly below the front walkable terrain lip (so it can NEVER occlude
 * Gary or hazards), while placing it in front of FRONT_Z so it is actually visible instead of buried inside
 * the solid terrain slab! Accounts for steep slopes by sampling both downhill/uphill edges of its footprint.
 */
function placeForegroundBelowLip(obj: THREE.Object3D, simX: number, z: number, sim: Sim) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const localTop = box.max.y;
  const hwPx = Math.min(48, (box.max.x - box.min.x) * 20);
  // Use the lower of left/center/right terrain heights so downhill edges never poke above the lip.
  const terrainTop = Math.min(
    toY(sim.terrain.heightAt(simX)),
    toY(sim.terrain.heightAt(simX - hwPx)),
    toY(sim.terrain.heightAt(simX + hwPx)),
  );
  obj.position.set(toX(simX), terrainTop - 0.09 - localTop, z);
}

// Shared unit geometries for foreground clutter props (baked into static chunks with zero per-prop geo churn).
const FG_GEO = {
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cone5: new THREE.ConeGeometry(1, 1, 5),
  pebble: new THREE.DodecahedronGeometry(1, 0),
  sphere6: new THREE.SphereGeometry(1, 6, 4),
  sphere8: new THREE.SphereGeometry(1, 8, 5),
  leaf: new THREE.CircleGeometry(1, 5),
  twig: new THREE.CylinderGeometry(0.74, 1, 1, 4),
};

function makeFgGrassBlades(scale: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const blade = part(FG_GEO.cone4, color, {
      outline: false,
      castShadow: false,
    });
    blade.scale.set(0.055 * scale, (0.24 + (i % 2) * 0.1) * scale, 0.055 * scale);
    blade.position.set((i - 1.5) * 0.1 * scale, 0.12 * scale, ((i % 2) - 0.5) * 0.1);
    blade.rotation.z = (i - 1.5) * 0.16;
    g.add(blade);
  }
  return g;
}

function makeFgFernTip(scale: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const frond = part(FG_GEO.cone5, color, {
      outline: false,
      castShadow: false,
    });
    frond.scale.set(0.085 * scale, (0.34 - i * 0.04) * scale, 0.085 * 0.35 * scale);
    frond.position.set(0, 0.16 * scale, 0);
    frond.rotation.set(0.1, (i * Math.PI * 2) / 3, 0.55 + i * 0.12);
    g.add(frond);
  }
  return g;
}

function makeFgPebble(scale: number, tone: number, frosty = false): THREE.Group {
  const g = new THREE.Group();
  const stone = part(FG_GEO.pebble, tone, {
    outline: false,
    castShadow: false,
  });
  stone.scale.set(0.16 * 1.2 * scale, 0.16 * 0.55 * scale, 0.16 * 0.9 * scale);
  stone.position.y = 0.06 * scale;
  g.add(stone);
  if (frosty) {
    const cap = part(FG_GEO.sphere6, 0xf0f6fb, {
      outline: false,
      castShadow: false,
    });
    cap.scale.set(0.11 * 1.25 * scale, 0.11 * 0.32 * scale, 0.11 * 0.9 * scale);
    cap.position.y = 0.125 * scale;
    g.add(cap);
  }
  return g;
}

function makeFgFallenLeaves(scale: number, theme: LevelVisualTheme): THREE.Group {
  const g = new THREE.Group();
  const cols = getTheme(theme).scenery.leafScatterColors;
  for (let i = 0; i < 4; i++) {
    const leaf = part(FG_GEO.leaf, cols[i % cols.length], {
      outline: false,
      castShadow: false,
    });
    leaf.scale.set(0.11 * 1.25 * scale, 0.11 * 0.72 * scale, 1);
    leaf.position.set((i - 1.5) * 0.14 * scale, 0.03 + i * 0.005, ((i % 2) - 0.5) * 0.16 * scale);
    leaf.rotation.set(-Math.PI / 2 + 0.08 * (i - 1), (i * 0.7) % Math.PI, 0);
    g.add(leaf);
  }
  return g;
}

function makeFgDryTwig(scale: number, theme: LevelVisualTheme): THREE.Group {
  const g = new THREE.Group();
  const col = getTheme(theme).scenery.twigColor;
  const twig = part(FG_GEO.twig, col, {
    outline: false,
    castShadow: false,
  });
  twig.scale.set(0.03 * scale, 0.42 * scale, 0.03 * scale);
  twig.rotation.z = Math.PI / 2 + 0.16;
  twig.position.set(0, 0.04 * scale, 0);
  const fork = part(FG_GEO.twig, col, {
    outline: false,
    castShadow: false,
  });
  fork.scale.set(0.02 * scale, 0.22 * scale, 0.02 * scale);
  fork.rotation.set(0.2, 0, 2.2);
  fork.position.set(0.09 * scale, 0.07 * scale, 0);
  g.add(twig, fork);
  return g;
}

function makeFgSnowMound(scale: number): THREE.Group {
  const g = new THREE.Group();
  const mound = part(FG_GEO.sphere8, 0xf2f7fc, {
    outline: false,
    castShadow: false,
  });
  mound.scale.set(0.22 * 1.25 * scale, 0.22 * 0.42 * scale, 0.22 * 0.9 * scale);
  mound.position.y = 0.07 * scale;
  g.add(mound);
  return g;
}

function makeFgLowLeaf(scale: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = part(FG_GEO.cone4, color, {
      outline: false,
      castShadow: false,
    });
    blade.scale.set(0.06 * scale, 0.18 * scale, 0.06 * scale);
    blade.position.set((i - 1) * 0.09 * scale, 0.07 * scale, ((i % 2) - 0.5) * 0.08 * scale);
    blade.rotation.z = (i - 1) * 0.3;
    g.add(blade);
  }
  return g;
}

function makeFgIceShard(scale: number): THREE.Group {
  const g = new THREE.Group();
  const cols = [0x78dcf4, 0xbef5ff, 0x58c2e2];
  for (let i = 0; i < 3; i++) {
    const shard = part(FG_GEO.cone5, cols[i], {
      outline: false,
      castShadow: false,
      emissive: 0x133344,
    });
    const h = (0.16 + (i === 1 ? 0.08 : 0)) * scale;
    shard.scale.set(0.055 * scale, h, 0.045 * scale);
    shard.position.set((i - 1) * 0.09 * scale, h * 0.42, ((i % 2) - 0.5) * 0.06 * scale);
    shard.rotation.z = (i - 1) * 0.26;
    g.add(shard);
  }
  return g;
}

function makeFgBasaltShard(scale: number): THREE.Group {
  const g = new THREE.Group();
  const cols = [0x3b333d, 0x4f444c, 0x2d2630];
  for (let i = 0; i < 3; i++) {
    const shard = part(FG_GEO.cone5, cols[i], {
      outline: false,
      castShadow: false,
      emissive: i === 1 ? 0x3d1608 : 0x000000,
    });
    const h = (0.15 + (i === 1 ? 0.08 : 0)) * scale;
    shard.scale.set(0.06 * scale, h, 0.05 * scale);
    shard.position.set((i - 1) * 0.09 * scale, h * 0.42, ((i % 2) - 0.5) * 0.06 * scale);
    shard.rotation.z = (i - 1) * 0.22;
    g.add(shard);
  }
  return g;
}

/** Scatter trees, rocks, bushes, ground cover and foreground props by biome behind and in front of the lane. */
export function scatterScenery(
  sim: Sim,
  biomes: BiomeMap,
  decor: THREE.Group,
  clutterDecor: THREE.Group,
  perchSink?: PerchPoint[],
) {
  const r = seededRng(42);
  const theme: LevelVisualTheme = sim.level.visualTheme ?? 'sunny';
  const sc = getTheme(theme).scenery;
  const clearZones = vignetteClearZones(sim.level);
  const startX = sim.level.start.x;
  const campPineStyle: DecorStyle = { outline: 0.015, ink: biomeInk(biomes.at(startX)), castShadow: true };
  for (let i = 0; i < 6; i++) {
    const tree =
      sc.exclusiveBackdrop === 'volcanic'
        ? makePalmTree(1.22 + 0.42 * Math.cos(i * 3), i, campPineStyle)
        : sc.exclusiveBackdrop === 'desert'
          ? makeSandstoneRuin(1.05 + 0.32 * Math.cos(i * 3), i, campPineStyle)
          : makeTree(1.45 + 0.65 * Math.cos(i * 3), 0.32, 'pine', i, campPineStyle, theme);
    tree.position.set(toX(startX - 390 - 86 * i), toY(sim.terrain.heightAt(startX - 390)), -3.9 - (i % 2));
    decor.add(tree);
  }
  const blocked = (x: number) =>
    sim.level.ponds.some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    sim.level.chasms.some((c) => x > c.x1 - 30 && x < c.x2 + 30) ||
    (sim.level.lavaPits ?? []).some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    (sim.level.quicksands ?? []).some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    (sim.level.cornices ?? []).some((c) => x > c.x1 - 24 && x < c.x2 + 24);
  const onIceNear = (x: number) => (sim.level.iceZones ?? []).some((z) => x > z.x1 - 14 && x < z.x2 + 14);
  const inCamp = (x: number) => x > startX - 275 && x < startX - 55;
  const last = sim.level.surface[sim.level.surface.length - 2].x;

  // A biome for each prop, a little jittered at the borders so the change isn't a straight line.
  const biomeNear = (x: number) => biomes.at(x + (r() - 0.5) * 1.6 * biomes.blend);

  // Trees, rocks, bushes and snow behind the gameplay lane, by biome.
  let idx = 0;
  let x = startX - 320;
  while (x < last) {
    idx++;
    const biome = biomeNear(x);
    const here = x;
    x += biome === 'meadow' ? 68 + r() * 82 : biome === 'alpine' ? 82 + r() * 105 : 78 + r() * 95;
    if (blocked(here)) continue;
    const y = toY(sim.terrain.heightAt(here)) - 0.05;
    const z = DECOR_BACK_Z + r() * (DECOR_FRONT_Z - DECOR_BACK_Z);
    // Keep base-camp clearing open near the foreground so tent/sign/campfire read cleanly.
    if (inCamp(here) && z > BACK_Z + 2.4) continue;
    // Keep handcrafted signs and vignettes unobstructed in the mid background lane.
    if (z > -4.9 && clearZones.some((zone) => Math.abs(here - zone.x) < zone.radius)) continue;
    // Far back silhouettes skip outlines and shadows (their shadows fall off the back slab edge).
    const farBack = z < -5.2;
    const style: DecorStyle = farBack
      ? { outline: false, castShadow: false }
      : { outline: 0.015, ink: biomeInk(biome), castShadow: true };

    const roll = r();
    const onIce = sim.terrain.isIceAt(here) || onIceNear(here);
    const picked = pickBackdropProp(biome, onIce, z, roll, idx, style, farBack, r, theme);
    if (!picked) continue;
    picked.obj.updateMatrixWorld(true);
    const propHw = Math.min(1.4, new THREE.Box3().setFromObject(picked.obj).getSize(new THREE.Vector3()).x * 0.5);
    const groundedY = Math.min(y, slopeSinkY(sim, here, propHw, 0.05));
    picked.obj.position.set(toX(here), groundedY, z);
    if (picked.spin) picked.obj.rotation.y = r() * Math.PI * 2;
    (picked.isClutter ? clutterDecor : decor).add(picked.obj);
    if (
      perchSink &&
      !picked.isClutter &&
      biome === 'ridge' &&
      !onIce &&
      z <= -4.0 &&
      z >= -5.35 &&
      ((roll < 0.28) || (roll >= 0.42 && roll < 0.76))
    ) {
      picked.obj.updateMatrixWorld(true);
      const top = new THREE.Box3().setFromObject(picked.obj).max.y;
      perchSink.push({ x: toX(here), y: top + 0.025, z: z + 0.18 });
    }
  }

  // Ground cover: wildflowers in the meadow, dry tufts on the crags, frosted straw and snow on the ridge.
  for (let x = startX - 280; x < last - 120; x += 22 + r() * 36) {
    if (blocked(x) || onIceNear(x)) continue;
    const biome = biomeNear(x);
    if (biome === 'alpine' && r() < 0.3) continue;
    if (biome === 'ridge' && r() < 0.55) continue;
    const y = toY(sim.terrain.heightAt(x)) - 0.03;
    const front = r() >= 0.7;
    const z = front ? FRONT_Z + 0.06 + r() * 0.28 : BACK_Z + 1.2 + r() * 4.4;
    const driftStyle: DecorStyle =
      z < -5.2 ? { outline: false, castShadow: false } : { outline: 0.015, ink: biomeInk(biome), castShadow: true };
    let tuft: THREE.Object3D;
    if (sc.snowCoveredProps) {
      if (r() < 0.55 && (front || z < DECOR_FRONT_Z)) tuft = makeSnowDrift(0.42 + r() * 0.36, driftStyle);
      else tuft = makeFgPebble(0.7 + r() * 0.45, 0x8ea2b8, true);
    } else if (biome === 'meadow') {
      tuft =
        r() < 0.5
          ? makeFlowers(1.35 + r() * 0.5, theme)
          : makeGrassTuft(0.8 + r() * 0.55, sc.meadowTuftColor);
    } else if (biome === 'alpine') {
      const c = r() < 0.5 ? sc.alpineTuftColors[0] : sc.alpineTuftColors[1];
      tuft = makeGrassTuft(0.75 + r() * 0.5, c);
    } else if (sc.exclusiveBackdrop === 'volcanic') {
      // Act 3 Molten Caldera: dark volcanic pebbles and ember-tinted tufts instead of snow.
      tuft = r() < 0.52 ? makeFgPebble(0.72 + r() * 0.45, 0x3b333d, false) : makeGrassTuft(0.65 + r() * 0.4, 0x7c4332);
    } else if (sc.exclusiveBackdrop === 'desert') {
      // Act 3 Pyramid Ridge: warm sandstone pebbles and golden desert scrub instead of snow.
      tuft = r() < 0.58 ? makeFgPebble(0.72 + r() * 0.45, 0xb87042, false) : makeGrassTuft(0.62 + r() * 0.35, 0xc99c52);
    }
    // Drifts stay out of the lanes where Gary, shrines and graves stand.
    else if (r() < 0.35 && (front || z < DECOR_FRONT_Z)) tuft = makeSnowDrift(0.45 + r() * 0.35, driftStyle);
    else tuft = makeGrassTuft(0.65 + r() * 0.4, 0xcfc89c);
    tuft.rotation.y = r() * Math.PI * 2;
    if (front) placeForegroundBelowLip(tuft, x, z, sim);
    else tuft.position.set(toX(x), y, z);
    clutterDecor.add(tuft);
  }

  // Low foreground rocks and occasional bushes in front of the lane for 2.5D diorama depth.
  let fgIdx = 0;
  for (let x = startX - 200; x < last; x += 240 + r() * 280) {
    fgIdx++;
    if (blocked(x) || onIceNear(x)) continue;
    const biome = biomeNear(x);
    const fgStyle: DecorStyle = { outline: 0.016, ink: biomeInk(biome), castShadow: true };
    const scale = 0.4 + r() * 0.38;
    let prop: THREE.Object3D;
    if (sc.snowCoveredProps) {
      prop = r() < 0.58 ? makeSnowyRock(scale, fgIdx, fgStyle) : makeSnowDrift(scale * 1.18, fgStyle);
    } else if (biome === 'meadow') {
      prop =
        r() < 0.3
          ? makeBush(
              0.5 + r() * 0.25,
              r() < 0.5,
              sc.meadowBushOverride ? sc.meadowBushOverride[fgIdx % sc.meadowBushOverride.length] : undefined,
              fgStyle,
            )
          : makeRock(scale, r() < 0.6, fgIdx, sc.meadowRockTone, fgStyle, theme);
    } else if (biome === 'alpine') prop = makeRock(scale, false, fgIdx, sc.alpineRockTone, fgStyle, theme);
    else if (sc.exclusiveBackdrop === 'volcanic') {
      prop = r() < 0.62 ? makeRock(scale, false, fgIdx, 0x3b333d, fgStyle, theme) : makeFgBasaltShard(scale * 1.45);
    } else if (sc.exclusiveBackdrop === 'desert') {
      prop = makeRock(scale, false, fgIdx, 0xb87042, fgStyle, theme);
    } else prop = r() < 0.6 ? makeSnowyRock(scale, fgIdx, fgStyle) : makeSnowDrift(scale * 1.2, fgStyle);
    prop.rotation.y = r() * Math.PI * 2;
    placeForegroundBelowLip(prop, x, FRONT_Z + 0.06 + r() * 0.28, sim);
    clutterDecor.add(prop);
  }

  // Sparse low-profile foreground parallax silhouettes tucked strictly under the front terrain lip (in front of FRONT_Z!).
  let lipIdx = 0;
  for (let x = startX - 260; x < last; x += 58 + r() * 78) {
    lipIdx++;
    if (blocked(x)) continue;
    if (r() < 0.3) continue;
    const biome = biomeNear(x);
    const scale = 0.72 + r() * 0.45;
    let prop: THREE.Object3D;
    if (sc.snowCoveredProps) {
      const pick = r();
      if (biome !== 'meadow' && pick < 0.34) prop = makeFgIceShard(scale);
      else if (pick < 0.68) prop = makeFgSnowMound(scale);
      else prop = makeFgPebble(scale, 0x8fa4b8, true);
    } else if (biome === 'meadow') {
      const pick = r();
      if (pick < 0.36) prop = makeFgGrassBlades(scale, sc.fgGrassColor);
      else if (pick < 0.62) prop = makeFgFernTip(scale, sc.fgFernColor);
      else if (pick < 0.74) prop = makeFgLowLeaf(scale, sc.fgMeadowLeafColor);
      else prop = makeFgPebble(scale, sc.fgMeadowPebbleColor);
    } else if (biome === 'alpine') {
      const pick = r();
      if (pick < 0.36) prop = makeFgFallenLeaves(scale, theme);
      else if (pick < 0.62) prop = makeFgPebble(scale, sc.fgAlpinePebbleColor);
      else if (pick < 0.82) prop = makeFgDryTwig(scale, theme);
      else prop = makeFgLowLeaf(scale, sc.fgAlpineLeafColor);
    } else if (sc.exclusiveBackdrop === 'volcanic') {
      const pick = r();
      if (pick < 0.46) prop = makeFgBasaltShard(scale);
      else if (pick < 0.82) prop = makeFgPebble(scale, 0x3b333d, false);
      else prop = makeFgLowLeaf(scale, 0x7a4232);
    } else if (sc.exclusiveBackdrop === 'desert') {
      const pick = r();
      if (pick < 0.68) prop = makeFgPebble(scale, 0xb87042, false);
      else prop = makeFgDryTwig(scale, theme);
    } else {
      const pick = r();
      if (pick < 0.55) prop = makeFgSnowMound(scale);
      else prop = makeFgPebble(scale, 0x9aa5b4, true);
    }
    prop.rotation.y = r() * Math.PI * 2;
    placeForegroundBelowLip(prop, x, FRONT_Z + 0.06 + r() * 0.28, sim);
    clutterDecor.add(prop);
  }
}

function sampleCloudLaneY(profile: readonly number[], minX: number, span: number, wx: number): number {
  const n = profile.length;
  if (n === 0) return 0;
  const t = THREE.MathUtils.clamp((wx - minX) / span, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(t));
  return THREE.MathUtils.lerp(profile[i], profile[i + 1], t - i);
}

/** Position every drifting cloud instance along its wrapped lane and the mountain's elevation profile. */
export function updateCloudBatches(backdrop: CloudBackdrop, drift: number) {
  const wrap = THREE.MathUtils.euclideanModulo;
  const { batches, minX, span, profile } = backdrop;
  for (const batch of batches) {
    const count = batch.inst.count;
    for (let i = 0; i < count; i++) {
      const c = batch.defs[i];
      const x = minX + wrap(c.baseX - minX + drift, span);
      const y = sampleCloudLaneY(profile, minX, span, x) + c.yOffset;
      _cloudPos.set(x, y, c.z);
      _cloudScale.setScalar(c.scale);
      _cloudMat.compose(_cloudPos, _cloudQuat, _cloudScale);
      batch.inst.setMatrixAt(i, _cloudMat);
    }
    batch.inst.instanceMatrix.needsUpdate = true;
  }
}

/** Build the instanced cloud backdrop lanes and their elevation profile. */
export function buildCloudBackdrop(
  sim: Sim,
  group: THREE.Group,
  cloudMat: THREE.Material,
  onDispose: OnDispose,
): CloudBackdrop {
  const r = seededRng(3);
  const minX = sim.level.surface[1].x;
  const maxX = sim.level.surface[sim.level.surface.length - 2].x;
  const startWorldX = toX(minX) - 55;
  const endWorldX = toX(maxX) + 55;
  const count = Math.max(12, Math.ceil((endWorldX - startWorldX) / 20));
  const laneMinX = startWorldX;
  const span = Math.max(endWorldX - startWorldX, count * 20 + 12);

  // Precompute a dense 64-sample elevation profile so drifting clouds smoothly track deep bowls & valleys.
  const samples = 64;
  const profile: number[] = [];
  for (let s = 0; s < samples; s++) {
    const wx = laneMinX + (span * s) / (samples - 1);
    const sx = THREE.MathUtils.clamp(fromX(wx), minX, maxX);
    profile.push(toY(sim.terrain.heightAt(sx)));
  }

  const byVariant: [CloudDef[], CloudDef[]] = [[], []];
  for (let i = 0; i < count; i++) {
    const x = startWorldX + i * 20 + r() * 12;
    const scale = 2.4 + r() * 2.1;
    // Frame clouds cleanly inside the upper sky band instead of clipping 30% above the viewport.
    const yOffset = 9.5 + r() * 12.5;
    const z = -125 - r() * 40;
    byVariant[i % 2].push({ baseX: x, yOffset, z, scale });
  }

  // Batch all 12–30 clouds into at most 2 InstancedMesh draw calls sharing this.cloudMat.
  const batches: CloudBatch[] = [];
  for (let v = 0; v < 2; v++) {
    const defs = byVariant[v];
    if (defs.length === 0) continue;
    const geo = buildCloudVariantGeo(v);
    if (!geo) continue;
    const inst = new THREE.InstancedMesh(geo, cloudMat, defs.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.frustumCulled = false;
    group.add(inst);
    batches.push({ inst, defs });
    onDispose(
      () => geo.dispose(),
      () => inst.dispose(),
    );
  }
  const backdrop: CloudBackdrop = { batches, minX: laneMinX, span, profile };
  updateCloudBatches(backdrop, 0);
  return backdrop;
}

export interface MarmotActor {
  rig: MarmotRig;
  x: number;
  facing: 1 | -1;
  beanie: boolean;
  gag?: MarmotGag;
  /** Gust reaction intensity (0..1) decayed over time when the player gusts near this marmot. */
  gustReact: number;
  gustDir: number;
  /** Optional wooden scorecard paddle popped up for a nearby death. */
  paddle?: THREE.Mesh;
  paddleTimer: number;
  eyeCoverTimer: number;
  cheerTimer: number;
  cheerTier: number;
  duckTimer: number;
  /** True for summit flash-mob marmots that pop up beside the flag once Gary wins. */
  summitParty?: boolean;
  /** Pop-up progress (0..1) for summit party marmots. */
  partyPop?: number;
}

export interface LandmarksResult {
  flag: THREE.Object3D;
  flagX: number;
  tent: THREE.Object3D;
  tentX: number;
  campGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  vignettes: ReturnType<typeof buildVignettes>;
  staticFlames: THREE.Object3D[];
  marmots: MarmotActor[];
  scorecardGeos: THREE.BufferGeometry[];
}

/**
 * Build a genuinely distinct per-mountain Base Camp shelter + bespoke trailhead props:
 * - meadow: cheerful meadow hiker tent + backpack
 * - ranger: timber ranger A-frame trailhead shelter + stacked firewood & axe stump
 * - lodge: snow-roofed alpine ski chalet hut + crossed skis rack
 * - cabana: bamboo-stilt thatched palm cabana + expedition supply crate
 * - oasis: striped saffron-and-crimson sun-canopy pavilion + woven rug & sandstone amphorae
 */
function buildThemedBaseCampShelter(
  style: BaseCampStyle,
  decor: THREE.Group,
  packX: number,
  packY: number,
  _fireX: number,
  _fireY: number,
  _onDispose: OnDispose,
): THREE.Object3D {
  if (style === 'meadow') {
    const pack = makeCampPack();
    pack.position.set(toX(packX), packY, -1.9);
    pack.rotation.y = 0.55;
    decor.add(pack);
    return makeCampTent();
  }

  const g = new THREE.Group();
  const opts = { outline: 0.02, castShadow: true };

  if (style === 'ranger') {
    // Timber Ranger Trailhead A-frame shelter with forest-green storm tarp & glowing wall lantern.
    for (const [px, pz] of [
      [-1.05, -0.75],
      [1.05, -0.75],
      [-1.05, 0.75],
      [1.05, 0.75],
    ] as const) {
      const post = part(new THREE.CylinderGeometry(0.08, 0.1, 1.95, 6), 0x6b4528, opts);
      post.position.set(px, 0.96, pz);
      g.add(post);
    }
    const backWall = part(new THREE.BoxGeometry(2.15, 1.45, 0.14), 0x7a5132, opts);
    backWall.position.set(0, 0.74, -0.75);
    const roofL = part(new THREE.BoxGeometry(1.48, 0.12, 1.9), 0x3b6e52, opts);
    roofL.position.set(-0.62, 2.02, 0);
    roofL.rotation.z = 0.42;
    const roofR = part(new THREE.BoxGeometry(1.48, 0.12, 1.9), 0x2f5a42, opts);
    roofR.position.set(0.62, 2.02, 0);
    roofR.rotation.z = -0.42;
    const ridgeBeam = part(new THREE.CylinderGeometry(0.07, 0.07, 2.05, 6), 0x5c381f, opts);
    ridgeBeam.rotation.x = Math.PI / 2;
    ridgeBeam.position.set(0, 2.34, 0);
    const lantern = part(new THREE.BoxGeometry(0.24, 0.34, 0.24), 0xffd25a, {
      outline: 0.014,
      emissive: 0xffa624,
      castShadow: false,
    });
    lantern.position.set(0.95, 1.65, 0.85);
    g.add(backWall, roofL, roofR, ridgeBeam, lantern);

    // Side prop: stacked firewood logs & ranger pack.
    const logStack = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const log = part(new THREE.CylinderGeometry(0.11, 0.12, 0.78, 6), i % 2 ? 0x7c4e2e : 0x663e24, opts);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.12 + (i >= 3 ? 0.19 : 0), (i % 3 - 1) * 0.22);
      logStack.add(log);
    }
    logStack.position.set(toX(packX), packY, -1.85);
    decor.add(logStack);
    return g;
  }

  if (style === 'lodge') {
    // Polar Alpine Ski-Lodge Hut with thick snow-laden chalet roof, warm window, and crossed skis rack!
    const walls = part(new THREE.BoxGeometry(2.15, 1.68, 1.65), 0x825536, opts);
    walls.position.y = 0.84;
    const roof = part(new THREE.ConeGeometry(1.88, 1.15, 4), 0xb83834, opts);
    roof.position.y = 2.22;
    roof.rotation.y = Math.PI / 4;
    const snowCap = part(new THREE.ConeGeometry(1.94, 0.76, 4), 0xf4faff, {
      outline: 0.018,
      emissive: 0x1c2838,
      castShadow: false,
    });
    snowCap.position.y = 2.42;
    snowCap.rotation.y = Math.PI / 4;
    const winFrame = part(new THREE.BoxGeometry(0.68, 0.56, 0.12), 0x4c3020, opts);
    winFrame.position.set(0.32, 1.0, 0.84);
    const winPane = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.42, 0.15),
      toon(0xffe07a, { emissive: 0xffb338 }),
    );
    winPane.position.set(0.32, 1.0, 0.85);
    const door = part(new THREE.BoxGeometry(0.56, 1.08, 0.1), 0x5c3a22, opts);
    door.position.set(-0.48, 0.54, 0.84);
    g.add(walls, roof, snowCap, winFrame, winPane, door);

    // Side prop: crossed racing skis & poles planted in a snowdrift.
    const skiRack = new THREE.Group();
    for (const [rz, col] of [
      [-0.22, 0xe63946],
      [0.24, 0x38c6e8],
    ] as const) {
      const ski = part(new THREE.BoxGeometry(0.14, 1.55, 0.05), col, opts);
      ski.position.set(0, 0.76, 0);
      ski.rotation.z = rz;
      skiRack.add(ski);
    }
    skiRack.position.set(toX(packX), packY, -1.85);
    decor.add(skiRack);
    return g;
  }

  if (style === 'cabana') {
    // Tropical Expedition Bamboo Cabana with woven palm-frond thatch roof & volcanic research crate!
    for (const [px, pz] of [
      [-0.95, -0.7],
      [0.95, -0.7],
      [-0.95, 0.7],
      [0.95, 0.7],
    ] as const) {
      const bamboo = part(new THREE.CylinderGeometry(0.075, 0.09, 2.05, 6), 0xc4a254, opts);
      bamboo.position.set(px, 1.02, pz);
      g.add(bamboo);
    }
    const deck = part(new THREE.BoxGeometry(2.15, 0.2, 1.65), 0x8f6236, opts);
    deck.position.y = 0.36;
    const thatchBot = part(new THREE.ConeGeometry(1.85, 0.82, 7), 0xd4a448, opts);
    thatchBot.position.y = 2.15;
    const thatchTop = part(new THREE.ConeGeometry(1.25, 0.65, 7), 0x3a944a, opts);
    thatchTop.position.y = 2.6;
    g.add(deck, thatchBot, thatchTop);

    // Side prop: volcanic field pack + research crate.
    const crate = part(new THREE.BoxGeometry(0.76, 0.56, 0.62), 0x7c5534, opts);
    crate.position.set(toX(packX), packY + 0.28, -1.9);
    crate.rotation.y = 0.3;
    decor.add(crate);
    return g;
  }

  // 'oasis': Saffron & crimson striped Oasis Sun-Canopy Pavilion + terracotta amphorae & woven rug!
  for (const [px, pz] of [
    [-1.1, -0.78],
    [1.1, -0.78],
    [-1.1, 0.78],
    [1.1, 0.78],
  ] as const) {
    const pole = part(new THREE.CylinderGeometry(0.06, 0.075, 2.1, 6), 0xa86b3a, opts);
    pole.position.set(px, 1.05, pz);
    const finial = part(new THREE.SphereGeometry(0.11, 7, 5), 0xf4c44e, { outline: 0.012, emissive: 0x422a06 });
    finial.position.set(px, 2.15, pz);
    g.add(pole, finial);
  }
  const canopy = part(new THREE.ConeGeometry(1.9, 0.85, 4), 0xe6a63c, opts);
  canopy.position.y = 2.28;
  canopy.rotation.y = Math.PI / 4;
  const trimBand = part(new THREE.BoxGeometry(2.38, 0.26, 1.72), 0xc44336, opts);
  trimBand.position.y = 1.88;
  const rug = part(new THREE.BoxGeometry(2.05, 0.06, 1.45), 0xa8383b, { outline: 0.012, castShadow: false });
  rug.position.y = 0.05;
  g.add(canopy, trimBand, rug);

  // Side prop: twin terracotta desert amphorae jars.
  const jars = new THREE.Group();
  for (const [jx, jz, sc] of [
    [-0.18, 0, 1.0],
    [0.24, 0.16, 0.78],
  ] as const) {
    const jar = part(new THREE.CylinderGeometry(0.14 * sc, 0.22 * sc, 0.62 * sc, 8), 0xc87442, opts);
    jar.position.set(jx, 0.31 * sc, jz);
    jars.add(jar);
  }
  jars.position.set(toX(packX), packY, -1.9);
  decor.add(jars);
  return g;
}

/** Build a theme-matched camp hearth/brazier whose flickering flame mesh is named `'flame'`. */
function buildThemedCampHearth(style: BaseCampStyle): THREE.Object3D {
  if (style === 'meadow' || style === 'ranger') return makeCampfire();
  const g = new THREE.Group();
  const opts = { outline: 0.018, castShadow: true };
  if (style === 'lodge') {
    // Cast-iron alpine warming stove barrel with glowing grate & tall flame.
    const stove = part(new THREE.CylinderGeometry(0.32, 0.36, 0.65, 8), 0x364252, opts);
    stove.position.y = 0.32;
    const coals = part(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8), 0xff621a, {
      outline: false,
      emissive: 0xff4500,
    });
    coals.position.y = 0.65;
    g.add(stove, coals);
  } else if (style === 'cabana') {
    // Carved basalt tiki fire-brazier pedestal.
    const ped = part(new THREE.CylinderGeometry(0.36, 0.28, 0.72, 6), 0x3b333d, opts);
    ped.position.y = 0.36;
    const bowl = part(new THREE.CylinderGeometry(0.42, 0.28, 0.22, 6), 0x4f444e, opts);
    bowl.position.y = 0.74;
    g.add(ped, bowl);
  } else {
    // Golden bronze desert fire-bowl on tripod legs.
    const bowl = part(new THREE.CylinderGeometry(0.42, 0.22, 0.28, 10), 0xc98b32, opts);
    bowl.position.y = 0.56;
    const stand = part(new THREE.CylinderGeometry(0.14, 0.34, 0.48, 6), 0x8f5d24, opts);
    stand.position.y = 0.24;
    g.add(stand, bowl);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.58, 7),
    toon(0xffa82b, { emissive: 0xff6600 }),
  );
  flame.name = 'flame';
  flame.position.y = style === 'cabana' ? 1.05 : 0.92;
  g.add(flame);
  return g;
}

/** Base camp sign/tent/pack/fire, the summit flag, and the handcrafted vignettes along the trail. */
export function buildLandmarks(
  sim: Sim,
  group: THREE.Group,
  decor: THREE.Group,
  biomes: BiomeMap,
  onDispose: OnDispose,
): LandmarksResult {
  // The sun itself is drawn by SunView (it keeps its place on screen rather than in the world).
  const { start, summitX } = sim.level;
  const cfg = getTheme(sim.level.visualTheme).baseCamp;
  const sign = makeSign(cfg.signTitle, { subtitle: cfg.signSub, snowy: cfg.snowySign });
  sign.position.set(toX(start.x - 140), toY(sim.terrain.heightAt(start.x - 140)), -1.2);
  group.add(sign);
  if (typeof sign.userData.dispose === 'function') onDispose(sign.userData.dispose as () => void);

  const tentX = start.x - 235;
  const tentY = toY(sim.terrain.heightAt(tentX)) - 0.04;
  const fireX = start.x - 85;
  const fireY = toY(sim.terrain.heightAt(fireX)) - 0.02;
  const packX = start.x - 185;
  const packY = toY(sim.terrain.heightAt(packX)) - 0.02;

  const tent = buildThemedBaseCampShelter(cfg.style, decor, packX, packY, fireX, fireY, onDispose);
  tent.name = 'campTent';
  tent.position.set(toX(tentX), tentY, -2.5);
  tent.rotation.y = cfg.style === 'meadow' ? 0.38 : 0.14;
  group.add(tent);

  const campfire = buildThemedCampHearth(cfg.style);
  campfire.position.set(toX(fireX), fireY, -2.1);
  group.add(campfire);
  const campGlow = makeGlowMesh(1.45, cfg.glowColor, 0.34);
  campGlow.name = 'campGlow';
  campGlow.visible = glowsEnabled();
  campGlow.position.set(toX(fireX), fireY + 0.52, -2.02);
  group.add(campGlow);
  onDispose(() => campGlow.material.dispose());
  const staticFlames: THREE.Object3D[] = [];
  const campFlame = campfire.getObjectByName('flame');
  if (campFlame) staticFlames.push(campFlame);

  // Planted a step before the finish and well back in its own lane, sunk cleanly on sloped crowns.
  const flagX = summitX - SUMMIT_FLAG_BACK_PX;
  const { group: summitFlag, flag } = makeSummitFlag();
  summitFlag.name = 'summitFlag';
  summitFlag.position.set(toX(flagX), slopeSinkY(sim, flagX, 0.22, 0.05), SUMMIT_FLAG_Z);
  summitFlag.rotation.y = Math.PI;
  group.add(summitFlag);
  const vignettes = buildVignettes(sim, group, decor, biomes);
  onDispose(() => vignettes.dispose());

  // Marmot spectators watch the climb from behind the lane, plus 2 Summit Party marmots that pop up on win!
  const marmots: MarmotActor[] = [];
  const summitPartyDefs: readonly { x: number; facing: 1 | -1; z: number; beanie: boolean; summitParty: true }[] = [
    { x: summitX - 185, facing: 1, z: -2.35, beanie: true, summitParty: true },
    { x: summitX - 55, facing: -1, z: -2.15, beanie: false, summitParty: true },
  ];
  const marmotDefs: readonly {
    x: number;
    facing?: 1 | -1;
    z?: number;
    beanie?: boolean;
    gag?: MarmotGag;
    summitParty?: boolean;
  }[] = [...(sim.level.marmots ?? []), ...summitPartyDefs];
  const scorecardGeos: THREE.BufferGeometry[] = [];
  let scorecardAtlas: ReturnType<typeof makeScorecardAtlas> | null = null;
  if (marmotDefs.length > 0) {
    scorecardAtlas = makeScorecardAtlas();
    onDispose(scorecardAtlas.dispose);
    for (let i = 0; i < SCORECARD_LABELS.length; i++) {
      const geo = scorecardGeo(i);
      scorecardGeos.push(geo);
      onDispose(() => geo.dispose());
    }
  }
  for (const cameo of marmotDefs) {
    const rig = makeMarmot({ beanie: cameo.beanie, gag: cameo.gag });
    const facing = cameo.facing ?? 1;
    rig.root.scale.setScalar(0.95);
    const groundY = toY(topSurfaceY(sim, cameo.x));
    rig.root.position.set(toX(cameo.x), groundY, cameo.z ?? -2.1);
    rig.root.userData.baseY = groundY;
    rig.root.userData.baseRotY = facing * 1.23;
    rig.root.rotation.y = facing * 1.23;
    if (cameo.summitParty) {
      rig.root.name = 'summitPartyMarmot';
      rig.root.visible = false;
    }
    let paddle: THREE.Mesh | undefined;
    if (scorecardAtlas && scorecardGeos.length > 0) {
      paddle = new THREE.Mesh(scorecardGeos[0], scorecardAtlas.material);
      paddle.name = 'scorecard';
      paddle.position.set(0.06, 0.98, 0.12);
      paddle.scale.setScalar(0.92);
      paddle.rotation.y = -facing * 1.23;
      paddle.castShadow = false;
      paddle.receiveShadow = false;
      paddle.visible = false;
      rig.root.add(paddle);
    }
    group.add(rig.root);
    const geometries = new Set<THREE.BufferGeometry>();
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && m !== paddle) geometries.add(m.geometry);
    });
    for (const geometry of geometries) onDispose(() => geometry.dispose());
    marmots.push({
      rig,
      x: cameo.x,
      facing,
      beanie: Boolean(cameo.beanie),
      gag: cameo.gag,
      gustReact: 0,
      gustDir: 1,
      paddle,
      paddleTimer: 0,
      eyeCoverTimer: 0,
      cheerTimer: 0,
      cheerTier: 0,
      duckTimer: 0,
      summitParty: cameo.summitParty,
      partyPop: 0,
    });
  }
  return { flag, flagX, tent, tentX, campGlow, vignettes, staticFlames, marmots, scorecardGeos };
}

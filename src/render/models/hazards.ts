import * as THREE from 'three';
import type { BoulderSkinId, PowerFxId } from '../../sim/citations';
import { DEFAULT_BIOME_MAP, type BiomeMap } from '../biomes';
import { part, toon } from '../materials';
import { getPowerFxRecipe } from '../power-fx-themes';
import { cloneAsset } from '../assets';
import { addBakedParts, bakeRigidGroup, COLORS, facet, type BakedPart } from './shared';
import { BOULDER_SKIN_HALO, buildBoulderSkinModel } from './power-cosmetics';

// ------------------------------------------------------------------ Beehive & Cartoon Bees

export interface BeehiveRig {
  root: THREE.Group;
  hive: THREE.Group;
  drip: THREE.Mesh;
}

export interface BeeRig {
  root: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
}

function makeOverhangingBranchGeo(): THREE.TubeGeometry {
  // Arches leftward and forward from the offset trunk (x=1.26, z=-2.2) out over the trail (x=0, z=0) so the hive
  // clearly dangles in open air from an overhanging bough instead of merging against the trunk silhouette.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.26, 0.78, -2.2),
    new THREE.Vector3(0.84, 0.84, -1.35),
    new THREE.Vector3(0.34, 0.7, -0.52),
    new THREE.Vector3(0.0, 0.54, 0.0),
    new THREE.Vector3(-0.34, 0.62, 0.14),
  ]);
  return new THREE.TubeGeometry(curve, 14, 0.085, 7, false);
}

const BEEHIVE_GEO = {
  trunk: new THREE.CylinderGeometry(0.16, 0.24, 5.2, 8),
  canopy: new THREE.DodecahedronGeometry(0.75, 1),
  branch: makeOverhangingBranchGeo(),
  twig: new THREE.CylinderGeometry(0.03, 0.048, 0.55, 6),
  leaf: new THREE.SphereGeometry(0.18, 8, 6),
  ringTop: new THREE.TorusGeometry(0.24, 0.095, 8, 16),
  ringMid: new THREE.TorusGeometry(0.32, 0.11, 8, 16),
  ringLow: new THREE.TorusGeometry(0.27, 0.1, 8, 16),
  capTop: new THREE.SphereGeometry(0.24, 12, 8),
  capBot: new THREE.SphereGeometry(0.22, 12, 8),
  hole: new THREE.SphereGeometry(0.105, 10, 8),
  drip: new THREE.ConeGeometry(0.055, 0.17, 7),
};

const BEE_GEO = {
  body: new THREE.SphereGeometry(0.09, 10, 8),
  stripe: new THREE.TorusGeometry(0.072, 0.022, 6, 12),
  stinger: new THREE.ConeGeometry(0.025, 0.075, 5),
  wing: new THREE.SphereGeometry(0.065, 8, 6),
};

export type BeehiveFoliage = 'meadow' | 'autumn' | 'frost';

const BEEHIVE_FOLIAGE_TONES: Record<BeehiveFoliage, readonly [number, number, number, number]> = {
  meadow: [0x4f9937, 0x5caa3f, 0x43872e, 0x4f9937],
  autumn: [0xc8552a, 0xd98e2b, 0xa83b26, 0xd4762a],
  frost: [0x3e5d84, 0x4e6e94, 0x2d4b73, 0x4a6b92],
};

const beehiveTreeCache = new Map<BeehiveFoliage, BakedPart[]>();
let beehiveHiveCache: BakedPart[] | null = null;

function buildBeehiveTree(foliage: BeehiveFoliage): THREE.Group {
  const [c1, c2, c3, leafTone] = BEEHIVE_FOLIAGE_TONES[foliage];
  const treeSrc = new THREE.Group();
  // Offset tree behind & beside the hive so the hanging hive silhouette pops cleanly against open sky.
  const trunk = part(BEEHIVE_GEO.trunk, 0x6b472a, { outline: 0.022, castShadow: true });
  trunk.position.set(1.38, -1.5, -2.25);
  trunk.rotation.z = 0.06;
  treeSrc.add(trunk);

  for (const [cx, cy, cz, sc, tone] of [
    [1.32, 1.55, -2.25, 1.15, c1],
    [0.68, 1.28, -2.1, 0.86, c2],
    [1.92, 1.22, -2.35, 0.84, c3],
  ] as const) {
    const puff = part(BEEHIVE_GEO.canopy, tone, { outline: 0.022, castShadow: false });
    puff.scale.set(1.15 * sc, 0.92 * sc, 0.95 * sc);
    puff.position.set(cx, cy, cz);
    treeSrc.add(puff);
  }

  // Curved overhanging bough sweeping forward & left from the trunk to suspend the hive at (0, 0.48, 0).
  const branch = part(BEEHIVE_GEO.branch, 0x6b472a, { outline: 0.022, castShadow: true });
  treeSrc.add(branch);

  const twig = part(BEEHIVE_GEO.twig, 0x6b472a, { outline: 0.022, castShadow: false });
  twig.position.set(0.68, 0.96, -1.1);
  twig.rotation.z = -0.55;
  treeSrc.add(twig);

  for (const [lx, ly, lz, sc] of [
    [0.82, 1.12, -1.06, 1.05],
    [0.24, 0.82, -0.42, 0.95],
    [-0.38, 0.68, 0.16, 1.0],
  ] as const) {
    const leaf = part(BEEHIVE_GEO.leaf, leafTone, { outline: 0.022, castShadow: false });
    leaf.scale.set(1.25 * sc, 0.72 * sc, 0.9 * sc);
    leaf.position.set(lx, ly, lz);
    treeSrc.add(leaf);
  }
  return treeSrc;
}

function buildBeehiveHive(): THREE.Group {
  const hiveSrc = new THREE.Group();
  const honeyA = 0xf4b62a;
  const honeyB = 0xe39b1c;
  const capTop = part(BEEHIVE_GEO.capTop, honeyA, { outline: 0.022 });
  capTop.position.y = -0.18;
  const ringTop = part(BEEHIVE_GEO.ringTop, honeyB, { outline: 0.022 });
  ringTop.rotation.x = Math.PI / 2;
  ringTop.position.y = -0.26;
  const ringMid = part(BEEHIVE_GEO.ringMid, honeyA, { outline: 0.022 });
  ringMid.rotation.x = Math.PI / 2;
  ringMid.position.y = -0.44;
  const ringLow = part(BEEHIVE_GEO.ringLow, honeyB, { outline: 0.022 });
  ringLow.rotation.x = Math.PI / 2;
  ringLow.position.y = -0.62;
  const capBot = part(BEEHIVE_GEO.capBot, honeyA, { outline: 0.022 });
  capBot.scale.set(1, 0.8, 1);
  capBot.position.y = -0.74;

  // Dark entrance hole facing slightly toward camera.
  const hole = new THREE.Mesh(BEEHIVE_GEO.hole, toon(0x281c14));
  hole.scale.set(0.95, 1.25, 0.6);
  hole.position.set(-0.08, -0.48, 0.34);
  hiveSrc.add(capTop, ringTop, ringMid, ringLow, capBot, hole);
  return hiveSrc;
}

function getBeehiveBaked(foliage: BeehiveFoliage) {
  let tree = beehiveTreeCache.get(foliage);
  if (!tree) {
    tree = bakeRigidGroup(buildBeehiveTree(foliage));
    beehiveTreeCache.set(foliage, tree);
  }
  beehiveHiveCache ??= bakeRigidGroup(buildBeehiveHive());
  return { tree, hive: beehiveHiveCache };
}

/** Golden ribbed storybook beehive hanging from an overhanging branch (zero per-spawn GPU allocations). */
export function makeBeehive(foliage: BeehiveFoliage = 'meadow'): BeehiveRig {
  const baked = getBeehiveBaked(foliage);
  const root = new THREE.Group();
  addBakedParts(root, baked.tree);

  // Hanging ribbed hive pivoted at the branch attachment so it swings when Gary pokes it.
  const hive = new THREE.Group();
  hive.position.set(0, 0.48, 0);
  addBakedParts(hive, baked.hive);
  root.add(hive);

  // Glossy golden honey droplet dangling beneath the hive (pulses gently each frame).
  const drip = new THREE.Mesh(BEEHIVE_GEO.drip, toon(0xffcf33, { emissive: 0x5c3a00 }));
  drip.rotation.z = Math.PI;
  drip.position.set(0.06, -0.94, 0.04);
  hive.add(drip);

  return { root, hive, drip };
}

/** A single pooled cartoon bee (striped body + translucent fluttering wings). */
export function makeCartoonBee(): BeeRig {
  const root = new THREE.Group();
  const body = part(BEE_GEO.body, 0xffd22b, { outline: 0.015, castShadow: false });
  body.scale.set(1.35, 0.92, 0.92);
  root.add(body);

  for (const sx of [-0.035, 0.03]) {
    const stripe = new THREE.Mesh(BEE_GEO.stripe, toon(COLORS.ink));
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = sx;
    root.add(stripe);
  }

  const stinger = new THREE.Mesh(BEE_GEO.stinger, toon(COLORS.ink));
  stinger.rotation.z = Math.PI / 2;
  stinger.position.x = -0.145;
  root.add(stinger);

  const wingMat = toon(0xf6fbff, { transparent: true, opacity: 0.82 });
  const wingL = new THREE.Mesh(BEE_GEO.wing, wingMat);
  wingL.scale.set(0.75, 1.35, 0.3);
  wingL.position.set(0.01, 0.09, 0.055);
  const wingR = new THREE.Mesh(BEE_GEO.wing, wingMat);
  wingR.scale.set(0.75, 1.35, 0.3);
  wingR.position.set(0.01, 0.09, -0.055);
  root.add(wingL, wingR);

  return { root, wingL, wingR };
}

// ------------------------------------------------------------------ Boulder

/** How many directions a rock's reach is measured in (see fitRockToCircle). */
export const ROCK_REACH_STEPS = 72;

/**
 * The physics boulder is a circle; the rock model isn't round. Centre the model on the middle of its outline
 * (as seen side-on, the plane it rolls in) and size it so its average radius is the circle's, r.
 * Returns how far it reaches from the centre in each of ROCK_REACH_STEPS directions around its own z axis
 * (direction k is at angle 2πk/steps), so the view can sit it on the ground whichever way it has rolled.
 * Call before adding the model to its group.
 */
export function fitRockToCircle(model: THREE.Object3D, r: number): Float32Array {
  model.updateMatrixWorld(true);
  const xs: number[] = [];
  const ys: number[] = [];
  const v = new THREE.Vector3();
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === 'outline') return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      xs.push(v.x);
      ys.push(v.y);
    }
  });
  const n = ROCK_REACH_STEPS;
  const reachFrom = (cx: number, cy: number) => {
    const reach = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const ux = Math.cos((2 * Math.PI * k) / n);
      const uy = Math.sin((2 * Math.PI * k) / n);
      let best = -Infinity;
      for (let i = 0; i < xs.length; i++) best = Math.max(best, (xs[i] - cx) * ux + (ys[i] - cy) * uy);
      reach[k] = best;
    }
    return reach;
  };
  // The outline's middle (its Steiner point): the centre that keeps the rock's wobble as it rolls smallest.
  const first = reachFrom(0, 0);
  let cx = 0;
  let cy = 0;
  first.forEach((h, k) => {
    cx += (2 / n) * h * Math.cos((2 * Math.PI * k) / n);
    cy += (2 / n) * h * Math.sin((2 * Math.PI * k) / n);
  });
  const reach = reachFrom(cx, cy);
  const s = r / (reach.reduce((a, h) => a + h, 0) / n);
  // New transform = scale(s) · translate(−c) · old (s is uniform, so it commutes with the rotation).
  model.position.set((model.position.x - cx) * s, (model.position.y - cy) * s, model.position.z * s);
  model.scale.multiplyScalar(s);
  return reach.map((h) => h * s);
}

/** Sky rocks' halos, one per size, shared (a new one per rock stayed on the GPU after the rock was gone). */
const haloShapes = new Map<number, THREE.TorusGeometry>();
/** Sunny Foothills displaced boulder shapes, pooled across 6 variants per radius so GPU geometry counts stay flat. */
const sunnyBoulderShapes = new Map<string, THREE.BufferGeometry>();

const BOULDER_TINT = {
  meadow: 0x8d7b6b,
  alpine: 0x8e877f,
  ridge: 0xa6afbe,
} as const;

/** A lumpy low-poly boulder matching its physics circle radius r (units). */
export function makeBoulder(
  r: number,
  god: boolean,
  variant = 0,
  simX = 3400,
  biomes: BiomeMap = DEFAULT_BIOME_MAP,
  powerFxId: PowerFxId = 'classic',
  boulderSkinId: BoulderSkinId = 'classic',
) {
  const group = new THREE.Group();
  const customGodSkin = god && boulderSkinId !== 'classic';

  if (customGodSkin) {
    const model = buildBoulderSkinModel(boulderSkinId);
    group.userData.reach = fitRockToCircle(model, r);
    group.add(model);
    let ring = haloShapes.get(r);
    if (!ring) haloShapes.set(r, (ring = new THREE.TorusGeometry(r * 1.25, 0.05, 6, 24)));
    const haloSpec = BOULDER_SKIN_HALO[boulderSkinId];
    const halo = new THREE.Mesh(ring, toon(haloSpec.color, { emissive: haloSpec.emissive }));
    halo.name = 'halo';
    group.add(halo);
    return group;
  }

  const boulderFx = god ? getPowerFxRecipe(powerFxId).boulder : null;
  const stoneColor = boulderFx ? boulderFx.stone : BOULDER_TINT[biomes.at(simX)];
  const stoneEmissive = boulderFx ? boulderFx.stoneEmissive : 0;
  // Sunny Foothills uses the chunky displaced low-poly icosahedron so rolling boulders avoid rock3's boxy vertical seam
  // while leaving Mt. Blunder and other mountains completely unchanged.
  const model =
    biomes.theme === 'sunny'
      ? null
      : cloneAsset('rock3', {
          radius: r * 1.06,
          scaleXYZ: [1.0, 1.08, 1.0],
          groundBase: false,
          outline: 0.032,
          tint: stoneColor,
          emissive: stoneEmissive,
        });

  if (model) {
    // Vary the static orientation per boulder so consecutive rolling rocks look distinct.
    model.rotation.set((variant % 3) * 0.9, (variant % 5) * 1.2, 0);
    group.userData.reach = fitRockToCircle(model, r);
    group.add(model);
  } else {
    const slot = ((Math.trunc(variant) % 6) + 6) % 6;
    const key = `${Math.round(r * 100)}:${slot}`;
    let geo = sunnyBoulderShapes.get(key);
    if (!geo) {
      const g = new THREE.IcosahedronGeometry(r, 1);
      const pos = g.attributes.position;
      const v = new THREE.Vector3();
      const seed = slot * 1.73;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const n = 1 + 0.12 * Math.sin(v.x * 9.1 + v.y * 5.3 + seed) * Math.cos(v.z * 7.7 - seed * 0.5);
        v.multiplyScalar(n);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      geo = facet(g);
      if (geo !== g) g.dispose();
      sunnyBoulderShapes.set(key, geo);
    }
    const mesh = part(geo, stoneColor, { outline: 0.036, emissive: stoneEmissive });
    group.userData.reach = fitRockToCircle(mesh, r);
    group.add(mesh);
  }

  if (god && boulderFx) {
    let ring = haloShapes.get(r);
    if (!ring) haloShapes.set(r, (ring = new THREE.TorusGeometry(r * 1.25, 0.05, 6, 24)));
    const halo = new THREE.Mesh(ring, toon(boulderFx.halo, { emissive: boulderFx.haloEmissive }));
    halo.name = 'halo';
    group.add(halo);
  }
  return group;
}

// ------------------------------------------------------------------ Storm Cloud

// Faceted 3D electric spark crystal shared by every storm cloud and hand-fizz warning.
const SPARKLE_GEO = (() => {
  const g = new THREE.OctahedronGeometry(0.11, 0);
  g.scale(0.68, 1.32, 0.52);
  return facet(g);
})();
const SPARKLE_MAT = toon(0xfff48c, { emissive: 0xffd23f });

/** A crisp faceted 3D electric spark crystal. */
export function makeSparkle() {
  return new THREE.Mesh(SPARKLE_GEO, SPARKLE_MAT);
}

const STORM_GEO = {
  puff: new THREE.SphereGeometry(1, 14, 10),
  glow: new THREE.PlaneGeometry(3.5, 2.2),
  rain: new THREE.PlaneGeometry(0.055, 0.72),
};
const STORM_RAIN_MAT = new THREE.MeshBasicMaterial({
  color: 0xaad8ff,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  side: THREE.DoubleSide,
});
let stormGlowTex: THREE.CanvasTexture | null | undefined;
function getStormGlowTex(): THREE.CanvasTexture | null {
  if (stormGlowTex !== undefined) return stormGlowTex;
  if (typeof document === 'undefined') return (stormGlowTex = null);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 244, 148, 0.95)');
  grad.addColorStop(0.42, 'rgba(255, 198, 56, 0.45)');
  grad.addColorStop(1, 'rgba(255, 184, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (stormGlowTex = tex);
}

let stormCloudBakedCache: BakedPart[] | null = null;

function getStormCloudBaked(): BakedPart[] {
  if (stormCloudBakedCache) return stormCloudBakedCache;
  const src = new THREE.Group();
  // Sculpted 3-tier miniature cumulonimbus harmonizing with Mt. Blunder's volumetric Supercell:
  // 1) High sunlit slate-silver anvil turret crown.
  for (const [x, y, z, rx, ry, rz] of [
    [-0.22, 0.56, -0.06, 0.52, 0.44, 0.42],
    [0.24, 0.62, -0.04, 0.58, 0.48, 0.46],
    [0.02, 0.42, 0.04, 0.66, 0.48, 0.48],
  ] as const) {
    const puff = part(STORM_GEO.puff, 0x7c8aa8, { outline: 0.024, castShadow: false, emissive: 0x1d2336 });
    puff.scale.set(rx, ry, rz);
    puff.position.set(x, y, z);
    src.add(puff);
  }
  // 2) Mid steel-indigo billowing shoulders.
  for (const [x, y, z, rx, ry, rz] of [
    [-0.86, 0.16, -0.04, 0.58, 0.44, 0.48],
    [-0.28, 0.14, 0.04, 0.68, 0.48, 0.52],
    [0.36, 0.16, 0.02, 0.66, 0.46, 0.5],
    [0.88, 0.1, -0.05, 0.54, 0.4, 0.44],
  ] as const) {
    const puff = part(STORM_GEO.puff, 0x505a76, { outline: 0.024, castShadow: false, emissive: 0x131726 });
    puff.scale.set(rx, ry, rz);
    puff.position.set(x, y, z);
    src.add(puff);
  }
  // 3) Dark brooding charcoal storm belly (flat-bottomed thunderhead shelf).
  for (const [x, y, z, rx, ry, rz] of [
    [-0.84, -0.22, 0.08, 0.54, 0.28, 0.46],
    [-0.24, -0.28, 0.12, 0.68, 0.3, 0.52],
    [0.34, -0.26, 0.1, 0.64, 0.3, 0.5],
    [0.82, -0.22, 0.06, 0.5, 0.26, 0.44],
  ] as const) {
    const puff = part(STORM_GEO.puff, 0x2f354a, { outline: 0.026, castShadow: false, emissive: 0x0b0e18 });
    puff.scale.set(rx, ry, rz);
    puff.position.set(x, y, z);
    src.add(puff);
  }
  stormCloudBakedCache = bakeRigidGroup(src);
  return stormCloudBakedCache;
}

/**
 * A sculpted 3-tier storm thunderhead with 3D crackling spark crystals and rain wisps.
 * Exposes 'sparkle' children, 'rainStreak' wisps, and 'chargeGlow' beneath the anvil belly.
 */
export function makeStormCloud(): THREE.Group {
  const g = new THREE.Group();
  addBakedParts(g, getStormCloudBaked());

  const glowMat = new THREE.MeshBasicMaterial({
    color: getStormGlowTex() ? 0xffffff : 0xffe45e,
    map: getStormGlowTex(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const chargeGlow = new THREE.Mesh(STORM_GEO.glow, glowMat);
  chargeGlow.name = 'chargeGlow';
  chargeGlow.position.set(0, -0.5, 0.35);
  chargeGlow.renderOrder = 2;
  g.add(chargeGlow);

  for (const [x, y, z, rz] of [
    [-0.74, -0.18, 0.58, 0.38],
    [-0.24, 0.24, 0.62, -0.45],
    [0.18, -0.28, 0.65, 0.25],
    [0.64, 0.14, 0.58, -0.32],
    [0.92, -0.14, 0.54, 0.52],
  ] as const) {
    const sparkle = makeSparkle();
    sparkle.name = 'sparkle';
    sparkle.position.set(x, y, z);
    sparkle.rotation.z = rz;
    g.add(sparkle);
  }

  // Subtle slanting drizzle streaks beneath the storm belly (animated in storm-view.ts).
  for (const [rx, rz] of [
    [-0.58, -0.18],
    [0.02, 0.12],
    [0.56, -0.08],
  ] as const) {
    const drop = new THREE.Mesh(STORM_GEO.rain, STORM_RAIN_MAT);
    drop.name = 'rainStreak';
    drop.position.set(rx, -0.78, rz);
    drop.rotation.z = -0.18;
    drop.renderOrder = 1;
    g.add(drop);
  }
  return g;
}

// ------------------------------------------------------------------ Coin & Fish

let coinGlowTex: THREE.CanvasTexture | null | undefined;
function getCoinGlowTex(): THREE.CanvasTexture | null {
  if (coinGlowTex !== undefined) return coinGlowTex;
  if (typeof document === 'undefined') return (coinGlowTex = null);
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 250, 196, 0.92)');
  grad.addColorStop(0.38, 'rgba(255, 222, 92, 0.45)');
  grad.addColorStop(1, 'rgba(255, 200, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (coinGlowTex = tex);
}

// The coin is made again every climb, so it shares its shapes and materials rather than leaving new ones on the GPU.
const COIN = {
  disc: new THREE.CylinderGeometry(0.36, 0.36, 0.1, 20),
  rim: new THREE.TorusGeometry(0.34, 0.048, 8, 22),
  boss: new THREE.OctahedronGeometry(0.14, 0),
  glowPlane: new THREE.PlaneGeometry(1.55, 1.55),
  mote: facet(new THREE.OctahedronGeometry(0.085, 0)),
  moteMat: new THREE.MeshBasicMaterial({ color: 0xfff8d2, transparent: true, opacity: 0.92, depthWrite: false }),
};
let coinGlowMatCache: THREE.MeshBasicMaterial | null = null;
function getCoinGlowMat(): THREE.MeshBasicMaterial {
  if (coinGlowMatCache) return coinGlowMatCache;
  const map = getCoinGlowTex();
  coinGlowMatCache = new THREE.MeshBasicMaterial({
    color: map ? 0xffffff : 0xffe478,
    map,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return coinGlowMatCache;
}

export function makeCoin() {
  const g = new THREE.Group();
  const discHolder = new THREE.Group();
  discHolder.name = 'coinDisc';
  const coin = part(COIN.disc, 0xffd23f, { outline: 0.024, emissive: 0x8a5800 });
  coin.rotation.x = Math.PI / 2;
  const rim = part(COIN.rim, 0xffe678, { outline: 0.014, castShadow: false, emissive: 0x7a4e00 });
  const boss = new THREE.Mesh(COIN.boss, toon(0xfff3b0, { emissive: 0xb87a08 }));
  boss.scale.set(1.0, 1.0, 0.55);
  discHolder.add(coin, rim, boss);
  g.add(discHolder);

  // Soft radial golden aura + 3 tiny orbiting diamond twinkles (no stiff white cross planes).
  const glint = new THREE.Group();
  glint.name = 'glint';
  const glow = new THREE.Mesh(COIN.glowPlane, getCoinGlowMat());
  glow.position.z = -0.08;
  glint.add(glow);
  for (const [mx, my, sc] of [
    [0.44, 0.34, 0.95],
    [-0.46, -0.22, 0.75],
    [0.08, -0.48, 0.65],
  ] as const) {
    const mote = new THREE.Mesh(COIN.mote, COIN.moteMat);
    mote.position.set(mx, my, 0.08);
    mote.scale.set(sc * 0.7, sc * 1.25, sc * 0.7);
    glint.add(mote);
  }
  glint.position.z = 0.04;
  g.add(glint);
  return g;
}

export function makeFish() {
  const model = cloneAsset('fish', {
    height: 0.62,
    groundBase: false,
    outline: 0.018,
    castShadow: false,
    receiveShadow: false,
    materialOverrides: {
      Goldfish_Main: { color: 0xff7a2e, emissive: 0x5c2000 },
      Goldfish_Fins: { color: 0xffbf47, emissive: 0x451c00 },
      Goldfish_Light: { color: 0xffe8bf },
      'Material.016': { color: 0xffe8bf },
      Eyes: { color: 0x1b1d2b },
    },
  });
  if (model) {
    // Goldfish model is authored swimming along +Z; rotate so it swims horizontally along +X.
    model.rotation.y = Math.PI / 2;
    const g = new THREE.Group();
    g.add(model);
    return g;
  }

  const g = new THREE.Group();
  const b = part(new THREE.SphereGeometry(0.2, 10, 8), 0xff6e2e, { outline: 0.02 });
  b.scale.set(1.5, 0.8, 0.6);
  g.add(b);
  const tail = part(new THREE.ConeGeometry(0.15, 0.25, 4), 0xff6e2e, { outline: 0.02 });
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.38;
  g.add(tail);
  return g;
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DeathKind } from '../sim/gary';
import type { PowerKind } from '../sim/powers';
import { DEFAULT_BIOME_MAP, type BiomeMap } from './biomes';
import { makeContactShadow, outline, part, toon, toonCraft, toonRamp, toonVertexColors, type CraftGrain } from './materials';
import { cloneAsset, type AssetId } from './assets';

// 3D models for the bear, boulders and props (Gary's is in gary-model.ts). Environment scenery clones
// preloaded CC0 glTF assets synchronously with primitive fallbacks; hero creatures and shrines/graves are sculpted.

function craftPart(
  geo: THREE.BufferGeometry,
  color: number,
  grain: CraftGrain,
  opts: { outline?: number | false; ink?: number; castShadow?: boolean; emissive?: number; side?: THREE.Side } = {},
) {
  const m = new THREE.Mesh(geo, toonCraft(color, grain, { emissive: opts.emissive, side: opts.side }));
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = true;
  if (opts.outline !== false) outline(m, opts.outline ?? 0.03, opts.ink);
  return m;
}

export const COLORS = {
  bear: 0x7a4b2a,
  bearLight: 0xc89b6d,
  rock: 0x8c8073,
  rockDark: 0x6e655b,
  grass: 0x6fbf4a,
  wood: 0x8a5a2b,
  gold: 0xffc93c,
  ink: 0x1b1d2b,
};

/** Faceted low-poly look: every triangle gets its own flat normal. */
function facet(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

interface BakedPart {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

/**
 * Merge rigid child meshes under a rig pivot by (material, shadow flags) into reusable cached meshes.
 * Preserves bucket insertion order so the primary coat/fill mesh stays at index 0.
 */
function bakeRigidGroup(src: THREE.Group): BakedPart[] {
  src.updateMatrixWorld(true);
  const buckets = new Map<
    string,
    { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; geos: THREE.BufferGeometry[] }
  >();
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const mat = m.material as THREE.MeshToonMaterial;
    const hasMap = Boolean(mat.map);
    const hasColors = Boolean(mat.vertexColors);
    for (const name of Object.keys(g.attributes)) {
      if (
        name !== 'position' &&
        name !== 'normal' &&
        !(hasMap && name === 'uv') &&
        !(hasColors && name === 'color')
      ) {
        g.deleteAttribute(name);
      }
    }
    g.applyMatrix4(m.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const key = `${m.material.uuid}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { mat: m.material, castShadow: m.castShadow, receiveShadow: m.receiveShadow, geos: [] };
      buckets.set(key, entry);
    }
    entry.geos.push(g);
  });
  const out: BakedPart[] = [];
  for (const { mat, castShadow, receiveShadow, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    out.push({ geo: merged, mat, castShadow, receiveShadow });
  }
  return out;
}

function addBakedParts(target: THREE.Group, parts: readonly BakedPart[]) {
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, p.mat);
    m.castShadow = p.castShadow;
    m.receiveShadow = p.receiveShadow;
    target.add(m);
  }
}

// ------------------------------------------------------------------ Bear

export interface BearRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  eyes: THREE.Mesh[];
  brows: THREE.Group[];
  jaw: THREE.Group;
}

// Module-level shared geometries so every climb reuses them with zero per-spawn GPU allocations.
const BEAR_GEO = {
  torso: new THREE.SphereGeometry(0.5, 18, 14),
  belly: new THREE.SphereGeometry(0.4, 14, 12),
  chest: new THREE.SphereGeometry(0.32, 12, 10),
  hump: new THREE.SphereGeometry(0.3, 12, 10),
  tail: new THREE.SphereGeometry(0.14, 10, 8),
  head: new THREE.SphereGeometry(0.35, 18, 14),
  ear: new THREE.SphereGeometry(0.135, 12, 8),
  earInner: new THREE.SphereGeometry(0.085, 10, 6),
  cheek: new THREE.SphereGeometry(0.15, 10, 8),
  snout: new THREE.SphereGeometry(0.185, 14, 10),
  nose: new THREE.SphereGeometry(0.072, 12, 8),
  chin: new THREE.SphereGeometry(0.13, 12, 8),
  mouthIn: new THREE.SphereGeometry(0.105, 10, 8),
  tooth: new THREE.ConeGeometry(0.022, 0.065, 6),
  eye: new THREE.SphereGeometry(0.068, 12, 10),
  pupil: new THREE.SphereGeometry(0.034, 8, 6),
  catchlight: new THREE.SphereGeometry(0.015, 6, 5),
  brow: new THREE.CapsuleGeometry(0.028, 0.11, 4, 8),
  leg: new THREE.CylinderGeometry(0.14, 0.165, 0.36, 10),
  paw: new THREE.SphereGeometry(0.155, 10, 8),
  claw: new THREE.ConeGeometry(0.026, 0.075, 6),
};

const BEAR_PALETTES = {
  meadow: { coat: 0x8b522c, belly: 0xc99662, snout: 0xdcb27e, earInner: 0xd99b7c, brow: 0x4b2916, claw: 0xf4ecd8 },
  alpine: { coat: 0x736358, belly: 0xb6a492, snout: 0xc9b8a4, earInner: 0xb88b7d, brow: 0x3b312b, claw: 0xf4ecd8 },
} as const;

interface BearBaked {
  body: BakedPart[];
  head: BakedPart[];
  jaw: BakedPart[];
  leg: BakedPart[];
}

const bearBakedCache: { meadow?: BearBaked; alpine?: BearBaked } = {};

function getBearBaked(alpine: boolean): BearBaked {
  const key = alpine ? 'alpine' : 'meadow';
  const existing = bearBakedCache[key];
  if (existing) return existing;

  const pal = BEAR_PALETTES[key];

  // Rigid body parts (torso first so body.children[0] keeps the coat material).
  const bodySrc = new THREE.Group();
  const torso = craftPart(BEAR_GEO.torso, pal.coat, 'fur', { outline: 0.032 });
  torso.scale.set(1.58, 0.94, 0.96);
  torso.position.y = 0.04;
  bodySrc.add(torso);

  const belly = craftPart(BEAR_GEO.belly, pal.belly, 'fur', { outline: false });
  belly.scale.set(1.18, 0.72, 0.78);
  belly.position.set(0.12, -0.1, 0);
  bodySrc.add(belly);

  const chest = craftPart(BEAR_GEO.chest, pal.belly, 'fur', { outline: false });
  chest.scale.set(0.9, 1.0, 0.96);
  chest.position.set(0.48, 0.02, 0);
  bodySrc.add(chest);

  const hump = craftPart(BEAR_GEO.hump, pal.coat, 'fur', { outline: 0.032 });
  hump.scale.set(1.3, 0.85, 0.9);
  hump.position.set(0.26, 0.34, 0);
  bodySrc.add(hump);

  if (alpine) {
    // Frost-dusted shoulder tuft distinguishes the high-mountain grizzly at a glance.
    const frost = craftPart(BEAR_GEO.hump, 0xdde5ec, 'fur', { outline: false });
    frost.scale.set(0.92, 0.36, 0.72);
    frost.position.set(0.24, 0.51, 0);
    bodySrc.add(frost);
  }

  const tail = craftPart(BEAR_GEO.tail, pal.coat, 'fur', { outline: 0.032, castShadow: false });
  tail.position.set(-0.82, 0.08, 0);
  bodySrc.add(tail);

  // Rigid head parts (skull, ears, cheeks, snout, nose, upper teeth).
  const headSrc = new THREE.Group();
  const skull = craftPart(BEAR_GEO.head, pal.coat, 'fur', { outline: 0.026 });
  skull.scale.set(1.06, 0.96, 1.0);
  headSrc.add(skull);

  for (const z of [-0.22, 0.22]) {
    const ear = craftPart(BEAR_GEO.ear, pal.coat, 'fur', { outline: 0.026, castShadow: false });
    ear.scale.set(0.7, 1.0, 1.0);
    ear.position.set(-0.08, 0.29, z);
    const pad = new THREE.Mesh(BEAR_GEO.earInner, toon(pal.earInner));
    pad.scale.set(0.55, 0.9, 0.9);
    pad.position.set(0.04, 0, 0);
    ear.add(pad);
    headSrc.add(ear);
  }

  for (const z of [-0.24, 0.24]) {
    const cheek = craftPart(BEAR_GEO.cheek, pal.belly, 'fur', { outline: 0.026, castShadow: false });
    cheek.scale.set(1.05, 0.72, 0.85);
    cheek.position.set(0.05, -0.11, z);
    headSrc.add(cheek);
  }

  const snout = craftPart(BEAR_GEO.snout, pal.snout, 'fur', { outline: 0.026 });
  snout.scale.set(1.15, 0.76, 0.92);
  snout.position.set(0.27, -0.04, 0);
  headSrc.add(snout);

  const nose = new THREE.Mesh(BEAR_GEO.nose, toon(COLORS.ink));
  nose.scale.set(0.9, 0.75, 1.15);
  nose.position.set(0.46, 0.03, 0);
  headSrc.add(nose);

  for (const z of [-0.06, 0.06]) {
    const upperTooth = new THREE.Mesh(BEAR_GEO.tooth, toon(pal.claw));
    upperTooth.rotation.z = Math.PI;
    upperTooth.position.set(0.35, -0.125, z);
    headSrc.add(upperTooth);
  }

  // Rigid jaw parts.
  const jawSrc = new THREE.Group();
  const chin = craftPart(BEAR_GEO.chin, pal.snout, 'fur', { outline: 0.02 });
  chin.scale.set(1.05, 0.45, 0.8);
  chin.position.set(0.06, -0.03, 0);
  const mouthIn = new THREE.Mesh(BEAR_GEO.mouthIn, toon(0x3a1c1e));
  mouthIn.scale.set(0.95, 0.36, 0.65);
  mouthIn.position.set(0.05, 0.02, 0);
  jawSrc.add(chin, mouthIn);
  for (const z of [-0.055, 0.055]) {
    const tooth = new THREE.Mesh(BEAR_GEO.tooth, toon(pal.claw));
    tooth.position.set(0.12, 0.035, z);
    jawSrc.add(tooth);
  }

  // Rigid leg template (reused across all 4 leg pivots).
  const legSrc = new THREE.Group();
  const leg = craftPart(BEAR_GEO.leg, pal.coat, 'fur', { outline: 0.026 });
  leg.position.y = -0.18;
  const paw = craftPart(BEAR_GEO.paw, pal.coat, 'fur', { outline: 0.026 });
  paw.scale.set(1.22, 0.56, 1.0);
  paw.position.set(0.04, -0.33, 0);
  legSrc.add(leg, paw);
  for (const cz of [-0.065, 0, 0.065]) {
    const claw = new THREE.Mesh(BEAR_GEO.claw, toon(pal.claw));
    claw.rotation.z = -Math.PI / 2 - 0.15;
    claw.position.set(0.19, -0.35, cz);
    legSrc.add(claw);
  }

  const baked: BearBaked = {
    body: bakeRigidGroup(bodySrc),
    head: bakeRigidGroup(headSrc),
    jaw: bakeRigidGroup(jawSrc),
    leg: bakeRigidGroup(legSrc),
  };
  bearBakedCache[key] = baked;
  return baked;
}

/** A chunky sculpted storybook bear, built facing +x. Body size matches the 74x44 px physics box. */
export function makeBear(alpine = false): BearRig {
  const pal = alpine ? BEAR_PALETTES.alpine : BEAR_PALETTES.meadow;
  const baked = getBearBaked(alpine);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  addBakedParts(body, baked.body);

  const head = new THREE.Group();
  head.position.set(0.74, 0.28, 0);
  addBakedParts(head, baked.head);
  body.add(head);

  const jaw = new THREE.Group();
  jaw.position.set(0.24, -0.14, 0);
  addBakedParts(jaw, baked.jaw);
  head.add(jaw);

  const eyes: THREE.Mesh[] = [];
  const brows: THREE.Group[] = [];
  for (const z of [-0.175, 0.175]) {
    const eye = part(BEAR_GEO.eye, 0xffffff, { outline: 0.015 });
    eye.position.set(0.2, 0.12, z);
    const pupil = new THREE.Mesh(BEAR_GEO.pupil, toon(COLORS.ink));
    pupil.position.set(0.048, 0, Math.sign(z) * 0.014);
    const glint = new THREE.Mesh(BEAR_GEO.catchlight, toon(0xffffff, { emissive: 0xffffff }));
    glint.position.set(0.066, 0.018, Math.sign(z) * 0.022);
    eye.add(pupil, glint);
    head.add(eye);
    eyes.push(eye);

    const brow = new THREE.Group();
    brow.position.set(0.18, 0.23, z);
    const browBar = part(BEAR_GEO.brow, pal.brow, { outline: 0.012, castShadow: false });
    // Orient along local X so pitching brow.rotation.z lifts the snout-ward end (shocked) or lowers it (angry).
    browBar.rotation.z = Math.PI / 2;
    brow.add(browBar);
    head.add(brow);
    brows.push(brow);
  }

  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [0.46, 0.26],
    [0.46, -0.26],
    [-0.46, 0.26],
    [-0.46, -0.26],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.14, z);
    addBakedParts(pivot, baked.leg);
    body.add(pivot);
    legs.push(pivot);
  }
  return { root, body, head, legs, eyes, brows, jaw };
}

// ------------------------------------------------------------------ Mountain Goat

export interface GoatRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  eyes: THREE.Mesh[];
  brows: THREE.Group[];
  goatee: THREE.Mesh;
}

function makeCurvedHornGeo(side: 1 | -1): THREE.TubeGeometry {
  // Sweeping backward-curving alpine horn; mirrored left/right and cached once at module load.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.2, side * 0.1),
    new THREE.Vector3(0.02, 0.42, side * 0.16),
    new THREE.Vector3(-0.18, 0.56, side * 0.22),
    new THREE.Vector3(-0.38, 0.48, side * 0.24),
  ]);
  return new THREE.TubeGeometry(curve, 12, 0.052, 7, false);
}

const GOAT_GEO = {
  torso: new THREE.SphereGeometry(0.4, 16, 12),
  ruff: new THREE.SphereGeometry(0.32, 14, 10),
  tail: new THREE.ConeGeometry(0.085, 0.24, 7),
  neck: new THREE.CylinderGeometry(0.16, 0.22, 0.32, 10),
  head: new THREE.SphereGeometry(0.24, 14, 12),
  muzzle: new THREE.CylinderGeometry(0.105, 0.165, 0.34, 10),
  nose: new THREE.SphereGeometry(0.058, 10, 8),
  ear: new THREE.CapsuleGeometry(0.048, 0.14, 4, 6),
  hornL: makeCurvedHornGeo(-1),
  hornR: makeCurvedHornGeo(1),
  hornTip: new THREE.ConeGeometry(0.052, 0.16, 7),
  goatee: new THREE.ConeGeometry(0.085, 0.28, 7),
  eye: new THREE.SphereGeometry(0.06, 12, 10),
  pupil: new THREE.BoxGeometry(0.056, 0.022, 0.022),
  brow: new THREE.CapsuleGeometry(0.022, 0.1, 4, 6),
  leg: new THREE.CylinderGeometry(0.068, 0.058, 0.42, 8),
  hoof: new THREE.CylinderGeometry(0.064, 0.078, 0.1, 8),
};

const GOAT_PAL = {
  coat: 0xf1ede3,
  shag: 0xe3ddd0,
  beard: 0xd9d2c2,
  ear: 0xc2b8aa,
  horn: 0x4b423b,
  hoof: 0x2b2726,
  eye: 0xf6c93b,
  brow: 0x453d36,
} as const;

let goatBakedCache: { body: BakedPart[]; head: BakedPart[]; leg: BakedPart[] } | null = null;

function getGoatBaked() {
  if (goatBakedCache) return goatBakedCache;
  const pal = GOAT_PAL;

  const bodySrc = new THREE.Group();
  const torso = craftPart(GOAT_GEO.torso, pal.coat, 'fur', { outline: 0.026 });
  torso.scale.set(1.42, 0.86, 0.82);
  torso.position.set(-0.04, 0.06, 0);
  bodySrc.add(torso);

  // Shaggy chest & shoulder ruff so it reads fluffy and top-heavy like a real mountain goat.
  const ruff = craftPart(GOAT_GEO.ruff, pal.shag, 'fur', { outline: 0.026 });
  ruff.scale.set(1.05, 1.08, 0.96);
  ruff.position.set(0.32, 0.12, 0);
  bodySrc.add(ruff);

  const tail = craftPart(GOAT_GEO.tail, pal.shag, 'fur', { outline: 0.026, castShadow: false });
  tail.position.set(-0.62, 0.22, 0);
  tail.rotation.z = 0.65;
  bodySrc.add(tail);

  const neck = craftPart(GOAT_GEO.neck, pal.coat, 'fur', { outline: 0.026 });
  neck.position.set(0.46, 0.28, 0);
  neck.rotation.z = -0.45;
  bodySrc.add(neck);

  const headSrc = new THREE.Group();
  const skull = craftPart(GOAT_GEO.head, pal.coat, 'fur', { outline: 0.022 });
  skull.scale.set(1.05, 0.94, 0.9);
  headSrc.add(skull);

  const muzzle = craftPart(GOAT_GEO.muzzle, pal.shag, 'fur', { outline: 0.022 });
  muzzle.rotation.z = -Math.PI / 2 - 0.18;
  muzzle.position.set(0.24, -0.05, 0);
  headSrc.add(muzzle);

  const nose = new THREE.Mesh(GOAT_GEO.nose, toon(pal.hoof));
  nose.scale.set(0.85, 0.72, 1.05);
  nose.position.set(0.4, -0.05, 0);
  headSrc.add(nose);

  // Sweeping curved alpine horns + tapered tips + ears.
  for (const side of [-1, 1] as const) {
    const horn = part(side < 0 ? GOAT_GEO.hornL : GOAT_GEO.hornR, pal.horn, { outline: 0.022 });
    headSrc.add(horn);
    const tip = part(GOAT_GEO.hornTip, pal.horn, { outline: 0.022, castShadow: false });
    tip.position.set(-0.42, 0.44, side * 0.245);
    tip.rotation.z = 2.15;
    headSrc.add(tip);

    const ear = craftPart(GOAT_GEO.ear, pal.ear, 'fur', { outline: 0.022, castShadow: false });
    ear.position.set(-0.08, 0.1, side * 0.23);
    ear.rotation.set(side * 0.55, 0, 0.45);
    headSrc.add(ear);
  }

  const legSrc = new THREE.Group();
  const leg = craftPart(GOAT_GEO.leg, pal.coat, 'fur', { outline: 0.02 });
  leg.position.y = -0.2;
  const hoof = part(GOAT_GEO.hoof, pal.hoof, { outline: 0.02 });
  hoof.position.y = -0.43;
  legSrc.add(leg, hoof);

  goatBakedCache = {
    body: bakeRigidGroup(bodySrc),
    head: bakeRigidGroup(headSrc),
    leg: bakeRigidGroup(legSrc),
  };
  return goatBakedCache;
}

/** A shaggy storybook mountain goat, built facing +x. Body size matches the 56x38 px physics box. */
export function makeGoat(): GoatRig {
  const pal = GOAT_PAL;
  const baked = getGoatBaked();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  addBakedParts(body, baked.body);

  const head = new THREE.Group();
  head.position.set(0.56, 0.42, 0);
  addBakedParts(head, baked.head);
  body.add(head);

  // Classic scruffy goatee hanging beneath the chin (animated when dazed/grazing).
  const goatee = craftPart(GOAT_GEO.goatee, pal.beard, 'fur', { outline: 0.018, castShadow: false });
  goatee.rotation.z = Math.PI + 0.16;
  goatee.position.set(0.24, -0.26, 0);
  head.add(goatee);

  const eyes: THREE.Mesh[] = [];
  const brows: THREE.Group[] = [];
  for (const z of [-0.155, 0.155]) {
    const eye = part(GOAT_GEO.eye, pal.eye, { outline: 0.014 });
    eye.position.set(0.14, 0.07, z);
    // Horizontal rectangular goat pupil!
    const pupil = new THREE.Mesh(GOAT_GEO.pupil, toon(COLORS.ink));
    pupil.position.set(0.042, 0, Math.sign(z) * 0.016);
    eye.add(pupil);
    head.add(eye);
    eyes.push(eye);

    const brow = new THREE.Group();
    brow.position.set(0.14, 0.16, z);
    const bar = part(GOAT_GEO.brow, pal.brow, { outline: 0.01, castShadow: false });
    bar.rotation.z = Math.PI / 2;
    brow.add(bar);
    head.add(brow);
    brows.push(brow);
  }

  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [0.34, 0.19],
    [0.34, -0.19],
    [-0.36, 0.19],
    [-0.36, -0.19],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.1, z);
    addBakedParts(pivot, baked.leg);
    body.add(pivot);
    legs.push(pivot);
  }

  return { root, body, head, legs, eyes, brows, goatee };
}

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

let beehiveBakedCache: { tree: BakedPart[]; hive: BakedPart[] } | null = null;

function getBeehiveBaked() {
  if (beehiveBakedCache) return beehiveBakedCache;

  const treeSrc = new THREE.Group();
  // Offset tree behind & beside the hive so the hanging hive silhouette pops cleanly against open sky.
  const trunk = part(BEEHIVE_GEO.trunk, 0x6b472a, { outline: 0.022, castShadow: true });
  trunk.position.set(1.38, -1.5, -2.25);
  trunk.rotation.z = 0.06;
  treeSrc.add(trunk);

  for (const [cx, cy, cz, sc, tone] of [
    [1.32, 1.55, -2.25, 1.15, 0x4f9937],
    [0.68, 1.28, -2.1, 0.86, 0x5caa3f],
    [1.92, 1.22, -2.35, 0.84, 0x43872e],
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
    const leaf = part(BEEHIVE_GEO.leaf, 0x4f9937, { outline: 0.022, castShadow: false });
    leaf.scale.set(1.25 * sc, 0.72 * sc, 0.9 * sc);
    leaf.position.set(lx, ly, lz);
    treeSrc.add(leaf);
  }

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

  beehiveBakedCache = {
    tree: bakeRigidGroup(treeSrc),
    hive: bakeRigidGroup(hiveSrc),
  };
  return beehiveBakedCache;
}

/** Golden ribbed storybook beehive hanging from an overhanging branch (zero per-spawn GPU allocations). */
export function makeBeehive(): BeehiveRig {
  const baked = getBeehiveBaked();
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

// ------------------------------------------------------------------ Props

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

const BOULDER_TINT = {
  meadow: 0x8d7b6b,
  alpine: 0x8e877f,
  ridge: 0xa6afbe,
} as const;

/** A lumpy low-poly boulder matching its physics circle radius r (units). */
export function makeBoulder(r: number, god: boolean, variant = 0, simX = 3400, biomes: BiomeMap = DEFAULT_BIOME_MAP) {
  const group = new THREE.Group();
  const stoneColor = god ? 0x9aa4c2 : BOULDER_TINT[biomes.at(simX)];
  // Rock_3 is chunky and nearly round (~1.1:1.2:1.0). fitRockToCircle centres it and sizes it to the physics circle.
  const model = cloneAsset('rock3', {
    radius: r * 1.06,
    scaleXYZ: [1.0, 1.08, 1.0],
    groundBase: false,
    outline: 0.032,
    tint: stoneColor,
    emissive: god ? 0x2a2410 : 0,
  });

  if (model) {
    // Vary the static orientation per boulder so consecutive rolling rocks look distinct.
    model.rotation.set((variant % 3) * 0.9, (variant % 5) * 1.2, 0);
    group.userData.reach = fitRockToCircle(model, r);
    group.add(model);
  } else {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = 1 + 0.12 * Math.sin(v.x * 9.1 + v.y * 5.3) * Math.cos(v.z * 7.7);
      v.multiplyScalar(n);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    const mesh = part(facet(g), god ? 0x9aa0bd : stoneColor, { outline: 0.04, emissive: god ? 0x2a2410 : 0 });
    group.userData.reach = fitRockToCircle(mesh, r);
    group.add(mesh);
  }

  if (god) {
    let ring = haloShapes.get(r);
    if (!ring) haloShapes.set(r, (ring = new THREE.TorusGeometry(r * 1.25, 0.05, 6, 24)));
    const halo = new THREE.Mesh(ring, toon(0xfff3a0, { emissive: 0xffd84a }));
    halo.name = 'halo';
    group.add(halo);
  }
  return group;
}

const PINE_PALETTE = [0x2f7d44, 0x3b8c4a, 0x4b9944] as const;
/** Hardy high-altitude pines: darker and bluer than the meadow's. */
const ALPINE_PINE_PALETTE = [0x2c6a4e, 0x35755a, 0x3d7d55] as const;
/** Frost-dusted pines on the ridge. */
const FROSTED_PINE_PALETTE = [0x5d8c7c, 0x6b9888, 0x789f8c] as const;
const BIRCH_PALETTE = [0x67b344, 0x7ac24b] as const;

/** Optional outline and shadow settings so background scenery can sit behind gameplay entities. */
export interface DecorStyle {
  outline?: number | false;
  ink?: number;
  castShadow?: boolean;
}

/** Snow (with a touch of glow so it stays white in the sunset light). */
const snowPart = (geo: THREE.BufferGeometry, defaultOutline: number, style?: DecorStyle) =>
  part(geo, 0xf2f6fa, {
    outline: style?.outline ?? defaultOutline,
    ink: style?.ink,
    castShadow: style?.castShadow,
    emissive: 0x1c2026,
  });

/**
 * Trees. 'pine' and 'birch' grow in the meadow, 'alpine' pines higher up, 'frosted' pines (with a snowy tip)
 * and bare 'dead' trees on the ridge.
 */
export function makeTree(
  scale: number,
  hue: number,
  kind: 'pine' | 'alpine' | 'frosted' | 'birch' | 'dead' = 'pine',
  variant = 0,
  style?: DecorStyle,
) {
  const pines: AssetId[] = ['pine1', 'pine2', 'pine3'];
  const assetId: AssetId = kind === 'birch' ? 'birch' : kind === 'dead' ? 'deadTree' : pines[variant % pines.length];
  const colorIdx = Math.abs(Math.floor(hue * 100) + variant);
  const palette = kind === 'alpine' ? ALPINE_PINE_PALETTE : kind === 'frosted' ? FROSTED_PINE_PALETTE : PINE_PALETTE;
  const materialOverrides: Record<string, { color?: number; emissive?: number }> | undefined =
    kind === 'pine' || kind === 'alpine' || kind === 'frosted'
      ? { Green: { color: palette[colorIdx % palette.length] } }
      : kind === 'birch'
        ? {
            Green: { color: BIRCH_PALETTE[colorIdx % BIRCH_PALETTE.length] },
            DarkGreen: { color: 0x4b8f38 },
          }
        : undefined;

  const model = cloneAsset(assetId, {
    height: (kind === 'dead' ? 2.6 : 3.0) * scale,
    baked: true,
    outline: style?.outline ?? 0.022,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides,
  });
  if (model) {
    if (kind === 'frosted') addSnowTip(model, style);
    return model;
  }

  const g = new THREE.Group();
  const trunk = part(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 7), COLORS.wood, {
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  trunk.position.y = 0.4;
  g.add(trunk);
  const leaf = new THREE.Color().setHSL(hue, 0.5, 0.36).getHex();
  for (let i = 0; i < 3; i++) {
    const cone = part(new THREE.ConeGeometry(0.75 - i * 0.18, 0.9, 7), leaf, {
      outline: style?.outline ?? 0.03,
      ink: style?.ink,
      castShadow: style?.castShadow,
    });
    cone.position.y = 0.95 + i * 0.5;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

/** A rock. `tone` recolours the stone itself (drier, paler rock higher up). */
export function makeRock(scale: number, mossy = false, variant = 0, tone?: number, style?: DecorStyle) {
  // Rock_1 / Rock_Moss_1 are taller standing stones; widen them slightly so they read as grounded crags.
  const tall = variant % 3 === 0;
  const assetId: AssetId = mossy ? (tall ? 'rockMoss1' : 'rockMoss4') : tall ? 'rock1' : 'rock3';
  const overrides: Record<string, { color?: number }> = {};
  if (mossy) overrides.Green = { color: 0x5cad44 };
  if (tone !== undefined) overrides.Rock = { color: tone };
  const model = cloneAsset(assetId, {
    height: (tall ? 0.72 : 0.92) * scale,
    scaleXYZ: tall ? [1.45, 1, 1.35] : [1, 1, 1],
    baked: true,
    outline: style?.outline ?? 0.022,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides: overrides,
  });
  if (model) return model;

  const mesh = part(facet(new THREE.DodecahedronGeometry(0.5, 0)), tone ?? COLORS.rock, {
    outline: style?.outline ?? 0.03,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  mesh.scale.set(scale * 1.3, scale * 0.8, scale);
  mesh.position.y = scale * 0.25;
  const grp = new THREE.Group();
  grp.add(mesh);
  return grp;
}

/** A pale frosted rock with a cap of snow on top (the high ridge). */
export function makeSnowyRock(scale: number, variant = 0, style?: DecorStyle) {
  const rock = makeRock(scale, false, variant, 0xb4bcc8, style);
  const box = new THREE.Box3().setFromObject(rock);
  const size = box.getSize(new THREE.Vector3());
  const cap = snowPart(SNOW_LUMP, 0.02, style);
  cap.scale.set(size.x * 0.42, size.y * 0.2, size.z * 0.4);
  cap.position.set((box.min.x + box.max.x) / 2, box.max.y - size.y * 0.1, (box.min.z + box.max.z) / 2);
  rock.add(cap);
  return rock;
}

/** A low drift of snow, half buried in the ground. */
export function makeSnowDrift(scale: number, style?: DecorStyle) {
  const g = new THREE.Group();
  const drift = snowPart(SNOW_LUMP, 0.02, style);
  drift.scale.set(0.9 * scale, 0.28 * scale, 0.6 * scale);
  g.add(drift);
  const lump = snowPart(SNOW_LUMP, 0.02, style);
  lump.scale.set(0.45 * scale, 0.2 * scale, 0.4 * scale);
  lump.position.set(0.6 * scale, 0, 0.15 * scale);
  g.add(lump);
  return g;
}

/** Lumpy low-poly blob (radius 1) that snow caps and drifts are squashed from. */
const SNOW_LUMP = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(1 + 0.1 * Math.sin(v.x * 7.3 + v.z * 4.1));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return facet(g);
})();

/** A white snowy tip on a pine, sized from the tree's own bounds. */
function addSnowTip(tree: THREE.Object3D, style?: DecorStyle) {
  const box = new THREE.Box3().setFromObject(tree);
  const size = box.getSize(new THREE.Vector3());
  const tip = snowPart(SNOW_TIP, 0.018, style);
  tip.scale.set(size.x * 0.13, size.y * 0.15, size.z * 0.13);
  tip.position.set((box.min.x + box.max.x) / 2, box.max.y - size.y * 0.08, (box.min.z + box.max.z) / 2);
  tree.add(tip);
}

const SNOW_TIP = facet(new THREE.ConeGeometry(1, 1, 7));

const BROADLEAF_PALETTE = [0x5fae45, 0x6dbb4c, 0x52a23f, 0x7cc251] as const;
const BROADLEAF = {
  trunk: new THREE.CylinderGeometry(0.09, 0.15, 1, 7),
  branch: new THREE.CylinderGeometry(0.045, 0.07, 0.62, 6),
  canopy: facet(new THREE.IcosahedronGeometry(1, 1)),
};
const BROADLEAF_CANOPY_MAT = toonVertexColors();
const broadleafCanopyGeoCache = new Map<number, THREE.BufferGeometry>();

function getBroadleafCanopyGeo(hex: number): THREE.BufferGeometry {
  let geo = broadleafCanopyGeoCache.get(hex);
  if (!geo) {
    geo = BROADLEAF.canopy.clone();
    const col = new THREE.Color(hex);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    broadleafCanopyGeoCache.set(hex, geo);
  }
  return geo;
}

/** A round broadleaf (deciduous) tree for the meadow: a forked trunk under four two-tone faceted lobes. */
export function makeBroadleafTree(scale: number, variant = 0, style?: DecorStyle) {
  const g = new THREE.Group();
  const outlineThickness = style?.outline ?? 0.022;
  const partOpts = { outline: outlineThickness, ink: style?.ink, castShadow: style?.castShadow };

  const trunk = part(BROADLEAF.trunk, 0x7a5232, partOpts);
  trunk.scale.y = 1.28;
  trunk.position.y = 0.64;
  g.add(trunk);

  const fork = part(BROADLEAF.branch, 0x7a5232, partOpts);
  const forkSide = variant % 2 === 0 ? 1 : -1;
  fork.position.set(forkSide * 0.2, 1.08, 0.02);
  fork.rotation.z = -forkSide * 0.58;
  g.add(fork);

  const base = new THREE.Color(BROADLEAF_PALETTE[variant % BROADLEAF_PALETTE.length]);
  const sunlit = base.clone().offsetHSL(-0.015, 0.05, 0.09).getHex();
  const shaded = base.clone().offsetHSL(0.02, -0.02, -0.08).getHex();
  const mid = base.getHex();
  // [x, y, z, rx, ry, rz, color] — slightly brighter upper-left crown and deeper lower-right lobe.
  const lobes: [number, number, number, number, number, number, number][] = [
    [-0.18, 2.02, 0.08, 0.56, 0.44, 0.52, sunlit],
    [0.06, 1.66, 0.0, 0.68, 0.54, 0.62, mid],
    [-0.46, 1.48, 0.14, 0.48, 0.39, 0.45, mid],
    [0.44, 1.46, -0.1, 0.52, 0.41, 0.48, shaded],
  ];
  lobes.forEach(([x, y, z, rx, ry, rz, color], i) => {
    const blob = new THREE.Mesh(getBroadleafCanopyGeo(color), BROADLEAF_CANOPY_MAT);
    blob.castShadow = partOpts.castShadow ?? true;
    blob.receiveShadow = true;
    if (partOpts.outline !== false) outline(blob, partOpts.outline ?? 0.035, partOpts.ink);
    blob.scale.set(rx, ry, rz);
    blob.rotation.set(i * 0.65 + variant * 0.9, i * 1.25, (i - 1.5) * 0.12);
    blob.position.set(x, y, z);
    g.add(blob);
  });
  g.scale.setScalar(scale);
  return g;
}

/** A bush. `color` is for drier, hardier bushes higher up. */
export function makeBush(scale: number, berries = false, color?: number, style?: DecorStyle) {
  const model = cloneAsset(berries ? 'bushBerries' : 'bush', {
    height: 0.85 * scale,
    baked: true,
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides: {
      Green: { color: color ?? (berries ? 0x3b8e46 : 0x4ca146) },
      Berry: { color: 0xe64545 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const s = part(new THREE.SphereGeometry(0.38 * scale, 10, 8), color ?? 0x4ca146, {
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  s.position.y = 0.3 * scale;
  g.add(s);
  return g;
}

/** A tuft of grass: green in the meadow, dry olive or frosted straw higher up. */
export function makeGrassTuft(scale: number, color = 0x5cb844) {
  const model = cloneAsset('grass', {
    height: 0.42 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    materialOverrides: { Green: { color } },
  });
  if (model) return model;
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.12 * scale, 0.35 * scale, 5), toon(color));
  c.position.y = 0.17 * scale;
  g.add(c);
  return g;
}

export function makeFlowers(scale: number) {
  const model = cloneAsset('flowers', {
    height: 0.42 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    materialOverrides: {
      Green: { color: 0x54ad42 },
      Yellow: { color: 0xffd54f },
      Cyan: { color: 0x80d8ff },
    },
  });
  if (model) return model;
  return makeGrassTuft(scale);
}

export function makeLilypad(scale: number) {
  const model = cloneAsset('lilypad', {
    height: 0.16 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    receiveShadow: false,
    materialOverrides: {
      Green: { color: 0x4ca84a },
      Pink: { color: 0xff85a1 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * scale, 0.35 * scale, 0.04, 12), toon(0x4ca84a));
  g.add(disc);
  return g;
}

/**
 * A tree stump. Weathered grey-brown bark with a pale cut top and squat proportions: the model's own reddish
 * wood and height made it read as a little animal from a distance, which matters in a game about not chasing them.
 */
export function makeStump(scale: number, style?: DecorStyle) {
  const model = cloneAsset('stump', {
    height: 0.42 * scale,
    scaleXYZ: [1.3, 1, 1.3],
    baked: true,
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides: {
      Wood: { color: 0x7c6f5e },
      LightWood: { color: 0xdcc69c },
      Green: { color: 0x5c9e44 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const c = part(new THREE.CylinderGeometry(0.22 * scale, 0.28 * scale, 0.4 * scale, 8), 0x7c6f5e, {
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  c.position.y = 0.2 * scale;
  g.add(c);
  return g;
}

/** Base-camp hiker tent in warm terracotta & cream so it reads cheerfully against the meadow. */
export function makeCampTent() {
  const model = cloneAsset('tent', {
    height: 2.0,
    baked: true,
    outline: 0.024,
    materialOverrides: {
      Green: { color: 0xe37c3b },
      LightGreen: { color: 0xf4c77b },
      DarkWood: { color: 0x7a4e2a },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const tent = part(new THREE.ConeGeometry(1.1, 1.8, 4), 0xe37c3b, { outline: 0.025 });
  tent.position.y = 0.9;
  g.add(tent);
  return g;
}

/** Base-camp bonfire (unbaked so its 'flame' child flickers each frame). */
export function makeCampfire() {
  const model = cloneAsset('bonfire', {
    height: 0.85,
    outline: 0.02,
  });
  if (model) return model;
  const g = new THREE.Group();
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 7), toon(0xffa62b, { emissive: 0xff6a00 }));
  flame.position.y = 0.35;
  flame.name = 'flame';
  g.add(flame);
  return g;
}

/** Base-camp hiker backpack propped beside the tent. */
export function makeCampPack() {
  const model = cloneAsset('backpack', {
    height: 0.72,
    baked: true,
    outline: 0.02,
    materialOverrides: {
      Green: { color: 0xd94b3d },
      LightGreen: { color: 0xf2b134 },
      Brown: { color: 0x7c4d2b },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const b = part(new THREE.BoxGeometry(0.45, 0.6, 0.3), 0xd94b3d, { outline: 0.02 });
  b.position.y = 0.3;
  g.add(b);
  return g;
}

const SHRINE_BIOME = {
  meadow: { stoneA: 0x9a9083, stoneB: 0x82786c, cap: 0x64b648 },
  alpine: { stoneA: 0x948d83, stoneB: 0x767067, cap: 0x87954a },
  ridge: { stoneA: 0xa2aab7, stoneB: 0x7b8391, cap: 0xf2f6fa },
} as const;

// Shared shrine geometries so every climb reuses them with zero per-spawn GPU allocations.
const SHRINE_GEO = {
  plinth: new THREE.BoxGeometry(1.04, 0.16, 0.66),
  pedestal: new THREE.BoxGeometry(0.78, 0.28, 0.5),
  brazier: new THREE.CylinderGeometry(0.18, 0.12, 0.1, 8),
  post: new THREE.CylinderGeometry(0.055, 0.068, 0.72, 7),
  lintel: new THREE.BoxGeometry(1.06, 0.09, 0.44),
  roofSlope: new THREE.BoxGeometry(0.68, 0.075, 0.58),
  roofCap: new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8),
  flameOuter: new THREE.ConeGeometry(0.115, 0.36, 8),
  flameInner: new THREE.ConeGeometry(0.062, 0.21, 7),
  pinStem: new THREE.CylinderGeometry(0.032, 0.038, 0.42, 6),
  pinHub: new THREE.SphereGeometry(0.062, 8, 6),
  pinBlade: new THREE.BoxGeometry(0.13, 0.3, 0.025),
  ribbon: new THREE.BoxGeometry(0.07, 0.34, 0.02),
  monolith: facet(new THREE.CylinderGeometry(0.18, 0.24, 0.54, 6)),
  monolithCap: new THREE.SphereGeometry(0.21, 8, 6),
  cradle: new THREE.TorusGeometry(0.16, 0.04, 6, 12),
  boulder: facet(new THREE.IcosahedronGeometry(0.22, 0)),
  boulderHalo: new THREE.TorusGeometry(0.33, 0.028, 6, 20),
};

const PINWHEEL_COLORS = [0x5bc0eb, 0xff6b57, 0xffd23f, 0xfff3d6] as const;

/** A biome-matched wayside shrine topped with whatever power Gary thinks saved him. */
export function makeShrine(power: PowerKind = 'earth', simX = 0, biomes: BiomeMap = DEFAULT_BIOME_MAP): THREE.Group {
  const g = new THREE.Group();
  const pal = SHRINE_BIOME[biomes.at(simX)];
  const snowy = biomes.isSnowy(simX);

  const shadow = makeContactShadow(0.58, 0.42);
  shadow.position.y = 0.025;
  g.add(shadow);

  const plinth = part(SHRINE_GEO.plinth, pal.stoneB, { outline: 0.024 });
  plinth.position.y = 0.08;
  const pedestal = part(SHRINE_GEO.pedestal, pal.stoneA, { outline: 0.022 });
  pedestal.position.y = 0.3;
  const brazier = part(SHRINE_GEO.brazier, 0x5c534d, { outline: 0.018, castShadow: false });
  brazier.position.set(0, 0.49, 0.06);
  g.add(plinth, pedestal, brazier);

  // Cozy layered miracle flame sheltered between the timber posts.
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.set(0, 0.53, 0.06);
  const outer = new THREE.Mesh(SHRINE_GEO.flameOuter, toon(0xff9f24, { emissive: 0xff5e00 }));
  outer.position.y = 0.17;
  const inner = new THREE.Mesh(SHRINE_GEO.flameInner, toon(0xfff2a6, { emissive: 0xffc83b }));
  inner.position.set(0, 0.13, 0.048);
  inner.scale.set(0.8, 0.72, 0.65);
  flame.add(outer, inner);
  g.add(flame);

  // Rustic 2-post mini shelter / torii rooflet.
  for (const x of [-0.31, 0.31]) {
    const post = part(SHRINE_GEO.post, 0x825531, { outline: 0.02 });
    post.position.set(x, 0.78, 0);
    g.add(post);
  }
  const lintel = part(SHRINE_GEO.lintel, 0x6f4729, { outline: 0.02 });
  lintel.position.set(0, 1.13, 0);
  g.add(lintel);

  for (const side of [-1, 1]) {
    const slope = part(SHRINE_GEO.roofSlope, 0x5a463d, { outline: 0.02 });
    slope.position.set(side * 0.28, 1.24, 0);
    slope.rotation.z = -side * 0.36;
    g.add(slope);
  }
  const ridgeBeam = part(SHRINE_GEO.roofCap, 0x4b3a33, { outline: 0.016 });
  ridgeBeam.rotation.x = Math.PI / 2;
  ridgeBeam.position.set(0, 1.35, 0);
  g.add(ridgeBeam);

  if (snowy) {
    const snowCap = snowPart(SNOW_LUMP, 0.016);
    snowCap.scale.set(0.56, 0.12, 0.32);
    snowCap.position.set(0, 1.37, 0);
    g.add(snowCap);
  }

  // Power-specific silhouette topper perched above the rooflet.
  if (power === 'gust') {
    const stem = part(SHRINE_GEO.pinStem, 0x6f4729, { outline: 0.014 });
    stem.position.set(0, 1.56, 0.02);
    g.add(stem);

    const spinner = new THREE.Group();
    spinner.name = 'spinner';
    spinner.position.set(0, 1.72, 0.1);
    const hub = part(SHRINE_GEO.pinHub, 0xf2b134, { outline: 0.014, castShadow: false });
    spinner.add(hub);
    PINWHEEL_COLORS.forEach((col, i) => {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i * Math.PI) / 2 + 0.3;
      const blade = part(SHRINE_GEO.pinBlade, col, { outline: 0.012, castShadow: false });
      blade.position.set(0.055, 0.17, 0);
      blade.rotation.z = -0.18;
      bladeWrap.add(blade);
      spinner.add(bladeWrap);
    });
    g.add(spinner);

    for (const [x, rz] of [
      [-0.48, -0.22],
      [0.48, 0.2],
    ]) {
      const rib = craftPart(SHRINE_GEO.ribbon, 0x5bc0eb, 'cloth', { outline: 0.012, castShadow: false });
      rib.position.set(x, 0.94, 0.12);
      rib.rotation.z = rz;
      g.add(rib);
    }
  } else if (power === 'earth') {
    const rock = part(SHRINE_GEO.monolith, pal.stoneA, { outline: 0.022 });
    rock.position.set(0, 1.62, 0);
    const cap = part(SHRINE_GEO.monolithCap, pal.cap, { outline: 0.018, emissive: snowy ? 0x1c2026 : 0 });
    cap.scale.set(1.0, 0.45, 0.9);
    cap.position.set(0, 1.88, 0);
    g.add(rock, cap);
  } else {
    const cradle = part(SHRINE_GEO.cradle, pal.stoneB, { outline: 0.015 });
    cradle.rotation.x = Math.PI / 2;
    cradle.position.set(0, 1.4, 0);
    const rock = part(SHRINE_GEO.boulder, 0x9aa4c2, { outline: 0.02, emissive: 0x2a2410 });
    rock.position.set(0, 1.62, 0);
    const halo = new THREE.Mesh(SHRINE_GEO.boulderHalo, toon(0xfff3a0, { emissive: 0xffd84a }));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.65, 0);
    g.add(cradle, rock, halo);
  }
  return g;
}

// Shared grave geometries so every climb reuses them with zero per-spawn GPU allocations.
const GRAVE_GEO = {
  stone: facet(new THREE.DodecahedronGeometry(1, 0)),
  post: new THREE.BoxGeometry(0.13, 0.88, 0.1),
  crossbar: new THREE.BoxGeometry(0.56, 0.11, 0.09),
  bandage: new THREE.BoxGeometry(0.18, 0.15, 0.125),
  splinter: new THREE.BoxGeometry(0.055, 0.28, 0.06),
  gouge: new THREE.BoxGeometry(0.022, 0.24, 0.02),
  pancake: new THREE.CylinderGeometry(0.38, 0.42, 0.12, 12),
  halo: new THREE.TorusGeometry(0.28, 0.028, 6, 18),
  spike: new THREE.ConeGeometry(0.075, 0.28, 5),
  duckBody: new THREE.SphereGeometry(0.11, 10, 8),
  duckHead: new THREE.SphereGeometry(0.078, 10, 8),
  duckBeak: new THREE.ConeGeometry(0.032, 0.08, 6),
  bolt: new THREE.BoxGeometry(0.07, 0.24, 0.04),
};

/** A crooked alpine grave memorial tailored to how Gary died and which biome he's in. */
export function makeGrave(kind: DeathKind = 'splat', simX = 0, biomes: BiomeMap = DEFAULT_BIOME_MAP): THREE.Group {
  const g = new THREE.Group();
  const pal = SHRINE_BIOME[biomes.at(simX)];

  const shadow = makeContactShadow(0.42, 0.3);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Biome-matched pebble cairn base.
  for (const [x, y, z, sx, sy, sz, shade] of [
    [-0.18, 0.08, 0.06, 0.16, 0.11, 0.14, pal.stoneB],
    [0.19, 0.07, 0.03, 0.15, 0.1, 0.13, pal.stoneA],
    [0.02, 0.09, -0.1, 0.17, 0.11, 0.14, pal.stoneA],
    [-0.02, 0.1, 0.12, 0.12, 0.08, 0.11, pal.stoneB],
  ] as const) {
    const pebble = part(GRAVE_GEO.stone, shade, { outline: 0.016, castShadow: false });
    pebble.scale.set(sx, sy, sz);
    pebble.position.set(x, y, z);
    g.add(pebble);
  }

  if (kind === 'flattened' || kind === 'smitten') {
    const slab = part(GRAVE_GEO.pancake, kind === 'smitten' ? 0x9aa4c2 : pal.stoneA, {
      outline: 0.022,
      emissive: kind === 'smitten' ? 0x2a2410 : 0,
    });
    slab.position.set(0, 0.2, 0);
    g.add(slab);
    if (kind === 'smitten') {
      const halo = new THREE.Mesh(GRAVE_GEO.halo, toon(0xfff3a0, { emissive: 0xffd84a }));
      halo.rotation.set(Math.PI / 2 - 0.18, 0.2, 0);
      halo.position.set(0.04, 0.44, 0);
      g.add(halo);
    }
    g.rotation.z = (Math.random() - 0.5) * 0.18;
    return g;
  }

  const woodColor = kind === 'zapped' ? 0x322f38 : 0x825531;
  const barColor = kind === 'zapped' ? 0x26242b : 0x6f4729;
  const post = part(GRAVE_GEO.post, woodColor, { outline: 0.02 });
  post.position.set(0, 0.5, 0);
  const bar = part(GRAVE_GEO.crossbar, barColor, { outline: 0.018 });
  bar.position.set(0, 0.68, 0.02);
  bar.rotation.z = kind === 'mauled' ? -0.18 : 0.05;
  g.add(post, bar);

  if (kind === 'drowned') {
    // Tiny yellow rubber ducky perched atop the crossbar so it stays visible above grass.
    const duck = new THREE.Group();
    duck.position.set(0.19, 0.8, 0.03);
    duck.scale.setScalar(1.15);
    duck.rotation.y = -0.35;
    const dBody = part(GRAVE_GEO.duckBody, 0xffd93b, { outline: 0.012, castShadow: false });
    dBody.scale.set(1.2, 0.85, 0.95);
    const dHead = part(GRAVE_GEO.duckHead, 0xffd93b, { outline: 0.01, castShadow: false });
    dHead.position.set(0.08, 0.11, 0);
    const beak = new THREE.Mesh(GRAVE_GEO.duckBeak, toon(0xff7a2e));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.16, 0.1, 0);
    duck.add(dBody, dHead, beak);
    g.add(duck);
  } else if (kind === 'mauled') {
    // Three claw slashes across the post plus a snapped splinter jutting sideways.
    for (const dx of [-0.035, 0, 0.035]) {
      const gouge = new THREE.Mesh(GRAVE_GEO.gouge, toon(0x2e170d));
      gouge.position.set(dx, 0.44, 0.058);
      gouge.rotation.z = -0.22;
      g.add(gouge);
    }
    const splinter = part(GRAVE_GEO.splinter, woodColor, { outline: 0.012, castShadow: false });
    splinter.position.set(0.1, 0.92, 0.01);
    splinter.rotation.z = -0.65;
    g.add(splinter);
  } else if (kind === 'zapped') {
    // Golden lightning bolt zig beside the charred post.
    const boltMat = toon(0xffe14d, { emissive: 0xffb300 });
    const b1 = new THREE.Mesh(GRAVE_GEO.bolt, boltMat);
    b1.position.set(0.24, 0.96, 0.06);
    b1.rotation.z = -0.35;
    const b2 = new THREE.Mesh(GRAVE_GEO.bolt, boltMat);
    b2.position.set(0.27, 0.82, 0.06);
    b2.rotation.z = 0.65;
    b2.scale.y = 0.68;
    const b3 = new THREE.Mesh(GRAVE_GEO.bolt, boltMat);
    b3.position.set(0.26, 0.67, 0.06);
    b3.rotation.z = -0.4;
    g.add(b1, b2, b3);
  } else if (kind === 'stung') {
    // Plump striped cartoon bee perched atop the crossbar as a stung memorial.
    const bee = makeCartoonBee();
    bee.root.position.set(0.18, 0.82, 0.04);
    bee.root.scale.setScalar(1.35);
    bee.root.rotation.set(0.1, -0.35, 0.18);
    g.add(bee.root);
  } else {
    // Crisp white cartoon bandage wrapped across the crossbar ('splat', 'flung', and 'spiked').
    const band = craftPart(GRAVE_GEO.bandage, 0xf5f1e6, 'cloth', { outline: 0.012, castShadow: false });
    band.position.set(0, 0.68, 0.025);
    band.rotation.z = 0.35;
    g.add(band);
    if (kind === 'spiked') {
      const spike = part(GRAVE_GEO.spike, pal.stoneB, { outline: 0.014 });
      spike.position.set(0.24, 0.24, 0.1);
      spike.rotation.z = -0.25;
      g.add(spike);
    }
  }

  g.rotation.z = (Math.random() - 0.5) * 0.18;
  return g;
}

const CLOUD_FALLBACK_PUFFS: readonly [x: number, y: number, geo: THREE.SphereGeometry][] = [
  [0, 0, new THREE.SphereGeometry(1, 12, 10)],
  [1.1, 0.3, new THREE.SphereGeometry(1.3, 12, 10)],
  [2.3, 0, new THREE.SphereGeometry(0.95, 12, 10)],
  [1.2, -0.3, new THREE.SphereGeometry(0.9, 12, 10)],
];

export function makeCloud(scale: number, variant = 0) {
  const model = cloneAsset(variant % 2 === 0 ? 'cloud1' : 'cloud2', {
    height: 1.55 * scale,
    groundBase: false,
    outline: false,
    castShadow: false,
    receiveShadow: false,
    tint: 0xffffff,
    emissive: 0x9ab0c4,
  });
  if (model) return model;

  const g = new THREE.Group();
  const mat = toon(0xffffff, { emissive: 0x8fa6b8 });
  for (const [x, y, geo] of CLOUD_FALLBACK_PUFFS) {
    const s = new THREE.Mesh(geo, mat);
    s.position.set(x, y, 0);
    g.add(s);
  }
  g.scale.setScalar(scale);
  return g;
}

// Sparkles in the storm cloud: little four-point stars, shared by every cloud.
const SPARKLE_SHAPE = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.035 : 0.14;
    const a = (i / 8) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
})();
const SPARKLE_MAT = new THREE.MeshBasicMaterial({ color: 0xfff27a, side: THREE.DoubleSide });

/** A little sparkle (four-point star), facing the camera. */
export function makeSparkle() {
  return new THREE.Mesh(SPARKLE_SHAPE, SPARKLE_MAT);
}

const STORM_GEO = {
  puff: new THREE.SphereGeometry(1, 14, 10),
  glow: new THREE.PlaneGeometry(3.2, 2.0),
};
let stormGlowTex: THREE.CanvasTexture | null | undefined;
function getStormGlowTex(): THREE.CanvasTexture | null {
  if (stormGlowTex !== undefined) return stormGlowTex;
  if (typeof document === 'undefined') return (stormGlowTex = null);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 240, 122, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 200, 48, 0.42)');
  grad.addColorStop(1, 'rgba(255, 190, 40, 0)');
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
  // Upper billowing slate-indigo crown.
  for (const [x, y, z, rx, ry, rz] of [
    [-0.58, 0.14, -0.04, 0.54, 0.46, 0.48],
    [0.04, 0.32, 0.0, 0.72, 0.58, 0.56],
    [0.66, 0.12, -0.02, 0.52, 0.44, 0.46],
  ] as const) {
    const puff = part(STORM_GEO.puff, 0x6c7591, { outline: 0.03, castShadow: false, emissive: 0x181c2b });
    puff.scale.set(rx, ry, rz);
    puff.position.set(x, y, z);
    src.add(puff);
  }
  // Lower brooding charcoal anvil belly.
  for (const [x, y, z, rx, ry, rz] of [
    [-0.62, -0.22, 0.06, 0.52, 0.3, 0.46],
    [0.02, -0.26, 0.1, 0.66, 0.32, 0.5],
    [0.64, -0.22, 0.05, 0.5, 0.28, 0.44],
  ] as const) {
    const puff = part(STORM_GEO.puff, 0x44495e, { outline: 0.03, castShadow: false, emissive: 0x10131e });
    puff.scale.set(rx, ry, rz);
    puff.position.set(x, y, z);
    src.add(puff);
  }
  stormCloudBakedCache = bakeRigidGroup(src);
  return stormCloudBakedCache;
}

/**
 * A small dark storm cloud with sparkles in it (the storm hazard), centred on its middle. Its sparkles are the
 * children named 'sparkle', and 'chargeGlow' pulses beneath it as it charges a bolt.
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
  chargeGlow.position.set(0, -0.52, 0.35);
  chargeGlow.renderOrder = 2;
  g.add(chargeGlow);

  for (const [x, y] of [
    [-0.7, -0.15],
    [-0.25, 0.3],
    [0.2, -0.25],
    [0.6, 0.2],
    [0.95, -0.1],
  ]) {
    const sparkle = makeSparkle();
    sparkle.name = 'sparkle';
    sparkle.position.set(x, y, 0.75);
    g.add(sparkle);
  }
  return g;
}

// The coin is made again every climb, so it shares its shapes and materials rather than leaving new ones on the GPU.
const COIN = {
  disc: new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20),
  halo: new THREE.RingGeometry(0.46, 0.58, 24),
  haloMat: new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
  rayV: new THREE.PlaneGeometry(0.11, 1.35),
  rayH: new THREE.PlaneGeometry(1.35, 0.11),
  rayMat: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
};

export function makeCoin() {
  const g = new THREE.Group();
  const discHolder = new THREE.Group();
  discHolder.name = 'coinDisc';
  const coin = part(COIN.disc, 0xffdc4a, { outline: 0.025, emissive: 0x996300 });
  coin.rotation.x = Math.PI / 2;
  discHolder.add(coin);
  g.add(discHolder);

  // Bright camera-facing sparkle halo + star glint so the lure pops against the dark pit.
  const glint = new THREE.Group();
  glint.name = 'glint';
  const halo = new THREE.Mesh(COIN.halo, COIN.haloMat);
  const rayV = new THREE.Mesh(COIN.rayV, COIN.rayMat);
  const rayH = new THREE.Mesh(COIN.rayH, COIN.rayMat);
  glint.add(halo, rayV, rayH);
  glint.position.z = 0.08;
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

export interface SignOpts {
  subtitle?: string;
  clawed?: boolean;
  snowy?: boolean;
  width?: number;
}

const SIGN_POST_GEO = new THREE.BoxGeometry(0.16, 1.65, 0.16);

/** Wooden signpost anchored in a KayKit carved stone base plaque. */
export function makeSign(text: string, opts: SignOpts = {}) {
  const g = new THREE.Group();
  const stoneBase = cloneAsset('plaque', { height: 0.24, scaleXYZ: [0.85, 1, 0.7], outline: 0.02 });
  if (stoneBase) {
    g.add(stoneBase);
  }
  const post = part(SIGN_POST_GEO, COLORS.wood, { outline: 0.02 });
  post.position.y = 0.85;
  g.add(post);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c6b3c';
  ctx.fillRect(0, 0, 512, 160);
  // Subtle hand-painted plank grain streaks.
  ctx.fillStyle = 'rgba(72, 42, 18, 0.16)';
  for (const [gy, gh] of [
    [22, 6],
    [54, 4],
    [98, 5],
    [130, 6],
  ]) {
    ctx.fillRect(10, gy, 492, gh);
  }
  ctx.strokeStyle = '#5b3a1e';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (opts.subtitle) {
    const size1 = Math.min(54, Math.floor(420 / Math.max(4, text.length * 0.56)));
    const size2 = Math.min(50, Math.floor(440 / Math.max(4, opts.subtitle.length * 0.55)));
    ctx.font = `bold ${size1}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(text, 256, 54);
    ctx.font = `bold ${size2}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(opts.subtitle, 256, 110);
  } else {
    const size = Math.min(72, Math.floor(450 / Math.max(4, text.length * 0.58)));
    ctx.font = `bold ${size}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(text, 256, 84);
  }
  if (opts.clawed) {
    // Three diagonal bear claw gouges across the corner of the sign.
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const ox = 365 + i * 28;
      ctx.beginPath();
      ctx.moveTo(ox - 18, 12);
      ctx.lineTo(ox + 26, 134);
      ctx.strokeStyle = '#3b2112';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#d4a36e';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const boardW = opts.width ?? 2.2;
  const boardGeo = new THREE.BoxGeometry(boardW, 0.7, 0.1);
  const faceMat = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp });
  const board = new THREE.Mesh(boardGeo, [
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    faceMat,
    toon(0x9c6b3c),
  ]);
  board.position.set(0, 1.55, 0.085);
  board.castShadow = true;
  outline(board, 0.03);
  g.add(board);

  if (opts.snowy) {
    const cap = snowPart(SNOW_LUMP, 0.018);
    cap.scale.set(boardW * 0.48, 0.11, 0.16);
    cap.position.set(0.06, 1.94, 0.095);
    g.add(cap);
  }
  const boardOutline = board.getObjectByName('outline') as THREE.Mesh | undefined;
  g.userData.dispose = () => {
    boardOutline?.geometry.dispose();
    boardGeo.dispose();
    faceMat.dispose();
    tex.dispose();
  };
  return g;
}

/** Summit victory flag; returns the whole group plus the waving flag pivot. */
export function makeSummitFlag(): { group: THREE.Group; flag: THREE.Object3D } {
  const group = new THREE.Group();
  const model = cloneAsset('flagRed', {
    height: 2.9,
    scaleXYZ: [0.65, 1, 0.95],
    outline: 0.022,
  });
  if (model) {
    // KayKit flag streams along -Z; rotate -PI/2 around Y so it streams toward +X (the sun).
    model.rotation.y = -Math.PI / 2;
    const pivot = new THREE.Group();
    pivot.add(model);
    group.add(pivot);
    return { group, flag: pivot };
  }

  const pole = part(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), 0xdddddd, { outline: 0.02 });
  pole.position.y = 1.5;
  group.add(pole);
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(1.4, -0.4);
  flagShape.lineTo(0, -0.8);
  const flag = new THREE.Mesh(
    new THREE.ShapeGeometry(flagShape),
    new THREE.MeshToonMaterial({ color: 0xe63946, side: THREE.DoubleSide, gradientMap: toonRamp }),
  );
  flag.position.set(0.05, 3, 0);
  group.add(flag);
  return { group, flag };
}

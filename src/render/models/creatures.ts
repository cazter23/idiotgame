import * as THREE from 'three';
import type { MarmotGag } from '../../sim/level';
import { part, toon } from '../materials';
import { addBakedParts, bakeRigidGroup, COLORS, craftPart, type BakedPart } from './shared';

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

export type BearVariant = 'meadow' | 'alpine' | 'polar';

const BEAR_PALETTES: Record<
  BearVariant,
  { coat: number; belly: number; snout: number; earInner: number; brow: number; claw: number }
> = {
  meadow: { coat: 0x8b522c, belly: 0xc99662, snout: 0xdcb27e, earInner: 0xd99b7c, brow: 0x4b2916, claw: 0xf4ecd8 },
  alpine: { coat: 0x736358, belly: 0xb6a492, snout: 0xc9b8a4, earInner: 0xb88b7d, brow: 0x3b312b, claw: 0xf4ecd8 },
  polar:  { coat: 0xf0f5fb, belly: 0xd4e2f0, snout: 0xe3ecf5, earInner: 0xd4b6be, brow: 0x2c3b52, claw: 0x2c3b52 },
};

interface BearBaked {
  body: BakedPart[];
  head: BakedPart[];
  jaw: BakedPart[];
  leg: BakedPart[];
}

const bearBakedCache: Partial<Record<BearVariant, BearBaked>> = {};

function buildBearBody(variant: BearVariant, pal: BearPalette): THREE.Group {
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

  if (variant === 'alpine') {
    // Frost-dusted shoulder tuft distinguishes the high-mountain grizzly at a glance.
    const frost = craftPart(BEAR_GEO.hump, 0xdde5ec, 'fur', { outline: false });
    frost.scale.set(0.92, 0.36, 0.72);
    frost.position.set(0.24, 0.51, 0);
    bodySrc.add(frost);
  }

  const tail = craftPart(BEAR_GEO.tail, pal.coat, 'fur', { outline: 0.032, castShadow: false });
  tail.position.set(-0.82, 0.08, 0);
  bodySrc.add(tail);
  return bodySrc;
}

type BearPalette = (typeof BEAR_PALETTES)['meadow'];

function buildBearHead(pal: BearPalette): THREE.Group {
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
  return headSrc;
}

function buildBearJaw(pal: BearPalette): THREE.Group {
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
  return jawSrc;
}

function buildBearLeg(pal: BearPalette): THREE.Group {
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
  return legSrc;
}

function getBearBaked(variant: BearVariant): BearBaked {
  const existing = bearBakedCache[variant];
  if (existing) return existing;

  const pal = BEAR_PALETTES[variant];
  const baked: BearBaked = {
    body: bakeRigidGroup(buildBearBody(variant, pal)),
    head: bakeRigidGroup(buildBearHead(pal)),
    jaw: bakeRigidGroup(buildBearJaw(pal)),
    leg: bakeRigidGroup(buildBearLeg(pal)),
  };
  bearBakedCache[variant] = baked;
  return baked;
}

/** A chunky sculpted storybook bear, built facing +x. Body size matches the 74x44 px physics box. */
export function makeBear(variant: boolean | BearVariant = false): BearRig {
  const key: BearVariant = typeof variant === 'string' ? variant : variant ? 'alpine' : 'meadow';
  const pal = BEAR_PALETTES[key];
  const baked = getBearBaked(key);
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

function buildGoatBody(): THREE.Group {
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
  return bodySrc;
}

function buildGoatHead(): THREE.Group {
  const pal = GOAT_PAL;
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
  return headSrc;
}

function buildGoatLeg(): THREE.Group {
  const pal = GOAT_PAL;
  const legSrc = new THREE.Group();
  const leg = craftPart(GOAT_GEO.leg, pal.coat, 'fur', { outline: 0.02 });
  leg.position.y = -0.2;
  const hoof = part(GOAT_GEO.hoof, pal.hoof, { outline: 0.02 });
  hoof.position.y = -0.43;
  legSrc.add(leg, hoof);
  return legSrc;
}

function getGoatBaked() {
  if (goatBakedCache) return goatBakedCache;
  goatBakedCache = {
    body: bakeRigidGroup(buildGoatBody()),
    head: bakeRigidGroup(buildGoatHead()),
    leg: bakeRigidGroup(buildGoatLeg()),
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

// ------------------------------------------------------------------ Marmot

export interface MarmotRig {
  root: THREE.Group;
  head: THREE.Group;
  arms: THREE.Group[];
  /** Optional animated gag prop (orbiting bee, rocking sled, mini-pennant, etc.). */
  prop?: THREE.Group;
}

const MARMOT_FUR = 0xc47438;
const MARMOT_CREAM = 0xffd493;
const MARMOT_INK = 0x342032;

export interface MarmotGagParts {
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly arms: THREE.Group[];
  readonly sphere: THREE.SphereGeometry;
  readonly oval: (
    parent: THREE.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge?: boolean,
  ) => THREE.Mesh;
  readonly slab: (
    parent: THREE.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge?: boolean,
  ) => THREE.Mesh;
  readonly getCyl: () => THREE.CylinderGeometry;
  readonly getCone: () => THREE.ConeGeometry;
}

/** Exhaustive marmot cameo gag prop builders keyed by MarmotGag (compile error if a gag is missing). */
export const MARMOT_GAG_BUILDERS: Record<MarmotGag, (ctx: MarmotGagParts) => THREE.Group | undefined> = {
  sketch({ root, arms, slab, getCyl }) {
    // Sunny Foothills 1: tiny clipboard held in left paw + mossy study log in front.
    const board = new THREE.Group();
    board.position.set(0.02, -0.34, 0.08);
    board.rotation.set(0.65, 0.2, -0.2);
    slab(board, 0x9b5a34, 0, 0, 0, 0.18, 0.23, 0.024);
    slab(board, 0xfff6df, 0, 0, 0.014, 0.145, 0.185, 0.01, false);
    slab(board, 0xffc532, 0, 0.105, 0.018, 0.075, 0.03, 0.018, false);
    arms[0].add(board);

    const log = part(getCyl(), 0x734a30, { outline: 0.016 });
    log.scale.set(0.11, 0.62, 0.11);
    log.rotation.z = Math.PI / 2;
    log.position.set(0, 0.09, 0.28);
    root.add(log);
    return undefined;
  },
  practiceHop({ root, head, oval, slab }) {
    // Sunny Foothills 2: oversized green leaf cap + miniature hiking pack.
    const leaf = new THREE.Group();
    leaf.position.set(0, 0.18, 0.01);
    leaf.rotation.set(-0.15, 0.2, -0.18);
    oval(leaf, 0x57b947, 0, 0.015, 0.02, 0.18, 0.045, 0.14);
    slab(leaf, 0x3b7a2c, -0.14, 0.03, -0.02, 0.12, 0.02, 0.02, false).rotation.z = 0.45;
    head.add(leaf);

    const pack = new THREE.Group();
    pack.position.set(0, 0.34, -0.21);
    slab(pack, 0x5c804e, 0, 0, 0, 0.24, 0.28, 0.14);
    oval(pack, 0xd89f48, 0, 0.16, 0, 0.13, 0.06, 0.08);
    root.add(pack);
    return undefined;
  },
  miniShrine({ root, oval, slab }) {
    // Sunny Foothills 3: miniature hand-built shrine with a golden pebble halo beside him.
    const shrine = new THREE.Group();
    shrine.position.set(0.46, 0, 0.05);
    shrine.rotation.y = -0.35;
    slab(shrine, 0x9b643b, 0, 0.05, 0, 0.34, 0.1, 0.24);
    slab(shrine, 0x804f2d, -0.1, 0.22, 0, 0.05, 0.28, 0.05);
    slab(shrine, 0x804f2d, 0.1, 0.22, 0, 0.05, 0.28, 0.05);
    slab(shrine, 0xe0473c, 0, 0.38, 0, 0.36, 0.06, 0.2);
    oval(shrine, 0xffc532, 0, 0.2, 0.02, 0.07, 0.07, 0.07);
    root.add(shrine);
    return shrine;
  },
  honeyHeist({ root, oval, slab, getCyl }) {
    // Mt. Blunder 1: stolen golden honey jar clutched to chest + orbiting cartoon bee.
    const jar = new THREE.Group();
    jar.position.set(0, 0.3, 0.25);
    const pot = part(getCyl(), 0xf2a522, { outline: 0.014 });
    pot.scale.set(0.11, 0.2, 0.11);
    jar.add(pot);
    oval(jar, 0xffd24c, 0, 0.095, 0, 0.115, 0.04, 0.115, false);
    slab(jar, 0xfff2d4, 0, 0, 0.105, 0.11, 0.07, 0.015, false);
    root.add(jar);

    const beeOrbit = new THREE.Group();
    beeOrbit.position.set(0, 0.88, 0.05);
    const bee = new THREE.Group();
    bee.position.set(0.32, 0, 0);
    oval(bee, 0xffd43b, 0, 0, 0, 0.058, 0.042, 0.042);
    slab(bee, 0x1a1c2b, 0.01, 0, 0, 0.022, 0.072, 0.072, false);
    oval(bee, 0xffffff, -0.01, 0.05, 0.03, 0.032, 0.018, 0.04, false);
    oval(bee, 0xffffff, -0.01, 0.05, -0.03, 0.032, 0.018, 0.04, false);
    beeOrbit.add(bee);
    root.add(beeOrbit);
    return beeOrbit;
  },
  sled({ root, head, oval, slab }) {
    // Mt. Blunder 2: cyan snow goggles + wooden toboggan perched beneath him.
    for (const side of [-1, 1]) {
      oval(head, 0x26324d, 0.08 * side, 0.125, 0.155, 0.068, 0.048, 0.04, false);
      oval(head, 0x79e2ff, 0.08 * side, 0.125, 0.18, 0.052, 0.034, 0.02, false);
    }
    slab(head, 0x26324d, 0, 0.125, 0.165, 0.06, 0.02, 0.02, false);

    const sled = new THREE.Group();
    sled.position.set(0, 0.05, 0.04);
    slab(sled, 0xb86b35, 0, 0.04, 0, 0.36, 0.045, 0.72);
    for (const side of [-1, 1]) {
      slab(sled, 0xd8d8e6, side * 0.15, -0.01, 0.02, 0.035, 0.04, 0.78);
      const tip = slab(sled, 0xd8d8e6, side * 0.15, 0.06, 0.41, 0.035, 0.14, 0.04);
      tip.rotation.x = 0.45;
    }
    root.add(sled);
    return sled;
  },
  staticSummit({ head, arms, oval, getCyl, getCone }) {
    // Mt. Blunder 3: snow goggles + frizzy static fur spikes + bent red mini-pennant.
    for (const side of [-1, 1]) {
      oval(head, 0x26324d, 0.08 * side, 0.125, 0.155, 0.068, 0.048, 0.04, false);
      oval(head, 0x79e2ff, 0.08 * side, 0.125, 0.18, 0.052, 0.034, 0.02, false);
      const spike = part(getCone(), MARMOT_FUR, { outline: 0.01 });
      spike.scale.set(0.05, 0.15, 0.05);
      spike.position.set(side * 0.24, 0.04, -0.02);
      spike.rotation.z = -side * 1.15;
      head.add(spike);
    }
    const tuft = part(getCone(), 0xffe45a, { outline: false, emissive: 0xffc532 });
    tuft.scale.set(0.035, 0.12, 0.035);
    tuft.position.set(0.11, 0.26, 0.02);
    tuft.rotation.z = -0.35;
    head.add(tuft);

    const pennant = new THREE.Group();
    pennant.position.set(0, -0.34, 0.06);
    const pole = part(getCyl(), 0x7b563a, { outline: 0.01 });
    pole.scale.set(0.018, 0.56, 0.018);
    pole.position.set(0, 0.22, 0);
    pole.rotation.z = -0.18;
    pennant.add(pole);
    const cloth = part(getCone(), 0xff5042, { outline: 0.01 });
    cloth.scale.set(0.085, 0.26, 0.025);
    cloth.rotation.z = -Math.PI / 2 - 0.25;
    cloth.position.set(0.16, 0.44, 0);
    pennant.add(cloth);
    arms[1].add(pennant);
    return pennant;
  },
  snowboard({ root, head, oval, slab }) {
    // Mt. Wipeout 1: snow goggles + carved glacier snowboard underfoot.
    for (const side of [-1, 1]) {
      oval(head, 0x22304c, 0.08 * side, 0.125, 0.155, 0.068, 0.048, 0.04, false);
      oval(head, 0x5ff0c8, 0.08 * side, 0.125, 0.18, 0.052, 0.034, 0.02, false);
    }
    const board = new THREE.Group();
    board.position.set(0, 0.04, 0.03);
    slab(board, 0x3ecfb2, 0, 0.02, 0, 0.84, 0.036, 0.26);
    slab(board, 0xff6b52, 0, 0.026, 0, 0.32, 0.038, 0.24, false);
    for (const side of [-1, 1]) {
      const tip = slab(board, 0x3ecfb2, side * 0.44, 0.055, 0, 0.14, 0.035, 0.24);
      tip.rotation.z = side * 0.45;
    }
    root.add(board);
    return board;
  },
  marshmallow({ root, arms, oval, getCyl }) {
    // Mt. Wipeout 2: tiny steaming vent rock beside him + stick with toasted marshmallow in right paw.
    const vent = new THREE.Group();
    vent.position.set(0.42, 0, 0.12);
    const rim = part(getCyl(), 0xc47b40, { outline: 0.014 });
    rim.scale.set(0.16, 0.12, 0.16);
    rim.position.y = 0.06;
    vent.add(rim);
    oval(vent, 0xe8f9ff, 0, 0.22, 0, 0.075, 0.09, 0.075, false);
    root.add(vent);

    const stick = new THREE.Group();
    stick.position.set(0, -0.34, 0.06);
    const rod = part(getCyl(), 0x7b563a, { outline: 0.01 });
    rod.scale.set(0.016, 0.56, 0.016);
    rod.position.set(0.16, 0.12, 0.08);
    rod.rotation.z = -1.05;
    stick.add(rod);
    const mallow = part(getCyl(), 0xfff5e0, { outline: 0.01 });
    mallow.scale.set(0.055, 0.09, 0.055);
    mallow.position.set(0.4, 0.25, 0.08);
    mallow.rotation.z = -1.05;
    stick.add(mallow);
    arms[1].add(stick);
    return vent;
  },
  auroraCheer({ root, arms, sphere, slab, getCyl, getCone }) {
    // Mt. Wipeout 3: emerald aurora scarf + tiny glowing golden summit lantern held up in right paw.
    const scarf = part(getCyl(), 0x4cf5b5, { outline: 0.012 });
    scarf.scale.set(0.18, 0.065, 0.18);
    scarf.position.set(0, 0.48, 0.02);
    root.add(scarf);
    const tail = slab(root, 0x4cf5b5, -0.14, 0.36, 0.12, 0.08, 0.24, 0.04, false);
    tail.rotation.z = -0.25;

    const lantern = new THREE.Group();
    lantern.position.set(0, -0.35, 0.08);
    const handle = part(getCyl(), 0x3b3248, { outline: 0.01 });
    handle.scale.set(0.02, 0.22, 0.02);
    handle.position.y = 0.09;
    const bulb = part(sphere, 0xffe478, { outline: 0.01, emissive: 0xffb833 });
    bulb.scale.set(0.095, 0.115, 0.095);
    bulb.position.y = 0.22;
    const cap = part(getCone(), 0x3b3248, { outline: 0.01 });
    cap.scale.set(0.11, 0.09, 0.11);
    cap.position.y = 0.34;
    lantern.add(handle, bulb, cap);
    arms[1].add(lantern);
    return lantern;
  },
  sunbathe({ head, arms, oval, slab, getCyl }) {
    // Mt. Sizzle 1 (jungle): tiny sunglasses + lush tropical leaf fan in right paw.
    for (const side of [-1, 1]) {
      oval(head, 0x1a1e2e, 0.075 * side, 0.115, 0.175, 0.064, 0.044, 0.025, false);
    }
    slab(head, 0x1a1e2e, 0, 0.12, 0.18, 0.11, 0.018, 0.02, false);
    const fan = new THREE.Group();
    fan.position.set(0, -0.32, 0.07);
    const stem = part(getCyl(), 0x4b7a34, { outline: 0.01 });
    stem.scale.set(0.018, 0.28, 0.018);
    stem.position.y = 0.12;
    const frond = oval(fan, 0x32b56e, 0, 0.34, 0, 0.16, 0.2, 0.03);
    frond.rotation.z = 0.12;
    fan.add(stem);
    arms[1].add(fan);
    return fan;
  },
  lavaSmore({ root, arms, oval, getCyl }) {
    // Mt. Sizzle 2 (basalt ash): glowing magma crack rock beside him + stick with toasted marshmallow.
    const fissure = new THREE.Group();
    fissure.position.set(0.42, 0, 0.12);
    const rock = part(getCyl(), 0x3b323d, { outline: 0.014 });
    rock.scale.set(0.18, 0.1, 0.18);
    rock.position.y = 0.05;
    const glow = part(getCyl(), 0xff6a1a, { outline: false, emissive: 0xff4500 });
    glow.scale.set(0.12, 0.04, 0.12);
    glow.position.y = 0.1;
    fissure.add(rock, glow);
    root.add(fissure);

    const stick = new THREE.Group();
    stick.position.set(0, -0.34, 0.06);
    const rod = part(getCyl(), 0x5c3e26, { outline: 0.01 });
    rod.scale.set(0.016, 0.56, 0.016);
    rod.position.set(0.16, 0.12, 0.08);
    rod.rotation.z = -1.05;
    stick.add(rod);
    oval(stick, 0xfff0d4, 0.4, 0.25, 0.08, 0.06, 0.055, 0.06);
    arms[1].add(stick);
    return fissure;
  },
  palmFan({ arms, oval, getCyl }) {
    // Mt. Sizzle 3 (caldera summit): oversized mini palm frond frantically fanning itself.
    const palm = new THREE.Group();
    palm.position.set(0, -0.34, 0.08);
    const handle = part(getCyl(), 0x4b7a34, { outline: 0.01 });
    handle.scale.set(0.02, 0.34, 0.02);
    handle.position.y = 0.14;
    palm.add(handle);
    for (const [fx, fy, rz] of [
      [-0.1, 0.36, 0.45],
      [0, 0.42, 0],
      [0.1, 0.36, -0.45],
    ] as const) {
      const leaf = oval(palm, 0x2ea86e, fx, fy, 0, 0.09, 0.19, 0.025);
      leaf.rotation.z = rz;
    }
    arms[1].add(palm);
    return palm;
  },
  sunHat({ root, head, arms, oval, slab, getCyl }) {
    // Mt. Mirage 1: wide desert explorer sun-hat + tiny sandstone hieroglyph sketch tablet.
    const hat = new THREE.Group();
    hat.position.set(0, 0.2, 0);
    oval(hat, 0xe8c47a, 0, 0, 0, 0.34, 0.035, 0.34);
    oval(hat, 0xd4a65a, 0, 0.08, 0, 0.19, 0.11, 0.19);
    slab(hat, 0xc85238, 0, 0.03, 0, 0.28, 0.032, 0.28, false);
    head.add(hat);

    const tablet = new THREE.Group();
    tablet.position.set(0.02, -0.34, 0.08);
    tablet.rotation.set(0.55, 0.15, -0.15);
    slab(tablet, 0xd8a866, 0, 0, 0, 0.18, 0.22, 0.032);
    slab(tablet, 0xffd24a, 0, 0.04, 0.024, 0.06, 0.06, 0.01, false);
    arms[0].add(tablet);

    const jar = part(getCyl(), 0xc47342, { outline: 0.014 });
    jar.scale.set(0.11, 0.22, 0.11);
    jar.position.set(0.38, 0.11, 0.12);
    root.add(jar);
    return hat;
  },
  sandCastle({ root, arms, oval, slab, getCyl, getCone }) {
    // Mt. Mirage 2: miniature sandcastle pyramid + tiny yellow bucket in right paw.
    const castle = new THREE.Group();
    castle.position.set(0.46, 0, 0.12);
    slab(castle, 0xe8c074, 0, 0.08, 0, 0.34, 0.16, 0.34);
    slab(castle, 0xdfb262, 0, 0.2, 0, 0.22, 0.12, 0.22);
    const tip = part(getCone(), 0xffd24a, { outline: 0.012 });
    tip.scale.set(0.12, 0.16, 0.12);
    tip.position.set(0, 0.34, 0);
    castle.add(tip);
    root.add(castle);

    const bucket = new THREE.Group();
    bucket.position.set(0, -0.34, 0.08);
    const pail = part(getCyl(), 0x45b8e0, { outline: 0.012 });
    pail.scale.set(0.09, 0.14, 0.09);
    bucket.add(pail);
    oval(bucket, 0xf2cf82, 0, 0.07, 0, 0.085, 0.03, 0.085, false);
    arms[1].add(bucket);
    return castle;
  },
  obeliskCheer({ root, arms, slab, getCone }) {
    // Mt. Mirage 3 (summit): miniature golden sandstone obelisk + waving sun-dial pennant.
    const obelisk = new THREE.Group();
    obelisk.position.set(0.44, 0, 0.08);
    slab(obelisk, 0xd8a35a, 0, 0.24, 0, 0.16, 0.48, 0.16);
    const cap = part(getCone(), 0xffd84a, { outline: 0.012, emissive: 0xd99b1e });
    cap.scale.set(0.115, 0.14, 0.115);
    cap.position.set(0, 0.55, 0);
    obelisk.add(cap);
    root.add(obelisk);

    const flag = new THREE.Group();
    flag.position.set(0, -0.34, 0.08);
    slab(flag, 0x8a5832, 0, 0.18, 0, 0.025, 0.42, 0.025);
    slab(flag, 0xffc83a, 0.12, 0.32, 0, 0.22, 0.12, 0.018);
    arms[1].add(flag);
    return obelisk;
  },
  cloudClipboard({ root, arms, oval, slab }) {
    // Mt. Audacity 1 (base staircase): sitting on a tiny cloud puff holding an HR clipboard!
    const cloud = new THREE.Group();
    oval(cloud, 0xffffff, 0, 0.02, 0, 0.42, 0.16, 0.32);
    oval(cloud, 0xf2f7ff, -0.22, 0.06, 0.04, 0.22, 0.12, 0.22, false);
    oval(cloud, 0xf2f7ff, 0.22, 0.06, 0.04, 0.22, 0.12, 0.22, false);
    root.add(cloud);

    const board = new THREE.Group();
    board.position.set(0, -0.34, 0.1);
    slab(board, 0xd49b46, 0, 0.08, 0, 0.22, 0.28, 0.03);
    slab(board, 0xfffdf5, 0, 0.08, 0.02, 0.18, 0.22, 0.02, false);
    arms[0].add(board);
    return cloud;
  },
  zeroGFloat({ root, head, oval }) {
    // Mt. Audacity 2 (Weightlessness Annex): tiny golden halo ring & translucent bubble!
    const bubble = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.025, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0xffe46b }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.26, 0);
    head.add(ring);
    oval(bubble, 0x8ef2ff, 0.38, 0.42, 0.05, 0.12, 0.12, 0.12);
    oval(bubble, 0xffe47a, -0.34, 0.56, 0.04, 0.09, 0.09, 0.09);
    root.add(bubble);
    return bubble;
  },
  finalePanel({ root, arms, slab, oval }) {
    // Mt. Audacity 3 (summit All-Star Marmot panel): gilded 10/10 judge desk + golden trophy!
    const desk = new THREE.Group();
    desk.position.set(0, 0, 0.36);
    slab(desk, 0xfaf7ef, 0, 0.22, 0, 0.96, 0.44, 0.28);
    slab(desk, 0xf2c952, 0, 0.45, 0, 1.02, 0.07, 0.32);
    oval(desk, 0xffe46b, -0.34, 0.58, 0, 0.12, 0.14, 0.12);
    oval(desk, 0xffe46b, 0.34, 0.58, 0, 0.12, 0.14, 0.12);
    root.add(desk);

    const card = new THREE.Group();
    card.position.set(0, -0.34, 0.08);
    slab(card, 0xfffdf5, 0, 0.2, 0, 0.28, 0.22, 0.025);
    slab(card, 0xe63946, 0, 0.2, 0.02, 0.18, 0.08, 0.015, false);
    arms[1].add(card);
    return desk;
  },
};

/**
 * Chubby storybook marmot spectator built facing +z. Per-call geometries are intentional so callers can
 * dispose the whole rig without touching any shared model cache.
 */
export function makeMarmot(opts: { beanie?: boolean; gag?: MarmotGag } = {}): MarmotRig {
  const root = new THREE.Group();
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  let box: THREE.BoxGeometry | null = null;
  let cyl: THREE.CylinderGeometry | null = null;
  let cone: THREE.ConeGeometry | null = null;
  const getBox = () => (box ??= new THREE.BoxGeometry(1, 1, 1));
  const getCyl = () => (cyl ??= new THREE.CylinderGeometry(1, 1, 1, 10));
  const getCone = () => (cone ??= new THREE.ConeGeometry(1, 1, 6));
  const gag = opts.gag;

  const oval = (
    parent: THREE.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge = true,
  ) => {
    const mesh = part(sphere, color, { outline: edge ? 0.012 : false });
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  };
  const slab = (
    parent: THREE.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge = true,
  ) => {
    const mesh = part(getBox(), color, { outline: edge ? 0.012 : false });
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  };

  oval(root, MARMOT_FUR, 0, 0.32, -0.03, 0.19, 0.31, 0.18);
  oval(root, MARMOT_CREAM, 0, 0.32, 0.06, 0.16, 0.25, 0.13, false);
  oval(root, 0x965032, 0, 0.16, -0.28, 0.11, 0.12, 0.29).rotation.x = 0.27;

  const head = new THREE.Group();
  head.position.set(0, 0.61, 0.045);
  root.add(head);
  oval(head, MARMOT_FUR, 0, 0, 0, 0.216, 0.19, 0.18);
  oval(head, MARMOT_CREAM, 0, -0.055, 0.12, 0.16, 0.1, 0.11, false);
  oval(head, MARMOT_INK, 0, -0.01, 0.23, 0.047, 0.031, 0.025, false);
  oval(head, MARMOT_INK, 0, -0.086, 0.212, 0.041, 0.04, 0.012, false);

  const arms = [-1, 1].map((side) => {
    oval(root, 0x834128, 0.105 * side, 0.048, 0.074, 0.087, 0.05, 0.14);
    oval(head, MARMOT_FUR, 0.163 * side, 0.114, -0.04, 0.071, 0.074, 0.05);
    oval(head, 0x884029, 0.163 * side, 0.114, -0.006, 0.04, 0.045, 0.024, false);
    oval(head, 0xffffff, 0.081 * side, 0.046, 0.152, 0.065, 0.076, 0.044);
    oval(head, MARMOT_INK, 0.081 * side + 0.017, 0.065, 0.191, 0.026, 0.036, 0.015, false);
    const arm = new THREE.Group();
    arm.position.set(side * 0.144, 0.406, 0.09);
    root.add(arm);
    oval(arm, MARMOT_FUR, 0, -0.167, 0, 0.053, 0.212, 0.057);
    oval(arm, 0x8f4824, 0, -0.354, 0, 0.055, 0.064, 0.059, false);
    return arm;
  });

  if (opts.beanie) {
    const hat = new THREE.Group();
    hat.position.set(0, 0.168, 0.012);
    oval(hat, 0xe0473c, 0, 0.042, 0, 0.105, 0.092, 0.102);
    oval(hat, 0xc63a30, 0, 0, 0, 0.112, 0.03, 0.108);
    oval(hat, 0xfff2d4, 0, 0.15, 0, 0.038, 0.04, 0.038);
    head.add(hat);
  }

  const prop = gag
    ? MARMOT_GAG_BUILDERS[gag]({ root, head, arms, sphere, oval, slab, getCyl, getCone })
    : undefined;

  return { root, head, arms, prop };
}

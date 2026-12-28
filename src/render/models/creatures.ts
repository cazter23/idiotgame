import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

export interface MarmotAssistant {
  root: THREE.Group;
  head: THREE.Group;
  paw: THREE.Group;
  helmet?: THREE.Group;
}

export interface MarmotGagSet {
  doll?: THREE.Group;
  tool?: THREE.Group;
  detail?: THREE.Group;
  extra?: THREE.Group;
  assistant?: MarmotAssistant;
}

export interface MarmotRig {
  root: THREE.Group;
  performer: THREE.Group;
  head: THREE.Group;
  arms: THREE.Group[];
  mouth: THREE.Mesh;
  pupils: THREE.Mesh[];
  set: MarmotGagSet;
  symbols?: THREE.Group[];
  helmet?: THREE.Group;
}

const MARMOT_FUR = 0xc47438;
const MARMOT_CREAM = 0xffd493;
const MARMOT_INK = 0x342032;

export interface MarmotGagParts {
  readonly root: THREE.Group;
  readonly performer: THREE.Group;
  readonly head: THREE.Group;
  readonly arms: THREE.Group[];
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

function at(parent: THREE.Object3D, name: string, x: number, y: number, z = 0): THREE.Group {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function cylinder(
  ctx: MarmotGagParts, parent: THREE.Object3D, color: number,
  x: number, y: number, z: number, radius: number, height: number,
) {
  const mesh = part(ctx.getCyl(), color, { outline: false, castShadow: false });
  mesh.position.set(x, y, z);
  mesh.scale.set(radius, height, radius);
  parent.add(mesh);
  return mesh;
}

function badge(ctx: MarmotGagParts, parent: THREE.Object3D, kind: 'check' | 'cross' | 'star' | 'query' | 'sweat') {
  const colors = { check: 0x2a966a, cross: 0xe34d5f, star: 0xffc334, query: 0x9361de, sweat: 0x57b8de };
  const ink = colors[kind];
  const bar = (x: number, y: number, length: number, angle: number) => {
    ctx.slab(parent, ink, x, y, 0, 0.039, length, 0.035, false).rotation.z = angle;
  };
  if (kind === 'check') {
    bar(-0.053, -0.028, 0.1, 0.75);
    bar(0.025, 0.02, 0.18, -0.65);
  } else if (kind === 'cross') {
    bar(0, 0, 0.21, 0.75);
    bar(0, 0, 0.21, -0.75);
  } else if (kind === 'star') {
    for (let i = 0; i < 5; i++) {
      const angle = i * 2 * Math.PI / 5;
      const point = part(ctx.getCone(), ink, { outline: false, castShadow: false });
      point.scale.set(0.043, 0.13, 0.027);
      point.position.set(-Math.sin(angle) * 0.055, Math.cos(angle) * 0.055, 0);
      point.rotation.z = angle;
      parent.add(point);
    }
    ctx.oval(parent, ink, 0, 0, 0, 0.055, 0.055, 0.025, false);
  } else if (kind === 'query') {
    bar(0, 0.093, 0.115, Math.PI / 2);
    bar(0.053, 0.049, 0.075, 0);
    bar(0.022, 0.004, 0.09, -0.95);
    ctx.oval(parent, ink, -0.01, -0.068, 0, 0.024, 0.025, 0.022, false);
  } else {
    ctx.oval(parent, ink, 0, -0.018, 0, 0.053, 0.064, 0.032, false).rotation.z = -0.4;
    ctx.oval(parent, ink, -0.025, 0.038, 0, 0.032, 0.056, 0.03, false).rotation.z = -0.4;
  }
}

function symbols(ctx: MarmotGagParts) {
  return (['query', 'sweat', 'star', 'check', 'cross'] as const).map((kind) => {
    const node = at(ctx.root, kind, -0.16, 0.98, 0.37);
    badge(ctx, node, kind);
    node.visible = false;
    return node;
  });
}

function helmet(ctx: MarmotGagParts, parent: THREE.Object3D) {
  const cap = at(parent, 'safety helmet', 0, 0.15, 0.01);
  ctx.oval(cap, 0xf9bc34, 0, 0.025, 0, 0.23, 0.098, 0.2);
  ctx.oval(cap, 0xfad662, 0, 0, 0.052, 0.24, 0.029, 0.2);
  return cap;
}

function assistant(ctx: MarmotGagParts, x: number, z = 0) {
  const { root, oval } = ctx;
  const body = at(root, 'research assistant', x, 0, z);
  oval(body, 0xa85934, 0, 0.24, 0, 0.16, 0.23, 0.13);
  oval(body, MARMOT_CREAM, 0, 0.25, 0.091, 0.12, 0.17, 0.064, false);
  const head = at(body, 'assistant head', 0, 0.49, 0.018);
  oval(head, 0xb7673c, 0, 0, 0, 0.18, 0.15, 0.14);
  oval(head, MARMOT_CREAM, 0, -0.051, 0.097, 0.12, 0.078, 0.075, false);
  oval(head, MARMOT_INK, 0, -0.035, 0.168, 0.052, 0.035, 0.025, false);
  for (const side of [-1, 1]) {
    oval(head, 0xb7673c, side * 0.142, 0.093, -0.02, 0.052, 0.06, 0.04);
    oval(head, 0xfffaf1, side * 0.072, 0.035, 0.126, 0.049, 0.057, 0.03, false);
    oval(head, MARMOT_INK, side * 0.067, 0.034, 0.151, 0.022, 0.029, 0.014, false);
  }
  const paw = at(body, 'assistant paw', -0.113, 0.34, 0.07);
  oval(paw, 0x97502f, 0, -0.1, 0, 0.047, 0.13, 0.046);
  return { root: body, head, paw };
}

type DollGear = 'plain' | 'helmet' | 'ski' | 'parasol' | 'pharaoh' | 'office';

function woodenGary(
  ctx: MarmotGagParts, x: number, y = 0, z = 0.28, gear: DollGear = 'plain', parent = ctx.root,
) {
  const { oval, slab } = ctx;
  const doll = at(parent, 'Wooden Gary', x, y, z);
  slab(doll, 0x67ab8a, 0, 0.18, 0, 0.19, 0.18, 0.13);
  oval(doll, 0xe6ab69, 0, 0.336, 0.019, 0.115, 0.115, 0.087);
  oval(doll, 0x9d5b34, 0, 0.318, 0.102, 0.03, 0.027, 0.028, false);
  oval(doll, 0xdd3a46, 0, 0.425, 0.014, 0.119, 0.057, 0.095);
  slab(doll, 0xae2937, 0, 0.411, 0.017, 0.215, 0.041, 0.153);
  oval(doll, 0xffe2ae, 0, 0.487, 0.013, 0.028, 0.028, 0.027, false);
  for (const side of [-1, 1]) {
    slab(doll, 0xda9b58, side * 0.116, 0.18, 0.004, 0.047, 0.153, 0.056).rotation.z = side * 0.31;
    slab(doll, 0x70442d, side * 0.054, 0.048, 0.035, 0.072, 0.091, 0.15);
    oval(doll, MARMOT_INK, side * 0.043, 0.355, 0.095, 0.012, 0.019, 0.012, false);
    if (gear === 'ski') {
      slab(doll, 0x29cbbf, side * 0.083, 0.01, 0.065, 0.066, 0.024, 0.51).rotation.y = side * 0.09;
      slab(doll, 0x26354d, side * 0.057, 0.361, 0.094, 0.11, 0.079, 0.052);
      slab(doll, 0x87edff, side * 0.057, 0.367, 0.125, 0.078, 0.047, 0.018, false);
    }
    if (gear === 'pharaoh') {
      for (let i = 0; i < 3; i++) {
        slab(doll, i === 1 ? 0x286d92 : 0xffcc43, side * (0.12 + i * 0.014), 0.406 - i * 0.046, 0.019, 0.092, 0.055, 0.16);
      }
    }
  }
  if (gear === 'helmet') {
    oval(doll, 0xf5cf3b, 0, 0.488, -0.019, 0.159, 0.058, 0.121);
    slab(doll, 0xf5cf3b, 0, 0.461, -0.028, 0.3, 0.025, 0.179);
  }
  if (gear === 'pharaoh') oval(doll, 0xffdf68, 0, 0.467, 0.107, 0.041, 0.059, 0.03);
  if (gear === 'parasol' || gear === 'office') {
    slab(doll, 0xf7db88, 0, 0.208, 0.078, 0.103, 0.08, 0.025);
    slab(doll, gear === 'office' ? 0x485b89 : 0x80432f, 0, 0.21, 0.094, 0.05, 0.039, 0.018, false);
  }
  return doll;
}

function sheet(ctx: MarmotGagParts, parent: THREE.Object3D, color = 0xffefd1) {
  ctx.slab(parent, color, 0, 0, 0, 0.32, 0.38, 0.026);
  for (let i = 0; i < 3; i++) {
    ctx.slab(parent, 0x96795e, -0.04, 0.079 - 0.076 * i, 0.018, 0.165 - i * 0.022, 0.021, 0.015, false);
  }
}

function clipboard(ctx: MarmotGagParts) {
  const board = at(ctx.root, 'field notes', -0.26, 0.47, 0.36);
  ctx.slab(board, 0x875539, 0, 0, -0.022, 0.37, 0.43, 0.075);
  sheet(ctx, board);
  ctx.slab(board, 0xffc23c, 0, 0.196, 0.035, 0.132, 0.053, 0.05);
  const pencil = at(ctx.arms[1], 'pencil', 0, -0.34, 0.063);
  ctx.slab(pencil, 0xeeb537, 0, 0.08, 0, 0.045, 0.27, 0.043).rotation.z = -0.29;
  return board;
}

function parasol(ctx: MarmotGagParts, x: number, color: number) {
  const shade = at(ctx.root, 'personal parasol', x, 0, 0.16);
  cylinder(ctx, shade, 0x995c3a, 0, 0.34, 0, 0.025, 0.68);
  ctx.oval(shade, color, 0, 0.72, 0, 0.34, 0.096, 0.26);
  ctx.oval(shade, 0xffe7a8, 0, 0.749, 0, 0.216, 0.078, 0.173, false);
  return shade;
}

function heatSource(ctx: MarmotGagParts, x: number, lava: boolean) {
  const vent = at(ctx.root, lava ? 'magma sample' : 'roasting fire', x, 0, 0.29);
  ctx.oval(vent, lava ? 0x45354c : 0x936049, 0, 0.068, 0, 0.26, 0.091, 0.17);
  ctx.oval(vent, 0xfe6d35, 0, 0.149, 0, 0.139, 0.063, 0.108);
  const flame = at(vent, 'flame', 0, 0.12, 0.015);
  ctx.oval(flame, 0xff8150, 0, 0.098, 0, 0.078, 0.128, 0.067);
  ctx.oval(flame, 0xffdc57, 0.014, 0.073, 0.04, 0.043, 0.087, 0.039, false);
  return flame;
}

function soot(ctx: MarmotGagParts, parent: THREE.Group, x: number, y: number, z: number) {
  const scorch = at(parent, 'scorch mark', x, y, z);
  ctx.oval(scorch, 0x3d3645, 0, 0, 0, 0.094, 0.065, 0.028);
  ctx.oval(scorch, 0x655464, 0.04, 0.064, -0.005, 0.052, 0.058, 0.029, false);
  scorch.visible = false;
  return scorch;
}

function desk(ctx: MarmotGagParts, x: number, gilded: boolean) {
  const table = at(ctx.root, gilded ? 'supervisor desk' : 'forms desk', x, 0, 0.44);
  ctx.slab(table, gilded ? 0xf6e4b1 : 0x6b5092, 0, 0.18, 0, 1.07, 0.36, 0.31);
  ctx.slab(table, gilded ? 0xffc94c : 0xa57fc0, 0, 0.37, 0, 1.15, 0.078, 0.39);
  ctx.slab(table, gilded ? 0xc78a37 : 0xd9bbe1, 0, 0.2, 0.17, 0.41, 0.15, 0.03);
  const seal = at(table, 'office seal', 0, 0.2, 0.2);
  seal.scale.setScalar(0.6);
  badge(ctx, seal, gilded ? 'star' : 'check');
  return table;
}

/** Each builder owns the small stage around one authored marmot. */
export const MARMOT_GAG_BUILDERS: Record<MarmotGag, (ctx: MarmotGagParts) => MarmotGagSet> = {
  sketch(ctx) {
    const board = clipboard(ctx);
    const sketch = at(board, 'comparison sketch', 0.03, -0.033, 0.03);
    sketch.scale.setScalar(0.46);
    woodenGary(ctx, 0, -0.19, 0, 'plain', sketch);
    return { doll: woodenGary(ctx, 0.59), tool: board };
  },
  practiceHop(ctx) {
    ctx.oval(ctx.head, 0x65b54b, 0, 0.2, 0.015, 0.23, 0.047, 0.144).rotation.z = 0.27;
    ctx.slab(ctx.root, 0x7e795c, 0.65, 0.052, 0.24, 0.61, 0.1, 0.36);
    return { doll: woodenGary(ctx, 0.63, 0.101) };
  },
  miniShrine(ctx) {
    const { slab, root } = ctx;
    const altar = at(root, 'Wooden Gary shrine', 0.63, 0, 0.16);
    slab(altar, 0x98633f, 0, 0.06, 0, 0.59, 0.12, 0.44);
    for (const side of [-1, 1]) slab(altar, 0xac7047, side * 0.25, 0.37, -0.13, 0.073, 0.61, 0.08);
    slab(altar, 0xd95348, 0, 0.68, 0, 0.61, 0.091, 0.39);
    const seal = at(altar, 'shrine ornament', 0, 0.68, 0.207);
    badge(ctx, seal, 'star');
    return { doll: woodenGary(ctx, 0, 0.125, 0.09, 'plain', altar), tool: seal };
  },
  honeyHeist(ctx) {
    const jar = at(ctx.root, 'stolen honey', -0.19, 0.12, 0.39);
    cylinder(ctx, jar, 0xe9a532, 0, 0.06, 0, 0.133, 0.23);
    cylinder(ctx, jar, 0x9c5e39, 0, 0.181, 0, 0.141, 0.049);
    ctx.slab(jar, 0xffeb9a, 0, 0.052, 0.133, 0.16, 0.105, 0.02);
    const bee = at(ctx.root, 'decoy bee', -0.47, 0.71, 0.39);
    ctx.oval(bee, 0xffc940, 0, 0, 0, 0.115, 0.067, 0.063);
    cylinder(ctx, bee, MARMOT_INK, 0.009, 0, 0, 0.068, 0.041).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) ctx.oval(bee, 0xfff7dd, 0, 0.065, side * 0.049, 0.053, 0.033, 0.046, false);
    return { doll: woodenGary(ctx, 0.61), tool: bee, detail: jar };
  },
  sled(ctx) {
    const { root, slab } = ctx;
    const sled = at(root, 'unmanned sled', 0.56, 0.05, 0.28);
    slab(sled, 0xb66c3c, 0, 0.048, 0, 0.71, 0.061, 0.31);
    for (const side of [-1, 1]) {
      slab(sled, 0xb5d6de, 0, -0.013, side * 0.13, 0.76, 0.043, 0.052);
      slab(sled, 0xb5d6de, 0.365, 0.039, side * 0.13, 0.134, 0.045, 0.052).rotation.z = 0.5;
    }
    const doll = woodenGary(ctx, -0.07, 0.077, 0, 'helmet', sled);
    slab(doll, 0x4c3c58, 0.007, 0.161, 0.081, 0.24, 0.034, 0.037).rotation.z = -0.38;
    const reins = at(ctx.arms[1], 'loose reins', 0.045, -0.31, 0.08);
    slab(reins, 0x9c5834, 0.12, -0.027, 0, 0.27, 0.03, 0.028).rotation.z = -0.27;
    return { doll, tool: sled, detail: reins };
  },
  staticSummit(ctx) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const spike = part(ctx.getCone(), i === 0 ? 0xffdc66 : MARMOT_FUR, { outline: false, castShadow: false });
        spike.scale.set(0.056, 0.24, 0.06);
        spike.position.set(side * (0.11 + i * 0.06), 0.213 - i * 0.065, 0.008);
        spike.rotation.z = -side * (0.27 + i * 0.35);
        ctx.head.add(spike);
      }
    }
    const platform = at(ctx.root, 'inspection plinth', 0.57, 0, 0.29);
    cylinder(ctx, platform, 0xa38990, 0, 0.061, 0, 0.217, 0.12);
    return { doll: woodenGary(ctx, 0.57, 0.12, 0.3, 'helmet') };
  },
  snowboard(ctx) {
    const ramp = at(ctx.root, 'ski jump', 0.63, 0.069, 0.15);
    ctx.slab(ramp, 0xaadcea, 0, 0.02, 0, 0.88, 0.119, 0.42).rotation.z = 0.14;
    ctx.slab(ramp, 0x38a6a9, 0.375, 0.132, 0.016, 0.095, 0.053, 0.38).rotation.z = 0.14;
    return { doll: woodenGary(ctx, 0.54, 0.15, 0.28, 'ski'), assistant: assistant(ctx, 1.21, -0.08) };
  },
  marshmallow(ctx) {
    const flame = heatSource(ctx, 0.63, false);
    const stick = at(ctx.arms[1], 'marshmallow stick', 0, -0.34, 0.08);
    ctx.slab(stick, 0x935837, 0.172, -0.025, 0, 0.38, 0.029, 0.03).rotation.z = -0.12;
    ctx.slab(stick, 0xffefe0, 0.356, -0.045, 0, 0.108, 0.102, 0.092);
    const doll = woodenGary(ctx, 0.44, 0, 0.44, 'ski');
    return { doll, tool: flame, detail: soot(ctx, doll, 0.02, 0.056, 0.122) };
  },
  auroraCheer(ctx) {
    ctx.oval(ctx.performer, 0x46dca6, 0, 0.496, 0.041, 0.19, 0.05, 0.156);
    const plinth = at(ctx.root, 'relic plinth', 0.56, 0, 0.24);
    cylinder(ctx, plinth, 0x537da0, 0, 0.069, 0, 0.228, 0.137);
    const relic = at(ctx.root, 'relic halo', 0.56, 0.56, 0.24);
    badge(ctx, relic, 'star');
    relic.visible = false;
    return { doll: woodenGary(ctx, 0.56, 0.14, 0.3, 'ski'), tool: relic, assistant: assistant(ctx, -0.65) };
  },
  sunbathe(ctx) {
    const mat = at(ctx.root, 'sun lounger', 0.65, 0.078, 0.27);
    ctx.slab(mat, 0x398f87, 0, 0, 0, 0.58, 0.098, 0.36);
    ctx.slab(mat, 0xffe9ae, 0.15, 0.057, 0, 0.105, 0.024, 0.35, false);
    return { doll: woodenGary(ctx, 0.66, 0.13, 0.33, 'parasol'), tool: parasol(ctx, 0.7, 0xe85c59) };
  },
  lavaSmore(ctx) {
    const shade = parasol(ctx, 0.69, 0xe85c59);
    return {
      doll: woodenGary(ctx, 0.67, 0, 0.3, 'parasol'),
      tool: shade,
      detail: heatSource(ctx, 0.38, true),
      extra: soot(ctx, shade, -0.18, 0.723, 0.225),
    };
  },
  palmFan(ctx) {
    const fan = at(ctx.root, 'personal leaf fan', 0.32, 0.41, 0.25);
    ctx.slab(fan, 0x6b8c3f, 0, 0.14, 0, 0.045, 0.32, 0.042);
    for (const side of [-1, 0, 1]) {
      ctx.oval(fan, side === 0 ? 0x66c464 : 0x278d65, side * 0.107, 0.39, 0, 0.092, 0.17, 0.028).rotation.z = -side * 0.49;
    }
    return { doll: woodenGary(ctx, 0.77, 0, 0.33, 'parasol'), tool: fan, detail: parasol(ctx, 0.81, 0xef7865) };
  },
  sunHat(ctx) {
    ctx.oval(ctx.head, 0xe3b76b, 0, 0.179, 0.013, 0.31, 0.049, 0.26);
    ctx.oval(ctx.head, 0xc99450, 0, 0.238, 0, 0.167, 0.089, 0.147);
    const tablet = at(ctx.root, 'Wooden Gary hieroglyph', 0.64, 0.21, 0.27);
    ctx.slab(tablet, 0xbb8654, 0, 0, 0, 0.56, 0.58, 0.115);
    ctx.slab(tablet, 0xf1ce8e, 0, 0, 0.063, 0.46, 0.49, 0.024);
    ctx.oval(tablet, 0x9b6243, -0.02, 0.09, 0.083, 0.077, 0.082, 0.023, false);
    ctx.slab(tablet, 0xb44c3e, -0.029, 0.145, 0.099, 0.165, 0.043, 0.024, false);
    ctx.slab(tablet, 0x9b6243, -0.023, -0.068, 0.088, 0.097, 0.21, 0.025, false);
    for (const side of [-1, 1]) ctx.slab(tablet, 0x9b6243, side * 0.085 - 0.023, -0.055, 0.087, 0.035, 0.13, 0.023, false).rotation.z = side * 0.4;
    return { doll: woodenGary(ctx, -0.55, 0, 0.26), tool: tablet };
  },
  sandCastle(ctx) {
    const pyramid = at(ctx.root, 'model pyramid', 0.63, 0, 0.27);
    for (let i = 0; i < 4; i++) {
      const width = 0.7 - i * 0.15;
      ctx.slab(pyramid, i % 2 ? 0xf1c87f : 0xd99c55, 0, 0.07 + i * 0.13, 0, width, 0.14, width * 0.76);
    }
    pyramid.scale.y = 0.15;
    const bucket = at(ctx.arms[1], 'sand bucket', 0.034, -0.35, 0.06);
    cylinder(ctx, bucket, 0x51c4ca, 0, 0, 0, 0.1, 0.16);
    cylinder(ctx, bucket, 0xf2cc83, 0, 0.085, 0, 0.09, 0.026);
    return { doll: woodenGary(ctx, 0.64, 0, 0.3), tool: pyramid, detail: bucket, assistant: assistant(ctx, 1.19, -0.07) };
  },
  obeliskCheer(ctx) {
    const sarcophagus = at(ctx.root, 'gilded sarcophagus', 0.62, 0.09, 0.22);
    ctx.slab(sarcophagus, 0xcd8b45, 0, 0.27, 0, 0.47, 0.58, 0.26);
    ctx.slab(sarcophagus, 0x285775, 0, 0.29, 0.137, 0.37, 0.49, 0.028);
    const lid = at(sarcophagus, 'sarcophagus lid', 0, 0.29, 0.19);
    ctx.oval(lid, 0xffc34b, 0, 0, 0, 0.229, 0.307, 0.068);
    ctx.slab(lid, 0x2f7e9b, 0, 0.095, 0.071, 0.28, 0.058, 0.018, false);
    const doll = woodenGary(ctx, 0.62, 0.11, 0.41, 'pharaoh');
    doll.visible = false;
    return { doll, tool: lid, assistant: assistant(ctx, -0.62) };
  },
  cloudClipboard(ctx) {
    const cloud = at(ctx.root, 'cloud service counter', 0.43, 0, 0.14);
    for (const x of [-0.27, 0, 0.27]) ctx.oval(cloud, 0xe9eaff, x, 0.078, 0, 0.25, 0.13, 0.22);
    const credentials = at(ctx.root, 'credential card', 0.58, 0.34, 0.51);
    ctx.slab(credentials, 0xf5e3bc, 0, 0, 0, 0.21, 0.17, 0.035);
    ctx.oval(credentials, 0xd3454e, -0.054, 0.026, 0.023, 0.035, 0.051, 0.013, false);
    ctx.slab(credentials, 0x655693, 0.042, 0, 0.025, 0.081, 0.025, 0.014, false);
    return { doll: woodenGary(ctx, 0.61, 0.2, 0.26, 'office'), tool: clipboard(ctx), detail: credentials };
  },
  zeroGFloat(ctx) {
    const samples = at(ctx.root, 'weightless specimens', 0.36, 0.48, 0.12);
    ctx.oval(samples, 0x89dbe8, 0.58, 0.04, 0, 0.11, 0.11, 0.11);
    ctx.oval(samples, 0xeecc70, -0.71, 0.17, 0, 0.083, 0.083, 0.083);
    return { doll: woodenGary(ctx, 0.52, 0.13, 0.25, 'office'), tool: samples };
  },
  finalePanel(ctx) {
    desk(ctx, 0.38, true);
    const podium = at(ctx.root, 'supervisor chair', 0.42, 0.38, 0.27);
    ctx.slab(podium, 0xad553f, 0, 0.19, -0.13, 0.37, 0.43, 0.095);
    const doll = woodenGary(ctx, 0.42, 0.31, 0.448, 'office');
    ctx.oval(doll, 0xffda55, 0.073, 0.235, 0.081, 0.029, 0.031, 0.017, false);
    const gavel = at(ctx.root, 'supervisor gavel', 0.71, 0.47, 0.64);
    ctx.slab(gavel, 0x744338, 0, 0.102, 0, 0.04, 0.23, 0.043).rotation.z = -0.37;
    ctx.slab(gavel, 0xca8c4a, 0.046, 0.21, 0, 0.169, 0.086, 0.085);
    return { doll, tool: gavel, assistant: assistant(ctx, 0.97, -0.035) };
  },
  safetyDemo(ctx) {
    const trap = at(ctx.root, 'training hazard', 0.77, 0.025, 0.28);
    cylinder(ctx, trap, 0x583c55, 0, 0.023, 0, 0.238, 0.084);
    const jaws = at(trap, 'foam teeth', 0, 0.077, 0);
    for (const x of [-0.14, 0, 0.14]) {
      const tooth = part(ctx.getCone(), 0xffb94e, { outline: false, castShadow: false });
      tooth.scale.set(0.055, 0.14, 0.054);
      tooth.position.set(x, 0.05, 0.087);
      jaws.add(tooth);
    }
    const helper: MarmotAssistant = assistant(ctx, 0.99, -0.075);
    helper.helmet = helmet(ctx, helper.head);
    helper.helmet.scale.setScalar(0.82);
    helper.helmet.visible = false;
    return { doll: woodenGary(ctx, 0.52, 0.2, 0.39), tool: jaws, assistant: helper };
  },
  burrowRelay(ctx) {
    for (const x of [-0.65, 0, 0.65]) {
      ctx.oval(ctx.root, 0x9e7050, x, 0.035, 0.03, 0.28, 0.11, 0.218);
      ctx.oval(ctx.root, 0x4b3540, x, 0.086, 0.03, 0.211, 0.07, 0.153, false);
    }
    const moustache = at(ctx.head, 'fake moustache', 0, -0.064, 0.249);
    for (const side of [-1, 1]) {
      ctx.oval(moustache, 0x32243e, side * 0.067, 0, 0, 0.084, 0.042, 0.023).rotation.z = side * 0.32;
    }
    moustache.visible = false;
    return { tool: moustache };
  },
  fieldCamera(ctx) {
    const camera = at(ctx.root, 'tripod camera', 0.54, 0.57, 0.33);
    for (const side of [-1, 1]) {
      ctx.slab(ctx.root, 0x775246, 0.54 + side * 0.15, 0.24, 0.32, 0.044, 0.53, 0.055).rotation.z = side * 0.48;
    }
    ctx.slab(ctx.root, 0x775246, 0.54, 0.25, 0.22, 0.043, 0.51, 0.051).rotation.x = -0.29;
    ctx.slab(camera, 0x466285, 0, 0, 0, 0.37, 0.26, 0.254);
    cylinder(ctx, camera, 0x362b4a, 0, 0.01, 0.177, 0.135, 0.19).rotation.x = Math.PI / 2;
    ctx.oval(camera, 0x71d4de, 0, 0.008, 0.267, 0.091, 0.083, 0.035);
    ctx.slab(camera, 0xffda86, 0.093, 0.143, 0.028, 0.16, 0.07, 0.135);
    const photo = at(ctx.root, 'nose photograph', 0.57, 0.43, 0.54);
    ctx.slab(photo, 0xfff4d5, 0, 0, 0, 0.36, 0.36, 0.037);
    ctx.slab(photo, 0x6f90ab, 0, 0.044, 0.024, 0.3, 0.24, 0.018, false);
    ctx.oval(photo, MARMOT_CREAM, 0, 0.023, 0.045, 0.142, 0.094, 0.018, false);
    ctx.oval(photo, MARMOT_INK, 0, 0.067, 0.058, 0.092, 0.055, 0.019, false);
    photo.visible = false;
    return { tool: camera, detail: photo, assistant: assistant(ctx, 1.04, 0.05) };
  },
  impactLab(ctx) {
    const gauge = at(ctx.root, 'impact gauge', 0.6, 0.55, 0.25);
    ctx.slab(ctx.root, 0x655079, 0.6, 0.22, 0.25, 0.127, 0.44, 0.139);
    ctx.oval(gauge, 0x675476, 0, 0, 0, 0.292, 0.279, 0.089);
    ctx.oval(gauge, 0xffe8b2, 0, 0, 0.055, 0.248, 0.233, 0.059);
    const markings = at(gauge, 'gauge markings', 0, 0, 0.122);
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.56;
      ctx.slab(markings, i < 0 ? 0x50b66f : i > 0 ? 0xd96059 : 0xe1a747, Math.sin(a) * 0.176, Math.cos(a) * 0.173, 0, 0.042, 0.054, 0.023, false).rotation.z = -a;
    }
    const needle = at(ctx.root, 'gauge needle', 0.6, 0.55, 0.402);
    ctx.slab(needle, 0x50263f, 0, 0.079, 0, 0.03, 0.218, 0.038);
    ctx.oval(needle, 0xe5824a, 0, 0, 0, 0.044, 0.042, 0.028);
    return { tool: gauge, detail: needle, extra: markings };
  },
  emergencyCrew(ctx) {
    const trampoline = at(ctx.root, 'decorative rescue trampoline', 0.59, 0.13, 0.31);
    ctx.oval(trampoline, 0xf28570, 0, 0, 0, 0.39, 0.062, 0.25);
    ctx.oval(trampoline, 0xf6d29d, 0, 0.046, 0, 0.3, 0.026, 0.174, false);
    for (const side of [-1, 1]) {
      ctx.slab(trampoline, 0x8f4f73, side * 0.25, -0.056, 0.047, 0.044, 0.145, 0.054);
      ctx.slab(trampoline, 0xf28570, side * 0.074, 0.074, 0, 0.031, 0.021, 0.127, false).rotation.y = side * 0.65;
    }
    return { tool: trampoline, assistant: assistant(ctx, 0.94, 0.045) };
  },
  stampOffice(ctx) {
    desk(ctx, 0.38, false);
    const forms = at(ctx.root, 'forms in triplicate', 0.3, 0.438, 0.52);
    forms.rotation.x = -1.1;
    sheet(ctx, forms);
    const stamp = at(ctx.root, 'rubber stamp', 0.59, 0.46, 0.57);
    cylinder(ctx, stamp, 0x775083, 0, 0.03, 0, 0.135, 0.07);
    cylinder(ctx, stamp, 0x9f6084, 0, 0.127, 0, 0.054, 0.159);
    ctx.oval(stamp, 0xc37b9f, 0, 0.213, 0, 0.096, 0.064, 0.073);
    const clerk = assistant(ctx, 0.83, 0.094);
    return { tool: stamp, detail: forms, assistant: clerk, extra: at(clerk.head, 'forehead seal', 0, 0.079, 0.178) };
  },
};

export interface MarmotBatches {
  material: THREE.MeshToonMaterial;
  geometries: Map<string, THREE.BufferGeometry>;
}

function batchMarmot(rig: MarmotRig, batches: MarmotBatches, variant: string) {
  const groups: THREE.Group[] = [];
  rig.root.traverse((node) => {
    if (node instanceof THREE.Group) groups.push(node);
  });
  groups.forEach((node, index) => {
    const key = `${variant}:${index}`;
    // Group pivots and the separately animated expression meshes keep their original transforms.
    const rigid = node.children.filter((child): child is THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial> =>
      child instanceof THREE.Mesh && child.material instanceof THREE.MeshToonMaterial &&
      child !== rig.mouth && !rig.pupils.includes(child),
    );
    if (rigid.length < 2) return;
    let merged = batches.geometries.get(key);
    if (!merged) {
      const geos = rigid.map((mesh) => {
        mesh.updateMatrix();
        const geo = mesh.geometry.clone().applyMatrix4(mesh.matrix);
        const count = geo.attributes.position.count;
        const colors = new Float32Array(count * 3);
        const { r, g, b } = mesh.material.color;
        for (let i = 0; i < colors.length; i += 3) {
          colors[i] = r;
          colors[i + 1] = g;
          colors[i + 2] = b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        return geo;
      });
      merged = mergeGeometries(geos) ?? undefined;
      for (const geo of geos) geo.dispose();
      if (!merged) return;
      batches.geometries.set(key, merged);
    }
    node.remove(...rigid);
    const batch = new THREE.Mesh(merged, batches.material);
    batch.receiveShadow = true;
    node.add(batch);
  });
}

/** Share primitive buffers between the cameos in one world. Title rigs keep their own buffers. */
export function makeMarmotShapes() {
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  let box: THREE.BoxGeometry | undefined;
  let cyl: THREE.CylinderGeometry | undefined;
  let cone: THREE.ConeGeometry | undefined;
  return {
    sphere,
    getBox: () => (box ??= new THREE.BoxGeometry(1, 1, 1)),
    getCyl: () => (cyl ??= new THREE.CylinderGeometry(1, 1, 1, 10)),
    getCone: () => (cone ??= new THREE.ConeGeometry(1, 1, 6)),
    dispose: () => {
      sphere.dispose();
      box?.dispose();
      cyl?.dispose();
      cone?.dispose();
    },
  };
}

/** Chubby storybook spectator built facing +z. */
export function makeMarmot(
  opts: { beanie?: boolean; gag?: MarmotGag; batches?: MarmotBatches; stage?: boolean } = {},
  shapes = makeMarmotShapes(),
): MarmotRig {
  const root = new THREE.Group();
  const performer = opts.gag || opts.stage ? at(root, 'researcher', 0, 0) : root;
  const { sphere, getBox, getCyl, getCone } = shapes;
  const { gag, batches } = opts;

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
    const mesh = part(sphere, color, { outline: edge && !batches ? 0.012 : false, castShadow: edge && !gag && !batches });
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
    const mesh = part(getBox(), color, { outline: edge && !batches ? 0.012 : false, castShadow: edge && !gag && !batches });
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  };

  oval(performer, MARMOT_FUR, 0, 0.32, -0.03, 0.19, 0.31, 0.18);
  oval(performer, MARMOT_CREAM, 0, 0.32, 0.06, 0.16, 0.25, 0.13, false);
  oval(performer, 0x965032, 0, 0.16, -0.28, 0.11, 0.12, 0.29).rotation.x = 0.27;

  const head = new THREE.Group();
  head.position.set(0, 0.61, 0.045);
  performer.add(head);
  oval(head, MARMOT_FUR, 0, 0, 0, 0.216, 0.19, 0.18);
  oval(head, MARMOT_CREAM, 0, -0.055, 0.12, 0.16, 0.1, 0.11, false);
  oval(head, MARMOT_INK, 0, -0.01, 0.23, 0.047, 0.031, 0.025, false);
  const mouth = oval(head, MARMOT_INK, 0, -0.086, 0.212, 0.041, 0.04, 0.012, false);
  const pupils: THREE.Mesh[] = [];

  const arms = [-1, 1].map((side) => {
    oval(performer, 0x834128, 0.105 * side, 0.048, 0.074, 0.087, 0.05, 0.14);
    oval(head, MARMOT_FUR, 0.163 * side, 0.114, -0.04, 0.071, 0.074, 0.05);
    oval(head, 0x884029, 0.163 * side, 0.114, -0.006, 0.04, 0.045, 0.024, false);
    oval(head, 0xffffff, 0.081 * side, 0.046, 0.152, 0.065, 0.076, 0.044);
    pupils.push(oval(head, MARMOT_INK, 0.081 * side, 0.065, 0.191, 0.026, 0.036, 0.015, false));
    const arm = new THREE.Group();
    arm.position.set(side * 0.144, 0.406, 0.09);
    performer.add(arm);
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

  const ctx: MarmotGagParts = { root, performer, head, arms, oval, slab, getCyl, getCone };
  const set = gag ? MARMOT_GAG_BUILDERS[gag](ctx) : {};
  const comicSymbols = gag ? symbols(ctx) : undefined;
  if (gag === 'stampOffice' && set.extra) {
    set.extra.scale.setScalar(0.47);
    for (const kind of ['check', 'cross', 'star'] as const) {
      const seal = at(set.extra, kind, 0, 0, 0);
      badge(ctx, seal, kind);
      seal.visible = false;
    }
  }
  const safetyHelmet = gag === 'safetyDemo' ? helmet(ctx, head) : undefined;
  if (safetyHelmet) safetyHelmet.visible = false;
  const rig = { root, performer, head, arms, mouth, pupils, set, symbols: comicSymbols, helmet: safetyHelmet };
  if (batches) batchMarmot(rig, batches, `${gag ?? 'cheer'}:${Boolean(opts.beanie)}`);
  return rig;
}

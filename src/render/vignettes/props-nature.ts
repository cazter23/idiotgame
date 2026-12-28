import * as THREE from 'three';
import type { Sim } from '../../sim/sim';
import type { BiomeMap } from '../biomes';
import { toX, toY } from '../coords';
import { slopeSinkY } from '../grounding';
import { part, toon } from '../materials';
import { makeCampPack, makeRock, makeSnowyRock, type DecorStyle } from '../models';
import type { BaseCampStyle } from '../themes';
import { styleAt, type IncidentBoardState, type PropBuildCtx } from './prop-ctx';

export function addCairn(decor: THREE.Object3D, wx: number, wy: number, wz: number, tone: number, style: DecorStyle, scale = 1) {
  const g = new THREE.Group();
  const sizes: [number, number, number][] = [
    [0.34, 0.16, 0.3],
    [0.24, 0.13, 0.22],
    [0.15, 0.1, 0.14],
  ];
  let y = 0;
  sizes.forEach(([rx, ry, rz], i) => {
    const stone = part(new THREE.DodecahedronGeometry(1, 0), tone, {
      outline: style.outline ?? 0.015,
      ink: style.ink,
      castShadow: style.castShadow,
    });
    stone.scale.set(rx, ry, rz);
    stone.position.set(i % 2 ? 0.03 : -0.02, y + ry * 0.78, 0);
    stone.rotation.y = i * 1.1;
    y += ry * 1.45;
    g.add(stone);
  });
  g.position.set(wx, wy - 0.03, wz);
  g.scale.setScalar(scale);
  decor.add(g);
}

export function addPicnicClue(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };

  // Overturned woven picnic basket.
  const basket = part(new THREE.BoxGeometry(0.68, 0.42, 0.48), 0xc78f4a, opts);
  basket.position.set(0, 0.24, 0);
  basket.rotation.set(0.32, 0.35, -0.78);
  const lid = part(new THREE.BoxGeometry(0.72, 0.08, 0.52), 0xa87033, opts);
  lid.position.set(-0.28, 0.36, 0.08);
  lid.rotation.set(0.18, 0.2, 0.45);
  g.add(basket, lid);

  // Spilled golden honey jar + glossy amber puddle.
  const jar = part(new THREE.CylinderGeometry(0.13, 0.15, 0.28, 8), 0xe8b038, opts);
  jar.position.set(0.62, 0.14, 0.14);
  jar.rotation.z = Math.PI / 2 - 0.12;
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.36, 12), toon(0xf2a826, { emissive: 0x3b1f00 }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.84, 0.02, 0.2);
  g.add(jar, puddle);

  // Tipped hiker pack beside the basket.
  const pack = makeCampPack();
  pack.position.set(-0.78, 0.22, -0.18);
  pack.rotation.set(0.15, 0.7, 1.32);
  g.add(pack);

  g.position.set(wx, wy - 0.02, wz);
  decor.add(g);
}

export function addSupplyCrate(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const body = part(new THREE.BoxGeometry(0.76, 0.58, 0.62), 0x8e6742, opts);
  body.position.y = 0.28;
  body.rotation.set(0.08, 0.28, -0.14);
  const slat = part(new THREE.BoxGeometry(0.72, 0.09, 0.18), 0x745130, opts);
  slat.position.set(0.42, 0.08, 0.34);
  slat.rotation.set(0, -0.5, 0.2);
  g.add(body, slat);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

const SNAPPED_STUMP_GEO = new THREE.CylinderGeometry(0.18, 0.34, 0.62, 8);
const SNAPPED_ROOT_GEO = new THREE.CylinderGeometry(0.06, 0.11, 0.48, 6);
const SNAPPED_TRUNK_GEO = new THREE.CylinderGeometry(0.11, 0.21, 1.62, 8);
const SNAPPED_BRANCH_GEO = new THREE.CylinderGeometry(0.04, 0.065, 0.46, 5);
const SNAPPED_SPLINTER_GEO = new THREE.ConeGeometry(0.085, 0.38, 5);
const SNAPPED_MOSS_GEO = new THREE.DodecahedronGeometry(0.18, 0);

export function addSnappedTrunk(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, tone = 0x6f533c) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };
  // Rooted flared stump with buttress roots and jagged pale heartwood splinters at the break.
  const stump = part(SNAPPED_STUMP_GEO, tone, opts);
  stump.position.set(-0.92, 0.24, -0.04);
  stump.rotation.z = 0.08;
  g.add(stump);
  for (const [rx, rz, rot] of [
    [-1.16, 0.14, 0.72],
    [-0.72, -0.16, -0.68],
  ] as const) {
    const root = part(SNAPPED_ROOT_GEO, tone, noShadow);
    root.position.set(rx, 0.08, rz);
    root.rotation.z = rot;
    g.add(root);
  }
  const trunk = part(SNAPPED_TRUNK_GEO, tone, opts);
  trunk.position.set(-0.14, 0.34, 0.03);
  trunk.rotation.z = 1.28;
  g.add(trunk);
  // Broken side branch spur on the fallen timber so its tree silhouette reads immediately.
  const branch = part(SNAPPED_BRANCH_GEO, tone, noShadow);
  branch.position.set(0.18, 0.56, -0.12);
  branch.rotation.set(-0.28, 0.2, 0.42);
  g.add(branch);
  for (const [sx, sy, sz, rot, sc] of [
    [-0.84, 0.58, 0.02, -0.26, 0.95],
    [-0.98, 0.54, -0.06, 0.32, 0.75],
    [0.58, 0.44, 0.04, -1.22, 1.05],
    [0.52, 0.34, -0.04, -1.48, 0.78],
  ] as const) {
    const sp = part(SNAPPED_SPLINTER_GEO, sc > 0.9 ? 0xe6cca4 : 0xcfb082, noShadow);
    sp.position.set(sx, sy, sz);
    sp.rotation.z = rot;
    sp.scale.setScalar(sc);
    g.add(sp);
  }
  // Cushion of woodland moss & pebbles hugging the stump base.
  for (const [mx, my, mz, sx, sy] of [
    [-0.68, 0.1, 0.2, 1.25, 0.52],
    [-1.18, 0.08, 0.12, 0.95, 0.42],
  ] as const) {
    const moss = part(SNAPPED_MOSS_GEO, 0x5c9142, { outline: 0.01, castShadow: false });
    moss.scale.set(sx, sy, 0.9);
    moss.position.set(mx, my, mz);
    g.add(moss);
  }
  g.position.set(wx, wy - 0.05, wz);
  decor.add(g);
}

export function addClawedPost(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  slope: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const trunk = ctx.part(new THREE.CylinderGeometry(0.17, 0.24, 2.25, 8), 0x6f533c, opts);
  trunk.position.y = 1.12;
  trunk.rotation.z = 0.08;
  g.add(trunk);
  const topSplinter = ctx.part(new THREE.ConeGeometry(0.16, 0.55, 5), 0xc8a878, opts);
  topSplinter.position.set(0.08, 2.4, 0);
  topSplinter.rotation.z = -0.25;
  g.add(topSplinter);
  // Gouged claw marks across the trunk.
  for (let i = 0; i < 3; i++) {
    const gouge = ctx.part(new THREE.BoxGeometry(0.055, 0.55, 0.035), 0x2e170d, {
      ...opts,
      castShadow: false,
    });
    gouge.position.set(-0.17 + i * 0.07, 1.28 + i * 0.08, 0.2);
    gouge.rotation.z = 0.34;
    g.add(gouge);
  }
  // Shredded red beanie scrap draped limply off the bark splinter.
  const cuff = ctx.part(new THREE.BoxGeometry(0.18, 0.16, 0.06), 0xfff2d4, { ...opts, castShadow: false });
  cuff.position.set(0.1, 1.56, 0.21);
  cuff.rotation.z = -0.35;
  const scrapTop = ctx.part(new THREE.BoxGeometry(0.19, 0.14, 0.05), 0xe0473c, { ...opts, castShadow: false });
  scrapTop.position.set(0.16, 1.44, 0.21);
  scrapTop.rotation.z = -1.05;
  const scrapTail = ctx.part(new THREE.ConeGeometry(0.1, 0.24, 5), 0xc7362c, { ...opts, castShadow: false });
  scrapTail.position.set(0.22, 1.24, 0.21);
  scrapTail.rotation.z = 2.95;
  const pom = ctx.part(new THREE.SphereGeometry(0.065, 6, 5), 0xfff2d4, { ...opts, castShadow: false });
  pom.position.set(0.23, 1.12, 0.22);
  g.add(cuff, scrapTop, scrapTail, pom);
  // Sticky honey pawprints following the hill's exact slope so none ever float downhill.
  const honeyMatOpts = { outline: 0.01, castShadow: false, emissive: 0x4a2a05 };
  const tanSlope = THREE.MathUtils.clamp(-Math.tan(slope), -0.9, 0.9);
  for (let i = 0; i < 5; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dx = -0.42 - i * 0.42;
    const pad = ctx.part(new THREE.SphereGeometry(0.14, 7, 5), 0xe3a62d, honeyMatOpts);
    pad.scale.set(1.25, 0.22, 0.9);
    pad.position.set(dx, 0.04 + dx * tanSlope, 0.18 + side * 0.12);
    pad.rotation.set(0, side * 0.4, Math.atan(tanSlope));
    g.add(pad);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addSingedGear(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  tone = 0x7c6f5e,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  // Soft translucent scorch ring grounding the lightning mishap vignette.
  const scorch = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.95, 16),
    new THREE.MeshBasicMaterial({
      color: 0x1c1824,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  ctx.disposables.push(() => {
    scorch.geometry.dispose();
    (scorch.material as THREE.Material).dispose();
  });
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.set(-0.18, 0.03, 0.05);
  g.add(scorch);

  const stump = ctx.part(new THREE.CylinderGeometry(0.28, 0.38, 0.5, 8), tone, opts);
  stump.position.y = 0.22;
  const stumpRing = ctx.part(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8), 0x3b332d, noShadow);
  stumpRing.position.y = 0.47;
  g.add(stump, stumpRing);

  // Recognizable hiking boot perched on the stump with dark lug sole, bright tan cuff & cross-laces.
  const boot = new THREE.Group();
  const sole = ctx.part(new THREE.BoxGeometry(0.42, 0.075, 0.22), 0x2a2528, noShadow);
  sole.position.set(0.08, 0.03, 0.03);
  const shaft = ctx.part(new THREE.CylinderGeometry(0.125, 0.16, 0.42, 7), 0x99603a, opts);
  shaft.position.y = 0.24;
  const cuff = ctx.part(new THREE.CylinderGeometry(0.155, 0.155, 0.085, 7), 0xefe0c2, noShadow);
  cuff.position.y = 0.43;
  const toe = ctx.part(new THREE.SphereGeometry(0.135, 8, 6), 0x6b4125, opts);
  toe.scale.set(1.3, 0.72, 0.85);
  toe.position.set(0.14, 0.11, 0.04);
  boot.add(sole, shaft, cuff, toe);
  for (let l = 0; l < 2; l++) {
    const lace = ctx.part(new THREE.BoxGeometry(0.05, 0.035, 0.16), 0xf6cf5c, { outline: false, castShadow: false });
    lace.position.set(0.1, 0.22 + l * 0.085, 0.04);
    boot.add(lace);
  }
  boot.position.set(0.02, 0.46, 0.06);
  boot.rotation.z = -0.18;
  g.add(boot);

  // Inside-out crimson-and-cream umbrella with bent metal ribs and curved J-handle!
  const umbrella = new THREE.Group();
  const pole = ctx.part(new THREE.CylinderGeometry(0.03, 0.034, 1.32, 6), 0xc2cbd6, opts);
  pole.rotation.z = 1.08;
  pole.position.set(-0.56, 0.4, 0.05);
  const handle = ctx.part(new THREE.TorusGeometry(0.095, 0.024, 5, 10, Math.PI * 1.15), 0x6b4324, noShadow);
  handle.position.set(-1.16, 0.12, 0.05);
  handle.rotation.z = 2.4;
  const canopyGeo = new THREE.SphereGeometry(0.48, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const canopy = ctx.part(canopyGeo, 0xc73c46, noShadow);
  canopy.scale.set(1.08, 0.52, 0.94);
  canopy.position.set(-0.56, 0.34, 0.1);
  canopy.rotation.set(0.16, 0.35, Math.PI + 0.12);
  const trim = ctx.part(new THREE.CylinderGeometry(0.46, 0.46, 0.065, 10, 1, true), 0xf7e8cb, noShadow);
  trim.position.set(-0.56, 0.36, 0.1);
  trim.rotation.set(0.16, 0.35, 0.12);
  umbrella.add(pole, handle, canopy, trim);
  // Bent umbrella wire ribs splaying outward from the inside-out cone
  for (let r = 0; r < 3; r++) {
    const rib = ctx.part(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), 0x525a66, {
      outline: false,
      castShadow: false,
    });
    rib.position.set(-0.44 + r * 0.14, 0.56 - r * 0.04, 0.14);
    rib.rotation.z = -0.35 + r * 0.45;
    umbrella.add(rib);
  }
  g.add(umbrella);

  // Rising smoke curls from the singed boot.
  for (let i = 0; i < 3; i++) {
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.085 + i * 0.024, 6, 5),
      toon(0xc8c4d0, { transparent: true, opacity: 0.36 - i * 0.07 }),
    );
    ctx.disposables.push(() => smoke.geometry.dispose());
    smoke.position.set(0.04 + i * 0.09, 1.0 + i * 0.27, 0.06);
    g.add(smoke);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addFlattenedCamp(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, ctx: PropBuildCtx) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  // Grounded camp footprint & kicked-up impact dirt mound framing the boulder smash.
  const mat = ctx.part(new THREE.CylinderGeometry(0.98, 1.08, 0.06, 10), 0x876a4a, noShadow);
  mat.scale.set(1.22, 1, 0.85);
  mat.position.set(0.18, 0.02, 0.1);
  g.add(mat);

  // Bright burnt-orange canvas dome tent visibly pancaked sideways beneath the boulder.
  const tentBody = ctx.part(new THREE.ConeGeometry(0.92, 1.2, 5), 0xe8702e, opts);
  tentBody.scale.set(1.38, 0.38, 0.98);
  tentBody.position.set(0.36, 0.22, 0.08);
  tentBody.rotation.set(0.16, 0.35, -0.56);
  const creamPanel = ctx.part(new THREE.BoxGeometry(0.84, 0.09, 0.62), 0xfff1d4, opts);
  creamPanel.position.set(0.76, 0.26, 0.2);
  creamPanel.rotation.set(0.24, 0.35, -0.24);
  const doorZip = ctx.part(new THREE.BoxGeometry(0.56, 0.05, 0.08), 0x3b2820, { outline: false, castShadow: false });
  doorZip.position.set(0.78, 0.32, 0.22);
  doorZip.rotation.set(0.24, 0.35, -0.24);
  g.add(tentBody, creamPanel, doorZip);

  // Bent/snapped tent poles jutting outward with wooden tent stakes.
  for (const [x, rz] of [
    [-0.84, 0.76],
    [0.98, -0.88],
  ] as const) {
    const pole = ctx.part(new THREE.CylinderGeometry(0.032, 0.038, 1.02, 6), 0x7c5535, noShadow);
    pole.position.set(x, 0.34, 0.26);
    pole.rotation.z = rz;
    g.add(pole);
  }

  // Craggy offending boulder squashing the left flank of the tent + kicked-up turf clods.
  const boulder = ctx.part(new THREE.DodecahedronGeometry(0.62, 0), 0x676b76, opts);
  boulder.scale.set(1.24, 0.9, 1.06);
  boulder.position.set(-0.24, 0.6, 0.02);
  boulder.rotation.set(0.22, 0.48, -0.16);
  const clod = ctx.part(new THREE.DodecahedronGeometry(0.22, 0), 0x7e6446, noShadow);
  clod.scale.set(1.3, 0.6, 1.0);
  clod.position.set(-0.78, 0.12, 0.28);
  g.add(boulder, clod);

  // Dented yellow hard hat & spilled enamel campfire mug knocked forward in clear view.
  const hat = new THREE.Group();
  const dome = ctx.part(new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xf6c93b, opts);
  dome.scale.set(1.08, 0.78, 1.08);
  const ridge = ctx.part(new THREE.BoxGeometry(0.08, 0.14, 0.36), 0xe6b52c, noShadow);
  ridge.position.y = 0.14;
  const brim = ctx.part(new THREE.CylinderGeometry(0.32, 0.34, 0.055, 10), 0xe6b52c, opts);
  brim.position.y = -0.03;
  hat.add(dome, ridge, brim);
  hat.position.set(1.06, 0.24, 0.42);
  hat.rotation.set(0.26, 0.55, 0.22);
  hat.scale.setScalar(1.22);
  g.add(hat);

  const mug = ctx.part(new THREE.CylinderGeometry(0.085, 0.08, 0.15, 8), 0xd84339, noShadow);
  mug.position.set(0.46, 0.11, 0.54);
  mug.rotation.set(0.3, 0.4, 1.38);
  g.add(mug);

  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addBentSign(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, ctx: PropBuildCtx) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const metal = 0x89919a;
  const base = ctx.part(new THREE.CylinderGeometry(0.075, 0.09, 1.25, 7), metal, opts);
  base.position.set(0, 0.62, 0);
  base.rotation.z = -0.06;
  const bend = ctx.part(new THREE.CylinderGeometry(0.07, 0.075, 0.92, 7), metal, opts);
  bend.position.set(0.3, 1.48, 0);
  bend.rotation.z = -0.9;
  const tip = ctx.part(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 7), metal, opts);
  tip.position.set(0.62, 1.16, 0);
  tip.rotation.z = 0.55;
  g.add(base, bend, tip);
  // Trail sign plate hanging from the kinked metal.
  const plate = ctx.part(new THREE.BoxGeometry(0.76, 0.34, 0.06), 0xd7dde3, opts);
  plate.position.set(0.4, 1.34, 0.05);
  plate.rotation.z = -0.62;
  g.add(plate);
  // Horn scuffs across the plate.
  for (let i = 0; i < 3; i++) {
    const scuff = ctx.part(new THREE.BoxGeometry(0.28, 0.022, 0.02), 0xf3f6f9, {
      ...opts,
      castShadow: false,
    });
    scuff.position.set(0.34 + i * 0.07, 1.34 + (i - 1) * 0.07, 0.09);
    scuff.rotation.z = -0.62 + (i - 1) * 0.28;
    g.add(scuff);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addOldShrine(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  tone = 0x8b867e,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const base = ctx.part(new THREE.DodecahedronGeometry(0.42, 0), tone, opts);
  base.scale.set(1.1, 0.55, 0.95);
  base.position.y = 0.2;
  const pillar = ctx.part(new THREE.BoxGeometry(0.46, 1.35, 0.42), tone, opts);
  pillar.position.set(0.08, 0.94, 0);
  pillar.rotation.z = -0.09;
  pillar.rotation.y = 0.18;
  const cap = ctx.part(new THREE.BoxGeometry(0.72, 0.18, 0.58), 0x77726b, opts);
  cap.position.set(0.03, 1.66, 0);
  cap.rotation.set(0.08, 0.18, 0.14);
  g.add(base, pillar, cap);
  // Mossy overgrowth draped over the old stone.
  for (const [x, y, z, sx] of [
    [-0.16, 0.5, 0.24, 0.34],
    [0.2, 1.2, 0.22, 0.28],
    [0.15, 1.74, -0.1, 0.3],
  ] as const) {
    const moss = ctx.part(new THREE.SphereGeometry(0.16, 7, 5), 0x557c3a, {
      ...opts,
      castShadow: false,
    });
    moss.scale.set(sx * 2.4, 0.35, 1.4);
    moss.position.set(x, y, z);
    g.add(moss);
  }
  // Hanging crooked wooden plaque: "BIG WHOOSH '98".
  const arm = ctx.part(new THREE.BoxGeometry(0.7, 0.08, 0.08), 0x6f533c, opts);
  arm.position.set(0.33, 1.48, 0.16);
  arm.rotation.z = -0.12;
  g.add(arm);
  const plaqueMat = ctx.textMaterial("BIG WHOOSH '98", 384, 128, {
    bg: '#cba878',
    fg: '#3c2614',
    border: '#6b4627',
    font: 'bold 54px Trebuchet MS, Arial, sans-serif',
  });
  const plaque = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(0.78, 0.28)), plaqueMat);
  plaque.position.set(0.42, 1.31, 0.21);
  plaque.rotation.z = -0.1;
  g.add(plaque);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addClosedBarrier(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Tilted A-frame sawhorse legs, one snapped and splayed.
  for (const [x, rz, y] of [
    [-0.78, 0.38, 0.38],
    [0.82, -0.32, 0.38],
    [-0.42, -0.5, 0.24],
    [0.52, 0.64, 0.27],
  ] as const) {
    const leg = ctx.part(new THREE.BoxGeometry(0.12, 0.95, 0.12), 0x8a6238, opts);
    leg.position.set(x, y, 0);
    leg.rotation.z = rz;
    g.add(leg);
  }
  const beam = ctx.part(new THREE.BoxGeometry(1.78, 0.14, 0.12), 0x7a5539, opts);
  beam.position.set(0, 0.84, 0);
  beam.rotation.z = 0.02;
  g.add(beam);
  const board = ctx.part(new THREE.BoxGeometry(1.95, 0.52, 0.09), 0x9c6b3c, opts);
  board.position.set(0.08, 0.7, 0.08);
  board.rotation.z = -0.2;
  g.add(board);
  const faceMat = ctx.textMaterial('TRAIL CLOSED', 512, 128, {
    bg: '#f0dfb7',
    fg: '#8a2b22',
    border: '#8a2b22',
    font: 'bold 68px Trebuchet MS, Arial, sans-serif',
  });
  const face = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(1.82, 0.4)), faceMat);
  face.position.set(0.08, 0.71, 0.135);
  face.rotation.z = -0.2;
  g.add(face);
  // Snow/ice shards caught in the broken barrier.
  const shard = ctx.part(new THREE.ConeGeometry(0.18, 0.42, 5), 0xdceaf5, { ...opts, castShadow: false });
  shard.position.set(-0.74, 0.66, 0.12);
  shard.rotation.z = 0.45;
  g.add(shard);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addBrokenSled(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Half-buried snapped vintage wooden sled tilted into a snowbank.
  const deckA = ctx.part(new THREE.BoxGeometry(0.95, 0.08, 0.56), 0xb86a35, opts);
  deckA.position.set(-0.22, 0.34, 0);
  deckA.rotation.set(0.18, 0.25, -0.46);
  const deckB = ctx.part(new THREE.BoxGeometry(0.62, 0.08, 0.54), 0xa45c2c, opts);
  deckB.position.set(0.48, 0.18, 0.12);
  deckB.rotation.set(-0.12, -0.32, 0.28);
  // Red painted ski resort racing stripe across the broken deck.
  const stripe = ctx.part(new THREE.BoxGeometry(0.86, 0.09, 0.12), 0xd94436, { ...opts, castShadow: false });
  stripe.position.set(-0.22, 0.35, 0);
  stripe.rotation.set(0.18, 0.25, -0.46);
  // Bent steel runner sticking up out of the snow.
  const runner = ctx.part(new THREE.BoxGeometry(1.1, 0.06, 0.05), 0xcbd5e2, opts);
  runner.position.set(-0.15, 0.22, 0.26);
  runner.rotation.set(0.1, 0.2, -0.35);
  const snowBank = ctx.part(new THREE.SphereGeometry(0.52, 8, 5), 0xf0f7fd, { ...opts, castShadow: false });
  snowBank.scale.set(1.4, 0.42, 0.9);
  snowBank.position.set(0.08, 0.1, 0.05);
  g.add(deckA, deckB, stripe, runner, snowBank);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addSlalomGate(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  tone = 0xe8483c,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Retro ski-resort slalom gate: twin angled poles with a numbered cloth flag between them.
  const poleL = ctx.part(new THREE.CylinderGeometry(0.045, 0.05, 1.95, 7), tone, opts);
  poleL.position.set(-0.48, 0.94, 0);
  poleL.rotation.z = 0.09;
  const poleR = ctx.part(new THREE.CylinderGeometry(0.045, 0.05, 1.92, 7), tone, opts);
  poleR.position.set(0.46, 0.92, 0);
  poleR.rotation.z = -0.14;
  const pennant = ctx.part(new THREE.BoxGeometry(0.92, 0.56, 0.04), tone, opts);
  pennant.position.set(0.02, 1.38, 0.01);
  pennant.rotation.z = -0.04;
  const stripe = ctx.part(new THREE.BoxGeometry(0.86, 0.14, 0.05), 0xfff4d6, { ...opts, castShadow: false });
  stripe.position.set(0.02, 1.38, 0.02);
  stripe.rotation.z = -0.04;
  g.add(poleL, poleR, pennant, stripe);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addHikerSnowman(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // 3-tier slightly lopsided snowman wearing hiker boots and a yellow hard hat!
  const base = ctx.part(new THREE.SphereGeometry(0.44, 10, 8), 0xf3f9ff, opts);
  base.scale.set(1.06, 0.9, 1.0);
  base.position.set(0, 0.42, 0);
  const mid = ctx.part(new THREE.SphereGeometry(0.32, 10, 8), 0xf6fbff, opts);
  mid.position.set(0.03, 0.96, 0);
  const head = ctx.part(new THREE.SphereGeometry(0.22, 10, 8), 0xf9fcff, opts);
  head.position.set(0.05, 1.4, 0);
  // Hiker boots poking out the bottom.
  for (const sx of [-0.22, 0.24]) {
    const boot = ctx.part(new THREE.BoxGeometry(0.2, 0.14, 0.3), 0x5c3a25, opts);
    boot.position.set(sx, 0.09, 0.24);
    g.add(boot);
  }
  // Carrot nose + coal buttons + scarf.
  const nose = ctx.part(new THREE.ConeGeometry(0.045, 0.22, 6), 0xf07a22, { ...opts, castShadow: false });
  nose.position.set(0.05, 1.39, 0.24);
  nose.rotation.x = Math.PI / 2;
  const scarf = ctx.part(new THREE.CylinderGeometry(0.24, 0.25, 0.09, 10), 0x3dc4b2, opts);
  scarf.position.set(0.04, 1.2, 0);
  // Dented yellow hard hat perched jauntily on top.
  const dome = ctx.part(new THREE.SphereGeometry(0.22, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xf4c63b, opts);
  dome.position.set(0.05, 1.56, 0);
  dome.rotation.z = -0.14;
  const brim = ctx.part(new THREE.CylinderGeometry(0.27, 0.29, 0.04, 10), 0xe6b62e, opts);
  brim.position.set(0.05, 1.56, 0);
  brim.rotation.z = -0.14;
  // Twig arms.
  for (const side of [-1, 1]) {
    const arm = ctx.part(new THREE.CylinderGeometry(0.025, 0.03, 0.55, 5), 0x6b4b32, { ...opts, castShadow: false });
    arm.position.set(0.03 + side * 0.42, 1.04, 0);
    arm.rotation.z = side * -1.15;
    g.add(arm);
  }
  g.add(base, mid, head, nose, scarf, dome, brim);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addIncidentBoard(
  decor: THREE.Object3D,
  group: THREE.Group,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  camp: BaseCampStyle = 'meadow',
): IncidentBoardState {
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const body = new THREE.Group();
  body.name = 'incidentBoard';
  // Keep the hinge at the same height so the incident flip survives every casing.
  const block = (
    color: number,
    x: number,
    y: number,
    width: number,
    height: number,
    depth: number,
    rotation = 0,
    z = -0.14,
  ) => {
    const piece = ctx.part(new THREE.BoxGeometry(width, height, depth), color, opts);
    piece.position.set(x, y, z);
    piece.rotation.z = rotation;
    body.add(piece);
  };
  let panel = '#4a2812';
  let lettering = '#fff4d2';
  if (camp === 'ranger') {
    panel = '#153f33';
    block(0x69351f, 0, 0.91, 2.6, 1.9, 0.18);
    for (const side of [-1, 1]) {
      block(0x26513e, side * 0.7, 2.32, 1.57, 0.21, 0.57, -side * 0.28);
      block(0xf6cc81, side * 0.85, 1, 0.59, 0.66, 0.08, side * 0.14, 0);
      block(0xb74724, side * 0.85, 1.17, 0.12, 0.12, 0.08, 0, 0.05);
    }
  } else if (camp === 'lodge') {
    panel = '#112441';
    lettering = '#a9f7ff';
    block(0x284b69, 0, 0.65, 0.32, 1.5, 0.36);
    block(0xdc3731, 0, 0.23, 1.46, 0.38, 0.52);
    block(0x102a45, 0, 1.4, 2.64, 1.59, 0.32);
    block(0xf5fbff, 0, 2.2, 2.85, 0.16, 0.5);
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) block(0xff4d38, side * (0.67 + 0.21 * j), 1.06, 0.12, 0.63, 0.14, -0.28, 0.04);
  } else if (camp === 'cabana') {
    panel = '#086364';
    block(0x9a502b, 0, 0.57, 2.77, 1.18, 0.56, 0, -0.5);
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) block(0xe39850, side * (0.61 + 0.25 * j), 0.57, 0.19, 1.13, 0.12, 0, -0.19);
    block(0x13867e, 0, 1.41, 2.98, 0.16, 0.74, 0, -0.43);
    for (const side of [-1, 1]) block(0xc58136, side * 1.15, 1.21, 0.14, 2.49, 0.15);
    for (let i = -3; i <= 3; i++) block(i % 2 ? 0xfff3cd : 0xf65936, i * 0.4, 2.38, 0.41, 0.45, 1.1);
  } else if (camp === 'oasis') {
    panel = '#342568';
    lettering = '#ffe89b';
    block(0xdd9f53, 0, 0.91, 1.75, 1.96, 0.53, 0, -0.3);
    for (const y of [0.21, 1.54, 2.1]) block(0xffc144, 0, y, 2.19, 0.2, 0.74, 0, -0.37);
    block(0x0b9899, 0, 2.38, 0.54, 0.54, 0.18, Math.PI / 4);
  } else {
    for (const x of [-1.02, 1.02]) block(0x7a5539, x, 1.09, 0.15, 2.18, 0.15);
  }
  block(0x9c6b3c, 0, 1.82, 2.48, 0.54, 0.12, 0, 0);
  const headerMat = ctx.textMaterial('DAYS SINCE LAST INCIDENT', 768, 128, {
    bg: panel,
    fg: lettering,
    border: '#d6a04e',
    font: 'bold 46px Trebuchet MS, Arial, sans-serif',
  });
  const headerFace = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(2.36, 0.42)), headerMat);
  headerFace.position.set(0, 1.82, 0.066);
  body.add(headerFace);
  const frame = ctx.part(new THREE.BoxGeometry(0.78, 0.84, 0.12), 0x6f4729, opts);
  frame.position.set(0, 1.08, 0);
  body.add(frame);
  const recess = ctx.part(new THREE.BoxGeometry(0.62, 0.68, 0.04), 0x3f2c20, { ...opts, castShadow: false });
  recess.position.set(0, 1.08, 0.05);
  body.add(recess);
  body.position.set(wx, wy - 0.04, wz);
  decor.add(body);

  // Animated hinged number tile: front shows 1, back shows 0 after the first death.
  // Proud enough of the recess face to avoid Z-fighting at camera distance.
  const pivot = new THREE.Group();
  pivot.name = 'incidentBoardTile';
  pivot.position.set(wx, wy - 0.04 + 1.08, wz + 0.105);
  const tile = new THREE.Group();
  tile.position.y = 0;
  const tileGeo = ctx.trackGeo(new THREE.PlaneGeometry(0.58, 0.64));
  const faceOne = ctx.textMaterial('1', 256, 256, {
    bg: '#ffe9a8',
    fg: '#3e2715',
    border: '#8b5a2d',
    font: 'bold 170px Trebuchet MS, Arial, sans-serif',
  });
  const faceZero = ctx.textMaterial('0', 256, 256, {
    bg: '#ffe9a8',
    fg: '#b83227',
    border: '#8b5a2d',
    font: 'bold 170px Trebuchet MS, Arial, sans-serif',
  });
  const front = new THREE.Mesh(tileGeo, faceOne);
  front.position.z = 0.004;
  const back = new THREE.Mesh(tileGeo, faceZero);
  back.position.z = -0.004;
  back.rotation.x = Math.PI;
  tile.add(front, back);
  pivot.add(tile);
  group.add(pivot);
  return { pivot, flipped: false, flipAge: 0, wobbleAge: Infinity };
}

export function addBoulderChute(sim: Sim, decor: THREE.Object3D, spawnX: number, biomes: BiomeMap, spawnY?: number) {
  const ridge = biomes.at(spawnX) === 'ridge';
  const tone = ridge ? 0x9fa9b8 : 0x8d857b;
  const darkTone = ridge ? 0x768296 : 0x6b635b;
  const style = styleAt(spawnX, biomes, true);
  const makeBoulderProp = (sc: number, v: number) =>
    ridge ? makeSnowyRock(sc, v, style) : makeRock(sc, false, v, tone, style);

  // Tiered crag boulders framing the chute mouth cleanly behind the rolling lane (z <= -2.1) so rocks never clip.
  const mouth: [number, number, number, number][] = [
    [spawnX - 34, -3.55, 1.15, darkTone],
    [spawnX + 42, -3.45, 1.45, darkTone],
    [spawnX + 18, -4.45, 1.75, tone],
    [spawnX - 8, -4.85, 1.4, tone],
  ];
  mouth.forEach(([sx, sz, sc, t], idx) => {
    const r = ridge ? makeSnowyRock(sc, idx + 1, style) : makeRock(sc, false, idx + 1, t, style);
    r.position.set(toX(sx), slopeSinkY(sim, sx, sc * 0.65, 0.14), sz);
    r.rotation.y = idx * 1.3;
    decor.add(r);
  });

  // Grounded timber-cribbed rockfall hopper tucked strictly behind z = -1.75 (zero clipping with spawning boulders!).
  const groundY = toY(sim.terrain.heightAt(spawnX));
  const lipY = spawnY !== undefined ? Math.max(groundY + 0.55, toY(spawnY) - 0.1) : groundY + 0.85;
  const hopper = new THREE.Group();
  const timberOpts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Sloped timber chute trough + side guide boards channeling down-left from the rear crags.
  const floorPlank = part(new THREE.BoxGeometry(2.25, 0.16, 1.55), 0x7c5332, timberOpts);
  floorPlank.position.set(0, 0, 0);
  floorPlank.rotation.z = 0.28;
  hopper.add(floorPlank);
  for (const sz of [-0.74, 0.74]) {
    const wall = part(new THREE.BoxGeometry(2.15, 0.44, 0.12), 0x8f613b, timberOpts);
    wall.position.set(0.05, 0.24, sz);
    wall.rotation.z = 0.28;
    hopper.add(wall);
  }
  // Sturdy angled crib legs + horizontal brace sinking cleanly into the slope behind the trail.
  for (const [lx, h] of [
    [-0.78, 1.7],
    [0.72, 2.25],
  ] as const) {
    for (const lz of [-0.62, 0.62]) {
      const leg = part(new THREE.CylinderGeometry(0.095, 0.12, h, 6), 0x5c3c22, timberOpts);
      leg.position.set(lx, -h * 0.44 + (lx > 0 ? 0.24 : -0.16), lz);
      hopper.add(leg);
    }
  }
  const crossBeam = part(new THREE.BoxGeometry(1.75, 0.12, 0.14), 0x6b4528, { ...timberOpts, castShadow: false });
  crossBeam.position.set(-0.02, -0.58, 0.62);
  crossBeam.rotation.z = 0.26;
  // Caution chevron plank across the hopper mouth.
  const header = part(new THREE.BoxGeometry(0.18, 0.26, 1.66), 0xf0b83a, { ...timberOpts, castShadow: false });
  header.position.set(-0.96, 0.26, 0);
  hopper.add(crossBeam, header);
  hopper.position.set(toX(spawnX + 18), lipY, -2.55);
  decor.add(hopper);

  // Scree rubble stones fanning downhill along the back slope.
  const scree: [number, number, number][] = [
    [spawnX - 88, -3.75, 0.44],
    [spawnX - 150, -4.25, 0.36],
    [spawnX - 220, -3.65, 0.4],
    [spawnX - 310, -4.35, 0.32],
    [spawnX - 420, -3.95, 0.38],
  ];
  scree.forEach(([sx, sz, sc], idx) => {
    const r = makeBoulderProp(sc, idx + 2);
    r.position.set(toX(sx), slopeSinkY(sim, sx, sc * 0.5, 0.05), sz);
    r.rotation.y = idx * 1.9 + 0.4;
    decor.add(r);
  });
}

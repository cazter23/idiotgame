import * as THREE from 'three';
import type { DecorStyle } from '../models';
import type { PropBuildCtx } from './prop-ctx';

export function addTikiTotem(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.016, ink: style.ink, castShadow: style.castShadow ?? true };
  const trunk = ctx.part(new THREE.CylinderGeometry(0.32, 0.38, 2.2, 8), 0x7d4c2c, opts);
  trunk.position.y = 1.1;
  g.add(trunk);
  const brow = ctx.part(new THREE.BoxGeometry(0.74, 0.16, 0.42), 0x5c361e, opts);
  brow.position.set(0, 1.65, 0.14);
  g.add(brow);
  for (const side of [-1, 1]) {
    const eye = ctx.part(new THREE.SphereGeometry(0.11, 8, 6), 0xffd24a, { outline: false, emissive: 0xff8c1a });
    eye.position.set(side * 0.16, 1.46, 0.3);
    g.add(eye);
  }
  const mouth = ctx.part(new THREE.BoxGeometry(0.44, 0.16, 0.2), 0x3b2214, { ...opts, castShadow: false });
  mouth.position.set(0, 1.05, 0.28);
  g.add(mouth);
  // Tropical palm tuft crown.
  for (let i = 0; i < 4; i++) {
    const frond = ctx.part(new THREE.ConeGeometry(0.24, 0.85, 5), i % 2 ? 0x269e62 : 0x35b86c, { ...opts, castShadow: false });
    const a = (i * Math.PI) / 2 + 0.35;
    frond.position.set(Math.cos(a) * 0.34, 2.28, Math.sin(a) * 0.28);
    frond.rotation.set(Math.sin(a) * 0.85, 0, -Math.cos(a) * 0.85);
    g.add(frond);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addSeismograph(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: style.castShadow ?? true };
  // Tripod legs + Heaven HR hazard-monitoring drum.
  for (const [lx, lz, rx, rz] of [
    [-0.36, 0.24, -0.25, -0.28],
    [0.36, 0.24, -0.25, 0.28],
    [0, -0.36, 0.32, 0],
  ] as const) {
    const leg = ctx.part(new THREE.CylinderGeometry(0.036, 0.042, 1.05, 6), 0x525866, opts);
    leg.position.set(lx, 0.48, lz);
    leg.rotation.set(rx, 0, rz);
    g.add(leg);
  }
  const box = ctx.part(new THREE.BoxGeometry(0.76, 0.44, 0.5), 0xd9a838, opts);
  box.position.set(0, 1.05, 0);
  const drum = ctx.part(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 10), 0xfff8e6, { ...opts, castShadow: false });
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 1.12, 0.24);
  const beacon = ctx.part(new THREE.SphereGeometry(0.1, 8, 6), 0xff452b, { outline: false, emissive: 0xff2b14 });
  beacon.position.set(0.24, 1.34, 0);
  g.add(box, drum, beacon);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addObsidianSpire(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const main = ctx.part(new THREE.ConeGeometry(0.54, 2.75, 5), 0x2d2636, opts);
  main.position.set(0, 1.32, 0);
  main.rotation.z = -0.08;
  const side = ctx.part(new THREE.ConeGeometry(0.34, 1.65, 5), 0x3b3145, opts);
  side.position.set(0.46, 0.78, 0.12);
  side.rotation.z = -0.24;
  const vein = ctx.part(new THREE.BoxGeometry(0.1, 1.35, 0.14), 0xff621a, { outline: false, emissive: 0xff4500 });
  vein.position.set(-0.08, 0.85, 0.34);
  vein.rotation.z = -0.08;
  g.add(main, side, vein);
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Half-buried ancient sandstone Heaven HR Obelisk ("INCIDENT #0001"). */
export function addHrObelisk(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const shaft = ctx.part(new THREE.BoxGeometry(0.62, 2.35, 0.58), 0xd8a362, opts);
  shaft.position.set(0, 1.15, 0);
  const cap = ctx.part(new THREE.ConeGeometry(0.45, 0.56, 4), 0xffd24a, { ...opts, emissive: 0xc28a18 });
  cap.position.set(0, 2.6, 0);
  cap.rotation.y = Math.PI / 4;
  // Carved HR sun glyph plaque embedded on front face.
  const plaque = ctx.part(new THREE.BoxGeometry(0.44, 0.72, 0.06), 0xb87a42, { outline: false });
  plaque.position.set(0, 1.4, 0.3);
  const glyph = ctx.part(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), 0xffe484, { outline: false, emissive: 0xd99b26 });
  glyph.rotation.x = Math.PI / 2;
  glyph.position.set(0, 1.56, 0.34);
  const base = ctx.part(new THREE.BoxGeometry(0.95, 0.28, 0.88), 0xc4884c, opts);
  base.position.set(0, 0.12, 0);
  g.add(shaft, cap, plaque, glyph, base);
  g.rotation.z = -0.11;
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Weathered sandstone hieroglyph mural of an ancient Gary hugging a stone bear & pointing at the sun. */
export function addHieroglyphTablet(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const slab = ctx.part(new THREE.BoxGeometry(1.75, 1.48, 0.32), 0xd49d5c, opts);
  slab.position.set(0, 0.74, 0);
  const recess = ctx.part(new THREE.BoxGeometry(1.42, 1.14, 0.08), 0xb47740, { outline: false });
  recess.position.set(0, 0.78, 0.15);
  // Stylized carved relief: sun disc, stick-figure ancient Gary, and blocky bear silhouette.
  const sunRelief = ctx.part(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), 0xffd966, { outline: false, emissive: 0xc28a1c });
  sunRelief.rotation.x = Math.PI / 2;
  sunRelief.position.set(0.42, 1.06, 0.215);
  const garyBody = ctx.part(new THREE.BoxGeometry(0.14, 0.44, 0.05), 0x7c4528, { outline: false });
  garyBody.position.set(-0.32, 0.62, 0.215);
  const garyHead = ctx.part(new THREE.SphereGeometry(0.12, 8, 6), 0xe0473c, { outline: false });
  garyHead.position.set(-0.32, 0.94, 0.22);
  const bearSilhouette = ctx.part(new THREE.BoxGeometry(0.42, 0.32, 0.05), 0x6b3a22, { outline: false });
  bearSilhouette.position.set(0.14, 0.56, 0.215);
  g.add(slab, recess, sunRelief, garyBody, garyHead, bearSilhouette);
  g.rotation.z = 0.05;
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Giant sandstone Sphinx-Marmot monument wearing a pharaoh nemes headdress & holding a stone scorecard. */
export function addSphinxMarmot(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.02, ink: style.ink, castShadow: style.castShadow ?? true };
  // Face left (-x) via positive-determinant Y rotation (never negative scale, which flips BackSide ink hulls!)
  const pose = new THREE.Group();
  pose.rotation.y = Math.PI;
  pose.scale.setScalar(1.18);

  // Stepped sandstone pedestal plinth
  const plinthBase = ctx.part(new THREE.BoxGeometry(2.95, 0.34, 1.48), 0xba7c42, opts);
  plinthBase.position.set(0.05, 0.16, 0);
  const plinthTop = ctx.part(new THREE.BoxGeometry(2.55, 0.24, 1.28), 0xcc8e50, opts);
  plinthTop.position.set(0.05, 0.42, 0);

  // Sculpted crouching lion-marmot torso, arched haunch & curled stone tail
  const body = ctx.part(new THREE.BoxGeometry(1.72, 0.78, 0.96), 0xdba562, opts);
  body.position.set(-0.18, 0.92, 0);
  const chest = ctx.part(new THREE.CylinderGeometry(0.42, 0.48, 0.84, 8), 0xe0ac68, opts);
  chest.position.set(0.46, 0.96, 0);
  chest.rotation.z = -0.14;
  const haunch = ctx.part(new THREE.SphereGeometry(0.46, 10, 8), 0xd49a56, opts);
  haunch.scale.set(1.18, 0.92, 1.04);
  haunch.position.set(-0.78, 0.88, 0);
  const tail = ctx.part(new THREE.TorusGeometry(0.28, 0.09, 6, 12, Math.PI * 1.25), 0xcf934f, opts);
  tail.position.set(-1.12, 0.98, 0.04);
  tail.rotation.z = 0.7;

  // Two distinct outstretched forepaws with carved knuckles
  for (const pz of [-0.28, 0.28]) {
    const paw = ctx.part(new THREE.BoxGeometry(0.98, 0.28, 0.32), 0xdba562, opts);
    paw.position.set(0.92, 0.66, pz);
    const toes = ctx.part(new THREE.SphereGeometry(0.16, 8, 6), 0xe3b170, opts);
    toes.scale.set(1.15, 0.8, 1.0);
    toes.position.set(1.38, 0.64, pz);
    pose.add(paw, toes);
  }

  // Carved Marmot-Sphinx head: round crown, snout, tiny nose, buck teeth, eyes & ears
  const head = ctx.part(new THREE.SphereGeometry(0.44, 12, 10), 0xe4b26e, opts);
  head.position.set(0.56, 1.62, 0);
  const snout = ctx.part(new THREE.SphereGeometry(0.24, 10, 8), 0xebd09c, opts);
  snout.scale.set(1.18, 0.82, 0.92);
  snout.position.set(0.92, 1.54, 0);
  const nose = ctx.part(new THREE.SphereGeometry(0.08, 8, 6), 0x5c3a22, { outline: false });
  nose.position.set(1.14, 1.58, 0);
  const tooth = ctx.part(new THREE.BoxGeometry(0.08, 0.11, 0.14), 0xfaf6eb, { outline: false });
  tooth.position.set(1.06, 1.44, 0);
  for (const ez of [-0.2, 0.2]) {
    const eye = ctx.part(new THREE.SphereGeometry(0.065, 8, 6), 0x1b1d2b, { outline: false });
    eye.position.set(0.84, 1.7, ez);
    const ear = ctx.part(new THREE.SphereGeometry(0.13, 8, 6), 0xdba562, opts);
    ear.position.set(0.48, 2.04, ez * 1.15);
    pose.add(eye, ear);
  }

  // Royal Lapis & Gold Pharaoh Nemes headdress with swept crown, side lappets & cobra crest
  const nemesCrown = ctx.part(new THREE.ConeGeometry(0.56, 0.86, 6), 0x2458b8, opts);
  nemesCrown.position.set(0.34, 1.64, 0);
  nemesCrown.rotation.z = 0.42;
  nemesCrown.scale.set(0.95, 1.0, 0.88);
  for (const lz of [-0.34, 0.34]) {
    const lappet = ctx.part(new THREE.BoxGeometry(0.32, 0.72, 0.18), 0x2458b8, opts);
    lappet.position.set(0.46, 1.38, lz);
    lappet.rotation.z = -0.14;
    const band = ctx.part(new THREE.BoxGeometry(0.35, 0.1, 0.2), 0xffd24a, { outline: false });
    band.position.set(0.46, 1.48, lz);
    pose.add(lappet, band);
  }
  const headband = ctx.part(new THREE.BoxGeometry(0.76, 0.13, 0.74), 0xffd24a, { outline: false });
  headband.position.set(0.5, 1.88, 0);
  const uraeus = ctx.part(new THREE.ConeGeometry(0.09, 0.24, 6), 0xffe066, opts);
  uraeus.position.set(0.84, 2.0, 0);
  uraeus.rotation.z = -0.25;

  // Stone Heaven-HR tablet propped between the Sphinx's forepaws
  const card = ctx.part(new THREE.BoxGeometry(0.36, 0.5, 0.12), 0xf4e3bd, opts);
  card.position.set(1.12, 0.96, 0);
  card.rotation.z = -0.22;

  pose.add(plinthBase, plinthTop, body, chest, haunch, tail, head, snout, nose, tooth, nemesCrown, headband, uraeus, card);
  g.add(pose);
  g.position.set(wx, wy - 0.1, wz);
  decor.add(g);
}

/** Giant collapsed Temporal Affairs hourglass spilling golden sand across the desert backdrop. */
export function addCrackedHourglass(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const frame = new THREE.Group();
  frame.rotation.z = -0.58;
  frame.position.set(0, 0.95, 0);
  const capTop = ctx.part(new THREE.CylinderGeometry(0.58, 0.62, 0.16, 10), 0xc48b3b, opts);
  capTop.position.set(0, 0.84, 0);
  const capBot = ctx.part(new THREE.CylinderGeometry(0.62, 0.58, 0.16, 10), 0xc48b3b, opts);
  capBot.position.set(0, -0.84, 0);
  const bulbTop = ctx.part(new THREE.ConeGeometry(0.48, 0.78, 10), 0x9be6f0, { ...opts, emissive: 0x267a8a });
  bulbTop.position.set(0, 0.4, 0);
  bulbTop.rotation.x = Math.PI;
  const bulbBot = ctx.part(new THREE.ConeGeometry(0.48, 0.78, 10), 0x9be6f0, { ...opts, emissive: 0x267a8a });
  bulbBot.position.set(0, -0.4, 0);
  frame.add(capTop, capBot, bulbTop, bulbBot);
  const spill = ctx.part(new THREE.ConeGeometry(0.95, 0.44, 10), 0xf0c874, opts);
  spill.position.set(0.58, 0.18, 0.1);
  g.add(frame, spill);
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Stepped sandstone Pyramid of the First Gary crowned by a golden sun-dial crest. */
export function addDesertPyramid(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.02, ink: style.ink, castShadow: style.castShadow ?? true };
  const tier1 = ctx.part(new THREE.BoxGeometry(3.2, 0.75, 2.2), 0xc9894c, opts);
  tier1.position.set(0, 0.36, 0);
  const tier2 = ctx.part(new THREE.BoxGeometry(2.35, 0.72, 1.7), 0xd89d5a, opts);
  tier2.position.set(0, 1.06, 0);
  const tier3 = ctx.part(new THREE.BoxGeometry(1.5, 0.68, 1.2), 0xe2af68, opts);
  tier3.position.set(0, 1.72, 0);
  const cap = ctx.part(new THREE.ConeGeometry(0.75, 0.85, 4), 0xffd84a, { ...opts, emissive: 0xd4941c });
  cap.position.set(0, 2.48, 0);
  cap.rotation.y = Math.PI / 4;
  const halo = ctx.part(new THREE.TorusGeometry(0.55, 0.06, 8, 24), 0xffe478, { outline: false, emissive: 0xffb830 });
  halo.position.set(0, 2.92, 0);
  g.add(tier1, tier2, tier3, cap, halo);
  g.position.set(wx, wy - 0.12, wz);
  decor.add(g);
}

import * as THREE from 'three';
import { outline, part, toon } from './materials';

// Placeholder models built from primitives. This file is the natural place to swap
// in real glTF art later: keep the returned rig shapes (named pivots) the same and
// the animation code in gary-view.ts / world.ts keeps working.

export const COLORS = {
  skin: 0xffd1a6,
  shirt: 0xf2b134,
  shorts: 0x3b6bb5,
  boot: 0x6b4423,
  sock: 0xffffff,
  beanie: 0xe0473c,
  hair: 0x5b3a1e,
  bandage: 0xf5f1e6,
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

// ------------------------------------------------------------------ Gary

export interface GaryRig {
  root: THREE.Group;
  /** Whole-body pose (lean, squash, fall over). Origin = physics circle centre. */
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  mouth: THREE.Mesh;
  /** Beanie (with pom). Hidden while it's lying on the mountain as a souvenir. */
  hat: THREE.Object3D;
  bootL: THREE.Object3D;
  bootR: THREE.Object3D;
  /** X eyes and tongue, shown when he's dead. */
  deadFace: THREE.Object3D;
  /** Injury accessories, revealed one per death. */
  injuries: THREE.Object3D[];
}

function limb(len: number, radius: number, color: number) {
  // A capsule hanging down from its pivot.
  const g = new THREE.CapsuleGeometry(radius, len - radius * 2, 4, 10);
  g.translate(0, -len / 2, 0);
  return part(g, color, { outline: 0.025 });
}

/**
 * Gary: a cheerful hiker in a beanie, sized so his boots touch the bottom of the
 * 16 px physics circle. Faces +z (toward the camera) in his local frame.
 */
export function makeGary(): GaryRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Rendered a bit bigger than his physics circle so you can read his face.
  const scaler = new THREE.Group();
  scaler.scale.setScalar(1.2);
  scaler.position.y = 0.05; // keeps his boots on the ground at 1.2x
  body.add(scaler);

  const hips = new THREE.Group();
  hips.position.set(0, 0.12, 0);
  scaler.add(hips);
  const shorts = part(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 12), COLORS.shorts);
  shorts.position.y = 0.02;
  hips.add(shorts);

  const torso = new THREE.Group();
  torso.position.set(0, 0.1, 0);
  hips.add(torso);
  const chest = part(new THREE.CapsuleGeometry(0.19, 0.16, 4, 12), COLORS.shirt);
  chest.position.y = 0.17;
  chest.scale.set(1, 1, 0.85);
  torso.add(chest);

  // Head.
  const head = new THREE.Group();
  head.position.set(0, 0.5, 0);
  torso.add(head);
  const skull = part(new THREE.SphereGeometry(0.25, 20, 16), COLORS.skin);
  skull.position.y = 0.2;
  head.add(skull);
  const hat = makeBeanie();
  hat.position.y = 0.23;
  head.add(hat);
  const nose = part(new THREE.SphereGeometry(0.065, 10, 8), 0xffb98a, { outline: 0.015 });
  nose.position.set(0, 0.16, 0.25);
  head.add(nose);
  // Big mismatched eyes, obviously.
  const eyeL = part(new THREE.SphereGeometry(0.085, 14, 10), 0xffffff, { outline: 0.018 });
  eyeL.position.set(-0.1, 0.25, 0.2);
  const eyeR = part(new THREE.SphereGeometry(0.1, 14, 10), 0xffffff, { outline: 0.018 });
  eyeR.position.set(0.11, 0.27, 0.19);
  head.add(eyeL, eyeR);
  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), toon(COLORS.ink));
  pupilL.position.set(-0.1, 0.25, 0.28);
  const pupilR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toon(COLORS.ink));
  pupilR.position.set(0.11, 0.27, 0.285);
  head.add(pupilL, pupilR);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), toon(0x8a2b2b));
  mouth.position.set(0.02, 0.06, 0.22);
  mouth.scale.set(1.3, 0.5, 0.6);
  head.add(mouth);

  // Dead face: X eyes over the eyeballs and a tongue hanging out. Cartoon dead, not dead dead.
  const deadFace = new THREE.Group();
  const xEye = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.Group();
    const bar = new THREE.BoxGeometry(0.15 * s, 0.035, 0.02);
    const b1 = new THREE.Mesh(bar, toon(COLORS.ink));
    b1.rotation.z = Math.PI / 4;
    const b2 = new THREE.Mesh(bar, toon(COLORS.ink));
    b2.rotation.z = -Math.PI / 4;
    g.add(b1, b2);
    g.position.set(x, y, z);
    return g;
  };
  deadFace.add(xEye(-0.1, 0.25, 0.285, 1), xEye(0.11, 0.27, 0.295, 1.2));
  const tongue = part(new THREE.SphereGeometry(0.05, 10, 8), 0xff7a8a, { outline: 0.012 });
  tongue.scale.set(1, 1.5, 0.5);
  tongue.position.set(0.04, 0.0, 0.24);
  deadFace.add(tongue);
  deadFace.visible = false;
  head.add(deadFace);

  // Arms.
  const mkArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.22, 0.32, 0);
    torso.add(shoulder);
    shoulder.add(limb(0.24, 0.065, COLORS.shirt));
    const elbow = new THREE.Group();
    elbow.position.y = -0.22;
    shoulder.add(elbow);
    elbow.add(limb(0.22, 0.055, COLORS.skin));
    const hand = part(new THREE.SphereGeometry(0.07, 10, 8), COLORS.skin, { outline: 0.02 });
    hand.position.y = -0.24;
    elbow.add(hand);
    return { shoulder, elbow };
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);

  // Legs.
  const mkLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, 0, 0);
    hips.add(hip);
    hip.add(limb(0.26, 0.075, COLORS.skin));
    const knee = new THREE.Group();
    knee.position.y = -0.24;
    hip.add(knee);
    knee.add(limb(0.2, 0.065, COLORS.sock));
    const boot = makeBoot();
    boot.position.set(0, -0.21, 0.04);
    knee.add(boot);
    return { hip, knee, boot };
  };
  const legL = mkLeg(-1);
  const legR = mkLeg(1);

  // Injuries: each death reveals the next one. By the summit he's held together by tape.
  // Gary walks right (+x) turned ~44 deg toward camera, so local -x (armL, legL, eyeL, -x cheek)
  // is the camera-facing side. Place key injuries there with high contrast against socks & skin.
  const injuries: THREE.Object3D[] = [];

  // 1. Chunky tilted head bandage wrap + red cross badge on camera-facing temple.
  const headBandage = new THREE.Group();
  const wrapBand = part(new THREE.TorusGeometry(0.258, 0.052, 8, 22), COLORS.bandage, { outline: 0.02 });
  wrapBand.rotation.x = Math.PI / 2 + 0.16;
  const crossMat = toon(0xe0473c);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.02), crossMat);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.085, 0.02), crossMat);
  const cross = new THREE.Group();
  cross.add(crossH, crossV);
  cross.position.set(-0.26, 0.01, 0.14);
  cross.rotation.y = -1.05;
  headBandage.add(wrapBand, cross);
  headBandage.position.y = 0.21;
  head.add(headBandage);
  injuries.push(headBandage);

  // 2. Chunky foreground forearm cast (on camera-facing armL) with blue tape cuff.
  const cast = new THREE.Group();
  const castTube = part(new THREE.CylinderGeometry(0.095, 0.09, 0.22, 12), COLORS.bandage, { outline: 0.02 });
  const castTape = new THREE.Mesh(new THREE.CylinderGeometry(0.099, 0.099, 0.04, 12), toon(0x5da9e9));
  castTape.position.y = 0.04;
  cast.add(castTube, castTape);
  cast.position.y = -0.11;
  armL.elbow.add(cast);
  injuries.push(cast);

  // 3. 3D pirate eyepatch + diagonal head strap over the camera-facing eye (eyeL at -x).
  const patch = new THREE.Group();
  const patchCup = part(new THREE.CylinderGeometry(0.095, 0.095, 0.045, 14), COLORS.ink, { outline: 0.015 });
  patchCup.rotation.x = Math.PI / 2;
  patchCup.position.set(-0.105, 0.255, 0.305);
  patchCup.rotation.y = -0.35;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.018, 6, 22), toon(COLORS.ink));
  strap.position.y = 0.22;
  strap.rotation.set(Math.PI / 2 - 0.28, 0.35, 0);
  patch.add(patchCup, strap);
  head.add(patch);
  injuries.push(patch);

  // 4. Sky-blue fiberglass leg cast with white cotton cuffs (contrasts strongly against white socks).
  const legCast = new THREE.Group();
  const legCastBody = part(new THREE.CylinderGeometry(0.098, 0.092, 0.2, 12), 0x6ec1e4, { outline: 0.02 });
  const cuffTop = part(new THREE.CylinderGeometry(0.104, 0.102, 0.04, 12), COLORS.bandage, { outline: 0.015 });
  cuffTop.position.y = 0.095;
  const cuffBot = part(new THREE.CylinderGeometry(0.098, 0.098, 0.035, 12), COLORS.bandage, { outline: 0.015 });
  cuffBot.position.y = -0.09;
  legCast.add(legCastBody, cuffTop, cuffBot);
  legCast.position.y = -0.095;
  legL.knee.add(legCast);
  injuries.push(legCast);

  // 5. Chunky foam neck brace with dark Velcro strap.
  const brace = new THREE.Group();
  const foam = part(new THREE.CylinderGeometry(0.155, 0.185, 0.135, 14), 0xe9e3d2, { outline: 0.02 });
  const velcro = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.178, 0.038, 14), toon(0x4a6fa5));
  brace.add(foam, velcro);
  brace.position.y = 0.02;
  head.add(brace);
  injuries.push(brace);

  // 6. High-contrast cartoon X-plaster on the camera-facing (-x) cheek.
  const plaster = new THREE.Group();
  const p1 = part(new THREE.BoxGeometry(0.15, 0.048, 0.018), COLORS.bandage, { outline: 0.014 });
  const p2 = part(new THREE.BoxGeometry(0.15, 0.048, 0.018), COLORS.bandage, { outline: 0.014 });
  p1.rotation.z = Math.PI / 4;
  p2.rotation.z = -Math.PI / 4;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.022), toon(0xe67e66));
  plaster.add(p1, p2, pad);
  plaster.position.set(-0.205, 0.12, 0.175);
  plaster.rotation.y = -0.82;
  head.add(plaster);
  injuries.push(plaster);

  // 7. Second chunky forearm cast on the far arm (armR) so both arms end up in casts.
  const armCastR = new THREE.Group();
  const castRTube = part(new THREE.CylinderGeometry(0.095, 0.09, 0.22, 12), 0x6ec1e4, { outline: 0.02 });
  const castRCuff = part(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12), COLORS.bandage, { outline: 0.014 });
  castRCuff.position.y = 0.09;
  armCastR.add(castRTube, castRCuff);
  armCastR.position.y = -0.11;
  armR.elbow.add(armCastR);
  injuries.push(armCastR);
  for (const o of injuries) o.visible = false;

  return {
    root,
    body,
    hips,
    torso,
    head,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    hipL: legL.hip,
    hipR: legR.hip,
    kneeL: legL.knee,
    kneeR: legR.knee,
    pupilL,
    pupilR,
    mouth,
    hat,
    bootL: legL.boot,
    bootR: legR.boot,
    deadFace,
    injuries,
  };
}

/** Gary's beanie, pom included. Origin at the bottom rim. Also used for the lost-beanie souvenir. */
export function makeBeanie(): THREE.Group {
  const g = new THREE.Group();
  const cap = part(new THREE.SphereGeometry(0.26, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), COLORS.beanie);
  // Open hemisphere casts/receives shadow acne along its rim; let the skull cast Gary's head shadow.
  cap.castShadow = false;
  cap.receiveShadow = false;
  g.add(cap);
  const pom = part(new THREE.SphereGeometry(0.07, 10, 8), 0xffffff);
  pom.position.y = 0.27;
  pom.castShadow = false;
  pom.receiveShadow = false;
  g.add(pom);
  return g;
}

/** One of Gary's boots, centred. Also used for the lost-boot souvenir. */
export function makeBoot(): THREE.Object3D {
  return part(new THREE.BoxGeometry(0.15, 0.1, 0.24), COLORS.boot, { outline: 0.02 });
}

// ------------------------------------------------------------------ Bear

export interface BearRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  eyes: THREE.Mesh[];
}

/** A big friendly-looking bear, built facing +x. Body size matches the 74x44 px physics box. */
export function makeBear(): BearRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torso = part(new THREE.SphereGeometry(0.5, 20, 14), COLORS.bear, { outline: 0.04 });
  torso.scale.set(1.75, 1.0, 1.0);
  torso.position.y = 0.05;
  body.add(torso);
  const head = new THREE.Group();
  head.position.set(0.8, 0.3, 0);
  body.add(head);
  head.add(part(new THREE.SphereGeometry(0.36, 18, 14), COLORS.bear, { outline: 0.035 }));
  for (const z of [-0.2, 0.2]) {
    const ear = part(new THREE.SphereGeometry(0.12, 10, 8), COLORS.bear, { outline: 0.025 });
    ear.position.set(-0.05, 0.3, z);
    head.add(ear);
  }
  const snout = part(new THREE.SphereGeometry(0.17, 12, 10), COLORS.bearLight, { outline: 0.025 });
  snout.position.set(0.3, -0.06, 0);
  snout.scale.set(1.2, 0.85, 1);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), toon(COLORS.ink));
  nose.position.set(0.5, 0.0, 0);
  head.add(nose);
  const eyes: THREE.Mesh[] = [];
  for (const z of [-0.17, 0.17]) {
    const eye = part(new THREE.SphereGeometry(0.06, 10, 8), 0xffffff, { outline: 0.015 });
    eye.position.set(0.2, 0.13, z);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), toon(COLORS.ink));
    pupil.position.set(0.045, 0, Math.sign(z) * 0.01);
    eye.add(pupil);
    head.add(eye);
    eyes.push(eye);
  }
  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [0.5, 0.25],
    [0.5, -0.25],
    [-0.5, 0.25],
    [-0.5, -0.25],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.15, z);
    const leg = part(new THREE.CapsuleGeometry(0.14, 0.2, 4, 10), COLORS.bear, { outline: 0.03 });
    leg.position.y = -0.2;
    pivot.add(leg);
    body.add(pivot);
    legs.push(pivot);
  }
  return { root, body, head, legs, eyes };
}

// ------------------------------------------------------------------ Props

/** A lumpy low-poly boulder of radius r (units). */
export function makeBoulder(r: number, god: boolean) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 1 + 0.12 * Math.sin(v.x * 9.1 + v.y * 5.3) * Math.cos(v.z * 7.7);
    v.multiplyScalar(n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const mesh = part(facet(g), god ? 0x9aa0bd : COLORS.rock, { outline: 0.04, emissive: god ? 0x2a2410 : 0 });
  const group = new THREE.Group();
  group.add(mesh);
  if (god) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(r * 1.25, 0.05, 6, 24),
      toon(0xfff3a0, { emissive: 0xffd84a }),
    );
    halo.name = 'halo';
    group.add(halo);
  }
  return group;
}

export function makeTree(scale: number, hue: number) {
  const g = new THREE.Group();
  const trunk = part(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 7), COLORS.wood, { outline: 0.02 });
  trunk.position.y = 0.4;
  g.add(trunk);
  const leaf = new THREE.Color().setHSL(hue, 0.5, 0.36).getHex();
  for (let i = 0; i < 3; i++) {
    const cone = part(new THREE.ConeGeometry(0.75 - i * 0.18, 0.9, 7), leaf, { outline: 0.03 });
    cone.position.y = 0.95 + i * 0.5;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

export function makeRock(scale: number) {
  const mesh = part(facet(new THREE.DodecahedronGeometry(0.5, 0)), COLORS.rock, { outline: 0.03 });
  mesh.scale.set(scale * 1.3, scale * 0.8, scale);
  mesh.position.y = scale * 0.25;
  const grp = new THREE.Group();
  grp.add(mesh);
  return grp;
}

/** A wobbly cairn with a little flame: what Gary builds when he witnesses a miracle. */
export function makeShrine() {
  const g = new THREE.Group();
  const sizes = [0.42, 0.32, 0.22];
  let y = 0;
  sizes.forEach((s, i) => {
    const stone = part(new THREE.SphereGeometry(s, 10, 8), i % 2 ? 0x9b9186 : 0x837a70, { outline: 0.025 });
    stone.scale.set(1, 0.55, 0.9);
    stone.position.set((i % 2 ? 0.04 : -0.03), y + s * 0.5, 0);
    y += s * 0.95;
    g.add(stone);
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8), toon(0xffa62b, { emissive: 0xff7a00 }));
  flame.position.y = y + 0.2;
  flame.name = 'flame';
  g.add(flame);
  return g;
}

export function makeGrave() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.25, 0);
  shape.lineTo(-0.25, 0.4);
  shape.absarc(0, 0.4, 0.25, Math.PI, 0, true);
  shape.lineTo(0.25, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  geo.translate(0, 0, -0.06);
  g.add(part(geo, 0xa5a5a5, { outline: 0.025 }));
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.02), toon(0x5e5e5e));
  crossV.position.set(0, 0.4, 0.07);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.02), toon(0x5e5e5e));
  crossH.position.set(0, 0.45, 0.07);
  g.add(crossV, crossH);
  g.rotation.z = (Math.random() - 0.5) * 0.25;
  return g;
}

export function makeCloud(scale: number) {
  const g = new THREE.Group();
  const mat = toon(0xffffff, { emissive: 0x8fa6b8 });
  for (const [x, y, r] of [
    [0, 0, 1],
    [1.1, 0.3, 1.3],
    [2.3, 0, 0.95],
    [1.2, -0.3, 0.9],
  ]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    s.position.set(x, y, 0);
    g.add(s);
  }
  g.scale.setScalar(scale);
  return g;
}

export function makeMountain(radius: number, height: number, color: number) {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(facet(new THREE.ConeGeometry(radius, height, 6)), toon(color));
  cone.position.y = height / 2;
  g.add(cone);
  const capH = height * 0.25;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.25 * 1.02, capH, 6), toon(0xf4f8fc));
  cap.position.y = height - capH / 2 + 0.01;
  g.add(cap);
  return g;
}

export function makeCoin() {
  const g = new THREE.Group();
  const discHolder = new THREE.Group();
  discHolder.name = 'coinDisc';
  const coin = part(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20), 0xffdc4a, { outline: 0.025, emissive: 0x996300 });
  coin.rotation.x = Math.PI / 2;
  discHolder.add(coin);
  g.add(discHolder);

  // Bright camera-facing sparkle halo + star glint so the lure pops against the dark pit.
  const glint = new THREE.Group();
  glint.name = 'glint';
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
  );
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const rayV = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 1.35), rayMat);
  const rayH = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.11), rayMat);
  glint.add(halo, rayV, rayH);
  glint.position.z = 0.08;
  g.add(glint);
  return g;
}

export function makeFish() {
  const g = new THREE.Group();
  const b = part(new THREE.SphereGeometry(0.2, 10, 8), 0xff9b42, { outline: 0.02 });
  b.scale.set(1.5, 0.8, 0.6);
  g.add(b);
  const tail = part(new THREE.ConeGeometry(0.15, 0.25, 4), 0xff9b42, { outline: 0.02 });
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.38;
  g.add(tail);
  return g;
}

/** A flat 5-point star, for cartoon daze. */
export function makeStar(size: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? size * 0.45 : size;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
  geo.translate(0, 0, -0.02);
  return outline(new THREE.Mesh(geo, toon(0xffe14d, { emissive: 0x806000 })), 0.015);
}

/** Text on a little wooden sign. */
export function makeSign(text: string) {
  const g = new THREE.Group();
  const post = part(new THREE.BoxGeometry(0.15, 1.6, 0.15), COLORS.wood, { outline: 0.02 });
  post.position.y = 0.8;
  g.add(post);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c6b3c';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#5b3a1e';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 72px Trebuchet MS, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 84);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.1), [
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    new THREE.MeshToonMaterial({ map: tex }),
    toon(0x9c6b3c),
  ]);
  board.position.y = 1.5;
  board.castShadow = true;
  outline(board, 0.03);
  g.add(board);
  return g;
}

import * as THREE from 'three';
import { outline, part, toon, toonCraft } from './materials';
import { COLORS as SHARED } from './models';

// Gary's model, built from primitives: a rig of named joints that gary-view.ts poses every frame and the
// ragdoll drives when he dies, plus the beanie and boot he loses and the stars he sees when dazed.
// Keep what makeGary() returns the same shape (GaryRig) so animation and ragdoll code stay decoupled.

const COLORS = {
  skin: 0xffd1a6,
  shirt: 0xf2b134,
  shorts: 0x3b6bb5,
  boot: 0x6b4423,
  sock: 0xffffff,
  shirtDark: 0xd9952a,
  beanie: 0xe0473c,
  beanieCuff: 0xc63a30,
  hair: 0x5b3a1e,
  sole: 0x3f2814,
  bandage: 0xf5f1e6,
  ink: SHARED.ink,
};

export interface GaryRig {
  root: THREE.Group;
  /** Whole-body pose (lean, squash, fall over). Origin = physics circle centre. */
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  pack: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  elbowL: THREE.Group;
  thumbL: THREE.Mesh;
  elbowR: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  browL: THREE.Group;
  browR: THREE.Group;
  mouth: THREE.Mesh;
  teeth: THREE.Mesh;
  mug: THREE.Object3D;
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

function partCraft(
  geo: THREE.BufferGeometry,
  color: number,
  grain: 'cloth' | 'fur',
  opts: { outline?: number | false; emissive?: number; side?: THREE.Side } = {},
) {
  const m = part(geo, color, { outline: opts.outline, emissive: opts.emissive });
  m.material = toonCraft(color, grain, { emissive: opts.emissive, side: opts.side });
  return m;
}

// Shapes shared by every Gary (and his souvenirs), so restarts don't make new ones.
const EAR_GEO = new THREE.SphereGeometry(0.06, 10, 8);
const HAND_GEO = new THREE.SphereGeometry(0.07, 10, 8);
const THUMB_GEO = new THREE.SphereGeometry(0.032, 8, 6);
const TEE_GEO = (() => {
  // Slightly pear-shaped t-shirt silhouette with rounded shoulders and flared hem.
  const pts = [
    new THREE.Vector2(0.01, -0.24),
    new THREE.Vector2(0.215, -0.24),
    new THREE.Vector2(0.195, -0.14),
    new THREE.Vector2(0.192, 0.04),
    new THREE.Vector2(0.17, 0.19),
    new THREE.Vector2(0.095, 0.255),
    new THREE.Vector2(0.01, 0.255),
  ];
  return new THREE.LatheGeometry(pts, 16);
})();
const SLEEVE_GEO = (() => {
  // Narrow at the top so it blends into the shoulder, flared at the hem.
  const g = new THREE.CylinderGeometry(0.066, 0.078, 0.14, 12);
  g.translate(0, -0.06, 0);
  return g;
})();
const SHORTS_LEG_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.09, 0.1, 0.13, 12);
  g.translate(0, -0.075, 0);
  return g;
})();
const SOCK_STRIPE_GEO = new THREE.CylinderGeometry(0.068, 0.068, 0.025, 12);
const BOOT_UPPER_GEO = (() => {
  const g = new THREE.CapsuleGeometry(0.072, 0.1, 4, 12);
  g.rotateX(Math.PI / 2);
  return g;
})();
const BOOT_SOLE_GEO = new THREE.BoxGeometry(0.15, 0.03, 0.25);
const LACE_GEO = new THREE.BoxGeometry(0.08, 0.012, 0.014);
const TUFT_GEO = new THREE.ConeGeometry(0.045, 0.13, 5);
const BROW_GEO = (() => {
  const g = new THREE.CapsuleGeometry(0.012, 0.055, 4, 6);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const CATCHLIGHT_GEO = new THREE.SphereGeometry(0.011, 6, 5);
const CATCHLIGHT_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
const TEETH_GEO = (() => {
  const g = new THREE.CapsuleGeometry(0.01, 0.036, 4, 6);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const NOSE_GEO = new THREE.SphereGeometry(0.032, 12, 8);

/** A few brown tufts poking out under the back and sides of the beanie. */
function makeHairTufts() {
  const g = new THREE.Group();
  const mat = toon(COLORS.hair);
  // Angle round the head (0 = straight back), and how much it droops.
  for (const [a, tilt] of [
    [0, 0.5],
    [0.55, 0.7],
    [-0.55, 0.7],
    [1.05, 0.9],
    [-1.05, 0.9],
  ]) {
    const t = new THREE.Mesh(TUFT_GEO, mat);
    const r = 0.25;
    t.position.set(Math.sin(a) * r, 0.22, -Math.cos(a) * r);
    // Point outward and down from the head.
    t.rotation.order = 'YXZ';
    t.rotation.y = -a;
    t.rotation.x = -Math.PI / 2 - tilt;
    g.add(t);
  }
  return g;
}

interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  thumb: THREE.Mesh;
}

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  boot: THREE.Object3D;
}

interface HeadRig {
  head: THREE.Group;
  hat: THREE.Object3D;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  browL: THREE.Group;
  browR: THREE.Group;
  mouth: THREE.Mesh;
  teeth: THREE.Mesh;
  deadFace: THREE.Group;
}

/** Root, body scaler and hips with his shorts and waistband. */
function buildLowerBody(root: THREE.Group): { body: THREE.Group; hips: THREE.Group } {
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
  const shorts = partCraft(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 12), COLORS.shorts, 'cloth');
  shorts.position.y = 0.02;
  hips.add(shorts);
  // A dark waistband where the shirt tucks in, so he reads as shirt + shorts rather than one blob.
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.035, 12), toon(COLORS.shirtDark));
  hem.position.y = 0.11;
  hips.add(hem);
  return { body, hips };
}

/** Torso layers: shirt, sun badge, pack straps, backpack with rolled bedroll & mug, collar and neck. */
function buildTorso(hips: THREE.Group): { torso: THREE.Group; pack: THREE.Group; mug: THREE.Group } {
  const torso = new THREE.Group();
  torso.position.set(0, 0.1, 0);
  hips.add(torso);
  const chest = partCraft(TEE_GEO, COLORS.shirt, 'cloth');
  chest.position.y = 0.17;
  chest.scale.set(1, 1, 0.85);
  torso.add(chest);

  // Cute layered sun emblem on his tee — touching the sun is his whole mission.
  const badge = new THREE.Group();
  const badgeOuter = new THREE.Mesh(new THREE.CircleGeometry(0.068, 12), toon(0xff8a2b));
  const badgeCore = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), toon(0xffe066));
  badgeCore.position.z = 0.004;
  badge.add(badgeOuter, badgeCore);
  const rayGeo = new THREE.BoxGeometry(0.022, 0.036, 0.006);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ray = new THREE.Mesh(rayGeo, toon(0xff8a2b));
    ray.position.set(Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0.001);
    ray.rotation.z = a - Math.PI / 2;
    badge.add(ray);
  }
  badge.position.set(0, 0.21, 0.168);
  torso.add(badge);

  // Curved shoulder straps connecting the backpack across the front shoulders.
  const strapGeo = new THREE.TorusGeometry(0.135, 0.024, 6, 12, Math.PI * 1.15);
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(strapGeo, toon(0x1b6e73));
    strap.rotation.set(0.1, Math.PI / 2, -0.15);
    strap.position.set(side * 0.12, 0.29, -0.02);
    torso.add(strap);
  }

  const pack = new THREE.Group();
  torso.add(pack);
  const bag = partCraft(new THREE.CapsuleGeometry(0.145, 0.12, 4, 10), 0x248c91, 'cloth', { outline: 0.02 });
  bag.scale.set(1.24, 1, 0.8);
  const roll = partCraft(new THREE.CylinderGeometry(0.073, 0.073, 0.44, 10), 0xff9645, 'cloth', { outline: 0.015 });
  roll.rotation.z = Math.PI / 2;
  roll.position.y = 0.155;
  pack.add(bag, roll);
  // Two brown bedroll straps + brass buckle on the pack back.
  const rStrapGeo = new THREE.TorusGeometry(0.078, 0.012, 5, 10);
  for (const sx of [-0.11, 0.11]) {
    const rs = new THREE.Mesh(rStrapGeo, toon(0x6b4423));
    rs.rotation.y = Math.PI / 2;
    rs.position.set(sx, 0.155, 0);
    pack.add(rs);
  }
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.025), toon(0xffd166));
  buckle.position.set(0, 0.03, -0.122);
  pack.add(buckle);

  // Tiny red-and-cream enamel camping mug clipped to the camera-facing side (-x) of the pack.
  const mug = new THREE.Group();
  const mugPivot = new THREE.Group();
  const mugBody = part(new THREE.CylinderGeometry(0.046, 0.042, 0.078, 10), 0xd94336, { outline: 0.012, castShadow: false });
  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 5, 10), toon(0xfff4e0));
  mugRim.rotation.x = Math.PI / 2;
  mugRim.position.y = 0.036;
  const mugCoffee = new THREE.Mesh(new THREE.CircleGeometry(0.038, 8), toon(0x3f2414));
  mugCoffee.rotation.x = -Math.PI / 2;
  mugCoffee.position.y = 0.034;
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 5, 8, Math.PI * 1.4), toon(0xfff4e0));
  mugHandle.position.set(-0.048, 0, 0);
  mugHandle.rotation.z = Math.PI / 2;
  mugBody.position.y = -0.04;
  mugRim.position.y -= 0.04;
  mugCoffee.position.y -= 0.04;
  mugHandle.position.y -= 0.04;
  mugPivot.add(mugBody, mugRim, mugCoffee, mugHandle);
  mug.add(mugPivot);
  mug.position.set(-0.195, -0.01, 0.02);
  pack.add(mug);

  pack.position.set(0, 0.2, -0.22);
  // T-shirt collar and neck so there is no dark gap beneath Gary's chin.
  const collarGeo = new THREE.TorusGeometry(0.105, 0.018, 6, 14);
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, toon(COLORS.shirtDark));
  collar.position.y = 0.42;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 0.14, 10), toon(COLORS.skin));
  neck.position.y = 0.45;
  torso.add(collar, neck);
  return { torso, pack, mug };
}

/** Head, beanie, face, hair and dead-face overlay. */
function buildHead(torso: THREE.Group): HeadRig {
  const head = new THREE.Group();
  head.position.set(0, 0.5, 0);
  torso.add(head);
  const skull = part(new THREE.SphereGeometry(0.25, 20, 16), COLORS.skin);
  skull.position.y = 0.2;
  head.add(skull);
  const hat = makeBeanie();
  hat.position.y = 0.23;
  head.add(hat);
  // Subtle un-outlined button nose for a cozy 3/4 profile without clownish bulk.
  const nose = new THREE.Mesh(NOSE_GEO, toon(0xf4be92));
  nose.scale.set(0.92, 0.85, 1.05);
  nose.position.set(0.005, 0.162, 0.252);
  head.add(nose);
  // Sticky-out ears: from the side-on camera the near one is a big part of his silhouette.
  for (const side of [-1, 1]) {
    const ear = part(EAR_GEO, COLORS.skin, { outline: 0.015 });
    ear.position.set(side * 0.245, 0.15, -0.01);
    ear.scale.set(0.55, 1, 0.8);
    head.add(ear);
  }
  // Scruffy tufts sticking out under the back and sides of the beanie.
  head.add(makeHairTufts());
  // Big mismatched eyes tucked low enough that forehead skin shows cleanly below the beanie cuff.
  const eyeL = part(new THREE.SphereGeometry(0.068, 14, 10), 0xffffff, { outline: 0.013 });
  eyeL.scale.set(1, 1, 0.65);
  eyeL.position.set(-0.088, 0.215, 0.212);
  const eyeR = part(new THREE.SphereGeometry(0.08, 14, 10), 0xffffff, { outline: 0.013 });
  eyeR.scale.set(1, 1, 0.65);
  eyeR.position.set(0.095, 0.23, 0.206);
  head.add(eyeL, eyeR);
  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), toon(COLORS.ink));
  pupilL.position.set(-0.088, 0.215, 0.246);
  const catchL = new THREE.Mesh(CATCHLIGHT_GEO, CATCHLIGHT_MAT);
  catchL.position.set(-0.01, 0.012, 0.026);
  pupilL.add(catchL);
  const pupilR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), toon(COLORS.ink));
  pupilR.position.set(0.095, 0.23, 0.248);
  const catchR = new THREE.Mesh(CATCHLIGHT_GEO, CATCHLIGHT_MAT);
  catchR.scale.setScalar(1.15);
  catchR.position.set(-0.012, 0.014, 0.033);
  pupilR.add(catchR);
  head.add(pupilL, pupilR);

  // Thin un-outlined eyebrows resting on forehead skin beneath the beanie cuff.
  const browL = new THREE.Group();
  browL.add(new THREE.Mesh(BROW_GEO, toon(COLORS.hair)));
  browL.position.set(-0.088, 0.305, 0.235);
  const browR = new THREE.Group();
  browR.add(new THREE.Mesh(BROW_GEO, toon(COLORS.hair)));
  browR.position.set(0.095, 0.322, 0.228);
  head.add(browL, browR);

  // Flush dark-ink cartoon mouth tangent to the lower skull.
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8), toon(0x3b2224));
  mouth.position.set(0.01, 0.095, 0.233);
  mouth.rotation.x = 0.42;
  mouth.scale.set(1.3, 0.43, 0.16);
  head.add(mouth);
  const teeth = new THREE.Mesh(TEETH_GEO, toon(0xffffff));
  teeth.scale.set(1, 0.85, 0.35);
  teeth.position.set(0.01, 0.118, 0.251);
  teeth.rotation.x = 0.42;
  teeth.visible = false;
  head.add(teeth);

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
  deadFace.add(xEye(-0.088, 0.215, 0.264, 0.92), xEye(0.095, 0.23, 0.266, 1.08));
  const tongue = part(new THREE.SphereGeometry(0.05, 10, 8), 0xff7a8a, { outline: 0.012 });
  tongue.scale.set(1, 1.5, 0.5);
  tongue.position.set(0.02, 0.05, 0.236);
  deadFace.add(tongue);
  deadFace.visible = false;
  head.add(deadFace);

  return { head, hat, eyeL, eyeR, pupilL, pupilR, browL, browR, mouth, teeth, deadFace };
}

/** One arm: short sleeve over a bare upper arm, elbow, mitten hand and thumb. */
function buildArm(torso: THREE.Group, side: number): ArmRig {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.22, 0.32, 0);
  torso.add(shoulder);
  // Short sleeve over a bare upper arm, so it reads as a t-shirt.
  shoulder.add(limb(0.24, 0.055, COLORS.skin));
  const sleeve = partCraft(SLEEVE_GEO, COLORS.shirt, 'cloth', { outline: 0.022 });
  shoulder.add(sleeve);
  const elbow = new THREE.Group();
  elbow.position.y = -0.22;
  shoulder.add(elbow);
  elbow.add(limb(0.22, 0.055, COLORS.skin));
  // Mitten hand with a thumb.
  const hand = part(HAND_GEO, COLORS.skin, { outline: 0.02 });
  hand.position.y = -0.24;
  hand.scale.set(0.85, 1.1, 1);
  elbow.add(hand);
  const thumb = part(THUMB_GEO, COLORS.skin, { outline: 0.012 });
  thumb.position.set(0, -0.215, 0.06);
  elbow.add(thumb);
  return { shoulder, elbow, thumb };
}

/** One leg: bare thigh with shorts leg, knee, striped sock and boot. */
function buildLeg(hips: THREE.Group, side: number): LegRig {
  const hip = new THREE.Group();
  hip.position.set(side * 0.1, 0, 0);
  hips.add(hip);
  hip.add(limb(0.26, 0.075, COLORS.skin));
  // Shorts legs, so the shorts aren't a skirt.
  const shortsLeg = partCraft(SHORTS_LEG_GEO, COLORS.shorts, 'cloth', { outline: 0.022 });
  hip.add(shortsLeg);
  const knee = new THREE.Group();
  knee.position.y = -0.24;
  hip.add(knee);
  knee.add(limb(0.2, 0.065, COLORS.sock));
  // A red stripe round the top of each sock, to match the beanie.
  const stripe = new THREE.Mesh(SOCK_STRIPE_GEO, toon(COLORS.beanie));
  stripe.position.y = -0.07;
  knee.add(stripe);
  const boot = makeBoot();
  boot.position.set(0, -0.21, 0.04);
  knee.add(boot);
  return { hip, knee, boot };
}

/** Progressive death-injury accessories, hidden until revealed one per death. */
function buildInjuries(head: THREE.Group, armL: ArmRig, armR: ArmRig, legL: LegRig): THREE.Object3D[] {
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
  patchCup.position.set(-0.092, 0.215, 0.275);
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
  return injuries;
}

/**
 * Gary: a cheerful hiker in a beanie, sized so his boots touch the bottom of the
 * 16 px physics circle. Faces +z (toward the camera) in his local frame.
 */
export function makeGary(): GaryRig {
  const root = new THREE.Group();
  const { body, hips } = buildLowerBody(root);
  const { torso, pack, mug } = buildTorso(hips);
  const { head, hat, eyeL, eyeR, pupilL, pupilR, browL, browR, mouth, teeth, deadFace } = buildHead(torso);
  const armL = buildArm(torso, -1);
  const armR = buildArm(torso, 1);
  const legL = buildLeg(hips, -1);
  const legR = buildLeg(hips, 1);
  const injuries = buildInjuries(head, armL, armR, legL);

  return {
    root,
    body,
    hips,
    torso,
    pack,
    head,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    thumbL: armL.thumb,
    elbowR: armR.elbow,
    hipL: legL.hip,
    hipR: legR.hip,
    kneeL: legL.knee,
    kneeR: legR.knee,
    eyeL,
    eyeR,
    pupilL,
    pupilR,
    browL,
    browR,
    mouth,
    teeth,
    mug,
    hat,
    bootL: legL.boot,
    bootR: legR.boot,
    deadFace,
    injuries,
  };
}

// A lost beanie is made again for every one he loses, so they all share these shapes (a new set per beanie
// stayed on the GPU after a restart).
const BEANIE_CAP_GEO = new THREE.SphereGeometry(0.26, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
const BEANIE_CUFF_GEO = new THREE.CylinderGeometry(0.262, 0.268, 0.07, 18, 1, true);
const BEANIE_STRIPE_GEO = new THREE.CylinderGeometry(0.224, 0.242, 0.028, 18, 1, true);
const BEANIE_POM_GEO = new THREE.IcosahedronGeometry(0.082, 1);

/** Gary's beanie, pom included. Origin at the bottom rim. Also used for the lost-beanie souvenir. */
export function makeBeanie(): THREE.Group {
  const g = new THREE.Group();
  // Tilt the crown inside an inner group so gary-view can keep animating hat.rotation.x freely.
  const crown = new THREE.Group();
  crown.position.set(0, 0.058, -0.02);
  crown.rotation.x = -0.25;
  g.add(crown);
  const cap = partCraft(BEANIE_CAP_GEO, COLORS.beanie, 'cloth');
  // Open hemisphere casts/receives shadow acne along its rim; let the skull cast Gary's head shadow.
  cap.castShadow = false;
  cap.receiveShadow = false;
  crown.add(cap);
  // Folded-up knit cuff with subtle cream accent band perched higher on the dome.
  const cuff = partCraft(BEANIE_CUFF_GEO, COLORS.beanieCuff, 'cloth', {
    outline: 0.022,
    side: THREE.DoubleSide,
  });
  cuff.position.y = 0.025;
  cuff.castShadow = false;
  cuff.receiveShadow = false;
  crown.add(cuff);
  const stripe = new THREE.Mesh(BEANIE_STRIPE_GEO, toonCraft(0xfff1dc, 'cloth', { side: THREE.DoubleSide }));
  stripe.position.y = 0.105;
  crown.add(stripe);
  const pom = part(BEANIE_POM_GEO, 0xffffff);
  pom.position.y = 0.27;
  pom.castShadow = false;
  pom.receiveShadow = false;
  crown.add(pom);
  return g;
}

/** One of Gary's boots, centred. Also used for the lost-boot souvenir. */
export function makeBoot(): THREE.Object3D {
  const g = new THREE.Group();
  // A rounded, chunky upper on a darker sole, with a couple of laces. Same size as the old box boot.
  const upper = part(BOOT_UPPER_GEO, COLORS.boot, { outline: 0.02 });
  upper.position.set(0, 0.008, 0.005);
  upper.scale.set(1, 0.72, 1);
  g.add(upper);
  const sole = part(BOOT_SOLE_GEO, COLORS.sole, { outline: 0.015 });
  sole.position.y = -0.04;
  g.add(sole);
  for (const z of [0.0, 0.045]) {
    const lace = new THREE.Mesh(LACE_GEO, toon(0xffffff));
    lace.position.set(0, 0.05, z);
    g.add(lace);
  }
  return g;
}

// Shared per-size star geometry: outline() caches its merged hull against this geometry too,
// so respawned goats reuse the same GPU buffers instead of leaking a fresh set per climb.
const starGeoCache = new Map<number, THREE.ExtrudeGeometry>();

function starGeometry(size: number) {
  let geo = starGeoCache.get(size);
  if (!geo) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? size * 0.45 : size;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
    geo.translate(0, 0, -0.02);
    starGeoCache.set(size, geo);
  }
  return geo;
}

/** A flat 5-point star, for cartoon daze. */
export function makeStar(size: number) {
  return outline(new THREE.Mesh(starGeometry(size), toon(0xffe14d, { emissive: 0x806000 })), 0.015);
}

import * as THREE from 'three';
import { outline, part, toon } from './materials';
import { cloneAsset, cloneRawAsset, type AssetId } from './assets';

// 3D models for characters, hazards, and props. Environment and prop functions
// clone preloaded CC0 glTF assets synchronously and fall back to primitives if
// an asset fails to load. Gary remains procedural until A2.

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

  const raw = cloneRawAsset('bear');
  if (raw) {
    const scale = 0.96;
    const rigWrap = new THREE.Group();
    rigWrap.scale.setScalar(scale);
    rigWrap.position.y = -0.56;
    body.add(rigWrap);

    const torso = raw.getObjectByName('torso');
    const headMesh = raw.getObjectByName('head');
    const legNames = ['legFL', 'legFR', 'legBL', 'legBR'];
    const legMeshes = legNames.map((n) => raw.getObjectByName(n));

    if (torso && headMesh && legMeshes.every(Boolean)) {
      const styleMesh = (obj: THREE.Object3D, thickness: number) => {
        obj.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || m.name === 'outline') return;
          m.castShadow = true;
          m.receiveShadow = true;
          outline(m, thickness / scale);
        });
      };

      styleMesh(torso, 0.026);
      rigWrap.add(torso);

      const head = new THREE.Group();
      head.position.copy(headMesh.position);
      headMesh.position.set(0, 0, 0);
      styleMesh(headMesh, 0.024);
      head.add(headMesh);
      rigWrap.add(head);

      // Expressive cartoon eyes mounted on the head so scared bulging reads clearly from side-on.
      const eyes: THREE.Mesh[] = [];
      for (const z of [-0.21, 0.05]) {
        const eye = part(new THREE.SphereGeometry(0.06, 10, 8), 0xffffff, { outline: 0.014 });
        eye.position.set(0.27, 0.11, z);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), toon(COLORS.ink));
        pupil.position.set(0.044, 0, z > 0 ? 0.012 : -0.012);
        eye.add(pupil);
        head.add(eye);
        eyes.push(eye);
      }

      const legs: THREE.Group[] = [];
      for (const lm of legMeshes) {
        const pivot = new THREE.Group();
        pivot.position.copy(lm!.position);
        lm!.position.set(0, 0, 0);
        styleMesh(lm!, 0.022);
        pivot.add(lm!);
        rigWrap.add(pivot);
        legs.push(pivot);
      }

      return { root, body, head, legs, eyes };
    }
  }

  // Primitive fallback if bear.glb failed to load.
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

/** A lumpy low-poly boulder matching its physics circle radius r (units). */
export function makeBoulder(r: number, god: boolean, variant = 0) {
  const group = new THREE.Group();
  // Rock_3 is chunky and nearly round (~1.1:1.2:1.0). fitRockToCircle centres it and sizes it to the physics circle.
  const model = cloneAsset('rock3', {
    radius: r * 1.06,
    scaleXYZ: [1.0, 1.08, 1.0],
    groundBase: false,
    outline: 0.032,
    tint: god ? 0x9aa4c2 : COLORS.rock,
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
    const mesh = part(facet(g), god ? 0x9aa0bd : COLORS.rock, { outline: 0.04, emissive: god ? 0x2a2410 : 0 });
    group.userData.reach = fitRockToCircle(mesh, r);
    group.add(mesh);
  }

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

const PINE_PALETTE = [0x2f7d44, 0x3b8c4a, 0x4b9944] as const;
const BIRCH_PALETTE = [0x67b344, 0x7ac24b] as const;

export function makeTree(scale: number, hue: number, kind: 'pine' | 'birch' | 'dead' = 'pine', variant = 0) {
  const pines: AssetId[] = ['pine1', 'pine2', 'pine3'];
  const assetId: AssetId = kind === 'birch' ? 'birch' : kind === 'dead' ? 'deadTree' : pines[variant % pines.length];
  const colorIdx = Math.abs(Math.floor(hue * 100) + variant);
  const materialOverrides: Record<string, { color?: number; emissive?: number }> | undefined =
    kind === 'pine'
      ? { Green: { color: PINE_PALETTE[colorIdx % PINE_PALETTE.length] } }
      : kind === 'birch'
        ? {
            Green: { color: BIRCH_PALETTE[colorIdx % BIRCH_PALETTE.length] },
            DarkGreen: { color: 0x4b8f38 },
          }
        : undefined;

  const model = cloneAsset(assetId, {
    height: (kind === 'dead' ? 2.6 : 3.0) * scale,
    baked: true,
    outline: 0.022,
    materialOverrides,
  });
  if (model) return model;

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

export function makeRock(scale: number, mossy = false, variant = 0) {
  // Rock_1 / Rock_Moss_1 are taller standing stones; widen them slightly so they read as grounded crags.
  const tall = variant % 3 === 0;
  const assetId: AssetId = mossy ? (tall ? 'rockMoss1' : 'rockMoss4') : tall ? 'rock1' : 'rock3';
  const model = cloneAsset(assetId, {
    height: (tall ? 0.72 : 0.92) * scale,
    scaleXYZ: tall ? [1.45, 1, 1.35] : [1, 1, 1],
    baked: true,
    outline: 0.022,
    materialOverrides: mossy ? { Green: { color: 0x5cad44 } } : undefined,
  });
  if (model) return model;

  const mesh = part(facet(new THREE.DodecahedronGeometry(0.5, 0)), COLORS.rock, { outline: 0.03 });
  mesh.scale.set(scale * 1.3, scale * 0.8, scale);
  mesh.position.y = scale * 0.25;
  const grp = new THREE.Group();
  grp.add(mesh);
  return grp;
}

export function makeBush(scale: number, berries = false) {
  const model = cloneAsset(berries ? 'bushBerries' : 'bush', {
    height: 0.85 * scale,
    baked: true,
    outline: 0.02,
    materialOverrides: {
      Green: { color: berries ? 0x3b8e46 : 0x4ca146 },
      Berry: { color: 0xe64545 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const s = part(new THREE.SphereGeometry(0.38 * scale, 10, 8), 0x4ca146, { outline: 0.02 });
  s.position.y = 0.3 * scale;
  g.add(s);
  return g;
}

export function makeGrassTuft(scale: number) {
  const model = cloneAsset('grass', {
    height: 0.42 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    materialOverrides: { Green: { color: 0x5cb844 } },
  });
  if (model) return model;
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.12 * scale, 0.35 * scale, 5), toon(0x5cb844));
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

export function makeStump(scale: number) {
  const model = cloneAsset('stump', {
    height: 0.55 * scale,
    baked: true,
    outline: 0.02,
  });
  if (model) return model;
  const g = new THREE.Group();
  const c = part(new THREE.CylinderGeometry(0.22 * scale, 0.28 * scale, 0.4 * scale, 8), COLORS.wood, { outline: 0.02 });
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

/** A stone shrine with a little miracle flame: what Gary builds when he witnesses a miracle. */
export function makeShrine() {
  const g = new THREE.Group();
  const model = cloneAsset('shrine', {
    height: 1.55,
    outline: 0.022,
  });
  if (model) {
    g.add(model);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 8), toon(0xffb732, { emissive: 0xff7a00 }));
    flame.position.y = 1.72;
    flame.name = 'flame';
    g.add(flame);
    return g;
  }

  // Primitive cairn fallback.
  const sizes = [0.42, 0.32, 0.22];
  let y = 0;
  sizes.forEach((s, i) => {
    const stone = part(new THREE.SphereGeometry(s, 10, 8), i % 2 ? 0x9b9186 : 0x837a70, { outline: 0.025 });
    stone.scale.set(1, 0.55, 0.9);
    stone.position.set(i % 2 ? 0.04 : -0.03, y + s * 0.5, 0);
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
  const model = cloneAsset('gravestone', {
    height: 0.92,
    outline: 0.02,
  });
  if (model) {
    model.rotation.z = (Math.random() - 0.5) * 0.22;
    return model;
  }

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

/** Sculpted faceted alpine peak with asymmetric shoulder ridge and crisp snow cap. */
export function makeMountain(radius: number, height: number, color: number, variant = 0) {
  const g = new THREE.Group();
  const rockMat = toon(color);
  const snowMat = toon(0xf1f7fc);
  const sides = 6 + (variant % 2);

  const addPeak = (r: number, h: number, ox: number, oz: number, rotY: number, snowRatio: number) => {
    const cone = new THREE.Mesh(facet(new THREE.ConeGeometry(r, h, sides)), rockMat);
    cone.position.set(ox, h / 2, oz);
    cone.rotation.y = rotY;
    g.add(cone);

    if (snowRatio > 0) {
      const capH = h * snowRatio;
      const cap = new THREE.Mesh(facet(new THREE.ConeGeometry(r * snowRatio * 1.03, capH, sides)), snowMat);
      cap.position.set(ox, h - capH / 2 + 0.05, oz);
      cap.rotation.y = rotY;
      g.add(cap);
    }
  };

  addPeak(radius, height, 0, 0, variant * 0.7, 0.28 + (variant % 3) * 0.04);
  const dir = variant % 2 === 0 ? 1 : -1;
  addPeak(radius * 0.68, height * 0.72, dir * radius * 0.42, -radius * 0.12, variant * 1.1 + 0.5, 0.22);
  if (variant % 3 === 0) {
    addPeak(radius * 0.55, height * 0.58, -dir * radius * 0.48, radius * 0.08, variant * 0.4 + 1.2, 0.18);
  }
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

/** Wooden signpost anchored in a KayKit carved stone base plaque. */
export function makeSign(text: string) {
  const g = new THREE.Group();
  const stoneBase = cloneAsset('plaque', { height: 0.24, scaleXYZ: [0.85, 1, 0.7], outline: 0.02 });
  if (stoneBase) {
    g.add(stoneBase);
  }
  const post = part(new THREE.BoxGeometry(0.16, 1.65, 0.16), COLORS.wood, { outline: 0.02 });
  post.position.y = 0.85;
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
  board.position.y = 1.55;
  board.castShadow = true;
  outline(board, 0.03);
  g.add(board);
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
    new THREE.MeshToonMaterial({ color: 0xe63946, side: THREE.DoubleSide }),
  );
  flag.position.set(0.05, 3, 0);
  group.add(flag);
  return { group, flag };
}

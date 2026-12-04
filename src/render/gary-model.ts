import * as THREE from 'three';
import { cloneRawAsset } from './assets';
import { outline, part, toon } from './materials';
import { COLORS as SHARED } from './models';

// Gary's model: clones the preloaded CC0 articulated Quaternius human rig (gary.glb) into the
// named GaryRig pivot hierarchy that gary-view.ts poses every frame and the ragdoll drives after
// death, with primitive fallbacks if the asset fails to load.

const COLORS = {
  skin: 0xffd3ab,
  shirt: 0xf6b93b,
  shirtTrim: 0xe8a82a,
  shorts: 0x3b6fd4,
  boot: 0x6e4526,
  bootSole: 0x472b17,
  sock: 0xfaf8f2,
  beanie: 0xe6483e,
  beanieCuff: 0xd13830,
  hair: 0x5c3b22,
  bandage: 0xf5efe2,
  ink: SHARED.ink,
};

/** Exact art-direction toon colours keyed by material name inside public/assets/quaternius/gary.glb. */
const GLB_MAT_COLORS: Record<string, number> = {
  Skin: COLORS.skin,
  Shirt: COLORS.shirt,
  ShirtTrim: COLORS.shirtTrim,
  Shorts: COLORS.shorts,
  Sock: COLORS.sock,
  Boot: COLORS.boot,
  BootSole: COLORS.bootSole,
  Hair: COLORS.hair,
};

/** Uniform visual scale applied inside Gary's body group so his face & silhouette read at z = 25. */
const RIG_SCALE = 1.2;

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
  // A capsule hanging down from its pivot (primitive fallback only).
  const g = new THREE.CapsuleGeometry(radius, len - radius * 2, 4, 10);
  g.translate(0, -len / 2, 0);
  return part(g, color, { outline: 0.025 });
}

/** Apply our exact storybook toon palette and crisp ink outlines to an articulated gary.glb part. */
function styleGaryPart(
  obj: THREE.Object3D,
  worldOutline: number,
  opts: { thinMats?: Record<string, number>; noOutlineMats?: Set<string> } = {},
) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === 'outline') return;
    const matNames = (m.userData.matNames as string[] | undefined) ?? [];
    const primary = matNames[0] ?? '';
    const hex = GLB_MAT_COLORS[primary];
    if (hex !== undefined) {
      m.material = toon(hex);
    }
    m.castShadow = true;
    m.receiveShadow = true;
    if (opts.noOutlineMats?.has(primary)) return;
    const thickness = opts.thinMats?.[primary] ?? worldOutline;
    if (thickness > 0) outline(m, thickness / RIG_SCALE);
  });
}

/**
 * Gary: a cheerful, scruffy hiker in a beanie, sized so his boots touch the bottom of the
 * 16 px physics circle. Faces +z (toward the camera) in his local frame.
 */
export function makeGary(): GaryRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Rendered a bit bigger than his physics circle so you can read his face.
  const scaler = new THREE.Group();
  scaler.scale.setScalar(RIG_SCALE);
  scaler.position.y = 0.05; // keeps his boots on the ground at 1.2x
  body.add(scaler);

  const raw = cloneRawAsset('gary');
  const partNames = [
    'hips',
    'torso',
    'head',
    'upperArmL',
    'foreArmL',
    'upperArmR',
    'foreArmR',
    'thighL',
    'shinL',
    'bootL',
    'thighR',
    'shinR',
    'bootR',
  ] as const;
  const glbParts = raw ? Object.fromEntries(partNames.map((n) => [n, raw.getObjectByName(n)])) : null;
  const useGlb = glbParts !== null && partNames.every((n) => glbParts[n] !== undefined);

  // Hips & Torso.
  const hips = new THREE.Group();
  hips.position.set(0, 0.12, 0);
  scaler.add(hips);

  const torso = new THREE.Group();
  torso.position.set(0, 0.1, 0);
  hips.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.48, 0);
  torso.add(head);

  if (useGlb) {
    const hipsMesh = glbParts.hips!;
    styleGaryPart(hipsMesh, 0.026);
    hips.add(hipsMesh);

    const torsoMesh = glbParts.torso!;
    styleGaryPart(torsoMesh, 0.028);
    torso.add(torsoMesh);

    const headMesh = glbParts.head!;
    // Slightly thinner outline on the scruffy hair spikes so individual tufts read cleanly.
    styleGaryPart(headMesh, 0.026, { thinMats: { Hair: 0.016 } });
    head.add(headMesh);
  } else {
    head.position.set(0, 0.5, 0);
    const shorts = part(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 12), COLORS.shorts);
    shorts.position.y = 0.02;
    hips.add(shorts);
    const chest = part(new THREE.CapsuleGeometry(0.19, 0.16, 4, 12), COLORS.shirt);
    chest.position.y = 0.17;
    chest.scale.set(1, 1, 0.85);
    torso.add(chest);
    const skull = part(new THREE.SphereGeometry(0.25, 20, 16), COLORS.skin);
    skull.position.y = 0.2;
    head.add(skull);
    const nose = part(new THREE.SphereGeometry(0.065, 10, 8), 0xffb98a, { outline: 0.015 });
    nose.position.set(0, 0.16, 0.25);
    head.add(nose);
  }

  // Face & signature knit beanie mounted on head pivot so expressions, souvenirs & X-eyes always work.
  const hat = makeBeanie();
  if (useGlb) {
    hat.position.set(0, 0.305, -0.02);
    hat.rotation.x = -0.14; // cocked slightly back so scruffy hair fringe peeks out in front
  } else {
    hat.position.y = 0.23;
  }
  head.add(hat);

  // Big mismatched cartoon eyes nestled over his sculpted eye sockets, flanking his nose.
  const eyeY = useGlb ? 0.26 : 0.25;
  const eyeZ = useGlb ? 0.165 : 0.2;
  const eyeL = part(new THREE.SphereGeometry(0.08, 12, 8), 0xffffff, { outline: 0.016 });
  eyeL.position.set(-0.092, eyeY, eyeZ);
  const eyeR = part(new THREE.SphereGeometry(0.094, 12, 8), 0xffffff, { outline: 0.016 });
  eyeR.position.set(0.098, eyeY + 0.018, eyeZ - 0.008);
  head.add(eyeL, eyeR);

  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), toon(COLORS.ink));
  pupilL.position.set(-0.092, eyeY, eyeZ + 0.068);
  const pupilR = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), toon(COLORS.ink));
  pupilR.position.set(0.098, eyeY + 0.018, eyeZ + 0.076);
  head.add(pupilL, pupilR);

  // Expressive wide delighted mouth (gary-view scales mouth.scale.y each frame).
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 6), toon(0x8a2b2b));
  mouth.position.set(0.01, useGlb ? 0.115 : 0.06, useGlb ? 0.172 : 0.22);
  mouth.scale.set(1.25, 0.5, useGlb ? 0.36 : 0.55);
  head.add(mouth);

  // Dead face: X eyes over the eyeballs and a tongue hanging out. Cartoon dead, not dead dead.
  const deadFace = new THREE.Group();
  const xEye = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.Group();
    const bar = new THREE.BoxGeometry(0.145 * s, 0.035, 0.02);
    const b1 = new THREE.Mesh(bar, toon(COLORS.ink));
    b1.rotation.z = Math.PI / 4;
    const b2 = new THREE.Mesh(bar, toon(COLORS.ink));
    b2.rotation.z = -Math.PI / 4;
    g.add(b1, b2);
    g.position.set(x, y, z);
    return g;
  };
  deadFace.add(xEye(-0.092, eyeY, eyeZ + 0.074, 1), xEye(0.098, eyeY + 0.018, eyeZ + 0.084, 1.2));
  const tongue = part(new THREE.SphereGeometry(0.048, 8, 6), 0xff7a8a, { outline: 0.012 });
  tongue.scale.set(1, 1.5, 0.5);
  tongue.position.set(0.025, useGlb ? 0.06 : 0.0, useGlb ? 0.195 : 0.24);
  deadFace.add(tongue);
  deadFace.visible = false;
  head.add(deadFace);

  // Arms.
  const mkArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (useGlb ? 0.205 : 0.22), useGlb ? 0.36 : 0.32, 0);
    torso.add(shoulder);
    const elbow = new THREE.Group();
    elbow.position.y = -0.22;
    shoulder.add(elbow);

    if (useGlb) {
      const upper = side < 0 ? glbParts.upperArmL! : glbParts.upperArmR!;
      styleGaryPart(upper, 0.022);
      shoulder.add(upper);

      const fore = side < 0 ? glbParts.foreArmL! : glbParts.foreArmR!;
      // Slightly lighter outline on forearms/hands so sculpted fingers stay crisp.
      styleGaryPart(fore, 0.015);
      elbow.add(fore);
    } else {
      shoulder.add(limb(0.24, 0.065, COLORS.shirt));
      elbow.add(limb(0.22, 0.055, COLORS.skin));
      const hand = part(new THREE.SphereGeometry(0.07, 10, 8), COLORS.skin, { outline: 0.02 });
      hand.position.y = -0.24;
      elbow.add(hand);
    }
    return { shoulder, elbow };
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);

  // Legs.
  const mkLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (useGlb ? 0.11 : 0.1), 0, 0);
    hips.add(hip);
    const knee = new THREE.Group();
    knee.position.y = -0.24;
    hip.add(knee);

    let boot: THREE.Object3D;
    if (useGlb) {
      const thigh = side < 0 ? glbParts.thighL! : glbParts.thighR!;
      styleGaryPart(thigh, 0.022, { thinMats: { Skin: 0.016 } });
      hip.add(thigh);

      const shin = side < 0 ? glbParts.shinL! : glbParts.shinR!;
      styleGaryPart(shin, 0.018);
      knee.add(shin);

      boot = side < 0 ? glbParts.bootL! : glbParts.bootR!;
      styleGaryPart(boot, 0.022);
      boot.position.set(0, -0.21, 0.035);
      knee.add(boot);
    } else {
      hip.add(limb(0.26, 0.075, COLORS.skin));
      knee.add(limb(0.2, 0.065, COLORS.sock));
      boot = makeBoot();
      boot.position.set(0, -0.21, 0.04);
      knee.add(boot);
    }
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
  const wrapBand = part(new THREE.TorusGeometry(useGlb ? 0.242 : 0.258, 0.048, 7, 18), COLORS.bandage, { outline: 0.02 });
  wrapBand.rotation.x = Math.PI / 2 + 0.16;
  const crossMat = toon(0xe0473c);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.028, 0.02), crossMat);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.088, 0.02), crossMat);
  const cross = new THREE.Group();
  cross.add(crossH, crossV);
  cross.position.set(-0.248, 0.01, 0.135);
  cross.rotation.y = -1.05;
  headBandage.add(wrapBand, cross);
  headBandage.position.set(0, useGlb ? 0.27 : 0.21, useGlb ? -0.01 : 0);
  head.add(headBandage);
  injuries.push(headBandage);

  // 2. Chunky foreground forearm cast (on camera-facing armL) with blue tape cuff.
  const cast = new THREE.Group();
  const castTube = part(new THREE.CylinderGeometry(0.092, 0.088, 0.2, 10), COLORS.bandage, { outline: 0.02 });
  const castTape = new THREE.Mesh(new THREE.CylinderGeometry(0.097, 0.097, 0.04, 10), toon(0x5da9e9));
  castTape.position.y = 0.04;
  cast.add(castTube, castTape);
  cast.position.set(0, -0.1, 0.01);
  armL.elbow.add(cast);
  injuries.push(cast);

  // 3. 3D pirate eyepatch + diagonal head strap over the camera-facing eye (eyeL at -x).
  const patch = new THREE.Group();
  const patchCup = part(new THREE.CylinderGeometry(0.094, 0.094, 0.044, 12), COLORS.ink, { outline: 0.015 });
  patchCup.rotation.x = Math.PI / 2;
  patchCup.position.set(-0.096, eyeY + 0.004, eyeZ + 0.088);
  patchCup.rotation.y = -0.35;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(useGlb ? 0.264 : 0.262, 0.018, 6, 18), toon(COLORS.ink));
  strap.position.set(0, useGlb ? 0.26 : 0.22, useGlb ? -0.015 : 0);
  strap.rotation.set(Math.PI / 2 - 0.26, 0.35, 0);
  patch.add(patchCup, strap);
  head.add(patch);
  injuries.push(patch);

  // 4. Sky-blue fiberglass leg cast with white cotton cuffs (contrasts strongly against white socks).
  const legCast = new THREE.Group();
  const legCastBody = part(new THREE.CylinderGeometry(0.096, 0.09, 0.19, 10), 0x6ec1e4, { outline: 0.02 });
  const cuffTop = part(new THREE.CylinderGeometry(0.102, 0.1, 0.038, 10), COLORS.bandage, { outline: 0.015 });
  cuffTop.position.y = 0.09;
  const cuffBot = part(new THREE.CylinderGeometry(0.096, 0.096, 0.035, 10), COLORS.bandage, { outline: 0.015 });
  cuffBot.position.y = -0.088;
  legCast.add(legCastBody, cuffTop, cuffBot);
  legCast.position.set(0, -0.095, 0);
  legL.knee.add(legCast);
  injuries.push(legCast);

  // 5. Chunky foam neck brace with dark Velcro strap.
  const brace = new THREE.Group();
  const foam = part(new THREE.CylinderGeometry(0.155, 0.188, 0.13, 12), 0xe9e3d2, { outline: 0.02 });
  const velcro = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.18, 0.038, 12), toon(0x4a6fa5));
  brace.add(foam, velcro);
  brace.position.set(0, useGlb ? 0.035 : 0.02, 0);
  head.add(brace);
  injuries.push(brace);

  // 6. High-contrast cartoon X-plaster on the camera-facing (-x) cheek.
  const plaster = new THREE.Group();
  const p1 = part(new THREE.BoxGeometry(0.145, 0.046, 0.018), COLORS.bandage, { outline: 0.014 });
  const p2 = part(new THREE.BoxGeometry(0.145, 0.046, 0.018), COLORS.bandage, { outline: 0.014 });
  p1.rotation.z = Math.PI / 4;
  p2.rotation.z = -Math.PI / 4;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, 0.022), toon(0xe67e66));
  plaster.add(p1, p2, pad);
  plaster.position.set(useGlb ? -0.19 : -0.205, useGlb ? 0.15 : 0.12, useGlb ? 0.142 : 0.175);
  plaster.rotation.y = -0.82;
  head.add(plaster);
  injuries.push(plaster);

  // 7. Second chunky forearm cast on the far arm (armR) so both arms end up in casts.
  const armCastR = new THREE.Group();
  const castRTube = part(new THREE.CylinderGeometry(0.092, 0.088, 0.2, 10), 0x6ec1e4, { outline: 0.02 });
  const castRCuff = part(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 10), COLORS.bandage, { outline: 0.014 });
  castRCuff.position.y = 0.085;
  armCastR.add(castRTube, castRCuff);
  armCastR.position.set(0, -0.1, 0.01);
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

/** Gary's knit beanie with folded ribbed cuff & pom-pom. Origin at the bottom rim. Also used for souvenirs. */
export function makeBeanie(): THREE.Group {
  const g = new THREE.Group();
  // Closed low-poly knit dome (no open rim shadow acne; head mesh casts Gary's shadow).
  const capGeo = new THREE.SphereGeometry(0.255, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
  capGeo.scale(1.0, 1.08, 1.06);
  const cap = part(capGeo, COLORS.beanie, { outline: 0.024 });
  cap.castShadow = false;
  cap.receiveShadow = false;
  g.add(cap);

  // Cozy folded knit brim cuff wrapping the bottom edge.
  const cuffGeo = new THREE.TorusGeometry(0.248, 0.044, 7, 16);
  cuffGeo.rotateX(Math.PI / 2);
  cuffGeo.scale(1.0, 1.15, 1.06);
  const cuff = part(cuffGeo, COLORS.beanieCuff, { outline: 0.02 });
  cuff.position.y = 0.018;
  cuff.castShadow = false;
  cuff.receiveShadow = false;
  g.add(cuff);

  // Warm-white faceted pom-pom on top.
  const pom = part(new THREE.IcosahedronGeometry(0.075, 1), COLORS.sock, { outline: 0.018 });
  pom.position.y = 0.295;
  pom.castShadow = false;
  pom.receiveShadow = false;
  g.add(pom);
  return g;
}

/** One of Gary's sculpted CC0 hiking boots, centred. Also used for the lost-boot souvenir. */
export function makeBoot(): THREE.Object3D {
  const raw = cloneRawAsset('gary');
  const boot = raw?.getObjectByName('bootR');
  if (boot) {
    styleGaryPart(boot, 0.022);
    return boot;
  }
  return part(new THREE.BoxGeometry(0.15, 0.1, 0.24), COLORS.boot, { outline: 0.02 });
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

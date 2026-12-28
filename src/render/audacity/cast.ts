import * as THREE from 'three';
import { Studio, rect, ellipse, line, ivory, navy, light, brass, label, glow } from './studio';
import type { AudacityRun } from '../../sim/audacity';
import { toonRamp } from '../materials';

/** The close-up rig supplies articulated eyes and props over the same sculpt. */
export function buildAuditorBody(studio: Studio, paintedFace = true) {
  const coat = 0x22365b,
    ink = 0x171933;
  const wings = [-1, 1].map((s) => {
    const wing = new THREE.Group();
    wing.position.set(0.56 * s, 0.13, -0.34);
    const feathers = new Studio(wing, studio.cleanup);
    for (let i = 0; i < 4; i++) {
      const x = s * (26 - i * 4),
        y = -16 + i * 10,
        w = 70 - i * 11;
      feathers.solid(x, y, -0.06 * i, w, 19, 0.27, ink, s * (0.58 - 0.19 * i), 'orb');
      feathers.solid(x, y, 0.06 - 0.06 * i, w - 4, 15, 0.27, 0xfff4dd, s * (0.58 - 0.19 * i), 'orb');
    }
    feathers.flush();
    studio.root.add(wing);
    return wing;
  });
  studio.solid(0, 12, 0, 73, 78, 1.33, ink, 0, 'orb');
  studio.solid(0, 11, 0.07, 69, 75, 1.3, coat, 0, 'orb');
  for (const s of [-1, 1]) {
    studio.solid(s * 14, 47, 0.1, 23, 15, 0.54, ink, -s * 0.17, 'orb');
    studio.solid(s * 29, 1, 0.25, 23, 38, 0.49, coat, s * 0.46, 'orb');
    studio.solid(s * 32, -9, 0.35, 24, 7, 0.46, 0xffbf4d, s * 0.27, 'orb');
  }
  studio.panel(
    'lapels',
    0,
    12,
    0.76,
    50,
    56,
    (c) => {
      for (const s of [-1, 1]) {
        line(c, '#6981ac', 8, 25 + s * 15, 5, 25 + s * 10, 17, 25 + s * 15, 18, 25, 37);
        for (const y of [35, 44]) ellipse(c, light, 25 + s * 9, y, 2.6);
      }
      rect(c, ivory, 17, 7, 16, 12);
      rect(c, '#d94239', 21, 11, 8, 16, 3);
    },
    3,
  );
  const head = new THREE.Group();
  head.position.set(0, 1, 0);
  studio.root.add(head);
  const face = new Studio(head, studio.cleanup);
  face.solid(0, 0, 0.09, 63, 58, 1.2, ink, 0, 'orb');
  face.solid(0, 2, 0.17, 59, 52, 1.23, 0xffc091, 0, 'orb');
  for (const s of [-1, 1]) face.solid(s * 29, 5, 0.33, 11, 15, 0.41, 0xf6af88, 0, 'orb');
  face.solid(-2, -19, 0.32, 63, 24, 1.07, ink, 0.11, 'orb');
  face.solid(-6, -23, 0.65, 44, 12, 0.43, 0x454569, 0.18, 'orb');
  face.solid(2, -39, 0, 52, 16, 0.72, 0xffc046, 0.19, 'ring');
  if (paintedFace) face.panel(
    'spectacles',
    0,
    5,
    0.82,
    62,
    46,
    (c) => {
      line(c, navy, 3, 23, 20, 39, 20);
      for (const s of [-1, 1]) {
        const x = 31 + s * 13;
        ellipse(c, navy, x, 22, 13, 10);
        ellipse(c, brass, x, 22, 12, 9);
        ellipse(c, ivory, x, 22, 10, 7);
        ellipse(c, '#28203a', x - 2, 23, 4, 6);
        line(c, '#251b32', 5, x - s * 9, 14, x + s * 10, 7);
      }
      ellipse(c, '#d38160', 31, 28, 5, 4);
      line(c, navy, 2.5, 23, 37, 27, 35, 38, 35);
    },
    4,
  );
  face.flush();
  return { head, wings };
}

export function auditor(studio: Studio, stamp: THREE.Group) {
  const { head, wings } = buildAuditorBody(studio);
  const board = studio.panel(
    'board',
    -43,
    6,
    0.86,
    38,
    50,
    (c) => {
      rect(c, '#29192c', 0, 0, 38, 50, 4);
      rect(c, '#995032', 2, 2, 34, 46, 3);
      rect(c, ivory, 5, 6, 28, 39);
      rect(c, brass, 11, 2, 16, 8, 3);
      for (let y = 15; y < 36; y += 6) line(c, '#807585', 2, 9, y, 29, y);
      ellipse(c, '#cb403e', 25, 36, 6);
    },
    3,
  );
  studio.solid(-30, 17, 0.92, 13, 17, 0.28, 0xfff3d6, 0, 'orb');
  const pencil = studio.panel(
    'pencil',
    -34,
    -5,
    1.16,
    7,
    32,
    (c) => {
      rect(c, brass, 0, 0, 7, 26);
      rect(c, '#f77c7c', 0, 0, 7, 6);
      line(c, navy, 3, 3, 26, 3, 32);
    },
    3,
  );
  const watch = studio.panel(
    'watch',
    -32,
    17,
    1.09,
    15,
    15,
    (c) => {
      ellipse(c, brass, 7, 7, 7);
      ellipse(c, ivory, 7, 7, 5);
      line(c, navy, 1, 4, 6, 7, 7, 8, 3);
    },
    3,
  );
  const hand = new Studio(stamp, studio.cleanup);
  hand.solid(0, -31, 0.05, 36, 19, 0.5, 0x853638, 0, 'orb');
  hand.solid(-6, -21, 0.35, 27, 18, 0.5, 0xfff2d6, 0, 'orb');
  hand.solid(0, -8, 0, 57, 8, 0.87, 0xe9ab45);
  hand.panel(
    'ink',
    0,
    0,
    0.51,
    56,
    15,
    (c) => {
      rect(c, '#942435', 0, 0, 56, 15);
      label(c, 'VOID', 28, 8, 13, ivory);
    },
    3,
  );
  hand.flush();
  studio.flush();
  return (a: Pick<AudacityRun['auditor'], 'frozen' | 'mode'>, t: number) => {
    const time = a.frozen ? 0 : t;
    wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * Math.sin(time * (a.mode === 'dazed' ? 26 : 13)) * 0.35));
    head.rotation.z = a.mode === 'inspect' ? 0.25 : Math.sin(time * 2) * 0.08;
    head.rotation.y = a.mode === 'onBreak' ? 0 : Math.sin(time * 1.6) * 0.16;
    const writing = a.mode === 'inspect';
    pencil.visible = writing;
    pencil.rotation.z = -0.63 + Math.sin(time * 23) * 0.14;
    pencil.position.x = -0.82 + 0.12 * Math.sin(time * 12);
    watch.visible = !writing;
    if (a.mode === 'hover' && time % 8 > 6.9) head.rotation.z = 0.35;
    board.rotation.z = 0.2 + Math.sin(time * (a.mode === 'inspect' ? 19 : 3)) * 0.1;
    stamp.visible = a.mode !== 'onBreak';
  };
}

const SUN_INK = new THREE.MeshBasicMaterial({ color: 0x1a1c28, side: THREE.BackSide });
const SUN_CORE_MAT = new THREE.MeshToonMaterial({
  color: 0xffd547,
  gradientMap: toonRamp,
  emissive: 0xff8a14,
  emissiveIntensity: 0.34,
});
const SUN_RAY_OUTER_MAT = new THREE.MeshToonMaterial({
  color: 0xffb624,
  gradientMap: toonRamp,
  emissive: 0xa64d08,
  emissiveIntensity: 0.28,
});
const SUN_RAY_INNER_MAT = new THREE.MeshToonMaterial({
  color: 0xfff08a,
  gradientMap: toonRamp,
  emissive: 0xc97b10,
  emissiveIntensity: 0.22,
});
const SUN_HAND_MAT = new THREE.MeshToonMaterial({
  color: 0xffe26a,
  gradientMap: toonRamp,
  emissive: 0xb8640a,
  emissiveIntensity: 0.25,
});
const SUN_EYE_WHITE_MAT = new THREE.MeshBasicMaterial({ color: 0xfffdf6 });
const SUN_EYE_DARK_MAT = new THREE.MeshBasicMaterial({ color: 0x1b1930 });
const SUN_TONGUE_MAT = new THREE.MeshBasicMaterial({ color: 0xf46d68 });
const SUN_SWEAT_MAT = new THREE.MeshToonMaterial({
  color: 0x6ce0ff,
  gradientMap: toonRamp,
  emissive: 0x1b7ca8,
  emissiveIntensity: 0.25,
});
const SUN_SHADE_MAT = new THREE.MeshBasicMaterial({ color: 0x151829 });
const SUN_SHADE_SHINE_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
const SUN_HIGHLIGHT_MAT = new THREE.MeshBasicMaterial({
  color: 0xfffce0,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});

const HERO_SPHERE_GEO = new THREE.SphereGeometry(1, 24, 18);
const RAY_OUTER_GEO = new THREE.ConeGeometry(0.42, 1.08, 8);
const RAY_INNER_GEO = new THREE.ConeGeometry(0.28, 0.72, 7);
const SMILE_ARC_GEO = new THREE.TorusGeometry(0.46, 0.085, 8, 18, Math.PI);
const EYE_ARC_GEO = new THREE.TorusGeometry(0.28, 0.075, 6, 14, Math.PI);
const BROW_GEO = new THREE.CapsuleGeometry(0.065, 0.34, 4, 8);
const BOX_UNIT_GEO = new THREE.BoxGeometry(1, 1, 1);

function inked(geo: THREE.BufferGeometry, mat: THREE.Material, sx: number, sy: number, sz: number, pad = 0.08) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  const o = new THREE.Mesh(geo, SUN_INK);
  o.scale.set(sx + pad, sy + pad, sz + pad);
  g.add(m, o);
  return g;
}

export interface NervousSunRig {
  joints: {
    outerRays: THREE.Group; innerRays: THREE.Group; body: THREE.Group;
    happyEyes: THREE.Group; openEyes: THREE.Group; nervousMouth: THREE.Group;
    panicMouth: THREE.Group; happyMouth: THREE.Group; sweat: THREE.Group;
    brows: THREE.Mesh[]; blushMat: THREE.MeshBasicMaterial;
    pupils: { group: THREE.Group; white: THREE.Group; baseX: number }[];
    handL: THREE.Group; handR: THREE.Group;
  };
  update: (
    sun: Pick<AudacityRun['sun'], 'mode' | 'porchPhase' | 'x' | 'y' | 'pinKind' | 'cloudIntegrity' | 'boopCount' | 'frozen'>,
    garyX: number,
    garyY: number,
    t: number,
    reducedMotion: boolean,
  ) => void;
}

/**
 * Cohesive sculpted 3D toon Nervous Sun hero rig:
 * - Warm glowing cel-shaded 3D sphere with crisp BackSide ink shell + compact soft corona
 * - Dual counter-rotating rings of chunky 3D toon sunbeam petals
 * - Unified 3D cartoon facial rig (tracking pupils, catchlights, pivoting brows, blush, 4 mouths, shades)
 * - Floating golden 3D mitten-hands that clutch its cloud, shield its face, cheer, and wipe its brow at the finale!
 */
export function buildNervousSunHero(studio: Studio, root: THREE.Group, cloud: THREE.Group): NervousSunRig {
  // Compact additive solar halo behind the 3D sphere.
  const aura = studio.panel('corona', 0, 0, -1.25, 250, 250, (c) => {
    glow(c, 125, 125, 125, '#ffb535c8');
    glow(c, 125, 125, 82, '#ffec7388');
  });
  aura.material.transparent = true;
  aura.material.depthWrite = false;
  aura.material.alphaTest = 0.01;
  aura.material.blending = THREE.AdditiveBlending;

  // Sculpted 3D core orb with crisp ink outline & soft warm glossy top-left highlight.
  const body = new THREE.Group();
  const core = inked(HERO_SPHERE_GEO, SUN_CORE_MAT, 1.92, 1.92, 1.48, 0.13);
  const sheen = new THREE.Mesh(HERO_SPHERE_GEO, SUN_HIGHLIGHT_MAT);
  sheen.scale.set(0.55, 0.28, 0.12);
  sheen.position.set(-0.78, 0.96, 1.18);
  sheen.rotation.z = 0.52;
  body.add(core, sheen);
  root.add(body);

  // Dual counter-rotating 3D sculpted sunbeam rings.
  const outerRays = new THREE.Group();
  outerRays.position.z = -0.18;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.z = a;
    const petal = inked(RAY_OUTER_GEO, SUN_RAY_OUTER_MAT, 1, 1, 0.56, 0.09);
    petal.position.y = 2.26;
    pivot.add(petal);
    outerRays.add(pivot);
  }
  const innerRays = new THREE.Group();
  innerRays.position.z = -0.34;
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.z = a;
    const petal = inked(RAY_INNER_GEO, SUN_RAY_INNER_MAT, 1, 1, 0.48, 0.08);
    petal.position.y = 2.12;
    pivot.add(petal);
    innerRays.add(pivot);
  }
  root.add(outerRays, innerRays);

  // Unified 3D cartoon facial rig seated cleanly on the front hemisphere.
  const face = new THREE.Group();
  face.position.set(0, 0.06, 1.44);
  body.add(face);

  // Open expressive eyes with Gary-tracking pupils & glossy catchlights.
  const openEyes = new THREE.Group();
  const pupils: { group: THREE.Group; white: THREE.Group; baseX: number }[] = [];
  for (const sx of [-0.62, 0.62]) {
    const white = inked(HERO_SPHERE_GEO, SUN_EYE_WHITE_MAT, 0.36, 0.44, 0.16, 0.065);
    white.position.set(sx, 0.3, 0.02);
    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(sx, 0.28, 0.18);
    const pupil = new THREE.Mesh(HERO_SPHERE_GEO, SUN_EYE_DARK_MAT);
    pupil.scale.set(0.16, 0.2, 0.08);
    const catchlight = new THREE.Mesh(HERO_SPHERE_GEO, SUN_EYE_WHITE_MAT);
    catchlight.scale.set(0.065, 0.065, 0.05);
    catchlight.position.set(-0.05, 0.07, 0.06);
    pupilGroup.add(pupil, catchlight);
    openEyes.add(white, pupilGroup);
    pupils.push({ group: pupilGroup, white, baseX: sx });
  }
  face.add(openEyes);

  // Happy beaming `^ ^` eyes for the Front Porch finale!
  const happyEyes = new THREE.Group();
  for (const sx of [-0.62, 0.62]) {
    const arc = new THREE.Mesh(EYE_ARC_GEO, SUN_EYE_DARK_MAT);
    arc.position.set(sx, 0.22, 0.14);
    happyEyes.add(arc);
  }
  happyEyes.visible = false;
  face.add(happyEyes);

  // Dazed `X X` eyes when bonked by Sky Boulder.
  const dazedEyes = new THREE.Group();
  for (const sx of [-0.62, 0.62]) {
    for (const rz of [0.75, -0.75]) {
      const bar = new THREE.Mesh(BOX_UNIT_GEO, SUN_EYE_DARK_MAT);
      bar.scale.set(0.48, 0.12, 0.08);
      bar.position.set(sx, 0.3, 0.14);
      bar.rotation.z = rz;
      dazedEyes.add(bar);
    }
  }
  dazedEyes.visible = false;
  face.add(dazedEyes);

  // Pivoting 3D eyebrows.
  const brows: THREE.Mesh[] = [];
  for (const sx of [-0.62, 0.62]) {
    const brow = new THREE.Mesh(BROW_GEO, SUN_EYE_DARK_MAT);
    brow.rotation.z = Math.PI * 0.5;
    brow.position.set(sx, 0.86, 0.14);
    face.add(brow);
    brows.push(brow);
  }

  // Rosy 3D cheeks (owned material so blush color/opacity intensifies smoothly).
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xff7b66,
    transparent: true,
    opacity: 0.55,
  });
  studio.cleanup(() => blushMat.dispose());
  const cheeks: THREE.Mesh[] = [];
  for (const sx of [-1.02, 1.02]) {
    const ch = new THREE.Mesh(HERO_SPHERE_GEO, blushMat);
    ch.scale.set(0.32, 0.17, 0.08);
    ch.position.set(sx, -0.14, 0.06);
    face.add(ch);
    cheeks.push(ch);
  }

  // 3 clean 3D mouth states: nervous squiggle, wide panicked O + tongue, beaming cartoon grin.
  const nervousMouth = new THREE.Group();
  const nBar = new THREE.Mesh(BROW_GEO, SUN_EYE_DARK_MAT);
  nBar.rotation.z = Math.PI * 0.5 + 0.08;
  nBar.scale.set(0.85, 1.15, 0.85);
  nBar.position.set(0, -0.42, 0.14);
  nervousMouth.add(nBar);
  face.add(nervousMouth);

  const panicMouth = new THREE.Group();
  const oOuter = new THREE.Mesh(HERO_SPHERE_GEO, SUN_EYE_DARK_MAT);
  oOuter.scale.set(0.3, 0.38, 0.1);
  oOuter.position.set(0, -0.46, 0.12);
  const tongue = new THREE.Mesh(HERO_SPHERE_GEO, SUN_TONGUE_MAT);
  tongue.scale.set(0.19, 0.14, 0.09);
  tongue.position.set(0, -0.62, 0.18);
  panicMouth.add(oOuter, tongue);
  panicMouth.visible = false;
  face.add(panicMouth);

  const happyMouth = new THREE.Group();
  const grin = new THREE.Mesh(SMILE_ARC_GEO, SUN_EYE_DARK_MAT);
  grin.rotation.z = Math.PI;
  grin.position.set(0, -0.26, 0.14);
  happyMouth.add(grin);
  happyMouth.visible = false;
  face.add(happyMouth);

  // Glossy 3D sweat drop on upper-right temple.
  const sweat = inked(RAY_INNER_GEO, SUN_SWEAT_MAT, 0.72, 0.72, 0.45, 0.06);
  sweat.position.set(1.26, 0.92, 0.12);
  sweat.rotation.z = -0.22;
  sweat.visible = false;
  face.add(sweat);

  // Cool finale sunglasses (drop onto face on 2x Cosmic Dunk / 3x Super-Boop!).
  const shades = new THREE.Group();
  shades.position.set(0, 0.3, 0.28);
  for (const sx of [-0.62, 0.62]) {
    const lens = new THREE.Mesh(BOX_UNIT_GEO, SUN_SHADE_MAT);
    lens.scale.set(0.82, 0.5, 0.1);
    lens.position.set(sx, 0, 0);
    const shine = new THREE.Mesh(BOX_UNIT_GEO, SUN_SHADE_SHINE_MAT);
    shine.scale.set(0.11, 0.38, 0.04);
    shine.position.set(sx - 0.18, 0.02, 0.06);
    shine.rotation.z = -0.45;
    shades.add(lens, shine);
  }
  const bridge = new THREE.Mesh(BOX_UNIT_GEO, SUN_SHADE_MAT);
  bridge.scale.set(0.5, 0.12, 0.1);
  bridge.position.set(0, 0.12, 0);
  shades.add(bridge);
  shades.visible = false;
  face.add(shades);

  // Cute 3D floating golden mitten-hands with thumbs!
  const makeHand = (side: -1 | 1) => {
    const hg = new THREE.Group();
    const palm = inked(HERO_SPHERE_GEO, SUN_HAND_MAT, 0.38, 0.42, 0.28, 0.075);
    const thumb = inked(HERO_SPHERE_GEO, SUN_HAND_MAT, 0.18, 0.22, 0.18, 0.06);
    thumb.position.set(-side * 0.32, 0.1, 0.04);
    thumb.rotation.z = side * 0.55;
    hg.add(palm, thumb);
    return hg;
  };
  const handL = makeHand(-1);
  const handR = makeHand(1);
  root.add(handL, handR);

  // Add subtle fingers gripping top of cloud when cloud is intact (parented to cloud so it scales cleanly).
  void cloud;

  return {
    joints: { outerRays, innerRays, body, happyEyes, openEyes, nervousMouth, panicMouth,
      happyMouth, sweat, brows, blushMat, pupils, handL, handR },
    update(s, garyX, garyY, t, reducedMotion) {
      const mT = reducedMotion ? 0 : t;
      const isPorch = s.mode === 'porch';
      const isBrace = isPorch && s.porchPhase === 'brace';
      const isBlush = isPorch && s.porchPhase === 'blush';
      const isBeaming =
        isPorch && (s.porchPhase === 'beaming' || s.porchPhase === 'caseClosed' || s.porchPhase === 'moonSpot');
      const isMoonSpot = isPorch && s.porchPhase === 'moonSpot';
      const isDazed = s.mode === 'pinned' && s.pinKind === 'boulder';
      const isEmbarrassed = (s.mode === 'pinned' && s.pinKind === 'gust') || isBlush;
      const isPanic =
        s.mode === 'flinch' ||
        s.mode === 'flee' ||
        s.mode === 'hiding' ||
        isBrace ||
        isBlush ||
        (s.mode === 'pinned' && !isDazed);

      // Elastic squash-and-stretch on flinch, blush high-five, or joyful beaming!
      let sx = 1;
      let sy = 1;
      if (!reducedMotion) {
        if (s.mode === 'flinch' || isBrace) {
          sx = 1 + 0.06 * Math.sin(mT * 32);
          sy = 1 / sx;
        } else if (isBlush) {
          sx = 1 + 0.12 * Math.sin(mT * 24);
          sy = 1 / sx;
        } else if (isBeaming) {
          const bounce = 1 + 0.04 * Math.sin(mT * 5.2);
          sx = bounce;
          sy = 1 / bounce;
        }
      }
      body.scale.set(sx, sy, 1);

      // Counter-rotating 3D sunbeam rings with expressive flare!
      const raySpeed = s.frozen ? 0 : s.mode === 'flee' ? 1.8 : isBeaming ? 0.65 : 0.28;
      outerRays.rotation.z = mT * raySpeed;
      innerRays.rotation.z = -mT * raySpeed * 0.72;
      const flare = s.mode === 'flinch' ? 1.08 : isBeaming ? 1.06 + 0.04 * Math.sin(mT * 6) : 1.0;
      outerRays.scale.setScalar(flare);
      innerRays.scale.setScalar(flare);
      aura.rotation.z = mT * 0.18;

      // Facial state switches.
      openEyes.visible = !isDazed && !isBeaming;
      happyEyes.visible = isBeaming;
      dazedEyes.visible = isDazed;
      nervousMouth.visible = !isPanic && !isDazed && !isBeaming;
      panicMouth.visible = isPanic && !isBeaming;
      happyMouth.visible = isBeaming;
      sweat.visible = s.mode === 'flinch' || s.mode === 'flee' || isBrace;
      if (sweat.visible) {
        sweat.position.y = 0.92 - (mT * 1.4 % 0.22);
      }

      // Cool finale shades drop down once the Sun beams (or immediately on 2x+ Cosmic Dunk / Super-Boop)!
      shades.visible = isPorch && (isBeaming || s.boopCount >= 2);

      // Eyes track Gary during chase, or look up-right at the rising Moon during moonSpot!
      const blink = !s.frozen && !isBeaming && mT % 3.7 > 3.57 ? 0.12 : 1;
      const lookX = isMoonSpot ? 0.13 : THREE.MathUtils.clamp((garyX - s.x) / 1400, -0.13, 0.13);
      const lookY = isMoonSpot ? 0.14 : THREE.MathUtils.clamp((s.y - garyY) / 1400, -0.1, 0.1);
      for (const { group, white, baseX } of pupils) {
        group.position.x = baseX + lookX;
        group.position.y = 0.28 + lookY;
        group.scale.y = blink;
        white.scale.y = blink;
      }

      // Pivoting eyebrows.
      const browTilt = isBeaming ? -0.12 : isPanic ? 0.42 : 0.18;
      const browY = isBlush ? 1.02 : isBeaming ? 0.94 : 0.86;
      brows[0].rotation.z = Math.PI * 0.5 + browTilt;
      brows[1].rotation.z = Math.PI * 0.5 - browTilt;
      brows[0].position.y = browY;
      brows[1].position.y = browY;

      // Rosy blush intensity.
      blushMat.color.setHex(isEmbarrassed ? 0xff4f7b : isBeaming ? 0xff6e7a : 0xff8a65);
      blushMat.opacity = isEmbarrassed ? 0.92 : isBeaming ? 0.78 : 0.48;
      const chScale = isEmbarrassed ? 1.35 : isBeaming ? 1.18 : 1.0;
      for (const ch of cheeks) ch.scale.set(0.32 * chScale, 0.17 * chScale, 0.08);

      // Expressive 3D floating golden mitten-hands!
      if (s.cloudIntegrity > 0.2 && !isPorch) {
        // Clutching the top edge of the Shyness Cloud while peeking over it!
        const bob = Math.sin(mT * 4) * 0.06;
        handL.position.set(-1.32, -0.58 + bob, 1.95);
        handR.position.set(0.92, -0.58 - bob, 1.95);
        handL.rotation.z = 0.35;
        handR.rotation.z = -0.35;
      } else if (isBrace) {
        // Trembling hands up near cheeks bracing for Gary's high-five!
        const shiver = Math.sin(mT * 28) * 0.08;
        handL.position.set(-1.38 + shiver, -0.1, 1.75);
        handR.position.set(1.38 - shiver, -0.1, 1.75);
        handL.rotation.z = -0.55;
        handR.rotation.z = 0.55;
      } else if (isMoonSpot) {
        // Left hand relaxed, right hand wiping brow in comical relief!
        handL.position.set(-2.1, -0.45, 0.9);
        handR.position.set(0.75 + Math.sin(mT * 5) * 0.28, 1.28, 1.85);
        handL.rotation.z = 0.3;
        handR.rotation.z = 0.85 + Math.sin(mT * 5) * 0.2;
      } else if (isBeaming || isBlush) {
        // Joyful cheering waves!
        const wave = Math.sin(mT * 8) * 0.32;
        handL.position.set(-2.15, 0.55 + Math.sin(mT * 6) * 0.2, 1.0);
        handR.position.set(2.15, 0.55 - Math.sin(mT * 6) * 0.2, 1.0);
        handL.rotation.z = -0.6 + wave;
        handR.rotation.z = 0.6 - wave;
      } else {
        // Nervous hovering flutter beside body.
        const flutter = Math.sin(mT * 5.5) * 0.16;
        handL.position.set(-2.08, -0.35 + flutter, 0.9);
        handR.position.set(2.08, -0.35 - flutter, 0.9);
        handL.rotation.z = 0.25;
        handR.rotation.z = -0.25;
      }
    },
  };
}

// ------------------------------------------------------------------ Finale Crescent Moon Hero Rig

const MOON_BODY_MAT = new THREE.MeshToonMaterial({
  color: 0xfbf7e6,
  gradientMap: toonRamp,
  emissive: 0x7a8ec4,
  emissiveIntensity: 0.28,
});
const MOON_CRATER_DISH_MAT = new THREE.MeshToonMaterial({
  color: 0xd0d4e6,
  gradientMap: toonRamp,
  emissive: 0x4b5882,
  emissiveIntensity: 0.14,
});
const MOON_CRATER_RIM_MAT = new THREE.MeshBasicMaterial({
  color: 0xfffef4,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
});
const MOON_INK_SOLID_MAT = new THREE.MeshBasicMaterial({ color: 0x1a1c28 });
const MOON_STAR_GOLD_MAT = new THREE.MeshToonMaterial({
  color: 0xffe46b,
  gradientMap: toonRamp,
  emissive: 0xb8760c,
  emissiveIntensity: 0.38,
});
const MOON_STAR_PEARL_MAT = new THREE.MeshToonMaterial({
  color: 0xf5f8ff,
  gradientMap: toonRamp,
  emissive: 0x84a8ff,
  emissiveIntensity: 0.36,
});
const MOON_SHEEN_MAT = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.52,
  depthWrite: false,
});
const MOON_SWEAT_GLOSS_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
const MOON_CRATER_DISC_GEO = new THREE.CylinderGeometry(1, 1, 0.12, 20);
const MOON_SMILE_GEO = new THREE.TorusGeometry(0.24, 0.055, 6, 14, Math.PI);
const MOON_SLEEPY_EYE_GEO = new THREE.TorusGeometry(0.26, 0.06, 6, 14, Math.PI);

/** Exact circle-circle intersection crescent + exact Minkowski offset contour (zero blunt ends or centroid skew). */
function buildCrescentGeometries(): { body: THREE.ExtrudeGeometry; ink: THREE.ExtrudeGeometry } {
  const r1 = 2.3;
  const r2 = 2.03;
  const d = 1.02;
  const cx = -0.58; // shifts crescent visual mass neatly onto local origin
  const xi = (r2 * r2 - r1 * r1 - d * d) / (2 * d);
  const yi = Math.sqrt(Math.max(0.01, r1 * r1 - xi * xi));

  const aBot = Math.atan2(-yi, xi);
  const aTop = Math.atan2(yi, xi);
  const bTop = Math.atan2(yi, xi + d);
  const bBot = Math.atan2(-yi, xi + d);

  const sampleArc = (
    shape: THREE.Shape,
    ox: number,
    oy: number,
    radius: number,
    start: number,
    end: number,
    steps: number,
    moveFirst: boolean,
  ) => {
    for (let i = 0; i <= steps; i++) {
      if (!moveFirst && i === 0) continue;
      const a = start + ((end - start) * i) / steps;
      const px = ox + Math.cos(a) * radius;
      const py = oy + Math.sin(a) * radius;
      if (moveFirst && i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
  };

  // Main pearlescent crescent: exact circle-circle intersection arcs with soft rounded pillow bevel.
  const bodyShape = new THREE.Shape();
  sampleArc(bodyShape, cx, 0, r1, aBot, aTop, 48, true);
  sampleArc(bodyShape, cx - d, 0, r2, bTop, bBot, 42, false);
  bodyShape.closePath();

  const body = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  body.translate(0, 0, -0.23);

  // Exact Minkowski offset contour (0.04 bevel + 0.13 uniform dark-ink rim around outer curve, inner hollow & both horns).
  const pad = 0.17;
  const inkShape = new THREE.Shape();
  sampleArc(inkShape, cx, 0, r1 + pad, aBot, aTop, 48, true);
  sampleArc(inkShape, cx + xi, yi, pad, aTop, bTop + Math.PI, 12, false);
  sampleArc(inkShape, cx - d, 0, r2 - pad, bTop, bBot, 42, false);
  sampleArc(inkShape, cx + xi, -yi, pad, bBot + Math.PI, aBot + Math.PI * 2, 12, false);
  inkShape.closePath();

  const ink = new THREE.ExtrudeGeometry(inkShape, {
    depth: 0.5,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  ink.translate(0, 0, -0.34);

  return { body, ink };
}

/** Sculpted 3D 4-point cartoon diamond starburst geometry (allocated once at module level). */
function buildFourPointStarGeo(): THREE.BufferGeometry {
  const ring: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const isTip = i % 2 === 0;
    const isVert = i === 2 || i === 6;
    const r = isTip ? (isVert ? 1.18 : 0.94) : 0.25;
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const positions: number[] = [];
  const zPeak = 0.24;
  for (let i = 0; i < 8; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % 8];
    // Front facet (CCW facing +z)
    positions.push(0, 0, zPeak, x0, y0, 0, x1, y1, 0);
    // Back facet (CCW facing -z)
    positions.push(0, 0, -zPeak, x1, y1, 0, x0, y0, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const MOON_GEOS = buildCrescentGeometries();
const STAR_4PT_GEO = buildFourPointStarGeo();

export interface FinaleMoonRig {
  update: (sun: Pick<AudacityRun['sun'], 'moonSweating'>, t: number, reducedMotion: boolean) => void;
}

/**
 * Storybook sculpted 3D Finale Crescent Moon hero rig:
 * - Exact circle-circle intersection crescent with crisp sweeping horns & uniform Minkowski dark-ink rim
 * - Soft additive radial painted moonlight aura (zero hard circle edges)
 * - Soft pearlescent cel-shaded craters (bright rim + recessed dish)
 * - Expressive 3D cartoon face: sleepy peaceful smile -> snaps wide-open with glossy 3D sweat drop & nervous tremble!
 * - 9 twinkling 3D 4-point cartoon diamond starbursts orbiting gently
 */
export function buildFinaleMoonHero(studio: Studio, root: THREE.Group): FinaleMoonRig {
  // Soft additive radial painted moonlight aura behind the crescent (matching Sun's corona quality).
  const aura = studio.panel('moonGlow', 0, 0, -0.85, 360, 360, (c) => {
    glow(c, 180, 180, 178, '#7aaeff7a');
    glow(c, 180, 180, 122, '#cfe5ff96');
    glow(c, 180, 180, 68, '#fffbe866');
  });
  aura.material.transparent = true;
  aura.material.depthWrite = false;
  aura.material.alphaTest = 0.01;
  aura.material.blending = THREE.AdditiveBlending;

  const moonBody = new THREE.Group();
  const bodyMesh = new THREE.Mesh(MOON_GEOS.body, MOON_BODY_MAT);
  const inkMesh = new THREE.Mesh(MOON_GEOS.ink, MOON_INK_SOLID_MAT);
  moonBody.add(inkMesh, bodyMesh);

  // Subtle pearlescent gloss sheen along the outer upper-right curve.
  const sheen = new THREE.Mesh(HERO_SPHERE_GEO, MOON_SHEEN_MAT);
  sheen.scale.set(0.24, 0.72, 0.08);
  sheen.position.set(1.24, 0.88, 0.39);
  sheen.rotation.z = 0.56;
  moonBody.add(sheen);

  // 4 soft pearlescent cel-shaded craters (bright rim + darker crater dish) well clear of edges & face.
  for (const [cx, cy, r] of [
    [0.76, 1.18, 0.34],
    [0.12, 1.58, 0.22],
    [1.26, -0.58, 0.3],
    [0.36, -1.32, 0.25],
  ] as const) {
    const rim = new THREE.Mesh(MOON_CRATER_DISC_GEO, MOON_CRATER_RIM_MAT);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(r * 1.16, 0.35, r * 1.16);
    rim.position.set(cx - 0.03, cy + 0.03, 0.365);
    const dish = new THREE.Mesh(MOON_CRATER_DISC_GEO, MOON_CRATER_DISH_MAT);
    dish.rotation.x = Math.PI * 0.5;
    dish.scale.set(r, 0.45, r);
    dish.position.set(cx, cy, 0.38);
    moonBody.add(rim, dish);
  }

  // Expressive 3D cartoon Moon face nestled cleanly along the inner crescent belly, looking toward Gary.
  const face = new THREE.Group();
  face.position.set(0, 0, 0.41);
  moonBody.add(face);

  // Peaceful sleepy eye (`︶`) + tiny curved lashes while rising calmly.
  const sleepyEye = new THREE.Group();
  sleepyEye.position.set(0.76, 0.26, 0.01);
  const sleepArc = new THREE.Mesh(MOON_SLEEPY_EYE_GEO, SUN_EYE_DARK_MAT);
  sleepArc.rotation.z = Math.PI;
  sleepyEye.add(sleepArc);
  for (const [lx, ly, rz] of [
    [-0.24, -0.06, 0.5],
    [0.24, -0.06, -0.5],
  ] as const) {
    const lash = new THREE.Mesh(BOX_UNIT_GEO, SUN_EYE_DARK_MAT);
    lash.scale.set(0.14, 0.045, 0.05);
    lash.position.set(lx, ly, 0.01);
    lash.rotation.z = rz;
    sleepyEye.add(lash);
  }
  face.add(sleepyEye);

  // Wide-open nervous eye + anxious pupil looking down-left at Gary + worried eyebrow!
  const awakeEye = new THREE.Group();
  awakeEye.position.set(0.76, 0.28, 0.01);
  const sclera = inked(HERO_SPHERE_GEO, SUN_EYE_WHITE_MAT, 0.34, 0.4, 0.14, 0.065);
  const pupilGroup = new THREE.Group();
  pupilGroup.position.set(-0.08, -0.07, 0.15);
  const pupil = new THREE.Mesh(HERO_SPHERE_GEO, SUN_EYE_DARK_MAT);
  pupil.scale.set(0.14, 0.17, 0.07);
  const catchlight = new THREE.Mesh(HERO_SPHERE_GEO, SUN_EYE_WHITE_MAT);
  catchlight.scale.set(0.055, 0.055, 0.04);
  catchlight.position.set(-0.04, 0.06, 0.05);
  pupilGroup.add(pupil, catchlight);
  const worriedBrow = new THREE.Mesh(BROW_GEO, SUN_EYE_DARK_MAT);
  worriedBrow.scale.set(0.85, 0.95, 0.85);
  worriedBrow.rotation.z = Math.PI * 0.5 - 0.38;
  worriedBrow.position.set(0.04, 0.54, 0.08);
  awakeEye.add(sclera, pupilGroup, worriedBrow);
  awakeEye.visible = false;
  face.add(awakeEye);

  // Rosy moon cheek.
  const cheekMat = new THREE.MeshBasicMaterial({
    color: 0xff9fb6,
    transparent: true,
    opacity: 0.58,
  });
  studio.cleanup(() => cheekMat.dispose());
  const cheek = new THREE.Mesh(HERO_SPHERE_GEO, cheekMat);
  cheek.scale.set(0.24, 0.14, 0.07);
  cheek.position.set(1.02, -0.08, 0.01);
  face.add(cheek);

  // Serene tiny smile while sleepy.
  const calmMouth = new THREE.Mesh(MOON_SMILE_GEO, SUN_EYE_DARK_MAT);
  calmMouth.rotation.z = Math.PI;
  calmMouth.position.set(0.66, -0.18, 0.03);
  face.add(calmMouth);

  // Nervous tense "uh-oh" grimace when sweating!
  const nervousMouth = new THREE.Group();
  nervousMouth.position.set(0.66, -0.26, 0.03);
  const nLip = new THREE.Mesh(HERO_SPHERE_GEO, SUN_EYE_DARK_MAT);
  nLip.scale.set(0.18, 0.11, 0.06);
  nervousMouth.add(nLip);
  nervousMouth.visible = false;
  face.add(nervousMouth);

  // Glossy 3D blue nervous sweat drop on upper-right forehead!
  const sweatDrop = new THREE.Group();
  sweatDrop.position.set(1.18, 0.62, 0.06);
  sweatDrop.rotation.z = -0.18;
  const dropTop = inked(RAY_INNER_GEO, SUN_SWEAT_MAT, 0.86, 0.95, 0.58, 0.07);
  dropTop.position.y = 0.2;
  const dropBulb = inked(HERO_SPHERE_GEO, SUN_SWEAT_MAT, 0.25, 0.25, 0.18, 0.065);
  dropBulb.position.y = -0.04;
  const dropGloss = new THREE.Mesh(HERO_SPHERE_GEO, MOON_SWEAT_GLOSS_MAT);
  dropGloss.scale.set(0.07, 0.12, 0.06);
  dropGloss.position.set(-0.08, 0.04, 0.19);
  dropGloss.rotation.z = 0.25;
  sweatDrop.add(dropTop, dropBulb, dropGloss);
  sweatDrop.visible = false;
  face.add(sweatDrop);

  root.add(moonBody);

  // 9 sculpted 4-point sparkling cartoon diamond starbursts orbiting gently around the Moon!
  const starOrbit = new THREE.Group();
  const starItems: { group: THREE.Group; baseScale: number; speed: number; phase: number }[] = [];
  const starSpecs: readonly [number, number, number, boolean][] = [
    [0.2, 2.95, 0.42, true],
    [0.92, 3.65, 0.28, false],
    [1.62, 3.1, 0.36, true],
    [2.32, 3.85, 0.26, false],
    [3.04, 2.9, 0.4, true],
    [3.76, 3.55, 0.3, false],
    [4.46, 3.12, 0.38, true],
    [5.18, 3.78, 0.25, false],
    [5.82, 2.86, 0.34, true],
  ];
  for (let i = 0; i < starSpecs.length; i++) {
    const [ang, rad, baseScale, isGold] = starSpecs[i];
    const sg = new THREE.Group();
    const starMesh = new THREE.Mesh(STAR_4PT_GEO, isGold ? MOON_STAR_GOLD_MAT : MOON_STAR_PEARL_MAT);
    const starInk = new THREE.Mesh(STAR_4PT_GEO, MOON_INK_SOLID_MAT);
    starInk.scale.set(1.22, 1.22, 0.85);
    starInk.position.z = -0.05;
    sg.add(starInk, starMesh);
    sg.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.24 + (i % 3) * 0.06);
    sg.scale.setScalar(baseScale);
    starOrbit.add(sg);
    starItems.push({ group: sg, baseScale, speed: 2.6 + (i % 4) * 0.75, phase: i * 1.17 });
  }
  root.add(starOrbit);

  let sweatPop = 0;

  return {
    update(s, t, reducedMotion) {
      const mT = reducedMotion ? 0 : t;
      const sweating = Boolean(s.moonSweating);
      sweatPop += ((sweating ? 1 : 0) - sweatPop) * 0.22;

      sleepyEye.visible = !sweating;
      awakeEye.visible = sweating;
      calmMouth.visible = !sweating;
      nervousMouth.visible = sweating;
      sweatDrop.visible = sweating || sweatPop > 0.04;

      if (sweating) {
        // Anxious darting pupil + comic dripping sweat drop + tiny trembling wobble!
        pupilGroup.position.x = -0.09 + Math.sin(mT * 7.5) * 0.03;
        pupilGroup.position.y = -0.08 + Math.cos(mT * 5.2) * 0.02;
        const drip = (mT * 1.35) % 1;
        sweatDrop.position.y = 0.66 - drip * 0.28;
        const dropSc = Math.max(0.01, sweatPop) * (0.94 + 0.1 * Math.sin(mT * 14));
        sweatDrop.scale.setScalar(dropSc);
        cheekMat.opacity = 0.84;
        if (!reducedMotion) {
          moonBody.position.x = Math.sin(mT * 38) * 0.042;
          moonBody.position.y = Math.cos(mT * 31) * 0.03;
          moonBody.rotation.z = Math.sin(mT * 29) * 0.028;
        } else {
          moonBody.position.set(0, 0, 0);
          moonBody.rotation.z = 0;
        }
      } else {
        // Gentle sleepy breathing & occasional peaceful squint-blink.
        const sleepyBlink = mT % 4.6 > 4.4 ? 0.65 : 1;
        sleepyEye.scale.y = sleepyBlink;
        cheekMat.opacity = 0.54;
        moonBody.position.set(0, 0, 0);
        moonBody.rotation.z = 0;
      }

      // Soft pulsing radial moonlight glow & gently twinkling orbiting 4-point diamond stars.
      const auraPulse = 1 + 0.05 * Math.sin(mT * 2.2);
      aura.scale.set(9 * auraPulse, 9 * auraPulse, 1);
      starOrbit.rotation.z = mT * 0.22;
      for (const item of starItems) {
        const twinkle = reducedMotion ? 1 : 0.72 + 0.36 * (0.5 + 0.5 * Math.sin(mT * item.speed + item.phase));
        item.group.scale.setScalar(item.baseScale * twinkle);
        item.group.rotation.z = -starOrbit.rotation.z + Math.sin(mT * 1.5 + item.phase) * 0.16;
      }
    },
  };
}

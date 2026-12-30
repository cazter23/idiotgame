import * as THREE from 'three';
import type { ShrineMonumentId } from '../../sim/citations';
import { makeContactShadow, part, toon, toonRamp } from '../materials';
import { COLORS, facet } from './shared';

export interface ShrineBiomePalette {
  readonly stoneA: number;
  readonly stoneB: number;
  readonly cap: number;
}

export type ShrineTier = 0 | 1 | 2 | 3;

// All geometries shared at module scope: zero per-shrine GPU allocations across climbs or Locker previews.
const MONUMENT_GEO = {
  // Shared devotion accents
  devotionHalo: new THREE.TorusGeometry(0.26, 0.04, 6, 20),
  devotionSpark: new THREE.OctahedronGeometry(0.065, 0),

  // Campfire & Marshmallows
  hearthStone: facet(new THREE.DodecahedronGeometry(0.145, 0)),
  emberBed: new THREE.CylinderGeometry(0.32, 0.36, 0.06, 10),
  log: new THREE.CylinderGeometry(0.068, 0.075, 0.72, 7),
  flameOuter: new THREE.ConeGeometry(0.21, 0.56, 8),
  flameMid: new THREE.ConeGeometry(0.135, 0.4, 7),
  flameCore: new THREE.ConeGeometry(0.078, 0.24, 7),
  stick: new THREE.CylinderGeometry(0.02, 0.024, 0.78, 6),
  ribbonPost: new THREE.CylinderGeometry(0.026, 0.032, 0.84, 6),
  marshmallow: new THREE.CylinderGeometry(0.062, 0.062, 0.095, 9),
  marshmallowToast: new THREE.CylinderGeometry(0.064, 0.064, 0.032, 9),

  // Snowman Altar
  snowPlinth: new THREE.BoxGeometry(0.96, 0.14, 0.62),
  snowBot: new THREE.SphereGeometry(0.35, 12, 10),
  snowMid: new THREE.SphereGeometry(0.25, 12, 10),
  snowHead: new THREE.SphereGeometry(0.19, 12, 10),
  carrot: new THREE.ConeGeometry(0.038, 0.22, 7),
  coal: new THREE.SphereGeometry(0.028, 7, 6),
  scarfRing: new THREE.TorusGeometry(0.165, 0.042, 7, 16),
  scarfTail: new THREE.BoxGeometry(0.08, 0.24, 0.04),
  twigArm: new THREE.CylinderGeometry(0.02, 0.026, 0.48, 6),
  twigFork: new THREE.CylinderGeometry(0.015, 0.018, 0.16, 5),
  beanieDome: new THREE.SphereGeometry(0.185, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
  beanieBrim: new THREE.TorusGeometry(0.178, 0.038, 7, 16),
  beanieBand: new THREE.TorusGeometry(0.17, 0.024, 6, 16),
  beaniePom: new THREE.SphereGeometry(0.058, 8, 7),

  // HR Water Cooler
  coolerBase: new THREE.BoxGeometry(0.68, 0.1, 0.54),
  coolerCabinet: new THREE.BoxGeometry(0.58, 0.88, 0.46),
  coolerAlcove: new THREE.BoxGeometry(0.38, 0.28, 0.14),
  coolerStripe: new THREE.BoxGeometry(0.6, 0.06, 0.48),
  dripTray: new THREE.BoxGeometry(0.42, 0.055, 0.18),
  spigot: new THREE.BoxGeometry(0.065, 0.075, 0.08),
  jugShell: new THREE.LatheGeometry(
    [
      [0.095, 0.0],
      [0.105, 0.09],
      [0.18, 0.14],
      [0.228, 0.18],
      [0.228, 0.56],
      [0.214, 0.62],
      [0.182, 0.68],
      [0.128, 0.74],
      [0.058, 0.785],
      [0.004, 0.8],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    18,
  ),
  jugRidge: new THREE.TorusGeometry(0.238, 0.011, 6, 18),
  bubble: new THREE.SphereGeometry(0.042, 8, 6),
  cupTube: new THREE.CylinderGeometry(0.052, 0.052, 0.36, 9),
  paperCone: new THREE.ConeGeometry(0.048, 0.11, 8),

  // Neon Halo Sign
  signBase: new THREE.BoxGeometry(0.76, 0.14, 0.48),
  signPost: new THREE.CylinderGeometry(0.06, 0.072, 1.04, 8),
  signCollar: new THREE.CylinderGeometry(0.105, 0.115, 0.12, 8),
  signBoard: new THREE.BoxGeometry(1.12, 0.68, 0.12),
  signTrimH: new THREE.BoxGeometry(1.16, 0.055, 0.15),
  signTrimV: new THREE.BoxGeometry(0.055, 0.72, 0.15),
  neonHalo: new THREE.TorusGeometry(0.34, 0.042, 8, 24),
  neonWing: new THREE.BoxGeometry(0.22, 0.052, 0.045),
  neonCore: new THREE.OctahedronGeometry(0.072, 0),
  bulb: new THREE.SphereGeometry(0.036, 8, 6),

  // Tiki Torch Shrine
  tikiPlinth: new THREE.BoxGeometry(0.82, 0.14, 0.58),
  tikiColumnBase: new THREE.CylinderGeometry(0.28, 0.33, 0.34, 8),
  tikiColumnMid: new THREE.CylinderGeometry(0.23, 0.27, 0.42, 8),
  tikiHead: new THREE.BoxGeometry(0.46, 0.4, 0.36),
  tikiBrow: new THREE.BoxGeometry(0.52, 0.09, 0.4),
  tikiNose: new THREE.BoxGeometry(0.12, 0.18, 0.1),
  tikiMouth: new THREE.BoxGeometry(0.28, 0.11, 0.06),
  tikiTeeth: new THREE.BoxGeometry(0.22, 0.045, 0.03),
  tikiEye: new THREE.BoxGeometry(0.12, 0.07, 0.05),
  tikiFireBowl: new THREE.CylinderGeometry(0.3, 0.2, 0.18, 12),
  tikiBowlRim: new THREE.TorusGeometry(0.29, 0.036, 6, 16),
  tikiLeaf: new THREE.ConeGeometry(0.12, 0.34, 6),
  tikiPetal: new THREE.SphereGeometry(0.065, 8, 6),
  tikiPetalCenter: new THREE.SphereGeometry(0.045, 8, 6),
  tikiFeather: new THREE.ConeGeometry(0.055, 0.28, 5),

  // Retro Lava Lamp
  lampBase: new THREE.CylinderGeometry(0.28, 0.34, 0.2, 16),
  lampBaseTrim: new THREE.TorusGeometry(0.3, 0.028, 6, 20),
  lampCap: new THREE.CylinderGeometry(0.22, 0.26, 0.16, 16),
  lampCapTop: new THREE.CylinderGeometry(0.17, 0.2, 0.06, 14),
  lampGlass: new THREE.CylinderGeometry(0.16, 0.28, 0.95, 16, 1, true),
  lampWaxBig: new THREE.SphereGeometry(0.17, 12, 9),
  lampWaxMid: new THREE.SphereGeometry(0.11, 10, 8),
  lampWaxSmall: new THREE.SphereGeometry(0.075, 10, 7),

  // Golden Gary Statue (Trophy)
  marbleBase: new THREE.BoxGeometry(0.96, 0.18, 0.64),
  goldTrim: new THREE.BoxGeometry(0.82, 0.09, 0.54),
  marblePedestal: new THREE.BoxGeometry(0.68, 0.46, 0.46),
  plaque: new THREE.BoxGeometry(0.42, 0.18, 0.04),
  statueBoot: new THREE.BoxGeometry(0.13, 0.09, 0.18),
  statueLeg: new THREE.CylinderGeometry(0.058, 0.064, 0.28, 8),
  statueTorso: new THREE.CylinderGeometry(0.155, 0.135, 0.36, 10),
  statueCape: new THREE.ConeGeometry(0.22, 0.42, 7),
  statueCollar: new THREE.TorusGeometry(0.14, 0.038, 6, 14),
  statueArm: new THREE.CylinderGeometry(0.045, 0.052, 0.32, 8),
  statueHand: new THREE.SphereGeometry(0.056, 8, 7),
  statueHead: new THREE.SphereGeometry(0.165, 12, 10),
  statueHalo: new THREE.TorusGeometry(0.22, 0.032, 8, 22),

  // Desert Oasis
  oasisBasin: new THREE.CylinderGeometry(0.52, 0.64, 0.22, 20),
  oasisRim: new THREE.TorusGeometry(0.52, 0.055, 6, 20),
  oasisWater: new THREE.CylinderGeometry(0.43, 0.43, 0.045, 20),
  oasisRipple: new THREE.TorusGeometry(0.28, 0.016, 5, 18),
  oasisPalmTrunk: new THREE.CylinderGeometry(0.055, 0.085, 0.92, 8),
  oasisPalmFrond: new THREE.ConeGeometry(0.09, 0.46, 5),
  oasisCoconut: new THREE.SphereGeometry(0.052, 8, 6),
  oasisTowel: new THREE.BoxGeometry(0.34, 0.035, 0.22),
  oasisTowelStripe: new THREE.BoxGeometry(0.34, 0.008, 0.045),
  oasisRock: facet(new THREE.DodecahedronGeometry(0.095, 0)),
  oasisRing: new THREE.TorusGeometry(0.11, 0.028, 6, 14),

  // Approved Stamp
  stampBase: new THREE.BoxGeometry(0.94, 0.15, 0.6),
  stampBaseTrim: new THREE.BoxGeometry(0.8, 0.08, 0.52),
  stampPedestal: new THREE.BoxGeometry(0.68, 0.34, 0.46),
  stampNavyBand: new THREE.BoxGeometry(0.72, 0.12, 0.5),
  stampTopCap: new THREE.BoxGeometry(0.78, 0.1, 0.54),
  parchmentFrame: new THREE.BoxGeometry(0.62, 0.72, 0.05),
  parchmentSlab: new THREE.BoxGeometry(0.54, 0.64, 0.075),
  parchmentLabel: new THREE.PlaneGeometry(0.46, 0.56),
  stampBody: new THREE.BoxGeometry(0.62, 0.25, 0.34),
  stampRubber: new THREE.BoxGeometry(0.68, 0.08, 0.4),
  stampCollar: new THREE.CylinderGeometry(0.11, 0.13, 0.14, 12),
  stampHandle: new THREE.CylinderGeometry(0.085, 0.11, 0.34, 10),
  stampKnob: new THREE.SphereGeometry(0.16, 12, 10),
  sealRing: new THREE.TorusGeometry(0.17, 0.032, 6, 20),
};

const LAVA_GLASS_MAT = new THREE.MeshToonMaterial({
  color: 0xff944d,
  emissive: 0x4a1c08,
  gradientMap: toonRamp,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});

const WATER_JUG_MAT = new THREE.MeshToonMaterial({
  color: 0x69c9ff,
  emissive: 0x164a6e,
  gradientMap: toonRamp,
  transparent: true,
  opacity: 0.68,
  depthWrite: false,
});

const WATER_JUG_RIDGE_MAT = new THREE.MeshToonMaterial({
  color: 0xa8e2ff,
  emissive: 0x225d82,
  gradientMap: toonRamp,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
});

let parchmentLabelMat: THREE.MeshBasicMaterial | undefined;

function getParchmentLabelMat(): THREE.MeshBasicMaterial {
  if (parchmentLabelMat !== undefined) return parchmentLabelMat;
  if (typeof document === 'undefined') {
    return (parchmentLabelMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 }));
  }
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 400;
  const c = canvas.getContext?.('2d');
  if (!c) return (parchmentLabelMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 }));
  c.fillStyle = '#fff0bf';
  c.fillRect(0, 0, 320, 400);
  c.strokeStyle = '#a56b1a';
  c.lineWidth = 12;
  c.strokeRect(12, 12, 296, 376);
  c.strokeStyle = '#d9a33a';
  c.lineWidth = 4;
  c.strokeRect(28, 28, 264, 344);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#2f4570';
  c.font = '900 46px sans-serif';
  c.fillText('FORM', 160, 86);
  c.fillStyle = '#7a2f1b';
  c.font = '900 116px sans-serif';
  c.fillText('27B', 160, 188);
  c.fillStyle = '#8a6a2a';
  c.fillRect(54, 286, 212, 9);
  c.fillRect(54, 314, 170, 9);
  c.fillStyle = '#d9382e';
  c.font = '900 27px sans-serif';
  c.fillText('HEAVEN HR', 160, 356);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  parchmentLabelMat = new THREE.MeshBasicMaterial({ map: texture });
  return parchmentLabelMat;
}

function addMountsAndDevotion(
  g: THREE.Group,
  ribbonPos: readonly [number, number, number],
  lanternPos: readonly [number, number, number],
  tier: ShrineTier,
  haloY: number,
  gildedHaloY: number,
) {
  const ribbonMount = new THREE.Object3D();
  ribbonMount.name = 'ribbonMount';
  ribbonMount.position.set(ribbonPos[0], ribbonPos[1], ribbonPos[2]);
  g.add(ribbonMount);

  const lanternMount = new THREE.Object3D();
  lanternMount.name = 'lanternMount';
  lanternMount.position.set(lanternPos[0], lanternPos[1], lanternPos[2]);
  g.add(lanternMount);

  const blessed = tier >= 2;
  const gilded = tier >= 3;
  if (blessed) {
    const halo = new THREE.Mesh(
      MONUMENT_GEO.devotionHalo,
      toon(gilded ? 0xffc532 : 0xffd76a, { emissive: gilded ? 0xffb21a : 0xd98a18 }),
    );
    halo.name = 'devotionHalo';
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, gilded ? gildedHaloY : haloY, 0);
    halo.scale.setScalar(gilded ? 1.12 : 0.78);
    halo.userData.baseY = halo.position.y;
    g.add(halo);
  }
  if (gilded) {
    for (const [x, y, z, phase] of [
      [-0.44, gildedHaloY + 0.08, 0.1, 0],
      [0.44, gildedHaloY - 0.08, 0.1, 1.7],
    ] as const) {
      const spark = new THREE.Mesh(
        MONUMENT_GEO.devotionSpark,
        toon(0xffe37a, { emissive: 0xffc532 }),
      );
      spark.name = 'devotionSpark';
      spark.position.set(x, y, z);
      spark.userData.baseY = y;
      spark.userData.phase = phase;
      g.add(spark);
    }
  }
}

function buildCampfireMonument(pal: ShrineBiomePalette, tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.62, 0.44);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Ring of 8 faceted hearth stones seated cleanly on y = 0.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const tone = gilded && i % 2 === 0 ? 0xffc532 : i % 2 === 0 ? pal.stoneA : pal.stoneB;
    const stone = part(MONUMENT_GEO.hearthStone, tone, { outline: 0.018 });
    stone.position.set(Math.cos(a) * 0.44, 0.09, Math.sin(a) * 0.34);
    stone.scale.set(1.12, 0.72 + (i % 3) * 0.1, 1.0);
    stone.rotation.set(i * 0.4, a, i * 0.3);
    g.add(stone);
  }

  // Glowing coal bed + crossed timber logs.
  const embers = new THREE.Mesh(MONUMENT_GEO.emberBed, toon(0x7a260e, { emissive: 0xff4b00 }));
  embers.position.y = 0.05;
  g.add(embers);

  for (const [ry, rz, py, tone] of [
    [0.35, Math.PI / 2 - 0.18, 0.14, 0x6e4426],
    [-0.55, Math.PI / 2 + 0.18, 0.17, 0x5c371d],
    [1.35, Math.PI / 2 - 0.12, 0.2, 0x7c4f2d],
  ] as const) {
    const log = part(MONUMENT_GEO.log, tone, { outline: 0.016 });
    log.position.set(0, py, 0);
    log.rotation.set(0, ry, rz);
    g.add(log);
  }

  // Layered animated campfire flame (named 'flame' so WorldView & TitleScene flicker it automatically).
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.set(0, 0.19, 0);
  const outer = new THREE.Mesh(MONUMENT_GEO.flameOuter, toon(0xff8a1f, { emissive: 0xff5200 }));
  outer.position.y = 0.28;
  const mid = new THREE.Mesh(MONUMENT_GEO.flameMid, toon(0xffcb38, { emissive: 0xff9d00 }));
  mid.position.set(0.03, 0.23, 0.04);
  const core = new THREE.Mesh(MONUMENT_GEO.flameCore, toon(0xfff6b8, { emissive: 0xffd94a }));
  core.position.set(-0.02, 0.16, 0.07);
  flame.add(outer, mid, core);
  g.add(flame);

  // Two angled roasting sticks with plump toasted marshmallows hovering near the embers.
  for (const side of [-1, 1] as const) {
    const stickWrap = new THREE.Group();
    stickWrap.position.set(side * 0.56, 0.06, 0.1);
    stickWrap.rotation.z = side * 0.58;
    const stick = part(MONUMENT_GEO.stick, 0x8c5b34, { outline: 0.012, castShadow: false });
    stick.position.y = 0.39;
    const mallow = part(MONUMENT_GEO.marshmallow, 0xfff8ee, { outline: 0.014, castShadow: false });
    mallow.position.y = 0.78;
    const toast = new THREE.Mesh(MONUMENT_GEO.marshmallowToast, toon(0xd9964e));
    toast.position.y = 0.81;
    stickWrap.add(stick, mallow, toast);
    g.add(stickWrap);
  }

  // Side trail stake holding the shrine ribbon mount.
  const stake = part(MONUMENT_GEO.ribbonPost, gilded ? 0xffc532 : 0x7c4f2d, { outline: 0.014 });
  stake.position.set(0.56, 0.42, -0.14);
  stake.rotation.z = -0.08;
  g.add(stake);

  addMountsAndDevotion(g, [0.58, 0.82, -0.1], [0, 0.46, 0.06], tier, 1.18, 1.32);
  return g;
}

function buildSnowmanMonument(pal: ShrineBiomePalette, tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.56, 0.42);
  shadow.position.y = 0.025;
  g.add(shadow);

  const plinth = part(MONUMENT_GEO.snowPlinth, gilded ? 0xffc532 : pal.stoneB, { outline: 0.02 });
  plinth.position.y = 0.07;
  g.add(plinth);

  // 3 stacked snowballs.
  const bot = part(MONUMENT_GEO.snowBot, 0xf2f7ff, { outline: 0.022, emissive: 0x1a2638 });
  bot.scale.set(1.06, 0.88, 1.0);
  bot.position.y = 0.42;
  const mid = part(MONUMENT_GEO.snowMid, 0xf5f9ff, { outline: 0.02, emissive: 0x1a2638 });
  mid.scale.set(1.02, 0.94, 1.0);
  mid.position.y = 0.86;
  const head = part(MONUMENT_GEO.snowHead, 0xf9fcff, { outline: 0.018, emissive: 0x1a2638 });
  head.position.y = 1.24;
  g.add(bot, mid, head);

  // Carrot nose, coal eyes & buttons.
  const carrot = part(MONUMENT_GEO.carrot, 0xff7a22, { outline: 0.012, castShadow: false });
  carrot.rotation.x = Math.PI / 2;
  carrot.rotation.z = -0.12;
  carrot.position.set(0.03, 1.24, 0.24);
  g.add(carrot);

  for (const [ex, ey, ez] of [
    [-0.07, 1.3, 0.165],
    [0.07, 1.3, 0.165],
  ] as const) {
    const eye = new THREE.Mesh(MONUMENT_GEO.coal, toon(COLORS.ink));
    eye.position.set(ex, ey, ez);
    g.add(eye);
  }
  for (const [by, bz] of [
    [0.95, 0.245],
    [0.82, 0.255],
    [0.69, 0.235],
  ] as const) {
    const btn = new THREE.Mesh(MONUMENT_GEO.coal, toon(COLORS.ink));
    btn.position.set(0, by, bz);
    btn.scale.setScalar(1.08);
    g.add(btn);
  }

  // Cozy scarf around neck.
  const scarf = part(MONUMENT_GEO.scarfRing, gilded ? 0xffc532 : 0xe0473c, { outline: 0.014, castShadow: false });
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.07;
  const scarfTail = part(MONUMENT_GEO.scarfTail, gilded ? 0xffe37a : 0xffc532, { outline: 0.012, castShadow: false });
  scarfTail.position.set(0.14, 0.96, 0.14);
  scarfTail.rotation.z = 0.22;
  g.add(scarf, scarfTail);

  // Cheerful twig arms.
  for (const side of [-1, 1] as const) {
    const armWrap = new THREE.Group();
    armWrap.position.set(side * 0.23, 0.89, 0);
    armWrap.rotation.z = -side * 0.95;
    const arm = part(MONUMENT_GEO.twigArm, 0x6b4426, { outline: 0.012, castShadow: false });
    arm.position.y = 0.24;
    const fork = part(MONUMENT_GEO.twigFork, 0x6b4426, { outline: 0.01, castShadow: false });
    fork.position.set(side * 0.05, 0.42, 0);
    fork.rotation.z = -side * 0.55;
    armWrap.add(arm, fork);
    g.add(armWrap);
  }

  // Gary's spare red/gold striped beanie + fluffy gold pom-pom.
  const hat = new THREE.Group();
  hat.position.set(0, 1.32, 0);
  hat.rotation.z = -0.14;
  const dome = part(MONUMENT_GEO.beanieDome, 0xe0473c, { outline: 0.016, castShadow: false });
  const band = new THREE.Mesh(MONUMENT_GEO.beanieBand, toon(0xffc532, { emissive: 0x3b2200 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.085;
  const brim = part(MONUMENT_GEO.beanieBrim, 0xc4372d, { outline: 0.014, castShadow: false });
  brim.rotation.x = Math.PI / 2;
  const pom = part(MONUMENT_GEO.beaniePom, 0xffd24a, { outline: 0.012, castShadow: false });
  pom.position.y = 0.215;
  hat.add(dome, band, brim, pom);
  g.add(hat);

  addMountsAndDevotion(g, [0.54, 1.1, 0.04], [0, 0.94, 0.24], tier, 1.72, 1.84);
  return g;
}

function buildWatercoolerMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.54, 0.4);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Heavy office dispenser base & chunky white cabinet (sunk slightly into base & below collar to prevent coplanar z-fighting).
  const base = part(MONUMENT_GEO.coolerBase, gilded ? 0xffc532 : 0xc0ccd9, { outline: 0.02 });
  base.position.y = 0.05;
  const cabinet = part(MONUMENT_GEO.coolerCabinet, 0xf4f7fb, { outline: 0.022 });
  cabinet.position.y = 0.52;
  const stripe = part(MONUMENT_GEO.coolerStripe, gilded ? 0xffc532 : 0x3d6b99, { outline: 0.014, castShadow: false });
  stripe.position.y = 0.945;
  g.add(base, cabinet, stripe);

  // Recessed front alcove, drip tray, and hot/cold spigots (distinct widths so tray & alcove never share coplanar side faces).
  const alcove = new THREE.Mesh(MONUMENT_GEO.coolerAlcove, toon(0xcfdbe8));
  alcove.position.set(0, 0.675, 0.19);
  const tray = part(MONUMENT_GEO.dripTray, 0x455266, { outline: 0.012, castShadow: false });
  tray.position.set(0, 0.52, 0.225);
  const hotSpigot = part(MONUMENT_GEO.spigot, 0xe0473c, { outline: 0.01, castShadow: false });
  hotSpigot.position.set(-0.095, 0.75, 0.245);
  const coldSpigot = part(MONUMENT_GEO.spigot, 0x2f8be6, { outline: 0.01, castShadow: false });
  coldSpigot.position.set(0.095, 0.75, 0.245);
  g.add(alcove, tray, hotSpigot, coldSpigot);

  // Single seamless translucent 5-gallon water jug (depthWrite: false avoids multi-mesh alpha sorting flicker).
  const jug = new THREE.Mesh(MONUMENT_GEO.jugShell, WATER_JUG_MAT);
  jug.position.y = 0.96;
  jug.castShadow = false;
  jug.renderOrder = 2;
  const ridge1 = new THREE.Mesh(MONUMENT_GEO.jugRidge, WATER_JUG_RIDGE_MAT);
  ridge1.rotation.x = Math.PI / 2;
  ridge1.position.y = 1.22;
  ridge1.castShadow = false;
  ridge1.renderOrder = 3;
  const ridge2 = new THREE.Mesh(MONUMENT_GEO.jugRidge, WATER_JUG_RIDGE_MAT);
  ridge2.rotation.x = Math.PI / 2;
  ridge2.position.y = 1.4;
  ridge2.castShadow = false;
  ridge2.renderOrder = 3;
  g.add(jug, ridge1, ridge2);

  const bubbleMat = toon(0xedf9ff, { emissive: 0x4f9cc9 });
  for (const [bx, by, bz, sc] of [
    [-0.07, 1.24, 0.05, 1.0],
    [0.08, 1.39, -0.04, 0.82],
    [-0.02, 1.5, 0.06, 0.65],
  ] as const) {
    const bubble = new THREE.Mesh(MONUMENT_GEO.bubble, bubbleMat);
    bubble.position.set(bx, by, bz);
    bubble.scale.setScalar(sc);
    g.add(bubble);
  }

  // Side cup dispenser cylinder + stacked tiny paper cones.
  const tube = part(MONUMENT_GEO.cupTube, 0xdbe4ef, { outline: 0.012, castShadow: false });
  tube.position.set(0.355, 0.73, 0.02);
  g.add(tube);
  for (let i = 0; i < 3; i++) {
    const cone = part(MONUMENT_GEO.paperCone, 0xfffef8, { outline: 0.01, castShadow: false });
    cone.rotation.z = Math.PI;
    cone.position.set(0.355, 0.51 - i * 0.036, 0.02);
    g.add(cone);
  }

  addMountsAndDevotion(g, [0.38, 0.96, 0.06], [0, 1.36, 0.08], tier, 1.92, 2.04);
  return g;
}

function buildNeonHaloMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.58, 0.4);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Retro roadside base & steel sign post.
  const base = part(MONUMENT_GEO.signBase, gilded ? 0xffc532 : 0x566078, { outline: 0.02 });
  base.position.y = 0.07;
  const post = part(MONUMENT_GEO.signPost, gilded ? 0xffe37a : 0x626e8a, { outline: 0.018 });
  post.position.y = 0.56;
  const collar = part(MONUMENT_GEO.signCollar, 0x3b4257, { outline: 0.014, castShadow: false });
  collar.position.y = 0.92;
  g.add(base, post, collar);

  // Dark backing sign board framed in retro chrome/gold trim.
  const board = part(MONUMENT_GEO.signBoard, 0x1b203a, { outline: 0.022, emissive: 0x0a0d1c });
  board.position.set(0, 1.28, 0);
  const trimColor = gilded ? 0xffc532 : 0x8b95b0;
  const topTrim = part(MONUMENT_GEO.signTrimH, trimColor, { outline: 0.012, castShadow: false });
  topTrim.position.set(0, 1.62, 0);
  const botTrim = part(MONUMENT_GEO.signTrimH, trimColor, { outline: 0.012, castShadow: false });
  botTrim.position.set(0, 0.94, 0);
  const leftTrim = part(MONUMENT_GEO.signTrimV, trimColor, { outline: 0.012, castShadow: false });
  leftTrim.position.set(-0.56, 1.28, 0);
  const rightTrim = part(MONUMENT_GEO.signTrimV, trimColor, { outline: 0.012, castShadow: false });
  rightTrim.position.set(0.56, 1.28, 0);
  g.add(board, topTrim, botTrim, leftTrim, rightTrim);

  // Glowing neon-magenta outer halo ring + neon-cyan chevron wings (high emissive for twilight/glacier pop).
  const neonHalo = new THREE.Mesh(
    MONUMENT_GEO.neonHalo,
    toon(0xff4fd8, { emissive: 0xff1fc4 }),
  );
  neonHalo.position.set(0, 1.28, 0.09);
  neonHalo.scale.set(1.26, 0.62, 1);
  g.add(neonHalo);

  const cyanMat = toon(0x3cf2ff, { emissive: 0x00d9ff });
  for (const side of [-1, 1] as const) {
    const wing = new THREE.Mesh(MONUMENT_GEO.neonWing, cyanMat);
    wing.position.set(side * 0.14, 1.28, 0.11);
    wing.rotation.z = side * 0.42;
    g.add(wing);
  }
  const core = new THREE.Mesh(MONUMENT_GEO.neonCore, toon(0xfff2a0, { emissive: 0xffd23f }));
  core.position.set(0, 1.28, 0.12);
  g.add(core);

  // Warm gold marquee accent bulbs along top & bottom edges.
  const bulbMat = toon(0xffe14d, { emissive: 0xffb800 });
  for (const by of [1.62, 0.94]) {
    for (const bx of [-0.36, 0, 0.36]) {
      const bulb = new THREE.Mesh(MONUMENT_GEO.bulb, bulbMat);
      bulb.position.set(bx, by, 0.09);
      g.add(bulb);
    }
  }

  addMountsAndDevotion(g, [0.57, 1.56, 0.08], [0, 1.28, 0.18], tier, 1.88, 1.98);
  return g;
}

function buildTikiAltarMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.56, 0.42);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Dark stacked basalt tiki plinth & carved column.
  const plinth = part(MONUMENT_GEO.tikiPlinth, gilded ? 0xffc532 : 0x5e5058, { outline: 0.02 });
  plinth.position.y = 0.075;
  const columnBase = part(MONUMENT_GEO.tikiColumnBase, 0x4a4048, { outline: 0.022 });
  columnBase.position.y = 0.32;
  const columnMid = part(MONUMENT_GEO.tikiColumnMid, 0x5e5058, { outline: 0.022 });
  columnMid.position.y = 0.68;
  g.add(plinth, columnBase, columnMid);

  // Carved tiki head with expressive glowing ember eyes.
  const head = part(MONUMENT_GEO.tikiHead, 0x4a4048, { outline: 0.024 });
  head.position.y = 1.07;
  const brow = part(MONUMENT_GEO.tikiBrow, 0x5e5058, { outline: 0.018 });
  brow.position.set(0, 1.19, 0.02);
  const nose = part(MONUMENT_GEO.tikiNose, 0x3c333c, { outline: 0.014 });
  nose.position.set(0, 1.07, 0.21);
  const mouth = part(MONUMENT_GEO.tikiMouth, 0x2b2330, { outline: 0.014 });
  mouth.position.set(0, 0.94, 0.185);
  const teeth = new THREE.Mesh(MONUMENT_GEO.tikiTeeth, toon(0xfff3d6, { emissive: 0x3a2c12 }));
  teeth.position.set(0, 0.94, 0.22);
  g.add(head, brow, nose, mouth, teeth);
  for (const side of [-1, 1] as const) {
    const eye = part(MONUMENT_GEO.tikiEye, 0xff9c38, { outline: 0.012, emissive: 0xd94814, castShadow: false });
    eye.position.set(side * 0.11, 1.1, 0.185);
    g.add(eye);
    const cheekStripe = part(MONUMENT_GEO.tikiTeeth, gilded ? 0xffc532 : 0x2ea85e, {
      outline: false,
      emissive: gilded ? 0x6b4100 : 0x0b3f24,
      castShadow: false,
    });
    cheekStripe.position.set(side * 0.18, 1.02, 0.18);
    cheekStripe.rotation.z = side * 0.4;
    cheekStripe.scale.set(0.28, 1.4, 0.5);
    g.add(cheekStripe);
  }

  // Leafy tropical collar + bright hibiscus blossoms around the base.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const leaf = part(MONUMENT_GEO.tikiLeaf, i % 2 === 0 ? 0x2ea85e : 0x1f7f44, { outline: 0.014 });
    leaf.position.set(Math.cos(a) * 0.34, 0.22, Math.sin(a) * 0.24);
    leaf.rotation.set(Math.sin(a) * 0.75, a, -Math.cos(a) * 0.75);
    leaf.scale.set(0.95, 0.9, 0.55);
    g.add(leaf);
  }
  for (const [bx, bz] of [[-0.34, 0.16], [0.36, 0.1]] as const) {
    const blossom = new THREE.Group();
    blossom.position.set(bx, 0.27, bz);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = part(MONUMENT_GEO.tikiPetal, 0xff5e7e, { outline: 0.01, castShadow: false });
      petal.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07);
      petal.scale.set(0.85, 0.35, 1.1);
      petal.rotation.y = -a;
      blossom.add(petal);
    }
    const center = part(MONUMENT_GEO.tikiPetalCenter, 0xffd24a, { outline: 0.008, castShadow: false });
    center.position.y = 0.04;
    center.scale.y = 0.7;
    blossom.add(center);
    blossom.rotation.y = bx * 0.5;
    g.add(blossom);
  }

  // Stone jungle fire bowl crowning the totem with animated flame.
  const bowl = part(MONUMENT_GEO.tikiFireBowl, 0x5e5058, { outline: 0.02 });
  bowl.position.y = 1.4;
  const rim = part(MONUMENT_GEO.tikiBowlRim, gilded ? 0xffc532 : 0x7a3b22, {
    outline: 0.014,
    emissive: gilded ? 0x6b4100 : 0x3a1408,
  });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.48;
  g.add(bowl, rim);
  for (const [fx, fz, col] of [[-0.25, 0.08, 0x2ea85e], [0.24, -0.04, 0x2ea85e]] as const) {
    const feather = part(MONUMENT_GEO.tikiFeather, col, { outline: 0.012, castShadow: false });
    feather.position.set(fx, 1.54, fz);
    feather.rotation.z = fx > 0 ? -0.48 : 0.48;
    feather.scale.set(0.8, 0.9, 0.65);
    g.add(feather);
  }
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.set(0, 1.48, 0);
  const outer = new THREE.Mesh(MONUMENT_GEO.flameOuter, toon(0xff8a1f, { emissive: 0xff5200 }));
  outer.position.y = 0.28;
  const mid = new THREE.Mesh(MONUMENT_GEO.flameMid, toon(0xffcb38, { emissive: 0xff9d00 }));
  mid.position.set(0.02, 0.22, 0.03);
  const core = new THREE.Mesh(MONUMENT_GEO.flameCore, toon(0xfff6b8, { emissive: 0xffd94a }));
  core.position.set(-0.02, 0.15, 0.05);
  flame.add(outer, mid, core);
  g.add(flame);

  addMountsAndDevotion(g, [0.5, 1.18, 0.04], [0, 1.42, 0.18], tier, 2.06, 2.18);
  return g;
}

function buildMagmaLampMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.52, 0.4);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Brushed-chrome weighted base & top cap sandwiching the warm glass cone.
  const base = part(MONUMENT_GEO.lampBase, gilded ? 0xffc532 : 0xc8d2de, { outline: 0.022, emissive: 0x2a3038 });
  base.position.y = 0.11;
  const baseTrim = part(MONUMENT_GEO.lampBaseTrim, 0x9aa6b8, { outline: 0.014, emissive: 0x1a2028 });
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = 0.21;
  g.add(base, baseTrim);

  const glass = new THREE.Mesh(MONUMENT_GEO.lampGlass, LAVA_GLASS_MAT);
  glass.position.y = 0.72;
  glass.castShadow = false;
  glass.renderOrder = 2;
  g.add(glass);

  const cap = part(MONUMENT_GEO.lampCap, 0xc8d2de, { outline: 0.022, emissive: 0x2a3038 });
  cap.position.y = 1.26;
  const capTop = part(MONUMENT_GEO.lampCapTop, 0x9aa6b8, { outline: 0.016, emissive: 0x1a2028 });
  capTop.position.y = 1.38;
  const capVent = part(MONUMENT_GEO.lampBaseTrim, 0x9aa6b8, { outline: 0.012, emissive: 0x1a2028 });
  capVent.rotation.x = Math.PI / 2;
  capVent.position.y = 1.22;
  capVent.scale.setScalar(0.78);
  g.add(cap, capTop, capVent);

  // 3 glowing molten wax blobs inside the glass, gently bobbed vertically by WorldView (not Z-spun as a pinwheel).
  const lavaWax = new THREE.Group();
  lavaWax.name = 'lavaWax';
  lavaWax.position.y = 0.24;
  const hotWax = toon(0xff5a14, { emissive: 0xe83f08 });
  const goldWax = toon(0xffd24a, { emissive: 0x9a5a00 });
  const blobA = new THREE.Mesh(MONUMENT_GEO.lampWaxBig, hotWax);
  blobA.position.set(0, 0.13, 0.02);
  blobA.scale.set(1.05, 0.78, 1.0);
  blobA.userData.baseY = 0.13;
  const blobB = new THREE.Mesh(MONUMENT_GEO.lampWaxMid, goldWax);
  blobB.position.set(0.04, 0.44, 0.02);
  blobB.scale.set(1.1, 0.9, 1.0);
  blobB.userData.baseY = 0.44;
  const blobC = new THREE.Mesh(MONUMENT_GEO.lampWaxSmall, hotWax);
  blobC.position.set(-0.03, 0.71, 0.02);
  blobC.scale.set(1.15, 0.9, 1.0);
  blobC.userData.baseY = 0.71;
  lavaWax.add(blobA, blobB, blobC);
  g.add(lavaWax);

  addMountsAndDevotion(g, [0.46, 1.16, 0.04], [0, 0.62, 0.22], tier, 1.64, 1.76);
  return g;
}

function buildGoldenGaryMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();

  const shadow = makeContactShadow(0.62, 0.44);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Tiered marble & gold museum pedestal.
  const marbleBase = part(MONUMENT_GEO.marbleBase, 0xf2ede2, { outline: 0.022 });
  marbleBase.position.y = 0.09;
  const trimBot = part(MONUMENT_GEO.goldTrim, 0xffc532, { outline: 0.016, emissive: 0x5c3800 });
  trimBot.position.y = 0.22;
  const pedestal = part(MONUMENT_GEO.marblePedestal, 0xf7f3ea, { outline: 0.02 });
  pedestal.position.y = 0.49;
  const trimTop = part(MONUMENT_GEO.goldTrim, 0xffd24a, { outline: 0.016, emissive: 0x6b4100 });
  trimTop.position.y = 0.74;
  const plaque = part(MONUMENT_GEO.plaque, 0xffd24a, { outline: 0.012, castShadow: false, emissive: 0x6b4100 });
  plaque.position.set(0, 0.48, 0.24);
  g.add(marbleBase, trimBot, pedestal, trimTop, plaque);

  // Solid 24-karat sculpted mini-Gary figurine pointing heroically upward toward the sun.
  const statue = new THREE.Group();
  statue.position.y = 0.79;
  const goldMain = 0xffd24a;
  const goldBright = 0xffe882;
  const goldEmissive = 0x7a4c00;
  const goldBrightEmissive = 0x996600;

  for (const side of [-1, 1] as const) {
    const boot = part(MONUMENT_GEO.statueBoot, goldMain, { outline: 0.014, emissive: goldEmissive });
    boot.position.set(side * 0.1, 0.045, 0.02);
    const leg = part(MONUMENT_GEO.statueLeg, goldMain, { outline: 0.014, emissive: goldEmissive });
    leg.position.set(side * 0.095, 0.21, 0);
    leg.rotation.z = -side * 0.08;
    statue.add(boot, leg);
  }

  const torso = part(MONUMENT_GEO.statueTorso, goldBright, { outline: 0.018, emissive: goldBrightEmissive });
  torso.position.y = 0.48;
  const collar = part(MONUMENT_GEO.statueCollar, goldMain, { outline: 0.012, emissive: goldEmissive });
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.65;
  const cape = part(MONUMENT_GEO.statueCape, goldMain, { outline: 0.015, emissive: goldEmissive });
  cape.position.set(-0.04, 0.46, -0.14);
  cape.rotation.x = 0.26;
  cape.scale.set(1.05, 1.0, 0.52);
  statue.add(torso, collar, cape);

  // Left arm resting confidently on hip.
  const leftArm = part(MONUMENT_GEO.statueArm, goldMain, { outline: 0.013, emissive: goldEmissive });
  leftArm.position.set(-0.19, 0.48, 0.02);
  leftArm.rotation.z = 0.45;
  // Right arm pointing heroically upward toward the sun!
  const rightArm = part(MONUMENT_GEO.statueArm, goldBright, { outline: 0.014, emissive: goldBrightEmissive });
  rightArm.position.set(0.22, 0.72, 0.04);
  rightArm.rotation.z = -0.68;
  const rightHand = part(MONUMENT_GEO.statueHand, goldBright, { outline: 0.012, emissive: goldBrightEmissive });
  rightHand.position.set(0.34, 0.85, 0.05);
  statue.add(leftArm, rightArm, rightHand);

  // Sculpted head + signature beanie in gleaming gold.
  const head = part(MONUMENT_GEO.statueHead, goldBright, { outline: 0.018, emissive: goldBrightEmissive });
  head.position.y = 0.81;
  const hat = part(MONUMENT_GEO.beanieDome, goldMain, { outline: 0.014, emissive: goldEmissive });
  hat.position.y = 0.88;
  hat.scale.setScalar(0.92);
  const brim = part(MONUMENT_GEO.beanieBrim, goldMain, { outline: 0.012, emissive: goldEmissive });
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.88;
  brim.scale.setScalar(0.92);
  const pom = part(MONUMENT_GEO.beaniePom, goldBright, { outline: 0.01, emissive: goldBrightEmissive });
  pom.position.y = 1.07;
  statue.add(head, hat, brim, pom);
  g.add(statue);

  // Permanent floating 24k halo above Golden Gary's head (always present even at Tier 0/1).
  const statueHalo = new THREE.Mesh(
    MONUMENT_GEO.statueHalo,
    toon(0xfff2a0, { emissive: 0xffc532 }),
  );
  statueHalo.name = 'statueHalo';
  statueHalo.rotation.x = Math.PI / 2;
  statueHalo.position.set(0, 1.98, 0);
  statueHalo.userData.baseY = 1.98;
  g.add(statueHalo);

  addMountsAndDevotion(g, [0.42, 0.76, 0.08], [0, 1.46, 0.14], tier, 1.98, 2.02);
  const devotionHalo = g.getObjectByName('devotionHalo');
  if (devotionHalo) {
    // Frame the statue's permanent inner halo as a wider concentric celestial crown at Devotion Tier 2/3.
    devotionHalo.scale.setScalar(tier >= 3 ? 1.48 : 1.32);
  }
  return g;
}

function buildOasisMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.6, 0.44);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Sandstone basin rim with a bright flickering turquoise mirage puddle inside.
  const basin = part(MONUMENT_GEO.oasisBasin, gilded ? 0xf2d288 : 0xd9b37a, { outline: 0.022 });
  basin.position.y = 0.14;
  const rim = part(MONUMENT_GEO.oasisRim, gilded ? 0xffd76a : 0xcba36a, { outline: 0.014 });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.255;
  g.add(basin, rim);
  for (const [x, z, scale, tone] of [
    [-0.55, -0.18, 0.9, 0xc9a36d],
    [0.56, -0.22, 0.78, 0xe0bf88],
    [0.1, -0.34, 0.68, 0xc39a63],
  ] as const) {
    const rock = part(MONUMENT_GEO.oasisRock, tone, { outline: 0.016 });
    rock.position.set(x, 0.07, z);
    rock.scale.set(scale, scale * 0.7, scale);
    rock.rotation.set(0.2, x * 2.1, z);
    g.add(rock);
  }

  const water = new THREE.Group();
  water.name = 'flame';
  water.position.set(0, 0.285, 0.02);
  const pool = new THREE.Mesh(
    MONUMENT_GEO.oasisWater,
    toon(0x16d9d6, { emissive: 0x0b9ea8 }),
  );
  const shimmer = new THREE.Mesh(
    MONUMENT_GEO.oasisWater,
    toon(0x8ff8f2, { emissive: 0x34c7cc, transparent: true, opacity: 0.55 }),
  );
  shimmer.scale.set(0.68, 1.15, 0.68);
  shimmer.position.y = 0.035;
  const rippleA = new THREE.Mesh(MONUMENT_GEO.oasisRipple, toon(0xd6fffb, { emissive: 0x68e4e2 }));
  rippleA.rotation.x = Math.PI / 2;
  rippleA.position.y = 0.05;
  const rippleB = rippleA.clone();
  rippleB.scale.setScalar(0.58);
  rippleB.position.y = 0.053;
  water.add(pool, shimmer, rippleA, rippleB);
  g.add(water);

  // Tiny inflatable swim ring bobbing on the mirage puddle.
  const ring = part(MONUMENT_GEO.oasisRing, gilded ? 0xffd76a : 0xffe066, { outline: 0.012, castShadow: false });
  ring.rotation.set(Math.PI / 2, 0.2, 0.1);
  ring.position.set(-0.18, 0.305, 0.12);
  ring.scale.set(1.18, 1.18, 1.18);
  g.add(ring);

  // Leaning toy palm tree in the back corner, complete with crown fronds & coconuts.
  const palm = new THREE.Group();
  palm.position.set(0.36, 0.2, -0.02);
  palm.rotation.z = -0.16;
  const trunk = part(MONUMENT_GEO.oasisPalmTrunk, gilded ? 0xd9a441 : 0x9a6a3c, { outline: 0.016 });
  trunk.position.y = 0.46;
  palm.add(trunk);
  const crown = new THREE.Group();
  crown.position.set(0, 0.94, 0.04);
  const frondAngles = [-1.15, -0.58, 0, 0.58, 1.15] as const;
  frondAngles.forEach((angle, i) => {
    const frond = part(MONUMENT_GEO.oasisPalmFrond, i % 2 === 0 ? 0x2ea85e : 0x1f7f44, {
      outline: 0.012,
      emissive: 0x0b3f24,
      castShadow: false,
    });
    frond.position.set(Math.sin(angle) * 0.2, Math.cos(angle) * 0.2, (i - 2) * 0.025);
    frond.rotation.z = -angle;
    frond.scale.set(0.9, 0.95, 0.55);
    crown.add(frond);
  });
  for (const [x, z] of [[-0.055, 0.08], [0.055, 0.06]] as const) {
    const coconut = part(MONUMENT_GEO.oasisCoconut, 0x7a4726, { outline: 0.01, castShadow: false });
    coconut.position.set(x, 0.01, z);
    crown.add(coconut);
  }
  palm.add(crown);
  g.add(palm);

  // Tiny striped beach towel spread beside the basin.
  const towel = new THREE.Group();
  towel.position.set(-0.46, 0.035, 0.34);
  towel.rotation.y = 0.32;
  const clothBase = new THREE.Mesh(MONUMENT_GEO.oasisTowel, toon(0xfff3d6));
  towel.add(clothBase);
  for (let i = 0; i < 4; i++) {
    const stripe = new THREE.Mesh(MONUMENT_GEO.oasisTowelStripe, toon(i % 2 === 0 ? 0x45d6cc : 0xff8f6b));
    stripe.position.set(0, 0.021, -0.075 + i * 0.05);
    towel.add(stripe);
  }
  g.add(towel);

  addMountsAndDevotion(g, [0.52, 1.06, 0.04], [0, 0.62, 0.22], tier, 1.66, 1.78);
  return g;
}

function buildApprovedStampMonument(tier: ShrineTier): THREE.Group {
  const g = new THREE.Group();
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.62, 0.44);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Marble & Heaven HR navy tiers.
  const base = part(MONUMENT_GEO.stampBase, gilded ? 0xffe7a0 : 0xe6dfd1, { outline: 0.022 });
  base.position.y = 0.075;
  const baseTrim = part(MONUMENT_GEO.stampBaseTrim, gilded ? 0xffc532 : 0x2f4570, { outline: 0.014, emissive: 0x0c1730 });
  baseTrim.position.y = 0.17;
  const pedestal = part(MONUMENT_GEO.stampPedestal, 0xf0eadf, { outline: 0.02 });
  pedestal.position.y = 0.39;
  const navyBand = part(MONUMENT_GEO.stampNavyBand, gilded ? 0xffc532 : 0x2f4570, { outline: 0.014, emissive: 0x0c1730 });
  navyBand.position.y = 0.61;
  const topCap = part(MONUMENT_GEO.stampTopCap, 0xf7f3ea, { outline: 0.018 });
  topCap.position.y = 0.73;
  g.add(base, baseTrim, pedestal, navyBand, topCap);

  // Glowing golden FORM 27B parchment slab with red ink seal ring.
  const parchment = new THREE.Group();
  parchment.position.set(0, 1.14, 0.03);
  parchment.rotation.z = -0.07;
  const frame = part(MONUMENT_GEO.parchmentFrame, 0xffc532, { outline: 0.018, emissive: 0x6b4100 });
  const slab = part(MONUMENT_GEO.parchmentSlab, 0xffe7a0, { outline: 0.016, emissive: 0x7a5200 });
  slab.position.z = 0.03;
  const label = new THREE.Mesh(MONUMENT_GEO.parchmentLabel, getParchmentLabelMat());
  label.position.set(0, 0, 0.072);
  label.castShadow = false;
  label.receiveShadow = false;
  const seal = new THREE.Mesh(MONUMENT_GEO.sealRing, toon(0xd9382e, { emissive: 0x7a110d }));
  seal.position.set(0.13, -0.19, 0.078);
  seal.scale.setScalar(0.68);
  parchment.add(frame, slab, label, seal);
  g.add(parchment);

  // Oversized tilted mahogany-and-red rubber stamp crowning the form, with brass collar + handle.
  const stamp = new THREE.Group();
  stamp.position.set(-0.03, 1.71, 0.09);
  stamp.rotation.set(0.12, -0.1, -0.3);
  const body = part(MONUMENT_GEO.stampBody, 0x7a2f24, { outline: 0.022, emissive: 0x240907 });
  const rubber = part(MONUMENT_GEO.stampRubber, 0xd9382e, { outline: 0.018, emissive: 0x4a0b09 });
  rubber.position.y = -0.165;
  const collar = part(MONUMENT_GEO.stampCollar, 0xd9a441, { outline: 0.014, emissive: 0x4a2f00 });
  collar.position.y = 0.19;
  const handle = part(MONUMENT_GEO.stampHandle, 0x8a3a2b, { outline: 0.016, emissive: 0x240907 });
  handle.position.y = 0.4;
  const knob = part(MONUMENT_GEO.stampKnob, 0x7a2f24, { outline: 0.02, emissive: 0x240907 });
  knob.position.y = 0.59;
  knob.scale.set(1.1, 0.85, 1.1);
  stamp.add(body, rubber, collar, handle, knob);
  g.add(stamp);

  addMountsAndDevotion(g, [0.5, 1.14, 0.06], [0, 1.08, 0.22], tier, 2.5, 2.62);
  return g;
}

/** Build one of the 9 unlockable 3D Shrine Monuments (classic cairn lives in landmarks.ts). */
export function buildShrineMonument(
  monument: Exclude<ShrineMonumentId, 'classic'>,
  pal: ShrineBiomePalette,
  tier: ShrineTier,
): THREE.Group {
  switch (monument) {
    case 'campfire':
      return buildCampfireMonument(pal, tier);
    case 'snowman':
      return buildSnowmanMonument(pal, tier);
    case 'watercooler':
      return buildWatercoolerMonument(tier);
    case 'neonhalo':
      return buildNeonHaloMonument(tier);
    case 'tikiAltar':
      return buildTikiAltarMonument(tier);
    case 'magmaLamp':
      return buildMagmaLampMonument(tier);
    case 'goldengary':
      return buildGoldenGaryMonument(tier);
    case 'oasis':
      return buildOasisMonument(tier);
    case 'approvedStamp':
      return buildApprovedStampMonument(tier);
  }
}

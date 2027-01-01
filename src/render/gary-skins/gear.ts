import * as THREE from 'three';
import type { GarySkinId } from '../../sim/citations';
import { toon } from '../materials';
import { SKIN_RECIPES } from './recipes';
import {
  GOLD_GLOW_MAT,
  SILVER_GLOW_MAT,
  WIZARD_ORB_MAT,
  basicGlow,
  cloth,
  geo,
  makeStarGeometry,
  mesh,
  thin,
} from './shared';
import type { GaryPalette } from './types';

export {
  makeBeekeeperEmblem,
  makeClassicEmblem,
  makeCloudHopperEmblem,
  makeCrashTestEmblem,
  makeDeityEmblem,
  makeExecutiveEmblem,
  makeExplorerEmblem,
  makeNomadEmblem,
  makeSafetyEmblem,
  makeSilverEmblem,
  makeSkiProEmblem,
  makeStuntEmblem,
  makeTikiEmblem,
  makeTinfoilEmblem,
  makeTouristEmblem,
  makeWizardEmblem,
} from './emblems';

/** Chest artwork is real geometry so it stays crisp in both the game camera and summit photos. */
export function makeChestEmblem(skinId: GarySkinId): THREE.Group {
  const badge = SKIN_RECIPES[skinId].makeEmblem();
  badge.name = `chest-emblem-${skinId}`;
  return badge;
}

export interface BootOptions {
  scaleY?: number;
  laces?: boolean;
  flipFlopStrap?: number;
  buckle?: number;
  steelToe?: number;
  cuff?: boolean;
  leatherWraps?: number;
  moonCuff?: number;
}

export function makeBootWith(p: GaryPalette, options: BootOptions = {}): THREE.Group {
  const boot = new THREE.Group();
  const upper = mesh(geo('boot-upper', () => {
    const g = new THREE.CapsuleGeometry(0.072, 0.1, 4, 12);
    g.rotateX(Math.PI / 2);
    return g;
  }), p.boot, 0.02);
  upper.position.set(0, 0.008, 0.005);
  upper.scale.set(1, options.scaleY ?? 0.72, 1);
  boot.add(upper);
  const sole = mesh(geo('boot-sole', () => new THREE.BoxGeometry(0.15, 0.03, 0.25)), p.sole, 0.015);
  sole.position.y = -0.04;
  boot.add(sole);
  if (options.flipFlopStrap !== undefined) {
    const strap = thin(new THREE.Mesh(geo('flipflop-strap', () => new THREE.TorusGeometry(0.065, 0.013, 5, 10, Math.PI)), toon(options.flipFlopStrap)));
    strap.position.set(0, 0.045, 0.035);
    strap.rotation.set(Math.PI / 2, 0, 0);
    boot.add(strap);
  } else if (options.laces !== false) {
    for (const z of [0, 0.045]) {
      const lace = new THREE.Mesh(geo('boot-lace', () => new THREE.BoxGeometry(0.08, 0.012, 0.014)), toon(p.lace));
      lace.position.set(0, 0.05, z);
      boot.add(lace);
    }
  }
  if (options.buckle !== undefined) {
    const buckle = new THREE.Mesh(geo('wizard-boot-buckle', () => new THREE.BoxGeometry(0.095, 0.055, 0.018)), toon(options.buckle));
    buckle.position.set(0, 0.055, 0.035);
    boot.add(buckle);
  }
  if (options.steelToe !== undefined) {
    const toe = mesh(geo('safety-steel-toe', () => new THREE.BoxGeometry(0.145, 0.06, 0.07)), options.steelToe, 0.01);
    toe.position.set(0, 0.005, 0.09);
    boot.add(toe);
  }
  if (options.cuff) {
    const cuff = new THREE.Mesh(geo('ski-boot-cuff', () => new THREE.CylinderGeometry(0.078, 0.078, 0.07, 12)), toon(p.sole));
    cuff.position.y = 0.065;
    boot.add(cuff);
  }
  if (options.leatherWraps !== undefined) {
    for (const [z, tilt] of [[-0.015, -0.18], [0.045, 0.18]] as const) {
      const wrap = thin(new THREE.Mesh(
        geo('nomad-boot-wrap', () => new THREE.TorusGeometry(0.064, 0.011, 5, 10)),
        toon(options.leatherWraps),
      ));
      wrap.rotation.set(Math.PI / 2, 0, tilt);
      wrap.position.set(0, 0.035, z);
      boot.add(wrap);
    }
  }
  if (options.moonCuff !== undefined) {
    const cuff = thin(new THREE.Mesh(
      geo('exec-moon-boot-cuff', () => new THREE.TorusGeometry(0.074, 0.017, 6, 12)),
      toon(options.moonCuff, { emissive: 0x22334f }),
    ));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.068;
    boot.add(cuff);
    const glint = thin(new THREE.Mesh(
      geo('exec-moon-boot-glint', () => new THREE.OctahedronGeometry(0.017, 0)),
      basicGlow(0xdcecff, 0.9),
    ));
    glint.position.set(-0.07, 0.064, 0.025);
    boot.add(glint);
  }
  return boot;
}

/** One centred boot, shared with the lost-boot souvenir view. */
export function makeSkinBoot(skinId: GarySkinId): THREE.Object3D {
  const recipe = SKIN_RECIPES[skinId];
  const boot = recipe.makeBoot ? recipe.makeBoot(recipe.palette) : makeBootWith(recipe.palette);
  boot.name = `gary-boot-${skinId}`;
  return boot;
}

export interface PackRollOptions {
  segments?: number;
  stripeColor?: number;
  tiltStripes?: boolean;
}

export function makePackRollWith(p: GaryPalette, options: PackRollOptions = {}): THREE.Group {
  const roll = new THREE.Group();
  const segments = options.segments ?? 10;
  const body = cloth(geo(`pack-roll-body:${segments}`, () => new THREE.CylinderGeometry(0.073, 0.073, 0.44, segments)), p.roll);
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.155;
  roll.add(body);
  if (options.stripeColor !== undefined) {
    for (const x of [-0.15, -0.05, 0.05, 0.15]) {
      const stripe = new THREE.Mesh(geo('pack-roll-stripe', () => new THREE.CylinderGeometry(0.076, 0.076, 0.035, 10, 1, true)), toon(options.stripeColor));
      stripe.rotation.z = Math.PI / 2 + (options.tiltStripes ? 0.18 : 0);
      stripe.position.set(x, 0.155, 0);
      roll.add(stripe);
    }
  }
  return roll;
}

export function makeCloudPackRoll(): THREE.Group {
  const roll = new THREE.Group();
  const puffGeo = geo('cloud-roll-puff', () => new THREE.SphereGeometry(0.09, 10, 7));
  for (let i = 0; i < 5; i++) {
    const puff = cloth(puffGeo, 0xeef6ff, { outline: 0.01 });
    puff.position.set((i - 2) * 0.09, 0.155 + (i % 2) * 0.018, 0);
    puff.scale.set(1, 0.78, 0.8);
    roll.add(puff);
  }
  return roll;
}

export function makeNomadPackRoll(p: GaryPalette): THREE.Group {
  const roll = makePackRollWith(p, { stripeColor: 0x2b9c98, segments: 8 });
  // Brass-capped desert canteen strapped to the bedroll's sun-facing end.
  const canteen = mesh(geo('nomad-roll-canteen', () => new THREE.CylinderGeometry(0.054, 0.06, 0.12, 8)), 0xa87844, 0.012);
  canteen.position.set(0.285, 0.155, 0.015);
  const cap = thin(new THREE.Mesh(geo('nomad-roll-canteen-cap', () => new THREE.CylinderGeometry(0.022, 0.024, 0.034, 8)), toon(0xe8c56d, { emissive: 0x5a3f00 })));
  cap.position.set(0.285, 0.23, 0.015);
  const strap = thin(new THREE.Mesh(geo('nomad-roll-canteen-strap', () => new THREE.TorusGeometry(0.06, 0.01, 5, 10)), toon(0x5d3f26)));
  strap.rotation.x = Math.PI / 2;
  strap.position.set(0.285, 0.155, 0.015);
  roll.add(canteen, cap, strap);
  return roll;
}

export function makeExecutivePackRoll(): THREE.Group {
  const roll = new THREE.Group();
  // Structured leather briefcase instead of a bedroll, complete with twin brass latches and a handle.
  const body = cloth(geo('exec-briefcase-body', () => new THREE.BoxGeometry(0.42, 0.14, 0.14)), 0x4d3426, { outline: 0.016 });
  body.position.y = 0.155;
  const panel = thin(new THREE.Mesh(geo('exec-briefcase-panel', () => new THREE.BoxGeometry(0.34, 0.074, 0.012)), toon(0x6b4a34)));
  panel.position.set(0, 0.155, 0.073);
  const handle = thin(new THREE.Mesh(geo('exec-briefcase-handle', () => new THREE.TorusGeometry(0.072, 0.014, 5, 12, Math.PI)), toon(0x8a5a32)));
  handle.position.set(0, 0.225, 0.02);
  roll.add(body, panel, handle);
  for (const x of [-0.115, 0.115]) {
    const latch = thin(new THREE.Mesh(geo('exec-briefcase-latch', () => new THREE.BoxGeometry(0.034, 0.03, 0.018)), toon(0xd9a33a, { emissive: 0x5c3a00 })));
    latch.position.set(x, 0.198, 0.074);
    roll.add(latch);
  }
  return roll;
}

/** Bedroll variants sit at the same pack anchor as Gary's classic orange roll. */
export function makePackRoll(skinId: GarySkinId): THREE.Object3D {
  const recipe = SKIN_RECIPES[skinId];
  const roll = recipe.makePackRoll ? recipe.makePackRoll(recipe.palette) : makePackRollWith(recipe.palette);
  roll.name = `pack-roll-${skinId}`;
  return roll;
}

function mugShell(mug: THREE.Group, bodyColor: number, rimColor: number, drinkColor = 0x3f2414) {
  const pivot = new THREE.Group();
  const body = mesh(geo('mug-body', () => new THREE.CylinderGeometry(0.046, 0.042, 0.078, 10)), bodyColor, 0.012);
  body.castShadow = false;
  const rim = thin(new THREE.Mesh(geo('mug-rim', () => new THREE.TorusGeometry(0.045, 0.008, 5, 10)), toon(rimColor)));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.036;
  const drink = thin(new THREE.Mesh(geo('mug-drink', () => new THREE.CircleGeometry(0.038, 8)), toon(drinkColor)));
  drink.rotation.x = -Math.PI / 2;
  drink.position.y = 0.034;
  const handle = new THREE.Mesh(geo('mug-handle', () => new THREE.TorusGeometry(0.026, 0.008, 5, 8, Math.PI * 1.4)), toon(rimColor));
  handle.position.x = -0.048;
  handle.rotation.z = Math.PI / 2;
  for (const object of [body, rim, drink, handle]) object.position.y -= 0.04;
  pivot.add(body, rim, drink, handle);
  mug.add(pivot);
  return pivot;
}

function fillDefaultMug(
  mug: THREE.Group,
  palette: GaryPalette,
  colors?: readonly [body: number, rim: number, drink: number],
): THREE.Group {
  const [body, rim, drink] = colors ?? [palette.shirt, palette.sockStripe, 0x3f2414];
  return mugShell(mug, body, rim, drink);
}

export function fillWizardMug(mug: THREE.Group): void {
  const orb = new THREE.Mesh(geo('wizard-orb', () => new THREE.IcosahedronGeometry(0.055, 2)), WIZARD_ORB_MAT);
  orb.position.y = -0.015;
  mug.add(orb);
  const base = new THREE.Mesh(geo('wizard-orb-base', () => new THREE.TorusGeometry(0.045, 0.01, 5, 12)), toon(0xd6a936));
  base.rotation.x = Math.PI / 2;
  base.position.y = -0.065;
  mug.add(base);
}

export function fillSilverMug(mug: THREE.Group): void {
  const cup = mesh(geo('deity-chalice-cup', () => new THREE.CylinderGeometry(0.055, 0.028, 0.07, 12)), 0xd6e1ee, 0.01);
  cup.position.y = -0.015;
  const stem = new THREE.Mesh(geo('deity-chalice-stem', () => new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8)), SILVER_GLOW_MAT);
  stem.position.y = -0.07;
  const foot = new THREE.Mesh(geo('deity-chalice-foot', () => new THREE.CylinderGeometry(0.045, 0.05, 0.015, 12)), SILVER_GLOW_MAT);
  foot.position.y = -0.1;
  mug.add(cup, stem, foot);
}

export function fillDeityMug(mug: THREE.Group): void {
  const cup = mesh(geo('deity-chalice-cup', () => new THREE.CylinderGeometry(0.055, 0.028, 0.07, 12)), 0xffd24a, 0.01);
  cup.position.y = -0.015;
  const stem = new THREE.Mesh(geo('deity-chalice-stem', () => new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8)), GOLD_GLOW_MAT);
  stem.position.y = -0.07;
  const foot = new THREE.Mesh(geo('deity-chalice-foot', () => new THREE.CylinderGeometry(0.045, 0.05, 0.015, 12)), GOLD_GLOW_MAT);
  foot.position.y = -0.1;
  mug.add(cup, stem, foot);
}

export function fillNomadMug(mug: THREE.Group, palette: GaryPalette): void {
  const pivot = fillDefaultMug(mug, palette, [0x3a9e99, 0xe8c56d, 0x8a5a32]);
  pivot.rotation.z = 0.07;
}

export function fillExecutiveMug(mug: THREE.Group, palette: GaryPalette): void {
  const pivot = fillDefaultMug(mug, palette, [0x2b2f3d, 0xd9a33a, 0x2a1810]);
  const band = thin(new THREE.Mesh(geo('exec-mug-band', () => new THREE.TorusGeometry(0.044, 0.007, 5, 10)), toon(0xd9a33a, { emissive: 0x4a2f00 })));
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.032;
  pivot.add(band);
}

export function fillTouristMug(mug: THREE.Group): void {
  const coconut = mesh(geo('coconut-mug', () => new THREE.SphereGeometry(0.055, 10, 8)), 0x8b5a32, 0.01);
  coconut.scale.y = 0.9;
  coconut.position.y = -0.035;
  mug.add(coconut);
  const straw = new THREE.Mesh(geo('coconut-straw', () => new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6)), toon(0xff7e79));
  straw.position.set(0.025, 0.04, 0);
  straw.rotation.z = -0.25;
  mug.add(straw);
}

export function fillCrashTestMug(mug: THREE.Group, palette: GaryPalette): void {
  const pivot = fillDefaultMug(mug, palette, [0x8b939d, 0x454a57, 0x2d251f]);
  pivot.rotation.z = 0.12;
}

export function fillStuntMug(mug: THREE.Group, palette: GaryPalette): void {
  const pivot = fillDefaultMug(mug, palette, [0xf7f4ec, 0xd63638, 0x3f2414]);
  for (let i = 0; i < 4; i++) {
    const square = new THREE.Mesh(geo('checkered-mug-square', () => new THREE.BoxGeometry(0.018, 0.018, 0.008)), toon(i % 2 ? 0x2861a8 : 0x17191f));
    square.position.set((i % 2 - 0.5) * 0.02, -0.025 - Math.floor(i / 2) * 0.02, 0.044);
    pivot.add(square);
  }
}

/** Mug/orb/chalice variants all retain the same animated mug joint. */
export function fillSkinMug(mug: THREE.Group, skinId: GarySkinId): void {
  const recipe = SKIN_RECIPES[skinId];
  mug.name = `pack-mug-${skinId}`;
  if (recipe.fillMug) recipe.fillMug(mug, recipe.palette);
  else fillDefaultMug(mug, recipe.palette, recipe.mugColors);
}

export function addPennant(pack: THREE.Group, color: number) {
  const pole = mesh(geo('pennant-pole', () => new THREE.CylinderGeometry(0.012, 0.012, 0.74, 6)), 0x59402d, false);
  pole.position.set(0, 0.29, -0.18);
  pole.rotation.x = -0.42;
  const flag = mesh(geo('pennant-cloth', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.32, -0.1);
    shape.lineTo(0, -0.21);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false });
  }), color);
  flag.rotation.y = Math.PI / 2;
  flag.position.y = 0.36;
  const star = new THREE.Mesh(makeStarGeometry(0.055), GOLD_GLOW_MAT);
  star.position.set(0.09, -0.1, 0.018);
  flag.add(star);
  pole.add(flag);
  pack.add(pole);
}

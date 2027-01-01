import * as THREE from 'three';
import type { GarySkinId } from '../../sim/citations';
import { toon, toonCraft } from '../materials';
import { SKIN_RECIPES } from './recipes';
import {
  VEIL_MAT,
  basicGlow,
  cloth,
  geo,
  makeStarGeometry,
  mesh,
  positioned,
  thin,
} from './shared';

export { makeExecutiveHat, makeExplorerHat, makeNomadHat, makeTikiHat } from './hats-specialty';

function makeBeanieShell(capColor: number, cuffColor: number, stripeColor: number, pomColor: number, emissive = 0): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.058, -0.02);
  crown.rotation.x = -0.25;
  hat.add(crown);
  const cap = cloth(geo('beanie-cap', () => new THREE.SphereGeometry(0.26, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45)), capColor, { emissive });
  thin(cap);
  crown.add(cap);
  const cuff = cloth(
    geo('beanie-cuff', () => new THREE.CylinderGeometry(0.262, 0.268, 0.07, 18, 1, true)),
    cuffColor,
    { outline: 0.022, side: THREE.DoubleSide, emissive },
  );
  cuff.position.y = 0.025;
  thin(cuff);
  crown.add(cuff);
  const stripe = thin(new THREE.Mesh(
    geo('beanie-stripe', () => new THREE.CylinderGeometry(0.224, 0.242, 0.028, 18, 1, true)),
    toonCraft(stripeColor, 'cloth', { side: THREE.DoubleSide, emissive }),
  ));
  stripe.position.y = 0.105;
  crown.add(stripe);
  const pom = mesh(geo('beanie-pom', () => new THREE.IcosahedronGeometry(0.082, 1)), pomColor);
  pom.position.y = 0.27;
  thin(pom);
  crown.add(pom);
  return hat;
}

export function makeClassicHat(): THREE.Group {
  return makeBeanieShell(0xe0473c, 0xc63a30, 0xfff1dc, 0xffffff);
}

/** High-contrast team beanie (Gold P1 / Sky-Blue P2) with subtle rim halo for Double Booking. */
export function makeTeamBeanie(colorHex: number): THREE.Group {
  const base = new THREE.Color(colorHex);
  const cuffHex = base.clone().multiplyScalar(0.76).getHex();
  const emissiveHex = base.clone().multiplyScalar(0.28).getHex();
  const hat = makeBeanieShell(colorHex, cuffHex, 0xfff8e6, 0xffffff, emissiveHex);
  const crown = hat.children[0];
  if (crown) {
    const rim = thin(new THREE.Mesh(
      geo('team-beanie-halo', () => new THREE.TorusGeometry(0.278, 0.015, 6, 22)),
      basicGlow(colorHex, 0.85),
    ));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.032;
    crown.add(rim);
  }
  return hat;
}

// Note on hat-local coordinates (hat is attached at head y = 0.23):
// Gary's skull is r=0.25 centered at head y=0.20 (so hat y = -0.03), eyes sit at hat y = -0.015..0.0,
// eyebrows sit at hat y = +0.075..+0.092, and top of skull reaches hat y = +0.22.
// Positioning brims/crowns around hat y = +0.08..+0.115 tilted slightly back clears eyes & brows cleanly.

export function makeMarmotHat(): THREE.Group {
  const hood = new THREE.Group();
  const dome = geo('marmot-hood', () => new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, 0, 1.43));
  hood.add(positioned(cloth(dome, 0xb76233), 0, 0.026, 0));
  const oval = geo('marmot-ear', () => new THREE.SphereGeometry(1, 14, 10));
  for (const side of [-1, 1]) {
    const ear = positioned(mesh(oval, 0xb76233), side * 0.206, 0.228, 0);
    ear.scale.set(0.099, 0.104, 0.06);
    const inner = positioned(mesh(oval, 0x773623, false), side * 0.206, 0.228, 0.045);
    inner.scale.set(0.06, 0.065, 0.024);
    hood.add(ear, inner);
  }
  const band = geo('marmot-band', () => new THREE.TorusGeometry(0.258, 0.028, 8, 24));
  const trim = positioned(cloth(band, 0xffda93), 0, 0.079, 0);
  trim.rotation.x = Math.PI / 2;
  hood.add(trim);
  return hood;
}

export function makeTouristHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.102, -0.018);
  crown.rotation.x = -0.14;
  hat.add(crown);
  const brim = cloth(geo('tourist-floppy-brim', () => {
    const g = new THREE.CylinderGeometry(0.35, 0.39, 0.035, 20, 1, false);
    g.scale(1, 1, 0.9);
    return g;
  }), 0xe6c98d);
  brim.position.y = 0.01;
  thin(brim);
  crown.add(brim);
  const bucket = cloth(geo('tourist-bucket-crown', () => new THREE.CylinderGeometry(0.225, 0.275, 0.21, 18, 1, true)), 0xf2dfad, { side: THREE.DoubleSide });
  bucket.position.y = 0.12;
  thin(bucket);
  crown.add(bucket);
  const top = cloth(geo('tourist-bucket-top', () => new THREE.CircleGeometry(0.225, 18)), 0xf2dfad);
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.225;
  thin(top);
  crown.add(top);
  const ribbon = thin(new THREE.Mesh(
    geo('tourist-ribbon', () => new THREE.CylinderGeometry(0.277, 0.28, 0.048, 18, 1, true)),
    toon(0xff7e79),
  ));
  ribbon.position.y = 0.05;
  crown.add(ribbon);
  return hat;
}

export function makeBeekeeperHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.112, -0.012);
  crown.rotation.x = -0.08;
  hat.add(crown);
  const brim = cloth(geo('beekeeper-brim', () => new THREE.CylinderGeometry(0.37, 0.37, 0.034, 20)), 0xe6d5a9);
  brim.position.y = 0.01;
  thin(brim);
  crown.add(brim);
  const pith = cloth(geo('beekeeper-pith', () => new THREE.SphereGeometry(0.252, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.5)), 0xe6d5a9);
  pith.position.y = 0.025;
  thin(pith);
  crown.add(pith);
  const band = thin(new THREE.Mesh(
    geo('beekeeper-band', () => new THREE.CylinderGeometry(0.258, 0.26, 0.045, 18, 1, true)),
    toon(0x6f7f4b),
  ));
  band.position.y = 0.052;
  crown.add(band);
  // Translucent veil drapes neatly from the brim to Gary's collar without clipping his chest.
  const veil = thin(new THREE.Mesh(
    geo('beekeeper-veil', () => new THREE.CylinderGeometry(0.325, 0.345, 0.31, 20, 1, true)),
    VEIL_MAT,
  ));
  veil.position.y = -0.155;
  veil.renderOrder = 3;
  crown.add(veil);
  const lowerRing = thin(new THREE.Mesh(
    geo('beekeeper-veil-ring', () => new THREE.TorusGeometry(0.345, 0.012, 5, 20)),
    toon(0xe6d5a9),
  ));
  lowerRing.rotation.x = Math.PI / 2;
  lowerRing.position.y = -0.31;
  crown.add(lowerRing);
  return hat;
}

export function makeSkiHat(): THREE.Group {
  const hat = makeBeanieShell(0x26d0ce, 0xe83e8c, 0xffe65c, 0xffe65c);
  const crown = hat.children[0] as THREE.Group;
  const goggles = new THREE.Group();
  goggles.position.set(0, 0.068, 0.242);
  goggles.rotation.x = -0.08;
  const frame = mesh(geo('ski-goggle-frame', () => new THREE.BoxGeometry(0.32, 0.105, 0.062)), 0x24345c, 0.016);
  goggles.add(frame);
  for (const x of [-0.078, 0.078]) {
    const lens = thin(new THREE.Mesh(
      geo('ski-goggle-lens', () => new THREE.BoxGeometry(0.125, 0.068, 0.018)),
      toon(0x65e7ef, { emissive: 0x164a62 }),
    ));
    lens.position.set(x, 0, 0.034);
    goggles.add(lens);
  }
  const bridge = thin(new THREE.Mesh(
    geo('ski-goggle-strap', () => new THREE.CylinderGeometry(0.27, 0.27, 0.04, 18, 1, true)),
    toon(0x24345c),
  ));
  bridge.position.y = 0.068;
  crown.add(goggles, bridge);
  return hat;
}

function helmetShell(colorA: number, colorB: number, quartered: boolean): THREE.Group {
  const shell = new THREE.Group();
  if (quartered) {
    for (let i = 0; i < 4; i++) {
      const panel = mesh(geo(`crash-helmet-panel:${i}`, () => new THREE.SphereGeometry(
        0.278, 12, 9, i * Math.PI / 2, Math.PI / 2, 0, Math.PI * 0.52,
      )), i % 2 ? colorA : colorB, 0.014);
      thin(panel);
      shell.add(panel);
    }
  } else {
    const cap = mesh(geo('helmet-shell-dome', () => new THREE.SphereGeometry(0.278, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)), colorA, 0.015);
    thin(cap);
    shell.add(cap);
  }
  const guardGeo = geo('helmet-ear-guard', () => new THREE.CylinderGeometry(0.088, 0.082, 0.035, 12));
  for (const side of [-1, 1]) {
    const guard = mesh(guardGeo, colorB, 0.01);
    guard.rotation.z = Math.PI / 2;
    guard.position.set(side * 0.268, -0.055, -0.01);
    thin(guard);
    shell.add(guard);
  }
  return shell;
}

export function makeCrashHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = helmetShell(0xf4c430, 0x17191f, true);
  crown.position.set(0, 0.082, -0.018);
  crown.rotation.x = -0.14;
  hat.add(crown);
  const rim = thin(new THREE.Mesh(
    geo('crash-helmet-rim', () => new THREE.TorusGeometry(0.276, 0.016, 6, 22)),
    toon(0x17191f),
  ));
  rim.rotation.x = Math.PI / 2;
  crown.add(rim);
  const dot = thin(new THREE.Mesh(geo('crash-ear-dot', () => new THREE.CircleGeometry(0.048, 12)), toon(0xf4c430)));
  dot.position.set(-0.292, -0.055, -0.01);
  dot.rotation.y = -Math.PI / 2;
  crown.add(dot);
  return hat;
}

export function makeTinfoilHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.095, -0.018);
  crown.rotation.set(-0.14, 0, -0.07);
  hat.add(crown);
  const cone = mesh(geo('tinfoil-cone', () => new THREE.ConeGeometry(0.28, 0.48, 7, 2)), 0xd8e2ec, 0.012);
  cone.position.y = 0.24;
  crown.add(cone);
  const brim = thin(new THREE.Mesh(
    geo('tinfoil-curled-brim', () => new THREE.TorusGeometry(0.278, 0.025, 5, 7)),
    toon(0xe6edf5),
  ));
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.015;
  crown.add(brim);
  for (let i = 0; i < 3; i++) {
    const wrinkle = new THREE.Mesh(
      geo(`tinfoil-wrinkle:${i}`, () => new THREE.TorusGeometry(0.185 - i * 0.042, 0.009, 4, 7)),
      toon(0x94a1b0),
    );
    wrinkle.rotation.x = Math.PI / 2;
    wrinkle.rotation.z = i * 0.38;
    wrinkle.position.y = 0.14 + i * 0.095;
    crown.add(wrinkle);
  }
  return hat;
}

export function makeWizardHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.105, -0.018);
  crown.rotation.x = -0.14;
  hat.add(crown);
  const brim = cloth(geo('wizard-brim', () => new THREE.CylinderGeometry(0.38, 0.39, 0.032, 18)), 0x392b7a);
  brim.position.y = 0.01;
  thin(brim);
  crown.add(brim);
  const lowerCone = cloth(geo('wizard-cone-lower', () => new THREE.CylinderGeometry(0.125, 0.265, 0.36, 12)), 0x392b7a);
  lowerCone.position.set(0.025, 0.19, -0.01);
  lowerCone.rotation.z = -0.1;
  crown.add(lowerCone);
  const upperTip = cloth(geo('wizard-cone-tip', () => new THREE.ConeGeometry(0.125, 0.34, 12)), 0x392b7a);
  upperTip.position.set(0.115, 0.48, -0.025);
  upperTip.rotation.z = -0.44;
  crown.add(upperTip);
  const band = thin(new THREE.Mesh(
    geo('wizard-hat-band', () => new THREE.CylinderGeometry(0.242, 0.266, 0.062, 12, 1, true)),
    toon(0xd6a936),
  ));
  band.position.set(0.01, 0.055, -0.005);
  band.rotation.z = -0.07;
  crown.add(band);
  const star = new THREE.Mesh(makeStarGeometry(0.062), toon(0xffdf63, { emissive: 0x614000 }));
  star.position.set(0.01, 0.115, 0.252);
  crown.add(star);
  return hat;
}

export function makeCloudHat(): { hat: THREE.Group; halo: THREE.Object3D } {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.085, -0.012);
  crown.rotation.x = -0.12;
  hat.add(crown);
  const puffGeo = geo('cloud-crown-puff', () => new THREE.SphereGeometry(0.135, 12, 8));
  for (const [x, y, z, s] of [
    [-0.155, 0.095, 0.01, 0.92],
    [-0.055, 0.175, 0.03, 1.16],
    [0.085, 0.165, 0.01, 1.05],
    [0.175, 0.09, -0.01, 0.84],
    [0.0, 0.15, -0.11, 1.08],
  ] as const) {
    const puff = mesh(puffGeo, 0xf5fbff, 0.012);
    puff.position.set(x, y, z);
    puff.scale.setScalar(s);
    crown.add(puff);
  }
  const halo = thin(new THREE.Mesh(
    geo('cloud-crown-halo', () => new THREE.TorusGeometry(0.265, 0.014, 6, 24)),
    toon(0xf0cf7b, { emissive: 0x5a3b00 }),
  ));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.03;
  crown.add(halo);
  return { hat, halo };
}

export function makeSafetyHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.098, -0.015);
  crown.rotation.x = -0.1;
  hat.add(crown);
  const shell = mesh(geo('hard-hat-shell', () => new THREE.SphereGeometry(0.278, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.5)), 0xf5d72d, 0.014);
  thin(shell);
  crown.add(shell);
  const brim = mesh(geo('hard-hat-brim', () => new THREE.CylinderGeometry(0.32, 0.33, 0.032, 18)), 0xf5d72d, 0.01);
  brim.position.y = 0.008;
  thin(brim);
  crown.add(brim);
  const bill = mesh(geo('hard-hat-bill', () => new THREE.BoxGeometry(0.29, 0.028, 0.19)), 0xf5d72d, 0.01);
  bill.position.set(0, 0.012, 0.255);
  thin(bill);
  crown.add(bill);
  const ridge = mesh(geo('hard-hat-ridge', () => new THREE.BoxGeometry(0.055, 0.052, 0.42)), 0xffe861, 0.008);
  ridge.position.y = 0.258;
  crown.add(ridge);
  return hat;
}

export function makeStuntHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = helmetShell(0xf7f4ec, 0xd63638, false);
  crown.position.set(0, 0.082, -0.018);
  crown.rotation.x = -0.14;
  hat.add(crown);
  const stripe = thin(new THREE.Mesh(
    geo('stunt-helmet-stripe', () => new THREE.CylinderGeometry(0.282, 0.282, 0.064, 16, 1, true, -Math.PI * 0.48, Math.PI * 0.96)),
    toon(0xd63638),
  ));
  stripe.rotation.z = Math.PI / 2;
  crown.add(stripe);
  const browStar = new THREE.Mesh(makeStarGeometry(0.055, 0.014), toon(0xffd24a, { emissive: 0x452800 }));
  browStar.position.set(0, 0.14, 0.254);
  browStar.rotation.x = -0.45;
  crown.add(browStar);
  const visor = thin(new THREE.Mesh(
    geo('stunt-visor-curved', () => new THREE.CylinderGeometry(0.292, 0.292, 0.082, 16, 1, true, -Math.PI * 0.32, Math.PI * 0.64)),
    toon(0x284361, { transparent: true, opacity: 0.78 }),
  ));
  visor.position.y = 0.048;
  crown.add(visor);
  return hat;
}

export function makeSilverHat(): { hat: THREE.Group; halo: THREE.Group } {
  const hat = makeBeanieShell(0xd6e1ee, 0x99adc4, 0xf7fbff, 0xf7fbff, 0x162230);
  const halo = new THREE.Group();
  const ring = thin(new THREE.Mesh(
    geo('deity-halo-ring', () => new THREE.TorusGeometry(0.21, 0.026, 8, 28)),
    toon(0xe6f1ff, { emissive: 0x3b5878 }),
  ));
  ring.rotation.x = Math.PI / 2;
  halo.add(ring);
  halo.position.y = 0.44;
  hat.add(halo);
  return { hat, halo };
}

export function makeDeityHat(): { hat: THREE.Group; halo: THREE.Group } {
  const hat = makeBeanieShell(0xffd24a, 0xe5a620, 0xfff8d6, 0xfff8d6, 0x402000);
  const halo = new THREE.Group();
  const ring = thin(new THREE.Mesh(
    geo('deity-halo-ring', () => new THREE.TorusGeometry(0.21, 0.026, 8, 28)),
    toon(0xffdf62, { emissive: 0x9a5a00 }),
  ));
  ring.rotation.x = Math.PI / 2;
  halo.add(ring);
  halo.position.y = 0.44;
  hat.add(halo);
  return { hat, halo };
}

/** All headgear shares the beanie souvenir contract: local y=0 is the bottom rim. */
export function makeSkinHat(skinId: GarySkinId): THREE.Group {
  const hat = SKIN_RECIPES[skinId].makeHat();
  hat.name = `gary-hat-${skinId}`;
  return hat;
}

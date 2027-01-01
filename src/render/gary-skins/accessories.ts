import * as THREE from 'three';
import type { GarySkinId } from '../../sim/citations';
import { toon } from '../materials';
import { SKIN_RECIPES } from './recipes';
import {
  GLINT_MAT,
  GOLD_GLOW_MAT,
  SILVER_GLOW_MAT,
  WIZARD_ORB_MAT,
  cloth,
  geo,
  geometryCache,
  makeStarGeometry,
  mesh,
  positioned,
  thin,
} from './shared';
import type { AccessoryRig, GaryPalette, GarySkinExtras } from './types';

function addSunglasses(head: THREE.Group) {
  const glasses = new THREE.Group();
  glasses.name = 'tourist-face-accessories';
  // Front lenses sit cleanly in front of Gary's pupils (z <= 0.288) so eyes never poke through.
  const lensGeo = geo('tourist-sunglass-lens', () => new THREE.BoxGeometry(0.135, 0.088, 0.02));
  const shineGeo = geo('tourist-sunglass-shine', () => new THREE.BoxGeometry(0.048, 0.014, 0.006));
  const armGeo = geo('tourist-sunglass-arm', () => new THREE.BoxGeometry(0.016, 0.02, 0.24));
  for (const [x, side] of [[-0.09, -1], [0.095, 1]] as const) {
    const lens = new THREE.Mesh(lensGeo, toon(0x1f2a36));
    lens.position.set(x, 0.222, 0.295);
    lens.rotation.z = side * 0.04;
    glasses.add(lens);
    const shine = thin(new THREE.Mesh(shineGeo, toon(0x9be5f2)));
    shine.position.set(x - 0.022, 0.236, 0.307);
    shine.rotation.z = 0.62;
    glasses.add(shine);
    const arm = new THREE.Mesh(armGeo, toon(0x1f2a36));
    arm.position.set(side * 0.175, 0.226, 0.18);
    arm.rotation.y = side * -0.22;
    glasses.add(arm);
  }
  const bridge = new THREE.Mesh(geo('tourist-sunglass-bridge', () => new THREE.BoxGeometry(0.068, 0.018, 0.018)), toon(0x1f2a36));
  bridge.position.set(0.003, 0.232, 0.296);
  glasses.add(bridge);
  const zinc = new THREE.Mesh(geo('tourist-nose-zinc', () => new THREE.SphereGeometry(0.028, 8, 6)), toon(0xff9ca4));
  zinc.scale.set(1.1, 0.65, 0.28);
  zinc.position.set(0.005, 0.166, 0.288);
  glasses.add(zinc);
  head.add(glasses);
}

function addPackSkis(pack: THREE.Group) {
  const skis = new THREE.Group();
  const skiGeo = geo('mini-ski', () => new THREE.BoxGeometry(0.045, 0.56, 0.024));
  for (const direction of [-1, 1]) {
    const ski = mesh(skiGeo, direction < 0 ? 0x26d0ce : 0xe83e8c, 0.008);
    ski.rotation.z = direction * 0.55;
    skis.add(ski);
    const binding = new THREE.Mesh(geo('mini-ski-binding', () => new THREE.BoxGeometry(0.075, 0.07, 0.038)), toon(0xffe65c));
    binding.rotation.z = direction * 0.55;
    skis.add(binding);
  }
  skis.position.set(0, 0.01, -0.155);
  pack.add(skis);
  return skis;
}

function addClipboard(pack: THREE.Group) {
  const board = new THREE.Group();
  const boardMesh = mesh(geo('clipboard-board', () => new THREE.BoxGeometry(0.14, 0.2, 0.025)), 0x76502e, 0.008);
  const paper = new THREE.Mesh(geo('clipboard-paper', () => new THREE.BoxGeometry(0.115, 0.155, 0.008)), toon(0xf7f4df));
  paper.position.z = 0.017;
  const clip = new THREE.Mesh(geo('clipboard-clip', () => new THREE.BoxGeometry(0.06, 0.025, 0.015)), toon(0xaeb9c4));
  clip.position.set(0, 0.09, 0.025);
  board.add(boardMesh, paper, clip);
  board.position.set(-0.17, -0.02, -0.08);
  board.rotation.z = -0.18;
  pack.add(board);
  return board;
}

function addAntenna(pack: THREE.Group) {
  const antenna = new THREE.Group();
  const rod = new THREE.Mesh(geo('tinfoil-antenna-rod', () => new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6)), toon(0xcbd5df));
  rod.position.y = 0.18;
  const tip = new THREE.Mesh(geo('tinfoil-antenna-tip', () => new THREE.SphereGeometry(0.025, 8, 6)), toon(0xb9edff, { emissive: 0x275080 }));
  tip.position.y = 0.37;
  antenna.add(rod, tip);
  antenna.position.set(0.1, 0.12, -0.04);
  antenna.rotation.z = -0.2;
  pack.add(antenna);
  return antenna;
}

function makeCape(): { cape: THREE.Group; clothMesh: THREE.Mesh } {
  const cape = new THREE.Group();
  // Origin sits at the shoulder attachment (y = 0) so +rotation.x swings the tail backward (-z).
  const clothMesh = cloth(geo('stunt-cape', () => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.17, 0);
    shape.lineTo(0.17, 0);
    shape.lineTo(0.24, -0.5);
    shape.lineTo(0, -0.44);
    shape.lineTo(-0.24, -0.5);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }), 0xd63638, { outline: 0.012, side: THREE.DoubleSide });
  cape.add(clothMesh);
  return { cape, clothMesh };
}

export function addMarmotAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const tail = positioned(mesh(geo('marmot-tail', () => new THREE.SphereGeometry(1, 16, 10)), 0xa85028),
    -0.23, -0.01, -0.28);
  tail.rotation.z = -0.94;
  tail.scale.set(0.115, 0.34, 0.125);
  rig.torso.add(tail);
  for (const side of [-1, 1]) {
    const tooth = mesh(geo('marmot-tooth', () => new THREE.BoxGeometry(0.04, 0.073, 0.03)), 0xfff9db, 0.004);
    rig.head.add(positioned(tooth, side * 0.023, 0.063, 0.235));
  }
  return undefined;
}

export function addTouristAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  addSunglasses(rig.head);
  const petalGeo = geo('tourist-shirt-petal', () => new THREE.BoxGeometry(0.025, 0.07, 0.009));
  for (const [x, y, color, angle] of [[-0.12, 0.28, 0xff7e79, -0.6], [0.1, 0.12, 0xffdf56, -0.6], [0.12, 0.3, 0xffdf56, 0.6]] as const) {
    const accent = new THREE.Mesh(petalGeo, toon(color));
    accent.position.set(x, y, 0.164);
    accent.rotation.z = angle;
    rig.torso.add(accent);
  }
  return undefined;
}

export function addSkiProAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const skis = addPackSkis(rig.pack);
  skis.scale.setScalar(1.28);
  return { update(t, speed, reduced) {
    skis.rotation.z = reduced ? 0 : Math.sin(t * 7) * (0.045 + Math.min(0.14, speed * 0.012));
  } };
}

export function addCrashTestAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const tape = new THREE.Mesh(geo('crash-wrist-tape', () => new THREE.CylinderGeometry(0.061, 0.061, 0.055, 10)), toon(0xffffff));
  tape.position.y = -0.18;
  rig.elbowL.add(tape);
  return undefined;
}

export function addTinfoilAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const antenna = addAntenna(rig.pack);
  const crown = rig.hat.children[0] ?? rig.hat;
  const spark = new THREE.Mesh(makeStarGeometry(0.036, 0.008), GLINT_MAT);
  spark.name = 'tinfoil-static-glint';
  spark.position.set(0, 0.5, 0);
  crown.add(spark);
  return {
    update(t, _speed, reducedMotion) {
      antenna.rotation.x = reducedMotion ? 0 : 0.32 * Math.sin(t * 9);
      spark.visible = !reducedMotion && Math.sin(t * 5.7) > 0.86;
      spark.rotation.z = reducedMotion ? 0 : t * 1.7;
    },
  };
}

export function addWizardAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const hem = new THREE.Mesh(geo('wizard-gold-hem', () => new THREE.TorusGeometry(0.208, 0.018, 5, 16)), toon(0xd6a936));
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.055;
  rig.torso.add(hem);
  return undefined;
}

export function addCloudHopperAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  // Knitted neck scarf ring + trailing tail anchored behind the shoulder so it streams in the wind.
  const neckWrap = cloth(geo('cloud-scarf-ring', () => {
    const g = new THREE.TorusGeometry(0.118, 0.028, 7, 14);
    g.rotateX(Math.PI / 2);
    return g;
  }), 0xeef6ff, { outline: 0.01 });
  neckWrap.position.y = 0.42;
  rig.torso.add(neckWrap);

  const scarf = new THREE.Group();
  const tail = cloth(geo('cloud-scarf-tail', () => new THREE.BoxGeometry(0.095, 0.36, 0.022)), 0xeef6ff, { outline: 0.01 });
  tail.position.y = -0.18;
  scarf.add(tail);
  scarf.position.set(-0.11, 0.41, -0.12);
  scarf.rotation.set(0.35, 0, -0.18);
  rig.torso.add(scarf);

  const crown = rig.hat.children[0];
  const halo = crown?.children.find((child) => child instanceof THREE.Mesh && child.geometry === geometryCache.get('cloud-crown-halo'));
  return {
    update(t, speed, reducedMotion) {
      scarf.rotation.x = reducedMotion ? 0.35 : 0.35 + Math.min(0.45, speed * 0.028) + Math.sin(t * 5.5) * 0.08;
      if (halo) halo.rotation.z = reducedMotion ? 0 : t * 0.25;
    },
  };
}

export function addSafetyAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  // Curved wrap-around high-vis bands matching TEE_GEO's (1, 1, 0.85) oval cross-section.
  for (const [y, r] of [[0.08, 0.204], [0.21, 0.198]] as const) {
    const band = thin(new THREE.Mesh(
      geo(`safety-vest-ring:${r}`, () => new THREE.CylinderGeometry(r, r, 0.036, 16, 1, true)),
      toon(0xe8f2f5),
    ));
    band.position.y = y;
    band.scale.set(1, 1, 0.86);
    rig.torso.add(band);
  }
  const board = addClipboard(rig.pack);
  board.scale.setScalar(1.22);
  board.rotation.y = -1.4;
  return { update(t, speed, reduced) {
    board.rotation.x = reduced ? 0 : Math.sin(t * 5) * (0.23 + Math.min(speed * 0.03, 0.4));
  } };
}

export function addStuntAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  for (const [x, color] of [[-0.035, 0xd63638], [0.035, 0x2861a8]] as const) {
    const stripe = new THREE.Mesh(geo('stunt-jacket-stripe', () => new THREE.BoxGeometry(0.035, 0.37, 0.01)), toon(color));
    stripe.position.set(x, 0.19, 0.165);
    rig.torso.add(stripe);
  }
  const { cape, clothMesh } = makeCape();
  cape.position.set(0, 0.36, -0.31);
  cape.rotation.x = 0.24;
  rig.torso.add(cape);
  return {
    update(t, speed, reducedMotion) {
      // Positive X rotation swings the hanging cape backward (-z) behind Gary's pack.
      cape.rotation.x = reducedMotion ? 0.24 : 0.24 + Math.min(0.45, speed * 0.03) + Math.sin(t * 5.5) * 0.04;
      clothMesh.scale.x = reducedMotion ? 1 : 1 + Math.sin(t * 4.2) * 0.025;
    },
  };
}

export function addExplorerAccessories(rig: AccessoryRig, palette: GaryPalette): GarySkinExtras | undefined {
  // Tiny brass-trimmed explorer canteen dangling from the hip on a leather loop.
  const canteen = new THREE.Group();
  const flask = mesh(geo('explorer-canteen-flask', () => new THREE.CylinderGeometry(0.052, 0.058, 0.11, 10)), 0xa87444, 0.012);
  const band = thin(new THREE.Mesh(
    geo('explorer-canteen-band', () => new THREE.CylinderGeometry(0.055, 0.055, 0.022, 10)),
    toon(0xffd966, { emissive: 0x5a3f00 }),
  ));
  band.position.y = 0.02;
  const cap = mesh(geo('explorer-canteen-cap', () => new THREE.CylinderGeometry(0.022, 0.024, 0.036, 8)), 0x8c6a3c, 0.01);
  cap.position.y = 0.072;
  const loop = thin(new THREE.Mesh(
    geo('explorer-canteen-loop', () => new THREE.TorusGeometry(0.036, 0.008, 4, 8)),
    toon(palette.strap),
  ));
  loop.position.set(0, 0.11, 0);
  canteen.add(flask, band, cap, loop);
  canteen.position.set(-0.19, 0.09, 0.04);
  canteen.rotation.z = 0.14;
  rig.torso.add(canteen);
  return {
    update(t, speed, reducedMotion) {
      canteen.rotation.z = reducedMotion ? 0.14 : 0.14 + Math.sin(t * 5.2) * 0.05 + Math.min(0.18, speed * 0.012);
    },
  };
}

export function addTikiAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  // Colorful tropical lei blossoms circling the shirt collar.
  const lei = new THREE.Group();
  const blossomGeo = geo('tiki-lei-blossom', () => new THREE.SphereGeometry(0.052, 10, 8));
  const colors = [0xff6fa1, 0xffd94a, 0x5ce6a0] as const;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const blossom = mesh(blossomGeo, colors[i % colors.length], 0.01);
    blossom.position.set(Math.cos(a) * 0.155, Math.sin(a * 2) * 0.022, Math.sin(a) * 0.14);
    blossom.scale.set(1.06, 1.0, 0.82);
    thin(blossom);
    lei.add(blossom);
  }
  lei.position.set(0, 0.415, 0.015);
  rig.torso.add(lei);
  return {
    update(t, _speed, reducedMotion) {
      lei.rotation.y = reducedMotion ? 0 : Math.sin(t * 2.4) * 0.08;
      lei.rotation.z = reducedMotion ? 0 : Math.sin(t * 3.1) * 0.03;
    },
  };
}

export function addNomadAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const face = new THREE.Group();
  face.name = 'nomad-face-accessories';
  const zinc = thin(new THREE.Mesh(geo('nomad-zinc-strip', () => new THREE.BoxGeometry(0.145, 0.034, 0.024)), toon(0xfff8e8)));
  zinc.position.set(0.004, 0.164, 0.286);
  zinc.rotation.z = 0.05;
  face.add(zinc);
  const zincDot = thin(new THREE.Mesh(geo('nomad-zinc-dot', () => new THREE.SphereGeometry(0.018, 7, 5)), toon(0xfff8e8)));
  zincDot.position.set(-0.074, 0.182, 0.274);
  zincDot.scale.set(1.1, 0.6, 0.25);
  face.add(zincDot);
  rig.head.add(face);

  // Sun-wrapped linen scarf with a trailing teal-tipped tail that streams in the wind.
  const neckWrap = cloth(geo('nomad-scarf-ring', () => {
    const g = new THREE.TorusGeometry(0.12, 0.028, 7, 14);
    g.rotateX(Math.PI / 2);
    return g;
  }), 0xf3e2ba, { outline: 0.01 });
  neckWrap.position.y = 0.42;
  rig.torso.add(neckWrap);
  const scarf = new THREE.Group();
  const tail = cloth(geo('nomad-scarf-tail', () => new THREE.BoxGeometry(0.09, 0.34, 0.022)), 0xf3e2ba, { outline: 0.01 });
  tail.position.y = -0.17;
  const tailTrim = thin(new THREE.Mesh(geo('nomad-scarf-tail-trim', () => new THREE.BoxGeometry(0.094, 0.05, 0.026)), toon(0x2b9c98)));
  tailTrim.position.y = -0.315;
  scarf.add(tail, tailTrim);
  scarf.position.set(-0.11, 0.405, -0.12);
  scarf.rotation.set(0.32, 0, -0.16);
  rig.torso.add(scarf);

  // Leather satchel with a teal flap, brass buckle and a canteen tucked alongside.
  const satchel = new THREE.Group();
  const bag = cloth(geo('nomad-satchel-bag', () => new THREE.BoxGeometry(0.16, 0.15, 0.09)), 0x8a623e, { outline: 0.014 });
  const flap = cloth(geo('nomad-satchel-flap', () => new THREE.BoxGeometry(0.165, 0.07, 0.015)), 0x2b9c98, { outline: 0.01 });
  flap.position.set(0, 0.045, 0.052);
  const buckle = new THREE.Mesh(geo('nomad-satchel-buckle', () => new THREE.BoxGeometry(0.036, 0.028, 0.012)), toon(0xe8c56d, { emissive: 0x5a3f00 }));
  buckle.position.set(0, -0.002, 0.061);
  const canteen = mesh(geo('nomad-hip-canteen', () => new THREE.CylinderGeometry(0.042, 0.048, 0.105, 8)), 0xa87844, 0.012);
  canteen.position.set(0.12, -0.015, 0.03);
  const canteenCap = thin(new THREE.Mesh(geo('nomad-hip-canteen-cap', () => new THREE.CylinderGeometry(0.018, 0.02, 0.028, 8)), toon(0xe8c56d, { emissive: 0x5a3f00 })));
  canteenCap.position.set(0.12, 0.05, 0.03);
  satchel.add(bag, flap, buckle, canteen, canteenCap);
  satchel.position.set(-0.18, 0.04, 0.12);
  satchel.rotation.z = 0.14;
  rig.torso.add(satchel);

  return {
    update(t, speed, reducedMotion) {
      scarf.rotation.x = reducedMotion ? 0.32 : 0.32 + Math.min(0.42, speed * 0.027) + Math.sin(t * 5.4) * 0.08;
      satchel.rotation.z = reducedMotion ? 0.14 : 0.14 + Math.sin(t * 6.1) * 0.045;
      satchel.rotation.x = reducedMotion ? 0 : Math.sin(t * 4.7) * Math.min(0.14, speed * 0.01);
    },
  };
}

export function addExecutiveAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  // Crisp white shirt collar flaps peeking from the navy blazer.
  for (const side of [-1, 1] as const) {
    const collar = cloth(
      geo('exec-white-collar', () => new THREE.BoxGeometry(0.1, 0.07, 0.024)),
      0xf7f4ec,
      { outline: 0.01 },
    );
    collar.position.set(side * 0.068, 0.418, 0.155);
    collar.rotation.z = side * -0.42;
    rig.torso.add(collar);
  }
  // Crooked bright red power tie, deliberately not quite HR-approved.
  const tie = new THREE.Group();
  tie.position.set(0.004, 0.39, 0.18);
  const knot = mesh(geo('exec-tie-knot', () => new THREE.BoxGeometry(0.066, 0.052, 0.03)), 0xe04438, 0.01);
  const tieShape = new THREE.Shape();
  tieShape.moveTo(-0.04, 0);
  tieShape.lineTo(0.04, 0);
  tieShape.lineTo(0.05, -0.25);
  tieShape.lineTo(0, -0.325);
  tieShape.lineTo(-0.05, -0.25);
  tieShape.closePath();
  const body = cloth(
    geo('exec-tie-body', () => new THREE.ShapeGeometry(tieShape)),
    0xe04438,
    { outline: 0.01, side: THREE.DoubleSide },
  );
  body.position.set(0, -0.02, 0.012);
  tie.add(knot, body);
  tie.rotation.z = -0.13;
  rig.torso.add(tie);
  // Blazer lapel lines + brass buttons.
  for (const [x, rot] of [[-0.068, -0.25], [0.068, 0.25]] as const) {
    const lapel = thin(new THREE.Mesh(geo('exec-blazer-lapel', () => new THREE.BoxGeometry(0.056, 0.22, 0.014)), toon(0x1a2944)));
    lapel.position.set(x, 0.31, 0.165);
    lapel.rotation.z = rot;
    rig.torso.add(lapel);
  }
  for (const y of [0.13, 0.07]) {
    const button = thin(new THREE.Mesh(geo('exec-blazer-button', () => new THREE.SphereGeometry(0.017, 8, 6)), toon(0xd9a33a, { emissive: 0x5c3a00 })));
    button.position.set(0.055, y, 0.174);
    button.scale.z = 0.5;
    rig.torso.add(button);
  }
  const board = addClipboard(rig.pack);
  board.scale.setScalar(1.02);
  board.rotation.set(0.1, -0.62, -0.12);
  const halo = rig.hat.getObjectByName('exec-halo-ring');
  return {
    update(t, speed, reducedMotion) {
      tie.rotation.z = reducedMotion ? -0.13 : -0.13 + Math.sin(t * 4.4) * (0.025 + Math.min(0.08, speed * 0.004));
      if (halo) {
        halo.position.y = reducedMotion ? 0.385 : 0.385 + Math.sin(t * 2.1) * 0.016;
        halo.rotation.z = reducedMotion ? 0 : t * 0.4;
      }
      board.rotation.x = reducedMotion ? 0.1 : 0.1 + Math.sin(t * 5) * (0.2 + Math.min(0.35, speed * 0.03));
    },
  };
}

export function addSilverAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const halo = rig.hat.children.find((child): child is THREE.Group => child instanceof THREE.Group && child.children.some((c) => {
    const m = c as THREE.Mesh;
    return m.isMesh && m.geometry === geometryCache.get('deity-halo-ring');
  }));
  const orbit = new THREE.Group();
  orbit.name = 'silver-orbit-glints';
  const glintGeo = makeStarGeometry(0.024, 0.006);
  for (let i = 0; i < 3; i++) {
    const glint = new THREE.Mesh(glintGeo, SILVER_GLOW_MAT);
    const a = i * Math.PI * 2 / 3;
    glint.position.set(Math.cos(a) * 0.46, 0.17 + i * 0.11, Math.sin(a) * 0.2 + 0.17);
    orbit.add(glint);
  }
  rig.head.add(orbit);
  return {
    update(t, _speed, reducedMotion) {
      if (halo) {
        halo.position.y = reducedMotion ? 0.44 : 0.44 + Math.sin(t * 2) * 0.02;
        halo.rotation.y = reducedMotion ? 0 : t * 0.4;
      }
      orbit.visible = !reducedMotion;
      orbit.rotation.y = reducedMotion ? 0 : t * 0.6;
      orbit.rotation.z = reducedMotion ? 0 : Math.sin(t * 0.85) * 0.07;
    },
  };
}

export function addDeityAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const halo = rig.hat.children.find((child): child is THREE.Group => child instanceof THREE.Group && child.children.some((c) => {
    const m = c as THREE.Mesh;
    return m.isMesh && m.geometry === geometryCache.get('deity-halo-ring');
  }));
  const orbit = new THREE.Group();
  orbit.name = 'deity-orbit-glints';
  const glintGeo = makeStarGeometry(0.025, 0.006);
  for (let i = 0; i < 3; i++) {
    const glint = new THREE.Mesh(glintGeo, GOLD_GLOW_MAT);
    const a = i * Math.PI * 2 / 3;
    glint.position.set(Math.cos(a) * 0.48, 0.18 + i * 0.12, Math.sin(a) * 0.22 + 0.18);
    orbit.add(glint);
  }
  rig.head.add(orbit);
  return {
    update(t, _speed, reducedMotion) {
      if (halo) {
        halo.position.y = reducedMotion ? 0.44 : 0.44 + Math.sin(t * 2) * 0.022;
        halo.rotation.y = reducedMotion ? 0 : t * 0.45;
      }
      orbit.visible = !reducedMotion;
      orbit.rotation.y = reducedMotion ? 0 : t * 0.7;
      orbit.rotation.z = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.08;
    },
  };
}

function makeHatOrnament(id: GarySkinId): THREE.Group | undefined {
  const group = new THREE.Group();
  group.name = `hat-detail-${id}`;
  if (id === 'beekeeper') {
    const ball = geo('bee-ball', () => new THREE.SphereGeometry(1, 9, 6));
    const bee = mesh(ball, 0xffbc16, false);
    bee.scale.set(0.065, 0.046, 0.047);
    group.add(bee);
    const belt = mesh(ball, 0x33263c, false);
    belt.scale.set(0.026, 0.05, 0.051);
    group.add(belt);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(ball, GLINT_MAT);
      wing.scale.set(0.027, 0.045, 0.016);
      wing.position.set(0, 0.047, side * 0.021);
      wing.rotation.x = side * 0.67;
      group.add(wing);
    }
  } else if (id === 'wizard') {
    for (let i = 0; i < 3; i++) {
      const star = new THREE.Mesh(makeStarGeometry(0.045, 0.012), i === 1 ? GOLD_GLOW_MAT : WIZARD_ORB_MAT);
      star.position.set(Math.cos(i * 2.094) * 0.31, 0.36 + 0.09 * i, Math.sin(i * 2.094) * 0.31);
      group.add(star);
    }
  } else if (id === 'tourist' || id === 'explorer') {
    const feather = mesh(geo('brim-feather', () => new THREE.SphereGeometry(1, 10, 7)),
      id === 'tourist' ? 0xfc5a62 : 0x23cfb4, false);
    feather.scale.set(0.044, 0.135, 0.025);
    feather.position.set(-0.246, 0.29, 0.075);
    feather.rotation.z = 0.55;
    group.add(feather);
  } else if (id === 'crashtest' || id === 'safety') {
    const shell = geo('helmet-beacon', () => new THREE.SphereGeometry(0.068, 12, 8));
    const lamp = new THREE.Mesh(shell, toon(0xff6324, { emissive: 0x95361a }));
    lamp.position.y = 0.37;
    const gleam = new THREE.Mesh(shell, GOLD_GLOW_MAT);
    gleam.position.set(-0.03, 0.397, 0.044);
    gleam.scale.setScalar(0.34);
    group.add(lamp, gleam);
  } else return undefined;
  return group;
}

/** Adds the silhouette-scale props and returns the small, cosmetic-only animation hook. */
export function addSkinAccessories(rig: AccessoryRig, skinId: GarySkinId): GarySkinExtras | undefined {
  const recipe = SKIN_RECIPES[skinId];
  const extras = recipe.addAccessories?.(rig, recipe.palette);
  if (skinId === 'classic') return extras;
  const ornament = makeHatOrnament(skinId);
  if (ornament) rig.hat.add(ornament);
  const glasses = rig.head.getObjectByName('tourist-face-accessories');
  const flex = skinId === 'wizard' || skinId === 'tourist' || skinId === 'tiki' ? 0.09 : 0.035;
  const beat = 2.6 + recipe.palette.shirt % 7 * 0.22;
  return {
    update(t, speed, reduced) {
      extras?.update(t, speed, reduced);
      const pace = Math.min(1, speed / 9);
      const sway = reduced ? 0 : Math.sin(t * beat) * 0.55 + Math.sin(t * 10) * pace;
      rig.pack.rotation.z = sway * 0.075;
      rig.hat.rotation.z += reduced ? 0 : flex * sway;
      if (glasses) glasses.position.y = reduced ? 0 : -0.032 * Math.max(0, Math.sin(t * 2.3)) ** 6;
      if (!ornament) return;
      const time = reduced ? 0 : t;
      if (skinId === 'beekeeper') {
        ornament.position.set(Math.cos(time * 3) * 0.36, 0.46 + 0.06 * Math.sin(time * 6), Math.sin(time * 3) * 0.32);
        ornament.rotation.y = -time * 3;
      } else if (skinId === 'wizard') {
        ornament.rotation.y = time * 1.9;
        ornament.position.y = 0.03 * Math.sin(time * 4);
      } else {
        ornament.rotation.z = sway * 0.19;
      }
    },
  };
}

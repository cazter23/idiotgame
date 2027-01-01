import * as THREE from 'three';
import { outline, toon } from '../materials';
import {
  flatCircle,
  geo,
  makeCrescentGeometry,
  makeStarGeometry,
  mesh,
  positioned,
  thin,
} from './shared';

function makeSunEmblem(outerColor: number, innerColor: number, rayCount: number): THREE.Group {
  const badge = new THREE.Group();
  badge.add(flatCircle(0.068, outerColor, 12));
  badge.add(positioned(flatCircle(0.048, innerColor, 12), 0, 0, 0.004));
  const rayGeo = geo('sun-badge-ray', () => new THREE.BoxGeometry(0.022, 0.036, 0.006));
  for (let i = 0; i < rayCount; i++) {
    const a = i / rayCount * Math.PI * 2;
    const ray = new THREE.Mesh(rayGeo, toon(outerColor));
    ray.position.set(Math.cos(a) * 0.086, Math.sin(a) * 0.086, 0.001);
    ray.rotation.z = a - Math.PI / 2;
    badge.add(ray);
  }
  return badge;
}

export function makeClassicEmblem(): THREE.Group {
  return makeSunEmblem(0xff8a2b, 0xffe066, 6);
}

export function makeSilverEmblem(): THREE.Group {
  return makeSunEmblem(0xd6e3f2, 0xffffff, 8);
}

export function makeDeityEmblem(): THREE.Group {
  return makeSunEmblem(0xfff2a0, 0xffffff, 10);
}

export function makeTouristEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const petalGeo = geo('hibiscus-petal', () => new THREE.SphereGeometry(0.04, 8, 6));
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const petal = new THREE.Mesh(petalGeo, toon(0xff7279));
    petal.scale.set(0.75, 1.2, 0.12);
    petal.position.set(Math.sin(a) * 0.044, Math.cos(a) * 0.044, 0);
    petal.rotation.z = -a;
    badge.add(petal);
  }
  badge.add(positioned(flatCircle(0.025, 0xffdf56, 10), 0, 0, 0.014));
  return badge;
}

export function makeBeekeeperEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const cell = (x: number, y: number, color: number) => {
    const m = flatCircle(0.039, color, 6);
    m.position.set(x, y, 0);
    m.rotation.z = Math.PI / 6;
    badge.add(m);
  };
  cell(0, 0, 0xf4bd32);
  cell(-0.061, 0, 0xd99a20);
  cell(0.061, 0, 0xffd65a);
  cell(-0.03, 0.055, 0xffd65a);
  cell(0.03, -0.055, 0xd99a20);
  return badge;
}

export function makeSkiProEmblem(): THREE.Group {
  const badge = new THREE.Group();
  for (const [y, color] of [[0.045, 0x26d0ce], [0, 0xffe65c], [-0.045, 0x26d0ce]] as const) {
    const bar = new THREE.Mesh(geo('ski-chevron-bar', () => new THREE.BoxGeometry(0.105, 0.025, 0.012)), toon(color));
    bar.position.y = y;
    bar.rotation.z = -0.48;
    badge.add(bar);
  }
  return badge;
}

export function makeCrashTestEmblem(): THREE.Group {
  const badge = new THREE.Group();
  // Four alternating quadrants, with the familiar central registration dot.
  for (let i = 0; i < 4; i++) {
    const wedge = thin(new THREE.Mesh(
      geo(`crash-target-quarter:${i}`, () => new THREE.CircleGeometry(0.079, 8, i * Math.PI / 2, Math.PI / 2)),
      toon(i % 2 ? 0xf4c430 : 0x17191f),
    ));
    wedge.position.z = i * 0.001;
    badge.add(wedge);
  }
  badge.add(positioned(flatCircle(0.021, 0xf4c430, 12), 0, 0, 0.009));
  badge.add(positioned(flatCircle(0.009, 0x17191f, 10), 0, 0, 0.012));
  return badge;
}

export function makeTinfoilEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const triangle = thin(new THREE.Mesh(
    geo('conspiracy-triangle', () => new THREE.CircleGeometry(0.087, 3)),
    toon(0xd5deeb),
  ));
  triangle.rotation.z = Math.PI / 2;
  badge.add(triangle);
  const eye = new THREE.Mesh(geo('conspiracy-eye', () => new THREE.SphereGeometry(0.036, 10, 6)), toon(0x303348));
  eye.scale.set(1.35, 0.65, 0.12);
  eye.position.z = 0.009;
  badge.add(eye);
  badge.add(positioned(flatCircle(0.012, 0xb9edff, 10), 0, 0, 0.015));
  return badge;
}

export function makeWizardEmblem(): THREE.Group {
  const badge = new THREE.Group();
  // True crescent geometry avoids cloth-vs-flat shading seams on the indigo tunic.
  const moon = thin(new THREE.Mesh(makeCrescentGeometry(0.068), toon(0xffd65a, { emissive: 0x3b2600 })));
  moon.rotation.z = 0.35;
  moon.position.set(-0.015, 0, 0.002);
  badge.add(moon);
  const star = new THREE.Mesh(makeStarGeometry(0.036), toon(0xffec8b, { emissive: 0x523600 }));
  star.position.set(0.048, 0.036, 0.008);
  badge.add(star);
  return badge;
}

export function makeCloudHopperEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const puffGeo = geo('badge-cloud-puff', () => new THREE.SphereGeometry(0.047, 10, 7));
  for (const [x, y, scale] of [[-0.045, 0, 0.85], [0, 0.025, 1.2], [0.05, 0, 0.95], [0, -0.025, 1.15]] as const) {
    const puff = new THREE.Mesh(puffGeo, toon(0xffffff));
    puff.position.set(x, y, 0);
    puff.scale.set(scale, scale * 0.75, 0.16);
    badge.add(puff);
  }
  return badge;
}

export function makeSafetyEmblem(): THREE.Group {
  // Crisp Heaven HR visitor/intern clip badge on the pocket; wrap-around vest stripes live on torso.
  const badge = new THREE.Group();
  const clip = new THREE.Mesh(geo('hr-mini-clip', () => new THREE.BoxGeometry(0.055, 0.072, 0.014)), toon(0xf7f4df));
  clip.position.set(0.065, 0.055, 0.012);
  clip.rotation.z = -0.08;
  const lanyard = new THREE.Mesh(geo('hr-mini-clip-tab', () => new THREE.BoxGeometry(0.024, 0.016, 0.018)), toon(0x2a3c5c));
  lanyard.position.set(0.065, 0.092, 0.012);
  const stripe = new THREE.Mesh(geo('hr-mini-clip-bar', () => new THREE.BoxGeometry(0.042, 0.014, 0.016)), toon(0xe0473c));
  stripe.position.set(0.065, 0.074, 0.013);
  badge.add(clip, lanyard, stripe);
  return badge;
}

export function makeStuntEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const star = outline(new THREE.Mesh(makeStarGeometry(0.09), toon(0xd63638)), 0.008);
  badge.add(star);
  const inset = new THREE.Mesh(makeStarGeometry(0.045), toon(0x2861a8));
  inset.position.z = 0.014;
  badge.add(inset);
  return badge;
}

export function makeExplorerEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const rim = thin(new THREE.Mesh(
    geo('explorer-compass-rim', () => new THREE.CylinderGeometry(0.074, 0.074, 0.014, 16)),
    toon(0xb8863a, { emissive: 0x3b2500 }),
  ));
  rim.rotation.x = Math.PI / 2;
  badge.add(rim);
  badge.add(positioned(flatCircle(0.056, 0xf7efd8, 16), 0, 0, 0.01));
  const needle = thin(new THREE.Mesh(
    geo('explorer-compass-needle', () => new THREE.BoxGeometry(0.014, 0.078, 0.008)),
    toon(0xd94336, { emissive: 0x3b0a08 }),
  ));
  needle.position.z = 0.016;
  needle.rotation.z = 0.58;
  badge.add(needle);
  const hub = thin(new THREE.Mesh(geo('explorer-compass-hub', () => new THREE.SphereGeometry(0.014, 8, 6)), toon(0xffd966, { emissive: 0x6b4100 })));
  hub.position.z = 0.022;
  hub.scale.z = 0.55;
  badge.add(hub);
  return badge;
}

export function makeTikiEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const mask = mesh(geo('tiki-emblem-mask', () => new THREE.BoxGeometry(0.12, 0.13, 0.016)), 0x8c5630, 0.012);
  badge.add(mask);
  for (const x of [-0.032, 0.032]) {
    const eye = thin(new THREE.Mesh(
      geo('tiki-emblem-eye', () => new THREE.BoxGeometry(0.026, 0.022, 0.008)),
      toon(0xffd24a, { emissive: 0x6b4100 }),
    ));
    eye.position.set(x, 0.026, 0.012);
    badge.add(eye);
  }
  const brow = thin(new THREE.Mesh(
    geo('tiki-emblem-brow', () => new THREE.BoxGeometry(0.098, 0.014, 0.008)),
    toon(0x45d6c2, { emissive: 0x0c5a52 }),
  ));
  brow.position.set(0, 0.048, 0.012);
  badge.add(brow);
  const mouth = thin(new THREE.Mesh(
    geo('tiki-emblem-mouth', () => new THREE.BoxGeometry(0.072, 0.024, 0.008)),
    toon(0xffd24a, { emissive: 0x6b4100 }),
  ));
  mouth.position.set(0, -0.032, 0.012);
  badge.add(mouth);
  const teeth = thin(new THREE.Mesh(
    geo('tiki-emblem-teeth', () => new THREE.BoxGeometry(0.054, 0.009, 0.006)),
    toon(0xfff8e0),
  ));
  teeth.position.set(0, -0.032, 0.017);
  badge.add(teeth);
  return badge;
}

export function makeNomadEmblem(): THREE.Group {
  const badge = new THREE.Group();
  // Sand-gold compass sun over a teal dune wave — a tiny desert wayfinder for the chest.
  badge.add(flatCircle(0.074, 0xe8c56d, 14));
  badge.add(positioned(flatCircle(0.055, 0xfff1cd, 14), 0, 0, 0.004));
  const duneGeo = geo('nomad-emblem-dune', () => new THREE.TorusGeometry(0.05, 0.015, 5, 10, Math.PI));
  const dune = thin(new THREE.Mesh(duneGeo, toon(0x2b9c98, { emissive: 0x0b3b39 })));
  dune.position.set(0, 0.004, 0.012);
  dune.rotation.z = Math.PI;
  badge.add(dune);
  badge.add(positioned(flatCircle(0.014, 0xfff8e3, 8), 0, 0.036, 0.016));
  return badge;
}

export function makeExecutiveEmblem(): THREE.Group {
  const badge = new THREE.Group();
  // Offset brass name-badge plate on the blazer chest with an embossed row of EMPLOYEE lettering.
  const plate = mesh(geo('exec-badge-plate', () => new THREE.BoxGeometry(0.142, 0.078, 0.016)), 0xd9a33a, 0.01);
  plate.position.set(0.105, 0.0, 0);
  badge.add(plate);
  const inset = thin(new THREE.Mesh(
    geo('exec-badge-inset', () => new THREE.BoxGeometry(0.122, 0.052, 0.008)),
    toon(0x223456),
  ));
  inset.position.set(0.105, 0.0, 0.012);
  badge.add(inset);
  const barGeo = geo('exec-badge-letter', () => new THREE.BoxGeometry(0.012, 0.022, 0.006));
  for (let i = 0; i < 7; i++) {
    const bar = thin(new THREE.Mesh(barGeo, toon(0xffdf7a, { emissive: 0x6b4100 })));
    bar.position.set(0.058 + i * 0.0155, -0.002, 0.018);
    badge.add(bar);
  }
  const clip = thin(new THREE.Mesh(geo('exec-badge-clip', () => new THREE.BoxGeometry(0.042, 0.014, 0.022)), toon(0xffe7a0)));
  clip.position.set(0.105, 0.045, 0.006);
  badge.add(clip);
  return badge;
}

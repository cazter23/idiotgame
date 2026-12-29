import * as THREE from 'three';
import type { GarySkinId } from '../sim/citations';
import { outline, part, toon, toonCraft } from './materials';

/** Cosmetic colours only: none of these values are allowed to reach the simulation. */
export interface GaryPalette {
  shirt: number;
  shirtDark: number;
  sleeve: number;
  shorts: number;
  pack: number;
  strap: number;
  roll: number;
  boot: number;
  sole: number;
  sock: number;
  sockStripe: number;
  lace: number;
}

export interface GarySkinExtras {
  update(t: number, speed: number, reducedMotion: boolean): void;
}

// Every GPU geometry made by the wardrobe is interned here. Rebuilding a rig or dropping a souvenir only
// allocates Object3Ds; the geometry and inverted-hull outline buffers remain shared for the whole session.
const geometryCache = new Map<string, THREE.BufferGeometry>();
function geo<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
  let value = geometryCache.get(key);
  if (!value) {
    value = create();
    geometryCache.set(key, value);
  }
  return value as T;
}

function cloth(
  geometry: THREE.BufferGeometry,
  color: number,
  opts: { outline?: number | false; side?: THREE.Side; emissive?: number } = {},
) {
  const mesh = part(geometry, color, { outline: opts.outline ?? 0.015, emissive: opts.emissive });
  mesh.material = toonCraft(color, 'cloth', { emissive: opts.emissive, side: opts.side });
  return mesh;
}

function thin<T extends THREE.Mesh>(mesh: T): T {
  // Open brims and transparent face gear must not self-shadow along their paper-thin rims.
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function basicGlow(color: number, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
  });
}

const VEIL_MAT = new THREE.MeshToonMaterial({
  color: 0xf8fff4, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide,
});
const GLINT_MAT = basicGlow(0xc9f4ff, 0.92);
const GOLD_GLOW_MAT = basicGlow(0xffe68a, 0.92);
const SILVER_GLOW_MAT = basicGlow(0xdcecff, 0.92);
const WIZARD_ORB_MAT = basicGlow(0xa8eaff, 0.92);

function mesh(geometry: THREE.BufferGeometry, color: number, outlineWidth: number | false = 0.012) {
  return part(geometry, color, { outline: outlineWidth });
}

function positioned<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

function makeStarGeometry(radius: number, depth = 0.018) {
  return geo(`skin-star:${radius}:${depth}`, () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? radius * 0.44 : radius;
      const a = i * Math.PI / 5 + Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geometry.translate(0, 0, -depth / 2);
    return geometry;
  });
}

function makeCrescentGeometry(outerR: number) {
  return geo(`skin-crescent:${outerR}`, () => {
    const shape = new THREE.Shape();
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI * 0.72 + (i / steps) * Math.PI * 1.44;
      const x = Math.cos(a) * outerR;
      const y = Math.sin(a) * outerR;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    const innerR = outerR * 0.82;
    const offset = outerR * 0.42;
    for (let i = steps; i >= 0; i--) {
      const a = -Math.PI * 0.56 + (i / steps) * Math.PI * 1.12;
      shape.lineTo(offset + Math.cos(a) * innerR, Math.sin(a) * innerR);
    }
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  });
}

function flatCircle(radius: number, color: number, segments = 16) {
  return thin(new THREE.Mesh(
    geo(`skin-circle:${radius}:${segments}`, () => new THREE.CircleGeometry(radius, segments)),
    toon(color),
  ));
}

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

function makeClassicEmblem(): THREE.Group {
  return makeSunEmblem(0xff8a2b, 0xffe066, 6);
}

function makeSilverEmblem(): THREE.Group {
  return makeSunEmblem(0xd6e3f2, 0xffffff, 8);
}

function makeDeityEmblem(): THREE.Group {
  return makeSunEmblem(0xfff2a0, 0xffffff, 10);
}

function makeTouristEmblem(): THREE.Group {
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

function makeBeekeeperEmblem(): THREE.Group {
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

function makeSkiProEmblem(): THREE.Group {
  const badge = new THREE.Group();
  for (const [y, color] of [[0.045, 0x26d0ce], [0, 0xffe65c], [-0.045, 0x26d0ce]] as const) {
    const bar = new THREE.Mesh(geo('ski-chevron-bar', () => new THREE.BoxGeometry(0.105, 0.025, 0.012)), toon(color));
    bar.position.y = y;
    bar.rotation.z = -0.48;
    badge.add(bar);
  }
  return badge;
}

function makeCrashTestEmblem(): THREE.Group {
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

function makeTinfoilEmblem(): THREE.Group {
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

function makeWizardEmblem(): THREE.Group {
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

function makeCloudHopperEmblem(): THREE.Group {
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

function makeSafetyEmblem(): THREE.Group {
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

function makeStuntEmblem(): THREE.Group {
  const badge = new THREE.Group();
  const star = outline(new THREE.Mesh(makeStarGeometry(0.09), toon(0xd63638)), 0.008);
  badge.add(star);
  const inset = new THREE.Mesh(makeStarGeometry(0.045), toon(0x2861a8));
  inset.position.z = 0.014;
  badge.add(inset);
  return badge;
}

function makeExplorerEmblem(): THREE.Group {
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

function makeTikiEmblem(): THREE.Group {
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

function makeNomadEmblem(): THREE.Group {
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

function makeExecutiveEmblem(): THREE.Group {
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

/** Chest artwork is real geometry so it stays crisp in both the game camera and summit photos. */
export function makeChestEmblem(skinId: GarySkinId): THREE.Group {
  const badge = SKIN_RECIPES[skinId].makeEmblem();
  badge.name = `chest-emblem-${skinId}`;
  return badge;
}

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

function makeClassicHat(): THREE.Group {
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

function makeTouristHat(): THREE.Group {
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

function makeBeekeeperHat(): THREE.Group {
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

function makeSkiHat(): THREE.Group {
  // Full retro 80s knit ski beanie with neon stripes + chunky tinted goggles perched right on the cuff.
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
    // Four alternating quadrants form a bold crash-test target motif without a texture dependency.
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
  // Open-face ear guards wrap the sides while leaving Gary's goofy face and eyebrows completely readable.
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

function makeCrashHat(): THREE.Group {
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
  // Mini registration dots on the camera-facing ear guard.
  const dot = thin(new THREE.Mesh(geo('crash-ear-dot', () => new THREE.CircleGeometry(0.048, 12)), toon(0xf4c430)));
  dot.position.set(-0.292, -0.055, -0.01);
  dot.rotation.y = -Math.PI / 2;
  crown.add(dot);
  return hat;
}

function makeTinfoilHat(): THREE.Group {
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

function makeWizardHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.105, -0.018);
  crown.rotation.x = -0.14;
  hat.add(crown);
  const brim = cloth(geo('wizard-brim', () => new THREE.CylinderGeometry(0.38, 0.39, 0.032, 18)), 0x392b7a);
  brim.position.y = 0.01;
  thin(brim);
  crown.add(brim);
  // Two-part bent wizard cone reads as playful magic rather than a traffic cone.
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

function makeCloudHat(): { hat: THREE.Group; halo: THREE.Object3D } {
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

function makeSafetyHat(): THREE.Group {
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

function makeStuntHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = helmetShell(0xf7f4ec, 0xd63638, false);
  crown.position.set(0, 0.082, -0.018);
  crown.rotation.x = -0.14;
  hat.add(crown);
  // Red racing center stripe curving along the crown + bold gold stunt star on the brow.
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
  // Lifted flip-up tinted visor resting on the forehead above Gary's eyebrows (never clips pupils).
  const visor = thin(new THREE.Mesh(
    geo('stunt-visor-curved', () => new THREE.CylinderGeometry(0.292, 0.292, 0.082, 16, 1, true, -Math.PI * 0.32, Math.PI * 0.64)),
    toon(0x284361, { transparent: true, opacity: 0.78 }),
  ));
  visor.position.y = 0.048;
  crown.add(visor);
  return hat;
}

function makeExplorerHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.105, -0.015);
  crown.rotation.x = -0.1;
  hat.add(crown);
  // Wide domed safari pith brim sits clear of the eyebrows.
  const brim = cloth(geo('explorer-pith-brim', () => {
    const g = new THREE.CylinderGeometry(0.36, 0.39, 0.04, 20);
    g.scale(1, 1, 0.92);
    return g;
  }), 0xe2d2a8);
  brim.position.y = 0.012;
  thin(brim);
  crown.add(brim);
  const dome = cloth(
    geo('explorer-pith-dome', () => new THREE.SphereGeometry(0.265, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    0xe2d2a8,
  );
  dome.position.y = 0.03;
  thin(dome);
  crown.add(dome);
  const band = thin(new THREE.Mesh(
    geo('explorer-pith-band', () => new THREE.CylinderGeometry(0.272, 0.278, 0.062, 18, 1, true)),
    toon(0x4f5e34),
  ));
  band.position.y = 0.058;
  crown.add(band);
  const badge = thin(new THREE.Mesh(
    geo('explorer-pith-badge', () => new THREE.CylinderGeometry(0.04, 0.04, 0.018, 12)),
    toon(0xffd966, { emissive: 0x6b4100 }),
  ));
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0, 0.085, 0.272);
  crown.add(badge);
  // Glowing brass headlamp perched above the brow line so eyes & brows stay readable.
  const lampHousing = mesh(
    geo('explorer-headlamp-housing', () => new THREE.CylinderGeometry(0.072, 0.062, 0.06, 12)),
    0x4a4d36,
    0.012,
  );
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.152, 0.245);
  crown.add(lampHousing);
  const lampLens = thin(new THREE.Mesh(
    geo('explorer-headlamp-lens', () => new THREE.CircleGeometry(0.052, 12)),
    toon(0xffd966, { emissive: 0xffb830 }),
  ));
  lampLens.position.set(0, 0.152, 0.279);
  crown.add(lampLens);
  const lampRing = thin(new THREE.Mesh(
    geo('explorer-headlamp-ring', () => new THREE.TorusGeometry(0.058, 0.012, 5, 14)),
    toon(0xc9982f, { emissive: 0x4a2f00 }),
  ));
  lampRing.position.set(0, 0.152, 0.281);
  crown.add(lampRing);
  return hat;
}

function makeTikiHat(): THREE.Group {
  const hat = new THREE.Group();
  // Festival headband wraps around the forehead above the brows.
  const band = thin(new THREE.Mesh(
    geo('tiki-headband-band', () => new THREE.CylinderGeometry(0.262, 0.27, 0.055, 18, 1, true)),
    toon(0x8c5630),
  ));
  band.position.y = 0.13;
  hat.add(band);
  // Miniature carved tiki mask perched high on the forehead (eyes & brows stay fully visible).
  const mask = mesh(geo('tiki-mask-front', () => new THREE.BoxGeometry(0.17, 0.135, 0.05)), 0x8c5630, 0.014);
  mask.position.set(0, 0.192, 0.242);
  hat.add(mask);
  const maskBrow = thin(new THREE.Mesh(
    geo('tiki-mask-brow', () => new THREE.BoxGeometry(0.15, 0.028, 0.016)),
    toon(0x45d6c2, { emissive: 0x0b514a }),
  ));
  maskBrow.position.set(0, 0.232, 0.266);
  hat.add(maskBrow);
  for (const x of [-0.043, 0.043]) {
    const eye = thin(new THREE.Mesh(
      geo('tiki-mask-eye', () => new THREE.BoxGeometry(0.036, 0.026, 0.016)),
      toon(0xffd24a, { emissive: 0x6b4100 }),
    ));
    eye.position.set(x, 0.198, 0.268);
    hat.add(eye);
    const stripe = thin(new THREE.Mesh(
      geo('tiki-mask-cheek-stripe', () => new THREE.BoxGeometry(0.02, 0.044, 0.012)),
      toon(0x45d6c2, { emissive: 0x0b514a }),
    ));
    stripe.position.set(x * 1.55, 0.168, 0.264);
    hat.add(stripe);
  }
  const mouth = thin(new THREE.Mesh(
    geo('tiki-mask-mouth', () => new THREE.BoxGeometry(0.096, 0.032, 0.016)),
    toon(0x3a2113),
  ));
  mouth.position.set(0, 0.158, 0.266);
  hat.add(mouth);
  const teeth = thin(new THREE.Mesh(
    geo('tiki-mask-teeth', () => new THREE.BoxGeometry(0.072, 0.012, 0.012)),
    toon(0xfff8e0),
  ));
  teeth.position.set(0, 0.158, 0.272);
  hat.add(teeth);
  const hibiscus = new THREE.Group();
  const petalGeo = geo('tiki-hibiscus-petal', () => new THREE.SphereGeometry(0.034, 8, 6));
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const petal = thin(new THREE.Mesh(petalGeo, toon(0xff6fa1, { emissive: 0x4a1024 })));
    petal.position.set(Math.sin(a) * 0.042, Math.cos(a) * 0.042, 0);
    petal.scale.set(0.8, 1.25, 0.32);
    petal.rotation.z = -a;
    hibiscus.add(petal);
  }
  const flowerCenter = thin(new THREE.Mesh(
    geo('tiki-hibiscus-center', () => new THREE.SphereGeometry(0.02, 8, 6)),
    toon(0xffd24a, { emissive: 0x6b4100 }),
  ));
  flowerCenter.position.z = 0.014;
  flowerCenter.scale.z = 0.6;
  hibiscus.add(flowerCenter);
  hibiscus.position.set(-0.145, 0.168, 0.21);
  hibiscus.rotation.z = 0.25;
  hat.add(hibiscus);
  // 3 upright emerald palm feathers fanning from the crown.
  const featherGeo = geo('tiki-palm-feather', () => new THREE.ConeGeometry(0.038, 0.2, 5));
  for (const [x, rot, scale] of [[-0.07, 0.34, 0.92], [0, 0, 1.08], [0.07, -0.34, 0.92]] as const) {
    const feather = thin(new THREE.Mesh(featherGeo, toon(0x2ea85e, { emissive: 0x0b3f24 })));
    feather.position.set(x, 0.305, 0.06);
    feather.rotation.z = rot;
    feather.scale.set(scale, scale, scale * 0.7);
    hat.add(feather);
    const featherTip = thin(new THREE.Mesh(featherGeo, toon(0x45d6c2, { emissive: 0x0b4f48 })));
    featherTip.position.set(x + Math.sin(-rot) * 0.055, 0.375, 0.06);
    featherTip.rotation.z = rot;
    featherTip.scale.set(scale * 0.48, scale * 0.48, scale * 0.38);
    hat.add(featherTip);
  }
  return hat;
}

function makeNomadHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.10, -0.02);
  crown.rotation.x = -0.1;
  hat.add(crown);
  const hood = cloth(
    geo('nomad-hood-dome', () => new THREE.SphereGeometry(0.285, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    0xe8d3a4,
    { side: THREE.DoubleSide },
  );
  thin(hood);
  crown.add(hood);
  const band = thin(new THREE.Mesh(
    geo('nomad-hood-band', () => new THREE.CylinderGeometry(0.272, 0.289, 0.052, 18, 1, true)),
    toonCraft(0x2b9c98, 'cloth', { side: THREE.DoubleSide }),
  ));
  band.position.y = 0.018;
  crown.add(band);
  // Sand-gold agal cord cinching the keffiyeh crown, with a tiny teal tassel.
  const cord = mesh(geo('nomad-agal-ring', () => new THREE.TorusGeometry(0.25, 0.022, 6, 18)), 0xe8c56d, 0.012);
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.12;
  crown.add(cord);
  const tassel = thin(new THREE.Mesh(
    geo('nomad-hood-tassel', () => new THREE.SphereGeometry(0.028, 8, 6)),
    toon(0x2b9c98, { emissive: 0x0b3b39 }),
  ));
  tassel.position.set(0.24, 0.09, 0.085);
  crown.add(tassel);
  // Draped side curtains frame Gary's face without hiding his eyes or brows.
  for (const side of [-1, 1] as const) {
    const drape = cloth(geo('nomad-hood-drape', () => new THREE.BoxGeometry(0.075, 0.34, 0.3)), 0xe8d3a4, { outline: 0.016 });
    drape.position.set(side * 0.255, -0.085, -0.035);
    drape.rotation.set(0.05, side * -0.18, side * 0.12);
    const trim = thin(new THREE.Mesh(
      geo('nomad-drape-trim', () => new THREE.BoxGeometry(0.079, 0.052, 0.305)),
      toon(0x2b9c98),
    ));
    trim.position.y = -0.16;
    trim.position.z = 0.006;
    drape.add(trim);
    crown.add(drape);
  }
  const back = cloth(geo('nomad-hood-back', () => new THREE.BoxGeometry(0.42, 0.36, 0.065)), 0xe8d3a4, { outline: 0.014 });
  back.position.set(0, -0.07, -0.255);
  back.rotation.x = 0.12;
  const backTrim = thin(new THREE.Mesh(
    geo('nomad-hood-back-trim', () => new THREE.BoxGeometry(0.42, 0.05, 0.069)),
    toon(0x2b9c98),
  ));
  backTrim.position.y = -0.16;
  back.add(backTrim);
  crown.add(back);
  return hat;
}

function makeExecutiveHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.098, -0.018);
  crown.rotation.x = -0.1;
  hat.add(crown);
  const cap = mesh(
    geo('exec-cap-shell', () => new THREE.SphereGeometry(0.276, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    0x223456,
    0.014,
  );
  thin(cap);
  crown.add(cap);
  const band = thin(new THREE.Mesh(
    geo('exec-cap-band', () => new THREE.CylinderGeometry(0.27, 0.282, 0.06, 18, 1, true)),
    toon(0xcfd9e6, { emissive: 0x233246 }),
  ));
  band.position.y = 0.024;
  crown.add(band);
  const visor = mesh(geo('exec-cap-visor', () => new THREE.BoxGeometry(0.33, 0.03, 0.17)), 0x151b2a, 0.012);
  visor.position.set(0, 0.012, 0.235);
  visor.rotation.x = 0.08;
  thin(visor);
  crown.add(visor);
  const badge = new THREE.Mesh(geo('exec-cap-badge', () => new THREE.BoxGeometry(0.06, 0.042, 0.016)), toon(0xd9a33a, { emissive: 0x5c3a00 }));
  badge.position.set(0, 0.108, 0.242);
  crown.add(badge);
  // Tiny silver halo-band gleaming above the peaked executive cap.
  const halo = thin(new THREE.Mesh(
    geo('exec-halo-ring', () => new THREE.TorusGeometry(0.165, 0.017, 6, 22)),
    toon(0xdfe9f7, { emissive: 0x4c6488 }),
  ));
  halo.name = 'exec-halo-ring';
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.385;
  crown.add(halo);
  return hat;
}

function makeSilverHat(): { hat: THREE.Group; halo: THREE.Group } {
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

function makeDeityHat(): { hat: THREE.Group; halo: THREE.Group } {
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

interface BootOptions {
  scaleY?: number;
  laces?: boolean;
  flipFlopStrap?: number;
  buckle?: number;
  steelToe?: number;
  cuff?: boolean;
  leatherWraps?: number;
  moonCuff?: number;
}

function makeBootWith(p: GaryPalette, options: BootOptions = {}): THREE.Group {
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

interface PackRollOptions {
  segments?: number;
  stripeColor?: number;
  tiltStripes?: boolean;
}

function makePackRollWith(p: GaryPalette, options: PackRollOptions = {}): THREE.Group {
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

function makeCloudPackRoll(): THREE.Group {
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

function makeNomadPackRoll(p: GaryPalette): THREE.Group {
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

function makeExecutivePackRoll(): THREE.Group {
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

function fillWizardMug(mug: THREE.Group): void {
  const orb = new THREE.Mesh(geo('wizard-orb', () => new THREE.IcosahedronGeometry(0.055, 2)), WIZARD_ORB_MAT);
  orb.position.y = -0.015;
  mug.add(orb);
  const base = new THREE.Mesh(geo('wizard-orb-base', () => new THREE.TorusGeometry(0.045, 0.01, 5, 12)), toon(0xd6a936));
  base.rotation.x = Math.PI / 2;
  base.position.y = -0.065;
  mug.add(base);
}

function fillSilverMug(mug: THREE.Group): void {
  const cup = mesh(geo('deity-chalice-cup', () => new THREE.CylinderGeometry(0.055, 0.028, 0.07, 12)), 0xd6e1ee, 0.01);
  cup.position.y = -0.015;
  const stem = new THREE.Mesh(geo('deity-chalice-stem', () => new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8)), SILVER_GLOW_MAT);
  stem.position.y = -0.07;
  const foot = new THREE.Mesh(geo('deity-chalice-foot', () => new THREE.CylinderGeometry(0.045, 0.05, 0.015, 12)), SILVER_GLOW_MAT);
  foot.position.y = -0.1;
  mug.add(cup, stem, foot);
}

function fillDeityMug(mug: THREE.Group): void {
  const cup = mesh(geo('deity-chalice-cup', () => new THREE.CylinderGeometry(0.055, 0.028, 0.07, 12)), 0xffd24a, 0.01);
  cup.position.y = -0.015;
  const stem = new THREE.Mesh(geo('deity-chalice-stem', () => new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8)), GOLD_GLOW_MAT);
  stem.position.y = -0.07;
  const foot = new THREE.Mesh(geo('deity-chalice-foot', () => new THREE.CylinderGeometry(0.045, 0.05, 0.015, 12)), GOLD_GLOW_MAT);
  foot.position.y = -0.1;
  mug.add(cup, stem, foot);
}

function fillNomadMug(mug: THREE.Group): void {
  const pivot = fillDefaultMug(mug, GARY_PALETTES.nomad, [0x3a9e99, 0xe8c56d, 0x8a5a32]);
  pivot.rotation.z = 0.07;
}

function fillExecutiveMug(mug: THREE.Group): void {
  const pivot = fillDefaultMug(mug, GARY_PALETTES.executive, [0x2b2f3d, 0xd9a33a, 0x2a1810]);
  const band = thin(new THREE.Mesh(geo('exec-mug-band', () => new THREE.TorusGeometry(0.044, 0.007, 5, 10)), toon(0xd9a33a, { emissive: 0x4a2f00 })));
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.032;
  pivot.add(band);
}

function fillTouristMug(mug: THREE.Group): void {
  const coconut = mesh(geo('coconut-mug', () => new THREE.SphereGeometry(0.055, 10, 8)), 0x8b5a32, 0.01);
  coconut.scale.y = 0.9;
  coconut.position.y = -0.035;
  mug.add(coconut);
  const straw = new THREE.Mesh(geo('coconut-straw', () => new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6)), toon(0xff7e79));
  straw.position.set(0.025, 0.04, 0);
  straw.rotation.z = -0.25;
  mug.add(straw);
}

function fillCrashTestMug(mug: THREE.Group, palette: GaryPalette): void {
  const pivot = fillDefaultMug(mug, palette, [0x8b939d, 0x454a57, 0x2d251f]);
  pivot.rotation.z = 0.12;
}

function fillStuntMug(mug: THREE.Group, palette: GaryPalette): void {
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

export interface AccessoryRig {
  torso: THREE.Group;
  pack: THREE.Group;
  head: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  hat: THREE.Object3D;
}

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

function addTouristAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addSkiProAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const skis = addPackSkis(rig.pack);
  skis.scale.setScalar(1.28);
  return { update(t, speed, reduced) {
    skis.rotation.z = reduced ? 0 : Math.sin(t * 7) * (0.045 + Math.min(0.14, speed * 0.012));
  } };
}

function addCrashTestAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const tape = new THREE.Mesh(geo('crash-wrist-tape', () => new THREE.CylinderGeometry(0.061, 0.061, 0.055, 10)), toon(0xffffff));
  tape.position.y = -0.18;
  rig.elbowL.add(tape);
  return undefined;
}

function addTinfoilAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addWizardAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
  const hem = new THREE.Mesh(geo('wizard-gold-hem', () => new THREE.TorusGeometry(0.208, 0.018, 5, 16)), toon(0xd6a936));
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.055;
  rig.torso.add(hem);
  return undefined;
}

function addCloudHopperAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addSafetyAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addStuntAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addExplorerAccessories(rig: AccessoryRig, palette: GaryPalette): GarySkinExtras | undefined {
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

function addTikiAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addNomadAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addExecutiveAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addSilverAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

function addDeityAccessories(rig: AccessoryRig): GarySkinExtras | undefined {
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

export interface SkinRecipe {
  palette: GaryPalette;
  makeHat: () => THREE.Group;
  makeEmblem: () => THREE.Group;
  /** Optional overrides — default implementations handle palette-tinted boots, bedrolls, and mugs automatically! */
  makeBoot?: (palette: GaryPalette) => THREE.Object3D;
  makePackRoll?: (palette: GaryPalette) => THREE.Object3D;
  mugColors?: readonly [body: number, rim: number, drink: number];
  fillMug?: (mug: THREE.Group, palette: GaryPalette) => void;
  addAccessories?: (rig: AccessoryRig, palette: GaryPalette) => GarySkinExtras | undefined;
}

export const SKIN_RECIPES: Record<GarySkinId, SkinRecipe> = {
  classic: {
    palette: {
      shirt: 0xf2b134, shirtDark: 0xd9952a, sleeve: 0xf2b134, shorts: 0x3b6bb5,
      pack: 0x248c91, strap: 0x1b6e73, roll: 0xff9645, boot: 0x6b4423, sole: 0x3f2814,
      sock: 0xffffff, sockStripe: 0xe0473c, lace: 0xffffff,
    },
    makeHat: makeClassicHat,
    makeEmblem: makeClassicEmblem,
    mugColors: [0xd94336, 0xfff4e0, 0x3f2414],
  },
  marmot: {
    palette: {
      shirt: 0xdb8840, shirtDark: 0x813c23, sleeve: 0xb76233, shorts: 0x703e33,
      pack: 0x7f4231, strap: 0x603425, roll: 0xffca81, boot: 0x643122, sole: 0x331d23,
      sock: 0xffdfaa, sockStripe: 0xb76233, lace: 0xffda93,
    },
    makeHat() {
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
    },
    makeEmblem: makeClassicEmblem,
    addAccessories(rig) {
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
    },
  },
  tourist: {
    palette: {
      shirt: 0x28b5b5, shirtDark: 0x168b91, sleeve: 0x28b5b5, shorts: 0xe0c080,
      pack: 0xd8b26e, strap: 0xa87843, roll: 0xfff0ce, boot: 0xc68b54, sole: 0x80502e,
      sock: 0xffffff, sockStripe: 0xff7e79, lace: 0xffe3ad,
    },
    makeHat: makeTouristHat,
    makeEmblem: makeTouristEmblem,
    makeBoot: (p) => makeBootWith(p, { scaleY: 0.38, laces: false, flipFlopStrap: 0xffe3ad }),
    makePackRoll: (p) => makePackRollWith(p, { stripeColor: 0xff7e79 }),
    fillMug: (mug) => fillTouristMug(mug),
    addAccessories: addTouristAccessories,
  },
  beekeeper: {
    palette: {
      shirt: 0xe6d5a9, shirtDark: 0xc4ad79, sleeve: 0xe6d5a9, shorts: 0xe6d5a9,
      pack: 0x6f7f4b, strap: 0x4e5c35, roll: 0xf4bf37, boot: 0x3a3d40, sole: 0x202326,
      sock: 0xe6d5a9, sockStripe: 0xc4ad79, lace: 0x747b80,
    },
    makeHat: makeBeekeeperHat,
    makeEmblem: makeBeekeeperEmblem,
    mugColors: [0xe5a62d, 0xffe088, 0x9a5c16],
  },
  skipro: {
    palette: {
      shirt: 0xe83e8c, shirtDark: 0x26d0ce, sleeve: 0x26d0ce, shorts: 0x24345c,
      pack: 0x44356f, strap: 0x26d0ce, roll: 0xffe65c, boot: 0x2fd6d6, sole: 0xf2fbff,
      sock: 0xf4f5ff, sockStripe: 0xe83e8c, lace: 0xe83e8c,
    },
    makeHat: makeSkiHat,
    makeEmblem: makeSkiProEmblem,
    makeBoot: (p) => makeBootWith(p, { cuff: true }),
    mugColors: [0x26d0ce, 0xf7f4ec, 0x5a2e20],
    addAccessories: addSkiProAccessories,
  },
  crashtest: {
    palette: {
      shirt: 0xf4c430, shirtDark: 0x2b2e38, sleeve: 0xf4c430, shorts: 0x2b2e38,
      pack: 0x454a57, strap: 0x252932, roll: 0xf4c430, boot: 0x17191f, sole: 0x08090c,
      sock: 0xf4c430, sockStripe: 0x17191f, lace: 0xf4c430,
    },
    makeHat: makeCrashHat,
    makeEmblem: makeCrashTestEmblem,
    makePackRoll: (p) => makePackRollWith(p, { stripeColor: 0x17191f, tiltStripes: true }),
    fillMug: (mug, p) => fillCrashTestMug(mug, p),
    addAccessories: addCrashTestAccessories,
  },
  tinfoil: {
    palette: {
      shirt: 0x5c5882, shirtDark: 0x403c64, sleeve: 0x5c5882, shorts: 0x323c54,
      pack: 0x9aa6b5, strap: 0x657384, roll: 0xcbd5df, boot: 0x30313d, sole: 0x171821,
      sock: 0x43475c, sockStripe: 0x9aa6b5, lace: 0xcbd5df,
    },
    makeHat: makeTinfoilHat,
    makeEmblem: makeTinfoilEmblem,
    makePackRoll: (p) => makePackRollWith(p, { segments: 7 }),
    mugColors: [0xaeb9c4, 0xe0e6ed, 0x343943],
    addAccessories: addTinfoilAccessories,
  },
  wizard: {
    palette: {
      shirt: 0x392b7a, shirtDark: 0xd6a936, sleeve: 0x392b7a, shorts: 0x221b4d,
      pack: 0x59327a, strap: 0xd6a936, roll: 0xe8d5a2, boot: 0x543080, sole: 0x2a1746,
      sock: 0x392b7a, sockStripe: 0xd6a936, lace: 0xffd85e,
    },
    makeHat: makeWizardHat,
    makeEmblem: makeWizardEmblem,
    makeBoot: (p) => makeBootWith(p, { buckle: 0xffd85e }),
    fillMug: (mug) => fillWizardMug(mug),
    addAccessories: addWizardAccessories,
  },
  cloudhopper: {
    palette: {
      shirt: 0x6ec6f5, shirtDark: 0xeef6ff, sleeve: 0x6ec6f5, shorts: 0xeef6ff,
      pack: 0xf0cf7b, strap: 0xfff1b9, roll: 0xeef6ff, boot: 0x75c9f4, sole: 0xf7fcff,
      sock: 0xeef6ff, sockStripe: 0x6ec6f5, lace: 0xffffff,
    },
    makeHat: () => makeCloudHat().hat,
    makeEmblem: makeCloudHopperEmblem,
    makeBoot: (p) => makeBootWith(p, { cuff: true }),
    makePackRoll: () => makeCloudPackRoll(),
    mugColors: [0xeef6ff, 0xf0cf7b, 0x8a6845],
    addAccessories: addCloudHopperAccessories,
  },
  safety: {
    palette: {
      shirt: 0xd9f22b, shirtDark: 0x9bad18, sleeve: 0xf7f7ef, shorts: 0x2a3c5c,
      pack: 0xe86f24, strap: 0x454b53, roll: 0xf27c27, boot: 0x76502e, sole: 0x363a40,
      sock: 0xf3f3e9, sockStripe: 0x2a3c5c, lace: 0xe6edf0,
    },
    makeHat: makeSafetyHat,
    makeEmblem: makeSafetyEmblem,
    makeBoot: (p) => makeBootWith(p, { steelToe: 0x8c969c }),
    makePackRoll: (p) => makePackRollWith(p, { stripeColor: 0xffd45c }),
    mugColors: [0xf27c27, 0xf7f4ec, 0x3f2414],
    addAccessories: addSafetyAccessories,
  },
  stunt: {
    palette: {
      shirt: 0xf7f4ec, shirtDark: 0xd63638, sleeve: 0xf7f4ec, shorts: 0xd63638,
      pack: 0xf7f4ec, strap: 0x2861a8, roll: 0xd63638, boot: 0xd63638, sole: 0xf7f4ec,
      sock: 0xf7f4ec, sockStripe: 0x2861a8, lace: 0xffffff,
    },
    makeHat: makeStuntHat,
    makeEmblem: makeStuntEmblem,
    fillMug: (mug, p) => fillStuntMug(mug, p),
    addAccessories: addStuntAccessories,
  },
  explorer: {
    palette: {
      shirt: 0x8c9b56, shirtDark: 0x4f5e34, sleeve: 0x8c9b56, shorts: 0x5e5342,
      pack: 0xa87444, strap: 0x6e4f2c, roll: 0xefe4c8, boot: 0x4c3728, sole: 0x2b1f16,
      sock: 0xe4d8bd, sockStripe: 0x4f5e34, lace: 0xe8d9b0,
    },
    makeHat: makeExplorerHat,
    makeEmblem: makeExplorerEmblem,
    makePackRoll: (p) => makePackRollWith(p, { stripeColor: 0xa87444, segments: 8 }),
    mugColors: [0x8c9b56, 0xe2d2a8, 0x3f2414],
    addAccessories: addExplorerAccessories,
  },
  tiki: {
    palette: {
      shirt: 0xe8524a, shirtDark: 0x45d6c2, sleeve: 0xe8524a, shorts: 0xd4b483,
      pack: 0x6b482f, strap: 0x4a3020, roll: 0xffd24a, boot: 0x5c4333, sole: 0x2e211a,
      sock: 0xfff3d6, sockStripe: 0xffd24a, lace: 0xffd24a,
    },
    makeHat: makeTikiHat,
    makeEmblem: makeTikiEmblem,
    makePackRoll: (p) => makePackRollWith(p, { stripeColor: 0x45d6c2 }),
    mugColors: [0xe8524a, 0xffd94a, 0x3f2414],
    addAccessories: addTikiAccessories,
  },
  nomad: {
    palette: {
      shirt: 0xe3c07a, shirtDark: 0x2b9c98, sleeve: 0xe3c07a, shorts: 0xb88952,
      pack: 0x8a623e, strap: 0x5d3f26, roll: 0x3a9e99, boot: 0x7b5534, sole: 0x4a2f1b,
      sock: 0xf0dfbd, sockStripe: 0x2b9c98, lace: 0xd9b06a,
    },
    makeHat: makeNomadHat,
    makeEmblem: makeNomadEmblem,
    makeBoot: (p) => makeBootWith(p, { leatherWraps: p.strap }),
    makePackRoll: makeNomadPackRoll,
    fillMug: (mug) => fillNomadMug(mug),
    addAccessories: addNomadAccessories,
  },
  executive: {
    palette: {
      shirt: 0x223456, shirtDark: 0xd9a33a, sleeve: 0x1c2a46, shorts: 0x2b2f3d,
      pack: 0x4d3426, strap: 0xd9a33a, roll: 0x4d3426, boot: 0x23283a, sole: 0x11141f,
      sock: 0xf2f2f5, sockStripe: 0xd9a33a, lace: 0xf2f2f5,
    },
    makeHat: makeExecutiveHat,
    makeEmblem: makeExecutiveEmblem,
    makeBoot: (p) => makeBootWith(p, { moonCuff: 0xcfd9e6 }),
    makePackRoll: () => makeExecutivePackRoll(),
    fillMug: (mug) => fillExecutiveMug(mug),
    addAccessories: addExecutiveAccessories,
  },
  silver: {
    palette: {
      shirt: 0xf2f7fc, shirtDark: 0xd4dfec, sleeve: 0xe6eff8, shorts: 0x7f93ad,
      pack: 0xc6d4e6, strap: 0x93a8c2, roll: 0xe4edf7, boot: 0xaab9cc, sole: 0x62738a,
      sock: 0xf2f7fc, sockStripe: 0x93a8c2, lace: 0xffffff,
    },
    makeHat: () => makeSilverHat().hat,
    makeEmblem: makeSilverEmblem,
    fillMug: (mug) => fillSilverMug(mug),
    addAccessories: addSilverAccessories,
  },
  deity: {
    palette: {
      shirt: 0xffd24a, shirtDark: 0xe5a620, sleeve: 0xfff2b2, shorts: 0xe5a620,
      pack: 0xe5a620, strap: 0xfff2b2, roll: 0xffd24a, boot: 0xffcf4a, sole: 0xd18a16,
      sock: 0xfff2b2, sockStripe: 0xffd24a, lace: 0xfff7d6,
    },
    makeHat: () => makeDeityHat().hat,
    makeEmblem: makeDeityEmblem,
    fillMug: (mug) => fillDeityMug(mug),
    addAccessories: addDeityAccessories,
  },
};

export const GARY_PALETTES: Record<GarySkinId, GaryPalette> = Object.fromEntries(
  (Object.entries(SKIN_RECIPES) as [GarySkinId, SkinRecipe][]).map(([id, recipe]) => [id, recipe.palette]),
) as Record<GarySkinId, GaryPalette>;

/** All headgear shares the beanie souvenir contract: local y=0 is the bottom rim. */
export function makeSkinHat(skinId: GarySkinId): THREE.Group {
  const hat = SKIN_RECIPES[skinId].makeHat();
  hat.name = `gary-hat-${skinId}`;
  return hat;
}

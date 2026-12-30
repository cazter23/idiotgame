import { resortSign } from '../sizzle-brand';
import * as THREE from 'three';
import type { ShrineMonumentId } from '../../sim/citations';
import type { DeathKind } from '../../sim/gary';
import type { LevelVisualTheme } from '../../sim/level';
import type { PowerKind } from '../../sim/powers';
import { DEFAULT_BIOME_MAP, type BiomeMap } from '../biomes';
import { makeContactShadow, outline, part, toon, toonRamp } from '../materials';
import { getTheme, type BaseCampStyle } from '../themes';
import { COLORS, craftPart, facet, snowPart, SNOW_LUMP } from './shared';
import { makeCartoonBee } from './hazards';
import { buildShrineMonument } from './shrine-monuments';

const SHRINE_BIOME = {
  meadow: { stoneA: 0x9a9083, stoneB: 0x82786c, cap: 0x64b648 },
  alpine: { stoneA: 0x948d83, stoneB: 0x767067, cap: 0x87954a },
  ridge: { stoneA: 0xa2aab7, stoneB: 0x7b8391, cap: 0xf2f6fa },
} as const;

// Shared shrine geometries so every climb reuses them with zero per-spawn GPU allocations.
const SHRINE_GEO = {
  plinth: new THREE.BoxGeometry(1.04, 0.16, 0.66),
  pedestal: new THREE.BoxGeometry(0.78, 0.28, 0.5),
  brazier: new THREE.CylinderGeometry(0.18, 0.12, 0.1, 8),
  post: new THREE.CylinderGeometry(0.055, 0.068, 0.72, 7),
  lintel: new THREE.BoxGeometry(1.06, 0.09, 0.44),
  roofSlope: new THREE.BoxGeometry(0.68, 0.075, 0.58),
  roofCap: new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8),
  flameOuter: new THREE.ConeGeometry(0.115, 0.36, 8),
  flameInner: new THREE.ConeGeometry(0.062, 0.21, 7),
  pinStem: new THREE.CylinderGeometry(0.032, 0.038, 0.42, 6),
  pinHub: new THREE.SphereGeometry(0.062, 8, 6),
  pinBlade: new THREE.BoxGeometry(0.13, 0.3, 0.025),
  ribbon: new THREE.BoxGeometry(0.07, 0.34, 0.02),
  monolith: facet(new THREE.CylinderGeometry(0.18, 0.24, 0.54, 6)),
  monolithCap: new THREE.SphereGeometry(0.21, 8, 6),
  cradle: new THREE.TorusGeometry(0.16, 0.04, 6, 12),
  boulder: facet(new THREE.IcosahedronGeometry(0.22, 0)),
  boulderHalo: new THREE.TorusGeometry(0.33, 0.028, 6, 20),
  devotionHalo: new THREE.TorusGeometry(0.26, 0.04, 6, 20),
  devotionSpark: new THREE.OctahedronGeometry(0.065, 0),
  nimbusLobe: new THREE.SphereGeometry(0.16, 10, 8),
  nimbusSide: new THREE.SphereGeometry(0.115, 8, 6),
};

const PINWHEEL_COLORS = [0x5bc0eb, 0xff6b57, 0xffd23f, 0xfff3d6] as const;

function buildShrineTopper(
  g: THREE.Group,
  power: PowerKind,
  pal: (typeof SHRINE_BIOME)['meadow' | 'alpine' | 'ridge'],
  snowy: boolean,
) {
  // Power-specific silhouette topper perched above the rooflet.
  if (power === 'gust') {
    const stem = part(SHRINE_GEO.pinStem, 0x6f4729, { outline: 0.014 });
    stem.position.set(0, 1.56, 0.02);
    g.add(stem);

    const spinner = new THREE.Group();
    spinner.name = 'spinner';
    spinner.position.set(0, 1.72, 0.1);
    const hub = part(SHRINE_GEO.pinHub, 0xf2b134, { outline: 0.014, castShadow: false });
    spinner.add(hub);
    PINWHEEL_COLORS.forEach((col, i) => {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i * Math.PI) / 2 + 0.3;
      const blade = part(SHRINE_GEO.pinBlade, col, { outline: 0.012, castShadow: false });
      blade.position.set(0.055, 0.17, 0);
      blade.rotation.z = -0.18;
      bladeWrap.add(blade);
      spinner.add(bladeWrap);
    });
    g.add(spinner);

    for (const [x, rz] of [
      [-0.48, -0.22],
      [0.48, 0.2],
    ]) {
      const rib = craftPart(SHRINE_GEO.ribbon, 0x5bc0eb, 'cloth', { outline: 0.012, castShadow: false });
      rib.position.set(x, 0.94, 0.12);
      rib.rotation.z = rz;
      g.add(rib);
    }
  } else if (power === 'earth') {
    const rock = part(SHRINE_GEO.monolith, pal.stoneA, { outline: 0.022 });
    rock.position.set(0, 1.62, 0);
    const cap = part(SHRINE_GEO.monolithCap, pal.cap, { outline: 0.018, emissive: snowy ? 0x1c2026 : 0 });
    cap.scale.set(1.0, 0.45, 0.9);
    cap.position.set(0, 1.88, 0);
    g.add(rock, cap);
  } else if (power === 'nimbus') {
    const center = part(SHRINE_GEO.nimbusLobe, 0xfffbf0, { outline: 0.016, emissive: 0x2a2618 });
    center.scale.set(1.25, 0.78, 0.95);
    center.position.set(0, 1.62, 0);
    const left = part(SHRINE_GEO.nimbusSide, 0xfffbf0, { outline: 0.014, castShadow: false });
    left.position.set(-0.18, 1.57, 0.02);
    const right = part(SHRINE_GEO.nimbusSide, 0xfffbf0, { outline: 0.014, castShadow: false });
    right.position.set(0.18, 1.57, -0.02);
    const halo = new THREE.Mesh(SHRINE_GEO.boulderHalo, toon(0xffd966, { emissive: 0xffc532 }));
    halo.rotation.x = Math.PI / 2;
    halo.scale.setScalar(0.92);
    halo.position.set(0, 1.63, 0);
    g.add(center, left, right, halo);
  } else if (power === 'tether') {
    const knot = part(SHRINE_GEO.nimbusSide, 0xffe478, { outline: 0.014, emissive: 0xffb833 });
    knot.scale.setScalar(0.82);
    knot.position.set(0, 1.46, 0);
    const halo = new THREE.Mesh(SHRINE_GEO.boulderHalo, toon(0xffe066, { emissive: 0xffc532 }));
    halo.rotation.set(0.45, 0, 0.2);
    halo.scale.setScalar(1.08);
    halo.position.set(0, 1.72, 0);
    g.add(knot, halo);
  } else if (power === 'chrono') {
    const orb = part(SHRINE_GEO.nimbusSide, 0x7ef2ff, { outline: 0.014, emissive: 0x38d0e8 });
    orb.scale.setScalar(0.92);
    orb.position.set(0, 1.58, 0);
    const ring = new THREE.Mesh(SHRINE_GEO.boulderHalo, toon(0xffdf6b, { emissive: 0xffc532 }));
    ring.rotation.set(0.65, 0.3, 0);
    ring.scale.setScalar(1.15);
    ring.position.set(0, 1.58, 0);
    g.add(orb, ring);
  } else {
    const cradle = part(SHRINE_GEO.cradle, pal.stoneB, { outline: 0.015 });
    cradle.rotation.x = Math.PI / 2;
    cradle.position.set(0, 1.4, 0);
    const rock = part(SHRINE_GEO.boulder, 0x9aa4c2, { outline: 0.02, emissive: 0x2a2410 });
    rock.position.set(0, 1.62, 0);
    const halo = new THREE.Mesh(SHRINE_GEO.boulderHalo, toon(0xfff3a0, { emissive: 0xffd84a }));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.65, 0);
    g.add(cradle, rock, halo);
  }
}

/** A biome-matched wayside shrine (or unlocked 3D monument) topped with whatever power Gary thinks saved him. */
export function makeShrine(
  power: PowerKind = 'earth',
  simX = 0,
  biomes: BiomeMap = DEFAULT_BIOME_MAP,
  tier: 0 | 1 | 2 | 3 = 0,
  monument: ShrineMonumentId = 'classic',
): THREE.Group {
  const pal = SHRINE_BIOME[biomes.at(simX)];
  if (monument !== 'classic') {
    return buildShrineMonument(monument, pal, tier);
  }
  const g = new THREE.Group();
  const snowy = biomes.isSnowy(simX);
  const blessed = tier >= 2;
  const gilded = tier >= 3;

  const shadow = makeContactShadow(0.58, 0.42);
  shadow.position.y = 0.025;
  g.add(shadow);

  const plinth = part(SHRINE_GEO.plinth, gilded ? 0xffc532 : pal.stoneB, { outline: 0.024 });
  plinth.position.y = 0.08;
  const pedestal = part(SHRINE_GEO.pedestal, gilded ? 0xffe37a : pal.stoneA, { outline: 0.022 });
  pedestal.position.y = 0.3;
  const brazier = part(SHRINE_GEO.brazier, gilded ? 0xffc532 : blessed ? 0xd8a33a : 0x5c534d, {
    outline: 0.018,
    castShadow: false,
    emissive: blessed ? 0x4a2a08 : 0,
  });
  brazier.position.set(0, 0.49, 0.06);
  g.add(plinth, pedestal, brazier);

  // Cozy layered miracle flame sheltered between the timber posts.
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.set(0, 0.53, 0.06);
  const outer = new THREE.Mesh(SHRINE_GEO.flameOuter, toon(0xff9f24, { emissive: 0xff5e00 }));
  outer.position.y = 0.17;
  const inner = new THREE.Mesh(SHRINE_GEO.flameInner, toon(0xfff2a6, { emissive: 0xffc83b }));
  inner.position.set(0, 0.13, 0.048);
  inner.scale.set(0.8, 0.72, 0.65);
  flame.add(outer, inner);
  g.add(flame);

  // Rustic 2-post mini shelter / torii rooflet.
  for (const x of [-0.31, 0.31]) {
    const post = part(SHRINE_GEO.post, 0x825531, { outline: 0.02 });
    post.position.set(x, 0.78, 0);
    g.add(post);
  }
  const lintel = part(SHRINE_GEO.lintel, gilded ? 0xffc532 : 0x6f4729, { outline: 0.02 });
  lintel.position.set(0, 1.13, 0);
  g.add(lintel);

  for (const side of [-1, 1]) {
    const slope = part(SHRINE_GEO.roofSlope, gilded ? 0xffe37a : 0x5a463d, { outline: 0.02 });
    slope.position.set(side * 0.28, 1.24, 0);
    slope.rotation.z = -side * 0.36;
    g.add(slope);
  }
  const ridgeBeam = part(SHRINE_GEO.roofCap, gilded ? 0xffc532 : 0x4b3a33, { outline: 0.016 });
  ridgeBeam.rotation.x = Math.PI / 2;
  ridgeBeam.position.set(0, 1.35, 0);
  g.add(ridgeBeam);

  if (snowy) {
    const snowCap = snowPart(SNOW_LUMP, 0.016);
    snowCap.scale.set(0.56, 0.12, 0.32);
    snowCap.position.set(0, 1.37, 0);
    g.add(snowCap);
  }

  buildShrineTopper(g, power, pal, snowy);

  // Anchor points for WorldView's pooled animated shrine ribbon and warm twilight lantern glow.
  const ribbonMount = new THREE.Object3D();
  ribbonMount.name = 'ribbonMount';
  ribbonMount.position.set(0.44, 1.29, 0.06);
  g.add(ribbonMount);
  const lanternMount = new THREE.Object3D();
  lanternMount.name = 'lanternMount';
  lanternMount.position.set(0, 0.66, 0.06);
  g.add(lanternMount);

  // Devotion Tier 2 adds a warm halo; Tier 3 gilds the shrine with a floating halo and sparkles.
  if (blessed) {
    const halo = new THREE.Mesh(
      SHRINE_GEO.devotionHalo,
      toon(gilded ? 0xffc532 : 0xffd76a, { emissive: gilded ? 0xffb21a : 0xd98a18 }),
    );
    halo.name = 'devotionHalo';
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, gilded ? 1.92 : 1.68, 0);
    halo.scale.setScalar(gilded ? 1.12 : 0.72);
    halo.userData.baseY = halo.position.y;
    g.add(halo);
  }
  if (gilded) {
    for (const [x, y, z, phase] of [
      [-0.42, 2.02, 0.1, 0],
      [0.42, 1.84, 0.1, 1.7],
    ] as const) {
      const spark = new THREE.Mesh(
        SHRINE_GEO.devotionSpark,
        toon(0xffe37a, { emissive: 0xffc532 }),
      );
      spark.name = 'devotionSpark';
      spark.position.set(x, y, z);
      spark.userData.baseY = y;
      spark.userData.phase = phase;
      g.add(spark);
    }
  }
  return g;
}

// Shared grave geometries so every climb reuses them with zero per-spawn GPU allocations.
const GRAVE_GEO = {
  stone: facet(new THREE.DodecahedronGeometry(1, 0)),
  post: new THREE.BoxGeometry(0.13, 0.88, 0.1),
  crossbar: new THREE.BoxGeometry(0.56, 0.11, 0.09),
  bandage: new THREE.BoxGeometry(0.18, 0.15, 0.125),
  splinter: new THREE.BoxGeometry(0.055, 0.28, 0.06),
  gouge: new THREE.BoxGeometry(0.022, 0.24, 0.02),
  pancake: new THREE.CylinderGeometry(0.38, 0.42, 0.12, 12),
  halo: new THREE.TorusGeometry(0.28, 0.028, 6, 18),
  spike: new THREE.ConeGeometry(0.075, 0.28, 5),
  duckBody: new THREE.SphereGeometry(0.11, 10, 8),
  duckHead: new THREE.SphereGeometry(0.078, 10, 8),
  duckBeak: new THREE.ConeGeometry(0.032, 0.08, 6),
  bolt: new THREE.BoxGeometry(0.07, 0.24, 0.04),
  snowBody: new THREE.SphereGeometry(0.28, 12, 10),
  snowHead: new THREE.SphereGeometry(0.18, 10, 8),
  carrot: new THREE.ConeGeometry(0.035, 0.18, 6),
  beanieCap: new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
};

function addGraveTrim(
  g: THREE.Group,
  kind: DeathKind,
  woodColor: number,
  pal: (typeof SHRINE_BIOME)['meadow' | 'alpine' | 'ridge'],
) {
  if (kind === 'drowned') {
    // Tiny yellow rubber ducky perched atop the crossbar so it stays visible above grass.
    const duck = new THREE.Group();
    duck.position.set(0.19, 0.8, 0.03);
    duck.scale.setScalar(1.15);
    duck.rotation.y = -0.35;
    const dBody = part(GRAVE_GEO.duckBody, 0xffd93b, { outline: 0.012, castShadow: false });
    dBody.scale.set(1.2, 0.85, 0.95);
    const dHead = part(GRAVE_GEO.duckHead, 0xffd93b, { outline: 0.01, castShadow: false });
    dHead.position.set(0.08, 0.11, 0);
    const beak = new THREE.Mesh(GRAVE_GEO.duckBeak, toon(0xff7a2e));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.16, 0.1, 0);
    duck.add(dBody, dHead, beak);
    g.add(duck);
  } else if (kind === 'mauled') {
    // Three claw slashes across the post plus a snapped splinter jutting sideways.
    for (const dx of [-0.035, 0, 0.035]) {
      const gouge = new THREE.Mesh(GRAVE_GEO.gouge, toon(0x2e170d));
      gouge.position.set(dx, 0.44, 0.058);
      gouge.rotation.z = -0.22;
      g.add(gouge);
    }
    const splinter = part(GRAVE_GEO.splinter, woodColor, { outline: 0.012, castShadow: false });
    splinter.position.set(0.1, 0.92, 0.01);
    splinter.rotation.z = -0.65;
    g.add(splinter);
  } else if (kind === 'zapped') {
    // Golden lightning bolt zig beside the charred post.
    const boltMat = toon(0xffe14d, { emissive: 0xffb300 });
    const b1 = new THREE.Mesh(GRAVE_GEO.bolt, boltMat);
    b1.position.set(0.24, 0.96, 0.06);
    b1.rotation.z = -0.35;
    const b2 = new THREE.Mesh(GRAVE_GEO.bolt, boltMat);
    b2.position.set(0.27, 0.82, 0.06);
    b2.rotation.z = 0.65;
    b2.scale.y = 0.68;
    const b3 = new THREE.Mesh(GRAVE_GEO.bolt, boltMat);
    b3.position.set(0.26, 0.67, 0.06);
    b3.rotation.z = -0.4;
    g.add(b1, b2, b3);
  } else if (kind === 'stung') {
    // Plump striped cartoon bee perched atop the crossbar as a stung memorial.
    const bee = makeCartoonBee();
    bee.root.position.set(0.18, 0.82, 0.04);
    bee.root.scale.setScalar(1.35);
    bee.root.rotation.set(0.1, -0.35, 0.18);
    g.add(bee.root);
  } else if (kind === 'toasted') {
    // Glowing volcanic ember perched atop the scorched post.
    const ember = part(GRAVE_GEO.stone, 0xff621a, { outline: 0.014, emissive: 0xff4500, castShadow: false });
    ember.scale.set(0.14, 0.12, 0.14);
    ember.position.set(0, 0.88, 0.03);
    g.add(ember);
  } else if (kind === 'chomped') {
    // Tiny leafy sprout + bright red berry marking a chomped hiker.
    const leaf = part(GRAVE_GEO.spike, 0x2ea65a, { outline: 0.012, castShadow: false });
    leaf.scale.set(0.85, 0.65, 0.85);
    leaf.position.set(-0.12, 0.84, 0.03);
    leaf.rotation.z = 0.55;
    const berry = part(GRAVE_GEO.stone, 0xff4566, { outline: 0.012, emissive: 0xc82240, castShadow: false });
    berry.scale.set(0.11, 0.11, 0.11);
    berry.position.set(0.12, 0.84, 0.04);
    g.add(leaf, berry);
  } else if (kind === 'quicksunk') {
    // Tiny golden sand mound + protruding stone miniature beanie marking a quicksunk hiker.
    const mound = part(GRAVE_GEO.stone, 0xd9a252, { outline: 0.014, castShadow: false });
    mound.scale.set(0.32, 0.14, 0.24);
    mound.position.set(0, 0.82, 0.02);
    const cap = part(GRAVE_GEO.stone, 0xe0473c, { outline: 0.012, castShadow: false });
    cap.scale.set(0.12, 0.1, 0.12);
    cap.position.set(0.02, 0.92, 0.03);
    g.add(mound, cap);
  } else if (kind === 'scorched') {
    // Tiny charred sun-prism crystal + glowing amber ember crowning a solar-scorched hiker's grave.
    const prism = part(GRAVE_GEO.stone, 0x3b3532, { outline: 0.014, castShadow: false });
    prism.scale.set(0.14, 0.2, 0.14);
    prism.rotation.z = 0.22;
    prism.position.set(0, 0.9, 0.03);
    const ember = part(GRAVE_GEO.stone, 0xffc83d, { outline: 0.01, emissive: 0xff8c1a, castShadow: false });
    ember.scale.set(0.09, 0.09, 0.09);
    ember.position.set(0.04, 1.02, 0.04);
    g.add(prism, ember);
  } else if (kind === 'gonged') {
    // Tiny cracked golden sun-gong disc crowning a pendulum-gonged hiker's grave.
    const gong = part(GRAVE_GEO.stone, 0xe8b538, { outline: 0.015, emissive: 0x5c3606, castShadow: false });
    gong.scale.set(0.24, 0.24, 0.06);
    gong.position.set(0, 0.92, 0.03);
    const boss = part(GRAVE_GEO.stone, 0xffe478, { outline: 0.01, castShadow: false });
    boss.scale.set(0.09, 0.09, 0.08);
    boss.position.set(0, 0.92, 0.07);
    g.add(gong, boss);
  } else if (kind === 'returned') {
    // Tiny stamped Return-to-Sender parcel envelope perched on the grave crossbar.
    const env = part(GRAVE_GEO.stone, 0xf8f3e6, { outline: 0.014, castShadow: false });
    env.scale.set(0.28, 0.19, 0.05);
    env.rotation.z = -0.14;
    env.position.set(0, 0.9, 0.03);
    const seal = part(GRAVE_GEO.stone, 0xd93a32, { outline: 0.01, castShadow: false });
    seal.scale.set(0.08, 0.08, 0.06);
    seal.position.set(0.04, 0.9, 0.06);
    g.add(env, seal);
  } else {
    // Crisp white cartoon bandage wrapped across the crossbar ('splat', 'flung', and 'spiked').
    const band = craftPart(GRAVE_GEO.bandage, 0xf5f1e6, 'cloth', { outline: 0.012, castShadow: false });
    band.position.set(0, 0.68, 0.025);
    band.rotation.z = 0.35;
    g.add(band);
    if (kind === 'spiked') {
      const spike = part(GRAVE_GEO.spike, pal.stoneB, { outline: 0.014 });
      spike.position.set(0.24, 0.24, 0.1);
      spike.rotation.z = -0.25;
      g.add(spike);
    }
  }
}

/** A crooked alpine grave memorial tailored to how Gary died and which biome he's in. */
export function makeGrave(kind: DeathKind = 'splat', simX = 0, biomes: BiomeMap = DEFAULT_BIOME_MAP): THREE.Group {
  const g = new THREE.Group();
  const pal = SHRINE_BIOME[biomes.at(simX)];

  const shadow = makeContactShadow(0.42, 0.3);
  shadow.position.y = 0.025;
  g.add(shadow);

  // Biome-matched pebble cairn base.
  for (const [x, y, z, sx, sy, sz, shade] of [
    [-0.18, 0.08, 0.06, 0.16, 0.11, 0.14, pal.stoneB],
    [0.19, 0.07, 0.03, 0.15, 0.1, 0.13, pal.stoneA],
    [0.02, 0.09, -0.1, 0.17, 0.11, 0.14, pal.stoneA],
    [-0.02, 0.1, 0.12, 0.12, 0.08, 0.11, pal.stoneB],
  ] as const) {
    const pebble = part(GRAVE_GEO.stone, shade, { outline: 0.016, castShadow: false });
    pebble.scale.set(sx, sy, sz);
    pebble.position.set(x, y, z);
    g.add(pebble);
  }

  if (kind === 'snowballed') {
    // Snowman memorial wearing Gary's signature red beanie!
    const base = part(GRAVE_GEO.snowBody, 0xf2f7ff, { outline: 0.02, emissive: 0x1a2638 });
    base.scale.set(1.08, 0.9, 1.0);
    base.position.set(0, 0.28, 0);
    const head = part(GRAVE_GEO.snowHead, 0xf7fbff, { outline: 0.018, emissive: 0x1a2638 });
    head.position.set(0, 0.64, 0);
    const carrot = new THREE.Mesh(GRAVE_GEO.carrot, toon(0xff7a2e));
    carrot.rotation.z = -Math.PI / 2;
    carrot.position.set(0.21, 0.64, 0.05);
    const cap = part(GRAVE_GEO.beanieCap, 0xe0473c, { outline: 0.014, castShadow: false });
    cap.position.set(0, 0.74, 0);
    cap.rotation.z = -0.14;
    g.add(base, head, carrot, cap);
    g.rotation.z = (Math.random() - 0.5) * 0.14;
    return g;
  }

  if (kind === 'flattened' || kind === 'smitten') {
    const slab = part(GRAVE_GEO.pancake, kind === 'smitten' ? 0x9aa4c2 : pal.stoneA, {
      outline: 0.022,
      emissive: kind === 'smitten' ? 0x2a2410 : 0,
    });
    slab.position.set(0, 0.2, 0);
    g.add(slab);
    if (kind === 'smitten') {
      const halo = new THREE.Mesh(GRAVE_GEO.halo, toon(0xfff3a0, { emissive: 0xffd84a }));
      halo.rotation.set(Math.PI / 2 - 0.18, 0.2, 0);
      halo.position.set(0.04, 0.44, 0);
      g.add(halo);
    }
    g.rotation.z = (Math.random() - 0.5) * 0.18;
    return g;
  }

  const woodColor = kind === 'zapped' || kind === 'toasted' ? 0x322f38 : 0x825531;
  const barColor = kind === 'zapped' || kind === 'toasted' ? 0x26242b : 0x6f4729;
  const post = part(GRAVE_GEO.post, woodColor, { outline: 0.02 });
  post.position.set(0, 0.5, 0);
  const bar = part(GRAVE_GEO.crossbar, barColor, { outline: 0.018 });
  bar.position.set(0, 0.68, 0.02);
  bar.rotation.z = kind === 'mauled' ? -0.18 : 0.05;
  g.add(post, bar);

  addGraveTrim(g, kind, woodColor, pal);

  g.rotation.z = (Math.random() - 0.5) * 0.18;
  return g;
}

// ------------------------------------------------------------------ Signs & Summit Flag

export type SignStyle = Exclude<BaseCampStyle, 'none'>;

export interface SignOpts {
  piste?: boolean;
  resort?: number;
  theme?: LevelVisualTheme;
  signStyle?: SignStyle;
  subtitle?: string;
  clawed?: boolean;
  snowy?: boolean;
  width?: number;
}

const SIGN_POST_GEO = new THREE.CylinderGeometry(0.085, 0.115, 1.82, 7);
const SIGN_CAP_GEO = new THREE.ConeGeometry(0.115, 0.14, 7);
const SIGN_BRACE_GEO = new THREE.BoxGeometry(0.08, 0.52, 0.08);
const SIGN_STONE_GEO = facet(new THREE.DodecahedronGeometry(0.24, 0));

const SIGN_FRAME_COLORS: Record<SignStyle, { post: number; cap: number; edge: number }> = {
  meadow: { post: COLORS.wood, cap: 0x6b4524, edge: 0x8f5f32 },
  ranger: { post: 0x4f3522, cap: 0x2f231b, edge: 0x3f2d21 },
  lodge: { post: 0x2c425e, cap: 0x1e2e44, edge: 0x192e4c },
  cabana: { post: 0x7c5432, cap: 0x52341d, edge: 0x0b4c5c },
  oasis: { post: 0x9b7444, cap: 0xd4a442, edge: 0xc2985d },
  celestial: { post: 0xcfa246, cap: 0xf4cf64, edge: 0x1d2d52 },
};

function resolveSignStyle(opts: SignOpts): SignStyle {
  if (opts.signStyle) return opts.signStyle;
  if (opts.resort !== undefined) return 'cabana';
  if (opts.piste) return 'lodge';
  if (opts.theme) {
    const base = getTheme(opts.theme).baseCamp.style;
    if (base !== 'none') return base;
  }
  return 'meadow';
}

/** Draws a high-contrast, biome-distinct typographic sign face onto a 640x200 canvas. */
function paintSignFace(ctx: CanvasRenderingContext2D, text: string, opts: SignOpts, style: SignStyle) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const sub = opts.subtitle?.trim() ?? '';
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (opts.resort !== undefined || style === 'cabana') {
    resortSign(ctx, text, sub, opts.resort ?? 0.3);
  } else if (opts.piste || style === 'lodge') {
    // Crisp European Alpine Piste Enamel: italicized speed-skewed run title + black-diamond / ski-chevron badge.
    ctx.fillStyle = '#182d4c';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff5dc';
    ctx.fillRect(10, 100, W - 20, 90);
    const isBlackDiamond = /BLACK|AVALANCHE|DEAD|HYPOTHERMIA|FROZEN/i.test(text);
    ctx.fillStyle = isBlackDiamond ? '#121826' : '#dc3746';
    ctx.fillRect(10, 10, 86, 86);
    if (isBlackDiamond) {
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath();
      ctx.moveTo(53, 24);
      ctx.lineTo(76, 53);
      ctx.lineTo(53, 82);
      ctx.lineTo(30, 53);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#fff5dc';
      ctx.font = '900 60px Nunito, Arial, sans-serif';
      ctx.fillText('»', 53, 52);
    }
    ctx.fillStyle = '#fff5dc';
    const size1 = Math.min(60, Math.floor(490 / Math.max(4, text.length * 0.56)));
    ctx.font = `italic 900 ${size1}px Nunito, Arial, sans-serif`;
    ctx.fillText(text, 360, 55, 505);
    ctx.fillStyle = '#162843';
    const size2 = Math.min(48, Math.floor(560 / Math.max(4, (sub || 'SKI WITH CARE').length * 0.54)));
    ctx.font = `900 ${size2}px Nunito, Arial, sans-serif`;
    ctx.fillText(sub, W * 0.5, 146, W - 44);
  } else if (style === 'ranger') {
    // Condemned Timber Reserve Stencil: dark scorched cedar, hazard-ochre rules, condensed industrial display type.
    ctx.fillStyle = '#33251d';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(20, 12, 8, 0.28)';
    for (const [gy, gh] of [[28, 7], [68, 5], [122, 6], [164, 7]]) {
      ctx.fillRect(14, gy, W - 28, gh);
    }
    // Top & bottom forestry hazard ochre bars + riveted border
    ctx.fillStyle = '#e5a928';
    ctx.fillRect(10, 10, W - 20, 12);
    ctx.fillRect(10, H - 22, W - 20, 12);
    ctx.strokeStyle = '#6b482c';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.fillStyle = '#8b99ab';
    for (const [rx, ry] of [[26, 36], [W - 26, 36], [26, H - 36], [W - 26, H - 36]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const titleSize = sub
      ? Math.min(68, Math.floor(520 / Math.max(4, text.length * 0.5)))
      : Math.min(82, Math.floor(540 / Math.max(4, text.length * 0.5)));
    ctx.font = `900 ${titleSize}px Impact, "Arial Black", Lilita, sans-serif`;
    const titleY = sub ? 78 : H * 0.52;
    ctx.fillStyle = '#140c08';
    ctx.fillText(text, W * 0.5 + 3, titleY + 4, W - 76);
    ctx.fillStyle = '#ffd25a';
    ctx.fillText(text, W * 0.5, titleY, W - 76);
    if (sub) {
      const subSize = Math.min(40, Math.floor(530 / Math.max(5, sub.length * 0.52)));
      ctx.font = `900 ${subSize}px Nunito, "Trebuchet MS", sans-serif`;
      ctx.fillStyle = '#f6ecd6';
      ctx.fillText(sub, W * 0.5, 140, W - 72);
    }
  } else if (style === 'oasis') {
    // Carved Sandstone & Lapis Temple Cartouche: monumental chiseled Georgia serif + gold diamond inlays.
    ctx.fillStyle = '#d8b272';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(130, 88, 38, 0.14)';
    ctx.fillRect(0, H * 0.52, W, H * 0.48);
    ctx.strokeStyle = '#1f4478';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
    ctx.strokeStyle = '#f4c852';
    ctx.lineWidth = 4;
    ctx.strokeRect(19, 19, W - 38, H - 38);
    // Corner gold temple diamonds
    ctx.fillStyle = '#1f4478';
    for (const [dx, dy] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - 8);
      ctx.lineTo(dx + 8, dy);
      ctx.lineTo(dx, dy + 8);
      ctx.lineTo(dx - 8, dy);
      ctx.closePath();
      ctx.fill();
    }
    const titleSize = sub
      ? Math.min(58, Math.floor(500 / Math.max(4, text.length * 0.58)))
      : Math.min(72, Math.floor(520 / Math.max(4, text.length * 0.58)));
    ctx.font = `900 ${titleSize}px Georgia, "Times New Roman", serif`;
    const titleY = sub ? 76 : H * 0.52;
    ctx.fillStyle = '#fff2cc';
    ctx.fillText(text, W * 0.5 - 1, titleY - 2, W - 92);
    ctx.fillStyle = '#24180c';
    ctx.fillText(text, W * 0.5, titleY + 1, W - 92);
    if (sub) {
      ctx.fillStyle = '#1f4478';
      ctx.fillRect(92, 114, W - 184, 3);
      const subSize = Math.min(36, Math.floor(500 / Math.max(5, sub.length * 0.54)));
      ctx.font = `900 ${subSize}px Nunito, Georgia, sans-serif`;
      ctx.fillStyle = '#1d3b68';
      ctx.fillText(sub, W * 0.5, 146, W - 96);
    }
  } else if (style === 'celestial') {
    // Heaven HR Official Bureaucratic Plaque: brushed navy & gold enamel, monospace header band, crisp serif/sans title.
    ctx.fillStyle = '#1b2b52';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f4cb58';
    ctx.fillRect(10, 10, W - 20, 34);
    ctx.strokeStyle = '#f4cb58';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.strokeStyle = 'rgba(255, 245, 210, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 48, W - 28, H - 62);
    ctx.fillStyle = '#1b2b52';
    ctx.font = '900 22px ui-monospace, "Courier New", monospace';
    ctx.fillText('HEAVEN HR · OFFICIAL NOTICE', W * 0.5, 28, W - 40);
    const titleSize = sub
      ? Math.min(54, Math.floor(520 / Math.max(4, text.length * 0.56)))
      : Math.min(68, Math.floor(540 / Math.max(4, text.length * 0.56)));
    ctx.font = `900 ${titleSize}px Georgia, Nunito, serif`;
    ctx.fillStyle = '#fff8e2';
    ctx.fillText(text, W * 0.5, sub ? 96 : 120, W - 60);
    if (sub) {
      const subSize = Math.min(34, Math.floor(530 / Math.max(5, sub.length * 0.52)));
      ctx.font = `900 ${subSize}px Nunito, system-ui, sans-serif`;
      ctx.fillStyle = '#ffd978';
      ctx.fillText(sub, W * 0.5, 152, W - 64);
    }
  } else {
    // Sunny Foothills National Park Routed Cedar: chunky rounded Lilita display title + crisp Nunito subtitle.
    const isWarning = /NO |BEARS|FALLING|DANGER/i.test(text);
    ctx.fillStyle = '#9b6a3b';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(72, 42, 18, 0.16)';
    for (const [gy, gh] of [[26, 7], [66, 5], [122, 6], [162, 7]]) {
      ctx.fillRect(14, gy, W - 28, gh);
    }
    ctx.strokeStyle = isWarning ? '#7c2b1e' : '#58371c';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
    ctx.strokeStyle = 'rgba(255, 243, 214, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    // Warm wooden peg corners
    ctx.fillStyle = '#58371c';
    for (const [px, py] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]) {
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sub) {
      const size1 = Math.min(68, Math.floor(520 / Math.max(4, text.length * 0.55)));
      const size2 = Math.min(48, Math.floor(530 / Math.max(4, sub.length * 0.54)));
      ctx.font = `${size1}px Lilita, "Trebuchet MS", Arial, sans-serif`;
      ctx.fillStyle = '#3b2110';
      ctx.fillText(text, W * 0.5 + 3, 72 + 4, W - 76);
      ctx.fillStyle = isWarning ? '#ffe694' : '#fff6de';
      ctx.fillText(text, W * 0.5, 72, W - 76);
      ctx.font = `900 ${size2}px Nunito, "Trebuchet MS", Arial, sans-serif`;
      ctx.fillStyle = '#3b2110';
      ctx.fillText(sub, W * 0.5 + 2, 138 + 3, W - 76);
      ctx.fillStyle = '#fff3d6';
      ctx.fillText(sub, W * 0.5, 138, W - 76);
    } else {
      const size = Math.min(82, Math.floor(540 / Math.max(4, text.length * 0.56)));
      ctx.font = `${size}px Lilita, "Trebuchet MS", Arial, sans-serif`;
      ctx.fillStyle = '#3b2110';
      ctx.fillText(text, W * 0.5 + 3, H * 0.52 + 4, W - 76);
      ctx.fillStyle = isWarning ? '#ffe694' : '#fff6de';
      ctx.fillText(text, W * 0.5, H * 0.52, W - 76);
    }
  }

  if (opts.clawed) {
    // Three diagonal bear claw gouges across the corner of the sign.
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const ox = 456 + i * 34;
      ctx.beginPath();
      ctx.moveTo(ox - 22, 14);
      ctx.lineTo(ox + 32, 168);
      ctx.strokeStyle = '#3b2112';
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = '#d4a36e';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
}

/** Rustic trail signpost anchored in river stones with biome-matched board typography and framing. */
export function makeSign(text: string, opts: SignOpts = {}) {
  const g = new THREE.Group();
  const style = resolveSignStyle(opts);
  const frame = SIGN_FRAME_COLORS[style];
  const stoneToneA = opts.snowy ? 0x9aa4b4 : style === 'oasis' ? 0xc29e68 : 0x7d7a72;
  const stoneToneB = opts.snowy ? 0xb4bfd0 : style === 'oasis' ? 0xa37f4e : 0x67655e;
  for (const [sx, sy, sz, rx, ry, rz, col] of [
    [-0.18, 0.09, 0.05, 1.15, 0.62, 0.95, stoneToneA],
    [0.2, 0.08, 0.02, 1.05, 0.56, 0.9, stoneToneB],
    [0.01, 0.1, -0.12, 1.25, 0.68, 0.85, stoneToneA],
  ] as const) {
    const stone = part(SIGN_STONE_GEO, col, { outline: 0.015, castShadow: false });
    stone.scale.set(rx, ry, rz);
    stone.position.set(sx, sy, sz);
    g.add(stone);
  }
  if (opts.snowy) {
    const baseSnow = snowPart(SNOW_LUMP, 0.012);
    baseSnow.scale.set(0.36, 0.1, 0.28);
    baseSnow.position.set(-0.04, 0.16, 0.06);
    g.add(baseSnow);
  }
  const post = part(SIGN_POST_GEO, frame.post, { outline: 0.02 });
  post.position.y = 0.92;
  const postCap = part(SIGN_CAP_GEO, frame.cap, { outline: 0.014, castShadow: false });
  postCap.position.y = 1.88;
  const brace = part(SIGN_BRACE_GEO, frame.cap, { outline: 0.012, castShadow: false });
  brace.position.set(0.16, 1.06, 0.02);
  brace.rotation.z = -0.68;
  g.add(post, postCap, brace);
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (ctx) paintSignFace(ctx, text, opts, style);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  let disposed = false;
  // Refresh canvas lettering once bundled Lilita/Nunito webfonts finish loading so signs never stay stuck in fallback fonts.
  if (ctx && typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (disposed) return;
      paintSignFace(ctx, text, opts, style);
      tex.needsUpdate = true;
    });
  }
  const enamel =
    opts.piste ||
    opts.resort !== undefined ||
    style === 'lodge' ||
    style === 'cabana' ||
    style === 'celestial';
  const boardW = opts.width ?? 2.2;
  const boardH = enamel ? 1 : style === 'oasis' ? 0.84 : 0.78;
  const boardGeo = new THREE.BoxGeometry(boardW, boardH, 0.1);
  const faceMat = enamel
    ? new THREE.MeshBasicMaterial({ map: tex })
    : new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp });
  const edgeMat = toon(frame.edge);
  const board = new THREE.Mesh(boardGeo, [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, edgeMat]);
  board.position.set(0, 1.55, 0.085);
  board.castShadow = true;
  outline(board, 0.03);
  g.add(board);

  if (opts.snowy) {
    const cap = snowPart(SNOW_LUMP, 0.018);
    cap.scale.set(boardW * 0.48, 0.11, 0.16);
    cap.position.set(0.06, 1.55 + boardH * 0.5 + 0.04, 0.095);
    g.add(cap);
  }
  const boardOutline = board.getObjectByName('outline') as THREE.Mesh | undefined;
  g.userData.dispose = () => {
    disposed = true;
    boardOutline?.geometry.dispose();
    boardGeo.dispose();
    faceMat.dispose();
    tex.dispose();
  };
  return g;
}

// Module-shared summit flag geometries so restarts reuse GPU buffers with zero leaks.
const SUMMIT_FLAG_GEO = (() => {
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.quadraticCurveTo(0.45, 0.09, 0.92, -0.17);
  flagShape.quadraticCurveTo(1.24, -0.33, 1.52, -0.38);
  flagShape.quadraticCurveTo(1.06, -0.52, 0.66, -0.68);
  flagShape.quadraticCurveTo(0.32, -0.84, 0, -0.88);
  flagShape.closePath();
  const cloth = new THREE.ExtrudeGeometry(flagShape, { depth: 0.045, bevelEnabled: false });
  cloth.translate(0, 0, -0.0225);
  return {
    plinth: facet(new THREE.CylinderGeometry(0.24, 0.34, 0.24, 8)),
    collar: facet(new THREE.CylinderGeometry(0.14, 0.2, 0.12, 8)),
    pole: new THREE.CylinderGeometry(0.052, 0.072, 3.12, 8),
    finial: new THREE.SphereGeometry(0.12, 9, 7),
    sleeve: new THREE.BoxGeometry(0.11, 0.9, 0.09),
    cloth,
    stripe: new THREE.BoxGeometry(0.88, 0.095, 0.06),
  };
})();

/** Sculpted summit victory flag on a carved stone plinth; returns the whole group plus the waving flag pivot. */
export function makeSummitFlag(): { group: THREE.Group; flag: THREE.Object3D } {
  const group = new THREE.Group();
  const plinth = part(SUMMIT_FLAG_GEO.plinth, 0x626874, { outline: 0.018 });
  plinth.position.y = 0.1;
  const collar = part(SUMMIT_FLAG_GEO.collar, 0x7b818f, { outline: 0.014, castShadow: false });
  collar.position.y = 0.26;
  const pole = part(SUMMIT_FLAG_GEO.pole, 0x7c5333, { outline: 0.018 });
  pole.position.y = 1.62;
  const finial = part(SUMMIT_FLAG_GEO.finial, 0xf6c543, { outline: 0.015, emissive: 0x4b3204 });
  finial.position.y = 3.22;
  group.add(plinth, collar, pole, finial);
  // Sculpted flowing pennant with gold hoist trim so it reads crisp and draped against the summit sun glow.
  const flag = new THREE.Group();
  flag.name = 'summitFlagPivot';
  flag.position.set(0.05, 3.08, 0);
  const sleeve = part(SUMMIT_FLAG_GEO.sleeve, 0xa81f2c, { outline: 0.012, castShadow: false });
  sleeve.position.set(0, -0.45, 0);
  const cloth = part(SUMMIT_FLAG_GEO.cloth, 0xd93240, { outline: 0.016, castShadow: false });
  const stripe = part(SUMMIT_FLAG_GEO.stripe, 0xffd166, { outline: 0.008, castShadow: false });
  stripe.position.set(0.46, -0.44, 0);
  stripe.rotation.z = -0.12;
  flag.add(sleeve, cloth, stripe);
  group.add(flag);
  return { group, flag };
}

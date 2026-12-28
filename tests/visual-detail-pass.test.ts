// Visual & Detail Pass: theme identities, painted panoramas, cliff strata, volcanic/jungle flora,
// local glow pools, sunbeams, ice sparkles, fumaroles, FX micro-details, scars, gust-reactive props,
// and Halo Tether tactile beam/ripple polish.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { LEVELS, buildLevel, type LevelVisualTheme } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';
import { ChomperPlant, LavaPit } from '../src/sim/hazards';
import type { Ragdoll } from '../src/sim/ragdoll';
import { AmbientLife } from '../src/render/ambient';
import { Atmosphere } from '../src/render/atmosphere';
import { BiomeMap } from '../src/render/biomes';
import { cliffPrint } from '../src/render/cliff';
import { toX, toY } from '../src/render/coords';
import { GaryAnimation } from '../src/render/gary-animation';
import { Fx, setReducedMotion } from '../src/render/fx';
import { CHOMPER_VIEW } from '../src/render/hazards/chomper-view';
import { LAVA_PIT_VIEW, applyLavaPitGust } from '../src/render/hazards/lava-pit-view';
import { setGlowQuality } from '../src/render/materials';
import { MidgroundView } from '../src/render/midground';
import { makeBasaltColumn, makeCharredStump, makeJungleFern, makePalmTree } from '../src/render/models';
import { Panorama } from '../src/render/panorama';
import { seededRng } from '../src/render/rng';
import { RunScars } from '../src/render/scars';
import { SunView } from '../src/render/sun-view';
import { TetherView } from '../src/render/tether-view';
import { THEMES, getTheme, type ThemeProfile } from '../src/render/themes';
import { WorldView } from '../src/render/world';
import { withFakeDom } from './fake-dom';
import { SEED, makeTestLevel } from './helpers';

function runTicks(sim: Sim, n: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    sim.tick();
    events.push(...sim.drainEvents());
  }
  return events;
}

function modelOutlineCount(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((o) => {
    if (o.name === 'outline') count++;
  });
  return count;
}

function activeParticleCount(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (m.isInstancedMesh) total += m.count;
  });
  return total;
}

function hasMaterialColor(root: THREE.Object3D, colors: readonly number[]): boolean {
  let found = false;
  const tmp = new THREE.Color();
  root.traverse((o) => {
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh && inst.instanceColor && inst.count > 0) {
      for (let i = 0; i < inst.count; i++) {
        inst.getColorAt(i, tmp);
        if (colors.includes(tmp.getHex())) {
          found = true;
          return;
        }
      }
      return;
    }
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      const col = (mat as THREE.MeshBasicMaterial).color;
      if (col && colors.includes(col.getHex())) found = true;
    }
  });
  return found;
}

test('every theme declares visual identity traits, and volcanic/jungle props respect DecorStyle', () => {
  const expected: Record<LevelVisualTheme, {
    panorama: ThemeProfile['panorama']['style'];
    cliff: ThemeProfile['terrain']['cliffStyle'];
    backdrop: ThemeProfile['scenery']['exclusiveBackdrop'];
    waterfall: ThemeProfile['midground']['waterfallKind'];
    tree: ThemeProfile['midground']['treeStyle'];
    wildlife: ThemeProfile['ambient']['wildlifeKind'];
  }> = {
    sunny: { panorama: 'sunny', cliff: 'alpine', backdrop: 'none', waterfall: 'water', tree: 'pine', wildlife: 'butterflies' },
    'autumn-storm': {
      panorama: 'autumn',
      cliff: 'alpine',
      backdrop: 'autumn',
      waterfall: 'water',
      tree: 'pine',
      wildlife: 'butterflies',
    },
    'glacier-aurora': {
      panorama: 'glacier',
      cliff: 'glacier',
      backdrop: 'glacier',
      waterfall: 'water',
      tree: 'pine',
      wildlife: 'none',
    },
    'volcanic-jungle': {
      panorama: 'volcanic',
      cliff: 'volcanic',
      backdrop: 'volcanic',
      waterfall: 'lava',
      tree: 'palm',
      wildlife: 'fireflies',
    },
    'desert-mirage': {
      panorama: 'desert',
      cliff: 'desert',
      backdrop: 'desert',
      waterfall: 'water',
      tree: 'butte',
      wildlife: 'none',
    },
    celestial: {
      panorama: 'celestial',
      cliff: 'celestial',
      backdrop: 'celestial',
      waterfall: 'water',
      tree: 'none',
      wildlife: 'none',
    },
  };
  for (const id of Object.keys(expected) as LevelVisualTheme[]) {
    const p = THEMES[id];
    assert.ok(p, `missing theme ${id}`);
    assert.equal(p.panorama.style, expected[id].panorama, `${id} panorama.style`);
    assert.equal(p.terrain.cliffStyle, expected[id].cliff, `${id} terrain.cliffStyle`);
    assert.equal(p.scenery.exclusiveBackdrop, expected[id].backdrop, `${id} exclusiveBackdrop`);
    assert.equal(p.midground.waterfallKind, expected[id].waterfall, `${id} waterfallKind`);
    assert.equal(p.midground.treeStyle, expected[id].tree, `${id} treeStyle`);
    assert.equal(p.ambient.wildlifeKind, expected[id].wildlife, `${id} wildlifeKind`);
    assert.equal(typeof p.panorama.starBoost(0.85), 'number');
  }
  assert.equal(getTheme('volcanic-jungle').midground.waterfallKind, 'lava');

  const solidStyle = { outline: 0.015, ink: 0x1b1d2b, castShadow: true };
  const flatStyle = { outline: false as const, castShadow: false };
  for (const [builder, make] of [
    ['palm', (style: typeof solidStyle | typeof flatStyle) => makePalmTree(1, 1, style)],
    ['fern', (style: typeof solidStyle | typeof flatStyle) => makeJungleFern(1, 0, style)],
    ['basalt', (style: typeof solidStyle | typeof flatStyle) => makeBasaltColumn(1, 1, style)],
  ] as const) {
    const solid = make(solidStyle);
    const flat = make(flatStyle);
    assert.ok(solid.children.length > 0, `${builder} should build meshes`);
    assert.ok(modelOutlineCount(solid) > 0, `${builder} should add ink outlines when requested`);
    assert.equal(modelOutlineCount(flat), 0, `${builder} should omit outlines when outline: false`);
  }
  // Ember-accented basalt columns (odd variants) include the extra crevice accent vs even variants.
  const oddBasalt = makeBasaltColumn(1, 1, solidStyle);
  const evenBasalt = makeBasaltColumn(1, 1 + 1, solidStyle);
  assert.ok(oddBasalt.children.length > evenBasalt.children.length, 'ridge basalt variants should carry an ember accent');

  const stump = makeCharredStump(0.9, solidStyle);
  const flatStump = makeCharredStump(0.9, flatStyle);
  assert.ok(stump.children.length >= 3);
  assert.equal(modelOutlineCount(stump) > 0, true);
  assert.equal(modelOutlineCount(flatStump), 0);
});

test('Panorama paints cached per-theme layers lazily, swaps maps cleanly, and gates twinkling starfield', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
    camera.position.set(0, 2, 25);
    camera.lookAt(0, 2, 0);
    camera.updateMatrixWorld();
    const pano = new Panorama(scene);
    // 3 ridge planes + aurora ribbon (scene child index 3) + starfield + volcanic caldera glow + autumn storm front.
    assert.equal(scene.children.length, 7);
    assert.equal(scene.children[3].type, 'Mesh');
    const planes = scene.children.slice(0, 3) as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
    const stars = scene.children[4] as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const volcanoGlow = scene.children[5] as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    const stormFront = scene.children[6] as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    assert.equal(stars.isPoints, true);
    assert.equal(stars.name, 'panoramaStarfield');
    assert.equal(volcanoGlow.name, 'volcanoCalderaGlow');
    assert.equal(stormFront.name, 'autumnStormFront');

    const sunnyAtmo = new Atmosphere(4750, 0, 'sunny');
    const sunny = sunnyAtmo.sample(0);
    const autumnAtmo = new Atmosphere(11000, 0, 'autumn-storm');
    const autumn = autumnAtmo.sample(5000);
    pano.setQuality('high');
    pano.update(camera, sunny, 0.5, 'sunny');
    const sunnyMap0 = planes[0].material.map;
    assert.ok(sunnyMap0);
    assert.equal(stars.visible, false, 'daytime sunny climb should hide stars');

    pano.update(camera, autumn, 0.5, 'autumn-storm');
    const autumnMap0 = planes[0].material.map;
    assert.ok(autumnMap0 && autumnMap0 !== sunnyMap0, 'autumn theme should swap in autumn-painted panorama');

    pano.update(camera, sunny, 0.5, 'sunny');
    assert.equal(planes[0].material.map, sunnyMap0, 'revisiting a theme should reuse the cached texture, not repaint');

    const glacierAtmo = new Atmosphere(12600, 0, 'glacier-aurora');
    const glacier = glacierAtmo.sample(9600);
    pano.update(camera, glacier, 3.5, 'glacier-aurora');
    assert.equal(stars.visible, true, 'high glacier climb should reveal dusk/aurora starfield');
    assert.equal(stars.material.uniforms.uTime.value, 3.5);

    pano.setReducedMotion(true);
    pano.update(camera, glacier, 8.0, 'glacier-aurora');
    assert.equal(stars.material.uniforms.uTime.value, 0, 'reducedMotion should freeze twinkle time');
    pano.setReducedMotion(false);
    pano.update(camera, glacier, 8.0, 'glacier-aurora');
    assert.equal(stars.material.uniforms.uTime.value, 8.0);

    pano.setQuality('low');
    pano.update(camera, glacier, 8.0, 'glacier-aurora');
    assert.equal(stars.visible, false, 'low quality must hide starfield');

    // Volcanic twilight also reveals stars at high caldera climb.
    pano.setQuality('high');
    const volcanicAtmo = new Atmosphere(13000, 0, 'volcanic-jungle');
    const volcanic = volcanicAtmo.sample(12900);
    pano.update(camera, volcanic, 1.0, 'volcanic-jungle');
    assert.equal(stars.visible, true);

    pano.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('cliffPrint caches texture triplets per cliffStyle and drives the volcanic magma pulse uniform', () => {
  withFakeDom(() => {
    const surface = [
      { x: 0, y: 100 },
      { x: 600, y: 50 },
      { x: 1200, y: 0 },
    ];
    const biomes = new BiomeMap(makeTestLevel().biomes);
    const seenMeadowMaps = new Set<THREE.Texture>();
    for (const style of ['alpine', 'glacier', 'volcanic'] as const) {
      const a = cliffPrint(surface, [], seededRng(1), biomes, style);
      const b = cliffPrint(surface, [], seededRng(2), biomes, style);
      const ma = a.mesh.material as THREE.ShaderMaterial;
      const mb = b.mesh.material as THREE.ShaderMaterial;
      assert.equal(ma.uniforms.uMeadow.value, mb.uniforms.uMeadow.value, `cliffStyle ${style} should reuse cached textures`);
      assert.equal(ma.uniforms.uVolcanicPulse.value, style === 'volcanic' ? 1 : 0);
      assert.equal(ma.uniforms.uTime.value, 0);
      a.updateTime(2.75);
      assert.equal(ma.uniforms.uTime.value, 2.75);
      seenMeadowMaps.add(ma.uniforms.uMeadow.value as THREE.Texture);
      a.dispose();
      b.dispose();
    }
    assert.equal(seenMeadowMaps.size, 3, 'each cliff style should have distinct strata textures');
  });
});

test('SunView diagonal god-ray sunbeams are one merged mesh gated by quality and reducedMotion', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
    camera.position.set(0, 2, 25);
    camera.lookAt(0, 2, 0);
    camera.updateMatrixWorld();
    const sun = new SunView(scene);
    const atmo = new Atmosphere(6550, 0, 'sunny');
    const goldenHour = atmo.sample(6420);
    const beams = sun.group.getObjectByName('sunbeams') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    assert.ok(beams, 'SunView should expose one merged sunbeams mesh');
    assert.ok(beams.geometry.attributes.position.count >= 18, '3 tapered quads in a single BufferGeometry');

    sun.setQuality('high');
    sun.update(camera, goldenHour, 1.0);
    assert.equal(beams.visible, true);
    assert.ok(beams.material.opacity > 0.02 && beams.material.opacity <= 0.24);
    const rotA = beams.rotation.z;
    sun.update(camera, goldenHour, 3.0);
    assert.notEqual(beams.rotation.z, rotA, 'sunbeams should gently sway over time');

    sun.setReducedMotion(true);
    sun.update(camera, goldenHour, 6.0);
    sun.update(camera, goldenHour, 12.0);
    assert.equal(beams.rotation.z, 0, 'reducedMotion should hold sunbeams steady');
    sun.setReducedMotion(false);

    sun.setQuality('low');
    sun.update(camera, goldenHour, 3.0);
    assert.equal(beams.visible, false, 'low quality should hide sunbeams');

    sun.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('AmbientLife swaps wildlife by theme, adds ice sparkles & volcanic fumaroles, and spreads drift particles in depth', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const centerFor = (sim: Sim, sx: number) => new THREE.Vector3(toX(sx), toY(sim.terrain.heightAt(sx)) + 2, 0);

    // Volcanic jungle: fireflies in Act 1 meadow, fumarole steam wisps across Acts 2–3.
    const mtSim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
    const ambient = new AmbientLife(scene, mtSim);
    const ambientGroup = scene.getObjectByName('ambientLife')!;
    assert.ok(ambientGroup);
    const fireflies = scene.getObjectByName('ambientFireflies') as THREE.InstancedMesh;
    const fumaroles = scene.getObjectByName('volcanicFumaroles') as THREE.InstancedMesh;
    assert.ok(fireflies && fumaroles);

    const meadowCenter = centerFor(mtSim, mtSim.level.start.x + 420);
    ambient.setQuality('high');
    ambient.setReducedMotion(false);
    ambient.update(meadowCenter, 1 / 60, 1.0, mtSim.wind);
    assert.equal(fireflies.visible, true);
    assert.ok(fireflies.count > 0, 'volcanic jungle Act 1 should animate fireflies instead of butterflies');
    const flyMatA = new THREE.Matrix4();
    fireflies.getMatrixAt(0, flyMatA);
    const flyScaleA = new THREE.Vector3().setFromMatrixScale(flyMatA).x;
    ambient.update(meadowCenter, 1 / 60, 1.6, mtSim.wind);
    fireflies.getMatrixAt(0, flyMatA);
    assert.ok(flyScaleA > 0, 'fireflies should have visible pulsing scale');

    // Fumaroles sit in Acts 2–3; sweep centers along the alpine/ridge range until at least one is in view.
    let sawFumaroles = false;
    const alpineX = mtSim.level.biomes.alpineX;
    const span = mtSim.level.summitX - alpineX;
    for (let i = 1; i <= 6 && !sawFumaroles; i++) {
      const sx = alpineX + (span * i) / 7;
      ambient.update(centerFor(mtSim, sx), 1 / 60, 2.0, mtSim.wind);
      if (fumaroles.visible && fumaroles.count > 0) sawFumaroles = true;
    }
    assert.equal(sawFumaroles, true, 'fumarole steam wisps should appear in Acts 2–3');

    ambient.setQuality('low');
    assert.equal(ambientGroup.visible, false, 'low quality hides ambient life');
    ambient.setQuality('high');
    ambient.setSim(new Sim({ levelId: 'tutorial', seed: SEED }), new BiomeMap(buildLevel('tutorial').biomes, 'sunny'));
    ambient.update(centerFor(mtSim, mtSim.level.start.x + 400), 1 / 60, 2.0, mtSim.wind);
    assert.equal(fireflies.visible, false, 'switching to Sunny Foothills should clear fireflies');

    // Foreground parallax plane: ~20% of drift particles in z ∈ [1.6, 3.2], rest behind/around lane.
    const points = ambientGroup.children.find((c) => (c as THREE.Points).isPoints) as THREE.Points;
    assert.ok(points, 'drift particles should exist');
    const posAttr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    let foreground = 0;
    let behind = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const z = posAttr.getZ(i);
      if (z >= 1.6 && z <= 3.2) foreground++;
      else if (z <= 1.2 && z >= -10) behind++;
    }
    assert.ok(foreground >= 16 && foreground <= 26, `expected ~20% foreground drift motes, got ${foreground}`);
    assert.ok(behind >= posAttr.count - 26, 'remaining drift motes should stay behind/around the lane');

    // Mt. Wipeout: ice-zone sparkles sparkle along ice strips (hidden on low quality).
    const iceScene = new THREE.Scene();
    const iceSim = new Sim({ levelId: 'mt-wipeout', seed: SEED });
    const iceAmbient = new AmbientLife(iceScene, iceSim);
    const sparkles = iceScene.getObjectByName('iceSparkles') as THREE.InstancedMesh;
    assert.ok(sparkles);
    const zone = iceSim.level.iceZones?.[0];
    assert.ok(zone, 'Mt. Wipeout should have ice zones');
    const iceCenter = centerFor(iceSim, (zone.x1 + zone.x2) * 0.5);
    iceAmbient.setQuality('high');
    let sawSparkles = false;
    for (let i = 0; i < 12 && !sawSparkles; i++) {
      iceAmbient.update(iceCenter, 1 / 60, 0.35 + i * 0.21, iceSim.wind);
      if (sparkles.visible && sparkles.count > 0) sawSparkles = true;
    }
    assert.equal(sawSparkles, true, 'ice-zone sparkles should appear on glacier ice strips');
    iceAmbient.setQuality('low');
    assert.equal(iceScene.getObjectByName('ambientLife')?.visible, false);
    iceAmbient.dispose();
    ambient.dispose();
    assert.equal(scene.children.length, 0);
    assert.equal(iceScene.children.length, 0);
  });
});

test('MidgroundView renders a volcanic lava-fall, palm spurs, and a quality-gated distant volcano puff', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const sim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
    const mid = new MidgroundView(scene, sim);
    const midGroup = scene.getObjectByName('midgroundView')!;
    assert.ok(midGroup);
    const puff = midGroup.getObjectByName('volcanoPuff') as THREE.InstancedMesh;
    assert.ok(puff, 'volcanic midground should include a distant caldera puff emitter');

    mid.setQuality('high');
    mid.setReducedMotion(false);
    mid.update(0.016, 1.0);
    assert.equal(puff.visible, true);
    assert.equal(puff.count, 8);
    mid.update(0.016, 8.5);
    assert.equal(puff.visible, false, 'puff should fade out between ~13 s eruptive cycles');
    mid.update(0.016, 13.2);
    assert.equal(puff.visible, true, 'puff should launch again next cycle');

    mid.setReducedMotion(true);
    mid.update(0.016, 13.4);
    assert.equal(puff.visible, false, 'reducedMotion should suppress periodic volcano puffs');
    mid.setReducedMotion(false);
    mid.setQuality('low');
    mid.update(0.016, 13.4);
    assert.equal(puff.visible, false, 'low quality should suppress volcano puffs');

    // Lava-fall ribbon uses the volcanic lava tint.
    let lavaRibbon: THREE.ShaderMaterial | null = null;
    midGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.ShaderMaterial;
      if (mat.isShaderMaterial && mat.uniforms?.uBase) lavaRibbon = mat;
    });
    assert.ok(lavaRibbon, 'volcanic midground should build a lava-fall ribbon');
    assert.equal(
      (lavaRibbon as THREE.ShaderMaterial).uniforms.uBase.value.getHex(),
      getTheme('volcanic-jungle').midground.waterfallTint,
    );

    // Switching to Sunny Foothills removes the volcanic puff emitter cleanly.
    mid.setSim(new Sim({ levelId: 'tutorial', seed: SEED }), new BiomeMap(buildLevel('tutorial').biomes, 'sunny'));
    assert.equal(midGroup.getObjectByName('volcanoPuff'), undefined);
    mid.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('RunScars stamps cooling magma craters on grounded lavaSplash and ignores mid-air splashes', () => {
  withFakeDom(() => {
    const sim = new Sim({ level: makeTestLevel(), seed: SEED });
    const scars = new RunScars();
    scars.setQuality('high');
    const groundY = sim.terrain.heightAt(300);

    scars.onEvents([{ type: 'lavaSplash', x: 300, y: groundY }], sim);
    assert.deepEqual(scars.counts(), { scorch: 1, ember: 1, scuff: 0, frost: 0 });
    const emberMesh = scars.group.children[1] as THREE.InstancedMesh;
    assert.equal(emberMesh.count, 1);

    // A mid-air magma catch far above the terrain should not leave a floating crater.
    scars.onEvents([{ type: 'lavaSplash', x: 300, y: groundY - 320 }], sim);
    assert.deepEqual(scars.counts(), { scorch: 1, ember: 1, scuff: 0, frost: 0 });

    // Tether cast within 90 px of ground stamps a subtle golden halo scuff; far above ground is ignored.
    scars.onEvents([{ type: 'tetherSpawn', x: 600, y: sim.terrain.heightAt(600) - 40 }], sim);
    assert.equal(scars.counts().ember, 2);
    scars.onEvents([{ type: 'tetherSpawn', x: 600, y: sim.terrain.heightAt(600) - 200 }], sim);
    assert.equal(scars.counts().ember, 2);

    // Cooling magma crater ember fades out (~3.2 s life) while the dark soot ring remains.
    for (let i = 0; i < 34; i++) scars.update(0.1, sim);
    assert.equal(emberMesh.count, 0, 'magma/tether embers should cool off after their life');
    const sootMesh = scars.group.children[0] as THREE.InstancedMesh;
    assert.equal(sootMesh.count, 1, 'cooled magma crater charred ring should remain');

    scars.setQuality('low');
    assert.equal(scars.group.visible, false);
    scars.onEvents([{ type: 'lavaSplash', x: 700, y: sim.terrain.heightAt(700) }], sim);
    assert.equal(scars.counts().scorch, 1, 'low quality should skip new scars');
    scars.dispose();
  });
});

test('TetherView fires expanding latch ripples, brightens/vibrates at high tension, and disposes all materials', () => {
  const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: 4004, startX: 200 });
  runTicks(sim, 75);
  const parent = new THREE.Group();
  const view = new TetherView(parent);
  view.setQuality('high');
  view.setReducedMotion(false);
  const anchor = sim.powers.summonTether(sim.gary.x + 110, sim.gary.y - 140);
  assert.ok(anchor);

  let t = 0;
  let sawRipples = false;
  let checkedHiddenAfter = false;
  for (let i = 0; i < 80; i++) {
    sim.tick();
    t += 1 / 60;
    view.update(sim.powers.tethers, sim, t, 1, 1 / 60);
    if (anchor.phase !== 'latched') continue;
    const root = parent.children[0] as THREE.Group;
    const haloRipple = root.getObjectByName('tetherHaloRipple') as THREE.Mesh;
    const targetRipple = root.getObjectByName('tetherTargetRipple') as THREE.Mesh;
    assert.ok(haloRipple && targetRipple);
    if (haloRipple.visible && targetRipple.visible) sawRipples = true;
    // Advance view clock past the 0.28 s ripple duration without ticking the sim further.
    view.update(sim.powers.tethers, sim, t, 1, 0.35);
    view.update(sim.powers.tethers, sim, t, 1, 0.01);
    assert.equal(haloRipple.visible, false, 'halo ripple should finish within 0.28 s');
    assert.equal(targetRipple.visible, false, 'target ripple should finish within 0.28 s');
    checkedHiddenAfter = true;
    break;
  }
  assert.equal(sawRipples, true, 'latch ripple rings should appear on the windup/armed → latched transition');
  assert.equal(checkedHiddenAfter, true);

  // Force high tension (short rest length) to verify beam color shift + vibration gating.
  anchor.restLen = 22;
  const root = parent.children[0] as THREE.Group;
  const beamOuter = root.getObjectByName('tetherBeamOuter') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  const beamCore = root.getObjectByName('tetherBeamCore') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  assert.ok(beamOuter && beamCore);
  view.update(sim.powers.tethers, sim, t + 0.01, 1, 1 / 60);
  const hotColor = beamOuter.material.color.getHex();
  assert.notEqual(hotColor, 0xffe066, 'high tension should lerp the beam toward incandescent gold-white');
  // Vibration active when reducedMotion is false at peak tension.
  const posA = beamOuter.position.clone();
  view.update(sim.powers.tethers, sim, t + 0.03, 1, 1 / 60);
  const posB = beamOuter.position.clone();
  assert.notEqual(posA.x + posA.y, posB.x + posB.y, 'peak tension should subtly vibrate the outer beam');

  view.setReducedMotion(true);
  view.update(sim.powers.tethers, sim, t + 0.05, 1, 1 / 60);
  const stillA = beamOuter.position.clone();
  view.update(sim.powers.tethers, sim, t + 0.25, 1, 1 / 60);
  const stillB = beamOuter.position.clone();
  assert.equal(stillA.x, stillB.x);
  assert.equal(stillA.y, stillB.y);
  view.setReducedMotion(false);

  // Cleanup: every created material is disposed and root is removed from parent.
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const list = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of list) mats.add(mat);
  });
  let disposed = 0;
  for (const mat of mats) {
    const orig = mat.dispose.bind(mat);
    mat.dispose = () => {
      disposed++;
      orig();
    };
  }
  view.clear();
  assert.equal(parent.children.length, 0);
  assert.equal(disposed, mats.size, 'TetherView should dispose every per-anchor material on clear');
});

test('Fx spawns biome footstep puffs, panic sweat, Zeal speed streaks, toasted smoke, and chomped confetti', () => {
  withFakeDom(() => {
    setReducedMotion(false);
    setGlowQuality('high');

    const settle = (sim: Sim, fx: Fx) => {
      const animation = new GaryAnimation();
      for (let i = 0; i < 80; i++) {
        sim.tick();
        sim.drainEvents();
        animation.sample(sim);
        fx.update(1 / 60, sim, animation.locomotion.contact);
      }
    };

    // Footstep puffs on high quality, none on low quality.
    const scene = new THREE.Scene();
    const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    const fx = new Fx(scene);
    settle(sim, fx);
    const fxGroup = scene.getObjectByName('fx')!;
    assert.equal(hasMaterialColor(fxGroup, [0xd8ccb4, 0xd1a266, 0xedf7ff, 0x6b5c58]), true, 'walking should leave soft footstep dust');

    const lowScene = new THREE.Scene();
    const lowSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    const lowFx = new Fx(lowScene);
    lowFx.setQuality('low');
    settle(lowSim, lowFx);
    // On low, all instanced particle pools stay empty (no decorative micro-FX spawned).
    const lowGroup = lowScene.getObjectByName('fx')!;
    assert.equal(activeParticleCount(lowGroup), 0, 'low quality should stay free of decorative micro-FX');

    // Panic sweat drops while noticing an obsession.
    const sweatScene = new THREE.Scene();
    const sweatSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    const sweatFx = new Fx(sweatScene);
    settle(sweatSim, sweatFx);
    sweatSim.gary.state = 'notice';
    for (let i = 0; i < 25; i++) sweatFx.update(0.02, sweatSim);
    assert.equal(hasMaterialColor(sweatScene.getObjectByName('fx')!, [0xa8ecff]), true, 'panic should fling cyan sweat drops');

    // Golden Zeal speed streaks.
    const zealScene = new THREE.Scene();
    const zealSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    const zealFx = new Fx(zealScene);
    settle(zealSim, zealFx);
    zealSim.gary.zeal = 0.92;
    for (let i = 0; i < 10; i++) zealFx.update(0.02, zealSim);
    assert.equal(
      hasMaterialColor(zealScene.getObjectByName('fx')!, [0xffe47a, 0xfff6c2]),
      true,
      'high Zeal should trail golden speed-streak aura',
    );

    // Toasted ragdoll sizzling smoke.
    const toastScene = new THREE.Scene();
    const toastSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    const toastFx = new Fx(toastScene);
    settle(toastSim, toastFx);
    toastSim.ragdoll = {
      kind: 'toasted',
      bornAt: toastSim.now,
      pelvis: { x: toastSim.gary.x, y: toastSim.gary.y },
    } as unknown as Ragdoll;
    for (let i = 0; i < 12; i++) toastFx.update(0.02, toastSim);
    assert.equal(hasMaterialColor(toastScene.getObjectByName('fx')!, [0x3d363b]), true, 'toasted ragdoll should sizzle dark smoke');
    toastSim.ragdoll = null;

    // Chomped death bursts leaf chips and crimson berry puffs, and recycles after expiry.
    const chompScene = new THREE.Scene();
    const chompFx = new Fx(chompScene);
    const chompSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    const beforeChildren = chompScene.getObjectByName('fx')!.children.length;
    const beforeCount = activeParticleCount(chompScene.getObjectByName('fx')!);
    chompFx.onEvents([{ type: 'death', cause: 'test', kind: 'chomped', x: 320, y: 1780 }], chompSim);
    const chompGroup = chompScene.getObjectByName('fx')!;
    assert.ok(activeParticleCount(chompGroup) > beforeCount + 8, 'chomped death should burst leaf + berry confetti');
    assert.equal(hasMaterialColor(chompGroup, [0x2fa85a, 0x1e8048]), true, 'chomped burst should include jungle leaf chips');
    assert.equal(hasMaterialColor(chompGroup, [0xff5a7a]), true, 'chomped burst should include crimson berry puffs');
    for (let i = 0; i < 80; i++) chompFx.update(0.05, chompSim);
    assert.equal(
      hasMaterialColor(chompGroup, [0x2fa85a, 0x1e8048, 0xff5a7a]),
      false,
      'chomped confetti should recycle cleanly after expiring',
    );
    assert.equal(activeParticleCount(chompGroup), 0, 'all expired particles should recycle to count 0');
    assert.ok(chompGroup.children.length <= beforeChildren + 1, 'only the single merged cartoon splat decal should remain');
  });
});

test('WorldView wires gust-reactive flag/tent/ribbons, glow pools, and lava churn across quality & reducedMotion', () => {
  withFakeDom(() => {
    setReducedMotion(false);
    const scene = new THREE.Scene();
    const sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const world = new WorldView(scene, sim);
    world.setQuality('high');
    world.setReducedMotion(false);

    const campGlow = scene.getObjectByName('campGlow') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    const tent = scene.getObjectByName('campTent') as THREE.Object3D;
    const summitFlag = scene.getObjectByName('summitFlag') as THREE.Object3D;
    const flagPivot = scene.getObjectByName('summitFlagPivot') as THREE.Object3D;
    const glowPool = scene.getObjectByName('shrineGroundGlows') as THREE.InstancedMesh;
    assert.ok(campGlow && tent && summitFlag && flagPivot && glowPool);
    assert.equal(campGlow.visible, true, 'campfire glow pool visible on high quality');
    assert.equal(glowPool.visible, true);

    const gustNearCamp: SimEvent = { type: 'gust', x: sim.level.start.x - 235 + 40, y: 1700, dx: 1, dy: 0, strength: 4.5 };
    world.onEvents([gustNearCamp]);
    world.update(1 / 60, 0.1, 1);
    assert.ok(Math.abs(tent.rotation.z) > 0.005, 'gust near base camp should ripple tent canvas');
    assert.ok(campGlow.material.opacity > 0.1);

    // Gust near summit whips the flag pivot.
    const gustNearSummit: SimEvent = { type: 'gust', x: sim.level.summitX - 120, y: 1700, dx: -1, dy: 0, strength: 4.5 };
    world.onEvents([gustNearSummit]);
    world.update(1 / 60, 0.2, 1);
    assert.notEqual(flagPivot.rotation.z, 0, 'gust near summit should whip the summit flag');
    assert.notEqual(flagPivot.rotation.y, 0);

    // Reduced motion freezes both prop animations.
    world.setReducedMotion(true);
    world.onEvents([gustNearCamp, gustNearSummit]);
    world.update(1 / 60, 0.3, 1);
    assert.equal(tent.rotation.z, 0);
    assert.equal(flagPivot.rotation.z, 0);
    world.setReducedMotion(false);

    // Plant a shrine -> pooled ground glow count increments.
    sim.teleportGary(200);
    sim.debugTriggerMiracle('gust');
    world.update(1 / 60, 0.4, 1);
    assert.equal(glowPool.count, 1, 'planting a shrine should populate the pooled ground glow');

    // Low quality hides campfire glow, shrine ground glow, and runs cleanly.
    world.setQuality('low');
    world.update(1 / 60, 0.5, 1);
    assert.equal(campGlow.visible, false);
    assert.equal(glowPool.visible, false);
    world.setQuality('high');

    // Volcanic lava pit glow band is a single mesh gated by glow quality, and gust churn lifts bubbles.
    const mtSim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
    const pit = mtSim.hazardsOf(LavaPit)[0];
    assert.ok(pit, 'Mt. Sizzle should contain a lava pit');
    const follower = LAVA_PIT_VIEW.follow!(pit);
    const glowBand = follower.object.getObjectByName('lavaGlowBand') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    assert.ok(glowBand);
    follower.update(mtSim, 0, 0, 1);
    assert.equal(glowBand.visible, true);
    const bubbles = follower.object.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    const matBefore = new THREE.Matrix4();
    bubbles.getMatrixAt(0, matBefore);
    const yBefore = new THREE.Vector3().setFromMatrixPosition(matBefore).y;
    const scaleBefore = new THREE.Vector3().setFromMatrixScale(matBefore).x;
    applyLavaPitGust(toX(pit.midX), 5);
    follower.update(mtSim, 0, 0, 1);
    bubbles.getMatrixAt(0, matBefore);
    const yAfter = new THREE.Vector3().setFromMatrixPosition(matBefore).y;
    const scaleAfter = new THREE.Vector3().setFromMatrixScale(matBefore).x;
    assert.ok(yAfter > yBefore || scaleAfter > scaleBefore, 'gust churn should lift/enlarge lava bubbles');

    world.setQuality('low');
    follower.update(mtSim, 0, 0.1, 1);
    assert.equal(glowBand.visible, false, 'lava pit glow band hides on low quality');
    follower.dispose?.();
    world.setQuality('high');

    // Chomper berry lure glow respects quality and hides when not visible.
    const chomper = mtSim.hazardsOf(ChomperPlant)[0];
    assert.ok(chomper, 'Mt. Sizzle should contain a Chomper Plant');
    const chomperFollower = CHOMPER_VIEW.follow!(chomper);
    const berryGlow = chomperFollower.object.getObjectByName('chomperBerryGlow') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    assert.ok(berryGlow);
    chomperFollower.update(mtSim, 0, 0, 1);
    assert.equal(berryGlow.visible, true);
    world.setQuality('low');
    chomperFollower.update(mtSim, 0, 0.1, 1);
    assert.equal(berryGlow.visible, false);
    chomperFollower.dispose?.();
    world.setQuality('high');

    world.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('visual stack updates cleanly across all 4 mountains, quality presets, reducedMotion, and keeps added passes <= 10', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
    camera.position.set(0, 2, 25);
    camera.lookAt(0, 2, 0);
    camera.updateMatrixWorld();
    const pano = new Panorama(scene);
    const sunView = new SunView(scene);
    let sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const world = new WorldView(scene, sim);
    const mid = new MidgroundView(scene, sim);
    const ambient = new AmbientLife(scene, sim);

    for (const entry of LEVELS) {
      sim = new Sim({ levelId: entry.id, seed: SEED });
      const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme);
      world.setSim(sim);
      mid.setSim(sim, biomes);
      ambient.setSim(sim, biomes);
      const atmo = new Atmosphere(sim.level.summitX, sim.level.start.x, sim.level.visualTheme);
      const sample = atmo.sample(sim.level.start.x + 300);
      const center = new THREE.Vector3(toX(sim.level.start.x + 300), toY(sim.terrain.heightAt(sim.level.start.x + 300)) + 2, 0);

      for (const q of ['high', 'medium', 'low'] as const) {
        world.setQuality(q);
        mid.setQuality(q);
        ambient.setQuality(q);
        pano.setQuality(q);
        sunView.setQuality(q);
        for (const rm of [false, true]) {
          world.setReducedMotion(rm);
          ambient.setReducedMotion(rm);
          pano.setReducedMotion(rm);
          sunView.setReducedMotion(rm);
          world.update(1 / 60, 1.0, 1);
          mid.update(1 / 60, 1.0);
          ambient.update(center, 1 / 60, 1.0, sim.wind);
          pano.update(camera, sample, 1.0, sim.level.visualTheme);
          sunView.update(camera, sample, 1.0);
        }
      }

      // Count unique new decorative passes present for this theme at high quality.
      if (entry.id === 'mt-sizzle') {
        world.setQuality('high');
        mid.setQuality('high');
        ambient.setQuality('high');
        pano.setQuality('high');
        sunView.setQuality('high');
        const passNames = [
          'panoramaStarfield',
          'sunbeams',
          'ambientFireflies',
          'iceSparkles',
          'volcanicFumaroles',
          'volcanoPuff',
          'campGlow',
          'shrineGroundGlows',
          'campTent',
        ];
        let present = 0;
        for (const name of passNames) {
          let count = 0;
          scene.traverse((o) => {
            if (o.name === name) count++;
          });
          if (count > 0) present++;
        }
        assert.ok(present <= 10, `added decorative passes should stay <= 10, found ${present}`);
      }
    }

    world.dispose();
    mid.dispose();
    ambient.dispose();
    pano.dispose();
    sunView.dispose();
    assert.equal(scene.children.length, 0, 'all render stacks should dispose cleanly from the scene');
  });
});

test('review-diff regressions: panorama translucency/ordering, footstep puff baseScale, low->high tether ripple, slope-aligned shrine glows, and side-facing lava halo', () => {
  withFakeDom(() => {
    // 1) Panorama layers stay transparent with deterministic renderOrder behind SunView sunbeams.
    const panoScene = new THREE.Scene();
    const pano = new Panorama(panoScene);
    const sun = new SunView(panoScene);
    const planes = panoScene.children.slice(0, 3) as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
    const aurora = panoScene.children[3] as THREE.Mesh;
    const stars = panoScene.children[4] as THREE.Points;
    const beams = sun.group.getObjectByName('sunbeams') as THREE.Mesh;
    for (const p of planes) {
      assert.equal(p.material.transparent, true, 'panorama cutouts must be transparent so soft ash plumes blend');
      assert.equal(p.material.depthWrite, false);
      assert.ok(p.material.alphaTest <= 0.05);
    }
    assert.ok(stars.renderOrder < aurora.renderOrder);
    assert.ok(aurora.renderOrder < planes[0].renderOrder);
    assert.ok(planes[0].renderOrder < planes[1].renderOrder);
    assert.ok(planes[1].renderOrder < planes[2].renderOrder);
    assert.ok(planes[2].renderOrder < beams.renderOrder);
    pano.dispose();
    sun.dispose();

    // 2) Footstep puffs keep their scaled-down baseScale on update instead of snapping to >= 1.0.
    const fxScene = new THREE.Scene();
    const sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const fx = new Fx(fxScene);
    fx.setQuality('high');
    setReducedMotion(false);
    const fxGroup = fxScene.getObjectByName('fx')!;
    const animation = new GaryAnimation();
    runTicks(sim, 35);
    fx.update(0.05, sim);
    const puffMesh = fxGroup.getObjectByName('puffParticles') as THREE.InstancedMesh;
    const before = puffMesh.count;
    for (let i = 0; i < 60 && puffMesh.count === before; i++) {
      sim.tick();
      animation.sample(sim);
      fx.update(0.05, sim, animation.locomotion.contact);
    }
    assert.ok(puffMesh.count > before, 'expected a footstep puff while walking');
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    puffMesh.getMatrixAt(puffMesh.count - 1, mat);
    mat.decompose(pos, quat, scl);
    assert.ok(scl.x < 0.75, `footstep puff should stay compact (< 0.75), got ${scl.x}`);

    // 3) TetherView advances rippleAge even on low quality so switching low -> high mid-latch does not fire a stale ripple.
    const tParent = new THREE.Group();
    const tView = new TetherView(tParent);
    const tSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: 4005, startX: 200 });
    runTicks(tSim, 75);
    const anchor = tSim.powers.summonTether(tSim.gary.x + 110, tSim.gary.y - 140);
    assert.ok(anchor);
    tView.setQuality('low');
    let tt = 0;
    for (let i = 0; i < 80 && anchor.phase !== 'latched'; i++) {
      tSim.tick();
      tt += 1 / 60;
      tView.update(tSim.powers.tethers, tSim, tt, 1, 1 / 60);
    }
    assert.equal(anchor.phase, 'latched');
    // Let the 0.28 s ripple window expire while still on low quality.
    tView.update(tSim.powers.tethers, tSim, tt + 0.16, 1, 0.16);
    tView.update(tSim.powers.tethers, tSim, tt + 0.34, 1, 0.18);
    tView.setQuality('high');
    tView.update(tSim.powers.tethers, tSim, tt + 0.38, 1, 0.04);
    const ripple = tParent.getObjectByName('tetherHaloRipple') as THREE.Mesh;
    assert.equal(ripple.visible, false, 'expired ripple from low-quality frames must not fire late on high');
    tView.clear();

    // 4) Lava glow band faces the side-on camera and honors glowsEnabled() on initial construction.
    setGlowQuality('low');
    const pitSim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
    const pit = pitSim.hazards.find((h): h is LavaPit => h instanceof LavaPit)!;
    const pitFollower = LAVA_PIT_VIEW.follow!(pit, new BiomeMap(pitSim.level.biomes, 'volcanic-jungle'), 'classic', 'classic');
    const glowBand = pitFollower.object.getObjectByName('lavaGlowBand') as THREE.Mesh;
    assert.equal(glowBand.rotation.x, 0, 'lava glow band should face the 2.5D side camera');
    assert.equal(glowBand.visible, false, 'lava glow band should start hidden when glowsEnabled() is false');
    pitFollower.dispose?.();
    setGlowQuality('high');

    // 5) Shrine ground glow pool stays hidden when empty and tilts to match sloped terrain once a shrine exists.
    const wScene = new THREE.Scene();
    const wSim = new Sim({ levelId: 'tutorial', seed: SEED });
    const world = new WorldView(wScene, wSim);
    world.setQuality('high');
    world.update(1 / 60, 0.5, 1);
    const glowPool = wScene.getObjectByName('shrineGroundGlows') as THREE.InstancedMesh;
    assert.equal(glowPool.visible, false, 'shrine ground glow pool should hide when no shrines are planted');
    wSim.shrines.push({ x: 900, y: wSim.terrain.heightAt(900), power: 'gust', to: 'Test Gust', tier: 2 });
    world.update(1 / 60, 0.6, 1);
    assert.equal(glowPool.visible, true);
    const m = new THREE.Matrix4();
    glowPool.getMatrixAt(0, m);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    const expected = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-Math.PI / 2, 0, -wSim.slopeAt(900), 'ZYX'),
    );
    assert.ok(Math.abs(q.dot(expected)) > 0.999, 'shrine ground glow should align with terrain slope');
    world.dispose();
  });
});

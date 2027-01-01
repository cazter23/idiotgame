import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Matter from 'matter-js';
import * as THREE from 'three';
import { Atmosphere } from '../src/render/atmosphere';
import { Fx } from '../src/render/fx';
import { AVALANCHE_VIEW } from '../src/render/hazards/avalanche-view';
import { QUICKSAND_VIEW } from '../src/render/hazards/quicksand-view';
import { STORM_VIEW } from '../src/render/hazards/storm-view';
import { toonRamp } from '../src/render/materials';
import { activeGarys, basicMat, celMat, createBasicMat, createCelMat } from '../src/render/mountain-kit';
import { MOUNTAIN_VIEW_KEYS, MOUNTAIN_VIEW_SPECS } from '../src/render/mountain-views';
import { Panorama } from '../src/render/panorama';
import { stepFollowCamera } from '../src/render/renderer/camera-rig';
import { toX } from '../src/render/coords';
import { RunScars } from '../src/render/scars';
import { WorldView } from '../src/render/world';
import { MidgroundView } from '../src/render/midground';
import { Avalanche, QuicksandPit, StormCloud } from '../src/sim/hazards';
import { Sim } from '../src/sim/sim';
import { makeTestLevel } from './helpers';
import { installFakeDom, withFakeDom } from './fake-dom';

async function flushMicrotasks(turns = 6) {
  for (let i = 0; i < turns; i++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

test('mountain-kit creates cel materials with gradientMap: toonRamp and separates cached vs owned materials', () => {
  const cachedA = celMat(0x336699, { emissive: 0x112233, emissiveIntensity: 0.4 });
  const cachedB = celMat(0x336699, { emissive: 0x112233, emissiveIntensity: 0.4 });
  assert.equal(cachedA, cachedB, 'celMat should return cached instance for identical options');
  assert.equal(cachedA.gradientMap, toonRamp, 'celMat must wire shared toonRamp');

  const owned = createCelMat(0x336699, { emissive: 0x112233, emissiveIntensity: 0.4 });
  assert.notEqual(owned, cachedA, 'createCelMat must return an uncached material');
  assert.equal(owned.gradientMap, toonRamp, 'createCelMat must wire shared toonRamp');
  owned.dispose();

  const bCachedA = basicMat(0xffaa00, 0.5);
  const bCachedB = basicMat(0xffaa00, 0.5);
  assert.equal(bCachedA, bCachedB, 'basicMat should cache matching options');

  const bOwned = createBasicMat(0xffaa00, 0.5);
  assert.notEqual(bOwned, bCachedA, 'createBasicMat must return an uncached material');
  bOwned.dispose();
});

test('all 6 mountain views wire gradientMap: toonRamp with zero raw un-ramped MeshToonMaterials', async () => {
  await withFakeDom(async () => {
    const viewFiles = [
      'src/render/sunny-view.ts',
      'src/render/blunder-view.ts',
      'src/render/winter-view.ts',
      'src/render/sizzle-view.ts',
      'src/render/mirage-view.ts',
      'src/render/audacity-view.ts',
      ...fs.readdirSync(path.resolve('src/render/blunder')).filter((f) => f.endsWith('.ts')).map((f) => `src/render/blunder/${f}`),
      ...fs.readdirSync(path.resolve('src/render/winter')).filter((f) => f.endsWith('.ts')).map((f) => `src/render/winter/${f}`),
      ...fs.readdirSync(path.resolve('src/render/audacity')).filter((f) => f.endsWith('-view.ts') || f === 'view-kit.ts').map((f) => `src/render/audacity/${f}`),
    ];
    for (const rel of viewFiles) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.ok(
        !src.includes('new THREE.MeshToonMaterial('),
        `${rel} should use mountain-kit celMat/createCelMat instead of raw MeshToonMaterial`,
      );
    }

    const scene = new THREE.Scene();
    for (const key of MOUNTAIN_VIEW_KEYS) {
      const view = await MOUNTAIN_VIEW_SPECS[key].load(scene);
      scene.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const mat of mats) {
          if ((mat as THREE.MeshToonMaterial).isMeshToonMaterial) {
            assert.equal(
              (mat as THREE.MeshToonMaterial).gradientMap,
              toonRamp,
              `${key} view MeshToonMaterial must use shared toonRamp`,
            );
          }
        }
      });
      view.dispose?.();
    }
  });
});

test('Panorama async painter loading attaches placeholders immediately and guards rapid switches + dispose()', async () => {
  const dom = installFakeDom();
  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
    const atmo = new Atmosphere(5000, 100, 'sunny');
    const pano = new Panorama(scene);

    // Rapid switch across async styles: placeholder textures are attached synchronously.
    pano.update(camera, atmo, 0, 'autumn-storm');
    const layer0 = scene.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    const autumnTex = layer0.material.map as THREE.CanvasTexture;
    assert.ok(autumnTex?.isCanvasTexture, 'autumn should attach placeholder CanvasTexture synchronously');

    pano.update(camera, atmo, 0.1, 'glacier-aurora');
    const glacierTex = layer0.material.map as THREE.CanvasTexture;
    assert.ok(glacierTex?.isCanvasTexture, 'glacier should attach placeholder CanvasTexture synchronously');
    assert.notEqual(glacierTex, autumnTex);

    // Dispose before async painter resolves; also explicitly dispose the texture and track updates.
    let updatedAfterDispose = 0;
    const origVersionDesc = Object.getOwnPropertyDescriptor(THREE.Texture.prototype, 'needsUpdate');
    let desertTex: THREE.CanvasTexture | null = null;
    const scene2 = new THREE.Scene();
    const pano2 = new Panorama(scene2);
    pano2.update(camera, atmo, 0.2, 'desert-mirage');
    desertTex = (scene2.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material
      .map as THREE.CanvasTexture;
    Object.defineProperty(desertTex, 'needsUpdate', {
      configurable: true,
      get() {
        return false;
      },
      set(v: boolean) {
        if (v) updatedAfterDispose++;
        origVersionDesc?.set?.call(this, v);
      },
    });
    desertTex.dispose();
    pano.dispose();
    pano2.dispose();

    await flushMicrotasks();
    assert.equal(updatedAfterDispose, 0, 'disposed panorama texture must not be marked needsUpdate after dispose()');

    // A fresh Panorama loading an async style after disposal paints cleanly without throwing.
    const scene3 = new THREE.Scene();
    const pano3 = new Panorama(scene3);
    pano3.update(camera, atmo, 0.3, 'volcanic-jungle');
    const volcTex = (scene3.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material
      .map as THREE.CanvasTexture;
    let volcPainted = 0;
    Object.defineProperty(volcTex, 'needsUpdate', {
      configurable: true,
      get() {
        return false;
      },
      set(v: boolean) {
        if (v) volcPainted++;
        origVersionDesc?.set?.call(this, v);
      },
    });
    await flushMicrotasks();
    assert.ok(volcPainted >= 1, 'live volcanic panorama should paint and bump needsUpdate once async chunk loads');
    pano3.dispose();
  } finally {
    dom.restore();
  }
});

test('MidgroundView removes hardcoded Mt. Sizzle lavafall coordinates and builds custom volcanic courses', () => {
  const mgFiles = [
    'src/render/midground.ts',
    ...fs.readdirSync(path.resolve('src/render/midground')).filter((f) => f.endsWith('.ts')).map((f) => `src/render/midground/${f}`),
  ];
  for (const rel of mgFiles) {
    const mgSrc = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.ok(!mgSrc.includes('[5520, 8360, 10220]'), `${rel} must not hardcode Mt. Sizzle lavafall coordinates`);
  }

  withFakeDom(() => {
    const level = makeTestLevel({
      id: 'custom-volcanic-midground',
      visualTheme: 'volcanic-jungle',
      surface: [
        { x: 0, y: 1200 },
        { x: 0, y: 1800 },
        { x: 9000, y: 1800 },
        { x: 9000, y: 1200 },
      ],
      start: { x: 200, y: 1770 },
      summitX: 8600,
      biomes: { alpineX: 2400, ridgeX: 5400, blend: 200 },
      midground: { waterfallX: 1600, towerX: 5200 },
    });
    const sim = new Sim(level, { seed: 42 });
    const scene = new THREE.Scene();
    const mg = new MidgroundView(scene, sim);
    assert.ok(scene.getObjectByName('midgroundView')!.children.length > 0, 'expected custom volcanic midground geometry');
    mg.dispose?.();
  });
});

test('Double Booking gary2 proximity triggers work in WorldView, Scars, Fx, and hazard views', () => {
  withFakeDom(() => {
    const level = makeTestLevel({
      id: 'double-booking-parity',
      surface: [
        { x: 0, y: 1200 },
        { x: 0, y: 1800 },
        { x: 3000, y: 1800 },
        { x: 3000, y: 1200 },
      ],
      start: { x: 200, y: 1770 },
      summitX: 2800,
      biomes: { alpineX: 1600, ridgeX: 2200, blend: 100 },
      triggerPads: [{ id: 'pad1', x: 1800, y: 1800, width: 120, targetIds: [] }],
      storms: [{ x: 1800 }],
      quicksands: [{ x1: 2100, x2: 2300, surfaceY: 1800, bottomY: 1920 }],
    });
    const sim = new Sim(level, { seed: 7, doubleBooking: { shiftLength: 'quick' } });
    assert.ok(sim.gary2, 'expected double-booking sim to spawn gary2');
    assert.equal(activeGarys(sim).length, 2);

    // Park gary1 far away from the pad/storm/pit; place gary2 right on them.
    Matter.Body.setPosition(sim.gary.body, { x: 200, y: 1770 });
    Matter.Body.setPosition(sim.gary2.body, { x: 1800, y: 1770 });
    sim.gary2.lastGroundAt = sim.now;
    sim.gary2.act = 'tugTreasure';
    sim.gary2.surfingUntil = sim.now + 1000;
    sim.gary2.onIce = true;
    Matter.Body.setVelocity(sim.gary2.body, { x: 6, y: 0 });
    assert.equal(sim.gary2.isSurfing(sim.now), true, 'expected gary2 to be surfing in test setup');

    // 1) WorldView trigger pad reacts to gary2.
    const worldScene = new THREE.Scene();
    const world = new WorldView(worldScene, sim);
    world.update(1 / 60, 0.5, 1, 1800, 1400);
    const pads = (world as unknown as { triggerPads: { pressed: boolean }[] }).triggerPads;
    assert.ok(pads.length > 0, 'expected trigger pad visual');
    assert.equal(pads[0].pressed, true, 'trigger pad must press when gary2 stands on it while gary1 is far away');
    world.dispose();

    // 2) RunScars frost trail reacts to gary2 surfing.
    const scars = new RunScars();
    scars.update(0.2, sim);
    const frostMesh = (scars as unknown as { frost: { mesh: THREE.InstancedMesh } }).frost.mesh;
    assert.ok(frostMesh.count > 0, 'RunScars must emit frost skid marks when gary2 is surfing');
    scars.dispose();

    // 3) Fx emits footstep puff for contact2 when only contact2 is provided.
    const fxScene = new THREE.Scene();
    const fx = new Fx(fxScene);
    fx.update(0.2, sim, undefined, { x: 1800, y: 1800 });
    const puffMesh = fxScene.getObjectByName('fx')!.getObjectByName('puffParticles') as THREE.InstancedMesh;
    assert.ok(puffMesh.count > 0, 'Fx must emit footstep puff for gary2 contact2');
    fx.dispose();

    // 4) Quicksand relic tugs when gary2 tugs near the relic.
    const pit = sim.hazards.find((h): h is QuicksandPit => h instanceof QuicksandPit)!;
    assert.ok(pit, 'expected QuicksandPit hazard');
    Matter.Body.setPosition(sim.gary2.body, { x: pit.relicX, y: 1770 });
    const pitFollower = QUICKSAND_VIEW.follow!(pit);
    pitFollower.update(sim, 1 / 60, 0.05, 1);
    const relicObj = pitFollower.object.children[pitFollower.object.children.length - 1];
    sim.gary2.act = 'none';
    pitFollower.update(sim, 1 / 60, 0.05, 1);
    const idleRot = relicObj.rotation.z;
    sim.gary2.act = 'tugTreasure';
    pitFollower.update(sim, 1 / 60, 0.05, 1);
    assert.notEqual(relicObj.rotation.z, idleRot, 'quicksand relic must jiggle when gary2 tugs it');
    pitFollower.dispose?.();
    Matter.Body.setPosition(sim.gary2.body, { x: 1800, y: 1770 });

    // 5) StormCloud fizz tracks gary2 when gary2 is closer than gary1.
    const storm = sim.hazards.find((h): h is StormCloud => h instanceof StormCloud)!;
    assert.ok(storm, 'expected StormCloud hazard');
    storm.charge = 0.8;
    const stormFollower = STORM_VIEW.follow!(storm);
    stormFollower.update(sim, 1 / 60, 0.5, 1);
    const g2X = toX(sim.gary2.x);
    const g1X = toX(sim.gary.x);
    const fizzNearG2 = stormFollower.object.children.filter(
      (c) => c.visible && Math.abs(c.position.z - 0.8) < 0.01 && Math.abs(c.position.x - g2X) < 0.5,
    );
    const fizzNearG1 = stormFollower.object.children.filter(
      (c) => c.visible && Math.abs(c.position.z - 0.8) < 0.01 && Math.abs(c.position.x - g1X) < 0.5,
    );
    assert.equal(fizzNearG2.length, 3, 'all 3 storm fizz sparks must orbit gary2 when gary2 is closer than gary1');
    assert.equal(fizzNearG1.length, 0, 'no storm fizz sparks should orbit distant gary1');
    stormFollower.dispose?.();

    // 6) Avalanche dormant approach pebbles react to gary2 (and hide when both Garys are far away).
    const av = new Avalanche(sim, { ridgeX: 1850, runoutX: 2200, triggerX: 1700 });
    const avFollower = AVALANCHE_VIEW.follow!(av);
    const ridgeGroup = avFollower.object.children[0];
    sim.focus.x = 1850;
    Matter.Body.setPosition(sim.gary2.body, { x: 200, y: 1770 });
    avFollower.update(sim, 1 / 60, 0.5, 1);
    const visibleWhenBothFar = ridgeGroup.children.filter((c) => c.visible).length;
    Matter.Body.setPosition(sim.gary2.body, { x: 1800, y: 1770 });
    avFollower.update(sim, 1 / 60, 0.5, 1);
    const visibleWhenG2Close = ridgeGroup.children.filter((c) => c.visible).length;
    assert.equal(
      visibleWhenG2Close,
      visibleWhenBothFar + 2,
      'avalanche ridge must show the 2 approach warning pebbles when only gary2 approaches ridgeX',
    );
    avFollower.dispose?.();
  });
});

test('Fx emits drowning bubbles and sizzling smoke for sim.ragdoll2 when sim.ragdoll is null', () => {
  withFakeDom(() => {
    const level = makeTestLevel({
      id: 'double-booking-fx-ragdoll2',
      surface: [
        { x: 0, y: 1200 },
        { x: 0, y: 1800 },
        { x: 2400, y: 1800 },
        { x: 2400, y: 1200 },
      ],
      start: { x: 200, y: 1770 },
      summitX: 2200,
      biomes: { alpineX: 1200, ridgeX: 1800, blend: 100 },
      ponds: [{ x1: 900, x2: 1200, surfaceY: 1800, bottomY: 1920 }],
    });

    // Drowning bubbles for ragdoll2.
    const drownSim = new Sim(level, { seed: 11, doubleBooking: { shiftLength: 'quick' } });
    assert.ok(drownSim.gary2);
    Matter.Body.setPosition(drownSim.gary2.body, { x: 1050, y: 1860 });
    drownSim.killGary('Test drown P2', 'drowned', drownSim.gary2);
    drownSim.tick();
    assert.equal(drownSim.ragdoll, null);
    assert.equal(drownSim.ragdoll2?.kind, 'drowned');

    const drownScene = new THREE.Scene();
    const drownFx = new Fx(drownScene);
    drownFx.update(0.35, drownSim);
    const drownPuffs = drownScene.getObjectByName('fx')!.getObjectByName('puffParticles') as THREE.InstancedMesh;
    assert.ok(drownPuffs.count > 0, 'Fx must emit drowning bubbles for sim.ragdoll2');
    drownFx.dispose();

    // Sizzling charcoal smoke for toasted ragdoll2.
    const toastSim = new Sim(level, { seed: 12, doubleBooking: { shiftLength: 'quick' } });
    assert.ok(toastSim.gary2);
    Matter.Body.setPosition(toastSim.gary2.body, { x: 600, y: 1770 });
    toastSim.killGary('Test toast P2', 'toasted', toastSim.gary2);
    toastSim.tick();
    assert.equal(toastSim.ragdoll, null);
    assert.equal(toastSim.ragdoll2?.kind, 'toasted');

    const toastScene = new THREE.Scene();
    const toastFx = new Fx(toastScene);
    toastFx.update(0.25, toastSim);
    const toastPuffs = toastScene.getObjectByName('fx')!.getObjectByName('puffParticles') as THREE.InstancedMesh;
    assert.ok(toastPuffs.count > 0, 'Fx must emit sizzling charcoal smoke for toasted sim.ragdoll2');
    toastFx.dispose();
  });
});

test('stepFollowCamera clamps Double Booking target around midpoint sim.focus.x instead of Gary 1', () => {
  const level = makeTestLevel({
    id: 'double-booking-camera-clamp',
    surface: [
      { x: 0, y: 1200 },
      { x: 0, y: 1800 },
      { x: 3000, y: 1800 },
      { x: 3000, y: 1200 },
    ],
    start: { x: 200, y: 1770 },
    summitX: 2800,
    biomes: { alpineX: 1600, ridgeX: 2200, blend: 100 },
  });
  const sim = new Sim(level, { seed: 19, doubleBooking: { shiftLength: 'quick' } });
  assert.ok(sim.gary2);
  // Separate Gary 1 and Gary 2 wide enough that midpoint and Gary 1 differ dramatically.
  Matter.Body.setPosition(sim.gary.body, { x: 400, y: 1770 });
  Matter.Body.setPosition(sim.gary2.body, { x: 1400, y: 1770 });
  const fakeGary1 = { rig: { root: { position: new THREE.Vector3(toX(400), 0, 0) } } } as unknown as Parameters<typeof stepFollowCamera>[0]['gary'];
  const fakeGary2 = { rig: { root: { position: new THREE.Vector3(toX(1400), 0, 0) } } } as unknown as Parameters<typeof stepFollowCamera>[0]['gary2'];
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 1000);
  const camTarget = new THREE.Vector3(toX(900), 0, 0);

  stepFollowCamera({
    sim,
    gary: fakeGary1,
    gary2: fakeGary2,
    camera,
    camTarget,
    wantVec: new THREE.Vector3(),
    activePresentations: [],
    frames: [],
    clampFocusRatio: { min: -0.1, max: 0.1 },
    lookAhead: 0,
    lookAheadY: 0,
    camDistOffset: 0,
    camPunch: 0,
    camYOffset: 4,
    visitedCamps: new Set(),
    reducedMotion: true,
    title: false,
    dt: 1 / 60,
    t: 1,
    shake: 0,
    hasDragStart: false,
  });

  const midpointX = toX(sim.focus.x);
  assert.ok(
    Math.abs(camTarget.x - midpointX) < 3,
    `Double Booking camera must clamp near midpoint ${midpointX.toFixed(2)}, got ${camTarget.x.toFixed(2)} (gary1 at ${toX(400).toFixed(2)})`,
  );
  assert.ok(
    camTarget.x > toX(400) + 5,
    `Double Booking camera must not lock onto Gary 1 (${toX(400).toFixed(2)}), got ${camTarget.x.toFixed(2)}`,
  );
});

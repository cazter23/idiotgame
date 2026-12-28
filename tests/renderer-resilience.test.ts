import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AmbientLife } from '../src/render/ambient';
import { Fx, isScreenShakeEnabled, setScreenShake } from '../src/render/fx';
import { MidgroundView } from '../src/render/midground';
import { MOUNTAIN_VIEW_KEYS, MOUNTAIN_VIEW_SPECS } from '../src/render/mountain-views';
import { WinterView } from '../src/render/winter-view';
import { WorldView } from '../src/render/world';
import { BiomeMap } from '../src/render/biomes';
import { Sim } from '../src/sim/sim';
import { makeTestLevel } from './helpers';
import { installFakeDom, withFakeDom } from './fake-dom';

test('isScreenShakeEnabled tracks setScreenShake and gates Fx.shake', () => {
  const scene = new THREE.Scene();
  const fx = new Fx(scene);
  const prev = isScreenShakeEnabled();
  try {
    setScreenShake(true);
    assert.equal(isScreenShakeEnabled(), true);
    const sim = new Sim(makeTestLevel(), { seed: 1 });
    fx.onEvents([{ type: 'death', x: 100, y: 200, kind: 'splat', cause: 'oops' }], sim);
    assert.ok(fx.shake > 0, 'expected non-zero shake when screen shake is enabled');

    setScreenShake(false);
    assert.equal(isScreenShakeEnabled(), false);
    assert.equal(fx.shake, 0, 'expected zero shake when screen shake is disabled');

    setScreenShake(true);
    assert.equal(isScreenShakeEnabled(), true);
  } finally {
    setScreenShake(prev);
  }
});

test('Fx instanced particle pools stay bounded, add zero child meshes, and batch splats (A1)', () => {
  const scene = new THREE.Scene();
  const fx = new Fx(scene);
  const fxGroup = scene.getObjectByName('fx')!;
  const baseChildren = fxGroup.children.length;
  const puffMesh = fxGroup.getObjectByName('puffParticles') as THREE.InstancedMesh;
  const streakMesh = fxGroup.getObjectByName('streakParticles') as THREE.InstancedMesh;
  assert.ok(puffMesh?.isInstancedMesh, 'puffParticles should be an InstancedMesh');
  assert.ok(streakMesh?.isInstancedMesh, 'streakParticles should be an InstancedMesh');

  // Puff pool: spawning past capacity must clamp count at pool capacity with zero extra meshes.
  fx.puff(0, 0, 0, 600);
  assert.equal(puffMesh.count, 512, 'puffParticles should clamp at PUFF_POOL (512)');
  assert.equal(fxGroup.children.length, baseChildren, 'puffs should not allocate scene children');

  // Streak pool: spawning past capacity must clamp count at pool capacity with zero extra meshes.
  for (let i = 0; i < 50; i++) fx.gust(0, 0, 1, 0, 1);
  assert.equal(streakMesh.count, 256, 'streakParticles should clamp at STREAK_POOL (256)');
  assert.equal(fxGroup.children.length, baseChildren, 'gusts should not allocate scene children');

  // Splat batching: each splat (blob + droplets) is merged into 1 draw call (1 mesh).
  fx.splat(0, 0, 0, 'big');
  assert.equal(fxGroup.children.length, baseChildren + 1, 'merged splat should add exactly 1 mesh');

  // clear() resets active counts and frees splat geometries while keeping persistent instanced pools.
  fx.clear();
  assert.equal(puffMesh.count, 0, 'puffParticles count should reset to 0 on clear');
  assert.equal(streakMesh.count, 0, 'streakParticles count should reset to 0 on clear');
  assert.equal(fxGroup.children.length, baseChildren, 'clear should remove splats and keep instanced pools');
});

test('WorldView.rebuildStatic and MidgroundView.rebuildStatic respect deferred build and rebuild cleanly', () => {
  withFakeDom(() => {
    const sim = new Sim(makeTestLevel(), { seed: 1 });
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    const scene = new THREE.Scene();

    const world = new WorldView(scene, sim, false);
    const midground = new MidgroundView(scene, sim, biomes, false);

    // Deferred views must stay empty if context restores before any level is built (e.g. Title screen).
    world.rebuildStatic();
    midground.rebuildStatic(sim, biomes);
    assert.equal(world.hasLevel, false);

    // Once built, rebuildStatic must cleanly dispose and repopulate static meshes.
    world.setSim(sim);
    midground.setSim(sim, biomes);
    assert.equal(world.hasLevel, true);

    world.rebuildStatic();
    midground.rebuildStatic(sim, biomes);
    assert.equal(world.hasLevel, true);
    const worldStatic = scene.getObjectByName('worldStatic');
    assert.ok(worldStatic && worldStatic.children.length > 0, 'expected rebuilt static world children');

    world.dispose();
  });
});

test('WorldView, MidgroundView, and AmbientLife rebuild distinct custom levels sharing the same id while keeping restarts flat', () => {
  withFakeDom(() => {
    const levelA = makeTestLevel({ id: 'shared-custom-id', summitX: 1600 });
    const levelB = makeTestLevel({ id: 'shared-custom-id', summitX: 2400 });
    const simA1 = new Sim({ level: levelA, seed: 1 });
    const simA2 = new Sim({ level: levelA, seed: 2 });
    const simB = new Sim({ level: levelB, seed: 1 });

    const scene = new THREE.Scene();
    const world = new WorldView(scene, simA1);
    const midground = new MidgroundView(scene, simA1);
    const ambient = new AmbientLife(scene, simA1);

    const worldGroup = scene.getObjectByName('worldStatic')!;
    const midGroup = scene.getObjectByName('midgroundView')!;
    const worldFirstA = worldGroup.children[0];
    const midFirstA = midGroup.children[0];
    assert.ok(worldFirstA && midFirstA);

    // Restarting the same custom LevelDef keeps static terrain & midground intact.
    world.setSim(simA2);
    midground.setSim(simA2);
    ambient.setSim(simA2);
    assert.equal(worldGroup.children[0], worldFirstA, 'same custom level restart should reuse static world');
    assert.equal(midGroup.children[0], midFirstA, 'same custom level restart should reuse static midground');

    // Switching to another custom LevelDef with the same id must rebuild 3D terrain & midground.
    world.setSim(simB);
    midground.setSim(simB);
    ambient.setSim(simB);
    assert.notEqual(worldGroup.children[0], worldFirstA, 'distinct custom level with same id must rebuild WorldView');
    assert.notEqual(midGroup.children[0], midFirstA, 'distinct custom level with same id must rebuild MidgroundView');

    // Campaign mountain restarts (fresh LevelDef from buildLevel) must still skip rebuilds.
    const camp1 = new Sim({ levelId: 'tutorial', seed: 1 });
    const camp2 = new Sim({ levelId: 'tutorial', seed: 2 });
    world.setSim(camp1);
    midground.setSim(camp1);
    const campWorldFirst = worldGroup.children[0];
    const campMidFirst = midGroup.children[0];
    world.setSim(camp2);
    midground.setSim(camp2);
    assert.equal(worldGroup.children[0], campWorldFirst, 'campaign restart should reuse static WorldView');
    assert.equal(midGroup.children[0], campMidFirst, 'campaign restart should reuse static MidgroundView');

    world.dispose();
  });
});

test('every MountainViewSpec loads lazily and disposes cleanly from the scene without leaking roots or lifted hats', async () => {
  await withFakeDom(async () => {
    const scene = new THREE.Scene();
    for (const key of MOUNTAIN_VIEW_KEYS) {
      const before = scene.children.length;
      const view = await MOUNTAIN_VIEW_SPECS[key].load(scene);
      assert.ok(scene.children.length > before, `expected ${key} view to mount onto scene`);
      view.dispose?.();
      assert.equal(scene.children.length, before, `expected ${key} view dispose() to detach its root from scene`);
    }

    // WinterView.dispose() must restore a lifted hat so Gary's beanie isn't stranded floating after teardown.
    const winter = new WinterView(scene);
    const hat = new THREE.Object3D();
    hat.position.y = 0.5;
    (winter as unknown as { liftedHat?: { hat: THREE.Object3D; y: number } }).liftedHat = { hat, y: 0.15 };
    winter.dispose();
    assert.equal(hat.position.y, 0.15);
    assert.equal(scene.children.length, 0);
  });
});

test('review-diff regressions: Fx.dispose isolation and Casual->Sprint story field teardown', async () => {
  const dom = installFakeDom();
  try {
    // 1) Fx.dispose() detaches cleanly and does not corrupt shared base geometries for a later Fx instance.
    const scene = new THREE.Scene();
    const fx1 = new Fx(scene);
    fx1.puff(0, 0, 0, 4);
    fx1.splat(0, 0, 0, 'small');
    fx1.dispose();
    assert.equal(scene.getObjectByName('fx'), undefined, 'Fx.dispose() should remove its group from the scene');
    const fx2 = new Fx(scene);
    fx2.puff(1, 2, 0, 3);
    const puffMesh = scene.getObjectByName('fx')!.getObjectByName('puffParticles') as THREE.InstancedMesh;
    assert.equal(puffMesh.count, 3);
    assert.ok(puffMesh.geometry.getAttribute('position'), 'subsequent Fx instance keeps valid geometry attributes');
    fx2.dispose();

    // 2) Casual -> Sprint on mt-sizzle (hasStoryCamp without hasDynamicCamp) must tear down story field & discoveries.
    const worldScene = new THREE.Scene();
    const casualSizzle = new Sim({ levelId: 'mt-sizzle', mode: 'casual', seed: 11 });
    const world = new WorldView(worldScene, casualSizzle);
    await world.ensureStoryField();
    assert.ok(world.field, 'casual mt-sizzle should mount its story field');
    assert.ok(world.discoveries.length > 0, 'casual mt-sizzle should register discoveries');
    world.setSim(new Sim({ levelId: 'mt-sizzle', mode: 'sprint', seed: 11 }));
    await world.ensureStoryField();
    assert.equal(world.field, undefined, 'switching mt-sizzle from Casual to Sprint must dispose story field');
    assert.equal(world.discoveries.length, 0, 'switching mt-sizzle from Casual to Sprint must clear discoveries');
    world.dispose();
  } finally {
    dom.restore();
  }
});

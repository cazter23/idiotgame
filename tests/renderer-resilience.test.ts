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
import { withFakeDom } from './fake-dom';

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

test('Fx material pools are capped at 128 and overflow materials are disposed on clear (audit 4.7)', () => {
  const scene = new THREE.Scene();
  const fx = new Fx(scene);
  const pools = fx as unknown as {
    puffMatPool: THREE.Material[];
    basicMatPool: THREE.Material[];
    puffs: { mesh: THREE.Mesh }[];
    streaks: { mesh: THREE.Mesh }[];
  };

  // Puff pool: 200 live puffs released by clear() must retain at most 128 materials.
  fx.puff(0, 0, 0, 200);
  assert.equal(pools.puffs.length, 200);
  let puffDisposed = 0;
  for (const p of pools.puffs) {
    const mat = p.mesh.material as THREE.Material;
    const originalDispose = mat.dispose.bind(mat);
    mat.dispose = () => {
      puffDisposed++;
      originalDispose();
    };
  }
  fx.clear();
  assert.equal(pools.puffMatPool.length, 128, 'puffMatPool should be capped at 128 after clear');
  assert.equal(puffDisposed, 72, 'overflow puff materials should be disposed, not pooled');

  // Basic pool: gust streaks released by clear() must follow the same cap.
  for (let i = 0; i < 40; i++) fx.gust(0, 0, 1, 0, 1);
  const streakCount = pools.streaks.length;
  assert.ok(streakCount > 128, `expected >128 live streaks, got ${streakCount}`);
  let basicDisposed = 0;
  for (const s of pools.streaks) {
    const mat = s.mesh.material as THREE.Material;
    const originalDispose = mat.dispose.bind(mat);
    mat.dispose = () => {
      basicDisposed++;
      originalDispose();
    };
  }
  fx.clear();
  assert.equal(pools.basicMatPool.length, 128, 'basicMatPool should be capped at 128 after clear');
  assert.equal(basicDisposed, streakCount - 128, 'overflow basic materials should be disposed, not pooled');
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

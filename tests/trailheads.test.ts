import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { LEVELS } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { buildTrailhead } from '../src/render/trailheads';
import { getTheme } from '../src/render/themes';
import { WorldView } from '../src/render/world';
import { withFakeDom } from './fake-dom';
import { makeTestLevel, SEED } from './helpers';

test('Campaign entrances animate from absolute time and release all owned GPU resources', () => {
  withFakeDom(() => {
    for (const level of LEVELS) {
      const cleanup: (() => void)[] = [];
      const style = getTheme(level.build().visualTheme).baseCamp.style;
      const camp = buildTrailhead(style, (dispose) => cleanup.push(dispose));
      const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
      camp.root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        resources.add(obj.geometry);
        resources.add(obj.material);
        if (obj.material.map) resources.add(obj.material.map);
      });
      assert.ok(resources.size, level.id);
      for (const resource of resources) resource.addEventListener('dispose', () => resources.delete(resource));
      const pose = (time: number) => {
        camp.update(time);
        camp.root.updateMatrixWorld(true);
        const matrices: number[] = [];
        camp.root.traverse((obj) => matrices.push(...obj.matrixWorld.elements));
        return matrices;
      };
      const still = pose(0);
      assert.notDeepEqual(pose(1.1), still, level.id);
      assert.deepEqual(pose(0), still, 'reduced motion returns to the resting pose');
      cleanup.forEach((dispose) => dispose());
      assert.equal(resources.size, 0, level.id);
    }
  });
});

test('An authored course can opt out of shelters and hearths without inheriting a campaign gate', () => {
  withFakeDom(() => {
    const level = makeTestLevel({ baseCampSign: { title: 'Visitor centre' }, themeOverrides: { camp: 'none' } });
    const sim = new Sim({ level, seed: SEED });
    const scene = new THREE.Scene();
    const world = new WorldView(scene, sim);
    world.setQuality('high');
    world.update(1 / 60, 1);
    const tent = scene.getObjectByName('campTent');
    assert.ok(!tent || new THREE.Box3().setFromObject(tent).isEmpty());
    assert.ok(!scene.getObjectByName('campGlow')?.visible);
    world.dispose();
  });
});

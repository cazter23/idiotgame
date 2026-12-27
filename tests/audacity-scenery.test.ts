import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildDecks } from '../src/render/audacity/campus';
import { Studio } from '../src/render/audacity/studio';
import { toX, toY, fromY } from '../src/render/coords';
import { Sim } from '../src/sim/sim';
import { audacity } from '../src/sim/levels/mt-audacity';
import { withFakeDom } from './fake-dom';

test('celestial deck tops follow the walkable surface and leave every return void open', () => {
  withFakeDom(() => {
    const sim = new Sim({ levelId: 'mt-audacity', seed: 42 });
    const group = new THREE.Group();
    const cleanups: (() => void)[] = [];
    const studio = new Studio(group, (...fns) => cleanups.push(...fns));
    const path = sim.level.surface.slice(1, -1);
    buildDecks(studio, path);
    group.updateMatrixWorld(true);
    function deckAt(x: number, y: number) {
      const ray = new THREE.Raycaster(new THREE.Vector3(toX(x), toY(y - 10), 0), new THREE.Vector3(0, -1, 0), 0, 1);
      return ray.intersectObject(group)[0]?.point;
    }
    for (const v of audacity.voids) {
      for (const u of [0.15, 0.5, 0.85]) {
        assert.equal(deckAt(v.x1 + (v.x2 - v.x1) * u, v.deckY), undefined, 'a void must not look walkable');
      }
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const x = (a.x + b.x) / 2;
      if (Math.abs(b.y - a.y) > b.x - a.x || audacity.voids.some((v) => x > v.x1 && x < v.x2)) continue;
      const y = sim.terrain.heightAt(x);
      const hit = deckAt(x, y);
      assert.ok(hit && Math.abs(fromY(hit.y) - y) < 1, 'floor must match collision at ' + x);
    }
    const pending = new Set<THREE.EventDispatcher<{ dispose: object }>>();
    group.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) pending.add(child);
      if (child instanceof THREE.Mesh && child.material.map) pending.add(child.material.map);
    });
    for (const resource of pending) resource.addEventListener('dispose', () => pending.delete(resource));
    for (const release of cleanups) release();
    assert.equal(pending.size, 0, 'level swaps must release every deck instance buffer and texture');
  });
});

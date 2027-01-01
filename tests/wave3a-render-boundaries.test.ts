import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { AudacityView } from '../src/render/audacity-view';
import { BiomeMap } from '../src/render/biomes';
import { fromY, toX, toY } from '../src/render/coords';
import { createGrassUniforms } from '../src/render/meadow';
import { getActiveMountainPresentations } from '../src/render/mountain-views';
import { scatterScenery } from '../src/render/scenery/foreground';
import { buildTerrain } from '../src/render/world-terrain';
import { audacity } from '../src/sim/levels/mt-audacity';
import { blunder } from '../src/sim/levels/mt-blunder';
import { mirage } from '../src/sim/levels/mt-mirage';
import { sizzle } from '../src/sim/levels/mt-sizzle';
import { Sim } from '../src/sim/sim';
import { withFakeDom } from './fake-dom';
import { makeTestLevel } from './helpers';

test('getActiveMountainPresentations exposes exact terrain cutouts and scenery spans per mountain', () => {
  const blunderSim = new Sim({ levelId: 'mt-blunder', seed: 1 });
  const [bp] = getActiveMountainPresentations(blunderSim);
  assert.ok(bp?.terrainCutouts, 'Mt. Blunder presentation should declare terrainCutouts');
  assert.equal(bp.terrainCutouts.waterBasins.length, 3);
  assert.equal(bp.terrainCutouts.chasmPits.length, 3);
  assert.equal(bp.terrainCutouts.skipLipSpans.length, 5);
  assert.equal(bp.sceneryBlockedSpans?.length, 4);
  assert.deepEqual(
    bp.sceneryClearSpans,
    blunder.clearSpans.map(([x1, x2]) => ({ x1, x2 })),
  );
  assert.deepEqual(bp.sceneryPropBounds, {
    maxX: blunder.lookout.triggerX,
    excludeSpans: [{ x1: blunder.flume.startX, x2: blunder.flume.splashPond.x2 }],
  });

  const sizzleSim = new Sim({ levelId: 'mt-sizzle', seed: 1 });
  const [sp] = getActiveMountainPresentations(sizzleSim);
  assert.deepEqual(
    sp?.sceneryClearSpans,
    sizzle.clearSpans.map(([x1, x2]) => ({ x1, x2 })),
  );

  const mirageSim = new Sim({ levelId: 'mt-mirage', seed: 1 });
  const [mp] = getActiveMountainPresentations(mirageSim);
  assert.deepEqual(
    mp?.sceneryClearSpans,
    mirage.clearSpans.map(([x1, x2]) => ({ x1, x2 })),
  );

  const audacitySim = new Sim({ levelId: 'mt-audacity', seed: 1 });
  const [ap] = getActiveMountainPresentations(audacitySim);
  assert.deepEqual(ap?.sceneryClearSpans, audacity.clearSpans);
});

test('custom celestial courses without level.audacity receive no Mt. Audacity clear-spans', () => {
  withFakeDom(() => {
    const customLevel = makeTestLevel({
      id: 'custom-celestial',
      visualTheme: 'celestial',
      start: { x: 1000, y: 5000 },
      summitX: 3000,
      surface: [
        { x: 0, y: 5000 },
        { x: 200, y: 5000 },
        { x: 4000, y: 5000 },
        { x: 4200, y: 5000 },
      ],
    });
    const sim = new Sim(customLevel, { seed: 7 });
    assert.equal(sim.level.audacity, undefined);
    const active = getActiveMountainPresentations(sim);
    assert.equal(
      active.flatMap((p) => p.sceneryClearSpans ?? []).length,
      0,
      'custom celestial courses must not inherit Mt. Audacity clear-spans',
    );

    const decor = new THREE.Group();
    const clutter = new THREE.Group();
    scatterScenery(sim, new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides), decor, clutter);
    // Span 1000..1900 lies inside audacity.clearSpans[0] (780..1900); clutter should still populate there.
    const hasClutterInAudacityRange = clutter.children.some((child) => {
      const x = child.position.x * 40;
      return x >= 900 && x <= 1850;
    });
    assert.equal(hasClutterInAudacityRange, true, 'custom celestial course should keep foreground pebbles inside Audacity x range');
  });
});

test('buildTerrain omits Mt. Audacity cloud city/decks; AudacityView owns, disposes, and rebuilds them cleanly', () => {
  withFakeDom(() => {
    const sim = new Sim({ levelId: 'mt-audacity', seed: 42 });
    const terrainGroup = new THREE.Group();
    const cleanups: (() => void)[] = [];
    const grassUniforms = createGrassUniforms();
    const result = buildTerrain(
      sim,
      new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides),
      grassUniforms,
      terrainGroup,
      (...fns) => cleanups.push(...fns),
    );
    assert.equal(result.cliff, null);
    assert.equal(result.meadowMesh, null);
    let terrainInstancedCount = 0;
    terrainGroup.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) terrainInstancedCount++;
    });
    assert.equal(terrainInstancedCount, 0, 'world-terrain must not construct Audacity cloud city or deck InstancedMeshes');
    for (const fn of cleanups) fn();

    // First mount: AudacityView builds decks & cloud city lazily, matches walkable surface, and disposes cleanly.
    const scene = new THREE.Scene();
    const view1 = new AudacityView(scene);
    view1.update(sim, false, true);
    scene.updateMatrixWorld(true);

    const deckAt = (x: number, y: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(toX(x), toY(y - 10), 0), new THREE.Vector3(0, -1, 0), 0, 1);
      return ray.intersectObject(scene)[0]?.point;
    };
    const path = sim.level.surface.slice(1, -1);
    for (const v of audacity.voids) {
      assert.equal(deckAt((v.x1 + v.x2) * 0.5, v.deckY), undefined, 'void must remain open in AudacityView decks');
    }
    const sample = path.find((p, i) => {
      if (i === 0) return false;
      const a = path[i - 1];
      const mid = (a.x + p.x) * 0.5;
      return Math.abs(p.y - a.y) <= p.x - a.x && !audacity.voids.some((v) => mid > v.x1 && mid < v.x2) && p.x - a.x > 100;
    });
    assert.ok(sample, 'expected at least one walkable deck segment');
    const prev = path[path.indexOf(sample) - 1];
    const sampleX = (prev.x + sample.x) * 0.5;
    const sampleY = sim.terrain.heightAt(sampleX);
    const hit1 = deckAt(sampleX, sampleY);
    assert.ok(hit1 && Math.abs(fromY(hit1.y) - sampleY) < 1, 'AudacityView deck top must match collision surface');

    const pending = new Set<THREE.EventDispatcher<{ dispose: object }>>();
    let instancedCount1 = 0;
    scene.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) {
        instancedCount1++;
        pending.add(child);
      }
      if (child instanceof THREE.Mesh && (child.material as THREE.MeshBasicMaterial).map) {
        pending.add((child.material as THREE.MeshBasicMaterial).map!);
      }
    });
    assert.ok(instancedCount1 > 0, 'AudacityView should mount Studio InstancedMeshes for cloud city and decks');
    for (const res of pending) res.addEventListener('dispose', () => pending.delete(res));

    view1.dispose();
    assert.equal(pending.size, 0, 'AudacityView.dispose() must release every Studio InstancedMesh and CanvasTexture');
    assert.equal(scene.children.length, 0, 'AudacityView.dispose() must detach its root group from the scene');

    // Rebuild (simulates WebGL context restore: disposeMountainViews -> ensureMountainView).
    const view2 = new AudacityView(scene);
    view2.update(sim, false, true);
    scene.updateMatrixWorld(true);
    let instancedCount2 = 0;
    scene.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) instancedCount2++;
    });
    assert.equal(instancedCount2, instancedCount1, 'rebuilt AudacityView should recreate identical Studio mesh count');
    const hit2 = deckAt(sampleX, sampleY);
    assert.ok(hit2 && Math.abs(fromY(hit2.y) - sampleY) < 1, 'rebuilt AudacityView deck top must stay flush with surface');
    view2.dispose();
    assert.equal(scene.children.length, 0);
  });
});

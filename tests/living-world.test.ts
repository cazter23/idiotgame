// Living World & Environmental Storytelling: vignettes, reactive critters, foreground guards,
// midground landmarks, pooled run scars, and visual lifecycle/disposal checks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import * as THREE from 'three';
import { GARY } from '../src/sim/config';
import { buildLevel, type SceneryPropDef } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';
import { Atmosphere } from '../src/render/atmosphere';
import { AmbientLife } from '../src/render/ambient';
import { BiomeMap } from '../src/render/biomes';
import { fromX, toY } from '../src/render/coords';
import { Fx } from '../src/render/fx';
import { MidgroundView } from '../src/render/midground';
import { MAX_SCARS_PER_TYPE, RunScars } from '../src/render/scars';
import { buildVignettes, vignetteClearZones } from '../src/render/vignettes';
import { PerchedBirds, buildPerchPoints, type PerchPoint } from '../src/render/wildlife';
import { WorldView } from '../src/render/world';
import { SCORECARD_LABELS, scatterScenery, scorecardIndex } from '../src/render/world-scenery';
import { withFakeDom } from './fake-dom';
import { makeTestLevel, SEED } from './helpers';

const NEW_PROP_KINDS = [
  'incidentBoard',
  'clawedPost',
  'singedGear',
  'flattenedCamp',
  'bentSign',
  'oldShrine',
  'closedBarrier',
] as const;

test('every storytelling prop kind reserves a clear vignette zone', () => {
  for (const kind of NEW_PROP_KINDS) {
    const prop = { kind, x: 420 } as SceneryPropDef;
    const level = makeTestLevel({ props: [prop] });
    const zones = vignetteClearZones(level);
    assert.ok(
      zones.some((zone) => Math.abs(zone.x - 420) < zone.radius && zone.radius >= 75),
      `${kind} should reserve a clear zone of at least 75 px`,
    );
  }
  for (const id of ['tutorial', 'mt-blunder', 'mt-wipeout']) {
    const level = buildLevel(id);
    const zones = vignetteClearZones(level);
    for (const kind of NEW_PROP_KINDS) {
      for (const prop of (level.props ?? []).filter((p) => p.kind === kind)) {
        assert.ok(
          zones.some((zone) => Math.abs(zone.x - prop.x) < zone.radius),
          `${id} ${kind} at x=${prop.x} has no clear zone`,
        );
      }
    }
  }
});

test('incident board starts at 1, flips/wobbles to 0 on death, and resets cleanly', () => {
  withFakeDom(() => {
    const sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const group = new THREE.Group();
    const decor = new THREE.Group();
    const vignettes = buildVignettes(sim, group, decor);
    const tile = group.getObjectByName('incidentBoardTile');
    assert.ok(tile);
    assert.equal(tile.rotation.x, 0);

    vignettes.update(0.1);
    vignettes.onEvents([{ type: 'death', cause: 'test', kind: 'splat', x: 120, y: 2800 }]);
    vignettes.update(0.15);
    assert.ok(tile.rotation.x < 0, 'tile should begin flipping after first death');
    for (let i = 0; i < 10; i++) vignettes.update(0.15 + (i + 1) * 0.08);
    assert.ok(tile.rotation.x < -2.5, `tile should settle showing 0, got ${tile.rotation.x}`);

    vignettes.reset();
    assert.equal(tile.rotation.x, 0);
    // Restarting late in a session (large renderer t) must still animate smoothly instead of snapping.
    vignettes.onEvents([{ type: 'death', cause: 'test', kind: 'splat', x: 120, y: 2800 }]);
    vignettes.update(45.0);
    assert.ok(Math.abs(tile.rotation.x) < 0.1, `expected flip to start cleanly after reset, got ${tile.rotation.x}`);
    for (let i = 1; i <= 3; i++) vignettes.update(45.0 + i * 0.08);
    assert.ok(tile.rotation.x < -0.5 && tile.rotation.x > -2.8, `expected mid-flip angle, got ${tile.rotation.x}`);
    for (let i = 4; i <= 12; i++) vignettes.update(45.0 + i * 0.08);
    assert.ok(tile.rotation.x < -2.5, `expected settled flip after reset, got ${tile.rotation.x}`);
    vignettes.onEvents([{ type: 'gust', x: 120, y: 2800, dx: 1, dy: 0, strength: 4 }]);
    vignettes.update(46.0);
    vignettes.dispose();
  });
});

test('foreground verge props stay grounded inside FRONT_Z, low-profile, and out of ponds/chasms', () => {
  withFakeDom(() => {
    for (const id of ['tutorial', 'mt-blunder', 'mt-wipeout']) {
      const sim = new Sim({ levelId: id, seed: SEED });
      const decor = new THREE.Group();
      const clutter = new THREE.Group();
      scatterScenery(sim, new BiomeMap(sim.level.biomes, sim.level.visualTheme), decor, clutter);
      let frontCount = 0;
      for (const child of clutter.children) {
        const z = child.position.z;
        if (z < 1.2) continue;
        frontCount++;
        child.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(child);
        const sx = fromX(child.position.x);
        const terrainY = toY(sim.terrain.heightAt(sx));
        assert.ok(
          box.max.z <= 2.55,
          `${id} foreground prop at x=${sx.toFixed(0)} overhangs the front cutaway wall (max.z=${box.max.z.toFixed(2)})`,
        );
        assert.ok(
          box.max.y <= terrainY + 0.44,
          `${id} foreground prop at x=${sx.toFixed(0)} rises into Gary's sightline (${box.max.y.toFixed(2)} > ${(terrainY + 0.44).toFixed(2)})`,
        );
        for (const pond of sim.level.ponds) {
          assert.ok(!(sx > pond.x1 && sx < pond.x2), `${id} foreground prop spawned inside a pond at x=${sx}`);
        }
        for (const chasm of sim.level.chasms) {
          assert.ok(!(sx > chasm.x1 && sx < chasm.x2), `${id} foreground prop spawned inside a chasm at x=${sx}`);
        }
      }
      assert.ok(frontCount >= 12, `${id} expected a sparse foreground verge layer, found ${frontCount}`);
    }
  });
});

test('perched bird placement stays within 6–10, perches on real geometry, flushes on nearby events, and respawns on reset', () => {
  withFakeDom(() => {
    for (const id of ['tutorial', 'mt-blunder', 'mt-wipeout']) {
      const sim = new Sim({ levelId: id, seed: SEED });
      const decor = new THREE.Group();
      const clutter = new THREE.Group();
      const scatterPerches: PerchPoint[] = [];
      scatterScenery(sim, new BiomeMap(sim.level.biomes, sim.level.visualTheme), decor, clutter, scatterPerches);
      const perches = buildPerchPoints(sim, scatterPerches);
      assert.ok(perches.length >= 6 && perches.length <= 10, `${id} perches=${perches.length}`);

      const parent = new THREE.Group();
      const birds = new PerchedBirds(parent, perches);
      const gust: SimEvent = { type: 'gust', x: fromX(perches[0].x) + 20, y: 0, dx: 1, dy: 0, strength: 4 };
      const flushed = birds.onEvents([gust], sim);
      assert.ok(flushed && flushed.count >= 1);
      birds.setQuality('low');
      assert.equal(birds.group.visible, false);
      birds.setQuality('high');
      assert.equal(birds.group.visible, true);
      for (let i = 0; i < 500; i++) birds.update(1 / 60, i / 60);
      // Once flushed and flown off, birds stay gone instead of teleporting back onto the sign until reset().
      assert.equal(birds.onEvents([gust], sim), null);
      birds.reset();
      assert.ok(birds.onEvents([gust], sim)?.count);
      assert.equal(birds.group.visible, true);
      birds.dispose();
      assert.equal(parent.children.length, 0);
    }
  });
});

test('marmot scorecard atlas picks deterministic labels from death count and kind', () => {
  assert.equal(SCORECARD_LABELS.length, 8);
  assert.equal(scorecardIndex(3, 'zapped'), 0);
  assert.equal(scorecardIndex(4, 'mauled'), 0);
  for (let deaths = 0; deaths < 3; deaths++) {
    for (const kind of ['zapped', 'mauled', 'drowned', 'stung', 'flung']) {
      const a = scorecardIndex(deaths, kind);
      assert.equal(a, scorecardIndex(deaths, kind));
      assert.ok(a >= 1 && a < SCORECARD_LABELS.length);
    }
  }
});

test('run scars are pooled per type, capped at 24, disabled on low quality, and cleared on restart', () => {
  withFakeDom(() => {
    const sim = new Sim({ levelId: 'mt-blunder', seed: SEED });
    const scars = new RunScars();
    const events: SimEvent[] = [];
    for (let i = 0; i < 30; i++) {
      events.push({ type: 'lightning', x: 600 + i * 30, y: 100, hitGary: false });
      events.push({ type: 'boulderLanded', x: 600 + i * 30, y: 100, god: true });
    }
    scars.onEvents(events, sim);
    const counts = scars.counts();
    assert.equal(counts.scorch, MAX_SCARS_PER_TYPE);
    assert.equal(counts.ember, MAX_SCARS_PER_TYPE);
    assert.equal(counts.scuff, MAX_SCARS_PER_TYPE);

    // Simulate an active ice surf to stamp frost skid decals.
    const g = sim.gary;
    g.state = 'wander';
    g.onIce = true;
    g.lastIceAt = sim.now;
    g.surfingUntil = sim.now + 10_000;
    Matter.Body.setVelocity(g.body, { x: GARY.walkSpeed * 1.6, y: 0 });
    assert.equal(g.isSurfing(sim.now), true);
    for (let i = 0; i < 20; i++) scars.update(0.1, sim);
    assert.ok(scars.counts().frost > 0 && scars.counts().frost <= MAX_SCARS_PER_TYPE);

    scars.setQuality('low');
    assert.equal(scars.group.visible, false);
    scars.setQuality('high');
    assert.equal(scars.group.visible, true);
    scars.clear();
    assert.deepEqual(scars.counts(), { scorch: 0, ember: 0, scuff: 0, frost: 0 });

    // Lightning scorch soot & ember rings stay concentric, and scars skip ponds/chasms.
    const pond = sim.level.ponds[0];
    if (pond) {
      const midPond = (pond.x1 + pond.x2) / 2;
      scars.onEvents(
        [
          { type: 'lightning', x: midPond, y: 100, hitGary: false },
          { type: 'boulderLanded', x: midPond, y: 100, god: true },
        ],
        sim,
      );
      assert.deepEqual(scars.counts(), { scorch: 0, ember: 0, scuff: 0, frost: 0 });
    }
    scars.onEvents([{ type: 'lightning', x: 600, y: 100, hitGary: false }], sim);
    const meshes = scars.group.children as THREE.InstancedMesh[];
    const sootMat = new THREE.Matrix4();
    const emberMat = new THREE.Matrix4();
    meshes[0].getMatrixAt(0, sootMat);
    meshes[1].getMatrixAt(0, emberMat);
    const sootPos = new THREE.Vector3().setFromMatrixPosition(sootMat);
    const emberPos = new THREE.Vector3().setFromMatrixPosition(emberMat);
    assert.ok(Math.abs(sootPos.x - emberPos.x) < 1e-5 && Math.abs(sootPos.z - emberPos.z) < 1e-5);
    scars.dispose();
  });
});

test('WorldView wires marmot reactions, bird flushes, run scars, shrine ribbons, quality toggles, and disposes cleanly', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const world = new WorldView(scene, sim);
    const birds = scene.getObjectByName('perchedBirds');
    assert.ok(birds);
    const scars = scene.getObjectByName('runScars');
    assert.ok(scars);

    world.setQuality('low');
    assert.equal(birds.visible, false);
    assert.equal(scars.visible, false);
    world.setQuality('high');
    assert.equal(birds.visible, true);
    assert.equal(scars.visible, true);

    const marmots = (world as unknown as {
      marmots: Array<{
        x: number;
        facing: number;
        paddle?: THREE.Mesh;
        paddleTimer: number;
        eyeCoverTimer: number;
        cheerTier: number;
        cheerTimer: number;
        duckTimer: number;
      }>;
    }).marmots;
    assert.ok(marmots.length >= 1);
    const m = marmots[0];

    world.onEvents([{ type: 'death', kind: 'zapped', cause: 'test', x: m.x, y: 0 }]);
    assert.equal(m.paddle?.visible, true);
    assert.ok(m.paddleTimer > 0);
    world.onEvents([{ type: 'death', kind: 'splat', cause: 'test', x: m.x, y: 0 }]);
    assert.ok(m.eyeCoverTimer > 0);
    assert.equal(m.paddleTimer, 0);
    assert.equal(m.paddle?.visible, false);
    world.onEvents([{ type: 'shrine', x: m.x, y: 0, to: 'test', power: 'earth', tier: 3 }]);
    assert.equal(m.cheerTier, 3);
    assert.ok(m.cheerTimer > 1.8);
    world.onEvents([{ type: 'boulderLanded', x: m.x, y: 0, god: true }]);
    assert.ok(m.duckTimer > 0);
    const flushed = world.onEvents([
      { type: 'gust', x: 760, y: 0, dx: 1, dy: 0, strength: 4 },
      { type: 'lightning', x: 760, y: 0, hitGary: false },
    ]);
    assert.ok(flushed && flushed.count >= 1);
    for (let i = 0; i < 20; i++) world.update(1 / 60, i / 60, 1);

    // Shrine ribbons instantiate once a shrine exists.
    sim.teleportGary(200);
    sim.debugTriggerMiracle('gust');
    world.update(1 / 60, 1, 1);
    const ribbons = scene.getObjectByName('shrineRibbons') as THREE.InstancedMesh | null;
    assert.ok(ribbons);
    assert.equal(ribbons.count, 1);

    // Switch mountains and restart on the same mountain; static resources rebuild and reset cleanly.
    world.setSim(new Sim({ levelId: 'mt-blunder', seed: SEED }));
    assert.ok(scene.getObjectByName('perchedBirds'));
    world.setSim(new Sim({ levelId: 'mt-blunder', seed: SEED }));
    assert.ok(world.group.children.length > 0);
    world.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('midground, ambient and FX respect low quality and rebuild across mountain switches', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const sim = new Sim({ levelId: 'mt-blunder', seed: SEED });
    const mid = new MidgroundView(scene, sim);
    const ambient = new AmbientLife(scene, sim);
    const fx = new Fx(scene);

    // Mt. Blunder carries the optional distant cable car + valley cabin landmarks inside level bounds.
    assert.ok(sim.level.midground?.cableCar);
    assert.ok(sim.level.midground.cableCar.x2 > sim.level.midground.cableCar.x1);
    assert.ok(typeof sim.level.midground?.cabinX === 'number' && sim.level.midground.cabinX > 0);

    mid.setQuality('low');
    assert.equal(scene.getObjectByName('midgroundDecor')?.visible, false);
    ambient.setQuality('low');
    assert.equal(scene.getObjectByName('ambientLife')?.visible, false);
    fx.setQuality('low');
    assert.equal(scene.getObjectByName('breathPuffs')?.visible, false);

    mid.setQuality('high');
    ambient.setQuality('high');
    fx.setQuality('high');
    mid.update(0.016, 2);
    ambient.update(new THREE.Vector3(120, -80, 0), 0.016, 2, sim.wind);
    fx.onEvents([{ type: 'boulderLanded', x: 700, y: 4000, god: true }], sim);
    fx.onEvents([{ type: 'lightning', x: 700, y: 4000, hitGary: false }], sim);
    // Cold-air breath spawns at Gary's mouth (~+1.03 above physics centre), not down at his feet.
    sim.teleportGary(sim.level.biomes.ridgeX + 100);
    for (let i = 0; i < 40; i++) fx.update(0.05, sim);
    const breathMesh = scene.getObjectByName('breathPuffs') as THREE.InstancedMesh | null;
    assert.ok(breathMesh && breathMesh.count > 0);
    const breathMat = new THREE.Matrix4();
    breathMesh.getMatrixAt(0, breathMat);
    const breathPos = new THREE.Vector3().setFromMatrixPosition(breathMat);
    assert.ok(breathPos.y > toY(sim.gary.y) + 0.8, `expected breath near Gary's mouth, got y=${breathPos.y} vs gary=${toY(sim.gary.y)}`);

    mid.setSim(new Sim({ levelId: 'tutorial', seed: SEED }), new BiomeMap(buildLevel('tutorial').biomes, 'sunny'));
    ambient.setSim(new Sim({ levelId: 'tutorial', seed: SEED }), new BiomeMap(buildLevel('tutorial').biomes, 'sunny'));
    fx.clear();
    assert.ok(scene.getObjectByName('midgroundView'));
    assert.ok(scene.getObjectByName('ambientLife'));
    mid.dispose();
    ambient.dispose();
  });
});

test('Atmosphere exposes a 0..1 dusk factor only for Sunset Sprint twilight', () => {
  const atmo = new Atmosphere(1000, 0);
  atmo.sample(500);
  assert.equal(atmo.dusk, 0);
  atmo.sample(500, 0.75);
  assert.equal(atmo.dusk, 0.75);
  atmo.sample(500);
  assert.equal(atmo.dusk, 0);
});


function activeParticleCount(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (m.isInstancedMesh) total += m.count;
  });
  return total;
}

test('Fx win celebration spawns gold confetti and recycles every pooled particle cleanly', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const fx = new Fx(scene);
    const sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const group = scene.getObjectByName('fx');
    assert.ok(group);
    const baselineChildren = group.children.length;
    const baselineCount = activeParticleCount(group);
    fx.onEvents([{ type: 'win', seconds: 12 }], sim);
    assert.ok(activeParticleCount(group) >= baselineCount + 20, 'win should burst rays, golden rise, and confetti chips');
    assert.equal(group.children.length, baselineChildren, 'instanced particles add zero child meshes');
    for (let i = 0; i < 100; i++) fx.update(0.05, sim);
    assert.equal(activeParticleCount(group), baselineCount, 'all win particles should be recycled back to the pool');
  });
});

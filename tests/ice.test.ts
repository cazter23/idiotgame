import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { ICE } from '../src/sim/config';
import type { IceZoneDef, LevelDef, PlatformDef, Pt } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { RollingBoulder } from '../src/sim/hazards';
import { createGrassUniforms, meadow } from '../src/render/meadow';
import { GaryAnimation } from '../src/render/gary-animation';
import { fromX } from '../src/render/coords';
import { SEED, run, ticks } from './helpers';

function makeIceLevel(opts: {
  surface?: Pt[];
  iceZones?: IceZoneDef[];
  platforms?: PlatformDef[];
  startX?: number;
} = {}): LevelDef {
  const surface = opts.surface ?? [
    { x: -400, y: 1500 },
    { x: -400, y: 2000 },
    { x: 2000, y: 2000 },
    { x: 2000, y: 1200 },
  ];
  return {
    id: 'ice-test',
    name: 'Ice Test',
    subtitle: 'Synthetic flat or sloped ice track for unit tests.',
    surface,
    start: { x: opts.startX ?? 0, y: 1970 },
    summitX: 1850,
    sun: { x: 1950, y: 1500 },
    biomes: { alpineX: 600, ridgeX: 1200, blend: 120 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    storms: [],
    iceZones: opts.iceZones ?? [{ x1: 300, x2: 900 }],
    platforms: opts.platforms,
  };
}

test('Terrain splits slabs at ice boundaries with low friction and exposes isIceAt', () => {
  const sim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 300, x2: 900 }] }), seed: SEED });
  const { terrain } = sim;

  assert.equal(terrain.isIceAt(299), false);
  assert.equal(terrain.isIceAt(300), true);
  assert.equal(terrain.isIceAt(600), true);
  assert.equal(terrain.isIceAt(900), true);
  assert.equal(terrain.isIceAt(901), false);

  const iceBodies = terrain.bodies.filter((b) => b.label === 'ice');
  const groundBodies = terrain.bodies.filter((b) => b.label === 'ground');
  assert.equal(iceBodies.length, 1);
  assert.equal(iceBodies[0].friction, ICE.friction);
  assert.equal(iceBodies[0].frictionStatic, 0);
  assert.ok(groundBodies.length >= 4); // 2 walls + 2 flat ground sections around the ice slab
  for (const g of groundBodies) assert.ok(g.friction > ICE.friction);
});

test('Gary toggles onIce across dirt, ice, dirt, and raised pillars', () => {
  const sim = new Sim({
    level: makeIceLevel({ iceZones: [{ x1: 120, x2: 340 }], startX: 0 }),
    seed: SEED,
  });

  // Starts on dirt.
  ticks(sim, 40);
  assert.equal(sim.gary.onIce, false);

  // Walks onto ice.
  run(sim, 6, (s) => s.gary.x > 160);
  assert.equal(sim.terrain.isIceAt(sim.gary.x), true);
  assert.equal(sim.gary.onIce, true);

  // Walks off ice back onto dirt.
  run(sim, 10, (s) => s.gary.x > 390);
  assert.equal(sim.terrain.isIceAt(sim.gary.x), false);
  assert.equal(sim.gary.onIce, false);

  // Standing on a stone pillar raised inside an ice zone is not icy.
  const simPillar = new Sim({
    level: makeIceLevel({ iceZones: [{ x1: 0, x2: 600 }], startX: 200 }),
    seed: SEED,
  });
  ticks(simPillar, 30);
  assert.equal(simPillar.gary.onIce, true);
  simPillar.powers.raiseEarth(simPillar.gary.x + 28, simPillar.gary.y - 90);
  run(simPillar, 1.5, (s) => s.gary.y < 1940);
  assert.ok(simPillar.gary.y < 1940, 'expected pillar to lift Gary off the ice');
  assert.equal(simPillar.gary.onIce, false);
});

test('a gust slides Gary significantly farther on ice than on normal ground', () => {
  const dirtSim = new Sim({ level: makeIceLevel({ iceZones: [], startX: 200 }), seed: SEED });
  const iceSim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 1400 }], startX: 200 }), seed: SEED });

  // Let both settle onto the surface and start walking steadily.
  ticks(dirtSim, 70);
  ticks(iceSim, 70);

  // Same horizontal gust pushing backward (downhill) so traction differences stand out cleanly.
  const push = (s: Sim) => {
    const g = s.gary;
    s.powers.gust(g.x + 20, g.y, g.x - 100, g.y - 10);
  };
  const startDirtX = dirtSim.gary.x;
  const startIceX = iceSim.gary.x;
  push(dirtSim);
  push(iceSim);

  let minDirtX = startDirtX;
  let minIceX = startIceX;
  for (let i = 0; i < 120; i++) {
    dirtSim.tick();
    iceSim.tick();
    minDirtX = Math.min(minDirtX, dirtSim.gary.x);
    minIceX = Math.min(minIceX, iceSim.gary.x);
  }

  const dirtSlide = startDirtX - minDirtX;
  const iceSlide = startIceX - minIceX;
  assert.ok(
    iceSlide > dirtSlide + 40,
    `expected Gary to slide much farther on ice (${iceSlide.toFixed(1)} px) than dirt (${dirtSlide.toFixed(1)} px)`,
  );
});

test('a boulder glides faster and retains lower friction on an icy slope than on normal dirt', () => {
  const slope: Pt[] = [
    { x: -400, y: 1200 },
    { x: -400, y: 2000 },
    { x: 1600, y: 1700 },
    { x: 1600, y: 1000 },
  ];
  const dirtSim = new Sim({ level: makeIceLevel({ surface: slope, iceZones: [], startX: -200 }), seed: SEED });
  const iceSim = new Sim({ level: makeIceLevel({ surface: slope, iceZones: [{ x1: 100, x2: 1500 }], startX: -200 }), seed: SEED });

  const spawnBoulder = (s: Sim) => {
    const b = new RollingBoulder(s, 1300, s.terrain.heightAt(1300) - 26, 24, false);
    Matter.Body.setVelocity(b.body, { x: -2, y: 0 });
    s.addHazard(b);
    return b;
  };
  const bDirt = spawnBoulder(dirtSim);
  const bIce = spawnBoulder(iceSim);

  ticks(dirtSim, 140);
  ticks(iceSim, 140);

  assert.equal(bDirt.body.friction, 0.05);
  assert.equal(bIce.body.friction, ICE.boulderFriction);
  assert.ok(
    bIce.x < bDirt.x - 40,
    `expected ice boulder (${bIce.x.toFixed(1)}) to glide much farther downhill than dirt boulder (${bDirt.x.toFixed(1)})`,
  );
});

test('GaryAnimation adds subtle balance-arm slipping pose on ice', () => {
  const dirtSim = new Sim({ level: makeIceLevel({ iceZones: [], startX: 200 }), seed: SEED });
  const iceSim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 900 }], startX: 200 }), seed: SEED });

  ticks(dirtSim, 75);
  ticks(iceSim, 75);
  assert.equal(dirtSim.gary.onIce, false);
  assert.equal(iceSim.gary.onIce, true);

  const dirtAnim = new GaryAnimation();
  const iceAnim = new GaryAnimation();
  const dirtPose = dirtAnim.sample(dirtSim);
  const icePose = iceAnim.sample(iceSim);

  assert.ok(
    icePose.shLz > dirtPose.shLz + 0.1,
    `expected wider left balance arm on ice (${icePose.shLz.toFixed(2)} vs ${dirtPose.shLz.toFixed(2)})`,
  );
  assert.ok(
    icePose.shRz < dirtPose.shRz - 0.1,
    `expected wider right balance arm on ice (${icePose.shRz.toFixed(2)} vs ${dirtPose.shRz.toFixed(2)})`,
  );
});

test('meadow excludes grass blades inside ice zones', () => {
  const sim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 200, x2: 700 }] }), seed: SEED });
  let seed = 115;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const mesh = meadow(sim, rng, createGrassUniforms());
  const pos = mesh.geometry.attributes.position;
  assert.ok(pos.count > 0, 'expected grass outside the ice zone');
  for (let i = 0; i < pos.count; i++) {
    const sx = fromX(pos.getX(i));
    assert.ok(sx < 200 || sx > 700, `found grass blade vertex inside ice zone at sim x=${sx.toFixed(1)}`);
  }
  mesh.geometry.dispose();
  (mesh.material as { dispose(): void }).dispose();
});

test('ice terrain simulation is deterministic for the same seed', () => {
  const level = makeIceLevel({ iceZones: [{ x1: 150, x2: 850 }], startX: 100 });
  const a = new Sim({ level, seed: 99 });
  const b = new Sim({ level, seed: 99 });
  ticks(a, 180);
  ticks(b, 180);
  assert.equal(a.gary.x, b.gary.x);
  assert.equal(a.gary.y, b.gary.y);
  assert.equal(a.gary.body.velocity.x, b.gary.body.velocity.x);
});

test('ice-styled platforms set Gary onIce even outside ground iceZones', () => {
  const sim = new Sim({
    level: makeIceLevel({
      iceZones: [],
      platforms: [{ x1: 120, x2: 460, y: 1900, style: 'ice', solid: true }],
      startX: 200,
    }),
    seed: SEED,
  });
  // Place Gary directly on top of the elevated ice platform (outside any ground iceZone).
  Matter.Body.setPosition(sim.gary.body, { x: 200, y: 1900 - 20 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  ticks(sim, 20);
  assert.equal(sim.terrain.isIceAt(sim.gary.x), false, 'platform x is outside ground iceZones');
  assert.equal(sim.gary.onIce, true, 'standing on an ice-styled platform must set gary.onIce = true');

  // Drop Gary back onto regular dirt ground -> onIce clears.
  Matter.Body.setPosition(sim.gary.body, { x: 600, y: 2000 - 20 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  ticks(sim, 15);
  assert.equal(sim.gary.onIce, false, 'standing on regular ground outside iceZones must clear onIce');
});

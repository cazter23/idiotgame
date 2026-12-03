// Boulders: the rolling ones on the slopes, and the ones you drop from the sky.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { RollingBoulder } from '../src/sim/hazards';
import { mountain, run, ticks } from './helpers';

test('no boulders come down on Gary once he is past the top of a boulder slope', () => {
  const zone = mountain().level.boulderZones[1];
  const sim = mountain(zone.spawn.x - 60);
  const events = run(sim, 8);
  assert.ok(!events.some((e) => e.type === 'message' && /Rumbling/.test(e.text)), 'no rumbling up here');
  assert.ok(!sim.hazards.some((h) => h.kind === 'boulder'), 'no boulders should spawn behind or on top of him');
});

test('Gary does not turn round and chase a boulder that has rolled past him', () => {
  const sim = mountain(5600);
  run(sim, 20, (s) => s.gary.target?.kind === 'boulder');
  const g = sim.gary;
  const b = g.target as RollingBoulder;
  assert.ok(b, 'he should have spotted a boulder');
  // It's already gone past him, rolling away down the hill.
  Matter.Body.setPosition(b.body, { x: g.x - 90, y: sim.terrain.heightAt(g.x - 90) - b.radius - 2 });
  Matter.Body.setVelocity(b.body, { x: -4, y: 1 });
  const x0 = g.x;
  ticks(sim, 30);
  assert.notEqual(g.target, b, 'he should lose interest in it');
  run(sim, 2);
  assert.ok(g.x > x0 - 30, `he ran ${(x0 - g.x).toFixed(0)} px back down the hill after it`);
});

test('a boulder sitting still cannot hurt him, even if he hops into it', () => {
  const sim = mountain(100); // flat base camp, so the rock stays put
  ticks(sim, 5);
  const g = sim.gary;
  g.setState('pray', sim.now);
  const x = g.x + 60;
  const rock = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - 27, 26, true);
  sim.addHazard(rock);
  ticks(sim, 40); // settle
  let hit = false;
  Matter.Events.on(sim.engine, 'collisionStart', (e) => {
    for (const p of e.pairs) if ([p.bodyA, p.bodyB].includes(rock.body) && [p.bodyA, p.bodyB].includes(g.body)) hit = true;
  });
  g.lastGroundAt = -1e9; // airborne: a hop
  Matter.Body.setVelocity(g.body, { x: 5.5, y: -1.5 });
  run(sim, 2, (s) => !s.gary.alive);
  assert.ok(hit, 'he should have bumped into it');
  assert.ok(g.alive, `he died: ${g.deathCause}`);
});

test('a boulder from the sky smashes a rolling boulder, and both crumble', () => {
  const sim = mountain(300);
  const x = 600;
  const ground = sim.terrain.heightAt(x);
  const rolling = new RollingBoulder(sim, x, ground - 25, 24, false);
  const god = new RollingBoulder(sim, x + 4, ground - 200, 26, true);
  Matter.Body.setVelocity(god.body, { x: 0, y: 10 });
  sim.addHazard(rolling);
  sim.addHazard(god);
  const events = run(sim, 1, (_s, e) => e.some((x) => x.type === 'boulderSmash'));
  assert.ok(events.some((e) => e.type === 'boulderSmash'), 'expected a smash');
  ticks(sim, 1);
  assert.ok(rolling.removed && god.removed, 'both should be gone');
});

test('a boulder left lying around crumbles away after a while', () => {
  const sim = mountain(300);
  const x = -200; // base camp, behind him
  const rock = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - 27, 26, true);
  sim.addHazard(rock);
  run(sim, 15, () => rock.removed);
  assert.ok(rock.removed);
});

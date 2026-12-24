import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import * as THREE from 'three';
import { GARY, POWERS } from '../src/sim/config';
import { Bear, LavaBomb, RollingBoulder } from '../src/sim/hazards';
import { Sim, type SimEvent } from '../src/sim/sim';
import { TetherView } from '../src/render/tether-view';
import { makeTestLevel } from './helpers';

const SEED = 4004;

function runTicks(sim: Sim, n: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    sim.tick();
    out.push(...sim.drainEvents());
  }
  return out;
}

test('Halo Tether prioritizes Gary over nearby hazards, catches pre-placed armed anchors, and uses zero Matter.Constraints', () => {
  const level = makeTestLevel({ bears: [{ minX: 220, maxX: 260, y: 1760 }] });
  const sim = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 160 });
  runTicks(sim, 10);

  // Place anchor within latchRadius of both Gary (~170) and the Bear (~240): Gary must win Priority 1.
  const anchor = sim.powers.summonTether(sim.gary.x + 50, sim.gary.y - 120);
  assert.ok(anchor);
  const events = runTicks(sim, 15);
  assert.equal(anchor.phase, 'latched');
  assert.equal(anchor.targetKind, 'gary');
  assert.ok(events.some((e) => e.type === 'tetherLatch' && e.kind === 'gary'));
  assert.equal(sim.world.constraints.length, 0, 'Halo Tether must use pure spring-pendulum physics, never Matter.Constraint');

  // Pre-placed armed anchor far ahead catches Gary once he walks into latchRadius.
  const sim2 = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 100 });
  runTicks(sim2, 5);
  const pre = sim2.powers.summonTether(430, sim2.terrain.heightAt(430) - 130);
  assert.ok(pre);
  runTicks(sim2, 10);
  assert.equal(pre.phase, 'armed', 'out-of-range anchor should wait in armed phase');
  const catchEv = runTicks(sim2, 120);
  assert.ok(catchEv.some((e) => e.type === 'tetherLatch' && e.kind === 'gary'), 'pre-placed anchor should catch Gary as he enters range');

  // When Gary is out of range, Priority 2 latches onto the nearest moveable hazard (Bear).
  const sim3 = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: -200 });
  runTicks(sim3, 5);
  const bear = sim3.hazardsOf(Bear)[0];
  const hazAnchor = sim3.powers.summonTether(bear.x, bear.body.position.y - 90);
  assert.ok(hazAnchor);
  const hazEv = runTicks(sim3, 15);
  assert.equal(hazAnchor.phase, 'latched');
  assert.equal(hazAnchor.targetKind, 'hazard');
  assert.equal(hazAnchor.targetHazardId, bear.id);
  assert.ok(hazEv.some((e) => e.type === 'tetherLatch' && e.kind === 'hazard'));
});

test('Halo Tether performs a forward pendulum swing and auto-releases at the uphill apex with landing grace', () => {
  const gorgeLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1500 },
      { x: -400, y: 1800 },
      { x: 260, y: 1800 },
      { x: 260, y: 2180 },
      { x: 560, y: 2180 },
      { x: 560, y: 1800 },
      { x: 2400, y: 1800 },
      { x: 2400, y: 1500 },
    ],
  });
  const sim = new Sim({ level: gorgeLevel, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 180 });
  // Let Gary finish his respawn pause and step toward the gorge rim before swinging across.
  runTicks(sim, 75);
  const startX = sim.gary.x;
  const anchorX = startX + 175;
  const anchorY = sim.gary.y - 135;
  sim.powers.summonTether(anchorX, anchorY);
  const events = runTicks(sim, 95);

  assert.ok(events.some((e) => e.type === 'tetherLatch' && e.kind === 'gary'));
  assert.ok(events.some((e) => e.type === 'tetherRelease'), 'should auto-release cleanly once swinging past the apex');
  assert.ok(sim.gary.x > anchorX, `swing should carry Gary forward past anchor (${sim.gary.x} > ${anchorX})`);
  assert.equal(sim.gary.alive, true, 'clean apex release with landing grace should keep Gary alive');
});

test('Slingshot (Tether + forward Gust) dissolves tether, surges forward, awards Faith & Sprint Zeal', () => {
  const sim = new Sim({ level: makeTestLevel(), mode: 'sprint', loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
  runTicks(sim, 10);
  const anchor = sim.powers.summonTether(sim.gary.x + 80, sim.gary.y - 140);
  assert.ok(anchor);
  runTicks(sim, 12);
  assert.equal(anchor.phase, 'latched');

  const preVx = sim.gary.body.velocity.x;
  const preZeal = sim.zeal;
  sim.powers.gust(sim.gary.x - 40, sim.gary.y + 10, sim.gary.x + 150, sim.gary.y - 40);
  const ev = runTicks(sim, 2);

  assert.equal(anchor.phase, 'dissolve', 'Slingshot must immediately dissolve the active tether');
  assert.ok(sim.gary.body.velocity.x > preVx + 4, 'Slingshot should add strong forward velocity');
  assert.ok(sim.zeal > preZeal, 'Slingshot should award Zeal in Sunset Sprint');
  assert.ok(ev.some((e) => e.type === 'synergy' && e.kind === 'slingshot'));
  assert.ok(ev.some((e) => e.type === 'tetherSlingshot'));
});

test('Trapeze triggers in both directions (Nimbus -> Tether and Tether -> Nimbus)', () => {
  // Direction 1: Nimbus bounce -> Halo Tether latch
  const sim1 = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'tether'], seed: SEED, startX: 200 });
  runTicks(sim1, 10);
  sim1.powers.summonNimbus(sim1.gary.x + 18, sim1.gary.y + 8);
  const bounceEv = runTicks(sim1, 25);
  assert.ok(bounceEv.some((e) => e.type === 'nimbusBounce' && e.kind === 'gary'));

  sim1.powers.summonTether(sim1.gary.x + 70, sim1.gary.y - 90);
  const latchEv = runTicks(sim1, 15);
  assert.ok(latchEv.some((e) => e.type === 'synergy' && e.kind === 'trapeze'), 'Nimbus -> Tether should award Trapeze');

  // Direction 2: Halo Tether latch -> Nimbus bounce
  const sim2 = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'tether'], seed: SEED, startX: 200 });
  runTicks(sim2, 10);
  const anchor = sim2.powers.summonTether(sim2.gary.x + 40, sim2.gary.y - 120);
  assert.ok(anchor);
  runTicks(sim2, 12);
  sim2.powers.dissolveTether(anchor, sim2.now);
  sim2.powers.summonNimbus(sim2.gary.x + 15, sim2.gary.y + 22);
  const ev2 = runTicks(sim2, 45);
  assert.ok(ev2.some((e) => e.type === 'synergy' && e.kind === 'trapeze'), 'Tether -> Nimbus should award Trapeze');
});

test('Wrecking Ball triggers when a tethered boulder or magma bomb smashes another hazard', () => {
  const level = makeTestLevel({ bears: [{ minX: 520, maxX: 560, y: 1760 }] });
  const sim = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 0 });
  runTicks(sim, 10);

  const bear = sim.hazardsOf(Bear)[0];
  const rock = new RollingBoulder(sim, bear.x - 95, bear.body.position.y - 20, 24, false);
  Matter.Body.setVelocity(rock.body, { x: 4.5, y: 0 });
  sim.addHazard(rock);

  // Tether the rock ahead toward the bear so it swings right into the bear.
  sim.powers.summonTether(rock.x + 35, rock.body.position.y - 110);
  const events = runTicks(sim, 60);

  assert.ok(events.some((e) => e.type === 'tetherLatch' && e.kind === 'hazard'));
  assert.ok(events.some((e) => e.type === 'synergy' && e.kind === 'wreckingBall'), 'swinging tethered rock into bear should award Wrecking Ball');
  assert.equal(bear.scared(sim.now), true);

  // Also test tethered LavaBomb awards Meteor Catch immediately on latch.
  const sim2 = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 0 });
  runTicks(sim2, 5);
  const bomb = new LavaBomb(sim2, 500, 1820, -2, -2);
  sim2.addHazard(bomb);
  sim2.powers.summonTether(520, 1740);
  const ev2 = runTicks(sim2, 15);
  assert.ok(ev2.some((e) => e.type === 'synergy' && e.kind === 'meteorCatch'), 'catching an airborne LavaBomb with Tether should award Meteor Catch');
});

test('Halo Tether awards Clutch Yoink on fast falls and blames player if swung fatally into terrain', () => {
  // Clutch Yoink while falling fast above a lava pit.
  const level = makeTestLevel({
    lavaPits: [{ x1: 300, x2: 520, surfaceY: 1960, bottomY: 2080 }],
  });
  const sim = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 400 });
  Matter.Body.setPosition(sim.gary.body, { x: 400, y: 1930 });
  Matter.Body.setVelocity(sim.gary.body, { x: 1, y: GARY.lethalImpact * 0.9 });
  sim.gary.lastGroundAt = -1e9;
  sim.gary.lastGodTouchAt = -1e9;
  sim.powers.summonTether(430, 1790);
  const ev = runTicks(sim, 15);
  assert.ok(ev.some((e) => e.type === 'clutchSave'), 'yoinking Gary right above lava/fast-fall should award Clutch Save');
  assert.equal(sim.gary.alive, true);

  // Player-blame cliff slam: lethal impact within blameMs of tether touch -> "(That was you.)" & kind 'flung'.
  const sim2 = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
  runTicks(sim2, 10);
  sim2.powers.summonTether(sim2.gary.x + 20, sim2.gary.y - 120);
  runTicks(sim2, 10);
  // Expire landing grace and simulate slamming hard into a wall/ground while tether blame is active.
  sim2.gary.ignoreImpactUntil = 0;
  sim2.gary.prevVel = { x: 0, y: 20 };
  Matter.Body.setVelocity(sim2.gary.body, { x: 0, y: 0 });
  const deathEv = runTicks(sim2, 2).find((e) => e.type === 'death');
  assert.ok(deathEv && deathEv.type === 'death');
  assert.equal(deathEv.kind, 'flung');
  assert.ok(deathEv.cause.endsWith('(That was you.)'), `tether slam should blame player: "${deathEv.cause}"`);
});

test('TetherView renders spinning halo + elastic beam, respects Divine FX themes, and disposes cleanly', () => {
  const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
  runTicks(sim, 10);
  const parent = new THREE.Group();
  const view = new TetherView(parent);

  sim.powers.summonTether(sim.gary.x + 40, sim.gary.y - 110);
  runTicks(sim, 12);
  view.setPowerFxTheme('volcanic');
  view.update(sim.powers.tethers, sim, 1.2, 0.5);
  assert.equal(parent.children.length, 1);

  // Wait past dissolve and verify anchor object is cleanly removed.
  const anchor = sim.powers.tethers[0];
  sim.powers.dissolveTether(anchor, sim.now);
  runTicks(sim, Math.ceil((POWERS.tether.dissolveMs + 100) / (1000 / 60)));
  view.update(sim.powers.tethers, sim, 2.0, 1);
  assert.equal(parent.children.length, 0);
  view.clear();
});

test('replacing a LavaBomb-latched Halo Tether clears bomb.tethered so it still splashes on landing', () => {
  const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 0 });
  runTicks(sim, 5);
  const bomb = new LavaBomb(sim, 500, 1740, 0, 0);
  sim.addHazard(bomb);

  // Cast first tether near the bomb and let it latch.
  sim.powers.summonTether(510, 1680);
  runTicks(sim, 15);
  assert.equal(bomb.tethered, true);

  // Cast a second tether far away (dissolves the first one immediately via maxActive = 1).
  sim.powers.summonTether(1200, 1680);
  runTicks(sim, 2);
  assert.equal(bomb.tethered, false, 'replaced tether must immediately release LavaBomb.tethered');

  // Let the released bomb fall onto terrain and confirm it splashes & removes cleanly (well before lifetimeMs).
  const ev = runTicks(sim, 90);
  assert.equal(bomb.removed, true, 'released LavaBomb should splash on terrain contact instead of rolling forever');
  assert.equal(ev.filter((e) => e.type === 'lavaSplash').length, 1);
});

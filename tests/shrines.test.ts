// Shrines: save Gary from something that would have killed him and he builds a shrine to whatever he
// thinks saved him. It becomes the checkpoint. Clean, early saves count too, not just last-second ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SimEvent } from '../src/sim/sim';
import { LINES, SHRINE_NAMES } from '../src/sim/lines';
import { mountain, run, ticks } from './helpers';
import { Bear } from '../src/sim/hazards';

const shrineBuilt = (_s: unknown, e: SimEvent[]) => e.some((x) => x.type === 'shrine');

test('scaring the bear off while Gary charges at it earns a shrine', () => {
  const sim = mountain(1700);
  run(sim, 8, (s) => s.gary.state === 'obsess');
  ticks(sim, 15); // he's running at it now
  const bear = sim.hazardsOf(Bear)[0];
  const y = bear.body.position.y;
  sim.powers.gust(bear.x - 60, y, bear.x + 200, y);
  assert.ok(bear.scared(sim.now));
  const events = run(sim, 8, shrineBuilt);
  const shrine = events.find((e) => e.type === 'shrine');
  assert.ok(shrine, 'expected a shrine');
  assert.equal(shrine.power, 'gust');
  assert.ok(sim.gary.alive);
});

test('gusting Gary over the chasm before he jumps in earns a shrine on the far side', () => {
  const sim = mountain(2500);
  const c = sim.level.chasms[0];
  run(sim, 10, (s) => s.gary.state === 'obsess' && s.gary.x > c.x1 + 30);
  const g = sim.gary;
  assert.ok(g.y < c.topY, 'he should still be up on the bridge');
  sim.powers.gust(g.x - 50, g.y + 20, g.x + 200, g.y - 140);
  const events = run(sim, 10, shrineBuilt);
  assert.ok(
    events.some((e) => e.type === 'shrine'),
    `expected a shrine (he ${g.alive ? 'is at x = ' + g.x.toFixed(0) : 'died: ' + g.deathCause})`,
  );
  assert.ok(sim.checkpoint.x > c.x2, 'checkpoint should be past the chasm');
});

test('stopping a rolling boulder with a pillar before it reaches him earns a shrine', () => {
  const sim = mountain(3100);
  // He spots it ("?"): the boulder is coming fast, so act now rather than wait for him to charge.
  run(sim, 15, (s) => s.gary.target?.kind === 'boulder');
  const g = sim.gary;
  assert.ok(g.target, 'he should have spotted a boulder');
  // A wall between them.
  const wx = g.x + 70;
  sim.powers.raiseEarth(wx, sim.terrain.heightAt(wx) - 120);
  const events = run(sim, 8, shrineBuilt);
  assert.ok(
    events.some((e) => e.type === 'shrine'),
    `expected a shrine (he ${g.alive ? 'is alive' : 'died: ' + g.deathCause})`,
  );
  const shrine = events.find((e) => e.type === 'shrine')!;
  assert.equal(shrine.power, 'earth');
  assert.ok(SHRINE_NAMES.earth.includes(shrine.to), shrine.to);
  assert.equal(g.state, 'pray');
});

test('a boulder save near an existing shrine earns thanks without stopping to pray', () => {
  const sim = mountain(3100);
  run(sim, 15, (s) => s.gary.target?.kind === 'boulder');
  const g = sim.gary;
  assert.equal(g.target?.kind, 'boulder');
  const x = g.x + 70;
  const y = sim.terrain.heightAt(x);
  sim.shrines.push({ x, y, to: SHRINE_NAMES.earth[0], power: 'earth' });
  const checkpoint = { ...sim.checkpoint };

  sim.powers.raiseEarth(x, y - 120);
  const events = run(sim, 8, (s) => s.miracles > 0);

  assert.equal(sim.miracles, 1);
  assert.equal(g.state, 'wander');
  assert.ok(LINES.miracleAgain.includes(g.speech.text));
  assert.equal(sim.shrines.length, 1);
  assert.ok(!events.some((e) => e.type === 'shrine'));
  assert.deepEqual(sim.checkpoint, checkpoint);
});

test('using a power when he is in no danger earns nothing', () => {
  const sim = mountain(300);
  ticks(sim, 30);
  sim.powers.raiseEarth(sim.gary.x + 250, sim.gary.y - 80);
  sim.powers.gust(sim.gary.x - 40, sim.gary.y, sim.gary.x + 40, sim.gary.y);
  const events = run(sim, 6, shrineBuilt);
  assert.ok(!events.some((e) => e.type === 'shrine'));
});

test('shrines are never planted inside a pond or chasm when Gary stands just before the edge', () => {
  const sim = mountain(700);
  const pond = sim.level.ponds[0];
  // Put Gary 25 px before pond.x1: his own feet are outside coversGround (x1 - 20),
  // but g.x + 30 (where the shrine plants) falls inside the pond.
  const standX = pond.x1 - 25;
  const groundY = sim.terrain.heightAt(standX) - 20;
  sim.gary.respawn(standX, groundY, sim.now);
  sim.gary.lastGroundAt = sim.now;
  const safe = (sim as unknown as { onNaturalGround(now: number): boolean }).onNaturalGround(sim.now);
  assert.equal(safe, false, 'onNaturalGround should reject standing where g.x + 30 lands inside a pond');

  const chasm = sim.level.chasms[0];
  const chasmStandX = chasm.x1 - 25;
  sim.gary.respawn(chasmStandX, sim.terrain.heightAt(chasmStandX) - 20, sim.now);
  sim.gary.lastGroundAt = sim.now;
  const chasmSafe = (sim as unknown as { onNaturalGround(now: number): boolean }).onNaturalGround(sim.now);
  assert.equal(chasmSafe, false, 'onNaturalGround should reject standing where g.x + 30 lands inside a chasm');
});

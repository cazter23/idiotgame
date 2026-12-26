// The storm cloud over the summit ridge: he reaches up for the sparkles, and it strikes the tallest thing under it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { STORM } from '../src/sim/config';
import { CAUSES } from '../src/sim/lines';
import { StormCloud, RollingBoulder } from '../src/sim/hazards';
import type { Sim, SimEvent } from '../src/sim/sim';
import { mountain, run, runUntilDeath } from './helpers';

/** Just below the ridge, after the boulder slope. */
const RIDGE = 4380;

function storm(sim: Sim) {
  return sim.hazardsOf(StormCloud)[0];
}

/** Run until he's standing under the cloud reaching up (and it has started charging). */
function untilUnder(sim: Sim) {
  const s = storm(sim);
  run(sim, 10, () => s.charge > 0);
  assert.ok(s.charge > 0, 'he should end up under the cloud, reaching up');
}

function raisePillar(sim: Sim, x: number, height: number) {
  sim.powers.energy = 100;
  sim.powers.raiseEarth(x, sim.terrain.heightAt(x) - height);
}

const lightning = (events: SimEvent[]) => events.filter((e) => e.type === 'lightning');

test('left alone, Gary reaches for the sparkles in the storm cloud and gets zapped', () => {
  const sim = mountain(RIDGE);
  const death = runUntilDeath(sim, 15);
  assert.equal(death?.kind, 'zapped');
  assert.ok(CAUSES.zapped.includes(death!.cause), death!.cause);
});

test('a pillar beside him, taller than his hands, takes the bolt instead, and he walks on to the sun', () => {
  const sim = mountain(RIDGE);
  untilUnder(sim);
  raisePillar(sim, storm(sim).x + 60, 130);
  const events = run(sim, 20, (s) => s.won || s.deaths > 0);
  assert.equal(sim.deaths, 0, 'the lightning rod should have saved him');
  assert.ok(sim.won, 'he should make it to the sun');
  const bolts = lightning(events);
  assert.equal(bolts.length, 1);
  assert.equal((bolts[0] as Extract<SimEvent, { type: 'lightning' }>).hitGary, false);
  assert.ok(events.some((e) => e.type === 'shrine'), 'a save like that earns a shrine');
});

test('a pillar shorter than his raised hands is no lightning rod', () => {
  const sim = mountain(RIDGE);
  untilUnder(sim);
  raisePillar(sim, storm(sim).x + 60, 30); // the shortest pillar you can raise
  const death = runUntilDeath(sim, 10);
  assert.equal(death?.kind, 'zapped');
});

test('lifted up on a pillar under the cloud, he is the tallest thing around: zapped, and that was you', () => {
  const sim = mountain(RIDGE);
  untilUnder(sim);
  raisePillar(sim, sim.gary.x, 120);
  const death = runUntilDeath(sim, 10);
  assert.equal(death?.kind, 'zapped');
  assert.ok(CAUSES.yours.zapped.includes(death!.cause), death!.cause);
});

test('a strong gust through the cloud blows it apart; he loses interest and walks on to the sun', () => {
  const sim = mountain(RIDGE);
  untilUnder(sim);
  const c = storm(sim).centre;
  sim.powers.energy = 100;
  sim.powers.gust(c.x - 60, c.y, c.x + 240, c.y);
  assert.ok(storm(sim).scattered(sim.now), 'the cloud should be blown apart');
  const events = run(sim, 20, (s) => s.won || s.deaths > 0);
  assert.equal(sim.deaths, 0);
  assert.ok(sim.won);
  assert.equal(lightning(events).length, 0);
});

test('a gust down at Gary only buys time: the cloud starts charging again when he gets back under it', () => {
  const sim = mountain(RIDGE);
  untilUnder(sim);
  sim.powers.energy = 100;
  sim.powers.gust(sim.gary.x + 40, sim.gary.y, sim.gary.x - 160, sim.gary.y - 40);
  assert.ok(!storm(sim).scattered(sim.now), 'the cloud is far above the gust');
  let reset = false;
  run(sim, 2, (s) => (reset = storm(s).charge === 0));
  assert.ok(reset, 'blown out from under it, the charge starts over');
  const death = runUntilDeath(sim, 15);
  assert.equal(death?.kind, 'zapped');
});

test('after he dies, the storm starts over for the next try', () => {
  const sim = mountain(RIDGE);
  runUntilDeath(sim, 15);
  run(sim, 4, (s) => s.gary.alive);
  const s = storm(sim);
  assert.equal(s.charge, 0);
  assert.ok(s.alluring(sim.now), 'it should be sparkly again (no leftover calm after a bolt)');
  assert.ok(STORM.rechargeMs > 0);
});

test('when a boulder absorbs the lightning bolt, the message says boulder instead of pillar', () => {
  for (const [godMade, expected] of [
    [true, 'The lightning hit your boulder instead.'],
    [false, 'The lightning hit a boulder instead.'],
  ] as const) {
    const sim = mountain(RIDGE);
    untilUnder(sim);
    const s = storm(sim);
    run(sim, 5, () => s.charge > 0.7);
    const bx = s.x + 50;
    const by = sim.terrain.heightAt(bx) - 100;
    const rock = new RollingBoulder(sim, bx, by, 30, godMade);
    Matter.Body.setStatic(rock.body, true);
    sim.addHazard(rock);
    const events = run(sim, 5, (_s, e) => e.some((x) => x.type === 'lightning'));
    const bolts = lightning(events);
    assert.equal(bolts.length, 1);
    assert.equal((bolts[0] as Extract<SimEvent, { type: 'lightning' }>).hitGary, false);
    const msg = events.find((e) => e.type === 'message' && e.text.includes('lightning hit'));
    assert.ok(msg && msg.type === 'message', 'expected lightning rod message');
    assert.equal(msg.text, expected);
  }
});

test('recommendedRodHeight clears Gary raised hands and pillar strike emits hazardCounter', () => {
  const sim = mountain(RIDGE);
  const s = storm(sim);
  const rodX = s.def.rodHintX ?? s.x + 65;
  const h = s.recommendedRodHeight(rodX);
  assert.ok(h >= 120 && h <= 180, `expected practical rod height, got ${h}`);
  untilUnder(sim);
  sim.powers.raiseEarth(rodX, sim.terrain.heightAt(rodX) - h);
  const events = run(sim, 5, (_s, e) => e.some((x) => x.type === 'lightning'));
  const bolts = lightning(events);
  assert.equal(bolts.length, 1);
  assert.equal((bolts[0] as Extract<SimEvent, { type: 'lightning' }>).hitGary, false);
  assert.ok(
    events.some((e) => e.type === 'hazardCounter' && e.hazard === 'storm' && e.power === 'earth' && e.outcome === 'rod'),
    'expected semantic hazardCounter(storm, earth, rod)',
  );
  assert.equal(sim.gary.alive, true);
});

// Cross-power and hazard-on-hazard synergies, tested in isolation on the synthetic flat test hill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { BEAR, ENERGY, POWERS, SKILL, SYNERGY } from '../src/sim/config';
import { Bear, Beehive, Goat, RollingBoulder } from '../src/sim/hazards';
import type { SimEvent } from '../src/sim/sim';
import { Sim } from '../src/sim/sim';
import { resolveGaryPillarContact, type SynergyContext } from '../src/sim/synergies';
import { SEED, makeTestLevel, run, ticks } from './helpers';

const synergy = (events: SimEvent[], kind: Extract<SimEvent, { type: 'synergy' }>['kind']) =>
  events.find((e): e is Extract<SimEvent, { type: 'synergy' }> => e.type === 'synergy' && e.kind === kind);

test('Bullseye: a sky boulder intercepting a rolling boulder refunds Faith and widens the shockwave to scare a bear beyond normal reach', () => {
  const level = makeTestLevel({ bears: [{ minX: 650, maxX: 650, y: 1778 }] });
  const sim = new Sim({ level, seed: SEED });
  const [bear] = sim.hazardsOf(Bear);
  const hitX = 400;
  const ground = sim.terrain.heightAt(hitX);
  const rolling = new RollingBoulder(sim, hitX, ground - 24, 24, false);
  const god = new RollingBoulder(sim, hitX + 4, ground - 24 - 70, 26, true);
  Matter.Body.setVelocity(god.body, { x: 0, y: 12 });
  sim.addHazard(rolling);
  sim.addHazard(god);
  sim.powers.energy = 50;

  const events = run(sim, 1.5, (_s, ev) => synergy(ev, 'bullseye') !== undefined);
  const payout = synergy(events, 'bullseye');
  assert.ok(payout, 'expected a Bullseye synergy payout');
  assert.equal(payout.refund, SYNERGY.bullseyeRefund);
  assert.ok(events.some((e) => e.type === 'message' && e.text.startsWith('Bullseye!')), 'expected Bullseye callout');
  assert.ok(sim.powers.energy >= 50 + SYNERGY.bullseyeRefund - 1, 'refund should land on the Faith bar');
  const distance = Math.hypot(bear.x - hitX, bear.body.position.y - (ground - 24));
  assert.ok(distance > BEAR.shockRadius, `bear at ${distance.toFixed(0)} px should be outside normal shock radius`);
  assert.ok(distance <= BEAR.shockRadius + SYNERGY.bullseyeShockBonus, 'bear should be inside the bonus shock radius');
  assert.equal(bear.scared(sim.now), true, 'the widened shockwave should spook the bear');
});

test('Bullseye: a falling sky boulder clipping a hanging beehive awards Bullseye when no creature is in sabotage range', () => {
  const level = makeTestLevel({ beehives: [{ x: 500 }] });
  const sim = new Sim({ level, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);
  ticks(sim, 10);
  sim.powers.energy = 60;
  sim.powers.dropBoulder(hive.x);

  const events = run(sim, 2, (_s, ev) => synergy(ev, 'bullseye') !== undefined);
  assert.ok(synergy(events, 'bullseye'), 'expected mid-air hive clip to award Bullseye');
  assert.ok(!synergy(events, 'beeSabotage'), 'no creature is near, so sabotage should not trigger');
  assert.equal(hive.state, 'knocked');
  assert.ok(events.some((e) => e.type === 'message' && e.text.startsWith('Bullseye!')), 'expected Bullseye callout');
});

test('Lightning Rod: storm lightning electrifies a tall pillar, zaps a nearby bear once, bumps Gary non-lethally, and sinks after expiry', () => {
  const level = makeTestLevel({
    storms: [{ x: 400 }],
    bears: [{ minX: 540, maxX: 540, y: 1778 }],
  });
  const sim = new Sim({ level, startX: 390, seed: SEED });
  const [bear] = sim.hazardsOf(Bear);
  sim.powers.energy = ENERGY.max;
  const pillarX = 460;
  sim.powers.raiseEarth(pillarX, sim.terrain.heightAt(pillarX) - 130);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);

  const boltEvents = run(sim, 6, (_s, ev) => ev.some((e) => e.type === 'lightning'));
  assert.ok(boltEvents.some((e) => e.type === 'lightning' && !e.hitGary), 'the tall pillar should take the bolt');
  assert.equal(sim.gary.alive, true);
  const strikeAt = sim.now;
  assert.equal(pillar.phase, 'hold', 'an electrified pillar keeps standing instead of shattering');
  assert.ok(pillar.electrifiedUntil !== undefined && pillar.electrifiedUntil > strikeAt, 'pillar should be electrified');

  sim.powers.energy = 10;
  const zapEvents = run(sim, 0.15, (_s, ev) => synergy(ev, 'lightningRod') !== undefined);
  const payout = synergy(zapEvents, 'lightningRod');
  assert.ok(payout, 'expected nearby bear to earn Lightning Rod Faith');
  assert.equal(payout.refund, SYNERGY.lightningRodRefund);
  assert.equal(bear.scared(sim.now), true, 'electrified pillar should spook the bear');
  assert.ok(sim.powers.energy >= 10 + SYNERGY.lightningRodRefund, 'refund should land on the Faith bar');
  const extra = run(sim, 0.3);
  assert.ok(!synergy(extra, 'lightningRod'), 'the same creature should only pay out once per pillar');

  const g = sim.gary;
  let shocked = false;
  const bumpEvents = run(sim, 3, (s, ev) => {
    if (ev.some((e) => e.type === 'garyCue' && e.kind === 'dazed')) shocked = true;
    return shocked || !s.gary.alive;
  });
  assert.ok(shocked, 'Gary should get a mild shock when bumping the electrified pillar');
  assert.ok(bumpEvents.some((e) => e.type === 'garyCue' && e.kind === 'dazed'));
  assert.equal(g.alive, true, 'shocking bump must never kill Gary');
  assert.ok(g.body.velocity.x < 0, `shock should push Gary away from the pillar (vx=${g.body.velocity.x.toFixed(2)})`);
  run(sim, 0.8);
  assert.equal(g.alive, true, 'Gary must still be alive after the slapstick shock');
  assert.equal(pillar.phase, 'hold', 'pillar stays standing for the full charge duration');

  const waitTo = strikeAt + SYNERGY.electrifiedMs - 100;
  run(sim, Math.max(0, (waitTo - sim.now) / 1000));
  assert.equal(pillar.phase, 'hold', 'electrified pillar should outlast its normal hold timer');
  run(sim, 0.4);
  assert.equal(pillar.phase, 'sink', 'pillar starts sinking once the charge expires');
  assert.equal(pillar.electrifiedUntil, undefined);
});

test('Lightning Rod: an electrified pillar zaps a nearby goat once, and an electrified bonk leaves the pillar standing', () => {
  const level = makeTestLevel({
    storms: [{ x: 400 }],
    goats: [{ x: 540, minX: 540, maxX: 540 }],
  });
  const sim = new Sim({ level, startX: 390, seed: SEED });
  const [goat] = sim.hazardsOf(Goat);
  goat.cooldownUntil = 1e9; // guard its post instead of charging away from the storm setup
  sim.powers.energy = ENERGY.max;
  const pillarX = 460;
  sim.powers.raiseEarth(pillarX, sim.terrain.heightAt(pillarX) - 130);
  run(sim, 6, (_s, ev) => ev.some((e) => e.type === 'lightning'));
  sim.powers.energy = 10;

  const events = run(sim, 0.25, (_s, ev) => synergy(ev, 'lightningRod') !== undefined);
  assert.ok(synergy(events, 'lightningRod'), 'expected nearby goat to earn Lightning Rod Faith');
  assert.equal(goat.dazed(sim.now), true, 'electrified pillar should daze the goat');
  assert.ok(sim.powers.energy >= 10 + SYNERGY.lightningRodRefund, 'refund should land on the Faith bar');
  const extra = run(sim, 0.4);
  assert.ok(!synergy(extra, 'lightningRod'), 'the same goat should only pay out once per pillar');

  const sim2 = new Sim({ level: makeTestLevel({ goats: [{ x: 540, minX: 540, maxX: 540 }] }), startX: 200, seed: SEED });
  const [goat2] = sim2.hazardsOf(Goat);
  sim2.powers.energy = ENERGY.max;
  const ax = 460;
  sim2.powers.raiseEarth(ax, sim2.terrain.heightAt(ax) - 130);
  const p2 = sim2.powers.pillars[0];
  assert.ok(p2);
  run(sim2, 1.2, () => p2.phase === 'hold');
  sim2.powers.electrifyPillar(p2.body, SYNERGY.electrifiedMs);
  Matter.Body.setPosition(goat2.body, {
    x: ax + POWERS.earth.width / 2 + 28 - 2,
    y: sim2.terrain.heightAt(ax) - 19 - 2,
  });
  goat2.state = 'charge';
  goat2.stateAt = sim2.now;
  goat2.chargeDir = -1;
  sim2.powers.energy = 10;
  sim2.drainEvents();

  const handled = goat2.contact(goat2.body, p2.body);
  const bonkEvents = sim2.drainEvents();
  assert.equal(handled, true, 'charging goat contact with the electrified pillar should be handled');
  assert.equal(goat2.dazed(sim2.now), true, 'the goat should be zapped dizzy by the bonk');
  assert.ok(synergy(bonkEvents, 'lightningRod'), 'the electrified bonk should award Lightning Rod Faith');
  assert.equal(p2.phase, 'hold', 'electrified bonk must not sink the pillar');
  assert.ok(p2.electrifiedUntil !== undefined && p2.electrifiedUntil > sim2.now, 'pillar stays charged after the bonk');
});

test('Bee Sabotage: knocking a hanging hive down near a bear spooks it, awards Faith, and never panics Gary', () => {
  const level = makeTestLevel({
    beehives: [{ x: 400 }],
    bears: [{ minX: 520, maxX: 520, y: 1778 }],
  });
  const sim = new Sim({ level, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);
  const [bear] = sim.hazardsOf(Bear);
  ticks(sim, 10);
  sim.powers.energy = 50;
  sim.powers.dropBoulder(hive.x);
  let panicked = false;

  const events = run(sim, 2, (s, ev) => {
    if (s.gary.panicking) panicked = true;
    return synergy(ev, 'beeSabotage') !== undefined;
  });
  const payout = synergy(events, 'beeSabotage');
  assert.ok(payout, 'expected falling hive near bear to trigger Bee Sabotage');
  assert.equal(payout.refund, SYNERGY.beeSabotageRefund);
  assert.equal(hive.state, 'sabotage');
  assert.equal(bear.scared(sim.now), true, 'the bear should be spooked');
  assert.equal(sim.gary.panicking, false, 'Bee Sabotage must not panic Gary');
  assert.equal(panicked, false, 'Gary should never panic during this sabotage');
  assert.ok(!synergy(events, 'bullseye'), 'sabotage takes precedence over a Bullseye payout');
  assert.ok(events.some((e) => e.type === 'message' && e.text.startsWith('Bee Sabotage!')), 'expected sabotage callout');

  run(sim, SYNERGY.beeSabotageDurationMs / 1000 + 0.2);
  assert.equal(hive.state, 'scattered', 'sabotage cloud should disperse when the timer ends');
});

test('Bee Sabotage: gusting an active bee swarm toward a goat redirects the swarm, calms Gary, dazes the goat, and awards Faith', () => {
  const level = makeTestLevel({
    beehives: [{ x: 400 }],
    goats: [{ x: 700, minX: 700, maxX: 700 }],
  });
  const sim = new Sim({ level, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);
  const [goat] = sim.hazardsOf(Goat);
  run(sim, 12, () => hive.state === 'swarm');
  assert.equal(hive.state, 'swarm');
  ticks(sim, 10);
  assert.equal(sim.gary.panicking, true);

  const dx = goat.x - hive.swarmX;
  const dy = goat.lurePoint().y - hive.swarmY;
  const len = Math.hypot(dx, dy);
  assert.ok(len <= SYNERGY.swarmRedirectRange, `goat should be in redirect range (was ${len.toFixed(0)} px)`);
  sim.powers.energy = 100;
  sim.drainEvents();
  sim.powers.gust(hive.swarmX, hive.swarmY, hive.swarmX + (dx / len) * 120, hive.swarmY + (dy / len) * 120);

  assert.equal(hive.state, 'sabotage', 'aligned gust should redirect the swarm into sabotage');
  assert.equal(goat.dazed(sim.now), true, 'redirected bees should daze the goat');
  assert.equal(sim.gary.panicking, false, 'redirecting the bees should calm Gary');
  const events = sim.drainEvents();
  const payout = synergy(events, 'beeSabotage');
  assert.ok(payout, 'expected Bee Sabotage synergy payout');
  assert.equal(payout.refund, SYNERGY.beeSabotageRefund);
  assert.ok(events.some((e) => e.type === 'hazardCue' && e.kind === 'goatDaze'), 'expected goat daze cue');
  assert.ok(events.some((e) => e.type === 'message' && e.text.startsWith('Bee Sabotage!')), 'expected sabotage callout');
});

test('Boulder Ricochet: a rolling boulder hitting a rising pillar launches uphill, leaves the pillar intact, and awards Faith', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const pillarX = 420;
  sim.powers.energy = ENERGY.max;
  sim.powers.raiseEarth(pillarX, sim.terrain.heightAt(pillarX) - 220);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  run(sim, 1, () => pillar.phase === 'rise' && pillar.h >= 40);
  assert.equal(pillar.phase, 'rise');

  const r = 24;
  const x = pillar.x + POWERS.earth.width / 2 + r + 4;
  const b = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - r, r, false);
  Matter.Body.setVelocity(b.body, { x: -6, y: 0 });
  sim.addHazard(b);
  sim.powers.energy = 20;
  const events = run(sim, 0.5, (_s, ev) => synergy(ev, 'ricochet') !== undefined);

  const payout = synergy(events, 'ricochet');
  assert.ok(payout, 'expected Boulder Ricochet payout');
  assert.equal(payout.refund, SYNERGY.ricochetRefund);
  assert.ok(b.body.velocity.x > 0, `expected uphill launch (vx=${b.body.velocity.x.toFixed(2)})`);
  assert.ok(b.body.velocity.y < 0, `expected upward launch (vy=${b.body.velocity.y.toFixed(2)})`);
  assert.equal(b.removed, false, 'ricochet should not smash the boulder');
  assert.notEqual(pillar.phase, 'sink', 'ricochet should not sink the rising pillar');
  assert.ok(sim.powers.pillars.includes(pillar), 'pillar should still be standing');
  assert.ok(sim.powers.energy >= 20 + SYNERGY.ricochetRefund - 1, 'refund should land on the Faith bar');
  assert.ok(!events.some((e) => e.type === 'boulderSmash'), 'no smash should happen on a ricochet');
  assert.ok(events.some((e) => e.type === 'message' && e.text.startsWith('Boulder Ricochet!')), 'expected ricochet callout');
});

test('Boulder Ricochet: a rolling boulder slamming into an already-held pillar still smashes and sinks it', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const pillarX = 420;
  sim.powers.energy = ENERGY.max;
  sim.powers.raiseEarth(pillarX, sim.terrain.heightAt(pillarX) - 160);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  run(sim, 1.5, () => pillar.phase === 'hold');
  assert.equal(pillar.phase, 'hold');

  const r = 24;
  const x = pillar.x + POWERS.earth.width / 2 + r + 4;
  const b = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - r, r, false);
  Matter.Body.setVelocity(b.body, { x: -6, y: 0 });
  sim.addHazard(b);
  const events = run(sim, 0.5, (_s, ev) => ev.some((e) => e.type === 'boulderSmash'));
  assert.ok(events.some((e) => e.type === 'boulderSmash'), 'held pillar should smash the boulder');
  assert.equal(pillar.phase, 'sink', 'held pillar should sink after stopping a boulder');
  assert.equal(b.removed, true);
});

test('Pond Splash Chain: a sky boulder splash chains to a bear, goat, and active bee swarm and awards Faith', () => {
  const level = makeTestLevel({
    ponds: [{ x1: 400, x2: 560, surfaceY: 1800, bottomY: 1880 }],
    bears: [{ minX: 700, maxX: 700, y: 1778 }],
    goats: [{ x: 780, minX: 780, maxX: 780 }],
    beehives: [{ x: 450 }],
  });
  const sim = new Sim({ level, seed: SEED });
  const [bear] = sim.hazardsOf(Bear);
  const [goat] = sim.hazardsOf(Goat);
  const [hive] = sim.hazardsOf(Beehive);
  hive.state = 'swarm';
  hive.swarmX = 450;
  hive.swarmY = 1700;
  sim.powers.energy = 50;
  sim.powers.dropBoulder(480);

  const events = run(sim, 3, (_s, ev) => synergy(ev, 'pondSplash') !== undefined);
  const payout = synergy(events, 'pondSplash');
  assert.ok(payout, 'expected Pond Splash Chain payout');
  assert.equal(payout.refund, SYNERGY.pondSplashRefund);
  assert.ok(events.some((e) => e.type === 'beeSwarm' && e.kind === 'scatter'), 'active swarm should be scattered');
  assert.equal(hive.state, 'scattered');
  assert.equal(sim.gary.panicking, false, 'splash scattering the swarm should calm Gary');
  assert.equal(bear.scared(sim.now), true, 'splash chain should spook the bear');
  assert.equal(goat.dazed(sim.now), true, 'splash chain should daze the goat');
  assert.ok(events.some((e) => e.type === 'message' && e.text.startsWith('Big Splash!')), 'expected Big Splash callout');
});

test('Pond Splash Chain: splashing an empty pond gives no synergy refund and keeps the ordinary splash message', () => {
  const level = makeTestLevel({
    ponds: [{ x1: 400, x2: 560, surfaceY: 1800, bottomY: 1880 }],
  });
  const sim = new Sim({ level, seed: SEED });
  ticks(sim, 5);
  sim.powers.energy = 50;
  sim.powers.dropBoulder(480);
  const events = run(sim, 3, (_s, ev) => ev.some((e) => e.type === 'message' && e.text.includes('Splash')));

  assert.ok(!synergy(events, 'pondSplash'), 'empty pond should not award a synergy refund');
  assert.ok(events.some((e) => e.type === 'message' && e.text === 'Splash! The fish have left the pond.'));
});

test('Electrified pillars discharge when forced to sink early, and Bullseye ignores already-landed god boulders', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  sim.powers.energy = ENERGY.max;
  sim.powers.raiseEarth(420, sim.terrain.heightAt(420) - 140);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  run(sim, 1.2, () => pillar.phase === 'hold');
  sim.powers.electrifyPillar(pillar.body, SYNERGY.electrifiedMs);
  assert.equal(sim.powers.isElectrifiedPillar(pillar.body, sim.now), true);
  sim.powers.sinkPillar(pillar.body);
  assert.equal(pillar.phase, 'sink');
  assert.equal(pillar.electrifiedUntil, undefined);
  assert.equal(sim.powers.isElectrifiedPillar(pillar.body, sim.now), false);

  const ground = sim.terrain.heightAt(600);
  const god = new RollingBoulder(sim, 600, ground - 26, 26, true);
  sim.addHazard(god);
  god.land(); // already on the ground
  const rolling = new RollingBoulder(sim, 650, ground - 24, 24, false);
  Matter.Body.setVelocity(rolling.body, { x: -10, y: 0 });
  sim.addHazard(rolling);
  sim.drainEvents();
  const events = run(sim, 0.4, (_s, ev) => ev.some((e) => e.type === 'boulderSmash'));
  assert.ok(!synergy(events, 'bullseye'), 'already-landed god boulder should not award a mid-air Bullseye');
});


test('Sunset Sprint pays synergyZealBonus on cross-power and hazard synergies while Casual stays untouched', () => {
  const bonus = SYNERGY.synergyZealBonus;
  assert.ok(bonus > 0, 'expected a positive Sprint synergy Zeal bonus');
  assert.equal(POWERS.earth.cost, 26);
  assert.equal(POWERS.earth.windupMs, 280);
  assert.equal(SYNERGY.bullseyeRefund, 16);
  assert.equal(SYNERGY.lightningRodRefund, 14);
  assert.equal(SYNERGY.beeSabotageRefund, 15);
  assert.equal(SYNERGY.ricochetRefund, 14);
  assert.equal(SYNERGY.pondSplashRefund, 14);

  const spyZeal = (sim: Sim) => {
    const calls: number[] = [];
    const original = sim.boostZeal.bind(sim);
    sim.boostZeal = (amount: number) => {
      calls.push(amount);
      original(amount);
    };
    return calls;
  };

  // Cross-power awardSynergy site: Bullseye sky-boulder intercept.
  const makeBullseye = (mode: 'casual' | 'sprint') => {
    const level = makeTestLevel({ bears: [{ minX: 650, maxX: 650, y: 1778 }] });
    const sim = new Sim({ level, seed: SEED, mode });
    const hitX = 400;
    const ground = sim.terrain.heightAt(hitX);
    const rolling = new RollingBoulder(sim, hitX, ground - 24, 24, false);
    const god = new RollingBoulder(sim, hitX + 4, ground - 24 - 70, 26, true);
    Matter.Body.setVelocity(god.body, { x: 0, y: 12 });
    sim.addHazard(rolling);
    sim.addHazard(god);
    sim.powers.energy = 50;
    return sim;
  };

  const sprintBull = makeBullseye('sprint');
  const sprintBullZeal = spyZeal(sprintBull);
  const bullEvents = run(sprintBull, 1.5, (_s, ev) => synergy(ev, 'bullseye') !== undefined);
  assert.ok(synergy(bullEvents, 'bullseye'), 'expected Sprint Bullseye payout');
  assert.ok(
    sprintBullZeal.some((amount) => Math.abs(amount - bonus) < 1e-9),
    `expected Bullseye to boost Zeal by ${bonus}, got [${sprintBullZeal.join(', ')}]`,
  );

  const casualBull = makeBullseye('casual');
  const casualBullZeal = spyZeal(casualBull);
  const casualEvents = run(casualBull, 1.5, (_s, ev) => synergy(ev, 'bullseye') !== undefined);
  assert.ok(synergy(casualEvents, 'bullseye'), 'expected Casual Bullseye payout');
  assert.equal(casualBullZeal.length, 0, 'Casual synergies must not touch Zeal');
  assert.equal(casualBull.gary.zeal, 0);

  // Hazard synergy site: Bee Sabotage (beehive routed through awardSynergy).
  const makeSabotage = (mode: 'casual' | 'sprint') => {
    const level = makeTestLevel({
      beehives: [{ x: 400 }],
      bears: [{ minX: 520, maxX: 520, y: 1778 }],
    });
    const sim = new Sim({ level, seed: SEED, mode });
    const [hive] = sim.hazardsOf(Beehive);
    ticks(sim, 10);
    sim.powers.energy = 50;
    sim.powers.dropBoulder(hive.x);
    return sim;
  };

  const sprintSab = makeSabotage('sprint');
  const sprintSabZeal = spyZeal(sprintSab);
  const sabEvents = run(sprintSab, 2, (_s, ev) => synergy(ev, 'beeSabotage') !== undefined);
  assert.ok(synergy(sabEvents, 'beeSabotage'), 'expected Sprint Bee Sabotage payout');
  assert.ok(
    sprintSabZeal.some((amount) => Math.abs(amount - bonus) < 1e-9),
    `expected Bee Sabotage to boost Zeal by ${bonus}, got [${sprintSabZeal.join(', ')}]`,
  );

  const casualSab = makeSabotage('casual');
  const casualSabZeal = spyZeal(casualSab);
  const casualSabEvents = run(casualSab, 2, (_s, ev) => synergy(ev, 'beeSabotage') !== undefined);
  assert.ok(synergy(casualSabEvents, 'beeSabotage'), 'expected Casual Bee Sabotage payout');
  assert.equal(casualSabZeal.length, 0, 'Casual hazard synergies must not touch Zeal');
});

test('Rising Earth pillar gives Gary a grounded springboard vault with uphill boost and guard rails', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const g = sim.gary;
  sim.powers.energy = ENERGY.max;
  const pillarX = 300;
  sim.powers.raiseEarth(pillarX, sim.terrain.heightAt(pillarX) - 180);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  run(sim, 1, () => pillar.phase === 'rise');
  assert.equal(pillar.phase, 'rise');

  const synCtx = (sim as unknown as { synCtx: SynergyContext }).synCtx;
  g.facing = 1;
  g.surfBrakeGraceUntil = 0;
  g.prevVel = { x: 0, y: 0 };
  Matter.Body.setPosition(g.body, { x: pillarX, y: pillar.body.bounds.min.y - 16 });
  Matter.Body.setVelocity(g.body, { x: 1.2, y: -2.4 });
  const before = sim.now;
  resolveGaryPillarContact(synCtx, pillar.body, sim.now, true);
  const boosted = 1.2 + POWERS.earth.liftForwardBoost;
  assert.ok(
    Math.abs(g.body.velocity.x - Math.min(SKILL.surfMaxSpeed, boosted)) < 1e-6,
    `expected uphill vault boost to ${Math.min(SKILL.surfMaxSpeed, boosted)}, got ${g.body.velocity.x}`,
  );
  assert.ok(
    Math.abs(g.body.velocity.y - -POWERS.earth.liftUpVel) < 1e-6,
    `expected upward springboard pop to ${-POWERS.earth.liftUpVel}, got ${g.body.velocity.y}`,
  );
  assert.ok(g.ignoreImpactUntil >= before + POWERS.earth.liftGraceMs - 1, 'vault should extend landing grace');

  // Sustained collisionActive contact must not compound the vault impulse 60 times/sec.
  const vxAfterStart = g.body.velocity.x;
  const vyAfterStart = g.body.velocity.y;
  resolveGaryPillarContact(synCtx, pillar.body, sim.now, false);
  assert.ok(Math.abs(g.body.velocity.x - vxAfterStart) < 1e-6, 'collisionActive must not compound vault boost');
  assert.ok(Math.abs(g.body.velocity.y - vyAfterStart) < 1e-6, 'collisionActive must not re-apply springboard pop');

  // Side-wall contact on a taller rising pillar (used as a shield) must not shove Gary or vault him.
  Matter.Body.setPosition(g.body, { x: pillarX - 36, y: pillar.body.bounds.min.y + 40 });
  Matter.Body.setVelocity(g.body, { x: 1.2, y: 0 });
  resolveGaryPillarContact(synCtx, pillar.body, sim.now, true);
  assert.ok(Math.abs(g.body.velocity.x - 1.2) < 1e-6, 'side-wall contact should not receive a top-lift vault nudge');
  assert.ok(Math.abs(g.body.velocity.y) < 1e-6, 'side-wall contact should not receive the springboard pop');

  // High-speed combos (e.g. Slingshot / Alley-Oop) must preserve existing horizontal speed instead of braking to surfMaxSpeed.
  g.facing = 1;
  Matter.Body.setPosition(g.body, { x: pillarX, y: pillar.body.bounds.min.y - 16 });
  Matter.Body.setVelocity(g.body, { x: SKILL.surfMaxSpeed + 2.2, y: 0 });
  resolveGaryPillarContact(synCtx, pillar.body, sim.now, true);
  assert.ok(
    Math.abs(g.body.velocity.x - (SKILL.surfMaxSpeed + 2.2)) < 1e-6,
    `vault must preserve higher incoming speed, got ${g.body.velocity.x}`,
  );

  // Downhill-facing Gary still gets the clean vertical lift without any backward/uphill shove.
  Matter.Body.setPosition(g.body, { x: pillarX, y: pillar.body.bounds.min.y - 16 });
  g.facing = -1;
  Matter.Body.setVelocity(g.body, { x: 1.2, y: -2.4 });
  resolveGaryPillarContact(synCtx, pillar.body, sim.now, true);
  assert.ok(Math.abs(g.body.velocity.x - 1.2) < 1e-6, 'downhill-facing Gary keeps horizontal velocity');
  assert.ok(
    Math.abs(g.body.velocity.y - -POWERS.earth.liftUpVel) < 1e-6,
    'downhill-facing Gary still receives the vertical springboard pop',
  );
});

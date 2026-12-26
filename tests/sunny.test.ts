import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { POND, SUNNY } from '../src/sim/config';
import { Bear, BoulderZone, Chasm, StormCloud } from '../src/sim/hazards';
import { Sim } from '../src/sim/sim';
import { run, SEED } from './helpers';

function sunnySim(startX = 0) {
  const sim = new Sim({ levelId: 'tutorial', seed: SEED, startX });
  assert.ok(sim.sunny, 'Sunny Foothills should instantiate SunnyRun');
  return sim;
}

test('Beat 1: Base Camp picnic hat tumbles on Gust and diving plank springs Gary into the pond', () => {
  const sim = sunnySim(0);
  const s = sim.sunny!;
  const startHatX = s.hat.x;

  sim.powers.gust(startHatX - 20, s.hat.y, startHatX + 90, s.hat.y - 40);
  run(sim, 1.5);
  assert.equal(s.hat.gusted, true);
  assert.ok(s.hat.x > startHatX + 60, `hat should tumble forward, got x=${s.hat.x}`);

  // Diving plank springs a walking Gary into the pond while preserving >= 1.2 s drowning fairness.
  const pondSim = sunnySim(760);
  run(pondSim, 4, (cur) => cur.sunny!.plankSprungAt >= 0);
  assert.ok(pondSim.sunny!.plankSprungAt >= 0, 'diving plank should spring when Gary walks onto bank');
  run(pondSim, 3, (cur) => cur.gary.inWater);
  assert.ok(pondSim.gary.inWater && pondSim.gary.alive, 'Gary should land alive in the pond');

  // High-speed Sprint skim bypasses the diving plank cleanly.
  const skimSim = sunnySim(820);
  Matter.Body.setVelocity(skimSim.gary.body, { x: POND.skimSpeed + 1.5, y: 0 });
  run(skimSim, 1.2, (cur) => cur.gary.x > 1180);
  assert.equal(skimSim.sunny!.plankSprungAt, -Infinity, 'high-speed skim should bypass diving plank');
});

test('Beat 2: Spooking the bear smashes the picnic campsite and chasm dive splinters bridge planks', () => {
  const sim = sunnySim(1760);
  const s = sim.sunny!;
  const bear = sim.hazardsOf(Bear)[0];
  assert.ok(bear);

  sim.powers.gust(bear.x - 40, bear.body.position.y, bear.x + 120, bear.body.position.y - 20);
  run(sim, 2, () => s.picnicBrokenAt >= 0);
  assert.ok(s.picnicBrokenAt >= 0, 'spooked bear should plow through and smash the picnic campsite');
  assert.ok(s.debris.some((d) => d.kind === 'fruit'), 'broken picnic should spray bouncing apples');

  const chasmSim = sunnySim(2540);
  const chasm = chasmSim.hazardsOf(Chasm)[0];
  assert.ok(chasm);
  run(chasmSim, 5, () => chasm.isPanelOpen);
  assert.ok(chasmSim.sunny!.bridgeSnappedAt >= 0, 'opening the center panel should splinter bridge planks');
});

test('Beat 3: First Tier 1 boulder smashes the quarry barricade and Sky Boulder shatters Tier 2 stack early', () => {
  const tier1 = sunnySim(3220);
  run(tier1, 6, (cur) => cur.sunny!.barricadeBrokenAt >= 0 || !cur.gary.alive);
  assert.ok(tier1.sunny!.barricadeBrokenAt >= 0, 'first Tier 1 boulder should smash the quarry barricade');

  // Proactive Sky Boulder directly on the teetering Tier 2 stack shatters it, emits counter, and disarms Tier 2.
  const tier2 = sunnySim(3860);
  run(tier2, 0.2);
  assert.equal(tier2.sunny!.stackState, 'wobbling');
  tier2.powers.dropBoulder(SUNNY.stackX);
  const events = run(tier2, 1.5, (cur) => cur.sunny!.stackState === 'shattered');
  assert.equal(tier2.sunny!.stackState, 'shattered');
  assert.ok(
    events.some((e) => e.type === 'hazardCounter' && e.hazard === 'boulder' && e.power === 'boulder'),
    'shattering the quarry stack should emit a boulder hazardCounter',
  );
  const tier2Spawner = tier2.spawners.find((sp): sp is BoulderZone => sp instanceof BoulderZone && sp.def.spawn.x > 4000);
  assert.ok(tier2Spawner);
  // No further Tier 2 boulders should spawn after the stack is cleared.
  const afterEvents = run(tier2, 4);
  assert.equal(
    afterEvents.some((e) => e.type === 'boulderSpawn' && e.x > 4000),
    false,
    'disarmed Tier 2 spawner should not emit new boulders',
  );
});

test('Beat 4: Demo lightning bends metal pole before Storm Knoll, rod busts cloud, and kicker launches to victory', () => {
  const sim = sunnySim(4290);
  const s = sim.sunny!;
  const events = run(sim, 3, () => s.demoBoltAt >= 0);
  assert.ok(s.demoBoltAt >= 0 && s.poleBent, 'approaching Storm Knoll should fire demo bolt into metal pole');
  assert.ok(
    events.some((e) => e.type === 'lightning' && !e.hitGary && Math.abs(e.x - SUNNY.demoPoleX) < 5),
    'demo bolt should target the sacrificial metal pole without hitting Gary',
  );

  // Plant a tall Earth pillar beside Storm Knoll to absorb the bolt and bust the grumpy cloud.
  const storm = sim.hazardsOf(StormCloud)[0];
  assert.ok(storm);
  const rodX = storm.def.rodHintX ?? storm.x + 68;
  const rodH = storm.recommendedRodHeight(rodX);
  run(sim, 5, () => sim.gary.x >= storm.x - 90);
  sim.powers.raiseEarth(rodX, sim.heightAt(rodX) - rodH);
  run(sim, 5, () => s.cloudBustedAt >= 0 || !sim.gary.alive);
  assert.ok(s.cloudBustedAt >= 0, 'lightning rod catch should trigger cloud-buster payoff');
  assert.ok(storm.scattered(sim.now), 'storm cloud should be busted away after rod strike');

  // Victory kicker launches Gary smoothly into the summit win state (let the pillar sink or hop past it).
  run(sim, 14, () => sim.won || !sim.gary.alive);
  assert.ok(s.kickerAt >= 0, 'victory meadow kicker should pop Gary toward the Practice Sun');
  assert.ok(sim.won && sim.gary.alive, 'Gary should reach the Practice Sun cleanly');
});

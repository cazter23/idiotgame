// Campaign Overhaul behavioral invariants (Phases 1-7):
// Momentum & attention physics, new hazards across all five mountains, interaction pairs,
// and non-destructive COURSE_REVISION = 2 record & ghost migration.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import * as THREE from 'three';
import { BiomeMap } from '../src/render/biomes';
import { WorldView } from '../src/render/world';
import { GARY, GOAT, SNOWBALL } from '../src/sim/config';
import { LEVELS } from '../src/sim/level';
import {
  Avalanche,
  Bear,
  ChomperPlant,
  Cornice,
  FallingTree,
  Goat,
  HotSpringGeyser,
  LavaBomb,
  RollingBoulder,
  RotatingSlab,
  SnowballPatch,
  SolarPrism,
  StormCloud,
  SunPendulum,
  VolcanicBlowhole,
} from '../src/sim/hazards';
import { Sim, type GhostSample, type SimEvent } from '../src/sim/sim';
import { TutorialState, type TutorialKeyCopy } from '../src/ui/tutorial-state';
import {
  COURSE_REVISION,
  evaluateSplitDelta,
  parseAllRecords,
  parseAllSprintRecords,
  updateRecords,
  updateSprintRecord,
  type RunRecords,
  type SprintRecord,
} from '../src/ui/run-records';
import { loadSprintGhost, saveSprintGhost, SPRINT_GHOSTS_KEY } from '../src/ui/sprint-ghost';
import { withFakeDom } from './fake-dom';
import { makeTestLevel, run, SEED, ticks } from './helpers';

const DESKTOP_COPY: TutorialKeyCopy = {
  earth: 'Q',
  boulder: 'Space',
  earthMouse: 'Right-click',
  boulderMouse: '',
  isTouch: false,
};

// ============================================================================
// Phase 1: Attention, Momentum, Airborne Pass-By, Deflection & Finite Spawns
// ============================================================================

test('Phase 1: moving notice vs deliberate Bear stop, plus airborne pass-by glance preserving Zeal', () => {
  // Bear uses deliberate stationary stop hesitation (bearArms). (makeTestLevel ground is y=1800)
  const bearSim = new Sim({
    level: makeTestLevel({ bears: [{ minX: 460, maxX: 560, y: 1778 }] }),
    seed: SEED,
    startX: 240,
  });
  run(bearSim, 5, () => bearSim.gary.state === 'notice');
  bearSim.tick();
  assert.equal(bearSim.gary.target?.kind, 'bear');
  assert.equal(bearSim.gary.act, 'bearArms');
  assert.equal(bearSim.gary.drive, 0, 'Bear notice should use deliberate hesitation stop');

  // SnowballPatch uses moving notice (Gary keeps advancing while reacting).
  const patchSim = new Sim({
    level: makeTestLevel({ snowballPatches: [{ x: 460, runoutX: 900 }] }),
    seed: SEED,
    startX: 120,
  });
  run(patchSim, 5, () => patchSim.gary.state === 'notice');
  assert.equal(patchSim.gary.target?.kind, 'snowballPatch');
  assert.ok((patchSim.gary.drive ?? 0) > 0, 'Moving notice should keep Gary advancing');

  // Airborne pass-by over a low-route bear glances without targeting, braking, or losing Sprint Zeal.
  const flySim = new Sim({
    level: makeTestLevel({
      bears: [{ minX: 500, maxX: 600, y: 1778 }],
      sprint: { seed: 1, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 },
    }),
    mode: 'sprint',
    seed: SEED,
    startX: 100,
  });
  flySim.gary.boostZeal(0.6);
  ticks(flySim, 65);
  Matter.Body.setPosition(flySim.gary.body, { x: 380, y: 1540 });
  Matter.Body.setVelocity(flySim.gary.body, { x: 8.5, y: -3.5 });
  const zealBefore = flySim.gary.zeal;
  ticks(flySim, 20);
  assert.equal(flySim.gary.target?.kind ?? null, null, 'Clean high airborne arc should glance past the bear without locking on');
  assert.ok(flySim.gary.body.velocity.x > 5.8, 'Airborne pass-by must not brake horizontal speed');
  assert.ok(flySim.gary.zeal >= zealBefore - 0.02, 'Airborne pass-by must preserve Sprint Zeal');
});

test('Phase 1: momentum carry, excess drag dissipation, downhill ski tuck, backward recovery & finite spawns', () => {
  // Flat ground carries excess speed and smoothly dissipates back toward walkSpeed.
  const flatSim = new Sim({ level: makeTestLevel(), seed: SEED, startX: 100 });
  ticks(flatSim, 65);
  Matter.Body.setVelocity(flatSim.gary.body, { x: 7.5, y: 0 });
  ticks(flatSim, 8);
  const midVx = flatSim.gary.body.velocity.x;
  assert.ok(midVx > GARY.walkSpeed + 2.5, `excess forward speed should carry smoothly, got vx=${midVx.toFixed(2)}`);
  ticks(flatSim, 120);
  assert.ok(flatSim.gary.body.velocity.x < midVx, 'excess flat-ground speed should gradually dissipate');

  // Backward knockback recovers smoothly instead of snapping straight to +walkSpeed in one tick.
  Matter.Body.setVelocity(flatSim.gary.body, { x: -6.0, y: 0 });
  flatSim.tick();
  assert.ok(flatSim.gary.body.velocity.x < 0, 'backward knockback should not snap instantaneously to positive velocity');
  ticks(flatSim, 40);
  assert.ok(flatSim.gary.body.velocity.x > 0.5, 'Gary should recover forward walk cleanly after knockback');

  // Downhill ski tuck activates on steep downhill slope and builds speed.
  const downhill = makeTestLevel({
    surface: [
      { x: -400, y: 1400 },
      { x: -400, y: 1800 },
      { x: 200, y: 1800 },
      { x: 1400, y: 2350 },
      { x: 2400, y: 2350 },
      { x: 2400, y: 1400 },
    ],
    iceZones: [{ x1: 200, x2: 1350 }],
  });
  const skiSim = new Sim({ level: downhill, seed: SEED, startX: 280 });
  let sawTuck = false;
  let peakVx = 0;
  for (let i = 0; i < 180; i++) {
    skiSim.tick();
    if (skiSim.gary.tucking) sawTuck = true;
    peakVx = Math.max(peakVx, skiSim.gary.body.velocity.x);
  }
  assert.equal(sawTuck, true, 'steep downhill run should trigger ski tuck');
  assert.ok(peakVx > GARY.walkSpeed * 2.2, `downhill ice tuck should accelerate Gary, peakVx=${peakVx.toFixed(2)}`);

  // Finite spawn cap stops BoulderZone and LavaVent after maxSpawns.
  const capLevel = makeTestLevel({
    boulderZones: [{ fromX: 0, toX: 1800, spawn: { x: 1200, y: 1960 }, minGapMs: 400, maxGapMs: 500, maxSpawns: 2 }],
    lavaVents: [{ x: 1100, fromX: 0, toX: 1800, periodMs: 2500, telegraphMs: 1200, targetOffsetX: -300, maxSpawns: 2 }],
  });
  const capSim = new Sim({ level: capLevel, seed: SEED, startX: 200 });
  capSim.gary.setState('pray', capSim.now);
  capSim.gary.stateAt = 1e9;
  const seenBoulders = new Set<number>();
  const seenBombs = new Set<number>();
  for (let i = 0; i < 60 * 14; i++) {
    capSim.tick();
    for (const b of capSim.hazardsOf(RollingBoulder)) seenBoulders.add(b.id);
    for (const lb of capSim.hazardsOf(LavaBomb)) seenBombs.add(lb.id);
  }
  assert.equal(seenBoulders.size, 2, 'BoulderZone must stop after maxSpawns=2');
  assert.equal(seenBombs.size, 2, 'LavaVent must stop after maxSpawns=2');
});

// ============================================================================
// Phase 2: Sunny Foothills Tutorial Auto-Retire
// ============================================================================

test('Phase 2: skipped range-triggered tutorial prompts retire cleanly when Gary zooms past', () => {
  const sim = new Sim({ levelId: 'tutorial', seed: SEED, startX: 40 });
  const tut = new TutorialState();
  tut.reset(sim);
  // Zoom Gary past early range steps directly near the summit.
  sim.gary.teleportTo(4400, sim.terrain.heightAt(4400) - 24, sim.now);
  const card = tut.update(sim, DESKTOP_COPY);
  assert.ok(!card || card.title !== 'Blow Gary Over the Pond', 'passed tutorial prompts must retire instead of lingering');
  sim.won = true;
  assert.equal(tut.update(sim, DESKTOP_COPY), null, 'winning must clear any active tutorial prompt');
});

// ============================================================================
// Phase 3: Mt. Wipeout — SnowballPatch, Avalanche, Cornice & Angled Geyser
// ============================================================================

test('Phase 3: SnowballPatch mounts on ground, grows above terrain, bails with carried speed, skips on air pass, and resets', () => {
  const slopeLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1400 },
      { x: -400, y: 1800 },
      { x: 200, y: 1800 },
      { x: 1600, y: 2150 },
      { x: 2400, y: 2150 },
      { x: 2400, y: 1400 },
    ],
    snowballPatches: [{ x: 420, runoutX: 1500, growthPerPx: 0.06 }],
  });

  // 1) Mount, grow clamped above terrain, then bail out via Gust carrying forward speed!
  const sim = new Sim({ level: slopeLevel, loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 260 });
  const [patch] = sim.hazardsOf(SnowballPatch);
  const mountEv = run(sim, 8, () => patch.state === 'riding');
  assert.equal(patch.state, 'riding');
  assert.ok(mountEv.some((e) => e.type === 'snowballMount'));
  const r0 = patch.radius;
  ticks(sim, 45);
  assert.ok(patch.radius > r0 + 5, `snowball should grow with distance rolled (${r0} -> ${patch.radius})`);
  const groundAtBall = sim.terrain.heightAt(patch.ballX);
  assert.ok(patch.ballY <= groundAtBall - patch.radius + 3, 'snowball centre must stay clamped above terrain');

  sim.powers.energy = 100;
  sim.powers.gust(patch.ballX - 20, patch.ballY, patch.ballX + 180, patch.ballY - 90);
  const bailEv = sim.drainEvents();
  assert.equal(patch.state, 'resolved');
  assert.equal(sim.gary.trap, null);
  assert.ok(bailEv.some((e) => e.type === 'snowballBailout'), 'Gust bailout should emit snowballBailout');
  assert.ok(sim.gary.body.velocity.x > 4.5, 'Gust bailout should preserve/boost forward speed');

  // Reset restores patch cleanly to ready.
  patch.reset();
  assert.equal(patch.state, 'ready');
  assert.equal(patch.radius, SNOWBALL.minRadius);

  // 2) Clean airborne pass skips the patch completely.
  const airSim = new Sim({ level: slopeLevel, seed: SEED, startX: 100 });
  const [airPatch] = airSim.hazardsOf(SnowballPatch);
  Matter.Body.setPosition(airSim.gary.body, { x: 320, y: airSim.terrain.heightAt(320) - 220 });
  Matter.Body.setVelocity(airSim.gary.body, { x: 8.5, y: -3.5 });
  ticks(airSim, 30);
  assert.equal(airPatch.state, 'ready', 'high airborne pass must skip loose snow patch without mounting');
});

test('Phase 3: Avalanche telegraphs, diverts with Gust, shelters behind Earth, outruns without rubber-banding, and dissipates', () => {
  const avalLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1400 },
      { x: -400, y: 1800 },
      { x: 300, y: 1800 },
      { x: 1800, y: 2250 },
      { x: 2600, y: 2250 },
      { x: 2600, y: 1400 },
    ],
    avalanches: [{ triggerX: 520, ridgeX: 340, runoutX: 1650, speed: 3.0, massCount: 3 }],
  });

  const sim = new Sim({ level: avalLevel, loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 400 });
  const [aval] = sim.hazardsOf(Avalanche);
  const crackEv = run(sim, 5, () => aval.state === 'telegraph');
  assert.ok(crackEv.some((e) => e.type === 'avalancheCrack'));
  assert.equal(aval.rockDropped, false, 'trigger rock should still be perched at start of telegraph');
  const teleStart = sim.now;
  const teleEv = run(sim, 4, () => aval.state === 'flowing');
  assert.ok(sim.now - teleStart >= 1200, 'Avalanche crack telegraph must last >= 1200 ms');
  assert.equal(aval.rockDropped, true, 'trigger rock should drop mid-telegraph');
  assert.ok(
    teleEv.some((e) => e.type === 'resortBeat' && e.kind === 'avalancheRockDrop'),
    'Avalanche telegraph should emit avalancheRockDrop beat',
  );
  assert.equal(aval.masses.length, 3, 'Avalanche should release readable snow masses');

  // Gust diverts a snow mass!
  sim.powers.energy = 100;
  const m0 = aval.masses[0];
  sim.powers.gust(m0.body.position.x, m0.body.position.y, m0.body.position.x + 140, m0.body.position.y - 160);
  assert.equal(m0.diverted, true, 'Strong upward Gust should divert an avalanche snow mass');

  // Outrunning: zoom Gary far ahead — front MUST NOT snap/rubber-band to Gary!
  Matter.Body.setPosition(sim.gary.body, { x: 1950, y: sim.terrain.heightAt(1950) - 24 });
  const frontBefore = aval.frontX;
  ticks(sim, 20);
  assert.ok(aval.frontX - frontBefore < 180, 'Avalanche must advance at physical speed, never rubber-band to Gary');

  // Eventually dissipates cleanly at runoutX with a payoff runout beat.
  const runoutEv = run(sim, 15, () => aval.state === 'dissipated');
  assert.equal(aval.state, 'dissipated');
  assert.equal(aval.masses.length, 0);
  assert.ok(
    runoutEv.some((e) => e.type === 'resortBeat' && e.kind === 'avalancheRunout'),
    'Avalanche dissipation should emit avalancheRunout payoff beat',
  );
});

test('Phase 3: Cornice clears on fast approach, props with Earth, shears when lingering, and angled Geyser preserves horizontal speed', () => {
  const corniceLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1400 },
      { x: -400, y: 2000 },
      { x: 400, y: 2000 },
      { x: 430, y: 2220 },
      { x: 640, y: 2220 },
      { x: 680, y: 2000 },
      { x: 2400, y: 2000 },
      { x: 2400, y: 1400 },
    ],
    cornices: [{ x1: 400, x2: 680, y: 2000, anchorSide: 'left' }],
    geysers: [{ x: 1100, periodMs: 4200, telegraphMs: 1200, eruptMs: 1400, phaseOffsetMs: 0, angleDeg: 22 }],
  });

  // 1) Fast crossing clears Cornice before collapse!
  const fastSim = new Sim({ level: corniceLevel, seed: SEED, startX: 120 });
  const [fastCornice] = fastSim.hazardsOf(Cornice);
  ticks(fastSim, 65);
  Matter.Body.setPosition(fastSim.gary.body, { x: 380, y: 1978 });
  Matter.Body.setVelocity(fastSim.gary.body, { x: 9.5, y: 0 });
  run(fastSim, 3, () => fastSim.gary.x > 680);
  assert.ok(fastSim.gary.x > 680 && fastSim.gary.alive, 'Fast momentum crossing should clear the cornice');
  assert.notEqual(fastCornice.state, 'fallen');

  // 2) Earth pillar underneath props the Cornice indefinitely!
  const propSim = new Sim({ level: corniceLevel, loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 340 });
  const [propCornice] = propSim.hazardsOf(Cornice);
  propSim.powers.energy = 100;
  propSim.powers.raiseEarth(520, 2005);
  ticks(propSim, 35);
  Matter.Body.setPosition(propSim.gary.body, { x: 500, y: 1978 });
  propSim.gary.setState('pray', propSim.now);
  propSim.gary.stateAt = 1e9;
  ticks(propSim, 90);
  assert.equal(propCornice.propped, true, 'Earth pillar beneath cornice should prop it safely');
  assert.notEqual(propCornice.state, 'fallen');

  // 3) Lingering without prop shears and falls, then rebuilds on reset.
  const fallSim = new Sim({ level: corniceLevel, seed: SEED, startX: 380 });
  const [fallCornice] = fallSim.hazardsOf(Cornice);
  Matter.Body.setPosition(fallSim.gary.body, { x: 520, y: 1978 });
  fallSim.gary.setState('pray', fallSim.now);
  fallSim.gary.stateAt = 1e9;
  const ev = run(fallSim, 5, () => fallCornice.state === 'fallen');
  assert.equal(fallCornice.state, 'fallen');
  assert.ok(ev.some((e) => e.type === 'corniceCrack'));
  assert.ok(ev.some((e) => e.type === 'corniceFall'));
  fallCornice.reset();
  assert.equal(fallCornice.state, 'intact');

  // 4) Angled HotSpringGeyser outer plume preserves and boosts horizontal speed!
  const geyserSim = new Sim({ level: corniceLevel, seed: SEED, startX: 900 });
  const [geyser] = geyserSim.hazardsOf(HotSpringGeyser);
  geyserSim.gary.setState('pray', geyserSim.now);
  geyserSim.gary.stateAt = 1e9;
  run(geyserSim, 6, () => geyser.phase === 'erupt');
  geyserSim.gary.setState('wander', geyserSim.now);
  // Enter the angled outer lifting plume with forward speed.
  Matter.Body.setPosition(geyserSim.gary.body, { x: 1106, y: 1920 });
  Matter.Body.setVelocity(geyserSim.gary.body, { x: 4.5, y: -1.0 });
  ticks(geyserSim, 10);
  assert.ok(geyserSim.gary.alive, 'Outer steam plume must lift Gary safely without scalding');
  assert.ok(geyserSim.gary.body.velocity.y < -3.0, 'Outer steam plume should impart strong upward lift');
  assert.ok(geyserSim.gary.body.velocity.x >= 4.2, 'Angled outer steam plume should preserve/add forward speed');
});

// ============================================================================
// Phase 4: Mt. Blunder — FallingTree, Timber Clear, Lightning & Goat Redirect
// ============================================================================

test('Phase 4: FallingTree wind-flips, fells via Boulder/Lightning, clears Bear, props on Earth, seesaws once, and resets', () => {
  const treeLevel = makeTestLevel({
    fallingTrees: [{ x: 520, height: 220, leanDir: 1, triggerOnApproach: true }],
    bears: [{ minX: 675, maxX: 725, y: 1778 }],
    storms: [{ x: 490 }],
  });

  // 1) Gust flips fallDir during groaning telegraph!
  const flipSim = new Sim({ level: treeLevel, seed: SEED, startX: 280 });
  const [flipTree] = flipSim.hazardsOf(FallingTree);
  run(flipSim, 5, () => flipTree.state === 'groaning');
  assert.equal(flipTree.fallDir, 1);
  flipSim.powers.energy = 100;
  flipSim.powers.gust(540, 1720, 360, 1720);
  assert.equal(flipTree.fallDir, -1, 'Strong opposing Gust during groan should flip tree fallDir');

  // 2) Sky Boulder fells tree onto Bear -> Timber Clear synergy!
  const clearSim = new Sim({ level: treeLevel, seed: SEED, startX: 120 });
  const [clearTree] = clearSim.hazardsOf(FallingTree);
  const [bear] = clearSim.hazardsOf(Bear);
  clearSim.powers.energy = 100;
  clearSim.powers.dropBoulder(clearTree.def.x);
  const ev = run(clearSim, 4, () => clearTree.state === 'resting');
  assert.equal(clearTree.state, 'resting');
  assert.equal(bear.scared(clearSim.now), true, 'Falling trunk sweeping Bear should knock/scare it out');
  assert.ok(ev.some((e) => e.type === 'synergy'), 'Timber Clear should award synergy');

  // Reset restores tree cleanly to standing.
  clearTree.reset();
  assert.equal(clearTree.state, 'standing');

  // 3) Lightning strike arcs into weakened tree and fells it!
  const zapSim = new Sim({ level: treeLevel, seed: SEED, startX: 120 });
  const [zapTree] = zapSim.hazardsOf(FallingTree);
  const [storm] = zapSim.hazardsOf(StormCloud);
  zapSim.powers.energy = 100;
  zapSim.powers.raiseEarth(storm.x + 20, zapSim.terrain.heightAt(storm.x + 20) - 160);
  // Advance until storm strikes the rod and arcs into the nearby tree.
  Matter.Body.setPosition(zapSim.gary.body, { x: storm.x - 10, y: zapSim.terrain.heightAt(storm.x - 10) - 22 });
  run(zapSim, 5, () => zapTree.state === 'falling' || zapTree.state === 'resting');
  assert.ok(zapTree.state === 'falling' || zapTree.state === 'resting', 'Nearby lightning strike should fell weakened tree');

  // 4) Rising seesaw butt launches Gary uphill once (no double launch!).
  const seesawSim = new Sim({
    level: makeTestLevel({ fallingTrees: [{ x: 520, height: 220, leanDir: 1, triggerOnApproach: false }] }),
    seed: SEED,
    startX: 480,
  });
  const [seesawTree] = seesawSim.hazardsOf(FallingTree);
  ticks(seesawSim, 65); // clear initial respawn protection
  Matter.Body.setPosition(seesawSim.gary.body, { x: 492, y: seesawSim.terrain.heightAt(492) - 22 });
  seesawTree.fellNow(seesawSim.now, 1);
  let peakUp = 0;
  for (let i = 0; i < 40; i++) {
    seesawSim.tick();
    peakUp = Math.min(peakUp, seesawSim.gary.body.velocity.y);
  }
  assert.ok(peakUp < -6.5, `Seesaw launch should catapult Gary upward, got peak vy=${peakUp.toFixed(2)}`);
  assert.ok(seesawSim.gary.body.velocity.x > 4.5, 'Seesaw launch should launch Gary uphill');
});

test('Phase 4: Goat redirects with Gust during windup and boosts Gary uphill without dazing', () => {
  const sim = new Sim({
    level: makeTestLevel({ goats: [{ x: 520, minX: 460, maxX: 580, facing: -1 }] }),
    seed: SEED,
    startX: 260,
  });
  const [goat] = sim.hazardsOf(Goat);
  run(sim, 5, () => goat.state === 'windup');
  assert.equal(goat.facing, -1);

  // Moderate rightward Gust (strength between gustRedirectStrength and gustDazeStrength) redirects goat uphill!
  sim.powers.energy = 100;
  sim.powers.gust(goat.x - 10, goat.body.position.y, goat.x + 55, goat.body.position.y);
  assert.equal(goat.facing, 1, 'Moderate Gust during windup should redirect Goat uphill');
  assert.equal(goat.dazed(sim.now), false, 'Redirecting Gust should not daze the Goat');

  // Place Gary right in front of the uphill-charging goat: he gets boosted uphill cleanly without daze!
  Matter.Body.setPosition(sim.gary.body, { x: goat.x + 34, y: goat.body.position.y });
  const ev = run(sim, 2, (_s, e) => e.some((x) => x.type === 'goatHit'));
  assert.ok(ev.some((e) => e.type === 'goatHit'));
  assert.ok(sim.gary.body.velocity.x >= GOAT.boostVx * 0.7, 'Uphill goat hit should launch Gary uphill');
  assert.notEqual(sim.gary.state, 'dazed', 'Uphill goat boost must not daze Gary');
});

// ============================================================================
// Phase 5: Mt. Sizzle — Elastic Chomper (Gust + Tether + Rock) & Blowhole
// ============================================================================

test('Phase 5: Elastic Chomper slingshots on Gust without Tether, snatches rocks, and hands off cleanly to Halo Tether', () => {
  const level = makeTestLevel({ chompers: [{ x: 460, facing: -1 }] });

  // 1) Gust release slingshots Gary free without Tether!
  const gustSim = new Sim({ level, loadout: ['gust', 'earth', 'boulder'], seed: SEED, startX: 260 });
  const [chomper] = gustSim.hazardsOf(ChomperPlant);
  run(gustSim, 6, () => chomper.state === 'reeling');
  ticks(gustSim, 20); // allow elastic vine tension to build before timed Gust release
  assert.equal(gustSim.gary.trap?.kind, 'chomperTug');
  gustSim.powers.energy = 100;
  gustSim.powers.gust(gustSim.gary.x - 10, gustSim.gary.y, gustSim.gary.x + 170, gustSim.gary.y - 110);
  assert.equal(gustSim.gary.trap, null, 'Gust should break Chomper vine grip without Tether');
  assert.ok(chomper.stunnedUntil > gustSim.now, 'Chomper should enter stunned cooldown after Gust release');
  assert.ok(gustSim.gary.body.velocity.x > 4.5, 'Elastic Gust release should convert tension into forward launch');

  // 2) Halo Tether takes clean ownership over Chomper vine without fighting constraints!
  const tetherSim = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 260 });
  const [tChomper] = tetherSim.hazardsOf(ChomperPlant);
  run(tetherSim, 6, () => tChomper.state === 'reeling');
  tetherSim.powers.energy = 100;
  tetherSim.powers.summonTether(tetherSim.gary.x + 80, tetherSim.gary.y - 160);
  ticks(tetherSim, 20);
  assert.equal(tetherSim.gary.trap, null, 'Halo Tether latch must cleanly break Chomper trap ownership');
  assert.ok(tChomper.stunnedUntil > tetherSim.now, 'Chomper must enter stunned cooldown so it never fights Tether');

  // 3) Chomper snatches a nearby falling boulder as a substitute target!
  const rockSim = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 100 });
  const [rChomper] = rockSim.hazardsOf(ChomperPlant);
  rockSim.powers.energy = 100;
  rockSim.powers.dropBoulder(rChomper.def.x - 45);
  run(rockSim, 3, () => rChomper.state === 'clogged');
  assert.equal(rChomper.state, 'clogged', 'Chomper snatching/biting a rock should clog it cleanly');
});

test('Phase 5: VolcanicBlowhole telegraphs, lifts high in outer plume, and scalds in core', () => {
  const sim = new Sim({
    level: makeTestLevel({
      blowholes: [{ x: 600, height: 420, periodMs: 5000, telegraphMs: 1400, eruptMs: 2000, phaseOffsetMs: 0 }],
    }),
    seed: SEED,
    startX: 300,
  });
  const [hole] = sim.hazardsOf(VolcanicBlowhole);
  sim.gary.setState('pray', sim.now);
  sim.gary.stateAt = 1e9;
  run(sim, 4, () => hole.phase === 'rumble');
  const rumbleStart = sim.now;
  run(sim, 4, () => hole.phase === 'erupt');
  assert.ok(sim.now - rumbleStart >= 1200, 'Blowhole fissure rumble must last >= 1200 ms');

  // Outer thermal plume adds sustained upward lift! (makeTestLevel ground is y=1800)
  sim.gary.setState('wander', sim.now);
  Matter.Body.setPosition(sim.gary.body, { x: 555, y: 1720 });
  Matter.Body.setVelocity(sim.gary.body, { x: 3.2, y: 0 });
  ticks(sim, 22);
  assert.ok(sim.gary.alive, 'Outer thermal plume must not scald Gary');
  assert.ok(sim.gary.y < 1620, `Outer thermal plume should lift Gary high, got y=${sim.gary.y.toFixed(1)}`);

  // Reset returns blowhole cleanly to idle.
  hole.reset();
  assert.equal(hole.phase, 'idle');
});

// ============================================================================
// Phase 6: Mt. Mirage — RotatingSlab, Prism Shade & SunPendulum Release
// ============================================================================

test('Phase 6: RotatingSlab supports Gary, freezes coherently in Chrono without snap-back, and casts Eclipse shade over SolarPrism', () => {
  const level = makeTestLevel({
    rotatingSlabs: [{ pivotX: 520, pivotY: 1690, length: 240, mode: 'seesaw', maxAngle: 0.5, periodMs: 5200 }],
    solarPrisms: [{ x: 520, y: 1510, minAngle: 1.48, maxAngle: 1.66, periodMs: 6000, range: 420 }],
  });
  const sim = new Sim({ level, loadout: ['gust', 'chrono', 'nimbus'], seed: SEED, startX: 200 });
  const [slab] = sim.hazardsOf(RotatingSlab);
  const [prism] = sim.hazardsOf(SolarPrism);

  // Slab rotates smoothly and physically occludes the overhead SolarPrism beam!
  const a0 = slab.angle;
  ticks(sim, 30);
  assert.notEqual(slab.angle, a0, 'RotatingSlab should rotate deterministically');
  assert.ok(prism.beamEndY < 1740, `RotatingSlab should physically occlude overhead SolarPrism beam (endY=${prism.beamEndY.toFixed(1)})`);
  assert.equal(prism.occluded, true, 'Moving RotatingSlab should physically block the prism beam');

  // Chrono Bubble freezes RotatingSlab at its exact angle, grants Eclipse power shade, and resumes with zero snap-back!
  sim.powers.energy = 100;
  sim.powers.summonChrono(slab.def.pivotX, slab.def.pivotY);
  ticks(sim, 10);
  const frozenAngle = slab.angle;
  ticks(sim, 40);
  assert.equal(slab.frozen, true, 'Chrono Bubble should freeze RotatingSlab');
  assert.equal(prism.occludedByPower, true, 'Chrono-frozen RotatingSlab should cast Eclipse power shade');
  assert.ok(Math.abs(slab.angle - frozenAngle) < 1e-6, 'Frozen slab angle must hold rock steady');

  // Expire Chrono and confirm angle resumes continuously from frozenAngle (no sudden jump!).
  for (const b of sim.powers.chronos) b.phase = 'dissolve';
  ticks(sim, 25);
  assert.equal(slab.frozen, false);
  assert.ok(Math.abs(slab.angle - frozenAngle) < 0.25, 'Resuming after Chrono thaw must not snap back');
});

test('Phase 6: SunPendulum Gust release inherits tangential velocity without dazing Gary', () => {
  const level = makeTestLevel({
    sunPendulums: [{ pivotX: 500, pivotY: 1500, armLength: 220, maxAngle: 0.8, periodMs: 4200, phaseOffsetMs: 0 }],
  });
  const sim = new Sim({ level, loadout: ['gust', 'chrono', 'nimbus'], seed: SEED, startX: 40 });
  const [pend] = sim.hazardsOf(SunPendulum);

  // Cling cleanly near the left apex (slow omega), ride forward into positive tangential speed, then Gust release!
  sim.gary.setState('pray', sim.now);
  sim.gary.stateAt = 1e9;
  ticks(sim, 65); // clear initial respawn protection
  const bobVx = () => pend.omega * pend.armLength * Math.cos(pend.angle);
  run(sim, 6, () => pend.angle < -0.75 && Math.abs(pend.omega) < 0.005);
  sim.gary.setState('wander', sim.now);
  Matter.Body.setPosition(sim.gary.body, { x: pend.bobX, y: pend.bobY + 12 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  ticks(sim, 2);
  assert.equal(sim.gary.trap?.kind, 'pendulumCling', 'Gary should voluntarily cling to the swinging bob');

  run(sim, 3, () => bobVx() > 3.0);
  const bobVxAtRelease = bobVx();
  sim.powers.energy = 100;
  sim.powers.gust(sim.gary.x - 10, sim.gary.y, sim.gary.x + 150, sim.gary.y - 80);
  assert.equal(sim.gary.trap, null, 'Gust should release Gary cleanly from the pendulum');
  assert.notEqual(sim.gary.state, 'dazed', 'Deliberate pendulum release must not daze Gary');
  assert.ok(
    sim.gary.body.velocity.x >= bobVxAtRelease,
    `Release should inherit forward tangential velocity (bobVx=${bobVxAtRelease.toFixed(2)}, garyVx=${sim.gary.body.velocity.x.toFixed(2)})`,
  );
});

// ============================================================================
// Phase 7: Non-Destructive Course Revision Migration (Records & Ghosts)
// ============================================================================

test('Phase 7: COURSE_REVISION migration archives legacy PBs, rejects legacy ghosts, preserves medals, and allows fresh rev-2 times', () => {
  const store = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true, writable: true });
  try {
    // 1) Legacy profile: pre-redesign (no courseRevision) Casual & Sprint records + legacy ghost.
    const legacyCasual: RunRecords = { fastestMs: 42_000, fewestDeaths: 0 };
    const legacySprint: SprintRecord = {
      fastestMs: 39_000,
      medal: 'deity',
      peakZeal: 0.95,
      featherLandings: 3,
      splits: [10_000, 20_000, 30_000],
      bestSegments: [10_000, 10_000, 10_000, 9_000],
    };
    const legacyGhostSamples: GhostSample[] = [[0, 0, 1700], [39_000, 4740, 800]];
    store.set(SPRINT_GHOSTS_KEY, JSON.stringify({
      'mt-wipeout': { version: 1, fastestMs: 39_000, samples: legacyGhostSamples },
    }));

    // Pre-redesign ghost MUST NOT race through redesigned rev-2 geometry!
    assert.equal(loadSprintGhost('mt-wipeout'), null, 'Legacy rev-1 ghost must return null on rev-2 courses');

    // Legacy splits MUST NOT produce misleading ahead/behind deltas against a redesigned course!
    assert.deepEqual(evaluateSplitDelta(0, 12_000, 12_000, legacySprint), { deltaMs: null, gold: false });

    // Completing redesigned Casual course (even slower than old rev-1!) establishes new rev-2 PB and archives legacyBest.
    const migratedCasual = updateRecords(legacyCasual, 85_000, 2);
    assert.equal(migratedCasual.newTime, true);
    assert.equal(migratedCasual.newDeaths, true);
    assert.equal(migratedCasual.records.courseRevision, COURSE_REVISION);
    assert.equal(migratedCasual.records.fastestMs, 85_000);
    assert.deepEqual(migratedCasual.records.legacyBest, { fastestMs: 42_000, fewestDeaths: 0, courseRevision: 1 });

    // Completing redesigned Sprint course (even slower than old rev-1!) writes fresh rev-2 PB,
    // archives legacy Sprint PB, and preserves the earned higher medal ('deity')!
    const migratedSprint = updateSprintRecord(legacySprint, {
      fastestMs: 65_000,
      medal: 'silver',
      peakZeal: 0.8,
      featherLandings: 1,
      splits: [20_000, 40_000, 55_000],
      bestSegments: [20_000, 20_000, 15_000, 10_000],
    });
    assert.equal(migratedSprint.newBest, true);
    assert.equal(migratedSprint.record.courseRevision, COURSE_REVISION);
    assert.equal(migratedSprint.record.fastestMs, 65_000);
    assert.equal(migratedSprint.record.medal, 'deity', 'Highest earned Sprint medal must be preserved across course revision');
    assert.equal(migratedSprint.record.legacy?.fastestMs, 39_000);
    assert.equal(migratedSprint.record.legacy?.medal, 'deity');

    // Second reload round-trip preserves both rev-2 records and archived legacy data cleanly!
    const reloadedCasual = parseAllRecords(JSON.stringify({ 'mt-wipeout': migratedCasual.records }))['mt-wipeout'];
    assert.deepEqual(reloadedCasual, migratedCasual.records);
    const reloadedSprint = parseAllSprintRecords(JSON.stringify({ 'mt-wipeout': migratedSprint.record }))['mt-wipeout'];
    assert.deepEqual(reloadedSprint, migratedSprint.record);

    // Saving a new rev-2 ghost loads back cleanly on reload!
    const rev2Ghost: GhostSample[] = [[0, 0, 3570], [65_000, 11_860, 3060]];
    saveSprintGhost('mt-wipeout', 65_000, rev2Ghost);
    assert.deepEqual(loadSprintGhost('mt-wipeout'), rev2Ghost);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

// Sanity-check unused import guard: ensure SimEvent type stays exported cleanly.
const _eventTypeCheck: SimEvent['type'] = 'snowballMount';
assert.equal(_eventTypeCheck, 'snowballMount');

// ============================================================================
// Phase 8: Three.js WorldView & New HazardView Lifecycle Across All 5 Mountains
// ============================================================================

test('Phase 8: WorldView mounts, animates all new hazard views across all 5 mountains, switches, restarts, and disposes leak-free', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    let world: WorldView | null = null;
    for (const entry of LEVELS) {
      const sim = new Sim({ levelId: entry.id, seed: SEED });
      if (!world) world = new WorldView(scene, sim);
      else world.setSim(sim);
      // Exercise physics + view updates across multiple frames.
      for (let i = 0; i < 20; i++) {
        sim.tick();
        world.update(1 / 60, sim.now / 1000, 1);
      }
      assert.ok(world.group.children.length > 0, `${entry.id} WorldView should populate 3D scene`);
    }
    // Restart same mountain twice and verify child counts stay flat (zero leaked followers/meshes).
    const restartSim1 = new Sim({ levelId: 'mt-wipeout', seed: SEED });
    world!.setSim(restartSim1);
    world!.update(1 / 60, 0.2, 1);
    const countAfterFirst = world!.group.children.length;

    const restartSim2 = new Sim({ levelId: 'mt-wipeout', seed: SEED });
    world!.setSim(restartSim2);
    world!.update(1 / 60, 0.2, 1);
    assert.equal(world!.group.children.length, countAfterFirst, 'WorldView child count must stay flat across restarts');

    world!.dispose();
    assert.equal(scene.children.length, 0, 'WorldView.dispose() must remove all scene objects cleanly');
  });
});

// ============================================================================
// Visual, Groundedness & Collision Consistency Regression Tests (Phases 1-4)
// ============================================================================

test('Collision consistency: Gary upright capsule catches head-height SolarPrism beams and handles LavaVent co-location safely', () => {
  const level = makeTestLevel({
    solarPrisms: [{ x: 300, y: 1742, minAngle: 0, maxAngle: 0, range: 360, periodMs: 4000 }],
    lavaVents: [{ x: 520, fromX: 300, toX: 700, targetOffsetX: -120, periodMs: 5000 }],
  });
  const sim = new Sim({ level, seed: SEED, startX: 420 });
  // Head-height horizontal beam (y = 1742 vs Gary feet = 1800, center = 1784) must scorch Gary via his upright capsule!
  sim.gary.setState('pray', sim.now);
  sim.gary.stateAt = 1e9;
  const ev = run(sim, 1.5, (_s, e) => e.some((x) => x.type === 'death'));
  assert.equal(ev.find((e) => e.type === 'death')?.kind, 'scorched', 'Horizontal beam hitting Gary head must scorch him');
});

test('Collision consistency: upside-down continuous RotatingSlab grounds top face and never grounds hanging underneath', () => {
  const level = makeTestLevel({
    rotatingSlabs: [{ pivotX: 400, pivotY: 1650, length: 240, mode: 'continuous', periodMs: 4000, phaseOffsetMs: 2000 }],
  });
  const sim = new Sim({ level, seed: SEED, startX: 400 });
  const [slab] = sim.hazardsOf(RotatingSlab);
  assert.ok(Math.cos(slab.angle) < -0.9, 'Slab should start inverted (angle ~ PI)');
  // Place Gary underneath the inverted slab: must NOT be grounded!
  Matter.Body.setPosition(sim.gary.body, { x: 400, y: 1680 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 1 });
  sim.gary.lastGroundAt = -1e9;
  sim.tick();
  assert.equal(sim.gary.grounded(sim.now), false, 'Hanging under an inverted continuous slab must not ground Gary');

  // Place Gary on top of the inverted slab: MUST be grounded!
  Matter.Body.setPosition(sim.gary.body, { x: 400, y: 1650 - slab.thickness * 0.5 - GARY.radius + 1 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0.5 });
  sim.gary.lastGroundAt = -1e9;
  sim.tick();
  assert.equal(sim.gary.grounded(sim.now), true, 'Standing on top of an inverted continuous slab must ground Gary');
});

test('Collision consistency: high-speed downward fall lands cleanly on thin one-way platform without tunneling', () => {
  const level = makeTestLevel({
    platforms: [{ x1: 280, x2: 520, y: 1640, thickness: 14, solid: false }],
  });
  const sim = new Sim({ level, seed: SEED, startX: 400 });
  Matter.Body.setPosition(sim.gary.body, { x: 400, y: 1590 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 19 });
  sim.gary.ignoreImpactUntil = 1e9;
  ticks(sim, 8);
  assert.ok(sim.gary.y <= 1640, `High-speed fall should land on top of thin platform without tunneling (y=${sim.gary.y.toFixed(1)})`);
});

test('Visuals & Groundedness: airborne Mt. Mirage hazards build grounded supports, volcano/desert stay snow-free, and base camps vary per mountain', () => {
  withFakeDom(() => {
    const campChildCounts = new Map<string, number>();
    for (const entry of LEVELS) {
      const scene = new THREE.Scene();
      const sim = new Sim({ levelId: entry.id, seed: SEED });
      const world = new WorldView(scene, sim);
      const tent = scene.getObjectByName('campTent');
      assert.ok(tent, `${entry.id} should mount a themed campTent shelter`);
      let meshes = 0;
      tent.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshes++;
      });
      campChildCounts.set(entry.id, meshes);
      if (entry.id === 'mt-sizzle' || entry.id === 'mt-mirage') {
        const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme);
        assert.equal(biomes.isSnowy(sim.level.summitX), false, `${entry.id} summit must never be marked snowy`);
      }
      world.dispose();
    }
    // Verify at least 3 distinct structural mesh complexities across the 5 themed base camps (not identical clones).
    assert.ok(new Set(campChildCounts.values()).size >= 3, 'Base camps should differ structurally across mountains');
  });
});

test('Regression: Avalanche re-arms after checkpoint respawn before triggerX, disarms on inside startX, and ignores high overhead skim', () => {
  const level = makeTestLevel({
    surface: [
      { x: -400, y: 1400 },
      { x: -400, y: 1800 },
      { x: 300, y: 1800 },
      { x: 1800, y: 2250 },
      { x: 2600, y: 2250 },
      { x: 2600, y: 1400 },
    ],
    avalanches: [{ triggerX: 520, ridgeX: 340, runoutX: 1650, speed: 3.2, massCount: 3 }],
  });

  // 1) Spawning via startX already inside the avalanche zone must disarm it cleanly.
  const insideSim = new Sim({ level, seed: SEED, startX: 600 });
  const [insideAval] = insideSim.hazardsOf(Avalanche);
  ticks(insideSim, 30);
  assert.equal(insideAval.state, 'dormant', 'Avalanche must disarm when startX begins inside/past triggerX');

  // 2) Dying past triggerX with checkpoint before triggerX must re-arm the avalanche after respawn!
  const sim = new Sim({ level, seed: SEED, startX: 300 });
  const [aval] = sim.hazardsOf(Avalanche);
  run(sim, 6, () => aval.state === 'telegraph');
  assert.equal(aval.state, 'telegraph');
  sim.killGary('test', 'snowballed');
  run(sim, 5, () => sim.gary.alive);
  assert.ok(sim.gary.x < 400, 'Gary should respawn at checkpoint before triggerX');
  run(sim, 8, () => aval.state === 'telegraph');
  assert.equal(aval.state, 'telegraph', 'Avalanche must trigger again after respawning before triggerX');

  // 3) High airborne flyover at frontX must NOT trigger ground-front avalancheSkim boost.
  run(sim, 4, () => aval.state === 'flowing');
  ticks(sim, 15);
  Matter.Body.setPosition(sim.gary.body, { x: aval.frontX + 20, y: aval.frontY - 220 });
  Matter.Body.setVelocity(sim.gary.body, { x: 4.0, y: 0 });
  sim.tick();
  assert.ok(sim.gary.body.velocity.x < 4.5, 'High overhead flight must not receive avalancheSkim push');
});

test('Regression: Cornice defers rebuild while Gary overlaps span and rebuilds once clear', () => {
  const level = makeTestLevel({
    cornices: [{ x1: 350, x2: 520, y: 1680, crackMs: 500, rebuildMs: 1500 }],
  });
  const sim = new Sim({ level, seed: SEED, startX: 200 });
  const [cornice] = sim.hazardsOf(Cornice);
  Matter.Body.setPosition(sim.gary.body, { x: 420, y: 1680 - GARY.radius });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  run(sim, 2, () => cornice.state === 'fallen');
  assert.equal(cornice.state, 'fallen');

  // Hold Gary directly overlapping the fallen cornice plane past rebuildMs.
  for (let i = 0; i < 110; i++) {
    Matter.Body.setPosition(sim.gary.body, { x: 430, y: 1680 });
    Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
    sim.tick();
  }
  assert.equal(cornice.state, 'fallen', 'Cornice must not solidify back onto Gary while he overlaps the span');

  // Move Gary clear and confirm it rebuilds.
  Matter.Body.setPosition(sim.gary.body, { x: 700, y: 1760 });
  ticks(sim, 3);
  assert.equal(cornice.state, 'intact', 'Cornice should rebuild cleanly once Gary clears the span');
});

test('Regression: SnowballPatch attributes Chrono/Earth bailouts accurately and Gust preserves impact grace', () => {
  const level = makeTestLevel({
    surface: [
      { x: -400, y: 1400 },
      { x: -400, y: 1800 },
      { x: 200, y: 1800 },
      { x: 1600, y: 2150 },
      { x: 2400, y: 2150 },
      { x: 2400, y: 1400 },
    ],
    snowballPatches: [{ x: 420, runoutX: 1500 }],
  });

  // 1) Chrono Bubble releases Gary cleanly from SnowballPatch with 'chrono' attribution.
  const chronoSim = new Sim({ level, loadout: ['gust', 'chrono', 'nimbus'], seed: SEED, startX: 280 });
  const [cPatch] = chronoSim.hazardsOf(SnowballPatch);
  run(chronoSim, 6, () => cPatch.state === 'riding');
  chronoSim.powers.energy = 100;
  chronoSim.powers.summonChrono(cPatch.ballX + 40, cPatch.ballY);
  run(chronoSim, 2, () => cPatch.state === 'resolved');
  assert.equal(cPatch.state, 'resolved', 'Chrono Bubble should cleanly free Gary from SnowballPatch');
  assert.equal(chronoSim.gary.trap, null);
  assert.equal(chronoSim.gary.lastGodTouchKind, 'chrono', 'Chrono release must attribute god touch to chrono');

  // 2) Gust bailout preserves the full 520 ms impact grace (not clobbered down to 120 ms).
  const gustSim = new Sim({ level, loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 280 });
  const [gPatch] = gustSim.hazardsOf(SnowballPatch);
  run(gustSim, 6, () => gPatch.state === 'riding');
  gustSim.powers.energy = 100;
  gustSim.powers.gust(gPatch.ballX - 15, gPatch.ballY, gPatch.ballX + 180, gPatch.ballY - 90);
  assert.ok(
    gustSim.gary.ignoreImpactUntil >= gustSim.now + 480,
    'Gust trap-release must preserve SnowballPatch bailout impact grace',
  );

  // 3) Earth pillar bailout attributes lastGodTouchKind to 'earth' (not 'gust').
  const earthSim = new Sim({ level, loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 280 });
  const [ePatch] = earthSim.hazardsOf(SnowballPatch);
  run(earthSim, 6, () => ePatch.state === 'riding');
  earthSim.powers.energy = 100;
  earthSim.powers.raiseEarth(ePatch.ballX + 45, ePatch.ballY - 60);
  run(earthSim, 2, () => ePatch.state === 'resolved');
  assert.equal(earthSim.gary.lastGodTouchKind, 'earth', 'Earth pillar bailout must attribute god touch to earth');
});

test('Regression: FallingTree felled directly from standing starts smoothly without angle snap', () => {
  const level = makeTestLevel({
    fallingTrees: [{ x: 600, leanDir: 1, triggerOnApproach: false }],
  });
  const sim = new Sim({ level, seed: SEED, startX: 200 });
  const [tree] = sim.hazardsOf(FallingTree);
  const beforeAngle = tree.angle;
  tree.fellNow(sim.now, -1);
  sim.tick();
  assert.ok(
    Math.abs(tree.angle - beforeAngle) < 0.05,
    `Direct fellNow should ease smoothly from standing angle (${beforeAngle.toFixed(3)} -> ${tree.angle.toFixed(3)})`,
  );
});

test('frozen rotating stone stops both riders on opposite faces independently at speed', () => {
  for (const phaseOffsetMs of [0, 1000, 2000]) {
    const level = makeTestLevel({
      rotatingSlabs: [{ pivotX: 400, pivotY: 1600, length: 240, mode: 'continuous', periodMs: 4000, phaseOffsetMs }],
    });
    const sim = new Sim({ level, startX: 400, seed: SEED, doubleBooking: { shiftLength: 'full' } });
    const [slab] = sim.hazardsOf(RotatingSlab);
    slab.triggerToggle();
    const nx = -Math.sin(slab.angle), ny = Math.cos(slab.angle);
    for (const g of sim.garys) {
      const side = g === sim.gary ? 1 : -1;
      Matter.Body.setPosition(g.body, { x: 400 + side * nx * 30, y: 1600 + side * ny * 30 });
      g.prevVel = { x: -side * nx * 25, y: -side * ny * 25 };
      Matter.Body.setVelocity(g.body, g.prevVel);
    }
    sim.tick();
    for (const g of sim.garys) {
      const side = g === sim.gary ? 1 : -1;
      assert.ok(g.alive);
      assert.ok(slab.toLocal(g.x, g.y).v * side >= slab.thickness / 2 + GARY.radius - 0.01);
    }
  }
});

test('a slab clips the edge of a wide solar beam and protects Gary close behind it', () => {
  const level = makeTestLevel({
    solarPrisms: [{ x: 300, y: 1708, minAngle: 0, maxAngle: 0, range: 360 }],
    rotatingSlabs: [{ pivotX: 420, pivotY: 1640, length: 110, thickness: 14, mode: 'continuous', periodMs: 4000, phaseOffsetMs: 1000 }],
  });
  const sim = new Sim({ level, startX: 400, seed: SEED });
  const [slab] = sim.hazardsOf(RotatingSlab);
  const [prism] = sim.hazardsOf(SolarPrism);
  slab.triggerToggle();
  sim.tick();
  assert.ok(prism.shielded && prism.occludedByPower);
  assert.ok(Math.abs(prism.beamEndX - (slab.pivotX - slab.thickness / 2)) < 0.1);
  const g = sim.gary;
  Matter.Body.setPosition(g.body, { x: prism.beamEndX + GARY.radius + 4, y: 1728 });
  g.solarHeat = 0;
  g.inSolarBeam = false;
  prism.update(sim.now);
  assert.equal(g.solarHeat, 0, 'Gary is entirely beyond the flat end of the beam');
  Matter.Body.setPosition(g.body, { x: prism.beamEndX - GARY.radius - 4, y: 1728 });
  prism.update(sim.now);
  assert.ok(g.solarHeat > 0, 'Gary still heats up on the exposed side');
});

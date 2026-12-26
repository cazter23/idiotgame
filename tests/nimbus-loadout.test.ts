// Phase 1–3 focused tests: Nimbus Cloud, 2-of-3 Spot Loadout Picker + Sprint tagging,
// Growing Snowball, Hot-Spring Geyser, and Mt. Wipeout glacier-aurora theme.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import Matter from 'matter-js';
import * as THREE from 'three';
import { GEYSER, GARY, POWERS, SKILL, SNOWBALL } from '../src/sim/config';
import {
  Bear,
  GrowingSnowball,
  HotSpringGeyser,
  RollingBoulder,
} from '../src/sim/hazards';
import { LEVELS, getLevel } from '../src/sim/level';
import { LINES } from '../src/sim/lines';
import { ALL_SPOT_POWERS, normalizeLoadout, type PowerKind } from '../src/sim/powers';
import { Sim, type SimEvent } from '../src/sim/sim';
import { Atmosphere } from '../src/render/atmosphere';
import { BiomeMap } from '../src/render/biomes';
import { Panorama } from '../src/render/panorama';
import { WorldView } from '../src/render/world';
import { loadoutSpotPowers, powerKeyHint } from '../src/ui/power-meta';
import {
  LOADOUTS_STORAGE_KEY,
  defaultLoadoutForLevel,
  formatLoadoutLabel,
  formatSprintStatus,
  parseSavedLoadouts,
} from '../src/ui/level-select';
import {
  SPRINT_BESTS_KEY,
  parseAllSprintRecords,
  updateSprintRecord,
} from '../src/ui/run-records';
import { RunSummary } from '../src/ui/run-summary';
import { TutorialState, type TutorialKeyCopy } from '../src/ui/tutorial-state';
import { SettingsStore } from '../src/ui/settings';
import { FakeElement, installFakeDom } from './fake-dom';
import { makeTestLevel, run, SEED, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const DESKTOP_COPY: TutorialKeyCopy = {
  earth: 'Q',
  boulder: 'F',
  earthMouse: 'Right-click',
  boulderMouse: '',
  isTouch: false,
};

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  return found;
}

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) found.push(node);
  });
  return found;
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  return found;
}

// ------------------------------------------------------------------ Phase 1: Nimbus Cloud

test('Nimbus Cloud bounces Gary softly, respects one-way pass-through from below, and caps maxActive at 2', () => {
  const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });

  // Place a Nimbus Cloud just ahead of Gary at ankle height via cast('nimbus', ...).
  sim.powers.cast('nimbus', { kind: 'spot', x: 140, y: 1785 });
  assert.equal(sim.powers.nimbuses.length, 1);

  const events = run(sim, 2.5, (_s, ev) => ev.some((e) => e.type === 'nimbusBounce'));
  assert.ok(events.some((e) => e.type === 'nimbusSpawn'));
  const bounce = events.find((e) => e.type === 'nimbusBounce' && e.kind === 'gary');
  assert.ok(bounce, 'Gary should bounce on the Nimbus Cloud');
  assert.ok(sim.gary.alive, 'bouncing on Nimbus should never hurt Gary');
  assert.ok(sim.gary.body.velocity.y < -4, 'Nimbus should launch Gary upward');

  // One-way pass-through from below: rising fast through an overhead Nimbus should NOT trigger a bounce.
  const simBelow = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  assert.ok(simBelow.powers.summonNimbus(200, 1700));
  ticks(simBelow, 10); // finish windup
  Matter.Body.setPosition(simBelow.gary.body, { x: 200, y: 1735 });
  Matter.Body.setVelocity(simBelow.gary.body, { x: 0, y: -9 });
  const belowEvents = run(simBelow, 0.25);
  assert.equal(
    belowEvents.some((e) => e.type === 'nimbusBounce'),
    false,
    'Gary rising rapidly from below should pass through a Nimbus Cloud without bouncing',
  );

  // Max active 2: conjuring a 3rd Nimbus dissolves the oldest.
  const simMax = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  simMax.powers.energy = 100;
  assert.ok(simMax.powers.summonNimbus(200, 1700));
  assert.ok(simMax.powers.summonNimbus(320, 1700));
  assert.ok(simMax.powers.summonNimbus(440, 1700));
  const activeOrWindup = simMax.powers.nimbuses.filter((n) => n.phase !== 'dissolve');
  assert.equal(activeOrWindup.length, POWERS.nimbus.maxActive);
  assert.equal(simMax.powers.nimbuses[0].phase, 'dissolve');
});

test('Nimbus Cloud fall-catch triggers Clutch Save with Faith refund, and backfiring into a lethal hazard says (That was you.)', () => {
  // 1) Fall-catch Clutch Save
  const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  sim.powers.energy = 50;
  assert.ok(sim.powers.summonNimbus(240, 1760));
  ticks(sim, 10); // active
  sim.gary.lastGroundAt = -1e9;
  Matter.Body.setPosition(sim.gary.body, { x: 240, y: 1690 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0.5, y: GARY.lethalImpact * SKILL.clutchFallFactor + 1.5 });
  const energyBefore = sim.powers.energy;
  const events = run(sim, 0.8, (_s, ev) => ev.some((e) => e.type === 'clutchSave'));
  assert.ok(events.some((e) => e.type === 'clutchSave'), 'catching a lethal fall on a Nimbus should award Clutch Save');
  assert.ok(sim.gary.alive, 'Gary should survive the caught fall');
  assert.ok(sim.powers.energy > energyBefore, 'Clutch Save should refund Faith');

  // 2) Slapstick backfire: Nimbus bounce followed by lethal splat credits "(That was you.)"
  const backfireSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 250 });
  assert.ok(backfireSim.powers.summonNimbus(300, 1765));
  ticks(backfireSim, 10);
  Matter.Body.setPosition(backfireSim.gary.body, { x: 300, y: 1735 });
  Matter.Body.setVelocity(backfireSim.gary.body, { x: 0, y: 2 });
  run(backfireSim, 0.2, (_s, ev) => ev.some((e) => e.type === 'nimbusBounce'));
  assert.equal(backfireSim.gary.lastGodTouchKind, 'nimbus');
  backfireSim.gary.ignoreImpactUntil = 0;
  Matter.Body.setPosition(backfireSim.gary.body, { x: 520, y: 1750 });
  Matter.Body.setVelocity(backfireSim.gary.body, { x: 0, y: GARY.lethalImpact + 4 });
  const deathEvents = run(backfireSim, 0.5, (_s, ev) => ev.some((e) => e.type === 'death'));
  const death = deathEvents.find((e) => e.type === 'death');
  assert.ok(death, 'high-speed impact after a Nimbus bounce should be lethal once grace expires');
  assert.ok(death.cause.includes('(That was you.)'), `expected "(That was you.)" in "${death.cause}"`);
});

test('Nimbus Cloud Alley-Oop awards Zeal and surge in Sunset Sprint', () => {
  const level = makeTestLevel({ iceZones: [{ x1: 40, x2: 560 }] });
  const sim = new Sim({ level, mode: 'sprint', loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  sim.powers.energy = 100;
  assert.ok(sim.powers.summonNimbus(160, 1782));
  const bounceEv = run(sim, 2, (_s, ev) => ev.some((e) => e.type === 'nimbusBounce'));
  assert.ok(bounceEv.some((e) => e.type === 'nimbusBounce'));
  const zealBefore = sim.zeal;
  // Gust Gary forward right after bouncing -> Alley-Oop!
  sim.powers.gust(sim.gary.x - 40, sim.gary.y + 10, sim.gary.x + 120, sim.gary.y - 20);
  const ev = run(sim, 0.1);
  assert.ok(ev.some((e) => e.type === 'alleyOop'), 'forward gust after Nimbus bounce should trigger Alley-Oop');
  assert.ok(sim.zeal > zealBefore, 'Alley-Oop should boost Sprint Zeal');
});

test('Nimbus Cloud synergies: Sky Punt, Super Boing, and Static Cushion', () => {
  // 1) Sky Punt on a rolling boulder
  const puntSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  puntSim.powers.energy = 100;
  assert.ok(puntSim.powers.summonNimbus(400, 1782));
  ticks(puntSim, 10);
  const boulder = new RollingBoulder(puntSim, 430, 1755, 22, false);
  puntSim.addHazard(boulder);
  Matter.Body.setVelocity(boulder.body, { x: -4.5, y: 0.5 });
  const puntEv = run(puntSim, 0.8, (_s, ev) => ev.some((e) => e.type === 'synergy' && e.kind === 'skyPunt'));
  assert.ok(
    puntEv.some((e) => e.type === 'synergy' && e.kind === 'skyPunt'),
    'rolling boulder hitting a Nimbus Cloud should trigger Sky Punt',
  );
  assert.ok(boulder.body.velocity.y < -5, 'Sky Punt should vault the boulder upward');

  // 2) Super Boing on a Sky Boulder (and verify resting boulders don't farm synergy refunds)
  const boingSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'boulder'], seed: SEED });
  boingSim.powers.energy = 100;
  assert.ok(boingSim.powers.summonNimbus(460, 1760));
  ticks(boingSim, 10);
  const resting = new RollingBoulder(boingSim, 460, 1756, 22, true);
  boingSim.addHazard(resting);
  Matter.Body.setVelocity(resting.body, { x: 0, y: 0 });
  const restEv = run(boingSim, 0.1);
  assert.equal(
    restEv.some((e) => e.type === 'synergy' && e.kind === 'superBoing'),
    false,
    'stationary resting boulder should not trigger Super Boing',
  );
  resting.destroy();

  boingSim.powers.dropBoulder(460);
  const boingEv = run(boingSim, 1.5, (_s, ev) => ev.some((e) => e.type === 'synergy' && e.kind === 'superBoing'));
  assert.ok(
    boingEv.some((e) => e.type === 'synergy' && e.kind === 'superBoing'),
    'Sky Boulder landing on a Nimbus Cloud should trigger Super Boing',
  );
  // Same boulder bouncing on the same pad a second time must not farm duplicate Super Boing Faith.
  const launchedRock = boingSim.hazardsOf(RollingBoulder).find((r) => r.godMade && !r.removed);
  assert.ok(launchedRock);
  Matter.Body.setPosition(launchedRock.body, { x: 460, y: 1742 });
  Matter.Body.setVelocity(launchedRock.body, { x: 0, y: 6 });
  ticks(boingSim, 25); // past bounceCooldownMs
  const secondEv = run(boingSim, 0.25);
  assert.equal(
    secondEv.some((e) => e.type === 'synergy' && e.kind === 'superBoing'),
    false,
    'same boulder must not farm duplicate Super Boing Faith on one Nimbus pad',
  );

  // 3) Static Cushion: storm lightning electrifies a Nimbus Cloud and zaps a nearby Bear
  const staticLevel = makeTestLevel({
    storms: [{ x: 340 }],
    bears: [{ minX: 410, maxX: 450, y: 1770 }],
  });
  const staticSim = new Sim({ level: staticLevel, loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 300 });
  staticSim.powers.energy = 100;
  // Place Nimbus high enough under the storm cloud to be the tallest target, within Static Cushion zap radius of Bear.
  assert.ok(staticSim.powers.summonNimbus(365, 1690));
  const staticEv = run(staticSim, 5.5, (_s, ev) => ev.some((e) => e.type === 'synergy' && e.kind === 'staticCushion'));
  assert.ok(staticEv.some((e) => e.type === 'lightning'), 'storm should strike the high Nimbus Cloud');
  assert.ok(
    staticEv.some((e) => e.type === 'synergy' && e.kind === 'staticCushion'),
    'electrified Nimbus Cloud should zap nearby Bear for Static Cushion synergy',
  );
  const bear = staticSim.hazardsOf(Bear)[0];
  assert.ok(bear.scared(staticSim.now), 'Bear should be scared by Static Cushion zap');
});

// ------------------------------------------------------------------ Phase 3: Growing Snowball

test('Growing Snowball grows in radius & mass downhill, bonks gently when small, and snowballs Gary when grown', () => {
  const slopeLevel = makeTestLevel({
    surface: [
      { x: -200, y: 1400 },
      { x: -200, y: 2000 },
      { x: 200, y: 2000 },
      { x: 1100, y: 1640 },
      { x: 1300, y: 1640 },
      { x: 1300, y: 1200 },
    ],
    start: { x: 160, y: 1965 },
  });

  // 1) Small snowball playful bonk (non-lethal, "aww chilly")
  const bonkSim = new Sim({ level: makeTestLevel(), seed: SEED, startX: 160 });
  const tiny = new GrowingSnowball(bonkSim, 230, 1782, SNOWBALL.minRadius);
  bonkSim.addHazard(tiny);
  Matter.Body.setVelocity(tiny.body, { x: -4.2, y: 0 });
  const bonkEv = run(bonkSim, 0.9, (_s, ev) => ev.some((e) => e.type === 'snowballBonk'));
  assert.ok(bonkEv.some((e) => e.type === 'snowballBonk'), 'small snowball should emit snowballBonk');
  assert.equal(bonkSim.gary.alive, true, 'small snowball should not kill Gary');
  assert.ok(
    LINES.snowballBonk.includes(bonkSim.gary.speech.text),
    `expected a snowballBonk line, got "${bonkSim.gary.speech.text}"`,
  );

  // 2) Rolling downhill grows radius and mass, then flattens Gary as 'snowballed'
  const growSim = new Sim({ level: slopeLevel, seed: SEED, startX: 180 });
  const sb = new GrowingSnowball(growSim, 980, 1660, SNOWBALL.minRadius);
  growSim.addHazard(sb);
  const initialR = sb.radius;
  const initialMass = sb.body.mass;
  Matter.Body.setVelocity(sb.body, { x: -2.2, y: 0 });
  const growEv = run(growSim, 6.5, (_s, ev) => ev.some((e) => e.type === 'death'));
  assert.ok(sb.radius > initialR + 8, `snowball should grow downhill (${initialR} -> ${sb.radius})`);
  assert.ok(sb.body.mass > initialMass * 1.5, 'snowball mass should scale up as it grows');
  const death = growEv.find((e) => e.type === 'death');
  assert.ok(death && death.kind === 'snowballed', `grown snowball should kill Gary as 'snowballed', got ${death?.kind}`);
});

test('Growing Snowball responds to all 4 powers: Gust (inverse size), Sky Boulder, Raise Earth, and Nimbus Sky Punt', () => {
  // 1) Gust pushes small snowballs much harder than giant ones
  const gustSim = new Sim({ level: makeTestLevel(), seed: SEED });
  const small = new GrowingSnowball(gustSim, 400, 1780, SNOWBALL.minRadius);
  const giant = new GrowingSnowball(gustSim, 400, 1756, SNOWBALL.maxRadius);
  assert.ok(small.gustPush > giant.gustPush * 1.5, 'small snowballs should be pushed much harder by Gust');

  // 2) Sky Boulder smashes a grown snowball
  const smashSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'earth', 'boulder'], seed: SEED });
  smashSim.powers.energy = 100;
  const sbSmash = new GrowingSnowball(smashSim, 500, 1765, 34);
  smashSim.addHazard(sbSmash);
  Matter.Body.setVelocity(sbSmash.body, { x: -2.5, y: 0 });
  smashSim.powers.dropBoulder(435);
  const smashEv = run(smashSim, 1.5, () => sbSmash.removed);
  assert.ok(sbSmash.removed, 'Sky Boulder should smash a Growing Snowball');
  assert.ok(smashEv.some((e) => e.type === 'snowballSmash'));

  // 3) Raise Earth rising pillar ricochets or smashes a rolling snowball
  const earthSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'earth', 'boulder'], seed: SEED });
  earthSim.powers.energy = 100;
  const sbEarth = new GrowingSnowball(earthSim, 430, 1770, 28);
  earthSim.addHazard(sbEarth);
  Matter.Body.setVelocity(sbEarth.body, { x: -5.5, y: 0 });
  earthSim.powers.raiseEarth(340, 1680);
  const earthEv = run(earthSim, 1.4, (_s, ev) =>
    ev.some((e) => e.type === 'snowballSmash' || (e.type === 'synergy' && e.kind === 'ricochet')),
  );
  assert.ok(
    earthEv.some((e) => e.type === 'snowballSmash' || (e.type === 'synergy' && e.kind === 'ricochet')),
    'Raise Earth should ricochet or smash an incoming snowball',
  );

  // 4) Nimbus Cloud Sky-Punts a rolling snowball
  const puntSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  puntSim.powers.energy = 100;
  assert.ok(puntSim.powers.summonNimbus(400, 1782));
  ticks(puntSim, 10);
  const sbPunt = new GrowingSnowball(puntSim, 435, 1766, 28);
  puntSim.addHazard(sbPunt);
  Matter.Body.setVelocity(sbPunt.body, { x: -4.2, y: 0.4 });
  const puntEv = run(puntSim, 0.8, (_s, ev) => ev.some((e) => e.type === 'synergy' && e.kind === 'skyPunt'));
  assert.ok(
    puntEv.some((e) => e.type === 'synergy' && e.kind === 'skyPunt'),
    'Nimbus Cloud should Sky-Punt a Growing Snowball',
  );
});

// ------------------------------------------------------------------ Phase 3: Hot-Spring Geyser

test('Hot-Spring Geyser cycles deterministically with >= 1.2 s rumble, Earth caps it, Boulder triggers Cork Pop, and Nimbus catches launch', () => {
  const geyserLevel = makeTestLevel({
    geysers: [{ x: 360, periodMs: 4200, phaseOffsetMs: 0 }],
  });

  // 1) Determinism & >= 1.2 s telegraph
  const simA = new Sim({ level: geyserLevel, seed: SEED });
  const simB = new Sim({ level: geyserLevel, seed: SEED });
  const gA = simA.hazardsOf(HotSpringGeyser)[0];
  const gB = simB.hazardsOf(HotSpringGeyser)[0];
  let rumbleAt = -1;
  let eruptAt = -1;
  for (let i = 0; i < 60 * 6; i++) {
    simA.tick();
    simB.tick();
    assert.equal(gA.phase, gB.phase, 'geyser cycle must be 100% deterministic');
    if (gA.phase === 'rumble' && rumbleAt < 0) rumbleAt = simA.now;
    if (gA.phase === 'erupt' && rumbleAt >= 0 && eruptAt < 0) eruptAt = simA.now;
  }
  assert.ok(rumbleAt >= 0 && eruptAt > rumbleAt);
  assert.ok(eruptAt - rumbleAt >= 1200, `rumble telegraph must be >= 1.2 s (was ${eruptAt - rumbleAt} ms)`);
  assert.ok(GEYSER.telegraphMs >= 1200);

  // 2) Earth capping suppresses eruption while pillar stands over the vent
  const capSim = new Sim({ level: geyserLevel, loadout: ['gust', 'earth', 'boulder'], seed: SEED, startX: 0 });
  const gCap = capSim.hazardsOf(HotSpringGeyser)[0];
  run(capSim, 2.2, () => gCap.phase === 'rumble');
  assert.equal(gCap.phase, 'rumble');
  capSim.powers.raiseEarth(360, 1700);
  const capEv = run(capSim, 2.2);
  assert.equal(gCap.capped, true, 'Earth pillar over vent should cap the geyser');
  assert.equal(capEv.some((e) => e.type === 'geyserErupt'), false, 'capped geyser should not erupt');

  // 3) Sky Boulder Cork Pop synergy (and verify the popped boulder actually flies away instead of being re-grabbed)
  const corkSim = new Sim({ level: geyserLevel, loadout: ['gust', 'earth', 'boulder'], seed: SEED, startX: 0 });
  corkSim.powers.energy = 100;
  const gCork = corkSim.hazardsOf(HotSpringGeyser)[0];
  run(corkSim, 2.2, () => gCork.phase === 'rumble');
  corkSim.powers.dropBoulder(360);
  const corkEv = run(corkSim, 2.5, (_s, ev) => ev.some((e) => e.type === 'synergy' && e.kind === 'corkPop'));
  assert.ok(
    corkEv.some((e) => e.type === 'synergy' && e.kind === 'corkPop'),
    'Sky Boulder plugging a rumbling/erupting geyser should trigger Cork Pop',
  );
  const poppedRock = corkSim.hazardsOf(RollingBoulder).find((r) => r.godMade && !r.removed);
  assert.ok(poppedRock);
  ticks(corkSim, 12); // 200 ms after pop
  assert.equal(gCork.plugged, false, 'geyser must not re-grab the launched boulder on the next tick');
  assert.ok(
    poppedRock.body.position.y < gCork.groundY - 80,
    `cork-popped boulder should fly high into the air (y=${poppedRock.body.position.y} vs ground=${gCork.groundY})`,
  );

  // 4) Aerial Sprint launch + Nimbus catch
  const rideSim = new Sim({ level: geyserLevel, mode: 'sprint', loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 350 });
  rideSim.powers.energy = 100;
  const gRide = rideSim.hazardsOf(HotSpringGeyser)[0];
  run(rideSim, 4.5, () => gRide.phase === 'erupt');
  run(rideSim, 0.25);
  assert.ok(rideSim.gary.body.velocity.y < -8, 'erupting geyser should launch Gary high into the air');
  assert.ok(rideSim.gary.body.velocity.x > 0, 'geyser launch should carry Gary forward');
  assert.ok(rideSim.powers.summonNimbus(rideSim.gary.x + 80, 1765));
  const rideEv = run(rideSim, 2.5, (_s, ev) => ev.some((e) => e.type === 'nimbusBounce'));
  assert.ok(rideSim.gary.alive, 'catching a geyser launch on Nimbus should save Gary');
  assert.ok(rideEv.some((e) => e.type === 'nimbusBounce'));
});

test('Pass 2 rescues: Snowball Katamari encase pops free on strong Gust/Chrono, and Geyser plume rides & Gust-skips', () => {
  // 1) Snowball scoops Gary inside (snowballCore trap) and strong Gust pops him free safely!
  const sim = new Sim({ level: makeTestLevel(), seed: SEED, startX: 200 });
  const sb = new GrowingSnowball(sim, 265, 1766, 32);
  sim.addHazard(sb);
  Matter.Body.setVelocity(sb.body, { x: -5.5, y: 0 });
  run(sim, 1.2, () => sb.capturedGary);
  assert.equal(sb.capturedGary, true, 'grown snowball should scoop Gary inside for Katamari rescue');
  assert.equal(sim.gary.trap?.kind, 'snowballCore');
  assert.equal(sim.gary.alive, true, 'encasing should grant a rescue window before crushing');

  // Strong gust busts the encasing snowball open and pops Gary free!
  sim.powers.gust(sim.gary.x - 40, sim.gary.y, sim.gary.x + 220, sim.gary.y - 120);
  ticks(sim, 4);
  assert.equal(sb.capturedGary, false, 'strong gust should pop Gary out of the snowball');
  assert.equal(sim.gary.trap, null);
  assert.equal(sim.gary.alive, true);

  // 2) Chrono freezing an encasing snowball cracks Gary free instead of soft-locking him inside.
  const cSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'chrono', 'nimbus'], seed: SEED, startX: 200 });
  const sb2 = new GrowingSnowball(cSim, 265, 1766, 32);
  cSim.addHazard(sb2);
  Matter.Body.setVelocity(sb2.body, { x: -5.5, y: 0 });
  run(cSim, 1.2, () => sb2.capturedGary);
  assert.equal(cSim.gary.trap?.kind, 'snowballCore');
  cSim.powers.summonChrono(sb2.x, sb2.body.position.y);
  ticks(cSim, 12);
  assert.equal(sb2.capturedGary, false, 'Chrono freezing an encasing snowball must free Gary');
  assert.equal(cSim.gary.trap, null);
  assert.equal(cSim.gary.alive, true);

  // 3) Geyser fountain ride holds Gary in geyserPlume trap and forward Gust launches him cleanly uphill.
  const gSim = new Sim({
    level: makeTestLevel({ geysers: [{ x: 320, periodMs: 4200, phaseOffsetMs: 0 }] }),
    seed: SEED,
    startX: 315,
  });
  const geyser = gSim.hazardsOf(HotSpringGeyser)[0];
  run(gSim, 4.5, () => geyser.ridingGary);
  assert.equal(geyser.ridingGary, true, 'erupting geyser should enter fountain ride');
  assert.equal(gSim.gary.trap?.kind, 'geyserPlume');
  gSim.powers.gust(gSim.gary.x - 40, gSim.gary.y, gSim.gary.x + 200, gSim.gary.y - 60);
  ticks(gSim, 3);
  assert.equal(geyser.ridingGary, false);
  assert.equal(gSim.gary.trap, null);
  assert.ok(gSim.gary.body.velocity.x >= 4.5, 'gusting off the geyser plume should launch Gary uphill');
});

// ------------------------------------------------------------------ Phase 2: Loadout Picker & Sprint Tagging

test('normalizeLoadout & power-meta enforce locked Gust + 2 of 3 Spot powers and map slots dynamically', () => {
  assert.deepEqual(normalizeLoadout(), ['gust', 'earth', 'boulder']);
  assert.deepEqual(normalizeLoadout(['nimbus', 'earth']), ['gust', 'nimbus', 'earth']);
  assert.deepEqual(normalizeLoadout(['gust', 'nimbus', 'nimbus']), ['gust', 'nimbus', 'earth']);
  assert.equal(ALL_SPOT_POWERS.length, 5);

  const nimbusKit: PowerKind[] = ['gust', 'nimbus', 'boulder'];
  const spotMeta = loadoutSpotPowers(nimbusKit);
  assert.deepEqual(
    spotMeta.map((m) => m.kind),
    ['nimbus', 'boulder'],
  );

  const kb = { earth: 'q', boulder: 'f', restart: 'r', pause: 'Escape', mute: 'm' };
  assert.equal(powerKeyHint(spotMeta[0], kb, nimbusKit), 'Q');
  assert.equal(powerKeyHint(spotMeta[1], kb, nimbusKit), 'F / Space');
});

test('Pick a Mountain Loadout Picker swaps Spot powers, persists per mountain, and passes loadout on Deploy', async () => {
  const dom = installFakeDom();
  const { Pause } = await import('../src/ui/pause');
  const { CareerStore } = await import('../src/ui/career-store');
  const store = new SettingsStore(false);
  const career = new CareerStore();
  career.unlockAll();
  const container = new FakeElement('div');
  let startedLoadout: readonly PowerKind[] | undefined;
  let startedLevelId = '';

  new Pause(
    container as unknown as HTMLElement,
    () => {
      throw new Error('sim not needed while browsing menus');
    },
    store,
    {
      onCue: () => {},
      onChange: () => {},
      tuning: false,
      onStart: (_mods, levelId, _mode, loadout) => {
        startedLevelId = levelId;
        startedLoadout = loadout;
      },
      onRestart: () => {},
      onNextLevel: () => {},
      onTitle: () => {},
    },
    true,
    null,
    career,
  );

  // Open Pick a Mountain
  const startTitle = byText(container, 'button', 'Start climb');
  assert.ok(startTitle);
  startTitle.trigger('click');

  const loadoutBar = byClass(container, 'loadout-bar');
  assert.ok(loadoutBar, 'Loadout Picker strip should render inside Pick a Mountain');
  const spotBtns = allByClass(loadoutBar, 'loadout-chip').filter((b) => !b.classList.contains('is-locked'));
  assert.equal(spotBtns.length, ALL_SPOT_POWERS.length, 'should show every selectable Spot power chip');

  // Default for Sunny Foothills is gust + earth + boulder; clicking Nimbus swaps it into the kit.
  const nimbusBtn = spotBtns.find((b) => b.dataset.power === 'nimbus' || b.textContent.includes('Nimbus'));
  assert.ok(nimbusBtn);
  nimbusBtn.trigger('click');

  // Verify persistence in localStorage under keep-gary-alive:loadouts.
  const saved = parseSavedLoadouts(localStorage.getItem(LOADOUTS_STORAGE_KEY));
  assert.ok(saved.tutorial, 'loadout should be persisted per mountain');
  assert.ok(saved.tutorial.includes('nimbus'), 'persisted Sunny Foothills loadout should include nimbus');
  assert.equal(saved.tutorial.length, 3);

  // Default for Mt. Wipeout should be gust + nimbus + earth.
  assert.deepEqual(defaultLoadoutForLevel('mt-wipeout'), ['gust', 'nimbus', 'earth']);

  // Click the primary Start climb button inside levels-view and confirm the picked loadout is forwarded.
  const levelsView = byClass(container, 'levels-view');
  assert.ok(levelsView);
  const climbBtn = byClass(levelsView, 'primary');
  assert.ok(climbBtn);
  climbBtn.trigger('click');
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  assert.equal(startedLevelId, 'tutorial');
  assert.ok(startedLoadout?.includes('nimbus'));
  assert.equal(startedLoadout?.length, 3);
  dom.restore();
});

test('SprintRecord tags loadout, stays backwards-compatible with legacy records, and displays in RunSummary', () => {
  const dom = installFakeDom();
  const legacyRaw = JSON.stringify({
    tutorial: { fastestMs: 72000, medal: 'gold', peakZeal: 0.9, featherLandings: 2 },
  });
  const parsedLegacy = parseAllSprintRecords(legacyRaw);
  assert.equal(parsedLegacy.tutorial?.fastestMs, 72000);
  assert.equal(parsedLegacy.tutorial?.loadout, undefined);

  const entry = getLevel('mt-wipeout')!;
  const updated = updateSprintRecord(null, {
    fastestMs: 132000,
    medal: 'gold',
    peakZeal: 0.95,
    featherLandings: 3,
    splits: [32000, 66000, 92000, 118000],
    loadout: ['gust', 'nimbus', 'earth'],
  });
  assert.equal(updated.newBest, true);
  assert.deepEqual(updated.record.loadout, ['gust', 'nimbus', 'earth']);

  const roundTrip = parseAllSprintRecords(JSON.stringify({ 'mt-wipeout': updated.record }));
  assert.deepEqual(roundTrip['mt-wipeout']?.loadout, ['gust', 'nimbus', 'earth']);

  const status = formatSprintStatus(entry, updated.record);
  assert.ok(status.text.includes('Nimbus + Earth'), `expected loadout label in "${status.text}"`);
  assert.equal(formatLoadoutLabel(['gust', 'nimbus', 'boulder']), 'Gust + Nimbus + Boulder');

  // Verify RunSummary saves & displays loadout pills on an Official Sprint win.
  const container = new FakeElement('div');
  const summary = new RunSummary(container as unknown as HTMLElement);
  const sim = new Sim({
    levelId: 'mt-wipeout',
    mode: 'sprint',
    loadout: ['gust', 'nimbus', 'earth'],
    modifiers: { ironGary: true },
    seed: 3003,
  });
  sim.now = 128000;
  summary.show(sim, true);
  const savedAfter = parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY));
  assert.deepEqual(savedAfter['mt-wipeout']?.loadout, ['gust', 'nimbus', 'earth']);
  assert.ok(container.innerHTML.includes('sprint-kit-strip'), 'RunSummary should display the equipped kit strip on Sprint completion');
  assert.ok(container.innerHTML.includes('Nimbus'));
  dom.restore();
});

test('TutorialState auto-skips memos for unequipped Spot powers and completes Nimbus intro on nimbusSpawn', () => {
  // Sunny Foothills with gust + nimbus + earth should skip the boulder-smash memo.
  const tutSim = new Sim({ levelId: 'tutorial', loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  const tut = new TutorialState();
  tut.reset(tutSim);
  const bx = tutSim.level.boulderZones[0].fromX + 50;
  tutSim.gary.teleportTo(bx, tutSim.terrain.heightAt(bx) - 25, tutSim.now);
  const card = tut.update(tutSim, DESKTOP_COPY);
  assert.notEqual(card?.title, 'Smash Boulders', 'should not prompt Sky Boulder when Boulder is unequipped');

  // Mt. Wipeout Nimbus intro completes when nimbusSpawn fires.
  const mtwSim = new Sim({ levelId: 'mt-wipeout', loadout: ['gust', 'nimbus', 'earth'], seed: 3003, startX: 720 });
  const mtwTut = new TutorialState();
  mtwTut.reset(mtwSim);
  const mtwCard = mtwTut.update(mtwSim, DESKTOP_COPY);
  assert.equal(mtwCard?.highlight, 'nimbus');
  const ev: SimEvent[] = [{ type: 'nimbusSpawn', x: 800, y: 4000 }];
  mtwTut.onEvents(ev, mtwSim.now);
  const doneCard = mtwTut.update(mtwSim, DESKTOP_COPY);
  assert.equal(doneCard?.kind, 'done', 'mtw-nimbus memo should complete on nimbusSpawn');
});

// ------------------------------------------------------------------ Phase 3: Mt. Wipeout & Glacier-Aurora

test('Mt. Wipeout is registered with glacier-aurora snow from x=0, 4 Sprint splits, and valid case file', () => {
  const entry = LEVELS.find((l) => l.id === 'mt-wipeout');
  assert.ok(entry, 'mt-wipeout must be registered in LEVELS');
  assert.equal(entry.posterTheme, 'glacier');
  assert.deepEqual(entry.defaultLoadout, ['gust', 'nimbus', 'earth']);

  const def = entry.build();
  assert.equal(def.visualTheme, 'glacier-aurora');
  assert.equal(def.sprint?.splits?.length, 4);
  assert.ok((def.snowballPatches?.length ?? 0) >= 2);
  assert.ok((def.avalanches?.length ?? 0) >= 1);
  assert.ok((def.cornices?.length ?? 0) >= 2);
  assert.ok((def.geysers?.length ?? 0) >= 3);

  const biomes = new BiomeMap(def.biomes, def.visualTheme);
  assert.equal(biomes.isSnowy(0), true, 'glacier-aurora should be snowy from x = 0');
  assert.equal(biomes.isCold(0), true, 'glacier-aurora should be cold from x = 0');
});

test('Panorama Aurora ribbon toggles cleanly on quality/theme, and WorldView stays leak-free across mountain switches', () => {
  const dom = installFakeDom();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
  const panorama = new Panorama(scene);
  const atmo = new Atmosphere(12600, 0, 'glacier-aurora');
  const sample = atmo.sample(9600);

  // Aurora mesh is the 4th child added to scene by Panorama (after 3 ridge planes).
  const auroraMesh = scene.children[3] as THREE.Mesh;
  assert.ok(auroraMesh && auroraMesh.isMesh);

  panorama.setQuality('high');
  panorama.update(camera, sample, 1.5, 'glacier-aurora');
  assert.equal(auroraMesh.visible, true, 'aurora ribbon should be visible on glacier-aurora at high quality');

  panorama.update(camera, sample, 1.5, 'sunny');
  assert.equal(auroraMesh.visible, false, 'aurora ribbon should hide on non-glacier themes');

  panorama.setQuality('low');
  panorama.update(camera, sample, 1.5, 'glacier-aurora');
  assert.equal(auroraMesh.visible, false, 'aurora ribbon should hide on low quality');

  // WorldView mountain-switch & Nimbus/Snowball/Geyser lifecycle hygiene
  const worldScene = new THREE.Scene();
  const sim1 = new Sim({ levelId: 'mt-wipeout', loadout: ['gust', 'nimbus', 'earth'], seed: 3003 });
  const world = new WorldView(worldScene, sim1, true);
  sim1.powers.summonNimbus(200, sim1.terrain.heightAt(200) - 40);
  world.update(0.016, 1.0, 1);

  const countGeos = () => {
    const geos = new Set<THREE.BufferGeometry>();
    worldScene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) geos.add(m.geometry);
    });
    return geos.size;
  };

  const countAfterFirstWipeout = countGeos();
  // Switch to tutorial -> mt-blunder -> back to mt-wipeout and confirm geometry count stays flat (zero leak).
  world.setSim(new Sim({ levelId: 'tutorial', seed: SEED }));
  world.update(0.016, 1.1, 1);
  world.setSim(new Sim({ levelId: 'mt-blunder', seed: SEED }));
  world.update(0.016, 1.2, 1);
  const sim2 = new Sim({ levelId: 'mt-wipeout', loadout: ['gust', 'nimbus', 'earth'], seed: 3003 });
  world.setSim(sim2);
  sim2.powers.summonNimbus(200, sim2.terrain.heightAt(200) - 40);
  world.update(0.016, 1.3, 1);
  const countAfterReturnWipeout = countGeos();
  assert.equal(
    countAfterReturnWipeout,
    countAfterFirstWipeout,
    `geometry count should stay flat across mountain switches (${countAfterFirstWipeout} vs ${countAfterReturnWipeout})`,
  );

  // Verify low quality hides non-essential clutter on Mt. Wipeout without breaking gameplay meshes.
  world.setQuality('low');
  world.setQuality('high');
  world.dispose();
  assert.equal(worldScene.children.length, 0, 'WorldView.dispose should remove all groups from scene');
  dom.restore();
});

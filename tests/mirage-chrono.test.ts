import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import Matter from 'matter-js';
import * as THREE from 'three';
import { POWERS, QUICKSAND, SOLAR_PRISM } from '../src/sim/config';
import {
  applyClimbWin,
  parseCareerState,
  type ClimbWinSnapshot,
} from '../src/sim/citations';
import {
  Bear,
  BounceMushroom,
  ChomperPlant,
  CrumbleBridge,
  DustDevil,
  GrowingSnowball,
  HotSpringGeyser,
  LavaBomb,
  LavaPit,
  MovingPlatform,
  QuicksandPit,
  RollingBoulder,
  SolarPrism,
  StormCloud,
  SunPendulum,
  ThermalUpdraft,
} from '../src/sim/hazards';
import { buildLevel, getLevel, LEVELS, resolveSprintSplits } from '../src/sim/level';
import {
  CAMPAIGN_ORDER,
  computeCareerRank,
  HR_RANKS,
  isLevelUnlocked,
  isPowerUnlocked,
  isSprintUnlockedForLevel,
} from '../src/sim/progression';
import { Sim, type SimEvent } from '../src/sim/sim';
import { BiomeMap } from '../src/render/biomes';
import { CHRONO_SKINS } from '../src/sim/citations';
import { ChronoView } from '../src/render/chrono-view';
import { viewOf } from '../src/render/hazards';
import { THEMES } from '../src/render/themes';
import { buildVignettes, vignetteClearZones } from '../src/render/vignettes';
import { WorldView } from '../src/render/world';
import { CareerStore, CAREER_STORAGE_KEY } from '../src/ui/career-store';
import {
  EQUIPMENT_HINTS,
  pickUnseenEquipmentHint,
  TutorialState,
  type TutorialKeyCopy,
} from '../src/ui/tutorial-state';
import { FakeElement, installFakeDom, withFakeDom } from './fake-dom';
import { makeTestLevel } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

function step(sim: Sim, ticks: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    out.push(...sim.drainEvents());
  }
  return out;
}

function flatLevel(patch: Parameters<typeof makeTestLevel>[0] = {}) {
  return makeTestLevel({
    surface: [
      { x: -400, y: 1200 },
      { x: -400, y: 1800 },
      { x: 2600, y: 1800 },
      { x: 2600, y: 1200 },
    ],
    start: { x: 0, y: 1770 },
    summitX: 2200,
    sun: { x: 2350, y: 1400 },
    ...patch,
  });
}

// ------------------------------------------------------------------ 1. Chrono Bubble & Universal Temporal Freeze

test('Chrono Bubble enforces maxActive: 1 by shattering the prior dome early and releasing frozen bodies immediately', () => {
  const sim = new Sim({ level: flatLevel(), seed: 7, loadout: ['gust', 'chrono', 'boulder'] });
  const boulder = new RollingBoulder(sim, 260, 1740, 22, false);
  Matter.Body.setVelocity(boulder.body, { x: -4, y: 0 });
  sim.addHazard(boulder);

  const first = sim.powers.summonChrono(260, 1740);
  assert.ok(first);
  step(sim, 8); // past 90ms windup
  assert.equal(first.phase, 'active');
  assert.equal(sim.powers.isBodyChronoFrozen(boulder.body), true);
  assert.equal(boulder.body.isStatic, true);

  // Bank a forward Gust into the frozen boulder.
  sim.powers.energy = 100;
  sim.powers.gust(220, 1740, 360, 1710);
  const bankEvts = step(sim, 1);
  assert.ok(bankEvts.some((e) => e.type === 'chronoBank' && e.power === 'gust'));
  const st = first.frozen.get(boulder.body)!;
  assert.ok(st.bankedHits >= 1 && st.bankedVx > 0);

  // Recast Chrono elsewhere -> immediately shatters the first bubble and launches the boulder!
  sim.powers.energy = 100;
  const second = sim.powers.summonChrono(700, 1740);
  assert.ok(second);
  assert.equal(first.phase, 'dissolve');
  assert.equal(boulder.body.isStatic, false);
  assert.ok(boulder.body.velocity.x > 3, `expected banked launch velocity, got vx=${boulder.body.velocity.x}`);
  const popEvts = sim.drainEvents();
  assert.ok(popEvts.some((e) => e.type === 'chronoPop' && e.bankedCount === 1));
  assert.ok(popEvts.some((e) => e.type === 'synergy' && e.kind === 'timeBomb'));
});

test('Chrono Bubble freezes dynamic projectiles harmlessly, enables Chrono Step, and launches Time Bombs on Sky Boulder & Gust', () => {
  const sim = new Sim({ level: flatLevel(), seed: 11, loadout: ['gust', 'chrono', 'boulder'] });
  sim.powers.energy = 100;

  const boulder = new RollingBoulder(sim, 330, 1745, 20, false);
  const snowball = new GrowingSnowball(sim, 380, 1745, 26);
  const lavaBomb = new LavaBomb(sim, 350, 1720, -3, -1);
  Matter.Body.setVelocity(boulder.body, { x: -4, y: 0 });
  Matter.Body.setVelocity(snowball.body, { x: -4, y: 0 });
  sim.addHazard(boulder);
  sim.addHazard(snowball);
  sim.addHazard(lavaBomb);

  sim.powers.summonChrono(350, 1740);
  step(sim, 10);

  for (const h of [boulder, snowball, lavaBomb]) {
    assert.equal(sim.powers.isBodyChronoFrozen(h.body), true, `${h.kind} should be frozen`);
    assert.equal(h.body.isStatic, true, `${h.kind} body should be static while frozen`);
  }

  // Frozen projectiles must NOT kill Gary on touchGary.
  for (const h of [boulder, snowball, lavaBomb]) {
    h.touchGary(h.body, true);
  }
  assert.equal(sim.gary.alive, true, 'frozen projectiles must be completely harmless');

  // Place Gary standing on top of the frozen snowball -> awards Chrono Step once!
  Matter.Body.setPosition(sim.gary.body, { x: snowball.x, y: snowball.body.position.y - snowball.radius - 16 });
  Matter.Body.setVelocity(sim.gary.body, { x: 1, y: 0.2 });
  const stepEvts = step(sim, 3);
  assert.ok(stepEvts.some((e) => e.type === 'synergy' && e.kind === 'chronoStep'));
  // Second tick on same frozen snowball does not double-pay Chrono Step.
  const repeatEvts = step(sim, 3);
  assert.equal(repeatEvts.some((e) => e.type === 'synergy' && e.kind === 'chronoStep'), false);

  // Sky Boulder shockwave banks kinetic impulse into frozen boulder without smashing it mid-stasis!
  boulder.shockwave({ x: boulder.x - 10, y: boulder.body.position.y + 10 }, 28);
  assert.equal(boulder.removed, false, 'Sky Boulder shockwave must not destroy a frozen boulder');
  const bankEntry = sim.powers.getFrozenBodyState(boulder.body);
  assert.ok(bankEntry && bankEntry.state.bankedHits >= 1);

  // Place an unscared Bear uphill so the Time Bomb boulder smashes it upon Chrono pop!
  const bear = new Bear(sim, { minX: boulder.x + 65, maxX: boulder.x + 120, y: 1775 });
  sim.addHazard(bear);
  sim.powers.energy = 100;
  sim.powers.summonChrono(1400, 1740);
  const popRun = step(sim, 25);
  assert.equal(bear.scared(sim.now), true, 'Time Bomb projectile should smash/spook the bear');
  assert.ok(popRun.some((e) => e.type === 'synergy' && e.kind === 'timeBomb'));
  assert.ok(
    Math.hypot(boulder.body.velocity.x, boulder.body.velocity.y) <= POWERS.chrono.maxBankSpeed + 0.5,
    'banked velocity must respect maxBankSpeed cap',
  );
});

test('Chrono Bubble pauses non-projectile hazards seamlessly, solidifies Quicksand, and grants Gary Slipstream without slowing him', () => {
  const level = flatLevel({
    bears: [{ minX: 500, maxX: 700, y: 1775 }],
    chompers: [{ x: 560, facing: -1 }],
    geysers: [{ x: 600, periodMs: 4000, telegraphMs: 1400, eruptMs: 900 }],
    storms: [{ x: 640 }],
    crumbleBridges: [{ x1: 520, x2: 680, y: 1780, collapseMs: 1200 }],
    dustDevils: [{ minX: 500, maxX: 700, y: 1790 }],
    quicksands: [{ x1: 200, x2: 440, surfaceY: 1785, bottomY: 1900 }],
  });
  const sim = new Sim({ level, seed: 19, loadout: ['gust', 'chrono', 'nimbus'], mode: 'sprint' });
  sim.debug.ignoreLures = true;

  const bear = sim.hazardsOf(Bear)[0];
  const devil = sim.hazardsOf(DustDevil)[0];
  const geyser = sim.hazardsOf(HotSpringGeyser)[0];
  const bridge = sim.hazardsOf(CrumbleBridge)[0];
  const chomper = sim.hazardsOf(ChomperPlant)[0];
  const storm = sim.hazardsOf(StormCloud)[0];
  const pit = sim.hazardsOf(QuicksandPit)[0];

  bridge.state = 'shaking';
  bridge.stateAt = sim.now;

  // Freeze the hazard cluster around x=585.
  sim.powers.summonChrono(585, 1760);
  step(sim, 10);
  const bearX = bear.x;
  const devilX = devil.x;
  const geyserPhase = geyser.phase;
  const geyserProg = geyser.phaseProgress;
  const bridgeProg = bridge.shakeProgress;
  assert.equal(devil.frozen, true);

  step(sim, 40);
  assert.ok(Math.abs(bear.x - bearX) < 1, 'bear should stay frozen in place');
  assert.ok(Math.abs(devil.x - devilX) < 1, 'dust devil should stay frozen in place');
  assert.equal(geyser.phase, geyserPhase, 'geyser cycle should freeze');
  assert.equal(geyser.phaseProgress, geyserProg, 'geyser progress should freeze');
  assert.equal(bridge.state, 'shaking', 'crumble bridge should not collapse while frozen');
  assert.ok(Math.abs(bridge.shakeProgress - bridgeProg) < 0.05);
  assert.equal(chomper.state, 'idle');
  assert.equal(storm.charge, 0);

  // Recast Chrono over the Quicksand Pit -> solidifies surface & Gary dashes through for Slipstream!
  sim.powers.energy = 100;
  sim.teleportGary(150, 1750);
  sim.powers.summonChrono(320, 1785);
  const evts = step(sim, 110);
  assert.equal(pit.solidified, true);
  assert.ok(pit.solidSpan && pit.solidSpan.x2 - pit.solidSpan.x1 > 100);
  assert.equal(sim.gary.alive, true, 'Gary runs cleanly over Chrono-solidified quicksand');
  assert.ok(sim.gary.x > 260, 'Gary is never slowed by Chrono Bubble');
  const slipstreams = evts.filter((e) => e.type === 'synergy' && e.kind === 'slipstream');
  assert.equal(slipstreams.length, 1, 'Slipstream fires exactly once per bubble');
  assert.ok(sim.zeal >= POWERS.chrono.slipstreamZeal * 0.8);
});

// ------------------------------------------------------------------ 2. Elevated Platforms, MovingPlatforms, SunPendulum, SolarPrism, DustDevil & Quicksand

test('Elevated one-way platforms let Gary jump up cleanly from below and walk smoothly on top', () => {
  const level = flatLevel({
    platforms: [{ x1: 200, x2: 520, y: 1700, style: 'sandstone' }],
  });
  const sim = new Sim({ level, seed: 31, loadout: ['gust', 'chrono', 'nimbus'] });
  assert.equal(sim.terrain.platformBodies.length, 1);

  // Rising through from underneath -> shouldPhaseOneWay returns true so Gary passes upward cleanly.
  sim.teleportGary(300, 1765);
  Matter.Body.setVelocity(sim.gary.body, { x: 1.5, y: -11.5 });
  assert.equal(sim.terrain.shouldPhaseOneWay(300, 1730, -9, 16), true);
  step(sim, 22);
  assert.ok(sim.gary.y < 1700, `Gary should pass cleanly above the one-way platform (y=${sim.gary.y})`);

  // Descending onto the top deck -> lands and walks smoothly along y=1700.
  step(sim, 40);
  assert.equal(sim.gary.alive, true);
  assert.ok(Math.abs(sim.gary.y + 16 - 1700) < 10, `Gary should walk cleanly on top of ledge (y=${sim.gary.y})`);
});

test('MovingPlatform carries Gary smoothly without jitter/splat and freezes dead in place under Chrono Bubble', () => {
  const level = flatLevel({
    movingPlatforms: [{ x1: 300, y1: 1785, x2: 300, y2: 1620, width: 120, periodMs: 3600, style: 'counterweight' }],
  });
  const sim = new Sim({ level, seed: 33, loadout: ['gust', 'chrono', 'nimbus'] });
  const mp = sim.hazardsOf(MovingPlatform)[0];
  assert.ok(mp);

  // Place Gary on top of the elevator deck as it rises toward apex.
  sim.teleportGary(300, mp.y - mp.thickness / 2 - 17);
  const startY = mp.y;
  step(sim, 60);
  assert.equal(sim.gary.alive, true, 'riding a MovingPlatform must never trigger a false splat');
  assert.ok(mp.y < startY - 30, 'elevator should lift cleanly toward its upper endpoint');
  assert.ok(sim.gary.y < startY - 30, 'Gary should ride smoothly up with the elevator');

  // Cast Chrono Bubble over the elevator -> freezes dead in place!
  sim.powers.summonChrono(mp.x, mp.y);
  step(sim, 8);
  assert.equal(mp.frozen, true);
  const frozenY = mp.y;
  step(sim, 30);
  assert.equal(mp.y, frozenY, 'Chrono-frozen MovingPlatform must hold exact position');

  // Weight-triggered mode: waits ready at endpoint 1 until Gary steps on, then lifts immediately & returns after he leaves!
  const weightLevel = flatLevel({
    movingPlatforms: [
      { x1: 420, y1: 1785, x2: 420, y2: 1640, width: 120, travelMs: 900, holdMs: 400, trigger: 'weight', style: 'gondola' },
    ],
  });
  const simW = new Sim({ level: weightLevel, seed: 34, loadout: ['gust', 'chrono', 'nimbus'] });
  const lift = simW.hazardsOf(MovingPlatform)[0];
  step(simW, 25);
  assert.equal(lift.y, 1785, 'weight-triggered lift must wait ready at endpoint 1 while empty');
  assert.equal(lift.active, false);

  simW.teleportGary(420, 1785 - lift.thickness / 2 - 16);
  step(simW, 45);
  assert.equal(lift.active, true);
  assert.ok(lift.y < 1680, `weight-triggered lift should smoothly carry Gary upward (y=${lift.y})`);
  assert.equal(simW.gary.alive, true);
});

test('Natural mountain mechanics: ThermalUpdraft lifts Gary, BounceMushroom springs Gary, PowderDrift cushions hard drops, and LavaPit surges', () => {
  // 1) ThermalUpdraft catches airborne/gusted Gary like a glider wing and lifts him cleanly.
  const upLevel = flatLevel({ updrafts: [{ x: 260, width: 96, height: 280, style: 'thermal' }] });
  const simUp = new Sim({ level: upLevel, seed: 61, loadout: ['gust', 'chrono', 'nimbus'] });
  const updraft = simUp.hazardsOf(ThermalUpdraft)[0];
  simUp.teleportGary(245, 1740);
  simUp.powers.gust(210, 1750, 320, 1720);
  let sawLift = false;
  for (let i = 0; i < 14; i++) {
    simUp.tick();
    if (updraft.liftingGary) sawLift = true;
  }
  assert.equal(sawLift, true, 'ThermalUpdraft should catch gusted/airborne Gary inside its column');
  assert.ok(simUp.gary.y < 1680, `ThermalUpdraft should lift gusted/airborne Gary cleanly (y=${simUp.gary.y})`);

  // 2) BounceMushroom springs Gary up and emits mushroomBounce.
  const mushLevel = flatLevel({ mushrooms: [{ x: 240, bounceVy: 13.5, bounceVx: 5.2 }] });
  const simM = new Sim({ level: mushLevel, seed: 62, loadout: ['gust', 'tether', 'boulder'] });
  const mush = simM.hazardsOf(BounceMushroom)[0];
  simM.teleportGary(240, 1765);
  const mushEvts = step(simM, 8);
  assert.ok(mushEvts.some((e) => e.type === 'mushroomBounce'));
  assert.ok(mush.squash > 0.2);
  assert.ok(simM.gary.y < 1730 && simM.gary.body.velocity.y < -4);

  // 3) PowderDrift cushions a hard ski-jump drop instead of splatting Gary.
  const powLevel = flatLevel({ powderZones: [{ x1: 200, x2: 500 }] });
  const simP = new Sim({ level: powLevel, seed: 63, loadout: ['gust', 'nimbus', 'earth'] });
  simP.teleportGary(320, 1580);
  simP.gary.ignoreImpactUntil = 0;
  Matter.Body.setVelocity(simP.gary.body, { x: 2, y: 16 });
  const powEvts = step(simP, 35);
  assert.equal(simP.gary.alive, true, 'deep PowderDrift should cushion a hard ski-jump drop');
  assert.ok(powEvts.some((e) => e.type === 'powderLand'));

  // 4) Surging LavaPit breathes vertically & pauses under Chrono Bubble.
  const surgeLevel = flatLevel({
    lavaPits: [{ x1: 300, x2: 520, surfaceY: 1810, bottomY: 1920, surgeAmp: 22, surgePeriodMs: 4000 }],
  });
  const simS = new Sim({ level: surgeLevel, seed: 64, loadout: ['gust', 'chrono', 'nimbus'] });
  const pit = simS.hazardsOf(LavaPit)[0];
  step(simS, 45);
  assert.notEqual(pit.currentSurfaceY, pit.def.surfaceY, 'surging LavaPit surface should oscillate');

  // 5) UpdraftView & MushroomView build, update, and dispose cleanly.
  withFakeDom(() => {
    for (const [h, s] of [[updraft, simUp], [mush, simM]] as const) {
      const view = viewOf(h);
      const follower = view.follow?.(h);
      assert.ok(follower);
      follower.update(s, 0.016, 1.0, 1);
      follower.dispose?.();
    }
  });
});

test('SunPendulum kills on fast swing, becomes a safe CHRONO STEP bridge under Chrono, and fires TIME BOMB whip when banked', () => {
  const level = flatLevel({
    sunPendulums: [{ pivotX: 460, pivotY: 1560, armLength: 200, bobRadius: 42, maxAngle: 0.9, periodMs: 3600 }],
  });

  // 1) Unfrozen fast swing kills Gary with pendulumHit + bespoke 'gonged' DeathKind.
  const sim = new Sim({ level, seed: 41, loadout: ['gust', 'chrono', 'nimbus'] });
  const pend = sim.hazardsOf(SunPendulum)[0];
  // Step a few ticks so pendulum has strong angular speed near bottom of arc.
  step(sim, 5);
  sim.teleportGary(pend.bobX, pend.bobY);
  const hitEvts = step(sim, 3);
  assert.ok(hitEvts.some((e) => e.type === 'pendulumHit'));
  assert.ok(hitEvts.some((e) => e.type === 'death' && e.kind === 'gonged'));

  // 2) Chrono Bubble freezes the SunPendulum into a harmless stepping stone (CHRONO STEP!) + Kinetic Bank -> TIME BOMB!
  const sim2 = new Sim({ level, seed: 42, loadout: ['gust', 'chrono', 'boulder'] });
  const pend2 = sim2.hazardsOf(SunPendulum)[0];
  step(sim2, 12);
  sim2.powers.summonChrono(pend2.bobX, pend2.bobY);
  step(sim2, 10);
  assert.equal(pend2.frozen, true);
  const frozenAngle = pend2.angle;
  step(sim2, 15);
  assert.equal(pend2.angle, frozenAngle, 'Chrono-frozen pendulum must lock still');

  // Stand Gary on top of frozen sun-disc -> safe + CHRONO STEP!
  sim2.teleportGary(pend2.bobX, pend2.bobY - pend2.bobRadius - 15);
  Matter.Body.setVelocity(sim2.gary.body, { x: 1, y: 0.2 });
  const stepEvts = step(sim2, 4);
  assert.equal(sim2.gary.alive, true, 'frozen SunPendulum must be harmless');
  assert.ok(stepEvts.some((e) => e.type === 'synergy' && e.kind === 'chronoStep'));

  // Gust the frozen pendulum -> banks impulse -> recast Chrono elsewhere -> TIME BOMB whip!
  sim2.powers.energy = 100;
  sim2.powers.gust(pend2.bobX - 40, pend2.bobY, pend2.bobX + 140, pend2.bobY - 40);
  const bankEvts = step(sim2, 1);
  assert.ok(bankEvts.some((e) => e.type === 'chronoBank' && e.power === 'gust'));
  assert.ok(pend2.bankHits >= 1);

  sim2.powers.energy = 100;
  sim2.powers.summonChrono(1400, 1740);
  const whipEvts = step(sim2, 4);
  assert.equal(pend2.frozen, false);
  assert.ok(whipEvts.some((e) => e.type === 'synergy' && e.kind === 'timeBomb'));
});

test('SolarPrism scorches after sizzle grace, clips on Earth Pillar to award ECLIPSE!, and freezes sweep under Chrono', () => {
  // Static straight-down beam (minAngle === maxAngle === PI/2) for deterministic occlusion testing.
  const level = flatLevel({
    solarPrisms: [{ x: 420, y: 1540, minAngle: Math.PI / 2, maxAngle: Math.PI / 2, range: 420, periodMs: 4000 }],
  });

  // 1) Unblocked beam scorches Gary after ~SOLAR_PRISM.scorchMs -> 'scorched'.
  const sim = new Sim({ level, seed: 51, loadout: ['gust', 'earth', 'boulder'] });
  sim.debug.ignoreLures = true;
  sim.teleportGary(420, 1770);
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  // Keep Gary parked in the beam until he scorches.
  let scorched = false;
  for (let i = 0; i < Math.ceil(SOLAR_PRISM.scorchMs / (1000 / 60)) + 15 && !scorched; i++) {
    Matter.Body.setPosition(sim.gary.body, { x: 420, y: 1770 });
    sim.tick();
    const evts = sim.drainEvents();
    if (evts.some((e) => e.type === 'death' && e.kind === 'scorched')) scorched = true;
  }
  assert.equal(scorched, true, 'sustained SolarPrism exposure should kill Gary with scorched');

  // 2) Raise Earth pillar directly in the diagonal beam -> clips beam & awards ECLIPSE! when Gary shelters in shadow.
  const diagLevel = flatLevel({
    solarPrisms: [{ x: 520, y: 1620, minAngle: 2.45, maxAngle: 2.45, range: 460, periodMs: 4000 }],
  });
  const sim2 = new Sim({ level: diagLevel, seed: 52, loadout: ['gust', 'earth', 'boulder'] });
  const prism = sim2.hazardsOf(SolarPrism)[0];
  sim2.debug.ignoreLures = true;
  // Pillar at x=430 rises up to y=1640, intersecting the diagonal beam from (520,1620) aimed down-left toward (320,1780).
  sim2.powers.raiseEarth(430, 1640);
  step(sim2, 35);
  assert.equal(prism.occludedByPower, true, 'Earth pillar should physically clip the SolarPrism beam');
  assert.ok(prism.beamLength < 220, `expected clipped beam length, got ${prism.beamLength}`);

  // Place Gary inside the shadow pocket beyond the pillar along the same ray!
  const shadowDist = prism.beamLength + 70;
  const sx = prism.def.x + Math.cos(prism.angle) * shadowDist;
  const sy = prism.def.y + Math.sin(prism.angle) * shadowDist;
  sim2.teleportGary(sx, sy);
  const eclipseEvts = step(sim2, 3);
  assert.equal(sim2.gary.alive, true, 'Gary must stay completely safe inside the Eclipse shadow pocket');
  assert.equal(sim2.gary.inSolarBeam, false);
  assert.ok(eclipseEvts.some((e) => e.type === 'synergy' && e.kind === 'eclipse'), 'sheltering in pillar shadow should award ECLIPSE!');

  // 3) Chrono Bubble freezes a sweeping prism's angle cleanly.
  const sweepLevel = flatLevel({
    solarPrisms: [{ x: 500, y: 1580, minAngle: 1.1, maxAngle: 2.2, range: 400, periodMs: 4200 }],
  });
  const sim3 = new Sim({ level: sweepLevel, seed: 53, loadout: ['gust', 'chrono', 'nimbus'] });
  const prism3 = sim3.hazardsOf(SolarPrism)[0];
  step(sim3, 15);
  sim3.powers.summonChrono(500, 1580);
  step(sim3, 10);
  assert.equal(prism3.frozen, true);
  const frozenAng = prism3.angle;
  step(sim3, 25);
  assert.equal(prism3.angle, frozenAng, 'Chrono Bubble should freeze SolarPrism sweep angle');
});

test('Dust Devils patrol, fling blindly-walking Gary, freeze under Chrono, and trigger Dust Surf on uphill Gust entry', () => {
  const level = flatLevel({ dustDevils: [{ minX: 280, maxX: 520, y: 1790, speed: 1.2 }] });
  const sim = new Sim({ level, seed: 3, loadout: ['gust', 'chrono', 'nimbus'] });
  const devil = sim.hazardsOf(DustDevil)[0];
  const x0 = devil.x;
  step(sim, 15);
  assert.notEqual(devil.x, x0, 'dust devil patrols across its bounds');

  sim.teleportGary(devil.x - 10, 1765);
  const captureEvts = step(sim, 5);
  assert.ok(captureEvts.some((e) => e.type === 'dustFling'));
  assert.equal(devil.capturedGary, true, 'blind walk-in should capture Gary into swirling vortexOrbit rescue window');
  assert.equal(sim.gary.trap?.kind, 'vortexOrbit');
  // Unrescued vortex orbit ejects Gary violently backward & skyward after orbitMs!
  step(sim, 75);
  assert.equal(devil.capturedGary, false);
  assert.ok(sim.gary.body.velocity.x < -3 && sim.gary.body.velocity.y < -2);

  // Mid-spin forward Gust converts vortexOrbit straight into a Dust Surf!
  const simSpin = new Sim({ level, seed: 3, loadout: ['gust', 'chrono', 'nimbus'] });
  const devilSpin = simSpin.hazardsOf(DustDevil)[0];
  simSpin.teleportGary(devilSpin.x - 8, 1765);
  step(simSpin, 6);
  assert.equal(devilSpin.capturedGary, true);
  simSpin.powers.gust(simSpin.gary.x - 45, simSpin.gary.y + 10, simSpin.gary.x + 190, simSpin.gary.y - 80);
  const spinSurfEvts = step(simSpin, 4);
  assert.equal(devilSpin.capturedGary, false);
  assert.ok(spinSurfEvts.some((e) => e.type === 'dustSurf'), 'forward Gust during vortexOrbit should trigger Dust Surf');

  const sim2 = new Sim({ level, seed: 3, loadout: ['gust', 'chrono', 'nimbus'] });
  const devil2 = sim2.hazardsOf(DustDevil)[0];
  sim2.teleportGary(devil2.x - 24, 1765);
  sim2.powers.gust(devil2.x - 60, 1765, devil2.x + 80, 1750);
  const surfEvts = step(sim2, 20);
  assert.ok(surfEvts.some((e) => e.type === 'dustSurf'));
  assert.ok(surfEvts.some((e) => e.type === 'synergy' && e.kind === 'dustSurf'));
  assert.ok(sim2.gary.x > devil2.x + 20, 'Dust Surf launches Gary cleanly uphill');
});

test('Quicksand Pits gradually sink Gary (quicksunk), allow Gust rescue, and solidify under Chrono', () => {
  const level = flatLevel({
    surface: [
      { x: -400, y: 1200 },
      { x: -400, y: 1800 },
      { x: 200, y: 1800 },
      { x: 225, y: 1920 },
      { x: 435, y: 1920 },
      { x: 460, y: 1800 },
      { x: 1200, y: 1800 },
      { x: 1200, y: 1200 },
    ],
    quicksands: [{ x1: 200, x2: 460, surfaceY: 1806, bottomY: 1920 }],
  });

  const sim = new Sim({ level, seed: 4, startX: 250 });
  const evts = step(sim, Math.ceil((QUICKSAND.sinkMs + 2000) / (1000 / 60)));
  assert.ok(evts.some((e) => e.type === 'death' && e.kind === 'quicksunk'));

  const sim2 = new Sim({ level, seed: 4, startX: 280 });
  step(sim2, 95);
  assert.ok(sim2.gary.inQuicksand && sim2.gary.quicksandSink > 0 && sim2.gary.quicksandSink < 0.7);
  sim2.powers.gust(sim2.gary.x - 20, sim2.gary.y + 20, sim2.gary.x + 190, sim2.gary.y - 170);
  step(sim2, 60);
  assert.equal(sim2.gary.alive, true, 'Gust should rescue Gary from quicksand');

  // Chrono solidification while tugging pops the buried golden relic free & grants hyped boost!
  const sim3 = new Sim({ level, seed: 4, startX: 330, loadout: ['gust', 'chrono', 'nimbus'] });
  const pit3 = sim3.hazardsOf(QuicksandPit)[0];
  step(sim3, 45);
  assert.equal(pit3.relicPopped, false);
  sim3.powers.summonChrono(pit3.relicX, pit3.def.surfaceY);
  step(sim3, 12);
  assert.equal(pit3.solidified, true);
  assert.equal(pit3.relicPopped, true, 'Chrono solidifying under Gary should pop the buried golden relic free');
  assert.ok(sim3.gary.hypedUntil > sim3.now, 'popping the relic should delight Gary with a brief hyped boost');
});

test('Pass 3 Mirage mechanics: SunPendulum slow-apex cling + Chrono rescue, and SolarPrism sunbathing + Eclipse break', () => {
  // 1) Slow apex on SunPendulum lets Gary cling (pendulumCling) and Chrono seats him safely on top!
  const pendLevel = flatLevel({
    sunPendulums: [{ pivotX: 460, pivotY: 1560, armLength: 200, bobRadius: 42, maxAngle: 0.9, periodMs: 4000, phaseOffsetMs: 1000 }],
  });
  const pSim = new Sim({ level: pendLevel, seed: 61, loadout: ['gust', 'chrono', 'nimbus'] });
  const pend = pSim.hazardsOf(SunPendulum)[0];
  // At phaseOffsetMs = period/4 (1000ms), pendulum is right at its slow apex (omega ~ 0).
  pSim.teleportGary(pend.bobX, pend.bobY);
  step(pSim, 2);
  assert.equal(pend.clingingGary, true, 'slow apex contact should let Gary cling like a playground swing');
  assert.equal(pSim.gary.trap?.kind, 'pendulumCling');
  assert.equal(pSim.gary.alive, true);
  pSim.powers.summonChrono(pend.bobX, pend.bobY);
  step(pSim, 10);
  assert.equal(pend.clingingGary, false, 'Chrono freezing the pendulum should cleanly seat Gary on top');
  assert.equal(pSim.gary.trap, null);
  assert.equal(pSim.gary.alive, true);

  // 2) SolarPrism sunbathing trap stops Gary in the beam spotlight, and Eclipse snaps him out!
  const prismLevel = flatLevel({
    solarPrisms: [{ x: 520, y: 1620, minAngle: 2.45, maxAngle: 2.45, range: 460, periodMs: 4000 }],
  });
  const sSim = new Sim({ level: prismLevel, seed: 62, loadout: ['gust', 'earth', 'boulder'] });
  const prism = sSim.hazardsOf(SolarPrism)[0];
  sSim.teleportGary(prism.beamEndX - 60, 1770);
  // Wait for Gary to notice and walk into the warm spotlight to sunbathe.
  let tanned = false;
  for (let i = 0; i < 60 * 4 && !tanned; i++) {
    sSim.tick();
    if (prism.sunbathingGary && sSim.gary.act === 'sunbathe') tanned = true;
  }
  assert.equal(tanned, true, 'Gary should stop inside the SolarPrism spotlight to sunbathe');
  assert.equal(sSim.gary.alive, true);
  // Raise Earth pillar into the beam to cast an Eclipse shadow and snap him out of his tan!
  sSim.powers.raiseEarth(430, 1640);
  step(sSim, 35);
  assert.equal(prism.occludedByPower, true);
  assert.equal(prism.sunbathingGary, false, 'casting an Eclipse shadow should snap Gary out of sunbathing');
});

// ------------------------------------------------------------------ 3. Mt. Mirage Reinvented Topology, R0->R8 Progression & Save Migration

test('Mt. Mirage features rolling dunes, rotating temple slabs, pendulums, prisms, diagonal pyramid, and R0->R8 progression', () => {
  const entry = getLevel('mt-mirage');
  assert.ok(entry);
  assert.equal(entry.posterTheme, 'desert');
  assert.deepEqual(entry.defaultLoadout, ['gust', 'chrono', 'nimbus']);
  assert.equal(entry.caseFile?.code, 'CASE #005 · SANDS OF OVERTIME');

  const def = buildLevel('mt-mirage');
  assert.equal(def.visualTheme, 'desert-mirage');
  assert.ok(def.summitX >= 11200 && def.summitX <= 12200, `expected tightened summitX, got ${def.summitX}`);
  assert.ok((def.platforms?.length ?? 0) >= 2, 'Mt. Mirage should include grounded sandstone aqueduct arches');
  assert.ok((def.movingPlatforms?.length ?? 0) <= 1, 'Mt. Mirage must not rely on a mandatory vertical elevator staircase');
  assert.ok((def.rotatingSlabs?.length ?? 0) >= 4, 'Mt. Mirage should feature rotating temple architecture slabs');
  assert.ok((def.updrafts?.length ?? 0) >= 2, 'Mt. Mirage should include Canyon Updraft fissures');
  assert.ok((def.sunPendulums?.length ?? 0) >= 2, 'Mt. Mirage should include Giant Sun-Dial Pendulums');
  assert.ok((def.solarPrisms?.length ?? 0) >= 5, 'Mt. Mirage should include Sweeping Solar Prisms');
  assert.ok((def.dustDevils?.length ?? 0) >= 2);
  assert.ok((def.quicksands?.length ?? 0) >= 2);
  const splits = resolveSprintSplits(def);
  assert.equal(splits.length, 4);

  // 10-rank HR Career Ladder (R0..R9)
  assert.equal(HR_RANKS.length, 10);
  assert.equal(CAMPAIGN_ORDER[4], 'mt-mirage');
  assert.equal(HR_RANKS[4].unlocksLevelId, 'mt-mirage');
  assert.equal(HR_RANKS[4].unlocksPower, 'chrono');
  assert.equal(HR_RANKS[5].title, 'Temporal Auditor');
  assert.equal(HR_RANKS[5].payGradeMultiplier, 1.25);
  assert.equal(HR_RANKS[5].promoBonusStars, 80);
  assert.deepEqual(
    HR_RANKS.slice(6).map((r) => r.payGradeMultiplier),
    [1.3, 1.35, 1.4, 1.5],
  );

  // Legacy 8-rank save preserves campaignClears and remaps claimedRanks [5, 6, 7] -> [7, 8, 9]!
  const legacyRaw = JSON.stringify({
    version: 2,
    v2Migrated: true,
    progressionMigrated: true,
    goldStars: 320,
    lifetimeStarsEarned: 400,
    campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle'],
    claimedRanks: [1, 2, 3, 4, 5, 6, 7],
    unlockedCitations: ['foothills-graduate', 'blunder-survivor', 'wipeout-legend', 'sizzle-survivor'],
  });
  const migrated = parseCareerState(legacyRaw);
  assert.equal(migrated.mirageRankMigrated, true);
  assert.equal(migrated.audacityRankMigrated, true);
  assert.deepEqual(migrated.campaignClears, ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle']);
  assert.deepEqual(migrated.claimedRanks, [1, 2, 3, 4, 7, 8, 9]);
  assert.equal(isLevelUnlocked(migrated, 'mt-mirage'), true);
  assert.equal(isPowerUnlocked(migrated, 'chrono'), true);
  assert.equal(isSprintUnlockedForLevel(migrated, 'mt-mirage'), false);
  assert.equal(computeCareerRank(migrated).rank, 4);

  // Clearing Mt. Mirage on migrated save awards R5 (+80★) and unlocks mt-mirage Sprint + mirage-survivor Citation (+85★)!
  const winSnap: ClimbWinSnapshot = {
    levelId: 'mt-mirage',
    deaths: 1,
    loadout: ['gust', 'chrono', 'nimbus'],
    modifiers: {},
    bestDevotionStreak: 1,
    sprintRecords: {},
    allLevelIds: LEVELS.map((l) => l.id),
    mode: 'casual',
  };
  const cleared = applyClimbWin(migrated, winSnap);
  assert.ok(cleared.newlyUnlocked.includes('mirage-survivor'));
  assert.equal(cleared.promotions.length, 1);
  assert.equal(cleared.promotions[0].rank.rank, 5);
  assert.equal(cleared.promotions[0].bonusStars, 80);
  assert.equal(isSprintUnlockedForLevel(cleared.state, 'mt-mirage'), true);
  assert.deepEqual(cleared.state.claimedRanks, [1, 2, 3, 4, 5, 7, 8, 9]);

  withFakeDom(() => {
    localStorage.setItem(CAREER_STORAGE_KEY, legacyRaw);
    const store = new CareerStore();
    assert.equal(store.value.mirageRankMigrated, true);
    assert.equal(store.value.audacityRankMigrated, true);
    assert.deepEqual(store.value.claimedRanks, [1, 2, 3, 4, 7, 8, 9]);
    assert.equal(store.isPowerUnlocked('chrono'), true);
    const hint = pickUnseenEquipmentHint(
      ['gust', 'chrono', 'nimbus'],
      (p) => store.isPowerUnlocked(p),
      ['nimbus', 'tether'],
      'casual',
      true,
    );
    assert.equal(hint, 'chrono');

    const sim = new Sim({ levelId: 'mt-mirage', seed: 9, loadout: ['gust', 'chrono', 'nimbus'] });
    const tut = new TutorialState();
    tut.reset(sim, false, {
      equipmentHint: hint,
      onEquipmentHintDone: (power) => store.markPowerHintSeen(power),
    });
    const copy: TutorialKeyCopy = {
      earth: 'Q',
      boulder: 'Space',
      earthMouse: 'Right-click',
      boulderMouse: '',
      chrono: 'Q',
      chronoMouse: ' or Right-click',
      isTouch: false,
    };
    const card = tut.update(sim, copy);
    assert.equal(card?.title, EQUIPMENT_HINTS.chrono.title);
    tut.onEvents([{ type: 'chronoSpawn', x: 100, y: 100 }], sim.now);
    assert.equal(store.hasSeenPowerHint('chrono'), true);
  });
});

// ------------------------------------------------------------------ 4. 3D Views, Theme Profile & Lore Vignettes

test('ChronoView, all new desert temple hazard views, desert-mirage theme, and 5 Previous Garys vignettes build, update, and dispose cleanly', () => {
  withFakeDom(() => {
    const profile = THEMES['desert-mirage'];
    assert.equal(profile.panorama.style, 'desert');
    assert.equal(profile.terrain.cliffStyle, 'desert');
    assert.equal(profile.scenery.exclusiveBackdrop, 'desert');
    assert.equal(profile.ambient.particleKind, 'sand-motes');
    assert.equal(profile.summitSpectacle, 'solar');

    const sim = new Sim({ levelId: 'mt-mirage', seed: 5005 });
    const parent = new THREE.Group();
    const chronoView = new ChronoView(parent);

    // Spawn active Chrono Bubble + frozen boulder with banked impulse to exercise Kinetic Bank Arrow & warning pulse.
    const boulder = new RollingBoulder(sim, 300, 5140, 22, false);
    sim.addHazard(boulder);
    const bubble = sim.powers.summonChrono(300, 5140)!;
    step(sim, 8);
    sim.powers.bankChronoImpulse(boulder.body, 9, -6);

    for (const skin of CHRONO_SKINS) {
      chronoView.setChronoSkin(skin.id);
      for (const quality of ['low', 'medium', 'high'] as const) {
        for (const reducedMotion of [false, true]) {
          chronoView.setQuality(quality);
          chronoView.setReducedMotion(reducedMotion);
          chronoView.setPowerFxTheme('classic');
          chronoView.update(sim.powers.chronos, sim, 1.2);
          chronoView.setPowerFxTheme('aurora');
          chronoView.update(sim.powers.chronos, sim, 2.5);
        }
      }
      assert.equal(bubble.frozen.size, 1);
      const arrowVisible = parent.children.some((c) => c.name.startsWith('chronoBankArrow:') && c.visible);
      assert.equal(arrowVisible, true, 'ChronoView should show a 3D Kinetic Bank Arrow for banked projectiles');
      chronoView.update([{ ...bubble, phase: 'dissolve', phaseAt: sim.now - 50 }], sim, 3);
      assert.ok(parent.getObjectByName('chronoShatterRing')?.visible);
      chronoView.update([], sim, 4);
      assert.equal(parent.children.length, 0);
    }
    chronoView.dispose();
    assert.equal(parent.children.length, 0, 'ChronoView.dispose should remove all meshes cleanly');

    // All desert temple hazard views build, update, and dispose cleanly.
    const testHazards = [
      sim.hazardsOf(MovingPlatform)[0],
      sim.hazardsOf(SunPendulum)[0],
      sim.hazardsOf(SolarPrism)[0],
      sim.hazardsOf(DustDevil)[0],
      sim.hazardsOf(QuicksandPit)[0],
    ];
    for (const h of testHazards) {
      assert.ok(h, 'expected desert hazard instance');
      const view = viewOf(h);
      const disposers: (() => void)[] = [];
      view.build?.(h, sim, {
        group: new THREE.Group(),
        decor: new THREE.Group(),
        biomes: new BiomeMap(sim.level.biomes),
        onDispose: (fn) => disposers.push(fn),
      });
      const follower = view.follow?.(h);
      assert.ok(follower);
      follower.update(sim, 0.016, 1.0, 1);
      follower.dispose?.();
      for (const fn of disposers) fn();
    }

    // All 5 Previous Garys vignettes & WorldView (including elevatedPlatforms) build cleanly on mt-mirage.
    const clearZones = vignetteClearZones(sim.level);
    assert.ok(clearZones.length >= 20);
    const group = new THREE.Group();
    const decor = new THREE.Group();
    const vig = buildVignettes(sim, group, decor);
    assert.ok(decor.children.length >= 15, 'Mt. Mirage vignettes should build all 5 Previous Garys props');
    vig.update(1.0, sim);
    vig.dispose();

    const scene = new THREE.Scene();
    const world = new WorldView(scene, sim);
    world.setQuality('high');
    world.update(0.016, 1.0, 1);
    world.setReducedMotion(true);
    world.update(0.016, 1.5, 1);
    world.dispose();
  });
});

test('review-diff regressions: single Sky Boulder bank on frozen projectiles, Quicksand HUD bar, and R8 Locker Career Ladder rate', async () => {
  // 1. Direct Sky Boulder impact onto Chrono-frozen LavaBomb banks EXACTLY once (never double-banks via shockwave)
  //    and cleanly smashes the Sky Boulder.
  const sim = new Sim({ levelId: 'mt-mirage', seed: 9001, loadout: ['gust', 'chrono', 'boulder'] });
  const bx = 560;
  const by = sim.terrain.heightAt(bx) - 80;
  const lavaBomb = new LavaBomb(sim, bx, by, 0, 0);
  sim.addHazard(lavaBomb);
  const bubbleB = sim.powers.summonChrono(bx, by)!;
  for (let i = 0; i < 8; i++) sim.tick();
  assert.equal(bubbleB.phase, 'active');
  assert.equal(sim.powers.isBodyChronoFrozen(lavaBomb.body), true);
  sim.drainEvents();

  const rockB = new RollingBoulder(sim, bx, by - 28, 22, true);
  sim.addHazard(rockB);
  lavaBomb.contact(lavaBomb.body, rockB.body);
  sim.tick();
  const bombState = sim.powers.getFrozenBodyState(lavaBomb.body)!;
  assert.equal(bombState.state.bankedHits, 1, 'Sky Boulder hitting frozen lava bomb should bank exactly once');
  const bombBankEvents = sim.drainEvents().filter((e) => e.type === 'chronoBank');
  assert.equal(bombBankEvents.length, 1);
  assert.equal(rockB.removed, true, 'Sky Boulder should smash cleanly after banking a frozen lava bomb');

  // 2. HUD renders floating quicksand sink bar above Gary when g.quicksandSink > 0.05.
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    sim.gary.quicksandSink = 0.5;
    sim.gary.drown = 0;
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 240, y: 180 }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
    } as unknown as Parameters<typeof hud.update>[1];
    hud.update(sim, fakeRenderer);
    let drownEl: FakeElement | null = null;
    const findDrown = (node: FakeElement) => {
      if (!drownEl && node.classList.contains('drown')) drownEl = node;
      for (const child of node.children) findDrown(child);
    };
    findDrown(container);
    assert.ok(drownEl, 'expected .drown bar in HUD');
    assert.equal((drownEl as FakeElement).classList.contains('show'), true);
    assert.equal((drownEl as FakeElement).classList.contains('is-quicksand'), true);

    // 3. WardrobeView Citations HR Career Ladder dynamically displays R8 Chief Miracle Officer (1.85× Stipend).
    const { WardrobeView } = await import('../src/ui/wardrobe-view');
    const career = new CareerStore();
    career.unlockAll();
    const lockerRoot = new FakeElement('div');
    lockerRoot.className = 'wardrobe-view';
    const wardrobe = new WardrobeView(lockerRoot as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    wardrobe.show();
    let citationsTab: FakeElement | null = null;
    let maxLabel: FakeElement | null = null;
    const walk = (node: FakeElement) => {
      if (node.dataset.lockerTab === 'citations') citationsTab = node;
      if (node.classList.contains('hr-ladder-next-label')) maxLabel = node;
      for (const child of node.children) walk(child);
    };
    walk(lockerRoot);
    assert.ok(citationsTab);
    (citationsTab as FakeElement).click();
    maxLabel = null;
    walk(lockerRoot);
    assert.ok(maxLabel);
    assert.match((maxLabel as FakeElement).textContent, /1\.50× Stipend/);
    wardrobe.close();
  } finally {
    dom.restore();
  }
});

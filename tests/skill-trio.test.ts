// Skill-Gap Trio: Clutch Save bonuses, Devotion Streak / Gilded Shrines, and Ice Surfing.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import Matter from 'matter-js';
import * as THREE from 'three';
import { BOULDERS, ENERGY, GARY, POWERS, SHRINES, SKILL } from '../src/sim/config';
import { Sim, type SimEvent } from '../src/sim/sim';
import type { LevelDef, Pt } from '../src/sim/level';
import { LINES } from '../src/sim/lines';
import { Bear, Beehive, Chasm, Goat, RollingBoulder, StormCloud } from '../src/sim/hazards';
import { makeShrine } from '../src/render/models';
import { GaryAnimation } from '../src/render/gary-animation';
import { FakeElement, withFakeDom } from './fake-dom';
import { makeTestLevel, SEED, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const SPRINT_TARGETS = { seed: 99, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 };

function makeIceLevel(opts: { iceZones?: { x1: number; x2: number }[]; startX?: number } = {}): LevelDef {
  const surface: Pt[] = [
    { x: -400, y: 1500 },
    { x: -400, y: 2000 },
    { x: 2000, y: 2000 },
    { x: 2000, y: 1200 },
  ];
  return {
    id: 'ice-skill-test',
    name: 'Ice Skill Test',
    subtitle: 'Synthetic ice track.',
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
    iceZones: opts.iceZones ?? [{ x1: 50, x2: 1400 }],
  };
}

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) found.push(node);
  });
  return found;
}

function startSurf(sim: Sim) {
  const g = sim.gary;
  sim.powers.gust(g.x - 40, g.y, g.x + 70, g.y);
  return sim.drainEvents();
}

test('Clutch Save hazard probes recognise critical windows and ignore safe distances', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const g = sim.gary;
  Matter.Body.setPosition(g.body, { x: 300, y: 1784 });
  Matter.Body.setVelocity(g.body, { x: 0, y: 0 });

  const bear = new Bear(sim, { minX: 200, maxX: 400, y: 1784 });
  Matter.Body.setPosition(bear.body, { x: 300 + SKILL.clutchBearDist - 4, y: 1784 });
  assert.equal(bear.clutch(g), true);
  Matter.Body.setPosition(bear.body, { x: 300 + SKILL.clutchBearDist + 20, y: 1784 });
  assert.equal(bear.clutch(g), false);
  Matter.Body.setPosition(bear.body, { x: 300 + 30, y: 1784 });
  bear.scare(sim.now + 10, 0);
  assert.equal(bear.clutch(g), false);

  const goat = new Goat(sim, { x: 500 });
  Matter.Body.setPosition(goat.body, { x: 300 + 30, y: 1784 });
  assert.equal(goat.clutch(g), false);
  goat.state = 'windup';
  assert.equal(goat.clutch(g), true);
  goat.daze(sim.now);
  assert.equal(goat.clutch(g), false);

  const boulder = new RollingBoulder(sim, 300 + 80, 1784, 24, false);
  Matter.Body.setVelocity(boulder.body, { x: -BOULDERS.lethalSpeed - 0.2, y: 0 });
  assert.equal(boulder.clutch(g), true);
  Matter.Body.setVelocity(boulder.body, { x: BOULDERS.lethalSpeed + 0.2, y: 0 });
  assert.equal(boulder.clutch(g), false);
  Matter.Body.setVelocity(boulder.body, { x: 1.2, y: 0 });
  assert.equal(boulder.clutch(g), false);
  Matter.Body.setPosition(boulder.body, { x: 300 + 500, y: 1784 });
  Matter.Body.setVelocity(boulder.body, { x: -5, y: 0 });
  assert.equal(boulder.clutch(g), false);

  const storm = new StormCloud(sim, { x: 300 });
  storm.charge = SKILL.clutchStormFraction + 0.05;
  assert.equal(storm.clutch(g), true);
  storm.charge = SKILL.clutchStormFraction - 0.15;
  assert.equal(storm.clutch(g), false);

  const hive = new Beehive(sim, { x: 300 });
  hive.state = 'swarm';
  hive.sting = SKILL.clutchBeeFraction + 0.05;
  assert.equal(hive.clutch(g), true);
  hive.sting = SKILL.clutchBeeFraction - 0.2;
  assert.equal(hive.clutch(g), false);
  hive.state = 'hanging';
  hive.sting = 0.95;
  assert.equal(hive.clutch(g), false);

  const chasmLevel = makeTestLevel({ chasms: [{ x1: 500, x2: 620, topY: 1780, floorY: 1960 }] });
  const chasmSim = new Sim({ level: chasmLevel, seed: SEED });
  const chasm = chasmSim.hazardsOf(Chasm)[0];
  const cg = chasmSim.gary;
  Matter.Body.setPosition(cg.body, { x: 560, y: 1780 + SKILL.clutchChasmDrop - 8 });
  assert.equal(chasm.clutch(cg), false);
  Matter.Body.setPosition(cg.body, { x: 560, y: 1780 + SKILL.clutchChasmDrop + 12 });
  assert.equal(chasm.clutch(cg), true);
});

test('Clutch Save refunds Faith, Hypes Gary, grants Sprint Zeal, and respects its cooldown', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  sim.powers.energy = 10;
  sim.debugTriggerMiracle('earth', true);
  let events = sim.drainEvents();
  const clutch = events.find((e): e is Extract<SimEvent, { type: 'clutchSave' }> => e.type === 'clutchSave');
  assert.ok(clutch, 'expected clutchSave event');
  assert.equal(clutch.refund, SKILL.clutchFaithBonus);
  assert.equal(sim.clutchSaves, 1);
  assert.ok(sim.gary.hypedUntil >= sim.now + SKILL.clutchHypedMs - 1);
  assert.equal(sim.powers.energy, Math.min(ENERGY.max, 10 + SKILL.clutchFaithBonus + SHRINES.refill));
  assert.ok(LINES.clutch.includes(sim.gary.speech.text), `expected a clutch line, got "${sim.gary.speech.text}"`);

  // Immediate second save is inside the cooldown and cannot stack the clutch bonus.
  sim.debugTriggerMiracle('earth', true);
  events = sim.drainEvents();
  assert.equal(events.filter((e) => e.type === 'clutchSave').length, 0);
  assert.equal(sim.clutchSaves, 1);

  sim.debugSetClock(sim.now + SKILL.clutchCooldownMs + 10);
  sim.debugTriggerMiracle('earth', true);
  events = sim.drainEvents();
  assert.equal(events.filter((e) => e.type === 'clutchSave').length, 1);
  assert.equal(sim.clutchSaves, 2);

  // Sprint: Clutch Save also grants Zeal.
  const sprint = new Sim({ level: makeTestLevel({ sprint: SPRINT_TARGETS }), mode: 'sprint', seed: SEED });
  sprint.debugTriggerMiracle('gust', true);
  assert.ok(sprint.gary.zeal >= SKILL.clutchZealBonus);
  assert.ok(sprint.drainEvents().some((e) => e.type === 'clutchSave'));

  // Early, safe saves and god-blamed falls do not count.
  const early = new Sim({ level: makeTestLevel(), seed: SEED });
  early.debugTriggerMiracle('earth');
  assert.equal(early.clutchSaves, 0);
  assert.equal(early.drainEvents().some((e) => e.type === 'clutchSave'), false);

  const blamed = new Sim({ level: makeTestLevel(), seed: SEED });
  const bg = blamed.gary;
  Matter.Body.setPosition(bg.body, { x: 100, y: 1400 });
  Matter.Body.setVelocity(bg.body, { x: 0, y: GARY.lethalImpact * SKILL.clutchFallFactor + 1 });
  bg.lastGroundAt = -1e9;
  bg.lastGodTouchAt = blamed.now;
  blamed.tick();
  blamed.tick();
  assert.equal((blamed as unknown as { peril: { clutch: boolean } }).peril.clutch, false);

  const cleanFall = new Sim({ level: makeTestLevel(), seed: SEED });
  const cg = cleanFall.gary;
  Matter.Body.setPosition(cg.body, { x: 100, y: 1400 });
  Matter.Body.setVelocity(cg.body, { x: 0, y: GARY.lethalImpact * SKILL.clutchFallFactor + 1 });
  cg.lastGroundAt = -1e9;
  cg.lastGodTouchAt = -1e9;
  cleanFall.tick();
  assert.equal((cleanFall as unknown as { peril: { clutch: boolean } }).peril.clutch, true);
});

test('Devotion Streak scales Faith regen, discounts Tier 3 powers, tags shrines, and resets on death', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const events: SimEvent[] = [];
  const xs = [100, 500, 900];
  for (let i = 0; i < 3; i++) {
    sim.teleportGary(xs[i]);
    sim.debugTriggerMiracle('gust');
    events.push(...sim.drainEvents());
    assert.equal(sim.devotionStreak, i + 1);
    assert.equal(sim.devotionTier, i + 1);
    assert.equal(sim.shrines[i]?.tier, i + 1);
    assert.equal(sim.bestDevotionStreak, i + 1);
  }
  const devotionEvents = events.filter((e): e is Extract<SimEvent, { type: 'devotion' }> => e.type === 'devotion');
  assert.deepEqual(devotionEvents.map((e) => [e.streak, e.tier]), [[1, 1], [2, 2], [3, 3]]);

  // Tier 3 Divine Flow gives 10% off every power cost.
  assert.ok(Math.abs(sim.powers.costScale - (1 - SKILL.devotionTier3Discount)) < 1e-9);
  const expectedEarth = Math.round(POWERS.earth.cost * (1 - SKILL.devotionTier3Discount));
  assert.equal(sim.powers.effectiveCost(POWERS.earth.cost), expectedEarth);
  sim.powers.energy = ENERGY.max;
  sim.powers.raiseEarth(1000, sim.terrain.heightAt(1000) - 80);
  assert.ok(Math.abs(sim.powers.energy - (ENERGY.max - expectedEarth)) < 1e-6);

  // Passive Faith regen gains devotionRegenPerTier per tier.
  const regenSim = new Sim({ level: makeTestLevel(), seed: SEED });
  regenSim.devotionStreak = 2;
  regenSim.powers.energy = 0;
  ticks(regenSim, 60);
  const expectedRegen = ENERGY.regenPerSec + 2 * SKILL.devotionRegenPerTier;
  assert.ok(Math.abs(regenSim.powers.energy - expectedRegen) < 0.05, `regen was ${regenSim.powers.energy}`);

  // Any death drops the streak to 0 while preserving the best.
  sim.drainEvents();
  sim.debugKill('splat');
  const deathEvents = sim.drainEvents();
  const lost = deathEvents.find((e): e is Extract<SimEvent, { type: 'devotionLost' }> => e.type === 'devotionLost');
  assert.equal(lost?.previousStreak, 3);
  assert.equal(sim.devotionStreak, 0);
  assert.equal(sim.devotionTier, 0);
  assert.equal(sim.bestDevotionStreak, 3);
  assert.equal(sim.powers.costScale, 1);
});

test('Ice Surfing starts on a shallow ice gust without dazing, keeps glide speed, earns Sprint Zeal, and exits off ice', () => {
  const sim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 1400 }], startX: 200 }), seed: SEED });
  ticks(sim, 70);
  assert.equal(sim.gary.onIce, true);
  const before = { x: sim.gary.x, vx: sim.gary.body.velocity.x };
  const events = startSurf(sim);
  assert.ok(events.some((e) => e.type === 'iceSurf'), 'expected iceSurf event');
  assert.equal(sim.gary.state, 'wander');
  assert.notEqual(sim.gary.state, 'dazed');
  assert.ok(sim.gary.isSurfing(sim.now + 1), 'expected surfing to begin');
  assert.ok(sim.gary.body.velocity.x <= SKILL.surfMaxSpeed + 1e-6);
  assert.equal(sim.gary.onIce, true);
  assert.ok(sim.gary.surfBrakeGraceUntil > sim.now);

  ticks(sim, 20);
  assert.equal(sim.gary.state, 'wander');
  assert.ok(sim.gary.isSurfing(sim.now + 1));
  assert.ok(sim.gary.x - before.x > before.vx * 20 + 20, 'surf should glide farther than a normal walk');

  // Sprint earns extra Zeal each tick while surfing.
  const setupSprint = () => {
    const s = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 1400 }], startX: 200 }), mode: 'sprint', seed: SEED });
    ticks(s, 70);
    startSurf(s);
    return s;
  };
  const surfSprint = setupSprint();
  const controlSprint = setupSprint();
  controlSprint.gary.surfingUntil = 0;
  const surfBefore = surfSprint.gary.zeal;
  const controlBefore = controlSprint.gary.zeal;
  ticks(surfSprint, 1);
  ticks(controlSprint, 1);
  const surfGain = surfSprint.gary.zeal - surfBefore;
  const controlGain = controlSprint.gary.zeal - controlBefore;
  assert.ok(surfGain > controlGain + 0.001, `surf Zeal gain ${surfGain} should beat ${controlGain}`);

  // Leaving the ice clears surfing even before its timer expires.
  const leave = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 200, x2: 430 }], startX: 300 }), seed: SEED });
  ticks(leave, 40);
  startSurf(leave);
  let guard = 0;
  while (leave.gary.x < 520 && guard++ < 180) leave.tick();
  assert.ok(leave.gary.x >= 520);
  ticks(leave, 18);
  assert.equal(leave.gary.surfingUntil, 0);
  assert.equal(leave.gary.isSurfing(leave.now), false);
});

test('Ice Surfing counter-gust and an active Earth pillar safely brake Gary', () => {
  const sim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 1400 }], startX: 200 }), seed: SEED });
  ticks(sim, 70);
  startSurf(sim);
  const g = sim.gary;
  assert.equal(g.isSurfing(sim.now + 1), true);
  ticks(sim, 18);
  assert.equal(g.isSurfing(sim.now + 1), true);
  sim.powers.gust(g.x + 20, g.y, g.x - 70, g.y);
  const brakeEvents = sim.drainEvents();
  assert.ok(brakeEvents.some((e) => e.type === 'surfBrake'));
  assert.equal(g.surfingUntil, 0);
  assert.ok(g.ignoreImpactUntil >= sim.now + 220 - 1);

  const pillarSim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 1400 }], startX: 200 }), seed: SEED });
  ticks(pillarSim, 70);
  const pg = pillarSim.gary;
  const pillarX = Math.round(pg.x + 260);
  pillarSim.powers.raiseEarth(pillarX, pillarSim.terrain.heightAt(pillarX) - 160);
  startSurf(pillarSim);
  const seen: SimEvent[] = [];
  for (let i = 0; i < 140; i++) {
    pillarSim.tick();
    seen.push(...pillarSim.drainEvents());
    if (seen.some((e) => e.type === 'surfBrake')) break;
  }
  assert.ok(seen.some((e) => e.type === 'surfBrake'), 'pillar backstop should emit surfBrake');
  assert.equal(pg.alive, true);
  assert.ok(Math.abs(pg.body.velocity.x) < 0.5, `expected zeroed vx, got ${pg.body.velocity.x}`);
  assert.equal(pg.surfingUntil, 0);
  assert.equal(pg.surfBrakeGraceUntil, 0);
});

test('HUD Devotion badge, Faith glow, callouts, Gilded shrines, and the surf pose render cleanly', async () => {
  const { Hud } = await import('../src/ui/hud');
  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement);
    const sim = new Sim({ level: makeTestLevel(), seed: SEED });
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 120, y: 80 }),
    } as unknown as import('../src/render/renderer').Renderer;
    const badge = () => allByClass(parent, 'devotion-badge')[0]!;
    const faithBar = () => allByClass(parent, 'faith-bar')[0]!;

    sim.devotionStreak = 1;
    hud.update(sim, fakeRenderer);
    assert.equal(badge().hidden, false);
    assert.equal(badge().textContent, 'DEVOTION ×1');
    assert.equal(faithBar().classList.contains('is-divine-flow'), false);

    sim.devotionStreak = 2;
    hud.update(sim, fakeRenderer);
    assert.equal(badge().textContent, 'DEVOTION ×2');

    sim.devotionStreak = 4;
    hud.update(sim, fakeRenderer);
    assert.match(badge().textContent, /DIVINE FLOW ×4/);
    assert.equal(badge().classList.contains('is-tier-3'), true);
    assert.equal(faithBar().classList.contains('is-divine-flow'), true);

    hud.onEvents(
      [
        { type: 'clutchSave', x: 100, y: 200, refund: SKILL.clutchFaithBonus },
        { type: 'iceSurf', x: 100, y: 200 },
        { type: 'surfBrake', x: 100, y: 200 },
      ],
      0,
      sim,
    );
    const pending = (hud as unknown as { pendingCallouts: { text: string; tone: string }[] }).pendingCallouts;
    assert.deepEqual(pending.map((c) => [c.text, c.tone]), [
      [`CLUTCH! +${SKILL.clutchFaithBonus}`, 'gold'],
      ['ICE SURF!', 'sky'],
      ['CLEAN STOP!', 'sky'],
    ]);

    sim.devotionStreak = 0;
    hud.update(sim, fakeRenderer);
    assert.equal(badge().hidden, true);
    assert.equal(faithBar().classList.contains('is-divine-flow'), false);

    sim.devotionStreak = 3;
    hud.update(sim, fakeRenderer);
    assert.equal(badge().hidden, false);
    hud.reset(sim);
    assert.equal(badge().hidden, true);
    assert.equal(faithBar().classList.contains('is-divine-flow'), false);
  });

  const plain = makeShrine('earth', 400);
  assert.equal(plain.getObjectByName('devotionHalo'), undefined);
  const warm = makeShrine('earth', 400, undefined, 2);
  assert.ok(warm.getObjectByName('devotionHalo'));
  assert.equal(warm.children.filter((c) => c.name === 'devotionSpark').length, 0);
  const gilded = makeShrine('gust', 400, undefined, 3);
  assert.ok(gilded.getObjectByName('flame'));
  assert.ok(gilded.getObjectByName('devotionHalo'));
  assert.equal(gilded.children.filter((c) => c.name === 'devotionSpark').length, 2);
  const golds = new Set<number>();
  gilded.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const color = (mat as THREE.MeshToonMaterial).color;
      if (color) golds.add(color.getHex());
    }
  });
  assert.ok(golds.has(0xffc532) && golds.has(0xffe37a));

  const iceSim = new Sim({ level: makeIceLevel({ iceZones: [{ x1: 50, x2: 1400 }], startX: 200 }), seed: SEED });
  ticks(iceSim, 70);
  const normalPose = new GaryAnimation().sample(iceSim);
  startSurf(iceSim);
  const surfAnimation = new GaryAnimation();
  const surfPose = surfAnimation.sample(iceSim);
  assert.ok(surfPose.shLz > 1.3, `wide balance arm expected, got ${surfPose.shLz}`);
  assert.ok(surfPose.knL > 1.1, `bent knee crouch expected, got ${surfPose.knL}`);
  assert.ok(surfPose.mouthWidth > normalPose.mouthWidth);
});

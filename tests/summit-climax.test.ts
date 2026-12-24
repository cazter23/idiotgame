// Interactive Summit Climax ("Touch the Sun!" Finale): free post-win sandbox,
// sun boop styles, guardrails, moment render/audio polish, and zero stat pollution.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import * as THREE from 'three';
import { ENERGY, SUMMIT, TICK_MS } from '../src/sim/config';
import type { PowerKind } from '../src/sim/powers';
import { Sim, type SimEvent, type SunBoopStyle } from '../src/sim/sim';
import { LINES } from '../src/sim/lines';
import { GaryAnimation } from '../src/render/gary-animation';
import { GaryView } from '../src/render/gary-view';
import { Fx, setReducedMotion } from '../src/render/fx';
import { Panorama } from '../src/render/panorama';
import { SunView } from '../src/render/sun-view';
import { Atmosphere } from '../src/render/atmosphere';
import { WorldView } from '../src/render/world';
import { SfxController } from '../src/audio/sfx';
import type { AudioLoader } from '../src/audio/loader';
import { withFakeDom } from './fake-dom';
import { makeTestLevel, SEED } from './helpers';

const SPRINT_TARGETS = { seed: 99, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 };

type BoopEvent = Extract<SimEvent, { type: 'sunBoop' }>;

function summitSim(
  loadout: readonly PowerKind[] = ['gust', 'nimbus', 'tether'],
  opts: { sprint?: boolean } = {},
) {
  const level = makeTestLevel(opts.sprint ? { sprint: { ...SPRINT_TARGETS, splits: [{ label: 'First Gate', x: 300 }] } } : {});
  const sim = new Sim({ level, mode: opts.sprint ? 'sprint' : 'casual', loadout, seed: SEED });
  if (opts.sprint) {
    sim.teleportGary(320);
    sim.tick();
    sim.drainEvents();
  }
  sim.teleportGary(level.summitX + 20);
  sim.tick();
  const winEvents = sim.drainEvents();
  return { sim, level, winEvents };
}

function tickCollect(sim: Sim, ticks: number, sink?: SimEvent[]): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      events.push(e);
      sink?.push(e);
    }
  }
  return events;
}

function hasMaterialColor(root: THREE.Object3D, colors: readonly number[]): boolean {
  let found = false;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      const col = (mat as THREE.MeshBasicMaterial).color;
      if (col && colors.includes(col.getHex())) found = true;
    }
  });
  return found;
}

test('summit climax freezes Sprint clock, splits, ghost, and Career stats while powers stay free', () => {
  const { sim, winEvents } = summitSim(['gust', 'nimbus', 'tether'], { sprint: true });
  assert.equal(sim.won, true);
  assert.ok(winEvents.some((e) => e.type === 'win'), 'win event fires immediately on crossing summitX');
  const wonAt = sim.wonAt;
  assert.ok(wonAt !== null);
  assert.ok(sim.sprintSplitTimes.length >= 1, 'Sprint split recorded before win');
  assert.equal(sim.sprintSegmentTimes.length, 2, 'final summit segment recorded on the win tick');
  const frozen = {
    wonAt,
    runTimeMs: sim.runTimeMs,
    splitTimes: [...sim.sprintSplitTimes],
    segments: [...sim.sprintSegmentTimes],
    ghost: sim.ghostSamples.map((s) => [...s]),
    shrines: sim.shrines.length,
    deaths: sim.deaths,
    miracles: sim.miracles,
    clutchSaves: sim.clutchSaves,
    devotionStreak: sim.devotionStreak,
    peakZeal: sim.peakZeal,
    bestAlt: sim.bestAlt,
    friendlyFireDeaths: sim.friendlyFireDeaths,
  };
  assert.equal(sim.powers.enabled, true, 'powers stay enabled during the victory lap');
  assert.equal(sim.powers.costScale, 0, 'climax powers are free');
  assert.equal(sim.powers.energy, ENERGY.max, 'Faith starts full on win');

  const postEvents: SimEvent[] = [];
  // Free Gust launch skyward, then Nimbus cushion and Halo Tether latches around Gary.
  const g = sim.gary;
  sim.powers.gust(g.x, g.y, g.x, g.y - 300);
  tickCollect(sim, 20, postEvents);
  sim.powers.summonNimbus(sim.gary.x, sim.terrain.heightAt(sim.gary.x) - 13);
  tickCollect(sim, 12, postEvents);
  sim.powers.summonTether(sim.gary.x, sim.gary.y - 100);
  tickCollect(sim, 20, postEvents);
  sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x, sim.gary.y - 300);
  tickCollect(sim, 220, postEvents);

  assert.equal(sim.wonAt, frozen.wonAt, 'wonAt stays frozen');
  assert.equal(sim.runTimeMs, frozen.runTimeMs, 'Sprint clock stays frozen');
  assert.deepEqual(sim.sprintSplitTimes, frozen.splitTimes);
  assert.deepEqual(sim.sprintSegmentTimes, frozen.segments);
  assert.deepEqual(sim.ghostSamples, frozen.ghost);
  assert.equal(sim.shrines.length, frozen.shrines);
  assert.equal(sim.deaths, frozen.deaths);
  assert.equal(sim.miracles, frozen.miracles);
  assert.equal(sim.clutchSaves, frozen.clutchSaves);
  assert.equal(sim.devotionStreak, frozen.devotionStreak);
  assert.equal(sim.peakZeal, frozen.peakZeal);
  assert.equal(sim.bestAlt, frozen.bestAlt);
  assert.equal(sim.friendlyFireDeaths, frozen.friendlyFireDeaths);
  assert.equal(sim.gary.alive, true);

  for (const forbidden of [
    'death',
    'shrine',
    'synergy',
    'clutchSave',
    'devotion',
    'respawn',
    'sprintSplit',
    'sprintReset',
    'featherLanding',
  ]) {
    assert.equal(postEvents.filter((e) => e.type === forbidden).length, 0, `no ${forbidden} events during climax`);
  }
  // killGary is completely inert once Gary has won.
  sim.killGary('test', 'splat');
  sim.debugKill('splat');
  assert.equal(sim.deaths, frozen.deaths);
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.gary.state, 'won');

  // Boulder loadout also fires freely without polluting stats.
  const boulderRun = summitSim(['gust', 'boulder', 'nimbus']);
  const b = boulderRun.sim;
  const bDeaths = b.deaths;
  const bShrines = b.shrines.length;
  const bEvents: SimEvent[] = [];
  b.powers.dropBoulder(b.level.summitX - 40);
  b.powers.summonNimbus(b.gary.x, b.terrain.heightAt(b.gary.x) - 13);
  b.powers.gust(b.gary.x, b.gary.y, b.gary.x, b.gary.y - 300);
  tickCollect(b, 160, bEvents);
  assert.equal(b.deaths, bDeaths);
  assert.equal(b.shrines.length, bShrines);
  for (const forbidden of ['death', 'shrine', 'synergy', 'clutchSave', 'devotion', 'respawn']) {
    assert.equal(bEvents.filter((e) => e.type === forbidden).length, 0);
  }
  assert.equal(b.powers.enabled, true);
  assert.equal(b.powers.costScale, 0);
  assert.equal(b.powers.energy, ENERGY.max, 'free casts keep Faith at max');
});

test('summit guardrails clamp back, forward, and ceiling travel while powers stay free', () => {
  const { sim, level } = summitSim(['gust', 'nimbus', 'tether']);
  sim.drainEvents();
  const minX = level.summitX - SUMMIT.guardBackPx;
  const maxX = level.summitX + SUMMIT.guardForwardPx;
  const groundY = sim.terrain.heightAt(level.summitX);
  const ceilingY = groundY - SUMMIT.boopHeightPx - 90;

  // Flung far behind the summit: clamped to guardBack and bounced gently uphill.
  Matter.Body.setPosition(sim.gary.body, { x: minX - 300, y: sim.gary.y });
  Matter.Body.setVelocity(sim.gary.body, { x: -8, y: 0 });
  sim.tick();
  sim.drainEvents();
  assert.ok(sim.gary.x >= minX - 1e-6, `left guardrail should hold (x=${sim.gary.x}, min=${minX})`);
  assert.ok(sim.gary.body.velocity.x > 0, 'left guardrail bounces Gary forward');

  // Flung past the right guardrail: clamped and bounced back toward the summit flag.
  Matter.Body.setPosition(sim.gary.body, { x: maxX + 300, y: sim.gary.y });
  Matter.Body.setVelocity(sim.gary.body, { x: 8, y: 0 });
  sim.tick();
  sim.drainEvents();
  assert.ok(sim.gary.x <= maxX + 1e-6, `right guardrail should hold (x=${sim.gary.x}, max=${maxX})`);
  assert.ok(sim.gary.body.velocity.x < 0, 'right guardrail bounces Gary back');

  // Ceiling cushion damps upward velocity and keeps Gary on-screen.
  Matter.Body.setPosition(sim.gary.body, { x: level.summitX, y: ceilingY - 250 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: -20 });
  sim.tick();
  sim.drainEvents();
  assert.ok(sim.gary.y >= ceilingY - 1e-6, 'ceiling cushion keeps Gary below the soft ceiling');
  assert.ok(sim.gary.body.velocity.y >= 0, 'ceiling cushion damps upward velocity');

  // Free casts never spend Faith or disable powers.
  sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x, sim.gary.y - 260);
  sim.powers.summonNimbus(sim.gary.x, groundY - 13);
  sim.powers.summonTether(sim.gary.x, sim.gary.y - 120);
  sim.tick();
  sim.drainEvents();
  assert.equal(sim.powers.enabled, true);
  assert.equal(sim.powers.costScale, 0);
  assert.equal(sim.powers.energy, ENERGY.max);
});

test('hands-off auto-jump peaks shy of the sun and climax opens the summary after climaxMs', () => {
  const { sim } = summitSim(['gust', 'nimbus', 'tether']);
  const wonAt = sim.wonAt!;
  let hopAt: number | null = null;
  for (let i = 0; i < 300; i++) {
    sim.tick();
    const events = sim.drainEvents();
    if (hopAt === null) {
      const hop = events.find((e) => e.type === 'garyCue' && e.kind === 'hop');
      if (hop) hopAt = sim.now;
    }
    if (sim.now - wonAt < SUMMIT.climaxMs - 1) {
      assert.equal(sim.summitReadyForSummary, false, 'summary waits for the full climax beat');
    }
  }
  assert.ok(hopAt !== null, 'hands-off Gary performs an eager solo super-hop');
  assert.ok(hopAt! - wonAt >= SUMMIT.autoJumpMs - 1e-6, 'auto-jump waits autoJumpMs');
  assert.equal(sim.summitBooped, false, 'solo auto-hop peaks shy of the sun boop height');
  assert.equal(sim.summitBoopStyle, null);
  assert.equal(sim.summitReadyForSummary, true);
  assert.ok(sim.now - wonAt >= SUMMIT.climaxMs);
});

test('Gust launch above boop height emits one highFive sunBoop and finishes after postBoopMs', () => {
  const { sim } = summitSim(['gust', 'nimbus', 'tether']);
  sim.drainEvents();
  const g = sim.gary;
  sim.powers.gust(g.x, g.y, g.x, g.y - 300);
  let boop: BoopEvent | undefined;
  const events: SimEvent[] = [];
  for (let i = 0; i < 120 && !boop; i++) {
    sim.tick();
    const tickEvents = sim.drainEvents();
    events.push(...tickEvents);
    boop = tickEvents.find((e): e is BoopEvent => e.type === 'sunBoop');
  }
  assert.ok(boop, 'Gust launch should trigger a sunBoop');
  assert.equal(boop!.style, 'highFive');
  assert.equal(sim.summitBooped, true);
  assert.equal(sim.summitBoopStyle, 'highFive');
  assert.ok(sim.summitBoopAt !== null);
  assert.equal(events.filter((e) => e.type === 'sunBoop').length, 1, 'sunBoop emits exactly once');
  assert.ok(LINES.sunBoop.includes(sim.gary.speech.text), `boop line should come from sunBoop pool, got "${sim.gary.speech.text}"`);

  const boopAt = sim.summitBoopAt!;
  assert.equal(sim.summitReadyForSummary, false, 'summary waits postBoopMs after the boop');
  let readyAt: number | null = null;
  for (let i = 0; i < 130; i++) {
    sim.tick();
    sim.drainEvents();
    if (sim.now - boopAt < SUMMIT.postBoopMs - 1) {
      assert.equal(sim.summitReadyForSummary, false);
    }
    if (sim.summitReadyForSummary) {
      readyAt = sim.now;
      break;
    }
  }
  assert.ok(readyAt !== null, 'summit summary should become ready after postBoopMs');
  assert.ok(readyAt! - boopAt >= SUMMIT.postBoopMs - 1e-6);
  assert.ok(readyAt! - boopAt <= SUMMIT.postBoopMs + TICK_MS + 1e-6, 'post-boop summary opens promptly');
  assert.equal(sim.summitBoopStyle, 'highFive');
});

test('cosmicDunk triggers from Nimbus bounce, Tether latch, or two power touches', () => {
  // 1) Nimbus bounce + upward Gust.
  {
    const { sim } = summitSim(['gust', 'nimbus', 'tether']);
    sim.drainEvents();
    const ground = sim.terrain.heightAt(sim.gary.x);
    sim.powers.summonNimbus(sim.gary.x, ground - 13);
    let bounced = false;
    for (let i = 0; i < 24 && !bounced; i++) {
      sim.tick();
      bounced = sim.drainEvents().some((e) => e.type === 'nimbusBounce' && e.kind === 'gary');
    }
    assert.equal(bounced, true, 'Nimbus Cloud should bounce Gary during the climax');
    sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x, sim.gary.y - 300);
    let boop: BoopEvent | undefined;
    for (let i = 0; i < 80 && !boop; i++) {
      sim.tick();
      boop = sim.drainEvents().find((e): e is BoopEvent => e.type === 'sunBoop');
    }
    assert.ok(boop);
    assert.equal(boop!.style, 'cosmicDunk');
    assert.equal(sim.summitBoopStyle, 'cosmicDunk');
    assert.ok(LINES.sunCosmicDunk.includes(sim.gary.speech.text));
  }

  // 2) Tether latch + upward Gust.
  {
    const { sim } = summitSim(['gust', 'nimbus', 'tether']);
    sim.drainEvents();
    const anchor = sim.powers.summonTether(sim.gary.x, sim.gary.y - 120);
    assert.ok(anchor);
    let latched = false;
    for (let i = 0; i < 24 && !latched; i++) {
      sim.tick();
      latched = sim.drainEvents().some((e) => e.type === 'tetherLatch' && e.kind === 'gary');
    }
    assert.equal(latched, true, 'Halo Tether should latch onto Gary during the climax');
    sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x, sim.gary.y - 300);
    let boop: BoopEvent | undefined;
    for (let i = 0; i < 80 && !boop; i++) {
      sim.tick();
      boop = sim.drainEvents().find((e): e is BoopEvent => e.type === 'sunBoop');
    }
    assert.ok(boop);
    assert.equal(boop!.style, 'cosmicDunk');
    assert.equal(sim.summitBoopStyle, 'cosmicDunk');
    assert.equal(sim.summitBooped, true);
  }

  // 3) Two separate Gust touches (respecting the 250 ms gust cooldown).
  {
    const { sim } = summitSim(['gust', 'nimbus', 'tether']);
    sim.drainEvents();
    let g = sim.gary;
    sim.powers.gust(g.x, g.y, g.x, g.y - 120);
    tickCollect(sim, 20);
    g = sim.gary;
    sim.powers.gust(g.x, g.y, g.x, g.y - 300);
    let boop: BoopEvent | undefined;
    for (let i = 0; i < 80 && !boop; i++) {
      sim.tick();
      boop = sim.drainEvents().find((e): e is BoopEvent => e.type === 'sunBoop');
    }
    assert.ok(boop);
    assert.equal(boop!.style, 'cosmicDunk');
  }
});

test('dropping a boulder into the sun emits one sunBonk without blocking Gary highFive', () => {
  const { sim, level } = summitSim(['gust', 'boulder', 'tether']);
  sim.drainEvents();
  sim.powers.dropBoulder(level.summitX - 40);
  const bonks: BoopEvent[] = [];
  for (let i = 0; i < 40; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'sunBoop') bonks.push(e);
    }
  }
  assert.equal(bonks.length, 1, 'sunBonk fires once per climax');
  assert.equal(bonks[0].style, 'sunBonk');
  assert.equal(sim.summitSunBonked, true);
  assert.equal(sim.summitBooped, false, 'a rock bonk does not count as Gary booping the sun');
  assert.equal(sim.summitBoopStyle, null);
  assert.ok(LINES.sunBonk.includes(sim.gary.speech.text));

  // Never spams while the boulder hangs around.
  const repeat: SimEvent[] = tickCollect(sim, 45);
  assert.equal(repeat.filter((e) => e.type === 'sunBoop').length, 0, 'sunBonk does not repeat');

  // Gary can still get his own High-Five with a Gust.
  sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x, sim.gary.y - 300);
  let garyBoop: BoopEvent | undefined;
  for (let i = 0; i < 100 && !garyBoop; i++) {
    sim.tick();
    garyBoop = sim.drainEvents().find((e): e is BoopEvent => e.type === 'sunBoop');
  }
  assert.ok(garyBoop);
  assert.equal(garyBoop!.style, 'highFive');
  assert.equal(sim.summitBoopStyle, 'highFive');
});

test('SunView summit invitation glow, boop flinch/shockwave, quality, reducedMotion, and reset', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
    camera.position.set(0, 2, 25);
    camera.lookAt(0, 2, 0);
    camera.updateMatrixWorld();
    const sun = new SunView(scene);
    const atmo = new Atmosphere(1100, 0, 'sunny');
    const sample = atmo.sample(1100);
    const ring = sun.group.getObjectByName('sunBoopRing') as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    const halo = sun.group.getObjectByName('sunHalo') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    const core = sun.group.getObjectByName('sunCore') as THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    assert.ok(ring && halo && core);
    assert.equal(ring.visible, false);

    sun.setQuality('high');
    sun.setSummitMode(false);
    sun.update(camera, sample, 0);
    const baseScale = sun.group.scale.x;
    const baseHalo = halo.material.opacity;
    const baseCore = core.material.color.getHex();

    // Summit invitation: +12% sun size and brighter halo.
    sun.setSummitMode(true);
    sun.update(camera, sample, 0);
    assert.ok(sun.group.scale.x > baseScale * 1.1 && sun.group.scale.x < baseScale * 1.15, 'summit invitation enlarges the sun ~12%');
    assert.ok(halo.material.opacity > baseHalo + 0.09, 'summit invitation brightens the halo');

    // Cosmic Dunk boop: flash, elastic wobble and expanding additive ring.
    sun.triggerBoop('cosmicDunk');
    sun.update(camera, sample, 0);
    assert.equal(ring.visible, true);
    assert.ok(ring.material.opacity > 0.9, 'ring starts bright');
    assert.equal(ring.material.blending, THREE.AdditiveBlending);
    assert.equal(ring.material.depthWrite, false);
    assert.equal(ring.material.fog, false);
    assert.ok(ring.scale.x < 1.1, 'ring starts near sun radius');
    assert.notEqual(core.material.color.getHex(), baseCore, 'boop flashes the sun core');
    sun.update(camera, sample, 0.3);
    assert.ok(ring.scale.x > 1.5, 'ring expands outward');
    assert.ok(ring.material.opacity < 0.9, 'ring fades as it expands');
    assert.notEqual(sun.group.scale.x, sun.group.scale.y, 'sun squash-stretches elastically');
    sun.update(camera, sample, 0.8);
    assert.equal(ring.visible, false, 'ring hides after 0.65 s and boop settles by 0.75 s');
    assert.ok(Math.abs(sun.group.scale.x - sun.group.scale.y) < 1e-9, 'wobble ends cleanly');
    assert.equal(sun.group.scale.x, sun.group.scale.x);

    // Low quality hides the shockwave ring.
    sun.setQuality('low');
    sun.triggerBoop('highFive');
    sun.update(camera, sample, 1.2);
    assert.equal(ring.visible, false);

    // Reduced motion skips wobble, keeps a static ring fade, and respects reset().
    sun.setQuality('high');
    sun.setReducedMotion(true);
    sun.setSummitMode(false);
    sun.setSummitMode(true);
    sun.triggerBoop('sunBonk');
    sun.update(camera, sample, 2.0);
    assert.ok(Math.abs(sun.group.scale.x - sun.group.scale.y) < 1e-9, 'reducedMotion skips squash-stretch wobble');
    assert.equal(ring.visible, true);
    assert.ok(Math.abs(ring.scale.x - 2.0) < 1e-9, 'reducedMotion ring does not expand');
    sun.reset();
    assert.equal(ring.visible, false);
    sun.update(camera, sample, 3.0);
    assert.ok(Math.abs(sun.group.scale.x - sun.group.scale.y) < 1e-9);
    sun.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('GaryAnimation plays 3-phase won poses and stays calm under reducedMotion', () => {
  const { sim } = summitSim(['gust', 'nimbus', 'tether']);
  const animation = new GaryAnimation();
  const g = sim.gary;

  // Phase 1: pre-boop on ground, excited hop and skyward beckon.
  g.lastGroundAt = sim.now;
  Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
  const pre = animation.sample(sim);
  assert.equal(pre.yaw, 0);
  assert.ok(pre.headTilt < -0.3);
  assert.ok(pre.shLz > 2.0 && pre.shRz < -2.0);
  assert.ok(pre.bodyY > -0.1);

  // Phase 2a: rising toward the sun, Superman High-Five Reach.
  g.lastGroundAt = -1e9;
  Matter.Body.setVelocity(g.body, { x: 0, y: -8 });
  const reach = animation.sample(sim);
  assert.ok(reach.shR < -2.8, `rising arm reaches skyward, got ${reach.shR}`);
  assert.ok(reach.pupil > 1.2 && reach.mouthOpen > 0.8);

  // Phase 2b: post-boop airborne Starfish Victory Glide.
  sim.summitBooped = true;
  sim.summitBoopAt = sim.now;
  Matter.Body.setVelocity(g.body, { x: 0, y: 1.5 });
  const glide = animation.sample(sim);
  assert.ok(glide.shLz > 2.3 && glide.shRz < -2.3);
  assert.ok(glide.mouthWidth > 1.2);

  // Phase 3: post-boop grounded Champion Pose beside the flag.
  Matter.Body.setPosition(g.body, { x: g.x, y: sim.terrain.heightAt(g.x) - 16 });
  g.lastGroundAt = sim.now;
  Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
  const hero = animation.sample(sim);
  assert.equal(hero.yaw, 0);
  assert.ok(hero.shLz > 2.6 && hero.shRz < -2.6);
  assert.ok(hero.mouthOpen > 0.6 && hero.mouthWidth > 1.1);

  animation.setReducedMotion(true);
  sim.now += 500;
  const calmA = animation.sample(sim);
  sim.now += 300;
  const calmB = animation.sample(sim);
  assert.equal(calmB.bodyY, calmA.bodyY, 'reducedMotion holds a calm steady champion stance');
  assert.equal(calmA.shLz, calmB.shLz);
});

test('Fx renders sunBoop fireworks and harmless beanie singe smoke with quality/reducedMotion gates', () => {
  withFakeDom(() => {
    const { sim } = summitSim(['gust', 'nimbus', 'tether']);
    const scene = new THREE.Scene();
    const fx = new Fx(scene);
    fx.setQuality('high');
    setReducedMotion(false);
    const group = scene.getObjectByName('fx')!;
    const before = group.children.length;
    fx.onEvents([{ type: 'sunBoop', style: 'cosmicDunk', x: sim.gary.x, y: sim.gary.y }], sim);
    const normalAdded = group.children.length - before;
    assert.ok(normalAdded >= 24, `cosmicDunk sunburst should spawn plenty of particles, got ${normalAdded}`);
    assert.equal(hasMaterialColor(group, [0xffe46b, 0xfff6c2, 0xff6b6b, 0x66e0ff]), true);

    // sunBonk is smaller and orange/gold; highFive sits between.
    const countFor = (style: SunBoopStyle, reduced = false) => {
      const s = new THREE.Scene();
      const f = new Fx(s);
      f.setQuality('high');
      setReducedMotion(reduced);
      const g = s.getObjectByName('fx')!;
      const n0 = g.children.length;
      f.onEvents([{ type: 'sunBoop', style, x: sim.gary.x, y: sim.gary.y }], sim);
      return g.children.length - n0;
    };
    setReducedMotion(false);
    const highFiveAdded = countFor('highFive');
    const bonkAdded = countFor('sunBonk');
    const reducedAdded = countFor('cosmicDunk', true);
    assert.ok(normalAdded > highFiveAdded && highFiveAdded > bonkAdded, 'boop styles escalate firework size');
    assert.ok(reducedAdded < normalAdded, 'reducedMotion halves confetti burst');
    setReducedMotion(false);

    // Happy singed-beanie smoke puffs rise after a sun boop (baseScale 0.42), off on low quality.
    sim.summitBooped = true;
    sim.summitBoopAt = sim.now;
    for (let i = 0; i < 5; i++) {
      sim.tick();
      sim.drainEvents();
      fx.update(0.05, sim);
    }
    let smokeFound = false;
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (mat.color && mat.color.getHex() === 0xcfc2a4 && mesh.scale.x < 0.8) smokeFound = true;
    });
    assert.equal(smokeFound, true, 'post-boop singe smoke wisps off Gary beanie');
    fx.clear();
    fx.setQuality('low');
    sim.summitBooped = true;
    sim.summitBoopAt = sim.now;
    for (let i = 0; i < 5; i++) {
      sim.tick();
      sim.drainEvents();
      fx.update(0.05, sim);
    }
    assert.equal(scene.getObjectByName('fx')!.children.length, 1, 'low quality emits no singe smoke');
    fx.setQuality('high');
  });
});

test('WorldView boosts summit marmots on win and sunBoop and resets cleanly on setSim', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const sim = new Sim({ levelId: 'tutorial', seed: SEED });
    const world = new WorldView(scene, sim);
    const marmots = (world as unknown as {
      marmots: Array<{ x: number; cheerTier: number; cheerTimer: number }>;
    }).marmots;
    const summitX = sim.level.summitX;
    const near = marmots.filter((m) => Math.abs(m.x - summitX) <= 900);
    const far = marmots.filter((m) => Math.abs(m.x - summitX) > 900);
    assert.ok(near.length >= 1 && far.length >= 1, 'tutorial has near-summit and distant marmots');

    world.onEvents([{ type: 'win', seconds: 1 }]);
    for (const m of near) {
      assert.equal(m.cheerTier, 3);
      assert.ok(m.cheerTimer >= 3.8 - 1e-6);
    }
    for (const m of far) assert.equal(m.cheerTier, 0, 'distant marmots stay unbothered');

    for (const m of near) {
      m.cheerTier = 0;
      m.cheerTimer = 0;
    }
    world.onEvents([{ type: 'sunBoop', style: 'highFive', x: summitX, y: 0 }]);
    for (const m of near) {
      assert.equal(m.cheerTier, 3);
      assert.ok(m.cheerTimer >= 3.8 - 1e-6);
    }

    const nextSim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
    world.setSim(nextSim);
    const nextMarmots = (world as unknown as {
      marmots: Array<{ x: number; cheerTier: number; cheerTimer: number }>;
    }).marmots;
    assert.ok(nextMarmots.length >= 1);
    assert.ok(nextMarmots.every((m) => m.cheerTier === 0 && m.cheerTimer === 0), 'setSim resets marmot cheers');
    world.onEvents([{ type: 'win', seconds: 1 }]);
    for (const m of nextMarmots) {
      if (Math.abs(m.x - nextSim.level.summitX) <= 900) assert.equal(m.cheerTier, 3);
    }
    world.dispose();
    assert.equal(scene.children.length, 0);
  });
});

test('Sfx.sunBoop layers distinct cues per style and never replays the win fanfare', () => {
  const played: Array<{ tag: string; rate: number }> = [];
  const context = {
    state: 'running' as AudioContextState,
    currentTime: 0,
    createGain() {
      return { gain: { value: 1 }, connect: (dest: unknown) => dest, disconnect() {} };
    },
    createBufferSource() {
      const source = {
        buffer: null as { clipTag: string } | null,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect: (dest: unknown) => dest,
        disconnect() {},
        start() {
          if (source.buffer) played.push({ tag: source.buffer.clipTag, rate: source.playbackRate.value });
        },
        stop() {},
      };
      return source;
    },
  } as unknown as AudioContext;
  const loader = {
    get: (name: string) => ({ clipTag: name }),
    prioritize() {},
    load: async (name: string) => ({ clipTag: name }),
  } as unknown as AudioLoader;
  const sfx = new SfxController(context, {} as AudioNode, loader);
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  sfx.reset(sim);

  const playStyle = (style: SunBoopStyle) => {
    played.length = 0;
    sfx.sunBoop(style);
    return played.map((p) => p.tag);
  };
  const highFive = playStyle('highFive');
  assert.ok(highFive.includes('shrineShimmer'));
  assert.ok(highFive.includes('boing1') || highFive.includes('boing2'));
  assert.ok(highFive.includes('noticePop'));
  assert.equal(highFive.includes('winFanfare'), false);

  const cosmic = playStyle('cosmicDunk');
  assert.ok(cosmic.includes('shrineShimmer'));
  assert.ok(cosmic.includes('shrineChime'));
  assert.ok(cosmic.includes('swishHard'));
  assert.equal(cosmic.includes('winFanfare'), false);

  const bonk = playStyle('sunBonk');
  assert.ok(bonk.includes('bonk1') || bonk.includes('bonk2'));
  assert.ok(bonk.includes('rockBreak1') || bonk.includes('rockBreak2') || bonk.includes('rockBreak3'));
  assert.ok(bonk.includes('shrineShimmer'));
  assert.equal(bonk.includes('winFanfare'), false);
  assert.notDeepEqual(highFive, cosmic);
});

test('review-diff regressions: win clears panic/target state and Sky Boulder sunBonk fires in the visible sun band', () => {
  // 1) Pre-win panic/diving/target state clears immediately upon crossing summitX.
  const level = makeTestLevel();
  const sim = new Sim({ level, loadout: ['gust', 'boulder', 'tether'], seed: SEED });
  sim.gary.panicking = true;
  sim.gary.diving = true;
  sim.teleportGary(level.summitX + 20);
  sim.tick();
  sim.drainEvents();
  assert.equal(sim.won, true);
  assert.equal(sim.gary.panicking, false, 'panic state must clear on win');
  assert.equal(sim.gary.diving, false, 'diving state must clear on win');
  assert.equal(sim.gary.target, null, 'hazard target must clear on win');

  // 2) Dropped Sky Boulder triggers sunBonk inside the visible sun band [boopY - 120, boopY], not 335 px off-screen.
  const groundY = sim.terrain.heightAt(level.summitX);
  const boopY = groundY - SUMMIT.boopHeightPx;
  sim.powers.dropBoulder(level.summitX - 40);
  let bonk: BoopEvent | undefined;
  for (let i = 0; i < 60 && !bonk; i++) {
    sim.tick();
    bonk = sim.drainEvents().find((e): e is BoopEvent => e.type === 'sunBoop');
  }
  assert.ok(bonk, 'falling Sky Boulder should trigger sunBonk as it passes through the visible sun band');
  assert.equal(bonk!.style, 'sunBonk');
  assert.ok(bonk!.y <= boopY && bonk!.y >= boopY - 120, `sunBonk should occur inside visible sun band [${boopY - 120}, ${boopY}], got y=${bonk!.y}`);
});

test('multi-boop sun juggle (1x -> 2x -> 3x superBoop), power finale gags, expressive sun face, aurora flare, marmot party, and Gary victory halo', () => {
  withFakeDom(() => {
    // 1) Multi-boop escalation: 1x highFive -> 2x cosmicDunk -> 3x superBoop + Victory Halo earned.
    const { sim, level } = summitSim(['gust', 'nimbus', 'tether']);
    const groundY = sim.terrain.heightAt(level.summitX);
    const boopY = groundY - SUMMIT.boopHeightPx;
    const boops: BoopEvent[] = [];

    for (let round = 0; round < 3; round++) {
      // Drop Gary below boopY + 40, wait cooldown, then pop him cleanly up into the sun.
      Matter.Body.setPosition(sim.gary.body, { x: level.summitX, y: boopY + 60 });
      Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
      tickCollect(sim, 30);
      Matter.Body.setPosition(sim.gary.body, { x: level.summitX, y: boopY - 10 });
      Matter.Body.setVelocity(sim.gary.body, { x: 0, y: -4 });
      for (const e of tickCollect(sim, 4)) {
        if (e.type === 'sunBoop') boops.push(e);
      }
    }
    assert.equal(boops.length, 3, 'player should be able to juggle up to 3 Sun Boops');
    assert.deepEqual(
      boops.map((b) => [b.count, b.style]),
      [
        [1, 'highFive'],
        [2, 'cosmicDunk'],
        [3, 'superBoop'],
      ],
    );
    assert.equal(sim.summitBoopCount, 3);
    assert.equal(sim.summitHaloEarned, true);

    // 4th attempt is capped cleanly at SUMMIT.maxBoops.
    Matter.Body.setPosition(sim.gary.body, { x: level.summitX, y: boopY + 60 });
    tickCollect(sim, 30);
    Matter.Body.setPosition(sim.gary.body, { x: level.summitX, y: boopY - 10 });
    const extraBoops = tickCollect(sim, 4).filter((e) => e.type === 'sunBoop');
    assert.equal(extraBoops.length, 0, 'boop juggles cap at SUMMIT.maxBoops');

    // 2) Power-specific gags: moonBounce, sunLasso, goldenPinball.
    const nimbusRun = summitSim(['gust', 'nimbus', 'tether']);
    const ng = nimbusRun.sim.terrain.heightAt(nimbusRun.sim.gary.x);
    nimbusRun.sim.powers.summonNimbus(nimbusRun.sim.gary.x, ng - 13);
    let sawMoonBounce = false;
    let sawMoonWindow = false;
    for (let i = 0; i < 24; i++) {
      nimbusRun.sim.tick();
      const evs = nimbusRun.sim.drainEvents();
      if (evs.some((e) => e.type === 'summitGag' && e.kind === 'moonBounce')) {
        sawMoonBounce = true;
        if (nimbusRun.sim.summitMoonUntil > nimbusRun.sim.now) sawMoonWindow = true;
      }
    }
    assert.equal(sawMoonBounce, true, 'summit Nimbus should emit moonBounce');
    assert.equal(sawMoonWindow, true, 'moonBounce activates low-gravity float window');

    const tetherRun = summitSim(['gust', 'nimbus', 'tether']);
    tetherRun.sim.powers.summonTether(tetherRun.sim.gary.x, tetherRun.sim.gary.y - 120);
    const tetherEvents = tickCollect(tetherRun.sim, 24);
    assert.ok(tetherEvents.some((e) => e.type === 'summitGag' && e.kind === 'sunLasso'), 'summit Tether should emit sunLasso');

    const pinballRun = summitSim(['gust', 'boulder', 'tether']);
    pinballRun.sim.powers.dropBoulder(pinballRun.level.summitX - 40);
    const pinballEvents = tickCollect(pinballRun.sim, 110);
    assert.ok(pinballEvents.some((e) => e.type === 'sunBoop' && e.style === 'sunBonk'));
    assert.ok(pinballEvents.some((e) => e.type === 'summitGag' && e.kind === 'goldenPinball'), 'bonked boulder becomes a golden pinball on landing');

    // 3) Expressive SunView face: happy on summit, wince on sunBonk, sunglasses on cosmicDunk / superBoop.
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1000);
    camera.position.set(0, 2, 25);
    camera.lookAt(0, 2, 0);
    camera.updateMatrixWorld();
    const sun = new SunView(scene);
    const atmo = new Atmosphere(1100, 0, 'sunny');
    const sample = atmo.sample(1100);
    const sunFace = sun.group.getObjectByName('sunFace')!;
    const happyFace = sun.group.getObjectByName('sunHappyFace')!;
    const winceFace = sun.group.getObjectByName('sunWinceFace')!;
    const shades = sun.group.getObjectByName('sunShades')!;
    assert.ok(sunFace && happyFace && winceFace && shades);
    sun.setSummitMode(false);
    sun.update(camera, sample, 0);
    assert.equal(sunFace.visible, false, 'face stays hidden before summit');

    sun.setSummitMode(true);
    sun.update(camera, sample, 0.2);
    assert.equal(sunFace.visible, true);
    assert.equal(happyFace.visible, true);
    assert.equal(shades.visible, false);

    sun.triggerBoop('sunBonk', 0);
    sun.update(camera, sample, 0.3);
    assert.equal(winceFace.visible, true, 'sun winces on boulder bonk');

    sun.triggerBoop('superBoop', 3);
    sun.update(camera, sample, 0.4);
    assert.equal(shades.visible, true, 'cool sunglasses drop onto the sun on superBoop');
    sun.dispose();

    // 4) Panorama Aurora super-flare decays cleanly after trigger.
    const panoScene = new THREE.Scene();
    const pano = new Panorama(panoScene);
    const glacierAtmo = new Atmosphere(12600, 0, 'glacier-aurora').sample(12000);
    pano.setQuality('high');
    pano.triggerAuroraFlare();
    pano.update(camera, glacierAtmo, 1.0, 'glacier-aurora');
    const aurora = panoScene.children[3] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    assert.ok(aurora.material.uniforms.uFlare.value > 0.85);
    pano.resetFlare();
    assert.equal(aurora.material.uniforms.uFlare.value, 0);
    pano.dispose();

    // 5) GaryView reveals golden victoryHalo once summitHaloEarned is true.
    const gScene = new THREE.Scene();
    const gView = new GaryView(gScene);
    const halo = gView.rig.head.getObjectByName('victoryHalo')!;
    assert.ok(halo);
    gView.update(sim, 1 / 60, false, 1);
    assert.equal(halo.visible, true, 'earned Victory Halo renders on Gary for the Polaroid');

    // 6) Summit party marmots pop up on win and flash escalating scorecards on boop.
    const wScene = new THREE.Scene();
    const wSim = new Sim({ level: makeTestLevel(), seed: SEED });
    const world = new WorldView(wScene, wSim);
    const partyMarmots: THREE.Object3D[] = [];
    wScene.traverse((o) => {
      if (o.name === 'summitPartyMarmot') partyMarmots.push(o);
    });
    assert.equal(partyMarmots.length, 2, 'two summit party marmots should be staged at the summit');
    world.update(1 / 60, 0.1, 1);
    assert.equal(partyMarmots[0].visible, false, 'party marmots stay hidden until win');
    wSim.teleportGary(wSim.level.summitX + 20);
    wSim.tick();
    world.onEvents(wSim.drainEvents());
    world.update(1 / 60, 0.2, 1);
    assert.equal(partyMarmots[0].visible, true, 'party marmots pop up once Gary wins');
    world.onEvents([{ type: 'sunBoop', style: 'superBoop', x: wSim.gary.x, y: wSim.gary.y, count: 3 }]);
    world.update(1 / 60, 0.25, 1);
    const card = partyMarmots[0].getObjectByName('scorecard')!;
    assert.equal(card.visible, true, 'party marmots hold up scorecards on Sun Boop');
    world.dispose();

    // 7) Fx mountain spectacles + 3-wave superBoop fireworks + gag bursts drain cleanly.
    const fxScene = new THREE.Scene();
    const fx = new Fx(fxScene);
    fx.setQuality('high');
    setReducedMotion(false);
    fx.onEvents(
      [
        { type: 'sunBoop', style: 'superBoop', x: sim.gary.x, y: sim.gary.y, count: 3 },
        { type: 'summitGag', kind: 'moonBounce', x: sim.gary.x, y: sim.gary.y },
        { type: 'summitGag', kind: 'sunLasso', x: sim.gary.x, y: sim.gary.y },
        { type: 'summitGag', kind: 'podiumLaunch', x: sim.gary.x, y: sim.gary.y },
        { type: 'summitGag', kind: 'goldenPinball', x: sim.gary.x, y: sim.gary.y },
      ],
      sim,
    );
    for (let i = 0; i < 40; i++) fx.update(0.03, sim);
    fx.clear();
  });
});

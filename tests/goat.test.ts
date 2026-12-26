import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Goat } from '../src/sim/hazards';
import { buildLevel, type ChasmDef, type GoatDef, type IceZoneDef, type LevelDef, type Pt } from '../src/sim/level';
import { LINES } from '../src/sim/lines';
import { Sim } from '../src/sim/sim';
import { GaryAnimation } from '../src/render/gary-animation';
import { viewOf } from '../src/render/hazards';
import { SEED, run, ticks } from './helpers';

function makeGoatLevel(opts: {
  surface?: Pt[];
  goats?: GoatDef[];
  chasms?: ChasmDef[];
  iceZones?: IceZoneDef[];
  startX?: number;
} = {}): LevelDef {
  const surface = opts.surface ?? [
    { x: -400, y: 1400 },
    { x: -400, y: 2000 },
    { x: 2000, y: 2000 },
    { x: 2000, y: 1200 },
  ];
  return {
    id: 'goat-test',
    name: 'Goat Ledge',
    subtitle: 'Synthetic ridge for testing Mountain Goat encounters.',
    surface,
    start: { x: opts.startX ?? 100, y: 1970 },
    summitX: 1850,
    sun: { x: 1950, y: 1500 },
    biomes: { alpineX: 400, ridgeX: 1200, blend: 120 },
    ponds: [],
    bears: [],
    chasms: opts.chasms ?? [],
    boulderZones: [],
    storms: [],
    goats: opts.goats ?? [{ x: 760, minX: 720, maxX: 800 }],
    iceZones: opts.iceZones,
  };
}

test('Gary spots the goat with a readable windup telegraph (>= 1.2 s) and gets headbutted backward non-lethally on flat ground', () => {
  for (const extraDumb of [false, true]) {
    const sim = new Sim({ level: makeGoatLevel(), seed: SEED, modifiers: { extraDumb } });
    const [goat] = sim.hazardsOf(Goat);
    assert.ok(goat);

    let warnedAt = -1;
    let sawShout = false;
    let sawWindup = false;
    let buttAt = -1;
    let preButtX = 0;

    for (let i = 0; i < 60 * 15 && buttAt < 0; i++) {
      sim.tick();
      if (sim.gary.target === goat && warnedAt < 0) warnedAt = sim.now;
      if (sim.gary.speech.text.startsWith('!  ')) {
        const line = sim.gary.speech.text.slice(3);
        if (LINES.lure.goat?.includes(line)) sawShout = true;
      }
      if (goat.state === 'windup') sawWindup = true;
      const events = sim.drainEvents();
      if (events.some((e) => e.type === 'goatHit' && e.kind === 'butt')) {
        buttAt = sim.now;
        preButtX = sim.gary.x;
      }
    }

    assert.ok(warnedAt >= 0, 'Gary should spot the goat with "?"');
    assert.ok(sawShout, 'Gary should shout a goat lure line');
    assert.ok(sawWindup, 'Goat should lower its horns in a windup telegraph before charging');
    assert.ok(buttAt > warnedAt, 'Goat should charge and headbutt Gary');
    assert.ok(
      buttAt - warnedAt >= 1200,
      `expected >= 1.2 s fairness window, got ${((buttAt - warnedAt) / 1000).toFixed(2)} s (extraDumb=${extraDumb})`,
    );
    assert.equal(sim.gary.alive, true, 'headbutt on flat ground should be non-lethal');
    assert.ok(sim.gary.body.velocity.x < -5, 'headbutt should launch Gary backward down the mountain');

    // Let Gary land on flat ground and confirm he survives and was pushed far back.
    ticks(sim, 90);
    assert.equal(sim.gary.alive, true, 'landing from a flat-ground headbutt should stay non-lethal');
    assert.ok(sim.gary.x < preButtX - 120, `expected Gary pushed far backward (${sim.gary.x.toFixed(1)} vs ${preButtX.toFixed(1)})`);
  }
});

test('a goat headbutt near a cliff drop behind Gary launches him off the ledge to a splat (with >= 1.2 s fairness)', () => {
  const surface: Pt[] = [
    { x: -400, y: 1200 },
    { x: -400, y: 2380 },
    { x: 520, y: 2380 },
    { x: 520, y: 2000 },
    { x: 1400, y: 2000 },
    { x: 1400, y: 1200 },
  ];
  const level = makeGoatLevel({
    surface,
    goats: [{ x: 900, minX: 870, maxX: 930 }],
    iceZones: [{ x1: 540, x2: 960 }],
    startX: 580,
  });
  const sim = new Sim({ level, seed: SEED });
  let warnedAt = -1;
  let died = false;
  for (let i = 0; i < 60 * 15 && !died; i++) {
    sim.tick();
    if (sim.gary.target?.kind === 'goat' && warnedAt < 0) warnedAt = sim.now;
    died = sim.drainEvents().some((e) => e.type === 'death');
  }
  assert.ok(warnedAt >= 0, 'Gary should notice the goat first');
  assert.ok(died, 'headbutt backward off the high ledge should be lethal');
  assert.equal(sim.gary.deathKind, 'splat');
  assert.ok(sim.now - warnedAt >= 1200, 'fairness window must be at least 1.2 s');
});

test('Raise Earth blocks and dazes the charging goat and earns Gary a shrine', () => {
  const sim = new Sim({ level: makeGoatLevel(), seed: SEED });
  const [goat] = sim.hazardsOf(Goat);

  // Wait until Gary spots the goat, then raise a pillar between them.
  run(sim, 8, (s) => s.gary.target === goat && s.gary.state === 'obsess');
  const wallX = (sim.gary.x + goat.x) / 2;
  sim.powers.raiseEarth(wallX, sim.terrain.heightAt(wallX) - 120);

  let bonked = false;
  run(sim, 6, (_s, events) => {
    if (events.some((e) => e.type === 'goatHit' && e.kind === 'bonk')) bonked = true;
    return goat.dazed(sim.now);
  });

  assert.equal(bonked, true, 'charging goat should bonk into the pillar');
  assert.equal(goat.dazed(sim.now), true, 'goat should be dazed after hitting the pillar');
  assert.equal(goat.alluring(sim.now), false, 'dazed goat should no longer lure Gary');

  // Gary calms down, builds a shrine, and walks cleanly past the dazed goat.
  run(sim, 12, (s) => s.shrines.length > 0 && s.gary.x > goat.x + 60);
  assert.ok(sim.shrines.length >= 1, 'blocking the goat with Earth should earn a shrine');
  assert.equal(sim.shrines[0].power, 'earth');
  assert.ok(sim.gary.x > goat.x + 60, 'Gary should walk right past the dazed goat');
});

test('a strong Gust pushes and dazes the goat', () => {
  const sim = new Sim({ level: makeGoatLevel(), seed: SEED });
  const [goat] = sim.hazardsOf(Goat);
  ticks(sim, 30);
  const startX = goat.x;

  sim.powers.gust(goat.x - 40, goat.body.position.y, goat.x + 180, goat.body.position.y - 25);
  assert.equal(goat.dazed(sim.now), true, 'strong gust should daze the goat');

  ticks(sim, 30);
  assert.ok(goat.x > startX + 35, `expected strong gust to push goat uphill (${goat.x.toFixed(1)} vs ${startX.toFixed(1)})`);
});

test('a nearby Sky Boulder shockwave dazes the goat', () => {
  const sim = new Sim({ level: makeGoatLevel(), seed: SEED });
  const [goat] = sim.hazardsOf(Goat);
  ticks(sim, 30);
  assert.equal(goat.dazed(sim.now), false);

  sim.powers.dropBoulder(goat.x + 90);
  run(sim, 3, () => goat.dazed(sim.now));
  assert.equal(goat.dazed(sim.now), true, 'sky boulder shockwave nearby should daze the goat');
});

test('GoatView renders windup pose and dazed stars, and GaryAnimation has a distinct head-lowered charge pose', () => {
  const sim = new Sim({ level: makeGoatLevel(), seed: SEED });
  const [goat] = sim.hazardsOf(Goat);
  const follower = viewOf(goat).follow!(goat);

  run(sim, 10, () => goat.state === 'windup');
  ticks(sim, 20);
  follower.update(sim, 1 / 60, sim.now / 1000, 1);

  const anim = new GaryAnimation();
  const pose = anim.sample(sim);
  assert.ok(pose.lean > 0.45 && pose.headTilt > 0.3, 'Gary should lower his head to imitate the goat charge');

  goat.daze(sim.now);
  follower.update(sim, 1 / 60, sim.now / 1000, 1);
  assert.equal(goat.dazed(sim.now), true);
});

test('a goat headbutt clears prior god-touch blame so a fatal landing is not counted as friendly fire', () => {
  const surface: Pt[] = [
    { x: -400, y: 1200 },
    { x: -400, y: 2380 },
    { x: 520, y: 2380 },
    { x: 520, y: 2000 },
    { x: 1400, y: 2000 },
    { x: 1400, y: 1200 },
  ];
  const level = makeGoatLevel({
    surface,
    goats: [{ x: 900, minX: 870, maxX: 930 }],
    iceZones: [{ x1: 540, x2: 960 }],
    startX: 580,
  });
  const sim = new Sim({ level, seed: SEED });
  const [goat] = sim.hazardsOf(Goat);

  // Let the goat enter windup, then give Gary a light gust right before the headbutt.
  run(sim, 12, () => goat.state === 'windup');
  sim.powers.energy = 100;
  sim.powers.gust(sim.gary.x - 30, sim.gary.y, sim.gary.x + 10, sim.gary.y - 2);
  assert.equal(sim.gary.lastGodTouchKind, 'gust');

  let butted = false;
  let died = false;
  for (let i = 0; i < 60 * 10 && !died; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'goatHit' && e.kind === 'butt') {
        butted = true;
        assert.equal(sim.gary.lastGodTouchKind, '', 'headbutt should clear lastGodTouchKind');
        assert.ok(sim.gary.lastGodTouchAt < 0, 'headbutt should clear lastGodTouchAt');
      }
      if (e.type === 'death') died = true;
    }
  }
  assert.equal(butted, true, 'expected the goat to headbutt Gary');
  assert.equal(died, true, 'expected fatal landing off the ledge');
  assert.equal(sim.gary.deathKind, 'splat');
  assert.equal(sim.friendlyFireDeaths, 0, `goat kill falsely blamed player: ${sim.gary.deathCause}`);
  assert.equal(sim.gary.deathCause.endsWith('(That was you.)'), false);
});

test('a direct Sky Boulder hit on a goat emits boulderLanded once, pops the goat dizzy, and lands cleanly on the ground', () => {
  const sim = new Sim({ level: makeGoatLevel(), seed: SEED });
  const [goat] = sim.hazardsOf(Goat);
  ticks(sim, 20);
  sim.powers.energy = 100;
  sim.powers.dropBoulder(goat.x);

  let landedCount = 0;
  let bonkCount = 0;
  for (let i = 0; i < 60 * 2.5; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'boulderLanded' && e.god) landedCount++;
      if (e.type === 'goatHit' && e.kind === 'bonk') bonkCount++;
    }
  }
  assert.equal(goat.dazed(sim.now), true, 'direct Sky Boulder hit should daze the goat');
  assert.equal(landedCount, 1, 'direct Sky Boulder hit should emit boulderLanded once for full impact FX/SFX');
  assert.equal(bonkCount, 1, 'direct Sky Boulder hit should emit a single bonk cue');
});

test('a goat at a chasm edge does not loop frozen in windup and trots cleanly back to its ledge', () => {
  const def = buildLevel('mt-blunder');
  const sim = new Sim({ levelId: 'mt-blunder', startX: def.goats![0].x - 100, seed: SEED });
  const goat = sim.hazardsOf(Goat)[0];
  let windupCues = 0;
  let butted = false;
  for (let i = 0; i < 60 * 6; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'hazardCue' && e.kind === 'goatWindup') windupCues++;
      if (e.type === 'goatHit' && e.kind === 'butt') butted = true;
    }
  }
  assert.ok(windupCues <= 2, `goat should not spam windup loops at chasm edge (saw ${windupCues})`);
  assert.equal(butted, true, 'goat should still cleanly headbutt Gary when he walks onto the crag');
  assert.ok(goat.x >= goat.minX - 20, `goat should return toward its patrol ledge (x=${goat.x.toFixed(0)}, minX=${goat.minX})`);
});

test('Gary.respawn() resets phaseBridgeUntil, waterGraceUntil, and lastGodTouchKind', () => {
  const sim = new Sim({ level: makeGoatLevel(), seed: SEED });
  sim.gary.phaseBridgeUntil = sim.now + 5000;
  sim.gary.waterGraceUntil = sim.now + 5000;
  sim.gary.lastGodTouchAt = sim.now;
  sim.gary.lastGodTouchKind = 'gust';
  sim.gary.respawn(100, 1970, sim.now);
  assert.equal(sim.gary.phaseBridgeUntil, 0);
  assert.equal(sim.gary.waterGraceUntil, 0);
  assert.equal(sim.gary.lastGodTouchKind, '');
  assert.ok(sim.gary.lastGodTouchAt < 0);
});

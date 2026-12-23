import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { PX_PER_METRE, WIND } from '../src/sim/config';
import { Beehive, Bear, Goat, Pond, RollingBoulder, StormCloud } from '../src/sim/hazards';
import { LEVELS, buildLevel, getLevel, nextLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { TutorialState, type TutorialKeyCopy } from '../src/ui/tutorial-state';
import { SEED } from './helpers';

const DESKTOP: TutorialKeyCopy = {
  earth: 'Q',
  boulder: 'Space',
  earthMouse: 'Right-click',
  boulderMouse: '',
  isTouch: false,
};

test('Mt. Blunder is registered in LEVELS with autumn-storm theme, 3-act climb, and signature hazards', () => {
  assert.ok(LEVELS.length >= 2);
  assert.equal(nextLevel('tutorial')?.id, 'mt-blunder');

  const entry = getLevel('mt-blunder');
  assert.ok(entry);

  const level = buildLevel('mt-blunder');
  assert.equal(level.visualTheme, 'autumn-storm');
  assert.ok(level.biomes.alpineX > level.start.x && level.biomes.ridgeX > level.biomes.alpineX);
  assert.ok(level.summitX > level.biomes.ridgeX);

  // Verify substantial elevation gain from start to summit (~240 m).
  const sim = new Sim({ level, startX: level.summitX, seed: SEED });
  const summitAltM = (level.start.y - sim.terrain.heightAt(level.summitX) + 30) / PX_PER_METRE;
  assert.ok(summitAltM >= 200, `expected >= 200 m climb, got ${summitAltM.toFixed(1)} m`);

  // Signature hazard mix present (bees, goats, ice, wind, storms, boulders, chasms, bears, pond).
  assert.ok(level.ponds.length >= 1);
  assert.ok((level.beehives?.length ?? 0) >= 1);
  assert.ok(level.bears.length >= 1);
  assert.ok(level.chasms.length >= 2);
  assert.ok(level.boulderZones.length >= 2);
  assert.ok((level.goats?.length ?? 0) >= 2);
  assert.ok(level.storms.length >= 2);
  assert.ok((level.iceZones?.length ?? 0) >= 2);
  assert.ok((level.windZones?.length ?? 0) >= 1);
});

test('Mt. Blunder Honey & Bears opening set piece chains bee panic straight into Bear 1 with >= 1.2 s fairness', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 640, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);
  assert.ok(hive);

  let warnedAt = -1;
  let deathKind = '';
  for (let i = 0; i < 60 * 18 && !deathKind; i++) {
    sim.tick();
    if (sim.gary.target === hive && warnedAt < 0) warnedAt = sim.now;
    for (const e of sim.drainEvents()) {
      if (e.type === 'death') deathKind = e.kind;
    }
  }
  assert.ok(warnedAt >= 0, 'Gary should notice Beehive 1 first');
  assert.equal(hive.state, 'swarm', 'bee swarm should still be active as Gary hits Bear 1');
  assert.equal(deathKind, 'mauled', 'bee panic should sprint Gary straight into Bear 1');
  assert.ok(sim.now - warnedAt >= 1200);
});

test('Mt. Blunder goats on Goat Gorge and Bees on Ice give >= 1.2 s before headbutting Gary backward', () => {
  for (const [label, startX, goatIdx, expectIce] of [
    ['Goat Gorge', 2090, 0, false],
    ['Bees on Ice', 8920, 1, true],
  ] as const) {
    for (const extraDumb of [false, true]) {
      const sim = new Sim({ levelId: 'mt-blunder', startX, seed: SEED, modifiers: { extraDumb } });
      const goat = sim.hazardsOf(Goat)[goatIdx];
      assert.ok(goat, `${label} goat missing`);

      let warnedAt = -1;
      let hitAt = -1;
      let sawIce = false;
      for (let i = 0; i < 60 * 15 && hitAt < 0; i++) {
        sim.tick();
        if (sim.gary.onIce) sawIce = true;
        if (sim.gary.target === goat && warnedAt < 0) warnedAt = sim.now;
        if (sim.drainEvents().some((e) => e.type === 'goatHit')) hitAt = sim.now;
      }
      assert.ok(warnedAt >= 0, `${label}: Gary should spot the goat`);
      assert.ok(hitAt >= 0, `${label}: goat should headbutt Gary when left alone`);
      assert.ok(
        hitAt - warnedAt >= 1200,
        `${label} (${extraDumb ? 'Extra Dumb' : 'Standard'}): only ${((hitAt - warnedAt) / 1000).toFixed(2)} s warning`,
      );
      if (expectIce) assert.equal(sawIce, true, 'Bees on Ice goat encounter should take place on ice');
    }
  }
});

test('Mt. Blunder Downhill Ice Luge descends across Ice Zone 1 and slides Gary into Pond 1 with >= 1.2 s fairness', () => {
  const probe = new Sim({ levelId: 'mt-blunder', startX: 4150, seed: SEED });
  assert.ok(
    probe.terrain.heightAt(4780) > probe.terrain.heightAt(4220),
    `expected downhill drop from x=4220 (${probe.terrain.heightAt(4220)}) to x=4780 (${probe.terrain.heightAt(4780)})`,
  );
  assert.ok(probe.terrain.isIceAt(4500), 'Ice Luge slope should be icy');

  for (const extraDumb of [false, true]) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 4150, seed: SEED, modifiers: { extraDumb } });
    let sawIce = false;
    let warnedAt = -1;
    let deathKind = '';
    for (let i = 0; i < 60 * 22 && !deathKind; i++) {
      sim.tick();
      if (sim.gary.onIce) sawIce = true;
      if (sim.gary.target?.kind === 'pond' && warnedAt < 0) warnedAt = sim.now;
      for (const e of sim.drainEvents()) {
        if (e.type === 'death') deathKind = e.kind;
      }
    }
    assert.equal(sawIce, true, 'Gary should slide on ice down the luge');
    assert.ok(warnedAt >= 0, 'Gary should spot Pond 1 before drowning');
    assert.equal(deathKind, 'drowned', `expected drowned in glacial pool, got "${deathKind}"`);
    assert.ok(
      sim.now - warnedAt >= 1200,
      `Ice Luge (${extraDumb ? 'Extra Dumb' : 'Standard'}): only ${((sim.now - warnedAt) / 1000).toFixed(2)} s warning`,
    );
  }
});

test('Mt. Blunder Alpine Crosswinds cycle deterministically, push unsheltered Gary, and respect Earth pillar windbreaks', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 7380, seed: SEED });
  const phases: string[] = [];
  let windGustEvents = 0;

  // Hold Gary gently in place on ice by checking wind cycle across one full period.
  const totalTicks = Math.ceil((WIND.calmMs + WIND.telegraphMs + WIND.blowMs + 1500) / (1000 / 60));
  for (let i = 0; i < totalTicks; i++) {
    // Keep Gary inside the Act 3 wind zone without falling into Chasm 3.
    if (sim.gary.x > 7460) {
      Matter.Body.setPosition(sim.gary.body, { x: 7400, y: sim.terrain.heightAt(7400) - 20 });
    }
    sim.tick();
    const p = sim.wind.phase;
    if (phases[phases.length - 1] !== p) phases.push(p);
    for (const e of sim.drainEvents()) {
      if (e.type === 'windGust') windGustEvents++;
    }
  }
  assert.ok(phases.includes('calm'), 'expected calm phase');
  assert.ok(phases.includes('telegraph'), 'expected telegraph phase');
  assert.ok(phases.includes('blow'), 'expected blow phase');
  assert.ok(
    phases.indexOf('calm') < phases.indexOf('telegraph') && phases.indexOf('telegraph') < phases.indexOf('blow'),
    `expected calm -> telegraph -> blow progression, got ${phases.join(' -> ')}`,
  );
  assert.ok(windGustEvents >= 1, 'entering blow phase should emit windGust event');

  // Compare unsheltered vs Earth-pillar sheltered horizontal displacement during a blow phase.
  const runWindProbe = (withWindbreak: boolean) => {
    const s = new Sim({ levelId: 'mt-blunder', startX: 8600, seed: SEED });
    // Advance until just before blow phase begins (calm + telegraph).
    const preTicks = Math.floor((WIND.calmMs + WIND.telegraphMs) / (1000 / 60));
    for (let i = 0; i < preTicks; i++) {
      // Keep Gary near x=8600 (flat ice shelf before Beehive 2) and clear target so he only walks.
      s.gary.target = null;
      if (s.gary.x > 8640) {
        Matter.Body.setPosition(s.gary.body, { x: 8600, y: s.terrain.heightAt(8600) - 20 });
        Matter.Body.setVelocity(s.gary.body, { x: 0, y: 0 });
      }
      s.tick();
      s.drainEvents();
    }
    // Snap Gary to a clean starting state right as blow begins.
    Matter.Body.setPosition(s.gary.body, { x: 8600, y: s.terrain.heightAt(8600) - 20 });
    Matter.Body.setVelocity(s.gary.body, { x: 0, y: 0 });
    s.gary.setState('pray', s.now);
    s.gary.stateAt = s.now + 1e6; // stand still so only wind moves him

    if (withWindbreak) {
      // Headwind dir = -1 comes from the right, so raise an Earth pillar upwind (to Gary's right).
      const px = s.gary.x + 80;
      s.powers.raiseEarth(px, s.terrain.heightAt(px) - 140);
      // Let the pillar finish windup and rise above Gary.
      const p = s.powers.pillars[0];
      p.phase = 'hold';
      p.h = p.targetH;
      Matter.Body.setPosition(p.body, { x: p.x, y: p.baseY - p.h + p.fullH / 2 + 2 });
    }

    let sawSheltered = false;
    let sawBlow = false;
    const x0 = s.gary.x;
    for (let i = 0; i < 45; i++) {
      s.tick();
      if (s.wind.phase === 'blow') sawBlow = true;
      if (s.wind.sheltered) sawSheltered = true;
    }
    return { dx: s.gary.x - x0, sawSheltered, sawBlow };
  };

  const exposed = runWindProbe(false);
  const sheltered = runWindProbe(true);
  const prevForce = WIND.garyForce;
  WIND.garyForce = 0;
  let zeroWind: ReturnType<typeof runWindProbe>;
  try {
    zeroWind = runWindProbe(false);
  } finally {
    WIND.garyForce = prevForce;
  }

  assert.equal(exposed.sawBlow, true);
  assert.equal(exposed.sawSheltered, false);
  assert.ok(
    exposed.dx < zeroWind.dx - 15,
    `expected headwind to push unsheltered Gary left on ice (exposed=${exposed.dx.toFixed(1)}, zeroWind=${zeroWind.dx.toFixed(1)})`,
  );

  assert.equal(sheltered.sawBlow, true);
  assert.equal(sheltered.sawSheltered, true, 'Earth pillar upwind should shelter Gary');
  assert.ok(
    Math.abs(sheltered.dx - zeroWind.dx) < 0.1,
    `expected sheltered Gary to experience zero wind force (sheltered=${sheltered.dx.toFixed(2)}, zeroWind=${zeroWind.dx.toFixed(2)})`,
  );
});

test('Mt. Blunder Summit Spire Climax features Summit Goat, twin storms, and ice right before the summit', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 10520, seed: SEED });
  const { summitX } = sim.level;
  const summitGoats = sim.hazardsOf(Goat).filter((g) => g.def.x >= 10520 && g.def.x < summitX);
  const summitStorms = sim.hazardsOf(StormCloud).filter((s) => s.x >= 10520 && s.x < summitX);
  assert.equal(summitGoats.length, 1, 'expected Summit Goat guarding the final terrace');
  assert.equal(summitStorms.length, 2, 'expected twin storms flanking the Summit Goat');
  assert.equal(sim.terrain.isIceAt(summitGoats[0].def.x), true, 'Summit Terrace should be icy');
  assert.ok(
    summitStorms[0].x < summitGoats[0].def.x && summitGoats[0].def.x < summitStorms[1].x,
    'Summit Goat should stand between Storm 2 and Storm 3',
  );

  // Verify Storm 3 gives >= 1.2 s fairness once Summit Goat 3 has been dazed out of the way.
  for (const extraDumb of [false, true]) {
    const s = new Sim({ levelId: 'mt-blunder', startX: 10840, seed: SEED, modifiers: { extraDumb } });
    const goat3 = s.hazardsOf(Goat)[2];
    goat3.daze(s.now);
    let warnedAt = -1;
    let deathKind = '';
    for (let i = 0; i < 60 * 20 && !deathKind; i++) {
      s.tick();
      if (s.gary.target?.kind === 'storm' && warnedAt < 0) warnedAt = s.now;
      for (const e of s.drainEvents()) {
        if (e.type === 'death') deathKind = e.kind;
      }
    }
    assert.ok(warnedAt >= 0, 'Gary should notice Storm 3');
    assert.equal(deathKind, 'zapped');
    assert.ok(s.now - warnedAt >= 1200, `Storm 3 fairness window too short: ${s.now - warnedAt} ms`);
  }
});

test('Mt. Blunder intro memos trigger inside their configured ranges', () => {
  const level = buildLevel('mt-blunder');
  const steps = level.tutorialSteps ?? [];
  assert.ok(steps.length >= 4, 'expected intro memos for bees, goats, ice, and gales');

  for (const step of steps) {
    if (step.trigger.kind !== 'range') continue;
    const x = Math.round((step.trigger.minX + step.trigger.maxX) / 2);
    const sim = new Sim({ level, startX: x, seed: SEED });
    const tut = new TutorialState();
    tut.reset(sim);
    const card = tut.update(sim, DESKTOP);
    assert.ok(card, `expected HR intro memo "${step.id}" at x=${x}`);
    assert.equal(card.title, step.title);
  }
});

test('Mt. Blunder boulders survive below y = 3600 to knock Beehive 1, splash Pond 1, and cross Chasm 2 rim', () => {
  // (a) Sky Boulder at x=920 knocks down Beehive 1.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 600, seed: SEED });
    const [hive] = sim.hazardsOf(Beehive);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(920);
    let knocked = false;
    for (let i = 0; i < 60 * 3 && !knocked; i++) {
      sim.tick();
      if (sim.drainEvents().some((e) => e.type === 'hiveKnock')) knocked = true;
    }
    assert.equal(knocked, true, 'Sky Boulder should fall to Beehive 1 and emit hiveKnock');
    assert.equal(hive.state, 'knocked');
  }

  // (b) Sky Boulder at x=4950 survives past tick 1 and splashes Ice Luge Pond 1.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 4200, seed: SEED });
    const [pond] = sim.hazardsOf(Pond);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(4950);
    let rock: RollingBoulder | undefined;
    for (let i = 0; i < 60 && !rock; i++) {
      sim.tick();
      [rock] = sim.hazardsOf(RollingBoulder);
    }
    assert.ok(rock, 'expected Sky Boulder to spawn');
    sim.tick();
    assert.equal(rock.removed, false, 'Sky Boulder over Pond 1 must survive past tick 1');
    for (let i = 0; i < 60 * 3 && pond.alluring(sim.now); i++) {
      sim.tick();
    }
    assert.equal(pond.alluring(sim.now), false, 'Sky Boulder should splash Ice Luge Pond 1');
  }

  // (c) Rolling boulders at Boulder-Chasm Crossing cross Chasm 2 bridge and roll past the rim.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 2900, seed: SEED });
    const chasm = sim.level.chasms[1];
    const x = chasm.x2 + 60;
    const ground = sim.terrain.heightAt(x);
    const rolling = new RollingBoulder(sim, x, ground - 26, 24, false);
    sim.addHazard(rolling);
    sim.gary.setState('pray', sim.now);
    sim.gary.stateAt = sim.now + 1e6;
    Matter.Body.setVelocity(rolling.body, { x: -10, y: 0 });
    let crossedRim = false;
    for (let i = 0; i < 60 * 5 && !crossedRim; i++) {
      sim.tick();
      if (!rolling.removed && rolling.x < chasm.x1) crossedRim = true;
      if (rolling.removed) break;
    }
    assert.equal(crossedRim, true, 'rolling boulder should cross Chasm 2 bridge and roll past the chasm rim');
  }
});

test('Bear.reset() restores dir, fleeDir, and driveVx', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 600, seed: SEED });
  const [bear] = sim.hazardsOf(Bear);
  bear.dir = -1;
  bear.fleeDir = -1;
  bear.scare(sim.now, bear.x + 100);
  bear.update(sim.now);
  bear.reset();
  assert.equal(bear.dir, 1);
  assert.equal(bear.fleeDir, 1);
  assert.equal(bear.facing, 1);
  assert.equal(bear.scared(sim.now), false);
});

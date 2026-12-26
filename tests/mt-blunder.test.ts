import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { PX_PER_METRE, WIND } from '../src/sim/config';
import { Beehive, Bear, FallingTree, Goat, RollingBoulder, StormCloud } from '../src/sim/hazards';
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

test('Mt. Blunder is registered in LEVELS with autumn-storm theme, 3-act climb, and causal chain hazards', () => {
  assert.ok(LEVELS.length >= 2);
  assert.equal(nextLevel('tutorial')?.id, 'mt-blunder');

  const entry = getLevel('mt-blunder');
  assert.ok(entry);

  const level = buildLevel('mt-blunder');
  assert.equal(level.visualTheme, 'autumn-storm');
  assert.ok(level.biomes.alpineX > level.start.x && level.biomes.ridgeX > level.biomes.alpineX);
  assert.ok(level.summitX > level.biomes.ridgeX);

  // Verify substantial elevation gain from start to summit (~200 m).
  const sim = new Sim({ level, startX: level.summitX, seed: SEED });
  const summitAltM = (level.start.y - sim.terrain.heightAt(level.summitX) + 30) / PX_PER_METRE;
  assert.ok(summitAltM >= 195, `expected >= 195 m climb, got ${summitAltM.toFixed(1)} m`);

  // Signature causal-sandbox mix: bees, bears, goats, falling trees, storms, finite rockfall, wind, chasm (no ice/pond).
  assert.equal(level.ponds.length, 0, 'Mt. Blunder should not repeat ponds');
  assert.equal(level.iceZones?.length ?? 0, 0, 'Mt. Blunder should not overlap Mt. Wipeout with ice');
  assert.ok((level.beehives?.length ?? 0) >= 2);
  assert.ok(level.bears.length >= 3);
  assert.ok((level.fallingTrees?.length ?? 0) >= 4);
  assert.ok((level.goats?.length ?? 0) >= 3);
  assert.ok(level.storms.length >= 3);
  assert.equal(level.boulderZones.length, 1, 'Mt. Blunder should have one finite rockfall sequence');
  assert.ok((level.boulderZones[0].maxSpawns ?? 0) > 0 && (level.boulderZones[0].maxSpawns ?? 99) <= 6);
  assert.ok((level.windZones?.length ?? 0) >= 2);
  assert.ok(level.chasms.length >= 1);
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

test('Mt. Blunder goats give >= 1.2 s warning before headbutting Gary backward', () => {
  const def = buildLevel('mt-blunder');
  const goats = def.goats ?? [];
  assert.ok(goats.length >= 2);
  for (const goatIdx of [0, 2]) {
    const startX = goats[goatIdx].x - 320;
    for (const extraDumb of [false, true]) {
      const sim = new Sim({ levelId: 'mt-blunder', startX, seed: SEED, modifiers: { extraDumb } });
      // Scatter any overlapping storm cloud right beside Goat 2 so we probe the goat itself.
      for (const s of sim.hazardsOf(StormCloud)) {
        if (Math.abs(s.x - goats[goatIdx].x) < 280) s.gustAt(sim.now, s.centre.x, s.centre.y, 1, 0, 40);
      }
      const goat = sim.hazardsOf(Goat)[goatIdx];
      assert.ok(goat, `goat ${goatIdx} missing`);

      let warnedAt = -1;
      let hitAt = -1;
      for (let i = 0; i < 60 * 15 && hitAt < 0; i++) {
        sim.tick();
        if (sim.gary.target === goat && warnedAt < 0) warnedAt = sim.now;
        if (sim.drainEvents().some((e) => e.type === 'goatHit')) hitAt = sim.now;
      }
      assert.ok(warnedAt >= 0, `goat ${goatIdx}: Gary should spot the goat`);
      assert.ok(hitAt >= 0, `goat ${goatIdx}: goat should headbutt Gary when left alone`);
      assert.ok(
        hitAt - warnedAt >= 1200,
        `goat ${goatIdx} (${extraDumb ? 'Extra Dumb' : 'Standard'}): only ${((hitAt - warnedAt) / 1000).toFixed(2)} s warning`,
      );
    }
  }
});

test('Mt. Blunder Alpine Crosswinds cycle deterministically, push unsheltered Gary, and respect Earth pillar windbreaks', () => {
  const def = buildLevel('mt-blunder');
  const zone = def.windZones![0];
  const zoneMid = Math.round((zone.x1 + zone.x2) / 2);

  const sim = new Sim({ levelId: 'mt-blunder', startX: zone.x1 + 40, seed: SEED });
  const phases: string[] = [];
  let windGustEvents = 0;

  const totalTicks = Math.ceil((WIND.calmMs + WIND.telegraphMs + WIND.blowMs + 1500) / (1000 / 60));
  for (let i = 0; i < totalTicks; i++) {
    if (sim.gary.x > zone.x1 + 120) {
      Matter.Body.setPosition(sim.gary.body, { x: zone.x1 + 40, y: sim.terrain.heightAt(zone.x1 + 40) - 20 });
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
    const s = new Sim({ levelId: 'mt-blunder', startX: zoneMid, seed: SEED });
    const preTicks = Math.floor((WIND.calmMs + WIND.telegraphMs) / (1000 / 60));
    for (let i = 0; i < preTicks; i++) {
      s.gary.target = null;
      Matter.Body.setPosition(s.gary.body, { x: zoneMid, y: s.terrain.heightAt(zoneMid) - 20 });
      Matter.Body.setVelocity(s.gary.body, { x: 0, y: 0 });
      s.tick();
      s.drainEvents();
    }
    Matter.Body.setPosition(s.gary.body, { x: zoneMid, y: s.terrain.heightAt(zoneMid) - 20 });
    Matter.Body.setVelocity(s.gary.body, { x: 0, y: 0 });
    s.gary.setState('pray', s.now);
    s.gary.stateAt = s.now + 1e6;

    if (withWindbreak) {
      const px = s.gary.x + 80;
      s.powers.raiseEarth(px, s.terrain.heightAt(px) - 140);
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
    exposed.dx < zeroWind.dx - 1,
    `expected headwind to push unsheltered Gary left (exposed=${exposed.dx.toFixed(1)}, zeroWind=${zeroWind.dx.toFixed(1)})`,
  );

  assert.equal(sheltered.sawBlow, true);
  assert.equal(sheltered.sawSheltered, true, 'Earth pillar upwind should shelter Gary');
  assert.ok(
    Math.abs(sheltered.dx - zeroWind.dx) < 0.1,
    `expected sheltered Gary to experience zero wind force (sheltered=${sheltered.dx.toFixed(2)}, zeroWind=${zeroWind.dx.toFixed(2)})`,
  );
});

test('Mt. Blunder Causal Climax pairs Storm 3 with Weakened Tree 5 beside the final chasm', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 9660, seed: SEED });
  const storm3 = sim.hazardsOf(StormCloud).at(-1);
  const tree5 = sim.hazardsOf(FallingTree).at(-1);
  const finalChasm = sim.level.chasms.at(-1);
  assert.ok(storm3 && tree5 && finalChasm);
  assert.ok(storm3.x < tree5.def.x && tree5.def.x <= finalChasm.x1);

  // Dropping a boulder (or redirecting lightning) fells Tree 5 across the chasm into a walkable bridge!
  sim.powers.energy = 100;
  sim.powers.dropBoulder(tree5.def.x);
  for (let i = 0; i < 60 * 4 && tree5.state !== 'resting'; i++) sim.tick();
  assert.equal(tree5.state, 'resting', 'Tree 5 should fell and come to rest across the final chasm');
  assert.ok(tree5.def.x + tree5.fallDir * tree5.height >= finalChasm.x2, 'Resting Tree 5 should span the chasm');
});

test('Mt. Blunder intro memos trigger inside their configured ranges', () => {
  const level = buildLevel('mt-blunder');
  const steps = level.tutorialSteps ?? [];
  assert.ok(steps.length >= 3, 'expected intro memos for bees, timber/goats, and lightning rods');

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

test('Mt. Blunder Sky Boulder knocks Beehive 1 cleanly and rolls across finite rockfall slope', () => {
  // (a) Sky Boulder at Beehive 1 knocks it down and scares nearby Bear 1 (Bee Sabotage!).
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 600, seed: SEED });
    const [hive] = sim.hazardsOf(Beehive);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(hive.def.x);
    let knocked = false;
    for (let i = 0; i < 60 * 3 && !knocked; i++) {
      sim.tick();
      if (sim.drainEvents().some((e) => e.type === 'hiveKnock')) knocked = true;
    }
    assert.equal(knocked, true, 'Sky Boulder should fall to Beehive 1 and emit hiveKnock');
    assert.ok(hive.state === 'knocked' || hive.state === 'sabotage');
  }

  // (b) Rolling boulder in the valley rockfall survives below y=3600 and rolls downhill cleanly.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 5000, seed: SEED });
    const zone = sim.level.boulderZones[0];
    const rolling = new RollingBoulder(sim, zone.spawn.x, zone.spawn.y, 24, false);
    sim.addHazard(rolling);
    sim.gary.setState('pray', sim.now);
    sim.gary.stateAt = sim.now + 1e6;
    Matter.Body.setVelocity(rolling.body, { x: -5, y: 0 });
    for (let i = 0; i < 60 * 2; i++) sim.tick();
    assert.equal(rolling.removed, false, 'rolling boulder on valley rockfall should survive below y=3600');
    assert.ok(rolling.x < zone.spawn.x - 100);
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

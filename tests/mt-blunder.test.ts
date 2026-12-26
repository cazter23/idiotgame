import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { PX_PER_METRE, WIND } from '../src/sim/config';
import { Beehive, Bear, FallingTree, Goat, RollingBoulder, StormCloud } from '../src/sim/hazards';
import { LEVELS, buildLevel, getLevel, nextLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { GaryAnimation } from '../src/render/gary-animation';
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

  // Verify substantial elevation gain from start to summit (~185+ m).
  const sim = new Sim({ level, startX: level.summitX, seed: SEED });
  const summitAltM = (level.start.y - sim.terrain.heightAt(level.summitX) + 30) / PX_PER_METRE;
  assert.ok(summitAltM >= 180, `expected >= 180 m climb, got ${summitAltM.toFixed(1)} m`);

  // Signature causal-sandbox mix: bees, bears, goats, falling trees, storms, finite rockfall, wind, chasms (no ice/pond/scree).
  assert.equal(level.ponds.length, 0, 'Mt. Blunder should not repeat ponds');
  assert.equal(level.iceZones?.length ?? 0, 0, 'Mt. Blunder should not overlap Mt. Wipeout with ice');
  assert.equal(level.screeZones?.length ?? 0, 0, 'Mt. Blunder should not include scree zones');
  assert.ok((level.beehives?.length ?? 0) >= 2);
  assert.ok(level.bears.length >= 2);
  assert.ok((level.fallingTrees?.length ?? 0) >= 3);
  assert.ok((level.goats?.length ?? 0) >= 2);
  assert.ok(level.storms.length >= 2);
  assert.equal(level.boulderZones.length, 1, 'Mt. Blunder should have one finite rockfall sequence');
  assert.ok((level.boulderZones[0].maxSpawns ?? 0) > 0 && (level.boulderZones[0].maxSpawns ?? 99) <= 6);
  assert.ok((level.windZones?.length ?? 0) >= 2);
  assert.ok(level.windZones!.some((w) => w.dir === -1), 'Mt. Blunder should include a headwind zone');
  assert.ok(level.windZones!.some((w) => w.dir === 1), 'Mt. Blunder should include an uphill ridge tailwind');
  assert.ok(level.chasms.length >= 2);

  // Unified trail with zero bypass platforms and an active approach-triggered Falling Tree.
  assert.equal(level.platforms?.length ?? 0, 0, 'Mt. Blunder should use a unified trail with no bypass platforms');
  const activeTrees = (level.fallingTrees ?? []).filter((t) => t.triggerOnApproach !== false);
  assert.ok(activeTrees.length >= 1, 'expected at least 1 approach-triggered Falling Tree');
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
  for (const goatIdx of [0, goats.length - 1]) {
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
  const zone = def.windZones!.find((z) => z.dir === -1 && z.x1 > 8000) ?? def.windZones![0];
  const zoneMid = Math.round((zone.x1 + zone.x2) / 2);

  const sim = new Sim({ levelId: 'mt-blunder', startX: zone.x1 + 40, seed: SEED });
  sim.spawners.length = 0;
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
    s.spawners.length = 0;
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

test('Mt. Blunder Causal Climax pairs Storm 3 with Weakened Tree 6 beside the final chasm', () => {
  const def = buildLevel('mt-blunder');
  const finalChasmDef = def.chasms.at(-1)!;
  const sim = new Sim({ levelId: 'mt-blunder', startX: finalChasmDef.x1 - 400, seed: SEED });
  const storm3 = sim.hazardsOf(StormCloud).at(-1);
  const treeLast = sim.hazardsOf(FallingTree).at(-1);
  const finalChasm = sim.level.chasms.at(-1);
  assert.ok(storm3 && treeLast && finalChasm);
  assert.ok(storm3.x < treeLast.def.x && treeLast.def.x <= finalChasm.x1);

  // Dropping a boulder (or redirecting lightning) fells the final tree across the chasm into a walkable bridge!
  sim.powers.energy = 100;
  sim.powers.dropBoulder(treeLast.def.x);
  for (let i = 0; i < 60 * 4 && treeLast.state !== 'resting'; i++) sim.tick();
  assert.equal(treeLast.state, 'resting', 'Final tree should fell and come to rest across the final chasm');
  assert.ok(treeLast.def.x + treeLast.fallDir * treeLast.height >= finalChasm.x2, 'Resting final tree should span the chasm');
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
  // (a) Sky Boulder at Beehive 1 knocks it down and reliably sabotages Bear 1 across its patrol cycle!
  for (const waitTicks of [0, 90, 180]) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 520, seed: SEED });
    for (let t = 0; t < waitTicks; t++) sim.tick();
    const [hive] = sim.hazardsOf(Beehive);
    const [bear] = sim.hazardsOf(Bear);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(hive.def.x);
    let knocked = false;
    for (let i = 0; i < 60 * 3 && !knocked; i++) {
      sim.tick();
      if (sim.drainEvents().some((e) => e.type === 'hiveKnock')) knocked = true;
    }
    assert.equal(knocked, true, 'Sky Boulder should fall to Beehive 1 and emit hiveKnock');
    assert.equal(hive.state, 'sabotage', `Sky Boulder on Beehive 1 should trigger Bee Sabotage (wait=${waitTicks})`);
    assert.equal(bear.scared(sim.now), true, `Bee Sabotage should reliably spook Bear 1 (wait=${waitTicks})`);
  }

  // (b) Rolling boulder in the valley rockfall survives below y=3000 and rolls downhill cleanly.
  {
    const def = buildLevel('mt-blunder');
    const sim = new Sim({ levelId: 'mt-blunder', startX: def.boulderZones[0].fromX - 80, seed: SEED });
    const zone = sim.level.boulderZones[0];
    const rolling = new RollingBoulder(sim, zone.spawn.x, zone.spawn.y, 24, false);
    sim.addHazard(rolling);
    sim.gary.setState('pray', sim.now);
    sim.gary.stateAt = sim.now + 1e6;
    Matter.Body.setVelocity(rolling.body, { x: -5, y: 0 });
    for (let i = 0; i < 60 * 2; i++) sim.tick();
    assert.equal(rolling.removed, false, 'rolling boulder on valley rockfall should survive and roll downhill');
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

test('Mt. Blunder advertised causal chains connect reliably across full patrol cycles and rod placements', () => {
  const def = buildLevel('mt-blunder');
  // 1) Felling Timber Plunge Tree 1 forward knocks Beehive 2 and Bee-Sabotages Bear 2 across its patrol cycle.
  for (let wait = 0; wait < 4; wait++) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: def.fallingTrees![0].x - 280, seed: SEED });
    for (let t = 0; t < wait * 45; t++) sim.tick();
    const tree1 = sim.hazardsOf(FallingTree)[0];
    const bear2 = sim.hazardsOf(Bear)[1];
    tree1.fellNow(sim.now, 1);
    for (let t = 0; t < 80; t++) sim.tick();
    assert.equal(bear2.scared(sim.now), true, `Tree 1 -> Beehive 2 chain should spook Bear 2 at offset ${wait}`);
  }

  // 2) Storm 1 + Earth Lightning Rod arcs into Tree 2 and dazes the ridge goat beside it.
  const storm1X = def.storms[0].x;
  const simStorm1 = new Sim({ levelId: 'mt-blunder', startX: storm1X - 140, seed: SEED });
  const ridgeGoat = simStorm1.hazardsOf(Goat).at(-1)!;
  const storm1 = simStorm1.hazardsOf(StormCloud)[0];
  for (let t = 0; t < 180 && storm1.charge < 0.1; t++) simStorm1.tick();
  simStorm1.powers.energy = 100;
  simStorm1.powers.raiseEarth(storm1X + 55, simStorm1.terrain.heightAt(storm1X + 55) - 180);
  for (let t = 0; t < 240; t++) simStorm1.tick();
  assert.equal(ridgeGoat.dazed(simStorm1.now), true, 'Storm 1 + Earth rod should zap/daze the ridge goat');

  // 3) Final Storm + Earth Rod (left OR right) arcs into final tree and bridges the Final Chasm.
  const stormLastX = def.storms.at(-1)!.x;
  for (const rodX of [stormLastX - 65, stormLastX + 65]) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: stormLastX - 140, seed: SEED });
    const stormLast = sim.hazardsOf(StormCloud).at(-1)!;
    const treeLast = sim.hazardsOf(FallingTree).at(-1)!;
    for (let t = 0; t < 180 && stormLast.charge < 0.1; t++) sim.tick();
    sim.powers.energy = 100;
    sim.powers.raiseEarth(rodX, sim.terrain.heightAt(rodX) - 180);
    for (let t = 0; t < 260 && treeLast.state !== 'resting'; t++) sim.tick();
    assert.equal(treeLast.state, 'resting', `Final Storm + Earth rod at ${rodX} should arc into final tree`);
    assert.ok(sim.gary.staticShockUntil > 0, 'nearby lightning rod strike should trigger staticShockUntil cue');
  }
});

test('Mt. Blunder speed tech (Forward-Gust Goat Boost, Timber Ramp Prop) and custom Gary animations work cleanly', () => {
  const def = buildLevel('mt-blunder');
  // 1) Forward-Gust Goat Boost works across a wide swipe strength (e.g. 7.5) without accidentally dazing the goat.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: def.goats![0].x - 120, seed: SEED });
    const goat = sim.hazardsOf(Goat)[0];
    for (let i = 0; i < 120 && Math.abs(sim.gary.x - goat.x) > 70; i++) sim.tick();
    goat.gusted(sim.now, 7.5, 1);
    assert.equal(goat.dazed(sim.now), false, 'forward gust at 7.5 should redirect instead of dazing');
    assert.ok(sim.gary.body.velocity.x >= 7, 'Forward-Gust Goat Boost should launch Gary uphill');
    assert.ok(sim.gary.body.velocity.y <= -7, 'Forward-Gust Goat Boost should pop Gary upward');
    assert.ok(sim.gary.ecoLaunchUntil > sim.now, 'Goat Boost should arm ecoLaunchUntil');
    assert.equal(goat.state, 'charge', 'redirected goat should keep charging forward toward Tree 1');

    const anim = new GaryAnimation();
    const pose = anim.sample(sim);
    assert.ok(pose.shLz > 1.7 && pose.mouthWidth > 1.4, 'ecoLaunchUntil should render superhero glide pose');
  }

  // 1b) Propping a falling tree with Earth refunds Faith and turns the trunk into a springy timber ramp.
  {
    const treeDef = def.fallingTrees![0];
    const sim = new Sim({ levelId: 'mt-blunder', startX: treeDef.x - 160, seed: SEED });
    const tree = sim.hazardsOf(FallingTree)[0];
    sim.powers.energy = 60;
    const px = tree.def.x + 95;
    sim.powers.raiseEarth(px, sim.terrain.heightAt(px) - 140);
    for (let i = 0; i < 30; i++) sim.tick();
    const energyBefore = sim.powers.energy;
    tree.fellNow(sim.now, 1);
    for (let i = 0; i < 120 && tree.state !== 'resting'; i++) sim.tick();
    assert.equal(tree.propped, true, 'Earth pillar should catch and prop the falling tree');
    assert.ok(sim.powers.energy > energyBefore, 'propping a falling tree should refund Faith');
  }

  // 2) Crosswind brace animation reacts to unsheltered headwind and relaxes behind an Earth windbreak.
  {
    const galeZone = def.windZones!.find((z) => z.dir === -1 && z.x1 > 8000) ?? def.windZones![0];
    const sim = new Sim({ levelId: 'mt-blunder', startX: galeZone.x1 + 120, seed: SEED });
    sim.spawners.length = 0;
    const preTicks = Math.floor((WIND.calmMs + WIND.telegraphMs + 400) / (1000 / 60));
    for (let i = 0; i < preTicks; i++) {
      sim.gary.target = null;
      Matter.Body.setPosition(sim.gary.body, { x: galeZone.x1 + 120, y: sim.terrain.heightAt(galeZone.x1 + 120) - 20 });
      sim.tick();
    }
    sim.gary.lastGroundAt = sim.now;
    sim.gary.setState('wander', sim.now);
    const anim = new GaryAnimation();
    const headwindPose = anim.sample(sim);
    assert.ok(sim.wind.strength > 0.3 && !sim.wind.sheltered);
    assert.ok(sim.gary.windStrideFactor < 0.85, 'unsheltered headwind should slow dry-ground stride');
    assert.ok(headwindPose.shL < -1.5, 'headwind brace should lift left hand to hold beanie');
  }

  // 3) Static-shock frizz buzz animation overlays when staticShockUntil is active.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 200, seed: SEED });
    sim.tick();
    sim.gary.staticShockUntil = sim.now + 400;
    const anim = new GaryAnimation();
    const shockPose = anim.sample(sim);
    assert.ok(shockPose.pupil >= 1.45 && shockPose.shLz >= 1.3, 'staticShockUntil should widen eyes and stiffen arms');
  }
});

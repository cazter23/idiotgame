// Fairness: every lethal hazard on every registered mountain must give the player a real chance.
// Probes are derived automatically from LEVELS so new mountains and layout edits stay covered
// with zero manual coordinate lists to maintain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import {
  Avalanche,
  CosmicRubberStamp,
  FallingTree,
  Goat,
  HotSpringGeyser,
  LavaBomb,
  LavaVent,
  NervousSunFlare,
  PneumaticSoulTube,
  SnowballPatch,
  SolarPrism,
  SunPendulum,
  VolcanicBlowhole,
  WingedHallMonitor,
} from '../src/sim/hazards';
import {
  AVALANCHE,
  BLOWHOLE,
  GEYSER,
  HALL_MONITOR,
  LAVA,
  RUBBER_STAMP,
  SNOWBALL,
  SOLAR_PRISM,
  SOUL_TUBE,
  SUN_FLARE,
  SUN_PENDULUM,
  TREE,
} from '../src/sim/config';
import { LEVELS, type LevelDef } from '../src/sim/level';
import { Sim } from '../src/sim/sim';

/** The least time a player gets between Gary's "?" and his death, left alone. */
const MIN_WINDOW_MS = 1200;

interface Probe {
  name: string;
  startX: number;
  /** Non-lethal goats sitting next to a hazard can punt Gary into/out of its zone; daze them when probing that hazard. */
  dazeGoats?: boolean;
}

/** Find a safe spawn x just upwind of `targetX` that doesn't drop Gary inside an earlier pit or pond. */
function safeUpwindX(def: LevelDef, targetX: number, leadPx: number): number {
  let x = Math.max(def.start.x + 20, targetX - leadPx);
  const pits = [
    ...def.ponds.map((p) => ({ x1: p.x1, x2: p.x2 })),
    ...def.chasms.map((c) => ({ x1: c.x1, x2: c.x2 })),
    ...(def.lavaPits ?? []).map((p) => ({ x1: p.x1, x2: p.x2 })),
    ...(def.quicksands ?? []).map((p) => ({ x1: p.x1, x2: p.x2 })),
    ...(def.chompers ?? []).map((c) => ({ x1: c.x - 56, x2: c.x + 56 })),
  ];
  for (const pit of pits) {
    if (x >= pit.x1 - 24 && x <= pit.x2 + 24 && pit.x2 < targetX) {
      x = Math.min(targetX - 30, pit.x2 + 30);
    }
  }
  return Math.round(x);
}

/** Find a solid spot inside `[fromX, toX]` outside pits/chompers so a trigger-zone probe stays alive. */
function solidPointInZone(def: LevelDef, fromX: number, toX: number): number {
  const pits = [
    ...def.ponds.map((p) => ({ x1: p.x1 - 24, x2: p.x2 + 24 })),
    ...def.chasms.map((c) => ({ x1: c.x1 - 24, x2: c.x2 + 24 })),
    ...(def.lavaPits ?? []).map((p) => ({ x1: p.x1 - 24, x2: p.x2 + 24 })),
    ...(def.quicksands ?? []).map((p) => ({ x1: p.x1 - 24, x2: p.x2 + 24 })),
    ...(def.chompers ?? []).map((c) => ({ x1: c.x - 64, x2: c.x + 64 })),
  ];
  for (let x = fromX + 40; x <= toX - 40; x += 20) {
    if (!pits.some((p) => x >= p.x1 && x <= p.x2)) return Math.round(x);
  }
  return Math.round((fromX + toX) / 2);
}

/** Derive lethal fairness probes for a level straight from its hazard definitions. */
function deriveProbes(def: LevelDef): Probe[] {
  const probes: Probe[] = [];
  const hives = def.beehives ?? [];
  const goats = def.goats ?? [];

  def.ponds.forEach((pond, i) => {
    probes.push({ name: `pond ${i + 1}`, startX: safeUpwindX(def, pond.x1, 240) });
  });

  hives.forEach((hive, i) => {
    const blockedByGoat = goats.some((g) => g.x > hive.x && g.x - hive.x < 550);
    if (!blockedByGoat) {
      probes.push({ name: `beehive ${i + 1}`, startX: safeUpwindX(def, hive.x, 260) });
    }
  });

  def.bears.forEach((bear, i) => {
    const chainedAfterHive = hives.some((h) => bear.minX > h.x && bear.minX - h.x < 420);
    if (!chainedAfterHive) {
      const startX = safeUpwindX(def, bear.minX, 240);
      const nearGoat = goats.some((g) => Math.abs(g.x - startX) < 300);
      probes.push({ name: `bear ${i + 1}`, startX, dazeGoats: nearGoat });
    }
  });

  def.chasms.forEach((chasm, i) => {
    probes.push({ name: `chasm ${i + 1}`, startX: safeUpwindX(def, chasm.x1, 200) });
  });

  (def.chompers ?? []).forEach((chomper, i) => {
    probes.push({ name: `chomper ${i + 1}`, startX: safeUpwindX(def, chomper.x, 220) });
  });

  (def.lavaPits ?? []).forEach((pit, i) => {
    const bridged = (def.crumbleBridges ?? []).some((b) => b.x1 <= pit.x1 + 12 && b.x2 >= pit.x2 - 12);
    if (!bridged) {
      probes.push({ name: `lava pit ${i + 1}`, startX: safeUpwindX(def, pit.x1, 220) });
    }
  });

  (def.quicksands ?? []).forEach((pit, i) => {
    probes.push({ name: `quicksand ${i + 1}`, startX: safeUpwindX(def, pit.x1, 220) });
  });

  def.boulderZones.forEach((zone, i) => {
    let startX = zone.fromX + 80;
    for (const c of def.chasms) {
      if (startX >= c.x1 - 30 && startX <= c.x2 + 30) startX = c.x2 + 40;
    }
    probes.push({ name: `boulder slope ${i + 1}`, startX: Math.round(startX) });
  });

  (def.snowballZones ?? []).forEach((zone, i) => {
    let startX = zone.fromX + 80;
    for (const c of def.chasms) {
      if (startX >= c.x1 - 30 && startX <= c.x2 + 30) startX = c.x2 + 40;
    }
    for (const h of hives) {
      if (h.x >= startX - 60 && h.x <= startX + 240) startX = h.x + 220;
    }
    const nearGoat = goats.some((g) => Math.abs(g.x - startX) < 500);
    probes.push({
      name: `snowball slope ${i + 1}`,
      startX: Math.round(startX),
      dazeGoats: nearGoat,
    });
  });

  (def.sunPendulums ?? []).forEach((pend, i) => {
    const reach =
      Math.sin(pend.maxAngle ?? SUN_PENDULUM.maxAngle) * pend.armLength +
      (pend.bobRadius ?? SUN_PENDULUM.bobRadius);
    probes.push({
      name: `sun pendulum ${i + 1}`,
      startX: safeUpwindX(def, pend.pivotX - reach, 180),
    });
  });

  def.storms.forEach((storm, i) => {
    const nearGoat = goats.some((g) => Math.abs(g.x - storm.x) < 260);
    probes.push({
      name: `storm ${i + 1}`,
      startX: safeUpwindX(def, storm.x, 140),
      dazeGoats: nearGoat,
    });
  });

  return probes;
}

for (const entry of LEVELS) {
  const def = entry.build();
  const probes = deriveProbes(def);
  for (const { name, startX, dazeGoats } of probes) {
    for (const extraDumb of [false, true]) {
      test(`[${entry.id}] ${extraDumb ? 'Extra Dumb' : 'Standard'} — ${name} (from x=${startX}) gives >= ${MIN_WINDOW_MS / 1000} s between "?" and death`, () => {
        for (const seed of [1, 2, 3]) {
          const sim = new Sim({ levelId: entry.id, startX, seed, modifiers: { extraDumb } });
          if (dazeGoats) {
            for (const goat of sim.hazardsOf(Goat)) goat.daze(sim.now);
          }
          let warnedAt = -1;
          let died = false;
          for (let i = 0; i < 60 * 40 && !died; i++) {
            sim.tick();
            if (sim.gary.target && warnedAt < 0) warnedAt = sim.now;
            died = sim.drainEvents().some((e) => e.type === 'death');
          }
          assert.ok(died, `left alone, he should die at ${name} (seed ${seed})`);
          assert.ok(warnedAt >= 0, `he should say "?" before dying (seed ${seed})`);
          const window = sim.now - warnedAt;
          assert.ok(window >= MIN_WINDOW_MS, `only ${(window / 1000).toFixed(2)} s from "?" to death (seed ${seed})`);
        }
      });
    }
  }

  for (const [i, sp] of (def.snowballPatches ?? []).entries()) {
    test(`[${entry.id}] snowball patch ${i + 1} (x=${sp.x}) gives >= ${MIN_WINDOW_MS / 1000} s from "?" / mount to destabilize`, () => {
      assert.ok(SNOWBALL.patchCrashGraceMs >= 900, 'snowball patch wobble grace must be readable');
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, sp.x, 180), seed: 1 });
      const patch = sim.hazardsOf(SnowballPatch).find((h) => Math.abs(h.def.x - sp.x) < 1);
      assert.ok(patch, `expected SnowballPatch at x=${sp.x}`);
      let warnedAt = -1;
      let mountedAt = -1;
      let endedAt = -1;
      for (let tick = 0; tick < 60 * 18 && endedAt < 0; tick++) {
        sim.tick();
        if (sim.gary.target === patch && warnedAt < 0) warnedAt = sim.now;
        for (const ev of sim.drainEvents()) {
          if (ev.type === 'snowballMount' && mountedAt < 0) mountedAt = sim.now;
          if (ev.type === 'death') endedAt = sim.now;
        }
        if (mountedAt >= 0 && patch.state === 'resolved' && endedAt < 0) endedAt = sim.now;
      }
      assert.ok(mountedAt >= 0, `Gary should mount snowball patch ${i + 1} when left alone`);
      const ref = warnedAt >= 0 ? warnedAt : mountedAt;
      if (endedAt >= 0) {
        assert.ok(endedAt - ref >= MIN_WINDOW_MS, `snowball patch ${i + 1} resolved in only ${endedAt - ref} ms`);
      }
    });
  }

  for (const [i, av] of (def.avalanches ?? []).entries()) {
    test(`[${entry.id}] avalanche ${i + 1} (trigger=${av.triggerX}) telegraphs ridge crack >= ${MIN_WINDOW_MS / 1000} s before active sweep`, () => {
      assert.ok(AVALANCHE.telegraphMs >= MIN_WINDOW_MS, 'avalanche telegraphMs must be >= 1.2 s');
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, av.triggerX, 120), seed: 1 });
      const aval = sim.hazardsOf(Avalanche).find((h) => Math.abs(h.def.triggerX - av.triggerX) < 1);
      assert.ok(aval, `expected Avalanche at triggerX=${av.triggerX}`);
      let crackAt = -1;
      let activeAt = -1;
      for (let tick = 0; tick < 60 * 15 && activeAt < 0; tick++) {
        sim.tick();
        if (aval.state === 'telegraph' && crackAt < 0) crackAt = sim.now;
        if (aval.state === 'flowing' && crackAt >= 0 && activeAt < 0) activeAt = sim.now;
      }
      assert.ok(crackAt >= 0 && activeAt >= 0, `avalanche ${i + 1} should telegraph then sweep`);
      assert.ok(
        activeAt - crackAt >= MIN_WINDOW_MS,
        `avalanche ${i + 1} telegraphed for only ${activeAt - crackAt} ms`,
      );
    });
  }

  for (const [i, ft] of (def.fallingTrees ?? []).entries()) {
    if (ft.triggerOnApproach === false) continue;
    test(`[${entry.id}] falling tree ${i + 1} (x=${ft.x}) groans >= ${MIN_WINDOW_MS / 1000} s before falling`, () => {
      assert.ok(TREE.groanMs >= MIN_WINDOW_MS, 'tree groanMs must be >= 1.2 s');
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, ft.x, 180), seed: 1 });
      const tree = sim.hazardsOf(FallingTree).find((h) => Math.abs(h.def.x - ft.x) < 1);
      assert.ok(tree, `expected FallingTree at x=${ft.x}`);
      let groanAt = -1;
      let fallAt = -1;
      for (let tick = 0; tick < 60 * 14 && fallAt < 0; tick++) {
        sim.tick();
        if (tree.state === 'groaning' && groanAt < 0) groanAt = sim.now;
        if (tree.state === 'falling' && groanAt >= 0 && fallAt < 0) fallAt = sim.now;
      }
      assert.ok(groanAt >= 0 && fallAt >= 0, `falling tree ${i + 1} should groan then fall`);
      assert.ok(fallAt - groanAt >= MIN_WINDOW_MS, `tree ${i + 1} groaned for only ${fallAt - groanAt} ms`);
    });
  }

  for (const [i, bh] of (def.blowholes ?? []).entries()) {
    test(`[${entry.id}] volcanic blowhole ${i + 1} (x=${bh.x}) telegraphs fissure rumble >= ${MIN_WINDOW_MS / 1000} s before eruption`, () => {
      const rumbleMs = bh.telegraphMs ?? BLOWHOLE.telegraphMs;
      assert.ok(rumbleMs >= MIN_WINDOW_MS, `blowhole ${i + 1} telegraphMs=${rumbleMs} < ${MIN_WINDOW_MS}`);
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, bh.x, 140), seed: 1 });
      sim.gary.setState('pray', sim.now);
      sim.gary.stateAt = 1e9;
      const hole = sim.hazardsOf(VolcanicBlowhole).find((h) => Math.abs(h.def.x - bh.x) < 1);
      assert.ok(hole, `expected VolcanicBlowhole at x=${bh.x}`);
      let rumbleStart = -1;
      let eruptStart = -1;
      for (let tick = 0; tick < 60 * 15 && eruptStart < 0; tick++) {
        sim.tick();
        if (hole.phase === 'rumble' && rumbleStart < 0) rumbleStart = sim.now;
        if (hole.phase === 'erupt' && rumbleStart >= 0 && eruptStart < 0) eruptStart = sim.now;
      }
      assert.ok(rumbleStart >= 0 && eruptStart >= 0, 'blowhole should transition through rumble into erupt');
      assert.ok(
        eruptStart - rumbleStart >= MIN_WINDOW_MS,
        `blowhole ${i + 1} rumbled for only ${eruptStart - rumbleStart} ms`,
      );
    });
  }

  for (const [i, g] of (def.geysers ?? []).entries()) {
    test(`[${entry.id}] geyser ${i + 1} (x=${g.x}) telegraphs rumble >= ${MIN_WINDOW_MS / 1000} s before eruption`, () => {
      const rumbleMs = GEYSER.telegraphMs;
      assert.ok(rumbleMs >= MIN_WINDOW_MS, `geyser ${i + 1} rumbleMs=${rumbleMs} < ${MIN_WINDOW_MS}`);
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, g.x, 120), seed: 1 });
      const geyser = sim.hazardsOf(HotSpringGeyser).find((h) => Math.abs(h.x - g.x) < 1);
      assert.ok(geyser, `expected HotSpringGeyser at x=${g.x}`);
      let rumbleStart = -1;
      let eruptStart = -1;
      for (let tick = 0; tick < 60 * 15 && eruptStart < 0; tick++) {
        sim.tick();
        if (geyser.phase === 'rumble' && rumbleStart < 0) rumbleStart = sim.now;
        if (geyser.phase === 'erupt' && rumbleStart >= 0 && eruptStart < 0) eruptStart = sim.now;
      }
      assert.ok(rumbleStart >= 0 && eruptStart >= 0, 'geyser should transition through rumble into erupt');
      assert.ok(
        eruptStart - rumbleStart >= MIN_WINDOW_MS,
        `geyser ${i + 1} rumbled for only ${eruptStart - rumbleStart} ms`,
      );
    });
  }

  for (const [i, v] of (def.lavaVents ?? []).entries()) {
    test(`[${entry.id}] lava vent ${i + 1} (x=${v.x}) telegraphs arc >= ${MIN_WINDOW_MS / 1000} s before launch`, () => {
      const teleMs = v.telegraphMs ?? LAVA.ventTelegraphMs;
      assert.ok(teleMs >= MIN_WINDOW_MS, `lava vent ${i + 1} telegraphMs=${teleMs} < ${MIN_WINDOW_MS}`);
      const standX = solidPointInZone(def, v.fromX, v.toX);
      const sim = new Sim({ levelId: entry.id, startX: standX, seed: 1 });
      // Hold Gary alive on solid ground inside the vent trigger zone so we measure the true firing telegraph.
      sim.gary.setState('pray', sim.now);
      sim.gary.stateAt = 1e9;
      const vent = sim.hazardsOf(LavaVent).find((h) => Math.abs(h.x - v.x) < 1);
      assert.ok(vent, `expected LavaVent at x=${v.x}`);
      let teleStart = -1;
      let firedAt = -1;
      for (let tick = 0; tick < 60 * 10 && firedAt < 0; tick++) {
        Matter.Body.setPosition(sim.gary.body, { x: standX, y: sim.terrain.heightAt(standX) - 22 });
        sim.tick();
        if (vent.telegraphing && teleStart < 0) teleStart = sim.now;
        if (teleStart >= 0 && sim.hazardsOf(LavaBomb).length > 0) firedAt = sim.now;
      }
      assert.ok(teleStart >= 0 && firedAt >= 0, 'lava vent should telegraph before firing a real bomb');
      assert.ok(
        firedAt - teleStart >= MIN_WINDOW_MS,
        `lava vent ${i + 1} telegraphed for only ${firedAt - teleStart} ms`,
      );
    });
  }

  for (const [i, sp] of (def.sunPendulums ?? []).entries()) {
    test(`[${entry.id}] sun pendulum ${i + 1} (x=${sp.pivotX}) swings deterministically with fair period and safe high-road drop`, () => {
      const periodMs = sp.periodMs ?? SUN_PENDULUM.periodMs;
      assert.ok(periodMs >= 3000, `sun pendulum ${i + 1} periodMs=${periodMs} too frantic`);
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, sp.pivotX, 180), seed: 1 });
      const pend = sim.hazardsOf(SunPendulum).find((h) => Math.abs(h.def.pivotX - sp.pivotX) < 1);
      assert.ok(pend, `expected SunPendulum at x=${sp.pivotX}`);
      const a0 = pend.angle;
      for (let tick = 0; tick < 30; tick++) sim.tick();
      assert.notEqual(pend.angle, a0, 'sun pendulum should swing smoothly');

      // If an elevated platform ends just upwind of the pendulum, dropping off it at any swing phase must still give >= 1.2 s notice.
      const deck = (def.platforms ?? []).find((p) => p.x2 < sp.pivotX && sp.pivotX - p.x2 <= 450);
      if (deck) {
        const dropStartX = Math.max(deck.x1 + 40, deck.x2 - 220);
        for (const phaseFrac of [0, 0.25, 0.5, 0.75]) {
          const deckSim = new Sim({ levelId: entry.id, startX: dropStartX, seed: 1 });
          Matter.Body.setPosition(deckSim.gary.body, { x: dropStartX, y: deck.y - 24 });
          Matter.Body.setVelocity(deckSim.gary.body, { x: 4.5, y: 0 });
          const targetPend = deckSim.hazardsOf(SunPendulum).find((h) => Math.abs(h.def.pivotX - sp.pivotX) < 1)!;
          (targetPend as { phaseOffsetMs: number }).phaseOffsetMs = Math.round(periodMs * phaseFrac);
          targetPend.reset();
          let warnedAt = -1;
          let died = false;
          for (let tick = 0; tick < 60 * 15 && !died; tick++) {
            deckSim.tick();
            if (deckSim.gary.target && warnedAt < 0) warnedAt = deckSim.now;
            died = deckSim.drainEvents().some((e) => e.type === 'death');
          }
          assert.ok(died, `high-road approach to sun pendulum ${i + 1} should still be lethal left alone (phase ${phaseFrac})`);
          assert.ok(warnedAt >= 0, `high-road approach to sun pendulum ${i + 1} should warn before death (phase ${phaseFrac})`);
          const window = deckSim.now - warnedAt;
          assert.ok(
            window >= MIN_WINDOW_MS,
            `high-road approach to sun pendulum ${i + 1} gave only ${(window / 1000).toFixed(2)} s (phase ${phaseFrac})`,
          );
        }
      }
    });
  }

  for (const [i, pr] of (def.solarPrisms ?? []).entries()) {
    test(`[${entry.id}] solar prism ${i + 1} (x=${pr.x}) sweeps fairly with sizzle grace`, () => {
      const periodMs = pr.periodMs ?? SOLAR_PRISM.periodMs;
      assert.ok(periodMs >= 3600, `solar prism ${i + 1} periodMs=${periodMs} too frantic`);
      assert.ok(SOLAR_PRISM.scorchMs >= 200, 'solar prism must grant sizzle grace before scorching');
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, pr.x, 160), seed: 1 });
      const prism = sim.hazardsOf(SolarPrism).find((h) => Math.abs(h.def.x - pr.x) < 1);
      assert.ok(prism, `expected SolarPrism at x=${pr.x}`);
      const a0 = prism.angle;
      for (let tick = 0; tick < 30; tick++) sim.tick();
      assert.notEqual(prism.angle, a0, 'solar prism should sweep smoothly');
    });
  }

  for (const [i, rs] of (def.rubberStamps ?? []).entries()) {
    test(`[${entry.id}] cosmic rubber stamp ${i + 1} (x=${rs.x}) telegraphs >= ${MIN_WINDOW_MS / 1000} s before slam`, () => {
      const teleMs = rs.telegraphMs ?? RUBBER_STAMP.telegraphMs;
      assert.ok(teleMs >= MIN_WINDOW_MS, `rubber stamp ${i + 1} telegraphMs=${teleMs} < ${MIN_WINDOW_MS}`);
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, rs.x, 140), seed: 1 });
      const stamp = sim.hazardsOf(CosmicRubberStamp).find((h) => Math.abs(h.x - rs.x) < 1);
      assert.ok(stamp, `expected CosmicRubberStamp at x=${rs.x}`);
      let teleStart = -1;
      let slamAt = -1;
      for (let tick = 0; tick < 60 * 14 && slamAt < 0; tick++) {
        sim.tick();
        if (stamp.state === 'telegraph' && teleStart < 0) teleStart = sim.now;
        if (stamp.state === 'slam' && teleStart >= 0 && slamAt < 0) slamAt = sim.now;
      }
      assert.ok(teleStart >= 0 && slamAt >= 0, `rubber stamp ${i + 1} should telegraph then slam`);
      assert.ok(slamAt - teleStart >= MIN_WINDOW_MS, `rubber stamp ${i + 1} telegraphed for only ${slamAt - teleStart} ms`);
    });
  }

  for (const [i, st] of (def.soulTubes ?? []).entries()) {
    test(`[${entry.id}] pneumatic soul-tube ${i + 1} (x=${st.x}) clings >= ${MIN_WINDOW_MS / 1000} s before reject zip`, () => {
      assert.ok(SOUL_TUBE.clingMs >= MIN_WINDOW_MS, 'soul tube clingMs must be >= 1.2 s');
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, st.x, 160), seed: 1 });
      const tube = sim.hazardsOf(PneumaticSoulTube).find((h) => Math.abs(h.intake.x - st.x) < 1);
      assert.ok(tube, `expected PneumaticSoulTube at x=${st.x}`);
      let clingAt = -1;
      let zipAt = -1;
      for (let tick = 0; tick < 60 * 14 && zipAt < 0; tick++) {
        sim.tick();
        if (tube.state === 'clinging' && clingAt < 0) clingAt = sim.now;
        if (tube.state === 'zipping' && clingAt >= 0 && zipAt < 0) zipAt = sim.now;
      }
      assert.ok(clingAt >= 0 && zipAt >= 0, `soul-tube ${i + 1} should cling then zip`);
      assert.ok(zipAt - clingAt >= MIN_WINDOW_MS, `soul-tube ${i + 1} clung for only ${zipAt - clingAt} ms`);
    });
  }

  for (const [i, hm] of (def.hallMonitors ?? []).entries()) {
    test(`[${entry.id}] winged hall monitor ${i + 1} (minX=${hm.minX}) whistles >= ${MIN_WINDOW_MS / 1000} s before punt`, () => {
      assert.ok(HALL_MONITOR.whistleMs >= MIN_WINDOW_MS, 'hall monitor whistleMs must be >= 1.2 s');
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, hm.minX, 140), seed: 1 });
      const mon = sim.hazardsOf(WingedHallMonitor).find((h) => Math.abs(h.minX - hm.minX) < 1);
      assert.ok(mon, `expected WingedHallMonitor at minX=${hm.minX}`);
      assert.ok(mon.lureRadius >= 200);
    });
  }

  for (const [i, sf] of (def.sunFlares ?? []).entries()) {
    test(`[${entry.id}] nervous sun flare ${i + 1} (x=${sf.x}) telegraphs >= ${MIN_WINDOW_MS / 1000} s before erupting`, () => {
      const teleMs = sf.telegraphMs ?? SUN_FLARE.telegraphMs;
      assert.ok(teleMs >= MIN_WINDOW_MS, `sun flare ${i + 1} telegraphMs=${teleMs} < ${MIN_WINDOW_MS}`);
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, sf.x, 150), seed: 1 });
      sim.gary.setState('pray', sim.now);
      sim.gary.stateAt = 1e9;
      const flare = sim.hazardsOf(NervousSunFlare).find((h) => Math.abs(h.x - sf.x) < 1);
      assert.ok(flare, `expected NervousSunFlare at x=${sf.x}`);
      let teleStart = -1;
      let activeAt = -1;
      for (let tick = 0; tick < 60 * 14 && activeAt < 0; tick++) {
        sim.tick();
        if (flare.phase === 'telegraph' && teleStart < 0) teleStart = sim.now;
        if (flare.phase === 'active' && teleStart >= 0 && activeAt < 0) activeAt = sim.now;
      }
      assert.ok(teleStart >= 0 && activeAt >= 0, `sun flare ${i + 1} should telegraph then erupt`);
      assert.ok(activeAt - teleStart >= MIN_WINDOW_MS, `sun flare ${i + 1} telegraphed for only ${activeAt - teleStart} ms`);
    });
  }
}

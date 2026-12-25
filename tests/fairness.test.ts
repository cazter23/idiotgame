// Fairness: every lethal hazard on every registered mountain must give the player a real chance.
// Probes are derived automatically from LEVELS so new mountains and layout edits stay covered
// with zero manual coordinate lists to maintain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Goat, HotSpringGeyser, LavaVent, SolarPrism, SunPendulum } from '../src/sim/hazards';
import { GEYSER, LAVA, SOLAR_PRISM, SUN_PENDULUM } from '../src/sim/config';
import { LEVELS, type LevelDef } from '../src/sim/level';
import { Sim } from '../src/sim/sim';

/** The least time a player gets between Gary's "?" and his death, left alone. */
const MIN_WINDOW_MS = 1200;

interface Probe {
  name: string;
  startX: number;
  /** Non-lethal goats sitting next to a storm can punt Gary out of its zap zone; daze them when probing the storm. */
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

/** Derive lethal fairness probes for a level straight from its hazard definitions. */
function deriveProbes(def: LevelDef): Probe[] {
  const probes: Probe[] = [];
  const hives = def.beehives ?? [];
  const goats = def.goats ?? [];

  def.ponds.forEach((pond, i) => {
    probes.push({ name: `pond ${i + 1}`, startX: safeUpwindX(def, pond.x1, 240) });
  });

  hives.forEach((hive, i) => {
    // Standalone hives and Honey & Bears combos must be lethal with >= 1.2 s warning;
    // hives immediately facing a non-lethal goat are tested by goat/beehive encounter tests.
    const blockedByGoat = goats.some((g) => g.x > hive.x && g.x - hive.x < 550);
    if (!blockedByGoat) {
      probes.push({ name: `beehive ${i + 1}`, startX: safeUpwindX(def, hive.x, 260) });
    }
  });

  def.bears.forEach((bear, i) => {
    // Bears directly chained after a beehive are already exercised by that beehive's probe.
    const chainedAfterHive = hives.some((h) => bear.minX > h.x && bear.minX - h.x < 420);
    if (!chainedAfterHive) {
      probes.push({ name: `bear ${i + 1}`, startX: safeUpwindX(def, bear.minX, 240) });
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
    // Start inside the boulder trigger window, stepping past any chasm right at the zone entry.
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
    // Step past an overlapping beehive at the foot of the slope so the snowball itself is probed.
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
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, Math.round((v.fromX + v.toX) / 2), 80), seed: 1 });
      const vent = sim.hazardsOf(LavaVent).find((h) => Math.abs(h.x - v.x) < 1);
      assert.ok(vent, `expected LavaVent at x=${v.x}`);
      let teleStart = -1;
      let firedAt = -1;
      for (let tick = 0; tick < 60 * 10 && firedAt < 0; tick++) {
        sim.tick();
        if (vent.telegraphing && teleStart < 0) teleStart = sim.now;
        if (!vent.telegraphing && teleStart >= 0) firedAt = sim.now;
      }
      assert.ok(teleStart >= 0 && firedAt >= 0, 'lava vent should telegraph before firing');
      assert.ok(
        firedAt - teleStart >= MIN_WINDOW_MS,
        `lava vent ${i + 1} telegraphed for only ${firedAt - teleStart} ms`,
      );
    });
  }

  for (const [i, sp] of (def.sunPendulums ?? []).entries()) {
    test(`[${entry.id}] sun pendulum ${i + 1} (x=${sp.pivotX}) swings deterministically with fair period`, () => {
      const periodMs = sp.periodMs ?? SUN_PENDULUM.periodMs;
      assert.ok(periodMs >= 3000, `sun pendulum ${i + 1} periodMs=${periodMs} too frantic`);
      const sim = new Sim({ levelId: entry.id, startX: safeUpwindX(def, sp.pivotX, 180), seed: 1 });
      const pend = sim.hazardsOf(SunPendulum).find((h) => Math.abs(h.def.pivotX - sp.pivotX) < 1);
      assert.ok(pend, `expected SunPendulum at x=${sp.pivotX}`);
      const a0 = pend.angle;
      for (let tick = 0; tick < 30; tick++) sim.tick();
      assert.notEqual(pend.angle, a0, 'sun pendulum should swing smoothly');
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
}

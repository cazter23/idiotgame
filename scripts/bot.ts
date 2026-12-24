// A bot that plays the whole mountain like a decent human: it waits a reaction time after Gary
// locks onto something, then uses the obvious save for that hazard. Run it after changing tuning
// numbers to see how a full climb plays out.
//
//   npm run bot                                10 runs, 600 ms reactions
//   npm run bot -- 900 20                      20 runs, 900 ms reactions (a slower player)
//   npm run bot -- 600 10 BOULDERS.lureRadius=450 POWERS.earth.windupMs=250
//                                              try tuning changes without editing config.ts
//   npm run bot -- --wind                      answer boulders with wind instead of walls (or --smash: rocks from the sky)
//
// It's a measuring stick, not a perfect player: one canned save per hazard, no aiming mistakes.

import { Sim } from '../src/sim/sim';
import { DEFAULT_LEVEL_ID, LEVELS, type GameMode } from '../src/sim/level';
import { TICK_MS, TUNING } from '../src/sim/config';
import {
  Bear,
  ChomperPlant,
  CrumbleBridge,
  GrowingSnowball,
  HotSpringGeyser,
  LavaBomb,
  LavaPit,
  type Beehive,
  type Chasm,
  type Goat,
  type Hazard,
  type RollingBoulder,
  type StormCloud,
} from '../src/sim/hazards';
import type { DeathKind } from '../src/sim/gary';
import { normalizeLoadout, type PowerKind } from '../src/sim/powers';

const args = process.argv.slice(2);
/** -v: print the story of each death. */
const verbose = args.includes('-v');
const levelArg = args.find((a) => a.startsWith('--level='));
const levelId = levelArg ? levelArg.slice('--level='.length) : DEFAULT_LEVEL_ID;
const modeArg = args.find((a) => a.startsWith('--mode='));
const mode: GameMode = modeArg?.slice('--mode='.length) === 'sprint' ? 'sprint' : 'casual';
const loadoutArg = args.find((a) => a.startsWith('--loadout='));
const entry = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
const loadout: readonly PowerKind[] = loadoutArg
  ? normalizeLoadout(loadoutArg.slice('--loadout='.length).split(',') as PowerKind[])
  : normalizeLoadout(entry.defaultLoadout);
const hasEarth = loadout.includes('earth');
const hasBoulder = loadout.includes('boulder');
const hasNimbus = loadout.includes('nimbus');
const hasTether = loadout.includes('tether');
/** How it answers a rolling boulder: a pillar wall (default), a gust back up the hill, or a rock from the sky. */
const boulderPlan = args.includes('--wind') ? 'wind' : args.includes('--smash') ? 'smash' : 'wall';
const nums = args.filter((a) => !a.includes('=') && !a.startsWith('-'));
const reactionMs = Number(nums[0] ?? 600);
const runs = Number(nums[1] ?? 10);
const maxMinutes = Number(nums[2] ?? 8);
for (const a of args.filter((a) => a.includes('=') && !a.startsWith('--'))) {
  const [path, value] = a.split('=');
  const keys = path.split('.');
  let obj: Record<string, unknown> = TUNING as unknown as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) obj = obj[k] as Record<string, unknown>;
  const last = keys[keys.length - 1];
  if (typeof obj?.[last] !== 'number') throw new Error(`unknown tuning number: ${path}`);
  obj[last] = Number(value);
  console.log(`  (with ${path} = ${value})`);
}

/** How many ticks a rock from the sky takes to land after the key press (measured, so it follows the tuning). */
function skyRockTicks() {
  const sim = new Sim({ levelId, startX: 300, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  sim.gary.body.isStatic = true;
  sim.powers.dropBoulder(sim.gary.x + 400);
  for (let i = 1; i < 600; i++) {
    sim.tick();
    if (sim.drainEvents().some((e) => e.type === 'boulderLanded' && e.god)) return i;
  }
  return 70;
}
const rockTicks = skyRockTicks();

interface Result {
  won: boolean;
  seconds: number;
  deaths: Partial<Record<DeathKind, number>>;
  /** Where each death happened, by hazard zone. */
  where: Record<string, number>;
  shrines: number;
  denied: number;
}

function zoneOf(sim: Sim, x: number) {
  const l = sim.level;
  const zones: { label: string; toX: number }[] = [
    ...l.ponds.map((p, i) => ({ label: `pond ${i + 1}`, toX: p.x2 + 150 })),
    ...l.bears.map((b, i) => ({ label: `bear ${i + 1}`, toX: b.maxX + 250 })),
    ...(l.goats ?? []).map((g, i) => ({ label: `goat ${i + 1}`, toX: (g.maxX ?? g.x + 45) + 180 })),
    ...(l.beehives ?? []).map((h, i) => ({ label: `beehive ${i + 1}`, toX: h.x + 180 })),
    ...l.chasms.map((c, i) => ({ label: l.chasms.length > 1 ? `chasm ${i + 1}` : 'chasm', toX: c.x2 + 60 })),
    ...l.boulderZones.map((b, i) => ({ label: `slope ${i + 1}`, toX: b.toX + 80 })),
    ...(l.snowballZones ?? []).map((b, i) => ({ label: `snowball ${i + 1}`, toX: b.toX + 80 })),
    ...(l.geysers ?? []).map((g, i) => ({ label: `geyser ${i + 1}`, toX: g.x + 120 })),
    ...(l.chompers ?? []).map((c, i) => ({ label: `chomper ${i + 1}`, toX: c.x + 120 })),
    ...(l.lavaPits ?? []).map((p, i) => ({ label: `lava ${i + 1}`, toX: p.x2 + 100 })),
    ...(l.lavaVents ?? []).map((v, i) => ({ label: `vent ${i + 1}`, toX: v.toX + 100 })),
    ...(l.crumbleBridges ?? []).map((b, i) => ({ label: `bridge ${i + 1}`, toX: b.x2 + 100 })),
    ...l.storms.map((s, i) => ({ label: l.storms.length > 1 ? `storm ${i + 1}` : 'storm', toX: s.x + 250 })),
  ].sort((a, b) => a.toX - b.toX);
  return zones.find((z) => x < z.toX)?.label ?? 'summit';
}

function play(seed: number): Result {
  const sim = new Sim({ levelId, seed, loadout, mode });
  const r: Result = { won: false, seconds: 0, deaths: {}, where: {}, shrines: 0, denied: 0 };
  let lock: Hazard | null = null;
  let lockAt = 0;
  let lastActAt = -1e9;
  const walled = new Set<number>();

  for (let i = 0; i < maxMinutes * 3600; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'death') {
        r.deaths[e.kind] = (r.deaths[e.kind] ?? 0) + 1;
        const z = zoneOf(sim, e.x);
        r.where[z] = (r.where[z] ?? 0) + 1;
        if (verbose) {
          const pillars = sim.powers.pillars.map((p) => `${p.phase}@${Math.round(p.x - e.x)}`).join(' ');
          const boulders = sim.hazards
            .filter((h): h is RollingBoulder => h.kind === 'boulder')
            .map((b) => `${Math.round(b.x - e.x)}:${b.speed.toFixed(1)}`)
            .join(' ');
          console.log(
            `  seed ${seed} ${(sim.now / 1000).toFixed(1)}s ${z}: ${e.cause} | locked ${lock?.kind ?? '-'} ` +
              `${((sim.now - lockAt) / 1000).toFixed(2)}s ago | pillars ${pillars || '-'} | boulders dx:speed ${boulders || '-'}`,
          );
        }
      }
      if (e.type === 'shrine') r.shrines++;
      if (e.type === 'denied') r.denied++;
      if (e.type === 'win') r.won = true;
    }
    if (r.won) break;
    const g = sim.gary;
    if (!g.alive) {
      lock = null;
      walled.clear();
      continue;
    }
    const now = sim.now;

    // Emergency mid-air Nimbus catch if Gary is falling fast (e.g., launched off a geyser or luge).
    if (
      hasNimbus &&
      !g.grounded &&
      !g.inWater &&
      g.body.velocity.y > 8.2 &&
      now - lastActAt >= 450 &&
      !sim.powers.nimbuses.some((n) => n.phase !== 'dissolve' && Math.abs(n.x - g.x) < 75 && n.y > g.y)
    ) {
      const targetY = Math.min(sim.terrain.heightAt(g.x + 20) - 42, g.y + 72);
      sim.powers.summonNimbus(g.x + 18, targetY);
      lastActAt = now;
      continue;
    }

    // Emergency Halo Tether catch if Gary is falling over a lava pit or chasm, or Slingshot while swinging forward.
    const activeGaryTether = sim.powers.tethers.find((t) => t.phase === 'latched' && t.targetKind === 'gary');
    if (activeGaryTether && now - lastActAt >= 320 && g.x > activeGaryTether.x - 10) {
      // Slingshot him cleanly forward across wide spans!
      sim.powers.gust(g.x - 40, g.y + 10, g.x + 180, g.y - 90);
      lastActAt = now;
      continue;
    }
    if (
      hasTether &&
      !activeGaryTether &&
      now - lastActAt >= 420 &&
      !sim.powers.tethers.some((t) => t.phase !== 'dissolve')
    ) {
      const overLava = sim.hazardsOf(LavaPit).find((p) => g.x > p.def.x1 - 24 && g.x < p.def.x2 + 8 && g.y > p.def.surfaceY - 120);
      if (overLava) {
        sim.powers.summonTether(Math.min(overLava.def.x2 + 35, g.x + 110), overLava.def.surfaceY - 205);
        lastActAt = now;
        continue;
      }
    }

    // If Gary is bee-panicking or distracted near an unscared bear, gust the bear out of the way immediately.
    if ((g.panicking || g.target?.kind === 'storm') && now - lastActAt >= 450) {
      const panicBear = sim
        .hazardsOf(Bear)
        .find((b) => !b.scared(now) && Math.abs(b.x - g.x) < (g.panicking ? 280 : 170));
      if (panicBear) {
        const s = Math.sign(panicBear.x - g.x) || 1;
        const y = panicBear.body.position.y;
        sim.powers.gust(panicBear.x - 60 * s, y, panicBear.x + 200 * s, y);
        lastActAt = now;
        continue;
      }
    }

    // What's about to kill him: what he's locked onto, or a boulder/snowball/geyser threatening him.
    const threat = g.target ?? sim.hazards.find((h) => h.threatens?.(g)) ?? null;
    if (threat !== lock) {
      lock = threat;
      lockAt = now;
    }
    if (!lock || now - lockAt < reactionMs || now - lastActAt < 500) continue;
    const act = () => (lastActAt = now);

    switch (lock.kind) {
      case 'pond': {
        // Fish him out once he's under, throwing him toward the far bank.
        if (g.inWater && g.diving) {
          sim.powers.gust(g.x - 50, g.y + 30, g.x + 120, g.y - 160);
          act();
        }
        break;
      }
      case 'bear': {
        const bear = lock as Bear;
        if (!bear.scared(now)) {
          const s = Math.sign(bear.x - g.x) || 1;
          const y = bear.body.position.y;
          sim.powers.gust(bear.x - 60 * s, y, bear.x + 200 * s, y);
          act();
        }
        break;
      }
      case 'goat': {
        const goat = lock as Goat;
        if (!goat.dazed(now)) {
          const toward = Math.sign(goat.x - g.x) || 1;
          if (hasEarth && !walled.has(goat.id)) {
            const gap = Math.min(100, Math.max(48, Math.abs(goat.x - g.x) * 0.5));
            const wx = g.x + toward * gap;
            sim.powers.raiseEarth(wx, sim.terrain.heightAt(wx) - 120);
            walled.add(goat.id);
            act();
          } else {
            const y = goat.body.position.y;
            sim.powers.gust(goat.x - 60 * toward, y, goat.x + 200 * toward, y - 30);
            act();
          }
        }
        break;
      }
      case 'beehive': {
        const hive = lock as Beehive;
        if (hive.state === 'swarm') {
          // Gust directly across the chasing bee swarm to scatter it cleanly.
          sim.powers.gust(hive.swarmX - 30, hive.swarmY, hive.swarmX + 160, hive.swarmY - 50);
          act();
        } else if (
          hasBoulder &&
          (hive.state === 'hanging' || hive.state === 'poking') &&
          hive.x - g.x > 210 &&
          !walled.has(hive.id)
        ) {
          // Knock the hanging hive out early with a sky boulder while Gary is still well back.
          sim.powers.dropBoulder(hive.x);
          walled.add(hive.id);
          act();
        }
        break;
      }
      case 'chasm': {
        const c = (lock as Chasm).def;
        if (hasNimbus && g.x > c.x1 - 35 && g.x < c.x2 - 15) {
          const already = sim.powers.nimbuses.some(
            (n) => n.phase !== 'dissolve' && n.x > c.x1 - 20 && n.x < c.x2 + 20,
          );
          if (!already) {
            sim.powers.summonNimbus(Math.max(c.x1 + 45, Math.min(c.x2 - 35, g.x + 45)), c.topY + 26);
            act();
            break;
          }
        }
        if (g.x > c.x1 && g.x < c.x2) {
          // On the bridge or already falling in: throw him over to the far side.
          sim.powers.gust(g.x - 50, g.y + 20, g.x + 200, g.y - 140);
          act();
        }
        break;
      }
      case 'chomper': {
        const ch = lock as ChomperPlant;
        if (ch.state === 'clogged' || ch.stunned(now)) break;
        if (hasBoulder && ch.x - g.x > 95 && !walled.has(ch.id)) {
          sim.powers.dropBoulder(ch.x);
          walled.add(ch.id);
          act();
        } else if (hasTether && Math.abs(ch.x - g.x) < 120 && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
          sim.powers.summonTether(ch.x + 55, ch.groundY - 180);
          act();
        } else if (Math.abs(ch.x - g.x) < 150) {
          const m = ch.mouthPos;
          sim.powers.gust(m.x - 45, m.y, m.x + 150, m.y - 30);
          act();
        }
        break;
      }
      case 'lava': {
        const pit = lock as LavaPit;
        const spannedByIntactBridge = sim
          .hazardsOf(CrumbleBridge)
          .some((b) => b.state === 'intact' && b.def.x1 <= pit.def.x1 + 12 && b.def.x2 >= pit.def.x2 - 12);
        if (spannedByIntactBridge && g.x < pit.def.x1 + 10) break;
        if (hasTether && g.x >= pit.def.x1 - 75 && g.x <= pit.def.x2 + 10 && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
          sim.powers.summonTether(pit.midX + 60, pit.def.surfaceY - 205);
          act();
        } else if (g.x >= pit.def.x1 - 55 && g.x <= pit.def.x2 + 10) {
          sim.powers.gust(g.x - 50, g.y + 25, g.x + 210, g.y - 145);
          act();
        }
        break;
      }
      case 'crumbleBridge': {
        const br = lock as CrumbleBridge;
        if (br.state === 'intact') break;
        if (hasTether && g.x >= br.def.x1 - 60 && g.x <= br.def.x2 + 10 && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
          sim.powers.summonTether(br.def.x2 + 25, br.def.y - 165);
          act();
        } else if (g.x >= br.def.x1 - 45 && g.x <= br.def.x2 + 10) {
          sim.powers.gust(g.x - 45, g.y + 20, g.x + 210, g.y - 130);
          act();
        }
        break;
      }
      case 'lavaBomb': {
        if (!(lock instanceof LavaBomb) || lock.deflected) break;
        const bomb = lock;
        const distToGary = Math.hypot(bomb.x - g.x, bomb.y - g.y);
        if (hasTether && distToGary < 260 && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
          sim.powers.summonTether(bomb.x + 40, bomb.y - 120);
          act();
        } else if (distToGary < 240) {
          sim.powers.gust(bomb.x - 50, bomb.y + 15, bomb.x + 190, bomb.y - 110);
          act();
        }
        break;
      }
      case 'geyser': {
        const geyser = lock as HotSpringGeyser;
        if (geyser.phase === 'idle') break;
        const capped = sim.powers.pillars.some(
          (p) => p.phase !== 'sink' && Math.abs(p.x - geyser.x) <= 45,
        );
        if (capped) break;
        if (hasEarth && Math.abs(geyser.x - g.x) < 220) {
          sim.powers.raiseEarth(geyser.x, sim.terrain.heightAt(geyser.x) - 110);
          act();
        } else if (hasBoulder && geyser.phase === 'rumble' && Math.abs(geyser.x - g.x) < 260 && !walled.has(geyser.id)) {
          sim.powers.dropBoulder(geyser.x);
          walled.add(geyser.id);
          act();
        } else if (Math.abs(geyser.x - g.x) < 95) {
          // Gust Gary past the active vent before it launches him straight up.
          sim.powers.gust(g.x - 50, g.y + 20, g.x + 190, g.y - 90);
          act();
        }
        break;
      }
      case 'snowball': {
        const sb = lock as GrowingSnowball;
        const toward = Math.sign(sb.x - g.x) || 1;
        if (boulderPlan === 'wind' || (!hasEarth && !hasBoulder && !hasNimbus)) {
          const y = sb.body.position.y;
          sim.powers.gust(sb.x - 70 * toward, y + 15, sb.x + 190 * toward, y - 90);
          act();
        } else if (hasBoulder && (boulderPlan === 'smash' || (!hasEarth && !hasNimbus))) {
          if (walled.has(sb.id)) break;
          const ahead = sb.x + sb.body.velocity.x * rockTicks;
          const x = toward > 0 ? Math.max(ahead, g.x + 115) : Math.min(ahead, g.x - 115);
          sim.powers.dropBoulder(x);
          walled.add(sb.id);
          act();
        } else if (hasEarth) {
          if (walled.has(sb.id)) break;
          const gap = Math.min(125, Math.max(55, Math.abs(sb.x - g.x) * 0.5));
          const wx = g.x + toward * gap;
          sim.powers.raiseEarth(wx, sim.terrain.heightAt(wx) - 135);
          walled.add(sb.id);
          act();
        } else if (hasNimbus) {
          if (walled.has(sb.id)) break;
          const px = g.x + toward * Math.min(110, Math.max(60, Math.abs(sb.x - g.x) * 0.55));
          sim.powers.summonNimbus(px, sim.terrain.heightAt(px) - 8);
          walled.add(sb.id);
          act();
        }
        break;
      }
      case 'boulder': {
        const b = lock as RollingBoulder;
        const toward = Math.sign(b.x - g.x) || 1;
        if (boulderPlan === 'wind' || (!hasEarth && !hasNimbus && boulderPlan !== 'smash')) {
          // Blow it back up the hill (again if it comes back).
          const y = b.body.position.y;
          sim.powers.gust(b.x - 70 * toward, y + 15, b.x + 180 * toward, y - 80);
          act();
        } else if (hasBoulder && boulderPlan === 'smash') {
          if (b.godMade || walled.has(b.id) || Math.abs(b.x - g.x) < 190) {
            const y = b.body.position.y;
            sim.powers.gust(b.x - 70 * toward, y + 15, b.x + 190 * toward, y - 90);
            act();
            break;
          }
          // Drop a rock where it'll be when the rock lands, keeping clear of Gary's stride.
          const ahead = b.x + b.body.velocity.x * rockTicks;
          const x = toward > 0 ? Math.max(ahead, g.x + 160) : Math.min(ahead, g.x - 160);
          sim.powers.dropBoulder(x);
          walled.add(b.id);
          act();
        } else if (hasEarth) {
          // Wall it off with a pillar between them.
          if (walled.has(b.id)) break;
          const gap = Math.min(120, Math.max(50, Math.abs(b.x - g.x) * 0.5));
          const wx = g.x + toward * gap;
          sim.powers.raiseEarth(wx, sim.terrain.heightAt(wx) - 130);
          walled.add(b.id);
          act();
        } else if (hasNimbus) {
          if (walled.has(b.id)) break;
          const px = g.x + toward * Math.min(110, Math.max(55, Math.abs(b.x - g.x) * 0.55));
          sim.powers.summonNimbus(px, sim.terrain.heightAt(px) - 8);
          walled.add(b.id);
          act();
        }
        break;
      }
      case 'storm': {
        // Prefer Earth lightning rod, then Nimbus static cushion, then Gust scatter.
        const cloud = lock as StormCloud;
        if (hasEarth) {
          const hasRod = sim.powers.pillars.some(
            (p) => p.phase !== 'sink' && Math.abs(p.x - cloud.x) <= 95,
          );
          if (hasRod) break;
          if (Math.abs(cloud.x - g.x) > 140 && cloud.charge <= 0) break;
          const wx = cloud.x + 60;
          sim.powers.raiseEarth(wx, sim.terrain.heightAt(wx) - 130);
          act();
        } else if (hasNimbus) {
          const hasRod = sim.powers.nimbuses.some(
            (n) => n.phase !== 'dissolve' && Math.abs(n.x - cloud.x) <= 95,
          );
          if (hasRod) break;
          if (Math.abs(cloud.x - g.x) > 160 && cloud.charge <= 0) break;
          sim.powers.summonNimbus(cloud.x + 48, sim.terrain.heightAt(cloud.x + 48) - 125);
          act();
        } else {
          const cy = cloud.lurePoint().y;
          sim.powers.gust(cloud.x - 40, cy, cloud.x + 170, cy - 30);
          act();
        }
        break;
      }
    }
  }
  r.seconds = Math.round(sim.now / 1000);
  return r;
}

const results = [...Array(runs)].map((_, i) => play(i + 1));
const won = results.filter((r) => r.won);
const sum = (f: (r: Result) => number) => results.reduce((a, r) => a + f(r), 0);
const deaths: Record<string, number> = {};
const where: Record<string, number> = {};
for (const r of results) {
  for (const [k, n] of Object.entries(r.deaths)) deaths[k] = (deaths[k] ?? 0) + (n ?? 0);
  for (const [k, n] of Object.entries(r.where)) where[k] = (where[k] ?? 0) + n;
}
const fmt = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} ${(n / runs).toFixed(1)}`)
    .join(', ') || 'none';

console.log(
  `[${levelId}${mode === 'sprint' ? ' sprint' : ''} · ${loadout.join('+')}] ${runs} runs, ${reactionMs} ms reactions, boulders answered with ${boulderPlan === 'wall' ? 'walls' : boulderPlan === 'wind' ? 'wind' : `rocks from the sky (${((rockTicks * TICK_MS) / 1000).toFixed(2)} s to land)`}`,
);
console.log(`  reached the sun: ${won.length}/${runs}` + (won.length ? `, median ${won.map((r) => r.seconds).sort((a, b) => a - b)[Math.floor(won.length / 2)]} s` : ''));
console.log(`  deaths per run: ${(sum((r) => Object.values(r.deaths).reduce((a, n) => a + (n ?? 0), 0)) / runs).toFixed(1)}`);
console.log(`  where he dies (per run): ${fmt(where)}`);
console.log(`  how he dies (per run): ${fmt(deaths)}`);
console.log(`  shrines per run: ${(sum((r) => r.shrines) / runs).toFixed(1)}   powers refused (no Faith) per run: ${(sum((r) => r.denied) / runs).toFixed(1)}`);

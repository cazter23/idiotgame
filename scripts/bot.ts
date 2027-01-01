// A bot that plays the whole mountain like a decent human: it waits a reaction time after Gary
// locks onto something, then uses the obvious save for that hazard. Run it after changing tuning
// numbers to see how a full climb plays out.
//
//   npm run bot -- 600 5 --level=mt-wipeout --report --route
//   npm run bot -- 600 1 --level=mt-wipeout --mode=sprint --canonical --lift=145
//   npm run bot                                10 runs, 600 ms reactions
//   npm run bot -- 900 20                      20 runs, 900 ms reactions (a slower player)
//   npm run bot -- 600 10 BOULDERS.lureRadius=450 POWERS.earth.windupMs=250
//                                              try tuning changes without editing config.ts
//   npm run bot -- --wind                      answer boulders with wind instead of walls (or --smash: rocks from the sky)
//
// It's a measuring stick, not a perfect player: one canned save per hazard, no aiming mistakes.

import { audacity } from '../src/sim/levels/mt-audacity';
import { blunder } from '../src/sim/levels/mt-blunder';
import { mirage } from '../src/sim/levels/mt-mirage';
import { sizzle } from '../src/sim/levels/mt-sizzle';
import { resort } from '../src/sim/levels/resort';
import type Matter from 'matter-js';
import { Sim } from '../src/sim/sim';
import { buildLevel, DEFAULT_LEVEL_ID, LEVELS, type GameMode } from '../src/sim/level';
import { TICK_MS, TUNING } from '../src/sim/config';
import {
  Avalanche,
  Bear,
  ChomperPlant,
  CosmicRubberStamp,
  CrumbleBridge,
  DustDevil,
  FallingTree,
  GrowingSnowball,
  HotSpringGeyser,
  LavaBomb,
  LavaPit,
  NervousSunFlare,
  PneumaticSoulTube,
  QuicksandPit,
  SnowballPatch,
  SolarPrism,
  StarlightDome,
  SunPendulum,
  VolcanicBlowhole,
  WingedHallMonitor,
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
/** --report: print detailed notice, repeat-notice, stationary-notice and stall metrics. */
const report = args.includes('--report');
/** --momentum: active speedrun strategy using real Tailwind gusts, Alley-Oop launches, and early skips (normal Faith, no cheats). */
const route = args.includes('--route');
const momentum = args.includes('--momentum') || route;
function readFlag(name: string): string | undefined {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
}
const fixedLift = Number(readFlag('lift') ?? 0);
if (!Number.isFinite(fixedLift) || (fixedLift && momentum)) throw new Error('Use a numeric --lift without --route or --momentum.');
const levelId = readFlag('level') ?? DEFAULT_LEVEL_ID;
const mode: GameMode = readFlag('mode') === 'sprint' ? 'sprint' : 'casual';
const loadoutKv = args.find((a) => a.startsWith('LOADOUT='))?.slice('LOADOUT='.length);
const requisitionTest = args.includes('--requisition') || args.some((a) => /^REQUISITION=(1|true)$/i.test(a));
const loadoutFlag = readFlag('loadout') ?? loadoutKv;
const entry = LEVELS.find((l) => l.id === levelId);
if (!entry) {
  throw new Error(`Unknown level "${levelId}". Known levels: ${LEVELS.map((l) => l.id).join(', ')}`);
}
const loadout: readonly PowerKind[] = loadoutFlag
  ? normalizeLoadout(loadoutFlag.split(',') as PowerKind[])
  : normalizeLoadout(entry.defaultLoadout);
const hasEarth = loadout.includes('earth');
const hasBoulder = loadout.includes('boulder');
const hasNimbus = loadout.includes('nimbus');
const hasTether = loadout.includes('tether');
const hasChrono = loadout.includes('chrono');
/** How it answers a rolling boulder: a pillar wall (default), a gust back up the hill, or a rock from the sky. */
const boulderPlan = args.includes('--wind') ? 'wind' : args.includes('--smash') ? 'smash' : 'wall';
const VALUE_FLAGS = new Set(['--lift', '--level', '--mode', '--loadout']);
const nums: string[] = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (VALUE_FLAGS.has(arg)) {
    i++;
    continue;
  }
  if (arg.startsWith('-') || arg.includes('=')) continue;
  nums.push(arg);
}
const reactionMs = Number(nums[0] ?? 600);
const runs = Number(nums[1] ?? 10);
const maxMinutes = Number(nums[2] ?? 8);
for (const a of args.filter((a) => a.includes('=') && !a.startsWith('--') && !a.startsWith('LOADOUT=') && !a.startsWith('REQUISITION='))) {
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
  casts: number;
  gusts: number;
  travel: number;
  shouts: number;
  launches: string[];
  seed: number;
  won: boolean;
  seconds: number;
  deaths: Partial<Record<DeathKind, number>>;
  /** Where each death happened, by hazard zone. */
  where: Record<string, number>;
  shrines: number;
  denied: number;
  noticesTotal: number;
  uniqueNoticed: number;
  repeatNotices: number;
  noticesByKind: Record<string, number>;
  repeatsByKind: Record<string, number>;
  noticeStationarySec: number;
  longestStallSec: number;
  longestStallX: number;
}

function zoneOf(sim: Sim, x: number) {
  const l = sim.level;
  if (l.resort) return l.signs?.filter(sign => sign.x <= x).at(-1)?.text ?? 'Lodge';
  const zones: { label: string; toX: number }[] = [
    ...l.ponds.map((p, i) => ({ label: `pond ${i + 1}`, toX: p.x2 + 150 })),
    ...l.bears.map((b, i) => ({ label: `bear ${i + 1}`, toX: b.maxX + 250 })),
    ...(l.goats ?? []).map((g, i) => ({ label: `goat ${i + 1}`, toX: (g.maxX ?? g.x + 45) + 180 })),
    ...(l.beehives ?? []).map((h, i) => ({ label: `beehive ${i + 1}`, toX: h.x + 180 })),
    ...l.chasms.map((c, i) => ({ label: l.chasms.length > 1 ? `chasm ${i + 1}` : 'chasm', toX: c.x2 + 60 })),
    ...l.boulderZones.map((b, i) => ({ label: `slope ${i + 1}`, toX: b.toX + 80 })),
    ...(l.snowballZones ?? []).map((b, i) => ({ label: `snowball ${i + 1}`, toX: b.toX + 80 })),
    ...(l.snowballPatches ?? []).map((p, i) => ({ label: `snowballPatch ${i + 1}`, toX: (p.runoutX ?? p.x + 600) + 80 })),
    ...(l.avalanches ?? []).map((a, i) => ({ label: `avalanche ${i + 1}`, toX: a.runoutX + 100 })),
    ...(l.cornices ?? []).map((c, i) => ({ label: `cornice ${i + 1}`, toX: c.x2 + 80 })),
    ...(l.fallingTrees ?? []).map((t, i) => ({ label: `tree ${i + 1}`, toX: t.x + (t.height ?? 225) + 60 })),
    ...(l.geysers ?? []).map((g, i) => ({ label: `geyser ${i + 1}`, toX: g.x + 120 })),
    ...(l.chompers ?? []).map((c, i) => ({ label: `chomper ${i + 1}`, toX: c.x + 120 })),
    ...(l.lavaPits ?? []).map((p, i) => ({ label: `lava ${i + 1}`, toX: p.x2 + 100 })),
    ...(l.blowholes ?? []).map((b, i) => ({ label: `blowhole ${i + 1}`, toX: b.x + 120 })),
    ...(l.lavaVents ?? []).map((v, i) => ({ label: `vent ${i + 1}`, toX: v.toX + 100 })),
    ...(l.crumbleBridges ?? []).map((b, i) => ({ label: `bridge ${i + 1}`, toX: b.x2 + 100 })),
    ...(l.quicksands ?? []).map((q, i) => ({ label: `quicksand ${i + 1}`, toX: q.x2 + 100 })),
    ...(l.sunPendulums ?? []).map((p, i) => ({ label: `pendulum ${i + 1}`, toX: p.pivotX + 160 })),
    ...(l.solarPrisms ?? []).map((p, i) => ({ label: `prism ${i + 1}`, toX: p.x + 180 })),
    ...(l.dustDevils ?? []).map((d, i) => ({ label: `dustDevil ${i + 1}`, toX: d.maxX + 120 })),
    ...(l.rubberStamps ?? []).map((r, i) => ({ label: `rubberStamp ${i + 1}`, toX: r.x + (r.width ?? 116) + 60 })),
    ...(l.hallMonitors ?? []).map((h, i) => ({ label: `hallMonitor ${i + 1}`, toX: h.maxX + 120 })),
    ...(l.starlightDomes ?? []).map((d, i) => ({ label: `starlightDome ${i + 1}`, toX: d.x + (d.radius ?? 150) + 60 })),
    ...(l.sunFlares ?? []).map((f, i) => ({ label: `sunFlare ${i + 1}`, toX: f.x + (f.halfWidth ?? 32) + 60 })),
    ...(l.soulTubes ?? []).map((t, i) => ({
      label: `soulTube ${i + 1}`,
      toX: Math.max(t.x, t.rejectExit.x, t.expressExit.x) + 80,
    })),
    ...l.storms.map((s, i) => ({ label: l.storms.length > 1 ? `storm ${i + 1}` : 'storm', toX: s.x + 250 })),
  ].sort((a, b) => a.toX - b.toX);
  return zones.find((z) => x < z.toX)?.label ?? 'summit';
}

function play(seed: number): Result {
  const sim = new Sim({ levelId, seed, loadout, mode });
  const r: Result = {
    casts: 0, gusts: 0, travel: 0, shouts: 0, launches: [],
    seed,
    won: false,
    seconds: 0,
    deaths: {},
    where: {},
    shrines: 0,
    denied: 0,
    noticesTotal: 0,
    uniqueNoticed: 0,
    repeatNotices: 0,
    noticesByKind: {},
    repeatsByKind: {},
    noticeStationarySec: 0,
    longestStallSec: 0,
    longestStallX: 0,
  };
  let lock: Hazard | null = null;
  let lockAt = 0;
  let lastActAt = -1e9;
  const walled = new Set<number>();
  let prevState = sim.gary.state;
  let prevTargetId: number | null = sim.gary.target?.id ?? null;
  const noticedIds = new Map<number, number>();
  let noticeStationaryTicks = 0;
  let stallAnchorX = sim.gary.x;
  let stallTicks = 0;
  let maxStallTicks = 0;
  let maxStallX = sim.gary.x;
  let wasAlive = true;

  for (let i = 0; i < maxMinutes * 3600; i++) {
    sim.tick();
    const g = sim.gary;
    if (g.alive && !sim.won) {
      if (!wasAlive) {
        stallAnchorX = g.x;
        stallTicks = 0;
      }
      const curTargetId = g.target?.id ?? null;
      if (g.state === 'notice' && (prevState !== 'notice' || curTargetId !== prevTargetId)) {
        r.noticesTotal++;
        const kind = g.target?.kind ?? 'unknown';
        r.noticesByKind[kind] = (r.noticesByKind[kind] ?? 0) + 1;
        if (curTargetId !== null) {
          const prevCount = noticedIds.get(curTargetId) ?? 0;
          noticedIds.set(curTargetId, prevCount + 1);
          if (prevCount >= 1) {
            r.repeatNotices++;
            r.repeatsByKind[kind] = (r.repeatsByKind[kind] ?? 0) + 1;
          }
        }
      }
      if (g.state === 'notice' && Math.abs(g.body.velocity.x) < 0.25) {
        noticeStationaryTicks++;
      }
      if (g.state !== 'pray') {
        if (g.x > stallAnchorX + 35) {
          stallAnchorX = g.x;
          stallTicks = 0;
        } else {
          stallTicks++;
          if (stallTicks > maxStallTicks) {
            maxStallTicks = stallTicks;
            maxStallX = Math.round(g.x);
          }
        }
      }
      prevState = g.state;
      prevTargetId = curTargetId;
    } else {
      prevState = g.state;
      prevTargetId = null;
      stallTicks = 0;
    }
    wasAlive = g.alive;
    for (const e of sim.drainEvents()) {
      if (e.type === 'garySpeak' && e.cue === 'lure') r.shouts++;
      if (e.type === 'trialLaunch') r.launches.push(e.kind);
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
            `  seed ${seed} ${(sim.now / 1000).toFixed(1)}s ${z}@${Math.round(e.x)}: ${e.cause} | locked ${lock?.kind ?? '-'} ` +
              `${((sim.now - lockAt) / 1000).toFixed(2)}s ago | pillars ${pillars || '-'} | boulders dx:speed ${boulders || '-'}`,
          );
        }
      }
      if (e.type === 'shrine') r.shrines++;
      if (e.type === 'denied') r.denied++;
      if (e.type === 'win') r.won = true;
    }
    if (r.won) break;
    if (!g.alive) {
      lock = null;
      walled.clear();
      continue;
    }
    const now = sim.now;

    // Repeat one fixed swipe every 1.5 seconds with no hazard awareness.
    if (fixedLift) {
      if (i % 90 === 0 && sim.powers.energy >= 24.8) {
        const before = sim.casts.get('gust');
        sim.powers.gust(g.x - 45, g.y + 10, g.x + 175, g.y + 10 - fixedLift);
        if (sim.casts.get('gust') !== before) r.travel++;
      }
      continue;
    }

    // Read Mt. Blunder set-piece cues (Honey Barrel, Rope Bridge, Cedar Log Flume, Fire Lookout, Stalking Supercell).
    const blunderRun = sim.blunder;
    if (blunderRun && now - lastActAt >= Math.min(reactionMs, 360)) {
      if (
        blunderRun.ride === 'barrel' &&
        blunderRun.orchardPineBrokenAt < 0 &&
        g.x > blunder.barrel.startX + 40 &&
        g.x < blunder.barrel.pineX - 55
      ) {
        if (hasBoulder && sim.powers.energy >= 28) {
          sim.powers.dropBoulder(blunder.barrel.pineX);
          lastActAt = now + 450;
          continue;
        } else if (sim.powers.energy >= 18) {
          sim.powers.gust(g.x, g.y, g.x - 190, g.y);
          lastActAt = now;
          continue;
        }
      }
      // Rope Suspension Bridge: hop Gary over cracking/broken slats and drop Bridge King or prop spire!
      if (g.x > blunder.bridge.x1 - 30 && g.x < blunder.bridge.x2 + 10) {
        const bridgeGoat = sim.hazards.find(
          (h): h is Goat =>
            h.kind === 'goat' &&
            (h as Goat).def.x > blunder.bridge.x1 &&
            (h as Goat).def.x < blunder.bridge.x2,
        );
        if (
          bridgeGoat &&
          !bridgeGoat.dazed(now) &&
          bridgeGoat.body.position.y < blunder.bridge.leftY + 60 &&
          g.x > blunder.bridge.x1 + 40 &&
          g.x < bridgeGoat.x - 140 &&
          hasBoulder &&
          !walled.has(bridgeGoat.id) &&
          sim.powers.energy >= 28
        ) {
          sim.powers.dropBoulder(bridgeGoat.x);
          walled.add(bridgeGoat.id);
          lastActAt = now + 420;
          continue;
        }
        const aheadBroken = blunderRun.planks.some(
          (p) => (p.broken || p.cracks >= 0.72) && p.homeX >= g.x - 18 && p.homeX <= g.x + 110,
        );
        if (aheadBroken && sim.powers.energy >= 18) {
          sim.powers.gust(g.x - 35, g.y + 10, g.x + 145, g.y - 155);
          lastActAt = now + 260;
          continue;
        }
      }
      if (blunderRun.ride === 'flume') {
        if (
          blunderRun.flumeBeamBrokenAt < 0 &&
          g.x > blunder.flume.startX + 35 &&
          g.x < blunder.flume.beamX - 40 &&
          hasBoulder &&
          sim.powers.energy >= 28
        ) {
          sim.powers.dropBoulder(blunder.flume.beamX);
          lastActAt = now + 420;
          continue;
        }
        if (g.x > blunder.flume.beamX - 40 && g.x < blunder.flume.gapX1 + 20 && hasEarth && sim.powers.energy >= 24) {
          const gapMid = (blunder.flume.gapX1 + blunder.flume.gapX2) * 0.5;
          const alreadyBridged = sim.powers.pillars.some((p) => p.phase !== 'sink' && Math.abs(p.x - gapMid) < 65);
          if (!alreadyBridged) {
            sim.powers.raiseEarth(gapMid, blunder.flume.gapFloorY - 190);
            lastActAt = now + 420;
            continue;
          }
        }
        if (g.x > blunder.flume.gapX2 + 80 && g.x < blunder.flume.endX - 30 && hasBoulder && sim.powers.energy >= 28) {
          const hive3 = sim.hazards.find((h) => h.kind === 'beehive' && Math.abs(h.lurePoint().x - 8180) < 40);
          if (hive3 && hive3.alluring(now)) {
            sim.powers.dropBoulder(8180);
            lastActAt = now + 450;
            continue;
          }
        }
      }
      if (blunderRun.lookoutState === 'groaning' && blunderRun.lookoutFallDir !== 1 && sim.powers.energy >= 18) {
        const ty = sim.terrain.heightAt(blunder.lookout.baseX) - 140;
        sim.powers.gust(blunder.lookout.baseX - 80, ty, blunder.lookout.baseX + 130, ty);
        lastActAt = now + 380;
        continue;
      }
      if (blunderRun.supercellState === 'locking' && now - blunderRun.supercellLockAt >= Math.min(reactionMs, 420)) {
        const tx = blunderRun.supercellTargetX;
        const hasRod = sim.powers.pillars.some((p) => p.phase !== 'sink' && Math.abs(p.x - tx) < 160);
        if (!hasRod && hasEarth && sim.powers.energy >= 24) {
          // Plant rod just behind Gary (still inside supercellRodRadius = 175) so he never stalls behind his own pillar!
          const rodX = Math.max(tx - 135, g.x - 45);
          sim.powers.raiseEarth(rodX, sim.terrain.heightAt(rodX) - 180);
          lastActAt = now + 460;
          continue;
        }
      }
    }

    // Read Mt. Sizzle set-piece cues across ANY loadout (Stacked Canopy, Caldera Rafts, Counterweight, Linked Vents, Crater Cork).
    const sizzleRun = sim.sizzle;
    if (sizzleRun && now - lastActAt >= Math.min(reactionMs, 340)) {
      let sizzleActed = false;
      // 0) Deflect or Meteor-Catch incoming airborne LavaBombs before they hit Gary on bridges/rafts!
      const incomingBomb = sim
        .hazardsOf(LavaBomb)
        .find((b) => !b.removed && b.phase === 'airborne' && !b.deflected && Math.hypot(b.x - g.x, b.y - g.y) < 250);
      if (incomingBomb && sim.powers.energy >= 18) {
        if (hasTether && sim.powers.energy >= 22 && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
          sim.powers.summonTether(incomingBomb.x + 40, incomingBomb.y - 110);
        } else {
          sim.powers.gust(incomingBomb.x - 50, incomingBomb.y + 15, incomingBomb.x + 190, incomingBomb.y - 110);
        }
        lastActAt = now + 240;
        continue;
      }

      // 1) Knock Hanging Canopy Drops onto guarding Chompers ahead (only when Gary is on the low road, never smiting him on the deck!).
      for (const drop of sizzleRun.drops) {
        const onHighDeck = g.feetY <= drop.def.deckY + 24;
        if (!onHighDeck && drop.state === 'hanging' && g.x > drop.def.x - 240 && g.x < drop.def.x - 40 && sim.powers.energy >= 22) {
          if (hasBoulder && sim.powers.energy >= 35) {
            sim.powers.dropBoulder(drop.def.x);
          } else {
            sim.powers.gust(drop.def.x - 60, drop.def.y, drop.def.x + 120, drop.def.y + 40);
          }
          lastActAt = now + 420;
          sizzleActed = true;
          break;
        }
      }
      if (sizzleActed) continue;

      // 1b) Give Gary a light upward Gust onto Zone 1 Launch Mushrooms to trigger Super-Bounce onto High Canopy / Tether Gorge!
      if (g.x < 3000 && g.grounded(now) && sim.powers.energy >= 18) {
        const nearMush = sim.level.mushrooms?.find((m) => m.x > g.x + 15 && m.x - g.x < 105);
        if (nearMush) {
          sim.powers.gust(g.x - 18, g.y + 12, nearMush.x + 40, g.y - 110);
          lastActAt = now + 460;
          continue;
        }
      }

      // 2) Tiki Counterweight Causeway: hoist the submerged Stone Spa Bridge early (Gust loose rock first to save Faith, else Boulder on Ladle).
      const cw = sizzleRun.counterweight;
      const cwDef = sizzle.counterweight;
      if (g.x > 4820 && g.x < cwDef.bridgeX1 + 40 && cw.bridgeRaise < 0.72 && sim.powers.energy >= 20) {
        if (cw.rockState === 'perched') {
          sim.powers.gust(cwDef.shelfX - 50, cwDef.shelfY, cwDef.ladleX + 90, cwDef.ladleY);
          lastActAt = now + 480;
          continue;
        } else if (hasBoulder && sim.powers.energy >= 35) {
          sim.powers.dropBoulder(cwDef.ladleX);
          lastActAt = now + 480;
          continue;
        }
      }

      // 3) Sinking Pumice Rafts: skip cleanly forward off rafts before they sink (or freeze/swing/cloud-hop).
      const onRaft = sizzleRun.rafts.find((r) => r.garyOn);
      if (onRaft && (onRaft.sinkFrac > 0.16 || g.x > onRaft.x + 8) && sim.powers.energy >= 18) {
        if (hasTether && sim.powers.energy >= 22) {
          sim.powers.summonTether(g.x + 95, g.y - 145);
        } else if (hasNimbus && sim.powers.energy >= 20) {
          sim.powers.summonNimbus(g.x + 48, g.y + 12);
        } else {
          sim.powers.gust(g.x - 24, g.y + 18, g.x + 175, g.y - 175);
        }
        lastActAt = now + 380;
        continue;
      }
      // Mid-air Nimbus/Gust rescue when descending over wide Caldera lava bays between rafts!
      const overCalderaLava = sim.hazardsOf(LavaPit).find(
        (p) => g.x > p.def.x1 + 10 && g.x < p.def.x2 - 10 && g.y > p.currentSurfaceY - 125 && g.body.velocity.y > 0.4,
      );
      const onDryBridge =
        cw.bridgeRaise > 0.72 && g.x >= cwDef.bridgeX1 - 8 && g.x <= cwDef.bridgeX2 + 8 && g.feetY <= cw.bridgeY + 18;
      if (!onRaft && !onDryBridge && overCalderaLava && sim.powers.energy >= 18) {
        if (hasNimbus && sim.powers.energy >= 20) {
          sim.powers.summonNimbus(g.x + Math.max(24, g.body.velocity.x * 8), Math.min(overCalderaLava.currentSurfaceY - 26, g.y + 28));
          lastActAt = now + 380;
          continue;
        } else if (!hasTether) {
          sim.powers.gust(g.x - 24, g.y + 18, g.x + 175, g.y - 180);
          lastActAt = now + 380;
          continue;
        }
      }
      // Step off the end of the hoisted Stone Spa Bridge (5770) onto Raft #3 cleanly.
      if (
        !onRaft &&
        g.grounded(now) &&
        g.x > cwDef.bridgeX2 - 55 &&
        g.x < cwDef.bridgeX2 + 12 &&
        sim.powers.energy >= 18
      ) {
        if (hasTether && sim.powers.energy >= 22) {
          sim.powers.summonTether(g.x + 105, g.y - 150);
        } else if (hasNimbus && sim.powers.energy >= 20) {
          sim.powers.summonNimbus(g.x + 42, g.y + 8);
        } else {
          sim.powers.gust(g.x - 20, g.y + 15, g.x + 165, g.y - 165);
        }
        lastActAt = now + 420;
        continue;
      }

      // 4) Linked Pressure Chimney: plug Source Blowholes (Boulder cork / Earth cap / Gust Totem) to ride Super-Vents!
      for (const link of sizzleRun.pressureLinks) {
        if (
          !link.plugged &&
          g.x > link.def.totemX - 220 &&
          g.x < link.def.sourceBlowholeX - 30 &&
          sim.powers.energy >= 20
        ) {
          if (hasBoulder && sim.powers.energy >= 35) {
            sim.powers.dropBoulder(link.def.sourceBlowholeX);
          } else if (hasEarth && sim.powers.energy >= 24) {
            sim.powers.raiseEarth(link.def.sourceBlowholeX, link.sourceGroundY - 90);
          } else if (link.totemState === 'leaning') {
            sim.powers.gust(link.def.totemX - 50, link.sourceGroundY - 50, link.def.sourceBlowholeX + 80, link.sourceGroundY - 50);
          }
          lastActAt = now + 480;
          sizzleActed = true;
          break;
        }
      }
      if (sizzleActed) continue;

      // 5) Grand Crater Cork finale: board or pop the trembling cork cleanly to the Summit Crown!
      const cork = sizzleRun.craterCork;
      const cDef = sizzle.craterCork;
      if (cork.state !== 'launched' && cork.state !== 'tipped' && g.x > cDef.throatX1 - 80 && g.x < cDef.throatX2) {
        if (cork.boardedAt > 0 && sim.powers.energy >= 18) {
          sim.powers.gust(cDef.x - 25, cDef.y + 12, cDef.x + 150, cDef.y - 185);
          lastActAt = now + 520;
          continue;
        } else if (g.grounded(now) && g.x > cDef.throatX1 - 60 && g.x < cDef.throatX1 + 15 && sim.powers.energy >= 18) {
          // Hop cleanly onto the Grand Crater Cork
          sim.powers.gust(g.x - 20, g.y + 10, g.x + 145, g.y - 135);
          lastActAt = now + 450;
          continue;
        }
      }
    }

    // Read Mt. Mirage (CASE #005) Time, Light & Sand Clockwork set pieces across all 6 powers!
    const mirageRun = sim.mirage;
    if (mirageRun && now - lastActAt >= Math.min(reactionMs, 340)) {
      let mirageActed = false;

      // 1) Tipping Lapis Obelisk over Mirage Oasis (Quicksand #1): topple into a stone bridge!
      const ob = mirage.obelisk;
      if (
        mirageRun.obelisk.state === 'upright' &&
        g.x >= ob.x - 240 &&
        g.x <= ob.x + 20 &&
        sim.powers.energy >= 18
      ) {
        if (hasBoulder && g.x < ob.x - 110 && sim.powers.energy >= 35) {
          sim.powers.dropBoulder(ob.x + 12);
        } else {
          sim.powers.gust(ob.x - 45, ob.groundY - 120, ob.x + 120, ob.groundY - 120);
        }
        lastActAt = now + 450;
        mirageActed = true;
      }
      if (mirageActed) continue;

      // 2) Swiveling Bronze Sun-Baffle beneath Solar Prism #1: flip flat to cast Eclipse shade!
      const bDef = mirage.sunBaffle;
      if (
        mirageRun.sunBaffle.state === 'open' &&
        g.x >= bDef.x - 280 &&
        g.x <= bDef.x + 40 &&
        sim.powers.energy >= 18
      ) {
        if (hasBoulder && g.x < bDef.x - 110 && sim.powers.energy >= 35) {
          sim.powers.dropBoulder(bDef.x);
        } else {
          sim.powers.gust(bDef.x - 50, bDef.y + 10, bDef.x + 95, bDef.y - 20);
        }
        lastActAt = now + 450;
        continue;
      }

      // 3) Colossal Hourglass Cistern: Chrono-freeze sand-fall, Boulder-clamp Tilt-Lever, or Gust sand sideways!
      const hg = mirage.hourglass;
      if (
        g.x >= hg.spoutX - 240 &&
        g.x <= hg.spoutX + 70 &&
        !mirageRun.hourglass.frozen &&
        now >= mirageRun.hourglass.clampedUntil &&
        now >= mirageRun.hourglass.gustBendUntil &&
        sim.powers.energy >= 20
      ) {
        if (hasChrono && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          sim.powers.summonChrono(hg.spoutX, hg.spoutY + 80);
        } else if (hasBoulder && g.x < hg.leverX - 110 && sim.powers.energy >= 35) {
          sim.powers.dropBoulder(hg.leverX);
        } else {
          sim.powers.gust(hg.spoutX - 30, hg.spoutY + 120, hg.spoutX + 140, hg.spoutY + 90);
        }
        lastActAt = now + 480;
        continue;
      }

      // 4) Live Raycast Reflecting Mirrors (#1 Temple, #2 Capstone): align skyward into Sun-Crystal / Sun-Lock!
      for (const m of mirageRun.mirrors) {
        const def = m.def;
        if (
          m.state === 'rest' &&
          g.x >= def.x - 340 &&
          g.x <= def.x + 120 &&
          sim.powers.energy >= 18
        ) {
          if (hasBoulder && Math.abs(g.x - def.x) > 110 && sim.powers.energy >= 35) {
            sim.powers.dropBoulder(def.x);
          } else {
            sim.powers.gust(def.x - 45, def.y + 20, def.x + 95, def.y - 75);
          }
          lastActAt = now + 480;
          mirageActed = true;
          break;
        }
      }
      if (mirageActed) continue;
    }

    // Read Mt. Audacity (CASE #006) Finale set pieces across all 6 powers!
    const audRun = sim.audacity;
    if (audRun && g.alive && !sim.won) {
      const can = (k: PowerKind) => sim.powers.has(k);

      // Optional mid-climb Requisition Desk swap test (REQUISITION=1)
      if (requisitionTest && audRun.deskInRange) {
        const idx = audRun.deskInRange.index;
        const plan: readonly PowerKind[][] = [
          ['gust', 'earth', 'boulder'],
          ['gust', 'nimbus', 'chrono'],
          ['gust', 'tether', 'chrono'],
        ];
        const want = plan[idx];
        if (want && sim.loadout.join(',') !== want.join(',')) {
          sim.requisition(want);
        }
      }

      if (now - lastActAt >= Math.min(reactionMs, 280)) {
        let audActed = false;

        // 0) Auditor counterplay: if Auditor is about to stamp (construct VOID or Violation Stamp) near Gary, Gust its paperwork away!
        if (
          audRun.auditor.mode === 'inspect' &&
          audRun.auditor.inspectPos &&
          Math.abs(audRun.auditor.inspectPos.x - g.x) < 130 &&
          sim.powers.energy >= 20
        ) {
          sim.powers.gust(audRun.auditor.x - 45, audRun.auditor.y, audRun.auditor.x + 115, audRun.auditor.y - 30);
          lastActAt = now + 420;
          audActed = true;
        }

        // 1) Act 1 Moving Walkway: give Gary a helpful tailwind so he doesn't crawl on the conveyor
        if (
          !audActed &&
          g.x >= audacity.walkway.x1 + 20 &&
          g.x <= audacity.walkway.x2 - 40 &&
          g.grounded(now) &&
          g.body.velocity.x < 1.1 &&
          sim.powers.energy >= 24
        ) {
          sim.powers.gust(g.x - 45, g.y + 8, g.x + 175, g.y - 38);
          lastActAt = now + 420;
          audActed = true;
        }

        // 2) Act 1 Pearly Gates crusher doors
        const gd = audacity.pearlyGates;
        if (
          !audActed &&
          g.x >= gd.x - 240 &&
          g.x <= gd.x + 30 &&
          sim.powers.energy >= 22
        ) {
          const gatePillar = sim.powers.pillars.find((p) => p.phase !== 'sink' && Math.abs(p.x - gd.x) < 60);
          if (gatePillar && g.x < gatePillar.x && g.x > gatePillar.x - 85) {
            // Boost Gary cleanly over our own prop pillar while the gates are jammed open!
            sim.powers.gust(g.x - 35, g.y + 30, g.x + 190, g.y - 175);
            lastActAt = now + 420;
            audActed = true;
          } else if (audRun.gates.state !== 'jammed' && !audRun.gates.frozen) {
            if (can('tether') && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
              sim.powers.summonTether(gd.x, gd.groundY - 120);
            } else if (can('chrono') && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
              sim.powers.summonChrono(gd.x, gd.groundY - 115);
            } else if (can('boulder') && g.x < gd.x - 115 && sim.powers.energy >= 35) {
              sim.powers.dropBoulder(gd.x);
            } else if (can('earth') && !gatePillar) {
              sim.powers.raiseEarth(gd.x, gd.groundY - 75);
            } else {
              sim.powers.gust(g.x - 40, g.y + 10, g.x + 210, g.y - 65);
            }
            lastActAt = now + 460;
            audActed = true;
          }
        }

        // 3) Act 2 Archive Spire: flip Soul-Tubes to EXPRESS UP early via Pedals or Diverters
        if (!audActed && audRun.spire) {
          // If Gary landed on a Spire fire-escape step ledge next to a vertical riser, boost him cleanly onto the upper floor
          const onRiserStep =
            (g.x > 3890 && g.x < 4075 && g.y < 5080 && g.y > 4810) ||
            (g.x > 5590 && g.x < 5775 && g.y < 4340 && g.y > 4050);
          if (onRiserStep && g.body.velocity.x < 1.2 && sim.powers.energy >= 28) {
            if (can('tether') && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
              sim.powers.summonTether(g.x + 85, g.y - 175);
            } else if (can('nimbus') && !sim.powers.nimbuses.some((n) => n.phase !== 'dissolve')) {
              sim.powers.summonNimbus(g.x + 10, g.y + 22);
            } else {
              // Steep upward lift clears the vertical riser lip cleanly instead of pressing into the wall
              sim.powers.gust(g.x, g.y + 38, g.x + 48, g.y - 195);
            }
            lastActAt = now + 520;
            audActed = true;
          }
          const tubes = sim.hazardsOf(PneumaticSoulTube);
          for (let ti = 0; !audActed && ti < tubes.length; ti++) {
            const st = tubes[ti];
            const pedal = audacity.spirePedals[ti];
            // If an Earth pillar on a pedal is blocking Gary right behind it, hop him cleanly over into the tube!
            const pedPillar = pedal
              ? sim.powers.pillars.find((p) => p.phase !== 'sink' && Math.abs(p.x - pedal.x) < 55)
              : undefined;
            if (pedPillar && g.x < pedPillar.x && g.x > pedPillar.x - 75 && Math.abs(g.y - pedal.y) < 90) {
              sim.powers.gust(g.x - 35, g.y + 25, g.x + 165, g.y - 130);
              lastActAt = now + 420;
              audActed = true;
              break;
            }
            if (st.route === 'reject' && Math.abs(st.intake.x - g.x) < 300 && Math.abs(st.intake.y - g.y) < 160 && sim.powers.energy >= 20) {
              if (can('boulder') && g.x < st.diverter.x - 185 && sim.powers.energy >= 35) {
                sim.powers.dropBoulder(st.diverter.x);
              } else if (can('earth') && pedal && Math.abs(pedal.x - g.x) < 220 && !pedPillar) {
                sim.powers.raiseEarth(pedal.x, pedal.y - 70);
              } else {
                sim.powers.gust(st.diverter.x - 45, st.diverter.y, st.diverter.x + 115, st.diverter.y - 25);
              }
              lastActAt = now + 420;
              audActed = true;
              break;
            }
          }
        }

        // 4) Act 4 Nervous Sun Boss Chase: pin Sun immediately whenever hiding so its Light-Bridge extends!
        const sun = audRun.sun;
        if (
          !audActed &&
          audRun.climax &&
          sun.mode === 'hiding' &&
          g.x >= audacity.sunPerches[Math.max(0, sun.perchIndex - 1)].deckX1 - 120 &&
          sim.powers.energy >= 22
        ) {
          if (can('tether') && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
            sim.powers.summonTether(sun.x, sun.y);
          } else if (can('chrono') && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
            sim.powers.summonChrono(sun.x, sun.y);
          } else if (can('boulder') && g.x < sun.x - 160 && sim.powers.energy >= 35) {
            sim.powers.dropBoulder(sun.x);
          } else {
            sim.powers.gust(sun.x - 65, sun.y + 10, sun.x + 120, sun.y - 35);
          }
          lastActAt = now + 480;
          audActed = true;
        }

        // 5) Return-to-Sender Voids (Act 1 Void #1, Spire voids, Gravity Office holes, or any retracted Sun bridge)
        if (!audActed && g.trap?.kind !== 'tubeSuction' && sim.powers.energy >= 18) {
          for (const v of audacity.voids) {
            // Skip Act 4 bridges that are currently solid
            const bridge = audRun.bridges.find((b) => Math.abs(b.def.x1 - v.x1) < 20);
            if (bridge && bridge.state === 'solid') continue;

            const approaching = g.x >= v.x1 - 145 && g.x <= v.x2 + 10 && Math.abs(g.y - v.deckY) < 170;
            const fallingIn = g.x > v.x1 - 8 && g.x < v.x2 + 8 && g.y > v.deckY - 10 && g.body.velocity.y > 0.8;
            if (!approaching && !fallingIn) continue;

            const midX = (v.x1 + v.x2) * 0.5;
            const hasPadInVoid = sim.powers.nimbuses.some(
              (n) => n.phase !== 'dissolve' && n.x >= v.x1 - 20 && n.x <= v.x2 + 20,
            );
            if (fallingIn && !hasPadInVoid) {
              if (can('nimbus')) {
                sim.powers.summonNimbus(g.x + 16, Math.max(v.deckY - 4, g.y + 24));
              } else {
                sim.powers.gust(g.x - 20, g.y + 26, g.x + 115, g.y - 98);
              }
              lastActAt = now + 260;
              audActed = true;
              break;
            }
            if (hasPadInVoid && g.x > v.x1 + 30 && g.x < v.x2 - 20 && g.body.velocity.y < -2 && g.body.velocity.x < 4.4 && sim.powers.energy >= 22) {
              // Gentle Alley-Oop tailwind off our Nimbus pad so wide voids clear the far lip without flinging
              sim.powers.gust(g.x - 25, g.y + 8, g.x + 95, g.y - 14);
              lastActAt = now + 420;
              audActed = true;
              break;
            }
            if (!hasPadInVoid && g.x >= v.x1 - 135 && g.x <= v.x1 + 20) {
              const padX = v.x1 + 58;
              if (can('nimbus')) {
                sim.powers.summonNimbus(padX, v.deckY - 8);
                lastActAt = now + 320;
              } else if (can('earth') && !sim.powers.pillars.some((p) => p.phase !== 'sink' && Math.abs(p.x - midX) < 55)) {
                sim.powers.raiseEarth(midX, v.deckY - 4);
                lastActAt = now + 340;
              } else if (can('tether') && !sim.powers.tethers.some((t) => t.phase !== 'dissolve') && g.x >= v.x1 - 65) {
                sim.powers.summonTether(midX, v.deckY - 165);
                lastActAt = now + 380;
              } else if (g.x >= v.x1 - 70) {
                // Controlled forward-upward gust vault over the cloud hole (well below lethalImpact)
                sim.powers.gust(g.x - 30, g.y + 18, g.x + 150, g.y - 102);
                lastActAt = now + 360;
              }
              audActed = true;
              break;
            }
          }
        }

        // 5b) Fast Rubber Stamp reaction when arriving mid-slam right after a void/office hop
        if (!audActed && sim.powers.energy >= 20) {
          for (const rs of sim.hazardsOf(CosmicRubberStamp)) {
            if (rs.frozen || rs.state === 'jammed') continue;
            if ((rs.state === 'telegraph' || rs.state === 'slam') && Math.abs(rs.x - g.x) < 135 && Math.abs(rs.groundY - g.feetY) < 90) {
              if (can('nimbus') && rs.state === 'telegraph' && !sim.powers.nimbuses.some((n) => n.phase !== 'dissolve' && Math.abs(n.x - rs.x) < 55)) {
                sim.powers.summonNimbus(rs.x, rs.groundY - 22);
              } else if (can('earth') && !sim.powers.pillars.some((p) => p.phase !== 'sink' && Math.abs(p.x - rs.x) < 45)) {
                sim.powers.raiseEarth(rs.x, rs.groundY - 125);
              } else if (can('chrono') && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
                sim.powers.summonChrono(rs.x, rs.bottomY - 22);
              } else {
                sim.powers.gust(g.x - 40, g.y + 12, g.x + 165, g.y - 82);
              }
              lastActAt = now + 420;
              audActed = true;
              break;
            }
          }
        }

        // 6) Act 3 Gravity Office: while floating over solid ground during warnOn/off, nudge Gary forward
        if (
          !audActed &&
          audRun.inOffice &&
          (audRun.office.phase === 'off' || audRun.office.phase === 'warnOn') &&
          g.body.velocity.x < 2.2 &&
          sim.powers.energy >= 24
        ) {
          sim.powers.gust(g.x - 45, g.y + 10, g.x + 165, g.y - 35);
          lastActAt = now + 450;
          audActed = true;
        }

        if (audActed) continue;
      }
    }

    // Read the resort cues before the generic travel strategy spends the next rescue Gust.
    const winter = sim.winter;
    if (winter && (g.x >= resort.avalancheEndX || (!g.target && !g.trap))) {
      if (now - lastActAt < reactionMs) continue;
      const rock = resort.rocks[0];
      const backflip = resort.boardFlips[1].x;
      const ahead = g.x + g.body.velocity.x * reactionMs / TICK_MS;
      let swipe: [number, number] | undefined;
      if ((winter.submerged && winter.submerged >= reactionMs) || winter.wave?.burial) swipe = [95, -190];
      else if (winter.ride === 'sled' && g.x > resort.trees[0] && g.x < rock && ahead > rock - 120) swipe = [-200, 0];
      else if (winter.ride === 'ball' && winter.crushing >= reactionMs / TUNING.WIPEOUT.crushMs) swipe = [40, -180];
      else if (winter.ride === 'chair' && winter.standing && winter.cableStress > .5) swipe = [70, -180];
      else if (winter.ride === 'board' && g.x > backflip && g.x < resort.backflipLanding && winter.angle < -.45) swipe = [180, 0];
      else if (!winter.ride && g.x > resort.escapeRamp - 100 && g.x < resort.escapeRamp + 50) swipe = [180, -175];
      else if (winter.chase && g.x > resort.bridgeGapX && g.x < resort.river.x && g.body.velocity.x < 4) swipe = [185, -30];
      if (swipe) {
        sim.powers.gust(g.x, g.y, g.x + swipe[0], g.y + swipe[1]);
        lastActAt = now;
      }
      continue;
    }

    // Set a cloud just ahead of a falling skier, then push off the rebound.
    if (route && !g.trap && !g.grounded(now) && now - lastActAt >= 180) {
      const v = g.body.velocity;
      if (now - g.lastNimbusBounceAt < 500 && sim.powers.energy >= 25) {
        sim.powers.gust(g.x - 45, g.y + 10, g.x + 65, g.y - 18);
        lastActAt = now;
        continue;
      }
      if (hasNimbus && sim.slopeAt(g.x) < -0.25 && now - lastActAt >= 600 && sim.powers.energy >= 45 &&
          v.x > 4 && v.x < 10 && v.y > 2 && g.y + 240 > sim.terrain.heightAt(g.x) && g.y + 65 < sim.terrain.heightAt(g.x + v.x * 8)) {
        sim.powers.summonNimbus(g.x + v.x * 8, g.y + 55);
        lastActAt = now;
        continue;
      }
    }

    // Momentum strategy: proactive Tailwind gusts and Alley-Oop bounces on open stretches
    // (only when no imminent hazard ahead requires a defensive answer).
    if (
      momentum &&
      !g.trap &&
      !g.inWater &&
      !g.inQuicksand &&
      g.state === 'wander' &&
      (!route || (!g.onIce && g.body.velocity.x < 4.5)) &&
      now - lastActAt >= 680 &&
      sim.powers.energy >= 62
    ) {
      const imminent = sim.hazards.some(
        (h) =>
          !h.removed &&
          (h.threatens?.(g) ||
            ((h.kind === 'boulder' || h.kind === 'lavaBomb' || h.kind === 'bear' || h.kind === 'goat') &&
              Math.abs(h.lurePoint().x - g.x) < 280)),
      );
      const slope = sim.slopeAt(g.x);
      if (!imminent && g.grounded(now) && g.body.velocity.x < 5.6 && slope > -0.45) {
        const before = sim.casts.get('gust');
        const upLift = route ? -135 : slope < -0.15 ? -55 : g.onIce ? -25 : -42;
        sim.powers.gust(g.x - 45, g.y + 12, g.x + 175, g.y + upLift);
        if (sim.casts.get('gust') !== before) r.travel++;
        lastActAt = now;
        continue;
      }
      if (!imminent && !g.grounded(now) && g.body.velocity.x > 2.8 && g.body.velocity.y > 0.4 && now - g.lastNimbusBounceAt < 500) {
        sim.powers.gust(g.x - 45, g.y + 10, g.x + 190, g.y - 55);
        lastActAt = now;
        continue;
      }
    }

    // Emergency mid-air Nimbus catch if Gary is falling fast (e.g., launched off a geyser or luge).
    if (
      hasNimbus &&
      !g.grounded(now) &&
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
      sim.powers.energy >= 22 &&
      !sim.powers.tethers.some((t) => t.phase !== 'dissolve')
    ) {
      const overLava = sim.hazardsOf(LavaPit).find((p) => {
        if (g.x <= p.def.x1 - 24 || g.x >= p.def.x2 + 8 || g.y <= p.currentSurfaceY - 120) return false;
        if (p.bridgedSpan && g.x >= p.bridgedSpan.x1 - 16 && g.x <= p.bridgedSpan.x2 - 18 && g.feetY <= p.currentSurfaceY - 12) return false;
        if (sim.sizzle?.rafts.some((r) => r.garyOn && r.sinkFrac < 0.5)) return false;
        return true;
      });
      if (overLava) {
        sim.powers.summonTether(Math.min(overLava.def.x2 + 35, g.x + 110), overLava.def.surfaceY - 205);
        lastActAt = now;
        continue;
      }
    }

    // Emergency trap escapes (Pass 2 & Pass 3 physical rescue windows).
    if (g.trap && now - lastActAt >= 260) {
      if (g.trap.kind === 'snowballCore') {
        if (hasBoulder) {
          sim.powers.dropBoulder(g.x - 10);
        } else {
          sim.powers.gust(g.x - 50, g.y + 10, g.x + 210, g.y - 120);
        }
        lastActAt = now;
        continue;
      }
      if (g.trap.kind === 'snowballRide' && g.trap.progress >= (route ? 0.32 : 0.42)) {
        // Tangential forward Gust bailout off the Growing Snowball ride!
        sim.powers.gust(g.x - 50, g.y + 15, g.x + 210, g.y - 105);
        lastActAt = now;
        continue;
      }
      if (g.trap.kind === 'chomperTug') {
        if (hasTether) {
          sim.powers.summonTether(g.x + 60, g.y - 180);
        } else {
          sim.powers.gust(g.x + 40, g.y, g.x - 190, g.y - 110);
        }
        lastActAt = now;
        continue;
      }
      if (g.trap.kind === 'geyserPlume' && g.trap.progress >= 0.45) {
        sim.powers.gust(g.x - 45, g.y + 10, g.x + 190, g.y - 95);
        lastActAt = now;
        continue;
      }
      if (g.trap.kind === 'vortexOrbit') {
        // Mid-spin forward Gust converts vortex capture straight into Dust Surf!
        sim.powers.gust(g.x - 45, g.y + 10, g.x + 195, g.y - 90);
        lastActAt = now;
        continue;
      }
      if (g.trap.kind === 'pendulumCling') {
        if (hasChrono && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          sim.powers.summonChrono(g.x, g.y - 20);
        } else {
          sim.powers.gust(g.x - 45, g.y + 10, g.x + 190, g.y - 105);
        }
        lastActAt = now;
        continue;
      }
    }

    // Cool or hop fresh LavaBomb puddles sitting directly ahead on Gary's trail.
    if (now - lastActAt >= 420) {
      const puddle = sim
        .hazardsOf(LavaBomb)
        .find((b) => b.phase === 'puddle' && b.puddleX > g.x - 10 && b.puddleX < g.x + 120);
      if (puddle) {
        sim.powers.gust(g.x - 40, g.y + 20, g.x + 180, g.y - 140);
        lastActAt = now;
        continue;
      }
    }

    // Emergency Quicksand scoop if Gary is sinking deep and the pit isn't solidified under him.
    if (g.inQuicksand && g.quicksandSink >= 0.32 && now - lastActAt >= 420) {
      const pit = sim.hazardsOf(QuicksandPit).find((p) => p.contains(g.x, g.y + 10));
      if (pit && (!pit.solidSpan || g.x < pit.solidSpan.x1 || g.x > pit.solidSpan.x2)) {
        if (hasChrono && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          sim.powers.summonChrono(Math.min(pit.def.x2 - 40, g.x + 85), pit.def.surfaceY - 8);
        } else {
          sim.powers.gust(g.x - 40, g.y + 20, g.x + 195, g.y - 155);
        }
        lastActAt = now;
        continue;
      }
    }

    // Emergency Solar Prism dodge if Gary is actively sizzling inside a laser beam.
    if (g.inSolarBeam && now - lastActAt >= 180) {
      sim.powers.gust(g.x - 40, g.y + 15, g.x + 195, g.y - 125);
      lastActAt = now;
      continue;
    }

    // Kinetic-Bank any Chrono-frozen projectile or frozen Sun-Dial Pendulum uphill for a Time Bomb!
    if (hasChrono && now - lastActAt >= 360) {
      const frozenPend = sim.hazardsOf(SunPendulum).find((p) => p.frozen && p.bankHits === 0);
      if (frozenPend) {
        sim.powers.gust(frozenPend.bobX - 45, frozenPend.bobY + 10, frozenPend.bobX + 180, frozenPend.bobY - 90);
        lastActAt = now;
        continue;
      }
      const activeChrono = sim.powers.chronos.find((c) => c.phase === 'active' && c.frozen.size > 0);
      if (activeChrono) {
        let bankedTarget: Matter.Body | null = null;
        for (const st of activeChrono.frozen.values()) {
          if (st.bankedHits === 0) {
            bankedTarget = st.body;
            break;
          }
        }
        if (bankedTarget) {
          sim.powers.gust(
            bankedTarget.position.x - 40,
            bankedTarget.position.y + 10,
            bankedTarget.position.x + 190,
            bankedTarget.position.y - 110,
          );
          lastActAt = now;
          continue;
        }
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
          const gap = Math.min(100, Math.max(48, Math.abs(goat.x - g.x) * 0.5));
          const wx = g.x + toward * gap;
          const groundY = sim.terrain.heightAt(wx);
          if (hasEarth && !walled.has(goat.id) && Math.abs(groundY - g.feetY) < 180) {
            sim.powers.raiseEarth(wx, groundY - 120);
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
          hive.x - g.x > 255 &&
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
        if (hasBoulder && g.grounded(now) && ch.x - g.x > 115 && !walled.has(ch.id)) {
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
        const onHoistedSizzleBridge =
          Boolean(sim.sizzle) &&
          sim.sizzle!.counterweight.bridgeRaise > 0.7 &&
          g.x >= sizzle.counterweight.bridgeX1 - 30 &&
          g.x <= sizzle.counterweight.bridgeX2 - 20;
        if ((spannedByIntactBridge && g.x < pit.def.x1 + 10) || onHoistedSizzleBridge) break;
        if (hasTether && g.x >= pit.def.x1 - 75 && g.x <= pit.def.x2 + 10 && !sim.powers.tethers.some((t) => t.phase !== 'dissolve')) {
          sim.powers.summonTether(Math.min(pit.def.x2 + 30, g.x + 115), pit.def.surfaceY - 205);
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
      case 'blowhole': {
        const bh = lock as VolcanicBlowhole;
        if ((bh.phase === 'rumble' || bh.phase === 'erupt') && Math.abs(bh.x - g.x) < 110) {
          // Gust Gary cleanly through the safe outer plume / over the magma core!
          sim.powers.gust(g.x - 45, g.y + 15, g.x + 195, g.y - 125);
          act();
        }
        break;
      }
      case 'geyser': {
        const geyser = lock as HotSpringGeyser;
        if (route || geyser.phase === 'idle') break;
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
      case 'fallingTree': {
        const tree = lock as FallingTree;
        if (tree.state === 'groaning') {
          if (walled.has(tree.id)) break;
          if (hasEarth && tree.fallDir > 0 && g.x > tree.x - 180) {
            // Prop the falling tree safely with an Earth pillar so it forms a sheltered ramp!
            const px = tree.x + 95;
            sim.powers.raiseEarth(px, sim.terrain.heightAt(px) - 135);
            walled.add(tree.id);
            act();
          } else if (tree.fallDir > 0 && g.x > tree.x + 15) {
            // Only flip downhill when Gary is already past the stump on the uphill side.
            sim.powers.gust(tree.x + 55, tree.baseY - 90, tree.x - 170, tree.baseY - 90);
            walled.add(tree.id);
            act();
          }
        }
        break;
      }
      case 'snowballPatch': {
        const patch = lock as SnowballPatch;
        if (patch.state === 'riding' && patch.growth >= 0.4) {
          sim.powers.gust(g.x - 50, g.y + 15, g.x + 210, g.y - 105);
          act();
        }
        break;
      }
      case 'avalanche': {
        const av = lock as Avalanche;
        if (av.state === 'flowing') {
          if (g.x < av.frontX + 120) {
            if (hasEarth && !sim.powers.pillars.some((p) => p.phase !== 'sink' && Math.abs(p.x - g.x) < 110)) {
              const px = Math.max(av.frontX + 18, g.x - 42);
              sim.powers.raiseEarth(px, sim.terrain.heightAt(px) - 135);
              act();
            } else {
              sim.powers.gust(g.x - 50, g.y + 10, g.x + 210, g.y - 80);
              act();
            }
          }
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
      case 'quicksand': {
        const pit = lock as QuicksandPit;
        const bridgedByObelisk =
          Boolean(sim.mirage) &&
          sim.mirage!.obelisk.state === 'bridged' &&
          pit.def.x1 <= mirage.obelisk.bridgeX2 &&
          pit.def.x2 >= mirage.obelisk.bridgeX1;
        if (bridgedByObelisk) break;
        const coveredHere = Boolean(pit.solidSpan && g.x + 40 >= pit.solidSpan.x1 && g.x + 40 <= pit.solidSpan.x2);
        if (coveredHere) break;
        if (hasChrono && g.x >= pit.def.x1 - 75 && g.x <= pit.def.x2 + 10) {
          sim.powers.summonChrono(Math.min(pit.def.x2 - 40, g.x + 85), pit.def.surfaceY - 8);
          act();
        } else if (hasNimbus && g.x >= pit.def.x1 - 45 && g.x <= pit.def.x2 - 10) {
          sim.powers.summonNimbus(Math.max(pit.def.x1 + 30, Math.min(pit.def.x2 - 30, g.x + 42)), pit.def.surfaceY - 6);
          act();
        } else if (g.inQuicksand) {
          sim.powers.gust(g.x - 45, g.y + 25, g.x + 190, g.y - 135);
          act();
        }
        break;
      }
      case 'rubberStamp': {
        const rs = lock as CosmicRubberStamp;
        if (rs.frozen || rs.state === 'jammed') break;
        if (sim.powers.has('earth') && (rs.state === 'telegraph' || rs.state === 'slam') && Math.abs(rs.x - g.x) < 170 && !sim.powers.pillars.some((p) => p.phase !== 'sink' && Math.abs(p.x - rs.x) < 40)) {
          sim.powers.raiseEarth(rs.x, rs.groundY - 125);
          act();
        } else if (sim.powers.has('nimbus') && rs.state === 'telegraph' && Math.abs(rs.x - g.x) < 170 && !sim.powers.nimbuses.some((n) => n.phase !== 'dissolve' && Math.abs(n.x - rs.x) < 55)) {
          sim.powers.summonNimbus(rs.x, rs.groundY - 22);
          act();
        } else if (sim.powers.has('chrono') && (rs.state === 'telegraph' || rs.state === 'slam') && Math.abs(rs.x - g.x) < 180) {
          sim.powers.summonChrono(rs.x, rs.bottomY - 22);
          act();
        } else if ((rs.state === 'telegraph' || rs.state === 'slam') && Math.abs(rs.x - g.x) < 115) {
          sim.powers.gust(g.x - 45, g.y + 15, g.x + 170, g.y - 85);
          act();
        }
        break;
      }
      case 'soulTube': {
        const st = lock as PneumaticSoulTube;
        if (st.plugged || st.frozen) break;
        if (st.route === 'reject' && Math.abs(st.intake.x - g.x) < 220) {
          if (sim.powers.has('boulder') && !walled.has(st.id) && Math.abs(st.diverter.x - g.x) > 100) {
            sim.powers.dropBoulder(st.diverter.x);
            walled.add(st.id);
            act();
          } else {
            sim.powers.gust(st.diverter.x - 40, st.diverter.y, st.diverter.x + 110, st.diverter.y - 30);
            act();
          }
        } else if (st.state === 'clinging' && st.route === 'reject') {
          sim.powers.gust(g.x - 45, g.y + 15, g.x + 195, g.y - 95);
          act();
        }
        break;
      }
      case 'hallMonitor': {
        const hm = lock as WingedHallMonitor;
        if (hm.state === 'dazed' || hm.frozen) break;
        if (Math.abs(hm.y - g.y) > 130) break;
        if (sim.powers.has('boulder') && Math.abs(hm.x - g.x) < 220 && hm.x > g.x + 115 && !walled.has(hm.id)) {
          sim.powers.dropBoulder(hm.x);
          walled.add(hm.id);
          act();
        } else if (sim.powers.has('earth') && hm.state === 'whistle' && Math.abs(hm.x - g.x) < 150) {
          const px = (g.x + hm.x) * 0.5;
          sim.powers.raiseEarth(px, sim.terrain.heightAt(px) - 125);
          act();
        } else if (sim.powers.has('chrono') && hm.state === 'whistle' && Math.abs(hm.x - g.x) < 160 && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          sim.powers.summonChrono(hm.x, hm.y);
          act();
        } else if (Math.abs(hm.x - g.x) < 155) {
          // Vault Gary cleanly over the Hall Monitor (often scoring a Halo Hop!).
          sim.powers.gust(g.x - 45, g.y + 12, g.x + 175, g.y - 88);
          act();
        }
        break;
      }
      case 'starlightDome': {
        const dome = lock as StarlightDome;
        if (dome.garyInside && g.body.velocity.x < 3.6) {
          sim.powers.gust(g.x - 45, g.y + 10, g.x + 165, g.y - 25);
          act();
        }
        break;
      }
      case 'sunFlare': {
        const sf = lock as NervousSunFlare;
        if (sf.frozen || sf.phase === 'dormant') break;
        const flarePillar = sim.powers.pillars.find((p) => p.phase !== 'sink' && Math.abs(p.x - sf.x) < 48);
        if (flarePillar && g.x < flarePillar.x && g.x > flarePillar.x - 85) {
          sim.powers.gust(g.x - 35, g.y + 25, g.x + 180, g.y - 140);
          act();
        } else if (sf.shieldedByEarth) {
          break;
        } else if (sim.powers.has('chrono') && Math.abs(sf.x - g.x) < 165 && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          sim.powers.summonChrono(sf.x, sf.groundY - 55);
          act();
        } else if (Math.abs(sf.x - g.x) < 120) {
          sim.powers.gust(g.x - 40, g.y + 15, g.x + 185, g.y - 95);
          act();
        }
        break;
      }
      case 'sunPendulum': {
        const pend = lock as SunPendulum;
        if (pend.frozen) break;
        const dist = Math.hypot(pend.bobX - g.x, pend.bobY - g.y);
        if (now < pend.stalledUntil) {
          // While the pendulum is stalled, surge Gary briskly past its reach!
          if (g.grounded(now) && g.x < pend.def.pivotX + 80 && g.body.velocity.x < 3.6) {
            sim.powers.gust(g.x - 40, g.y + 8, g.x + 210, g.y - 45);
            act();
          }
          break;
        }
        const chronoCoversPend = sim.powers.chronos.some(
          (c) => c.phase !== 'dissolve' && Math.hypot(c.x - pend.bobX, c.y - pend.bobY) <= c.radius + 30,
        );
        if (hasChrono && dist < 240 && !chronoCoversPend) {
          sim.powers.summonChrono(pend.bobX, pend.bobY);
          act();
        } else if (dist < 260 && g.x < pend.def.pivotX + 90) {
          // Non-Chrono counterplay: stall the swinging bob directly with a strong Gust!
          sim.powers.gust(pend.bobX - 55, pend.bobY, pend.bobX + 195, pend.bobY - 30);
          act();
        }
        break;
      }
      case 'solarPrism': {
        const prism = lock as SolarPrism;
        if (prism.occludedByPower || prism.frozen) break;
        const alreadyShielded = sim.powers.pillars.some(
          (p) => p.phase !== 'sink' && p.x > g.x && p.x < prism.def.x + 20,
        );
        if (hasEarth && !alreadyShielded && prism.def.x > g.x + 40) {
          const px = Math.round(g.x + Math.min(95, (prism.def.x - g.x) * 0.45));
          sim.powers.raiseEarth(px, sim.terrain.heightAt(px) - 180);
          act();
        } else if (hasChrono && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          const beamFar = Math.hypot(prism.beamEndX - g.x, prism.beamEndY - g.y) > 95;
          if (beamFar) {
            sim.powers.summonChrono(prism.def.x, prism.def.y);
            act();
          } else {
            sim.powers.gust(g.x - 40, g.y + 15, g.x + 195, g.y - 125);
            act();
          }
        } else {
          sim.powers.gust(g.x - 40, g.y + 15, g.x + 195, g.y - 125);
          act();
        }
        break;
      }
      case 'dustDevil': {
        const devil = lock as DustDevil;
        if (devil.frozen) break;
        const dist = Math.abs(devil.x - g.x);
        if (hasChrono && dist < 170 && !sim.powers.chronos.some((c) => c.phase !== 'dissolve')) {
          sim.powers.summonChrono(devil.x, devil.y - 48);
          act();
        } else if (dist < 160) {
          // Gust Gary uphill to convert the Dust Devil into a controlled Dust Surf skip!
          sim.powers.gust(g.x - 45, g.y + 10, g.x + 185, g.y - 75);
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
  r.casts = [...sim.casts.values()].reduce((a, b) => a + b, 0);
  r.gusts = sim.casts.get('gust') ?? 0;
  r.seconds = Number((sim.now / 1000).toFixed(2));
  r.uniqueNoticed = noticedIds.size;
  r.noticeStationarySec = Number(((noticeStationaryTicks * TICK_MS) / 1000).toFixed(2));
  r.longestStallSec = Number(((maxStallTicks * TICK_MS) / 1000).toFixed(2));
  r.longestStallX = maxStallX;
  return r;
}

const firstSeed = args.includes('--canonical') ? buildLevel(levelId).sprint?.seed ?? 1 : 1;
const results = [...Array(runs)].map((_, i) => play(firstSeed + i));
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
  `[${levelId}${mode === 'sprint' ? ' sprint' : ''}${fixedLift ? ' fixed lift ' + fixedLift : route ? ' route' : momentum ? ' momentum' : ''} · ${loadout.join('+')}] ${runs} runs, ${reactionMs} ms reactions, boulders answered with ${boulderPlan === 'wall' ? 'walls' : boulderPlan === 'wind' ? 'wind' : `rocks from the sky (${((rockTicks * TICK_MS) / 1000).toFixed(2)} s to land)`}`,
);
console.log(`  reached the sun: ${won.length}/${runs}` + (won.length ? `, median ${won.map((r) => r.seconds).sort((a, b) => a - b)[Math.floor(won.length / 2)]} s` : ''));
console.log(`  deaths per run: ${(sum((r) => Object.values(r.deaths).reduce((a, n) => a + (n ?? 0), 0)) / runs).toFixed(1)}`);
console.log(`  where he dies (per run): ${fmt(where)}`);
console.log(`  how he dies (per run): ${fmt(deaths)}`);
console.log(`  shrines per run: ${(sum((r) => r.shrines) / runs).toFixed(1)}   powers refused (no Faith) per run: ${(sum((r) => r.denied) / runs).toFixed(1)}`);
if (report) {
  for (const r of results) {
    console.log(`  [baseline] seed ${r.seed}: casts=${r.casts} gusts=${r.gusts} travel=${r.travel} shouts=${r.shouts} launches=${r.launches.join(',') || '-'}`);
  }
  const avgNotices = (sum((r) => r.noticesTotal) / runs).toFixed(1);
  const avgUnique = (sum((r) => r.uniqueNoticed) / runs).toFixed(1);
  const avgRepeats = (sum((r) => r.repeatNotices) / runs).toFixed(1);
  const avgStat = (sum((r) => r.noticeStationarySec) / runs).toFixed(2);
  const worstStall = results.reduce((a, b) => (b.longestStallSec > a.longestStallSec ? b : a), results[0]);
  console.log(
    `  [report] notices/run: ${avgNotices} (unique ${avgUnique}, repeat ${avgRepeats}) | stationary-in-notice: ${avgStat}s | worst stall: ${worstStall.longestStallSec}s @ x=${worstStall.longestStallX} (${zoneOf(new Sim({ levelId, seed: 1 }), worstStall.longestStallX)})`,
  );
  for (const r of results) {
    const deathTotal = Object.values(r.deaths).reduce((a, n) => a + (n ?? 0), 0);
    const repByKind = Object.entries(r.repeatsByKind)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k}:${n}`)
      .join(',');
    console.log(
      `    seed ${r.seed}: ${r.won ? 'WIN' : 'TIMEOUT'} ${r.seconds}s | deaths=${deathTotal} | notices=${r.noticesTotal} (uniq=${r.uniqueNoticed}, rep=${r.repeatNotices}${repByKind ? ` [${repByKind}]` : ''}) | statNotice=${r.noticeStationarySec}s | maxStall=${r.longestStallSec}s@x=${r.longestStallX}`,
    );
  }
}

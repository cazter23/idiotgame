import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import Matter from 'matter-js';
import { DOUBLE_BOOKING, ENERGY, GARY, POWERS, SKILL, TICK_MS } from '../src/sim/config';
import { registerMountainDirector } from '../src/sim/mountains';
import { GrowingSnowball } from '../src/sim/hazards/snowball';
import {
  evaluateDoubleBookingWinner,
  findSafeWarpX,
  resolveDoubleBookingGoalX,
  type DoubleBookingConfig,
} from '../src/sim/double-booking';
import { resort } from '../src/sim/levels/resort';
import { Sim } from '../src/sim/sim';
import type { PowerKind } from '../src/sim/powers';
import { applyClutchBonus, awardSynergy, stepNimbusInteractions } from '../src/sim/synergies';
import { RollingBoulder } from '../src/sim/hazards/boulder';
import { Bear } from '../src/sim/hazards/bear';
import { LavaPit } from '../src/sim/hazards/lava-pit';
import { CrumbleBridge } from '../src/sim/hazards/crumble-bridge';
import { ChomperPlant } from '../src/sim/hazards/chomper';
import { Avalanche } from '../src/sim/hazards/avalanche';
import { HotSpringGeyser } from '../src/sim/hazards/geyser';
import { blunder } from '../src/sim/levels/mt-blunder';
import { HapticsController } from '../src/ui/haptics';
import { BESTS_KEY, RunSummary } from '../src/ui/run-summary';
import { doubleBookingReportHtml } from '../src/ui/run-summary/coop-report';
import { FakeElement, installFakeDom } from './fake-dom';
import { makeTestLevel } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

function ticks(sim: Sim, n: number) {
  const events = [];
  for (let i = 0; i < n; i++) {
    sim.tick();
    events.push(...sim.drainEvents());
  }
  return events;
}

function makeDbSim(
  config: Partial<DoubleBookingConfig> = {},
  levelOverrides: Parameters<typeof makeTestLevel>[0] = {},
  loadout: readonly PowerKind[] = ['gust', 'earth', 'boulder'],
) {
  return new Sim({
    level: makeTestLevel({
      surface: [
        { x: -200, y: 1200 },
        { x: -200, y: 1800 },
        { x: 3000, y: 1800 },
        { x: 3000, y: 1200 },
      ],
      summitX: 2600,
      ...levelOverrides,
    }),
    seed: 101,
    startX: 240,
    loadout,
    doubleBooking: { shiftLength: 'full', ...config },
  });
}

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  return found;
}

test('1. Dual Gary spawning, non-collision, and independent uphill climbing on z = 0', () => {
  const sim = makeDbSim();
  assert.equal(sim.isLocalMp, true);
  assert.ok(sim.doubleBooking);
  assert.ok(sim.gary2);
  assert.equal(sim.garys.length, 2);
  assert.equal(sim.garyForSlot(1), sim.gary);
  assert.equal(sim.garyForSlot(2), sim.gary2);
  assert.equal(sim.slotForGary(sim.gary), 1);
  assert.equal(sim.slotForGary(sim.gary2), 2);

  // Negative collision group lets both Garys pass through each other smoothly.
  assert.ok((sim.gary.body.collisionFilter.group ?? 0) < 0);
  assert.equal(sim.gary.body.collisionFilter.group, sim.gary2.body.collisionFilter.group);

  const startX1 = sim.gary.x;
  const startX2 = sim.gary2.x;
  ticks(sim, 160);
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.gary2.alive, true);
  assert.ok(sim.gary.x > startX1 + 60, 'Gary 1 should walk uphill cleanly without snagging');
  assert.ok(sim.gary2.x > startX2 + 60, 'Gary 2 should walk uphill cleanly without snagging');

  // Overlap both Garys at the exact same coordinates and verify they neither jam nor launch each other.
  Matter.Body.setPosition(sim.gary2.body, { x: sim.gary.x, y: sim.gary.y });
  Matter.Body.setVelocity(sim.gary2.body, { x: sim.gary.body.velocity.x, y: 0 });
  ticks(sim, 30);
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.gary2.alive, true);
  assert.ok(Math.abs(sim.gary.body.velocity.y) < 3, 'overlapping Garys must not explode vertically');
  assert.ok(Math.abs(sim.gary2.body.velocity.y) < 3, 'overlapping Gary 2 must not explode vertically');
});

test('2. Separate Faith bars, independent regen, and per-actor construct caps', () => {
  const sim = makeDbSim({}, {}, ['gust', 'earth', 'nimbus']);
  assert.equal(sim.powers.splitFaith, true);
  assert.equal(sim.powers.energyFor(1), ENERGY.max);
  assert.equal(sim.powers.energyFor(2), ENERGY.max);

  // P1 raises an Earth Pillar -> only P1 Faith drops; P2 stays full.
  const yGround = sim.terrain.heightAt(420);
  sim.powers.cast('earth', { kind: 'spot', x: 420, y: yGround - 90 }, 1);
  assert.ok(sim.powers.energyFor(1) < ENERGY.max, 'P1 Faith should decrease after P1 cast');
  assert.equal(sim.powers.energyFor(2), ENERGY.max, 'P2 Faith must be unaffected by P1 cast');
  assert.equal(sim.doubleBooking!.stats[1].casts, 1);
  assert.equal(sim.doubleBooking!.stats[2].casts, 0);

  // P1 fills up to maxActive pillars, then P2 casts pillars without sinking P1's active pillars.
  const maxP = POWERS.earth.maxActive;
  for (let i = 1; i < maxP; i++) {
    sim.powers.setEnergyFor(1, ENERGY.max);
    const x = 420 + i * 70;
    sim.powers.cast('earth', { kind: 'spot', x, y: sim.terrain.heightAt(x) - 90 }, 1);
  }
  const p1ActiveBefore = sim.powers.pillars.filter((p) => p.actor === 1 && p.phase !== 'sink').length;
  assert.equal(p1ActiveBefore, maxP);

  sim.powers.setEnergyFor(2, ENERGY.max);
  const p2X = 760;
  sim.powers.cast('earth', { kind: 'spot', x: p2X, y: sim.terrain.heightAt(p2X) - 90 }, 2);
  const p1ActiveAfter = sim.powers.pillars.filter((p) => p.actor === 1 && p.phase !== 'sink').length;
  const p2ActiveAfter = sim.powers.pillars.filter((p) => p.actor === 2 && p.phase !== 'sink').length;
  assert.equal(p1ActiveAfter, maxP, 'P2 raising a pillar must not sink P1 active pillars');
  assert.equal(p2ActiveAfter, 1, 'P2 pillar should be active alongside P1 pillars');

  // Same per-actor cap check for Nimbus & Chrono.
  sim.powers.setEnergyFor(1, ENERGY.max);
  sim.powers.setEnergyFor(2, ENERGY.max);
  sim.powers.cast('nimbus', { kind: 'spot', x: 460, y: yGround - 120 }, 1);
  sim.powers.cast('nimbus', { kind: 'spot', x: 560, y: yGround - 120 }, 2);
  assert.equal(sim.powers.nimbuses.filter((n) => n.actor === 1 && n.phase !== 'dissolve').length, 1);
  assert.equal(sim.powers.nimbuses.filter((n) => n.actor === 2 && n.phase !== 'dissolve').length, 1);

  const chronoSim = makeDbSim({}, {}, ['gust', 'chrono', 'boulder']);
  chronoSim.powers.cast('chrono', { kind: 'spot', x: 440, y: yGround - 80 }, 1);
  chronoSim.powers.cast('chrono', { kind: 'spot', x: 560, y: yGround - 80 }, 2);
  assert.equal(chronoSim.powers.chronos.filter((c) => c.actor === 1 && c.phase !== 'dissolve').length, 1);
  assert.equal(chronoSim.powers.chronos.filter((c) => c.actor === 2 && c.phase !== 'dissolve').length, 1);

  // Independent regeneration: drain P1 and verify both pools tick independently.
  sim.powers.setEnergyFor(1, 20);
  sim.powers.setEnergyFor(2, 50);
  ticks(sim, 30);
  assert.ok(sim.powers.energyFor(1) > 20, 'P1 Faith should regenerate');
  assert.ok(sim.powers.energyFor(2) > 50, 'P2 Faith should regenerate independently');
  assert.ok(sim.powers.energyFor(2) > sim.powers.energyFor(1), 'pools stay independent while regenerating');
});

test('3. Cross-Gary powers, Sabotage Kills, and Friendly Fire attribution', () => {
  // 3a) P2 drops a Sky Boulder directly onto P1's Gary -> Sabotage Kill credited to P2!
  const sim = makeDbSim();
  ticks(sim, 10);
  const g1 = sim.gary;
  const g2 = sim.gary2!;
  // Move Gary 2 safely out of the drop zone.
  Matter.Body.setPosition(g2.body, { x: g1.x + 260, y: sim.terrain.heightAt(g1.x + 260) - GARY.radius });
  sim.powers.cast('boulder', { kind: 'spot', x: g1.x + 6, y: g1.y - 120 }, 2);
  const evs = ticks(sim, 90);
  const death = evs.find((e) => e.type === 'death' && e.victimSlot === 1);
  assert.ok(death && death.type === 'death', 'P2 boulder should be able to flatten P1 Gary');
  assert.equal(death.sabotageBy, 2, 'death event must attribute sabotage to P2');
  assert.ok(death.cause.includes('Sabotaged by P2!'), `expected sabotage suffix, got: ${death.cause}`);
  assert.ok(evs.some((e) => e.type === 'doubleBookingSabotage' && e.attacker === 2 && e.victim === 1));
  assert.equal(sim.doubleBooking!.stats[2].sabotageKills, 1);
  assert.equal(sim.doubleBooking!.stats[1].friendlyFireDeaths, 0);
  assert.equal(sim.doubleBooking!.stats[1].deaths, 1);

  // 3b) P2 gusts P1's Gary -> physically pushes Gary 1.
  const gustSim = makeDbSim();
  ticks(gustSim, 10);
  const vxBefore = gustSim.gary.body.velocity.x;
  gustSim.powers.cast(
    'gust',
    { kind: 'drag', x0: gustSim.gary.x, y0: gustSim.gary.y, x1: gustSim.gary.x - 180, y1: gustSim.gary.y - 40 },
    2,
  );
  assert.ok(gustSim.gary.body.velocity.x < vxBefore - 2, 'P2 gust must physically shove Gary 1');

  // 3c) P1 kills their own Gary -> Friendly Fire, NOT Sabotage Kill.
  const ffSim = makeDbSim();
  ticks(ffSim, 10);
  Matter.Body.setPosition(ffSim.gary2!.body, {
    x: ffSim.gary.x + 260,
    y: ffSim.terrain.heightAt(ffSim.gary.x + 260) - GARY.radius,
  });
  ffSim.powers.cast('boulder', { kind: 'spot', x: ffSim.gary.x + 6, y: ffSim.gary.y - 120 }, 1);
  const ffEvs = ticks(ffSim, 90);
  const ffDeath = ffEvs.find((e) => e.type === 'death' && e.victimSlot === 1);
  assert.ok(ffDeath && ffDeath.type === 'death');
  assert.equal(ffDeath.sabotageBy, undefined);
  assert.equal(ffDeath.friendlyFireBy, 1);
  assert.ok(ffDeath.cause.includes('Friendly fire — P1.'));
  assert.equal(ffSim.doubleBooking!.stats[1].friendlyFireDeaths, 1);
  assert.equal(ffSim.doubleBooking!.stats[2].sabotageKills, 0);
});

test('4. Hazard fairness on Gary 2: zone hazards (pond, chasm, lava, quicksand) and collision hazards (bear, boulder)', () => {
  // 4a) Pond kills Gary 2 while Gary 1 stays safe uphill.
  const pondSim = makeDbSim({}, {
    ponds: [{ x1: 420, x2: 560, surfaceY: 360, bottomY: 450 }],
    surface: [
      { x: 0, y: 360 },
      { x: 420, y: 360 },
      { x: 490, y: 450 },
      { x: 560, y: 360 },
      { x: 2400, y: 360 },
    ],
  });
  Matter.Body.setPosition(pondSim.gary.body, { x: 760, y: 360 - GARY.radius });
  Matter.Body.setPosition(pondSim.gary2!.body, { x: 400, y: 360 - GARY.radius });
  const pondEvs = ticks(pondSim, 420);
  assert.ok(
    pondEvs.some((e) => e.type === 'death' && e.victimSlot === 2 && e.kind === 'drowned'),
    'Gary 2 must drown in ponds just like Gary 1',
  );
  assert.equal(pondSim.doubleBooking!.stats[1].deaths, 0);

  // 4b) Chasm spikes kill Gary 2.
  const chasmSim = makeDbSim({}, {
    chasms: [{ x1: 460, x2: 580, topY: 360, floorY: 520 }],
    surface: [
      { x: 0, y: 360 },
      { x: 460, y: 360 },
      { x: 465, y: 520 },
      { x: 575, y: 520 },
      { x: 580, y: 360 },
      { x: 2400, y: 360 },
    ],
  });
  Matter.Body.setPosition(chasmSim.gary.body, { x: 780, y: 360 - GARY.radius });
  Matter.Body.setPosition(chasmSim.gary2!.body, { x: 520, y: 440 });
  const chasmEvs = ticks(chasmSim, 90);
  assert.ok(
    chasmEvs.some((e) => e.type === 'death' && e.victimSlot === 2 && e.kind === 'spiked'),
    'Gary 2 must be killed by chasm spikes',
  );

  // 4c) Lava pit kills Gary 2.
  const lavaSim = makeDbSim({}, {
    lavaPits: [{ x1: 440, x2: 580, surfaceY: 365, bottomY: 430 }],
    surface: [
      { x: 0, y: 360 },
      { x: 440, y: 360 },
      { x: 460, y: 430 },
      { x: 560, y: 430 },
      { x: 580, y: 360 },
      { x: 2400, y: 360 },
    ],
  });
  Matter.Body.setPosition(lavaSim.gary.body, { x: 760, y: 360 - GARY.radius });
  Matter.Body.setPosition(lavaSim.gary2!.body, { x: 500, y: 360 });
  const lavaEvs = ticks(lavaSim, 60);
  assert.ok(
    lavaEvs.some((e) => e.type === 'death' && e.victimSlot === 2 && e.kind === 'toasted'),
    'Gary 2 must be toasted by lava pits',
  );

  // 4d) Quicksand sinks and kills Gary 2.
  const qsSim = makeDbSim({}, {
    quicksands: [{ x1: 440, x2: 600, surfaceY: 360, bottomY: 440 }],
    surface: [
      { x: 0, y: 360 },
      { x: 440, y: 360 },
      { x: 460, y: 440 },
      { x: 580, y: 440 },
      { x: 600, y: 360 },
      { x: 2400, y: 360 },
    ],
  });
  Matter.Body.setPosition(qsSim.gary.body, { x: 780, y: 360 - GARY.radius });
  Matter.Body.setPosition(qsSim.gary2!.body, { x: 520, y: 360 - GARY.radius + 8 });
  const qsEvs = ticks(qsSim, 320);
  assert.ok(
    qsEvs.some((e) => e.type === 'death' && e.victimSlot === 2 && e.kind === 'quicksunk'),
    'Gary 2 must sink in quicksand pits',
  );

  // 4e) Bear collision mauls Gary 2.
  const bearSim = makeDbSim({}, {
    bears: [{ minX: 480, maxX: 560, y: 1778, facing: -1 }],
  });
  Matter.Body.setPosition(bearSim.gary.body, { x: 780, y: bearSim.terrain.heightAt(780) - GARY.radius });
  Matter.Body.setPosition(bearSim.gary2!.body, { x: 450, y: bearSim.terrain.heightAt(450) - GARY.radius });
  const bearEvs = ticks(bearSim, 240);
  assert.ok(
    bearEvs.some((e) => e.type === 'death' && e.victimSlot === 2 && e.kind === 'mauled'),
    'Bear must maul Gary 2 on contact',
  );

  // 4f) Natural rolling boulder flattens Gary 2.
  const bSim = makeDbSim({}, {
    boulderZones: [{ fromX: 300, toX: 900, spawn: { x: 640, y: 1770 }, minGapMs: 500, maxGapMs: 600, firstDelayMs: 50, rollSpeed: 8 }],
  });
  Matter.Body.setPosition(bSim.gary.body, { x: 960, y: bSim.terrain.heightAt(960) - GARY.radius });
  Matter.Body.setPosition(bSim.gary2!.body, { x: 460, y: bSim.terrain.heightAt(460) - GARY.radius });
  const bEvs = ticks(bSim, 200);
  assert.ok(
    bEvs.some((e) => e.type === 'death' && e.victimSlot === 2 && e.kind === 'flattened'),
    'Rolling boulder must flatten Gary 2',
  );
});

test('5. Independent respawn: killing Gary 2 never freezes, kills, or teleports Gary 1', () => {
  const sim = makeDbSim();
  ticks(sim, 15);
  const g1 = sim.gary;
  const g2 = sim.gary2!;
  Matter.Body.setPosition(g1.body, { x: 620, y: sim.terrain.heightAt(620) - GARY.radius });
  const g1StartX = g1.x;

  sim.killGary('Test death for P2', 'splat', g2);
  ticks(sim, 1);
  assert.equal(g2.alive, false);
  assert.ok(sim.ragdoll2 !== null, 'Gary 2 should spawn an independent ragdoll2');
  assert.equal(sim.ragdoll, null, 'Gary 1 must not ragdoll when Gary 2 dies');
  assert.equal(g1.alive, true);

  // Step through Gary 2's full respawn timer while verifying Gary 1 keeps climbing smoothly.
  const evs = ticks(sim, Math.ceil((GARY.respawnMs + 300) / TICK_MS));
  assert.equal(g1.alive, true);
  assert.ok(g1.x > g1StartX + 80, 'Gary 1 must keep walking uphill while Gary 2 ragdolls and respawns');
  assert.equal(g2.alive, true, 'Gary 2 should respawn independently');
  assert.equal(sim.ragdoll2, null, 'ragdoll2 should clear on respawn');
  assert.ok(evs.some((e) => e.type === 'respawn' && e.actor === 2));
});

test('6. Left-edge rubber-band warp after maxSeparationPx + warpGraceMs', () => {
  const sim = makeDbSim();
  const g1 = sim.gary;
  const g2 = sim.gary2!;
  ticks(sim, 10);

  // Put Gary 1 far ahead past maxSeparationPx so Gary 2 trails beyond the camera span.
  const leaderX = g2.x + DOUBLE_BOOKING.maxSeparationPx + 120;
  Matter.Body.setPosition(g1.body, { x: leaderX, y: sim.terrain.heightAt(leaderX) - GARY.radius });
  // Advance a couple of ticks (< warpGraceMs): should NOT insta-warp yet.
  const earlyEvs = ticks(sim, 5);
  assert.equal(
    earlyEvs.some((e) => e.type === 'doubleBookingWarp'),
    false,
    'trailing Gary must not insta-warp before warpGraceMs elapses',
  );

  // Advance past warpGraceMs -> Gary 2 warps forward with +1 death & +1 warp penalty.
  const oldX2 = g2.x;
  const warpTicks = Math.ceil((DOUBLE_BOOKING.warpGraceMs + 100) / TICK_MS);
  const warpEvs = ticks(sim, warpTicks);
  const warp = warpEvs.find((e) => e.type === 'doubleBookingWarp');
  assert.ok(warp && warp.type === 'doubleBookingWarp', 'should emit doubleBookingWarp event');
  assert.equal(warp.actor, 2);
  assert.ok(warp.toX > oldX2 + 200, 'warped Gary 2 should move significantly closer to the leader');
  assert.ok(g2.x >= warp.toX - 20, 'Gary 2 body should be placed at the safe warp destination');
  assert.equal(sim.doubleBooking!.stats[2].warps, 1);
  assert.equal(sim.doubleBooking!.stats[2].deaths, 1);
  assert.equal(sim.doubleBooking!.stats[1].warps, 0);
  assert.ok(g2.inRespawnProtection(sim.now), 'warped Gary should receive brief post-warp grace');
});

test('7. Win condition: Full Mountain, Quick Shift, and same-tick tie resolution', () => {
  // 7a) Full Mountain: P2 crossing summitX first wins immediately.
  const fullSim = makeDbSim({ shiftLength: 'full' });
  assert.equal(fullSim.doubleBooking!.goalX, fullSim.level.summitX);
  Matter.Body.setPosition(fullSim.gary2!.body, {
    x: fullSim.level.summitX + 5,
    y: fullSim.terrain.heightAt(fullSim.level.summitX) - GARY.radius,
  });
  const winEvs = ticks(fullSim, 2);
  assert.equal(fullSim.won, true);
  const res = fullSim.doubleBookingResult();
  assert.ok(res);
  assert.equal(res.winner, 2);
  assert.equal(res.tied, false);
  assert.ok(winEvs.some((e) => e.type === 'doubleBookingWin' && e.winner === 2 && !e.tied));

  // 7b) Quick Shift resolves shorter goalX using resolveDoubleBookingGoalX and wins on crossing it.
  const quickLevel = makeTestLevel({
    surface: [
      { x: -200, y: 1200 },
      { x: -200, y: 1800 },
      { x: 3400, y: 1800 },
      { x: 3400, y: 1200 },
    ],
    summitX: 3000,
    checkpoints: [
      { x: 800, label: 'CP 1' },
      { x: 1600, label: 'CP 2' },
      { x: 2400, label: 'CP 3' },
    ],
  });
  const quickGoal = resolveDoubleBookingGoalX(quickLevel, 'quick');
  assert.ok(quickGoal < quickLevel.summitX, 'Quick Shift goalX should be earlier than summitX');
  const quickSim = new Sim({
    level: quickLevel,
    seed: 101,
    startX: 240,
    doubleBooking: { shiftLength: 'quick' },
  });
  assert.equal(quickSim.doubleBooking!.goalX, quickGoal);
  Matter.Body.setPosition(quickSim.gary.body, {
    x: quickGoal + 4,
    y: quickSim.terrain.heightAt(quickGoal) - GARY.radius,
  });
  ticks(quickSim, 2);
  assert.equal(quickSim.won, true);
  assert.equal(quickSim.doubleBookingResult()!.winner, 1);

  // 7c) Same-tick tie resolution (pure helper + live sim).
  assert.deepEqual(evaluateDoubleBookingWinner(1010, 1005, 1000, true, true), { won: true, winner: 1, tied: false });
  assert.deepEqual(evaluateDoubleBookingWinner(1002, 1009, 1000, true, true), { won: true, winner: 2, tied: false });
  assert.deepEqual(evaluateDoubleBookingWinner(1005, 1005, 1000, true, true), { won: true, winner: null, tied: true });

  const tieSim = makeDbSim();
  const gx = tieSim.doubleBooking!.goalX + 8;
  const gy = tieSim.terrain.heightAt(gx) - GARY.radius;
  Matter.Body.setPosition(tieSim.gary.body, { x: gx, y: gy });
  Matter.Body.setPosition(tieSim.gary2!.body, { x: gx, y: gy });
  Matter.Body.setVelocity(tieSim.gary.body, { x: 0, y: 0 });
  Matter.Body.setVelocity(tieSim.gary2!.body, { x: 0, y: 0 });
  ticks(tieSim, 1);
  assert.equal(tieSim.won, true);
  assert.equal(tieSim.doubleBookingResult()!.tied, true);
  assert.equal(tieSim.doubleBookingResult()!.winner, null);
});

test('8. Lobby, Race Report, Haptics, and Solo isolation', async () => {
  const dom = installFakeDom();
  try {
    const { CoopLobby } = await import('../src/ui/coop-lobby');
    const host = new FakeElement('div');
    let launched: unknown = null;
    const lobby = new CoopLobby(host as unknown as HTMLElement, {
      isLevelUnlocked: () => true,
      onStart: (req) => {
        launched = req;
      },
      onBack: () => {},
      onCue: () => {},
    });
    const dbBtn = (lobby.root as unknown as FakeElement).findButtonByData('mpMode', 'doubleBooking');
    assert.ok(dbBtn, 'CoopLobby must expose a Double Booking mode card');
    dbBtn.click();
    assert.equal(lobby.getMode(), 'doubleBooking');
    assert.equal(lobby.startButton.textContent, 'Start Double Booking');

    const quickBtn = byText(lobby.root as unknown as FakeElement, 'button', 'Quick Shift (2 Checkpoints)');
    assert.ok(quickBtn, 'Double Booking lobby must expose Quick Shift length option');
    quickBtn.click();

    const req = lobby.getRequest();
    assert.equal(req.mode, 'doubleBooking');
    assert.deepEqual(req.doubleBooking, { shiftLength: 'quick' });

    lobby.startButton.click();
    assert.ok(launched);

    // Race report renders both columns, winner stamp, and never writes solo records.
    const dbSim = makeDbSim({ shiftLength: 'full' });
    dbSim.doubleBooking!.stats[1].sabotageKills = 2;
    dbSim.doubleBooking!.stats[2].warps = 1;
    dbSim.doubleBooking!.stats[2].deaths = 3;
    Matter.Body.setPosition(dbSim.gary.body, {
      x: dbSim.doubleBooking!.goalX + 10,
      y: dbSim.terrain.heightAt(dbSim.doubleBooking!.goalX) - GARY.radius,
    });
    ticks(dbSim, 1);

    const html = doubleBookingReportHtml(dbSim);
    assert.ok(html.includes('P1 WINS'), 'report should show P1 WINS stamp');
    assert.ok(html.includes('GOLD-BEANIE GARY'), 'report should include P1 column');
    assert.ok(html.includes('BLUE-BEANIE GARY'), 'report should include P2 column');
    assert.ok(html.includes('SABOTAGE CITATION'), 'report should include sabotage verdict stamp');
    assert.ok(html.includes('incl. 1 warp'), 'report should show warp penalty badge');
    assert.ok(html.includes('Solo records untouched'));

    const summaryEl = new FakeElement('div');
    const summary = new RunSummary(summaryEl as unknown as HTMLElement);
    summary.show(dbSim, true);
    assert.ok(summaryEl.innerHTML.includes('double-booking-report'));
    assert.equal(localStorage.getItem(BESTS_KEY), null, 'Double Booking must never write solo personal bests');

    // Haptics routes warp & sabotage events cleanly to respective pads.
    const played: Array<{ idx: number; strong: number }> = [];
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        getGamepads: () => [
          { index: 0, vibrationActuator: { playEffect: (_t: string, p: { strongMagnitude: number }) => { played.push({ idx: 0, strong: p.strongMagnitude }); } } },
          { index: 1, vibrationActuator: { playEffect: (_t: string, p: { strongMagnitude: number }) => { played.push({ idx: 1, strong: p.strongMagnitude }); } } },
        ],
      },
    });
    try {
      const haptics = new HapticsController();
      haptics.setCoopGamepads({ 1: 0, 2: 1 });
      haptics.onSimEvents([{ type: 'doubleBookingWarp', actor: 2, fromX: 100, fromY: 300, toX: 500, toY: 300 }]);
      assert.deepEqual(played.map((p) => p.idx), [1], 'warp rumble should target only the warped player pad');
      played.length = 0;
      haptics.onSimEvents([{ type: 'doubleBookingSabotage', attacker: 1, victim: 2, x: 400, y: 300, kind: 'flung' }]);
      assert.deepEqual(played.map((p) => p.idx).sort(), [0, 1], 'sabotage rumble should hit both attacker and victim pads');
    } finally {
      if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    }

    // Solo mode isolation: no gary2, single Faith pool, isLocalMp === false.
    const soloSim = new Sim({ level: makeTestLevel(), seed: 101, startX: 240 });
    assert.equal(soloSim.gary2, undefined);
    assert.equal(soloSim.garys.length, 1);
    assert.equal(soloSim.powers.splitFaith, false);
    assert.equal(soloSim.isLocalMp, false);
  } finally {
    dom.restore();
  }
});

test('9. Regression hardening: no stale-checkpoint double-warp, isolated peril saves, Gary 2 triggers while Gary 1 dead', () => {
  // 9a) Stale leaderCheckpoint far behind leader must not trap the warped racer in an immediate second warp death.
  const warpSim = makeDbSim();
  const g1 = warpSim.gary;
  const g2 = warpSim.gary2!;
  ticks(warpSim, 5);
  // Leader is at x = 1600, stale leaderCheckpoint is at x = 420 (still > maxSeparationPx behind 1600).
  warpSim.doubleBooking!.leaderCheckpoint = { x: 420, y: warpSim.terrain.heightAt(420) - GARY.radius - 4 };
  Matter.Body.setPosition(g2.body, { x: 260, y: warpSim.terrain.heightAt(260) - GARY.radius });
  Matter.Body.setPosition(g1.body, { x: 1600, y: warpSim.terrain.heightAt(1600) - GARY.radius });
  const evs = ticks(warpSim, Math.ceil((DOUBLE_BOOKING.warpGraceMs * 3 + 300) / TICK_MS));
  const warps = evs.filter((e) => e.type === 'doubleBookingWarp');
  assert.equal(warps.length, 1, 'stale leaderCheckpoint must not trigger back-to-back double warps');
  assert.ok(g1.x - g2.x < DOUBLE_BOOKING.maxSeparationPx, 'warped Gary 2 must land comfortably inside camera span');

  // 9b) Respawning when rival is far ahead must land inside camera span without an immediate warp penalty.
  const respSim = makeDbSim();
  ticks(respSim, 5);
  respSim.killGary('Test death', 'splat', respSim.gary2!);
  ticks(respSim, 1);
  Matter.Body.setPosition(respSim.gary.body, {
    x: 1550,
    y: respSim.terrain.heightAt(1550) - GARY.radius,
  });
  const respEvs = ticks(respSim, Math.ceil((GARY.respawnMs + DOUBLE_BOOKING.warpGraceMs + 300) / TICK_MS));
  assert.equal(respSim.gary2!.alive, true);
  assert.equal(
    respEvs.filter((e) => e.type === 'doubleBookingWarp').length,
    0,
    'respawning behind a distant leader must not immediately incur an extra warp death',
  );

  // 9c) P2 casting a power while P1 Gary is in peril must not steal P1's peril attribution.
  const perilSim = makeDbSim({}, {
    bears: [{ minX: 600, maxX: 660, y: 1778, facing: -1 }],
  });
  Matter.Body.setPosition(perilSim.gary.body, { x: 420, y: perilSim.terrain.heightAt(420) - GARY.radius });
  Matter.Body.setPosition(perilSim.gary2!.body, { x: 1050, y: perilSim.terrain.heightAt(1050) - GARY.radius });
  // Advance past spawn grace until Gary 1 notices the bear and stays in peril > SHRINES.minPerilMs.
  let noticed = false;
  for (let i = 0; i < 160; i++) {
    ticks(perilSim, 1);
    if (perilSim.gary.target !== null) {
      noticed = true;
      break;
    }
  }
  assert.equal(noticed, true, 'Gary 1 should notice the bear');
  ticks(perilSim, 20);
  // P1 spooks the bear with a gust, then P2 immediately casts a gust far away for Gary 2.
  const bearPt = perilSim.hazards[0].lurePoint();
  perilSim.powers.cast('gust', { kind: 'drag', x0: bearPt.x, y0: bearPt.y, x1: bearPt.x + 250, y1: bearPt.y }, 1);
  perilSim.powers.cast('gust', { kind: 'drag', x0: 1050, y0: 1770, x1: 1300, y1: 1770 }, 2);
  ticks(perilSim, 180);
  assert.ok(perilSim.doubleBooking!.stats[1].saves >= 1, 'P1 must keep shrine/save credit even if P2 casts during P1 peril');

  // 9d) Custom checkpoints still activate when Gary 1 is dead and Gary 2 crosses them.
  const cpSim = makeDbSim({}, {
    checkpoints: [{ x: 600, label: 'Mid Ridge' }],
  });
  cpSim.killGary('P1 down', 'splat', cpSim.gary);
  Matter.Body.setPosition(cpSim.gary2!.body, { x: 620, y: cpSim.terrain.heightAt(620) - GARY.radius });
  ticks(cpSim, 2);
  assert.equal(cpSim.reachedCheckpoints.has(0), true, 'Gary 2 must trigger custom checkpoints even while Gary 1 is dead');
});

test('Phase 2: Double Booking synergy actor routing, isolated economy, and per-slot Clutch Save', () => {
  // 1) P2-triggered Super Boing refunds P2's Faith bar, never P1's.
  const sim = makeDbSim({}, {}, ['gust', 'nimbus', 'boulder']);
  sim.powers.setEnergyFor(1, 80);
  sim.powers.setEnergyFor(2, 80);
  sim.powers.cast('nimbus', { kind: 'spot', x: 500, y: 1730 }, 2);
  const pad = sim.powers.nimbuses[0];
  assert.ok(pad);
  pad.phase = 'active';
  sim.powers.setEnergyFor(1, 40);
  sim.powers.setEnergyFor(2, 40);
  const rock = new RollingBoulder(sim, 500, 1710, 18, true, undefined, undefined, -1, 2);
  Matter.Body.setVelocity(rock.body, { x: 0, y: 6 });
  sim.addHazard(rock);
  const before1 = sim.powers.energyFor(1);
  const before2 = sim.powers.energyFor(2);
  const synCtx = (sim as unknown as { synCtx: Parameters<typeof stepNimbusInteractions>[0] }).synCtx;
  stepNimbusInteractions(synCtx, sim.now);
  assert.equal(sim.powers.energyFor(1), before1, 'P2 Super Boing must not refund P1 Faith');
  assert.ok(sim.powers.energyFor(2) > before2, 'P2 Super Boing must refund P2 Faith');

  // 2) Per-player shrine counts & devotion streaks isolate regen and reset only on the dying racer.
  const econSim = makeDbSim();
  econSim.doubleBooking!.shrineCounts[1] = 2;
  econSim.doubleBooking!.devotionStreaks[1] = 3;
  econSim.doubleBooking!.shrineCounts[2] = 0;
  econSim.doubleBooking!.devotionStreaks[2] = 0;
  econSim.powers.setEnergyFor(1, 20);
  econSim.powers.setEnergyFor(2, 20);
  ticks(econSim, 30);
  assert.ok(
    econSim.powers.energyFor(1) > econSim.powers.energyFor(2),
    'P1 shrine/devotion regen must outpace P2',
  );
  econSim.killGary('Test death', 'splat', econSim.gary);
  assert.equal(econSim.doubleBooking!.devotionStreaks[1], 0, 'dying P1 resets P1 devotion streak');
  econSim.doubleBooking!.devotionStreaks[2] = 2;
  econSim.killGary('Test death', 'splat', econSim.gary);
  assert.equal(econSim.doubleBooking!.devotionStreaks[2], 2, 'P1 death must not reset P2 devotion streak');

  // 3) P1 Clutch Save does not lock out P2 Clutch Save.
  const clutchSim = makeDbSim();
  const cCtx = (clutchSim as unknown as { synCtx: Parameters<typeof applyClutchBonus>[0] }).synCtx;
  assert.equal(applyClutchBonus(cCtx, clutchSim.now, 1, clutchSim.gary), true);
  assert.equal(applyClutchBonus(cCtx, clutchSim.now + 100, 1, clutchSim.gary), false, 'same slot still cools down');
  assert.equal(applyClutchBonus(cCtx, clutchSim.now + 100, 2, clutchSim.gary2!), true, 'rival slot must not be locked out');

  // 4) Direct awardSynergy with actor=2 credits P2 only.
  clutchSim.powers.setEnergyFor(1, 50);
  clutchSim.powers.setEnergyFor(2, 50);
  awardSynergy(cCtx, 'wreckingBall', 400, 1700, 15, 'Wrecking Ball', 0, 2);
  assert.equal(clutchSim.powers.energyFor(1), 50);
  assert.equal(clutchSim.powers.energyFor(2), 65);
});

test('Phase 2: Double Booking dual-Gary hazard interactions, warp grace, and Mt. Wipeout safe warp', () => {
  // 1) Wide LavaPit lurePoint tracks the dispatched Gary 2 cleanly.
  const lavaLevel = makeTestLevel({
    lavaPits: [{ x1: 600, x2: 1200, surfaceY: 1805, bottomY: 1860 }],
  });
  const lavaSim = new Sim({ level: lavaLevel, doubleBooking: { shiftLength: 'full' } });
  const pit = lavaSim.hazardsOf(LavaPit)[0];
  assert.ok(pit);
  Matter.Body.setPosition(lavaSim.gary.body, { x: 200, y: lavaSim.terrain.heightAt(200) - GARY.radius });
  Matter.Body.setPosition(lavaSim.gary2!.body, { x: 1000, y: lavaSim.terrain.heightAt(1000) - GARY.radius });
  ticks(lavaSim, Math.ceil((GARY.respawnGraceMs + 100) / TICK_MS));
  // Both Garys can independently fall into hazards without blocking each other.
  Matter.Body.setPosition(lavaSim.gary.body, { x: 200, y: lavaSim.terrain.heightAt(200) - GARY.radius });
  Matter.Body.setPosition(lavaSim.gary2!.body, { x: 900, y: 1810 });
  ticks(lavaSim, 2);
  assert.equal(lavaSim.gary2!.alive, false, 'Gary 2 should toast in lava independently');
  assert.equal(lavaSim.gary.alive, true, 'Gary 1 remains alive on solid ground');

  // 2) CrumbleBridge, Bear, Chomper, and Avalanche react cleanly to Gary 2 when Gary 1 is far away.
  const bridgeSim = makeDbSim({}, { crumbleBridges: [{ x1: 500, x2: 700, y: 1796 }] });
  const bridge = bridgeSim.hazardsOf(CrumbleBridge)[0];
  Matter.Body.setPosition(bridgeSim.gary.body, { x: 120, y: bridgeSim.terrain.heightAt(120) - GARY.radius });
  Matter.Body.setPosition(bridgeSim.gary2!.body, { x: 600, y: 1796 - GARY.radius });
  ticks(bridgeSim, 2);
  assert.equal(bridge.state, 'shaking', 'Gary 2 stepping on crumble bridge triggers shake');

  const bearSim = makeDbSim({}, { bears: [{ minX: 600, maxX: 660, y: 1778, facing: -1 }] });
  const bear = bearSim.hazardsOf(Bear)[0];
  Matter.Body.setPosition(bearSim.gary.body, { x: 120, y: bearSim.terrain.heightAt(120) - GARY.radius });
  Matter.Body.setPosition(bearSim.gary2!.body, { x: 680, y: bearSim.terrain.heightAt(680) - GARY.radius });
  bear.scare(bearSim.now, 500);
  assert.equal(bear.fleeDir, -1, 'Bear flees away from nearby Gary 2 rather than distant Gary 1');

  const chompSim = makeDbSim({}, { chompers: [{ x: 600, facing: -1 }] });
  const chomp = chompSim.hazardsOf(ChomperPlant)[0];
  chompSim.gary2!.target = chomp;
  chomp.stun(chompSim.now);
  assert.equal(chompSim.gary2!.target, null, 'Chomper stun clears Gary 2 target too');

  const avSim = makeDbSim({}, { avalanches: [{ triggerX: 300, ridgeX: 150, runoutX: 1500, speed: 4 }] });
  const av = avSim.hazardsOf(Avalanche)[0];
  Matter.Body.setPosition(avSim.gary.body, { x: 120, y: avSim.terrain.heightAt(120) - GARY.radius });
  Matter.Body.setPosition(avSim.gary2!.body, { x: 350, y: avSim.terrain.heightAt(350) - GARY.radius });
  ticks(avSim, 2);
  assert.equal(av.state, 'telegraph', 'Gary 2 crossing triggerX starts avalanche');

  // 3) findSafeWarpX avoids Mt. Wipeout gaps and lake.
  const wipeoutLevel = {
    ponds: [],
    chasms: [],
    lavaPits: [],
    quicksands: [],
    resort: true,
  };
  const [gapX1, gapX2] = resort.gaps[0];
  const safeGapX = findSafeWarpX(wipeoutLevel, (gapX1 + gapX2) / 2, gapX1 - 200, gapX2 + 200);
  assert.ok(safeGapX <= gapX1 - 22 || safeGapX >= gapX2 + 22, `expected safe X outside resort gap, got ${safeGapX}`);
  const lakeX1 = resort.lake.x;
  const lakeX2 = resort.lake.x + resort.lake.width * resort.lake.count;
  const safeLakeX = findSafeWarpX(wipeoutLevel, (lakeX1 + lakeX2) / 2, lakeX1 - 200, lakeX2 + 200);
  assert.ok(safeLakeX <= lakeX1 - 22 || safeLakeX >= lakeX2 + 22, `expected safe X outside resort lake, got ${safeLakeX}`);

  // 4) Rubber-band warp grants warpSafeMs immunity.
  const warpSim = makeDbSim();
  ticks(warpSim, 5);
  Matter.Body.setPosition(warpSim.gary.body, { x: 1600, y: warpSim.terrain.heightAt(1600) - GARY.radius });
  Matter.Body.setPosition(warpSim.gary2!.body, { x: 200, y: warpSim.terrain.heightAt(200) - GARY.radius });
  ticks(warpSim, Math.ceil((DOUBLE_BOOKING.warpGraceMs + 100) / TICK_MS));
  assert.equal(warpSim.doubleBooking!.stats[2].warps, 1);
  assert.equal(
    warpSim.gary2!.inRespawnProtection(warpSim.now + DOUBLE_BOOKING.warpSafeMs - 200),
    true,
    'warped Gary 2 must receive warpSafeMs hazard immunity',
  );
  // 5) Altitude follows leading alive Gary in Double Booking.
  Matter.Body.setPosition(warpSim.gary.body, { x: 1600, y: 1750 });
  Matter.Body.setPosition(warpSim.gary2!.body, { x: 1700, y: 1500 });
  assert.ok(warpSim.altitude > (warpSim.level.start.y - 1600) / 10, 'altitude should track leading Gary 2');
});

test('Phase 2: HUD updates both drown meters independently in Double Booking', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const sim = makeDbSim();
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const hud = new Hud(container, () => {}, () => false);
    hud.reset(sim);
    const hudRoot = (container as unknown as FakeElement).children[0];
    if (hudRoot) hudRoot.clientHeight = 720;
    sim.gary.drown = 0.4;
    sim.gary2!.quicksandSink = 0.6;
    const fakeRenderer = {
      garyHeadScreen: (slot?: 1 | 2) => (slot === 2 ? { x: 300, y: 200 } : { x: 120, y: 200 }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
    };
    const fakeInput = { dragStart: null, dragNow: { x: 0, y: 0 }, p2: null };
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const root = container as unknown as FakeElement;
    const drowns: FakeElement[] = [];
    const walk = (node: FakeElement) => {
      if (node.classList.contains('drown')) drowns.push(node);
      for (const ch of node.children) walk(ch);
    };
    walk(root);
    assert.equal(drowns.length, 2, 'HUD should render independent drown meters for Gary 1 and Gary 2');
    assert.equal(drowns[0].classList.contains('show'), true);
    assert.equal(drowns[1].classList.contains('show'), true);
    assert.equal(drowns[1].classList.contains('is-quicksand'), true);

    // Per-bar Divine Flow glow reflects each racer's independent devotion streak.
    sim.doubleBooking!.devotionStreaks[1] = 0;
    sim.doubleBooking!.devotionStreaks[2] = 3;
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const faithBars: FakeElement[] = [];
    const walkBars = (node: FakeElement) => {
      if (node.classList.contains('faith-bar')) faithBars.push(node);
      for (const ch of node.children) walkBars(ch);
    };
    walkBars(root);
    assert.equal(faithBars[0].classList.contains('is-divine-flow'), false);
    assert.equal(faithBars[1].classList.contains('is-divine-flow'), true);
  } finally {
    dom.restore();
  }
});

test('review-diff regression: Double Booking P1 shrine spacing does not block P2 shrine and refill at the same spot', () => {
  const sim = makeDbSim();
  ticks(sim, 10);
  const x = 640;
  const y = sim.terrain.heightAt(x) - GARY.radius;
  Matter.Body.setPosition(sim.gary.body, { x, y });
  Matter.Body.setPosition(sim.gary2!.body, { x: x + 6, y });
  sim.powers.setEnergyFor(1, 40);
  sim.powers.setEnergyFor(2, 40);
  const build = (sim as unknown as {
    buildShrine: (now: number, helper: 'gust', clutch: boolean, actor: 1 | 2, g: typeof sim.gary) => void;
  }).buildShrine.bind(sim);
  build(sim.now, 'gust', false, 1, sim.gary);
  build(sim.now, 'gust', false, 2, sim.gary2!);
  assert.equal(sim.doubleBooking!.shrineCounts[1], 1);
  assert.equal(sim.doubleBooking!.shrineCounts[2], 1, 'P1 shrine must not block P2 from earning a shrine nearby');
  assert.ok(sim.powers.energyFor(2) > 40, 'P2 should receive shrine Faith refill');
  assert.equal(sim.doubleBooking!.stats[2].saves, 1);
});

test('Phase 2 round 2: Double Booking overhead pips, non-overlapping bubbles, and power-slot readiness dots', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const sim = makeDbSim();
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const hud = new Hud(container, () => {}, () => false);
    hud.reset(sim);
    const hudRoot = (container as unknown as FakeElement).children[0];
    if (hudRoot) hudRoot.clientHeight = 720;
    const fakeRenderer = {
      garyHeadScreen: (slot?: 1 | 2) => (slot === 2 ? { x: 210, y: 200 } : { x: 200, y: 200 }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
    };
    const fakeInput = { dragStart: null, dragNow: { x: 0, y: 0 }, p2: null };

    const collect = (cls: string): FakeElement[] => {
      const out: FakeElement[] = [];
      const walk = (n: FakeElement) => {
        if (n.classList.contains(cls)) out.push(n);
        for (const ch of n.children) walk(ch);
      };
      walk(container as unknown as FakeElement);
      return out;
    };

    // 1) Overhead P1/P2 pips appear when both Garys are alive in Double Booking.
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const pips = collect('db-pip');
    assert.equal(pips.length, 2);
    assert.equal(pips[0].hidden, false);
    assert.equal(pips[1].hidden, false);
    assert.equal(pips[0].classList.contains('is-p1'), true);
    assert.equal(pips[1].classList.contains('is-p2'), true);

    // 2) Overlapping speech bubbles separate vertically (distinct Y transforms).
    sim.gary.say('hello!', 2000, 'babble');
    sim.gary2!.say('hi back!', 2000, 'babble');
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const bubbles = collect('bubble');
    assert.equal(bubbles.length, 2);
    assert.notEqual(
      bubbles[0].style.transform,
      bubbles[1].style.transform,
      'overlapping Double Booking bubbles must receive distinct transforms',
    );
    const yOf = (t: unknown) => {
      const m = String(t ?? '').match(/translate\([^,]+,\s*([-\d.]+)px\)/);
      return m ? Number(m[1]) : NaN;
    };
    assert.ok(
      Math.abs(yOf(bubbles[0].style.transform) - yOf(bubbles[1].style.transform)) >= 20,
      `bubbles should separate vertically: ${bubbles[0].style.transform} vs ${bubbles[1].style.transform}`,
    );

    // 3) Per-player readiness dots reflect P1 empty vs P2 ready on the shared power tray.
    sim.powers.setEnergyFor(1, 0);
    sim.powers.setEnergyFor(2, 100);
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const dotWraps = collect('db-ready-dots');
    assert.ok(dotWraps.length >= 3);
    assert.equal(dotWraps[0].hidden, false);
    const p1Dot = dotWraps[0].children[0];
    const p2Dot = dotWraps[0].children[1];
    assert.equal(p1Dot.classList.contains('is-empty'), true, 'P1 dot should be empty at 0 Faith');
    assert.equal(p2Dot.classList.contains('is-empty'), false, 'P2 dot should be ready at 100 Faith');
    const slot = collect('db-ready-dots')[0].parentNode as FakeElement;
    assert.equal(slot.classList.contains('is-depleted'), false, 'slot stays active while at least one player can afford it');

    // 4) Leaving Double Booking hides overhead pips and readiness dots.
    const soloSim = new Sim({ level: makeTestLevel(), seed: 5 });
    hud.reset(soloSim);
    hud.update(soloSim, fakeRenderer as never, fakeInput as never);
    assert.equal(collect('db-pip')[0].hidden, true);
    assert.equal(collect('db-pip')[1].hidden, true);
    assert.equal(collect('db-ready-dots')[0].hidden, true);
  } finally {
    dom.restore();
  }
});

test('Phase 4: Double Booking multi-Gary directors (mirage, sizzle, audacity)', async () => {
  const { audacity } = await import('../src/sim/levels/mt-audacity');
  const { sizzle } = await import('../src/sim/levels/mt-sizzle');

  // 1) Mt. Mirage: Gary 2 popping a mirage decoy & getting pinned in Hourglass sandfall affects Gary 2 independently.
  const mirageSim = new Sim({
    levelId: 'mt-mirage',
    seed: 21,
    doubleBooking: { shiftLength: 'full' },
  });
  assert.ok(mirageSim.mirage && mirageSim.gary2);
  const decoy = mirageSim.mirage.mirages[0];
  Matter.Body.setPosition(mirageSim.gary.body, { x: decoy.def.x - 400, y: mirageSim.terrain.heightAt(decoy.def.x - 400) - GARY.radius });
  Matter.Body.setPosition(mirageSim.gary2.body, { x: decoy.def.x, y: decoy.def.y - 26 });
  ticks(mirageSim, 2);
  assert.equal(decoy.state, 'gone', 'Gary 2 should pop the mirage decoy independently of Gary 1');

  // 2) Mt. Sizzle: Gary 2 on a pumice raft catapults on boulderSmash, and crossing a checkpoint advances P2 checkpoint.
  const sizzleSim = new Sim({
    levelId: 'mt-sizzle',
    seed: 22,
    doubleBooking: { shiftLength: 'full' },
  });
  assert.ok(sizzleSim.sizzle && sizzleSim.gary2);
  const raft = sizzleSim.sizzle.rafts[0];
  Matter.Body.setPosition(sizzleSim.gary.body, { x: raft.x - 500, y: sizzleSim.terrain.heightAt(raft.x - 500) - GARY.radius });
  Matter.Body.setPosition(sizzleSim.gary2.body, { x: raft.x, y: raft.y - GARY.radius });
  const vyBefore = sizzleSim.gary2.body.velocity.y;
  sizzleSim.sizzle.onEvent({ type: 'boulderSmash', x: raft.x, y: raft.y, r: 22 });
  assert.ok(sizzleSim.gary2.body.velocity.y < vyBefore - 3, 'Gary 2 on pumice raft should catapult on boulderSmash');
  const cpX = sizzle.checkpoints[0];
  Matter.Body.setPosition(sizzleSim.gary2.body, { x: cpX + 20, y: sizzleSim.terrain.heightAt(cpX + 20) - GARY.radius });
  Matter.Body.setPosition(sizzleSim.gary.body, { x: 120, y: sizzleSim.terrain.heightAt(120) - GARY.radius });
  ticks(sizzleSim, 2);
  assert.ok(sizzleSim.doubleBooking!.checkpoints[2].x >= cpX, 'Gary 2 crossing Sizzle checkpoint should advance P2 checkpoint');

  // 3) Mt. Audacity: Gary 2 experiences Act 1 walkway push, Act 3 Gravity Office zero-G, and Act 4 Void kill independently.
  const audSim = new Sim({
    levelId: 'mt-audacity',
    seed: 23,
    doubleBooking: { shiftLength: 'full' },
  });
  assert.ok(audSim.audacity && audSim.gary2);
  const w = audacity.walkway;
  Matter.Body.setPosition(audSim.gary.body, { x: w.x1 - 200, y: audSim.terrain.heightAt(w.x1 - 200) - GARY.radius });
  Matter.Body.setPosition(audSim.gary2.body, { x: (w.x1 + w.x2) * 0.5, y: w.y - GARY.radius });
  Matter.Body.setVelocity(audSim.gary2.body, { x: 1, y: 0 });
  audSim.gary2.lastGroundAt = audSim.now;
  audSim.gary2.gustYieldUntil = -1;
  audSim.audacity.tick();
  assert.ok(audSim.gary2.body.velocity.x < 1, 'Act 1 moving walkway should push Gary 2 leftward');

  // Gravity Office zero-G activates for Gary 2 alone and counteracts downward gravity.
  const offX = (audacity.officeSpan.x1 + audacity.officeSpan.x2) * 0.5;
  Matter.Body.setPosition(audSim.gary.body, { x: audacity.officeSpan.x1 - 400, y: audSim.terrain.heightAt(audacity.officeSpan.x1 - 400) - GARY.radius });
  Matter.Body.setPosition(audSim.gary2.body, { x: offX, y: 3800 });
  audSim.audacity.tick();
  assert.equal(audSim.audacity.office.active, true, 'Gravity Office should activate when Gary 2 enters alone');
  audSim.audacity.office.phase = 'off';
  audSim.gary2.body.force.y = 0;
  audSim.audacity.applyGravityOverride();
  assert.ok(audSim.gary2.body.force.y < 0, 'Gravity Office zero-G must apply upward counterforce to Gary 2');

  // Return-to-Sender Void kills Gary 2 without harming Gary 1.
  const v = audacity.voids[0];
  Matter.Body.setPosition(audSim.gary2.body, { x: (v.x1 + v.x2) * 0.5, y: v.deckY + 500 });
  audSim.audacity.tick();
  assert.equal(audSim.gary2.alive, false, 'Return-to-Sender Void should kill Gary 2');
  assert.equal(audSim.gary.alive, true, 'Gary 1 must stay alive on solid ground');
});

test('Phase 5: Double Booking multi-Gary directors (blunder & winter)', async () => {
  const { blunder } = await import('../src/sim/levels/mt-blunder');
  const { flumeTroughY } = await import('../src/sim/blunder');

  // 1) Mt. Blunder: Gary 2 independently rides Honey Barrel and Cedar Log Flume, and Supercell kills Gary 2 alone.
  const blSim = new Sim({
    levelId: 'mt-blunder',
    seed: 31,
    doubleBooking: { shiftLength: 'full' },
  });
  assert.ok(blSim.blunder && blSim.gary2);
  const bStart = blunder.barrel.startX;
  Matter.Body.setPosition(blSim.gary.body, { x: bStart - 500, y: blSim.terrain.heightAt(bStart - 500) - GARY.radius });
  Matter.Body.setPosition(blSim.gary2.body, { x: bStart, y: blSim.terrain.heightAt(bStart) - GARY.radius });
  blSim.blunder.tick();
  assert.equal(blSim.blunder.riderFor(2).ride, 'barrel', 'Gary 2 should board the Honey Barrel');
  assert.equal(blSim.blunder.riderFor(1).ride, null, 'Gary 1 stays unmounted far behind');

  // Flume mount independently
  const fStart = blunder.flume.startX;
  Matter.Body.setPosition(blSim.gary2.body, { x: fStart, y: flumeTroughY(fStart) - GARY.radius });
  blSim.blunder.riderFor(2).ride = null;
  blSim.blunder.tick();
  assert.equal(blSim.blunder.riderFor(2).ride, 'flume', 'Gary 2 should board the Cedar Log Flume independently');
  assert.equal(blSim.blunder.riderFor(1).ride, null);

  // Supercell strike kills Gary 2 when inside radius while Gary 1 is safe.
  const scTargetX = blunder.supercell.startX + 180;
  const scGroundY = blSim.terrain.heightAt(scTargetX);
  blSim.blunder.supercellState = 'locking';
  blSim.blunder.supercellTargetX = scTargetX;
  blSim.blunder.supercellLockAt = blSim.now - 10_000;
  Matter.Body.setPosition(blSim.gary.body, { x: scTargetX - 400, y: blSim.terrain.heightAt(scTargetX - 400) - GARY.radius });
  Matter.Body.setPosition(blSim.gary2.body, { x: scTargetX, y: scGroundY - GARY.radius });
  blSim.blunder.tick();
  assert.equal(blSim.gary2.alive, false, 'Supercell lightning should kill Gary 2 in strike radius');
  assert.equal(blSim.gary.alive, true, 'Gary 1 outside strike radius must survive');

  // 2) Mt. Wipeout: Gary 2 mounts sled and chairlift independently, submerges independently, and dies to crevasse alone.
  const wSim = new Sim({
    levelId: 'mt-wipeout',
    seed: 32,
    doubleBooking: { shiftLength: 'full' },
  });
  assert.ok(wSim.winter && wSim.gary2);
  const sledDef = resort.rides[0];
  Matter.Body.setPosition(wSim.gary.body, { x: sledDef.x - 400, y: wSim.terrain.heightAt(sledDef.x - 400) - GARY.radius });
  Matter.Body.setPosition(wSim.gary2.body, { x: sledDef.x + 10, y: wSim.terrain.heightAt(sledDef.x + 10) - GARY.radius });
  wSim.winter.tick();
  assert.equal(wSim.winter.riderFor(2).ride, 'sled', 'Gary 2 should mount the sled independently');
  assert.equal(wSim.winter.riderFor(1).ride, null);

  // Chairlift mount independently
  const chairDef = resort.rides[1];
  wSim.winter.riderFor(2).ride = null;
  Matter.Body.setPosition(wSim.gary2.body, { x: chairDef.x + 10, y: wSim.terrain.heightAt(chairDef.x + 10) - GARY.radius });
  wSim.winter.tick();
  assert.equal(wSim.winter.riderFor(2).ride, 'chair', 'Gary 2 should mount the chairlift independently');
  assert.equal(wSim.winter.riderFor(1).ride, null);

  // Thin-ice lake submersion independently
  wSim.winter.riderFor(2).ride = null;
  Matter.Body.setPosition(wSim.gary2.body, { x: resort.lake.x + 60, y: resort.lake.y + 40 });
  wSim.winter.tick();
  assert.ok(wSim.winter.riderFor(2).submerged > 0, 'Gary 2 falling into thin-ice lake should track submersion');
  assert.equal(wSim.winter.riderFor(1).submerged, 0, 'Gary 1 on dry ground must stay dry');

  // Crevasse kill independently
  const [gapA, gapB, gapFloor] = resort.gaps[0];
  Matter.Body.setPosition(wSim.gary2.body, { x: (gapA + gapB) * 0.5, y: gapFloor });
  wSim.winter.tick();
  assert.equal(wSim.gary2.alive, false, 'Crevasse should kill Gary 2 independently');
  assert.equal(wSim.gary.alive, true, 'Gary 1 must stay alive');
});

test('review-diff round 2 regressions: per-Gary wreck(), Blunder lookout/bridge, Audacity Pearly Gates, and HUD separation', async () => {
  const { blunder } = await import('../src/sim/levels/mt-blunder');
  const { audacity } = await import('../src/sim/levels/mt-audacity');

  // 1) WinterRun.wreck(g) and BlunderRun.wreck(g) are isolated per racer (never wreck P1 when P2 lands hard).
  const wSim = new Sim({ levelId: 'mt-wipeout', seed: 41, doubleBooking: { shiftLength: 'full' } });
  wSim.winter!.riderFor(1).ride = 'sled';
  wSim.winter!.riderFor(2).ride = null;
  assert.equal(wSim.winter!.wreck(wSim.gary2!), false, 'Gary 2 off-sled must not trigger P1 sled wreck');
  assert.equal(wSim.winter!.riderFor(1).ride, 'sled', 'P1 sled stays intact when P2 checks wreck');
  wSim.winter!.riderFor(2).ride = 'sled';
  assert.equal(wSim.winter!.wreck(wSim.gary2!), true, 'Gary 2 on sled wrecks own sled');
  assert.equal(wSim.winter!.riderFor(2).ride, null);
  assert.equal(wSim.winter!.riderFor(1).ride, 'sled');

  const blSim = new Sim({ levelId: 'mt-blunder', seed: 42, doubleBooking: { shiftLength: 'full' } });
  blSim.blunder!.riderFor(1).ride = 'barrel';
  blSim.blunder!.riderFor(2).ride = null;
  assert.equal(blSim.blunder!.wreck(blSim.gary2!), false, 'Gary 2 off-barrel must not borrow P1 barrel protection');
  blSim.blunder!.riderFor(2).ride = 'flume';
  assert.equal(blSim.blunder!.wreck(blSim.gary2!), true, 'Gary 2 on flume receives own impact suppression');

  // 2) Gary 2 alone triggers Blunder Fire Lookout groan and Audacity Pearly Gates telegraph.
  Matter.Body.setPosition(blSim.gary.body, { x: 400, y: blSim.terrain.heightAt(400) - GARY.radius });
  Matter.Body.setPosition(blSim.gary2!.body, {
    x: blunder.lookout.triggerX + 10,
    y: blSim.terrain.heightAt(blunder.lookout.triggerX + 10) - GARY.radius,
  });
  blSim.blunder!.tick();
  assert.equal(blSim.blunder!.lookoutState, 'groaning', 'Gary 2 reaching Fire Lookout must trigger groan');

  const audSim = new Sim({ levelId: 'mt-audacity', seed: 43, doubleBooking: { shiftLength: 'full' } });
  const gd = audacity.pearlyGates;
  Matter.Body.setPosition(audSim.gary.body, { x: 400, y: audSim.terrain.heightAt(400) - GARY.radius });
  Matter.Body.setPosition(audSim.gary2!.body, { x: gd.triggerX + 10, y: gd.groundY - GARY.radius });
  audSim.audacity!.tick();
  assert.equal(audSim.audacity!.gates.state, 'telegraph', 'Gary 2 approaching Pearly Gates must trigger telegraph');

  // 3) Double Booking HUD separates closely overlapping speech bubbles by >= 48 px and nudges overlapping P1/P2 pips apart.
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const sim = makeDbSim();
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const hud = new Hud(container, () => {}, () => false);
    hud.reset(sim);
    const hudRoot = (container as unknown as FakeElement).children[0];
    if (hudRoot) {
      hudRoot.clientWidth = 1280;
      hudRoot.clientHeight = 720;
    }
    const fakeRenderer = {
      garyHeadScreen: (slot?: 1 | 2) => (slot === 2 ? { x: 205, y: 200 } : { x: 200, y: 200 }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
    };
    const fakeInput = { dragStart: null, dragNow: { x: 0, y: 0 }, p2: null };
    sim.gary.say('hello!', 2000, 'babble');
    sim.gary2!.say('hi back!', 2000, 'babble');
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const collect = (cls: string): FakeElement[] => {
      const out: FakeElement[] = [];
      const walk = (n: FakeElement) => {
        if (n.classList.contains(cls)) out.push(n);
        for (const ch of n.children) walk(ch);
      };
      walk(container as unknown as FakeElement);
      return out;
    };
    const xyOf = (t: unknown) => {
      const m = String(t ?? '').match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
      return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: NaN, y: NaN };
    };
    const bubbles = collect('bubble');
    const b1 = xyOf(bubbles[0].style.transform);
    const b2 = xyOf(bubbles[1].style.transform);
    assert.ok(b1.y - b2.y >= 48, `bubble2 (${b2.y}) must sit at least 48px above bubble1 (${b1.y})`);
    const pips = collect('db-pip');
    const p1 = xyOf(pips[0].style.transform);
    const p2 = xyOf(pips[1].style.transform);
    assert.ok(p2.x - p1.x >= 30, `close P1/P2 pips must separate horizontally (${p1.x} vs ${p2.x})`);

    // Simultaneous spiky .shout bubbles must get wider vertical separation (>= 80px) so they never overlap.
    sim.gary.say('! ROCK BALL!!', 2000);
    sim.gary2!.say('! CATCH!!', 2000);
    hud.update(sim, fakeRenderer as never, fakeInput as never);
    const sb1 = xyOf(bubbles[0].style.transform);
    const sb2 = xyOf(bubbles[1].style.transform);
    assert.ok(sb1.y - sb2.y >= 80, `shout bubble2 (${sb2.y}) must sit >= 80px above shout bubble1 (${sb1.y})`);
  } finally {
    dom.restore();
  }
});

test('Wave 1: Double Booking Tier 3 Faith discount applies per actor across all spot powers', () => {
  const discount = 1 - SKILL.devotionTier3Discount;
  const casts: Array<{ kind: 'earth' | 'nimbus' | 'tether' | 'chrono'; cost: number; loadout: readonly PowerKind[] }> = [
    { kind: 'earth', cost: POWERS.earth.cost, loadout: ['gust', 'earth', 'boulder'] },
    { kind: 'nimbus', cost: POWERS.nimbus.cost, loadout: ['gust', 'nimbus', 'boulder'] },
    { kind: 'tether', cost: POWERS.tether.cost, loadout: ['gust', 'tether', 'boulder'] },
    { kind: 'chrono', cost: POWERS.chrono.cost, loadout: ['gust', 'chrono', 'boulder'] },
  ];
  for (const { kind, cost, loadout } of casts) {
    const sim = makeDbSim({}, {}, loadout);
    sim.doubleBooking!.devotionStreaks[1] = 0;
    sim.doubleBooking!.devotionStreaks[2] = 3;
    sim.powers.costScaleByActor[1] = 1;
    sim.powers.costScaleByActor[2] = discount;
    sim.powers.setEnergyFor(1, ENERGY.max);
    sim.powers.setEnergyFor(2, ENERGY.max);
    const y = sim.terrain.heightAt(500) - 90;
    sim.powers.cast(kind, { kind: 'spot', x: 500, y }, 1);
    sim.powers.cast(kind, { kind: 'spot', x: 620, y }, 2);
    const spent1 = ENERGY.max - sim.powers.energyFor(1);
    const spent2 = ENERGY.max - sim.powers.energyFor(2);
    assert.equal(spent1, Math.round(cost), `${kind}: P1 without Divine Flow should pay full cost`);
    assert.equal(spent2, Math.round(cost * discount), `${kind}: P2 with Divine Flow should pay Tier 3 discounted cost`);
  }
});

test('Wave 1: Double Booking director rides suppress Gary 2 applyDrive without blocking Gary 1', () => {
  // 1) Mt. Blunder
  const blSim = new Sim({ levelId: 'mt-blunder', seed: 51, doubleBooking: { shiftLength: 'full' } });
  const blunderDir = blSim.blunder!;
  assert.equal(blunderDir.isRiding(blSim.gary), false);
  assert.equal(blunderDir.isRiding(blSim.gary2!), false);
  blunderDir.riderFor(2).ride = 'barrel';
  assert.equal(blunderDir.isRiding(blSim.gary), false);
  assert.equal(blunderDir.isRiding(blSim.gary2!), true);

  let g1DriveCalls = 0;
  let g2DriveCalls = 0;
  const orig1 = blSim.gary.applyDrive.bind(blSim.gary);
  const orig2 = blSim.gary2!.applyDrive.bind(blSim.gary2!);
  blSim.gary.applyDrive = (now: number) => { g1DriveCalls++; orig1(now); };
  blSim.gary2!.applyDrive = (now: number) => { g2DriveCalls++; orig2(now); };
  blSim.tick();
  assert.equal(g1DriveCalls, 1, 'Gary 1 off-ride must still call applyDrive');
  assert.equal(g2DriveCalls, 0, 'Gary 2 riding barrel must not call applyDrive');

  // 2) Mt. Wipeout
  const wSim = new Sim({ levelId: 'mt-wipeout', seed: 52, doubleBooking: { shiftLength: 'full' } });
  const winterDir = wSim.winter!;
  winterDir.riderFor(2).ride = 'sled';
  assert.equal(winterDir.isRiding(wSim.gary), false);
  assert.equal(winterDir.isRiding(wSim.gary2!), true);
  let wg1 = 0;
  let wg2 = 0;
  const worig1 = wSim.gary.applyDrive.bind(wSim.gary);
  const worig2 = wSim.gary2!.applyDrive.bind(wSim.gary2!);
  wSim.gary.applyDrive = (now: number) => { wg1++; worig1(now); };
  wSim.gary2!.applyDrive = (now: number) => { wg2++; worig2(now); };
  wSim.tick();
  assert.equal(wg1, 1, 'Gary 1 off-sled must still call applyDrive');
  assert.equal(wg2, 0, 'Gary 2 riding sled must not call applyDrive');
});

test('Wave 1: Double Booking avalanche tracks per-Gary burial and resets cleanly', () => {
  const sim = makeDbSim({}, {
    resort: false,
    avalanches: [{ triggerX: 200, ridgeX: 100, runoutX: 2200, speed: 4 }],
  });
  // Enable resort burial path on a flat test level without spawning full WinterRun.
  (sim.level as { resort?: boolean }).resort = true;
  const av = sim.hazardsOf(Avalanche)[0];
  assert.ok(av);
  // Clear spawn grace so burial ticks immediately.
  ticks(sim, Math.ceil((GARY.respawnGraceMs + 100) / TICK_MS));

  // Force flowing wave right over Gary 2 while Gary 1 stands safely far ahead.
  av.state = 'flowing';
  av.frontX = 500;
  av.frontSpeed = 3.5;
  (av as unknown as { spawnMasses(): void }).spawnMasses();
  Matter.Body.setPosition(sim.gary.body, { x: 1100, y: sim.terrain.heightAt(1100) - GARY.radius });
  Matter.Body.setPosition(sim.gary2!.body, { x: 460, y: sim.terrain.heightAt(460) - GARY.radius });

  av.update(sim.now);
  assert.equal(av.burialFor(sim.gary), 0, 'Gary 1 ahead of wave must have 0 burial');
  assert.ok(av.burialFor(sim.gary2!) > 0, 'Gary 2 engulfed by resort avalanche must accumulate burial');
  assert.equal(av.burial, av.burialFor(sim.gary2!), 'aggregate burial reflects active Gary 2 burial');

  // Continue updating until Gary 2 is buried and killed while Gary 1 survives.
  for (let i = 0; i < 120 && sim.gary2!.alive; i++) {
    sim.now += TICK_MS;
    Matter.Body.setPosition(sim.gary2!.body, { x: av.frontX - 35, y: sim.terrain.heightAt(av.frontX - 35) - GARY.radius });
    av.update(sim.now);
  }
  assert.equal(sim.gary2!.alive, false, 'Gary 2 should eventually die to avalanche burial');
  assert.equal(sim.gary.alive, true, 'Gary 1 must stay alive');
  assert.equal(av.burialFor(sim.gary2!), 0, 'burial clears once Gary 2 dies');

  av.reset();
  assert.equal(av.burial, 0, 'reset clears all per-Gary burial state');
});

test('Wave 1: Double Booking grave spans via directors, Tether per-Gary ignore, custom checkpoints, dual killerAt, bestAlt & snowball target clear', () => {
  // 1) Grave spans collected from sim.directors (extraGravePitSpans)
  const unregister = registerMountainDirector({
    key: 'test-db-grave-span',
    fromLevel: (_sim, level) => (level.id === 'db-grave-span-level' ? {
      tick() {},
      gust() {},
      reset() {},
      extraGravePitSpans: () => [{ x1: 500, x2: 700 }],
    } : undefined),
  });
  try {
    const graveSim = makeDbSim({}, { id: 'db-grave-span-level' });
    ticks(graveSim, 5);
    Matter.Body.setPosition(graveSim.gary2!.body, { x: 600, y: graveSim.terrain.heightAt(600) - GARY.radius });
    graveSim.killGary('Director pit death', 'splat', graveSim.gary2!);
    ticks(graveSim, Math.ceil((GARY.respawnMs + 200) / TICK_MS));
    assert.ok(graveSim.graves.length >= 1, 'should place a grave on P2 respawn');
    const gX = graveSim.graves[graveSim.graves.length - 1].x;
    assert.ok(gX <= 500 - 16 || gX >= 700 + 16, `grave (${gX}) must avoid director extraGravePitSpans [500, 700]`);
  } finally {
    unregister();
  }

  // 2) Tether latch records per-Gary ignore in Double Booking (P1 doesn't re-lock, P2 still can)
  const tetherSim = makeDbSim({}, {
    bears: [{ minX: 520, maxX: 560, y: 1778, facing: -1 }],
  }, ['gust', 'tether', 'earth']);
  tetherSim.gary.clearRespawnPause();
  tetherSim.gary2!.clearRespawnPause();
  const bear = tetherSim.hazardsOf(Bear)[0];
  Matter.Body.setPosition(tetherSim.gary.body, { x: 420, y: tetherSim.terrain.heightAt(420) - GARY.radius });
  Matter.Body.setPosition(tetherSim.gary2!.body, { x: 410, y: tetherSim.terrain.heightAt(410) - GARY.radius });
  tetherSim.gary.target = bear;
  tetherSim.gary.setState('notice', tetherSim.now);
  tetherSim.powers.cast('tether', { kind: 'spot', x: 420, y: tetherSim.gary.y - 60 }, 1);
  // Step past windup so tether latches Gary 1.
  ticks(tetherSim, Math.ceil((POWERS.tether.windupMs + 80) / TICK_MS));
  assert.equal(tetherSim.gary.target, null, 'tether latch should drop Gary 1 target');
  assert.equal(bear.ignoredUntil, 0, 'Double Booking tether must not globally ignore the bear for Gary 2');
  // Place Gary 1 right beside the bear again within scrambleIgnoreMs: Gary 1 must still ignore it, Gary 2 can notice it.
  const bearX = bear.lurePoint().x;
  Matter.Body.setPosition(tetherSim.gary.body, { x: bearX - 90, y: tetherSim.terrain.heightAt(bearX - 90) - GARY.radius });
  Matter.Body.setVelocity(tetherSim.gary.body, { x: 0, y: 0 });
  Matter.Body.setPosition(tetherSim.gary2!.body, { x: bearX - 90, y: tetherSim.terrain.heightAt(bearX - 90) - GARY.radius });
  Matter.Body.setVelocity(tetherSim.gary2!.body, { x: 0, y: 0 });
  tetherSim.gary.lastGroundAt = tetherSim.now;
  tetherSim.gary2!.lastGroundAt = tetherSim.now;
  tetherSim.gary.setState('wander', tetherSim.now);
  tetherSim.gary2!.setState('wander', tetherSim.now);
  tetherSim.gary.update(tetherSim.now, tetherSim.hazards);
  tetherSim.gary2!.update(tetherSim.now, tetherSim.hazards);
  assert.equal(tetherSim.gary.target, null, 'Gary 1 must keep per-Gary ignore on bear after tether latch');
  assert.equal(tetherSim.gary2!.target?.id ?? null, bear.id, 'Gary 2 must still be able to lock onto the bear');

  // 3) Custom checkpoints route through advanceTrailCheckpoint for each racer independently (including elevated cp.y)
  const cpSim = makeDbSim({}, {
    checkpoints: [{ x: 650, y: 1680, label: 'Sky Flag' }],
  });
  ticks(cpSim, 5);
  Matter.Body.setPosition(cpSim.gary.body, { x: 300, y: cpSim.terrain.heightAt(300) - GARY.radius });
  Matter.Body.setPosition(cpSim.gary2!.body, { x: 660, y: 1680 - GARY.radius });
  ticks(cpSim, 1);
  assert.equal(cpSim.doubleBooking!.checkpoints[2].x, 650, 'Gary 2 should advance own custom checkpoint');
  assert.equal(cpSim.doubleBooking!.checkpoints[2].y, 1680 - GARY.radius - 4, 'elevated custom checkpoint preserves y');
  assert.ok(cpSim.doubleBooking!.checkpoints[1].x < 650, 'Gary 1 checkpoint must remain behind');
  Matter.Body.setPosition(cpSim.gary.body, { x: 660, y: 1680 - GARY.radius });
  ticks(cpSim, 1);
  assert.equal(cpSim.doubleBooking!.checkpoints[1].x, 650, 'Gary 1 later reaching same custom checkpoint advances P1 checkpoint');

  // 4) Same-tick dual deaths preserve independent killerAt launch vectors, and bestAlt advances when P1 is dead
  const dualSim = makeDbSim({}, {
    surface: [
      { x: -200, y: 1200 },
      { x: -200, y: 1800 },
      { x: 2600, y: 1300 },
      { x: 3000, y: 1300 },
      { x: 3000, y: 900 },
    ],
    bears: [
      { minX: 480, maxX: 500, y: 1740, facing: -1 }, // to the RIGHT of Gary 1
      { minX: 700, maxX: 720, y: 1700, facing: 1 },  // to the LEFT of Gary 2
    ],
  });
  const [bearRightOfG1, bearLeftOfG2] = dualSim.hazardsOf(Bear);
  Matter.Body.setPosition(dualSim.gary.body, { x: 400, y: dualSim.terrain.heightAt(400) - GARY.radius });
  Matter.Body.setPosition(dualSim.gary2!.body, { x: 800, y: dualSim.terrain.heightAt(800) - GARY.radius });
  dualSim.gary.target = bearRightOfG1;
  dualSim.gary2!.target = bearLeftOfG2;
  dualSim.killGary('Mauled P1', 'mauled', dualSim.gary);
  dualSim.killGary('Mauled P2', 'mauled', dualSim.gary2!);
  ticks(dualSim, 1);
  assert.ok(dualSim.ragdoll && dualSim.ragdoll2, 'both ragdolls must spawn on same-tick dual death');
  assert.ok(
    dualSim.ragdoll.parts.torso.velocity.x < 0,
    `P1 ragdoll should launch left away from bearRightOfG1, got vx=${dualSim.ragdoll.parts.torso.velocity.x}`,
  );
  assert.ok(
    dualSim.ragdoll2.parts.torso.velocity.x > 0,
    `P2 ragdoll should launch right away from bearLeftOfG2, got vx=${dualSim.ragdoll2.parts.torso.velocity.x}`,
  );

  // bestAlt tracks leadingAliveGary() even when P1 is dead
  const altSim = makeDbSim({}, {
    surface: [
      { x: -200, y: 1200 },
      { x: -200, y: 1800 },
      { x: 2600, y: 1200 },
      { x: 3000, y: 1200 },
      { x: 3000, y: 800 },
    ],
  });
  altSim.killGary('P1 down', 'splat', altSim.gary);
  const altBefore = altSim.bestAlt;
  Matter.Body.setPosition(altSim.gary2!.body, { x: 1800, y: altSim.terrain.heightAt(1800) - GARY.radius });
  ticks(altSim, 2);
  assert.ok(altSim.bestAlt > altBefore + 10, `bestAlt should advance via alive Gary 2 (${altBefore} -> ${altSim.bestAlt})`);

  // 5) GrowingSnowball.gusted and .smash clear target across all garys
  const sbSim = makeDbSim();
  const sb1 = new GrowingSnowball(sbSim, 500, 1760, 24);
  sbSim.addHazard(sb1);
  sbSim.gary.target = sb1;
  sbSim.gary.setState('notice', sbSim.now);
  sbSim.gary2!.target = sb1;
  sbSim.gary2!.setState('obsess', sbSim.now);
  sb1.gusted(sbSim.now, 3.0);
  assert.equal(sbSim.gary.target, null);
  assert.equal(sbSim.gary2!.target, null);
  assert.equal(sbSim.gary2!.state, 'wander');

  const sb2 = new GrowingSnowball(sbSim, 540, 1760, 24);
  sbSim.addHazard(sb2);
  sbSim.gary.target = sb2;
  sbSim.gary2!.target = sb2;
  sb2.smash();
  assert.equal(sbSim.gary.target, null);
  assert.equal(sbSim.gary2!.target, null);
});

test('Double Booking: P2 arriving first does not lock P1 out of Honey Barrel', () => {
  const startX = blunder.barrel.startX;
  const sim = new Sim({
    levelId: 'mt-blunder',
    seed: 101,
    startX: startX - 240,
    doubleBooking: { shiftLength: 'full' },
  });
  const director = sim.directors.find((d) => 'barrelChockBrokenAt' in d) as unknown as {
    barrelChockBrokenAt: number;
    riders: Record<1 | 2, { ride: string | null }>;
  };
  assert.ok(director, 'expected Blunder director');

  const cy = sim.terrain.heightAt(startX) - GARY.radius;
  Matter.Body.setPosition(sim.gary.body, { x: startX - 240, y: sim.terrain.heightAt(startX - 240) - GARY.radius });
  Matter.Body.setPosition(sim.gary2!.body, { x: startX, y: cy });
  ticks(sim, 1);
  assert.equal(director.riders[2].ride, 'barrel', 'P2 should mount its own barrel');
  assert.ok(director.barrelChockBrokenAt < 0, 'P2 mounting must not break P1 barrel chock');

  Matter.Body.setPosition(sim.gary.body, { x: startX, y: cy });
  ticks(sim, 1);
  assert.equal(director.riders[1].ride, 'barrel', 'P1 arriving after P2 must still mount the Honey Barrel');
  assert.ok(director.barrelChockBrokenAt >= 0, 'P1 mounting should break the chock');
});

test('Double Booking: P2 triggers geyser onApproach and trialCap pillar release', () => {
  const sim = makeDbSim({}, {
    geysers: [
      { x: 700, onApproach: true, periodMs: 4000, telegraphMs: 1500, eruptMs: 600 },
      { x: 1600, onApproach: true, periodMs: 4000, telegraphMs: 1500, eruptMs: 600 },
    ],
  });
  const [capGeyser, approachGeyser] = sim.hazardsOf(HotSpringGeyser);
  assert.ok(capGeyser && approachGeyser);

  // Cap the first geyser with an Earth pillar in 'hold' phase.
  sim.powers.energy = ENERGY.max;
  sim.powers.raiseEarth(capGeyser.x, sim.terrain.heightAt(capGeyser.x) - 120);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  pillar.phase = 'hold';
  pillar.h = pillar.targetH;

  // Keep P1 far behind while P2 approaches both geysers.
  Matter.Body.setPosition(sim.gary.body, { x: 100, y: sim.terrain.heightAt(100) - GARY.radius });
  Matter.Body.setPosition(sim.gary2!.body, { x: capGeyser.x - 10, y: sim.terrain.heightAt(capGeyser.x - 10) - GARY.radius });
  ticks(sim, 2);
  assert.equal(pillar.phase, 'sink', 'P2 passing a trialCap pillar should sink it');

  assert.equal(approachGeyser.phase, 'idle');
  Matter.Body.setPosition(sim.gary2!.body, { x: approachGeyser.x - 100, y: sim.terrain.heightAt(approachGeyser.x - 100) - GARY.radius });
  ticks(sim, 2);
  assert.equal(approachGeyser.phase, 'rumble', 'P2 approaching an onApproach geyser should start its cycle');
});

test('Double Booking: dispatchWorldAction does not double-apply gary2 gravity-zone force, and buildShrine boosts zeal on g', () => {
  const sim = makeDbSim({}, {
    worldRules: [{ kind: 'gravityTide', initialPole: 'heavy', heavyScale: 1.5, floatyScale: 0.5, cooldownMs: 0 }],
    gravityZones: [{ x1: 600, x2: 1200, yTop: 0, yBottom: 2400, gravityScale: 0.25 }],
  });
  Matter.Body.setPosition(sim.gary.body, { x: 300, y: sim.terrain.heightAt(300) - GARY.radius });
  Matter.Body.setPosition(sim.gary2!.body, { x: 800, y: sim.terrain.heightAt(800) - GARY.radius });
  sim.gary2!.body.force.y = 0;

  const changed = sim.dispatchWorldAction({ type: 'toggleTide' });
  assert.equal(changed, true);
  assert.equal(sim.gary2!.body.force.y, 0, 'dispatchWorldAction must not apply gary2 gravity-zone force before Sim.tick()');

  // Verify buildShrine under inStrideMiracles boosts zeal on the target Gary (`g`), not always `_gary1`.
  const origCaps = sim.capabilities;
  Object.defineProperty(sim, 'capabilities', {
    configurable: true,
    get: () => ({ ...origCaps, inStrideMiracles: true, zealEnabled: true }),
  });
  try {
    sim.gary.zeal = 0;
    sim.gary2!.zeal = 0;
    (sim as unknown as { buildShrine: (now: number, helper: PowerKind, clutch?: boolean, actor?: 1 | 2, g?: typeof sim.gary) => void })
      .buildShrine(sim.now, 'gust', false, 2, sim.gary2!);
    assert.equal(sim.gary.zeal, 0, 'P1 zeal must stay unchanged when P2 receives an in-stride miracle');
    assert.ok(sim.gary2!.zeal > 0, 'P2 zeal should boost when P2 receives an in-stride miracle');
  } finally {
    delete (sim as unknown as { capabilities?: unknown }).capabilities;
  }
});

test('Double Booking: Avalanche skim cooldown is tracked per Gary', () => {
  const sim = makeDbSim({}, {
    avalanches: [{ ridgeX: 400, triggerX: 300, runoutX: 1600, speed: 3.0 }],
  });
  const av = sim.hazardsOf(Avalanche)[0];
  assert.ok(av);
  av.state = 'flowing';
  av.frontX = 700;
  av.frontSpeed = 3.0;

  const gy = sim.terrain.heightAt(720) - GARY.radius;
  sim.gary.respawn(720, gy, sim.now, false);
  sim.gary2!.respawn(724, gy, sim.now, false);
  sim.gary.clearRespawnPause();
  sim.gary2!.clearRespawnPause();
  Matter.Body.setVelocity(sim.gary.body, { x: 3.0, y: 0 });
  Matter.Body.setVelocity(sim.gary2!.body, { x: 3.0, y: 0 });

  ticks(sim, 1);
  assert.ok(sim.gary.body.velocity.x > 3.2, `P1 should receive avalanche skim boost (got vx=${sim.gary.body.velocity.x})`);
  assert.ok(sim.gary2!.body.velocity.x > 3.2, `P2 should also receive avalanche skim boost without P1 locking it out (got vx=${sim.gary2!.body.velocity.x})`);
});

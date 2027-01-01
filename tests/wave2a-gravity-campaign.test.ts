import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import Matter from 'matter-js';
import { DAY_SHIFT_CAMPAIGN } from '../src/sim/campaigns';
import {
  CITATIONS,
  applyClimbWin,
  citationProgress,
  emptyCareerState,
  reconcileCareerFromRecords,
  type SprintRecordsSnapshot,
} from '../src/sim/citations';
import { ENERGY, GARY, POWERS, TICK_MS } from '../src/sim/config';
import { WingedHallMonitor } from '../src/sim/hazards/hall-monitor';
import { LavaVent } from '../src/sim/hazards/lava-bomb';
import { audacity } from '../src/sim/levels/mt-audacity';
import { computeCareerRank, getNextRankProgress } from '../src/sim/progression';
import { Ragdoll } from '../src/sim/ragdoll';
import { Sim } from '../src/sim/sim';
import { STORY_CASE_IDS, isStoryCaseId } from '../src/sim/story-state';
import { CareerStore } from '../src/ui/career-store';
import { FakeElement, withFakeDom } from './fake-dom';
import { SEED, makeTestLevel, run, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

// ------------------------------------------------------------------ 1. Gravity-agnostic physics

test('stationary Gary on a steep slope does not creep uphill under low (0.25) or zero (0) gravity', () => {
  const steepSlope = [
    { x: -200, y: 2000 },
    { x: 1400, y: 1200 }, // slope = atan(-800 / 1600) ≈ -0.464 rad (steep uphill right)
  ];

  for (const gravityY of [0.25, 0]) {
    const level = makeTestLevel({
      surface: steepSlope,
      start: { x: 400, y: 1700 - GARY.radius - 2 },
    });
    const sim = new Sim({ level, seed: SEED });
    sim.engine.gravity.y = gravityY;
    sim.gary.teleportTo(400, sim.terrain.heightAt(400) - GARY.radius, sim.now);
    sim.gary.lastGroundAt = sim.now;
    sim.gary.setState('pray', sim.now); // drive = 0 (planted boots)
    const startX = sim.gary.x;

    for (let i = 0; i < 60; i++) {
      sim.gary.setState('pray', sim.now);
      sim.gary.lastGroundAt = sim.now;
      sim.tick();
    }

    assert.ok(Number.isFinite(sim.gary.x) && Number.isFinite(sim.gary.y), `position finite at g=${gravityY}`);
    const uphillCreep = sim.gary.x - startX;
    assert.ok(
      uphillCreep < 2,
      `stationary Gary should not creep uphill at gravity.y=${gravityY} (moved +${uphillCreep.toFixed(2)} px)`,
    );
  }
});

test('drowned ragdoll does not launch out of a pond under low (0.25) or zero (0) gravity', () => {
  const pond = { x1: 200, x2: 500, surfaceY: 1800, bottomY: 1920 };
  const level = makeTestLevel({
    surface: [
      { x: -200, y: 1800 },
      { x: 200, y: 1800 },
      { x: 220, y: 1920 },
      { x: 480, y: 1920 },
      { x: 500, y: 1800 },
      { x: 1400, y: 1800 },
    ],
    ponds: [pond],
  });

  for (const gravityY of [0.25, 0]) {
    const sim = new Sim({ level, seed: SEED });
    sim.engine.gravity.y = gravityY;
    const rd = new Ragdoll(sim.world, {
      x: 350,
      y: 1860,
      angle: 0,
      facing: 1,
      vel: { x: 0, y: 0 },
      spin: 0,
      kind: 'drowned',
      now: sim.now,
    });
    sim.ragdoll = rd;

    let minTorsoY = Infinity;
    for (let i = 0; i < 120; i++) {
      sim.tick();
      const ty = rd.parts.torso.position.y;
      assert.ok(Number.isFinite(ty), `torso y must stay finite at gravity.y=${gravityY}`);
      minTorsoY = Math.min(minTorsoY, ty);
    }

    // Torso should stay in or right at the pond surface, never rocketing skyward above it.
    assert.ok(
      minTorsoY >= pond.surfaceY - 30,
      `drowned ragdoll launched out of pond at gravity.y=${gravityY} (minTorsoY=${minTorsoY.toFixed(1)}, surfaceY=${pond.surfaceY})`,
    );
    rd.destroy();
    sim.ragdoll = null;
  }
});

test('ballistic glance lookahead and Hall Monitor punt velocity stay finite under low and zero gravity', () => {
  const level = makeTestLevel({
    bears: [{ minX: 460, maxX: 520, y: 1778 }],
  });

  for (const gravityY of [0.25, 0]) {
    const sim = new Sim({ level, seed: SEED });
    sim.engine.gravity.y = gravityY;
    // Launch Gary cleanly high overhead of the bear to exercise predictRelevance() ballistic lookahead.
    sim.gary.teleportTo(360, 1600, sim.now);
    sim.gary.lastGroundAt = -1e9;
    Matter.Body.setVelocity(sim.gary.body, { x: 4.5, y: -1.5 });
    ticks(sim, 20);
    assert.ok(Number.isFinite(sim.gary.x) && Number.isFinite(sim.gary.y), `Gary pos finite at g=${gravityY}`);
    assert.ok(
      Number.isFinite(sim.gary.body.velocity.x) && Number.isFinite(sim.gary.body.velocity.y),
      `Gary vel finite at g=${gravityY}`,
    );
  }

  // Exercise Hall Monitor computePuntVelocity near an Audacity void under low & zero gravity.
  const firstVoid = audacity.voids[0];
  const monitorX = firstVoid.x2 + 120;
  const monitorLevel = makeTestLevel({
    audacity: true,
    surface: [
      { x: firstVoid.x1 - 400, y: firstVoid.deckY },
      { x: firstVoid.x2 + 600, y: firstVoid.deckY },
    ],
    start: { x: monitorX - 40, y: firstVoid.deckY - GARY.radius - 2 },
    hallMonitors: [{ minX: monitorX - 20, maxX: monitorX + 20, y: firstVoid.deckY - 40 }],
  });

  for (const gravityY of [0.25, 0]) {
    const sim = new Sim({ level: monitorLevel, seed: SEED });
    sim.engine.gravity.y = gravityY;
    const monitor = sim.hazardsOf(WingedHallMonitor)[0];
    assert.ok(monitor, 'expected Hall Monitor hazard');
    const puntVel = (
      monitor as unknown as { computePuntVelocity(g: typeof sim.gary): { vx: number; vy: number } }
    ).computePuntVelocity(sim.gary);
    assert.ok(
      Number.isFinite(puntVel.vx) && Number.isFinite(puntVel.vy),
      `Hall Monitor punt velocity must be finite at gravity.y=${gravityY} (got ${JSON.stringify(puntVel)})`,
    );
  }
});

test('LavaVent launchVelocity and arcPoints adapt to live Matter gravity including low, heavy, zero, and negative', () => {
  const level = makeTestLevel({
    lavaVents: [{ x: 300, targetOffsetX: 200, fromX: 0, toX: 800 }],
  });
  const sim = new Sim({ level, seed: SEED });
  const vent = sim.hazardsOf(LavaVent)[0];
  assert.ok(vent, 'expected LavaVent hazard');

  sim.engine.gravity.y = 1;
  const normal = vent.launchVelocity();
  sim.engine.gravity.y = 0.25;
  const low = vent.launchVelocity();
  sim.engine.gravity.y = 2;
  const heavy = vent.launchVelocity();

  assert.ok(heavy.vy < normal.vy && normal.vy < low.vy, 'higher gravity requires a steeper upward initial vy');
  assert.ok(vent.arcPoints()[7].y < 0 || Number.isFinite(vent.arcPoints()[7].y));

  // Verify the midpoint height adapts cleanly between low and heavy gravity.
  sim.engine.gravity.y = 0.25;
  const lowArc = vent.arcPoints();
  sim.engine.gravity.y = 2;
  const heavyArc = vent.arcPoints();
  const mid = Math.floor(lowArc.length / 2);
  assert.ok(heavyArc[mid].y < lowArc[mid].y, 'heavy gravity arc should peak higher to hit the same target');

  // Zero and negative gravity degrade gracefully to a straight linear trajectory (g = 0).
  const start = vent.launchPos;
  const end = vent.targetPos;
  for (const g of [0, -0.5]) {
    sim.engine.gravity.y = g;
    const v = vent.launchVelocity();
    const expectedVy = (end.y - start.y) / v.ticks;
    assert.ok(Math.abs(v.vy - expectedVy) < 1e-6, `gravity.y=${g} should yield linear vy`);
    const arc = vent.arcPoints();
    assert.ok(arc.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y)));
    assert.ok(Math.abs(arc[arc.length - 1].y - end.y) < 1e-6, `gravity.y=${g} arc should land at target y`);
  }
});

// ------------------------------------------------------------------ 2. Campaign-scoped progression & citations

test('a synthetic 7th Night Shift level outside DAY_SHIFT_CAMPAIGN does not break Day Shift citations or ranks', () => {
  const withNightShift = [...DAY_SHIFT_CAMPAIGN.levelIds, 'mt-moonshot'];

  // Static citation targetCount stays locked to Day Shift (6), never inflated by Mountain #7.
  for (const id of ['bronze-sprinter', 'gold-standard', 'sunset-legend'] as const) {
    const def = CITATIONS.find((c) => c.id === id);
    assert.ok(def);
    assert.equal(def.targetCount, DAY_SHIFT_CAMPAIGN.levelIds.length);
  }

  // Story cases stay strictly Day Shift.
  assert.deepEqual([...STORY_CASE_IDS], [...DAY_SHIFT_CAMPAIGN.levelIds]);
  assert.equal(isStoryCaseId('mt-moonshot'), false);
  assert.equal(isStoryCaseId('mt-audacity'), true);

  const dayShiftCleared = {
    ...emptyCareerState(),
    campaignClears: [...DAY_SHIFT_CAMPAIGN.levelIds],
    claimedRanks: [1, 2, 3, 4, 5, 6],
  };

  const bronzeAllDayShift: SprintRecordsSnapshot = Object.fromEntries(
    DAY_SHIFT_CAMPAIGN.levelIds.map((id) => [id, { medal: 'bronze' }]),
  );
  const goldAllDayShift: SprintRecordsSnapshot = Object.fromEntries(
    DAY_SHIFT_CAMPAIGN.levelIds.map((id) => [id, { medal: 'gold' }]),
  );
  const deityAllDayShift: SprintRecordsSnapshot = Object.fromEntries(
    DAY_SHIFT_CAMPAIGN.levelIds.map((id) => [id, { medal: 'deity' }]),
  );

  // Ranks R7 / R8 / R9 still unlock when allLevelIds includes a 7th Night Shift peak with no record.
  assert.equal(computeCareerRank(dayShiftCleared, bronzeAllDayShift, withNightShift).rank, 7);
  assert.equal(computeCareerRank(dayShiftCleared, goldAllDayShift, withNightShift).rank, 8);
  assert.equal(computeCareerRank(dayShiftCleared, deityAllDayShift, withNightShift).rank, 9);

  // If allLevelIds has no Day Shift levels at all, computeCareerRank matches getNextRankProgress fallback.
  assert.equal(computeCareerRank(dayShiftCleared, bronzeAllDayShift, ['mt-moonshot']).rank, 7);
  assert.equal(computeCareerRank(dayShiftCleared, goldAllDayShift, ['mt-moonshot']).rank, 8);
  assert.equal(computeCareerRank(dayShiftCleared, deityAllDayShift, ['mt-moonshot']).rank, 9);

  const nextProg = getNextRankProgress(dayShiftCleared, bronzeAllDayShift, withNightShift);
  assert.ok(nextProg);
  assert.equal(nextProg.nextRank.rank, 8);
  assert.equal(nextProg.medalTarget, DAY_SHIFT_CAMPAIGN.levelIds.length);

  // Citation progress & unlocks ignore the 7th Night Shift level even when passed in allLevelIds.
  const progBronze = citationProgress(dayShiftCleared, 'bronze-sprinter', bronzeAllDayShift, withNightShift);
  assert.equal(progBronze.current, 6);
  assert.equal(progBronze.target, 6);
  assert.equal(progBronze.done, true);

  const winRes = applyClimbWin(dayShiftCleared, {
    levelId: 'mt-audacity',
    deaths: 0,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: { ironGary: true },
    bestDevotionStreak: 0,
    sprintRecords: deityAllDayShift,
    allLevelIds: withNightShift,
    mode: 'sprint',
    officialSprint: true,
  });
  assert.ok(winRes.newlyUnlocked.includes('bronze-sprinter'));
  assert.ok(winRes.newlyUnlocked.includes('gold-standard'));
  assert.ok(winRes.newlyUnlocked.includes('silver-ascension'));
  assert.ok(winRes.newlyUnlocked.includes('sunset-legend'));
  assert.equal(computeCareerRank(winRes.state, deityAllDayShift, withNightShift).rank, 9);

  const reconciled = reconcileCareerFromRecords(dayShiftCleared, {}, goldAllDayShift, withNightShift);
  assert.ok(reconciled.newlyUnlocked.includes('bronze-sprinter'));
  assert.ok(reconciled.newlyUnlocked.includes('gold-standard'));
});

// ------------------------------------------------------------------ 3. powers.resyncClock() & debugSetClock()

test('powers.resyncClock() shifts pending boulder drops and resets pad.bouncedAt on clock rollback', () => {
  const sim = new Sim({
    level: makeTestLevel(),
    seed: SEED,
    loadout: ['gust', 'boulder', 'nimbus'],
  });
  run(sim, 5); // sim.now ≈ 5000 ms
  sim.powers.energy = ENERGY.max;

  const castAt = sim.now;
  sim.powers.dropBoulder(sim.gary.x + 120);
  const pad = sim.powers.summonNimbus(sim.gary.x + 40, sim.gary.y + 10);
  assert.ok(pad);
  assert.equal(sim.powers.pending.length, 1);

  // Advance partway through the boulder windup (150 ms) and record a bounce on the Nimbus pad.
  ticks(sim, 3);
  assert.equal(sim.powers.pending.length, 1);
  const remainingBefore = sim.powers.pending[0].at - sim.now;
  assert.ok(remainingBefore > 0 && remainingBefore < POWERS.boulder.windupMs);
  pad.bouncedAt.set(sim.gary.body, sim.now);
  assert.equal(pad.bouncedAt.get(sim.gary.body), sim.now);
  assert.ok(castAt >= 4900);

  // Rewind the clock sharply via debugSetClock(500).
  sim.debugSetClock(500);
  assert.equal(sim.now, 500);
  assert.equal(sim.powers.pending.length, 1);
  assert.ok(
    Math.abs(sim.powers.pending[0].at - (500 + remainingBefore)) < 1,
    `pending boulder drop should shift to 500 + ${remainingBefore}, got ${sim.powers.pending[0].at}`,
  );
  assert.equal(
    pad.bouncedAt.get(sim.gary.body),
    undefined,
    'pad.bouncedAt must clear on clock rollback so bodies can bounce immediately',
  );

  // Stepping slightly past remainingBefore should spawn the sky boulder promptly (never stuck at t=5000+).
  const ticksToDrop = Math.ceil(remainingBefore / TICK_MS) + 2;
  ticks(sim, ticksToDrop);
  assert.equal(sim.powers.pending.length, 0, 'shifted pending boulder should drop on schedule');
});

test('debugSetClock() resyncs world rules, quip triggers, pending trigger fires, and hazard ignore timers', () => {
  const level = makeTestLevel({
    worldRules: [{ kind: 'gravityTide', initialPole: 'heavy', cooldownMs: 3000 }],
    bears: [{ minX: 500, maxX: 560, y: 1778 }],
    quipTriggers: [
      { x: 100, text: 'once only', once: true },
      { x: 160, text: 'repeatable', once: false },
    ],
  });
  const sim = new Sim({ level, seed: SEED });
  run(sim, 4); // sim.now ≈ 4000 ms

  // Trigger Gravity Tide cooldown, future quip timestamps, pending trigger fire, and hazard ignore window.
  assert.equal(sim.dispatchWorldAction({ type: 'toggleTide' }), true);
  assert.equal(sim.dispatchWorldAction({ type: 'toggleTide' }), false, 'on cooldown before rollback');

  sim.firedQuipAt.set(0, sim.now);
  sim.firedQuipAt.set(1, sim.now);
  sim.pendingTriggerFires.push({ fireAt: sim.now + 400, targetId: 'gate-1' });
  const bear = sim.hazards.find((h) => h.kind === 'bear')!;
  bear.ignoredUntil = sim.now + 500;

  // Rewind clock to 200 ms.
  sim.debugSetClock(200);
  assert.equal(sim.now, 200);

  // World rule cooldown cleared.
  assert.equal(sim.dispatchWorldAction({ type: 'toggleTide' }), true, 'world rule must not lock out after clock rollback');

  // Once-only quip remains recorded (clamped to <= next), repeatable quip cleared so it can refire.
  assert.equal(sim.firedQuipAt.get(0), 200);
  assert.equal(sim.firedQuipAt.has(1), false);

  // Pending trigger fire shifted cleanly to 200 + 400 = 600.
  assert.equal(sim.pendingTriggerFires.length, 1);
  assert.ok(Math.abs(sim.pendingTriggerFires[0].fireAt - 600) < 1);

  // Hazard ignore remaining window preserved at 200 + 500 = 700.
  assert.ok(Math.abs(bear.ignoredUntil - 700) < 1);
});

// ------------------------------------------------------------------ 4. ClimbSession polish

test('ClimbSession does not double-roll Shuffle skin between onPrepareLevel and onDeploy, and aborts openingDef.prepare', async () => {
  await withFakeDom(async () => {
    const { ClimbSession } = await import('../src/app/climb-session');
    const container = new FakeElement('div') as unknown as HTMLElement;
    const career = new CareerStore();
    career.grantStars(500);
    assert.equal(career.buySkin('tourist'), true);
    assert.equal(career.buySkin('beekeeper'), true);
    assert.equal(career.setShuffleUnlocked(true), true);

    const skinCalls: string[] = [];
    let openingPrepareCalls = 0;
    let observedSignal: AbortSignal | null = null;
    let releasePrepare: (() => void) | null = null;

    const session = new ClimbSession({
      container,
      career,
      audio: {
        menu: { play() {} },
        prepareLevel() {},
        prepareTrack: () => Promise.resolve(null),
        prepareEnding: () => Promise.resolve(null),
        playEndingCutsceneMusic() {},
        setMode() {},
        update() {},
        onEvents() {},
        playCutsceneCue() {},
        footstep() {},
      },
      settings: { value: { sprintGhost: false, autoPause: false, climbSpeed: 1 } as never },
      restartWipe: { covering: false, cancel() {}, run(cb) { cb(); } },
      reducedMotion: () => false,
      editor: {
        isPlaytesting: false,
        editor: null,
        customLevelDef: null,
        activeCustomDoc: null,
        activeCommunityCourse: null,
        closeEditorIfOpen() {},
        clearCustomCourse() {},
        recordCommunityAttemptIfActive() {},
        recordCommunityClear() {},
        onPlaytestSimEvents() {},
        restartPlaytest() {},
      },
      resetClock() {},
      getDebugTools: () => undefined,
      canRecordClean: true,
      initialLevelId: 'mt-blunder',
      invincibleParam: false,
      infFaithParam: false,
      initialMode: 'casual',
      initialModifiers: {},
      skipTitle: false,
      editorRequested: false,
    });

    session.attach({
      renderer: {
        canvas: {} as HTMLCanvasElement,
        renderer: {} as never,
        footContact: undefined,
        holdPorch: false,
        setSim() {},
        async prepareSim() {},
        render() {},
        setGarySkin(skinId: string) { skinCalls.push(skinId); },
        setSprintGhost() {},
        onEvents() {},
        playRestartArrival() {},
        visibleDiscoveries: () => [],
        garyHeadScreen: () => ({ x: 0.5, y: 0.5 }),
      },
      hud: {
        reset() {},
        setLoadout() {},
        setCinemascope() {},
        setSprintReference() {},
        showCitationToast() {},
        onEvents() {},
      },
      input: { paused: false, reset() {} },
      pause: {
        paused: false,
        onTitleScreen: false,
        isLoading: false,
        canRestart: true,
        resume() {},
        selectLevel() {},
        getLoadout: () => ['gust', 'earth', 'boulder'],
        getAllBests: () => ({}),
        getSprintBest: () => null,
        getAllSprintBests: () => ({}),
        recordClimb() {},
        setLatestUnlocks() {},
        setCutsceneActive() {},
        setEditorActive() {},
        captureSummaryPhoto() {},
        openSummary() {},
        showSummary() {},
        clearCoopInput() {},
        setSprintLeaderboardState() {},
      },
      storyDirector: {
        isBusy: false,
        isFilmOpen: false,
        registry: {
          register() {},
          async resolve(id: string) {
            return {
              id,
              duration: 1,
              prepare(_ctx: unknown, signal: AbortSignal) {
                openingPrepareCalls++;
                observedSignal = signal;
                return new Promise<void>((resolve) => {
                  releasePrepare = resolve;
                  signal.addEventListener('abort', () => resolve(), { once: true });
                });
              },
              mount() {},
              update() {},
              dispose() {},
            };
          },
        },
        checkEligibility: () => ({ play: true, reason: 'ok' }),
        subscribeState: () => () => {},
        cancelAll() {},
        beginCeremony: () => () => {},
        playDefinition: async () => {},
        playById: async () => {},
        playLazy: async () => {},
        openArchives: async () => {},
      } as never,
      promotionCeremony: { isOpen: false, play: () => false, destroy() {} },
      title: { titleIsActive: () => false, clearRunCallback() {}, clearTitleQuip() {}, disposeTitle() {}, setRunCallback() {} },
      requisition: { open: false, show() {}, close() {} },
      bindListeners: false,
    });

    // 1. Start onPrepareLevel on mt-blunder (has opening film 002A); abort via onTitle() while prepare() is awaiting.
    const preparePromise = session.onPrepareLevel({}, 'mt-blunder', () => {}, 'casual');
    for (let i = 0; i < 10 && !observedSignal; i++) {
      await Promise.resolve();
    }
    assert.equal(openingPrepareCalls, 1);
    assert.ok(observedSignal, 'openingDef.prepare must receive an AbortSignal');
    assert.equal((observedSignal as AbortSignal).aborted, false);

    // Transitioning to title must immediately abort the in-flight opening prepare signal.
    session.onTitle();
    assert.equal((observedSignal as AbortSignal).aborted, true, 'session transition must abort openingDef.prepare');
    await preparePromise;
    assert.equal(session.preparedOpening, null, 'aborted opening prepare must not populate preparedOpening');

    // 2. Verify Shuffle skin rolls ONCE across onPrepareLevel -> onDeploy (no double-roll).
    skinCalls.length = 0;
    observedSignal = null;
    releasePrepare = null;
    const secondPrepare = session.onPrepareLevel({}, 'mt-blunder', () => {}, 'casual');
    for (let i = 0; i < 10 && !releasePrepare; i++) {
      await Promise.resolve();
    }
    (releasePrepare as (() => void) | null)?.();
    await secondPrepare;
    const skinAfterPrepare = session.activeClimbSkin;
    assert.equal(skinCalls.length, 1, 'onPrepareLevel should roll Shuffle skin exactly once');

    session.onDeploy({}, 'mt-blunder', 'casual');
    assert.equal(
      session.activeClimbSkin,
      skinAfterPrepare,
      'onDeploy immediately following onPrepareLevel must not double-roll Shuffle skin',
    );
    assert.equal(skinCalls.length, 1, 'renderer.setGarySkin should not be called a second time on deploy');

    // 3. Verify isCancelled() callback also aborts an in-flight openingDef.prepare.
    let cancelled = false;
    observedSignal = null;
    releasePrepare = null;
    const cancelPrepare = session.onPrepareLevel(
      {},
      'mt-blunder',
      () => {},
      'casual',
      undefined,
      () => cancelled,
    );
    for (let i = 0; i < 10 && !observedSignal; i++) {
      await Promise.resolve();
    }
    assert.ok(observedSignal);
    assert.equal((observedSignal as AbortSignal).aborted, false);
    cancelled = true;
    await cancelPrepare;
    assert.equal((observedSignal as AbortSignal).aborted, true, 'isCancelled() becoming true must abort openingDef.prepare');
    assert.equal(session.preparedOpening, null);
  });
});

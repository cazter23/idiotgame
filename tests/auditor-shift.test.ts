import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import { AUDITOR_SHIFT, GARY, POWERS, TICK_MS } from '../src/sim/config';
import { LEVELS } from '../src/sim/level';
import {
  AuditorLureSign,
  auditorCrosswindStrength,
  evaluateAuditorMatch,
  resolveAuditorGoalX,
  swapAuditorShiftForRound2,
  type AuditorRoundResult,
  type AuditorShiftConfig,
} from '../src/sim/auditor-shift';
import { Sim } from '../src/sim/sim';
import { CareerStore } from '../src/ui/career-store';
import { BESTS_KEY, RunSummary } from '../src/ui/run-summary';
import { SettingsStore } from '../src/ui/settings';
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

function makeAuditorSim(
  config: Partial<AuditorShiftConfig> = {},
  levelOverrides: Parameters<typeof makeTestLevel>[0] = {},
) {
  const fullConfig: AuditorShiftConfig = {
    guardianActor: 1,
    auditorActor: 2,
    shiftLength: 'full',
    round: 1,
    ...config,
  };
  return new Sim({
    level: makeTestLevel(levelOverrides),
    seed: 77,
    startX: 200,
    loadout: ['gust', 'earth', 'boulder'],
    auditorShift: fullConfig,
  });
}

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  return found;
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  return found;
}

test('Audit Budget spend/regen, 3 s post-respawn spawn-protection lockout, and solo/Co-Op zero-regression', () => {
  // Solo and Co-Op sims have zero Auditor runtime overhead.
  const solo = new Sim({ level: makeTestLevel(), seed: 1 });
  assert.equal(solo.auditor, undefined);
  assert.equal(solo.isLocalMp, false);
  assert.equal(solo.castAuditor('lure', { kind: 'spot', x: 250, y: 500 }, 2), false);

  const coop = new Sim({ level: makeTestLevel(), seed: 1, coop: { ruleset: 'split' } });
  assert.equal(coop.auditor, undefined);
  assert.equal(coop.isLocalMp, true);

  const sim = makeAuditorSim();
  assert.ok(sim.auditor);
  assert.equal(sim.isLocalMp, true);
  assert.equal(sim.auditor.budget, AUDITOR_SHIFT.budgetStart);

  // Spend budget on a Lure Sign and verify independent Faith bar + budget regen.
  const faithBefore = sim.powers.energy;
  const placed = sim.castAuditor('lure', { kind: 'spot', x: sim.gary.x + 120, y: sim.gary.y }, 2);
  assert.equal(placed, true);
  assert.equal(sim.auditor.budget, AUDITOR_SHIFT.budgetStart - AUDITOR_SHIFT.lureCost);
  assert.equal(sim.powers.energy, faithBefore, 'Auditor cast must never spend Guardian Faith');

  // Cannot cast when budget is below cost -> emits Auditor denied event and no-ops.
  sim.auditor.budget = 10;
  sim.drainEvents();
  const deniedCast = sim.castAuditor('lure', { kind: 'spot', x: sim.gary.x + 140, y: sim.gary.y }, 2);
  assert.equal(deniedCast, false);
  const deniedEv = sim.drainEvents().find((e) => e.type === 'denied');
  assert.ok(deniedEv && deniedEv.type === 'denied' && deniedEv.auditor === true && deniedEv.actor === 2);

  // Passive regeneration over 1 second (60 ticks) restores budgetRegenPerSec.
  const beforeRegen = sim.auditor.budget;
  ticks(sim, 60);
  assert.ok(
    Math.abs(sim.auditor.budget - (beforeRegen + AUDITOR_SHIFT.budgetRegenPerSec)) < 0.25,
    `expected ~${beforeRegen + AUDITOR_SHIFT.budgetRegenPerSec}, got ${sim.auditor.budget}`,
  );

  // Kill Gary and wait for respawn -> 3000 ms spawn protection locks all Auditor abilities.
  sim.auditor.budget = 100;
  sim.killGary('Test fall.', 'splat', true);
  const respawnTicks = Math.ceil((GARY.respawnMs + 100) / TICK_MS);
  let respawned = false;
  for (let i = 0; i < respawnTicks; i++) {
    sim.tick();
    if (sim.drainEvents().some((e) => e.type === 'respawn')) {
      respawned = true;
      break;
    }
  }
  assert.equal(respawned, true);
  assert.equal(sim.gary.alive, true);
  assert.ok(sim.auditor.spawnGraceUntil >= sim.now + AUDITOR_SHIFT.spawnGraceMs - TICK_MS);

  // During 3 s grace: Crosswind, Lure, and Form 27B all fail with Auditor denied cue.
  sim.drainEvents();
  assert.equal(
    sim.castAuditor('crosswind', { kind: 'drag', x0: sim.gary.x, y0: sim.gary.y, x1: sim.gary.x - 100, y1: sim.gary.y }, 2),
    false,
  );
  assert.equal(sim.castAuditor('lure', { kind: 'spot', x: sim.gary.x + 100, y: sim.gary.y }, 2), false);
  assert.equal(sim.castAuditor('form27b', { kind: 'spot', x: sim.gary.x, y: sim.gary.y }, 2), false);
  const graceDenied = sim.drainEvents().filter((e) => e.type === 'denied' && e.auditor === true);
  assert.equal(graceDenied.length, 3);
  assert.equal(sim.auditor.budget, 100);

  // Advance past 3000 ms grace -> Auditor casts work again.
  ticks(sim, Math.ceil((AUDITOR_SHIFT.spawnGraceMs + 100) / TICK_MS));
  assert.equal(sim.castAuditor('lure', { kind: 'spot', x: sim.gary.x + 120, y: sim.gary.y }, 2), true);
});

test('Crosswind impulse & cap, FREE HUGS Lure Sign attraction + Boulder smash + expiry, and Form 27B jam + cooldown', () => {
  const sim = makeAuditorSim();
  sim.auditor!.budget = 100;
  ticks(sim, 30);

  // 1) Crosswind strength is capped at 55% of Guardian Gust max strength and emits tagged event.
  const hugeDrag = 1000;
  const expectedCap = POWERS.gust.maxStrength * AUDITOR_SHIFT.crosswindMaxFraction;
  assert.equal(auditorCrosswindStrength(hugeDrag), expectedCap);
  const vxBefore = sim.gary.body.velocity.x;
  sim.drainEvents();
  const castWind = sim.castAuditor(
    'crosswind',
    { kind: 'drag', x0: sim.gary.x, y0: sim.gary.y, x1: sim.gary.x - hugeDrag, y1: sim.gary.y },
    2,
  );
  assert.equal(castWind, true);
  const gustEv = sim.drainEvents().find((e) => e.type === 'gust');
  assert.ok(gustEv && gustEv.type === 'gust');
  assert.equal(gustEv.auditor, true);
  assert.equal(gustEv.actor, 2);
  assert.ok(Math.abs(gustEv.strength - expectedCap) < 1e-6);
  assert.ok(sim.gary.body.velocity.x < vxBefore - 2, 'Crosswind should nudge Gary backward');
  assert.equal(sim.auditor!.stats.crosswinds, 1);

  // 2) FREE HUGS Lure Sign attracts Gary within range and can be smashed early by Guardian Boulder.
  const lureSim = makeAuditorSim();
  lureSim.auditor!.budget = 100;
  lureSim.powers.energy = 100;
  ticks(lureSim, 90);
  const signX = lureSim.gary.x + 140;
  assert.equal(lureSim.castAuditor('lure', { kind: 'spot', x: signX, y: lureSim.gary.y }, 2), true);
  assert.ok(lureSim.auditor!.lureSign instanceof AuditorLureSign);

  // Gary telegraphs '?' -> '!' and obsesses over the FREE HUGS sign.
  let noticed = false;
  let obsessed = false;
  for (let i = 0; i < 120; i++) {
    lureSim.tick();
    lureSim.drainEvents();
    if (lureSim.gary.target?.kind === 'lureSign') {
      if (lureSim.gary.state === 'notice') noticed = true;
      if (lureSim.gary.state === 'obsess') {
        obsessed = true;
        break;
      }
    }
  }
  assert.equal(noticed, true, 'Gary should telegraph "?" on the FREE HUGS sign');
  assert.equal(obsessed, true, 'Gary should sprint toward the FREE HUGS sign');

  // Guardian drops a Sky Boulder on the sign -> smashes early before 5 s expiry.
  lureSim.powers.cast('boulder', { kind: 'spot', x: signX, y: lureSim.gary.y }, 1);
  let smashed = false;
  for (let i = 0; i < 90; i++) {
    lureSim.tick();
    const evs = lureSim.drainEvents();
    if (evs.some((e) => e.type === 'auditorLure' && e.kind === 'smash')) {
      smashed = true;
      break;
    }
  }
  assert.equal(smashed, true, 'Guardian Sky Boulder should smash the FREE HUGS sign early');
  assert.equal(lureSim.auditor!.lureSign, null);

  // Lure Sign expiry after 5000 ms (and max 1 active at a time: casting a new one replaces the old one).
  const expSim = makeAuditorSim();
  expSim.auditor!.budget = 100;
  assert.equal(expSim.castAuditor('lure', { kind: 'spot', x: 600, y: 500 }, 2), true);
  const firstId = expSim.auditor!.lureSign!.id;
  assert.equal(expSim.castAuditor('lure', { kind: 'spot', x: 700, y: 500 }, 2), true);
  assert.notEqual(expSim.auditor!.lureSign!.id, firstId, 'casting a second lure sign replaces the first');
  assert.equal(expSim.hazards.filter((h) => h.kind === 'lureSign' && !h.removed).length, 1);
  const expEvents = ticks(expSim, Math.ceil((AUDITOR_SHIFT.lureDurationMs + 100) / TICK_MS));
  assert.ok(expEvents.some((e) => e.type === 'auditorLure' && e.kind === 'expire'));
  assert.equal(expSim.auditor!.lureSign, null);

  // 3) Form 27B jams the most recently cast Guardian power (including Gust) for 4 s with 10 s cooldown.
  const jamSim = makeAuditorSim();
  jamSim.auditor!.budget = 100;
  jamSim.powers.energy = 100;
  // Before Guardian casts anything, Form 27B defaults to the first equipped spot power ('earth').
  assert.equal(jamSim.castAuditor('form27b', { kind: 'spot', x: 200, y: 400 }, 2), true);
  assert.equal(jamSim.auditor!.form27BJammed?.kind, 'earth');
  assert.equal(jamSim.powers.isSuspended('earth'), true);

  // Cooldown blocks immediate recast for 10 s.
  jamSim.auditor!.budget = 100;
  jamSim.drainEvents();
  assert.equal(jamSim.castAuditor('form27b', { kind: 'spot', x: 200, y: 400 }, 2), false);
  assert.ok(jamSim.drainEvents().some((e) => e.type === 'denied' && e.auditor === true));

  // After 4 s jam expires, earth is usable again; after 10 s cooldown expires, Form 27B can jam Gust!
  ticks(jamSim, Math.ceil((AUDITOR_SHIFT.form27BDurationMs + 100) / TICK_MS));
  assert.equal(jamSim.powers.isSuspended('earth'), false);
  ticks(jamSim, Math.ceil((AUDITOR_SHIFT.form27BCooldownMs - AUDITOR_SHIFT.form27BDurationMs + 100) / TICK_MS));

  // Guardian casts Gust -> lastGuardianPower becomes 'gust' -> Form 27B jams Gust for 4 s!
  jamSim.powers.energy = 100;
  jamSim.auditor!.budget = 100;
  jamSim.powers.cast('gust', { kind: 'drag', x0: 200, y0: 400, x1: 280, y1: 400 }, 1);
  assert.equal(jamSim.lastGuardianPower, 'gust');
  assert.equal(jamSim.castAuditor('form27b', { kind: 'spot', x: 200, y: 400 }, 2), true);
  assert.equal(jamSim.auditor!.form27BJammed?.kind, 'gust');
  assert.equal(jamSim.powers.isSuspended('gust'), true);

  // Attempting to cast jammed Gust fails and emits denied without spending Faith.
  const faithBeforeJammedGust = jamSim.powers.energy;
  jamSim.drainEvents();
  jamSim.powers.cast('gust', { kind: 'drag', x0: 200, y0: 400, x1: 280, y1: 400 }, 1);
  assert.equal(jamSim.powers.energy, faithBeforeJammedGust);
  assert.ok(jamSim.drainEvents().some((e) => e.type === 'denied' && !e.auditor));

  // Solo/Mt. Audacity suspend() still protects Gust (never suspends Gust).
  const soloCheck = new Sim({ level: makeTestLevel(), seed: 5 });
  soloCheck.powers.suspend('earth', soloCheck.now + 5000);
  assert.equal(soloCheck.powers.isSuspended('earth'), true);
  assert.equal(soloCheck.powers.isSuspended('gust'), false);
});

test('2-round scoring: fewest deaths, time tiebreak, 10-death mercy cap, Round 2 early cutoff, and Quick Shift 2-checkpoint goal', () => {
  const mkResult = (overrides: Partial<AuditorRoundResult>): AuditorRoundResult => ({
    round: 1,
    guardianActor: 1,
    auditorActor: 2,
    deaths: 1,
    timeMs: 45_000,
    shrines: 2,
    progress: 1,
    reachedGoal: true,
    mercyEnded: false,
    earlyCutoff: false,
    auditorStats: { crosswinds: 2, lures: 1, form27bs: 1, budgetSpent: 130 },
    ...overrides,
  });

  // Fewest deaths wins.
  const byDeaths = evaluateAuditorMatch(
    mkResult({ round: 1, guardianActor: 1, auditorActor: 2, deaths: 1, timeMs: 60_000 }),
    mkResult({ round: 2, guardianActor: 2, auditorActor: 1, deaths: 3, timeMs: 30_000 }),
  );
  assert.equal(byDeaths.winner, 1);
  assert.equal(byDeaths.reason, 'deaths');
  assert.equal(byDeaths.stampFor(1), 'PROMOTED');
  assert.equal(byDeaths.stampFor(2), 'AUDITED OUT');

  // Time tiebreak on equal deaths.
  const byTime = evaluateAuditorMatch(
    mkResult({ round: 1, guardianActor: 1, auditorActor: 2, deaths: 2, timeMs: 52_000 }),
    mkResult({ round: 2, guardianActor: 2, auditorActor: 1, deaths: 2, timeMs: 48_500 }),
  );
  assert.equal(byTime.winner, 2);
  assert.equal(byTime.reason, 'time');
  assert.equal(byTime.stampFor(2), 'PROMOTED');
  assert.equal(byTime.stampFor(1), 'AUDITED OUT');

  // Both hit 10-death mercy cap -> furthest progress wins; equal progress -> HUNG TRIBUNAL.
  const bothMercyProgress = evaluateAuditorMatch(
    mkResult({ round: 1, guardianActor: 1, auditorActor: 2, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.42 }),
    mkResult({ round: 2, guardianActor: 2, auditorActor: 1, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.68 }),
  );
  assert.equal(bothMercyProgress.winner, 2);
  assert.equal(bothMercyProgress.reason, 'progress');

  const hung = evaluateAuditorMatch(
    mkResult({ round: 1, guardianActor: 1, auditorActor: 2, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.5 }),
    mkResult({ round: 2, guardianActor: 2, auditorActor: 1, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.5 }),
  );
  assert.equal(hung.hungTribunal, true);
  assert.equal(hung.winner, null);
  assert.equal(hung.stampFor(1), 'HUNG TRIBUNAL');
  assert.equal(hung.stampFor(2), 'HUNG TRIBUNAL');

  // 10-death mercy cap ends round immediately in Sim.
  const mercySim = makeAuditorSim({ round: 1 });
  for (let d = 0; d < AUDITOR_SHIFT.mercyDeathCap; d++) {
    if (!mercySim.gary.alive) {
      for (let t = 0; t < 240 && !mercySim.gary.alive; t++) mercySim.tick();
      mercySim.drainEvents();
    }
    mercySim.killGary('Test casualty.', 'splat', true);
  }
  const mercyEvents = mercySim.drainEvents();
  assert.ok(mercyEvents.some((e) => e.type === 'auditorRoundEnd' && e.reason === 'mercy'));
  assert.equal(mercySim.auditor!.roundEnded, true);
  assert.equal(mercySim.auditor!.mercyEnded, true);
  assert.equal(mercySim.deaths, AUDITOR_SHIFT.mercyDeathCap);

  // Round 2 early cutoff: when R1 finished cleanly with 1 death, R2 ends immediately on 2nd death!
  const r1Config: AuditorShiftConfig = { guardianActor: 1, auditorActor: 2, shiftLength: 'full', round: 1 };
  const r1Result = mkResult({ round: 1, guardianActor: 1, auditorActor: 2, deaths: 1, reachedGoal: true, mercyEnded: false });
  const r2Config = swapAuditorShiftForRound2(r1Config, r1Result);
  assert.equal(r2Config.guardianActor, 2);
  assert.equal(r2Config.auditorActor, 1);
  assert.equal(r2Config.targetDeaths, 1);
  assert.equal(r2Config.round1Clean, true);

  const cutoffSim = makeAuditorSim(r2Config);
  cutoffSim.killGary('Death 1.', 'splat', true);
  assert.equal(cutoffSim.auditor!.roundEnded, false, 'tying R1 deaths should NOT trigger early cutoff');
  for (let t = 0; t < 240 && !cutoffSim.gary.alive; t++) cutoffSim.tick();
  cutoffSim.drainEvents();
  cutoffSim.killGary('Death 2.', 'splat', true);
  const cutoffEvents = cutoffSim.drainEvents();
  assert.ok(cutoffEvents.some((e) => e.type === 'auditorRoundEnd' && e.reason === 'cutoff'));
  assert.equal(cutoffSim.auditor!.roundEnded, true);
  assert.equal(cutoffSim.auditor!.earlyCutoff, true);

  // Quick Shift finishes at the checkpoint closest to 42% of the climb (or summit if < 2 checkpoints).
  const levelWithCps = makeTestLevel({
    summitX: 1600,
    checkpoints: [{ x: 500 }, { x: 900 }, { x: 1300 }],
  });
  assert.equal(resolveAuditorGoalX(levelWithCps, 'quick'), 500);
  assert.equal(resolveAuditorGoalX(levelWithCps, 'full'), 1600);
  const levelWith1Cp = makeTestLevel({ summitX: 1600, checkpoints: [{ x: 500 }] });
  assert.equal(resolveAuditorGoalX(levelWith1Cp, 'quick'), 1600);

  const quickGoalX = resolveAuditorGoalX(levelWithCps, 'quick');
  const quickSim = new Sim({
    level: levelWithCps,
    seed: 12,
    startX: quickGoalX - 40,
    auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 },
  });
  let wonQuick = false;
  for (let i = 0; i < 180; i++) {
    quickSim.tick();
    const evs = quickSim.drainEvents();
    if (evs.some((e) => e.type === 'auditorRoundEnd' && e.reason === 'goal')) {
      wonQuick = true;
      break;
    }
  }
  assert.equal(wonQuick, true, 'Quick Shift should end as soon as Gary crosses the Quick Shift goal checkpoint');
  assert.ok(quickSim.gary.x < levelWithCps.summitX, 'Quick Shift finishes well before the full summit');
});

test('Auditor Shift maintains complete solo isolation and runs Round 1 -> Shift Change -> Round 2 -> Audit Verdict', async () => {
  const dom = installFakeDom();
  try {
    const { ClimbSession } = await import('../src/app/climb-session');
    const career = new CareerStore();
    const priorBest = JSON.stringify({ tutorial: { fastestMs: 55555, fewestDeaths: 0 } });
    localStorage.setItem(BESTS_KEY, priorBest);
    const beforeCareer = JSON.stringify(career.value);
    (career as unknown as { recordWin: () => void }).recordWin = () => {
      throw new Error('Auditor Shift must not call career.recordWin');
    };
    (career as unknown as { recordSimEvents: () => void }).recordSimEvents = () => {
      throw new Error('Auditor Shift must not call career.recordSimEvents');
    };

    const intermissions: AuditorRoundResult[] = [];
    const verdicts: Array<{ r1: AuditorRoundResult; r2: AuditorRoundResult }> = [];
    let prepareSimCalls = 0;
    let setSimCalls = 0;
    const requisition = { open: false, show() { this.open = true; }, close() { this.open = false; } };
    const session = new ClimbSession({
      container: new FakeElement('div') as unknown as HTMLElement,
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
      restartWipe: { covering: false, cancel() {}, run(fn) { fn(); } },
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
      initialLevelId: 'tutorial',
      invincibleParam: false,
      infFaithParam: false,
      initialMode: 'casual',
      initialModifiers: {},
      skipTitle: true,
      editorRequested: false,
    });
    const renderer = {
      canvas: {} as HTMLCanvasElement,
      renderer: {} as never,
      footContact: undefined,
      holdPorch: false,
      setSim() { setSimCalls++; },
      async prepareSim() { prepareSimCalls++; },
      render() {},
      setGarySkin() {},
      setSprintGhost() {},
      onEvents() {},
      playRestartArrival() {},
      visibleDiscoveries: () => [],
      garyHeadScreen: () => ({ x: 0, y: 0 }),
    };
    const hud = {
      reset() {},
      setLoadout() {},
      setCinemascope() {},
      setSprintReference() {},
      showCitationToast() {},
      onEvents() {},
    };
    const input = { paused: false, reset() {} };
    const pause = {
      paused: false,
      onTitleScreen: false,
      isLoading: false,
      canRestart: true,
      setCutsceneActive() {},
      setEditorActive() {},
      selectLevel() {},
      getLoadout: () => ['gust', 'earth', 'boulder'] as const,
      resume() {},
      getSprintBest: () => null,
      getAllBests: () => ({}),
      getAllSprintBests: () => ({}),
      recordClimb() { throw new Error('Auditor Shift should not call solo recordClimb'); },
      showAuditorIntermission(_sim: Sim, r1: AuditorRoundResult) { intermissions.push(r1); },
      showAuditorVerdict(_sim: Sim, r1: AuditorRoundResult, r2: AuditorRoundResult) { verdicts.push({ r1, r2 }); },
      setLatestUnlocks() {},
      captureSummaryPhoto() {},
      openSummary() {},
      showSummary() {},
      setSprintLeaderboardState() {},
    };
    const storyDirector = {
      isFilmOpen: false,
      isBusy: false,
      player: {} as never,
      registry: { registerLazy() {}, resolve: async () => undefined } as never,
      cancelAll() {},
      beginCeremony() { return () => {}; },
      checkEligibility: () => ({ play: true, reason: 'first-visit' as const, markHandledOnSkip: false }),
      playById: async () => true,
      playDefinition: async () => true,
      playLazy: async () => false,
      subscribeState: () => () => {},
    };
    const promotionCeremony = { isOpen: false, destroy() {}, play: () => false };
    const title = {
      clearTitleQuip() {},
      disposeTitle() {},
      setRunCallback() {},
      clearRunCallback() {},
      titleIsActive: () => false,
    };
    session.attach({
      renderer, hud, input, pause, storyDirector, promotionCeremony, title, requisition, bindListeners: false,
    });

    await session.onPrepareLevel(
      {},
      'tutorial',
      () => {},
      'casual',
      ['gust', 'earth', 'boulder'],
      undefined,
      {
        auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 },
        input: { mode: 'shared-keyboard' },
      },
    );
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);
    assert.equal(session.canRecordStory(), false);
    assert.equal(session.eligibleCampaignClimb(), false);
    assert.equal(session.chapter(), undefined);
    assert.equal(prepareSimCalls, 1);

    // Finish Round 1 -> triggers Shift Change intermission.
    session.sim.debugForceWin();
    session.handleSimEvents(session.sim.drainEvents());
    assert.equal(intermissions.length, 1);
    assert.equal(intermissions[0].guardianActor, 1);

    // Start Round 2 -> swaps roles WITHOUT a full prepareSim reload!
    const beforeSetSim = setSimCalls;
    session.startAuditorRound2();
    assert.equal(prepareSimCalls, 1, 'Round 2 must not trigger a full asset reload');
    assert.equal(setSimCalls, beforeSetSim + 1);
    assert.equal(session.sim.auditorShift?.round, 2);
    assert.equal(session.sim.auditorShift?.guardianActor, 2);
    assert.equal(session.sim.auditorShift?.auditorActor, 1);
    assert.equal(session.canRecordStory(), false);

    // Finish Round 2 -> triggers final Audit Verdict with zero solo record writes.
    session.sim.debugForceWin();
    session.handleSimEvents(session.sim.drainEvents());
    assert.equal(verdicts.length, 1);
    assert.equal(JSON.stringify(career.value), beforeCareer);
    assert.equal(localStorage.getItem(BESTS_KEY), priorBest);

    // Verify Shift Change and Audit Verdict HTML render cleanly.
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    summary.showAuditorIntermission(session.sim, verdicts[0].r1);
    assert.match(root.innerHTML, /SHIFT CHANGE/);
    summary.showAuditorVerdict(session.sim, verdicts[0].r1, verdicts[0].r2);
    assert.match(root.innerHTML, /AUDIT VERDICT/);
    assert.match(root.innerHTML, /PROMOTED|HUNG TRIBUNAL/);
    assert.equal(localStorage.getItem(BESTS_KEY), priorBest);
  } finally {
    dom.restore();
  }
});

test('Unified Local MP lobby switches between Committee of Gods and The Auditor Shift while preserving focus', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const career = new CareerStore();
    career.unlockAll();
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const prepared: Array<{ levelId: string; setup?: { coop?: unknown; auditorShift?: AuditorShiftConfig; input: unknown } }> = [];
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onPrepareLevel: async (_selected, levelId, onProgress, _mode, _loadout, _cancelled, setup) => {
          prepared.push({ levelId, setup: setup as never });
          onProgress(100, 3);
        },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      career,
    );

    const title = byClass(container, 'title-view')!;
    assert.ok(byText(title, 'button', 'Start climb'), 'Start climb button must remain intact');
    const localMpBtn = byText(title, 'button', 'Local MP');
    assert.ok(localMpBtn, 'Title screen should show Local MP button');
    localMpBtn.trigger('click');

    const lobby = byClass(container, 'coop-view')!;
    assert.ok(lobby.findButtonByData('mpMode', 'coop'));
    const auditorModeBtn = lobby.findButtonByData('mpMode', 'auditor');
    assert.ok(auditorModeBtn);

    // Focus and switch to The Auditor's Shift -> focus must stay on the mode button across render().
    auditorModeBtn.focus();
    auditorModeBtn.trigger('click');
    const refocusedModeBtn = dom.document.activeElement as unknown as FakeElement | null;
    assert.equal(refocusedModeBtn?.dataset.mpMode, 'auditor', 'mode button must retain focus after re-render');

    // Custody Arrangement is replaced by Shift Length & Starting Roles.
    assert.equal(byText(lobby, 'button', 'Split Powers'), null);
    const quickBtn = byText(lobby, 'button', 'Quick Shift (2 Checkpoints)');
    assert.ok(quickBtn);
    quickBtn.focus();
    quickBtn.trigger('click');
    assert.equal((dom.document.activeElement as unknown as FakeElement | null)?.dataset.shiftLength, 'quick');

    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /Round 1: P1 Guardian \(Gold\) vs\. P2 Auditor \(Crimson\)/);
    const swapRolesBtn = byText(lobby, 'button', 'Swap Starting Roles')!;
    swapRolesBtn.focus();
    swapRolesBtn.trigger('click');
    assert.equal((dom.document.activeElement as unknown as FakeElement | null)?.dataset.action, 'swap-starting-roles');
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /Round 1: P2 Guardian \(Gold\) vs\. P1 Auditor \(Crimson\)/);

    // Start Auditor's Shift -> launches loading screen with auditorShift payload.
    byText(lobby, 'button', "Start Auditor's Shift")!.trigger('click');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    assert.equal(pause.isLoading, true);
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].setup?.coop, undefined);
    assert.deepEqual(prepared[0].setup?.auditorShift, {
      guardianActor: 2,
      auditorActor: 1,
      shiftLength: 'quick',
      round: 1,
    });
  } finally {
    dom.restore();
  }
});

test('Shared Keyboard routes P2 Auditor 1:1 controls (J Crosswind, K Lure, L Form 27B) and Guardian Gold / Auditor Crimson preview colors', async () => {
  const dom = installFakeDom();
  try {
    const { Input } = await import('../src/ui/input');
    const canvas = new FakeElement('canvas');
    canvas.parentNode = new FakeElement('div');
    Object.defineProperty(canvas, 'parentElement', { value: canvas.parentNode, configurable: true });
    const renderer = {
      canvas: canvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: () => ({ x: 120, y: 120 }),
    };
    const sim = makeAuditorSim({ guardianActor: 1, auditorActor: 2, round: 1 });
    sim.auditor!.budget = 100;
    const input = new Input(renderer as never, () => sim, () => {});
    input.setCoopInput({ mode: 'shared-keyboard' });
    assert.equal(input.coopActive, true);
    assert.equal(input.p1Color, 0xffd447);
    assert.equal(input.p2Color, 0xff4d4d);

    input.update(1 / 60);
    // K -> FREE HUGS Lure Sign
    dom.dispatchWindow('keydown', { key: 'k', code: 'KeyK', target: dom.document.body });
    assert.equal(sim.auditor!.stats.lures, 1);

    // L -> Form 27B Stamp
    sim.auditor!.budget = 100;
    dom.dispatchWindow('keydown', { key: 'l', code: 'KeyL', target: dom.document.body });
    assert.equal(sim.auditor!.stats.form27bs, 1);

    // Hold J + ArrowLeft + release J -> Crosswind (with reticle pinned)
    sim.auditor!.budget = 100;
    const pinnedX = input.p2.cursorClient!.x;
    dom.dispatchWindow('keydown', { key: 'j', code: 'KeyJ', target: dom.document.body });
    dom.dispatchWindow('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', target: dom.document.body });
    input.update(0.1);
    assert.equal(input.p2.cursorClient!.x, pinnedX);
    dom.dispatchWindow('keyup', { key: 'ArrowLeft', code: 'ArrowLeft', target: dom.document.body });
    dom.dispatchWindow('keyup', { key: 'j', code: 'KeyJ', target: dom.document.body });
    assert.equal(sim.auditor!.stats.crosswinds, 1);
    assert.ok(sim.drainEvents().some((e) => e.type === 'gust' && e.auditor === true && e.actor === 2));
  } finally {
    dom.restore();
  }
});

test('Quick Shift win in Auditor Shift keeps Gary near goalX instead of teleporting to summitX', () => {
  const level = makeTestLevel({
    summitX: 2800,
    checkpoints: [{ x: 400 }, { x: 800 }, { x: 1600 }],
  });
  const sim = new Sim({
    level,
    auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 },
  });
  assert.equal(sim.isQuickShiftGoal, true);
  assert.ok(sim.auditor!.goalX < level.summitX);
  const goalX = sim.auditor!.goalX;
  sim.teleportGary(goalX + 10);
  ticks(sim, 90);
  assert.equal(sim.won, true);
  assert.ok(
    Math.abs(sim.gary.x - goalX) < 180,
    `expected Gary to stay near Quick Shift goalX (${goalX}), got ${sim.gary.x}`,
  );
  assert.equal(sim.summitBooped, false, 'Quick Shift win should not trigger summit boop');
});

test('Phase 5: Lure Sign safe placement & universal counterplay, Crosswind vertical scale, Quick Shift 35%, and HUD preview', async () => {
  const { resolveAuditorCrosswind } = await import('../src/sim/synergies');
  const { Hud } = await import('../src/ui/hud');

  // 1) Lure Sign snaps out of ponds/lava/chasms.
  const pitLevel = makeTestLevel({
    summitX: 2000,
    ponds: [{ x1: 500, x2: 700, surfaceY: 1805, bottomY: 1860 }],
    lavaPits: [{ x1: 900, x2: 1100, surfaceY: 1805, bottomY: 1860 }],
    chasms: [{ x1: 1300, x2: 1500, topY: 1800, floorY: 2200 }],
  });
  const pitSim = new Sim({
    level: pitLevel,
    startX: 100,
    auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'full', round: 1 },
  });
  pitSim.auditor!.spawnGraceUntil = 0;
  for (const x of [600, 1000, 1400]) {
    pitSim.auditor!.budget = 100;
    pitSim.castAuditor('lure', { kind: 'spot', x, y: 1800 }, 2);
    const sign = pitSim.auditor!.lureSign!;
    assert.ok(sign);
    assert.ok(Math.abs(sign.x - x) > 95, `Lure sign placed inside pit at ${x} should snap outside (got ${sign.x})`);
  }

  // 2) Light Guardian Gust halves remaining duration; strong Guardian Gust shatters immediately; Auditor Crosswind does NOT shatter own sign.
  const gustSim = makeAuditorSim({ guardianActor: 1, auditorActor: 2, round: 1 });
  gustSim.auditor!.budget = 100;
  gustSim.castAuditor('lure', { kind: 'spot', x: 500, y: gustSim.terrain.heightAt(500) }, 2);
  const sign = gustSim.auditor!.lureSign!;
  assert.ok(sign);
  const origRemaining = sign.expiresAt - gustSim.now;
  // Auditor Crosswind right on top of its own sign must NOT smash or halve it.
  const synCtx = (gustSim as unknown as { synCtx: Parameters<typeof resolveAuditorCrosswind>[0] }).synCtx;
  resolveAuditorCrosswind(synCtx, gustSim.now, sign.x, sign.y - 24, 1, 0, AUDITOR_SHIFT.lureGustSmashStrength + 2, 2);
  assert.equal(sign.removed, false, 'Auditor Crosswind must not shatter own Lure Sign');
  assert.equal(sign.expiresAt - gustSim.now, origRemaining, 'Auditor Crosswind must not halve own Lure Sign');

  // Light Guardian Gust halves remaining duration.
  sign.gustAt(gustSim.now, sign.x, sign.y - 24, 1, 0, 4.0);
  assert.equal(sign.removed, false);
  assert.ok(
    Math.abs(sign.expiresAt - gustSim.now - origRemaining * 0.5) < 5,
    'light Guardian Gust should halve remaining sign duration',
  );
  // Strong Guardian Gust shatters immediately.
  sign.gustAt(gustSim.now, sign.x, sign.y - 24, 1, 0, AUDITOR_SHIFT.lureGustSmashStrength);
  assert.equal(sign.removed, true, 'strong Guardian Gust should shatter Lure Sign');

  // 3) Earth Pillar under a Lure Sign shatters it.
  gustSim.auditor!.budget = 100;
  gustSim.castAuditor('lure', { kind: 'spot', x: 650, y: gustSim.terrain.heightAt(650) }, 2);
  const sign2 = gustSim.auditor!.lureSign!;
  gustSim.powers.energy = 100;
  gustSim.powers.cast('earth', { kind: 'spot', x: 650, y: gustSim.terrain.heightAt(650) }, 1);
  ticks(gustSim, 20);
  assert.equal(sign2.removed, true, 'Earth Pillar rising under Lure Sign should shatter it');

  // 4) Auditor Crosswind applies crosswindVerticalScale vertically while keeping horizontal shove.
  const cwSim = makeAuditorSim({ guardianActor: 1, auditorActor: 2, round: 1 });
  const cwCtx = (cwSim as unknown as { synCtx: Parameters<typeof resolveAuditorCrosswind>[0] }).synCtx;
  resolveAuditorCrosswind(cwCtx, cwSim.now, cwSim.gary.x, cwSim.gary.y, 0.7071, -0.7071, 6, 2);
  const vx = cwSim.gary.body.velocity.x;
  const vy = Math.abs(cwSim.gary.body.velocity.y);
  assert.ok(
    vy < vx * (AUDITOR_SHIFT.crosswindVerticalScale + 0.12),
    `Crosswind vertical vel (${vy.toFixed(2)}) should be scaled vs horizontal (${vx.toFixed(2)})`,
  );

  // 5) resolveAuditorGoalX normalizes Quick Shift to the checkpoint/split closest to 42% across all levels.
  const twoCpLevel = {
    start: { x: 0, y: 0 },
    summitX: 1600,
    checkpoints: [{ x: 400 }, { x: 900 }],
    signs: [],
  };
  assert.equal(resolveAuditorGoalX(twoCpLevel, 'quick'), 900);
  const bigLevel = {
    start: { x: 0, y: 0 },
    summitX: 12000,
    checkpoints: Array.from({ length: 12 }, (_, i) => ({ x: (i + 1) * 900 })),
    signs: [],
  };
  const bigGoal = resolveAuditorGoalX(bigLevel, 'quick');
  assert.ok(Math.abs(bigGoal - 12000 * 0.42) < 600, `expected ~42% goal on 12-cp level, got ${bigGoal}`);
  for (const entry of LEVELS) {
    const def = entry.build();
    const goalX = resolveAuditorGoalX(def, 'quick');
    const frac = (goalX - def.start.x) / (def.summitX - def.start.x);
    assert.ok(
      frac >= 0.25 && frac <= 0.52,
      `${entry.id} Quick Shift fraction ${frac.toFixed(3)} (goalX=${goalX}) should be in [0.25, 0.52]`,
    );
  }

  // 6) HUD Gust cost preview does NOT paint on Guardian bar when P1 drags Auditor Crosswind in Round 2,
  //    and DOES paint when P2 Guardian drags.
  const dom = installFakeDom();
  try {
    const r2Sim = makeAuditorSim({ guardianActor: 2, auditorActor: 1, round: 2 });
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const hud = new Hud(container, () => {}, () => false);
    hud.reset(r2Sim);
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 120, y: 120 }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
    };
    const walk = (node: FakeElement, cls: string): FakeElement[] => {
      const out: FakeElement[] = node.classList.contains(cls) ? [node] : [];
      for (const ch of node.children) out.push(...walk(ch, cls));
      return out;
    };
    // P1 is Auditor dragging Crosswind -> Guardian bar preview must stay hidden.
    hud.update(r2Sim, fakeRenderer as never, {
      dragStart: { x: 0, y: 0 },
      dragNow: { x: 160, y: 0 },
      p2: null,
    } as never);
    const previews = walk(container as unknown as FakeElement, 'faith-preview');
    assert.notEqual(previews[0].style.display, 'block', 'Auditor P1 Crosswind drag must not paint Guardian Faith preview');
    // P2 is Guardian dragging Gust -> Guardian bar preview MUST show.
    hud.update(r2Sim, fakeRenderer as never, {
      dragStart: null,
      dragNow: { x: 0, y: 0 },
      p2: { dragStart: { x: 0, y: 0 }, dragNow: { x: 160, y: 0 } },
    } as never);
    assert.equal(previews[0].style.display, 'block', 'Guardian P2 Gust drag must paint Faith cost preview');
  } finally {
    dom.restore();
  }
});

test('Auditor quiet-stretch budget regen boost and Mt. Audacity AI Form 27B de-confliction', () => {
  // Quiet stretch regens faster than when a Lure Sign is active.
  const quietSim = makeAuditorSim();
  quietSim.auditor!.budget = 20;
  quietSim.auditor!.spawnGraceUntil = 0;
  ticks(quietSim, 60);
  const quietGain = quietSim.auditor!.budget - 20;
  const expectedQuiet = AUDITOR_SHIFT.budgetRegenPerSec * AUDITOR_SHIFT.budgetQuietRegenMult;
  assert.ok(
    Math.abs(quietGain - expectedQuiet) < 0.3,
    `expected quiet stretch gain ~${expectedQuiet}, got ${quietGain}`,
  );

  const luredSim = makeAuditorSim();
  luredSim.auditor!.budget = 60;
  luredSim.auditor!.spawnGraceUntil = 0;
  assert.equal(luredSim.castAuditor('lure', { kind: 'spot', x: luredSim.gary.x + 200, y: luredSim.gary.y }, 2), true);
  const afterLure = luredSim.auditor!.budget;
  ticks(luredSim, 60);
  const luredGain = luredSim.auditor!.budget - afterLure;
  assert.ok(
    Math.abs(luredGain - AUDITOR_SHIFT.budgetRegenPerSec) < 0.3,
    `expected lured gain ~${AUDITOR_SHIFT.budgetRegenPerSec}, got ${luredGain}`,
  );
  assert.ok(quietGain > luredGain, 'quiet stretch should regen Audit Budget faster than lured stretch');

  // Mt. Audacity AI Auditor must not trigger competing Form 27B during human Auditor's Shift.
  const audacitySim = new Sim({
    levelId: 'mt-audacity',
    seed: 19,
    loadout: ['gust', 'earth', 'boulder'],
    auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'full', round: 1 },
  });
  assert.ok(audacitySim.audacity);
  audacitySim.audacity.auditor.mode = 'hover';
  for (let i = 0; i < 6; i++) {
    audacitySim.audacity.onPowerUsed('earth');
  }
  assert.equal(audacitySim.audacity.auditor.form27B, null);
  assert.equal(audacitySim.powers.isSuspended('earth'), false);
});

import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import { AUDITOR_SHIFT, GARY, POWERS, TICK_MS } from '../src/sim/config';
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

  // Quick Shift finishes at 2nd checkpoint (or summit if < 2 checkpoints).
  const levelWith2Cps = makeTestLevel({
    summitX: 1600,
    checkpoints: [{ x: 500 }, { x: 900 }, { x: 1300 }],
  });
  assert.equal(resolveAuditorGoalX(levelWith2Cps, 'quick'), 900);
  assert.equal(resolveAuditorGoalX(levelWith2Cps, 'full'), 1600);
  const levelWith1Cp = makeTestLevel({ summitX: 1600, checkpoints: [{ x: 500 }] });
  assert.equal(resolveAuditorGoalX(levelWith1Cp, 'quick'), 1600);

  const quickSim = new Sim({
    level: levelWith2Cps,
    seed: 12,
    startX: 860,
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
  assert.equal(wonQuick, true, 'Quick Shift should end as soon as Gary crosses the 2nd checkpoint');
  assert.ok(quickSim.gary.x < levelWith2Cps.summitX, 'Quick Shift finishes well before the full summit');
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
    assert.ok(byText(lobby, 'button', 'Committee of Gods'));
    const auditorModeBtn = byText(lobby, 'button', "The Auditor's Shift");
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

test('Shared Keyboard routes P2 Auditor 1:1 controls (hold-/ Crosswind, Enter Lure, Right Shift Form 27B) and Guardian Gold / Auditor Crimson preview colors', async () => {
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
    // Enter -> FREE HUGS Lure Sign
    dom.dispatchWindow('keydown', { key: 'Enter', code: 'Enter', target: dom.document.body });
    assert.equal(sim.auditor!.stats.lures, 1);

    // Right Shift -> Form 27B Stamp
    sim.auditor!.budget = 100;
    dom.dispatchWindow('keydown', { key: 'Shift', code: 'ShiftRight', location: 2, target: dom.document.body });
    assert.equal(sim.auditor!.stats.form27bs, 1);

    // Hold / + ArrowLeft + release / -> Crosswind
    sim.auditor!.budget = 100;
    dom.dispatchWindow('keydown', { key: '/', code: 'Slash', target: dom.document.body });
    dom.dispatchWindow('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', target: dom.document.body });
    input.update(0.1);
    dom.dispatchWindow('keyup', { key: 'ArrowLeft', code: 'ArrowLeft', target: dom.document.body });
    dom.dispatchWindow('keyup', { key: '/', code: 'Slash', target: dom.document.body });
    assert.equal(sim.auditor!.stats.crosswinds, 1);
    assert.ok(sim.drainEvents().some((e) => e.type === 'gust' && e.auditor === true && e.actor === 2));
  } finally {
    dom.restore();
  }
});

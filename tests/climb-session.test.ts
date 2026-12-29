import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import { CareerStore } from '../src/ui/career-store';
import { createBlankCustomLevel, compileCustomLevel } from '../src/sim/custom-level';
import { FakeElement, withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

async function loadClimbSession() {
  return import('../src/app/climb-session');
}

function makeHarness(
  ClimbSessionCtor: Awaited<ReturnType<typeof loadClimbSession>>['ClimbSession'],
  container: HTMLElement,
) {
  const career = new CareerStore();
  const calls = {
    clockResets: 0,
    audioPrepares: 0,
    rendererSetSim: 0,
    rendererPrepareSim: 0,
    rendererSkins: [] as string[],
    hudResets: 0,
    inputResets: 0,
    coopInputClears: 0,
    requisitionCloses: 0,
    storyCancels: 0,
    ceremonyDestroys: 0,
    ceremonyReleases: 0,
    cutsceneActiveValues: [] as boolean[],
    editorCloses: 0,
    customClears: 0,
    titleCallbacks: [] as (string | undefined)[],
    titleClearedRunCallback: 0,
    playDefinitionIds: [] as string[],
  };

  let requisitionOpen = false;
  const requisition = {
    get open() { return requisitionOpen; },
    show() { requisitionOpen = true; },
    close() {
      requisitionOpen = false;
      calls.requisitionCloses++;
    },
  };

  const editor = {
    isPlaytesting: false,
    editor: null as unknown | null,
    customLevelDef: null as ReturnType<typeof compileCustomLevel> | null,
    activeCustomDoc: null as ReturnType<typeof createBlankCustomLevel> | null,
    activeCommunityCourse: null,
    closeEditorIfOpen() { calls.editorCloses++; },
    clearCustomCourse() {
      this.customLevelDef = null;
      this.activeCustomDoc = null;
      calls.customClears++;
    },
    recordCommunityAttemptIfActive() {},
    recordCommunityClear() {},
    onPlaytestSimEvents() {},
    restartPlaytest() {},
  };

  const settingsValue = {
    sprintGhost: false,
    autoPause: false,
    climbSpeed: 1,
  } as { sprintGhost: boolean; autoPause: boolean; climbSpeed: number };

  const session = new ClimbSessionCtor({
    container,
    career,
    audio: {
      menu: { play() {} },
      prepareLevel() { calls.audioPrepares++; },
      prepareTrack: () => Promise.resolve(null),
      prepareEnding: () => Promise.resolve(null),
      playEndingCutsceneMusic() {},
      setMode() {},
      update() {},
      onEvents() {},
      playCutsceneCue() {},
      footstep() {},
    },
    settings: {
      value: settingsValue as never,
    },
    restartWipe: {
      covering: false,
      cancel() {},
      run(onCovered) { onCovered(); },
    },
    reducedMotion: () => false,
    editor,
    resetClock: () => { calls.clockResets++; },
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
    setSim() { calls.rendererSetSim++; },
    async prepareSim() { calls.rendererPrepareSim++; },
    render() {},
    setGarySkin(skinId: string) { calls.rendererSkins.push(skinId); },
    setSprintGhost() {},
    onEvents() {},
    playRestartArrival() {},
    visibleDiscoveries: () => [],
    garyHeadScreen: () => ({ x: 0.5, y: 0.5 }),
  };

  const hud = {
    reset() { calls.hudResets++; },
    setLoadout() {},
    setCinemascope() {},
    setSprintReference() {},
    showCitationToast() {},
    onEvents() {},
  };

  const input = {
    paused: false,
    reset() { calls.inputResets++; },
  };

  const pause = {
    paused: false,
    onTitleScreen: false,
    isLoading: false,
    canRestart: true,
    setCutsceneActive(active: boolean) { calls.cutsceneActiveValues.push(active); },
    setEditorActive() {},
    selectLevel() {},
    getLoadout: () => ['gust', 'earth', 'boulder'] as const,
    resume() {},
    getSprintBest: () => null,
    getAllBests: () => ({}),
    getAllSprintBests: () => ({}),
    clearCoopInput() { calls.coopInputClears++; },
    recordClimb() {},
    setLatestUnlocks() {},
    captureSummaryPhoto() {},
    openSummary() {},
    showSummary() {},
  };

  const storyDirector = {
    isFilmOpen: false,
    isBusy: false,
    player: {} as never,
    registry: {
      registerLazy() {},
      resolve: async () => undefined,
    } as never,
    cancelAll() { calls.storyCancels++; },
    beginCeremony() {
      return () => { calls.ceremonyReleases++; };
    },
    checkEligibility: () => ({ play: true, reason: 'first-visit' as const, markHandledOnSkip: false }),
    playById: async () => false,
    playDefinition: async (def: { id: string }) => {
      calls.playDefinitionIds.push(def.id);
      return true;
    },
    playLazy: async () => false,
    subscribeState: () => () => {},
  };

  const promotionCeremony = {
    isOpen: false,
    destroy() { calls.ceremonyDestroys++; },
    play: () => false,
  };

  const title = {
    clearTitleQuip() {},
    disposeTitle() {},
    setRunCallback(cb: string | undefined) { calls.titleCallbacks.push(cb); },
    clearRunCallback() { calls.titleClearedRunCallback++; },
    titleIsActive: () => false,
  };

  session.attach({
    renderer,
    hud,
    input,
    pause,
    storyDirector,
    promotionCeremony,
    title,
    requisition,
    bindListeners: false,
  });

  function dirtyClimbState() {
    requisition.show();
    session.summitAt = 12345;
    session.skipSummitSummary = true;
    session.skipped3DFinale = true;
    session.liveTail = true;
    session.summitHitstopMs = 120;
    session.beatHitstopMs = 65;
    session.beatSlowMoMs = 240;
    session.beatSlowMoTotalMs = 360;
    session.climbUnlocked = ['first-clear' as never];
    session.pendingPromotions = [{} as never];
    session.synergiesThisClimb = 3;
    session.clutchSavesThisClimb = 4;
    session.divineFlowThisClimb = 2;
    session.firstClearPhotoId = 'tutorial';
    session.preparedOpening = {
      levelId: 'tutorial',
      mode: 'casual',
      def: { id: '001A', title: 'Test', duration: 10 } as never,
    };
    session.climbCallback = 'bear';
    session.acc = 42;
    renderer.holdPorch = true;
  }

  function assertCleanClimbState(opts?: { expectPreparedOpening?: boolean }) {
    assert.equal(requisition.open, false, 'Requisition modal must be closed');
    assert.equal(session.summitAt, null);
    assert.equal(session.skipSummitSummary, false);
    assert.equal(session.skipped3DFinale, false);
    assert.equal(session.liveTail, false);
    assert.equal(session.summitHitstopMs, 0);
    assert.equal(session.beatHitstopMs, 0);
    assert.equal(session.beatSlowMoMs, 0);
    assert.equal(session.beatSlowMoTotalMs, 0);
    assert.deepEqual(session.climbUnlocked, []);
    assert.deepEqual(session.pendingPromotions, []);
    assert.equal(session.synergiesThisClimb, 0);
    assert.equal(session.clutchSavesThisClimb, 0);
    assert.equal(session.divineFlowThisClimb, 0);
    assert.equal(session.firstClearPhotoId, undefined);
    assert.equal(session.climbCallback, undefined);
    assert.equal(session.acc, 0);
    assert.equal(renderer.holdPorch, false);
    if (opts?.expectPreparedOpening) {
      assert.ok(session.preparedOpening, 'preparedOpening should be preserved');
    } else {
      assert.equal(session.preparedOpening, null);
    }
  }

  return { session, calls, renderer, editor, requisition, settingsValue, dirtyClimbState, assertCleanClimbState };
}

test('ClimbSession.resetClimbState clears all climb-scoped state, modals, timers, and counters', async () => {
  const { ClimbSession } = await loadClimbSession();
  withFakeDom((dom) => {
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const { session, calls, dirtyClimbState, assertCleanClimbState } = makeHarness(ClimbSession, container);

    const prevSim = session.sim;
    dirtyClimbState();
    session.resetClimbState({ syncSkin: true });

    assertCleanClimbState();
    assert.notEqual(session.sim, prevSim, 'spawns a fresh Sim');
    assert.equal(calls.requisitionCloses, 1);
    assert.equal(calls.storyCancels, 1);
    assert.equal(calls.ceremonyDestroys, 1);
    assert.equal(calls.cutsceneActiveValues.at(-1), false);
    assert.equal(calls.rendererSkins.length, 1, 'syncSkin updates renderer skin');
    assert.equal(calls.rendererSetSim, 1);
    assert.equal(calls.audioPrepares, 1);
    assert.equal(calls.hudResets, 2); // 1 on attach + 1 on resetClimbState
    assert.equal(calls.inputResets, 1);
    assert.equal(calls.clockResets, 1);
  });
});

test('all ClimbSession transition paths clear stale climb state via resetClimbState', async () => {
  const { ClimbSession } = await loadClimbSession();
  await withFakeDom(async (dom) => {
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const { session, calls, editor, dirtyClimbState, assertCleanClimbState } = makeHarness(ClimbSession, container);

    // 1. resetClimb
    dirtyClimbState();
    session.resetClimb();
    assertCleanClimbState();

    // 2. setLevel
    dirtyClimbState();
    session.setLevel('mt-blunder');
    assertCleanClimbState();
    assert.equal(session.levelId, 'mt-blunder');
    assert.equal(session.sim.level.id, 'mt-blunder');

    // 3. startCommunityClimb
    const doc = createBlankCustomLevel('Test Course');
    const levelDef = compileCustomLevel(doc);
    editor.activeCustomDoc = doc;
    editor.customLevelDef = levelDef;
    dirtyClimbState();
    session.startCommunityClimb({ doc, levelDef });
    assertCleanClimbState();
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);
    assert.equal(session.mode, 'casual');

    // 4. onPrepareLevel (defers renderer mount to prepareSim, syncs UI after, and preloads opening film)
    dirtyClimbState();
    const staleOpening = session.preparedOpening;
    const setSimBeforePrepare = calls.rendererSetSim;
    const hudBeforePrepare = calls.hudResets;
    await session.onPrepareLevel({}, 'tutorial', () => {}, 'casual');
    assertCleanClimbState({ expectPreparedOpening: true });
    assert.notEqual(session.preparedOpening, staleOpening, 'stale preparedOpening is replaced');
    assert.equal(calls.titleClearedRunCallback, 1);
    assert.equal(calls.rendererSetSim, setSimBeforePrepare, 'onPrepareLevel uses prepareSim, not setSim');
    assert.equal(calls.rendererPrepareSim, 1);
    assert.equal(calls.hudResets, hudBeforePrepare + 1);

    // 5. onDeploy with updated mode preserves preparedOpening long enough to launch it, then clears it
    dirtyClimbState();
    session.onDeploy({}, 'tutorial', 'casual');
    assertCleanClimbState();
    assert.deepEqual(calls.playDefinitionIds, ['001A']);

    // 6. onTitle hands off climbCallback before clearing and avoids mounting a 3D mountain
    dirtyClimbState();
    const setSimBeforeTitle = calls.rendererSetSim;
    session.onTitle();
    assertCleanClimbState();
    assert.deepEqual(calls.titleCallbacks, ['bear']);
    assert.equal(calls.rendererSetSim, setSimBeforeTitle, 'onTitle does not mount a mountain world');

    // 7. setDebugRun marks run ineligible and resets cleanly
    dirtyClimbState();
    session.setDebugRun('mt-wipeout', 'sprint', true);
    assertCleanClimbState();
    assert.equal(session.levelId, 'mt-wipeout');
    assert.equal(session.mode, 'sprint');
    assert.equal(session.modifiers.ironGary, true);
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);

    // 8. prepareForEditor & startEditorPlaytest clear all climb-scoped state/counters
    dirtyClimbState();
    session.prepareForEditor();
    assertCleanClimbState();
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);

    dirtyClimbState();
    session.startEditorPlaytest({ level: levelDef });
    assertCleanClimbState();
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);
  });
});

test('EditorHost guards async startCommunityCourse and openEditor against mid-load cancellation', async () => {
  const { EditorHost } = await import('../src/app/editor-host');
  const { encodeCustomLevel } = await import('../src/sim/custom-codec');
  await withFakeDom(async (dom) => {
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const host = new EditorHost(container);
    let resumes = 0;
    let editorActiveCalls = 0;
    let beforeOpenCalls = 0;
    host.attach({
      renderer: {} as never,
      audio: { menu: { play() {} }, setMode() {} } as never,
      pause: {
        paused: true,
        setActiveCommunityCourse() {},
        setEditorActive() { editorActiveCalls++; },
        openCommunity() {},
        resume() { resumes++; },
        returnToTitle() {},
      } as never,
      input: { paused: false, reset() {} } as never,
      hud: { setCinemascope() {} } as never,
      restartWipe: { cancel() {} } as never,
      clearTitle() {},
      onBeforeOpenEditor() { beforeOpenCalls++; },
      onPlaytestPreviewSim() {},
      onStartPlaytest() {},
      onStopPlaytest() {},
      onStartCommunityClimb() {},
    });

    const doc = createBlankCustomLevel('Race Course');
    const code = encodeCustomLevel(doc);
    const course = {
      id: 'course-race-1',
      shortCode: 'RACE1',
      title: 'Race Course',
      author: 'Tester',
      description: '',
      theme: 'sunny',
      code,
      allowRemix: true,
      plays: 0,
      clears: 0,
      likes: 0,
      likedByMe: false,
      clearedByMe: false,
      createdAt: 1,
      updatedAt: 1,
    };

    // Start community course, then immediately cancel via clearCustomCourse() before lazy banner finishes loading.
    const startPromise = host.startCommunityCourse(course as never);
    host.clearCustomCourse();
    await startPromise;
    assert.equal(resumes, 0, 'cancelled community course load must not call pause.resume()');
    assert.equal(container.children.length, 0, 'cancelled community course load must not mount a zombie banner');

    // Start openEditor, then immediately cancel via closeEditorIfOpen() before lazy editor finishes loading.
    const openPromise = host.openEditor(doc);
    host.closeEditorIfOpen();
    await openPromise;
    assert.equal(beforeOpenCalls, 0, 'cancelled editor load must not run onBeforeOpenEditor');
    assert.equal(editorActiveCalls, 0, 'cancelled editor load must not activate editor mode');
    assert.equal(host.editor, null, 'cancelled editor load must not instantiate editor');
  });
});

test('ClimbSession climbSpeed scales Casual ticks but is forced to 1 in Sprint', async () => {
  const { ClimbSession } = await loadClimbSession();
  withFakeDom(() => {
    const container = new FakeElement('div');
    const { session, settingsValue } = makeHarness(ClimbSession, container as unknown as HTMLElement);

    // Casual at 70%: 100 ms of frame time advances the sim by ~70 ms (4 ticks), not 100 ms.
    settingsValue.climbSpeed = 0.7;
    assert.equal(session.sim.mode, 'casual');
    assert.equal(session.climbSpeedScale(), 0.7);
    const casualBefore = session.sim.now;
    session.tickSimulation(0.1);
    const casualElapsed = session.sim.now - casualBefore;
    assert.ok(casualElapsed > 0 && casualElapsed < 100, `casual 70% should advance <100ms, got ${casualElapsed}`);
    assert.ok(casualElapsed >= 50, `casual 70% should still progress, got ${casualElapsed}`);

    // Sprint (same stored setting) is forced to 100% for leaderboard/Ghost fairness.
    (session.sim as unknown as { mode: string }).mode = 'sprint';
    assert.equal(session.climbSpeedScale(), 1);
    session.acc = 0;
    const sprintBefore = session.sim.now;
    session.tickSimulation(0.1);
    const sprintElapsed = session.sim.now - sprintBefore;
    assert.ok(sprintElapsed >= casualElapsed, `sprint 100% (${sprintElapsed}) should advance at least casual 70% (${casualElapsed})`);
    assert.ok(sprintElapsed > 80 && sprintElapsed <= 100, `sprint should advance ~100ms, got ${sprintElapsed}`);
  });
});

test('ClimbSession restarts mid-Round-2 back to Round 1 and clears coopInput on non-title exits', async () => {
  const { ClimbSession } = await loadClimbSession();
  await withFakeDom(async (dom) => {
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const { session, calls, editor } = makeHarness(ClimbSession, container);

    // Start Auditor's Shift Round 1 -> finish Round 1 -> advance to Round 2
    session.onDeploy({}, 'tutorial', 'casual', ['gust', 'earth', 'boulder'], {
      auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 },
      input: { mode: 'shared-keyboard' },
    });
    assert.equal(session.auditorShift?.round, 1);
    session.auditorRound1Result = {
      round: 1,
      guardianActor: 1,
      auditorActor: 2,
      deaths: 2,
      timeMs: 30000,
      shrines: 1,
      progress: 1,
      reachedGoal: true,
      mercyEnded: false,
      earlyCutoff: false,
      auditorStats: { crosswinds: 1, lures: 1, form27bs: 0, budgetSpent: 40 },
    };
    session.startAuditorRound2();
    assert.equal(session.auditorShift?.round, 2);
    assert.equal(session.auditorRound2Result, null);

    // Restarting mid-Round-2 (before Round 2 finishes) must reset the whole 2-round match to Round 1
    session.restart();
    assert.equal(session.auditorShift?.round, 1);
    assert.equal(session.auditorRound1Result, null);
    assert.equal(session.auditorRound2Result, null);

    // Same for triggerRestart during Friend Mode Round 2
    session.onDeploy({}, 'tutorial', 'casual', ['gust', 'earth', 'boulder'], {
      friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'quick', round: 1 },
      input: { mode: 'shared-keyboard' },
    });
    session.friendRound1Result = {
      round: 1,
      guardianActor: 1,
      garyActor: 2,
      deaths: 1,
      timeMs: 25000,
      shrines: 1,
      progress: 1,
      reachedGoal: true,
      mercyEnded: false,
      earlyCutoff: false,
      garyStats: { jumps: 2, dives: 1, sunPulls: 0 },
    };
    session.startFriendRound2();
    assert.equal(session.friendMode?.round, 2);
    session.triggerRestart();
    assert.equal(session.friendMode?.round, 1);
    assert.equal(session.friendRound1Result, null);
    assert.equal(session.friendRound2Result, null);

    // Leaving Local MP via prepareForEditor, startEditorPlaytest, startCommunityClimb, onSwitchOfficial, and setLevel all clear coopInput
    const clearsBefore = calls.coopInputClears;
    session.prepareForEditor();
    assert.equal(calls.coopInputClears, clearsBefore + 1);
    assert.equal(session.friendMode, undefined);

    const doc = createBlankCustomLevel('Exit Test');
    const levelDef = compileCustomLevel(doc);
    session.startEditorPlaytest({ level: levelDef });
    assert.equal(calls.coopInputClears, clearsBefore + 2);

    editor.activeCustomDoc = doc;
    editor.customLevelDef = levelDef;
    session.startCommunityClimb({ doc, levelDef });
    assert.equal(calls.coopInputClears, clearsBefore + 3);

    session.onSwitchOfficial();
    assert.equal(calls.coopInputClears, clearsBefore + 4);

    session.setLevel('mt-blunder');
    assert.equal(calls.coopInputClears, clearsBefore + 5);
  });
});

test('Pause blocks restart during Shift Change intermission and renders Local MP metadata', async () => {
  const { Pause } = await import('../src/ui/pause');
  const { renderPauseMenu } = await import('../src/ui/pause/pause-dom');
  const { SettingsStore } = await import('../src/ui/settings');
  const { Sim } = await import('../src/sim/sim');
  const { makeTestLevel } = await import('./helpers');

  withFakeDom((dom) => {
    const level = makeTestLevel({
      summitX: 2800,
      checkpoints: [{ x: 400 }, { x: 800 }, { x: 1600 }],
    });
    const sim = new Sim({
      level,
      auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 },
    });
    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const settings = new SettingsStore();
    const pause = new Pause(container, () => sim, settings, {
      onCue() {},
      onChange() {},
      tuning: false,
      onRestart() {},
      onNextLevel() {},
      onTitle() {},
    }, false);

    // Intermission blocks canRestart so pressing R can't wipe Round 1
    pause.showAuditorIntermission(sim, {
      round: 1,
      guardianActor: 1,
      auditorActor: 2,
      deaths: 2,
      timeMs: 30000,
      shrines: 1,
      progress: 1,
      reachedGoal: true,
      mercyEnded: false,
      earlyCutoff: false,
      auditorStats: { crosswinds: 1, lures: 1, form27bs: 0, budgetSpent: 40 },
    });
    pause.openSummary();
    assert.equal(pause.canRestart, false, 'Shift Change intermission must block restart');

    // Final verdict re-enables canRestart for Rematch
    pause.showAuditorVerdict(sim, {
      round: 1,
      guardianActor: 1,
      auditorActor: 2,
      deaths: 2,
      timeMs: 30000,
      shrines: 1,
      progress: 1,
      reachedGoal: true,
      mercyEnded: false,
      earlyCutoff: false,
      auditorStats: { crosswinds: 1, lures: 1, form27bs: 0, budgetSpent: 40 },
    }, {
      round: 2,
      guardianActor: 2,
      auditorActor: 1,
      deaths: 3,
      timeMs: 32000,
      shrines: 0,
      progress: 1,
      reachedGoal: true,
      mercyEnded: false,
      earlyCutoff: false,
      auditorStats: { crosswinds: 2, lures: 0, form27bs: 1, budgetSpent: 50 },
    });
    assert.equal(pause.canRestart, true, 'Final verdict must allow Rematch restart');

    // renderPauseMenu displays Local MP mode badge, Restart match label, and Quick Shift goal progress
    const halfway = (level.start.x + sim.auditor!.goalX) / 2;
    sim.teleportGary(halfway);
    const menu = dom.document.createElement('div') as unknown as HTMLElement;
    const pauseMeta = dom.document.createElement('div') as unknown as HTMLElement;
    const trailReadout = dom.document.createElement('span') as unknown as HTMLElement;
    const trailTrack = dom.document.createElement('div') as unknown as HTMLElement;
    const stats = dom.document.createElement('div') as unknown as HTMLElement;
    const restartBtn = dom.document.createElement('button') as unknown as HTMLButtonElement;
    const switchOfficialBtn = dom.document.createElement('button') as unknown as HTMLButtonElement;
    const pauseHelp = dom.document.createElement('div') as unknown as HTMLElement;
    renderPauseMenu({
      sim,
      settings: settings.value,
      career: new CareerStore(),
      hooks: { onCue() {}, onChange() {}, tuning: false, onRestart() {}, onNextLevel() {}, onTitle() {} },
      isTouch: false,
      ui: { menu, pauseMeta, trailReadout, trailTrack, stats, restartBtn, switchOfficialBtn, pauseHelp },
    });
    assert.match(pauseMeta.innerHTML, /Auditor's Shift · Rd 1\/2/);
    assert.equal(restartBtn.textContent, 'Restart match');
    assert.equal(trailReadout.textContent, '50%');
  });
});

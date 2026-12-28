// Official Sunset Sprint Leaderboards: deterministic replay capture/verification,
// local & HTTP services, Official eligibility gating, and the lazy leaderboard view.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {
  CommunityError,
  type CommunityCourseDetail,
  type CommunityErrorCode,
} from '../src/community/types';
import {
  getCommunityIdentity,
  resetHostBridgeForTests,
  setLocalHandle,
} from '../src/community/host-bridge';
import { LocalSprintLeaderboardService } from '../src/community/sprint-leaderboard-local';
import { HttpSprintLeaderboardService } from '../src/community/sprint-leaderboard-http';
import { setSprintLeaderboardServiceForTests } from '../src/community/sprint-leaderboard-api';
import type {
  SprintLeaderboardService,
  SprintSubmitInput,
  SprintSubmitResult,
} from '../src/community/sprint-leaderboard-types';
import type { CustomLevelDoc } from '../src/sim/custom-level';
import { LEVELS, type LevelDef } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import {
  SPRINT_REPLAY_VERSION,
  verifySprintReplay,
  type SprintReplayPayload,
} from '../src/sim/sprint-replay';
import { CareerStore } from '../src/ui/career-store';
import { courseRevision } from '../src/ui/run-records';
import type { SprintLeaderboardSummaryState } from '../src/ui/run-summary';
import { FakeElement, installFakeDom } from './fake-dom';
import { makeTestLevel, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => {
  setSprintLeaderboardServiceForTests(null);
  cssHooks.deregister();
});

const TARGETS = { seed: 4242, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 };

function walk(root: FakeElement, visit: (node: FakeElement) => void): void {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) found.push(node);
  });
  return found;
}

function byClass(root: FakeElement, cls: string): FakeElement | null {
  return allByClass(root, cls)[0] ?? null;
}

test('Official Sprint replay capture round-trips through verifySprintReplay and rejects tampering', () => {
  const level = makeTestLevel({ sprint: TARGETS });
  const sim = new Sim({
    level,
    mode: 'sprint',
    modifiers: { ironGary: true },
    seed: TARGETS.seed,
  });
  assert.equal(sim.officialSprint, true);
  assert.equal(sim.exportSprintReplay(2), null, 'unfinished runs do not export');

  ticks(sim, 20);
  const g = sim.gary;
  sim.powers.gust(g.x - 45, g.y + 10, g.x + 175, g.y - 40);
  for (let i = 0; i < 2000 && !sim.won; i++) sim.tick();
  assert.equal(sim.won, true);
  assert.equal(sim.deaths, 0);

  const replay = sim.exportSprintReplay(7);
  assert.ok(replay, 'finished official sprint exports a replay');
  assert.equal(replay.version, SPRINT_REPLAY_VERSION);
  assert.equal(replay.levelId, 'test-hill');
  assert.equal(replay.courseRevision, 7);
  assert.equal(replay.seed, TARGETS.seed);
  assert.deepEqual(replay.loadout, ['gust', 'earth', 'boulder']);
  assert.ok(replay.totalTicks > 0);
  assert.equal(replay.timeMs, Math.round(sim.wonAt!));
  assert.equal(replay.inputs.length, 1);
  const gust = replay.inputs[0];
  assert.equal(gust.kind, 'gust');
  if (gust.kind === 'gust') {
    for (const key of ['x', 'y', 'dx', 'dy'] as const) {
      assert.equal(gust[key], Math.round(gust[key] * 10) / 10, `${key} is rounded to 1 decimal`);
    }
  }

  const verified = verifySprintReplay(replay, level);
  assert.equal(verified.ok, true, verified.reason);
  assert.equal(verified.verifiedTimeMs, replay.timeMs);

  const tamperedTime = verifySprintReplay({ ...replay, timeMs: replay.timeMs + 500 }, level);
  assert.equal(tamperedTime.ok, false);
  const tamperedSeed = verifySprintReplay({ ...replay, seed: replay.seed + 1 }, level);
  assert.equal(tamperedSeed.ok, false);
  const tamperedInputs = verifySprintReplay(
    {
      ...replay,
      inputs: replay.inputs.map((input) =>
        input.kind === 'gust' ? { ...input, tick: input.tick + 10 } : input,
      ),
    },
    level,
  );
  assert.equal(tamperedInputs.ok, false);
  const removedInput = verifySprintReplay({ ...replay, inputs: [] }, level);
  assert.equal(removedInput.ok, false);
  const unknownLevel = verifySprintReplay({ ...replay, levelId: 'no-such-mountain' });
  assert.equal(unknownLevel.ok, false);

  const practice = new Sim({ level, mode: 'sprint', seed: TARGETS.seed });
  ticks(practice, 700);
  assert.equal(practice.exportSprintReplay(2), null, 'practice sprint never exports');

  const tainted = new Sim({
    level,
    mode: 'sprint',
    modifiers: { ironGary: true },
    seed: TARGETS.seed,
  });
  tainted.tainted = true;
  for (let i = 0; i < 2000 && !tainted.won; i++) tainted.tick();
  assert.equal(tainted.won, true);
  assert.equal(tainted.exportSprintReplay(2), null, 'tainted run never exports');

  const custom = new Sim({
    level,
    mode: 'sprint',
    modifiers: { ironGary: true },
    seed: TARGETS.seed,
    customLevel: true,
  });
  for (let i = 0; i < 2000 && !custom.won; i++) custom.tick();
  assert.equal(custom.exportSprintReplay(2), null, 'custom level never exports');
});

test('LocalSprintLeaderboardService seeds benchmarks from LEVELS, upserts PBs per revision, ranks, and updates handles', async () => {
  const dom = installFakeDom();
  try {
    resetHostBridgeForTests();
    localStorage.clear();
    setLocalHandle('LocalHero');
    const service = new LocalSprintLeaderboardService();
    assert.equal(service.mode, 'local');

    for (const entry of LEVELS) {
      const sprint = entry.sprint;
      assert.ok(sprint, `${entry.id} defines Sprint targets`);
      const board = await service.getBoard(entry.id, 2);
      const benchmarks = board.entries.filter((row) => row.isBenchmark);
      assert.equal(benchmarks.length, 4, `${entry.id} seeds 4 benchmark rows`);
      assert.equal(board.totalEntries, 4);
      assert.equal(board.myEntry, null);
      assert.equal(board.mode, 'local');
      for (let i = 1; i < board.entries.length; i++) {
        assert.ok(board.entries[i - 1].timeMs <= board.entries[i].timeMs, `${entry.id} sorted ascending`);
      }
      assert.deepEqual(
        benchmarks.map((row) => row.medal),
        ['deity', 'gold', 'silver', 'bronze'],
      );
      assert.deepEqual(
        benchmarks.map((row) => row.timeMs),
        [
          Math.round(sprint.deitySeconds * 1000),
          Math.round(sprint.goldSeconds * 1000),
          Math.round(sprint.silverSeconds * 1000),
          Math.round(sprint.bronzeSeconds * 1000),
        ],
      );
      for (const row of benchmarks) {
        assert.equal(row.isBenchmark, true);
        assert.equal(row.isMine, false);
        assert.match(row.handle, /^Heaven HR · (Deity|Gold|Silver|Bronze)$/);
      }
    }

    const levelId = 'tutorial';
    const first = await service.submitRun({
      levelId,
      courseRevision: 2,
      timeMs: 30_000,
      loadout: ['gust', 'earth', 'boulder'],
    });
    assert.equal(first.accepted, true);
    assert.equal(first.newPersonalBest, true);
    assert.equal(first.previousBestMs, null);
    assert.equal(first.mode, 'local');
    assert.equal(first.totalEntries, 5);
    assert.equal(first.rank, 3, '30 s sits between Gold 24 s and Silver 36 s');

    let board = await service.getBoard(levelId, 2);
    assert.equal(board.entries.length, 5);
    assert.equal(board.myEntry?.rank, 3);
    assert.equal(board.myEntry?.isMine, true);
    assert.equal(board.myEntry?.handle, 'LocalHero');
    assert.equal(board.myEntry?.medal, 'silver');
    assert.deepEqual(board.myEntry?.loadout, ['gust', 'earth', 'boulder']);

    const slower = await service.submitRun({
      levelId,
      courseRevision: 2,
      timeMs: 40_000,
      loadout: ['gust', 'nimbus', 'chrono'],
    });
    assert.equal(slower.newPersonalBest, false);
    assert.equal(slower.previousBestMs, 30_000);
    board = await service.getBoard(levelId, 2);
    assert.equal(board.myEntry?.timeMs, 30_000, 'slower time does not replace PB');
    assert.deepEqual(board.myEntry?.loadout, ['gust', 'earth', 'boulder']);
    assert.equal(board.totalEntries, 5);

    const faster = await service.submitRun({
      levelId,
      courseRevision: 2,
      timeMs: 20_000,
      loadout: ['gust', 'earth', 'boulder'],
    });
    assert.equal(faster.newPersonalBest, true);
    assert.equal(faster.previousBestMs, 30_000);
    assert.equal(faster.rank, 2);
    board = await service.getBoard(levelId, 2);
    assert.equal(board.myEntry?.timeMs, 20_000);
    assert.equal(board.myEntry?.medal, 'gold');

    setLocalHandle('RenamedHero');
    board = await service.getBoard(levelId, 2);
    assert.equal(getCommunityIdentity().handle, 'RenamedHero');
    assert.equal(board.myEntry?.handle, 'RenamedHero');
    assert.equal(board.entries.find((row) => row.isMine)?.handle, 'RenamedHero');

    const limited = await service.getBoard(levelId, 2, 2);
    assert.equal(limited.entries.length, 2);
    assert.equal(limited.myEntry?.rank, 2);
    assert.equal(limited.totalEntries, 5);

    const otherRevision = await service.getBoard(levelId, 99);
    assert.equal(otherRevision.myEntry, null);
    assert.equal(otherRevision.totalEntries, 4);
    const rev99 = await service.submitRun({
      levelId,
      courseRevision: 99,
      timeMs: 25_000,
      loadout: ['gust', 'earth', 'boulder'],
    });
    assert.equal(rev99.newPersonalBest, true);
    assert.equal((await service.getBoard(levelId, 2)).myEntry?.timeMs, 20_000);
    assert.equal((await service.getBoard(levelId, 99)).myEntry?.timeMs, 25_000);
    assert.ok(localStorage.getItem('kga:sprint:leaderboard:v1'));
  } finally {
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('HttpSprintLeaderboardService sends expected URLs, headers, payloads, and maps errors', async () => {
  const dom = installFakeDom();
  const g = globalThis as unknown as {
    window?: { __KGA_HOST__?: unknown };
    fetch?: typeof fetch;
  };
  const prevHost = g.window?.__KGA_HOST__;
  const prevFetch = globalThis.fetch;
  try {
    resetHostBridgeForTests();
    g.window!.__KGA_HOST__ = {
      user: { id: 'u1', handle: 'PortalHero', token: 'secret-token' },
    };
    type MockMode = 'ok' | '404' | '429' | '500' | 'offline' | 'badjson';
    let mode: MockMode = 'ok';
    const calls: Array<{
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: unknown;
    }> = [];

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const bodyText = typeof init?.body === 'string' ? init.body : undefined;
      calls.push({
        url: String(url),
        method: init?.method ?? 'GET',
        headers,
        body: bodyText ? JSON.parse(bodyText) : undefined,
      });
      if (mode === 'offline') throw new Error('network down');
      if (mode === '404') return new Response(JSON.stringify({ error: 'Not here' }), { status: 404 });
      if (mode === '429') return new Response(JSON.stringify({ error: 'Slow down' }), { status: 429 });
      if (mode === '500') return new Response(JSON.stringify({ error: 'Boom' }), { status: 500 });
      if (mode === 'badjson') {
        return new Response('<html><body>captive</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      if (String(url).includes('/leaderboard')) {
        return new Response(
          JSON.stringify({
            levelId: 'tutorial',
            courseRevision: 2,
            mode: 'local',
            entries: [
              {
                rank: 1,
                handle: 'Heaven HR · Deity',
                actorId: 'heaven-hr:deity',
                timeMs: 18_000,
                loadout: [],
                medal: 'deity',
                achievedAt: 0,
                isBenchmark: true,
              },
            ],
            myEntry: null,
            totalEntries: 1,
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          accepted: true,
          newPersonalBest: true,
          rank: 2,
          totalEntries: 5,
          previousBestMs: null,
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const http = new HttpSprintLeaderboardService('https://portal.example.com/api/kga/');
    assert.equal(http.mode, 'remote');

    const board = await http.getBoard('tutorial', 2, 25);
    assert.equal(
      calls[0].url,
      'https://portal.example.com/api/kga/sprints/tutorial/leaderboard?rev=2&limit=25',
    );
    assert.equal(calls[0].method, 'GET');
    assert.equal(calls[0].headers.Accept, 'application/json');
    assert.ok(calls[0].headers['X-KGA-Device']?.startsWith('dev-'));
    assert.equal(calls[0].headers.Authorization, 'Bearer secret-token');
    assert.equal(board.mode, 'remote');
    assert.equal(board.entries.length, 1);
    assert.equal(board.courseRevision, 2);

    const replay: SprintReplayPayload = {
      version: SPRINT_REPLAY_VERSION,
      levelId: 'tutorial',
      courseRevision: 2,
      seed: 1001,
      loadout: ['gust', 'earth', 'boulder'],
      totalTicks: 100,
      timeMs: 1200,
      inputs: [{ tick: 5, kind: 'earth', x: 300.4, y: 1770.2 }],
    };
    const result = await http.submitRun({
      levelId: 'tutorial',
      courseRevision: 2,
      timeMs: 41_250.6,
      loadout: ['gust', 'earth', 'boulder'],
      replay,
    });
    assert.equal(calls[1].url, 'https://portal.example.com/api/kga/sprints/tutorial/submit');
    assert.equal(calls[1].method, 'POST');
    assert.equal(calls[1].headers['Content-Type'], 'application/json');
    assert.equal(calls[1].headers.Authorization, 'Bearer secret-token');
    assert.ok(calls[1].headers['X-KGA-Device']?.startsWith('dev-'));
    assert.deepEqual(calls[1].body, {
      courseRevision: 2,
      timeMs: 41_251,
      loadout: ['gust', 'earth', 'boulder'],
      handle: 'PortalHero',
      replay,
    });
    assert.equal(result.mode, 'remote');
    assert.equal(result.accepted, true);
    assert.equal(result.newPersonalBest, true);
    assert.equal(result.rank, 2);

    const errorCases: ReadonlyArray<{ mode: MockMode; code: CommunityErrorCode; status?: number }> = [
      { mode: '404', code: 'not_found', status: 404 },
      { mode: '429', code: 'rate_limited', status: 429 },
      { mode: '500', code: 'server', status: 500 },
      { mode: 'offline', code: 'offline' },
      { mode: 'badjson', code: 'server', status: 200 },
    ];
    for (const errorCase of errorCases) {
      mode = errorCase.mode;
      await assert.rejects(
        () => http.getBoard('tutorial', 2),
        (err: unknown) =>
          err instanceof CommunityError &&
          err.code === errorCase.code &&
          (errorCase.status === undefined || err.status === errorCase.status),
      );
      await assert.rejects(
        () =>
          http.submitRun({
            levelId: 'tutorial',
            courseRevision: 2,
            timeMs: 1000,
            loadout: ['gust', 'earth', 'boulder'],
          }),
        (err: unknown) =>
          err instanceof CommunityError &&
          err.code === errorCase.code &&
          (errorCase.status === undefined || err.status === errorCase.status),
      );
    }
  } finally {
    globalThis.fetch = prevFetch;
    if (g.window) g.window.__KGA_HOST__ = prevHost;
    resetHostBridgeForTests();
    dom.restore();
  }
});

interface SessionHarness {
  session: import('../src/app/climb-session').ClimbSession;
  editor: {
    isPlaytesting: boolean;
    editor: unknown | null;
    customLevelDef: LevelDef | null;
    activeCustomDoc: CustomLevelDoc | null;
    activeCommunityCourse: CommunityCourseDetail | null;
    closeEditorIfOpen(): void;
    clearCustomCourse(): void;
    recordCommunityAttemptIfActive(): void;
    recordCommunityClear(): void;
    onPlaytestSimEvents(): void;
    restartPlaytest(): void;
  };
  states: SprintLeaderboardSummaryState[];
}

async function makeSessionHarness(
  ClimbSessionCtor: typeof import('../src/app/climb-session').ClimbSession,
  container: HTMLElement,
  mode: 'casual' | 'sprint',
  modifiers: Record<string, boolean>,
): Promise<SessionHarness> {
  const career = new CareerStore();
  const states: SprintLeaderboardSummaryState[] = [];
  const editor: SessionHarness['editor'] = {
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
  };
  const session = new ClimbSessionCtor({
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
    settings: { value: { sprintGhost: false, autoPause: false } as never },
    restartWipe: {
      covering: false,
      cancel() {},
      run(onCovered) {
        onCovered();
      },
    },
    reducedMotion: () => false,
    editor,
    resetClock() {},
    getDebugTools: () => undefined,
    canRecordClean: true,
    initialLevelId: 'tutorial',
    invincibleParam: false,
    infFaithParam: false,
    initialMode: mode,
    initialModifiers: modifiers,
    skipTitle: true,
    editorRequested: false,
  });

  const renderer = {
    canvas: {} as HTMLCanvasElement,
    renderer: {} as never,
    footContact: undefined,
    holdPorch: false,
    setSim() {},
    async prepareSim() {},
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
    recordClimb() {},
    setLatestUnlocks() {},
    captureSummaryPhoto() {},
    openSummary() {},
    showSummary() {},
    setSprintLeaderboardState(state: SprintLeaderboardSummaryState | null) {
      if (state) states.push(state);
    },
  };
  const storyDirector = {
    isFilmOpen: false,
    isBusy: false,
    player: {} as never,
    registry: {
      registerLazy() {},
      resolve: async () => undefined,
    } as never,
    cancelAll() {},
    beginCeremony: () => () => {},
    checkEligibility: () => ({ play: true, reason: 'first-visit' as const, markHandledOnSkip: false }),
    playById: async () => false,
    playDefinition: async () => true,
    playLazy: async () => false,
    subscribeState: () => () => {},
  };
  const promotionCeremony = {
    isOpen: false,
    destroy() {},
    play: () => false,
  };
  const title = {
    clearTitleQuip() {},
    disposeTitle() {},
    setRunCallback() {},
    clearRunCallback() {},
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
    requisition: {
      open: false,
      show() {},
      close() {},
    },
    bindListeners: false,
  });
  return { session, editor, states };
}

function finishSessionWin(harness: SessionHarness, timeMs: number): void {
  const sim = harness.session.sim;
  sim.now = timeMs;
  sim.won = true;
  sim.wonAt = timeMs;
  harness.session.handleSimEvents([{ type: 'win', seconds: Math.round(timeMs / 1000) }]);
}

test('Official Sprint eligibility gates auto-submission for practice, tainted, custom, and modified runs', async () => {
  const { ClimbSession } = await import('../src/app/climb-session');
  const dom = installFakeDom();
  try {
    resetHostBridgeForTests();
    localStorage.clear();
    const submitted: SprintSubmitInput[] = [];
    const deferred: { resolve?: (result: SprintSubmitResult) => void } = {};
    let submitMode: 'defer' | 'reject' = 'defer';
    const service: SprintLeaderboardService = {
      mode: 'local',
      getBoard: async (levelId, revision) => ({
        levelId,
        courseRevision: revision,
        mode: 'local',
        entries: [],
        myEntry: null,
        totalEntries: 0,
      }),
      submitRun: (input) => {
        submitted.push(input);
        if (submitMode === 'reject') return Promise.reject(new Error('Leaderboard offline'));
        return new Promise<SprintSubmitResult>((resolve) => {
          deferred.resolve = resolve;
        });
      },
    };
    setSprintLeaderboardServiceForTests(service);

    const container = dom.document.createElement('div') as unknown as HTMLElement;
    const official = await makeSessionHarness(ClimbSession, container, 'sprint', { ironGary: true });
    finishSessionWin(official, 12_345);
    assert.equal(submitted.length, 1, 'official sprint submits exactly once');
    assert.equal(official.states[0]?.state, 'pending');
    const input = submitted[0];
    assert.equal(input.levelId, 'tutorial');
    assert.equal(input.courseRevision, courseRevision('tutorial'));
    assert.equal(input.timeMs, 12_345);
    assert.deepEqual(input.loadout, ['gust', 'earth', 'boulder']);
    assert.ok(input.replay, 'official sprint attaches a replay payload');
    assert.equal(input.replay?.levelId, 'tutorial');
    deferred.resolve?.({
      accepted: true,
      newPersonalBest: true,
      rank: 3,
      totalEntries: 5,
      previousBestMs: null,
      mode: 'local',
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(official.states.at(-1)?.state, 'success');

    submitted.length = 0;
    const practice = await makeSessionHarness(ClimbSession, container, 'sprint', {});
    finishSessionWin(practice, 15_000);
    assert.equal(submitted.length, 0, 'practice sprint must not submit');

    const tainted = await makeSessionHarness(ClimbSession, container, 'sprint', { ironGary: true });
    tainted.session.sim.tainted = true;
    finishSessionWin(tainted, 16_000);
    assert.equal(submitted.length, 0, 'tainted run must not submit');

    const custom = await makeSessionHarness(ClimbSession, container, 'sprint', { ironGary: true });
    custom.editor.customLevelDef = makeTestLevel();
    finishSessionWin(custom, 17_000);
    assert.equal(submitted.length, 0, 'custom level must not submit');

    const modified = await makeSessionHarness(ClimbSession, container, 'sprint', {
      ironGary: true,
      extraDumb: true,
    });
    finishSessionWin(modified, 18_000);
    assert.equal(submitted.length, 0, 'non-official modifier must not submit');

    submitMode = 'reject';
    submitted.length = 0;
    const failing = await makeSessionHarness(ClimbSession, container, 'sprint', { ironGary: true });
    finishSessionWin(failing, 19_000);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(submitted.length, 1);
    assert.equal(failing.states[0]?.state, 'pending');
    const failedState = failing.states.at(-1);
    assert.equal(failedState?.state, 'error');
    assert.match(failedState?.state === 'error' ? failedState.error : '', /offline/i);

    submitMode = 'defer';
    submitted.length = 0;
    const stale = await makeSessionHarness(ClimbSession, container, 'sprint', { ironGary: true });
    finishSessionWin(stale, 20_000);
    assert.equal(stale.states.length, 1);
    stale.session.resetClimbState();
    deferred.resolve?.({
      accepted: true,
      newPersonalBest: true,
      rank: 1,
      totalEntries: 5,
      previousBestMs: null,
      mode: 'local',
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(stale.states.length, 1, 'stale async submit callback is ignored after reset');
  } finally {
    setSprintLeaderboardServiceForTests(null);
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('RunSummary shows Official Sprint leaderboard rank, offline note, View Leaderboard, and handle rename', async () => {
  const { RunSummary } = await import('../src/ui/run-summary');
  const dom = installFakeDom();
  try {
    resetHostBridgeForTests();
    localStorage.clear();
    setLocalHandle('SummaryHero');
    const root = new FakeElement('div');
    const opened: string[] = [];
    const summary = new RunSummary(root as unknown as HTMLElement, {
      onEquipSkin: () => false,
      onOpenWardrobe: () => {},
      onViewSprintLeaderboard: (levelId) => opened.push(levelId),
    });
    const sim = {
      mode: 'sprint',
      now: 38_420,
      deaths: 0,
      friendlyFireDeaths: 0,
      modifiers: { ironGary: true },
      shrines: [],
      peakZeal: 0.8,
      featherLandings: 2,
      miracles: 1,
      level: { id: 'tutorial', name: 'Sunny Foothills', sprint: TARGETS },
      gary: { injuries: [] },
    } as unknown as Sim;
    summary.show(sim, true);
    summary.setSprintLeaderboardState({ state: 'pending', levelId: 'tutorial' });
    assert.match(byClass(root, 'summary-sprint-lb-badge')?.textContent ?? '', /Filing Official Sprint time/);

    summary.setSprintLeaderboardState({
      state: 'success',
      levelId: 'tutorial',
      result: {
        accepted: true,
        newPersonalBest: true,
        rank: 3,
        totalEntries: 5,
        previousBestMs: null,
        mode: 'local',
      },
    });
    const badge = byClass(root, 'summary-sprint-lb-badge');
    assert.match(badge?.textContent ?? '', /Rank #3/);
    assert.match(badge?.textContent ?? '', /Local Board/);
    assert.match(badge?.textContent ?? '', /New PB!/);
    byClass(root, 'summary-sprint-lb-view')!.trigger('click');
    assert.deepEqual(opened, ['tutorial']);

    byClass(root, 'summary-sprint-lb-handle-btn')!.trigger('click');
    const input = byClass(root, 'summary-sprint-lb-handle-input')!;
    assert.equal(input.value, 'SummaryHero');
    input.value = 'SummaryRenamed';
    byClass(root, 'summary-sprint-lb-save')!.trigger('click');
    assert.equal(getCommunityIdentity().handle, 'SummaryRenamed');
    assert.match(byClass(root, 'summary-sprint-lb-handle-btn')!.textContent, /@SummaryRenamed/);

    summary.setSprintLeaderboardState({
      state: 'error',
      levelId: 'tutorial',
      error: 'Could not reach the Sprint leaderboard.',
    });
    assert.ok(byClass(root, 'summary-sprint-lb-note'));
    assert.match(root.innerHTML, /review-log/, 'summary remains intact after a submission failure');

    // Regression: when submitRun resolves during summit celebration BEFORE summary.show() runs,
    // show() must preserve and render the matching Official Sprint leaderboard state.
    summary.setSprintLeaderboardState({
      state: 'success',
      levelId: 'tutorial',
      result: {
        accepted: true,
        newPersonalBest: true,
        rank: 2,
        totalEntries: 5,
        previousBestMs: 38_420,
        mode: 'local',
      },
    });
    summary.show(sim, true);
    assert.match(
      byClass(root, 'summary-sprint-lb-badge')?.textContent ?? '',
      /Rank #2 · Local Board · New PB!/,
      'pre-resolved leaderboard result survives summary.show()',
    );

    // Non-matching level must clear stale leaderboard state.
    summary.show({ ...sim, level: { ...sim.level, id: 'mt-blunder' } } as unknown as Sim, true);
    assert.equal(byClass(root, 'summary-sprint-lb-badge'), null);
  } finally {
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('SprintLeaderboardView renders tabs/table, edits handles, shows Your Rank, and disposes listeners', async () => {
  const { SprintLeaderboardView } = await import('../src/ui/sprint-leaderboard-view');
  const dom = installFakeDom();
  try {
    resetHostBridgeForTests();
    localStorage.clear();
    setLocalHandle('ViewHero');
    let board = await new LocalSprintLeaderboardService().getBoard('tutorial', courseRevision('tutorial'));
    const service: SprintLeaderboardService = {
      mode: 'local',
      getBoard: async () => board,
      submitRun: async () => ({
        accepted: true,
        newPersonalBest: true,
        rank: 1,
        totalEntries: 5,
        previousBestMs: null,
        mode: 'local',
      }),
    };
    setSprintLeaderboardServiceForTests(service);
    const root = new FakeElement('div');
    let backCalls = 0;
    let sprinted: string | null = null;
    const view = new SprintLeaderboardView(root as unknown as HTMLElement, {
      onBack: () => {
        backCalls++;
      },
      onSprintMountain: (levelId) => {
        sprinted = levelId;
      },
    });
    view.show('tutorial');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(allByClass(root, 'sl-tab').length, LEVELS.length);
    assert.equal(allByClass(root, 'sl-tab')[0].getAttribute('role'), 'tab');
    assert.ok(byClass(root, 'sl-ledger'), 'renders timeclock ledger');
    assert.equal(allByClass(root, 'sl-par-line').length, 4, 'renders 4 speedrun medal par lines');
    assert.ok(byClass(root, 'sl-empty-hint'), 'invites unranked player to beat a par line');
    assert.ok(byClass(root, 'sl-mode-pill')?.textContent.includes('Local Board'));

    byClass(root, 'sl-sprint-btn')!.trigger('click');
    assert.equal(sprinted, 'tutorial');

    const handleBtn = byClass(root, 'sl-handle-btn')!;
    handleBtn.trigger('click');
    const input = byClass(root, 'sl-handle-input')!;
    assert.equal(input.value, 'ViewHero');
    input.value = 'ViewRenamed';
    byClass(root, 'sl-handle-save')!.trigger('click');
    assert.equal(getCommunityIdentity().handle, 'ViewRenamed');
    assert.match(byClass(root, 'sl-handle-btn')!.textContent, /@ViewRenamed/);

    board = { ...board, mode: 'local' };
    dom.dispatchWindow('keydown', { key: 'Escape' });
    assert.equal(backCalls, 1);
    view.dispose();
    dom.dispatchWindow('keydown', { key: 'Escape' });
    assert.equal(backCalls, 1, 'dispose removes the window Escape listener');
  } finally {
    setSprintLeaderboardServiceForTests(null);
    resetHostBridgeForTests();
    dom.restore();
  }
});

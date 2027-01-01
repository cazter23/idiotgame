import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CinematicTimeline, type TimelineCueEvent } from '../src/cinematics/timeline';
import { CinematicRegistry } from '../src/cinematics/registry';
import { evaluateFilmEligibility } from '../src/cinematics/eligibility';
import { InputReleaseGuard } from '../src/cinematics/input-guard';
import { CinematicPlayer } from '../src/cinematics/player';
import { StoryDirector } from '../src/cinematics/director';
import type { CinematicContext, CinematicDefinition, FilmMusicSpec } from '../src/cinematics/types';
import { MUSIC_TRACKS } from '../src/audio/samples';
import { foothills } from '../src/cinematics/foothills';
import { reserve } from '../src/cinematics/reserve';
import { escalation } from '../src/cinematics/escalation';
import { finale } from '../src/cinematics/finale';
import { defaultSettings, parseSettings, SettingsStore, SETTINGS_STORAGE_KEY } from '../src/ui/settings';
import { installFakeDom, withFakeDom } from './fake-dom';

function makeContext(overrides: Partial<CinematicContext> = {}): CinematicContext {
  return {
    skinId: 'classic',
    mountainsCleared: 6,
    totalMountains: 6,
    totalShrines: 3,
    totalDeaths: 4,
    totalSaves: 2,
    reducedMotion: false,
    ...overrides,
  };
}

function makeDummyDef(overrides: Partial<CinematicDefinition> = {}): CinematicDefinition {
  return {
    id: 'test-film',
    title: 'Test Film',
    duration: 20,
    musicEnd: 15,
    chapters: [
      { id: 'c0', name: 'Intro', start: 0, end: 10 },
      { id: 'c1', name: 'Climax', start: 10, end: 20 },
    ],
    cues: [
      { at: 2, cue: 'paper' },
      { at: 8, cue: 'stamp' },
      { at: 12, cue: 'chime' },
    ],
    waits: [
      {
        id: 'breeze',
        start: 5,
        timeoutAt: 8,
        prompt: 'Send a gentle breeze',
        keyLabel: 'Space',
        actionCue: 'breeze',
        emitOnRespond: true,
      },
    ],
    createScene: () => ({ draw: () => {}, dispose: () => {} }),
    caption: (state) => (state.time >= 10 ? '<div>second</div>' : '<div>first</div>'),
    ...overrides,
  };
}

test('CinematicTimeline handles progression, pause/resume, speed, seeking, frame stepping, and one-shot cues', () => {
  const tl = new CinematicTimeline(makeDummyDef());
  const events: TimelineCueEvent[] = [];
  const onEvent = (e: TimelineCueEvent) => events.push(e);

  tl.tick(3, onEvent);
  assert.equal(tl.time, 3);
  assert.equal(tl.chapter, 0);
  assert.deepEqual(events.map((e) => e.cue), ['paper']);

  // Paused tick must not advance or fire cues.
  tl.pause();
  tl.tick(5, onEvent);
  assert.equal(tl.time, 3);
  assert.equal(events.length, 1);

  tl.resume();
  tl.setSpeed(2);
  tl.tick(1.5, onEvent); // +3.0s -> 6.0s (inside wait 5..8)
  assert.equal(tl.time, 6);
  assert.equal(tl.waiting, true);
  assert.equal(tl.activeWait?.id, 'breeze');

  // Responding resolves once and emits actionCue.
  assert.ok(tl.respond(undefined, onEvent));
  assert.equal(tl.respond(undefined, onEvent), null);
  assert.equal(tl.waiting, false);
  assert.deepEqual(events.map((e) => e.cue), ['paper', 'breeze']);

  // Crossing timeoutAt after already responding does not double-emit breeze.
  tl.setSpeed(1);
  tl.tick(4, onEvent);
  assert.equal(tl.time, 10);
  assert.equal(tl.chapter, 1);
  assert.equal(events.filter((e) => e.cue === 'breeze').length, 1);
  assert.equal(events.filter((e) => e.cue === 'stamp').length, 1);

  // Seeking backwards clears responses and never replays historical cues.
  events.length = 0;
  tl.seekChapter(1);
  assert.equal(tl.time, 10);
  assert.equal(events.length, 0);
  tl.seekTime(5);
  assert.equal(tl.waiting, true);
  assert.equal(events.length, 0);

  // Frame stepping moves smoothly without firing audio.
  tl.stepFrames(6, 60);
  assert.ok(Math.abs(tl.time - 5.1) < 1e-6);
  assert.equal(events.length, 0);

  // Timeout auto-resolves and emits breeze once.
  tl.tick(4, onEvent);
  assert.equal(tl.getWaitTime('breeze'), 8);
  assert.equal(events.filter((e) => e.cue === 'breeze').length, 1);
  assert.equal(events.find((e) => e.cue === 'breeze')?.source, 'wait-timeout');
});

test('evaluateFilmEligibility enforces Once, Always, Skip, replay, preview, quick-restart, and unimplemented safety', () => {
  const base = {
    filmId: '006C',
    implemented: true,
    isCasualCampaign: true,
    isEligible: true,
    handledFilms: [] as string[],
  };

  assert.equal(evaluateFilmEligibility({ ...base, filmMode: 'once' }).play, true);
  assert.equal(evaluateFilmEligibility({ ...base, filmMode: 'once', handledFilms: ['006C'] }).play, false);

  assert.equal(evaluateFilmEligibility({ ...base, filmMode: 'always', handledFilms: ['006C'] }).play, true);
  assert.equal(evaluateFilmEligibility({ ...base, filmMode: 'always', isQuickRestart: true }).play, false);

  const skipped = evaluateFilmEligibility({ ...base, filmMode: 'skip' });
  assert.equal(skipped.play, false);
  assert.equal(skipped.markHandledOnSkip, true);

  // Unimplemented films and ineligible/non-casual runs never play and never mark handled.
  for (const filmMode of ['once', 'always', 'skip'] as const) {
    const unimpl = evaluateFilmEligibility({ ...base, filmMode, implemented: false });
    assert.equal(unimpl.play, false);
    assert.equal(unimpl.markHandledOnSkip, false);

    const sprint = evaluateFilmEligibility({ ...base, filmMode, isCasualCampaign: false });
    assert.equal(sprint.play, false);
    assert.equal(sprint.markHandledOnSkip, false);

    const tainted = evaluateFilmEligibility({ ...base, filmMode, isEligible: false });
    assert.equal(tainted.play, false);
    assert.equal(tainted.markHandledOnSkip, false);

    assert.equal(evaluateFilmEligibility({ ...base, filmMode, isReplay: true }).play, true);
    assert.equal(evaluateFilmEligibility({ ...base, filmMode, isPreview: true }).play, true);
  }
});

test('filmMode setting defaults to skip, parses defensively, and persists independently', () => {
  assert.equal(defaultSettings().filmMode, 'skip');
  assert.equal(parseSettings(JSON.stringify({ filmMode: 'once' })).filmMode, 'once');
  assert.equal(parseSettings(JSON.stringify({ filmMode: 'always' })).filmMode, 'always');
  assert.equal(parseSettings(JSON.stringify({ filmMode: 'skip' })).filmMode, 'skip');
  assert.equal(parseSettings(JSON.stringify({ filmMode: 'invalid' })).filmMode, 'skip');

  const bag = new Map<string, string>();
  const prevStorage = (globalThis as { localStorage?: unknown }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => bag.get(k) ?? null,
    setItem: (k: string, v: string) => void bag.set(k, v),
    removeItem: (k: string) => void bag.delete(k),
  };
  try {
    const store = new SettingsStore(false);
    store.update({ filmMode: 'always' });
    assert.equal(JSON.parse(bag.get(SETTINGS_STORAGE_KEY)!).filmMode, 'always');
    const reloaded = new SettingsStore(false);
    assert.equal(reloaded.value.filmMode, 'always');
  } finally {
    (globalThis as { localStorage?: unknown }).localStorage = prevStorage;
  }
});

test('InputReleaseGuard blocks held keys/pointers until release or fallback timeout', () => {
  const guard = new InputReleaseGuard();
  guard.arm({ type: 'keydown', key: 'Escape' }, 100);
  assert.equal(guard.shouldBlockKey({ key: 'Escape' }, 120), true);
  assert.equal(guard.shouldBlockKey({ key: 'escape' }, 150), true);
  assert.equal(guard.shouldBlockKey({ key: 'Enter' }, 150), false);
  // After fallback window expires, guard auto-clears.
  assert.equal(guard.shouldBlockKey({ key: 'Escape' }, 900), false);

  guard.arm({ type: 'pointer', pointerId: 7 }, 1000);
  assert.equal(guard.shouldBlockPointer({ pointerId: 7 }, 1050), true);
  assert.equal(guard.shouldBlockPointer({ pointerId: 2 }, 1050), false);
});

test('CinematicRegistry registers, lists, and unregisters definitions by stable ID', () => {
  const reg = new CinematicRegistry();
  const def = makeDummyDef({ id: '001A' });
  assert.equal(reg.has('001A'), false);
  reg.register(def);
  assert.equal(reg.has('001A'), true);
  assert.equal(reg.get('001A')?.title, 'Test Film');
  assert.deepEqual(reg.ids(), ['001A']);
  assert.equal(reg.unregister('001A'), true);
  assert.equal(reg.list().length, 0);
});

function patchFakeDomForPlayer(
  document: { createElement: (tag: string) => unknown; createComment?: (text: string) => unknown },
  ...initial: unknown[]
): () => void {
  const g = globalThis as unknown as {
    requestAnimationFrame?: (cb: FrameRequestCallback) => number;
    cancelAnimationFrame?: (id: number) => void;
  };
  const prevRaf = g.requestAnimationFrame;
  const prevCaf = g.cancelAnimationFrame;
  let nextId = 1;
  g.requestAnimationFrame = () => nextId++;
  g.cancelAnimationFrame = () => {};

  const patchNode = (node: unknown) => {
    const el = node as Record<string, unknown>;
    if (typeof el.replaceWith !== 'function') {
      el.replaceWith = (other: unknown) => {
        const p = el.parentNode as { children: unknown[] } | null;
        if (!p) return;
        const idx = p.children.indexOf(el);
        if (idx >= 0) {
          p.children[idx] = other;
          (other as Record<string, unknown>).parentNode = p;
          el.parentNode = null;
        }
      };
    }
    if (typeof el.prepend !== 'function') {
      el.prepend = (child: unknown) => {
        const children = el.children as unknown[];
        children.unshift(child);
        (child as Record<string, unknown>).parentNode = el;
      };
    }
  };
  const origCreate = document.createElement.bind(document);
  document.createElement = (tag: string) => {
    const node = origCreate(tag);
    patchNode(node);
    return node;
  };
  document.createComment = () => {
    const comment = origCreate('span');
    patchNode(comment);
    return comment;
  };
  for (const node of initial) patchNode(node);

  return () => {
    g.requestAnimationFrame = prevRaf;
    g.cancelAnimationFrame = prevCaf;
  };
}

test('CinematicPlayer restores canvas, handles rapid skips once, and survives draw exceptions', () => {
  withFakeDom(({ document }) => {
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {

    let disposed = 0;
    let stops = 0;
    let doneCount = 0;
    const player = new CinematicPlayer(parent as unknown as HTMLElement, {
      canvas: canvas as unknown as HTMLCanvasElement,
      onMusic: () => {},
      onStopMusic: () => { stops++; },
      onCue: () => {},
    });

    const ok = player.play(
      makeDummyDef({
        createScene: () => ({ draw: () => {}, dispose: () => { disposed++; } }),
      }),
      makeContext(),
      { onDone: () => { doneCount++; } },
    );
    assert.equal(ok, true);
    assert.equal(player.isOpen, true);
    assert.notEqual(canvas.parentNode, gameWrap);

    // Rapid repeated skip invokes onDone and dispose strictly once and restores the canvas.
    player.skip();
    player.skip();
    player.skip();
    assert.equal(player.isOpen, false);
    assert.equal(doneCount, 1);
    assert.equal(disposed, 1);
    assert.equal(stops, 1);
    assert.equal(canvas.parentNode, gameWrap);

    // Draw exception closes cleanly, restores canvas, and notifies onError once.
    let errCalls = 0;
    const started = player.play(
      makeDummyDef({
        createScene: () => ({
          draw: () => { throw new Error('boom'); },
          dispose: () => { disposed++; },
        }),
      }),
      makeContext(),
      {
        onDone: () => { doneCount++; },
        onError: () => { errCalls++; },
      },
    );
    assert.equal(started, false);
    assert.equal(errCalls, 1);
    assert.equal(doneCount, 1);
    assert.equal(disposed, 2);
    assert.equal(canvas.parentNode, gameWrap);
    } finally {
      restore();
    }
  });
});

test('StoryDirector coordinates exclusivity, async prep cancellation, handledFilms isolation, and failure fallbacks', async () => {
  const dom = installFakeDom();
  const { document } = dom;
  try {
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {
    const handled: string[] = [];
    let cutsceneActive = false;
    let gameplaySuspended = false;
    let filmMode: 'once' | 'always' | 'skip' = 'once';

    const director = new StoryDirector(parent as unknown as HTMLElement, {
      player: {
        canvas: canvas as unknown as HTMLCanvasElement,
        onMusic: () => {},
        onStopMusic: () => {},
        onCue: () => {},
      },
      getFilmMode: () => filmMode,
      getHandledFilms: () => handled,
      onFilmHandled: (id) => {
        if (!handled.includes(id)) handled.push(id);
      },
      setCutsceneActive: (active) => { cutsceneActive = active; },
      suspendGameplay: () => { gameplaySuspended = true; },
      resumeGameplay: () => { gameplaySuspended = false; },
    });

    // 1. Preview never marks handledFilms.
    director.registry.register(makeDummyDef({ id: '006C' }));
    let previewDone = 0;
    const prevStarted = await director.playById('006C', {
      kind: 'preview',
      context: makeContext({ isPreview: true }),
      onDone: () => { previewDone++; },
    });
    assert.equal(prevStarted, true);
    assert.equal(director.currentOwner, 'film');
    assert.equal(cutsceneActive, true);
    assert.equal(gameplaySuspended, true);
    director.player.skip();
    assert.equal(previewDone, 1);
    assert.equal(handled.length, 0, 'preview must not mutate handledFilms');
    assert.equal(director.currentOwner, 'none');
    assert.equal(cutsceneActive, false);
    assert.equal(gameplaySuspended, false);

    // 2. Async prepare cancellation drops stale completion cleanly.
    let resolvePrep!: () => void;
    director.registry.register(makeDummyDef({
      id: 'slow',
      prepare: () => new Promise<void>((res) => { resolvePrep = res; }),
    }));
    const slowPromise = director.playById('slow', {
      kind: 'opening',
      context: makeContext(),
      isCasualCampaign: true,
      isEligible: true,
    });
    director.cancelAll();
    resolvePrep();
    assert.equal(await slowPromise, false);
    assert.equal(director.isFilmOpen, false);
    assert.equal(cutsceneActive, false);
    assert.equal(gameplaySuspended, false);

    // 3. Closing failure still invokes onDone so ceremony/results open.
    director.registry.register(makeDummyDef({
      id: 'broken-close',
      createScene: () => { throw new Error('missing asset'); },
    }));
    let fallbackDone = 0;
    const brokenRes = await director.playById('broken-close', {
      kind: 'closing',
      context: makeContext(),
      isCasualCampaign: true,
      isEligible: true,
      onDone: () => { fallbackDone++; },
    });
    assert.equal(brokenRes, false);
    assert.equal(fallbackDone, 1);
    assert.equal(director.currentOwner, 'none');
    assert.equal(gameplaySuspended, false);

    // 4. Opening failure resumes gameplay without hanging.
    let openDone = 0;
    await director.playById('broken-close', {
      kind: 'opening',
      context: makeContext(),
      isCasualCampaign: true,
      isEligible: true,
      onDone: () => { openDone++; },
    });
    assert.equal(openDone, 0);
    assert.equal(director.currentOwner, 'none');
    assert.equal(gameplaySuspended, false);

    // 5. Genuine closing play marks handledFilms once; Skip preference suppresses auto-play.
    let closeDone = 0;
    await director.playById('006C', {
      kind: 'closing',
      context: makeContext(),
      isCasualCampaign: true,
      isEligible: true,
      onDone: () => { closeDone++; },
    });
    director.player.skip();
    assert.equal(closeDone, 1);
    assert.deepEqual(handled, ['006C']);

    filmMode = 'skip';
    let skippedDone = 0;
    const auto = await director.playById('006C', {
      kind: 'closing',
      context: makeContext(),
      isCasualCampaign: true,
      isEligible: true,
      onDone: () => { skippedDone++; },
    });
    assert.equal(auto, false);
    assert.equal(skippedDone, 1);

    // 6. Manual replay still works even when filmMode is 'skip'.
    let replayDone = 0;
    const replayStarted = await director.playById('006C', {
      kind: 'replay',
      context: makeContext({ isManualReplay: true }),
      onDone: () => { replayDone++; },
    });
    assert.equal(replayStarted, true);
    director.player.skip();
    assert.equal(replayDone, 1);

    // 7. Ceremony ownership cancels any running film.
    await director.playById('006C', {
      kind: 'preview',
      context: makeContext({ isPreview: true }),
    });
    assert.equal(director.isFilmOpen, true);
    let ceremonyCleaned = false;
    const release = director.beginCeremony(() => { ceremonyCleaned = true; });
    assert.equal(director.isFilmOpen, false);
    assert.equal(director.currentOwner, 'ceremony');
    release();
    release();
    assert.equal(director.currentOwner, 'none');
    assert.equal(ceremonyCleaned, false);
    director.dispose();
    } finally {
      restore();
    }
  } finally {
    dom.restore();
  }
});

test('StoryDirector cancelAll aborts an archive replay once and unlocks a closed first-case dialog', async () => {
  const dom = installFakeDom();
  try {
    const { document } = dom;
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {
      const archiveDialog = document.createElement('dialog');
      archiveDialog.className = 'first-case';
      document.body.appendChild(archiveDialog);
      const hasArchiveDialog = () => document.body.children.some((child) => child.classList.contains('first-case'));

      const director = new StoryDirector(parent as unknown as HTMLElement, {
        player: {
          canvas: canvas as unknown as HTMLCanvasElement,
          onMusic: () => {},
          onStopMusic: () => {},
          onCue: () => {},
        },
        getFilmMode: () => 'always',
        getHandledFilms: () => [],
        setCutsceneActive: () => {},
        suspendGameplay: () => {},
        resumeGameplay: () => {},
      });
      director.registry.register(makeDummyDef({ id: '001A' }));

      let replaying = true;
      let cancelled = 0;
      const started = await director.playById('001A', {
        kind: 'replay',
        context: makeContext({ isManualReplay: true }),
        onCancel: () => {
          cancelled += 1;
          replaying = false;
          archiveDialog.remove();
        },
      });
      assert.equal(started, true);
      assert.equal(hasArchiveDialog(), true);

      director.cancelAll();
      assert.equal(cancelled, 1);
      assert.equal(replaying, false);
      assert.equal(hasArchiveDialog(), false, 'closed archive dialog must be removed after cancel');
      director.cancelAll();
      assert.equal(cancelled, 1, 'cancel handler must run at most once');

      let cancelAfterDone = 0;
      const startedAgain = await director.playById('001A', {
        kind: 'replay',
        context: makeContext({ isManualReplay: true }),
        onCancel: () => { cancelAfterDone += 1; },
      });
      assert.equal(startedAgain, true);
      director.player.skip();
      assert.equal(cancelAfterDone, 0, 'normal completion/skip must not invoke onCancel');
      director.dispose();
    } finally {
      restore();
    }
  } finally {
    dom.restore();
  }
});

test('CinematicPlayer dispatches FilmMusicSpec beds, track switches, silence windows, and timed seeks', () => {
  withFakeDom(({ document }) => {
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {
      const musicCalls: Array<number | FilmMusicSpec | null> = [];
      const player = new CinematicPlayer(parent as unknown as HTMLElement, {
        canvas: canvas as unknown as HTMLCanvasElement,
        onMusic: (spec) => musicCalls.push(spec),
        onStopMusic: () => {},
        onCue: () => {},
      });
      player.play(
        makeDummyDef({
          duration: 30,
          chapters: [
            { id: 'c0', name: 'Bed A', start: 0, end: 10 },
            { id: 'c1', name: 'Silence', start: 10, end: 15 },
            { id: 'c2', name: 'Timed', start: 15, end: 30 },
          ],
          music: (t) => {
            if (t < 10) return { track: 'menu', loop: true };
            if (t < 15) return null;
            return { track: 'ending', offset: t - 15, loop: false };
          },
        }),
        makeContext(),
        { onDone: () => {} },
      );

      assert.deepEqual(musicCalls, [{ track: 'menu', loop: true }]);

      // Seeking within the same looping bed does not restart it.
      player.seekTime(4);
      assert.equal(musicCalls.length, 1);

      // Entering a silence window stops music cleanly once.
      player.seekTime(11);
      player.seekTime(13);
      assert.deepEqual(musicCalls.slice(1), [null]);

      // Entering and seeking inside a timed non-looping cue re-seeks to exact offsets.
      player.seekTime(17);
      player.seekTime(22);
      assert.deepEqual(musicCalls.slice(2), [
        { track: 'ending', offset: 2, loop: false },
        { track: 'ending', offset: 7, loop: false },
      ]);

      // Pausing silences; resuming re-syncs timed playback.
      player.pause();
      assert.equal(musicCalls[musicCalls.length - 1], null);
      player.resume();
      assert.deepEqual(musicCalls[musicCalls.length - 1], { track: 'ending', offset: 7, loop: false });

      player.destroy();
    } finally {
      restore();
    }
  });
});

test('003B dynamically shifts Gary hello? caption when the player answers the breeze early', () => {
  const def = reserve({} as never, '003B');
  const ctx = makeContext();
  const baseState = {
    duration: def.duration,
    chapter: 3,
    chapterDef: def.chapters[3],
    shotIndex: 0,
    paused: false,
    speed: 1,
    reducedMotion: false,
    activeWait: null,
  };

  // Early breeze at t=12.2 triggers hello? around t=15.2 instead of leaving a 6.5s dead gap.
  const early = def.caption({ ...baseState, time: 15.2, waitResponses: { breeze: 12.2 } }, ctx);
  assert.ok(typeof early === 'string' && early.includes('hello?'));

  // Without an early response (timeout at 16), t=15.2 stays quiet and hello? appears after 18.25.
  const quiet = def.caption({ ...baseState, time: 15.2, waitResponses: {} }, ctx);
  assert.equal(quiet, '');
  const late = def.caption({ ...baseState, time: 18.8, waitResponses: {} }, ctx);
  assert.ok(typeof late === 'string' && late.includes('hello?'));
});

test('all 13 campaign story cutscenes (001A–006B) resolve valid registered music specs across their timelines', () => {
  const registered = new Set<string>(MUSIC_TRACKS);
  const gl = {} as never;
  const defs = [
    foothills(gl, '001A'),
    foothills(gl, '001B'),
    foothills(gl, '001C'),
    reserve(gl, '002A'),
    reserve(gl, '002B'),
    reserve(gl, '003A'),
    reserve(gl, '003B'),
    escalation(gl, '004A'),
    escalation(gl, '004B'),
    escalation(gl, '005A'),
    escalation(gl, '005B'),
    finale(gl, '006A'),
    finale(gl, '006B'),
  ];
  for (const def of defs) {
    assert.ok(def.music, `${def.id} should define a music schedule`);
    for (const t of [0, def.duration * 0.5, def.duration - 0.5]) {
      const spec = def.music(t);
      assert.ok(spec && registered.has(spec.track), `${def.id} @ ${t}s should resolve a registered track`);
    }
  }
  // Verify multi-bed transitions in 002B and exact-timed non-looping score in 005B.
  const b2 = defs.find((d) => d.id === '002B')!;
  assert.equal(b2.music!(2)?.track, 'cutscene-gary-whimsy');
  assert.equal(b2.music!(12)?.track, 'cutscene-hr-bossa');
  assert.equal(b2.music!(17)?.track, 'cutscene-auditor-loop');
  const door = defs.find((d) => d.id === '005B')!;
  assert.deepEqual(door.music!(22), { track: 'cutscene-005b-the-door', offset: 22, loop: false });
});

test('StoryDirector covers the canvas during async prepare and stops music on failure or cancel', async () => {
  const dom = installFakeDom();
  try {
    const { document } = dom;
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {
      let stops = 0;
      const director = new StoryDirector(parent as unknown as HTMLElement, {
        player: {
          canvas: canvas as unknown as HTMLCanvasElement,
          onMusic: () => {},
          onStopMusic: () => { stops++; },
          onCue: () => {},
        },
        getFilmMode: () => 'always',
        getHandledFilms: () => [],
        setCutsceneActive: () => {},
        suspendGameplay: () => {},
        resumeGameplay: () => {},
      });

      const hasPrepVeil = () =>
        (parent.children as unknown as Array<{ className?: string }>).some((c) => c.className === 'ec-prep-veil');

      let resolvePrep!: () => void;
      director.registry.register(makeDummyDef({
        id: 'slow-open',
        prepare: () => new Promise<void>((res) => { resolvePrep = res; }),
      }));
      const playPromise = director.playById('slow-open', { kind: 'opening', context: makeContext() });
      assert.equal(hasPrepVeil(), true, 'opaque prep veil should cover canvas while prepare() is pending');
      resolvePrep();
      await playPromise;
      assert.equal(hasPrepVeil(), false, 'prep veil should be removed once player mounts');
      assert.equal(director.isFilmOpen, true);
      director.cancelAll();
      assert.equal(stops >= 1, true);

      // Failed prepare() removes the veil and invokes onStopMusic() so endingPlaying cannot stick.
      const stopsBeforeFail = stops;
      director.registry.register(makeDummyDef({
        id: 'fail-open',
        prepare: () => Promise.reject(new Error('network fail')),
      }));
      const origError = console.error;
      console.error = () => {};
      try {
        await director.playById('fail-open', { kind: 'opening', context: makeContext() });
      } finally {
        console.error = origError;
      }
      assert.equal(hasPrepVeil(), false);
      assert.equal(stops, stopsBeforeFail + 1);
      director.dispose();
    } finally {
      restore();
    }
  } finally {
    dom.restore();
  }
});

test('CinematicRegistry.registerLazy and StoryDirector resolve lazily, skip without loading, cancel cleanly, and recover on error', async () => {
  const dom = installFakeDom();
  try {
    const { document } = dom;
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {
      let filmMode: 'skip' | 'always' = 'skip';
      const handled: string[] = [];
      let stops = 0;
      const director = new StoryDirector(parent as unknown as HTMLElement, {
        player: {
          canvas: canvas as unknown as HTMLCanvasElement,
          onMusic: () => {},
          onStopMusic: () => { stops++; },
          onCue: () => {},
        },
        getFilmMode: () => filmMode,
        getHandledFilms: () => handled,
        onFilmHandled: (id) => handled.push(id),
        setCutsceneActive: () => {},
        suspendGameplay: () => {},
        resumeGameplay: () => {},
      });

      const hasPrepVeil = () =>
        (parent.children as unknown as Array<{ className?: string }>).some((c) => c.className === 'ec-prep-veil');

      let loads = 0;
      director.registry.registerLazy({ id: '002A', title: 'Closed for a Reason', duration: 12 }, async () => {
        loads++;
        return makeDummyDef({ id: '002A', title: 'Closed for a Reason', duration: 12 });
      });

      assert.equal(director.registry.has('002A'), true);
      assert.equal(director.registry.get('002A'), undefined);
      assert.deepEqual(director.registry.getMeta('002A'), { id: '002A', title: 'Closed for a Reason', duration: 12 });
      assert.equal(director.registry.listMeta().length, 1);
      assert.equal(loads, 0);

      // When filmMode is 'skip', playById skips without invoking the lazy loader.
      let skipDone = false;
      const skipped = await director.playById('002A', {
        kind: 'opening',
        context: makeContext(),
        onDone: () => { skipDone = true; },
      });
      assert.equal(skipped, false);
      assert.equal(skipDone, true);
      assert.deepEqual(handled, ['002A']);
      assert.equal(loads, 0, 'skipping an ineligible film must not download its lazy chunk');

      // When eligible, playById resolves the loader once, caches the definition, and opens the player.
      filmMode = 'always';
      const started = await director.playById('002A', { kind: 'opening', context: makeContext() });
      assert.equal(started, true);
      assert.equal(loads, 1);
      assert.ok(director.registry.get('002A'));
      assert.equal(director.isFilmOpen, true);
      director.cancelAll();

      // Replaying uses the cached definition without calling the loader again.
      const replayed = await director.playById('002A', { kind: 'replay', context: makeContext() });
      assert.equal(replayed, true);
      assert.equal(loads, 1);
      director.cancelAll();

      // Cancelling while a lazy loader is in flight removes the veil and ignores the late resolution.
      let resolveSlow!: (def: CinematicDefinition) => void;
      director.registry.registerLazy({ id: '003A', title: 'Slow Lazy', duration: 15 }, () =>
        new Promise<CinematicDefinition>((res) => { resolveSlow = res; }),
      );
      const pendingPlay = director.playById('003A', { kind: 'opening', context: makeContext() });
      assert.equal(director.isBusy, true);
      assert.equal(hasPrepVeil(), true);
      director.cancelAll();
      assert.equal(director.isBusy, false);
      assert.equal(hasPrepVeil(), false);
      resolveSlow(makeDummyDef({ id: '003A', title: 'Slow Lazy', duration: 15 }));
      assert.equal(await pendingPlay, false);
      assert.equal(director.isFilmOpen, false);

      // Rejecting lazy loader recovers cleanly and calls onError + onStopMusic.
      const stopsBeforeErr = stops;
      let caughtErr: unknown = null;
      director.registry.registerLazy({ id: '004A', title: 'Broken Lazy', duration: 18 }, () =>
        Promise.reject(new Error('chunk fetch failed')),
      );
      const origError = console.error;
      console.error = () => {};
      try {
        const ok = await director.playById('004A', {
          kind: 'closing',
          context: makeContext(),
          onError: (err) => { caughtErr = err; },
        });
        assert.equal(ok, false);
      } finally {
        console.error = origError;
      }
      assert.ok(caughtErr instanceof Error);
      assert.equal(director.isBusy, false);
      assert.equal(hasPrepVeil(), false);
      assert.equal(stops, stopsBeforeErr + 1);

      // Direct playLazy (used by 001A opening fallback) claims ownership immediately and cancels safely mid-load.
      let resolveOpening!: (def: CinematicDefinition) => void;
      const pendingOpening = director.playLazy(
        '001A',
        () => new Promise<CinematicDefinition>((res) => { resolveOpening = res; }),
        { kind: 'opening', context: makeContext() },
      );
      assert.equal(director.isBusy, true);
      assert.equal(hasPrepVeil(), true);
      director.cancelAll();
      assert.equal(director.isBusy, false);
      assert.equal(hasPrepVeil(), false);
      resolveOpening(makeDummyDef({ id: '001A', title: 'First Day at Heaven HR', duration: 15 }));
      assert.equal(await pendingOpening, false);
      assert.equal(director.isFilmOpen, false);

      director.dispose();
    } finally {
      restore();
    }
  } finally {
    dom.restore();
  }
});

test('StoryDirector.playById cancels an active film/replay before failing on an unregistered filmId', async () => {
  const dom = installFakeDom();
  try {
    const { document } = dom;
    const parent = document.createElement('div');
    const gameWrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    gameWrap.appendChild(canvas);
    parent.appendChild(gameWrap);
    document.body.appendChild(parent);
    const restore = patchFakeDomForPlayer(document, canvas, gameWrap, parent);
    try {
      let resumed = 0;
      const director = new StoryDirector(parent as unknown as HTMLElement, {
        player: {
          canvas: canvas as unknown as HTMLCanvasElement,
          onMusic: () => {},
          onStopMusic: () => {},
          onCue: () => {},
        },
        getFilmMode: () => 'always',
        getHandledFilms: () => [],
        setCutsceneActive: () => {},
        suspendGameplay: () => {},
        resumeGameplay: () => { resumed++; },
      });

      director.registry.register(makeDummyDef({ id: 'active-replay', title: 'Active Replay', duration: 20 }));
      let cancelled = 0;
      let errCalled = 0;
      const started = await director.playById('active-replay', {
        kind: 'replay',
        context: makeContext({ isManualReplay: true }),
        onCancel: () => { cancelled++; },
      });
      assert.equal(started, true);
      assert.equal(director.isFilmOpen, true);

      const origError = console.error;
      console.error = () => {};
      try {
        const res = await director.playById('does-not-exist', {
          kind: 'replay',
          context: makeContext({ isManualReplay: true }),
          onError: () => { errCalled++; },
        });
        assert.equal(res, false);
      } finally {
        console.error = origError;
      }
      assert.equal(cancelled, 1, 'active film onCancel must run when playById fails on an unregistered ID');
      assert.equal(errCalled, 1, 'playById must report error for unregistered ID');
      assert.equal(director.isFilmOpen, false, 'active film overlay must be closed on unregistered ID failure');
      assert.equal(director.currentOwner, 'none');
      assert.ok(resumed >= 1);

      director.dispose();
    } finally {
      restore();
    }
  } finally {
    dom.restore();
  }
});

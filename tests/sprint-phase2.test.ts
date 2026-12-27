// Sunset Sprint Phase 2: split gates, ghost sampling/persistence, PB ghost view, live HUD feedback, summary breakdown & settings.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { SPRINT } from '../src/sim/config';
import { LEVELS, resolveSprintSplits } from '../src/sim/level';
import { Sim, type GhostSample } from '../src/sim/sim';
import { GhostView } from '../src/render/ghost-view';
import { SettingsPanel } from '../src/ui/settings-panel';
import { DEFAULT_KEYBINDS, parseSettings, SettingsStore } from '../src/ui/settings';
import {
  COURSE_REVISION,
  SPRINT_BESTS_KEY,
  evaluateSplitDelta,
  formatSplitDelta,
  parseAllSprintRecords,
  updateSprintRecord,
  type SprintRecord,
} from '../src/ui/run-records';
import {
  clearSprintGhosts,
  loadSprintGhost,
  sampleGhostAt,
  saveSprintGhost,
  SPRINT_GHOSTS_KEY,
} from '../src/ui/sprint-ghost';
import { RunSummary } from '../src/ui/run-summary';
import { FakeElement, withFakeDom } from './fake-dom';
import { makeTestLevel, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const TARGETS = { seed: 99, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 };

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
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

test('resolveSprintSplits prefers curated gates and falls back to sorted title-case signs', () => {
  for (const entry of LEVELS) {
    const level = entry.build();
    assert.ok(level.sprint?.splits && level.sprint.splits.length > 0, `${entry.id} has curated splits`);
    assert.deepEqual(resolveSprintSplits(level), level.sprint.splits);
    assert.deepEqual(resolveSprintSplits({ sprint: level.sprint, signs: level.signs }), level.sprint.splits);
  }
  const fallback = makeTestLevel({
    signs: [
      { x: 500, text: 'BEARS: DO NOT HUG' },
      { x: 120, text: 'NO SWIMMING' },
    ],
  });
  assert.deepEqual(resolveSprintSplits(fallback), [
    { label: 'No Swimming', x: 120 },
    { label: 'Bears: Do Not Hug', x: 500 },
  ]);
});

test('Sprint emits sprintSplit once per gate in order, samples ghosts, and stays silent in Casual', () => {
  const splits = [
    { label: 'First Gate', x: 300 },
    { label: 'Second Gate', x: 700 },
  ];
  const level = makeTestLevel({ sprint: { ...TARGETS, splits } });
  const sim = new Sim({ level, mode: 'sprint' });
  assert.deepEqual(sim.sprintSplits, splits);
  assert.equal(sim.ghostSamples.length, 1);
  assert.equal(sim.ghostSamples[0][0], 0);
  sim.drainEvents();

  sim.teleportGary(320);
  ticks(sim, 1);
  let splitsSeen = sim.drainEvents().filter((e) => e.type === 'sprintSplit');
  assert.equal(splitsSeen.length, 1);
  assert.equal(splitsSeen[0].index, 0);
  assert.equal(splitsSeen[0].label, 'First Gate');
  const firstAt = sim.sprintSplitTimes[0];
  assert.equal(splitsSeen[0].elapsedMs, firstAt);
  assert.equal(sim.sprintSegmentTimes[0], firstAt);

  // Backtracking never re-triggers a crossed gate.
  sim.teleportGary(100);
  ticks(sim, 3);
  assert.equal(sim.drainEvents().filter((e) => e.type === 'sprintSplit').length, 0);
  assert.equal(sim.sprintSplitTimes.length, 1);

  sim.teleportGary(720);
  ticks(sim, 1);
  splitsSeen = sim.drainEvents().filter((e) => e.type === 'sprintSplit');
  assert.equal(splitsSeen.length, 1);
  assert.equal(splitsSeen[0].index, 1);
  const secondAt = sim.sprintSplitTimes[1];
  assert.ok(secondAt >= firstAt);
  assert.equal(sim.sprintSegmentTimes[1], secondAt - firstAt);
  assert.equal(splitsSeen[0].segmentMs, secondAt - firstAt);

  ticks(sim, 50);
  assert.ok(sim.ghostSamples.length >= 4, `expected repeated ghost samples, got ${sim.ghostSamples.length}`);
  for (let i = 0; i < sim.ghostSamples.length; i++) {
    const sample = sim.ghostSamples[i];
    assert.ok(sample.every((n) => Number.isSafeInteger(n)));
    if (i > 0) assert.ok(sample[0] >= sim.ghostSamples[i - 1][0]);
  }
  const interval = sim.ghostSamples[2][0] - sim.ghostSamples[1][0];
  assert.ok(Math.abs(interval - SPRINT.ghostSampleMs) <= 17, `ghost cadence was ${interval} ms`);

  sim.teleportGary(level.summitX + 20);
  ticks(sim, 1);
  assert.equal(sim.won, true);
  const finalSample = sim.ghostSamples[sim.ghostSamples.length - 1];
  assert.equal(finalSample[0], Math.round(sim.now));
  assert.ok(Math.abs(finalSample[1] - sim.level.summitX) < 40);
  const completed = sim.completedSprintSegments();
  assert.equal(completed.length, 3);
  assert.equal(completed[2], Math.round(sim.now) - secondAt);

  const casual = new Sim({ level, mode: 'casual' });
  casual.teleportGary(320);
  ticks(casual, 1);
  casual.teleportGary(720);
  ticks(casual, 2);
  const casualEvents = casual.drainEvents();
  assert.equal(casualEvents.some((e) => e.type === 'sprintSplit'), false);
  assert.deepEqual(casual.sprintSplits, []);
  assert.deepEqual(casual.sprintSplitTimes, []);
  assert.deepEqual(casual.ghostSamples, []);
  assert.deepEqual(casual.completedSprintSegments(), []);
});

test('Sprint records preserve legacy payloads, validate split arrays, and merge best segments across runs', () => {
  const legacy: SprintRecord = { fastestMs: 41_840, medal: 'silver', peakZeal: 0.8, featherLandings: 2 };
  assert.deepEqual(parseAllSprintRecords(JSON.stringify({ tutorial: legacy })), { tutorial: legacy });

  const malformed = { ...legacy, splits: [10_000, -1], bestSegments: 'nope' };
  const parsedMalformed = parseAllSprintRecords(JSON.stringify({ tutorial: malformed }));
  assert.deepEqual(parsedMalformed, { tutorial: legacy });
  assert.equal('splits' in parsedMalformed.tutorial, false);
  assert.equal('bestSegments' in parsedMalformed.tutorial, false);

  const withSplits: SprintRecord = {
    ...legacy,
    courseRevision: COURSE_REVISION,
    splits: [10_000, 20_000],
    bestSegments: [9_000, 10_000, 5_000],
  };
  assert.deepEqual(parseAllSprintRecords(JSON.stringify({ tutorial: withSplits })), { tutorial: withSplits });
  assert.deepEqual(
    parseAllSprintRecords(JSON.stringify({ tutorial: { ...legacy, splits: [1.5, 2], bestSegments: [1, -2] } })),
    { tutorial: legacy },
  );

  // Slower overall run: splits stay on the PB, but faster segments become new Gold Split targets.
  const slower = updateSprintRecord(withSplits, {
    fastestMs: 44_000,
    medal: 'gold',
    peakZeal: 0.9,
    featherLandings: 3,
    splits: [8_000, 16_000],
    bestSegments: [8_500, 11_000, 4_000],
  });
  assert.equal(slower.newBest, false);
  assert.equal(slower.record.fastestMs, withSplits.fastestMs);
  assert.deepEqual(slower.record.splits, withSplits.splits);
  assert.deepEqual(slower.record.bestSegments, [8_500, 10_000, 4_000]);

  // New PB replaces splits and keeps element-wise best segments.
  const faster = updateSprintRecord(slower.record, {
    fastestMs: 38_000,
    medal: 'gold',
    peakZeal: 0.9,
    featherLandings: 1,
    splits: [9_500, 19_000],
    bestSegments: [9_000, 9_500, 4_500],
  });
  assert.equal(faster.newBest, true);
  assert.deepEqual(faster.record.splits, [9_500, 19_000]);
  assert.deepEqual(faster.record.bestSegments, [8_500, 9_500, 4_000]);

  assert.deepEqual(evaluateSplitDelta(0, 9_500, 8_000, faster.record), { deltaMs: 0, gold: true });
  assert.deepEqual(evaluateSplitDelta(0, 9_500, 9_000, faster.record), { deltaMs: 0, gold: false });
  assert.deepEqual(evaluateSplitDelta(1, 18_500, 10_000, faster.record), { deltaMs: -500, gold: false });
  assert.deepEqual(evaluateSplitDelta(3, 19_000, 1_000, faster.record), { deltaMs: null, gold: false });
  assert.deepEqual(evaluateSplitDelta(0, 1_000, 1_000, null), { deltaMs: null, gold: false });

  assert.equal(formatSplitDelta(-1_420), '-1.42 s');
  assert.equal(formatSplitDelta(850), '+0.85 s');
  assert.equal(formatSplitDelta(-4), '0.00 s');
  assert.equal(formatSplitDelta(0), '0.00 s');
});

test('ghost storage and sampling tolerate malformed/blocked storage and interpolate with clamping', () => {
  const samples: GhostSample[] = [
    [0, 0, 100],
    [1000, 100, 90],
    [2000, 200, 80],
  ];
  const before = sampleGhostAt(samples, -100);
  assert.equal(before?.x, 0);
  assert.equal(before?.y, 100);
  assert.equal(before?.vx, 0);
  assert.equal(before?.finished, false);
  const mid = sampleGhostAt(samples, 500);
  assert.equal(mid?.x, 50);
  assert.equal(mid?.y, 95);
  assert.equal(mid?.vx, 100);
  assert.equal(mid?.facing, 1);
  assert.equal(mid?.finished, false);
  const backwards = sampleGhostAt([[0, 200, 0], [1000, 100, 0]], 500);
  assert.equal(backwards?.x, 150);
  assert.equal(backwards?.vx, -100);
  assert.equal(backwards?.facing, -1);
  // Real 150 ms sampling intervals must still compute px/sec (not clamp span to 1 s).
  const dense = sampleGhostAt([[0, 0, 0], [150, 30, 0]], 75);
  assert.equal(dense?.x, 15);
  assert.ok(Math.abs((dense?.vx ?? 0) - 200) < 1e-6);
  const afterEnd = sampleGhostAt(samples, 2500);
  assert.equal(afterEnd?.x, 200);
  assert.equal(afterEnd?.y, 80);
  assert.equal(afterEnd?.vx, 0);
  assert.equal(afterEnd?.finished, true);
  assert.equal(sampleGhostAt([], 0), null);

  withFakeDom(() => {
    clearSprintGhosts();
    assert.equal(loadSprintGhost('tutorial'), null);
    saveSprintGhost('tutorial', 38_000, samples);
    assert.deepEqual(loadSprintGhost('tutorial'), samples);
    saveSprintGhost('mt-blunder', 100_000, samples);
    assert.deepEqual(loadSprintGhost('tutorial'), samples);
    assert.deepEqual(loadSprintGhost('mt-blunder'), samples);

    localStorage.setItem(SPRINT_GHOSTS_KEY, '{bad json');
    assert.equal(loadSprintGhost('tutorial'), null);
    saveSprintGhost('tutorial', 37_000, samples);
    assert.deepEqual(loadSprintGhost('tutorial'), samples);

    localStorage.setItem(
      SPRINT_GHOSTS_KEY,
      JSON.stringify({
        tutorial: { fastestMs: 37_000, samples: [[0, 1, 2]] },
        'mt-blunder': { fastestMs: -5, samples },
      }),
    );
    assert.equal(loadSprintGhost('tutorial'), null);
    assert.equal(loadSprintGhost('mt-blunder'), null);

    clearSprintGhosts();
    assert.equal(loadSprintGhost('tutorial'), null);
    // Invalid saves are ignored.
    saveSprintGhost('tutorial', 1000, [[0, 1, 2]]);
    assert.equal(loadSprintGhost('tutorial'), null);
  });

  withFakeDom(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem() { throw new Error('blocked'); },
        setItem() { throw new Error('blocked'); },
        removeItem() { throw new Error('blocked'); },
      },
    });
    assert.equal(loadSprintGhost('tutorial'), null);
    assert.doesNotThrow(() => saveSprintGhost('tutorial', 38_000, samples));
    assert.doesNotThrow(() => clearSprintGhosts());
  });
});

test('GhostView swaps to one translucent gold material, follows samples, reports progress and disposes', () => {
  const scene = new THREE.Scene();
  const view = new GhostView(scene);
  const samples: GhostSample[] = [
    [0, 0, 100],
    [1000, 1100, 100],
  ];
  const level = makeTestLevel({ sprint: TARGETS });
  const sprint = new Sim({ level, mode: 'sprint' });
  const casual = new Sim({ level, mode: 'casual' });

  assert.equal(view.root.visible, false);
  view.setGhost(samples, false);
  assert.equal(view.root.visible, false);
  assert.equal(view.progress(sprint), null);

  view.setGhost(samples, true);
  assert.equal(view.root.visible, true);
  const meshes: THREE.Mesh[] = [];
  view.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
  });
  const halo = meshes.find((mesh) => mesh.renderOrder === 2);
  assert.ok(halo, 'halo ring exists');
  assert.equal(halo.geometry.type, 'TorusGeometry');
  const torus = halo.geometry as THREE.TorusGeometry;
  assert.equal(torus.parameters.radius, 0.24);
  assert.equal(torus.parameters.tube, 0.045);
  assert.equal(torus.parameters.radialSegments, 8);
  assert.equal(torus.parameters.tubularSegments, 20);
  const bodyMeshes = meshes.filter((mesh) => mesh !== halo);
  assert.ok(bodyMeshes.length > 5);
  const material = bodyMeshes[0].material as THREE.MeshBasicMaterial;
  for (const mesh of bodyMeshes) {
    assert.equal(mesh.material, material);
    assert.equal(mesh.castShadow, false);
  }
  assert.equal(material.transparent, true);
  assert.equal(material.depthWrite, false);
  assert.equal(material.opacity, 0.42);
  assert.equal((material.color as THREE.Color).getHex(), 0xffd65c);

  view.update(casual, 0.016);
  assert.equal(view.root.visible, false);
  assert.equal(view.progress(casual), null);

  sprint.now = 500;
  view.update(sprint, 0.016);
  assert.equal(view.root.visible, true);
  assert.ok(Math.abs(view.root.position.x - 550 / 40) < 1e-6);
  assert.ok(Math.abs(view.root.position.y - -100 / 40) < 1e-6);
  assert.equal(view.root.position.z, -0.38);
  assert.ok(view.rig.hipL.rotation.x !== 0, 'stride animates while the ghost runs');
  assert.ok(Math.abs(view.progress(sprint)! - 0.5) < 1e-6);

  sprint.now = 1200;
  view.update(sprint, 0.016);
  assert.equal(material.opacity, 0.28);
  assert.equal(view.root.visible, true);
  assert.equal(view.progress(sprint), 1);

  view.setGhost(null, true);
  assert.equal(view.root.visible, false);
  view.setGhost(samples, true);
  view.dispose();
  assert.equal(scene.children.includes(view.root), false);
  assert.equal(view.root.visible, false);
  view.update(sprint, 0.016);
  assert.equal(view.root.visible, false);
});

test('Hud shows ahead, behind, gold and neutral split toasts, clears on reset, and moves the ascent ghost pip', async () => {
  const { Hud } = await import('../src/ui/hud');
  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement);
    const sim = new Sim({ level: makeTestLevel({ sprint: TARGETS }), mode: 'sprint' });
    hud.reset(sim);
    hud.setSprintReference({
      fastestMs: 40_000,
      medal: 'gold',
      peakZeal: 0.8,
      featherLandings: 0,
      courseRevision: COURSE_REVISION,
      splits: [10_000, 20_000],
      bestSegments: [9_000, 9_000, 5_000],
    });
    const toast = byClass(parent, 'sprint-split-toast')!;
    assert.ok(toast);
    assert.equal(toast.hidden, true);

    hud.onEvents([{ type: 'sprintSplit', index: 0, label: 'Pond Crossing', elapsedMs: 9_500, segmentMs: 9_500 }], 0, sim);
    assert.equal(toast.hidden, false);
    assert.equal(toast.classList.contains('is-ahead'), true);
    assert.match(toast.textContent, /Pond Crossing/);
    assert.match(toast.textContent, /-0\.50 s/);

    hud.onEvents([{ type: 'sprintSplit', index: 0, label: 'Pond Crossing', elapsedMs: 9_000, segmentMs: 8_000 }], 0, sim);
    assert.equal(toast.classList.contains('is-gold'), true);
    assert.match(toast.textContent, /★ GOLD/);
    assert.match(toast.textContent, /-1\.00 s/);

    hud.onEvents([{ type: 'sprintSplit', index: 1, label: 'Bear Ridge', elapsedMs: 21_500, segmentMs: 12_500 }], 0, sim);
    assert.equal(toast.classList.contains('is-behind'), true);
    assert.match(toast.textContent, /Bear Ridge/);
    assert.match(toast.textContent, /\+1\.50 s/);

    hud.setSprintReference(null);
    hud.onEvents([{ type: 'sprintSplit', index: 0, label: 'Pond Crossing', elapsedMs: 12_340, segmentMs: 12_340 }], 0, sim);
    assert.equal(toast.classList.contains('is-neutral'), true);
    assert.match(toast.textContent, /0:12\.34/);

    hud.reset(sim);
    assert.equal(toast.hidden, true);
    assert.equal(toast.textContent, '');
    assert.equal(toast.className, 'sprint-split-toast');

    const ascentGhost = byClass(parent, 'ascent-ghost')!;
    assert.ok(ascentGhost);
    assert.equal(ascentGhost.hidden, true);
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 120, y: 80 }),
      ghostProgress: () => 0.42,
    } as unknown as import('../src/render/renderer').Renderer;
    hud.update(sim, fakeRenderer);
    assert.equal(ascentGhost.hidden, false);
    assert.equal(ascentGhost.style.left, '42%');
    (fakeRenderer as unknown as { ghostProgress: () => number | null }).ghostProgress = () => null;
    hud.update(sim, fakeRenderer);
    assert.equal(ascentGhost.hidden, true);
    hud.reset(sim);
  });
});

const SUMMARY_SPLITS = [
  { label: 'Pond Crossing', x: 1150 },
  { label: 'Bear Ridge', x: 2250 },
  { label: 'Boulder Slope', x: 3750 },
];

function sprintSummarySim(opts: {
  now: number;
  modifiers: Record<string, boolean>;
  splits: number[];
  segments: number[];
  finalSegment: number;
  ghostSamples: GhostSample[];
}): Sim {
  return {
    mode: 'sprint',
    now: opts.now,
    deaths: 0,
    friendlyFireDeaths: 0,
    modifiers: opts.modifiers,
    shrines: [],
    peakZeal: 0.8,
    featherLandings: 2,
    miracles: 1,
    sprintSplits: SUMMARY_SPLITS,
    sprintSplitTimes: opts.splits,
    sprintSegmentTimes: opts.segments,
    ghostSamples: opts.ghostSamples,
    completedSprintSegments: () => [...opts.segments, opts.finalSegment],
    level: { id: 'tutorial', sprint: TARGETS, caseFile: undefined },
    gary: { injuries: [] },
  } as unknown as Sim;
}

test('RunSummary renders the Sprint split breakdown against the previous PB and saves ghosts only on Official PBs', () => {
  withFakeDom(() => {
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    const previous: SprintRecord = {
      fastestMs: 45_000,
      medal: 'gold',
      peakZeal: 0.8,
      featherLandings: 1,
      courseRevision: COURSE_REVISION,
      splits: [12_000, 24_000, 36_000],
      bestSegments: [11_000, 10_000, 10_000, 8_000],
    };
    localStorage.setItem(SPRINT_BESTS_KEY, JSON.stringify({ tutorial: previous }));

    const pbGhost: GhostSample[] = [[0, 0, 1700], [20_000, 2_000, 1500], [41_500, 4_740, 800]];
    const pbSim = sprintSummarySim({
      now: 41_500,
      modifiers: { ironGary: true },
      splits: [11_500, 23_000, 35_000],
      segments: [11_500, 11_500, 12_000],
      finalSegment: 6_500,
      ghostSamples: pbGhost,
    });
    summary.show(pbSim, true);

    const html = root.innerHTML;
    assert.match(html, /class="sprint-splits-table"/);
    for (const label of ['Pond Crossing', 'Bear Ridge', 'Boulder Slope', 'Summit']) {
      assert.match(html, new RegExp(label));
    }
    assert.match(html, /-0\.50 s/);
    assert.match(html, /-1\.00 s/);
    assert.match(html, /-3\.50 s/);
    assert.match(html, /★ Gold/);
    assert.match(html, /split-delta is-ahead/);
    assert.doesNotMatch(html, /split-delta is-behind/);
    assert.equal((html.match(/★ Gold/g) ?? []).length, 1, 'only the 6.50 s summit split beats 8.00 s');
    const pages = new FakeElement('div');
    summary.attachPages(pages as unknown as HTMLElement);
    summary.setLatestUnlocks([]);
    const splits = pages.children.find(page => page.dataset.review === 'log');
    assert.ok(splits);
    splits.click();
    assert.equal(root.dataset.page, 'log');

    assert.deepEqual(loadSprintGhost('tutorial'), pbGhost);
    const saved = parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY)).tutorial;
    assert.equal(saved.fastestMs, 41_500);
    assert.deepEqual(saved.splits, [11_500, 23_000, 35_000]);
    assert.deepEqual(saved.bestSegments, [11_000, 10_000, 10_000, 6_500]);

    // Practice run is unranked, shows behind deltas, and must not overwrite the PB or its ghost.
    const practiceGhost: GhostSample[] = [[0, 0, 1700], [50_000, 4_740, 800]];
    const practiceSim = sprintSummarySim({
      now: 47_000,
      modifiers: { extraDumb: true },
      splits: [13_000, 26_000, 39_000],
      segments: [13_000, 13_000, 13_000],
      finalSegment: 8_000,
      ghostSamples: practiceGhost,
    });
    summary.show(practiceSim, true);
    assert.match(root.innerHTML, /Unranked/);
    assert.match(root.innerHTML, /split-delta is-behind/);
    assert.match(root.innerHTML, /\+1\.50 s/);
    assert.match(root.innerHTML, /\+5\.50 s/);
    assert.deepEqual(loadSprintGhost('tutorial'), pbGhost);
    assert.equal(parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY)).tutorial.fastestMs, 41_500);

    // A debug-tainted Official run is also unranked and leaves records and ghost untouched.
    const taintedSim = sprintSummarySim({
      now: 43_000,
      modifiers: { ironGary: true },
      splits: [11_500, 23_000, 35_000],
      segments: [11_500, 11_500, 12_000],
      finalSegment: 8_000,
      ghostSamples: practiceGhost,
    });
    summary.show(taintedSim, false);
    assert.match(root.innerHTML, /Unranked/);
    assert.deepEqual(loadSprintGhost('tutorial'), pbGhost);
    assert.equal(parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY)).tutorial.fastestMs, 41_500);

    summary.clearBests();
    assert.equal(loadSprintGhost('tutorial'), null);
  });
});

test('SettingsStore defaults sprintGhost on, persists toggles, migrates legacy payloads, and exposes the Gameplay toggle', () => {
  withFakeDom(() => {
    assert.equal(parseSettings(JSON.stringify({ keybinds: { ...DEFAULT_KEYBINDS } }), false).sprintGhost, true);
    assert.equal(parseSettings(JSON.stringify({ sprintGhost: false }), false).sprintGhost, false);
    assert.equal(parseSettings(JSON.stringify({ sprintGhost: 'nope' }), false).sprintGhost, true);

    const store = new SettingsStore(false);
    assert.equal(store.value.sprintGhost, true);
    store.update({ sprintGhost: false });
    assert.equal(store.value.sprintGhost, false);
    const reloaded = new SettingsStore(false);
    assert.equal(reloaded.value.sprintGhost, false);
    localStorage.clear();

    const parent = new FakeElement('div');
    const panelStore = new SettingsStore(false);
    new SettingsPanel({
      parent: parent as unknown as HTMLElement,
      store: panelStore,
      isTouch: false,
      onBack: () => {},
      onClearBests: () => {},
      onCue: () => {},
    });
    const rows = allByClass(parent, 'settings-row');
    const ghostRow = rows.find((row) => row.textContent.includes('PB Ghost'));
    assert.ok(ghostRow, 'Gameplay tab has a PB Ghost row');
    assert.match(ghostRow.textContent, /Golden ghost of your fastest Official Sprint/);
    const toggle = allByClass(ghostRow, 'settings-toggle')[0];
    assert.ok(toggle);
    assert.equal(toggle.checked, true);
    toggle.checked = false;
    toggle.trigger('change');
    assert.equal(panelStore.value.sprintGhost, false);
    const saved = JSON.parse(localStorage.getItem('keep-gary-alive:settings') ?? '{}');
    assert.equal(saved.sprintGhost, false);
  });
});

test('Sprint clock freezes immediately on win and on Official death, while Practice keeps ticking on death', async () => {
  const { Hud } = await import('../src/ui/hud');
  const level = makeTestLevel({ sprint: TARGETS });
  const sim = new Sim({ level, mode: 'sprint', modifiers: { ironGary: true } });
  sim.debugSetClock(39_500); // 0.5 s under Gold (40 s)
  sim.teleportGary(level.summitX + 20);
  ticks(sim, 1);
  assert.equal(sim.won, true);
  assert.ok(sim.wonAt !== null);
  const wonAt = sim.wonAt;
  assert.equal(sim.runTimeMs, wonAt);

  // Simulate the 2.5 s summit celebration (crosses past the 40 s Gold threshold in sim.now).
  ticks(sim, 150);
  assert.ok(sim.now > 41_500);
  assert.equal(sim.runTimeMs, wonAt);

  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement);
    hud.reset(sim);
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 120, y: 80 }),
      ghostProgress: () => null,
    } as unknown as import('../src/render/renderer').Renderer;
    hud.update(sim, fakeRenderer);

    const timer = byClass(parent, 'sprint-timer')!;
    const clock = byClass(parent, 'sprint-clock')!;
    const pace = byClass(parent, 'sprint-pace')!;
    assert.equal(timer.textContent, '0:39.51');
    assert.equal(clock.classList.contains('is-finished'), true);
    assert.equal(pace.textContent, 'GOLD');

    // RunSummary also reads the frozen win time even when called after celebration ticks, matching HUD digit-for-digit.
    const summaryRoot = new FakeElement('div');
    const summary = new RunSummary(summaryRoot as unknown as HTMLElement);
    summary.show(sim, true);
    assert.match(summaryRoot.innerHTML, /0:39\.51/);
    assert.match(summaryRoot.innerHTML, /Gold/);
  });

  // GhostView freezes at wonAt instead of continuing to advance during celebration.
  const scene = new THREE.Scene();
  const ghost = new GhostView(scene);
  ghost.setGhost([[0, 0, 100], [60_000, 1100, 100]], true);
  ghost.update(sim, 0.016);
  const expectedProgress = (wonAt / 60_000);
  assert.ok(Math.abs(ghost.progress(sim)! - expectedProgress) < 1e-3);
  ghost.dispose();

  // Official Sprint death freezes runTimeMs during the death beat.
  const official = new Sim({ level, mode: 'sprint', modifiers: { ironGary: true } });
  ticks(official, 30);
  official.debugKill('splat');
  const diedAt = official.now;
  assert.equal(official.runTimeMs, diedAt);
  ticks(official, 30);
  assert.ok(official.now > diedAt + 400);
  assert.equal(official.runTimeMs, diedAt);

  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement);
    hud.reset(official);
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 120, y: 80 }),
      ghostProgress: () => null,
    } as unknown as import('../src/render/renderer').Renderer;
    hud.update(official, fakeRenderer);
    assert.equal(byClass(parent, 'sprint-clock')!.classList.contains('is-stopped'), true);
  });

  // Practice Sprint keeps the clock running across deaths.
  const practice = new Sim({ level, mode: 'sprint' });
  ticks(practice, 30);
  practice.debugKill('splat');
  const practiceDiedAt = practice.now;
  ticks(practice, 30);
  assert.equal(practice.runTimeMs, practice.now);
  assert.ok(practice.runTimeMs > practiceDiedAt + 400);
});

test('RunSummary marks teleport-skipped splits and shows unranked medals as unfiled pace', () => {
  withFakeDom(() => {
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    // Splits 2 and 3 crossed in the same tick as split 1 (e.g. a Sky Console teleport).
    summary.show(sprintSummarySim({
      now: 20_000,
      modifiers: {},
      splits: [4_000, 4_000, 4_000],
      segments: [4_000, 0, 0],
      finalSegment: 16_000,
      ghostSamples: [],
    }), false);
    const html = root.innerHTML;
    assert.equal((html.match(/class="is-skipped"/g) ?? []).length, 2);
    assert.doesNotMatch(html, /0\.00 s/, 'a skipped split must not read as an instant segment');
    assert.match(html, /class="medal-stamp is-\w+ is-ghost"/);
    assert.doesNotMatch(html, /Top tier achieved!/, 'an unranked run never claims a medal tier');
  });
});

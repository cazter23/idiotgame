import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sim } from '../src/sim/sim';
import { DEFAULT_LEVEL_ID } from '../src/sim/level';
import {
  COURSE_REVISION,
  SPRINT_BESTS_KEY,
  courseRevision,
  formatClimbTime,
  parseAllRecords,
  tallyDeaths,
  updateRecords,
} from '../src/ui/run-records';
import { BESTS_KEY, RunSummary } from '../src/ui/run-summary';
import { SPRINT_LEADERBOARD_STORAGE_KEY } from '../src/community/sprint-leaderboard-local';

test('the summary tallies each kind of death with a player-facing label', () => {
  assert.deepEqual(tallyDeaths(['mauled', 'flung', 'drowned', 'mauled', 'spiked', 'flattened', 'smitten', 'splat']), [
    { label: 'Pond dives', count: 1 },
    { label: 'Bear hugs', count: 2 },
    { label: 'Spike landings', count: 1 },
    { label: 'Boulders & timber', count: 1 },
    { label: 'Sky boulders', count: 1 },
    { label: 'Hard landings', count: 1 },
    { label: 'Divine launches', count: 1 },
  ]);
  assert.deepEqual(tallyDeaths([]), []);
});

test('the first full climb establishes both records including a deathless climb', () => {
  assert.deepEqual(updateRecords(null, 65_000, 0), {
    records: { fastestMs: 65_000, fewestDeaths: 0, courseRevision: COURSE_REVISION }, newTime: true, newDeaths: true,
  });
});

test('fastest time and fewest deaths are tracked independently', () => {
  const previous = { fastestMs: 65_800, fewestDeaths: 4, courseRevision: COURSE_REVISION };
  const fast = updateRecords(previous, 65_300, 8);
  assert.deepEqual(fast, {
    records: { fastestMs: 65_300, fewestDeaths: 4, courseRevision: COURSE_REVISION }, newTime: true, newDeaths: false,
  });
  assert.deepEqual(updateRecords(fast.records, 80_500, 1), {
    records: { fastestMs: 65_300, fewestDeaths: 1, courseRevision: COURSE_REVISION }, newTime: false, newDeaths: true,
  });
  assert.deepEqual(previous, { fastestMs: 65_800, fewestDeaths: 4, courseRevision: COURSE_REVISION });
});

test('a tie leaves the personal bests unchanged', () => {
  const previous = { fastestMs: 80_000, fewestDeaths: 0, courseRevision: COURSE_REVISION };
  assert.deepEqual(updateRecords(previous, 80_000, 0), { records: previous, newTime: false, newDeaths: false });
});

test('saved records round trip through legacy storage and invalid stored values are ignored', () => {
  const record = { fastestMs: 90_000, fewestDeaths: 0 };
  assert.deepEqual(parseAllRecords(JSON.stringify(record)), { [DEFAULT_LEVEL_ID]: record });
  const perLevel = { tutorial: record, 'mt-blunder': { fastestMs: 180_000, fewestDeaths: 2 } };
  assert.deepEqual(parseAllRecords(JSON.stringify(perLevel)), perLevel);
  for (const raw of [null, 'null', '{', '{}', '{"fastestMs":1,"fewestDeaths":-1}',
    '{"fastestMs":"90","fewestDeaths":2}', '{"fastestMs":85,"fewestDeaths":1.5}']) {
    assert.deepEqual(parseAllRecords(raw), {});
  }
});

test('climb time shows tenths and rolls over cleanly at the next minute', () => {
  assert.equal(formatClimbTime(0), '0:00.0');
  assert.equal(formatClimbTime(59_999), '0:59.9');
  assert.equal(formatClimbTime(60_000), '1:00.0');
});

function fakeSummit(levelId = 'tutorial', modifiers: Record<string, boolean> = {}) {
  return {
    now: 65_000,
    deaths: 0,
    friendlyFireDeaths: 0,
    modifiers,
    shrines: [],
    level: { id: levelId, review: undefined },
    gary: { injuries: [] },
  } as unknown as Sim;
}

function withFakeStorage<T>(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}, fn: () => T): T {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

test('RunSummary respects cleared or empty stored bests instead of resurrecting stale in-memory records', () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  withFakeStorage(storage, () => {
    const root = { innerHTML: '' } as unknown as HTMLElement;
    const summary = new RunSummary(root);
    summary.show(fakeSummit(), true);
    assert.deepEqual(summary.getAllBests(), {
      tutorial: { fastestMs: 65_000, fewestDeaths: 0, courseRevision: COURSE_REVISION },
    });

    // Another tab cleared storage (or wrote a valid empty map): do not fall back to memory.
    data.set(BESTS_KEY, '{}');
    assert.deepEqual(summary.getAllBests(), {});

    summary.show(fakeSummit(), true);
    data.delete(BESTS_KEY);
    assert.deepEqual(summary.getAllBests(), {});
  });
});

test('RunSummary falls back to in-memory bests only when storage access throws', () => {
  const data = new Map<string, string>();
  let failReads = false;
  const storage = {
    getItem: (key: string) => {
      if (failReads) throw new Error('storage blocked');
      return data.get(key) ?? null;
    },
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  withFakeStorage(storage, () => {
    const summary = new RunSummary({ innerHTML: '' } as unknown as HTMLElement);
    summary.show(fakeSummit(), true);
    assert.deepEqual(summary.getAllBests(), {
      tutorial: { fastestMs: 65_000, fewestDeaths: 0, courseRevision: COURSE_REVISION },
    });

    failReads = true;
    assert.deepEqual(summary.getAllBests(), {
      tutorial: { fastestMs: 65_000, fewestDeaths: 0, courseRevision: COURSE_REVISION },
    });
  });
});

test('practice climbs show a practice inspection verdict instead of a promotion', () => {
  const storage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  withFakeStorage(storage, () => {
    const root = { innerHTML: '' } as unknown as HTMLElement;
    const summary = new RunSummary(root);
    summary.show(fakeSummit(), false);
    assert.match(root.innerHTML, /class="verdict practice"/);
    assert.match(root.innerHTML, /Practice · Not for Promotion/i);
    assert.doesNotMatch(root.innerHTML, /Promoted to Mid-Level Deity/i);
  });
});

test('challenge climbs pause personal bests but still earn a real promotion verdict', () => {
  const storage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  withFakeStorage(storage, () => {
    const root = { innerHTML: '' } as unknown as HTMLElement;
    const summary = new RunSummary(root);
    summary.show(fakeSummit('tutorial', { ironGary: true }), true);
    assert.match(root.innerHTML, /Iron Gary · Personal bests paused/);
    assert.match(root.innerHTML, /class="verdict"/);
    assert.doesNotMatch(root.innerHTML, /Practice · Not for Promotion/i);
  });
});

test('RunSummary filters legacy climb and sprint records by every level’s own course revision', () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  withFakeStorage(storage, () => {
    const tutorialRev = courseRevision('tutorial');
    const wipeoutRev = courseRevision('mt-wipeout');
    data.set(BESTS_KEY, JSON.stringify({
      tutorial: { fastestMs: 1000, fewestDeaths: 0, courseRevision: tutorialRev },
      'mt-blunder': { fastestMs: 2000, fewestDeaths: 1, courseRevision: tutorialRev - 1 },
      'mt-wipeout': { fastestMs: 3000, fewestDeaths: 2, courseRevision: wipeoutRev },
      'mt-sizzle': { fastestMs: 4000, fewestDeaths: 3, courseRevision: wipeoutRev - 1 },
    }));
    const sprint = (fastestMs: number, revision: number) => ({
      fastestMs,
      medal: 'gold',
      peakZeal: 0.5,
      featherLandings: 0,
      courseRevision: revision,
    });
    data.set(SPRINT_BESTS_KEY, JSON.stringify({
      tutorial: sprint(5000, tutorialRev),
      'mt-blunder': sprint(6000, tutorialRev - 1),
      'mt-wipeout': sprint(7000, wipeoutRev),
      'mt-sizzle': sprint(8000, wipeoutRev - 1),
    }));
    const summary = new RunSummary({ innerHTML: '' } as unknown as HTMLElement);
    assert.deepEqual(Object.keys(summary.getAllBests()).sort(), ['mt-wipeout', 'tutorial']);
    assert.equal(summary.getBest('mt-blunder'), null);
    assert.equal(summary.getBest('mt-sizzle'), null);
    assert.ok(summary.getBest('mt-wipeout'));
    assert.deepEqual(Object.keys(summary.getAllSprintBests()).sort(), ['mt-wipeout', 'tutorial']);
    assert.equal(summary.getSprintBest('mt-blunder'), null);
    assert.equal(summary.getSprintBest('mt-sizzle'), null);
    assert.ok(summary.getSprintBest('mt-wipeout'));

    // Unversioned pre-revision saves stay visible on baseline levels, but redesigned levels (> COURSE_REVISION) reject them.
    data.set(BESTS_KEY, JSON.stringify({
      tutorial: { fastestMs: 1500, fewestDeaths: 0 },
      'mt-wipeout': { fastestMs: 3500, fewestDeaths: 1 },
    }));
    assert.ok(summary.getBest('tutorial'), 'baseline level preserves unversioned legacy save');
    assert.equal(summary.getBest('mt-wipeout'), null, 'redesigned level rejects unversioned legacy save');
  });
});

test('RunSummary.clearBests clears the local Sprint leaderboard key along with records', () => {
  const data = new Map<string, string>([
    [BESTS_KEY, '{}'],
    [SPRINT_BESTS_KEY, '{}'],
    [SPRINT_LEADERBOARD_STORAGE_KEY, '{"tutorial:2":{"timeMs":12000,"loadout":["gust"],"achievedAt":1}}'],
  ]);
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  withFakeStorage(storage, () => {
    const summary = new RunSummary({ innerHTML: '' } as unknown as HTMLElement);
    summary.clearBests();
    assert.equal(data.has(BESTS_KEY), false);
    assert.equal(data.has(SPRINT_BESTS_KEY), false);
    assert.equal(data.has(SPRINT_LEADERBOARD_STORAGE_KEY), false);
  });
});

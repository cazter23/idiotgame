import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getLevel } from '../src/sim/level';
import {
  climbButtonLabel,
  defaultSelectedLevel,
  formatLevelMeta,
  formatLevelStatus,
} from '../src/ui/level-select';

test('defaultSelectedLevel prioritizes explicit ?level=, then saved last level, then auto-advance past beaten tutorial', () => {
  const empty = {};
  const beatTutorial = { tutorial: { fastestMs: 69_000, fewestDeaths: 0 } };

  // Brand-new player starts on Sunny Foothills (tutorial).
  assert.equal(defaultSelectedLevel(empty, null, null), 'tutorial');
  // Once Sunny Foothills is beaten, auto-highlight Mt. Blunder.
  assert.equal(defaultSelectedLevel(beatTutorial, null, null), 'mt-blunder');
  // Saved last-climbed level overrides auto-advance when valid.
  assert.equal(defaultSelectedLevel(beatTutorial, 'tutorial', null), 'tutorial');
  assert.equal(defaultSelectedLevel(empty, 'mt-blunder', null), 'mt-blunder');
  // Explicit ?level= overrides everything when valid.
  assert.equal(defaultSelectedLevel(beatTutorial, 'tutorial', 'mt-blunder'), 'mt-blunder');
  // Unknown ids fall back cleanly.
  assert.equal(defaultSelectedLevel(empty, 'nope', 'also-nope'), 'tutorial');
  assert.equal(defaultSelectedLevel(beatTutorial, 'nope', 'also-nope'), 'mt-blunder');
});

test('formatLevelMeta, formatLevelStatus, and climbButtonLabel render mountain card details cleanly', () => {
  const tutorial = getLevel('tutorial')!;
  const mtBlunder = getLevel('mt-blunder')!;

  assert.deepEqual(formatLevelMeta(tutorial), ['100 m', tutorial.meta]);
  assert.deepEqual(formatLevelMeta(mtBlunder), [`${mtBlunder.altitudeM} m`, mtBlunder.meta]);

  assert.deepEqual(formatLevelStatus(tutorial, null), { text: 'Recommended first climb', completed: false });
  assert.deepEqual(formatLevelStatus(mtBlunder, null), { text: 'Not yet climbed', completed: false });
  assert.deepEqual(formatLevelStatus(mtBlunder, { fastestMs: 162_400, fewestDeaths: 1 }), {
    text: 'Best 2:42.4 · 1 death',
    completed: true,
  });
  assert.deepEqual(formatLevelStatus(tutorial, { fastestMs: 69_000, fewestDeaths: 0 }), {
    text: 'Best 1:09.0 · 0 deaths',
    completed: true,
  });

  assert.equal(climbButtonLabel(tutorial), 'Climb Sunny Foothills');
  assert.equal(climbButtonLabel(mtBlunder), 'Climb Mt. Blunder');
  assert.equal(climbButtonLabel(undefined), 'Start climb');
});

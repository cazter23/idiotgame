import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatClimbTime, parseRecords, tallyDeaths, updateRecords } from '../src/ui/run-records';

test('the summary tallies each kind of death with a player-facing label', () => {
  assert.deepEqual(tallyDeaths(['mauled', 'flung', 'drowned', 'mauled', 'spiked', 'flattened', 'smitten', 'splat']), [
    { label: 'Pond dives', count: 1 },
    { label: 'Bear hugs', count: 2 },
    { label: 'Spike landings', count: 1 },
    { label: 'Rolling boulders', count: 1 },
    { label: 'Sky boulders', count: 1 },
    { label: 'Hard landings', count: 1 },
    { label: 'Wind launches', count: 1 },
  ]);
  assert.deepEqual(tallyDeaths([]), []);
});

test('the first full climb establishes both records including a deathless climb', () => {
  assert.deepEqual(updateRecords(null, 65_000, 0), {
    records: { fastestMs: 65_000, fewestDeaths: 0 }, newTime: true, newDeaths: true,
  });
});

test('fastest time and fewest deaths are tracked independently', () => {
  const previous = { fastestMs: 65_800, fewestDeaths: 4 };
  const fast = updateRecords(previous, 65_300, 8);
  assert.deepEqual(fast, {
    records: { fastestMs: 65_300, fewestDeaths: 4 }, newTime: true, newDeaths: false,
  });
  assert.deepEqual(updateRecords(fast.records, 80_500, 1), {
    records: { fastestMs: 65_300, fewestDeaths: 1 }, newTime: false, newDeaths: true,
  });
  assert.deepEqual(previous, { fastestMs: 65_800, fewestDeaths: 4 });
});

test('a tie leaves the personal bests unchanged', () => {
  const previous = { fastestMs: 80_000, fewestDeaths: 0 };
  assert.deepEqual(updateRecords(previous, 80_000, 0), { records: previous, newTime: false, newDeaths: false });
});

test('saved records round trip and invalid stored values are ignored', () => {
  const record = { fastestMs: 90_000, fewestDeaths: 0 };
  assert.deepEqual(parseRecords(JSON.stringify(record)), record);
  for (const raw of [null, 'null', '{', '{}', '{"fastestMs":1,"fewestDeaths":-1}',
    '{"fastestMs":"90","fewestDeaths":2}', '{"fastestMs":85,"fewestDeaths":1.5}']) {
    assert.equal(parseRecords(raw), null);
  }
});

test('climb time shows tenths and rolls over cleanly at the next minute', () => {
  assert.equal(formatClimbTime(0), '0:00.0');
  assert.equal(formatClimbTime(59_999), '0:59.9');
  assert.equal(formatClimbTime(60_000), '1:00.0');
});

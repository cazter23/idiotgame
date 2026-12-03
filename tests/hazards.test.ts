// Left alone, every hazard on the mountain kills Gary, in its own way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mountain, run, runUntilDeath } from './helpers';

test('left alone, Gary drowns in the first pond', () => {
  const death = runUntilDeath(mountain(650), 20);
  assert.equal(death?.kind, 'drowned');
  assert.match(death!.cause, /fish/);
});

test('left alone, Gary hugs the first bear and gets mauled', () => {
  const death = runUntilDeath(mountain(1700), 20);
  assert.equal(death?.kind, 'mauled');
  assert.equal(death!.cause, 'Tried to hug a bear.');
});

test('left alone, Gary jumps into the chasm after the coin', () => {
  const death = runUntilDeath(mountain(2500), 20);
  assert.equal(death?.kind, 'spiked');
  assert.equal(death!.cause, 'Jumped in after a shiny thing.');
});

test('left alone, Gary gets flattened on the boulder slope', () => {
  const death = runUntilDeath(mountain(3100), 60);
  assert.equal(death?.kind, 'flattened');
});

test('Gary telegraphs before charging: "?" first, then the lure line', () => {
  const sim = mountain(1700);
  const said: string[] = [];
  run(sim, 6, (s) => {
    const t = s.gary.speech.text;
    if (t && said[said.length - 1] !== t) said.push(t);
    return s.gary.state === 'obsess';
  });
  assert.equal(said[0], '?');
  assert.ok(said.includes('!  BEAR!! HUG!!'), `he said: ${said.join(' / ')}`);
});

test('a strong gust at the bear spooks it, and Gary loses interest in a spooked bear', () => {
  const sim = mountain(1700);
  run(sim, 6, (s) => s.gary.state === 'obsess');
  const bear = sim.bears[0];
  const y = bear.body.position.y;
  sim.powers.gust(bear.x - 60, y, bear.x + 200, y);
  assert.ok(bear.scared(sim.now), 'bear should be spooked');
  run(sim, 1);
  assert.notEqual(sim.gary.target, bear, 'Gary should stop chasing a spooked bear');
});

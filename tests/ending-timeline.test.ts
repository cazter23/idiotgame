import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chapters, EndingTimeline, endTime, musicEnd, type CutsceneCue } from '../src/ending-timeline';

test('the final breeze answers once, either by input or automatically, without retiming credits', () => {
  for (const respond of [true, false]) {
    const film = new EndingTimeline();
    const heard: CutsceneCue[] = [];
    const cue = (c: CutsceneCue) => heard.push(c);
    assert.equal(film.breeze(), false);
    film.tick(26.5, cue);
    assert.equal(film.waiting, true);
    if (respond) {
      assert.equal(film.breeze(), true);
      assert.equal(film.breeze(), false);
    }
    film.tick(4, cue);
    assert.equal(film.waiting, false);
    assert.equal(heard.filter(c => c === 'breeze').length, respond ? 0 : 1);
    assert.equal(film.windAt, respond ? 26.5 : 29);
    film.tick(musicEnd - film.time, cue);
    assert.equal(film.chapter, chapters.length - 1);
    assert.equal(heard.filter(c => c === 'stamp').length, 1);
    film.tick(20, cue);
    assert.equal(film.time, endTime);
  }
});

test('revisiting the shrine resets its response and jumping past it skips pending sounds', () => {
  const film = new EndingTimeline();
  const heard: CutsceneCue[] = [];
  const cue = (c: CutsceneCue) => heard.push(c);
  film.seek(2);
  film.tick(8, cue);
  assert.ok(film.breeze());
  film.seek(2);
  film.tick(8, cue);
  assert.ok(film.waiting);
  film.seek(4);
  film.tick(2, cue);
  assert.equal(film.waiting, false);
  assert.ok(!heard.includes('breeze') && !heard.includes('stamp'));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { footstepSurface, shouldUnlockAudio } from '../src/audio/game-audio';
import { CLIP_FILES, MENU_CLIPS, type Clip } from '../src/audio/samples';
import { Sim } from '../src/sim/sim';
import { SEED } from './helpers';

const AUDIO_DIR = join(import.meta.dirname, '../public/assets/audio');

/** Clip removed from CLIP_FILES; its old asset file is ignored until asset cleanup removes it. */
const RETIRED_AUDIO_FILES = new Set(['kenney/impactPunch_medium_000.wav']);

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(relative(AUDIO_DIR, full).replace(/\\/g, '/'));
  }
  return out;
}

test('every SFX clip in CLIP_FILES exists on disk and is non-empty', () => {
  const entries = Object.entries(CLIP_FILES) as [Clip, string][];
  assert.ok(entries.length >= 60, `expected rich SFX catalog, found only ${entries.length} clips`);
  for (const [name, relPath] of entries) {
    const full = join(AUDIO_DIR, relPath);
    const stat = statSync(full);
    assert.ok(stat.size > 1000, `clip "${name}" (${relPath}) looks empty (${stat.size} bytes)`);
  }
});

test('no unused orphan SFX files are left in public/assets/audio/', () => {
  const expected = new Set<string>([...Object.values(CLIP_FILES), 'music-menu.mp3', 'music-climb.mp3']);
  const actual = listFiles(AUDIO_DIR);
  const orphans = actual.filter((file) => !expected.has(file) && !RETIRED_AUDIO_FILES.has(file));
  assert.deepEqual(orphans, [], `unused audio files on disk: ${orphans.join(', ')}`);
});

test('every menu clip is present in CLIP_FILES', () => {
  for (const name of MENU_CLIPS) {
    assert.ok(name in CLIP_FILES, `menu clip "${name}" is missing from CLIP_FILES`);
  }
});

test('dead punchMed clip is not registered for boot loading', () => {
  assert.equal('punchMed' in CLIP_FILES, false);
});

test('Web Audio unlock follows pointer type: mouse down, touch/pen up', () => {
  assert.equal(shouldUnlockAudio({ type: 'pointerdown', pointerType: 'mouse', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'mouse', isTrusted: true }), false);
  assert.equal(shouldUnlockAudio({ type: 'pointerdown', pointerType: 'touch', isTrusted: true }), false);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'touch', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'pointerdown', pointerType: 'pen', isTrusted: true }), false);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'pen', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'click', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'keydown', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'touch', isTrusted: false }), false);
});

test('Sunny Foothills footsteps follow meadow and alpine stone biomes', () => {
  const meadow = new Sim({ levelId: 'tutorial', startX: 500, seed: SEED });
  assert.equal(footstepSurface(meadow), 'grass');

  const summitRock = new Sim({ levelId: 'tutorial', startX: 4600, seed: SEED });
  assert.ok(summitRock.gary.x >= summitRock.level.biomes.alpineX);
  assert.equal(footstepSurface(summitRock), 'stone');
});

test('Mt. Blunder footsteps follow meadow, alpine stone, and Frostbite ice', () => {
  const meadow = new Sim({ levelId: 'mt-blunder', startX: 500, seed: SEED });
  assert.equal(footstepSurface(meadow), 'grass');

  const alpine = new Sim({ levelId: 'mt-blunder', startX: 4500, seed: SEED });
  assert.ok(alpine.gary.x >= alpine.level.biomes.alpineX);
  assert.equal(alpine.terrain.isIceAt(alpine.gary.x), false);
  assert.equal(footstepSurface(alpine), 'stone');

  const ice = new Sim({ levelId: 'mt-blunder', startX: 8500, seed: SEED });
  assert.equal(ice.terrain.isIceAt(ice.gary.x), true);
  assert.equal(footstepSurface(ice), 'ice');
});

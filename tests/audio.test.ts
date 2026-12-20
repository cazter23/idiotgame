import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CLIP_FILES, MENU_CLIPS, type Clip } from '../src/audio/samples';

const AUDIO_DIR = join(import.meta.dirname, '../public/assets/audio');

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
  const orphans = actual.filter((file) => !expected.has(file));
  assert.deepEqual(orphans, [], `unused audio files on disk: ${orphans.join(', ')}`);
});

test('every menu clip is present in CLIP_FILES', () => {
  for (const name of MENU_CLIPS) {
    assert.ok(name in CLIP_FILES, `menu clip "${name}" is missing from CLIP_FILES`);
  }
});

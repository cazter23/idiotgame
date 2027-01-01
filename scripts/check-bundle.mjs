// Post-build guard verifying lazy mountain view & panorama chunk splitting and entry bundle size ceiling.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ASSETS_DIR = join(import.meta.dirname, '..', 'dist', 'assets');
const MAX_INDEX_KB = 1640; // ~97 kB headroom above post-trim 1542.9 kB index entry chunk.

const MOUNTAIN_VIEW_CHUNKS = [
  'sunny-view',
  'blunder-view',
  'winter-view',
  'sizzle-view',
  'mirage-view',
  'audacity-view',
];

const PANORAMA_CHUNKS = [
  'blunder-valley',
  'sizzle-islands',
  'wipeout-range',
  'mirage-kingdom',
];

const files = readdirSync(ASSETS_DIR).filter((name) => name.endsWith('.js'));

function findChunk(prefix) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${escaped}-[^.]+\\.js$`);
  return files.filter((f) => re.test(f));
}

function sizeKB(name) {
  return statSync(join(ASSETS_DIR, name)).size / 1000;
}

let failed = false;

console.log('Bundle chunk check (dist/assets/):');

for (const prefix of [...MOUNTAIN_VIEW_CHUNKS, ...PANORAMA_CHUNKS]) {
  const matches = findChunk(prefix);
  if (matches.length !== 1) {
    console.error(`  FAIL: expected 1 chunk for "${prefix}", found ${matches.length} (${matches.join(', ') || 'none'})`);
    failed = true;
  } else {
    console.log(`  OK:   ${matches[0]} (${sizeKB(matches[0]).toFixed(1)} kB)`);
  }
}

const indexMatches = findChunk('index');
if (indexMatches.length !== 1) {
  console.error(`  FAIL: expected 1 entry index chunk, found ${indexMatches.length} (${indexMatches.join(', ') || 'none'})`);
  failed = true;
} else {
  const name = indexMatches[0];
  const raw = readFileSync(join(ASSETS_DIR, name));
  const bytes = raw.byteLength;
  const kb = bytes / 1000;
  const gzipKb = gzipSync(raw).byteLength / 1000;
  if (kb > MAX_INDEX_KB) {
    console.error(`  FAIL: ${name} is ${kb.toFixed(1)} kB (${gzipKb.toFixed(1)} kB gzip, ${bytes} B), exceeds ceiling ${MAX_INDEX_KB} kB`);
    failed = true;
  } else {
    console.log(`  OK:   ${name} (${kb.toFixed(1)} kB / ${MAX_INDEX_KB} kB ceiling, ${gzipKb.toFixed(1)} kB gzip)`);
  }
}

if (failed) process.exit(1);

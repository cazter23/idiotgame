// Post-build guard verifying lazy mountain view, panorama & story set chunk splitting and entry bundle size ceiling.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST_DIR = join(import.meta.dirname, '..', 'dist');
const INDEX_HTML = join(DIST_DIR, 'index.html');
const ASSETS_DIR = join(DIST_DIR, 'assets');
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

const LAZY_SET_CHUNKS = ['garden-set'];

const files = readdirSync(ASSETS_DIR).filter((name) => name.endsWith('.js'));
const html = readFileSync(INDEX_HTML, 'utf8');

function findChunk(prefix) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${escaped}-[A-Za-z0-9_-]{8}\\.js$`);
  return files.filter((f) => re.test(f));
}

function sizeKB(name) {
  return statSync(join(ASSETS_DIR, name)).size / 1000;
}

function attrValue(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = tag.match(re);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

function assetNameFromHref(href) {
  if (!href) return null;
  const match = href.match(/(?:^|\/)assets\/([^"'?#]+)/);
  return match ? match[1] : null;
}

function parseEntryAndPreloads(doc) {
  const entries = [];
  for (const match of doc.matchAll(/<script\b[^>]*>/gi)) {
    const tag = match[0];
    if (attrValue(tag, 'type')?.toLowerCase() !== 'module') continue;
    const name = assetNameFromHref(attrValue(tag, 'src'));
    if (name) entries.push(name);
  }
  const preloads = new Set();
  for (const match of doc.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const rel = attrValue(tag, 'rel')?.toLowerCase().split(/\s+/) ?? [];
    if (!rel.includes('modulepreload')) continue;
    const name = assetNameFromHref(attrValue(tag, 'href'));
    if (name) preloads.add(name);
  }
  return { entries, preloads };
}

// Match real static import/export edges in Vite/Rolldown output without matching __vite__mapDeps string arrays.
function staticImportsFromChunk(code) {
  const imported = new Set();
  const re =
    /(?:^|[;\n])\s*(?:import|export)(?:\s*\*|\s*\{[^}]*\}|\s+[^;"']*?)\s*from\s*['"]\.\/([^'"]+)['"]|(?:^|[;\n])\s*import\s*['"]\.\/([^'"]+)['"]/g;
  for (const match of code.matchAll(re)) {
    const spec = match[1] ?? match[2];
    if (spec) imported.add(spec);
  }
  return imported;
}

let failed = false;

console.log('Bundle chunk check (dist/assets/):');

const { entries, preloads } = parseEntryAndPreloads(html);
const indexMatches = findChunk('index');
let entryName = null;
if (entries.length !== 1) {
  console.error(`  FAIL: expected 1 <script type="module"> entry in dist/index.html, found ${entries.length} (${entries.join(', ') || 'none'})`);
  failed = true;
} else {
  entryName = entries[0];
  if (indexMatches.length !== 1 || indexMatches[0] !== entryName) {
    console.error(`  FAIL: entry "${entryName}" does not match sole index chunk (${indexMatches.join(', ') || 'none'})`);
    failed = true;
  }
}

let entryStaticImports = new Set();
if (entryName && files.includes(entryName)) {
  const raw = readFileSync(join(ASSETS_DIR, entryName));
  const bytes = raw.byteLength;
  const kb = bytes / 1000;
  const gzipKb = gzipSync(raw).byteLength / 1000;
  entryStaticImports = staticImportsFromChunk(raw.toString('utf8'));
  if (kb > MAX_INDEX_KB) {
    console.error(`  FAIL: ${entryName} is ${kb.toFixed(1)} kB (${gzipKb.toFixed(1)} kB gzip, ${bytes} B), exceeds ceiling ${MAX_INDEX_KB} kB`);
    failed = true;
  } else {
    console.log(`  OK:   ${entryName} (${kb.toFixed(1)} kB / ${MAX_INDEX_KB} kB ceiling, ${gzipKb.toFixed(1)} kB gzip)`);
  }
} else if (entryName) {
  console.error(`  FAIL: entry chunk "${entryName}" referenced by dist/index.html is missing from dist/assets/`);
  failed = true;
}

for (const prefix of [...MOUNTAIN_VIEW_CHUNKS, ...PANORAMA_CHUNKS, ...LAZY_SET_CHUNKS]) {
  const matches = findChunk(prefix);
  if (matches.length !== 1) {
    console.error(`  FAIL: expected 1 chunk for "${prefix}", found ${matches.length} (${matches.join(', ') || 'none'})`);
    failed = true;
    continue;
  }
  const chunk = matches[0];
  if (preloads.has(chunk)) {
    console.error(`  FAIL: lazy chunk "${chunk}" is modulepreloaded by dist/index.html`);
    failed = true;
  } else if (entryStaticImports.has(chunk)) {
    console.error(`  FAIL: lazy chunk "${chunk}" is statically imported by entry chunk "${entryName}"`);
    failed = true;
  } else {
    console.log(`  OK:   ${chunk} (${sizeKB(chunk).toFixed(1)} kB, lazy)`);
  }
}

if (failed) process.exit(1);

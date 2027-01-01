import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const assets = readFileSync(join(root, 'src/render/assets.ts'), 'utf8');
const main = readFileSync(join(root, 'src/main.ts'), 'utf8');

test('index.html ships an accessible boot loading shell that respects reduced motion', () => {
  assert.match(html, /id="boot-loading"/);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /class="boot-status"/);
  assert.match(html, /class="boot-bar"/);
  assert.match(html, /class="boot-bar-fill"/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuemin="0"/);
  assert.match(html, /aria-valuemax="100"/);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);

  const reducedMotion = html.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(reducedMotion, 'missing reduced-motion media query for the boot shell');
  assert.match(reducedMotion[1], /animation:\s*none/);
  assert.match(reducedMotion[1], /transition:\s*none/);

  // The leaving state must stop intercepting input, and the boot script stops rotating copy once leaving.
  assert.match(html, /#boot-loading\.is-leaving\s*\{[^}]*pointer-events:\s*none/);
  assert.match(html, /classList\.contains\(['"]is-leaving['"]\)/);
  assert.match(html, /window\.matchMedia\(['"]\(prefers-reduced-motion: reduce\)['"]\)/);

  // Runtime bootstrap drives the shell's progress/status and removes it with the leaving transition.
  assert.match(main, /getElementById\(['"]boot-loading['"]\)/);
  assert.match(main, /classList\.add\(['"]is-leaving['"]\)/);
});

test('preloadAssets accepts an optional onProgress callback and reports every asset in finally', () => {
  assert.match(
    assets,
    /export function preloadAssets\(\s*onProgress\?:\s*\(loaded:\s*number,\s*total:\s*number\)\s*=>\s*void\s*\):\s*Promise<void>/,
  );
  assert.match(assets, /onProgress\?\.\(entries\.length,\s*entries\.length\)/);
  assert.match(assets, /finally\s*\{\s*onProgress\?\.\(\+\+loaded,\s*entries\.length\);/);
});

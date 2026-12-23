import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const assets = readFileSync(join(root, 'src/render/assets.ts'), 'utf8');

test('index.html ships the zero-flash Heaven HR boot card with sky gradient and reduced-motion rules', () => {
  assert.match(html, /id="boot-loading"/);
  assert.match(html, /class="boot-bar-fill"/);
  assert.match(html, /class="boot-bar"/);
  assert.match(html, /class="boot-status"/);
  assert.match(html, /HEAVEN HR/);
  assert.match(html, /viewBox="0 0 80 68"/);
  assert.match(html, /#58bafa 0%, #fffce1 100%/);
  assert.doesNotMatch(html, /background:\s*#1b1d2b/);
  assert.match(html, /#boot-loading\.is-leaving\s*\{[^}]*opacity:\s*0[^}]*pointer-events:\s*none/);
  assert.match(html, /transition:\s*opacity 380ms ease-out/);
  assert.match(html, /transition:\s*width 180ms ease-out/);
  assert.match(html, /width:\s*8%/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?animation:\s*none !important;[\s\S]*?transition:\s*none !important;/);
});

test('preloadAssets accepts an optional onProgress callback and reports every asset in finally', () => {
  assert.match(
    assets,
    /export function preloadAssets\(onProgress\?: \(loaded: number, total: number\) => void\): Promise<void>/,
  );
  assert.match(assets, /onProgress\?\.\(entries\.length, entries\.length\)/);
  assert.match(assets, /finally\s*\{\s*onProgress\?\.\(\+\+loaded, entries\.length\);/);
});

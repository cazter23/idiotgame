// Focused regression coverage for Field Architect Phase 2 primitives:
// palette preferences, object illustrations/info, and orientation state.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG } from '../src/editor/catalog';
import { objectArtCount, objectArtSvg } from '../src/editor/object-art';
import { PALETTE_OBJECT_INFO } from '../src/editor/palette-info';
import {
  clampPaletteHeight,
  DEFAULT_PALETTE_HEIGHT,
  loadPalettePrefs,
  MAX_RECENT_OBJECTS,
  PALETTE_PREFS_KEY,
  recordRecentKind,
  savePalettePrefs,
  toggleFavoriteKind,
  type PalettePrefs,
} from '../src/editor/palette-prefs';
import {
  ORIENTATION_STEPS,
  orientationStepAcceptSignal,
  ORIENTATION_STORAGE_KEY,
  readOrientationStatus,
  writeOrientationStatus,
} from '../src/editor/orientation';
import { welcomeHeroSvg } from '../src/editor/welcome-art';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('every catalog object has a distinct illustration and explainer copy', () => {
  assert.equal(objectArtCount(), CATALOG.length);
  const seenArt = new Set<string>();
  for (const entry of CATALOG) {
    const svg = objectArtSvg(entry.kind);
    assert.match(svg, /^<svg[\s\S]+<\/svg>$/, `${entry.kind} should render an SVG illustration`);
    assert.ok(!svg.includes('entry.badge'), `${entry.kind} should not fall back to an abbreviation`);
    const artBody = svg.replace(/class="[^"]*"/g, '');
    assert.ok(!seenArt.has(artBody), `${entry.kind} should not reuse another object's illustration`);
    seenArt.add(artBody);

    const info = PALETTE_OBJECT_INFO[entry.kind];
    assert.ok(info, `${entry.kind} should have palette explainer info`);
    assert.ok(info.role.length > 0, `${entry.kind} should describe its role`);
    assert.ok(info.garyReacts.length > 0, `${entry.kind} should describe how Gary reacts`);
    assert.ok(info.tip.length > 0, `${entry.kind} should provide a builder tip`);
  }
  assert.ok(welcomeHeroSvg().includes('<svg'));
});

test('palette preferences persist favorites, recent objects and palette size safely', () => {
  const storage = new MemoryStorage();
  const defaults = loadPalettePrefs(storage);
  assert.deepEqual(defaults.favorites, []);
  assert.deepEqual(defaults.recent, []);
  assert.equal(defaults.paletteHeight, DEFAULT_PALETTE_HEIGHT);
  assert.equal(defaults.paletteCollapsed, false);

  // Corrupt or unknown entries are sanitized instead of crashing the editor.
  storage.setItem(PALETTE_PREFS_KEY, '{bad json');
  assert.deepEqual(loadPalettePrefs(storage).favorites, []);
  storage.setItem(
    PALETTE_PREFS_KEY,
    JSON.stringify({
      favorites: ['bear', 'not-a-kind', 'bear'],
      recent: ['pond', 'bad', 'pond', 'goat'],
      paletteHeight: 99999,
      paletteCollapsed: true,
    }),
  );
  const loaded = loadPalettePrefs(storage);
  assert.deepEqual(loaded.favorites, ['bear']);
  assert.deepEqual(loaded.recent, ['pond', 'goat']);
  assert.equal(loaded.paletteHeight, clampPaletteHeight(99999));
  assert.equal(loaded.paletteCollapsed, true);

  // Favorites toggle both ways without duplicates.
  assert.deepEqual(toggleFavoriteKind(['bear'], 'bear'), []);
  assert.deepEqual(toggleFavoriteKind(['bear'], 'pond'), ['bear', 'pond']);

  // Recent list moves an existing kind to the front and stays bounded.
  let recent = recordRecentKind([], 'bear');
  recent = recordRecentKind(recent, 'pond');
  recent = recordRecentKind(recent, 'bear');
  assert.deepEqual(recent, ['bear', 'pond']);
  for (const entry of CATALOG.slice(0, MAX_RECENT_OBJECTS + 4)) {
    recent = recordRecentKind(recent, entry.kind);
  }
  assert.equal(recent.length, MAX_RECENT_OBJECTS);
  assert.equal(new Set(recent).size, recent.length);

  const edited: PalettePrefs = { ...loaded, favorites: ['bear', 'pond'], paletteCollapsed: false };
  assert.equal(savePalettePrefs(edited, storage), true);
  const roundTrip = loadPalettePrefs(storage);
  assert.deepEqual(roundTrip.favorites, ['bear', 'pond']);
  assert.equal(roundTrip.paletteCollapsed, false);
});

test('orientation status persists and each step completes only on its real interaction', () => {
  const storage = new MemoryStorage();
  assert.equal(readOrientationStatus(storage), 'new');
  assert.equal(writeOrientationStatus('skipped', storage), true);
  assert.equal(readOrientationStatus(storage), 'skipped');
  assert.equal(storage.getItem(ORIENTATION_STORAGE_KEY), 'skipped');
  assert.equal(writeOrientationStatus('done', storage), true);
  assert.equal(readOrientationStatus(storage), 'done');

  const byId = new Map(ORIENTATION_STEPS.map((step) => [step.id, step]));
  assert.deepEqual(
    ORIENTATION_STEPS.map((step) => step.id),
    ['navigate', 'sculpt', 'bear', 'pit', 'powers', 'playtest', 'save'],
  );
  assert.equal(orientationStepAcceptSignal(byId.get('navigate')!, { type: 'camera' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('navigate')!, { type: 'terrain' }), false);
  assert.equal(orientationStepAcceptSignal(byId.get('sculpt')!, { type: 'terrain' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('sculpt')!, { type: 'place', kind: 'bear' }), false);
  assert.equal(orientationStepAcceptSignal(byId.get('bear')!, { type: 'place', kind: 'bear' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('bear')!, { type: 'place', kind: 'pond' }), false);
  assert.equal(orientationStepAcceptSignal(byId.get('pit')!, { type: 'place', kind: 'pond' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('pit')!, { type: 'place', kind: 'lavaPit' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('pit')!, { type: 'place', kind: 'bear' }), false);
  assert.equal(orientationStepAcceptSignal(byId.get('powers')!, { type: 'powers' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('playtest')!, { type: 'playtest' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('save')!, { type: 'save' }), true);
  assert.equal(orientationStepAcceptSignal(byId.get('save')!, { type: 'camera' }), false);
});

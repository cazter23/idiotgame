import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KEYBINDS,
  defaultSettings,
  formatKeyLabel,
  normalizeKeybind,
  parseSettings,
  SettingsStore,
} from '../src/ui/settings';

test('defaultSettings respects prefersReducedMotion for reducedMotion and screenShake', () => {
  const normal = defaultSettings(false);
  assert.equal(normal.reducedMotion, false);
  assert.equal(normal.screenShake, true);
  assert.equal(normal.graphicsQuality, 'high');
  assert.deepEqual(normal.keybinds, DEFAULT_KEYBINDS);

  const reduced = defaultSettings(true);
  assert.equal(reduced.reducedMotion, true);
  assert.equal(reduced.screenShake, false);
});

test('parseSettings migrates legacy audio and screen-shake storage keys', () => {
  const migrated = parseSettings(null, false, JSON.stringify({ volume: 0.42, muted: true }), 'off');
  assert.equal(migrated.masterVolume, 0.42);
  assert.equal(migrated.muted, true);
  assert.equal(migrated.screenShake, false);
  assert.equal(migrated.musicVolume, 1);
  assert.equal(migrated.sfxVolume, 1);
  assert.equal(migrated.voiceVolume, 1);
});

test('parseSettings clamps volumes, validates enums, and rejects malformed JSON or reserved keys', () => {
  const parsed = parseSettings(
    JSON.stringify({
      masterVolume: 5,
      musicVolume: -1,
      sfxVolume: 0.35,
      voiceVolume: Number.NaN,
      muted: true,
      graphicsQuality: 'ultra',
      performanceOverlay: 'detailed',
      touchHandedness: 'left',
      cartoonSplats: false,
      keybinds: {
        earth: 'E',
        boulder: 'Escape',
        restart: ' ',
      },
    }),
    false,
  );
  assert.equal(parsed.masterVolume, 1);
  assert.equal(parsed.musicVolume, 0);
  assert.equal(parsed.sfxVolume, 0.35);
  assert.equal(parsed.voiceVolume, 1);
  assert.equal(parsed.muted, true);
  assert.equal(parsed.graphicsQuality, 'high');
  assert.equal(parsed.performanceOverlay, 'detailed');
  assert.equal(parsed.touchHandedness, 'left');
  assert.equal(parsed.cartoonSplats, false);
  assert.equal(parsed.keybinds.earth, 'e');
  assert.equal(parsed.keybinds.boulder, 'f');
  assert.equal(parsed.keybinds.restart, ' ');

  const migratedFps = parseSettings(JSON.stringify({ showFps: true }), false);
  assert.equal(migratedFps.performanceOverlay, 'compact');

  const broken = parseSettings('{not-json', true);
  assert.deepEqual(broken, defaultSettings(true));
});

test('normalizeKeybind and formatKeyLabel handle standard, space, arrow, and reserved keys', () => {
  assert.equal(normalizeKeybind('Q'), 'q');
  assert.equal(normalizeKeybind(' '), ' ');
  assert.equal(normalizeKeybind('ArrowUp'), 'arrowup');
  assert.equal(normalizeKeybind('Escape'), null);
  assert.equal(normalizeKeybind('Shift'), null);
  assert.equal(normalizeKeybind('Tab'), null);

  assert.equal(formatKeyLabel(' '), 'Space');
  assert.equal(formatKeyLabel('q'), 'Q');
  assert.equal(formatKeyLabel('arrowleft'), '←');
});

test('SettingsStore swaps colliding keybinds and notifies subscribers on update and reset', () => {
  const store = new SettingsStore(false);
  let updates = 0;
  const unsub = store.subscribe(() => { updates++; });
  assert.equal(updates, 1);

  assert.equal(store.setKeybind('earth', 'f'), true);
  assert.equal(store.value.keybinds.earth, 'f');
  assert.equal(store.value.keybinds.boulder, 'q');

  assert.equal(store.setKeybind('earth', 'Escape'), false);
  assert.equal(store.value.keybinds.earth, 'f');

  store.toggleMute();
  assert.equal(store.value.muted, true);

  store.reset();
  assert.equal(store.value.muted, false);
  assert.deepEqual(store.value.keybinds, DEFAULT_KEYBINDS);
  assert.ok(updates >= 4);
  unsub();
});

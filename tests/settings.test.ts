import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { ENERGY, POWERS, TUNING } from '../src/sim/config';
import { DEFAULT_LOADOUT, type PowerKind } from '../src/sim/powers';
import { FakeElement, withFakeDom } from './fake-dom';
import type { Sim } from '../src/sim/sim';
import type { Renderer } from '../src/render/renderer';
import { knobs } from '../src/ui/config-docs';
import { SettingsPanel } from '../src/ui/settings-panel';
import {
  DEFAULT_KEYBINDS,
  defaultSettings,
  effectiveClimbSpeed,
  formatKeyLabel,
  normalizeKeybind,
  parseSettings,
  readClimbSpeed,
  SettingsStore,
} from '../src/ui/settings';

// Node has no Vite loader, so stub CSS, ?raw config and the art module for UI imports in tests.
const ROOT = new URL('../', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    if (specifier.includes('config.ts?raw')) {
      return { url: new URL('src/sim/config.ts?raw', ROOT).href, shortCircuit: true };
    }
    if (specifier === './art') {
      const stub = 'export const art="";' +
        'export const icon=(p)=>`<svg data-power="${p}"></svg>`;' +
        'export const auditorIcon=(a)=>`<svg data-auditor-icon="${a}"></svg>`;' +
        'export const mountainPoster=()=>"";' +
        'export const titleLogo=()=>"";';
      return { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?raw')) {
      const src = readFileSync(new URL(url), 'utf8');
      return { format: 'module', source: `export default ${JSON.stringify(src)};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
after(() => hooks.deregister());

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

test('accessibility settings default from prefersReducedMotion and persist through parseSettings', () => {
  const normal = defaultSettings(false);
  assert.equal(normal.reduceFlashes, false);
  assert.equal(normal.highContrast, false);
  assert.equal(normal.colorblindSafe, false);
  assert.equal(normal.largeText, false);
  assert.equal(normal.soundCaptions, false);
  assert.equal(normal.climbSpeed, 1);

  assert.equal(defaultSettings(true).reduceFlashes, true);

  const parsed = parseSettings(JSON.stringify({
    reduceFlashes: true,
    highContrast: true,
    colorblindSafe: true,
    largeText: true,
    soundCaptions: true,
    climbSpeed: 0.85,
  }), false);
  assert.equal(parsed.reduceFlashes, true);
  assert.equal(parsed.highContrast, true);
  assert.equal(parsed.colorblindSafe, true);
  assert.equal(parsed.largeText, true);
  assert.equal(parsed.soundCaptions, true);
  assert.equal(parsed.climbSpeed, 0.85);

  // Non-boolean / invalid values fall back to defaults rather than persisting junk.
  const invalid = parseSettings(JSON.stringify({
    reduceFlashes: 'yes',
    highContrast: 1,
    colorblindSafe: null,
    largeText: 'true',
    soundCaptions: 0,
    climbSpeed: 0.5,
  }), true);
  assert.equal(invalid.reduceFlashes, true); // prefersReducedMotion default
  assert.equal(invalid.highContrast, false);
  assert.equal(invalid.colorblindSafe, false);
  assert.equal(invalid.largeText, false);
  assert.equal(invalid.soundCaptions, false);
  assert.equal(invalid.climbSpeed, 1);

  for (const bad of [0, 0.7, 0.85, 1, 2, '0.85', null, undefined]) {
    assert.equal(readClimbSpeed(bad, 0.7), bad === 0.7 || bad === 0.85 || bad === 1 ? bad : 0.7);
  }
  assert.equal(parseSettings(JSON.stringify({ climbSpeed: 2 }), false).climbSpeed, 1);
  assert.equal(parseSettings(JSON.stringify({ climbSpeed: 'fast' }), false).climbSpeed, 1);
});

test('effectiveClimbSpeed scales Casual only and forces 1 in Sprint/cinematics/editor', () => {
  assert.equal(effectiveClimbSpeed({ climbSpeed: 0.7 }, { mode: 'casual' }), 0.7);
  assert.equal(effectiveClimbSpeed({ climbSpeed: 0.85 }, { mode: 'casual' }), 0.85);
  assert.equal(effectiveClimbSpeed({ climbSpeed: 1 }, { mode: 'casual' }), 1);
  assert.equal(effectiveClimbSpeed({ climbSpeed: 0.7 }, { mode: 'sprint' }), 1);
  assert.equal(effectiveClimbSpeed({ climbSpeed: 0.7 }, { mode: 'casual', blocked: true }), 1);
  assert.equal(effectiveClimbSpeed({ climbSpeed: 0.7 }, { mode: 'sprint', blocked: true }), 1);
  assert.equal(effectiveClimbSpeed(undefined, { mode: 'casual' }), 1);
  assert.equal(effectiveClimbSpeed({ climbSpeed: 9 }, { mode: 'casual' }), 1);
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

function withFakeStorage<T>(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}, fn: () => T): T {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

function snapshotTuning() {
  return knobs(TUNING).map(([path, obj, key]) => [path, obj, key, obj[key]] as const);
}

function restoreTuning(snapshot: ReturnType<typeof snapshotTuning>) {
  for (const [, obj, key, value] of snapshot) obj[key] = value;
}

function findButton(root: FakeElement, label: string): FakeElement {
  const search = (node: FakeElement): FakeElement | null => {
    for (const child of node.children) {
      if (child.tag === 'button' && child.textContent === label) return child;
      const nested = search(child);
      if (nested) return nested;
    }
    return null;
  };
  const found = search(root);
  if (!found) throw new Error(`button not found: ${label}`);
  return found;
}

function findByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  const search = (node: FakeElement) => {
    if (node.classList.contains(cls)) found.push(node);
    for (const child of node.children) search(child);
  };
  search(root);
  return found;
}

test('Settings sliders drive --pct fill and keybind rows show power badges while capture still works', () => {
  withFakeDom((dom) => {
    const parent = new FakeElement('div');
    const store = new SettingsStore(false);
    const panel = new SettingsPanel({
      parent: parent as unknown as HTMLElement,
      store,
      isTouch: false,
      onBack: () => {},
      onClearBests: () => {},
      onCue: () => {},
    });
    panel.onOpen();

    const tabs = findByClass(parent, 'settings-tab');
    assert.equal(tabs.length, 6);
    assert.match(tabs.map((t) => t.innerHTML).join(' '), /Accessibility/);
    // Accessibility tab carries the moved + new toggles and the climb-speed segmented control.
    const panelText = parent.textContent;
    for (const label of [
      'Reduced motion', 'Screen shake', 'Reduce bright flashes',
      'High-contrast HUD & reticle', 'Colorblind-safe indicators', 'Larger text & captions',
      'Visual sound cues', 'Climb speed',
    ]) assert.ok(panelText.includes(label), `accessibility control present: ${label}`);
    assert.ok(panelText.includes('Official Sunset Sprint always runs at 100%'));
    for (const tab of tabs) assert.match(tab.innerHTML, /settings-tab-icon[\s\S]*<svg/);

    const sliderRows = findByClass(parent, 'settings-slider-row');
    const sliders = sliderRows.map((row) => findByClass(row, 'settings-range')[0]);
    assert.equal(sliders.length, 4);
    const master = sliders[0];
    assert.equal(master.style['--pct'], `${Math.round(store.value.masterVolume * 100)}%`);
    master.value = '35';
    master.trigger('input');
    assert.equal(master.style['--pct'], '35%');
    assert.ok(Math.abs(store.value.masterVolume - 0.35) < 1e-9);
    assert.equal(findByClass(sliderRows[0], 'settings-pct')[0].textContent, '35%');

    const badges = findByClass(parent, 'settings-key-icon');
    assert.equal(badges.length, 2);
    assert.match(badges[0].innerHTML, /data-power="earth"/);
    assert.match(badges[1].innerHTML, /data-power="boulder"/);

    const keyButtons = findByClass(parent, 'settings-key-btn');
    assert.equal(keyButtons.length, 5);
    const earthBtn = keyButtons[0];
    assert.equal(earthBtn.textContent, 'Q');
    earthBtn.trigger('click');
    assert.equal(earthBtn.classList.contains('listening'), true);
    assert.equal(earthBtn.textContent, 'Press key…');
    dom.dispatchWindow('keydown', { key: 'e', target: earthBtn, repeat: false });
    assert.equal(store.value.keybinds.earth, 'e');
    assert.equal(earthBtn.classList.contains('listening'), false);
    assert.equal(earthBtn.textContent, 'E');

    const clearBtn = findButton(parent, 'Clear bests');
    clearBtn.trigger('click');
    assert.equal(clearBtn.textContent, 'Click to confirm');
    panel.onClose();
    assert.equal(clearBtn.textContent, 'Clear bests');
  });
});

test('parseSavedTuning and storage helpers tolerate malformed data and storage failures', async () => {
  const tune = await import('../src/ui/tune');
  assert.deepEqual(tune.parseSavedTuning(null), {});
  for (const raw of ['null', '42', 'true', '"text"', '[1,2]', '{', '']) {
    assert.deepEqual(tune.parseSavedTuning(raw), {});
  }
  assert.deepEqual(
    tune.parseSavedTuning('{"GARY.walkSpeed":2.5,"bad":"x","missing":null}'),
    { 'GARY.walkSpeed': 2.5 },
  );
  for (const group of Object.keys(TUNING)) {
    const titled = Boolean(tune.SECTION_TITLES[group]) ||
      Object.keys(tune.SECTION_TITLES).some((key) => key.startsWith(`${group}.`));
    assert.ok(titled, `${group} needs a friendly section title`);
  }

  const snapshot = snapshotTuning();
  try {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
    };
    withFakeStorage(storage, () => {
      // Valid tuning still applies, and writes use the original key name.
      tune.writeSavedTuning({ 'GARY.walkSpeed': 2.5 });
      assert.equal(data.get(tune.TUNING_STORAGE_KEY), '{"GARY.walkSpeed":2.5}');
      tune.applySavedTuning();
      assert.equal(TUNING.GARY.walkSpeed, 2.5);

      // Malformed/non-object payloads must never throw or alter tuning.
      for (const raw of ['null', '42', 'true', '[1,2]', '{']) {
        data.set(tune.TUNING_STORAGE_KEY, raw);
        assert.doesNotThrow(() => tune.applySavedTuning());
        assert.equal(TUNING.GARY.walkSpeed, 2.5);
      }
      tune.clearSavedTuning();
      assert.equal(data.has(tune.TUNING_STORAGE_KEY), false);
    });

    withFakeStorage({
      getItem() { throw new Error('storage blocked'); },
      setItem() { throw new Error('quota exceeded'); },
      removeItem() { throw new Error('storage blocked'); },
    }, () => {
      assert.doesNotThrow(() => tune.applySavedTuning());
      assert.doesNotThrow(() => tune.writeSavedTuning({ 'GARY.walkSpeed': 9 }));
      assert.doesNotThrow(() => tune.clearSavedTuning());
    });
  } finally {
    restoreTuning(snapshot);
  }
});

test('SettingsPanel resets the Clear bests confirm state on open and close', () => {
  withFakeStorage({
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  }, () => {
    withFakeDom(() => {
      const parent = new FakeElement('div');
      const store = new SettingsStore(false);
      let cleared = 0;
      const panel = new SettingsPanel({
        parent: parent as unknown as HTMLElement,
        store,
        isTouch: false,
        onBack: () => {},
        onClearBests: () => { cleared++; },
        onCue: () => {},
      });
      const clearBtn = findButton(parent, 'Clear bests');
      clearBtn.trigger('click');
      assert.equal(clearBtn.textContent, 'Click to confirm');
      assert.equal(clearBtn.classList.contains('confirm'), true);

      panel.onClose();
      assert.equal(clearBtn.textContent, 'Clear bests');
      assert.equal(clearBtn.classList.contains('confirm'), false);

      clearBtn.trigger('click');
      clearBtn.trigger('click');
      assert.equal(cleared, 1);
      assert.equal(clearBtn.textContent, 'Cleared!');
      panel.onOpen();
      assert.equal(clearBtn.textContent, 'Clear bests');
      assert.equal(clearBtn.classList.contains('confirm'), false);
    });
  });
});

test('Hud.reset clears denied, bubble and drown state and syncs live tuning labels', async () => {
  const { Hud } = await import('../src/ui/hud');
  const snapshot = snapshotTuning();
  try {
    withFakeDom(() => {
      const parent = new FakeElement('div');
      const hud = new Hud(parent as unknown as HTMLElement);
      const internals = hud as unknown as {
        deniedUntil: number;
        faith: FakeElement;
        bubble: FakeElement;
        drown: FakeElement;
        card: FakeElement;
        msg: FakeElement;
        faithTicks: FakeElement[];
        gustCost: FakeElement;
        earthCost: FakeElement;
        boulderCost: FakeElement;
      };
      hud.onEvents([{ type: 'denied' }], 0);
      assert.ok(internals.deniedUntil > 0);
      internals.faith.classList.add('denied');
      internals.bubble.classList.add('show', 'shout');
      internals.drown.classList.add('show');
      internals.card.classList.add('show');
      internals.msg.classList.add('show');

      hud.reset();
      assert.equal(internals.deniedUntil, 0);
      assert.equal(internals.faith.classList.contains('denied'), false);
      assert.equal(internals.bubble.classList.contains('show'), false);
      assert.equal(internals.bubble.classList.contains('shout'), false);
      assert.equal(internals.drown.classList.contains('show'), false);
      assert.equal(internals.card.classList.contains('show'), false);
      assert.equal(internals.msg.classList.contains('show'), false);

      POWERS.earth.cost = 42;
      POWERS.boulder.cost = 17;
      POWERS.gust.baseCost = 5;
      POWERS.gust.maxStrength = 10;
      POWERS.gust.costPerStrength = 2;
      ENERGY.max = 200;
      const sim = {
        now: 0,
        powers: { energy: 50 },
        gary: { x: 100, y: 0, speech: { until: 0, text: '' }, drown: 0, alive: false },
        level: { start: { x: 0 }, summitX: 100 },
        altitude: 10,
        deaths: 0,
        shrines: [],
        message_: { until: 0, text: '' },
      };
      const renderer = { garyHeadScreen: () => ({ x: 0, y: 0 }) };
      hud.update(sim as unknown as Sim, renderer as unknown as Renderer);
      assert.equal(internals.faith.getAttribute('aria-valuemax'), '200');
      assert.equal(internals.faithTicks[0].style.left, '21%');
      assert.equal(internals.faithTicks[1].style.left, '8.5%');
      assert.equal(internals.gustCost.textContent, '5–25');
      assert.equal(internals.earthCost.textContent, '42');
      assert.equal(internals.boulderCost.textContent, '17');
    });
  } finally {
    restoreTuning(snapshot);
  }
});

test('TouchControls refreshes its Faith cost labels when tuning changes', async () => {
  const { TouchControls } = await import('../src/ui/touch-controls');
  const snapshot = snapshotTuning();
  try {
    withFakeDom(() => {
      const game = new FakeElement('div');
      const touch = new TouchControls(game as unknown as HTMLElement, () => {});
      const costs = (touch as unknown as { costNodes: Map<'earth' | 'boulder', FakeElement> }).costNodes;
      const earthBefore = POWERS.earth.cost;
      const boulderBefore = POWERS.boulder.cost;
      assert.equal(costs.get('earth')!.textContent, `${earthBefore} Faith`);
      assert.equal(costs.get('boulder')!.textContent, `${boulderBefore} Faith`);

      POWERS.earth.cost = 42;
      POWERS.boulder.cost = 17;
      touch.update({ enabled: true, energy: 30 } as never);
      assert.equal(costs.get('earth')!.textContent, '42 Faith');
      assert.equal(costs.get('boulder')!.textContent, '17 Faith');
      const powers = game.children[0].children.find((c) => c.className === 'touch-powers');
      const earthButton = powers?.children[0];
      const boulderButton = powers?.children[1];
      assert.equal(earthButton?.disabled, true);
      assert.equal(boulderButton?.disabled, false);
    });
  } finally {
    restoreTuning(snapshot);
  }
});

test('loadout metadata and slot hints resolve by active loadout and slot index', async () => {
  const meta = await import('../src/ui/power-meta');
  const metaList = meta.loadoutMeta(['gust', 'earth']);
  assert.deepEqual(metaList.map((entry) => entry.kind), ['gust', 'earth']);
  assert.equal(metaList[0].gesture, 'drag');
  assert.equal(metaList[1].gesture, 'spot');
  assert.equal(meta.loadoutDragPower(['earth']), undefined);
  assert.equal(meta.loadoutDragPower(['gust', 'earth'])?.kind, 'gust');
  const spots = meta.loadoutSpotPowers(['gust', 'boulder', 'earth']);
  assert.deepEqual(spots.map((entry) => entry.kind), ['boulder', 'earth']);
  assert.deepEqual(meta.loadoutSpotPowers(['gust']), []);

  assert.equal(meta.slotKeyHint(0, DEFAULT_KEYBINDS), 'Q');
  assert.equal(meta.slotKeyHint(1, DEFAULT_KEYBINDS), 'F / Space');
  assert.equal(meta.slotHudKeyHint(0, DEFAULT_KEYBINDS), 'Q');
  assert.equal(meta.slotHudKeyHint(1, DEFAULT_KEYBINDS), 'Space');
  const customKeys = { ...DEFAULT_KEYBINDS, earth: 'e', boulder: 'b' };
  assert.equal(meta.slotKeyHint(0, customKeys), 'E');
  assert.equal(meta.slotKeyHint(1, customKeys), 'B');
  const spaceTaken = { ...DEFAULT_KEYBINDS, pause: ' ' };
  assert.equal(meta.slotKeyHint(1, spaceTaken), 'F');
  assert.equal(meta.slotHudKeyHint(1, spaceTaken), 'F');
  assert.equal(meta.slotMousePrefix(0, false), 'Right-click / ');
  assert.equal(meta.slotMousePrefix(1, false), '');
  assert.equal(meta.slotMousePrefix(0, true), 'Middle-click / ');
  assert.equal(meta.slotMousePrefix(1, true), 'Right-click / ');
  assert.equal(meta.powerKeyHint(meta.getPowerMeta('boulder'), DEFAULT_KEYBINDS), 'F / Space');
  assert.equal(meta.powerHudKeyHint(meta.getPowerMeta('boulder'), DEFAULT_KEYBINDS), 'Space');
  assert.equal(meta.powerMousePrefix(meta.getPowerMeta('earth'), true), 'Middle-click / ');
});

test('Hud.reset rebuilds power slots, key hints, and Faith ticks for the active loadout', async () => {
  const { Hud } = await import('../src/ui/hud');
  const prevMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', {
    value: () => ({ matches: false }),
    configurable: true,
    writable: true,
  });
  try {
    withFakeDom(() => {
      const parent = new FakeElement('div');
      const hud = new Hud(parent as unknown as HTMLElement);
      const internals = hud as unknown as {
        controls: FakeElement;
        faithBar: FakeElement;
        faithTicks: FakeElement[];
        slotHints: Array<FakeElement | undefined>;
        slotCosts: Map<string, FakeElement>;
        earthCost: FakeElement;
      };
      const slotKinds = () => internals.controls.children.map((child) => child.dataset.powerSlot);
      const tickCount = () => internals.faithBar.children.filter((child) => child.className === 'faith-tick').length;
      const hintText = (index: number) => internals.slotHints[index]?.textContent;
      const simWith = (loadout: readonly PowerKind[]) => ({
        loadout,
        modifiers: {},
        level: { tutorialSteps: [] },
        gary: { x: 0 },
      }) as unknown as Sim;

      assert.deepEqual(slotKinds(), ['gust', 'earth', 'boulder']);
      assert.equal(tickCount(), 2);
      assert.equal(internals.faithTicks.length, 2);
      assert.equal(hintText(0), 'Q');
      assert.equal(hintText(1), 'Space');
      assert.equal(internals.earthCost.textContent, String(POWERS.earth.cost));

      hud.reset(simWith(['gust', 'earth']));
      assert.deepEqual(slotKinds(), ['gust', 'earth']);
      assert.equal(tickCount(), 1);
      assert.equal(internals.faithTicks.length, 1);
      assert.equal(internals.slotCosts.has('boulder'), false);
      assert.equal(internals.slotCosts.has('gust'), true);
      assert.equal(internals.slotCosts.has('earth'), true);
      assert.equal(hintText(0), 'Q');
      assert.equal(hintText(1), undefined);
      const earthPct = Math.max(0, Math.min(100, (POWERS.earth.cost / ENERGY.max) * 100));
      assert.equal(internals.faithTicks[0].style.left, `${earthPct}%`);

      hud.applySettings({
        hudControls: true,
        reducedMotion: false,
        earthLabel: 'E',
        boulderLabel: 'B',
        swapMousePowers: false,
      });
      assert.equal(hintText(0), 'E');

      hud.reset(simWith(['gust', 'boulder']));
      assert.deepEqual(slotKinds(), ['gust', 'boulder']);
      assert.equal(tickCount(), 1);
      assert.equal(internals.faithTicks.length, 1);
      assert.equal(internals.slotCosts.has('earth'), false);
      assert.equal(internals.slotCosts.has('boulder'), true);
      // Boulder now occupies spot slot 0, so it shows the slot 0 key hint.
      assert.equal(hintText(0), 'E');
      assert.equal(hintText(1), undefined);

      hud.reset(simWith(DEFAULT_LOADOUT));
      assert.deepEqual(slotKinds(), ['gust', 'earth', 'boulder']);
      assert.equal(tickCount(), 2);
      assert.equal(internals.faithTicks.length, 2);
      assert.equal(internals.slotCosts.has('boulder'), true);
      assert.equal(hintText(0), 'E');
      assert.equal(hintText(1), 'B');
    });
  } finally {
    if (prevMatchMedia) Object.defineProperty(globalThis, 'matchMedia', prevMatchMedia);
    else delete (globalThis as { matchMedia?: unknown }).matchMedia;
  }
});

test('TouchControls.setLoadout rebuilds touch power buttons and clears an unequipped armed power', async () => {
  const { TouchControls } = await import('../src/ui/touch-controls');
  withFakeDom(() => {
    const game = new FakeElement('div');
    const touch = new TouchControls(game as unknown as HTMLElement, () => {});
    const internals = touch as unknown as {
      buttons: Map<string, FakeElement>;
      costNodes: Map<string, FakeElement>;
      prompt: FakeElement;
    };
    const powerBar = () => game.children[0].children.find((child) => child.className === 'touch-powers')!;

    assert.equal(powerBar().children.length, 2);
    assert.equal(internals.prompt.textContent, 'Drag for a gust');
    assert.deepEqual([...internals.buttons.keys()], ['earth', 'boulder']);
    assert.deepEqual([...internals.costNodes.keys()], ['earth', 'boulder']);
    assert.equal(internals.costNodes.get('earth')?.textContent, `${POWERS.earth.cost} Faith`);

    internals.buttons.get('boulder')!.trigger('click');
    assert.equal(touch.power, 'boulder');

    touch.setLoadout(['gust', 'earth']);
    assert.equal(powerBar().children.length, 1);
    assert.deepEqual([...internals.buttons.keys()], ['earth']);
    assert.deepEqual([...internals.costNodes.keys()], ['earth']);
    assert.equal(internals.costNodes.has('boulder'), false);
    assert.equal(touch.power, null);
    assert.equal(internals.prompt.textContent, 'Drag for a gust');

    // Dropping the drag power while keeping the same spot power must still refresh the idle prompt.
    touch.setLoadout(['earth']);
    assert.equal(internals.prompt.textContent, 'Pick a power');

    touch.setLoadout(['boulder']);
    assert.equal(powerBar().children.length, 1);
    assert.deepEqual([...internals.buttons.keys()], ['boulder']);
    assert.equal(internals.costNodes.get('boulder')?.textContent, `${POWERS.boulder.cost} Faith`);
    assert.equal(internals.prompt.textContent, 'Pick a power');

    touch.setLoadout(DEFAULT_LOADOUT);
    assert.equal(powerBar().children.length, 2);
    assert.equal(internals.prompt.textContent, 'Drag for a gust');
    assert.deepEqual([...internals.buttons.keys()], ['earth', 'boulder']);
    assert.deepEqual([...internals.costNodes.keys()], ['earth', 'boulder']);

    touch.setLoadout(['gust']);
    assert.equal(powerBar().children.length, 0);
    assert.equal(internals.buttons.size, 0);
    assert.equal(internals.costNodes.size, 0);

    touch.setLoadout(DEFAULT_LOADOUT);
    assert.equal(powerBar().children.length, 2);
  });
});

test('Vertical settings tabs cycle on up/down and leave right/D free for spatial navigation', () => {
  withFakeDom(() => {
    const parent = new FakeElement('div');
    const store = new SettingsStore(false);
    let cues = 0;
    const panel = new SettingsPanel({
      parent: parent as unknown as HTMLElement,
      store,
      isTouch: false,
      onBack: () => {},
      onClearBests: () => {},
      onCue: () => { cues++; },
    });
    panel.onOpen();

    const tabs = findByClass(parent, 'settings-tab');
    assert.equal(tabs[0].getAttribute('aria-selected'), 'true');

    let preventedDown = false;
    tabs[0].trigger('keydown', { key: 'ArrowDown', preventDefault: () => { preventedDown = true; } });
    assert.equal(preventedDown, true);
    assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
    assert.equal(cues, 1);

    let preventedRight = false;
    tabs[1].trigger('keydown', { key: 'ArrowRight', preventDefault: () => { preventedRight = true; } });
    assert.equal(preventedRight, false);
    assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
    assert.equal(cues, 1);
  });
});

test('HUD depleted slots and TouchControls respect discounted effectiveCost()', async () => {
  const { Hud } = await import('../src/ui/hud');
  const { TouchControls } = await import('../src/ui/touch-controls');
  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement, () => {});
    hud.setLoadout(['gust', 'earth', 'boulder']);
    const touchGame = new FakeElement('div');
    const touch = new TouchControls(touchGame as unknown as HTMLElement, () => {});
    touch.setLoadout(['gust', 'earth', 'boulder']);

    // Energy sits between discounted Earth cost (80%) and full Earth cost.
    const discountedEarth = Math.round(POWERS.earth.cost * 0.8);
    const energy = discountedEarth;
    const mockPowers = {
      energy,
      enabled: true,
      costScale: 0.8,
      effectiveCost: (base: number) => Math.round(base * 0.8),
    };
    const mockSim = {
      now: 1000,
      mode: 'casual',
      altitude: 10,
      deaths: 0,
      shrines: [],
      won: false,
      message_: { until: 0, text: '' },
      level: { start: { x: 0 }, summitX: 1000 },
      gary: { x: 100, y: 0, alive: true, drown: 0, quicksandSink: 0, speech: { until: 0, text: '' } },
      powers: mockPowers,
      modifiers: {},
    };
    const mockRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 100, y: 100 }),
    };

    hud.update(mockSim as never, mockRenderer as never);
    touch.update(mockPowers as never);

    const earthSlot = (hud as unknown as { powerSlots: Map<string, FakeElement> }).powerSlots.get('earth')!;
    const boulderSlot = (hud as unknown as { powerSlots: Map<string, FakeElement> }).powerSlots.get('boulder')!;
    assert.equal(earthSlot.classList.contains('is-depleted'), false, 'discounted Earth must be affordable');
    assert.equal(boulderSlot.classList.contains('is-depleted'), true, 'more expensive Boulder stays depleted');

    const touchButtons = (touch as unknown as { buttons: Map<string, FakeElement> }).buttons;
    assert.equal(touchButtons.get('earth')!.disabled, false, 'touch Earth button must unlock under discount');
    assert.equal(touchButtons.get('boulder')!.disabled, true, 'touch Boulder stays disabled');

    const touchCosts = (touch as unknown as { costNodes: Map<string, FakeElement> }).costNodes;
    assert.equal(touchCosts.get('earth')!.textContent, `${discountedEarth} Faith`, 'touch Earth cost must show discounted Faith');
    assert.equal(
      touchCosts.get('boulder')!.textContent,
      `${Math.round(POWERS.boulder.cost * 0.8)} Faith`,
      'touch Boulder cost must show discounted Faith',
    );
  });
});

test('TouchControls disables suspended powers, clears armed reticle, and restores them', async () => {
  const { TouchControls } = await import('../src/ui/touch-controls');
  withFakeDom(() => {
    const touchGame = new FakeElement('div');
    const touch = new TouchControls(touchGame as unknown as HTMLElement, () => {});
    touch.setLoadout(['gust', 'earth', 'boulder']);
    touch.setPower('earth');
    assert.equal(touch.power, 'earth');

    let earthSuspended = true;
    const mockPowers = {
      energy: 100,
      enabled: true,
      costScale: 0,
      effectiveCost: () => 0,
      isSuspended: (kind: string) => earthSuspended && kind === 'earth',
    };

    touch.update(mockPowers as never);
    const buttons = (touch as unknown as { buttons: Map<string, FakeElement> }).buttons;
    const costNodes = (touch as unknown as { costNodes: Map<string, FakeElement> }).costNodes;
    const earthBtn = buttons.get('earth')!;
    const boulderBtn = buttons.get('boulder')!;

    assert.equal(earthBtn.disabled, true, 'suspended power button must be disabled');
    assert.equal(earthBtn.classList.contains('is-suspended'), true, 'suspended power button must have is-suspended class');
    assert.equal(earthBtn.dataset.suspendLabel, 'Suspended', 'suspended power button must set suspendLabel');
    assert.equal(touch.power, null, 'arming must clear when the armed power is suspended');
    assert.equal(boulderBtn.disabled, false, 'non-suspended power stays enabled');
    assert.equal(boulderBtn.classList.contains('is-suspended'), false);
    assert.equal(costNodes.get('earth')!.textContent, '0 Faith', '0-cost summit sandbox displays 0 Faith');

    earthSuspended = false;
    touch.update(mockPowers as never);
    assert.equal(earthBtn.disabled, false, 'button re-enables when suspension ends');
    assert.equal(earthBtn.classList.contains('is-suspended'), false);
    assert.equal(earthBtn.dataset.suspendLabel, undefined);
  });
});

test('Hud visual sound cues render from SimEvents only when soundCaptions is on, throttled and capped', async () => {
  const { Hud, soundCaptionForEvent } = await import('../src/ui/hud');
  assert.equal(soundCaptionForEvent({ type: 'lightning', x: 0, y: 0, hitGary: true }), '⚡ Lightning');
  assert.equal(soundCaptionForEvent({ type: 'boulderSpawn', x: 0, y: 0, r: 10 }), '🪨 Boulder');
  assert.equal(soundCaptionForEvent({ type: 'hazardCue', kind: 'bearSpook', x: 0, y: 0 }), '🐻 Bear startled');
  assert.equal(soundCaptionForEvent({ type: 'goatHit', x: 0, y: 0, kind: 'butt' }), '🐐 Goat');
  assert.equal(soundCaptionForEvent({ type: 'beeSwarm', x: 0, y: 0, kind: 'burst' }), '🐝 Bees');
  assert.equal(soundCaptionForEvent({ type: 'shrine', x: 0, y: 0, to: 'wind', power: 'gust' }), '🔔 Shrine built');
  assert.equal(soundCaptionForEvent({ type: 'clutchSave', x: 0, y: 0, refund: 10 }), '✨ Clutch save');
  assert.equal(soundCaptionForEvent({ type: 'win', seconds: 1 }), '☀️ Summit reached');
  assert.equal(soundCaptionForEvent({ type: 'gust', x: 0, y: 0, dx: 1, dy: 0, strength: 1 }), null);

  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement);
    const internals = hud as unknown as {
      captionLayer: FakeElement;
    };
    const apply = (soundCaptions: boolean) => hud.applySettings({
      hudControls: true,
      reducedMotion: false,
      earthLabel: 'Q',
      boulderLabel: 'Space',
      swapMousePowers: false,
      soundCaptions,
      reduceFlashes: true,
      highContrast: true,
      colorblindSafe: true,
      largeText: true,
    });
    const lightning = { type: 'lightning', x: 0, y: 0, hitGary: true } as const;

    // Off by default / when disabled: no captions, layer hidden.
    hud.onEvents([lightning], 0);
    assert.equal(internals.captionLayer.hidden, true);
    assert.equal(internals.captionLayer.children.length, 0);
    apply(false);
    hud.onEvents([lightning], 0);
    assert.equal(internals.captionLayer.children.length, 0);

    // On: captions toggle accessibility classes on the host container too.
    apply(true);
    assert.equal(internals.captionLayer.hidden, false);
    assert.equal(parent.classList.contains('reduce-flashes'), true);
    assert.equal(parent.classList.contains('high-contrast'), true);
    assert.equal(parent.classList.contains('colorblind-safe'), true);
    assert.equal(parent.classList.contains('large-text'), true);

    hud.onEvents([lightning], 0);
    assert.equal(internals.captionLayer.children.length, 1);
    assert.equal(internals.captionLayer.children[0].textContent, '⚡ Lightning');
    // Rapid repeat of the same cue is deduped/throttled.
    hud.onEvents([lightning], 0);
    assert.equal(internals.captionLayer.children.length, 1);

    // Distinct cues stack, capped at 3 visible.
    hud.onEvents([
      { type: 'boulderSpawn', x: 0, y: 0, r: 10 },
      { type: 'hazardCue', kind: 'bearSpook', x: 0, y: 0 },
      { type: 'goatHit', x: 0, y: 0, kind: 'bonk' },
      { type: 'beeSwarm', x: 0, y: 0, kind: 'burst' },
      { type: 'shrine', x: 0, y: 0, to: 'wind', power: 'gust' },
    ], 0);
    assert.equal(internals.captionLayer.children.length, 3);

    // Turning off clears the stack.
    apply(false);
    assert.equal(internals.captionLayer.hidden, true);
    assert.equal(internals.captionLayer.children.length, 0);
    hud.onEvents([{ type: 'clutchSave', x: 0, y: 0, refund: 5 }], 0);
    assert.equal(internals.captionLayer.children.length, 0);
  });
});

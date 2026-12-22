import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { ENERGY, POWERS, TUNING } from '../src/sim/config';
import type { Sim } from '../src/sim/sim';
import type { Renderer } from '../src/render/renderer';
import { knobs } from '../src/ui/config-docs';
import { SettingsPanel } from '../src/ui/settings-panel';
import {
  DEFAULT_KEYBINDS,
  defaultSettings,
  formatKeyLabel,
  normalizeKeybind,
  parseSettings,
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
      return {
        url: 'data:text/javascript,export const art="";export const icon=()=>"";export const mountainPoster=()=>"";export const titleLogo=()=>"";',
        shortCircuit: true,
      };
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

class FakeClassList {
  private classes = new Set<string>();
  add(...names: string[]) { for (const name of names) this.classes.add(name); }
  remove(...names: string[]) { for (const name of names) this.classes.delete(name); }
  toggle(name: string, force?: boolean) {
    const on = force ?? !this.classes.has(name);
    if (on) this.classes.add(name);
    else this.classes.delete(name);
    return on;
  }
  contains(name: string) { return this.classes.has(name); }
  replaceFrom(value: string) { this.classes = new Set(value.split(/\s+/).filter(Boolean)); }
  toString() { return [...this.classes].join(' '); }
}

class FakeElement {
  readonly tag: string;
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  readonly classList = new FakeClassList();
  private attrs = new Map<string, string>();
  private listeners = new Map<string, Array<(event?: unknown) => void>>();
  textContent = '';
  innerHTML = '';
  hidden = false;
  disabled = false;
  checked = false;
  type = '';
  title = '';
  id = '';
  tabIndex = 0;
  placeholder = '';
  value = '';
  readOnly = false;
  min = '';
  max = '';
  step = '';
  onclick: (() => void) | null = null;
  constructor(tag: string) { this.tag = tag; }
  get className() { return this.classList.toString(); }
  set className(value: string) { this.classList.replaceFrom(value); }
  appendChild(child: FakeElement) { this.children.push(child); return child; }
  append(...nodes: Array<FakeElement | string>) {
    for (const node of nodes) {
      if (typeof node === 'string') this.textContent += node;
      else this.children.push(node);
    }
  }
  setAttribute(name: string, value: string) { this.attrs.set(name, String(value)); }
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  removeAttribute(name: string) { this.attrs.delete(name); }
  addEventListener(type: string, listener: (event?: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  removeEventListener() {}
  trigger(type: string) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener({ preventDefault() {}, stopPropagation() {} });
    }
  }
  insertAdjacentHTML() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
  focus() {}
}

function withFakeDom<T>(fn: () => T): T {
  const prevDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const document = {
    baseURI: 'http://localhost/',
    createElement: (tag: string) => new FakeElement(tag),
  };
  const window = {
    addEventListener() {},
    removeEventListener() {},
    setTimeout() { return 1; },
    clearTimeout() {},
  };
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    if (prevDocument) Object.defineProperty(globalThis, 'document', prevDocument);
    else delete (globalThis as { document?: unknown }).document;
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete (globalThis as { window?: unknown }).window;
  }
}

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

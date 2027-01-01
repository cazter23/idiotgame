import assert from 'node:assert/strict';
import test from 'node:test';
import { renderGamepadDiagram, renderKeyboardMouseDiagram } from '../src/ui/control-diagrams';
import { GamepadController } from '../src/ui/gamepad';
import { HapticsController } from '../src/ui/haptics';
import {
  clampGamepadCursorSpeed,
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_KEYBINDS,
  defaultSettings,
  normalizeKeybind,
  parseSettings,
  SettingsStore,
} from '../src/ui/settings';
import { withFakeDom } from './fake-dom';

test('gamepad and haptics settings parse, clamp, swap bindings, and switch to custom', () => {
  withFakeDom(() => {
    const defaults = defaultSettings(false);
    assert.equal(defaults.gamepadScheme, 'twinstick');
    assert.equal(defaults.haptics, 'normal');
    assert.equal(defaultSettings(true).haptics, 'off');

    assert.equal(clampGamepadCursorSpeed(0.1), 0.4);
    assert.equal(clampGamepadCursorSpeed(9.9), 2.0);

    const parsed = parseSettings(JSON.stringify({
      gamepadScheme: 'trigger',
      gamepadCursorSpeed: 1.5,
      haptics: 'low',
      gamepadBindings: { spot1: 2, spot2: 1 },
    }));
    assert.equal(parsed.gamepadScheme, 'trigger');
    assert.equal(parsed.gamepadCursorSpeed, 1.5);
    assert.equal(parsed.haptics, 'low');
    assert.equal(parsed.gamepadBindings.spot1, 2);
    assert.equal(parsed.gamepadBindings.spot2, 1);

    const store = new SettingsStore(false);
    // Binding spot1 to RB (5) swaps with spot2 (which gets LB=4) and flips scheme to custom.
    assert.equal(store.setGamepadBinding('spot1', 5), true);
    assert.equal(store.value.gamepadScheme, 'custom');
    assert.equal(store.value.gamepadBindings.spot1, 5);
    assert.equal(store.value.gamepadBindings.spot2, 4);

    // Selecting a preset restores preset bindings.
    store.setGamepadScheme('twinstick');
    assert.equal(store.value.gamepadScheme, 'twinstick');
    assert.equal(store.value.gamepadBindings.spot1, DEFAULT_GAMEPAD_BINDINGS.spot1);
  });
});

test('normalizeKeybind rejects HTML metacharacters and malformed strings while preserving valid keys', () => {
  for (const bad of ['<', '>', '&', '"', "'", '<img src=x>', 'a b', 'dead', 'ctrl+key', '']) {
    assert.equal(normalizeKeybind(bad), null, `expected ${JSON.stringify(bad)} to be rejected`);
  }
  assert.equal(normalizeKeybind('Q'), 'q');
  assert.equal(normalizeKeybind(' '), ' ');
  assert.equal(normalizeKeybind('-'), '-');
  assert.equal(normalizeKeybind('ArrowUp'), 'arrowup');
  assert.equal(normalizeKeybind('F5'), 'f5');
  assert.equal(normalizeKeybind('Backspace'), 'backspace');
});

test('control diagrams reflect active presets and custom bindings', () => {
  const twinSvg = renderGamepadDiagram('twinstick', { ...DEFAULT_GAMEPAD_BINDINGS });
  assert.match(twinSvg, /Gust \(Aim &amp; Release\)/);
  assert.match(twinSvg, /Aim Reticle/);

  const trigSvg = renderGamepadDiagram('trigger', { ...DEFAULT_GAMEPAD_BINDINGS });
  assert.match(trigSvg, /Hold: Drag Gust/);
  assert.match(trigSvg, /Aim \/ Drag Gust/);

  const kbmSvg = renderKeyboardMouseDiagram({ ...DEFAULT_KEYBINDS, earth: 'e' }, true);
  assert.match(kbmSvg, /Spot 1: E/);
  assert.match(kbmSvg, /RMB: Spot 2 · MMB: Spot 1/);
});

test('HapticsController scales pulses, picks highest-priority event, and stops cleanly', () => {
  const effects: Array<{ strongMagnitude: number; weakMagnitude: number; duration: number }> = [];
  let resetCalls = 0;

  const fakePad = {
    index: 0,
    connected: true,
    vibrationActuator: {
      playEffect: (_type: string, params: { strongMagnitude: number; weakMagnitude: number; duration: number }) => {
        effects.push(params);
      },
      reset: () => { resetCalls += 1; },
    },
  };

  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { getGamepads: () => [fakePad] },
    configurable: true,
    writable: true,
  });

  try {
    const haptics = new HapticsController();
    haptics.setActiveGamepadIndex(0);
    haptics.setLevel('normal');

    // Death outranks gust in the same tick.
    haptics.onSimEvents([
      { type: 'gust', x: 0, y: 0, dx: 1, dy: 0, strength: 0.5 },
      { type: 'death', cause: 'bonk', kind: 'splat', x: 0, y: 0 },
    ]);
    assert.equal(effects.length, 1);
    assert.ok(effects[0].strongMagnitude >= 0.7);

    // Low mode scales intensity down.
    haptics.setLevel('low');
    haptics.pulse(1, 1, 100);
    assert.ok(effects[1].strongMagnitude < 0.5);

    // Off mode stops actuator and suppresses further pulses.
    haptics.setLevel('off');
    assert.equal(resetCalls, 1);
    haptics.pulse(1, 1, 100);
    assert.equal(effects.length, 2);
  } finally {
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete (globalThis as Record<string, unknown>).navigator;
  }
});

test('GamepadController casts Twin-Stick Gust, Spot powers, and supports button capture', () => {
  withFakeDom(() => {
    const casts: Array<{ kind: string; gesture: unknown }> = [];
    let axes = [0, 0, 0, 0];
    let pressed = new Array<boolean>(16).fill(false);

    const makePad = () => ({
      index: 0,
      connected: true,
      axes,
      buttons: pressed.map((p) => ({ pressed: p, value: p ? 1 : 0 })),
    });

    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      value: { getGamepads: () => [makePad()] },
      configurable: true,
      writable: true,
    });

    try {
      const fakeRenderer = {
        canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }) },
        screenToWorld: (x: number, y: number) => ({ x, y }),
        worldToScreen: (x: number, y: number) => ({ x, y }),
      };
      const fakeInput = {
        dragStart: null as { x: number; y: number } | null,
        dragNow: { x: 0, y: 0 },
        cursorClient: null as { x: number; y: number } | null,
        setGamepadCursor(x: number, y: number) { this.cursorClient = { x, y }; },
      };
      const fakeSim = {
        gary: { x: 400, y: 300 },
        loadout: ['gust', 'earth', 'boulder'] as const,
        powers: {
          cast(kind: string, gesture: unknown) { casts.push({ kind, gesture }); },
        },
      };

      const haptics = new HapticsController();
      haptics.setLevel('off');

      const gp = new GamepadController({
        renderer: fakeRenderer as never,
        input: fakeInput as never,
        haptics,
        getSim: () => fakeSim as never,
        isGameplayActive: () => true,
        isMenuActive: () => false,
        onPause: () => {},
        onRestart: () => {},
        onRequisition: () => {},
        onActivity: () => {},
        onActiveChange: () => {},
      });

      // Tilt Right Stick right -> arms live Gust preview.
      axes = [0, 0, 0.9, 0];
      gp.poll(1 / 60);
      assert.equal(gp.isActive, true);
      assert.ok(fakeInput.dragStart !== null);
      assert.ok(fakeInput.dragNow.x > fakeInput.dragStart!.x);

      // Release Right Stick -> casts Gust!
      axes = [0, 0, 0, 0];
      gp.poll(1 / 60);
      assert.equal(fakeInput.dragStart, null);
      assert.equal(casts.length, 1);
      assert.equal(casts[0].kind, 'gust');

      // Press LB (4) -> casts Spot Power 1 (earth).
      pressed[4] = true;
      gp.poll(1 / 60);
      assert.equal(casts.length, 2);
      assert.equal(casts[1].kind, 'earth');
      pressed[4] = false;
      gp.poll(1 / 60);

      // Button capture intercepts next pressed button cleanly.
      let captured = -1;
      gp.setCaptureCallback((btn) => { captured = btn; });
      pressed[3] = true;
      gp.poll(1 / 60);
      assert.equal(captured, 3);
      assert.equal(casts.length, 2);

      gp.dispose();
    } finally {
      if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
      else delete (globalThis as Record<string, unknown>).navigator;
    }
  });
});

test('GamepadController aim assist defaults to light and provides slowdown, magnetism pull, and easy breakaway', () => {
  withFakeDom(() => {
    assert.equal(defaultSettings().gamepadAimAssist, 'light');
    assert.equal(parseSettings(JSON.stringify({ gamepadAimAssist: 'strong' })).gamepadAimAssist, 'strong');

    let axes = [0, 0, 0, 0];
    const buttons = new Array<boolean>(16).fill(false);
    const makePad = () => ({
      index: 0,
      connected: true,
      axes,
      buttons: buttons.map((p) => ({ pressed: p, value: p ? 1 : 0 })),
    });

    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      value: { getGamepads: () => [makePad()] },
      configurable: true,
      writable: true,
    });

    try {
      const fakeRenderer = {
        canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }) },
        screenToWorld: (x: number, y: number) => ({ x, y }),
        worldToScreen: (x: number, y: number) => ({ x, y }),
      };
      const fakeInput = {
        dragStart: null as { x: number; y: number } | null,
        dragNow: { x: 0, y: 0 },
        cursorClient: null as { x: number; y: number } | null,
        setGamepadCursor(x: number, y: number) { this.cursorClient = { x, y }; },
      };
      const bearHazard = {
        id: 7,
        removed: false,
        lurePoint: () => ({ x: 450, y: 266 }),
      };
      const fakeSim = {
        gary: { x: 400, y: 300, target: bearHazard },
        hazards: [bearHazard],
        loadout: ['gust', 'earth', 'boulder'] as const,
        powers: { cast() {} },
      };

      const haptics = new HapticsController();
      haptics.setLevel('off');

      const gp = new GamepadController({
        renderer: fakeRenderer as never,
        input: fakeInput as never,
        haptics,
        getSim: () => fakeSim as never,
        isGameplayActive: () => true,
        isMenuActive: () => false,
        onPause: () => {},
        onRestart: () => {},
        onRequisition: () => {},
        onActivity: () => {},
        onActiveChange: () => {},
      });

      // Wake gamepad and move cursor halfway toward the active lure bear (x=450).
      axes = [0.85, 0, 0, 0];
      for (let i = 0; i < 4; i++) gp.poll(1 / 60);
      const startX = fakeInput.cursorClient!.x;
      assert.ok(startX > 415 && startX < 450, `expected cursor between Gary and bear, got ${startX}`);

      // Release stick: magnetism gently pulls cursor toward the active lure target (x=450).
      axes = [0, 0, 0, 0];
      for (let i = 0; i < 10; i++) gp.poll(1 / 60);
      assert.ok(fakeInput.cursorClient!.x > startX, 'magnetism should pull cursor toward active lure');

      // Full-tilt away from target breaks away cleanly (moves left past start).
      axes = [-1, 0, 0, 0];
      const beforeEscape = fakeInput.cursorClient!.x;
      for (let i = 0; i < 6; i++) gp.poll(1 / 60);
      assert.ok(fakeInput.cursorClient!.x < beforeEscape - 40, 'pushing hard away should break magnetism cleanly');

      gp.dispose();
    } finally {
      if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
      else delete (globalThis as Record<string, unknown>).navigator;
    }
  });
});

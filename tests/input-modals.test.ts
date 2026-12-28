import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Sim } from '../src/sim/sim';
import { Input } from '../src/ui/input';
import { FOCUSABLE_SELECTOR, isTypingTarget, trapTabKey } from '../src/ui/menu-nav';
import { DEFAULT_KEYBINDS, SettingsStore } from '../src/ui/settings';
import { makeTestLevel } from './helpers';
import { FakeElement, withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

/** Enable simple FOCUSABLE_SELECTOR querying on a FakeElement subtree for Tab-trap tests. */
function wireFocusableQuery(root: FakeElement) {
  root.querySelectorAll = ((selector?: string) => {
    if (selector !== FOCUSABLE_SELECTOR) return [];
    const results: FakeElement[] = [];
    walk(root, (node) => {
      if (node === root) return;
      const isMatch =
        node.tag === 'button' ||
        node.tag === 'select' ||
        node.tag === 'textarea' ||
        (node.tag === 'input' && node.type !== 'hidden') ||
        (node.tag === 'a' && node.getAttribute('href') !== null) ||
        node.getAttribute('tabindex') !== null;
      if (isMatch) results.push(node);
    });
    return results;
  }) as unknown as () => FakeElement[];
}

function makeFakeRenderer(game: FakeElement, canvas: FakeElement) {
  canvas.parentNode = game;
  Object.defineProperty(canvas, 'parentElement', { value: game, configurable: true });
  (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    screenToWorld: (x: number, y: number) => ({ x, y }),
  };
}

function keyEvent(overrides: Record<string, unknown>) {
  let prevented = false;
  return {
    event: {
      key: '',
      code: '',
      repeat: false,
      defaultPrevented: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      preventDefault() {
        prevented = true;
      },
      ...overrides,
    },
    get prevented() {
      return prevented;
    },
  };
}

test('isTypingTarget covers input, textarea, select, and contentEditable', () => {
  withFakeDom((dom) => {
    const input = dom.document.createElement('input');
    const textarea = dom.document.createElement('textarea');
    const select = dom.document.createElement('select');
    const editable = dom.document.createElement('div');
    editable.isContentEditable = true;
    const button = dom.document.createElement('button');
    const div = dom.document.createElement('div');

    assert.equal(isTypingTarget(input as unknown as EventTarget), true);
    assert.equal(isTypingTarget(textarea as unknown as EventTarget), true);
    assert.equal(isTypingTarget(select as unknown as EventTarget), true);
    assert.equal(isTypingTarget(editable as unknown as EventTarget), true);
    assert.equal(isTypingTarget(button as unknown as EventTarget), false);
    assert.equal(isTypingTarget(div as unknown as EventTarget), false);
    assert.equal(isTypingTarget(null), false);
  });
});

test('trapTabKey wraps focus inside container and ignores hidden, inert, disabled, and non-Tab keys', () => {
  withFakeDom((dom) => {
    const container = dom.document.createElement('div');
    wireFocusableQuery(container);

    const first = dom.document.createElement('button');
    const disabled = dom.document.createElement('button');
    disabled.disabled = true;
    const hiddenWrap = dom.document.createElement('div');
    hiddenWrap.hidden = true;
    const hiddenBtn = dom.document.createElement('button');
    hiddenWrap.appendChild(hiddenBtn);
    const inertWrap = dom.document.createElement('div');
    inertWrap.inert = true;
    const inertBtn = dom.document.createElement('button');
    inertWrap.appendChild(inertBtn);
    const negTab = dom.document.createElement('button');
    negTab.tabIndex = -1;
    const last = dom.document.createElement('button');

    container.append(first, disabled, hiddenWrap, inertWrap, negTab, last);

    const outside = dom.document.createElement('button');
    outside.focus();

    // Tab from outside enters at first
    const enterFwd = keyEvent({ key: 'Tab' });
    assert.equal(trapTabKey(enterFwd.event as unknown as KeyboardEvent, container as unknown as HTMLElement), true);
    assert.equal(enterFwd.prevented, true);
    assert.equal(dom.document.activeElement, first);

    // Shift+Tab from first wraps to last
    const wrapBack = keyEvent({ key: 'Tab', shiftKey: true });
    assert.equal(trapTabKey(wrapBack.event as unknown as KeyboardEvent, container as unknown as HTMLElement), true);
    assert.equal(wrapBack.prevented, true);
    assert.equal(dom.document.activeElement, last);

    // Tab from last wraps to first
    const wrapFwd = keyEvent({ key: 'Tab' });
    assert.equal(trapTabKey(wrapFwd.event as unknown as KeyboardEvent, container as unknown as HTMLElement), true);
    assert.equal(wrapFwd.prevented, true);
    assert.equal(dom.document.activeElement, first);

    // Middle/non-boundary Tab is left to the browser
    const normalFwd = keyEvent({ key: 'Tab' });
    assert.equal(trapTabKey(normalFwd.event as unknown as KeyboardEvent, container as unknown as HTMLElement), false);
    assert.equal(normalFwd.prevented, false);

    // Non-Tab and modified Tab are ignored
    const nonTab = keyEvent({ key: 'Enter' });
    assert.equal(trapTabKey(nonTab.event as unknown as KeyboardEvent, container as unknown as HTMLElement), false);
    const ctrlTab = keyEvent({ key: 'Tab', ctrlKey: true });
    assert.equal(trapTabKey(ctrlTab.event as unknown as KeyboardEvent, container as unknown as HTMLElement), false);

    // Empty container still blocks escaping via Tab
    const empty = dom.document.createElement('div');
    wireFocusableQuery(empty);
    const emptyTab = keyEvent({ key: 'Tab' });
    assert.equal(trapTabKey(emptyTab.event as unknown as KeyboardEvent, empty as unknown as HTMLElement), true);
    assert.equal(emptyTab.prevented, true);
  });
});

test('Input lazily creates TouchControls on first touch event and syncs handedness and loadout', () => {
  withFakeDom((dom) => {
    const game = dom.document.createElement('div');
    const canvas = dom.document.createElement('canvas');
    const renderer = makeFakeRenderer(game, canvas);
    const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'chrono'] });
    const input = new Input(renderer as never, () => sim, () => {});

    // Coarse media query is false in fake DOM, so touch controls start unmounted
    assert.equal(input.touch, undefined);

    input.applySettings({
      keybinds: { ...DEFAULT_KEYBINDS },
      swapMousePowers: false,
      touchHandedness: 'left',
    });

    // First touch event lazily mounts TouchControls with pre-configured handedness and current loadout
    canvas.trigger('pointerdown', {
      pointerType: 'touch',
      isPrimary: true,
      pointerId: 1,
      clientX: 120,
      clientY: 200,
    });

    assert.ok(input.touch);
    const bar = game.children.find((child) => child.classList.contains('touch-controls'));
    assert.ok(bar);
    assert.equal(bar.classList.contains('left-handed'), true);
    const powersBar = bar.children.find((child) => child.classList.contains('touch-powers'));
    assert.ok(powersBar);
    assert.equal(powersBar.children.length, 2);
    assert.match(powersBar.children[0].textContent, /Cloud|Nimbus/i);
    assert.match(powersBar.children[1].textContent, /Chrono|Dome|Freeze/i);
  });
});

test('Input ignores shortcuts on typing targets, clears dragStart on lostpointercapture/blur, and honors shouldBlockInput for R', () => {
  withFakeDom((dom) => {
    const game = dom.document.createElement('div');
    const canvas = dom.document.createElement('canvas');
    const renderer = makeFakeRenderer(game, canvas);
    const sim = new Sim({ level: makeTestLevel() });
    let restarts = 0;
    const input = new Input(renderer as never, () => sim, () => {
      restarts += 1;
    });

    // Typing targets block restart / power hotkeys
    const select = dom.document.createElement('select');
    const editable = dom.document.createElement('div');
    editable.isContentEditable = true;
    const inputEl = dom.document.createElement('input');
    const textarea = dom.document.createElement('textarea');
    for (const target of [inputEl, textarea, select, editable]) {
      dom.dispatchWindow('keydown', { key: 'r', target });
    }
    assert.equal(restarts, 0);

    // shouldBlockInput blocks R (e.g. while RequisitionModal is open)
    input.shouldBlockInput = () => true;
    dom.dispatchWindow('keydown', { key: 'r', target: dom.document.body });
    assert.equal(restarts, 0);

    input.shouldBlockInput = undefined;
    dom.dispatchWindow('keydown', { key: 'r', target: dom.document.body });
    assert.equal(restarts, 1);

    // Mouse drag cleared on lostpointercapture
    canvas.trigger('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      pointerId: 7,
      clientX: 100,
      clientY: 150,
    });
    assert.deepEqual(input.dragStart, { x: 100, y: 150 });
    canvas.trigger('lostpointercapture', { pointerType: 'mouse', pointerId: 7 });
    assert.equal(input.dragStart, null);

    // Mouse drag cleared on window blur
    canvas.trigger('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      pointerId: 8,
      clientX: 200,
      clientY: 250,
    });
    assert.deepEqual(input.dragStart, { x: 200, y: 250 });
    dom.dispatchWindow('blur', {});
    assert.equal(input.dragStart, null);
  });
});

test('RequisitionModal does not hijack Enter on focused buttons and traps Tab inside dialog', async () => {
  const { RequisitionModal } = await import('../src/ui/requisition');
  withFakeDom((dom) => {
    const applied: Array<readonly string[]> = [];
    let closed = 0;
    const modal = new RequisitionModal(dom.document.body as unknown as HTMLElement, {
      onApply: (next) => applied.push(next),
      onClose: () => {
        closed += 1;
      },
    });
    const el = modal.el as unknown as FakeElement;
    wireFocusableQuery(el);

    modal.show('Desk A', ['gust', 'earth', 'boulder'], ['gust', 'earth', 'boulder', 'nimbus']);
    const buttons: FakeElement[] = [];
    walk(el, (node) => {
      if (node.tag === 'button') buttons.push(node);
    });
    const cancelBtn = buttons.find((b) => b.classList.contains('req-btn-secondary'))!;
    const applyBtn = buttons.find((b) => b.classList.contains('req-btn-primary'))!;
    const powerBtn = buttons.find((b) => b.dataset.power === 'nimbus')!;

    // Enter while focused on Cancel or power button does not confirm
    cancelBtn.focus();
    const onCancel = keyEvent({ key: 'Enter', code: 'Enter', target: cancelBtn });
    dom.dispatchWindow('keydown', onCancel.event);
    assert.equal(applied.length, 0);
    assert.equal(onCancel.prevented, false);

    powerBtn.focus();
    const onPower = keyEvent({ key: 'Enter', code: 'Enter', target: powerBtn });
    dom.dispatchWindow('keydown', onPower.event);
    assert.equal(applied.length, 0);
    assert.equal(onPower.prevented, false);

    // Tab from applyBtn (last enabled button) wraps back to first enabled power button
    applyBtn.focus();
    const wrapTab = keyEvent({ key: 'Tab', code: 'Tab', target: applyBtn });
    dom.dispatchWindow('keydown', wrapTab.event);
    assert.equal(wrapTab.prevented, true);
    assert.equal(dom.document.activeElement, buttons.find((b) => b.dataset.power === 'earth'));

    // Enter outside any button confirms the loadout
    const outsideEnter = keyEvent({ key: 'Enter', code: 'Enter', target: el });
    dom.dispatchWindow('keydown', outsideEnter.event);
    assert.equal(outsideEnter.prevented, true);
    assert.deepEqual(applied, [['gust', 'earth', 'boulder']]);
    assert.equal(modal.open, false);

    // Calling close() when already closed does not fire onClose again
    modal.close();
    assert.equal(closed, 0);

    modal.dispose();
  });
});

test('Pause skips shortcuts on select/contentEditable and traps Tab within the open dialog', async () => {
  const { Pause } = await import('../src/ui/pause');
  withFakeDom((dom) => {
    const sim = new Sim({ level: makeTestLevel() });
    const settings = new SettingsStore();
    const pause = new Pause(
      dom.document.body as unknown as HTMLElement,
      () => sim,
      settings,
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
    );

    const menu = dom.document.body.children.find((child) => child.classList.contains('pause-menu'))!;
    wireFocusableQuery(menu);

    // While running, <select> and contentEditable targets must not toggle pause
    const select = dom.document.createElement('select');
    const editable = dom.document.createElement('div');
    editable.isContentEditable = true;
    dom.dispatchWindow('keydown', { key: 'Escape', target: select });
    dom.dispatchWindow('keydown', { key: 'Escape', target: editable });
    assert.equal(pause.paused, false);

    // Open pause menu
    dom.dispatchWindow('keydown', { key: 'Escape', target: dom.document.body });
    assert.equal(pause.paused, true);

    const focusable = (menu.querySelectorAll as unknown as (s: string) => FakeElement[])(FOCUSABLE_SELECTOR)
      .filter((node) => {
        if (node.disabled || node.tabIndex < 0) return false;
        for (let cur: FakeElement | null = node; cur; cur = cur.parentNode) {
          if (cur.hidden || cur.inert) return false;
        }
        return true;
      });
    assert.ok(focusable.length >= 2);

    // Shift+Tab from first wraps to last
    focusable[0].focus();
    const wrapBack = keyEvent({ key: 'Tab', shiftKey: true, target: focusable[0] });
    dom.dispatchWindow('keydown', wrapBack.event);
    assert.equal(wrapBack.prevented, true);
    assert.equal(dom.document.activeElement, focusable[focusable.length - 1]);

    // Tab from last wraps to first
    const wrapFwd = keyEvent({ key: 'Tab', target: focusable[focusable.length - 1] });
    dom.dispatchWindow('keydown', wrapFwd.event);
    assert.equal(wrapFwd.prevented, true);
    assert.equal(dom.document.activeElement, focusable[0]);

    // When Case Archives (<dialog class="first-case">) is open, Pause must not hijack Tab or Escape
    const archives = dom.document.createElement('dialog');
    archives.classList.add('first-case');
    archives.setAttribute('open', '');
    const archiveBtn = dom.document.createElement('button');
    archives.appendChild(archiveBtn);
    dom.document.body.appendChild(archives);
    archiveBtn.focus();

    const archiveTab = keyEvent({ key: 'Tab', target: archiveBtn });
    dom.dispatchWindow('keydown', archiveTab.event);
    assert.equal(archiveTab.prevented, false);
    assert.equal(dom.document.activeElement, archiveBtn);

    const archiveEsc = keyEvent({ key: 'Escape', target: archiveBtn });
    dom.dispatchWindow('keydown', archiveEsc.event);
    assert.equal(archiveEsc.prevented, false);
    assert.equal(pause.paused, true);
  });
});

test('Input.reset(sim) preserves discounted effectiveCost and suspended state on TouchControls', () => {
  withFakeDom((dom) => {
    const game = dom.document.createElement('div');
    const canvas = dom.document.createElement('canvas');
    const renderer = makeFakeRenderer(game, canvas);
    const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'earth', 'boulder'] });
    sim.powers.costScale = 0;
    sim.powers.suspend('earth', 6000);
    const input = new Input(renderer as never, () => sim, () => {});

    // Mount TouchControls lazily on first touch
    canvas.trigger('pointerdown', {
      pointerType: 'touch',
      isPrimary: true,
      pointerId: 1,
      clientX: 100,
      clientY: 180,
    });
    assert.ok(input.touch);

    // Resetting must keep 0-cost and suspended state synced (not revert to raw base cost)
    input.reset(sim);
    const touchInternal = input.touch as unknown as {
      buttons: Map<string, FakeElement>;
      costNodes: Map<string, FakeElement>;
    };
    assert.equal(touchInternal.costNodes.get('earth')!.textContent, '0 Faith');
    assert.equal(touchInternal.buttons.get('earth')!.classList.contains('is-suspended'), true);
    assert.equal(touchInternal.buttons.get('earth')!.disabled, true);
  });
});

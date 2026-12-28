import assert from 'node:assert/strict';
import test from 'node:test';
import { FocusModeController } from '../src/app/focus-mode';
import { SharedAudioContext } from '../src/audio/context';
import {
  clampFocusModeSeconds,
  defaultSettings,
  FOCUS_MODE_DEFAULT_SECONDS,
  FOCUS_MODE_MAX_SECONDS,
  FOCUS_MODE_MIN_SECONDS,
  parseSettings,
} from '../src/ui/settings';
import { withFakeDom } from './fake-dom';

test('focus mode settings default to off with 60s and clamp custom values', () => {
  const defaults = defaultSettings();
  assert.equal(defaults.focusMode, false);
  assert.equal(defaults.focusModeSeconds, FOCUS_MODE_DEFAULT_SECONDS);

  assert.equal(clampFocusModeSeconds(3), FOCUS_MODE_MIN_SECONDS);
  assert.equal(clampFocusModeSeconds(99999), FOCUS_MODE_MAX_SECONDS);
  assert.equal(clampFocusModeSeconds(45.4), 45);
  assert.equal(clampFocusModeSeconds(Number.NaN), FOCUS_MODE_DEFAULT_SECONDS);

  const parsed = parseSettings(JSON.stringify({ focusMode: true, focusModeSeconds: 180 }));
  assert.equal(parsed.focusMode, true);
  assert.equal(parsed.focusModeSeconds, 180);

  const clamped = parseSettings(JSON.stringify({ focusMode: true, focusModeSeconds: 1 }));
  assert.equal(clamped.focusModeSeconds, FOCUS_MODE_MIN_SECONDS);
});

test('FocusModeController sleeps on idle, respects canEnter, ignores tiny pointer jitter, and wakes cleanly', () => {
  withFakeDom((dom) => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let entered = 0;
    let woken = 0;
    let allowEnter = true;

    const focus = new FocusModeController({
      container,
      canEnter: () => allowEnter,
      onEnter: () => { entered += 1; },
      onWake: () => { woken += 1; },
    });

    // Disabled by default: manual enter() is a no-op.
    assert.equal(focus.enter(), false);
    assert.equal(focus.isActive, false);

    // Enable with custom delay.
    focus.configure(true, 15);
    allowEnter = false;
    assert.equal(focus.enter(), false);
    assert.equal(entered, 0);

    // Seed initial pointer position, then enter Focus Mode.
    dom.dispatchWindow('pointermove', { clientX: 100, clientY: 100 });
    allowEnter = true;
    assert.equal(focus.enter(), true);
    assert.equal(focus.isActive, true);
    assert.equal(entered, 1);

    // Tiny pointer jitter (<14px) does not wake.
    dom.dispatchWindow('pointermove', { clientX: 104, clientY: 104 });
    assert.equal(focus.isActive, true);
    assert.equal(woken, 0);

    // Deliberate keydown wakes and consumes the wake event.
    let prevented = false;
    let stopped = false;
    dom.dispatchWindow('keydown', {
      key: ' ',
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
    });
    assert.equal(focus.isActive, false);
    assert.equal(woken, 1);
    assert.equal(prevented, true);
    assert.equal(stopped, true);

    // Disabling while asleep wakes immediately.
    assert.equal(focus.enter(), true);
    assert.equal(focus.isActive, true);
    focus.configure(false, 15);
    assert.equal(focus.isActive, false);
    assert.equal(woken, 2);

    focus.dispose();
  });
});

test('SharedAudioContext.setSleepHold suspends and blocks resume until released', async () => {
  let state: 'running' | 'suspended' = 'running';
  let suspendCalls = 0;
  let resumeCalls = 0;

  const fakeCtx = {
    get state() { return state; },
    destination: {},
    suspend: async () => { suspendCalls += 1; state = 'suspended'; },
    resume: async () => { resumeCalls += 1; state = 'running'; },
  } as unknown as AudioContext;

  const shared = new SharedAudioContext(() => fakeCtx);
  shared.ensure();

  shared.setSleepHold(true);
  assert.equal(suspendCalls, 1);
  assert.equal(state, 'suspended');

  // Resume is blocked while sleepHold is active.
  assert.equal(await shared.resume(), false);
  assert.equal(resumeCalls, 0);

  // Releasing sleepHold resumes audio.
  shared.setSleepHold(false);
  assert.equal(resumeCalls, 1);
  assert.equal(state, 'running');
});

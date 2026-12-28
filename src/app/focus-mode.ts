import { clampFocusModeSeconds, FOCUS_MODE_DEFAULT_SECONDS } from '../ui/settings';

const WAKE_MOVE_SLOP_PX = 14;

export interface FocusModeHooks {
  /** Container where the subtle Focus Mode sleep scrim is mounted. */
  container: HTMLElement;
  /** Return false while cutscenes, loading screens, or ceremonies should not be interrupted. */
  canEnter: () => boolean;
  /** Called right as Focus Mode activates (pause active climbs, suspend audio, halt RAF). */
  onEnter: () => void;
  /** Called when user input wakes Focus Mode (resume audio, restart RAF). */
  onWake: () => void;
}

/**
 * Low-resource AFK sleep controller.
 * After `timeoutSeconds` with no user input, halts rendering & audio and shows a subtle scrim.
 * Uses a single setTimeout with zero polling overhead while awake or asleep.
 */
export class FocusModeController {
  private enabled = false;
  private timeoutMs = FOCUS_MODE_DEFAULT_SECONDS * 1000;
  private active = false;
  private timer: number | undefined;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private sleepPointerX = 0;
  private sleepPointerY = 0;
  private hasPointerPos = false;
  private readonly overlay: HTMLElement;

  private readonly onPointerMove = (event: PointerEvent) => {
    const x = event.clientX;
    const y = event.clientY;
    if (this.active) {
      if (this.hasPointerPos && Math.hypot(x - this.sleepPointerX, y - this.sleepPointerY) < WAKE_MOVE_SLOP_PX) {
        return;
      }
      this.lastPointerX = x;
      this.lastPointerY = y;
      this.hasPointerPos = true;
      this.wake();
      return;
    }
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.hasPointerPos = true;
    this.resetTimer();
  };

  private readonly onDeliberateInput = (event: Event) => {
    if (this.active) {
      // Consume the wake gesture so clicking/pressing to wake doesn't trigger a button or power underneath.
      event.preventDefault();
      event.stopPropagation();
      this.wake();
      return;
    }
    this.resetTimer();
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.clearTimer();
      return;
    }
    if (!this.active) this.resetTimer();
  };

  constructor(private readonly hooks: FocusModeHooks) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'focus-mode-overlay';
    this.overlay.hidden = true;
    this.overlay.setAttribute('role', 'status');
    this.overlay.setAttribute('aria-live', 'polite');
    this.overlay.innerHTML =
      `<div class="focus-mode-pill">` +
      `<span class="focus-mode-dot" aria-hidden="true"></span>` +
      `<span><b>Focus mode</b> · sleeping to save resources · move or press any key to wake</span>` +
      `</div>`;
    hooks.container.appendChild(this.overlay);

    window.addEventListener('pointermove', this.onPointerMove, { capture: true, passive: true });
    window.addEventListener('pointerdown', this.onDeliberateInput, true);
    window.addEventListener('keydown', this.onDeliberateInput, true);
    window.addEventListener('wheel', this.onDeliberateInput, { capture: true, passive: false });
    window.addEventListener('touchstart', this.onDeliberateInput, { capture: true, passive: false });
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  get isActive(): boolean {
    return this.active;
  }

  /** Applies Focus Mode settings; disabling while asleep wakes immediately. */
  configure(enabled: boolean, seconds: number) {
    const nextMs = clampFocusModeSeconds(seconds) * 1000;
    const changed = this.enabled !== enabled || this.timeoutMs !== nextMs;
    this.enabled = enabled;
    this.timeoutMs = nextMs;
    if (!enabled) {
      this.clearTimer();
      if (this.active) this.wake();
      return;
    }
    if (changed && !this.active) this.resetTimer();
  }

  /** Resets the AFK countdown (call on non-DOM activity such as gamepad input). */
  notifyActivity() {
    if (this.active) {
      this.wake();
      return;
    }
    this.resetTimer();
  }

  /** Immediately enters Focus Mode (useful for testing or manual sleep). */
  enter(): boolean {
    if (this.active || !this.enabled) return false;
    if (document.hidden || !this.hooks.canEnter()) {
      this.resetTimer();
      return false;
    }
    this.clearTimer();
    this.active = true;
    this.sleepPointerX = this.lastPointerX;
    this.sleepPointerY = this.lastPointerY;
    this.overlay.hidden = false;
    this.hooks.onEnter();
    return true;
  }

  /** Wakes from Focus Mode and restarts the AFK countdown if still enabled. */
  wake() {
    if (!this.active) return;
    this.active = false;
    this.overlay.hidden = true;
    this.hooks.onWake();
    this.resetTimer();
  }

  dispose() {
    this.clearTimer();
    if (this.active) {
      this.active = false;
      this.overlay.hidden = true;
    }
    window.removeEventListener('pointermove', this.onPointerMove, true);
    window.removeEventListener('pointerdown', this.onDeliberateInput, true);
    window.removeEventListener('keydown', this.onDeliberateInput, true);
    window.removeEventListener('wheel', this.onDeliberateInput, true);
    window.removeEventListener('touchstart', this.onDeliberateInput, true);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.overlay.remove();
  }

  private resetTimer() {
    this.clearTimer();
    if (!this.enabled || this.active || document.hidden) return;
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.enter();
    }, this.timeoutMs);
  }

  private clearTimer() {
    if (this.timer !== undefined) {
      window.clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}

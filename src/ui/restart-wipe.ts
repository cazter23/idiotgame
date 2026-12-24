import './restart-wipe.css';

const COVER_MS = 170;
const HOLD_MS = 45;
const REVEAL_MS = 230;
const REDUCED_COVER_MS = 90;
const REDUCED_HOLD_MS = 20;
const REDUCED_REVEAL_MS = 120;

/** Calm warm-dusk fade with a brief peak-cover breath for restarting a climb. */
export class RestartWipe {
  private readonly el: HTMLElement;
  private seq = 0;
  private coverTimer: number | undefined;
  private holdTimer: number | undefined;
  private revealTimer: number | undefined;
  private isCovering = false;

  constructor(parent: HTMLElement, private readonly isReducedMotion: () => boolean) {
    this.el = document.createElement('div');
    this.el.className = 'restart-wipe';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  /** True while cover or hold is running (caller pauses sim ticks until onSwap fires). */
  get covering() {
    return this.isCovering;
  }

  /** Cover -> hold -> invoke onSwap() as reveal starts -> done. Re-entrant if called mid-wipe. */
  run(onSwap: () => void, onDone?: () => void) {
    const seq = ++this.seq;
    this.clearTimers();
    this.isCovering = true;
    const reduced = this.isReducedMotion();
    this.el.classList.remove('is-covering', 'is-holding', 'is-revealing', 'is-reduced');
    // Restart the CSS animation cleanly even when R is pressed again mid-wipe.
    void this.el.offsetWidth;
    this.el.classList.toggle('is-reduced', reduced);
    this.el.classList.add('is-covering');
    const coverMs = reduced ? REDUCED_COVER_MS : COVER_MS;
    const holdMs = reduced ? REDUCED_HOLD_MS : HOLD_MS;
    const revealMs = reduced ? REDUCED_REVEAL_MS : REVEAL_MS;

    this.coverTimer = window.setTimeout(() => {
      this.coverTimer = undefined;
      if (seq !== this.seq) return;
      this.el.classList.remove('is-covering');
      this.el.classList.add('is-holding');

      this.holdTimer = window.setTimeout(() => {
        this.holdTimer = undefined;
        if (seq !== this.seq) return;
        this.isCovering = false;
        this.el.classList.remove('is-holding');
        this.el.classList.add('is-revealing');
        try {
          onSwap();
        } catch (err) {
          this.cancel();
          throw err;
        }
        if (seq !== this.seq) return;
        this.revealTimer = window.setTimeout(() => {
          this.revealTimer = undefined;
          if (seq !== this.seq) return;
          this.el.classList.remove('is-revealing', 'is-reduced');
          onDone?.();
        }, revealMs);
      }, holdMs);
    }, coverMs);
  }

  /** Cancel any active wipe immediately (used when switching to Title or loading another mountain). */
  cancel() {
    this.seq++;
    this.clearTimers();
    this.isCovering = false;
    this.el.classList.remove('is-covering', 'is-holding', 'is-revealing', 'is-reduced');
  }

  private clearTimers() {
    if (this.coverTimer !== undefined) {
      window.clearTimeout(this.coverTimer);
      this.coverTimer = undefined;
    }
    if (this.holdTimer !== undefined) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = undefined;
    }
    if (this.revealTimer !== undefined) {
      window.clearTimeout(this.revealTimer);
      this.revealTimer = undefined;
    }
  }
}

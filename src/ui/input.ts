import type { Renderer, AimPreview } from '../render/renderer';
import type { Sim } from '../sim/sim';

/**
 * Mouse/keyboard -> god powers.
 *   Left-drag  : gust of wind (drag length = strength)
 *   Right-click / Q : raise earth up to the cursor
 *   Middle-click / F / Space : drop a boulder at the cursor
 *   R : restart
 */
export class Input implements AimPreview {
  dragStart: { x: number; y: number } | null = null;
  dragNow = { x: 0, y: 0 };
  /** Latest client-space cursor position on the canvas (null before hover or after leave). */
  cursorClient: { x: number; y: number } | null = null;
  private pointer = { clientX: 0, clientY: 0 };
  private hasPointer = false;

  constructor(
    private renderer: Renderer,
    private getSim: () => Sim,
    private onRestart: () => void,
  ) {
    const el = renderer.canvas;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      this.trackPointer(e);
      const w = this.world();
      if (e.button === 2) this.getSim().powers.raiseEarth(w.x, w.y);
      else if (e.button === 1) {
        e.preventDefault();
        this.getSim().powers.dropBoulder(w.x);
      } else if (e.button === 0) {
        this.dragStart = w;
        this.dragNow = w;
        el.setPointerCapture(e.pointerId);
      }
    });
    el.addEventListener('pointermove', (e) => {
      this.trackPointer(e);
      if (this.dragStart) this.dragNow = this.world();
    });
    el.addEventListener('pointerleave', () => {
      if (!this.dragStart) this.cursorClient = null;
    });
    const release = (e: PointerEvent) => {
      if (!this.dragStart || e.button !== 0) return;
      this.trackPointer(e);
      const end = this.world();
      this.getSim().powers.gust(this.dragStart.x, this.dragStart.y, end.x, end.y);
      this.dragStart = null;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', () => (this.dragStart = null));

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // Typing in a text box (the tuning panel) shouldn't drop boulders.
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'r') {
        this.onRestart();
        return;
      }
      if (k === 'f' || k === ' ') {
        e.preventDefault();
        const w = this.aimWorld();
        this.getSim().powers.dropBoulder(w.x);
      } else if (k === 'q') {
        const w = this.aimWorld();
        this.getSim().powers.raiseEarth(w.x, w.y);
      }
    });
  }

  /** Clear any in-progress gust drag (e.g. when pressing R to restart). */
  reset() {
    this.dragStart = null;
  }

  private trackPointer(e: PointerEvent) {
    this.pointer = { clientX: e.clientX, clientY: e.clientY };
    this.cursorClient = { x: e.clientX, y: e.clientY };
    this.hasPointer = true;
  }

  private world() {
    return this.renderer.screenToWorld(this.pointer.clientX, this.pointer.clientY);
  }

  /** Aim at the mouse cursor if moved; otherwise default just ahead of Gary instead of screen (0, 0). */
  private aimWorld() {
    if (this.hasPointer) return this.world();
    const g = this.getSim().gary;
    return { x: g.x + 80 * g.facing, y: g.y - 60 };
  }
}

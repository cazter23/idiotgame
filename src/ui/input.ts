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
  private pointer = { clientX: 0, clientY: 0 };

  constructor(
    private renderer: Renderer,
    private getSim: () => Sim,
    private onRestart: () => void,
  ) {
    const el = renderer.canvas;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      this.pointer = { clientX: e.clientX, clientY: e.clientY };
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
      this.pointer = { clientX: e.clientX, clientY: e.clientY };
      if (this.dragStart) this.dragNow = this.world();
    });
    const release = (e: PointerEvent) => {
      if (!this.dragStart || e.button !== 0) return;
      this.pointer = { clientX: e.clientX, clientY: e.clientY };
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
      const w = this.world();
      if (k === 'f' || k === ' ') {
        e.preventDefault();
        this.getSim().powers.dropBoulder(w.x);
      } else if (k === 'q') this.getSim().powers.raiseEarth(w.x, w.y);
      else if (k === 'r') this.onRestart();
    });
  }

  private world() {
    return this.renderer.screenToWorld(this.pointer.clientX, this.pointer.clientY);
  }
}

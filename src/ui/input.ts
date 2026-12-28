import type { Renderer, AimPreview } from '../render/renderer';
import type { Sim } from '../sim/sim';
import { isTypingTarget } from './menu-nav';
import { loadoutDragPower, loadoutSpotPowers } from './power-meta';
import { DEFAULT_KEYBINDS, type Keybinds, type TouchHandedness } from './settings';
import { TouchControls, type SpotPower } from './touch-controls';

// Allow a little thumb movement while tapping a target, in client pixels.
const TAP_SLOP = 14;

interface TouchGesture {
  id: number;
  x: number;
  y: number;
  power: SpotPower | null;
  target: { x: number; y: number };
  moved: boolean;
}

/**
 * Mouse, keyboard and touch controls for the god powers.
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
  private _touch?: TouchControls;
  private touchGesture?: TouchGesture;
  private keybinds: Keybinds = { ...DEFAULT_KEYBINDS };
  private swapMousePowers = false;
  private touchHandedness: TouchHandedness = 'right';
  /** While the game is paused, powers don't fire (R still restarts). */
  paused = false;
  /** Optional boundary guard preventing held inputs from closing films from bleeding into gameplay. */
  shouldBlockInput?: (event: KeyboardEvent | PointerEvent) => boolean;
  /** Optional callback fired on pointer/keyboard input so gamepad prompts switch back cleanly. */
  onKeyboardOrMouse?: () => void;

  get touch(): TouchControls | undefined {
    return this._touch;
  }

  constructor(
    private renderer: Renderer,
    private getSim: () => Sim,
    private onRestart: () => void,
  ) {
    const el = renderer.canvas;
    if (matchMedia('(pointer: coarse)').matches) {
      this.ensureTouch(false);
    }
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') this.onKeyboardOrMouse?.();
      if (this.paused || this.shouldBlockInput?.(e)) return;
      if (e.pointerType === 'touch') {
        this.touchDown(e);
        return;
      }
      if (this.touchGesture) return;
      this.trackPointer(e);
      const w = this.world();
      const sim = this.getSim();
      const primaryButton = this.swapMousePowers ? 1 : 2;
      const secondaryButton = this.swapMousePowers ? 2 : 1;
      const spots = loadoutSpotPowers(sim.loadout);
      if (e.button === primaryButton && spots[0]) {
        if (e.button === 1) e.preventDefault();
        sim.powers.cast(spots[0].kind, { kind: 'spot', x: w.x, y: w.y });
      } else if (e.button === secondaryButton && spots[1]) {
        if (e.button === 1) e.preventDefault();
        sim.powers.cast(spots[1].kind, { kind: 'spot', x: w.x, y: w.y });
      } else if (e.button === 0 && loadoutDragPower(sim.loadout)) {
        this.dragStart = w;
        this.dragNow = w;
        el.setPointerCapture(e.pointerId);
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') this.onKeyboardOrMouse?.();
      if (e.pointerType === 'touch') {
        this.touchMove(e);
        return;
      }
      if (this.touchGesture) return;
      this.trackPointer(e);
      if (this.dragStart) this.dragNow = this.world();
    });
    el.addEventListener('pointerleave', () => {
      if (!this.dragStart) this.cursorClient = null;
    });
    const release = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touchUp(e);
        return;
      }
      if (this.touchGesture) return;
      if (!this.dragStart || e.button !== 0) return;
      this.trackPointer(e);
      const end = this.world();
      const sim = this.getSim();
      const dragPower = loadoutDragPower(sim.loadout);
      if (dragPower) {
        sim.powers.cast(dragPower.kind, {
          kind: 'drag',
          x0: this.dragStart.x,
          y0: this.dragStart.y,
          x1: end.x,
          y1: end.y,
        });
      }
      this.dragStart = null;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'touch') this.cancelTouch(e);
      else if (!this.touchGesture) this.dragStart = null;
    });
    el.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === this.touchGesture?.id) this.clearTouchGesture();
      else if (!this.touchGesture) this.dragStart = null;
    });
    window.addEventListener('blur', () => this.clearTouchGesture());

    window.addEventListener('keydown', (e) => {
      if (e.isTrusted) this.onKeyboardOrMouse?.();
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.shouldBlockInput?.(e)) return;
      // Typing in a text box or select control shouldn't drop boulders.
      if (isTypingTarget(e.target)) return;
      const k = e.key === ' ' ? ' ' : e.key.toLowerCase();
      const sim = this.getSim();
      if (
        !this.paused &&
        sim.mode === 'sprint' &&
        sim.modifiers.ironGary &&
        !sim.gary.alive &&
        (k === this.keybinds.restart || k === ' ')
      ) {
        e.preventDefault();
        this.onRestart();
        return;
      }
      if (k === this.keybinds.restart) {
        this.onRestart();
        return;
      }
      if (this.paused) return;
      const spaceAlt = k === ' ' && this.keybinds.boulder === 'f' &&
        !Object.values(this.keybinds).includes(' ');
      if (k === this.keybinds.boulder || spaceAlt) {
        const spots = loadoutSpotPowers(sim.loadout);
        if (!spots[1]) return;
        e.preventDefault();
        const w = this.aimWorld();
        sim.powers.cast(spots[1].kind, { kind: 'spot', x: w.x, y: w.y });
      } else if (k === this.keybinds.earth) {
        const spots = loadoutSpotPowers(sim.loadout);
        if (!spots[0]) return;
        if (k === ' ') e.preventDefault();
        const w = this.aimWorld();
        sim.powers.cast(spots[0].kind, { kind: 'spot', x: w.x, y: w.y });
      }
    });
  }

  applySettings(opts: { keybinds: Keybinds; swapMousePowers: boolean; touchHandedness: TouchHandedness }) {
    this.keybinds = { ...opts.keybinds };
    this.swapMousePowers = opts.swapMousePowers;
    this.touchHandedness = opts.touchHandedness;
    this._touch?.setHandedness(opts.touchHandedness);
  }

  /** Clear any in-progress aim when restarting or rotating the game, and sync the touch loadout. */
  reset(sim?: Sim) {
    this.clearTouchGesture();
    if (sim) {
      this._touch?.setLoadout(sim.loadout);
      this._touch?.update(sim.powers);
    }
    this._touch?.setPower(null);
  }

  private ensureTouch(syncSim = true): TouchControls | undefined {
    if (this._touch) return this._touch;
    const game = this.renderer.canvas.parentElement;
    if (!game) return undefined;
    const touch = new TouchControls(game, this.onRestart);
    touch.setHandedness(this.touchHandedness);
    if (syncSim) {
      const sim = this.getSim();
      touch.setLoadout(sim.loadout);
      touch.update(sim.powers);
    }
    this._touch = touch;
    game.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' && !event.isPrimary && this.touchGesture) this.clearTouchGesture();
    }, true);
    matchMedia('(orientation: portrait)').addEventListener('change', () => this.reset());
    return touch;
  }

  private touchDown(event: PointerEvent) {
    if (!event.isPrimary || this.touchGesture || this.dragStart) return;
    // Lazily mount touch controls on first touch so 2-in-1 laptops and hybrid tablets work seamlessly.
    const touch = this.ensureTouch(true);
    if (!touch) return;
    const power = touch.power;
    const target = this.renderer.screenToWorld(event.clientX, event.clientY);
    this.touchGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, power, target, moved: false };
    this.cursorClient = null;
    this.renderer.canvas.setPointerCapture(event.pointerId);
    if (power) {
      touch.aimAt(event);
    } else if (loadoutDragPower(this.getSim().loadout)) {
      this.dragStart = target;
      this.dragNow = this.dragStart;
    }
  }

  private touchMove(event: PointerEvent) {
    const gesture = this.touchGesture;
    if (!gesture || event.pointerId !== gesture.id) return;
    if (gesture.power) {
      gesture.moved ||= this.tapMoved(event, gesture);
    } else if (this.dragStart) {
      this.dragNow = this.renderer.screenToWorld(event.clientX, event.clientY);
    }
  }

  private touchUp(event: PointerEvent) {
    const gesture = this.touchGesture;
    const touch = this.touch;
    if (!gesture || event.pointerId !== gesture.id || !touch) return;
    const start = this.dragStart;
    this.cancelTouch(event);

    const sim = this.getSim();
    const powers = sim.powers;
    if (gesture.power) {
      touch.update(powers);
      if (gesture.moved || this.tapMoved(event, gesture) || gesture.power !== touch.power) return;
      // Use the point under the finger at contact, before the following camera can drift.
      const { x, y } = gesture.target;
      powers.cast(gesture.power, { kind: 'spot', x, y });
      touch.setPower(null);
    } else if (start && (event.clientX !== gesture.x || event.clientY !== gesture.y)) {
      const end = this.renderer.screenToWorld(event.clientX, event.clientY);
      const dragPower = loadoutDragPower(sim.loadout);
      if (dragPower) {
        powers.cast(dragPower.kind, { kind: 'drag', x0: start.x, y0: start.y, x1: end.x, y1: end.y });
      }
    }
  }

  private tapMoved(event: PointerEvent, gesture: TouchGesture) {
    return Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > TAP_SLOP;
  }

  private cancelTouch(event: PointerEvent) {
    if (event.pointerId === this.touchGesture?.id) this.clearTouchGesture();
  }

  private clearTouchGesture() {
    this.touchGesture = undefined;
    this.dragStart = null;
    this.touch?.aimAt();
  }

  /** Updates the virtual cursor from a connected gamepad so the 3D reticle tracks smoothly. */
  setGamepadCursor(clientX: number, clientY: number) {
    this.pointer = { clientX, clientY };
    this.cursorClient = { x: clientX, y: clientY };
    this.hasPointer = true;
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

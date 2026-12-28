import type { Renderer, AimPreview } from '../render/renderer';
import type { PlayerSlot } from '../sim/coop';
import { playerCanUsePower } from '../sim/coop';
import type { Sim } from '../sim/sim';
import { isTypingTarget } from './menu-nav';
import {
  COOP_CURSOR_PX_PER_SEC,
  resolveCoopInputMapping,
  type CoopInputConfig,
} from './coop-input';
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

interface Point {
  x: number;
  y: number;
}

/**
 * Mouse, keyboard and touch controls for the god powers.
 *   Left-drag  : gust of wind (drag length = strength)
 *   Right-click / Q : raise earth up to the cursor
 *   Middle-click / F / Space : drop a boulder at the cursor
 *   R : restart
 *
 * In local Co-Op, P1 (Gold) uses the primary channel and P2 (Sky-Blue) the secondary
 * channel. Shared Keyboard gives P2 an arrow-key virtual reticle with Enter / Right Shift
 * spot casts and hold-/ (or Numpad 0) + Arrows for Gust.
 */
export class Input implements AimPreview {
  dragStart: Point | null = null;
  dragNow: Point = { x: 0, y: 0 };
  /** Latest client-space cursor position on the canvas (null before hover or after leave). */
  cursorClient: Point | null = null;
  /** Stable secondary P2 preview object (updated in place — zero per-frame allocation). */
  readonly p2: { dragStart: Point | null; dragNow: Point; cursorClient: Point | null } = {
    dragStart: null,
    dragNow: { x: 0, y: 0 },
    cursorClient: null,
  };
  private pointer = { clientX: 0, clientY: 0 };
  private hasPointer = false;
  private _touch?: TouchControls;
  private touchGesture?: TouchGesture;
  private activePointerDrag: { actor: PlayerSlot; start: Point; pointerId: number } | null = null;
  private keybinds: Keybinds = { ...DEFAULT_KEYBINDS };
  private swapMousePowers = false;
  private touchHandedness: TouchHandedness = 'right';
  private coopInput: CoopInputConfig | null = null;
  private coopCursor: Point | null = null;
  private coopArrowKeys = new Set<string>();
  private coopGustHeld = false;
  private coopGustStart: Point | null = null;
  /** While the game is paused, powers don't fire (R still restarts). */
  paused = false;
  /** Optional boundary guard preventing held inputs from closing films from bleeding into gameplay. */
  shouldBlockInput?: (event: KeyboardEvent | PointerEvent) => boolean;
  /** Optional callback fired on pointer/keyboard input so gamepad prompts switch back cleanly. */
  onKeyboardOrMouse?: () => void;

  get touch(): TouchControls | undefined {
    return this._touch;
  }

  get coopActive(): boolean {
    const sim = this.getSim();
    return Boolean(sim.coop || sim.auditorShift);
  }

  get p1Color(): number | undefined {
    const sim = this.getSim();
    if (sim.auditorShift) return sim.auditorShift.auditorActor === 1 ? 0xff4d4d : 0xffd447;
    return sim.coop ? 0xffd447 : undefined;
  }

  get p2Color(): number | undefined {
    const sim = this.getSim();
    if (sim.auditorShift) return sim.auditorShift.auditorActor === 2 ? 0xff4d4d : 0xffd447;
    return sim.coop ? 0x5cc8ff : undefined;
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
      const actor = this.pointerActor();
      if (actor === null) return;
      const w = this.world();
      const sim = this.getSim();
      const primaryButton = this.swapMousePowers ? 1 : 2;
      const secondaryButton = this.swapMousePowers ? 2 : 1;
      if (e.button === primaryButton) {
        if (e.button === 1) e.preventDefault();
        this.castSpot(sim, 0, w.x, w.y, actor);
      } else if (e.button === secondaryButton) {
        if (e.button === 1) e.preventDefault();
        this.castSpot(sim, 1, w.x, w.y, actor);
      } else if (e.button === 0) {
        if (this.canActorDrag(sim, actor)) {
          this.activePointerDrag = { actor, start: w, pointerId: e.pointerId };
          this.setActorDrag(actor, w, w);
          el.setPointerCapture(e.pointerId);
        }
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
      const drag = this.activePointerDrag;
      if (drag) this.setActorDrag(drag.actor, drag.start, this.world());
    });
    el.addEventListener('pointerleave', () => {
      if (this.activePointerDrag) return;
      const actor = this.pointerActor();
      if (actor === 1) this.cursorClient = null;
      else if (actor === 2) this.p2.cursorClient = null;
    });
    const release = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touchUp(e);
        return;
      }
      if (this.touchGesture) return;
      const drag = this.activePointerDrag;
      if (!drag || e.button !== 0) return;
      this.trackPointer(e);
      const end = this.world();
      const sim = this.getSim();
      this.castDrag(sim, drag.start.x, drag.start.y, end.x, end.y, drag.actor);
      this.activePointerDrag = null;
      this.clearActorDrag(drag.actor);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'touch') this.cancelTouch(e);
      else if (!this.touchGesture) {
        if (this.activePointerDrag) this.clearActorDrag(this.activePointerDrag.actor);
        this.activePointerDrag = null;
      }
    });
    el.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === this.touchGesture?.id) this.clearTouchGesture();
      else if (!this.touchGesture) {
        const actor = this.activePointerDrag?.actor;
        if (actor) this.clearActorDrag(actor);
        this.activePointerDrag = null;
        this.dragStart = null;
        this.p2.dragStart = null;
      }
    });
    window.addEventListener('blur', () => {
      this.clearTouchGesture();
      this.clearCoopKeyboardState();
    });

    // Capture-phase listener keeps Shared Keyboard P2 keys from reaching pause/typing shortcuts.
    window.addEventListener('keydown', (e) => {
      if (this.paused || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.shouldBlockInput?.(e) || isTypingTarget(e.target)) return;
      if (this.handleCoopKeyboardDown(e)) {
        if (e.isTrusted) this.onKeyboardOrMouse?.();
        return;
      }
      // Even without a Shared Keyboard cursor, Co-Op controls must not leak into pause/finale shortcuts.
      if (this.coopActive && isCoopControlKey(e)) this.consumeKey(e);
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.isTrusted) this.onKeyboardOrMouse?.();
      if (this.shouldBlockInput?.(e)) return;
      // Typing in a text box or select control shouldn't drop boulders.
      if (isTypingTarget(e.target)) return;
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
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
      const actor = this.pointerActor();
      if (actor === null) return;
      const spaceAlt = k === ' ' && this.keybinds.boulder === 'f' &&
        !Object.values(this.keybinds).includes(' ');
      if (k === this.keybinds.boulder || spaceAlt) {
        e.preventDefault();
        const w = this.aimWorld(actor);
        this.castSpot(sim, 1, w.x, w.y, actor);
      } else if (k === this.keybinds.earth) {
        if (k === ' ') e.preventDefault();
        const w = this.aimWorld(actor);
        this.castSpot(sim, 0, w.x, w.y, actor);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (this.paused) {
        // Always release held Co-Op keys so unpausing never leaves the P2 reticle stuck drifting.
        this.coopArrowKeys.delete(e.key);
        if (this.coopGustHeld) this.clearCoopKeyboardState();
        return;
      }
      this.handleCoopKeyboardUp(e);
    }, true);
  }

  applySettings(opts: { keybinds: Keybinds; swapMousePowers: boolean; touchHandedness: TouchHandedness }) {
    this.keybinds = { ...opts.keybinds };
    this.swapMousePowers = opts.swapMousePowers;
    this.touchHandedness = opts.touchHandedness;
    this._touch?.setHandedness(opts.touchHandedness);
  }

  /** Update the active 2P input pairing (null for solo climbs). */
  setCoopInput(config: CoopInputConfig | null) {
    const prev = this.coopInput;
    this.coopInput = config ? { ...config, swapDevices: Boolean(config.swapDevices) } : null;
    if (
      prev?.mode !== this.coopInput?.mode ||
      Boolean(prev?.swapDevices) !== Boolean(this.coopInput?.swapDevices) ||
      !this.coopInput
    ) {
      this.clearCoopKeyboardState();
      this.coopCursor = null;
      this.clearActorDrag(1);
      this.clearActorDrag(2);
      this.activePointerDrag = null;
      if (!this.coopInput) this.p2.cursorClient = null;
    }
  }

  /** Clear any in-progress aim when restarting or rotating the game, and sync the touch loadout. */
  reset(sim?: Sim) {
    this.clearTouchGesture();
    this.activePointerDrag = null;
    this.clearActorDrag(1);
    this.clearActorDrag(2);
    this.clearCoopKeyboardState();
    if (sim) {
      this._touch?.setLoadout(sim.loadout);
      this._touch?.update(sim.powers);
    }
    this._touch?.setPower(null);
  }

  /** Advance the shared-keyboard P2 virtual cursor and live Gust drag preview. */
  update(dt: number) {
    if (!this.coopActive || this.paused) return;
    const mapping = resolveCoopInputMapping(this.coopInput);
    const actor = mapping.keyboardCursorActor;
    if (actor === null) return;
    const sim = this.getSim();
    const rect = this.canvasRect();
    if (!this.coopCursor) {
      this.coopCursor = this.initialCoopCursor(rect);
      this.setActorCursor(actor, this.coopCursor.x, this.coopCursor.y);
    }
    let dx = 0;
    let dy = 0;
    if (this.coopArrowKeys.has('ArrowLeft')) dx -= 1;
    if (this.coopArrowKeys.has('ArrowRight')) dx += 1;
    if (this.coopArrowKeys.has('ArrowUp')) dy -= 1;
    if (this.coopArrowKeys.has('ArrowDown')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy) || 1;
      const step = COOP_CURSOR_PX_PER_SEC * Math.max(0, dt);
      this.coopCursor.x = clamp(this.coopCursor.x + (dx / len) * step, rect.left + 8, rect.right - 8);
      this.coopCursor.y = clamp(this.coopCursor.y + (dy / len) * step, rect.top + 8, rect.bottom - 8);
      this.setActorCursor(actor, this.coopCursor.x, this.coopCursor.y);
    }
    if (this.coopGustHeld && this.coopGustStart) {
      const nowWorld = this.renderer.screenToWorld(this.coopCursor.x, this.coopCursor.y);
      this.setActorDrag(actor, this.coopGustStart, nowWorld);
    }
    // Keep the compiler honest about sim/reference while allowing future per-sim cursor tuning.
    void sim;
  }

  /** Alias kept for callers/tests that describe the per-frame step as a Co-Op update. */
  updateCoop(dt: number) {
    this.update(dt);
  }

  private handleCoopKeyboardDown(e: KeyboardEvent): boolean {
    const sim = this.getSim();
    if (!sim.coop && !sim.auditorShift) return false;
    const mapping = resolveCoopInputMapping(this.coopInput);
    const actor = mapping.keyboardCursorActor;
    if (actor === null) return false;
    const isArrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown';
    const isGustKey = e.key === '/' || e.code === 'Slash' || e.code === 'Numpad0' || (e.key === '0' && (e.location === 3 || e.code === 'Numpad0'));
    const isEnter = e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';
    const isShiftRight = e.code === 'ShiftRight' || e.key === 'ShiftRight' || (e.key === 'Shift' && e.location === 2);
    if (!isArrow && !isGustKey && !isEnter && !isShiftRight) return false;
    this.consumeKey(e);
    if (e.repeat) return true;
    this.ensureCoopCursor();
    if (isArrow) {
      this.coopArrowKeys.add(e.key);
      return true;
    }
    const cursor = this.coopCursor!;
    const world = this.renderer.screenToWorld(cursor.x, cursor.y);
    if (isEnter) {
      this.castSpot(sim, 0, world.x, world.y, actor);
      return true;
    }
    if (isShiftRight) {
      this.castSpot(sim, 1, world.x, world.y, actor);
      return true;
    }
    if (isGustKey && this.canActorDrag(sim, actor)) {
      this.coopGustHeld = true;
      this.coopGustStart = world;
      this.setActorDrag(actor, world, world);
    }
    return true;
  }

  private handleCoopKeyboardUp(e: KeyboardEvent): boolean {
    const sim = this.getSim();
    if (!sim.coop && !sim.auditorShift) return false;
    const mapping = resolveCoopInputMapping(this.coopInput);
    const actor = mapping.keyboardCursorActor;
    if (actor === null) return false;
    const isArrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown';
    const isGustKey = e.key === '/' || e.code === 'Slash' || e.code === 'Numpad0' || (e.key === '0' && (e.location === 3 || e.code === 'Numpad0'));
    if (isArrow) {
      this.coopArrowKeys.delete(e.key);
      this.consumeKey(e);
      return true;
    }
    if (isGustKey && this.coopGustHeld) {
      this.consumeKey(e);
      const start = this.coopGustStart;
      this.coopGustHeld = false;
      this.coopGustStart = null;
      this.clearActorDrag(actor);
      if (!start) return true;
      const cursor = this.ensureCoopCursor();
      const end = this.renderer.screenToWorld(cursor.x, cursor.y);
      this.castDrag(sim, start.x, start.y, end.x, end.y, actor);
      return true;
    }
    return false;
  }

  private canActorDrag(sim: Sim, actor: PlayerSlot): boolean {
    if (sim.auditorShift && actor === sim.auditorShift.auditorActor) return true;
    const dragPower = loadoutDragPower(sim.loadout);
    return Boolean(dragPower && playerCanUsePower(sim.coop, actor, dragPower.kind));
  }

  private castSpot(sim: Sim, slotIndex: 0 | 1, x: number, y: number, actor: PlayerSlot): void {
    if (sim.auditorShift && actor === sim.auditorShift.auditorActor) {
      sim.castAuditor(slotIndex === 0 ? 'lure' : 'form27b', { kind: 'spot', x, y }, actor);
      return;
    }
    const spots = loadoutSpotPowers(sim.loadout);
    if (spots[slotIndex]) sim.powers.cast(spots[slotIndex].kind, { kind: 'spot', x, y }, actor);
  }

  private castDrag(sim: Sim, x0: number, y0: number, x1: number, y1: number, actor: PlayerSlot): void {
    if (sim.auditorShift && actor === sim.auditorShift.auditorActor) {
      sim.castAuditor('crosswind', { kind: 'drag', x0, y0, x1, y1 }, actor);
      return;
    }
    const dragPower = loadoutDragPower(sim.loadout);
    if (dragPower) {
      sim.powers.cast(dragPower.kind, { kind: 'drag', x0, y0, x1, y1 }, actor);
    }
  }

  private clearCoopKeyboardState() {
    this.coopArrowKeys.clear();
    if (this.coopGustHeld) {
      const mapping = resolveCoopInputMapping(this.coopInput);
      if (mapping.keyboardCursorActor !== null) this.clearActorDrag(mapping.keyboardCursorActor);
    }
    this.coopGustHeld = false;
    this.coopGustStart = null;
  }

  private ensureCoopCursor(): Point {
    if (!this.coopCursor) {
      const rect = this.canvasRect();
      this.coopCursor = this.initialCoopCursor(rect);
    }
    return this.coopCursor;
  }

  private canvasRect() {
    const el = this.renderer.canvas;
    const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    const left = rect?.left ?? 0;
    const top = rect?.top ?? 0;
    const width = rect?.width && rect.width > 1 ? rect.width : 960;
    const height = rect?.height && rect.height > 1 ? rect.height : 540;
    return { left, top, right: left + width, bottom: top + height };
  }

  private initialCoopCursor(rect: { left: number; top: number; right: number; bottom: number }): Point {
    try {
      const sim = this.getSim();
      if (sim?.gary && typeof this.renderer.worldToScreen === 'function') {
        const screen = this.renderer.worldToScreen(sim.gary.x, sim.gary.y - 36);
        if (Number.isFinite(screen.x) && Number.isFinite(screen.y)) {
          return {
            x: clamp(screen.x, rect.left + 8, rect.right - 8),
            y: clamp(screen.y, rect.top + 8, rect.bottom - 8),
          };
        }
      }
    } catch {
      // Fall through to canvas center for lightweight test renderers.
    }
    return {
      x: (rect.left + rect.right) / 2,
      y: (rect.top + rect.bottom) / 2,
    };
  }

  private consumeKey(e: KeyboardEvent) {
    e.preventDefault();
    e.stopPropagation?.();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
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
    if (!event.isPrimary || this.touchGesture || this.activePointerDrag) return;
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
      const actor = this.pointerActor() ?? 1;
      this.activePointerDrag = { actor, start: target, pointerId: event.pointerId };
      this.setActorDrag(actor, target, target);
    }
  }

  private touchMove(event: PointerEvent) {
    const gesture = this.touchGesture;
    if (!gesture || event.pointerId !== gesture.id) return;
    if (gesture.power) {
      gesture.moved ||= this.tapMoved(event, gesture);
    } else if (this.activePointerDrag) {
      const drag = this.activePointerDrag;
      this.setActorDrag(drag.actor, drag.start, this.renderer.screenToWorld(event.clientX, event.clientY));
    }
  }

  private touchUp(event: PointerEvent) {
    const gesture = this.touchGesture;
    const touch = this.touch;
    if (!gesture || event.pointerId !== gesture.id || !touch) return;
    const drag = this.activePointerDrag;
    this.cancelTouch(event);

    const sim = this.getSim();
    const powers = sim.powers;
    if (gesture.power) {
      touch.update(powers);
      if (gesture.moved || this.tapMoved(event, gesture) || gesture.power !== touch.power) return;
      // Use the point under the finger at contact, before the following camera can drift.
      const { x, y } = gesture.target;
      powers.cast(gesture.power, { kind: 'spot', x, y }, this.pointerActor() ?? 1);
      touch.setPower(null);
    } else if (drag && (event.clientX !== gesture.x || event.clientY !== gesture.y)) {
      const end = this.renderer.screenToWorld(event.clientX, event.clientY);
      const dragPower = loadoutDragPower(sim.loadout);
      if (dragPower) {
        powers.cast(dragPower.kind, { kind: 'drag', x0: drag.start.x, y0: drag.start.y, x1: end.x, y1: end.y }, drag.actor);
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
    if (this.activePointerDrag && this.touchGesture) {
      // Pointer drag may belong to touch or mouse; clear safely by channel.
      this.clearActorDrag(this.activePointerDrag.actor);
      this.activePointerDrag = null;
    }
    this.touchGesture = undefined;
    this.dragStart = null;
    this.p2.dragStart = null;
    this.touch?.aimAt();
  }

  /** Updates the virtual cursor from a connected gamepad so the 3D reticle tracks smoothly (solo/P1). */
  setGamepadCursor(clientX: number, clientY: number) {
    if (this.pointerActor() !== 2) {
      this.pointer = { clientX, clientY };
      this.hasPointer = true;
    }
    this.cursorClient = { x: clientX, y: clientY };
  }

  /** Per-player cursor update used by multi-gamepad Co-Op and the shared keyboard reticle. */
  setActorCursor(actor: PlayerSlot, clientX: number, clientY: number) {
    if (actor === 1) {
      this.setGamepadCursor(clientX, clientY);
    } else {
      this.p2.cursorClient = { x: clientX, y: clientY };
    }
  }

  /** Per-player gust-drag preview update (null start clears that player's preview). */
  setActorDrag(actor: PlayerSlot, start: Point | null, now: Point | null = null) {
    if (actor === 1) {
      this.dragStart = start ? { x: start.x, y: start.y } : null;
      if (now) {
        this.dragNow.x = now.x;
        this.dragNow.y = now.y;
      }
    } else {
      this.p2.dragStart = start ? { x: start.x, y: start.y } : null;
      if (now) {
        this.p2.dragNow.x = now.x;
        this.p2.dragNow.y = now.y;
      }
    }
  }

  clearActorDrag(actor: PlayerSlot) {
    if (actor === 1) this.dragStart = null;
    else this.p2.dragStart = null;
  }

  private pointerActor(): PlayerSlot | null {
    const sim = this.getSim();
    if (!sim.coop && !sim.auditorShift) return 1;
    return resolveCoopInputMapping(this.coopInput).pointerActor;
  }

  private trackPointer(e: PointerEvent) {
    const actor = this.pointerActor();
    if (actor === null) return;
    this.pointer = { clientX: e.clientX, clientY: e.clientY };
    this.hasPointer = true;
    if (actor === 1) {
      this.cursorClient = { x: e.clientX, y: e.clientY };
    } else {
      this.p2.cursorClient = { x: e.clientX, y: e.clientY };
    }
  }

  private world() {
    return this.renderer.screenToWorld(this.pointer.clientX, this.pointer.clientY);
  }

  /** Aim at the actor's cursor if moved; otherwise default just ahead of Gary instead of screen (0, 0). */
  private aimWorld(actor: PlayerSlot = 1) {
    const client = actor === 2 ? this.p2.cursorClient : this.cursorClient;
    if (client) return this.renderer.screenToWorld(client.x, client.y);
    if (this.hasPointer) return this.world();
    const g = this.getSim().gary;
    return { x: g.x + 80 * g.facing, y: g.y - 60 };
  }
}

function isCoopControlKey(e: KeyboardEvent): boolean {
  return (
    e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' ||
    e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter' ||
    e.code === 'ShiftRight' || e.key === 'ShiftRight' || (e.key === 'Shift' && e.location === 2) ||
    e.key === '/' || e.code === 'Slash' || e.code === 'Numpad0'
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

import type { Renderer } from '../render/renderer';
import type { Sim } from '../sim/sim';
import type { HapticsController } from './haptics';
import type { Input } from './input';
import { loadoutDragPower, loadoutSpotPowers } from './power-meta';
import {
  DEFAULT_GAMEPAD_BINDINGS,
  type AimAssistLevel,
  type GamepadBindings,
  type GamepadScheme,
} from './settings';

const STICK_DEADZONE = 0.2;
const GUST_ARM_DEADZONE = 0.26;
const GUST_RELEASE_DEADZONE = 0.16;
const GUST_MAX_WORLD_PX = 240;
const BASE_CURSOR_PX_PER_SEC = 760;
const MENU_REPEAT_INITIAL_S = 0.34;
const MENU_REPEAT_RATE_S = 0.13;

export interface GamepadControllerDeps {
  renderer: Renderer;
  input: Input;
  haptics: HapticsController;
  getSim: () => Sim;
  isGameplayActive: () => boolean;
  isMenuActive: () => boolean;
  onPause: () => void;
  onRestart: () => void;
  onRequisition: () => void;
  onActivity: () => void;
  onActiveChange: (active: boolean) => void;
}

/**
 * Full Web Gamepad API controller for both climb gameplay (Twin-Stick, Trigger Drag, Southpaw, Custom)
 * and spatial menu navigation. Zero polling when no gamepad is connected.
 */
export class GamepadController {
  private scheme: GamepadScheme = 'twinstick';
  private bindings: GamepadBindings = { ...DEFAULT_GAMEPAD_BINDINGS };
  private cursorSpeed = 1;
  private aimAssist: AimAssistLevel = 'light';
  private active = false;
  private activeIndex: number | null = null;
  private connectedCount = 0;

  private prevButtons: boolean[] = [];
  private navHeld: 'up' | 'down' | 'left' | 'right' | null = null;
  private navTimer = 0;

  private cursorX = 0;
  private cursorY = 0;
  private hasCursor = false;
  private magnetTargetId: string | null = null;
  private magnetPrevX = 0;
  private magnetPrevY = 0;
  private magnetTickCooldown = 0;

  private stickGustActive = false;
  private stickGustDirX = 0;
  private stickGustDirY = 0;
  private stickGustMag = 0;
  private triggerDragActive = false;
  private triggerDragStart: { x: number; y: number } | null = null;

  private captureCallback: ((buttonIndex: number) => void) | null = null;

  private readonly onConnected = (event: GamepadEvent) => {
    this.connectedCount += 1;
    if (this.activeIndex === null) this.activeIndex = event.gamepad.index;
  };

  private readonly onDisconnected = (event: GamepadEvent) => {
    this.connectedCount = Math.max(0, this.connectedCount - 1);
    if (this.activeIndex === event.gamepad.index) {
      this.activeIndex = null;
      this.prevButtons = [];
      this.cancelActiveGust();
      this.deps.haptics.stop();
      this.deps.haptics.setActiveGamepadIndex(null);
      this.setActive(false);
    }
  };

  constructor(private readonly deps: GamepadControllerDeps) {
    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', this.onConnected);
      window.addEventListener('gamepaddisconnected', this.onDisconnected);
      this.refreshConnectedCount();
    }
  }

  get isActive(): boolean {
    return this.active;
  }

  applySettings(opts: {
    scheme: GamepadScheme;
    bindings: GamepadBindings;
    cursorSpeed: number;
    aimAssist?: AimAssistLevel;
  }) {
    this.scheme = opts.scheme;
    this.bindings = { ...opts.bindings };
    this.cursorSpeed = opts.cursorSpeed;
    if (opts.aimAssist !== undefined) this.aimAssist = opts.aimAssist;
  }

  /** Registers a one-shot button listener for Settings remapping (null to cancel). */
  setCaptureCallback(cb: ((buttonIndex: number) => void) | null) {
    this.captureCallback = cb;
  }

  /** Called when mouse or keyboard input occurs so HUD prompts switch back seamlessly. */
  notifyKeyboardOrMouse() {
    if (!this.active) return;
    this.cancelActiveGust();
    this.deps.haptics.setActiveGamepadIndex(null);
    this.setActive(false);
  }

  /** Resets in-progress drag previews (e.g., on restart or pause). */
  reset() {
    this.cancelActiveGust();
    this.navHeld = null;
    this.navTimer = 0;
    this.magnetTargetId = null;
  }

  dispose() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('gamepadconnected', this.onConnected);
      window.removeEventListener('gamepaddisconnected', this.onDisconnected);
    }
    this.cancelActiveGust();
    this.deps.haptics.stop();
  }

  /** Polls the active gamepad once per animation frame. */
  poll(dt: number) {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    if (this.connectedCount === 0 && !this.refreshConnectedCount()) return;

    const pad = this.pickGamepad();
    if (!pad) return;

    const buttons = pad.buttons.map((b) => Boolean(b && (b.pressed || b.value > 0.45)));
    const pressed = (idx: number) => Boolean(buttons[idx]);
    const justPressed = (idx: number) => Boolean(buttons[idx] && !this.prevButtons[idx]);

    const lx = applyDeadzone(pad.axes[0] ?? 0, STICK_DEADZONE);
    const ly = applyDeadzone(pad.axes[1] ?? 0, STICK_DEADZONE);
    const rx = applyDeadzone(pad.axes[2] ?? 0, STICK_DEADZONE);
    const ry = applyDeadzone(pad.axes[3] ?? 0, STICK_DEADZONE);

    const anyInput =
      lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0 ||
      buttons.some((b, i) => b && !this.prevButtons[i]);

    if (anyInput) {
      this.activeIndex = pad.index;
      this.deps.haptics.setActiveGamepadIndex(pad.index);
      this.setActive(true);
      this.deps.onActivity();
    }

    // Settings button capture intercepts the next freshly pressed button.
    if (this.captureCallback) {
      for (let i = 0; i < buttons.length; i++) {
        if (justPressed(i)) {
          const cb = this.captureCallback;
          this.captureCallback = null;
          this.prevButtons = buttons;
          this.deps.haptics.uiTick();
          cb(i);
          return;
        }
      }
      this.prevButtons = buttons;
      return;
    }

    if (this.deps.isGameplayActive()) {
      this.pollGameplay(dt, lx, ly, rx, ry, pressed, justPressed);
    } else if (this.deps.isMenuActive()) {
      this.cancelActiveGust();
      this.pollMenus(dt, lx, ly, pressed, justPressed);
    } else {
      this.cancelActiveGust();
    }

    this.prevButtons = buttons;
  }

  private pollGameplay(
    dt: number,
    lx: number,
    ly: number,
    rx: number,
    ry: number,
    pressed: (idx: number) => boolean,
    justPressed: (idx: number) => boolean,
  ) {
    const { renderer, input, getSim } = this.deps;
    const sim = getSim();
    const rect = renderer.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    if (!this.hasCursor && this.active) {
      this.snapCursorToGary(rect);
    }

    // Pause / Restart / Requisition
    if (justPressed(this.bindings.pause)) {
      this.cancelActiveGust();
      this.deps.haptics.uiTick();
      this.deps.onPause();
      return;
    }
    if (justPressed(this.bindings.restart)) {
      this.cancelActiveGust();
      this.deps.haptics.uiTick();
      this.deps.onRestart();
      return;
    }
    if (justPressed(this.bindings.requisition)) {
      this.cancelActiveGust();
      this.deps.haptics.uiTick();
      this.deps.onRequisition();
      return;
    }

    // Aim stick: Left Stick normally, Right Stick on Southpaw.
    const aimX = this.scheme === 'southpaw' ? rx : lx;
    const aimY = this.scheme === 'southpaw' ? ry : ly;
    const aimMag = Math.min(1, Math.hypot(aimX, aimY));
    const magnet = this.findMagnetTarget(sim, rect);

    // Determine slowdown (friction) & whether the player is intentionally breaking away.
    let speedScale = 1;
    let breakingAway = false;
    if (magnet) {
      if (aimMag > 0.65) {
        const toX = magnet.x - this.cursorX;
        const toY = magnet.y - this.cursorY;
        const toLen = Math.hypot(toX, toY);
        if (toLen > 1) {
          const dot = (aimX * toX + aimY * toY) / (aimMag * toLen);
          if (dot < -0.25) breakingAway = true;
        }
      }
      if (!breakingAway) {
        const proximity = clamp(1 - magnet.dist / magnet.radius, 0, 1);
        const minFactor = this.aimAssist === 'strong' ? 0.42 : 0.58;
        speedScale = 1 - proximity * (1 - minFactor);
      }
    }

    if (aimMag > 0) {
      const curved = Math.pow(aimMag, 1.45);
      const speed = BASE_CURSOR_PX_PER_SEC * this.cursorSpeed * curved * speedScale;
      const nx = aimX / aimMag;
      const ny = aimY / aimMag;
      this.cursorX = clamp(this.cursorX + nx * speed * dt, rect.left + 8, rect.right - 8);
      this.cursorY = clamp(this.cursorY + ny * speed * dt, rect.top + 8, rect.bottom - 8);
      this.hasCursor = true;
    }

    // Apply gentle magnetism pull + moving-target tracking when locked and not breaking away.
    if (this.magnetTickCooldown > 0) this.magnetTickCooldown = Math.max(0, this.magnetTickCooldown - dt);
    if (magnet && !breakingAway) {
      const isNewLock = this.magnetTargetId !== magnet.id;
      if (!isNewLock) {
        const trackFactor = this.aimAssist === 'strong' ? 0.9 : 0.65;
        const dtx = magnet.x - this.magnetPrevX;
        const dty = magnet.y - this.magnetPrevY;
        // Guard against camera teleports/restarts jumping the cursor across screen.
        if (Math.hypot(dtx, dty) < 80) {
          this.cursorX += dtx * trackFactor;
          this.cursorY += dty * trackFactor;
        }
      } else if (this.magnetTickCooldown <= 0 && this.active) {
        this.deps.haptics.pulse(0, 0.08, 16);
        this.magnetTickCooldown = 0.22;
      }

      const proximity = clamp(1 - magnet.dist / magnet.radius, 0, 1);
      const pullRate = (this.aimAssist === 'strong' ? 10.5 : 5.5) * (0.4 + 0.6 * proximity);
      // Pull slightly gentler while actively steering so you stay in control.
      const steerDamp = aimMag > 0.05 ? 0.55 : 1;
      const blend = 1 - Math.exp(-pullRate * steerDamp * dt);
      this.cursorX = clamp(this.cursorX + (magnet.x - this.cursorX) * blend, rect.left + 8, rect.right - 8);
      this.cursorY = clamp(this.cursorY + (magnet.y - this.cursorY) * blend, rect.top + 8, rect.bottom - 8);
      this.magnetTargetId = magnet.id;
      this.magnetPrevX = magnet.x;
      this.magnetPrevY = magnet.y;
    } else {
      this.magnetTargetId = null;
    }

    // Snap cursor to Gary
    if (justPressed(this.bindings.snap)) {
      this.snapCursorToGary(rect);
      this.deps.haptics.uiTick();
    }

    if (this.active && this.hasCursor) {
      input.setGamepadCursor(this.cursorX, this.cursorY);
    }

    const worldPos = renderer.screenToWorld(this.cursorX, this.cursorY);

    // Spot Powers (primary bindings + face-button aliases X=2 for Spot 1, B=1 for Spot 2 if unbound)
    const spots = loadoutSpotPowers(sim.loadout);
    const boundButtons = new Set(Object.values(this.bindings));
    const spot1Pressed = justPressed(this.bindings.spot1) || (!boundButtons.has(2) && justPressed(2));
    const spot2Pressed = justPressed(this.bindings.spot2) || (!boundButtons.has(1) && justPressed(1));

    if (spot1Pressed && spots[0]) {
      sim.powers.cast(spots[0].kind, { kind: 'spot', x: worldPos.x, y: worldPos.y });
    }
    if (spot2Pressed && spots[1]) {
      sim.powers.cast(spots[1].kind, { kind: 'spot', x: worldPos.x, y: worldPos.y });
    }

    // Gust (Drag power)
    const dragPower = loadoutDragPower(sim.loadout);
    if (!dragPower) {
      this.cancelActiveGust();
      return;
    }

    if (this.scheme === 'trigger') {
      const rtHeld = pressed(7);
      if (rtHeld && !this.triggerDragActive) {
        this.triggerDragActive = true;
        this.triggerDragStart = { x: worldPos.x, y: worldPos.y };
        input.dragStart = { ...this.triggerDragStart };
        input.dragNow = { x: worldPos.x, y: worldPos.y };
      } else if (rtHeld && this.triggerDragActive && this.triggerDragStart) {
        input.dragStart = { ...this.triggerDragStart };
        input.dragNow = { x: worldPos.x, y: worldPos.y };
      } else if (!rtHeld && this.triggerDragActive && this.triggerDragStart) {
        const start = this.triggerDragStart;
        this.triggerDragActive = false;
        this.triggerDragStart = null;
        input.dragStart = null;
        if (Math.hypot(worldPos.x - start.x, worldPos.y - start.y) >= 18) {
          sim.powers.cast(dragPower.kind, {
            kind: 'drag',
            x0: start.x,
            y0: start.y,
            x1: worldPos.x,
            y1: worldPos.y,
          });
        }
      }
      return;
    }

    // Twin-Stick / Southpaw / Custom: aim Gust vector with the secondary stick, release to cast.
    const gx = this.scheme === 'southpaw' ? lx : rx;
    const gy = this.scheme === 'southpaw' ? ly : ry;
    const gMag = Math.min(1, Math.hypot(gx, gy));

    if (!this.stickGustActive) {
      if (gMag >= GUST_ARM_DEADZONE) {
        this.stickGustActive = true;
        this.stickGustDirX = gx / gMag;
        this.stickGustDirY = gy / gMag;
        this.stickGustMag = gMag;
        this.syncStickGustPreview(worldPos);
      }
    } else if (gMag >= GUST_RELEASE_DEADZONE) {
      this.stickGustDirX = gx / gMag;
      this.stickGustDirY = gy / gMag;
      this.stickGustMag = Math.max(this.stickGustMag * 0.85, gMag);
      this.syncStickGustPreview(worldPos);
    } else {
      // Released: cast gust along the aimed vector!
      const len = GUST_MAX_WORLD_PX * clamp((this.stickGustMag - GUST_RELEASE_DEADZONE) / (1 - GUST_RELEASE_DEADZONE), 0.25, 1);
      const x1 = worldPos.x + this.stickGustDirX * len;
      const y1 = worldPos.y + this.stickGustDirY * len;
      this.stickGustActive = false;
      this.stickGustMag = 0;
      input.dragStart = null;
      sim.powers.cast(dragPower.kind, {
        kind: 'drag',
        x0: worldPos.x,
        y0: worldPos.y,
        x1,
        y1,
      });
    }
  }

  private syncStickGustPreview(worldPos: { x: number; y: number }) {
    const len = GUST_MAX_WORLD_PX * clamp((this.stickGustMag - GUST_RELEASE_DEADZONE) / (1 - GUST_RELEASE_DEADZONE), 0.25, 1);
    this.deps.input.dragStart = { x: worldPos.x, y: worldPos.y };
    this.deps.input.dragNow = {
      x: worldPos.x + this.stickGustDirX * len,
      y: worldPos.y + this.stickGustDirY * len,
    };
  }

  private pollMenus(
    dt: number,
    lx: number,
    ly: number,
    pressed: (idx: number) => boolean,
    justPressed: (idx: number) => boolean,
  ) {
    // Directional nav via D-Pad or Left Stick with repeat
    let dir: 'up' | 'down' | 'left' | 'right' | null = null;
    if (pressed(12) || ly < -0.5) dir = 'up';
    else if (pressed(13) || ly > 0.5) dir = 'down';
    else if (pressed(14) || lx < -0.5) dir = 'left';
    else if (pressed(15) || lx > 0.5) dir = 'right';

    if (dir) {
      if (dir !== this.navHeld) {
        this.navHeld = dir;
        this.navTimer = MENU_REPEAT_INITIAL_S;
        this.emitNavDirection(dir);
      } else {
        this.navTimer -= dt;
        if (this.navTimer <= 0) {
          this.navTimer = MENU_REPEAT_RATE_S;
          this.emitNavDirection(dir);
        }
      }
    } else {
      this.navHeld = null;
      this.navTimer = 0;
    }

    // A (0): Confirm / click focused element
    if (justPressed(0)) {
      this.deps.haptics.uiTick();
      const active = document.activeElement;
      if (active instanceof HTMLElement && typeof active.click === 'function') {
        active.click();
      } else {
        this.dispatchKey('Enter');
      }
    }

    // B (1) or Start (9): Back / Escape
    if (justPressed(1) || justPressed(9)) {
      this.deps.haptics.uiTick();
      this.dispatchKey('Escape');
    }

    // LB (4) / RB (5): Cycle visible tablist tabs
    if (justPressed(4)) {
      this.cycleVisibleTabs(-1);
    } else if (justPressed(5)) {
      this.cycleVisibleTabs(1);
    }
  }

  private emitNavDirection(dir: 'up' | 'down' | 'left' | 'right') {
    const keyMap = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' } as const;
    const active = document.activeElement;
    // Allow left/right to nudge focused range sliders cleanly.
    if (active instanceof HTMLInputElement && active.type === 'range' && (dir === 'left' || dir === 'right')) {
      const step = Number(active.step) || 5;
      const min = Number(active.min) || 0;
      const max = Number(active.max) || 100;
      const cur = Number(active.value) || 0;
      const next = clamp(cur + (dir === 'right' ? step : -step), min, max);
      if (next !== cur) {
        active.value = String(next);
        active.dispatchEvent(new Event('input', { bubbles: true }));
        this.deps.haptics.uiTick();
      }
      return;
    }
    this.deps.haptics.uiTick();
    this.dispatchKey(keyMap[dir]);
  }

  private cycleVisibleTabs(delta: -1 | 1) {
    const tablists = document.querySelectorAll<HTMLElement>('[role="tablist"]');
    for (const list of tablists) {
      if (list.closest('[hidden], [inert]')) continue;
      const rect = list.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')]
        .filter((t) => !t.hidden && t.getBoundingClientRect().width > 0);
      if (tabs.length < 2) continue;
      const idx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      const nextIdx = ((idx < 0 ? 0 : idx) + delta + tabs.length) % tabs.length;
      this.deps.haptics.uiTick();
      tabs[nextIdx].click();
      tabs[nextIdx].focus();
      return;
    }
  }

  private dispatchKey(key: string) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  private snapCursorToGary(rect: DOMRect) {
    const g = this.deps.getSim().gary;
    const screen = this.deps.renderer.worldToScreen(g.x, g.y - 36);
    this.cursorX = clamp(screen.x, rect.left + 8, rect.right - 8);
    this.cursorY = clamp(screen.y, rect.top + 8, rect.bottom - 8);
    this.hasCursor = true;
    this.magnetTargetId = 'gary';
    this.magnetPrevX = this.cursorX;
    this.magnetPrevY = this.cursorY;
  }

  private findMagnetTarget(
    sim: Sim,
    rect: DOMRect,
  ): { id: string; x: number; y: number; dist: number; radius: number } | null {
    if (this.aimAssist === 'off' || !this.hasCursor || !this.active) return null;
    const radius = this.aimAssist === 'strong' ? 124 : 88;
    const { renderer } = this.deps;
    let best: { id: string; x: number; y: number; dist: number; radius: number; score: number } | null = null;

    const consider = (id: string, sx: number, sy: number, priorityWeight: number) => {
      if (sx < rect.left - 60 || sx > rect.right + 60 || sy < rect.top - 60 || sy > rect.bottom + 60) return;
      const dist = Math.hypot(sx - this.cursorX, sy - this.cursorY);
      if (dist > radius) return;
      // Slight hysteresis keeps the current lock steady when two targets pass near each other.
      const hysteresis = id === this.magnetTargetId ? 0.88 : 1;
      const score = dist * priorityWeight * hysteresis;
      if (!best || score < best.score) {
        best = { id, x: sx, y: sy, dist, radius, score };
      }
    };

    const gScreen = renderer.worldToScreen(sim.gary.x, sim.gary.y - 34);
    consider('gary', gScreen.x, gScreen.y, 0.85);

    const activeLure = sim.gary.target;
    const hazards = sim.hazards;
    if (hazards) {
      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        if (!h || h.removed) continue;
        const pt = h.lurePoint();
        const hs = renderer.worldToScreen(pt.x, pt.y);
        const weight = h === activeLure ? 0.68 : 1.0;
        consider(`h:${h.id}`, hs.x, hs.y, weight);
      }
    }

    return best;
  }

  private cancelActiveGust() {
    if (this.stickGustActive || this.triggerDragActive) {
      this.stickGustActive = false;
      this.stickGustMag = 0;
      this.triggerDragActive = false;
      this.triggerDragStart = null;
      this.deps.input.dragStart = null;
    }
  }

  private setActive(next: boolean) {
    if (this.active === next) return;
    this.active = next;
    this.deps.onActiveChange(next);
  }

  private refreshConnectedCount(): boolean {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return false;
    try {
      const list = navigator.getGamepads();
      let count = 0;
      for (const pad of list) {
        if (pad && pad.connected) {
          count += 1;
          if (this.activeIndex === null) this.activeIndex = pad.index;
        }
      }
      this.connectedCount = count;
      return count > 0;
    } catch {
      return false;
    }
  }

  private pickGamepad(): Gamepad | null {
    try {
      const pads = navigator.getGamepads();
      if (this.activeIndex !== null) {
        const active = pads[this.activeIndex];
        if (active && active.connected) return active;
      }
      for (const pad of pads) {
        if (pad && pad.connected) {
          this.activeIndex = pad.index;
          return pad;
        }
      }
    } catch {
      // Ignore restricted gamepad access.
    }
    return null;
  }
}

function applyDeadzone(value: number, deadzone: number): number {
  const abs = Math.abs(value);
  if (abs < deadzone) return 0;
  const scaled = (abs - deadzone) / (1 - deadzone);
  return Math.sign(value) * Math.min(1, scaled);
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

import type { SimEvent } from '../sim/sim-events';
import type { HapticsLevel } from './settings';

interface RumbleActuator {
  playEffect?(
    type: 'dual-rumble',
    params: {
      startDelay?: number;
      duration: number;
      strongMagnitude: number;
      weakMagnitude: number;
    },
  ): Promise<string> | void;
  reset?(): Promise<string> | void;
}

type GamepadWithHaptics = Gamepad & {
  vibrationActuator?: RumbleActuator;
};

/**
 * Coordinates gamepad dual-rumble and optional mobile `navigator.vibrate` haptics.
 * Driven purely from SimEvents and UI cues — never touches `src/sim/**`.
 */
export class HapticsController {
  private level: HapticsLevel = 'normal';
  private activeGamepadIndex: number | null = null;
  private mobileAllowed = false;

  setLevel(level: HapticsLevel) {
    this.level = level;
    if (level === 'off') this.stop();
  }

  setActiveGamepadIndex(index: number | null) {
    if (this.activeGamepadIndex !== index && this.activeGamepadIndex !== null) {
      this.stopPad(this.activeGamepadIndex);
    }
    this.activeGamepadIndex = index;
  }

  setMobileAllowed(allowed: boolean) {
    this.mobileAllowed = allowed;
  }

  /** Fires a dual-rumble pulse on the active gamepad (and optional short mobile vibration). */
  pulse(strong: number, weak: number, durationMs: number, mobileMs?: number) {
    if (this.level === 'off') return;
    const scale = this.level === 'low' ? 0.45 : 1;
    const s = Math.min(1, Math.max(0, strong * scale));
    const w = Math.min(1, Math.max(0, weak * scale));
    const ms = Math.max(12, Math.round(durationMs));

    if (this.activeGamepadIndex !== null) {
      const pad = this.getGamepad(this.activeGamepadIndex);
      const actuator = pad?.vibrationActuator;
      if (actuator?.playEffect) {
        try {
          void actuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: ms,
            strongMagnitude: s,
            weakMagnitude: w,
          });
        } catch {
          // Ignore unsupported browser/controller actuator errors.
        }
      }
      return;
    }

    if (this.mobileAllowed && mobileMs && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(Math.max(8, Math.round(mobileMs * scale)));
      } catch {
        // Ignore blocked vibrate calls.
      }
    }
  }

  /** Subtle tactile tick for gamepad menu navigation and button presses. */
  uiTick() {
    if (this.activeGamepadIndex === null) return;
    this.pulse(0, 0.14, 24);
  }

  /** Immediately stops any active vibration (call on pause, Focus Mode sleep, or disconnect). */
  stop() {
    if (this.activeGamepadIndex !== null) this.stopPad(this.activeGamepadIndex);
    if (this.mobileAllowed && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore.
      }
    }
  }

  /** Maps one tick of simulation events to the strongest appropriate haptic pulse. */
  onSimEvents(events: readonly SimEvent[]) {
    if (this.level === 'off' || events.length === 0) return;
    let bestPriority = 0;
    let best: [number, number, number, number] | null = null;

    const consider = (priority: number, strong: number, weak: number, durationMs: number, mobileMs: number) => {
      if (priority > bestPriority) {
        bestPriority = priority;
        best = [strong, weak, durationMs, mobileMs];
      }
    };

    for (const ev of events) {
      switch (ev.type) {
        case 'win':
          consider(100, 0.75, 0.85, 340, 60);
          break;
        case 'death':
          consider(90, 0.78, 0.35, 220, 45);
          break;
        case 'lightning':
          consider(ev.hitGary ? 85 : 55, ev.hitGary ? 0.85 : 0.45, 0.7, 190, 35);
          break;
        case 'clutchSave':
          consider(80, 0.45, 0.75, 170, 30);
          break;
        case 'shrine':
        case 'sunBoop':
          consider(75, 0.35, 0.65, 150, 25);
          break;
        case 'boulderSmash':
          consider(72, 0.82, 0.4, 180, 32);
          break;
        case 'boulderLanded':
          if (ev.god) consider(68, 0.75, 0.25, 160, 28);
          break;
        case 'pillar':
          consider(60, 0.55, 0.18, 120, 22);
          break;
        case 'tetherLatch':
        case 'tetherSlingshot':
          consider(58, 0.28, 0.68, 110, 18);
          break;
        case 'nimbusBounce':
          consider(56, 0.3, 0.55, 105, 18);
          break;
        case 'chronoPop':
          consider(62, 0.5, 0.7, 150, 24);
          break;
        case 'chronoSpawn':
          consider(50, 0.2, 0.48, 95, 16);
          break;
        case 'nimbusSpawn':
        case 'tetherSpawn':
          consider(48, 0.18, 0.42, 85, 14);
          break;
        case 'gust': {
          const t = Math.min(1, Math.max(0.2, ev.strength));
          consider(45, 0.12 * t, 0.45 * t, 85 + 75 * t, 14);
          break;
        }
        case 'powerCue':
          if (ev.kind === 'boulderSummon') consider(35, 0.18, 0.28, 70, 10);
          break;
        case 'denied':
          consider(30, 0.25, 0.35, 65, 12);
          break;
        case 'thud':
          if (ev.speed > 7) {
            const k = Math.min(1, (ev.speed - 7) / 14);
            consider(40, 0.48 * k, 0.18 * k, 90, 14);
          }
          break;
      }
    }

    if (best) this.pulse(best[0], best[1], best[2], best[3]);
  }

  private stopPad(index: number) {
    const pad = this.getGamepad(index);
    const actuator = pad?.vibrationActuator;
    if (!actuator) return;
    try {
      if (actuator.reset) void actuator.reset();
      else if (actuator.playEffect) void actuator.playEffect('dual-rumble', { duration: 1, strongMagnitude: 0, weakMagnitude: 0 });
    } catch {
      // Ignore.
    }
  }

  private getGamepad(index: number): GamepadWithHaptics | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    try {
      return (navigator.getGamepads()[index] as GamepadWithHaptics | null) ?? null;
    } catch {
      return null;
    }
  }
}

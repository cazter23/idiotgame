import type { SimEvent } from '../sim/sim-events';
import type { PlayerSlot } from '../sim/coop';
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

function swallowRejection(result: Promise<string> | void): void {
  if (result && typeof result.catch === 'function') void result.catch(() => {});
}

/**
 * Coordinates gamepad dual-rumble and optional mobile `navigator.vibrate` haptics.
 * Driven purely from SimEvents and UI cues — never touches `src/sim/**`.
 */
export class HapticsController {
  private level: HapticsLevel = 'normal';
  private activeGamepadIndex: number | null = null;
  private coopPads: Partial<Record<PlayerSlot, number | null>> = {};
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

  /** Assign per-player controllers for dual-rumble during local Co-Op (null clears). */
  setCoopGamepads(pads: Partial<Record<PlayerSlot, number | null>> | null) {
    const next = pads ?? {};
    const oldIndices = new Set<number>();
    for (const index of Object.values(this.coopPads)) if (index !== null && index !== undefined) oldIndices.add(index);
    const nextIndices = new Set<number>();
    for (const index of Object.values(next)) if (index !== null && index !== undefined) nextIndices.add(index);
    for (const index of oldIndices) if (!nextIndices.has(index)) this.stopPad(index);
    this.coopPads = { ...next };
  }

  /** True when at least one Co-Op controller haptic channel is configured. */
  hasCoopPads(): boolean {
    return this.coopPads[1] !== null && this.coopPads[1] !== undefined ||
      this.coopPads[2] !== null && this.coopPads[2] !== undefined;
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
          swallowRejection(actuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: ms,
            strongMagnitude: s,
            weakMagnitude: w,
          }));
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

  /** Fire a pulse for one Co-Op player's assigned controller (or both for generic events). */
  pulseFor(actor: PlayerSlot | undefined, strong: number, weak: number, durationMs: number, mobileMs?: number) {
    if (this.level === 'off') return;
    if (!this.hasCoopPads()) {
      this.pulse(strong, weak, durationMs, mobileMs);
      return;
    }
    const scale = this.level === 'low' ? 0.45 : 1;
    const s = Math.min(1, Math.max(0, strong * scale));
    const w = Math.min(1, Math.max(0, weak * scale));
    const ms = Math.max(12, Math.round(durationMs));
    if (actor !== undefined) {
      const index = this.coopPads[actor];
      if (index !== null && index !== undefined) this.playPad(index, s, w, ms);
      return;
    }
    const seen = new Set<number>();
    for (const slot of [1, 2] as const) {
      const index = this.coopPads[slot];
      if (index === null || index === undefined || seen.has(index)) continue;
      seen.add(index);
      this.playPad(index, s, w, ms);
    }
  }

  private playPad(index: number, strong: number, weak: number, ms: number) {
    const pad = this.getGamepad(index);
    const actuator = pad?.vibrationActuator;
    if (!actuator?.playEffect) return;
    try {
      swallowRejection(actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: ms,
        strongMagnitude: strong,
        weakMagnitude: weak,
      }));
    } catch {
      // Ignore unsupported browser/controller actuator errors.
    }
  }

  /** Subtle tactile tick for gamepad menu navigation and button presses. */
  uiTick() {
    if (this.level === 'off') return;
    if (this.hasCoopPads()) {
      const index = this.coopPads[1] ?? this.coopPads[2];
      if (index === null || index === undefined) return;
      this.playPad(index, 0, this.level === 'low' ? 0.063 : 0.14, 24);
      return;
    }
    if (this.activeGamepadIndex === null) return;
    this.pulse(0, 0.14, 24);
  }

  /** Immediately stops any active vibration (call on pause, Focus Mode sleep, or disconnect). */
  stop() {
    if (this.activeGamepadIndex !== null) this.stopPad(this.activeGamepadIndex);
    const coopIndices = new Set<number>();
    for (const index of Object.values(this.coopPads)) if (index !== null && index !== undefined) coopIndices.add(index);
    for (const index of coopIndices) this.stopPad(index);
    if (this.mobileAllowed && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore.
      }
    }
  }

  /** Maps one tick of simulation events to the strongest appropriate haptic pulse(s). */
  onSimEvents(events: readonly SimEvent[]) {
    if (this.level === 'off' || events.length === 0) return;
    if (this.hasCoopPads()) {
      this.onCoopSimEvents(events);
      return;
    }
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
        case 'garyDive':
          consider(62, 0.45, 0.65, 130, 22);
          break;
        case 'sunPull':
          consider(58, 0.35, 0.72, 160, 26);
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

  /** Per-player Co-Op rumble: power events with an actor only buzz that player's pad. */
  private onCoopSimEvents(events: readonly SimEvent[]) {
    const best = new Map<PlayerSlot | 'all', { priority: number; strong: number; weak: number; ms: number }>();
    const consider = (
      actor: PlayerSlot | 'all',
      priority: number,
      strong: number,
      weak: number,
      durationMs: number,
    ) => {
      const prev = best.get(actor);
      if (!prev || priority > prev.priority) {
        best.set(actor, { priority, strong, weak, ms: durationMs });
      }
    };
    for (const ev of events) {
      const actor = (ev as { actor?: PlayerSlot }).actor;
      const key: PlayerSlot | 'all' = actor === 1 || actor === 2 ? actor : 'all';
      switch (ev.type) {
        case 'win':
          consider(key, 100, 0.75, 0.85, 340);
          break;
        case 'death':
          if (ev.victimSlot) {
            consider(ev.victimSlot, 90, 0.78, 0.35, 220);
            if (ev.sabotageBy) consider(ev.sabotageBy, 82, 0.52, 0.72, 180);
          } else {
            consider(key, 90, 0.78, 0.35, 220);
          }
          break;
        case 'lightning':
          consider(key, ev.hitGary ? 85 : 55, ev.hitGary ? 0.85 : 0.45, 0.7, 190);
          break;
        case 'clutchSave':
          consider(key, 80, 0.45, 0.75, 170);
          break;
        case 'shrine':
        case 'sunBoop':
          consider(key, 75, 0.35, 0.65, 150);
          break;
        case 'boulderSmash':
          consider(key, 72, 0.82, 0.4, 180);
          break;
        case 'boulderLanded':
          if (ev.god) consider(key, 68, 0.75, 0.25, 160);
          break;
        case 'pillar':
          consider(key, 60, 0.55, 0.18, 120);
          break;
        case 'tetherLatch':
        case 'tetherSlingshot':
          consider(key, 58, 0.28, 0.68, 110);
          break;
        case 'nimbusBounce':
          consider(key, 56, 0.3, 0.55, 105);
          break;
        case 'chronoPop':
          consider(key, 62, 0.5, 0.7, 150);
          break;
        case 'chronoSpawn':
          consider(key, 50, 0.2, 0.48, 95);
          break;
        case 'nimbusSpawn':
        case 'tetherSpawn':
          consider(key, 48, 0.18, 0.42, 85);
          break;
        case 'gust': {
          const t = Math.min(1, Math.max(0.2, ev.strength));
          consider(key, 45, 0.12 * t, 0.45 * t, 85 + 75 * t);
          break;
        }
        case 'powerCue':
          if (ev.kind === 'boulderSummon') consider(key, 35, 0.18, 0.28, 70);
          break;
        case 'denied':
          consider(key, 30, 0.25, 0.35, 65);
          break;
        case 'auditorLure':
          if (ev.kind === 'place') consider(key, 52, 0.35, 0.55, 105);
          else if (ev.kind === 'smash') consider('all', 66, 0.65, 0.4, 150);
          break;
        case 'auditorForm27B':
          consider(key, 64, 0.72, 0.42, 160);
          break;
        case 'auditorRoundEnd':
        case 'friendRoundEnd':
        case 'doubleBookingWin':
          consider('all', 95, 0.7, 0.75, 280);
          break;
        case 'doubleBookingWarp':
          consider(ev.actor, 74, 0.52, 0.68, 165);
          break;
        case 'doubleBookingSabotage':
          consider(ev.attacker, 84, 0.56, 0.76, 180);
          consider(ev.victim, 90, 0.78, 0.42, 220);
          break;
        case 'garyDive':
          consider(key, 62, 0.45, 0.65, 130);
          break;
        case 'sunPull':
          consider(key, 58, 0.35, 0.72, 160);
          break;
        case 'garyCue':
          if (ev.kind === 'hop' && actor !== undefined) consider(key, 38, 0.16, 0.36, 65);
          break;
        case 'thud':
          if (ev.speed > 7) {
            const k = Math.min(1, (ev.speed - 7) / 14);
            consider(key, 40, 0.48 * k, 0.18 * k, 90);
          }
          break;
      }
    }
    for (const [key, entry] of best) {
      this.pulseFor(key === 'all' ? undefined : key, entry.strong, entry.weak, entry.ms);
    }
  }

  private stopPad(index: number) {
    const pad = this.getGamepad(index);
    const actuator = pad?.vibrationActuator;
    if (!actuator) return;
    try {
      if (actuator.reset) swallowRejection(actuator.reset());
      else if (actuator.playEffect) {
        swallowRejection(actuator.playEffect('dual-rumble', { duration: 1, strongMagnitude: 0, weakMagnitude: 0 }));
      }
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

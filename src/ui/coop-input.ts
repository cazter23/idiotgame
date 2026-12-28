import type { AuditorShiftConfig } from '../sim/auditor-shift';
import type { CoopConfig, PlayerSlot } from '../sim/coop';

/** Top-level local two-player mode selectable in the 2P Assignment Lobby. */
export type LocalMpMode = 'coop' | 'auditor';

/** Local input pairings available in the 2P Assignment Lobby. */
export type CoopInputMode = 'kbm-pad' | 'two-pads' | 'shared-keyboard';

export interface CoopInputConfig {
  mode: CoopInputMode;
  /** Swap which player owns each device in the selected pairing. */
  swapDevices?: boolean;
}

/** Complete runtime payload for launching a local 2P session (Co-Op or The Auditor's Shift). */
export interface CoopLaunchSetup {
  coop?: CoopConfig;
  auditorShift?: AuditorShiftConfig;
  input: CoopInputConfig;
}

export interface CoopPadAssignment {
  padIndex: number;
  actor: PlayerSlot;
}

export interface CoopInputMapping {
  /** Player receiving mouse + keyboard casts, or null when neither device slot is pointer-based. */
  pointerActor: PlayerSlot | null;
  /** Player steering the virtual arrow-key cursor, or null outside Shared Keyboard. */
  keyboardCursorActor: PlayerSlot | null;
  /** Gamepad slots assigned during gameplay, up to two controllers. */
  pads: CoopPadAssignment[];
}

export const COOP_CURSOR_PX_PER_SEC = 650;

/** Resolve the live per-device ownership for a Co-Op input pairing. */
export function resolveCoopInputMapping(config?: CoopInputConfig | null): CoopInputMapping {
  if (!config) return { pointerActor: 1, keyboardCursorActor: null, pads: [] };
  const swap = Boolean(config.swapDevices);
  switch (config.mode) {
    case 'kbm-pad':
      return swap
        ? { pointerActor: 2, keyboardCursorActor: null, pads: [{ padIndex: 0, actor: 1 }] }
        : { pointerActor: 1, keyboardCursorActor: null, pads: [{ padIndex: 0, actor: 2 }] };
    case 'two-pads':
      return swap
        ? { pointerActor: null, keyboardCursorActor: null, pads: [{ padIndex: 0, actor: 2 }, { padIndex: 1, actor: 1 }] }
        : { pointerActor: null, keyboardCursorActor: null, pads: [{ padIndex: 0, actor: 1 }, { padIndex: 1, actor: 2 }] };
    case 'shared-keyboard':
      return swap
        ? { pointerActor: 2, keyboardCursorActor: 1, pads: [] }
        : { pointerActor: 1, keyboardCursorActor: 2, pads: [] };
  }
}

/** Human-readable device label for a player's live lobby card. */
export function coopDeviceLabel(
  config: CoopInputConfig,
  actor: PlayerSlot,
  connectedPads: readonly number[] = [],
): string {
  const mapping = resolveCoopInputMapping(config);
  if (mapping.pointerActor === actor) return 'Mouse & Keyboard';
  if (mapping.keyboardCursorActor === actor) return 'Arrow Keys + Enter / Right Shift';
  const pad = mapping.pads.find((entry) => entry.actor === actor);
  if (!pad) return 'Unassigned';
  const connected = connectedPads.includes(pad.padIndex);
  return connected ? `Controller ${pad.padIndex + 1} (connected)` : `Controller ${pad.padIndex + 1} (waiting)`;
}

/** Compact control legend for a player's lobby card. */
export function coopControlLegend(
  config: CoopInputConfig,
  actor: PlayerSlot,
  role?: 'guardian' | 'auditor',
): string {
  const mapping = resolveCoopInputMapping(config);
  const auditor = role === 'auditor';
  if (mapping.pointerActor === actor) {
    return auditor
      ? 'Left-drag Crosswind · Q / RMB Lure Sign · F / MMB Form 27B'
      : 'Left-drag Gust · Q / F Spot powers (or mouse buttons)';
  }
  if (mapping.keyboardCursorActor === actor) {
    return auditor
      ? 'Arrows move cursor · Enter Lure Sign · Right Shift Form 27B · Hold / + Arrows Crosswind'
      : 'Arrows move cursor · Enter Spot 1 · Right Shift Spot 2 · Hold / (or Numpad 0) + Arrows for Gust';
  }
  const pad = mapping.pads.find((entry) => entry.actor === actor);
  if (!pad) return 'Unassigned';
  return auditor
    ? `Controller ${pad.padIndex + 1} · Twin-stick Crosswind · LB Lure Sign · RB Form 27B`
    : `Controller ${pad.padIndex + 1} · Twin-stick Gust · LB / RB Spot powers`;
}

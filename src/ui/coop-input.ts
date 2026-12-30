import type { SimModeId } from '../sim/game-mode';
import type { AuditorShiftConfig } from '../sim/auditor-shift';
import type { CoopConfig, PlayerSlot } from '../sim/coop';
import type { DoubleBookingConfig } from '../sim/double-booking';
import type { FriendModeConfig } from '../sim/friend-mode';
import { slotHudKeyHint } from './power-meta';
import {
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_KEYBINDS,
  formatGamepadButton,
  formatKeyLabel,
  type GamepadBindings,
  type GamepadScheme,
  type Keybinds,
} from './settings';

/** Top-level local two-player mode selectable in the 2P Assignment Lobby. */
export type LocalMpMode = 'coop' | 'auditor' | 'friend' | 'doubleBooking';

/** Local input pairings available in the 2P Assignment Lobby. */
export type CoopInputMode = 'kbm-pad' | 'two-pads' | 'shared-keyboard';

export interface CoopInputConfig {
  mode: CoopInputMode;
  /** Swap which player owns each device in the selected pairing. */
  swapDevices?: boolean;
}

/** Complete runtime payload for launching a local 2P session (Co-Op, Auditor's Shift, Friend Mode, or Double Booking). */
export interface CoopLaunchSetup {
  modeId?: SimModeId;
  coop?: CoopConfig;
  auditorShift?: AuditorShiftConfig;
  friendMode?: FriendModeConfig;
  doubleBooking?: DoubleBookingConfig;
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

export type CoopDeviceKind = 'kbm' | 'arrows' | 'pad';

export interface CoopHintSettings {
  keybinds: Readonly<Keybinds>;
  gamepadScheme: GamepadScheme;
  gamepadBindings: Readonly<GamepadBindings>;
  swapMousePowers?: boolean;
}

export interface ActorPowerHints {
  device: CoopDeviceKind;
  drag: string;
  spot1: string;
  spot2: string;
  aim?: string;
  snap?: string;
}

export interface ActorFriendHints {
  device: CoopDeviceKind;
  move: string;
  jump: string;
  dive: string;
}

/** Resolve which concrete input channel owns a player slot under the active MP pairing. */
export function actorDeviceKind(config: CoopInputConfig, actor: PlayerSlot): CoopDeviceKind {
  const mapping = resolveCoopInputMapping(config);
  if (mapping.pointerActor === actor) return 'kbm';
  if (mapping.keyboardCursorActor === actor) return 'arrows';
  return 'pad';
}

/** Compact live power hints (Gust/Crosswind, Spot 1/Lure, Spot 2/27B) for one MP player slot. */
export function actorPowerHints(
  config: CoopInputConfig,
  actor: PlayerSlot,
  settings?: Partial<CoopHintSettings>,
): ActorPowerHints {
  const device = actorDeviceKind(config, actor);
  if (device === 'arrows') {
    return {
      device: 'arrows',
      aim: 'Arrows',
      snap: 'I',
      drag: 'J',
      spot1: 'K',
      spot2: 'L',
    };
  }
  if (device === 'pad') {
    const scheme = settings?.gamepadScheme ?? 'twinstick';
    const bindings = settings?.gamepadBindings ?? DEFAULT_GAMEPAD_BINDINGS;
    return {
      device: 'pad',
      drag: scheme === 'trigger' ? 'RT' : scheme === 'southpaw' ? 'LS' : 'RS',
      spot1: formatGamepadButton(bindings.spot1),
      spot2: formatGamepadButton(bindings.spot2),
    };
  }
  const keybinds = settings?.keybinds ?? DEFAULT_KEYBINDS;
  return {
    device: 'kbm',
    drag: 'Drag',
    spot1: formatKeyLabel(keybinds.earth),
    spot2: slotHudKeyHint(1, keybinds),
  };
}

/** Compact live Playable Gary movement/action hints for Keep Your Friend Alive. */
export function actorFriendHints(config: CoopInputConfig, actor: PlayerSlot): ActorFriendHints {
  const device = actorDeviceKind(config, actor);
  if (device === 'arrows') {
    return { device: 'arrows', move: '←/→', jump: '↑', dive: '↓/R-Shift' };
  }
  if (device === 'pad') {
    return { device: 'pad', move: 'LS', jump: 'A', dive: 'B' };
  }
  return { device: 'kbm', move: 'A/D', jump: 'W/Space', dive: 'S/Shift' };
}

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

/** Resolve which concrete connected gamepad index backs a lobby pad slot (matches gamepad.ts fallback). */
export function resolveConnectedPadSlot(
  config: CoopInputConfig,
  actor: PlayerSlot,
  connectedPads: readonly number[] = [],
): number | null {
  const mapping = resolveCoopInputMapping(config);
  const ordered = [...connectedPads].sort((a, b) => a - b);
  const used = new Set<number>();
  for (const entry of mapping.pads) {
    let resolved: number | null = connectedPads.includes(entry.padIndex) && !used.has(entry.padIndex)
      ? entry.padIndex
      : (ordered.find((idx) => !used.has(idx)) ?? null);
    if (resolved !== null) used.add(resolved);
    if (entry.actor === actor) return resolved;
  }
  return null;
}

/** Human-readable device label for a player's live lobby card. */
export function coopDeviceLabel(
  config: CoopInputConfig,
  actor: PlayerSlot,
  connectedPads: readonly number[] = [],
): string {
  const mapping = resolveCoopInputMapping(config);
  if (mapping.pointerActor === actor) return 'Mouse & Keyboard';
  if (mapping.keyboardCursorActor === actor) return 'Arrow Keys + J / K / L';
  const pad = mapping.pads.find((entry) => entry.actor === actor);
  if (!pad) return 'Unassigned';
  const resolved = resolveConnectedPadSlot(config, actor, connectedPads);
  return resolved !== null
    ? `Controller ${resolved + 1} (ready)`
    : `Controller ${pad.padIndex + 1} (waiting)`;
}

/** Compact control legend for a player's lobby card. */
export function coopControlLegend(
  config: CoopInputConfig,
  actor: PlayerSlot,
  role?: 'guardian' | 'auditor' | 'gary' | 'gust' | 'spots',
): string {
  const mapping = resolveCoopInputMapping(config);
  if (role === 'gary') {
    if (mapping.pointerActor === actor) {
      return mapping.keyboardCursorActor === null
        ? 'A / D or Arrows Move · W / Space / Up Jump · S / F / Shift / Down Ragdoll Dive'
        : 'A / D Move · W / Space Jump · S / F / Left Shift Ragdoll Dive';
    }
    if (mapping.keyboardCursorActor === actor) {
      return 'Left / Right Move · Up / Enter Jump · Down, Right Shift or Slash to Ragdoll Dive';
    }
    const pad = mapping.pads.find((entry) => entry.actor === actor);
    if (!pad) return 'Unassigned';
    return `Controller ${pad.padIndex + 1} · Left Stick / D-Pad Move · A / LB / Up Jump · B / X / RB / RT Ragdoll Dive`;
  }
  if (role === 'gust') {
    if (mapping.pointerActor === actor) return 'Left-drag to cast Gust';
    if (mapping.keyboardCursorActor === actor) return 'Arrows aim · J Gust (hold + Arrows or tap) · I snap';
    return 'Twin-stick Gust';
  }
  if (role === 'spots') {
    if (mapping.pointerActor === actor) return 'Q / Space (or F) for Spot powers · mouse buttons';
    if (mapping.keyboardCursorActor === actor) return 'Arrows aim · K Spot 1 · L Spot 2 · I snap';
    return 'LB / RB for Spot powers';
  }
  const auditor = role === 'auditor';
  if (mapping.pointerActor === actor) {
    return auditor
      ? 'Left-drag Crosswind · Q / RMB Lure Sign · Space / F / MMB Form 27B'
      : 'Left-drag Gust · Q / Space (or F) Spot powers · mouse buttons';
  }
  if (mapping.keyboardCursorActor === actor) {
    return auditor
      ? 'Arrows aim · J Crosswind (hold + Arrows or tap) · K Lure Sign · L Form 27B · I snap'
      : 'Arrows aim · J Gust (hold + Arrows or tap) · K Spot 1 · L Spot 2 · I snap';
  }
  const pad = mapping.pads.find((entry) => entry.actor === actor);
  if (!pad) return 'Unassigned';
  return auditor
    ? `Controller ${pad.padIndex + 1} · Twin-stick Crosswind · LB Lure Sign · RB Form 27B`
    : `Controller ${pad.padIndex + 1} · Twin-stick Gust · LB / RB Spot powers`;
}

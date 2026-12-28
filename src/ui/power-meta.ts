import { POWERS } from '../sim/config';
import {
  ALL_POWERS,
  POWER_DEFS,
  type PowerKind,
  type PowerReticleMode,
} from '../sim/powers';
import { icon } from './art';
import { formatKeyLabel, type KeybindAction, type Keybinds } from './settings';

export interface PowerMeta {
  readonly kind: PowerKind;
  /** Short HUD slot label: Gust, Earth, Boulder. */
  readonly label: string;
  /** Action phrase used by keybind rows, touch buttons and shortcut help. */
  readonly actionLabel: string;
  /** Settings keybind action that triggers this power, when it has one. */
  readonly keybindAction?: KeybindAction;
  /** Whether the player drags or targets a spot to cast this power. */
  readonly gesture: 'drag' | 'spot';
  /** Whether touch players aim this power by tapping a spot on the trail. */
  readonly targeted: boolean;
  /** World-space aiming reticle mode (mirrored from sim POWER_RETICLE_MODE). */
  readonly reticleMode: PowerReticleMode;
  /** CSS transform used to pulse the HUD/touch icon when this power activates. */
  readonly pulseTransform: string;
  /** Optional secondary CSS transform for follow-up triggers (e.g. Nimbus bounce). */
  readonly secondaryPulseTransform?: string;
  /** Live base/spot Faith cost read from current ?tune values. */
  cost(): number;
  /** Live cost text for the HUD and touch controls. */
  costLabel(): string;
  /** Current inline SVG icon markup for this power. */
  icon(): string;
}

function gustMaxCost() {
  return Math.round(POWERS.gust.baseCost + POWERS.gust.maxStrength * POWERS.gust.costPerStrength);
}

/** Exhaustive UI metadata registry keyed by PowerKind (compile error if a power is missing). */
export const POWER_META_BY_KIND: Record<PowerKind, PowerMeta> = {
  gust: {
    kind: 'gust',
    label: 'Gust',
    actionLabel: 'Gust of wind',
    gesture: POWER_DEFS.gust.gesture,
    targeted: false,
    reticleMode: POWER_DEFS.gust.reticleMode,
    pulseTransform: 'translateX(9px)',
    cost: () => POWERS.gust.baseCost,
    costLabel: () => `${POWERS.gust.baseCost}–${gustMaxCost()}`,
    icon: () => icon('gust'),
  },
  earth: {
    kind: 'earth',
    label: 'Earth',
    actionLabel: 'Raise earth',
    keybindAction: 'earth',
    gesture: POWER_DEFS.earth.gesture,
    targeted: true,
    reticleMode: POWER_DEFS.earth.reticleMode,
    pulseTransform: 'translateY(-9px)',
    cost: () => POWERS.earth.cost,
    costLabel: () => String(POWERS.earth.cost),
    icon: () => icon('earth'),
  },
  boulder: {
    kind: 'boulder',
    label: 'Boulder',
    actionLabel: 'Drop boulder',
    keybindAction: 'boulder',
    gesture: POWER_DEFS.boulder.gesture,
    targeted: true,
    reticleMode: POWER_DEFS.boulder.reticleMode,
    pulseTransform: 'translateY(4px) scaleY(.8)',
    cost: () => POWERS.boulder.cost,
    costLabel: () => String(POWERS.boulder.cost),
    icon: () => icon('boulder'),
  },
  nimbus: {
    kind: 'nimbus',
    label: 'Nimbus',
    actionLabel: 'Conjure nimbus',
    gesture: POWER_DEFS.nimbus.gesture,
    targeted: true,
    reticleMode: POWER_DEFS.nimbus.reticleMode,
    pulseTransform: 'scale(1.18, 0.84)',
    secondaryPulseTransform: 'scale(1.22, 0.78)',
    cost: () => POWERS.nimbus.cost,
    costLabel: () => String(POWERS.nimbus.cost),
    icon: () => icon('nimbus'),
  },
  tether: {
    kind: 'tether',
    label: 'Tether',
    actionLabel: 'Cast halo tether',
    gesture: POWER_DEFS.tether.gesture,
    targeted: true,
    reticleMode: POWER_DEFS.tether.reticleMode,
    pulseTransform: 'rotate(-14deg) scale(1.14)',
    secondaryPulseTransform: 'rotate(12deg) scale(1.18)',
    cost: () => POWERS.tether.cost,
    costLabel: () => String(POWERS.tether.cost),
    icon: () => icon('tether'),
  },
  chrono: {
    kind: 'chrono',
    label: 'Chrono',
    actionLabel: 'Cast chrono bubble',
    gesture: POWER_DEFS.chrono.gesture,
    targeted: true,
    reticleMode: POWER_DEFS.chrono.reticleMode,
    pulseTransform: 'scale(1.18) rotate(-10deg)',
    secondaryPulseTransform: 'scale(1.22) rotate(12deg)',
    cost: () => POWERS.chrono.cost,
    costLabel: () => String(POWERS.chrono.cost),
    icon: () => icon('chrono'),
  },
};

export const POWER_META: readonly PowerMeta[] = ALL_POWERS.map((kind) => POWER_META_BY_KIND[kind]);

export type SpotPower = Exclude<PowerKind, 'gust'>;

export interface SpotPowerMeta extends PowerMeta {
  readonly kind: SpotPower;
  readonly gesture: 'spot';
  readonly targeted: true;
}

export const SPOT_POWER_META: readonly SpotPowerMeta[] = POWER_META.filter(
  (meta): meta is SpotPowerMeta => meta.gesture === 'spot' && meta.targeted,
);

export function getPowerMeta(kind: PowerKind): PowerMeta {
  const meta = POWER_META_BY_KIND[kind];
  if (!meta) throw new Error(`Unknown power metadata: ${kind}`);
  return meta;
}

/** Metadata for the equipped powers, in loadout order, without duplicates. */
export function loadoutMeta(loadout: readonly PowerKind[]): PowerMeta[] {
  const seen = new Set<PowerKind>();
  const out: PowerMeta[] = [];
  for (const kind of loadout) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    out.push(getPowerMeta(kind));
  }
  return out;
}

/** The equipped drag-cast power, if any. */
export function loadoutDragPower(loadout: readonly PowerKind[]): PowerMeta | undefined {
  return loadoutMeta(loadout).find((meta) => meta.gesture === 'drag');
}

/** Equipped spot-cast powers in loadout order (slot 0, slot 1, ...). */
export function loadoutSpotPowers(loadout: readonly PowerKind[]): SpotPowerMeta[] {
  return loadoutMeta(loadout).filter((meta): meta is SpotPowerMeta => meta.gesture === 'spot');
}

/** Key label for a spot slot, including the shared F/Space fallback on slot 1. */
export function slotKeyHint(slotIndex: 0 | 1, keybinds: Readonly<Keybinds>): string {
  const key = slotIndex === 0 ? keybinds.earth : keybinds.boulder;
  if (slotIndex === 1 && key === 'f' && !Object.values(keybinds).includes(' ')) {
    return 'F / Space';
  }
  return formatKeyLabel(key);
}

/** Compact key label for a HUD spot slot, where slot 1's F default shows Space. */
export function slotHudKeyHint(slotIndex: 0 | 1, keybinds: Readonly<Keybinds>): string {
  const key = slotIndex === 0 ? keybinds.earth : keybinds.boulder;
  if (slotIndex === 1 && key === 'f' && !Object.values(keybinds).includes(' ')) {
    return 'Space';
  }
  return formatKeyLabel(key);
}

/** Mouse-button prefix for a spot slot in desktop shortcut copy. */
export function slotMousePrefix(slotIndex: 0 | 1, swapMousePowers: boolean): string {
  if (slotIndex === 0) return swapMousePowers ? 'Middle-click / ' : 'Right-click / ';
  return swapMousePowers ? 'Right-click / ' : '';
}

function slotForPower(kind: PowerKind, loadout?: readonly PowerKind[]): 0 | 1 | null {
  if (loadout) {
    const idx = loadoutSpotPowers(loadout).findIndex((meta) => meta.kind === kind);
    return idx === 0 || idx === 1 ? idx : null;
  }
  if (kind === 'earth') return 0;
  if (kind === 'boulder') return 1;
  return null;
}

/** Key label for shortcut help, including the shared F/Space fallback on slot 1. */
export function powerKeyHint(meta: PowerMeta, keybinds: Readonly<Keybinds>, loadout?: readonly PowerKind[]): string {
  const slot = slotForPower(meta.kind, loadout);
  if (slot !== null) return slotKeyHint(slot, keybinds);
  if (!meta.keybindAction) return '';
  return formatKeyLabel(keybinds[meta.keybindAction]);
}

/** Compact key label for HUD slots, where slot 1's default shows Space. */
export function powerHudKeyHint(meta: PowerMeta, keybinds: Readonly<Keybinds>, loadout?: readonly PowerKind[]): string {
  const slot = slotForPower(meta.kind, loadout);
  if (slot !== null) return slotHudKeyHint(slot, keybinds);
  if (!meta.keybindAction) return '';
  return formatKeyLabel(keybinds[meta.keybindAction]);
}

/** Mouse-button prefix shown ahead of the keybind in desktop shortcut copy. */
export function powerMousePrefix(meta: PowerMeta, swapMousePowers: boolean, loadout?: readonly PowerKind[]): string {
  const slot = slotForPower(meta.kind, loadout);
  return slot === null ? '' : slotMousePrefix(slot, swapMousePowers);
}

function joinWithOr(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} or ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}`;
}

/** Shared touch-device shortcut line used by pause help and settings controls. */
export function touchShortcutHelp(loadout?: readonly PowerKind[]): string {
  const gust = getPowerMeta('gust');
  const spots = loadout ? loadoutSpotPowers(loadout) : SPOT_POWER_META;
  const targets = spots.map((meta) => `<b>${meta.actionLabel}</b>`);
  if (targets.length === 0) return `<b>Drag</b> for a ${gust.actionLabel.toLowerCase()}`;
  return `<b>Drag</b> for a ${gust.actionLabel.toLowerCase()}<br>${joinWithOr(targets)}, then tap a spot`;
}

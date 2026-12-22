import { POWERS } from '../sim/config';
import type { PowerKind } from '../sim/powers';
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
  /** Whether touch players aim this power by tapping a spot on the trail. */
  readonly targeted: boolean;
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

export const POWER_META: readonly PowerMeta[] = [
  {
    kind: 'gust',
    label: 'Gust',
    actionLabel: 'Gust of wind',
    targeted: false,
    cost: () => POWERS.gust.baseCost,
    costLabel: () => `${POWERS.gust.baseCost}–${gustMaxCost()}`,
    icon: () => icon('gust'),
  },
  {
    kind: 'earth',
    label: 'Earth',
    actionLabel: 'Raise earth',
    keybindAction: 'earth',
    targeted: true,
    cost: () => POWERS.earth.cost,
    costLabel: () => String(POWERS.earth.cost),
    icon: () => icon('earth'),
  },
  {
    kind: 'boulder',
    label: 'Boulder',
    actionLabel: 'Drop boulder',
    keybindAction: 'boulder',
    targeted: true,
    cost: () => POWERS.boulder.cost,
    costLabel: () => String(POWERS.boulder.cost),
    icon: () => icon('boulder'),
  },
];

export type SpotPower = Exclude<PowerKind, 'gust'>;

export interface SpotPowerMeta extends PowerMeta {
  readonly kind: SpotPower;
  readonly keybindAction: KeybindAction;
  readonly targeted: true;
}

export const SPOT_POWER_META: readonly SpotPowerMeta[] = POWER_META.filter(
  (meta): meta is SpotPowerMeta => meta.targeted && meta.keybindAction !== undefined,
);

export function getPowerMeta(kind: PowerKind): PowerMeta {
  const meta = POWER_META.find((entry) => entry.kind === kind);
  if (!meta) throw new Error(`Unknown power metadata: ${kind}`);
  return meta;
}

/** Key label for shortcut help, including the shared F/Space fallback for Boulder. */
export function powerKeyHint(meta: PowerMeta, keybinds: Readonly<Keybinds>): string {
  if (!meta.keybindAction) return '';
  const key = keybinds[meta.keybindAction];
  if (meta.kind === 'boulder' && key === 'f' && !Object.values(keybinds).includes(' ')) {
    return 'F / Space';
  }
  return formatKeyLabel(key);
}

/** Compact key label for HUD slots, where Boulder's default shows Space. */
export function powerHudKeyHint(meta: PowerMeta, keybinds: Readonly<Keybinds>): string {
  if (!meta.keybindAction) return '';
  const key = keybinds[meta.keybindAction];
  if (meta.kind === 'boulder' && key === 'f' && !Object.values(keybinds).includes(' ')) {
    return 'Space';
  }
  return formatKeyLabel(key);
}

/** Mouse-button prefix shown ahead of the keybind in desktop shortcut copy. */
export function powerMousePrefix(meta: PowerMeta, swapMousePowers: boolean): string {
  if (meta.kind === 'earth') return swapMousePowers ? 'Middle-click / ' : 'Right-click / ';
  if (meta.kind === 'boulder') return swapMousePowers ? 'Right-click / ' : '';
  return '';
}

function joinWithOr(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} or ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}`;
}

/** Shared touch-device shortcut line used by pause help and settings controls. */
export function touchShortcutHelp(): string {
  const gust = getPowerMeta('gust');
  const targets = SPOT_POWER_META.map((meta) => `<b>${meta.actionLabel}</b>`);
  return `<b>Drag</b> for a ${gust.actionLabel.toLowerCase()}<br>${joinWithOr(targets)}, then tap a spot`;
}

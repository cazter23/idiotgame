import { CHALLENGE } from './config';
import type { Modifiers } from './sim';

/** Every selectable Challenge Waiver / modifier flag, in display order. */
export const MODIFIER_KEYS = [
  'ironGary',
  'extraDumb',
  'clumsyGod',
  'turboGary',
  'tightFaith',
  'lowGravity',
] as const;

export type ModifierKey = (typeof MODIFIER_KEYS)[number];

/** Count active modifiers, optionally ignoring Iron Gary (Sprint hides it as a bonus tag). */
export function countActiveModifiers(modifiers: Readonly<Modifiers>, excludeIronGary = false): number {
  let count = 0;
  for (const key of MODIFIER_KEYS) {
    if (excludeIronGary && key === 'ironGary') continue;
    if (modifiers[key]) count++;
  }
  return count;
}

/** True when any optional bonus waiver (anything other than Iron Gary) is active. */
export function hasBonusModifier(modifiers: Readonly<Modifiers>): boolean {
  return countActiveModifiers(modifiers, true) > 0;
}

/** True only for the clean one-life Sprint setup (Iron Gary and no bonus waivers). */
export function isIronGaryOnly(modifiers: Readonly<Modifiers>): boolean {
  return Boolean(modifiers.ironGary) && !hasBonusModifier(modifiers);
}

/** Casual Gold Star multiplier: +25% per active waiver, read live from tuning. */
export function waiverStarMultiplier(modifiers: Readonly<Modifiers>): number {
  return 1 + countActiveModifiers(modifiers) * CHALLENGE.waiverStarBonus;
}

import { countActiveModifiers } from '../sim/modifiers';
import type { Modifiers } from '../sim/sim';

export const challenges = [
  ['ironGary', 'Iron Gary', 'One life. Back to Base Camp on death.'],
  ['extraDumb', 'Extra Dumb', 'Spots trouble farther away and charges sooner and faster.'],
  ['clumsyGod', 'Clumsy God', 'Every power hits harder, wilder and with bigger knockbacks.'],
  ['turboGary', 'Turbo Gary', 'Double Espresso: walks, climbs and charges faster.'],
  ['tightFaith', 'Tight Faith', 'Budget Cuts: max Faith cut to 65%, so make every cast count.'],
  ['lowGravity', 'Low Gravity', 'Moon Boots: gravity drops to 55% for floaty leaps.'],
] as const;

export function activeChallenges(modifiers: Modifiers) {
  return challenges.filter(([key]) => modifiers[key]).map(([, name]) => name);
}

/** Bonus modifier names (everything except Iron Gary), for Sprint tags. */
export function activeBonusChallenges(modifiers: Modifiers) {
  return challenges
    .filter(([key]) => key !== 'ironGary' && modifiers[key])
    .map(([, name]) => name);
}

/** Count active waivers in the same order the cards are shown. */
export function activeChallengeCount(modifiers: Modifiers, excludeIronGary = false) {
  return countActiveModifiers(modifiers, excludeIronGary);
}

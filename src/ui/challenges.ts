import type { Modifiers } from '../sim/sim';

export const challenges = [
  ['ironGary', 'Iron Gary', 'One life. Back to Base Camp on death.'],
  ['extraDumb', 'Extra Dumb', 'Spots trouble farther away and charges sooner and faster.'],
  ['clumsyGod', 'Clumsy God', 'Stronger gusts, faster heavy rocks and bigger knockbacks.'],
] as const;

export function activeChallenges(modifiers: Modifiers) {
  return challenges.filter(([key]) => modifiers[key]).map(([, name]) => name);
}

/** Bonus modifier names (Extra Dumb, Clumsy God) excluding Iron Gary, for Sprint tags. */
export function activeBonusChallenges(modifiers: Modifiers) {
  return challenges
    .filter(([key]) => key !== 'ironGary' && modifiers[key])
    .map(([, name]) => name);
}

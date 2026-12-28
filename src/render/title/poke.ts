/** Pure interaction types, constants and hit-testing helpers for the title diorama. */

export type TitlePokeTarget = 'gary' | 'marmot' | 'sun';
export type GaryPokeKind = 'beanie' | 'teeter' | 'spin';

export interface TitlePokeAnchor {
  target: TitlePokeTarget;
  ndcX: number;
  ndcY: number;
}

/** Generous normalized-device-coordinate hit radii for the three title landmarks. */
const POKE_HIT_RADII: Record<TitlePokeTarget, number> = { gary: 0.18, marmot: 0.13, sun: 0.15 };
/** How long the marmot and sun react after a poke before settling back to idle. */
export const POKE_SECONDS = 0.85;
/** How long Gary's escalating poke reactions play. */
export const GARY_POKE_SECONDS = 1.45;
/** Resting local height of Gary's beanie above his head group (see makeHead in gary-model.ts). */
export const GARY_HAT_REST_Y = 0.23;
export const GARY_POKE_KINDS: readonly GaryPokeKind[] = ['beanie', 'teeter', 'spin'];

/** Picks the closest pokeable title landmark within its hit radius, or null when none was clicked. */
export function pickTitlePokeTarget(
  anchors: readonly TitlePokeAnchor[],
  ndcX: number,
  ndcY: number,
): TitlePokeTarget | null {
  let best: TitlePokeTarget | null = null;
  let bestDistance = Infinity;
  for (const anchor of anchors) {
    const distance = Math.hypot(anchor.ndcX - ndcX, anchor.ndcY - ndcY);
    if (distance <= POKE_HIT_RADII[anchor.target] && distance < bestDistance) {
      best = anchor.target;
      bestDistance = distance;
    }
  }
  return best;
}

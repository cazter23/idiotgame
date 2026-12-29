import type { Gary } from '../sim/gary';
import { audacity } from '../sim/levels/mt-audacity';

/** Gary's parked walking body retains the original drop point until respawn.
 * Never track the free-falling pelvis after a Return to Sender. */
export function voidAnchor(g: Gary) {
  if (g.alive || g.deathKind !== 'returned') return null;
  const rim = audacity.voids.find(v => g.x >= v.x1 && g.x <= v.x2);
  return rim ? { x: g.x, y: rim.deckY } : null;
}

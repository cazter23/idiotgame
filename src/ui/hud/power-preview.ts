import { POWERS } from '../../sim/config';
import type { PlayerSlot } from '../../sim/coop';
import { gustStrength } from '../../sim/powers';
import type { Sim } from '../../sim/sim';
import type { Input } from '../input';

export function gustPreviewCost(sim: Sim, preview: Input | undefined, actor: PlayerSlot) {
  const drag = actor === 1 ? preview : preview?.p2;
  if (!drag?.dragStart) return 0;
  const len = Math.hypot(drag.dragNow.x - drag.dragStart.x, drag.dragNow.y - drag.dragStart.y);
  if (len < 12) return 0;
  const cost = POWERS.gust.baseCost + gustStrength(len) * POWERS.gust.costPerStrength;
  return typeof sim.powers.effectiveCost === 'function' ? sim.powers.effectiveCost(cost, actor) : cost;
}

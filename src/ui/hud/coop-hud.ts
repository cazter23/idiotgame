import { powerOwner } from '../../sim/coop';
import type { PowerKind } from '../../sim/powers';
import type { Sim } from '../../sim/sim';
import type { Input } from '../input';
import { addOwnerBadge, LocalMpSlots } from './local-mp-slots';
import { gustPreviewCost } from './power-preview';
import type { HudModePlugin, HudModePluginInstance, HudPluginHost } from './mode-plugin';

class CoopHud implements HudModePluginInstance {
  private readonly slots: LocalMpSlots;

  constructor(host: HudPluginHost) {
    this.slots = new LocalMpSlots(host);
  }

  decoratePowerSlot(_kind: PowerKind, slot: HTMLElement) {
    addOwnerBadge(slot);
  }

  setActive(active: boolean) {
    if (!active) this.slots.hideBadges();
  }

  onLoadoutChanged() { this.slots.invalidate(); }
  onSettingsChanged() { this.slots.invalidate(); }
  onCoopInputChanged() { this.slots.invalidate(); }

  update(sim: Sim) {
    const coop = sim.coop;
    if (coop) this.slots.syncBadges(`${coop.ruleset}:${coop.swapRoles}`, (kind) => powerOwner(coop, kind));
  }

  syncControlHints(sim: Sim) {
    const coop = sim.coop;
    return Boolean(coop && this.slots.syncHints(`${coop.ruleset}:${coop.swapRoles}`, (kind) => powerOwner(coop, kind)));
  }

  getGustPreviewCost(sim: Sim, preview?: Input) {
    return Math.max(gustPreviewCost(sim, preview, 1), gustPreviewCost(sim, preview, 2));
  }
}

export const coopHudPlugin: HudModePlugin = {
  id: 'coop',
  mount: (host) => new CoopHud(host),
};

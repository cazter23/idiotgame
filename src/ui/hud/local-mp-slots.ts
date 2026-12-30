import type { PowerKind } from '../../sim/powers';
import type { PlayerSlot } from '../../sim/coop';
import { actorPowerHints, type ActorPowerHints } from '../coop-input';
import { getPowerMeta } from '../power-meta';
import { el } from './dom';
import type { HudPluginHost } from './mode-plugin';

type Owner = PlayerSlot | 'both';
const badges = new WeakMap<HTMLElement, HTMLElement>();

export function addOwnerBadge(slot: HTMLElement) {
  const badge = el('span', 'coop-owner-badge', slot);
  badge.hidden = true;
  badge.setAttribute('aria-hidden', 'true');
  badges.set(slot, badge);
}

function setSlotHint(hintEl: HTMLElement | undefined, p1Text: string, p2Text: string, owner: Owner) {
  if (!hintEl) return;
  if (owner === 1) {
    hintEl.classList.remove('is-dual');
    hintEl.textContent = p1Text;
    return;
  }
  if (owner === 2) {
    hintEl.classList.remove('is-dual');
    hintEl.textContent = p2Text;
    return;
  }
  if (p1Text === p2Text) {
    hintEl.classList.remove('is-dual');
    hintEl.textContent = p1Text;
    return;
  }
  hintEl.classList.add('is-dual');
  const k1 = document.createElement('span');
  k1.className = 'mp-key is-p1';
  k1.textContent = p1Text;
  const sep = document.createElement('span');
  sep.className = 'mp-key-sep';
  sep.textContent = '/';
  const k2 = document.createElement('span');
  k2.className = 'mp-key is-p2';
  k2.textContent = p2Text;
  hintEl.replaceChildren(k1, sep, k2);
}

export class LocalMpSlots {
  private lastOwnerKey: string | undefined;
  private lastHintKey: string | undefined;

  constructor(private readonly host: HudPluginHost) {}

  invalidate() {
    this.lastOwnerKey = undefined;
    this.lastHintKey = undefined;
  }

  hideBadges() {
    this.invalidate();
    for (const kind of this.host.getLoadout()) {
      const slot = this.host.getPowerSlot(kind);
      const badge = slot && badges.get(slot);
      if (!badge) continue;
      badge.hidden = true;
      badge.textContent = '';
      badge.className = 'coop-owner-badge';
    }
  }

  syncBadges(key: string, ownerFor: (kind: PowerKind) => Owner, guardian = false) {
    if (key === this.lastOwnerKey) return;
    this.lastOwnerKey = key;
    for (const kind of this.host.getLoadout()) {
      const slot = this.host.getPowerSlot(kind);
      const badge = slot && badges.get(slot);
      if (!badge) continue;
      const owner = ownerFor(kind);
      badge.hidden = false;
      badge.textContent = owner === 'both' ? 'P1 · P2' : `P${owner}`;
      badge.className = `coop-owner-badge is-${owner === 'both' ? 'shared' : guardian ? 'p1' : `p${owner}`}`;
    }
  }

  syncHints(
    key: string,
    ownerFor: (kind: PowerKind) => Owner,
    syncTray?: (hints: readonly [ActorPowerHints, ActorPowerHints]) => void,
  ): boolean {
    const config = this.host.getCoopInput();
    if (key === this.lastHintKey) return Boolean(config);
    this.lastHintKey = key;
    if (!config) return false;
    const settings = this.host.getHintSettings();
    const p1 = actorPowerHints(config, 1, settings);
    const p2 = actorPowerHints(config, 2, settings);
    let spotIndex = 0;
    for (const kind of this.host.getLoadout()) {
      const gesture = getPowerMeta(kind).gesture;
      const label = gesture === 'drag' ? 'drag' : spotIndex++ === 0 ? 'spot1' : 'spot2';
      setSlotHint(this.host.getPowerHint(kind), p1[label], p2[label], ownerFor(kind));
    }
    syncTray?.([p1, p2]);
    return true;
  }
}

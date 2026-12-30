import { FRIEND_MODE } from '../../sim/config';
import type { Sim, SimEvent } from '../../sim/sim';
import { actorFriendHints } from '../coop-input';
import type { Input } from '../input';
import { el, elBefore } from './dom';
import { LocalMpSlots } from './local-mp-slots';
import { matchBanner } from './match-banner';
import { gustPreviewCost } from './power-preview';
import type { HudModePlugin, HudModePluginInstance, HudPluginHost } from './mode-plugin';

class FriendHud implements HudModePluginInstance {
  private friendTray: HTMLElement;
  private friendTrayBadge: HTMLElement;
  private friendChipMove: HTMLElement;
  private friendChipJump: HTMLElement;
  private friendChipDive: HTMLElement;
  private friendKeyMove: HTMLElement;
  private friendKeyJump: HTMLElement;
  private friendKeyDive: HTMLElement;
  private friendSunPull: HTMLElement;
  private friendSunPullFill: HTMLElement;
  private friendSunPullLabel: HTMLElement;
  private lastFriendTrayBadge = '';
  private lastFriendJumpCd = false;
  private lastFriendDiveLabel = '';
  private lastFriendDiveCd = false;
  private lastFriendSunPullVisible = false;
  private lastFriendSunPullActive = false;
  private lastFriendSunPullPct = -1;
  private lastFriendSunPullText = '';
  private readonly banner: HTMLElement;
  private readonly slots: LocalMpSlots;

  constructor(private readonly host: HudPluginHost) {
    this.slots = new LocalMpSlots(host);
    this.banner = matchBanner(host);
    this.friendTray = elBefore('div', 'friend-tray', host.root, host.anchors.requisition);
    this.friendTray.hidden = true;
    this.friendTrayBadge = el('span', 'friend-tray-badge', this.friendTray);
    this.friendChipMove = el('span', 'friend-chip is-move', this.friendTray);
    this.friendChipMove.dataset.friendAbility = 'move';
    el('b', '', this.friendChipMove).textContent = 'Move';
    this.friendKeyMove = el('kbd', 'friend-key', this.friendChipMove);
    this.friendChipJump = el('span', 'friend-chip', this.friendTray);
    this.friendChipJump.dataset.friendAbility = 'jump';
    el('b', '', this.friendChipJump).textContent = 'Jump';
    this.friendKeyJump = el('kbd', 'friend-key', this.friendChipJump);
    el('small', '', this.friendChipJump).textContent = 'RDY';
    this.friendChipDive = el('span', 'friend-chip', this.friendTray);
    this.friendChipDive.dataset.friendAbility = 'dive';
    el('b', '', this.friendChipDive).textContent = 'Dive/Hug';
    this.friendKeyDive = el('kbd', 'friend-key', this.friendChipDive);
    el('small', '', this.friendChipDive).textContent = 'RDY';
    this.friendSunPull = el('div', 'friend-sun-pull', this.friendTray);
    this.friendSunPull.hidden = true;
    const sunPullTrack = el('div', 'friend-sun-pull-track', this.friendSunPull);
    this.friendSunPullFill = el('div', 'friend-sun-pull-fill', sunPullTrack);
    this.friendSunPullLabel = el('span', 'friend-sun-pull-label', this.friendSunPull);
    this.friendSunPullLabel.textContent = 'SUN PULL';
  }

  setActive(active: boolean) {
    this.banner.hidden = !active;
    this.banner.classList.toggle('is-friend-mode', active);
    this.friendTray.hidden = !active;
    this.host.root.classList.toggle('is-friend-mode', active);
    if (!active) {
      this.slots.hideBadges();
      this.reset();
    }
  }

  reset() {
    this.banner.textContent = '';
    this.lastFriendTrayBadge = '';
    this.friendTrayBadge.textContent = '';
    this.lastFriendJumpCd = false;
    this.lastFriendDiveLabel = '';
    this.lastFriendDiveCd = false;
    this.lastFriendSunPullVisible = false;
    this.lastFriendSunPullActive = false;
    this.lastFriendSunPullPct = -1;
    this.lastFriendSunPullText = '';
    this.friendChipJump.classList.remove('is-cd');
    this.friendChipDive.classList.remove('is-cd');
    const jumpSmall = this.friendChipJump.querySelector('small');
    if (jumpSmall) jumpSmall.textContent = 'RDY';
    const diveSmall = this.friendChipDive.querySelector('small');
    if (diveSmall) diveSmall.textContent = 'RDY';
    this.friendSunPull.hidden = true;
    this.friendSunPull.classList.remove('is-active');
    this.friendSunPullFill.style.width = '0%';
    this.slots.invalidate();
  }

  onLoadoutChanged() { this.slots.invalidate(); }
  onSettingsChanged() { this.slots.invalidate(); }
  onCoopInputChanged() { this.slots.invalidate(); }

  syncControlHints(sim: Sim) {
    const roles = sim.friendMode;
    if (!roles) return false;
    const config = this.host.getCoopInput();
    if (!config) {
      this.friendKeyMove.textContent = '';
      this.friendKeyJump.textContent = '';
      this.friendKeyDive.textContent = '';
      return false;
    }
    return this.slots.syncHints(`${roles.guardianActor}:${roles.garyActor}`, () => roles.guardianActor, () => {
      const hints = actorFriendHints(config, roles.garyActor);
      this.friendKeyMove.textContent = hints.move;
      this.friendKeyJump.textContent = hints.jump;
      this.friendKeyDive.textContent = hints.dive;
    });
  }

  getGustPreviewCost(sim: Sim, preview?: Input) {
    return gustPreviewCost(sim, preview, sim.friendMode?.guardianActor ?? 1);
  }

  handleEvent(e: SimEvent): boolean {
    switch (e.type) {
      case 'sunPull':
        this.host.queueCallout('SUN PULL!', 'gold', e.x, e.y);
        return true;
      case 'friendIntercept':
        this.host.flashFaithRefund(e.refund);
        this.host.queueCallout(e.refund > 0 ? `INTERCEPTED! +${e.refund}` : 'INTERCEPTED!', 'gold', e.x, e.y);
        return true;
      default:
        return false;
    }
  }

  update(sim: Sim) {
    const f = sim.friend;
    if (!f) return;
    this.slots.syncBadges(String(f.config.guardianActor), () => f.config.guardianActor, true);

    const cfg = f.config;
    const quickTag = cfg.shiftLength === 'quick' ? ' · QUICK' : '';
    const r2Target =
      cfg.round === 2
        ? cfg.round1Clean && cfg.targetDeaths !== undefined
          ? ` · BEAT ${cfg.targetDeaths}☠`
          : ' · MERCY'
        : '';
    const bannerText = `R${cfg.round}/2 · P${cfg.guardianActor} GUARDIAN vs P${cfg.garyActor} GARY${quickTag}${r2Target}`;
    if (bannerText !== this.banner.textContent) this.banner.textContent = bannerText;
    const trayBadge = `P${cfg.garyActor} GARY`;
    if (trayBadge !== this.lastFriendTrayBadge) {
      this.lastFriendTrayBadge = trayBadge;
      this.friendTrayBadge.textContent = trayBadge;
    }

    const jumpOnCd = sim.now < sim.gary.jumpCooldownUntil;
    if (jumpOnCd !== this.lastFriendJumpCd) {
      this.lastFriendJumpCd = jumpOnCd;
      this.friendChipJump.classList.toggle('is-cd', jumpOnCd);
      const small = this.friendChipJump.querySelector('small');
      if (small) small.textContent = jumpOnCd ? 'CD' : 'RDY';
    }

    const diveCdLeft = Math.max(0, sim.gary.diveCooldownUntil - sim.now);
    const diveOnCd = diveCdLeft > 0;
    const diveLabel = diveOnCd ? `${(diveCdLeft / 1000).toFixed(1)}s` : 'RDY';
    if (diveOnCd !== this.lastFriendDiveCd) {
      this.lastFriendDiveCd = diveOnCd;
      this.friendChipDive.classList.toggle('is-cd', diveOnCd);
    }
    if (diveLabel !== this.lastFriendDiveLabel) {
      this.lastFriendDiveLabel = diveLabel;
      const small = this.friendChipDive.querySelector('small');
      if (small) small.textContent = diveLabel;
    }

    const sunPullActive = sim.now < sim.gary.sunPullUntil;
    const warnStartMs = 1500;
    const stallWarning = !sunPullActive && f.stallMs > warnStartMs;
    const showSunPull = sunPullActive || stallWarning;
    if (showSunPull !== this.lastFriendSunPullVisible) {
      this.lastFriendSunPullVisible = showSunPull;
      this.friendSunPull.hidden = !showSunPull;
    }
    if (showSunPull) {
      if (sunPullActive !== this.lastFriendSunPullActive) {
        this.lastFriendSunPullActive = sunPullActive;
        this.friendSunPull.classList.toggle('is-active', sunPullActive);
      }
      const pct = sunPullActive
        ? 100
        : Math.round(
            Math.max(
              0,
              Math.min(1, (f.stallMs - warnStartMs) / Math.max(1, FRIEND_MODE.sunPullDelayMs - warnStartMs)),
            ) * 100,
          );
      if (pct !== this.lastFriendSunPullPct) {
        this.lastFriendSunPullPct = pct;
        this.friendSunPullFill.style.width = `${pct}%`;
      }
      const labelText = sunPullActive ? 'SUN PULL!' : 'SUN PULL';
      if (labelText !== this.lastFriendSunPullText) {
        this.lastFriendSunPullText = labelText;
        this.friendSunPullLabel.textContent = labelText;
      }
    }
  }
}

export const friendHudPlugin: HudModePlugin = {
  id: 'friend',
  mount: (host) => new FriendHud(host),
};

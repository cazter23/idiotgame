import type { AuditorAbilityKind } from '../../sim/auditor-shift';
import { AUDITOR_SHIFT } from '../../sim/config';
import type { PowerKind } from '../../sim/powers';
import type { Sim, SimEvent } from '../../sim/sim';
import { auditorIcon } from '../art';
import type { Input } from '../input';
import { el, elBefore } from './dom';
import { LocalMpSlots } from './local-mp-slots';
import { matchBanner } from './match-banner';
import { gustPreviewCost } from './power-preview';
import type { HudModePlugin, HudModePluginInstance, HudPluginHost } from './mode-plugin';

class AuditorHud implements HudModePluginInstance {
  private auditorBanner: HTMLElement;
  private auditBudget: HTMLElement;
  private auditBudgetFill: HTMLElement;
  private auditBudgetVal: HTMLElement;
  private auditorAimChip: HTMLElement;
  private auditorGraceBanner: HTMLElement;
  private auditorGraceBannerText: HTMLElement;
  private auditor27BStampText: HTMLElement;
  private auditorTray: HTMLElement;
  private auditorTrayBadge: HTMLElement;
  private auditorChipCrosswind: HTMLElement;
  private auditorChipLure: HTMLElement;
  private auditorChip27B: HTMLElement;
  private auditorKeyCrosswind: HTMLElement;
  private auditorKeyLure: HTMLElement;
  private auditorKey27B: HTMLElement;
  private auditorDeniedUntil = 0;
  private lastAuditorBannerText = '';
  private lastAuditBudgetNow = -1;
  private lastAuditBudgetWidth = -1;
  private lastAuditBudgetDenied = false;
  private lastAuditGraceText = '';
  private lastAuditCdText = '';
  private lastAuditorTrayBadge = '';
  private lastAuditorChipMask = -1;
  private lastAuditor27BCdLabel = '';
  private readonly slots: LocalMpSlots;
  private jammedSlot?: HTMLElement;

  constructor(private readonly host: HudPluginHost) {
    this.slots = new LocalMpSlots(host);
    this.auditorBanner = matchBanner(host);
    this.auditorTray = elBefore('div', 'auditor-tray', host.root, host.anchors.requisition);
    this.auditorTray.hidden = true;
    this.auditBudget = el('div', 'auditor-tray-head audit-budget', this.auditorTray);
    this.auditBudget.setAttribute('role', 'meter');
    this.auditBudget.setAttribute('aria-label', 'Audit Budget');
    this.auditBudget.setAttribute('aria-valuemin', '0');
    this.auditBudget.setAttribute('aria-valuemax', String(AUDITOR_SHIFT.budgetMax));
    this.auditorTrayBadge = el('span', 'auditor-tray-badge', this.auditBudget);
    const auditBar = el('div', 'audit-budget-bar', this.auditBudget);
    this.auditBudgetFill = el('div', 'audit-budget-fill', auditBar);
    const budgetMax = Math.max(1, AUDITOR_SHIFT.budgetMax);
    for (const cost of [AUDITOR_SHIFT.crosswindCost, AUDITOR_SHIFT.lureCost, AUDITOR_SHIFT.form27BCost]) {
      const tick = el('div', 'audit-budget-tick', auditBar);
      tick.style.left = `${Math.max(0, Math.min(100, (cost / budgetMax) * 100))}%`;
    }
    this.auditBudgetVal = el('span', 'audit-budget-val', this.auditBudget);
    this.auditBudgetVal.textContent = String(AUDITOR_SHIFT.budgetStart);
    this.auditorAimChip = el('span', 'auditor-aim-chip', this.auditBudget);
    this.auditorAimChip.hidden = true;
    this.auditorAimChip.textContent = 'Arrows Aim · I Snap';

    const auditorCards = el('div', 'auditor-cards', this.auditorTray);
    const makeAuditorChip = (ability: AuditorAbilityKind, label: string, cost: number) => {
      const chip = el('span', 'auditor-chip', auditorCards);
      chip.dataset.auditorAbility = ability;
      chip.innerHTML = auditorIcon(ability);
      chip.append(label);
      const pill = el('span', 'auditor-pill', chip);
      const key = el('kbd', 'auditor-key', pill);
      el('small', '', pill).textContent = String(cost);
      return { chip, key };
    };
    const cw = makeAuditorChip('crosswind', 'Crosswind', AUDITOR_SHIFT.crosswindCost);
    this.auditorChipCrosswind = cw.chip;
    this.auditorKeyCrosswind = cw.key;
    const lure = makeAuditorChip('lure', 'Lure', AUDITOR_SHIFT.lureCost);
    this.auditorChipLure = lure.chip;
    this.auditorKeyLure = lure.key;
    const f27 = makeAuditorChip('form27b', '27B', AUDITOR_SHIFT.form27BCost);
    this.auditorChip27B = f27.chip;
    this.auditorKey27B = f27.key;
    const f27Stamp = el('span', 'auditor-cd-stamp', f27.chip);
    f27Stamp.setAttribute('aria-hidden', 'true');
    this.auditor27BStampText = el('span', '', f27Stamp);
    this.auditorGraceBanner = el('div', 'auditor-grace-banner', auditorCards);
    this.auditorGraceBanner.hidden = true;
    this.auditorGraceBannerText = el('span', '', this.auditorGraceBanner);
  }

  setActive(active: boolean) {
    this.auditorBanner.hidden = !active;
    this.auditorBanner.classList.remove('is-friend-mode');
    this.auditorTray.hidden = !active;
    this.host.root.classList.toggle('is-auditor-shift', active);
    if (!active) {
      this.slots.hideBadges();
      this.reset();
    }
  }

  reset() {
    this.auditorDeniedUntil = 0;
    this.auditBudget.classList.remove('denied');
    this.lastAuditBudgetDenied = false;
    this.lastAuditorBannerText = '';
    this.auditorBanner.textContent = '';
    this.lastAuditBudgetNow = -1;
    this.lastAuditBudgetWidth = -1;
    this.lastAuditGraceText = '';
    this.lastAuditCdText = '';
    this.lastAuditorTrayBadge = '';
    this.lastAuditorChipMask = -1;
    this.lastAuditor27BCdLabel = '';
    this.auditorGraceBanner.hidden = true;
    this.auditorAimChip.hidden = true;
    this.auditor27BStampText.textContent = '';
    this.jammedSlot?.classList.remove('is-auditor-27b');
    this.jammedSlot = undefined;
    this.slots.invalidate();
  }

  onLoadoutChanged() { this.slots.invalidate(); }
  onSettingsChanged() { this.slots.invalidate(); }
  onCoopInputChanged() { this.slots.invalidate(); }

  syncControlHints(sim: Sim) {
    const roles = sim.auditorShift;
    if (!roles) return false;
    const ownsHints = this.slots.syncHints(`${roles.guardianActor}:${roles.auditorActor}`, () => roles.guardianActor, (hints) => {
      const aHints = hints[roles.auditorActor - 1];
      this.auditorKeyCrosswind.textContent = aHints.drag;
      this.auditorKeyLure.textContent = aHints.spot1;
      this.auditorKey27B.textContent = aHints.spot2;
      this.auditorAimChip.hidden = aHints.device !== 'arrows';
      if (aHints.device === 'arrows') {
        this.auditorAimChip.textContent = `${aHints.aim ?? 'Arrows'} Aim · ${aHints.snap ?? 'I'} Snap`;
      }
    });
    if (!ownsHints) {
      this.auditorKeyCrosswind.textContent = '';
      this.auditorKeyLure.textContent = '';
      this.auditorKey27B.textContent = '';
      this.auditorAimChip.hidden = true;
    }
    return ownsHints;
  }

  getGustPreviewCost(sim: Sim, preview?: Input) {
    return gustPreviewCost(sim, preview, sim.auditorShift?.guardianActor ?? 1);
  }

  getSlotSuspendedUntil(sim: Sim, kind: PowerKind): number {
    const jam = sim.auditor?.form27BJammed;
    return jam?.kind === kind ? jam.until : 0;
  }

  handleEvent(e: SimEvent): boolean {
    switch (e.type) {
      case 'gust':
        if (!e.auditor) return false;
        this.pulseAuditor('crosswind', 'translateX(-9px)');
        return true;
      case 'denied':
        if (!e.auditor) return false;
        this.auditorDeniedUntil = performance.now() + 600;
        return true;
      case 'auditorForm27B':
        this.pulseAuditor('form27b', 'translateY(4px) scale(1.12, 0.84)');
        this.host.queueCallout('FORM 27B!', 'ember', e.x, e.y);
        return true;
      case 'auditorLure':
        if (e.kind === 'place') this.pulseAuditor('lure', 'translateY(-7px) rotate(-6deg)');
        else if (e.kind === 'smash') this.host.queueCallout('SIGN SMASHED!', 'gold', e.x, e.y);
        return true;
      default:
        return false;
    }
  }

  private pulseAuditor(ability: AuditorAbilityKind, transform: string) {
    if (this.host.prefersReducedMotion()) return;
    this.auditorTray.querySelectorAll<SVGElement>(`[data-auditor-icon="${ability}"]`).forEach(svg => {
      svg.animate([{ transform: 'none' }, { transform }, { transform: 'none' }], 210);
    });
  }

  update(sim: Sim) {
    const a = sim.auditor;
    if (!a) return;
    this.slots.syncBadges(String(a.config.guardianActor), () => a.config.guardianActor, true);

    // The core uses the deadline for either Form 27B. Only PvP gets the amber stamp.
    if (!this.host.tray.hidden) {
      const jam = a.form27BJammed;
      const slot = jam && jam.until > sim.now ? this.host.getPowerSlot(jam.kind) : undefined;
      if (slot !== this.jammedSlot) {
        this.jammedSlot?.classList.remove('is-auditor-27b');
        this.jammedSlot = slot;
        slot?.classList.add('is-auditor-27b');
      }
    }
    const cfg = a.config;
    const quickTag = cfg.shiftLength === 'quick' ? ' · QUICK' : '';
    const r2Target =
      cfg.round === 2
        ? cfg.round1Clean && cfg.targetDeaths !== undefined
          ? ` · BEAT ${cfg.targetDeaths}☠`
          : ' · MERCY'
        : '';
    const bannerText = `R${cfg.round}/2 · P${cfg.guardianActor} GUARDIAN vs P${cfg.auditorActor} AUDITOR${quickTag}${r2Target}`;
    if (bannerText !== this.lastAuditorBannerText) {
      this.lastAuditorBannerText = bannerText;
      this.auditorBanner.textContent = bannerText;
    }

    const budgetMax = Math.max(1, AUDITOR_SHIFT.budgetMax);
    const budgetNow = Math.round(a.budget);
    if (budgetNow !== this.lastAuditBudgetNow) {
      this.lastAuditBudgetNow = budgetNow;
      this.auditBudget.setAttribute('aria-valuenow', String(budgetNow));
      this.auditBudgetVal.textContent = String(budgetNow);
    }
    const widthPct = Math.round(Math.max(0, Math.min(100, (a.budget / budgetMax) * 100)) * 10) / 10;
    if (widthPct !== this.lastAuditBudgetWidth) {
      this.lastAuditBudgetWidth = widthPct;
      this.auditBudgetFill.style.width = `${widthPct}%`;
    }

    const graceLeft = Math.max(0, a.spawnGraceUntil - sim.now);
    const graceText = graceLeft > 0 ? `SPAWN GRACE · ${Math.ceil(graceLeft / 1000)}s` : '';
    if (graceText !== this.lastAuditGraceText) {
      this.lastAuditGraceText = graceText;
      this.auditorGraceBanner.hidden = !graceText;
      if (graceText) this.auditorGraceBannerText.textContent = graceText;
    }

    const cdLeft = Math.max(0, a.form27BCooldownUntil - sim.now);
    const cdText = cdLeft > 0 ? `CD ${Math.ceil(cdLeft / 1000)}s` : '';
    if (cdText !== this.lastAuditCdText) {
      this.lastAuditCdText = cdText;
      this.auditor27BStampText.textContent = cdText;
    }

    const denied = performance.now() < this.auditorDeniedUntil;
    if (denied !== this.lastAuditBudgetDenied) {
      this.lastAuditBudgetDenied = denied;
      this.auditBudget.classList.toggle('denied', denied);
    }

    const trayBadge = `P${cfg.auditorActor} AUDITOR`;
    if (trayBadge !== this.lastAuditorTrayBadge) {
      this.lastAuditorTrayBadge = trayBadge;
      this.auditorTrayBadge.textContent = trayBadge;
    }

    const inGrace = graceLeft > 0;
    const onCd = cdLeft > 0;
    const mask =
      (inGrace ? 1 : 0) |
      (a.budget < AUDITOR_SHIFT.crosswindCost ? 2 : 0) |
      (a.budget < AUDITOR_SHIFT.lureCost ? 4 : 0) |
      (a.budget < AUDITOR_SHIFT.form27BCost ? 8 : 0) |
      (onCd ? 16 : 0);
    if (mask !== this.lastAuditorChipMask) {
      this.lastAuditorChipMask = mask;
      this.auditorTray.classList.toggle('is-grace', inGrace);
      this.auditorChipCrosswind.classList.toggle('is-depleted', inGrace || Boolean(mask & 2));
      this.auditorChipLure.classList.toggle('is-depleted', inGrace || Boolean(mask & 4));
      this.auditorChip27B.classList.toggle('is-depleted', inGrace || onCd || Boolean(mask & 8));
      this.auditorChip27B.classList.toggle('is-cd', onCd);
    }
    const cdChipLabel = onCd ? `${Math.ceil(cdLeft / 1000)}s` : String(AUDITOR_SHIFT.form27BCost);
    if (cdChipLabel !== this.lastAuditor27BCdLabel) {
      this.lastAuditor27BCdLabel = cdChipLabel;
      const small = this.auditorChip27B.querySelector('small');
      if (small) small.textContent = cdChipLabel;
    }
  }
}

export const auditorHudPlugin: HudModePlugin = {
  id: 'auditor',
  mount: (host) => new AuditorHud(host),
};

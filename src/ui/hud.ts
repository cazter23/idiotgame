import type { Sim, SimEvent, SynergyKind } from '../sim/sim';
import type { CitationDef } from '../sim/citations';
import type { Renderer } from '../render/renderer';
import type { Input } from './input';
import { AUDITOR_SHIFT, ENERGY, POWERS, SHRINES, WIPEOUT } from '../sim/config';
import { DEFAULT_LOADOUT, gustStrength, type PowerKind } from '../sim/powers';
import { powerOwner } from '../sim/coop';
import {
  getPowerMeta,
  loadoutMeta,
  loadoutSpotPowers,
  slotHudKeyHint,
  type PowerMeta,
} from './power-meta';
import {
  evaluateSplitDelta,
  formatSplitDelta,
  formatSprintTime,
  sprintMedalForTime,
  type SprintMedal,
  type SprintRecord,
} from './run-records';
import { DEFAULT_KEYBINDS } from './settings';
import { TutorialOverlay } from './tutorial';
import type { TutorialKeyCopy, TutorialResetOptions } from './tutorial-state';
import './hud.css';

/** HTML overlay: Faith meter, stats, messages, Gary's speech bubble, tutorial memos, and the death card. */
export class Hud {
  private root: HTMLElement;
  private readonly host: HTMLElement;
  private readonly cinemascopeTop: HTMLElement;
  private readonly cinemascopeBottom: HTMLElement;
  private readonly cinemascopeSkip: HTMLButtonElement;
  private cinemascopeActive = false;
  private faithFill: HTMLElement;
  private faithCap: HTMLElement;
  private faithCostPreview: HTMLElement;
  private faith: HTMLElement;
  private faithBar: HTMLElement;
  private faithRefundPip: HTMLElement;
  private auditorBanner: HTMLElement;
  private auditBudget: HTMLElement;
  private auditBudgetFill: HTMLElement;
  private auditGracePill: HTMLElement;
  private auditCdPill: HTMLElement;
  private auditorTray: HTMLElement;
  private auditorTrayBadge: HTMLElement;
  private auditorChipCrosswind: HTMLElement;
  private auditorChipLure: HTMLElement;
  private auditorChip27B: HTMLElement;
  private auditorDeniedUntil = 0;
  private lastAuditorActive = false;
  private lastAuditorBannerText = '';
  private lastAuditBudgetNow = -1;
  private lastAuditBudgetWidth = -1;
  private lastAuditBudgetDenied = false;
  private lastAuditGraceText = '';
  private lastAuditCdText = '';
  private lastAuditorTrayBadge = '';
  private lastAuditorChipMask = -1;
  private lastAuditor27BCdLabel = '';
  private faithFlashTimer: number | undefined;
  private faithRefundTimer: number | undefined;
  private devotionBadge: HTMLElement;
  private ascent: HTMLElement;
  private ascentGhost: HTMLElement;
  private altitude: HTMLElement;
  private stats: HTMLElement;
  private msg: HTMLElement;
  private bubble: HTMLElement;
  private drown: HTMLElement;
  private drownFill: HTMLElement;
  private resortRim: HTMLElement;
  private card: HTMLElement;
  private cardTitle: HTMLElement;
  private cardSub: HTMLElement;
  private cardHint: HTMLElement;
  private sprintHud: HTMLElement;
  private sprintClock: HTMLElement;
  private sprintTimer: HTMLElement;
  private sprintPace: HTMLElement;
  private sprintZeal: HTMLElement;
  private sprintZealTrack: HTMLElement;
  private sprintZealFill: HTMLElement;
  private sprintZealMult: HTMLElement;
  private sprintBadge: HTMLElement;
  private splitToast: HTMLElement;
  private splitToastTimer: number | undefined;
  private sprintRef: SprintRecord | null = null;
  private calloutLayer: HTMLElement;
  private pendingCallouts: Array<{ text: string; tone: 'gold' | 'sky' | 'ember'; x: number; y: number }> = [];
  private lastPaceMedal: SprintMedal | null | undefined = undefined;
  private sprintMode = false;
  private sprintOneLife = false;
  private controls: HTMLElement;
  private gustHint?: HTMLElement;
  private gustLabel = 'Drag';
  private readonly slotHints: Array<HTMLElement | undefined> = [];
  private readonly powerSlots = new Map<PowerKind, HTMLElement>();
  private readonly slotCosts = new Map<PowerKind, HTMLElement>();
  private readonly coopBadges = new Map<PowerKind, HTMLElement>();
  private coopBadgeKey = '';
  private readonly faithTicks: HTMLElement[] = [];
  private loadoutPowers: PowerMeta[] = [];
  private spotPowers: PowerMeta[] = [];
  private loadoutKey: string | null = null;
  private lastEnergyMax = -1;
  private lastTuningCosts: number[] = [];
  private spotLabels: string[] = [
    slotHudKeyHint(0, DEFAULT_KEYBINDS),
    slotHudKeyHint(1, DEFAULT_KEYBINDS),
  ];
  private lastSwapMousePowers = false;
  // Dirty-flag caches to avoid redundant per-frame DOM writes and allocations.
  private lastFaithNow = -1;
  private lastFaithMax = -1;
  private lastFaithWidth = -1;
  private lastFaithCapped = false;
  private lastFaithCapPct = -1;
  private lastFaithLow = false;
  private lastFaithDenied = false;
  private lastDivineFlow = false;
  private lastZealPct = -1;
  private lastZealNow = -1;
  private lastZealMax = false;
  private lastZealHot = false;
  private lastSprintModMask = -1;
  private lastSprintWon = false;
  private lastSprintStopped = false;
  private lastSprintPaceHidden = true;
  private lastDevotionStreak = 0;
  private lastDevotionTier = 0;
  private lastPreviewVisible = false;
  private lastPreviewLeft = -1;
  private lastPreviewWidth = -1;
  private lastPreviewOver = false;
  private lastAscentPct = -1;
  private lastGhostVisible = false;
  private lastGhostPct = -1;
  private lastMsgShow = false;
  private lastSpeaking = false;
  private lastBubbleShout = false;
  private lastBubbleX = NaN;
  private lastBubbleY = NaN;
  private lastRimOpacity = '0';
  private lastRimStorm = false;
  private lastSinking = false;
  private lastQuicksand = false;
  private lastDrownPct = -1;
  private lastDrownX = NaN;
  private lastDrownY = NaN;
  private lastDeskLabel: string | null = null;
  private readonly slotState = new Map<PowerKind, { suspended: boolean; form27b: boolean; auditor27b: boolean; depleted: boolean; label: string | null }>();
  private readonly citationLayer: HTMLElement;
  private readonly requisitionBtn: HTMLButtonElement;
  private activeCitation: HTMLElement | null = null;
  private citationQueue: Array<{ citation: CitationDef; trophyName: string | null }> = [];

  // Compatibility accessors for tests/settings.test.ts (outside Track 3C's owned files).
  get gustCost() { return this.slotCosts.get('gust')!; }
  get earthCost() { return this.slotCosts.get('earth')!; }
  get boulderCost() { return this.slotCosts.get('boulder')!; }
  private tutorial: TutorialOverlay;
  private reducedMotion = false;
  private deniedUntil = 0;
  private readonly captionLayer: HTMLElement;
  private soundCaptions = false;
  private readonly captionLastShown = new Map<string, number>();
  private readonly captionTimers = new Set<number>();

  constructor(
    parent: HTMLElement,
    private readonly onCitationStamp: () => void = () => {},
    private readonly onOpenRequisition: () => void = () => {},
    private readonly onSkipFinale: () => void = () => {},
  ) {
    this.host = parent;
    this.root = el('div', 'hud', parent);
    this.cinemascopeTop = el('div', 'cinemascope-bar is-top', this.root);
    this.cinemascopeTop.setAttribute('aria-hidden', 'true');
    this.cinemascopeBottom = el('div', 'cinemascope-bar is-bottom', this.root);
    this.cinemascopeBottom.setAttribute('aria-hidden', 'true');
    this.cinemascopeSkip = document.createElement('button');
    this.cinemascopeSkip.type = 'button';
    this.cinemascopeSkip.className = 'cinemascope-skip';
    this.cinemascopeSkip.hidden = true;
    this.cinemascopeSkip.innerHTML = '<kbd>Space</kbd> / <kbd>Click</kbd> Skip';
    this.cinemascopeSkip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSkipFinale();
    });
    this.root.appendChild(this.cinemascopeSkip);
    this.resortRim = el('div', 'resort-rim', this.root);
    this.resortRim.setAttribute('aria-hidden', 'true');
    this.citationLayer = el('div', 'citation-toast-layer', this.root);
    const top = el('div', 'hud-top', this.root);
    const faithRow = el('div', 'faith-row', top);
    this.faith = el('div', 'faith', faithRow);
    el('span', 'faith-label', this.faith).textContent = 'FAITH';
    const barWrap = el('div', 'faith-wrap', this.faith);
    const bar = el('div', 'faith-bar', barWrap);
    this.faithBar = bar;
    this.faith.setAttribute('role', 'meter');
    this.faith.setAttribute('aria-label', 'Faith');
    this.faithFill = el('div', 'faith-fill', bar);
    this.faithCap = el('div', 'faith-cap', bar);
    this.faithCap.hidden = true;
    this.faithCap.setAttribute('aria-hidden', 'true');
    this.faithCostPreview = el('div', 'faith-preview', bar);
    this.faithRefundPip = el('span', 'faith-refund-pip', this.faith);
    this.faithRefundPip.setAttribute('aria-hidden', 'true');
    this.devotionBadge = el('div', 'devotion-badge', faithRow);
    this.devotionBadge.hidden = true;
    this.devotionBadge.setAttribute('role', 'status');
    this.auditBudget = el('div', 'audit-budget', faithRow);
    this.auditBudget.hidden = true;
    this.auditBudget.setAttribute('role', 'meter');
    this.auditBudget.setAttribute('aria-label', 'Audit Budget');
    this.auditBudget.setAttribute('aria-valuemin', '0');
    this.auditBudget.setAttribute('aria-valuemax', String(AUDITOR_SHIFT.budgetMax));
    el('span', 'audit-budget-label', this.auditBudget).textContent = 'AUDIT';
    const auditBar = el('div', 'audit-budget-bar', this.auditBudget);
    this.auditBudgetFill = el('div', 'audit-budget-fill', auditBar);
    this.auditGracePill = el('span', 'audit-pill is-grace', this.auditBudget);
    this.auditGracePill.hidden = true;
    this.auditCdPill = el('span', 'audit-pill is-cd', this.auditBudget);
    this.auditCdPill.hidden = true;
    this.auditorBanner = el('div', 'auditor-banner', this.root);
    this.auditorBanner.hidden = true;
    this.auditorBanner.setAttribute('role', 'status');
    this.stats = el('div', 'stats', top);
    this.sprintHud = el('div', 'sprint-hud', top);
    this.sprintHud.hidden = true;
    const sprintClock = el('div', 'sprint-clock', this.sprintHud);
    this.sprintClock = sprintClock;
    this.sprintTimer = el('div', 'sprint-timer', sprintClock);
    this.sprintTimer.textContent = '0:00.00';
    this.sprintPace = el('span', 'sprint-pace', sprintClock);
    this.sprintPace.hidden = true;
    this.sprintZeal = el('div', 'sprint-zeal', this.sprintHud);
    const zealLabel = el('span', 'sprint-zeal-label', this.sprintZeal);
    zealLabel.textContent = 'ZEAL';
    this.sprintZealTrack = el('div', 'sprint-zeal-track', this.sprintZeal);
    this.sprintZealTrack.setAttribute('role', 'meter');
    this.sprintZealTrack.setAttribute('aria-label', 'Zeal');
    this.sprintZealTrack.setAttribute('aria-valuemin', '0');
    this.sprintZealTrack.setAttribute('aria-valuemax', '100');
    this.sprintZealTrack.setAttribute('aria-valuenow', '0');
    this.sprintZealFill = el('div', 'sprint-zeal-fill', this.sprintZealTrack);
    this.sprintZealMult = el('span', 'sprint-zeal-mult', this.sprintZeal);
    this.sprintZealMult.textContent = '1.2×';
    this.sprintBadge = el('div', 'sprint-badge', this.sprintHud);
    this.sprintBadge.hidden = true;
    this.splitToast = el('div', 'sprint-split-toast', this.sprintHud);
    this.splitToast.hidden = true;
    this.splitToast.setAttribute('role', 'status');
    const route = el('div', 'route', this.root);
    const ascent = el('div', 'ascent', route);
    this.ascent = el('div', 'ascent-fill', ascent);
    this.ascentGhost = el('span', 'ascent-ghost', ascent);
    this.ascentGhost.hidden = true;
    this.ascentGhost.setAttribute('aria-hidden', 'true');
    this.altitude = el('div', 'altitude', route);
    this.msg = el('div', 'msg', this.root);
    this.calloutLayer = el('div', 'callout-layer', this.root);
    this.calloutLayer.setAttribute('aria-hidden', 'true');
    this.bubble = el('div', 'bubble', this.root);
    this.drown = el('div', 'drown', this.root);
    this.drownFill = el('div', 'drown-fill', this.drown);
    this.card = el('div', 'card', this.root);
    this.cardTitle = el('div', 'card-title', this.card);
    this.cardSub = el('div', 'card-sub', this.card);
    this.cardHint = el('div', 'card-hint', this.card);
    this.cardHint.hidden = true;
    for (const notice of [this.bubble, this.card, this.msg]) notice.setAttribute('role', 'status');
    this.controls = el('div', 'controls', this.root);
    this.auditorTray = el('div', 'auditor-tray', this.root);
    this.auditorTray.hidden = true;
    this.auditorTrayBadge = el('span', 'auditor-tray-badge', this.auditorTray);
    this.auditorChipCrosswind = el('span', 'auditor-chip', this.auditorTray);
    this.auditorChipCrosswind.dataset.auditorAbility = 'crosswind';
    this.auditorChipCrosswind.innerHTML = `<b>Crosswind</b><small>${AUDITOR_SHIFT.crosswindCost}</small>`;
    this.auditorChipLure = el('span', 'auditor-chip', this.auditorTray);
    this.auditorChipLure.dataset.auditorAbility = 'lure';
    this.auditorChipLure.innerHTML = `<b>Lure</b><small>${AUDITOR_SHIFT.lureCost}</small>`;
    this.auditorChip27B = el('span', 'auditor-chip', this.auditorTray);
    this.auditorChip27B.dataset.auditorAbility = 'form27b';
    this.auditorChip27B.innerHTML = `<b>27B</b><small>${AUDITOR_SHIFT.form27BCost}</small>`;
    this.requisitionBtn = document.createElement('button');
    this.requisitionBtn.type = 'button';
    this.requisitionBtn.className = 'requisition-pill';
    this.requisitionBtn.hidden = true;
    this.requisitionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOpenRequisition();
    });
    this.root.appendChild(this.requisitionBtn);
    this.captionLayer = el('div', 'sound-captions', this.root);
    this.captionLayer.hidden = true;
    this.captionLayer.setAttribute('aria-live', 'polite');
    this.captionLayer.setAttribute('aria-label', 'Sound captions');
    this.tutorial = new TutorialOverlay(this.root);
    this.setLoadout(DEFAULT_LOADOUT);
  }

  /** Rebuild the HUD power badges and Faith cost ticks for the active loadout. */
  setLoadout(loadout: readonly PowerKind[]) {
    // Fast-path: identical elements avoids allocating metas/strings while staying immune to in-place mutations.
    if (this.loadoutPowers.length === loadout.length) {
      let same = true;
      for (let i = 0; i < loadout.length; i++) {
        if (this.loadoutPowers[i].kind !== loadout[i]) {
          same = false;
          break;
        }
      }
      if (same) {
        this.syncTuning();
        return;
      }
    }
    const metas = loadoutMeta(loadout);
    const key = metas.map((meta) => meta.kind).join('|');
    if (key === this.loadoutKey) {
      this.syncTuning();
      this.syncTutorialKeyCopy();
      return;
    }
    this.loadoutKey = key;
    this.loadoutPowers = metas;
    const spots = loadoutSpotPowers(loadout);
    this.spotPowers = spots;

    for (const tick of this.faithTicks) tick.remove();
    this.faithTicks.length = 0;
    for (let i = 0; i < spots.length; i++) this.faithTicks.push(el('div', 'faith-tick', this.faithBar));

    this.controls.replaceChildren();
    this.gustHint = undefined;
    this.slotHints.length = 0;
    this.slotCosts.clear();
    this.powerSlots.clear();
    this.coopBadges.clear();
    this.coopBadgeKey = '';
    this.slotState.clear();
    let spotIndex = 0;
    for (const meta of metas) {
      const span = el('span', '', this.controls);
      span.dataset.powerSlot = meta.kind;
      this.powerSlots.set(meta.kind, span);
      this.slotState.set(meta.kind, { suspended: false, form27b: false, auditor27b: false, depleted: false, label: null });
      span.innerHTML = meta.icon();
      span.append(meta.label);
      const b = el('b', '', span);
      if (meta.gesture === 'drag') {
        const hint = el('em', 'key-hint', b);
        hint.textContent = this.gustLabel;
        this.gustHint = hint;
        b.append(' ');
      } else {
        const idx = spotIndex++;
        if (idx === 0 || idx === 1) {
          const hint = el('em', 'key-hint', b);
          hint.textContent = this.spotLabels[idx] ?? slotHudKeyHint(idx, DEFAULT_KEYBINDS);
          this.slotHints[idx] = hint;
          b.append(' ');
        }
      }
      const cost = el('small', '', b);
      this.slotCosts.set(meta.kind, cost);
      const badge = el('span', 'coop-owner-badge', span);
      badge.hidden = true;
      badge.setAttribute('aria-hidden', 'true');
      this.coopBadges.set(meta.kind, badge);
    }
    this.lastEnergyMax = -1;
    this.lastTuningCosts.length = 0;
    this.syncTuning();
    this.syncTutorialKeyCopy();
  }

  applySettings(opts: {
    hudControls: boolean;
    reducedMotion: boolean;
    gustLabel?: string;
    earthLabel: string;
    boulderLabel: string;
    swapMousePowers: boolean;
    soundCaptions?: boolean;
    reduceFlashes?: boolean;
    highContrast?: boolean;
    colorblindSafe?: boolean;
    largeText?: boolean;
  }) {
    this.controls.hidden = !opts.hudControls;
    this.reducedMotion = opts.reducedMotion;
    if (opts.reduceFlashes !== undefined) this.host.classList.toggle('reduce-flashes', opts.reduceFlashes);
    if (opts.highContrast !== undefined) this.host.classList.toggle('high-contrast', opts.highContrast);
    if (opts.colorblindSafe !== undefined) this.host.classList.toggle('colorblind-safe', opts.colorblindSafe);
    if (opts.largeText !== undefined) this.host.classList.toggle('large-text', opts.largeText);
    if (opts.soundCaptions !== undefined) {
      this.soundCaptions = opts.soundCaptions;
      this.captionLayer.hidden = !opts.soundCaptions;
      if (!opts.soundCaptions) this.clearSoundCaptions();
    }
    this.citationLayer.classList.toggle('reduced-motion', opts.reducedMotion);
    this.gustLabel = opts.gustLabel ?? 'Drag';
    if (this.gustHint) this.gustHint.textContent = this.gustLabel;
    this.spotLabels = [opts.earthLabel, opts.boulderLabel];
    this.lastSwapMousePowers = opts.swapMousePowers;
    for (let i = 0; i < this.slotHints.length; i++) {
      const hint = this.slotHints[i];
      if (hint) hint.textContent = this.spotLabels[i] ?? '';
    }
    this.syncTutorialKeyCopy();
  }

  /** Rebuild tutorial/death-tip key tokens from the equipped spot loadout and current slot labels. */
  private syncTutorialKeyCopy() {
    const copy: TutorialKeyCopy = {
      earth: this.spotLabels[0] ?? '',
      boulder: this.spotLabels[1] ?? '',
      earthMouse: this.lastSwapMousePowers ? 'Middle-click' : 'Right-click',
      boulderMouse: this.lastSwapMousePowers ? ' or Right-click' : '',
      isTouch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    };
    for (let i = 0; i < this.spotPowers.length && i < 2; i++) {
      const power = this.spotPowers[i].kind;
      const label = this.spotLabels[i] ?? '';
      const rawMouse = i === 0
        ? (this.lastSwapMousePowers ? 'Middle-click' : 'Right-click')
        : (this.lastSwapMousePowers ? 'Right-click' : '');
      const inlineMouse = rawMouse ? ` or ${rawMouse}` : '';
      if (power === 'earth') {
        copy.earth = label;
        copy.earthMouse = rawMouse;
      } else if (power === 'boulder') {
        copy.boulder = label;
        copy.boulderMouse = inlineMouse;
      } else if (power === 'nimbus') {
        copy.nimbus = label;
        copy.nimbusMouse = inlineMouse;
      } else if (power === 'tether') {
        copy.tether = label;
        copy.tetherMouse = inlineMouse;
      } else if (power === 'chrono') {
        copy.chrono = label;
        copy.chronoMouse = inlineMouse;
      }
    }
    this.tutorial.applyKeyCopy(copy);
  }

  /** Queue a non-blocking HR stamp. reset() deliberately leaves this queue alone across auto-restarts. */
  showCitationToast(citation: CitationDef, trophyName?: string | null) {
    this.citationQueue.push({ citation, trophyName: trophyName ?? null });
    if (!this.activeCitation) this.showNextCitation();
  }

  private showNextCitation() {
    const next = this.citationQueue.shift();
    if (!next) return;
    const toast = el('div', 'citation-toast', this.citationLayer);
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    const stamp = el('span', 'citation-toast-stamp', toast);
    stamp.setAttribute('aria-hidden', 'true');
    stamp.textContent = 'HR';
    const copy = el('span', 'citation-toast-copy', toast);
    el('small', 'citation-toast-eyebrow', copy).textContent = `CITATION · +${next.citation.rewardStars} ★`;
    el('b', 'citation-toast-title', copy).textContent = next.citation.title.toUpperCase();
    el('span', 'citation-toast-skin', copy).textContent = next.trophyName
      ? `Unlocked: ${next.trophyName}`
      : 'Credited to Heaven HR Locker';
    this.activeCitation = toast;
    this.onCitationStamp();
    window.setTimeout(() => {
      toast.remove();
      if (this.activeCitation === toast) this.activeCitation = null;
      this.showNextCitation();
    }, 3600);
  }

  /** Toggle Mt. Audacity's 9% cinemascope letterbox bars, HUD fade, and Skip hint. */
  setCinemascope(active: boolean) {
    if (this.cinemascopeActive === active) return;
    this.cinemascopeActive = active;
    this.root.classList.toggle('is-cinemascope', active);
    this.host.classList.toggle('is-cinemascope', active);
    this.cinemascopeSkip.hidden = !active;
  }

  reset(sim?: Sim, keepTutorialDismissed = false, tutorialOpts?: TutorialResetOptions) {
    this.clearSoundCaptions();
    this.setCinemascope(false);
    this.card.classList.remove('show');
    this.cardHint.hidden = true;
    this.msg.classList.remove('show');
    this.deniedUntil = 0;
    this.auditorDeniedUntil = 0;
    this.faith.classList.remove('denied', 'is-refund');
    this.auditBudget.classList.remove('denied');
    this.lastAuditBudgetDenied = false;
    this.lastAuditorActive = false;
    this.lastAuditorBannerText = '';
    this.lastAuditBudgetNow = -1;
    this.lastAuditBudgetWidth = -1;
    this.lastAuditGraceText = '';
    this.lastAuditCdText = '';
    this.lastAuditorTrayBadge = '';
    this.lastAuditorChipMask = -1;
    this.lastAuditor27BCdLabel = '';
    this.auditorBanner.hidden = true;
    this.auditBudget.hidden = true;
    this.auditGracePill.hidden = true;
    this.auditCdPill.hidden = true;
    this.auditorTray.hidden = true;
    this.root.classList.remove('is-auditor-shift');
    if (this.faithFlashTimer !== undefined) {
      window.clearTimeout(this.faithFlashTimer);
      this.faithFlashTimer = undefined;
    }
    if (this.faithRefundTimer !== undefined) {
      window.clearTimeout(this.faithRefundTimer);
      this.faithRefundTimer = undefined;
    }
    this.faithRefundPip.classList.remove('show', 'is-reduced');
    this.faithRefundPip.textContent = '';
    this.faithBar.classList.remove('is-divine-flow');
    this.lastDivineFlow = false;
    this.lastFaithDenied = false;
    this.devotionBadge.hidden = true;
    this.devotionBadge.textContent = '';
    this.devotionBadge.className = 'devotion-badge';
    this.lastDevotionStreak = 0;
    this.lastDevotionTier = 0;
    this.coopBadgeKey = '';
    this.bubble.classList.remove('show', 'shout');
    this.bubble.textContent = '';
    this.bubble.style.transform = '';
    this.lastSpeaking = false;
    this.lastBubbleShout = false;
    this.lastBubbleX = NaN;
    this.lastBubbleY = NaN;
    this.drown.classList.remove('show', 'is-quicksand');
    this.drown.style.transform = '';
    this.drownFill.style.width = '';
    this.lastSinking = false;
    this.lastQuicksand = false;
    this.lastDrownPct = -1;
    this.lastDrownX = NaN;
    this.lastDrownY = NaN;
    this.lastMsgShow = false;
    this.resortRim.style.opacity = '0';
    this.resortRim.classList.remove('is-storm');
    this.lastRimOpacity = '0';
    this.lastRimStorm = false;
    this.faithCap.hidden = true;
    this.lastFaithCapped = false;
    this.lastFaithCapPct = -1;
    this.faithCostPreview.style.display = 'none';
    this.lastPreviewVisible = false;
    this.sprintTimer.textContent = '0:00.00';
    this.sprintClock.classList.remove('is-finished', 'is-stopped');
    this.lastSprintWon = false;
    this.lastSprintStopped = false;
    this.sprintPace.hidden = true;
    this.lastSprintPaceHidden = true;
    this.sprintPace.textContent = '';
    this.sprintPace.className = 'sprint-pace';
    this.lastPaceMedal = undefined;
    this.pendingCallouts.length = 0;
    this.calloutLayer.replaceChildren();
    this.sprintZealFill.style.width = '0%';
    this.sprintZealFill.classList.remove('is-max', 'is-hot');
    this.sprintZeal.classList.remove('is-max', 'is-hot');
    this.sprintZealTrack.setAttribute('aria-valuenow', '0');
    this.sprintZealMult.textContent = '1.2×';
    this.lastZealPct = 0;
    this.lastZealNow = 0;
    this.lastZealMax = false;
    this.lastZealHot = false;
    this.sprintBadge.hidden = true;
    this.sprintBadge.textContent = '';
    this.lastSprintModMask = -1;
    if (this.splitToastTimer !== undefined) {
      window.clearTimeout(this.splitToastTimer);
      this.splitToastTimer = undefined;
    }
    this.splitToast.hidden = true;
    this.splitToast.className = 'sprint-split-toast';
    this.splitToast.textContent = '';
    this.sprintRef = null;
    this.ascentGhost.hidden = true;
    this.lastGhostVisible = false;
    this.lastGhostPct = -1;
    this.requisitionBtn.hidden = true;
    this.lastDeskLabel = null;
    if (sim) {
      this.sprintMode = sim.mode === 'sprint';
      this.sprintOneLife = this.sprintMode && Boolean(sim.modifiers.ironGary);
      this.sprintHud.hidden = !this.sprintMode;
      this.setLoadout(sim.loadout);
      this.syncNewPowerHighlights(tutorialOpts?.equipmentHint ?? null);
      this.tutorial.reset(sim, keepTutorialDismissed, tutorialOpts);
    }
  }

  /** Saved PB splits/best segments used to colour live Sunset Sprint split toasts. */
  setSprintReference(record: SprintRecord | null) {
    this.sprintRef = record;
  }

  onEvents(events: SimEvent[], now = 0, sim?: Sim) {
    if (sim) this.syncSprintMode(sim);
    this.tutorial.onEvents(events, now);
    for (const e of events) {
      this.maybeShowSoundCaption(e);
      switch (e.type) {
        case 'gust':
          this.pulse('gust');
          break;
        case 'pillar':
          this.pulse('earth');
          break;
        case 'boulderLanded':
          if (e.god) this.pulse('boulder');
          break;
        case 'nimbusSpawn':
          this.clearNewPowerHighlight('nimbus');
          this.pulse('nimbus');
          break;
        case 'nimbusBounce':
          this.pulse('nimbus', getPowerMeta('nimbus').secondaryPulseTransform);
          break;
        case 'tetherSpawn':
          this.clearNewPowerHighlight('tether');
          this.pulse('tether');
          break;
        case 'tetherLatch':
        case 'tetherSlingshot':
          this.pulse('tether', getPowerMeta('tether').secondaryPulseTransform);
          break;
        case 'chronoSpawn':
          this.clearNewPowerHighlight('chrono');
          this.pulse('chrono');
          break;
        case 'chronoPop':
        case 'chronoBank':
          this.pulse('chrono', getPowerMeta('chrono').secondaryPulseTransform);
          break;
        case 'alleyOop':
          this.pendingCallouts.push({
            text: this.sprintMode ? 'ALLEY-OOP! +ZEAL' : 'ALLEY-OOP!',
            tone: 'gold',
            x: e.x,
            y: e.y,
          });
          break;
        case 'synergy': {
          this.flashFaithRefund(e.refund);
          this.pendingCallouts.push({
            text: `${SYNERGY_CALLOUTS[e.kind]} +${e.refund}`,
            tone: 'gold',
            x: e.x,
            y: e.y,
          });
          break;
        }
        case 'tailwind':
          this.pendingCallouts.push({ text: 'TAILWIND! +ZEAL', tone: 'ember', x: e.x, y: e.y });
          break;
        case 'featherLanding':
          this.pendingCallouts.push({ text: 'FEATHER LANDING!', tone: 'sky', x: e.x, y: e.y });
          break;
        case 'clutchSave':
          this.flashFaithRefund(e.refund);
          this.pendingCallouts.push({ text: `CLUTCH! +${e.refund}`, tone: 'gold', x: e.x, y: e.y });
          break;
        case 'iceSurf':
          // Resort ramps use the spray effect while Gary announces the trick.
          if (sim?.winter?.ride || sim?.blunder?.ride) break;
          this.pendingCallouts.push({ text: 'ICE SURF!', tone: 'sky', x: e.x, y: e.y });
          break;
        case 'surfBrake':
          this.pendingCallouts.push({ text: 'CLEAN STOP!', tone: 'sky', x: e.x, y: e.y });
          break;
        case 'shrine':
          this.flashFaithRefund(SHRINES.refill);
          if (e.inStride) {
            this.pendingCallouts.push({ text: 'MIRACLE SURGE! +ZEAL', tone: 'gold', x: e.x, y: e.y });
          }
          break;
        case 'zealTier':
          if (e.tier === 2) {
            this.pendingCallouts.push({ text: 'MAX ZEAL!', tone: 'ember', x: e.x, y: e.y });
          }
          break;
        case 'death':
          this.showDeath(e.cause);
          break;
        case 'respawn':
          this.card.classList.remove('show');
          this.cardHint.hidden = true;
          break;
        case 'sprintReset':
          this.card.classList.remove('show');
          this.cardHint.hidden = true;
          break;
        case 'denied':
          if (e.auditor) this.auditorDeniedUntil = performance.now() + 600;
          else this.deniedUntil = performance.now() + 600;
          break;
        case 'auditorForm27B':
          this.pendingCallouts.push({ text: 'FORM 27B!', tone: 'ember', x: e.x, y: e.y });
          break;
        case 'auditorLure':
          if (e.kind === 'smash') {
            this.pendingCallouts.push({ text: 'SIGN SMASHED!', tone: 'gold', x: e.x, y: e.y });
          }
          break;
        case 'sprintSplit':
          this.showSplitToast(e);
          break;
      }
    }
  }

  private maybeShowSoundCaption(e: SimEvent) {
    if (!this.soundCaptions) return;
    const caption = soundCaptionForEvent(e);
    if (!caption) return;
    const nowMs = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
    const last = this.captionLastShown.get(caption) ?? -Infinity;
    if (nowMs - last < 1200) return;
    this.captionLastShown.set(caption, nowMs);
    while (this.captionLayer.children.length >= 3) {
      this.captionLayer.children[0]?.remove();
    }
    const node = el('div', 'sound-caption', this.captionLayer);
    node.textContent = caption;
    const tid = window.setTimeout(() => {
      this.captionTimers.delete(tid);
      node.remove();
    }, 1800);
    this.captionTimers.add(tid);
  }

  private clearSoundCaptions() {
    for (const tid of this.captionTimers) window.clearTimeout(tid);
    this.captionTimers.clear();
    this.captionLayer.replaceChildren();
    this.captionLastShown.clear();
  }

  private showSplitToast(e: Extract<SimEvent, { type: 'sprintSplit' }>) {
    const { deltaMs, gold } = evaluateSplitDelta(e.index, e.elapsedMs, e.segmentMs, this.sprintRef);
    let tone: 'is-gold' | 'is-ahead' | 'is-behind' | 'is-neutral';
    let text: string;
    if (gold) {
      tone = 'is-gold';
      text = `★ GOLD · ${e.label} · ${deltaMs !== null ? formatSplitDelta(deltaMs) : formatSprintTime(e.elapsedMs)}`;
    } else if (deltaMs === null) {
      tone = 'is-neutral';
      text = `${e.label} · ${formatSprintTime(e.elapsedMs)}`;
    } else if (deltaMs < 0) {
      tone = 'is-ahead';
      text = `${e.label} · ${formatSplitDelta(deltaMs)}`;
    } else if (deltaMs === 0) {
      tone = 'is-neutral';
      text = `${e.label} · ${formatSplitDelta(deltaMs)}`;
    } else {
      tone = 'is-behind';
      text = `${e.label} · ${formatSplitDelta(deltaMs)}`;
    }
    if (this.splitToastTimer !== undefined) window.clearTimeout(this.splitToastTimer);
    this.splitToast.className = `sprint-split-toast ${tone}`;
    this.splitToast.textContent = text;
    this.splitToast.hidden = false;
    this.splitToastTimer = window.setTimeout(() => {
      this.splitToast.hidden = true;
      this.splitToastTimer = undefined;
    }, 2600);
  }

  private syncSprintMode(sim: Sim) {
    this.sprintMode = sim.mode === 'sprint';
    this.sprintOneLife = this.sprintMode && Boolean(sim.modifiers.ironGary);
    this.sprintHud.hidden = !this.sprintMode;
  }

  private syncTuning() {
    const maxChanged = ENERGY.max !== this.lastEnergyMax;
    let costsChanged = maxChanged || this.lastTuningCosts.length !== this.loadoutPowers.length;
    if (!costsChanged) {
      for (let i = 0; i < this.loadoutPowers.length; i++) {
        if (this.loadoutPowers[i].cost() !== this.lastTuningCosts[i]) {
          costsChanged = true;
          break;
        }
      }
    }
    if (!costsChanged) return;
    this.lastEnergyMax = ENERGY.max;
    this.lastTuningCosts.length = this.loadoutPowers.length;
    const maxEnergy = Math.max(1, ENERGY.max);
    this.spotPowers.forEach((meta, i) => {
      const tick = this.faithTicks[i];
      if (!tick) return;
      const pct = Math.max(0, Math.min(100, (meta.cost() / maxEnergy) * 100));
      tick.style.left = `${pct}%`;
    });
    for (let i = 0; i < this.loadoutPowers.length; i++) {
      const meta = this.loadoutPowers[i];
      this.lastTuningCosts[i] = meta.cost();
      const cost = this.slotCosts.get(meta.kind);
      if (cost) cost.textContent = meta.costLabel();
    }
  }

  /** Briefly spotlight a newly issued power slot on first climb until the player casts it. */
  syncNewPowerHighlights(power: PowerKind | null) {
    for (const [kind, slot] of this.powerSlots) {
      slot.classList.toggle('is-new-arrival', kind === power);
    }
  }

  clearNewPowerHighlight(power: PowerKind) {
    this.powerSlots.get(power)?.classList.remove('is-new-arrival');
  }

  private pulse(power: PowerKind, transform = getPowerMeta(power).pulseTransform) {
    if (this.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.root.parentElement?.querySelectorAll<SVGElement>(`[data-power="${power}"]`).forEach(svg => {
      svg.animate([{ transform: 'none' }, { transform }, { transform: 'none' }], 210);
    });
  }

  private showDeath(cause: string) {
    this.cardTitle.textContent = 'GARY DIED';
    this.cardSub.textContent = cause;
    this.cardHint.hidden = !(this.sprintMode && this.sprintOneLife);
    this.cardHint.textContent = 'R / Space — Retry now';
    this.card.className = 'card show death';
  }

  /** Dirty-flagged Co-Op & Auditor's Shift ownership badges on the HUD power slots. */
  private syncCoopBadges(sim: Sim) {
    const coop = sim.coop;
    const auditorShift = sim.auditorShift;
    const key = auditorShift
      ? `auditor:g${auditorShift.guardianActor}`
      : coop
        ? `${coop.ruleset}:${coop.ruleset === 'split' && coop.swapRoles ? 'swap' : 'std'}`
        : 'solo';
    if (key === this.coopBadgeKey) return;
    this.coopBadgeKey = key;
    for (const [kind, badge] of this.coopBadges) {
      if (auditorShift) {
        badge.hidden = false;
        badge.textContent = `P${auditorShift.guardianActor}`;
        badge.className = 'coop-owner-badge is-p1';
        continue;
      }
      if (!coop) {
        badge.hidden = true;
        badge.textContent = '';
        badge.className = 'coop-owner-badge';
        continue;
      }
      const owner = powerOwner(coop, kind);
      badge.hidden = false;
      if (owner === 'both') {
        badge.textContent = 'P1 · P2';
        badge.className = 'coop-owner-badge is-shared';
      } else {
        badge.textContent = `P${owner}`;
        badge.className = `coop-owner-badge is-p${owner}`;
      }
    }
  }

  /** Dirty-flagged Auditor's Shift HUD banner, crimson Audit Budget meter, and compact ability chips. */
  private syncAuditorHud(sim: Sim) {
    const a = sim.auditor;
    const active = Boolean(a);
    if (active !== this.lastAuditorActive) {
      this.lastAuditorActive = active;
      this.auditorBanner.hidden = !active;
      this.auditBudget.hidden = !active;
      this.auditorTray.hidden = !active;
      this.root.classList.toggle('is-auditor-shift', active);
    }
    if (!a) return;

    const cfg = a.config;
    const quickTag = cfg.shiftLength === 'quick' ? ' · QUICK SHIFT' : '';
    const r2Target =
      cfg.round === 2
        ? cfg.round1Clean && cfg.targetDeaths !== undefined
          ? ` · BEAT: ${cfg.targetDeaths} DEATH${cfg.targetDeaths === 1 ? '' : 'S'}`
          : ' · MERCY TARGET'
        : '';
    const bannerText = `ROUND ${cfg.round}/2 · P${cfg.guardianActor} GUARDIAN vs P${cfg.auditorActor} AUDITOR${quickTag}${r2Target}`;
    if (bannerText !== this.lastAuditorBannerText) {
      this.lastAuditorBannerText = bannerText;
      this.auditorBanner.textContent = bannerText;
    }

    const budgetMax = Math.max(1, AUDITOR_SHIFT.budgetMax);
    const budgetNow = Math.round(a.budget);
    if (budgetNow !== this.lastAuditBudgetNow) {
      this.lastAuditBudgetNow = budgetNow;
      this.auditBudget.setAttribute('aria-valuenow', String(budgetNow));
    }
    const widthPct = Math.round(Math.max(0, Math.min(100, (a.budget / budgetMax) * 100)) * 10) / 10;
    if (widthPct !== this.lastAuditBudgetWidth) {
      this.lastAuditBudgetWidth = widthPct;
      this.auditBudgetFill.style.width = `${widthPct}%`;
    }

    const graceLeft = Math.max(0, a.spawnGraceUntil - sim.now);
    const graceText = graceLeft > 0 ? `GRACE ${Math.ceil(graceLeft / 1000)}s` : '';
    if (graceText !== this.lastAuditGraceText) {
      this.lastAuditGraceText = graceText;
      this.auditGracePill.hidden = !graceText;
      if (graceText) this.auditGracePill.textContent = graceText;
    }

    const cdLeft = Math.max(0, a.form27BCooldownUntil - sim.now);
    const cdText = cdLeft > 0 ? `27B CD ${Math.ceil(cdLeft / 1000)}s` : '';
    if (cdText !== this.lastAuditCdText) {
      this.lastAuditCdText = cdText;
      this.auditCdPill.hidden = !cdText;
      if (cdText) this.auditCdPill.textContent = cdText;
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

  update(sim: Sim, renderer: Renderer, preview?: Input) {
    this.syncTuning();
    this.syncSprintMode(sim);
    this.syncCoopBadges(sim);
    this.syncAuditorHud(sim);
    preview?.touch?.update(sim.powers);
    const now = sim.now;
    const clockMs = Math.round(sim.runTimeMs ?? now);
    if (this.sprintMode) {
      const time = formatSprintTime(clockMs);
      if (this.sprintTimer.textContent !== time) this.sprintTimer.textContent = time;
      const sprintWon = sim.won;
      if (sprintWon !== this.lastSprintWon) {
        this.lastSprintWon = sprintWon;
        this.sprintClock.classList.toggle('is-finished', sprintWon);
      }
      const sprintStopped = !sim.won && !sim.gary.alive && this.sprintOneLife;
      if (sprintStopped !== this.lastSprintStopped) {
        this.lastSprintStopped = sprintStopped;
        this.sprintClock.classList.toggle('is-stopped', sprintStopped);
      }
      const targets = sim.level.sprint;
      if (targets) {
        const pace = sprintMedalForTime(clockMs, targets);
        if (pace !== this.lastPaceMedal) {
          this.lastPaceMedal = pace;
          if (this.lastSprintPaceHidden) {
            this.lastSprintPaceHidden = false;
            this.sprintPace.hidden = false;
          }
          this.sprintPace.textContent = pace ? pace.toUpperCase() : 'NO MEDAL';
          this.sprintPace.className = `sprint-pace is-${pace ?? 'none'}`;
        }
      } else if (!this.lastSprintPaceHidden) {
        this.lastSprintPaceHidden = true;
        this.sprintPace.hidden = true;
      }
      const zeal = Math.max(0, Math.min(1, sim.mode === 'sprint' ? sim.zeal : 0));
      const pct = Math.round(zeal * 1000) / 10;
      if (pct !== this.lastZealPct) {
        this.lastZealPct = pct;
        this.sprintZealFill.style.width = `${pct}%`;
      }
      const zealNow = Math.round(zeal * 100);
      if (zealNow !== this.lastZealNow) {
        this.lastZealNow = zealNow;
        this.sprintZealTrack.setAttribute('aria-valuenow', String(zealNow));
      }
      const isMax = zeal >= 0.999;
      if (isMax !== this.lastZealMax) {
        this.lastZealMax = isMax;
        this.sprintZealFill.classList.toggle('is-max', isMax);
        this.sprintZeal.classList.toggle('is-max', isMax);
      }
      const isHot = zeal >= 0.5;
      if (isHot !== this.lastZealHot) {
        this.lastZealHot = isHot;
        this.sprintZealFill.classList.toggle('is-hot', isHot);
        this.sprintZeal.classList.toggle('is-hot', isHot);
      }
      const multText = isMax ? 'MAX' : `${sim.gary.zealSpeedFactor(now).toFixed(1)}×`;
      if (this.sprintZealMult.textContent !== multText) this.sprintZealMult.textContent = multText;
      const modMask =
        (!sim.modifiers.ironGary ? 1 : 0) |
        (sim.modifiers.extraDumb ? 2 : 0) |
        (sim.modifiers.clumsyGod ? 4 : 0) |
        (sim.modifiers.turboGary ? 8 : 0) |
        (sim.modifiers.tightFaith ? 16 : 0) |
        (sim.modifiers.lowGravity ? 32 : 0);
      if (modMask !== this.lastSprintModMask) {
        this.lastSprintModMask = modMask;
        if (modMask === 0) {
          this.sprintBadge.hidden = true;
          this.sprintBadge.textContent = '';
        } else {
          let badge = '';
          if (modMask & 1) badge += 'PRACTICE';
          if (modMask & 2) badge += (badge ? ' · ' : '') + 'EXTRA DUMB';
          if (modMask & 4) badge += (badge ? ' · ' : '') + 'CLUMSY GOD';
          if (modMask & 8) badge += (badge ? ' · ' : '') + 'TURBO GARY';
          if (modMask & 16) badge += (badge ? ' · ' : '') + 'TIGHT FAITH';
          if (modMask & 32) badge += (badge ? ' · ' : '') + 'LOW GRAVITY';
          this.sprintBadge.hidden = false;
          this.sprintBadge.textContent = badge;
        }
      }
    }
    const energyMax = Math.max(1, ENERGY.max);
    const energyCap = typeof sim.powers.energyCap === 'number'
      ? Math.max(0, Math.min(energyMax, sim.powers.energyCap))
      : energyMax;
    const energyPct = (sim.powers.energy / energyMax) * 100;
    const effectiveCost = (baseCost: number) =>
      typeof sim.powers.effectiveCost === 'function' ? sim.powers.effectiveCost(baseCost) : baseCost;
    const faithNow = Math.round(sim.powers.energy);
    if (faithNow !== this.lastFaithNow) {
      this.lastFaithNow = faithNow;
      this.faith.setAttribute('aria-valuenow', String(faithNow));
    }
    const faithMax = Math.round(energyCap);
    if (faithMax !== this.lastFaithMax) {
      this.lastFaithMax = faithMax;
      this.faith.setAttribute('aria-valuemax', String(faithMax));
    }
    const isCapped = energyCap < energyMax - 0.5;
    if (isCapped !== this.lastFaithCapped) {
      this.lastFaithCapped = isCapped;
      this.faithCap.hidden = !isCapped;
    }
    if (isCapped) {
      const capPct = Math.round((energyCap / energyMax) * 1000) / 10;
      if (capPct !== this.lastFaithCapPct) {
        this.lastFaithCapPct = capPct;
        this.faithCap.style.left = `${capPct}%`;
        this.faithCap.style.width = `${100 - capPct}%`;
      }
    }
    let minCost: number;
    if (this.loadoutPowers.length) {
      minCost = effectiveCost(this.loadoutPowers[0].cost());
      for (let i = 1; i < this.loadoutPowers.length; i++) {
        const c = effectiveCost(this.loadoutPowers[i].cost());
        if (c < minCost) minCost = c;
      }
    } else {
      minCost = effectiveCost(POWERS.gust.baseCost);
    }
    const isLow = sim.powers.energy < minCost;
    if (isLow !== this.lastFaithLow) {
      this.lastFaithLow = isLow;
      this.faith.classList.toggle('low', isLow);
    }
    if (!this.controls.hidden) {
      if (Array.isArray(sim.loadout)) this.setLoadout(sim.loadout);
      const form27B = sim.audacity?.auditor.form27B;
      const form27BActive = Boolean(form27B && sim.now < form27B.until);
      const pvpJam = sim.auditor?.form27BJammed;
      const pvpJamActive = Boolean(pvpJam && sim.now < pvpJam.until);
      for (const power of this.loadoutPowers) {
        const slot = this.powerSlots.get(power.kind);
        if (!slot) continue;
        let state = this.slotState.get(power.kind);
        if (!state) {
          state = { suspended: false, form27b: false, auditor27b: false, depleted: false, label: null };
          this.slotState.set(power.kind, state);
        }
        const isForm27B = form27BActive && form27B!.kind === power.kind;
        const isAuditor27B = pvpJamActive && pvpJam!.kind === power.kind;
        const powerSuspUntil = typeof sim.powers.suspendedUntil === 'function' ? sim.powers.suspendedUntil(power.kind) : 0;
        const suspUntil = isForm27B
          ? Math.max(form27B!.until, powerSuspUntil)
          : isAuditor27B
            ? Math.max(pvpJam!.until, powerSuspUntil)
            : powerSuspUntil;
        const suspended = suspUntil > sim.now;
        const form27bFlag = isForm27B || isAuditor27B || suspended;
        const depleted = !suspended && sim.powers.energy < effectiveCost(power.cost());
        if (suspended !== state.suspended) {
          state.suspended = suspended;
          slot.classList.toggle('is-suspended', suspended);
        }
        if (form27bFlag !== state.form27b) {
          state.form27b = form27bFlag;
          slot.classList.toggle('is-form27b', form27bFlag);
        }
        if (isAuditor27B !== state.auditor27b) {
          state.auditor27b = isAuditor27B;
          slot.classList.toggle('is-auditor-27b', isAuditor27B);
        }
        if (depleted !== state.depleted) {
          state.depleted = depleted;
          slot.classList.toggle('is-depleted', depleted);
        }
        const label = suspended ? `27B · ${Math.ceil((suspUntil - sim.now) / 1000)}s` : null;
        if (label !== state.label) {
          state.label = label;
          if (label !== null) slot.dataset.suspendLabel = label;
          else delete slot.dataset.suspendLabel;
        }
      }
    }
    this.setCinemascope(Boolean(sim.won && sim.audacity && !sim.isLocalMp));
    const desk = sim.audacity?.deskInRange ?? null;
    const deskLabel = desk ? `⚡ ${desk.label} [E]` : null;
    if (deskLabel !== this.lastDeskLabel) {
      this.lastDeskLabel = deskLabel;
      if (deskLabel !== null) {
        if (this.requisitionBtn.textContent !== deskLabel) this.requisitionBtn.textContent = deskLabel;
        this.requisitionBtn.hidden = false;
      } else {
        this.requisitionBtn.hidden = true;
      }
    }
    const faithWidth = Math.round(energyPct * 10) / 10;
    if (faithWidth !== this.lastFaithWidth) {
      this.lastFaithWidth = faithWidth;
      this.faithFill.style.width = `${faithWidth}%`;
    }
    const isDenied = performance.now() < this.deniedUntil;
    if (isDenied !== this.lastFaithDenied) {
      this.lastFaithDenied = isDenied;
      this.faith.classList.toggle('denied', isDenied);
    }
    const devotionStreak = sim.devotionStreak ?? 0;
    const devotionTier = sim.devotionTier ?? 0;
    if (devotionStreak !== this.lastDevotionStreak || devotionTier !== this.lastDevotionTier) {
      this.lastDevotionStreak = devotionStreak;
      this.lastDevotionTier = devotionTier;
      if (devotionStreak > 0) {
        const badgeText = devotionTier >= 3 ? `★ DIVINE FLOW ×${devotionStreak}` : `DEVOTION ×${devotionTier}`;
        this.devotionBadge.hidden = false;
        this.devotionBadge.className = `devotion-badge is-tier-${devotionTier}`;
        if (this.devotionBadge.textContent !== badgeText) this.devotionBadge.textContent = badgeText;
      } else {
        this.devotionBadge.hidden = true;
        this.devotionBadge.textContent = '';
        this.devotionBadge.className = 'devotion-badge';
      }
      const divineFlow = devotionStreak > 0 && devotionTier >= 3;
      if (divineFlow !== this.lastDivineFlow) {
        this.lastDivineFlow = divineFlow;
        this.faithBar.classList.toggle('is-divine-flow', divineFlow);
      }
    }

    // Show how much Faith the current gust drag will consume.
    let gustCost = 0;
    if (preview?.dragStart) {
      const len = Math.hypot(preview.dragNow.x - preview.dragStart.x, preview.dragNow.y - preview.dragStart.y);
      if (len >= 12) gustCost = effectiveCost(POWERS.gust.baseCost + gustStrength(len) * POWERS.gust.costPerStrength);
    }
    if (gustCost > 0) {
      const costPct = Math.round(Math.min(energyPct, (gustCost / ENERGY.max) * 100) * 10) / 10;
      const leftPct = Math.round(Math.max(0, energyPct - costPct) * 10) / 10;
      const over = gustCost > sim.powers.energy;
      if (!this.lastPreviewVisible) {
        this.lastPreviewVisible = true;
        this.faithCostPreview.style.display = 'block';
      }
      if (leftPct !== this.lastPreviewLeft) {
        this.lastPreviewLeft = leftPct;
        this.faithCostPreview.style.left = `${leftPct}%`;
      }
      if (costPct !== this.lastPreviewWidth) {
        this.lastPreviewWidth = costPct;
        this.faithCostPreview.style.width = `${costPct}%`;
      }
      if (over !== this.lastPreviewOver) {
        this.lastPreviewOver = over;
        this.faithCostPreview.classList.toggle('over', over);
      }
    } else if (this.lastPreviewVisible) {
      this.lastPreviewVisible = false;
      this.faithCostPreview.style.display = 'none';
    }

    const goalX = sim.auditor ? sim.auditor.goalX : sim.level.summitX;
    const progress = (sim.gary.x - sim.level.start.x) / Math.max(1, goalX - sim.level.start.x);
    const ascentPct = Math.round(Math.max(0, Math.min(1, progress)) * 1000) / 10;
    if (ascentPct !== this.lastAscentPct) {
      this.lastAscentPct = ascentPct;
      this.ascent.style.width = `${ascentPct}%`;
    }
    const ghostProgress = this.sprintMode && typeof renderer.ghostProgress === 'function'
      ? renderer.ghostProgress()
      : null;
    if (ghostProgress !== null && Number.isFinite(ghostProgress)) {
      if (!this.lastGhostVisible) {
        this.lastGhostVisible = true;
        this.ascentGhost.hidden = false;
      }
      const ghostPct = Math.round(Math.max(0, Math.min(1, ghostProgress)) * 1000) / 10;
      if (ghostPct !== this.lastGhostPct) {
        this.lastGhostPct = ghostPct;
        this.ascentGhost.style.left = `${ghostPct}%`;
      }
    } else if (this.lastGhostVisible) {
      this.lastGhostVisible = false;
      this.ascentGhost.hidden = true;
    }
    const wave = sim.winter?.wave;
    const altitude = sim.winter?.guidance || sim.blunder?.guidance || sim.sizzle?.guidance || sim.mirage?.guidance || sim.audacity?.guidance || (sim.winter?.chase && wave
      ? `❄ ${Math.max(0, Math.round((sim.gary.x - wave.frontX) / 10))} m behind`
      : `${sim.altitude.toFixed(0)} m`);
    if (this.altitude.textContent !== altitude) this.altitude.textContent = altitude;
    const stats = `Deaths ${sim.deaths}` + (sim.shrines.length ? ` · Shrines ${sim.shrines.length}` : '');
    if (this.stats.textContent !== stats) this.stats.textContent = stats;

    const m = sim.message_;
    const showMsg = now < m.until;
    if (showMsg) {
      if (this.msg.textContent !== m.text) this.msg.textContent = m.text;
    }
    if (showMsg !== this.lastMsgShow) {
      this.lastMsgShow = showMsg;
      this.msg.classList.toggle('show', showMsg);
    }

    const g = sim.gary;
    const speaking = Boolean(now < g.speech.until && g.speech.text);
    const sinkLevel = Math.max(g.drown, g.quicksandSink);
    const sinking = sinkLevel > 0.05 && g.alive;
    const head = speaking || sinking ? renderer.garyHeadScreen() : null;
    const headX = head ? Math.round(head.x * 2) / 2 : 0;
    const headY = head ? Math.round(head.y * 2) / 2 : 0;

    if (speaking !== this.lastSpeaking) {
      this.lastSpeaking = speaking;
      this.bubble.classList.toggle('show', speaking);
    }
    if (speaking) {
      const shout = g.speech.text.startsWith('!');
      if (shout !== this.lastBubbleShout) {
        this.lastBubbleShout = shout;
        this.bubble.classList.toggle('shout', shout);
      }
      const line = shout ? g.speech.text.slice(1).trim() : g.speech.text;
      if (this.bubble.textContent !== line) this.bubble.textContent = line;
      if (headX !== this.lastBubbleX || headY !== this.lastBubbleY) {
        this.lastBubbleX = headX;
        this.lastBubbleY = headY;
        this.bubble.style.transform = `translate(${headX}px, ${headY}px) translate(-50%, -100%)`;
      }
    }
    const w = sim.winter;
    if (w && g.alive && !this.reducedMotion) {
      const frost = Math.max(w.submerged / WIPEOUT.swimMs, w.crushing * 0.7);
      const burial = w.wave?.burial ?? 0;
      const rimIntensity = Math.min(1, Math.max(frost, burial));
      const isStorm = burial > frost && burial > 0.05;
      if (isStorm !== this.lastRimStorm) {
        this.lastRimStorm = isStorm;
        this.resortRim.classList.toggle('is-storm', isStorm);
      }
      const opacity = rimIntensity > 0.04 ? rimIntensity.toFixed(2) : '0';
      if (opacity !== this.lastRimOpacity) {
        this.lastRimOpacity = opacity;
        this.resortRim.style.opacity = opacity;
      }
    } else if (this.lastRimOpacity !== '0') {
      this.lastRimOpacity = '0';
      this.resortRim.style.opacity = '0';
    }
    if (sinking !== this.lastSinking) {
      this.lastSinking = sinking;
      this.drown.classList.toggle('show', sinking);
    }
    const isQuicksand = g.quicksandSink > g.drown;
    if (isQuicksand !== this.lastQuicksand) {
      this.lastQuicksand = isQuicksand;
      this.drown.classList.toggle('is-quicksand', isQuicksand);
    }
    if (sinking) {
      const drownPct = Math.round((1 - sinkLevel) * 1000) / 10;
      if (drownPct !== this.lastDrownPct) {
        this.lastDrownPct = drownPct;
        this.drownFill.style.width = `${drownPct}%`;
      }
      const drownY = headY - (speaking ? 44 : 6);
      if (headX !== this.lastDrownX || drownY !== this.lastDrownY) {
        this.lastDrownX = headX;
        this.lastDrownY = drownY;
        this.drown.style.transform = `translate(${headX}px, ${drownY}px) translate(-50%, -100%)`;
      }
    }

    if (this.pendingCallouts.length) {
      const toShow = this.pendingCallouts.splice(0, 3);
      for (const item of toShow) {
        const pt = renderer.worldToScreen(item.x, item.y - 54);
        this.spawnCallout(item.text, item.tone, pt.x, pt.y);
      }
    }

    this.tutorial.update(sim);
  }

  private flashFaithRefund(amount: number) {
    if (amount <= 0) return;
    this.faithRefundPip.textContent = `+${Math.round(amount)}`;
    this.faithRefundPip.classList.remove('show', 'is-reduced');
    this.faith.classList.remove('is-refund');
    if (this.faithFlashTimer !== undefined) {
      window.clearTimeout(this.faithFlashTimer);
      this.faithFlashTimer = undefined;
    }
    if (this.faithRefundTimer !== undefined) {
      window.clearTimeout(this.faithRefundTimer);
      this.faithRefundTimer = undefined;
    }
    // Force reflow so rapidly chained refunds restart the glow and floating pip cleanly.
    void this.faith.offsetWidth;
    void this.faithRefundPip.offsetWidth;
    const reduced =
      this.reducedMotion ||
      (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) {
      this.faithRefundPip.classList.add('show', 'is-reduced');
      this.faithRefundTimer = window.setTimeout(() => {
        this.faithRefundPip.classList.remove('show', 'is-reduced');
        this.faithRefundTimer = undefined;
      }, 500);
    } else {
      this.faith.classList.add('is-refund');
      this.faithRefundPip.classList.add('show');
      this.faithFlashTimer = window.setTimeout(() => {
        this.faith.classList.remove('is-refund');
        this.faithFlashTimer = undefined;
      }, 360);
      this.faithRefundTimer = window.setTimeout(() => {
        this.faithRefundPip.classList.remove('show');
        this.faithRefundTimer = undefined;
      }, 700);
    }
  }

  private spawnCallout(text: string, tone: 'gold' | 'sky' | 'ember', x: number, y: number) {
    const tag = el('div', `tech-callout is-${tone}`, this.calloutLayer);
    tag.textContent = text;
    tag.style.left = `${Math.round(x)}px`;
    tag.style.top = `${Math.round(y)}px`;
    const duration = this.reducedMotion ? 850 : 1050;
    window.setTimeout(() => tag.remove(), duration);
  }
}

/** Map a SimEvent to a short visual sound caption, or null when it needs no caption. */
export function soundCaptionForEvent(e: SimEvent): string | null {
  switch (e.type) {
    case 'lightning': return '⚡ Lightning';
    case 'boulderSpawn': return '🪨 Boulder';
    case 'boulderLanded': return e.god ? '🪨 Boulder' : null;
    case 'powerCue': return e.kind === 'boulderSummon' ? '🪨 Boulder' : null;
    case 'hazardCue':
      if (e.kind === 'bearSpook') return '🐻 Bear startled';
      if (e.kind === 'goatWindup' || e.kind === 'goatDaze') return '🐐 Goat';
      return null;
    case 'goatHit': return '🐐 Goat';
    case 'beeSwarm':
    case 'hiveKnock': return '🐝 Bees';
    case 'shrine': return '🔔 Shrine built';
    case 'clutchSave': return '✨ Clutch save';
    case 'win': return '☀️ Summit reached';
    default: return null;
  }
}

const SYNERGY_CALLOUTS: Record<SynergyKind, string> = {
  bullseye: 'BULLSEYE!',
  lightningRod: 'LIGHTNING ROD!',
  beeSabotage: 'BEE SABOTAGE!',
  ricochet: 'RICOCHET!',
  pondSplash: 'BIG SPLASH!',
  skyPunt: 'SKY PUNT!',
  superBoing: 'SUPER BOING!',
  staticCushion: 'STATIC CUSHION!',
  corkPop: 'CORK POP!',
  slingshot: 'SLINGSHOT!',
  trapeze: 'TRAPEZE!',
  wreckingBall: 'WRECKING BALL!',
  meteorCatch: 'METEOR CATCH!',
  jawbreaker: 'JAWBREAKER!',
  timeBomb: 'TIME BOMB!',
  chronoStep: 'CHRONO STEP!',
  slipstream: 'SLIPSTREAM!',
  dustSurf: 'DUST SURF!',
  eclipse: 'ECLIPSE!',
  paperJam: 'PAPER JAM!',
  expressMail: 'EXPRESS MAIL!',
  haloHop: 'HALO HOP!',
  sunscreen: 'SUNSCREEN!',
};

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

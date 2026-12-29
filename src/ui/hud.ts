import type { Sim, SimEvent, SynergyKind } from '../sim/sim';
import type { CitationDef } from '../sim/citations';
import type { Renderer } from '../render/renderer';
import type { Input } from './input';
import { AUDITOR_SHIFT, ENERGY, FRIEND_MODE, POWERS, SHRINES, WIPEOUT } from '../sim/config';
import { DEFAULT_LOADOUT, gustStrength, type PowerKind } from '../sim/powers';
import { powerOwner, type PlayerSlot } from '../sim/coop';
import { auditorIcon } from './art';
import type { AuditorAbilityKind } from '../sim/auditor-shift';
import {
  actorFriendHints,
  actorPowerHints,
  type CoopInputConfig,
} from './coop-input';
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
import {
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_KEYBINDS,
  type GamepadBindings,
  type GamepadScheme,
  type Keybinds,
} from './settings';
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
  private faithLabel: HTMLElement;
  private faithCap: HTMLElement;
  private faithCostPreview: HTMLElement;
  private faith: HTMLElement;
  private faithBar: HTMLElement;
  private faithRefundPip: HTMLElement;
  private faith2: HTMLElement;
  private faith2Bar: HTMLElement;
  private faith2Fill: HTMLElement;
  private faith2CostPreview: HTMLElement;
  private lastDivineFlow2 = false;
  private lastPreview2Visible = false;
  private lastPreview2Left = -1;
  private lastPreview2Width = -1;
  private lastPreview2Over = false;
  private dbRaceStrip: HTMLElement;
  private faith2DeniedUntil = 0;
  private lastDbActive = false;
  private lastFaith2Now = -1;
  private lastFaith2Width = -1;
  private lastFaith2Low = false;
  private lastFaith2Denied = false;
  private lastDbRaceText = '';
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
  private auditorDeniedUntil = 0;
  private lastAuditorActive = false;
  private lastFriendActive = false;
  private lastFriendTrayBadge = '';
  private lastFriendJumpCd = false;
  private lastFriendDiveLabel = '';
  private lastFriendDiveCd = false;
  private lastFriendSunPullVisible = false;
  private lastFriendSunPullActive = false;
  private lastFriendSunPullPct = -1;
  private lastFriendSunPullText = '';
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
  private bubble2: HTMLElement;
  private lastSpeaking2 = false;
  private lastBubble2Shout = false;
  private lastBubble2X = NaN;
  private lastBubble2Y = NaN;
  private dbPip1: HTMLElement;
  private dbPip2: HTMLElement;
  private lastDbPip1Vis = false;
  private lastDbPip1X = NaN;
  private lastDbPip1Y = NaN;
  private lastDbPip2Vis = false;
  private lastDbPip2X = NaN;
  private lastDbPip2Y = NaN;
  private drown: HTMLElement;
  private drownFill: HTMLElement;
  private drown2: HTMLElement;
  private drown2Fill: HTMLElement;
  private lastSinking2 = false;
  private lastQuicksand2 = false;
  private lastDrown2Pct = -1;
  private lastDrown2X = NaN;
  private lastDrown2Y = NaN;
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
  private readonly dbDots = new Map<
    PowerKind,
    { wrap: HTMLElement; p1: HTMLElement; p2: HTMLElement; visible: boolean; p1Empty: boolean; p2Empty: boolean }
  >();
  private coopBadgeKey = '';
  private coopInput: CoopInputConfig | null = null;
  private hintKeybinds: Keybinds = { ...DEFAULT_KEYBINDS };
  private hintGamepadScheme: GamepadScheme = 'twinstick';
  private hintGamepadBindings: GamepadBindings = { ...DEFAULT_GAMEPAD_BINDINGS };
  private lastControlHintKey = '';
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
    this.faithLabel = el('span', 'faith-label', this.faith);
    this.faithLabel.textContent = 'FAITH';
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
    this.faith2 = el('div', 'faith is-p2-faith', faithRow);
    this.faith2.hidden = true;
    this.faith2.setAttribute('role', 'meter');
    this.faith2.setAttribute('aria-label', 'P2 Faith');
    this.faith2.setAttribute('aria-valuemin', '0');
    el('span', 'faith-label', this.faith2).textContent = 'P2';
    const barWrap2 = el('div', 'faith-wrap', this.faith2);
    const bar2 = el('div', 'faith-bar', barWrap2);
    this.faith2Bar = bar2;
    this.faith2Fill = el('div', 'faith-fill', bar2);
    this.faith2CostPreview = el('div', 'faith-preview', bar2);
    this.dbRaceStrip = el('div', 'db-race-strip', this.root);
    this.dbRaceStrip.hidden = true;
    this.dbRaceStrip.setAttribute('role', 'status');
    this.devotionBadge = el('div', 'devotion-badge', faithRow);
    this.devotionBadge.hidden = true;
    this.devotionBadge.setAttribute('role', 'status');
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
    this.bubble2 = el('div', 'bubble is-p2-team', this.root);
    this.bubble2.setAttribute('role', 'status');
    this.dbPip1 = el('span', 'db-pip is-p1', this.root);
    this.dbPip1.setAttribute('aria-hidden', 'true');
    this.dbPip1.textContent = 'P1';
    this.dbPip1.hidden = true;
    this.dbPip2 = el('span', 'db-pip is-p2', this.root);
    this.dbPip2.setAttribute('aria-hidden', 'true');
    this.dbPip2.textContent = 'P2';
    this.dbPip2.hidden = true;
    this.drown = el('div', 'drown', this.root);
    this.drownFill = el('div', 'drown-fill', this.drown);
    this.drown2 = el('div', 'drown is-p2-team', this.root);
    this.drown2Fill = el('div', 'drown-fill', this.drown2);
    this.card = el('div', 'card', this.root);
    this.cardTitle = el('div', 'card-title', this.card);
    this.cardSub = el('div', 'card-sub', this.card);
    this.cardHint = el('div', 'card-hint', this.card);
    this.cardHint.hidden = true;
    for (const notice of [this.bubble, this.card, this.msg]) notice.setAttribute('role', 'status');
    this.controls = el('div', 'controls', this.root);
    this.auditorTray = el('div', 'auditor-tray', this.root);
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

    this.friendTray = el('div', 'friend-tray', this.root);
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
    this.dbDots.clear();
    this.coopBadgeKey = '';
    this.lastControlHintKey = '';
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
      const dotsWrap = el('span', 'db-ready-dots', span);
      dotsWrap.hidden = true;
      dotsWrap.setAttribute('aria-hidden', 'true');
      const dot1 = el('i', 'db-dot is-p1', dotsWrap);
      const dot2 = el('i', 'db-dot is-p2', dotsWrap);
      this.dbDots.set(meta.kind, { wrap: dotsWrap, p1: dot1, p2: dot2, visible: false, p1Empty: false, p2Empty: false });
    }
    this.lastEnergyMax = -1;
    this.lastTuningCosts.length = 0;
    this.syncTuning();
    this.syncTutorialKeyCopy();
  }

  /** Configure active Local MP input pairing (null restores solo control prompts). */
  setCoopInput(config: CoopInputConfig | null) {
    this.coopInput = config ? { ...config, swapDevices: Boolean(config.swapDevices) } : null;
    this.lastControlHintKey = '';
  }

  applySettings(opts: {
    hudControls: boolean;
    reducedMotion: boolean;
    gustLabel?: string;
    earthLabel: string;
    boulderLabel: string;
    swapMousePowers: boolean;
    keybinds?: Keybinds;
    gamepadScheme?: GamepadScheme;
    gamepadBindings?: GamepadBindings;
    soundCaptions?: boolean;
    reduceFlashes?: boolean;
    highContrast?: boolean;
    colorblindSafe?: boolean;
    largeText?: boolean;
  }) {
    this.controls.hidden = !opts.hudControls;
    this.root.classList.toggle('no-hud-controls', !opts.hudControls);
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
    this.spotLabels = [opts.earthLabel, opts.boulderLabel];
    this.lastSwapMousePowers = opts.swapMousePowers;
    if (opts.keybinds) this.hintKeybinds = { ...opts.keybinds };
    if (opts.gamepadScheme) this.hintGamepadScheme = opts.gamepadScheme;
    if (opts.gamepadBindings) this.hintGamepadBindings = { ...opts.gamepadBindings };
    this.lastControlHintKey = '';
    if (!this.coopInput) {
      if (this.gustHint) {
        this.gustHint.classList.remove('is-dual');
        this.gustHint.textContent = this.gustLabel;
      }
      for (let i = 0; i < this.slotHints.length; i++) {
        const hint = this.slotHints[i];
        if (hint) {
          hint.classList.remove('is-dual');
          hint.textContent = this.spotLabels[i] ?? '';
        }
      }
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
    this.faith2DeniedUntil = 0;
    this.auditorDeniedUntil = 0;
    this.faith.classList.remove('denied', 'is-refund', 'is-p1-faith');
    this.faithLabel.textContent = 'FAITH';
    this.faith2.hidden = true;
    this.faith2.classList.remove('denied', 'low');
    this.faith2Bar.classList.remove('is-divine-flow');
    this.lastDivineFlow2 = false;
    this.faith2Fill.style.width = '100%';
    this.faith2CostPreview.style.display = 'none';
    this.faith2CostPreview.classList.remove('over');
    this.lastPreview2Visible = false;
    this.lastPreview2Left = -1;
    this.lastPreview2Width = -1;
    this.lastPreview2Over = false;
    this.dbRaceStrip.hidden = true;
    this.dbRaceStrip.textContent = '';
    this.lastDbActive = false;
    this.lastFaith2Now = -1;
    this.lastFaith2Width = -1;
    this.lastFaith2Low = false;
    this.lastFaith2Denied = false;
    this.lastDbRaceText = '';
    this.auditBudget.classList.remove('denied');
    this.lastAuditBudgetDenied = false;
    this.lastAuditorActive = false;
    this.lastFriendActive = false;
    this.lastFriendTrayBadge = '';
    this.lastFriendJumpCd = false;
    this.lastFriendDiveLabel = '';
    this.lastFriendDiveCd = false;
    this.lastFriendSunPullVisible = false;
    this.lastFriendSunPullActive = false;
    this.lastFriendSunPullPct = -1;
    this.lastFriendSunPullText = '';
    this.lastAuditorBannerText = '';
    this.lastAuditBudgetNow = -1;
    this.lastAuditBudgetWidth = -1;
    this.lastAuditGraceText = '';
    this.lastAuditCdText = '';
    this.lastAuditorTrayBadge = '';
    this.lastAuditorChipMask = -1;
    this.lastAuditor27BCdLabel = '';
    this.lastControlHintKey = '';
    this.auditorBanner.hidden = true;
    this.auditorBanner.classList.remove('is-friend-mode');
    this.auditorGraceBanner.hidden = true;
    this.auditorAimChip.hidden = true;
    this.auditor27BStampText.textContent = '';
    this.auditorTray.hidden = true;
    this.friendTray.hidden = true;
    this.friendChipJump.classList.remove('is-cd');
    this.friendChipDive.classList.remove('is-cd');
    const jumpSmall = this.friendChipJump.querySelector('small');
    if (jumpSmall) jumpSmall.textContent = 'RDY';
    const diveSmall = this.friendChipDive.querySelector('small');
    if (diveSmall) diveSmall.textContent = 'RDY';
    this.friendSunPull.hidden = true;
    this.friendSunPull.classList.remove('is-active');
    this.friendSunPullFill.style.width = '0%';
    this.root.classList.remove('is-auditor-shift', 'is-friend-mode', 'is-double-booking');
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
    this.bubble.classList.remove('show', 'shout', 'is-p1-team');
    this.bubble.textContent = '';
    this.bubble.style.transform = '';
    this.lastSpeaking = false;
    this.lastBubbleShout = false;
    this.lastBubbleX = NaN;
    this.lastBubbleY = NaN;
    this.bubble2.classList.remove('show', 'shout');
    this.bubble2.textContent = '';
    this.bubble2.style.transform = '';
    this.lastSpeaking2 = false;
    this.lastBubble2Shout = false;
    this.lastBubble2X = NaN;
    this.lastBubble2Y = NaN;
    this.dbPip1.hidden = true;
    this.dbPip1.style.transform = '';
    this.lastDbPip1Vis = false;
    this.lastDbPip1X = NaN;
    this.lastDbPip1Y = NaN;
    this.dbPip2.hidden = true;
    this.dbPip2.style.transform = '';
    this.lastDbPip2Vis = false;
    this.lastDbPip2X = NaN;
    this.lastDbPip2Y = NaN;
    this.drown.classList.remove('show', 'is-quicksand');
    this.drown.style.transform = '';
    this.drownFill.style.width = '';
    this.lastSinking = false;
    this.lastQuicksand = false;
    this.lastDrownPct = -1;
    this.lastDrownX = NaN;
    this.lastDrownY = NaN;
    this.drown2.classList.remove('show', 'is-quicksand');
    this.drown2.style.transform = '';
    this.drown2Fill.style.width = '';
    this.lastSinking2 = false;
    this.lastQuicksand2 = false;
    this.lastDrown2Pct = -1;
    this.lastDrown2X = NaN;
    this.lastDrown2Y = NaN;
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
          if (e.auditor) this.pulseAuditor('crosswind', 'translateX(-9px)');
          else this.pulse('gust');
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
            text: `${e.joint ? 'JOINT ' : ''}${SYNERGY_CALLOUTS[e.kind]} +${e.refund}`,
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
          if (sim?.doubleBooking) {
            if (!e.sabotageBy) {
              const slot = e.victimSlot ?? 1;
              this.pendingCallouts.push({
                text: `P${slot} DOWN!`,
                tone: slot === 1 ? 'gold' : 'sky',
                x: e.x,
                y: e.y,
              });
            }
          } else {
            this.showDeath(e.cause);
          }
          break;
        case 'respawn':
          if (!sim?.doubleBooking) {
            this.card.classList.remove('show');
            this.cardHint.hidden = true;
          }
          break;
        case 'sprintReset':
          this.card.classList.remove('show');
          this.cardHint.hidden = true;
          break;
        case 'denied':
          if (e.auditor) this.auditorDeniedUntil = performance.now() + 600;
          else if (sim?.doubleBooking && e.actor === 2) this.faith2DeniedUntil = performance.now() + 600;
          else this.deniedUntil = performance.now() + 600;
          break;
        case 'doubleBookingWarp':
          this.pendingCallouts.push({
            text: `P${e.actor} WARP! +1 DEATH`,
            tone: e.actor === 1 ? 'gold' : 'sky',
            x: e.toX,
            y: e.toY,
          });
          break;
        case 'doubleBookingSabotage':
          this.pendingCallouts.push({
            text: `SABOTAGED BY P${e.attacker}!`,
            tone: 'ember',
            x: e.x,
            y: e.y,
          });
          break;
        case 'auditorForm27B':
          this.pulseAuditor('form27b', 'translateY(4px) scale(1.12, 0.84)');
          this.pendingCallouts.push({ text: 'FORM 27B!', tone: 'ember', x: e.x, y: e.y });
          break;
        case 'auditorLure':
          if (e.kind === 'place') this.pulseAuditor('lure', 'translateY(-7px) rotate(-6deg)');
          else if (e.kind === 'smash') {
            this.pendingCallouts.push({ text: 'SIGN SMASHED!', tone: 'gold', x: e.x, y: e.y });
          }
          break;
        case 'sunPull':
          this.pendingCallouts.push({ text: 'SUN PULL!', tone: 'gold', x: e.x, y: e.y });
          break;
        case 'friendIntercept':
          if (e.refund > 0) this.flashFaithRefund(e.refund);
          this.pendingCallouts.push({
            text: e.refund > 0 ? `INTERCEPTED! +${e.refund}` : 'INTERCEPTED!',
            tone: 'gold',
            x: e.x,
            y: e.y,
          });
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

  private pulseAuditor(ability: AuditorAbilityKind, transform: string) {
    if (this.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.auditorTray.querySelectorAll<SVGElement>(`[data-auditor-icon="${ability}"]`).forEach(svg => {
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

  /** Dirty-flagged Co-Op & PvP ownership badges on the HUD power slots. */
  private syncCoopBadges(sim: Sim) {
    const coop = sim.coop;
    const auditorShift = sim.auditorShift;
    const friendMode = sim.friendMode;
    const doubleBooking = sim.doubleBooking;
    const key = doubleBooking
      ? 'doubleBooking'
      : auditorShift
        ? `auditor:g${auditorShift.guardianActor}`
        : friendMode
          ? `friend:g${friendMode.guardianActor}`
          : coop
            ? `${coop.ruleset}:${coop.ruleset === 'split' && coop.swapRoles ? 'swap' : 'std'}`
            : 'solo';
    if (key === this.coopBadgeKey) return;
    this.coopBadgeKey = key;
    for (const [kind, badge] of this.coopBadges) {
      if (doubleBooking) {
        badge.hidden = false;
        badge.textContent = 'P1 · P2';
        badge.className = 'coop-owner-badge is-shared';
        continue;
      }
      if (auditorShift || friendMode) {
        const guardianActor = auditorShift ? auditorShift.guardianActor : friendMode!.guardianActor;
        badge.hidden = false;
        badge.textContent = `P${guardianActor}`;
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
      if (!sim.friend) this.auditorBanner.hidden = !active;
      if (active) this.auditorBanner.classList.remove('is-friend-mode');
      this.auditorTray.hidden = !active;
      this.root.classList.toggle('is-auditor-shift', active);
    }
    if (!a) return;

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

  /** Dirty-flagged Keep Your Friend Alive HUD banner and bottom-right Mint Playable Gary tray. */
  private syncFriendHud(sim: Sim) {
    const f = sim.friend;
    const active = Boolean(f);
    if (active !== this.lastFriendActive) {
      this.lastFriendActive = active;
      if (!sim.auditor) this.auditorBanner.hidden = !active;
      this.auditorBanner.classList.toggle('is-friend-mode', active);
      this.friendTray.hidden = !active;
      this.root.classList.toggle('is-friend-mode', active);
    }
    if (!f) return;

    const cfg = f.config;
    const quickTag = cfg.shiftLength === 'quick' ? ' · QUICK' : '';
    const r2Target =
      cfg.round === 2
        ? cfg.round1Clean && cfg.targetDeaths !== undefined
          ? ` · BEAT ${cfg.targetDeaths}☠`
          : ' · MERCY'
        : '';
    const bannerText = `R${cfg.round}/2 · P${cfg.guardianActor} GUARDIAN vs P${cfg.garyActor} GARY${quickTag}${r2Target}`;
    if (bannerText !== this.lastAuditorBannerText) {
      this.lastAuditorBannerText = bannerText;
      this.auditorBanner.textContent = bannerText;
    }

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

  /** Dirty-flagged Double Booking dual-Faith bar & compact Race Strip. */
  private syncDoubleBookingHud(sim: Sim, minCost: number) {
    const db = sim.doubleBooking;
    const active = Boolean(db && sim.gary2);
    if (active !== this.lastDbActive) {
      this.lastDbActive = active;
      this.faith2.hidden = !active;
      this.dbRaceStrip.hidden = !active;
      this.faith.classList.toggle('is-p1-faith', active);
      this.bubble.classList.toggle('is-p1-team', active);
      this.faithLabel.textContent = active ? 'P1' : 'FAITH';
      this.root.classList.toggle('is-double-booking', active);
      if (!active) {
        this.bubble2.classList.remove('show', 'shout');
        this.lastSpeaking2 = false;
      }
    }
    if (!active || !db || !sim.gary2) return;

    const energyMax = Math.max(1, ENERGY.max);
    const e2 = sim.powers.energyFor(2);
    const e2Now = Math.round(e2);
    if (e2Now !== this.lastFaith2Now) {
      this.lastFaith2Now = e2Now;
      this.faith2.setAttribute('aria-valuenow', String(e2Now));
      this.faith2.setAttribute('aria-valuemax', String(Math.round(sim.powers.energyCap)));
    }
    const e2Width = Math.round(Math.max(0, Math.min(100, (e2 / energyMax) * 100)) * 10) / 10;
    if (e2Width !== this.lastFaith2Width) {
      this.lastFaith2Width = e2Width;
      this.faith2Fill.style.width = `${e2Width}%`;
    }
    const e2Low = e2 < minCost;
    if (e2Low !== this.lastFaith2Low) {
      this.lastFaith2Low = e2Low;
      this.faith2.classList.toggle('low', e2Low);
    }
    const e2Denied = performance.now() < this.faith2DeniedUntil;
    if (e2Denied !== this.lastFaith2Denied) {
      this.lastFaith2Denied = e2Denied;
      this.faith2.classList.toggle('denied', e2Denied);
    }

    const span = Math.max(1, db.goalX - sim.level.start.x);
    const p1Pct = Math.round(Math.max(0, Math.min(1, (sim.gary.x - sim.level.start.x) / span)) * 100);
    const p2Pct = Math.round(Math.max(0, Math.min(1, (sim.gary2.x - sim.level.start.x) / span)) * 100);
    const lead = p1Pct > p2Pct ? 'P1 LEADS' : p2Pct > p1Pct ? 'P2 LEADS' : 'NECK & NECK';
    const quick = db.config.shiftLength === 'quick' ? ' · QUICK SHIFT' : '';
    const text = `P1 ${p1Pct}% (${db.stats[1].deaths}☠)  ·  ${lead}  ·  P2 ${p2Pct}% (${db.stats[2].deaths}☠)${quick}`;
    if (text !== this.lastDbRaceText) {
      this.lastDbRaceText = text;
      this.dbRaceStrip.textContent = text;
    }
  }

  /** Dirty-flagged per-slot and rival-tray control hints for Solo & all 4 Local MP modes. */
  private syncControlHints(sim: Sim) {
    const cfg = sim.isLocalMp ? this.coopInput : null;
    if (!cfg) {
      const soloKey = `solo|${this.loadoutKey ?? ''}|${this.gustLabel}|${this.spotLabels[0] ?? ''}|${this.spotLabels[1] ?? ''}`;
      if (soloKey === this.lastControlHintKey) return;
      this.lastControlHintKey = soloKey;
      if (this.gustHint) {
        this.gustHint.classList.remove('is-dual');
        this.gustHint.textContent = this.gustLabel;
      }
      for (let i = 0; i < this.slotHints.length; i++) {
        const hint = this.slotHints[i];
        if (!hint) continue;
        hint.classList.remove('is-dual');
        hint.textContent = this.spotLabels[i] ?? '';
      }
      this.auditorKeyCrosswind.textContent = '';
      this.auditorKeyLure.textContent = '';
      this.auditorKey27B.textContent = '';
      this.auditorAimChip.hidden = true;
      this.friendKeyMove.textContent = '';
      this.friendKeyJump.textContent = '';
      this.friendKeyDive.textContent = '';
      return;
    }

    const modeKey = sim.doubleBooking
      ? 'db'
      : sim.auditorShift
        ? `auditor:${sim.auditorShift.guardianActor}:${sim.auditorShift.auditorActor}`
        : sim.friendMode
          ? `friend:${sim.friendMode.guardianActor}:${sim.friendMode.garyActor}`
          : sim.coop
            ? `coop:${sim.coop.ruleset}:${sim.coop.swapRoles ? 1 : 0}`
            : 'solo';
    const key =
      `${modeKey}|${cfg.mode}:${cfg.swapDevices ? 1 : 0}|${this.loadoutKey ?? ''}|` +
      `${this.hintKeybinds.earth}:${this.hintKeybinds.boulder}|` +
      `${this.hintGamepadScheme}:${this.hintGamepadBindings.spot1}:${this.hintGamepadBindings.spot2}`;
    if (key === this.lastControlHintKey) return;
    this.lastControlHintKey = key;

    const hintSettings = {
      keybinds: this.hintKeybinds,
      gamepadScheme: this.hintGamepadScheme,
      gamepadBindings: this.hintGamepadBindings,
      swapMousePowers: this.lastSwapMousePowers,
    };
    const p1 = actorPowerHints(cfg, 1, hintSettings);
    const p2 = actorPowerHints(cfg, 2, hintSettings);

    const setSlotHint = (hintEl: HTMLElement | undefined, p1Text: string, p2Text: string, owner: PlayerSlot | 'both') => {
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
    };

    const ownerFor = (kind: PowerKind): PlayerSlot | 'both' => {
      if (sim.doubleBooking) return 'both';
      if (sim.auditorShift) return sim.auditorShift.guardianActor;
      if (sim.friendMode) return sim.friendMode.guardianActor;
      if (sim.coop) return powerOwner(sim.coop, kind);
      return 1;
    };

    let spotIdx = 0;
    for (const meta of this.loadoutPowers) {
      const owner = ownerFor(meta.kind);
      if (meta.gesture === 'drag') {
        setSlotHint(this.gustHint, p1.drag, p2.drag, owner);
      } else {
        const idx = spotIdx++;
        if (idx === 0) setSlotHint(this.slotHints[0], p1.spot1, p2.spot1, owner);
        else if (idx === 1) setSlotHint(this.slotHints[1], p1.spot2, p2.spot2, owner);
      }
    }

    if (sim.auditorShift) {
      const aHints = sim.auditorShift.auditorActor === 1 ? p1 : p2;
      this.auditorKeyCrosswind.textContent = aHints.drag;
      this.auditorKeyLure.textContent = aHints.spot1;
      this.auditorKey27B.textContent = aHints.spot2;
      this.auditorAimChip.hidden = aHints.device !== 'arrows';
      if (aHints.device === 'arrows') {
        this.auditorAimChip.textContent = `${aHints.aim ?? 'Arrows'} Aim · ${aHints.snap ?? 'I'} Snap`;
      }
    } else {
      this.auditorKeyCrosswind.textContent = '';
      this.auditorKeyLure.textContent = '';
      this.auditorKey27B.textContent = '';
      this.auditorAimChip.hidden = true;
    }

    if (sim.friendMode) {
      const fHints = actorFriendHints(cfg, sim.friendMode.garyActor);
      this.friendKeyMove.textContent = fHints.move;
      this.friendKeyJump.textContent = fHints.jump;
      this.friendKeyDive.textContent = fHints.dive;
    } else {
      this.friendKeyMove.textContent = '';
      this.friendKeyJump.textContent = '';
      this.friendKeyDive.textContent = '';
    }
  }

  update(sim: Sim, renderer: Renderer, preview?: Input) {
    this.syncTuning();
    this.syncSprintMode(sim);
    if (Array.isArray(sim.loadout)) this.setLoadout(sim.loadout);
    this.syncCoopBadges(sim);
    this.syncControlHints(sim);
    this.syncAuditorHud(sim);
    this.syncFriendHud(sim);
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
    const effectiveCost = (baseCost: number, actor?: PlayerSlot) =>
      typeof sim.powers.effectiveCost === 'function' ? sim.powers.effectiveCost(baseCost, actor) : baseCost;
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
    this.syncDoubleBookingHud(sim, minCost);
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
        const dbActive = Boolean(sim.doubleBooking);
        const dotEntry = this.dbDots.get(power.kind);
        let depleted: boolean;
        if (dbActive) {
          const p1Ready = !suspended && sim.powers.energyFor(1) >= effectiveCost(power.cost(), 1);
          const p2Ready = !suspended && sim.powers.energyFor(2) >= effectiveCost(power.cost(), 2);
          depleted = !suspended && !p1Ready && !p2Ready;
          if (dotEntry) {
            if (!dotEntry.visible) {
              dotEntry.visible = true;
              dotEntry.wrap.hidden = false;
            }
            const p1Empty = !p1Ready;
            const p2Empty = !p2Ready;
            if (p1Empty !== dotEntry.p1Empty) {
              dotEntry.p1Empty = p1Empty;
              dotEntry.p1.classList.toggle('is-empty', p1Empty);
            }
            if (p2Empty !== dotEntry.p2Empty) {
              dotEntry.p2Empty = p2Empty;
              dotEntry.p2.classList.toggle('is-empty', p2Empty);
            }
          }
        } else {
          depleted = !suspended && sim.powers.energy < effectiveCost(power.cost());
          if (dotEntry && dotEntry.visible) {
            dotEntry.visible = false;
            dotEntry.wrap.hidden = true;
          }
        }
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
    const devotionStreak = sim.doubleBooking
      ? sim.doubleBooking.devotionStreaks[1]
      : (sim.devotionStreak ?? 0);
    const devotionTier = sim.doubleBooking
      ? Math.min(3, sim.doubleBooking.devotionStreaks[1])
      : (sim.devotionTier ?? 0);
    if (devotionStreak !== this.lastDevotionStreak || devotionTier !== this.lastDevotionTier) {
      this.lastDevotionStreak = devotionStreak;
      this.lastDevotionTier = devotionTier;
      if (!sim.doubleBooking && devotionStreak > 0) {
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
    const divineFlow2 = Boolean(sim.doubleBooking && sim.doubleBooking.devotionStreaks[2] >= 3);
    if (divineFlow2 !== this.lastDivineFlow2) {
      this.lastDivineFlow2 = divineFlow2;
      this.faith2Bar.classList.toggle('is-divine-flow', divineFlow2);
    }

    // Show how much Faith the current Gust drag will consume across all Solo & Local MP modes.
    const dragCost = (drag: { dragStart: { x: number; y: number } | null; dragNow: { x: number; y: number } } | null | undefined, actor?: PlayerSlot) => {
      if (!drag?.dragStart) return 0;
      const len = Math.hypot(drag.dragNow.x - drag.dragStart.x, drag.dragNow.y - drag.dragStart.y);
      if (len < 12) return 0;
      return effectiveCost(POWERS.gust.baseCost + gustStrength(len) * POWERS.gust.costPerStrength, actor);
    };
    const guardianActor = sim.auditorShift?.guardianActor ?? sim.friendMode?.guardianActor;
    let gustCost = 0;
    let gustCost2 = 0;
    if (sim.doubleBooking) {
      gustCost = dragCost(preview, 1);
      gustCost2 = dragCost(preview?.p2, 2);
    } else if (sim.coop) {
      gustCost = Math.max(dragCost(preview, 1), dragCost(preview?.p2, 2));
    } else if (guardianActor === 2) {
      gustCost = dragCost(preview?.p2, 2);
    } else if (guardianActor === 1 || !guardianActor) {
      gustCost = dragCost(preview, 1);
    }
    if (gustCost > 0) {
      const costPct = Math.round(Math.min(energyPct, (gustCost / ENERGY.max) * 100) * 10) / 10;
      const leftPct = Math.round(Math.max(0, energyPct - costPct) * 10) / 10;
      const over = gustCost > (sim.doubleBooking ? sim.powers.energyFor(1) : sim.powers.energy);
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
    if (sim.doubleBooking && gustCost2 > 0) {
      const e2 = sim.powers.energyFor(2);
      const e2Pct = Math.max(0, Math.min(100, (e2 / ENERGY.max) * 100));
      const cost2Pct = Math.round(Math.min(e2Pct, (gustCost2 / ENERGY.max) * 100) * 10) / 10;
      const left2Pct = Math.round(Math.max(0, e2Pct - cost2Pct) * 10) / 10;
      const over2 = gustCost2 > e2;
      if (!this.lastPreview2Visible) {
        this.lastPreview2Visible = true;
        this.faith2CostPreview.style.display = 'block';
      }
      if (left2Pct !== this.lastPreview2Left) {
        this.lastPreview2Left = left2Pct;
        this.faith2CostPreview.style.left = `${left2Pct}%`;
      }
      if (cost2Pct !== this.lastPreview2Width) {
        this.lastPreview2Width = cost2Pct;
        this.faith2CostPreview.style.width = `${cost2Pct}%`;
      }
      if (over2 !== this.lastPreview2Over) {
        this.lastPreview2Over = over2;
        this.faith2CostPreview.classList.toggle('over', over2);
      }
    } else if (this.lastPreview2Visible) {
      this.lastPreview2Visible = false;
      this.faith2CostPreview.style.display = 'none';
    }

    const goalX = sim.doubleBooking
      ? sim.doubleBooking.goalX
      : sim.auditor
        ? sim.auditor.goalX
        : sim.friend
          ? sim.friend.goalX
          : sim.level.summitX;
    const leadX = sim.doubleBooking && sim.gary2 ? Math.max(sim.gary.x, sim.gary2.x) : sim.gary.x;
    const progress = (leadX - sim.level.start.x) / Math.max(1, goalX - sim.level.start.x);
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
      ? `❄ ${Math.max(0, Math.round((leadX - wave.frontX) / 10))} m behind`
      : `${sim.altitude.toFixed(0)} m`);
    if (this.altitude.textContent !== altitude) this.altitude.textContent = altitude;
    const stats = sim.doubleBooking
      ? ''
      : `Deaths ${sim.deaths}` + (sim.shrines.length ? ` · Shrines ${sim.shrines.length}` : '');
    if (this.stats.textContent !== stats) this.stats.textContent = stats;
    this.stats.hidden = Boolean(sim.doubleBooking);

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
    const isDb = Boolean(sim.doubleBooking && sim.gary2);
    const g2 = isDb ? sim.gary2! : null;
    const speaking = Boolean(now < g.speech.until && g.speech.text);
    const sink1 = g.alive ? Math.max(g.drown, g.quicksandSink) : 0;
    const sinking1 = sink1 > 0.05 && g.alive;
    const head = speaking || sinking1 || (isDb && g.alive) ? renderer.garyHeadScreen(1) : null;
    const headX = head ? Math.round(head.x * 2) / 2 : 0;
    const headY = head ? Math.round(head.y * 2) / 2 : 0;

    const speaking2 = Boolean(g2 && now < g2.speech.until && g2.speech.text);
    const sink2 = g2 && g2.alive ? Math.max(g2.drown, g2.quicksandSink) : 0;
    const sinking2 = Boolean(g2 && g2.alive && sink2 > 0.05);
    const head2 = g2 && (speaking2 || sinking2 || g2.alive) ? renderer.garyHeadScreen(2) : null;
    const h2xRaw = head2 ? Math.round(head2.x * 2) / 2 : 0;
    const h2yRaw = head2 ? Math.round(head2.y * 2) / 2 : 0;

    const viewW = this.root.clientWidth || (typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280);
    const viewH = this.root.clientHeight || (typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 720);

    const shout1 = speaking && g.speech.text.startsWith('!');
    if (speaking !== this.lastSpeaking) {
      this.lastSpeaking = speaking;
      this.bubble.classList.toggle('show', speaking);
    }
    if (speaking) {
      if (shout1 !== this.lastBubbleShout) {
        this.lastBubbleShout = shout1;
        this.bubble.classList.toggle('shout', shout1);
      }
      const line = shout1 ? g.speech.text.slice(1).trim() : g.speech.text;
      if (this.bubble.textContent !== line) this.bubble.textContent = line;
    }

    const shout2 = speaking2 && Boolean(g2?.speech.text.startsWith('!'));
    if (isDb && g2) {
      if (speaking2 !== this.lastSpeaking2) {
        this.lastSpeaking2 = speaking2;
        this.bubble2.classList.toggle('show', speaking2);
      }
      if (speaking2) {
        if (shout2 !== this.lastBubble2Shout) {
          this.lastBubble2Shout = shout2;
          this.bubble2.classList.toggle('shout', shout2);
        }
        const line2 = shout2 ? g2.speech.text.slice(1).trim() : g2.speech.text;
        if (this.bubble2.textContent !== line2) this.bubble2.textContent = line2;
      }
    }

    const clampBubbleX = (x: number, el: HTMLElement): number => {
      if (x <= 0 || x >= viewW) return x;
      const halfW = Math.min(viewW * 0.28, Math.max((el.offsetWidth || 120) * 0.5 + 10, 74));
      return Math.max(halfW, Math.min(viewW - halfW, x));
    };

    let bubble1X = speaking ? clampBubbleX(headX, this.bubble) : headX;
    let bubble1Y = isDb && speaking ? headY - 22 : headY;
    let bubble2X = speaking2 ? clampBubbleX(h2xRaw, this.bubble2) : h2xRaw;
    let bubble2Y = isDb && speaking2 ? h2yRaw - 22 : h2yRaw;
    if (isDb && speaking && speaking2) {
      const b1H = this.bubble.offsetHeight || (shout1 ? 78 : 48);
      const b2H = this.bubble2.offsetHeight || (shout2 ? 78 : 48);
      const stackGap = Math.max(b1H + 14, shout1 || shout2 ? 84 : 54);
      const overlapX = Math.max(190, ((this.bubble.offsetWidth || 150) + (this.bubble2.offsetWidth || 150)) * 0.5 + 16);
      if (Math.abs(bubble1X - bubble2X) < overlapX && Math.abs(bubble1Y - bubble2Y) < Math.max(stackGap, b2H + 10)) {
        bubble2Y = Math.max(66, Math.min(bubble1Y, bubble2Y) - stackGap);
        if (Math.abs(bubble1X - bubble2X) < 40) {
          bubble1X = clampBubbleX(bubble1X - 14, this.bubble);
          bubble2X = clampBubbleX(bubble2X + 14, this.bubble2);
        }
      }
    }

    if (speaking && (bubble1X !== this.lastBubbleX || bubble1Y !== this.lastBubbleY)) {
      this.lastBubbleX = bubble1X;
      this.lastBubbleY = bubble1Y;
      this.bubble.style.transform = `translate(${bubble1X}px, ${bubble1Y}px) translate(-50%, -100%)`;
    }
    if (isDb && g2) {
      if (speaking2 && (bubble2X !== this.lastBubble2X || bubble2Y !== this.lastBubble2Y)) {
        this.lastBubble2X = bubble2X;
        this.lastBubble2Y = bubble2Y;
        this.bubble2.style.transform = `translate(${bubble2X}px, ${bubble2Y}px) translate(-50%, -100%)`;
      }
      const pip1Vis = Boolean(g.alive && head && head.x > -40 && head.x < viewW + 40 && head.y > -40 && head.y < viewH + 40);
      if (pip1Vis !== this.lastDbPip1Vis) {
        this.lastDbPip1Vis = pip1Vis;
        this.dbPip1.hidden = !pip1Vis;
      }
      const pip2Vis = Boolean(g2.alive && head2 && head2.x > -40 && head2.x < viewW + 40 && head2.y > -40 && head2.y < viewH + 40);
      if (pip2Vis !== this.lastDbPip2Vis) {
        this.lastDbPip2Vis = pip2Vis;
        this.dbPip2.hidden = !pip2Vis;
      }
      const pip1Y = speaking ? headY - 4 : sinking1 ? headY - 26 : headY - 10;
      const pip2Y = speaking2 ? h2yRaw - 4 : sinking2 ? h2yRaw - 26 : h2yRaw - 10;
      const pipsClose = pip1Vis && pip2Vis && Math.abs(headX - h2xRaw) < 34 && Math.abs(pip1Y - pip2Y) < 20;
      const pip1X = pipsClose ? headX - 15 : headX;
      const pip2X = pipsClose ? h2xRaw + 15 : h2xRaw;
      if (pip1Vis) {
        if (pip1X !== this.lastDbPip1X || pip1Y !== this.lastDbPip1Y) {
          this.lastDbPip1X = pip1X;
          this.lastDbPip1Y = pip1Y;
          this.dbPip1.style.transform = `translate(${pip1X}px, ${pip1Y}px) translate(-50%, -100%)`;
        }
      }
      if (pip2Vis) {
        if (pip2X !== this.lastDbPip2X || pip2Y !== this.lastDbPip2Y) {
          this.lastDbPip2X = pip2X;
          this.lastDbPip2Y = pip2Y;
          this.dbPip2.style.transform = `translate(${pip2X}px, ${pip2Y}px) translate(-50%, -100%)`;
        }
      }
    } else {
      if (this.lastDbPip1Vis) {
        this.lastDbPip1Vis = false;
        this.dbPip1.hidden = true;
      }
      if (this.lastDbPip2Vis) {
        this.lastDbPip2Vis = false;
        this.dbPip2.hidden = true;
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
    if (sinking1 !== this.lastSinking) {
      this.lastSinking = sinking1;
      this.drown.classList.toggle('show', sinking1);
    }
    const isQuicksand1 = g.quicksandSink > g.drown;
    if (isQuicksand1 !== this.lastQuicksand) {
      this.lastQuicksand = isQuicksand1;
      this.drown.classList.toggle('is-quicksand', isQuicksand1);
    }
    if (sinking1) {
      const drownPct = Math.round((1 - sink1) * 1000) / 10;
      if (drownPct !== this.lastDrownPct) {
        this.lastDrownPct = drownPct;
        this.drownFill.style.width = `${drownPct}%`;
      }
      const drownY = (isDb && speaking ? bubble1Y : headY) - (speaking ? 44 : 6);
      if (headX !== this.lastDrownX || drownY !== this.lastDrownY) {
        this.lastDrownX = headX;
        this.lastDrownY = drownY;
        this.drown.style.transform = `translate(${headX}px, ${drownY}px) translate(-50%, -100%)`;
      }
    }

    if (sinking2 !== this.lastSinking2) {
      this.lastSinking2 = sinking2;
      this.drown2.classList.toggle('show', sinking2);
    }
    const isQuicksand2 = Boolean(g2 && g2.quicksandSink > g2.drown);
    if (isQuicksand2 !== this.lastQuicksand2) {
      this.lastQuicksand2 = isQuicksand2;
      this.drown2.classList.toggle('is-quicksand', isQuicksand2);
    }
    if (sinking2) {
      const drown2Pct = Math.round((1 - sink2) * 1000) / 10;
      if (drown2Pct !== this.lastDrown2Pct) {
        this.lastDrown2Pct = drown2Pct;
        this.drown2Fill.style.width = `${drown2Pct}%`;
      }
      const drown2Y = (speaking2 ? bubble2Y : h2yRaw) - (speaking2 ? 44 : 6);
      if (h2xRaw !== this.lastDrown2X || drown2Y !== this.lastDrown2Y) {
        this.lastDrown2X = h2xRaw;
        this.lastDrown2Y = drown2Y;
        this.drown2.style.transform = `translate(${h2xRaw}px, ${drown2Y}px) translate(-50%, -100%)`;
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

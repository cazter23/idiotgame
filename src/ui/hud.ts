import type { Sim, SimEvent, SynergyKind } from '../sim/sim';
import type { CitationDef } from '../sim/citations';
import type { Renderer } from '../render/renderer';
import type { Input } from './input';
import { ENERGY, POWERS, SHRINES, WIPEOUT } from '../sim/config';
import { DEFAULT_LOADOUT, gustStrength, type PowerKind } from '../sim/powers';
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
  private readonly slotHints: Array<HTMLElement | undefined> = [];
  private readonly powerSlots = new Map<PowerKind, HTMLElement>();
  private readonly slotCosts = new Map<PowerKind, HTMLElement>();
  private readonly faithTicks: HTMLElement[] = [];
  private loadoutPowers: PowerMeta[] = [];
  private spotPowers: PowerMeta[] = [];
  private loadoutKey: string | null = null;
  private spotLabels: string[] = [
    slotHudKeyHint(0, DEFAULT_KEYBINDS),
    slotHudKeyHint(1, DEFAULT_KEYBINDS),
  ];
  private lastSwapMousePowers = false;
  private tuningKey = '';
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
    this.requisitionBtn = document.createElement('button');
    this.requisitionBtn.type = 'button';
    this.requisitionBtn.className = 'requisition-pill';
    this.requisitionBtn.hidden = true;
    this.requisitionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOpenRequisition();
    });
    this.root.appendChild(this.requisitionBtn);
    this.tutorial = new TutorialOverlay(this.root);
    this.setLoadout(DEFAULT_LOADOUT);
  }

  /** Rebuild the HUD power badges and Faith cost ticks for the active loadout. */
  setLoadout(loadout: readonly PowerKind[]) {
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
    this.slotHints.length = 0;
    this.slotCosts.clear();
    this.powerSlots.clear();
    let spotIndex = 0;
    for (const meta of metas) {
      const span = el('span', '', this.controls);
      span.dataset.powerSlot = meta.kind;
      this.powerSlots.set(meta.kind, span);
      span.innerHTML = meta.icon();
      span.append(meta.label);
      const b = el('b', '', span);
      if (meta.gesture === 'drag') {
        b.append('Drag ');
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
    }
    this.tuningKey = '';
    this.syncTuning();
    this.syncTutorialKeyCopy();
  }

  applySettings(opts: {
    hudControls: boolean;
    reducedMotion: boolean;
    earthLabel: string;
    boulderLabel: string;
    swapMousePowers: boolean;
  }) {
    this.controls.hidden = !opts.hudControls;
    this.reducedMotion = opts.reducedMotion;
    this.citationLayer.classList.toggle('reduced-motion', opts.reducedMotion);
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
    this.setCinemascope(false);
    this.card.classList.remove('show');
    this.cardHint.hidden = true;
    this.msg.classList.remove('show');
    this.deniedUntil = 0;
    this.faith.classList.remove('denied', 'is-refund');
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
    this.devotionBadge.hidden = true;
    this.devotionBadge.textContent = '';
    this.devotionBadge.className = 'devotion-badge';
    this.bubble.classList.remove('show', 'shout');
    this.bubble.textContent = '';
    this.bubble.style.transform = '';
    this.drown.classList.remove('show');
    this.drown.style.transform = '';
    this.drownFill.style.width = '';
    this.sprintTimer.textContent = '0:00.00';
    this.sprintClock.classList.remove('is-finished', 'is-stopped');
    this.sprintPace.hidden = true;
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
    this.sprintBadge.hidden = true;
    this.sprintBadge.textContent = '';
    if (this.splitToastTimer !== undefined) {
      window.clearTimeout(this.splitToastTimer);
      this.splitToastTimer = undefined;
    }
    this.splitToast.hidden = true;
    this.splitToast.className = 'sprint-split-toast';
    this.splitToast.textContent = '';
    this.sprintRef = null;
    this.ascentGhost.hidden = true;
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
          this.deniedUntil = performance.now() + 600;
          break;
        case 'sprintSplit':
          this.showSplitToast(e);
          break;
      }
    }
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
    const key = `${ENERGY.max}|${this.loadoutPowers.map((meta) => `${meta.kind}:${meta.costLabel()}`).join('|')}`;
    if (key === this.tuningKey) return;
    this.tuningKey = key;
    this.faith.setAttribute('aria-valuemax', String(ENERGY.max));
    const maxEnergy = Math.max(1, ENERGY.max);
    this.spotPowers.forEach((meta, i) => {
      const tick = this.faithTicks[i];
      if (!tick) return;
      const pct = Math.max(0, Math.min(100, (meta.cost() / maxEnergy) * 100));
      tick.style.left = `${pct}%`;
    });
    for (const meta of this.loadoutPowers) {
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

  update(sim: Sim, renderer: Renderer, preview?: Input) {
    this.syncTuning();
    this.syncSprintMode(sim);
    preview?.touch?.update(sim.powers);
    const now = sim.now;
    const clockMs = Math.round(sim.runTimeMs ?? now);
    if (this.sprintMode) {
      const time = formatSprintTime(clockMs);
      if (this.sprintTimer.textContent !== time) this.sprintTimer.textContent = time;
      this.sprintClock.classList.toggle('is-finished', sim.won);
      this.sprintClock.classList.toggle('is-stopped', !sim.won && !sim.gary.alive && this.sprintOneLife);
      const targets = sim.level.sprint;
      if (targets) {
        const pace = sprintMedalForTime(clockMs, targets);
        if (pace !== this.lastPaceMedal) {
          this.lastPaceMedal = pace;
          this.sprintPace.hidden = false;
          this.sprintPace.textContent = pace ? pace.toUpperCase() : 'NO MEDAL';
          this.sprintPace.className = `sprint-pace is-${pace ?? 'none'}`;
        }
      } else {
        this.sprintPace.hidden = true;
      }
      const zeal = Math.max(0, Math.min(1, sim.mode === 'sprint' ? sim.zeal : 0));
      const pct = Math.round(zeal * 1000) / 10;
      this.sprintZealFill.style.width = `${pct}%`;
      this.sprintZealTrack.setAttribute('aria-valuenow', String(Math.round(zeal * 100)));
      const isMax = zeal >= 0.999;
      const isHot = zeal >= 0.5;
      this.sprintZealFill.classList.toggle('is-max', isMax);
      this.sprintZealFill.classList.toggle('is-hot', isHot);
      this.sprintZeal.classList.toggle('is-max', isMax);
      this.sprintZeal.classList.toggle('is-hot', isHot);
      const multText = isMax ? 'MAX' : `${sim.gary.zealSpeedFactor(now).toFixed(1)}×`;
      if (this.sprintZealMult.textContent !== multText) this.sprintZealMult.textContent = multText;
      const badges: string[] = [];
      if (!sim.modifiers.ironGary) badges.push('PRACTICE');
      if (sim.modifiers.extraDumb) badges.push('EXTRA DUMB');
      if (sim.modifiers.clumsyGod) badges.push('CLUMSY GOD');
      if (sim.modifiers.turboGary) badges.push('TURBO GARY');
      if (sim.modifiers.tightFaith) badges.push('TIGHT FAITH');
      if (sim.modifiers.lowGravity) badges.push('LOW GRAVITY');
      this.sprintBadge.hidden = badges.length === 0;
      this.sprintBadge.textContent = badges.join(' · ');
    }
    const energyMax = Math.max(1, ENERGY.max);
    const energyCap = typeof sim.powers.energyCap === 'number'
      ? Math.max(0, Math.min(energyMax, sim.powers.energyCap))
      : energyMax;
    const energyPct = (sim.powers.energy / energyMax) * 100;
    const effectiveCost = (baseCost: number) =>
      typeof sim.powers.effectiveCost === 'function' ? sim.powers.effectiveCost(baseCost) : baseCost;
    this.faith.setAttribute('aria-valuenow', String(Math.round(sim.powers.energy)));
    this.faith.setAttribute('aria-valuemax', String(Math.round(energyCap)));
    const isCapped = energyCap < energyMax - 0.5;
    this.faithCap.hidden = !isCapped;
    if (isCapped) {
      const capPct = (energyCap / energyMax) * 100;
      this.faithCap.style.left = `${capPct}%`;
      this.faithCap.style.width = `${100 - capPct}%`;
    }
    const minCost = this.loadoutPowers.length
      ? Math.min(...this.loadoutPowers.map((meta) => effectiveCost(meta.cost())))
      : effectiveCost(POWERS.gust.baseCost);
    this.faith.classList.toggle('low', sim.powers.energy < minCost);
    if (!this.controls.hidden) {
      if (Array.isArray(sim.loadout)) this.setLoadout(sim.loadout);
      const form27B = sim.audacity?.auditor.form27B;
      const form27BActive = Boolean(form27B && sim.now < form27B.until);
      for (const power of this.loadoutPowers) {
        const slot = this.powerSlots.get(power.kind);
        if (!slot) continue;
        const isForm27B = form27BActive && form27B!.kind === power.kind;
        const powerSuspUntil = typeof sim.powers.suspendedUntil === 'function' ? sim.powers.suspendedUntil(power.kind) : 0;
        const suspUntil = isForm27B ? Math.max(form27B!.until, powerSuspUntil) : powerSuspUntil;
        const suspended = suspUntil > sim.now;
        slot.classList.toggle('is-suspended', suspended);
        slot.classList.toggle('is-form27b', isForm27B || suspended);
        slot.classList.toggle('is-depleted', !suspended && sim.powers.energy < effectiveCost(power.cost()));
        if (suspended) {
          slot.dataset.suspendLabel = `27B · ${Math.ceil((suspUntil - sim.now) / 1000)}s`;
        } else {
          delete slot.dataset.suspendLabel;
        }
      }
    }
    this.setCinemascope(Boolean(sim.won && sim.audacity));
    const desk = sim.audacity?.deskInRange ?? null;
    if (desk) {
      const label = `⚡ ${desk.label} [E]`;
      if (this.requisitionBtn.textContent !== label) this.requisitionBtn.textContent = label;
      this.requisitionBtn.hidden = false;
    } else {
      this.requisitionBtn.hidden = true;
    }
    this.faithFill.style.width = `${energyPct}%`;
    this.faith.classList.toggle('denied', performance.now() < this.deniedUntil);
    const devotionStreak = sim.devotionStreak ?? 0;
    const devotionTier = sim.devotionTier ?? 0;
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
    this.faithBar.classList.toggle('is-divine-flow', devotionStreak > 0 && devotionTier >= 3);

    // Show how much Faith the current gust drag will consume.
    let gustCost = 0;
    if (preview?.dragStart) {
      const len = Math.hypot(preview.dragNow.x - preview.dragStart.x, preview.dragNow.y - preview.dragStart.y);
      if (len >= 12) gustCost = effectiveCost(POWERS.gust.baseCost + gustStrength(len) * POWERS.gust.costPerStrength);
    }
    if (gustCost > 0) {
      const costPct = Math.min(energyPct, (gustCost / ENERGY.max) * 100);
      this.faithCostPreview.style.display = 'block';
      this.faithCostPreview.style.left = `${Math.max(0, energyPct - costPct)}%`;
      this.faithCostPreview.style.width = `${costPct}%`;
      this.faithCostPreview.classList.toggle('over', gustCost > sim.powers.energy);
    } else {
      this.faithCostPreview.style.display = 'none';
    }

    const progress = (sim.gary.x - sim.level.start.x) / (sim.level.summitX - sim.level.start.x);
    this.ascent.style.width = Math.max(0, Math.min(1, progress)) * 100 + '%';
    const ghostProgress = this.sprintMode && typeof renderer.ghostProgress === 'function'
      ? renderer.ghostProgress()
      : null;
    if (ghostProgress !== null && Number.isFinite(ghostProgress)) {
      this.ascentGhost.hidden = false;
      this.ascentGhost.style.left = `${Math.max(0, Math.min(1, ghostProgress)) * 100}%`;
    } else {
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
    if (now < m.until) {
      if (this.msg.textContent !== m.text) this.msg.textContent = m.text;
      this.msg.classList.add('show');
    } else this.msg.classList.remove('show');

    const g = sim.gary;
    const head = renderer.garyHeadScreen();
    const speaking = now < g.speech.until && g.speech.text;
    this.bubble.classList.toggle('show', !!speaking);
    if (speaking) {
      const shout = g.speech.text.startsWith('!');
      this.bubble.classList.toggle('shout', shout);
      const line = shout ? g.speech.text.slice(1).trim() : g.speech.text;
      if (this.bubble.textContent !== line) this.bubble.textContent = line;
      this.bubble.style.transform = `translate(${head.x}px, ${head.y}px) translate(-50%, -100%)`;
    }
    const w = sim.winter;
    if (w && g.alive && !this.reducedMotion) {
      const frost = Math.max(w.submerged / WIPEOUT.swimMs, w.crushing * 0.7);
      const burial = w.wave?.burial ?? 0;
      const rimIntensity = Math.min(1, Math.max(frost, burial));
      const isStorm = burial > frost && burial > 0.05;
      this.resortRim.classList.toggle('is-storm', isStorm);
      this.resortRim.style.opacity = rimIntensity > 0.04 ? rimIntensity.toFixed(2) : '0';
    } else if (this.resortRim.style.opacity !== '0') {
      this.resortRim.style.opacity = '0';
    }
    const sinkLevel = Math.max(g.drown, g.quicksandSink);
    const sinking = sinkLevel > 0.05 && g.alive;
    this.drown.classList.toggle('show', sinking);
    this.drown.classList.toggle('is-quicksand', g.quicksandSink > g.drown);
    if (sinking) {
      this.drownFill.style.width = `${(1 - sinkLevel) * 100}%`;
      this.drown.style.transform = `translate(${head.x}px, ${head.y - (speaking ? 44 : 6)}px) translate(-50%, -100%)`;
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

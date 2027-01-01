import type { SimModeId } from '../sim/game-mode';
import type { Sim, SimEvent, SynergyKind } from '../sim/sim';
import type { CitationDef } from '../sim/citations';
import type { Renderer } from '../render/renderer';
import type { Input } from './input';
import { ENERGY, POWERS, SHRINES, WIPEOUT } from '../sim/config';
import { DEFAULT_LOADOUT, type PowerKind } from '../sim/powers';
import type { CoopInputConfig } from './coop-input';
import { getModeUiPolicy } from './mode-ui-policy';
import {
  getPowerMeta,
  loadoutMeta,
  loadoutSpotPowers,
  slotHudKeyHint,
  type PowerMeta,
} from './power-meta';
import type { SprintRecord } from './run-records';
import {
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_KEYBINDS,
  type GamepadBindings,
  type GamepadScheme,
  type Keybinds,
} from './settings';
import { TutorialOverlay } from './tutorial';
import type { TutorialKeyCopy, TutorialResetOptions } from './tutorial-state';
import './hud/index';
import { clampBubbleX, el } from './hud/dom';
import { HUD_MODE_PLUGINS, resolveHudPluginIds, type HudModePluginInstance, type HudPluginHost } from './hud/mode-plugin';
import { gustPreviewCost } from './hud/power-preview';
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
  private faithFlashTimer: number | undefined;
  private faithRefundTimer: number | undefined;
  private devotionBadge: HTMLElement;
  private ascent: HTMLElement;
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
  private sprintRef: SprintRecord | null = null;
  private readonly pluginHost: HudPluginHost;
  private readonly modePlugins = new Map<SimModeId, HudModePluginInstance>();
  private activeModeId?: SimModeId;
  private activeTraversalId?: SimModeId;
  private activePlugins: HudModePluginInstance[] = [];
  private calloutLayer: HTMLElement;
  private pendingCallouts: Array<{ text: string; tone: 'gold' | 'sky' | 'ember'; x: number; y: number }> = [];
  private controls: HTMLElement;
  private gustHint?: HTMLElement;
  private gustLabel = 'Drag';
  private readonly slotHints: Array<HTMLElement | undefined> = [];
  private readonly powerHints = new Map<PowerKind, HTMLElement>();
  private loadout: readonly PowerKind[] = [];
  private readonly powerSlots = new Map<PowerKind, HTMLElement>();
  private readonly slotCosts = new Map<PowerKind, HTMLElement>();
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
  private lastDevotionStreak = 0;
  private lastDevotionTier = 0;
  private lastDevotionBadgeHidden = false;
  private lastPreviewVisible = false;
  private lastPreviewLeft = -1;
  private lastPreviewWidth = -1;
  private lastPreviewOver = false;
  private lastAscentPct = -1;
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
  private readonly slotState = new Map<PowerKind, { suspended: boolean; depleted: boolean; label: string | null }>();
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
    this.devotionBadge = el('div', 'devotion-badge', faithRow);
    this.devotionBadge.hidden = true;
    this.devotionBadge.setAttribute('role', 'status');
    this.stats = el('div', 'stats', top);
    const route = el('div', 'route', this.root);
    const ascent = el('div', 'ascent', route);
    this.ascent = el('div', 'ascent-fill', ascent);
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
    this.captionLayer = el('div', 'sound-captions', this.root);
    this.captionLayer.hidden = true;
    this.captionLayer.setAttribute('aria-live', 'polite');
    this.captionLayer.setAttribute('aria-label', 'Sound captions');
    this.tutorial = new TutorialOverlay(this.root);
    this.pluginHost = {
      root: this.root,
      topBar: top,
      tray: this.controls,
      ascent,
      anchors: { faithRow, devotion: this.devotionBadge, route, drown: this.drown, deathCard: this.card, requisition: this.requisitionBtn },
      primaryBubble: this.bubble,
      setPrimaryTeamStyle: (active) => {
        this.faith.classList.toggle('is-p1-faith', active);
        this.bubble.classList.toggle('is-p1-team', active);
        this.faithLabel.textContent = active ? 'P1' : 'FAITH';
      },
      getPowerSlot: (kind) => this.powerSlots.get(kind),
      getPowerHint: (kind) => this.powerHints.get(kind),
      getLoadout: () => this.loadout,
      getCoopInput: () => this.coopInput,
      getHintSettings: () => ({
        keybinds: this.hintKeybinds,
        gamepadScheme: this.hintGamepadScheme,
        gamepadBindings: this.hintGamepadBindings,
        swapMousePowers: this.lastSwapMousePowers,
      }),
      getSprintReference: () => this.sprintRef,
      queueCallout: (text, tone, x, y) => this.pendingCallouts.push({ text, tone, x, y }),
      flashFaithRefund: (amount) => this.flashFaithRefund(amount),
      prefersReducedMotion: () => this.prefersReducedMotion(),
      clearDeathCard: () => this.clearDeathCard(),
    };
    this.syncRegisteredModePlugins();
    this.setLoadout(DEFAULT_LOADOUT);
  }

  /** Mount any mode plugins registered after this HUD was constructed and prune unregistered ones. */
  private syncRegisteredModePlugins(): boolean {
    let changed = false;
    for (const [id, instance] of [...this.modePlugins]) {
      if (HUD_MODE_PLUGINS.has(id)) continue;
      instance.setActive(false);
      this.modePlugins.delete(id);
      changed = true;
    }
    for (const [id, plugin] of HUD_MODE_PLUGINS) {
      if (this.modePlugins.has(id)) continue;
      const instance = plugin.mount(this.pluginHost);
      instance.setActive(false);
      this.modePlugins.set(id, instance);
      if (this.powerSlots.size > 0) {
        for (const [kind, slot] of this.powerSlots) instance.decoratePowerSlot?.(kind, slot);
        instance.onLoadoutChanged?.(this.pluginHost.getLoadout());
        if (this.coopInput) instance.onCoopInputChanged?.(this.coopInput);
        if (this.sprintRef) instance.onSprintReferenceChanged?.(this.sprintRef);
      }
      changed = true;
    }
    return changed;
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
    this.loadout = metas.map((meta) => meta.kind);
    const spots = loadoutSpotPowers(loadout);
    this.spotPowers = spots;

    for (const tick of this.faithTicks) tick.remove();
    this.faithTicks.length = 0;
    for (let i = 0; i < spots.length; i++) this.faithTicks.push(el('div', 'faith-tick', this.faithBar));

    this.controls.replaceChildren();
    this.gustHint = undefined;
    this.powerHints.clear();
    this.slotHints.length = 0;
    this.slotCosts.clear();
    this.powerSlots.clear();
    this.lastControlHintKey = '';
    this.slotState.clear();
    let spotIndex = 0;
    for (const meta of metas) {
      const span = el('span', '', this.controls);
      span.dataset.powerSlot = meta.kind;
      this.powerSlots.set(meta.kind, span);
      this.slotState.set(meta.kind, { suspended: false, depleted: false, label: null });
      span.innerHTML = meta.icon();
      span.append(meta.label);
      const b = el('b', '', span);
      if (meta.gesture === 'drag') {
        const hint = el('em', 'key-hint', b);
        hint.textContent = this.gustLabel;
        this.gustHint = hint;
        this.powerHints.set(meta.kind, hint);
        b.append(' ');
      } else {
        const idx = spotIndex++;
        if (idx === 0 || idx === 1) {
          const hint = el('em', 'key-hint', b);
          hint.textContent = this.spotLabels[idx] ?? slotHudKeyHint(idx, DEFAULT_KEYBINDS);
          this.slotHints[idx] = hint;
          this.powerHints.set(meta.kind, hint);
          b.append(' ');
        }
      }
      const cost = el('small', '', b);
      this.slotCosts.set(meta.kind, cost);
      for (const plugin of this.modePlugins.values()) plugin.decoratePowerSlot?.(meta.kind, span);
    }
    this.lastEnergyMax = -1;
    this.lastTuningCosts.length = 0;
    this.syncTuning();
    this.syncTutorialKeyCopy();
    for (const plugin of this.activePlugins) plugin.onLoadoutChanged?.(this.loadout);
  }

  /** Configure active Local MP input pairing (null restores solo control prompts). */
  setCoopInput(config: CoopInputConfig | null) {
    this.coopInput = config ? { ...config, swapDevices: Boolean(config.swapDevices) } : null;
    this.lastControlHintKey = '';
    for (const plugin of this.activePlugins) plugin.onCoopInputChanged?.(this.coopInput);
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
    for (const plugin of this.activePlugins) plugin.onSettingsChanged?.();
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
    this.faith.classList.remove('denied', 'is-refund');
    this.lastControlHintKey = '';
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
    this.lastDevotionBadgeHidden = false;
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
    this.pendingCallouts.length = 0;
    this.calloutLayer.replaceChildren();
    this.sprintRef = null;
    if (sim) {
      this.syncActivePlugins(sim);
      this.setLoadout(sim.loadout);
    }
    for (const plugin of this.activePlugins) plugin.reset?.(sim);
    this.requisitionBtn.hidden = true;
    this.lastDeskLabel = null;
    if (sim) {
      this.syncNewPowerHighlights(tutorialOpts?.equipmentHint ?? null);
      this.tutorial.reset(sim, keepTutorialDismissed, tutorialOpts);
    }
  }

  /** Saved PB splits/best segments used to colour live Sunset Sprint split toasts. */
  setSprintReference(record: SprintRecord | null) {
    this.sprintRef = record;
    for (const plugin of this.activePlugins) plugin.onSprintReferenceChanged?.(record);
  }

  onEvents(events: SimEvent[], now = 0, sim?: Sim) {
    if (sim) this.syncActivePlugins(sim);
    for (const plugin of this.activePlugins) plugin.onEvents?.(events, now, sim);
    this.tutorial.onEvents(events, now);
    for (const e of events) {
      this.maybeShowSoundCaption(e);
      if (this.activePlugins.some((plugin) => plugin.handleEvent?.(e, now, sim))) continue;
      switch (e.type) {
        case 'gust':
          if (!e.auditor) this.pulse('gust');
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
            text: 'ALLEY-OOP!',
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
          this.showDeath(e.cause, sim);
          break;
        case 'respawn':
          this.clearDeathCard();
          break;
        case 'denied':
          if (!e.auditor) this.deniedUntil = performance.now() + 600;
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

  private syncActivePlugins(sim?: Sim) {
    const [modeId, traversalId] = resolveHudPluginIds(sim);
    const mounted = this.syncRegisteredModePlugins();
    if (!mounted && modeId === this.activeModeId && traversalId === this.activeTraversalId) return;
    this.activeModeId = modeId;
    this.activeTraversalId = traversalId;
    const next: HudModePluginInstance[] = [];
    for (const id of [modeId, traversalId]) {
      const plugin = id === undefined ? undefined : this.modePlugins.get(id);
      if (plugin) next.push(plugin);
    }
    for (const plugin of this.activePlugins) {
      if (!next.includes(plugin)) plugin.setActive(false);
    }
    for (const plugin of next) {
      if (this.activePlugins.includes(plugin)) continue;
      plugin.setActive(true, sim);
    }
    this.activePlugins = next;
    this.lastControlHintKey = '';
  }

  private clearDeathCard() {
    this.card.classList.remove('show');
    this.cardHint.hidden = true;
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

  private prefersReducedMotion(): boolean {
    return this.reducedMotion ||
      (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  private pulse(power: PowerKind, transform = getPowerMeta(power).pulseTransform) {
    if (this.prefersReducedMotion()) return;
    this.root.parentElement?.querySelectorAll<SVGElement>(`[data-power="${power}"]`).forEach(svg => {
      svg.animate([{ transform: 'none' }, { transform }, { transform: 'none' }], 210);
    });
  }

  private showDeath(cause: string, sim?: Sim) {
    this.cardTitle.textContent = 'GARY DIED';
    this.cardSub.textContent = cause;
    let hint: string | undefined;
    for (const plugin of this.activePlugins) {
      hint = plugin.getDeathHint?.(sim);
      if (hint) break;
    }
    this.cardHint.hidden = !hint;
    this.cardHint.textContent = hint ?? '';
    this.card.className = 'card show death';
  }

  private syncControlHints(sim: Sim) {
    if (this.activePlugins.some((plugin) => plugin.syncControlHints?.(sim))) {
      this.lastControlHintKey = '';
      return;
    }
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
  }

  update(sim: Sim, renderer: Renderer, preview?: Input) {
    this.syncTuning();
    this.syncActivePlugins(sim);
    if (Array.isArray(sim.loadout)) this.setLoadout(sim.loadout);
    this.syncControlHints(sim);
    preview?.touch?.update(sim.powers);
    const now = sim.now;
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
    for (const plugin of this.activePlugins) plugin.update?.(sim, renderer, preview, minCost);
    if (!this.controls.hidden) {
      const form27B = sim.audacity?.auditor.form27B;
      for (const power of this.loadoutPowers) {
        const slot = this.powerSlots.get(power.kind);
        if (!slot) continue;
        let state = this.slotState.get(power.kind);
        if (!state) {
          state = { suspended: false, depleted: false, label: null };
          this.slotState.set(power.kind, state);
        }
        const campaignUntil = form27B?.kind === power.kind ? form27B.until : 0;
        const powerUntil = typeof sim.powers.suspendedUntil === 'function' ? sim.powers.suspendedUntil(power.kind) : 0;
        let modeUntil = 0;
        for (const plugin of this.activePlugins) {
          const until = plugin.getSlotSuspendedUntil?.(sim, power.kind) ?? 0;
          if (until > modeUntil) modeUntil = until;
        }
        const suspUntil = Math.max(campaignUntil, powerUntil, modeUntil);
        const suspended = suspUntil > sim.now;
        let modeDepleted: boolean | undefined;
        for (const plugin of this.activePlugins) {
          const d = plugin.getSlotDepleted?.(sim, power.kind, suspended, power.cost());
          if (d !== undefined) {
            modeDepleted = d;
            break;
          }
        }
        const depleted = modeDepleted ?? (!suspended && sim.powers.energy < effectiveCost(power.cost()));
        if (suspended !== state.suspended) {
          state.suspended = suspended;
          slot.classList.toggle('is-suspended', suspended);
          slot.classList.toggle('is-form27b', suspended);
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
    const allowRequisition = getModeUiPolicy(sim.modeId ?? sim.mode).pauseCapabilities(sim).allowRequisition ?? true;
    const desk = allowRequisition ? (sim.audacity?.deskInRange ?? null) : null;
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
    let devotion: ReturnType<NonNullable<HudModePluginInstance['getDevotionOverride']>>;
    for (const plugin of this.activePlugins) {
      devotion = plugin.getDevotionOverride?.(sim);
      if (devotion) break;
    }
    const devotionStreak = devotion?.streak ?? sim.devotionStreak ?? 0;
    const devotionTier = devotion?.tier ?? sim.devotionTier ?? 0;
    const hideBadge = Boolean(devotion?.hideBadge);
    if (devotionStreak !== this.lastDevotionStreak || devotionTier !== this.lastDevotionTier ||
        hideBadge !== this.lastDevotionBadgeHidden) {
      this.lastDevotionStreak = devotionStreak;
      this.lastDevotionTier = devotionTier;
      this.lastDevotionBadgeHidden = hideBadge;
      if (!hideBadge && devotionStreak > 0) {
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

    let gustCost: number | undefined;
    for (const plugin of this.activePlugins) {
      const cost = plugin.getGustPreviewCost?.(sim, preview);
      if (cost !== undefined) gustCost = gustCost === undefined ? cost : Math.max(gustCost, cost);
    }
    const effectiveGustCost = gustCost ?? gustPreviewCost(sim, preview, 1);
    if (effectiveGustCost > 0) {
      const costPct = Math.round(Math.min(energyPct, (effectiveGustCost / ENERGY.max) * 100) * 10) / 10;
      const leftPct = Math.round(Math.max(0, energyPct - costPct) * 10) / 10;
      const over = effectiveGustCost > sim.powers.energy;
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

    const goalX = sim.modeDriver?.goalX ?? sim.level.summitX;
    const leadX = sim.gary2 ? Math.max(sim.gary.x, sim.gary2.x) : sim.gary.x;
    const progress = (leadX - sim.level.start.x) / Math.max(1, goalX - sim.level.start.x);
    const ascentPct = Math.round(Math.max(0, Math.min(1, progress)) * 1000) / 10;
    if (ascentPct !== this.lastAscentPct) {
      this.lastAscentPct = ascentPct;
      this.ascent.style.width = `${ascentPct}%`;
    }
    const wave = sim.winter?.wave;
    let guidance: string | null | undefined;
    for (const director of sim.directors ?? []) {
      if (director.guidance) {
        guidance = director.guidance;
        break;
      }
    }
    const altitude = guidance || (sim.winter?.chase && wave
      ? `❄ ${Math.max(0, Math.round((leadX - wave.frontX) / 10))} m behind`
      : `${sim.altitude.toFixed(0)} m`);
    if (this.altitude.textContent !== altitude) this.altitude.textContent = altitude;
    const hideStats = this.activePlugins.some((plugin) => Boolean(plugin.hideStats));
    const stats = hideStats ? '' : `Deaths ${sim.deaths}` + (sim.shrines.length ? ` · Shrines ${sim.shrines.length}` : '');
    if (this.stats.textContent !== stats) this.stats.textContent = stats;
    this.stats.hidden = hideStats;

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
    const sink1 = g.alive ? Math.max(g.drown, g.quicksandSink) : 0;
    const sinking1 = sink1 > 0.05 && g.alive;
    const head = speaking || sinking1 ? renderer.garyHeadScreen(1) : null;
    const headX = head ? Math.round(head.x * 2) / 2 : 0;
    const headY = head ? Math.round(head.y * 2) / 2 : 0;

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

    const viewWidth = this.root.clientWidth || (typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280);
    const x = speaking ? clampBubbleX(headX, this.bubble, viewWidth) : headX;
    let bubble1X = x;
    let bubble1Y = headY;
    for (const plugin of this.activePlugins) {
      const nextPos = plugin.layoutSpeech?.(sim, renderer, {
        x: bubble1X, y: bubble1Y, head, speaking, sinking: sinking1, shout: shout1, viewWidth,
      });
      if (nextPos) {
        bubble1X = nextPos.x;
        bubble1Y = nextPos.y;
      }
    }
    if (speaking && (bubble1X !== this.lastBubbleX || bubble1Y !== this.lastBubbleY)) {
      this.lastBubbleX = bubble1X;
      this.lastBubbleY = bubble1Y;
      this.bubble.style.transform = `translate(${bubble1X}px, ${bubble1Y}px) translate(-50%, -100%)`;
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
      const drownY = (speaking ? bubble1Y : headY) - (speaking ? 44 : 6);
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
    const reduced = this.prefersReducedMotion();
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

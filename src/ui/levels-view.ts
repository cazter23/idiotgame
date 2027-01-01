import { getExpeditionMap } from './expedition-map';
import { DEFAULT_CAMPAIGN_ID, type CampaignId } from '../sim/campaigns';
import { DEFAULT_LEVEL_ID, getLevel, levelsForCampaign, resolveLevelId, type GameMode } from '../sim/level';
import { ALL_SPOT_POWERS, normalizeLoadout, type PowerKind, type SpotPowerKind } from '../sim/powers';
import {
  HR_RANKS,
  POWER_UNLOCK_BY_LEVEL,
  levelLockButtonLabel,
  levelLockStampText,
  levelUnlockRequirement,
  powerChipLockTooltip,
  powerUnlockRequirement,
  sprintUnlockRequirement,
  type HrRankDef,
} from '../sim/progression';
import { isIronGaryOnly } from '../sim/modifiers';
import type { Modifiers } from '../sim/sim';
import { modeIcon, mountainPoster, sprintRuleIcon } from './art';
import { createNewBadge } from './unlock-indicators';
import { challenges } from './challenges';
import { challengeTierSummary } from './challenges-view';
import {
  LAST_LEVEL_STORAGE_KEY,
  LAST_MODE_STORAGE_KEY,
  LAST_SPRINT_OFFICIAL_STORAGE_KEY,
  LOADOUTS_STORAGE_KEY,
  climbButtonLabel,
  defaultLoadoutForLevel,
  formatLevelMeta,
  formatLevelStatus,
  formatSprintStatus,
  parseSavedLoadouts,
  type LoadoutsByLevel,
} from './level-select';
import { getPowerMeta, loadoutSpotPowers, slotKeyHint, slotMousePrefix } from './power-meta';
import type { RunRecords, SprintMedal, SprintRecord } from './run-records';
import type { GameSettings } from './settings';
import { hasSeenSprintGuide, openSprintGuide } from './sprint-guide';

interface LevelCardUi {
  card: HTMLElement;
  best: HTMLElement;
  sprintMedals: HTMLElement;
  lockStamp: HTMLElement;
  newBadge: HTMLElement;
}

export interface LevelsViewHooks {
  isTouch: boolean;
  tuning: boolean;
  getSettings: () => Readonly<GameSettings>;
  getModifiers: () => Modifiers;
  setModifiers: (next: Modifiers) => void;
  getBest: (levelId: string) => RunRecords | null;
  getSprintBest: (levelId: string) => SprintRecord | null;
  getCareerRank?: () => HrRankDef;
  isLevelUnlocked?: (levelId: string) => boolean;
  isPowerUnlocked?: (power: PowerKind) => boolean;
  isSprintUnlocked?: (levelId: string) => boolean;
  isLevelNew?: (levelId: string) => boolean;
  isPowerNew?: (power: PowerKind) => boolean;
  sanitizeLoadout?: (loadout?: readonly PowerKind[] | null, fallbackLevelId?: string) => readonly PowerKind[];
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onOpenChallenges: () => void;
  onOpenLeaderboard?: (levelId: string) => void;
  onBack: () => void;
  onStart: () => void;
  onStateChange: () => void;
}

function readSavedLoadouts(): LoadoutsByLevel {
  try {
    return parseSavedLoadouts(localStorage.getItem(LOADOUTS_STORAGE_KEY));
  } catch {
    return {};
  }
}

function saveLoadouts(loadouts: LoadoutsByLevel) {
  try {
    localStorage.setItem(LOADOUTS_STORAGE_KEY, JSON.stringify(loadouts));
  } catch {
    // Ignore storage errors when storage is unavailable.
  }
}

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors when storage is unavailable.
  }
}

const LADDER_TIERS: readonly SprintMedal[] = ['bronze', 'silver', 'gold', 'deity'];

function medalName(medal: SprintMedal) {
  return medal[0].toUpperCase() + medal.slice(1);
}

function levelMedalLadderHtml(
  targets: { bronzeSeconds: number; silverSeconds: number; goldSeconds: number; deitySeconds: number },
  earned: SprintMedal | null,
) {
  const earnedIdx = earned ? LADDER_TIERS.indexOf(earned) : -1;
  const times: Record<SprintMedal, number> = {
    bronze: targets.bronzeSeconds,
    silver: targets.silverSeconds,
    gold: targets.goldSeconds,
    deity: targets.deitySeconds,
  };
  return LADDER_TIERS.map((tier, idx) => {
    const isEarned = idx <= earnedIdx;
    const secs = times[tier];
    const m = Math.floor(secs / 60);
    const s = String(Math.floor(secs % 60)).padStart(2, '0');
    return (
      `<span class="level-medal-pip is-${tier}${isEarned ? ' is-earned' : ''}">` +
      `${isEarned ? '✓ ' : ''}${medalName(tier)} ${m}:${s}` +
      `</span>`
    );
  }).join('');
}

/** Pick a Mountain view: mode toggle, scalable Loadout Picker, expedition map, and modifier summary bar. */
export class LevelsView {
  readonly root: HTMLElement;
  readonly primaryButton: HTMLButtonElement;
  private activeCampaignId: CampaignId = DEFAULT_CAMPAIGN_ID;
  private selectedLevelId: string = DEFAULT_LEVEL_ID;
  private selectedMode: GameMode = 'casual';
  private sprintOfficial = true;
  private casualIronGary = false;
  private savedLoadouts: LoadoutsByLevel = readSavedLoadouts();
  private pendingSwapSlot: 0 | 1 | null = null;
  private readonly modeButtons = new Map<GameMode, HTMLButtonElement>();
  private readonly sprintLockIcon: HTMLElement;
  private readonly sprintHint: HTMLElement;
  private readonly rankStrip: HTMLElement;
  private readonly officialButtons = new Map<boolean, HTMLButtonElement>();
  private readonly loadoutButtons = new Map<SpotPowerKind, { button: HTMLButtonElement; badge: HTMLElement; newBadge: HTMLElement }>();
  private readonly sprintOpts: HTMLElement;
  private readonly map: HTMLElement;
  private readonly kit: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private readonly loadout: HTMLElement;
  private readonly levelCards = new Map<string, LevelCardUi>();
  private readonly markers = new Map<string, HTMLButtonElement>();
  private readonly levelModBar: HTMLElement;
  private readonly levelModLabel: HTMLElement;
  private readonly levelModMeter: HTMLElement;
  private readonly levelModMeterBars: HTMLElement[];
  private readonly levelModSummary: HTMLElement;
  private readonly levelModBtn: HTMLButtonElement;

  constructor(parent: HTMLElement, private readonly hooks: LevelsViewHooks) {
    const view = el('div', 'levels-view', parent);
    this.root = view;

    const details = el('div', 'expedition-details', view);
    const levelList = el('div', 'level-list', details);
    levelList.setAttribute('aria-live', 'polite');
    const modeBar = el('div', 'mode-bar', details);
    const modeToggle = el('div', 'mode-toggle', modeBar);
    modeToggle.setAttribute('role', 'radiogroup');
    modeToggle.setAttribute('aria-label', 'Game mode');
    let sprintLockIcon: HTMLElement | null = null;
    let sprintHint: HTMLElement | null = null;
    for (const [mode, label, tooltip] of [
      ['casual', 'Casual Stroll', 'Casual Stroll: Relaxed · Checkpoints'],
      ['sprint', 'Sunset Sprint', 'Sunset Sprint: Speedrun · Fixed seed'],
    ] as const) {
      const button = el('button', 'mode-btn', modeToggle);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.dataset.mode = mode;
      button.title = tooltip;
      const iconWrap = el('span', 'mode-btn-icon', button);
      iconWrap.innerHTML = modeIcon(mode);
      const copy = el('span', 'mode-btn-copy', button);
      el('span', 'mode-btn-title', copy).textContent = label;
      const hint = el('span', 'mode-hint', copy);
      hint.textContent = mode === 'casual' ? 'Checkpoints' : 'Race the clock';
      if (mode === 'sprint') {
        sprintHint = hint;
        sprintLockIcon = el('span', 'mode-lock-icon', button);
        sprintLockIcon.setAttribute('aria-hidden', 'true');
        sprintLockIcon.textContent = '🔒';
        sprintLockIcon.hidden = true;
      }
      button.addEventListener('click', () => this.setMode(mode));
      this.modeButtons.set(mode, button);
    }
    this.sprintLockIcon = sprintLockIcon!;
    this.sprintHint = sprintHint!;

    this.rankStrip = el('div', 'levels-rank-pill', view);
    this.rankStrip.dataset.hrRankPill = '';

    const sprintOpts = el('div', 'sprint-mode-options', modeBar);
    this.sprintOpts = sprintOpts;
    const officialToggle = el('div', 'official-toggle', sprintOpts);
    officialToggle.setAttribute('role', 'radiogroup');
    officialToggle.setAttribute('aria-label', 'Sunset Sprint rules');
    for (const [official, label] of [
      [true, 'Official'],
      [false, 'Practice'],
    ] as const) {
      const button = el('button', 'official-btn', officialToggle);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.dataset.official = String(official);
      const iconWrap = el('span', 'official-btn-icon', button);
      iconWrap.innerHTML = sprintRuleIcon(official);
      el('span', 'official-btn-label', button).textContent = label;
      const detail = official ? 'Official (One Life)' : 'Practice (Checkpoints, Unranked)';
      button.setAttribute('aria-label', detail);
      button.title = official ? 'Official: 1 Life · Medals · Fixed seed' : 'Practice: Checkpoints · Unranked';
      button.addEventListener('click', () => this.setSprintOfficial(official));
      this.officialButtons.set(official, button);
    }
    const guideBtn = el('button', 'levels-sprint-guide-btn', sprintOpts);
    guideBtn.type = 'button';
    guideBtn.textContent = '? Guide';
    guideBtn.title = 'How Sunset Sprint, Zeal, and Medals work';
    guideBtn.setAttribute('aria-label', 'Open Sunset Sprint Guide');
    guideBtn.addEventListener('click', () => {
      openSprintGuide({
        levelId: this.selectedLevelId,
        onCue: (cue) => this.hooks.onCue(cue),
        returnFocus: guideBtn,
      });
    });
    if (this.hooks.onOpenLeaderboard) {
      const leaderboardBtn = el('button', 'levels-leaderboard-btn', sprintOpts);
      leaderboardBtn.type = 'button';
      leaderboardBtn.textContent = '🏆 Leaderboard';
      leaderboardBtn.title = 'View Official Sunset Sprint Leaderboards';
      leaderboardBtn.addEventListener('click', () => {
        this.hooks.onCue('paper');
        this.hooks.onOpenLeaderboard?.(this.selectedLevelId);
      });
    }

    const loadoutBar = el('div', 'loadout-bar', view);
    this.loadout = loadoutBar;
    loadoutBar.setAttribute('role', 'group');
    loadoutBar.setAttribute('aria-label', `Power loadout (pick 2 of ${ALL_SPOT_POWERS.length} spot powers)`);
    el('span', 'loadout-label', loadoutBar).textContent = 'Powers';
    this.hint = el('span', 'kit-hint', loadoutBar);
    this.hint.setAttribute('aria-live', 'polite');
    const loadoutChips = el('div', 'loadout-chips', loadoutBar);

    const gustMeta = getPowerMeta('gust');
    const gustChip = el('span', 'loadout-chip is-locked', loadoutChips);
    gustChip.dataset.loadoutPower = 'gust';
    gustChip.dataset.note = `Drag · ${gustMeta.costLabel()} Faith`;
    gustChip.title = `${gustMeta.label} · Drag to cast`;
    const gustIcon = el('span', 'loadout-chip-icon', gustChip);
    gustIcon.setAttribute('aria-hidden', 'true');
    gustIcon.innerHTML = gustMeta.icon();
    const gustText = el('span', 'loadout-chip-text', gustChip);
    el('b', '', gustText).textContent = gustMeta.label;

    for (const kind of ALL_SPOT_POWERS) {
      const meta = getPowerMeta(kind);
      const button = el('button', 'loadout-chip is-spot', loadoutChips);
      button.type = 'button';
      button.dataset.loadoutPower = kind;
      const iconWrap = el('span', 'loadout-chip-icon', button);
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = meta.icon();
      const text = el('span', 'loadout-chip-text', button);
      el('b', '', text).textContent = meta.label;
      const badge = el('small', 'loadout-slot-badge', text);
      const newBadge = createNewBadge('NEW', 'hr-new-badge is-power-chip');
      newBadge.hidden = true;
      button.appendChild(newBadge);
      button.addEventListener('click', () => this.toggleLoadoutSpot(kind));
      this.loadoutButtons.set(kind, { button, badge, newBadge });
    }

    this.map = el('div', 'expedition-map', view);
    const mapDef = getExpeditionMap(this.activeCampaignId);
    this.map.innerHTML = mapDef.svg();
    const dots = el('div', 'level-dots', this.map);
    dots.setAttribute('role', 'radiogroup');
    dots.setAttribute('aria-label', 'Mountain trail');
    levelsForCampaign(this.activeCampaignId).forEach((entry, index) => {
      const dot = el('button', 'level-dot', dots);
      dot.type = 'button';
      dot.dataset.mountain = entry.id;
      dot.setAttribute('role', 'radio');
      dot.setAttribute('aria-label', `Select ${entry.name}`);
      dot.addEventListener('click', () => this.selectMountain(entry.id));
      const [x, y] = mapDef.camps[entry.id] ?? [400, 535];
      dot.style.left = `${x / 8}%`;
      dot.style.top = `${y / 6}%`;
      dot.dataset.stop = String(index + 1);
      dot.textContent = entry.name;
      this.markers.set(entry.id, dot);
      const card = el('section', 'level-card', levelList);
      card.dataset.levelId = entry.id;
      const posterFrame = el('div', 'poster-frame', card);
      posterFrame.innerHTML = mountainPoster(entry);
      const lockStamp = el('span', 'level-lock-stamp', posterFrame);
      lockStamp.hidden = true;
      const newBadge = createNewBadge('NEW', 'hr-new-badge is-level-ribbon');
      newBadge.hidden = true;
      posterFrame.appendChild(newBadge);

      const head = el('div', 'level-card-head', card);
      el('span', 'trail-number', head).textContent = String(index + 1).padStart(2, '0');
      const titleGroup = el('div', 'level-card-title', head);
      el('span', 'level-card-name', titleGroup).textContent = entry.name;

      el('p', 'level-card-sub', card).textContent = entry.subtitle;

      const foot = el('div', 'level-card-foot', card);
      const metaRow = el('div', 'level-card-meta', foot);
      const metaParts = formatLevelMeta(entry);
      const addMetaSep = () => {
        if (!metaRow.children.length) return;
        const sep = el('span', 'level-meta-sep', metaRow);
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';
      };
      for (const chipText of metaParts) {
        addMetaSep();
        el('span', 'level-meta-item', metaRow).textContent = chipText;
      }
      if (entry.danger) {
        addMetaSep();
        const danger = el('span', 'level-danger', metaRow);
        danger.setAttribute('aria-label', `Danger ${entry.danger} of 3`);
        const dangerLabel = el('span', 'level-danger-label', danger);
        dangerLabel.setAttribute('aria-hidden', 'true');
        dangerLabel.textContent = 'Danger';
        for (let pip = 0; pip < 3; pip++) {
          const mark = el('span', pip < entry.danger ? 'danger-pip is-on' : 'danger-pip', danger);
          mark.setAttribute('aria-hidden', 'true');
        }
      }
      const best = el('span', 'level-best', foot);
      const sprintMedals = el('div', 'level-medal-ladder', foot);
      sprintMedals.hidden = true;

      this.levelCards.set(entry.id, { card, best, sprintMedals, lockStamp, newBadge });
    });

    const levelModBar = el('div', 'level-modifiers', details);
    levelModBar.dataset.tier = '0';
    this.levelModBar = levelModBar;
    const modInfo = el('div', 'level-mod-info', levelModBar);
    const modHead = el('div', 'level-mod-head', modInfo);
    this.levelModLabel = el('span', 'level-mod-label', modHead);
    const modMeter = el('span', 'challenge-meter', modHead);
    modMeter.setAttribute('aria-hidden', 'true');
    this.levelModMeter = modMeter;
    this.levelModMeterBars = Array.from({ length: challenges.length }, () => el('span', 'challenge-meter-bar', modMeter));
    this.levelModSummary = el('span', 'level-mod-summary', modInfo);
    const levelModBtn = el('button', 'level-mod-btn', levelModBar);
    levelModBtn.type = 'button';
    levelModBtn.textContent = 'Challenges';
    levelModBtn.addEventListener('click', () => this.hooks.onOpenChallenges());
    this.levelModBtn = levelModBtn;

    const levelActions = el('div', 'pause-buttons', view);
    action(levelActions, 'Back', () => this.back());
    this.kit = action(levelActions, 'Powers', () => this.toggleKit());
    this.kit.classList.add('kit-toggle');
    this.showMap();
    const levelStartBtn = action(levelActions, 'Start climb', () => this.hooks.onStart(), true);
    levelStartBtn.setAttribute('aria-live', 'polite');
    this.primaryButton = levelStartBtn;
  }

  getSelectedLevelId(): string {
    return this.selectedLevelId;
  }

  getMode(): GameMode {
    return this.selectedMode;
  }

  getSprintOfficial(): boolean {
    return this.sprintOfficial;
  }

  isMapTarget(node: EventTarget | null): boolean {
    return node instanceof Node && this.map.contains(node);
  }

  back() {
    if (!this.loadout.hidden) this.toggleKit();
    else this.hooks.onBack();
  }

  showMap(visible = true) {
    this.loadout.hidden = visible;
    this.map.hidden = !visible;
    this.pendingSwapSlot = null;
    this.kit.setAttribute('aria-expanded', String(!visible));
  }

  private toggleKit() {
    this.showMap(this.map.hidden);
    this.syncLoadoutUi();
    this.hooks.onCue('paper');
    const firstSpot = loadoutSpotPowers(this.getLoadout())[0];
    const focus = this.loadout.hidden ? this.kit : this.loadoutButtons.get(firstSpot.kind)?.button;
    focus?.focus({ preventScroll: true });
  }

  /** Update selection state programmatically (used by Pause when opening from gameplay, Title, or Summary). */
  setSelectionState(opts: {
    levelId?: string;
    mode?: GameMode;
    sprintOfficial?: boolean;
    casualIronGary?: boolean;
    clearSwap?: boolean;
  }) {
    if (opts.levelId !== undefined) {
      const resolved = resolveLevelId(opts.levelId);
      const campaignLevels = levelsForCampaign(this.activeCampaignId);
      this.selectedLevelId = this.levelCards.has(resolved)
        ? resolved
        : (campaignLevels[0]?.id ?? DEFAULT_LEVEL_ID);
    }
    if (opts.mode !== undefined) this.selectedMode = opts.mode;
    if (opts.sprintOfficial !== undefined) this.sprintOfficial = opts.sprintOfficial;
    if (opts.casualIronGary !== undefined) this.casualIronGary = opts.casualIronGary;
    if (opts.clearSwap) this.pendingSwapSlot = null;
  }

  private isLevelUnlocked(levelId: string): boolean {
    return this.hooks.isLevelUnlocked ? this.hooks.isLevelUnlocked(levelId) : true;
  }

  private isPowerUnlocked(power: PowerKind): boolean {
    return this.hooks.isPowerUnlocked ? this.hooks.isPowerUnlocked(power) : true;
  }

  private isSprintUnlocked(levelId: string): boolean {
    return this.hooks.isSprintUnlocked ? this.hooks.isSprintUnlocked(levelId) : true;
  }

  private isLevelNew(levelId: string): boolean {
    return this.hooks.isLevelNew ? this.hooks.isLevelNew(levelId) : false;
  }

  private isPowerNew(power: PowerKind): boolean {
    return this.hooks.isPowerNew ? this.hooks.isPowerNew(power) : false;
  }

  /** Re-clamp selected mountain & mode to current progression unlocks (e.g. after Career reset). */
  clampSelectionToProgression() {
    const campaignLevels = levelsForCampaign(this.activeCampaignId);
    if (!this.levelCards.has(this.selectedLevelId) || !this.isLevelUnlocked(this.selectedLevelId)) {
      const unlocked = campaignLevels.filter((entry) => this.isLevelUnlocked(entry.id));
      const fallback = unlocked[unlocked.length - 1]?.id ?? campaignLevels[0]?.id ?? DEFAULT_LEVEL_ID;
      this.selectedLevelId = fallback;
      this.pendingSwapSlot = null;
    }
    this.revertSprintIfLocked();
  }

  private revertSprintIfLocked() {
    if (this.selectedMode !== 'sprint') return;
    if (this.isSprintUnlocked(this.selectedLevelId)) return;
    const selected = this.hooks.getModifiers();
    this.sprintOfficial = isIronGaryOnly(selected);
    selected.ironGary = this.casualIronGary;
    this.selectedMode = 'casual';
  }

  /** Active normalized 3-power loadout for a mountain (sanitized against locked powers without mutating storage). */
  getLoadout(levelId = this.selectedLevelId): readonly PowerKind[] {
    const resolved = resolveLevelId(levelId);
    const saved = this.savedLoadouts[resolved];
    const base = saved ? normalizeLoadout(saved) : defaultLoadoutForLevel(resolved);
    return this.hooks.sanitizeLoadout ? this.hooks.sanitizeLoadout(base, resolved) : base;
  }

  private setLevelLoadout(levelId: string, loadout: readonly PowerKind[]) {
    const resolved = resolveLevelId(levelId);
    const sanitized = this.hooks.sanitizeLoadout
      ? this.hooks.sanitizeLoadout(loadout, resolved)
      : normalizeLoadout(loadout);
    const normalized = [...sanitized];
    this.savedLoadouts = { ...this.savedLoadouts, [resolved]: normalized };
    saveLoadouts(this.savedLoadouts);
    this.syncLoadoutUi();
  }

  private toggleLoadoutSpot(kind: SpotPowerKind) {
    if (!this.isPowerUnlocked(kind)) return;
    const current = loadoutSpotPowers(this.getLoadout(this.selectedLevelId)).map((m) => m.kind);
    const activeIdx = current.indexOf(kind);
    if (activeIdx === 0 || activeIdx === 1) {
      if (this.pendingSwapSlot === activeIdx) {
        this.pendingSwapSlot = null;
      } else if (this.pendingSwapSlot !== null) {
        // Clicking the other active chip swaps Slot 1 & Slot 2 keybind order.
        const swapped: SpotPowerKind[] = [current[1], current[0]];
        this.pendingSwapSlot = null;
        this.setLevelLoadout(this.selectedLevelId, ['gust', ...swapped]);
        this.hooks.onCue('paper');
        return;
      } else {
        this.pendingSwapSlot = activeIdx;
      }
      this.hooks.onCue('paper');
      this.syncLoadoutUi();
      return;
    }
    // Clicking an inactive Spot power replaces the marked slot, or rotates out the oldest (slot 0).
    let next: SpotPowerKind[];
    if (this.pendingSwapSlot === 0) {
      next = [kind, current[1]];
    } else if (this.pendingSwapSlot === 1) {
      next = [current[0], kind];
    } else {
      next = [current[1], kind];
    }
    this.pendingSwapSlot = null;
    this.setLevelLoadout(this.selectedLevelId, ['gust', ...next]);
    this.hooks.onCue('paper');
  }

  syncLoadoutUi() {
    if (this.loadoutButtons.size === 0) return;
    const kit = this.getLoadout();
    const spots = loadoutSpotPowers(kit).map((m) => m.kind);
    const hasNewPower = ALL_SPOT_POWERS.some((kind) => this.isPowerUnlocked(kind) && this.isPowerNew(kind));
    this.kit.innerHTML = this.loadout.hidden
      ? `Powers ${kit.map(kind => getPowerMeta(kind).icon()).join('')}${hasNewPower ? '<span class="hr-new-badge is-kit-dot" aria-label="New power unlocked">NEW</span>' : ''}`
      : 'Back to map';
    this.kit.setAttribute(
      'aria-label',
      this.loadout.hidden
        ? `Change powers: ${kit.map(k => getPowerMeta(k).label).join(', ')}${hasNewPower ? ', new power available' : ''}`
        : 'Back to map',
    );
    this.hint.textContent = this.pendingSwapSlot === null
      ? 'Select a slot to swap powers.'
      : `Pick a replacement for ${getPowerMeta(spots[this.pendingSwapSlot]).label}.`;
    const s = this.hooks.getSettings();
    const slotShortcut = (slot: 0 | 1) => {
      if (this.hooks.isTouch) return `Slot ${slot + 1}`;
      return `${slotMousePrefix(slot, s.swapMousePowers)}${slotKeyHint(slot, s.keybinds)}`;
    };
    for (const [kind, { button, badge, newBadge }] of this.loadoutButtons) {
      const meta = getPowerMeta(kind);
      const unlocked = this.isPowerUnlocked(kind);
      const isNew = unlocked && this.isPowerNew(kind);
      newBadge.hidden = !isNew;
      button.classList.toggle('is-new-unlock', isNew);
      const gate = POWER_UNLOCK_BY_LEVEL[kind];
      button.dataset.note = unlocked
        ? `${meta.actionLabel} · ${meta.costLabel()} Faith`
        : gate ? `Clear ${getLevel(gate.requiredClearLevelId)?.name}` : 'Locked';
      const label = meta.label;
      button.classList.toggle('is-power-locked', !unlocked);
      button.disabled = !unlocked;
      if (!unlocked) {
        button.classList.remove('is-active', 'is-swap-ready');
        button.setAttribute('aria-pressed', 'false');
        badge.textContent = '🔒';
        badge.hidden = false;
        const tooltip = powerChipLockTooltip(kind) ?? powerUnlockRequirement(kind) ?? 'Locked';
        button.title = tooltip;
        button.setAttribute('aria-label', `${label}, locked. ${tooltip}`);
        continue;
      }
      const idx = spots.indexOf(kind);
      const active = idx === 0 || idx === 1;
      const marked = active && this.pendingSwapSlot === idx;
      button.classList.toggle('is-active', active);
      button.classList.toggle('is-swap-ready', marked);
      button.setAttribute('aria-pressed', String(active));
      badge.textContent = marked ? 'Swap' : active ? String(idx + 1) : '';
      badge.hidden = !active;
      const shortcut = active ? slotShortcut(idx as 0 | 1) : null;
      button.title = shortcut ? `${label} · ${shortcut}` : `Equip ${label}`;
      button.setAttribute(
        'aria-label',
        active ? `${label}, slot ${idx + 1}${marked ? ' (swap)' : ''}` : `Equip ${label}`,
      );
    }
  }

  private setMode(mode: GameMode) {
    if (mode === this.selectedMode) return;
    if (mode === 'sprint' && !this.isSprintUnlocked(this.selectedLevelId)) return;
    const selected = this.hooks.getModifiers();
    if (mode === 'sprint') {
      this.casualIronGary = Boolean(selected.ironGary);
      if (this.sprintOfficial) {
        this.hooks.setModifiers({ ironGary: true });
      } else {
        selected.ironGary = false;
      }
    } else {
      this.sprintOfficial = isIronGaryOnly(selected);
      selected.ironGary = this.casualIronGary;
    }
    this.selectedMode = mode;
    savePreference(LAST_MODE_STORAGE_KEY, mode);
    this.hooks.onCue('paper');
    this.hooks.onStateChange();
    if (mode === 'sprint' && !hasSeenSprintGuide()) {
      openSprintGuide({
        levelId: this.selectedLevelId,
        onCue: (cue) => this.hooks.onCue(cue),
        returnFocus: this.modeButtons.get('sprint') ?? null,
      });
    }
  }

  private setSprintOfficial(official: boolean) {
    if (this.selectedMode !== 'sprint' || this.sprintOfficial === official) return;
    this.sprintOfficial = official;
    savePreference(LAST_SPRINT_OFFICIAL_STORAGE_KEY, String(official));
    const selected = this.hooks.getModifiers();
    this.hooks.setModifiers(official ? { ironGary: true } : { ...selected, ironGary: false });
    this.hooks.onCue('paper');
    this.hooks.onStateChange();
  }

  stepLevel(direction: number) {
    const campaignLevels = levelsForCampaign(this.activeCampaignId);
    if (campaignLevels.length === 0) return;
    const index = campaignLevels.findIndex((entry) => entry.id === this.selectedLevelId);
    const base = index < 0 ? 0 : index;
    this.selectMountain(campaignLevels[(base + direction + campaignLevels.length) % campaignLevels.length].id);
  }

  selectMountain(id: string) {
    if (!this.levelCards.has(id)) return;
    if (this.isLevelUnlocked(id)) {
      savePreference(LAST_LEVEL_STORAGE_KEY, id);
    }
    if (id === this.selectedLevelId) return;
    this.selectedLevelId = id;
    this.pendingSwapSlot = null;
    this.revertSprintIfLocked();
    this.hooks.onCue('paper');
    this.hooks.onStateChange();
    if (this.map.contains(document.activeElement)) this.markers.get(id)?.focus({ preventScroll: true });
  }

  syncModeUi() {
    this.revertSprintIfLocked();
    const sprintUnlocked = this.isSprintUnlocked(this.selectedLevelId);
    const sprint = this.selectedMode === 'sprint';
    for (const [mode, button] of this.modeButtons) {
      const on = mode === this.selectedMode;
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-checked', String(on));
      if (mode === 'sprint') {
        button.classList.toggle('is-locked', !sprintUnlocked);
        button.disabled = !sprintUnlocked;
        this.sprintLockIcon.hidden = sprintUnlocked;
        this.sprintHint.textContent = sprintUnlocked ? 'Race the clock' : 'Clear Casual first';
        const lockTip = sprintUnlockRequirement(this.selectedLevelId);
        button.title = sprintUnlocked ? 'Sunset Sprint: Speedrun · Fixed seed' : lockTip;
        button.setAttribute(
          'aria-label',
          sprintUnlocked ? 'Sunset Sprint' : `Sunset Sprint locked. ${lockTip}`,
        );
      }
    }
    this.sprintOpts.hidden = !sprint;
    for (const [official, button] of this.officialButtons) {
      const on = official === this.sprintOfficial;
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-checked', String(on));
    }
  }

  syncModifiersBar(selected: Readonly<Modifiers>) {
    const { sprint, names, count, tier, tierTitle } = challengeTierSummary(
      selected,
      this.selectedMode,
      this.sprintOfficial,
      this.hooks.tuning,
    );
    const officialSprint = sprint && this.sprintOfficial && isIronGaryOnly(selected);
    this.levelModBar.dataset.tier = officialSprint ? '0' : String(tier);
    this.levelModBar.classList.toggle('is-official-sprint', officialSprint);
    this.levelModLabel.textContent = officialSprint ? 'Official Sprint' : tierTitle;
    this.levelModLabel.hidden = officialSprint || count === 0;
    this.levelModMeter.hidden = true;
    this.levelModMeterBars.forEach((bar, index) => bar.classList.toggle('is-lit', index < count));
    this.levelModBtn.hidden = officialSprint;
    this.levelModBtn.textContent = count ? `Challenges (${count})` : 'Challenges';
    this.levelModBtn.classList.toggle('has-active', count > 0);
    for (const child of [...this.levelModSummary.children]) child.remove();
    this.levelModSummary.textContent = '';
    if (officialSprint) {
      this.levelModSummary.textContent = 'Official · 1 Life · Ranked';
    } else if (sprint) {
      if (count) {
        for (const name of names) {
          el('span', 'mod-pill', this.levelModSummary).textContent = name;
        }
        el('span', 'mod-note', this.levelModSummary).textContent = 'Practice · Unranked';
      }
    } else if (count) {
      for (const name of names) {
        el('span', 'mod-pill', this.levelModSummary).textContent = name;
      }
    } else if (this.hooks.tuning) {
      this.levelModSummary.textContent = 'Personal bests paused';
    }
  }

  /** Refresh mode buttons, loadout chips, mountain cards, dots, and modifier summary bar. */
  sync(selected: Readonly<Modifiers>) {
    this.syncModeUi();
    const active = getLevel(this.selectedLevelId);
    const activeUnlocked = this.isLevelUnlocked(this.selectedLevelId);
    this.primaryButton.disabled = !activeUnlocked;
    this.primaryButton.classList.toggle('is-locked', !activeUnlocked);
    this.primaryButton.textContent = activeUnlocked
      ? climbButtonLabel(active, this.selectedMode)
      : (levelLockButtonLabel(this.selectedLevelId) ?? 'Locked');

    const rank = this.hooks.getCareerRank ? this.hooks.getCareerRank() : HR_RANKS[0];
    this.rankStrip.innerHTML =
      `<span class="levels-rank-code">R${rank.rank}</span>` +
      `<span class="levels-rank-title">${rank.title}</span>` +
      `<span class="levels-rank-rate">${rank.payGradeMultiplier.toFixed(2)}× ★</span>`;
    this.rankStrip.title = `Rank ${rank.rank} · ${rank.title} · Pay Grade ${rank.payGradeMultiplier.toFixed(2)}×`;

    this.syncLoadoutUi();

    for (const entry of levelsForCampaign(this.activeCampaignId)) {
      const ui = this.levelCards.get(entry.id);
      if (!ui) continue;
      const isSelected = entry.id === this.selectedLevelId;
      const unlocked = this.isLevelUnlocked(entry.id);
      const isNew = unlocked && this.isLevelNew(entry.id);
      ui.newBadge.hidden = !isNew;
      ui.card.classList.toggle('is-new-unlock', isNew);
      let completed = false;
      ui.card.classList.toggle('is-locked', !unlocked);
      if (!unlocked) {
        const req = levelUnlockRequirement(entry.id) ?? 'Locked';
        ui.lockStamp.hidden = false;
        ui.lockStamp.textContent = levelLockStampText(entry.id) ?? 'SEALED';
        ui.best.textContent = `🔒 ${req}`;
        ui.sprintMedals.hidden = true;
      } else if (this.selectedMode === 'sprint') {
        ui.lockStamp.hidden = true;
        const record = this.hooks.getSprintBest(entry.id);
        const status = formatSprintStatus(entry, record);
        completed = status.completed;
        ui.best.textContent = status.completed ? `✓ ${status.text}` : status.text;
        ui.sprintMedals.hidden = !entry.sprint;
        if (entry.sprint) {
          ui.sprintMedals.innerHTML = levelMedalLadderHtml(entry.sprint, record?.medal ?? null);
        }
      } else {
        ui.lockStamp.hidden = true;
        const best = this.hooks.getBest(entry.id);
        const status = formatLevelStatus(entry, best);
        completed = status.completed;
        ui.best.textContent = status.completed ? `✓ ${status.text}` : status.text;
        ui.sprintMedals.hidden = true;
      }

      ui.card.classList.toggle('is-selected', isSelected);
      ui.card.classList.toggle('is-completed', completed);
      ui.card.hidden = !isSelected;
      const dot = this.markers.get(entry.id)!;
      dot.classList.toggle('is-locked', !unlocked);
      dot.classList.toggle('is-new-unlock', isNew);
      dot.classList.toggle('is-completed', completed);
      dot.classList.toggle('is-selected', isSelected);
      dot.setAttribute('aria-checked', String(isSelected));
      dot.title = unlocked ? entry.name : levelUnlockRequirement(entry.id) ?? 'Locked';
      dot.tabIndex = isSelected ? 0 : -1;
      if (isSelected) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    }
    this.syncModifiersBar(selected);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

function action(parent: HTMLElement, label: string, run: () => void, primary = false) {
  const button = el('button', primary ? 'pause-action primary' : 'pause-action', parent);
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

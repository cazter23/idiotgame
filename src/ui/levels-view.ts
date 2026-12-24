import { DEFAULT_LEVEL_ID, LEVELS, getLevel, resolveLevelId, type GameMode } from '../sim/level';
import { ALL_SPOT_POWERS, normalizeLoadout, type PowerKind, type SpotPowerKind } from '../sim/powers';
import type { Modifiers } from '../sim/sim';
import { modeIcon, mountainPoster, sprintRuleIcon } from './art';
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
  sprintMedalLabel,
  type LoadoutsByLevel,
} from './level-select';
import { getPowerMeta, loadoutSpotPowers, slotHudKeyHint, slotMousePrefix } from './power-meta';
import type { RunRecords, SprintMedal, SprintRecord } from './run-records';
import type { GameSettings } from './settings';

interface LevelCardUi {
  card: HTMLButtonElement;
  best: HTMLElement;
  sprintBadge: HTMLElement;
  sprintMedals: HTMLElement;
}

export interface LevelsViewHooks {
  isTouch: boolean;
  tuning: boolean;
  isActiveView: () => boolean;
  getSettings: () => Readonly<GameSettings>;
  getModifiers: () => Modifiers;
  setModifiers: (next: Modifiers) => void;
  getBest: (levelId: string) => RunRecords | null;
  getSprintBest: (levelId: string) => SprintRecord | null;
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onOpenChallenges: () => void;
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

/** Pick a Mountain view: mode toggle, scalable Loadout Picker, mountain carousel, and modifier summary bar. */
export class LevelsView {
  readonly root: HTMLElement;
  readonly primaryButton: HTMLButtonElement;
  private selectedLevelId: string = DEFAULT_LEVEL_ID;
  private selectedMode: GameMode = 'casual';
  private sprintOfficial = true;
  private casualIronGary = false;
  private savedLoadouts: LoadoutsByLevel = readSavedLoadouts();
  private pendingSwapSlot: 0 | 1 | null = null;
  private readonly modeButtons = new Map<GameMode, HTMLButtonElement>();
  private readonly officialButtons = new Map<boolean, HTMLButtonElement>();
  private readonly loadoutButtons = new Map<SpotPowerKind, { button: HTMLButtonElement; badge: HTMLElement }>();
  private readonly sprintOpts: HTMLElement;
  private readonly carousel: HTMLElement;
  private readonly levelList: HTMLElement;
  private readonly levelCards = new Map<string, LevelCardUi>();
  private readonly levelDots = new Map<string, HTMLButtonElement>();
  private readonly levelModBar: HTMLElement;
  private readonly levelModLabel: HTMLElement;
  private readonly levelModMeter: HTMLElement;
  private readonly levelModMeterBars: HTMLElement[];
  private readonly levelModSummary: HTMLElement;
  private readonly levelModBtn: HTMLButtonElement;

  constructor(parent: HTMLElement, private readonly hooks: LevelsViewHooks) {
    const view = el('div', 'levels-view', parent);
    this.root = view;

    const modeBar = el('div', 'mode-bar', view);
    const modeToggle = el('div', 'mode-toggle', modeBar);
    modeToggle.setAttribute('role', 'radiogroup');
    modeToggle.setAttribute('aria-label', 'Game mode');
    for (const [mode, label, sub] of [
      ['casual', 'Casual Stroll', 'Checkpoints'],
      ['sprint', 'Sunset Sprint', 'Fixed seed'],
    ] as const) {
      const button = el('button', 'mode-btn', modeToggle);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.dataset.mode = mode;
      const iconWrap = el('span', 'mode-btn-icon', button);
      iconWrap.innerHTML = modeIcon(mode);
      const copy = el('span', 'mode-btn-copy', button);
      el('span', 'mode-btn-title', copy).textContent = label;
      el('span', 'mode-btn-sub', copy).textContent = sub;
      button.addEventListener('click', () => this.setMode(mode));
      this.modeButtons.set(mode, button);
    }

    const sprintOpts = el('div', 'sprint-mode-options', modeBar);
    this.sprintOpts = sprintOpts;
    const officialToggle = el('div', 'official-toggle', sprintOpts);
    officialToggle.setAttribute('role', 'radiogroup');
    officialToggle.setAttribute('aria-label', 'Sunset Sprint rules');
    for (const [official, label, badge] of [
      [true, 'Official', '1 life'],
      [false, 'Practice', 'Unranked'],
    ] as const) {
      const button = el('button', 'official-btn', officialToggle);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.dataset.official = String(official);
      const iconWrap = el('span', 'official-btn-icon', button);
      iconWrap.innerHTML = sprintRuleIcon(official);
      el('span', 'official-btn-label', button).textContent = label;
      el('span', 'official-btn-tag', button).textContent = badge;
      const detail = official ? 'Official (One Life)' : 'Practice (Checkpoints, Unranked)';
      button.setAttribute('aria-label', detail);
      button.title = official ? 'Official: 1 life · Fixed seed · Medals & PBs' : 'Practice: Checkpoints · Unranked';
      button.addEventListener('click', () => this.setSprintOfficial(official));
      this.officialButtons.set(official, button);
    }

    const loadoutBar = el('div', 'loadout-bar', view);
    loadoutBar.setAttribute('role', 'group');
    loadoutBar.setAttribute('aria-label', `Power loadout (pick 2 of ${ALL_SPOT_POWERS.length} spot powers)`);
    const loadoutChips = el('div', 'loadout-chips', loadoutBar);

    const gustMeta = getPowerMeta('gust');
    const gustChip = el('span', 'loadout-chip is-locked', loadoutChips);
    gustChip.dataset.loadoutPower = 'gust';
    gustChip.innerHTML =
      `<span class="loadout-chip-icon" aria-hidden="true">${gustMeta.icon()}</span>` +
      `<span class="loadout-chip-text"><b>${gustMeta.label}</b><small>Drag</small></span>`;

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
      button.addEventListener('click', () => this.toggleLoadoutSpot(kind));
      this.loadoutButtons.set(kind, { button, badge });
    }

    const carousel = el('div', 'level-carousel', view);
    this.carousel = carousel;
    const arrow = (direction: number, label: string) => {
      const button = el('button', 'level-arrow', carousel);
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.dataset.navSkip = '';
      button.hidden = LEVELS.length < 2;
      button.addEventListener('click', () => this.stepLevel(direction));
    };
    arrow(-1, 'Previous mountain');
    const levelList = el('div', 'level-list', carousel);
    this.levelList = levelList;
    arrow(1, 'Next mountain');
    levelList.setAttribute('role', 'radiogroup');
    levelList.setAttribute('aria-label', 'Pick a mountain');

    LEVELS.forEach((entry, index) => {
      const card = el('button', 'level-card', levelList);
      card.type = 'button';
      card.setAttribute('role', 'radio');
      card.dataset.levelId = entry.id;
      el('div', 'poster-frame', card).innerHTML = mountainPoster(entry);

      const head = el('div', 'level-card-head', card);
      const titleGroup = el('div', 'level-card-title', head);
      el('span', 'level-card-name', titleGroup).textContent = entry.name;
      if (entry.badge) {
        el('span', 'level-badge', titleGroup).textContent = entry.badge;
      }
      const stamp = el('span', 'level-card-stamp', head);
      stamp.setAttribute('aria-hidden', 'true');
      stamp.textContent = `${index + 1} / ${LEVELS.length}`;

      el('p', 'level-card-sub', card).textContent = entry.subtitle;

      const foot = el('div', 'level-card-foot', card);
      const metaRow = el('div', 'level-card-meta', foot);
      for (const chipText of formatLevelMeta(entry)) {
        el('span', 'level-chip', metaRow).textContent = chipText;
      }
      if (entry.danger) {
        const danger = el('span', 'level-chip level-danger', metaRow);
        danger.setAttribute('aria-label', `Danger ${entry.danger} of 3`);
        for (let pip = 0; pip < 3; pip++) {
          const mark = el('span', pip < entry.danger ? 'danger-pip is-on' : 'danger-pip', danger);
          mark.setAttribute('aria-hidden', 'true');
        }
      }
      const best = el('span', 'level-best', foot);
      const sprintBadge = el('span', 'sprint-medal-badge', foot);
      sprintBadge.hidden = true;
      const sprintMedals = el('div', 'level-medal-ladder', foot);
      sprintMedals.hidden = true;

      card.addEventListener('click', () => this.selectMountain(entry.id));
      this.levelCards.set(entry.id, { card, best, sprintBadge, sprintMedals });
    });

    const dots = el('div', 'level-dots', view);
    dots.hidden = LEVELS.length < 2;
    for (const entry of LEVELS) {
      const dot = el('button', 'level-dot', dots);
      dot.type = 'button';
      dot.dataset.navSkip = '';
      dot.setAttribute('aria-label', `Select ${entry.name}`);
      dot.addEventListener('click', () => this.selectMountain(entry.id));
      this.levelDots.set(entry.id, dot);
    }

    // Wait for native scroll snapping so a fling only plays one selection sound.
    const settle = () => {
      if (!this.hooks.isActiveView() || !levelList.clientWidth) return;
      const center = levelList.scrollLeft + levelList.clientWidth / 2;
      for (const [id, { card }] of this.levelCards) {
        if (Math.abs(card.offsetLeft + card.offsetWidth / 2 - center) < card.offsetWidth / 2) {
          this.selectMountain(id);
          break;
        }
      }
    };
    if ('onscrollend' in window) {
      levelList.addEventListener('scrollend', settle);
    } else {
      let timer: number;
      levelList.addEventListener('scroll', () => {
        clearTimeout(timer);
        timer = window.setTimeout(settle, 120);
      });
    }

    const levelModBar = el('div', 'level-modifiers', view);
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
    action(levelActions, 'Back', () => this.hooks.onBack());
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

  /** True when the given DOM node sits inside the mountain carousel (owns Left/Right navigation). */
  isCarouselTarget(node: EventTarget | null): boolean {
    return node instanceof Node && this.carousel.contains(node);
  }

  /** Update selection state programmatically (used by Pause when opening from gameplay, Title, or Summary). */
  setSelectionState(opts: {
    levelId?: string;
    mode?: GameMode;
    sprintOfficial?: boolean;
    casualIronGary?: boolean;
    clearSwap?: boolean;
  }) {
    if (opts.levelId !== undefined) this.selectedLevelId = resolveLevelId(opts.levelId);
    if (opts.mode !== undefined) this.selectedMode = opts.mode;
    if (opts.sprintOfficial !== undefined) this.sprintOfficial = opts.sprintOfficial;
    if (opts.casualIronGary !== undefined) this.casualIronGary = opts.casualIronGary;
    if (opts.clearSwap) this.pendingSwapSlot = null;
  }

  /** Active normalized 3-power loadout for a mountain (or the currently selected mountain). */
  getLoadout(levelId = this.selectedLevelId): readonly PowerKind[] {
    const resolved = resolveLevelId(levelId);
    const saved = this.savedLoadouts[resolved];
    return saved ? normalizeLoadout(saved) : defaultLoadoutForLevel(resolved);
  }

  private setLevelLoadout(levelId: string, loadout: readonly PowerKind[]) {
    const resolved = resolveLevelId(levelId);
    const normalized = [...normalizeLoadout(loadout)];
    this.savedLoadouts = { ...this.savedLoadouts, [resolved]: normalized };
    saveLoadouts(this.savedLoadouts);
    this.syncLoadoutUi();
  }

  private toggleLoadoutSpot(kind: SpotPowerKind) {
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
    const spots = loadoutSpotPowers(this.getLoadout(this.selectedLevelId)).map((m) => m.kind);
    const s = this.hooks.getSettings();
    const slotCopy = (slot: 0 | 1) => {
      if (this.hooks.isTouch) return `SLOT ${slot + 1}`;
      const mouse = slotMousePrefix(slot, s.swapMousePowers)
        .replace('Right-click / ', 'RMB / ')
        .replace('Middle-click / ', 'MMB / ');
      const key = slotHudKeyHint(slot, s.keybinds);
      return `${mouse}${key}`;
    };
    for (const [kind, { button, badge }] of this.loadoutButtons) {
      const idx = spots.indexOf(kind);
      const active = idx === 0 || idx === 1;
      const marked = active && this.pendingSwapSlot === idx;
      button.classList.toggle('is-active', active);
      button.classList.toggle('is-swap-ready', marked);
      button.setAttribute('aria-pressed', String(active));
      badge.textContent = marked
        ? `SWAP SLOT ${idx + 1}`
        : active
          ? slotCopy(idx)
          : 'Equip';
    }
  }

  private setMode(mode: GameMode) {
    if (mode === this.selectedMode) return;
    const selected = this.hooks.getModifiers();
    if (mode === 'sprint') {
      this.casualIronGary = Boolean(selected.ironGary);
      if (this.sprintOfficial) {
        this.hooks.setModifiers({ ironGary: true });
      } else {
        selected.ironGary = false;
      }
    } else {
      this.sprintOfficial = Boolean(selected.ironGary);
      selected.ironGary = this.casualIronGary;
    }
    this.selectedMode = mode;
    savePreference(LAST_MODE_STORAGE_KEY, mode);
    this.hooks.onCue('paper');
    this.hooks.onStateChange();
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
    const index = LEVELS.findIndex((entry) => entry.id === this.selectedLevelId);
    this.selectMountain(LEVELS[(index + direction + LEVELS.length) % LEVELS.length].id);
  }

  selectMountain(id: string) {
    savePreference(LAST_LEVEL_STORAGE_KEY, id);
    if (id === this.selectedLevelId) return;
    this.selectedLevelId = id;
    this.pendingSwapSlot = null;
    this.hooks.onCue('paper');
    this.hooks.onStateChange();
    if (this.levelList.contains(document.activeElement)) {
      this.levelCards.get(id)?.card.focus({ preventScroll: true });
    }
  }

  centerMountain(behavior: ScrollBehavior) {
    const card = this.levelCards.get(this.selectedLevelId)?.card;
    if (!card) return;
    const left = card.offsetLeft + (card.offsetWidth - this.levelList.clientWidth) / 2;
    this.levelList.scrollTo({ left, behavior });
  }

  syncModeUi() {
    const sprint = this.selectedMode === 'sprint';
    for (const [mode, button] of this.modeButtons) {
      const on = mode === this.selectedMode;
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-checked', String(on));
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
    const officialSprint = sprint && this.sprintOfficial;
    this.levelModBar.dataset.tier = officialSprint ? '0' : String(tier);
    this.levelModBar.classList.toggle('is-official-sprint', officialSprint);
    this.levelModLabel.textContent = officialSprint ? 'Official Sprint' : tierTitle;
    this.levelModMeter.hidden = officialSprint;
    this.levelModMeterBars.forEach((bar, index) => bar.classList.toggle('is-lit', index < count));
    this.levelModBtn.hidden = officialSprint;
    this.levelModBtn.textContent = count ? `Challenges (${count})` : 'Challenges';
    this.levelModBtn.classList.toggle('has-active', count > 0);
    for (const child of [...this.levelModSummary.children]) child.remove();
    this.levelModSummary.textContent = '';
    if (officialSprint) {
      this.levelModSummary.textContent = 'Fixed seed · Medals & personal bests';
    } else if (sprint) {
      if (count) {
        for (const name of names) {
          el('span', 'mod-pill', this.levelModSummary).textContent = name;
        }
        el('span', 'mod-note', this.levelModSummary).textContent = 'Practice · Unranked';
      } else {
        this.levelModSummary.textContent = 'Checkpoints · Unranked';
      }
    } else if (count) {
      for (const name of names) {
        el('span', 'mod-pill', this.levelModSummary).textContent = name;
      }
    } else {
      this.levelModSummary.textContent = this.hooks.tuning
        ? 'Personal bests paused'
        : 'Personal bests enabled';
    }
  }

  /** Refresh mode buttons, loadout chips, mountain cards, dots, and modifier summary bar. */
  sync(selected: Readonly<Modifiers>) {
    const active = getLevel(this.selectedLevelId);
    this.primaryButton.textContent = climbButtonLabel(active, this.selectedMode);
    this.syncModeUi();
    this.syncLoadoutUi();

    for (const entry of LEVELS) {
      const ui = this.levelCards.get(entry.id);
      if (!ui) continue;
      const isSelected = entry.id === this.selectedLevelId;
      let completed: boolean;
      if (this.selectedMode === 'sprint') {
        const record = this.hooks.getSprintBest(entry.id);
        const status = formatSprintStatus(entry, record);
        completed = status.completed;
        ui.best.textContent = status.completed ? `✓ ${status.text}` : status.text;
        ui.sprintBadge.hidden = !status.medal;
        if (status.medal) {
          ui.sprintBadge.textContent = sprintMedalLabel(status.medal);
          ui.sprintBadge.className = `sprint-medal-badge is-${status.medal}`;
        }
        ui.sprintMedals.hidden = !entry.sprint;
        if (entry.sprint) {
          ui.sprintMedals.innerHTML = levelMedalLadderHtml(entry.sprint, record?.medal ?? null);
        }
      } else {
        const best = this.hooks.getBest(entry.id);
        const status = formatLevelStatus(entry, best);
        completed = status.completed;
        ui.best.textContent = status.completed ? `✓ ${status.text}` : status.text;
        ui.sprintBadge.hidden = true;
        ui.sprintMedals.hidden = true;
      }

      ui.card.classList.toggle('is-selected', isSelected);
      ui.card.classList.toggle('is-completed', completed);
      ui.card.setAttribute('aria-checked', String(isSelected));
      ui.card.tabIndex = isSelected ? 0 : -1;
    }

    for (const [id, dot] of this.levelDots) {
      const isSelected = id === this.selectedLevelId;
      dot.classList.toggle('is-selected', isSelected);
      if (isSelected) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    }

    if (this.hooks.isActiveView()) this.centerMountain('auto');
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

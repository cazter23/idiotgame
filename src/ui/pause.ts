import type { AudioMode } from '../audio/game-audio';
import { DEFAULT_LEVEL_ID, LEVELS, getLevel, nextLevel, resolveLevelId, type GameMode } from '../sim/level';
import { ALL_SPOT_POWERS, normalizeLoadout, type PowerKind, type SpotPowerKind } from '../sim/powers';
import { art, challengeIcon, modeIcon, mountainPoster, sprintRuleIcon, titleLogo } from './art';
import { challenges, activeChallenges, activeBonusChallenges } from './challenges';
import type { Modifiers, Sim } from '../sim/sim';
import { LevelLoadingOverlay } from './level-loading';
import {
  LAST_LEVEL_STORAGE_KEY,
  LOADOUTS_STORAGE_KEY,
  climbButtonLabel,
  defaultLoadoutForLevel,
  defaultSelectedLevel,
  formatLevelMeta,
  formatLevelStatus,
  formatSprintStatus,
  parseSavedLoadouts,
  sprintMedalLabel,
  type LoadoutsByLevel,
} from './level-select';
import {
  getPowerMeta,
  loadoutMeta,
  loadoutSpotPowers,
  POWER_META,
  powerKeyHint,
  powerMousePrefix,
  slotHudKeyHint,
  slotMousePrefix,
  touchShortcutHelp,
} from './power-meta';
import { directionForKey, focusInDirection, type NavDirection } from './menu-nav';
import { RunSummary } from './run-summary';
import { formatSprintTime, nextSprintMedal, type SprintMedal, type SprintRecord } from './run-records';
import { formatKeyLabel, type GameSettings, type SettingsStore } from './settings';
import { SettingsPanel } from './settings-panel';
import './pause.css';

export type PauseState = 'running' | 'paused' | 'menu' | 'title' | 'levels' | 'challenges' | 'loading' | 'settings' | 'summary';
type MenuView = 'menu' | 'title' | 'levels' | 'challenges' | 'settings' | 'summary';

const touch = () => matchMedia('(pointer: coarse)').matches;

const HEADINGS: Record<MenuView, string> = {
  menu: 'Paused',
  title: 'Keep Gary Alive',
  levels: 'Pick a Mountain',
  settings: 'Settings',
  challenges: 'Challenges',
  summary: 'Junior God Review',
};

interface PauseChrome {
  button: HTMLButtonElement;
  pill: HTMLButtonElement;
  menu: HTMLElement;
  panel: HTMLElement;
  heading: HTMLElement;
  muteBtn: HTMLButtonElement;
}

interface PauseViewUi {
  view: HTMLElement;
  resume: HTMLButtonElement;
  restart: HTMLButtonElement;
  switchOfficial: HTMLButtonElement;
  meta: HTMLElement;
  trail: HTMLElement;
  trailReadout: HTMLElement;
  trailTrack: HTMLElement;
  stats: HTMLElement;
  pauseHelp: HTMLElement;
}

interface LevelsViewUi {
  view: HTMLElement;
  levelList: HTMLElement;
  levelModBar: HTMLElement;
  levelModLabel: HTMLElement;
  levelModMeter: HTMLElement;
  levelModMeterBars: HTMLElement[];
  levelModSummary: HTMLElement;
  levelModBtn: HTMLButtonElement;
  levelStartBtn: HTMLButtonElement;
  modeButtons: Map<GameMode, HTMLButtonElement>;
  sprintOpts: HTMLElement;
  officialButtons: Map<boolean, HTMLButtonElement>;
  loadoutButtons: Map<SpotPowerKind, { button: HTMLButtonElement; badge: HTMLElement }>;
}

interface ChallengesViewUi {
  view: HTMLElement;
  banner: HTMLElement;
  tierLabel: HTMLElement;
  meterBars: HTMLElement[];
  mountainPill: HTMLElement;
  status: HTMLElement;
  clearBtn: HTMLButtonElement;
  startBtn: HTMLButtonElement;
  done: HTMLButtonElement;
}

interface SummaryViewUi {
  view: HTMLElement;
  summary: RunSummary;
  nextLevelBtn: HTMLButtonElement;
  officialBtn: HTMLButtonElement;
  againBtn: HTMLButtonElement;
}

interface PauseHooks {
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onChange: (paused: boolean, audioMode: AudioMode) => void;
  tuning: boolean;
  onStart?: (selected: Modifiers, levelId: string, mode: GameMode, loadout?: readonly PowerKind[]) => void;
  onPrepareLevel?: (
    selected: Modifiers,
    levelId: string,
    onProgress: (pct: number, stage: number) => void,
    mode: GameMode,
    loadout?: readonly PowerKind[],
  ) => Promise<void>;
  onDeploy?: (selected: Modifiers, levelId: string, mode: GameMode, loadout?: readonly PowerKind[]) => void;
  onRestart: () => void;
  onSwitchOfficial?: () => void;
  onNextLevel: (levelId: string) => void;
  onTitle: () => void;
}

interface LevelCardUi {
  card: HTMLButtonElement;
  best: HTMLElement;
  sprintBadge: HTMLElement;
  sprintMedals: HTMLElement;
}

interface ChallengeCardUi {
  card: HTMLElement;
  toggle: HTMLInputElement;
  state: HTMLElement;
}

function readSavedLevel(): string | null {
  try {
    return localStorage.getItem(LAST_LEVEL_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveLastLevel(levelId: string) {
  try {
    localStorage.setItem(LAST_LEVEL_STORAGE_KEY, levelId);
  } catch {
    // Ignore storage errors when storage is unavailable.
  }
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

/** Pause controls and the shared panel for the game's menus. */
export class Pause {
  private starting = false;
  private selected: Modifiers = {};
  private selectedLevelId: string = DEFAULT_LEVEL_ID;
  private selectedMode: GameMode = 'casual';
  private sprintOfficial = true;
  private casualIronGary = false;
  private savedLoadouts: LoadoutsByLevel = readSavedLoadouts();
  private pendingSwapSlot: 0 | 1 | null = null;
  private readonly modeButtons = new Map<GameMode, HTMLButtonElement>();
  private readonly officialButtons = new Map<boolean, HTMLButtonElement>();
  private readonly loadoutButtons = new Map<SpotPowerKind, { button: HTMLButtonElement; badge: HTMLElement }>();
  private sprintOpts!: HTMLElement;
  private state: PauseState = 'running';
  private readonly button: HTMLButtonElement;
  private readonly pill: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly restartBtn: HTMLButtonElement;
  private readonly switchOfficialBtn: HTMLButtonElement;
  private readonly pauseMeta: HTMLElement;
  private readonly trailReadout: HTMLElement;
  private readonly trailTrack: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly pauseHelp: HTMLElement;
  private readonly isTouch: boolean;
  private readonly summary: RunSummary;
  private readonly nextLevelBtn: HTMLButtonElement;
  private readonly summaryOfficialBtn: HTMLButtonElement;
  private readonly againBtn: HTMLButtonElement;
  private readonly levelList: HTMLElement;
  private readonly levelCards = new Map<string, LevelCardUi>();
  private readonly levelDots = new Map<string, HTMLButtonElement>();
  private readonly levelStartBtn: HTMLButtonElement;
  private readonly challengeStartBtn: HTMLButtonElement;
  private readonly levelModBar: HTMLElement;
  private readonly levelModLabel: HTMLElement;
  private readonly levelModMeter: HTMLElement;
  private readonly levelModMeterBars: HTMLElement[];
  private readonly levelModSummary: HTMLElement;
  private readonly levelModBtn: HTMLButtonElement;
  private loadingOverlay: LevelLoadingOverlay | null = null;
  private loadSeq = 0;
  private readonly challengeBanner: HTMLElement;
  private readonly challengeTierLabel: HTMLElement;
  private readonly challengeMeterBars: HTMLElement[];
  private readonly challengeMountainPill: HTMLElement;
  private readonly challengeStatus: HTMLElement;
  private readonly challengeClearBtn: HTMLButtonElement;
  private readonly challengeCards = new Map<string, ChallengeCardUi>();
  private readonly settingsPanel: SettingsPanel;
  private readonly views: Record<MenuView, HTMLElement>;
  private readonly firstButton: Record<MenuView, HTMLButtonElement>;
  private returnFromSettings: 'menu' | 'title' = 'title';
  private returnFromLevels: 'menu' | 'title' = 'title';
  private titleIntroDone = false;
  private titleVisible = false;

  constructor(
    private container: HTMLElement,
    private getSim: () => Sim,
    private settings: SettingsStore,
    private hooks: PauseHooks,
    showTitle: boolean,
    explicitLevelId?: string | null,
  ) {
    const isTouch = touch();
    this.isTouch = isTouch;
    container.style.setProperty('--wing', `url("${art}wing.svg")`);
    container.style.setProperty('--beanie', `url("${art}beanie.svg")`);

    const chrome = this.buildChrome(isTouch);
    this.button = chrome.button;
    this.pill = chrome.pill;
    this.menu = chrome.menu;
    this.panel = chrome.panel;
    this.heading = chrome.heading;
    this.muteBtn = chrome.muteBtn;

    const pause = this.buildPauseView(isTouch);
    this.restartBtn = pause.restart;
    this.switchOfficialBtn = pause.switchOfficial;
    this.pauseMeta = pause.meta;
    this.trailReadout = pause.trailReadout;
    this.trailTrack = pause.trailTrack;
    this.stats = pause.stats;
    this.pauseHelp = pause.pauseHelp;

    const title = this.buildTitleView();
    const levels = this.buildLevelsView();
    this.levelList = levels.levelList;
    this.levelStartBtn = levels.levelStartBtn;
    this.levelModBar = levels.levelModBar;
    this.levelModLabel = levels.levelModLabel;
    this.levelModMeter = levels.levelModMeter;
    this.levelModMeterBars = levels.levelModMeterBars;
    this.levelModSummary = levels.levelModSummary;
    this.levelModBtn = levels.levelModBtn;
    for (const [mode, button] of levels.modeButtons) this.modeButtons.set(mode, button);
    for (const [official, button] of levels.officialButtons) this.officialButtons.set(official, button);
    for (const [kind, entry] of levels.loadoutButtons) this.loadoutButtons.set(kind, entry);
    this.sprintOpts = levels.sprintOpts;

    const challenges = this.buildChallengesView();
    this.challengeBanner = challenges.banner;
    this.challengeTierLabel = challenges.tierLabel;
    this.challengeMeterBars = challenges.meterBars;
    this.challengeMountainPill = challenges.mountainPill;
    this.challengeStatus = challenges.status;
    this.challengeClearBtn = challenges.clearBtn;
    this.challengeStartBtn = challenges.startBtn;

    const summary = this.buildSummaryView();
    this.summary = summary.summary;
    this.nextLevelBtn = summary.nextLevelBtn;
    this.summaryOfficialBtn = summary.officialBtn;
    this.againBtn = summary.againBtn;

    const settingsView = this.buildSettingsView(isTouch);
    this.settingsPanel = settingsView.panel;

    this.views = {
      menu: pause.view,
      title: title.view,
      levels: levels.view,
      challenges: challenges.view,
      settings: settingsView.view,
      summary: summary.view,
    };
    this.firstButton = {
      menu: pause.resume,
      title: title.start,
      levels: this.levelStartBtn,
      challenges: challenges.done,
      settings: this.settingsPanel.backButton,
      summary: this.againBtn,
    };

    this.selectedLevelId = defaultSelectedLevel(this.summary.getAllBests(), readSavedLevel(), explicitLevelId);
    this.syncModeUi();
    this.syncLevelPicker();
    this.syncChallengeCopy();

    this.settings.subscribe((s) => {
      this.syncShortcutCopy(s, isTouch);
      this.syncLoadoutUi();
      if (this.state === 'menu') this.renderPauseMenu(this.getSim());
    });
    this.bindListeners(isTouch);
    // Only a title-first startup earns the full staggered entrance; later visits get a quick fade.
    this.titleIntroDone = !showTitle;
    if (showTitle) this.set('title');
    else this.render();
  }

  private buildChrome(isTouch: boolean): PauseChrome {
    const button = el('button', 'pause-btn', this.container);
    button.type = 'button';
    button.title = isTouch ? 'Pause' : 'Pause (Esc)';
    button.setAttribute('aria-label', 'Pause');
    button.textContent = '❚❚';
    button.addEventListener('click', () => this.set('menu'));

    const pill = el('button', 'pause-pill', this.container);
    pill.type = 'button';
    pill.addEventListener('click', () => this.resume());

    const menu = el('div', 'pause-menu', this.container);
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-modal', 'true');
    menu.setAttribute('aria-labelledby', 'game-menu-heading');
    const panel = el('div', 'pause-panel', menu);
    const heading = el('h1', 'pause-title', panel);
    heading.id = 'game-menu-heading';
    const clip = el('div', 'panel-clip', panel);
    clip.setAttribute('aria-hidden', 'true');
    // Direct child of the menu so the title view's left-aligned panel never confines it.
    const muteBtn = el('button', 'title-mute-btn', menu);
    muteBtn.type = 'button';
    muteBtn.addEventListener('click', () => this.settings.toggleMute());
    return { button, pill, menu, panel, heading, muteBtn };
  }

  private buildPauseView(isTouch: boolean): PauseViewUi {
    const view = el('div', 'pause-view', this.panel);
    const layout = el('div', 'pause-layout', view);

    const actions = el('div', 'pause-buttons pause-menu-actions', layout);
    const resume = action(actions, 'Resume', () => this.resume(), true);
    resume.classList.add('pause-resume');
    if (!isTouch) resume.dataset.key = 'Esc';
    const restart = action(actions, 'Restart climb', () => this.hooks.onRestart());
    const switchOfficial = action(actions, 'Try Official', () => this.switchToOfficial());
    switchOfficial.classList.add('pause-official-cta');
    switchOfficial.hidden = true;
    const mountains = action(actions, 'Mountains', () => this.openLevels('menu'));
    mountains.hidden = LEVELS.length <= 1;
    action(actions, 'Settings', () => this.openSettings());
    action(actions, 'Title screen', () => this.toTitle());

    const dossier = el('div', 'pause-dossier', layout);
    const meta = el('div', 'pause-meta-bar', dossier);
    const trail = el('div', 'pause-trail', dossier);
    const trailTrack = el('div', 'pause-trail-track', trail);
    trailTrack.setAttribute('role', 'progressbar');
    trailTrack.setAttribute('aria-valuemin', '0');
    trailTrack.setAttribute('aria-valuemax', '100');
    const trailReadout = el('span', 'pause-trail-readout', trail);
    const stats = el('div', 'pause-stats pause-stats-grid', dossier);
    const pauseHelp = el('div', 'pause-help', dossier);
    return { view, resume, restart, switchOfficial, meta, trail, trailReadout, trailTrack, stats, pauseHelp };
  }

  private buildTitleView() {
    const view = el('div', 'title-view', this.panel);
    const actions = el('div', 'pause-buttons', view);
    const start = action(actions, 'Start climb', () => this.openStartFlow(), true);
    action(actions, 'Settings', () => this.openSettings());
    return { view, start };
  }

  private buildLevelsView(): LevelsViewUi {
    const view = el('div', 'levels-view', this.panel);
    const modeBar = el('div', 'mode-bar', view);
    const modeToggle = el('div', 'mode-toggle', modeBar);
    modeToggle.setAttribute('role', 'radiogroup');
    modeToggle.setAttribute('aria-label', 'Game mode');
    const modeButtons = new Map<GameMode, HTMLButtonElement>();
    for (const [mode, label, sub] of [
      ['casual', 'Casual Stroll', 'Relaxed · Checkpoints'],
      ['sprint', 'Sunset Sprint', 'Speedrun · Fixed seed'],
    ] as const) {
      const button = el('button', 'mode-btn', modeToggle);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.dataset.mode = mode;
      const iconWrap = el('span', 'mode-btn-icon', button);
      iconWrap.innerHTML = modeIcon(mode);
      const copy = el('span', 'mode-btn-copy', button);
      const title = el('span', 'mode-btn-title', copy);
      title.textContent = label;
      const caption = el('span', 'mode-btn-sub', copy);
      caption.textContent = sub;
      button.addEventListener('click', () => this.setMode(mode));
      modeButtons.set(mode, button);
    }
    const sprintOpts = el('div', 'sprint-mode-options', modeBar);
    const officialToggle = el('div', 'official-toggle', sprintOpts);
    officialToggle.setAttribute('role', 'radiogroup');
    officialToggle.setAttribute('aria-label', 'Sunset Sprint rules');
    const officialButtons = new Map<boolean, HTMLButtonElement>();
    for (const [official, label, badge] of [
      [true, 'Official', '1 Life · Medals'],
      [false, 'Practice', 'Checkpoints · Unranked'],
    ] as const) {
      const button = el('button', 'official-btn', officialToggle);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.dataset.official = String(official);
      const iconWrap = el('span', 'official-btn-icon', button);
      iconWrap.innerHTML = sprintRuleIcon(official);
      const name = el('span', 'official-btn-label', button);
      name.textContent = label;
      const tag = el('span', 'official-btn-tag', button);
      tag.textContent = badge;
      const detail = official ? 'Official (One Life)' : 'Practice (Checkpoints)';
      button.setAttribute('aria-label', detail);
      button.title = official ? 'Official: 1 life · Fixed seed · Medals & PBs' : 'Practice: Checkpoints · Unranked';
      button.addEventListener('click', () => this.setSprintOfficial(official));
      officialButtons.set(official, button);
    }

    const loadoutBar = el('div', 'loadout-bar', view);
    loadoutBar.setAttribute('role', 'group');
    loadoutBar.setAttribute('aria-label', 'Power loadout (pick 2 of 3 spot powers)');
    const loadoutLabel = el('span', 'loadout-label', loadoutBar);
    loadoutLabel.textContent = 'Loadout';
    const loadoutChips = el('div', 'loadout-chips', loadoutBar);

    const gustMeta = getPowerMeta('gust');
    const gustChip = el('span', 'loadout-chip is-locked', loadoutChips);
    gustChip.dataset.loadoutPower = 'gust';
    gustChip.innerHTML =
      `<span class="loadout-chip-icon" aria-hidden="true">${gustMeta.icon()}</span>` +
      `<span class="loadout-chip-text"><b>${gustMeta.label}</b><small>Drag · Always</small></span>`;

    const loadoutButtons = new Map<SpotPowerKind, { button: HTMLButtonElement; badge: HTMLElement }>();
    for (const kind of ALL_SPOT_POWERS) {
      const meta = getPowerMeta(kind);
      const button = el('button', 'loadout-chip is-spot', loadoutChips);
      button.type = 'button';
      button.dataset.loadoutPower = kind;
      const iconWrap = el('span', 'loadout-chip-icon', button);
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = meta.icon();
      const text = el('span', 'loadout-chip-text', button);
      const name = el('b', '', text);
      name.textContent = meta.label;
      const badge = el('small', 'loadout-slot-badge', text);
      button.addEventListener('click', () => this.toggleLoadoutSpot(kind));
      loadoutButtons.set(kind, { button, badge });
    }

    const carousel = el('div', 'level-carousel', view);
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
      const name = el('span', 'level-card-name', titleGroup);
      name.textContent = entry.name;
      if (entry.badge) {
        const badge = el('span', 'level-badge', titleGroup);
        badge.textContent = entry.badge;
      }
      const stamp = el('span', 'level-card-stamp', head);
      stamp.setAttribute('aria-hidden', 'true');
      stamp.textContent = `${index + 1} / ${LEVELS.length}`;

      const sub = el('p', 'level-card-sub', card);
      sub.textContent = entry.subtitle;

      const foot = el('div', 'level-card-foot', card);
      const metaRow = el('div', 'level-card-meta', foot);
      for (const chipText of formatLevelMeta(entry)) {
        const chip = el('span', 'level-chip', metaRow);
        chip.textContent = chipText;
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
      if (this.state !== 'levels' || !levelList.clientWidth) return;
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
    const modInfo = el('div', 'level-mod-info', levelModBar);
    const modHead = el('div', 'level-mod-head', modInfo);
    const levelModLabel = el('span', 'level-mod-label', modHead);
    const modMeter = el('span', 'challenge-meter', modHead);
    modMeter.setAttribute('aria-hidden', 'true');
    const levelModMeter = modMeter;
    const levelModMeterBars = Array.from({ length: challenges.length }, () => el('span', 'challenge-meter-bar', modMeter));
    const levelModSummary = el('span', 'level-mod-summary', modInfo);
    const levelModBtn = el('button', 'level-mod-btn', levelModBar);
    levelModBtn.type = 'button';
    levelModBtn.textContent = 'Challenges';
    levelModBtn.addEventListener('click', () => this.set('challenges'));

    const levelActions = el('div', 'pause-buttons', view);
    action(levelActions, 'Back', () => this.set(this.returnFromLevels));
    const levelStartBtn = action(levelActions, 'Start climb', () => this.start(), true);
    levelStartBtn.setAttribute('aria-live', 'polite');
    return {
      view,
      levelList,
      levelModBar,
      levelModLabel,
      levelModMeter,
      levelModMeterBars,
      levelModSummary,
      levelModBtn,
      levelStartBtn,
      modeButtons,
      sprintOpts,
      officialButtons,
      loadoutButtons,
    };
  }

  private buildChallengesView(): ChallengesViewUi {
    const view = el('div', 'challenge-view', this.panel);
    const banner = el('div', 'challenge-banner', view);
    banner.dataset.tier = '0';
    const bannerTop = el('div', 'challenge-banner-top', banner);
    const heading = el('div', 'challenge-banner-heading', bannerTop);
    const tierLabel = el('span', 'challenge-tier-label', heading);
    const meter = el('span', 'challenge-meter', heading);
    meter.setAttribute('aria-hidden', 'true');
    const meterBars = Array.from({ length: challenges.length }, () => el('span', 'challenge-meter-bar', meter));
    const clearBtn = el('button', 'challenge-clear-btn', bannerTop);
    clearBtn.type = 'button';
    clearBtn.textContent = 'Clear all';
    clearBtn.addEventListener('click', () => {
      this.selected = this.selectedMode === 'sprint' ? { ironGary: this.sprintOfficial } : {};
      for (const { toggle } of this.challengeCards.values()) toggle.checked = false;
      this.hooks.onCue('paper');
      this.syncChallengeCopy();
    });
    const bannerSub = el('div', 'challenge-banner-sub', banner);
    const mountainPill = el('span', 'challenge-mountain-pill', bannerSub);
    const status = el('p', 'challenge-status', bannerSub);
    status.setAttribute('aria-live', 'polite');

    const options = el('fieldset', 'challenges', view);
    el('legend', 'sr-only', options).textContent = 'Combine any assignments';
    for (const [key, name, description] of challenges) {
      const row = el('label', 'challenge', options);
      const iconWrap = el('span', 'challenge-icon', row);
      iconWrap.innerHTML = challengeIcon(key);
      const copy = el('span', 'challenge-copy', row);
      el('b', '', copy).textContent = name;
      el('small', '', copy).textContent = description;
      const toggle = el('input', 'settings-toggle challenge-input', row);
      toggle.type = 'checkbox';
      const state = el('span', 'challenge-state', row);
      state.textContent = 'OFF';
      toggle.addEventListener('change', () => {
        if (this.selectedMode === 'sprint' && key === 'ironGary') {
          toggle.checked = Boolean(this.sprintOfficial);
          return;
        }
        this.selected[key] = toggle.checked;
        this.hooks.onCue(toggle.checked ? 'stamp' : 'paper');
        this.syncChallengeCopy();
      });
      this.challengeCards.set(key, { card: row, toggle, state });
    }
    const actions = el('div', 'pause-buttons', view);
    const done = action(actions, 'Back', () => this.set('levels'));
    const startBtn = action(actions, 'Start climb', () => this.start(), true);
    return { view, banner, tierLabel, meterBars, mountainPill, status, clearBtn, startBtn, done };
  }

  private buildSummaryView(): SummaryViewUi {
    const view = el('div', 'summary-view', this.panel);
    const summary = new RunSummary(el('div', 'run-summary', view));
    const actions = el('div', 'pause-buttons menu-actions', view);
    const officialBtn = action(actions, 'Try Official', () => this.switchToOfficial());
    officialBtn.hidden = true;
    const nextLevelBtn = action(actions, 'Next mountain', () => {
      const next = nextLevel(this.getSim().level.id);
      if (!next) return;
      this.selectedLevelId = next.id;
      saveLastLevel(next.id);
      this.syncLevelPicker();
      void this.openLoading(next.id, { ...this.selected });
    });
    nextLevelBtn.hidden = true;
    const againBtn = action(actions, 'Climb again', () => this.hooks.onRestart(), true);
    action(actions, 'Title screen', () => this.toTitle());
    return { view, summary, nextLevelBtn, officialBtn, againBtn };
  }

  private buildSettingsView(isTouch: boolean) {
    const view = el('div', 'settings-view', this.panel);
    const panel = new SettingsPanel({
      parent: view,
      store: this.settings,
      isTouch,
      onBack: () => this.set(this.returnFromSettings),
      onClearBests: () => {
        this.summary.clearBests();
        this.syncLevelPicker();
      },
      onCue: () => this.hooks.onCue('paper'),
    });
    return { view, panel };
  }

  private bindListeners(isTouch: boolean) {
    // Clicking the dim backdrop resumes during play, never dismisses the title or review.
    this.menu.addEventListener('click', (e) => {
      if (e.target === this.menu && this.state === 'menu') this.resume();
    });
    // Capture navigation before the running game's bubble shortcuts see keys like restart or powers.
    window.addEventListener('keydown', (event) => this.onNavKey(event), true);
    window.addEventListener('keydown', (e) => this.onKey(e));
    // Pause automatically when switching away, so Gary doesn't walk into a bear unseen.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'running' && this.settings.value.autoPause) this.set('menu');
    });
    window.addEventListener('blur', () => {
      if (this.state === 'running' && this.settings.value.autoPause) this.set('menu');
    });
    // Don't leave the pause pill focused: Space would toggle it back on.
    if (isTouch) {
      matchMedia('(orientation: portrait)').addEventListener('change', (e) => {
        if (e.matches && this.state === 'running') this.set('menu');
      });
    }
    this.pill.addEventListener('click', () => this.pill.blur());
  }

  private toTitle() {
    this.selected = {};
    this.selectedMode = 'casual';
    this.sprintOfficial = true;
    this.casualIronGary = false;
    for (const toggle of this.views.challenges.querySelectorAll<HTMLInputElement>('input')) {
      toggle.checked = false;
    }
    this.syncModeUi();
    this.syncChallengeCopy();
    this.hooks.onTitle();
    this.set('title');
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
    // Clicking the inactive 3rd Spot power replaces the marked slot, or rotates out the oldest (slot 0).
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

  private syncLoadoutUi() {
    if (this.loadoutButtons.size === 0) return;
    const spots = loadoutSpotPowers(this.getLoadout(this.selectedLevelId)).map((m) => m.kind);
    const s = this.settings.value;
    const slotCopy = (slot: 0 | 1) => {
      if (this.isTouch) return `SLOT ${slot + 1}`;
      const mouse = slotMousePrefix(slot, s.swapMousePowers).replace('Right-click / ', 'RMB / ').replace('Middle-click / ', 'MMB / ');
      const key = slotHudKeyHint(slot, s.keybinds);
      return `SLOT ${slot + 1} · ${mouse}${key}`;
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
          : 'Tap to equip';
    }
  }

  selectLevel(levelId: string) {
    this.selectedLevelId = resolveLevelId(levelId);
    this.pendingSwapSlot = null;
    this.syncLevelPicker();
  }

  /** Best saved Official Sprint record for a mountain, or null when it has no PB yet. */
  getSprintBest(levelId: string): SprintRecord | null {
    return this.summary.getSprintBest(levelId);
  }

  /** True while the Settings keybind capture is listening for the next key. */
  get capturingKeybind() {
    return this.settingsPanel.isCapturingKey;
  }

  /** Clear saved Casual and Sprint bests/medals (debug utilities). */
  clearRecords() {
    this.summary.clearBests();
    this.syncLevelPicker();
  }

  private switchToOfficial() {
    this.selectedMode = 'sprint';
    this.sprintOfficial = true;
    this.selected = { ironGary: true };
    this.hooks.onCue('start');
    this.hooks.onSwitchOfficial?.();
  }

  private setMode(mode: GameMode) {
    if (mode === this.selectedMode) return;
    if (mode === 'sprint') {
      this.casualIronGary = Boolean(this.selected.ironGary);
      if (this.sprintOfficial) {
        this.selected = { ironGary: true };
      } else {
        this.selected.ironGary = false;
      }
    } else {
      this.sprintOfficial = Boolean(this.selected.ironGary);
      this.selected.ironGary = this.casualIronGary;
    }
    this.selectedMode = mode;
    this.hooks.onCue('paper');
    this.syncLevelPicker();
  }

  private setSprintOfficial(official: boolean) {
    if (this.selectedMode !== 'sprint' || this.sprintOfficial === official) return;
    this.sprintOfficial = official;
    this.selected = official ? { ironGary: true } : { ...this.selected, ironGary: false };
    this.hooks.onCue('paper');
    this.syncLevelPicker();
  }

  private syncModeUi() {
    const sprint = this.selectedMode === 'sprint';
    this.menu.dataset.mode = this.selectedMode;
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

  private openStartFlow() {
    if (LEVELS.length > 1) this.openLevels('title');
    else void this.start();
  }

  private openLevels(from: 'title' | 'menu') {
    this.returnFromLevels = from;
    if (from === 'menu') {
      const sim = this.getSim();
      this.selectedLevelId = resolveLevelId(sim.level.id);
      this.selectedMode = sim.mode === 'sprint' ? 'sprint' : 'casual';
      this.selected = { ...sim.modifiers };
      if (this.selectedMode === 'sprint') this.sprintOfficial = Boolean(sim.modifiers.ironGary);
      else this.casualIronGary = Boolean(sim.modifiers.ironGary);
    }
    this.syncModeUi();
    this.syncLevelPicker();
    this.syncChallengeCopy();
    this.set('levels');
  }

  private stepLevel(direction: number) {
    const index = LEVELS.findIndex(entry => entry.id === this.selectedLevelId);
    this.selectMountain(LEVELS[(index + direction + LEVELS.length) % LEVELS.length].id);
  }

  private selectMountain(id: string) {
    if (id === this.selectedLevelId) return;
    this.selectedLevelId = id;
    this.pendingSwapSlot = null;
    this.hooks.onCue('paper');
    this.syncLevelPicker();
    if (this.levelList.contains(document.activeElement)) {
      this.levelCards.get(id)?.card.focus({ preventScroll: true });
    }
  }

  private centerMountain(behavior: ScrollBehavior) {
    const card = this.levelCards.get(this.selectedLevelId)?.card;
    if (!card) return;
    const left = card.offsetLeft + (card.offsetWidth - this.levelList.clientWidth) / 2;
    this.levelList.scrollTo({ left, behavior });
  }

  private syncLevelPicker() {
    const active = getLevel(this.selectedLevelId);
    const climbText = climbButtonLabel(active, this.selectedMode);
    this.levelStartBtn.textContent = climbText;
    this.challengeStartBtn.textContent = climbText;
    this.syncModeUi();
    this.syncLoadoutUi();

    for (const entry of LEVELS) {
      const ui = this.levelCards.get(entry.id);
      if (!ui) continue;
      const selected = entry.id === this.selectedLevelId;
      let completed: boolean;
      if (this.selectedMode === 'sprint') {
        const record = this.summary.getSprintBest(entry.id);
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
        const best = this.summary.getBest(entry.id);
        const status = formatLevelStatus(entry, best);
        completed = status.completed;
        ui.best.textContent = status.completed ? `✓ ${status.text}` : status.text;
        ui.sprintBadge.hidden = true;
        ui.sprintMedals.hidden = true;
      }

      ui.card.classList.toggle('is-selected', selected);
      ui.card.classList.toggle('is-completed', completed);
      ui.card.setAttribute('aria-checked', String(selected));
      ui.card.tabIndex = selected ? 0 : -1;
    }
    for (const [id, dot] of this.levelDots) {
      const selected = id === this.selectedLevelId;
      dot.classList.toggle('is-selected', selected);
      if (selected) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    }
    if (this.state === 'levels') this.centerMountain('auto');
    this.syncChallengeCopy();
  }

  private syncChallengeCopy() {
    const active = getLevel(this.selectedLevelId);
    const sprint = this.selectedMode === 'sprint';
    const names = sprint ? activeBonusChallenges(this.selected) : activeChallenges(this.selected);
    const count = names.length;
    const tier = Math.min(3, count);
    const tierTitle = sprint
      ? count === 0
        ? this.sprintOfficial ? 'Official sprint' : 'Practice sprint'
        : count === 1
          ? 'Bonus tag'
          : count === 2
            ? 'Double bonus tag'
            : 'MAXIMUM BONUS TAGS'
      : count === 0
        ? this.hooks.tuning
          ? 'Practice climb'
          : 'Standard climb'
        : count === 1
          ? 'Waiver active'
          : count === 2
            ? 'Double liability'
            : 'MAXIMUM LIABILITY';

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
      this.levelModSummary.textContent = '1 Life · Fixed seed · Ranked Medals & PBs';
    } else if (sprint) {
      if (count) {
        for (const name of names) {
          const pill = el('span', 'mod-pill', this.levelModSummary);
          pill.textContent = name;
        }
        const note = el('span', 'mod-note', this.levelModSummary);
        note.textContent = 'Practice · Unranked';
      } else {
        this.levelModSummary.textContent = 'Checkpoints · Unranked';
      }
    } else if (count) {
      for (const name of names) {
        const pill = el('span', 'mod-pill', this.levelModSummary);
        pill.textContent = name;
      }
    } else {
      this.levelModSummary.textContent = this.hooks.tuning
        ? 'Personal bests paused'
        : 'Personal bests enabled';
    }

    for (const [key, card] of this.challengeCards) {
      if (sprint && key === 'ironGary') {
        card.card.hidden = true;
        card.card.classList.remove('is-active');
        card.toggle.checked = false;
        card.state.textContent = 'OFF';
        continue;
      }
      card.card.hidden = false;
      const on = Boolean(this.selected[key as keyof Modifiers]);
      card.card.classList.toggle('is-active', on);
      card.toggle.checked = on;
      card.state.textContent = on ? 'ACTIVE' : 'OFF';
    }

    this.challengeBanner.dataset.tier = String(tier);
    this.challengeClearBtn.hidden = count === 0;
    this.challengeMeterBars.forEach((bar, index) => bar.classList.toggle('is-lit', index < count));

    this.challengeMountainPill.textContent = active ? active.name : '';
    this.challengeMountainPill.hidden = !active;
    this.challengeTierLabel.textContent = tierTitle;
    if (sprint) {
      this.challengeStatus.textContent = 'Bonus tags only — no Official Sprint PBs or Medals.';
    } else {
      this.challengeStatus.textContent = count === 0
        ? this.hooks.tuning
          ? 'Personal bests paused'
          : 'Personal bests enabled'
        : count === 1
          ? 'Personal bests paused'
          : count === 2
            ? 'Personal bests paused · No HR blame'
            : 'Personal bests paused · Good luck, Gary';
    }
  }

  private syncShortcutCopy(s: Readonly<GameSettings>, isTouch: boolean) {
    const muteLabel = s.muted ? 'Unmute audio' : 'Mute audio';
    this.muteBtn.innerHTML = muteIcon(s.muted);
    this.muteBtn.setAttribute('aria-pressed', String(s.muted));
    this.muteBtn.setAttribute('aria-label', muteLabel);
    this.muteBtn.title = isTouch ? muteLabel : `${muteLabel} (${formatKeyLabel(s.keybinds.mute)})`;
    const pauseKey = formatKeyLabel(s.keybinds.pause);
    const halo = `<span class="pause-pill-halo" aria-hidden="true">${HALO_ICON}</span>`;
    this.pill.innerHTML = isTouch
      ? `${halo}<b>Paused</b> · tap to resume`
      : `${halo}<b>Paused</b> · <kbd class="kbd-cap">${pauseKey}</kbd> resume · <kbd class="kbd-cap">Esc</kbd> menu`;
  }

  private renderPauseMenu(sim: Sim) {
    const s = this.settings.value;
    const sprint = sim.mode === 'sprint';
    const mods = sprint ? activeBonusChallenges(sim.modifiers) : activeChallenges(sim.modifiers);
    const modeLabel = sprint
      ? `Sunset Sprint · ${sim.officialSprint ? 'Official' : 'Practice'}`
      : 'Casual Stroll';
    this.pauseMeta.innerHTML =
      `<span class="pause-mountain-pill">${sim.level.name}</span>` +
      `<span class="pause-mode-pill ${sprint ? 'is-sprint' : 'is-casual'}">${modeIcon(sim.mode)}` +
      `<span>${modeLabel}</span></span>` +
      (mods.length
        ? `<span class="pause-mod-tags">${mods.map((name) => `<span class="mod-pill">${name}</span>`).join('')}</span>`
        : '');

    const levelWithX = sim.level as typeof sim.level & {
      sunX?: number;
      checkpoints?: readonly { x: number }[];
    };
    const startX = sim.level.start.x;
    const sunX = levelWithX.sunX ?? sim.level.sun.x;
    const span = Math.max(1, sunX - startX);
    const frac = clamp01((sim.gary.x - startX) / span);
    const pct = Math.round(frac * 100);
    const checkpoints = levelWithX.checkpoints?.length
      ? levelWithX.checkpoints
      : (sim.level.signs ?? []).map((sign) => ({ x: sign.x }));
    const ticks = checkpoints
      .map((cp) => {
        const lit = sim.checkpoint.x >= cp.x;
        const left = clamp01((cp.x - startX) / span) * 100;
        return `<span class="pause-trail-tick${lit ? ' is-lit' : ''}" style="left:${left.toFixed(1)}%" aria-hidden="true"></span>`;
      })
      .join('');
    let bestMarker = '';
    if (!sprint && sim.bestAlt > sim.altitude + 0.5) {
      const ratio = sim.altitude > 0.01 ? sim.bestAlt / sim.altitude : 1;
      const bestFrac = clamp01(frac * ratio);
      bestMarker =
        `<span class="pause-trail-best" style="left:${(bestFrac * 100).toFixed(1)}%" ` +
        `title="Run best ${Math.round(sim.bestAlt)} m"></span>`;
    }
    this.trailReadout.textContent = `${pct}%`;
    this.trailTrack.setAttribute('aria-valuenow', String(pct));
    this.trailTrack.setAttribute('aria-label', `Summit trail progress ${pct}%`);
    this.trailTrack.innerHTML =
      `<span class="pause-trail-fill" style="width:${(frac * 100).toFixed(1)}%"></span>` +
      ticks +
      bestMarker +
      `<span class="pause-trail-gary" style="left:${(frac * 100).toFixed(1)}%" aria-hidden="true"></span>` +
      `<span class="pause-trail-sun" aria-hidden="true">${SUN_ICON}</span>`;

    const clockMs = Math.round(sim.runTimeMs ?? sim.now);
    if (sprint) {
      const targets = sim.level.sprint;
      const next = targets ? nextSprintMedal(clockMs, targets) : null;
      const zeal = sim.gary.zeal;
      const factor = sim.gary.zealSpeedFactor(sim.now);
      const zealValue = zeal >= 1 ? 'MAX' : `${factor.toFixed(1)}×`;
      let nextValue = '—';
      let nextSub = '';
      if (targets) {
        if (next) {
          nextValue = medalName(next.medal);
          const targetSeconds = next.medal === 'deity'
            ? targets.deitySeconds
            : next.medal === 'gold'
              ? targets.goldSeconds
              : next.medal === 'silver'
                ? targets.silverSeconds
                : targets.bronzeSeconds;
          nextSub = formatSprintTime(targetSeconds * 1000);
        } else {
          nextValue = 'Deity!';
          nextSub = `< ${formatSprintTime(targets.deitySeconds * 1000)}`;
        }
      }
      this.stats.innerHTML =
        statTileHtml('clock', 'Clock', formatSprintTime(clockMs)) +
        statTileHtml('zeal', 'Zeal', zealValue, '', zeal > 0 ? 'warm' : '') +
        statTileHtml('medal', 'Next medal', nextValue, nextSub) +
        statTileHtml('shrines', 'Shrines', String(sim.shrines.length));
    } else {
      const sec = Math.floor(clockMs / 1000);
      const bestSub = sim.bestAlt > sim.altitude + 0.01 ? `best ${Math.round(sim.bestAlt)} m` : '';
      this.stats.innerHTML =
        statTileHtml('altitude', 'Altitude', `${Math.round(sim.altitude)} m`, bestSub) +
        statTileHtml('time', 'Time', `${Math.floor(sec / 60)}m ${sec % 60}s`) +
        statTileHtml('deaths', 'Deaths', String(sim.deaths)) +
        statTileHtml('shrines', 'Shrines', String(sim.shrines.length));
    }

    this.restartBtn.textContent = sprint ? 'Restart sprint' : 'Restart climb';
    if (!this.isTouch) this.restartBtn.dataset.key = formatKeyLabel(s.keybinds.restart);
    this.switchOfficialBtn.hidden = !(sprint && !sim.officialSprint && this.hooks.onSwitchOfficial);
    this.renderPauseHelp(sim, s);
  }

  private renderPauseHelp(sim: Sim, s: Readonly<GameSettings>) {
    const loadout = sim.loadout && sim.loadout.length ? sim.loadout : POWER_META.map((meta) => meta.kind);
    if (this.isTouch) {
      this.pauseHelp.innerHTML =
        `<div class="pause-controls-card is-touch"><div class="pause-touch-help">${touchShortcutHelp(loadout)}</div></div>`;
      return;
    }
    const metas = loadoutMeta(loadout);
    const powers = metas
      .map((meta) => {
        const gesture = meta.gesture === 'drag'
          ? 'Drag'
          : `${powerMousePrefix(meta, s.swapMousePowers, loadout)}${powerKeyHint(meta, s.keybinds, loadout)}`;
        return (
          `<div class="pause-power-chip">` +
          `<span class="pause-power-icon">${meta.icon()}</span>` +
          `<span class="pause-power-copy"><b>${meta.label}</b>` +
          `<span class="pause-power-keys">${keycapsHtml(gesture)}</span></span>` +
          `</div>`
        );
      })
      .join('');
    this.pauseHelp.innerHTML = `<div class="pause-power-row">${powers}</div>`;
  }

  get onTitleScreen() {
    return this.state === 'title' ||
      ((this.state === 'levels' || this.state === 'challenges') &&
        this.returnFromLevels === 'title') ||
      (this.state === 'settings' && this.returnFromSettings === 'title');
  }

  get isLoading() {
    return this.state === 'loading';
  }

  get paused() {
    return this.state !== 'running';
  }

  get audioMode(): AudioMode {
    if (this.onTitleScreen || this.state === 'summary' || this.state === 'loading') return 'menu';
    if (this.state === 'running' || (this.starting && this.state === 'paused')) return 'climb';
    return 'paused';
  }

  get canRestart() {
    return !this.starting &&
      this.state !== 'title' &&
      this.state !== 'levels' &&
      this.state !== 'loading' &&
      this.state !== 'settings' &&
      this.state !== 'challenges';
  }

  private isReducedMotion() {
    return this.settings.value.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private async openLoading(levelId: string, selected: Modifiers) {
    if (this.starting) return;
    const resolvedId = resolveLevelId(levelId);
    const entry = getLevel(resolvedId);
    if (!entry) return;

    this.starting = true;
    this.selectedLevelId = resolvedId;
    this.selected = { ...selected };
    const initialMode = this.selectedMode;
    if (initialMode === 'sprint') this.sprintOfficial = Boolean(this.selected.ironGary);
    else this.casualIronGary = Boolean(this.selected.ironGary);
    saveLastLevel(resolvedId);
    this.menu.inert = true;
    this.loadingOverlay?.dispose();
    const seq = ++this.loadSeq;

    const activeLoadout = this.getLoadout(resolvedId);
    const overlay = new LevelLoadingOverlay(this.container, {
      entry,
      isReducedMotion: () => this.isReducedMotion(),
      mode: initialMode,
      modifiers: { ...this.selected },
      loadout: activeLoadout,
      onDeploy: () => {
        if (seq !== this.loadSeq) return;
        this.loadingOverlay = null;
        this.menu.inert = false;
        this.hooks.onCue('start');
        this.hooks.onDeploy?.({ ...this.selected }, resolvedId, this.selectedMode, activeLoadout);
        const portrait = touch() && matchMedia('(orientation: portrait)').matches;
        const awayPaused = this.settings.value.autoPause && (document.hidden || !document.hasFocus());
        // Keep `starting` true through the state change so `set()` doesn't emit a spurious 'paper' cue.
        this.set(awayPaused || portrait ? 'menu' : 'running');
        this.starting = false;
      },
    });
    this.loadingOverlay = overlay;
    this.set('loading');

    try {
      if (this.hooks.onPrepareLevel) {
        await this.hooks.onPrepareLevel(
          { ...this.selected },
          resolvedId,
          (pct, stage) => {
            if (seq === this.loadSeq) overlay.setProgress(pct, stage);
          },
          initialMode,
          activeLoadout,
        );
      } else {
        this.hooks.onStart?.({ ...this.selected }, resolvedId, initialMode, activeLoadout);
        overlay.setProgress(100);
      }
    } catch (err) {
      if (seq === this.loadSeq) {
        overlay.dispose();
        this.loadingOverlay = null;
        this.menu.inert = false;
        this.starting = false;
        this.set('levels');
      }
      throw err;
    }

    if (seq !== this.loadSeq) return;
    overlay.setReady();
    this.hooks.onCue('stamp');
  }

  private start() {
    if (this.starting) return;
    void this.openLoading(this.selectedLevelId, { ...this.selected });
  }

  resume() {
    this.set('running');
  }

  /** Gary just reached the sun: note the climb (and any personal bests) right away, so they count
   *  even if you restart during his celebration. The summary itself comes up with showSummary(). */
  recordClimb(recordEligible: boolean) {
    const sim = this.getSim();
    this.selectedMode = sim.mode === 'sprint' ? 'sprint' : 'casual';
    this.selected = { ...sim.modifiers };
    if (this.selectedMode === 'sprint') this.sprintOfficial = Boolean(sim.modifiers.ironGary);
    else this.casualIronGary = Boolean(sim.modifiers.ironGary);
    this.summary.show(sim, recordEligible);
    const next = nextLevel(sim.level.id);
    const canTryOfficial = sim.mode === 'sprint' && !sim.officialSprint && Boolean(this.hooks.onSwitchOfficial);
    this.nextLevelBtn.hidden = !next;
    if (next) this.nextLevelBtn.textContent = `Next: ${next.name}`;
    this.summaryOfficialBtn.hidden = !canTryOfficial;
    this.againBtn.textContent = sim.mode === 'sprint' ? 'Sprint again' : 'Climb again';
    // Only one summary CTA carries the wing ornament so the buttons never collide.
    const primaryTarget = canTryOfficial ? this.summaryOfficialBtn : next ? this.nextLevelBtn : this.againBtn;
    this.nextLevelBtn.classList.toggle('primary', primaryTarget === this.nextLevelBtn);
    this.summaryOfficialBtn.classList.toggle('primary', primaryTarget === this.summaryOfficialBtn);
    this.againBtn.classList.toggle('primary', primaryTarget === this.againBtn);
    this.firstButton.summary = primaryTarget;
  }

  showSummary(canvas: HTMLCanvasElement, head: { x: number; y: number }) {
    this.summary.capture(canvas, head);
    this.set('summary');
  }

  private openSettings() {
    this.returnFromSettings = this.state === 'title' ? 'title' : 'menu';
    this.set('settings');
  }

  private menuView(): MenuView | null {
    switch (this.state) {
      case 'menu':
      case 'title':
      case 'levels':
      case 'challenges':
      case 'settings':
      case 'summary':
        return this.state;
      default:
        return null;
    }
  }

  /** WASD/arrow focus navigation for the visible menu overlay. */
  private onNavKey(event: KeyboardEvent) {
    if (this.starting || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.settingsPanel.isCapturingKey) return;
    const view = this.menuView();
    if (!view) return;
    const target = event.target;
    if (target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea'))) {
      return;
    }
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    const direction = directionForKey(key);
    if (!direction) return;

    // Settings tabs own left/right tab switching so the roving tab selection stays in sync.
    if (target instanceof Element && target.closest('.settings-tab') &&
        (key === 'a' || key === 'd' || key === 'arrowleft' || key === 'arrowright')) {
      return;
    }
    if (this.adjustMenuControl(event, view, direction)) return;

    if (view === 'levels' && (direction === 'left' || direction === 'right')) {
      const carousel = this.levelList.parentElement;
      const focused = document.activeElement instanceof Element ? document.activeElement : target;
      if (carousel && focused instanceof Node && carousel.contains(focused)) {
        event.preventDefault();
        this.stepLevel(direction === 'left' ? -1 : 1);
        return;
      }
    }

    event.preventDefault();
    this.moveMenuFocus(view, direction);
  }

  /** A/D on sliders, toggles and segmented radios adjusts the value instead of moving focus. */
  private adjustMenuControl(event: KeyboardEvent, view: MenuView, direction: NavDirection): boolean {
    if (direction !== 'left' && direction !== 'right') return false;
    const target = event.target;
    if (view === 'challenges') {
      if (target instanceof HTMLInputElement && target.type === 'checkbox') {
        event.preventDefault();
        this.setCheckbox(target, direction === 'right');
        return true;
      }
      return false;
    }
    if (view !== 'settings' || !(target instanceof HTMLElement)) return false;
    if (target instanceof HTMLInputElement && target.type === 'range') {
      event.preventDefault();
      this.nudgeSlider(target, direction === 'right' ? 5 : -5);
      return true;
    }
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      event.preventDefault();
      this.setCheckbox(target, direction === 'right');
      return true;
    }
    const group = target.closest<HTMLElement>('[role="radiogroup"]');
    const radio = target.closest<HTMLButtonElement>('[role="radio"]');
    if (group && radio) {
      event.preventDefault();
      if (!event.repeat) this.stepRadioGroup(group, radio, direction === 'right' ? 1 : -1);
      return true;
    }
    return false;
  }

  private setCheckbox(input: HTMLInputElement, checked: boolean) {
    if (input.checked !== checked) input.click();
  }

  private nudgeSlider(input: HTMLInputElement, deltaPct: number) {
    const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(input.value);
    const next = Math.min(100, Math.max(0, Math.round(current) + deltaPct));
    if (next === current) return;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private stepRadioGroup(group: HTMLElement, current: HTMLButtonElement, step: number) {
    const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
      .filter((radio) => !radio.hidden && !radio.disabled);
    if (!radios.length) return;
    const index = radios.indexOf(current);
    if (index < 0) return;
    const next = radios[(index + step + radios.length) % radios.length];
    next.click();
    next.focus();
  }

  private moveMenuFocus(view: MenuView, direction: NavDirection) {
    const root = this.views[view];
    const fallback = view === 'summary' && !this.nextLevelBtn.hidden ? this.nextLevelBtn : this.firstButton[view];
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !root.contains(active)) {
      fallback.focus();
      return;
    }
    focusInDirection(root, direction, fallback);
  }

  private onKey(event: KeyboardEvent) {
    if (this.starting || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.settingsPanel.isCapturingKey) return;
    const target = event.target;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    const isTextInput = target instanceof HTMLElement &&
      (target.isContentEditable || target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea'));
    if (!event.repeat && !isTextInput && key === this.settings.value.keybinds.mute) {
      this.settings.toggleMute();
      return;
    }
    const view = this.menuView();
    if (view) {
      // Buttons already activate on Enter; checkboxes only toggle on Space natively.
      if (!event.repeat && event.key === 'Enter' && target instanceof HTMLInputElement && target.type === 'checkbox') {
        event.preventDefault();
        target.click();
        return;
      }
      if (view === 'title') {
        if (target instanceof HTMLInputElement) return;
        if ((event.key === 'Enter' || event.key === ' ') &&
            (!(target instanceof HTMLButtonElement) || target === this.firstButton.title)) {
          event.preventDefault();
          this.openStartFlow();
        }
        return;
      }
      if (view === 'summary') return;
      if (view === 'settings') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.set(this.returnFromSettings);
        }
        return;
      }
      if (view === 'challenges') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.set('levels');
        } else if (!event.repeat && key === this.settings.value.keybinds.pause) {
          if (key === ' ') event.preventDefault();
          this.set('running');
        }
        return;
      }
      if (view === 'levels') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.set(this.returnFromLevels);
        } else if (!event.repeat && key === this.settings.value.keybinds.pause) {
          if (key === ' ') event.preventDefault();
          this.set('running');
        }
        return;
      }
      // Full pause menu: Esc and the pause key both resume.
      if (!event.repeat && event.key === 'Escape') {
        event.preventDefault();
        this.set('running');
        return;
      }
    }
    if (event.repeat) return;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.set(this.state === 'menu' ? 'running' : 'menu');
    } else if (key === this.settings.value.keybinds.pause) {
      if (key === ' ') event.preventDefault();
      this.set(this.state === 'running' ? 'paused' : 'running');
    }
  }

  private set(state: PauseState) {
    if (state === this.state) return;
    if (this.state === 'settings') this.settingsPanel.onClose();
    if (!this.starting) {
      if (state === 'summary') this.hooks.onCue('stamp');
      else if (state === 'running' && this.state === 'summary') this.hooks.onCue('start');
      else if (this.state !== 'running' || state !== 'title') this.hooks.onCue('paper');
    }
    const wasPaused = this.paused;
    const wasMode = this.audioMode;
    if ((state === 'running' || state === 'loading') && this.menu.contains(document.activeElement)) {
      (document.activeElement as HTMLElement)?.blur();
    }
    this.state = state;
    if (state === 'settings') this.settingsPanel.onOpen();
    if (state === 'levels' || state === 'title' || state === 'challenges') this.syncLevelPicker();
    this.render();
    if (this.paused !== wasPaused || this.audioMode !== wasMode) {
      this.hooks.onChange(this.paused, this.audioMode);
    }
  }

  private render() {
    const view = this.state === 'running' || this.state === 'paused' || this.state === 'loading' ? null : this.state;
    const showingTitle = view === 'title';
    const quickTitle = showingTitle && this.titleIntroDone;
    this.pill.classList.toggle('show', this.state === 'paused');
    this.menu.classList.toggle('show', view !== null);
    this.menu.classList.toggle('title-reentry', quickTitle);
    this.button.classList.toggle('active', this.paused);
    this.container.classList.toggle('menu-open', view !== null || this.state === 'loading');
    this.container.classList.toggle('menu-title', this.onTitleScreen);
    this.menu.dataset.view = view ?? '';
    if (showingTitle) {
      this.titleVisible = true;
    } else if (this.titleVisible) {
      // Leaving the title ends its one-time startup intro.
      this.titleVisible = false;
      this.titleIntroDone = true;
    }

    if (view === 'menu') {
      this.renderPauseMenu(this.getSim());
    }
    if (view) {
      this.panel.scrollTop = 0;
      this.heading.textContent = HEADINGS[view];
      if (view === 'title') this.heading.innerHTML = titleLogo();
      for (const [name, section] of Object.entries(this.views)) section.hidden = name !== view;
      if (view === 'levels') this.centerMountain('instant');
      const focusTarget = view === 'summary' && !this.nextLevelBtn.hidden
        ? this.nextLevelBtn
        : this.firstButton[view];
      focusTarget.focus({ preventScroll: true });
    }
  }
}

function muteIcon(muted: boolean) {
  const waves = muted
    ? '<path d="M4.5 4.5 19.5 19.5" stroke="#b82920" stroke-width="3"/>'
    : '<path d="M14.5 9.2a3.8 3.8 0 0 1 0 5.6"/><path d="M17.2 6.6a7.4 7.4 0 0 1 0 10.8"/>';
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--ink)" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `<path d="M4 9.5h3.6L12 5.7v12.6L7.6 14.5H4z"/>${waves}</svg>`;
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

const HALO_ICON =
  `<svg viewBox="0 0 24 24" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">` +
  `<ellipse cx="12" cy="10.5" rx="8" ry="3.4" fill="#ffe680"/>` +
  `<path d="M12 15.2v3.2M9 20.2h6"/></svg>`;

const SUN_ICON =
  `<svg viewBox="0 0 24 24" fill="none" stroke="#151930" stroke-width="2" stroke-linecap="round">` +
  `<circle cx="12" cy="12" r="4.5" fill="#ffc532"/>` +
  `<path d="M12 2.5v2.4M12 19.1v2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>` +
  `</svg>`;

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function keycapsHtml(text: string) {
  return text
    .split(' / ')
    .filter(Boolean)
    .map((part) => `<kbd class="kbd-cap">${part}</kbd>`)
    .join('<span class="kbd-sep">/</span>');
}

function statTileHtml(stat: string, label: string, value: string, sub = '', tone = '') {
  return (
    `<div class="pause-stat${tone ? ` is-${tone}` : ''}" data-stat="${stat}">` +
    `<span class="pause-stat-label">${label}</span>` +
    `<span class="pause-stat-right">` +
    `<b class="pause-stat-value">${value}</b>` +
    (sub ? `<small class="pause-stat-sub">${sub}</small>` : '') +
    `</span>` +
    `</div>`
  );
}

function medalName(medal: SprintMedal) {
  return medal[0].toUpperCase() + medal.slice(1);
}

const LADDER_TIERS: readonly SprintMedal[] = ['bronze', 'silver', 'gold', 'deity'];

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

import type { AudioMode } from '../audio/game-audio';
import { DEFAULT_LEVEL_ID, LEVELS, getLevel, nextLevel, resolveLevelId } from '../sim/level';
import { art, mountainPoster, titleLogo } from './art';
import { challenges, activeChallenges } from './challenges';
import type { Modifiers, Sim } from '../sim/sim';
import {
  LAST_LEVEL_STORAGE_KEY,
  climbButtonLabel,
  defaultSelectedLevel,
  formatLevelMeta,
  formatLevelStatus,
} from './level-select';
import { getPowerMeta, powerKeyHint, powerMousePrefix, SPOT_POWER_META, touchShortcutHelp } from './power-meta';
import { RunSummary } from './run-summary';
import { formatKeyLabel, type GameSettings, type SettingsStore } from './settings';
import { SettingsPanel } from './settings-panel';
import './pause.css';

export type PauseState = 'running' | 'paused' | 'menu' | 'title' | 'levels' | 'challenges' | 'settings' | 'summary';
type MenuView = 'menu' | 'title' | 'levels' | 'challenges' | 'settings' | 'summary';

const touch = () => matchMedia('(pointer: coarse)').matches;

const HEADINGS: Record<MenuView, string> = {
  menu: 'Paused',
  title: 'Keep Gary Alive',
  levels: 'Pick a Mountain',
  settings: 'Settings',
  challenges: 'Challenges',
  summary: 'Junior God Performance Review',
};

interface PauseChrome {
  button: HTMLButtonElement;
  pill: HTMLButtonElement;
  menu: HTMLElement;
  panel: HTMLElement;
  heading: HTMLElement;
}

interface PauseViewUi {
  view: HTMLElement;
  stats: HTMLElement;
  pauseHelp: HTMLElement;
  resume: HTMLButtonElement;
}

interface LevelsViewUi {
  view: HTMLElement;
  levelList: HTMLElement;
  levelModSummary: HTMLElement;
  levelModBtn: HTMLButtonElement;
  levelStartBtn: HTMLButtonElement;
}

interface ChallengesViewUi {
  view: HTMLElement;
  status: HTMLElement;
  startBtn: HTMLButtonElement;
  done: HTMLButtonElement;
}

interface SummaryViewUi {
  view: HTMLElement;
  summary: RunSummary;
  nextLevelBtn: HTMLButtonElement;
  againBtn: HTMLButtonElement;
}

interface PauseHooks {
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onChange: (paused: boolean, audioMode: AudioMode) => void;
  tuning: boolean;
  onStart: (selected: Modifiers, levelId: string, still?: HTMLCanvasElement) => void;
  onRestart: () => void;
  onNextLevel: (levelId: string) => void;
  onTitle: () => void;
}

interface LevelCardUi {
  card: HTMLButtonElement;
  best: HTMLElement;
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

/** Pause controls and the shared panel for the game's menus. */
export class Pause {
  private starting = false;
  private selected: Modifiers = {};
  private selectedLevelId: string = DEFAULT_LEVEL_ID;
  private state: PauseState = 'running';
  private readonly button: HTMLButtonElement;
  private readonly pill: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly pauseHelp: HTMLElement;
  private readonly summary: RunSummary;
  private readonly nextLevelBtn: HTMLButtonElement;
  private readonly againBtn: HTMLButtonElement;
  private readonly levelList: HTMLElement;
  private readonly levelCards = new Map<string, LevelCardUi>();
  private readonly levelStartBtn: HTMLButtonElement;
  private readonly challengeStartBtn: HTMLButtonElement;
  private readonly levelModSummary: HTMLElement;
  private readonly levelModBtn: HTMLButtonElement;
  private readonly challengeStatus: HTMLElement;
  private readonly settingsPanel: SettingsPanel;
  private readonly views: Record<MenuView, HTMLElement>;
  private readonly firstButton: Record<MenuView, HTMLButtonElement>;
  private returnFromSettings: 'menu' | 'title' = 'title';
  private returnFromLevels: 'menu' | 'title' = 'title';

  constructor(
    private container: HTMLElement,
    private getSim: () => Sim,
    private settings: SettingsStore,
    private hooks: PauseHooks,
    showTitle: boolean,
    explicitLevelId?: string | null,
  ) {
    const isTouch = touch();
    container.style.setProperty('--wing', `url("${art}wing.svg")`);
    container.style.setProperty('--beanie', `url("${art}beanie.svg")`);

    const chrome = this.buildChrome(isTouch);
    this.button = chrome.button;
    this.pill = chrome.pill;
    this.menu = chrome.menu;
    this.panel = chrome.panel;
    this.heading = chrome.heading;

    const pause = this.buildPauseView();
    this.stats = pause.stats;
    this.pauseHelp = pause.pauseHelp;

    const title = this.buildTitleView();
    const levels = this.buildLevelsView();
    this.levelList = levels.levelList;
    this.levelStartBtn = levels.levelStartBtn;
    this.levelModSummary = levels.levelModSummary;
    this.levelModBtn = levels.levelModBtn;

    const challenges = this.buildChallengesView();
    this.challengeStatus = challenges.status;
    this.challengeStartBtn = challenges.startBtn;

    const summary = this.buildSummaryView();
    this.summary = summary.summary;
    this.nextLevelBtn = summary.nextLevelBtn;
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
    this.syncLevelPicker();
    this.syncChallengeCopy();

    this.settings.subscribe((s) => this.syncShortcutCopy(s, isTouch));
    this.bindListeners(isTouch);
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
    return { button, pill, menu, panel, heading };
  }

  private buildPauseView(): PauseViewUi {
    const view = el('div', 'pause-view', this.panel);
    const stats = el('div', 'pause-stats', view);
    const actions = el('div', 'pause-buttons', view);
    const resume = action(actions, 'Resume', () => this.resume(), true);
    action(actions, 'Restart climb', () => this.hooks.onRestart());
    const mountains = action(actions, 'Mountains', () => this.openLevels('menu'));
    mountains.hidden = LEVELS.length <= 1;
    action(actions, 'Settings', () => this.openSettings());
    action(actions, 'Title screen', () => this.toTitle());
    const pauseHelp = el('div', 'pause-help', view);
    return { view, stats, pauseHelp, resume };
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
    const carousel = el('div', 'level-carousel', view);
    const arrow = (direction: number, label: string) => {
      const button = el('button', 'level-arrow', carousel);
      button.type = 'button';
      button.setAttribute('aria-label', label);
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
      const best = el('span', 'level-best', foot);

      card.addEventListener('click', () => this.selectMountain(entry.id));
      this.levelCards.set(entry.id, { card, best });
    });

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

    const modBar = el('div', 'level-modifiers', view);
    const levelModSummary = el('span', 'level-mod-summary', modBar);
    const levelModBtn = el('button', 'level-mod-btn', modBar);
    levelModBtn.type = 'button';
    levelModBtn.textContent = 'Challenges';
    levelModBtn.addEventListener('click', () => this.set('challenges'));

    const levelActions = el('div', 'pause-buttons', view);
    action(levelActions, 'Back', () => this.set(this.returnFromLevels));
    const levelStartBtn = action(levelActions, 'Start climb', () => this.start(), true);
    levelStartBtn.setAttribute('aria-live', 'polite');
    return { view, levelList, levelModSummary, levelModBtn, levelStartBtn };
  }

  private buildChallengesView(): ChallengesViewUi {
    const view = el('div', 'challenge-view', this.panel);
    const options = el('fieldset', 'challenges', view);
    el('legend', '', options).textContent = 'Combine any assignments';
    const status = el('p', 'challenge-status', view);
    status.setAttribute('aria-live', 'polite');
    for (const [key, name, description] of challenges) {
      const row = el('label', 'challenge', options);
      const copy = el('span', '', row);
      el('b', '', copy).textContent = name;
      el('small', '', copy).textContent = description;
      const toggle = el('input', 'settings-toggle', row);
      toggle.type = 'checkbox';
      toggle.addEventListener('change', () => {
        this.selected[key] = toggle.checked;
        this.syncChallengeCopy();
      });
    }
    const actions = el('div', 'pause-buttons', view);
    const done = action(actions, 'Back', () => this.set('levels'));
    const startBtn = action(actions, 'Start climb', () => this.start(), true);
    return { view, status, startBtn, done };
  }

  private buildSummaryView(): SummaryViewUi {
    const view = el('div', 'summary-view', this.panel);
    const summary = new RunSummary(el('div', 'run-summary', view));
    const actions = el('div', 'pause-buttons menu-actions', view);
    const nextLevelBtn = action(actions, 'Next mountain', () => {
      const next = nextLevel(this.getSim().level.id);
      if (!next) return;
      this.selectedLevelId = next.id;
      saveLastLevel(next.id);
      this.syncLevelPicker();
      this.hooks.onNextLevel(next.id);
      this.resume();
    });
    nextLevelBtn.hidden = true;
    const againBtn = action(actions, 'Climb again', () => this.hooks.onRestart(), true);
    action(actions, 'Title screen', () => this.toTitle());
    return { view, summary, nextLevelBtn, againBtn };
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
    for (const toggle of this.views.challenges.querySelectorAll<HTMLInputElement>('input')) {
      toggle.checked = false;
    }
    this.syncChallengeCopy();
    this.hooks.onTitle();
    this.set('title');
  }

  selectLevel(levelId: string) {
    this.selectedLevelId = resolveLevelId(levelId);
    this.syncLevelPicker();
  }

  private openStartFlow() {
    if (LEVELS.length > 1) this.openLevels('title');
    else void this.start();
  }

  private openLevels(from: 'title' | 'menu') {
    this.returnFromLevels = from;
    if (from === 'menu') {
      this.selectedLevelId = resolveLevelId(this.getSim().level.id);
    }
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
    const climbText = climbButtonLabel(active);
    this.levelStartBtn.textContent = climbText;
    this.challengeStartBtn.textContent = climbText;

    for (const entry of LEVELS) {
      const ui = this.levelCards.get(entry.id);
      if (!ui) continue;
      const selected = entry.id === this.selectedLevelId;
      const best = this.summary.getBest(entry.id);
      const status = formatLevelStatus(entry, best);

      ui.card.classList.toggle('is-selected', selected);
      ui.card.classList.toggle('is-completed', status.completed);
      ui.card.setAttribute('aria-checked', String(selected));
      ui.card.tabIndex = selected ? 0 : -1;
      ui.best.textContent = status.completed ? `✓ ${status.text}` : status.text;
    }
    if (this.state === 'levels') this.centerMountain('auto');
    this.syncChallengeCopy();
  }

  private syncChallengeCopy() {
    const active = getLevel(this.selectedLevelId);
    const names = activeChallenges(this.selected);
    const count = names.length;
    this.levelModBtn.textContent = count ? `Challenges (${count})` : 'Challenges';
    this.levelModBtn.classList.toggle('has-active', count > 0);
    this.levelModSummary.textContent = count
      ? `Active: ${names.join(' + ')}`
      : this.hooks.tuning
        ? 'Practice · Personal bests paused'
        : 'Standard climb · Personal bests enabled';

    const prefix = active ? `${active.name} · ` : '';
    this.challengeStatus.textContent = count
      ? `${prefix}Challenge climb · Personal bests paused`
      : this.hooks.tuning
        ? `${prefix}Practice · Personal bests paused`
        : `${prefix}Standard climb · Personal bests enabled`;
  }

  private syncShortcutCopy(s: Readonly<GameSettings>, isTouch: boolean) {
    const pauseKey = formatKeyLabel(s.keybinds.pause);
    this.pill.innerHTML = isTouch
      ? '<b>Paused</b> · tap to resume'
      : `<b>Paused</b> · ${pauseKey} to resume · Esc for the menu`;
    if (isTouch) {
      this.pauseHelp.innerHTML = touchShortcutHelp();
      return;
    }
    const gust = getPowerMeta('gust');
    const targetHelp = SPOT_POWER_META
      .map((meta) => `<b>${powerMousePrefix(meta, s.swapMousePowers)}${powerKeyHint(meta, s.keybinds)}</b> ${meta.actionLabel.toLowerCase()}`)
      .join(' · ');
    const restartKey = formatKeyLabel(s.keybinds.restart);
    const muteKey = formatKeyLabel(s.keybinds.mute);
    this.pauseHelp.innerHTML =
      `<b>Left-drag</b> ${gust.actionLabel.toLowerCase()}<br>` +
      `${targetHelp}<br>` +
      `<b>${restartKey}</b> restart · <b>${pauseKey}</b> pause · <b>${muteKey}</b> mute`;
  }

  get onTitleScreen() {
    return this.state === 'title' ||
      ((this.state === 'levels' || this.state === 'challenges') && this.returnFromLevels === 'title') ||
      (this.state === 'settings' && this.returnFromSettings === 'title');
  }

  get paused() {
    return this.state !== 'running';
  }

  get audioMode(): AudioMode {
    if (this.onTitleScreen || this.state === 'summary') return 'menu';
    if (this.state === 'running' || (this.starting && this.state === 'paused')) return 'climb';
    return 'paused';
  }

  get canRestart() {
    return !this.starting &&
      this.state !== 'title' &&
      this.state !== 'levels' &&
      this.state !== 'settings' &&
      this.state !== 'challenges';
  }

  private async start() {
    if (this.starting) return;
    this.starting = true;
    this.menu.inert = true;
    saveLastLevel(this.selectedLevelId);
    const reduce = this.settings.value.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const still = reduce || !this.onTitleScreen ? undefined : el('canvas', 'climb-fade', this.container);
    this.hooks.onCue('start');
    this.hooks.onStart({ ...this.selected }, this.selectedLevelId, still);
    this.set('paused');
    if (still) {
      // Leave camp visible until the first gameplay frame has been painted.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await still.animate([{ opacity: 1 }, { opacity: 0 }], 320).finished;
      still.remove();
    }
    this.menu.inert = false;
    // Keep the transition guard up through the final menu change.
    const portrait = touch() && matchMedia('(orientation: portrait)').matches;
    const awayPaused = this.settings.value.autoPause && (document.hidden || !document.hasFocus());
    this.set(awayPaused || portrait ? 'menu' : 'running');
    this.starting = false;
  }

  resume() {
    this.set('running');
  }

  /** Gary just reached the sun: note the climb (and any personal bests) right away, so they count
   *  even if you restart during his celebration. The summary itself comes up with showSummary(). */
  recordClimb(recordEligible: boolean) {
    const sim = this.getSim();
    this.summary.show(sim, recordEligible);
    const next = nextLevel(sim.level.id);
    this.nextLevelBtn.hidden = !next;
    if (next) this.nextLevelBtn.textContent = `Next: ${next.name}`;
    // Only one summary CTA carries the wing ornament so the buttons never collide.
    this.nextLevelBtn.classList.toggle('primary', Boolean(next));
    this.againBtn.classList.toggle('primary', !next);
    this.firstButton.summary = next ? this.nextLevelBtn : this.againBtn;
  }

  showSummary(canvas: HTMLCanvasElement, head: { x: number; y: number }) {
    this.summary.capture(canvas, head);
    this.set('summary');
  }

  private openSettings() {
    this.returnFromSettings = this.state === 'title' ? 'title' : 'menu';
    this.set('settings');
  }

  private onKey(event: KeyboardEvent) {
    if (this.starting || event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.settingsPanel.isCapturingKey) return;
    const target = event.target;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    const isTextInput = target instanceof HTMLElement &&
      (target.isContentEditable || target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea'));
    if (!isTextInput && key === this.settings.value.keybinds.mute) {
      this.settings.toggleMute();
      return;
    }
    if (this.state === 'title') {
      if (target instanceof HTMLInputElement) return;
      if ((event.key === 'Enter' || event.key === ' ') &&
          (!(target instanceof HTMLButtonElement) || target === this.firstButton.title)) {
        event.preventDefault();
        this.openStartFlow();
      }
      return;
    }
    if (this.state === 'summary') return;
    if (this.state === 'levels') {
      const onCard = target instanceof HTMLElement && this.levelList.contains(target);
      if (key === 'arrowleft' || key === 'arrowright' || (onCard && (key === 'arrowup' || key === 'arrowdown'))) {
        event.preventDefault();
        this.stepLevel(key === 'arrowleft' || key === 'arrowup' ? -1 : 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.set(this.returnFromLevels);
      }
      return;
    }
    if (this.state === 'challenges') {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.set('levels');
      }
      return;
    }
    if (event.key === 'Escape' && this.state === 'settings') {
      event.preventDefault();
      this.set(this.returnFromSettings);
      return;
    }
    if (this.state === 'settings' || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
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
    if (state === 'running' && this.menu.contains(document.activeElement)) {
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
    const view = this.state === 'running' || this.state === 'paused' ? null : this.state;
    this.pill.classList.toggle('show', this.state === 'paused');
    this.menu.classList.toggle('show', view !== null);
    this.button.classList.toggle('active', this.paused);
    this.container.classList.toggle('menu-open', view !== null);
    this.container.classList.toggle('menu-title', this.onTitleScreen);
    this.menu.dataset.view = view ?? '';

    if (view === 'menu') {
      const sim = this.getSim();
      const s = Math.floor(sim.now / 1000);
      const shrines = sim.shrines.length;
      this.stats.textContent =
        `${sim.level.name} · ${Math.round(sim.altitude)} m up (best ${Math.round(sim.bestAlt)} m) · ${Math.floor(s / 60)}m ${s % 60}s · ` +
        `${sim.deaths} death${sim.deaths === 1 ? '' : 's'} · ${shrines} shrine${shrines === 1 ? '' : 's'}`;
      const modes = activeChallenges(sim.modifiers);
      if (modes.length) this.stats.textContent += ' · ' + modes.join(' + ');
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

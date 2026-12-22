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
const TOUCH_HELP = '<b>Drag</b> for a gust of wind<br><b>Raise earth</b> or <b>Drop boulder</b>, then tap a spot';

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
    this.button = el('button', 'pause-btn', container);
    this.button.type = 'button';
    this.button.title = isTouch ? 'Pause' : 'Pause (Esc)';
    this.button.setAttribute('aria-label', 'Pause');
    this.button.textContent = '❚❚';
    this.button.addEventListener('click', () => this.set('menu'));

    this.pill = el('button', 'pause-pill', container);
    this.pill.type = 'button';
    this.pill.addEventListener('click', () => this.resume());

    this.menu = el('div', 'pause-menu', container);
    this.menu.setAttribute('role', 'dialog');
    this.menu.setAttribute('aria-modal', 'true');
    this.menu.setAttribute('aria-labelledby', 'game-menu-heading');
    this.panel = el('div', 'pause-panel', this.menu);
    this.heading = el('h1', 'pause-title', this.panel);
    this.heading.id = 'game-menu-heading';

    const pauseView = el('div', 'pause-view', this.panel);
    this.stats = el('div', 'pause-stats', pauseView);
    const pauseActions = el('div', 'pause-buttons', pauseView);
    const resume = action(pauseActions, 'Resume', () => this.resume(), true);
    action(pauseActions, 'Restart climb', () => this.hooks.onRestart());
    const pauseMountains = action(pauseActions, 'Mountains', () => this.openLevels('menu'));
    pauseMountains.hidden = LEVELS.length <= 1;
    action(pauseActions, 'Settings', () => this.openSettings());
    this.pauseHelp = el('div', 'pause-help', pauseView);

    const titleView = el('div', 'title-view', this.panel);
    const titleActions = el('div', 'pause-buttons', titleView);
    const start = action(titleActions, 'Start climb', () => this.openStartFlow(), true);
    action(titleActions, 'Settings', () => this.openSettings());

    const levelsView = el('div', 'levels-view', this.panel);
    const carousel = el('div', 'level-carousel', levelsView);
    const arrow = (direction: number, label: string) => {
      const button = el('button', 'level-arrow', carousel);
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.hidden = LEVELS.length < 2;
      button.addEventListener('click', () => this.stepLevel(direction));
    };
    arrow(-1, 'Previous mountain');
    const levelList = this.levelList = el('div', 'level-list', carousel);
    arrow(1, 'Next mountain');
    levelList.setAttribute('role', 'radiogroup');
    levelList.setAttribute('aria-label', 'Pick a mountain');
    LEVELS.forEach((entry, index) => {
      const card = el('button', 'level-card', levelList);
      card.type = 'button';
      card.setAttribute('role', 'radio');
      card.dataset.levelId = entry.id;
      el('div', 'poster-frame', card).innerHTML = mountainPoster(entry.id);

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

    const modBar = el('div', 'level-modifiers', levelsView);
    this.levelModSummary = el('span', 'level-mod-summary', modBar);
    this.levelModBtn = el('button', 'level-mod-btn', modBar);
    this.levelModBtn.type = 'button';
    this.levelModBtn.textContent = 'Challenges';
    this.levelModBtn.addEventListener('click', () => this.set('challenges'));

    const levelActions = el('div', 'pause-buttons', levelsView);
    action(levelActions, 'Back', () => this.set(this.returnFromLevels));
    this.levelStartBtn = action(levelActions, 'Start climb', () => this.start(), true);
    this.levelStartBtn.setAttribute('aria-live', 'polite');

    const challengeView = el('div', 'challenge-view', this.panel);
    const options = el('fieldset', 'challenges', challengeView);
    el('legend', '', options).textContent = 'Combine any assignments';
    this.challengeStatus = el('p', 'challenge-status', challengeView);
    this.challengeStatus.setAttribute('aria-live', 'polite');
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
    const challengeActions = el('div', 'pause-buttons', challengeView);
    const done = action(challengeActions, 'Back', () => this.set('levels'));
    this.challengeStartBtn = action(challengeActions, 'Start climb', () => this.start(), true);

    const summaryView = el('div', 'summary-view', this.panel);
    this.summary = new RunSummary(el('div', 'run-summary', summaryView));
    const summaryActions = el('div', 'pause-buttons menu-actions', summaryView);
    this.nextLevelBtn = action(summaryActions, 'Next mountain', () => {
      const next = nextLevel(this.getSim().level.id);
      if (!next) return;
      this.selectedLevelId = next.id;
      saveLastLevel(next.id);
      this.syncLevelPicker();
      this.hooks.onNextLevel(next.id);
      this.resume();
    });
    this.nextLevelBtn.hidden = true;
    this.againBtn = action(summaryActions, 'Climb again', () => this.hooks.onRestart(), true);
    const toTitle = () => {
      this.selected = {};
      for (const toggle of options.querySelectorAll('input')) toggle.checked = false;
      this.syncChallengeCopy();
      this.hooks.onTitle();
      this.set('title');
    };
    action(summaryActions, 'Title screen', toTitle);
    action(pauseActions, 'Title screen', toTitle);

    const settingsView = el('div', 'settings-view', this.panel);
    this.settingsPanel = new SettingsPanel({
      parent: settingsView,
      store: settings,
      isTouch,
      onBack: () => this.set(this.returnFromSettings),
      onClearBests: () => {
        this.summary.clearBests();
        this.syncLevelPicker();
      },
      onCue: () => this.hooks.onCue('paper'),
    });

    this.views = {
      menu: pauseView,
      title: titleView,
      levels: levelsView,
      challenges: challengeView,
      settings: settingsView,
      summary: summaryView,
    };
    this.firstButton = {
      menu: resume,
      title: start,
      levels: this.levelStartBtn,
      challenges: done,
      settings: this.settingsPanel.backButton,
      summary: this.againBtn,
    };

    this.selectedLevelId = defaultSelectedLevel(this.summary.getAllBests(), readSavedLevel(), explicitLevelId);
    this.syncLevelPicker();
    this.syncChallengeCopy();

    settings.subscribe((s) => this.syncShortcutCopy(s, isTouch));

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
    if (showTitle) this.set('title');
    else this.render();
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
      this.pauseHelp.innerHTML = TOUCH_HELP;
      return;
    }
    const earthKey = formatKeyLabel(s.keybinds.earth);
    const boulderKey = s.keybinds.boulder === 'f' && !Object.values(s.keybinds).includes(' ')
      ? 'F / Space'
      : formatKeyLabel(s.keybinds.boulder);
    const restartKey = formatKeyLabel(s.keybinds.restart);
    const muteKey = formatKeyLabel(s.keybinds.mute);
    const earthMouse = s.swapMousePowers ? 'Middle-click' : 'Right-click';
    const boulderMouse = s.swapMousePowers ? 'Right-click / ' : '';
    this.pauseHelp.innerHTML =
      `<b>Left-drag</b> gust of wind<br>` +
      `<b>${earthMouse} / ${earthKey}</b> raise earth · <b>${boulderMouse}${boulderKey}</b> drop boulder<br>` +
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

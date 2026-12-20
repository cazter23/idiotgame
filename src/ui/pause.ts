import type { AudioMode } from '../audio/game-audio';
import { DEFAULT_LEVEL_ID, LEVELS, getLevel, nextLevel, resolveLevelId } from '../sim/level';
import { art, titleLogo } from './art';
import { challenges, activeChallenges } from './challenges';
import type { Modifiers, Sim } from '../sim/sim';
import { formatClimbTime } from './run-records';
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
  levels: 'Mountains',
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

/** Pause controls and the shared panel for the game's menus. */
export class Pause {
  private starting = false;
  private selected: Modifiers = {};
  private selectedLevelId: string;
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
  private readonly levelButtons = new Map<string, { row: HTMLLabelElement; input: HTMLInputElement; best: HTMLElement }>();
  private readonly chooseLevelBtn: HTMLButtonElement;
  private readonly settingsPanel: SettingsPanel;
  private readonly views: Record<MenuView, HTMLElement>;
  private readonly firstButton: Record<MenuView, HTMLButtonElement>;
  private returnFromSettings: 'menu' | 'title' = 'title';

  constructor(
    private container: HTMLElement,
    private getSim: () => Sim,
    private settings: SettingsStore,
    private hooks: PauseHooks,
    showTitle: boolean,
    initialLevelId: string = DEFAULT_LEVEL_ID,
  ) {
    this.selectedLevelId = resolveLevelId(initialLevelId);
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
    action(pauseActions, 'Settings', () => this.openSettings());
    this.pauseHelp = el('div', 'pause-help', pauseView);

    const titleView = el('div', 'title-view', this.panel);
    const titleActions = el('div', 'pause-buttons', titleView);
    const start = action(titleActions, 'Start climb', () => this.start(), true);
    this.chooseLevelBtn = action(titleActions, 'Mountains', () => this.set('levels'));
    this.chooseLevelBtn.hidden = LEVELS.length <= 1;
    const choose = action(titleActions, 'Challenges', () => this.set('challenges'));
    action(titleActions, 'Settings', () => this.openSettings());

    const levelsView = el('div', 'levels-view', this.panel);
    const levelList = el('fieldset', 'challenges level-list', levelsView);
    el('legend', '', levelList).textContent = 'Pick a mountain to climb';
    for (const entry of LEVELS) {
      const row = el('label', 'challenge level-card', levelList);
      const copy = el('span', '', row);
      const titleLine = el('b', '', copy);
      titleLine.textContent = entry.name;
      if (entry.badge) {
        const badge = el('span', 'level-badge', titleLine);
        badge.textContent = entry.badge;
      }
      el('small', '', copy).textContent = entry.subtitle;
      const best = el('small', 'level-best', copy);
      const input = el('input', 'settings-toggle', row);
      input.type = 'radio';
      input.name = 'mountain-select';
      input.value = entry.id;
      input.checked = entry.id === this.selectedLevelId;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        this.selectedLevelId = entry.id;
        this.syncLevelPicker();
      });
      this.levelButtons.set(entry.id, { row, input, best });
    }
    const levelActions = el('div', 'pause-buttons', levelsView);
    const levelsBack = action(levelActions, 'Back', () => this.set('title'));
    action(levelActions, 'Start climb', () => this.start(), true);

    const challengeView = el('div', 'challenge-view', this.panel);
    const options = el('fieldset', 'challenges', challengeView);
    el('legend', '', options).textContent = 'Combine any assignments';
    const status = el('p', 'challenge-status', challengeView);
    status.setAttribute('aria-live', 'polite');
    const updateStatus = () => {
      const count = activeChallenges(this.selected).length;
      choose.textContent = count ? `Challenges (${count})` : 'Challenges';
      status.textContent = activeChallenges(this.selected).length
        ? 'Challenge climb · Personal bests paused'
        : hooks.tuning ? 'Practice · Personal bests paused' : 'Standard climb · Personal bests enabled';
    };
    for (const [key, name, description] of challenges) {
      const row = el('label', 'challenge', options);
      const copy = el('span', '', row);
      el('b', '', copy).textContent = name;
      el('small', '', copy).textContent = description;
      const toggle = el('input', 'settings-toggle', row);
      toggle.type = 'checkbox';
      toggle.addEventListener('change', () => {
        this.selected[key] = toggle.checked;
        updateStatus();
      });
    }
    updateStatus();
    const challengeActions = el('div', 'pause-buttons', challengeView);
    const done = action(challengeActions, 'Back', () => this.set('title'));
    action(challengeActions, 'Start climb', () => this.start(), true);

    const summaryView = el('div', 'summary-view', this.panel);
    this.summary = new RunSummary(el('div', 'run-summary', summaryView));
    const summaryActions = el('div', 'pause-buttons menu-actions', summaryView);
    this.nextLevelBtn = action(summaryActions, 'Next mountain', () => {
      const next = nextLevel(this.getSim().level.id);
      if (!next) return;
      this.selectedLevelId = next.id;
      this.syncLevelPicker();
      this.hooks.onNextLevel(next.id);
      this.resume();
    }, true);
    this.nextLevelBtn.hidden = true;
    const again = action(summaryActions, 'Climb again', () => this.hooks.onRestart(), true);
    const toTitle = () => {
      this.selected = {};
      for (const toggle of options.querySelectorAll('input')) toggle.checked = false;
      updateStatus();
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
      levels: levelsBack,
      challenges: done,
      settings: this.settingsPanel.backButton,
      summary: again,
    };
    this.syncLevelPicker();

    settings.subscribe((s) => this.syncShortcutCopy(s, isTouch));

    // Menu buttons handle Space themselves. It must not double as a boulder shortcut.
    this.menu.addEventListener('keydown', (event) => {
      if (event.key === 'Tab') {
        const nodes = [...this.menu.querySelectorAll<HTMLElement>('button, input, summary')]
          .filter(node => node.getClientRects().length && !node.matches(':disabled'));
        const index = nodes.indexOf(document.activeElement as HTMLElement);
        if (index < 0 || index === (event.shiftKey ? 0 : nodes.length - 1)) {
          event.preventDefault();
          nodes[event.shiftKey ? nodes.length - 1 : 0]?.focus();
        }
      }
      if (event.key === ' ' && (this.state !== 'title' || event.target instanceof HTMLButtonElement)) event.stopPropagation();
    });
    window.addEventListener('keydown', (event) => this.onKey(event));

    const away = () => {
      if (this.state === 'running' && this.settings.value.autoPause) this.set('menu');
    };
    document.addEventListener('visibilitychange', () => document.hidden && away());
    window.addEventListener('blur', away);
    if (isTouch) {
      const portrait = matchMedia('(orientation: portrait)');
      portrait.addEventListener('change', () => portrait.matches && this.state === 'running' && this.set('menu'));
      if (portrait.matches) queueMicrotask(() => this.state === 'running' && this.set('menu'));
    }
    this.pill.addEventListener('click', () => this.pill.blur());
    if (showTitle) this.set('title');
    else this.render();
  }

  selectLevel(levelId: string) {
    this.selectedLevelId = resolveLevelId(levelId);
    this.syncLevelPicker();
  }

  private syncLevelPicker() {
    const active = getLevel(this.selectedLevelId);
    if (active && LEVELS.length > 1) {
      this.chooseLevelBtn.textContent = `Mountain: ${active.name}`;
    }
    for (const entry of LEVELS) {
      const ui = this.levelButtons.get(entry.id);
      if (!ui) continue;
      const selected = entry.id === this.selectedLevelId;
      ui.input.checked = selected;
      ui.row.classList.toggle('is-selected', selected);
      const best = this.summary.getBest(entry.id);
      ui.best.textContent = best
        ? `Best ${formatClimbTime(best.fastestMs)} · ${best.fewestDeaths} death${best.fewestDeaths === 1 ? '' : 's'}`
        : 'Not yet climbed';
    }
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
    return this.state === 'title' || this.state === 'levels' || this.state === 'challenges' ||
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
    const reduce = this.settings.value.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const still = reduce ? undefined : el('canvas', 'climb-fade', this.container);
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
        this.start();
      }
      return;
    }
    if (this.state === 'summary') return;
    if (this.state === 'challenges' || this.state === 'levels') {
      if (event.key === 'Escape') this.set('title');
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
    if (state === 'levels' || state === 'title') this.syncLevelPicker();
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
      const focusTarget = view === 'summary' && !this.nextLevelBtn.hidden ? this.nextLevelBtn : this.firstButton[view];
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

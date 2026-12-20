import type { AudioMode } from '../audio/game-audio';
import { art, titleLogo } from './art';
import { challenges, activeChallenges } from './challenges';
import type { Modifiers, Sim } from '../sim/sim';
import { RunSummary } from './run-summary';
import './pause.css';

export type PauseState = 'running' | 'paused' | 'menu' | 'title' | 'challenges' | 'settings' | 'summary';
type MenuView = 'menu' | 'title' | 'challenges' | 'settings' | 'summary';

const touch = () => matchMedia('(pointer: coarse)').matches;

const SHAKE_KEY = 'keep-gary-alive:screen-shake';
const HEADINGS: Record<MenuView, string> = {
  menu: 'Paused',
  title: 'Keep Gary Alive',
  settings: 'Settings',
  challenges: 'Challenges',
  summary: 'Junior God Performance Review',
};
const TOUCH_HELP = '<b>Drag</b> for a gust of wind<br><b>Raise earth</b> or <b>Drop boulder</b>, then tap a spot';
const DESKTOP_HELP = '<b>Left-drag</b> gust of wind<br><b>Right-click / Q</b> raise earth · <b>F / Space</b> drop boulder';

interface PauseHooks {
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onChange: (paused: boolean, audioMode: AudioMode) => void;
  tuning: boolean;
  onStart: (selected: Modifiers, still?: HTMLCanvasElement) => void;
  onRestart: () => void;
  onTitle: () => void;
  onScreenShake: (enabled: boolean) => void;
}

/** Pause controls and the shared panel for the game's menus. */
export class Pause {
  private starting = false;
  private selected: Modifiers = {};
  private state: PauseState = 'running';
  private readonly button: HTMLButtonElement;
  private readonly pill: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly audioControls: HTMLElement;
  private readonly audioSlot: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly summary: RunSummary;
  private readonly views: Record<MenuView, HTMLElement>;
  private readonly firstButton: Record<MenuView, HTMLButtonElement>;
  private returnFromSettings: 'menu' | 'title' = 'title';

  constructor(
    private container: HTMLElement,
    private getSim: () => Sim,
    private hooks: PauseHooks,
    showTitle: boolean,
  ) {
    const isTouch = touch();
    container.style.setProperty('--wing', `url("${art}wing.svg")`);
    container.style.setProperty('--beanie', `url("${art}beanie.svg")`);
    this.audioControls = container.querySelector<HTMLElement>('.audio-controls')!;
    this.button = el('button', 'pause-btn', container);
    this.button.type = 'button';
    this.button.title = isTouch ? 'Pause' : 'Pause (Esc)';
    this.button.setAttribute('aria-label', 'Pause');
    this.button.textContent = '❚❚';
    this.button.addEventListener('click', () => this.set('menu'));

    this.pill = el('button', 'pause-pill', container);
    this.pill.type = 'button';
    this.pill.innerHTML = isTouch ? '<b>Paused</b> · tap to resume' : '<b>Paused</b> · P to resume · Esc for the menu';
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
    el('div', 'pause-help', pauseView).innerHTML = isTouch
      ? TOUCH_HELP
      : DESKTOP_HELP + '<br><b>R</b> restart · <b>P</b> pause · <b>M</b> mute';

    const titleView = el('div', 'title-view', this.panel);
    const titleActions = el('div', 'pause-buttons', titleView);
    const start = action(titleActions, 'Start climb', () => this.start(), true);
    const choose = action(titleActions, 'Challenges', () => this.set('challenges'));
    action(titleActions, 'Settings', () => this.openSettings());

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

    const settingsView = el('div', 'settings-view', this.panel);
    const sound = el('div', 'settings-row', settingsView);
    el('span', '', sound).textContent = 'Sound volume';
    this.audioSlot = el('div', 'settings-audio', sound);
    const shakeLabel = el('label', 'settings-row', settingsView);
    el('span', '', shakeLabel).textContent = 'Screen shake';
    const shake = el('input', 'settings-toggle', shakeLabel);
    shake.type = 'checkbox';
    try {
      const saved = localStorage.getItem(SHAKE_KEY);
      shake.checked = saved === null ? !matchMedia('(prefers-reduced-motion: reduce)').matches : saved !== 'off';
    } catch {
      shake.checked = true;
    }
    this.hooks.onScreenShake(shake.checked);
    shake.addEventListener('change', () => {
      this.hooks.onScreenShake(shake.checked);
      try {
        localStorage.setItem(SHAKE_KEY, shake.checked ? 'on' : 'off');
      } catch {
        // Apply the preference for this session when storage is unavailable.
      }
    });
    el('div', 'pause-help', settingsView).innerHTML = isTouch ? TOUCH_HELP : DESKTOP_HELP;
    const back = action(el('div', 'pause-buttons settings-actions', settingsView),
      'Back', () => this.set(this.returnFromSettings), true);

    const summaryView = el('div', 'summary-view', this.panel);
    this.summary = new RunSummary(el('div', 'run-summary', summaryView));
    const summaryActions = el('div', 'pause-buttons menu-actions', summaryView);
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

    this.views = { menu: pauseView, title: titleView, challenges: challengeView, settings: settingsView, summary: summaryView };
    this.firstButton = { menu: resume, title: start, challenges: done, settings: back, summary: again };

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
      if (this.state === 'running') this.set('menu');
    };
    document.addEventListener('visibilitychange', () => document.hidden && away());
    window.addEventListener('blur', away);
    if (isTouch) {
      const portrait = matchMedia('(orientation: portrait)');
      portrait.addEventListener('change', () => portrait.matches && away());
      if (portrait.matches) queueMicrotask(away);
    }
    this.pill.addEventListener('click', () => this.pill.blur());
    if (showTitle) this.set('title');
    else this.render();
  }

  get onTitleScreen() {
    return this.state === 'title' || this.state === 'challenges' ||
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
    return !this.starting && this.state !== 'title' && this.state !== 'settings' && this.state !== 'challenges';
  }

  private async start() {
    if (this.starting) return;
    this.starting = true;
    this.menu.inert = true;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const still = reduce ? undefined : el('canvas', 'climb-fade', this.container);
    this.hooks.onCue('start');
    this.hooks.onStart({ ...this.selected }, still);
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
    this.set(document.hidden || !document.hasFocus() || portrait ? 'menu' : 'running');
    this.starting = false;
  }

  resume() {
    this.set('running');
  }

  /** Gary just reached the sun: note the climb (and any personal bests) right away, so they count
   *  even if you restart during his celebration. The summary itself comes up with showSummary(). */
  recordClimb(recordEligible: boolean) {
    this.summary.show(this.getSim(), recordEligible);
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
    if (this.starting || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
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
    if (this.state === 'challenges') {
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
    } else if (event.key.toLowerCase() === 'p') {
      this.set(this.state === 'running' ? 'paused' : 'running');
    }
  }

  private set(state: PauseState) {
    if (state === this.state) return;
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
    if (view === 'settings') this.audioSlot.append(this.audioControls);
    else if (this.audioControls.parentElement !== this.container) this.container.append(this.audioControls);

    if (view === 'menu') {
      const sim = this.getSim();
      const s = Math.floor(sim.now / 1000);
      const shrines = sim.shrines.length;
      this.stats.textContent =
        `${Math.round(sim.altitude)} m up (best ${Math.round(sim.bestAlt)} m) · ${Math.floor(s / 60)}m ${s % 60}s · ` +
        `${sim.deaths} death${sim.deaths === 1 ? '' : 's'} · ${shrines} shrine${shrines === 1 ? '' : 's'}`;
      const modes = activeChallenges(sim.modifiers);
      if (modes.length) this.stats.textContent += ' · ' + modes.join(' + ');
    }
    if (view) {
      this.panel.scrollTop = 0;
      this.heading.textContent = HEADINGS[view];
      if (view === 'title') this.heading.innerHTML = titleLogo();
      for (const [name, section] of Object.entries(this.views)) section.hidden = name !== view;
      this.firstButton[view].focus({ preventScroll: true });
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

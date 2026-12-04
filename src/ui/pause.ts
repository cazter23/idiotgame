import type { Sim } from '../sim/sim';
import './pause.css';

export type PauseState = 'running' | 'paused' | 'menu';

const touch = () => matchMedia('(pointer: coarse)').matches;

/**
 * Pausing. Two ways in:
 *   P         freezes the run on the spot, with a small "Paused" pill, so you can look at the scene.
 *   Esc / ⏸   opens the pause menu: resume, restart, this climb's stats and the controls.
 * Either way the whole game stops: physics, Gary, animation and sound. It also pauses itself when
 * you switch tabs, click away from the window, or turn your phone upright, so Gary doesn't die
 * while you're not looking.
 */
export class Pause {
  private state: PauseState = 'running';
  private readonly button: HTMLButtonElement;
  private readonly pill: HTMLElement;
  private readonly menu: HTMLElement;
  private readonly stats: HTMLElement;

  constructor(
    container: HTMLElement,
    private getSim: () => Sim,
    private hooks: { onChange: (paused: boolean) => void; onRestart: () => void },
  ) {
    this.button = el('button', 'pause-btn', container) as HTMLButtonElement;
    this.button.type = 'button';
    this.button.title = 'Pause (Esc)';
    this.button.setAttribute('aria-label', 'Pause');
    this.button.textContent = '❚❚';
    this.button.addEventListener('click', () => this.set(this.state === 'menu' ? 'running' : 'menu'));

    this.pill = el('button', 'pause-pill', container);
    this.pill.setAttribute('type', 'button');
    this.pill.innerHTML = touch() ? '<b>Paused</b> · tap to resume' : '<b>Paused</b> · P to resume · Esc for the menu';
    this.pill.addEventListener('click', () => this.set('running'));

    this.menu = el('div', 'pause-menu', container);
    const panel = el('div', 'pause-panel', this.menu);
    el('div', 'pause-title', panel).textContent = 'Paused';
    this.stats = el('div', 'pause-stats', panel);
    const buttons = el('div', 'pause-buttons', panel);
    const resume = el('button', 'pause-action primary', buttons) as HTMLButtonElement;
    resume.type = 'button';
    resume.innerHTML = touch() ? 'Resume' : 'Resume <span>Esc</span>';
    resume.addEventListener('click', () => this.set('running'));
    const restart = el('button', 'pause-action', buttons) as HTMLButtonElement;
    restart.type = 'button';
    restart.innerHTML = touch() ? 'Restart climb' : 'Restart climb <span>R</span>';
    restart.addEventListener('click', () => this.hooks.onRestart());
    el('div', 'pause-help', panel).innerHTML = touch()
      ? '<b>Drag</b> for a gust of wind<br><b>Raise earth</b> or <b>Drop boulder</b>, then tap a spot<br>Keep Gary alive. He will not help.'
      : '<b>Left-drag</b> gust of wind<br><b>Right-click / Q</b> raise earth · <b>F / Space</b> drop boulder<br>' +
        '<b>R</b> restart · <b>P</b> pause · <b>M</b> mute';

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.set(this.state === 'menu' ? 'running' : 'menu');
      } else if (e.key.toLowerCase() === 'p') {
        this.set(this.state === 'running' ? 'paused' : 'running');
      }
    });
    // Don't let him die while you're not looking.
    const away = () => {
      if (this.state === 'running') this.set('menu');
    };
    document.addEventListener('visibilitychange', () => document.hidden && away());
    window.addEventListener('blur', away);
    if (touch()) {
      const portrait = matchMedia('(orientation: portrait)');
      portrait.addEventListener('change', () => portrait.matches && away());
      if (portrait.matches) queueMicrotask(away);
    }
    // Don't keep keyboard focus on our buttons, or Space (drop boulder) would also click them.
    for (const b of [this.button, this.pill, resume, restart]) b.addEventListener('click', () => b.blur());
    this.render();
  }

  get paused() {
    return this.state !== 'running';
  }

  /** Back to running, e.g. after a restart. */
  resume() {
    this.set('running');
  }

  private set(state: PauseState) {
    if (state === this.state) return;
    const was = this.paused;
    this.state = state;
    this.render();
    if (this.paused !== was) this.hooks.onChange(this.paused);
  }

  private render() {
    this.pill.classList.toggle('show', this.state === 'paused');
    this.menu.classList.toggle('show', this.state === 'menu');
    this.button.classList.toggle('active', this.paused);
    if (this.state === 'menu') {
      const sim = this.getSim();
      const s = Math.floor(sim.now / 1000);
      const shrines = sim.shrines.length;
      this.stats.textContent =
        `${Math.round(sim.altitude)} m up (best ${Math.round(sim.bestAlt)} m) · ${Math.floor(s / 60)}m ${s % 60}s · ` +
        `${sim.deaths} death${sim.deaths === 1 ? '' : 's'} · ${shrines} shrine${shrines === 1 ? '' : 's'}`;
    }
  }
}

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

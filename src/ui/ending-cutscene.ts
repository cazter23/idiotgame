import type { GarySkinId } from '../sim/citations';
import { chapters, EndingTimeline, endTime, musicEnd, type CutsceneCue } from '../ending-timeline';
import './ending-cutscene.css';

export interface EndingCutsceneData {
  skinId: GarySkinId;
  pennant?: number;
  mountainsCleared: number;
  totalMountains: number;
  totalShrines: number;
  totalDeaths: number;
  totalSaves: number;
}

interface EndingCutsceneHooks {
  canvas: HTMLCanvasElement;
  createFilm: (data: EndingCutsceneData, reduced: boolean) => {
    draw: (line: EndingTimeline) => void;
    dispose: () => void;
  };
  isReducedMotion: () => boolean;
  onMusic: (offset: number | null) => void;
  onStopMusic: () => void;
  onCue: (cue: CutsceneCue) => void;
}

const locations = ['Sunny Foothills', 'Mt. Blunder', 'Mt. Wipeout', 'Mt. Sizzle', 'Mt. Mirage', 'Mt. Audacity'];
const credits = [
  ['Starring', 'Gary'], ['Emotional support', 'The Nervous Sun'],
  ['Health & safety', 'Nobody'], ['Legal representation', 'Heaven HR'],
  ['Stunt double', 'Also Gary'], ['Guardian angel', 'You'],
];

function caption(line: EndingTimeline, data: EndingCutsceneData, reduced: boolean) {
  const t = line.time;
  const say = (text: string, style = '') => '<div class="ec-say ' + style + '">' + text + '</div>';
  if (t < 7) return t > 4.35 && t < 6.74 ? say('wow.') : '';
  if (t < 19) {
    const n = Math.floor((t - 7) / 2);
    return '<div class="ec-place"><small>FIELD NOTES &nbsp; / &nbsp; 0' + (n + 1) + '</small>' + locations[n] + '</div>';
  }
  if (t < 34) {
    if (line.waiting) return '<div class="ec-wind">Send a gentle breeze <kbd>Space</kbd></div>';
    if (t >= 24 && t < 26) return say('are you still there?', 'ec-ask');
    if (t >= 31.2 && t < 33.8) return say('thank u.', reduced ? 'ec-ask' : 'ec-close');
    if (t >= line.windAt + 0.54 && t < line.windAt + 2.05) return say('i knew it!!', t < 29 || reduced ? 'ec-ask' : 'ec-close');
    return '';
  }
  if (t < 43) {
    if (t < 35.85) return '<div class="ec-place"><small>UPSTAIRS</small>Heaven HR</div>';
    return `<section class="ec-file">
      <small>HEAVEN HR &nbsp; / &nbsp; CASE 006</small>
      <strong>Incident report</strong>
      <div>Mountains cleared <b>${data.mountainsCleared} / ${data.totalMountains}</b></div>
      <div>Gary deaths <b>${data.totalDeaths}</b></div>
      <div>Clutch saves <b>${data.totalSaves}</b></div>
      <div>Shrines built <b>${data.totalShrines}</b></div>
      ${t >= 39 ? '<em>PERMANENT TENURE</em>' : ''}
      ${t >= 41.2 ? '<em>RETIREMENT DENIED</em>' : ''}
    </section>`;
  }
  if (t < 51) {
    const pair = Math.floor((t - 43) / (8 / 3)) * 2;
    return '<div class="ec-cast">' + credits.slice(pair, pair + 2).map(([role,name]) =>
      '<small>' + role + '</small><strong>' + name + '</strong>').join('') + '</div>';
  }
  if (t < 53) return '<div class="ec-end">KEEP GARY ALIVE<small>Thanks for looking after him.</small></div>';
  if (t < 53.7) return '';
  if (t < 56) return say('?', 'ec-alert');
  if (t < 57.45) return say('! MOON!! HUG!!', 'ec-alert ec-danger');
  if (t < 59.5) return '';
  return '<div class="ec-file ec-next-case"><small>HEAVEN HR &nbsp; / &nbsp; CASE 007</small><strong>Mt. Lunacy</strong>384,400 km</div>';
}

/** Borrow the game's canvas while the simulation is suspended. Its renderer,
 * texture caches and original position in the UI survive replay and skips. */
export class EndingCutscene {
  private root?: HTMLElement;
  private film?: ReturnType<EndingCutsceneHooks['createFilm']>;
  private line = new EndingTimeline();
  private finish?: () => void;
  private restore?: () => void;
  private frame = 0;
  private last = 0;
  private data!: EndingCutsceneData;
  private text!: HTMLElement;
  private controls!: HTMLElement;
  private previous = '';
  private lastInput = 0;

  constructor(private parent: HTMLElement, private hooks: EndingCutsceneHooks) {}

  get isOpen() { return !!this.root; }
  get currentScene() { return this.line.chapter; }

  play(data: EndingCutsceneData, done: () => void, startScene = 0) {
    this.close(false);
    this.data = data;
    this.finish = done;
    const reduced = this.hooks.isReducedMotion();
    const root = this.root = document.createElement('div');
    root.className = 'ending-cutscene' + (reduced ? ' is-reduced' : '');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'One last miracle');
    root.tabIndex = -1;
    root.innerHTML = `<div class="ec-stage">
      <div class="ec-caption" aria-live="polite"></div>
      <div class="ec-veil"></div></div>
      <nav aria-label="Film controls">
        <button class="ec-skip-btn">Skip <kbd>Esc</kbd></button>
        <div class="ec-dots">${chapters.map(c => '<button class="ec-dot" aria-label="' + c.name + '"></button>').join('')}</div>
        <button class="ec-next-btn">Next ›</button>
      </nav>`;
    const stage = root.querySelector<HTMLElement>('.ec-stage')!;
    this.text = root.querySelector('.ec-caption')!;
    this.controls = root.querySelector('nav')!;
    this.film = this.hooks.createFilm(data, reduced);
    const canvas = this.hooks.canvas;
    const marker = document.createComment('game canvas');
    canvas.replaceWith(marker);
    stage.prepend(canvas);
    this.restore = () => marker.replaceWith(canvas);
    this.parent.appendChild(root);
    this.previous = '';
    this.lastInput = performance.now();
    root.focus({preventScroll: true});
    root.onpointermove = () => this.showControls();
    root.addEventListener('focusin', () => this.showControls());
    stage.onclick = () => {
      if (this.line.breeze()) this.hooks.onCue('breeze');
      else this.showControls();
    };
    root.querySelector<HTMLButtonElement>('.ec-skip-btn')!.onclick = () => this.skip();
    root.querySelector<HTMLButtonElement>('.ec-next-btn')!.onclick = () => this.advance();
    root.querySelectorAll<HTMLButtonElement>('.ec-dot').forEach((dot, i) => dot.onclick = () => this.goToScene(i));
    window.addEventListener('keydown', this.key, true);
    document.addEventListener('visibilitychange', this.visibility);
    this.goToScene(startScene);
    this.frame = requestAnimationFrame(this.update);
  }

  private showControls() {
    this.lastInput = performance.now();
    this.controls.classList.remove('ec-hide');
  }

  private key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Tab') {
      const buttons = Array.from(this.controls.querySelectorAll('button'));
      const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(idx + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      e.preventDefault();
      return;
    }
    if (!['Escape','Enter','ArrowLeft','ArrowRight',' '].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.key === 'Escape') this.skip();
    else if (e.key === 'ArrowLeft') this.goToScene(this.currentScene - 1);
    else if ((e.key === ' ' || e.key === 'Enter') && this.line.breeze()) this.hooks.onCue('breeze');
    else if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) e.target.click();
    else this.advance();
  };

  private visibility = () => {
    this.last = performance.now();
    this.hooks.onMusic(document.hidden || this.line.time >= musicEnd ? null : this.line.time);
  };

  goToScene(index: number) {
    if (!this.root) return;
    this.line.seek(index);
    this.showControls();
    this.paint();
    this.visibility();
  }

  advance() {
    if (this.currentScene === chapters.length - 1) this.skip();
    else this.goToScene(this.currentScene + 1);
  }

  private update = (now: number) => {
    if (!document.hidden) {
      const before = this.line.time;
      this.line.tick(Math.max(0, now - this.last) / 1000, this.hooks.onCue);
      this.last = now;
      if (this.line.time >= endTime) return this.skip();
      if (before < musicEnd && this.line.time >= musicEnd) this.hooks.onMusic(null);
      if (now - this.lastInput > 2600 && !this.controls.matches(':focus-within')) this.controls.classList.add('ec-hide');
      this.paint();
    }
    this.frame = requestAnimationFrame(this.update);
  };

  private paint() {
    const t = this.line.time;
    const html = caption(this.line, this.data, this.root!.classList.contains('is-reduced'));
    if (this.previous !== html) {
      this.text.innerHTML = this.previous = html;
    }
    this.root!.classList.toggle('ec-waiting', this.line.waiting);
    if (this.root!.dataset.chapter !== String(this.currentScene)) {
      this.root!.dataset.chapter = String(this.currentScene);
      this.controls.querySelectorAll('.ec-dot').forEach((dot, i) => dot.classList.toggle('is-active', i === this.currentScene));
      this.controls.querySelector('.ec-next-btn')!.textContent = this.currentScene === chapters.length - 1 ? 'Finish' : 'Next ›';
    }
    const veil = this.root!.querySelector<HTMLElement>('.ec-veil')!;
    veil.style.opacity = String(Math.max(0, 1 - t * 3, 1 - Math.abs(53 - t) * 2.3, (t - 61.5) * 2));
    this.film!.draw(this.line);
  }

  skip() { this.close(true); }
  destroy() { this.close(false); }

  private close(notify: boolean) {
    if (!this.root) return;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('keydown', this.key, true);
    document.removeEventListener('visibilitychange', this.visibility);
    this.restore?.();
    this.restore = undefined;
    this.film?.dispose();
    this.film = undefined;
    this.root.remove();
    this.root = undefined;
    this.hooks.onStopMusic();
    const done = this.finish;
    this.finish = undefined;
    if (notify) done?.();
  }
}

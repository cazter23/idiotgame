import type { GarySkinId } from '../sim/citations';
import { GARY_SKIN_META, type HatIconKind, type SkinSwatch } from '../sim/gary-skin-meta';
import type { GameMode } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import { loadoutMeta } from './power-meta';
import { formatSprintTime } from './run-records';
import './ending-cutscene.css';

export type CutsceneCue = 'shutter' | 'stamp' | 'chime' | 'sweat';

export interface EndingCutsceneData {
  skinId: GarySkinId;
  mountainsCleared: number;
  totalMountains: number;
  runShrines: number;
  totalShrines: number;
  runDeaths: number;
  totalDeaths: number;
  totalSaves: number;
  climbTimeMs: number;
  loadout: readonly PowerKind[];
  rankTitle: string;
  rankNumber: number;
  mode: GameMode;
  isPreview?: boolean;
}

export interface EndingCutsceneHooks {
  isReducedMotion: () => boolean;
  onStartMusic?: () => void;
  onStopMusic?: () => void;
  onCue?: (cue: CutsceneCue) => void;
}

interface SceneSpec {
  id: 'archive' | 'diploma' | 'credits' | 'stinger';
  label: string;
  durationMs: number;
}

const SCENES: readonly SceneSpec[] = [
  { id: 'archive', label: 'Case Archive', durationMs: 4800 },
  { id: 'diploma', label: 'Permanent Tenure', durationMs: 5000 },
  { id: 'credits', label: 'Credits', durationMs: 5500 },
  { id: 'stinger', label: 'Mt. Lunacy', durationMs: 5200 },
];

/**
 * Full-screen 4-scene animated storybook ending cutscene for Mt. Audacity.
 * Plays after the 3D Cinemascope Porch Finale (and via Replay Ending / ?ending).
 */
export class EndingCutscene {
  private root: HTMLElement | null = null;
  private stage: HTMLElement | null = null;
  private nextBtn: HTMLButtonElement | null = null;
  private dots: HTMLButtonElement[] = [];
  private activeData: EndingCutsceneData | null = null;
  private onFinish: (() => void) | null = null;
  private sceneIndex = 0;
  private timers: number[] = [];
  private keyListener: ((event: KeyboardEvent) => void) | null = null;
  private open = false;

  constructor(
    private readonly parent: HTMLElement,
    private readonly hooks: EndingCutsceneHooks,
  ) {}

  get isOpen(): boolean {
    return this.open;
  }

  get currentScene(): number {
    return this.sceneIndex;
  }

  play(data: EndingCutsceneData, onComplete: () => void, startScene = 0) {
    this.close(false);
    this.activeData = data;
    this.onFinish = onComplete;
    this.open = true;
    this.sceneIndex = Math.max(0, Math.min(SCENES.length - 1, Math.floor(startScene)));

    const reduced = this.hooks.isReducedMotion();
    const root = document.createElement('div');
    root.className = `ending-cutscene${reduced ? ' is-reduced' : ''}`;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Keep Gary Alive Ending Cutscene');

    const topBar = document.createElement('div');
    topBar.className = 'ec-topbar';
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'ec-skip-btn';
    skipBtn.innerHTML = 'Skip <kbd>Esc</kbd>';
    skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.skip();
    });
    topBar.appendChild(skipBtn);
    root.appendChild(topBar);

    const stage = document.createElement('div');
    stage.className = 'ec-stage';
    stage.addEventListener('click', () => {
      this.advance();
    });
    root.appendChild(stage);

    const footer = document.createElement('div');
    footer.className = 'ec-footer';

    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'ec-dots';
    dotsWrap.setAttribute('role', 'tablist');
    dotsWrap.setAttribute('aria-label', 'Ending scenes');
    this.dots = SCENES.map((scene, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'ec-dot';
      dot.setAttribute('aria-label', `Scene ${idx + 1}: ${scene.label}`);
      dot.innerHTML = '<span class="ec-dot-fill"></span>';
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        this.goToScene(idx);
      });
      dotsWrap.appendChild(dot);
      return dot;
    });
    footer.appendChild(dotsWrap);

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ec-next-btn';
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.advance();
    });
    footer.appendChild(nextBtn);
    root.appendChild(footer);

    this.root = root;
    this.stage = stage;
    this.nextBtn = nextBtn;
    this.parent.appendChild(root);

    this.keyListener = (event: KeyboardEvent) => {
      if (!this.open) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.skip();
        return;
      }
      if (event.code === 'Space' || event.key === 'Enter' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) this.advance();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat && this.sceneIndex > 0) this.goToScene(this.sceneIndex - 1);
      }
    };
    window.addEventListener('keydown', this.keyListener, true);

    this.hooks.onStartMusic?.();
    this.renderScene(this.sceneIndex);
  }

  /** Jump directly to a scene index (0..3) while open. */
  goToScene(index: number) {
    if (!this.open) return;
    const clamped = Math.max(0, Math.min(SCENES.length - 1, Math.floor(index)));
    this.sceneIndex = clamped;
    this.renderScene(clamped);
  }

  advance() {
    if (!this.open) return;
    if (this.sceneIndex < SCENES.length - 1) {
      this.sceneIndex += 1;
      this.renderScene(this.sceneIndex);
    } else {
      this.close(true);
    }
  }

  skip() {
    if (!this.open) return;
    this.close(true);
  }

  destroy() {
    this.close(false);
  }

  private clearTimers() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.length = 0;
  }

  private schedule(ms: number, fn: () => void) {
    const id = window.setTimeout(fn, ms);
    this.timers.push(id);
  }

  private close(notify: boolean) {
    this.clearTimers();
    if (this.keyListener) {
      window.removeEventListener('keydown', this.keyListener, true);
      this.keyListener = null;
    }
    const wasOpen = this.open;
    this.open = false;
    this.root?.remove();
    this.root = null;
    this.stage = null;
    this.nextBtn = null;
    this.dots = [];
    this.activeData = null;
    const done = this.onFinish;
    this.onFinish = null;
    if (wasOpen) {
      this.hooks.onStopMusic?.();
      if (notify) done?.();
    }
  }

  private renderScene(index: number) {
    if (!this.stage || !this.activeData || !this.root) return;
    this.clearTimers();
    const spec = SCENES[index];
    const reduced = this.hooks.isReducedMotion();
    this.root.dataset.scene = spec.id;
    this.root.style.setProperty('--ec-scene-ms', `${spec.durationMs}ms`);

    this.dots.forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx === index);
      dot.classList.toggle('is-done', idx < index);
      dot.setAttribute('aria-selected', String(idx === index));
      // Restart CSS progress animation on the active dot.
      const fill = dot.querySelector<HTMLElement>('.ec-dot-fill');
      if (fill && idx === index) {
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
      }
    });

    if (this.nextBtn) {
      const isLast = index === SCENES.length - 1;
      this.nextBtn.innerHTML = isLast ? 'Continue <kbd>Space</kbd>' : 'Next <kbd>Space</kbd>';
    }

    const data = this.activeData;
    const meta = GARY_SKIN_META[data.skinId] ?? GARY_SKIN_META.classic;
    if (spec.id === 'archive') {
      this.stage.innerHTML = buildArchiveSceneHtml(meta.hatIcon, meta.swatch);
      const shutterTimes = reduced ? [60] : [260, 1020, 1780, 2540];
      for (const delay of shutterTimes) {
        this.schedule(delay, () => this.hooks.onCue?.('shutter'));
      }
    } else if (spec.id === 'diploma') {
      this.stage.innerHTML = buildDiplomaSceneHtml(data);
      const stampDelay = reduced ? 120 : 1850;
      this.schedule(stampDelay, () => {
        this.stage?.querySelector('.ec-diploma-card')?.classList.add('is-stamped');
        this.hooks.onCue?.('stamp');
      });
    } else if (spec.id === 'credits') {
      this.stage.innerHTML = buildCreditsSceneHtml(meta.hatIcon, meta.swatch);
      this.schedule(reduced ? 80 : 320, () => this.hooks.onCue?.('chime'));
    } else {
      this.stage.innerHTML = buildStingerSceneHtml(meta.swatch);
      this.schedule(reduced ? 120 : 1650, () => {
        this.stage?.querySelector('.ec-stinger-scene')?.classList.add('is-sweating');
        this.hooks.onCue?.('sweat');
      });
    }

    this.schedule(spec.durationMs, () => {
      if (this.open && this.sceneIndex === index) this.advance();
    });
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatClimbDuration(ms: number, mode: GameMode, isPreview?: boolean): string {
  if (!Number.isFinite(ms) || ms <= 0) return isPreview ? 'On Record' : '0m 00s';
  if (mode === 'sprint') return formatSprintTime(ms);
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/** Cute miniature cartoon hat matching Gary's equipped skin. */
function garyHatSvg(hatIcon: HatIconKind, s: SkinSwatch, cx: number, cy: number, scale = 1): string {
  const tf = `translate(${cx} ${cy}) scale(${scale})`;
  switch (hatIcon) {
    case 'halo':
      return `<g transform="${tf}">
        <ellipse cx="0" cy="-14" rx="13" ry="4.5" fill="none" stroke="${s.hat}" stroke-width="4.2"/>
        <ellipse cx="0" cy="-14" rx="13" ry="4.5" fill="none" stroke="#151930" stroke-width="1.4"/>
      </g>`;
    case 'wizard':
      return `<g transform="${tf}">
        <ellipse cx="0" cy="-2" rx="16" ry="4.5" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
        <path d="M-11 -3 L2 -25 L11 -3 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.4" stroke-linejoin="round"/>
        <polygon points="1,-16 3,-11 -2,-13 4,-13 -1,-11" fill="${s.accent}"/>
      </g>`;
    case 'bucket':
    case 'pithHelmet':
      return `<g transform="${tf}">
        <ellipse cx="0" cy="-2" rx="16" ry="4" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
        <path d="M-11 -3 C-10 -15 10 -15 11 -3 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
        <rect x="-10" y="-6" width="20" height="3.2" fill="${s.accent}"/>
      </g>`;
    case 'hardHat':
    case 'crashHelmet':
    case 'stuntHelmet':
      return `<g transform="${tf}">
        <path d="M-13 -2 C-13 -16 13 -16 13 -2 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
        <rect x="-15" y="-4" width="30" height="4" rx="2" fill="${s.hat}" stroke="#151930" stroke-width="2.2"/>
        <path d="M-3 -14 L3 -14 L4 -3 L-4 -3 Z" fill="${s.accent}"/>
      </g>`;
    case 'tinfoil':
      return `<g transform="${tf}">
        <polygon points="-13,-2 -9,-15 0,-24 9,-15 13,-2" fill="${s.hat}" stroke="#151930" stroke-width="2.4" stroke-linejoin="round"/>
        <line x1="0" y1="-24" x2="0" y2="-30" stroke="#151930" stroke-width="2.2"/>
        <circle cx="0" cy="-31" r="2.6" fill="#ffdf6b" stroke="#151930" stroke-width="1.6"/>
      </g>`;
    case 'marmot':
      return `<g transform="${tf}">
        <circle cx="-10" cy="-11" r="4.8" fill="${s.hat}" stroke="#151930" stroke-width="2.2"/>
        <circle cx="10" cy="-11" r="4.8" fill="${s.hat}" stroke="#151930" stroke-width="2.2"/>
        <path d="M-13 -2 C-12 -14 12 -14 13 -2 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
      </g>`;
    case 'cloud':
      return `<g transform="${tf}">
        <path d="M-13 -2 C-16 -9 -9 -14 -4 -12 C-1 -18 8 -17 9 -11 C15 -11 16 -4 12 -2 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.3"/>
      </g>`;
    case 'goggles':
      return `<g transform="${tf}">
        <path d="M-12 -3 C-12 -15 12 -15 12 -3 Z" fill="${s.shirt}" stroke="#151930" stroke-width="2.4"/>
        <rect x="-12" y="-8" width="10" height="6" rx="2.5" fill="${s.hat}" stroke="#151930" stroke-width="2"/>
        <rect x="2" y="-8" width="10" height="6" rx="2.5" fill="${s.hat}" stroke="#151930" stroke-width="2"/>
      </g>`;
    case 'tikiHeadband':
      return `<g transform="${tf}">
        <rect x="-12" y="-8" width="24" height="6" rx="2" fill="${s.accent}" stroke="#151930" stroke-width="2.2"/>
        <path d="M-5 -8 L-9 -19 L-1 -12 L2 -22 L6 -12 L11 -18 L7 -8 Z" fill="#ff6d4d" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>
      </g>`;
    case 'veil':
      return `<g transform="${tf}">
        <ellipse cx="0" cy="-3" rx="16" ry="4" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
        <path d="M-11 -4 C-10 -15 10 -15 11 -4 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
      </g>`;
    case 'beanie':
    default:
      return `<g transform="${tf}">
        <circle cx="0" cy="-16" r="4.5" fill="#fff6df" stroke="#151930" stroke-width="2.2"/>
        <path d="M-13 -3 C-13 -16 13 -16 13 -3 Z" fill="${s.hat}" stroke="#151930" stroke-width="2.4"/>
        <rect x="-14" y="-5" width="28" height="5" rx="2.5" fill="${s.hat}" stroke="#151930" stroke-width="2.2"/>
      </g>`;
  }
}

function buildArchiveSceneHtml(hatIcon: HatIconKind, swatch: SkinSwatch): string {
  const polaroid1 = `<svg viewBox="0 0 220 155" aria-hidden="true">
    <defs>
      <linearGradient id="ec-p1-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#69c6ff"/><stop offset="100%" stop-color="#e3f7ff"/>
      </linearGradient>
    </defs>
    <rect width="220" height="155" fill="url(#ec-p1-sky)"/>
    <circle cx="182" cy="34" r="19" fill="#ffd24a" stroke="#151930" stroke-width="3"/>
    <circle cx="176" cy="32" r="2.2" fill="#151930"/><circle cx="188" cy="32" r="2.2" fill="#151930"/>
    <path d="M177 39 Q182 43 187 39" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-10 120 Q55 82 125 112 T230 105 L230 160 L-10 160 Z" fill="#6cc45b" stroke="#151930" stroke-width="3"/>
    <!-- Happy Grizzly Bear wearing Gary's hat! -->
    <g transform="translate(84 96)">
      <ellipse cx="0" cy="24" rx="34" ry="26" fill="#7c4b2b" stroke="#151930" stroke-width="3.2"/>
      <ellipse cx="0" cy="28" rx="19" ry="15" fill="#b47e52"/>
      <circle cx="-20" cy="-16" r="9" fill="#7c4b2b" stroke="#151930" stroke-width="3"/>
      <circle cx="20" cy="-16" r="9" fill="#7c4b2b" stroke="#151930" stroke-width="3"/>
      <circle cx="0" cy="-4" r="22" fill="#7c4b2b" stroke="#151930" stroke-width="3.2"/>
      <ellipse cx="0" cy="2" rx="11" ry="8" fill="#d9b28a" stroke="#151930" stroke-width="2"/>
      <ellipse cx="0" cy="-1" rx="4.5" ry="3.2" fill="#151930"/>
      <circle cx="-8" cy="-8" r="2.6" fill="#151930"/><circle cx="8" cy="-8" r="2.6" fill="#151930"/>
      <path d="M-5 5 Q0 10 5 5" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round"/>
      ${garyHatSvg(hatIcon, swatch, 0, -21, 1.15)}
    </g>
    <!-- Tiny excited Gary waving -->
    <g transform="translate(166 112)">
      <rect x="-8" y="2" width="16" height="17" rx="5" fill="${swatch.shirt}" stroke="#151930" stroke-width="2.5"/>
      <rect x="-7" y="16" width="14" height="9" rx="3" fill="${swatch.shorts}" stroke="#151930" stroke-width="2.2"/>
      <path d="M-8 6 L-18 -4 M8 6 L18 -5" stroke="#151930" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="0" cy="-9" r="10" fill="#ffd9b3" stroke="#151930" stroke-width="2.5"/>
      <circle cx="-3.5" cy="-10" r="1.7" fill="#151930"/><circle cx="3.5" cy="-10" r="1.7" fill="#151930"/>
      <path d="M-3 -5 Q0 -2 3 -5" fill="none" stroke="#151930" stroke-width="1.8" stroke-linecap="round"/>
    </g>
    <text x="152" y="84" font-family="Lilita, sans-serif" font-size="13" fill="#fff6df" stroke="#151930" stroke-width="3" paint-order="stroke">HUG!!</text>
  </svg>`;

  const polaroid2 = `<svg viewBox="0 0 220 155" aria-hidden="true">
    <defs>
      <linearGradient id="ec-p2-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffd57a"/><stop offset="100%" stop-color="#fff1c7"/>
      </linearGradient>
    </defs>
    <rect width="220" height="155" fill="url(#ec-p2-sky)"/>
    <polygon points="15,122 65,44 118,122" fill="#5e8762" stroke="#151930" stroke-width="3"/>
    <polygon points="118,122 164,56 212,122" fill="#4f7556" stroke="#151930" stroke-width="3"/>
    <rect x="0" y="114" width="220" height="45" fill="#82a85a" stroke="#151930" stroke-width="3"/>
    <!-- Tipped Honey Barrel -->
    <g transform="translate(64 106) rotate(-18)">
      <ellipse cx="26" cy="24" rx="28" ry="8" fill="#ffb81c" stroke="#151930" stroke-width="2.4"/>
      <rect x="-24" y="-18" width="48" height="36" rx="10" fill="#b96d34" stroke="#151930" stroke-width="3"/>
      <line x1="-12" y1="-18" x2="-12" y2="18" stroke="#443942" stroke-width="4"/>
      <line x1="12" y1="-18" x2="12" y2="18" stroke="#443942" stroke-width="4"/>
      <path d="M22 -11 Q34 -2 28 16 Q21 20 17 12 Z" fill="#ffc933" stroke="#151930" stroke-width="2.4"/>
    </g>
    <!-- Buzzing Bees -->
    <g transform="translate(96 58)">
      <ellipse cx="0" cy="0" rx="8" ry="6" fill="#ffd236" stroke="#151930" stroke-width="2.2"/>
      <line x1="-2" y1="-5" x2="-2" y2="5" stroke="#151930" stroke-width="2.4"/>
      <line x1="3" y1="-5" x2="3" y2="5" stroke="#151930" stroke-width="2.4"/>
      <ellipse cx="-2" cy="-7" rx="5" ry="3" fill="#ffffffcc" stroke="#151930" stroke-width="1.5"/>
    </g>
    <g transform="translate(124 44) scale(0.85)">
      <ellipse cx="0" cy="0" rx="8" ry="6" fill="#ffd236" stroke="#151930" stroke-width="2.2"/>
      <line x1="0" y1="-5" x2="0" y2="5" stroke="#151930" stroke-width="2.4"/>
      <ellipse cx="-2" cy="-7" rx="5" ry="3" fill="#ffffffcc" stroke="#151930" stroke-width="1.5"/>
    </g>
    <!-- Cheeky Mountain Goat -->
    <g transform="translate(160 98)">
      <rect x="-22" y="-8" width="38" height="24" rx="10" fill="#f5efe2" stroke="#151930" stroke-width="3"/>
      <line x1="-14" y1="15" x2="-16" y2="30" stroke="#151930" stroke-width="4" stroke-linecap="round"/>
      <line x1="8" y1="15" x2="11" y2="30" stroke="#151930" stroke-width="4" stroke-linecap="round"/>
      <circle cx="-24" cy="-14" r="12" fill="#f5efe2" stroke="#151930" stroke-width="3"/>
      <path d="M-28 -25 Q-34 -38 -19 -33" fill="none" stroke="#857463" stroke-width="4" stroke-linecap="round"/>
      <path d="M-20 -25 Q-22 -37 -10 -31" fill="none" stroke="#857463" stroke-width="4" stroke-linecap="round"/>
      <circle cx="-28" cy="-16" r="2.2" fill="#151930"/>
      <path d="M-32 -8 L-28 -3 L-24 -8" fill="#d9cfb8" stroke="#151930" stroke-width="2"/>
    </g>
  </svg>`;

  const polaroid3 = `<svg viewBox="0 0 220 155" aria-hidden="true">
    <defs>
      <linearGradient id="ec-p3-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#87c5f7"/><stop offset="100%" stop-color="#eef9ff"/>
      </linearGradient>
    </defs>
    <rect width="220" height="155" fill="url(#ec-p3-sky)"/>
    <!-- Ski-lift cable & dangling chair -->
    <line x1="-10" y1="36" x2="230" y2="14" stroke="#151930" stroke-width="2.5"/>
    <g transform="translate(72 28) rotate(11)">
      <line x1="0" y1="0" x2="0" y2="24" stroke="#151930" stroke-width="3"/>
      <path d="M-16 24 L16 24 L16 38 L-16 38 Z" fill="#d93f3b" stroke="#151930" stroke-width="2.6"/>
      <rect x="-12" y="29" width="24" height="5" fill="#ffd24a"/>
    </g>
    <!-- Snowy slope -->
    <path d="M-10 92 Q90 88 230 132 L230 160 L-10 160 Z" fill="#ffffff" stroke="#151930" stroke-width="3"/>
    <!-- Giant rolling Snowman Avalanche -->
    <g transform="translate(148 96)">
      <circle cx="0" cy="8" r="34" fill="#f2f9ff" stroke="#151930" stroke-width="3.2"/>
      <circle cx="-18" cy="-20" r="18" fill="#ffffff" stroke="#151930" stroke-width="3"/>
      <polygon points="-24,-22 -40,-18 -24,-15" fill="#ff7b29" stroke="#151930" stroke-width="2"/>
      <circle cx="-22" cy="-26" r="2.2" fill="#151930"/><circle cx="-13" cy="-24" r="2.2" fill="#151930"/>
      <path d="M-24 -12 Q-17 -7 -10 -12" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="6" cy="4" r="3" fill="#151930"/><circle cx="14" cy="14" r="3" fill="#151930"/>
      <!-- Flying ski stuck in snowball -->
      <line x1="16" y1="-22" x2="46" y2="-36" stroke="#ff5c4d" stroke-width="5" stroke-linecap="round"/>
      <line x1="16" y1="-22" x2="46" y2="-36" stroke="#151930" stroke-width="2" stroke-linecap="round"/>
    </g>
    <!-- Snow puffs -->
    <circle cx="96" cy="116" r="10" fill="#ffffff" stroke="#151930" stroke-width="2.4"/>
    <circle cx="80" cy="122" r="7" fill="#ffffff" stroke="#151930" stroke-width="2.2"/>
    <circle cx="44" cy="64" r="3" fill="#ffffff"/><circle cx="182" cy="44" r="3" fill="#ffffff"/>
  </svg>`;

  const polaroid4 = `<svg viewBox="0 0 220 155" aria-hidden="true">
    <!-- Split Volcano & Mirage Postcard -->
    <rect x="0" y="0" width="110" height="155" fill="#3a2138"/>
    <rect x="110" y="0" width="110" height="155" fill="#f6c477"/>
    <!-- Left: Mt. Sizzle Volcano + Lava Geyser -->
    <polygon points="8,155 54,68 106,155" fill="#523747" stroke="#151930" stroke-width="3"/>
    <path d="M44 74 Q54 34 65 74 Z" fill="#ff6b2b" stroke="#151930" stroke-width="2.4"/>
    <circle cx="42" cy="42" r="6" fill="#ffbe3b" stroke="#151930" stroke-width="2"/>
    <circle cx="68" cy="36" r="5" fill="#ff5e2b" stroke="#151930" stroke-width="2"/>
    <rect x="0" y="132" width="110" height="23" fill="#ff5a1f" stroke="#151930" stroke-width="2.5"/>
    <!-- Right: Mt. Mirage Pyramid + Sunbeam Mirror -->
    <polygon points="122,138 172,54 220,138" fill="#e09c44" stroke="#151930" stroke-width="3"/>
    <polygon points="172,54 220,138 192,138" fill="#bf7a2d"/>
    <line x1="126" y1="22" x2="172" y2="54" stroke="#fff29a" stroke-width="7" stroke-linecap="round" opacity="0.88"/>
    <line x1="172" y1="54" x2="132" y2="122" stroke="#ffe169" stroke-width="6" stroke-linecap="round" opacity="0.92"/>
    <circle cx="126" cy="22" r="11" fill="#ffd94a" stroke="#151930" stroke-width="2.4"/>
    <rect x="110" y="132" width="110" height="23" fill="#e8b25d" stroke="#151930" stroke-width="2.5"/>
    <!-- Center divider -->
    <line x1="110" y1="0" x2="110" y2="155" stroke="#151930" stroke-width="3.5" stroke-dasharray="6 4"/>
    <!-- Tiny marshmallow stick crossing the divider -->
    <line x1="68" y1="114" x2="130" y2="100" stroke="#151930" stroke-width="3" stroke-linecap="round"/>
    <rect x="125" y="92" width="12" height="12" rx="3" fill="#fffdf7" stroke="#151930" stroke-width="2.2"/>
  </svg>`;

  const cards = [
    { svg: polaroid1, label: 'CASE #001 · SUNNY FOOTHILLS', tilt: '-3.4deg', pin: '#e0473c' },
    { svg: polaroid2, label: 'CASE #002 · MT. BLUNDER', tilt: '2.8deg', pin: '#ffc532' },
    { svg: polaroid3, label: 'CASE #003 · MT. WIPEOUT', tilt: '-2.2deg', pin: '#4ec9f5' },
    { svg: polaroid4, label: 'CASE #004–005 · SIZZLE & MIRAGE', tilt: '3.2deg', pin: '#ff7b3b' },
  ];

  return `
    <div class="ec-scene ec-archive-scene">
      <div class="ec-banner">
        <span class="ec-banner-eyebrow">HEAVEN HR CASE ARCHIVE</span>
        <h2 class="ec-banner-title">GREATEST HITS</h2>
      </div>
      <div class="ec-polaroid-grid">
        ${cards
          .map(
            (card, i) => `
          <figure class="ec-polaroid ec-p-${i}" style="--ec-tilt:${card.tilt}; --ec-delay:${220 + i * 760}ms">
            <span class="ec-pin" style="background:${card.pin}" aria-hidden="true"></span>
            <div class="ec-polaroid-frame">
              ${card.svg}
              <span class="ec-shutter-flash" aria-hidden="true"></span>
            </div>
            <figcaption class="ec-polaroid-cap">${card.label}</figcaption>
          </figure>
        `,
          )
          .join('')}
      </div>
      <p class="ec-caption ec-archive-caption">“6 mountains climbed. 0 lessons learned.”</p>
    </div>
  `;
}

function buildDiplomaSceneHtml(data: EndingCutsceneData): string {
  const powers = loadoutMeta(data.loadout);
  const loadoutChips = powers
    .map((meta) => `<span class="ec-power-chip">${meta.icon()}<span>${escapeHtml(meta.label)}</span></span>`)
    .join('');
  const clearedText = `${Math.max(1, data.mountainsCleared)} / ${data.totalMountains}`;
  const shrinesText = `${data.runShrines} climb · ${data.totalShrines} total`;
  const incidentsText = `${data.runDeaths} deaths · ${data.totalSaves} saves`;
  const timeText = formatClimbDuration(data.climbTimeMs, data.mode, data.isPreview);

  return `
    <div class="ec-scene ec-diploma-scene">
      <div class="ec-sunburst" aria-hidden="true"></div>
      <article class="ec-diploma-card">
        <div class="ec-diploma-inner">
          <div class="ec-diploma-crest" aria-hidden="true">
            <svg viewBox="0 0 120 42">
              <path d="M12 24 Q26 10 44 20 Q30 28 16 32 Z" fill="#ffd24a" stroke="#151930" stroke-width="2.6" stroke-linejoin="round"/>
              <path d="M108 24 Q94 10 76 20 Q90 28 104 32 Z" fill="#ffd24a" stroke="#151930" stroke-width="2.6" stroke-linejoin="round"/>
              <ellipse cx="60" cy="20" rx="18" ry="7.5" fill="none" stroke="#ffc532" stroke-width="5.5"/>
              <ellipse cx="60" cy="20" rx="18" ry="7.5" fill="none" stroke="#151930" stroke-width="2"/>
            </svg>
          </div>
          <div class="ec-diploma-eyebrow">HEAVEN HUMAN RESOURCES · EXECUTIVE DECREE</div>
          <h2 class="ec-diploma-title">CERTIFICATE OF DIVINE SUPERVISION</h2>
          <p class="ec-diploma-recipient">
            Conferred upon <strong>YOU — ${escapeHtml(data.rankTitle.toUpperCase())}</strong>
            <span class="ec-rank-pill">RANK ${data.rankNumber}</span>
          </p>
          <div class="ec-diploma-stats">
            <div class="ec-stat">
              <span class="ec-stat-k">Mountains Cleared</span>
              <b class="ec-stat-v">${escapeHtml(clearedText)}</b>
            </div>
            <div class="ec-stat">
              <span class="ec-stat-k">Shrines Built</span>
              <b class="ec-stat-v">${escapeHtml(shrinesText)}</b>
            </div>
            <div class="ec-stat">
              <span class="ec-stat-k">Gary's Record</span>
              <b class="ec-stat-v">${escapeHtml(incidentsText)}</b>
            </div>
            <div class="ec-stat">
              <span class="ec-stat-k">Summit Time</span>
              <b class="ec-stat-v">${escapeHtml(timeText)}</b>
            </div>
          </div>
          <div class="ec-diploma-lower">
            <div class="ec-diploma-meta">
              <div class="ec-diploma-loadout">
                <span class="ec-stat-k">Certified Loadout</span>
                <div class="ec-power-row">${loadoutChips}</div>
              </div>
              <div class="ec-diploma-sig">
                <span>Signed: Heaven HR Compliance</span>
                <span>Case #006 · Mt. Audacity Closed</span>
              </div>
            </div>
            <div class="ec-stamp-slot">
              <div class="ec-tenure-stamp" aria-label="Permanent Tenure Seal">
                <div class="ec-stamp-ring">
                  <span class="ec-stamp-stars">★ ★ ★</span>
                  <strong>PERMANENT</strong>
                  <strong>TENURE</strong>
                  <span class="ec-stamp-sub">APPROVED</span>
                </div>
                <span class="ec-float-star s1" aria-hidden="true">✦</span>
                <span class="ec-float-star s2" aria-hidden="true">★</span>
                <span class="ec-float-star s3" aria-hidden="true">✦</span>
                <span class="ec-float-star s4" aria-hidden="true">★</span>
                <span class="ec-float-star s5" aria-hidden="true">✦</span>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>
  `;
}

function buildCreditsSceneHtml(hatIcon: HatIconKind, swatch: SkinSwatch): string {
  const starPoints = [
    [9, 14, 1], [21, 26, 0.7], [34, 10, 0.9], [48, 22, 0.65], [63, 12, 1.1],
    [78, 18, 0.8], [91, 12, 1], [14, 44, 0.7], [84, 38, 0.85], [27, 56, 0.6], [73, 52, 0.75],
  ];
  const starsHtml = starPoints
    .map(
      ([x, y, s], i) =>
        `<span class="ec-twinkle" style="left:${x}%;top:${y}%;--s:${s};--d:${(i % 5) * 0.45}s" aria-hidden="true">✦</span>`,
    )
    .join('');

  return `
    <div class="ec-scene ec-credits-scene">
      <div class="ec-starfield">${starsHtml}</div>
      <header class="ec-credits-head">
        <span class="ec-credits-kicker">HEAVEN HR PRESENTS</span>
        <h2 class="ec-credits-title">KEEP GARY ALIVE · CREDITS</h2>
      </header>
      <div class="ec-credits-roll">
        <div class="ec-credit-row" style="--ci:0"><span>Starring</span><b>Gary</b></div>
        <div class="ec-credit-row" style="--ci:1"><span>Special Guest</span><b>The Nervous Sun</b></div>
        <div class="ec-credit-row" style="--ci:2"><span>Compliance</span><b>The Heaven HR Auditor</b></div>
        <div class="ec-credit-row" style="--ci:3"><span>Field Consultants</span><b>Helpful Marmots</b></div>
        <div class="ec-credit-row is-you" style="--ci:4"><span>Executive Producer</span><b>You — Senior Junior God</b></div>
        <p class="ec-credits-thanks">“Thanks for keeping Gary alive (mostly).”</p>
      </div>
      <div class="ec-credits-stage" aria-hidden="true">
        <svg viewBox="0 0 640 130" preserveAspectRatio="xMidYMax meet">
          <path d="M0 130 L0 94 Q130 68 260 92 T520 86 L640 96 L640 130 Z" fill="#1b2144" stroke="#151930" stroke-width="3"/>
          <!-- Cheering Mini Sun -->
          <g class="ec-cheer-sun" transform="translate(362 72)">
            <circle cx="0" cy="0" r="22" fill="#ffd24a" stroke="#151930" stroke-width="3"/>
            <circle cx="-7" cy="-3" r="2.4" fill="#151930"/><circle cx="7" cy="-3" r="2.4" fill="#151930"/>
            <circle cx="-11" cy="3" r="3.2" fill="#ff8f82" opacity="0.75"/><circle cx="11" cy="3" r="3.2" fill="#ff8f82" opacity="0.75"/>
            <path d="M-6 5 Q0 11 6 5" fill="none" stroke="#151930" stroke-width="2.4" stroke-linecap="round"/>
          </g>
          <!-- Cheering Tiny Gary wearing active skin -->
          <g class="ec-cheer-gary" transform="translate(278 86)">
            <line x1="-6" y1="20" x2="-10" y2="34" stroke="#151930" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="6" y1="20" x2="10" y2="34" stroke="#151930" stroke-width="4.5" stroke-linecap="round"/>
            <rect x="-11" y="0" width="22" height="22" rx="6" fill="${swatch.shirt}" stroke="#151930" stroke-width="2.8"/>
            <rect x="-10" y="16" width="20" height="9" rx="3" fill="${swatch.shorts}" stroke="#151930" stroke-width="2.4"/>
            <path d="M-11 5 L-24 -12 M11 5 L24 -12" stroke="#151930" stroke-width="4.5" stroke-linecap="round"/>
            <circle cx="0" cy="-12" r="13" fill="#ffd9b3" stroke="#151930" stroke-width="2.8"/>
            <circle cx="-4.5" cy="-13" r="2" fill="#151930"/><circle cx="4.5" cy="-13" r="2" fill="#151930"/>
            <path d="M-4.5 -7 Q0 -2 4.5 -7" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round"/>
            ${garyHatSvg(hatIcon, swatch, 0, -23, 0.95)}
          </g>
          <!-- Floating cheering stars -->
          <text class="ec-cheer-star" x="220" y="54" font-size="22" fill="#ffd859">★</text>
          <text class="ec-cheer-star d2" x="415" y="48" font-size="20" fill="#ffe68c">✦</text>
          <text class="ec-cheer-star d3" x="320" y="34" font-size="18" fill="#ffd859">★</text>
        </svg>
      </div>
    </div>
  `;
}

function buildStingerSceneHtml(swatch: SkinSwatch): string {
  return `
    <div class="ec-scene ec-stinger-scene">
      <svg class="ec-stinger-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="ec-night" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#070a1b"/>
            <stop offset="56%" stop-color="#141c44"/>
            <stop offset="100%" stop-color="#2b3166"/>
          </linearGradient>
          <radialGradient id="ec-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fff8d6" stop-opacity="0.55"/>
            <stop offset="45%" stop-color="#c9e2ff" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#92b6ff" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="960" height="540" fill="url(#ec-night)"/>
        <!-- Twinkling night stars -->
        <g fill="#fff6d4" opacity="0.88">
          <circle cx="96" cy="78" r="2.2"/><circle cx="182" cy="126" r="1.7"/><circle cx="274" cy="64" r="2.6"/>
          <circle cx="380" cy="108" r="1.8"/><circle cx="492" cy="58" r="2.2"/><circle cx="592" cy="132" r="1.6"/>
          <circle cx="888" cy="72" r="2.4"/><circle cx="136" cy="216" r="1.6"/><circle cx="448" cy="186" r="2"/>
          <path d="M312 146 L315 154 L323 157 L315 160 L312 168 L309 160 L301 157 L309 154 Z" fill="#ffe996"/>
          <path d="M622 72 L624 78 L630 80 L624 82 L622 88 L620 82 L614 80 L620 78 Z" fill="#d9eeff"/>
        </g>

        <!-- Sculpted Crescent Moon peeking from behind a tiny cloud (upper right) -->
        <g class="ec-moon-group" transform="translate(756 146)">
          <circle cx="0" cy="0" r="118" fill="url(#ec-moon-glow)"/>
          <!-- Tapered sculpted crescent -->
          <path d="M18 -72 A72 72 0 1 0 56 58 A55 55 0 1 1 18 -72 Z" fill="#fff1b8" stroke="#151930" stroke-width="4.5" stroke-linejoin="round"/>
          <!-- Subtle crater dimples -->
          <circle cx="-36" cy="-16" r="8" fill="#ecd68d" opacity="0.65"/>
          <circle cx="-24" cy="36" r="6" fill="#ecd68d" opacity="0.6"/>
          <!-- Nervous cartoon eyes looking down-left toward Gary -->
          <ellipse cx="-26" cy="2" rx="7.5" ry="9" fill="#ffffff" stroke="#151930" stroke-width="2.6"/>
          <ellipse cx="-8" cy="7" rx="7.5" ry="9" fill="#ffffff" stroke="#151930" stroke-width="2.6"/>
          <circle cx="-29" cy="5" r="3.4" fill="#151930"/>
          <circle cx="-11" cy="10" r="3.4" fill="#151930"/>
          <!-- Worried eyebrows + tiny nervous mouth -->
          <path d="M-36 -9 Q-28 -14 -20 -9" fill="none" stroke="#151930" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M-16 -4 Q-8 -9 0 -3" fill="none" stroke="#151930" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M-24 23 Q-17 19 -10 24" fill="none" stroke="#151930" stroke-width="2.6" stroke-linecap="round"/>
          <!-- Giant Glossy Nervous Sweat Drop -->
          <g class="ec-sweat-drop" transform="translate(12 -18)">
            <path d="M0 -18 C7 -4 14 4 14 14 A14 14 0 1 1 -14 14 C-14 4 -7 -4 0 -18 Z" fill="#63e5ff" stroke="#151930" stroke-width="3"/>
            <ellipse cx="-4" cy="10" rx="3.2" ry="6" fill="#ffffff" opacity="0.82" transform="rotate(-14 -4 10)"/>
          </g>
          <!-- Tiny puffy cloud moon is peeking over -->
          <path d="M-96 62 C-102 44 -82 32 -66 40 C-56 24 -28 24 -20 40 C-4 34 14 48 6 64 Z" fill="#dbe8ff" stroke="#151930" stroke-width="3.6" stroke-linejoin="round"/>
        </g>

        <!-- Distant twilight mountain peaks -->
        <path d="M0 430 L120 318 L242 406 L378 302 L512 414 L670 328 L822 418 L960 354 L960 540 L0 540 Z" fill="#141a3a"/>
        <!-- Foreground ridge trail -->
        <path d="M0 448 Q240 412 480 434 T960 406 L960 540 L0 540 Z" fill="#0b0f26" stroke="#2c3872" stroke-width="3"/>

        <!-- Rustic Wooden Trailhead Sign: MT. LUNACY · 384,400 km -->
        <g transform="translate(558 320)">
          <rect x="-8" y="20" width="16" height="118" rx="3" fill="#5c3b28" stroke="#151930" stroke-width="3.5"/>
          <g transform="rotate(-3)">
            <path d="M-112 -18 L108 -18 L130 22 L108 62 L-112 62 Z" fill="#d9a566" stroke="#151930" stroke-width="4" stroke-linejoin="round"/>
            <line x1="-98" y1="0" x2="94" y2="0" stroke="#b37b3d" stroke-width="2" opacity="0.5"/>
            <line x1="-94" y1="46" x2="96" y2="46" stroke="#b37b3d" stroke-width="2" opacity="0.5"/>
            <text x="-4" y="18" text-anchor="middle" font-family="Lilita, sans-serif" font-size="30" fill="#151930" letter-spacing="1.2">MT. LUNACY</text>
            <text x="-4" y="47" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="18" fill="#5b2c12" letter-spacing="0.8">384,400 km</text>
          </g>
        </g>

        <!-- Gary marching enthusiastically in a cardboard space helmet carrying a wooden stepladder! -->
        <g class="ec-stinger-gary" transform="translate(316 376)">
          <!-- Legs striding -->
          <line x1="-10" y1="24" x2="-26" y2="62" stroke="#151930" stroke-width="9" stroke-linecap="round"/>
          <line x1="10" y1="24" x2="24" y2="60" stroke="#151930" stroke-width="9" stroke-linecap="round"/>
          <!-- Little hiking boots -->
          <ellipse cx="-27" cy="64" rx="11" ry="6" fill="#6b3e26" stroke="#151930" stroke-width="3"/>
          <ellipse cx="27" cy="62" rx="11" ry="6" fill="#6b3e26" stroke="#151930" stroke-width="3"/>
          <!-- Equipped Shirt & Shorts with subtle moonlit rim -->
          <rect x="-20" y="-14" width="40" height="36" rx="11" fill="${swatch.shirt}" stroke="#151930" stroke-width="3.6"/>
          <rect x="-18" y="14" width="36" height="16" rx="5" fill="${swatch.shorts}" stroke="#151930" stroke-width="3.2"/>
          <!-- Wooden Stepladder slung proudly over his shoulder -->
          <g transform="translate(4 -20) rotate(-19)">
            <rect x="-78" y="-13" width="158" height="8" rx="3" fill="#c9894b" stroke="#151930" stroke-width="3"/>
            <rect x="-78" y="7" width="158" height="8" rx="3" fill="#b3743b" stroke="#151930" stroke-width="3"/>
            <line x1="-56" y1="-9" x2="-56" y2="11" stroke="#151930" stroke-width="5"/>
            <line x1="-28" y1="-9" x2="-28" y2="11" stroke="#151930" stroke-width="5"/>
            <line x1="0" y1="-9" x2="0" y2="11" stroke="#151930" stroke-width="5"/>
            <line x1="28" y1="-9" x2="28" y2="11" stroke="#151930" stroke-width="5"/>
            <line x1="56" y1="-9" x2="56" y2="11" stroke="#151930" stroke-width="5"/>
          </g>
          <!-- Arm holding ladder -->
          <path d="M16 -2 L28 -18" stroke="#151930" stroke-width="8" stroke-linecap="round"/>
          <!-- Taped-together Cardboard Box Space Helmet -->
          <g transform="translate(0 -44)">
            <!-- Crooked coat-hanger antenna -->
            <path d="M6 -24 L12 -46 L20 -40" fill="none" stroke="#c8d4e6" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="21" cy="-40" r="4" fill="#ff5a4d" stroke="#151930" stroke-width="2"/>
            <!-- Cardboard box -->
            <rect x="-28" y="-26" width="56" height="50" rx="5" fill="#d4a068" stroke="#151930" stroke-width="3.8"/>
            <!-- Cut-out visor window showing Gary's eager face -->
            <rect x="-15" y="-14" width="34" height="24" rx="5" fill="#9ee5ff" stroke="#151930" stroke-width="2.8"/>
            <rect x="-12" y="-10" width="28" height="18" rx="4" fill="#ffd9b3"/>
            <circle cx="-1" cy="-2" r="2.6" fill="#151930"/>
            <circle cx="10" cy="-2" r="2.6" fill="#151930"/>
            <path d="M1 4 Q5 8 9 4" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round"/>
            <!-- Visor shine -->
            <line x1="-11" y1="-9" x2="-4" y2="-2" stroke="#ffffff" stroke-width="2.5" opacity="0.7" stroke-linecap="round"/>
            <!-- Silver Duct-Tape Strips holding the helmet together -->
            <rect x="-31" y="-22" width="18" height="8" rx="1.5" fill="#cbd5e1" stroke="#151930" stroke-width="2" transform="rotate(-24 -22 -18)"/>
            <rect x="13" y="13" width="19" height="8" rx="1.5" fill="#cbd5e1" stroke="#151930" stroke-width="2" transform="rotate(14 22 17)"/>
            <text x="-21" y="19" font-family="Nunito, sans-serif" font-weight="900" font-size="8" fill="#523318">NASA?</text>
          </g>
        </g>
      </svg>
      <p class="ec-caption ec-stinger-caption">“to be continued… probably.”</p>
    </div>
  `;
}

import type { SpotPowerKind } from '../sim/powers';
import { POWER_CEREMONY_META } from './promotion-art';

export interface PowerDemoHandle {
  readonly element: HTMLElement;
  setActive(active: boolean): void;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

const LOOP_MS = 4600;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
}

/**
 * Reusable stylized SVG Gary matching src/render/gary-model.ts and gary-skin-meta.ts:
 * red beanie (#e0473c), goldenrod shirt (#f2b134), blue shorts (#3b6bb5), chunky #151930 outline.
 */
function demoGaryMarkup(idPrefix: string): string {
  return `<g class="${idPrefix}-gary" transform="translate(46 108)">
    <g class="${idPrefix}-gary-body">
      <!-- Legs -->
      <line class="${idPrefix}-leg-l" x1="-5" y1="0" x2="-7" y2="14" stroke="#151930" stroke-width="5.5" stroke-linecap="round"/>
      <line class="${idPrefix}-leg-r" x1="5" y1="0" x2="7" y2="14" stroke="#151930" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M-11 14H-3M3 14H11" stroke="#6b3e26" stroke-width="4.5" stroke-linecap="round"/>
      <!-- Blue shorts -->
      <rect x="-10" y="-7" width="20" height="10" rx="4" fill="#3b6bb5" stroke="#151930" stroke-width="2.4"/>
      <!-- Goldenrod shirt -->
      <rect x="-11" y="-23" width="22" height="18" rx="6" fill="#f2b134" stroke="#151930" stroke-width="2.4"/>
      <!-- Arms -->
      <line class="${idPrefix}-arm-l" x1="-10" y1="-19" x2="-19" y2="-10" stroke="#ffd1a6" stroke-width="5" stroke-linecap="round"/>
      <line class="${idPrefix}-arm-l-out" x1="-10" y1="-19" x2="-19" y2="-10" stroke="#151930" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      <line class="${idPrefix}-arm-r" x1="10" y1="-19" x2="19" y2="-10" stroke="#ffd1a6" stroke-width="5" stroke-linecap="round"/>
      <line class="${idPrefix}-arm-r-out" x1="10" y1="-19" x2="19" y2="-10" stroke="#151930" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      <!-- Head -->
      <circle cx="0" cy="-35" r="13.5" fill="#ffd1a6" stroke="#151930" stroke-width="2.6"/>
      <!-- Dumb wide eyes -->
      <circle cx="-4" cy="-35" r="3.4" fill="#ffffff" stroke="#151930" stroke-width="1.6"/>
      <circle cx="5.5" cy="-35.5" r="4.1" fill="#ffffff" stroke="#151930" stroke-width="1.6"/>
      <circle class="${idPrefix}-pupil-l" cx="-3.1" cy="-35" r="1.5" fill="#151930"/>
      <circle class="${idPrefix}-pupil-r" cx="6.4" cy="-35.5" r="1.7" fill="#151930"/>
      <!-- Mouth (swapped between happy and panic) -->
      <path class="${idPrefix}-mouth-calm" d="M-2 -27Q3 -24 7 -28" fill="none" stroke="#3b2224" stroke-width="2.1" stroke-linecap="round"/>
      <ellipse class="${idPrefix}-mouth-panic" cx="2" cy="-26.5" rx="4" ry="4.5" fill="#3b2224" opacity="0"/>
      <!-- Red Beanie -->
      <path d="M-13.5 -39C-13 -52 13 -52 13.5 -39Z" fill="#e0473c" stroke="#151930" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="-15" y="-42" width="30" height="6" rx="3" fill="#ff6a52" stroke="#151930" stroke-width="2.2"/>
      <circle cx="0" cy="-51" r="4" fill="#fff2d4" stroke="#151930" stroke-width="2.2"/>
    </g>
    <!-- Speech / Alert pill -->
    <g class="${idPrefix}-alert" opacity="0" transform="translate(0 -66)">
      <rect x="-16" y="-12" width="32" height="20" rx="10" fill="#fffdf6" stroke="#151930" stroke-width="2.2"/>
      <text class="${idPrefix}-alert-text" x="0" y="2.5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="13" fill="#d6362b">!</text>
    </g>
    <g class="${idPrefix}-quip" opacity="0" transform="translate(0 -72)">
      <rect x="-66" y="-14" width="132" height="24" rx="12" fill="#fffdf6" stroke="#151930" stroke-width="2.2"/>
      <path d="M-4 10L0 17L5 10Z" fill="#fffdf6" stroke="#151930" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M-3 9H4" stroke="#fffdf6" stroke-width="2.6"/>
      <text class="${idPrefix}-quip-text" x="0" y="2" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="10.2" fill="#151930"></text>
    </g>
  </g>`;
}

function reticleMarkup(cls: string): string {
  return `<g class="${cls}" opacity="0">
    <circle cx="0" cy="0" r="22" fill="none" stroke="#ffe066" stroke-width="2.6" stroke-dasharray="6 4"/>
    <circle cx="0" cy="0" r="8" fill="#ffe066" fill-opacity=".3" stroke="#151930" stroke-width="1.8"/>
    <path d="M-16 0H-10M10 0H16M0 -16V-10M0 10V16" stroke="#fffdf0" stroke-width="2.2" stroke-linecap="round"/>
  </g>`;
}

function setGaryPose(
  root: Element,
  prefix: string,
  opts: {
    x: number;
    y: number;
    rot?: number;
    walkPhase?: number;
    panic?: boolean;
    cheer?: boolean;
    alert?: string | null;
    quip?: string | null;
    lookBack?: boolean;
  },
) {
  const gary = root.querySelector(`.${prefix}-gary`);
  const body = root.querySelector(`.${prefix}-gary-body`);
  if (!gary || !body) return;
  const flip = opts.lookBack ? ' scale(-1 1)' : '';
  gary.setAttribute('transform', `translate(${opts.x.toFixed(1)} ${opts.y.toFixed(1)})`);
  body.setAttribute('transform', `rotate(${(opts.rot ?? 0).toFixed(1)})${flip}`);

  const legL = root.querySelector(`.${prefix}-leg-l`);
  const legR = root.querySelector(`.${prefix}-leg-r`);
  const armL = root.querySelector(`.${prefix}-arm-l`);
  const armLOut = root.querySelector(`.${prefix}-arm-l-out`);
  const armR = root.querySelector(`.${prefix}-arm-r`);
  const armROut = root.querySelector(`.${prefix}-arm-r-out`);

  const w = Math.sin(opts.walkPhase ?? 0) * 6;
  legL?.setAttribute('x2', (-5 + w).toFixed(1));
  legR?.setAttribute('x2', (5 - w).toFixed(1));

  let ax1 = -18, ay1 = -10, ax2 = 18, ay2 = -10;
  if (opts.cheer) {
    ax1 = -19; ay1 = -34; ax2 = 19; ay2 = -34;
  } else if (opts.panic) {
    ax1 = -22; ay1 = -28 + w * 0.9; ax2 = 22; ay2 = -28 - w * 0.9;
  } else {
    ax1 = -17 - w * 0.45; ay1 = -9; ax2 = 17 + w * 0.45; ay2 = -9;
  }
  armL?.setAttribute('x2', ax1.toFixed(1));
  armL?.setAttribute('y2', ay1.toFixed(1));
  armLOut?.setAttribute('x2', ax1.toFixed(1));
  armLOut?.setAttribute('y2', ay1.toFixed(1));
  armR?.setAttribute('x2', ax2.toFixed(1));
  armR?.setAttribute('y2', ay2.toFixed(1));
  armROut?.setAttribute('x2', ax2.toFixed(1));
  armROut?.setAttribute('y2', ay2.toFixed(1));

  root.querySelector(`.${prefix}-mouth-calm`)?.setAttribute('opacity', opts.panic ? '0' : '1');
  root.querySelector(`.${prefix}-mouth-panic`)?.setAttribute('opacity', opts.panic ? '1' : '0');

  const alertEl = root.querySelector(`.${prefix}-alert`);
  const alertTxt = root.querySelector(`.${prefix}-alert-text`);
  if (alertEl && alertTxt) {
    alertEl.setAttribute('opacity', opts.alert ? '1' : '0');
    if (opts.alert) alertTxt.textContent = opts.alert;
  }

  const quipEl = root.querySelector(`.${prefix}-quip`);
  const quipTxt = root.querySelector(`.${prefix}-quip-text`);
  if (quipEl && quipTxt) {
    quipEl.setAttribute('opacity', opts.quip ? '1' : '0');
    if (opts.quip) {
      quipTxt.textContent = opts.quip;
      const qx = Math.max(70 - opts.x, Math.min(250 - opts.x, 0));
      quipEl.setAttribute('transform', `translate(${qx.toFixed(1)} -72)`);
    }
  }
}

function buildNimbusSvg(): string {
  return `<svg class="promo-demo-svg" viewBox="0 0 320 156" role="img" aria-label="Nimbus Cloud demonstration: Gary walks off a cliff, a cloud catches and bounces him to safety">
    <defs>
      <linearGradient id="pd-nimbus-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#48b8f0"/>
        <stop offset="100%" stop-color="#d8f4ff"/>
      </linearGradient>
    </defs>
    <rect width="320" height="156" rx="12" fill="url(#pd-nimbus-sky)"/>
    <!-- Background peaks -->
    <path d="M0 116L48 64L104 116L164 56L228 118L278 70L320 108V156H0Z" fill="#7ec0d8" opacity=".48"/>
    <!-- Danger spikes at cliff floor -->
    <path d="M108 152L118 134L128 152L138 134L148 152L158 134L168 152L178 134L188 152L198 134L208 152Z" fill="#9aa8bd" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>
    <!-- Left cliff -->
    <path d="M0 116H104V156H0Z" fill="#a86d48" stroke="#151930" stroke-width="3" stroke-linejoin="round"/>
    <path d="M0 116H106Q108 122 100 124H0Z" fill="#74c442" stroke="#151930" stroke-width="2.4"/>
    <!-- Right safe upper ledge -->
    <path d="M212 96H320V156H212Z" fill="#a86d48" stroke="#151930" stroke-width="3" stroke-linejoin="round"/>
    <path d="M208 96H320V105H210Q206 101 208 96Z" fill="#74c442" stroke="#151930" stroke-width="2.4"/>
    <!-- Safe flag -->
    <path d="M292 96V64" stroke="#151930" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M292 64L312 71L292 78Z" fill="#ffd84d" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>
    <!-- Bounce trail arc -->
    <path class="dn-arc" d="M156 112Q192 22 252 80" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="6 6" stroke-linecap="round" opacity="0"/>
    <!-- Targeting reticle -->
    ${reticleMarkup('dn-reticle')}
    <!-- Nimbus Cloud -->
    <g class="dn-cloud" transform="translate(156 122) scale(0)" opacity="0">
      <g class="dn-cloud-inner">
        <path d="M-36 10Q-39 -6 -22 -9Q-16 -24 0 -23Q16 -24 23 -9Q39 -7 36 10Q35 20 20 20H-20Q-35 20 -36 10Z"
          fill="#ffd966" stroke="#151930" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M-31 8Q-33 -4 -19 -6Q-14 -18 0 -18Q14 -18 20 -6Q33 -5 31 8Q30 15 18 15H-18Q-30 15 -31 8Z"
          fill="#fffdf5" stroke="#151930" stroke-width="1.8"/>
        <path d="M-23 9Q0 14 23 9" fill="none" stroke="#bdeaff" stroke-width="3.5" stroke-linecap="round"/>
      </g>
    </g>
    <!-- Puff sparks on cloud pop/bounce -->
    <g class="dn-puffs" opacity="0" transform="translate(156 122)">
      <circle cx="-38" cy="4" r="6" fill="#ffffff" stroke="#7ce8ff" stroke-width="2"/>
      <circle cx="38" cy="2" r="7" fill="#ffffff" stroke="#7ce8ff" stroke-width="2"/>
      <circle cx="0" cy="-24" r="5" fill="#7ce8ff"/>
    </g>
    ${demoGaryMarkup('dn')}
  </svg>`;
}

function updateNimbusFrame(root: Element, u: number) {
  const meta = POWER_CEREMONY_META.nimbus;
  const reticle = root.querySelector('.dn-reticle');
  const cloud = root.querySelector('.dn-cloud');
  const cloudInner = root.querySelector('.dn-cloud-inner');
  const puffs = root.querySelector('.dn-puffs');
  const arc = root.querySelector('.dn-arc');

  let gx = 42, gy = 100, rot = 0, walk = 0, panic = false, cheer = false;
  let alert: string | null = null, quip: string | null = null;
  let rOp = 0, rScale = 1, cOp = 0, cScale = 0, cSx = 1, cSy = 1, pOp = 0, arcOp = 0;

  if (u < 0.24) {
    // 1) Gary walks confidently toward the cliff edge.
    const t = u / 0.24;
    gx = lerp(38, 108, t);
    gy = 100;
    walk = t * 14;
  } else if (u < 0.42) {
    // 2) Walks straight off! Panics mid-fall while target reticle locks under him.
    const t = (u - 0.24) / 0.18;
    gx = lerp(108, 152, t);
    gy = 100 + t * t * 38;
    rot = t * 18;
    walk = 14 + t * 10;
    panic = true;
    alert = t < 0.4 ? '?' : '!';
    if (t > 0.22) {
      rOp = clamp01((t - 0.22) / 0.3);
      rScale = 1.25 - 0.25 * easeOutCubic((t - 0.22) / 0.4);
    }
  } else if (u < 0.50) {
    // 3) Cloud materializes beneath Gary as he touches down.
    const t = (u - 0.42) / 0.08;
    gx = lerp(152, 156, t);
    gy = lerp(138, 106, easeOutCubic(t));
    // Actually settle into cloud surface then bounce
    gy = lerp(100 + 38, 100, t * 0.5);
    cOp = 1;
    cScale = easeOutBack(t);
    cSx = 1 + (1 - t) * 0.2;
    cSy = 1 - (1 - t) * 0.25;
    rOp = 1 - t;
    pOp = 1 - t;
    panic = true;
  } else if (u < 0.57) {
    // 4) Cloud compresses hard (squash!) before springing back up.
    const t = (u - 0.50) / 0.07;
    gx = 156;
    gy = lerp(104, 114, Math.sin(t * Math.PI * 0.5));
    cOp = 1;
    cScale = 1;
    cSx = lerp(1, 1.32, Math.sin(t * Math.PI));
    cSy = lerp(1, 0.58, Math.sin(t * Math.PI));
    pOp = Math.sin(t * Math.PI);
    panic = true;
  } else if (u < 0.78) {
    // 5) Big springy bounce upward and forward onto safe ledge!
    const t = (u - 0.57) / 0.21;
    gx = lerp(156, 254, t);
    gy = lerp(104, 80, t) - Math.sin(t * Math.PI) * 58;
    rot = Math.sin(t * Math.PI) * -14;
    cOp = 1;
    cScale = 1;
    cSx = 1 - Math.sin(clamp01(t * 2.5) * Math.PI) * 0.14;
    cSy = 1 + Math.sin(clamp01(t * 2.5) * Math.PI) * 0.22;
    arcOp = Math.sin(t * Math.PI) * 0.85;
    cheer = true;
  } else {
    // 6) Safe landing + celebration!
    const t = (u - 0.78) / 0.22;
    gx = lerp(254, 266, easeOutCubic(Math.min(1, t * 2)));
    gy = 80 - Math.abs(Math.sin(t * Math.PI * 2)) * 8 * (1 - t);
    cheer = true;
    quip = meta.garyLine;
    cOp = clamp01(1 - (t - 0.55) / 0.45);
    cScale = 1 - (1 - cOp) * 0.25;
  }

  reticle?.setAttribute('transform', `translate(156 122) scale(${rScale.toFixed(2)})`);
  reticle?.setAttribute('opacity', rOp.toFixed(2));
  cloud?.setAttribute('transform', `translate(156 122) scale(${cScale.toFixed(2)})`);
  cloud?.setAttribute('opacity', cOp.toFixed(2));
  cloudInner?.setAttribute('transform', `scale(${cSx.toFixed(2)} ${cSy.toFixed(2)})`);
  puffs?.setAttribute('opacity', pOp.toFixed(2));
  arc?.setAttribute('opacity', arcOp.toFixed(2));
  setGaryPose(root, 'dn', { x: gx, y: gy, rot, walkPhase: walk, panic, cheer, alert, quip });
}

function buildTetherSvg(): string {
  return `<svg class="promo-demo-svg" viewBox="0 0 320 156" role="img" aria-label="Halo Tether demonstration: a golden halo above Gary catches him and swings him safely over a gap">
    <defs>
      <linearGradient id="pd-tether-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3c2a5e"/>
        <stop offset="65%" stop-color="#c95b3c"/>
        <stop offset="100%" stop-color="#ffb85c"/>
      </linearGradient>
    </defs>
    <rect width="320" height="156" rx="12" fill="url(#pd-tether-sky)"/>
    <!-- Lava glow below gap -->
    <path d="M98 142Q124 134 150 142T202 142T228 142V156H98Z" fill="#ff5a1f"/>
    <path d="M104 146Q126 140 152 146T208 146" fill="none" stroke="#ffe066" stroke-width="3" stroke-linecap="round"/>
    <!-- Left ledge -->
    <path d="M0 104H96V156H0Z" fill="#46363e" stroke="#151930" stroke-width="3"/>
    <path d="M0 104H98V113H0Z" fill="#42a85c" stroke="#151930" stroke-width="2.4"/>
    <!-- Right ledge -->
    <path d="M222 98H320V156H222Z" fill="#46363e" stroke="#151930" stroke-width="3"/>
    <path d="M220 98H320V107H222Z" fill="#42a85c" stroke="#151930" stroke-width="2.4"/>
    <!-- Pendulum swing trail -->
    <path class="dt-arc" d="M108 94Q160 128 214 78" fill="none" stroke="#ffe680" stroke-width="3" stroke-dasharray="5 6" stroke-linecap="round" opacity="0"/>
    <!-- Golden elastic tether beam -->
    <line class="dt-rope-out" x1="160" y1="30" x2="108" y2="94" stroke="#151930" stroke-width="7" stroke-linecap="round" opacity="0"/>
    <line class="dt-rope" x1="160" y1="30" x2="108" y2="94" stroke="#ffe066" stroke-width="3.6" stroke-linecap="round" opacity="0"/>
    <!-- Targeting reticle -->
    ${reticleMarkup('dt-reticle')}
    <!-- Halo anchor -->
    <g class="dt-halo" transform="translate(160 28) scale(0)" opacity="0">
      <ellipse cx="0" cy="0" rx="26" ry="9" fill="none" stroke="#151930" stroke-width="11"/>
      <ellipse cx="0" cy="0" rx="26" ry="9" fill="none" stroke="#ffd84d" stroke-width="5.5"/>
      <path d="M-15 -5A26 9 0 0 1 15 -5" fill="none" stroke="#fff8cc" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="0" cy="9" r="4" fill="#fff8cc" stroke="#151930" stroke-width="1.8"/>
    </g>
    ${demoGaryMarkup('dt')}
  </svg>`;
}

function updateTetherFrame(root: Element, u: number) {
  const meta = POWER_CEREMONY_META.tether;
  const reticle = root.querySelector('.dt-reticle');
  const halo = root.querySelector('.dt-halo');
  const rope = root.querySelector('.dt-rope');
  const ropeOut = root.querySelector('.dt-rope-out');
  const arc = root.querySelector('.dt-arc');

  const ax = 160, ay = 28;
  const ropeLen = 78;
  let gx = 40, gy = 88, rot = 0, walk = 0, panic = false, cheer = false, lookBack = false;
  let alert: string | null = null, quip: string | null = null;
  let rOp = 0, hOp = 0, hScale = 0, lineOp = 0, arcOp = 0;

  if (u < 0.22) {
    // 1) Gary sprints toward the lava chasm.
    const t = u / 0.22;
    gx = lerp(32, 102, t);
    gy = 88;
    walk = t * 18;
    if (t > 0.45) rOp = clamp01((t - 0.45) / 0.4);
  } else if (u < 0.34) {
    // 2) Halo materializes above the gap & catches Gary!
    const t = (u - 0.22) / 0.12;
    gx = lerp(102, 108, t);
    gy = lerp(88, 96, t);
    hOp = 1;
    hScale = easeOutBack(t);
    rOp = 1 - t;
    lineOp = clamp01((t - 0.35) / 0.5);
    panic = true;
    alert = '!';
  } else if (u < 0.66) {
    // 3) True pendulum swing arc across the chasm!
    const t = (u - 0.34) / 0.32;
    const angle = lerp(-0.82, 0.72, easeInOutQuad(t));
    gx = ax + Math.sin(angle) * ropeLen;
    gy = ay + Math.cos(angle) * ropeLen;
    rot = -angle * 28;
    hOp = 1;
    hScale = 1;
    lineOp = 1;
    arcOp = 0.78;
    panic = t < 0.4;
    cheer = t >= 0.4;
  } else if (u < 0.80) {
    // 4) Clean apex release uphill onto the safe ledge!
    const t = (u - 0.66) / 0.14;
    gx = lerp(ax + Math.sin(0.72) * ropeLen, 256, t);
    gy = lerp(ay + Math.cos(0.72) * ropeLen, 82, t) - Math.sin(t * Math.PI) * 24;
    rot = lerp(-16, 0, t);
    hOp = clamp01(1 - t * 1.15);
    hScale = 1 - t * 0.2;
    lineOp = 0;
    arcOp = (1 - t) * 0.6;
    cheer = true;
  } else {
    // 5) Gary lands safely and turns back toward the halo.
    const t = (u - 0.80) / 0.20;
    gx = 256;
    gy = 82;
    lookBack = t > 0.2;
    quip = meta.garyLine;
  }

  const gripX = gx;
  const gripY = gy - 20;
  reticle?.setAttribute('transform', `translate(${ax} ${ay})`);
  reticle?.setAttribute('opacity', rOp.toFixed(2));
  halo?.setAttribute('transform', `translate(${ax} ${ay}) scale(${hScale.toFixed(2)})`);
  halo?.setAttribute('opacity', hOp.toFixed(2));
  rope?.setAttribute('x2', gripX.toFixed(1));
  rope?.setAttribute('y2', gripY.toFixed(1));
  rope?.setAttribute('opacity', lineOp.toFixed(2));
  ropeOut?.setAttribute('x2', gripX.toFixed(1));
  ropeOut?.setAttribute('y2', gripY.toFixed(1));
  ropeOut?.setAttribute('opacity', lineOp.toFixed(2));
  arc?.setAttribute('opacity', arcOp.toFixed(2));
  setGaryPose(root, 'dt', { x: gx, y: gy, rot, walkPhase: walk, panic, cheer, alert, quip, lookBack });
}

function buildChronoSvg(): string {
  return `<svg class="promo-demo-svg" viewBox="0 0 320 156" role="img" aria-label="Chrono Bubble demonstration: a temporal dome freezes an incoming boulder so Gary walks safely past">
    <defs>
      <linearGradient id="pd-chrono-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f2b866"/>
        <stop offset="100%" stop-color="#fff0c4"/>
      </linearGradient>
    </defs>
    <rect width="320" height="156" rx="12" fill="url(#pd-chrono-sky)"/>
    <!-- Desert temple silhouette -->
    <path d="M210 112L252 44L294 112Z" fill="#d9a157" stroke="#b57d38" stroke-width="2"/>
    <path d="M0 112H320V156H0Z" fill="#c78a44" stroke="#151930" stroke-width="3"/>
    <path d="M0 112H320V122H0Z" fill="#e6b868" stroke="#151930" stroke-width="2.2"/>
    <!-- Motion speed lines behind boulder -->
    <g class="dc-speed" opacity="0">
      <path d="M0 0H24M4 10H28M-4 -10H18" stroke="#fff8d6" stroke-width="3" stroke-linecap="round"/>
    </g>
    <!-- Targeting reticle -->
    ${reticleMarkup('dc-reticle')}
    <!-- Incoming rolling boulder -->
    <g class="dc-boulder" transform="translate(274 92)">
      <g class="dc-boulder-spin">
        <circle r="21" fill="#8e8a94" stroke="#151930" stroke-width="3.2"/>
        <path d="M-12 -8L-4 -14L9 -8L14 4L2 14L-11 9Z" fill="#ada8b5" opacity=".7"/>
        <path d="M-8 -4L2 -2M-2 7L8 5" stroke="#5c5666" stroke-width="2.6" stroke-linecap="round"/>
      </g>
    </g>
    <!-- Chrono Bubble dome -->
    <g class="dc-bubble" transform="translate(178 88) scale(0)" opacity="0">
      <circle r="44" fill="#52f0ff" fill-opacity=".28" stroke="#ffd84d" stroke-width="4.5"/>
      <circle r="44" fill="none" stroke="#151930" stroke-width="2"/>
      <circle r="38" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="4 10" opacity=".8"/>
      <!-- Clock hands -->
      <line x1="0" y1="0" x2="0" y2="-22" stroke="#fff8c4" stroke-width="2.8" stroke-linecap="round"/>
      <line x1="0" y1="0" x2="15" y2="-8" stroke="#151930" stroke-width="2.5" stroke-linecap="round"/>
      <circle r="3.4" fill="#ffd84d" stroke="#151930" stroke-width="1.6"/>
      <!-- Floating frozen dust specks -->
      <circle cx="-24" cy="-16" r="2.6" fill="#ffffff"/>
      <circle cx="24" cy="-14" r="2.2" fill="#fff3b8"/>
      <circle cx="-20" cy="20" r="2.4" fill="#a8fbff"/>
      <circle cx="22" cy="18" r="2.5" fill="#ffffff"/>
    </g>
    <!-- Pop shatter ring -->
    <circle class="dc-pop" cx="178" cy="88" r="44" fill="none" stroke="#7ce8ff" stroke-width="5" opacity="0"/>
    <!-- Frozen badge -->
    <g class="dc-frozen-tag" opacity="0" transform="translate(178 36)">
      <rect x="-28" y="-9" width="56" height="17" rx="8.5" fill="#151930"/>
      <text x="0" y="3" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="8.6" letter-spacing="1" fill="#5ef2ff">FROZEN</text>
    </g>
    ${demoGaryMarkup('dc')}
  </svg>`;
}

function updateChronoFrame(root: Element, u: number) {
  const meta = POWER_CEREMONY_META.chrono;
  const reticle = root.querySelector('.dc-reticle');
  const boulder = root.querySelector('.dc-boulder');
  const spin = root.querySelector('.dc-boulder-spin');
  const speed = root.querySelector('.dc-speed');
  const bubble = root.querySelector('.dc-bubble');
  const pop = root.querySelector('.dc-pop');
  const frozenTag = root.querySelector('.dc-frozen-tag');

  let gx = 42, gy = 96, walk = 0, panic = false, cheer = false;
  let alert: string | null = null, quip: string | null = null;
  let bx = 290, bRot = 0, speedOp = 0;
  let rOp = 0, domeOp = 0, domeScale = 0, popOp = 0, popR = 44, tagOp = 0;

  if (u < 0.24) {
    // 1) Boulder charges downhill toward Gary!
    const t = u / 0.24;
    gx = lerp(34, 86, t);
    walk = t * 12;
    bx = lerp(296, 178, t);
    bRot = -t * 320;
    speedOp = 0.85;
    if (t > 0.45) {
      alert = '!';
      rOp = clamp01((t - 0.45) / 0.45);
    }
  } else if (u < 0.32) {
    // 2) Chrono Bubble expands and FREEZES the boulder dead!
    const t = (u - 0.24) / 0.08;
    gx = lerp(86, 100, t);
    walk = 12 + t * 4;
    bx = 178;
    bRot = -320;
    rOp = 1 - t;
    domeOp = 1;
    domeScale = easeOutBack(t);
    tagOp = clamp01((t - 0.3) / 0.5);
  } else if (u < 0.72) {
    // 3) Hazard stays completely frozen while Gary strolls right past to safety!
    const t = (u - 0.32) / 0.40;
    gx = lerp(100, 268, t);
    walk = 16 + t * 22;
    bx = 178;
    bRot = -320;
    domeOp = 1;
    domeScale = 1 + Math.sin(t * Math.PI * 3) * 0.02;
    tagOp = 1;
    if (t > 0.42) {
      cheer = t > 0.75;
      quip = meta.garyLine;
    }
  } else if (u < 0.82) {
    // 4) Bubble shatters with a ripple!
    const t = (u - 0.72) / 0.10;
    gx = lerp(268, 280, t);
    cheer = true;
    quip = meta.garyLine;
    bx = 178;
    bRot = -320;
    domeOp = 1 - t;
    domeScale = 1 + t * 0.25;
    popOp = 1 - t;
    popR = 44 + t * 32;
    tagOp = 1 - t;
  } else {
    // 5) Boulder unfreezes and continues harmlessly off the empty left side!
    const t = (u - 0.82) / 0.18;
    gx = 280;
    cheer = true;
    bx = lerp(178, -30, t);
    bRot = -320 - t * 320;
    speedOp = 0.8;
    quip = meta.garyLine;
  }

  reticle?.setAttribute('transform', 'translate(178 88)');
  reticle?.setAttribute('opacity', rOp.toFixed(2));
  boulder?.setAttribute('transform', `translate(${bx.toFixed(1)} 92)`);
  spin?.setAttribute('transform', `rotate(${bRot.toFixed(1)})`);
  speed?.setAttribute('transform', `translate(${(bx + 24).toFixed(1)} 90)`);
  speed?.setAttribute('opacity', speedOp.toFixed(2));
  bubble?.setAttribute('transform', `translate(178 88) scale(${domeScale.toFixed(2)})`);
  bubble?.setAttribute('opacity', domeOp.toFixed(2));
  pop?.setAttribute('r', popR.toFixed(1));
  pop?.setAttribute('opacity', popOp.toFixed(2));
  frozenTag?.setAttribute('opacity', tagOp.toFixed(2));
  setGaryPose(root, 'dc', { x: gx, y: gy, walkPhase: walk, panic, cheer, alert, quip });
}

interface DemoDriver {
  markup(): string;
  render(root: Element, phase: number): void;
  stillPhase: number;
}

const DEMO_DRIVERS: Record<'nimbus' | 'tether' | 'chrono', DemoDriver> = {
  nimbus: { markup: buildNimbusSvg, render: updateNimbusFrame, stillPhase: 0.59 },
  tether: { markup: buildTetherSvg, render: updateTetherFrame, stillPhase: 0.50 },
  chrono: { markup: buildChronoSvg, render: updateChronoFrame, stillPhase: 0.56 },
};

/**
 * Isolated looping miniature diorama showing how a newly unlocked divine power works.
 * Touches zero simulation state, zero career state, and zero Faith.
 */
export function createPowerDemonstration(
  power: SpotPowerKind,
  opts: { reducedMotion?: boolean } = {},
): PowerDemoHandle {
  const element = document.createElement('div');
  element.className = 'promo-demo';
  element.dataset.demoPower = power;

  const driver =
    power === 'nimbus' || power === 'tether' || power === 'chrono'
      ? DEMO_DRIVERS[power]
      : null;

  if (!driver) {
    element.textContent = POWER_CEREMONY_META[power].description;
    return {
      element,
      setActive: () => {},
      setReducedMotion: () => {},
      dispose: () => element.remove(),
    };
  }

  element.innerHTML = driver.markup();
  let reduced = Boolean(opts.reducedMotion);
  let active = false;
  let disposed = false;
  let rafId = 0;
  let startAt = 0;

  const paintStill = () => {
    driver.render(element, driver.stillPhase);
  };

  const stopLoop = () => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = 0;
  };

  const tick = (now: number) => {
    if (disposed || !active || reduced) {
      rafId = 0;
      return;
    }
    if (!document.hidden) {
      if (!startAt) startAt = now;
      const u = ((now - startAt) % LOOP_MS) / LOOP_MS;
      driver.render(element, u);
    }
    rafId = requestAnimationFrame(tick);
  };

  const sync = () => {
    stopLoop();
    if (disposed) return;
    if (reduced || !active) {
      paintStill();
      return;
    }
    startAt = 0;
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
  };

  paintStill();

  return {
    element,
    setActive(next: boolean) {
      if (active === next) return;
      active = next;
      sync();
    },
    setReducedMotion(next: boolean) {
      if (reduced === next) return;
      reduced = next;
      sync();
    },
    dispose() {
      disposed = true;
      stopLoop();
      element.remove();
    },
  };
}

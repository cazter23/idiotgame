import { POWERS } from '../sim/config';
import type { SpotPowerKind } from '../sim/powers';
import type { HrRankId } from '../sim/progression';

export type MountainParticleTheme = 'autumn' | 'snow' | 'ember' | 'sand' | 'celestial';

export interface MountainCeremonyMeta {
  readonly tagline: string;
  readonly theme: MountainParticleTheme;
  readonly accent: string;
  readonly glow: string;
  readonly bgTint: string;
}

export const MOUNTAIN_CEREMONY_META: Record<string, MountainCeremonyMeta> = {
  'mt-blunder': {
    tagline: 'The mountain has opinions.',
    theme: 'autumn',
    accent: '#f0a63a',
    glow: 'rgba(255, 196, 82, 0.55)',
    bgTint: 'rgba(64, 38, 16, 0.34)',
  },
  'mt-wipeout': {
    tagline: 'Gravity has assistance.',
    theme: 'snow',
    accent: '#7ce8ff',
    glow: 'rgba(130, 232, 255, 0.6)',
    bgTint: 'rgba(16, 46, 78, 0.36)',
  },
  'mt-sizzle': {
    tagline: 'Please disregard the temperature.',
    theme: 'ember',
    accent: '#ff6f38',
    glow: 'rgba(255, 118, 52, 0.62)',
    bgTint: 'rgba(72, 22, 16, 0.38)',
  },
  'mt-mirage': {
    tagline: 'Reality is temporarily unavailable.',
    theme: 'sand',
    accent: '#ffd05d',
    glow: 'rgba(255, 208, 93, 0.58)',
    bgTint: 'rgba(74, 48, 18, 0.36)',
  },
  'mt-audacity': {
    tagline: 'All equipment authorised.',
    theme: 'celestial',
    accent: '#ffe066',
    glow: 'rgba(255, 224, 102, 0.72)',
    bgTint: 'rgba(20, 24, 58, 0.5)',
  },
};

export const FALLBACK_MOUNTAIN_CEREMONY_META: MountainCeremonyMeta = {
  tagline: 'Sign the waiver before departing.',
  theme: 'autumn',
  accent: '#ffd84d',
  glow: 'rgba(255, 216, 77, 0.55)',
  bgTint: 'rgba(24, 32, 56, 0.36)',
};

export function mountainCeremonyMeta(levelId: string): MountainCeremonyMeta {
  return MOUNTAIN_CEREMONY_META[levelId] ?? FALLBACK_MOUNTAIN_CEREMONY_META;
}

export const RANK_PROMOTION_REMARKS: Record<HrRankId, string> = {
  'probationary-intern': 'Welcome to Heaven HR. Please do not drop him.',
  'junior-watchman': 'Gary remains alive. Your probation has been extended indefinitely.',
  'field-guardian': 'Your continued success has alarmed several departments.',
  'senior-guardian': 'We have reviewed the footage. Somehow, this counts.',
  'field-director': 'You are now responsible for increasingly unreasonable circumstances.',
  'temporal-auditor': 'We have authorised the use of everything. Good luck.',
  'celestial-executive': 'Corner cloud approved. Gary still cannot have scissors.',
  'regional-overseer': 'Multiple mountains have filed polite complaints.',
  'archangel-of-logistics': 'Your stamp budget is now legally classified.',
  'chief-miracle-officer': 'We literally ran out of titles. Take a biscuit.',
};

export interface PowerCeremonyMeta {
  readonly kind: SpotPowerKind;
  readonly name: string;
  readonly description: string;
  readonly garyLine: string;
  readonly accent: string;
  readonly glow: string;
  readonly badgeText: string;
  readonly cost: () => number;
}

export const POWER_CEREMONY_META: Record<SpotPowerKind, PowerCeremonyMeta> = {
  earth: {
    kind: 'earth',
    name: 'Raise Earth',
    description: 'Raise a solid pillar of mountain rock to block or lift Gary.',
    garyLine: 'oh neat a floor',
    accent: '#9bd84b',
    glow: 'rgba(155, 216, 75, 0.55)',
    badgeText: 'TERRAIN UNIT',
    cost: () => POWERS.earth.cost,
  },
  boulder: {
    kind: 'boulder',
    name: 'Sky Boulder',
    description: 'Drop a hefty rock from heaven to smash incoming hazards.',
    garyLine: 'sky potato!!',
    accent: '#c2cbe0',
    glow: 'rgba(194, 203, 224, 0.55)',
    badgeText: 'ORDNANCE',
    cost: () => POWERS.boulder.cost,
  },
  nimbus: {
    kind: 'nimbus',
    name: 'Nimbus Cloud',
    description: 'Place a springy cloud beneath Gary to bounce him out of danger.',
    garyLine: 'i have a pet cloud!!',
    accent: '#7ce8ff',
    glow: 'rgba(124, 232, 255, 0.62)',
    badgeText: 'BOUNCE CUSHION',
    cost: () => POWERS.nimbus.cost,
  },
  tether: {
    kind: 'tether',
    name: 'Halo Tether',
    description: 'Place a halo above Gary to catch him and swing him to safety.',
    garyLine: 'why am i on a leash',
    accent: '#ffd84d',
    glow: 'rgba(255, 216, 77, 0.65)',
    badgeText: 'SWING ANCHOR',
    cost: () => POWERS.tether.cost,
  },
  chrono: {
    kind: 'chrono',
    name: 'Chrono Bubble',
    description: 'Freeze moving hazards and quicksand inside a dome of stopped time.',
    garyLine: 'am i really fast now',
    accent: '#5ef2ff',
    glow: 'rgba(94, 242, 255, 0.66)',
    badgeText: 'STASIS DOME',
    cost: () => POWERS.chrono.cost,
  },
};

export const POWER_RING_COLORS: Record<'gust' | SpotPowerKind, string> = {
  gust: '#8de7ff',
  earth: '#9ee04d',
  boulder: '#d2d9ea',
  nimbus: '#ffffff',
  tether: '#ffd84d',
  chrono: '#52f0ff',
};

/** Small celestial winged-halo crest printed at the top of Heaven HR folders. */
export function renderHeavenHrCrestSvg(): string {
  return `<svg class="promo-crest-svg" viewBox="0 0 180 44" aria-hidden="true" fill="none">
    <path d="M56 26C38 14 20 12 6 18C18 22 25 26 28 31C19 30 14 33 12 37C28 34 42 34 56 30Z" fill="#ffd84d" stroke="#151930" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M124 26C142 14 160 12 174 18C162 22 155 26 152 31C161 30 166 33 168 37C152 34 138 34 124 30Z" fill="#ffd84d" stroke="#151930" stroke-width="2.6" stroke-linejoin="round"/>
    <ellipse cx="90" cy="14" rx="22" ry="7.5" stroke="#151930" stroke-width="7"/>
    <ellipse cx="90" cy="14" rx="22" ry="7.5" stroke="#ffe066" stroke-width="3.6"/>
    <circle cx="90" cy="27" r="10" fill="#fff8e3" stroke="#151930" stroke-width="2.8"/>
    <path d="M84 27.5l4 4 8-8.5" stroke="#d6362b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/** Oversized rubber stamp with wooden handle that slams down onto the personnel file. */
export function renderRubberStampSvg(): string {
  return `<svg class="promo-stamp-tool-svg" viewBox="0 0 180 185" aria-hidden="true">
    <defs>
      <linearGradient id="promo-wood" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#8b4523"/>
        <stop offset="40%" stop-color="#c9723b"/>
        <stop offset="75%" stop-color="#b0582a"/>
        <stop offset="100%" stop-color="#76361a"/>
      </linearGradient>
    </defs>
    <!-- Wooden knob handle -->
    <path d="M62 108C62 84 74 70 72 52C68 34 56 30 56 18C56 8 72 4 90 4C108 4 124 8 124 18C124 30 112 34 108 52C106 70 118 84 118 108Z"
      fill="url(#promo-wood)" stroke="#151930" stroke-width="5" stroke-linejoin="round"/>
    <path d="M74 16C74 11 82 10 92 10C102 10 107 12 106 17" fill="none" stroke="#f0b07a" stroke-width="4" stroke-linecap="round" opacity=".65"/>
    <!-- Brass collar -->
    <rect x="52" y="103" width="76" height="16" rx="5" fill="#f2c444" stroke="#151930" stroke-width="4.5"/>
    <path d="M60 109H120" stroke="#fff3b8" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <!-- Heavy base block -->
    <rect x="14" y="119" width="152" height="36" rx="8" fill="#a8552a" stroke="#151930" stroke-width="5"/>
    <rect x="20" y="125" width="140" height="10" rx="4" fill="#d98249" opacity=".6"/>
    <!-- Red rubber ink pad plate -->
    <rect x="18" y="154" width="144" height="18" rx="4" fill="#d6362b" stroke="#151930" stroke-width="4.5"/>
    <rect x="26" y="160" width="128" height="6" rx="2" fill="#ff7362" opacity=".65"/>
  </svg>`;
}

/** Cartoon brass padlock whose shackle animates open before bursting away. */
export function renderGoldenPadlockSvg(index = 0): string {
  const gradId = `promo-lock-gold-${index}`;
  return `<svg class="promo-lock-svg" viewBox="0 0 112 132" aria-hidden="true">
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff09a"/>
        <stop offset="35%" stop-color="#ffd24a"/>
        <stop offset="78%" stop-color="#d99418"/>
        <stop offset="100%" stop-color="#a8680e"/>
      </linearGradient>
    </defs>
    <g class="promo-lock-shackle">
      <path d="M30 62V36C30 19 42 8 56 8C70 8 82 19 82 36V62" fill="none" stroke="#151930" stroke-width="19" stroke-linecap="round"/>
      <path d="M30 62V36C30 19 42 8 56 8C70 8 82 19 82 36V62" fill="none" stroke="#dbe5f2" stroke-width="10" stroke-linecap="round"/>
      <path d="M30 50V36C30 22 40 12 53 12" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity=".85"/>
    </g>
    <g class="promo-lock-body">
      <rect x="14" y="54" width="84" height="68" rx="14" fill="url(#${gradId})" stroke="#151930" stroke-width="5.5"/>
      <rect x="24" y="64" width="64" height="48" rx="8" fill="none" stroke="#fff4bf" stroke-width="2.5" opacity=".55"/>
      <path d="M22 68Q26 60 36 60H74" fill="none" stroke="#fff8cf" stroke-width="4" stroke-linecap="round" opacity=".7"/>
      <circle cx="56" cy="83" r="9.5" fill="#2d1e0a" stroke="#151930" stroke-width="2.5"/>
      <path d="M51 87L48 104H64L61 87Z" fill="#2d1e0a"/>
      <circle cx="53.5" cy="80.5" r="2.2" fill="#8b693c" opacity=".5"/>
    </g>
  </svg>`;
}

/** Layered Heaven HR celestial equipment crate with separable lid & glowing seams. */
export function renderEquipmentCrateSvg(labelText: string): string {
  const safeLabel = escapeXml(labelText);
  return `<div class="promo-crate" aria-hidden="true">
    <div class="promo-crate-seam-glow"></div>
    <svg class="promo-crate-lid" viewBox="0 0 260 66" fill="none">
      <defs>
        <linearGradient id="promo-crate-wood-lid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f2c474"/>
          <stop offset="100%" stop-color="#c9853b"/>
        </linearGradient>
      </defs>
      <path d="M18 14H242L252 34H8Z" fill="url(#promo-crate-wood-lid)" stroke="#151930" stroke-width="5" stroke-linejoin="round"/>
      <rect x="8" y="34" width="244" height="24" rx="5" fill="#b87430" stroke="#151930" stroke-width="5"/>
      <path d="M18 42H242" stroke="#f5cc82" stroke-width="3" opacity=".55"/>
      <!-- Iron corner straps -->
      <rect x="26" y="14" width="24" height="44" rx="3" fill="#ffd24a" stroke="#151930" stroke-width="4"/>
      <rect x="210" y="14" width="24" height="44" rx="3" fill="#ffd24a" stroke="#151930" stroke-width="4"/>
      <!-- Wax ribbon clasp -->
      <rect x="108" y="28" width="44" height="30" rx="6" fill="#d6362b" stroke="#151930" stroke-width="4"/>
      <circle cx="130" cy="43" r="9" fill="#ffd84d" stroke="#151930" stroke-width="3"/>
      <path d="M126 43l3 3 5.5-6" stroke="#151930" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <svg class="promo-crate-body" viewBox="0 0 260 176" fill="none">
      <defs>
        <linearGradient id="promo-crate-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#df9c4c"/>
          <stop offset="55%" stop-color="#bd7730"/>
          <stop offset="100%" stop-color="#96561e"/>
        </linearGradient>
      </defs>
      <!-- Side handle loops -->
      <path d="M16 74H4V104H16" stroke="#151930" stroke-width="10" stroke-linejoin="round"/>
      <path d="M16 74H4V104H16" stroke="#ffd24a" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M244 74H256V104H244" stroke="#151930" stroke-width="10" stroke-linejoin="round"/>
      <path d="M244 74H256V104H244" stroke="#ffd24a" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Crate planks -->
      <rect x="16" y="4" width="228" height="162" rx="10" fill="url(#promo-crate-wood)" stroke="#151930" stroke-width="5.5"/>
      <rect x="34" y="20" width="192" height="130" rx="6" fill="#a86224" stroke="#151930" stroke-width="4"/>
      <path d="M36 62H224M36 106H224" stroke="#151930" stroke-width="3" opacity=".45"/>
      <!-- Diagonal braces -->
      <path d="M34 22L108 148M226 22L152 148" stroke="#c9853b" stroke-width="14" stroke-linecap="round" opacity=".55"/>
      <!-- Vertical golden binding straps -->
      <rect x="34" y="4" width="20" height="162" rx="2" fill="#ffd24a" stroke="#151930" stroke-width="4"/>
      <rect x="206" y="4" width="20" height="162" rx="2" fill="#ffd24a" stroke="#151930" stroke-width="4"/>
      <!-- Corner bolts -->
      <circle cx="44" cy="18" r="3" fill="#151930"/>
      <circle cx="44" cy="150" r="3" fill="#151930"/>
      <circle cx="216" cy="18" r="3" fill="#151930"/>
      <circle cx="216" cy="150" r="3" fill="#151930"/>
      <!-- Ridiculous Heaven HR shipping label -->
      <g transform="translate(130 86) rotate(-3)">
        <rect x="-74" y="-34" width="148" height="68" rx="6" fill="#fff7e2" stroke="#151930" stroke-width="3.5"/>
        <rect x="-66" y="-26" width="132" height="18" rx="3" fill="#d6362b"/>
        <text x="0" y="-12.5" text-anchor="middle" font-family="Nunito, system-ui, sans-serif" font-weight="900" font-size="9.5" letter-spacing="1.4" fill="#fff8eb">HEAVEN HR · EXPRESS</text>
        <text x="0" y="7" text-anchor="middle" font-family="Nunito, system-ui, sans-serif" font-weight="900" font-size="11.5" fill="#151930">${safeLabel}</text>
        <text x="0" y="23" text-anchor="middle" font-family="Nunito, system-ui, sans-serif" font-weight="800" font-size="8.2" fill="#7a4a1c">FRAGILE · DO NOT DROP (HA!)</text>
      </g>
    </svg>
  </div>`;
}

/** Official scalloped gold wax seal for Mt. Audacity finale. */
export function renderOfficialSealSvg(topText = 'AUTHORISED', bottomText = 'ALL 6 POWERS'): string {
  const teeth: string[] = [];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const a1 = (i / count) * Math.PI * 2;
    const a2 = ((i + 0.5) / count) * Math.PI * 2;
    const rOut = 58;
    const rIn = 49;
    teeth.push(`${i === 0 ? 'M' : 'L'}${(64 + Math.cos(a1) * rOut).toFixed(1)},${(64 + Math.sin(a1) * rOut).toFixed(1)}`);
    teeth.push(`L${(64 + Math.cos(a2) * rIn).toFixed(1)},${(64 + Math.sin(a2) * rIn).toFixed(1)}`);
  }
  teeth.push('Z');
  return `<svg class="promo-seal-svg" viewBox="0 0 128 156" aria-hidden="true">
    <path d="M40 98L28 150L48 136L58 152L64 108Z" fill="#c72c22" stroke="#151930" stroke-width="4" stroke-linejoin="round"/>
    <path d="M88 98L100 150L80 136L70 152L64 108Z" fill="#e03a2e" stroke="#151930" stroke-width="4" stroke-linejoin="round"/>
    <path d="${teeth.join(' ')}" fill="#ffd24a" stroke="#151930" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="64" cy="64" r="41" fill="#f0aa1e" stroke="#151930" stroke-width="3"/>
    <circle cx="64" cy="64" r="35" fill="none" stroke="#fff3b8" stroke-width="2.2" stroke-dasharray="5 3"/>
    <text x="64" y="59" text-anchor="middle" font-family="Lilita, Nunito, sans-serif" font-size="11.5" letter-spacing="0.8" fill="#4f2208">${escapeXml(topText)}</text>
    <text x="64" y="75" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="8.6" letter-spacing="0.9" fill="#852016">${escapeXml(bottomText)}</text>
  </svg>`;
}

interface BurstSpec {
  readonly x: number;
  readonly y: number;
  readonly rot: number;
  readonly delay: number;
  readonly scale: number;
  readonly kind: 'leaf' | 'stone' | 'snow' | 'ember' | 'sand' | 'bolt' | 'star' | 'feather' | 'paper';
  readonly color: string;
}

const DETERMINISTIC_BURSTS: Record<MountainParticleTheme, readonly BurstSpec[]> = {
  autumn: [
    { x: -190, y: -90, rot: -42, delay: 0, scale: 1.15, kind: 'leaf', color: '#e8792c' },
    { x: 185, y: -110, rot: 54, delay: 30, scale: 1.05, kind: 'leaf', color: '#f2b830' },
    { x: -225, y: 18, rot: 25, delay: 50, scale: 0.95, kind: 'leaf', color: '#d44828' },
    { x: 220, y: 34, rot: -65, delay: 20, scale: 1.1, kind: 'leaf', color: '#f08b2e' },
    { x: -150, y: 120, rot: 14, delay: 70, scale: 0.9, kind: 'stone', color: '#a89f94' },
    { x: 155, y: 125, rot: -28, delay: 40, scale: 1.0, kind: 'stone', color: '#8f8478' },
    { x: -110, y: -150, rot: 38, delay: 10, scale: 1.0, kind: 'leaf', color: '#ffd052' },
    { x: 120, y: -155, rot: -30, delay: 60, scale: 0.88, kind: 'leaf', color: '#e36426' },
    { x: -245, y: -40, rot: 80, delay: 80, scale: 0.82, kind: 'paper', color: '#fff5dd' },
    { x: 245, y: -35, rot: -75, delay: 55, scale: 0.84, kind: 'paper', color: '#f7e5be' },
  ],
  snow: [
    { x: -195, y: -105, rot: 20, delay: 0, scale: 1.15, kind: 'snow', color: '#ffffff' },
    { x: 195, y: -100, rot: -25, delay: 25, scale: 1.1, kind: 'snow', color: '#c7f4ff' },
    { x: -230, y: 20, rot: 45, delay: 55, scale: 0.95, kind: 'snow', color: '#e6fbff' },
    { x: 230, y: 30, rot: -50, delay: 15, scale: 1.05, kind: 'snow', color: '#ffffff' },
    { x: -145, y: 125, rot: 12, delay: 60, scale: 0.92, kind: 'star', color: '#8cecff' },
    { x: 150, y: 118, rot: -18, delay: 35, scale: 1.0, kind: 'star', color: '#ffffff' },
    { x: -115, y: -152, rot: 30, delay: 10, scale: 0.9, kind: 'snow', color: '#d6f7ff' },
    { x: 125, y: -150, rot: -32, delay: 50, scale: 0.95, kind: 'star', color: '#a8f0ff' },
    { x: -250, y: -45, rot: 18, delay: 75, scale: 0.8, kind: 'snow', color: '#f2fcff' },
    { x: 248, y: -42, rot: -22, delay: 65, scale: 0.85, kind: 'snow', color: '#b7edff' },
  ],
  ember: [
    { x: -185, y: -110, rot: -18, delay: 0, scale: 1.15, kind: 'ember', color: '#ff9a2e' },
    { x: 188, y: -115, rot: 24, delay: 20, scale: 1.12, kind: 'ember', color: '#ff5224' },
    { x: -225, y: 16, rot: -34, delay: 45, scale: 1.0, kind: 'ember', color: '#ffd24a' },
    { x: 222, y: 24, rot: 40, delay: 15, scale: 1.06, kind: 'ember', color: '#ff7024' },
    { x: -150, y: 118, rot: 10, delay: 60, scale: 0.95, kind: 'stone', color: '#453b4a' },
    { x: 155, y: 124, rot: -22, delay: 35, scale: 0.95, kind: 'ember', color: '#ffbd3a' },
    { x: -108, y: -156, rot: -10, delay: 10, scale: 1.0, kind: 'star', color: '#ffe072' },
    { x: 116, y: -152, rot: 16, delay: 50, scale: 0.9, kind: 'ember', color: '#ff4920' },
    { x: -242, y: -48, rot: -26, delay: 70, scale: 0.85, kind: 'ember', color: '#ff8a2a' },
    { x: 246, y: -38, rot: 30, delay: 55, scale: 0.82, kind: 'star', color: '#ffd75e' },
  ],
  sand: [
    { x: -195, y: -92, rot: -12, delay: 0, scale: 1.12, kind: 'sand', color: '#f2ca7e' },
    { x: 190, y: -105, rot: 14, delay: 25, scale: 1.08, kind: 'sand', color: '#ffdf8c' },
    { x: -232, y: 20, rot: -8, delay: 45, scale: 1.05, kind: 'sand', color: '#d9a452' },
    { x: 228, y: 28, rot: 10, delay: 15, scale: 1.02, kind: 'star', color: '#fff0a8' },
    { x: -145, y: 120, rot: 22, delay: 55, scale: 0.95, kind: 'stone', color: '#c49658' },
    { x: 150, y: 126, rot: -16, delay: 35, scale: 0.98, kind: 'sand', color: '#f5d287' },
    { x: -112, y: -150, rot: 8, delay: 10, scale: 1.0, kind: 'star', color: '#ffe57a' },
    { x: 118, y: -148, rot: -10, delay: 50, scale: 0.92, kind: 'star', color: '#6ff0e4' },
    { x: -245, y: -42, rot: -6, delay: 75, scale: 0.9, kind: 'sand', color: '#e6b868' },
    { x: 245, y: -36, rot: 8, delay: 60, scale: 0.85, kind: 'sand', color: '#f7d996' },
  ],
  celestial: [
    { x: -200, y: -115, rot: -20, delay: 0, scale: 1.2, kind: 'bolt', color: '#ffe066' },
    { x: 202, y: -112, rot: 24, delay: 20, scale: 1.18, kind: 'bolt', color: '#fff2a6' },
    { x: -242, y: 12, rot: 18, delay: 40, scale: 1.08, kind: 'star', color: '#ffe066' },
    { x: 240, y: 20, rot: -22, delay: 10, scale: 1.1, kind: 'star', color: '#7ce8ff' },
    { x: -155, y: 126, rot: -14, delay: 55, scale: 1.0, kind: 'feather', color: '#fff8de' },
    { x: 160, y: 128, rot: 16, delay: 30, scale: 1.04, kind: 'feather', color: '#ffe580' },
    { x: -115, y: -162, rot: 12, delay: 5, scale: 1.12, kind: 'star', color: '#ffffff' },
    { x: 120, y: -160, rot: -16, delay: 45, scale: 1.08, kind: 'star', color: '#ffd24a' },
    { x: -255, y: -52, rot: -32, delay: 65, scale: 0.94, kind: 'bolt', color: '#8deeff' },
    { x: 255, y: -48, rot: 36, delay: 50, scale: 0.92, kind: 'feather', color: '#fff2c2' },
  ],
};

function particleGlyph(kind: BurstSpec['kind'], color: string): string {
  switch (kind) {
    case 'leaf':
      return `<svg viewBox="0 0 24 24"><path d="M4 20C6 10 12 4 20 4C20 12 14 18 4 20Z" fill="${color}" stroke="#151930" stroke-width="2" stroke-linejoin="round"/><path d="M5 19L15 9" stroke="#151930" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    case 'stone':
      return `<svg viewBox="0 0 24 24"><path d="M5 15L8 7L17 5L20 13L13 19Z" fill="${color}" stroke="#151930" stroke-width="2" stroke-linejoin="round"/></svg>`;
    case 'snow':
      return `<svg viewBox="0 0 24 24"><g stroke="${color}" stroke-width="2.6" stroke-linecap="round"><path d="M12 2V22M2 12H22M5 5L19 19M19 5L5 19"/></g></svg>`;
    case 'ember':
      return `<svg viewBox="0 0 24 24"><path d="M12 2C16 7 19 11 19 15A7 7 0 0 1 5 15C5 11 8 7 12 2Z" fill="${color}" stroke="#151930" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="15.5" r="2.6" fill="#fff2a0"/></svg>`;
    case 'sand':
      return `<svg viewBox="0 0 24 24"><path d="M2 12Q8 7 14 12T22 10" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/><circle cx="18" cy="16" r="2.4" fill="${color}"/></svg>`;
    case 'bolt':
      return `<svg viewBox="0 0 24 24"><path d="M14 2L5 13H12L10 22L19 10H12Z" fill="${color}" stroke="#151930" stroke-width="2" stroke-linejoin="round"/></svg>`;
    case 'feather':
      return `<svg viewBox="0 0 28 24"><path d="M3 20C5 8 15 3 25 4C23 13 14 19 3 20Z" fill="${color}" stroke="#151930" stroke-width="2" stroke-linejoin="round"/><path d="M3 20L21 7" stroke="#c9a554" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'paper':
      return `<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2" fill="${color}" stroke="#151930" stroke-width="2"/><path d="M8 8H16M8 12H16M8 16H13" stroke="#b59460" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'star':
    default:
      return `<svg viewBox="0 0 24 24"><path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2Z" fill="${color}" stroke="#151930" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  }
}

/** Deterministic burst of curated biome particles radiating outward from a reveal. */
export function renderBiomeBurstHtml(theme: MountainParticleTheme): string {
  const specs = DETERMINISTIC_BURSTS[theme] ?? DETERMINISTIC_BURSTS.autumn;
  return `<div class="promo-particles promo-particles-${theme}" aria-hidden="true">${specs
    .map(
      (s) =>
        `<span class="promo-particle" style="--px:${s.x}px;--py:${s.y}px;--pr:${s.rot}deg;--ps:${s.scale};--pd:${s.delay}ms">${particleGlyph(s.kind, s.color)}</span>`,
    )
    .join('')}</div>`;
}

/** Act I stamp-impact burst of golden feathers & loose Heaven HR paperwork. */
export function renderStampBurstHtml(): string {
  const items: readonly BurstSpec[] = [
    { x: -165, y: -62, rot: -48, delay: 0, scale: 1.05, kind: 'feather', color: '#ffe580' },
    { x: 170, y: -58, rot: 46, delay: 20, scale: 1.0, kind: 'feather', color: '#fff8de' },
    { x: -195, y: 24, rot: -22, delay: 30, scale: 0.92, kind: 'paper', color: '#fff8e8' },
    { x: 192, y: 30, rot: 36, delay: 15, scale: 0.95, kind: 'paper', color: '#f7e6bf' },
    { x: -120, y: -110, rot: -32, delay: 25, scale: 0.9, kind: 'star', color: '#ffd84d' },
    { x: 128, y: -108, rot: 28, delay: 35, scale: 0.92, kind: 'star', color: '#ff6a52' },
    { x: -135, y: 84, rot: 40, delay: 40, scale: 0.85, kind: 'feather', color: '#ffd24a' },
    { x: 142, y: 80, rot: -36, delay: 10, scale: 0.88, kind: 'paper', color: '#fff2d6' },
  ];
  return `<div class="promo-stamp-burst" aria-hidden="true">${items
    .map(
      (s) =>
        `<span class="promo-particle" style="--px:${s.x}px;--py:${s.y}px;--pr:${s.rot}deg;--ps:${s.scale};--pd:${s.delay}ms">${particleGlyph(s.kind, s.color)}</span>`,
    )
    .join('')}</div>`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

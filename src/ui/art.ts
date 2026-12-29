import type { AuditorAbilityKind } from '../sim/auditor-shift';
import type { GameMode, LevelEntry, MountainPosterTheme } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import type { challenges } from './challenges';

/** Keep small silhouettes legible on both snow and dark soil. */
// CSS consumes these URLs from a bundled stylesheet one directory below the page.
export const art =
  typeof document !== 'undefined' && import.meta.env
    ? new URL(`${import.meta.env.BASE_URL}assets/heaven/`, document.baseURI).href
    : '';

const drawings: Record<PowerKind, string> = {
  gust: `<path fill="white" d="M3 30Q13 19 29 19C23 2 54 -1 55 13Q56 23 42 26L19 29Q35 25 39 34C49 49 21 49 26 36Q28 32 32 36Q33 39 30 39Q34 42 35 37Q36 30 3 35L15 30Z"/>
    <path fill="none" d="M13 24Q47 22 48 14Q48 8 40 11Q36 16 42 15M19 39L6 41"/>
    <path fill="#b6dc42" d="M7 16Q9 7 20 8Q16 17 7 16M47 36L60 28Q60 38 47 36"/> `,
  earth: `<path fill="#ae6136" d="M6 20L32 10L58 18L48 36L28 45L14 38Z"/>
    <path fill="#703d30" d="M28 45L30 29L58 18L48 36Z"/>
    <path fill="#b6df42" d="M3 21L9 15L6 11L18 14L23 8L26 13L38 10L46 5L45 12L61 15L55 24L51 21L44 28L40 25L30 33L24 27L20 31L14 24L11 27Z"/>
    <path d="M4 30L8 38M56 37L60 31M28 6V2M33 6L36 2"/> `,
  boulder: `<path fill="#b5a89e" d="M8 27L19 12L39 6L54 21L49 36L26 43L12 38Z"/>
    <path fill="#756967" d="M26 43L32 25L54 21L49 36Z"/>
    <path fill="#fff2d4" d="M8 27L19 12L39 6L33 13L20 18Z"/>
    <path d="M32 25L25 20M11 6L7 15M23 3L21 6M55 5L51 12M60 14L57 19M6 35L2 32M54 42L60 36"/> `,
  nimbus: `<path fill="#ffd966" d="M8 34Q6 24 16 22Q20 11 33 12Q44 12 48 22Q58 23 56 34Q55 43 44 43H18Q8 43 8 34Z"/>
    <path fill="#fffbf0" d="M11 33Q10 25 18 24Q22 15 33 15Q42 15 46 24Q54 25 53 33Q52 39 43 39H19Q11 39 11 33Z"/>
    <path stroke="none" fill="#d9ecfa" d="M14 35Q20 39 44 39Q51 39 52 34Q44 36 22 36Q16 36 14 35Z"/>
    <path fill="#ffd966" d="M32 5L41 15H35V24H29V15H23Z"/> `,
  tether: `<path fill="none" stroke="#ffd84d" stroke-width="4.5" d="M32 16Q28 30 16 40"/>
    <path fill="none" stroke="#141a32" stroke-width="2.2" d="M32 16Q28 30 16 40"/>
    <ellipse cx="34" cy="13" rx="16" ry="6.5" fill="none" stroke="#ffd84d" stroke-width="7"/>
    <ellipse cx="34" cy="13" rx="16" ry="6.5" fill="none" stroke="#141a32" stroke-width="2.4"/>
    <circle cx="15" cy="40" r="5" fill="#fff2b0"/> `,
  chrono: `<circle cx="32" cy="24" r="18" fill="#62f0ff" fill-opacity=".34" stroke="#ffd84d" stroke-width="5"/>
    <circle cx="32" cy="24" r="18" fill="none" stroke="#141a32" stroke-width="2.4"/>
    <path fill="#ffd84d" d="M23 11H41L34 22L41 37H23L30 22Z"/>
    <path fill="#fff3b8" stroke="none" d="M27 13.5H37L32 21Z"/>
    <path fill="#62f0ff" stroke="none" d="M32 26L37 34.5H27Z"/>
    <path fill="none" d="M21 11H43M21 37H43"/> `,
};

export function icon(power: PowerKind) {
  return `<svg data-power="${power}" aria-hidden="true" viewBox="0 0 64 48" stroke="#141a32" stroke-width="2.6"
    stroke-linejoin="round" stroke-linecap="round">${drawings[power]}</svg>`;
}

const auditorDrawings: Record<AuditorAbilityKind, string> = {
  crosswind: `<path fill="#ff6b6b" d="M61 28Q51 17 35 17C41 2 11 1 10 14Q9 24 23 26L45 29Q29 25 25 34C16 48 43 48 38 36Q36 32 32 36Q31 39 34 39Q30 42 29 37Q28 30 61 35L49 29Z"/>
    <path fill="none" stroke="#fff3e6" stroke-width="2.2" d="M50 23Q18 21 17 14Q17 9 24 12"/>
    <path fill="#ffd447" d="M5 24L14 19V29Z"/>
    <path fill="#ffd447" d="M46 10L57 6L52 16Z"/>`,
  lure: `<rect x="29" y="26" width="6" height="19" rx="2" fill="#a86336"/>
    <g transform="rotate(-5 32 19)">
      <rect x="8" y="6" width="48" height="24" rx="5" fill="#fff4d6"/>
      <rect x="11" y="9" width="42" height="18" rx="3" fill="none" stroke="#d93636" stroke-width="2" stroke-dasharray="4 2"/>
      <path fill="#e63946" stroke="#141a32" stroke-width="2" d="M32 23C25 18 23 13 27 11.5C29.5 10.6 31.2 12 32 13.6C32.8 12 34.5 10.6 37 11.5C41 13 39 18 32 23Z"/>
    </g>`,
  form27b: `<path fill="#8c3b2b" d="M27 6C27 3 37 3 37 6L36 17H28Z"/>
    <rect x="14" y="17" width="36" height="10" rx="4" fill="#d93636"/>
    <rect x="10" y="27" width="44" height="6" rx="2" fill="#4d191c"/>
    <rect x="12" y="35" width="40" height="9" rx="3" fill="#fff4e8" stroke="#c8221e" stroke-width="2.2"/>
    <text x="32" y="42.5" text-anchor="middle" stroke="none" fill="#c8221e" font-family="Lilita One, sans-serif" font-size="10" letter-spacing="0.8">27B</text>`,
};

export function auditorIcon(ability: AuditorAbilityKind) {
  return `<svg data-auditor-icon="${ability}" aria-hidden="true" viewBox="0 0 64 48" stroke="#141a32" stroke-width="2.6"
    stroke-linejoin="round" stroke-linecap="round">${auditorDrawings[ability]}</svg>`;
}

/** Inline SVG so the title lockup renders with the bundled Lilita One & Nunito fonts and animates cleanly. */
export function titleLogo() {
  return `<span class="sr-only">Keep Gary Alive</span>
    <svg class="title-logo" aria-hidden="true" viewBox="24 8 512 362" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="title-logo-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ff6a52"/>
          <stop offset="38%" stop-color="#ff6a52"/>
          <stop offset="38.5%" stop-color="#eb3f2b"/>
          <stop offset="100%" stop-color="#cc2b1d"/>
        </linearGradient>
      </defs>
      <g transform="translate(274 184) rotate(-2.5)">
        <g class="title-logo-board">
          <rect x="-228" y="-130" width="456" height="248" rx="18" fill="var(--ink)" transform="translate(8 12)"/>
          <rect x="-228" y="-130" width="456" height="248" rx="18" fill="#aa6036" stroke="var(--ink)" stroke-width="6"/>
          <rect x="-215" y="-117" width="430" height="222" rx="11" fill="var(--paper)" stroke="var(--ink)" stroke-width="5"/>
          <g transform="translate(0 -128)">
            <rect x="-56" y="-12" width="112" height="32" rx="8" fill="var(--ink)" transform="translate(2 4)"/>
            <rect x="-56" y="-12" width="112" height="32" rx="8" fill="var(--gold)" stroke="var(--ink)" stroke-width="5"/>
            <rect x="-46" y="-7" width="92" height="8" rx="4" fill="#ffe88a"/>
            <circle cx="-34" cy="4" r="4" fill="var(--ink)"/>
            <circle cx="34" cy="4" r="4" fill="var(--ink)"/>
          </g>
          <text x="-192" y="-82" class="title-logo-body" font-size="14" letter-spacing="3.5" fill="var(--ink)">HEAVEN HR</text>
          <text x="192" y="-82" text-anchor="end" class="title-logo-body" font-size="13" letter-spacing="1.5" fill="#914122">PRIORITY: HIGH</text>
          <line x1="-194" y1="-71" x2="194" y2="-71" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>
          <text x="-190" y="-16" class="title-logo-display" font-size="56" letter-spacing="2" fill="var(--ink)">KEEP</text>
          <text x="0" y="84" text-anchor="middle" class="title-logo-display" font-size="138" letter-spacing="-1"
                fill="var(--ink)" stroke="var(--ink)" stroke-width="15" transform="translate(4 6)">GARY</text>
          <text x="0" y="84" text-anchor="middle" class="title-logo-display" font-size="138" letter-spacing="-1"
                fill="url(#title-logo-red)" stroke="var(--ink)" stroke-width="11">GARY</text>
        </g>
      </g>
      <g transform="translate(474 42) rotate(16)">
        <g class="title-logo-halo">
          <ellipse cx="2" cy="5" rx="38" ry="12" fill="none" stroke="var(--ink)" stroke-width="16"/>
          <ellipse cx="0" cy="0" rx="38" ry="12" fill="none" stroke="var(--ink)" stroke-width="16"/>
          <ellipse cx="0" cy="0" rx="38" ry="12" fill="none" stroke="var(--gold)" stroke-width="8"/>
          <path d="M-22 -8 A 38 12 0 0 1 22 -7.5" fill="none" stroke="#fff3b0" stroke-width="3" stroke-linecap="round"/>
        </g>
      </g>
      <g transform="translate(342 296) rotate(-6)">
        <g class="title-logo-stamp">
          <rect x="-136" y="-43" width="272" height="84" rx="10" fill="var(--ink)" transform="translate(5 7)"/>
          <rect x="-136" y="-43" width="272" height="84" rx="10" fill="var(--gold)" stroke="var(--ink)" stroke-width="6"/>
          <rect x="-124" y="-32" width="248" height="62" rx="5" fill="var(--paper)" stroke="#b82920" stroke-width="4"/>
          <rect x="-118" y="-26" width="236" height="50" rx="3" fill="none" stroke="#b82920" stroke-width="2" stroke-dasharray="10 4"/>
          <text x="0" y="18" text-anchor="middle" class="title-logo-display" font-size="60" letter-spacing="5" fill="#b82920">ALIVE</text>
        </g>
      </g>
    </svg>`;
}

interface PosterTheme {
  skyTop: string;
  skyBottom: string;
  emblem: string;
  ridge: string;
  peak: string;
  ground: string;
  pine: string;
  pineCap: string;
}

const POSTER_THEMES: Record<MountainPosterTheme, PosterTheme> = {
  sunny: {
    skyTop: '#40c8f3',
    skyBottom: '#fff6bc',
    ridge: '#58b798',
    ground: '#c8ea58',
    pine: '#187968',
    pineCap: '#63c55b',
    emblem: `<path fill="#ffae26" d="M0 -43L10 -28L25 -36L26 -18L42 -12L30 1L42 14L25 18L24 36L9 28L-2 43L-11 28L-28 35L-27 17L-43 11L-30 -2L-41 -15L-24 -19L-22 -37L-9 -28Z"/>
      <circle r="29" fill="#ffe45a"/>
      <path stroke-width="5" d="M-10 -6v5M10 -6v5"/>
      <path fill="#ee5950" d="M-9 6Q0 9 10 5Q4 25 -9 6Z"/> `,
    peak: `<path fill="#91d54c" d="M29 170Q103 133 145 78Q192 20 235 79Q265 131 352 169Z"/>
      <path stroke="none" fill="#51ad58" d="M187 52Q214 48 234 81Q267 137 350 170H250Q185 135 212 90Q217 67 187 52Z"/>`,
  },
  storm: {
    skyTop: '#7162bd',
    skyBottom: '#ffad99',
    ridge: '#665e9d',
    ground: '#ccedff',
    pine: '#345580',
    pineCap: '#fff',
    emblem: `<path fill="#484471" d="M-40 16C-72 14 -54 -21 -36 -14C-31 -46 10 -48 21 -24Q45 -29 43 -9C71 -6 59 22 37 17Z"/>
      <path fill="#ffe245" d="M-26 16L-42 42H-28L-37 66L-3 33H-17L-7 16Z"/>
      <path fill="none" d="M-18 -15L-5 -8M18 -15L5 -8M-8 5Q0 -4 8 5"/>
      <path stroke="#fff" stroke-width="5" d="M-11 -7v2M11 -7v2"/> `,
    peak: `<path fill="#8985b4" d="M61 170L127 91L143 98L187 42L203 41L246 105L260 94L329 172Z"/>
      <path stroke="none" fill="#514f83" d="M199 46L246 107L260 96L325 170H226L201 97L217 106Z"/>
      <path fill="white" d="M143 98L187 42L203 41L246 105L212 84L203 96L186 73L174 92L170 81Z"/>`,
  },
  glacier: {
    skyTop: '#162552',
    skyBottom: '#65d6de',
    ridge: '#3a628d',
    ground: '#dff6ff',
    pine: '#1f5e6e',
    pineCap: '#f2fcff',
    emblem: `<path fill="none" stroke="#4cf5b5" stroke-width="11" opacity=".82" d="M-54 12Q-24 -28 6 -12T62 -22"/>
      <path fill="none" stroke="#9a6bff" stroke-width="7" opacity=".75" d="M-46 22Q-12 -14 18 -2T58 -10"/>
      <circle cx="-24" cy="-24" r="3" fill="#fff8d6" stroke="none"/>
      <circle cx="28" cy="-28" r="2.5" fill="#fff8d6" stroke="none"/>
      <circle cx="4" cy="14" r="2.2" fill="#fff8d6" stroke="none"/>`,
    peak: `<path fill="#6db5d8" d="M55 170L128 84L146 95L188 38L204 37L248 96L266 86L334 172Z"/>
      <path stroke="none" fill="#3a7aa3" d="M198 42L248 98L266 88L330 170H222L198 92L218 102Z"/>
      <path fill="#f2fcff" d="M146 95L188 38L204 37L248 96L215 76L203 90L188 68L174 88L166 78Z"/>`,
  },
  volcano: {
    skyTop: '#2a1a42',
    skyBottom: '#ff8a48',
    ridge: '#5c3c46',
    ground: '#2fa86a',
    pine: '#1c7554',
    pineCap: '#42c472',
    emblem: `<path fill="#ff6a1a" d="M-16 14Q-26 -14 -4 -26Q10 -40 24 -16Q34 -4 18 14Z"/>
      <path fill="#ffe05c" stroke="none" d="M-8 10Q-12 -6 2 -14Q12 -22 14 -6Q16 6 6 10Z"/>
      <circle cx="-26" cy="-18" r="4" fill="#ffd24a"/>
      <circle cx="28" cy="-22" r="3.5" fill="#ff7b24"/>`,
    peak: `<path fill="#4a3a48" d="M52 170L138 56H246L334 172Z"/>
      <path stroke="none" fill="#2d2330" d="M204 56H246L330 170H224Z"/>
      <path fill="#ff621a" d="M144 56H240L222 86L202 74L184 96L164 78Z"/>`,
  },
  desert: {
    skyTop: '#2e7ec6',
    skyBottom: '#ffdc96',
    ridge: '#c97c48',
    ground: '#ebba6c',
    pine: '#4d9448',
    pineCap: '#ffd24a',
    emblem: `<circle r="28" fill="#ffe45a"/>
      <circle r="37" fill="none" stroke="#ffd24a" stroke-width="4" stroke-dasharray="6 6"/>
      <path fill="none" stroke-width="3.5" d="M0 -22V0L14 9"/>`,
    peak: `<path fill="#dfa35b" d="M56 170L192 42L330 172Z"/>
      <path stroke="none" fill="#b46c3d" d="M192 42L330 172H214Z"/>
      <path fill="#ffe066" d="M164 68L192 42L220 68L192 75Z"/>`,
  },
  celestial: {
    skyTop: '#1c2f78',
    skyBottom: '#fff2b2',
    ridge: '#c6d6fa',
    ground: '#fffaf0',
    pine: '#e8be4a',
    pineCap: '#fff8d6',
    emblem: `<circle r="30" fill="#fff07a"/>
      <circle r="40" fill="none" stroke="#ffe46b" stroke-width="3.5" stroke-dasharray="8 6"/>
      <ellipse cx="0" cy="-2" rx="22" ry="7" fill="none" stroke="#fffdf5" stroke-width="3"/>`,
    peak: `<path fill="#faf7ef" d="M56 170L132 96H252L330 172Z"/>
      <path fill="#f2c952" d="M132 96L192 44L252 96Z"/>
      <path stroke="none" fill="#d8dff2" d="M192 44L252 96L328 170H210Z"/>`,
  },
};

/** A little trail poster for each mountain, with the same summit pennant. */
export function mountainPoster(entry: Pick<LevelEntry, 'id' | 'posterTheme'>) {
  const id = entry.id;
  const theme = POSTER_THEMES[entry.posterTheme];
  if (entry.posterTheme === 'celestial') {
    // Bespoke floating Art-Deco Sky-Campus card (no pine trees, distinct from Mirage's pyramid).
    return `<svg class="mountain-poster" aria-hidden="true" viewBox="0 0 360 168"
      stroke="#151930" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      <defs><linearGradient id="sky-${id}" x2="0" y2="1">
        <stop stop-color="#1a2456"/>
        <stop offset=".55" stop-color="#5c6aa8"/>
        <stop offset="1" stop-color="#ffe8b0"/>
      </linearGradient></defs>
      <path stroke="none" fill="#1a2456" d="M-400-200H760V1H-400Z"/>
      <path stroke="none" fill="url(#sky-${id})" d="M-400 0H760V168H-400Z"/>
      <path class="poster-clouds" fill="#fff" opacity=".68" stroke="none" d="M-5 92V68Q14 54 32 74Q54 64 66 86L120 92ZM244 72Q258 54 282 60Q296 36 320 52Q348 28 370 52V72Z"/>
      <g transform="translate(79 49)">
        <g class="poster-emblem">${theme.emblem}</g>
      </g>
      <path fill="#9ca8d6" stroke="none" opacity=".78" d="M22 146V84H42V68H60V84H78V146ZM278 146V74H296V56H316V74H336V146Z"/>
      <path class="poster-pennant" fill="#ff5042" d="M197 46V9Q211 16 233 9L226 20L234 28Q215 35 197 28"/>
      <!-- Stepped floating Sky-Campus Citadel & Vaulted Marble Archways -->
      <path fill="#263454" d="M116 140H268L244 166H140Z"/>
      <rect x="108" y="114" width="168" height="28" rx="4" fill="#fff4db"/>
      <rect x="108" y="128" width="168" height="14" fill="#263454"/>
      <rect x="136" y="76" width="112" height="38" rx="3" fill="#fff4db"/>
      <path fill="#f2c952" d="M158 76L192 42L226 76Z"/>
      <circle cx="192" cy="95" r="14" fill="#34747a"/>
      <!-- Billowing celestial cloud sea foreground -->
      <path fill="#fffaf0" d="M-400 140L-10 138Q46 112 104 142Q178 118 252 144Q312 114 374 142L760 130V370H-400Z"/>
    </svg>`;
  }
  const pines = [[9,174,1.35],[44,166,.85],[67,171,.6],[299,170,.8],[330,172,1.3],[355,166,.9]];
  return `<svg class="mountain-poster" aria-hidden="true" viewBox="0 0 360 168"
    stroke="#151930" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    <defs><linearGradient id="sky-${id}" x2="0" y2="1">
      <stop stop-color="${theme.skyTop}"/>
      <stop offset="1" stop-color="${theme.skyBottom}"/>
    </linearGradient></defs>
    <path stroke="none" fill="${theme.skyTop}" d="M-400-200H760V1H-400Z"/>
    <path stroke="none" fill="url(#sky-${id})" d="M-400 0H760V168H-400Z"/>
    <path class="poster-clouds" fill="#fff" opacity=".7" stroke="none" d="M-5 99V69Q12 54 26 77Q47 68 54 90L117 99ZM250 75Q262 56 283 62Q294 34 317 53Q348 25 370 53V75Z"/>
    <g transform="translate(79 49)">
      <g class="poster-emblem">${theme.emblem}</g>
    </g>
    <path fill="${theme.ridge}" stroke="none" d="M-400 90L0 123L42 108L73 120L138 58L192 116L277 50L327 99L360 83L760 100V168H-400Z"/>
    <path fill="#fff" stroke="none" d="M245 75L277 50L305 77L282 69L278 80L267 68Z"/>
    <path class="poster-pennant" fill="#ff5042" d="M197 53V10Q211 17 233 10L226 21L234 29Q215 36 197 29"/>
    ${theme.peak}
    <path fill="none" stroke="#302744" stroke-dasharray="4 7" d="M133 168C87 124 231 146 185 112S184 86 196 54"/>
    <path fill="${theme.ground}" d="M-400 130L-6 120Q55 120 113 160Q244 122 370 143L760 110V370H-400Z"/>
    ${pines.map(([x,y,s]) => `<g transform="translate(${x} ${y}) scale(${s})">
      <path fill="${theme.pine}" d="M-20 0L-8 -22H-16L-6 -40H-12L0 -65L13 -40H7L17 -22H10L22 0Z"/>
      <path stroke="none" fill="${theme.pineCap}" d="M-9 -42L0 -61L9 -42L0 -47Z"/></g>`).join('')}
  </svg>`;
}

export type ChallengeKey = (typeof challenges)[number][0];

const challengeEmblems: Record<ChallengeKey, string> = {
  // Cracked golden halo over a red beanie: one life.
  ironGary: `<ellipse cx="20" cy="7" rx="11" ry="3.8" fill="none" stroke="#ffc532" stroke-width="5"/>
    <path fill="none" stroke="#141a32" stroke-width="2" d="M17.5 4.2L15.5 7.5L18.2 8.6M23 3.6L24.8 6.6"/>
    <circle cx="20" cy="11.6" r="3.1" fill="#fff2d4"/>
    <path fill="#eb3f2b" d="M7.5 26Q8 15 20 14Q32 15 32.5 26Z"/>
    <path fill="none" stroke="#ff8a70" stroke-width="2" d="M11 23Q12 18 18 16.5"/>
    <rect x="6" y="24" width="28" height="7" rx="3.5" fill="#ff6a52"/>
    <path fill="none" stroke-width="2" d="M11 27.5V31M16 27.5V31M21 27.5V31M26 27.5V31M31 27.5V31"/>`,
  // Goofy mismatched cartoon eyes and a red exclamation spark.
  extraDumb: `<circle cx="12.5" cy="25" r="8" fill="#fff"/>
    <circle cx="11" cy="26" r="2.5" fill="#141a32"/>
    <circle cx="25.5" cy="25.5" r="6.2" fill="#fff"/>
    <circle cx="27.7" cy="24.4" r="2.8" fill="#141a32"/>
    <path fill="none" stroke="#eb3f2b" stroke-width="4.5" d="M33 4.5L29.5 12.5"/>
    <circle cx="28.3" cy="17" r="2.4" fill="#eb3f2b"/>`,
  // A hefty faceted boulder tumbling through a gust swirl.
  clumsyGod: `<path fill="none" stroke="#141a32" stroke-width="2.4" d="M4 13Q8 5 17 6M3 22Q2 31 10 35M25 36Q35 34 37 26"/>
    <path fill="none" stroke="#8fd8f2" stroke-width="2" d="M6 14Q10 8 17 8"/>
    <path fill="#b5a89e" d="M13 17L23 9L33 15L34 25L24 34L12 28Z"/>
    <path fill="#756967" d="M24 34L25 22L34 25Z"/>
    <path fill="#e9dfd2" d="M13 17L23 9L25 22L14 21Z"/>
    <path fill="none" stroke-width="2" d="M25 22L29 18M17 24L21 29M8 19L11 19"/>`,
  // A jittering red/cream Double Espresso mug with electric steam and speed lines.
  turboGary: `<path fill="none" stroke="#ffd84d" stroke-width="3.2" d="M14 10L10 5.5M20 8L18 2.8M26 10L30 5.5"/>
    <path fill="none" stroke="#141a32" stroke-width="1.4" d="M14.8 9L11.8 5.8M20 7.6L18.6 4M25.2 9L28.2 5.8"/>
    <path fill="#fff2d4" d="M27 16.5H31Q35 16.5 35 20.5Q35 24.5 31 24.5H27Z"/>
    <path fill="#eb3f2b" d="M9 14H27V26Q27 33 18 33Q9 33 9 26Z"/>
    <path fill="#fff2d4" d="M11.5 16.5H24.5V23.5Q24.5 27.5 18 27.5Q11.5 27.5 11.5 23.5Z"/>
    <path fill="#3b2418" d="M11.5 16.5H24.5V19.6Q21 21.4 18 19.8Q15 21.4 11.5 19.6Z"/>
    <path fill="#3b2418" d="M13 12.8Q15 10.5 17.2 12.8Q19.3 14.6 21.2 12.8Q23.4 10.5 25.5 12.8L25 15H12.8Z"/>
    <path fill="none" stroke="#8c2f1f" stroke-width="2" d="M18 22.5V27"/>
    <path fill="none" d="M3.5 15.5H7.5M2.8 21H7M4.5 26.5H8"/>`,
  // A golden Faith lightning bar being snipped by chunky steel Heaven HR scissors.
  tightFaith: `<path fill="none" stroke="#d9362b" stroke-width="2" stroke-dasharray="2.2 2.6" d="M20 4V36"/>
    <path fill="#ffd84d" d="M3.5 15.5L11 12.2L9.4 17L18 15.3L16.5 23.6L3.5 21Z"/>
    <path fill="#ffc532" d="M36.5 24.5L29 27.8L30.6 23L22 24.7L23.5 16.4L36.5 19Z"/>
    <path fill="#c9d8e4" d="M20 22L15 6.8L18.6 7.6L21.2 17.2Z"/>
    <path fill="#c9d8e4" d="M20 22L25 6.8L21.4 7.6L18.8 17.2Z"/>
    <circle cx="20" cy="21" r="2.2" fill="#8fa5b8"/>
    <path fill="none" stroke="#141a32" stroke-width="3" d="M18 23L13.5 27.5M22 23L26.5 27.5"/>
    <ellipse cx="12" cy="30.5" rx="3.5" ry="4.2" fill="#ffb43a"/>
    <ellipse cx="28" cy="30.5" rx="3.5" ry="4.2" fill="#ffb43a"/>
    <ellipse cx="12" cy="30.5" rx="1.3" ry="1.9" fill="#fff2d4"/>
    <ellipse cx="28" cy="30.5" rx="1.3" ry="1.9" fill="#fff2d4"/>`,
  // A puffy cartoon hiking boot floating off a tiny curved cratered moon arc.
  lowGravity: `<path fill="#ffd84d" d="M7.5 6.5L8.8 9.6L11.8 10.8L8.8 12L7.5 15L6.2 12L3.2 10.8L6.2 9.6Z"/>
    <path fill="#ffd84d" d="M32.5 5L33.5 7.2L35.7 8.2L33.5 9.2L32.5 11.4L31.5 9.2L29.3 8.2L31.5 7.2Z"/>
    <path fill="#8a5a3c" d="M10 13.5H15V21.5L22 23.5Q26 24.5 26 28.5H12Q9 27.5 9 23.5Z"/>
    <path fill="#b9784e" d="M11.5 15H15V20.5L10.8 19.3Z"/>
    <path fill="#fff2d4" d="M9.5 26.5H24.8Q25.4 28.8 22.4 29.2H11.5Q9.5 28.8 9.5 26.5Z"/>
    <path fill="none" stroke-width="2" d="M10.2 18.2H14M10.2 21H14.4"/>
    <path fill="none" stroke="#7bd3ff" stroke-width="2.2" d="M30.5 18V13.2M28 15.5L30.5 12.8L33 15.5"/>
    <path fill="none" stroke="#7bd3ff" stroke-width="2.2" d="M19.5 14.5V9.8M17 12.2L19.5 9.5L22 12.2"/>
    <path fill="#d9d3c7" d="M4 36Q12 29 20 33.5Q28 29 36 36Z"/>
    <circle cx="11" cy="34.6" r="1.4" fill="#9d9588"/>
    <circle cx="27.5" cy="33.4" r="1.6" fill="#9d9588"/>
    <circle cx="20.5" cy="36.5" r="1.1" fill="#9d9588"/>`,
};

/** Custom 40×40 Heaven HR emblem for each challenge assignment card. */
export function challengeIcon(key: ChallengeKey) {
  return `<svg viewBox="0 0 40 40" aria-hidden="true" stroke="#141a32" stroke-width="2.4"
    stroke-linejoin="round" stroke-linecap="round" fill="none">${challengeEmblems[key]}</svg>`;
}

const modeEmblems: Record<GameMode, string> = {
  // Bright morning sun over a rolling green meadow hill + puffy cloud.
  casual: `<circle cx="15" cy="14" r="6.5" fill="#ffe14d"/>
    <path d="M15 4.5V6.5M23.5 14H25.5M4.5 14H6.5M8.2 7.2L9.6 8.6M21.8 7.2L20.4 8.6" stroke-width="2.1"/>
    <path fill="#ffffff" d="M21 20h10.5a3.5 3.5 0 0 0 .3-7 4.4 4.4 0 0 0-8.1-1.3A3.1 3.1 0 0 0 21 20Z"/>
    <path fill="#8fd645" d="M3 33Q12 21 22 26Q29 22 37 33Z"/>
    <path fill="#52b254" stroke="none" d="M20 26Q28 23 36 32.5H24Q21 29 20 26Z"/>`,
  // Blazing setting sun with crisp horizontal speed streaks over a dusk ridge.
  sprint: `<path fill="#ff6a2b" d="M10 25a11 11 0 0 1 22 0Z"/>
    <path fill="#ffd94a" stroke="none" d="M14.5 25a6.5 6.5 0 0 1 13 0Z"/>
    <path d="M4 13H12M2 18.5H9.5M5 24H10" stroke="#ffe478" stroke-width="2.6"/>
    <path d="M4 13H12M2 18.5H9.5" stroke="#141a32" stroke-width="1.2" opacity=".45"/>
    <path fill="#4a3166" d="M3 33L13 24L20 28L28 21L37 33Z"/>
    <path d="M21 7.5L22.2 10.5M28.5 9.5L26.8 12M13.5 9.5L15.2 12" stroke-width="2.1"/>`,
};

/** Compact 40×40 Heaven HR mode emblem for Casual Stroll vs. Sunset Sprint. */
export function modeIcon(mode: GameMode) {
  return `<svg class="mode-emblem" viewBox="0 0 40 40" aria-hidden="true" stroke="#141a32" stroke-width="2.3"
    stroke-linejoin="round" stroke-linecap="round" fill="none">${modeEmblems[mode]}</svg>`;
}

/** Tiny 18×18 rule badge for Official (1-life medal star) vs. Practice (checkpoint flag). */
export function sprintRuleIcon(official: boolean) {
  const body = official
    ? `<path fill="#ffd84d" d="M9 2.2l2.1 4.1 4.5.7-3.2 3.2.7 4.5L9 12.6l-4.1 2.1.7-4.5L2.4 7l4.5-.7Z"/>`
    : `<path d="M4.5 15.5V3.5"/><path fill="#7bd3ff" d="M4.5 3.5h9.5l-2.2 3.2 2.2 3.2H4.5Z"/>`;
  return `<svg class="rule-emblem" viewBox="0 0 18 18" aria-hidden="true" stroke="#141a32" stroke-width="1.8"
    stroke-linejoin="round" stroke-linecap="round" fill="none">${body}</svg>`;
}

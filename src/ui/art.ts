/** Keep small silhouettes legible on both snow and dark soil. */
// CSS consumes these URLs from a bundled stylesheet one directory below the page.
export const art = new URL(`${import.meta.env.BASE_URL}assets/heaven/`, document.baseURI).href;

const drawings = {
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
};

export function icon(power: keyof typeof drawings) {
  return `<svg data-power="${power}" aria-hidden="true" viewBox="0 0 64 48" stroke="#141a32" stroke-width="2.6"
    stroke-linejoin="round" stroke-linecap="round">${drawings[power]}</svg>`;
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
      <g transform="translate(474 42) rotate(16)">
        <g class="title-logo-halo">
          <ellipse cx="2" cy="5" rx="38" ry="12" fill="none" stroke="var(--ink)" stroke-width="16"/>
          <ellipse cx="0" cy="0" rx="38" ry="12" fill="none" stroke="var(--ink)" stroke-width="16"/>
          <ellipse cx="0" cy="0" rx="38" ry="12" fill="none" stroke="var(--gold)" stroke-width="8"/>
          <path d="M-22 -8 A 38 12 0 0 1 22 -7.5" fill="none" stroke="#fff3b0" stroke-width="3" stroke-linecap="round"/>
        </g>
      </g>
      <g transform="translate(342 296) rotate(-6)">
        <rect x="-136" y="-43" width="272" height="84" rx="10" fill="var(--ink)" transform="translate(5 7)"/>
        <rect x="-136" y="-43" width="272" height="84" rx="10" fill="var(--gold)" stroke="var(--ink)" stroke-width="6"/>
        <rect x="-124" y="-32" width="248" height="62" rx="5" fill="var(--paper)" stroke="#b82920" stroke-width="4"/>
        <rect x="-118" y="-26" width="236" height="50" rx="3" fill="none" stroke="#b82920" stroke-width="2" stroke-dasharray="10 4"/>
        <text x="0" y="18" text-anchor="middle" class="title-logo-display" font-size="60" letter-spacing="5" fill="#b82920">ALIVE</text>
      </g>
    </svg>`;
}

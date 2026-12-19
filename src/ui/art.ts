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

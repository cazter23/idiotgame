import { GARY_SKIN_META, getSkinSwatch, type HatIconKind, type SkinSwatch } from '../../sim/gary-skin-meta';
import type { GarySkinId } from '../../sim/citations';
import { renderSkinHatParts } from '../wardrobe-icons';

export interface GaryLook {
  readonly skinId: GarySkinId;
  readonly swatch: SkinSwatch;
  readonly hatIcon: HatIconKind;
}

export function px(value: number): string {
  return value.toFixed(1);
}

const POSTER_HAT_FIT: Record<HatIconKind, { dy: number; scale: number }> = {
  marmot: { dy: -20.5, scale: 1.48 },
  beanie: { dy: -20.5, scale: 1.48 },
  goggles: { dy: -20.5, scale: 1.48 },
  crashHelmet: { dy: -19.5, scale: 1.48 },
  hardHat: { dy: -20.5, scale: 1.46 },
  stuntHelmet: { dy: -19.5, scale: 1.48 },
  pithHelmet: { dy: -20.5, scale: 1.48 },
  tikiHeadband: { dy: -20.5, scale: 1.46 },
  halo: { dy: -21, scale: 1.48 },
  bucket: { dy: -20, scale: 1.42 },
  wizard: { dy: -20.5, scale: 1.42 },
  tinfoil: { dy: -20, scale: 1.38 },
  cloud: { dy: -20.5, scale: 1.3 },
  desertHood: { dy: -20.5, scale: 1.46 },
  execCap: { dy: -20.5, scale: 1.46 },
  veil: { dy: 0, scale: 1 },
};

/** Poster-fitted beekeeper hat + sheer veil draping softly across Gary's face down to his collar. */
function posterBeekeeperHat(swatch: SkinSwatch, headCx: number, headCy: number, scale: number): string {
  return `<g class="lp-gary-hat" data-hat="veil" transform="translate(${headCx} ${headCy}) scale(${scale})" fill="none" stroke="#151930" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round">
    <!-- Sheer mesh veil draping over Gary's face to his collar (keeps eyes & grin readable) -->
    <path d="M-21 -7C-23 10 -16 21 0 21C16 21 23 10 21 -7Z" fill="${swatch.shirt}" fill-opacity=".34" stroke="none"/>
    <path d="M-20 -7C-22 9 -15 20 0 20C15 20 22 9 20 -7" stroke="#151930" stroke-width="2" opacity=".72"/>
    <path d="M-16 2H16M-13 10H13M-6 -6L-7 19M6 -6L7 19" stroke="${swatch.shirt}" stroke-width="1.2" opacity=".48"/>
    <!-- Wide protective sun brim resting cleanly on his brow -->
    <ellipse cx="0" cy="-9" rx="28" ry="7.2" fill="${swatch.hat}"/>
    <!-- Rounded dome crown & hatband -->
    <path d="M-17 -10C-17 -24 -9 -31 0 -31C9 -31 17 -24 17 -10Z" fill="${swatch.hat}"/>
    <path d="M-16.5 -16C-6 -13 6 -13 16.5 -16L17 -10.5C6 -7.5 -6 -7.5 -17 -10.5Z" fill="${swatch.accent}"/>
  </g>`;
}

/** Fit the equipped skin's headwear snugly onto Gary's head center (headCx, headCy). */
export function hatOnHead(look: GaryLook, headCx: number, headCy: number, headScale = 1, rotate = 0): string {
  const { hatIcon } = look;
  let hat: string;
  if (hatIcon === 'veil') {
    hat = posterBeekeeperHat(look.swatch, headCx, headCy, headScale);
  } else {
    const fit = POSTER_HAT_FIT[hatIcon];
    const scale = fit.scale * headScale;
    const cx = headCx;
    const cy = headCy + fit.dy * headScale;
    const tx = cx - 22 * scale;
    const ty = cy - 22 * scale;
    const parts = renderSkinHatParts(hatIcon, look.swatch);
    hat = `<g class="lp-gary-hat" data-hat="${hatIcon}" fill="none" stroke="#151930" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" transform="translate(${px(tx)} ${px(ty)}) scale(${scale})">${parts}</g>`;
  }
  return rotate ? `<g transform="rotate(${rotate} ${headCx} ${headCy})">${hat}</g>` : hat;
}

/** Stylized cartoon Gary pointing enthusiastically uphill toward the sun. */
export function garyPointing(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-gary lp-gary-pointing" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="4" cy="54" rx="28" ry="6" fill="#151930" opacity=".2" stroke="none"/>
    <rect x="-26" y="-4" width="22" height="30" rx="7" fill="${swatch.hat}"/>
    <rect x="-24" y="-11" width="18" height="10" rx="5" fill="${swatch.accent}"/>
    <line x1="-22" y1="9" x2="-7" y2="9" stroke="#151930" stroke-width="2.5"/>
    <path fill="${swatch.shorts}" d="M-6 25L-11 45H0L4 27L12 45H23L15 24Z"/>
    <path fill="#5a3928" d="M-15 44H1Q4 44 4 49V53H-15Q-18 53 -17 48Z"/>
    <path fill="#5a3928" d="M10 44H27Q31 44 31 49V53H10Z"/>
    <path fill="${swatch.shirt}" d="M-10 -2Q4 -6 16 -1L19 26H-10Z"/>
    <path stroke="none" fill="#151930" opacity=".14" d="M6 0L16 -1L19 26H8Z"/>
    <path fill="${swatch.shirt}" d="M13 3L39 -18L44 -10L17 12Z"/>
    <circle cx="43" cy="-16" r="6" fill="#ffe4c4"/>
    <path fill="${swatch.shirt}" d="M-6 4L-18 19L-12 24L-1 10Z"/>
    <circle cx="6" cy="-22" r="20" fill="#ffe4c4"/>
    <path stroke="none" fill="#f3cfa7" d="M-12 -18Q-10 -4 8 -4Q20 -4 23 -15Q13 -8 2 -9Q-7 -10 -12 -18Z"/>
    <circle cx="11" cy="-21" r="2.6" fill="#151930" stroke="none"/>
    <circle cx="20" cy="-22" r="2.4" fill="#151930" stroke="none"/>
    <circle cx="7" cy="-16" r="3" fill="#ff8f80" opacity=".6" stroke="none"/>
    <path fill="#d64a42" d="M10 -13Q17 -10 22 -14Q19 -4 10 -13Z"/>
    ${hatOnHead(look, 6, -22, 1)}
  </g>`;
}

/** Stylized cartoon Gary leaning into alpine wind with his skin's headwear swept into the gale. */
export function garyWindy(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch, skinId } = look;
  const sweptTail = skinId === 'classic'
    ? `<path fill="${swatch.hat}" d="M-8 -45Q-25 -52 -35 -45Q-24 -34 -8 -36Z"/>
       <circle cx="-37" cy="-44" r="6.5" fill="${swatch.shirt}"/>`
    : '';
  return `<g class="lp-gary lp-gary-windy" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="2" cy="54" rx="28" ry="6" fill="#151930" opacity=".25" stroke="none"/>
    <g transform="rotate(11)">
      <rect x="-27" y="-3" width="22" height="29" rx="7" fill="${swatch.hat}"/>
      <rect x="-25" y="-10" width="18" height="10" rx="5" fill="${swatch.accent}"/>
      <path fill="${swatch.shorts}" d="M-7 24L-17 44H-6L3 27L11 45H23L14 23Z"/>
      <path fill="#5a3928" d="M-21 43H-5Q-2 43 -2 48V52H-21Q-24 52 -23 47Z"/>
      <path fill="#5a3928" d="M10 44H27Q31 44 31 49V53H10Z"/>
      <path fill="${swatch.shirt}" d="M-10 -2Q4 -6 16 -1L18 25H-10Z"/>
      <path fill="${swatch.accent}" d="M-3 -3Q-23 -15 -42 -11L-37 -3Q-19 -5 -2 2Z"/>
      <path fill="${swatch.shirt}" d="M13 3L35 -8L38 0L16 11Z"/>
      <circle cx="38" cy="-5" r="5.5" fill="#ffe4c4"/>
      <path fill="${swatch.shirt}" d="M-6 5L-19 19L-13 24L-1 10Z"/>
      <circle cx="7" cy="-22" r="20" fill="#ffe4c4"/>
      <path stroke="none" fill="#e6c39c" d="M-12 -18Q-9 -4 8 -4Q20 -4 23 -15Q13 -8 2 -9Q-7 -10 -12 -18Z"/>
      <path fill="none" stroke="#151930" stroke-width="2.8" d="M9 -23L15 -21M18 -23L24 -22"/>
      <circle cx="13" cy="-19" r="2.2" fill="#151930" stroke="none"/>
      <circle cx="21" cy="-20" r="2.2" fill="#151930" stroke="none"/>
      <ellipse cx="17" cy="-11" rx="4.5" ry="3" fill="#d64a42"/>
      ${sweptTail}
      ${hatOnHead(look, 7, -22, 1, -8)}
    </g>
  </g>`;
}

/** A cutout from the expedition artwork for the field kit and awards ceremony. */
export function fieldGary(skinId: GarySkinId, falling = false) {
  const look = { skinId, swatch: getSkinSwatch(skinId), hatIcon: GARY_SKIN_META[skinId].hatIcon };
  return `<svg class="field-gary" viewBox="-60 -76 125 140" aria-hidden="true" stroke="#151930" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    ${(falling ? garyWindy : garyPointing)(0, 0, 1, look)}</svg>`;
}

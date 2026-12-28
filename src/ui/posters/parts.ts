import { GARY_SKIN_META, getSkinSwatch, type HatIconKind, type SkinSwatch } from '../../sim/gary-skin-meta';
import type { GarySkinId } from '../../sim/citations';
import type { GameMode, LevelEntry } from '../../sim/level';
import { renderSkinHatParts } from '../wardrobe-icons';

export interface LevelPosterOptions {
  readonly skinId?: GarySkinId;
  readonly mode?: GameMode;
  readonly variant?: number;
}

export interface GaryLook {
  readonly skinId: GarySkinId;
  readonly swatch: SkinSwatch;
  readonly hatIcon: HatIconKind;
}

export interface PosterContext {
  readonly skinId: GarySkinId;
  readonly mode: GameMode;
  readonly variant: number;
  readonly look: GaryLook;
}

export type PosterEntry = Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>;

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function normalizeVariant(variant: number | undefined): number {
  const value = variant === undefined || !Number.isFinite(variant) ? 0 : Math.trunc(variant);
  return ((value % 3) + 3) % 3;
}

export function px(value: number): string {
  return value.toFixed(1);
}

/* ── Distinct tree silhouettes (one family per mountain) ───────────────────── */

export function pineTree(x: number, y: number, scale: number, fill: string, cap: string, trunk = '#5a392a'): string {
  return `<g class="lp-tree lp-pine" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-5" y="-12" width="10" height="16" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M-28 -8L-10 -34H-20L-6 -58H-15L0 -88L15 -58H6L20 -34H10L28 -8Z"/>
    <path stroke="none" fill="${cap}" d="M-12 -60L0 -83L12 -60L0 -66Z"/>
    <path stroke="none" fill="${cap}" opacity=".55" d="M-18 -36L0 -55L18 -36L0 -43Z"/>
  </g>`;
}

/** Layered snow-crusted spruce silhouette for the retro Glacier poster. */
export function snowSpruce(x: number, y: number, scale: number, fill: string, cap: string, trunk = '#24304a'): string {
  return `<g class="lp-tree lp-spruce" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-4" y="-10" width="8" height="14" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M0 -104L-24 -54H-12L-32 -18H-14L-38 4H38L14 -18H32L12 -54H24Z"/>
    <path stroke="none" fill="${cap}" d="M0 -104L-16 -68L0 -76L16 -68ZM-14 -54L-24 -26L-4 -36L10 -30L22 -50ZM-18 -18L-30 0H-6L4 -8L18 -2L28 -18Z"/>
  </g>`;
}

/** Curving tropical coconut palm with ringed bark, arched notched fronds, and coconuts for Mt. Sizzle. */
export function tropicalPalm(
  x: number,
  y: number,
  scale: number,
  lean: 1 | -1,
  frondFill = '#1b8559',
  frondLight = '#4bd47a',
  trunk = '#7c4e2e',
): string {
  const flipAttr = lean < 0 ? ' transform="scale(-1 1)"' : '';
  return `<g class="lp-tree lp-palm" transform="translate(${x} ${y}) scale(${scale})">
    <g${flipAttr}>
      <!-- Gently curving ringed trunk -->
      <path fill="${trunk}" d="M-8 6Q-10 -44 6 -94Q13 -114 22 -128L31 -123Q21 -106 16 -88Q4 -42 8 6Z"/>
      <path stroke="none" fill="#a86f43" opacity=".52" d="M-4 4Q-5 -42 9 -90Q15 -108 23 -124L27 -122Q19 -106 14 -88Q1 -42 3 4Z"/>
      <path fill="none" stroke="#151930" stroke-width="2.2" opacity=".55" d="M-5 -14Q1 -16 6 -13M-3 -34Q3 -36 8 -33M0 -54Q6 -56 11 -53M5 -74Q11 -76 15 -73M11 -94Q17 -96 20 -93M17 -112Q22 -114 25 -110"/>
      <!-- Arching notched tropical palm fronds radiating from crown (26, -126) -->
      <path fill="${frondFill}" d="M26 -126Q-4 -154 -44 -140Q-14 -134 -2 -124L-18 -120Q4 -116 26 -122Z"/>
      <path fill="${frondFill}" d="M26 -126Q-16 -132 -54 -100Q-24 -106 -6 -108L-22 -96Q2 -100 26 -118Z"/>
      <path fill="${frondFill}" d="M26 -126Q10 -168 -18 -178Q-4 -156 8 -140L-4 -154Q14 -142 26 -126Z"/>
      <path fill="${frondFill}" d="M26 -126Q44 -172 82 -162Q58 -150 42 -136L60 -144Q44 -132 28 -124Z"/>
      <path fill="${frondFill}" d="M26 -126Q64 -148 96 -114Q66 -120 48 -118L68 -108Q46 -112 28 -122Z"/>
      <path fill="${frondFill}" d="M26 -126Q58 -114 78 -78Q54 -92 40 -100L52 -84Q38 -98 26 -120Z"/>
      <path fill="${frondFill}" d="M26 -126Q0 -104 -18 -72Q2 -86 14 -98L4 -82Q16 -98 26 -120Z"/>
      <!-- Sunlit frond highlights -->
      <path stroke="none" fill="${frondLight}" opacity=".72" d="M26 -126Q42 -162 74 -157Q52 -148 34 -134ZM26 -126Q56 -140 86 -115Q60 -122 38 -122ZM26 -126Q0 -146 -34 -138Q-10 -134 14 -126Z"/>
      <!-- Coconut cluster tucked under crown -->
      <circle cx="20" cy="-118" r="6.5" fill="#6b3d20"/>
      <circle cx="31" cy="-117" r="6.5" fill="#593118"/>
      <circle cx="25" cy="-111" r="6" fill="#7a4726"/>
    </g>
  </g>`;
}

/* ── Shared skin-aware Gary helpers ────────────────────────────────────────── */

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

/** Brand-new Mt. Blunder pose: ecstatic Gary surfing a runaway ribbed honey barrel down the timber flume. */
export function garyBarrelSurfing(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-gary lp-gary-barrel" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Speed lines & splashing golden honey droplets trailing uphill -->
    <g fill="none" stroke="#fff0c4" stroke-width="3.6" stroke-linecap="round" opacity=".82">
      <path d="M-98 -30L-58 -20M-108 -10L-66 -2M-90 12L-58 18"/>
    </g>
    <g fill="#ffbc2e" stroke="#151930" stroke-width="2.2">
      <path d="M-54 14Q-68 10 -66 22Q-58 26 -54 14Z"/>
      <circle cx="-78" cy="6" r="4.5"/>
      <circle cx="-46" cy="40" r="3.8"/>
      <path d="M36 44Q48 36 52 46Q42 54 36 44Z"/>
    </g>
    <g transform="rotate(14 0 18)">
      <!-- Rolling wooden honey barrel with iron hoops & oozing golden honey crest -->
      <g class="lp-honey-barrel" transform="translate(0 38)">
        <ellipse cx="0" cy="24" rx="44" ry="10" fill="#151930" opacity=".24" stroke="none"/>
        <path fill="#8c5028" d="M-40 -14Q-50 4 -38 24H38Q50 4 40 -14Z"/>
        <ellipse cx="0" cy="-14" rx="40" ry="11" fill="#a86434"/>
        <!-- Stave lines -->
        <path fill="none" stroke="#4f2912" stroke-width="2.4" d="M-24 -6Q-30 8 -22 24M0 -3V24M24 -6Q30 8 22 24"/>
        <!-- Highlight & cel shadow across barrel belly -->
        <path stroke="none" fill="#c77e45" opacity=".48" d="M-32 -6Q-40 8 -30 22H-12Q-20 8 -14 -5Z"/>
        <path stroke="none" fill="#4f2912" opacity=".42" d="M16 -5Q24 8 18 23H36Q46 6 38 -10Z"/>
        <!-- Riveted dark-iron barrel hoops -->
        <path fill="none" stroke="#2c3142" stroke-width="6.5" d="M-42 -4Q0 4 42 -4M-42 15Q0 23 42 15"/>
        <path fill="none" stroke="#5d6885" stroke-width="1.8" d="M-36 -5Q0 2 36 -5"/>
        <!-- Oozing golden honey overflowing the cracked lid -->
        <path fill="#ffc532" d="M-30 -15Q-18 -24 -6 -16Q8 -24 22 -14Q30 -10 26 -2Q20 4 16 -6Q10 12 4 8Q-2 4 -4 -7Q-12 6 -18 2Q-22 -2 -20 -9Q-30 -6 -30 -15Z"/>
        <path fill="#fff3a8" stroke="none" opacity=".82" d="M-18 -16Q-8 -20 -2 -14Q-10 -12 -18 -16ZM10 -15Q18 -19 22 -13Q14 -12 10 -15Z"/>
        <!-- Hand-painted HONEY label badge on the front stave -->
        <rect x="-19" y="1" width="38" height="14" rx="3" fill="#fff0bd" stroke="#151930" stroke-width="2.2"/>
        <text x="0" y="11" text-anchor="middle" stroke="none" fill="#8a3d10" style="font: 900 8px/1 Nunito, system-ui, sans-serif; letter-spacing: .5px;">HONEY</text>
      </g>
      <!-- Gary balancing precariously atop the spinning barrel: wide bent knees, surfer arms, huge grin -->
      <!-- Backpack & flapping scarf -->
      <rect x="-28" y="-34" width="21" height="27" rx="7" fill="${swatch.hat}" transform="rotate(-14 -17 -20)"/>
      <rect x="-26" y="-41" width="17" height="10" rx="4.5" fill="${swatch.accent}" transform="rotate(-14 -17 -20)"/>
      <path fill="${swatch.accent}" d="M-6 -26Q-34 -42 -60 -32L-52 -21Q-28 -28 -4 -17Z"/>
      <!-- Wide bent surfer legs braced on the barrel rim -->
      <path fill="${swatch.shorts}" d="M-12 -1L-30 14L-24 27L-10 20L-4 8L8 18L26 24L30 12L14 -2Z"/>
      <path fill="#5a3928" d="M-32 21L-18 19Q-14 23 -18 28L-36 28Q-39 24 -32 21Z"/>
      <path fill="#5a3928" d="M22 18L36 16Q40 20 36 26L18 27Q16 22 22 18Z"/>
      <!-- Forward-leaning torso -->
      <path fill="${swatch.shirt}" d="M-12 -28Q4 -35 16 -27L18 1H-12Z"/>
      <path stroke="none" fill="#151930" opacity=".14" d="M6 -28L16 -27L18 1H8Z"/>
      <!-- Back arm thrown high for wild balance -->
      <path fill="${swatch.shirt}" d="M-10 -24L-38 -42L-32 -50L-4 -32Z"/>
      <circle cx="-39" cy="-46" r="6" fill="#ffe4c4"/>
      <!-- Lead arm flung forward-up holding a sticky finger of honey -->
      <path fill="${swatch.shirt}" d="M14 -26L44 -48L50 -39L18 -16Z"/>
      <circle cx="48" cy="-44" r="6.5" fill="#ffe4c4"/>
      <circle cx="52" cy="-50" r="3.4" fill="#ffc532" stroke="#151930" stroke-width="1.8"/>
      <!-- Ecstatic wide-eyed head -->
      <circle cx="6" cy="-48" r="20" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-12 -44Q-10 -30 8 -30Q20 -30 23 -41Q13 -34 2 -35Q-7 -36 -12 -44Z"/>
      <circle cx="11" cy="-49" r="3" fill="#151930" stroke="none"/>
      <circle cx="20" cy="-50" r="2.8" fill="#151930" stroke="none"/>
      <circle cx="10" cy="-50.5" r="1.1" fill="#fff" stroke="none"/>
      <circle cx="19" cy="-51.5" r="1.1" fill="#fff" stroke="none"/>
      <path fill="none" stroke="#151930" stroke-width="2.4" d="M6 -55Q11 -59 15 -55M17 -56Q21 -59 25 -56"/>
      <circle cx="4" cy="-42" r="3.4" fill="#ff8f80" opacity=".58" stroke="none"/>
      <path fill="#c43a32" d="M8 -40Q17 -35 24 -40Q21 -27 8 -33Q7 -37 8 -40Z"/>
      <path fill="#fff" stroke="none" d="M10 -39Q16 -37 22 -39L21 -36Q16 -35 11 -36Z"/>
      ${hatOnHead(look, 6, -48, 1, -7)}
    </g>
  </g>`;
}

/** Brand-new Mt. Mirage pose: Gary dangling gleefully sideways off a colossal golden clock hand. */
export function garyClockHanging(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-gary lp-gary-clock" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Tiny cyan Chrono sparkle trails beside kicking boots -->
    <g fill="none" stroke="#88fff2" stroke-width="3" stroke-linecap="round" opacity=".8">
      <path d="M-26 36Q-16 48 -4 50M-10 48Q4 56 16 54"/>
    </g>
    <g transform="rotate(26)">
      <!-- Hiking pack hanging down awkwardly off his back -->
      <rect x="-32" y="-12" width="23" height="29" rx="7" fill="${swatch.hat}" transform="rotate(-24 -20 2)"/>
      <rect x="-29" y="-19" width="17" height="10" rx="5" fill="${swatch.accent}" transform="rotate(-24 -20 2)"/>
      <!-- Scarf floating upwards in time-dilation drift -->
      <path fill="${swatch.accent}" d="M-6 -12Q-28 -30 -52 -24L-46 -13Q-24 -16 -2 -3Z"/>
      <!-- Both hands gripping tight right around (0, -56) on the clock hand bar! -->
      <path fill="${swatch.shirt}" d="M-10 -12L-14 -50L-5 -52L2 -10Z"/>
      <path fill="${swatch.shirt}" d="M10 -12L18 -48L26 -45L18 -6Z"/>
      <circle cx="-10" cy="-54" r="6" fill="#ffe4c4"/>
      <circle cx="21" cy="-50" r="6" fill="#ffe4c4"/>
      <!-- Dangling kicking shorts & chunky hiking boots -->
      <path fill="${swatch.shorts}" d="M-12 16L-26 38L-14 44L2 26L14 44L26 38L14 15Z"/>
      <path fill="#5a3928" d="M-32 36L-16 44Q-12 49 -18 52L-34 45Q-37 40 -32 36Z"/>
      <path fill="#5a3928" d="M12 40L28 34Q34 36 32 42L18 49Q11 48 12 40Z"/>
      <!-- Torso stretched vertically from hanging -->
      <path fill="${swatch.shirt}" d="M-12 -14Q4 -20 18 -12L16 18H-12Z"/>
      <path stroke="none" fill="#151930" opacity=".14" d="M6 -14L18 -12L16 18H6Z"/>
      <!-- Head tipped back grinning ear-to-ear straight at his own reflection! -->
      <circle cx="8" cy="-26" r="19.5" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-10 -22Q-7 -8 10 -8Q22 -8 25 -19Q15 -12 4 -13Q-5 -14 -10 -22Z"/>
      <circle cx="14" cy="-27" r="2.8" fill="#151930" stroke="none"/>
      <circle cx="22" cy="-28" r="2.6" fill="#151930" stroke="none"/>
      <circle cx="13" cy="-28.5" r="1" fill="#fff" stroke="none"/>
      <circle cx="21" cy="-29.5" r="1" fill="#fff" stroke="none"/>
      <circle cx="8" cy="-21" r="3.2" fill="#ff8f80" opacity=".58" stroke="none"/>
      <path fill="#c43a32" d="M11 -18Q19 -14 25 -18Q21 -7 11 -18Z"/>
      ${hatOnHead(look, 8, -26, 0.96, -12)}
    </g>
  </g>`;
}

/** Mid-air sledding Gary: wild wheelie angle, flying scarf, toboggan spraying alpine powder. */
export function garySledding(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-sled lp-gary-sledding" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="none" stroke="#fff6df" stroke-width="4" stroke-linecap="round" opacity=".84"
      d="M-86 24L-44 6M-98 10L-56 -8M-74 36L-42 22"/>
    <g fill="#ffffff" stroke="none" opacity=".9">
      <circle cx="-62" cy="30" r="8"/><circle cx="-80" cy="40" r="5.5"/><circle cx="-48" cy="38" r="6"/>
    </g>
    <g transform="rotate(-24 0 8)">
      <rect x="-29" y="-23" width="22" height="30" rx="7" fill="${swatch.hat}"/>
      <rect x="-27" y="-30" width="18" height="10" rx="5" fill="${swatch.accent}"/>
      <line x1="-25" y1="-10" x2="-10" y2="-10" stroke="#151930" stroke-width="2.5"/>
      <path fill="${swatch.accent}" d="M-4 -14Q-28 -30 -60 -20L-52 -10Q-24 -16 -2 -7Z"/>
      <path fill="#9b5f34" d="M-46 24Q-56 24 -54 32Q-50 28 -42 28H42Q60 28 70 10Q73 4 65 7Q56 20 38 20H-42Q-52 20 -54 26Z"/>
      <path fill="#c9854b" d="M-48 18H44Q58 18 68 2L74 7Q62 26 42 26H-46Q-52 26 -48 18Z"/>
      <path fill="none" stroke="#151930" stroke-width="2.4" d="M-39 15V24M-18 15V24M6 15V24M30 15V24"/>
      <path fill="none" stroke="#f1dca6" stroke-width="2" d="M-46 22Q0 19 46 15Q58 12 66 2"/>
      <path fill="${swatch.shorts}" d="M-4 6Q8 2 22 8L40 0Q46 6 40 14L18 22Q2 24 -8 16Z"/>
      <path fill="#5a3928" d="M34 3Q46 -3 55 3Q59 9 49 14L35 16Q28 10 34 3Z"/>
      <path fill="#4a2f22" stroke="none" d="M40 11H57Q60 11 59 16H40Z"/>
      <path fill="${swatch.shirt}" d="M-16 -18Q-2 -28 14 -22L18 8Q4 14 -12 10Z"/>
      <path stroke="none" fill="#151930" opacity=".14" d="M4 -23Q10 -21 14 -18L18 8Q10 11 6 10Z"/>
      <path fill="${swatch.shirt}" d="M-10 -14L-40 -34L-34 -42L-4 -22Z"/>
      <circle cx="-41" cy="-37" r="6" fill="#ffe4c4"/>
      <path fill="${swatch.shirt}" d="M10 -16L42 -38L47 -30L16 -8Z"/>
      <circle cx="45" cy="-35" r="6" fill="#ffe4c4"/>
      <circle cx="8" cy="-42" r="19.5" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-10 -39Q-8 -25 10 -25Q22 -25 25 -36Q15 -29 4 -30Q-5 -31 -10 -39Z"/>
      <circle cx="13" cy="-41" r="3.4" fill="#151930" stroke="none"/>
      <circle cx="22" cy="-42" r="3.2" fill="#151930" stroke="none"/>
      <circle cx="12" cy="-42.5" r="1.2" fill="#fff" stroke="none"/>
      <circle cx="21" cy="-43.5" r="1.2" fill="#fff" stroke="none"/>
      <path fill="none" stroke="#151930" stroke-width="2.6" d="M7 -48Q12 -52 17 -48M18 -49Q23 -52 27 -48"/>
      <ellipse cx="18" cy="-31" rx="8.5" ry="6.5" fill="#a8322a"/>
      <path fill="#ffe4c4" stroke="none" d="M14 -35Q18 -33 22 -35L21 -32Q18 -31 15 -32Z"/>
      <circle cx="6" cy="-35" r="3.2" fill="#ff8f80" opacity=".55" stroke="none"/>
      ${hatOnHead(look, 8, -42, 0.96, -12)}
    </g>
  </g>`;
}

/** Mid-swing Halo Tether Gary: soaring across a volcanic gorge with one hand gripping the glowing tether knot. */
export function garySwinging(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-gary lp-gary-swinging" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Swing motion-arc swooshes trailing behind -->
    <path fill="none" stroke="#ffe58a" stroke-width="3.6" stroke-linecap="round" opacity=".72"
      d="M-86 -12Q-60 22 -28 32M-96 4Q-66 36 -34 44M-72 -24Q-50 4 -24 14"/>
    <g transform="rotate(-14)">
      <!-- Backpack & trailing camp scarf -->
      <rect x="-28" y="-8" width="21" height="28" rx="7" fill="${swatch.hat}"/>
      <rect x="-26" y="-15" width="17" height="10" rx="5" fill="${swatch.accent}"/>
      <line x1="-24" y1="6" x2="-10" y2="6" stroke="#151930" stroke-width="2.4"/>
      <path fill="${swatch.accent}" d="M-4 -8Q-28 -16 -52 -6L-45 4Q-24 -4 -2 1Z"/>
      <!-- Kicked-back mid-air shorts & hiking boots -->
      <path fill="${swatch.shorts}" d="M-10 18L-30 34L-20 42L0 26L14 42L25 35L11 17Z"/>
      <path fill="#5a3928" d="M-36 30L-21 43Q-18 46 -22 50L-28 53L-42 40Q-44 36 -36 30Z"/>
      <path fill="#5a3928" d="M12 40L28 32Q33 30 35 35L37 40L19 49Q14 50 12 40Z"/>
      <!-- Torso -->
      <path fill="${swatch.shirt}" d="M-11 -6Q4 -11 16 -4L16 22H-11Z"/>
      <path stroke="none" fill="#151930" opacity=".14" d="M5 -5L16 -4L16 22H7Z"/>
      <!-- Trailing arm gripping the glowing Halo Tether knot overhead -->
      <path fill="${swatch.shirt}" d="M-4 -5L14 -42L22 -38L5 1Z"/>
      <circle cx="19" cy="-42" r="6" fill="#ffe4c4"/>
      <!-- Excited forward arm reaching toward the volcano & chomper berry -->
      <path fill="${swatch.shirt}" d="M13 0L40 -14L44 -6L16 9Z"/>
      <circle cx="43" cy="-11" r="6" fill="#ffe4c4"/>
      <!-- Expressive thrilled head -->
      <circle cx="4" cy="-24" r="19.5" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-13 -20Q-10 -6 6 -6Q18 -6 21 -17Q11 -10 1 -11Q-8 -12 -13 -20Z"/>
      <circle cx="10" cy="-24" r="2.9" fill="#151930" stroke="none"/>
      <circle cx="19" cy="-25" r="2.7" fill="#151930" stroke="none"/>
      <circle cx="9" cy="-25.5" r="1" fill="#fff" stroke="none"/>
      <circle cx="18" cy="-26.5" r="1" fill="#fff" stroke="none"/>
      <circle cx="5" cy="-18" r="3.2" fill="#ff8f80" opacity=".58" stroke="none"/>
      <ellipse cx="15" cy="-15" rx="7.5" ry="5.5" fill="#c43a32"/>
      <path fill="#ffe4c4" stroke="none" d="M11 -18Q15 -16 19 -18L18 -15Q15 -14 12 -15Z"/>
      ${hatOnHead(look, 4, -24, 0.98, 6)}
    </g>
  </g>`;
}

/* ── Poster landmark cast ──────────────────────────────────────────────────── */

export function friendlyBear(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="40" rx="28" ry="6" fill="#151930" opacity=".22" stroke="none"/>
    <path fill="#6d4732" d="M-18 -8L-36 -26L-26 -35L-10 -15Z"/>
    <circle cx="-33" cy="-31" r="7" fill="#6d4732"/>
    <ellipse cx="2" cy="14" rx="24" ry="26" fill="#7c5239"/>
    <ellipse cx="0" cy="18" rx="14" ry="17" fill="#a87956" stroke="none"/>
    <ellipse cx="-14" cy="36" rx="11" ry="7" fill="#6d4732"/>
    <ellipse cx="16" cy="36" rx="11" ry="7" fill="#6d4732"/>
    <circle cx="-12" cy="-28" r="8" fill="#6d4732"/>
    <circle cx="14" cy="-28" r="8" fill="#6d4732"/>
    <circle cx="1" cy="-14" r="19" fill="#7c5239"/>
    <ellipse cx="-2" cy="-9" rx="10" ry="7.5" fill="#d9b48c" stroke="none"/>
    <ellipse cx="-3" cy="-12" rx="4" ry="2.8" fill="#151930" stroke="none"/>
    <circle cx="-7" cy="-18" r="2.2" fill="#151930" stroke="none"/>
    <circle cx="6" cy="-18" r="2.2" fill="#151930" stroke="none"/>
    <path fill="#6d4732" d="M18 -4L31 12L22 19L12 4Z"/>
  </g>`;
}

export function hangingHive(x: number, y: number): string {
  return `<g transform="translate(${x} ${y})">
    <path fill="#3b2f45" d="M90 -56Q30 -44 -20 -46Q-52 -47 -78 -36L-74 -26Q-46 -35 -18 -34Q34 -32 94 -42Z"/>
    <line x1="-18" y1="-36" x2="-18" y2="-16" stroke="#151930" stroke-width="3.5"/>
    <g class="lp-beehive">
      <ellipse cx="-18" cy="-4" rx="18" ry="11" fill="#f7b72a"/>
      <ellipse cx="-18" cy="9" rx="26" ry="13" fill="#ffca42"/>
      <ellipse cx="-18" cy="23" rx="24" ry="12" fill="#f0a81e"/>
      <ellipse cx="-18" cy="35" rx="15" ry="9" fill="#d98d16"/>
      <ellipse cx="-18" cy="18" rx="6" ry="7" fill="#3a2417"/>
    </g>
    <g class="lp-bees">
      <g transform="translate(-58 8)">
        <ellipse rx="7" ry="4.5" fill="#ffd94a"/>
        <line x1="-2" y1="-4" x2="-2" y2="4" stroke="#151930" stroke-width="2"/>
        <line x1="2" y1="-4" x2="2" y2="4" stroke="#151930" stroke-width="2"/>
        <ellipse cx="-1" cy="-6" rx="4" ry="2.5" fill="#fff" opacity=".85" stroke-width="1.5"/>
      </g>
      <g transform="translate(26 -2)">
        <ellipse rx="6.5" ry="4" fill="#ffd94a"/>
        <line x1="-1" y1="-4" x2="-1" y2="4" stroke="#151930" stroke-width="2"/>
        <ellipse cx="1" cy="-5.5" rx="3.5" ry="2.2" fill="#fff" opacity=".85" stroke-width="1.5"/>
      </g>
      <g transform="translate(-44 44)">
        <ellipse rx="6" ry="3.8" fill="#ffd94a"/>
        <line x1="0" y1="-3.5" x2="0" y2="3.5" stroke="#151930" stroke-width="2"/>
        <ellipse cx="0" cy="-5" rx="3.5" ry="2" fill="#fff" opacity=".85" stroke-width="1.5"/>
      </g>
    </g>
  </g>`;
}

export function baseCampSign(x: number, y: number): string {
  return `<g class="lp-basecamp-sign" transform="translate(${x} ${y})">
    <rect x="-5" y="-122" width="10" height="122" rx="3" fill="#7a4d2b"/>
    <path stroke="none" fill="#a06a3c" opacity=".55" d="M-4 -118H2V-4H-4Z"/>
    <g transform="translate(2 -108) rotate(-2)">
      <path fill="#f6d58a" d="M-70 -24H70L86 0L70 24H-70Z"/>
      <text x="-56" y="7" stroke="none" fill="#151930" style="font: 22px/1 Lilita, system-ui, sans-serif; letter-spacing: 2px;">SUNNY</text>
      <path fill="#b82920" d="M46 -10L68 0L46 10L52 0Z"/>
    </g>
    <g transform="translate(-2 -62) rotate(3)">
      <rect x="-29" y="-19" width="58" height="38" rx="3" fill="#fff4da"/>
      <rect x="-24" y="-14" width="48" height="7" fill="#d64535" stroke="none"/>
      <text x="0" y="5" text-anchor="middle" stroke="none" fill="#151930" style="font: 800 8px/1 Nunito, system-ui, sans-serif; letter-spacing: 1px;">HEAVEN HR</text>
      <path stroke="none" fill="#6f7f8f" opacity=".45" d="M-16 10H16"/>
      <circle cx="23" cy="-15" r="3.2" fill="#aeb8c4"/>
    </g>
  </g>`;
}

export function marmotAndRock(x: number, y: number): string {
  return `
    <g class="lp-marmot" transform="translate(${x} ${y})">
      <path fill="#8b5a35" d="M-14 -4Q-31 -13 -28 -26Q-21 -17 -9 -12Z"/>
      <ellipse cx="0" cy="-13" rx="17" ry="20" fill="#b07a4a"/>
      <ellipse cx="2" cy="-9" rx="9" ry="13" fill="#d8b07a" stroke="none"/>
      <circle cx="-6" cy="-45" r="5" fill="#9e6d43"/>
      <circle cx="14" cy="-45" r="5" fill="#9e6d43"/>
      <circle cx="4" cy="-34" r="14" fill="#b98352"/>
      <ellipse cx="9" cy="-30" rx="8" ry="6" fill="#e8c392" stroke="none"/>
      <circle cx="4" cy="-37" r="2" fill="#151930" stroke="none"/>
      <circle cx="13" cy="-37" r="2" fill="#151930" stroke="none"/>
      <circle cx="12" cy="-30" r="2.2" fill="#151930" stroke="none"/>
      <path fill="none" stroke="#151930" stroke-width="1.8" d="M9 -26Q11 -24 14 -26"/>
      <path fill="#b98352" d="M10 -18L24 -24L27 -18L12 -12Z"/>
      <path fill="#ffc532" d="M19 -23L37 -33L39 -29L21 -19Z"/>
      <path fill="#151930" stroke="none" d="M37 -33L40 -35L39 -29Z"/>
      <g transform="translate(27 -27) rotate(10)">
        <rect x="-10" y="-14" width="20" height="26" rx="2" fill="#8b5e3c"/>
        <rect x="-7" y="-10" width="14" height="19" rx="1" fill="#fff7dc" stroke="none"/>
        <path fill="none" stroke="#6c5b4c" stroke-width="1.4" d="M-4 -5H4M-4 0H4M-4 5H2"/>
        <rect x="-5" y="-16" width="10" height="4" rx="1.5" fill="#c7ced8"/>
      </g>
    </g>
    <g class="lp-marmot-rock" transform="translate(${x} ${y})">
      <path fill="#7d9a68" d="M-48 16Q-50 -4 -30 -12Q-8 -22 14 -14Q38 -8 46 10Q48 26 26 28H-28Q-46 28 -48 16Z"/>
      <path stroke="none" fill="#9fbe68" d="M-36 -2Q-18 -14 4 -10Q22 -6 34 4Q14 -2 -12 -2Q-28 -2 -36 4Z"/>
      <path stroke="none" fill="#5f7e56" d="M-40 20Q-8 12 20 18Q36 22 44 14Q42 28 24 28H-28Q-42 28 -40 20Z"/>
      <circle cx="-26" cy="8" r="3" fill="#d4e894" stroke="none" opacity=".8"/>
      <circle cx="28" cy="13" r="2.4" fill="#d4e894" stroke="none" opacity=".8"/>
    </g>`;
}

export function goldenWaysideShrine(x: number, y: number): string {
  return `<g class="lp-shrine" transform="translate(${x} ${y})">
    <ellipse cx="0" cy="-42" rx="42" ry="34" fill="#fff0a0" stroke="none" opacity=".24"/>
    <ellipse cx="0" cy="-42" rx="24" ry="19" fill="#fff6c7" stroke="none" opacity=".35"/>
    <rect x="-22" y="2" width="44" height="8" rx="2" fill="#c9b37a"/>
    <rect x="-16" y="-6" width="32" height="8" rx="2" fill="#e0ca8d"/>
    <rect x="-13" y="-36" width="7" height="30" fill="#d99b21"/>
    <rect x="6" y="-36" width="7" height="30" fill="#d99b21"/>
    <path fill="#ffc532" d="M-28 -34Q-16 -40 -10 -52Q0 -62 10 -52Q16 -40 28 -34L20 -28H-20Z"/>
    <path stroke="none" fill="#f0a91b" d="M-20 -28H20L14 -24H-14Z"/>
    <circle cx="0" cy="-28" r="7" fill="#fff3b0"/>
    <circle cx="0" cy="-28" r="4" fill="#ffc532" stroke="none"/>
    <path fill="none" stroke="#ffe887" stroke-width="2.5" d="M-34 -52V-70M0 -62V-78M34 -52V-70"/>
  </g>`;
}

export function rollingRidgeBoulder(x: number, y: number): string {
  return `<g class="lp-rolling-boulder" transform="translate(${x} ${y})">
    <g fill="#f8e7b6" stroke="none" opacity=".8">
      <circle cx="-34" cy="-26" r="16"/>
      <circle cx="-56" cy="-36" r="11" opacity=".7"/>
      <circle cx="-73" cy="-44" r="7" opacity=".55"/>
    </g>
    <path fill="none" stroke="#fff4cf" stroke-width="3" opacity=".7" d="M-26 -8L-48 -14M-34 -42L-54 -50"/>
    <path fill="#a99c8c" d="M-24 -4Q-30 -22 -12 -28Q8 -36 24 -20Q34 -4 24 12Q8 24 -10 18Q-22 14 -24 -4Z"/>
    <path stroke="none" fill="#c9bda9" d="M-18 -10Q-8 -24 8 -24Q20 -18 22 -4Q8 -12 -6 -8Z"/>
    <path stroke="none" fill="#7f7468" d="M-2 14Q12 14 22 4Q18 18 4 20Z"/>
    <path fill="none" stroke="#6f665c" stroke-width="2.4" d="M-6 -18L4 -6L-2 8M10 -2L18 4"/>
  </g>`;
}

export function slalomGate(x: number, y: number, rotate: number, color: string): string {
  return `<g class="lp-slalom" transform="translate(${x} ${y}) rotate(${rotate})">
    <rect x="-3" y="-58" width="6" height="60" rx="2" fill="${color}"/>
    <g class="lp-pennant">
      <path fill="${color}" d="M3 -54L32 -44L4 -32Z"/>
      <path stroke="none" fill="#fff8eb" opacity=".5" d="M6 -49L22 -44L6 -39Z"/>
    </g>
    <ellipse cx="0" cy="2" rx="13" ry="4" fill="#bfe8f7" stroke="none"/>
  </g>`;
}

export function hikerSnowman(x: number, y: number, scale: number): string {
  return `<g class="lp-snowman" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="2" rx="34" ry="7" fill="#151930" opacity=".18" stroke="none"/>
    <path fill="none" stroke="#5b4030" stroke-width="5" d="M-20 -62L-48 -84M-42 -84L-52 -78M-42 -84L-34 -92M20 -62L47 -88M42 -88L52 -96M42 -88L50 -80"/>
    <circle cx="0" cy="-26" r="26" fill="#f4fcff"/>
    <circle cx="2" cy="-62" r="19" fill="#eefaff"/>
    <circle cx="4" cy="-90" r="14" fill="#f8fdff"/>
    <path stroke="none" fill="#c7e8f7" d="M-18 -12Q0 4 24 -14Q18 0 -2 2Q-16 2 -18 -12ZM-10 -54Q8 -44 18 -56Q12 -44 -2 -44ZM-6 -84Q8 -76 16 -86Q10 -76 0 -76Z"/>
    <path fill="#f58b2c" d="M16 -90L34 -86L17 -84Z"/>
    <circle cx="8" cy="-94" r="2.4" fill="#151930" stroke="none"/>
    <circle cx="16" cy="-93" r="2.4" fill="#151930" stroke="none"/>
    <path fill="none" stroke="#151930" stroke-width="2" stroke-dasharray="2 3" d="M6 -82Q12 -78 18 -82"/>
    <path fill="#e0473c" d="M-8 -98Q2 -116 16 -100Z"/>
    <rect x="-10" y="-102" width="28" height="7" rx="3.5" fill="#ff6a52"/>
    <circle cx="2" cy="-114" r="4.5" fill="#fff2d4"/>
    <path fill="#5a8f5a" d="M-20 -66Q-28 -58 -22 -46L-14 -50Z"/>
  </g>`;
}

export function nimbusCushion(x: number, y: number): string {
  return `<g class="lp-nimbus-cushion" transform="translate(${x} ${y})">
    <path fill="#ffd45a" d="M-88 18Q-94 -10 -58 -12Q-46 -42 -2 -40Q40 -42 54 -12Q90 -10 84 18Q82 40 42 40H-44Q-84 40 -88 18Z"/>
    <path fill="#fffcf2" d="M-74 14Q-78 -4 -48 -6Q-36 -32 -2 -30Q34 -32 44 -6Q74 -4 70 14Q68 30 36 30H-38Q-70 30 -74 14Z"/>
    <ellipse cx="0" cy="32" rx="64" ry="9" fill="#ffd45a" opacity=".55" stroke="none"/>
    <path fill="none" stroke="#fff8d8" stroke-width="4" d="M-48 8Q-8 -2 38 8"/>
  </g>`;
}

export function iceSpireCluster(x: number, y: number, scale: number): string {
  return `<g class="lp-ice-spire" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="#64c2e6" d="M-36 20L-50 -48L-22 -18L-4 -108L18 -22L44 -64L52 20Z"/>
    <path stroke="none" fill="#2b77a6" d="M-4 -108L18 -22L44 -64L52 20H8L-2 -32Z"/>
    <path stroke="none" fill="#dff8ff" d="M-36 20L-50 -48L-22 -18L-12 -64L4 20ZM-4 -108L6 -50L-2 -32L-22 -18Z"/>
  </g>`;
}

/* ── Autumn trees for Mt. Blunder ──────────────────────────────────────────── */

export function autumnMaple(x: number, y: number, scale: number, crown: string, shade: string, trunk = '#59331e'): string {
  return `<g class="lp-tree lp-autumn-maple" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="${trunk}" d="M-8 6L-5 -52L5 -52L8 6ZM-3 -34L-18 -54M3 -38L16 -56"/>
    <path fill="${crown}" d="M-38 -48Q-50 -74 -26 -88Q-22 -118 4 -116Q30 -122 36 -94Q56 -80 42 -54Q28 -36 0 -42Q-24 -32 -38 -48Z"/>
    <path stroke="none" fill="${shade}" opacity=".58" d="M8 -114Q28 -118 35 -93Q53 -79 41 -54Q26 -38 0 -44Q18 -56 14 -82Z"/>
    <circle cx="-14" cy="-84" r="9" fill="#ffe074" opacity=".4" stroke="none"/>
  </g>`;
}

export function autumnEvergreen(x: number, y: number, scale: number, fill: string, rim: string, trunk = '#3b2419'): string {
  return `<g class="lp-tree lp-autumn-pine" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-5" y="-12" width="10" height="16" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M-30 -6L-12 -36H-22L-8 -66H-17L0 -102L17 -66H8L22 -36H12L30 -6Z"/>
    <path stroke="none" fill="${rim}" opacity=".55" d="M0 -102L-14 -68L-2 -74L14 -68ZM-16 -40L0 -62L-2 -44Z"/>
  </g>`;
}

/* ── Shared poster crest, borders & dynamic Sunset Sprint energy ───────────── */

export function posterFrameAndStamp(
  entry: Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>,
  inkColor: string,
  accent: string,
  textFill: string,
  mode: GameMode,
): string {
  const title = escapeXml(entry.name.toUpperCase());
  const alt = entry.altitudeM ? `${entry.altitudeM} M` : 'EXPEDITION';
  const sprint = mode === 'sprint';
  const sprintCrest = sprint ? `
      <g class="lp-sprint-crest" transform="translate(162 16) rotate(-2 74 12.5)">
        <rect x="0" y="0" width="152" height="25" rx="12.5" fill="#ff8f45" stroke="${inkColor}" stroke-width="3"/>
        <circle cx="17" cy="12.5" r="5.5" fill="#ffe57a" stroke="none"/>
        <path fill="none" stroke="#ffe57a" stroke-width="2.2" stroke-linecap="round" d="M17 3.5V1.5M25 5L27 3M27 12.5H29M9 5L7 3"/>
        <text x="86" y="17" text-anchor="middle" stroke="none" fill="#2a1420" style="font: 800 11px/1 Nunito, system-ui, sans-serif; letter-spacing: 1.6px;">SUNSET SPRINT</text>
      </g>` : '';
  const streaks = sprint ? `
    <g class="lp-sprint-streaks" fill="none" stroke="#ffe08a" stroke-width="5" stroke-linecap="round" opacity=".42">
      <path d="M1038 88L1200 58"/>
      <path d="M1086 118L1252 86"/>
      <path d="M1138 52L1262 34"/>
      <path d="M1016 56L1102 42"/>
    </g>` : '';
  return `
    ${streaks}
    <g class="lp-poster-crest" transform="translate(64 124)">
      <text x="0" y="0" text-anchor="start" stroke="${inkColor}" stroke-width="9" paint-order="stroke fill"
        fill="${textFill}" style="font: 54px/1 Lilita, system-ui, sans-serif; letter-spacing: 3px;">${title}</text>
      <g transform="translate(2 16)">
        <rect x="0" y="0" width="152" height="25" rx="12.5" fill="${accent}" stroke="${inkColor}" stroke-width="3"/>
        <text x="76" y="17" text-anchor="middle" stroke="none" fill="${inkColor}"
          style="font: 800 12px/1 Nunito, system-ui, sans-serif; letter-spacing: 2.2px;">ELEV. ${escapeXml(alt)}</text>
      </g>
      ${sprintCrest}
    </g>
    <rect x="20" y="20" width="1240" height="680" rx="22" fill="none" stroke="#fff6df" stroke-width="4" opacity=".62"/>
    <rect x="28" y="28" width="1224" height="664" rx="16" fill="none" stroke="${inkColor}" stroke-width="2.5" opacity=".32"/>
  `;
}

/** A cutout from the expedition artwork for the field kit and awards ceremony. */
export function fieldGary(skinId: GarySkinId, falling = false) {
  const look = { skinId, swatch: getSkinSwatch(skinId), hatIcon: GARY_SKIN_META[skinId].hatIcon };
  return `<svg class="field-gary" viewBox="-60 -76 125 140" aria-hidden="true" stroke="#151930" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    ${(falling ? garyWindy : garyPointing)(0, 0, 1, look)}</svg>`;
}

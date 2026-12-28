import { GARY_SKIN_META, getSkinSwatch, type HatIconKind, type SkinSwatch } from '../sim/gary-skin-meta';
import type { GarySkinId } from '../sim/citations';
import type { GameMode, LevelEntry, MountainPosterTheme } from '../sim/level';
import { renderSkinHatParts } from './wardrobe-icons';

export interface LevelPosterOptions {
  readonly skinId?: GarySkinId;
  readonly mode?: GameMode;
  readonly variant?: number;
}

interface GaryLook {
  readonly skinId: GarySkinId;
  readonly swatch: SkinSwatch;
  readonly hatIcon: HatIconKind;
}

interface PosterContext {
  readonly skinId: GarySkinId;
  readonly mode: GameMode;
  readonly variant: number;
  readonly look: GaryLook;
}

type PosterEntry = Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>;

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizeVariant(variant: number | undefined): number {
  const value = variant === undefined || !Number.isFinite(variant) ? 0 : Math.trunc(variant);
  return ((value % 3) + 3) % 3;
}

function px(value: number): string {
  return value.toFixed(1);
}

/* ── Distinct tree silhouettes (one family per mountain) ───────────────────── */

function pineTree(x: number, y: number, scale: number, fill: string, cap: string, trunk = '#5a392a'): string {
  return `<g class="lp-tree lp-pine" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-5" y="-12" width="10" height="16" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M-28 -8L-10 -34H-20L-6 -58H-15L0 -88L15 -58H6L20 -34H10L28 -8Z"/>
    <path stroke="none" fill="${cap}" d="M-12 -60L0 -83L12 -60L0 -66Z"/>
    <path stroke="none" fill="${cap}" opacity=".55" d="M-18 -36L0 -55L18 -36L0 -43Z"/>
  </g>`;
}

/** Layered snow-crusted spruce silhouette for the retro Glacier poster. */
function snowSpruce(x: number, y: number, scale: number, fill: string, cap: string, trunk = '#24304a'): string {
  return `<g class="lp-tree lp-spruce" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-4" y="-10" width="8" height="14" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M0 -104L-24 -54H-12L-32 -18H-14L-38 4H38L14 -18H32L12 -54H24Z"/>
    <path stroke="none" fill="${cap}" d="M0 -104L-16 -68L0 -76L16 -68ZM-14 -54L-24 -26L-4 -36L10 -30L22 -50ZM-18 -18L-30 0H-6L4 -8L18 -2L28 -18Z"/>
  </g>`;
}

/** Curving tropical coconut palm with ringed bark, arched notched fronds, and coconuts for Mt. Sizzle. */
function tropicalPalm(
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
function hatOnHead(look: GaryLook, headCx: number, headCy: number, headScale = 1, rotate = 0): string {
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
function garyPointing(x: number, y: number, scale: number, look: GaryLook): string {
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
function garyWindy(x: number, y: number, scale: number, look: GaryLook): string {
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
function garyBarrelSurfing(x: number, y: number, scale: number, look: GaryLook): string {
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
function garyClockHanging(x: number, y: number, scale: number, look: GaryLook): string {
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
function garySledding(x: number, y: number, scale: number, look: GaryLook): string {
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
function garySwinging(x: number, y: number, scale: number, look: GaryLook): string {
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

function friendlyBear(x: number, y: number, scale: number): string {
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

function hangingHive(x: number, y: number): string {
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

function baseCampSign(x: number, y: number): string {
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

function marmotAndRock(x: number, y: number): string {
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

function goldenWaysideShrine(x: number, y: number): string {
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

function rollingRidgeBoulder(x: number, y: number): string {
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

function slalomGate(x: number, y: number, rotate: number, color: string): string {
  return `<g class="lp-slalom" transform="translate(${x} ${y}) rotate(${rotate})">
    <rect x="-3" y="-58" width="6" height="60" rx="2" fill="${color}"/>
    <g class="lp-pennant">
      <path fill="${color}" d="M3 -54L32 -44L4 -32Z"/>
      <path stroke="none" fill="#fff8eb" opacity=".5" d="M6 -49L22 -44L6 -39Z"/>
    </g>
    <ellipse cx="0" cy="2" rx="13" ry="4" fill="#bfe8f7" stroke="none"/>
  </g>`;
}

function hikerSnowman(x: number, y: number, scale: number): string {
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

function nimbusCushion(x: number, y: number): string {
  return `<g class="lp-nimbus-cushion" transform="translate(${x} ${y})">
    <path fill="#ffd45a" d="M-88 18Q-94 -10 -58 -12Q-46 -42 -2 -40Q40 -42 54 -12Q90 -10 84 18Q82 40 42 40H-44Q-84 40 -88 18Z"/>
    <path fill="#fffcf2" d="M-74 14Q-78 -4 -48 -6Q-36 -32 -2 -30Q34 -32 44 -6Q74 -4 70 14Q68 30 36 30H-38Q-70 30 -74 14Z"/>
    <ellipse cx="0" cy="32" rx="64" ry="9" fill="#ffd45a" opacity=".55" stroke="none"/>
    <path fill="none" stroke="#fff8d8" stroke-width="4" d="M-48 8Q-8 -2 38 8"/>
  </g>`;
}

function iceSpireCluster(x: number, y: number, scale: number): string {
  return `<g class="lp-ice-spire" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="#64c2e6" d="M-36 20L-50 -48L-22 -18L-4 -108L18 -22L44 -64L52 20Z"/>
    <path stroke="none" fill="#2b77a6" d="M-4 -108L18 -22L44 -64L52 20H8L-2 -32Z"/>
    <path stroke="none" fill="#dff8ff" d="M-36 20L-50 -48L-22 -18L-12 -64L4 20ZM-4 -108L6 -50L-2 -32L-22 -18Z"/>
  </g>`;
}

/* ── Cycling postcard cameo details ────────────────────────────────────────── */

function birdFlock(x: number, y: number, scale: number, color: string): string {
  const birds = [
    [0, 0], [24, -12], [24, 12], [48, -24], [48, 24], [72, -36],
  ].map(([dx, dy]) => `<path transform="translate(${dx} ${dy})" d="M-10 0Q-4 -7 2 0Q8 -7 14 0"/>`).join('');
  return `<g class="lp-variant-birds" transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" opacity=".78">${birds}</g>`;
}

function sunnyMotesDetail(): string {
  return `<g class="lp-variant-motes">
    <g fill="#fff8cf" stroke="none" opacity=".85">
      <circle cx="622" cy="226" r="4"/>
      <circle cx="668" cy="258" r="2.8"/>
      <circle cx="724" cy="232" r="3.4"/>
      <circle cx="774" cy="272" r="2.6"/>
      <circle cx="828" cy="238" r="3.8"/>
      <circle cx="568" cy="268" r="2.4"/>
    </g>
    <g fill="none" stroke="#fff8cf" stroke-width="1.5" opacity=".7">
      <path d="M622 214V210M612 226H608M632 218L635 215M634 234L638 237"/>
      <path d="M724 220V215M714 232H710M736 226L740 224"/>
    </g>
    <g class="lp-variant-hawk" transform="translate(842 112)" fill="none" stroke="#1e4b5a" stroke-width="3.2" stroke-linecap="round">
      <path d="M-20 0Q-9 -11 0 0Q9 -11 20 0"/>
      <path d="M0 0L-5 9M0 0L5 9" opacity=".65"/>
    </g>
  </g>`;
}

function scorecardMarmotDetail(x: number, y: number): string {
  return `<g class="lp-variant-scorecard" transform="translate(${x} ${y})">
    <path fill="#3f7d50" stroke="none" opacity=".55" d="M-30 16Q-8 6 18 10Q34 12 44 18Z"/>
    <path fill="#8a5a34" d="M-14 10Q-18 -8 -4 -12Q10 -16 16 -2Q19 8 12 12Z"/>
    <circle cx="4" cy="-14" r="9" fill="#a66e3e"/>
    <circle cx="11" cy="-20" r="3" fill="#8a5a34"/>
    <circle cx="10" cy="-15" r="1.5" fill="#151930" stroke="none"/>
    <path fill="#fff6df" d="M16 -22L44 -26V-2L16 2Z"/>
    <rect x="20" y="-20" width="20" height="15" rx="2" fill="#fff" stroke="none"/>
    <text x="30" y="-8" text-anchor="middle" stroke="none" fill="#151930" style="font: 800 11px/1 Nunito, system-ui, sans-serif;">10!</text>
    <rect x="25" y="2" width="4" height="12" fill="#7a4d2b"/>
  </g>`;
}

function celestialBlimpDetail(): string {
  return `<g class="lp-celestial-blimp" transform="translate(744 102) rotate(-4)">
    <line x1="-18" y1="22" x2="-10" y2="38" stroke="#4f4258" stroke-width="2.5"/>
    <line x1="18" y1="22" x2="10" y2="38" stroke="#4f4258" stroke-width="2.5"/>
    <rect x="-18" y="36" width="36" height="12" rx="5" fill="#6b4b5c"/>
    <ellipse cx="-48" cy="-4" rx="14" ry="18" fill="#a86454" transform="rotate(-18 -48 -4)"/>
    <ellipse cx="0" cy="0" rx="52" ry="24" fill="#fff2c9"/>
    <ellipse cx="4" cy="0" rx="48" ry="13" fill="#ffe09c" stroke="none"/>
    <rect x="-16" y="-11" width="32" height="22" rx="3" fill="#fffaf0"/>
    <path fill="none" stroke="#a86454" stroke-width="2.5" d="M-14 -9L0 3L14 -9"/>
  </g>`;
}

function celestialMarmotDetail(): string {
  return `<g class="lp-celestial-marmot" transform="translate(748 118) rotate(6)">
    <ellipse cx="0" cy="-34" rx="16" ry="5" fill="none" stroke="#ffe052" stroke-width="3.5"/>
    <ellipse cx="0" cy="8" rx="16" ry="20" fill="#a66e3e"/>
    <circle cx="0" cy="-12" r="13" fill="#b97f4c"/>
    <path fill="#eb3f2b" d="M-12 -16Q0 -28 12 -16Z"/>
    <circle cx="0" cy="-26" r="4" fill="#fff2d4"/>
    <circle cx="-4" cy="-12" r="2" fill="#151930" stroke="none"/>
    <circle cx="5" cy="-12" r="2" fill="#151930" stroke="none"/>
    <rect x="14" y="-8" width="22" height="28" rx="3" fill="#9a5634"/>
    <rect x="17" y="-4" width="16" height="20" fill="#fff9eb" stroke="none"/>
  </g>`;
}

function celestialForm27BDetail(): string {
  return `<g class="lp-celestial-forms">
    <g transform="translate(716 106) rotate(-18)">
      <rect x="-18" y="-22" width="36" height="44" rx="3" fill="#fff6df"/>
      <line x1="-11" y1="-11" x2="11" y2="-11" stroke="#85788a" stroke-width="2.5"/>
      <line x1="-11" y1="-3" x2="9" y2="-3" stroke="#85788a" stroke-width="2.5"/>
      <rect x="-13" y="4" width="26" height="11" rx="2" fill="#d62b3e" stroke="none"/>
    </g>
    <g transform="translate(784 134) rotate(14) scale(.84)">
      <rect x="-18" y="-22" width="36" height="44" rx="3" fill="#fff6df"/>
      <line x1="-11" y1="-11" x2="11" y2="-11" stroke="#85788a" stroke-width="2.5"/>
      <rect x="-13" y="4" width="26" height="11" rx="2" fill="#d62b3e" stroke="none"/>
    </g>
  </g>`;
}

/* ── Autumn trees for Mt. Blunder ──────────────────────────────────────────── */

function autumnMaple(x: number, y: number, scale: number, crown: string, shade: string, trunk = '#59331e'): string {
  return `<g class="lp-tree lp-autumn-maple" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="${trunk}" d="M-8 6L-5 -52L5 -52L8 6ZM-3 -34L-18 -54M3 -38L16 -56"/>
    <path fill="${crown}" d="M-38 -48Q-50 -74 -26 -88Q-22 -118 4 -116Q30 -122 36 -94Q56 -80 42 -54Q28 -36 0 -42Q-24 -32 -38 -48Z"/>
    <path stroke="none" fill="${shade}" opacity=".58" d="M8 -114Q28 -118 35 -93Q53 -79 41 -54Q26 -38 0 -44Q18 -56 14 -82Z"/>
    <circle cx="-14" cy="-84" r="9" fill="#ffe074" opacity=".4" stroke="none"/>
  </g>`;
}

function autumnEvergreen(x: number, y: number, scale: number, fill: string, rim: string, trunk = '#3b2419'): string {
  return `<g class="lp-tree lp-autumn-pine" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-5" y="-12" width="10" height="16" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M-30 -6L-12 -36H-22L-8 -66H-17L0 -102L17 -66H8L22 -36H12L30 -6Z"/>
    <path stroke="none" fill="${rim}" opacity=".55" d="M0 -102L-14 -68L-2 -74L14 -68ZM-16 -40L0 -62L-2 -44Z"/>
  </g>`;
}

/* ── Mountain-specific rotating cameo Easter eggs ──────────────────────────── */

/** Mt. Blunder v0: marmot in an oversized hard hat standing on a mossy timber ledge inspecting the chaos. */
function blunderHardHatMarmot(): string {
  return `<g class="lp-blunder-marmot-inspector" transform="translate(766 406)">
    <!-- Grounded wooden crate / inspection barrel supporting the marmot -->
    <ellipse cx="0" cy="36" rx="28" ry="6" fill="#2b1810" opacity=".42" stroke="none"/>
    <rect x="-22" y="10" width="44" height="26" rx="4" fill="#7c4727"/>
    <path fill="none" stroke="#472411" stroke-width="2.5" d="M-22 18H22M-22 28H22"/>
    <g class="lp-marmot" transform="translate(0 12)">
      <ellipse cx="0" cy="-14" rx="14" ry="17" fill="#a86f3f"/>
      <ellipse cx="2" cy="-10" rx="8" ry="11" fill="#d8b07a" stroke="none"/>
      <circle cx="2" cy="-32" r="11" fill="#b87e4b"/>
      <circle cx="6" cy="-33" r="1.8" fill="#151930" stroke="none"/>
      <circle cx="-3" cy="-33" r="1.8" fill="#151930" stroke="none"/>
      <ellipse cx="3" cy="-28" rx="3" ry="2" fill="#151930" stroke="none"/>
      <!-- Oversized bright-yellow safety hard hat -->
      <path fill="#ffd633" d="M-16 -36Q-16 -56 2 -56Q20 -56 20 -36Z"/>
      <rect x="-20" y="-38" width="44" height="6" rx="3" fill="#ffb81c"/>
      <path fill="none" stroke="#fff3a8" stroke-width="2.4" d="M-6 -51Q2 -53 9 -49"/>
      <!-- Clipboard held sideways -->
      <g transform="translate(-20 -18) rotate(-14)">
        <rect x="-8" y="-11" width="16" height="22" rx="2" fill="#7d4f2d"/>
        <rect x="-5.5" y="-8" width="11" height="16" fill="#fff6df" stroke="none"/>
        <line x1="-3.5" y1="-3" x2="3.5" y2="-3" stroke="#b82920" stroke-width="1.6"/>
        <line x1="-3.5" y1="2" x2="3.5" y2="2" stroke="#6c5b4c" stroke-width="1.4"/>
      </g>
    </g>
  </g>`;
}

/** Mt. Blunder v1: bees airlifting a dripping honey-covered boot across the sky. */
function blunderBeeHeist(): string {
  const bee = (dx: number, dy: number) => `<g transform="translate(${dx} ${dy})">
    <ellipse cx="-2" cy="-6" rx="5" ry="3" fill="#fff" opacity=".88" stroke-width="1.6"/>
    <ellipse rx="8.5" ry="5.5" fill="#ffd93d"/>
    <path fill="none" stroke="#151930" stroke-width="2.4" d="M-3 -4.5V4.5M2 -5V5"/>
  </g>`;
  return `<g class="lp-blunder-bee-heist lp-bees" transform="translate(686 118)">
    <!-- Tow ropes stretching down to the honey-soaked boot -->
    <path fill="none" stroke="#151930" stroke-width="1.8" d="M-24 2L-8 30M26 0L10 30M2 -10L2 28"/>
    ${bee(-26, 0)}
    ${bee(26, -2)}
    ${bee(2, -12)}
    <!-- Dangling honey-covered hiking boot -->
    <g transform="translate(0 38) rotate(12)">
      <path fill="#6b3e24" d="M-14 -12H4V4L20 6Q24 14 14 18H-14Z"/>
      <path fill="#ffbe26" d="M-12 -12Q-2 -6 4 -10Q8 0 18 6Q12 10 4 4Q-4 12 -12 4Z"/>
      <circle cx="-6" cy="24" r="3" fill="#ffbe26" stroke="#151930" stroke-width="1.5"/>
    </g>
  </g>`;
}

/** Mt. Blunder v2: confused bear perched on the timber mill roof tugging a big red emergency lever. */
function blunderMillBear(): string {
  return `<g class="lp-blunder-mill-bear" transform="translate(342 178) scale(.76)">
    <!-- Big iron lever mounted on the mill roof ridge -->
    <rect x="-44" y="8" width="24" height="30" rx="4" fill="#524657"/>
    <path fill="none" stroke="#2c3142" stroke-width="5.5" d="M-32 10L-46 -18"/>
    <circle cx="-46" cy="-18" r="8" fill="#d63f32"/>
    <!-- Bear tugging wildly on the lever -->
    <path fill="#6d4329" d="M-12 -4L-38 -14L-34 -24L-6 -14Z"/>
    <ellipse cx="4" cy="14" rx="22" ry="25" fill="#7d4f32"/>
    <ellipse cx="2" cy="18" rx="13" ry="16" fill="#b38258" stroke="none"/>
    <circle cx="-10" cy="-26" r="7" fill="#6d4329"/>
    <circle cx="14" cy="-26" r="7" fill="#6d4329"/>
    <circle cx="2" cy="-13" r="18" fill="#7d4f32"/>
    <ellipse cx="-2" cy="-8" rx="9" ry="7" fill="#d9b48c" stroke="none"/>
    <ellipse cx="-4" cy="-11" rx="3.5" ry="2.5" fill="#151930" stroke="none"/>
    <circle cx="-6" cy="-18" r="2.5" fill="#151930" stroke="none"/>
    <circle cx="7" cy="-18" r="2.5" fill="#151930" stroke="none"/>
    <!-- Tiny paper ranger cap tilted crookedly -->
    <path fill="#d63f32" d="M-10 -28Q2 -42 14 -28Z"/>
  </g>`;
}

/** Mt. Wipeout v0: marmot ski judge on a snow post holding up an unimpressed "2/10" card. */
function wipeoutJudgeMarmot(): string {
  return `<g class="lp-wipeout-judge-marmot" transform="translate(652 214)">
    <rect x="-6" y="18" width="12" height="58" rx="3" fill="#5e3c28"/>
    <ellipse cx="0" cy="18" rx="22" ry="6" fill="#e8f9ff"/>
    <g class="lp-marmot" transform="translate(0 16)">
      <ellipse cx="0" cy="-14" rx="14" ry="16" fill="#a86f3f"/>
      <path fill="#e0453b" d="M-13 -24Q0 -18 13 -24L12 -17Q0 -12 -12 -17Z"/>
      <circle cx="0" cy="-32" r="11.5" fill="#b87e4b"/>
      <circle cx="-4" cy="-33" r="2" fill="#151930" stroke="none"/>
      <circle cx="4" cy="-33" r="2" fill="#151930" stroke="none"/>
      <path fill="none" stroke="#151930" stroke-width="2" d="M-8 -38L-2 -36M8 -38L2 -36"/>
      <path fill="none" stroke="#151930" stroke-width="2" d="M-4 -27H4"/>
      <!-- Big fluffy cyan earmuffs -->
      <path fill="none" stroke="#151930" stroke-width="3" d="M-12 -34Q0 -48 12 -34"/>
      <circle cx="-12" cy="-32" r="5" fill="#46dce6"/>
      <circle cx="12" cy="-32" r="5" fill="#46dce6"/>
      <!-- Scorecard held high on a stick -->
      <line x1="20" y1="-8" x2="20" y2="-40" stroke="#5e3c28" stroke-width="4"/>
      <rect x="0" y="-66" width="42" height="28" rx="4" fill="#fffaf0"/>
      <rect x="3" y="-63" width="36" height="22" rx="2" fill="#fff" stroke="none"/>
      <text x="21" y="-47" text-anchor="middle" stroke="none" fill="#d6382b" style="font: 900 15px/1 Nunito, system-ui, sans-serif;">2/10</text>
    </g>
  </g>`;
}

/** Mt. Wipeout v1: a terrified snowman zooming away on skis across the cracked glacier lake. */
function wipeoutFleeingSnowman(): string {
  return `<g class="lp-wipeout-fleeing-snowman" transform="translate(812 468) rotate(8) scale(.72)">
    <path fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".82"
      d="M-56 -10H-28M-64 8H-34"/>
    <!-- Skis tucked hard right -->
    <path fill="#ff5a36" d="M-38 22H36Q48 22 52 10L46 8Q42 16 32 16H-38Z"/>
    <path fill="#e03c2c" d="M-28 29H46Q58 29 62 17L56 15Q52 23 42 23H-28Z"/>
    <!-- Stacked leaning snowman -->
    <circle cx="-4" cy="0" r="22" fill="#f4fcff"/>
    <circle cx="8" cy="-30" r="16" fill="#eefaff"/>
    <circle cx="20" cy="-54" r="12" fill="#f8fdff"/>
    <path fill="#f58b2c" d="M31 -54L46 -50L31 -48Z"/>
    <circle cx="25" cy="-58" r="2.2" fill="#151930" stroke="none"/>
    <path fill="none" stroke="#5b4030" stroke-width="4.5" d="M-6 -32L-30 -52M22 -28L46 -44"/>
    <path fill="#ff5a36" d="M-2 -42Q-28 -52 -42 -40L-34 -32Q-20 -40 -2 -34Z"/>
  </g>`;
}

/** Mt. Wipeout v2: tiny frozen skier encased inside a translucent faceted ice cube on the glacier lake. */
function wipeoutIceCube(): string {
  return `<g class="lp-wipeout-ice-cube" transform="translate(806 472) rotate(-7)">
    <rect x="-26" y="-26" width="52" height="52" rx="8" fill="#8ef2ff" fill-opacity=".55" stroke="#151930" stroke-width="3"/>
    <!-- Tiny stuck skier inside -->
    <path fill="#ff5a36" d="M-16 14H16L20 9"/>
    <path fill="#2d4c8c" d="M-6 2L-10 13H-4L0 4L6 13H12L6 2Z"/>
    <path fill="#ffd23d" d="M-7 -10H7L8 4H-8Z"/>
    <circle cx="0" cy="-16" r="7" fill="#ffe4c4"/>
    <circle cx="-2" cy="-16" r="1.2" fill="#151930" stroke="none"/>
    <circle cx="3" cy="-16" r="1.2" fill="#151930" stroke="none"/>
    <path fill="#e03c2c" d="M-7 -19Q0 -28 7 -19Z"/>
    <!-- Glossy cube front glare -->
    <path fill="#ffffff" stroke="none" opacity=".52" d="M-20 -20H-6L-20 -2Z"/>
    <path fill="#dffbff" stroke="none" opacity=".4" d="M12 -20H20L-6 20H-16Z"/>
    <rect x="-26" y="-26" width="52" height="52" rx="8" fill="none" stroke="#151930" stroke-width="3"/>
  </g>`;
}

/** Mt. Sizzle v0: marmot relaxing in a tiny bubbling lava spa cauldron on a distant ledge. */
function sizzleSpaMarmot(): string {
  return `<g class="lp-sizzle-spa-marmot" transform="translate(514 294) scale(.86)">
    <!-- Bubbling lava steam curls -->
    <path class="lp-steam" fill="none" stroke="#ffe5a3" stroke-width="3.2" opacity=".68"
      d="M-18 -26Q-24 -42 -14 -54M14 -24Q22 -42 12 -56"/>
    <!-- Stone hot-tub rim -->
    <path fill="#4a384a" d="M-38 -2Q-34 24 0 24Q34 24 38 -2Z"/>
    <ellipse cx="0" cy="-2" rx="38" ry="12" fill="#634b63"/>
    <ellipse cx="0" cy="-2" rx="31" ry="8.5" fill="#ff741f"/>
    <circle cx="-20" cy="-6" r="5" fill="#ffe066"/>
    <circle cx="22" cy="-5" r="4" fill="#ffe066"/>
    <!-- Blissful marmot wearing dark sunglasses -->
    <circle cx="0" cy="-12" r="12" fill="#b98352"/>
    <circle cx="-9" cy="-21" r="3.6" fill="#9e6d43"/>
    <circle cx="9" cy="-21" r="3.6" fill="#9e6d43"/>
    <rect x="-10" y="-16" width="9" height="5.5" rx="2" fill="#151930"/>
    <rect x="1" y="-16" width="9" height="5.5" rx="2" fill="#151930"/>
    <line x1="-1" y1="-13.5" x2="1" y2="-13.5" stroke="#151930" stroke-width="2"/>
    <path fill="none" stroke="#151930" stroke-width="1.8" d="M-4 -7Q0 -4 4 -7"/>
  </g>`;
}

/** Mt. Sizzle v1: panicked tropical bird flying fast while carrying a smoking singed towel. */
function sizzleTowelBird(): string {
  return `<g class="lp-sizzle-towel-bird" transform="translate(556 142)">
    <!-- Trailing smoke curl from singed towel -->
    <g class="lp-steam" fill="#ffe6d4" stroke="none" opacity=".68">
      <circle cx="48" cy="28" r="8"/><circle cx="62" cy="18" r="10"/><circle cx="78" cy="8" r="7"/>
    </g>
    <!-- Flapping tropical toucan -->
    <path fill="#18a878" d="M-6 2Q-28 -22 -46 -6Q-24 2 -8 10Z"/>
    <ellipse cx="0" cy="4" rx="18" ry="12" fill="#20c997"/>
    <path fill="#151930" d="M12 -4Q20 -16 32 -12Q26 -4 14 2Z"/>
    <path fill="#ff8f26" d="M22 -11Q40 -14 44 -4Q30 0 22 -4Z"/>
    <circle cx="14" cy="-3" r="4" fill="#fff"/>
    <circle cx="15" cy="-3" r="1.8" fill="#151930" stroke="none"/>
    <!-- Singed smoking striped beach towel hanging from claws -->
    <path fill="#fff3d6" d="M-6 12L14 14L20 38L4 34L-2 42L-10 36Z"/>
    <path fill="#ff5e5e" stroke="none" d="M-6 18L15 20L17 26L-7 24Z"/>
    <path fill="#2d2026" stroke="none" d="M14 34L20 38L10 37Z"/>
  </g>`;
}

/** Mt. Sizzle v2: miniature side eruption launching a rubber duck high into the sky. */
function sizzleRubberDuck(): string {
  return `<g class="lp-sizzle-rubber-duck" transform="translate(742 252)">
    <!-- Mini magma spark jet -->
    <path fill="none" stroke="#ffe066" stroke-width="3.2" stroke-dasharray="2 8" stroke-linecap="round"
      d="M-6 8Q-4 -30 4 -78"/>
    <path fill="#452b3c" d="M-24 28L-12 2H12L24 28Z"/>
    <ellipse cx="0" cy="2" rx="12" ry="4" fill="#ff7a1f"/>
    <!-- Flying bright-yellow rubber duck -->
    <g transform="translate(6 -88) rotate(-22)">
      <ellipse cx="0" cy="6" rx="15" ry="10" fill="#ffe135"/>
      <circle cx="10" cy="-6" r="9" fill="#ffe135"/>
      <path fill="#ff8a1f" d="M18 -6L28 -4L18 -1Z"/>
      <circle cx="13" cy="-8" r="2" fill="#151930" stroke="none"/>
      <path fill="none" stroke="#e0a914" stroke-width="2.4" d="M-6 4Q2 10 8 3"/>
      <path fill="#ffe135" d="M-12 0L-20 -6L-16 8Z"/>
    </g>
    <g fill="#ff9e2b" stroke="none">
      <circle cx="-16" cy="-26" r="4"/><circle cx="18" cy="-42" r="3.2"/><circle cx="-8" cy="-62" r="2.8"/>
    </g>
  </g>`;
}

/** Mt. Mirage v0: ornate turquoise-and-gold celestial scarab pushing a tiny glowing sun disc. */
function mirageScarab(): string {
  return `<g class="lp-mirage-scarab" transform="translate(888 122) rotate(14)">
    <!-- Glowing mini sun disc -->
    <circle cx="28" cy="-2" r="24" fill="#ffe57a" opacity=".28" stroke="none"/>
    <circle cx="28" cy="-2" r="14" fill="#ffe054"/>
    <circle cx="28" cy="-2" r="8" fill="#fff8c4" stroke="none"/>
    <!-- Scarab legs pushing -->
    <path fill="none" stroke="#151930" stroke-width="2.6" d="M2 -6L14 -12M2 4L14 10M-10 -8L-2 -18M-10 8L-2 18M-18 -4L-28 -10M-18 4L-28 10"/>
    <!-- Winged turquoise carapace -->
    <path fill="#2ee6d6" d="M-20 0Q-14 -14 0 -10Q10 -6 10 0Q10 6 0 10Q-14 14 -20 0Z"/>
    <line x1="-18" y1="0" x2="2" y2="0" stroke="#ffd24a" stroke-width="2.2"/>
    <circle cx="6" cy="0" r="5" fill="#ffd24a"/>
    <path fill="#f2b938" opacity=".82" d="M-6 -10Q-18 -24 -28 -16Q-16 -8 -8 -6ZM-6 10Q-18 24 -28 16Q-16 8 -8 6Z"/>
  </g>`;
}

/** Mt. Mirage v1: marmot peeking out of an ornate golden striped ancient sarcophagus. */
function mirageSarcophagus(): string {
  return `<g class="lp-mirage-sarcophagus" transform="translate(1062 246) rotate(-8)">
    <!-- Hovering sandstone plinth fragment -->
    <path fill="#c47e44" d="M-40 34H40L32 48H-30Z"/>
    <path fill="none" stroke="#2ee6d6" stroke-width="2.4" stroke-dasharray="5 5" d="M-32 54H32"/>
    <!-- Open golden sarcophagus box -->
    <rect x="-26" y="-26" width="38" height="60" rx="8" fill="#1e2b5c"/>
    <path fill="none" stroke="#ffd24a" stroke-width="3.2" d="M-20 -18H6M-20 -4H6M-20 10H6M-20 24H6"/>
    <!-- Lid pushed aside at a crooked angle -->
    <g transform="translate(22 2) rotate(24)">
      <path fill="#ffd24a" d="M-12 -32Q0 -40 12 -32L14 28H-14Z"/>
      <path fill="none" stroke="#1e2b5c" stroke-width="3" d="M-12 -18H12M-12 -4H12M-12 10H12"/>
    </g>
    <!-- Curious marmot popping out wearing an ancient collar -->
    <g transform="translate(-7 -14)">
      <ellipse cx="0" cy="4" rx="12" ry="12" fill="#a86f3f"/>
      <circle cx="0" cy="-10" r="10.5" fill="#b87e4b"/>
      <circle cx="-7" cy="-19" r="3" fill="#9e6d43"/>
      <circle cx="7" cy="-19" r="3" fill="#9e6d43"/>
      <circle cx="-3.5" cy="-11" r="1.9" fill="#151930" stroke="none"/>
      <circle cx="3.5" cy="-11" r="1.9" fill="#151930" stroke="none"/>
      <path fill="#2ee6d6" d="M-11 -2Q0 5 11 -2L9 4Q0 10 -9 4Z"/>
    </g>
  </g>`;
}

/** Mt. Mirage v2: malfunctioning miniature hourglass leaking glowing turquoise sand upwards. */
function mirageMiniHourglass(): string {
  return `<g class="lp-mirage-mini-hourglass" transform="translate(1078 214) rotate(14)">
    <!-- Upward glowing sand stream escaping into the cosmos -->
    <path fill="#88fff2" stroke="none" opacity=".82"
      d="M-3 -34Q-14 -72 8 -108Q2 -70 7 -34Z"/>
    <g fill="#88fff2" stroke="none">
      <circle cx="-8" cy="-58" r="3"/><circle cx="10" cy="-84" r="3.6"/><circle cx="-2" cy="-98" r="2.2"/>
    </g>
    <!-- Tiny brass frame & cracked glass bulbs -->
    <rect x="-20" y="-34" width="40" height="7" rx="2" fill="#e6a92e"/>
    <rect x="-20" y="27" width="40" height="7" rx="2" fill="#e6a92e"/>
    <path fill="#2b3164" fill-opacity=".55" d="M-15 -27L0 0L-15 27H15L0 0L15 -27Z"/>
    <path fill="#2ee6d6" stroke="none" d="M-9 24L0 8L9 24Z"/>
    <path fill="none" stroke="#88fff2" stroke-width="2" d="M0 10V-24"/>
    <circle cx="0" cy="0" r="3" fill="#ffd24a"/>
  </g>`;
}

function variantDetails(theme: MountainPosterTheme, variant: number): string {
  if (variant === 0) {
    if (theme === 'sunny') return birdFlock(612, 120, 0.95, '#1f5063');
    if (theme === 'storm') return blunderHardHatMarmot();
    if (theme === 'glacier') return wipeoutJudgeMarmot();
    if (theme === 'volcano') return sizzleSpaMarmot();
    if (theme === 'desert') return mirageScarab();
    if (theme === 'celestial') return celestialBlimpDetail();
    return birdFlock(612, 138, 0.95, '#102746');
  }
  if (variant === 1) {
    if (theme === 'sunny') return sunnyMotesDetail();
    if (theme === 'storm') return blunderBeeHeist();
    if (theme === 'glacier') return wipeoutFleeingSnowman();
    if (theme === 'volcano') return sizzleTowelBird();
    if (theme === 'desert') return mirageSarcophagus();
    if (theme === 'celestial') return celestialMarmotDetail();
    return sunnyMotesDetail();
  }
  if (theme === 'sunny') return scorecardMarmotDetail(566, 322);
  if (theme === 'storm') return blunderMillBear();
  if (theme === 'glacier') return wipeoutIceCube();
  if (theme === 'volcano') return sizzleRubberDuck();
  if (theme === 'desert') return mirageMiniHourglass();
  if (theme === 'celestial') return celestialForm27BDetail();
  return scorecardMarmotDetail(566, 322);
}

/* ── Shared poster crest, borders & dynamic Sunset Sprint energy ───────────── */

function posterFrameAndStamp(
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

/* ── 1. Sunny Foothills: Golden Meadow Panorama ────────────────────────────── */

function sunnyPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i * 22.5 * Math.PI) / 180;
    const x1 = Math.cos(a) * 86;
    const y1 = Math.sin(a) * 86;
    const x2 = Math.cos(a) * (i % 2 === 0 ? 190 : 145);
    const y2 = Math.sin(a) * (i % 2 === 0 ? 190 : 145);
    return `<line x1="${px(x1)}" y1="${px(y1)}" x2="${px(x2)}" y2="${px(y2)}"/>`;
  }).join('');

  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2bb5f0"/>
        <stop offset="52%" stop-color="#8de2fb"/>
        <stop offset="100%" stop-color="#fff6bc"/>
      </linearGradient>
      <linearGradient id="lp-pond-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#6ce2f7"/>
        <stop offset="100%" stop-color="#2ea5d9"/>
      </linearGradient>
      <radialGradient id="lp-sun-glow-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff5a8" stop-opacity=".7"/>
        <stop offset="100%" stop-color="#fff5a8" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <g transform="translate(1078 152)">
      <circle r="150" fill="url(#lp-sun-glow-${id})" stroke="none"/>
      <g class="lp-sun-rays" stroke="#ffe57a" stroke-width="13" stroke-linecap="round" opacity=".44">${rays}</g>
      <path fill="#ffae26" d="M0 -78L18 -51L47 -66L47 -34L77 -23L55 2L76 26L46 33L44 66L17 51L-2 78L-19 51L-49 64L-47 32L-77 21L-54 -2L-75 -26L-45 -34L-42 -66L-16 -51Z"/>
      <circle r="54" fill="#ffe45a"/>
      <circle cx="-23" cy="5" r="7" fill="#ff9a73" opacity=".6" stroke="none"/>
      <circle cx="23" cy="5" r="7" fill="#ff9a73" opacity=".6" stroke="none"/>
      <path fill="none" stroke-width="5.5" d="M-19 -11Q-13 -19 -7 -11M7 -11Q13 -19 19 -11"/>
      <path fill="#ee5950" d="M-17 9Q0 16 17 8Q8 41 -17 9Z"/>
    </g>

    <path class="lp-clouds-a" fill="#fffdf3" opacity=".86" stroke="none"
      d="M-70 244Q-18 202 44 218Q78 168 144 188Q198 178 226 222Q262 224 278 248Z"/>
    <path class="lp-clouds-b" fill="#fffdf3" opacity=".84" stroke="none"
      d="M566 208Q596 168 644 182Q674 144 728 166Q768 162 786 206Z"/>
    <path class="lp-clouds-a" fill="#fffdf3" opacity=".7" stroke="none"
      d="M1090 298Q1124 258 1172 276Q1212 240 1270 264Q1302 260 1326 298Z"/>

    ${variantDetails('sunny', ctx.variant)}

    <path fill="#69c2ad" stroke="none"
      d="M-120 456L84 330L258 398L466 276L650 388L836 292L1024 378L1230 306L1420 366V760H-120Z"/>
    <path fill="#48a38f" stroke="none"
      d="M466 276L650 388L560 458L420 392ZM836 292L1024 378L928 456L790 388ZM84 330L258 398L184 448L56 392Z"/>

    <path fill="#7ecf48" d="M320 620Q520 492 676 370Q790 248 902 186Q1006 278 1088 388Q1194 490 1368 558V740H280Z"/>
    <path stroke="none" fill="#4aa453" d="M902 186Q1006 278 1088 388Q1194 490 1368 558V740H960Q888 578 872 476Q858 356 902 186Z"/>
    <path stroke="none" fill="#b8ec68" opacity=".65" d="M902 186Q818 250 746 332Q654 440 536 512Q678 398 790 300Q854 240 902 186Z"/>

    <g transform="translate(902 186)">
      <line x1="0" y1="0" x2="0" y2="-64" stroke="#151930" stroke-width="6"/>
      <g class="lp-pennant">
        <path fill="#ff5042" d="M0 -62Q28 -52 66 -62L52 -40L68 -24Q32 -12 0 -24Z"/>
      </g>
    </g>

    ${rollingRidgeBoulder(1012, 302)}

    <path class="lp-midground-ridge" fill="#6ec24f" stroke="none"
      d="M250 560C430 505 600 458 800 440C980 424 1140 432 1380 470V760H240Z"/>

    <g transform="translate(712 434) scale(0.95)">
      <path fill="none" stroke="#226e58" stroke-width="4" d="M-76 -2L-84 -24M-68 1L-67 -20M72 -2L81 -25"/>
      <ellipse cx="0" cy="0" rx="84" ry="25" fill="url(#lp-pond-${id})"/>
      <ellipse cx="-14" cy="-6" rx="46" ry="9" fill="#b9f4ff" opacity=".75" stroke="none"/>
      <path class="lp-pond-glint" fill="none" stroke="#fff" stroke-width="4" d="M-38 -2H-6M10 6H36"/>
    </g>

    ${friendlyBear(968, 388, 0.94)}
    <g transform="translate(1038 398) rotate(7)">
      <line x1="0" y1="0" x2="0" y2="32" stroke="#5a392a" stroke-width="5"/>
      <rect x="-15" y="-22" width="30" height="22" rx="4" fill="#ffe29a"/>
      <text x="0" y="-6" text-anchor="middle" stroke="none" fill="#b82920" style="font: 800 17px/1 Nunito, system-ui, sans-serif;">!</text>
    </g>

    ${goldenWaysideShrine(614, 378)}

    <path class="lp-foreground" fill="#b9e452"
      d="M-120 560C140 525 260 500 370 478C480 456 580 488 720 506C860 524 1010 504 1160 478C1240 464 1320 452 1400 444V760H-120Z"/>
    <path stroke="none" fill="#95c93f"
      d="M-120 620C200 580 440 600 720 628C960 650 1180 610 1400 580V760H-120Z"/>
    <path stroke="none" fill="#d8f27b" opacity=".55"
      d="M-120 560C140 525 260 500 370 478C480 456 580 488 720 506C600 502 480 486 366 500C250 514 120 540 -40 572Z"/>

    <path fill="none" stroke="#2d2942" stroke-width="5" stroke-dasharray="10 14"
      d="M356 478C454 464 532 436 604 406C672 378 764 378 824 334C864 304 886 254 902 200"/>

    ${baseCampSign(148, 512)}
    ${marmotAndRock(282, 476)}

    ${garyPointing(410, 415, 1.12, ctx.look)}

    <g fill="#f7fff0" stroke="none" opacity=".85">
      <circle cx="68" cy="520" r="3.2"/><circle cx="84" cy="536" r="2.4"/><circle cx="330" cy="512" r="3"/>
      <circle cx="486" cy="498" r="2.6"/><circle cx="612" cy="526" r="3"/><circle cx="886" cy="500" r="2.5"/>
    </g>

    ${pineTree(1188, 510, 1.24, '#1c7c66', '#69cd61')}
    ${pineTree(1252, 544, 1.45, '#156756', '#58bf57')}
    ${pineTree(1102, 500, 0.92, '#20826b', '#75d364')}
    ${pineTree(86, 542, 1.18, '#1a6f5b', '#5ec25c')}
    ${pineTree(190, 562, 0.82, '#21856e', '#70d066')}

    ${posterFrameAndStamp(entry, '#151930', '#ffc532', '#fff6df', ctx.mode)}
  </svg>`;
}

/* ── 2. Mt. Blunder: The Great Autumn Timber Disaster ─────────────────────── */

/** Stylized abandoned wooden timber mill with pitched sawtooth roof, spinning saw wheel & snapped ropes. */
function timberMillArt(x: number, y: number, scale: number): string {
  const teeth = Array.from({ length: 14 }, (_, i) => {
    const a1 = (i / 14) * Math.PI * 2;
    const a2 = ((i + 0.5) / 14) * Math.PI * 2;
    const a3 = ((i + 1) / 14) * Math.PI * 2;
    const ro = 48;
    const ri = 38;
    return `${i === 0 ? 'M' : 'L'}${px(Math.cos(a1) * ri)} ${px(Math.sin(a1) * ri)} L${px(Math.cos(a2) * ro)} ${px(Math.sin(a2) * ro)} L${px(Math.cos(a3) * ri)} ${px(Math.sin(a3) * ri)}`;
  }).join('') + 'Z';
  return `<g class="lp-timber-mill" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Stone & timber foundation stilts -->
    <rect x="-106" y="42" width="18" height="62" rx="3" fill="#4f2e1b"/>
    <rect x="86" y="42" width="18" height="62" rx="3" fill="#4f2e1b"/>
    <path fill="none" stroke="#3b2011" stroke-width="5" d="M-96 98L88 46M-96 46L88 98"/>
    <!-- Tall brick/iron mill chimney puffing soot -->
    <rect x="-78" y="-128" width="24" height="84" rx="2" fill="#5e3932"/>
    <rect x="-84" y="-134" width="36" height="10" rx="2" fill="#3b2524"/>
    <g class="lp-steam" fill="#4a3c5c" opacity=".52" stroke="none">
      <circle cx="-66" cy="-148" r="14"/><circle cx="-50" cy="-168" r="18"/><circle cx="-26" cy="-178" r="13"/>
    </g>
    <!-- Main weathered timber mill barn -->
    <rect x="-104" y="-42" width="208" height="90" rx="4" fill="#7c4727"/>
    <rect stroke="none" x="28" y="-40" width="76" height="88" fill="#572f19" opacity=".55"/>
    <!-- Vertical weathered plank lines -->
    <path fill="none" stroke="#472411" stroke-width="2" opacity=".6"
      d="M-80 -40V46M-54 -40V46M-28 -40V46M-2 -40V46M24 -40V46M50 -40V46M76 -40V46"/>
    <!-- Pitched cedar-shingle roof with jagged skylight -->
    <path fill="#a33c26" d="M-124 -38L-46 -98L18 -56L84 -92L126 -38Z"/>
    <path stroke="none" fill="#d4632c" opacity=".65" d="M-112 -42L-46 -92L-14 -70L-86 -42Z"/>
    <rect x="-46" y="-22" width="44" height="32" rx="3" fill="#ffcf6b"/>
    <line x1="-24" y1="-22" x2="-24" y2="10" stroke="#151930" stroke-width="3"/>
    <line x1="-46" y1="-6" x2="-2" y2="-6" stroke="#151930" stroke-width="3"/>
    <!-- Giant buzzing steel circular saw wheel protruding from the mill side -->
    <g class="lp-saw-wheel" transform="translate(88 -6)">
      <path fill="#d2dce8" d="${teeth}"/>
      <circle r="30" fill="#9fb0c7"/>
      <circle r="11" fill="#4f2d1b"/>
      <path fill="none" stroke="#ffffff" stroke-width="2.6" opacity=".7" d="M-20 -14A24 24 0 0 1 12 -22"/>
    </g>
    <!-- Snapped hanging winch rope & crooked CONDEMNED sign (clear of logs!) -->
    <path fill="none" stroke="#e0b878" stroke-width="4" d="M18 -56Q24 -22 14 24M14 24L4 36M14 24L22 38"/>
    <g transform="translate(-14 25) rotate(-5)">
      <rect x="-46" y="-12" width="92" height="24" rx="3" fill="#f7d35e"/>
      <text x="0" y="4" text-anchor="middle" stroke="none" fill="#9e201b" style="font: 900 10px/1 Nunito, system-ui, sans-serif; letter-spacing: .7px;">CONDEMNED</text>
    </g>
    <!-- Stacked cut logs beside base -->
    <g transform="translate(-88 46)">
      <circle cx="0" cy="0" r="10" fill="#c78b52"/><circle cx="0" cy="0" r="5" fill="#e6b87c" stroke="none"/>
      <circle cx="19" cy="0" r="10" fill="#b87842"/><circle cx="19" cy="0" r="5" fill="#e6b87c" stroke="none"/>
      <circle cx="10" cy="-16" r="10" fill="#d4965b"/><circle cx="10" cy="-16" r="5" fill="#f2ca8f" stroke="none"/>
    </g>
  </g>`;
}

/** Leaning collapsing wooden fire lookout tower struck by lightning. */
function fireLookoutTowerArt(x: number, y: number, scale: number): string {
  return `<g class="lp-lookout-tower" transform="translate(${x} ${y}) scale(${scale})">
    <g transform="rotate(14 0 110)">
      <!-- Tall splayed timber stilt legs with snapping cross-braces -->
      <path fill="none" stroke="#4f2d19" stroke-width="10" d="M-36 122L-18 -56M36 122L18 -56"/>
      <path fill="none" stroke="#854f2b" stroke-width="6" d="M-28 40L28 40M-23 -12L23 -12"/>
      <path fill="none" stroke="#63371c" stroke-width="4.5" d="M-34 98L28 40M34 98L-28 40M-26 36L20 -12M26 36L-18 -12"/>
      <!-- Snapped flying plank peeling off middle deck -->
      <rect x="20" y="16" width="38" height="7" rx="2" fill="#b8743e" transform="rotate(34 20 16)"/>
      <!-- Wooden balcony & glass observation cab -->
      <rect x="-46" y="-66" width="92" height="12" rx="3" fill="#8f552e"/>
      <path fill="none" stroke="#5e341a" stroke-width="4" d="M-42 -66V-86H42V-66M-20 -66V-86M20 -66V-86"/>
      <rect x="-32" y="-114" width="64" height="48" rx="3" fill="#a86839"/>
      <rect x="-25" y="-106" width="50" height="24" rx="2" fill="#ffe074"/>
      <path fill="none" stroke="#151930" stroke-width="2.5" d="M-8 -106V-82M9 -106V-82M-20 -96L-10 -86"/>
      <!-- Tilted pitched lookout roof & bent antenna -->
      <path fill="#a33c26" d="M-46 -112L0 -142L46 -112Z"/>
      <path fill="none" stroke="#2c3142" stroke-width="3.5" d="M0 -142L-4 -168"/>
      <circle cx="-4" cy="-168" r="4" fill="#ffe84a"/>
      <!-- Flying shingles & wood splinters from the lightning impact -->
      <rect x="34" y="-140" width="16" height="6" rx="1" fill="#8a301e" transform="rotate(28 42 -137)"/>
      <rect x="-56" y="-128" width="14" height="5" rx="1" fill="#c47e45" transform="rotate(-38 -49 -125)"/>
    </g>
  </g>`;
}

/** Big goofy grizzly lunging eagerly toward the speeding honey barrel. */
function hungryHoneyBear(x: number, y: number, scale: number): string {
  return `<g class="lp-honey-bear" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="48" rx="44" ry="9" fill="#2b170e" opacity=".32" stroke="none"/>
    <!-- Grounded back hind leg -->
    <path fill="#5c351e" d="M12 22L28 48H48Q50 38 40 32L24 12Z"/>
    <!-- Round chunky body leaning forward-left toward Gary's barrel -->
    <g transform="rotate(-14)">
      <ellipse cx="0" cy="14" rx="34" ry="32" fill="#7c4b2c"/>
      <ellipse cx="-8" cy="16" rx="20" ry="22" fill="#b88456" stroke="none"/>
      <!-- Outstretched giant paw desperately reaching UP-LEFT for honey -->
      <path fill="#6d4024" d="M-16 -2L-58 -36L-44 -48L-4 -14Z"/>
      <circle cx="-54" cy="-42" r="11" fill="#6d4024"/>
      <circle cx="-63" cy="-48" r="4" fill="#151930" stroke="none"/>
      <circle cx="-59" cy="-54" r="4" fill="#151930" stroke="none"/>
      <!-- Other paw reaching slightly lower -->
      <path fill="#7c4b2c" d="M10 4L-32 -12L-26 -24L16 -8Z"/>
      <circle cx="-32" cy="-18" r="9.5" fill="#7c4b2c"/>
      <!-- Expressive hungry bear head with shiny eyes & tongue -->
      <circle cx="-8" cy="-34" r="9" fill="#6d4024"/>
      <circle cx="20" cy="-30" r="9" fill="#6d4024"/>
      <circle cx="4" cy="-20" r="24" fill="#7c4b2c"/>
      <ellipse cx="-12" cy="-15" rx="14" ry="11" fill="#e0b88a" stroke="none"/>
      <ellipse cx="-20" cy="-19" rx="5.5" ry="3.6" fill="#151930" stroke="none"/>
      <circle cx="-10" cy="-26" r="3.2" fill="#151930" stroke="none"/>
      <circle cx="2" cy="-25" r="3" fill="#151930" stroke="none"/>
      <circle cx="-11" cy="-27.5" r="1.2" fill="#fff" stroke="none"/>
      <!-- Big happy drooling mouth -->
      <path fill="#a82d2d" d="M-20 -10Q-12 -2 -4 -9Q-10 4 -20 -10Z"/>
      <path fill="#ff8f8a" stroke="none" d="M-16 -6Q-11 -1 -7 -5Q-11 -1 -16 -6Z"/>
      <circle cx="-18" cy="-1" r="3" fill="#7ef2ff" stroke="#151930" stroke-width="1.6"/>
      <!-- Front foot planted on bank -->
      <ellipse cx="-18" cy="40" rx="14" ry="9" fill="#6d4024"/>
    </g>
  </g>`;
}

function autumnLeaves(coords: Array<[number, number, number, string]>): string {
  return coords.map(([x, y, rot, col]) =>
    `<g transform="translate(${x} ${y}) rotate(${rot})">
      <path fill="${col}" stroke="#151930" stroke-width="1.6" d="M0 -12L3 -5L11 -7L7 0L12 5L4 5L1 11L-1 11L-4 5L-12 5L-7 0L-11 -7L-3 -5Z"/>
      <line x1="0" y1="6" x2="0" y2="14" stroke="#151930" stroke-width="1.4"/>
    </g>`
  ).join('');
}

function stormPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  const flumeBg = 'M-80 278C140 318 390 368 650 416C900 462 1110 492 1360 518V568C1100 536 870 502 620 456C360 408 130 358 -80 326Z';
  const flumeWater = 'M-80 288C150 326 390 374 650 422C890 466 1100 494 1360 520V544C1090 514 875 484 630 440C370 392 140 344 -80 310Z';

  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0.15" y2="1">
        <stop offset="0%" stop-color="#221447"/>
        <stop offset="28%" stop-color="#5a3173"/>
        <stop offset="54%" stop-color="#ba4d40"/>
        <stop offset="78%" stop-color="#ea8c2d"/>
        <stop offset="100%" stop-color="#ffd56b"/>
      </linearGradient>
      <radialGradient id="lp-glow-${id}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#fff05e" stop-opacity=".75"/>
        <stop offset="100%" stop-color="#fff05e" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="lp-flume-water-${id}" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="#69d8e8"/>
        <stop offset="52%" stop-color="#3fa8d4"/>
        <stop offset="100%" stop-color="#f2b830"/>
      </linearGradient>
    </defs>

    <!-- Stormy violet-to-burnt-amber autumn sky -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Layered golden/crimson autumn mountain ridges receding into amber mist -->
    <path fill="#6d3a59" stroke="none"
      d="M-120 426L74 304L242 368L410 256L598 358L780 282L968 352L1154 274L1400 370V760H-120Z"/>
    <path fill="#943929" stroke="none"
      d="M-120 468L118 356L310 412L512 324L726 408L940 338L1140 402L1400 364V760H-120Z"/>

    <!-- Dense distant autumn canopy band (varied golden, orange & deep evergreen silhouettes) -->
    ${autumnEvergreen(72, 344, 0.9, '#19453b', '#336b56')}
    ${autumnMaple(208, 360, 0.94, '#e67622', '#b3421b')}
    ${autumnEvergreen(332, 368, 0.86, '#173d36', '#2c614d')}
    ${autumnMaple(458, 382, 0.78, '#f0ae22', '#c97814')}
    ${autumnEvergreen(932, 412, 0.96, '#1a423a', '#316954')}
    ${autumnMaple(1248, 398, 1.12, '#e36f1e', '#a83c17')}

    <!-- Blowing storm wind streaks -->
    <g class="lp-gale-streak" fill="#ffe2b0" stroke="none" opacity=".28">
      <path d="M980 220C820 242 680 264 520 278C692 276 846 258 996 238Z"/>
    </g>
    <g class="lp-gale-streak" fill="#ffd999" stroke="none" opacity=".22" style="animation-delay:-.9s">
      <path d="M1220 318C1060 338 900 356 740 366C912 370 1072 356 1236 336Z"/>
    </g>

    <!-- Collapsing wooden Fire Lookout Tower struck by the supercell -->
    ${fireLookoutTowerArt(1118, 336, 0.96)}

    <!-- Threatening anthropomorphic supercell firing a dramatic forked lightning bolt -->
    <g transform="translate(1038 118)">
      <ellipse class="lp-cloud-glow" cx="-10" cy="48" rx="165" ry="96" fill="url(#lp-glow-${id})" stroke="none"/>
      <g class="lp-lightning">
        <path fill="#fff35a" d="M-26 24L-54 78H-20L-34 128L38 66H6L24 24Z"/>
        <path fill="#ffd22b" d="M22 46L62 96H42L72 138L18 82H38Z"/>
      </g>
      <path fill="#3a2c59"
        d="M-98 34C-152 28 -122 -42 -78 -28C-64 -96 28 -96 52 -44Q104 -54 102 -10C156 -4 130 46 80 38Z"/>
      <path stroke="none" fill="#5e4687" opacity=".68"
        d="M-76 -22C-60 -74 20 -78 44 -34Q86 -44 90 -10C46 -26 -24 -24 -76 -22Z"/>
      <path fill="none" stroke="#151930" stroke-width="5" d="M-38 -24L-10 -11M38 -24L10 -11"/>
      <path fill="none" stroke="#fff7b8" stroke-width="5.5" d="M-22 -8v5M22 -8v5"/>
      <path fill="none" stroke="#151930" stroke-width="4.5" d="M-18 14Q0 -2 18 14"/>
    </g>

    <!-- Stylized abandoned Timber Mill on the upper-left-center slope (clear of Gary!) -->
    ${timberMillArt(408, 286, 0.92)}

    <!-- Golden beehives dangling cleanly off the grounded autumn pine bough -->
    <g transform="translate(888 296)">
      <path fill="#3b2419" d="M84 -102V162H68V-102Z"/>
      <path fill="#1a423a" d="M76 -152L34 -72H56L22 -24H128L96 -72H118Z"/>
      ${hangingHive(18, 12)}
    </g>

    <!-- Rotating Mt. Blunder Easter egg cameo -->
    ${variantDetails('storm', ctx.variant)}

    <!-- Warm autumn hillside behind the flume trestles -->
    <path fill="#b8491d" stroke="none"
      d="M-120 508Q160 442 460 472Q780 500 1080 438Q1230 408 1400 426V760H-120Z"/>

    <!-- Towering wooden trestle stilts supporting the diagonal timber flume -->
    <g class="lp-flume-trestles">
      <path fill="#5c341b" d="M126 322H144V580H126ZM268 352H286V580H268ZM420 384H438V600H420ZM574 416H592V620H574ZM738 450H756V640H738ZM910 478H928V640H910ZM1088 504H1106V640H1088Z"/>
      <path fill="none" stroke="#3b2011" stroke-width="4.5"
        d="M144 388L268 468M268 388L144 468M286 418L420 492M420 418L286 492M438 446L574 516M574 446L438 516M592 472L738 542M738 472L592 542M756 494L910 564M910 494L756 564"/>
    </g>

    <!-- Sweeping Diagonal Timber Flume rushing water & foaming honey down-right -->
    <g class="lp-timber-flume">
      <path fill="#7c4727" d="${flumeBg}"/>
      <path fill="url(#lp-flume-water-${id})" stroke="none" d="${flumeWater}"/>
      <!-- Whitewater foam & honey-gold streaks rushing down the flume -->
      <path fill="none" stroke="#fff6df" stroke-width="4" stroke-dasharray="28 18" opacity=".82"
        d="M-60 298C160 338 396 384 654 432C892 476 1100 502 1350 526"/>
      <path fill="none" stroke="#ffd24a" stroke-width="3" stroke-dasharray="14 26" opacity=".88"
        d="M160 348C340 384 520 418 720 454"/>
      <!-- Snapped timber outer wall planks & splintered brackets -->
      <path fill="none" stroke="#472411" stroke-width="3"
        d="M68 296L62 342M198 320L192 368M344 352L338 398M502 384L496 432M664 418L658 466M826 446L820 492M996 474L990 520"/>
      <!-- Flying broken wooden board spinning off the flume side -->
      <rect x="698" y="384" width="38" height="9" rx="2" fill="#a86434" transform="rotate(-24 717 388)"/>
    </g>

    <!-- Right autumn timber bank with big hungry grizzly reaching for Gary's honey barrel -->
    <path fill="#7c3118" d="M842 464Q980 426 1138 452Q1250 470 1400 456V760H824Z"/>
    ${hungryHoneyBear(978, 396, 1.05)}

    <!-- Spilled golden honey puddle & abandoned ranger mug/hat on left timber bank -->
    <path class="lp-foreground" fill="#4f2d1b"
      d="M-120 474Q40 448 214 482Q390 518 620 502Q840 486 1050 516Q1220 540 1400 506V760H-120Z"/>
    <path stroke="none" fill="#8f3f1b" opacity=".82"
      d="M-120 474Q40 448 214 482Q390 518 620 502Q400 532 190 506Q20 482 -120 498Z"/>
    <g transform="translate(226 488)">
      <!-- Abandoned ranger hat & tipped coffee mug -->
      <ellipse cx="0" cy="0" rx="24" ry="7" fill="#5e3e26"/>
      <path fill="#805734" d="M-12 -1L-8 -16Q0 -20 8 -16L12 -1Z"/>
      <rect x="28" y="-10" width="14" height="12" rx="2" fill="#d94538" transform="rotate(68 35 -4)"/>
    </g>

    <!-- Hero Gary surfing the runaway ribbed HONEY barrel down the diagonal flume! -->
    ${garyBarrelSurfing(636, 365, 1.14, ctx.look)}

    <!-- Foreground framing autumn maples & evergreens -->
    ${autumnMaple(52, 526, 1.25, '#e85d1a', '#a82a1a')}
    ${autumnEvergreen(134, 540, 0.92, '#173d36', '#2e6650')}
    ${autumnMaple(1248, 520, 1.32, '#f0a61c', '#bd5a14')}
    ${autumnEvergreen(1184, 544, 0.98, '#1b473d', '#33705a')}

    <!-- Crisp swirling autumn leaves & golden honey splashes trailing diagonally -->
    ${autumnLeaves([
      [196, 232, -24, '#ff7b24'],
      [348, 208, 40, '#ffd038'],
      [518, 224, -48, '#d93829'],
      [742, 266, 22, '#ff8e2b'],
      [818, 198, -32, '#ffd038'],
      [924, 286, 54, '#e34824'],
      [1184, 222, -18, '#ffbe2b'],
      [388, 392, 16, '#ffd038'],
      [738, 356, -62, '#d93829'],
      [1044, 344, 38, '#ff7b24'],
    ])}

    ${posterFrameAndStamp(entry, '#151930', '#ffb82e', '#fff6df', ctx.mode)}
  </svg>`;
}

/* ── 3. Mt. Wipeout: The World's Worst Ski Holiday ────────────────────────── */

/** Abandoned A-frame alpine ski lodge perched on the far right snowy ridge. */
function skiLodgeArt(x: number, y: number, scale: number): string {
  return `<g class="lp-ski-lodge" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Chimney puffing lazy woodsmoke -->
    <rect x="26" y="-86" width="16" height="44" rx="2" fill="#5e3d3a"/>
    <g class="lp-steam" fill="#eaf8ff" stroke="none" opacity=".7">
      <circle cx="34" cy="-98" r="9"/><circle cx="46" cy="-114" r="12"/><circle cx="62" cy="-126" r="8"/>
    </g>
    <!-- Steep snow-buried A-frame wooden chalet -->
    <path fill="#7a4628" d="M-54 12L0 -74L54 12Z"/>
    <path stroke="none" fill="#522c18" opacity=".45" d="M0 -74L54 12H0Z"/>
    <path fill="#ff5a36" d="M-68 18L0 -84L68 18L56 22L0 -66L-56 22Z"/>
    <!-- Thick pillowy roof snowdrift -->
    <path fill="#f4fcff" d="M-62 6Q-38 -36 0 -86Q38 -36 62 6Q46 14 34 0Q16 -24 0 -58Q-16 -24 -34 0Q-46 14 -62 6Z"/>
    <!-- Warm cozy glowing windows & tiny doorway -->
    <rect x="-16" y="-36" width="32" height="20" rx="3" fill="#ffe270"/>
    <line x1="0" y1="-36" x2="0" y2="-16" stroke="#151930" stroke-width="2.5"/>
    <rect x="-12" y="-8" width="24" height="22" rx="2" fill="#ffcf54"/>
    <!-- Crooked resort banner flapping from eave -->
    <g transform="translate(-52 24) rotate(-6)">
      <rect x="-32" y="-11" width="64" height="22" rx="3" fill="#ff5a36"/>
      <text x="0" y="3.5" text-anchor="middle" stroke="none" fill="#fffaf0" style="font: 900 8.5px/1 Nunito, system-ui, sans-serif; letter-spacing: .6px;">SKI LODGE</text>
    </g>
  </g>`;
}

/** Monstrous curling Hokusai-style avalanche wave devouring the mountainside. */
function avalancheWaveArt(id: string): string {
  return `<g class="lp-avalanche">
    <!-- Explosive bright-white powder spray billowing behind the wave crest -->
    <g fill="#f2fbff" stroke="none" opacity=".9">
      <circle cx="386" cy="146" r="32"/><circle cx="448" cy="162" r="42"/><circle cx="516" cy="186" r="36"/>
      <circle cx="576" cy="218" r="28"/><circle cx="622" cy="252" r="20"/><circle cx="322" cy="158" r="28"/>
    </g>
    <!-- Giant sweeping wave body rushing down-right -->
    <path fill="url(#lp-avalanche-${id})"
      d="M-100 182Q40 162 190 156Q358 148 488 188Q612 226 654 316Q674 362 630 398Q574 440 502 406Q466 388 492 346Q522 296 474 268Q412 232 316 266Q230 296 154 352Q46 430 -100 470Z"/>
    <!-- Deep icy-lavender & alpine-blue inner barrel shadow -->
    <path stroke="none" fill="#7c9ed4" opacity=".62"
      d="M-100 326Q40 278 190 250Q340 222 454 252Q524 270 506 324Q494 356 462 346Q492 296 420 274Q322 246 190 292Q60 338 -100 416Z"/>
    <path stroke="none" fill="#467cb5" opacity=".48"
      d="M-100 388Q70 336 226 300Q360 270 432 294Q320 292 190 338Q48 390 -100 456Z"/>
    <!-- Swirling foam crests & speed arcs inside the wave -->
    <path fill="none" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity=".9"
      d="M-60 218Q120 188 308 186Q458 184 564 238M-30 258Q142 226 312 222Q442 218 524 264"/>
    <!-- Tumbling helpless pine trees & broken resort fence swept up in the snow wave -->
    <g transform="translate(268 232) rotate(-52) scale(.78)">
      ${snowSpruce(0, 0, 1, '#1d5669', '#eafaff', '#2a344c')}
    </g>
    <g transform="translate(426 218) rotate(36) scale(.62)">
      ${snowSpruce(0, 0, 1, '#1a4a5e', '#f2fcff', '#2a344c')}
    </g>
    <!-- Flying red resort fence post & stray ski pole -->
    <g transform="translate(534 256) rotate(-32)">
      <rect x="-18" y="-4" width="36" height="8" rx="2" fill="#ff5a36"/>
      <rect x="-10" y="-12" width="5" height="24" rx="1" fill="#f7d58a"/>
    </g>
    <g transform="translate(364 196) rotate(48)">
      <line x1="-24" y1="0" x2="24" y2="0" stroke="#e03c2c" stroke-width="4"/>
      <circle cx="18" cy="0" r="5" fill="#46dce6"/>
    </g>
    <!-- Trailing foamy finger tendrils curling past the crest -->
    <g fill="#f4fcff" stroke="#151930" stroke-width="2.4">
      <circle cx="654" cy="284" r="11"/><circle cx="680" cy="308" r="8"/><circle cx="662" cy="342" r="9"/>
      <circle cx="590" cy="364" r="10"/><circle cx="556" cy="396" r="7.5"/>
    </g>
  </g>`;
}

function glacierPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b1638"/>
        <stop offset="36%" stop-color="#194278"/>
        <stop offset="72%" stop-color="#48b2d4"/>
        <stop offset="100%" stop-color="#d4f6fc"/>
      </linearGradient>
      <linearGradient id="lp-aurora-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#4cf5b5" stop-opacity=".75"/>
        <stop offset="52%" stop-color="#72ecff" stop-opacity=".55"/>
        <stop offset="100%" stop-color="#9e7bff" stop-opacity=".62"/>
      </linearGradient>
      <linearGradient id="lp-avalanche-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="58%" stop-color="#dcf4ff"/>
        <stop offset="100%" stop-color="#9cc6eb"/>
      </linearGradient>
      <linearGradient id="lp-ice-lake-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3cd8df"/>
        <stop offset="65%" stop-color="#1893b0"/>
        <stop offset="100%" stop-color="#0e5a7c"/>
      </linearGradient>
    </defs>

    <!-- Crisp alpine twilight sky & shimmering northern aurora ribbons -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>
    <g fill="#fff8d6" stroke="none" opacity=".78">
      <circle cx="486" cy="72" r="2.6"/><circle cx="678" cy="54" r="2.2"/><circle cx="888" cy="82" r="3"/>
      <circle cx="1096" cy="64" r="2.4"/><circle cx="1222" cy="126" r="2.1"/>
    </g>
    <g class="lp-aurora">
      <path stroke="none" fill="url(#lp-aurora-${id})" opacity=".58"
        d="M320 122Q560 44 820 112T1340 88L1340 164Q1090 132 820 168T320 184Z"/>
    </g>

    <!-- Distant lavender-blue alpine skyline -->
    <path fill="#47669e" stroke="none"
      d="M-120 426L110 264L300 356L540 218L760 330L980 202L1170 296L1400 220V760H-120Z"/>
    <path fill="#d4edff" stroke="none" opacity=".52"
      d="M980 202L1032 252L998 242L978 264L954 240L930 250ZM540 218L590 274L554 264L538 282L516 260Z"/>

    <!-- Abandoned Ski Lodge perched on the far right ridge + broken chairlift -->
    <path fill="#dceeff" d="M890 456Q1040 318 1190 336Q1300 348 1400 398V560H860Z"/>
    <path stroke="none" fill="#9fb9e0" opacity=".68" d="M1110 340Q1230 352 1400 398V560H1080Z"/>
    ${skiLodgeArt(1122, 342, 0.96)}

    <!-- Broken sagging chairlift cable snapping from tower with dangling tilted orange chair -->
    <g class="lp-ski-lift">
      <path fill="#203152" d="M976 410L988 264H1002L1014 410ZM985 292H1005M982 332H1008M979 372H1011"/>
      <path fill="none" stroke="#151930" stroke-width="3.6" d="M994 264Q1120 224 1288 188M994 264Q944 282 908 308"/>
      <!-- Frayed snapped cable curl -->
      <path fill="none" stroke="#151930" stroke-width="2.6" d="M908 308Q894 316 898 326M908 308Q898 302 888 306"/>
      <!-- Dangling broken orange chair swinging awkwardly -->
      <g class="lp-cable-car" transform="translate(944 286) rotate(24)">
        <line x1="0" y1="-2" x2="0" y2="28" stroke="#151930" stroke-width="3.5"/>
        <path fill="#ff5a36" d="M-18 28H18L14 46H-14Z"/>
        <path fill="none" stroke="#151930" stroke-width="3" d="M-13 46V58H13V46"/>
      </g>
    </g>

    <!-- Monstrous Hokusai-style curling Avalanche Wave roaring down from the left! -->
    ${avalancheWaveArt(id)}

    <!-- Cracked glowing turquoise Frozen Glacier Lake at the landing zone -->
    <g class="lp-glacier-lake" transform="translate(888 476)">
      <ellipse cx="0" cy="0" rx="224" ry="42" fill="url(#lp-ice-lake-${id})"/>
      <path stroke="none" fill="#b8fcff" opacity=".52" d="M-158 -16Q-62 -32 64 -20Q12 -6 -98 -6Z"/>
      <!-- Jagged cartoon ice cracks radiating across the frozen lake -->
      <path fill="none" stroke="#eaffff" stroke-width="3.4"
        d="M-64 -20L-22 2L-42 22M-22 2L28 -8L68 18M28 -8L42 -28M-112 6L-64 -2"/>
      <!-- Small erupting steam geyser bursting through the cracked glacier! -->
      <g transform="translate(114 -6)">
        <ellipse cx="0" cy="2" rx="34" ry="10" fill="#c7693a"/>
        <ellipse cx="0" cy="0" rx="22" ry="6" fill="#52e3f7"/>
        <g class="lp-steam">
          <path stroke="none" fill="#ecfcff" opacity=".76" d="M-10 0Q-18 -46 -26 -96Q-4 -116 14 -106Q32 -112 34 -84Q22 -42 12 0Z"/>
          <circle cx="-10" cy="-104" r="16" fill="#f2fdff" opacity=".82" stroke="none"/>
          <circle cx="14" cy="-114" r="20" fill="#ffffff" opacity=".85" stroke="none"/>
        </g>
      </g>
    </g>

    <!-- Steep curved wooden-framed ski jump ramp blasting skyward from lower-left! -->
    <g class="lp-ski-chute">
      <path fill="#1b3a66" d="M-10 580Q260 562 496 472Q618 424 720 356L748 394Q622 482 478 540Q260 618 -10 620Z"/>
      <path fill="#f2fcff" d="M-20 554Q250 538 486 446Q608 398 712 332L734 360Q620 434 494 484Q258 574 -20 584Z"/>
      <!-- Punchy red-orange resort edge stripes along the kicker ramp -->
      <path fill="none" stroke="#ff5a36" stroke-width="7" stroke-linecap="round"
        d="M128 538Q320 510 502 440Q618 396 710 336"/>
      <path fill="none" stroke="#85d5f2" stroke-width="3.5"
        d="M84 564Q290 542 492 464Q612 418 718 348"/>
      <!-- Colorful slalom piste flags curving up the ski jump -->
      ${slalomGate(334, 496, 12, '#ff5a36')}
      ${slalomGate(494, 444, -8, '#1fc6d4')}
      ${slalomGate(642, 376, -24, '#ff5a36')}
    </g>

    <!-- Springy golden-rimmed Nimbus Cloud cushion positioned right under Gary's jump arc! -->
    ${nimbusCushion(742, 404)}
    <path fill="none" stroke="#fff6df" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 12" opacity=".88"
      d="M750 364Q776 322 818 292"/>

    <!-- Foreground crisp snowbank sweeping cleanly underneath the jump and lake -->
    <path class="lp-foreground" fill="#e8f9ff"
      d="M-120 542Q140 504 388 532Q660 562 930 510Q1140 470 1400 492V760H-120Z"/>
    <path stroke="none" fill="#a8c9e8" opacity=".68"
      d="M-120 606Q210 568 540 598Q920 628 1400 566V760H-120Z"/>

    <!-- Unaware snowman peacefully waving right next to total alpine annihilation -->
    ${hikerSnowman(1176, 488, 0.96)}

    <!-- Rotating Mt. Wipeout Easter egg cameo -->
    ${variantDetails('glacier', ctx.variant)}

    <!-- Dynamic sky-high sledding Gary launching violently off the jump lip! -->
    ${garySledding(834, 276, 1.18, ctx.look)}

    <!-- Sharp crystalline ice spires & snow-crusted spruces framing edges -->
    ${iceSpireCluster(44, 578, 1.05)}
    ${iceSpireCluster(1292, 540, 1.02)}
    ${snowSpruce(108, 536, 0.96, '#1c5669', '#f2fcff', '#2a344c')}
    ${snowSpruce(1262, 496, 1.24, '#164558', '#e6f8ff', '#222b40')}
    ${snowSpruce(1328, 522, 0.92, '#226575', '#f2fcff', '#2a344c')}

    ${posterFrameAndStamp(entry, '#151930', '#4cf5b5', '#fff6df', ctx.mode)}
  </svg>`;
}

/* ── 4. Mt. Sizzle: Vintage Tropical Volcano Adventure Poster ──────────────── */

function chomperPlantArt(x: number, y: number, scale: number): string {
  return `<g class="lp-chomper" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="6" rx="34" ry="8" fill="#151930" opacity=".28" stroke="none"/>
    <!-- Lush jungle leaf rosette at base -->
    <path fill="#1b7a48" d="M-38 2Q-26 -20 -4 -8Q-18 6 -38 2ZM36 2Q24 -22 4 -8Q18 6 36 2Z"/>
    <path fill="#2ca85d" d="M-24 6Q-18 -18 0 -10Q-8 6 -24 6ZM24 6Q16 -18 0 -10Q10 6 24 6Z"/>
    <!-- Curving vine stem -->
    <path fill="#1e8a4c" d="M-7 0Q-14 -38 0 -72L10 -68Q-1 -36 6 0Z"/>
    <!-- Hinged carnivorous jaws facing left toward Gary -->
    <g transform="translate(2 -74)">
      <!-- Crimson inner mouth -->
      <path fill="#c42749" d="M-38 -10Q-10 -34 26 -14Q28 10 10 22Q-18 28 -36 10Q-18 0 -38 -10Z"/>
      <!-- Upper green jaw & highlight -->
      <path fill="#27a354" d="M-40 -14Q-24 -44 10 -36Q32 -30 30 -6Q4 -16 -40 -14Z"/>
      <path stroke="none" fill="#5ce07f" opacity=".55" d="M-28 -22Q-12 -38 14 -31Q16 -22 -14 -20Z"/>
      <!-- Lower green jaw -->
      <path fill="#1e8747" d="M-36 10Q-16 32 14 24Q30 18 28 -2Q2 12 -36 10Z"/>
      <!-- Serrated cartoon white teeth -->
      <path fill="#fff8e8" d="M-32 -12L-26 -2L-20 -12L-14 -1L-8 -11L-2 -2L4 -10"/>
      <path fill="#fff8e8" d="M-28 11L-22 2L-16 12L-10 3L-4 12L2 4L8 10"/>
      <!-- Glowing dangling berry lure -->
      <path fill="none" stroke="#3fd16a" stroke-width="3.2" d="M-12 -34Q-38 -48 -52 -24"/>
      <circle cx="-54" cy="-16" r="18" fill="#ff5a7a" opacity=".28" stroke="none"/>
      <circle cx="-54" cy="-16" r="9.5" fill="#ff476c"/>
      <circle cx="-57" cy="-19" r="3" fill="#ffd6df" stroke="none"/>
      <path fill="#fff8d6" stroke="none" d="M-68 -28L-66 -34L-64 -28L-58 -26L-64 -24L-66 -18L-68 -24L-74 -26Z"/>
    </g>
  </g>`;
}

function tikiTotemArt(x: number, y: number, scale: number): string {
  return `<g class="lp-tiki-totem" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="4" rx="26" ry="6" fill="#151930" opacity=".26" stroke="none"/>
    <path fill="#5d4234" d="M-19 2L-23 -88Q0 -98 23 -88L19 2Z"/>
    <path stroke="none" fill="#7c5944" d="M-16 0L-19 -84Q-6 -90 2 -88L0 0Z"/>
    <!-- Carved feathered crown -->
    <path fill="#2ca85d" d="M-18 -86L-28 -114L-10 -94L0 -120L10 -94L28 -114L18 -86Z"/>
    <!-- Glowing carved tiki eyes & fierce grin -->
    <path fill="#2c1d18" d="M-16 -70L-4 -64L-14 -56ZM16 -70L4 -64L14 -56Z"/>
    <circle cx="-10" cy="-63" r="2.6" fill="#ffae34" stroke="none"/>
    <circle cx="10" cy="-63" r="2.6" fill="#ffae34" stroke="none"/>
    <path fill="#452f24" d="M-5 -62H5L8 -44H-8Z"/>
    <rect x="-15" y="-36" width="30" height="16" rx="4" fill="#2c1d18"/>
    <path fill="#fff3d6" d="M-11 -35V-21M-4 -35V-21M4 -35V-21M11 -35V-21" stroke="#fff3d6" stroke-width="3"/>
    <!-- Hibiscus flower garland -->
    <circle cx="-14" cy="-10" r="6" fill="#ff5e7e"/>
    <circle cx="0" cy="-6" r="6.5" fill="#ffd24a"/>
    <circle cx="14" cy="-10" r="6" fill="#ff5e7e"/>
  </g>`;
}

function lavaVentAndBomb(x: number, y: number): string {
  return `<g class="lp-lava-vent">
    <!-- Dotted parabolic mortar telegraph arc -->
    <path fill="none" stroke="#151930" stroke-width="4.5" stroke-dasharray="2 14" opacity=".6"
      d="M${x + 4} ${y - 24}Q${x + 125} ${y - 220} ${x + 258} ${y - 168}"/>
    <path fill="none" stroke="#ffd859" stroke-width="2.6" stroke-dasharray="2 14" opacity=".92"
      d="M${x + 4} ${y - 24}Q${x + 125} ${y - 220} ${x + 258} ${y - 168}"/>
    <!-- Obsidian mortar vent crater -->
    <g transform="translate(${x} ${y})">
      <ellipse cx="0" cy="-22" rx="34" ry="18" fill="#ff7a24" opacity=".32" stroke="none"/>
      <path fill="#3a2f3d" d="M-34 8L-22 -24H22L34 8Z"/>
      <path stroke="none" fill="#544459" d="M-30 6L-20 -22H-2L-6 6Z"/>
      <ellipse cx="0" cy="-24" rx="22" ry="7" fill="#ff6a1a"/>
      <ellipse cx="0" cy="-24" rx="13" ry="4" fill="#ffe066" stroke="none"/>
    </g>
    <!-- Blazing airborne Lava Bomb near top of arc -->
    <g class="lp-lava-bomb" transform="translate(${x + 196} ${y - 186})">
      <circle r="28" fill="#ff7a24" opacity=".32" stroke="none"/>
      <path fill="#ff6a1a" stroke="none" opacity=".72" d="M-10 4Q-36 12 -56 26Q-34 22 -8 14Z"/>
      <path fill="#ffe066" stroke="none" opacity=".8" d="M-12 6Q-28 12 -42 20Q-26 16 -10 11Z"/>
      <path fill="#3b262a" d="M-15 -6L-6 -16L10 -14L17 -2L12 12L-4 16L-16 8Z"/>
      <path fill="none" stroke="#ff8a24" stroke-width="3" d="M-8 -8L4 -2L-2 9M4 -2L12 4"/>
      <path fill="none" stroke="#ffe46b" stroke-width="1.5" d="M-7 -7L4 -2L-1 8"/>
    </g>
  </g>`;
}

function sizzleSmoresMarmot(x: number, y: number): string {
  return `
    <g class="lp-marmot" transform="translate(${x} ${y - 10})">
      <path fill="#8b5a35" d="M12 -4Q28 -12 26 -24Q19 -16 8 -12Z"/>
      <ellipse cx="0" cy="-12" rx="16" ry="18" fill="#b07a4a"/>
      <ellipse cx="-2" cy="-8" rx="9" ry="12" fill="#d8b07a" stroke="none"/>
      <circle cx="-12" cy="-42" r="4.5" fill="#9e6d43"/>
      <circle cx="6" cy="-42" r="4.5" fill="#9e6d43"/>
      <circle cx="-3" cy="-32" r="13" fill="#b98352"/>
      <ellipse cx="-8" cy="-28" rx="7.5" ry="5.5" fill="#e8c392" stroke="none"/>
      <circle cx="-11" cy="-34" r="2" fill="#151930" stroke="none"/>
      <circle cx="-2" cy="-34" r="2" fill="#151930" stroke="none"/>
      <circle cx="-10" cy="-28" r="2" fill="#151930" stroke="none"/>
      <!-- Roasting stick + marshmallow held out toward the lava glow -->
      <path fill="none" stroke="#5a3928" stroke-width="3.2" d="M-12 -16L-50 -24"/>
      <rect x="-58" y="-31" width="12" height="10" rx="3" fill="#fff7e6" transform="rotate(12 -52 -26)"/>
      <path stroke="none" fill="#d98a38" opacity=".65" d="M-57 -26Q-52 -22 -47 -25L-47 -21Q-52 -19 -57 -22Z"/>
    </g>
    <g class="lp-marmot-rock" transform="translate(${x} ${y})">
      <path fill="#524654" d="M-38 14Q-34 -6 -10 -10Q16 -14 34 4Q40 16 20 18H-26Q-38 18 -38 14Z"/>
      <path stroke="none" fill="#6f5f70" d="M-26 0Q-10 -8 12 -6Q22 -2 28 4Q10 0 -14 2Z"/>
    </g>`;
}

function volcanoPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1d123b"/>
        <stop offset="30%" stop-color="#69234d"/>
        <stop offset="62%" stop-color="#d64e38"/>
        <stop offset="86%" stop-color="#ff993e"/>
        <stop offset="100%" stop-color="#ffe078"/>
      </linearGradient>
      <radialGradient id="lp-caldera-glow-${id}" cx="50%" cy="50%" r="52%">
        <stop offset="0%" stop-color="#ffe57a" stop-opacity=".85"/>
        <stop offset="48%" stop-color="#ff6e24" stop-opacity=".42"/>
        <stop offset="100%" stop-color="#ff5214" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="lp-lava-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffe266"/>
        <stop offset="32%" stop-color="#ff8a1f"/>
        <stop offset="72%" stop-color="#e83f14"/>
        <stop offset="100%" stop-color="#9e1c14"/>
      </linearGradient>
      <radialGradient id="lp-halo-glow-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff4a8" stop-opacity=".72"/>
        <stop offset="100%" stop-color="#ffd24a" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="lp-lava-haze-${id}" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#ff8c24" stop-opacity=".52"/>
        <stop offset="100%" stop-color="#ff8c24" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- Tropical twilight volcanic sky -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Twilight stars & rising glowing embers -->
    <g fill="#fff5cc" stroke="none" opacity=".75">
      <circle cx="136" cy="84" r="2.6"/><circle cx="294" cy="62" r="2"/><circle cx="446" cy="108" r="2.4"/>
      <circle cx="696" cy="72" r="2.2"/><circle cx="842" cy="96" r="2.8"/><circle cx="1184" cy="88" r="2.5"/>
    </g>
    <g fill="#ffd25a" stroke="none" opacity=".78">
      <circle cx="868" cy="242" r="3.4"/><circle cx="912" cy="198" r="2.6"/><circle cx="1054" cy="212" r="3.2"/>
      <circle cx="1126" cy="256" r="2.4"/><circle cx="774" cy="284" r="2.5"/><circle cx="534" cy="396" r="2.8"/>
      <circle cx="692" cy="418" r="3"/><circle cx="758" cy="454" r="2.6"/>
    </g>

    ${variantDetails('volcano', ctx.variant)}

    <!-- Distant jagged volcanic jungle ridge silhouettes -->
    <path fill="#4d2642" stroke="none"
      d="M-120 448L62 326L194 374L348 278L502 368L658 292L794 362L1176 286L1380 398V760H-120Z"/>
    <path fill="#381d38" stroke="none" opacity=".7"
      d="M348 278L502 368L416 426L318 360ZM658 292L794 362L718 424L620 356Z"/>

    <!-- Backlit caldera aura & billowing volcanic ash plume -->
    <ellipse cx="972" cy="182" rx="220" ry="135" fill="url(#lp-caldera-glow-${id})" stroke="none"/>
    <g class="lp-steam">
      <circle cx="932" cy="144" r="40" fill="#4f3548" opacity=".82" stroke="none"/>
      <circle cx="984" cy="110" r="54" fill="#634052" opacity=".84" stroke="none"/>
      <circle cx="1046" cy="98" r="46" fill="#7a4c58" opacity=".78" stroke="none"/>
      <circle cx="1108" cy="112" r="38" fill="#593a4d" opacity=".72" stroke="none"/>
      <circle cx="1164" cy="126" r="28" fill="#4a3142" opacity=".62" stroke="none"/>
      <!-- Warm orange magma under-lighting on the plume base -->
      <ellipse cx="972" cy="156" rx="68" ry="20" fill="#ff9438" opacity=".52" stroke="none"/>
    </g>

    <!-- Towering sculpted caldera volcano with molten lava-fall cascades -->
    <path fill="#452b3c" d="M686 580L822 332L904 182L942 194L972 178L1006 194L1042 182L1126 322L1308 560V640H672Z"/>
    <path stroke="none" fill="#2b1b2b" d="M972 178L1006 194L1042 182L1126 322L1308 560V640H1024L986 420L964 282Z"/>
    <path stroke="none" fill="#6b3e4c" opacity=".62" d="M904 182L942 194L912 310L820 454L746 532L822 332Z"/>
    <!-- Glowing crater rim & winding lava-falls -->
    <path fill="url(#lp-lava-${id})"
      d="M908 184L942 194L972 178L1006 194L1038 184L1024 222Q1006 254 1022 292Q1042 336 1020 388L1002 384Q1020 338 998 294Q984 264 988 230L968 236Q952 276 926 324Q902 370 916 424L896 424Q880 368 906 318Q930 270 936 226Z"/>
    <path stroke="none" fill="#fff3a8" opacity=".75"
      d="M926 186L944 192L972 181L1004 192L1020 186L1006 206L972 198L940 206Z"/>

    <!-- Summit flag planted heroically on the upper caldera shoulder -->
    <g transform="translate(888 212)">
      <line x1="0" y1="0" x2="0" y2="-52" stroke="#151930" stroke-width="5.5"/>
      <g class="lp-pennant">
        <path fill="#ff5042" d="M0 -50Q26 -42 58 -52L46 -32L60 -18Q28 -8 0 -18Z"/>
      </g>
    </g>

    <!-- Midground basalt ledge + smoking Lava Vent mortar launching an arcing Lava Bomb -->
    <path fill="#332638" d="M-80 490L64 436L192 442L318 446L412 486L432 580H-80Z"/>
    <path stroke="none" fill="#4f3b52" d="M-80 490L64 436L192 442L318 446L348 460L188 458L62 452L-80 504Z"/>
    ${lavaVentAndBomb(244, 444)}

    <!-- Deep molten lava gorge with glowing convective ripples, bubbles & rising heat haze -->
    <rect x="372" y="476" width="530" height="248" fill="#1e1320" stroke="none"/>
    <rect x="382" y="424" width="510" height="132" fill="url(#lp-lava-haze-${id})" stroke="none"/>
    <path fill="url(#lp-lava-${id})" stroke="none"
      d="M380 546Q456 534 534 548T696 544T892 548V740H380Z"/>
    <path fill="none" stroke="#fff094" stroke-width="4" opacity=".82"
      d="M406 566Q468 556 524 568M586 564Q648 552 714 566M760 562Q814 554 868 564"/>
    <g fill="#ffae2b">
      <ellipse cx="472" cy="548" rx="14" ry="8"/>
      <ellipse cx="628" cy="552" rx="18" ry="10"/>
      <ellipse cx="786" cy="547" rx="13" ry="7.5"/>
    </g>
    <g fill="#fff3a8" stroke="none" opacity=".85">
      <ellipse cx="468" cy="545" rx="6" ry="3"/>
      <ellipse cx="623" cy="548" rx="7.5" ry="3.6"/>
      <ellipse cx="783" cy="544" rx="5" ry="2.6"/>
    </g>

    <!-- Hexagonal basalt column cliff walls framing the lava gorge -->
    <g fill="#3a2f40">
      <rect x="386" y="492" width="28" height="190" rx="3"/>
      <rect x="412" y="512" width="26" height="180" rx="3" fill="#4b3d52"/>
      <rect x="836" y="506" width="26" height="186" rx="3" fill="#4b3d52"/>
      <rect x="860" y="488" width="28" height="196" rx="3"/>
    </g>
    <!-- Orange lava rim-light reflected up the basalt cliff faces -->
    <path stroke="none" fill="#ff7a24" opacity=".36" d="M432 512H438V680H432ZM836 506H842V680H836Z"/>

    <!-- Crumbling basalt bridge mid-collapse across the gorge -->
    <g class="lp-crumble-bridge">
      <path fill="#524657" d="M430 492H514L508 516H430Z"/>
      <path stroke="none" fill="#78687d" d="M432 494H510L508 501H432Z"/>
      <g transform="translate(562 508) rotate(11)">
        <path fill="#453a4a" d="M-40 -12H36L42 12H-36Z"/>
        <path stroke="none" fill="#6b5c70" d="M-38 -10H34L36 -3H-36Z"/>
        <path fill="none" stroke="#151930" stroke-width="2.4" d="M-8 -11L-2 0L-10 11"/>
      </g>
      <g transform="translate(654 522) rotate(-14)">
        <path fill="#4c4052" d="M-38 -11H38L32 12H-34Z"/>
        <path fill="none" stroke="#151930" stroke-width="2.4" d="M6 -10L0 2L8 11"/>
      </g>
      <path fill="#524657" d="M746 496H846V520H754Z"/>
      <path stroke="none" fill="#78687d" d="M748 498H844V505H750Z"/>
      <!-- Falling fractured basalt chunks tumbling into the lava -->
      <path fill="#3f3445" d="M598 532L612 528L614 542L600 544ZM688 538L700 534L704 546L690 548Z"/>
    </g>

    <!-- Radiant Halo Tether anchor + double-layered elastic golden beam straight to Gary's swinging hand -->
    <g class="lp-tether-halo">
      <circle cx="668" cy="214" r="68" fill="url(#lp-halo-glow-${id})" stroke="none"/>
      <!-- Elastic golden beam from halo anchor (668, 224) straight into Gary's gripping hand (603, 325) -->
      <path fill="none" stroke="#151930" stroke-width="11" d="M668 224Q644 274 603 325"/>
      <path fill="none" stroke="#ffd84d" stroke-width="7" d="M668 224Q644 274 603 325"/>
      <path fill="none" stroke="#fffbe0" stroke-width="2.8" d="M668 224Q644 274 603 325"/>
      <!-- Tilted golden Halo ring + inner shimmer + orbiting diamond sparkles -->
      <g transform="translate(668 214) rotate(-8)">
        <ellipse cx="0" cy="0" rx="44" ry="14" fill="none" stroke="#151930" stroke-width="13"/>
        <ellipse cx="0" cy="0" rx="44" ry="14" fill="none" stroke="#ffd84d" stroke-width="7.5"/>
        <ellipse cx="0" cy="-2" rx="40" ry="11" fill="none" stroke="#fff9d6" stroke-width="2.4" opacity=".9"/>
        <path fill="#fff8c4" stroke="none" d="M-54 -14L-51 -22L-48 -14L-40 -11L-48 -8L-51 0L-54 -8L-62 -11Z"/>
        <path fill="#fff8c4" stroke="none" d="M52 8L54 2L56 8L62 10L56 12L54 18L52 12L46 10Z"/>
        <circle cx="44" cy="-18" r="3.5" fill="#fffbe6" stroke="none"/>
      </g>
      <!-- Glowing latch knot gripped in Gary's hand -->
      <circle cx="603" cy="325" r="10" fill="#ffe46b"/>
      <circle cx="603" cy="325" r="5" fill="#fffdf0" stroke="none"/>
    </g>

    <!-- Swinging Gary soaring joyfully over the lava gorge -->
    ${garySwinging(594, 376, 1.12, ctx.look)}

    <!-- Foreground emerald volcanic jungle banks -->
    <path class="lp-foreground" fill="#2ea868"
      d="M-120 526C20 488 154 480 282 486C358 490 412 496 444 504L420 760H-120Z"/>
    <path stroke="none" fill="#1e804f"
      d="M-120 600C60 568 240 578 430 598L420 760H-120Z"/>
    <path stroke="none" fill="#5ce084" opacity=".52"
      d="M-100 524C34 490 156 484 282 490C348 494 402 500 434 508C386 508 320 502 254 502C136 502 18 514 -92 540Z"/>

    <path fill="#26945c"
      d="M832 502C932 486 1054 474 1184 482C1268 486 1344 494 1400 504V760H854Z"/>
    <path stroke="none" fill="#1b7549"
      d="M846 588C988 574 1170 576 1400 594V760H854Z"/>
    <path stroke="none" fill="#54d47c" opacity=".48"
      d="M844 502C944 488 1058 478 1184 486C1260 490 1336 498 1392 506C1272 500 1168 496 1052 498C962 500 894 506 844 514Z"/>

    <!-- Left bank: Carved Tiki Totem & weathered 'HOT SOUP' hazard sign -->
    ${tikiTotemArt(162, 492, 0.96)}
    <g transform="translate(342 496) rotate(-5)">
      <line x1="0" y1="0" x2="0" y2="-48" stroke="#5a392a" stroke-width="6"/>
      <rect x="-42" y="-70" width="84" height="32" rx="5" fill="#f6d58a"/>
      <text x="0" y="-56" text-anchor="middle" stroke="none" fill="#b82920" style="font: 800 10px/1 Nunito, system-ui, sans-serif; letter-spacing: 1px;">HOT SOUP</text>
      <text x="0" y="-44" text-anchor="middle" stroke="none" fill="#151930" style="font: 800 8px/1 Nunito, system-ui, sans-serif; letter-spacing: .8px;">NO SWIMMING</text>
    </g>

    <!-- Right bank: Hungry Chomper Plant & marshmallow-roasting marmot -->
    ${chomperPlantArt(924, 492, 1.02)}
    ${sizzleSmoresMarmot(1098, 486)}

    <!-- Lush tropical jungle fern rosettes & hibiscus blooms along foreground edges -->
    <g fill="#1c8750">
      <path d="M238 518Q218 492 192 498Q214 506 238 518ZM238 518Q234 484 252 472Q248 496 238 518ZM238 518Q264 494 286 502Q262 510 238 518Z"/>
      <path d="M1018 508Q996 482 974 490Q996 498 1018 508ZM1018 508Q1016 476 1034 466Q1028 488 1018 508ZM1018 508Q1044 488 1064 496Q1040 502 1018 508Z"/>
    </g>
    <g stroke="none">
      <circle cx="242" cy="508" r="6" fill="#ff5e7e"/><circle cx="242" cy="508" r="2.2" fill="#ffe066"/>
      <circle cx="1024" cy="498" r="6" fill="#ff9e3d"/><circle cx="1024" cy="498" r="2.2" fill="#fff6c7"/>
    </g>

    <!-- Curved tropical coconut palms framing both sides with unique placements -->
    ${tropicalPalm(54, 538, 1.24, 1, '#1b8559', '#4bd47a')}
    ${tropicalPalm(124, 514, 0.88, 1, '#229662', '#5ce084')}
    ${tropicalPalm(1224, 534, 1.32, -1, '#18754e', '#44c472')}
    ${tropicalPalm(1148, 508, 0.92, -1, '#208c5c', '#54d47c')}

    ${posterFrameAndStamp(entry, '#151930', '#ff8a3d', '#fff6df', ctx.mode)}
  </svg>`;
}

/* ── 5. Mt. Mirage: The Impossible Sun-Clock Temple ────────────────────────── */

/** Carved temple Sphinx-Marmot keeping solemn watch on a sandstone plinth. */
function sphinxMarmotArt(x: number, y: number, scale: number): string {
  return `<g class="lp-sphinx-marmot" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-56" y="4" width="112" height="16" rx="3" fill="#b87642"/>
    <rect x="-48" y="-4" width="96" height="10" rx="2" fill="#d49858"/>
    <path fill="#dfa866" d="M-38 -4Q-42 -36 -18 -40H14Q30 -40 32 -14L48 -14Q54 -14 54 -4Z"/>
    <path stroke="none" fill="#b87840" opacity=".55" d="M-36 -4H52V-10H-36Z"/>
    <path fill="#274b8a" d="M-4 -42L-24 -12H-6L2 -34L12 -12H30L14 -42Z"/>
    <path fill="none" stroke="#ffd24a" stroke-width="3" d="M-14 -32H18M-18 -24H22M-20 -16H24"/>
    <circle cx="4" cy="-46" r="19" fill="#e6b676"/>
    <circle cx="-12" cy="-58" r="5" fill="#d49858"/>
    <circle cx="20" cy="-58" r="5" fill="#d49858"/>
    <circle cx="0" cy="-48" r="2.4" fill="#151930" stroke="none"/>
    <circle cx="11" cy="-48" r="2.4" fill="#151930" stroke="none"/>
    <ellipse cx="6" cy="-42" rx="4.2" ry="2.6" fill="#6b3e24"/>
    <rect x="2" y="-39" width="4" height="5" rx="1" fill="#fff6e0"/>
    <rect x="6" y="-39" width="4" height="5" rx="1" fill="#fff6e0"/>
    <circle cx="4" cy="-68" r="7" fill="#ffd24a"/>
  </g>`;
}

/** Toothed interlocking antique-gold gear wheel for the colossal sun-clock mechanism. */
function clockGear(cx: number, cy: number, rOuter: number, rInner: number, teethCount: number, fill: string): string {
  const segs: string[] = [];
  for (let i = 0; i < teethCount; i++) {
    const a0 = (i / teethCount) * Math.PI * 2;
    const a1 = ((i + 0.3) / teethCount) * Math.PI * 2;
    const a2 = ((i + 0.5) / teethCount) * Math.PI * 2;
    const a3 = ((i + 0.8) / teethCount) * Math.PI * 2;
    segs.push(
      `${i === 0 ? 'M' : 'L'}${px(Math.cos(a0) * rInner)} ${px(Math.sin(a0) * rInner)}`,
      `L${px(Math.cos(a1) * rOuter)} ${px(Math.sin(a1) * rOuter)}`,
      `L${px(Math.cos(a2) * rOuter)} ${px(Math.sin(a2) * rOuter)}`,
      `L${px(Math.cos(a3) * rInner)} ${px(Math.sin(a3) * rInner)}`,
    );
  }
  const holeR = rInner * 0.42;
  return `<g transform="translate(${cx} ${cy})">
    <path fill="${fill}" d="${segs.join('')}Z"/>
    <circle r="${px(holeR)}" fill="#252354"/>
    <circle r="${px(holeR * 0.5)}" fill="none" stroke="#ffe074" stroke-width="2.4"/>
  </g>`;
}

/** Tall angled bronze mirror redirecting solar rays — plus a comical reflected mini-Gary! */
function sunClockMirror(x: number, y: number, rot: number, showReflectedGary: boolean, look: GaryLook): string {
  const reflection = showReflectedGary ? `
    <!-- Reflected mini-Gary waving cheerfully inside the right bronze mirror! -->
    <g transform="translate(0 -2) scale(-0.42 0.42)">
      <circle cx="0" cy="-22" r="18" fill="#ffe4c4"/>
      <path fill="${look.swatch.hat}" d="M-18 -24Q0 -46 18 -24Z"/>
      <circle cx="-5" cy="-22" r="2.6" fill="#151930" stroke="none"/>
      <circle cx="6" cy="-22" r="2.6" fill="#151930" stroke="none"/>
      <path fill="#c43a32" d="M-6 -14Q2 -9 9 -14Q2 -5 -6 -14Z"/>
      <path fill="${look.swatch.shirt}" d="M-12 -2H12L14 26H-14Z"/>
      <path fill="${look.swatch.shirt}" d="M12 0L32 -22L38 -15L16 10Z"/>
    </g>` : '';
  return `<g class="lp-sun-mirror" transform="translate(${x} ${y}) rotate(${rot})">
    <path fill="#9e5d2a" d="M-10 42L-6 58H6L10 42Z"/>
    <ellipse cx="0" cy="0" rx="26" ry="44" fill="#c9881d"/>
    <ellipse cx="0" cy="0" rx="19" ry="36" fill="#2ee6d6"/>
    <ellipse cx="-6" cy="-12" rx="5" ry="18" fill="#d9fffb" opacity=".55" stroke="none" transform="rotate(8 -6 -12)"/>
    ${reflection}
    <ellipse cx="0" cy="0" rx="19" ry="36" fill="none" stroke="#151930" stroke-width="2.5"/>
  </g>`;
}

/** Colossal tilted temple hourglass pouring glowing turquoise sand UPWARDS in defiance of time. */
function upwardHourglass(x: number, y: number, id: string): string {
  return `<g class="lp-hourglass" transform="translate(${x} ${y}) rotate(-8)">
    <!-- Soft Chrono stasis halo behind the hourglass -->
    <ellipse cx="0" cy="0" rx="116" ry="132" fill="url(#lp-chrono-glow-${id})" stroke="none"/>
    <ellipse cx="0" cy="0" rx="98" ry="118" fill="none" stroke="#88fff2" stroke-width="2.4" stroke-dasharray="10 8" opacity=".68"/>
    <!-- Twin carved brass pillars -->
    <rect x="-54" y="-82" width="10" height="164" rx="3" fill="#c9881d"/>
    <rect x="44" y="-82" width="10" height="164" rx="3" fill="#c9881d"/>
    <!-- Ornate glass upper & lower bulbs -->
    <path fill="#1d2452" fill-opacity=".68"
      d="M-42 -78Q-44 -16 0 0Q44 -16 42 -78Z M-42 78Q-44 16 0 0Q44 16 42 78Z"/>
    <!-- Bottom reservoir sand lifting into the neck -->
    <path fill="#2ee6d6" stroke="none" d="M-36 74Q-22 36 0 18Q22 36 36 74Z"/>
    <path fill="#88fff2" stroke="none" opacity=".82" d="M-24 72Q-12 44 0 28Q12 44 24 72Z"/>
    <!-- Glowing UPWARD sand stream rising past the waist into the top bulb! -->
    <path fill="none" stroke="#88fff2" stroke-width="5.5" stroke-linecap="round" d="M0 32V-52"/>
    <path fill="none" stroke="#fff9c4" stroke-width="2.2" stroke-dasharray="6 9" d="M0 30V-58"/>
    <!-- Floating turquoise sand cloud pooling at the top! -->
    <path fill="#2ee6d6" stroke="none" opacity=".9" d="M-26 -72Q-12 -52 0 -64Q12 -52 26 -72Z"/>
    <g fill="#88fff2" stroke="none">
      <circle cx="-14" cy="-34" r="3.4"/><circle cx="12" cy="-22" r="2.8"/><circle cx="-6" cy="-50" r="2.5"/>
      <circle cx="18" cy="-42" r="3.2"/><circle cx="6" cy="4" r="3"/>
    </g>
    <!-- Glass specular highlight arcs -->
    <path fill="none" stroke="#d9fffb" stroke-width="3.2" opacity=".62"
      d="M-30 -64Q-30 -32 -12 -14M-30 62Q-30 32 -12 14"/>
    <!-- Heavy antique gold top & bottom caps -->
    <rect x="-64" y="-94" width="128" height="18" rx="5" fill="#e6aa2e"/>
    <rect x="-64" y="76" width="128" height="18" rx="5" fill="#e6aa2e"/>
    <rect x="-52" y="-104" width="104" height="10" rx="3" fill="#ffd862"/>
    <rect x="-52" y="94" width="104" height="10" rx="3" fill="#ffd862"/>
  </g>`;
}

function desertPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  // Astronomical degree ticks radiating cleanly around the colossal sun-clock ring.
  const tickMarks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r1 = i % 3 === 0 ? 196 : 210;
    const r2 = 228;
    return `<line x1="${px(Math.cos(a) * r1)}" y1="${px(Math.sin(a) * r1)}" x2="${px(Math.cos(a) * r2)}" y2="${px(Math.sin(a) * r2)}" stroke-width="${i % 3 === 0 ? '4' : '2.2'}"/>`;
  }).join('');

  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0%" stop-color="#0f1738"/>
        <stop offset="32%" stop-color="#2e2b6b"/>
        <stop offset="64%" stop-color="#6b4482"/>
        <stop offset="86%" stop-color="#d67f3a"/>
        <stop offset="100%" stop-color="#ffd978"/>
      </linearGradient>
      <radialGradient id="lp-eclipse-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fffce0" stop-opacity=".95"/>
        <stop offset="40%" stop-color="#ffd24a" stop-opacity=".6"/>
        <stop offset="76%" stop-color="#2ee6d6" stop-opacity=".2"/>
        <stop offset="100%" stop-color="#2ee6d6" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="lp-chrono-glow-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#88fff2" stop-opacity=".48"/>
        <stop offset="72%" stop-color="#2ee6d6" stop-opacity=".16"/>
        <stop offset="100%" stop-color="#2ee6d6" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <!-- Deep midnight-indigo-to-violet-to-amber cosmic desert sky -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Subtle twinkling stars & faint constellation lines (fill="none" so paths stay crisp lines!) -->
    <g fill="none" stroke="#fff2c2" stroke-width="1.4" opacity=".32">
      <path d="M980 96L1048 128L1118 88M1120 198L1196 164L1230 226"/>
    </g>
    <g fill="#fff8d6" stroke="none" opacity=".78">
      <circle cx="486" cy="54" r="2.2"/><circle cx="622" cy="40" r="2.6"/><circle cx="980" cy="96" r="2.6"/>
      <circle cx="1048" cy="128" r="2"/><circle cx="1118" cy="88" r="2.8"/><circle cx="1196" cy="164" r="2.4"/>
      <circle cx="1230" cy="226" r="2"/><circle cx="242" cy="216" r="1.8"/>
    </g>

    <!-- Distant faint pyramid silhouette & subtle celestial gateway glow on left horizon -->
    <path fill="#4a3363" stroke="none" opacity=".68"
      d="M-60 518L116 376L294 518Z M214 522L316 438L418 522Z"/>
    <path fill="#2d1e47" stroke="none" opacity=".52" d="M116 376L294 518H116Z"/>

    <!-- Floating distant celestial gateway arch behind the sun-clock -->
    <path fill="none" stroke="#ffe478" stroke-width="6" opacity=".28"
      d="M448 532V298A248 248 0 0 1 944 298V532"/>

    <!-- Interlocking background antique-gold gear wheels flanking the central astrolabe -->
    ${clockGear(934, 278, 112, 92, 14, '#c9881d')}
    ${clockGear(468, 404, 88, 70, 12, '#a86724')}
    ${clockGear(918, 442, 70, 56, 10, '#e0a230')}

    <!-- COLOSSAL INTERLOCKING SUN-CLOCK ASTROLABE (circular centerpiece!) -->
    <g class="lp-sundial lp-sun-clock" transform="translate(696 312)">
      <!-- Radiant golden/turquoise celestial halo behind the rings -->
      <circle r="312" fill="url(#lp-eclipse-${id})" stroke="none"/>
      <!-- Outer carved sandstone & antique-gold bezel -->
      <circle r="244" fill="none" stroke="#c9881d" stroke-width="26"/>
      <circle r="244" fill="none" stroke="#151930" stroke-width="4"/>
      <circle r="231" fill="none" stroke="#ffe074" stroke-width="3.5"/>
      <!-- Degree tick marks & astronomical ring notches -->
      <g stroke="#151930" stroke-linecap="round">${tickMarks}</g>
      <!-- Secondary rotating bronze astrolabe ring (tilted eccentric orbit) -->
      <g class="lp-clock-ring">
        <ellipse cx="0" cy="0" rx="194" ry="86" fill="none" stroke="#2ee6d6" stroke-width="5" opacity=".78" transform="rotate(-18)"/>
        <ellipse cx="0" cy="0" rx="174" ry="118" fill="none" stroke="#ffd24a" stroke-width="4" stroke-dasharray="22 14" opacity=".88" transform="rotate(22)"/>
      </g>
      <!-- Recessed engraved indigo clock face -->
      <circle r="168" fill="#1d2252" fill-opacity=".86" stroke="#f2b938" stroke-width="6"/>
      <!-- Concentric engraved zodiac/celestial arcs inside the dial -->
      <circle r="132" fill="none" stroke="#2ee6d6" stroke-width="2" stroke-dasharray="6 10" opacity=".6"/>
      <circle r="96" fill="none" stroke="#ffd24a" stroke-width="2.5" opacity=".72"/>
      <!-- Celestial Eclipse Core -->
      <circle r="68" fill="#ffe66b" stroke="#151930" stroke-width="4"/>
      <circle r="50" fill="#14183a" stroke="#f2b938" stroke-width="3.5"/>
      <path fill="#88fff2" stroke="none" d="M-6 0L0 -42L6 0L0 42Z M-42 0L0 -6L42 0L0 6Z" opacity=".78"/>
      <!-- Ornate Giant Hour & Minute Hands (Gary hangs off the upper-right minute hand, clear of the slip!) -->
      <g transform="rotate(-52)">
        <path fill="#e6aa2e" d="M-9 18L-6 -108L0 -132L6 -108L9 18Z"/>
        <circle cx="0" cy="-94" r="5" fill="#2ee6d6"/>
      </g>
      <g transform="rotate(74)">
        <path fill="#ffd862" d="M-11 22L-8 -164L0 -198L8 -164L11 22Z"/>
        <circle cx="0" cy="-136" r="6" fill="#2ee6d6"/>
      </g>
      <circle r="16" fill="#f2b938"/>
      <circle r="7" fill="#fff8c4" stroke="none"/>
    </g>

    <!-- Redirected golden-and-turquoise solar beams bouncing between ancient mirrors into the floating receptor crystal! -->
    <g class="lp-mirror-beams" fill="none" stroke-linecap="round">
      <path stroke="#2ee6d6" stroke-width="18" opacity=".28" d="M696 312L496 206L942 184L1068 332"/>
      <path stroke="#ffd24a" stroke-width="7.5" d="M696 312L496 206L942 184L1068 332"/>
      <path stroke="#ffffff" stroke-width="2.6" d="M696 312L496 206L942 184L1068 332"/>
    </g>

    <!-- Pivoted ancient bronze mirrors (right mirror reflects a comical mini-Gary waving back!) -->
    ${sunClockMirror(496, 206, 28, false, ctx.look)}
    ${sunClockMirror(942, 184, -22, true, ctx.look)}

    <!-- Colossal tilted Hourglass pouring glowing turquoise sand UPWARDS! -->
    ${upwardHourglass(262, 316, id)}

    <!-- Broken sandstone platforms hovering mysteriously in Chrono stasis -->
    <g class="lp-chrono-slabs">
      <g transform="translate(1068 364) rotate(-5)">
        <path fill="none" stroke="#88fff2" stroke-width="2.4" stroke-dasharray="6 6" d="M-54 22H54"/>
        <path fill="#d48d4e" d="M-64 -10H64L50 14H-52Z"/>
        <path fill="#f0b66c" stroke="none" d="M-60 -8H60L54 -2H-56Z"/>
        <!-- Glowing turquoise receiver crystal catching the redirected solar beam -->
        <circle cx="0" cy="-28" r="24" fill="#88fff2" opacity=".36" stroke="none"/>
        <path fill="#2ee6d6" d="M0 -48L14 -28L0 -10L-14 -28Z"/>
        <path fill="#d9fffb" stroke="none" opacity=".7" d="M0 -44L8 -28L0 -22Z"/>
      </g>
      <g transform="translate(454 468) rotate(6)">
        <path fill="none" stroke="#88fff2" stroke-width="2.2" stroke-dasharray="5 5" d="M-38 18H38"/>
        <path fill="#c47e44" d="M-46 -8H46L34 12H-36Z"/>
      </g>
      <!-- Tiny pebbles frozen mid-air -->
      <path fill="#d99454" d="M404 398L416 392L420 404L406 408ZM996 318L1010 312L1012 326L998 326Z"/>
    </g>

    <!-- Rotating Mt. Mirage Easter egg cameo -->
    ${variantDetails('desert', ctx.variant)}

    <!-- Soft drifting desert sand dunes lapping softly around the half-buried sun-clock base -->
    <path class="lp-foreground" fill="#c2743b"
      d="M-120 538Q120 492 360 546Q680 606 960 536Q1180 486 1400 508V760H-120Z"/>
    <path stroke="none" fill="#e6a760" opacity=".68"
      d="M-120 538Q120 492 360 546Q200 526 10 548Q-60 558 -120 568ZM960 536Q1180 486 1400 508V538Q1200 518 960 562Z"/>
    <!-- Engraved sandstone ruin glyph block on left dune -->
    <g fill="none" stroke="#7d411c" stroke-width="2.4" opacity=".62">
      <circle cx="98" cy="544" r="7"/><path d="M58 544H78M118 544H138"/>
    </g>

    <!-- Solemn carved Sphinx-Marmot keeping eternal watch on the right sandstone plinth -->
    ${sphinxMarmotArt(1134, 512, 1.04)}

    <!-- Brand-new Gary pose: dangling gleefully off the giant angled golden clock hand! -->
    ${garyClockHanging(788, 332, 1.12, ctx.look)}

    <!-- Warm drifting golden sand motes across the eclipse glow -->
    <g fill="#ffe88a" stroke="none" opacity=".78">
      <circle cx="384" cy="248" r="3"/><circle cx="564" cy="148" r="2.6"/><circle cx="818" cy="176" r="3.2"/>
      <circle cx="972" cy="414" r="2.8"/><circle cx="598" cy="492" r="3.4"/><circle cx="394" cy="442" r="2.4"/>
    </g>

    ${posterFrameAndStamp(entry, '#151930', '#ffd24a', '#fff6df', ctx.mode)}
  </svg>`;
}

/**
 * 100% bespoke Mt. Audacity pose: Gary blasting joyfully out of an EXPRESS UP Pneumatic Soul-Tube
 * like a human cannonball — waving his #9,999 queue ticket, high-five hand reaching for the Sun!
 */
function garyTubeCannonball(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-gary lp-gary-floating" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Emerald pneumatic blast burst & whoosh lines right behind his kicking boots -->
    <g stroke="none">
      <circle cx="-66" cy="36" r="18" fill="#8fffc4" opacity=".68"/>
      <circle cx="-50" cy="48" r="13" fill="#e8fff2" opacity=".82"/>
      <circle cx="-78" cy="20" r="11" fill="#52f29c" opacity=".55"/>
    </g>
    <path fill="none" stroke="#fff6cf" stroke-width="3.6" stroke-linecap="round" opacity=".85"
      d="M-92 44Q-74 34 -56 30M-84 58Q-64 48 -46 42M-86 14Q-66 8 -48 10"/>

    <g transform="rotate(-24)">
      <!-- Hiking pack bumped back by the tube blast + fluttering strap -->
      <rect x="-34" y="-8" width="24" height="30" rx="8" fill="${swatch.hat}" transform="rotate(-14 -22 7)"/>
      <rect x="-31" y="-16" width="18" height="11" rx="5" fill="${swatch.accent}" transform="rotate(-14 -22 7)"/>
      <path stroke="none" fill="#151930" opacity=".16" d="M-24 -6H-12V20H-24Z" transform="rotate(-14 -22 7)"/>
      <!-- Wind-whipped camp scarf streaming behind -->
      <path fill="${swatch.accent}" d="M-8 -8Q-34 -22 -64 -10L-56 1Q-32 -8 -6 0Z"/>
      <path fill="none" stroke="#fff6df" stroke-width="2" opacity=".55" d="M-16 -7Q-36 -14 -54 -7"/>

      <!-- Kicking cannonball legs & chunky hiking boots trailing out of the tube nozzle -->
      <path fill="${swatch.shorts}" d="M-18 14L-44 26L-38 38L-12 28L-36 44L-26 52L4 30L10 18Z"/>
      <path fill="#5a3928" d="M-54 22L-42 38Q-38 42 -43 46L-50 48L-62 32Q-64 26 -54 22Z"/>
      <path stroke="none" fill="#7c523c" d="M-54 25L-46 36L-51 39L-58 29Z"/>
      <path fill="#5a3928" d="M-40 42L-26 52Q-21 55 -25 60L-32 62L-46 50Q-48 45 -40 42Z"/>
      <path stroke="none" fill="#7c523c" d="M-39 45L-29 53L-33 56L-42 49Z"/>

      <!-- Barrel-chested flying torso with cel shading -->
      <path fill="${swatch.shirt}" d="M-16 -6Q4 -16 24 -4L16 26Q-2 30 -16 20Z"/>
      <path stroke="none" fill="#151930" opacity=".15" d="M4 -8L24 -4L16 26L2 27Z"/>

      <!-- Back arm thrown high waving a fluttering pink #9,999 Heaven HR deli ticket! -->
      <path fill="${swatch.shirt}" d="M-10 -6L-28 -36L-18 -42L0 -10Z"/>
      <circle cx="-24" cy="-40" r="6" fill="#ffe4c4"/>
      <g transform="translate(-32 -60) rotate(-18)">
        <path fill="#ff8aa1" d="M-18 -14H18V12L12 16L6 12L0 16L-6 12L-12 16L-18 12Z"/>
        <rect x="-13" y="-9" width="26" height="17" rx="2" fill="#fff8eb" stroke="none"/>
        <text x="0" y="3" text-anchor="middle" stroke="none" fill="#c92334"
          style="font: 900 8.5px/1 Nunito, system-ui, sans-serif;">#9999</text>
      </g>

      <!-- Lead superhero arm thrust far forward-right for an eager high-five with the Sun! -->
      <path fill="${swatch.shirt}" d="M18 -4L56 -16L60 -5L20 9Z"/>
      <circle cx="60" cy="-12" r="7" fill="#ffe4c4"/>
      <path fill="none" stroke="#ffe45a" stroke-width="3" stroke-linecap="round"
        d="M70 -20L78 -26M74 -10L84 -10M70 0L78 6"/>

      <!-- Huge ecstatic 3/4 head with sparkling eyes, rosy cheeks & giant open grin -->
      <circle cx="14" cy="-24" r="21" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-5 -19Q-2 -4 16 -4Q28 -5 32 -16Q22 -9 10 -10Q0 -11 -5 -19Z"/>
      <circle cx="20" cy="-26" r="3.4" fill="#151930" stroke="none"/>
      <circle cx="29" cy="-25" r="3.1" fill="#151930" stroke="none"/>
      <circle cx="19" cy="-27.5" r="1.2" fill="#ffffff" stroke="none"/>
      <circle cx="28" cy="-26.5" r="1.1" fill="#ffffff" stroke="none"/>
      <circle cx="12" cy="-19" r="3.6" fill="#ff8f80" opacity=".62" stroke="none"/>
      <path fill="#c43a32" d="M16 -16Q25 -12 32 -16Q28 -2 15 -8Q14 -13 16 -16Z"/>
      <path fill="#ff8f8a" stroke="none" d="M20 -8Q24 -10 28 -7Q24 -4 20 -8Z"/>
      <path fill="#ffffff" stroke="none" d="M18 -15Q24 -13 30 -15L29 -12Q24 -11 19 -12Z"/>
      ${hatOnHead(look, 14, -24, 1.02, -8)}
    </g>
  </g>`;
}

/* ── 6. Mt. Audacity: Bespoke Art-Deco Cloud Metropolis & Tube-Cannonball Finale Poster ── */

function celestialPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  // Crisp Art-Deco geometric sunburst wedges radiating from the upper-right solar zenith.
  const decoRays = Array.from({ length: 14 }, (_, i) => {
    const a1 = (-172 + i * 16) * (Math.PI / 180);
    const a2 = a1 + 7.5 * (Math.PI / 180);
    const x1 = 1046 + Math.cos(a1) * 1280;
    const y1 = 186 + Math.sin(a1) * 1280;
    const x2 = 1046 + Math.cos(a2) * 1280;
    const y2 = 186 + Math.sin(a2) * 1280;
    return `<polygon points="1046,186 ${px(x1)},${px(y1)} ${px(x2)},${px(y2)}"/>`;
  }).join('');

  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stop-color="#193b7a"/>
        <stop offset="40%" stop-color="#4b84d2"/>
        <stop offset="76%" stop-color="#b8dcf9"/>
        <stop offset="100%" stop-color="#fff4d6"/>
      </linearGradient>
      <radialGradient id="lp-corona-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fffce6" stop-opacity=".96"/>
        <stop offset="46%" stop-color="#ffe169" stop-opacity=".6"/>
        <stop offset="82%" stop-color="#ffb142" stop-opacity=".18"/>
        <stop offset="100%" stop-color="#ffb142" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="lp-stair-${id}" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0%" stop-color="#dbe6fa"/>
        <stop offset="52%" stop-color="#fff5df"/>
        <stop offset="100%" stop-color="#ffe082"/>
      </linearGradient>
      <linearGradient id="lp-tube-glass-${id}" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0%" stop-color="#22d478" stop-opacity=".72"/>
        <stop offset="55%" stop-color="#7effb9" stop-opacity=".62"/>
        <stop offset="100%" stop-color="#c9ffe0" stop-opacity=".75"/>
      </linearGradient>
    </defs>

    <!-- Radiant Royal-Sapphire-to-Ivory Daylight Celestial Sky + Art-Deco Sunburst Wedges -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>
    <g fill="#fff8d8" opacity=".13" stroke="none">${decoRays}</g>

    <!-- Subtle High-Altitude Stars & Concentric Art-Deco Celestial Compass Rings -->
    <g fill="#fff9d6" stroke="none" opacity=".78">
      <circle cx="520" cy="64" r="2.6"/><circle cx="662" cy="48" r="2.2"/>
      <circle cx="842" cy="74" r="2.8"/><circle cx="1192" cy="70" r="2.6"/>
      <circle cx="1224" cy="144" r="2"/>
    </g>
    <g fill="none" stroke="#fff6cf" opacity=".28">
      <circle cx="1046" cy="186" r="244" stroke-width="3" stroke-dasharray="18 14"/>
      <circle cx="1046" cy="186" r="372" stroke-width="2"/>
      <circle cx="1046" cy="186" r="515" stroke-width="2" stroke-dasharray="10 18"/>
    </g>

    <!-- Distant Art-Deco Cloud City Silhouettes & Layered Cumulus Horizon -->
    <g class="lp-sky-city" fill="#6b96d4" stroke="none" opacity=".52">
      <path d="M56 540V326H86V282H120V326H152V540ZM282 540V342H310V304H344V342H372V540ZM602 540V296H630V250H668V296H696V540ZM1148 540V314H1176V270H1210V314H1240V540Z"/>
    </g>
    <path class="lp-clouds-a" fill="#e6f2ff" opacity=".82" stroke="none"
      d="M-90 436Q22 382 132 406Q214 352 336 392Q432 366 516 420Q628 378 740 432V610H-90Z"/>
    <path class="lp-clouds-b" fill="#ffffff" opacity=".86" stroke="none"
      d="M620 458Q734 400 854 432Q968 382 1104 424Q1214 390 1360 434V640H620Z"/>

    ${variantDetails('celestial', ctx.variant)}

    <!-- Nervous Sun Peeking in Wide-Eyed Worry as Cannonball Gary Rockets Straight Toward It! -->
    <g class="lp-nervous-sun" transform="translate(1056 178)">
      <circle r="218" fill="url(#lp-corona-${id})" stroke="none"/>
      <g class="lp-sun-rays" fill="#ffb624">
        <polygon points="0,-118 -16,-78 16,-78"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(30)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(60)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(90)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(120)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(150)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(180)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(210)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(240)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(270)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(300)"/>
        <polygon points="0,-118 -16,-78 16,-78" transform="rotate(330)"/>
      </g>
      <circle r="79" fill="#ffd74a"/>
      <path stroke="none" fill="#ffb326" opacity=".42" d="M22 -74A79 79 0 0 1 28 74A66 76 0 0 0 22 -74Z"/>
      <ellipse cx="-26" cy="-38" rx="17" ry="8" fill="#fffce0" stroke="none" transform="rotate(-24 -26 -38)"/>
      <ellipse cx="-25" cy="-10" rx="15" ry="18" fill="#fffdf6"/>
      <ellipse cx="25" cy="-10" rx="15" ry="18" fill="#fffdf6"/>
      <!-- Pupils looking nervously down-left toward Cannonball Gary -->
      <circle cx="-31" cy="-6" r="6.4" fill="#151930" stroke="none"/>
      <circle cx="19" cy="-6" r="6.4" fill="#151930" stroke="none"/>
      <circle cx="-33" cy="-9" r="2.3" fill="#ffffff" stroke="none"/>
      <circle cx="17" cy="-9" r="2.3" fill="#ffffff" stroke="none"/>
      <!-- Worried upturned inner brows (/ \) instead of angry brows! -->
      <path fill="none" stroke="#151930" stroke-width="4.4" d="M-43 -25Q-28 -31 -14 -37M43 -25Q28 -31 14 -37"/>
      <circle cx="-44" cy="4" r="7.5" fill="#ff8a7a" opacity=".55" stroke="none"/>
      <circle cx="44" cy="4" r="7.5" fill="#ff8a7a" opacity=".55" stroke="none"/>
      <path fill="#6ce0ff" d="M64 -44Q77 -22 64 -13Q51 -22 64 -44Z"/>
      <ellipse cx="61" cy="-26" rx="2.5" ry="5" fill="#e8fbff" stroke="none"/>
      <!-- Shaded Shyness Cloud & Golden Mitten-Hands Gripping Its Rim -->
      <path fill="#fffaf0" d="M-100 58Q-114 20 -72 18Q-54 -10 -18 4Q14 -16 48 6Q86 4 94 38Q104 64 74 70H-78Q-100 70 -100 58Z"/>
      <path stroke="none" fill="#d5e2fa" opacity=".7" d="M-86 58Q-34 50 18 58Q60 54 88 58Q84 68 68 68H-72Q-86 68 -86 58Z"/>
      <circle cx="-52" cy="14" r="15" fill="#ffe26a"/>
      <circle cx="48" cy="14" r="15" fill="#ffe26a"/>
    </g>

    <!-- Towering Stepped Art-Deco Heaven HR Sky-Campus Citadel & Left Archive Island -->
    <g class="lp-sky-campus">
      <!-- Right Floating Sky-Campus Island: Tapered Keel, Vaulted Arches & Marble Deck -->
      <path fill="#314169" d="M814 522H1274L1184 630H904Z"/>
      <polygon fill="#ffd559" points="1044,698 984,630 1104,630"/>
      <path fill="#6a73a6" stroke="none" d="M846 522H1246V570H1212V546A22 22 0 0 0 1168 546V570H1118V546A22 22 0 0 0 1074 546V570H1024V546A22 22 0 0 0 980 546V570H930V546A22 22 0 0 0 886 546V570H846Z"/>
      <rect x="796" y="486" width="490" height="20" rx="5" fill="#fff3dc"/>
      <rect x="796" y="504" width="490" height="22" fill="#263454"/>
      <line x1="810" y1="515" x2="1272" y2="515" stroke="#f2c952" stroke-width="4"/>

      <!-- Main Stepped Art-Deco Sky-Campus Tower with Shaded Setbacks & Golden Finial -->
      <rect x="862" y="330" width="212" height="156" rx="4" fill="#fff2d6"/>
      <rect stroke="none" x="976" y="348" width="98" height="138" fill="#e6cfa4" opacity=".55"/>
      <rect x="862" y="330" width="212" height="18" fill="#263454"/>
      <rect x="894" y="252" width="148" height="80" rx="4" fill="#f7e4be"/>
      <rect x="894" y="252" width="148" height="15" fill="#e9a854"/>
      <g fill="#ffdf7a">
        <path d="M884 466V382A14 14 0 0 1 912 382V466Z"/>
        <path d="M928 466V382A14 14 0 0 1 956 382V466Z"/>
        <path d="M972 466V382A14 14 0 0 1 1000 382V466Z"/>
        <path d="M1016 466V382A14 14 0 0 1 1044 382V466Z"/>
        <path d="M912 322V282A11 11 0 0 1 934 282V322Z"/>
        <path d="M956 322V282A11 11 0 0 1 978 282V322Z"/>
        <path d="M1000 322V282A11 11 0 0 1 1022 282V322Z"/>
      </g>

      <!-- Sun's Storybook Porch Hobbit Cottage on the East Terrace (with chimney, glowing windows & SUN mailbox!) -->
      <g transform="translate(1158 438)">
        <rect x="34" y="-64" width="18" height="42" rx="2" fill="#ba624a"/>
        <rect x="30" y="-68" width="26" height="9" rx="2" fill="#263454"/>
        <rect x="-62" y="-8" width="124" height="56" rx="6" fill="#f6a96b"/>
        <path fill="none" stroke="#d47d54" stroke-width="2" d="M-58 8H58M-58 24H58M-58 40H58"/>
        <path fill="#3b4d7c" d="M-74 -6Q0 -66 74 -6Z"/>
        <rect x="-78" y="-12" width="156" height="11" rx="5" fill="#e9a854"/>
        <!-- Twin glowing arched cottage windows + round teal Hobbit door -->
        <path fill="#ffe87a" d="M-52 30V10A10 10 0 0 1 -32 10V30Z"/>
        <path fill="#ffe87a" d="M32 30V10A10 10 0 0 1 52 10V30Z"/>
        <circle cx="0" cy="24" r="21" fill="#34747a"/>
        <circle cx="8" cy="26" r="3.5" fill="#ffe69e" stroke="none"/>
        <circle cx="0" cy="-22" r="14" fill="#263454"/>
        <circle cx="0" cy="-22" r="7" fill="#ffe69e" stroke="none"/>
        <!-- Tiny red SUN mailbox standing beside the cottage -->
        <rect x="-79" y="22" width="5" height="26" fill="#263454"/>
        <path fill="#c23e48" d="M-90 12Q-88 2 -76 2Q-66 2 -64 12V22H-90Z"/>
      </g>

      <!-- Left Grounded Floating Terrace Deck supporting BOTH the Pearly Gates AND Archive Spire Vault! -->
      <path fill="#314169" d="M-20 554H482L436 626H24Z"/>
      <polygon fill="#e9a854" points="230,680 184,626 276,626"/>
      <rect x="-32" y="518" width="530" height="20" rx="5" fill="#fff3dc"/>
      <rect x="-32" y="536" width="530" height="22" fill="#263454"/>
      <line x1="-20" y1="547" x2="486" y2="547" stroke="#f2c952" stroke-width="4"/>

      <!-- Archive Spire Filing Vault seated flush on the Left Marble Terrace -->
      <g transform="translate(366 446)">
        <rect x="-74" y="-68" width="148" height="140" rx="5" fill="#4f3542"/>
        <rect stroke="none" x="6" y="-56" width="68" height="128" fill="#382430" opacity=".45"/>
        <rect x="-80" y="-80" width="160" height="16" rx="4" fill="#263454"/>
        <rect x="-58" y="-50" width="50" height="24" rx="2" fill="#7c5250"/>
        <rect x="6" y="-50" width="50" height="24" rx="2" fill="#7c5250"/>
        <rect x="-58" y="34" width="50" height="24" rx="2" fill="#7c5250"/>
        <rect x="6" y="34" width="50" height="24" rx="2" fill="#7c5250"/>
        <!-- Pulled-open Brass Drawer bursting with golden manila folders -->
        <rect x="-34" y="-12" width="68" height="28" rx="2" fill="#9c6654"/>
        <path fill="#ffe08a" d="M-26 -12L-18 -28H6L14 -12Z"/>
        <circle cx="0" cy="2" r="4.5" fill="#f2c952"/>
      </g>
    </g>

    <!-- Grand Pearly Gates Rotunda Arch Grounded Cleanly on the Left Marble Terrace -->
    <g class="lp-pearly-gates" transform="translate(152 400)">
      <path fill="#263454" d="M-104 118V-30A104 104 0 0 1 104 -30V118H72V-26A72 72 0 0 0 -72 -26V118Z"/>
      <path fill="none" stroke="#ffe47a" stroke-width="10" d="M-88 114V-28A88 88 0 0 1 88 -28V114"/>
      <rect x="-68" y="-20" width="36" height="134" fill="#fff6df"/>
      <rect x="-34" y="-20" width="9" height="134" fill="#d62b3e"/>
      <rect x="32" y="-20" width="36" height="134" fill="#fff6df"/>
      <rect x="25" y="-20" width="9" height="134" fill="#d62b3e"/>
      <g transform="translate(0 -122) scale(.72)">
        <path fill="#ffe69e" d="M-34 0Q-88 -26 -112 -6Q-90 14 -34 14Z"/>
        <path fill="#ffe69e" d="M34 0Q88 -26 112 -6Q90 14 34 14Z"/>
        <circle r="32" fill="#263454"/>
        <circle r="24" fill="none" stroke="#f2c952" stroke-width="4"/>
        <ellipse cx="0" cy="-12" rx="12" ry="4" fill="none" stroke="#ffe69e" stroke-width="3"/>
      </g>
    </g>

    <!-- Hero Glossy EXPRESS UP & REJECT Pneumatic Soul-Tubes Launching Gary Across the Cloud Abyss! -->
    <g class="lp-pneumatic-tube">
      <!-- Crimson REJECT branch curving off left -->
      <path fill="none" stroke="#ff5c52" stroke-width="20" opacity=".62" d="M402 414C348 390 318 334 276 346"/>
      <path fill="none" stroke="#151930" stroke-width="3.2" d="M402 404C348 380 318 324 276 336M402 424C348 400 318 344 276 356"/>
      <!-- Giant Translucent Emerald EXPRESS UP Launcher Tube aiming right toward the Sun! -->
      <path fill="none" stroke="url(#lp-tube-glass-${id})" stroke-width="46" d="M402 430C444 378 492 334 558 300"/>
      <path fill="none" stroke="#ffffff" stroke-width="7" opacity=".55" d="M402 416C444 364 492 320 558 286"/>
      <path fill="none" stroke="#151930" stroke-width="4" d="M388 412C430 360 478 316 544 282M416 448C458 396 506 352 572 318"/>
      <!-- Brass Diverter Junction Box (Switched GREEN) -->
      <rect x="378" y="394" width="52" height="58" rx="10" fill="#f2c952"/>
      <circle cx="404" cy="423" r="11" fill="#3dff92"/>
      <!-- Flared Brass Launcher Nozzle Mouth right behind Gary's boots! -->
      <g transform="translate(556 298) rotate(-28)">
        <rect x="-12" y="-34" width="24" height="68" rx="7" fill="#e9a854"/>
        <rect x="4" y="-38" width="14" height="76" rx="5" fill="#ffe066"/>
        <ellipse cx="14" cy="0" rx="8" ry="30" fill="#23483e"/>
      </g>
    </g>

    <!-- Cantilevered Overhead Gantry Arm + Slamming Heaven HR Cosmic Rubber Stamp (Anchored to the Sky-Campus Tower!) -->
    <g class="lp-rubber-stamp">
      <!-- Anchored Navy-and-Brass Overhead Press Arm extending cleanly out from the Archive Tower wall -->
      <path fill="#263454" d="M708 274H898V296H708Z"/>
      <rect x="704" y="268" width="168" height="10" rx="4" fill="#f2c952"/>
      <g transform="translate(768 410) rotate(5)">
        <line x1="-24" y1="-122" x2="-24" y2="-32" stroke="#f2c952" stroke-width="7"/>
        <line x1="24" y1="-122" x2="24" y2="-32" stroke="#f2c952" stroke-width="7"/>
        <rect x="-56" y="-32" width="112" height="36" rx="7" fill="#823426"/>
        <rect x="-52" y="2" width="104" height="13" rx="4" fill="#d62b3e"/>
        <circle cx="0" cy="-54" r="19" fill="#ffe066"/>
        <path fill="none" stroke="#ff5c52" stroke-width="3.4" d="M-64 22L-78 28M64 22L78 28M0 24V36"/>
      </g>
    </g>

    <!-- Zero-G Office Clutter Spinning Cleanly in Open Sky (Clear of Gary's Head & Hands!) -->
    <g transform="translate(822 184) rotate(24)">
      <rect x="-11" y="-13" width="22" height="26" rx="4" fill="#fff4db"/>
      <path fill="none" stroke="#fff4db" stroke-width="3.8" d="M11 -6Q20 -6 20 0Q20 6 11 6"/>
    </g>
    <g transform="translate(526 426) rotate(-18)">
      <rect x="-22" y="-7" width="44" height="13" rx="4" fill="#d62b3e"/>
      <rect x="-24" y="4" width="48" height="6" rx="2" fill="#c7d0e0"/>
    </g>
    <g transform="translate(486 174) rotate(-16)">
      <rect x="-13" y="-17" width="26" height="34" rx="3" fill="#fff8e6"/>
      <line x1="-7" y1="-7" x2="7" y2="-7" stroke="#8c7f8f" stroke-width="2.4"/>
      <line x1="-7" y1="0" x2="5" y2="0" stroke="#8c7f8f" stroke-width="2.4"/>
      <rect x="-8" y="6" width="16" height="6.5" rx="1.5" fill="#d62b3e" stroke="none"/>
    </g>

    <!-- Frantic Winged Heaven HR Auditor Diving in Pursuit with Crisp Suit Collar, Clipboard & VOID Stamp! -->
    <g class="lp-auditor" transform="translate(362 224) rotate(12)">
      <path fill="#fff4dd" d="M-24 2Q-78 -30 -88 8Q-58 26 -22 14Z"/>
      <path fill="#fff4dd" d="M24 2Q78 -30 88 8Q58 26 22 14Z"/>
      <ellipse cx="0" cy="24" rx="28" ry="30" fill="#22365b"/>
      <polygon fill="#fff8e8" points="-12,4 0,14 12,4 8,-2 -8,-2"/>
      <polygon fill="#d94239" points="-4,6 4,6 6,25 0,33 -6,25"/>
      <ellipse cx="0" cy="-52" rx="22" ry="6" fill="none" stroke="#ffc046" stroke-width="4.5"/>
      <circle cx="0" cy="-22" r="22" fill="#ffc091"/>
      <path fill="#263454" d="M-22 -28Q-8 -48 22 -30Q6 -36 -22 -28Z"/>
      <circle cx="-9" cy="-20" r="8" fill="#fffaf0"/>
      <circle cx="9" cy="-20" r="8" fill="#fffaf0"/>
      <circle cx="-6" cy="-20" r="3" fill="#151930" stroke="none"/>
      <circle cx="12" cy="-20" r="3" fill="#151930" stroke="none"/>
      <rect x="-52" y="4" width="24" height="32" rx="3" fill="#995032" transform="rotate(-14 -40 20)"/>
      <rect x="-48" y="8" width="16" height="24" fill="#fffaf0" stroke="none" transform="rotate(-14 -40 20)"/>
      <g transform="translate(50 22) rotate(22)">
        <rect x="-6" y="-26" width="12" height="22" rx="4" fill="#853638"/>
        <rect x="-24" y="-6" width="48" height="16" rx="4" fill="#c92334"/>
      </g>
    </g>

    <!-- Bespoke Cannonball Gary Blasting Cleanly Out of the EXPRESS UP Pneumatic Tube Toward the Sun! -->
    ${garyTubeCannonball(664, 240, 1.18, ctx.look)}

    <!-- Billowing Multi-Layered Sunlit Cloud Sea & Foreground Cumulus Rim -->
    <path class="lp-foreground" fill="#fffaf0"
      d="M-120 618Q64 562 246 614Q462 544 686 606Q904 548 1118 602Q1254 568 1380 598V760H-120Z"/>
    <path fill="#dce8fc" stroke="none" opacity=".78"
      d="M-120 656Q136 608 386 654Q668 600 946 652Q1184 612 1380 644V760H-120Z"/>

    ${posterFrameAndStamp(entry, '#151930', '#ffe066', '#fffaf0', ctx.mode)}
  </svg>`;
}

/* ── Public poster renderer & small inline icon exports ────────────────────── */

const POSTER_BUILDERS: Record<MountainPosterTheme, (entry: PosterEntry, ctx: PosterContext) => string> = {
  sunny: sunnyPoster,
  storm: stormPoster,
  glacier: glacierPoster,
  volcano: volcanoPoster,
  desert: desertPoster,
  celestial: celestialPoster,
};

/** Render a full-bleed vintage travel-poster SVG for a mountain loading screen. */
export function renderLevelPoster(
  entry: Pick<LevelEntry, 'id' | 'name' | 'posterTheme' | 'altitudeM'>,
  opts?: LevelPosterOptions,
): string {
  const skinId = opts?.skinId ?? 'classic';
  const look: GaryLook = {
    skinId,
    swatch: getSkinSwatch(skinId),
    hatIcon: GARY_SKIN_META[skinId].hatIcon,
  };
  const ctx: PosterContext = {
    skinId,
    mode: opts?.mode ?? 'casual',
    variant: normalizeVariant(opts?.variant),
    look,
  };
  const build = POSTER_BUILDERS[entry.posterTheme] ?? POSTER_BUILDERS.sunny;
  return build(entry, ctx);
}

/** Tiny inline beanie badge for Gary's quote sticky note on the Heaven HR dispatch slip. */
export function beanieBadgeIcon(): string {
  return `<svg class="ll-beanie-icon" viewBox="0 0 28 24" aria-hidden="true" stroke="#151930" stroke-width="2.2"
    stroke-linejoin="round" stroke-linecap="round">
    <circle cx="14" cy="4.5" r="3" fill="#fff2d4"/>
    <path fill="#eb3f2b" d="M4 18Q4 7 14 6Q24 7 24 18Z"/>
    <rect x="2.5" y="15.5" width="23" height="6" rx="3" fill="#ff6a52"/>
    <path fill="none" stroke-width="1.8" d="M8 16V21M14 16V21M20 16V21"/>
  </svg>`;
}

const HAZARD_ICON_BODIES: Record<string, string> = {
  pond: '<path d="M7 2.2C5.2 4.4 4.2 5.7 4.2 7.3a2.8 2.8 0 0 0 5.6 0C9.8 5.7 8.8 4.4 7 2.2Z" fill="currentColor" fill-opacity=".22"/><path d="M1.4 11.4Q2.9 10.1 4.4 11.4T7.4 11.4T10.4 11.4T12.6 11.4"/>',
  bear: '<ellipse cx="7" cy="8.7" rx="3.1" ry="2.5" fill="currentColor"/><circle cx="2.7" cy="5.1" r="1.35" fill="currentColor" stroke="none"/><circle cx="5.2" cy="3.1" r="1.45" fill="currentColor" stroke="none"/><circle cx="8.8" cy="3.1" r="1.45" fill="currentColor" stroke="none"/><circle cx="11.3" cy="5.1" r="1.35" fill="currentColor" stroke="none"/>',
  chasm: '<path d="M1.4 12L4.4 6.1L6 8.4L7 2.2L8.4 8.4L10 6.1L12.6 12" fill="currentColor" fill-opacity=".2"/>',
  storm: '<path d="M8.3 1.4L3.3 7.8H6.8L5.1 12.6L10.7 5.9H7.2Z" fill="currentColor" fill-opacity=".28"/>',
  boulders: '<circle cx="5.2" cy="9.1" r="3.4" fill="currentColor" fill-opacity=".22"/><circle cx="10.2" cy="8.1" r="2.5" fill="currentColor" fill-opacity=".18"/><path d="M3.2 9.4L5 7.5M9.1 8.4L11.1 6.9"/>',
  bees: '<ellipse cx="7" cy="8.2" rx="3.4" ry="2.5" fill="currentColor" fill-opacity=".2"/><path d="M5.5 6.1V10.4M7.2 5.8V10.5M8.9 6.1V10.4"/><ellipse cx="4.5" cy="4.3" rx="2" ry="1.2" transform="rotate(-25 4.5 4.3)"/><ellipse cx="9.5" cy="4.3" rx="2" ry="1.2" transform="rotate(25 9.5 4.3)"/><path d="M10.4 8.4L12.5 8.9L10.5 9.6"/>',
  goats: '<path d="M2.4 5.3C2.4 2.5 4.9 1.8 6.8 3.8C5 3.6 4.4 4.7 4.6 6.5"/><path d="M11.6 5.3C11.6 2.5 9.1 1.8 7.2 3.8C9 3.6 9.6 4.7 9.4 6.5"/><path d="M4.7 9.5Q7 12.2 9.3 9.5"/>',
  ice: '<path d="M7 1.4V12.6M2.2 4.2L11.8 9.8M11.8 4.2L2.2 9.8"/><path d="M5.5 2.5L7 3.9L8.5 2.5M5.5 11.5L7 10.1L8.5 11.5M2.5 6.1L4.1 7L3.5 8.8M11.5 6.1L9.9 7L10.5 8.8"/>',
  gales: '<path d="M1.6 5.1H9.2A1.7 1.7 0 1 0 7.7 3.1"/><path d="M1.2 8H11.1A1.6 1.6 0 1 1 9.6 10.2"/><path d="M3 10.9H7.2A1.2 1.2 0 1 1 6.1 12.4"/>',
  snowballs: '<circle cx="7" cy="7.4" r="4.6" fill="currentColor" fill-opacity=".22"/><path d="M4.6 5.8Q7 4.4 9.2 6.2M4.8 9.2Q7.2 10.2 9.4 8.6"/>',
  geysers: '<path d="M3 12.2H11"/><path d="M5.4 12.2V5.8M8.6 12.2V5.8"/><path d="M3.2 4.6Q5 1.8 7 3.4Q9 1.8 10.8 4.6" fill="currentColor" fill-opacity=".22"/>',
  chompers: '<path d="M2.2 6.5C3.5 2.4 10.5 2.4 11.8 6.5L9.5 8.5L7 6.5L4.5 8.5Z" fill="currentColor" fill-opacity=".24"/><path d="M3.2 11.4Q7 8.4 10.8 11.4"/>',
  lava: '<path d="M1.6 11.2Q3.4 9.6 5.2 11.2T8.8 11.2T12.4 11.2"/><path d="M7 2.4C5.3 4.6 4.8 6.2 5.4 7.8a1.9 1.9 0 0 0 3.2 0C9.2 6.2 8.7 4.6 7 2.4Z" fill="currentColor" fill-opacity=".26"/>',
  'magma bombs': '<circle cx="8" cy="8.4" r="3.4" fill="currentColor" fill-opacity=".24"/><path d="M2 5.2Q4.6 2.6 7.4 4.2M2.4 8.2L4.2 7.2"/>',
  bridges: '<path d="M1.6 6.2H12.4M3 6.2V11M11 6.2V11M5.6 6.2L6.8 8.6L8.2 6.2"/>',
  pendulums: '<path d="M7 1.6L9.4 7.8"/><circle cx="9.8" cy="9.8" r="2.6" fill="currentColor" fill-opacity=".26"/><path d="M2.6 10.6Q6 12.6 10.2 11.4" opacity=".6"/>',
  'solar prisms': '<path d="M3.6 3L6.2 7L3.6 11L1.4 7Z" fill="currentColor" fill-opacity=".24"/><path d="M6.2 7H12.6M10.4 4.8L12.6 7L10.4 9.2"/>',
  elevators: '<rect x="2.2" y="8.2" width="9.6" height="3.2" rx="1" fill="currentColor" fill-opacity=".24"/><path d="M7 1.8V6.4M4.8 4L7 1.8L9.2 4"/>',
  'dust devils': '<path d="M2.6 3.2H11.4M3.8 6.2H10.2M5 9.2H9M6.2 12H7.8"/>',
  quicksand: '<path d="M1.6 5.2Q4.3 3.6 7 5.2T12.4 5.2M2.6 8.2Q4.8 6.8 7 8.2T11.4 8.2M4.4 11H9.6"/>',
  'hr stamps': '<rect x="2.2" y="7.8" width="9.6" height="3.8" rx="1" fill="currentColor" fill-opacity=".26"/><path d="M7 7.8V4.2"/><circle cx="7" cy="3" r="1.6" fill="currentColor" fill-opacity=".26"/>',
  'soul-tubes': '<path d="M2 10.6Q5.2 3.2 12 4.6"/><path d="M2 7.8H4.6V12.2H2Z" fill="currentColor" fill-opacity=".24"/><path d="M9.8 2.8L12.2 4.6L10.2 6.6"/>',
  'hall monitors': '<ellipse cx="7" cy="2.8" rx="3.4" ry="1.2"/><circle cx="7" cy="7.8" r="2.6" fill="currentColor" fill-opacity=".22"/><path d="M4.2 7.4Q1.6 5.4 2.2 9.4M9.8 7.4Q12.4 5.4 11.8 9.4"/>',
  'zero-g': '<circle cx="7" cy="7" r="4.8" fill="currentColor" fill-opacity=".16"/><ellipse cx="7" cy="7" rx="5.6" ry="2.2" transform="rotate(-24 7 7)"/>',
  'sun flares': '<path d="M7 1.6V11.8M4.4 11.8H9.6"/><path d="M4.2 4.2L7 1.6L9.8 4.2" fill="currentColor" fill-opacity=".24"/>',
  'the auditor': '<ellipse cx="7" cy="2.5" rx="3.4" ry="1.1"/><circle cx="5.1" cy="6.6" r="1.6" fill="currentColor" fill-opacity=".2"/><circle cx="8.9" cy="6.6" r="1.6" fill="currentColor" fill-opacity=".2"/><path d="M2.6 10.4H11.4V12.4H2.6Z" fill="currentColor" fill-opacity=".28"/>',
  'pearly gates': '<path d="M2.4 12.2V6.2A4.6 4.6 0 0 1 11.6 6.2V12.2"/><path d="M7 2.2V12.2M2.4 7.8H11.6M2.4 10.2H11.6"/>',
  'archive spire': '<rect x="2.4" y="4.8" width="4.4" height="7.4" rx=".8" fill="currentColor" fill-opacity=".22"/><path d="M6.8 9.8Q9.4 3.4 12 4.4"/><path d="M10.2 2.8L12.2 4.4L10.4 6.2"/>',
  'gravity office': '<circle cx="7" cy="7" r="4.2" fill="currentColor" fill-opacity=".18"/><ellipse cx="7" cy="7" rx="5.6" ry="2.1" transform="rotate(-22 7 7)"/><path d="M7 1.4V3.2M7 10.8V12.6"/>',
  'nervous sun': '<circle cx="7" cy="5.6" r="2.7" fill="currentColor" fill-opacity=".24"/><path d="M7 1.2V2.2M3.2 2.8L4 3.6M10.8 2.8L10 3.6"/><path d="M2.6 11.4Q2 8.8 4.4 8.8Q5.6 7.4 7.4 8.2Q9.8 7.6 10.8 9.4Q12 11.4 10 11.4Z" fill="currentColor" fill-opacity=".26"/>',
};

const HAZARD_FALLBACK_BODY =
  '<path d="M7 1.5L12.7 11.8H1.3Z" fill="currentColor" fill-opacity=".2"/><path d="M7 5.1V8.1"/><circle cx="7" cy="10" r=".85" fill="currentColor" stroke="none"/>';

/** Crisp 14×14 warning-sticker icon for a hazard label; never contains SVG text nodes. */
export function hazardBadgeIcon(name: string): string {
  const body = HAZARD_ICON_BODIES[name.trim().toLowerCase()] ?? HAZARD_FALLBACK_BODY;
  return `<svg class="ll-hazard-icon" viewBox="0 0 14 14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

/** Small golden halo that rides the leading edge of the loading progress bar. */
export function haloBadgeIcon(): string {
  return `<svg class="ll-rider-icon" viewBox="0 0 24 18" aria-hidden="true" focusable="false">
    <ellipse cx="12" cy="7" rx="8" ry="4.1" fill="none" stroke="#151930" stroke-width="2.8"/>
    <ellipse cx="12" cy="7" rx="8" ry="4.1" fill="none" stroke="#ffc532" stroke-width="1.5"/>
    <path d="M3.4 14.6Q8 11.2 12 14.2Q16 11.2 20.6 14.6" fill="none" stroke="#151930" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>
  </svg>`;
}

/** Faint Heaven HR winged-halo watermark behind the dispatch slip copy. */
export function dispatchWatermark(): string {
  return `<svg class="ll-watermark-svg" viewBox="0 0 260 150" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="130" cy="34" rx="35" ry="12" stroke-width="5.5"/>
    <path d="M84 74C68 54 40 44 8 48C22 58 28 68 31 78C17 75 9 80 6 90C24 85 43 90 57 101C43 106 35 116 34 127C52 114 73 112 94 118L102 94Z" fill="currentColor" fill-opacity=".55" stroke="none"/>
    <path d="M176 74C192 54 220 44 252 48C238 58 232 68 229 78C243 75 251 80 254 90C236 85 217 90 203 101C217 106 225 116 226 127C208 114 187 112 166 118L158 94Z" fill="currentColor" fill-opacity=".55" stroke="none"/>
    <path d="M111 78Q130 95 149 78" stroke-width="5"/>
    <path d="M118 55V64M142 55V64"/>
  </svg>`;
}

/** A cutout from the expedition artwork for the field kit and awards ceremony. */
export function fieldGary(skinId: GarySkinId, falling = false) {
  const look = { skinId, swatch: getSkinSwatch(skinId), hatIcon: GARY_SKIN_META[skinId].hatIcon };
  return `<svg class="field-gary" viewBox="-60 -76 125 140" aria-hidden="true" stroke="#151930" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    ${(falling ? garyWindy : garyPointing)(0, 0, 1, look)}</svg>`;
}

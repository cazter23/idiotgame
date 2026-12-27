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

/** Gnarled alpine pine bent hard to the left by the Mt. Blunder gale. */
function windBentPine(x: number, y: number, scale: number, fill: string, cap: string, trunk = '#33283d'): string {
  return `<g class="lp-tree lp-wind-pine" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="${trunk}" d="M-4 2C-2 -28 -8 -58 -24 -88L-15 -92C2 -60 7 -30 6 2Z"/>
    <path fill="${fill}" d="M-20 -90L-48 -98L-27 -75L-60 -71L-24 -57L-69 -43L-17 -41L-43 -24L-5 -28L15 -18L12 -41L36 -49L14 -59L31 -76L3 -71Z"/>
    <path stroke="none" fill="${cap}" d="M-20 -90L-48 -98L-27 -79L-8 -83ZM-24 -59L-60 -71L-24 -61L-5 -67ZM-17 -43L-63 -43L-17 -38L-2 -45Z"/>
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

/** Mid-air sledding Gary: arms wide, wooden toboggan underfoot, skin-matched outfit & headwear. */
function garySledding(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-sled lp-gary-sledding" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="none" stroke="#fff6df" stroke-width="3.4" stroke-linecap="round" opacity=".78" d="M-68 2L-42 2M-76 -10L-48 -10M-62 16L-44 16"/>
    <g transform="rotate(-8 0 8)">
      <rect x="-29" y="-23" width="22" height="30" rx="7" fill="${swatch.hat}"/>
      <rect x="-27" y="-30" width="18" height="10" rx="5" fill="${swatch.accent}"/>
      <line x1="-25" y1="-10" x2="-10" y2="-10" stroke="#151930" stroke-width="2.5"/>
      <path fill="${swatch.accent}" d="M-4 -14Q-24 -26 -48 -20L-42 -11Q-22 -15 -2 -7Z"/>
      <path fill="#9b5f34" d="M-46 24Q-56 24 -54 32Q-50 28 -42 28H40Q58 28 66 12Q69 6 62 8Q54 20 38 20H-42Q-52 20 -54 26Z"/>
      <path fill="#c9854b" d="M-48 18H42Q56 18 64 4L70 8Q60 26 40 26H-46Q-52 26 -48 18Z"/>
      <path fill="none" stroke="#151930" stroke-width="2.4" d="M-39 15V24M-18 15V24M6 15V24M30 15V24"/>
      <path fill="none" stroke="#f1dca6" stroke-width="2" d="M-46 22Q0 19 44 15Q56 12 64 2"/>
      <path fill="${swatch.shorts}" d="M-4 6Q8 2 22 8L38 2Q44 8 38 15L18 22Q2 24 -8 16Z"/>
      <path fill="#5a3928" d="M34 4Q46 -2 54 4Q58 10 48 14L34 16Q28 10 34 4Z"/>
      <path fill="#4a2f22" stroke="none" d="M40 12H56Q59 12 58 17H40Z"/>
      <path fill="${swatch.shirt}" d="M-16 -18Q-2 -28 14 -22L18 8Q4 14 -12 10Z"/>
      <path stroke="none" fill="#151930" opacity=".14" d="M4 -23Q10 -21 14 -18L18 8Q10 11 6 10Z"/>
      <path fill="${swatch.shirt}" d="M-10 -14L-38 -32L-33 -40L-4 -22Z"/>
      <circle cx="-40" cy="-35" r="6" fill="#ffe4c4"/>
      <path fill="${swatch.shirt}" d="M10 -16L40 -34L45 -26L16 -8Z"/>
      <circle cx="43" cy="-31" r="6" fill="#ffe4c4"/>
      <circle cx="8" cy="-42" r="19" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-10 -39Q-8 -25 10 -25Q22 -25 25 -36Q15 -29 4 -30Q-5 -31 -10 -39Z"/>
      <circle cx="13" cy="-40" r="3" fill="#151930" stroke="none"/>
      <circle cx="22" cy="-41" r="2.8" fill="#151930" stroke="none"/>
      <circle cx="12" cy="-41.5" r="1" fill="#fff" stroke="none"/>
      <circle cx="21" cy="-42.5" r="1" fill="#fff" stroke="none"/>
      <path fill="none" stroke="#151930" stroke-width="2.4" d="M8 -46Q12 -49 16 -46M19 -47Q23 -49 26 -46"/>
      <ellipse cx="18" cy="-32" rx="8" ry="6" fill="#a8322a"/>
      <path fill="#ffe4c4" stroke="none" d="M14 -35Q18 -33 22 -35L21 -32Q18 -31 15 -32Z"/>
      <circle cx="6" cy="-35" r="3" fill="#ff8f80" opacity=".55" stroke="none"/>
      ${hatOnHead(look, 8, -42, 0.95, -10)}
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

function alpineGoat(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="36" rx="28" ry="5" fill="#151930" opacity=".28" stroke="none"/>
    <path fill="#e8eef7" d="M-19 10L-21 34H-13L-10 12M-4 12L-3 34H5L5 12M11 11L15 34H23L20 10M22 11L29 33H36L28 9Z"/>
    <path stroke="none" fill="#2b2f45" d="M-21 29H-13V35H-21ZM-3 29H5V35H-3ZM15 29H23V35H15ZM29 28H36V34H29Z"/>
    <path fill="#f4f7fc" d="M-24 2Q-26 -14 -8 -14H22Q34 -12 32 4Q30 16 14 15H-14Q-25 14 -24 2Z"/>
    <path stroke="none" fill="#cdd9eb" d="M-22 6Q-10 14 14 14Q28 14 31 4Q28 17 12 16H-14Q-23 15 -22 6Z"/>
    <path fill="#f4f7fc" d="M31 -6L42 -12L36 1Z"/>
    <path fill="#f4f7fc" d="M-22 -4L-30 -28L-12 -32L-4 -8Z"/>
    <path fill="#f4f7fc" d="M-29 -28L-46 -18L-43 -10L-24 -12L-14 -24Z"/>
    <path fill="#d5e0f0" d="M-36 -11L-38 2L-29 -9Z"/>
    <path fill="#5d526b" d="M-23 -31Q-14 -52 6 -48Q-6 -41 -14 -27Z"/>
    <path fill="#756885" d="M-27 -30Q-22 -56 -2 -55Q-13 -45 -18 -27Z"/>
    <path fill="none" stroke="#151930" stroke-width="2.6" d="M-33 -23L-26 -20"/>
    <circle cx="-29" cy="-19" r="2.2" fill="#151930" stroke="none"/>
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

function ropeBridge(x1: number, y1: number, x2: number, y2: number, sag: number): string {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 + sag * 2;
  const pointAt = (t: number) => {
    const u = 1 - t;
    return {
      x: u * u * x1 + 2 * u * t * cx + t * t * x2,
      y: u * u * y1 + 2 * u * t * cy + t * t * y2,
      dx: 2 * u * (cx - x1) + 2 * t * (x2 - cx),
      dy: 2 * u * (cy - y1) + 2 * t * (y2 - cy),
    };
  };
  const planks: string[] = [];
  const ties: string[] = [];
  for (let i = 1; i < 16; i++) {
    const p = pointAt(i / 16);
    const angle = (Math.atan2(p.dy, p.dx) * 180) / Math.PI;
    planks.push(
      `<rect x="${px(p.x - 5)}" y="${px(p.y - 2.5)}" width="10" height="5.5" rx="1.4" fill="${i % 2 ? '#c98b55' : '#b57643'}" transform="rotate(${px(angle)} ${px(p.x)} ${px(p.y)})"/>`,
    );
    if (i % 4 === 0) {
      ties.push(`<line x1="${px(p.x)}" y1="${px(p.y)}" x2="${px(p.x)}" y2="${px(p.y - 27)}" stroke="#2a2035" stroke-width="2.2"/>`);
    }
  }
  return `<g class="lp-rope-bridge">
    <line x1="${x1}" y1="${y1 + 2}" x2="${x1}" y2="${y1 - 36}" stroke="#5b3d2e" stroke-width="7"/>
    <line x1="${x2}" y1="${y2 + 2}" x2="${x2}" y2="${y2 - 36}" stroke="#5b3d2e" stroke-width="7"/>
    <path fill="none" stroke="#2a2035" stroke-width="4" d="M${x1} ${y1 - 28}Q${cx} ${cy - 28} ${x2} ${y2 - 28}"/>
    ${ties.join('')}
    <path fill="none" stroke="#8a5b3d" stroke-width="5" d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}"/>
    ${planks.join('')}
  </g>`;
}

function shinyCoin(x: number, y: number): string {
  return `<g class="lp-coin" transform="translate(${x} ${y})">
    <circle r="18" fill="#ffe45a" opacity=".25" stroke="none"/>
    <circle r="9.5" fill="#ffd23f"/>
    <circle r="6" fill="#fff2a0" stroke="none" opacity=".85"/>
    <path fill="none" stroke="#b8871c" stroke-width="2" d="M0 -4V4M-3 0H3"/>
    <path fill="#fffdf0" stroke="none" d="M14 -13L16 -18L18 -13L23 -11L18 -9L16 -4L14 -9L9 -11Z"/>
    <path fill="none" stroke="#fff6c7" stroke-width="2.4" d="M-14 -12L-20 -16M14 12L20 16"/>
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

function shootingStarDetail(x: number, y: number): string {
  return `<g class="lp-variant-shooting-star" transform="translate(${x} ${y})">
    <path fill="none" stroke="#fff6c7" stroke-width="4" stroke-linecap="round" opacity=".75" d="M-8 2L-38 12"/>
    <path fill="none" stroke="#fff6c7" stroke-width="2" stroke-linecap="round" opacity=".45" d="M-46 15L-76 24"/>
    <path fill="#fffbe6" d="M0 0L3 -9L6 0L15 3L6 6L3 15L0 6L-9 3Z"/>
    <circle cx="3" cy="3" r="2.2" fill="#fff" stroke="none"/>
  </g>`;
}

function parachuteDetail(x: number, y: number, scale: number): string {
  return `<g class="lp-variant-parachute" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="#fff2d4" d="M-34 -10Q-30 -42 0 -42Q30 -42 34 -10Q20 -18 0 -10Q-20 -18 -34 -10Z"/>
    <path fill="none" stroke="#ff8f45" stroke-width="4" d="M-14 -40Q-10 -24 -12 -12M14 -40Q10 -24 12 -12M0 -42V-10"/>
    <path fill="none" stroke="#151930" stroke-width="2.2" d="M-28 -14L-12 14M28 -14L12 14"/>
    <rect x="-15" y="12" width="30" height="24" rx="3" fill="#d7a05b"/>
    <rect x="-15" y="12" width="30" height="7" rx="2" fill="#b82920"/>
    <text x="0" y="30" text-anchor="middle" stroke="none" fill="#151930" style="font: 800 7px/1 Nunito, system-ui, sans-serif;">HEAVEN HR</text>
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

function variantDetails(theme: MountainPosterTheme, variant: number): string {
  if (variant === 0) {
    if (theme === 'sunny') return birdFlock(612, 120, 0.95, '#1f5063');
    if (theme === 'storm') return birdFlock(566, 92, 0.9, '#201d3c');
    if (theme === 'volcano') return birdFlock(526, 134, 0.95, '#2b162e');
    if (theme === 'desert') return birdFlock(584, 118, 0.95, '#5e2c1c');
    if (theme === 'celestial') return celestialBlimpDetail();
    return birdFlock(612, 138, 0.95, '#102746');
  }
  if (variant === 1) {
    if (theme === 'sunny') return sunnyMotesDetail();
    if (theme === 'storm') return shootingStarDetail(694, 84);
    if (theme === 'volcano') return shootingStarDetail(612, 108);
    if (theme === 'desert') return shootingStarDetail(648, 96);
    if (theme === 'celestial') return celestialMarmotDetail();
    return shootingStarDetail(742, 92);
  }
  if (theme === 'sunny') return scorecardMarmotDetail(566, 322);
  if (theme === 'storm') return parachuteDetail(724, 105, 0.9);
  if (theme === 'volcano') return parachuteDetail(544, 122, 0.92);
  if (theme === 'desert') return parachuteDetail(612, 118, 0.92);
  if (theme === 'celestial') return celestialForm27BDetail();
  return parachuteDetail(1132, 132, 0.95);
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

/* ── 2. Mt. Blunder: Dramatic Cliff Gorge & Cable Car ──────────────────────── */

function stormPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  const leftCliffTop = 'M-90 492L10 472L78 448L146 438L208 452L264 466L320 472L386 468L438 458L452 484L430 506L420 544L438 580L398 630L382 696L370 760H-90Z';
  const rightCrag = 'M760 760V560L820 470L860 360L905 252L946 160L986 240L1030 315L1092 350L1160 380L1280 430L1400 452V760Z';
  const rightLedge = 'M760 760L774 610L792 540L818 486L846 456L884 438L940 426L1004 422L1072 430L1150 444L1240 458L1400 466V760Z';
  const bridge = ropeBridge(442, 462, 850, 446, 12.5);

  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#211b4e"/>
        <stop offset="28%" stop-color="#5d458f"/>
        <stop offset="50%" stop-color="#cd6e91"/>
        <stop offset="72%" stop-color="#ffb598"/>
        <stop offset="100%" stop-color="#ffe7c2"/>
      </linearGradient>
      <radialGradient id="lp-glow-${id}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#ffe76e" stop-opacity=".65"/>
        <stop offset="100%" stop-color="#ffe76e" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="lp-gorge-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#352c5c" stop-opacity=".25"/>
        <stop offset="100%" stop-color="#14142c" stop-opacity=".82"/>
      </linearGradient>
    </defs>

    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <g fill="#fff8d6" stroke="none" opacity=".72">
      <circle cx="152" cy="112" r="2.8"/>
      <circle cx="290" cy="78" r="2.1"/>
      <circle cx="430" cy="138" r="2.4"/>
      <circle cx="545" cy="74" r="2"/>
      <circle cx="775" cy="118" r="2.6"/>
      <circle cx="1185" cy="96" r="2.8"/>
      <circle cx="1220" cy="184" r="1.9"/>
    </g>

    ${variantDetails('storm', ctx.variant)}

    <path fill="#4d447d" stroke="none"
      d="M-100 438L88 328L230 390L392 298L530 402L682 342L822 418L962 326L1120 408L1242 340L1420 420V760H-100Z"/>
    <path fill="#fff3fa" opacity=".42" stroke="none"
      d="M392 298L436 346L406 336L392 352L376 332L356 340ZM962 326L1006 370L978 360L962 376L946 356L924 364Z"/>

    <g class="lp-gale-streak" fill="#f5e7ff" stroke="none" opacity=".34">
      <path d="M934 262C790 278 660 294 500 304C668 302 808 290 944 274Z"/>
    </g>
    <g class="lp-gale-streak" fill="#ffe9f4" stroke="none" opacity=".3" style="animation-delay:-.8s">
      <path d="M1180 336C1010 350 850 362 676 368C858 376 1028 366 1192 350Z"/>
    </g>
    <g class="lp-gale-streak" fill="#efe4ff" stroke="none" opacity=".26" style="animation-delay:-1.6s">
      <path d="M1080 214C948 226 824 238 690 246C832 252 960 244 1092 230Z"/>
    </g>
    <g class="lp-gale-streak" fill="#fff0dc" stroke="none" opacity=".24" style="animation-delay:-.4s">
      <path d="M900 402C790 412 690 420 580 424C700 430 806 424 912 412Z"/>
    </g>

    <!-- Distant spire anchoring the diagonal cable car -->
    <path fill="#8e84b7" d="M1072 432L1138 272L1210 92L1256 228L1372 398V620H1060Z"/>
    <path stroke="none" fill="#c8c0e4" opacity=".7" d="M1210 92L1256 228L1224 208L1206 244L1188 202L1158 218Z"/>

    <!-- Diagonal cable car tower, cable and swinging vintage gondola -->
    <g class="lp-cable-tower">
      <path fill="#2b2745" d="M70 446L94 184H110L136 446ZM92 220L114 220M86 286L120 286M80 352L126 352M76 414L130 414"/>
      <path fill="none" stroke="#2b2745" stroke-width="4" d="M92 220L120 286M114 220L86 286M86 286L126 352M120 286L80 352"/>
      <circle cx="102" cy="184" r="9" fill="#4a446b"/>
    </g>
    <path fill="none" stroke="#151930" stroke-width="4.5" d="M102 186Q650 172 1210 92"/>
    <path fill="none" stroke="#e4def7" stroke-width="1.6" opacity=".55" d="M108 181Q650 166 1206 87"/>
    <g class="lp-cable-car" transform="translate(566 162)">
      <line x1="0" y1="-8" x2="0" y2="36" stroke="#151930" stroke-width="4"/>
      <rect x="-10" y="-9" width="20" height="10" rx="4" fill="#37314f"/>
      <path fill="#d64535" d="M-38 42Q0 20 38 42L34 52H-34Z"/>
      <rect x="-32" y="50" width="64" height="44" rx="7" fill="#fff2d4"/>
      <rect x="-32" y="66" width="64" height="9" fill="#d64535" stroke="none"/>
      <rect x="-21" y="56" width="17" height="7" rx="2" fill="#7fb4c9"/>
      <rect x="4" y="56" width="17" height="7" rx="2" fill="#7fb4c9"/>
      <path fill="none" stroke="#151930" stroke-width="2.5" d="M-34 94H34M-24 94Q-18 102 -12 94M12 94Q18 102 24 94"/>
    </g>

    <!-- Misty chasm between the two cliffs -->
    <path fill="#191734" opacity=".62" stroke="none" d="M418 460L824 444L856 760H384Z"/>
    <path fill="url(#lp-gorge-${id})" stroke="none" d="M430 470Q620 448 806 458V760H420Z"/>
    <g fill="#f8e6f4" stroke="none">
      <ellipse cx="620" cy="470" rx="118" ry="10" opacity=".22"/>
      <ellipse cx="548" cy="518" rx="78" ry="8" opacity=".18"/>
      <ellipse cx="700" cy="546" rx="92" ry="9" opacity=".15"/>
    </g>

    <!-- Left steep dark-slate cliff -->
    <path fill="#333a5e" d="${leftCliffTop}"/>
    <path fill="#4b5580" stroke="none" d="M-90 492L10 472L78 448L146 438L208 452L264 466L320 472L386 468L438 458L452 484L428 506L376 490L300 486L224 470L150 466L74 482L0 506Z"/>
    <path fill="#252a45" stroke="none" d="M370 760L382 696L398 630L438 580L420 544L430 506L452 484L438 458L438 520L418 558L432 592L402 642L390 702L382 760Z"/>
    <path fill="none" stroke="#6f7ba8" stroke-width="2.5" opacity=".55" d="M74 476L128 512L104 556M210 472L254 512L226 566M300 486L340 532"/>

    <!-- Right jagged snow-capped crag and goat ledge -->
    <path fill="#6e6b99" d="${rightCrag}"/>
    <path stroke="none" fill="#403d68" d="M946 160L986 240L1030 315L1092 350L1160 380L1280 430L1400 452V760H962L904 560L860 400L895 292L918 230Z"/>
    <path fill="#edf7ff" d="M858 300L905 252L946 160L986 240L1018 300L986 274L964 300L942 248L918 284L896 260Z"/>
    <path stroke="none" fill="#b4e0ff" d="M946 160L986 240L1018 300L992 278L970 292L946 214Z"/>
    <path class="lp-foreground" fill="#3f466b" d="${rightLedge}"/>
    <path fill="#d6f0ff" d="M808 474Q858 438 940 430Q1014 422 1090 432Q1180 446 1260 456L1400 464L1400 476Q1230 468 1088 452Q990 442 900 454Q850 462 812 484Z"/>
    <path stroke="none" fill="#9bc9e4" opacity=".7" d="M910 444L992 438L1002 446L918 452ZM1068 442L1150 452L1146 460L1064 450Z"/>

    ${shinyCoin(642, 524)}
    ${bridge}

    <path fill="none" stroke="#1e1c38" stroke-width="5" stroke-dasharray="10 14"
      d="M326 474C368 468 408 462 440 462M854 446C892 430 924 388 938 320C946 276 948 232 946 196"/>

    ${alpineGoat(1038, 389, 0.92)}

    <g transform="translate(1224 316)">
      ${hangingHive(0, 0)}
    </g>

    <g transform="translate(918 118)">
      <ellipse class="lp-cloud-glow" cx="-8" cy="36" rx="145" ry="90" fill="url(#lp-glow-${id})" stroke="none"/>
      <g class="lp-lightning">
        <path fill="#ffe84a" d="M-24 22L-58 84H-28L-48 142L24 68H-8L14 22Z"/>
      </g>
      <path fill="#3e3966"
        d="M-92 34C-145 30 -116 -38 -76 -26C-64 -92 22 -94 46 -44Q96 -52 94 -12C146 -6 122 44 74 36Z"/>
      <path stroke="none" fill="#635c94" opacity=".65"
        d="M-74 -20C-58 -72 16 -76 38 -34Q78 -42 82 -10C40 -26 -24 -24 -74 -20Z"/>
      <path fill="none" stroke="#151930" stroke-width="5" d="M-36 -24L-10 -12M36 -24L10 -12"/>
      <path fill="none" stroke="#fff7b8" stroke-width="5" d="M-22 -9v4M22 -9v4"/>
      <path fill="none" stroke="#151930" stroke-width="4.5" d="M-16 14Q0 -2 16 14"/>
    </g>

    ${garyWindy(290, 405, 1.12, ctx.look)}

    <g transform="translate(168 456) rotate(7)">
      <path fill="#323756" d="M-26 0L-14 -22L16 -20L28 2Z"/>
      <path fill="#d6f0ff" stroke="none" d="M-14 -21L-6 -12L8 -16L16 -20Z"/>
    </g>
    <g transform="translate(870 430) rotate(-8)">
      <path fill="#323756" d="M-22 0L-10 -20L16 -18L24 2Z"/>
      <path fill="#d6f0ff" stroke="none" d="M-10 -19L-2 -10L10 -14L16 -18Z"/>
    </g>

    ${windBentPine(62, 482, 1.12, '#244a63', '#eef7ff', '#2f273b')}
    ${windBentPine(1256, 472, 1.44, '#1f4059', '#e6f4ff', '#2a2336')}
    ${windBentPine(1148, 464, 0.82, '#2c5572', '#f0f9ff', '#342b42')}

    ${posterFrameAndStamp(entry, '#151930', '#ffc532', '#fff6df', ctx.mode)}
  </svg>`;
}

/* ── 3. Mt. Wipeout: 1970s Retro Alpine Ski-Resort Action Poster ───────────── */

function glacierPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0e1738"/>
        <stop offset="34%" stop-color="#1b3d6a"/>
        <stop offset="70%" stop-color="#4aa3c6"/>
        <stop offset="100%" stop-color="#c9f3f8"/>
      </linearGradient>
      <linearGradient id="lp-aurora-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#4cf5b5" stop-opacity=".85"/>
        <stop offset="52%" stop-color="#6ee8ff" stop-opacity=".68"/>
        <stop offset="100%" stop-color="#9a6bff" stop-opacity=".75"/>
      </linearGradient>
      <linearGradient id="lp-snowchute-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f4fcff"/>
        <stop offset="60%" stop-color="#d7f2ff"/>
        <stop offset="100%" stop-color="#b4e4fa"/>
      </linearGradient>
    </defs>

    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <g fill="#fff8d6" stroke="none" opacity=".78">
      <circle cx="140" cy="92" r="2.8"/>
      <circle cx="318" cy="68" r="2.2"/>
      <circle cx="508" cy="112" r="2.5"/>
      <circle cx="712" cy="70" r="2.6"/>
      <circle cx="942" cy="84" r="3"/>
      <circle cx="1166" cy="106" r="2.6"/>
      <circle cx="1238" cy="188" r="2"/>
    </g>

    <g class="lp-aurora">
      <path stroke="none" fill="url(#lp-aurora-${id})" opacity=".62"
        d="M-60 238Q190 92 452 176T1004 122Q1176 86 1340 156L1340 244Q1154 178 962 218T436 272Q176 204 -60 308Z"/>
    </g>
    <g class="lp-aurora" style="animation-delay:-3.5s">
      <path stroke="none" fill="url(#lp-aurora-${id})" opacity=".42"
        d="M64 176Q314 66 592 148T1160 82L1190 146Q922 196 620 212T96 238Z"/>
    </g>
    <g class="lp-aurora" style="animation-delay:-6s">
      <path fill="#7ff5cf" opacity=".22" stroke="none"
        d="M180 132Q430 42 720 106T1280 64L1280 118Q980 150 690 160T204 184Z"/>
    </g>

    ${variantDetails('glacier', ctx.variant)}

    <path fill="#315880" stroke="none"
      d="M-120 444L104 278L272 360L476 228L656 356L838 236L1044 366L1216 258L1420 370V760H-120Z"/>
    <path fill="#e3f7ff" opacity=".55" stroke="none"
      d="M476 228L522 284L492 274L474 292L454 272ZM838 236L886 288L856 278L838 294L820 274ZM1044 366L1084 410L1058 402L1044 416L1028 398Z"/>

    <!-- Distant crystalline cyan peak behind the ski chute -->
    <path fill="#66b3d6" d="M700 620L858 392L936 240L1004 166L1084 286L1146 394L1270 520V740H660Z"/>
    <path stroke="none" fill="#32739c" d="M1004 166L1084 286L1146 394L1270 520V740H1052L964 520L920 360Z"/>
    <path fill="#f2fcff" d="M922 286L1004 166L1058 258L1024 238L1000 276L976 226L950 262Z"/>
    <g transform="translate(1004 166)">
      <line x1="0" y1="0" x2="0" y2="-52" stroke="#151930" stroke-width="6"/>
      <g class="lp-pennant-wind">
        <path fill="#ff5042" d="M0 -50Q-28 -42 -62 -52L-48 -30L-64 -14Q-30 -6 0 -16Z"/>
      </g>
    </g>

    <!-- Derelict vintage ski-lift tower and hanging chairs stretching toward the distant spire -->
    <g class="lp-ski-lift">
      <path fill="none" stroke="#151930" stroke-width="3.6" d="M-20 236L116 208L1004 166"/>
      <path fill="#1c2f52" d="M98 326L108 208H122L134 326ZM106 232H124M103 266H128M100 300H131"/>
      <path fill="none" stroke="#1c2f52" stroke-width="3.8" d="M108 232L122 266M122 232L103 266M103 266L128 300M122 266L100 300"/>
      <circle cx="115" cy="206" r="8" fill="#2e4e78"/>
      <g transform="translate(268 201)">
        <line x1="0" y1="0" x2="0" y2="24" stroke="#1c2f52" stroke-width="3.5"/>
        <path fill="#1c2f52" d="M-15 24H15L11 40H-11Z"/>
        <path fill="none" stroke="#1c2f52" stroke-width="3" d="M-11 40V50H11V40"/>
      </g>
      <g transform="translate(566 187)">
        <line x1="0" y1="0" x2="0" y2="22" stroke="#1c2f52" stroke-width="3.5"/>
        <path fill="#1c2f52" d="M-13 22H13L9 37H-9Z"/>
        <path fill="none" stroke="#1c2f52" stroke-width="3" d="M-9 37V46H9V37"/>
      </g>
      <g transform="translate(174 252) rotate(-3)">
        <rect x="-38" y="-13" width="76" height="26" rx="4" fill="#f6d58a"/>
        <text x="0" y="4" text-anchor="middle" stroke="none" fill="#151930" style="font: 800 9px/1 Nunito, system-ui, sans-serif; letter-spacing: .8px;">OUT OF ORDER</text>
      </g>
    </g>

    <!-- Sweeping S-curve ski chute plunging from upper-left to the ramp -->
    <path class="lp-ski-chute" fill="url(#lp-snowchute-${id})"
      d="M-100 220C20 270 130 330 230 390C310 438 370 460 430 452C470 446 500 424 526 400L590 436C552 482 494 512 424 514C346 516 264 478 180 426C98 374 4 316 -100 274Z"/>
    <path fill="none" stroke="#9cd6ee" stroke-width="4" opacity=".75"
      d="M-92 266C26 314 114 364 196 416C272 464 350 502 424 498C486 494 536 460 572 430"/>
    <path stroke="none" fill="#ffffff" opacity=".68"
      d="M-80 240C34 288 138 344 230 398C300 438 356 458 414 454C386 472 330 462 260 422C170 370 66 314 -60 262Z"/>

    <!-- Giant growing snowball barreling down the upper-left slope -->
    <g class="lp-snowball" transform="translate(194 354)">
      <path fill="none" stroke="#fff8ec" stroke-width="4" stroke-linecap="round" opacity=".8"
        d="M-104 -90C-70 -62 -38 -38 -8 -24M-126 -62C-94 -42 -66 -24 -42 -12M-92 -112C-66 -86 -42 -62 -22 -42"/>
      <g fill="#fff7e2" stroke="none">
        <circle cx="-96" cy="-80" r="7"/><circle cx="-118" cy="-92" r="4.5"/><circle cx="-74" cy="-112" r="5"/>
        <circle cx="38" cy="18" r="5"/><circle cx="48" cy="2" r="3.5"/>
      </g>
      <circle r="34" fill="#f5fbff"/>
      <path stroke="none" fill="#c7e5f7" d="M-18 17A34 34 0 0 0 31 -10A34 34 0 0 1 -23 24Z"/>
      <path fill="none" stroke="#8cb9d6" stroke-width="3.2" d="M-14 -11Q2 -18 15 -5M-10 9Q7 14 18 3M-4 -24Q5 -27 12 -22"/>
    </g>

    <!-- Diagonal red & cyan slalom gates lining the chute (clear of the snowball and Nimbus cushion) -->
    ${slalomGate(88, 318, 26, '#e0453b')}
    ${slalomGate(268, 434, 22, '#1fc6d4')}
    ${slalomGate(348, 466, 8, '#e0453b')}

    <!-- Glossy icy launch ramp lip -->
    <path fill="#8fd8f2" d="M352 494Q430 462 526 404L586 438Q500 506 410 520Z"/>
    <path fill="#eafcff" d="M366 488Q438 456 520 410L550 424Q474 474 400 498Z"/>
    <path fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".9"
      d="M378 480Q438 452 504 414M396 490Q446 468 492 440"/>

    <!-- Foreground glacier bank spanning edge-to-edge cleanly under the chute -->
    <path class="lp-foreground" fill="#e3f7ff"
      d="M-120 554C40 536 160 556 290 540C350 532 376 528 400 520C460 492 520 506 590 520C680 538 760 500 840 486C920 472 990 452 1060 456C1150 462 1240 472 1400 462V760H-120Z"/>
    <path stroke="none" fill="#b4ddf0"
      d="M-120 626C140 606 380 628 806 584C1000 562 1180 540 1400 552V760H-120Z"/>
    <path stroke="none" fill="#ffffff" opacity=".65"
      d="M430 512C520 492 640 516 760 502C860 490 960 460 1060 458C950 474 858 498 760 512C630 528 520 512 430 528Z"/>

    <!-- Erupting hot-spring geyser on the right snowbank -->
    <g transform="translate(1068 454)">
      <ellipse cx="0" cy="4" rx="43" ry="13" fill="#c86b3f"/>
      <ellipse cx="0" cy="2" rx="30" ry="8.5" fill="#f0a06c"/>
      <ellipse cx="0" cy="1" rx="21" ry="6" fill="#45c9e8"/>
      <g class="lp-steam">
        <path stroke="none" fill="#eafbff" opacity=".78"
          d="M-14 0Q-24 -66 -36 -136Q-10 -164 14 -152Q40 -160 43 -122Q28 -58 15 0Z"/>
        <circle cx="-17" cy="-150" r="22" fill="#f2fdff" opacity=".85" stroke="none"/>
        <circle cx="14" cy="-164" r="28" fill="#ffffff" opacity=".86" stroke="none"/>
        <circle cx="38" cy="-138" r="18" fill="#dff8ff" opacity=".8" stroke="none"/>
        <circle cx="-4" cy="-196" r="13" fill="#ffffff" opacity=".65" stroke="none"/>
      </g>
    </g>

    ${hikerSnowman(1190, 466, 0.9)}

    <!-- Springy golden-rimmed Nimbus Cloud cushion + dotted launch arc -->
    ${nimbusCushion(465, 425)}
    <path fill="none" stroke="#151930" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 13" opacity=".72"
      d="M466 392C478 364 494 344 518 332"/>
    <path fill="none" stroke="#fff6df" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 12" opacity=".85"
      d="M468 390C480 362 496 342 520 330"/>

    ${garySledding(520, 340, 1.12, ctx.look)}

    <!-- Sharp faceted framing ice spires & snow-crusted spruces -->
    ${iceSpireCluster(58, 560, 1.04)}
    ${iceSpireCluster(1292, 548, 1.0)}
    ${snowSpruce(24, 528, 1.18, '#1f5e6e', '#f2fcff', '#2d394f')}
    ${snowSpruce(1352, 516, 1.32, '#184a5c', '#e6f8ff', '#242e42')}
    ${snowSpruce(1276, 494, 0.86, '#286d7d', '#f2fcff', '#2d394f')}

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

/** Brand-new dynamic mid-air leaping Gary pose for Mt. Mirage (vaulting off a Chrono-frozen Sun-Pendulum). */
function garyVaulting(x: number, y: number, scale: number, look: GaryLook): string {
  const { swatch } = look;
  return `<g class="lp-gary lp-gary-vaulting" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="none" stroke="#8ef7ff" stroke-width="3.6" stroke-linecap="round" opacity=".82"
      d="M-66 16Q-48 8 -32 10M-74 2Q-52 -4 -36 -2M-56 30Q-40 24 -26 24"/>
    <g transform="rotate(14)">
      <!-- Hiking pack angled dynamically behind torso -->
      <rect x="-28" y="-12" width="22" height="28" rx="7" fill="${swatch.hat}" transform="rotate(-18 -16 2)"/>
      <rect x="-25" y="-19" width="18" height="10" rx="5" fill="${swatch.accent}" transform="rotate(-18 -16 2)"/>
      <!-- Trailing scarf / collar accent -->
      <path fill="${swatch.accent}" d="M-8 -8Q-28 -18 -46 -10L-41 -2Q-24 -7 -6 0Z"/>
      <!-- Mid-air striding legs & hiking boots -->
      <path fill="${swatch.shorts}" d="M-6 20L-26 36L-18 44L4 28L18 40L28 32L14 18Z"/>
      <path fill="#5a3928" d="M-34 34L-18 44Q-14 48 -18 52L-34 44Q-38 40 -34 34Z"/>
      <path fill="#5a3928" d="M18 36L34 26Q40 28 38 35L24 44Q17 44 18 36Z"/>
      <!-- Forward-leaning torso -->
      <path fill="${swatch.shirt}" d="M-12 -6Q4 -12 18 -4L16 24H-10Z"/>
      <path stroke="none" fill="#151930" opacity=".15" d="M6 -6L18 -4L16 24H6Z"/>
      <!-- Back arm thrown wide for balance -->
      <path fill="${swatch.shirt}" d="M-10 -2L-34 -18L-29 -26L-4 -10Z"/>
      <circle cx="-34" cy="-22" r="5.5" fill="#ffe4c4"/>
      <!-- Lead arm reaching joyfully up toward the Stepped Pyramid & Eclipse Sun -->
      <path fill="${swatch.shirt}" d="M14 -2L44 -26L49 -18L19 7Z"/>
      <circle cx="48" cy="-24" r="6" fill="#ffe4c4"/>
      <!-- Grinning upturned head with equipped skin headwear -->
      <circle cx="10" cy="-24" r="20" fill="#ffe4c4"/>
      <path stroke="none" fill="#f3cfa7" d="M-8 -20Q-6 -6 12 -6Q24 -6 27 -17Q17 -10 6 -11Q-3 -12 -8 -20Z"/>
      <circle cx="16" cy="-24" r="2.8" fill="#151930" stroke="none"/>
      <circle cx="24" cy="-25" r="2.6" fill="#151930" stroke="none"/>
      <circle cx="11" cy="-18" r="3" fill="#ff8f80" opacity=".6" stroke="none"/>
      <path fill="#d64a42" d="M14 -15Q22 -11 27 -16Q23 -5 14 -15Z"/>
      ${hatOnHead(look, 10, -24, 1, 8)}
    </g>
  </g>`;
}

/** Carved temple Sphinx-Marmot keeping solemn watch on a sandstone ledge. */
function sphinxMarmotArt(x: number, y: number, scale: number): string {
  return `<g class="lp-sphinx-marmot" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Stepped stone plinth -->
    <rect x="-56" y="4" width="112" height="16" rx="3" fill="#b87642"/>
    <rect x="-48" y="-4" width="96" height="10" rx="2" fill="#d49858"/>
    <!-- Sphinx body & outstretched paws -->
    <path fill="#dfa866" d="M-38 -4Q-42 -36 -18 -40H14Q30 -40 32 -14L48 -14Q54 -14 54 -4Z"/>
    <path stroke="none" fill="#b87840" opacity=".55" d="M-36 -4H52V-10H-36Z"/>
    <!-- Striped gold-and-lapis nemes royal headdress -->
    <path fill="#274b8a" d="M-4 -42L-24 -12H-6L2 -34L12 -12H30L14 -42Z"/>
    <path fill="none" stroke="#ffd24a" stroke-width="3" d="M-14 -32H18M-18 -24H22M-20 -16H24"/>
    <!-- Chubby stone marmot head & buck teeth -->
    <circle cx="4" cy="-46" r="19" fill="#e6b676"/>
    <circle cx="-12" cy="-58" r="5" fill="#d49858"/>
    <circle cx="20" cy="-58" r="5" fill="#d49858"/>
    <circle cx="0" cy="-48" r="2.4" fill="#151930" stroke="none"/>
    <circle cx="11" cy="-48" r="2.4" fill="#151930" stroke="none"/>
    <ellipse cx="6" cy="-42" rx="4.2" ry="2.6" fill="#6b3e24"/>
    <rect x="2" y="-39" width="4" height="5" rx="1" fill="#fff6e0"/>
    <rect x="6" y="-39" width="4" height="5" rx="1" fill="#fff6e0"/>
    <!-- Tiny golden sun-disc crown -->
    <circle cx="4" cy="-68" r="7" fill="#ffd24a"/>
  </g>`;
}

/** Weathered fluted desert sandstone column framing the worm's-eye temple vista. */
function desertTempleColumn(x: number, y: number, scale: number, broken = false): string {
  const topY = broken ? -268 : -360;
  const crown = broken
    ? `<path fill="#c47e46" d="M-24 ${topY}L-10 ${topY - 22}L8 ${topY - 8}L24 ${topY - 26}L26 ${topY + 14}H-26Z"/>`
    : `<rect x="-34" y="${topY - 22}" width="68" height="24" rx="4" fill="#b8703c"/>
       <rect x="-42" y="${topY - 38}" width="84" height="18" rx="3" fill="#d89b5c"/>`;
  return `<g class="lp-desert-column" transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-36" y="-18" width="72" height="26" rx="4" fill="#a86234"/>
    <rect x="-26" y="${topY}" width="52" height="${-topY - 14}" fill="#d89b5c"/>
    <rect stroke="none" x="6" y="${topY}" width="20" height="${-topY - 14}" fill="#b36e3b" opacity=".68"/>
    <path fill="none" stroke="#8f5129" stroke-width="2.6" opacity=".65"
      d="M-12 ${topY + 12}V-24M0 ${topY + 12}V-24M12 ${topY + 12}V-24"/>
    <rect x="-28" y="${topY + 56}" width="56" height="10" rx="2" fill="#ffd24a" opacity=".75"/>
    ${crown}
  </g>`;
}

/* ── 5. Mt. Mirage: Worm's-Eye Stepped Pyramid & Eclipse Sun-Dial Poster ──── */

function desertPoster(entry: PosterEntry, ctx: PosterContext): string {
  const id = escapeXml(entry.id);
  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    data-variant="${ctx.variant}" data-skin="${ctx.skinId}" data-mode="${ctx.mode}"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#172b5c"/>
        <stop offset="34%" stop-color="#4e4b82"/>
        <stop offset="68%" stop-color="#e88d4f"/>
        <stop offset="100%" stop-color="#ffd97d"/>
      </linearGradient>
      <radialGradient id="lp-eclipse-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fffbe0" stop-opacity=".95"/>
        <stop offset="38%" stop-color="#ffd24a" stop-opacity=".62"/>
        <stop offset="72%" stop-color="#ff8c2b" stop-opacity=".22"/>
        <stop offset="100%" stop-color="#ff8c2b" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="lp-chrono-glow-${id}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#8ef7ff" stop-opacity=".56"/>
        <stop offset="74%" stop-color="#4be4ff" stop-opacity=".2"/>
        <stop offset="100%" stop-color="#4be4ff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="lp-laser-${id}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#fffbe6"/>
        <stop offset="55%" stop-color="#ffd24a"/>
        <stop offset="100%" stop-color="#ff8824"/>
      </linearGradient>
    </defs>

    <!-- Deep lapis-to-amber twilight sky looking steeply up at the Sun-Dial Pyramid -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Subtle twilight desert stars near zenith -->
    <g fill="#fff6cf" stroke="none" opacity=".72">
      <circle cx="242" cy="76" r="2.4"/><circle cx="430" cy="54" r="2"/>
      <circle cx="576" cy="94" r="2.6"/><circle cx="1156" cy="82" r="2.8"/>
      <circle cx="1210" cy="146" r="2.1"/>
    </g>

    <!-- Colossal Eclipse Sun-Dial halo crowning the pyramid apex -->
    <g class="lp-sundial lp-eclipse-sun" transform="translate(876 164)">
      <circle r="230" fill="url(#lp-eclipse-${id})" stroke="none"/>
      <circle r="118" fill="none" stroke="#ffe270" stroke-width="4" stroke-dasharray="14 10" opacity=".85"/>
      <circle r="86" fill="#ffe86e" stroke="#151930" stroke-width="4"/>
      <!-- Dark golden-indigo eclipse core with glowing corona ring -->
      <circle r="60" fill="#2c2448" stroke="#ffd24a" stroke-width="4"/>
      <path d="M0 -86V-114M86 0H114M0 86V114M-86 0H-114M61 -61L82 -82M61 61L82 82M-61 61L-82 82M-61 -61L-82 -82"
        stroke="#ffe270" stroke-width="4.5" opacity=".9"/>
    </g>

    ${variantDetails('desert', ctx.variant)}

    <!-- Distant desert ridge & warm haze mesas -->
    <path fill="#9c553c" stroke="none"
      d="M-120 492L92 386H244L340 452L488 398H612L688 460L1380 448V760H-120Z"/>

    <!-- Monumental Stepped Pyramid of the First Gary (worm's-eye monumental tiers!) -->
    <g class="lp-pyramid lp-stepped-pyramid">
      <!-- Tier 1 (lowest wide tier) -->
      <path fill="#d89652" d="M518 610H1264L1236 520H556Z"/>
      <path fill="#ad6636" stroke="none" d="M904 520H1236L1264 610H904Z"/>
      <!-- Tier 2 -->
      <path fill="#dfa05a" d="M578 520H1208L1182 436H612Z"/>
      <path fill="#b36c3b" stroke="none" d="M900 436H1182L1208 520H900Z"/>
      <!-- Tier 3 -->
      <path fill="#e5ab64" d="M640 436H1150L1126 356H670Z"/>
      <path fill="#ba7340" stroke="none" d="M896 356H1126L1150 436H896Z"/>
      <!-- Tier 4 -->
      <path fill="#ecb66e" d="M702 356H1092L1070 282H730Z"/>
      <path fill="#c27c46" stroke="none" d="M892 282H1070L1092 356H892Z"/>
      <!-- Crown Sun-Temple Cap -->
      <path fill="#ffd862" d="M768 282H1024L996 220H796Z"/>
      <path fill="#e0a434" stroke="none" d="M888 220H996L1024 282H888Z"/>
      <!-- Central grand ascending stone staircase -->
      <path fill="#f2ca82" d="M788 610L852 220H920L984 610Z"/>
      <path fill="none" stroke="#8a4e26" stroke-width="3" opacity=".68"
        d="M848 258H924M842 296H930M835 336H937M828 378H944M820 422H952M812 468H960M802 518H970M792 566H980"/>
      <!-- Counterweight Stone Elevator riding up the left stepped face -->
      <g class="lp-poster-elevator" transform="translate(656 392)">
        <line x1="0" y1="-116" x2="0" y2="112" stroke="#5c3824" stroke-width="5"/>
        <rect x="-42" y="-12" width="84" height="22" rx="4" fill="#e6b066"/>
        <rect x="-36" y="-4" width="72" height="6" rx="2" fill="#ffd24a" stroke="none"/>
      </g>
    </g>

    <!-- Overhead Temple Arch holding the Giant Sun-Dial Pendulum -->
    <g class="lp-temple-arch">
      <path fill="#b86f3d" d="M250 132H654L638 176H268Z"/>
      <path fill="#d89658" d="M236 112H668V138H236Z"/>
      <circle cx="468" cy="166" r="18" fill="#ffd24a"/>
    </g>

    <!-- Giant Sun-Dial Pendulum frozen mid-swing inside a Chrono Bubble stasis dome -->
    <g class="lp-sun-pendulum">
      <line x1="468" y1="166" x2="544" y2="342" stroke="#7d5030" stroke-width="14"/>
      <line x1="468" y1="166" x2="544" y2="342" stroke="#e2a840" stroke-width="5"/>
      <!-- Chrono Bubble Dome wrapping the golden sun-disc bob -->
      <g class="lp-chrono-dome" transform="translate(544 342)">
        <circle r="92" fill="url(#lp-chrono-glow-${id})" stroke="#ffe066" stroke-width="4.5"/>
        <circle r="78" fill="none" stroke="#7ef2ff" stroke-width="2.8" stroke-dasharray="10 7"/>
        <!-- Golden Sun-Dial Disc Bob -->
        <circle r="44" fill="#f5be3e"/>
        <circle r="30" fill="#c27a2c"/>
        <path fill="#ffe478" d="M0 -56L8 -42H-8ZM56 0L42 8V-8ZM0 56L-8 42H8ZM-56 0L-42 -8V8Z"/>
        <path fill="none" stroke="#fff6cf" stroke-width="3.6" d="M0 -22V0L16 10"/>
        <!-- Glowing cyan Kinetic Bank arrow -->
        <path fill="none" stroke="#72f0ff" stroke-width="5" d="M44 -12L86 -34"/>
        <path fill="#72f0ff" stroke="none" d="M96 -39L76 -40L85 -22Z"/>
      </g>
    </g>

    <!-- Sweeping Solar Prism firing a golden laser beam across the lower courtyard (clipped on a stone block!) -->
    <g class="lp-solar-prism">
      <!-- Prism pedestal on left temple ledge -->
      <g transform="translate(216 472)">
        <path fill="#a86234" d="M-24 58L-16 0H16L24 58Z"/>
        <circle cx="0" cy="-6" r="24" fill="#d89638"/>
        <path fill="#fff3a8" d="M0 -26L18 -6L0 14L-18 -6Z"/>
      </g>
      <!-- Physically clipped laser beam + Eclipse flare against a raised sandstone monolith -->
      <path fill="none" stroke="#ff9824" stroke-width="22" opacity=".35" d="M234 470L656 544"/>
      <path fill="none" stroke="url(#lp-laser-${id})" stroke-width="10" d="M234 470L656 544"/>
      <path fill="none" stroke="#ffffff" stroke-width="3.6" d="M234 470L656 544"/>
      <!-- Raised sandstone Earth Pillar blocking the beam & casting a safe shadow pocket! -->
      <path fill="#c27c44" d="M648 646V482Q678 468 708 482V646Z"/>
      <path fill="#e4ab66" stroke="none" d="M654 484Q678 474 696 484V640H654Z"/>
      <!-- Impact Eclipse Flare -->
      <circle cx="654" cy="544" r="26" fill="#72f0ff" opacity=".45" stroke="none"/>
      <circle cx="654" cy="544" r="14" fill="#fffbe6" stroke="#ffd24a" stroke-width="3"/>
    </g>

    <!-- Swirling Quicksand Sea & sunken obelisk tips along the foreground floor -->
    <path class="lp-foreground" fill="#e5b262"
      d="M-120 558Q160 518 420 568Q680 618 960 554Q1150 512 1380 552V760H-120Z"/>
    <path fill="#cf9146" stroke="none"
      d="M280 578Q520 622 760 590Q960 564 1140 590V760H260Z"/>
    <g fill="none" stroke="#f7d694" stroke-width="3.4" opacity=".68">
      <ellipse cx="460" cy="612" rx="76" ry="14"/>
      <ellipse cx="460" cy="612" rx="42" ry="7"/>
      <ellipse cx="834" cy="628" rx="64" ry="11"/>
    </g>

    <!-- Mid-air Leaping Gary vaulting off the Chrono-frozen Sun-Dial Pendulum toward the Pyramid! -->
    ${garyVaulting(598, 250, 1.12, ctx.look)}

    <!-- Carved sandstone temple ledge on the right with the solemn Sphinx-Marmot keeping watch -->
    <path fill="#c88248" d="M978 594H1320V760H954Z"/>
    <path fill="#e3ab68" d="M966 572H1328V598H966Z"/>
    ${sphinxMarmotArt(1086, 568, 1.05)}

    <!-- Weathered fluted desert temple columns framing both sides (zero coconut palms!) -->
    ${desertTempleColumn(78, 634, 1.18, false)}
    ${desertTempleColumn(1214, 646, 1.24, true)}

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

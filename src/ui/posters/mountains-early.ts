import type { PosterContext, PosterEntry } from './parts';
import {
  autumnEvergreen,
  autumnMaple,
  baseCampSign,
  escapeXml,
  friendlyBear,
  garyBarrelSurfing,
  garyPointing,
  garySledding,
  goldenWaysideShrine,
  hangingHive,
  hikerSnowman,
  iceSpireCluster,
  marmotAndRock,
  nimbusCushion,
  pineTree,
  posterFrameAndStamp,
  px,
  rollingRidgeBoulder,
  slalomGate,
  snowSpruce,
} from './parts';
import { variantDetails } from './cameos';

/* ── 1. Sunny Foothills: Golden Meadow Panorama ────────────────────────────── */

export function sunnyPoster(entry: PosterEntry, ctx: PosterContext): string {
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

export function stormPoster(entry: PosterEntry, ctx: PosterContext): string {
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

export function glacierPoster(entry: PosterEntry, ctx: PosterContext): string {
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

import type { GaryLook, PosterContext, PosterEntry } from './parts';
import {
  escapeXml,
  garyClockHanging,
  garySwinging,
  hatOnHead,
  posterFrameAndStamp,
  px,
  tropicalPalm,
} from './parts';
import { variantDetails } from './cameos';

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

export function volcanoPoster(entry: PosterEntry, ctx: PosterContext): string {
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

export function desertPoster(entry: PosterEntry, ctx: PosterContext): string {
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

export function celestialPoster(entry: PosterEntry, ctx: PosterContext): string {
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

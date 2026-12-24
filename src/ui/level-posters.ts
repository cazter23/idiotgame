import type { LevelEntry, MountainPosterTheme } from '../sim/level';

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function pineTree(x: number, y: number, scale: number, fill: string, cap: string, trunk = '#5a392a'): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-5" y="-12" width="10" height="16" rx="2" fill="${trunk}"/>
    <path fill="${fill}" d="M-28 -8L-10 -34H-20L-6 -58H-15L0 -88L15 -58H6L20 -34H10L28 -8Z"/>
    <path stroke="none" fill="${cap}" d="M-12 -60L0 -83L12 -60L0 -66Z"/>
    <path stroke="none" fill="${cap}" opacity=".55" d="M-18 -36L0 -55L18 -36L0 -43Z"/>
  </g>`;
}

/** Stylized cartoon Gary standing on a slope and pointing enthusiastically uphill. */
function garyPointing(x: number, y: number, scale: number): string {
  return `<g class="lp-gary" transform="translate(${x} ${y}) scale(${scale})">
    <!-- Ground contact shadow -->
    <ellipse cx="4" cy="54" rx="28" ry="6" fill="#151930" opacity=".2" stroke="none"/>
    <!-- Backpack -->
    <rect x="-26" y="-4" width="22" height="30" rx="7" fill="#5e7f4f"/>
    <rect x="-24" y="-11" width="18" height="10" rx="5" fill="#d99f4c"/>
    <line x1="-22" y1="9" x2="-7" y2="9" stroke="#151930" stroke-width="2.5"/>
    <!-- Legs & boots -->
    <path fill="#3f6299" d="M-6 25L-11 45H0L4 27L12 45H23L15 24Z"/>
    <path fill="#5a3928" d="M-15 44H1Q4 44 4 49V53H-15Q-18 53 -17 48Z"/>
    <path fill="#5a3928" d="M10 44H27Q31 44 31 49V53H10Z"/>
    <!-- Torso -->
    <path fill="#fff2d4" d="M-10 -2Q4 -6 16 -1L19 26H-10Z"/>
    <path stroke="none" fill="#e6d3ad" d="M6 0L16 -1L19 26H8Z"/>
    <!-- Pointing arm uphill -->
    <path fill="#fff2d4" d="M13 3L39 -18L44 -10L17 12Z"/>
    <circle cx="43" cy="-16" r="6" fill="#ffe4c4"/>
    <!-- Back arm -->
    <path fill="#fff2d4" d="M-6 4L-18 19L-12 24L-1 10Z"/>
    <!-- Head -->
    <circle cx="6" cy="-22" r="20" fill="#ffe4c4"/>
    <path stroke="none" fill="#f3cfa7" d="M-12 -18Q-10 -4 8 -4Q20 -4 23 -15Q13 -8 2 -9Q-7 -10 -12 -18Z"/>
    <!-- Earnest eyes & grin -->
    <circle cx="11" cy="-21" r="2.6" fill="#151930" stroke="none"/>
    <circle cx="20" cy="-22" r="2.4" fill="#151930" stroke="none"/>
    <circle cx="7" cy="-16" r="3" fill="#ff8f80" opacity=".6" stroke="none"/>
    <path fill="#d64a42" d="M10 -13Q17 -10 22 -14Q19 -4 10 -13Z"/>
    <!-- Iconic red beanie -->
    <path fill="#eb3f2b" d="M-15 -26Q-15 -49 6 -50Q26 -49 27 -27Z"/>
    <path fill="none" stroke="#ff8a70" stroke-width="2.5" d="M-9 -34Q-4 -44 7 -45"/>
    <rect x="-17" y="-31" width="46" height="10" rx="5" fill="#ff6a52"/>
    <path fill="none" stroke-width="2.2" d="M-10 -30V-22M-2 -30V-22M6 -30V-22M14 -30V-22M22 -30V-22"/>
    <circle cx="-1" cy="-52" r="7" fill="#fff2d4"/>
  </g>`;
}

/** Stylized cartoon Gary leaning into alpine wind with his beanie swept back. */
function garyWindy(x: number, y: number, scale: number): string {
  return `<g class="lp-gary" transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="2" cy="54" rx="28" ry="6" fill="#151930" opacity=".25" stroke="none"/>
    <g transform="rotate(11)">
      <!-- Tilted backpack -->
      <rect x="-27" y="-3" width="22" height="29" rx="7" fill="#5e7f4f"/>
      <rect x="-25" y="-10" width="18" height="10" rx="5" fill="#d99f4c"/>
      <!-- Mid-stride legs -->
      <path fill="#3f6299" d="M-7 24L-17 44H-6L3 27L11 45H23L14 23Z"/>
      <path fill="#5a3928" d="M-21 43H-5Q-2 43 -2 48V52H-21Q-24 52 -23 47Z"/>
      <path fill="#5a3928" d="M10 44H27Q31 44 31 49V53H10Z"/>
      <!-- Torso & fluttering scarf -->
      <path fill="#fff2d4" d="M-10 -2Q4 -6 16 -1L18 25H-10Z"/>
      <path fill="#eb3f2b" d="M-3 -3Q-23 -15 -42 -11L-37 -3Q-19 -5 -2 2Z"/>
      <!-- Arms: one reaching uphill, one braced -->
      <path fill="#fff2d4" d="M13 3L35 -8L38 0L16 11Z"/>
      <circle cx="38" cy="-5" r="5.5" fill="#ffe4c4"/>
      <path fill="#fff2d4" d="M-6 5L-19 19L-13 24L-1 10Z"/>
      <!-- Head -->
      <circle cx="7" cy="-22" r="20" fill="#ffe4c4"/>
      <path stroke="none" fill="#e6c39c" d="M-12 -18Q-9 -4 8 -4Q20 -4 23 -15Q13 -8 2 -9Q-7 -10 -12 -18Z"/>
      <path fill="none" stroke="#151930" stroke-width="2.8" d="M9 -23L15 -21M18 -23L24 -22"/>
      <circle cx="13" cy="-19" r="2.2" fill="#151930" stroke="none"/>
      <circle cx="21" cy="-20" r="2.2" fill="#151930" stroke="none"/>
      <ellipse cx="17" cy="-11" rx="4.5" ry="3" fill="#d64a42"/>
      <!-- Beanie swept back by gale -->
      <path fill="#eb3f2b" d="M-13 -27Q-12 -50 11 -48Q27 -47 28 -26Z"/>
      <path fill="#eb3f2b" d="M-7 -44Q-24 -50 -31 -43Q-22 -36 -8 -36Z"/>
      <circle cx="-33" cy="-42" r="7" fill="#fff2d4"/>
      <rect x="-15" y="-31" width="46" height="10" rx="5" fill="#ff6a52"/>
      <path fill="none" stroke-width="2.2" d="M-8 -30V-22M0 -30V-22M8 -30V-22M16 -30V-22M24 -30V-22"/>
    </g>
  </g>`;
}

/** Tiny friendly bear silhouette waving from the hillside. */
function friendlyBear(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="40" rx="28" ry="6" fill="#151930" opacity=".22" stroke="none"/>
    <!-- Waving paw -->
    <path fill="#6d4732" d="M-18 -8L-36 -26L-26 -35L-10 -15Z"/>
    <circle cx="-33" cy="-31" r="7" fill="#6d4732"/>
    <!-- Body -->
    <ellipse cx="2" cy="14" rx="24" ry="26" fill="#7c5239"/>
    <ellipse cx="0" cy="18" rx="14" ry="17" fill="#a87956" stroke="none"/>
    <!-- Feet -->
    <ellipse cx="-14" cy="36" rx="11" ry="7" fill="#6d4732"/>
    <ellipse cx="16" cy="36" rx="11" ry="7" fill="#6d4732"/>
    <!-- Head & ears -->
    <circle cx="-12" cy="-28" r="8" fill="#6d4732"/>
    <circle cx="14" cy="-28" r="8" fill="#6d4732"/>
    <circle cx="1" cy="-14" r="19" fill="#7c5239"/>
    <ellipse cx="-2" cy="-9" rx="10" ry="7.5" fill="#d9b48c" stroke="none"/>
    <ellipse cx="-3" cy="-12" rx="4" ry="2.8" fill="#151930" stroke="none"/>
    <circle cx="-7" cy="-18" r="2.2" fill="#151930" stroke="none"/>
    <circle cx="6" cy="-18" r="2.2" fill="#151930" stroke="none"/>
    <!-- Side arm -->
    <path fill="#6d4732" d="M18 -4L31 12L22 19L12 4Z"/>
  </g>`;
}

/** Defiant mountain goat silhouette standing on an alpine crag. */
function alpineGoat(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cx="0" cy="36" rx="28" ry="5" fill="#151930" opacity=".28" stroke="none"/>
    <!-- Legs -->
    <path fill="#e8eef7" d="M-19 10L-21 34H-13L-10 12M-4 12L-3 34H5L5 12M11 11L15 34H23L20 10M22 11L29 33H36L28 9Z"/>
    <!-- Hooves -->
    <path stroke="none" fill="#2b2f45" d="M-21 29H-13V35H-21ZM-3 29H5V35H-3ZM15 29H23V35H15ZM29 28H36V34H29Z"/>
    <!-- Shaggy body -->
    <path fill="#f4f7fc" d="M-24 2Q-26 -14 -8 -14H22Q34 -12 32 4Q30 16 14 15H-14Q-25 14 -24 2Z"/>
    <path stroke="none" fill="#cdd9eb" d="M-22 6Q-10 14 14 14Q28 14 31 4Q28 17 12 16H-14Q-23 15 -22 6Z"/>
    <!-- Tail -->
    <path fill="#f4f7fc" d="M31 -6L42 -12L36 1Z"/>
    <!-- Proud neck & head facing downhill toward Gary -->
    <path fill="#f4f7fc" d="M-22 -4L-30 -28L-12 -32L-4 -8Z"/>
    <path fill="#f4f7fc" d="M-29 -28L-46 -18L-43 -10L-24 -12L-14 -24Z"/>
    <!-- Beard -->
    <path fill="#d5e0f0" d="M-36 -11L-38 2L-29 -9Z"/>
    <!-- Defiant swept horns -->
    <path fill="#5d526b" d="M-23 -31Q-14 -52 6 -48Q-6 -41 -14 -27Z"/>
    <path fill="#756885" d="M-27 -30Q-22 -56 -2 -55Q-13 -45 -18 -27Z"/>
    <!-- Narrow glare -->
    <path fill="none" stroke="#151930" stroke-width="2.6" d="M-33 -23L-26 -20"/>
    <circle cx="-29" cy="-19" r="2.2" fill="#151930" stroke="none"/>
  </g>`;
}

/** Hanging alpine beehive with orbiting cartoon bees. */
function hangingHive(x: number, y: number): string {
  return `<g transform="translate(${x} ${y})">
    <!-- Crooked branch -->
    <path fill="#3b2f45" d="M90 -56Q30 -44 -20 -46Q-52 -47 -78 -36L-74 -26Q-46 -35 -18 -34Q34 -32 94 -42Z"/>
    <!-- Hive cord & body -->
    <line x1="-18" y1="-36" x2="-18" y2="-16" stroke="#151930" stroke-width="3.5"/>
    <g class="lp-beehive">
      <ellipse cx="-18" cy="-4" rx="18" ry="11" fill="#f7b72a"/>
      <ellipse cx="-18" cy="9" rx="26" ry="13" fill="#ffca42"/>
      <ellipse cx="-18" cy="23" rx="24" ry="12" fill="#f0a81e"/>
      <ellipse cx="-18" cy="35" rx="15" ry="9" fill="#d98d16"/>
      <ellipse cx="-18" cy="18" rx="6" ry="7" fill="#3a2417"/>
    </g>
    <!-- Buzzing bees -->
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

function posterFrameAndStamp(entry: Pick<LevelEntry, 'name' | 'altitudeM'>, inkColor: string, accent: string, textFill: string): string {
  const title = escapeXml(entry.name.toUpperCase());
  const alt = entry.altitudeM ? `${entry.altitudeM} M` : 'EXPEDITION';
  return `
    <!-- Vintage poster sky crest anchored in the open upper-left sky -->
    <g class="lp-poster-crest" transform="translate(64 124)">
      <text x="0" y="0" text-anchor="start" stroke="${inkColor}" stroke-width="9" paint-order="stroke fill"
        fill="${textFill}" style="font: 54px/1 Lilita, system-ui, sans-serif; letter-spacing: 3px;">${title}</text>
      <g transform="translate(2 16)">
        <rect x="0" y="0" width="152" height="25" rx="12.5" fill="${accent}" stroke="${inkColor}" stroke-width="3"/>
        <text x="76" y="17" text-anchor="middle" stroke="none" fill="${inkColor}"
          style="font: 800 12px/1 Nunito, system-ui, sans-serif; letter-spacing: 2.2px;">ELEV. ${escapeXml(alt)}</text>
      </g>
    </g>
    <!-- Vintage cream inner poster border -->
    <rect x="20" y="20" width="1240" height="680" rx="22" fill="none" stroke="#fff6df" stroke-width="4" opacity=".62"/>
    <rect x="28" y="28" width="1224" height="664" rx="16" fill="none" stroke="${inkColor}" stroke-width="2.5" opacity=".32"/>
  `;
}

function sunnyPoster(entry: Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>): string {
  const id = escapeXml(entry.id);
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i * 22.5 * Math.PI) / 180;
    const x1 = Math.cos(a) * 86;
    const y1 = Math.sin(a) * 86;
    const x2 = Math.cos(a) * (i % 2 === 0 ? 190 : 145);
    const y2 = Math.sin(a) * (i % 2 === 0 ? 190 : 145);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }).join('');

  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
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
    </defs>

    <!-- Sky backdrop -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Beaming cartoon sun in upper right -->
    <g transform="translate(1062 182)">
      <g class="lp-sun-rays" stroke="#ffe57a" stroke-width="13" stroke-linecap="round" opacity=".44">${rays}</g>
      <path fill="#ffae26" d="M0 -78L18 -51L47 -66L47 -34L77 -23L55 2L76 26L46 33L44 66L17 51L-2 78L-19 51L-49 64L-47 32L-77 21L-54 -2L-75 -26L-45 -34L-42 -66L-16 -51Z"/>
      <circle r="54" fill="#ffe45a"/>
      <circle cx="-23" cy="5" r="7" fill="#ff9a73" opacity=".6" stroke="none"/>
      <circle cx="23" cy="5" r="7" fill="#ff9a73" opacity=".6" stroke="none"/>
      <path fill="none" stroke-width="5.5" d="M-19 -11Q-13 -19 -7 -11M7 -11Q13 -19 19 -11"/>
      <path fill="#ee5950" d="M-17 9Q0 16 17 8Q8 41 -17 9Z"/>
    </g>

    <!-- Soft drifting clouds -->
    <path class="lp-clouds-a" fill="#fffdf3" opacity=".88" stroke="none"
      d="M-50 250Q-10 205 50 222Q80 170 150 192Q205 180 230 225Q265 225 280 250Z"/>
    <path class="lp-clouds-b" fill="#fffdf3" opacity=".88" stroke="none"
      d="M610 215Q635 180 680 192Q710 155 760 177Q798 170 815 215Z"/>
    <path class="lp-clouds-a" fill="#fffdf3" opacity=".72" stroke="none"
      d="M1110 320Q1145 278 1195 296Q1235 260 1295 285Q1325 282 1350 320Z"/>

    <!-- Distant teal mountain silhouettes -->
    <path fill="#64bea9" stroke="none"
      d="M-100 430L140 280L340 380L580 250L780 355L1040 235L1240 335L1400 290V740H-100Z"/>
    <path fill="#48a38f" stroke="none"
      d="M580 250L780 355L680 455L530 395ZM1040 235L1240 335L1140 465L990 385Z"/>

    <!-- Summit pennant on the main peak -->
    <g transform="translate(882 178)">
      <line x1="0" y1="62" x2="0" y2="-48" stroke="#151930" stroke-width="6"/>
      <g class="lp-pennant">
        <path fill="#ff5042" d="M0 -46Q28 -36 66 -46L52 -24L68 -8Q32 4 0 -8Z"/>
      </g>
    </g>

    <!-- Main Sunny Ridge emerald peak -->
    <path fill="#7ecf48" d="M320 610Q580 440 725 290Q825 155 930 265Q1040 380 1290 495L1380 740H280Z"/>
    <path stroke="none" fill="#4aa453" d="M876 212Q915 230 960 305Q1080 470 1320 580V740H935Q825 520 896 385Q922 320 876 212Z"/>
    <path stroke="none" fill="#b8ec68" opacity=".65" d="M735 298Q805 214 862 216Q810 280 760 355Q685 445 550 520Q648 408 735 298Z"/>

    <!-- Tiny pond glint nestled in the valley -->
    <g transform="translate(762 426) scale(0.92)">
      <path fill="none" stroke="#226e58" stroke-width="4" d="M-76 -2L-84 -24M-68 1L-67 -20M72 -2L81 -25"/>
      <ellipse cx="0" cy="0" rx="84" ry="26" fill="url(#lp-pond-${id})"/>
      <ellipse cx="-14" cy="-6" rx="46" ry="9" fill="#b9f4ff" opacity=".75" stroke="none"/>
      <path class="lp-pond-glint" fill="none" stroke="#fff" stroke-width="4" d="M-38 -2H-6M10 6H36"/>
    </g>

    <!-- Distant friendly bear waving beside the ridge trail -->
    ${friendlyBear(992, 368, 0.94)}
    <!-- Tiny warning sign next to bear -->
    <g transform="translate(1048 402) rotate(7)">
      <line x1="0" y1="0" x2="0" y2="30" stroke="#5a392a" stroke-width="5"/>
      <rect x="-15" y="-22" width="30" height="22" rx="4" fill="#ffe29a"/>
      <text x="0" y="-6" text-anchor="middle" stroke="none" fill="#b82920" style="font: 800 17px/1 Nunito, sans-serif;">!</text>
    </g>

    <!-- Winding dotted trail leading up to the summit pennant -->
    <path fill="none" stroke="#2d2942" stroke-width="5" stroke-dasharray="10 14"
      d="M578 468C645 456 765 456 842 426C892 406 916 355 876 318C842 286 890 258 882 224"/>

    <!-- Foreground rolling emerald meadow lifted cleanly above the bottom dispatch bar -->
    <path fill="#b9e452" d="M-100 455Q210 415 480 475Q710 525 945 468Q1120 422 1380 472V760H-100Z"/>
    <path stroke="none" fill="#95c93f" d="M-100 530Q280 490 620 538Q880 572 1380 515V760H-100Z"/>

    <!-- Stylized Gary pointing uphill toward the sun -->
    ${garyPointing(450, 424, 1.24)}

    <!-- Framing cel-shaded pines -->
    ${pineTree(1152, 548, 1.38, '#197562', '#64c95e')}
    ${pineTree(1224, 578, 1.62, '#136052', '#52b855')}
    ${pineTree(1078, 576, 1.05, '#20826b', '#75d364')}
    ${pineTree(236, 540, 1.12, '#1c7c66', '#69cd61')}
    ${pineTree(96, 562, 1.32, '#156756', '#56bc56')}

    ${posterFrameAndStamp(entry, '#151930', '#ffc532', '#fff6df')}
  </svg>`;
}

function stormPoster(entry: Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>): string {
  const id = escapeXml(entry.id);
  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2b235e"/>
        <stop offset="28%" stop-color="#694da6"/>
        <stop offset="48%" stop-color="#d67892"/>
        <stop offset="68%" stop-color="#ffc1a0"/>
        <stop offset="100%" stop-color="#ffe5be"/>
      </linearGradient>
      <radialGradient id="lp-glow-${id}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#ffe76e" stop-opacity=".65"/>
        <stop offset="100%" stop-color="#ffe76e" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <!-- Twilight violet-to-coral storm sky -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Subtle twilight stars -->
    <g fill="#fff8d6" stroke="none" opacity=".75">
      <circle cx="152" cy="112" r="2.8"/>
      <circle cx="290" cy="78" r="2.1"/>
      <circle cx="430" cy="138" r="2.4"/>
      <circle cx="545" cy="74" r="2"/>
      <circle cx="775" cy="118" r="2.6"/>
      <circle cx="1185" cy="96" r="2.8"/>
      <circle cx="1220" cy="184" r="1.9"/>
    </g>

    <!-- Distant jagged violet peaks -->
    <path fill="#524680" stroke="none"
      d="M-100 430L100 270L250 350L430 240L620 365L765 255L940 375L1110 245L1380 375V760H-100Z"/>
    <path fill="#fff3fa" opacity=".45" stroke="none"
      d="M430 240L478 290L446 282L432 298L416 278L394 286ZM1110 245L1154 291L1122 283L1106 297L1088 277Z"/>

    <!-- Glowing thundercloud & pulsing lightning bolt -->
    <g transform="translate(970 142)">
      <ellipse class="lp-cloud-glow" cx="-8" cy="36" rx="145" ry="90" fill="url(#lp-glow-${id})" stroke="none"/>
      <g class="lp-lightning">
        <path fill="#ffe84a" d="M-24 22L-58 84H-28L-48 142L24 68H-8L14 22Z"/>
      </g>
      <path fill="#3e3966"
        d="M-92 34C-145 30 -116 -38 -76 -26C-64 -92 22 -94 46 -44Q96 -52 94 -12C146 -6 122 44 74 36Z"/>
      <path stroke="none" fill="#635c94" opacity=".65"
        d="M-74 -20C-58 -72 16 -76 38 -34Q78 -42 82 -10C40 -26 -24 -24 -74 -20Z"/>
      <!-- Grumpy storm cloud face -->
      <path fill="none" stroke="#151930" stroke-width="5" d="M-36 -24L-10 -12M36 -24L10 -12"/>
      <path fill="none" stroke="#fff7b8" stroke-width="5" d="M-22 -9v4M22 -9v4"/>
      <path fill="none" stroke="#151930" stroke-width="4.5" d="M-16 14Q0 -2 16 14"/>
    </g>

    <!-- Whipping red summit pennant -->
    <g transform="translate(822 188)">
      <line x1="0" y1="68" x2="0" y2="-46" stroke="#151930" stroke-width="6"/>
      <g class="lp-pennant-wind">
        <path fill="#ff5042" d="M0 -44Q-32 -36 -74 -46L-58 -22L-76 -6Q-34 2 0 -8Z"/>
      </g>
    </g>

    <!-- Main jagged snow-capped alpine spire -->
    <path fill="#7c77a6" d="M310 615L565 398L632 418L762 252L822 192L946 348L1020 308L1290 520V740H280Z"/>
    <path stroke="none" fill="#464378" d="M822 192L946 348L1020 308L1290 520V740H885L812 355L856 380Z"/>
    <!-- Snow cap & ice sheen -->
    <path fill="#edf7ff" d="M678 364L762 252L822 192L922 322L870 292L844 326L806 276L774 316L756 290Z"/>
    <path stroke="none" fill="#b4e0ff" d="M822 192L922 322L870 292L850 316L818 260Z"/>

    <!-- Grounded frosted ice ledge / crag supporting the goat -->
    <g>
      <path fill="#4d5787" d="M884 434L928 408L1092 418L1285 460V540L868 508Z"/>
      <path fill="#d6f0ff" d="M872 432Q958 406 1092 414L1290 448L1275 462Q1072 436 886 450Z"/>
      <path stroke="none" fill="#ffffff" opacity=".78" d="M928 423L1018 417L1030 425L938 432ZM1060 419L1136 426L1134 433L1058 426Z"/>
    </g>

    <!-- Winding dotted ridge trail -->
    <path fill="none" stroke="#1e1c38" stroke-width="5" stroke-dasharray="10 14"
      d="M578 474C655 452 795 436 812 392C828 350 880 328 826 278C798 252 826 230 822 208"/>

    <!-- Defiant mountain goat on a rocky crag -->
    ${alpineGoat(1014, 384, 0.98)}

    <!-- Hanging beehive on the upper right alpine branch -->
    ${hangingHive(1188, 305)}

    <!-- Foreground snowy ground slope lifted cleanly above the bottom dispatch bar -->
    <path fill="#d8efff" d="M-100 462Q220 424 490 482Q745 534 965 474Q1145 426 1380 476V760H-100Z"/>
    <path stroke="none" fill="#a8d1f0" d="M-100 536Q320 486 680 532Q980 564 1380 510V760H-100Z"/>

    <!-- Gary trudging uphill against the gale -->
    ${garyWindy(448, 426, 1.22)}

    <!-- Snow-capped pines framing the edges -->
    ${pineTree(1168, 548, 1.36, '#2d4b73', '#eef7ff', '#3a2d45')}
    ${pineTree(1234, 578, 1.6, '#223a5e', '#e1f2ff', '#30253c')}
    ${pineTree(1096, 574, 0.98, '#365884', '#eef7ff', '#3a2d45')}
    ${pineTree(230, 544, 1.1, '#2d4b73', '#eef7ff', '#3a2d45')}
    ${pineTree(96, 566, 1.3, '#28456b', '#e7f4ff', '#33283d')}

    ${posterFrameAndStamp(entry, '#151930', '#ffc532', '#fff6df')}
  </svg>`;
}

function glacierPoster(entry: Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>): string {
  const id = escapeXml(entry.id);
  return `<svg class="lp-poster-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" stroke="#151930" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lp-sky-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#111d42"/>
        <stop offset="32%" stop-color="#1e4472"/>
        <stop offset="68%" stop-color="#53acc8"/>
        <stop offset="100%" stop-color="#c9f3f8"/>
      </linearGradient>
      <linearGradient id="lp-aurora-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#4cf5b5" stop-opacity=".85"/>
        <stop offset="52%" stop-color="#6ee8ff" stop-opacity=".68"/>
        <stop offset="100%" stop-color="#9a6bff" stop-opacity=".75"/>
      </linearGradient>
    </defs>

    <!-- Polar glacier twilight sky -->
    <rect x="-120" y="-60" width="1520" height="840" fill="url(#lp-sky-${id})" stroke="none"/>

    <!-- Shimmering stars -->
    <g fill="#fff8d6" stroke="none" opacity=".8">
      <circle cx="140" cy="96" r="2.8"/>
      <circle cx="320" cy="72" r="2.2"/>
      <circle cx="510" cy="118" r="2.5"/>
      <circle cx="715" cy="74" r="2.6"/>
      <circle cx="940" cy="88" r="3"/>
      <circle cx="1165" cy="112" r="2.6"/>
    </g>

    <!-- Undulating Aurora Borealis ribbons -->
    <path stroke="none" fill="url(#lp-aurora-${id})" opacity=".62"
      d="M-40 245Q220 96 480 185T1020 132Q1180 96 1340 165L1340 250Q1150 185 960 225T440 278Q180 210 -40 315Z"/>
    <path stroke="none" fill="#4cf5b5" opacity=".32"
      d="M80 180Q340 72 620 154T1190 92L1220 156Q940 202 640 218T110 242Z"/>

    <!-- Distant jagged icy peaks -->
    <path fill="#315880" stroke="none"
      d="M-100 435L110 265L270 355L470 225L650 350L830 230L1040 360L1210 255L1390 365V760H-100Z"/>
    <path fill="#e3f7ff" opacity=".55" stroke="none"
      d="M470 225L516 280L486 270L468 288L448 268ZM830 230L878 282L848 272L830 288L812 268Z"/>

    <!-- Whipping summit pennant -->
    <g transform="translate(840 176)">
      <line x1="0" y1="68" x2="0" y2="-46" stroke="#151930" stroke-width="6"/>
      <g class="lp-pennant-wind">
        <path fill="#ff5042" d="M0 -44Q-32 -36 -74 -46L-58 -22L-76 -6Q-34 2 0 -8Z"/>
      </g>
    </g>

    <!-- Main crystalline cyan glacier spire -->
    <path fill="#66b3d6" d="M310 610L560 390L645 410L776 238L840 180L964 338L1035 298L1300 515V740H280Z"/>
    <path stroke="none" fill="#32739c" d="M840 180L964 338L1035 298L1300 515V740H890L820 348L868 372Z"/>
    <path fill="#f2fcff" d="M685 352L776 238L840 180L934 312L884 282L856 318L820 266L786 308L768 280Z"/>

    <!-- Steaming Hot-Spring Geyser plume in the midground -->
    <g transform="translate(1038 452)">
      <ellipse cx="0" cy="8" rx="46" ry="14" fill="#d98a4a"/>
      <ellipse cx="0" cy="6" rx="22" ry="7" fill="#46c8e8"/>
      <path stroke="none" fill="#e8fbff" opacity=".82"
        d="M-16 4Q-26 -72 -38 -148Q-10 -178 16 -166Q42 -176 46 -134Q30 -64 16 4Z"/>
      <circle cx="-18" cy="-164" r="24" fill="#f2fdff" opacity=".88" stroke="none"/>
      <circle cx="14" cy="-178" r="30" fill="#ffffff" opacity=".88" stroke="none"/>
      <circle cx="38" cy="-152" r="20" fill="#dff8ff" opacity=".82" stroke="none"/>
    </g>

    <!-- Giant rolling snowball cresting the glacier ridge -->
    <g transform="translate(690 388)">
      <circle r="44" fill="#f5fbff"/>
      <path stroke="none" fill="#c7e5f7" d="M-24 22A42 42 0 0 0 40 -12A44 44 0 0 1 -30 30Z"/>
      <path fill="none" stroke="#8cb9d6" stroke-width="4" d="M-18 -14Q2 -22 18 -6M-12 10Q8 16 22 4"/>
    </g>

    <!-- Winding dotted ridge trail -->
    <path fill="none" stroke="#1b2645" stroke-width="5" stroke-dasharray="10 14"
      d="M578 474C655 452 795 436 812 392C828 350 880 328 836 278C808 252 840 226 840 202"/>

    <!-- Foreground snowy glacier slope -->
    <path fill="#e3f7ff" d="M-100 462Q220 424 490 482Q745 534 965 474Q1145 426 1380 476V760H-100Z"/>
    <path stroke="none" fill="#b4ddf0" d="M-100 536Q320 486 680 532Q980 564 1380 510V760H-100Z"/>

    <!-- Springy Nimbus Cloud cushion launching Gary! -->
    <g transform="translate(454 456)">
      <path fill="#ffd966" d="M-76 12Q-82 -14 -50 -16Q-38 -42 0 -40Q36 -40 48 -16Q80 -14 74 12Q72 34 38 34H-42Q-76 34 -76 12Z"/>
      <path fill="#fffcf2" d="M-68 10Q-72 -10 -46 -12Q-34 -34 0 -32Q30 -32 42 -12Q68 -10 64 10Q62 26 34 26H-38Q-68 26 -68 10Z"/>
    </g>

    <!-- Gary bouncing cheerfully above the Nimbus cloud -->
    ${garyPointing(450, 384, 1.18)}

    <!-- Snow-laden glacier pines framing the edges -->
    ${pineTree(1168, 548, 1.36, '#1f5e6e', '#f2fcff', '#2d394f')}
    ${pineTree(1234, 578, 1.6, '#184a5c', '#e6f8ff', '#242e42')}
    ${pineTree(1096, 574, 0.98, '#286d7d', '#f2fcff', '#2d394f')}
    ${pineTree(230, 544, 1.1, '#1f5e6e', '#f2fcff', '#2d394f')}
    ${pineTree(96, 566, 1.3, '#1a5063', '#e8f9ff', '#263147')}

    ${posterFrameAndStamp(entry, '#151930', '#4cf5b5', '#fff6df')}
  </svg>`;
}

const POSTER_BUILDERS: Record<MountainPosterTheme, (entry: Pick<LevelEntry, 'id' | 'name' | 'altitudeM'>) => string> = {
  sunny: sunnyPoster,
  storm: stormPoster,
  glacier: glacierPoster,
};

/** Render a full-bleed vintage travel-poster SVG for a mountain loading screen. */
export function renderLevelPoster(entry: Pick<LevelEntry, 'id' | 'name' | 'posterTheme' | 'altitudeM'>): string {
  const build = POSTER_BUILDERS[entry.posterTheme] ?? POSTER_BUILDERS.sunny;
  return build(entry);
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

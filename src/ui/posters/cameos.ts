import type { MountainPosterTheme } from '../../sim/level';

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

export function variantDetails(theme: MountainPosterTheme, variant: number): string {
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

/** Hero illustration for the Field Architect welcome screen. */
export function welcomeHeroSvg(): string {
  return `
<svg class="ed-welcome-svg" viewBox="0 0 360 280" role="img" aria-label="A blueprint mountain with Gary climbing toward a sun flag">
  <defs>
    <pattern id="ed-welcome-grid" width="22" height="22" patternUnits="userSpaceOnUse">
      <path d="M22 0H0V22" fill="none" stroke="#bfe3df" stroke-width="1"/>
    </pattern>
    <linearGradient id="ed-welcome-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8fd5f2"/>
      <stop offset="1" stop-color="#e8f8f4"/>
    </linearGradient>
  </defs>
  <rect x="10" y="10" width="340" height="260" rx="20" fill="#fff7e6" stroke="#1e2433" stroke-width="3.5"/>
  <rect x="18" y="18" width="324" height="244" rx="14" fill="url(#ed-welcome-sky)" stroke="#1e2433" stroke-width="2.5"/>
  <rect x="18" y="18" width="324" height="244" rx="14" fill="url(#ed-welcome-grid)" opacity="0.65"/>

  <!-- Sun -->
  <g stroke="#1e2433" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
    <circle cx="292" cy="60" r="23" fill="#ffd36e"/>
    <circle cx="292" cy="60" r="29" fill="none" stroke="#f2b84b" stroke-width="3" stroke-dasharray="6 7"/>
    <path d="M284 55c3-3 6-4 9-3M301 55c-2-2-5-2-7 0" fill="none" stroke-width="2"/>
    <path d="M286 66c4 4 9 4 13 0" fill="none" stroke-width="2.4"/>
  </g>

  <!-- Clouds -->
  <g fill="#fffaf0" stroke="#1e2433" stroke-width="2.2" stroke-linejoin="round">
    <path d="M48 66c-5 0-8-4-7-8s5-7 9-6c2-5 7-8 12-7 4 1 7 4 8 8 4-1 8 2 8 6 0 4-4 7-8 7Z"/>
    <path d="M194 42c-4 0-6-3-5-6 1-4 5-5 8-4 2-4 7-6 11-4 3 1 5 4 5 7 3 0 5 2 5 5 0 3-3 5-6 5Z"/>
  </g>

  <!-- Back mountain -->
  <path d="M28 234 118 104l54 68 34-44 96 106Z" fill="#a9d6cf" stroke="#1e2433" stroke-width="3" stroke-linejoin="round"/>
  <path d="M118 104 103 136l17-10 13 16 12-14" fill="#f3fbf8" stroke="#1e2433" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M72 176c12-10 26-10 40 0M160 152c10-7 20-7 29 0" fill="none" stroke="#6aa6a0" stroke-width="2.2" stroke-dasharray="5 5"/>

  <!-- Front mountain -->
  <path d="M18 234c38-16 60-38 96-56 38-19 66-8 102-30 34-20 62-29 108-22v60c0 8-6 14-14 14H32c-8 0-14-6-14-14Z" fill="#78c26f" stroke="#1e2433" stroke-width="3" stroke-linejoin="round"/>
  <path d="M18 234c40-13 78-11 118-20 40-9 76-26 116-34 28-5 52-6 74-4v38H32c-8 0-14-4-14-14Z" fill="#d9c5a0" stroke="none" opacity="0.4"/>
  <path d="M52 226c38-11 72-12 108-24 38-13 72-25 110-30" fill="none" stroke="#2f6f3d" stroke-width="2.4" stroke-dasharray="7 5"/>

  <!-- Summit flag -->
  <g stroke="#1e2433" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M250 130v-32" fill="none"/>
    <path d="M250 100c14-5 22 4 34-1v19c-12 5-20-4-34 1Z" fill="#e85d75"/>
    <path d="M255 104c3-2 6-2 9 0" fill="none" stroke="#fff2b8"/>
  </g>

  <!-- Pine trees -->
  <g stroke="#1e2433" stroke-width="2.4" stroke-linejoin="round">
    <path d="M70 222v-10" fill="none"/>
    <path d="M70 188 56 208h9l-11 14h32l-11-14h9Z" fill="#3f8a50"/>
    <path d="M308 226v-12" fill="none"/>
    <path d="M308 194l-11 16h7l-9 12h26l-9-12h7Z" fill="#3f8a50"/>
  </g>

  <!-- Tiny bear peeking -->
  <g stroke="#1e2433" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M92 214c-2-12 4-22 14-22 9 0 14 8 13 20Z" fill="#8c5328"/>
    <circle cx="98" cy="193" r="4.5" fill="#8c5328"/>
    <circle cx="114" cy="193" r="4.5" fill="#8c5328"/>
    <path d="M101 202c2-2 4-2 6 0M109 202c1-2 3-2 4 0" fill="none"/>
    <ellipse cx="108" cy="207" rx="6" ry="4" fill="#d6a273"/>
  </g>

  <!-- Gary -->
  <g stroke="#1e2433" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M150 224c0-10 3-17 9-18 5-1 9 5 10 15Z" fill="#4c8fd8"/>
    <circle cx="159" cy="197" r="9" fill="#ffe0bd"/>
    <path d="M150 195c1-8 7-12 13-9 4 2 5 5 5 8-2-3-6-4-9-3-4 1-6 3-9 4Z" fill="#e8512c"/>
    <path d="M161 202c3 0 5-2 5-5" fill="none" stroke="#e8512c" stroke-width="2"/>
    <circle cx="163" cy="197" r="1.4" fill="#1e2433" stroke="none"/>
    <path d="M153 208c4-2 8-2 11 1M152 217c-3 3-5 7-5 10M163 218c3 2 6 4 7 7" fill="none"/>
    <path d="M154 232v8M164 231v9" fill="none" stroke-width="3.2"/>
  </g>

  <!-- Wind swirl and boulder icon chips -->
  <g stroke="#1e2433" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M214 186h30c7 0 9-7 4-10-3-2-7-1-8 2" fill="none" stroke="#2f9e95" stroke-width="3.4"/>
    <path d="M214 186h30c7 0 9-7 4-10-3-2-7-1-8 2" fill="none" stroke="#d7f5ef" stroke-width="1.4"/>
    <circle cx="286" cy="202" r="13" fill="#8f8779"/>
    <path d="M279 198c4-4 10-4 13-1M284 195l-2 7 5 3" fill="none" stroke="#4f463e" stroke-width="1.8"/>
  </g>

  <!-- Blueprint sheet corner -->
  <g transform="rotate(-4 286 240)">
    <rect x="242" y="222" width="88" height="46" rx="7" fill="#fff7e6" stroke="#1e2433" stroke-width="2.8"/>
    <path d="M252 234h40M252 242h56M252 250h32" fill="none" stroke="#8ea4b8" stroke-width="2.2" stroke-linecap="round"/>
    <g transform="rotate(-8 306 250)">
      <rect x="282" y="238" width="48" height="20" rx="5" fill="#ffe5e3" stroke="#be123c" stroke-width="2.2"/>
      <text x="306" y="252" text-anchor="middle" font-family="Lilita, Nunito, system-ui, sans-serif" font-size="10" fill="#be123c">APPROVED?</text>
    </g>
  </g>
</svg>`;
}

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

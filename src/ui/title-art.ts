import { HR_RANKS, type NextRankProgress } from '../sim/progression';

// Small enamel illustrations share the outlines and highlights of the clipboard logo.
function enamel(shapes: string) {
  return `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="currentColor" stroke-width="2.8"
    stroke-linejoin="round" stroke-linecap="round" fill="none">${shapes}</svg>`;
}

export const backpack = enamel(`
  <rect x="18" y="3" width="12" height="13" rx="5"/>
  <rect x="3" y="23" width="42" height="18" rx="5" fill="#e67531"/>
  <rect x="9" y="10" width="30" height="34" rx="7" fill="#f89737"/>
  <rect x="6" y="8" width="36" height="12" rx="5" fill="#56c5b6"/>
  <path d="M11 12h25" stroke="#b3f5d9"/>
  <path d="M15 9v13m18-13v13"/>
  <rect x="14" y="27" width="20" height="13" rx="3" fill="#ffdb67"/>
  <path d="M15 32h18m-5 0v3" stroke-width="2"/>`);

export const gear = enamel(`
  <path fill="#99d5ef" d="M20 3h8l1 6 4 2 5-3 5 6-4 5 1 3 6 2-2 8-6-1-3 4 1 6-7 3-3-5h-5l-3 5-7-4 2-6-3-3-6 1-2-8 6-2 1-4-4-5 6-6 5 4 3-2Z"/>
  <circle cx="24" cy="24" r="9" fill="#fff6df"/>
  <path d="M13 21q2-7 9-8" stroke="#fff"/>`);

export const medal = enamel(`
  <path d="M12 24 6 44l10-4 5 6 5-18m10-4 6 20-10-4-5 6-5-18" fill="#f55942"/>
  <circle cx="24" cy="19" r="17" fill="#ffb52b"/>
  <circle cx="24" cy="19" r="13" stroke="#ffe88c"/>
  <path d="m24 8 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill="#fff5ac" stroke-width="2"/>`);

// The sun is fixed at 87% across, 13% down the title camera's viewport.
export const sunTrail = `<svg aria-hidden="true" viewBox="0 0 240 140" fill="none" stroke="#23395a"
  stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <path stroke-dasharray="6 11" d="M10 130C62 114 118 31 79 39S87 128 223 15"/>
  <path d="m196 19 31-8-12 30-4-16Z" fill="#fff8dc"/>
</svg>`;

/** A wooden halo gives way to enamel, gold wings and finally a jewelled crown. */
export function rankBadge(rank: number) {
  const metal = ['#cb8855', '#edaa70', '#c8e3ed', '#98d6f4', '#ffcb42', '#ffaf37',
    '#9de7ce', '#70c7ff', '#c3a1ff', '#ffdc50'][rank] ?? '#ffdc50';
  return enamel(`
    <path d="M16 25 10 45l9-4 5 5 5-5 9 4-6-20Z" fill="#e95844"/>
    ${rank >= 3 ? '<path d="M18 20 2 12q0 18 16 18m12-10 16-8q0 18-16 18" fill="#fff9db"/>' : ''}
    <circle cx="24" cy="23" r="14" fill="${metal}"/>
    <circle cx="24" cy="23" r="10" stroke="#fff7ca" stroke-width="1.5"/>
    <text x="24" y="29" text-anchor="middle" fill="currentColor" stroke="none" font-size="17" font-weight="900">${rank}</text>
    ${rank >= 6 ? '<path d="m15 11-2-8 7 4 4-6 4 6 7-4-2 8Z" fill="#ffce41"/><path d="m24 5 2 3-2 3-2-3Z" fill="#f44" stroke-width="1"/>' :
      '<ellipse cx="24" cy="5" rx="12" ry="3" fill="#fff7ad"/>'}`);
}

// Campaign promotions are single clears. Show completed ranks too, so a promotion
// advances the meter even when the next assignment starts at zero.
export function rankMeter(rank: number, next: NextRankProgress | null) {
  const max = HR_RANKS.length - 1;
  const value = rank + (next?.fraction ?? 0);
  return `<div class="rank-meter" role="progressbar" aria-label="Career rank"
    aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}">
    <span style="width:${value / max * 100}%"></span></div>`;
}

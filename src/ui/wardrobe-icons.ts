import type { HatIconKind, SkinSwatch } from '../render/gary-skins';

const INK = '#151930';

function wrap(inner: string): string {
  return (
    `<svg class="wardrobe-tile-icon-art" viewBox="0 0 44 44" width="44" height="44" fill="none" ` +
    `xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">` +
    `<g stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${inner}</g></svg>`
  );
}

function star(cx: number, cy: number, outer: number, inner: number, fill: string): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return `<polygon points="${points.join(' ')}" fill="${fill}"/>`;
}

/** Pure inline-SVG sticker icon for a Wardrobe tile, tinted from the skin's live swatch. */
export function renderSkinTileIcon(hatIcon: HatIconKind, swatch: SkinSwatch): string {
  const { hat, shirt, shorts, accent } = swatch;
  switch (hatIcon) {
    case 'beanie':
      return wrap(
        `<circle cx="22" cy="8.6" r="4.2" fill="${shirt}"/>` +
        `<path d="M10 28.5C10 18 15.2 12 22 12s12 6 12 16.5Z" fill="${hat}"/>` +
        `<path d="M12 20.5c6.2-2.4 13.8-2.4 20 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<rect x="8.5" y="26" width="27" height="7.5" rx="3.2" fill="${accent}"/>`,
      );
    case 'bucket':
      return wrap(
        `<ellipse cx="22" cy="31" rx="15.5" ry="5" fill="${hat}"/>` +
        `<path d="M12.5 29.5 15 14.5c4.2-2.4 9.8-2.4 14 0l2.5 15Z" fill="${hat}"/>` +
        `<path d="M13.6 23.5c5.5 2 11.3 2 16.8 0l.7 4.2c-6 2-12.2 2-18.2 0Z" fill="${accent}"/>` +
        `<circle cx="22" cy="11.5" r="2" fill="${shirt}" stroke-width="2"/>`,
      );
    case 'veil':
      return wrap(
        `<path d="M13.5 22.5c-1.3 7.2 1 13 8.5 13s9.8-5.8 8.5-13Z" fill="${shirt}" fill-opacity=".45"/>` +
        `<ellipse cx="22" cy="22" rx="16" ry="4.4" fill="${hat}"/>` +
        `<path d="M13.5 21.5c0-7 4-10.5 8.5-10.5s8.5 3.5 8.5 10.5Z" fill="${hat}"/>` +
        `<path d="M13.8 17.4c5.4-1.6 11-1.6 16.4 0l.2 3.4c-5.6-1.6-11.2-1.6-16.8 0Z" fill="${accent}"/>` +
        `<path d="M14.5 23c-1.2 6.7.8 12 7.5 12s8.7-5.3 7.5-12" fill="none" stroke-width="1.8"/>`,
      );
    case 'goggles':
      return wrap(
        `<path d="M10 27.5C10 18 15 12.5 22 12.5S34 18 34 27.5Z" fill="${hat}"/>` +
        `<path d="M12.5 21c6-2 13-2 19 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<rect x="8.5" y="25.5" width="27" height="7" rx="3" fill="${shorts}"/>` +
        `<rect x="9.5" y="17" width="11.5" height="8.6" rx="3.2" fill="${shorts}"/>` +
        `<rect x="23" y="17" width="11.5" height="8.6" rx="3.2" fill="${shorts}"/>` +
        `<rect x="11.7" y="19.1" width="7.1" height="4.4" rx="1.8" fill="${shirt}" stroke="none"/>` +
        `<rect x="25.2" y="19.1" width="7.1" height="4.4" rx="1.8" fill="${shirt}" stroke="none"/>` +
        `<path d="M21 21.3h2" fill="none"/>`,
      );
    case 'crashHelmet':
      return wrap(
        `<path d="M8.5 28C8.5 15 14 8.5 22 8.5S35.5 15 35.5 28Z" fill="${hat}"/>` +
        `<path d="M22 8.5C29.5 8.5 35.5 15 35.5 28H22Z" fill="${shorts}"/>` +
        `<path d="M15 11.5 22 22v6H8.5C8.5 20 11 14.5 15 11.5Z" fill="${hat}" stroke="none" opacity=".35"/>` +
        `<path d="M8.5 28h27" fill="none"/>` +
        `<rect x="7.5" y="27" width="29" height="4.8" rx="2.4" fill="${shorts}"/>` +
        `<ellipse cx="8" cy="27.5" rx="3.4" ry="5" fill="${shorts}"/>` +
        `<ellipse cx="36" cy="27.5" rx="3.4" ry="5" fill="${shorts}"/>` +
        `<circle cx="22" cy="16.2" r="3.2" fill="${hat}"/>`,
      );
    case 'tinfoil':
      return wrap(
        `<path d="M22 5.5 10.5 32h23Z" fill="${hat}"/>` +
        `<path d="M15.4 20.8 27.5 22.5M13.8 26.8 29 25.2M17.4 15.4l5.4 2.7" fill="none" stroke-width="1.8"/>` +
        `<path d="M9 32c4 2.6 9 2.6 13 0s9-2.6 13 0" fill="none"/>` +
        `<circle cx="22" cy="33.4" r="1.6" fill="${shirt}" stroke="none"/>`,
      );
    case 'wizard':
      return wrap(
        `<ellipse cx="22" cy="31" rx="16" ry="5" fill="${hat}"/>` +
        `<path d="M13.5 29.5 25.5 12.5c3.1-4.2 7.7-2.4 6.5 3.3l-2.8 13.7Z" fill="${hat}"/>` +
        `<path d="M14.7 25.7c5 1.6 9.9 1.6 14.8 0l.7 4.2c-5 1.7-10.2 1.7-15.2 0Z" fill="${accent}"/>` +
        star(24.5, 19.5, 3.8, 1.7, accent),
      );
    case 'cloud':
      return wrap(
        `<ellipse cx="22" cy="9" rx="10.5" ry="3.2" fill="none" stroke="${shirt}" stroke-width="2.8"/>` +
        `<path d="M10 33c-3.4 0-5.8-2.2-5.8-5 0-2.4 1.7-4.2 3.9-4.8C8.9 18.5 12.3 16 16.4 16c3 0 5.4 1.3 7 3.3 1.2-1.6 3.1-2.7 5.3-2.7 3.7 0 6.6 2.8 6.6 6.3v.8c2.1.7 3.5 2.5 3.5 4.7 0 2.8-2.4 4.6-5.8 4.6Z" fill="${hat}"/>` +
        `<path d="M14 27c5-1.7 11-1.7 16 0" fill="none" stroke="${shirt}" stroke-width="2" opacity=".8"/>`,
      );
    case 'hardHat':
      return wrap(
        `<path d="M9 29c0-10.5 5.2-17 13-17s13 6.5 13 17Z" fill="${hat}"/>` +
        `<path d="M19.3 12.5c1.8-.6 3.6-.6 5.4 0V29h-5.4Z" fill="${accent}"/>` +
        `<path d="M7 29h30v4.8H7Z" fill="${hat}"/>` +
        `<path d="M20 31.5h4" fill="none" stroke-width="2"/>`,
      );
    case 'stuntHelmet':
      return wrap(
        `<path d="M8.5 28C8.5 15 14 8.5 22 8.5S35.5 15 35.5 28Z" fill="${hat}"/>` +
        `<path d="M19.4 8.8c1.8-.3 3.4-.3 5.2 0l1.2 19.2h-7.6Z" fill="${shorts}"/>` +
        `<path d="M8.5 28h27" fill="none"/>` +
        `<rect x="7.5" y="27" width="29" height="4.8" rx="2.4" fill="${accent}"/>` +
        `<path d="M11.5 24.3c3.4 1.7 6.8 1.7 10.2 0l.5 3.7h-11.2Z" fill="${shorts}" fill-opacity=".8"/>` +
        star(22, 17.4, 4.1, 1.9, shirt),
      );
    case 'halo':
      return wrap(
        `<ellipse cx="22" cy="8" rx="11.5" ry="3.4" fill="none" stroke="${hat}" stroke-width="3"/>` +
        `<path d="M10 28.5C10 18 15.2 12 22 12s12 6 12 16.5Z" fill="${hat}"/>` +
        `<path d="M12 20.5c6.2-2.4 13.8-2.4 20 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<rect x="8.5" y="26" width="27" height="7.5" rx="3.2" fill="${accent}"/>` +
        `<path d="M5.5 15.5l1.7-2.2M38.5 15.5l-1.7-2.2" fill="none" stroke-width="2"/>`,
      );
  }
}

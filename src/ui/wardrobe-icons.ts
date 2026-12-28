import type { HatIconKind, SkinSwatch } from '../sim/gary-skin-meta';
import type {
  BoulderSkinId,
  CosmeticSwatch,
  EarthSkinId,
  NimbusSkinId,
  PowerFxId,
  ShrineMonumentId,
  TetherSkinId,
  ChronoSkinId,
} from '../sim/citations';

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

/** Headwear geometry in the shared 44×44 tile space, centered at (22, 22). */
export function renderSkinHatParts(hatIcon: HatIconKind, swatch: SkinSwatch): string {
  const { hat, shirt, shorts, accent } = swatch;
  switch (hatIcon) {
    case 'marmot':
      return `<g fill="${hat}"><circle cx="11" cy="14" r="6"/><circle cx="33" cy="14" r="6"/>
        <path d="M7 30Q7 11 22 11T37 30Z"/><ellipse cx="22" cy="28" rx="11" ry="5" fill="#ffe3ae"/>
        <path d="M18 31v5h8v-5m-4 0v5" fill="white"/>
        <g fill="#312332"><circle cx="16" cy="21" r="1.6"/><circle cx="28" cy="21" r="1.6"/><ellipse cx="22" cy="26" rx="3" ry="2"/></g></g>`;
    case 'beanie':
      return (
        `<circle cx="22" cy="8.6" r="4.2" fill="${shirt}"/>` +
        `<path d="M10 28.5C10 18 15.2 12 22 12s12 6 12 16.5Z" fill="${hat}"/>` +
        `<path d="M12 20.5c6.2-2.4 13.8-2.4 20 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<rect x="8.5" y="26" width="27" height="7.5" rx="3.2" fill="${accent}"/>`
      );
    case 'bucket':
      return (
        `<ellipse cx="22" cy="31" rx="15.5" ry="5" fill="${hat}"/>` +
        `<path d="M12.5 29.5 15 14.5c4.2-2.4 9.8-2.4 14 0l2.5 15Z" fill="${hat}"/>` +
        `<path d="M13.6 23.5c5.5 2 11.3 2 16.8 0l.7 4.2c-6 2-12.2 2-18.2 0Z" fill="${accent}"/>` +
        `<circle cx="22" cy="11.5" r="2" fill="${shirt}" stroke-width="2"/>`
      );
    case 'veil':
      return (
        `<path d="M13.5 22.5c-1.3 7.2 1 13 8.5 13s9.8-5.8 8.5-13Z" fill="${shirt}" fill-opacity=".45"/>` +
        `<ellipse cx="22" cy="22" rx="16" ry="4.4" fill="${hat}"/>` +
        `<path d="M13.5 21.5c0-7 4-10.5 8.5-10.5s8.5 3.5 8.5 10.5Z" fill="${hat}"/>` +
        `<path d="M13.8 17.4c5.4-1.6 11-1.6 16.4 0l.2 3.4c-5.6-1.6-11.2-1.6-16.8 0Z" fill="${accent}"/>` +
        `<path d="M14.5 23c-1.2 6.7.8 12 7.5 12s8.7-5.3 7.5-12" fill="none" stroke-width="1.8"/>`
      );
    case 'goggles':
      return (
        `<path d="M10 27.5C10 18 15 12.5 22 12.5S34 18 34 27.5Z" fill="${hat}"/>` +
        `<path d="M12.5 21c6-2 13-2 19 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<rect x="8.5" y="25.5" width="27" height="7" rx="3" fill="${shorts}"/>` +
        `<rect x="9.5" y="17" width="11.5" height="8.6" rx="3.2" fill="${shorts}"/>` +
        `<rect x="23" y="17" width="11.5" height="8.6" rx="3.2" fill="${shorts}"/>` +
        `<rect x="11.7" y="19.1" width="7.1" height="4.4" rx="1.8" fill="${shirt}" stroke="none"/>` +
        `<rect x="25.2" y="19.1" width="7.1" height="4.4" rx="1.8" fill="${shirt}" stroke="none"/>` +
        `<path d="M21 21.3h2" fill="none"/>`
      );
    case 'crashHelmet':
      return (
        `<path d="M8.5 28C8.5 15 14 8.5 22 8.5S35.5 15 35.5 28Z" fill="${hat}"/>` +
        `<path d="M22 8.5C29.5 8.5 35.5 15 35.5 28H22Z" fill="${shorts}"/>` +
        `<path d="M15 11.5 22 22v6H8.5C8.5 20 11 14.5 15 11.5Z" fill="${hat}" stroke="none" opacity=".35"/>` +
        `<path d="M8.5 28h27" fill="none"/>` +
        `<rect x="7.5" y="27" width="29" height="4.8" rx="2.4" fill="${shorts}"/>` +
        `<ellipse cx="8" cy="27.5" rx="3.4" ry="5" fill="${shorts}"/>` +
        `<ellipse cx="36" cy="27.5" rx="3.4" ry="5" fill="${shorts}"/>` +
        `<circle cx="22" cy="16.2" r="3.2" fill="${hat}"/>`
      );
    case 'tinfoil':
      return (
        `<path d="M22 5.5 10.5 32h23Z" fill="${hat}"/>` +
        `<path d="M15.4 20.8 27.5 22.5M13.8 26.8 29 25.2M17.4 15.4l5.4 2.7" fill="none" stroke-width="1.8"/>` +
        `<path d="M9 32c4 2.6 9 2.6 13 0s9-2.6 13 0" fill="none"/>` +
        `<circle cx="22" cy="33.4" r="1.6" fill="${shirt}" stroke="none"/>`
      );
    case 'wizard':
      return (
        `<ellipse cx="22" cy="31" rx="16" ry="5" fill="${hat}"/>` +
        `<path d="M13.5 29.5 25.5 12.5c3.1-4.2 7.7-2.4 6.5 3.3l-2.8 13.7Z" fill="${hat}"/>` +
        `<path d="M14.7 25.7c5 1.6 9.9 1.6 14.8 0l.7 4.2c-5 1.7-10.2 1.7-15.2 0Z" fill="${accent}"/>` +
        star(24.5, 19.5, 3.8, 1.7, accent)
      );
    case 'cloud':
      return (
        `<ellipse cx="22" cy="9" rx="10.5" ry="3.2" fill="none" stroke="${shirt}" stroke-width="2.8"/>` +
        `<path d="M10 33c-3.4 0-5.8-2.2-5.8-5 0-2.4 1.7-4.2 3.9-4.8C8.9 18.5 12.3 16 16.4 16c3 0 5.4 1.3 7 3.3 1.2-1.6 3.1-2.7 5.3-2.7 3.7 0 6.6 2.8 6.6 6.3v.8c2.1.7 3.5 2.5 3.5 4.7 0 2.8-2.4 4.6-5.8 4.6Z" fill="${hat}"/>` +
        `<path d="M14 27c5-1.7 11-1.7 16 0" fill="none" stroke="${shirt}" stroke-width="2" opacity=".8"/>`
      );
    case 'hardHat':
      return (
        `<path d="M9 29c0-10.5 5.2-17 13-17s13 6.5 13 17Z" fill="${hat}"/>` +
        `<path d="M19.3 12.5c1.8-.6 3.6-.6 5.4 0V29h-5.4Z" fill="${accent}"/>` +
        `<path d="M7 29h30v4.8H7Z" fill="${hat}"/>` +
        `<path d="M20 31.5h4" fill="none" stroke-width="2"/>`
      );
    case 'stuntHelmet':
      return (
        `<path d="M8.5 28C8.5 15 14 8.5 22 8.5S35.5 15 35.5 28Z" fill="${hat}"/>` +
        `<path d="M19.4 8.8c1.8-.3 3.4-.3 5.2 0l1.2 19.2h-7.6Z" fill="${shorts}"/>` +
        `<path d="M8.5 28h27" fill="none"/>` +
        `<rect x="7.5" y="27" width="29" height="4.8" rx="2.4" fill="${accent}"/>` +
        `<path d="M11.5 24.3c3.4 1.7 6.8 1.7 10.2 0l.5 3.7h-11.2Z" fill="${shorts}" fill-opacity=".8"/>` +
        star(22, 17.4, 4.1, 1.9, shirt)
      );
    case 'pithHelmet':
      return (
        `<ellipse cx="22" cy="31" rx="16.5" ry="5.2" fill="${hat}"/>` +
        `<path d="M11.5 30C11.5 19 15.6 12.5 22 12.5S32.5 19 32.5 30Z" fill="${hat}"/>` +
        `<path d="M12 23.5c6-2 14-2 20 0l.4 4.1c-6.4-2-14.4-2-20.8 0Z" fill="${accent}"/>` +
        `<path d="M13 28c5.6 1.9 12.4 1.9 18 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<circle cx="22" cy="16.5" r="3.1" fill="#ffd966"/>` +
        `<circle cx="22" cy="16.5" r="1.4" fill="#fff6c2" stroke="none"/>` +
        `<path d="M22 19.5v3.2" fill="none"/>`
      );
    case 'tikiHeadband':
      return (
        `<rect x="8.5" y="25" width="27" height="6.4" rx="3.2" fill="${hat}"/>` +
        `<rect x="14" y="13.5" width="16" height="12.5" rx="2.2" fill="${hat}"/>` +
        `<path d="M15 17h14" fill="none" stroke="${accent}" stroke-width="2.2"/>` +
        `<rect x="16.5" y="19" width="4.1" height="2.8" rx="1" fill="#ffd24a"/>` +
        `<rect x="23.4" y="19" width="4.1" height="2.8" rx="1" fill="#ffd24a"/>` +
        `<path d="M18 23.2h8" fill="none" stroke="${shirt}" stroke-width="2"/>` +
        `<path d="M22 13.5 18.5 5.8 21 10 22 4l1 6 2.5-4.2Z" fill="${accent}"/>` +
        `<circle cx="10" cy="18.5" r="3.4" fill="${shirt}"/>` +
        `<circle cx="10" cy="18.5" r="1.5" fill="#ffd24a" stroke="none"/>`
      );
    case 'desertHood':
      return (
        `<path d="M8 30C7 20 9 12 16 9c4-2 8-2 12 0 7 3 9 11 8 21l-5 4H13Z" fill="${hat}"/>` +
        `<path d="M13.5 13.2c5.4-2.2 11.6-2.2 17 0l-1.2 4.4c-4.7-1.8-9.9-1.8-14.6 0Z" fill="${accent}"/>` +
        `<path d="M11 15.5c4.6-1 9.2-1 13.8 0s8.4 1 11.4-.8" fill="none" stroke="#e8c56d" stroke-width="2.4"/>` +
        `<path d="M14 29c-1.5 3.2-1 5.6 1.5 6.8M30 29c1.5 3.2 1 5.6-1.5 6.8" fill="none" stroke="${accent}" stroke-width="2.2"/>` +
        `<rect x="17.2" y="24.2" width="9.6" height="2.8" rx="1.4" fill="#fff8ea" stroke-width="1.5"/>`
      );
    case 'execCap':
      return (
        `<path d="M9.5 24.5C9.5 14 15 9 22 9s12.5 5 12.5 15.5Z" fill="${hat}"/>` +
        `<rect x="9" y="23.2" width="26" height="4.4" rx="2.2" fill="#cfd9e6"/>` +
        `<path d="M13 27.5h18c4.6 0 7.2 1.2 8.4 3.6-3-1.5-7.8-1.8-13-1.8h-13.4Z" fill="#151b2a"/>` +
        `<rect x="19.5" y="15" width="5" height="4.2" rx="1" fill="${accent}"/>` +
        `<ellipse cx="22" cy="6.2" rx="8.4" ry="2.3" fill="none" stroke="#dfe9f7" stroke-width="2.2"/>`
      );
    case 'halo':
      return (
        `<ellipse cx="22" cy="8" rx="11.5" ry="3.4" fill="none" stroke="${hat}" stroke-width="3"/>` +
        `<path d="M10 28.5C10 18 15.2 12 22 12s12 6 12 16.5Z" fill="${hat}"/>` +
        `<path d="M12 20.5c6.2-2.4 13.8-2.4 20 0" fill="none" stroke="${shirt}" stroke-width="2.2"/>` +
        `<rect x="8.5" y="26" width="27" height="7.5" rx="3.2" fill="${accent}"/>` +
        `<path d="M5.5 15.5l1.7-2.2M38.5 15.5l-1.7-2.2" fill="none" stroke-width="2"/>`
      );
  }
}

/** Pure inline-SVG sticker icon for a Wardrobe tile, tinted from the skin's live swatch. */
export function renderSkinTileIcon(hatIcon: HatIconKind, swatch: SkinSwatch): string {
  return wrap(renderSkinHatParts(hatIcon, swatch));
}

/** Alias for standalone headgear silhouette SVG markup. */
export function renderSkinHatIcon(hatIcon: HatIconKind, swatch: SkinSwatch): string {
  return wrap(renderSkinHatParts(hatIcon, swatch));
}

/** Pure inline-SVG sticker icon for a Divine FX theme tile in the Locker. */
export function renderPowerFxIcon(id: PowerFxId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  switch (id) {
    case 'classic':
      return wrap(
        `<path d="M7 18c5-4 11-4 16 0s10 4 14-1" fill="none" stroke="${primary}" stroke-width="3.6"/>` +
        `<path d="M9 26c5-3.5 11-3.5 15 0s9 3.5 12-1" fill="none" stroke="${secondary}" stroke-width="3.2"/>` +
        star(31, 12, 5.2, 2.3, primary) +
        `<circle cx="13" cy="33" r="3" fill="${accent}"/>`,
      );
    case 'sakura':
      return wrap(
        `<circle cx="22" cy="14" r="5.2" fill="${primary}"/>` +
        `<circle cx="14.5" cy="21" r="5.2" fill="${secondary}"/>` +
        `<circle cx="29.5" cy="21" r="5.2" fill="${primary}"/>` +
        `<circle cx="17.5" cy="29.5" r="5.2" fill="${primary}"/>` +
        `<circle cx="26.5" cy="29.5" r="5.2" fill="${secondary}"/>` +
        `<circle cx="22" cy="22" r="4.2" fill="#ffe169"/>` +
        `<path d="M32 34c2-2 4-2 6 0" fill="none" stroke="${accent}" stroke-width="2.4"/>`,
      );
    case 'aurora':
      return wrap(
        `<path d="M7 30C12 14 20 12 24 22s9 10 13-8" fill="none" stroke="${primary}" stroke-width="4.2"/>` +
        `<path d="M9 34c5-12 11-14 15-6s9 8 13-6" fill="none" stroke="${accent}" stroke-width="2.8"/>` +
        star(14, 12, 4.4, 2, secondary) +
        star(31, 10, 3.4, 1.5, primary),
      );
    case 'volcanic':
      return wrap(
        `<path d="M22 7c5.5 6.5 10.5 11.5 10.5 19A10.5 10.5 0 0 1 11.5 26C11.5 20.5 15 16 17 13c0 3.2 2 4.5 3.5 4.5C20 13.5 20.8 10 22 7Z" fill="${primary}"/>` +
        `<path d="M22 18c3 3.2 5 6 5 9.5a5 5 0 0 1-10 0c0-3.5 2-6.3 5-9.5Z" fill="${accent}"/>` +
        `<rect x="11" y="34" width="22" height="4.5" rx="2.2" fill="${secondary}"/>`,
      );
    case 'inkpop':
      return wrap(
        star(22, 22, 15.5, 8.6, accent) +
        star(22, 22, 9.5, 5.2, secondary) +
        `<circle cx="22" cy="22" r="4.2" fill="${primary}"/>` +
        `<circle cx="9" cy="11" r="2.2" fill="${primary}"/>` +
        `<circle cx="35" cy="33" r="2.2" fill="${secondary}"/>`,
      );
    case 'bureaucracy':
      return wrap(
        `<path d="M6 16c5-5 11-5 16-1s10 4 16-2" fill="none" stroke="${primary}" stroke-width="3.8"/>` +
        `<rect x="12" y="13" width="19" height="23" rx="2" transform="rotate(-8 21 24)" fill="${primary}"/>` +
        `<path d="M16 20h11M16 25h9M16 30h7" fill="none" stroke="${secondary}" stroke-width="2"/>` +
        `<g transform="rotate(-18 31 31)"><rect x="23" y="26" width="15" height="5.2" rx="1.6" fill="${accent}"/>` +
        `<rect x="27.5" y="20.5" width="6" height="6" rx="1.4" fill="${secondary}"/>` +
        `<rect x="28.5" y="31.2" width="4" height="6" rx="1.4" fill="${accent}"/></g>` +
        star(32, 11, 4.6, 2.1, accent),
      );
  }
}

/** Pure inline-SVG sticker icon for a Raise Earth skin tile in the Locker. */
export function renderEarthSkinIcon(id: EarthSkinId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  switch (id) {
    case 'classic':
      return wrap(
        `<path d="M13 36 10.5 21l5.5-7 6.2 3.4L26 10l5.5 8 3 18Z" fill="${primary}"/>` +
        `<path d="M10.5 21c4.2-1.6 8.6-1.6 12.8 0 4-2.1 7.8-2 12.2.2l-.7 4.2H11.2Z" fill="${secondary}"/>` +
        `<path d="M22 20.5 25 28l3.8-7.4-2.2-3.1Z" fill="${accent}" stroke="none"/>`,
      );
    case 'cabinet':
      return wrap(
        `<rect x="11.5" y="9" width="21" height="30" rx="2.4" fill="${primary}"/>` +
        `<rect x="9.5" y="6.8" width="25" height="4.2" rx="1.4" fill="${secondary}"/>` +
        `<rect x="14" y="13" width="16" height="6.2" rx="1" fill="none" stroke-width="1.8"/>` +
        `<rect x="14" y="21.4" width="16" height="6.2" rx="1" fill="none" stroke-width="1.8"/>` +
        `<rect x="14" y="29.8" width="16" height="6.2" rx="1" fill="none" stroke-width="1.8"/>` +
        `<path d="M20 16.1h4M20 24.5h4M20 32.9h4" stroke="${accent}" stroke-width="2.2"/>` +
        `<path d="M25 8.4 29.8 4l3 3.2-4.2 3.4Z" fill="${accent}"/>`,
      );
    case 'pancakes':
      return wrap(
        `<ellipse cx="22" cy="32" rx="13" ry="4.6" fill="${primary}"/>` +
        `<ellipse cx="22" cy="26.4" rx="13" ry="4.6" fill="${primary}"/>` +
        `<ellipse cx="22" cy="20.8" rx="12.2" ry="4.4" fill="${primary}"/>` +
        `<path d="M10.6 19.8c4 4.1 16.2 5.4 22.8 1.3v3.2c-4.4 4.1-18.4 4.1-22.8 0Z" fill="${secondary}"/>` +
        `<rect x="18" y="11.2" width="8" height="6.4" rx="1.2" transform="rotate(-12 22 14.4)" fill="${accent}"/>` +
        `<path d="M13 30.5c3.6 1.8 15 2 18 0" fill="none" stroke="${secondary}" stroke-width="2"/>`,
      );
    case 'totem':
      return wrap(
        `<rect x="14" y="6.5" width="16" height="31.5" rx="2.6" fill="${primary}"/>` +
        `<path d="M11 17.5 7.6 12l5 1.4M33 17.5l3.4-5.5-5 1.4" fill="${primary}"/>` +
        `<circle cx="18.4" cy="14" r="2.2" fill="#fff4d8" stroke-width="1.6"/>` +
        `<circle cx="25.6" cy="14" r="2.2" fill="#fff4d8" stroke-width="1.6"/>` +
        `<path d="M17.3 15.1h2.2M24.5 15.1h2.2" stroke="${secondary}" stroke-width="1.8"/>` +
        `<path d="M18 21.2c2.4 3.2 5.6 3.2 8 0" fill="none"/>` +
        `<path d="M15.2 28.8h13.6l-2 4H17.2Z" fill="${accent}"/>` +
        `<path d="M12 7.8c4.5-3 15.5-3 20 0" fill="none" stroke="${secondary}" stroke-width="2.6"/>`,
      );
    case 'crystal':
      return wrap(
        `<path d="M22 4.5 28.5 13 30 35.5l-8 3-8-3L15.5 13Z" fill="${primary}"/>` +
        `<path d="M22 4.5 23.2 38.5M15.5 13 22 20l6.5-7M13.9 29.5 22 20l8.1 9.5" fill="none" stroke="${secondary}" stroke-width="1.9"/>` +
        `<path d="M11.6 16.2 7.5 11.4l3.2 10.4M32.4 16.2l4.1-4.8-3.2 10.4" fill="${accent}"/>` +
        star(22, 9.2, 3.6, 1.6, accent),
      );
    case 'obelisk':
      return wrap(
        `<rect x="11.2" y="32.4" width="21.6" height="4.4" rx="1.2" fill="${primary}"/>` +
        `<rect x="13.2" y="30.2" width="17.6" height="3.4" rx="1" fill="${primary}"/>` +
        `<path d="M14.6 33 17.7 14.6h8.6L29.4 33Z" fill="${primary}"/>` +
        `<path d="M17.1 20.4h9.8l.5 3.5h-10.8Z" fill="${secondary}"/>` +
        `<path d="M16.1 27.9h11.8l.5 3.5h-12.8Z" fill="${secondary}"/>` +
        `<path d="M19.1 21.3v1.8M21.4 21.1v2.2M23.7 21.3v1.8M18.4 28.8v1.7M20.8 28.7v2M23.2 28.8v1.7M25.4 28.9v1.5" stroke="${accent}" stroke-width="1.6"/>` +
        `<path d="M22 4.2 28.2 11.9 22 13.5 15.8 11.9Z" fill="${accent}"/>` +
        `<path d="M22 4.2v9.3M15.8 11.9l6.2 1.6 6.2-1.6" fill="none" stroke-width="1.8"/>`,
      );
  }
}

/** Pure inline-SVG sticker icon for a Sky Boulder skin tile in the Locker. */
export function renderBoulderSkinIcon(id: BoulderSkinId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  switch (id) {
    case 'classic':
      return wrap(
        `<ellipse cx="22" cy="9.2" rx="11.5" ry="3.4" fill="none" stroke="${secondary}" stroke-width="2.8"/>` +
        `<path d="M11 29.5c-1-8.8 3.4-16 11-16s12 7.2 11 16c-3 4.2-19 4.2-22 0Z" fill="${primary}"/>` +
        `<path d="M14.8 26.4c2.2 2.1 10.2 2.6 14.4 0" fill="none" stroke="${accent}" stroke-width="2.2"/>`,
      );
    case 'cheese':
      return wrap(
        `<circle cx="22" cy="22" r="14" fill="${primary}"/>` +
        `<circle cx="22" cy="22" r="14" fill="none" stroke="${secondary}" stroke-width="3.2"/>` +
        `<circle cx="17" cy="17" r="3.2" fill="${accent}"/>` +
        `<circle cx="27.5" cy="19" r="2.4" fill="${accent}"/>` +
        `<circle cx="20.5" cy="28.2" r="2.8" fill="${accent}"/>` +
        `<circle cx="29" cy="27" r="1.8" fill="${accent}"/>`,
      );
    case 'bowling':
      return wrap(
        `<circle cx="22" cy="22" r="14" fill="${primary}"/>` +
        `<path d="M9 26.5c7.8 4.2 18.2 4 26-2.5" fill="none" stroke="${secondary}" stroke-width="3.4"/>` +
        `<path d="M10 18.5c7.5-3 16.5-3 24 .8" fill="none" stroke="${accent}" stroke-width="2.4"/>` +
        `<circle cx="17" cy="15.4" r="2.3" fill="#0c0818"/>` +
        `<circle cx="23.2" cy="14.2" r="2.1" fill="#0c0818"/>` +
        `<circle cx="20.3" cy="20.2" r="2.3" fill="#0c0818"/>`,
      );
    case 'disco':
      return wrap(
        `<circle cx="22" cy="22" r="13.5" fill="${primary}"/>` +
        `<path d="M22 8.5v27M8.5 22h27M12.5 12.5l19 19M31.5 12.5l-19 19" stroke="${secondary}" stroke-width="1.6"/>` +
        `<rect x="18.2" y="5.6" width="7.6" height="6.2" rx="1" fill="${accent}"/>` +
        `<rect x="9" y="18.4" width="6.2" height="7.2" rx="1" fill="#9ff8ff"/>` +
        `<rect x="28.8" y="18.4" width="6.2" height="7.2" rx="1" fill="${secondary}"/>` +
        `<rect x="18.2" y="31.8" width="7.6" height="6" rx="1" fill="#ffffff"/>` +
        `<circle cx="22" cy="22" r="4.2" fill="${accent}"/>`,
      );
    case 'meteor':
      return wrap(
        `<path d="M22 7.5c7.4-1 12.6 4.4 13.4 10.8 1.1 7-3.5 13.9-10 16-6.6 2-13-2.4-14.6-8.4-1.8-6.4 2.4-14 11.2-18.4Z" fill="${primary}"/>` +
        `<path d="M14.5 15.5c4.2 2.8 9.8 3.6 15.8 1.8M12.2 25.5c5.4 3.2 12.6 3.4 19 .8M18.2 33.2c1.8-7.4 6.8-12.6 14.6-16.4" fill="none" stroke="${secondary}" stroke-width="3"/>` +
        `<circle cx="19" cy="22.5" r="2.2" fill="${accent}" stroke="none"/>` +
        `<circle cx="27.2" cy="27.8" r="1.7" fill="${accent}" stroke="none"/>`,
      );
    case 'fullMoon':
      return wrap(
        `<ellipse cx="22" cy="22" rx="17.5" ry="6.2" transform="rotate(-24 22 22)" fill="none" stroke="${accent}" stroke-width="2"/>` +
        `<circle cx="22" cy="22" r="14" fill="${primary}"/>` +
        `<circle cx="16.5" cy="15.5" r="3.6" fill="${secondary}"/>` +
        `<circle cx="27.5" cy="17.5" r="2.4" fill="${secondary}"/>` +
        `<circle cx="20" cy="27.5" r="3" fill="${secondary}"/>` +
        `<circle cx="29.5" cy="26.4" r="1.8" fill="${secondary}"/>` +
        `<circle cx="14" cy="24.2" r="1.5" fill="${secondary}"/>` +
        `<circle cx="35.5" cy="39" r="1.7" fill="${accent}" stroke="none"/>`,
      );
  }
}

/** Pure inline-SVG sticker icon for a Nimbus Cloud skin tile in the Locker. */
export function renderNimbusSkinIcon(id: NimbusSkinId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  switch (id) {
    case 'classic':
      return wrap(
        `<ellipse cx="22" cy="10" rx="10.5" ry="3.2" fill="none" stroke="${secondary}" stroke-width="2.8"/>` +
        `<path d="M10 31.5c-3.4 0-5.8-2.2-5.8-5 0-2.4 1.7-4.2 3.9-4.8C8.9 17 12.3 14.5 16.4 14.5c3 0 5.4 1.3 7 3.3 1.2-1.6 3.1-2.7 5.3-2.7 3.7 0 6.6 2.8 6.6 6.3v.8c2.1.7 3.5 2.5 3.5 4.7 0 2.8-2.4 4.6-5.8 4.6Z" fill="${primary}"/>` +
        `<path d="M14 27c5-1.7 11-1.7 16 0" fill="none" stroke="${secondary}" stroke-width="2" opacity=".8"/>`,
      );
    case 'trampoline':
      return wrap(
        `<ellipse cx="22" cy="24" rx="15.5" ry="8" fill="${secondary}"/>` +
        `<path d="M11 24c0-2.8 4.9-5 11-5s11 2.2 11 5-4.9 5-11 5-11-2.2-11-5Z" fill="${secondary}" stroke-width="2"/>` +
        `<path d="M22 19v10M14 20.4l16 6.8M30 20.4l-16 6.8" stroke="${primary}" stroke-width="3.4"/>` +
        `<circle cx="22" cy="24" r="3.8" fill="none" stroke="${accent}" stroke-width="2.6"/>` +
        `<path d="M10 31.5v4M34 31.5v4M17 33.5v3.4M27 33.5v3.4" stroke="${accent}" stroke-width="2.4"/>`,
      );
    case 'donut':
      return wrap(
        `<circle cx="22" cy="22" r="14" fill="${primary}"/>` +
        `<path d="M8.8 24.5c1.6-6 8-9.2 15.6-8.4 5 .5 9.4 2.8 11.4 6.2-1.6 4.5-6.4 7.6-12.9 7.6-5.5 0-10.6-2-14.1-5.4Z" fill="${secondary}"/>` +
        `<circle cx="22" cy="22" r="5.4" fill="${primary}" stroke-width="2.6"/>` +
        `<path d="M14 14l2.2 1.4M27.6 12.6l1.6 2M35 21.6l-2.4.6M9.8 18.8l2.2.6" stroke="${accent}" stroke-width="2.4"/>` +
        `<circle cx="18" cy="11.6" r="1.4" fill="#5ef2ff"/><circle cx="30" cy="29.4" r="1.5" fill="#ffe052"/>`,
      );
    case 'jello':
      return wrap(
        `<ellipse cx="22" cy="34" rx="15" ry="4.2" fill="#f2f5f8"/>` +
        `<path d="M10 32.5c0-11 4.2-19.5 12-19.5s12 8.5 12 19.5c-4 2.2-20 2.2-24 0Z" fill="${primary}" fill-opacity=".82"/>` +
        `<path d="M13.2 27c2.8 1.4 5.8 2 8.8 2s6-.6 8.8-2" fill="none" stroke="${secondary}" stroke-width="2.2"/>` +
        `<circle cx="22" cy="11.2" r="3.3" fill="#fffbf0"/>` +
        `<circle cx="22" cy="7.4" r="2.4" fill="#d92626"/>` +
        `<path d="M22.6 5.8 24.8 3" stroke="${accent}" stroke-width="2"/>`,
      );
    case 'ufo':
      return wrap(
        `<path d="M9 21.5c2.4-7 22.6-7 26 0-2.8 4.2-22.6 4.2-26 0Z" fill="${primary}"/>` +
        `<ellipse cx="22" cy="20.2" rx="15" ry="4.4" fill="none" stroke="${secondary}" stroke-width="2.6"/>` +
        `<path d="M15.8 18.5c1-5.2 11.4-5.2 12.4 0Z" fill="${secondary}" fill-opacity=".7"/>` +
        `<circle cx="12.5" cy="21.4" r="1.5" fill="${accent}"/><circle cx="22" cy="23" r="1.5" fill="${accent}"/><circle cx="31.5" cy="21.4" r="1.5" fill="${accent}"/>` +
        `<path d="M16 25.5 11.5 38h21L28 25.5" fill="${secondary}" fill-opacity=".34" stroke-width="2"/>`,
      );
    case 'cushion':
      return wrap(
        `<rect x="11" y="11.5" width="22" height="21" rx="8" fill="${primary}"/>` +
        `<rect x="12.8" y="13.3" width="18.4" height="17.4" rx="6.2" fill="none" stroke="${secondary}" stroke-width="2.2"/>` +
        `<circle cx="22" cy="22" r="4" fill="${accent}" fill-opacity=".55" stroke="none"/>` +
        `<circle cx="22" cy="22" r="2.2" fill="#c9952e" stroke-width="1.5"/>` +
        `<circle cx="9.4" cy="13.4" r="1.6" fill="${secondary}"/>` +
        `<path d="M9.4 15v2.2" fill="none" stroke="${secondary}" stroke-width="1.6"/>` +
        `<path d="M7.9 17.2h3l-.7 4.2h-1.6Z" fill="${secondary}"/>` +
        `<circle cx="34.6" cy="13.4" r="1.6" fill="${secondary}"/>` +
        `<path d="M34.6 15v2.2" fill="none" stroke="${secondary}" stroke-width="1.6"/>` +
        `<path d="M33.1 17.2h3l-.7 4.2h-1.6Z" fill="${secondary}"/>` +
        `<circle cx="9.4" cy="30.6" r="1.6" fill="${secondary}"/>` +
        `<path d="M9.4 32.2v2.2" fill="none" stroke="${secondary}" stroke-width="1.6"/>` +
        `<path d="M7.9 34.4h3l-.7 4.2h-1.6Z" fill="${secondary}"/>` +
        `<circle cx="34.6" cy="30.6" r="1.6" fill="${secondary}"/>` +
        `<path d="M34.6 32.2v2.2" fill="none" stroke="${secondary}" stroke-width="1.6"/>` +
        `<path d="M33.1 34.4h3l-.7 4.2h-1.6Z" fill="${secondary}"/>`,
      );
  }
}

/** Pure inline-SVG sticker icon for a Halo Tether skin tile in the Locker. */
export function renderTetherSkinIcon(id: TetherSkinId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  switch (id) {
    case 'classic':
      return wrap(
        `<ellipse cx="22" cy="13.5" rx="12" ry="4.5" fill="none" stroke="${primary}" stroke-width="3.2"/>` +
        `<ellipse cx="22" cy="12.8" rx="8.6" ry="2.6" fill="none" stroke="${secondary}" stroke-width="1.8"/>` +
        `<path d="M7 31.5c5-3.4 10.6-3.4 14.6 0s8.8 3.4 11.8-1" fill="none" stroke="${accent}" stroke-width="3.4"/>` +
        `<circle cx="21.8" cy="28" r="2.9" fill="${secondary}" stroke="none"/>` +
        star(32.5, 8.5, 3.4, 1.5, primary),
      );
    case 'vine':
      return wrap(
        `<ellipse cx="22" cy="21" rx="13" ry="7.2" fill="none" stroke="${primary}" stroke-width="4"/>` +
        `<path d="M11 19c5 2.2 10 2.2 15 0s8-1.6 9.5-.5" fill="none" stroke="${accent}" stroke-width="2.2"/>` +
        `<path d="M13 26c3.2-3.2 6.8-2.8 9 0M29 15c-2.8-3-6.2-2.8-8.5-.6" fill="none" stroke="${primary}" stroke-width="2.4"/>` +
        `<circle cx="34" cy="27" r="4.6" fill="${secondary}"/>` +
        `<circle cx="34" cy="27" r="1.8" fill="${accent}" stroke="none"/>` +
        `<path d="M8 33c3-1.6 6-1.4 8 0" fill="none" stroke="${primary}" stroke-width="2.4"/>`,
      );
    case 'lasso':
      return wrap(
        `<ellipse cx="21" cy="19" rx="12.5" ry="7.5" fill="none" stroke="${primary}" stroke-width="4.2"/>` +
        `<path d="M10 17c4.5 2.6 10 2.8 16 1.2s6.6-2 7.4-1.4M11 21c4.5 2.8 10.5 3 17 1.2" fill="none" stroke="${secondary}" stroke-width="1.9"/>` +
        `<path d="M30 24c4.2 2.2 5.4 6.2 3.2 10.4" fill="none" stroke="${primary}" stroke-width="3.4"/>` +
        `<circle cx="31.5" cy="24.5" r="4" fill="${accent}"/>` +
        `<circle cx="31.5" cy="24.5" r="1.4" fill="${secondary}" stroke="none"/>`,
      );
    case 'plasma':
      return wrap(
        `<path d="M22 9.2 32 14.8 34 24 29.2 32.4H14.8L10 24l2-9.2Z" fill="${accent}"/>` +
        `<path d="M22 12.2 29.8 16.4 31.2 23.4 27.8 29.6H16.2L12.8 23.4l1.4-7Z" fill="none" stroke="${primary}" stroke-width="2.4"/>` +
        `<path d="M17 17h4v4h-4ZM25 23h4v4h-4ZM25 15h4v3h-4ZM15 25h4v3h-4Z" fill="${secondary}" stroke="none"/>` +
        `<circle cx="22" cy="22" r="2.4" fill="${primary}" stroke="none"/>`,
      );
    case 'candy':
      return wrap(
        `<ellipse cx="22" cy="22" rx="12.5" ry="8.4" fill="none" stroke="${primary}" stroke-width="5"/>` +
        `<path d="M11.5 18.5c3.8-2.4 8.4-2.8 12.8-1.8M12 24c4.4 2.6 9.6 2.8 14.8 1.2M26 14.8c3.2.8 6.2 2.6 7.2 5.6" fill="none" stroke="${accent}" stroke-width="2.6"/>` +
        `<path d="M14 22.8c2.2 2.2 4.4 2 6.2-.2" fill="none" stroke="#fffbf4" stroke-width="2.4"/>` +
        star(32.5, 9.5, 3.4, 1.5, secondary) +
        star(9.5, 31.5, 3, 1.3, secondary) +
        `<circle cx="22" cy="22" r="2" fill="${secondary}" stroke="none"/>`,
      );
    case 'velvetRope':
      return wrap(
        `<rect x="9" y="24" width="26" height="5" rx="2.5" fill="${secondary}"/>` +
        `<rect x="20.2" y="9" width="3.6" height="18" rx="1.8" fill="${secondary}"/>` +
        `<circle cx="22" cy="8.2" r="3.8" fill="${secondary}"/>` +
        `<path d="M12 20c5-6.5 15-6.5 20 0" fill="none" stroke="${primary}" stroke-width="5"/>` +
        `<path d="M12 20c5-3 15-3 20 0" fill="none" stroke="${accent}" stroke-width="1.6"/>` +
        `<circle cx="12" cy="20" r="2.3" fill="${secondary}"/>` +
        `<circle cx="32" cy="20" r="2.3" fill="${secondary}"/>` +
        `<path d="M19.5 14.2v11.6M24.5 14.2v11.6" fill="none" stroke="${secondary}" stroke-width="2"/>`,
      );
  }
}

/** Pure inline-SVG sticker icon for a Shrine Monument tile in the Locker. */
export function renderShrineIcon(id: ShrineMonumentId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  switch (id) {
    case 'classic':
      return wrap(
        `<ellipse cx="22" cy="9.5" rx="9" ry="2.8" fill="none" stroke="${secondary}" stroke-width="2.8"/>` +
        `<rect x="10" y="29" width="24" height="7" rx="3.2" fill="${accent}"/>` +
        `<rect x="13" y="22.5" width="18" height="6.8" rx="3" fill="${primary}"/>` +
        `<rect x="16.5" y="16.5" width="11" height="6.2" rx="2.8" fill="${primary}"/>`,
      );
    case 'campfire':
      return wrap(
        `<path d="M22 10c4.5 5 8 9 8 14.5a8 8 0 0 1-16 0C14 19 17.5 15 22 10Z" fill="${primary}"/>` +
        `<path d="M22 17c2.4 2.8 4 5 4 7.5a4 4 0 0 1-8 0c0-2.5 1.6-4.7 4-7.5Z" fill="${secondary}"/>` +
        `<path d="M10 34 34 29M10 29l24 5" stroke="${accent}" stroke-width="3.4"/>` +
        `<circle cx="32.5" cy="15" r="3" fill="#fffdf6"/>` +
        `<path d="M25 22 31 16.5" stroke="${accent}" stroke-width="2"/>`,
      );
    case 'snowman':
      return wrap(
        `<circle cx="22" cy="30" r="8.5" fill="${primary}"/>` +
        `<circle cx="22" cy="19.5" r="6" fill="${primary}"/>` +
        `<path d="M16 16.5c0-4.5 2.7-7 6-7s6 2.5 6 7Z" fill="${secondary}"/>` +
        `<rect x="15" y="15.5" width="14" height="3.2" rx="1.6" fill="${secondary}"/>` +
        `<path d="M22 20.5h5.2" stroke="${accent}" stroke-width="2.4"/>`,
      );
    case 'watercooler':
      return wrap(
        `<rect x="14.5" y="7" width="15" height="13" rx="4" fill="${primary}"/>` +
        `<rect x="13" y="19.5" width="18" height="17" rx="2.6" fill="${secondary}"/>` +
        `<path d="M18 25h8" stroke="${accent}" stroke-width="2.4"/>` +
        `<circle cx="19" cy="25" r="1.5" fill="#e0473c" stroke="none"/>` +
        `<circle cx="25" cy="25" r="1.5" fill="${accent}" stroke="none"/>` +
        `<rect x="17.5" y="29" width="9" height="4.5" rx="1.2" fill="${accent}" fill-opacity=".28"/>`,
      );
    case 'neonhalo':
      return wrap(
        `<rect x="9" y="10" width="26" height="18" rx="4.5" fill="#1e2240"/>` +
        `<ellipse cx="22" cy="19" rx="9" ry="4" fill="none" stroke="${primary}" stroke-width="2.8"/>` +
        `<ellipse cx="22" cy="19" rx="5.5" ry="2" fill="none" stroke="${secondary}" stroke-width="1.8"/>` +
        `<path d="M22 28v9M15 37h14" stroke="${accent}" stroke-width="2.8"/>`,
      );
    case 'tikiAltar':
      return wrap(
        `<rect x="12" y="34" width="20" height="5.2" rx="2.2" fill="${primary}"/>` +
        `<rect x="15.5" y="15" width="13" height="19" rx="2.4" fill="${primary}"/>` +
        `<path d="M14 20 8 18.5l2 5.5-3 4 5.5-1.2M30 20l6-1.5-2 5.5 3 4-5.5-1.2" fill="${accent}"/>` +
        `<rect x="16.5" y="12.2" width="11" height="4.4" rx="1.8" fill="${secondary}"/>` +
        `<path d="M22 11.5c2.2-3 1.2-6 0-7.5 3.6 1.4 5 5.2 3 8.6Z" fill="${secondary}"/>` +
        `<rect x="18" y="21" width="3.4" height="2.4" rx=".8" fill="${secondary}"/>` +
        `<rect x="22.6" y="21" width="3.4" height="2.4" rx=".8" fill="${secondary}"/>` +
        `<path d="M18.5 27.5h7" fill="none" stroke="${secondary}" stroke-width="2"/>`,
      );
    case 'magmaLamp':
      return wrap(
        `<path d="M12 34.5 10 24h24l-2 10.5Z" fill="${accent}"/>` +
        `<path d="M14 21c-1.8-6.2 2.2-11.8 8-11.8s9.8 5.6 8 11.8Z" fill="${primary}" fill-opacity=".7"/>` +
        `<path d="M17 30c-1.2-3.8 1-6.2 5-6.2s6.2 2.4 5 6.2Z" fill="${secondary}"/>` +
        `<circle cx="22" cy="13.8" r="4.2" fill="${accent}"/>` +
        `<path d="M18 13.8h8" fill="none" stroke="${secondary}" stroke-width="2"/>` +
        `<circle cx="18.5" cy="22" r="2" fill="${secondary}" stroke="none"/>` +
        `<circle cx="26" cy="24.5" r="1.7" fill="#fff8e0" stroke="none"/>`,
      );
    case 'goldengary':
      return wrap(
        `<rect x="11" y="31" width="22" height="6.5" rx="2.2" fill="${accent}"/>` +
        `<circle cx="22" cy="14" r="5" fill="${primary}"/>` +
        `<path d="M15.5 31 17 20h10l1.5 11Z" fill="${primary}"/>` +
        `<path d="M26 21 33 13" stroke="${secondary}" stroke-width="3.2"/>` +
        star(34, 11, 3.6, 1.6, secondary),
      );
    case 'oasis':
      return wrap(
        `<ellipse cx="20" cy="34" rx="14" ry="5" fill="${primary}"/>` +
        `<ellipse cx="20" cy="32.5" rx="10.6" ry="3.4" fill="${secondary}"/>` +
        `<path d="M21 32.5c2-2.6 4-3.8 6-4.2" fill="none" stroke="${secondary}" stroke-width="1.8" opacity=".7"/>` +
        `<path d="M31 12c-2.4 6.5-1.8 14 0 21" fill="none" stroke="#9a6a3c" stroke-width="4.2"/>` +
        `<path d="M31 12c-6-4.4-11-2.8-14 1.2 4.2-1.6 8-1.4 11.2.6M31 12c6.2-3.4 10.8-1 13.4 3-4-1.6-7.8-1-10.6 1M31 12c-2-4.6-5.4-7-9.4-7 2.8 2.6 4.2 5.4 4.6 8.4M31 12c3-4.8 6.8-6.4 10.8-5.4-3.2 2-5.2 4.4-6.4 7.4" fill="${accent}"/>` +
        `<path d="M11 37.5h13l-1.4 3H12.4Z" fill="${secondary}" opacity=".55"/>`,
      );
    case 'approvedStamp':
      return wrap(
        `<rect x="9" y="31" width="26" height="6.5" rx="2" fill="${primary}"/>` +
        `<rect x="12.5" y="17" width="19" height="15" rx="1.8" fill="${secondary}"/>` +
        `<rect x="14.6" y="19" width="14.8" height="11" rx="1" fill="#fff0bf"/>` +
        `<path d="M17 22h6M17 25h9" fill="none" stroke="#2f4570" stroke-width="1.8"/>` +
        `<g transform="rotate(-18 28 10)"><rect x="18" y="6" width="20" height="5.2" rx="1.4" fill="${accent}"/>` +
        `<rect x="24" y="1.8" width="7" height="4.8" rx="1.2" fill="#8a3a2b"/></g>` +
        `<circle cx="25" cy="26.6" r="2.8" fill="none" stroke="${accent}" stroke-width="1.6"/>`,
      );
  }
}

export function renderChronoSkinIcon(id: ChronoSkinId, swatch: CosmeticSwatch): string {
  const { primary, secondary, accent } = swatch;
  const face = `<circle cx="22" cy="21" r="17" fill="${primary}"/>`;
  const hands = '<path d="M22 11v10l7 4" stroke-width="3"/><circle cx="22" cy="21" r="1.7"/>';
  switch (id) {
    case 'classic':
      return wrap(face + `<circle cx="22" cy="21" r="13" stroke="${secondary}"/>` + hands + star(35, 9, 6, 3, accent));
    case 'grandfather':
      return wrap(`<path d="M10 39V9L22 3l12 6v30Z" fill="${primary}"/><path d="M22 23v9" stroke="${secondary}"/>
        <circle cx="22" cy="32" r="4" fill="${secondary}"/><circle cx="22" cy="15" r="11" fill="${accent}"/>
        <path d="M22 9v6l5 3"/>`);
    case 'universe':
      return wrap(face + `<g transform="rotate(-26 22 22)"><circle cx="22" cy="22" r="10" fill="${accent}"/>
        <ellipse cx="22" cy="22" rx="21" ry="5" stroke="${secondary}"/></g>` + star(33, 7, 5, 2, '#fff7ab'));
    case 'bubblegum':
      return wrap(face + `<path d="M10 21q1-9 10-12" stroke="white"/><path d="M34 19q1 8-7 12" stroke="${accent}"/>
        <circle cx="34" cy="33" r="7" fill="${secondary}"/><circle cx="36" cy="9" r="4" fill="${primary}"/>`);
    case 'heaven-hr':
      return wrap(face + `<circle cx="22" cy="21" r="14" fill="${secondary}"/>` + hands +
        `<g transform="rotate(-12 23 31)"><rect x="9" y="26" width="29" height="11" rx="2" fill="${accent}"/>
        <path d="M15 31h17" stroke="white"/></g>`);
    case 'hourglass':
      return wrap(
        `<circle cx="22" cy="22" r="18.5" fill="${primary}" fill-opacity=".26"/>` +
        `<path d="M12 7h20M12 37h20" fill="none" stroke="${primary}" stroke-width="4"/>` +
        `<path d="M14 9v26M30 9v26" fill="none" stroke="${primary}" stroke-width="3.4"/>` +
        `<path d="M14 11c0 6.2 5.2 8.2 8 11-2.8 2.8-8 4.8-8 11h16c0-6.2-5.2-8.2-8-11 2.8-2.8 8-4.8 8-11Z" fill="${secondary}" fill-opacity=".72"/>` +
        `<path d="M16.5 33.5h11c-1.2-2.8-3.6-4.2-5.5-5.5-1.9 1.3-4.3 2.7-5.5 5.5Z" fill="${secondary}"/>` +
        `<path d="M12 7h20" fill="none" stroke="${accent}" stroke-width="2"/>` +
        `<circle cx="22" cy="22" r="2" fill="${accent}"/>` +
        `<circle cx="22" cy="12" r="1.4" fill="${secondary}" stroke="none"/>` +
        `<circle cx="18.5" cy="28" r="1.2" fill="${secondary}" stroke="none"/>`,
      );
  }
}

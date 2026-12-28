import { GARY_SKIN_META, getSkinSwatch } from '../../sim/gary-skin-meta';
import type { LevelEntry, MountainPosterTheme } from '../../sim/level';
import {
  normalizeVariant,
  type GaryLook,
  type LevelPosterOptions,
  type PosterContext,
  type PosterEntry,
} from './parts';
import { glacierPoster, stormPoster, sunnyPoster } from './mountains-early';
import { celestialPoster, desertPoster, volcanoPoster } from './mountains-late';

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

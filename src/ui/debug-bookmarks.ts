// Pure, data-driven debug warp bookmarks derived from any LevelDef (including future mountains).
// No DOM dependencies, so tests can validate bookmarks across every registered level.

import type { LevelDef } from '../sim/level';

export interface DebugBookmark {
  readonly label: string;
  readonly x: number;
  readonly category: 'start' | 'sign' | 'hazard' | 'summit';
}

interface HazardBookmark {
  readonly label: string;
  readonly anchorX: number;
}

/** How far before a set piece a bookmark lands so Gary has a clean sightline. */
const SIGN_LEAD = 140;
const HAZARD_LEAD = 140;
/** A hazard set piece within this distance of an existing bookmark is already covered. */
const COVER_RADIUS = 280;

function hazardBookmarks(level: LevelDef): HazardBookmark[] {
  const out: HazardBookmark[] = [];
  const add = (label: string, anchorX: number) => {
    out.push({ label, anchorX });
  };

  level.ponds.forEach((pond, i) => add(`Pond ${i + 1}`, pond.x1));
  level.bears.forEach((bear, i) => add(`Bear ${i + 1}`, bear.minX));
  (level.goats ?? []).forEach((goat, i) => add(`Goat ${i + 1}`, goat.x));
  (level.beehives ?? []).forEach((hive, i) => add(`Beehive ${i + 1}`, hive.x));
  const chasms = level.chasms;
  chasms.forEach((chasm, i) => add(chasms.length === 1 ? 'Chasm' : `Chasm ${i + 1}`, chasm.x1));
  level.boulderZones.forEach((zone, i) => add(`Boulder Slope ${i + 1}`, zone.fromX));
  (level.snowballZones ?? []).forEach((zone, i) => add(`Snowball Slope ${i + 1}`, zone.fromX));
  (level.snowballPatches ?? []).forEach((patch, i) => add(`Snowball Patch ${i + 1}`, patch.x));
  (level.avalanches ?? []).forEach((av, i) => add(`Avalanche ${i + 1}`, av.triggerX));
  (level.cornices ?? []).forEach((cor, i) => add(`Cornice ${i + 1}`, cor.x1));
  (level.fallingTrees ?? []).forEach((tree, i) => add(`Falling Tree ${i + 1}`, tree.x));
  (level.geysers ?? []).forEach((geyser, i) => add(`Geyser ${i + 1}`, geyser.x));
  (level.chompers ?? []).forEach((chomper, i) => add(`Chomper ${i + 1}`, chomper.x));
  (level.lavaPits ?? []).forEach((pit, i) => add(`Lava Pit ${i + 1}`, pit.x1));
  (level.blowholes ?? []).forEach((bh, i) => add(`Blowhole ${i + 1}`, bh.x));
  (level.lavaVents ?? []).forEach((vent, i) => add(`Lava Vent ${i + 1}`, vent.fromX));
  (level.crumbleBridges ?? []).forEach((bridge, i) => add(`Bridge ${i + 1}`, bridge.x1));
  (level.quicksands ?? []).forEach((pit, i) => add(`Quicksand ${i + 1}`, pit.x1));
  (level.movingPlatforms ?? []).forEach((mp, i) => add(`Elevator ${i + 1}`, Math.min(mp.x1, mp.x2)));
  (level.rotatingSlabs ?? []).forEach((rs, i) => add(`Rotating Slab ${i + 1}`, rs.pivotX));
  (level.sunPendulums ?? []).forEach((pend, i) => add(`Sun Pendulum ${i + 1}`, pend.pivotX));
  (level.solarPrisms ?? []).forEach((prism, i) => add(`Solar Prism ${i + 1}`, prism.x));
  (level.updrafts ?? []).forEach((up, i) => add(`Updraft ${i + 1}`, up.x));
  (level.mushrooms ?? []).forEach((mush, i) => add(`Mushroom ${i + 1}`, mush.x));
  (level.dustDevils ?? []).forEach((devil, i) => add(`Dust Devil ${i + 1}`, devil.minX));
  (level.rubberStamps ?? []).forEach((rs, i) => add(`HR Stamp ${i + 1}`, rs.x));
  (level.soulTubes ?? []).forEach((st, i) => add(`Soul-Tube ${i + 1}`, st.x));
  (level.hallMonitors ?? []).forEach((hm, i) => add(`Hall Monitor ${i + 1}`, hm.minX));
  (level.starlightDomes ?? []).forEach((sd, i) => add(`Zero-G Dome ${i + 1}`, sd.x));
  (level.sunFlares ?? []).forEach((sf, i) => add(`Sun Flare ${i + 1}`, sf.x));
  level.storms.forEach((storm, i) => add(`Storm ${i + 1}`, storm.x));
  return out;
}

export function buildLevelBookmarks(level: LevelDef): DebugBookmark[] {
  const startX = level.start.x;
  const summitWarp = Math.max(startX, level.summitX - 180);
  const bookmarks: DebugBookmark[] = [{ label: 'Base Camp', x: startX, category: 'start' }];

  const inRange = (x: number) => x > startX && x < summitWarp;
  const push = (bookmark: DebugBookmark) => {
    if (!inRange(bookmark.x)) return;
    if (bookmarks.some((b) => b.x === bookmark.x)) return;
    bookmarks.push(bookmark);
  };

  for (const sign of level.signs ?? []) {
    const x = Math.max(startX, sign.x - SIGN_LEAD);
    push({ label: sign.text, x, category: 'sign' });
  }

  const covered = (anchorX: number) =>
    bookmarks.some((b) => Math.abs(b.x - anchorX) <= COVER_RADIUS) ||
    Math.abs(summitWarp - anchorX) <= COVER_RADIUS;

  const hazards = hazardBookmarks(level).sort((a, b) => a.anchorX - b.anchorX);
  for (const hazard of hazards) {
    if (covered(hazard.anchorX)) continue;
    const x = Math.max(startX, hazard.anchorX - HAZARD_LEAD);
    if (!inRange(x)) continue;
    push({ label: hazard.label, x, category: 'hazard' });
  }

  bookmarks.sort((a, b) => a.x - b.x);
  const lastX = bookmarks[bookmarks.length - 1]?.x ?? startX;
  const endX = Math.max(summitWarp, lastX + 1);
  bookmarks.push({ label: 'Summit Approach', x: endX, category: 'summit' });
  return bookmarks;
}

/** Step to the next/previous bookmark from `currentX` (with a small dead zone so returns don't flicker). */
export function stepBookmark(bookmarks: readonly DebugBookmark[], currentX: number, dir: -1 | 1): DebugBookmark {
  if (!bookmarks.length) return { label: 'Base Camp', x: currentX, category: 'start' };
  if (dir === 1) {
    const next = bookmarks.find((b) => b.x > currentX + 80);
    return next ?? bookmarks[bookmarks.length - 1];
  }
  for (let i = bookmarks.length - 1; i >= 0; i--) {
    const bookmark = bookmarks[i];
    if (bookmark.x < currentX - 80) return bookmark;
  }
  return bookmarks[0];
}

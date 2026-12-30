// Pure, data-driven debug warp bookmarks derived from any LevelDef (including future mountains).
// No DOM dependencies, so tests can validate bookmarks across every registered level.

import type { LevelDef, Pt } from '../sim/level';
import { audacity } from '../sim/levels/mt-audacity';
import { blunder } from '../sim/levels/mt-blunder';
import { mirage } from '../sim/levels/mt-mirage';
import { sizzle } from '../sim/levels/mt-sizzle';
import { resort } from '../sim/levels/resort';

export interface DebugBookmark {
  readonly label: string;
  readonly x: number;
  readonly category: 'start' | 'sign' | 'hazard' | 'summit';
}

interface HazardBookmark {
  readonly label: string;
  readonly anchorX: number;
}

type Span = readonly [number, number];

/** How far before a set piece a bookmark lands so Gary has a clean sightline. */
const SIGN_LEAD = 140;
const HAZARD_LEAD = 140;
/** A hazard set piece within this distance of an existing bookmark is already covered. */
const COVER_RADIUS = 280;
/** Minimum clearance outside any lethal span when snapping a bookmark to safe ground. */
const SAFE_PAD = 12;

function terrainYAt(points: readonly Pt[], x: number): number {
  if (points.length === 0) return 0;
  if (x <= points[0].x) return points[0].y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (x <= b.x) {
      const span = b.x - a.x;
      if (span <= 0) return b.y;
      return a.y + ((x - a.x) / span) * (b.y - a.y);
    }
  }
  return points[points.length - 1].y;
}

function mergeSpans(raw: readonly Span[]): Span[] {
  const valid = raw
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [lo, hi] of valid) {
    const last = out[out.length - 1];
    if (last && lo <= last[1]) last[1] = Math.max(last[1], hi);
    else out.push([lo, hi]);
  }
  return out;
}

/** Collect every horizontal zone where teleporting Gary would kill or trap him immediately. */
function forbiddenWarpSpans(level: LevelDef): Span[] {
  const spans: Span[] = [];
  const block = (lo: number, hi: number) => {
    if (hi > lo) spans.push([lo, hi]);
  };

  for (const c of level.chasms) block(c.x1 - 110, c.x2 + 45);
  for (const p of level.ponds) block(p.x1 - 95, p.x2 + 45);
  for (const p of level.lavaPits ?? []) block(p.x1 - 110, p.x2 + 45);
  for (const q of level.quicksands ?? []) block(q.x1 - 95, q.x2 + 45);
  for (const b of level.crumbleBridges ?? []) block(b.x1 - 80, b.x2 + 40);
  for (const b of level.bears) block(b.minX - 95, b.maxX + 65);
  for (const c of level.chompers ?? []) block(c.x - 105, c.x + 80);
  for (const g of level.geysers ?? []) block(g.x - 85, g.x + 65);
  for (const b of level.blowholes ?? []) block(b.x - 85, b.x + 65);
  for (const rs of level.rubberStamps ?? []) block(rs.x - 105, rs.x + 95);
  for (const sf of level.sunFlares ?? []) block(sf.x - 135, sf.x + 95);
  for (const dd of level.dustDevils ?? []) block(dd.minX - 85, dd.maxX + 65);
  for (const hm of level.hallMonitors ?? []) block(hm.minX - 80, hm.maxX + 65);

  for (const pend of level.sunPendulums ?? []) {
    const reach = (pend.armLength + (pend.bobRadius ?? 42)) * Math.sin(pend.maxAngle ?? 0.95) + 75;
    block(pend.pivotX - reach, pend.pivotX + reach);
  }

  // Sweep each Solar Prism's ray cone onto terrain so bookmarks never land inside a sweeping laser beam.
  for (const prism of level.solarPrisms ?? []) {
    const range = prism.range ?? 720;
    let minHit = Infinity;
    let maxHit = -Infinity;
    const samples = 9;
    for (let i = 0; i <= samples; i++) {
      const angle = prism.minAngle + ((prism.maxAngle - prism.minAngle) * i) / samples;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      if (dy <= 0.05) continue;
      // March ray in coarse steps to find ground intersection.
      const step = 20;
      for (let dist = 20; dist <= range; dist += step) {
        const rx = prism.x + dx * dist;
        const ry = prism.y + dy * dist;
        if (ry >= terrainYAt(level.surface, rx) - 56) {
          if (rx < minHit) minHit = rx;
          if (rx > maxHit) maxHit = rx;
          break;
        }
      }
    }
    if (Number.isFinite(minHit) && Number.isFinite(maxHit)) {
      block(minHit - 130, maxHit + 85);
    }
  }

  if (level.blunder) {
    block(blunder.barrel.creek.x1 - 70, blunder.barrel.creek.x2 + 40);
    block(blunder.bridge.x1 - 80, blunder.bridge.x2 + 60);
    block(blunder.flume.startX - 40, blunder.flume.endX + 60);
    block(blunder.lookout.gorgeX1 - 90, blunder.lookout.gorgeX2 + 60);
  }
  if (level.resort) {
    block(resort.lake.x - 75, resort.lake.x + resort.lake.width * resort.lake.count + 40);
    for (const [a, b] of resort.gaps) block(a - 110, b + 35);
  }
  if (level.sizzle) {
    block(sizzle.craterCork.throatX1 - 90, sizzle.craterCork.throatX2 + 60);
  }
  if (level.mirage) {
    block(mirage.obelisk.bridgeX1 - 75, mirage.obelisk.bridgeX2 + 35);
    block(mirage.hourglass.spoutX - 95, mirage.hourglass.spoutX + 85);
    for (const m of mirage.mirrors) {
      const endX = m.x + Math.cos(m.restReflectAngle) * m.restReflectRange;
      block(Math.min(m.x, endX) - 110, Math.max(m.x, endX) + 70);
    }
  }
  if (level.audacity) {
    block(audacity.pearlyGates.x - 105, audacity.pearlyGates.x + 95);
    for (const v of audacity.voids) block(v.x1 - 110, v.x2 + 55);
    block(3840, 4140);
    block(4640, 5140);
    block(5560, 5840);
  }

  return mergeSpans(spans);
}

function containingSpan(x: number, spans: readonly Span[]): Span | undefined {
  for (const span of spans) {
    if (x >= span[0] && x <= span[1]) return span;
  }
  return undefined;
}

/** Snap a proposed bookmark x outside all forbidden spans while staying within [minX, maxX]. */
function snapSafeX(
  targetX: number,
  spans: readonly Span[],
  minX: number,
  maxX: number,
  preferRightMax?: number,
): number {
  const clamped = Math.max(minX, Math.min(maxX, targetX));
  const hit = containingSpan(clamped, spans);
  if (!hit) return clamped;

  if (preferRightMax !== undefined) {
    const right = hit[1] + SAFE_PAD;
    if (right <= Math.min(maxX, preferRightMax) && !containingSpan(right, spans)) {
      return right;
    }
  }

  // Default: pull back uphill (left) so Gary lands safely before the hazard with a clean sightline.
  let left = hit[0] - SAFE_PAD;
  while (left >= minX) {
    const blocker = containingSpan(left, spans);
    if (!blocker) return left;
    left = blocker[0] - SAFE_PAD;
  }

  let right = hit[1] + SAFE_PAD;
  while (right <= maxX) {
    const blocker = containingSpan(right, spans);
    if (!blocker) return right;
    right = blocker[1] + SAFE_PAD;
  }

  return clamped;
}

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
  const spans = forbiddenWarpSpans(level);
  const summitLimit = Math.max(startX, level.summitX - 50);
  const rawSummit = Math.max(startX, level.summitX - 180);
  // If summitX - 180 lands in a final crevasse/void, prefer the safe summit porch if roomy, else right before the gap.
  const summitWarp = snapSafeX(rawSummit, spans, startX, summitLimit, summitLimit);
  const bookmarks: DebugBookmark[] = [{ label: 'Base Camp', x: startX, category: 'start' }];

  const inRange = (x: number) => x > startX && x < summitWarp;
  const push = (bookmark: DebugBookmark) => {
    if (!inRange(bookmark.x)) return;
    let x = bookmark.x;
    if (bookmarks.some((b) => b.x === x)) {
      // Keep every sign bookmark by nudging slightly onto adjacent safe ground if needed.
      if (bookmark.category !== 'sign') return;
      const nudged = [x - 16, x + 16, x - 32, x + 32].find(
        (cand) => inRange(cand) && !containingSpan(cand, spans) && !bookmarks.some((b) => b.x === cand),
      );
      if (nudged === undefined) return;
      x = nudged;
    }
    bookmarks.push({ ...bookmark, x });
  };

  for (const sign of level.signs ?? []) {
    const rawX = Math.max(startX, sign.x - SIGN_LEAD);
    // If subtracting SIGN_LEAD backed into a prior chasm/bear, land just after it before the sign when safe.
    const x = snapSafeX(rawX, spans, startX + 1, summitWarp - 1, sign.x + 25);
    push({ label: sign.text, x, category: 'sign' });
  }

  const covered = (anchorX: number) =>
    bookmarks.some((b) => Math.abs(b.x - anchorX) <= COVER_RADIUS) ||
    Math.abs(summitWarp - anchorX) <= COVER_RADIUS;

  const hazards = hazardBookmarks(level).sort((a, b) => a.anchorX - b.anchorX);
  for (const hazard of hazards) {
    if (covered(hazard.anchorX)) continue;
    const rawX = Math.max(startX, hazard.anchorX - HAZARD_LEAD);
    const x = snapSafeX(rawX, spans, startX + 1, summitWarp - 1);
    if (!inRange(x)) continue;
    if (bookmarks.some((b) => Math.abs(b.x - x) < 70)) continue;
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

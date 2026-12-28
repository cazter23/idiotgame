import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  getTriggerPadTargets,
  sampleSurfaceY,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../sim/custom-level';
import type { Pt } from '../sim/level';
import {
  ITEM_EDITOR_CAPABILITIES,
  getEditorItemAnchor,
  getEditorItemSpan,
} from './item-geometry';
import { SURFACE_Y_MAX, SURFACE_Y_MIN, clamp } from './utils';
import { writeTriggerPadTargets } from './trigger-links';

export { clamp };

export type IdGenerator = (kind: CustomItemKind) => string;

/** Deterministic unique item-id generator for bulk/editor operations. */
export function makeIdGenerator(doc: CustomLevelDoc): IdGenerator {
  const used = new Set(doc.items.map((it) => it.id));
  let seq = doc.items.length + 1;
  return (kind) => {
    let id = `${kind}_${seq++}`;
    while (used.has(id)) id = `${kind}_${seq++}`;
    used.add(id);
    return id;
  };
}

export interface CloneItemsOptions {
  dx?: number;
  dy?: number;
  /** Keep a triggerPad targetId that points outside the cloned group. */
  keepExternalTargets?: boolean;
  /** When true, target ids are remapped only inside the group. */
  clampToCourse?: boolean;
  summitX?: number;
  surface?: readonly Pt[];
}

/**
 * Deep-clone a group of items with fresh unique IDs. Internal triggerPad -> target
 * links are remapped to the cloned copies so copied encounters stay wired together.
 */
export function cloneItemGroup(
  sourceItems: readonly CustomItem[],
  nextId: IdGenerator,
  opts: CloneItemsOptions = {},
): CustomItem[] {
  const idMap = new Map<string, string>();
  for (const item of sourceItems) idMap.set(item.id, nextId(item.kind));
  const dx = opts.dx ?? 0;
  const dy = opts.dy ?? 0;

  return sourceItems.map((src) => {
    const copy = { ...src, id: idMap.get(src.id)! } as CustomItem;
    delete copy.locked;
    let x = Math.round(src.x + dx);
    if (opts.summitX !== undefined) x = Math.max(0, Math.min(opts.summitX, x));
    copy.x = x;

    if (copy.kind === 'triggerPad') {
      const mapped: string[] = [];
      for (const targetId of getTriggerPadTargets(copy)) {
        const remapped = idMap.get(targetId);
        if (remapped) mapped.push(remapped);
        else if (opts.keepExternalTargets) mapped.push(targetId);
      }
      writeTriggerPadTargets(copy, mapped);
    }

    if (dy !== 0 && opts.surface) {
      const anchor = getEditorItemAnchor(src, opts.surface);
      const targetY = anchor.y + dy;
      if (canAdjustItemY(copy)) {
        applyItemAnchorY(copy, opts.surface, targetY, null);
      }
    }
    return copy;
  });
}

export function isItemYAdjustable(item: CustomItem): boolean {
  return ITEM_EDITOR_CAPABILITIES[item.kind].yAdjustable;
}

export const canAdjustItemY = isItemYAdjustable;

/** Set a single item's world Y anchor while respecting its terrain-relative offset rules. */
export function applyItemAnchorY(
  item: CustomItem,
  surface: readonly Pt[],
  targetAnchorY: number,
  snapStep: number | null,
): void {
  const gy = sampleSurfaceY(surface, item.x);
  const snapVal = (v: number) => (snapStep && snapStep > 0 ? Math.round(v / snapStep) * snapStep : Math.round(v));
  const B = CUSTOM_ITEM_BOUNDS;
  switch (item.kind) {
    case 'platform':
    case 'movingPlatform':
    case 'rotatingSlab':
      item.yOffset = clamp(snapVal(targetAnchorY - gy), item.kind === 'rotatingSlab' ? B.rotatingSlabYOffset.min : B.platformYOffset.min, -20);
      break;
    case 'crumbleBridge':
    case 'cornice': {
      const raw = snapVal(targetAnchorY - gy);
      item.yOffset = Math.abs(raw) <= 14 ? 0 : clamp(raw, B.crumbleBridgeYOffset.min, B.crumbleBridgeYOffset.max);
      break;
    }
    case 'beehive':
      item.height = clamp(snapVal(gy - targetAnchorY), B.beehiveHeight.min, B.beehiveHeight.max);
      break;
    case 'sunPendulum':
      item.yOffset = clamp(snapVal(targetAnchorY - gy), B.sunPendulumYOffset.min, B.sunPendulumYOffset.max);
      break;
    case 'solarPrism':
      item.yOffset = clamp(snapVal(targetAnchorY - gy), B.solarPrismYOffset.min, B.solarPrismYOffset.max);
      break;
    case 'starlightDome':
      item.yOffset = clamp(snapVal(targetAnchorY - gy), B.starlightDomeYOffset.min, B.starlightDomeYOffset.max);
      break;
    case 'gravityZone': {
      const h = item.height ?? B.gravityZoneHeight.default;
      item.yOffset = clamp(snapVal(targetAnchorY - gy + h * 0.5), B.gravityZoneYOffset.min, B.gravityZoneYOffset.max);
      break;
    }
    case 'hallMonitor':
      item.yOffset = clamp(snapVal(targetAnchorY - gy), B.hallMonitorYOffset.min, B.hallMonitorYOffset.max);
      break;
    case 'rubberStamp':
      item.hoverHeight = clamp(snapVal(gy - targetAnchorY), B.rubberStampHoverHeight.min, B.rubberStampHoverHeight.max);
      break;
    case 'bear':
    case 'goat':
    case 'chomper':
    case 'geyser':
    case 'mushroom':
    case 'prop':
    case 'checkpoint':
    case 'triggerPad':
    case 'quipTrigger': {
      const lift = getEditorItemAnchor(item, surface).y - gy - (item.yOffset ?? 0);
      const nextOffset = clamp(snapVal(targetAnchorY - gy - lift), B.groundItemYOffset.min, B.groundItemYOffset.max);
      if (nextOffset === 0) delete item.yOffset;
      else item.yOffset = nextOffset;
      break;
    }
    default:
      break;
  }
}

/** Move an item to a world X (and optional world anchor Y) with optional grid snapping. */
export function moveItemTo(
  doc: CustomLevelDoc,
  item: CustomItem,
  targetX: number,
  targetAnchorY: number | null,
  snapStep: number | null,
): void {
  const snapVal = (v: number) => (snapStep && snapStep > 0 ? Math.round(v / snapStep) * snapStep : Math.round(v));
  item.x = clamp(snapVal(targetX), 0, doc.summitX);
  if (targetAnchorY !== null && canAdjustItemY(item)) {
    applyItemAnchorY(item, doc.surface, targetAnchorY, snapStep);
  }
}

// ── ALIGNMENT & DISTRIBUTION ────────────────────────────────────────────────

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'middleY' | 'bottom';

export function alignItems(doc: CustomLevelDoc, ids: readonly string[], mode: AlignMode, snapStep: number | null): void {
  const items = doc.items.filter((it) => ids.includes(it.id) && !it.locked);
  if (items.length < 2) return;
  if (mode === 'left' || mode === 'centerX' || mode === 'right') {
    const spans = items.map((it) => ({ item: it, span: getEditorItemSpan(it) }));
    const target =
      mode === 'left'
        ? Math.min(...spans.map((s) => s.span.x1))
        : mode === 'right'
          ? Math.max(...spans.map((s) => s.span.x2))
          : (Math.min(...spans.map((s) => s.span.x1)) + Math.max(...spans.map((s) => s.span.x2))) / 2;
    for (const { item, span } of spans) {
      let x: number;
      if (mode === 'left') x = item.x + (target - span.x1);
      else if (mode === 'right') x = item.x - (span.x2 - target);
      else x = item.x + (target - (span.x1 + span.x2) / 2);
      moveItemTo(doc, item, x, null, snapStep);
    }
    return;
  }
  const adjustable = items.filter((it) => canAdjustItemY(it));
  if (adjustable.length < 2) return;
  const anchors = adjustable.map((it) => ({ item: it, y: getEditorItemAnchor(it, doc.surface).y }));
  const target =
    mode === 'top'
      ? Math.min(...anchors.map((a) => a.y))
      : mode === 'bottom'
        ? Math.max(...anchors.map((a) => a.y))
        : (Math.min(...anchors.map((a) => a.y)) + Math.max(...anchors.map((a) => a.y))) / 2;
  for (const { item } of anchors) {
    applyItemAnchorY(item, doc.surface, target, snapStep);
  }
}

export function distributeItems(doc: CustomLevelDoc, ids: readonly string[], axis: 'x' | 'y'): void {
  const items = doc.items.filter((it) => ids.includes(it.id) && !it.locked);
  if (axis === 'x') {
    if (items.length < 3) return;
    const sorted = [...items].sort((a, b) => {
      const sa = getEditorItemSpan(a);
      const sb = getEditorItemSpan(b);
      return (sa.x1 + sa.x2) / 2 - (sb.x1 + sb.x2) / 2;
    });
    const firstC = (() => {
      const s = getEditorItemSpan(sorted[0]);
      return (s.x1 + s.x2) / 2;
    })();
    const lastC = (() => {
      const s = getEditorItemSpan(sorted[sorted.length - 1]);
      return (s.x1 + s.x2) / 2;
    })();
    const gap = (lastC - firstC) / (sorted.length - 1);
    for (let i = 1; i < sorted.length - 1; i++) {
      const item = sorted[i];
      const s = getEditorItemSpan(item);
      const curC = (s.x1 + s.x2) / 2;
      moveItemTo(doc, item, item.x + (firstC + gap * i - curC), null, null);
    }
    return;
  }
  const adjustable = items.filter((it) => canAdjustItemY(it));
  if (adjustable.length < 3) return;
  const sorted = [...adjustable].sort(
    (a, b) => getEditorItemAnchor(a, doc.surface).y - getEditorItemAnchor(b, doc.surface).y,
  );
  const firstY = getEditorItemAnchor(sorted[0], doc.surface).y;
  const lastY = getEditorItemAnchor(sorted[sorted.length - 1], doc.surface).y;
  const gap = (lastY - firstY) / (sorted.length - 1);
  for (let i = 1; i < sorted.length - 1; i++) {
    const item = sorted[i];
    moveItemTo(doc, item, item.x, firstY + gap * i, null);
  }
}

export function nudgeItems(
  doc: CustomLevelDoc,
  ids: readonly string[],
  dx: number,
  dy: number,
  snapStep: number | null,
): void {
  const items = doc.items.filter((it) => ids.includes(it.id) && !it.locked);
  for (const item of items) {
    const anchor = getEditorItemAnchor(item, doc.surface);
    const nx = item.x + dx;
    const ny = canAdjustItemY(item) && dy !== 0 ? anchor.y + dy : null;
    moveItemTo(doc, item, nx, ny, snapStep);
  }
}

// ── TERRAIN NODE BULK OPERATIONS ────────────────────────────────────────────

export function nudgeNodes(doc: CustomLevelDoc, indices: readonly number[], dx: number, dy: number): void {
  const set = new Set(indices.filter((i) => i >= 0 && i < doc.surface.length));
  if (set.size === 0) return;
  const sorted = [...set].sort((a, b) => a - b);
  // Clamp shared X delta so selected nodes never cross unselected neighbours or pass each other.
  let minDx = -Infinity;
  let maxDx = Infinity;
  for (const idx of sorted) {
    const pt = doc.surface[idx];
    if (!pt) continue;
    if (idx === 0) {
      // Base Camp anchor X stays fixed.
      minDx = Math.max(minDx, 0);
      maxDx = Math.min(maxDx, 0);
      continue;
    }
    const prev = doc.surface[idx - 1];
    const next = doc.surface[idx + 1];
    if (prev && !set.has(idx - 1)) minDx = Math.max(minDx, prev.x + 25 - pt.x);
    if (next && !set.has(idx + 1)) maxDx = Math.min(maxDx, next.x - 25 - pt.x);
  }
  for (let i = 1; i < sorted.length; i++) {
    const a = doc.surface[sorted[i - 1]];
    const b = doc.surface[sorted[i]];
    if (!a || !b) continue;
    const slack = b.x - a.x - 25;
    if (slack < 0) {
      minDx = Math.max(minDx, -slack / 2);
      maxDx = Math.min(maxDx, -slack / 2);
    }
  }
  const clampedDx = minDx <= maxDx ? clamp(dx, minDx, maxDx) : 0;
  for (const idx of sorted) {
    const pt = doc.surface[idx];
    if (!pt) continue;
    if (idx !== 0) pt.x = Math.round(clamp(pt.x + clampedDx, -320, doc.summitX + 480));
    pt.y = Math.round(clamp(pt.y + dy, SURFACE_Y_MIN, SURFACE_Y_MAX));
  }
  // Keep sorted ordering intact in case duplicate X values were clamped together.
  doc.surface.sort((a, b) => a.x - b.x);
}

export function deleteInteriorNodes(doc: CustomLevelDoc, indices: readonly number[]): { deleted: number; skipped: number } {
  const valid = [...new Set(indices)]
    .filter((i) => i > 0 && i < doc.surface.length - 1)
    .sort((a, b) => b - a);
  const removable = Math.min(valid.length, Math.max(0, doc.surface.length - CUSTOM_LIMITS.minNodes));
  let deleted = 0;
  for (let k = 0; k < removable; k++) {
    if (valid[k] === undefined) break;
    doc.surface.splice(valid[k], 1);
    deleted++;
  }
  return { deleted, skipped: new Set(indices).size - deleted };
}

// ── REPEAT PLACEMENT ────────────────────────────────────────────────────────

export interface RepeatPlanPoint {
  x: number;
  y: number;
}

/** Compute evenly spaced world positions along a drag line (including both ends). */
export function computeRepeatPositions(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  spacing: number,
  maxCount: number,
): RepeatPlanPoint[] {
  const step = Math.max(1, spacing);
  const cap = Math.max(1, Math.floor(maxCount));
  const dist = Math.hypot(endX - startX, endY - startY);
  const count = Math.min(cap, Math.floor(dist / step) + 1);
  if (count <= 0) return [];
  if (dist < 1e-3 || count === 1) return [{ x: startX, y: startY }];
  const ux = (endX - startX) / dist;
  const uy = (endY - startY) / dist;
  const out: RepeatPlanPoint[] = [];
  for (let i = 0; i < count; i++) {
    const d = Math.min(dist, i * step);
    out.push({ x: startX + ux * d, y: startY + uy * d });
  }
  return out;
}

/** Build preview/placement items for repeat placement along a drag line. */
export function buildRepeatItems(
  doc: CustomLevelDoc,
  kind: CustomItemKind,
  create: (id: string, x: number, yOffset?: number) => CustomItem,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  spacing: number,
  maxCount: number,
  nextId: (kind: CustomItemKind) => string,
): { items: CustomItem[]; skipped: number } {
  const points = computeRepeatPositions(startX, startY, endX, endY, spacing, maxCount);
  const items: CustomItem[] = [];
  let skipped = 0;
  for (const pt of points) {
    const x = Math.round(pt.x);
    if (x < 40 || x > doc.summitX - 40) {
      skipped++;
      continue;
    }
    if (doc.items.length + items.length >= CUSTOM_LIMITS.maxItems) {
      skipped++;
      continue;
    }
    const gy = sampleSurfaceY(doc.surface, x);
    const yOff = Math.round(clamp(pt.y - gy, -360, 120));
    const item = create(nextId(kind), x, yOff);
    items.push(item);
  }
  return { items, skipped };
}

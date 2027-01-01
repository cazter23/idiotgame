import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  getTriggerPadTargets,
  sampleSurfaceY,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../sim/custom-level';
import { GROUND_Y_OFFSET_KIND_SET } from '../sim/custom-registry';
import type { Pt } from '../sim/level';
import {
  CUTOUT_SET,
  ITEM_EDITOR_CAPABILITIES,
  PHASE_STAGGER_KINDS,
  getEditorItemAnchor,
  getEditorItemSpan,
} from './item-geometry';
import type { RepeatAlign, RepeatMode } from './settings';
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
    default: {
      if (!GROUND_Y_OFFSET_KIND_SET.has(item.kind)) break;
      const groundItem = item as unknown as { yOffset?: number };
      const lift = getEditorItemAnchor(item, surface).y - gy - (groundItem.yOffset ?? 0);
      const nextOffset = clamp(snapVal(targetAnchorY - gy - lift), B.groundItemYOffset.min, B.groundItemYOffset.max);
      if (nextOffset === 0) delete groundItem.yOffset;
      else groundItem.yOffset = nextOffset;
      break;
    }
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
  const clampedDx = dx === 0 ? 0 : minDx <= maxDx ? clamp(dx, minDx, maxDx) : 0;
  for (const idx of sorted) {
    const pt = doc.surface[idx];
    if (!pt) continue;
    if (idx !== 0 && clampedDx !== 0) pt.x = Math.round(clamp(pt.x + clampedDx, -320, doc.summitX + 480));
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

export interface RepeatBuildOptions {
  mode: RepeatMode;
  spacing: number;
  count: number;
  align: RepeatAlign;
  phaseStaggerMs?: number;
  /** Optional tuned source item to clone instead of spawning raw catalog defaults. */
  template?: CustomItem | null;
}

const PHASE_DEFAULT_PERIOD_MS: Partial<Record<CustomItemKind, number>> = {
  geyser: CUSTOM_ITEM_BOUNDS.geyserPeriodMs.default,
  blowhole: CUSTOM_ITEM_BOUNDS.blowholePeriodMs.default,
  sunPendulum: CUSTOM_ITEM_BOUNDS.sunPendulumPeriodMs.default,
  solarPrism: CUSTOM_ITEM_BOUNDS.solarPrismPeriodMs.default,
  sunFlare: CUSTOM_ITEM_BOUNDS.sunFlarePeriodMs.default,
  rubberStamp: CUSTOM_ITEM_BOUNDS.rubberStampPeriodMs.default,
};

/** Compute repeat world positions along a drag span for either fixed-gap or fit-count mode. */
export function computeRepeatPositions(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  opts: {
    mode: RepeatMode;
    spacing: number;
    count: number;
    align: RepeatAlign;
    maxCount?: number;
  },
): RepeatPlanPoint[] {
  const cap = Math.max(1, Math.floor(opts.maxCount ?? CUSTOM_LIMITS.maxItems));
  const dx = endX - startX;
  const dy = endY - startY;
  const dist = opts.align === 'ground' ? Math.abs(dx) : Math.hypot(dx, dy);

  if (dist < 4) return [{ x: startX, y: startY }];

  if (opts.mode === 'count') {
    const n = clamp(Math.round(opts.count), 1, cap);
    if (n <= 1) return [{ x: startX, y: startY }];
    const out: RepeatPlanPoint[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      out.push({ x: startX + dx * t, y: startY + dy * t });
    }
    return out;
  }

  const step = Math.max(1, opts.spacing);
  const count = Math.min(cap, Math.floor(dist / step) + 1);
  if (count <= 1) return [{ x: startX, y: startY }];
  const out: RepeatPlanPoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = Math.min(1, (i * step) / dist);
    out.push({ x: startX + dx * t, y: startY + dy * t });
  }
  return out;
}

function cloneRepeatTemplate(template: CustomItem, id: string, x: number): CustomItem {
  const copy =
    template.kind === 'triggerPad' && template.targetIds
      ? ({ ...template, id, targetIds: [...template.targetIds] } as CustomItem)
      : ({ ...template, id } as CustomItem);
  delete copy.locked;
  copy.x = x;
  return copy;
}

/** Build preview/placement items for repeat placement along a drag line or mountain contour. */
export function buildRepeatItems(
  doc: CustomLevelDoc,
  kind: CustomItemKind,
  create: (id: string, x: number, yOffset?: number) => CustomItem,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  opts: RepeatBuildOptions,
  nextId: (kind: CustomItemKind) => string,
): { items: CustomItem[]; skipped: number } {
  const room = Math.max(0, CUSTOM_LIMITS.maxItems - doc.items.length);
  const maxPlan = Math.max(1, CUSTOM_LIMITS.maxItems);
  const points = computeRepeatPositions(startX, startY, endX, endY, {
    mode: opts.mode,
    spacing: opts.spacing,
    count: opts.count,
    align: opts.align,
    maxCount: maxPlan,
  });

  const template = opts.template && opts.template.kind === kind ? opts.template : null;
  const isCutoutKind = CUTOUT_SET.has(kind);
  const isGroundOffsetKind = GROUND_Y_OFFSET_KIND_SET.has(kind);
  const startGroundY = sampleSurfaceY(doc.surface, startX);
  const contourYOff = Math.round(clamp(startY - startGroundY, -560, 120));
  const staggerMs = Math.max(0, Math.round(opts.phaseStaggerMs ?? 0));
  const supportsPhase = staggerMs > 0 && PHASE_STAGGER_KINDS.has(kind);

  const existingCutouts = isCutoutKind
    ? doc.items.filter((it) => CUTOUT_SET.has(it.kind)).map((it) => getEditorItemSpan(it))
    : [];
  const placedCutouts: { x1: number; x2: number }[] = [];

  const items: CustomItem[] = [];
  let skipped = 0;

  for (const pt of points) {
    const x = Math.round(pt.x);
    if (x < 40 || x > doc.summitX - 40) {
      skipped++;
      continue;
    }
    if (items.length >= room) {
      skipped++;
      continue;
    }

    const id = nextId(kind);
    let item: CustomItem;

    if (template) {
      item = cloneRepeatTemplate(template, id, x);
      if (opts.align === 'line' && isItemYAdjustable(item)) {
        applyItemAnchorY(item, doc.surface, pt.y, null);
      }
    } else if (opts.align === 'ground') {
      // Ground-anchored items sit flush on the terrain; aerial items follow the slope at constant clearance.
      item = create(id, x, isGroundOffsetKind ? undefined : contourYOff);
    } else {
      const gy = sampleSurfaceY(doc.surface, x);
      item = create(id, x, Math.round(clamp(pt.y - gy, -560, 120)));
      if (isItemYAdjustable(item)) {
        applyItemAnchorY(item, doc.surface, pt.y, null);
      }
    }

    if (isCutoutKind) {
      const span = getEditorItemSpan(item);
      let overlaps = false;
      for (const other of existingCutouts) {
        if (span.x1 < other.x2 + 40 && span.x2 > other.x1 - 40) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        for (const other of placedCutouts) {
          if (span.x1 < other.x2 + 40 && span.x2 > other.x1 - 40) {
            overlaps = true;
            break;
          }
        }
      }
      if (overlaps) {
        skipped++;
        continue;
      }
      placedCutouts.push(span);
    }

    if (supportsPhase) {
      const timed = item as CustomItem & { phaseOffsetMs?: number; periodMs?: number };
      const basePhase = timed.phaseOffsetMs ?? 0;
      const period = Math.max(
        200,
        timed.periodMs ?? PHASE_DEFAULT_PERIOD_MS[kind] ?? CUSTOM_ITEM_BOUNDS.phaseOffsetMs.max,
      );
      const nextPhase = ((basePhase + items.length * staggerMs) % period + period) % period;
      timed.phaseOffsetMs = Math.round(
        clamp(nextPhase, CUSTOM_ITEM_BOUNDS.phaseOffsetMs.min, CUSTOM_ITEM_BOUNDS.phaseOffsetMs.max),
      );
    }

    items.push(item);
  }
  return { items, skipped };
}

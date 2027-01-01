import { BEEHIVE, STORM } from '../sim/config';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../sim/custom-level';
import {
  ALL_CUSTOM_ITEM_KINDS,
  CUSTOM_ITEM_REGISTRY,
  CUTOUT_ITEM_KINDS,
  GROUND_ANCHORED_ITEM_KINDS,
  NON_HAZARD_ITEM_KINDS,
  PHASE_STAGGER_ITEM_KINDS,
  getRegisteredItemSpan,
  getValidationItemSpan,
} from '../sim/custom-registry';
import type { Pt } from '../sim/level';
import type { RepeatAlign } from './settings';
import { clamp } from './utils';

export interface ItemEditorCapabilities {
  readonly cutout: boolean;
  readonly nonHazard: boolean;
  readonly groundAnchored: boolean;
  readonly yAdjustable: boolean;
}

/**
 * Editor capabilities derived from the sim's single-source registry
 * (src/sim/custom-registry.ts). Adding a new CustomItemKind fails
 * typecheck there until its descriptor is registered.
 */
export const ITEM_EDITOR_CAPABILITIES: Record<CustomItemKind, ItemEditorCapabilities> =
  Object.fromEntries(
    ALL_CUSTOM_ITEM_KINDS.map((kind) => {
      const d = CUSTOM_ITEM_REGISTRY[kind];
      return [kind, { cutout: d.isCutout, nonHazard: d.isNonHazard, groundAnchored: d.isGroundAnchored, yAdjustable: d.yAdjustable }];
    }),
  ) as Record<CustomItemKind, ItemEditorCapabilities>;

export const CUTOUT_SET = new Set<CustomItemKind>(CUTOUT_ITEM_KINDS);
export const NON_HAZARD_SET = new Set<CustomItemKind>(NON_HAZARD_ITEM_KINDS);
export const GROUND_ANCHORED_SET = new Set<CustomItemKind>(GROUND_ANCHORED_ITEM_KINDS);

/** Timed hazards whose schema supports `phaseOffsetMs` for wave-staggered repeat placement. */
export const PHASE_STAGGER_KINDS: ReadonlySet<CustomItemKind> = PHASE_STAGGER_ITEM_KINDS;

/** Aerial/floating kinds that default to straight-line repeat placement rather than ground hugging. */
const LINE_DEFAULT_REPEAT_KINDS: ReadonlySet<CustomItemKind> = new Set<CustomItemKind>([
  'platform',
  'movingPlatform',
  'rotatingSlab',
  'beehive',
  'sunPendulum',
  'solarPrism',
  'starlightDome',
  'hallMonitor',
  'gravityZone',
  'storm',
]);

export function getDefaultRepeatAlign(kind: CustomItemKind): RepeatAlign {
  return LINE_DEFAULT_REPEAT_KINDS.has(kind) ? 'line' : 'ground';
}

/** Suggest a sensible non-overlapping repeat gap (px) from an item's actual footprint. */
export function getSuggestedRepeatSpacing(item: CustomItem): number {
  const span = getEditorItemSpan(item);
  const footprint = Math.max(0, span.x2 - span.x1);
  const raw = CUTOUT_SET.has(item.kind)
    ? footprint + 80
    : footprint >= 80
      ? footprint + 60
      : Math.max(140, footprint + 80);
  const stepped = Math.round(raw / 20) * 20;
  return clamp(stepped, 80, 800);
}

export function getLavaVentTriggerBounds(item: Extract<CustomItem, { kind: 'lavaVent' }>): {
  fromX: number;
  toX: number;
  width: number;
  center: number;
} {
  const width = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.lavaVentTriggerWidth.default;
  const center = item.x + (item.triggerOffsetX ?? Math.round(-80 - width * 0.5));
  return { fromX: Math.round(center - width * 0.5), toX: Math.round(center + width * 0.5), width, center };
}

export function getEditorItemAnchor(item: CustomItem, surface: readonly Pt[]): Pt {
  const gy = sampleSurfaceY(surface, item.x);
  const groundYOffset = (item as { yOffset?: number }).yOffset ?? 0;
  switch (item.kind) {
    case 'platform':
    case 'movingPlatform':
    case 'rotatingSlab':
      return { x: item.x, y: gy + item.yOffset };
    case 'crumbleBridge':
    case 'cornice':
      return { x: item.x, y: gy + (item.yOffset ?? 0) };
    case 'beehive':
      return { x: item.x, y: gy - (item.height ?? BEEHIVE.hangHeight) };
    case 'storm':
      return { x: item.x, y: gy - STORM.cloudHeight };
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand':
      return { x: item.x, y: gy + Math.min(item.depth * 0.45, 58) };
    case 'sunPendulum':
      return { x: item.x, y: gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.default) };
    case 'solarPrism':
      return { x: item.x, y: gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.solarPrismYOffset.default) };
    case 'starlightDome':
      return { x: item.x, y: gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default) };
    case 'hallMonitor':
      return { x: item.x, y: gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.default) };
    case 'rubberStamp':
      return { x: item.x, y: gy - (item.hoverHeight ?? CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.default) };
    case 'sunFlare':
      return { x: item.x, y: gy - 72 };
    case 'soulTube':
      return { x: item.x, y: gy - 50 };
    case 'sign':
    case 'split':
      return { x: item.x, y: gy - 54 };
    case 'checkpoint':
      return { x: item.x, y: gy + groundYOffset - 54 };
    case 'triggerPad':
      return { x: item.x, y: gy + groundYOffset - 14 };
    case 'quipTrigger':
      return { x: item.x, y: gy + groundYOffset - 26 };
    case 'gravityZone': {
      const h = item.height ?? CUSTOM_ITEM_BOUNDS.gravityZoneHeight.default;
      return { x: item.x, y: gy + groundYOffset - h * 0.5 };
    }
    case 'prop':
      return { x: item.x, y: gy + groundYOffset - 32 };
    default:
      return { x: item.x, y: gy + groundYOffset - 26 };
  }
}

export function getEditorItemSpan(item: CustomItem): { x1: number; x2: number } {
  return getRegisteredItemSpan(item);
}

export function getMinSafeSummitX(doc: CustomLevelDoc): number {
  let minSummit: number = CUSTOM_LIMITS.minLength;
  for (const item of doc.items) {
    const span = getEditorItemSpan(item);
    const pad = NON_HAZARD_SET.has(item.kind) ? 60 : CUSTOM_LIMITS.minClearanceFromSummit + 20;
    const req = Math.ceil(Math.max(item.x, span.x2) + pad);
    if (req > minSummit) minSummit = req;
  }
  return Math.max(CUSTOM_LIMITS.minLength, Math.min(CUSTOM_LIMITS.maxLength, minSummit));
}

export function getItemHalfSpan(item: CustomItem): number {
  const span = getEditorItemSpan(item);
  return Math.max(24, (span.x2 - span.x1) * 0.5);
}

export function getGhostWarning(item: CustomItem, doc: CustomLevelDoc): string | null {
  const span = getValidationItemSpan(item);
  if (!NON_HAZARD_SET.has(item.kind)) {
    if (span.x1 < CUSTOM_LIMITS.minClearanceFromStart) return 'BASE CAMP ZONE';
    if (span.x2 > doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit) return 'SUMMIT ZONE';
  }
  if (CUTOUT_SET.has(item.kind)) {
    for (const other of doc.items) {
      if (other.id === item.id || !CUTOUT_SET.has(other.kind)) continue;
      const os = getEditorItemSpan(other);
      if (span.x1 < os.x2 + 40 && span.x2 > os.x1 - 40) return 'OVERLAPS PIT';
    }
  } else if (GROUND_ANCHORED_SET.has(item.kind)) {
    const yOff = (item as { yOffset?: number }).yOffset ?? 0;
    if (yOff > -20) {
      for (const other of doc.items) {
        if (!CUTOUT_SET.has(other.kind)) continue;
        const os = getEditorItemSpan(other);
        if (item.x > os.x1 - 12 && item.x < os.x2 + 12) return 'INSIDE PIT';
      }
    }
  }
  return null;
}

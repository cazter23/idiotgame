import { BEEHIVE, MUSHROOM, STORM, UPDRAFT } from '../sim/config';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../sim/custom-level';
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
 * Compile-time exhaustive capability table for every CustomItemKind.
 * Adding a new CustomItemKind in src/sim/custom-level.ts fails typecheck until registered here.
 */
export const ITEM_EDITOR_CAPABILITIES: Record<CustomItemKind, ItemEditorCapabilities> = {
  pond: { cutout: true, nonHazard: false, groundAnchored: false, yAdjustable: false },
  chasm: { cutout: true, nonHazard: false, groundAnchored: false, yAdjustable: false },
  lavaPit: { cutout: true, nonHazard: false, groundAnchored: false, yAdjustable: false },
  quicksand: { cutout: true, nonHazard: false, groundAnchored: false, yAdjustable: false },
  bear: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: true },
  goat: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: true },
  beehive: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  chomper: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: true },
  boulderZone: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  snowballZone: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  fallingTree: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: false },
  geyser: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: true },
  blowhole: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: false },
  lavaVent: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  crumbleBridge: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: true },
  platform: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: true },
  movingPlatform: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: true },
  rotatingSlab: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  updraft: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: false },
  mushroom: { cutout: false, nonHazard: true, groundAnchored: true, yAdjustable: true },
  storm: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  iceZone: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  windZone: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  sign: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: false },
  split: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: false },
  dustDevil: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: false },
  sunPendulum: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  solarPrism: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  avalanche: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: false },
  cornice: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  snowballPatch: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: false },
  starlightDome: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  sunFlare: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: false },
  rubberStamp: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: true },
  soulTube: { cutout: false, nonHazard: false, groundAnchored: true, yAdjustable: false },
  hallMonitor: { cutout: false, nonHazard: false, groundAnchored: false, yAdjustable: true },
  powderZone: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: false },
  screeZone: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: false },
  prop: { cutout: false, nonHazard: true, groundAnchored: true, yAdjustable: true },
  checkpoint: { cutout: false, nonHazard: true, groundAnchored: true, yAdjustable: true },
  triggerPad: { cutout: false, nonHazard: true, groundAnchored: true, yAdjustable: true },
  quipTrigger: { cutout: false, nonHazard: true, groundAnchored: true, yAdjustable: true },
  gravityZone: { cutout: false, nonHazard: true, groundAnchored: false, yAdjustable: true },
};

const ALL_ITEM_KINDS = Object.keys(ITEM_EDITOR_CAPABILITIES) as CustomItemKind[];

export const CUTOUT_SET = new Set<CustomItemKind>(
  ALL_ITEM_KINDS.filter((kind) => ITEM_EDITOR_CAPABILITIES[kind].cutout),
);
export const NON_HAZARD_SET = new Set<CustomItemKind>(
  ALL_ITEM_KINDS.filter((kind) => ITEM_EDITOR_CAPABILITIES[kind].nonHazard),
);
export const GROUND_ANCHORED_SET = new Set<CustomItemKind>(
  ALL_ITEM_KINDS.filter((kind) => ITEM_EDITOR_CAPABILITIES[kind].groundAnchored),
);

/** Timed hazards whose schema supports `phaseOffsetMs` for wave-staggered repeat placement. */
export const PHASE_STAGGER_KINDS: ReadonlySet<CustomItemKind> = new Set<CustomItemKind>([
  'geyser',
  'blowhole',
  'sunPendulum',
  'solarPrism',
  'sunFlare',
  'rubberStamp',
]);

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
  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand':
    case 'crumbleBridge':
    case 'platform':
    case 'movingPlatform':
    case 'iceZone':
    case 'windZone':
    case 'powderZone':
    case 'screeZone':
    case 'cornice': {
      const half = item.width * 0.5;
      if (item.kind === 'movingPlatform') {
        return { x1: Math.min(item.x, item.x + item.dx) - half, x2: Math.max(item.x, item.x + item.dx) + half };
      }
      return { x1: item.x - half, x2: item.x + half };
    }
    case 'updraft': {
      const half = (item.width ?? UPDRAFT.width) * 0.5;
      return { x1: item.x - half, x2: item.x + half };
    }
    case 'rotatingSlab':
      return { x1: item.x - item.length * 0.5, x2: item.x + item.length * 0.5 };
    case 'bear':
      return {
        x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault),
        x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault),
      };
    case 'goat':
      return {
        x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault),
        x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault),
      };
    case 'dustDevil':
      return {
        x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault),
        x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault),
      };
    case 'hallMonitor':
      return {
        x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault),
        x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault),
      };
    case 'boulderZone':
    case 'snowballZone': {
      const half = (item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default) * 0.5;
      const sx = item.x + (item.spawnOffsetX ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetX.default);
      return { x1: Math.min(item.x - half, sx), x2: Math.max(item.x + half, sx) };
    }
    case 'lavaVent': {
      const trig = getLavaVentTriggerBounds(item);
      const tx = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
      return { x1: Math.min(item.x, trig.fromX, tx), x2: Math.max(item.x, trig.toX, tx) };
    }
    case 'mushroom': {
      const r = item.radius ?? MUSHROOM.radius;
      return { x1: item.x - r, x2: item.x + r };
    }
    case 'sunPendulum': {
      const reach =
        Math.sin(Math.min(Math.PI / 2, item.maxAngle ?? CUSTOM_ITEM_BOUNDS.sunPendulumMaxAngle.default)) *
          (item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default) +
        (item.bobRadius ?? CUSTOM_ITEM_BOUNDS.sunPendulumBobRadius.default);
      return { x1: item.x - reach, x2: item.x + reach };
    }
    case 'avalanche': {
      const tx = item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default);
      const rx = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default);
      return { x1: Math.min(item.x, tx, rx), x2: Math.max(item.x, tx, rx) };
    }
    case 'snowballPatch': {
      const rx = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default);
      return { x1: Math.min(item.x, rx), x2: Math.max(item.x, rx) };
    }
    case 'starlightDome': {
      const r = item.radius ?? CUSTOM_ITEM_BOUNDS.starlightDomeRadius.default;
      return { x1: item.x - r, x2: item.x + r };
    }
    case 'sunFlare': {
      const hw = item.halfWidth ?? CUSTOM_ITEM_BOUNDS.sunFlareHalfWidth.default;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'rubberStamp': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.rubberStampWidth.default) * 0.5;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'triggerPad': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.triggerPadWidth.default) * 0.5;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'gravityZone': {
      const hw = Math.max(0, item.width) * 0.5;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'quipTrigger':
      return { x1: item.x - 32, x2: item.x + 32 };
    default:
      return { x1: item.x, x2: item.x };
  }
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
  const span = getEditorItemSpan(item);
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

// Declarative custom-item registry: single source of truth for every
// CustomItemKind capability/metadata and horizontal span rule.
// Strictly pure & deterministic (zero renderer / DOM).
// Import direction is acyclic: schema.ts (types + bounds) -> this module ->
// validate.ts, compile.ts, custom-level.ts, item-geometry.ts.

import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LEVEL_V2,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type CutoutItem,
} from './custom-level/schema';

export interface CustomItemDescriptor {
  readonly kind: CustomItemKind;
  readonly isCutout: boolean;
  readonly isV2: boolean;
  readonly isTriggerable: boolean;
  readonly isNonHazard: boolean;
  readonly isGroundAnchored: boolean;
  readonly hasGroundYOffset: boolean;
  readonly yAdjustable: boolean;
  readonly supportsPhaseStagger: boolean;
  readonly hazardChipLabel: string | null;
  /** Visual/horizontal footprint (editor/layout spans). */
  readonly span: (item: CustomItem) => { x1: number; x2: number };
  /** Exact validation bounds formerly returned by schema.ts itemSpan(). */
  readonly validationSpan: (item: CustomItem) => { x1: number; x2: number };
}

const B = CUSTOM_ITEM_BOUNDS;

function pointSpan(item: CustomItem, half = 24): { x1: number; x2: number } {
  return { x1: item.x - half, x2: item.x + half };
}

function pointExactSpan(item: CustomItem): { x1: number; x2: number } {
  return { x1: item.x, x2: item.x };
}

function widthSpan(item: CustomItem, fallback = 0): { x1: number; x2: number } {
  const w = 'width' in item && typeof item.width === 'number' ? item.width : fallback;
  const half = Math.max(0, w) / 2;
  return { x1: item.x - half, x2: item.x + half };
}

function patrolSpan(fallback: number) {
  return (item: CustomItem) => {
    const phw = 'patrolHalfWidth' in item && typeof item.patrolHalfWidth === 'number' ? item.patrolHalfWidth : fallback;
    const half = Math.max(20, phw);
    return { x1: item.x - half, x2: item.x + half };
  };
}

const bearSpan = patrolSpan(B.patrolHalfWidth.bearDefault);
const goatSpan = patrolSpan(B.patrolHalfWidth.goatDefault);
const dustDevilSpan = patrolSpan(B.patrolHalfWidth.dustDevilDefault);
const hallMonitorSpan = patrolSpan(B.patrolHalfWidth.monitorDefault);

const zoneSpan = (it: CustomItem) => {
  const z = it as CustomItem & { triggerWidth?: number; spawnOffsetX?: number };
  const half = Math.max(80, z.triggerWidth ?? B.boulderTriggerWidth.default) / 2;
  const spawnX = z.x + (z.spawnOffsetX ?? Math.round(half + 80));
  return { x1: Math.min(z.x - half, spawnX), x2: Math.max(z.x + half, spawnX) };
};

const lavaVentSpan = (it: CustomItem) => {
  const v = it as Extract<CustomItem, { kind: 'lavaVent' }>;
  const triggerW = v.triggerWidth ?? B.lavaVentTriggerWidth.default;
  const triggerCenter = v.x + (v.triggerOffsetX ?? Math.round(-80 - triggerW / 2));
  const t1 = triggerCenter - triggerW / 2;
  const t2 = triggerCenter + triggerW / 2;
  const targetX = v.x + (v.targetOffsetX ?? B.lavaVentTargetOffsetX.default);
  return { x1: Math.min(v.x, t1, targetX), x2: Math.max(v.x, t2, targetX) };
};

const rotatingSlabSpan = (it: CustomItem) => {
  const s = it as Extract<CustomItem, { kind: 'rotatingSlab' }>;
  const half = Math.max(55, s.length / 2);
  return { x1: s.x - half, x2: s.x + half };
};

const movingPlatformSpan = (it: CustomItem) => {
  const m = it as Extract<CustomItem, { kind: 'movingPlatform' }>;
  const half = Math.max(24, m.width / 2);
  return { x1: Math.min(m.x, m.x + m.dx) - half, x2: Math.max(m.x, m.x + m.dx) + half };
};

const updraftSpan = (it: CustomItem) => {
  const u = it as Extract<CustomItem, { kind: 'updraft' }>;
  const half = Math.max(24, (u.width ?? B.updraftWidth.default) / 2);
  return { x1: u.x - half, x2: u.x + half };
};

const sunPendulumSpan = (it: CustomItem) => {
  const p = it as Extract<CustomItem, { kind: 'sunPendulum' }>;
  const arm = p.armLength ?? B.sunPendulumArmLength.default;
  const bob = p.bobRadius ?? B.sunPendulumBobRadius.default;
  const maxA = p.maxAngle ?? B.sunPendulumMaxAngle.default;
  const reach = Math.sin(Math.min(Math.PI / 2, maxA)) * arm + bob;
  return { x1: p.x - reach, x2: p.x + reach };
};

const avalancheSpan = (it: CustomItem) => {
  const a = it as Extract<CustomItem, { kind: 'avalanche' }>;
  const triggerX = a.x + (a.triggerOffsetX ?? B.avalancheTriggerOffsetX.default);
  const runoutX = a.x + (a.runoutOffsetX ?? B.avalancheRunoutOffsetX.default);
  return { x1: Math.min(a.x, triggerX, runoutX), x2: Math.max(a.x, triggerX, runoutX) };
};

const snowballPatchSpan = (it: CustomItem) => {
  const p = it as Extract<CustomItem, { kind: 'snowballPatch' }>;
  const runoutX = p.x + (p.runoutOffsetX ?? B.snowballPatchRunoutOffsetX.default);
  return { x1: Math.min(p.x, runoutX), x2: Math.max(p.x, runoutX) };
};

const starlightDomeSpan = (it: CustomItem) => {
  const d = it as Extract<CustomItem, { kind: 'starlightDome' }>;
  const r = d.radius ?? B.starlightDomeRadius.default;
  return { x1: d.x - r, x2: d.x + r };
};

const sunFlareSpan = (it: CustomItem) => {
  const f = it as Extract<CustomItem, { kind: 'sunFlare' }>;
  const hw = f.halfWidth ?? B.sunFlareHalfWidth.default;
  return { x1: f.x - hw, x2: f.x + hw };
};

const rubberStampSpan = (it: CustomItem) => {
  const r = it as Extract<CustomItem, { kind: 'rubberStamp' }>;
  const hw = (r.width ?? B.rubberStampWidth.default) / 2;
  return { x1: r.x - hw, x2: r.x + hw };
};

const soulTubeSpan = (it: CustomItem) => {
  const s = it as Extract<CustomItem, { kind: 'soulTube' }>;
  const rx = s.x + (s.rejectOffsetX ?? B.soulTubeRejectOffset.defaultX);
  const ex = s.x + (s.expressOffsetX ?? B.soulTubeExpressOffset.defaultX);
  return { x1: Math.min(s.x - 36, rx, ex), x2: Math.max(s.x + 36, rx, ex) };
};

const triggerPadSpan = (it: CustomItem) => {
  const t = it as Extract<CustomItem, { kind: 'triggerPad' }>;
  const hw = (t.width ?? B.triggerPadWidth.default) / 2;
  return { x1: t.x - hw, x2: t.x + hw };
};

const widthSpanDefault = (fallback: number) => (it: CustomItem) => widthSpan(it, fallback);
const cutoutSpan = widthSpanDefault(B.cutoutWidth.default);

// Exhaustive per-kind table, in codec (v1 then v2) order so derived
// CUSTOM_V2_ITEM_KINDS / ALL_CUSTOM_ITEM_KINDS keep their historic order.
export const CUSTOM_ITEM_REGISTRY: Readonly<Record<CustomItemKind, CustomItemDescriptor>> = {
  pond: { kind: 'pond', isCutout: true, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Pond', span: cutoutSpan, validationSpan: cutoutSpan },
  chasm: { kind: 'chasm', isCutout: true, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Chasm', span: cutoutSpan, validationSpan: cutoutSpan },
  lavaPit: { kind: 'lavaPit', isCutout: true, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Lava', span: cutoutSpan, validationSpan: cutoutSpan },
  quicksand: { kind: 'quicksand', isCutout: true, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Quicksand', span: cutoutSpan, validationSpan: cutoutSpan },
  bear: { kind: 'bear', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Bear', span: bearSpan, validationSpan: bearSpan },
  goat: { kind: 'goat', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Goat', span: goatSpan, validationSpan: goatSpan },
  beehive: { kind: 'beehive', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Bees', span: (it) => pointSpan(it, 26), validationSpan: pointExactSpan },
  chomper: { kind: 'chomper', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Chomper', span: (it) => pointSpan(it, 30), validationSpan: pointExactSpan },
  fallingTree: { kind: 'fallingTree', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Trees', span: (it) => pointSpan(it, 40), validationSpan: pointExactSpan },
  geyser: { kind: 'geyser', isCutout: false, isV2: false, isTriggerable: true, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: true, hazardChipLabel: 'Geysers', span: (it) => pointSpan(it, 28), validationSpan: pointExactSpan },
  blowhole: { kind: 'blowhole', isCutout: false, isV2: false, isTriggerable: true, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: true, hazardChipLabel: 'Blowholes', span: (it) => pointSpan(it, 28), validationSpan: pointExactSpan },
  boulderZone: { kind: 'boulderZone', isCutout: false, isV2: false, isTriggerable: true, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Boulders', span: zoneSpan, validationSpan: zoneSpan },
  snowballZone: { kind: 'snowballZone', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Snowballs', span: zoneSpan, validationSpan: zoneSpan },
  lavaVent: { kind: 'lavaVent', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Lava Bombs', span: lavaVentSpan, validationSpan: lavaVentSpan },
  crumbleBridge: { kind: 'crumbleBridge', isCutout: false, isV2: false, isTriggerable: true, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Bridges', span: widthSpanDefault(B.crumbleBridgeWidth.default), validationSpan: widthSpanDefault(B.crumbleBridgeWidth.default) },
  platform: { kind: 'platform', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: null, span: widthSpanDefault(B.platformWidth.default), validationSpan: widthSpanDefault(B.platformWidth.default) },
  movingPlatform: { kind: 'movingPlatform', isCutout: false, isV2: false, isTriggerable: true, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: null, span: movingPlatformSpan, validationSpan: movingPlatformSpan },
  rotatingSlab: { kind: 'rotatingSlab', isCutout: false, isV2: false, isTriggerable: true, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Slabs', span: rotatingSlabSpan, validationSpan: rotatingSlabSpan },
  updraft: { kind: 'updraft', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Updrafts', span: updraftSpan, validationSpan: updraftSpan },
  mushroom: { kind: 'mushroom', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: true, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Mushrooms', span: (it) => pointSpan(it, (it as Extract<CustomItem, { kind: 'mushroom' }>).radius ?? B.mushroomRadius.default), validationSpan: pointExactSpan },
  storm: { kind: 'storm', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Storm', span: (it) => pointSpan(it, 60), validationSpan: pointExactSpan },
  iceZone: { kind: 'iceZone', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Ice', span: widthSpanDefault(B.iceZoneWidth.default), validationSpan: widthSpanDefault(B.iceZoneWidth.default) },
  windZone: { kind: 'windZone', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Crosswind', span: widthSpanDefault(B.windZoneWidth.default), validationSpan: widthSpanDefault(B.windZoneWidth.default) },
  sign: { kind: 'sign', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: null, span: (it) => pointSpan(it, 24), validationSpan: pointExactSpan },
  split: { kind: 'split', isCutout: false, isV2: false, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: null, span: (it) => pointSpan(it, 20), validationSpan: pointExactSpan },
  dustDevil: { kind: 'dustDevil', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Dust Devils', span: dustDevilSpan, validationSpan: dustDevilSpan },
  sunPendulum: { kind: 'sunPendulum', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: true, hazardChipLabel: 'Pendulums', span: sunPendulumSpan, validationSpan: sunPendulumSpan },
  solarPrism: { kind: 'solarPrism', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: true, hazardChipLabel: 'Prisms', span: (it) => pointSpan(it, 36), validationSpan: pointExactSpan },
  avalanche: { kind: 'avalanche', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Avalanche', span: avalancheSpan, validationSpan: avalancheSpan },
  cornice: { kind: 'cornice', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Cornices', span: widthSpanDefault(B.corniceWidth.default), validationSpan: widthSpanDefault(B.corniceWidth.default) },
  snowballPatch: { kind: 'snowballPatch', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Snowballs', span: snowballPatchSpan, validationSpan: snowballPatchSpan },
  starlightDome: { kind: 'starlightDome', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Zero-G', span: starlightDomeSpan, validationSpan: starlightDomeSpan },
  sunFlare: { kind: 'sunFlare', isCutout: false, isV2: true, isTriggerable: true, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: true, hazardChipLabel: 'Sun Flares', span: sunFlareSpan, validationSpan: sunFlareSpan },
  rubberStamp: { kind: 'rubberStamp', isCutout: false, isV2: true, isTriggerable: true, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: true, hazardChipLabel: 'Stamps', span: rubberStampSpan, validationSpan: rubberStampSpan },
  soulTube: { kind: 'soulTube', isCutout: false, isV2: true, isTriggerable: true, isNonHazard: false, isGroundAnchored: true, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Soul-Tubes', span: soulTubeSpan, validationSpan: pointExactSpan },
  hallMonitor: { kind: 'hallMonitor', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: false, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Monitors', span: hallMonitorSpan, validationSpan: hallMonitorSpan },
  powderZone: { kind: 'powderZone', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Powder', span: widthSpanDefault(B.powderZoneWidth.default), validationSpan: widthSpanDefault(B.powderZoneWidth.default) },
  screeZone: { kind: 'screeZone', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: false, supportsPhaseStagger: false, hazardChipLabel: 'Scree', span: widthSpanDefault(B.screeZoneWidth.default), validationSpan: widthSpanDefault(B.screeZoneWidth.default) },
  prop: { kind: 'prop', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: null, span: (it) => pointSpan(it, 24), validationSpan: pointExactSpan },
  checkpoint: { kind: 'checkpoint', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: null, span: (it) => pointSpan(it, 20), validationSpan: pointExactSpan },
  triggerPad: { kind: 'triggerPad', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: null, span: triggerPadSpan, validationSpan: triggerPadSpan },
  quipTrigger: { kind: 'quipTrigger', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: true, hasGroundYOffset: true, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: null, span: (it) => pointSpan(it, 32), validationSpan: (it) => pointSpan(it, 32) },
  gravityZone: { kind: 'gravityZone', isCutout: false, isV2: true, isTriggerable: false, isNonHazard: true, isGroundAnchored: false, hasGroundYOffset: false, yAdjustable: true, supportsPhaseStagger: false, hazardChipLabel: 'Gravity', span: widthSpanDefault(B.gravityZoneWidth.default), validationSpan: widthSpanDefault(B.gravityZoneWidth.default) },
};

export const ALL_CUSTOM_ITEM_KINDS: readonly CustomItemKind[] = Object.keys(CUSTOM_ITEM_REGISTRY) as CustomItemKind[];

function derivedSet(predicate: (d: CustomItemDescriptor) => boolean): ReadonlySet<CustomItemKind> {
  return new Set(ALL_CUSTOM_ITEM_KINDS.filter((kind) => predicate(CUSTOM_ITEM_REGISTRY[kind])));
}

export const CUTOUT_ITEM_KINDS: ReadonlySet<CustomItemKind> = derivedSet((d) => d.isCutout);
export const V2_ITEM_KIND_SET: ReadonlySet<CustomItemKind> = derivedSet((d) => d.isV2);
export const TRIGGERABLE_ITEM_KIND_SET: ReadonlySet<CustomItemKind> = derivedSet((d) => d.isTriggerable);
export const NON_HAZARD_ITEM_KINDS: ReadonlySet<CustomItemKind> = derivedSet((d) => d.isNonHazard);
export const GROUND_ANCHORED_ITEM_KINDS: ReadonlySet<CustomItemKind> = derivedSet((d) => d.isGroundAnchored);
export const GROUND_Y_OFFSET_ITEM_KINDS: readonly CustomItemKind[] = ALL_CUSTOM_ITEM_KINDS.filter(
  (kind) => CUSTOM_ITEM_REGISTRY[kind].hasGroundYOffset,
);
export const GROUND_Y_OFFSET_ITEM_KIND_SET: ReadonlySet<CustomItemKind> = new Set(GROUND_Y_OFFSET_ITEM_KINDS);
export const PHASE_STAGGER_ITEM_KINDS: ReadonlySet<CustomItemKind> = derivedSet((d) => d.supportsPhaseStagger);

// Historic public names, now derived from the registry (same membership/order
// for CUSTOM_V2_ITEM_KINDS, which follows codec order above).
export const CUSTOM_V2_ITEM_KINDS: readonly CustomItemKind[] = ALL_CUSTOM_ITEM_KINDS.filter(
  (kind) => CUSTOM_ITEM_REGISTRY[kind].isV2,
);
export const TRIGGERABLE_ITEM_KINDS: ReadonlySet<CustomItemKind> = TRIGGERABLE_ITEM_KIND_SET;
export const GROUND_Y_OFFSET_KINDS: readonly CustomItemKind[] = GROUND_Y_OFFSET_ITEM_KINDS;
export const GROUND_Y_OFFSET_KIND_SET: ReadonlySet<CustomItemKind> = GROUND_Y_OFFSET_ITEM_KIND_SET;

export function getItemDescriptor(kind: CustomItemKind): CustomItemDescriptor {
  return CUSTOM_ITEM_REGISTRY[kind];
}

/** Compute an item's horizontal world footprint via the central declarative registry. */
export function getRegisteredItemSpan(item: CustomItem): { x1: number; x2: number } {
  return CUSTOM_ITEM_REGISTRY[item.kind].span(item);
}

export function getValidationItemSpan(item: CustomItem): { x1: number; x2: number } {
  return CUSTOM_ITEM_REGISTRY[item.kind].validationSpan(item);
}

/** Validation span formerly exported as itemSpan() from schema.ts. */
export function itemSpan(item: CustomItem): { x1: number; x2: number } {
  return getValidationItemSpan(item);
}

export function isCutout(item: CustomItem): item is CutoutItem {
  return CUSTOM_ITEM_REGISTRY[item.kind].isCutout;
}

/** Return true if a CustomLevelDoc uses any v2-only fields or item kinds. */
export function hasV2Features(doc: CustomLevelDoc): boolean {
  if (doc.version === CUSTOM_LEVEL_V2) return true;
  if (doc.remixOf) return true;
  if (doc.look && Object.keys(doc.look).length > 0) return true;
  if (doc.biomes) return true;
  if (doc.midground && Object.keys(doc.midground).length > 0) return true;
  if (doc.rules && Object.keys(doc.rules).length > 0) return true;
  if (doc.story && Object.keys(doc.story).length > 0) return true;
  for (const item of doc.items) {
    if (V2_ITEM_KIND_SET.has(item.kind)) return true;
    if (GROUND_Y_OFFSET_ITEM_KIND_SET.has(item.kind) && 'yOffset' in item && item.yOffset !== undefined) return true;
    if ('lureText' in item && item.lureText !== undefined && item.lureText.trim().length > 0) return true;
    if (item.kind === 'lavaVent' && item.triggerOffsetX !== undefined) return true;
  }
  return false;
}

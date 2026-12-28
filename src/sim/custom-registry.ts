// Declarative custom-item registry isolating item-kind metadata & horizontal span rules
// from campaign LevelDef internals. Strictly pure & deterministic (zero renderer / DOM).

import { CUSTOM_ITEM_BOUNDS, CUSTOM_V2_ITEM_KINDS, TRIGGERABLE_ITEM_KINDS, type CustomItem, type CustomItemKind } from './custom-level';

export interface CustomItemDescriptor {
  readonly kind: CustomItemKind;
  readonly isCutout?: boolean;
  readonly isV2?: boolean;
  readonly isTriggerable?: boolean;
  readonly span: (item: CustomItem) => { x1: number; x2: number };
}

const V2_SET = new Set<string>(CUSTOM_V2_ITEM_KINDS);
const TRIG_SET = new Set<string>(TRIGGERABLE_ITEM_KINDS);
const CUTOUT_SET = new Set<CustomItemKind>(['pond', 'chasm', 'lavaPit', 'quicksand']);

const B = CUSTOM_ITEM_BOUNDS;

function pointSpan(item: CustomItem, half = 24): { x1: number; x2: number } {
  return { x1: item.x - half, x2: item.x + half };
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

const SPAN_BY_KIND: Record<CustomItemKind, (item: CustomItem) => { x1: number; x2: number }> = {
  pond: (it) => widthSpan(it, B.cutoutWidth.default),
  chasm: (it) => widthSpan(it, B.cutoutWidth.default),
  lavaPit: (it) => widthSpan(it, B.cutoutWidth.default),
  quicksand: (it) => widthSpan(it, B.cutoutWidth.default),
  crumbleBridge: (it) => widthSpan(it, B.crumbleBridgeWidth.default),
  platform: (it) => widthSpan(it, B.platformWidth.default),
  iceZone: (it) => widthSpan(it, B.iceZoneWidth.default),
  windZone: (it) => widthSpan(it, B.windZoneWidth.default),
  powderZone: (it) => widthSpan(it, B.powderZoneWidth.default),
  screeZone: (it) => widthSpan(it, B.screeZoneWidth.default),
  cornice: (it) => widthSpan(it, B.corniceWidth.default),
  bear: patrolSpan(B.patrolHalfWidth.bearDefault),
  goat: patrolSpan(B.patrolHalfWidth.goatDefault),
  dustDevil: patrolSpan(B.patrolHalfWidth.dustDevilDefault),
  hallMonitor: patrolSpan(B.patrolHalfWidth.monitorDefault),
  boulderZone: (it) => {
    const b = it as CustomItem & { triggerWidth?: number; spawnOffsetX?: number };
    const half = Math.max(80, b.triggerWidth ?? B.boulderTriggerWidth.default) / 2;
    const spawnX = b.x + (b.spawnOffsetX ?? Math.round(half + 80));
    return { x1: Math.min(b.x - half, spawnX), x2: Math.max(b.x + half, spawnX) };
  },
  snowballZone: (it) => {
    const s = it as CustomItem & { triggerWidth?: number; spawnOffsetX?: number };
    const half = Math.max(80, s.triggerWidth ?? B.boulderTriggerWidth.default) / 2;
    const spawnX = s.x + (s.spawnOffsetX ?? Math.round(half + 80));
    return { x1: Math.min(s.x - half, spawnX), x2: Math.max(s.x + half, spawnX) };
  },
  lavaVent: (it) => {
    const v = it as Extract<CustomItem, { kind: 'lavaVent' }>;
    const triggerW = v.triggerWidth ?? B.lavaVentTriggerWidth.default;
    const triggerCenter = v.x + (v.triggerOffsetX ?? Math.round(-80 - triggerW / 2));
    const t1 = triggerCenter - triggerW / 2;
    const t2 = triggerCenter + triggerW / 2;
    const targetX = v.x + (v.targetOffsetX ?? B.lavaVentTargetOffsetX.default);
    return { x1: Math.min(v.x, t1, targetX), x2: Math.max(v.x, t2, targetX) };
  },
  rotatingSlab: (it) => {
    const s = it as Extract<CustomItem, { kind: 'rotatingSlab' }>;
    const half = Math.max(55, s.length / 2);
    return { x1: s.x - half, x2: s.x + half };
  },
  movingPlatform: (it) => {
    const m = it as Extract<CustomItem, { kind: 'movingPlatform' }>;
    const half = Math.max(24, m.width / 2);
    return { x1: Math.min(m.x, m.x + m.dx) - half, x2: Math.max(m.x, m.x + m.dx) + half };
  },
  updraft: (it) => {
    const u = it as Extract<CustomItem, { kind: 'updraft' }>;
    const half = Math.max(24, (u.width ?? B.updraftWidth.default) / 2);
    return { x1: u.x - half, x2: u.x + half };
  },
  sunPendulum: (it) => {
    const p = it as Extract<CustomItem, { kind: 'sunPendulum' }>;
    const arm = p.armLength ?? B.sunPendulumArmLength.default;
    const bob = p.bobRadius ?? B.sunPendulumBobRadius.default;
    const maxA = p.maxAngle ?? B.sunPendulumMaxAngle.default;
    const reach = Math.sin(Math.min(Math.PI / 2, maxA)) * arm + bob;
    return { x1: p.x - reach, x2: p.x + reach };
  },
  avalanche: (it) => {
    const a = it as Extract<CustomItem, { kind: 'avalanche' }>;
    const triggerX = a.x + (a.triggerOffsetX ?? B.avalancheTriggerOffsetX.default);
    const runoutX = a.x + (a.runoutOffsetX ?? B.avalancheRunoutOffsetX.default);
    return { x1: Math.min(a.x, triggerX, runoutX), x2: Math.max(a.x, triggerX, runoutX) };
  },
  snowballPatch: (it) => {
    const p = it as Extract<CustomItem, { kind: 'snowballPatch' }>;
    const runoutX = p.x + (p.runoutOffsetX ?? B.snowballPatchRunoutOffsetX.default);
    return { x1: Math.min(p.x, runoutX), x2: Math.max(p.x, runoutX) };
  },
  starlightDome: (it) => {
    const d = it as Extract<CustomItem, { kind: 'starlightDome' }>;
    const r = d.radius ?? B.starlightDomeRadius.default;
    return { x1: d.x - r, x2: d.x + r };
  },
  sunFlare: (it) => {
    const f = it as Extract<CustomItem, { kind: 'sunFlare' }>;
    const hw = f.halfWidth ?? B.sunFlareHalfWidth.default;
    return { x1: f.x - hw, x2: f.x + hw };
  },
  rubberStamp: (it) => {
    const r = it as Extract<CustomItem, { kind: 'rubberStamp' }>;
    const hw = (r.width ?? B.rubberStampWidth.default) / 2;
    return { x1: r.x - hw, x2: r.x + hw };
  },
  soulTube: (it) => {
    const s = it as Extract<CustomItem, { kind: 'soulTube' }>;
    const rx = s.x + (s.rejectOffsetX ?? B.soulTubeRejectOffset.defaultX);
    const ex = s.x + (s.expressOffsetX ?? B.soulTubeExpressOffset.defaultX);
    return { x1: Math.min(s.x - 36, rx, ex), x2: Math.max(s.x + 36, rx, ex) };
  },
  triggerPad: (it) => {
    const t = it as Extract<CustomItem, { kind: 'triggerPad' }>;
    const hw = (t.width ?? B.triggerPadWidth.default) / 2;
    return { x1: t.x - hw, x2: t.x + hw };
  },
  beehive: (it) => pointSpan(it, 26),
  chomper: (it) => pointSpan(it, 30),
  fallingTree: (it) => pointSpan(it, 40),
  geyser: (it) => pointSpan(it, 28),
  blowhole: (it) => pointSpan(it, 28),
  mushroom: (it) => {
    const m = it as Extract<CustomItem, { kind: 'mushroom' }>;
    return pointSpan(it, m.radius ?? B.mushroomRadius.default);
  },
  storm: (it) => pointSpan(it, 60),
  solarPrism: (it) => pointSpan(it, 36),
  sign: (it) => pointSpan(it, 24),
  split: (it) => pointSpan(it, 20),
  prop: (it) => pointSpan(it, 24),
  checkpoint: (it) => pointSpan(it, 20),
  quipTrigger: (it) => pointSpan(it, 32),
  gravityZone: (it) => widthSpan(it, B.gravityZoneWidth.default),
};

export const CUSTOM_ITEM_REGISTRY: Readonly<Record<CustomItemKind, CustomItemDescriptor>> = Object.fromEntries(
  (Object.keys(SPAN_BY_KIND) as CustomItemKind[]).map((kind) => [
    kind,
    {
      kind,
      isCutout: CUTOUT_SET.has(kind),
      isV2: V2_SET.has(kind),
      isTriggerable: TRIG_SET.has(kind),
      span: SPAN_BY_KIND[kind],
    },
  ]),
) as Readonly<Record<CustomItemKind, CustomItemDescriptor>>;

/** Compute an item's horizontal world footprint via the central declarative registry. */
export function getRegisteredItemSpan(item: CustomItem): { x1: number; x2: number } {
  return CUSTOM_ITEM_REGISTRY[item.kind].span(item);
}

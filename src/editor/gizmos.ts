import { BEEHIVE, BLOWHOLE, GEYSER, MUSHROOM, STORM, TREE, UPDRAFT } from '../sim/config';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../sim/custom-level';
import type { Pt } from '../sim/level';
import { getCatalogEntry } from './catalog';

export type EditorTool = 'select' | 'terrain' | 'place' | 'erase';

export type EditorSelection =
  | { kind: 'none' }
  | { kind: 'node'; index: number }
  | { kind: 'item'; id: string }
  | { kind: 'summit' };

export interface GizmoViewport {
  worldToScreen: (x: number, y: number) => { x: number; y: number } | null;
  screenToWorld: (clientX: number, clientY: number) => Pt | null;
}

export interface GizmoCallbacks {
  onSelect: (sel: EditorSelection) => void;
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onPanDelta: (dxScreen: number, dyScreen: number) => void;
  onZoomWheel: (deltaY: number, clientX: number, clientY: number) => void;
  onPlaceAt: (kind: CustomItemKind, worldX: number, worldY: number) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode: (index: number) => void;
  onInsertNode: (afterIndex: number, pt: Pt) => void;
  onToast?: (message: string) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const INK = '#1e2433';
const GOLD = '#f2b84b';
const CREAM = '#fff7e6';
const DANGER = '#ef4444';
const TEAL = '#2f9e95';
const LINK_PINK = '#ec4899';

const CUTOUT_SET = new Set<CustomItemKind>(['pond', 'chasm', 'lavaPit', 'quicksand']);
const NON_HAZARD_SET = new Set<CustomItemKind>([
  'sign',
  'split',
  'platform',
  'movingPlatform',
  'updraft',
  'mushroom',
  'crumbleBridge',
  'powderZone',
  'screeZone',
  'prop',
  'checkpoint',
  'triggerPad',
]);
const GROUND_ANCHORED_SET = new Set<CustomItemKind>([
  'bear',
  'goat',
  'chomper',
  'fallingTree',
  'geyser',
  'blowhole',
  'mushroom',
  'dustDevil',
  'snowballPatch',
  'sunFlare',
  'rubberStamp',
  'soulTube',
  'prop',
  'checkpoint',
  'triggerPad',
]);

type ScreenPt = { x: number; y: number };

type HandleKind =
  | 'width-left'
  | 'width-right'
  | 'depth'
  | 'height'
  | 'yOffset'
  | 'patrol-left'
  | 'patrol-right'
  | 'trigger-left'
  | 'trigger-right'
  | 'length-left'
  | 'length-right'
  | 'radius'
  | 'endpoint-b'
  | 'spawn'
  | 'target-x'
  | 'runout'
  | 'trigger-point'
  | 'reject-exit'
  | 'express-exit';

interface HandleSpec {
  kind: HandleKind;
  itemId: string;
  wx: number;
  wy: number;
  sx: number;
  sy: number;
  cursor: string;
  shape: 'square' | 'diamond' | 'circle';
  label: string;
}

interface ItemVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  accent: SVGPathElement;
  halo: SVGRectElement;
  pill: SVGRectElement;
  label: SVGTextElement;
}

interface NodeVisual {
  group: SVGGElement;
  ring: SVGCircleElement;
  dot: SVGCircleElement;
}

interface HandleVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  label: SVGTextElement;
}

type BiomeKey = 'alpineX' | 'ridgeX';

interface BiomeMarkerVisual {
  group: SVGGElement;
  line: SVGLineElement;
  pill: SVGRectElement;
  text: SVGTextElement;
}

interface MidgroundMarkerVisual {
  group: SVGGElement;
  line: SVGLineElement;
  pill: SVGRectElement;
  text: SVGTextElement;
}

type HoverTarget =
  | { kind: 'none' }
  | { kind: 'handle'; handle: HandleSpec }
  | { kind: 'summit' }
  | { kind: 'biome'; biome: BiomeKey }
  | { kind: 'item'; id: string }
  | { kind: 'node'; index: number }
  | { kind: 'segment'; afterIndex: number; worldPt: Pt; screenPt: ScreenPt };

type ActiveDrag =
  | { kind: 'pan'; lastClientX: number; lastClientY: number; moved: boolean; deselectOnClick: boolean }
  | { kind: 'node'; index: number; startClientX: number; startClientY: number; moved: boolean }
  | { kind: 'summit'; grabOffsetX: number; startClientX: number; startClientY: number; moved: boolean; warnedClamp: boolean }
  | { kind: 'biome'; biome: BiomeKey; startClientX: number; startClientY: number; moved: boolean }
  | {
      kind: 'item';
      id: string;
      grabOffsetX: number;
      grabOffsetY: number;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: 'handle';
      handleKind: HandleKind;
      itemId: string;
      startClientX: number;
      startClientY: number;
      moved: boolean;
      origX: number;
      origSpan: number;
      origOffset: number;
    };

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs?: Record<string, string>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  }
  return el;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clampNonZeroAbs(v: number, lo: number, hi: number, minAbs: number): number {
  const c = clamp(v, lo, hi);
  return Math.abs(c) < minAbs ? (c < 0 ? -minAbs : minAbs) : c;
}

function snap(v: number, step: number): number {
  return Math.round(v / step) * step;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function closestPointOnSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return { x: ax, y: ay, t: 0, d2: distSq(px, py, ax, ay) };
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { x: cx, y: cy, t, d2: distSq(px, py, cx, cy) };
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) : '0';
}

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function getLavaVentTriggerBounds(item: Extract<CustomItem, { kind: 'lavaVent' }>): { fromX: number; toX: number; width: number; center: number } {
  const width = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.lavaVentTriggerWidth.default;
  const center = item.x + (item.triggerOffsetX ?? Math.round(-80 - width * 0.5));
  return { fromX: Math.round(center - width * 0.5), toX: Math.round(center + width * 0.5), width, center };
}

function getItemAnchor(item: CustomItem, surface: readonly Pt[]): Pt {
  const gy = sampleSurfaceY(surface, item.x);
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
    case 'checkpoint':
      return { x: item.x, y: gy - 54 };
    case 'triggerPad':
      return { x: item.x, y: gy - 14 };
    case 'prop':
      return { x: item.x, y: gy - 32 };
    default:
      return { x: item.x, y: gy - 26 };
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
      return { x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault), x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault) };
    case 'goat':
      return { x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault), x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault) };
    case 'dustDevil':
      return { x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault), x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault) };
    case 'hallMonitor':
      return { x1: item.x - (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault), x2: item.x + (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault) };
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
      const reach = Math.sin(Math.min(Math.PI / 2, item.maxAngle ?? CUSTOM_ITEM_BOUNDS.sunPendulumMaxAngle.default)) * (item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default) + (item.bobRadius ?? CUSTOM_ITEM_BOUNDS.sunPendulumBobRadius.default);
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
  return clamp(minSummit, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength);
}

function getItemHalfSpan(item: CustomItem): number {
  const span = getEditorItemSpan(item);
  return Math.max(24, (span.x2 - span.x1) * 0.5);
}

function getSlopeColor(a: Pt, b: Pt): string {
  const dx = Math.max(1, Math.abs(b.x - a.x));
  const dy = Math.abs(b.y - a.y);
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg <= 26) return '#8ee38b';
  if (deg <= 48) return '#f6b73c';
  return '#f26a5b';
}

function truncateText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen - 1)}…`;
}

function getGhostWarning(item: CustomItem, doc: CustomLevelDoc): string | null {
  const span = getEditorItemSpan(item);
  if (!NON_HAZARD_SET.has(item.kind)) {
    if (span.x1 < CUSTOM_LIMITS.minClearanceFromStart) return 'BASE CAMP ZONE';
    if (span.x2 > doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit) return 'SUMMIT ZONE';
  }
  if (CUTOUT_SET.has(item.kind)) {
    for (const other of doc.items) {
      if (!CUTOUT_SET.has(other.kind)) continue;
      const os = getEditorItemSpan(other);
      if (span.x1 < os.x2 + 40 && span.x2 > os.x1 - 40) return 'OVERLAPS PIT';
    }
  } else if (GROUND_ANCHORED_SET.has(item.kind)) {
    for (const other of doc.items) {
      if (!CUTOUT_SET.has(other.kind)) continue;
      const os = getEditorItemSpan(other);
      if (item.x > os.x1 - 12 && item.x < os.x2 + 12) return 'INSIDE PIT';
    }
  }
  return null;
}

export class EditorGizmos {
  private readonly container: HTMLElement;
  private readonly viewport: GizmoViewport;
  private readonly callbacks: GizmoCallbacks;
  private readonly svg: SVGSVGElement;

  private readonly layerRestricted: SVGGElement;
  private readonly layerTerrain: SVGGElement;
  private readonly layerMarkers: SVGGElement;
  private readonly layerLinks: SVGGElement;
  private readonly layerItems: SVGGElement;
  private readonly layerHandles: SVGGElement;
  private readonly layerGhost: SVGGElement;

  private readonly restrictedStartRect: SVGRectElement;
  private readonly restrictedSummitRect: SVGRectElement;

  private readonly terrainBacking: SVGPolylineElement;
  private readonly segmentPool: SVGLineElement[] = [];
  private readonly nodePool: NodeVisual[] = [];
  private readonly handlePool: HandleVisual[] = [];
  private readonly linkPool: SVGLineElement[] = [];
  private readonly itemVisuals = new Map<string, ItemVisual>();
  private readonly midgroundPool: MidgroundMarkerVisual[] = [];

  private readonly insertPreviewGroup: SVGGElement;
  private readonly insertPreviewCircle: SVGCircleElement;
  private readonly insertPreviewPlus: SVGPathElement;

  private readonly startGroup: SVGGElement;
  private readonly startPole: SVGLineElement;
  private readonly startFlag: SVGPathElement;
  private readonly startText: SVGTextElement;

  private readonly summitGroup: SVGGElement;
  private readonly summitLine: SVGLineElement;
  private readonly summitHalo: SVGCircleElement;
  private readonly summitPole: SVGLineElement;
  private readonly summitFlag: SVGPathElement;
  private readonly summitText: SVGTextElement;

  private readonly biomeVisuals: Record<BiomeKey, BiomeMarkerVisual>;

  private readonly ghostGroup: SVGGElement;
  private readonly ghostGuide: SVGLineElement;
  private readonly ghostShape: SVGPathElement;
  private readonly ghostPill: SVGRectElement;
  private readonly ghostLabel: SVGTextElement;
  private readonly ghostCoord: SVGTextElement;

  private doc: CustomLevelDoc | null = null;
  private tool: EditorTool = 'select';
  private placeKind: CustomItemKind = 'pond';
  private selection: EditorSelection = { kind: 'none' };
  private visible = true;

  private rectLeft = 0;
  private rectTop = 0;
  private rectHeight = 720;
  private pointerClient: ScreenPt | null = null;
  private spaceHeld = false;
  private drag: ActiveDrag | null = null;
  private hover: HoverTarget = { kind: 'none' };

  // Two-finger touch pinch/pan state.
  private readonly touchPoints = new Map<number, ScreenPt>();
  private lastPinchMid: ScreenPt | null = null;
  private lastPinchDist = 0;

  // Cached screen-space geometry updated every render() for instant hit-testing.
  private projectedNodes: (ScreenPt | null)[] = [];
  private projectedItems = new Map<string, { anchor: ScreenPt; halfWpx: number }>();
  private projectedSummit: ScreenPt | null = null;
  private projectedBiomes: Record<BiomeKey, { x: number; pillY: number } | null> = { alpineX: null, ridgeX: null };
  private activeHandles: HandleSpec[] = [];

  constructor(container: HTMLElement, viewport: GizmoViewport, callbacks: GizmoCallbacks) {
    this.container = container;
    this.viewport = viewport;
    this.callbacks = callbacks;

    this.svg = svgEl('svg', { class: 'kga-editor-gizmos' });
    Object.assign(this.svg.style, {
      position: 'absolute',
      inset: '0',
      zIndex: '41',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      userSelect: 'none',
      touchAction: 'none',
      fontFamily: '"Nunito", system-ui, sans-serif',
    });

    // Diagonal hatch pattern for restricted clearance zones.
    const defs = svgEl('defs');
    const pattern = svgEl('pattern', {
      id: 'kga-restricted-hatch',
      width: '12',
      height: '12',
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    });
    const patBg = svgEl('rect', { width: '12', height: '12', fill: DANGER, 'fill-opacity': '0.07' });
    const patStripe = svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '12', stroke: DANGER, 'stroke-width': '3', 'stroke-opacity': '0.2' });
    pattern.append(patBg, patStripe);
    defs.appendChild(pattern);
    this.svg.appendChild(defs);

    this.layerRestricted = svgEl('g', { class: 'kga-gizmo-restricted', 'pointer-events': 'none' });
    this.layerTerrain = svgEl('g', { class: 'kga-gizmo-terrain' });
    this.layerMarkers = svgEl('g', { class: 'kga-gizmo-markers' });
    this.layerLinks = svgEl('g', { class: 'kga-gizmo-links', 'pointer-events': 'none' });
    this.layerItems = svgEl('g', { class: 'kga-gizmo-items' });
    this.layerHandles = svgEl('g', { class: 'kga-gizmo-handles' });
    this.layerGhost = svgEl('g', { class: 'kga-gizmo-ghost', 'pointer-events': 'none' });

    this.svg.append(
      this.layerRestricted,
      this.layerTerrain,
      this.layerMarkers,
      this.layerLinks,
      this.layerItems,
      this.layerHandles,
      this.layerGhost,
    );

    this.restrictedStartRect = svgEl('rect', {
      fill: 'url(#kga-restricted-hatch)',
      stroke: DANGER,
      'stroke-opacity': '0.38',
      'stroke-width': '1.5',
      'stroke-dasharray': '5 4',
    });
    this.restrictedSummitRect = svgEl('rect', {
      fill: 'url(#kga-restricted-hatch)',
      stroke: DANGER,
      'stroke-opacity': '0.38',
      'stroke-width': '1.5',
      'stroke-dasharray': '5 4',
    });
    this.layerRestricted.append(this.restrictedStartRect, this.restrictedSummitRect);

    this.terrainBacking = svgEl('polyline', {
      fill: 'none',
      stroke: INK,
      'stroke-width': '6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': '0.72',
    });
    this.layerTerrain.appendChild(this.terrainBacking);

    this.insertPreviewGroup = svgEl('g', { visibility: 'hidden', 'pointer-events': 'none' });
    this.insertPreviewCircle = svgEl('circle', {
      r: '9',
      fill: CREAM,
      'fill-opacity': '0.88',
      stroke: TEAL,
      'stroke-width': '2',
      'stroke-dasharray': '3 2',
    });
    this.insertPreviewPlus = svgEl('path', {
      stroke: INK,
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
    this.insertPreviewGroup.append(this.insertPreviewCircle, this.insertPreviewPlus);
    this.layerTerrain.appendChild(this.insertPreviewGroup);

    // Biome border markers.
    const makeBiomeVis = (label: string, color: string): BiomeMarkerVisual => {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const line = svgEl('line', {
        stroke: color,
        'stroke-width': '2',
        'stroke-dasharray': '6 5',
        'stroke-opacity': '0.7',
      });
      const pill = svgEl('rect', {
        rx: '6',
        ry: '6',
        width: '52',
        height: '17',
        fill: color,
        stroke: INK,
        'stroke-width': '1.5',
      });
      const text = svgEl('text', {
        fill: CREAM,
        'font-size': '9',
        'font-weight': '900',
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
      });
      text.textContent = label;
      group.append(line, pill, text);
      this.layerMarkers.appendChild(group);
      return { group, line, pill, text };
    };
    this.biomeVisuals = {
      alpineX: makeBiomeVis('ALPINE', '#3b82f6'),
      ridgeX: makeBiomeVis('RIDGE', '#8b5cf6'),
    };

    // Start marker.
    this.startGroup = svgEl('g', { 'pointer-events': 'none' });
    this.startPole = svgEl('line', { stroke: INK, 'stroke-width': '3', 'stroke-linecap': 'round' });
    this.startFlag = svgEl('path', { fill: TEAL, stroke: INK, 'stroke-width': '2', 'stroke-linejoin': 'round' });
    this.startText = svgEl('text', {
      fill: CREAM,
      'font-size': '10',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    this.startText.textContent = 'START';
    this.startGroup.append(this.startPole, this.startFlag, this.startText);
    this.layerMarkers.appendChild(this.startGroup);

    // Summit flag marker.
    this.summitGroup = svgEl('g', { 'pointer-events': 'none' });
    this.summitLine = svgEl('line', {
      stroke: GOLD,
      'stroke-width': '2',
      'stroke-dasharray': '6 5',
      'stroke-opacity': '0.75',
    });
    this.summitHalo = svgEl('circle', {
      r: '22',
      fill: 'none',
      stroke: GOLD,
      'stroke-width': '3',
      visibility: 'hidden',
    });
    this.summitPole = svgEl('line', { stroke: INK, 'stroke-width': '3.5', 'stroke-linecap': 'round' });
    this.summitFlag = svgEl('path', { fill: GOLD, stroke: INK, 'stroke-width': '2', 'stroke-linejoin': 'round' });
    this.summitText = svgEl('text', {
      fill: INK,
      'font-size': '10',
      'font-weight': '900',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    this.summitText.textContent = 'SUMMIT';
    this.summitGroup.append(this.summitLine, this.summitHalo, this.summitPole, this.summitFlag, this.summitText);
    this.layerMarkers.appendChild(this.summitGroup);

    // Placement ghost cursor.
    this.ghostGroup = svgEl('g', { visibility: 'hidden' });
    this.ghostGuide = svgEl('line', {
      stroke: CREAM,
      'stroke-width': '1.5',
      'stroke-dasharray': '4 4',
      'stroke-opacity': '0.8',
    });
    this.ghostShape = svgEl('path', {
      fill: GOLD,
      'fill-opacity': '0.18',
      stroke: CREAM,
      'stroke-width': '2',
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    this.ghostPill = svgEl('rect', {
      rx: '7',
      ry: '7',
      width: '38',
      height: '22',
      'fill-opacity': '0.88',
      stroke: INK,
      'stroke-width': '2',
      'stroke-dasharray': '4 2',
    });
    this.ghostLabel = svgEl('text', {
      fill: CREAM,
      'font-size': '11',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    this.ghostCoord = svgEl('text', {
      fill: CREAM,
      stroke: INK,
      'stroke-width': '3',
      'paint-order': 'stroke',
      'font-size': '11',
      'font-weight': '800',
      'text-anchor': 'middle',
    });
    this.ghostGroup.append(this.ghostGuide, this.ghostShape, this.ghostPill, this.ghostLabel, this.ghostCoord);
    this.layerGhost.appendChild(this.ghostGroup);

    this.container.appendChild(this.svg);

    this.svg.addEventListener('pointerdown', this.onPointerDown);
    this.svg.addEventListener('pointermove', this.onPointerMove);
    this.svg.addEventListener('pointerup', this.onPointerUp);
    this.svg.addEventListener('pointercancel', this.onPointerUp);
    this.svg.addEventListener('pointerleave', this.onPointerLeave);
    this.svg.addEventListener('wheel', this.onWheel, { passive: false });
    this.svg.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  setState(doc: CustomLevelDoc, tool: EditorTool, placeKind: CustomItemKind, selection: EditorSelection): void {
    this.doc = doc;
    this.tool = tool;
    this.placeKind = placeKind;
    this.selection = selection;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.svg.style.display = visible ? '' : 'none';
    if (!visible) {
      this.drag = null;
      this.hover = { kind: 'none' };
      this.pointerClient = null;
      this.spaceHeld = false;
      this.touchPoints.clear();
      this.lastPinchMid = null;
    }
  }

  destroy(): void {
    this.svg.removeEventListener('pointerdown', this.onPointerDown);
    this.svg.removeEventListener('pointermove', this.onPointerMove);
    this.svg.removeEventListener('pointerup', this.onPointerUp);
    this.svg.removeEventListener('pointercancel', this.onPointerUp);
    this.svg.removeEventListener('pointerleave', this.onPointerLeave);
    this.svg.removeEventListener('wheel', this.onWheel);
    this.svg.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.svg.remove();
    this.itemVisuals.clear();
    this.projectedItems.clear();
    this.segmentPool.length = 0;
    this.nodePool.length = 0;
    this.handlePool.length = 0;
    this.linkPool.length = 0;
    this.midgroundPool.length = 0;
    this.activeHandles.length = 0;
    this.touchPoints.clear();
    this.doc = null;
  }

  render(): void {
    if (!this.visible || !this.doc) return;
    this.refreshRect();
    const doc = this.doc;

    this.renderRestrictedZones(doc);
    this.renderTerrain(doc);
    this.renderMarkers(doc);
    this.renderLinks(doc);
    this.renderItems(doc);
    this.renderHandles(doc);
    this.renderGhost(doc);
    this.updateHover();
    this.updateCursor();
  }

  private refreshRect(): void {
    const r = this.svg.getBoundingClientRect();
    this.rectLeft = r.left;
    this.rectTop = r.top;
    this.rectHeight = Math.max(100, r.height);
  }

  private project(wx: number, wy: number): ScreenPt | null {
    const p = this.viewport.worldToScreen(wx, wy);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    return { x: p.x - this.rectLeft, y: p.y - this.rectTop };
  }

  private clientToLocal(clientX: number, clientY: number): ScreenPt {
    return { x: clientX - this.rectLeft, y: clientY - this.rectTop };
  }

  // ── RESTRICTED CLEARANCE OVERLAYS ───────────────────────────────────────────

  private renderRestrictedZones(doc: CustomLevelDoc): void {
    const s0 = this.project(0, sampleSurfaceY(doc.surface, 0));
    const s1 = this.project(CUSTOM_LIMITS.minClearanceFromStart, sampleSurfaceY(doc.surface, CUSTOM_LIMITS.minClearanceFromStart));
    if (s0 && s1) {
      const x = Math.min(s0.x, s1.x);
      const w = Math.max(2, Math.abs(s1.x - s0.x));
      this.restrictedStartRect.setAttribute('visibility', 'visible');
      this.restrictedStartRect.setAttribute('x', fmt(x));
      this.restrictedStartRect.setAttribute('y', '0');
      this.restrictedStartRect.setAttribute('width', fmt(w));
      this.restrictedStartRect.setAttribute('height', fmt(this.rectHeight));
    } else {
      this.restrictedStartRect.setAttribute('visibility', 'hidden');
    }

    const eX = doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit;
    const e0 = this.project(eX, sampleSurfaceY(doc.surface, eX));
    const e1 = this.project(doc.summitX, sampleSurfaceY(doc.surface, doc.summitX));
    if (e0 && e1) {
      const x = Math.min(e0.x, e1.x);
      const w = Math.max(2, Math.abs(e1.x - e0.x));
      this.restrictedSummitRect.setAttribute('visibility', 'visible');
      this.restrictedSummitRect.setAttribute('x', fmt(x));
      this.restrictedSummitRect.setAttribute('y', '0');
      this.restrictedSummitRect.setAttribute('width', fmt(w));
      this.restrictedSummitRect.setAttribute('height', fmt(this.rectHeight));
    } else {
      this.restrictedSummitRect.setAttribute('visibility', 'hidden');
    }
  }

  // ── TERRAIN RENDERING ───────────────────────────────────────────────────────

  private ensureSegments(count: number): void {
    while (this.segmentPool.length < count) {
      const line = svgEl('line', {
        'stroke-width': '3.4',
        'stroke-linecap': 'round',
        'pointer-events': 'none',
      });
      this.layerTerrain.insertBefore(line, this.insertPreviewGroup);
      this.segmentPool.push(line);
    }
  }

  private ensureNodes(count: number): void {
    while (this.nodePool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const ring = svgEl('circle', {
        r: '11',
        fill: 'none',
        stroke: GOLD,
        'stroke-width': '2.5',
        visibility: 'hidden',
      });
      const dot = svgEl('circle', {
        r: '6',
        fill: CREAM,
        stroke: INK,
        'stroke-width': '2',
      });
      group.append(ring, dot);
      this.layerTerrain.appendChild(group);
      this.nodePool.push({ group, ring, dot });
    }
  }

  private renderTerrain(doc: CustomLevelDoc): void {
    const surface = doc.surface;
    const n = surface.length;
    this.projectedNodes.length = n;

    const polyPts: string[] = [];
    for (let i = 0; i < n; i++) {
      const sp = this.project(surface[i].x, surface[i].y);
      this.projectedNodes[i] = sp;
      if (sp) polyPts.push(`${fmt(sp.x)},${fmt(sp.y)}`);
    }
    this.terrainBacking.setAttribute('points', polyPts.join(' '));

    const segCount = Math.max(0, n - 1);
    this.ensureSegments(segCount);
    for (let i = 0; i < this.segmentPool.length; i++) {
      const line = this.segmentPool[i];
      if (i >= segCount) {
        line.setAttribute('visibility', 'hidden');
        continue;
      }
      const a = this.projectedNodes[i];
      const b = this.projectedNodes[i + 1];
      if (!a || !b) {
        line.setAttribute('visibility', 'hidden');
        continue;
      }
      line.setAttribute('visibility', 'visible');
      line.setAttribute('x1', fmt(a.x));
      line.setAttribute('y1', fmt(a.y));
      line.setAttribute('x2', fmt(b.x));
      line.setAttribute('y2', fmt(b.y));
      line.setAttribute('stroke', getSlopeColor(surface[i], surface[i + 1]));
    }

    this.ensureNodes(n);
    const prominentNodes = this.tool === 'terrain';
    for (let i = 0; i < this.nodePool.length; i++) {
      const nv = this.nodePool[i];
      if (i >= n) {
        nv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const sp = this.projectedNodes[i];
      if (!sp) {
        nv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const isSelected = this.selection.kind === 'node' && this.selection.index === i;
      const isHovered = this.hover.kind === 'node' && this.hover.index === i;
      const isEraseHover = this.tool === 'erase' && isHovered;

      nv.group.setAttribute('visibility', 'visible');
      nv.group.setAttribute('transform', `translate(${fmt(sp.x)},${fmt(sp.y)})`);

      const radius = isSelected ? 8 : isHovered ? 7.5 : prominentNodes ? 6.5 : 4.5;
      nv.dot.setAttribute('r', fmt(radius));
      nv.dot.setAttribute('fill', isEraseHover ? DANGER : isSelected ? GOLD : isHovered ? '#fde68a' : CREAM);
      nv.dot.setAttribute('opacity', prominentNodes || isSelected || isHovered ? '1' : '0.82');

      if (isSelected || isEraseHover) {
        nv.ring.setAttribute('visibility', 'visible');
        nv.ring.setAttribute('stroke', isEraseHover ? DANGER : GOLD);
        nv.ring.setAttribute('r', isSelected ? '12' : '11');
      } else {
        nv.ring.setAttribute('visibility', 'hidden');
      }
    }

    if (this.tool === 'terrain' && !this.drag && this.hover.kind === 'segment') {
      const { x, y } = this.hover.screenPt;
      this.insertPreviewGroup.setAttribute('visibility', 'visible');
      this.insertPreviewGroup.setAttribute('transform', `translate(${fmt(x)},${fmt(y)})`);
      this.insertPreviewPlus.setAttribute('d', 'M -4 0 L 4 0 M 0 -4 L 0 4');
    } else {
      this.insertPreviewGroup.setAttribute('visibility', 'hidden');
    }
  }

  // ── START, SUMMIT, BIOME & MIDGROUND MARKERS ────────────────────────────────

  private ensureMidgroundPool(count: number): void {
    while (this.midgroundPool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const line = svgEl('line', { stroke: '#64748b', 'stroke-width': '1.5', 'stroke-dasharray': '3 4', 'stroke-opacity': '0.65' });
      const pill = svgEl('rect', { rx: '5', ry: '5', height: '16', fill: '#334155', stroke: INK, 'stroke-width': '1.2', 'fill-opacity': '0.88' });
      const text = svgEl('text', { fill: CREAM, 'font-size': '8.5', 'font-weight': '800', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      group.append(line, pill, text);
      this.layerMarkers.appendChild(group);
      this.midgroundPool.push({ group, line, pill, text });
    }
  }

  private renderMarkers(doc: CustomLevelDoc): void {
    // Biome border markers.
    const alpineX = doc.biomes?.alpineX ?? Math.round(doc.summitX * 0.35);
    const ridgeX = doc.biomes?.ridgeX ?? Math.round(doc.summitX * 0.7);
    const biomeEntries: [BiomeKey, number][] = [
      ['alpineX', alpineX],
      ['ridgeX', ridgeX],
    ];
    for (const [key, bx] of biomeEntries) {
      const vis = this.biomeVisuals[key];
      const groundSp = this.project(bx, sampleSurfaceY(doc.surface, bx));
      const topSp = this.project(bx, sampleSurfaceY(doc.surface, bx) - 240);
      if (groundSp && topSp) {
        const pillY = clamp(topSp.y, 64, this.rectHeight - 160);
        const hovered = this.hover.kind === 'biome' && this.hover.biome === key;
        const dragging = this.drag?.kind === 'biome' && this.drag.biome === key;
        vis.group.setAttribute('visibility', 'visible');
        vis.line.setAttribute('x1', fmt(groundSp.x));
        vis.line.setAttribute('y1', fmt(groundSp.y));
        vis.line.setAttribute('x2', fmt(groundSp.x));
        vis.line.setAttribute('y2', fmt(pillY + 16));
        vis.pill.setAttribute('x', fmt(groundSp.x - 26));
        vis.pill.setAttribute('y', fmt(pillY));
        vis.pill.setAttribute('stroke', hovered || dragging ? GOLD : INK);
        vis.pill.setAttribute('stroke-width', hovered || dragging ? '2.2' : '1.5');
        vis.text.setAttribute('x', fmt(groundSp.x));
        vis.text.setAttribute('y', fmt(pillY + 8.5));
        this.projectedBiomes[key] = { x: groundSp.x, pillY: pillY + 8.5 };
      } else {
        vis.group.setAttribute('visibility', 'hidden');
        this.projectedBiomes[key] = null;
      }
    }

    // Optional midground landmark markers.
    const mgMarkers: { x: number; label: string }[] = [];
    if (doc.midground) {
      if (doc.midground.waterfallX !== undefined) mgMarkers.push({ x: doc.midground.waterfallX, label: 'WATERFALL' });
      if (doc.midground.towerX !== undefined) mgMarkers.push({ x: doc.midground.towerX, label: 'TOWER' });
      if (doc.midground.cabinX !== undefined) mgMarkers.push({ x: doc.midground.cabinX, label: 'CABIN' });
      if (doc.midground.cableCar) {
        const midX = Math.round((doc.midground.cableCar.x1 + doc.midground.cableCar.x2) * 0.5);
        mgMarkers.push({ x: midX, label: 'CABLE CAR' });
      }
    }
    this.ensureMidgroundPool(mgMarkers.length);
    for (let i = 0; i < this.midgroundPool.length; i++) {
      const mv = this.midgroundPool[i];
      if (i >= mgMarkers.length) {
        mv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const m = mgMarkers[i];
      const gy = sampleSurfaceY(doc.surface, m.x);
      const spBase = this.project(m.x, gy);
      const spTop = this.project(m.x, gy - 170);
      if (!spBase || !spTop) {
        mv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const pillW = Math.max(46, m.label.length * 6.2 + 12);
      mv.group.setAttribute('visibility', 'visible');
      mv.line.setAttribute('x1', fmt(spBase.x));
      mv.line.setAttribute('y1', fmt(spBase.y));
      mv.line.setAttribute('x2', fmt(spTop.x));
      mv.line.setAttribute('y2', fmt(spTop.y));
      mv.pill.setAttribute('x', fmt(spTop.x - pillW * 0.5));
      mv.pill.setAttribute('y', fmt(spTop.y - 16));
      mv.pill.setAttribute('width', fmt(pillW));
      mv.text.setAttribute('x', fmt(spTop.x));
      mv.text.setAttribute('y', fmt(spTop.y - 8));
      mv.text.textContent = m.label;
    }

    // Start marker.
    const startY = sampleSurfaceY(doc.surface, 0);
    const startSp = this.project(0, startY);
    if (startSp) {
      this.startGroup.setAttribute('visibility', 'visible');
      const x = startSp.x;
      const y = startSp.y;
      this.startPole.setAttribute('x1', fmt(x));
      this.startPole.setAttribute('y1', fmt(y));
      this.startPole.setAttribute('x2', fmt(x));
      this.startPole.setAttribute('y2', fmt(y - 46));
      this.startFlag.setAttribute(
        'd',
        `M ${fmt(x)} ${fmt(y - 46)} L ${fmt(x + 48)} ${fmt(y - 46)} L ${fmt(x + 42)} ${fmt(y - 36)} L ${fmt(x + 48)} ${fmt(y - 26)} L ${fmt(x)} ${fmt(y - 26)} Z`,
      );
      this.startText.setAttribute('x', fmt(x + 22));
      this.startText.setAttribute('y', fmt(y - 36));
    } else {
      this.startGroup.setAttribute('visibility', 'hidden');
    }

    // Summit flag marker.
    const summitY = sampleSurfaceY(doc.surface, doc.summitX);
    const summitSp = this.project(doc.summitX, summitY);
    const summitTopSp = this.project(doc.summitX, summitY - 260);
    this.projectedSummit = summitSp ? { x: summitSp.x, y: summitSp.y - 42 } : null;

    if (summitSp) {
      this.summitGroup.setAttribute('visibility', 'visible');
      const x = summitSp.x;
      const y = summitSp.y;
      const topY = summitTopSp ? summitTopSp.y : y - 160;
      const isSelected = this.selection.kind === 'summit';
      const isHovered = this.hover.kind === 'summit';

      this.summitLine.setAttribute('x1', fmt(x));
      this.summitLine.setAttribute('y1', fmt(y));
      this.summitLine.setAttribute('x2', fmt(x));
      this.summitLine.setAttribute('y2', fmt(topY));

      this.summitPole.setAttribute('x1', fmt(x));
      this.summitPole.setAttribute('y1', fmt(y));
      this.summitPole.setAttribute('x2', fmt(x));
      this.summitPole.setAttribute('y2', fmt(y - 54));

      this.summitFlag.setAttribute(
        'd',
        `M ${fmt(x)} ${fmt(y - 54)} L ${fmt(x + 56)} ${fmt(y - 54)} L ${fmt(x + 50)} ${fmt(y - 42)} L ${fmt(x + 56)} ${fmt(y - 30)} L ${fmt(x)} ${fmt(y - 30)} Z`,
      );
      this.summitText.setAttribute('x', fmt(x + 26));
      this.summitText.setAttribute('y', fmt(y - 42));

      if (isSelected || isHovered) {
        this.summitHalo.setAttribute('visibility', 'visible');
        this.summitHalo.setAttribute('cx', fmt(x + 24));
        this.summitHalo.setAttribute('cy', fmt(y - 42));
        this.summitHalo.setAttribute('r', isSelected ? '28' : '24');
        this.summitHalo.setAttribute('stroke', isSelected ? GOLD : CREAM);
      } else {
        this.summitHalo.setAttribute('visibility', 'hidden');
      }
    } else {
      this.summitGroup.setAttribute('visibility', 'hidden');
    }
  }

  // ── TRIGGER LINK LINES ──────────────────────────────────────────────────────

  private ensureLinks(count: number): void {
    while (this.linkPool.length < count) {
      const line = svgEl('line', {
        stroke: LINK_PINK,
        'stroke-width': '2.2',
        'stroke-dasharray': '6 4',
        'stroke-linecap': 'round',
        'stroke-opacity': '0.88',
      });
      this.layerLinks.appendChild(line);
      this.linkPool.push(line);
    }
  }

  private renderLinks(doc: CustomLevelDoc): void {
    const byId = new Map(doc.items.map((it) => [it.id, it]));
    const pairs: { a: ScreenPt; b: ScreenPt; selected: boolean }[] = [];
    for (const item of doc.items) {
      if (item.kind !== 'triggerPad' || !item.targetId) continue;
      const target = byId.get(item.targetId);
      if (!target) continue;
      const aW = getItemAnchor(item, doc.surface);
      const bW = getItemAnchor(target, doc.surface);
      const a = this.project(aW.x, aW.y);
      const b = this.project(bW.x, bW.y);
      if (!a || !b) continue;
      const selected =
        this.selection.kind === 'item' && (this.selection.id === item.id || this.selection.id === target.id);
      pairs.push({ a, b, selected });
    }
    this.ensureLinks(pairs.length);
    for (let i = 0; i < this.linkPool.length; i++) {
      const line = this.linkPool[i];
      if (i >= pairs.length) {
        line.setAttribute('visibility', 'hidden');
        continue;
      }
      const p = pairs[i];
      line.setAttribute('visibility', 'visible');
      line.setAttribute('x1', fmt(p.a.x));
      line.setAttribute('y1', fmt(p.a.y));
      line.setAttribute('x2', fmt(p.b.x));
      line.setAttribute('y2', fmt(p.b.y));
      line.setAttribute('stroke', p.selected ? GOLD : LINK_PINK);
      line.setAttribute('stroke-width', p.selected ? '3' : '2');
    }
  }

  // ── ITEM RENDERING ──────────────────────────────────────────────────────────

  private getOrCreateItemVisual(id: string): ItemVisual {
    let vis = this.itemVisuals.get(id);
    if (vis) return vis;

    const group = svgEl('g', { 'pointer-events': 'none' });
    const shape = svgEl('path', {
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    const accent = svgEl('path', {
      fill: 'none',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    const halo = svgEl('rect', {
      rx: '10',
      ry: '10',
      fill: 'none',
      stroke: GOLD,
      'stroke-width': '3',
      visibility: 'hidden',
    });
    const pill = svgEl('rect', {
      rx: '7',
      ry: '7',
      stroke: INK,
      'stroke-width': '2',
    });
    const label = svgEl('text', {
      fill: CREAM,
      'font-size': '10.5',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });

    group.append(shape, accent, halo, pill, label);
    this.layerItems.appendChild(group);
    vis = { group, shape, accent, halo, pill, label };
    this.itemVisuals.set(id, vis);
    return vis;
  }

  private renderItems(doc: CustomLevelDoc): void {
    const aliveIds = new Set<string>();
    this.projectedItems.clear();

    for (const item of doc.items) {
      aliveIds.add(item.id);
      const vis = this.getOrCreateItemVisual(item.id);
      const entry = getCatalogEntry(item.kind);
      const anchorWorld = getItemAnchor(item, doc.surface);
      const anchorSp = this.project(anchorWorld.x, anchorWorld.y);

      if (!anchorSp) {
        vis.group.setAttribute('visibility', 'hidden');
        continue;
      }

      const isSelected = this.selection.kind === 'item' && this.selection.id === item.id;
      const isHovered = this.hover.kind === 'item' && this.hover.id === item.id;
      const isEraseHover = this.tool === 'erase' && isHovered;
      const color = isEraseHover ? DANGER : entry.color;

      vis.group.setAttribute('visibility', 'visible');

      const { shapeD, fillOpacity, accentD, accentDash, accentStroke } = this.buildItemPaths(item, doc.surface, color);
      vis.shape.setAttribute('d', shapeD);
      vis.shape.setAttribute('fill', color);
      vis.shape.setAttribute('fill-opacity', fmt(isEraseHover ? Math.max(fillOpacity, 0.32) : fillOpacity));
      vis.shape.setAttribute('stroke', isSelected ? GOLD : isEraseHover ? DANGER : color);
      vis.shape.setAttribute('stroke-width', isSelected ? '2.6' : '2');

      vis.accent.setAttribute('d', accentD);
      vis.accent.setAttribute('stroke', isEraseHover ? DANGER : accentStroke ?? CREAM);
      if (accentDash) vis.accent.setAttribute('stroke-dasharray', accentDash);
      else vis.accent.removeAttribute('stroke-dasharray');

      let badgeText = entry.badge;
      if (item.kind === 'sign') badgeText = truncateText(item.text || 'SIGN', 10);
      else if (item.kind === 'split') badgeText = truncateText(item.label || 'SPLIT', 10);
      else if (item.kind === 'checkpoint') badgeText = truncateText(item.label || 'CAMP', 10);
      else if (item.kind === 'prop') badgeText = truncateText(item.propKind.toUpperCase(), 8);
      if (isEraseHover) badgeText = `× ${badgeText}`;

      const pillW = Math.max(32, badgeText.length * 7.2 + 14);
      const pillH = 21;
      const px = anchorSp.x - pillW * 0.5;
      const py = anchorSp.y - pillH * 0.5;

      vis.pill.setAttribute('x', fmt(px));
      vis.pill.setAttribute('y', fmt(py));
      vis.pill.setAttribute('width', fmt(pillW));
      vis.pill.setAttribute('height', fmt(pillH));
      vis.pill.setAttribute('fill', color);
      vis.pill.setAttribute('stroke', isSelected ? GOLD : INK);

      vis.label.setAttribute('x', fmt(anchorSp.x));
      vis.label.setAttribute('y', fmt(anchorSp.y + 0.5));
      vis.label.textContent = badgeText;

      if (isSelected || isHovered) {
        vis.halo.setAttribute('visibility', 'visible');
        vis.halo.setAttribute('x', fmt(px - 4));
        vis.halo.setAttribute('y', fmt(py - 4));
        vis.halo.setAttribute('width', fmt(pillW + 8));
        vis.halo.setAttribute('height', fmt(pillH + 8));
        vis.halo.setAttribute('stroke', isEraseHover ? DANGER : isSelected ? GOLD : CREAM);
      } else {
        vis.halo.setAttribute('visibility', 'hidden');
      }

      const halfSpanWorld = getItemHalfSpan(item);
      const rightEdge = this.project(item.x + halfSpanWorld, anchorWorld.y);
      const halfWpx = Math.max(pillW * 0.5, rightEdge ? Math.abs(rightEdge.x - anchorSp.x) : pillW * 0.5);
      this.projectedItems.set(item.id, { anchor: anchorSp, halfWpx });
    }

    for (const [id, vis] of this.itemVisuals) {
      if (!aliveIds.has(id)) {
        vis.group.remove();
        this.itemVisuals.delete(id);
      }
    }
  }

  private buildItemPaths(
    item: CustomItem,
    surface: readonly Pt[],
    color: string,
  ): { shapeD: string; fillOpacity: number; accentD: string; accentDash?: string; accentStroke?: string } {
    const gy = sampleSurfaceY(surface, item.x);

    switch (item.kind) {
      case 'pond':
      case 'chasm':
      case 'lavaPit':
      case 'quicksand': {
        const hw = item.width * 0.5;
        const x1 = item.x - hw;
        const x2 = item.x + hw;
        const y1 = sampleSurfaceY(surface, x1);
        const y2 = sampleSurfaceY(surface, x2);
        // Align chasm topY with sim compiler average; liquid pits use rim max.
        const topY = item.kind === 'chasm' ? (y1 + y2) * 0.5 : Math.max(y1, y2);
        const botY = Math.max(y1, y2) + item.depth;
        const tl = this.project(x1, topY);
        const tr = this.project(x2, topY);
        const br = this.project(x2, botY);
        const bl = this.project(x1, botY);
        if (!tl || !tr || !br || !bl) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} L ${fmt(bl.x)} ${fmt(bl.y)} Z`;
        let accentD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)}`;
        if (item.kind === 'chasm') {
          const teeth = 5;
          const step = (br.x - bl.x) / teeth;
          let spikes = `M ${fmt(bl.x)} ${fmt(bl.y)}`;
          for (let i = 0; i < teeth; i++) {
            const mx = bl.x + step * (i + 0.5);
            const ex = bl.x + step * (i + 1);
            spikes += ` L ${fmt(mx)} ${fmt(bl.y - 8)} L ${fmt(ex)} ${fmt(bl.y)}`;
          }
          accentD += ' ' + spikes;
        }
        return { shapeD, fillOpacity: 0.28, accentD, accentDash: '5 3', accentStroke: CREAM };
      }

      case 'bear':
      case 'goat':
      case 'dustDevil':
      case 'hallMonitor': {
        const fallback =
          item.kind === 'bear'
            ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault
            : item.kind === 'goat'
              ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault
              : item.kind === 'dustDevil'
                ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault
                : CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault;
        const hw = item.patrolHalfWidth ?? fallback;
        const yOff = item.kind === 'hallMonitor' ? (item.yOffset ?? CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.default) : 0;
        const pL = this.project(item.x - hw, sampleSurfaceY(surface, item.x - hw) + yOff);
        const pM = this.project(item.x, gy + yOff);
        const pR = this.project(item.x + hw, sampleSurfaceY(surface, item.x + hw) + yOff);
        if (!pL || !pM || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(pL.x)} ${fmt(pL.y - 7)} L ${fmt(pL.x)} ${fmt(pL.y + 4)} M ${fmt(pL.x)} ${fmt(pL.y)} L ${fmt(pM.x)} ${fmt(pM.y)} L ${fmt(pR.x)} ${fmt(pR.y)} M ${fmt(pR.x)} ${fmt(pR.y - 7)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`;
        let accentD = '';
        if (item.kind !== 'dustDevil') {
          const facing = item.facing ?? -1;
          const pCenter = this.project(item.x, gy + yOff - 26);
          const pFace = this.project(item.x + facing * 34, gy + yOff - 26);
          if (pCenter && pFace) {
            const dir = pFace.x >= pCenter.x ? 1 : -1;
            accentD = `M ${fmt(pCenter.x)} ${fmt(pCenter.y)} L ${fmt(pFace.x)} ${fmt(pFace.y)} M ${fmt(pFace.x - dir * 6)} ${fmt(pFace.y - 5)} L ${fmt(pFace.x)} ${fmt(pFace.y)} L ${fmt(pFace.x - dir * 6)} ${fmt(pFace.y + 5)}`;
          }
        }
        return { shapeD, fillOpacity: 0, accentD, accentStroke: CREAM };
      }

      case 'beehive': {
        const h = item.height ?? BEEHIVE.hangHeight;
        const ground = this.project(item.x, gy);
        const hive = this.project(item.x, gy - h);
        if (!ground || !hive) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const accentD = `M ${fmt(ground.x)} ${fmt(ground.y)} L ${fmt(hive.x)} ${fmt(hive.y)} M ${fmt(hive.x - 14)} ${fmt(hive.y - 14)} L ${fmt(hive.x + 14)} ${fmt(hive.y - 14)}`;
        return { shapeD: '', fillOpacity: 0, accentD, accentDash: '4 4', accentStroke: GOLD };
      }

      case 'chomper': {
        const facing = item.facing ?? -1;
        const base = this.project(item.x, gy);
        const head = this.project(item.x, gy - 26);
        const tip = this.project(item.x + facing * 34, gy - 26);
        if (!base || !head || !tip) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const dir = tip.x >= head.x ? 1 : -1;
        const shapeD = `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(head.x)} ${fmt(head.y)}`;
        const accentD = `M ${fmt(head.x)} ${fmt(head.y)} L ${fmt(tip.x)} ${fmt(tip.y)} M ${fmt(tip.x - dir * 6)} ${fmt(tip.y - 5)} L ${fmt(tip.x)} ${fmt(tip.y)} L ${fmt(tip.x - dir * 6)} ${fmt(tip.y + 5)}`;
        return { shapeD, fillOpacity: 0, accentD, accentStroke: CREAM };
      }

      case 'boulderZone':
      case 'snowballZone': {
        const hw = (item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default) * 0.5;
        const spawnX = item.x + (item.spawnOffsetX ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetX.default);
        const spawnY = sampleSurfaceY(surface, spawnX) + (item.spawnOffsetY ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetY.default);
        const pL = this.project(item.x - hw, sampleSurfaceY(surface, item.x - hw));
        const pM = this.project(item.x, gy);
        const pR = this.project(item.x + hw, sampleSurfaceY(surface, item.x + hw));
        const pSpawn = this.project(spawnX, spawnY);
        if (!pL || !pM || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(pL.x)} ${fmt(pL.y - 10)} L ${fmt(pL.x)} ${fmt(pL.y + 4)} M ${fmt(pL.x)} ${fmt(pL.y)} L ${fmt(pM.x)} ${fmt(pM.y)} L ${fmt(pR.x)} ${fmt(pR.y)} M ${fmt(pR.x)} ${fmt(pR.y - 10)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`;
        let accentD = '';
        if (pSpawn) {
          const r = 9;
          accentD =
            `M ${fmt(pM.x)} ${fmt(pM.y - 22)} L ${fmt(pSpawn.x)} ${fmt(pSpawn.y)} ` +
            `M ${fmt(pSpawn.x - r)} ${fmt(pSpawn.y)} A ${r} ${r} 0 1 0 ${fmt(pSpawn.x + r)} ${fmt(pSpawn.y)} A ${r} ${r} 0 1 0 ${fmt(pSpawn.x - r)} ${fmt(pSpawn.y)} ` +
            `M ${fmt(pSpawn.x - 4)} ${fmt(pSpawn.y)} L ${fmt(pSpawn.x + 4)} ${fmt(pSpawn.y)} M ${fmt(pSpawn.x)} ${fmt(pSpawn.y - 4)} L ${fmt(pSpawn.x)} ${fmt(pSpawn.y + 4)}`;
        }
        return { shapeD, fillOpacity: 0, accentD, accentDash: '6 4', accentStroke: CREAM };
      }

      case 'fallingTree': {
        const h = item.height ?? TREE.height;
        const leanDir = item.leanDir ?? 1;
        const base = this.project(item.x, gy);
        const top = this.project(item.x + leanDir * h * 0.14, gy - h);
        const land = this.project(item.x + leanDir * h, sampleSurfaceY(surface, item.x + leanDir * h));
        if (!base || !top || !land) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(top.x)} ${fmt(top.y)}`;
        const ctrlX = (top.x + land.x) * 0.5 + leanDir * 16;
        const ctrlY = Math.min(top.y, land.y) - 10;
        const accentD = `M ${fmt(top.x)} ${fmt(top.y)} Q ${fmt(ctrlX)} ${fmt(ctrlY)} ${fmt(land.x)} ${fmt(land.y)} M ${fmt(land.x - 5)} ${fmt(land.y - 5)} L ${fmt(land.x + 5)} ${fmt(land.y + 5)} M ${fmt(land.x + 5)} ${fmt(land.y - 5)} L ${fmt(land.x - 5)} ${fmt(land.y + 5)}`;
        return { shapeD, fillOpacity: 0, accentD, accentDash: '5 4', accentStroke: '#d9f99d' };
      }

      case 'geyser': {
        const rad = ((item.angleDeg ?? 0) * Math.PI) / 180;
        const h = GEYSER.jetHeight;
        const baseL = this.project(item.x - 22, gy);
        const baseR = this.project(item.x + 22, gy);
        const tipX = item.x + Math.sin(rad) * h;
        const tipY = gy - Math.cos(rad) * h;
        const topL = this.project(tipX - 38, tipY);
        const topR = this.project(tipX + 38, tipY);
        const midBase = this.project(item.x, gy);
        const midTop = this.project(tipX, tipY);
        if (!baseL || !baseR || !topL || !topR) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(baseL.x)} ${fmt(baseL.y)} L ${fmt(topL.x)} ${fmt(topL.y)} L ${fmt(topR.x)} ${fmt(topR.y)} L ${fmt(baseR.x)} ${fmt(baseR.y)} Z`;
        const accentD = midBase && midTop ? `M ${fmt(midBase.x)} ${fmt(midBase.y)} L ${fmt(midTop.x)} ${fmt(midTop.y)}` : '';
        return { shapeD, fillOpacity: 0.22, accentD, accentDash: '6 4', accentStroke: CREAM };
      }

      case 'blowhole': {
        const h = item.height ?? BLOWHOLE.height;
        const bl = this.project(item.x - 30, gy);
        const br = this.project(item.x + 30, gy);
        const tl = this.project(item.x - 48, gy - h);
        const tr = this.project(item.x + 48, gy - h);
        if (!bl || !br || !tl || !tr) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} Z`;
        const cx = (bl.x + br.x) * 0.5;
        const accentD = `M ${fmt(cx)} ${fmt(bl.y)} L ${fmt(cx)} ${fmt(tl.y)}`;
        return { shapeD, fillOpacity: 0.24, accentD, accentDash: '6 4', accentStroke: '#fed7aa' };
      }

      case 'lavaVent': {
        const trig = getLavaVentTriggerBounds(item);
        const targetX = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
        const targetY = sampleSurfaceY(surface, targetX);
        const pL = this.project(trig.fromX, sampleSurfaceY(surface, trig.fromX));
        const pM = this.project(item.x, gy);
        const pR = this.project(trig.toX, sampleSurfaceY(surface, trig.toX));
        const pT = this.project(targetX, targetY);
        const pPeak = this.project((item.x + targetX) * 0.5, Math.min(gy, targetY) - 180);
        if (!pL || !pM || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(pL.x)} ${fmt(pL.y - 8)} L ${fmt(pL.x)} ${fmt(pL.y + 4)} M ${fmt(pL.x)} ${fmt(pL.y)} L ${fmt(pR.x)} ${fmt(pR.y)} M ${fmt(pR.x)} ${fmt(pR.y - 8)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`;
        let accentD = '';
        if (pT && pPeak) {
          accentD =
            `M ${fmt(pM.x)} ${fmt(pM.y - 10)} Q ${fmt(pPeak.x)} ${fmt(pPeak.y)} ${fmt(pT.x)} ${fmt(pT.y)} ` +
            `M ${fmt(pT.x - 6)} ${fmt(pT.y - 6)} L ${fmt(pT.x + 6)} ${fmt(pT.y + 6)} M ${fmt(pT.x + 6)} ${fmt(pT.y - 6)} L ${fmt(pT.x - 6)} ${fmt(pT.y + 6)}`;
        }
        return { shapeD, fillOpacity: 0, accentD, accentDash: '6 4', accentStroke: '#fca5a5' };
      }

      case 'crumbleBridge':
      case 'platform':
      case 'cornice': {
        const hw = item.width * 0.5;
        const py = gy + (item.kind === 'platform' ? item.yOffset : (item.yOffset ?? 0));
        const thick = item.kind === 'platform' && item.solid ? 20 : 12;
        const tl = this.project(item.x - hw, py);
        const tr = this.project(item.x + hw, py);
        const br = this.project(item.x + hw, py + thick);
        const bl = this.project(item.x - hw, py + thick);
        const ground = this.project(item.x, gy);
        if (!tl || !tr || !br || !bl) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} L ${fmt(bl.x)} ${fmt(bl.y)} Z`;
        const cx = (tl.x + tr.x) * 0.5;
        const accentD = ground && Math.abs(ground.y - bl.y) > 8 ? `M ${fmt(cx)} ${fmt(bl.y)} L ${fmt(ground.x)} ${fmt(ground.y)}` : '';
        return { shapeD, fillOpacity: 0.42, accentD, accentDash: '3 4', accentStroke: CREAM };
      }

      case 'movingPlatform': {
        // Align center-Y with Matter body centered at (x, yA).
        const hw = item.width * 0.5;
        const yA = gy + item.yOffset;
        const xB = item.x + item.dx;
        const yB = yA + item.dy;
        const aTL = this.project(item.x - hw, yA - 8);
        const aTR = this.project(item.x + hw, yA - 8);
        const aBR = this.project(item.x + hw, yA + 8);
        const aBL = this.project(item.x - hw, yA + 8);
        const aC = this.project(item.x, yA);
        const bTL = this.project(xB - hw, yB - 8);
        const bTR = this.project(xB + hw, yB - 8);
        const bBR = this.project(xB + hw, yB + 8);
        const bBL = this.project(xB - hw, yB + 8);
        const bC = this.project(xB, yB);
        if (!aTL || !aTR || !aBR || !aBL) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(aTL.x)} ${fmt(aTL.y)} L ${fmt(aTR.x)} ${fmt(aTR.y)} L ${fmt(aBR.x)} ${fmt(aBR.y)} L ${fmt(aBL.x)} ${fmt(aBL.y)} Z`;
        let accentD = '';
        if (aC && bC && bTL && bTR && bBR && bBL) {
          accentD =
            `M ${fmt(aC.x)} ${fmt(aC.y)} L ${fmt(bC.x)} ${fmt(bC.y)} ` +
            `M ${fmt(bTL.x)} ${fmt(bTL.y)} L ${fmt(bTR.x)} ${fmt(bTR.y)} L ${fmt(bBR.x)} ${fmt(bBR.y)} L ${fmt(bBL.x)} ${fmt(bBL.y)} Z`;
        }
        return { shapeD, fillOpacity: 0.44, accentD, accentDash: '5 4', accentStroke: '#c7d2fe' };
      }

      case 'rotatingSlab': {
        const hl = item.length * 0.5;
        const py = gy + item.yOffset;
        const l = this.project(item.x - hl, py);
        const r = this.project(item.x + hl, py);
        const c = this.project(item.x, py);
        if (!l || !r || !c) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const halfH = 7;
        const shapeD = `M ${fmt(l.x)} ${fmt(l.y - halfH)} L ${fmt(r.x)} ${fmt(r.y - halfH)} L ${fmt(r.x)} ${fmt(r.y + halfH)} L ${fmt(l.x)} ${fmt(l.y + halfH)} Z`;
        const arcR = Math.max(18, Math.abs(r.x - c.x) * 0.65);
        const accentD = `M ${fmt(c.x - arcR)} ${fmt(c.y)} A ${fmt(arcR)} ${fmt(arcR)} 0 0 1 ${fmt(c.x + arcR)} ${fmt(c.y)}`;
        return { shapeD, fillOpacity: 0.4, accentD, accentDash: '4 4', accentStroke: '#e9d5ff' };
      }

      case 'updraft': {
        const hw = (item.width ?? UPDRAFT.width) * 0.5;
        const h = item.height ?? UPDRAFT.height;
        const bl = this.project(item.x - hw, gy);
        const br = this.project(item.x + hw, gy);
        const tl = this.project(item.x - hw, gy - h);
        const tr = this.project(item.x + hw, gy - h);
        if (!bl || !br || !tl || !tr) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} Z`;
        const cx = (bl.x + br.x) * 0.5;
        const m1 = bl.y + (tl.y - bl.y) * 0.35;
        const m2 = bl.y + (tl.y - bl.y) * 0.7;
        const accentD =
          `M ${fmt(cx - 8)} ${fmt(m1 + 5)} L ${fmt(cx)} ${fmt(m1 - 3)} L ${fmt(cx + 8)} ${fmt(m1 + 5)} ` +
          `M ${fmt(cx - 8)} ${fmt(m2 + 5)} L ${fmt(cx)} ${fmt(m2 - 3)} L ${fmt(cx + 8)} ${fmt(m2 + 5)}`;
        return { shapeD, fillOpacity: 0.2, accentD, accentStroke: '#99f6e4' };
      }

      case 'mushroom': {
        const rad = item.radius ?? MUSHROOM.radius;
        const left = this.project(item.x - rad, gy - 14);
        const right = this.project(item.x + rad, gy - 14);
        const base = this.project(item.x, gy);
        const top = this.project(item.x, gy - rad - 16);
        if (!left || !right || !base || !top) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const rx = Math.max(10, Math.abs(right.x - left.x) * 0.5);
        const shapeD = `M ${fmt(left.x)} ${fmt(left.y)} A ${fmt(rx)} ${fmt(rx * 0.7)} 0 0 1 ${fmt(right.x)} ${fmt(right.y)} Z`;
        const accentD = `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(base.x)} ${fmt(left.y)} M ${fmt(top.x - 6)} ${fmt(top.y + 6)} L ${fmt(top.x)} ${fmt(top.y)} L ${fmt(top.x + 6)} ${fmt(top.y + 6)}`;
        return { shapeD, fillOpacity: 0.38, accentD, accentStroke: CREAM };
      }

      case 'storm': {
        const ground = this.project(item.x, gy);
        const cloud = this.project(item.x, gy - STORM.cloudHeight);
        if (!ground || !cloud) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const rX = 34;
        const rY = 16;
        const shapeD = `M ${fmt(cloud.x - rX)} ${fmt(cloud.y)} A ${rX} ${rY} 0 1 0 ${fmt(cloud.x + rX)} ${fmt(cloud.y)} A ${rX} ${rY} 0 1 0 ${fmt(cloud.x - rX)} ${fmt(cloud.y)}`;
        const midY = (cloud.y + ground.y) * 0.5;
        const accentD = `M ${fmt(cloud.x)} ${fmt(cloud.y + rY)} L ${fmt(cloud.x - 7)} ${fmt(midY)} L ${fmt(cloud.x + 5)} ${fmt(midY)} L ${fmt(ground.x)} ${fmt(ground.y)}`;
        return { shapeD, fillOpacity: 0.3, accentD, accentDash: '5 4', accentStroke: '#fde047' };
      }

      case 'iceZone':
      case 'windZone':
      case 'powderZone':
      case 'screeZone': {
        const hw = item.width * 0.5;
        const steps = 6;
        let pathD = '';
        for (let i = 0; i <= steps; i++) {
          const wx = item.x - hw + (item.width * i) / steps;
          const sp = this.project(wx, sampleSurfaceY(surface, wx) - 4);
          if (!sp) continue;
          pathD += (pathD ? ' L ' : 'M ') + `${fmt(sp.x)} ${fmt(sp.y)}`;
        }
        let accentD = '';
        if (item.kind === 'windZone') {
          const dir = item.dir ?? -1;
          const c = this.project(item.x, gy - 54);
          if (c) {
            accentD =
              `M ${fmt(c.x - 24 * dir)} ${fmt(c.y)} L ${fmt(c.x + 24 * dir)} ${fmt(c.y)} ` +
              `M ${fmt(c.x + 17 * dir)} ${fmt(c.y - 6)} L ${fmt(c.x + 24 * dir)} ${fmt(c.y)} L ${fmt(c.x + 17 * dir)} ${fmt(c.y + 6)}`;
          }
        }
        return { shapeD: pathD, fillOpacity: 0, accentD, accentStroke: color };
      }

      case 'sunPendulum': {
        const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.default);
        const arm = item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default;
        const maxA = item.maxAngle ?? CUSTOM_ITEM_BOUNDS.sunPendulumMaxAngle.default;
        const piv = this.project(item.x, py);
        const leftBob = this.project(item.x - Math.sin(maxA) * arm, py + Math.cos(maxA) * arm);
        const rightBob = this.project(item.x + Math.sin(maxA) * arm, py + Math.cos(maxA) * arm);
        if (!piv || !leftBob || !rightBob) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(piv.x)} ${fmt(piv.y)} L ${fmt(leftBob.x)} ${fmt(leftBob.y)} M ${fmt(piv.x)} ${fmt(piv.y)} L ${fmt(rightBob.x)} ${fmt(rightBob.y)}`;
        const accentD = `M ${fmt(leftBob.x)} ${fmt(leftBob.y)} Q ${fmt(piv.x)} ${fmt(Math.max(leftBob.y, rightBob.y) + 34)} ${fmt(rightBob.x)} ${fmt(rightBob.y)}`;
        return { shapeD, fillOpacity: 0, accentD, accentDash: '5 4', accentStroke: GOLD };
      }

      case 'solarPrism': {
        const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.solarPrismYOffset.default);
        const range = item.range ?? CUSTOM_ITEM_BOUNDS.solarPrismRange.default;
        const a1 = item.minAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.minDefault;
        const a2 = item.maxAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.maxDefault;
        const piv = this.project(item.x, py);
        const p1 = this.project(item.x + Math.cos(a1) * range, py + Math.sin(a1) * range);
        const p2 = this.project(item.x + Math.cos(a2) * range, py + Math.sin(a2) * range);
        if (!piv || !p1 || !p2) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(piv.x)} ${fmt(piv.y)} L ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)} Z`;
        return { shapeD, fillOpacity: 0.16, accentD: `M ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)}`, accentDash: '5 4', accentStroke: '#fde047' };
      }

      case 'avalanche': {
        const trigX = item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default);
        const runX = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default);
        const pS = this.project(item.x, gy - 26);
        const pT = this.project(trigX, sampleSurfaceY(surface, trigX));
        const pR = this.project(runX, sampleSurfaceY(surface, runX));
        if (!pS || !pT || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(pS.x)} ${fmt(pS.y)} L ${fmt(pR.x)} ${fmt(pR.y - 20)}`;
        const accentD = `M ${fmt(pT.x)} ${fmt(pT.y)} L ${fmt(pT.x)} ${fmt(pT.y - 42)}`;
        return { shapeD, fillOpacity: 0, accentD, accentDash: '6 4', accentStroke: '#bae6fd' };
      }

      case 'snowballPatch': {
        const runX = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default);
        const pS = this.project(item.x, gy - 4);
        const pR = this.project(runX, sampleSurfaceY(surface, runX) - 4);
        if (!pS || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
        return { shapeD: `M ${fmt(pS.x)} ${fmt(pS.y)} L ${fmt(pR.x)} ${fmt(pR.y)}`, fillOpacity: 0, accentD: `M ${fmt(pR.x)} ${fmt(pR.y - 16)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`, accentStroke: color };
      }

      case 'starlightDome': {
        const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default);
        const r = item.radius ?? CUSTOM_ITEM_BOUNDS.starlightDomeRadius.default;
        const c = this.project(item.x, py);
        const edge = this.project(item.x + r, py);
        if (!c || !edge) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const rpx = Math.max(12, Math.abs(edge.x - c.x));
        const shapeD = `M ${fmt(c.x - rpx)} ${fmt(c.y)} A ${fmt(rpx)} ${fmt(rpx)} 0 1 0 ${fmt(c.x + rpx)} ${fmt(c.y)} A ${fmt(rpx)} ${fmt(rpx)} 0 1 0 ${fmt(c.x - rpx)} ${fmt(c.y)}`;
        return { shapeD, fillOpacity: 0.16, accentD: '', accentStroke: '#c7d2fe' };
      }

      case 'sunFlare': {
        const hw = item.halfWidth ?? CUSTOM_ITEM_BOUNDS.sunFlareHalfWidth.default;
        const h = item.height ?? CUSTOM_ITEM_BOUNDS.sunFlareHeight.default;
        const bl = this.project(item.x - hw, gy);
        const br = this.project(item.x + hw, gy);
        const tl = this.project(item.x - hw, gy - h);
        const tr = this.project(item.x + hw, gy - h);
        if (!bl || !br || !tl || !tr) return { shapeD: '', fillOpacity: 0, accentD: '' };
        return { shapeD: `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} Z`, fillOpacity: 0.2, accentD: '', accentStroke: '#fed7aa' };
      }

      case 'rubberStamp': {
        const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.rubberStampWidth.default) * 0.5;
        const py = gy - (item.hoverHeight ?? CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.default);
        const tl = this.project(item.x - hw, py - 14);
        const tr = this.project(item.x + hw, py - 14);
        const bl = this.project(item.x - hw, gy);
        const br = this.project(item.x + hw, gy);
        if (!tl || !tr || !bl || !br) return { shapeD: '', fillOpacity: 0, accentD: '' };
        const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(tr.x)} ${fmt(tl.y + 18)} L ${fmt(tl.x)} ${fmt(tl.y + 18)} Z`;
        const accentD = `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y + 18)} M ${fmt(br.x)} ${fmt(br.y)} L ${fmt(tr.x)} ${fmt(tr.y + 18)}`;
        return { shapeD, fillOpacity: 0.35, accentD, accentDash: '4 4', accentStroke: '#fda4af' };
      }

      case 'soulTube': {
        const rx = item.x + (item.rejectOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultX);
        const ry = gy + (item.rejectOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultY);
        const ex = item.x + (item.expressOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultX);
        const ey = gy + (item.expressOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultY);
        const base = this.project(item.x, gy - 50);
        const pRej = this.project(rx, ry);
        const pExp = this.project(ex, ey);
        if (!base) return { shapeD: '', fillOpacity: 0, accentD: '' };
        let accentD = '';
        if (pRej) accentD += `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(pRej.x)} ${fmt(pRej.y)} `;
        if (pExp) accentD += `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(pExp.x)} ${fmt(pExp.y)}`;
        return { shapeD: '', fillOpacity: 0, accentD, accentDash: '5 4', accentStroke: '#c4b5fd' };
      }

      case 'sign':
      case 'checkpoint':
      case 'prop': {
        const base = this.project(item.x, gy);
        const top = this.project(item.x, gy - (item.kind === 'prop' ? 32 : 54));
        if (!base || !top) return { shapeD: '', fillOpacity: 0, accentD: '' };
        return { shapeD: `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(top.x)} ${fmt(top.y)}`, fillOpacity: 0, accentD: '' };
      }

      case 'triggerPad': {
        const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.triggerPadWidth.default) * 0.5;
        const l = this.project(item.x - hw, gy - 4);
        const r = this.project(item.x + hw, gy - 4);
        if (!l || !r) return { shapeD: '', fillOpacity: 0, accentD: '' };
        return { shapeD: `M ${fmt(l.x)} ${fmt(l.y)} L ${fmt(r.x)} ${fmt(r.y)}`, fillOpacity: 0.4, accentD: '', accentStroke: LINK_PINK };
      }

      case 'split': {
        const base = this.project(item.x, gy);
        const top = this.project(item.x, gy - 200);
        if (!base || !top) return { shapeD: '', fillOpacity: 0, accentD: '' };
        return {
          shapeD: '',
          fillOpacity: 0,
          accentD: `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(top.x)} ${fmt(top.y)}`,
          accentDash: '6 5',
          accentStroke: GOLD,
        };
      }
    }
  }

  // ── SECONDARY HANDLES FOR SELECTED ITEM ─────────────────────────────────────

  private ensureHandles(count: number): void {
    while (this.handlePool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const shape = svgEl('path', {
        fill: CREAM,
        stroke: INK,
        'stroke-width': '2',
      });
      const label = svgEl('text', {
        fill: CREAM,
        stroke: INK,
        'stroke-width': '2.5',
        'paint-order': 'stroke',
        'font-size': '9.5',
        'font-weight': '800',
        'text-anchor': 'middle',
      });
      group.append(shape, label);
      this.layerHandles.appendChild(group);
      this.handlePool.push({ group, shape, label });
    }
  }

  private computeHandles(item: CustomItem, surface: readonly Pt[]): HandleSpec[] {
    const specs: HandleSpec[] = [];
    const gy = sampleSurfaceY(surface, item.x);

    const push = (
      kind: HandleKind,
      wx: number,
      wy: number,
      cursor: string,
      shape: 'square' | 'diamond' | 'circle',
      label: string,
    ) => {
      const sp = this.project(wx, wy);
      if (!sp) return;
      specs.push({ kind, itemId: item.id, wx, wy, sx: sp.x, sy: sp.y, cursor, shape, label });
    };

    switch (item.kind) {
      case 'pond':
      case 'chasm':
      case 'lavaPit':
      case 'quicksand': {
        const hw = item.width * 0.5;
        const yL = sampleSurfaceY(surface, item.x - hw);
        const yR = sampleSurfaceY(surface, item.x + hw);
        const topY = item.kind === 'chasm' ? (yL + yR) * 0.5 : Math.max(yL, yR);
        push('width-left', item.x - hw, topY, 'ew-resize', 'square', '');
        push('width-right', item.x + hw, topY, 'ew-resize', 'square', '');
        push('depth', item.x, Math.max(yL, yR) + item.depth, 'ns-resize', 'diamond', 'D');
        break;
      }

      case 'bear':
      case 'goat':
      case 'dustDevil':
      case 'hallMonitor': {
        const fallback =
          item.kind === 'bear'
            ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault
            : item.kind === 'goat'
              ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault
              : item.kind === 'dustDevil'
                ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault
                : CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault;
        const hw = item.patrolHalfWidth ?? fallback;
        const yOff = item.kind === 'hallMonitor' ? (item.yOffset ?? CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.default) : 0;
        push('patrol-left', item.x - hw, sampleSurfaceY(surface, item.x - hw) + yOff, 'ew-resize', 'square', '');
        push('patrol-right', item.x + hw, sampleSurfaceY(surface, item.x + hw) + yOff, 'ew-resize', 'square', '');
        break;
      }

      case 'beehive': {
        const h = item.height ?? BEEHIVE.hangHeight;
        push('height', item.x, gy - h - 22, 'ns-resize', 'diamond', 'H');
        break;
      }

      case 'boulderZone':
      case 'snowballZone': {
        const hw = (item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default) * 0.5;
        push('trigger-left', item.x - hw, sampleSurfaceY(surface, item.x - hw), 'ew-resize', 'square', '');
        push('trigger-right', item.x + hw, sampleSurfaceY(surface, item.x + hw), 'ew-resize', 'square', '');
        const spawnX = item.x + (item.spawnOffsetX ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetX.default);
        const spawnY = sampleSurfaceY(surface, spawnX) + (item.spawnOffsetY ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetY.default);
        push('spawn', spawnX, spawnY, 'move', 'circle', 'SPAWN');
        break;
      }

      case 'lavaVent': {
        const trig = getLavaVentTriggerBounds(item);
        push('trigger-left', trig.fromX, sampleSurfaceY(surface, trig.fromX), 'ew-resize', 'square', 'L');
        push('trigger-right', trig.toX, sampleSurfaceY(surface, trig.toX), 'ew-resize', 'square', 'R');
        const tx = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
        push('target-x', tx, sampleSurfaceY(surface, tx), 'ew-resize', 'circle', 'AIM');
        break;
      }

      case 'fallingTree': {
        const h = item.height ?? TREE.height;
        const lean = item.leanDir ?? 1;
        push('height', item.x + lean * h * 0.14, gy - h, 'ns-resize', 'diamond', 'H');
        break;
      }

      case 'blowhole': {
        const h = item.height ?? BLOWHOLE.height;
        push('height', item.x, gy - h, 'ns-resize', 'diamond', 'H');
        break;
      }

      case 'crumbleBridge':
      case 'platform':
      case 'cornice': {
        const hw = item.width * 0.5;
        const py = gy + (item.kind === 'platform' ? item.yOffset : (item.yOffset ?? 0));
        push('width-left', item.x - hw, py + 6, 'ew-resize', 'square', '');
        push('width-right', item.x + hw, py + 6, 'ew-resize', 'square', '');
        push('yOffset', item.x, py - 24, 'ns-resize', 'diamond', 'Y');
        break;
      }

      case 'movingPlatform': {
        const hw = item.width * 0.5;
        const py = gy + item.yOffset;
        push('width-left', item.x - hw, py, 'ew-resize', 'square', '');
        push('width-right', item.x + hw, py, 'ew-resize', 'square', '');
        push('yOffset', item.x, py - 24, 'ns-resize', 'diamond', 'Y');
        push('endpoint-b', item.x + item.dx, py + item.dy, 'move', 'circle', 'END B');
        break;
      }

      case 'rotatingSlab': {
        const hl = item.length * 0.5;
        const py = gy + item.yOffset;
        push('length-left', item.x - hl, py, 'ew-resize', 'square', '');
        push('length-right', item.x + hl, py, 'ew-resize', 'square', '');
        push('yOffset', item.x, py - 26, 'ns-resize', 'diamond', 'Y');
        break;
      }

      case 'updraft': {
        const hw = (item.width ?? UPDRAFT.width) * 0.5;
        const h = item.height ?? UPDRAFT.height;
        push('width-left', item.x - hw, gy - h * 0.5, 'ew-resize', 'square', '');
        push('width-right', item.x + hw, gy - h * 0.5, 'ew-resize', 'square', '');
        push('height', item.x, gy - h, 'ns-resize', 'diamond', 'H');
        break;
      }

      case 'mushroom': {
        const rad = item.radius ?? MUSHROOM.radius;
        push('radius', item.x + rad, gy - 14, 'ew-resize', 'square', 'R');
        break;
      }

      case 'iceZone':
      case 'windZone':
      case 'powderZone':
      case 'screeZone': {
        const hw = item.width * 0.5;
        push('width-left', item.x - hw, sampleSurfaceY(surface, item.x - hw) - 4, 'ew-resize', 'square', '');
        push('width-right', item.x + hw, sampleSurfaceY(surface, item.x + hw) - 4, 'ew-resize', 'square', '');
        break;
      }

      case 'triggerPad': {
        const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.triggerPadWidth.default) * 0.5;
        push('width-left', item.x - hw, gy - 4, 'ew-resize', 'square', '');
        push('width-right', item.x + hw, gy - 4, 'ew-resize', 'square', '');
        break;
      }

      case 'avalanche': {
        const tx = item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default);
        const rx = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default);
        push('trigger-point', tx, sampleSurfaceY(surface, tx) - 24, 'ew-resize', 'circle', 'TRIG');
        push('runout', rx, sampleSurfaceY(surface, rx) - 18, 'ew-resize', 'circle', 'END');
        break;
      }

      case 'snowballPatch': {
        const rx = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default);
        push('runout', rx, sampleSurfaceY(surface, rx) - 12, 'ew-resize', 'circle', 'END');
        break;
      }

      case 'starlightDome': {
        const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default);
        const r = item.radius ?? CUSTOM_ITEM_BOUNDS.starlightDomeRadius.default;
        push('radius', item.x + r, py, 'ew-resize', 'square', 'R');
        break;
      }

      case 'sunFlare': {
        const h = item.height ?? CUSTOM_ITEM_BOUNDS.sunFlareHeight.default;
        push('height', item.x, gy - h, 'ns-resize', 'diamond', 'H');
        break;
      }

      case 'rubberStamp': {
        const hh = item.hoverHeight ?? CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.default;
        const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.rubberStampWidth.default) * 0.5;
        push('height', item.x, gy - hh - 26, 'ns-resize', 'diamond', 'H');
        push('width-right', item.x + hw, gy - hh, 'ew-resize', 'square', '');
        break;
      }

      case 'soulTube': {
        const rx = item.x + (item.rejectOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultX);
        const ry = gy + (item.rejectOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultY);
        const ex = item.x + (item.expressOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultX);
        const ey = gy + (item.expressOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultY);
        push('reject-exit', rx, ry, 'move', 'circle', 'REJ');
        push('express-exit', ex, ey, 'move', 'circle', 'EXP');
        break;
      }

      default:
        break;
    }

    return specs;
  }

  private renderHandles(doc: CustomLevelDoc): void {
    this.activeHandles.length = 0;

    if (this.tool === 'select' && this.selection.kind === 'item') {
      const selectedId = this.selection.id;
      const selected = doc.items.find((it) => it.id === selectedId);
      if (selected) {
        this.activeHandles = this.computeHandles(selected, doc.surface);
      }
    }

    this.ensureHandles(this.activeHandles.length);
    for (let i = 0; i < this.handlePool.length; i++) {
      const hv = this.handlePool[i];
      if (i >= this.activeHandles.length) {
        hv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const h = this.activeHandles[i];
      const isHovered = this.hover.kind === 'handle' && this.hover.handle.kind === h.kind;
      const isDragging = this.drag?.kind === 'handle' && this.drag.handleKind === h.kind;
      const r = isHovered || isDragging ? 7.5 : 6;

      hv.group.setAttribute('visibility', 'visible');
      hv.group.setAttribute('transform', `translate(${fmt(h.sx)},${fmt(h.sy)})`);

      if (h.shape === 'square') {
        hv.shape.setAttribute('d', `M ${fmt(-r)} ${fmt(-r)} L ${fmt(r)} ${fmt(-r)} L ${fmt(r)} ${fmt(r)} L ${fmt(-r)} ${fmt(r)} Z`);
      } else if (h.shape === 'diamond') {
        hv.shape.setAttribute('d', `M 0 ${fmt(-r - 1.5)} L ${fmt(r + 1.5)} 0 L 0 ${fmt(r + 1.5)} L ${fmt(-r - 1.5)} 0 Z`);
      } else {
        hv.shape.setAttribute('d', `M ${fmt(-r)} 0 A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(r)} 0 A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-r)} 0 Z`);
      }

      hv.shape.setAttribute('fill', isDragging || isHovered ? GOLD : CREAM);
      hv.shape.setAttribute('stroke', INK);

      hv.label.textContent = h.label;
      hv.label.setAttribute('y', '-13');
    }
  }

  // ── PLACEMENT GHOST CURSOR ──────────────────────────────────────────────────

  private renderGhost(doc: CustomLevelDoc): void {
    if (this.tool !== 'place' || !this.pointerClient || this.drag) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    const world = this.viewport.screenToWorld(this.pointerClient.x, this.pointerClient.y);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    const clampedX = Math.round(clamp(world.x, 40, doc.summitX - 40));
    const entry = getCatalogEntry(this.placeKind);
    const groundY = sampleSurfaceY(doc.surface, clampedX);
    const yOffset = Math.round(clamp(world.y - groundY, -360, 120));
    const previewItem = entry.create('__ghost__', clampedX, yOffset);
    const warning = getGhostWarning(previewItem, doc);
    const displayColor = warning ? DANGER : entry.color;

    const anchorWorld = getItemAnchor(previewItem, doc.surface);
    const anchorSp = this.project(anchorWorld.x, anchorWorld.y);
    const groundSp = this.project(previewItem.x, groundY);

    if (!anchorSp) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    this.ghostGroup.setAttribute('visibility', 'visible');

    if (groundSp && Math.abs(groundSp.y - anchorSp.y) > 4) {
      this.ghostGuide.setAttribute('visibility', 'visible');
      this.ghostGuide.setAttribute('x1', fmt(anchorSp.x));
      this.ghostGuide.setAttribute('y1', fmt(anchorSp.y));
      this.ghostGuide.setAttribute('x2', fmt(groundSp.x));
      this.ghostGuide.setAttribute('y2', fmt(groundSp.y));
    } else {
      this.ghostGuide.setAttribute('visibility', 'hidden');
    }

    const { shapeD } = this.buildItemPaths(previewItem, doc.surface, displayColor);
    this.ghostShape.setAttribute('d', shapeD);
    this.ghostShape.setAttribute('fill', displayColor);
    this.ghostShape.setAttribute('stroke', warning ? DANGER : CREAM);

    const pillW = Math.max(36, entry.badge.length * 8 + 16);
    const pillH = 22;
    this.ghostPill.setAttribute('x', fmt(anchorSp.x - pillW * 0.5));
    this.ghostPill.setAttribute('y', fmt(anchorSp.y - pillH * 0.5));
    this.ghostPill.setAttribute('width', fmt(pillW));
    this.ghostPill.setAttribute('height', fmt(pillH));
    this.ghostPill.setAttribute('fill', displayColor);

    this.ghostLabel.setAttribute('x', fmt(anchorSp.x));
    this.ghostLabel.setAttribute('y', fmt(anchorSp.y + 0.5));
    this.ghostLabel.textContent = entry.badge;

    this.ghostCoord.setAttribute('x', fmt(anchorSp.x));
    this.ghostCoord.setAttribute('y', fmt(anchorSp.y - 18));
    this.ghostCoord.setAttribute('fill', warning ? '#fecaca' : CREAM);
    this.ghostCoord.textContent = warning
      ? `⚠ ${warning}`
      : `${entry.shortLabel} · x ${Math.round(previewItem.x)}`;
  }

  // ── HIT TESTING ─────────────────────────────────────────────────────────────

  private hitTest(localX: number, localY: number): HoverTarget {
    if (!this.doc) return { kind: 'none' };

    if (this.tool === 'select') {
      let bestHandle: HandleSpec | null = null;
      let bestD2 = 15 * 15;
      for (const h of this.activeHandles) {
        const d2 = distSq(localX, localY, h.sx, h.sy);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestHandle = h;
        }
      }
      if (bestHandle) return { kind: 'handle', handle: bestHandle };
    }

    if (this.tool === 'terrain') {
      const nodeHit = this.hitTestNode(localX, localY, 15);
      if (nodeHit !== null) return { kind: 'node', index: nodeHit };
      if (this.hitTestSummit(localX, localY)) return { kind: 'summit' };
      const segHit = this.hitTestSegment(localX, localY, 15);
      if (segHit) return segHit;
      return { kind: 'none' };
    }

    if (this.tool === 'select') {
      if (this.hitTestSummit(localX, localY)) return { kind: 'summit' };
      const biomeHit = this.hitTestBiome(localX, localY);
      if (biomeHit) return { kind: 'biome', biome: biomeHit };
    }

    if (this.tool === 'select' || this.tool === 'erase') {
      const itemHit = this.hitTestItem(localX, localY);
      if (itemHit) return { kind: 'item', id: itemHit };
    }

    if (this.tool === 'select' || this.tool === 'erase') {
      const nodeHit = this.hitTestNode(localX, localY, 12);
      if (nodeHit !== null) return { kind: 'node', index: nodeHit };
    }

    return { kind: 'none' };
  }

  private hitTestBiome(localX: number, localY: number): BiomeKey | null {
    for (const key of ['alpineX', 'ridgeX'] as const) {
      const pb = this.projectedBiomes[key];
      if (!pb) continue;
      if (Math.abs(localX - pb.x) <= 28 && Math.abs(localY - pb.pillY) <= 12) return key;
    }
    return null;
  }

  private hitTestNode(localX: number, localY: number, radiusPx: number): number | null {
    let bestIdx: number | null = null;
    let bestD2 = radiusPx * radiusPx;
    for (let i = 0; i < this.projectedNodes.length; i++) {
      const sp = this.projectedNodes[i];
      if (!sp) continue;
      const d2 = distSq(localX, localY, sp.x, sp.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private hitTestSummit(localX: number, localY: number): boolean {
    if (!this.projectedSummit) return false;
    return distSq(localX, localY, this.projectedSummit.x + 24, this.projectedSummit.y) <= 32 * 32;
  }

  private hitTestItem(localX: number, localY: number): string | null {
    if (!this.doc) return null;
    let bestId: string | null = null;
    let bestD2 = 24 * 24;
    for (let i = this.doc.items.length - 1; i >= 0; i--) {
      const item = this.doc.items[i];
      const proj = this.projectedItems.get(item.id);
      if (!proj) continue;
      const d2 = distSq(localX, localY, proj.anchor.x, proj.anchor.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestId = item.id;
      }
    }
    if (bestId) return bestId;

    for (let i = this.doc.items.length - 1; i >= 0; i--) {
      const item = this.doc.items[i];
      const proj = this.projectedItems.get(item.id);
      if (!proj) continue;
      if (Math.abs(localX - proj.anchor.x) <= proj.halfWpx + 6 && Math.abs(localY - proj.anchor.y) <= 18) {
        return item.id;
      }
    }
    return null;
  }

  private hitTestSegment(localX: number, localY: number, maxDistPx: number): HoverTarget | null {
    if (!this.doc || this.doc.surface.length < 2) return null;
    let bestAfter = -1;
    let bestD2 = maxDistPx * maxDistPx;
    let bestScreen: ScreenPt = { x: 0, y: 0 };
    let bestT = 0.5;

    for (let i = 0; i < this.projectedNodes.length - 1; i++) {
      const a = this.projectedNodes[i];
      const b = this.projectedNodes[i + 1];
      if (!a || !b) continue;
      const res = closestPointOnSegment(localX, localY, a.x, a.y, b.x, b.y);
      if (res.t < 0.08 || res.t > 0.92) continue;
      if (res.d2 < bestD2) {
        bestD2 = res.d2;
        bestAfter = i;
        bestScreen = { x: res.x, y: res.y };
        bestT = res.t;
      }
    }

    if (bestAfter < 0) return null;
    const p0 = this.doc.surface[bestAfter];
    const p1 = this.doc.surface[bestAfter + 1];
    const worldPt: Pt = {
      x: Math.round(p0.x + (p1.x - p0.x) * bestT),
      y: Math.round(p0.y + (p1.y - p0.y) * bestT),
    };
    return { kind: 'segment', afterIndex: bestAfter, worldPt, screenPt: bestScreen };
  }

  private updateHover(): void {
    if (this.drag || !this.pointerClient || this.spaceHeld) {
      this.hover = { kind: 'none' };
      return;
    }
    const local = this.clientToLocal(this.pointerClient.x, this.pointerClient.y);
    this.hover = this.hitTest(local.x, local.y);
  }

  private updateCursor(): void {
    if (this.drag) {
      if (this.drag.kind === 'pan') {
        this.svg.style.cursor = 'grabbing';
      } else if (this.drag.kind === 'biome') {
        this.svg.style.cursor = 'ew-resize';
      } else if (this.drag.kind === 'handle') {
        const drag = this.drag;
        const h = this.activeHandles.find((spec) => spec.kind === drag.handleKind && spec.itemId === drag.itemId);
        this.svg.style.cursor = h?.cursor ?? 'grabbing';
      } else {
        this.svg.style.cursor = 'grabbing';
      }
      return;
    }
    if (this.spaceHeld) {
      this.svg.style.cursor = 'grab';
      return;
    }
    if (this.tool === 'place') {
      this.svg.style.cursor = 'crosshair';
      return;
    }
    switch (this.hover.kind) {
      case 'handle':
        this.svg.style.cursor = this.hover.handle.cursor;
        break;
      case 'biome':
        this.svg.style.cursor = 'ew-resize';
        break;
      case 'item':
      case 'node':
      case 'summit':
        this.svg.style.cursor = this.tool === 'erase' ? 'pointer' : 'grab';
        break;
      case 'segment':
        this.svg.style.cursor = 'copy';
        break;
      default:
        this.svg.style.cursor = 'default';
    }
  }

  // ── POINTER, TOUCH PINCH & KEYBOARD EVENTS ──────────────────────────────────

  private capturePointer(pointerId: number): void {
    try {
      this.svg.setPointerCapture(pointerId);
    } catch {
      // Synthetic PointerEvents in tests may not support capture.
    }
  }

  private releasePointer(pointerId: number): void {
    try {
      if (this.svg.hasPointerCapture(pointerId)) {
        this.svg.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore release errors for synthetic events.
    }
  }

  private getPinchMetrics(): { mid: ScreenPt; dist: number } | null {
    if (this.touchPoints.size < 2) return null;
    const it = this.touchPoints.values();
    const a = it.next().value!;
    const b = it.next().value!;
    return {
      mid: { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 },
      dist: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)),
    };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.visible || !this.doc) return;
    this.refreshRect();
    this.pointerClient = { x: e.clientX, y: e.clientY };

    if (e.pointerType === 'touch') {
      this.touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touchPoints.size >= 2) {
        const metrics = this.getPinchMetrics();
        if (metrics) {
          this.drag = null;
          this.lastPinchMid = metrics.mid;
          this.lastPinchDist = metrics.dist;
        }
        e.preventDefault();
        return;
      }
    }

    const local = this.clientToLocal(e.clientX, e.clientY);

    if (e.button === 1 || (e.button === 0 && this.spaceHeld)) {
      e.preventDefault();
      this.drag = {
        kind: 'pan',
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        moved: false,
        deselectOnClick: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (e.button === 2) {
      e.preventDefault();
      const nodeIdx = this.hitTestNode(local.x, local.y, 15);
      if (nodeIdx !== null) this.callbacks.onDeleteNode(nodeIdx);
      return;
    }

    if (e.button !== 0) return;

    if (this.tool === 'place') {
      e.preventDefault();
      const world = this.viewport.screenToWorld(e.clientX, e.clientY);
      if (world && Number.isFinite(world.x) && Number.isFinite(world.y)) {
        this.callbacks.onPlaceAt(this.placeKind, Math.round(world.x), Math.round(world.y));
      }
      return;
    }

    const hit = this.hitTest(local.x, local.y);

    if (this.tool === 'erase') {
      if (hit.kind === 'item') {
        e.preventDefault();
        this.callbacks.onDeleteItem(hit.id);
        return;
      }
      if (hit.kind === 'node') {
        e.preventDefault();
        this.callbacks.onDeleteNode(hit.index);
        return;
      }
      e.preventDefault();
      this.drag = { kind: 'pan', lastClientX: e.clientX, lastClientY: e.clientY, moved: false, deselectOnClick: false };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'handle') {
      e.preventDefault();
      const item = this.doc.items.find((it) => it.id === hit.handle.itemId);
      let origSpan = 0;
      let origOffset = 0;
      if (item) {
        if ('width' in item && typeof item.width === 'number') origSpan = item.width;
        else if (item.kind === 'rotatingSlab') origSpan = item.length;
        else if (item.kind === 'bear') origSpan = (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault) * 2;
        else if (item.kind === 'goat') origSpan = (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault) * 2;
        else if (item.kind === 'dustDevil') origSpan = (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault) * 2;
        else if (item.kind === 'hallMonitor') origSpan = (item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault) * 2;
        else if (item.kind === 'boulderZone' || item.kind === 'snowballZone') {
          origSpan = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default;
        } else if (item.kind === 'lavaVent') {
          const trig = getLavaVentTriggerBounds(item);
          origSpan = trig.width;
          origOffset = trig.center - item.x;
        }
      }
      this.drag = {
        kind: 'handle',
        handleKind: hit.handle.kind,
        itemId: hit.handle.itemId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
        origX: item?.x ?? 0,
        origSpan,
        origOffset,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'biome') {
      e.preventDefault();
      this.drag = { kind: 'biome', biome: hit.biome, startClientX: e.clientX, startClientY: e.clientY, moved: false };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'summit') {
      e.preventDefault();
      this.callbacks.onSelect({ kind: 'summit' });
      const world = this.viewport.screenToWorld(e.clientX, e.clientY);
      this.drag = {
        kind: 'summit',
        grabOffsetX: world ? world.x - this.doc.summitX : 0,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
        warnedClamp: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'item') {
      e.preventDefault();
      this.callbacks.onSelect({ kind: 'item', id: hit.id });
      const item = this.doc.items.find((it) => it.id === hit.id);
      const world = this.viewport.screenToWorld(e.clientX, e.clientY);
      if (item && world) {
        const anchor = getItemAnchor(item, this.doc.surface);
        this.drag = {
          kind: 'item',
          id: item.id,
          grabOffsetX: world.x - item.x,
          grabOffsetY: world.y - anchor.y,
          startClientX: e.clientX,
          startClientY: e.clientY,
          moved: false,
        };
        this.capturePointer(e.pointerId);
      }
      this.updateCursor();
      return;
    }

    if (hit.kind === 'node') {
      e.preventDefault();
      this.callbacks.onSelect({ kind: 'node', index: hit.index });
      this.drag = { kind: 'node', index: hit.index, startClientX: e.clientX, startClientY: e.clientY, moved: false };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'segment' && this.tool === 'terrain') {
      e.preventDefault();
      const prevCount = this.doc.surface.length;
      this.callbacks.onInsertNode(hit.afterIndex, hit.worldPt);
      if (!this.doc || this.doc.surface.length <= prevCount) return;
      const insertedIdx = this.selection.kind === 'node' ? this.selection.index : hit.afterIndex + 1;
      this.drag = { kind: 'node', index: insertedIdx, startClientX: e.clientX, startClientY: e.clientY, moved: false };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    e.preventDefault();
    this.drag = { kind: 'pan', lastClientX: e.clientX, lastClientY: e.clientY, moved: false, deselectOnClick: true };
    this.capturePointer(e.pointerId);
    this.updateCursor();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.visible || !this.doc) return;
    this.pointerClient = { x: e.clientX, y: e.clientY };

    if (e.pointerType === 'touch' && this.touchPoints.has(e.pointerId)) {
      this.touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touchPoints.size >= 2) {
        const metrics = this.getPinchMetrics();
        if (metrics && this.lastPinchMid && this.lastPinchDist > 0) {
          this.callbacks.onPanDelta(metrics.mid.x - this.lastPinchMid.x, metrics.mid.y - this.lastPinchMid.y);
          const ratio = metrics.dist / this.lastPinchDist;
          if (Math.abs(ratio - 1) > 0.005) {
            const deltaY = -Math.log(ratio) / 0.0012;
            this.callbacks.onZoomWheel(deltaY, metrics.mid.x, metrics.mid.y);
          }
          this.lastPinchMid = metrics.mid;
          this.lastPinchDist = metrics.dist;
        }
        return;
      }
    }

    if (!this.drag) return;

    if (this.drag.kind === 'pan') {
      const dx = e.clientX - this.drag.lastClientX;
      const dy = e.clientY - this.drag.lastClientY;
      if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
        if (Math.hypot(dx, dy) > 1.5) this.drag.moved = true;
        this.drag.lastClientX = e.clientX;
        this.drag.lastClientY = e.clientY;
        this.callbacks.onPanDelta(dx, dy);
      }
      return;
    }

    const dist = Math.hypot(e.clientX - this.drag.startClientX, e.clientY - this.drag.startClientY);
    if (!this.drag.moved && dist < 3) return;
    this.drag.moved = true;

    const world = this.viewport.screenToWorld(e.clientX, e.clientY);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) return;

    this.applyDragMutation(this.drag, world, false, e.altKey);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      this.touchPoints.delete(e.pointerId);
      if (this.touchPoints.size < 2) {
        this.lastPinchMid = null;
        this.lastPinchDist = 0;
      }
    }

    if (!this.drag) return;
    const finished = this.drag;
    this.drag = null;
    this.releasePointer(e.pointerId);

    if (finished.kind === 'pan') {
      if (!finished.moved && finished.deselectOnClick) {
        this.callbacks.onSelect({ kind: 'none' });
      }
      this.updateCursor();
      return;
    }

    if (finished.moved) {
      const world = this.viewport.screenToWorld(e.clientX, e.clientY);
      if (world && Number.isFinite(world.x) && Number.isFinite(world.y)) {
        this.applyDragMutation(finished, world, true, e.altKey);
      } else {
        this.callbacks.onMutate(() => {}, true);
      }
    }
    this.updateCursor();
  };

  private readonly onPointerLeave = (): void => {
    if (!this.drag) {
      this.pointerClient = null;
      this.hover = { kind: 'none' };
      this.ghostGroup.setAttribute('visibility', 'hidden');
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.visible) return;
    e.preventDefault();
    this.callbacks.onZoomWheel(e.deltaY, e.clientX, e.clientY);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (!this.visible) return;
    e.preventDefault();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.visible) return;
    if (e.code === 'Space' && !isEditableElement(e.target) && !isEditableElement(document.activeElement)) {
      e.preventDefault();
      this.spaceHeld = true;
      this.updateCursor();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      this.spaceHeld = false;
      this.updateCursor();
    }
  };

  private readonly onWindowBlur = (): void => {
    const active = this.drag;
    this.spaceHeld = false;
    this.drag = null;
    this.touchPoints.clear();
    this.lastPinchMid = null;
    if (active && active.kind !== 'pan' && active.moved) {
      this.callbacks.onMutate(() => {}, true);
    }
    this.updateCursor();
  };

  // ── DRAG MUTATION LOGIC ─────────────────────────────────────────────────────

  private applyDragMutation(
    drag: Exclude<ActiveDrag, { kind: 'pan' }>,
    world: Pt,
    commitHistory: boolean,
    symmetric: boolean,
  ): void {
    switch (drag.kind) {
      case 'node': {
        const idx = drag.index;
        this.callbacks.onMutate((doc) => {
          const pt = doc.surface[idx];
          if (!pt) return;
          const prev = doc.surface[idx - 1];
          const next = doc.surface[idx + 1];
          if (idx === 0) {
            pt.y = clamp(Math.round(world.y), 400, 6500);
          } else {
            const minX = prev ? prev.x + 25 : 0;
            const maxX = next ? next.x - 25 : doc.summitX + 480;
            pt.x = clamp(Math.round(world.x), minX, Math.max(minX, maxX));
            pt.y = clamp(Math.round(world.y), 400, 6500);
          }
        }, commitHistory);
        break;
      }

      case 'biome': {
        const key = drag.biome;
        this.callbacks.onMutate((doc) => {
          const curA = doc.biomes?.alpineX ?? Math.round(doc.summitX * 0.35);
          const curR = doc.biomes?.ridgeX ?? Math.round(doc.summitX * 0.7);
          const blend = doc.biomes?.blend;
          const rawX = snap(world.x, 20);
          if (key === 'alpineX') {
            const alpineX = clamp(rawX, 100, Math.max(100, curR - 100));
            doc.biomes = { alpineX, ridgeX: curR, ...(blend !== undefined ? { blend } : {}) };
          } else {
            const ridgeX = clamp(rawX, Math.min(doc.summitX - 60, curA + 100), doc.summitX - 60);
            doc.biomes = { alpineX: curA, ridgeX, ...(blend !== undefined ? { blend } : {}) };
          }
        }, commitHistory);
        break;
      }

      case 'summit': {
        const targetX = world.x - drag.grabOffsetX;
        this.callbacks.onMutate((doc) => {
          const minSafe = getMinSafeSummitX(doc);
          const requested = snap(targetX, 10);
          if (requested < minSafe && !drag.warnedClamp) {
            drag.warnedClamp = true;
            this.callbacks.onToast?.(`Summit stopped at x=${minSafe} so placed items stay safe.`);
          }
          doc.summitX = clamp(Math.max(requested, minSafe), CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength);
          const last = doc.surface[doc.surface.length - 1];
          if (last && last.x < doc.summitX) {
            last.x = doc.summitX;
          }
        }, commitHistory);
        break;
      }

      case 'item': {
        const targetX = world.x - drag.grabOffsetX;
        const targetY = world.y - drag.grabOffsetY;
        const id = drag.id;
        this.callbacks.onMutate((doc) => {
          const item = doc.items.find((it) => it.id === id);
          if (!item) return;
          item.x = clamp(Math.round(targetX), 0, doc.summitX);
          const gy = sampleSurfaceY(doc.surface, item.x);
          switch (item.kind) {
            case 'platform':
            case 'movingPlatform':
            case 'rotatingSlab':
              item.yOffset = clamp(snap(targetY - gy, 5), -480, -20);
              break;
            case 'crumbleBridge':
            case 'cornice': {
              const rawOffset = snap(targetY - gy, 5);
              item.yOffset = Math.abs(rawOffset) <= 14 ? 0 : clamp(rawOffset, -320, 60);
              break;
            }
            case 'beehive':
              item.height = clamp(snap(gy - targetY, 5), CUSTOM_ITEM_BOUNDS.beehiveHeight.min, CUSTOM_ITEM_BOUNDS.beehiveHeight.max);
              break;
            case 'sunPendulum':
              item.yOffset = clamp(snap(targetY - gy, 10), CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.min, CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.max);
              break;
            case 'solarPrism':
              item.yOffset = clamp(snap(targetY - gy, 10), CUSTOM_ITEM_BOUNDS.solarPrismYOffset.min, CUSTOM_ITEM_BOUNDS.solarPrismYOffset.max);
              break;
            case 'starlightDome':
              item.yOffset = clamp(snap(targetY - gy, 10), CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.min, CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.max);
              break;
            case 'hallMonitor':
              item.yOffset = clamp(snap(targetY - gy, 5), CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.min, CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.max);
              break;
            case 'rubberStamp':
              item.hoverHeight = clamp(snap(gy - targetY, 10), CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.min, CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.max);
              break;
            default:
              break;
          }
        }, commitHistory);
        break;
      }

      case 'handle': {
        this.callbacks.onMutate((doc) => {
          const item = doc.items.find((it) => it.id === drag.itemId);
          if (!item) return;
          const gy = sampleSurfaceY(doc.surface, item.x);
          this.mutateHandle(item, drag, world, gy, doc.surface, doc.summitX, symmetric);
        }, commitHistory);
        break;
      }
    }
  }

  private resizeSpanSingleEdge(
    origX: number,
    origSpan: number,
    isLeft: boolean,
    worldX: number,
    minW: number,
    maxW: number,
    step: number,
    summitX: number,
    symmetric: boolean,
  ): { x: number; width: number } {
    if (symmetric) {
      const w = clamp(snap(Math.abs(worldX - origX) * 2, step), minW, maxW);
      return { x: origX, width: w };
    }
    const anchor = isLeft ? origX + origSpan * 0.5 : origX - origSpan * 0.5;
    const rawW = isLeft ? anchor - worldX : worldX - anchor;
    const w = clamp(snap(rawW, step), minW, maxW);
    const nextX = isLeft ? anchor - w * 0.5 : anchor + w * 0.5;
    return { x: clamp(Math.round(nextX), 0, summitX), width: w };
  }

  private mutateHandle(
    item: CustomItem,
    drag: Extract<ActiveDrag, { kind: 'handle' }>,
    world: Pt,
    gy: number,
    surface: readonly Pt[],
    summitX: number,
    symmetric: boolean,
  ): void {
    const kind = drag.handleKind;
    const B = CUSTOM_ITEM_BOUNDS;
    switch (kind) {
      case 'width-left':
      case 'width-right': {
        const isLeft = kind === 'width-left';
        let minW = 60;
        let maxW = 600;
        let step = 10;
        if (item.kind === 'pond' || item.kind === 'chasm' || item.kind === 'lavaPit' || item.kind === 'quicksand') {
          minW = B.cutoutWidth.min; maxW = B.cutoutWidth.max;
        } else if (item.kind === 'crumbleBridge') {
          minW = B.crumbleBridgeWidth.min; maxW = B.crumbleBridgeWidth.max;
        } else if (item.kind === 'platform') {
          minW = B.platformWidth.min; maxW = B.platformWidth.max;
        } else if (item.kind === 'movingPlatform') {
          minW = B.movingPlatformWidth.min; maxW = B.movingPlatformWidth.max;
        } else if (item.kind === 'cornice') {
          minW = B.corniceWidth.min; maxW = B.corniceWidth.max;
        } else if (item.kind === 'updraft') {
          minW = B.updraftWidth.min; maxW = B.updraftWidth.max;
        } else if (item.kind === 'iceZone') {
          minW = B.iceZoneWidth.min; maxW = B.iceZoneWidth.max; step = 20;
        } else if (item.kind === 'windZone') {
          minW = B.windZoneWidth.min; maxW = B.windZoneWidth.max; step = 20;
        } else if (item.kind === 'powderZone') {
          minW = B.powderZoneWidth.min; maxW = B.powderZoneWidth.max; step = 20;
        } else if (item.kind === 'screeZone') {
          minW = B.screeZoneWidth.min; maxW = B.screeZoneWidth.max; step = 20;
        } else if (item.kind === 'rubberStamp') {
          minW = B.rubberStampWidth.min; maxW = B.rubberStampWidth.max; step = 8;
        } else if (item.kind === 'triggerPad') {
          minW = B.triggerPadWidth.min; maxW = B.triggerPadWidth.max; step = 4;
        } else {
          return;
        }
        const res = this.resizeSpanSingleEdge(drag.origX, drag.origSpan, isLeft, world.x, minW, maxW, step, summitX, symmetric);
        if (item.kind === 'rubberStamp') {
          item.width = res.width;
        } else if (item.kind === 'movingPlatform') {
          item.width = res.width;
          item.x = res.x;
        } else if ('width' in item) {
          item.width = res.width;
          item.x = res.x;
        }
        break;
      }

      case 'depth': {
        if (item.kind === 'pond' || item.kind === 'chasm' || item.kind === 'lavaPit' || item.kind === 'quicksand') {
          const hw = item.width * 0.5;
          const topY = Math.max(sampleSurfaceY(surface, item.x - hw), sampleSurfaceY(surface, item.x + hw));
          const minDepth = item.kind === 'chasm' ? 120 : item.kind === 'pond' ? 50 : 60;
          item.depth = clamp(snap(world.y - topY, 10), minDepth, B.cutoutDepth.max);
        }
        break;
      }

      case 'height': {
        const rawH = gy - world.y;
        if (item.kind === 'beehive') {
          item.height = clamp(snap(rawH, 5), B.beehiveHeight.min, B.beehiveHeight.max);
        } else if (item.kind === 'fallingTree') {
          item.height = clamp(snap(rawH, 10), B.fallingTreeHeight.min, B.fallingTreeHeight.max);
        } else if (item.kind === 'blowhole') {
          item.height = clamp(snap(rawH, 20), B.blowholeHeight.min, B.blowholeHeight.max);
        } else if (item.kind === 'updraft') {
          item.height = clamp(snap(rawH, 20), B.updraftHeight.min, B.updraftHeight.max);
        } else if (item.kind === 'sunFlare') {
          item.height = clamp(snap(rawH, 20), B.sunFlareHeight.min, B.sunFlareHeight.max);
        } else if (item.kind === 'rubberStamp') {
          item.hoverHeight = clamp(snap(rawH, 10), B.rubberStampHoverHeight.min, B.rubberStampHoverHeight.max);
        }
        break;
      }

      case 'yOffset': {
        const raw = snap(world.y - gy, 5);
        if (item.kind === 'platform' || item.kind === 'movingPlatform') {
          item.yOffset = clamp(raw, B.platformYOffset.min, -20);
        } else if (item.kind === 'rotatingSlab') {
          item.yOffset = clamp(raw, B.rotatingSlabYOffset.min, -30);
        } else if (item.kind === 'crumbleBridge' || item.kind === 'cornice') {
          item.yOffset = Math.abs(raw) <= 14 ? 0 : clamp(raw, B.crumbleBridgeYOffset.min, B.crumbleBridgeYOffset.max);
        }
        break;
      }

      case 'patrol-left':
      case 'patrol-right': {
        if (item.kind === 'bear' || item.kind === 'goat' || item.kind === 'dustDevil' || item.kind === 'hallMonitor') {
          const res = this.resizeSpanSingleEdge(
            drag.origX,
            drag.origSpan,
            kind === 'patrol-left',
            world.x,
            B.patrolHalfWidth.min * 2,
            B.patrolHalfWidth.max * 2,
            10,
            summitX,
            symmetric,
          );
          item.x = res.x;
          item.patrolHalfWidth = Math.round(res.width * 0.5);
        }
        break;
      }

      case 'trigger-left':
      case 'trigger-right': {
        const isLeft = kind === 'trigger-left';
        if (item.kind === 'boulderZone' || item.kind === 'snowballZone') {
          const res = this.resizeSpanSingleEdge(
            drag.origX,
            drag.origSpan,
            isLeft,
            world.x,
            B.boulderTriggerWidth.min,
            B.boulderTriggerWidth.max,
            20,
            summitX,
            symmetric,
          );
          item.x = res.x;
          item.triggerWidth = res.width;
        } else if (item.kind === 'lavaVent') {
          const origCenter = drag.origX + drag.origOffset;
          const res = this.resizeSpanSingleEdge(
            origCenter,
            drag.origSpan,
            isLeft,
            world.x,
            B.lavaVentTriggerWidth.min,
            B.lavaVentTriggerWidth.max,
            20,
            summitX,
            symmetric,
          );
          item.triggerWidth = res.width;
          item.triggerOffsetX = clamp(Math.round(res.x - item.x), B.lavaVentTriggerOffsetX.min, B.lavaVentTriggerOffsetX.max);
        }
        break;
      }

      case 'length-left':
      case 'length-right': {
        if (item.kind === 'rotatingSlab') {
          const res = this.resizeSpanSingleEdge(
            drag.origX,
            drag.origSpan,
            kind === 'length-left',
            world.x,
            B.rotatingSlabLength.min,
            B.rotatingSlabLength.max,
            10,
            summitX,
            symmetric,
          );
          item.x = res.x;
          item.length = res.width;
        }
        break;
      }

      case 'radius': {
        if (item.kind === 'mushroom') {
          item.radius = clamp(snap(Math.abs(world.x - item.x), 2), B.mushroomRadius.min, B.mushroomRadius.max);
        } else if (item.kind === 'starlightDome') {
          item.radius = clamp(snap(Math.abs(world.x - item.x), 10), B.starlightDomeRadius.min, B.starlightDomeRadius.max);
        }
        break;
      }

      case 'endpoint-b': {
        if (item.kind === 'movingPlatform') {
          const yA = gy + item.yOffset;
          item.dx = clamp(snap(world.x - item.x, 10), B.movingPlatformDx.min, B.movingPlatformDx.max);
          item.dy = clamp(snap(world.y - yA, 10), B.movingPlatformDy.min, B.movingPlatformDy.max);
        }
        break;
      }

      case 'spawn': {
        if (item.kind === 'boulderZone' || item.kind === 'snowballZone') {
          const offsetX = clampNonZeroAbs(
            snap(world.x - item.x, 20),
            B.boulderSpawnOffsetX.min,
            B.boulderSpawnOffsetX.max,
            B.boulderSpawnOffsetX.minAbs,
          );
          const spawnGroundY = sampleSurfaceY(surface, item.x + offsetX);
          const offsetY = clamp(snap(world.y - spawnGroundY, 10), B.boulderSpawnOffsetY.min, B.boulderSpawnOffsetY.max);
          item.spawnOffsetX = offsetX;
          item.spawnOffsetY = offsetY;
        }
        break;
      }

      case 'target-x': {
        if (item.kind === 'lavaVent') {
          item.targetOffsetX = clamp(snap(world.x - item.x, 20), B.lavaVentTargetOffsetX.min, B.lavaVentTargetOffsetX.max);
        }
        break;
      }

      case 'trigger-point': {
        if (item.kind === 'avalanche') {
          item.triggerOffsetX = clamp(snap(world.x - item.x, 20), B.avalancheTriggerOffsetX.min, B.avalancheTriggerOffsetX.max);
        }
        break;
      }

      case 'runout': {
        if (item.kind === 'avalanche') {
          item.runoutOffsetX = clamp(snap(world.x - item.x, 20), B.avalancheRunoutOffsetX.min, B.avalancheRunoutOffsetX.max);
        } else if (item.kind === 'snowballPatch') {
          item.runoutOffsetX = clamp(snap(world.x - item.x, 20), B.snowballPatchRunoutOffsetX.min, B.snowballPatchRunoutOffsetX.max);
        }
        break;
      }

      case 'reject-exit': {
        if (item.kind === 'soulTube') {
          item.rejectOffsetX = clamp(snap(world.x - item.x, 20), B.soulTubeRejectOffset.minX, B.soulTubeRejectOffset.maxX);
          item.rejectOffsetY = clamp(snap(world.y - gy, 10), B.soulTubeRejectOffset.minY, B.soulTubeRejectOffset.maxY);
        }
        break;
      }

      case 'express-exit': {
        if (item.kind === 'soulTube') {
          item.expressOffsetX = clamp(snap(world.x - item.x, 20), B.soulTubeExpressOffset.minX, B.soulTubeExpressOffset.maxX);
          item.expressOffsetY = clamp(snap(world.y - gy, 10), B.soulTubeExpressOffset.minY, B.soulTubeExpressOffset.maxY);
        }
        break;
      }
    }
  }
}

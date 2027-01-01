import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  TRIGGERABLE_ITEM_KINDS,
  getTriggerPadTargets,
  sampleSurfaceY,
  type CustomItemKind,
  type CustomLevelDoc,
  type CustomPropKind,
} from '../sim/custom-level';
import type { Pt } from '../sim/level';
import { getCatalogEntry } from './catalog';
import { toggleTriggerPadTarget } from './trigger-links';
import {
  mutateHandle,
  type HandleSpec,
  type ScreenPt,
} from './gizmo-handles';
import {
  GizmoOverlayRenderer,
  type ActiveDrag,
  type BiomeKey,
  type GizmoOptions,
  type GizmoViewport,
  type HoverTarget,
} from './gizmo-render';
import {
  getEditorItemAnchor,
  getLavaVentTriggerBounds,
  getMinSafeSummitX,
} from './item-geometry';
export { getEditorItemAnchor, getEditorItemSpan, getGhostWarning, getMinSafeSummitX } from './item-geometry';
import {
  getSelectedItemIds,
  getSelectedNodeIndices,
  makeItemSelection,
  makeNodeSelection,
  type EditorSelection,
} from './selection';
export type { EditorSelection } from './selection';
import { applyTerrainBrushAt } from './terrain-brush';
import { canAdjustItemY as canAdjustItemYLocal, moveItemTo } from './operations';
import { DEFAULT_BRUSH, DEFAULT_REPEAT, DEFAULT_SNAP } from './settings';
import type { EditorTool } from './types';
import { SURFACE_Y_MAX, SURFACE_Y_MIN, clamp, isEditableElement, snap } from './utils';

export type { EditorTool } from './types';
export type { GizmoOptions, GizmoViewport } from './gizmo-render';

export interface GizmoCallbacks {
  onSelect: (sel: EditorSelection) => void;
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onPanDelta: (dxScreen: number, dyScreen: number) => void;
  onZoomWheel: (deltaY: number, clientX: number, clientY: number) => void;
  onPlaceAt: (kind: CustomItemKind, worldX: number, worldY: number, propKind?: CustomPropKind) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode: (index: number) => void;
  onInsertNode: (afterIndex: number, pt: Pt) => void;
  onRepeatPlace?: (
    kind: CustomItemKind,
    start: Pt,
    end: Pt,
    propKind?: CustomPropKind,
  ) => void;
  onPasteAt?: (worldX: number, worldY: number) => void;
  onToast?: (message: string) => void;
  onLinkingPadChange?: (padId: string | null) => void;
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

export class EditorGizmos {
  private readonly viewport: GizmoViewport;
  private readonly callbacks: GizmoCallbacks;
  private readonly overlay: GizmoOverlayRenderer;

  private doc: CustomLevelDoc | null = null;
  private tool: EditorTool = 'select';
  private placeKind: CustomItemKind = 'pond';
  private placePropKind: CustomPropKind = 'cairn';
  private selection: EditorSelection = { kind: 'none' };
  private visible = true;
  /** Active triggerPad id while click-to-wire pick mode is engaged. */
  linkingPadId: string | null = null;
  private options: GizmoOptions = {
    snap: { ...DEFAULT_SNAP },
    brush: { ...DEFAULT_BRUSH },
    repeat: { ...DEFAULT_REPEAT },
    repeatTemplate: null,
    prefab: null,
    clipboardPreview: null,
  };

  private pointerClient: ScreenPt | null = null;
  private spaceHeld = false;
  private drag: ActiveDrag | null = null;
  private hover: HoverTarget = { kind: 'none' };

  // Two-finger touch pinch/pan state.
  private readonly touchPoints = new Map<number, ScreenPt>();
  private lastPinchMid: ScreenPt | null = null;
  private lastPinchDist = 0;

  constructor(container: HTMLElement, viewport: GizmoViewport, callbacks: GizmoCallbacks) {
    this.viewport = viewport;
    this.callbacks = callbacks;
    this.overlay = new GizmoOverlayRenderer(container, viewport);

    const svg = this.overlay.svg;
    svg.addEventListener('pointerdown', this.onPointerDown);
    svg.addEventListener('pointermove', this.onPointerMove);
    svg.addEventListener('pointerup', this.onPointerUp);
    svg.addEventListener('pointercancel', this.onPointerUp);
    svg.addEventListener('pointerleave', this.onPointerLeave);
    svg.addEventListener('wheel', this.onWheel, { passive: false });
    svg.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  setState(
    doc: CustomLevelDoc,
    tool: EditorTool,
    placeKind: CustomItemKind,
    selection: EditorSelection,
    options?: Partial<GizmoOptions>,
    placePropKind?: CustomPropKind,
  ): void {
    this.doc = doc;
    this.tool = tool;
    this.placeKind = placeKind;
    if (placePropKind) this.placePropKind = placePropKind;
    this.selection = selection;
    if (options) this.setOptions(options);
  }

  setLinkingPadId(padId: string | null): void {
    this.linkingPadId = padId;
  }

  setOptions(options: Partial<GizmoOptions>): void {
    this.options = {
      snap: options.snap ? { ...options.snap } : this.options.snap,
      brush: options.brush ? { ...options.brush } : this.options.brush,
      repeat: options.repeat ? { ...options.repeat } : this.options.repeat,
      repeatTemplate:
        options.repeatTemplate !== undefined ? options.repeatTemplate : this.options.repeatTemplate,
      prefab: options.prefab !== undefined ? options.prefab : this.options.prefab,
      clipboardPreview:
        options.clipboardPreview !== undefined ? options.clipboardPreview : this.options.clipboardPreview,
    };
  }

  private snapRepeatPoint(pt: Pt, altKey: boolean, lockY?: number): Pt {
    const step = this.options.snap.enabled && !altKey && this.options.snap.step > 0 ? this.options.snap.step : 0;
    const x = step > 0 ? snap(pt.x, step) : Math.round(pt.x);
    const y = lockY !== undefined ? lockY : step > 0 ? snap(pt.y, step) : Math.round(pt.y);
    return { x, y };
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.overlay.svg.style.display = visible ? '' : 'none';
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
    const svg = this.overlay.svg;
    svg.removeEventListener('pointerdown', this.onPointerDown);
    svg.removeEventListener('pointermove', this.onPointerMove);
    svg.removeEventListener('pointerup', this.onPointerUp);
    svg.removeEventListener('pointercancel', this.onPointerUp);
    svg.removeEventListener('pointerleave', this.onPointerLeave);
    svg.removeEventListener('wheel', this.onWheel);
    svg.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.overlay.destroy();
    this.touchPoints.clear();
    this.doc = null;
  }

  render(): void {
    if (!this.visible || !this.doc) return;
    this.overlay.renderFrame({
      doc: this.doc,
      tool: this.tool,
      placeKind: this.placeKind,
      placePropKind: this.placePropKind,
      selection: this.selection,
      options: this.options,
      hover: this.hover,
      drag: this.drag,
      pointerClient: this.pointerClient,
      spaceHeld: this.spaceHeld,
      linkingPadId: this.linkingPadId,
    });
    this.updateHover();
    this.updateCursor();
  }

  // ── HIT TESTING ─────────────────────────────────────────────────────────────

  private hitTest(localX: number, localY: number): HoverTarget {
    if (!this.doc) return { kind: 'none' };

    if (this.tool === 'select') {
      let bestHandle: HandleSpec | null = null;
      let bestD2 = 15 * 15;
      for (const h of this.overlay.activeHandles) {
        const d2 = distSq(localX, localY, h.sx, h.sy);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestHandle = h;
        }
      }
      if (bestHandle) return { kind: 'handle', handle: bestHandle };
    }

    if (this.tool === 'terrain') {
      if (this.options.brush.mode !== 'nodes') {
        if (this.hitTestSummit(localX, localY)) return { kind: 'summit' };
        return { kind: 'none' };
      }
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
      const pb = this.overlay.projectedBiomes[key];
      if (!pb) continue;
      if (Math.abs(localX - pb.x) <= 28 && Math.abs(localY - pb.pillY) <= 12) return key;
    }
    return null;
  }

  private hitTestNode(localX: number, localY: number, radiusPx: number): number | null {
    let bestIdx: number | null = null;
    let bestD2 = radiusPx * radiusPx;
    for (let i = 0; i < this.overlay.projectedNodes.length; i++) {
      const sp = this.overlay.projectedNodes[i];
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
    if (!this.overlay.projectedSummit) return false;
    return distSq(localX, localY, this.overlay.projectedSummit.x + 24, this.overlay.projectedSummit.y) <= 32 * 32;
  }

  private hitTestItem(localX: number, localY: number): string | null {
    if (!this.doc) return null;
    let bestId: string | null = null;
    let bestD2 = 24 * 24;
    for (let i = this.doc.items.length - 1; i >= 0; i--) {
      const item = this.doc.items[i];
      const proj = this.overlay.projectedItems.get(item.id);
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
      const proj = this.overlay.projectedItems.get(item.id);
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

    for (let i = 0; i < this.overlay.projectedNodes.length - 1; i++) {
      const a = this.overlay.projectedNodes[i];
      const b = this.overlay.projectedNodes[i + 1];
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
    const local = this.overlay.clientToLocal(this.pointerClient.x, this.pointerClient.y);
    this.hover = this.hitTest(local.x, local.y);
  }

  private updateCursor(): void {
    if (this.drag) {
      if (this.drag.kind === 'pan') {
        this.overlay.svg.style.cursor = 'grabbing';
      } else if (this.drag.kind === 'biome') {
        this.overlay.svg.style.cursor = 'ew-resize';
      } else if (this.drag.kind === 'handle') {
        const drag = this.drag;
        const h = this.overlay.activeHandles.find((spec) => spec.kind === drag.handleKind && spec.itemId === drag.itemId);
        this.overlay.svg.style.cursor = h?.cursor ?? 'grabbing';
      } else if (this.drag.kind === 'brush' || this.drag.kind === 'repeat' || this.drag.kind === 'marquee') {
        this.overlay.svg.style.cursor = 'crosshair';
      } else {
        this.overlay.svg.style.cursor = 'grabbing';
      }
      return;
    }
    if (this.spaceHeld) {
      this.overlay.svg.style.cursor = 'grab';
      return;
    }
    if (this.linkingPadId) {
      this.overlay.svg.style.cursor = 'crosshair';
      return;
    }
    if (this.tool === 'place' || this.tool === 'repeat') {
      this.overlay.svg.style.cursor = 'crosshair';
      return;
    }
    if (this.tool === 'terrain' && this.options.brush.mode !== 'nodes') {
      this.overlay.svg.style.cursor = 'crosshair';
      return;
    }
    switch (this.hover.kind) {
      case 'handle':
        this.overlay.svg.style.cursor = this.hover.handle.cursor;
        break;
      case 'biome':
        this.overlay.svg.style.cursor = 'ew-resize';
        break;
      case 'item':
      case 'node':
      case 'summit':
        this.overlay.svg.style.cursor = this.tool === 'erase' ? 'pointer' : 'grab';
        break;
      case 'segment':
        this.overlay.svg.style.cursor = 'copy';
        break;
      default:
        this.overlay.svg.style.cursor = 'default';
    }
  }

  // ── POINTER, TOUCH PINCH & KEYBOARD EVENTS ──────────────────────────────────

  private capturePointer(pointerId: number): void {
    try {
      this.overlay.svg.setPointerCapture(pointerId);
    } catch {
      // Synthetic PointerEvents in tests may not support capture.
    }
  }

  private releasePointer(pointerId: number): void {
    try {
      if (this.overlay.svg.hasPointerCapture(pointerId)) {
        this.overlay.svg.releasePointerCapture(pointerId);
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
    this.overlay.refreshRect();
    this.pointerClient = { x: e.clientX, y: e.clientY };

    if (e.pointerType === 'touch') {
      this.touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touchPoints.size >= 2) {
        const metrics = this.getPinchMetrics();
        if (metrics) {
          const prev = this.drag;
          this.drag = null;
          if (prev && prev.kind !== 'pan' && prev.kind !== 'marquee' && prev.kind !== 'repeat' && (prev.moved || prev.kind === 'brush')) {
            this.callbacks.onMutate(() => {}, true);
          }
          this.lastPinchMid = metrics.mid;
          this.lastPinchDist = metrics.dist;
        }
        e.preventDefault();
        return;
      }
    }

    const local = this.overlay.clientToLocal(e.clientX, e.clientY);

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
      if (this.tool === 'terrain' && this.options.brush.mode === 'nodes') {
        const nodeIdx = this.hitTestNode(local.x, local.y, 15);
        if (nodeIdx !== null) this.callbacks.onDeleteNode(nodeIdx);
      }
      return;
    }

    if (e.button !== 0) return;

    const world = this.viewport.screenToWorld(e.clientX, e.clientY);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) return;

    if (this.linkingPadId) {
      e.preventDefault();
      const padId = this.linkingPadId;
      const pad = this.doc.items.find((it) => it.id === padId && it.kind === 'triggerPad');
      if (!pad || pad.kind !== 'triggerPad') {
        this.cancelLinking();
        return;
      }
      const hitId = this.hitTestItem(local.x, local.y);
      const target = hitId ? this.doc.items.find((it) => it.id === hitId) : null;
      if (target && TRIGGERABLE_ITEM_KINDS.has(target.kind)) {
        const targetId = target.id;
        const currentTargets = getTriggerPadTargets(pad);
        const wasLinked = currentTargets.includes(targetId);
        const atLimit = !wasLinked && currentTargets.length >= 12;
        this.callbacks.onMutate((doc) => {
          const livePad = doc.items.find((it) => it.id === padId && it.kind === 'triggerPad');
          if (livePad && livePad.kind === 'triggerPad') toggleTriggerPadTarget(livePad, targetId);
        }, true);
        const label = getCatalogEntry(target.kind).shortLabel;
        if (atLimit) this.callbacks.onToast?.('Trigger pad limit reached (12 targets).');
        else if (wasLinked) this.callbacks.onToast?.(`Unlinked from ${label}`);
        else this.callbacks.onToast?.(`Linked to ${label}`);
        return;
      }
      if (!target) {
        this.cancelLinking();
        return;
      }
      this.callbacks.onToast?.('Only triggerable items can be linked.');
      return;
    }

    // Pending paste placement (Ctrl+Shift+V) commits at the click position.
    if (this.options.clipboardPreview && this.tool !== 'repeat') {
      e.preventDefault();
      this.callbacks.onPasteAt?.(world.x, world.y);
      return;
    }

    if (this.tool === 'place') {
      e.preventDefault();
      this.callbacks.onPlaceAt(
        this.placeKind,
        Math.round(world.x),
        Math.round(world.y),
        this.placeKind === 'prop' ? this.placePropKind : undefined,
      );
      return;
    }

    if (this.tool === 'repeat') {
      e.preventDefault();
      const snappedStart = this.snapRepeatPoint(world, e.altKey);
      this.drag = {
        kind: 'repeat',
        start: snappedStart,
        current: { ...snappedStart },
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (this.tool === 'terrain' && this.options.brush.mode !== 'nodes') {
      e.preventDefault();
      const targetY = sampleSurfaceY(this.doc.surface, world.x);
      const brush = { ...this.options.brush };
      this.drag = {
        kind: 'brush',
        mode: brush.mode,
        targetY,
        lastWorld: { x: world.x, y: world.y },
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      this.callbacks.onMutate((doc) => {
        applyTerrainBrushAt(doc, brush, world.x, targetY);
      }, false);
      this.capturePointer(e.pointerId);
      this.updateCursor();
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
      if (item?.locked) {
        this.callbacks.onToast?.('Locked — unlock in the Inspector to resize it.');
        this.updateCursor();
        return;
      }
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
      this.drag = {
        kind: 'summit',
        grabOffsetX: world.x - this.doc.summitX,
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
      const item = this.doc.items.find((it) => it.id === hit.id);
      if (!item) return;
      if (e.shiftKey) {
        const cur = getSelectedItemIds(this.selection);
        const next = cur.includes(item.id) ? cur.filter((id) => id !== item.id) : [...cur, item.id];
        this.callbacks.onSelect(makeItemSelection(next));
        return;
      }
      const cur = getSelectedItemIds(this.selection);
      const targetIds = cur.includes(item.id) && cur.length > 1 ? cur : [item.id];
      if (targetIds.length === 1 && targetIds[0] === item.id) {
        this.callbacks.onSelect({ kind: 'item', id: item.id });
      } else if (!cur.includes(item.id)) {
        this.callbacks.onSelect({ kind: 'item', id: item.id });
      }
      const selectionIds = cur.includes(item.id) && cur.length > 1 ? cur : [item.id];
      if (item.locked) {
        this.callbacks.onToast?.('Locked — unlock in the Inspector to move it.');
        this.updateCursor();
        return;
      }
      const dragItems: { id: string; offsetX: number; offsetY: number; anchor: Pt }[] = [];
      for (const id of selectionIds) {
        const sel = this.doc.items.find((it) => it.id === id);
        if (!sel || sel.locked) continue;
        const anchor = getEditorItemAnchor(sel, this.doc.surface);
        dragItems.push({
          id: sel.id,
          offsetX: world.x - sel.x,
          offsetY: world.y - anchor.y,
          anchor,
        });
      }
      if (dragItems.length === 0) {
        this.updateCursor();
        return;
      }
      const primary = dragItems.find((d) => d.id === item.id) ?? dragItems[0];
      this.drag = {
        kind: 'item',
        id: item.id,
        items: dragItems,
        primaryId: primary.id,
        primaryX: this.doc.items.find((it) => it.id === primary.id)?.x ?? item.x,
        primaryAnchorY: primary.anchor.y,
        startWorld: { x: world.x, y: world.y },
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'node') {
      e.preventDefault();
      const cur = getSelectedNodeIndices(this.selection);
      if (e.shiftKey) {
        const next = cur.includes(hit.index) ? cur.filter((i) => i !== hit.index) : [...cur, hit.index];
        this.callbacks.onSelect(makeNodeSelection(next));
        return;
      }
      const selectionIndices = cur.includes(hit.index) && cur.length > 1 ? cur : [hit.index];
      if (selectionIndices.length === 1) {
        this.callbacks.onSelect({ kind: 'node', index: hit.index });
      } else if (!cur.includes(hit.index)) {
        this.callbacks.onSelect({ kind: 'node', index: hit.index });
      }
      const origins = selectionIndices
        .map((index) => ({ index, pt: this.doc!.surface[index] }))
        .filter((entry) => Boolean(entry.pt))
        .map((entry) => ({ index: entry.index, x: entry.pt.x, y: entry.pt.y }));
      this.drag = {
        kind: 'node',
        index: hit.index,
        indices: selectionIndices,
        origins,
        startWorld: { x: world.x, y: world.y },
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    if (hit.kind === 'segment' && this.tool === 'terrain') {
      e.preventDefault();
      const prevCount = this.doc.surface.length;
      this.callbacks.onInsertNode(hit.afterIndex, hit.worldPt);
      if (!this.doc || this.doc.surface.length <= prevCount) return;
      const insertedIdx = this.selection.kind === 'node' ? this.selection.index : this.selection.kind === 'nodes' ? this.selection.indices[0] ?? hit.afterIndex + 1 : hit.afterIndex + 1;
      const pt = this.doc.surface[insertedIdx];
      this.drag = {
        kind: 'node',
        index: insertedIdx,
        indices: [insertedIdx],
        origins: pt ? [{ index: insertedIdx, x: pt.x, y: pt.y }] : [],
        startWorld: { x: world.x, y: world.y },
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }

    e.preventDefault();
    if (this.tool === 'select' && e.pointerType !== 'touch') {
      this.drag = {
        kind: 'marquee',
        startLocal: local,
        currentLocal: local,
        additive: e.shiftKey,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      this.capturePointer(e.pointerId);
      this.updateCursor();
      return;
    }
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
    if (this.drag.kind === 'marquee') {
      if (dist >= 3) this.drag.moved = true;
      this.drag.currentLocal = this.overlay.clientToLocal(e.clientX, e.clientY);
      return;
    }

    const world = this.viewport.screenToWorld(e.clientX, e.clientY);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) return;

    if (this.drag.kind === 'repeat') {
      if (dist < 3 && !this.drag.moved) return;
      this.drag.moved = true;
      const lockY = e.shiftKey && this.options.repeat.align === 'line' ? this.drag.start.y : undefined;
      this.drag.current = this.snapRepeatPoint(world, e.altKey, lockY);
      return;
    }

    if (this.drag.kind === 'brush') {
      const brush = { ...this.options.brush };
      const radius = Math.max(16, brush.radius);
      const dx = world.x - this.drag.lastWorld.x;
      const dy = world.y - this.drag.lastWorld.y;
      const d = Math.hypot(dx, dy);
      const minStep = Math.max(4, radius * 0.06);
      if (d < minStep) return;
      this.drag.moved = true;
      const targetY = this.drag.targetY;
      const mode = this.drag.mode;
      const steps = Math.max(1, Math.min(12, Math.ceil(d / Math.max(8, radius * 0.25))));
      const fromX = this.drag.lastWorld.x;
      for (let i = 1; i <= steps; i++) {
        const x = fromX + (dx * i) / steps;
        this.callbacks.onMutate((doc) => {
          applyTerrainBrushAt(doc, { ...brush, mode }, x, targetY);
        }, false);
      }
      this.drag.lastWorld = { x: world.x, y: world.y };
      return;
    }

    if (!this.drag.moved && dist < 3) return;
    this.drag.moved = true;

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
    const cancelled = e.type === 'pointercancel';
    const finished = this.drag;
    this.drag = null;
    this.releasePointer(e.pointerId);

    if (finished.kind === 'pan') {
      if (!cancelled && !finished.moved && finished.deselectOnClick) {
        this.callbacks.onSelect({ kind: 'none' });
      }
      this.updateCursor();
      return;
    }

    if (finished.kind === 'marquee') {
      if (cancelled) {
        this.updateCursor();
        return;
      }
      if (!finished.moved) {
        if (!finished.additive) this.callbacks.onSelect({ kind: 'none' });
        this.updateCursor();
        return;
      }
      const x1 = Math.min(finished.startLocal.x, finished.currentLocal.x);
      const x2 = Math.max(finished.startLocal.x, finished.currentLocal.x);
      const y1 = Math.min(finished.startLocal.y, finished.currentLocal.y);
      const y2 = Math.max(finished.startLocal.y, finished.currentLocal.y);
      const ids: string[] = [];
      if (this.doc) {
        for (const item of this.doc.items) {
          const proj = this.overlay.projectedItems.get(item.id);
          if (!proj) continue;
          const overlapX = proj.anchor.x + proj.halfWpx >= x1 && proj.anchor.x - proj.halfWpx <= x2;
          const overlapY = proj.anchor.y + 14 >= y1 && proj.anchor.y - 14 <= y2;
          if (overlapX && overlapY) ids.push(item.id);
        }
      }
      if (finished.additive) {
        const base = getSelectedItemIds(this.selection);
        const merged = [...new Set([...base, ...ids])];
        this.callbacks.onSelect(makeItemSelection(merged));
      } else {
        this.callbacks.onSelect(makeItemSelection(ids));
      }
      this.updateCursor();
      return;
    }

    if (finished.kind === 'repeat') {
      if (cancelled) {
        this.updateCursor();
        return;
      }
      const world = this.viewport.screenToWorld(e.clientX, e.clientY);
      const lockY = e.shiftKey && this.options.repeat.align === 'line' ? finished.start.y : undefined;
      const end = !finished.moved
        ? finished.start
        : world && Number.isFinite(world.x) && Number.isFinite(world.y)
          ? this.snapRepeatPoint(world, e.altKey, lockY)
          : finished.current;
      const propKind = this.placeKind === 'prop' ? this.placePropKind : undefined;
      if (this.callbacks.onRepeatPlace) {
        this.callbacks.onRepeatPlace(this.placeKind, finished.start, end, propKind);
      } else {
        this.callbacks.onPlaceAt(
          this.placeKind,
          Math.round(finished.start.x),
          Math.round(finished.start.y),
          propKind,
        );
      }
      this.updateCursor();
      return;
    }

    if (finished.kind === 'brush') {
      this.callbacks.onMutate(() => {}, true);
      this.updateCursor();
      return;
    }

    if (finished.moved) {
      const world = cancelled ? null : this.viewport.screenToWorld(e.clientX, e.clientY);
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
      this.overlay.hideGhost();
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
    if (e.target instanceof HTMLElement && e.target.closest('.ed-modal-overlay, .ed-modal-card, dialog')) return;
    if (e.key === 'Escape' && this.linkingPadId) {
      e.preventDefault();
      this.cancelLinking();
      return;
    }
    if (e.code === 'Space' && !isEditableElement(e.target) && !isEditableElement(document.activeElement)) {
      e.preventDefault();
      this.spaceHeld = true;
      this.updateCursor();
    }
  };

  private cancelLinking(): void {
    if (!this.linkingPadId) return;
    this.linkingPadId = null;
    this.callbacks.onLinkingPadChange?.(null);
    this.updateCursor();
  }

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
    this.lastPinchDist = 0;
    if (
      active &&
      active.kind !== 'pan' &&
      active.kind !== 'marquee' &&
      active.kind !== 'repeat' &&
      (active.moved || active.kind === 'brush')
    ) {
      this.callbacks.onMutate(() => {}, true);
    }
    this.updateCursor();
  };

  // ── DRAG MUTATION LOGIC ─────────────────────────────────────────────────────

  private applyDragMutation(
    drag: Exclude<ActiveDrag, { kind: 'pan' | 'marquee' | 'repeat' | 'brush' }>,
    world: Pt,
    commitHistory: boolean,
    modifier: boolean,
  ): void {
    switch (drag.kind) {
      case 'node': {
        const selectedSet = new Set(drag.indices);
        const snapStep = this.options.snap.enabled && !modifier ? this.options.snap.step : 0;
        let dx = world.x - drag.startWorld.x;
        let dy = world.y - drag.startWorld.y;
        const primaryOrigin = drag.origins.find((o) => o.index === drag.index) ?? drag.origins[0];
        if (primaryOrigin && snapStep > 0 && drag.index !== 0) {
          dx = Math.round((primaryOrigin.x + dx) / snapStep) * snapStep - primaryOrigin.x;
          dy = Math.round((primaryOrigin.y + dy) / snapStep) * snapStep - primaryOrigin.y;
        }
        this.callbacks.onMutate((doc) => {
          if (!doc.surface.length) return;
          // Clamp X so selected nodes stay between unselected neighbours and never reorder.
          let minDx = -Infinity;
          let maxDx = Infinity;
          let minDy = -Infinity;
          let maxDy = Infinity;
          for (const origin of drag.origins) {
            if (origin.index <= 0 || origin.index >= doc.surface.length - 1) {
              if (origin.index === 0) {
                minDx = Math.max(minDx, 0);
                maxDx = Math.min(maxDx, 0);
              }
            }
            if (origin.index > 0 && !selectedSet.has(origin.index - 1)) {
              const prev = doc.surface[origin.index - 1];
              if (prev) minDx = Math.max(minDx, prev.x + 25 - origin.x);
            }
            if (origin.index < doc.surface.length - 1 && !selectedSet.has(origin.index + 1)) {
              const next = doc.surface[origin.index + 1];
              if (next) maxDx = Math.min(maxDx, next.x - 25 - origin.x);
            }
            minDy = Math.max(minDy, SURFACE_Y_MIN - origin.y);
            maxDy = Math.min(maxDy, SURFACE_Y_MAX - origin.y);
          }
          const clampedDx = minDx <= maxDx ? clamp(dx, minDx, maxDx) : 0;
          const clampedDy = minDy <= maxDy ? clamp(dy, minDy, maxDy) : 0;
          for (const origin of drag.origins) {
            const pt = doc.surface[origin.index];
            if (!pt) continue;
            if (origin.index === 0) {
              pt.y = Math.round(clamp(origin.y + clampedDy, SURFACE_Y_MIN, SURFACE_Y_MAX));
            } else {
              pt.x = Math.round(clamp(origin.x + clampedDx, -320, doc.summitX + 480));
              pt.y = Math.round(clamp(origin.y + clampedDy, SURFACE_Y_MIN, SURFACE_Y_MAX));
            }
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
        const step = this.options.snap.enabled && !modifier && this.options.snap.step > 0 ? this.options.snap.step : 0;
        let dx = world.x - drag.startWorld.x;
        let dy = world.y - drag.startWorld.y;
        if (step > 0) {
          if (Math.abs(dx) > 1e-6) {
            dx = Math.round((drag.primaryX + dx) / step) * step - drag.primaryX;
          }
          const yOrigin = drag.items.find((d) => {
            const it = this.doc?.items.find((entry) => entry.id === d.id);
            return it ? canAdjustItemYLocal(it) : false;
          });
          if (yOrigin && Math.abs(dy) > 1e-6) {
            dy = Math.round((yOrigin.anchor.y + dy) / step) * step - yOrigin.anchor.y;
          }
        }
        const origins = drag.items.map((d) => ({
          id: d.id,
          x: drag.startWorld.x - d.offsetX,
          anchorY: d.anchor.y,
        }));
        this.callbacks.onMutate((doc) => {
          for (const origin of origins) {
            const item = doc.items.find((it) => it.id === origin.id);
            if (!item || item.locked) continue;
            moveItemTo(doc, item, origin.x + dx, origin.anchorY + dy, null);
          }
        }, commitHistory);
        break;
      }

      case 'handle': {
        this.callbacks.onMutate((doc) => {
          const item = doc.items.find((it) => it.id === drag.itemId);
          if (!item || item.locked) return;
          const gy = sampleSurfaceY(doc.surface, item.x);
          mutateHandle(item, drag, world, gy, doc.surface, doc.summitX, modifier);
        }, commitHistory);
        break;
      }
    }
  }

}

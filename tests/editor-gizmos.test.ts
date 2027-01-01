import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  createBlankCustomLevel,
  getTriggerPadTargets,
  sampleSurfaceY,
  type CustomItem,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { getCatalogEntry } from '../src/editor/catalog';
import { computeHandles, mutateHandle, resizeSpanSingleEdge } from '../src/editor/gizmo-handles';
import { EditorGizmos, type GizmoCallbacks, type GizmoViewport } from '../src/editor/gizmos';
import { buildRepeatItems, computeRepeatPositions } from '../src/editor/operations';
import type { EditorSelection } from '../src/editor/selection';
import { DEFAULT_BRUSH, DEFAULT_REPEAT, DEFAULT_SNAP } from '../src/editor/settings';
import { MAX_TRIGGER_PAD_TARGETS, toggleTriggerPadTarget } from '../src/editor/trigger-links';
import { SURFACE_Y_MAX, SURFACE_Y_MIN } from '../src/editor/utils';
import { FakeElement, withFakeDom, type FakeDom } from './fake-dom';

interface TestRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface GizmoHarness {
  doc: CustomLevelDoc;
  svg: FakeElement;
  container: FakeElement;
  gizmos: EditorGizmos;
  getSelection: () => EditorSelection;
  setSelection: (sel: EditorSelection) => void;
  getMutateCommits: () => boolean[];
  getToasts: () => string[];
  getPlaced: () => Array<{ kind: string; x: number; y: number }>;
  getDeletedItems: () => string[];
  getDeletedNodes: () => number[];
  getInsertedNodes: () => Array<{ afterIndex: number; x: number; y: number }>;
  getRepeatCalls: () => Array<{ kind: string; start: { x: number; y: number }; end: { x: number; y: number } }>;
  getLinkingChanges: () => Array<string | null>;
  setRect: (rect: TestRect) => void;
  worldToClient: (wx: number, wy: number) => { clientX: number; clientY: number };
  dispatchPointer: (
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'pointerleave',
    clientX: number,
    clientY: number,
    extra?: Record<string, unknown>,
  ) => void;
  sync: (
    tool?: 'select' | 'terrain' | 'place' | 'repeat' | 'erase',
    opts?: Parameters<EditorGizmos['setState']>[4],
    placeKind?: Parameters<EditorGizmos['setState']>[2],
  ) => void;
  destroy: () => void;
}

function flatDoc(name = 'Gizmo Test'): CustomLevelDoc {
  const doc = createBlankCustomLevel(name);
  doc.summitX = 4000;
  doc.surface = [
    { x: 0, y: 1000 },
    { x: 1000, y: 1000 },
    { x: 2000, y: 1000 },
    { x: 3000, y: 1000 },
    { x: 4000, y: 1000 },
  ];
  return doc;
}

function withSvgDom<T>(fn: (dom: FakeDom) => T): T {
  return withFakeDom((dom) => {
    const docAny = dom.document as unknown as Record<string, unknown>;
    docAny.createElementNS = (_ns: string, tag: string) => dom.document.createElement(tag);
    const prevSvgEl = Object.getOwnPropertyDescriptor(globalThis, 'SVGElement');
    Object.defineProperty(globalThis, 'SVGElement', { value: FakeElement, configurable: true, writable: true });

    const proto = FakeElement.prototype as unknown as Record<string, unknown>;
    const prevInsertBefore = proto.insertBefore;
    proto.insertBefore = function (this: FakeElement, child: FakeElement, ref: FakeElement | null) {
      child.remove();
      child.parentNode = this;
      if (!ref) {
        this.children.push(child);
        return child;
      }
      const idx = this.children.indexOf(ref);
      if (idx < 0) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    };

    try {
      return fn(dom);
    } finally {
      if (prevInsertBefore === undefined) delete proto.insertBefore;
      else proto.insertBefore = prevInsertBefore;
      if (prevSvgEl) Object.defineProperty(globalThis, 'SVGElement', prevSvgEl);
      else delete (globalThis as { SVGElement?: unknown }).SVGElement;
    }
  });
}

function makeHarness(
  doc: CustomLevelDoc,
  opts: { scale?: number; originX?: number; originY?: number; rect?: TestRect } = {},
): GizmoHarness {
  const scale = opts.scale ?? 0.5;
  const originX = opts.originX ?? 0;
  const originY = opts.originY ?? 700;
  let rect: TestRect = opts.rect ?? { left: 100, top: 40, width: 1200, height: 720 };

  const container = document.createElement('div') as unknown as FakeElement;
  document.body.appendChild(container as unknown as Node);

  // Patch getBoundingClientRect on container's future SVG child via createElement hook.
  const origGetRect = FakeElement.prototype.getBoundingClientRect;
  FakeElement.prototype.getBoundingClientRect = function (this: FakeElement) {
    if (this.tag === 'svg') {
      return {
        left: rect.left,
        top: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        width: rect.width,
        height: rect.height,
        x: rect.left,
        y: rect.top,
        toJSON() {},
      };
    }
    return origGetRect.call(this);
  };

  let selection: EditorSelection = { kind: 'none' };
  const mutateCommits: boolean[] = [];
  const toasts: string[] = [];
  const placed: Array<{ kind: string; x: number; y: number }> = [];
  const deletedItems: string[] = [];
  const deletedNodes: number[] = [];
  const insertedNodes: Array<{ afterIndex: number; x: number; y: number }> = [];
  const repeatCalls: Array<{ kind: string; start: { x: number; y: number }; end: { x: number; y: number } }> = [];
  const linkingChanges: Array<string | null> = [];

  const viewport: GizmoViewport = {
    worldToScreen: (wx, wy) => ({
      x: rect.left + (wx - originX) * scale,
      y: rect.top + (wy - originY) * scale,
    }),
    screenToWorld: (clientX, clientY) => ({
      x: originX + (clientX - rect.left) / scale,
      y: originY + (clientY - rect.top) / scale,
    }),
  };

  const callbacks: GizmoCallbacks = {
    onSelect: (sel) => {
      selection = sel;
    },
    onMutate: (mutator, commitHistory) => {
      mutator(doc);
      mutateCommits.push(commitHistory);
    },
    onPanDelta: () => {},
    onZoomWheel: () => {},
    onPlaceAt: (kind, x, y) => {
      placed.push({ kind, x, y });
    },
    onDeleteItem: (id) => {
      deletedItems.push(id);
    },
    onDeleteNode: (index) => {
      deletedNodes.push(index);
    },
    onInsertNode: (afterIndex, pt) => {
      insertedNodes.push({ afterIndex, x: pt.x, y: pt.y });
      doc.surface.splice(afterIndex + 1, 0, { x: pt.x, y: pt.y });
      selection = { kind: 'node', index: afterIndex + 1 };
    },
    onRepeatPlace: (kind, start, end) => {
      repeatCalls.push({ kind, start, end });
    },
    onToast: (msg) => {
      toasts.push(msg);
    },
    onLinkingPadChange: (padId) => {
      linkingChanges.push(padId);
    },
  };

  const gizmos = new EditorGizmos(container as unknown as HTMLElement, viewport, callbacks);
  const svg = container.children[0];
  assert.ok(svg && svg.tag === 'svg', 'gizmos should append an SVG overlay');

  const harness: GizmoHarness = {
    doc,
    svg,
    container,
    gizmos,
    getSelection: () => selection,
    setSelection: (sel) => {
      selection = sel;
    },
    getMutateCommits: () => mutateCommits,
    getToasts: () => toasts,
    getPlaced: () => placed,
    getDeletedItems: () => deletedItems,
    getDeletedNodes: () => deletedNodes,
    getInsertedNodes: () => insertedNodes,
    getRepeatCalls: () => repeatCalls,
    getLinkingChanges: () => linkingChanges,
    setRect: (next) => {
      rect = next;
    },
    worldToClient: (wx, wy) => ({
      clientX: rect.left + (wx - originX) * scale,
      clientY: rect.top + (wy - originY) * scale,
    }),
    dispatchPointer: (type, clientX, clientY, extra = {}) => {
      svg.trigger(type, {
        type,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
        clientX,
        clientY,
        shiftKey: false,
        altKey: false,
        ...extra,
      });
    },
    sync: (tool = 'select', options, placeKind = 'bear') => {
      gizmos.setState(doc, tool, placeKind, selection, options);
      gizmos.render();
    },
    destroy: () => {
      gizmos.destroy();
      FakeElement.prototype.getBoundingClientRect = origGetRect;
    },
  };

  return harness;
}

function findByClass(root: FakeElement, cls: string): FakeElement | null {
  const attrClass = root.getAttribute('class') ?? '';
  if (root.classList.contains(cls) || attrClass.split(/\s+/).includes(cls)) return root;
  for (const child of root.children) {
    const found = findByClass(child, cls);
    if (found) return found;
  }
  return null;
}

function findAllByTag(root: FakeElement, tag: string, out: FakeElement[] = []): FakeElement[] {
  if (root.tag === tag) out.push(root);
  for (const child of root.children) findAllByTag(child, tag, out);
  return out;
}

test('hit-testing prefers topmost overlapping item, beats terrain nodes, and respects tool modes', () => {
  withSvgDom(() => {
    const doc = flatDoc();
    // Place two overlapping items directly on top of terrain node 1 (x=1000, y=1000).
    doc.items = [
      { id: 'bottom_bear', kind: 'bear', x: 1000 },
      { id: 'top_goat', kind: 'goat', x: 1000 },
    ];
    const h = makeHarness(doc);
    try {
      h.sync('select');
      const pt = h.worldToClient(1000, 1000);
      h.dispatchPointer('pointerdown', pt.clientX, pt.clientY);
      h.dispatchPointer('pointerup', pt.clientX, pt.clientY);
      assert.deepEqual(h.getSelection(), { kind: 'item', id: 'top_goat' });

      // Erase mode also hits the topmost item before the underlying node.
      h.sync('erase');
      h.dispatchPointer('pointerdown', pt.clientX, pt.clientY);
      assert.deepEqual(h.getDeletedItems(), ['top_goat']);
      assert.deepEqual(h.getDeletedNodes(), []);

      // Terrain node-edit mode hits node 1 ahead of items.
      h.sync('terrain', { brush: { ...DEFAULT_BRUSH, mode: 'nodes' } });
      h.dispatchPointer('pointerdown', pt.clientX, pt.clientY);
      h.dispatchPointer('pointerup', pt.clientX, pt.clientY);
      assert.deepEqual(h.getSelection(), { kind: 'node', index: 1 });

      // Terrain node-edit mode clicking on the midpoint of segment 0->1 inserts a node.
      const segPt = h.worldToClient(500, 1000);
      const countBefore = doc.surface.length;
      h.dispatchPointer('pointerdown', segPt.clientX, segPt.clientY);
      h.dispatchPointer('pointerup', segPt.clientX, segPt.clientY);
      assert.equal(h.getInsertedNodes().length, 1);
      assert.equal(h.getInsertedNodes()[0].afterIndex, 0);
      assert.equal(doc.surface.length, countBefore + 1);
    } finally {
      h.destroy();
    }
  });
});

test('hit-testing prioritizes resize handles over items, summit, and nodes when unlocked', () => {
  withSvgDom(() => {
    const doc = flatDoc();
    doc.items = [
      { id: 'pond1', kind: 'pond', x: 1000, width: 200, depth: 90 },
      // Item placed right over the pond's right resize handle (x=1100, y=1000).
      { id: 'blocker', kind: 'prop', x: 1100, propKind: 'cairn' },
    ];
    const h = makeHarness(doc);
    try {
      h.setSelection({ kind: 'item', id: 'pond1' });
      h.sync('select');
      const rightEdge = h.worldToClient(1100, 1000);
      const draggedTo = h.worldToClient(1160, 1000);
      h.dispatchPointer('pointerdown', rightEdge.clientX, rightEdge.clientY);
      h.dispatchPointer('pointermove', draggedTo.clientX, draggedTo.clientY);
      h.dispatchPointer('pointerup', draggedTo.clientX, draggedTo.clientY);
      // Should have resized pond1 rather than selecting blocker.
      assert.deepEqual(h.getSelection(), { kind: 'item', id: 'pond1' });
      const pond = doc.items.find((it) => it.id === 'pond1');
      assert.ok(pond && pond.kind === 'pond');
      assert.equal(pond.width, 260);
      assert.equal(pond.x, 1030);
    } finally {
      h.destroy();
    }
  });
});

test('locked items suppress handles, block dragging, and skip moving in multi-selection drags', () => {
  withSvgDom(() => {
    const doc = flatDoc();
    doc.items = [
      { id: 'locked_pond', kind: 'pond', x: 1000, width: 200, depth: 90, locked: true },
      { id: 'free_bear', kind: 'bear', x: 1400 },
    ];
    const h = makeHarness(doc);
    try {
      // Selecting a locked pond exposes no handles in the handles layer.
      h.setSelection({ kind: 'item', id: 'locked_pond' });
      h.sync('select');
      const handlesLayer = findByClass(h.svg, 'kga-gizmo-handles');
      assert.ok(handlesLayer);
      const visibleHandles = handlesLayer.children.filter((g) => g.getAttribute('visibility') === 'visible');
      assert.equal(visibleHandles.length, 0);

      // Direct drag on a locked item shows a toast and never mutates x.
      const p = h.worldToClient(1000, 1000);
      const pEnd = h.worldToClient(1120, 1000);
      h.dispatchPointer('pointerdown', p.clientX, p.clientY);
      h.dispatchPointer('pointermove', pEnd.clientX, pEnd.clientY);
      h.dispatchPointer('pointerup', pEnd.clientX, pEnd.clientY);
      assert.equal(doc.items[0].x, 1000);
      assert.equal(h.getMutateCommits().length, 0);
      assert.ok(h.getToasts().some((t) => /locked/i.test(t)));

      // Multi-selecting locked + unlocked and dragging the unlocked item only moves unlocked.
      h.setSelection({ kind: 'items', ids: ['locked_pond', 'free_bear'] });
      h.sync('select');
      const bStart = h.worldToClient(1400, 1000);
      const bEnd = h.worldToClient(1500, 1000);
      h.dispatchPointer('pointerdown', bStart.clientX, bStart.clientY);
      h.dispatchPointer('pointermove', bEnd.clientX, bEnd.clientY);
      h.dispatchPointer('pointerup', bEnd.clientX, bEnd.clientY);
      assert.equal(doc.items[0].x, 1000);
      assert.equal(doc.items[1].x, 1500);
    } finally {
      h.destroy();
    }
  });
});

test('computeHandles and mutateHandle cover resize, patrol, radius, movingPlatform, and soulTube endpoints', () => {
  const doc = flatDoc();
  const surface = doc.surface;
  const project = (wx: number, wy: number) => ({ x: wx, y: wy });

  // Patrol handle on bear (right edge, single-edge vs symmetric resize).
  const bear: CustomItem = { id: 'b', kind: 'bear', x: 1000, patrolHalfWidth: 100 };
  const bearHandles = computeHandles(bear, surface, project);
  assert.ok(bearHandles.some((h) => h.kind === 'patrol-left'));
  assert.ok(bearHandles.some((h) => h.kind === 'patrol-right'));
  mutateHandle(
    bear,
    { handleKind: 'patrol-right', origX: 1000, origSpan: 200, origOffset: 0 },
    { x: 1200, y: 1000 },
    1000,
    surface,
    doc.summitX,
    false,
  );
  assert.equal(bear.patrolHalfWidth, 150);
  assert.equal(bear.x, 1050);

  // Radius handle on mushroom clamps within bounds.
  const mush: CustomItem = { id: 'm', kind: 'mushroom', x: 1000, radius: 40 };
  const mushHandles = computeHandles(mush, surface, project);
  assert.ok(mushHandles.some((h) => h.kind === 'radius'));
  mutateHandle(
    mush,
    { handleKind: 'radius', origX: 1000, origSpan: 0, origOffset: 0 },
    { x: 1999, y: 1000 },
    1000,
    surface,
    doc.summitX,
    false,
  );
  assert.equal(mush.radius, CUSTOM_ITEM_BOUNDS.mushroomRadius.max);

  // Moving platform endpoint-b tracks dx/dy relative to start anchor.
  const mover: CustomItem = { id: 'mv', kind: 'movingPlatform', x: 1000, width: 120, yOffset: -120, dx: 200, dy: 0 };
  const moverHandles = computeHandles(mover, surface, project);
  assert.ok(moverHandles.some((h) => h.kind === 'endpoint-b'));
  mutateHandle(
    mover,
    { handleKind: 'endpoint-b', origX: 1000, origSpan: 120, origOffset: 0 },
    { x: 1300, y: 780 },
    1000,
    surface,
    doc.summitX,
    false,
  );
  assert.equal(mover.dx, 300);
  assert.equal(mover.dy, -100);

  // Soul tube exposes reject-exit and express-exit endpoint handles.
  const tube: CustomItem = { id: 'st', kind: 'soulTube', x: 1500, rejectOffsetX: -200, expressOffsetX: 300 };
  const tubeHandles = computeHandles(tube, surface, project);
  assert.ok(tubeHandles.some((h) => h.kind === 'reject-exit'));
  assert.ok(tubeHandles.some((h) => h.kind === 'express-exit'));
  mutateHandle(
    tube,
    { handleKind: 'express-exit', origX: 1500, origSpan: 0, origOffset: 0 },
    { x: 1900, y: 920 },
    1000,
    surface,
    doc.summitX,
    false,
  );
  assert.equal(tube.expressOffsetX, 400);
  assert.equal(tube.expressOffsetY, -80);

  // Symmetric resize keeps center x fixed and doubles offset.
  const sym = resizeSpanSingleEdge(1000, 200, false, 1180, 60, 600, 10, doc.summitX, true);
  assert.deepEqual(sym, { x: 1000, width: 360 });
});

test('marquee selection handles partial overlap, reverse drags, additive shift, and shift-click toggle', () => {
  withSvgDom(() => {
    const doc = flatDoc();
    doc.items = [
      // Wide pond centered at x=600 (span 400..800); anchor is 600.
      { id: 'wide_pond', kind: 'pond', x: 600, width: 400, depth: 80 },
      { id: 'mid_bear', kind: 'bear', x: 1200 },
      { id: 'far_goat', kind: 'goat', x: 2400 },
    ];
    const h = makeHarness(doc, { scale: 0.5, originX: 0, originY: 700, rect: { left: 80, top: 30, width: 1400, height: 700 } });
    try {
      h.sync('select');
      // Drag a marquee box from x=760..900 (only overlaps the right edge of wide_pond, NOT its anchor x=600).
      const a = h.worldToClient(760, 960);
      const b = h.worldToClient(900, 1040);
      h.dispatchPointer('pointerdown', a.clientX, a.clientY);
      h.dispatchPointer('pointermove', b.clientX, b.clientY);
      h.dispatchPointer('pointerup', b.clientX, b.clientY);
      assert.deepEqual(h.getSelection(), { kind: 'item', id: 'wide_pond' });

      // Reverse drag (bottom-right to top-left) with Shift adds mid_bear while keeping wide_pond.
      h.sync('select');
      const r1 = h.worldToClient(1300, 1040);
      const r2 = h.worldToClient(1100, 960);
      h.dispatchPointer('pointerdown', r1.clientX, r1.clientY, { shiftKey: true });
      h.dispatchPointer('pointermove', r2.clientX, r2.clientY, { shiftKey: true });
      h.dispatchPointer('pointerup', r2.clientX, r2.clientY, { shiftKey: true });
      assert.deepEqual(h.getSelection(), { kind: 'items', ids: ['wide_pond', 'mid_bear'] });

      // Shift-clicking an already selected item toggles it out of selection.
      h.sync('select');
      const bearPt = h.worldToClient(1200, 1000);
      h.dispatchPointer('pointerdown', bearPt.clientX, bearPt.clientY, { shiftKey: true });
      h.dispatchPointer('pointerup', bearPt.clientX, bearPt.clientY, { shiftKey: true });
      assert.deepEqual(h.getSelection(), { kind: 'item', id: 'wide_pond' });

      // Shift-click on empty sky preserves selection; plain click clears it.
      h.sync('select');
      const empty = h.worldToClient(3000, 800);
      h.dispatchPointer('pointerdown', empty.clientX, empty.clientY, { shiftKey: true });
      h.dispatchPointer('pointerup', empty.clientX, empty.clientY, { shiftKey: true });
      assert.deepEqual(h.getSelection(), { kind: 'item', id: 'wide_pond' });

      h.dispatchPointer('pointerdown', empty.clientX, empty.clientY);
      h.dispatchPointer('pointerup', empty.clientX, empty.clientY);
      assert.deepEqual(h.getSelection(), { kind: 'none' });
    } finally {
      h.destroy();
    }
  });
});

test('dragging enforces 10px snap, Alt bypass, axis/neighbor constraints, and summit safety clamp', () => {
  withSvgDom(() => {
    const doc = flatDoc();
    doc.items = [
      { id: 'plat', kind: 'platform', x: 1000, width: 120, yOffset: -100 },
      { id: 'pond', kind: 'pond', x: 1600, width: 160, depth: 80 },
    ];
    const h = makeHarness(doc, { scale: 1 });
    try {
      // Snap ON (default 10px): dragging platform by (+23, -17) snaps to (+20, -20).
      h.sync('select', { snap: { ...DEFAULT_SNAP, enabled: true, step: 10 } });
      const p0 = h.worldToClient(1000, 900);
      const p1 = h.worldToClient(1023, 883);
      h.dispatchPointer('pointerdown', p0.clientX, p0.clientY);
      h.dispatchPointer('pointermove', p1.clientX, p1.clientY);
      h.dispatchPointer('pointerup', p1.clientX, p1.clientY);
      assert.equal(doc.items[0].x, 1020);
      assert.equal((doc.items[0] as Extract<CustomItem, { kind: 'platform' }>).yOffset, -120);

      // Alt bypasses snap for exact pixel delta.
      h.sync('select');
      const a0 = h.worldToClient(1020, 880);
      const a1 = h.worldToClient(1033, 873);
      h.dispatchPointer('pointerdown', a0.clientX, a0.clientY, { altKey: true });
      h.dispatchPointer('pointermove', a1.clientX, a1.clientY, { altKey: true });
      h.dispatchPointer('pointerup', a1.clientX, a1.clientY, { altKey: true });
      assert.equal(doc.items[0].x, 1033);
      assert.equal((doc.items[0] as Extract<CustomItem, { kind: 'platform' }>).yOffset, -127);

      // Non-Y-adjustable pond ignores vertical drag while moving horizontally.
      h.sync('select');
      const d0 = h.worldToClient(1600, 1036);
      const d1 = h.worldToClient(1640, 820);
      h.dispatchPointer('pointerdown', d0.clientX, d0.clientY);
      h.dispatchPointer('pointermove', d1.clientX, d1.clientY);
      h.dispatchPointer('pointerup', d1.clientX, d1.clientY);
      assert.equal(doc.items[1].x, 1640);
      assert.equal(sampleSurfaceY(doc.surface, doc.items[1].x), 1000);

      // Purely horizontal drag of a ground-anchored bear on flat terrain with 10px snap must not inject a phantom yOffset.
      const bear: CustomItem = { id: 'flat_bear', kind: 'bear', x: 1200 };
      doc.items.push(bear);
      h.setSelection({ kind: 'none' });
      h.sync('select', { snap: { ...DEFAULT_SNAP, enabled: true, step: 10 } });
      const b0 = h.worldToClient(1200, 974);
      const b1 = h.worldToClient(1320, 974);
      h.dispatchPointer('pointerdown', b0.clientX, b0.clientY);
      h.dispatchPointer('pointermove', b1.clientX, b1.clientY);
      h.dispatchPointer('pointerup', b1.clientX, b1.clientY);
      assert.equal(bear.x, 1320);
      assert.equal(bear.yOffset, undefined);

      // Terrain node 0 keeps X fixed at 0 while Y clamps to [SURFACE_Y_MIN, SURFACE_Y_MAX].
      h.sync('terrain', { brush: { ...DEFAULT_BRUSH, mode: 'nodes' } });
      const n0 = h.worldToClient(0, 1000);
      const n0End = h.worldToClient(250, SURFACE_Y_MIN - 500);
      h.dispatchPointer('pointerdown', n0.clientX, n0.clientY);
      h.dispatchPointer('pointermove', n0End.clientX, n0End.clientY);
      h.dispatchPointer('pointerup', n0End.clientX, n0End.clientY);
      assert.equal(doc.surface[0].x, 0);
      assert.equal(doc.surface[0].y, SURFACE_Y_MIN);
      assert.ok(SURFACE_Y_MAX > SURFACE_Y_MIN);

      // Interior node 1 cannot cross node 2 - 25px.
      h.sync('terrain', { brush: { ...DEFAULT_BRUSH, mode: 'nodes' } });
      const n1 = h.worldToClient(1000, 1000);
      const n1End = h.worldToClient(2500, 1000);
      h.dispatchPointer('pointerdown', n1.clientX, n1.clientY);
      h.dispatchPointer('pointermove', n1End.clientX, n1End.clientY);
      h.dispatchPointer('pointerup', n1End.clientX, n1End.clientY);
      assert.equal(doc.surface[1].x, doc.surface[2].x - 25);

      // Summit drag refuses to move past placed items and emits a toast.
      h.sync('select');
      const sumStart = h.worldToClient(4000 + 24, 1000 - 42);
      const sumLeft = h.worldToClient(800, 1000 - 42);
      h.dispatchPointer('pointerdown', sumStart.clientX, sumStart.clientY);
      h.dispatchPointer('pointermove', sumLeft.clientX, sumLeft.clientY);
      h.dispatchPointer('pointerup', sumLeft.clientX, sumLeft.clientY);
      assert.ok(doc.summitX > 1640, 'summit must stay safely past the pond');
      assert.ok(h.getToasts().some((t) => /summit/i.test(t)));

      // Sub-threshold click-release does not commit a drag mutation.
      const commitsBefore = h.getMutateCommits().length;
      const tap = h.worldToClient(1033, 873);
      h.dispatchPointer('pointerdown', tap.clientX, tap.clientY);
      h.dispatchPointer('pointermove', tap.clientX + 1, tap.clientY + 1);
      h.dispatchPointer('pointerup', tap.clientX + 1, tap.clientY + 1);
      assert.equal(h.getMutateCommits().length, commitsBefore);
    } finally {
      h.destroy();
    }
  });
});

test('trigger-pad links render valid/multi/dangling targets accurately and support interactive linking', () => {
  withSvgDom((dom) => {
    const doc = flatDoc();
    doc.items = [
      { id: 'pad1', kind: 'triggerPad', x: 800, width: 64, targetIds: ['bridge', 'stamp', 'ghost_missing'] },
      { id: 'bridge', kind: 'crumbleBridge', x: 1200, width: 160 },
      { id: 'stamp', kind: 'rubberStamp', x: 1600 },
      { id: 'non_trig', kind: 'prop', x: 2000, propKind: 'cairn' },
    ];
    const h = makeHarness(doc);
    try {
      h.setSelection({ kind: 'item', id: 'pad1' });
      h.sync('select');
      const linksLayer = findByClass(h.svg, 'kga-gizmo-links');
      assert.ok(linksLayer);
      const lines = findAllByTag(linksLayer, 'line');
      // Only the 2 valid targets are visible (ghost_missing is silently skipped; liveLinkLine is hidden).
      const visibleLines = lines.filter((l) => l.getAttribute('visibility') === 'visible');
      assert.equal(visibleLines.length, 2);
      // Link stroke width increases when either endpoint is selected.
      for (const line of visibleLines) {
        assert.equal(line.getAttribute('stroke-width'), '3');
      }

      // Unselecting restores the thinner unselected link width.
      h.setSelection({ kind: 'none' });
      h.sync('select');
      const unselectedLines = findAllByTag(linksLayer, 'line').filter((l) => l.getAttribute('visibility') === 'visible');
      assert.equal(unselectedLines.length, 2);
      for (const line of unselectedLines) {
        assert.equal(line.getAttribute('stroke-width'), '2');
      }

      // Interactive link-pick mode toggles a target and shows the live rubber-band line.
      h.gizmos.setLinkingPadId('pad1');
      const bridgePt = h.worldToClient(1200, 1000);
      h.dispatchPointer('pointermove', bridgePt.clientX, bridgePt.clientY);
      h.sync('select');
      const liveVisible = findAllByTag(linksLayer, 'line').filter((l) => l.getAttribute('visibility') === 'visible');
      assert.equal(liveVisible.length, 3, '2 static links + 1 live rubber-band line');

      // Clicking bridge unlinks it; clicking non-triggerable prop leaves links unchanged with a toast.
      h.dispatchPointer('pointerdown', bridgePt.clientX, bridgePt.clientY);
      const pad = doc.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>;
      assert.deepEqual(getTriggerPadTargets(pad), ['stamp', 'ghost_missing']);

      const propPt = h.worldToClient(2000, 1000);
      h.dispatchPointer('pointerdown', propPt.clientX, propPt.clientY);
      assert.ok(h.getToasts().some((t) => /triggerable/i.test(t)));

      // Pressing Escape cancels link-pick mode.
      dom.dispatchWindow('keydown', { key: 'Escape', target: dom.document.body });
      assert.equal(h.gizmos.linkingPadId, null);
      assert.equal(h.getLinkingChanges().at(-1), null);
    } finally {
      h.destroy();
    }
  });
});

test('toggleTriggerPadTarget enforces deduplication, self-link guard, and 12-target cap', () => {
  const pad: Extract<CustomItem, { kind: 'triggerPad' }> = { id: 'pad', kind: 'triggerPad', x: 500, width: 64 };
  assert.equal(toggleTriggerPadTarget(pad, 'pad'), 'same');
  for (let i = 0; i < MAX_TRIGGER_PAD_TARGETS; i++) {
    assert.equal(toggleTriggerPadTarget(pad, `t_${i}`), 'linked');
  }
  assert.equal(toggleTriggerPadTarget(pad, 'overflow'), 'full');
  assert.equal(getTriggerPadTargets(pad).length, MAX_TRIGGER_PAD_TARGETS);
  assert.equal(toggleTriggerPadTarget(pad, 't_0'), 'unlinked');
  assert.equal(getTriggerPadTargets(pad).length, MAX_TRIGGER_PAD_TARGETS - 1);
});

test('repeat tool placement respects spacing/count modes, course bounds, cutout clearance, shift-lock, and cancel', () => {
  const doc = flatDoc();
  doc.summitX = 1200;
  doc.surface = [
    { x: 0, y: 1000 },
    { x: 600, y: 900 },
    { x: 1200, y: 1000 },
  ];
  doc.items = [{ id: 'existing_pond', kind: 'pond', x: 600, width: 140, depth: 80 }];

  // Count mode distributes evenly including both endpoints.
  const pts = computeRepeatPositions(100, 900, 500, 700, {
    mode: 'count',
    spacing: 100,
    count: 5,
    align: 'line',
  });
  assert.deepEqual(pts.map((p) => p.x), [100, 200, 300, 400, 500]);
  assert.deepEqual(pts.map((p) => p.y), [900, 850, 800, 750, 700]);

  // Build repeat items skips out-of-bounds (<40 or >summitX-40) and overlapping cutouts.
  let seq = 0;
  const pondRes = buildRepeatItems(
    doc,
    'pond',
    (id, x) => getCatalogEntry('pond').create(id, x),
    0,
    1000,
    1200,
    1000,
    { mode: 'spacing', spacing: 200, count: 4, align: 'ground' },
    (k) => `${k}_${++seq}`,
  );
  // Points at 0, 200, 400, 600, 800, 1000, 1200: 0 & 1200 out-of-bounds, 400/600/800 too close to existing_pond(530..670 ± 40 + halfWidth 90).
  for (const item of pondRes.items) {
    assert.ok(item.x >= 40 && item.x <= doc.summitX - 40);
    assert.ok(Math.abs(item.x - 600) > 100, 'must not overlap existing cutout');
  }
  assert.ok(pondRes.skipped >= 3);

  // Timed hazard phase stagger wraps modulo period.
  const geyserRes = buildRepeatItems(
    doc,
    'geyser',
    (id, x) => getCatalogEntry('geyser').create(id, x),
    200,
    1000,
    1000,
    1000,
    { mode: 'count', spacing: 200, count: 4, align: 'ground', phaseStaggerMs: 400 },
    (k) => `${k}_${++seq}`,
  );
  assert.equal(geyserRes.items.length, 4);
  const phases = geyserRes.items.map((it) => (it as Extract<CustomItem, { kind: 'geyser' }>).phaseOffsetMs ?? 0);
  assert.deepEqual(phases, [0, 400, 800, 1200]);

  // Gizmo repeat drag: Shift locks Y flat in line mode; pointercancel aborts without placing.
  withSvgDom(() => {
    const h = makeHarness(doc, { scale: 1 });
    try {
      h.sync('repeat', { repeat: { ...DEFAULT_REPEAT, align: 'line', mode: 'spacing', spacing: 150 } }, 'platform');
      const s = h.worldToClient(200, 800);
      const e = h.worldToClient(500, 620);
      h.dispatchPointer('pointerdown', s.clientX, s.clientY);
      h.dispatchPointer('pointermove', e.clientX, e.clientY, { shiftKey: true });
      h.dispatchPointer('pointerup', e.clientX, e.clientY, { shiftKey: true });
      assert.equal(h.getRepeatCalls().length, 1);
      assert.equal(h.getRepeatCalls()[0].end.y, h.getRepeatCalls()[0].start.y);

      // Cancelled drag emits no repeat placement.
      h.dispatchPointer('pointerdown', s.clientX, s.clientY);
      h.dispatchPointer('pointermove', e.clientX, e.clientY);
      h.dispatchPointer('pointercancel', e.clientX, e.clientY);
      assert.equal(h.getRepeatCalls().length, 1);

      // Guard sanity: repeat never exceeds maxItems room.
      const fullDoc = flatDoc();
      fullDoc.items = Array.from({ length: CUSTOM_LIMITS.maxItems - 1 }, (_, i) => ({
        id: `p_${i}`,
        kind: 'prop' as const,
        x: 60 + i * 5,
        propKind: 'cairn' as const,
      }));
      const capped = buildRepeatItems(
        fullDoc,
        'bear',
        (id, x) => getCatalogEntry('bear').create(id, x),
        100,
        1000,
        900,
        1000,
        { mode: 'count', spacing: 200, count: 5, align: 'ground' },
        (k) => `${k}_${++seq}`,
      );
      assert.equal(capped.items.length, 1);
      assert.equal(capped.skipped, 4);
    } finally {
      h.destroy();
    }
  });
});

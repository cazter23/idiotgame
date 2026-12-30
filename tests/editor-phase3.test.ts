// Focused coverage for Field Architect Phase 3 advanced building primitives.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  alignItems,
  buildRepeatItems,
  cloneItemGroup,
  computeRepeatPositions,
  deleteInteriorNodes,
  distributeItems,
  makeIdGenerator,
  nudgeItems,
  nudgeNodes,
} from '../src/editor/operations';
import {
  getDefaultRepeatAlign,
  getGhostWarning,
  getSuggestedRepeatSpacing,
} from '../src/editor/item-geometry';
import { parseBlueprintFile } from '../src/editor/blueprint-file';
import {
  BUILTIN_PREFABS,
  applyPrefabTerrain,
  capturePrefab,
  instantiatePrefab,
  placePrefabOnDoc,
} from '../src/editor/prefabs';
import { applyTerrainBrush } from '../src/editor/terrain-brush';
import {
  getSelectedItemIds,
  getSelectedNodeIndices,
  makeItemSelection,
  makeNodeSelection,
} from '../src/editor/selection';
import { PrefabStore } from '../src/editor/storage';
import { getCatalogEntry } from '../src/editor/catalog';
import { CUSTOM_LIMITS, cloneCustomLevel, createBlankCustomLevel, normalizeCustomLevel, validateCustomLevel } from '../src/sim/custom-level';
import { decodeCustomLevel, encodeCustomLevel } from '../src/sim/custom-codec';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

function withStorage(run: () => void): void {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
  try {
    run();
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

function flatDoc() {
  const doc = createBlankCustomLevel('Phase 3 Test');
  doc.summitX = 6000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 1500, y: 2900 },
    { x: 3000, y: 2700 },
    { x: 4500, y: 2500 },
    { x: 6000, y: 2300 },
  ];
  return doc;
}

function makeItem(kind: Parameters<typeof getCatalogEntry>[0], id: string, x: number, extra: Record<string, unknown> = {}) {
  const item = getCatalogEntry(kind).create(id, x) as unknown as Record<string, unknown>;
  Object.assign(item, extra);
  return item as unknown as ReturnType<ReturnType<typeof getCatalogEntry>['create']>;
}

test('selection helpers support single and multi item/node selections', () => {
  const itemSel = makeItemSelection(['a', 'b', 'a']);
  assert.deepEqual(getSelectedItemIds(itemSel), ['a', 'b']);
  assert.equal(makeItemSelection(['a']).kind, 'item');
  assert.equal(makeItemSelection([]).kind, 'none');
  const nodeSel = makeNodeSelection([4, 1, 4]);
  assert.deepEqual(getSelectedNodeIndices(nodeSel), [1, 4]);
  assert.equal(makeNodeSelection([2]).kind, 'node');
});

test('cloning a group generates unique ids, remaps internal trigger links and clears lock flags', () => {
  const doc = flatDoc();
  const mover = makeItem('movingPlatform', 'mover', 2000, { locked: true });
  const pad = makeItem('triggerPad', 'pad', 1800, { targetId: 'mover' });
  const external = makeItem('triggerPad', 'ext', 1600, { targetId: 'elsewhere' });
  doc.items = [mover, pad, external];

  const nextId = makeIdGenerator(doc);
  const clones = cloneItemGroup([mover, pad, external], nextId, {
    dx: 300,
    summitX: doc.summitX,
    keepExternalTargets: true,
  });
  assert.equal(clones.length, 3);
  const clonedMover = clones.find((c) => c.kind === 'movingPlatform')!;
  const clonedPad = clones.find((c) => c.id === clones[1].id && c.kind === 'triggerPad')!;
  const clonedExt = clones[2];
  assert.notEqual(clonedMover.id, 'mover');
  assert.equal((clonedMover as { locked?: boolean }).locked, undefined);
  assert.equal(clonedPad.kind === 'triggerPad' && clonedPad.targetId, clonedMover.id);
  assert.equal(clonedExt.kind === 'triggerPad' && clonedExt.targetId, 'elsewhere');
  assert.deepEqual(new Set(clones.map((c) => c.id)).size, 3);
});

test('locking is preserved by normalization/clone but does not enter share codes or gameplay signatures', () => {
  const doc = flatDoc();
  doc.items = [makeItem('bear', 'bear1', 2400, { locked: true })];
  const normalized = normalizeCustomLevel(doc);
  assert.equal(normalized.items[0].locked, true);
  assert.equal(cloneCustomLevel(normalized).items[0].locked, true);

  const decoded = decodeCustomLevel(encodeCustomLevel(normalized));
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.doc.items[0].kind, 'bear');
    assert.equal((decoded.doc.items[0] as { locked?: boolean }).locked, undefined);
  }
});

test('alignment, distribution and keyboard nudging move groups while respecting locks', () => {
  const doc = flatDoc();
  const a = makeItem('platform', 'a', 1200, { width: 200, yOffset: -120 });
  const b = makeItem('platform', 'b', 2000, { width: 200, yOffset: -180 });
  const c = makeItem('platform', 'c', 3000, { width: 200, yOffset: -240 });
  const locked = makeItem('platform', 'locked', 1500, { width: 200, yOffset: -80, locked: true });
  doc.items = [a, b, c, locked];

  alignItems(doc, ['a', 'b', 'c', 'locked'], 'centerX', null);
  assert.equal(a.x, b.x);
  assert.equal(b.x, c.x);
  assert.equal(locked.x, 1500, 'locked item stays put');

  // Reset positions and distribute evenly.
  a.x = 1200;
  b.x = 1800;
  c.x = 3200;
  distributeItems(doc, ['a', 'b', 'c'], 'x');
  assert.equal(a.x, 1200);
  assert.equal(c.x, 3200);
  assert.ok(b.x > 1200 && b.x < 3200);
  assert.equal(b.x - a.x, c.x - b.x);

  const beforeB = b.x;
  nudgeItems(doc, ['a', 'b', 'locked'], 50, 0, null);
  assert.equal(a.x, 1250);
  assert.equal(b.x, beforeB + 50);
  assert.equal(locked.x, 1500);
});

test('terrain brushes modify only Y values inside the footprint and keep bounds/order valid', () => {
  const surface = [
    { x: 0, y: 3000 },
    { x: 400, y: 3000 },
    { x: 800, y: 3000 },
    { x: 1200, y: 3000 },
  ];
  const originalX = surface.map((p) => p.x);
  assert.equal(applyTerrainBrush(surface, 'raise', 400, 3000, 220, 0.5), true);
  assert.ok(surface[1].y < 3000, 'raise lifts terrain (smaller y)');
  assert.equal(surface[3].y, 3000, 'node outside radius stays unchanged');
  assert.deepEqual(surface.map((p) => p.x), originalX);

  applyTerrainBrush(surface, 'flatten', 400, 2900, 500, 1);
  assert.ok(surface[1].y < 3000);
  applyTerrainBrush(surface, 'smooth', 400, 3000, 500, 0.5);
  for (const p of surface) {
    assert.ok(p.y >= 400 && p.y <= 6500);
  }
  assert.deepEqual(surface.map((p) => p.x), originalX);
});

test('multi-node nudge moves selected nodes together without crossing anchors or neighbours', () => {
  const doc = flatDoc();
  const before1 = doc.surface[1].x;
  const before2 = doc.surface[2].x;
  nudgeNodes(doc, [1, 2], 200, -50);
  assert.equal(doc.surface[1].x, before1 + 200);
  assert.equal(doc.surface[2].x, before2 + 200);
  assert.equal(doc.surface[0].x, 0);
  // Huge movement clamps before neighbours.
  const surface = doc.surface.map((p) => ({ ...p }));
  nudgeNodes(doc, [1, 2], 99999, 0);
  for (let i = 1; i < doc.surface.length; i++) {
    assert.ok(doc.surface[i].x > doc.surface[i - 1].x, 'ordering preserved');
  }
  assert.equal(surface.length, doc.surface.length);
});

test('repeat placement supports By Gap and Fit Count across ground contour and straight line', () => {
  const gapPts = computeRepeatPositions(100, 1000, 700, 1000, {
    mode: 'spacing',
    spacing: 150,
    count: 4,
    align: 'line',
  });
  assert.equal(gapPts.length, 5);
  assert.deepEqual(gapPts.map((p) => Math.round(p.x)), [100, 250, 400, 550, 700]);

  const countPts = computeRepeatPositions(800, 2600, 200, 2400, {
    mode: 'count',
    spacing: 220,
    count: 4,
    align: 'line',
  });
  assert.equal(countPts.length, 4);
  assert.deepEqual(countPts.map((p) => Math.round(p.x)), [800, 600, 400, 200]);

  // Ground mode keeps ground-anchored items flush on a curved hill (zero spurious yOffset).
  const hilly = flatDoc();
  hilly.surface = [
    { x: 0, y: 3000 },
    { x: 1000, y: 2600 },
    { x: 2000, y: 2900 },
    { x: 6000, y: 2600 },
  ];
  const groundProps = buildRepeatItems(
    hilly,
    'prop',
    getCatalogEntry('prop').create,
    400,
    2700,
    1600,
    2700,
    { mode: 'count', spacing: 200, count: 4, align: 'ground' },
    makeIdGenerator(hilly),
  );
  assert.equal(groundProps.items.length, 4);
  assert.ok(groundProps.items.every((it) => it.kind === 'prop' && it.yOffset === undefined));

  // Line mode interpolates platform heights cleanly along a rising staircase.
  const linePlats = buildRepeatItems(
    hilly,
    'platform',
    getCatalogEntry('platform').create,
    400,
    2700,
    1000,
    2400,
    { mode: 'count', spacing: 200, count: 3, align: 'line' },
    makeIdGenerator(hilly),
  );
  assert.equal(linePlats.items.length, 3);
  const ys = linePlats.items.map((it) => (it.kind === 'platform' ? it.yOffset : 0));
  assert.ok(ys[0] < 0 && ys[1] < 0 && ys[2] < 0);

  // Bounds clipping skips out-of-range spots and reports skipped count.
  const doc = flatDoc();
  const edge = buildRepeatItems(
    doc,
    'prop',
    getCatalogEntry('prop').create,
    5900,
    2400,
    6400,
    2400,
    { mode: 'spacing', spacing: 100, count: 4, align: 'ground' },
    makeIdGenerator(doc),
  );
  assert.ok(edge.items.every((it) => it.x >= 40 && it.x <= doc.summitX - 40));
  assert.ok(edge.skipped > 0);
});

test('repeat placement clones tuned templates, staggers timed phases, and guards cutout overlaps', () => {
  const doc = flatDoc();
  const tunedStamp = makeItem('rubberStamp', 'stamp_src', 1200, {
    label: 'NOPE',
    width: 148,
    periodMs: 3000,
    phaseOffsetMs: 2500,
    locked: true,
  });

  const wave = buildRepeatItems(
    doc,
    'rubberStamp',
    getCatalogEntry('rubberStamp').create,
    1400,
    2600,
    2000,
    2600,
    {
      mode: 'count',
      spacing: 200,
      count: 4,
      align: 'ground',
      phaseStaggerMs: 600,
      template: tunedStamp,
    },
    makeIdGenerator(doc),
  );
  assert.equal(wave.items.length, 4);
  const phases = wave.items.map((it) => (it.kind === 'rubberStamp' ? it.phaseOffsetMs : -1));
  assert.deepEqual(phases, [2500, 100, 700, 1300], 'stagger wraps cleanly modulo periodMs');
  assert.ok(
    wave.items.every(
      (it) =>
        it.kind === 'rubberStamp' &&
        it.label === 'NOPE' &&
        it.width === 148 &&
        !it.locked &&
        it.id !== tunedStamp.id,
    ),
    'cloned copies preserve custom tuning and clear locked flag',
  );

  // Cutout non-overlap guard skips pits that crowd earlier pits (<40px bank).
  doc.items = [makeItem('pond', 'pond_existing', 1000, { width: 240, depth: 120 })];
  const ponds = buildRepeatItems(
    doc,
    'pond',
    getCatalogEntry('pond').create,
    1050,
    2800,
    2050,
    2800,
    { mode: 'spacing', spacing: 150, count: 6, align: 'ground' },
    makeIdGenerator(doc),
  );
  assert.ok(ponds.skipped > 0, 'overlapping ponds are skipped');
  assert.ok(ponds.items.length >= 2);
  doc.items.push(...ponds.items);
  const pitErrors = validateCustomLevel(normalizeCustomLevel(doc)).filter(
    (iss) => iss.severity === 'error' && iss.message.includes('overlaps or crowds'),
  );
  assert.deepEqual(pitErrors, [], 'repeated cutouts never produce overlap errors');

  // Smart defaults choose sensible align + non-overlapping spacing.
  assert.equal(getDefaultRepeatAlign('bear'), 'ground');
  assert.equal(getDefaultRepeatAlign('platform'), 'line');
  assert.ok(getSuggestedRepeatSpacing(makeItem('pond', 'p', 1000, { width: 240, depth: 120 })) >= 320);
  assert.ok(getSuggestedRepeatSpacing(makeItem('platform', 'pl', 1000, { width: 320, yOffset: -120 })) >= 380);
});

test('built-in prefabs validate cleanly and remap trigger ids when placed', () => {
  for (const prefab of BUILTIN_PREFABS) {
    const doc = flatDoc();
    const res = placePrefabOnDoc(doc, prefab, 3000, makeIdGenerator(doc));
    assert.equal(res.items.length, prefab.items.length, `${prefab.name} places all items`);
    const normalized = normalizeCustomLevel(doc);
    const errors = validateCustomLevel(normalized).filter((i) => i.severity === 'error');
    assert.deepEqual(errors, [], `${prefab.name} validates`);
    const ids = new Set(res.items.map((it) => it.id));
    for (const item of res.items) {
      if (item.kind === 'triggerPad' && item.targetId) {
        assert.ok(ids.has(item.targetId), `${prefab.name} trigger target is remapped inside group`);
      }
    }
  }
});

test('capture prefab preserves relative positions, optional terrain strip and trigger wiring', () => {
  const doc = flatDoc();
  const mover = makeItem('movingPlatform', 'm1', 2500);
  const pad = makeItem('triggerPad', 'p1', 2300, { targetId: 'm1' });
  doc.items = [mover, pad];
  const prefab = capturePrefab(doc, ['m1', 'p1'], 'Crossing', true, 'prefab-crossing');
  assert.ok(prefab);
  assert.equal(prefab!.items.length, 2);
  assert.ok(prefab!.terrain && prefab!.terrain.nodes.length >= 2);
  assert.equal(prefab!.items.find((it) => it.id === 'p1')!.kind === 'triggerPad' && (prefab!.items.find((it) => it.id === 'p1') as { targetId?: string }).targetId, 'm1');

  const placed = flatDoc();
  placed.items = [];
  const inst = instantiatePrefab(prefab!, placed, 3600, makeIdGenerator(placed));
  placed.items.push(...inst.items);
  const clonedPad = placed.items.find((it) => it.kind === 'triggerPad')!;
  const clonedMover = placed.items.find((it) => it.kind === 'movingPlatform')!;
  assert.equal(clonedPad.kind === 'triggerPad' && clonedPad.targetId, clonedMover.id);
  const changed = applyPrefabTerrain(placed, prefab!, 3600);
  assert.equal(changed, true);
  assert.ok(placed.surface.length <= 80);
  for (const pt of placed.surface) assert.ok(pt.x >= -320 && pt.x <= placed.summitX + 480);
});

test('PrefabStore persists local prefabs, supports rename/remove and enforces errors', () => {
  withStorage(() => {
    const store = new PrefabStore();
    const base = capturePrefab(
      (() => {
        const d = flatDoc();
        d.items = [makeItem('prop', 'prop1', 2000)];
        return d;
      })(),
      ['prop1'],
      'Campsite Bit',
      false,
      'prefab-test-1',
    )!;
    const saved = store.save(base);
    assert.equal(saved.ok, true);
    assert.equal(store.list().length, 1);
    const renamed = store.rename('prefab-test-1', 'Renamed Camp');
    assert.equal(renamed.ok, true);
    assert.equal(store.list()[0].name, 'Renamed Camp');
    const loaded = store.list()[0];
    assert.equal(loaded.items[0].kind, 'prop');
    const removed = store.remove('prefab-test-1');
    assert.equal(removed.ok, true);
    assert.equal(store.list().length, 0);
    assert.equal(store.remove('missing').ok, false);
    const invalid = store.save({ ...base, id: 'bad', items: null as unknown as [] });
    assert.equal(invalid.ok, false);
    const blankName = store.save({ ...base, id: 'blank-name', name: '   ' });
    assert.equal(blankName.ok, false);
    const tooMany = store.save({
      ...base,
      id: 'too-many',
      items: Array.from({ length: 141 }, (_, i) => makeItem('prop', `p${i}`, 1000 + i * 10)),
    });
    assert.equal(tooMany.ok, false);
  });
});

test('review regressions: vertical align preserves X, pit self-check, duplicate node skip, blueprint prefix', () => {
  const doc = flatDoc();
  const p1 = makeItem('platform', 'p1', 1203, { yOffset: -100 });
  const p2 = makeItem('platform', 'p2', 1607, { yOffset: -220 });
  doc.items = [p1, p2];
  alignItems(doc, ['p1', 'p2'], 'middleY', 20);
  assert.equal(p1.x, 1203, 'vertical align must not re-snap X');
  assert.equal(p2.x, 1607, 'vertical align must not re-snap X');

  const pit = makeItem('pond', 'pit1', 2000, { width: 220, depth: 120 });
  doc.items.push(pit);
  assert.equal(getGhostWarning(pit, doc), null, 'existing pit must not overlap itself');

  const delRes = deleteInteriorNodes(doc, [1, 1, 0]);
  assert.equal(delRes.deleted, 1);
  assert.equal(delRes.skipped, 1, 'duplicate indices should not inflate skipped count');

  const lower = parseBlueprintFile('kga2_abc123');
  assert.equal(lower.ok, false);
  if (!lower.ok) assert.match(lower.error, /not a valid/i);
});

test('applyPrefabTerrain preserves start and summit anchor nodes at maxNodes', () => {
  const doc = flatDoc();
  const maxNodes = CUSTOM_LIMITS.maxNodes;
  doc.surface = Array.from({ length: maxNodes }, (_, i) => ({
    x: Math.round((i / (maxNodes - 1)) * doc.summitX),
    y: 2800,
  }));
  const prefab = {
    id: 'prefab-anchors',
    name: 'Anchors',
    items: [makeItem('prop', 'p1', 0)],
    terrain: { nodes: [{ dx: -150, dy: 0 }, { dx: 0, dy: -80 }, { dx: 150, dy: 0 }] },
  };
  applyPrefabTerrain(doc, prefab, 3000);
  assert.equal(doc.surface.length, maxNodes);
  assert.equal(doc.surface[0].x, 0);
  assert.equal(doc.surface[doc.surface.length - 1].x, doc.summitX);
});

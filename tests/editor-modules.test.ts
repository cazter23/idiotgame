import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CUSTOM_ITEM_BOUNDS,
  createBlankCustomLevel,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { CATALOG, getCatalogEntry } from '../src/editor/catalog';
import {
  clampCamera,
  defaultCameraFor,
  focusCameraOnX,
  panCameraToX,
  resetCameraForSelection,
} from '../src/editor/editor-camera';
import {
  EditorHistory,
  gameplaySignature,
  visualSignature,
} from '../src/editor/editor-history';
import {
  computeHandles,
  mutateHandle,
  resizeSpanSingleEdge,
} from '../src/editor/gizmo-handles';
import { buildItemPaths } from '../src/editor/gizmo-render';
import {
  CUTOUT_SET,
  GROUND_ANCHORED_SET,
  ITEM_EDITOR_CAPABILITIES,
  NON_HAZARD_SET,
  getEditorItemAnchor,
  getEditorItemSpan,
} from '../src/editor/item-geometry';
import { objectArtSvg } from '../src/editor/object-art';
import { isItemYAdjustable } from '../src/editor/operations';
import { PALETTE_OBJECT_INFO } from '../src/editor/palette-info';

function makeDoc(): CustomLevelDoc {
  const doc = createBlankCustomLevel('Refactor Test Course');
  doc.items = [
    { id: 'pond_1', kind: 'pond', x: 900, width: 180, depth: 90 },
    { id: 'plat_1', kind: 'platform', x: 1400, width: 160, yOffset: -90 },
    { id: 'bear_1', kind: 'bear', x: 1900, patrolHalfWidth: 110, facing: -1 },
  ];
  return doc;
}

describe('EditorHistory', () => {
  it('coalesces drag updates into one undo entry and supports undo/redo', () => {
    const doc = makeDoc();
    const history = new EditorHistory(5);
    history.reset(doc);
    assert.equal(history.canUndo, false);
    assert.equal(history.canRedo, false);
    assert.equal(history.isDirty(doc), false);

    // Simulate three intermediate drag ticks before final commit.
    const baseline1 = history.ensureDragSnapshot(doc);
    doc.items[0].x = 920;
    const baseline2 = history.ensureDragSnapshot(doc);
    assert.equal(baseline1.gameplaySig, baseline2.gameplaySig);
    doc.items[0].x = 960;

    const commit = history.consumeCommitBaseline(doc);
    assert.equal(commit.snapshot.items[0].x, 900);
    history.pushUndo(commit.snapshot);

    assert.equal(history.undoDepth, 1);
    assert.equal(history.isDirty(doc), true);

    const undone = history.undo(doc);
    assert.ok(undone);
    assert.equal(undone.items[0].x, 900);
    assert.equal(history.canUndo, false);
    assert.equal(history.canRedo, true);

    const redone = history.redo(undone);
    assert.ok(redone);
    assert.equal(redone.items[0].x, 960);
    assert.equal(history.canUndo, true);
    assert.equal(history.canRedo, false);
  });

  it('enforces maxHistory cap and rebases snapshots on Save As New', () => {
    const doc = makeDoc();
    const history = new EditorHistory(3);
    history.reset(doc);

    for (let i = 0; i < 5; i++) {
      const snap = { ...doc, name: `Rev ${i}` };
      history.pushUndo(snap);
    }
    assert.equal(history.undoDepth, 3);

    history.rebaseForIdentity('new-course-id');
    const popped = history.undo(doc);
    assert.ok(popped);
    assert.equal(popped.id, 'new-course-id');
    assert.equal(popped.verified, false);
    assert.equal(popped.clearTimeMs, undefined);
  });

  it('ignores editor-only locked flag in gameplaySignature and visualSignature', () => {
    const doc = makeDoc();
    const g1 = gameplaySignature(doc);
    const v1 = visualSignature(doc);
    doc.items[0].locked = true;
    assert.equal(gameplaySignature(doc), g1);
    assert.equal(visualSignature(doc), v1);
  });
});

describe('editor-camera', () => {
  it('computes default camera and clamps coordinates and zoom', () => {
    const doc = makeDoc();
    const cam = defaultCameraFor(doc, 1280);
    assert.equal(cam.zoom, 0.72);
    assert.ok(cam.x > 0 && cam.x <= doc.summitX * 0.35);

    const clamped = clampCamera({ x: -9999, y: 99999, zoom: 9 }, doc);
    assert.equal(clamped.x, -500);
    assert.equal(clamped.zoom, 2.5);

    panCameraToX(clamped, doc, 999999);
    assert.equal(clamped.x, doc.summitX);

    const zoomedOut = { x: 0, y: 0, zoom: 0.3 };
    focusCameraOnX(zoomedOut, doc, 1200);
    assert.equal(zoomedOut.x, 1200);
    assert.equal(zoomedOut.zoom, 0.72);
  });

  it('frames items, nodes, summit, or defaults on resetCameraForSelection', () => {
    const doc = makeDoc();
    const onItem = resetCameraForSelection(doc, { kind: 'item', id: 'plat_1' }, 1280);
    assert.equal(onItem.x, 1400);
    assert.equal(onItem.zoom, 0.85);

    const onSummit = resetCameraForSelection(doc, { kind: 'summit' }, 1280);
    assert.equal(onSummit.x, doc.summitX);
    assert.equal(onSummit.zoom, 0.8);

    const onNode = resetCameraForSelection(doc, { kind: 'node', index: 0 }, 1280);
    assert.equal(onNode.x, doc.surface[0].x);
    assert.equal(onNode.zoom, 0.85);

    const onNone = resetCameraForSelection(doc, { kind: 'none' }, 1280);
    assert.deepEqual(onNone, defaultCameraFor(doc, 1280));
  });
});

describe('gizmo-handles', () => {
  it('computes expected handles and resizes spans single-edge vs symmetric', () => {
    const doc = makeDoc();
    const identityProject = (wx: number, wy: number) => ({ x: wx, y: wy });

    const pondHandles = computeHandles(doc.items[0], doc.surface, identityProject);
    assert.deepEqual(
      pondHandles.map((h) => h.kind),
      ['width-left', 'width-right', 'depth'],
    );

    const single = resizeSpanSingleEdge(900, 180, false, 1050, 80, 500, 10, doc.summitX, false);
    assert.equal(single.width, 240);
    assert.equal(single.x, 930);

    const sym = resizeSpanSingleEdge(900, 180, false, 1050, 80, 500, 10, doc.summitX, true);
    assert.equal(sym.width, 300);
    assert.equal(sym.x, 900);
  });

  it('clamps handle mutations within CUSTOM_ITEM_BOUNDS', () => {
    const doc = makeDoc();
    const plat = { ...doc.items[1] } as Extract<CustomItem, { kind: 'platform' }>;
    const gy = doc.surface[0].y;

    mutateHandle(
      plat,
      { handleKind: 'width-right', origX: plat.x, origSpan: plat.width, origOffset: 0 },
      { x: plat.x + 5000, y: gy - 90 },
      gy,
      doc.surface,
      doc.summitX,
      true,
    );
    assert.equal(plat.width, CUSTOM_ITEM_BOUNDS.platformWidth.max);

    mutateHandle(
      plat,
      { handleKind: 'yOffset', origX: plat.x, origSpan: plat.width, origOffset: 0 },
      { x: plat.x, y: gy + 500 },
      gy,
      doc.surface,
      doc.summitX,
      false,
    );
    assert.equal(plat.yOffset, -20);
  });
});

describe('CustomItemKind editor exhaustiveness', () => {
  it('covers every CustomItemKind across capabilities, catalog, palette copy, art, geometry, and paths', () => {
    const doc = makeDoc();
    const kinds = Object.keys(ITEM_EDITOR_CAPABILITIES) as CustomItemKind[];
    const catalogKinds = new Set(CATALOG.map((c) => c.kind));
    assert.equal(catalogKinds.size, kinds.length);

    const identityProject = (wx: number, wy: number) => ({ x: wx, y: wy });

    for (const kind of kinds) {
      assert.ok(catalogKinds.has(kind), `CATALOG missing ${kind}`);
      const entry = getCatalogEntry(kind);
      assert.ok(PALETTE_OBJECT_INFO[kind], `PALETTE_OBJECT_INFO missing ${kind}`);
      const svg = objectArtSvg(kind);
      assert.ok(svg.includes('<svg'), `objectArtSvg(${kind}) did not return SVG`);

      const item = entry.create(`test_${kind}`, 1000, -80);
      const anchor = getEditorItemAnchor(item, doc.surface);
      assert.ok(Number.isFinite(anchor.x) && Number.isFinite(anchor.y));
      const span = getEditorItemSpan(item);
      assert.ok(Number.isFinite(span.x1) && Number.isFinite(span.x2) && span.x2 >= span.x1);
      assert.equal(isItemYAdjustable(item), ITEM_EDITOR_CAPABILITIES[kind].yAdjustable);
      assert.equal(CUTOUT_SET.has(kind), ITEM_EDITOR_CAPABILITIES[kind].cutout);
      assert.equal(NON_HAZARD_SET.has(kind), ITEM_EDITOR_CAPABILITIES[kind].nonHazard);
      assert.equal(GROUND_ANCHORED_SET.has(kind), ITEM_EDITOR_CAPABILITIES[kind].groundAnchored);

      const paths = buildItemPaths(item, doc.surface, entry.color, identityProject);
      assert.equal(typeof paths.shapeD, 'string');
      assert.equal(typeof paths.accentD, 'string');
    }
  });
});

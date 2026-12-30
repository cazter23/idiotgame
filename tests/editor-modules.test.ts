import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CUSTOM_ITEM_BOUNDS,
  createBlankCustomLevel,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { CATALOG, getCatalogEntry, PROP_KIND_OPTIONS } from '../src/editor/catalog';
import { EditorInspector } from '../src/editor/inspector';
import { EditorPalettePanel } from '../src/editor/ui-palette';
import type { EditorMinimap } from '../src/editor/ui-minimap';
import type { EditorSelection } from '../src/editor/selection';
import { withFakeDom, type FakeElement } from './fake-dom';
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

function walkFake(root: FakeElement, visit: (el: FakeElement) => void): void {
  visit(root);
  for (const child of root.children) walkFake(child, visit);
}

function findAllFake(root: FakeElement, pred: (el: FakeElement) => boolean): FakeElement[] {
  const out: FakeElement[] = [];
  walkFake(root, (el) => {
    if (pred(el)) out.push(el);
  });
  return out;
}

function inspectorCallbacks(
  apply: (mutator: (doc: CustomLevelDoc) => void, commit: boolean) => void,
) {
  return {
    onMutate: apply,
    onDuplicateItem: () => {},
    onDeleteItem: () => {},
    onDeleteNode: () => {},
    onFocusX: () => {},
    onGenerateTerrain: () => {},
    onApplyTerrainStamp: () => {},
    onRandomizeLook: () => {},
  };
}

function findNumberControl(host: FakeElement, labelText: string) {
  const labels = findAllFake(host, (el) => el.tag === 'label' && el.textContent === labelText);
  assert.equal(labels.length, 1, `expected one field labeled "${labelText}"`);
  const head = labels[0].parentNode;
  assert.ok(head);
  const input = head.children.find((child) => child.tag === 'input');
  assert.ok(input, `expected numeric input for "${labelText}"`);
  const field = head.parentNode;
  assert.ok(field);
  const range = field.children.find((child) => child.tag === 'input' && child !== input);
  assert.ok(range, `expected range slider for "${labelText}"`);
  const meta = field.children.find((child) => child.classList.contains('ed-field-meta'));
  assert.ok(meta);
  const hint = findAllFake(meta, (el) => el.classList.contains('ed-field-range'))[0];
  assert.ok(hint);
  return { label: labels[0], input, range, hint };
}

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

describe('Field Architect inspector disclosure, units, and prop palette tiles', () => {
  it('keeps Look open while nested story and fine-tune drawers start collapsed', () => {
    withFakeDom(() => {
      const host = document.createElement('div') as unknown as FakeElement;
      const inspector = new EditorInspector(host as unknown as HTMLElement, inspectorCallbacks(() => {}));
      const doc = createBlankCustomLevel('Disclosure Test');
      inspector.render(doc, { kind: 'none' }, []);
      const details = findAllFake(host, (el) => el.tag === 'details' && Boolean(el.dataset.section));
      const bySection = new Map(details.map((el) => [el.dataset.section, el]));
      const isOpen = (el: FakeElement) => Boolean((el as unknown as { open?: boolean }).open);

      assert.ok(bySection.has('look'));
      assert.equal(isOpen(bySection.get('look')!), true, 'Look & Atmosphere starts open');
      assert.equal(isOpen(bySection.get('identity')!), true, 'Identity starts open');
      assert.ok(bySection.has('look-fine-tune'));
      assert.equal(isOpen(bySection.get('look-fine-tune')!), false, 'fine-tune drawer starts collapsed');
      assert.ok(bySection.has('identity-story'));
      assert.equal(isOpen(bySection.get('identity-story')!), false, 'story drawer starts collapsed');
      assert.ok(bySection.get('look-fine-tune')!.classList.contains('ed-insp-subdetails'));
      assert.ok(bySection.get('identity-story')!.classList.contains('ed-insp-subdetails'));
    });
  });

  it('humanizes ms fields as seconds and writes clamped milliseconds back to the doc', () => {
    withFakeDom(() => {
      const host = document.createElement('div') as unknown as FakeElement;
      const commits: boolean[] = [];
      const inspector = new EditorInspector(
        host as unknown as HTMLElement,
        inspectorCallbacks((mutator, commit) => {
          mutator(doc);
          commits.push(commit);
        }),
      );
      const doc = createBlankCustomLevel('Timing Units');
      doc.items = [
        {
          id: 'mover',
          kind: 'movingPlatform',
          x: 1200,
          yOffset: -100,
          dx: 220,
          dy: -80,
          width: 150,
          periodMs: 4600,
          trigger: 'cycle',
          style: 'counterweight',
        },
      ];
      inspector.render(doc, { kind: 'item', id: 'mover' }, []);
      const control = findNumberControl(host, 'Cycle Time (s)');
      assert.equal(control.input.value, '4.6');
      assert.equal(control.range.value, '4.6');
      assert.equal(control.hint.textContent, 'Range 1.6–14 s');
      assert.equal(control.input.step, '0.2');

      control.input.value = '2.4';
      control.input.trigger('change');
      const mover = doc.items[0];
      assert.equal(mover.kind === 'movingPlatform' ? mover.periodMs : null, 2400);
      assert.equal(commits.at(-1), true);

      control.input.value = '99';
      control.input.trigger('change');
      assert.equal(mover.kind === 'movingPlatform' ? mover.periodMs : null, 14000);
      assert.equal(control.input.value, '14');
    });
  });

  it('humanizes rad fields as degrees and writes clamped radians back to the doc', () => {
    withFakeDom(() => {
      const host = document.createElement('div') as unknown as FakeElement;
      const inspector = new EditorInspector(
        host as unknown as HTMLElement,
        inspectorCallbacks((mutator, commit) => {
          mutator(doc);
          void commit;
        }),
      );
      const doc = createBlankCustomLevel('Angle Units');
      doc.items = [
        {
          id: 'prism',
          kind: 'solarPrism',
          x: 2400,
          yOffset: -220,
          minAngle: 0.9,
          maxAngle: 2.24,
          range: 460,
          periodMs: 4200,
          phaseOffsetMs: 0,
        },
      ];
      inspector.render(doc, { kind: 'item', id: 'prism' }, []);
      const minCtl = findNumberControl(host, 'Min Angle (°)');
      const maxCtl = findNumberControl(host, 'Max Angle (°)');
      assert.equal(minCtl.input.value, '52');
      assert.equal(maxCtl.input.value, '128');
      assert.equal(maxCtl.hint.textContent, 'Range -180–180°');
      assert.equal(maxCtl.input.step, '1');

      maxCtl.input.value = '90';
      maxCtl.input.trigger('change');
      const prism = doc.items[0];
      assert.equal(prism.kind === 'solarPrism' ? prism.maxAngle : null, 1.571);

      maxCtl.input.value = '999';
      maxCtl.input.trigger('change');
      assert.equal(prism.kind === 'solarPrism' ? prism.maxAngle : null, 3.14);
      assert.equal(maxCtl.input.value, '180');
    });
  });

  it('renders all 34 prop variant tiles in Scenery and searches variants by name', () => {
    withFakeDom(() => {
      const root = document.createElement('div') as unknown as HTMLDivElement;
      const minimap = {
        track: document.createElement('div'),
        readout: document.createElement('span'),
      } as unknown as EditorMinimap;
      const placeCalls: Array<{ kind: CustomItemKind; propKind?: string }> = [];
      const palette = new EditorPalettePanel({
        root,
        minimap,
        isCompact: () => false,
        isDrawerOpen: () => false,
        setDrawerOpen: () => {},
        isEditVisible: () => true,
        onPlaceKindChange: (kind, propKind) => placeCalls.push({ kind, propKind }),
        onToolChange: () => {},
        onDropPlace: () => {},
        onOpenSavePrefab: () => {},
        onOpenRenamePrefab: () => {},
      });
      const snapshot = (placePropKind?: (typeof PROP_KIND_OPTIONS)[number]['propKind']) => ({
        tool: 'place' as const,
        placeKind: 'prop' as const,
        placePropKind,
        selection: { kind: 'none' } as EditorSelection,
      });
      const grid = palette.grid as unknown as FakeElement;
      const paletteEl = palette.element as unknown as FakeElement;
      palette.sync(snapshot('cairn'));
      palette.selectCategoryFilter('scenery');
      const variantCards = grid.children.filter((card) => Boolean(card.dataset.propKind));
      assert.equal(variantCards.length, PROP_KIND_OPTIONS.length);
      assert.equal(variantCards.length, 34);
      const marmot = variantCards.find((card) => card.dataset.propKind === 'marmot');
      assert.ok(marmot);
      assert.match(marmot!.textContent, /Marmot/);
      assert.equal(marmot!.classList.contains('is-active'), false);
      const cairn = variantCards.find((card) => card.dataset.propKind === 'cairn');
      assert.ok(cairn?.classList.contains('is-active'));

      marmot!.click();
      assert.deepEqual(placeCalls.at(-1), { kind: 'prop', propKind: 'marmot' });

      palette.sync(snapshot('marmot'));
      const activeAfter = grid.children.find((card) => card.dataset.propKind === 'marmot');
      assert.ok(activeAfter?.classList.contains('is-active'));

      palette.selectCategoryFilter('all');
      const noQueryVariants = grid.children.filter((card) => Boolean(card.dataset.propKind));
      assert.equal(noQueryVariants.length, 0, 'All tab stays compact without a search');
      assert.equal(
        grid.children.filter((card) => card.dataset.kind === 'prop' && !card.dataset.propKind).length,
        1,
      );

      const search = findAllFake(
        paletteEl,
        (el) => el.tag === 'input' && el.classList.contains('ed-search-input'),
      )[0];
      assert.ok(search);
      search.value = 'marmot cameo';
      search.trigger('input');
      const matches = grid.children.filter((card) => Boolean(card.dataset.propKind));
      assert.equal(matches.length, 1);
      assert.equal(matches[0].dataset.propKind, 'marmot');

      search.value = 'snowman';
      search.trigger('input');
      const snowmanMatches = grid.children.filter((card) => Boolean(card.dataset.propKind));
      assert.ok(snowmanMatches.some((card) => card.dataset.propKind === 'hikerSnowman'));

      search.value = 'campfire';
      search.trigger('input');
      const campfireMatches = grid.children.filter((card) => Boolean(card.dataset.propKind));
      assert.ok(campfireMatches.some((card) => card.dataset.propKind === 'campfireRing'));

      // Searching "prop" or "scenery" surfaces individual variants without a duplicate generic Prop card.
      search.value = 'prop';
      search.trigger('input');
      assert.equal(grid.children.filter((card) => Boolean(card.dataset.propKind)).length, 34);
      assert.equal(grid.children.filter((card) => card.dataset.kind === 'prop' && !card.dataset.propKind).length, 0);
      palette.destroy();
    });
  });

  it('keeps Repeat active and highlights Repeating badge when picking objects in Repeat tool', () => {
    withFakeDom(() => {
      const root = document.createElement('div') as unknown as HTMLDivElement;
      const minimap = {
        track: document.createElement('div'),
        readout: document.createElement('span'),
      } as unknown as EditorMinimap;
      const placeCalls: Array<{ kind: CustomItemKind; propKind?: string }> = [];
      const toolCalls: string[] = [];
      const palette = new EditorPalettePanel({
        root,
        minimap,
        isCompact: () => false,
        isDrawerOpen: () => false,
        setDrawerOpen: () => {},
        isEditVisible: () => true,
        onPlaceKindChange: (kind, propKind) => placeCalls.push({ kind, propKind }),
        onToolChange: (tool) => toolCalls.push(tool),
        onDropPlace: () => {},
        onOpenSavePrefab: () => {},
        onOpenRenamePrefab: () => {},
      });
      const grid = palette.grid as unknown as FakeElement;
      palette.sync({
        tool: 'repeat',
        placeKind: 'bear',
        selection: { kind: 'none' },
      });
      const bearCard = grid.children.find((card) => card.dataset.kind === 'bear');
      assert.ok(bearCard?.classList.contains('is-active'), 'active repeat kind is highlighted');
      const stateBadge = bearCard!.children.find((el) => el.classList.contains('ed-card-state'));
      assert.ok(stateBadge, 'active repeat card renders a state badge');
      assert.match(stateBadge!.innerHTML, /Repeating/);

      const platCard = grid.children.find((card) => card.dataset.kind === 'platform');
      assert.ok(platCard);
      platCard!.click();
      assert.deepEqual(placeCalls.at(-1), { kind: 'platform', propKind: undefined });
      assert.deepEqual(toolCalls, [], 'picking an object while repeating does not kick back to Place');
      palette.destroy();
    });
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

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LEVEL_V2,
  CUSTOM_LIMITS,
  cloneCustomLevel,
  compileCustomLevel,
  createBlankCustomLevel,
  normalizeCustomLevel,
  validateCustomLevel,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { CUSTOM_CODE_PREFIX, CUSTOM_CODE_PREFIX_V2, decodeCustomLevel, encodeCustomLevel } from '../src/sim/custom-codec';
import { resolveAllowedLoadout, type PowerKind } from '../src/sim/powers';
import { touchShortcutHelp } from '../src/ui/power-meta';
import { GARY } from '../src/sim/config';
import { Sim } from '../src/sim/sim';
import { Bear, BounceMushroom, ChomperPlant, Goat, HotSpringGeyser } from '../src/sim/hazards';
import { getCatalogEntry } from '../src/editor/catalog';
import { DocOps, type DocOpsContext } from '../src/editor/controller/doc-ops';
import { computeHandles, mutateHandle } from '../src/editor/gizmo-handles';
import { EditorInspector } from '../src/editor/inspector';
import { isItemYAdjustable } from '../src/editor/operations';
import { withFakeDom, type FakeElement } from './fake-dom';

function flatDoc(name = 'Pass B Test'): CustomLevelDoc {
  const doc = createBlankCustomLevel(name);
  doc.summitX = 8000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 4000, y: 3000 },
    { x: 8000, y: 3000 },
  ];
  return doc;
}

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

function inspectorCallbacks(apply: (mutator: (doc: CustomLevelDoc) => void, commit: boolean) => void) {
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

test('CUSTOM_LIMITS warns gently at 95 items and hard-errors above 140', () => {
  const doc = createBlankCustomLevel('Dense Peak');
  doc.summitX = 12000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 4000, y: 2800 },
    { x: 8000, y: 2600 },
    { x: 12000, y: 2400 },
  ];
  const signs = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `sign-${i}`,
      kind: 'sign' as const,
      x: 400 + i * 100,
      text: `S${i}`,
    }));

  assert.equal(CUSTOM_LIMITS.maxItems, 140);
  assert.equal(CUSTOM_LIMITS.maxNodes, 140);
  assert.equal(CUSTOM_LIMITS.softMaxItems, 90);

  doc.items = signs(95);
  const issues = validateCustomLevel(doc);
  assert.equal(issues.filter((i) => i.severity === 'error').length, 0);
  assert.ok(
    issues.some(
      (i) =>
        i.severity === 'warning' &&
        i.message === 'Dense course (95 items) — may dip FPS on mobile devices.',
    ),
    'expected the exact soft dense-course warning',
  );

  const tooMany = cloneCustomLevel(doc);
  tooMany.items = signs(CUSTOM_LIMITS.maxItems + 1);
  assert.ok(
    validateCustomLevel(tooMany).some((i) => i.severity === 'error' && /too many/i.test(i.message)),
  );
});

test('KGA2_ round-trips wide rules, zero Faith regen, and sub-3 allowed sparse kits', () => {
  for (const allowed of [['gust'], ['gust', 'nimbus']] as PowerKind[][]) {
    const doc = flatDoc(`Rules ${allowed.join('-')}`);
    doc.version = CUSTOM_LEVEL_V2;
    doc.rules = {
      gravityScale: 0.25,
      walkSpeedScale: 0.4,
      faithMaxScale: 3,
      faithRegenScale: 0,
      windBias: -2,
      allowedPowers: allowed,
    };
    const code = encodeCustomLevel(doc);
    assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2));
    const decoded = decodeCustomLevel(code);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.deepEqual(decoded.doc.rules, doc.rules);
      assert.deepEqual(decoded.doc.rules?.allowedPowers, allowed);
    }
  }
});

test('KGA2_ round-trips yOffset for all 8 elevated ground items and keeps legacy codes clean', () => {
  const elevated: CustomItem[] = [
    { id: 'bear', kind: 'bear', x: 600, patrolHalfWidth: 80, facing: -1, yOffset: -140, lureText: 'big puppy' },
    { id: 'goat', kind: 'goat', x: 900, yOffset: -130, facing: 1 },
    { id: 'chomper', kind: 'chomper', x: 1200, yOffset: -120, facing: -1 },
    { id: 'geyser', kind: 'geyser', x: 1500, yOffset: -110, gentle: true },
    { id: 'mushroom', kind: 'mushroom', x: 1800, yOffset: -100, radius: 40, bounceVy: 15 },
    { id: 'prop', kind: 'prop', x: 2100, propKind: 'cairn', yOffset: -90 },
    { id: 'checkpoint', kind: 'checkpoint', x: 2400, label: 'High Flag', yOffset: -80 },
    { id: 'triggerPad', kind: 'triggerPad', x: 2700, width: 64, yOffset: -70 },
  ];
  const doc = flatDoc('Elevated Codec');
  doc.version = CUSTOM_LEVEL_V2;
  doc.items = elevated;
  const code = encodeCustomLevel(doc);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2));
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, !decoded.ok ? decoded.error : '');
  if (decoded.ok) assert.deepEqual(decoded.doc.items, elevated);

  // Legacy KGA2_ codes without the trailing yOffset element decode with yOffset === undefined.
  const legacy = cloneCustomLevel(doc);
  legacy.items = elevated.map((item) => {
    const copy = { ...item } as CustomItem & { yOffset?: number };
    delete copy.yOffset;
    return copy as CustomItem;
  });
  const legacyCode = encodeCustomLevel(legacy);
  assert.ok(legacyCode.startsWith(CUSTOM_CODE_PREFIX_V2));
  const legacyDecoded = decodeCustomLevel(legacyCode);
  assert.equal(legacyDecoded.ok, true);
  if (legacyDecoded.ok) {
    for (const item of legacyDecoded.doc.items) assert.equal((item as { yOffset?: number }).yOffset, undefined);
  }

  // Legacy KGA1_ v1 ground items still decode cleanly without yOffset.
  const v1 = flatDoc('V1 Legacy');
  v1.items = [
    { id: 'v1-bear', kind: 'bear', x: 600 },
    { id: 'v1-mushroom', kind: 'mushroom', x: 900 },
  ];
  const v1Code = encodeCustomLevel(v1);
  assert.ok(v1Code.startsWith(CUSTOM_CODE_PREFIX));
  const v1Decoded = decodeCustomLevel(v1Code);
  assert.equal(v1Decoded.ok, true);
  if (v1Decoded.ok) assert.ok(v1Decoded.doc.items.every((item) => (item as { yOffset?: number }).yOffset === undefined));

  // normalizeCustomLevel clamps and omits zero offsets.
  const clamped = cloneCustomLevel(doc);
  clamped.items = [
    { id: 'low', kind: 'mushroom', x: 600, yOffset: -999 },
    { id: 'high', kind: 'checkpoint', x: 900, yOffset: 999 },
    { id: 'zero', kind: 'prop', x: 1200, propKind: 'cairn', yOffset: 0 },
  ];
  const norm = normalizeCustomLevel(clamped);
  assert.equal(norm.items[0].kind === 'mushroom' ? norm.items[0].yOffset : null, CUSTOM_ITEM_BOUNDS.groundItemYOffset.min);
  assert.equal(norm.items[1].kind === 'checkpoint' ? norm.items[1].yOffset : null, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max);
  assert.equal((norm.items[2] as { yOffset?: number }).yOffset, undefined);
});

test('allowedPowers gust-only compiles and runs with a 1-power loadout and zero Faith regen', () => {
  const doc = flatDoc('Gust Only');
  doc.loadout = ['gust', 'earth', 'boulder'];
  doc.rules = { allowedPowers: ['gust'], faithRegenScale: 0 };
  const level = compileCustomLevel(doc);
  assert.deepEqual(level.defaultLoadout, ['gust']);

  const sim = new Sim({ level, seed: 3 });
  assert.deepEqual(sim.loadout, ['gust']);
  assert.deepEqual(sim.powers.loadout, ['gust']);
  assert.equal(sim.powers.has('earth'), false);
  assert.equal(sim.powers.has('boulder'), false);

  sim.powers.energy = 10;
  for (let i = 0; i < 120; i++) sim.tick();
  assert.ok(sim.powers.energy <= 10 + 1e-6, `faith regen should stay zero, got ${sim.powers.energy}`);

  const doc2 = flatDoc('Gust Nimbus');
  doc2.loadout = ['gust', 'earth', 'boulder'];
  doc2.rules = { allowedPowers: ['gust', 'nimbus'] };
  const level2 = compileCustomLevel(doc2);
  assert.deepEqual(level2.defaultLoadout, ['gust', 'nimbus']);
  const sim2 = new Sim({ level: level2, seed: 4, loadout: ['gust', 'earth', 'boulder'] });
  assert.deepEqual(sim2.loadout, ['gust', 'nimbus']);

  assert.deepEqual(resolveAllowedLoadout(['gust', 'earth', 'boulder'], ['gust']), ['gust']);
  assert.deepEqual(resolveAllowedLoadout(['gust', 'earth', 'boulder'], ['gust', 'nimbus']), ['gust', 'nimbus']);
  assert.deepEqual(resolveAllowedLoadout(['gust', 'tether', 'earth'], ['gust', 'earth', 'tether']), [
    'gust',
    'tether',
    'earth',
  ]);
  assert.doesNotMatch(touchShortcutHelp(['gust']), /then tap a spot/);
});

test('elevated mushroom, geyser, chomper, bear, goat, checkpoint, and triggerPad stay at their elevated y', () => {
  const doc = flatDoc('Elevated Runtime');
  const yOffset = -150;
  const groundY = 3000;
  const elevatedY = groundY + yOffset;
  doc.items = [
    { id: 'shroom', kind: 'mushroom', x: 600, yOffset },
    { id: 'geyser', kind: 'geyser', x: 900, yOffset, gentle: true },
    { id: 'chomper', kind: 'chomper', x: 1200, yOffset, facing: -1 },
    { id: 'bear', kind: 'bear', x: 1800, patrolHalfWidth: 40, yOffset },
    { id: 'goat', kind: 'goat', x: 2200, patrolHalfWidth: 30, yOffset },
    { id: 'flag', kind: 'checkpoint', x: 2800, yOffset, label: 'High Flag' },
    { id: 'pad', kind: 'triggerPad', x: 3200, width: 64, yOffset },
  ];
  const level = compileCustomLevel(doc);
  assert.equal(level.mushrooms?.[0].y, elevatedY);
  assert.equal(level.geysers?.[0].y, elevatedY);
  assert.equal(level.chompers?.[0].y, elevatedY);
  assert.equal(level.bears[0].y, elevatedY - 26);
  assert.equal(level.goats?.[0].y, elevatedY);
  assert.equal(level.checkpoints?.[0].y, elevatedY);
  assert.equal(level.triggerPads?.[0].y, elevatedY);

  const sim = new Sim({ level, seed: 8 });
  const mush = sim.hazardsOf(BounceMushroom)[0];
  const geyser = sim.hazardsOf(HotSpringGeyser)[0];
  const chomper = sim.hazardsOf(ChomperPlant)[0];
  const bear = sim.hazardsOf(Bear)[0];
  const goat = sim.hazardsOf(Goat)[0];
  assert.equal(mush.groundY, elevatedY);
  assert.equal(geyser.groundY, elevatedY);
  assert.equal(geyser.lurePoint().y, elevatedY - GARY.radius);
  assert.equal(chomper.groundY, elevatedY);
  assert.ok(mush.capBody.position.y < groundY - 100);

  for (let i = 0; i < 120; i++) sim.tick();
  assert.ok(
    Math.abs(bear.body.position.y - (elevatedY - 26)) < 12,
    `elevated bear should stay anchored above platform deck (got y=${bear.body.position.y.toFixed(1)})`,
  );
  assert.ok(
    Math.abs(goat.body.position.y - goat.startY) < 12 && goat.body.position.y < groundY - 100,
    `elevated goat should stay anchored (got y=${goat.body.position.y.toFixed(1)})`,
  );

  const cp = level.checkpoints![0];
  const cpY = cp.y!;
  sim.teleportGary(cp.x + 30, cpY + 200);
  sim.tick();
  assert.equal(sim.reachedCheckpoints.has(0), false, 'ground pass under an elevated flag should not trigger it');
  sim.teleportGary(cp.x + 30, cpY - GARY.radius);
  sim.tick();
  assert.equal(sim.reachedCheckpoints.has(0), true);
  assert.equal(sim.checkpoint.x, cp.x);
  assert.equal(sim.checkpoint.y, cpY - GARY.radius - 4);

  const pad = level.triggerPads![0];
  const padY = pad.y!;
  sim.teleportGary(pad.x, groundY - GARY.radius - 4);
  sim.tick();
  assert.equal(sim.triggerPadPressed[0], false, 'ground step under an elevated trigger pad should not press it');
  sim.teleportGary(pad.x, padY - GARY.radius);
  sim.tick();
  assert.equal(sim.triggerPadPressed[0], true);
});

test('catalog elevation fields, y-adjustable capabilities, and gizmo handles cover all 8 ground items', () => {
  const doc = flatDoc('Elevation Handles');
  const identity = (wx: number, wy: number) => ({ x: wx, y: wy });
  const kinds: CustomItemKind[] = ['mushroom', 'checkpoint', 'triggerPad', 'geyser', 'bear', 'goat', 'chomper', 'prop'];
  for (const kind of kinds) {
    const entry = getCatalogEntry(kind);
    const field = entry.fields.find((f) => f.key === 'yOffset');
    assert.ok(field && field.type === 'number', `${kind} should expose yOffset field`);
    assert.equal(field.label, 'Height Offset');
    assert.equal(field.defaultValue, 0);
    const item = entry.create(`test_${kind}`, 1200);
    assert.equal(isItemYAdjustable(item), true);
    const handles = computeHandles(item, doc.surface, identity);
    assert.ok(handles.some((h) => h.kind === 'yOffset'), `${kind} should have a yOffset handle`);
    mutateHandle(
      item,
      { handleKind: 'yOffset', origX: 1200, origSpan: 100, origOffset: 0 },
      { x: 1200, y: 3000 - 120 },
      3000,
      doc.surface,
      doc.summitX,
      false,
    );
    assert.equal((item as { yOffset?: number }).yOffset, -120, `${kind} yOffset handle should update the item`);
  }
});

test('inspector Allowed Powers chips update rules, prune loadout, and disable banned kit powers', () => {
  withFakeDom(() => {
    const host = document.createElement('div') as unknown as FakeElement;
    const doc = createBlankCustomLevel('Allowed Powers Test');
    doc.loadout = ['gust', 'nimbus', 'earth'];
    const inspector = new EditorInspector(
      host as unknown as HTMLElement,
      inspectorCallbacks((mutator) => {
        mutator(doc);
      }),
    );
    inspector.render(doc, { kind: 'none' }, []);

    const chips = findAllFake(host, (el) => el.tag === 'button' && Boolean(el.dataset.allowedPower));
    assert.equal(chips.length, 5);
    for (const chip of chips) assert.equal(chip.getAttribute('aria-pressed'), 'true');

    const nimbusChip = chips.find((chip) => chip.dataset.allowedPower === 'nimbus');
    assert.ok(nimbusChip);
    nimbusChip.click();
    assert.deepEqual(doc.rules?.allowedPowers, ['gust', 'earth', 'boulder', 'tether', 'chrono']);
    assert.deepEqual(doc.loadout, ['gust', 'earth', 'boulder']);
    assert.equal(doc.loadout.includes('nimbus'), false);

    const kitButtons = findAllFake(
      host,
      (el) => el.tag === 'button' && el.classList.contains('ed-power-btn') && Boolean(el.dataset.power),
    );
    const nimbusKit = kitButtons.find((btn) => btn.dataset.power === 'nimbus');
    assert.ok(nimbusKit);
    assert.equal(nimbusKit.disabled, true);
    assert.equal(nimbusKit.title, 'Disabled in Allowed Powers');

    // Banning all remaining spot powers produces a Gust-only kit cleanly.
    for (const chip of chips) {
      if (chip !== nimbusChip) chip.click();
    }
    assert.deepEqual(doc.rules?.allowedPowers, ['gust']);
    assert.deepEqual(doc.loadout, ['gust']);

    for (const chip of chips) chip.click();
    assert.equal(doc.rules?.allowedPowers, undefined);
  });
});

test('placing elevated ground items auto-snaps to platform tops but not near the ground', () => {
  withFakeDom(() => {
    const doc = createBlankCustomLevel('Auto Snap');
    doc.summitX = 4000;
    doc.surface = [
      { x: 0, y: 3000 },
      { x: 4000, y: 3000 },
    ];
    doc.items = [{ id: 'plat', kind: 'platform', x: 1400, width: 160, yOffset: -90 }];
    const ctx: DocOpsContext = {
      destroyed: false,
      mode: 'edit',
      doc,
      selection: { kind: 'none' },
      tool: 'place',
      mutate: (fn) => fn(doc),
      syncAll: () => {},
      clampSelection: () => {},
      notifyOrientation: () => {},
      toast: () => {},
      cue: () => {},
      noteRecentKind: () => {},
      openStorageError: () => {},
      resetCameraToDefault: () => {},
      cameraX: 0,
      clearCheckResult: () => {},
    };
    const ops = new DocOps(ctx);
    ops.snap = { enabled: false, step: 10, showGrid: false };

    ops.placeItemAt('mushroom', 1400, 2900);
    const mushroom = doc.items.find((it) => it.kind === 'mushroom');
    assert.ok(mushroom && mushroom.kind === 'mushroom');
    assert.equal(mushroom.yOffset, -90, 'mushroom dropped on a platform should snap to its deck');

    ops.placeItemAt('checkpoint', 1440, 2890);
    const onPlatform = doc.items.find((it) => it.kind === 'checkpoint');
    assert.ok(onPlatform && onPlatform.kind === 'checkpoint');
    assert.equal(onPlatform.yOffset, -90, 'checkpoint dropped on a platform should snap to its deck');

    ops.placeItemAt('checkpoint', 2600, 2990);
    const nearGround = doc.items.filter((it) => it.kind === 'checkpoint').at(-1);
    assert.ok(nearGround && nearGround.kind === 'checkpoint');
    assert.equal(nearGround.yOffset, undefined, 'checkpoint dropped near the ground stays ground-anchored');
  });
});

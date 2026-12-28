import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  cloneCustomLevel,
  compileCustomLevel,
  createBlankCustomLevel,
  getTriggerPadTargets,
  normalizeCustomLevel,
  type CustomItem,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { CUSTOM_CODE_PREFIX_V2, decodeCustomLevel, encodeCustomLevel } from '../src/sim/custom-codec';
import { GARY } from '../src/sim/config';
import { CosmicRubberStamp, CrumbleBridge, NervousSunFlare, RollingBoulder } from '../src/sim/hazards';
import { Sim } from '../src/sim/sim';
import { getCatalogEntry } from '../src/editor/catalog';
import { EditorInspector } from '../src/editor/inspector';
import { capturePrefab, clonePrefab } from '../src/editor/prefabs';
import { makeTestLevel } from './helpers';
import { withFakeDom, type FakeElement } from './fake-dom';

function flatDoc(name = 'Pass C Test'): CustomLevelDoc {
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

test('KGA2_ round-trips multi-target trigger pads with delay and keeps legacy single-target codes clean', () => {
  const doc = flatDoc('Multi Target Codec');
  doc.items = [
    { id: 'pad', kind: 'triggerPad', x: 1200, width: 72, targetIds: ['bridge', 'stamp', 'flare'], delayMs: 350 },
    { id: 'legacy-pad', kind: 'triggerPad', x: 1600, width: 64, targetId: 'mover' },
    { id: 'bridge', kind: 'crumbleBridge', x: 2000, width: 220, yOffset: -40 },
    { id: 'mover', kind: 'movingPlatform', x: 2400, yOffset: -100, dx: 180, dy: -60, width: 150 },
  ];
  const code = encodeCustomLevel(doc);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2));
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, !decoded.ok ? decoded.error : '');
  if (!decoded.ok) return;

  const pad = decoded.doc.items[0];
  assert.equal(pad.kind, 'triggerPad');
  if (pad.kind === 'triggerPad') {
    assert.deepEqual(pad.targetIds, ['bridge', 'stamp', 'flare']);
    assert.equal(pad.delayMs, 350);
  }
  const legacy = decoded.doc.items.find((it) => it.id === 'legacy-pad');
  assert.equal(legacy?.kind, 'triggerPad');
  if (legacy?.kind === 'triggerPad') {
    assert.equal(legacy.targetId, 'mover');
    assert.equal(legacy.targetIds, undefined);
    assert.equal(legacy.delayMs, undefined);
  }

  assert.deepEqual(getTriggerPadTargets({ targetId: 'a', targetIds: ['a', 'b', 'b', 'c'] }), ['a', 'b', 'c']);

  const normalized = normalizeCustomLevel(doc);
  const normPad = normalized.items[0];
  assert.equal(normPad.kind, 'triggerPad');
  if (normPad.kind === 'triggerPad') {
    assert.deepEqual(normPad.targetIds, ['bridge', 'stamp', 'flare']);
    assert.equal(normPad.delayMs, 350);
  }
  const zeroDelay = cloneCustomLevel(doc);
  zeroDelay.items = [
    { id: 'zero', kind: 'triggerPad', x: 1200, width: 64, targetIds: ['a', 'a', 'b'], delayMs: 0 },
  ];
  const zeroNorm = normalizeCustomLevel(zeroDelay);
  const zeroPad = zeroNorm.items[0];
  assert.equal(zeroPad.kind, 'triggerPad');
  if (zeroPad.kind === 'triggerPad') {
    assert.deepEqual(zeroPad.targetIds, ['a', 'b']);
    assert.equal(zeroPad.delayMs, undefined);
  }
  assert.equal(CUSTOM_ITEM_BOUNDS.triggerPadDelayMs.max, 5000);
});

test('Sim fires delayed multi-target trigger pad only after delay for bridge, stamp, flare, and boulder zone', () => {
  const level = makeTestLevel({
    triggerPads: [
      {
        id: 'pad',
        x: 200,
        width: 64,
        targetIds: ['bridge', 'stamp', 'flare', 'rocks'],
        delayMs: 300,
      },
    ],
    crumbleBridges: [{ id: 'bridge', x1: 400, x2: 560, y: 1800 }],
    rubberStamps: [
      {
        id: 'stamp',
        x: 700,
        groundY: 1800,
        hoverHeight: 200,
        periodMs: 60000,
        telegraphMs: 2000,
        phaseOffsetMs: 50000,
      },
    ],
    sunFlares: [
      {
        id: 'flare',
        x: 900,
        groundY: 1800,
        height: 300,
        periodMs: 60000,
        telegraphMs: 1600,
        activeMs: 1400,
        phaseOffsetMs: 50000,
      },
    ],
    boulderZones: [
      {
        id: 'rocks',
        fromX: 1000,
        toX: 1080,
        spawn: { x: 1060, y: 1720 },
        minGapMs: 2000,
        maxGapMs: 3000,
      },
    ],
  });
  const sim = new Sim({ level, seed: 42 });
  const bridge = sim.hazardsOf(CrumbleBridge)[0];
  const stamp = sim.hazardsOf(CosmicRubberStamp)[0];
  const flare = sim.hazardsOf(NervousSunFlare)[0];
  assert.ok(bridge && stamp && flare);
  assert.equal(sim.engine.gravity.y, 1);

  sim.teleportGary(200);
  sim.tick();
  const triggeredAt = sim.now;
  assert.equal(sim.pendingTriggerFires.length, 4);
  assert.equal(bridge.state, 'intact');
  assert.equal(stamp.externalPaused, false);
  assert.equal(flare.externalPaused, false);
  assert.equal(sim.hazardsOf(RollingBoulder).length, 0);

  // 17 more ticks = 283 ms: still before the 300 ms delay.
  for (let i = 0; i < 17; i++) sim.tick();
  assert.ok(sim.now - triggeredAt < 300);
  assert.equal(sim.pendingTriggerFires.length, 4);
  assert.equal(bridge.state, 'intact');
  assert.equal(stamp.externalPaused, false);
  assert.equal(flare.externalPaused, false);
  assert.equal(sim.hazardsOf(RollingBoulder).length, 0);

  // 18 more ticks = 300 ms since trigger tick: all four targets fire together.
  sim.tick();
  assert.ok(sim.now - triggeredAt >= 300 - 1e-6);
  assert.equal(sim.pendingTriggerFires.length, 0);
  assert.equal(bridge.state, 'shaking');
  assert.equal(stamp.externalPaused, true);
  assert.equal(flare.externalPaused, true);
  assert.equal(sim.hazardsOf(RollingBoulder).length, 1);

  // Toggling paused hazards off resumes them cleanly.
  stamp.triggerToggle();
  flare.triggerToggle();
  assert.equal(stamp.externalPaused, false);
  assert.equal(flare.externalPaused, false);

  // Paused stamp stays parked at hover height safely.
  stamp.triggerToggle();
  const hoverY = stamp.bottomY;
  for (let i = 0; i < 120; i++) sim.tick();
  assert.equal(stamp.externalPaused, true);
  assert.equal(stamp.state, 'hover');
  assert.equal(stamp.bottomY, hoverY);
  assert.equal(sim.gary.alive, true);

  // Collapsing bridge rebuilds immediately when toggled while collapsed.
  bridge.reset();
  bridge.triggerToggle(sim.now);
  assert.equal(bridge.state, 'shaking');
  bridge.state = 'collapsed';
  bridge.triggerToggle(sim.now);
  assert.equal(bridge.state, 'intact');
});

test('KGA2_ round-trips Gary Quip and Sim fires once or respects 4 s cooldown', () => {
  const doc = flatDoc('Quip Codec');
  doc.items = [
    { id: 'quip-1', kind: 'quipTrigger', x: 900, text: 'oooh neat!!', once: true, yOffset: -80 },
    { id: 'quip-2', kind: 'quipTrigger', x: 1500, text: 'again again!!', once: false },
  ];
  const normalized = normalizeCustomLevel(doc);
  const code = encodeCustomLevel(normalized);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2));
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, !decoded.ok ? decoded.error : '');
  if (decoded.ok) assert.deepEqual(decoded.doc.items, normalized.items);

  const blankQuip = normalizeCustomLevel({
    ...flatDoc('Quip Defaults'),
    items: [{ id: 'q', kind: 'quipTrigger', x: 900, text: '   ' }],
  });
  const cleaned = blankQuip.items[0];
  assert.equal(cleaned.kind, 'quipTrigger');
  if (cleaned.kind === 'quipTrigger') {
    assert.equal(cleaned.text, 'ooh neat!!');
    assert.equal(cleaned.once, true);
  }
  assert.equal(CUSTOM_LIMITS.maxQuoteLength, 30);

  const onceLevel = makeTestLevel({
    quipTriggers: [{ x: 300, text: 'ooh neat!!', once: true }],
  });
  const onceSim = new Sim({ level: onceLevel, seed: 7 });
  onceSim.teleportGary(300);
  onceSim.tick();
  assert.equal(onceSim.gary.speech.text, 'ooh neat!!');
  const firstAt = onceSim.firedQuipAt.get(0);
  assert.ok(firstAt !== undefined);
  onceSim.teleportGary(700);
  onceSim.tick();
  onceSim.teleportGary(300);
  onceSim.tick();
  assert.equal(onceSim.firedQuipAt.get(0), firstAt, 'once quip should not fire twice');

  const repeatLevel = makeTestLevel({
    quipTriggers: [{ x: 300, text: 'again again!!', once: false }],
  });
  const repeatSim = new Sim({ level: repeatLevel, seed: 8 });
  repeatSim.teleportGary(300);
  repeatSim.tick();
  assert.equal(repeatSim.gary.speech.text, 'again again!!');
  const firedAt = repeatSim.firedQuipAt.get(0);
  assert.ok(firedAt !== undefined);
  repeatSim.teleportGary(700);
  repeatSim.tick();
  repeatSim.teleportGary(300);
  repeatSim.tick();
  assert.equal(repeatSim.firedQuipAt.get(0), firedAt, 'cooldown should suppress repeat before 4 s');
  repeatSim.debugSetClock(firedAt + 4001);
  repeatSim.teleportGary(300);
  repeatSim.tick();
  assert.ok((repeatSim.firedQuipAt.get(0) ?? 0) > firedAt, 'repeat quip should refire after 4 s cooldown');
});

test('KGA2_ round-trips Gravity Pocket and Sim multiplies gravity inside then restores base outside', () => {
  const doc = flatDoc('Gravity Pocket Codec');
  doc.items = [
    {
      id: 'pocket',
      kind: 'gravityZone',
      x: 2000,
      width: 420,
      height: 240,
      yOffset: -100,
      gravityScale: 0.35,
    },
  ];
  const normalized = normalizeCustomLevel(doc);
  const code = encodeCustomLevel(normalized);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2));
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, !decoded.ok ? decoded.error : '');
  if (decoded.ok) assert.deepEqual(decoded.doc.items, normalized.items);

  const compiled = compileCustomLevel(doc);
  const zone = compiled.gravityZones?.[0];
  assert.ok(zone);
  assert.deepEqual(zone, {
    x1: 1790,
    x2: 2210,
    yTop: 2660,
    yBottom: 2900,
    gravityScale: 0.35,
  });
  assert.equal(CUSTOM_ITEM_BOUNDS.gravityZoneHeight.default, 280);
  assert.equal(CUSTOM_ITEM_BOUNDS.gravityZoneScale.default, 0.35);

  const level = makeTestLevel({
    rules: { gravityScale: 0.8 },
    gravityZones: [{ x1: 200, x2: 600, yTop: 1500, yBottom: 1800, gravityScale: 0.5 }],
  });
  const sim = new Sim({ level, seed: 9 });
  assert.ok(Math.abs(sim.engine.gravity.y - 0.8) < 1e-9);

  sim.teleportGary(400, 1700);
  sim.tick();
  assert.ok(Math.abs(sim.engine.gravity.y - 0.4) < 1e-9, `expected 0.4 inside pocket, got ${sim.engine.gravity.y}`);

  sim.teleportGary(900, 1700);
  sim.tick();
  assert.ok(Math.abs(sim.engine.gravity.y - 0.8) < 1e-9, `expected 0.8 after leaving, got ${sim.engine.gravity.y}`);

  // Paused sun flare holds dormant and never kills Gary during the cooldown check window.
  const flareLevel = makeTestLevel({
    sunFlares: [{ id: 'flare', x: 400, groundY: 1800, periodMs: 3000, phaseOffsetMs: 0 }],
  });
  const flareSim = new Sim({ level: flareLevel, seed: 10 });
  const flare = flareSim.hazardsOf(NervousSunFlare)[0];
  flare.triggerToggle();
  flareSim.teleportGary(400);
  for (let i = 0; i < 180; i++) flareSim.tick();
  assert.equal(flare.phase, 'dormant');
  assert.equal(flare.intensity, 0);
  assert.equal(flareSim.gary.alive, true);
});

test('Editor inspector trigger pad chips and add-target dropdown toggle multiple targets cleanly', () => {
  withFakeDom(() => {
    const host = document.createElement('div') as unknown as FakeElement;
    const doc = flatDoc('Wiring Inspector');
    doc.items = [
      { id: 'pad', kind: 'triggerPad', x: 1200, width: 64 },
      { id: 'bridge-1', kind: 'crumbleBridge', x: 1500, width: 200, yOffset: 0 },
      { id: 'stamp-1', kind: 'rubberStamp', x: 1900 },
      { id: 'flare-1', kind: 'sunFlare', x: 2200 },
      { id: 'rocks-1', kind: 'boulderZone', x: 2500 },
    ];
    let picking: string | null = null;
    const inspector = new EditorInspector(host as unknown as HTMLElement, {
      ...inspectorCallbacks((mutator) => {
        mutator(doc);
      }),
      onToggleLinkPick: (padId) => {
        picking = picking === padId ? null : padId;
      },
      getLinkingPadId: () => picking,
    });
    inspector.render(doc, { kind: 'item', id: 'pad' }, []);

    const delayField = getCatalogEntry('triggerPad').fields.find((f) => f.key === 'delayMs');
    assert.ok(delayField && delayField.type === 'number');
    assert.equal(delayField.unit, 'ms');
    assert.equal(delayField.min, 0);
    assert.equal(delayField.max, 5000);

    const select = findAllFake(host, (el) => el.tag === 'select' && Boolean(el.dataset.addTarget))[0];
    assert.ok(select);
    assert.ok(findAllFake(select, (el) => el.tag === 'option' && el.textContent === '+ Add Target').length === 1);

    select.value = 'bridge-1';
    select.trigger('change');
    let pad = doc.items.find((it) => it.id === 'pad');
    assert.ok(pad && pad.kind === 'triggerPad');
    if (pad?.kind === 'triggerPad') {
      assert.equal(pad.targetId, 'bridge-1');
      assert.equal(pad.targetIds, undefined);
    }

    select.value = 'stamp-1';
    select.trigger('change');
    pad = doc.items.find((it) => it.id === 'pad');
    if (pad?.kind === 'triggerPad') {
      assert.equal(pad.targetId, 'bridge-1');
      assert.deepEqual(pad.targetIds, ['bridge-1', 'stamp-1']);
    }

    select.value = 'flare-1';
    select.trigger('change');
    inspector.render(doc, { kind: 'item', id: 'pad' }, []);
    pad = doc.items.find((it) => it.id === 'pad');
    if (pad?.kind === 'triggerPad') {
      assert.deepEqual(getTriggerPadTargets(pad), ['bridge-1', 'stamp-1', 'flare-1']);
    }
    const chips = findAllFake(host, (el) => el.classList.contains('ed-trigger-chip'));
    assert.equal(chips.length, 3);

    const bridgeChip = chips.find((el) => el.dataset.targetId === 'bridge-1');
    assert.ok(bridgeChip);
    bridgeChip.click();
    pad = doc.items.find((it) => it.id === 'pad');
    if (pad?.kind === 'triggerPad') {
      assert.equal(pad.targetId, 'stamp-1');
      assert.deepEqual(pad.targetIds, ['stamp-1', 'flare-1']);
    }

    const pickBtn = findAllFake(host, (el) => el.classList.contains('ed-pick-target-btn'))[0];
    assert.ok(pickBtn);
    assert.equal(pickBtn.textContent, 'Pick on Canvas');
    pickBtn.click();
    assert.equal(picking, 'pad');
    inspector.render(doc, { kind: 'item', id: 'pad' }, []);
    const pickBtnActive = findAllFake(host, (el) => el.classList.contains('ed-pick-target-btn'))[0];
    assert.ok(pickBtnActive);
    assert.equal(pickBtnActive.textContent, 'Done Picking');
    pickBtnActive.click();
    assert.equal(picking, null);
  });
});

test('New Pass C item kinds are fully wired in catalog, capabilities, art, paths, and handles', async () => {
  const { CATALOG } = await import('../src/editor/catalog');
  const { ITEM_EDITOR_CAPABILITIES } = await import('../src/editor/item-geometry');
  const { PALETTE_OBJECT_INFO } = await import('../src/editor/palette-info');
  const { objectArtSvg } = await import('../src/editor/object-art');
  const { computeHandles, mutateHandle } = await import('../src/editor/gizmo-handles');
  const { buildItemPaths } = await import('../src/editor/gizmo/item-paths');
  const { getRegisteredItemSpan } = await import('../src/sim/custom-registry');

  const doc = flatDoc('Pass C Exhaustiveness');
  const identity = (wx: number, wy: number) => ({ x: wx, y: wy });
  const kinds = Object.keys(ITEM_EDITOR_CAPABILITIES) as CustomItem['kind'][];
  for (const kind of ['quipTrigger', 'gravityZone'] as const) {
    assert.ok(kinds.includes(kind));
    assert.ok(CATALOG.some((e) => e.kind === kind));
    assert.ok(PALETTE_OBJECT_INFO[kind]);
    assert.ok(objectArtSvg(kind).includes('<svg'));
    const item = getCatalogEntry(kind).create(`test_${kind}`, 1200, -80);
    assert.ok(Number.isFinite(getRegisteredItemSpan(item).x1));
    const paths = buildItemPaths(item, doc.surface, '#fff', identity);
    assert.equal(typeof paths.shapeD, 'string');
    assert.equal(typeof paths.accentD, 'string');
    assert.ok(paths.shapeD.length > 0);
    const handles = computeHandles(item, doc.surface, identity);
    assert.ok(handles.length > 0);
  }

  assert.deepEqual(ITEM_EDITOR_CAPABILITIES.gravityZone, {
    cutout: false,
    nonHazard: true,
    groundAnchored: false,
    yAdjustable: true,
  });
  const gravity = getCatalogEntry('gravityZone').create('gz', 1200, -80) as Extract<CustomItem, { kind: 'gravityZone' }>;
  const gHandles = computeHandles(gravity, doc.surface, identity);
  assert.deepEqual(
    gHandles.map((h) => h.kind).sort(),
    ['height', 'width-left', 'width-right', 'yOffset'].sort(),
  );
  const surfaceY = 3000;
  mutateHandle(
    gravity,
    { handleKind: 'height', origX: gravity.x, origSpan: gravity.width, origOffset: 0 },
    { x: gravity.x, y: surfaceY + (gravity.yOffset ?? 0) - 420 },
    surfaceY,
    doc.surface,
    doc.summitX,
    false,
  );
  assert.equal(gravity.height, 420);
  mutateHandle(
    gravity,
    { handleKind: 'width-right', origX: gravity.x, origSpan: gravity.width, origOffset: 0 },
    { x: gravity.x + 440, y: 2500 },
    surfaceY,
    doc.surface,
    doc.summitX,
    false,
  );
  assert.equal(gravity.width, 600);
  mutateHandle(
    gravity,
    { handleKind: 'yOffset', origX: gravity.x, origSpan: gravity.width, origOffset: 0 },
    { x: gravity.x, y: surfaceY - 120 },
    surfaceY,
    doc.surface,
    doc.summitX,
    false,
  );
  assert.equal(gravity.yOffset, -120);

  const quip = getCatalogEntry('quipTrigger').create('q', 1200, -50) as Extract<CustomItem, { kind: 'quipTrigger' }>;
  const qHandles = computeHandles(quip, doc.surface, identity);
  assert.ok(qHandles.some((h) => h.kind === 'yOffset'));
  mutateHandle(
    quip,
    { handleKind: 'yOffset', origX: quip.x, origSpan: 0, origOffset: 0 },
    { x: quip.x, y: surfaceY - 130 },
    surfaceY,
    doc.surface,
    doc.summitX,
    false,
  );
  assert.equal(quip.yOffset, -130);

  // Sanity: Gary's feet alignment constant exists for quip triggers on platforms.
  assert.ok(GARY.radius > 0);
});

test('Pass C hardening: delayed triggers clear on death, boulder trigger cooldown guards spam, and prefabs deep-clone targetIds', () => {
  const level = makeTestLevel({
    triggerPads: [{ id: 'pad', x: 300, width: 64, targetIds: ['boulder-z'], delayMs: 300 }],
    boulderZones: [{ id: 'boulder-z', fromX: 900, toX: 1200, spawn: { x: 1150, y: 1500 }, minGapMs: 2500, maxGapMs: 3000 }],
  });
  const sim = new Sim({ level, seed: 21 });
  sim.teleportGary(300);
  sim.tick();
  assert.equal(sim.pendingTriggerFires.length, 1);
  sim.killGary('splat', 'splat', true);
  assert.equal(sim.pendingTriggerFires.length, 0, 'queued triggers clear immediately on death');

  // Rapid triggerSpawn calls on BoulderZone respect the 400 ms anti-spam cooldown.
  const before = sim.hazards.length;
  sim.activateTriggerTarget('boulder-z', 1000);
  sim.activateTriggerTarget('boulder-z', 1100);
  assert.equal(sim.hazards.length, before + 1);
  sim.activateTriggerTarget('boulder-z', 1500);
  assert.equal(sim.hazards.length, before + 2);

  // Prefabs deep-copy triggerPad.targetIds so edits never mutate saved prefabs.
  const doc = flatDoc('Prefab Targets');
  doc.items = [
    { id: 'pad1', kind: 'triggerPad', x: 800, width: 64, targetId: 'a', targetIds: ['a', 'b'] },
    { id: 'a', kind: 'geyser', x: 1000 },
    { id: 'b', kind: 'crumbleBridge', x: 1200, width: 200 },
  ];
  const prefab = capturePrefab(doc, ['pad1', 'a', 'b'], 'Multi Pad', false, 'prefab-1');
  assert.ok(prefab);
  const cloned = clonePrefab(prefab);
  (doc.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>).targetIds!.push('c');
  const savedPad = prefab.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>;
  const clonedPad = cloned.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>;
  assert.deepEqual(savedPad.targetIds, ['a', 'b']);
  savedPad.targetIds!.push('d');
  assert.deepEqual(clonedPad.targetIds, ['a', 'b']);
});

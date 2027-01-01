// Unit & integration tests for the pure-sim Level Creator ("Heaven HR Field Architect"):
// data model, validation, terrain cutout carving, Sim integration, templates, and URL codec.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import Matter from 'matter-js';
import {
  CODEC_ITEM_KINDS,
  CUSTOM_CODE_PREFIX,
  CUSTOM_CODE_PREFIX_V2,
  assertCodecItemKindsInSync,
  buildCustomShareUrl,
  decodeCustomLevel,
  encodeCustomLevel,
  extractCustomParam,
} from '../src/sim/custom-codec';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LEVEL_V2,
  CUSTOM_LEVEL_VERSION,
  CUSTOM_LIMITS,
  CUSTOM_PROP_KINDS,
  GROUND_Y_OFFSET_KIND_SET,
  TRIGGERABLE_ITEM_KINDS,
  applyTerrainStamp,
  cloneCustomLevel,
  compileCustomLevel,
  createBlankCustomLevel,
  generateProceduralTerrain,
  normalizeCustomLevel,
  sampleSurfaceY,
  validateCustomLevel,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { CUSTOM_TEMPLATES } from '../src/sim/custom-templates';
import { Bear, BoulderZone, HotSpringGeyser, PneumaticSoulTube, RollingBoulder, VolcanicBlowhole } from '../src/sim/hazards';
import { ENERGY } from '../src/sim/config';
import { Sim } from '../src/sim/sim';
import {
  ALL_CUSTOM_ITEM_KINDS,
  CUSTOM_ITEM_REGISTRY,
  CUTOUT_ITEM_KINDS,
  GROUND_ANCHORED_ITEM_KINDS,
  GROUND_Y_OFFSET_ITEM_KIND_SET,
  NON_HAZARD_ITEM_KINDS,
  PHASE_STAGGER_ITEM_KINDS,
  TRIGGERABLE_ITEM_KIND_SET,
  V2_ITEM_KIND_SET,
  getItemDescriptor,
  getRegisteredItemSpan,
  getValidationItemSpan,
} from '../src/sim/custom-registry';
import {
  CUTOUT_SET,
  GROUND_ANCHORED_SET,
  ITEM_EDITOR_CAPABILITIES,
  NON_HAZARD_SET,
  PHASE_STAGGER_KINDS,
} from '../src/editor/item-geometry';
import { resolveTheme, THEMES } from '../src/render/themes';
import { PROP_REGISTRY } from '../src/render/vignettes';
import { CATALOG, createCatalogItem, getCatalogEntry, PROP_KIND_OPTIONS } from '../src/editor/catalog';
import { MARMOT_GAGS } from '../src/sim/level';
import { trackForLevel } from '../src/audio/samples';
import { Terrain } from '../src/sim/terrain';

function makeAll25ItemsDoc(): CustomLevelDoc {
  const items: CustomItem[] = [
    { id: 'i-pond', kind: 'pond', x: 520, width: 220, depth: 100 },
    { id: 'i-chasm', kind: 'chasm', x: 1020, width: 240, depth: 250 },
    { id: 'i-lava', kind: 'lavaPit', x: 1560, width: 240, depth: 140 },
    { id: 'i-sand', kind: 'quicksand', x: 2100, width: 220, depth: 110 },
    { id: 'i-bear', kind: 'bear', x: 2580, patrolHalfWidth: 120, facing: -1 },
    { id: 'i-goat', kind: 'goat', x: 2980, patrolHalfWidth: 60, facing: 1 },
    { id: 'i-hive', kind: 'beehive', x: 3260, height: 155 },
    { id: 'i-chomper', kind: 'chomper', x: 3540, facing: -1 },
    { id: 'i-tree', kind: 'fallingTree', x: 3860, height: 240, leanDir: -1 },
    { id: 'i-geyser', kind: 'geyser', x: 4160, gentle: true, angleDeg: 12, periodMs: 4200, phaseOffsetMs: 600 },
    { id: 'i-blowhole', kind: 'blowhole', x: 4460, height: 340, periodMs: 5200, phaseOffsetMs: 800 },
    {
      id: 'i-boulder',
      kind: 'boulderZone',
      x: 4920,
      triggerWidth: 360,
      spawnOffsetX: 260,
      spawnOffsetY: -10,
      minGapMs: 2600,
      maxSpawns: 4,
    },
    {
      id: 'i-snowball',
      kind: 'snowballZone',
      x: 5620,
      triggerWidth: 400,
      spawnOffsetX: 300,
      spawnOffsetY: -6,
      minGapMs: 3100,
      maxSpawns: 3,
    },
    { id: 'i-vent', kind: 'lavaVent', x: 6320, triggerWidth: 520, targetOffsetX: -340, periodMs: 3900, maxSpawns: 5 },
    { id: 'i-bridge', kind: 'crumbleBridge', x: 1560, width: 240, yOffset: -4, style: 'alpine' },
    { id: 'i-platform', kind: 'platform', x: 2600, width: 280, yOffset: -155, solid: true, style: 'bamboo' },
    {
      id: 'i-mplat',
      kind: 'movingPlatform',
      x: 6720,
      yOffset: -110,
      dx: 260,
      dy: -70,
      width: 150,
      periodMs: 4500,
      trigger: 'weight',
      style: 'cloudLift',
    },
    { id: 'i-slab', kind: 'rotatingSlab', x: 7260, yOffset: -85, length: 240, mode: 'continuous', periodMs: 5000, dir: -1 },
    { id: 'i-updraft', kind: 'updraft', x: 7620, width: 105, height: 330, lift: 0.95 },
    { id: 'i-mushroom', kind: 'mushroom', x: 7920, radius: 42, bounceVy: 16.5 },
    { id: 'i-storm', kind: 'storm', x: 8260 },
    { id: 'i-ice', kind: 'iceZone', x: 8640, width: 320 },
    { id: 'i-wind', kind: 'windZone', x: 9120, width: 380, dir: 1 },
    { id: 'i-sign', kind: 'sign', x: 300, text: 'ALL 25 ITEMS!', subtitle: 'UTF-8 OK ★' },
    { id: 'i-split', kind: 'split', x: 4600, label: 'Halfway Gate' },
  ];

  // Ensure our test fixture genuinely covers every single CustomItemKind.
  const distinctKinds = new Set<CustomItemKind>(items.map((it) => it.kind));
  assert.equal(distinctKinds.size, 25);

  return {
    version: CUSTOM_LEVEL_VERSION,
    id: 'custom-all-25-items',
    name: 'All Twenty-Five Hazards ★',
    author: 'Architect QA',
    theme: 'desert-mirage',
    loadout: ['gust', 'chrono', 'nimbus'],
    lockedLoadout: true,
    summitX: 9800,
    verified: true,
    clearTimeMs: 42_500,
    seed: 777123,
    surface: [
      { x: 0, y: 3600 },
      { x: 1600, y: 3420 },
      { x: 3400, y: 3180 },
      { x: 5400, y: 2920 },
      { x: 7600, y: 2660 },
      { x: 9800, y: 2400 },
    ],
    items,
  };
}

test('all 6 CUSTOM_TEMPLATES validate cleanly, compile to valid LevelDefs, and simulate cleanly', () => {
  assert.equal(CUSTOM_TEMPLATES.length, 6);
  const expectedIds = [
    'blank-foothills',
    'bears-and-boulders',
    'nimbus-sky-run',
    'volcano-gauntlet',
    'neon-void-contraption',
    'cosmic-lowg-observatory',
  ];
  assert.deepEqual(
    CUSTOM_TEMPLATES.map((t) => t.id),
    expectedIds,
  );

  for (const tpl of CUSTOM_TEMPLATES) {
    const doc = tpl.build();
    const doc2 = tpl.build();
    assert.notEqual(doc, doc2, `${tpl.id} build() should return a fresh doc each call`);
    assert.equal(doc.theme, tpl.theme);

    const issues = validateCustomLevel(doc);
    assert.deepEqual(issues, [], `${tpl.id} should have zero validation issues, got: ${JSON.stringify(issues)}`);

    const level = compileCustomLevel(doc);
    assert.equal(level.id, doc.id);
    assert.equal(level.visualTheme, doc.theme);
    assert.ok(level.surface.length >= 6, `${tpl.id} compiled surface should include runoff + walls`);
    assert.ok(level.summitX === doc.summitX);
    assert.ok(level.biomes.alpineX < level.biomes.ridgeX, `${tpl.id} biomes must be ordered`);
    assert.ok(level.sun.x > level.summitX, `${tpl.id} sun should sit beyond summit`);

    // Monotonic non-decreasing surface x across entire compiled polyline.
    for (let i = 1; i < level.surface.length; i++) {
      assert.ok(
        level.surface[i].x >= level.surface[i - 1].x,
        `${tpl.id} backward x at vertex ${i}: ${level.surface[i - 1].x} -> ${level.surface[i].x}`,
      );
    }
    // Outer runoff buffers extend before 0 and past summitX.
    const minPlayX = level.surface[1].x;
    const maxPlayX = level.surface[level.surface.length - 2].x;
    assert.ok(minPlayX <= -200, `${tpl.id} should have flat left runoff buffer`);
    assert.ok(maxPlayX >= level.summitX + 350, `${tpl.id} should have flat right runoff buffer`);

    // Build Terrain directly and verify every carved pit floor is strictly below its bank rims & surfaceY/topY.
    const engine = Matter.Engine.create();
    const terrain = new Terrain(engine.world, level.surface, level.iceZones, level.platforms);
    assert.ok(terrain.bodies.length > 0);

    for (const p of level.ponds) {
      const midX = (p.x1 + p.x2) / 2;
      const bankMaxY = Math.max(sampleSurfaceY(doc.surface, p.x1), sampleSurfaceY(doc.surface, p.x2));
      const carvedY = terrain.heightAt(midX);
      assert.ok(carvedY > bankMaxY + 40, `${tpl.id} pond floor (${carvedY}) must be carved below banks (${bankMaxY})`);
      assert.ok(carvedY > p.surfaceY + 40, `${tpl.id} pond floor (${carvedY}) must be below surfaceY (${p.surfaceY})`);
    }
    for (const c of level.chasms) {
      const midX = (c.x1 + c.x2) / 2;
      const bankMaxY = Math.max(sampleSurfaceY(doc.surface, c.x1), sampleSurfaceY(doc.surface, c.x2));
      const carvedY = terrain.heightAt(midX);
      assert.ok(carvedY > bankMaxY + 100, `${tpl.id} chasm floor (${carvedY}) must be carved below banks (${bankMaxY})`);
      assert.ok(carvedY > c.topY + 100, `${tpl.id} chasm floor (${carvedY}) must be below topY (${c.topY})`);
    }
    for (const lp of level.lavaPits ?? []) {
      const midX = (lp.x1 + lp.x2) / 2;
      const bankMaxY = Math.max(sampleSurfaceY(doc.surface, lp.x1), sampleSurfaceY(doc.surface, lp.x2));
      const carvedY = terrain.heightAt(midX);
      assert.ok(carvedY > bankMaxY + 50, `${tpl.id} lavaPit floor (${carvedY}) must be carved below banks (${bankMaxY})`);
      assert.ok(carvedY > lp.surfaceY + 40, `${tpl.id} lavaPit floor (${carvedY}) must be below surfaceY (${lp.surfaceY})`);
    }

    // Run Sim for 3 seconds to confirm zero crashes, valid spawn footing, and finite positions.
    const sim = new Sim({ level, seed: 42 });
    if (tpl.id !== 'blank-foothills') {
      assert.ok(sim.hazards.length > 0, `${tpl.id} should spawn non-empty hazards`);
    }
    for (let i = 0; i < 180; i++) sim.tick();
    assert.ok(Number.isFinite(sim.gary.x) && Number.isFinite(sim.gary.y), `${tpl.id} Gary position must stay finite`);
    assert.ok(sim.gary.alive, `${tpl.id} Gary should survive the opening 3 seconds cleanly`);
  }
});

test('non-campaign templates showcase their signature features and round-trip through KGA2_', () => {
  const byId = new Map(CUSTOM_TEMPLATES.map((t) => [t.id, t]));
  for (const id of ['neon-void-contraption', 'cosmic-lowg-observatory']) {
    const tpl = byId.get(id);
    assert.ok(tpl, `missing template ${id}`);
    const doc = tpl.build();
    assert.deepEqual(validateCustomLevel(doc), [], `${id} should have zero issues`);
    const code = encodeCustomLevel(doc);
    assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2), `${id} should encode with KGA2_`);
    const decoded = decodeCustomLevel(code);
    assert.equal(decoded.ok, true);
    if (decoded.ok) assert.deepEqual(decoded.doc, doc);
  }

  const neon = byId.get('neon-void-contraption')!.build();
  assert.equal(neon.look?.terrainStyle, 'grid');
  assert.equal(neon.look?.backdrop, 'city');
  assert.equal(neon.look?.skyFx, 'stars');
  assert.equal(neon.look?.weather, 'rain');
  assert.equal(neon.look?.camp, 'none');
  assert.equal(neon.look?.summitCrown, 'none');
  assert.equal(neon.look?.music, 'audacity');
  assert.ok(neon.look?.colors?.skyTop && neon.look.colors.foliage);
  assert.ok(neon.story?.brief && neon.story?.garyQuote);
  const neonKinds = new Set<CustomItemKind>(neon.items.map((it) => it.kind));
  for (const kind of ['triggerPad', 'movingPlatform', 'soulTube', 'rotatingSlab', 'starlightDome', 'sunFlare'] as const) {
    assert.ok(neonKinds.has(kind), `neon template missing ${kind}`);
  }
  const neonIds = new Set(neon.items.map((it) => it.id));
  for (const pad of neon.items.filter((it) => it.kind === 'triggerPad')) {
    assert.ok(pad.kind === 'triggerPad' && pad.targetId && neonIds.has(pad.targetId), 'trigger pad links to a real item');
  }

  const cosmic = byId.get('cosmic-lowg-observatory')!.build();
  assert.equal(cosmic.look?.terrainStyle, 'crystal');
  assert.equal(cosmic.look?.backdrop, 'monoliths');
  assert.equal(cosmic.look?.skyFx, 'nebula');
  assert.equal(cosmic.look?.foliageStyle, 'crystal');
  assert.equal(cosmic.look?.camp, 'none');
  assert.equal(cosmic.rules?.gravityScale, 0.55);
  assert.deepEqual(cosmic.loadout, ['gust', 'nimbus', 'tether']);
  const cosmicKinds = new Set<CustomItemKind>(cosmic.items.map((it) => it.kind));
  for (const kind of ['starlightDome', 'sunPendulum', 'solarPrism', 'mushroom', 'platform'] as const) {
    assert.ok(cosmicKinds.has(kind), `cosmic template missing ${kind}`);
  }

  // Deterministic simulation check for the low-gravity page.
  const level = compileCustomLevel(cosmic);
  const simA = new Sim({ level, seed: 77 });
  const simB = new Sim({ level, seed: 77 });
  for (let i = 0; i < 180; i++) {
    simA.tick();
    simB.tick();
  }
  assert.equal(simA.gary.x, simB.gary.x);
  assert.equal(simA.gary.y, simB.gary.y);
  assert.ok(simA.gary.alive);
});

test('Blank Foothills can be walked cleanly to summit in Sim', () => {
  const doc = CUSTOM_TEMPLATES[0].build();
  const level = compileCustomLevel(doc);
  const sim = new Sim({ level, seed: 99 });
  for (let i = 0; i < 60 * 50 && !sim.won; i++) sim.tick();
  assert.equal(sim.won, true, 'Gary should walk cleanly to the summit on Blank Foothills');
  assert.ok(sim.gary.x >= level.summitX);
});

test('carved pits (pond, chasm, lavaPit, quicksand) actually drop Gary below rim elevation', () => {
  for (const kind of ['pond', 'chasm', 'lavaPit', 'quicksand'] as const) {
    const doc = createBlankCustomLevel(`Pit Test ${kind}`, 'sunny');
    doc.surface = [
      { x: 0, y: 3000 },
      { x: 600, y: 3000 },
      { x: 1200, y: 3000 },
      { x: 1800, y: 3000 },
    ];
    doc.summitX = 1800;
    doc.items = [{ id: `pit-${kind}`, kind, x: 520, width: 220, depth: 180 }];
    const level = compileCustomLevel(doc);
    const sim = new Sim({ level, seed: 7 });
    const rimY = 3000;
    let droppedBelowRim = false;
    let died = false;
    for (let i = 0; i < 60 * 16; i++) {
      sim.tick();
      if (sim.gary.y > rimY + 12) droppedBelowRim = true;
      if (!sim.gary.alive) {
        died = true;
        break;
      }
    }
    assert.ok(droppedBelowRim || died, `Gary should fall into or die in carved ${kind} pit`);
  }
});

test('compileCustomLevel derives sprint targets from clearTimeMs and splits from split items', () => {
  const doc = makeAll25ItemsDoc();
  const level = compileCustomLevel(doc);
  assert.ok(level.sprint);
  assert.equal(level.sprint.seed, doc.seed);
  assert.ok(level.sprint.deitySeconds < level.sprint.goldSeconds);
  assert.ok(level.sprint.goldSeconds < level.sprint.silverSeconds);
  assert.ok(level.sprint.silverSeconds < level.sprint.bronzeSeconds);
  assert.equal(level.sprint.goldSeconds, 43);
  assert.deepEqual(level.sprint.splits, [{ label: 'Halfway Gate', x: 4600 }]);
  assert.deepEqual(level.defaultLoadout, ['gust', 'chrono', 'nimbus']);
});

test('validateCustomLevel catches bad lengths, too few nodes, start/summit clearance, overlaps, and item cap', () => {
  // 1) Too short
  const shortDoc = createBlankCustomLevel('Shorty');
  shortDoc.summitX = CUSTOM_LIMITS.minLength - 100;
  assert.ok(
    validateCustomLevel(shortDoc).some((i) => i.severity === 'error' && /short/i.test(i.message)),
    'should flag course shorter than minLength',
  );

  // 2) Too long
  const longDoc = createBlankCustomLevel('Too Long');
  longDoc.summitX = CUSTOM_LIMITS.maxLength + 500;
  assert.ok(
    validateCustomLevel(longDoc).some((i) => i.severity === 'error' && /long/i.test(i.message)),
    'should flag course longer than maxLength',
  );

  // 3) Too few surface nodes
  const fewNodes = createBlankCustomLevel('Few Nodes');
  fewNodes.surface = [
    { x: 0, y: 3000 },
    { x: 1800, y: 2800 },
  ];
  assert.ok(
    validateCustomLevel(fewNodes).some((i) => i.severity === 'error' && /at least/i.test(i.message)),
    'should flag fewer than minNodes',
  );

  // 4) Hazards overlapping start & summit clearance
  const clearanceDoc = createBlankCustomLevel('Unsafe Ends');
  clearanceDoc.items = [
    { id: 'start-bear', kind: 'bear', x: 120, patrolHalfWidth: 60 },
    { id: 'summit-storm', kind: 'storm', x: clearanceDoc.summitX - 50 },
  ];
  const clearanceIssues = validateCustomLevel(clearanceDoc);
  assert.ok(
    clearanceIssues.some((i) => i.severity === 'error' && i.itemId === 'start-bear'),
    'should flag hazard overlapping start clearance',
  );
  assert.ok(
    clearanceIssues.some((i) => i.severity === 'error' && i.itemId === 'summit-storm'),
    'should flag hazard overlapping summit clearance',
  );

  // 5) Overlapping cutouts
  const overlapDoc = createBlankCustomLevel('Overlapping Pits');
  overlapDoc.items = [
    { id: 'p1', kind: 'pond', x: 800, width: 240, depth: 100 },
    { id: 'p2', kind: 'chasm', x: 950, width: 240, depth: 200 },
  ];
  assert.ok(
    validateCustomLevel(overlapDoc).some((i) => i.severity === 'error' && /overlap/i.test(i.message)),
    'should flag overlapping cutouts',
  );

  // 6) Too many items
  const crowdedDoc = createBlankCustomLevel('Crowded Peak');
  crowdedDoc.summitX = 12000;
  crowdedDoc.surface = [
    { x: 0, y: 3000 },
    { x: 4000, y: 2800 },
    { x: 8000, y: 2600 },
    { x: 12000, y: 2400 },
  ];
  crowdedDoc.items = Array.from({ length: CUSTOM_LIMITS.maxItems + 1 }, (_, i) => ({
    id: `sign-${i}`,
    kind: 'sign' as const,
    x: 400 + i * 100,
    text: `S${i}`,
  }));
  assert.ok(
    validateCustomLevel(crowdedDoc).some((i) => i.severity === 'error' && /too many/i.test(i.message)),
    'should flag more than maxItems',
  );
});

test('sampleSurfaceY, cloneCustomLevel, and normalizeCustomLevel behave deterministically and immutably', () => {
  const pts = [
    { x: 1000, y: 2800 },
    { x: 0, y: 3000 },
    { x: 500, y: 2900 },
  ];
  assert.equal(sampleSurfaceY(pts, -100), 3000);
  assert.equal(sampleSurfaceY(pts, 250), 2950);
  assert.equal(sampleSurfaceY(pts, 750), 2850);
  assert.equal(sampleSurfaceY(pts, 2000), 2800);

  const messy = createBlankCustomLevel('  Messy   Peak  ');
  messy.summitX = 500; // below minLength
  messy.loadout = ['tether', 'tether']; // missing gust + only 1 spot
  messy.surface = [
    { x: 2000, y: 2600 },
    { x: 0, y: 3000 },
    { x: 1000, y: 2800 },
    { x: 500, y: 2900 },
  ];
  const snapshot = cloneCustomLevel(messy);
  const norm = normalizeCustomLevel(messy);

  // Input untouched.
  assert.deepEqual(messy, snapshot);
  // Normalized bounds & loadout.
  assert.equal(norm.summitX, CUSTOM_LIMITS.minLength);
  assert.deepEqual(norm.loadout, ['gust', 'tether', 'earth']);
  for (let i = 1; i < norm.surface.length; i++) {
    assert.ok(norm.surface[i].x > norm.surface[i - 1].x);
  }
});

test('encodeCustomLevel and decodeCustomLevel round-trip all 25 CustomItemKinds with exact fidelity', () => {
  const doc = makeAll25ItemsDoc();
  const code = encodeCustomLevel(doc);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX), 'code should start with KGA1_ prefix');
  assert.match(code, /^KGA1_[A-Za-z0-9_-]+$/, 'code must be strictly URL-safe');

  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, `expected valid decode, got: ${!decoded.ok ? decoded.error : ''}`);
  if (decoded.ok) {
    assert.deepEqual(decoded.doc, doc);
  }

  // Also test minimal optional fields (all optional fields omitted) across all templates + minimal items.
  for (const tpl of CUSTOM_TEMPLATES) {
    const tDoc = tpl.build();
    const tCode = encodeCustomLevel(tDoc);
    const tRes = decodeCustomLevel(tCode);
    assert.equal(tRes.ok, true, `template ${tpl.id} should decode cleanly`);
    if (tRes.ok) {
      assert.deepEqual(tRes.doc, tDoc);
    }
  }
});

test('decodeCustomLevel safely rejects corrupted, truncated, malformed, and oversized inputs without throwing', () => {
  const valid = encodeCustomLevel(CUSTOM_TEMPLATES[1].build());
  const badInputs = [
    '',
    '   ',
    'NOT_A_CODE',
    'KGA2_' + valid.slice(5),
    'KGA1_',
    'KGA1_!',
    'KGA1_a', // invalid base64url length mod 4 === 1
    valid.slice(0, valid.length - 5), // truncated
    valid.slice(0, 14) + 'ZZZZZZ' + valid.slice(20), // corrupted middle bytes
    'KGA1_' + 'A'.repeat(40_000), // oversized
    'KGA1_AA', // raw mode with empty JSON
    'KGA1_AQ', // LZ mode with empty payload
    'KGA1_Af__fw', // crafted LZ backref with out-of-range distance
  ];

  for (const bad of badInputs) {
    const res = decodeCustomLevel(bad);
    assert.equal(res.ok, false, `expected failure for bad input (${bad.slice(0, 24)}...)`);
    if (!res.ok) {
      assert.ok(typeof res.error === 'string' && res.error.length > 0);
    }
  }
});

test('seeded codec fuzzing never throws and always returns a structured decode result', () => {
  let state = 0x9e3779b9;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (n: number) => Math.floor(rand() * n);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const randomCode = (prefix: string, len: number) => {
    let out = prefix;
    for (let i = 0; i < len; i++) out += alphabet[pick(alphabet.length)];
    return out;
  };
  const assertStructured = (input: string) => {
    const res = decodeCustomLevel(input);
    assert.equal(typeof res.ok, 'boolean');
    if (!res.ok) {
      assert.ok(typeof res.error === 'string' && res.error.length > 0);
      return;
    }
    const doc = res.doc;
    assert.equal(typeof doc.id, 'string');
    assert.equal(typeof doc.name, 'string');
    assert.ok(Number.isFinite(doc.summitX));
    assert.ok(Array.isArray(doc.surface));
    assert.ok(Array.isArray(doc.items));
    assert.doesNotThrow(() => normalizeCustomLevel(doc));
  };

  // Random base64url payloads and arbitrary unicode/text under both wire prefixes.
  for (let i = 0; i < 120; i++) {
    const prefix = i % 2 === 0 ? CUSTOM_CODE_PREFIX : CUSTOM_CODE_PREFIX_V2;
    assertStructured(randomCode(prefix, 1 + pick(180)));
  }
  for (let i = 0; i < 40; i++) {
    let raw = '';
    const len = pick(80);
    for (let j = 0; j < len; j++) raw += String.fromCharCode(pick(0x1200));
    assertStructured(raw);
  }

  // Truncated and bit-flipped valid KGA1_/KGA2_ payloads.
  const validCodes = [
    encodeCustomLevel(makeAll25ItemsDoc()),
    encodeCustomLevel(makeAll41ItemsV2Doc()),
    ...CUSTOM_TEMPLATES.map((tpl) => encodeCustomLevel(tpl.build())),
  ];
  assert.ok(validCodes.some((code) => code.startsWith(CUSTOM_CODE_PREFIX)));
  assert.ok(validCodes.some((code) => code.startsWith(CUSTOM_CODE_PREFIX_V2)));
  for (const code of validCodes) {
    for (let i = 0; i < 20; i++) assertStructured(code.slice(0, pick(code.length)));
    for (let i = 0; i < 30; i++) {
      const pos = 5 + pick(Math.max(1, code.length - 5));
      const replacement = i % 3 === 0 ? '!' : alphabet[pick(alphabet.length)];
      assertStructured(code.slice(0, pos) + replacement + code.slice(pos + 1));
    }
  }

  // Extreme numbers encoded through the public encoder must either reject or decode safely.
  const base = createBlankCustomLevel('Extreme Numbers');
  const extremeDocs = [
    { ...base, summitX: 1e308 },
    { ...base, summitX: -1e308 },
    { ...base, surface: [{ x: 1e308, y: -1e308 }, { x: -1e308, y: 1e308 }] },
    { ...base, items: [{ id: 'x', kind: 'pond', x: 1e12, width: Number.MAX_VALUE, depth: -Number.MAX_VALUE }] },
    { ...base, items: [{ id: 'nan', kind: 'bear', x: Number.NaN, patrolHalfWidth: Infinity }] },
    { ...base, seed: Number.MAX_SAFE_INTEGER, clearTimeMs: -1e15 },
  ] as CustomLevelDoc[];
  for (const doc of extremeDocs) {
    assert.doesNotThrow(() => assertStructured(encodeCustomLevel(doc)));
  }

  // Valid docs still round-trip exactly under the same seeded run.
  for (const doc of [
    makeAll25ItemsDoc(),
    makeAll41ItemsV2Doc(),
    ...CUSTOM_TEMPLATES.map((tpl) => tpl.build()),
  ]) {
    const res = decodeCustomLevel(encodeCustomLevel(doc));
    assert.equal(res.ok, true);
    if (res.ok) assert.deepEqual(res.doc, doc);
  }
});

test('extractCustomParam and buildCustomShareUrl handle URLs, query params, hashes, and raw codes', () => {
  const doc = CUSTOM_TEMPLATES[2].build();
  const code = encodeCustomLevel(doc);

  assert.equal(extractCustomParam(`  ${code}  `), code);
  assert.equal(extractCustomParam(`?custom=${code}`), code);
  assert.equal(extractCustomParam(`https://cazter23.github.io/idiotgame/?custom=${code}`), code);
  assert.equal(extractCustomParam(`https://example.com/game/?mode=sprint&custom=${code}&fps=1#top`), code);
  assert.equal(extractCustomParam(`custom=${code}`), code);

  const shareUrl = buildCustomShareUrl(doc, 'https://cazter23.github.io/idiotgame/');
  assert.ok(shareUrl.startsWith('https://cazter23.github.io/idiotgame/?custom=KGA1_'));
  assert.equal(extractCustomParam(shareUrl), code);

  const replaced = buildCustomShareUrl(doc, 'https://example.com/?mode=sprint&custom=OLD_CODE#hash');
  assert.ok(replaced.includes('mode=sprint'));
  assert.ok(!replaced.includes('OLD_CODE'));
  assert.ok(replaced.endsWith('#hash'));
  assert.equal(extractCustomParam(replaced), code);

  const decoded = decodeCustomLevel(extractCustomParam(shareUrl));
  assert.equal(decoded.ok, true);
  if (decoded.ok) assert.deepEqual(decoded.doc, doc);
});

function makeAll41ItemsV2Doc(): CustomLevelDoc {
  const base = makeAll25ItemsDoc();
  const v2Items: CustomItem[] = [
    ...base.items.map((it) =>
      it.kind === 'bear'
        ? { ...it, lureText: 'fuzzy friend!!' }
        : it.kind === 'lavaVent'
          ? { ...it, triggerOffsetX: -120, lureText: 'spicy meatballs' }
          : it,
    ),
    { id: 'v2-dust', kind: 'dustDevil', x: 1200, patrolHalfWidth: 90, speed: 1.8, radius: 44, lureText: 'spinny boy' },
    { id: 'v2-pend', kind: 'sunPendulum', x: 1820, yOffset: -290, armLength: 195, bobRadius: 34, maxAngle: 0.72, periodMs: 3600, phaseOffsetMs: 400, lureText: 'big clock' },
    { id: 'v2-prism', kind: 'solarPrism', x: 2340, yOffset: -210, minAngle: 0.9, maxAngle: 2.2, range: 440, periodMs: 4000, phaseOffsetMs: 200, lureText: 'tan beam' },
    { id: 'v2-aval', kind: 'avalanche', x: 2800, triggerOffsetX: 220, runoutOffsetX: 900, speed: 5.5, massCount: 4, lureText: 'snow wall' },
    { id: 'v2-cornice', kind: 'cornice', x: 3400, width: 170, yOffset: -40, anchorSide: 'right', crackMs: 1300, rebuildMs: 3600 },
    { id: 'v2-patch', kind: 'snowballPatch', x: 3980, runoutOffsetX: 480, growthPerPx: 0.06, lureText: 'roll time' },
    { id: 'v2-dome', kind: 'starlightDome', x: 4520, yOffset: -150, radius: 145, gravityScale: 0.2, driftVx: 0.05, driftVy: -0.02, lureText: 'float orb' },
    { id: 'v2-flare', kind: 'sunFlare', x: 5100, height: 500, halfWidth: 34, periodMs: 5400, telegraphMs: 1500, activeMs: 1200, phaseOffsetMs: 300, lureText: 'warm beam' },
    { id: 'v2-stamp', kind: 'rubberStamp', x: 5480, width: 120, hoverHeight: 175, periodMs: 4400, telegraphMs: 1300, phaseOffsetMs: 100, label: 'NOPE', lureText: 'ink pad' },
    { id: 'v2-tube', kind: 'soulTube', x: 5860, rejectOffsetX: -200, rejectOffsetY: -110, expressOffsetX: 260, expressOffsetY: -180, lureText: 'sky straw' },
    { id: 'v2-mon', kind: 'hallMonitor', x: 6200, patrolHalfWidth: 110, yOffset: -45, speed: 2.1, facing: 1, lureText: 'winged pal' },
    { id: 'v2-powder', kind: 'powderZone', x: 6560, width: 280 },
    { id: 'v2-scree', kind: 'screeZone', x: 6960, width: 260 },
    { id: 'v2-prop', kind: 'prop', x: 7440, propKind: 'marmot', facing: -1, beanie: true, gag: 'auroraCheer' },
    { id: 'v2-cp', kind: 'checkpoint', x: 7800, label: 'Midway Flag' },
    { id: 'v2-pad', kind: 'triggerPad', x: 5760, width: 64, targetId: 'v2-tube' },
  ];

  const distinct = new Set<CustomItemKind>(v2Items.map((it) => it.kind));
  assert.equal(distinct.size, 41);

  return {
    ...base,
    version: CUSTOM_LEVEL_V2,
    id: 'custom-v2-all-41',
    name: 'All Forty-One Architect Peak',
    author: 'HR Lead',
    look: {
      sky: 'celestial',
      fixedTimeOfDay: 0.72,
      palette: 'volcanic-jungle',
      weather: 'snow-motes',
      snowy: true,
      backdrop: 'glacier',
      waterfallKind: 'lava',
      camp: 'oasis',
      summitCrown: 'celestial',
      summitSpectacle: 'aurora',
    },
    biomes: { alpineX: 2800, ridgeX: 6900, blend: 260 },
    midground: { waterfallX: 2200, waterfallStyle: 'cliff', towerX: 4600, cabinX: 1400, cableCar: { x1: 3100, x2: 4300 } },
    rules: {
      gravityScale: 0.85,
      walkSpeedScale: 1.2,
      faithMaxScale: 1.5,
      faithRegenScale: 1.4,
      windBias: 0.5,
      ironGary: false,
      allowedPowers: ['gust', 'earth', 'nimbus'],
    },
    story: {
      brief: 'Keep Gary alive across every hazard Heaven HR owns.',
      epilogue: 'Remarkably, he survived.',
      garyQuote: 'what a neat mountain!!',
    },
    items: v2Items,
  };
}

test('KGA2_ encodes and decodes all 41 item kinds, look, biomes, midground, rules, story, lureText, and triggerOffsetX', () => {
  const doc = makeAll41ItemsV2Doc();
  const code = encodeCustomLevel(doc);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2), 'v2 doc should encode with KGA2_ prefix');

  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, `expected valid v2 decode, got: ${!decoded.ok ? decoded.error : ''}`);
  if (decoded.ok) {
    assert.deepEqual(decoded.doc, doc);
  }

  const level = compileCustomLevel(doc);
  assert.deepEqual(level.baseCampSign, { title: 'ALL FORTY-ONE ARCHITECT PEAK', subtitle: 'BY HR LEAD' });
  assert.deepEqual(level.themeOverrides, doc.look);
  assert.deepEqual(level.biomes, doc.biomes);
  assert.deepEqual(level.midground, doc.midground);
  assert.deepEqual(level.rules, doc.rules);
  assert.equal(level.caseFile?.brief, doc.story?.brief);
  assert.equal(level.caseFile?.epilogue, doc.story?.epilogue);
  assert.equal(level.caseFile?.garyQuote, doc.story?.garyQuote);
  assert.ok((level.dustDevils?.length ?? 0) === 1);
  assert.ok((level.sunPendulums?.length ?? 0) === 1);
  assert.ok((level.solarPrisms?.length ?? 0) === 1);
  assert.ok((level.avalanches?.length ?? 0) === 1);
  assert.ok((level.cornices?.length ?? 0) === 1);
  assert.ok((level.snowballPatches?.length ?? 0) === 1);
  assert.ok((level.starlightDomes?.length ?? 0) === 1);
  assert.ok((level.sunFlares?.length ?? 0) === 1);
  assert.ok((level.rubberStamps?.length ?? 0) === 1);
  assert.ok((level.soulTubes?.length ?? 0) === 1);
  assert.ok((level.hallMonitors?.length ?? 0) === 1);
  assert.ok((level.powderZones?.length ?? 0) === 1);
  assert.ok((level.screeZones?.length ?? 0) === 1);
  assert.ok((level.marmots?.length ?? 0) === 1);
  assert.ok((level.checkpoints?.length ?? 0) === 1);
  assert.ok((level.triggerPads?.length ?? 0) === 1);

  const sim = new Sim({ level, seed: 123 });
  const bear = sim.hazardsOf(Bear)[0];
  assert.equal(bear?.lureText, 'fuzzy friend!!');
  for (let i = 0; i < 60; i++) sim.tick();
  assert.ok(Number.isFinite(sim.gary.x) && Number.isFinite(sim.gary.y));
});

test('bear facing, blowhole min height, negative boulder spawn, and lavaVent triggerOffsetX compile cleanly', () => {
  const doc = createBlankCustomLevel('Direction Checks');
  doc.summitX = 4000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 1500, y: 2950 },
    { x: 3000, y: 2900 },
    { x: 4000, y: 2850 },
  ];
  doc.items = [
    { id: 'bear-l', kind: 'bear', x: 700, patrolHalfWidth: 80, facing: -1, lureText: 'big puppy' },
    { id: 'bh-low', kind: 'blowhole', x: 1200, height: 100 },
    { id: 'bz-left', kind: 'boulderZone', x: 2000, triggerWidth: 400, spawnOffsetX: -320, minGapMs: 1400 },
    { id: 'lv-right', kind: 'lavaVent', x: 3000, triggerWidth: 300, triggerOffsetX: 180, targetOffsetX: 200 },
  ];
  const norm = normalizeCustomLevel(doc);
  const bh = norm.items.find((it) => it.id === 'bh-low');
  assert.equal(bh?.kind === 'blowhole' ? bh.height : 0, CUSTOM_ITEM_BOUNDS.blowholeHeight.min);

  const level = compileCustomLevel(norm);
  assert.equal(level.bears[0].facing, -1);
  assert.equal(level.lavaVents?.[0].fromX, 3030);
  assert.equal(level.lavaVents?.[0].toX, 3330);

  const sim = new Sim({ level, seed: 5 });
  const bear = sim.hazardsOf(Bear)[0];
  assert.equal(bear.dir, -1);
  assert.equal(bear.lureText, 'big puppy');
  bear.dir = 1;
  bear.reset();
  assert.equal(bear.dir, -1);

  // Verify left-side boulderZone spawns rolling right (vx > 0) when Gary enters zone.
  const bz = sim.spawners.find((s): s is BoulderZone => s instanceof BoulderZone)!;
  sim.teleportGary(2050);
  for (let i = 0; i < 200; i++) {
    sim.tick();
    const rocks = sim.hazardsOf(RollingBoulder);
    if (rocks.length > 0) {
      assert.ok(rocks[0].body.velocity.x > 0, `expected left-spawned boulder to roll right, got vx=${rocks[0].body.velocity.x}`);
      return;
    }
  }
  assert.ok(bz, 'BoulderZone should exist');
  assert.fail('Left-side BoulderZone never spawned a boulder');
});

test('generateProceduralTerrain and applyTerrainStamp stay deterministic and within node bounds', () => {
  const a = generateProceduralTerrain({ length: 4800, steepness: 0.5, roughness: 0.4, peaks: 3, seed: 4242 });
  const b = generateProceduralTerrain({ length: 4800, steepness: 0.5, roughness: 0.4, peaks: 3, seed: 4242 });
  assert.deepEqual(a, b);
  assert.equal(a[0].x, 0);
  assert.equal(a[a.length - 1].x, 4800);
  for (let i = 1; i < a.length; i++) assert.ok(a[i].x > a[i - 1].x);

  for (const stamp of ['mesa', 'switchback', 'bowl', 'staircase', 'cliffDrop'] as const) {
    const stamped = applyTerrainStamp(a, 2400, stamp);
    assert.ok(stamped.length >= 4 && stamped.length <= CUSTOM_LIMITS.maxNodes);
    for (let i = 1; i < stamped.length; i++) {
      assert.ok(stamped[i].x > stamped[i - 1].x, `stamp ${stamp} must stay strictly monotonic`);
    }
  }
});

test('Sim honors custom rules, checkpoints, and triggerPad links', () => {
  const doc = createBlankCustomLevel('Rules & Pads');
  doc.summitX = 3200;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 1000, y: 3000 },
    { x: 2000, y: 3000 },
    { x: 3200, y: 3000 },
  ];
  doc.rules = {
    gravityScale: 0.7,
    walkSpeedScale: 1.3,
    faithMaxScale: 0.6,
    faithRegenScale: 1.5,
    ironGary: true,
  };
  doc.items = [
    { id: 'tube-1', kind: 'soulTube', x: 900, rejectOffsetX: -200, expressOffsetX: 250 },
    { id: 'geyser-1', kind: 'geyser', x: 1200 },
    { id: 'bh-1', kind: 'blowhole', x: 1450 },
    { id: 'pad-tube', kind: 'triggerPad', x: 300, width: 80, targetId: 'tube-1' },
    { id: 'pad-geyser', kind: 'triggerPad', x: 460, width: 80, targetId: 'geyser-1' },
    { id: 'pad-bh', kind: 'triggerPad', x: 620, width: 80, targetId: 'bh-1' },
  ];

  const level = compileCustomLevel(doc);
  const sim = new Sim({ level, seed: 11 });
  assert.equal(sim.engine.gravity.y, 0.7);
  assert.equal(sim.modifiers.ironGary, true);
  assert.ok(sim.powers.energy <= ENERGY.max * 0.6 + 1e-6);

  const tube = sim.hazardsOf(PneumaticSoulTube)[0];
  const geyser = sim.hazardsOf(HotSpringGeyser)[0];
  const bh = sim.hazardsOf(VolcanicBlowhole)[0];
  assert.equal(tube.route, 'reject');

  sim.teleportGary(300);
  sim.tick();
  assert.equal(tube.route, 'express', 'triggerPad should flip linked soulTube');

  sim.teleportGary(460);
  sim.tick();
  assert.ok(geyser.externalCapUntil > sim.now, 'triggerPad should cap linked geyser');

  sim.teleportGary(620);
  sim.tick();
  assert.ok(bh.externalCapUntil > sim.now, 'triggerPad should cap linked blowhole');

  // Verify custom checkpoint advances in non-ironGary run.
  const cpDoc = cloneCustomLevel(doc);
  cpDoc.rules = undefined;
  cpDoc.items.push({ id: 'cp-1', kind: 'checkpoint', x: 500, label: 'Flag One' });
  const cpSim = new Sim({ level: compileCustomLevel(cpDoc), seed: 12 });
  cpSim.teleportGary(520);
  cpSim.tick();
  assert.equal(cpSim.checkpoint.x, 500);
  assert.ok(cpSim.reachedCheckpoints.has(0));
});

test('decoupled look extensions (colors, terrainStyle, skyFx, fog, foliage, music, minimal structures) round-trip in KGA2_ and synthesize cleanly', () => {
  const doc = createBlankCustomLevel('Neon Skyline Peak', 'sunny');
  doc.look = {
    colors: {
      skyTop: '#140c36',
      skyHorizon: '#b83280',
      sun: '#22d3ee',
      grass: '#2d1e5c',
      rock: '#181838',
      foliage: '#ff4d94',
    },
    terrainStyle: 'grid',
    backdrop: 'city',
    skyFx: 'eclipse',
    weather: 'rain',
    fogDensity: 1.25,
    foliageStyle: 'crystal',
    foliageDensity: 0.65,
    camp: 'none',
    summitCrown: 'none',
    music: 'none',
    fixedTimeOfDay: 0.55,
  };

  const code = encodeCustomLevel(doc);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2), 'decoupled look should encode as KGA2_');
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, !decoded.ok ? decoded.error : '');
  if (decoded.ok) {
    assert.deepEqual(decoded.doc.look, doc.look);
  }

  // Malformed colors and out-of-range densities are sanitized cleanly.
  const messy = cloneCustomLevel(doc);
  messy.look = {
    ...messy.look,
    colors: { skyTop: 'not-a-color', grass: '12AB34' },
    fogDensity: 99,
    foliageDensity: -5,
  };
  const norm = normalizeCustomLevel(messy);
  assert.equal(norm.look?.colors?.skyTop, undefined);
  assert.equal(norm.look?.colors?.grass, '#12ab34');
  assert.equal(norm.look?.fogDensity, 1.5);
  assert.equal(norm.look?.foliageDensity, 0);

  // Compiled level propagates musicTrack and themeOverrides.
  const compiled = compileCustomLevel(doc);
  assert.equal(compiled.musicTrack, 'none');
  assert.equal(trackForLevel(compiled), null);
  assert.equal(trackForLevel({ id: 'custom-1', musicTrack: 'wipeout' }), 'wipeout');
  assert.equal(trackForLevel('mt-blunder'), 'blunder');

  // Theme synthesizer produces custom profile without mutating campaign THEMES.
  const sunnyBefore = THEMES.sunny.terrain.cliffStyle;
  const resolved = resolveTheme('sunny', doc.look);
  assert.equal(THEMES.sunny.terrain.cliffStyle, sunnyBefore);
  assert.equal(resolved.terrain.cliffStyle, 'grid');
  assert.equal(resolved.panorama.style, 'city');
  assert.equal(resolved.baseCamp.style, 'none');
  assert.equal(resolved.summitCrownStyle, 'none');
  assert.equal(resolved.ambient.particleKind, 'rain');
  assert.equal(resolved.skyFx, 'eclipse');
  assert.equal(resolved.foliageStyle, 'crystal');
  assert.equal(resolved.foliageDensity, 0.65);
  assert.equal(resolved.fogDensity, 1.25);
  assert.notEqual(resolved.atmosphereStops, THEMES.sunny.atmosphereStops);

  // Registry span helper covers items cleanly.
  const span = getRegisteredItemSpan({ id: 'p1', kind: 'pond', x: 500, width: 200, depth: 100 });
  assert.deepEqual(span, { x1: 400, x2: 600 });
});

const LEGACY_PROP_KINDS = [
  'picnic',
  'crate',
  'snappedTrunk',
  'cairn',
  'incidentBoard',
  'clawedPost',
  'singedGear',
  'flattenedCamp',
  'bentSign',
  'oldShrine',
  'closedBarrier',
  'brokenSled',
  'slalomGate',
  'hikerSnowman',
  'tikiTotem',
  'marmot',
] as const;

const NEW_CUSTOM_PROP_KINDS = [
  'campfireRing',
  'trailLantern',
  'waypost',
  'iceStatue',
  'skiPylon',
  'tikiTorch',
  'glowShrooms',
  'saguaro',
  'sundial',
  'neonGate',
  'crystalCluster',
  'radarDish',
  'streetLamp',
  'trophyPlinth',
  'goldenArch',
  'sphinxMarmot',
  'crackedHourglass',
  'velvetPost',
] as const;

test('CUSTOM_PROP_KINDS appends new props without shifting legacy 0..15 share-code indices', () => {
  assert.equal(CUSTOM_PROP_KINDS.length, 34);
  assert.deepEqual(CUSTOM_PROP_KINDS.slice(0, LEGACY_PROP_KINDS.length), LEGACY_PROP_KINDS);
  for (let i = 0; i < LEGACY_PROP_KINDS.length; i++) {
    assert.equal(CUSTOM_PROP_KINDS[i], LEGACY_PROP_KINDS[i], `legacy prop index ${i} must stay stable`);
  }
  assert.deepEqual(CUSTOM_PROP_KINDS.slice(LEGACY_PROP_KINDS.length), NEW_CUSTOM_PROP_KINDS);
});

test('all new Field Architect prop kinds round-trip in KGA2_, compile into LevelDef.props, and preserve yOffset -> y', () => {
  const doc = createBlankCustomLevel('Prop Showcase', 'sunny');
  doc.version = CUSTOM_LEVEL_V2;
  doc.summitX = 6000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 2000, y: 3000 },
    { x: 4000, y: 3000 },
    { x: 6000, y: 3000 },
  ];
  const items: CustomItem[] = NEW_CUSTOM_PROP_KINDS.map((propKind, i) => ({
    id: `prop-${propKind}`,
    kind: 'prop',
    x: 420 + i * 220,
    propKind,
    yOffset: -60 - (i % 4) * 20,
  }));
  doc.items = items;

  const code = encodeCustomLevel(doc);
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2), 'prop items with yOffset should encode as KGA2_');
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true, `expected valid decode, got: ${!decoded.ok ? decoded.error : ''}`);
  if (decoded.ok) {
    assert.deepEqual(decoded.doc, doc);
  }

  const level = compileCustomLevel(doc);
  const compiledProps = level.props ?? [];
  assert.equal(compiledProps.length, NEW_CUSTOM_PROP_KINDS.length);
  for (const item of items) {
    assert.equal(item.kind, 'prop');
    const compiled = compiledProps.find((p) => p.kind === item.propKind);
    assert.ok(compiled, `compiled LevelDef.props missing ${item.propKind}`);
    assert.equal(compiled.x, item.x);
    assert.equal(compiled.y, 3000 + (item.yOffset ?? 0), `${item.propKind} should preserve platform-top elevation`);
  }
});

test('every custom prop kind except marmot has a matching PROP_REGISTRY builder and editor catalog labels', () => {
  assert.equal(PROP_KIND_OPTIONS.length, CUSTOM_PROP_KINDS.length);
  const registry = PROP_REGISTRY as Record<string, { clearRadius: number; build: unknown } | undefined>;
  for (const propKind of CUSTOM_PROP_KINDS) {
    const option = PROP_KIND_OPTIONS.find((opt) => opt.propKind === propKind);
    assert.ok(option && option.label.trim().length > 0 && option.shortLabel.trim().length > 0, `catalog missing labels for ${propKind}`);
    if (propKind === 'marmot') continue;
    const entry = registry[propKind];
    assert.ok(entry, `PROP_REGISTRY missing ${propKind}`);
    assert.ok(entry.clearRadius > 0, `${propKind} should reserve a positive clear radius`);
    assert.equal(typeof entry.build, 'function', `${propKind} should have a builder`);
  }
});

test('all new Field Architect prop builders render meshes cleanly and dispose every tracked geometry', async () => {
  const THREE = await import('three');
  const { buildVignettes } = await import('../src/render/vignettes');
  const doc = createBlankCustomLevel('Prop Render Test', 'sunny');
  doc.version = CUSTOM_LEVEL_V2;
  doc.summitX = 6000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 3000, y: 3000 },
    { x: 6000, y: 3000 },
  ];
  doc.items = NEW_CUSTOM_PROP_KINDS.map((propKind, i) => ({
    id: `render-${propKind}`,
    kind: 'prop',
    x: 420 + i * 240,
    propKind,
  }));
  const sim = new Sim({ level: compileCustomLevel(doc), seed: 11 });
  const group = new THREE.Group();
  const decor = new THREE.Group();
  const view = buildVignettes(sim, group, decor);
  let meshCount = 0;
  decor.traverse((o) => {
    const m = o as InstanceType<typeof THREE.Mesh>;
    if (m.isMesh) {
      meshCount++;
      assert.ok(Number.isFinite(m.position.x) && Number.isFinite(m.position.y) && Number.isFinite(m.position.z));
    }
  });
  assert.ok(meshCount >= NEW_CUSTOM_PROP_KINDS.length * 4, `expected rich meshes for all new props, got ${meshCount}`);
  view.dispose();
});

test('a pre-Wave 2B KGA2_ code preserves the original marmot indices and the omitted gag', () => {
  const legacy = 'KGA2_AQBbMiwiY3VzdABvbS11bnRpdABsZWQtcGVha5AiLCJVAQQgUAECADAsWzAsMSwyIF0sMzQwANIzMAEAgDUyMCwyOTYlAbAxAKE4OQCgNzSVAKExAFAzAZAyNwChWjkB4TYDEAPiMgNwXQAsW1szOCwibQQwIgSxLDE1LG7IdWxsAFMtMQbAAjElAiIxAiA0NQIvLDF9AiUyAiAHsQIuCwACIzMQIiw0MwRPMSwzFQIlNAIgOARPMSw0GQIlNSIPAARPMSw1FQIlNgIgNwRPMSw2YQIlNyIsNgHwAi83XQIlOAIgFRECLjgCJTkQIiw3MARPMSw58xMmFVA3NQRfACAVZxVwXDc5BH8AIBWGMRWQOCsc8AJPMRWmMRWwODiXBI8AIBXGMRXQOTMEj8sAIBXmMRXwOTcEjwAgZRYGMRYQMTAkwAJfMcUWNjEWQDEwNgSvACBlFmYxFnAxMSmwAl5dAF1d';
  const decoded = decodeCustomLevel(legacy);
  assert.ok(decoded.ok);
  const cameos = compileCustomLevel(decoded.doc).marmots;
  assert.deepEqual(cameos?.map(({ gag }) => gag), [
    'sketch', 'practiceHop', 'miniShrine', 'honeyHeist', 'sled', 'staticSummit', 'snowboard',
    'marshmallow', 'auroraCheer', 'sunbathe', 'lavaSmore', 'palmFan', 'sunHat', 'sandCastle',
    'obeliskCheer', 'cloudClipboard', 'zeroGFloat', 'finalePanel', undefined,
  ]);
  assert.ok(cameos?.every(({ beanie, facing }) => beanie && facing === -1));
});

test('Field Architect exposes the canonical marmot gags and compiles the appended KGA2_ values', () => {
  const newGags = ['safetyDemo', 'burrowRelay', 'fieldCamera', 'impactLab', 'emergencyCrew', 'stampOffice'] as const;
  assert.deepEqual(MARMOT_GAGS.slice(18), newGags);
  const item = createCatalogItem('prop', 'demo', 430, undefined, 'marmot');
  const fields = getCatalogEntry('prop').fields.filter((field) => field.when?.(item));
  const gagField = fields.find((field) => field.key === 'gag');
  assert.ok(gagField?.type === 'select');
  assert.deepEqual(gagField.options.map(({ value }) => value), [...MARMOT_GAGS]);
  assert.ok(gagField.options.some(({ value }) => value === gagField.defaultValue));
  assert.ok(fields.some((field) => field.key === 'beanie'));
  const doc = createBlankCustomLevel();
  doc.version = CUSTOM_LEVEL_V2;
  const items = newGags.map((gag, i) => ({
    id: gag, kind: 'prop', propKind: 'marmot', x: 430 + i * 75, gag, beanie: i % 2 === 0, facing: -1,
  } as const));
  const code = encodeCustomLevel({ ...doc, items });
  assert.ok(code.startsWith(CUSTOM_CODE_PREFIX_V2));
  const roundTrip = decodeCustomLevel(code);
  assert.ok(roundTrip.ok);
  assert.deepEqual(
    compileCustomLevel(roundTrip.doc).marmots?.map(({ x, gag, beanie, facing }) => ({ x, gag, beanie, facing })),
    items.map(({ x, gag, beanie, facing }) => ({ x, gag, beanie, facing })),
  );
  assert.ok(item.kind === 'prop' && item.gag === gagField.defaultValue);
  const fallback = compileCustomLevel({ ...doc, items: [{ ...item, gag: undefined }] }).marmots?.[0];
  assert.ok(fallback && fallback.gag === undefined);
});

test('CUSTOM_ITEM_REGISTRY is exhaustive and matches CATALOG, editor capabilities, and derived sets 1:1', () => {
  const sorted = (values: Iterable<string>): string[] => [...values].sort();
  const registryKinds = sorted(Object.keys(CUSTOM_ITEM_REGISTRY));
  const catalogKinds = sorted(CATALOG.map((entry) => entry.kind));
  const capabilityKinds = sorted(Object.keys(ITEM_EDITOR_CAPABILITIES));
  assert.deepEqual(registryKinds, catalogKinds, 'registry must cover every CATALOG kind (and no extras)');
  assert.deepEqual(registryKinds, capabilityKinds, 'registry must cover every ITEM_EDITOR_CAPABILITIES kind');
  assert.deepEqual(sorted(ALL_CUSTOM_ITEM_KINDS), registryKinds);
  assert.equal(new Set(ALL_CUSTOM_ITEM_KINDS).size, ALL_CUSTOM_ITEM_KINDS.length, 'ALL_CUSTOM_ITEM_KINDS must be duplicate-free');

  for (const kind of ALL_CUSTOM_ITEM_KINDS) {
    const descriptor = getItemDescriptor(kind);
    assert.equal(descriptor.kind, kind);
    assert.equal(CUSTOM_ITEM_REGISTRY[kind], descriptor);
    if (descriptor.hasGroundYOffset) {
      assert.ok(descriptor.yAdjustable, `${kind}: hasGroundYOffset implies yAdjustable in the editor`);
    }
    const capabilities = ITEM_EDITOR_CAPABILITIES[kind];
    assert.equal(capabilities.cutout, descriptor.isCutout, `${kind} cutout parity`);
    assert.equal(capabilities.nonHazard, descriptor.isNonHazard, `${kind} nonHazard parity`);
    assert.equal(capabilities.groundAnchored, descriptor.isGroundAnchored, `${kind} groundAnchored parity`);
    assert.equal(capabilities.yAdjustable, descriptor.yAdjustable, `${kind} yAdjustable parity`);
  }

  const fromRegistry = (predicate: (kind: CustomItemKind) => boolean): string[] =>
    sorted(ALL_CUSTOM_ITEM_KINDS.filter(predicate));
  assert.deepEqual(sorted(CUTOUT_SET), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].isCutout), 'CUTOUT_SET parity');
  assert.deepEqual(sorted(CUTOUT_ITEM_KINDS), sorted(CUTOUT_SET), 'CUTOUT_ITEM_KINDS parity');
  assert.deepEqual(sorted(NON_HAZARD_SET), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].isNonHazard), 'NON_HAZARD_SET parity');
  assert.deepEqual(sorted(NON_HAZARD_ITEM_KINDS), sorted(NON_HAZARD_SET), 'NON_HAZARD_ITEM_KINDS parity');
  assert.deepEqual(sorted(GROUND_ANCHORED_SET), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].isGroundAnchored), 'GROUND_ANCHORED_SET parity');
  assert.deepEqual(sorted(GROUND_ANCHORED_ITEM_KINDS), sorted(GROUND_ANCHORED_SET), 'GROUND_ANCHORED_ITEM_KINDS parity');
  assert.deepEqual(sorted(PHASE_STAGGER_KINDS), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].supportsPhaseStagger), 'PHASE_STAGGER_KINDS parity');
  assert.deepEqual(sorted(PHASE_STAGGER_ITEM_KINDS), sorted(PHASE_STAGGER_KINDS), 'PHASE_STAGGER_ITEM_KINDS parity');
  assert.deepEqual(sorted(TRIGGERABLE_ITEM_KINDS), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].isTriggerable), 'TRIGGERABLE_ITEM_KINDS parity');
  assert.deepEqual(sorted(TRIGGERABLE_ITEM_KIND_SET), sorted(TRIGGERABLE_ITEM_KINDS), 'TRIGGERABLE_ITEM_KIND_SET parity');
  assert.deepEqual(sorted(GROUND_Y_OFFSET_KIND_SET), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].hasGroundYOffset), 'GROUND_Y_OFFSET_KIND_SET parity');
  assert.deepEqual(sorted(GROUND_Y_OFFSET_ITEM_KIND_SET), sorted(GROUND_Y_OFFSET_KIND_SET), 'GROUND_Y_OFFSET_ITEM_KIND_SET parity');
  assert.deepEqual(sorted(V2_ITEM_KIND_SET), fromRegistry((k) => CUSTOM_ITEM_REGISTRY[k].isV2), 'V2_ITEM_KIND_SET parity');

  for (const entry of CATALOG) {
    const item = entry.create(`parity-${entry.kind}`, 1000);
    assert.equal(item.kind, entry.kind);
    for (const [name, span] of [
      ['registered', getRegisteredItemSpan(item)],
      ['validation', getValidationItemSpan(item)],
    ] as const) {
      assert.ok(Number.isFinite(span.x1) && Number.isFinite(span.x2), `${entry.kind} ${name} span must be finite`);
      assert.ok(span.x1 <= span.x2, `${entry.kind} ${name} span must be ordered, got ${span.x1}..${span.x2}`);
    }
  }

  // Dual span semantics are preserved: validation spans for point items stay
  // exact points (former schema itemSpan), registered spans stay padded.
  const beehive: CustomItem = { id: 'parity-beehive', kind: 'beehive', x: 1000 };
  assert.deepEqual(getValidationItemSpan(beehive), { x1: 1000, x2: 1000 });
  assert.deepEqual(getRegisteredItemSpan(beehive), { x1: 974, x2: 1026 });
  const soulTube: CustomItem = { id: 'parity-soul', kind: 'soulTube', x: 1000 };
  assert.deepEqual(getValidationItemSpan(soulTube), { x1: 1000, x2: 1000 });
  assert.ok(getRegisteredItemSpan(soulTube).x1 < 1000 && getRegisteredItemSpan(soulTube).x2 > 1000);
});

test('custom registry module graph stays acyclic and duplicate kind tables stay deleted', () => {
  const read = (relative: string): string => readFileSync(new URL(relative, import.meta.url), 'utf8');
  const registrySrc = read('../src/sim/custom-registry.ts');
  const schemaSrc = read('../src/sim/custom-level/schema.ts');
  const validateSrc = read('../src/sim/custom-level/validate.ts');
  const compileSrc = read('../src/sim/custom-level/compile.ts');
  const geometrySrc = read('../src/editor/item-geometry.ts');

  assert.ok(!/from\s+['"]\.\/custom-level['"]/.test(registrySrc), 'registry must not import the custom-level barrel');
  assert.ok(/from\s+['"]\.\/custom-level\/schema['"]/.test(registrySrc), 'registry imports schema leaf directly');
  assert.ok(!/from\s+['"][^'"]*custom-registry[^'"]*['"]/.test(schemaSrc), 'schema must not runtime-import the registry (acyclic)');

  assert.ok(!/const\s+NON_HAZARD_KINDS\b/.test(validateSrc), 'validate must not re-define NON_HAZARD_KINDS');
  assert.ok(!/const\s+GROUND_ANCHORED_KINDS\b/.test(validateSrc), 'validate must not re-define GROUND_ANCHORED_KINDS');
  assert.ok(!/pond:\s*\{\s*cutout:/.test(geometrySrc), 'item-geometry must not hand-list ITEM_EDITOR_CAPABILITIES');
  assert.ok(!/PHASE_STAGGER_KINDS[^=]*=\s*new Set<CustomItemKind>\(\[/.test(geometrySrc), 'item-geometry must not hand-list PHASE_STAGGER_KINDS');
  assert.ok(!/new Set<CustomItemKind>\(\[\s*['"]geyser['"]/.test(geometrySrc), 'no literal phase-stagger set in item-geometry');
  assert.ok(!/Record<CustomItemKind,\s*string\s*\|\s*null>/.test(compileSrc), 'compile must not define an inline hazard-chip label map');
  assert.ok(compileSrc.includes('CUSTOM_ITEM_REGISTRY[item.kind].hazardChipLabel'), 'compile reads chip labels from the registry');
});

test('custom-codec bounds biomes and cableCar, verifies ITEM_KINDS sync, and survives deterministic fuzzing', () => {
  // 1) Sync helper enforces 1:1 order & completeness against ALL_CUSTOM_ITEM_KINDS.
  assert.doesNotThrow(() => assertCodecItemKindsInSync());
  assert.deepEqual(CODEC_ITEM_KINDS, ALL_CUSTOM_ITEM_KINDS);
  assert.throws(() => assertCodecItemKindsInSync(CODEC_ITEM_KINDS.slice(0, -1), ALL_CUSTOM_ITEM_KINDS));
  const swapped = [...CODEC_ITEM_KINDS];
  [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.throws(() => assertCodecItemKindsInSync(swapped, ALL_CUSTOM_ITEM_KINDS));

  // 2) Out-of-bounds or inverted biomes and out-of-bounds midground.cableCar are rejected.
  const baseV2 = createBlankCustomLevel('Codec Bounds', 'sunny');
  baseV2.version = CUSTOM_LEVEL_V2;
  const badBiomes: Array<{ alpineX: number; ridgeX: number; blend?: number }> = [
    { alpineX: 5000, ridgeX: 2000 },       // inverted
    { alpineX: -5000, ridgeX: 2000 },      // below min
    { alpineX: 1000, ridgeX: 90_000 },     // above max
  ];
  for (const biomes of badBiomes) {
    const code = encodeCustomLevel({ ...baseV2, biomes });
    assert.equal(decodeCustomLevel(code).ok, false, `expected invalid biomes ${JSON.stringify(biomes)} to be rejected`);
  }
  const okBiomesCode = encodeCustomLevel({ ...baseV2, biomes: { alpineX: 1200, ridgeX: 2400, blend: 200 } });
  assert.equal(decodeCustomLevel(okBiomesCode).ok, true);

  const badCableCars: Array<{ x1: number; x2: number }> = [
    { x1: -2500, x2: 1000 },
    { x1: 1000, x2: 35_000 },
    { x1: 2000, x2: 800 }, // inverted
  ];
  for (const cableCar of badCableCars) {
    const code = encodeCustomLevel({ ...baseV2, midground: { cableCar } });
    assert.equal(decodeCustomLevel(code).ok, false, `expected out-of-range cableCar ${JSON.stringify(cableCar)} to be rejected`);
  }
  const okCableCode = encodeCustomLevel({ ...baseV2, midground: { cableCar: { x1: 800, x2: 2000 } } });
  assert.equal(decodeCustomLevel(okCableCode).ok, true);

  // 3) Deterministic seeded fuzz loop: mutated, truncated, spliced, and random strings never throw and stay bounded.
  const seeds = [
    encodeCustomLevel(CUSTOM_TEMPLATES[0].build()),
    encodeCustomLevel(CUSTOM_TEMPLATES[1].build()),
    encodeCustomLevel(CUSTOM_TEMPLATES[4].build()),
    encodeCustomLevel(makeAll41ItemsV2Doc()),
  ];
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!@#[]{}":, ';
  let state = 0x517cc1b7;
  const rng = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randInt = (n: number) => Math.floor(rng() * n);

  for (let i = 0; i < 400; i++) {
    const base = seeds[randInt(seeds.length)];
    const mode = i % 5;
    let candidate: string;
    if (mode === 0) {
      // Truncate at random offset.
      candidate = base.slice(0, randInt(base.length));
    } else if (mode === 1) {
      // Flip 1..6 random characters in payload.
      const chars = base.split('');
      const flips = 1 + randInt(6);
      for (let f = 0; f < flips; f++) {
        const pos = 5 + randInt(Math.max(1, chars.length - 5));
        chars[pos] = alphabet[randInt(alphabet.length)];
      }
      candidate = chars.join('');
    } else if (mode === 2) {
      // Splice prefix of one code with tail of another.
      const other = seeds[randInt(seeds.length)];
      const cutA = randInt(base.length);
      const cutB = randInt(other.length);
      candidate = base.slice(0, cutA) + other.slice(cutB);
    } else if (mode === 3) {
      // Random prefix + random bytes.
      const prefix = rng() < 0.5 ? CUSTOM_CODE_PREFIX : CUSTOM_CODE_PREFIX_V2;
      const len = randInt(160);
      let body = '';
      for (let k = 0; k < len; k++) body += alphabet[randInt(alphabet.length)];
      candidate = prefix + body;
    } else {
      // Swap v1/v2 prefix on a valid payload.
      candidate = (base.startsWith(CUSTOM_CODE_PREFIX_V2) ? CUSTOM_CODE_PREFIX : CUSTOM_CODE_PREFIX_V2) + base.slice(5);
    }

    const res = decodeCustomLevel(candidate);
    assert.equal(typeof res.ok, 'boolean');
    if (res.ok) {
      assert.ok(res.doc.surface.length >= 2 && res.doc.surface.length <= CUSTOM_LIMITS.maxNodes);
      assert.ok(res.doc.items.length <= CUSTOM_LIMITS.maxItems);
      assert.ok(Number.isFinite(res.doc.summitX) && res.doc.summitX >= 100 && res.doc.summitX <= 50_000);
      if (res.doc.biomes) {
        assert.ok(res.doc.biomes.alpineX <= res.doc.biomes.ridgeX);
        assert.ok(res.doc.biomes.alpineX >= -2000 && res.doc.biomes.ridgeX <= 50_000);
      }
      if (res.doc.midground?.cableCar) {
        assert.ok(res.doc.midground.cableCar.x1 >= -2000 && res.doc.midground.cableCar.x1 <= 30_000);
        assert.ok(res.doc.midground.cableCar.x2 >= -2000 && res.doc.midground.cableCar.x2 <= 30_000);
      }
    } else {
      assert.ok(typeof res.error === 'string' && res.error.length > 0);
    }
  }
});

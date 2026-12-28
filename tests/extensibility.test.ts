import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  CITATIONS,
  applyClimbWin,
  citationForLevel,
  citationProgress,
  emptyCareerState,
  reconcileCareerFromRecords,
} from '../src/sim/citations';
import { CATALOG } from '../src/sim/cosmetic-sets';
import {
  COSMETIC_SLOTS,
  buyCosmetic,
  canEquipCosmetic,
  equipCosmetic,
  getEquippedCosmetic,
  isCosmeticUnlocked,
  type CosmeticIdBySlot,
  type CosmeticSlot,
} from '../src/sim/cosmetic-slots';
import { LEVELS, MARMOT_GAGS, buildLevel, type LevelVisualTheme } from '../src/sim/level';
import { MOUNTAIN_DIRECTORS } from '../src/sim/mountains';
import { Sim } from '../src/sim/sim';
import { isStoryCaseId } from '../src/sim/story-state';
import { MOUNTAIN_VIEW_KEYS, MOUNTAIN_VIEW_SPECS } from '../src/render/mountain-views';
import {
  ALL_POWERS,
  ALL_SPOT_POWERS,
  POWER_RETICLE_MODE,
  hasGroundColumnPower,
  type PowerKind,
} from '../src/sim/powers';
import { ALL_SYNERGY_KINDS } from '../src/sim/synergies';
import { THEMES, getTheme } from '../src/render/themes';
import { MARMOT_GAG_ANIMATORS, MARMOT_GAG_BUILDERS, PROP_REGISTRY, vignetteClearZones } from '../src/render/vignettes';
import { POWER_META, POWER_META_BY_KIND, getPowerMeta } from '../src/ui/power-meta';
import { parseSavedLoadouts } from '../src/ui/level-select';
import { parseAllSprintRecords } from '../src/ui/run-records';

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkTsFiles(full));
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

test('THEMES covers every LevelVisualTheme and no other render file branches on theme names', () => {
  const expectedThemes: readonly LevelVisualTheme[] = ['sunny', 'autumn-storm', 'glacier-aurora', 'volcanic-jungle', 'desert-mirage', 'celestial'];
  for (const id of expectedThemes) {
    const profile = THEMES[id];
    assert.ok(profile, `missing theme profile for ${id}`);
    assert.equal(profile.id, id);
    assert.ok(profile.atmosphereStops.length >= 2);
    assert.equal(typeof profile.panorama.flurryOpacity(0.5), 'number');
    assert.equal(getTheme(id), profile);
  }
  assert.equal(getTheme(undefined), THEMES.sunny);

  for (const level of LEVELS) {
    const def = buildLevel(level.id);
    const theme = getTheme(def.visualTheme);
    assert.equal(theme.id, def.visualTheme ?? 'sunny');
  }

  const renderDir = new URL('../src/render/', import.meta.url).pathname;
  const themeFiles = new Set([join(renderDir, 'themes.ts'), join(renderDir, 'theme-presets.ts')]);
  for (const file of walkTsFiles(renderDir)) {
    if (themeFiles.has(file)) continue;
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(
      src,
      /['"](autumn-storm|glacier-aurora|volcanic-jungle)['"]/,
      `${file} should read getTheme(...) instead of branching on hardcoded theme names`,
    );
  }
});

test('ALL_POWERS is the single source of truth across sim, power-meta, run-records, and level-select', () => {
  assert.deepEqual(ALL_POWERS, ['gust', ...ALL_SPOT_POWERS]);
  assert.deepEqual(
    POWER_META.map((m) => m.kind),
    [...ALL_POWERS],
  );
  for (const kind of ALL_POWERS) {
    const meta = getPowerMeta(kind);
    assert.equal(POWER_META_BY_KIND[kind], meta);
    assert.equal(meta.reticleMode, POWER_RETICLE_MODE[kind]);
    assert.ok(meta.pulseTransform.length > 0, `missing pulseTransform for ${kind}`);
  }

  assert.equal(hasGroundColumnPower(['gust', 'earth', 'boulder']), true);
  assert.equal(hasGroundColumnPower(['gust', 'nimbus', 'boulder']), false);

  // Saved loadouts & sprint records accept every power in ALL_POWERS and reject unknown ids.
  const validLoadout: PowerKind[] = ['gust', ALL_SPOT_POWERS[0], ALL_SPOT_POWERS[ALL_SPOT_POWERS.length - 1]];
  const parsedLoadouts = parseSavedLoadouts(JSON.stringify({ tutorial: validLoadout, bad: ['gust', 'laser'] }));
  assert.deepEqual(parsedLoadouts.tutorial, validLoadout);
  assert.equal(parsedLoadouts.bad, undefined);

  const parsedSprint = parseAllSprintRecords(
    JSON.stringify({
      tutorial: { fastestMs: 50000, medal: 'gold', peakZeal: 0.8, featherLandings: 1, loadout: validLoadout },
      bad: { fastestMs: 50000, medal: 'gold', peakZeal: 0.8, featherLandings: 1, loadout: ['gust', 'laser'] },
    }),
  );
  assert.deepEqual(parsedSprint.tutorial?.loadout, validLoadout);
  assert.equal(parsedSprint.bad?.loadout, undefined);

  // Verify src/render/** stays completely free of src/ui/** imports, and src/ui/** has zero runtime imports from src/render/**.
  const renderDir = new URL('../src/render/', import.meta.url).pathname;
  for (const file of walkTsFiles(renderDir)) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /from\s+['"][^'"]*\/ui\//, `${file} must not import from src/ui/**`);
  }
  const uiDir = new URL('../src/ui/', import.meta.url).pathname;
  for (const file of walkTsFiles(uiDir)) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(
      src,
      /^\s*import\s+(?!type\b)[^;]*from\s+['"][^'"]*\/render\//m,
      `${file} must not runtime-import src/render/** (use src/sim/** metadata or import type)`,
    );
  }

  // Verify run-records.ts and level-select.ts import ALL_POWERS instead of duplicating power lists.
  const runRecordsSrc = readFileSync(new URL('../src/ui/run-records.ts', import.meta.url), 'utf8');
  const levelSelectSrc = readFileSync(new URL('../src/ui/level-select.ts', import.meta.url), 'utf8');
  assert.match(runRecordsSrc, /\bALL_POWERS\b/);
  assert.match(levelSelectSrc, /\bALL_POWERS\b/);
  assert.ok(ALL_SYNERGY_KINDS.length >= 9);
});

test('PROP_REGISTRY and MARMOT_GAG registries cover every prop kind and marmot gag across all mountains', () => {
  for (const gag of MARMOT_GAGS) {
    assert.equal(typeof MARMOT_GAG_BUILDERS[gag], 'function', `missing builder for marmot gag ${gag}`);
    assert.equal(typeof MARMOT_GAG_ANIMATORS[gag], 'function', `missing animator for marmot gag ${gag}`);
  }

  for (const entry of LEVELS) {
    const def = buildLevel(entry.id);
    const zones = vignetteClearZones(def);
    assert.ok(zones.length > 0, `${entry.id} should produce clear zones`);

    for (const prop of def.props ?? []) {
      const reg = PROP_REGISTRY[prop.kind];
      assert.ok(reg, `missing PROP_REGISTRY entry for ${prop.kind}`);
      assert.ok(reg.clearRadius > 0);
      const expectedX =
        (prop.kind === 'picnic' || prop.kind === 'crate') && prop.stumpX !== undefined
          ? (prop.x + prop.stumpX) * 0.5
          : prop.x;
      assert.ok(
        zones.some((z) => z.x === expectedX && z.radius === reg.clearRadius),
        `${entry.id} missing clear zone for prop ${prop.kind} at x=${expectedX}`,
      );
    }

    for (const cameo of def.marmots ?? []) {
      if (cameo.gag) {
        assert.ok(MARMOT_GAG_BUILDERS[cameo.gag], `${entry.id} marmot gag ${cameo.gag} unregistered`);
        assert.ok(MARMOT_GAG_ANIMATORS[cameo.gag], `${entry.id} marmot gag ${cameo.gag} un-animated`);
      }
    }
  }
});

test('CITATIONS resolves mountain completions declaratively via CitationDef.levelId with zero hardcoded map', () => {
  const citationsSrc = readFileSync(new URL('../src/sim/citations.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(citationsSrc, /CITATION_FOR_MOUNTAIN/);

  const mountainCitations = CITATIONS.filter((c) => c.levelId);
  assert.equal(mountainCitations.length, LEVELS.length);

  for (const entry of LEVELS) {
    const def = citationForLevel(entry.id);
    assert.ok(def, `missing declarative levelId citation for ${entry.id}`);
    assert.equal(def.levelId, entry.id);

    const win = applyClimbWin(emptyCareerState(), {
      levelId: entry.id,
      deaths: 2,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: LEVELS.map((l) => l.id),
    });
    assert.ok(win.newlyUnlocked.includes(def.id), `winning ${entry.id} should unlock ${def.id}`);
    assert.equal(citationProgress(win.state, def.id).done, true);

    const reconciled = reconcileCareerFromRecords(
      emptyCareerState(),
      { [entry.id]: { fewestDeaths: 2 } },
      {},
      LEVELS.map((l) => l.id),
    );
    assert.ok(reconciled.newlyUnlocked.includes(def.id), `reconciling ${entry.id} should unlock ${def.id}`);
  }
});

test('MOUNTAIN_DIRECTORS, MOUNTAIN_VIEW_SPECS, and LevelEntry chapter/camp metadata stay in sync', () => {
  const directorKeys = MOUNTAIN_DIRECTORS.map((d) => d.key);
  assert.equal(new Set(directorKeys).size, directorKeys.length, 'MOUNTAIN_DIRECTORS keys must be unique');
  assert.equal(new Set(MOUNTAIN_VIEW_KEYS).size, MOUNTAIN_VIEW_KEYS.length, 'MOUNTAIN_VIEW_KEYS must be unique');
  assert.deepEqual([...MOUNTAIN_VIEW_KEYS].sort(), [...directorKeys].sort(), 'view registry keys must match director keys');

  for (const key of directorKeys) {
    const spec = MOUNTAIN_VIEW_SPECS[key];
    assert.ok(spec, `missing MOUNTAIN_VIEW_SPECS entry for ${key}`);
    assert.equal(typeof spec.isActive, 'function');
    assert.equal(typeof spec.load, 'function');
  }

  for (const entry of LEVELS) {
    const def = buildLevel(entry.id);
    assert.deepEqual(def.chapter, entry.chapter, `${entry.id} LevelDef.chapter must match LevelEntry.chapter`);
    assert.equal(def.hasStoryCamp, entry.hasStoryCamp, `${entry.id} hasStoryCamp mismatch`);
    assert.equal(def.hasDynamicCamp, entry.hasDynamicCamp, `${entry.id} hasDynamicCamp mismatch`);
    if (isStoryCaseId(entry.id)) {
      assert.ok(def.chapter, `story level ${entry.id} must declare chapter metadata`);
      assert.equal(def.hasStoryCamp, true, `story level ${entry.id} must declare hasStoryCamp`);
    }

    const sim = new Sim({ levelId: entry.id, seed: 42 });
    const activeViewKeys = MOUNTAIN_VIEW_KEYS.filter((k) => MOUNTAIN_VIEW_SPECS[k].isActive(sim));
    assert.equal(sim.directors.length, activeViewKeys.length, `${entry.id} active directors must match active view specs`);
    assert.ok(sim.directors.length >= 1, `campaign level ${entry.id} should register a mountain director`);
  }

  // Sim dispatches director hooks through sim.directors and WorldView reads declarative camp flags.
  const simSrc = readFileSync(new URL('../src/sim/sim.ts', import.meta.url), 'utf8');
  const worldSrc = readFileSync(new URL('../src/render/world.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(simSrc, /this\.sunny\?\.tick\(\)/, 'Sim should tick directors through this.directors');
  assert.doesNotMatch(worldSrc, /\['tutorial',\s*'mt-blunder'/, 'WorldView should read declarative camp flags');
});

test('COSMETIC_SLOTS covers every CATALOG slot and buy/equip/getEquipped round-trip across all 8 slots', () => {
  assert.deepEqual([...COSMETIC_SLOTS], Object.keys(CATALOG));

  // Rich state with all campaign clears (unlocks chrono power gate) and ample stars.
  let state = {
    ...emptyCareerState(),
    goldStars: 10000,
    campaignClears: LEVELS.map((l) => l.id),
  };

  for (const slot of COSMETIC_SLOTS) {
    const items = CATALOG[slot];
    assert.ok(items.length >= 2, `slot ${slot} should have at least 2 cosmetics`);
    const current = getEquippedCosmetic(state, slot);
    assert.equal(isCosmeticUnlocked(state, slot, current as never), true, `default ${slot} cosmetic must be unlocked`);

    // Pick a shop-purchasable item (price > 0) for each slot and verify buy + equip round-trip.
    const buyable = items.find((item) => typeof item.price === 'number' && item.price > 0 && item.id !== current);
    assert.ok(buyable, `slot ${slot} should have a purchasable cosmetic`);
    const id = buyable.id as CosmeticIdBySlot[typeof slot];
    assert.equal(isCosmeticUnlocked(state, slot, id as never), false);
    assert.equal(equipCosmetic(state, slot, id as never), state, `unowned ${slot}:${id} must not equip`);

    const bought = buyCosmetic(state, slot, id as never);
    assert.equal(bought.purchased, true, `expected ${slot}:${id} purchase to succeed`);
    state = bought.state;
    assert.equal(isCosmeticUnlocked(state, slot, id as never), true);
    assert.equal(canEquipCosmetic(state, slot, id as never), true);

    const equipped = equipCosmetic(state, slot, id as never);
    assert.equal(getEquippedCosmetic(equipped, slot), id, `equipCosmetic should update ${slot}`);
    state = equipped;
  }

  // Chrono power gate: buying/equipping chrono skins is blocked before Mt. Sizzle is cleared.
  const preChrono = { ...emptyCareerState(), goldStars: 10000 };
  const chronoBuyable = CATALOG.chrono.find((c) => typeof c.price === 'number' && c.price > 0)!;
  assert.equal(buyCosmetic(preChrono, 'chrono', chronoBuyable.id).purchased, false);
  assert.equal(canEquipCosmetic(preChrono, 'chrono', 'classic'), false);

  // TitleController and Pause use unified onPreviewCosmetic instead of 8 parallel per-slot preview hooks.
  const titleInteractionSrc = readFileSync(new URL('../src/app/title-interaction.ts', import.meta.url), 'utf8');
  const pauseSrc = readFileSync(new URL('../src/ui/pause.ts', import.meta.url), 'utf8');
  for (const legacy of ['onPreviewEarthSkin', 'onPreviewBoulderSkin', 'onPreviewNimbusSkin', 'onPreviewTetherSkin', 'onPreviewChronoSkin', 'onPreviewShrine']) {
    assert.doesNotMatch(titleInteractionSrc, new RegExp(`\\b${legacy}\\b`), `TitleController should not duplicate ${legacy}`);
    assert.doesNotMatch(pauseSrc, new RegExp(`\\b${legacy}\\b`), `Pause should not duplicate ${legacy}`);
  }
  const slotCheck: readonly CosmeticSlot[] = COSMETIC_SLOTS;
  assert.equal(slotCheck.length, 8);
});

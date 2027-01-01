import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
import {
  CAMPAIGNS,
  DAY_SHIFT_CAMPAIGN,
  campaignForLevel,
  getCampaign,
  type CampaignDef,
} from '../src/sim/campaigns';
import {
  CITATIONS,
  applyClimbWin,
  citationForLevel,
  citationProgress,
  emptyCareerState,
  reconcileCareerFromRecords,
  type SprintRecordsSnapshot,
} from '../src/sim/citations';
import { WORLD_RULES } from '../src/sim/config';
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
import {
  LEVELS,
  MARMOT_GAGS,
  buildLevel,
  levelsForCampaign,
  nextLevel,
  nextLevelInCampaign,
  type LevelEntry,
  type LevelVisualTheme,
} from '../src/sim/level';
import { MOUNTAIN_DIRECTORS } from '../src/sim/mountains';
import {
  CAMPAIGN_ORDER,
  POWER_DISPLAY_NAMES,
  POWER_UNLOCK_BY_LEVEL,
  caseNumberForLevel,
  computeCareerRank,
  getNextRankProgress,
  isLevelUnlocked,
  levelUnlockRequirement,
} from '../src/sim/progression';
import {
  GAME_MODES,
  modeCapabilities,
  registerGameMode,
  type BuiltInModeId,
} from '../src/sim/game-mode';
import { Sim, type SimOptions } from '../src/sim/sim';
import {
  MatchController,
  createMatchRounds,
  isCareerProgressionAllowed,
  isSoloRecordAllowed,
  isStoryCinematicAllowed,
  registerModePolicy,
  shouldUseFastSummary,
  summaryPhotoSlot,
} from '../src/app/mode-policy';
import { verifySprintReplay } from '../src/sim/sprint-replay';
import { isStoryCaseId } from '../src/sim/story-state';
import { createGravityTideRule, type GravityTideRuleInstance } from '../src/sim/world-rules';
import { MOUNTAIN_VIEW_KEYS, MOUNTAIN_VIEW_SPECS } from '../src/render/mountain-views';
import {
  ALL_POWERS,
  ALL_SPOT_POWERS,
  POWER_DEFS,
  POWER_RETICLE_MODE,
  hasGroundColumnPower,
  type PowerKind,
} from '../src/sim/powers';
import { ALL_SYNERGY_KINDS } from '../src/sim/synergies';
import { THEMES, getTheme } from '../src/render/themes';
import { MARMOT_GAG_ANIMATORS, MARMOT_GAG_BUILDERS, PROP_REGISTRY, vignetteClearZones } from '../src/render/vignettes';
import type { MatchRoundResult } from '../src/app/match-summary';
import { CareerStore } from '../src/ui/career-store';
import { getExpeditionMap } from '../src/ui/expedition-map';
import { registerModeUiPolicy } from '../src/ui/mode-ui-policy';
import { buildPauseView, renderPauseMenu, type PauseHooks } from '../src/ui/pause/pause-dom';
import { POWER_META, POWER_META_BY_KIND, getPowerMeta } from '../src/ui/power-meta';
import { parseSavedLoadouts } from '../src/ui/level-select';
import { SPRINT_BESTS_KEY, parseAllSprintRecords } from '../src/ui/run-records';
import { BESTS_KEY, RunSummary } from '../src/ui/run-summary';
import { SettingsStore } from '../src/ui/settings';
import { withFakeDom, type FakeElement } from './fake-dom';
import { makeTestLevel, ticks } from './helpers';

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
  // `celestial` is also a legitimate style/backdrop/crown enum value, so only treat it as a
  // theme branch when it is compared against a theme identifier.
  const themeBranch =
    /['"](?:autumn-storm|glacier-aurora|volcanic-jungle|desert-mirage)['"]|\b(?:visualTheme|themeId)\b[^\n;]*['"]celestial['"]|['"]celestial['"][^\n;]*\b(?:visualTheme|themeId)\b/;
  for (const file of walkTsFiles(renderDir)) {
    if (themeFiles.has(file)) continue;
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(
      src,
      themeBranch,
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
  const citationsDir = new URL('../src/sim/citations/', import.meta.url);
  const citationFiles = [
    new URL('../src/sim/citations.ts', import.meta.url),
    ...readdirSync(citationsDir).filter((f) => f.endsWith('.ts')).map((f) => new URL(f, citationsDir)),
  ];
  for (const file of citationFiles) {
    const citationsSrc = readFileSync(file, 'utf8');
    assert.doesNotMatch(citationsSrc, /CITATION_FOR_MOUNTAIN/, `${file.pathname} must not reintroduce CITATION_FOR_MOUNTAIN`);
  }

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

test('Campaign registry invariants map every level, map art, and campaign boundary', () => {
  assert.equal(getCampaign('day-shift'), DAY_SHIFT_CAMPAIGN);
  assert.deepEqual(DAY_SHIFT_CAMPAIGN.levelIds, CAMPAIGN_ORDER);
  assert.equal(DAY_SHIFT_CAMPAIGN.defaultSummitTarget, 'sun');
  assert.equal(DAY_SHIFT_CAMPAIGN.casePrefix, 'Case');

  for (const entry of LEVELS) {
    const campaign = campaignForLevel(entry.id);
    assert.ok(campaign, `${entry.id} must belong to a registered campaign`);
    assert.ok(campaign.levelIds.includes(entry.id), `${entry.id} should be listed in ${campaign.id}`);
    assert.ok(CAMPAIGNS.some((candidate) => candidate.id === campaign.id));
  }

  for (const campaign of CAMPAIGNS) {
    const map = getExpeditionMap(campaign.id);
    assert.ok(map, `${campaign.id} missing expedition map`);
    assert.equal(typeof map.svg, 'function');
    assert.match(map.svg(), /<svg/);
    for (const levelId of campaign.levelIds) {
      assert.ok(map.camps[levelId], `${campaign.id} map missing camp coordinates for ${levelId}`);
    }
  }

  assert.equal(nextLevel('mt-audacity'), null);
  assert.equal(nextLevel('tutorial')?.id, 'mt-blunder');
});

test('Mock second campaign stays isolated from Day Shift unlocks, case numbers, next-level, and HR ranks', () => {
  const makeMockEntry = (id: string): LevelEntry => ({
    id,
    name: `Mock ${id}`,
    subtitle: 'Mock expansion course.',
    posterTheme: 'sunny',
    build: () => makeTestLevel({ id, name: `Mock ${id}`, subtitle: 'Mock expansion course.' }),
  });
  const mockOne = makeMockEntry('night-1');
  const mockTwo = makeMockEntry('night-2');
  const mockNightShift: CampaignDef = {
    id: 'night-shift',
    name: 'Night Shift',
    subtitle: 'Mock expansion campaign.',
    badge: 'Night Shift',
    casePrefix: 'Night',
    levelIds: ['night-1', 'night-2'],
    defaultSummitTarget: 'moon',
    unlockRequirement: { requiredClearLevelId: 'tutorial' },
  };
  const campaigns: readonly CampaignDef[] = [DAY_SHIFT_CAMPAIGN, mockNightShift];
  const allLevels: readonly LevelEntry[] = [...LEVELS, mockOne, mockTwo];
  const fresh = emptyCareerState();

  assert.equal(isLevelUnlocked(fresh, 'night-1', campaigns), false, 'night-shift starts locked behind tutorial');
  const tutorialCleared = { ...fresh, campaignClears: ['tutorial'] };
  assert.equal(isLevelUnlocked(tutorialCleared, 'night-1', campaigns), true);
  assert.equal(isLevelUnlocked(tutorialCleared, 'night-2', campaigns), false);
  const nightOneCleared = { ...fresh, campaignClears: ['tutorial', 'night-1'] };
  assert.equal(isLevelUnlocked(nightOneCleared, 'night-2', campaigns), true);

  assert.equal(caseNumberForLevel('night-1', campaigns), 'Night #001');
  assert.equal(caseNumberForLevel('night-2', campaigns), 'Night #002');
  assert.equal(caseNumberForLevel('tutorial', campaigns), 'Case #001');
  assert.match(levelUnlockRequirement('night-1', campaigns) ?? '', /Case #001/);
  assert.match(levelUnlockRequirement('night-2', campaigns) ?? '', /Night #001/);

  assert.equal(nextLevelInCampaign('mt-audacity', allLevels, campaigns), null);
  assert.equal(nextLevelInCampaign('night-1', allLevels, campaigns)?.id, 'night-2');
  assert.equal(nextLevelInCampaign('night-2', allLevels, campaigns), null);
  assert.deepEqual(
    levelsForCampaign('night-shift', allLevels, campaigns).map((entry) => entry.id),
    ['night-1', 'night-2'],
  );
  assert.deepEqual(
    levelsForCampaign('day-shift', allLevels, campaigns).map((entry) => entry.id),
    [...CAMPAIGN_ORDER],
  );

  const dayShiftCleared = { ...fresh, campaignClears: [...DAY_SHIFT_CAMPAIGN.levelIds] };
  const bronzeAll: SprintRecordsSnapshot = Object.fromEntries(
    DAY_SHIFT_CAMPAIGN.levelIds.map((id) => [id, { medal: 'bronze' }]),
  );
  const rank = computeCareerRank(dayShiftCleared, bronzeAll);
  const explicitRank = computeCareerRank(dayShiftCleared, bronzeAll, DAY_SHIFT_CAMPAIGN.levelIds);
  assert.equal(rank.id, explicitRank.id);
  assert.equal(rank.rank, 7);
  const progress = getNextRankProgress(dayShiftCleared, bronzeAll);
  assert.ok(progress);
  assert.equal(progress.nextRank.rank, 8);
  assert.equal(progress.medalTarget, 6, 'Day Shift HR ranks still target only the 6 Day Shift peaks');
});

test('Gravity Tide WorldRule drives gravity, cooldowns, temporary overrides, and Sprint replay determinism', () => {
  const level = makeTestLevel({
    worldRules: [{ kind: 'gravityTide', initialPole: 'heavy' }],
    sprint: { seed: 2468, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 },
  });

  const sim = new Sim({ level, seed: level.sprint!.seed });
  assert.ok(Math.abs(sim.engine.gravity.y - WORLD_RULES.gravityTide.heavyScale) < 1e-9);
  sim.drainEvents();

  assert.equal(sim.dispatchWorldAction({ type: 'toggleTide' }), true);
  const changed = sim
    .drainEvents()
    .find((event): event is Extract<typeof event, { type: 'worldRuleChanged' }> => event.type === 'worldRuleChanged');
  assert.ok(changed);
  assert.equal(changed.action.type, 'toggleTide');
  assert.equal(changed.ruleId, 'gravity-tide');
  assert.equal(changed.state.pole, 'floaty');
  assert.equal(sim.getWorldRuleState('gravity-tide')?.pole, 'floaty');
  assert.ok(Math.abs(sim.engine.gravity.y - WORLD_RULES.gravityTide.floatyScale) < 1e-9);

  assert.equal(sim.dispatchWorldAction({ type: 'toggleTide' }), false, 'rapid re-toggle rejected by cooldown');
  ticks(sim, 60);
  assert.equal(sim.dispatchWorldAction({ type: 'toggleTide' }), true, 'toggle succeeds after cooldown');
  assert.equal(sim.getWorldRuleState('gravity-tide')?.pole, 'heavy');

  const overrideSim = new Sim({ level, seed: level.sprint!.seed });
  const rule = overrideSim.worldRules[0] as GravityTideRuleInstance;
  assert.equal(rule.kind, 'gravityTide');
  rule.setTemporaryOverride(0.25, overrideSim.now + 500);
  ticks(overrideSim, 1);
  assert.ok(Math.abs(overrideSim.engine.gravity.y - 0.25) < 1e-9, 'temporary override takes priority');
  ticks(overrideSim, 32);
  assert.ok(
    Math.abs(overrideSim.engine.gravity.y - WORLD_RULES.gravityTide.heavyScale) < 1e-9,
    'override reverts to the player pole after untilMs',
  );
  assert.equal(overrideSim.dispatchWorldAction({ type: 'toggleTide' }), true);
  assert.ok(Math.abs(overrideSim.engine.gravity.y - WORLD_RULES.gravityTide.floatyScale) < 1e-9);
  rule.setTemporaryOverride(0.7, overrideSim.now + 300);
  ticks(overrideSim, 1);
  assert.ok(Math.abs(overrideSim.engine.gravity.y - 0.7) < 1e-9);
  ticks(overrideSim, 21);
  assert.ok(
    Math.abs(overrideSim.engine.gravity.y - WORLD_RULES.gravityTide.floatyScale) < 1e-9,
    'override returns to the active floaty pole rather than resetting to heavy',
  );
  assert.equal(rule.overrideScale, null, 'expired override clears on tick so HUD snapshots stay accurate');
  assert.equal(overrideSim.getWorldRuleState('gravity-tide')?.overrideScale, null);

  // Invalid temporary overrides are rejected so physics never receives NaN or negative gravity.
  rule.setTemporaryOverride(Number.NaN, overrideSim.now + 500);
  rule.setTemporaryOverride(-1, overrideSim.now + 500);
  assert.equal(rule.overrideScale, null);

  // Respawn resets world rules and immediately restores initial gravity on the respawn frame.
  overrideSim.killGary('test', 'splat', true);
  for (let i = 0; i < 400 && !overrideSim.gary.alive; i++) overrideSim.tick();
  assert.equal(overrideSim.gary.alive, true);
  assert.equal(rule.pole, 'heavy');
  assert.ok(Math.abs(overrideSim.engine.gravity.y - WORLD_RULES.gravityTide.heavyScale) < 1e-9);

  // Standalone factory also supports temporary overrides and clean resets.
  const standalone = createGravityTideRule({ initialPole: 'floaty', heavyScale: 2, floatyScale: 0.5, cooldownMs: 10 });
  const ctx = { now: 0, baseGravityScale: 1, garyX: 0, garyY: 0 };
  assert.equal(standalone.getGravityMultiplier(ctx), 0.5);
  standalone.setTemporaryOverride(1.5, 100);
  assert.equal(standalone.getGravityMultiplier({ ...ctx, now: 50 }), 1.5);
  assert.equal(standalone.getGravityMultiplier({ ...ctx, now: 100 }), 0.5);
  assert.equal(standalone.onWorldAction(ctx, { type: 'toggleTide' }), true);
  assert.equal(standalone.onWorldAction({ ...ctx, now: 5 }, { type: 'toggleTide' }), false);
  assert.equal(standalone.getGravityMultiplier({ ...ctx, now: 10 }), 1.5, 'override still wins before untilMs');
  assert.equal(standalone.onWorldAction({ ...ctx, now: 10 }, { type: 'toggleTide' }), true);
  assert.equal(standalone.getGravityMultiplier({ ...ctx, now: 100 }), 0.5, 'override expires back to active pole');
  assert.equal(standalone.onWorldAction({ ...ctx, now: 20 }, { type: 'toggleTide' }), true);
  assert.equal(standalone.pole, 'heavy');
  standalone.reset();
  assert.equal(standalone.pole, 'floaty');
  assert.equal(standalone.cooldownUntil, 0);
  assert.equal(standalone.overrideScale, null);

  const sprintSim = new Sim({
    level,
    mode: 'sprint',
    modifiers: { ironGary: true },
    seed: level.sprint!.seed,
  });
  assert.equal(sprintSim.officialSprint, true);
  ticks(sprintSim, 5);
  assert.equal(sprintSim.dispatchWorldAction({ type: 'toggleTide' }), true);
  for (let i = 0; i < 2000 && !sprintSim.won; i++) sprintSim.tick();
  assert.equal(sprintSim.won, true);
  assert.equal(sprintSim.deaths, 0);

  const replay = sprintSim.exportSprintReplay(2);
  assert.ok(replay, 'finished Official Sprint exports a replay with a worldAction input');
  const worldInput = replay.inputs.find((input) => input.kind === 'worldAction');
  assert.ok(worldInput);
  assert.deepEqual(worldInput.action, { type: 'toggleTide' });

  const verified = verifySprintReplay(replay, level);
  assert.equal(verified.ok, true, verified.reason);
  assert.equal(verified.verifiedTimeMs, replay.timeMs);

  const invalidAction = {
    ...replay,
    inputs: replay.inputs.map((input) =>
      input.kind === 'worldAction' ? { ...input, action: { type: 'evilTide' } as never } : input,
    ),
  };
  assert.equal(verifySprintReplay(invalidAction, level).ok, false);
  const extraActionData = {
    ...replay,
    inputs: replay.inputs.map((input) =>
      input.kind === 'worldAction' ? { ...input, action: { type: 'toggleTide', extra: true } as never } : input,
    ),
  };
  assert.equal(verifySprintReplay(extraActionData, level).ok, false);

  // Disabling replay capture (as verifySprintReplay does) prevents worldAction inputs from being recorded.
  const playbackSim = new Sim({
    level,
    mode: 'sprint',
    modifiers: { ironGary: true },
    seed: level.sprint!.seed,
  });
  playbackSim.powers.captureReplay = false;
  assert.equal(playbackSim.dispatchWorldAction({ type: 'toggleTide' }), true);
  for (let i = 0; i < 2000 && !playbackSim.won; i++) playbackSim.tick();
  assert.deepEqual(playbackSim.exportSprintReplay(2)?.inputs, []);
});

test('src/sim/campaigns.ts stays free of runtime imports from level.ts (no circular dependency)', () => {
  const src = readFileSync(join(process.cwd(), 'src', 'sim', 'campaigns.ts'), 'utf8');
  assert.doesNotMatch(src, /import\s+\{[^}]*\}\s+from\s+['"]\.\/level['"]/);
});

test('Zero-regression defaults: campaign levels have no gravity tide, sun targets, and synced power metadata', () => {
  for (const entry of LEVELS) {
    const def = buildLevel(entry.id);
    assert.ok(!(def.worldRules ?? []).some((rule) => rule.kind === 'gravityTide'), `${entry.id} enables gravity tide`);
    const sim = new Sim({ levelId: entry.id, seed: 42 });
    assert.equal(sim.summitTarget, 'sun');
    assert.equal(sim.worldRules.length, 0);
  }

  assert.deepEqual([...ALL_POWERS].sort(), Object.keys(POWER_DEFS).sort());
  for (const kind of ALL_POWERS) {
    const def = POWER_DEFS[kind];
    assert.equal(def.kind, kind);
    assert.equal(def.reticleMode, POWER_RETICLE_MODE[kind]);
    assert.equal(POWER_META_BY_KIND[kind].gesture, def.gesture);
    assert.equal(POWER_META_BY_KIND[kind].reticleMode, def.reticleMode);
    if (kind === 'gust') {
      assert.equal('gust' in POWER_UNLOCK_BY_LEVEL, false);
    } else {
      assert.deepEqual(POWER_UNLOCK_BY_LEVEL[kind], def.unlock);
      assert.equal(POWER_DISPLAY_NAMES[kind], def.displayName);
    }
  }
});

const modeLaunches = {
  casual: {},
  sprint: { mode: 'sprint' },
  coop: { coop: { ruleset: 'shared' } },
  auditor: { auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 } },
  friend: { friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'quick', round: 1 } },
  doubleBooking: { doubleBooking: { shiftLength: 'quick' } },
} satisfies Record<BuiltInModeId, SimOptions>;

test('GAME_MODES resolves every built-in driver and isolates local matches from solo records and story', () => {
  const entries = Object.entries(modeLaunches);
  assert.deepEqual([...GAME_MODES.keys()].sort(), entries.map(([id]) => id).sort());
  for (const [id, options] of entries) {
    const sim = new Sim({ level: makeTestLevel(), seed: 42, ...options });
    const descriptor = GAME_MODES.get(id);
    assert.ok(descriptor, `missing descriptor for ${id}`);
    assert.equal(sim.modeDriver.id, id);
    assert.equal(sim.modeId, sim.modeCapabilities.id);
    assert.equal(sim.modeCapabilities, descriptor.capabilities);
    assert.equal(sim.isLocalMp, id !== 'casual' && id !== 'sprint');
    if (sim.isLocalMp) {
      assert.equal(sim.modeCapabilities.allowsSoloRecords, false);
      assert.equal(sim.modeCapabilities.allowsCareerProgression, false);
      assert.equal(sim.modeCapabilities.allowsStoryCinematics, false);
    } else {
      assert.equal(isSoloRecordAllowed(sim), true);
      assert.equal(isSoloRecordAllowed(sim, { isCustom: true }), false);
      assert.equal(isCareerProgressionAllowed(sim, { isPlaytesting: true }), false);
      assert.equal(isStoryCinematicAllowed(sim, { isCustom: true }), false);
    }
  }
});

test('Sim launch precedence resolves the highest-priority built-in when options overlap', () => {
  const precedence = ['doubleBooking', 'friend', 'auditor', 'coop', 'sprint', 'casual'] as const;
  for (const [index, winner] of precedence.entries()) {
    const options = Object.assign({}, ...precedence.slice(index).map((id) => modeLaunches[id]));
    const sim = new Sim({ level: makeTestLevel(), seed: 42, ...options });
    assert.equal(sim.modeId, winner);
    assert.equal(sim.mode, winner === 'casual' ? 'casual' : 'sprint', 'legacy traversal format is preserved');
    assert.equal(Boolean(sim.doubleBooking), winner === 'doubleBooking');
    assert.equal(Boolean(sim.friendMode), winner === 'friend');
    assert.equal(Boolean(sim.auditorShift), winner === 'auditor');
    assert.equal(Boolean(sim.coop), winner === 'coop');
  }
});

test('a registered Daily Shift driver and policy can run a custom goal and preserve solo records', () => {
  const id = 'daily-shift';
  const capabilities = modeCapabilities(id, { allowsSummitClimax: false, summaryDelayMs: 900 });
  const hooks: string[] = [];
  const unregister = registerGameMode({
    capabilities,
    create(host, _options, level) {
      return {
        id,
        capabilities,
        goalX: level.start.x + 400,
        onStartAt: (x) => hooks.push(`start:${x}`),
        onTick: () => hooks.push('tick'),
        onGaryDeath: () => ({ finalCause: 'Daily Shift incident.' }),
        onWin: () => { hooks.push(`win:${host.sim.won}`); },
      };
    },
  });
  const unregisterPolicy = registerModePolicy({
    id,
    summaryPhotoSlot: () => 2,
    onSimEvents(events, _sim, pause) {
      if (!events.some((event) => event.type === 'win')) return false;
      pause.recordClimb(false);
      return true;
    },
  });
  try {
    const controller = new MatchController();
    controller.configureFromLaunch({ modeId: id, input: { mode: 'shared-keyboard' } });
    assert.equal(controller.capabilities('casual'), capabilities);
    const sim = new Sim({ level: makeTestLevel(), seed: 42, startX: 100, ...controller.toSimOptions() });
    assert.equal(sim.modeId, id);
    assert.equal(isSoloRecordAllowed(sim), false);
    assert.equal(isCareerProgressionAllowed(sim), false);
    assert.equal(isStoryCinematicAllowed(sim), false);

    sim.tick();
    assert.deepEqual(hooks, ['start:100', 'tick']);
    sim.killGary('Original incident.', 'flattened');
    const death = sim.drainEvents().find((event) => event.type === 'death');
    assert.equal(death?.cause, 'Daily Shift incident.');
    sim.teleportGary(450);
    sim.tick();
    assert.equal(sim.won, true);
    assert.ok(sim.gary.x < sim.level.summitX);
    assert.deepEqual(hooks.slice(-2), ['tick', 'win:false']);
    assert.equal(shouldUseFastSummary(sim), true);
    assert.equal(summaryPhotoSlot(sim), 2);
    const recordEligibility: boolean[] = [];
    assert.equal(controller.handleSimEvents(sim.drainEvents(), sim, {
      recordClimb: (eligible) => recordEligibility.push(eligible),
    }), true);
    assert.deepEqual(recordEligibility, [false]);
    withFakeDom(({ document }) => {
      const summary = new RunSummary(document.createElement('div') as unknown as HTMLElement);
      summary.show(sim, true);
      assert.equal(localStorage.getItem(BESTS_KEY), null);
    });
  } finally {
    unregisterPolicy();
    unregister();
  }
});

test('mode lifecycle and eligibility stay behind the driver and capability interfaces', () => {
  for (const path of ['app/story-runner.ts', 'app/climb-session.ts', 'ui/pause.ts', 'ui/run-summary.ts']) {
    const src = readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
    const modeField = String.raw`!?\s*(?:this\.)?(?:sim\.)?(?:coop|auditorShift|friendMode|doubleBooking)\b`;
    assert.doesNotMatch(src, new RegExp(`(?:${modeField}\\s*(?:\\|\\||&&)\\s*){3}${modeField}`), path);
  }
  const simSrc = readFileSync(new URL('../src/sim/sim.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(simSrc, /\b(?:killGaryDoubleBooking|stepDoubleBooking)\b/);
});

test('non-solo modes never qualify as Official Sprint or export Sprint replays', () => {
  const coopSprint = new Sim({
    level: makeTestLevel(),
    seed: 42,
    mode: 'sprint',
    modifiers: { ironGary: true },
    coop: { ruleset: 'shared' },
  });
  assert.equal(coopSprint.modeId, 'coop');
  assert.equal(coopSprint.officialSprint, false);
  coopSprint.debugForceWin();
  assert.equal(coopSprint.exportSprintReplay(1), null);
});

test('a single-Gary mode intercepting onGaryDeath preserves pending triggers and leaves Gary alive', () => {
  const id = 'divine-shield-test';
  const capabilities = modeCapabilities(id);
  let intercepted = 0;
  const unregister = registerGameMode({
    capabilities,
    create: () => ({
      id,
      capabilities,
      onGaryDeath: () => {
        intercepted++;
        return { handled: true };
      },
    }),
  });
  try {
    const sim = new Sim({ level: makeTestLevel(), seed: 42, modeId: id });
    sim.pendingTriggerFires.push({ fireAt: 1000, targetId: 'gate-1' });
    sim.killGary('Test impact.', 'splat');
    assert.equal(intercepted, 1);
    assert.equal(sim.gary.alive, true);
    assert.equal(sim.deaths, 0);
    assert.equal(sim.pendingTriggerFires.length, 1);
  } finally {
    unregister();
  }
});

const testPauseHooks: PauseHooks = {
  onCue() {},
  onChange() {},
  tuning: false,
  onRestart() {},
  onNextLevel() {},
  onTitle() {},
};

test('a registered UI policy owns pause presentation and can render a solo report without records', () => {
  const id = 'gauntlet-ui-test';
  const capabilities = modeCapabilities(id, { allowsSoloRecords: false });
  const pauseHelp = '<p>Gauntlet controls</p>';
  const summaryHtml = '<p>Gauntlet results</p>';
  const unregisterGameMode = registerGameMode({ capabilities, create: () => ({ id, capabilities }) });
  const unregisterPolicy = registerModePolicy({
    id,
    fromLaunch: () => ({ startX: 100 }),
  });
  const unregisterUi = registerModeUiPolicy({
    id,
    pauseCapabilities: () => ({ restartLabel: 'Retry gauntlet', allowMountainPicker: false }),
    pauseMeta: (sim) => ({
      modeLabel: 'Gauntlet <A & B>',
      targetX: sim.level.start.x + 600,
      leadX: sim.level.start.x + 150,
    }),
    renderPauseHelp: () => pauseHelp,
    summaryPresentation: () => ({ renderHtml: () => summaryHtml }),
  });
  try {
    const controller = new MatchController();
    controller.configureFromLaunch({ modeId: id, input: { mode: 'shared-keyboard' } });
    const sim = new Sim({ level: makeTestLevel(), seed: 42, ...controller.toSimOptions() });
    assert.equal(sim.gary.x, 100);
    assert.equal(sim.modeCapabilities.isLocalMp, false);
    withFakeDom(({ document }) => {
      const panel = document.createElement('div') as unknown as HTMLElement;
      const view = buildPauseView(panel, false, testPauseHooks, {
        resume() {},
        restart() {},
        switchOfficial() {},
        openSprintGuide() {},
        openLevels() {},
        openSettings() {},
        toTitle() {},
      });
      renderPauseMenu({
        sim,
        settings: new SettingsStore().value,
        career: new CareerStore(),
        hooks: testPauseHooks,
        isTouch: false,
        ui: {
          menu: panel,
          pauseMeta: view.meta,
          trailReadout: view.trailReadout,
          trailTrack: view.trailTrack,
          stats: view.stats,
          restartBtn: view.restart,
          switchOfficialBtn: view.switchOfficial,
          sprintGuideBtn: view.sprintGuide,
          mountainsBtn: view.mountainsBtn,
          pauseHelp: view.pauseHelp,
        },
      });
      assert.match(view.meta.innerHTML, /Gauntlet &lt;A &amp; B&gt;/);
      assert.doesNotMatch(view.meta.innerHTML, /Gauntlet <A & B>/);
      assert.equal(view.restart.textContent, 'Retry gauntlet');
      assert.equal(view.trailTrack.getAttribute('aria-valuenow'), '25');
      assert.equal(view.pauseHelp.innerHTML, pauseHelp);
      assert.equal(view.mountainsBtn.hidden, true);

      const report = document.createElement('div');
      const summary = new RunSummary(report as unknown as HTMLElement);
      summary.show(sim, true);
      assert.equal(report.innerHTML, summaryHtml);
      assert.equal(localStorage.getItem(BESTS_KEY), null);
      assert.equal(localStorage.getItem(SPRINT_BESTS_KEY), null);
    });
  } finally {
    unregisterUi();
    unregisterPolicy();
    unregisterGameMode();
  }
});

function findDescendant(root: FakeElement, selector: string): FakeElement | undefined {
  if (root.matches(selector)) return root;
  for (const child of root.children) {
    const found = findDescendant(child, selector);
    if (found) return found;
  }
}

test('a registered two-round mode renders its intermission and verdict through Pause', async (t) => {
  const cssHooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.endsWith('.css')) {
        return { url: 'data:text/javascript,export default "";', shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  t.after(() => cssHooks.deregister());
  const { Pause } = await import('../src/ui/pause');
  const id = 'duel-ui-test';
  const capabilities = modeCapabilities(id, { twoRoundMatch: true, isLocalMp: true });
  const unregisterGameMode = registerGameMode({ capabilities, create: () => ({ id, capabilities }) });
  const unregisterPolicy = registerModePolicy({
    id,
    createMatch: () => createMatchRounds<MatchRoundResult, MatchRoundResult>(
      id,
      { round: 1 },
      ({ round }) => ({ seed: round }),
      () => ({ round: 2 }),
      (events, sim) => events.some((event) => event.type === 'win')
        ? { reason: 'goal', result: { round: sim.seed === 1 ? 1 : 2 } }
        : undefined,
    ),
  });
  const unregisterUi = registerModeUiPolicy({
    id,
    pauseCapabilities: () => ({ restartLabel: 'Restart duel' }),
    pauseMeta: () => ({ modeLabel: 'Duel test' }),
    buildMatchSummary: (_sim, { stage, round1, round2 }, input) => ({
      heading: stage === 'intermission' ? 'Duel break' : 'Duel outcome',
      html: `<p>Duel rounds: ${round1.round}${round2 ? ` and ${round2.round}` : ''} (${input?.mode})</p>`,
      intermission: stage === 'intermission',
      nextRoundLabel: 'Continue duel',
      rematchLabel: 'Duel again',
      coopBtnLabel: 'Duel setup',
    }),
  });
  try {
    const controller = new MatchController();
    const input = { mode: 'shared-keyboard' } as const;
    controller.configureFromLaunch({ modeId: id, input });
    const level = makeTestLevel();
    let sim = new Sim({ level, ...controller.toSimOptions() });
    withFakeDom(({ document }) => {
      const container = document.createElement('div');
      let rematches = 0;
      const pause = new Pause(container as unknown as HTMLElement, () => sim, new SettingsStore(), {
        ...testPauseHooks,
        onStartAuditorRound2() {
          assert.equal(controller.advanceToRound2(), true);
          sim = new Sim({ level, ...controller.toSimOptions() });
          pause.resume(true);
        },
        onRestart() { rematches++; },
      }, false);
      pause.setCoopInput(input);
      const heading = findDescendant(container, '.pause-title');
      const report = findDescendant(container, '.run-summary');
      const next = findDescendant(container, '.summary-auditor-next-btn');
      const again = findDescendant(container, '.summary-again');
      const lobby = findDescendant(container, '.summary-coop-btn');
      assert.ok(heading && report && next && again && lobby);

      const finishRound = () => {
        sim.debugForceWin();
        assert.equal(controller.handleSimEvents(sim.drainEvents(), sim, pause), true);
        pause.openSummary();
      };
      finishRound();
      assert.equal(heading.textContent, 'Duel break');
      assert.equal(report.innerHTML, '<p>Duel rounds: 1 (shared-keyboard)</p>');
      assert.equal(next.textContent, 'Continue duel');
      assert.equal(next.hidden, false);
      assert.equal(again.hidden, true);
      assert.equal(lobby.textContent, 'Duel setup');
      assert.equal(lobby.hidden, false);
      assert.equal(document.activeElement, next);
      assert.equal(pause.canRestart, false);

      next.click();
      finishRound();
      assert.equal(heading.textContent, 'Duel outcome');
      assert.equal(report.innerHTML, '<p>Duel rounds: 1 and 2 (shared-keyboard)</p>');
      assert.equal(next.hidden, true);
      assert.equal(again.textContent, 'Duel again');
      assert.equal(again.hidden, false);
      assert.equal(lobby.hidden, false);
      assert.equal(document.activeElement, again);
      assert.equal(pause.canRestart, true);
      again.click();
      assert.equal(rematches, 1);
    });
  } finally {
    unregisterUi();
    unregisterPolicy();
    unregisterGameMode();
  }
});

test('solo non-career and two-round UI policies hide irrelevant CTAs and honor allowRequisition: false', async (t) => {
  const cssHooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.endsWith('.css')) {
        return { url: 'data:text/javascript,export default "";', shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  t.after(() => cssHooks.deregister());
  const [{ Pause }, { Hud }] = await Promise.all([
    import('../src/ui/pause'),
    import('../src/ui/hud'),
  ]);
  const id = 'solo-duel-ui-test';
  const capabilities = modeCapabilities(id, {
    twoRoundMatch: true,
    isLocalMp: false,
    allowsCareerProgression: false,
  });
  const unregisterGameMode = registerGameMode({ capabilities, create: () => ({ id, capabilities }) });
  const unregisterUi = registerModeUiPolicy({
    id,
    pauseCapabilities: () => ({ restartLabel: 'Restart solo duel', allowRequisition: false }),
    pauseMeta: () => ({ modeLabel: 'Solo Duel' }),
    buildMatchSummary: (_sim, { stage }) => ({
      heading: stage === 'intermission' ? 'Halftime' : 'Result',
      html: '<p>Solo duel report</p>',
      intermission: stage === 'intermission',
    }),
  });
  try {
    const sim = new Sim({ levelId: 'tutorial', seed: 42, modeId: id });
    withFakeDom(({ document }) => {
      const container = document.createElement('div');
      const career = new CareerStore();
      career.recordWin({
        levelId: 'tutorial',
        deaths: 0,
        loadout: sim.loadout,
        modifiers: {},
        bestDevotionStreak: 0,
        sprintRecords: {},
        allLevelIds: LEVELS.map((level) => level.id),
        shrinesBuilt: 0,
        synergiesCount: 0,
        clutchSavesCount: 0,
        mode: 'casual',
        officialSprint: false,
      });
      const pause = new Pause(
        container as unknown as HTMLElement,
        () => sim,
        new SettingsStore(),
        testPauseHooks,
        false,
        undefined,
        career,
      );
      const nextMountain = findDescendant(container, '.travel-ticket');
      const coopLobby = findDescendant(container, '.summary-coop-btn');
      assert.ok(nextMountain && coopLobby);

      pause.recordClimb(false);
      assert.equal(nextMountain.hidden, true, 'non-career modes must not show Next Mountain CTA');
      assert.equal(coopLobby.hidden, true, 'non-Local-MP modes must not show 2P Lobby CTA');

      pause.showMatchSummary(sim, { modeId: id, stage: 'intermission', round1: { round: 1 } });
      assert.equal(coopLobby.hidden, true, 'solo two-round intermission must not show 2P Lobby CTA');

      const hudHost = document.createElement('div');
      const hud = new Hud(hudHost as unknown as HTMLElement, () => {});
      const mockRenderer = {
        width: 1280,
        height: 720,
        worldToScreen: () => ({ x: 0, y: 0 }),
        garyHeadScreen: () => ({ x: 0, y: 0 }),
      } as never;
      const mockInput = { activePower: 'gust', drag: null } as never;
      const casualAudacitySim = new Sim({ levelId: 'mt-audacity', startX: 3250, seed: 42 });
      assert.ok(casualAudacitySim.audacity?.deskInRange);
      hud.update(casualAudacitySim, mockRenderer, mockInput);
      const reqBtn = findDescendant(hudHost, '.requisition-pill');
      assert.ok(reqBtn);
      assert.equal(reqBtn.hidden, false, 'casual mode shows HUD requisition button at desk');

      const audacitySim = new Sim({ levelId: 'mt-audacity', startX: 3250, seed: 42, modeId: id });
      assert.ok(audacitySim.audacity?.deskInRange);
      hud.update(audacitySim, mockRenderer, mockInput);
      assert.equal(reqBtn.hidden, true, 'allowRequisition: false must hide the HUD requisition button');
    });
  } finally {
    unregisterUi();
    unregisterGameMode();
  }
});

test('generic pause and summary views leave built-in mode detection to the UI policies', () => {
  const pauseDom = readFileSync(new URL('../src/ui/pause/pause-dom.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(pauseDom, /\bsim\s*(?:\.|\?\.)\s*(?:coop|auditorShift|auditor|friendMode|friend|doubleBooking)\b/);
  for (const file of ['pause.ts', 'run-summary.ts']) {
    const src = readFileSync(new URL(`../src/ui/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\bmodeId\s*===\s*['"]doubleBooking['"]/, file);
  }
});

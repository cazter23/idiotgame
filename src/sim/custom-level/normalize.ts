// CustomLevelDoc and item sanitization/normalization.
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

import type { BiomeRanges, CustomRulesDef, MidgroundDef, Pt } from '../level';
import { resolveAllowedLoadout } from '../powers';
import {
  CUSTOM_BACKDROPS,
  CUSTOM_CAMPS,
  CUSTOM_FOLIAGE_STYLES,
  CUSTOM_MUSIC_TRACKS,
  CUSTOM_SKY_FX,
  CUSTOM_SUMMIT_CROWNS,
  CUSTOM_SUMMIT_SPECTACLES,
  CUSTOM_TERRAIN_STYLES,
  CUSTOM_WEATHERS,
  sanitizeCustomColors,
  type CustomLookDef,
  type LevelVisualTheme,
} from '../custom-theme-contract';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LEVEL_V2,
  CUSTOM_LEVEL_VERSION,
  CUSTOM_LIMITS,
  LEFT_RUNOFF_PX,
  MAX_SURFACE_Y,
  MIN_SURFACE_Y,
  RIGHT_TOTAL_RUNOFF_PX,
  clamp,
  clampNonZeroAbs,
  isValidPropKind,
  isValidTheme,
  slugifyId,
  type CustomItem,
  type CustomLevelDoc,
  type CustomPropKind,
  type CustomRemixSource,
  type CustomStoryDef,
} from './schema';
import { hasV2Features } from '../custom-registry';
import { cloneCustomLevel } from './terrain';

function sanitizeLureText(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, CUSTOM_LIMITS.maxLureTextLength);
  return trimmed ? trimmed : undefined;
}

function sanitizeLook(raw: CustomLookDef | undefined): CustomLookDef | undefined {
  if (!raw) return undefined;
  const out: CustomLookDef = {};
  if (raw.sky !== undefined && isValidTheme(raw.sky)) out.sky = raw.sky;
  if (raw.fixedTimeOfDay !== undefined && Number.isFinite(raw.fixedTimeOfDay)) {
    out.fixedTimeOfDay = Number(clamp(raw.fixedTimeOfDay, 0, 1).toFixed(3));
  }
  if (raw.palette !== undefined && isValidTheme(raw.palette)) out.palette = raw.palette;
  if (raw.weather !== undefined && (CUSTOM_WEATHERS as readonly string[]).includes(raw.weather)) out.weather = raw.weather;
  if (raw.snowy !== undefined) out.snowy = Boolean(raw.snowy);
  if (raw.backdrop !== undefined && (CUSTOM_BACKDROPS as readonly string[]).includes(raw.backdrop)) out.backdrop = raw.backdrop;
  if (raw.waterfallKind === 'water' || raw.waterfallKind === 'lava') out.waterfallKind = raw.waterfallKind;
  if (raw.camp !== undefined && (CUSTOM_CAMPS as readonly string[]).includes(raw.camp)) out.camp = raw.camp;
  if (raw.summitCrown !== undefined && (CUSTOM_SUMMIT_CROWNS as readonly string[]).includes(raw.summitCrown)) {
    out.summitCrown = raw.summitCrown;
  }
  if (raw.summitSpectacle !== undefined && (CUSTOM_SUMMIT_SPECTACLES as readonly string[]).includes(raw.summitSpectacle)) {
    out.summitSpectacle = raw.summitSpectacle;
  }
  const cleanColors = sanitizeCustomColors(raw.colors);
  if (cleanColors) out.colors = cleanColors;
  if (raw.terrainStyle !== undefined && (CUSTOM_TERRAIN_STYLES as readonly string[]).includes(raw.terrainStyle) && raw.terrainStyle !== 'auto') {
    out.terrainStyle = raw.terrainStyle;
  }
  if (raw.skyFx !== undefined && (CUSTOM_SKY_FX as readonly string[]).includes(raw.skyFx) && raw.skyFx !== 'auto') {
    out.skyFx = raw.skyFx;
  }
  if (raw.fogDensity !== undefined && Number.isFinite(raw.fogDensity)) {
    const fd = Number(clamp(raw.fogDensity, 0, 1.5).toFixed(2));
    if (fd !== 1) out.fogDensity = fd;
  }
  if (raw.foliageStyle !== undefined && (CUSTOM_FOLIAGE_STYLES as readonly string[]).includes(raw.foliageStyle) && raw.foliageStyle !== 'auto') {
    out.foliageStyle = raw.foliageStyle;
  }
  if (raw.foliageDensity !== undefined && Number.isFinite(raw.foliageDensity)) {
    const dens = Number(clamp(raw.foliageDensity, 0, 1.5).toFixed(2));
    if (dens !== 1) out.foliageDensity = dens;
  }
  if (raw.music !== undefined && (CUSTOM_MUSIC_TRACKS as readonly string[]).includes(raw.music)) {
    out.music = raw.music;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeBiomes(raw: BiomeRanges | undefined, summitX: number): BiomeRanges | undefined {
  if (!raw) return undefined;
  const alpineX = Math.round(clamp(Number.isFinite(raw.alpineX) ? raw.alpineX : summitX * 0.35, 100, summitX - 200));
  const ridgeX = Math.round(clamp(Number.isFinite(raw.ridgeX) ? raw.ridgeX : summitX * 0.7, alpineX + 100, summitX - 60));
  const out: BiomeRanges = { alpineX, ridgeX };
  if (raw.blend !== undefined && Number.isFinite(raw.blend)) {
    out.blend = Math.round(clamp(raw.blend, 60, 600));
  }
  return out;
}

function sanitizeMidground(raw: MidgroundDef | undefined, summitX: number): MidgroundDef | undefined {
  if (!raw) return undefined;
  const out: MidgroundDef = {};
  if (raw.waterfallX !== undefined && Number.isFinite(raw.waterfallX)) {
    out.waterfallX = Math.round(clamp(raw.waterfallX, 0, summitX));
  }
  if (raw.waterfallStyle === 'meadow' || raw.waterfallStyle === 'cliff') out.waterfallStyle = raw.waterfallStyle;
  if (raw.towerX !== undefined && Number.isFinite(raw.towerX)) {
    out.towerX = Math.round(clamp(raw.towerX, 0, summitX));
  }
  if (raw.cabinX !== undefined && Number.isFinite(raw.cabinX)) {
    out.cabinX = Math.round(clamp(raw.cabinX, 0, summitX));
  }
  if (raw.cableCar && Number.isFinite(raw.cableCar.x1) && Number.isFinite(raw.cableCar.x2)) {
    const x1 = Math.round(clamp(Math.min(raw.cableCar.x1, raw.cableCar.x2), 0, summitX));
    const x2 = Math.round(clamp(Math.max(raw.cableCar.x1, raw.cableCar.x2), x1 + 120, summitX + 200));
    out.cableCar = { x1, x2 };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRules(raw: CustomRulesDef | undefined): CustomRulesDef | undefined {
  if (!raw) return undefined;
  const out: CustomRulesDef = {};
  if (raw.gravityScale !== undefined && Number.isFinite(raw.gravityScale)) {
    out.gravityScale = Number(clamp(raw.gravityScale, CUSTOM_ITEM_BOUNDS.rulesGravityScale.min, CUSTOM_ITEM_BOUNDS.rulesGravityScale.max).toFixed(2));
  }
  if (raw.walkSpeedScale !== undefined && Number.isFinite(raw.walkSpeedScale)) {
    out.walkSpeedScale = Number(clamp(raw.walkSpeedScale, CUSTOM_ITEM_BOUNDS.rulesWalkSpeedScale.min, CUSTOM_ITEM_BOUNDS.rulesWalkSpeedScale.max).toFixed(2));
  }
  if (raw.faithMaxScale !== undefined && Number.isFinite(raw.faithMaxScale)) {
    out.faithMaxScale = Number(clamp(raw.faithMaxScale, CUSTOM_ITEM_BOUNDS.rulesFaithMaxScale.min, CUSTOM_ITEM_BOUNDS.rulesFaithMaxScale.max).toFixed(2));
  }
  if (raw.faithRegenScale !== undefined && Number.isFinite(raw.faithRegenScale)) {
    out.faithRegenScale = Number(clamp(raw.faithRegenScale, CUSTOM_ITEM_BOUNDS.rulesFaithRegenScale.min, CUSTOM_ITEM_BOUNDS.rulesFaithRegenScale.max).toFixed(2));
  }
  if (raw.windBias !== undefined && Number.isFinite(raw.windBias)) {
    out.windBias = Number(clamp(raw.windBias, CUSTOM_ITEM_BOUNDS.rulesWindBias.min, CUSTOM_ITEM_BOUNDS.rulesWindBias.max).toFixed(2));
  }
  if (raw.ironGary !== undefined) out.ironGary = Boolean(raw.ironGary);
  if (Array.isArray(raw.allowedPowers) && raw.allowedPowers.length > 0) {
    out.allowedPowers = [...new Set(raw.allowedPowers)];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRemixSource(raw: CustomRemixSource | undefined): CustomRemixSource | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: CustomRemixSource = {};
  if (typeof raw.title === 'string') {
    const title = raw.title.trim().slice(0, CUSTOM_LIMITS.maxNameLength);
    if (title) out.title = title;
  }
  if (typeof raw.author === 'string') {
    const author = raw.author.trim().slice(0, CUSTOM_LIMITS.maxAuthorLength);
    if (author) out.author = author;
  }
  if (typeof raw.shortCode === 'string') {
    const shortCode = raw.shortCode.trim().slice(0, 24);
    if (shortCode) out.shortCode = shortCode;
  }
  if (typeof raw.courseId === 'string') {
    const courseId = raw.courseId.trim().slice(0, 64);
    if (courseId) out.courseId = courseId;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeStory(raw: CustomStoryDef | undefined): CustomStoryDef | undefined {
  if (!raw) return undefined;
  const out: CustomStoryDef = {};
  if (typeof raw.brief === 'string') {
    const b = raw.brief.trim().slice(0, CUSTOM_LIMITS.maxBriefLength);
    if (b) out.brief = b;
  }
  if (typeof raw.epilogue === 'string') {
    const e = raw.epilogue.trim().slice(0, CUSTOM_LIMITS.maxEpilogueLength);
    if (e) out.epilogue = e;
  }
  if (typeof raw.garyQuote === 'string') {
    const q = raw.garyQuote.trim().slice(0, CUSTOM_LIMITS.maxQuoteLength);
    if (q) out.garyQuote = q;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Sort surface nodes by x, clamp bounds, resolve loadout against allowedPowers, and return a clean copy. */
export function normalizeCustomLevel(doc: CustomLevelDoc): CustomLevelDoc {
  const copy = cloneCustomLevel(doc);
  const summitX = Math.round(
    clamp(Number.isFinite(copy.summitX) ? copy.summitX : 3400, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength),
  );
  const name = (typeof copy.name === 'string' ? copy.name : '').trim().slice(0, CUSTOM_LIMITS.maxNameLength) || 'Untitled Peak';
  const id = (typeof copy.id === 'string' ? copy.id.trim() : '') || slugifyId(name);
  const theme: LevelVisualTheme = isValidTheme(copy.theme) ? copy.theme : 'sunny';
  const rules = sanitizeRules(copy.rules);
  const loadout = [...resolveAllowedLoadout(copy.loadout, rules?.allowedPowers)];

  const rawSurface = copy.surface
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({
      x: Math.round(clamp(p.x, -LEFT_RUNOFF_PX, summitX + RIGHT_TOTAL_RUNOFF_PX)),
      y: Math.round(clamp(p.y, MIN_SURFACE_Y, MAX_SURFACE_Y)),
    }))
    .sort((a, b) => a.x - b.x);

  const surface: Pt[] = [];
  for (const pt of rawSurface) {
    if (surface.length >= CUSTOM_LIMITS.maxNodes) break;
    if (surface.length > 0 && pt.x === surface[surface.length - 1].x) {
      surface[surface.length - 1] = pt;
    } else {
      surface.push(pt);
    }
  }

  const items = copy.items.slice(0, CUSTOM_LIMITS.maxItems).map((raw, idx) => {
    const clean = sanitizeItem(raw, idx, summitX);
    const locked = (raw as { locked?: unknown }).locked;
    if (locked === true) (clean as { locked?: boolean }).locked = true;
    return clean;
  });

  const out: CustomLevelDoc = {
    version: CUSTOM_LEVEL_VERSION,
    id,
    name,
    theme,
    loadout,
    surface,
    summitX,
    items,
  };

  if (typeof copy.author === 'string') {
    const trimmed = copy.author.trim().slice(0, CUSTOM_LIMITS.maxAuthorLength);
    if (trimmed) out.author = trimmed;
  }
  const remixOf = sanitizeRemixSource(copy.remixOf);
  if (remixOf) out.remixOf = remixOf;
  const look = sanitizeLook(copy.look);
  if (look) out.look = look;
  const biomes = sanitizeBiomes(copy.biomes, summitX);
  if (biomes) out.biomes = biomes;
  const midground = sanitizeMidground(copy.midground, summitX);
  if (midground) out.midground = midground;
  if (rules) out.rules = rules;
  const story = sanitizeStory(copy.story);
  if (story) out.story = story;
  if (copy.lockedLoadout !== undefined) out.lockedLoadout = Boolean(copy.lockedLoadout);
  if (copy.verified !== undefined) out.verified = Boolean(copy.verified);
  if (typeof copy.clearTimeMs === 'number' && Number.isFinite(copy.clearTimeMs) && copy.clearTimeMs > 0) {
    out.clearTimeMs = Math.round(copy.clearTimeMs);
  }
  if (typeof copy.seed === 'number' && Number.isFinite(copy.seed)) {
    out.seed = Math.max(1, Math.floor(Math.abs(copy.seed)));
  }

  out.version = hasV2Features(out) ? CUSTOM_LEVEL_V2 : CUSTOM_LEVEL_VERSION;
  return out;
}

function sanitizeGroundYOffset(raw: number | undefined): number | undefined {
  if (raw === undefined || !Number.isFinite(raw)) return undefined;
  const B = CUSTOM_ITEM_BOUNDS.groundItemYOffset;
  const rounded = Math.round(clamp(raw, B.min, B.max));
  return rounded === 0 ? undefined : rounded;
}

function sanitizeItem(item: CustomItem, index: number, summitX: number): CustomItem {
  const id = (typeof item.id === 'string' && item.id.trim()) || `item-${index + 1}`;
  const x = Math.round(clamp(Number.isFinite(item.x) ? item.x : 0, 0, summitX));
  const B = CUSTOM_ITEM_BOUNDS;
  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand': {
      const out: Extract<CustomItem, { kind: 'pond' | 'chasm' | 'lavaPit' | 'quicksand' }> = {
        id,
        kind: item.kind,
        x,
        width: Math.round(clamp(Number.isFinite(item.width) ? item.width : B.cutoutWidth.default, B.cutoutWidth.min, B.cutoutWidth.max)),
        depth: Math.round(clamp(Number.isFinite(item.depth) ? item.depth : B.cutoutDepth.default, B.cutoutDepth.min, B.cutoutDepth.max)),
      };
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'bear':
    case 'goat': {
      const out: Extract<CustomItem, { kind: 'bear' | 'goat' }> = { id, kind: item.kind, x };
      if (item.patrolHalfWidth !== undefined && Number.isFinite(item.patrolHalfWidth)) {
        out.patrolHalfWidth = Math.round(clamp(item.patrolHalfWidth, B.patrolHalfWidth.min, B.patrolHalfWidth.max));
      }
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'beehive': {
      const out: Extract<CustomItem, { kind: 'beehive' }> = { id, kind: 'beehive', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.beehiveHeight.min, B.beehiveHeight.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'chomper': {
      const out: Extract<CustomItem, { kind: 'chomper' }> = { id, kind: 'chomper', x };
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'fallingTree': {
      const out: Extract<CustomItem, { kind: 'fallingTree' }> = { id, kind: 'fallingTree', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.fallingTreeHeight.min, B.fallingTreeHeight.max));
      }
      if (item.leanDir === 1 || item.leanDir === -1) out.leanDir = item.leanDir;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'geyser': {
      const out: Extract<CustomItem, { kind: 'geyser' }> = { id, kind: 'geyser', x };
      if (item.gentle !== undefined) out.gentle = Boolean(item.gentle);
      if (item.angleDeg !== undefined && Number.isFinite(item.angleDeg)) {
        out.angleDeg = Math.round(clamp(item.angleDeg, B.geyserAngleDeg.min, B.geyserAngleDeg.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.geyserPeriodMs.min, B.geyserPeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'blowhole': {
      const out: Extract<CustomItem, { kind: 'blowhole' }> = { id, kind: 'blowhole', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.blowholeHeight.min, B.blowholeHeight.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.blowholePeriodMs.min, B.blowholePeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      return out;
    }
    case 'boulderZone':
    case 'snowballZone': {
      const out: Extract<CustomItem, { kind: 'boulderZone' | 'snowballZone' }> = { id, kind: item.kind, x };
      if (item.triggerWidth !== undefined && Number.isFinite(item.triggerWidth)) {
        out.triggerWidth = Math.round(clamp(item.triggerWidth, B.boulderTriggerWidth.min, B.boulderTriggerWidth.max));
      }
      if (item.spawnOffsetX !== undefined && Number.isFinite(item.spawnOffsetX)) {
        out.spawnOffsetX = Math.round(
          clampNonZeroAbs(
            item.spawnOffsetX,
            B.boulderSpawnOffsetX.min,
            B.boulderSpawnOffsetX.max,
            B.boulderSpawnOffsetX.minAbs,
          ),
        );
      }
      if (item.spawnOffsetY !== undefined && Number.isFinite(item.spawnOffsetY)) {
        out.spawnOffsetY = Math.round(clamp(item.spawnOffsetY, B.boulderSpawnOffsetY.min, B.boulderSpawnOffsetY.max));
      }
      if (item.minGapMs !== undefined && Number.isFinite(item.minGapMs)) {
        out.minGapMs = Math.round(clamp(item.minGapMs, B.boulderMinGapMs.min, B.boulderMinGapMs.max));
      }
      if (item.maxSpawns !== undefined && Number.isFinite(item.maxSpawns)) {
        out.maxSpawns = Math.round(clamp(item.maxSpawns, B.maxSpawns.min, B.maxSpawns.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'lavaVent': {
      const out: Extract<CustomItem, { kind: 'lavaVent' }> = { id, kind: 'lavaVent', x };
      if (item.triggerWidth !== undefined && Number.isFinite(item.triggerWidth)) {
        out.triggerWidth = Math.round(clamp(item.triggerWidth, B.lavaVentTriggerWidth.min, B.lavaVentTriggerWidth.max));
      }
      if (item.triggerOffsetX !== undefined && Number.isFinite(item.triggerOffsetX)) {
        out.triggerOffsetX = Math.round(
          clamp(item.triggerOffsetX, B.lavaVentTriggerOffsetX.min, B.lavaVentTriggerOffsetX.max),
        );
      }
      if (item.targetOffsetX !== undefined && Number.isFinite(item.targetOffsetX)) {
        out.targetOffsetX = Math.round(
          clamp(item.targetOffsetX, B.lavaVentTargetOffsetX.min, B.lavaVentTargetOffsetX.max),
        );
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.lavaVentPeriodMs.min, B.lavaVentPeriodMs.max));
      }
      if (item.maxSpawns !== undefined && Number.isFinite(item.maxSpawns)) {
        out.maxSpawns = Math.round(clamp(item.maxSpawns, B.maxSpawns.min, B.maxSpawns.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'crumbleBridge': {
      const out: Extract<CustomItem, { kind: 'crumbleBridge' }> = {
        id,
        kind: 'crumbleBridge',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.crumbleBridgeWidth.default, B.crumbleBridgeWidth.min, B.crumbleBridgeWidth.max),
        ),
      };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.crumbleBridgeYOffset.min, B.crumbleBridgeYOffset.max));
      }
      if (item.style === 'basalt' || item.style === 'alpine') out.style = item.style;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'platform': {
      const out: Extract<CustomItem, { kind: 'platform' }> = {
        id,
        kind: 'platform',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.platformWidth.default, B.platformWidth.min, B.platformWidth.max),
        ),
        yOffset: Math.round(
          clamp(Number.isFinite(item.yOffset) ? item.yOffset : B.platformYOffset.default, B.platformYOffset.min, B.platformYOffset.max),
        ),
      };
      if (item.solid !== undefined) out.solid = Boolean(item.solid);
      if (item.style !== undefined) out.style = item.style;
      return out;
    }
    case 'movingPlatform': {
      const out: Extract<CustomItem, { kind: 'movingPlatform' }> = {
        id,
        kind: 'movingPlatform',
        x,
        yOffset: Math.round(
          clamp(
            Number.isFinite(item.yOffset) ? item.yOffset : B.movingPlatformYOffset.default,
            B.movingPlatformYOffset.min,
            B.movingPlatformYOffset.max,
          ),
        ),
        dx: Math.round(
          clamp(Number.isFinite(item.dx) ? item.dx : B.movingPlatformDx.default, B.movingPlatformDx.min, B.movingPlatformDx.max),
        ),
        dy: Math.round(
          clamp(Number.isFinite(item.dy) ? item.dy : B.movingPlatformDy.default, B.movingPlatformDy.min, B.movingPlatformDy.max),
        ),
        width: Math.round(
          clamp(
            Number.isFinite(item.width) ? item.width : B.movingPlatformWidth.default,
            B.movingPlatformWidth.min,
            B.movingPlatformWidth.max,
          ),
        ),
      };
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.movingPlatformPeriodMs.min, B.movingPlatformPeriodMs.max));
      }
      if (item.trigger === 'cycle' || item.trigger === 'weight') out.trigger = item.trigger;
      if (item.style !== undefined) out.style = item.style;
      return out;
    }
    case 'rotatingSlab': {
      const out: Extract<CustomItem, { kind: 'rotatingSlab' }> = {
        id,
        kind: 'rotatingSlab',
        x,
        yOffset: Math.round(
          clamp(
            Number.isFinite(item.yOffset) ? item.yOffset : B.rotatingSlabYOffset.default,
            B.rotatingSlabYOffset.min,
            B.rotatingSlabYOffset.max,
          ),
        ),
        length: Math.round(
          clamp(
            Number.isFinite(item.length) ? item.length : B.rotatingSlabLength.default,
            B.rotatingSlabLength.min,
            B.rotatingSlabLength.max,
          ),
        ),
      };
      if (item.mode === 'seesaw' || item.mode === 'continuous') out.mode = item.mode;
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.rotatingSlabPeriodMs.min, B.rotatingSlabPeriodMs.max));
      }
      if (item.dir === 1 || item.dir === -1) out.dir = item.dir;
      return out;
    }
    case 'updraft': {
      const out: Extract<CustomItem, { kind: 'updraft' }> = { id, kind: 'updraft', x };
      if (item.width !== undefined && Number.isFinite(item.width)) {
        out.width = Math.round(clamp(item.width, B.updraftWidth.min, B.updraftWidth.max));
      }
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.updraftHeight.min, B.updraftHeight.max));
      }
      if (item.lift !== undefined && Number.isFinite(item.lift)) {
        out.lift = Number(clamp(item.lift, B.updraftLift.min, B.updraftLift.max).toFixed(2));
      }
      return out;
    }
    case 'mushroom': {
      const out: Extract<CustomItem, { kind: 'mushroom' }> = { id, kind: 'mushroom', x };
      if (item.radius !== undefined && Number.isFinite(item.radius)) {
        out.radius = Math.round(clamp(item.radius, B.mushroomRadius.min, B.mushroomRadius.max));
      }
      if (item.bounceVy !== undefined && Number.isFinite(item.bounceVy)) {
        out.bounceVy = Number(clamp(item.bounceVy, B.mushroomBounceVy.min, B.mushroomBounceVy.max).toFixed(2));
      }
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'storm': {
      const out: Extract<CustomItem, { kind: 'storm' }> = { id, kind: 'storm', x };
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'iceZone':
      return {
        id,
        kind: 'iceZone',
        x,
        width: Math.round(clamp(Number.isFinite(item.width) ? item.width : B.iceZoneWidth.default, B.iceZoneWidth.min, B.iceZoneWidth.max)),
      };
    case 'powderZone':
      return {
        id,
        kind: 'powderZone',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.powderZoneWidth.default, B.powderZoneWidth.min, B.powderZoneWidth.max),
        ),
      };
    case 'screeZone':
      return {
        id,
        kind: 'screeZone',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.screeZoneWidth.default, B.screeZoneWidth.min, B.screeZoneWidth.max),
        ),
      };
    case 'windZone': {
      const out: Extract<CustomItem, { kind: 'windZone' }> = {
        id,
        kind: 'windZone',
        x,
        width: Math.round(clamp(Number.isFinite(item.width) ? item.width : B.windZoneWidth.default, B.windZoneWidth.min, B.windZoneWidth.max)),
      };
      if (item.dir === 1 || item.dir === -1) out.dir = item.dir;
      return out;
    }
    case 'sign': {
      const out: Extract<CustomItem, { kind: 'sign' }> = {
        id,
        kind: 'sign',
        x,
        text: (typeof item.text === 'string' ? item.text : '').trim().slice(0, 28),
      };
      if (typeof item.subtitle === 'string') {
        const sub = item.subtitle.trim().slice(0, 28);
        if (sub) out.subtitle = sub;
      }
      return out;
    }
    case 'split':
      return {
        id,
        kind: 'split',
        x,
        label: (typeof item.label === 'string' ? item.label : '').trim().slice(0, 28),
      };
    case 'dustDevil': {
      const out: Extract<CustomItem, { kind: 'dustDevil' }> = { id, kind: 'dustDevil', x };
      if (item.patrolHalfWidth !== undefined && Number.isFinite(item.patrolHalfWidth)) {
        out.patrolHalfWidth = Math.round(clamp(item.patrolHalfWidth, B.patrolHalfWidth.min, B.patrolHalfWidth.max));
      }
      if (item.speed !== undefined && Number.isFinite(item.speed)) {
        out.speed = Number(clamp(item.speed, B.dustDevilSpeed.min, B.dustDevilSpeed.max).toFixed(2));
      }
      if (item.radius !== undefined && Number.isFinite(item.radius)) {
        out.radius = Math.round(clamp(item.radius, B.dustDevilRadius.min, B.dustDevilRadius.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'sunPendulum': {
      const out: Extract<CustomItem, { kind: 'sunPendulum' }> = { id, kind: 'sunPendulum', x };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.sunPendulumYOffset.min, B.sunPendulumYOffset.max));
      }
      if (item.armLength !== undefined && Number.isFinite(item.armLength)) {
        out.armLength = Math.round(clamp(item.armLength, B.sunPendulumArmLength.min, B.sunPendulumArmLength.max));
      }
      if (item.bobRadius !== undefined && Number.isFinite(item.bobRadius)) {
        out.bobRadius = Math.round(clamp(item.bobRadius, B.sunPendulumBobRadius.min, B.sunPendulumBobRadius.max));
      }
      if (item.maxAngle !== undefined && Number.isFinite(item.maxAngle)) {
        out.maxAngle = Number(clamp(item.maxAngle, B.sunPendulumMaxAngle.min, B.sunPendulumMaxAngle.max).toFixed(2));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.sunPendulumPeriodMs.min, B.sunPendulumPeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'solarPrism': {
      const out: Extract<CustomItem, { kind: 'solarPrism' }> = { id, kind: 'solarPrism', x };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.solarPrismYOffset.min, B.solarPrismYOffset.max));
      }
      if (item.minAngle !== undefined && Number.isFinite(item.minAngle)) {
        out.minAngle = Number(clamp(item.minAngle, B.solarPrismAngle.min, B.solarPrismAngle.max).toFixed(2));
      }
      if (item.maxAngle !== undefined && Number.isFinite(item.maxAngle)) {
        out.maxAngle = Number(clamp(item.maxAngle, B.solarPrismAngle.min, B.solarPrismAngle.max).toFixed(2));
      }
      if (item.range !== undefined && Number.isFinite(item.range)) {
        out.range = Math.round(clamp(item.range, B.solarPrismRange.min, B.solarPrismRange.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.solarPrismPeriodMs.min, B.solarPrismPeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'avalanche': {
      const out: Extract<CustomItem, { kind: 'avalanche' }> = { id, kind: 'avalanche', x };
      if (item.triggerOffsetX !== undefined && Number.isFinite(item.triggerOffsetX)) {
        out.triggerOffsetX = Math.round(
          clamp(item.triggerOffsetX, B.avalancheTriggerOffsetX.min, B.avalancheTriggerOffsetX.max),
        );
      }
      if (item.runoutOffsetX !== undefined && Number.isFinite(item.runoutOffsetX)) {
        out.runoutOffsetX = Math.round(
          clamp(item.runoutOffsetX, B.avalancheRunoutOffsetX.min, B.avalancheRunoutOffsetX.max),
        );
      }
      if (item.speed !== undefined && Number.isFinite(item.speed)) {
        out.speed = Number(clamp(item.speed, B.avalancheSpeed.min, B.avalancheSpeed.max).toFixed(2));
      }
      if (item.massCount !== undefined && Number.isFinite(item.massCount)) {
        out.massCount = Math.round(clamp(item.massCount, B.avalancheMassCount.min, B.avalancheMassCount.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'cornice': {
      const out: Extract<CustomItem, { kind: 'cornice' }> = {
        id,
        kind: 'cornice',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.corniceWidth.default, B.corniceWidth.min, B.corniceWidth.max),
        ),
      };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.corniceYOffset.min, B.corniceYOffset.max));
      }
      if (item.anchorSide === 'left' || item.anchorSide === 'right') out.anchorSide = item.anchorSide;
      if (item.crackMs !== undefined && Number.isFinite(item.crackMs)) {
        out.crackMs = Math.round(clamp(item.crackMs, B.corniceCrackMs.min, B.corniceCrackMs.max));
      }
      if (item.rebuildMs !== undefined && Number.isFinite(item.rebuildMs)) {
        out.rebuildMs = Math.round(clamp(item.rebuildMs, B.corniceRebuildMs.min, B.corniceRebuildMs.max));
      }
      return out;
    }
    case 'snowballPatch': {
      const out: Extract<CustomItem, { kind: 'snowballPatch' }> = { id, kind: 'snowballPatch', x };
      if (item.runoutOffsetX !== undefined && Number.isFinite(item.runoutOffsetX)) {
        out.runoutOffsetX = Math.round(
          clamp(item.runoutOffsetX, B.snowballPatchRunoutOffsetX.min, B.snowballPatchRunoutOffsetX.max),
        );
      }
      if (item.growthPerPx !== undefined && Number.isFinite(item.growthPerPx)) {
        out.growthPerPx = Number(
          clamp(item.growthPerPx, B.snowballPatchGrowthPerPx.min, B.snowballPatchGrowthPerPx.max).toFixed(3),
        );
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'starlightDome': {
      const out: Extract<CustomItem, { kind: 'starlightDome' }> = { id, kind: 'starlightDome', x };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.starlightDomeYOffset.min, B.starlightDomeYOffset.max));
      }
      if (item.radius !== undefined && Number.isFinite(item.radius)) {
        out.radius = Math.round(clamp(item.radius, B.starlightDomeRadius.min, B.starlightDomeRadius.max));
      }
      if (item.gravityScale !== undefined && Number.isFinite(item.gravityScale)) {
        out.gravityScale = Number(
          clamp(item.gravityScale, B.starlightDomeGravityScale.min, B.starlightDomeGravityScale.max).toFixed(2),
        );
      }
      if (item.driftVx !== undefined && Number.isFinite(item.driftVx)) {
        out.driftVx = Number(clamp(item.driftVx, B.starlightDomeDrift.min, B.starlightDomeDrift.max).toFixed(3));
      }
      if (item.driftVy !== undefined && Number.isFinite(item.driftVy)) {
        out.driftVy = Number(clamp(item.driftVy, B.starlightDomeDrift.min, B.starlightDomeDrift.max).toFixed(3));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'sunFlare': {
      const out: Extract<CustomItem, { kind: 'sunFlare' }> = { id, kind: 'sunFlare', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.sunFlareHeight.min, B.sunFlareHeight.max));
      }
      if (item.halfWidth !== undefined && Number.isFinite(item.halfWidth)) {
        out.halfWidth = Math.round(clamp(item.halfWidth, B.sunFlareHalfWidth.min, B.sunFlareHalfWidth.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.sunFlarePeriodMs.min, B.sunFlarePeriodMs.max));
      }
      if (item.telegraphMs !== undefined && Number.isFinite(item.telegraphMs)) {
        out.telegraphMs = Math.round(clamp(item.telegraphMs, B.sunFlareTelegraphMs.min, B.sunFlareTelegraphMs.max));
      }
      if (item.activeMs !== undefined && Number.isFinite(item.activeMs)) {
        out.activeMs = Math.round(clamp(item.activeMs, B.sunFlareActiveMs.min, B.sunFlareActiveMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'rubberStamp': {
      const out: Extract<CustomItem, { kind: 'rubberStamp' }> = { id, kind: 'rubberStamp', x };
      if (item.width !== undefined && Number.isFinite(item.width)) {
        out.width = Math.round(clamp(item.width, B.rubberStampWidth.min, B.rubberStampWidth.max));
      }
      if (item.hoverHeight !== undefined && Number.isFinite(item.hoverHeight)) {
        out.hoverHeight = Math.round(clamp(item.hoverHeight, B.rubberStampHoverHeight.min, B.rubberStampHoverHeight.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.rubberStampPeriodMs.min, B.rubberStampPeriodMs.max));
      }
      if (item.telegraphMs !== undefined && Number.isFinite(item.telegraphMs)) {
        out.telegraphMs = Math.round(clamp(item.telegraphMs, B.rubberStampTelegraphMs.min, B.rubberStampTelegraphMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      if (typeof item.label === 'string') {
        const lbl = item.label.trim().slice(0, 16);
        if (lbl) out.label = lbl;
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'soulTube': {
      const out: Extract<CustomItem, { kind: 'soulTube' }> = { id, kind: 'soulTube', x };
      if (item.rejectOffsetX !== undefined && Number.isFinite(item.rejectOffsetX)) {
        out.rejectOffsetX = Math.round(clamp(item.rejectOffsetX, B.soulTubeRejectOffset.minX, B.soulTubeRejectOffset.maxX));
      }
      if (item.rejectOffsetY !== undefined && Number.isFinite(item.rejectOffsetY)) {
        out.rejectOffsetY = Math.round(clamp(item.rejectOffsetY, B.soulTubeRejectOffset.minY, B.soulTubeRejectOffset.maxY));
      }
      if (item.expressOffsetX !== undefined && Number.isFinite(item.expressOffsetX)) {
        out.expressOffsetX = Math.round(clamp(item.expressOffsetX, B.soulTubeExpressOffset.minX, B.soulTubeExpressOffset.maxX));
      }
      if (item.expressOffsetY !== undefined && Number.isFinite(item.expressOffsetY)) {
        out.expressOffsetY = Math.round(clamp(item.expressOffsetY, B.soulTubeExpressOffset.minY, B.soulTubeExpressOffset.maxY));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'hallMonitor': {
      const out: Extract<CustomItem, { kind: 'hallMonitor' }> = { id, kind: 'hallMonitor', x };
      if (item.patrolHalfWidth !== undefined && Number.isFinite(item.patrolHalfWidth)) {
        out.patrolHalfWidth = Math.round(clamp(item.patrolHalfWidth, B.patrolHalfWidth.min, B.patrolHalfWidth.max));
      }
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.hallMonitorYOffset.min, B.hallMonitorYOffset.max));
      }
      if (item.speed !== undefined && Number.isFinite(item.speed)) {
        out.speed = Number(clamp(item.speed, B.hallMonitorSpeed.min, B.hallMonitorSpeed.max).toFixed(2));
      }
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'prop': {
      const propKind: CustomPropKind = isValidPropKind(item.propKind) ? item.propKind : 'cairn';
      const out: Extract<CustomItem, { kind: 'prop' }> = { id, kind: 'prop', x, propKind };
      if (item.tone !== undefined && Number.isFinite(item.tone)) out.tone = Math.round(clamp(item.tone, 0, 0xffffff));
      if (item.color !== undefined && Number.isFinite(item.color)) out.color = Math.round(clamp(item.color, 0, 0xffffff));
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      if (item.beanie !== undefined) out.beanie = Boolean(item.beanie);
      if (item.gag !== undefined) out.gag = item.gag;
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'checkpoint': {
      const out: Extract<CustomItem, { kind: 'checkpoint' }> = { id, kind: 'checkpoint', x };
      if (typeof item.label === 'string') {
        const lbl = item.label.trim().slice(0, 28);
        if (lbl) out.label = lbl;
      }
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'triggerPad': {
      const out: Extract<CustomItem, { kind: 'triggerPad' }> = { id, kind: 'triggerPad', x };
      if (item.width !== undefined && Number.isFinite(item.width)) {
        out.width = Math.round(clamp(item.width, B.triggerPadWidth.min, B.triggerPadWidth.max));
      }
      if (typeof item.targetId === 'string' && item.targetId.trim()) {
        out.targetId = item.targetId.trim().slice(0, 64);
      }
      if (Array.isArray(item.targetIds)) {
        const unique: string[] = [];
        const seen = new Set<string>();
        for (const raw of item.targetIds) {
          if (typeof raw !== 'string') continue;
          const clean = raw.trim().slice(0, 64);
          if (!clean || seen.has(clean)) continue;
          seen.add(clean);
          unique.push(clean);
          if (unique.length >= 12) break;
        }
        if (unique.length > 0) out.targetIds = unique;
      }
      if (item.delayMs !== undefined && Number.isFinite(item.delayMs)) {
        const delay = Math.round(clamp(item.delayMs, B.triggerPadDelayMs.min, B.triggerPadDelayMs.max));
        if (delay > 0) out.delayMs = delay;
      }
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'quipTrigger': {
      const rawText = typeof item.text === 'string' ? item.text.trim().slice(0, CUSTOM_LIMITS.maxQuoteLength) : '';
      const out: Extract<CustomItem, { kind: 'quipTrigger' }> = {
        id,
        kind: 'quipTrigger',
        x,
        text: rawText || 'ooh neat!!',
        once: item.once !== false,
      };
      const yOffset = sanitizeGroundYOffset(item.yOffset);
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'gravityZone': {
      const out: Extract<CustomItem, { kind: 'gravityZone' }> = {
        id,
        kind: 'gravityZone',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.gravityZoneWidth.default, B.gravityZoneWidth.min, B.gravityZoneWidth.max),
        ),
      };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.gravityZoneHeight.min, B.gravityZoneHeight.max));
      }
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.gravityZoneYOffset.min, B.gravityZoneYOffset.max));
      }
      if (item.gravityScale !== undefined && Number.isFinite(item.gravityScale)) {
        out.gravityScale = Number(
          clamp(item.gravityScale, B.gravityZoneScale.min, B.gravityZoneScale.max).toFixed(2),
        );
      }
      return out;
    }
  }
}

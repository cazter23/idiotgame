import {
  CUSTOM_BACKDROPS,
  CUSTOM_CAMPS,
  CUSTOM_COLOR_KEYS,
  CUSTOM_FOLIAGE_STYLES,
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LEVEL_V2,
  CUSTOM_LEVEL_VERSION,
  CUSTOM_LIMITS,
  CUSTOM_MUSIC_TRACKS,
  CUSTOM_PROP_KINDS,
  CUSTOM_SKY_FX,
  CUSTOM_SUMMIT_CROWNS,
  CUSTOM_SUMMIT_SPECTACLES,
  CUSTOM_TERRAIN_STYLES,
  CUSTOM_THEMES,
  CUSTOM_WEATHERS,
  intToHexColor,
  type CustomColorPalette,
  type CustomItem,
  type CustomLevelDoc,
  type CustomPropKind,
  type CustomRemixSource,
  type CustomStoryDef,
} from '../custom-level';
import {
  MARMOT_GAGS,
  type BiomeRanges,
  type CustomLookDef,
  type CustomRulesDef,
  type LevelVisualTheme,
  type MidgroundDef,
  type Pt,
} from '../level';
import { ALL_POWERS, type PowerKind } from '../powers';
import {
  base64UrlDecode,
  decodeBoolOpt,
  decodeDirOpt,
  decodeEnumOpt,
  decodeNumOpt,
  decodeStrOpt,
  decompressBytes,
  isFiniteNum,
  utf8Decode,
} from './bitstream';
import {
  ANCHOR_SIDES,
  BIOME_MAX_X,
  BIOME_MIN_X,
  BRIDGE_STYLES,
  CUSTOM_CODE_PREFIX,
  CUSTOM_CODE_PREFIX_V2,
  ITEM_KINDS,
  ITEM_KINDS_V1_COUNT,
  MAX_ENCODED_CHARS,
  MOVING_STYLES,
  MOVING_TRIGGERS,
  PLATFORM_STYLES,
  SLAB_MODES,
  WATERFALL_KINDS,
  WATERFALL_STYLES,
} from './tables';

export type DecodeResult = { ok: true; doc: CustomLevelDoc } | { ok: false; error: string };

// ---------------------------------------------------------------------------
// V2 Metadata Decoders
// ---------------------------------------------------------------------------

function decodeColors(raw: unknown): CustomColorPalette | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw) || raw.length > CUSTOM_COLOR_KEYS.length) return 'invalid';
  const out: CustomColorPalette = {};
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 0xffffff) return 'invalid';
    out[CUSTOM_COLOR_KEYS[i]] = intToHexColor(v);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function decodeLook(raw: unknown): CustomLookDef | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) return 'invalid';
  const sky = decodeEnumOpt(raw[0], CUSTOM_THEMES);
  const fixedTimeOfDay = decodeNumOpt(raw[1], 0, 1);
  const palette = decodeEnumOpt(raw[2], CUSTOM_THEMES);
  const weather = decodeEnumOpt(raw[3], CUSTOM_WEATHERS);
  const snowy = decodeBoolOpt(raw[4]);
  const backdrop = decodeEnumOpt(raw[5], CUSTOM_BACKDROPS);
  const waterfallKind = decodeEnumOpt(raw[6], WATERFALL_KINDS);
  const camp = decodeEnumOpt(raw[7], CUSTOM_CAMPS);
  const summitCrown = decodeEnumOpt(raw[8], CUSTOM_SUMMIT_CROWNS);
  const summitSpectacle = decodeEnumOpt(raw[9], CUSTOM_SUMMIT_SPECTACLES);
  const colors = decodeColors(raw[10]);
  const skyFx = decodeEnumOpt(raw[11], CUSTOM_SKY_FX);
  const foliageStyle = decodeEnumOpt(raw[12], CUSTOM_FOLIAGE_STYLES);
  const foliageDensity = decodeNumOpt(raw[13], 0, 1.5);
  const music = decodeEnumOpt(raw[14], CUSTOM_MUSIC_TRACKS);
  const terrainStyle = decodeEnumOpt(raw[15], CUSTOM_TERRAIN_STYLES);
  const fogDensity = decodeNumOpt(raw[16], 0, 1.5);
  if (
    sky === 'invalid' ||
    fixedTimeOfDay === 'invalid' ||
    palette === 'invalid' ||
    weather === 'invalid' ||
    snowy === 'invalid' ||
    backdrop === 'invalid' ||
    waterfallKind === 'invalid' ||
    camp === 'invalid' ||
    summitCrown === 'invalid' ||
    summitSpectacle === 'invalid' ||
    colors === 'invalid' ||
    skyFx === 'invalid' ||
    foliageStyle === 'invalid' ||
    foliageDensity === 'invalid' ||
    music === 'invalid' ||
    terrainStyle === 'invalid' ||
    fogDensity === 'invalid'
  ) {
    return 'invalid';
  }
  const out: CustomLookDef = {};
  if (sky !== undefined) out.sky = sky;
  if (fixedTimeOfDay !== undefined) out.fixedTimeOfDay = fixedTimeOfDay;
  if (palette !== undefined) out.palette = palette;
  if (weather !== undefined) out.weather = weather;
  if (snowy !== undefined) out.snowy = snowy;
  if (backdrop !== undefined) out.backdrop = backdrop;
  if (waterfallKind !== undefined) out.waterfallKind = waterfallKind;
  if (camp !== undefined) out.camp = camp;
  if (summitCrown !== undefined) out.summitCrown = summitCrown;
  if (summitSpectacle !== undefined) out.summitSpectacle = summitSpectacle;
  if (colors !== undefined) out.colors = colors;
  if (skyFx !== undefined && skyFx !== 'auto') out.skyFx = skyFx;
  if (foliageStyle !== undefined && foliageStyle !== 'auto') out.foliageStyle = foliageStyle;
  if (foliageDensity !== undefined) out.foliageDensity = foliageDensity;
  if (music !== undefined) out.music = music;
  if (terrainStyle !== undefined && terrainStyle !== 'auto') out.terrainStyle = terrainStyle;
  if (fogDensity !== undefined) out.fogDensity = fogDensity;
  return Object.keys(out).length > 0 ? out : undefined;
}

function decodeBiomes(raw: unknown): BiomeRanges | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw) || raw.length < 2) return 'invalid';
  const alpineX = raw[0];
  const ridgeX = raw[1];
  const blend = decodeNumOpt(raw[2], 1, 2000);
  if (
    !isFiniteNum(alpineX) ||
    !isFiniteNum(ridgeX) ||
    alpineX < BIOME_MIN_X ||
    alpineX > BIOME_MAX_X ||
    ridgeX < BIOME_MIN_X ||
    ridgeX > BIOME_MAX_X ||
    alpineX > ridgeX ||
    blend === 'invalid'
  ) {
    return 'invalid';
  }
  const out: BiomeRanges = { alpineX, ridgeX };
  if (blend !== undefined) out.blend = blend;
  return out;
}

function decodeMidground(raw: unknown): MidgroundDef | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) return 'invalid';
  const waterfallX = decodeNumOpt(raw[0], -2000, 30000);
  const waterfallStyle = decodeEnumOpt(raw[1], WATERFALL_STYLES);
  const towerX = decodeNumOpt(raw[2], -2000, 30000);
  const cabinX = decodeNumOpt(raw[3], -2000, 30000);
  if (waterfallX === 'invalid' || waterfallStyle === 'invalid' || towerX === 'invalid' || cabinX === 'invalid') {
    return 'invalid';
  }
  const out: MidgroundDef = {};
  if (waterfallX !== undefined) out.waterfallX = waterfallX;
  if (waterfallStyle !== undefined) out.waterfallStyle = waterfallStyle;
  if (towerX !== undefined) out.towerX = towerX;
  if (cabinX !== undefined) out.cabinX = cabinX;
  if (raw[4] !== undefined && raw[4] !== null) {
    if (!Array.isArray(raw[4]) || raw[4].length < 2) {
      return 'invalid';
    }
    const x1 = decodeNumOpt(raw[4][0], -2000, 30000);
    const x2 = decodeNumOpt(raw[4][1], -2000, 30000);
    if (x1 === undefined || x1 === 'invalid' || x2 === undefined || x2 === 'invalid' || x1 > x2) {
      return 'invalid';
    }
    out.cableCar = { x1, x2 };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function decodeRules(raw: unknown): CustomRulesDef | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) return 'invalid';
  const gravityScale = decodeNumOpt(raw[0], 0.1, 4);
  const walkSpeedScale = decodeNumOpt(raw[1], 0.1, 4);
  const faithMaxScale = decodeNumOpt(raw[2], 0.1, 5);
  const faithRegenScale = decodeNumOpt(raw[3], 0, 5);
  const windBias = decodeNumOpt(raw[4], -4, 4);
  const ironGary = decodeBoolOpt(raw[5]);
  if (
    gravityScale === 'invalid' ||
    walkSpeedScale === 'invalid' ||
    faithMaxScale === 'invalid' ||
    faithRegenScale === 'invalid' ||
    windBias === 'invalid' ||
    ironGary === 'invalid'
  ) {
    return 'invalid';
  }
  const out: CustomRulesDef = {};
  if (gravityScale !== undefined) out.gravityScale = gravityScale;
  if (walkSpeedScale !== undefined) out.walkSpeedScale = walkSpeedScale;
  if (faithMaxScale !== undefined) out.faithMaxScale = faithMaxScale;
  if (faithRegenScale !== undefined) out.faithRegenScale = faithRegenScale;
  if (windBias !== undefined) out.windBias = windBias;
  if (ironGary !== undefined) out.ironGary = ironGary;
  if (raw[6] !== undefined && raw[6] !== null) {
    if (!Array.isArray(raw[6]) || raw[6].length > ALL_POWERS.length) return 'invalid';
    const allowed: PowerKind[] = [];
    for (const idx of raw[6]) {
      if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx >= ALL_POWERS.length) return 'invalid';
      allowed.push(ALL_POWERS[idx]);
    }
    if (allowed.length > 0) out.allowedPowers = allowed;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function decodeStory(raw: unknown): CustomStoryDef | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) return 'invalid';
  const brief = decodeStrOpt(raw[0], 300);
  const epilogue = decodeStrOpt(raw[1], 300);
  const garyQuote = decodeStrOpt(raw[2], 80);
  if (brief === 'invalid' || epilogue === 'invalid' || garyQuote === 'invalid') return 'invalid';
  const out: CustomStoryDef = {};
  if (brief !== undefined) out.brief = brief;
  if (epilogue !== undefined) out.epilogue = epilogue;
  if (garyQuote !== undefined) out.garyQuote = garyQuote;
  return Object.keys(out).length > 0 ? out : undefined;
}

function decodeRemixSource(raw: unknown): CustomRemixSource | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw) || raw.length > 4) return 'invalid';
  const title = decodeStrOpt(raw[0], 120);
  const author = decodeStrOpt(raw[1], 120);
  const shortCode = decodeStrOpt(raw[2], 40);
  const courseId = decodeStrOpt(raw[3], 120);
  if (title === 'invalid' || author === 'invalid' || shortCode === 'invalid' || courseId === 'invalid') {
    return 'invalid';
  }
  const out: CustomRemixSource = {};
  if (title !== undefined) out.title = title;
  if (author !== undefined) out.author = author;
  if (shortCode !== undefined) out.shortCode = shortCode;
  if (courseId !== undefined) out.courseId = courseId;
  return Object.keys(out).length > 0 ? out : undefined;
}

// ---------------------------------------------------------------------------
// Item Validation / Deserialization
// ---------------------------------------------------------------------------

function decodeItem(raw: unknown, allowV2: boolean): CustomItem | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const [kindIdx, id, x] = raw;
  const maxKindIdx = allowV2 ? ITEM_KINDS.length : ITEM_KINDS_V1_COUNT;
  if (typeof kindIdx !== 'number' || !Number.isInteger(kindIdx) || kindIdx < 0 || kindIdx >= maxKindIdx) return null;
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null;
  if (!isFiniteNum(x) || x < -2000 || x > 30000) return null;

  const kind = ITEM_KINDS[kindIdx];
  switch (kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand': {
      const width = raw[3];
      const depth = raw[4];
      if (!isFiniteNum(width) || width <= 0 || width > 4000) return null;
      if (!isFiniteNum(depth) || depth <= 0 || depth > 2000) return null;
      const lureText = allowV2 ? decodeStrOpt(raw[5], 64) : undefined;
      if (lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'pond' | 'chasm' | 'lavaPit' | 'quicksand' }> = { id, kind, x, width, depth };
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'bear':
    case 'goat': {
      const patrolHalfWidth = decodeNumOpt(raw[3], 1, 2000);
      const facing = decodeDirOpt(raw[4]);
      const lureText = allowV2 ? decodeStrOpt(raw[5], 64) : undefined;
      const yOffset = allowV2 ? decodeNumOpt(raw[6], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max) : undefined;
      if (patrolHalfWidth === 'invalid' || facing === 'invalid' || lureText === 'invalid' || yOffset === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'bear' | 'goat' }> = { id, kind, x };
      if (patrolHalfWidth !== undefined) out.patrolHalfWidth = patrolHalfWidth;
      if (facing !== undefined) out.facing = facing;
      if (lureText !== undefined) out.lureText = lureText;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'beehive': {
      const height = decodeNumOpt(raw[3], 1, 1000);
      const lureText = allowV2 ? decodeStrOpt(raw[4], 64) : undefined;
      if (height === 'invalid' || lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'beehive' }> = { id, kind, x };
      if (height !== undefined) out.height = height;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'chomper': {
      const facing = decodeDirOpt(raw[3]);
      const lureText = allowV2 ? decodeStrOpt(raw[4], 64) : undefined;
      const yOffset = allowV2 ? decodeNumOpt(raw[5], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max) : undefined;
      if (facing === 'invalid' || lureText === 'invalid' || yOffset === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'chomper' }> = { id, kind, x };
      if (facing !== undefined) out.facing = facing;
      if (lureText !== undefined) out.lureText = lureText;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'fallingTree': {
      const height = decodeNumOpt(raw[3], 1, 1000);
      const leanDir = decodeDirOpt(raw[4]);
      const lureText = allowV2 ? decodeStrOpt(raw[5], 64) : undefined;
      if (height === 'invalid' || leanDir === 'invalid' || lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'fallingTree' }> = { id, kind, x };
      if (height !== undefined) out.height = height;
      if (leanDir !== undefined) out.leanDir = leanDir;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'geyser': {
      const gentle = decodeBoolOpt(raw[3]);
      const angleDeg = decodeNumOpt(raw[4], -90, 90);
      const periodMs = decodeNumOpt(raw[5], 500, 60000);
      const phaseOffsetMs = decodeNumOpt(raw[6], 0, 60000);
      const lureText = allowV2 ? decodeStrOpt(raw[7], 64) : undefined;
      const yOffset = allowV2 ? decodeNumOpt(raw[8], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max) : undefined;
      if (
        gentle === 'invalid' ||
        angleDeg === 'invalid' ||
        periodMs === 'invalid' ||
        phaseOffsetMs === 'invalid' ||
        lureText === 'invalid' ||
        yOffset === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'geyser' }> = { id, kind, x };
      if (gentle !== undefined) out.gentle = gentle;
      if (angleDeg !== undefined) out.angleDeg = angleDeg;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (phaseOffsetMs !== undefined) out.phaseOffsetMs = phaseOffsetMs;
      if (lureText !== undefined) out.lureText = lureText;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'blowhole': {
      const height = decodeNumOpt(raw[3], 1, 2000);
      const periodMs = decodeNumOpt(raw[4], 500, 60000);
      const phaseOffsetMs = decodeNumOpt(raw[5], 0, 60000);
      if (height === 'invalid' || periodMs === 'invalid' || phaseOffsetMs === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'blowhole' }> = { id, kind, x };
      if (height !== undefined) out.height = height;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (phaseOffsetMs !== undefined) out.phaseOffsetMs = phaseOffsetMs;
      return out;
    }
    case 'boulderZone':
    case 'snowballZone': {
      const triggerWidth = decodeNumOpt(raw[3], 1, 4000);
      const spawnOffsetX = decodeNumOpt(raw[4], -2000, 4000);
      const spawnOffsetY = decodeNumOpt(raw[5], -2000, 2000);
      const minGapMs = decodeNumOpt(raw[6], 300, 60000);
      const maxSpawns = decodeNumOpt(raw[7], 1, 100);
      const lureText = allowV2 ? decodeStrOpt(raw[8], 64) : undefined;
      if (
        triggerWidth === 'invalid' ||
        spawnOffsetX === 'invalid' ||
        spawnOffsetY === 'invalid' ||
        minGapMs === 'invalid' ||
        maxSpawns === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'boulderZone' | 'snowballZone' }> = { id, kind, x };
      if (triggerWidth !== undefined) out.triggerWidth = triggerWidth;
      if (spawnOffsetX !== undefined) out.spawnOffsetX = spawnOffsetX;
      if (spawnOffsetY !== undefined) out.spawnOffsetY = spawnOffsetY;
      if (minGapMs !== undefined) out.minGapMs = minGapMs;
      if (maxSpawns !== undefined) out.maxSpawns = maxSpawns;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'lavaVent': {
      const triggerWidth = decodeNumOpt(raw[3], 1, 4000);
      const targetOffsetX = decodeNumOpt(raw[4], -3000, 3000);
      const periodMs = decodeNumOpt(raw[5], 500, 60000);
      const maxSpawns = decodeNumOpt(raw[6], 1, 100);
      const triggerOffsetX = allowV2 ? decodeNumOpt(raw[7], -3000, 3000) : undefined;
      const lureText = allowV2 ? decodeStrOpt(raw[8], 64) : undefined;
      if (
        triggerWidth === 'invalid' ||
        targetOffsetX === 'invalid' ||
        periodMs === 'invalid' ||
        maxSpawns === 'invalid' ||
        triggerOffsetX === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'lavaVent' }> = { id, kind, x };
      if (triggerWidth !== undefined) out.triggerWidth = triggerWidth;
      if (targetOffsetX !== undefined) out.targetOffsetX = targetOffsetX;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (maxSpawns !== undefined) out.maxSpawns = maxSpawns;
      if (triggerOffsetX !== undefined) out.triggerOffsetX = triggerOffsetX;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'crumbleBridge': {
      const width = raw[3];
      if (!isFiniteNum(width) || width <= 0 || width > 4000) return null;
      const yOffset = decodeNumOpt(raw[4], -2000, 2000);
      const style = decodeEnumOpt(raw[5], BRIDGE_STYLES);
      const lureText = allowV2 ? decodeStrOpt(raw[6], 64) : undefined;
      if (yOffset === 'invalid' || style === 'invalid' || lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'crumbleBridge' }> = { id, kind, x, width };
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (style !== undefined) out.style = style;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'platform': {
      const width = raw[3];
      const yOffset = raw[4];
      if (!isFiniteNum(width) || width <= 0 || width > 4000) return null;
      if (!isFiniteNum(yOffset) || yOffset < -2000 || yOffset > 2000) return null;
      const solid = decodeBoolOpt(raw[5]);
      const style = decodeEnumOpt(raw[6], PLATFORM_STYLES);
      if (solid === 'invalid' || style === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'platform' }> = { id, kind, x, width, yOffset };
      if (solid !== undefined) out.solid = solid;
      if (style !== undefined) out.style = style;
      return out;
    }
    case 'movingPlatform': {
      const yOffset = raw[3];
      const dx = raw[4];
      const dy = raw[5];
      const width = raw[6];
      if (!isFiniteNum(yOffset) || yOffset < -2000 || yOffset > 2000) return null;
      if (!isFiniteNum(dx) || dx < -4000 || dx > 4000) return null;
      if (!isFiniteNum(dy) || dy < -2000 || dy > 2000) return null;
      if (!isFiniteNum(width) || width <= 0 || width > 2000) return null;
      const periodMs = decodeNumOpt(raw[7], 500, 60000);
      const trigger = decodeEnumOpt(raw[8], MOVING_TRIGGERS);
      const style = decodeEnumOpt(raw[9], MOVING_STYLES);
      if (periodMs === 'invalid' || trigger === 'invalid' || style === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'movingPlatform' }> = { id, kind, x, yOffset, dx, dy, width };
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (trigger !== undefined) out.trigger = trigger;
      if (style !== undefined) out.style = style;
      return out;
    }
    case 'rotatingSlab': {
      const yOffset = raw[3];
      const length = raw[4];
      if (!isFiniteNum(yOffset) || yOffset < -2000 || yOffset > 2000) return null;
      if (!isFiniteNum(length) || length <= 0 || length > 2000) return null;
      const mode = decodeEnumOpt(raw[5], SLAB_MODES);
      const periodMs = decodeNumOpt(raw[6], 500, 60000);
      const dir = decodeDirOpt(raw[7]);
      if (mode === 'invalid' || periodMs === 'invalid' || dir === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'rotatingSlab' }> = { id, kind, x, yOffset, length };
      if (mode !== undefined) out.mode = mode;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (dir !== undefined) out.dir = dir;
      return out;
    }
    case 'updraft': {
      const width = decodeNumOpt(raw[3], 1, 2000);
      const height = decodeNumOpt(raw[4], 1, 2000);
      const lift = decodeNumOpt(raw[5], 0, 20);
      if (width === 'invalid' || height === 'invalid' || lift === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'updraft' }> = { id, kind, x };
      if (width !== undefined) out.width = width;
      if (height !== undefined) out.height = height;
      if (lift !== undefined) out.lift = lift;
      return out;
    }
    case 'mushroom': {
      const radius = decodeNumOpt(raw[3], 1, 500);
      const bounceVy = decodeNumOpt(raw[4], 1, 60);
      const yOffset = allowV2 ? decodeNumOpt(raw[5], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max) : undefined;
      if (radius === 'invalid' || bounceVy === 'invalid' || yOffset === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'mushroom' }> = { id, kind, x };
      if (radius !== undefined) out.radius = radius;
      if (bounceVy !== undefined) out.bounceVy = bounceVy;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'storm': {
      const lureText = allowV2 ? decodeStrOpt(raw[3], 64) : undefined;
      if (lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'storm' }> = { id, kind, x };
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'iceZone':
    case 'powderZone':
    case 'screeZone': {
      const width = raw[3];
      if (!isFiniteNum(width) || width <= 0 || width > 6000) return null;
      return { id, kind, x, width };
    }
    case 'windZone': {
      const width = raw[3];
      if (!isFiniteNum(width) || width <= 0 || width > 6000) return null;
      const dir = decodeDirOpt(raw[4]);
      if (dir === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'windZone' }> = { id, kind, x, width };
      if (dir !== undefined) out.dir = dir;
      return out;
    }
    case 'sign': {
      const text = raw[3];
      if (typeof text !== 'string' || text.length > 120) return null;
      const subtitle = raw[4];
      if (subtitle !== undefined && subtitle !== null && (typeof subtitle !== 'string' || subtitle.length > 120)) return null;
      const out: Extract<CustomItem, { kind: 'sign' }> = { id, kind, x, text };
      if (typeof subtitle === 'string') out.subtitle = subtitle;
      return out;
    }
    case 'split': {
      const label = raw[3];
      if (typeof label !== 'string' || label.length > 120) return null;
      return { id, kind, x, label };
    }
    case 'dustDevil': {
      const patrolHalfWidth = decodeNumOpt(raw[3], 0, 2000);
      const speed = decodeNumOpt(raw[4], 0, 20);
      const radius = decodeNumOpt(raw[5], 1, 500);
      const lureText = decodeStrOpt(raw[6], 64);
      if (patrolHalfWidth === 'invalid' || speed === 'invalid' || radius === 'invalid' || lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'dustDevil' }> = { id, kind, x };
      if (patrolHalfWidth !== undefined) out.patrolHalfWidth = patrolHalfWidth;
      if (speed !== undefined) out.speed = speed;
      if (radius !== undefined) out.radius = radius;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'sunPendulum': {
      const yOffset = decodeNumOpt(raw[3], -2000, 2000);
      const armLength = decodeNumOpt(raw[4], 1, 2000);
      const bobRadius = decodeNumOpt(raw[5], 1, 500);
      const maxAngle = decodeNumOpt(raw[6], 0, Math.PI);
      const periodMs = decodeNumOpt(raw[7], 500, 60000);
      const phaseOffsetMs = decodeNumOpt(raw[8], 0, 60000);
      const lureText = decodeStrOpt(raw[9], 64);
      if (
        yOffset === 'invalid' ||
        armLength === 'invalid' ||
        bobRadius === 'invalid' ||
        maxAngle === 'invalid' ||
        periodMs === 'invalid' ||
        phaseOffsetMs === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'sunPendulum' }> = { id, kind, x };
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (armLength !== undefined) out.armLength = armLength;
      if (bobRadius !== undefined) out.bobRadius = bobRadius;
      if (maxAngle !== undefined) out.maxAngle = maxAngle;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (phaseOffsetMs !== undefined) out.phaseOffsetMs = phaseOffsetMs;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'solarPrism': {
      const yOffset = decodeNumOpt(raw[3], -2000, 2000);
      const minAngle = decodeNumOpt(raw[4], -Math.PI * 2, Math.PI * 2);
      const maxAngle = decodeNumOpt(raw[5], -Math.PI * 2, Math.PI * 2);
      const range = decodeNumOpt(raw[6], 1, 3000);
      const periodMs = decodeNumOpt(raw[7], 500, 60000);
      const phaseOffsetMs = decodeNumOpt(raw[8], 0, 60000);
      const lureText = decodeStrOpt(raw[9], 64);
      if (
        yOffset === 'invalid' ||
        minAngle === 'invalid' ||
        maxAngle === 'invalid' ||
        range === 'invalid' ||
        periodMs === 'invalid' ||
        phaseOffsetMs === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'solarPrism' }> = { id, kind, x };
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (minAngle !== undefined) out.minAngle = minAngle;
      if (maxAngle !== undefined) out.maxAngle = maxAngle;
      if (range !== undefined) out.range = range;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (phaseOffsetMs !== undefined) out.phaseOffsetMs = phaseOffsetMs;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'avalanche': {
      const triggerOffsetX = decodeNumOpt(raw[3], -5000, 5000);
      const runoutOffsetX = decodeNumOpt(raw[4], 1, 10000);
      const speed = decodeNumOpt(raw[5], 0.1, 40);
      const massCount = decodeNumOpt(raw[6], 1, 20);
      const lureText = decodeStrOpt(raw[7], 64);
      if (
        triggerOffsetX === 'invalid' ||
        runoutOffsetX === 'invalid' ||
        speed === 'invalid' ||
        massCount === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'avalanche' }> = { id, kind, x };
      if (triggerOffsetX !== undefined) out.triggerOffsetX = triggerOffsetX;
      if (runoutOffsetX !== undefined) out.runoutOffsetX = runoutOffsetX;
      if (speed !== undefined) out.speed = speed;
      if (massCount !== undefined) out.massCount = massCount;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'cornice': {
      const width = raw[3];
      if (!isFiniteNum(width) || width <= 0 || width > 4000) return null;
      const yOffset = decodeNumOpt(raw[4], -2000, 2000);
      const anchorSide = decodeEnumOpt(raw[5], ANCHOR_SIDES);
      const crackMs = decodeNumOpt(raw[6], 100, 20000);
      const rebuildMs = decodeNumOpt(raw[7], 200, 30000);
      if (yOffset === 'invalid' || anchorSide === 'invalid' || crackMs === 'invalid' || rebuildMs === 'invalid') {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'cornice' }> = { id, kind, x, width };
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (anchorSide !== undefined) out.anchorSide = anchorSide;
      if (crackMs !== undefined) out.crackMs = crackMs;
      if (rebuildMs !== undefined) out.rebuildMs = rebuildMs;
      return out;
    }
    case 'snowballPatch': {
      const runoutOffsetX = decodeNumOpt(raw[3], 1, 5000);
      const growthPerPx = decodeNumOpt(raw[4], 0, 2);
      const lureText = decodeStrOpt(raw[5], 64);
      if (runoutOffsetX === 'invalid' || growthPerPx === 'invalid' || lureText === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'snowballPatch' }> = { id, kind, x };
      if (runoutOffsetX !== undefined) out.runoutOffsetX = runoutOffsetX;
      if (growthPerPx !== undefined) out.growthPerPx = growthPerPx;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'starlightDome': {
      const yOffset = decodeNumOpt(raw[3], -2000, 2000);
      const radius = decodeNumOpt(raw[4], 1, 1000);
      const gravityScale = decodeNumOpt(raw[5], 0, 2);
      const driftVx = decodeNumOpt(raw[6], -20, 20);
      const driftVy = decodeNumOpt(raw[7], -20, 20);
      const lureText = decodeStrOpt(raw[8], 64);
      if (
        yOffset === 'invalid' ||
        radius === 'invalid' ||
        gravityScale === 'invalid' ||
        driftVx === 'invalid' ||
        driftVy === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'starlightDome' }> = { id, kind, x };
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (radius !== undefined) out.radius = radius;
      if (gravityScale !== undefined) out.gravityScale = gravityScale;
      if (driftVx !== undefined) out.driftVx = driftVx;
      if (driftVy !== undefined) out.driftVy = driftVy;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'sunFlare': {
      const height = decodeNumOpt(raw[3], 1, 3000);
      const halfWidth = decodeNumOpt(raw[4], 1, 500);
      const periodMs = decodeNumOpt(raw[5], 500, 60000);
      const telegraphMs = decodeNumOpt(raw[6], 100, 20000);
      const activeMs = decodeNumOpt(raw[7], 100, 20000);
      const phaseOffsetMs = decodeNumOpt(raw[8], 0, 60000);
      const lureText = decodeStrOpt(raw[9], 64);
      if (
        height === 'invalid' ||
        halfWidth === 'invalid' ||
        periodMs === 'invalid' ||
        telegraphMs === 'invalid' ||
        activeMs === 'invalid' ||
        phaseOffsetMs === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'sunFlare' }> = { id, kind, x };
      if (height !== undefined) out.height = height;
      if (halfWidth !== undefined) out.halfWidth = halfWidth;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (telegraphMs !== undefined) out.telegraphMs = telegraphMs;
      if (activeMs !== undefined) out.activeMs = activeMs;
      if (phaseOffsetMs !== undefined) out.phaseOffsetMs = phaseOffsetMs;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'rubberStamp': {
      const width = decodeNumOpt(raw[3], 1, 1000);
      const hoverHeight = decodeNumOpt(raw[4], 1, 1000);
      const periodMs = decodeNumOpt(raw[5], 500, 60000);
      const telegraphMs = decodeNumOpt(raw[6], 100, 20000);
      const phaseOffsetMs = decodeNumOpt(raw[7], 0, 60000);
      const label = decodeStrOpt(raw[8], 64);
      const lureText = decodeStrOpt(raw[9], 64);
      if (
        width === 'invalid' ||
        hoverHeight === 'invalid' ||
        periodMs === 'invalid' ||
        telegraphMs === 'invalid' ||
        phaseOffsetMs === 'invalid' ||
        label === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'rubberStamp' }> = { id, kind, x };
      if (width !== undefined) out.width = width;
      if (hoverHeight !== undefined) out.hoverHeight = hoverHeight;
      if (periodMs !== undefined) out.periodMs = periodMs;
      if (telegraphMs !== undefined) out.telegraphMs = telegraphMs;
      if (phaseOffsetMs !== undefined) out.phaseOffsetMs = phaseOffsetMs;
      if (label !== undefined) out.label = label;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'soulTube': {
      const rejectOffsetX = decodeNumOpt(raw[3], -3000, 3000);
      const rejectOffsetY = decodeNumOpt(raw[4], -2000, 2000);
      const expressOffsetX = decodeNumOpt(raw[5], -3000, 3000);
      const expressOffsetY = decodeNumOpt(raw[6], -2000, 2000);
      const lureText = decodeStrOpt(raw[7], 64);
      if (
        rejectOffsetX === 'invalid' ||
        rejectOffsetY === 'invalid' ||
        expressOffsetX === 'invalid' ||
        expressOffsetY === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'soulTube' }> = { id, kind, x };
      if (rejectOffsetX !== undefined) out.rejectOffsetX = rejectOffsetX;
      if (rejectOffsetY !== undefined) out.rejectOffsetY = rejectOffsetY;
      if (expressOffsetX !== undefined) out.expressOffsetX = expressOffsetX;
      if (expressOffsetY !== undefined) out.expressOffsetY = expressOffsetY;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'hallMonitor': {
      const patrolHalfWidth = decodeNumOpt(raw[3], 1, 2000);
      const yOffset = decodeNumOpt(raw[4], -2000, 2000);
      const speed = decodeNumOpt(raw[5], 0, 20);
      const facing = decodeDirOpt(raw[6]);
      const lureText = decodeStrOpt(raw[7], 64);
      if (
        patrolHalfWidth === 'invalid' ||
        yOffset === 'invalid' ||
        speed === 'invalid' ||
        facing === 'invalid' ||
        lureText === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'hallMonitor' }> = { id, kind, x };
      if (patrolHalfWidth !== undefined) out.patrolHalfWidth = patrolHalfWidth;
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (speed !== undefined) out.speed = speed;
      if (facing !== undefined) out.facing = facing;
      if (lureText !== undefined) out.lureText = lureText;
      return out;
    }
    case 'prop': {
      const propKind = decodeEnumOpt(raw[3], CUSTOM_PROP_KINDS);
      const tone = decodeNumOpt(raw[4], 0, 0xffffff);
      const color = decodeNumOpt(raw[5], 0, 0xffffff);
      const facing = decodeDirOpt(raw[6]);
      const beanie = decodeBoolOpt(raw[7]);
      const gag = decodeEnumOpt(raw[8], MARMOT_GAGS);
      const yOffset = allowV2 ? decodeNumOpt(raw[9], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max) : undefined;
      if (
        propKind === 'invalid' ||
        propKind === undefined ||
        tone === 'invalid' ||
        color === 'invalid' ||
        facing === 'invalid' ||
        beanie === 'invalid' ||
        gag === 'invalid' ||
        yOffset === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'prop' }> = { id, kind, x, propKind: propKind as CustomPropKind };
      if (tone !== undefined) out.tone = tone;
      if (color !== undefined) out.color = color;
      if (facing !== undefined) out.facing = facing;
      if (beanie !== undefined) out.beanie = beanie;
      if (gag !== undefined) out.gag = gag;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'checkpoint': {
      const label = decodeStrOpt(raw[3], 64);
      const yOffset = allowV2 ? decodeNumOpt(raw[4], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max) : undefined;
      if (label === 'invalid' || yOffset === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'checkpoint' }> = { id, kind, x };
      if (label !== undefined) out.label = label;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'triggerPad': {
      const width = decodeNumOpt(raw[3], 1, 1000);
      const targetId = decodeStrOpt(raw[4], 64);
      const yOffset = allowV2
        ? decodeNumOpt(raw[5], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max)
        : undefined;
      let targetIds: string[] | undefined | 'invalid' = undefined;
      if (allowV2 && raw[6] !== undefined && raw[6] !== null) {
        if (!Array.isArray(raw[6]) || raw[6].length > 12) {
          targetIds = 'invalid';
        } else {
          const ids: string[] = [];
          for (const value of raw[6]) {
            if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
              targetIds = 'invalid';
              break;
            }
            ids.push(value);
          }
          if (targetIds !== 'invalid' && ids.length > 0) targetIds = ids;
        }
      }
      const delayMs = allowV2 ? decodeNumOpt(raw[7], 0, 5000) : undefined;
      if (
        width === 'invalid' ||
        targetId === 'invalid' ||
        yOffset === 'invalid' ||
        targetIds === 'invalid' ||
        delayMs === 'invalid'
      ) {
        return null;
      }
      const out: Extract<CustomItem, { kind: 'triggerPad' }> = { id, kind, x };
      if (width !== undefined) out.width = width;
      if (targetId !== undefined) out.targetId = targetId;
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (targetIds !== undefined) out.targetIds = targetIds;
      if (delayMs !== undefined) out.delayMs = delayMs;
      return out;
    }
    case 'quipTrigger': {
      const text = raw[3];
      if (typeof text !== 'string' || text.length > 120) return null;
      const once = decodeBoolOpt(raw[4]);
      const yOffset = allowV2
        ? decodeNumOpt(raw[5], CUSTOM_ITEM_BOUNDS.groundItemYOffset.min, CUSTOM_ITEM_BOUNDS.groundItemYOffset.max)
        : undefined;
      if (once === 'invalid' || yOffset === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'quipTrigger' }> = { id, kind, x, text };
      if (once !== undefined) out.once = once;
      if (yOffset !== undefined) out.yOffset = yOffset;
      return out;
    }
    case 'gravityZone': {
      const width = raw[3];
      if (!isFiniteNum(width) || width <= 0 || width > 4000) return null;
      const height = decodeNumOpt(raw[4], 1, 3000);
      const yOffset = decodeNumOpt(raw[5], -2000, 2000);
      const gravityScale = decodeNumOpt(raw[6], 0, 4);
      if (height === 'invalid' || yOffset === 'invalid' || gravityScale === 'invalid') return null;
      const out: Extract<CustomItem, { kind: 'gravityZone' }> = { id, kind, x, width };
      if (height !== undefined) out.height = height;
      if (yOffset !== undefined) out.yOffset = yOffset;
      if (gravityScale !== undefined) out.gravityScale = gravityScale;
      return out;
    }
  }
}

/** Decode and strictly validate a `KGA1_` or `KGA2_` custom level code. Never throws. */
export function decodeCustomLevel(raw: string): DecodeResult {
  try {
    if (typeof raw !== 'string') return { ok: false, error: 'Code must be a string.' };
    const trimmed = raw.trim();
    if (!trimmed) return { ok: false, error: 'Code is empty.' };
    if (trimmed.length > MAX_ENCODED_CHARS) return { ok: false, error: 'Code exceeds maximum allowed length.' };

    let isV2 = false;
    let body: string;
    if (trimmed.startsWith(CUSTOM_CODE_PREFIX)) {
      isV2 = false;
      body = trimmed.slice(CUSTOM_CODE_PREFIX.length);
    } else if (trimmed.startsWith(CUSTOM_CODE_PREFIX_V2)) {
      isV2 = true;
      body = trimmed.slice(CUSTOM_CODE_PREFIX_V2.length);
    } else {
      return { ok: false, error: `Missing expected "${CUSTOM_CODE_PREFIX}" or "${CUSTOM_CODE_PREFIX_V2}" prefix.` };
    }

    const decodedBytes = base64UrlDecode(body);
    if (!decodedBytes) return { ok: false, error: 'Invalid base64url encoding.' };

    const rawBytes = decompressBytes(decodedBytes);
    if (!rawBytes) return { ok: false, error: 'Corrupted or truncated compressed payload.' };

    const jsonText = utf8Decode(rawBytes);
    if (jsonText === null) return { ok: false, error: 'Invalid UTF-8 payload.' };

    const parsed: unknown = JSON.parse(jsonText);
    if (!Array.isArray(parsed) || parsed.length < 8) {
      return { ok: false, error: 'Malformed level tuple structure.' };
    }

    const [
      version,
      id,
      name,
      themeIdx,
      loadoutRaw,
      summitX,
      surfaceRaw,
      itemsRaw,
      authorRaw,
      lockedRaw,
      verifiedRaw,
      clearTimeRaw,
      seedRaw,
      lookRaw,
      biomesRaw,
      midgroundRaw,
      rulesRaw,
      storyRaw,
      remixOfRaw,
    ] = parsed;

    const expectedVersion = isV2 ? CUSTOM_LEVEL_V2 : CUSTOM_LEVEL_VERSION;
    if (version !== expectedVersion) {
      return { ok: false, error: `Unsupported custom level version: ${String(version)}.` };
    }
    if (typeof id !== 'string' || id.length === 0 || id.length > 64) {
      return { ok: false, error: 'Invalid custom level id.' };
    }
    if (typeof name !== 'string' || name.length > 120) {
      return { ok: false, error: 'Invalid custom level name.' };
    }
    if (typeof themeIdx !== 'number' || !Number.isInteger(themeIdx) || themeIdx < 0 || themeIdx >= CUSTOM_THEMES.length) {
      return { ok: false, error: 'Invalid visual theme index.' };
    }
    const theme: LevelVisualTheme = CUSTOM_THEMES[themeIdx];

    if (!Array.isArray(loadoutRaw) || loadoutRaw.length === 0 || loadoutRaw.length > ALL_POWERS.length) {
      return { ok: false, error: 'Invalid power loadout.' };
    }
    const loadout: PowerKind[] = [];
    for (const pIdx of loadoutRaw) {
      if (typeof pIdx !== 'number' || !Number.isInteger(pIdx) || pIdx < 0 || pIdx >= ALL_POWERS.length) {
        return { ok: false, error: 'Invalid power index in loadout.' };
      }
      loadout.push(ALL_POWERS[pIdx]);
    }

    if (!isFiniteNum(summitX) || summitX < 100 || summitX > 50_000) {
      return { ok: false, error: 'Invalid summitX coordinate.' };
    }

    if (
      !Array.isArray(surfaceRaw) ||
      surfaceRaw.length % 2 !== 0 ||
      surfaceRaw.length < 4 ||
      surfaceRaw.length / 2 > CUSTOM_LIMITS.maxNodes
    ) {
      return { ok: false, error: 'Invalid surface polyline.' };
    }
    const surface: Pt[] = [];
    for (let i = 0; i < surfaceRaw.length; i += 2) {
      const sx = surfaceRaw[i];
      const sy = surfaceRaw[i + 1];
      if (!isFiniteNum(sx) || !isFiniteNum(sy) || sx < -5000 || sx > 50_000 || sy < -2000 || sy > 20_000) {
        return { ok: false, error: 'Invalid surface vertex coordinates.' };
      }
      surface.push({ x: sx, y: sy });
    }

    if (!Array.isArray(itemsRaw) || itemsRaw.length > CUSTOM_LIMITS.maxItems) {
      return { ok: false, error: 'Invalid items list.' };
    }
    const items: CustomItem[] = [];
    for (let i = 0; i < itemsRaw.length; i++) {
      const item = decodeItem(itemsRaw[i], isV2);
      if (!item) return { ok: false, error: `Invalid item at index ${i}.` };
      items.push(item);
    }

    if (authorRaw !== undefined && authorRaw !== null && (typeof authorRaw !== 'string' || authorRaw.length > 120)) {
      return { ok: false, error: 'Invalid author field.' };
    }
    const lockedLoadout = decodeBoolOpt(lockedRaw);
    const verified = decodeBoolOpt(verifiedRaw);
    const clearTimeMs = decodeNumOpt(clearTimeRaw, 0, 3_600_000);
    const seed = decodeNumOpt(seedRaw, 0, 0xffffffff);
    if (lockedLoadout === 'invalid' || verified === 'invalid' || clearTimeMs === 'invalid' || seed === 'invalid') {
      return { ok: false, error: 'Invalid metadata field.' };
    }

    const doc: CustomLevelDoc = {
      version: expectedVersion,
      id,
      name,
      theme,
      loadout,
      surface,
      summitX,
      items,
    };
    if (typeof authorRaw === 'string') doc.author = authorRaw;
    if (lockedLoadout !== undefined) doc.lockedLoadout = lockedLoadout;
    if (verified !== undefined) doc.verified = verified;
    if (clearTimeMs !== undefined) doc.clearTimeMs = clearTimeMs;
    if (seed !== undefined) doc.seed = seed;

    if (isV2) {
      const look = decodeLook(lookRaw);
      const biomes = decodeBiomes(biomesRaw);
      const midground = decodeMidground(midgroundRaw);
      const rules = decodeRules(rulesRaw);
      const story = decodeStory(storyRaw);
      const remixOf = decodeRemixSource(remixOfRaw);
      if (
        look === 'invalid' ||
        biomes === 'invalid' ||
        midground === 'invalid' ||
        rules === 'invalid' ||
        story === 'invalid' ||
        remixOf === 'invalid'
      ) {
        return { ok: false, error: 'Invalid v2 metadata field.' };
      }
      if (look) doc.look = look;
      if (biomes) doc.biomes = biomes;
      if (midground) doc.midground = midground;
      if (rules) doc.rules = rules;
      if (story) doc.story = story;
      if (remixOf) doc.remixOf = remixOf;
    }

    return { ok: true, doc };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to decode custom level.' };
  }
}

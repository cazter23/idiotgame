import {
  CUSTOM_BACKDROPS,
  CUSTOM_CAMPS,
  CUSTOM_COLOR_KEYS,
  CUSTOM_FOLIAGE_STYLES,
  CUSTOM_LEVEL_V2,
  CUSTOM_LEVEL_VERSION,
  CUSTOM_MUSIC_TRACKS,
  CUSTOM_PROP_KINDS,
  CUSTOM_SKY_FX,
  CUSTOM_SUMMIT_CROWNS,
  CUSTOM_SUMMIT_SPECTACLES,
  CUSTOM_TERRAIN_STYLES,
  CUSTOM_THEMES,
  CUSTOM_WEATHERS,
  hasV2Features,
  hexColorToInt,
  normalizeHexColor,
  type CustomColorPalette,
  type CustomItem,
  type CustomLevelDoc,
  type CustomRemixSource,
  type CustomStoryDef,
} from '../custom-level';
import {
  MARMOT_GAGS,
  type BiomeRanges,
  type CustomLookDef,
  type CustomRulesDef,
  type MidgroundDef,
} from '../level';
import { ALL_POWERS } from '../powers';
import {
  base64UrlEncode,
  compressBytes,
  encodeBoolOpt,
  encodeEnumOpt,
  trimTrailingNulls,
  utf8Encode,
} from './bitstream';
import {
  ANCHOR_SIDES,
  BRIDGE_STYLES,
  CUSTOM_CODE_PREFIX,
  CUSTOM_CODE_PREFIX_V2,
  ITEM_KINDS,
  MOVING_STYLES,
  MOVING_TRIGGERS,
  PLATFORM_STYLES,
  SLAB_MODES,
  WATERFALL_KINDS,
  WATERFALL_STYLES,
} from './tables';

// ---------------------------------------------------------------------------
// V2 Metadata Encoders
// ---------------------------------------------------------------------------

function encodeColors(colors: CustomColorPalette | undefined): (number | null)[] | null {
  if (!colors) return null;
  const arr: (number | null)[] = CUSTOM_COLOR_KEYS.map((k) => {
    const clean = normalizeHexColor(colors[k]);
    return clean ? hexColorToInt(clean) : null;
  });
  const trimmed = trimTrailingNulls(arr) as (number | null)[];
  return trimmed.length > 0 ? trimmed : null;
}

function encodeLook(look: CustomLookDef | undefined): unknown[] | null {
  if (!look || Object.keys(look).length === 0) return null;
  return trimTrailingNulls([
    encodeEnumOpt(look.sky, CUSTOM_THEMES),
    look.fixedTimeOfDay ?? null,
    encodeEnumOpt(look.palette, CUSTOM_THEMES),
    encodeEnumOpt(look.weather, CUSTOM_WEATHERS),
    encodeBoolOpt(look.snowy),
    encodeEnumOpt(look.backdrop, CUSTOM_BACKDROPS),
    encodeEnumOpt(look.waterfallKind, WATERFALL_KINDS),
    encodeEnumOpt(look.camp, CUSTOM_CAMPS),
    encodeEnumOpt(look.summitCrown, CUSTOM_SUMMIT_CROWNS),
    encodeEnumOpt(look.summitSpectacle, CUSTOM_SUMMIT_SPECTACLES),
    // v2.1 decoupled look extensions (indices 10..16, optional trailing)
    encodeColors(look.colors),
    encodeEnumOpt(look.skyFx, CUSTOM_SKY_FX),
    encodeEnumOpt(look.foliageStyle, CUSTOM_FOLIAGE_STYLES),
    look.foliageDensity ?? null,
    encodeEnumOpt(look.music, CUSTOM_MUSIC_TRACKS),
    encodeEnumOpt(look.terrainStyle, CUSTOM_TERRAIN_STYLES),
    look.fogDensity ?? null,
  ]);
}

function encodeBiomes(biomes: BiomeRanges | undefined): unknown[] | null {
  if (!biomes) return null;
  return trimTrailingNulls([biomes.alpineX, biomes.ridgeX, biomes.blend ?? null]);
}

function encodeMidground(mg: MidgroundDef | undefined): unknown[] | null {
  if (!mg || Object.keys(mg).length === 0) return null;
  return trimTrailingNulls([
    mg.waterfallX ?? null,
    encodeEnumOpt(mg.waterfallStyle, WATERFALL_STYLES),
    mg.towerX ?? null,
    mg.cabinX ?? null,
    mg.cableCar ? [mg.cableCar.x1, mg.cableCar.x2] : null,
  ]);
}

function encodeRules(rules: CustomRulesDef | undefined): unknown[] | null {
  if (!rules || Object.keys(rules).length === 0) return null;
  const allowed = rules.allowedPowers
    ? rules.allowedPowers.map((p) => ALL_POWERS.indexOf(p)).filter((i) => i >= 0)
    : null;
  return trimTrailingNulls([
    rules.gravityScale ?? null,
    rules.walkSpeedScale ?? null,
    rules.faithMaxScale ?? null,
    rules.faithRegenScale ?? null,
    rules.windBias ?? null,
    encodeBoolOpt(rules.ironGary),
    allowed && allowed.length > 0 ? allowed : null,
  ]);
}

function encodeStory(story: CustomStoryDef | undefined): unknown[] | null {
  if (!story || Object.keys(story).length === 0) return null;
  return trimTrailingNulls([story.brief ?? null, story.epilogue ?? null, story.garyQuote ?? null]);
}

function encodeRemixSource(source: CustomRemixSource | undefined): unknown[] | null {
  if (!source) return null;
  const out = trimTrailingNulls([
    source.title ?? null,
    source.author ?? null,
    source.shortCode ?? null,
    source.courseId ?? null,
  ]);
  return out.length > 0 ? out : null;
}

// ---------------------------------------------------------------------------
// Item Serialization
// ---------------------------------------------------------------------------

function encodeItem(item: CustomItem, isV2: boolean): unknown[] {
  const kindIdx = ITEM_KINDS.indexOf(item.kind);
  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand':
      return isV2
        ? trimTrailingNulls([kindIdx, item.id, item.x, item.width, item.depth, item.lureText ?? null])
        : [kindIdx, item.id, item.x, item.width, item.depth];
    case 'bear':
    case 'goat':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.patrolHalfWidth ?? null,
        item.facing ?? null,
        ...(isV2 ? [item.lureText ?? null, item.yOffset ?? null] : []),
      ]);
    case 'beehive':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.height ?? null,
        ...(isV2 ? [item.lureText ?? null] : []),
      ]);
    case 'chomper':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.facing ?? null,
        ...(isV2 ? [item.lureText ?? null, item.yOffset ?? null] : []),
      ]);
    case 'fallingTree':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.height ?? null,
        item.leanDir ?? null,
        ...(isV2 ? [item.lureText ?? null] : []),
      ]);
    case 'geyser':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        encodeBoolOpt(item.gentle),
        item.angleDeg ?? null,
        item.periodMs ?? null,
        item.phaseOffsetMs ?? null,
        ...(isV2 ? [item.lureText ?? null, item.yOffset ?? null] : []),
      ]);
    case 'blowhole':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.height ?? null,
        item.periodMs ?? null,
        item.phaseOffsetMs ?? null,
      ]);
    case 'boulderZone':
    case 'snowballZone':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.triggerWidth ?? null,
        item.spawnOffsetX ?? null,
        item.spawnOffsetY ?? null,
        item.minGapMs ?? null,
        item.maxSpawns ?? null,
        ...(isV2 ? [item.lureText ?? null] : []),
      ]);
    case 'lavaVent':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.triggerWidth ?? null,
        item.targetOffsetX ?? null,
        item.periodMs ?? null,
        item.maxSpawns ?? null,
        ...(isV2 ? [item.triggerOffsetX ?? null, item.lureText ?? null] : []),
      ]);
    case 'crumbleBridge':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.width,
        item.yOffset ?? null,
        encodeEnumOpt(item.style, BRIDGE_STYLES),
        ...(isV2 ? [item.lureText ?? null] : []),
      ]);
    case 'platform':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.width,
        item.yOffset,
        encodeBoolOpt(item.solid),
        encodeEnumOpt(item.style, PLATFORM_STYLES),
      ]);
    case 'movingPlatform':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.yOffset,
        item.dx,
        item.dy,
        item.width,
        item.periodMs ?? null,
        encodeEnumOpt(item.trigger, MOVING_TRIGGERS),
        encodeEnumOpt(item.style, MOVING_STYLES),
      ]);
    case 'rotatingSlab':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.yOffset,
        item.length,
        encodeEnumOpt(item.mode, SLAB_MODES),
        item.periodMs ?? null,
        item.dir ?? null,
      ]);
    case 'updraft':
      return trimTrailingNulls([kindIdx, item.id, item.x, item.width ?? null, item.height ?? null, item.lift ?? null]);
    case 'mushroom':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.radius ?? null,
        item.bounceVy ?? null,
        ...(isV2 ? [item.yOffset ?? null] : []),
      ]);
    case 'storm':
      return isV2 ? trimTrailingNulls([kindIdx, item.id, item.x, item.lureText ?? null]) : [kindIdx, item.id, item.x];
    case 'iceZone':
    case 'powderZone':
    case 'screeZone':
      return [kindIdx, item.id, item.x, item.width];
    case 'windZone':
      return trimTrailingNulls([kindIdx, item.id, item.x, item.width, item.dir ?? null]);
    case 'sign':
      return trimTrailingNulls([kindIdx, item.id, item.x, item.text, item.subtitle ?? null]);
    case 'split':
      return [kindIdx, item.id, item.x, item.label];
    case 'dustDevil':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.patrolHalfWidth ?? null,
        item.speed ?? null,
        item.radius ?? null,
        item.lureText ?? null,
      ]);
    case 'sunPendulum':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.yOffset ?? null,
        item.armLength ?? null,
        item.bobRadius ?? null,
        item.maxAngle ?? null,
        item.periodMs ?? null,
        item.phaseOffsetMs ?? null,
        item.lureText ?? null,
      ]);
    case 'solarPrism':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.yOffset ?? null,
        item.minAngle ?? null,
        item.maxAngle ?? null,
        item.range ?? null,
        item.periodMs ?? null,
        item.phaseOffsetMs ?? null,
        item.lureText ?? null,
      ]);
    case 'avalanche':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.triggerOffsetX ?? null,
        item.runoutOffsetX ?? null,
        item.speed ?? null,
        item.massCount ?? null,
        item.lureText ?? null,
      ]);
    case 'cornice':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.width,
        item.yOffset ?? null,
        encodeEnumOpt(item.anchorSide, ANCHOR_SIDES),
        item.crackMs ?? null,
        item.rebuildMs ?? null,
      ]);
    case 'snowballPatch':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.runoutOffsetX ?? null,
        item.growthPerPx ?? null,
        item.lureText ?? null,
      ]);
    case 'starlightDome':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.yOffset ?? null,
        item.radius ?? null,
        item.gravityScale ?? null,
        item.driftVx ?? null,
        item.driftVy ?? null,
        item.lureText ?? null,
      ]);
    case 'sunFlare':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.height ?? null,
        item.halfWidth ?? null,
        item.periodMs ?? null,
        item.telegraphMs ?? null,
        item.activeMs ?? null,
        item.phaseOffsetMs ?? null,
        item.lureText ?? null,
      ]);
    case 'rubberStamp':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.width ?? null,
        item.hoverHeight ?? null,
        item.periodMs ?? null,
        item.telegraphMs ?? null,
        item.phaseOffsetMs ?? null,
        item.label ?? null,
        item.lureText ?? null,
      ]);
    case 'soulTube':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.rejectOffsetX ?? null,
        item.rejectOffsetY ?? null,
        item.expressOffsetX ?? null,
        item.expressOffsetY ?? null,
        item.lureText ?? null,
      ]);
    case 'hallMonitor':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.patrolHalfWidth ?? null,
        item.yOffset ?? null,
        item.speed ?? null,
        item.facing ?? null,
        item.lureText ?? null,
      ]);
    case 'prop':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        CUSTOM_PROP_KINDS.indexOf(item.propKind),
        item.tone ?? null,
        item.color ?? null,
        item.facing ?? null,
        encodeBoolOpt(item.beanie),
        encodeEnumOpt(item.gag, MARMOT_GAGS),
        ...(isV2 ? [item.yOffset ?? null] : []),
      ]);
    case 'checkpoint':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.label ?? null,
        ...(isV2 ? [item.yOffset ?? null] : []),
      ]);
    case 'triggerPad':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.width ?? null,
        item.targetId ?? null,
        ...(isV2
          ? [
              item.yOffset ?? null,
              item.targetIds && item.targetIds.length > 0 ? [...item.targetIds] : null,
              item.delayMs !== undefined && item.delayMs > 0 ? item.delayMs : null,
            ]
          : []),
      ]);
    case 'quipTrigger':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.text,
        encodeBoolOpt(item.once),
        item.yOffset ?? null,
      ]);
    case 'gravityZone':
      return trimTrailingNulls([
        kindIdx,
        item.id,
        item.x,
        item.width,
        item.height ?? null,
        item.yOffset ?? null,
        item.gravityScale ?? null,
      ]);
  }
}

/** Encode a CustomLevelDoc into a compact URL-safe string (`KGA1_` for pure v1 docs, `KGA2_` when v2 features are used). */
export function encodeCustomLevel(doc: CustomLevelDoc): string {
  const isV2 = hasV2Features(doc);
  const themeIdx = Math.max(0, CUSTOM_THEMES.indexOf(doc.theme));
  const loadoutIdxs = doc.loadout.map((p) => ALL_POWERS.indexOf(p)).filter((idx) => idx >= 0);
  const surfaceFlat: number[] = [];
  for (const pt of doc.surface) {
    surfaceFlat.push(pt.x, pt.y);
  }
  const itemsPacked = doc.items.map((item) => encodeItem(item, isV2));

  const payload = trimTrailingNulls([
    isV2 ? CUSTOM_LEVEL_V2 : CUSTOM_LEVEL_VERSION,
    doc.id,
    doc.name,
    themeIdx,
    loadoutIdxs,
    doc.summitX,
    surfaceFlat,
    itemsPacked,
    doc.author ?? null,
    encodeBoolOpt(doc.lockedLoadout),
    encodeBoolOpt(doc.verified),
    doc.clearTimeMs ?? null,
    doc.seed ?? null,
    ...(isV2
      ? [
          encodeLook(doc.look),
          encodeBiomes(doc.biomes),
          encodeMidground(doc.midground),
          encodeRules(doc.rules),
          encodeStory(doc.story),
          encodeRemixSource(doc.remixOf),
        ]
      : []),
  ]);

  const jsonBytes = utf8Encode(JSON.stringify(payload));
  const compressed = compressBytes(jsonBytes);
  return (isV2 ? CUSTOM_CODE_PREFIX_V2 : CUSTOM_CODE_PREFIX) + base64UrlEncode(compressed);
}

// Synchronous, zero-DOM, zero-dependency compact URL-safe codec for CustomLevelDoc.
// Pure TypeScript UTF-8 + LZSS compression + Base64URL with KGA1_ (legacy v1) and KGA2_ (v2) prefixes
// and strict fuzz-safe validation.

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
  hasV2Features,
  hexColorToInt,
  intToHexColor,
  normalizeHexColor,
  type CustomColorPalette,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type CustomPropKind,
  type CustomRemixSource,
  type CustomStoryDef,
} from './custom-level';
import {
  MARMOT_GAGS,
  type BiomeRanges,
  type CustomLookDef,
  type CustomRulesDef,
  type LevelVisualTheme,
  type MidgroundDef,
  type MovingPlatformStyle,
  type PlatformStyle,
  type Pt,
} from './level';
import { ALL_POWERS, type PowerKind } from './powers';

export const CUSTOM_CODE_PREFIX = 'KGA1_';
export const CUSTOM_CODE_PREFIX_V2 = 'KGA2_';

export type DecodeResult = { ok: true; doc: CustomLevelDoc } | { ok: false; error: string };

const MAX_ENCODED_CHARS = 32_768;
const MAX_DECOMPRESSED_BYTES = 65_536;
const LZ_WINDOW = 4095;
const LZ_MIN_MATCH = 3;
const LZ_MAX_MATCH = 18;

// Indices 0..24 MUST stay frozen for KGA1_ backwards compatibility.
const ITEM_KINDS_V1_COUNT = 25;
const ITEM_KINDS: readonly CustomItemKind[] = [
  'pond',
  'chasm',
  'lavaPit',
  'quicksand',
  'bear',
  'goat',
  'beehive',
  'chomper',
  'fallingTree',
  'geyser',
  'blowhole',
  'boulderZone',
  'snowballZone',
  'lavaVent',
  'crumbleBridge',
  'platform',
  'movingPlatform',
  'rotatingSlab',
  'updraft',
  'mushroom',
  'storm',
  'iceZone',
  'windZone',
  'sign',
  'split',
  // v2 additions (indices 25..42)
  'dustDevil',
  'sunPendulum',
  'solarPrism',
  'avalanche',
  'cornice',
  'snowballPatch',
  'starlightDome',
  'sunFlare',
  'rubberStamp',
  'soulTube',
  'hallMonitor',
  'powderZone',
  'screeZone',
  'prop',
  'checkpoint',
  'triggerPad',
  'quipTrigger',
  'gravityZone',
];

const BRIDGE_STYLES: readonly ('basalt' | 'alpine')[] = ['basalt', 'alpine'];
const ANCHOR_SIDES: readonly ('left' | 'right')[] = ['left', 'right'];
const WATERFALL_KINDS: readonly ('water' | 'lava')[] = ['water', 'lava'];
const WATERFALL_STYLES: readonly ('meadow' | 'cliff')[] = ['meadow', 'cliff'];
const PLATFORM_STYLES: readonly PlatformStyle[] = ['sandstone', 'wood', 'ice', 'basalt', 'celestial', 'bamboo'];
const MOVING_STYLES: readonly MovingPlatformStyle[] = ['counterweight', 'gondola', 'basalt', 'cloudLift'];
const MOVING_TRIGGERS: readonly ('cycle' | 'weight')[] = ['cycle', 'weight'];
const SLAB_MODES: readonly ('seesaw' | 'continuous')[] = ['seesaw', 'continuous'];

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;
}

// ---------------------------------------------------------------------------
// Pure-TS UTF-8
// ---------------------------------------------------------------------------

function utf8Encode(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

function utf8Decode(bytes: Uint8Array): string | null {
  const chunks: string[] = [];
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      chunks.push(String.fromCharCode(b0));
    } else if ((b0 & 0xe0) === 0xc0) {
      if (i >= bytes.length) return null;
      const b1 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
      if (cp < 0x80) return null;
      chunks.push(String.fromCharCode(cp));
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 1 >= bytes.length) return null;
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return null;
      chunks.push(String.fromCharCode(cp));
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 2 >= bytes.length) return null;
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      if (cp < 0x10000 || cp > 0x10ffff) return null;
      const adj = cp - 0x10000;
      chunks.push(String.fromCharCode(0xd800 | (adj >> 10), 0xdc00 | (adj & 0x3ff)));
    } else {
      return null;
    }
  }
  return chunks.join('');
}

// ---------------------------------------------------------------------------
// Pure-TS LZSS (flag byte: 0 = raw, 1 = LZSS with 12-bit distance / 4-bit length)
// ---------------------------------------------------------------------------

function compressBytes(src: Uint8Array): Uint8Array {
  const out: number[] = [1];
  let i = 0;

  while (i < src.length) {
    const flagIdx = out.length;
    out.push(0);
    let flags = 0;

    for (let bit = 0; bit < 8 && i < src.length; bit++) {
      let bestLen = 0;
      let bestDist = 0;
      const maxLen = Math.min(LZ_MAX_MATCH, src.length - i);

      if (maxLen >= LZ_MIN_MATCH) {
        const start = Math.max(0, i - LZ_WINDOW);
        const first = src[i];
        const second = src[i + 1];
        for (let pos = i - 1; pos >= start; pos--) {
          if (src[pos] !== first || src[pos + 1] !== second) continue;
          let len = 2;
          while (len < maxLen && src[pos + len] === src[i + len]) len++;
          if (len >= LZ_MIN_MATCH && len > bestLen) {
            bestLen = len;
            bestDist = i - pos;
            if (len === maxLen) break;
          }
        }
      }

      if (bestLen >= LZ_MIN_MATCH) {
        flags |= 1 << bit;
        out.push(bestDist >> 4, ((bestDist & 0x0f) << 4) | (bestLen - LZ_MIN_MATCH));
        i += bestLen;
      } else {
        out.push(src[i++]);
      }
    }

    out[flagIdx] = flags;
  }

  if (out.length >= src.length + 1) {
    const raw = new Uint8Array(src.length + 1);
    raw[0] = 0;
    raw.set(src, 1);
    return raw;
  }
  return new Uint8Array(out);
}

function decompressBytes(src: Uint8Array): Uint8Array | null {
  if (src.length < 1) return null;
  const mode = src[0];
  if (mode === 0) {
    if (src.length - 1 > MAX_DECOMPRESSED_BYTES) return null;
    return src.subarray(1);
  }
  if (mode !== 1) return null;

  const out: number[] = [];
  let i = 1;
  while (i < src.length) {
    const flags = src[i++];
    for (let bit = 0; bit < 8; bit++) {
      if (i >= src.length) break;
      if ((flags & (1 << bit)) !== 0) {
        if (i + 1 >= src.length) return null;
        const b0 = src[i++];
        const b1 = src[i++];
        const dist = (b0 << 4) | (b1 >> 4);
        const len = (b1 & 0x0f) + LZ_MIN_MATCH;
        if (dist === 0 || dist > out.length) return null;
        if (out.length + len > MAX_DECOMPRESSED_BYTES) return null;
        const base = out.length - dist;
        for (let k = 0; k < len; k++) {
          out.push(out[base + k]);
        }
      } else {
        if (out.length >= MAX_DECOMPRESSED_BYTES) return null;
        out.push(src[i++]);
      }
    }
  }
  return new Uint8Array(out);
}

// ---------------------------------------------------------------------------
// Pure-TS Base64URL (no padding)
// ---------------------------------------------------------------------------

function base64UrlEncode(bytes: Uint8Array): string {
  const parts: string[] = [];
  let i = 0;
  while (i + 2 < bytes.length) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    parts.push(
      B64_ALPHABET[(n >> 18) & 63],
      B64_ALPHABET[(n >> 12) & 63],
      B64_ALPHABET[(n >> 6) & 63],
      B64_ALPHABET[n & 63],
    );
    i += 3;
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const n = bytes[i] << 16;
    parts.push(B64_ALPHABET[(n >> 18) & 63], B64_ALPHABET[(n >> 12) & 63]);
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    parts.push(B64_ALPHABET[(n >> 18) & 63], B64_ALPHABET[(n >> 12) & 63], B64_ALPHABET[(n >> 6) & 63]);
  }
  return parts.join('');
}

function base64UrlDecode(str: string): Uint8Array | null {
  const len = str.length;
  if (len === 0 || len % 4 === 1) return null;
  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let o = 0;

  for (let i = 0; i < len; i += 4) {
    const c0 = str.charCodeAt(i);
    const c1 = str.charCodeAt(i + 1);
    const v0 = c0 < 128 ? B64_LOOKUP[c0] : -1;
    const v1 = c1 < 128 ? B64_LOOKUP[c1] : -1;
    if (v0 < 0 || v1 < 0) return null;

    const rem = len - i;
    if (rem === 2) {
      out[o++] = (v0 << 2) | (v1 >> 4);
    } else if (rem === 3) {
      const c2 = str.charCodeAt(i + 2);
      const v2 = c2 < 128 ? B64_LOOKUP[c2] : -1;
      if (v2 < 0) return null;
      out[o++] = (v0 << 2) | (v1 >> 4);
      out[o++] = ((v1 & 0x0f) << 4) | (v2 >> 2);
    } else {
      const c2 = str.charCodeAt(i + 2);
      const c3 = str.charCodeAt(i + 3);
      const v2 = c2 < 128 ? B64_LOOKUP[c2] : -1;
      const v3 = c3 < 128 ? B64_LOOKUP[c3] : -1;
      if (v2 < 0 || v3 < 0) return null;
      out[o++] = (v0 << 2) | (v1 >> 4);
      out[o++] = ((v1 & 0x0f) << 4) | (v2 >> 2);
      out[o++] = ((v2 & 0x03) << 6) | v3;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function trimTrailingNulls(arr: unknown[]): unknown[] {
  let end = arr.length;
  while (end > 0 && arr[end - 1] === null) end--;
  return end === arr.length ? arr : arr.slice(0, end);
}

function encodeBoolOpt(v: boolean | undefined): number | null {
  return v === undefined ? null : v ? 1 : 0;
}

function decodeBoolOpt(v: unknown): boolean | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (v === 1 || v === true) return true;
  if (v === 0 || v === false) return false;
  return 'invalid';
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function decodeNumOpt(v: unknown, min: number, max: number): number | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (!isFiniteNum(v) || v < min || v > max) return 'invalid';
  return v;
}

function decodeStrOpt(v: unknown, maxLen: number): string | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || v.length > maxLen) return 'invalid';
  return v;
}

function decodeDirOpt(v: unknown): 1 | -1 | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (v === 1 || v === -1) return v;
  return 'invalid';
}

function decodeEnumOpt<T>(v: unknown, table: readonly T[]): T | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= table.length) return 'invalid';
  return table[v];
}

function encodeEnumOpt<T>(v: T | undefined, table: readonly T[]): number | null {
  if (v === undefined) return null;
  const idx = table.indexOf(v);
  return idx >= 0 ? idx : null;
}

// ---------------------------------------------------------------------------
// V2 Metadata Encoders / Decoders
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

function encodeBiomes(biomes: BiomeRanges | undefined): unknown[] | null {
  if (!biomes) return null;
  return trimTrailingNulls([biomes.alpineX, biomes.ridgeX, biomes.blend ?? null]);
}

function decodeBiomes(raw: unknown): BiomeRanges | undefined | 'invalid' {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw) || raw.length < 2) return 'invalid';
  const alpineX = raw[0];
  const ridgeX = raw[1];
  const blend = decodeNumOpt(raw[2], 1, 2000);
  if (!isFiniteNum(alpineX) || !isFiniteNum(ridgeX) || blend === 'invalid') return 'invalid';
  const out: BiomeRanges = { alpineX, ridgeX };
  if (blend !== undefined) out.blend = blend;
  return out;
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
    if (!Array.isArray(raw[4]) || raw[4].length < 2 || !isFiniteNum(raw[4][0]) || !isFiniteNum(raw[4][1])) {
      return 'invalid';
    }
    out.cableCar = { x1: raw[4][0], x2: raw[4][1] };
  }
  return Object.keys(out).length > 0 ? out : undefined;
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

function encodeStory(story: CustomStoryDef | undefined): unknown[] | null {
  if (!story || Object.keys(story).length === 0) return null;
  return trimTrailingNulls([story.brief ?? null, story.epilogue ?? null, story.garyQuote ?? null]);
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
// Item Serialization / Validation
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

// ---------------------------------------------------------------------------
// Public Codec API
// ---------------------------------------------------------------------------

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

/** Extract the `?custom=...` parameter if `input` is a URL or query string; otherwise return the trimmed code. */
export function extractCustomParam(input: string): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';

  const matchIn = (segment: string): string | null => {
    const m = /(?:^|[?&])custom=([^&#\s]+)/i.exec(segment);
    if (!m) return null;
    try {
      return decodeURIComponent(m[1]).trim();
    } catch {
      return m[1].trim();
    }
  };

  const hashIdx = trimmed.indexOf('#');
  const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const qIdx = beforeHash.indexOf('?');

  if (qIdx >= 0) {
    const found = matchIn(beforeHash.slice(qIdx + 1));
    if (found !== null) return found;
  }
  if (/^custom=/i.test(beforeHash)) {
    const found = matchIn(beforeHash);
    if (found !== null) return found;
  }
  if (hashIdx >= 0) {
    const found = matchIn(trimmed.slice(hashIdx + 1));
    if (found !== null) return found;
  }
  return trimmed;
}

/** Build a shareable URL containing `?custom=<code>` while preserving other query parameters and hash fragments. */
export function buildCustomShareUrl(doc: CustomLevelDoc, baseUrl: string): string {
  const code = encodeCustomLevel(doc);
  const hashIdx = baseUrl.indexOf('#');
  const hash = hashIdx >= 0 ? baseUrl.slice(hashIdx) : '';
  const noHash = hashIdx >= 0 ? baseUrl.slice(0, hashIdx) : baseUrl;

  const qIdx = noHash.indexOf('?');
  const path = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
  const existingQuery = qIdx >= 0 ? noHash.slice(qIdx + 1) : '';

  const params = existingQuery
    ? existingQuery.split('&').filter((pair) => pair.length > 0 && !/^custom=/i.test(pair))
    : [];
  params.push(`custom=${encodeURIComponent(code)}`);

  return `${path}?${params.join('&')}${hash}`;
}

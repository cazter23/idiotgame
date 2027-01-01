import { LZ_MAX_MATCH, LZ_MIN_MATCH, LZ_WINDOW, MAX_DECOMPRESSED_BYTES } from './tables';

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;
}

// ---------------------------------------------------------------------------
// Pure-TS UTF-8
// ---------------------------------------------------------------------------

export function utf8Encode(str: string): Uint8Array {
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

export function utf8Decode(bytes: Uint8Array): string | null {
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

export function compressBytes(src: Uint8Array): Uint8Array {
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

export function decompressBytes(src: Uint8Array): Uint8Array | null {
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

export function base64UrlEncode(bytes: Uint8Array): string {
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

export function base64UrlDecode(str: string): Uint8Array | null {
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
// Tuple Opt Helpers
// ---------------------------------------------------------------------------

export function trimTrailingNulls(arr: unknown[]): unknown[] {
  let end = arr.length;
  while (end > 0 && arr[end - 1] === null) end--;
  return end === arr.length ? arr : arr.slice(0, end);
}

export function encodeBoolOpt(v: boolean | undefined): number | null {
  return v === undefined ? null : v ? 1 : 0;
}

export function decodeBoolOpt(v: unknown): boolean | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (v === 1 || v === true) return true;
  if (v === 0 || v === false) return false;
  return 'invalid';
}

export function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function decodeNumOpt(v: unknown, min: number, max: number): number | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (!isFiniteNum(v) || v < min || v > max) return 'invalid';
  return v;
}

export function decodeStrOpt(v: unknown, maxLen: number): string | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || v.length > maxLen) return 'invalid';
  return v;
}

export function decodeDirOpt(v: unknown): 1 | -1 | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (v === 1 || v === -1) return v;
  return 'invalid';
}

export function decodeEnumOpt<T>(v: unknown, table: readonly T[]): T | undefined | 'invalid' {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= table.length) return 'invalid';
  return table[v];
}

export function encodeEnumOpt<T>(v: T | undefined, table: readonly T[]): number | null {
  if (v === undefined) return null;
  const idx = table.indexOf(v);
  return idx >= 0 ? idx : null;
}

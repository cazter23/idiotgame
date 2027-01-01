import type { CustomLevelDoc } from '../custom-level';
import { encodeCustomLevel } from './encode';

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

// Portable single-file blueprint export/import built on the existing KGA1_/KGA2_ codec.

import { decodeCustomLevel, encodeCustomLevel } from '../sim/custom-codec';
import { normalizeCustomLevel, type CustomLevelDoc } from '../sim/custom-level';

export const BLUEPRINT_FILE_FORMAT = 'kga-blueprint';
export const BLUEPRINT_FILE_VERSION = 1;
export const MAX_BLUEPRINT_FILE_CHARS = 200_000;

export type BlueprintFileParseResult =
  | { ok: true; doc: CustomLevelDoc }
  | { ok: false; error: string };

export function makeBlueprintFilename(doc: CustomLevelDoc): string {
  const slug = (doc.name || 'blueprint')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `kga-${slug || 'blueprint'}.kga.json`;
}

export function exportBlueprintFileText(doc: CustomLevelDoc): string {
  const code = encodeCustomLevel(doc);
  return JSON.stringify(
    {
      format: BLUEPRINT_FILE_FORMAT,
      version: BLUEPRINT_FILE_VERSION,
      exportedAt: new Date().toISOString(),
      name: doc.name,
      ...(doc.author ? { author: doc.author } : {}),
      code,
    },
    null,
    2,
  );
}

export function parseBlueprintFile(raw: string): BlueprintFileParseResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'The blueprint file could not be read.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'The blueprint file is empty.' };
  }
  if (trimmed.length > MAX_BLUEPRINT_FILE_CHARS) {
    return { ok: false, error: 'This blueprint file is too large to import.' };
  }
  // Also accept a plain KGA1_/KGA2_ code saved directly in a text file.
  if (/^KGA[12]_/.test(trimmed)) {
    const decoded = decodeCustomLevel(trimmed);
    if (!decoded.ok) return { ok: false, error: `Invalid blueprint data: ${decoded.error}` };
    return { ok: true, doc: normalizeCustomLevel(decoded.doc) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'This is not a valid Field Architect blueprint file.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'This is not a valid Field Architect blueprint file.' };
  }
  const payload = parsed as Record<string, unknown>;
  if (payload.format !== BLUEPRINT_FILE_FORMAT) {
    return { ok: false, error: 'Unsupported file type — choose a Field Architect blueprint (.kga.json) file.' };
  }
  if (payload.version !== BLUEPRINT_FILE_VERSION) {
    return {
      ok: false,
      error: `Unsupported blueprint file version: ${String(payload.version ?? 'unknown')}.`,
    };
  }
  if (typeof payload.code !== 'string' || !payload.code.trim()) {
    return { ok: false, error: 'Blueprint file is missing its course data.' };
  }
  const decoded = decodeCustomLevel(payload.code);
  if (!decoded.ok) {
    return { ok: false, error: `Could not read blueprint data: ${decoded.error}` };
  }
  return { ok: true, doc: normalizeCustomLevel(decoded.doc) };
}

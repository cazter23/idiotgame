/**
 * Reads the plain-English comments out of src/sim/config.ts, so the tuning panel
 * can show them next to each slider (and a test can insist every number has one).
 *
 * It understands the layout config.ts uses: `export const GROUP = {`, nested
 * `name: {` blocks, and `key: number,` lines, each with a comment just above.
 * An optional `[min, max]` at the end of a comment sets the slider range.
 */
export interface KnobDoc {
  /** e.g. "POWERS.gust.radius" */
  path: string;
  /** The comment, without the range. */
  help: string;
  min?: number;
  max?: number;
}

export function parseConfigDocs(src: string): Map<string, KnobDoc> {
  const docs = new Map<string, KnobDoc>();
  const stack: string[] = [];
  let pending: string[] = [];
  let inBlockComment = false;

  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (inBlockComment || line.startsWith('/**') || line.startsWith('/*')) {
      const text = line.replace(/^\/\*\*?/, '').replace(/\*\/$/, '').replace(/^\*\s?/, '').trim();
      if (text) pending.push(text);
      inBlockComment = !line.endsWith('*/');
      continue;
    }
    if (line.startsWith('//')) continue; // file notes, not knob docs
    if (line === '') {
      pending = [];
      continue;
    }
    const group = line.match(/^export const (\w+) = \{$/);
    const nested = line.match(/^(\w+): \{$/);
    if (group || nested) {
      stack.push((group ?? nested)![1]);
      pending = [];
      continue;
    }
    if (line.startsWith('}')) {
      stack.pop();
      pending = [];
      continue;
    }
    const knob = line.match(/^(\w+):\s*(-?[\d.]+(?:e-?\d+)?|0x[\da-f]+),?$/i);
    if (knob && stack.length) {
      let help = pending.join(' ');
      let min: number | undefined;
      let max: number | undefined;
      const range = help.match(/\s*\[(-?[\d.]+),\s*(-?[\d.]+)\]\s*$/);
      if (range) {
        min = Number(range[1]);
        max = Number(range[2]);
        help = help.slice(0, range.index).trim();
      }
      const path = [...stack, knob[1]].join('.');
      docs.set(path, { path, help, min, max });
    }
    pending = [];
  }
  return docs;
}

/** Every number in a tuning object, as [path, the object holding it, key]. */
export function knobs(groups: Record<string, object>): [string, Record<string, number>, string][] {
  const out: [string, Record<string, number>, string][] = [];
  const walk = (prefix: string, obj: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'number') out.push([`${prefix}.${k}`, obj as Record<string, number>, k]);
      else if (v && typeof v === 'object') walk(`${prefix}.${k}`, v as Record<string, unknown>);
    }
  };
  for (const [name, g] of Object.entries(groups)) walk(name, g as Record<string, unknown>);
  return out;
}

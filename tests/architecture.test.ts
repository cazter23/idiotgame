// House rules from AGENTS.md that a test can enforce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TUNING } from '../src/sim/config';
import { knobs, parseConfigDocs } from '../src/ui/config-docs';

const SIM = join(import.meta.dirname, '../src/sim');
// Every .ts file under src/sim/, subfolders included (the hazards live in src/sim/hazards/).
const simFiles = readdirSync(SIM, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));

test('the simulation never imports three.js or touches the page', () => {
  for (const f of simFiles) {
    // Code only: comments are allowed to say "window".
    const code = readFileSync(join(SIM, f), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /from ['"]three/, `${f} imports three.js`);
    assert.doesNotMatch(code, /\b(window|document|localStorage|requestAnimationFrame)\.\w/, `${f} touches the page`);
  }
});

test('the simulation never uses Math.random (it uses the seeded sim.random)', () => {
  for (const f of simFiles) {
    const lines = readFileSync(join(SIM, f), 'utf8').split('\n');
    const bad = lines.filter((l) => l.includes('Math.random') && !l.includes('opts.seed') && !l.trim().startsWith('/'));
    assert.deepEqual(bad, [], `${f} uses Math.random`);
  }
});

test('every tuning number in config.ts has a plain-English comment (the tuning panel shows it)', () => {
  const docs = parseConfigDocs(readFileSync(join(SIM, 'config.ts'), 'utf8'));
  for (const [path, obj, key] of knobs(TUNING)) {
    const doc = docs.get(path);
    assert.ok(doc, `${path} is missing a /** comment */ in config.ts`);
    assert.ok(doc.help.length >= 10, `${path} needs a real explanation, not "${doc.help}"`);
    if (doc.min !== undefined && doc.max !== undefined) {
      const v = obj[key];
      assert.ok(doc.min <= v && v <= doc.max, `${path} = ${v} is outside its own range [${doc.min}, ${doc.max}]`);
    }
  }
});

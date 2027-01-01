// House rules from AGENTS.md that a test can enforce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TUNING } from '../src/sim/config';
import { knobs, parseConfigDocs } from '../src/ui/config-docs';

const ROOT = join(import.meta.dirname, '..');
const SIM = join(ROOT, 'src/sim');
const RENDER = join(ROOT, 'src/render');
// Every .ts file under src/sim/, subfolders included (the hazards live in src/sim/hazards/).
const simFiles = readdirSync(SIM, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function staticModuleSpecifiers(code: string): string[] {
  const specs: string[] = [];
  const importRe = /(?:^|\n)\s*import\s+(?:type\s+)?(?:[^;'"]*?\sfrom\s+)?['"]([^'"]+)['"]/g;
  const exportRe = /(?:^|\n)\s*export\s+(?:type\s+)?(?:\*|\{[^}]*\}|[^;'"]*?)\s+from\s+['"]([^'"]+)['"]/g;
  for (const match of code.matchAll(importRe)) specs.push(match[1]);
  for (const match of code.matchAll(exportRe)) specs.push(match[1]);
  return specs;
}

test('the simulation never imports three.js, other app layers, or touches the page', () => {
  const forbiddenLayer =
    /(?:from\s+|import\s*\(\s*)['"](?:\.\.\/)+(?:app|render|ui|editor|audio|community|cinematics)\//;
  for (const f of simFiles) {
    // Code only: comments are allowed to say "window".
    const code = stripComments(readFileSync(join(SIM, f), 'utf8'));
    assert.doesNotMatch(code, /from ['"]three/, `${f} imports three.js`);
    assert.doesNotMatch(code, forbiddenLayer, `${f} imports a forbidden app layer`);
    assert.doesNotMatch(code, /\b(window|document|localStorage|requestAnimationFrame)\.\w/, `${f} touches the page`);
    assert.doesNotMatch(code, /\bDate\.now\s*\(/, `${f} uses Date.now`);
    assert.doesNotMatch(code, /\bperformance\.now\s*\(/, `${f} uses performance.now`);
    assert.doesNotMatch(code, /\bfetch\s*\(/, `${f} calls fetch`);
    assert.doesNotMatch(code, /\bnavigator\.\w/, `${f} touches navigator`);
  }
});

test('the simulation never uses Math.random (it uses the seeded sim.random)', () => {
  for (const f of simFiles) {
    const lines = readFileSync(join(SIM, f), 'utf8').split('\n');
    const bad = lines.filter((l) => l.includes('Math.random') && !l.includes('opts.seed') && !l.trim().startsWith('/'));
    assert.deepEqual(bad, [], `${f} uses Math.random`);
  }
});

test('the renderer never imports from src/ui/', () => {
  const renderFiles = readdirSync(RENDER, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));
  for (const f of renderFiles) {
    const code = stripComments(readFileSync(join(RENDER, f), 'utf8'));
    assert.doesNotMatch(
      code,
      /(?:from\s+|import\s*\(\s*)['"](?:\.\.\/)+ui\//,
      `${f} imports src/ui/ (renderer must stay decoupled from DOM UI)`,
    );
  }
});

test('mountain view registries keep heavy *-view modules behind dynamic imports', () => {
  for (const file of ['mountain-views.ts', 'mountain-presentation.ts']) {
    const code = stripComments(readFileSync(join(RENDER, file), 'utf8'));
    const staticImports = staticModuleSpecifiers(code);
    const eagerViews = staticImports.filter((spec) => /(?:^|\/)[^/]*-view(?:\.ts)?$/.test(spec));
    assert.deepEqual(eagerViews, [], `${file} statically imports lazy view module(s): ${eagerViews.join(', ')}`);
  }
});

test('world-terrain and foreground scenery never import sim/levels/* or render/audacity/*', () => {
  for (const rel of ['world-terrain.ts', 'scenery/foreground.ts']) {
    const code = stripComments(readFileSync(join(RENDER, rel), 'utf8'));
    assert.doesNotMatch(
      code,
      /(?:from\s+|import\s*\(\s*)['"](?:\.\.\/)+sim\/levels\//,
      `${rel} must read per-mountain spans via MountainPresentation, not sim/levels/`,
    );
    assert.doesNotMatch(
      code,
      /(?:from\s+|import\s*\(\s*)['"](?:\.\.?\/)*audacity\//,
      `${rel} must not import render/audacity/ directly`,
    );
  }
});

test('render/audacity/* modules stay scoped out of unrelated render files', () => {
  const renderFiles = readdirSync(RENDER, { recursive: true })
    .map((f) => String(f).replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.ts'));
  // Pre-existing shared-helper consumers (studio/cast/porch/admissions) allowed until extracted from audacity/.
  const sharedHelperAllowlist = new Set(['ending-film.ts', 'ending-sets.ts', 'vignettes/props.ts']);
  for (const f of renderFiles) {
    if (f === 'audacity-view.ts' || f.startsWith('audacity/')) continue;
    const code = stripComments(readFileSync(join(RENDER, f), 'utf8'));
    const staticSpecs = staticModuleSpecifiers(code);
    const audacityImports = staticSpecs.filter((spec) => /(?:^|\/)audacity\//.test(spec));
    if (audacityImports.length === 0) continue;
    // Every audacity/* module other than the four shared helpers is heavy and must stay inside audacity-view.ts.
    const heavyImports = audacityImports.filter(
      (spec) => !/(?:^|\/)audacity\/(?:studio|cast|porch|admissions)(?:\.ts)?$/.test(spec),
    );
    assert.deepEqual(
      heavyImports,
      [],
      `${f} statically imports heavy Mt. Audacity module(s): ${heavyImports.join(', ')}`,
    );
    const allowedSharedConsumer = sharedHelperAllowlist.has(f) || f.startsWith('story/');
    assert.ok(
      allowedSharedConsumer,
      `${f} statically imports render/audacity/ outside audacity-view.ts: ${audacityImports.join(', ')}`,
    );
  }
});

test('story-runner keeps render/story/* and render/audacity/* behind dynamic imports', () => {
  const code = stripComments(readFileSync(join(import.meta.dirname, '..', 'src', 'app', 'story-runner.ts'), 'utf8'));
  const staticSpecs = staticModuleSpecifiers(code);
  const eagerStoryOrAudacity = staticSpecs.filter((spec) => /\/render\/(?:story|audacity)\//.test(spec));
  assert.deepEqual(
    eagerStoryOrAudacity,
    [],
    `story-runner.ts must load render/story/* and render/audacity/* dynamically: ${eagerStoryOrAudacity.join(', ')}`,
  );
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

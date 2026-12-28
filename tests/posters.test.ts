import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { GARY_SKINS } from '../src/sim/citations';
import { LEVELS, getLevel, type LevelEntry, type MountainPosterTheme } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { GARY_SKIN_META, getSkinSwatch } from '../src/sim/gary-skin-meta';
import { renderLevelPoster } from '../src/ui/level-posters';
import { renderSkinHatParts, renderSkinTileIcon } from '../src/ui/wardrobe-icons';
import { FakeElement, installFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const THEMES: readonly MountainPosterTheme[] = ['sunny', 'storm', 'glacier', 'volcano', 'desert', 'celestial'];

function entryFor(theme: MountainPosterTheme): LevelEntry {
  const entry = LEVELS.find((candidate) => candidate.posterTheme === theme);
  assert.ok(entry, `missing a level with posterTheme ${theme}`);
  return entry;
}

function hasClass(svg: string, cls: string): boolean {
  return new RegExp(`class="[^"]*\\b${cls}\\b`).test(svg);
}

function assertBalancedSvg(svg: string, label: string) {
  assert.ok(svg.startsWith('<svg'), `${label} should start with <svg`);
  assert.ok(svg.endsWith('</svg>'), `${label} should end with </svg>`);
  assert.ok(!svg.includes('NaN'), `${label} contains NaN`);
  assert.ok(!svg.includes('undefined'), `${label} contains undefined`);
  const clean = svg.replace(/<!--[\s\S]*?-->/g, '');
  const stack: string[] = [];
  const tagRe = /<(\/?)([a-zA-Z][\w:-]*)([^<>]*?)(\/?)>/g;
  let tagCount = 0;
  for (let match = tagRe.exec(clean); match; match = tagRe.exec(clean)) {
    tagCount++;
    const [, closing, name, , selfClosing] = match;
    if (closing) {
      const open = stack.pop();
      assert.equal(open, name, `${label}: mismatched closing </${name}>`);
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  assert.ok(tagCount > 20, `${label} should contain a full poster illustration`);
  assert.deepEqual(stack, [], `${label}: unclosed SVG tags`);
}

function foregroundPath(svg: string, label: string): string {
  const match = svg.match(/<path class="lp-foreground"[^>]*\bd="([^"]+)"/);
  assert.ok(match?.[1], `${label} should mark its foreground terrain path`);
  return match[1];
}

function treeTransforms(svg: string): string[] {
  return [...svg.matchAll(/<g class="lp-tree[^"]*" transform="([^"]+)"/g)].map((match) => match[1]);
}

test('every mountain has a distinct hand-built composition, terrain, trees and Gary pose', () => {
  assert.deepEqual(new Set(LEVELS.map((entry) => entry.posterTheme)), new Set(THEMES));

  const sunny = renderLevelPoster(entryFor('sunny'));
  const storm = renderLevelPoster(entryFor('storm'));
  const glacier = renderLevelPoster(entryFor('glacier'));
  const volcano = renderLevelPoster(entryFor('volcano'));
  const desert = renderLevelPoster(entryFor('desert'));
  const celestial = renderLevelPoster(entryFor('celestial'));

  // Signature landmarks + pose per mountain.
  for (const token of ['lp-marmot', 'lp-basecamp-sign', 'SUNNY', 'HEAVEN HR', 'lp-sun-rays', 'lp-pond-glint', 'lp-shrine', 'lp-rolling-boulder']) {
    assert.ok(sunny.includes(token), `Sunny Foothills poster should include ${token}`);
  }
  for (const token of ['lp-timber-mill', 'lp-saw-wheel', 'lp-timber-flume', 'lp-lookout-tower', 'lp-honey-bear', 'lp-lightning', 'lp-beehive', 'CONDEMNED']) {
    assert.ok(storm.includes(token), `Mt. Blunder poster should include ${token}`);
  }
  for (const token of ['lp-avalanche', 'lp-aurora', 'lp-slalom', 'lp-steam', 'lp-snowman', 'lp-nimbus-cushion', 'lp-ski-chute', 'lp-ski-lift', 'lp-ski-lodge', 'lp-glacier-lake']) {
    assert.ok(glacier.includes(token), `Mt. Wipeout poster should include ${token}`);
  }
  for (const token of ['lp-tether-halo', 'lp-chomper', 'lp-crumble-bridge', 'lp-steam', 'lp-lava-vent', 'lp-tiki-totem', 'lp-palm', 'HOT SOUP']) {
    assert.ok(volcano.includes(token), `Mt. Sizzle poster should include ${token}`);
  }
  for (const token of ['lp-sun-clock', 'lp-sundial', 'lp-hourglass', 'lp-mirror-beams', 'lp-sun-mirror', 'lp-chrono-slabs', 'lp-sphinx-marmot']) {
    assert.ok(desert.includes(token), `Mt. Mirage poster should include ${token}`);
  }
  for (const token of ['lp-pearly-gates', 'lp-sky-campus', 'lp-auditor', 'lp-rubber-stamp', 'lp-pneumatic-tube', 'lp-nervous-sun']) {
    assert.ok(celestial.includes(token), `Mt. Audacity poster should include ${token}`);
  }
  assert.equal(celestial.includes('lp-desert-column'), false, 'Mt. Audacity must not copy Mirage desert columns');
  assert.equal(celestial.includes('lp-celestial-column'), false, 'Mt. Audacity uses its own Art-Deco Pearly Gates framing');
  const celVariants = [0, 1, 2].map((variant) => renderLevelPoster(entryFor('celestial'), { variant }));
  assert.equal(new Set(celVariants).size, 3, 'Mt. Audacity should have 3 distinct celestial poster cameos');
  assert.ok(hasClass(sunny, 'lp-gary-pointing'), 'sunny should use the pointing pose');
  assert.ok(hasClass(storm, 'lp-gary-barrel'), 'storm should use the barrel-surfing pose');
  assert.ok(hasClass(glacier, 'lp-sled') && hasClass(glacier, 'lp-gary-sledding'), 'glacier should use the sledding pose');
  assert.ok(hasClass(volcano, 'lp-gary-swinging'), 'volcano should use its own swinging pose');
  assert.ok(hasClass(desert, 'lp-gary-clock'), 'desert should use its own clock-hanging pose');
  assert.ok(hasClass(celestial, 'lp-gary-floating'), 'celestial should use its own zero-G floating pose');
  assert.equal(hasClass(storm, 'lp-gary-windy'), false, 'Mt. Blunder should use its own barrel pose, not recycled windy pose');
  assert.equal(hasClass(desert, 'lp-gary-vaulting'), false, 'Mt. Mirage should use its own clock-hanging pose, not old vaulting pose');
  assert.equal(hasClass(celestial, 'lp-gary-pointing'), false);
  assert.equal(hasClass(celestial, 'lp-pine'), false);
  assert.equal(hasClass(celestial, 'lp-palm'), false);
  assert.equal(hasClass(volcano, 'lp-gary-pointing'), false);
  assert.equal(hasClass(desert, 'lp-gary-pointing'), false, 'Mt. Mirage must not reuse Sunny Foothills pointing pose');
  assert.equal(hasClass(volcano, 'lp-pine'), false, 'Mt. Sizzle should use tropical palms, not alpine pines');
  assert.equal(hasClass(desert, 'lp-pine'), false, 'Mt. Mirage must not reuse alpine pines');
  assert.equal(hasClass(desert, 'lp-palm'), false, 'Mt. Mirage must not reuse Mt. Sizzle coconut palms');
  assert.equal(hasClass(sunny, 'lp-sled'), false);
  assert.equal(hasClass(storm, 'lp-sled'), false);
  assert.equal(hasClass(glacier, 'lp-gary-pointing'), false);
  assert.equal(hasClass(sunny, 'lp-gary-windy'), false);

  for (const [theme, svg] of [['sunny', sunny], ['storm', storm], ['glacier', glacier], ['volcano', volcano], ['desert', desert], ['celestial', celestial]] as const) {
    assertBalancedSvg(svg, theme);
    assert.equal(svg.includes('NaN'), false);
  }

  const foregrounds = [sunny, storm, glacier, volcano, desert, celestial].map((svg, i) => foregroundPath(svg, THEMES[i]));
  assert.equal(new Set(foregrounds).size, THEMES.length, 'foreground terrain paths must be unique per mountain');

  const treeSets = [sunny, storm, glacier, volcano].map(treeTransforms);
  for (const [index, trees] of treeSets.entries()) {
    assert.ok(trees.length >= 3, `${THEMES[index]} should include framing trees`);
  }
  const desertMirrors = [...desert.matchAll(/<g class="lp-sun-mirror" transform="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(desertMirrors.length >= 2, 'desert should feature pivoted bronze mirrors redirecting solar beams');
  for (let i = 0; i < treeSets.length; i++) {
    for (let j = i + 1; j < treeSets.length; j++) {
      const shared = treeSets[i].filter((placement) => treeSets[j].includes(placement));
      assert.deepEqual(shared, [], `${THEMES[i]} and ${THEMES[j]} must not share tree placements`);
    }
  }
});

test('shared hat parts stay pixel-identical inside wardrobe tiles and every skin renders on every poster', () => {
  const skinIds = GARY_SKINS.map((skin) => skin.id);
  assert.ok(skinIds.length >= 14, 'expected at least the core wardrobe skins');

  for (const skin of GARY_SKINS) {
    const meta = GARY_SKIN_META[skin.id];
    const swatch = getSkinSwatch(skin.id);
    const parts = renderSkinHatParts(meta.hatIcon, swatch);
    assert.ok(parts.length > 0 && !parts.includes('<svg') && !parts.includes('</svg>'), skin.id);
    assert.ok(renderSkinTileIcon(meta.hatIcon, swatch).includes(parts), `${skin.id} tile should wrap the shared parts`);
  }

  for (const theme of THEMES) {
    const entry = entryFor(theme);
    assert.equal(renderLevelPoster(entry), renderLevelPoster(entry, { skinId: 'classic' }), 'opts should be optional');
    for (const skin of GARY_SKINS) {
      const swatch = getSkinSwatch(skin.id);
      const svg = renderLevelPoster(entry, { skinId: skin.id });
      assertBalancedSvg(svg, `${theme}/${skin.id}`);
      assert.match(svg, new RegExp(`data-skin="${skin.id}"`));
      for (const color of [swatch.hat, swatch.shirt, swatch.shorts, swatch.accent]) {
        assert.ok(svg.includes(color), `${theme}/${skin.id} should use swatch colour ${color}`);
      }
    }
  }
});

test('Sunset Sprint adds the crest ribbon and sky speed-lines only in sprint mode', () => {
  for (const theme of THEMES) {
    const entry = entryFor(theme);
    const casual = renderLevelPoster(entry, { mode: 'casual' });
    const sprint = renderLevelPoster(entry, { mode: 'sprint' });
    assertBalancedSvg(sprint, `${theme}/sprint`);
    assert.ok(hasClass(sprint, 'lp-sprint-crest'));
    assert.ok(hasClass(sprint, 'lp-sprint-streaks'));
    assert.ok(sprint.includes('SUNSET SPRINT'));
    assert.equal(sprint.includes('lp-sprint-streaks'), true);

    assert.equal(hasClass(casual, 'lp-sprint-crest'), false);
    assert.equal(hasClass(casual, 'lp-sprint-streaks'), false);
    assert.equal(casual.includes('SUNSET SPRINT'), false);
    assert.notEqual(sprint, casual);
  }
});

test('postcard variants 0, 1 and 2 cycle distinct sky cameos and stamp data-variant', () => {
  for (const theme of THEMES) {
    const entry = entryFor(theme);
    const outputs = [0, 1, 2].map((variant) => renderLevelPoster(entry, { variant }));
    assert.equal(new Set(outputs).size, 3, `${theme} variants should be distinct`);
    for (const [variant, svg] of outputs.entries()) {
      assertBalancedSvg(svg, `${theme}/variant-${variant}`);
      assert.match(svg, new RegExp(`data-variant="${variant}"`));
    }
    if (theme === 'celestial') {
      assert.ok(hasClass(outputs[0], 'lp-celestial-blimp'));
      assert.ok(hasClass(outputs[1], 'lp-celestial-marmot'));
      assert.ok(hasClass(outputs[2], 'lp-celestial-forms'));
    } else if (theme === 'sunny') {
      assert.ok(hasClass(outputs[0], 'lp-variant-birds'));
      assert.ok(hasClass(outputs[1], 'lp-variant-motes'));
      assert.ok(outputs[1].includes('lp-variant-hawk'));
      assert.ok(hasClass(outputs[2], 'lp-variant-scorecard'));
      assert.ok(outputs[2].includes('10!'));
    } else if (theme === 'storm') {
      assert.ok(hasClass(outputs[0], 'lp-blunder-marmot-inspector'));
      assert.ok(hasClass(outputs[1], 'lp-blunder-bee-heist'));
      assert.ok(hasClass(outputs[2], 'lp-blunder-mill-bear'));
    } else if (theme === 'glacier') {
      assert.ok(hasClass(outputs[0], 'lp-wipeout-judge-marmot'));
      assert.ok(outputs[0].includes('2/10'));
      assert.ok(hasClass(outputs[1], 'lp-wipeout-fleeing-snowman'));
      assert.ok(hasClass(outputs[2], 'lp-wipeout-ice-cube'));
    } else if (theme === 'volcano') {
      assert.ok(hasClass(outputs[0], 'lp-sizzle-spa-marmot'));
      assert.ok(hasClass(outputs[1], 'lp-sizzle-towel-bird'));
      assert.ok(hasClass(outputs[2], 'lp-sizzle-rubber-duck'));
    } else {
      assert.ok(hasClass(outputs[0], 'lp-mirage-scarab'));
      assert.ok(hasClass(outputs[1], 'lp-mirage-sarcophagus'));
      assert.ok(hasClass(outputs[2], 'lp-mirage-mini-hourglass'));
    }
  }
});

test('new poster animations live under .level-loading and respect reduced motion', () => {
  const css = readFileSync(new URL('../src/ui/level-loading.css', import.meta.url), 'utf8');
  for (const cls of ['lp-marmot', 'lp-cable-car', 'lp-gale-streak', 'lp-aurora', 'lp-steam', 'lp-sled']) {
    assert.match(
      css,
      new RegExp(`\\.level-loading \\.${cls} \\{[^}]*animation:`),
      `.${cls} animation should be scoped under .level-loading`,
    );
  }
  assert.match(css, /#game\.reduced-motion \.level-loading \*[\s\S]*?animation:\s*none !important/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation:\s*none !important/);
});

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  return found;
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  return found;
}

test('LevelLoadingOverlay passes equipped skin, sprint mode and deterministic or cycling variants', async () => {
  const dom = installFakeDom();
  try {
    const { LevelLoadingOverlay } = await import('../src/ui/level-loading');
    const entry = getLevel('mt-wipeout')!;

    const container = new FakeElement('div');
    const explicit = new LevelLoadingOverlay(container as unknown as HTMLElement, {
      entry,
      isReducedMotion: () => true,
      onDeploy: () => {},
      mode: 'sprint',
      modifiers: {},
      skinId: 'wizard',
      posterVariant: 2,
    });
    const explicitRoot = explicit.root as unknown as FakeElement;
    const layer = byClass(explicitRoot, 'll-poster-layer');
    assert.ok(layer);
    assert.match(layer.innerHTML, /data-skin="wizard"/);
    assert.match(layer.innerHTML, /data-variant="2"/);
    assert.match(layer.innerHTML, /SUNSET SPRINT/);
    for (const color of Object.values(getSkinSwatch('wizard'))) {
      assert.ok(layer.innerHTML.includes(color));
    }
    explicit.dispose();

    const variants: number[] = [];
    for (let i = 0; i < 3; i++) {
      const overlay = new LevelLoadingOverlay(container as unknown as HTMLElement, {
        entry: getLevel('tutorial')!,
        isReducedMotion: () => true,
        onDeploy: () => {},
      });
      const root = overlay.root as unknown as FakeElement;
      const poster = byClass(root, 'll-poster-layer')!;
      const match = poster.innerHTML.match(/data-variant="(\d)"/);
      assert.ok(match?.[1], 'overlay poster should stamp data-variant');
      variants.push(Number(match[1]));
      overlay.dispose();
    }
    assert.equal(variants[1], (variants[0] + 1) % 3);
    assert.equal(variants[2], (variants[1] + 1) % 3);
    assert.equal(new Set(variants).size, 3);
  } finally {
    dom.restore();
  }
});

test('Pause hands the equipped Wardrobe skin to the loading poster', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const { CareerStore } = await import('../src/ui/career-store');
    const { SettingsStore } = await import('../src/ui/settings');
    const career = new CareerStore();
    career.unlockAll();
    assert.equal(career.equipSkin('tourist'), true);

    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const container = new FakeElement('div');
    new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: async (_selected, _levelId, onProgress) => {
          onProgress(100, 3);
        },
        onDeploy: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      undefined,
      career,
    );

    const title = byClass(container, 'title-view');
    assert.ok(title);
    byText(title, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view');
    assert.ok(levels);
    byText(levels, 'button', `Climb ${getLevel('tutorial')!.name}`)!.trigger('click');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    const overlay = byClass(container, 'level-loading');
    assert.ok(overlay);
    const layer = byClass(overlay, 'll-poster-layer');
    assert.ok(layer);
    assert.match(layer.innerHTML, /data-skin="tourist"/);
    for (const color of Object.values(getSkinSwatch('tourist'))) {
      assert.ok(layer.innerHTML.includes(color), `tourist poster should use swatch colour ${color}`);
    }
  } finally {
    dom.restore();
  }
});

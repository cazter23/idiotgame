import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { challengeIcon, mountainPoster } from '../src/ui/art';
import { challenges } from '../src/ui/challenges';
import { dispatchWatermark, hazardBadgeIcon, renderLevelPoster } from '../src/ui/level-posters';
import { LEVELS, getLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import {
  LAST_LEVEL_STORAGE_KEY,
  LAST_MODE_STORAGE_KEY,
  LAST_SPRINT_OFFICIAL_STORAGE_KEY,
  defaultSelectedMode,
  defaultSprintOfficial,
  parseSavedMode,
  parseSavedSprintOfficial,
} from '../src/ui/level-select';
import { RunSummary } from '../src/ui/run-summary';
import { CareerStore } from '../src/ui/career-store';
import { SettingsStore } from '../src/ui/settings';
import { FakeElement, installFakeDom } from './fake-dom';

function unlockedCareer() {
  const career = new CareerStore();
  career.unlockAll();
  return career;
}

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const flushAsync = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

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

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) found.push(node);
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

function modeButton(root: FakeElement, mode: string): FakeElement {
  const found = allByClass(root, 'mode-btn').find((button) => button.dataset.mode === mode);
  assert.ok(found, `missing mode button ${mode}`);
  return found;
}

function officialButton(root: FakeElement, official: string): FakeElement {
  const found = allByClass(root, 'official-btn').find((button) => button.dataset.official === official);
  assert.ok(found, `missing official button ${official}`);
  return found;
}

async function openMountains(opts: { unlockAll?: boolean } = {}) {
  const dom = installFakeDom();
  const { Pause } = await import('../src/ui/pause');
  const store = new SettingsStore(false);
  const career = opts.unlockAll ? unlockedCareer() : new CareerStore();
  const container = new FakeElement('div');
  const cues: string[] = [];
  new Pause(
    container as unknown as HTMLElement,
    () => { throw new Error('sim not needed while browsing menus'); },
    store,
    {
      onCue: (cue) => { cues.push(cue); },
      onChange: () => {},
      tuning: false,
      onStart: () => {},
      onRestart: () => {},
      onNextLevel: () => {},
      onTitle: () => {},
    },
    true,
    null,
    career,
  );
  const menu = byClass(container, 'pause-menu');
  assert.ok(menu);
  assert.equal(menu.dataset.view, 'title');
  assert.equal(menu.classList.contains('title-reentry'), false);
  const titleView = byClass(container, 'title-view');
  assert.ok(titleView);
  const startTitle = byText(titleView, 'button', 'Start climb');
  assert.ok(startTitle);
  startTitle.trigger('click');
  assert.equal(menu.dataset.view, 'levels');
  const levelsView = byClass(container, 'levels-view');
  const challengeView = byClass(container, 'challenge-view');
  assert.ok(levelsView);
  assert.ok(challengeView);
  return { dom, menu, cues, levelsView, challengeView };
}

test('mountain posters include ambient life classes without altering SVG transforms', () => {
  for (const entry of LEVELS) {
    const poster = mountainPoster(entry);
    assert.match(poster, /class="poster-clouds"/);
    assert.match(poster, /class="poster-pennant"/);
    assert.match(poster, /<g transform="translate\(79 49\)">\s*<g class="poster-emblem">/);
    assert.match(poster, /<\/g>\s*<\/g>\s*<path fill="#[0-9a-f]{6}" stroke="none"/);
  }
  assert.equal(getLevel('tutorial')?.danger, 1);
  assert.equal(getLevel('mt-blunder')?.danger, 3);
});

test('challengeIcon draws a custom 40×40 emblem for every assignment', () => {
  const rendered = challenges.map(([key]) => challengeIcon(key));
  for (const svg of rendered) {
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.endsWith('</svg>'));
    assert.match(svg, /viewBox="0 0 40 40"/);
    assert.match(svg, /#141a32/);
    assert.ok((svg.match(/<(?:path|circle|ellipse|rect)\b/g) ?? []).length >= 3);
  }
  assert.equal(new Set(rendered).size, challenges.length);
});

test('Pick a Mountain renders danger pips, trail markers and syncs selection', async () => {
  const { dom, levelsView } = await openMountains();
  try {
    const map = byClass(levelsView, 'expedition-map');
    const dots = byClass(levelsView, 'level-dots');
    assert.ok(map);
    assert.ok(dots);
    const dotNodes: FakeElement[] = dots.children;
    assert.ok(map.contains(dots));
    assert.equal(dotNodes.length, LEVELS.length);
    for (const [index, entry] of LEVELS.entries()) {
      const dot: FakeElement = dotNodes[index];
      assert.equal(dot.tag, 'button');
      assert.equal(dot.textContent, entry.name);
      assert.equal(dot.getAttribute('aria-label'), `Select ${entry.name}`);
    }

    const cards = allByClass(levelsView, 'level-card');
    assert.equal(cards.length, LEVELS.length);
    for (const entry of LEVELS) {
      const card = cards.find((node) => node.dataset.levelId === entry.id);
      assert.ok(card);
      const chips = allByClass(card, 'level-danger');
      if (!entry.danger) {
        assert.equal(chips.length, 0);
        continue;
      }
      assert.equal(chips.length, 1);
      assert.equal(chips[0].getAttribute('aria-label'), `Danger ${entry.danger} of 3`);
      const pips = chips[0].children.filter((node) => node.classList.contains('danger-pip'));
      assert.equal(pips.length, 3);
      assert.equal(pips.filter((pip) => pip.classList.contains('is-on')).length, entry.danger);
    }

    const selectedCard = cards.find((card) => card.classList.contains('is-selected'));
    assert.ok(selectedCard);
    const previousId = selectedCard.dataset.levelId;
    const target = LEVELS.find((entry) => entry.id !== previousId);
    assert.ok(target);
    const targetDot = dotNodes.find((dot) => dot.getAttribute('aria-label') === `Select ${target.name}`);
    assert.ok(targetDot);
    targetDot.trigger('click');

    const targetCard = cards.find((card) => card.dataset.levelId === target.id);
    assert.ok(targetCard);
    assert.equal(targetCard.classList.contains('is-selected'), true);
    assert.equal(selectedCard.classList.contains('is-selected'), false);
    assert.equal(targetDot.classList.contains('is-selected'), true);
    assert.equal(targetDot.getAttribute('aria-current'), 'true');
    for (const dot of dotNodes) {
      if (dot !== targetDot) {
        assert.equal(dot.classList.contains('is-selected'), false);
        assert.equal(dot.getAttribute('aria-current'), null);
      }
    }

    const modBar = byClass(levelsView, 'level-modifiers');
    const modLabel = byClass(levelsView, 'level-mod-label');
    const summary = byClass(levelsView, 'level-mod-summary');
    assert.ok(modBar);
    assert.ok(modLabel);
    assert.ok(summary);
    assert.equal(modBar.dataset.tier, '0');
    assert.equal(modLabel.textContent, 'Standard climb');
    assert.equal(modLabel.hidden, true);
    assert.equal(byClass(modBar, 'challenge-meter')?.hidden, true);
    assert.equal(summary.children.length, 0);
    assert.equal(summary.textContent, '');
  } finally {
    dom.restore();
  }
});

test('Editing the kit keeps the selected mountain and Back restores its map', async () => {
  const { dom, levelsView } = await openMountains();
  try {
    const marker = allByClass(levelsView, 'level-dot').at(-1)!;
    marker.click();
    const map = byClass(levelsView, 'expedition-map')!;
    const kit = byClass(levelsView, 'loadout-bar')!;
    assert.equal(kit.hidden, true);
    byClass(levelsView, 'kit-toggle')!.click();
    assert.equal(map.hidden, true);
    assert.equal(kit.hidden, false);
    byText(levelsView, 'button', 'Back')!.click();
    assert.equal(map.hidden, false);
    assert.equal(kit.hidden, true);
    assert.equal(marker.getAttribute('aria-current'), 'true');
    assert.equal(allByClass(levelsView, 'level-card').filter(c => !c.hidden).length, 1);
  } finally {
    dom.restore();
  }
});

test('Loadout chips show compact slot badges, expose keybinds in title, and swap Slot 1 & Slot 2 cleanly', async () => {
  const { dom, levelsView } = await openMountains({ unlockAll: true });
  try {
    const bar = byClass(levelsView, 'loadout-bar');
    assert.ok(bar);
    assert.ok(byText(bar, 'span', 'Powers'));
    const chips = allByClass(bar, 'loadout-chip');
    const gust = chips.find((chip) => chip.dataset.loadoutPower === 'gust');
    const earth = chips.find((chip) => chip.dataset.loadoutPower === 'earth');
    const boulder = chips.find((chip) => chip.dataset.loadoutPower === 'boulder');
    const nimbus = chips.find((chip) => chip.dataset.loadoutPower === 'nimbus');
    assert.ok(gust && earth && boulder && nimbus);
    assert.equal(gust.classList.contains('is-locked'), true);
    assert.equal(gust.textContent, 'Gust');
    assert.doesNotMatch(gust.textContent, /Drag|SLOT/);

    const badgeOf = (chip: FakeElement) => byClass(chip, 'loadout-slot-badge')!;
    assert.equal(badgeOf(earth).textContent, '1');
    assert.equal(badgeOf(boulder).textContent, '2');
    assert.equal(badgeOf(nimbus).hidden, true);
    assert.match(earth.title, /Right-click/);
    assert.match(earth.title, /Q/);
    assert.match(boulder.title, /F \/ Space/);

    earth.trigger('click');
    assert.equal(earth.classList.contains('is-swap-ready'), true);
    assert.equal(badgeOf(earth).textContent, 'Swap');

    boulder.trigger('click');
    assert.equal(badgeOf(boulder).textContent, '1');
    assert.equal(badgeOf(earth).textContent, '2');
    assert.match(boulder.title, /Right-click/);
    assert.match(boulder.title, /Q/);
    assert.match(earth.title, /F \/ Space/);

    nimbus.trigger('click');
    assert.equal(badgeOf(earth).textContent, '1');
    assert.equal(badgeOf(nimbus).textContent, '2');
    assert.equal(badgeOf(nimbus).hidden, false);
    assert.equal(badgeOf(boulder).hidden, true);
    assert.match(earth.title, /Right-click/);
    assert.match(nimbus.title, /F \/ Space/);
  } finally {
    dom.restore();
  }
});

test('pause shortcut help HTML-escapes malicious keybind strings', async () => {
  const { keycapsHtml, renderPauseHelp } = await import('../src/ui/pause/pause-dom');
  const { defaultSettings } = await import('../src/ui/settings');
  const dom = installFakeDom();
  try {
    assert.equal(keycapsHtml('<'), '<kbd class="kbd-cap">&lt;</kbd>');
    const settings = defaultSettings(false);
    settings.keybinds = { ...settings.keybinds, earth: '<', boulder: '&' };
    const help = new FakeElement('div');
    renderPauseHelp(
      { mode: 'casual', loadout: ['gust', 'earth', 'boulder'] } as never,
      settings,
      false,
      help as unknown as HTMLElement,
      null,
    );
    assert.match(help.innerHTML, /&lt;/);
    assert.match(help.innerHTML, /&amp;/);
    assert.ok(!help.innerHTML.includes('<kbd class="kbd-cap"><'), 'raw keybind markup must be escaped');
    assert.ok(!help.innerHTML.includes('<kbd class="kbd-cap">&</kbd>'), 'raw ampersand keybind must be escaped');
  } finally {
    dom.restore();
  }
});

test('title re-entry uses the quick fade class after leaving the title screen', async () => {
  const { dom, menu, levelsView } = await openMountains();
  try {
    assert.equal(menu.classList.contains('title-reentry'), false);
    const back = byText(levelsView, 'button', 'Back');
    assert.ok(back);
    back.trigger('click');
    assert.equal(menu.dataset.view, 'title');
    assert.equal(menu.classList.contains('title-reentry'), true);

    const titleView = byClass(menu, 'title-view');
    assert.ok(titleView);
    const start = byText(titleView, 'button', 'Start climb');
    assert.ok(start);
    start.trigger('click');
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(menu.classList.contains('title-reentry'), false);
    back.trigger('click');
    assert.equal(menu.dataset.view, 'title');
    assert.equal(menu.classList.contains('title-reentry'), true);
  } finally {
    dom.restore();
  }
});

test('P only resumes a climb when levels/challenges were opened mid-climb, not from Title', async () => {
  const { dom, menu, levelsView, challengeView } = await openMountains();
  try {
    // Opened from Title: the world is not built, so P must not switch to 'running'.
    dom.dispatchWindow('keydown', { key: 'p' });
    assert.equal(menu.dataset.view, 'levels');

    byClass(levelsView, 'level-mod-btn')!.trigger('click');
    assert.equal(menu.dataset.view, 'challenges');
    dom.dispatchWindow('keydown', { key: 'p' });
    assert.equal(menu.dataset.view, 'challenges');
    assert.ok(challengeView);
  } finally {
    dom.restore();
  }

  const midClimbDom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const container = new FakeElement('div');
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
      null,
      unlockedCareer(),
    );
    midClimbDom.dispatchWindow('keydown', { key: 'p' });
    assert.equal(pause.paused, true);
    byText(byClass(container, 'pause-view')!, 'button', 'Mountains')!.trigger('click');
    assert.equal(byClass(container, 'pause-menu')!.dataset.view, 'levels');
    midClimbDom.dispatchWindow('keydown', { key: 'p' });
    assert.equal(pause.paused, false);
    assert.equal(byClass(container, 'pause-menu')!.dataset.view, '');
  } finally {
    midClimbDom.restore();
  }
});

test('renderLevelPoster generates unique full-bleed SVG posters for every mountain', () => {
  for (const entry of LEVELS) {
    const svg = renderLevelPoster(entry);
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.endsWith('</svg>'));
    assert.match(svg, /preserveAspectRatio="xMidYMid slice"/);
    assert.match(svg, new RegExp(`id="lp-sky-${entry.id}"`));
    assert.ok(svg.includes(entry.name.toUpperCase()));
  }
  assert.match(renderLevelPoster(getLevel('tutorial')!), /lp-sun-rays/);
  assert.match(renderLevelPoster(getLevel('tutorial')!), /lp-pond-glint/);
  assert.match(renderLevelPoster(getLevel('mt-blunder')!), /lp-lightning/);
  assert.match(renderLevelPoster(getLevel('mt-blunder')!), /lp-beehive/);
});

test('hazardBadgeIcon draws text-free 14×14 warning stickers for every known hazard plus a fallback', () => {
  const names = ['Pond', 'Bear', 'Chasm', 'Boulders', 'Storm', 'Bees', 'Goats', 'Ice'];
  const icons = names.map((name) => hazardBadgeIcon(name));
  for (const [index, svg] of icons.entries()) {
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.endsWith('</svg>'));
    assert.match(svg, /viewBox="0 0 14 14"/);
    assert.match(svg, /class="ll-hazard-icon"/);
    assert.ok(!svg.includes('<text'), `${names[index]} icon must not contain <text>`);
  }
  assert.equal(new Set(icons).size, names.length);
  assert.equal(hazardBadgeIcon('pond'), icons[0]);
  const fallback = hazardBadgeIcon('Marmot Stampede');
  assert.match(fallback, /viewBox="0 0 14 14"/);
  assert.ok(!fallback.includes('<text'));
  assert.ok(!icons.includes(fallback));
  const watermark = dispatchWatermark();
  assert.ok(watermark.startsWith('<svg'));
  assert.match(watermark, /aria-hidden="true"/);
});

test('Pause shows the travel-poster loading screen, blocks dismiss until ready, and deploys on input', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const cues: string[] = [];
    const changes: Array<{ paused: boolean; audioMode: string }> = [];
    const prepared: Array<{ selected: Record<string, boolean>; levelId: string }> = [];
    let deployed = 0;
    let restarted = 0;
    let resolvePrepare!: () => void;
    let reportProgress!: (pct: number, stage: number) => void;

    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      // Reduced motion keeps overlay dismissal synchronous in the fake DOM.
      new SettingsStore(true),
      {
        onCue: (cue) => { cues.push(cue); },
        onChange: (paused, audioMode) => { changes.push({ paused, audioMode }); },
        tuning: false,
        onStart: () => {},
        onPrepareLevel: (selected, levelId, onProgress) => {
          prepared.push({ selected: { ...selected }, levelId });
          reportProgress = onProgress;
          return new Promise<void>((resolve) => { resolvePrepare = resolve; });
        },
        onDeploy: () => { deployed++; },
        onRestart: () => { restarted++; },
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );

    const menu = byClass(container, 'pause-menu');
    assert.ok(menu);
    const title = byClass(container, 'title-view');
    assert.ok(title);
    byText(title, 'button', 'Start climb')!.trigger('click');
    assert.equal(menu.dataset.view, 'levels');

    const levels = byClass(container, 'levels-view');
    assert.ok(levels);
    byText(levels, 'button', `Climb ${getLevel('tutorial')!.name}`)!.trigger('click');
    await flushAsync();

    // Loading overlay opens with mountain story metadata and progress bar.
    const overlay = byClass(container, 'level-loading');
    assert.ok(overlay);
    assert.equal(pause.isLoading, true);
    assert.equal(pause.paused, true);
    assert.equal(pause.audioMode, 'menu');
    assert.equal(pause.canRestart, false);
    assert.equal(menu.dataset.view, '');
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].levelId, 'tutorial');

    const entry = getLevel('tutorial')!;
    const caseFile = entry.caseFile!;
    const slip = byClass(overlay, 'll-slip');
    const code = byClass(overlay, 'll-code');
    assert.ok(slip && code);
    assert.equal(overlay.dataset.theme, entry.posterTheme);
    assert.equal(code.textContent, caseFile.code);
    assert.equal(code.parentNode, slip, 'case code should be a folder tab fixed to the slip');
    const watermark = byClass(overlay, 'll-watermark');
    assert.ok(watermark);
    assert.equal(watermark.getAttribute('aria-hidden'), 'true');
    assert.match(watermark.innerHTML, /<svg/);
    const stamp = byClass(overlay, 'll-stamp');
    assert.ok(stamp);
    assert.equal(stamp.hidden, true);
    assert.ok(stamp.innerHTML.includes('APPROVED'));
    assert.equal(byClass(overlay, 'll-title')?.textContent, entry.name);
    assert.equal(byClass(overlay, 'll-brief')?.textContent, caseFile.brief);
    assert.ok(byClass(overlay, 'll-quote-text')?.textContent.includes(caseFile.garyQuote));
    assert.deepEqual(
      allByClass(overlay, 'll-hazard-chip').map((chip) => chip.textContent),
      [...caseFile.hazards],
    );
    // Left column owns the mountain dossier and forecast; right column owns the dispatch ticket.
    const story = byClass(overlay, 'll-story');
    const dispatch = byClass(overlay, 'll-dispatch');
    const hazards = byClass(overlay, 'll-hazards');
    const loadoutRow = byClass(overlay, 'll-loadout-row');
    const footer = byClass(overlay, 'll-footer');
    assert.ok(story && dispatch && hazards && loadoutRow && footer);
    assert.equal(story.contains(hazards), true, 'forecast belongs in the mountain dossier');
    assert.equal(dispatch.contains(hazards), false, 'forecast should not sit in the dispatch stub');
    assert.equal(dispatch.contains(loadoutRow), true, 'equipped kit belongs in the dispatch stub');
    assert.equal(dispatch.contains(footer), true, 'progress and deploy controls belong in the dispatch stub');
    for (const removed of ['ll-brand', 'll-alt-chip', 'll-sprint-tips']) {
      assert.equal(byClass(overlay, removed), null, `${removed} should be removed`);
    }
    const bar = byClass(overlay, 'll-bar');
    const progressWrap = byClass(overlay, 'll-progress-wrap');
    const deployWrap = byClass(overlay, 'll-deploy-wrap');
    const deployBtn = byClass(overlay, 'll-deploy-btn');
    assert.ok(bar && progressWrap && deployWrap && deployBtn);
    assert.ok(byClass(overlay, 'll-bar-rider'));
    assert.equal(bar.getAttribute('role'), 'progressbar');
    assert.equal(progressWrap.hidden, false);
    assert.equal(deployWrap.hidden, true);

    // Progress updates status line and aria-valuenow.
    reportProgress(52, 1);
    assert.equal(bar.getAttribute('aria-valuenow'), '52');
    assert.equal(bar.style['--ll-pct'], '52%');
    assert.equal(byClass(overlay, 'll-status')?.textContent, caseFile.loadLines[1]);

    // Dismiss input is ignored while still loading (< 100%).
    overlay.trigger('click');
    deployBtn.trigger('click');
    dom.dispatchWindow('keydown', { key: ' ' });
    dom.dispatchWindow('keydown', { key: 'Enter' });
    assert.equal(deployed, 0);
    assert.equal(pause.isLoading, true);
    assert.equal(overlay.parentNode, container);

    // Finishing preparation reveals Deploy and plays the stamp cue.
    cues.length = 0;
    resolvePrepare();
    await Promise.resolve();
    assert.equal(progressWrap.hidden, true);
    assert.equal(deployWrap.hidden, false);
    assert.equal(overlay.classList.contains('is-ready'), true);
    assert.equal(stamp.hidden, false, 'APPROVED stamp should reveal when ready');
    assert.deepEqual(cues, ['stamp']);
    assert.equal(pause.isLoading, true);

    // Clicking the backdrop/poster does NOT deploy; only the Deploy button or Space/Enter does.
    overlay.trigger('click');
    assert.equal(deployed, 0);
    assert.equal(pause.isLoading, true);
    assert.equal(overlay.parentNode, container);

    // Pressing Space deploys cleanly and transitions into gameplay.
    cues.length = 0;
    dom.dispatchWindow('keydown', { key: ' ' });
    assert.equal(deployed, 1);
    assert.equal(pause.isLoading, false);
    assert.equal(pause.paused, false);
    assert.equal(pause.audioMode, 'climb');
    assert.equal(overlay.parentNode, null);
    assert.deepEqual(cues, ['start']);

    // Mid-run Restart stays instant without reopening the loading overlay.
    dom.dispatchWindow('keydown', { key: 'Escape' });
    assert.equal(menu.dataset.view, 'menu');
    byText(byClass(container, 'pause-view')!, 'button', 'Restart climb')!.trigger('click');
    assert.equal(restarted, 1);
    assert.equal(byClass(container, 'level-loading'), null);
  } finally {
    dom.restore();
  }
});

test('Challenges launch and Summit Next button open the travel-poster loading screen while Climb again stays instant', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const prepared: Array<{ selected: Record<string, boolean>; levelId: string }> = [];
    let restarted = 0;
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const container = new FakeElement('div');
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: async (selected, levelId, onProgress) => {
          prepared.push({ selected: { ...selected }, levelId });
          onProgress(100, 3);
        },
        onRestart: () => { restarted++; },
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );

    // Launch Mt. Blunder from the Challenges view.
    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const targetDot = allByClass(container, 'level-dot').find(
      (dot) => dot.getAttribute('aria-label') === `Select ${getLevel('mt-blunder')!.name}`,
    );
    assert.ok(targetDot);
    targetDot.trigger('click');
    byClass(container, 'level-mod-btn')!.trigger('click');
    assert.equal(menu.dataset.view, 'challenges');
    const firstToggle = byClass(byClass(container, 'challenge-view')!, 'challenge-input')!;
    firstToggle.checked = true;
    firstToggle.trigger('change');
    byText(byClass(container, 'challenge-view')!, 'button', `Climb ${getLevel('mt-blunder')!.name}`)!.trigger('click');
    await flushAsync();

    const firstOverlay = byClass(container, 'level-loading');
    assert.ok(firstOverlay);
    assert.equal(firstOverlay.dataset.levelId, 'mt-blunder');
    assert.equal(firstOverlay.dataset.theme, 'storm');
    assert.equal(prepared[0].levelId, 'mt-blunder');
    assert.equal(prepared[0].selected.ironGary, true);
    assert.ok(byClass(firstOverlay, 'll-snow'));
    byClass(firstOverlay, 'll-deploy-btn')!.trigger('click');
    assert.equal(pause.paused, false);

    // From Summary, "Climb again" restarts instantly while "Next: Mt. Blunder" opens the poster loading screen.
    pause.recordClimb(true);
    const runSummaryEl = byClass(container, 'run-summary')!;
    const photoCanvas = new FakeElement('canvas');
    photoCanvas.width = 480;
    photoCanvas.height = 320;
    (runSummaryEl as unknown as { querySelector: (sel: string) => FakeElement | null }).querySelector =
      (sel: string) => (sel === 'canvas' ? photoCanvas : null);
    pause.showSummary(new FakeElement('canvas') as unknown as HTMLCanvasElement, { x: 50, y: 50 });
    assert.equal(menu.dataset.view, 'summary');
    byText(byClass(container, 'summary-view')!, 'button', 'Climb again')!.trigger('click');
    assert.equal(restarted, 1);
    assert.equal(byClass(container, 'level-loading'), null);

    const nextBtn = byText(byClass(container, 'summary-view')!, 'button', `Next: ${getLevel('mt-blunder')!.name}`);
    assert.ok(nextBtn);
    nextBtn.trigger('click');
    await flushAsync();
    const secondOverlay = byClass(container, 'level-loading');
    assert.ok(secondOverlay);
    assert.equal(secondOverlay.dataset.levelId, 'mt-blunder');
    assert.equal(prepared.length, 2);
    // Enter key also dismisses once ready.
    dom.dispatchWindow('keydown', { key: 'Enter' });
    assert.equal(pause.paused, false);
    assert.equal(byClass(container, 'level-loading'), null);
  } finally {
    dom.restore();
  }
});

test('RunSummary renders the Case Closed epilogue alongside the run log', () => {
  const dom = installFakeDom();
  try {
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    const sim = new Sim({ levelId: 'mt-blunder', seed: 1234 });
    const caseFile = sim.level.caseFile!;
    assert.ok(caseFile);
    summary.show(sim, false);
    assert.match(root.innerHTML, /class="run-epilogue"/);
    assert.ok(root.innerHTML.includes(`Case closed · ${caseFile.code}`));
    assert.ok(root.innerHTML.includes(caseFile.epilogue));
    assert.ok(root.innerHTML.includes('review-log'));
  } finally {
    dom.restore();
  }
});

test('Pause menu renders the field memo, summit trail, Gary note, bento stats and live control chips', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const store = new SettingsStore(false);
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const container = new FakeElement('div');
    new Pause(
      container as unknown as HTMLElement,
      () => sim,
      store,
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
    );
    byClass(container, 'pause-btn')!.trigger('click');
    const menu = byClass(container, 'pause-menu')!;
    assert.equal(menu.dataset.view, 'menu');

    const meta = byClass(container, 'pause-meta-bar')!;
    assert.match(meta.innerHTML, /Sunny Foothills/);
    assert.match(meta.innerHTML, /Casual Stroll/);
    assert.doesNotMatch(meta.innerHTML, /mod-pill/);

    const track = byClass(container, 'pause-trail-track')!;
    assert.equal(track.getAttribute('role'), 'progressbar');
    assert.equal(track.getAttribute('aria-valuemin'), '0');
    assert.equal(track.getAttribute('aria-valuemax'), '100');
    assert.match(track.innerHTML, /pause-trail-fill/);
    assert.match(track.innerHTML, /pause-trail-gary/);
    assert.match(track.innerHTML, /pause-trail-sun/);
    assert.match(track.innerHTML, /pause-trail-tick/);

    const stats = byClass(container, 'pause-stats-grid')!;
    for (const label of ['Altitude', 'Time', 'Deaths', 'Shrines']) {
      assert.match(stats.innerHTML, new RegExp(label));
    }
    assert.equal((stats.innerHTML.match(/data-stat=/g) ?? []).length, 4);

    const help = byClass(container, 'pause-help')!;
    for (const power of ['gust', 'earth', 'boulder']) {
      assert.match(help.innerHTML, new RegExp(`data-power="${power}"`));
    }
    assert.match(help.innerHTML, /pause-power-chip/);
    assert.match(help.innerHTML, /<kbd class="kbd-cap">Right-click<\/kbd>/);
    assert.match(help.innerHTML, /<kbd class="kbd-cap">Q<\/kbd>/);
    assert.match(help.innerHTML, /<kbd class="kbd-cap">Space<\/kbd>/);

    const restart = byText(byClass(container, 'pause-view')!, 'button', 'Restart climb');
    assert.ok(restart);
    assert.equal(restart.dataset.key, 'R');

    store.setKeybind('earth', 'e');
    assert.match(help.innerHTML, /<kbd class="kbd-cap">E<\/kbd>/);
    store.update({ swapMousePowers: true });
    assert.match(help.innerHTML, /Middle-click/);
    assert.equal(byText(byClass(container, 'pause-view')!, 'button', 'Resume')?.dataset.key, 'Esc');
  } finally {
    dom.restore();
  }
});

test('Pause menu switches to Sunset Sprint mode pill, stats, modifier tags and restart label', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const store = new SettingsStore(false);
    const sim = new Sim({ levelId: 'tutorial', mode: 'sprint', modifiers: { ironGary: true }, seed: 1234 });
    sim.now = 38_420;
    sim.gary.zeal = 1;
    const container = new FakeElement('div');
    new Pause(
      container as unknown as HTMLElement,
      () => sim,
      store,
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
    );
    byClass(container, 'pause-btn')!.trigger('click');
    const meta = byClass(container, 'pause-meta-bar')!;
    assert.match(meta.innerHTML, /Sunny Foothills/);
    assert.match(meta.innerHTML, /Sunset Sprint \(Official\)/);

    const stats = byClass(container, 'pause-stats-grid')!;
    for (const label of ['Clock', 'Zeal', 'Next medal', 'Shrines']) {
      assert.match(stats.innerHTML, new RegExp(label));
    }
    assert.match(stats.innerHTML, /0:38\.42/);
    assert.match(stats.innerHTML, /data-stat="zeal"/);
    assert.match(stats.innerHTML, /is-warm/);
    assert.match(stats.innerHTML, /MAX/);
    assert.match(stats.innerHTML, /Silver/);
    assert.match(stats.innerHTML, /0:36\.00/);

    const view = byClass(container, 'pause-view')!;
    assert.ok(byText(view, 'button', 'Restart sprint'));
    assert.equal(byText(view, 'button', 'Restart climb'), null);

    (sim.modifiers as { extraDumb?: boolean }).extraDumb = true;
    store.update({});
    assert.match(meta.innerHTML, /Extra Dumb/);
    assert.match(meta.innerHTML, /Sunset Sprint \(Practice\)/);
  } finally {
    dom.restore();
  }
});

test('Challenges cards, reactive liability banner, clear all and stamped level pills sync', async () => {
  const { dom, menu, cues, levelsView, challengeView } = await openMountains();
  try {
    const modBtn = byClass(levelsView, 'level-mod-btn');
    const modSummary = byClass(levelsView, 'level-mod-summary');
    assert.ok(modBtn);
    assert.ok(modSummary);
    modBtn.trigger('click');
    assert.equal(menu.dataset.view, 'challenges');

    const banner = byClass(challengeView, 'challenge-banner');
    const tierLabel = byClass(challengeView, 'challenge-tier-label');
    const mountainPill = byClass(challengeView, 'challenge-mountain-pill');
    const meterBars = allByClass(challengeView, 'challenge-meter-bar');
    const status = byClass(challengeView, 'challenge-status');
    const clearBtn = byClass(challengeView, 'challenge-clear-btn');
    const cards = allByClass(challengeView, 'challenge');
    assert.ok(banner);
    assert.ok(tierLabel);
    assert.ok(mountainPill);
    assert.equal(meterBars.length, challenges.length);
    assert.ok(status);
    assert.ok(clearBtn);
    assert.equal(cards.length, challenges.length);
    assert.equal(banner.dataset.tier, '0');
    assert.equal(tierLabel.textContent, 'Standard climb');
    assert.ok(mountainPill.textContent.length > 0);
    assert.equal(meterBars.filter((bar) => bar.classList.contains('is-lit')).length, 0);
    assert.equal(status.textContent, 'Personal bests enabled');
    assert.equal(clearBtn.hidden, true);

    for (const [index, [, name]] of challenges.entries()) {
      const card = cards[index];
      const input = byClass(card, 'challenge-input');
      const icon = byClass(card, 'challenge-icon');
      const state = byClass(card, 'challenge-state');
      assert.ok(input);
      assert.ok(icon);
      assert.ok(state);
      assert.equal(input.tag, 'input');
      assert.equal(input.type, 'checkbox');
      assert.equal(input.parentNode, card);
      assert.equal(input.checked, false);
      assert.match(icon.innerHTML, /<svg[\s\S]*<\/svg>/);
      assert.equal(state.textContent, 'OFF');
      assert.equal(card.classList.contains('is-active'), false);
      assert.ok(byText(card, 'b', name));
    }

    const toggle = (index: number, checked: boolean) => {
      const input = byClass(cards[index], 'challenge-input');
      assert.ok(input);
      input.checked = checked;
      cues.length = 0;
      input.trigger('change');
    };
    const stateOf = (index: number) => byClass(cards[index], 'challenge-state')?.textContent;

    toggle(0, true);
    assert.deepEqual(cues, ['stamp']);
    assert.equal(banner.dataset.tier, '1');
    assert.equal(tierLabel.textContent, 'Waiver active');
    assert.equal(meterBars.filter((bar) => bar.classList.contains('is-lit')).length, 1);
    assert.equal(cards[0].classList.contains('is-active'), true);
    assert.equal(stateOf(0), 'ACTIVE');
    assert.equal(clearBtn.hidden, false);
    assert.equal(status.textContent, 'Personal bests paused');

    toggle(1, true);
    assert.deepEqual(cues, ['stamp']);
    assert.equal(banner.dataset.tier, '2');
    assert.equal(tierLabel.textContent, 'Double liability');
    assert.equal(meterBars.filter((bar) => bar.classList.contains('is-lit')).length, 2);
    assert.equal(cards[1].classList.contains('is-active'), true);
    assert.equal(stateOf(1), 'ACTIVE');
    assert.equal(status.textContent, 'Personal bests paused · No HR blame');

    toggle(2, true);
    assert.deepEqual(cues, ['stamp']);
    assert.equal(banner.dataset.tier, '3');
    assert.equal(tierLabel.textContent, 'Triple liability');
    assert.equal(meterBars.filter((bar) => bar.classList.contains('is-lit')).length, 3);
    assert.match(allByClass(challengeView, 'challenge-mult-badge')[0]?.textContent ?? '', /\+75% Gold Stars/);
    assert.equal(cards[2].classList.contains('is-active'), true);
    assert.equal(stateOf(2), 'ACTIVE');
    assert.equal(status.textContent, 'Personal bests paused · Good luck, Gary');

    toggle(2, false);
    assert.deepEqual(cues, ['paper']);
    assert.equal(banner.dataset.tier, '2');
    assert.equal(tierLabel.textContent, 'Double liability');
    assert.equal(meterBars.filter((bar) => bar.classList.contains('is-lit')).length, 2);
    assert.equal(cards[2].classList.contains('is-active'), false);
    assert.equal(stateOf(2), 'OFF');
    assert.equal(status.textContent, 'Personal bests paused · No HR blame');

    const back = byText(challengeView, 'button', 'Back');
    assert.ok(back);
    back.trigger('click');
    assert.equal(menu.dataset.view, 'levels');
    const pills = allByClass(modSummary, 'mod-pill');
    assert.deepEqual(pills.map((pill) => pill.textContent), [challenges[0][1], challenges[1][1]]);
    assert.equal(modBtn.classList.contains('has-active'), true);
    assert.equal(modBtn.textContent, 'Challenges (2)');

    modBtn.trigger('click');
    assert.equal(menu.dataset.view, 'challenges');
    assert.equal(banner.dataset.tier, '2');
    cues.length = 0;
    clearBtn.trigger('click');
    assert.deepEqual(cues, ['paper']);
    assert.equal(banner.dataset.tier, '0');
    assert.equal(tierLabel.textContent, 'Standard climb');
    assert.equal(meterBars.filter((bar) => bar.classList.contains('is-lit')).length, 0);
    assert.equal(clearBtn.hidden, true);
    assert.equal(status.textContent, 'Personal bests enabled');
    for (const card of cards) {
      const input = byClass(card, 'challenge-input');
      const state = byClass(card, 'challenge-state');
      assert.ok(input);
      assert.equal(input.checked, false);
      assert.equal(card.classList.contains('is-active'), false);
      assert.equal(state?.textContent, 'OFF');
    }

    back.trigger('click');
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(allByClass(modSummary, 'mod-pill').length, 0);
    assert.equal(modSummary.children.length, 0);
    assert.equal(modSummary.textContent, '');
    assert.equal(modBtn.classList.contains('has-active'), false);
    assert.equal(modBtn.textContent, 'Challenges');
  } finally {
    dom.restore();
  }
});

test('saved mode and Sprint-rule helpers prefer explicit URL overrides, then saved values, then defaults', () => {
  assert.equal(parseSavedMode('casual'), 'casual');
  assert.equal(parseSavedMode('sprint'), 'sprint');
  for (const raw of [null, undefined, '', 'Sprint', 'official', 'sprint ']) {
    assert.equal(parseSavedMode(raw), null);
  }
  assert.equal(parseSavedSprintOfficial('true'), true);
  assert.equal(parseSavedSprintOfficial('false'), false);
  for (const raw of [null, undefined, '', '1', '0', 'TRUE', 'practice']) {
    assert.equal(parseSavedSprintOfficial(raw), null);
  }
  assert.equal(defaultSelectedMode('sprint', null), 'sprint');
  assert.equal(defaultSelectedMode('sprint', undefined), 'sprint');
  assert.equal(defaultSelectedMode('sprint', 'casual'), 'casual');
  assert.equal(defaultSelectedMode('casual', 'sprint'), 'sprint');
  assert.equal(defaultSelectedMode(null), 'casual');
  assert.equal(defaultSelectedMode(null, 'sprint'), 'sprint');
  assert.equal(defaultSprintOfficial(false, null), false);
  assert.equal(defaultSprintOfficial(false, undefined), false);
  assert.equal(defaultSprintOfficial(false, true), true);
  assert.equal(defaultSprintOfficial(true, false), false);
  assert.equal(defaultSprintOfficial(null), true);
  assert.equal(defaultSprintOfficial(null, false), false);
});

test('cancelling the loading screen mid-load with Back returns to Pick a Mountain and ignores late completion', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const cues: string[] = [];
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    let deployed = 0;
    let reportProgress: ((pct: number, stage: number) => void) | undefined;
    let isCancelled: (() => boolean) | undefined;
    let resolvePrepare!: () => void;
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: (cue) => { cues.push(cue); },
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: (_selected, _levelId, onProgress, _mode, _loadout, cancelled) => {
          reportProgress = onProgress;
          isCancelled = cancelled;
          return new Promise<void>((resolve) => { resolvePrepare = resolve; });
        },
        onDeploy: () => { deployed++; },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );

    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    byText(levels, 'button', `Climb ${getLevel('tutorial')!.name}`)!.trigger('click');
    await flushAsync();

    const overlay = byClass(container, 'level-loading')!;
    assert.ok(overlay);
    assert.equal(pause.isLoading, true);
    assert.equal(menu.inert, true);
    const footer = byClass(overlay, 'll-footer')!;
    const back = byClass(overlay, 'll-back-btn')!;
    assert.ok(footer.contains(back));
    assert.equal(isCancelled?.(), false);
    reportProgress?.(40, 1);

    back.trigger('click');
    assert.equal(byClass(container, 'level-loading'), null);
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(menu.inert, false);
    assert.equal(pause.isLoading, false);
    assert.equal(isCancelled?.(), true);

    cues.length = 0;
    reportProgress?.(100, 3);
    resolvePrepare();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(byClass(container, 'level-loading'), null);
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(deployed, 0);
    assert.equal(cues.includes('stamp'), false);
  } finally {
    dom.restore();
  }
});

test('Escape cancels the loading screen mid-load without deploying or firing ready', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    let deployed = 0;
    let resolvePrepare!: () => void;
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: () => new Promise<void>((resolve) => { resolvePrepare = resolve; }),
        onDeploy: () => { deployed++; },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );
    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    byClass(levels, 'primary')!.trigger('click');
    await flushAsync();
    assert.equal(pause.isLoading, true);
    assert.ok(byClass(container, 'level-loading'));

    dom.dispatchWindow('keydown', { key: 'Escape' });
    assert.equal(byClass(container, 'level-loading'), null);
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(menu.inert, false);
    assert.equal(pause.isLoading, false);

    resolvePrepare();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(deployed, 0);
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(byClass(container, 'level-loading'), null);
  } finally {
    dom.restore();
  }
});

test('cancelling after ready preserves Kit/mountain/mode, ignores focused Back activation and relaunches cleanly', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const prepared: Array<{
      selected: Record<string, boolean>;
      levelId: string;
      mode?: string;
      loadout?: readonly string[];
    }> = [];
    let deployed = 0;
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: async (selected, levelId, onProgress, mode, loadout) => {
          prepared.push({
            selected: { ...selected },
            levelId,
            mode,
            loadout: loadout ? [...loadout] : undefined,
          });
          onProgress(100, 3);
        },
        onDeploy: () => { deployed++; },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );

    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    const blunder = getLevel('mt-blunder')!;
    const blunderDot = allByClass(container, 'level-dot').find(
      (dot) => dot.getAttribute('aria-label') === `Select ${blunder.name}`,
    );
    assert.ok(blunderDot);
    blunderDot.trigger('click');
    modeButton(levels, 'sprint').trigger('click');
    officialButton(levels, 'false').trigger('click');
    const nimbus = allByClass(levels, 'loadout-chip').find(
      (chip) => chip.classList.contains('is-spot') && chip.textContent.includes('Nimbus'),
    );
    assert.ok(nimbus);
    nimbus.trigger('click');

    byText(levels, 'button', `Sprint ${blunder.name}`)!.trigger('click');
    await flushAsync();
    assert.equal(prepared.length, 1);
    assert.ok(prepared[0].loadout?.includes('nimbus'));

    const overlay = byClass(container, 'level-loading')!;
    const deployWrap = byClass(overlay, 'll-deploy-wrap')!;
    const deployBtn = byClass(overlay, 'll-deploy-btn')!;
    const back = byClass(overlay, 'll-back-btn')!;
    assert.equal(back.parentNode, deployWrap);
    assert.equal(deployWrap.children.indexOf(back), deployWrap.children.indexOf(deployBtn) + 1);

    // A focused Back button must prevent Space/Enter from deploying.
    back.focus();
    dom.dispatchWindow('keydown', { key: 'Enter', target: back });
    dom.dispatchWindow('keydown', { key: ' ', target: back });
    assert.equal(deployed, 0);
    assert.equal(pause.isLoading, true);
    assert.equal(byClass(container, 'level-loading'), overlay);

    // Escape backs out once ready and preserves the picker state.
    dom.dispatchWindow('keydown', { key: 'Escape' });
    assert.equal(byClass(container, 'level-loading'), null);
    assert.equal(menu.dataset.view, 'levels');
    assert.equal(menu.inert, false);
    assert.equal(pause.isLoading, false);
    assert.equal(menu.dataset.mode, 'sprint');
    assert.equal(modeButton(levels, 'sprint').classList.contains('is-selected'), true);
    assert.equal(officialButton(levels, 'false').classList.contains('is-selected'), true);
    const selectedCard = allByClass(levels, 'level-card').find((card) => card.classList.contains('is-selected'));
    assert.ok(selectedCard);
    assert.equal(selectedCard.dataset.levelId, 'mt-blunder');

    // Swap another Spot power (Earth replaces Boulder) and re-launch cleanly.
    const earth = allByClass(levels, 'loadout-chip').find(
      (chip) => chip.classList.contains('is-spot') && chip.textContent.includes('Earth'),
    );
    assert.ok(earth);
    earth.trigger('click');
    byText(levels, 'button', `Sprint ${blunder.name}`)!.trigger('click');
    await flushAsync();
    assert.equal(prepared.length, 2);
    assert.equal(prepared[1].levelId, 'mt-blunder');
    assert.equal(prepared[1].mode, 'sprint');
    assert.ok(prepared[1].loadout?.includes('nimbus'));
    assert.ok(prepared[1].loadout?.includes('earth'));
    await Promise.resolve();
  } finally {
    dom.restore();
  }
});

test('a ready Back button click cancels and backing out of mid-run Pause loading returns to Title', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: () => new Promise<void>(() => {}),
        onDeploy: () => { throw new Error('must not deploy when cancelling'); },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
    );
    const menu = byClass(container, 'pause-menu')!;
    byClass(container, 'pause-btn')!.trigger('click');
    assert.equal(menu.dataset.view, 'menu');
    byText(byClass(container, 'pause-view')!, 'button', 'Mountains')!.trigger('click');
    assert.equal(menu.dataset.view, 'levels');

    const levels = byClass(container, 'levels-view')!;
    byClass(levels, 'primary')!.trigger('click');
    await flushAsync();
    assert.ok(byClass(container, 'level-loading'));
    byClass(container, 'll-back-btn')!.trigger('click');
    assert.equal(byClass(container, 'level-loading'), null);
    assert.equal(menu.dataset.view, 'levels');

    // Back from the picker must go to Title, not the stale mid-run pause menu.
    byText(levels, 'button', 'Back')!.trigger('click');
    assert.equal(menu.dataset.view, 'title');
  } finally {
    dom.restore();
  }
});

test('Pick a Mountain persists mode, Sprint rule, and mountain across toTitle and re-entry', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const container = new FakeElement('div');
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => { throw new Error('sim not needed while browsing menus'); },
      new SettingsStore(false),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );
    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    modeButton(levels, 'sprint').trigger('click');
    officialButton(levels, 'false').trigger('click');
    const blunder = getLevel('mt-blunder')!;
    const blunderDot = allByClass(container, 'level-dot').find(
      (dot) => dot.getAttribute('aria-label') === `Select ${blunder.name}`,
    );
    assert.ok(blunderDot);
    blunderDot.trigger('click');
    assert.equal(localStorage.getItem(LAST_MODE_STORAGE_KEY), 'sprint');
    assert.equal(localStorage.getItem(LAST_SPRINT_OFFICIAL_STORAGE_KEY), 'false');
    assert.equal(localStorage.getItem(LAST_LEVEL_STORAGE_KEY), 'mt-blunder');

    (pause as unknown as { toTitle(): void }).toTitle();
    assert.equal(menu.dataset.view, 'title');
    assert.equal(menu.dataset.mode, 'sprint');

    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const again = byClass(container, 'levels-view')!;
    assert.equal(menu.dataset.mode, 'sprint');
    assert.equal(modeButton(again, 'sprint').classList.contains('is-selected'), true);
    assert.equal(officialButton(again, 'false').classList.contains('is-selected'), true);
    const selected = allByClass(again, 'level-card').find((card) => card.classList.contains('is-selected'));
    assert.ok(selected);
    assert.equal(selected.dataset.levelId, 'mt-blunder');
  } finally {
    dom.restore();
  }
});

test('a fresh Pause restores saved Sunset Sprint Official with Iron Gary and saved mountain', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    localStorage.setItem(LAST_MODE_STORAGE_KEY, 'sprint');
    localStorage.setItem(LAST_SPRINT_OFFICIAL_STORAGE_KEY, 'true');
    localStorage.setItem(LAST_LEVEL_STORAGE_KEY, 'mt-blunder');
    const prepared: Array<{ selected: Record<string, boolean>; levelId: string; mode?: string }> = [];
    const container = new FakeElement('div');
    new Pause(
      container as unknown as HTMLElement,
      () => { throw new Error('sim not needed while browsing menus'); },
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: async (selected, levelId, _progress, mode) => {
          prepared.push({ selected: { ...selected }, levelId, mode });
        },
        onDeploy: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );
    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    assert.equal(menu.dataset.mode, 'sprint');
    assert.equal(modeButton(levels, 'sprint').classList.contains('is-selected'), true);
    assert.equal(officialButton(levels, 'true').classList.contains('is-selected'), true);
    const selected = allByClass(levels, 'level-card').find((card) => card.classList.contains('is-selected'));
    assert.ok(selected);
    assert.equal(selected.dataset.levelId, 'mt-blunder');
    const modBar = byClass(levels, 'level-modifiers')!;
    assert.equal(modBar.classList.contains('is-official-sprint'), true);
    assert.equal(byClass(levels, 'level-mod-label')!.textContent, 'Official Sprint');

    byClass(levels, 'primary')!.trigger('click');
    await flushAsync();
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].levelId, 'mt-blunder');
    assert.equal(prepared[0].mode, 'sprint');
    assert.equal(prepared[0].selected.ironGary, true);
  } finally {
    dom.restore();
  }
});

test('a fresh Pause restores saved Practice Sprint without forcing Iron Gary', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    localStorage.setItem(LAST_MODE_STORAGE_KEY, 'sprint');
    localStorage.setItem(LAST_SPRINT_OFFICIAL_STORAGE_KEY, 'false');
    localStorage.setItem(LAST_LEVEL_STORAGE_KEY, 'mt-wipeout');
    const prepared: Array<{ selected: Record<string, boolean>; levelId: string; mode?: string }> = [];
    const container = new FakeElement('div');
    new Pause(
      container as unknown as HTMLElement,
      () => { throw new Error('sim not needed while browsing menus'); },
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: async (selected, levelId, _progress, mode) => {
          prepared.push({ selected: { ...selected }, levelId, mode });
        },
        onDeploy: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      unlockedCareer(),
    );
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    assert.equal(modeButton(levels, 'sprint').classList.contains('is-selected'), true);
    assert.equal(officialButton(levels, 'false').classList.contains('is-selected'), true);
    const selected = allByClass(levels, 'level-card').find((card) => card.classList.contains('is-selected'));
    assert.ok(selected);
    assert.equal(selected.dataset.levelId, 'mt-wipeout');
    assert.equal(byClass(levels, 'level-modifiers')!.classList.contains('is-official-sprint'), false);

    byClass(levels, 'primary')!.trigger('click');
    await flushAsync();
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].levelId, 'mt-wipeout');
    assert.equal(prepared[0].mode, 'sprint');
    assert.ok(!prepared[0].selected.ironGary);
  } finally {
    dom.restore();
  }
});

test('Try Official persists Sunset Sprint + Official and seeds Iron Gary', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', mode: 'sprint', seed: 1234 });
    let switched = 0;
    new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(false),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onRestart: () => {},
        onSwitchOfficial: () => { switched++; },
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
    );
    byClass(container, 'pause-btn')!.trigger('click');
    byClass(container, 'pause-official-cta')!.trigger('click');
    assert.equal(switched, 1);
    assert.equal(localStorage.getItem(LAST_MODE_STORAGE_KEY), 'sprint');
    assert.equal(localStorage.getItem(LAST_SPRINT_OFFICIAL_STORAGE_KEY), 'true');
  } finally {
    dom.restore();
  }
});

test('LevelLoadingOverlay allows focused Back Enter/Space mid-load and still deploys on Space without onCancel', async () => {
  const dom = installFakeDom();
  try {
    const { LevelLoadingOverlay } = await import('../src/ui/level-loading');
    const container = new FakeElement('div');
    let cancelled = 0;
    const withCancel = new LevelLoadingOverlay(container as unknown as HTMLElement, {
      entry: getLevel('tutorial')!,
      isReducedMotion: () => true,
      onDeploy: () => {},
      onCancel: () => { cancelled++; },
    });
    const backBtn = byClass(withCancel.root as unknown as FakeElement, 'll-back-btn')!;
    assert.equal(byClass(withCancel.root as unknown as FakeElement, 'll-hint')!.textContent, 'Space · Esc');
    backBtn.focus();
    let enterPrevented = false;
    dom.dispatchWindow('keydown', { key: 'Enter', target: backBtn, preventDefault() { enterPrevented = true; } });
    assert.equal(enterPrevented, false, 'focused Back Enter must not be swallowed while loading');
    let spacePrevented = false;
    dom.dispatchWindow('keydown', { key: ' ', target: backBtn, preventDefault() { spacePrevented = true; } });
    assert.equal(spacePrevented, false, 'focused Back Space must not be swallowed while loading');
    withCancel.dispose();
    assert.equal(cancelled, 0);

    // Without onCancel: activeElement === null must not match backBtn === null and block Space deploy.
    let deployed = 0;
    const noCancel = new LevelLoadingOverlay(container as unknown as HTMLElement, {
      entry: getLevel('tutorial')!,
      isReducedMotion: () => true,
      onDeploy: () => { deployed++; },
    });
    assert.equal(byClass(noCancel.root as unknown as FakeElement, 'll-back-btn'), null);
    assert.equal(byClass(noCancel.root as unknown as FakeElement, 'll-hint')!.textContent, 'Space / Enter');
    noCancel.setReady();
    (dom.document as unknown as { activeElement: unknown }).activeElement = null;
    dom.dispatchWindow('keydown', { key: ' ' });
    assert.equal(deployed, 1);
  } finally {
    dom.restore();
  }
});

test('split pause stylesheets keep responsive summary breakpoints after taller breakpoints', () => {
  const pauseTs = readFileSync(new URL('../src/ui/pause.ts', import.meta.url), 'utf8');
  const cssImports = [...pauseTs.matchAll(/import\s+'(\.\/pause[^']*\.css)'/g)].map((m) => m[1]);
  assert.deepEqual(cssImports, [
    './pause.css',
    './pause/title.css',
    './pause/pause-menu.css',
    './pause/summary.css',
    './pause/responsive.css',
  ]);
  const combined = cssImports
    .map((rel) => readFileSync(new URL(`../src/ui/${rel.slice(2)}`, import.meta.url), 'utf8'))
    .join('\n');
  const at650 = combined.indexOf('@media (max-height: 650px)');
  const at560 = combined.indexOf('@media (max-height: 560px), (max-width: 760px)');
  assert.ok(at650 >= 0 && at560 > at650, 'max-height: 560px summary rules must load after max-height: 650px');
  const responsiveCss = readFileSync(new URL('../src/ui/pause/responsive.css', import.meta.url), 'utf8');
  assert.match(responsiveCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*#game \*/);
});

test('Hud.reset clears resortRim and hides requisitionBtn when dirty caches reset', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const host = new FakeElement('div');
    const hud = new Hud(host as unknown as HTMLElement);
    const rim = byClass(host, 'resort-rim')!;
    const req = byClass(host, 'requisition-pill')!;
    rim.style.opacity = '0.85';
    rim.classList.add('is-storm');
    req.hidden = false;
    hud.reset();
    assert.equal(rim.style.opacity, '0', 'Hud.reset() should clear frost/storm rim opacity');
    assert.equal(rim.classList.contains('is-storm'), false, 'Hud.reset() should clear is-storm class');
    assert.equal(req.hidden, true, 'Hud.reset() should hide the requisition desk button');
  } finally {
    dom.restore();
  }
});

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { CITATIONS, GARY_SKINS, type GarySkinDef, type GarySkinId } from '../src/sim/citations';
import type { Sim } from '../src/sim/sim';
import { CareerStore, CAREER_STORAGE_KEY } from '../src/ui/career-store';
import { WardrobeView } from '../src/ui/wardrobe-view';
import { RunSummary, BESTS_KEY } from '../src/ui/run-summary';
import { SPRINT_BESTS_KEY } from '../src/ui/run-records';
import { SettingsPanel } from '../src/ui/settings-panel';
import { SettingsStore } from '../src/ui/settings';
import { FakeElement, installFakeDom, withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  assert.ok(found, `missing .${cls}`);
  return found;
}

function byData(root: FakeElement, key: string, value: string): FakeElement {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.dataset[key] === value) found = node;
  });
  assert.ok(found, `missing [data-${key}=${value}]`);
  return found;
}

function byText(root: FakeElement, tag: string, text: string): FakeElement {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  assert.ok(found, `missing ${tag} “${text}”`);
  return found;
}

async function makePause(career = new CareerStore(), previews: Array<{ id: string; active: boolean }> = []) {
  const { Pause } = await import('../src/ui/pause');
  const container = new FakeElement('div');
  const pause = new Pause(
    container as unknown as HTMLElement,
    () => { throw new Error('No sim needed for Wardrobe menu flows'); },
    new SettingsStore(true),
    {
      onCue: () => {},
      onChange: () => {},
      tuning: false,
      onRestart: () => {},
      onNextLevel: () => {},
      onTitle: () => {},
      onPreviewSkin: (id, active) => previews.push({ id, active }),
    },
    true,
    undefined,
    career,
  );
  return { container, pause, career };
}

function grantTourist(career: CareerStore) {
  career.recordWin({
    levelId: 'tutorial', deaths: 1, loadout: ['gust', 'earth', 'boulder'], modifiers: {},
    bestDevotionStreak: 0, sprintRecords: {}, allLevelIds: ['tutorial', 'mt-blunder', 'mt-wipeout'],
  });
}

test('Wardrobe opens from Title and Back returns to Title cleanly', async () => {
  await withFakeDomAsync(async () => {
    const { container } = await makePause();
    const menu = byClass(container, 'pause-menu');
    assert.equal(menu.dataset.view, 'title');
    byClass(container, 'title-wardrobe-btn').click();
    assert.equal(menu.dataset.view, 'wardrobe');
    assert.equal(menu.classList.contains('is-title-wardrobe'), true);
    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    assert.equal(menu.dataset.view, 'title');
  });
});

test('unlocked cards equip persistently and opening Wardrobe clears unseen skins', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    grantTourist(career);
    assert.deepEqual(career.value.unseenSkins, ['tourist']);
    const { container } = await makePause(career);
    byClass(container, 'title-wardrobe-btn').click();
    assert.deepEqual(career.value.unseenSkins, []);
    const touristCard = byData(container, 'skinId', 'tourist');
    assert.equal(touristCard.classList.contains('is-unseen'), true, 'unseen tile pip stays visible in Wardrobe until selected');
    touristCard.click();
    assert.equal(touristCard.classList.contains('is-unseen'), false);
    assert.equal(career.equippedSkin, 'tourist');
    assert.equal(new CareerStore().equippedSkin, 'tourist');
    assert.ok(localStorage.getItem(CAREER_STORAGE_KEY)?.includes('tourist'));
  });
});

test('locked cards preview live and revert to the equipped skin on exit', async () => {
  await withFakeDomAsync(async () => {
    const previews: Array<{ id: string; active: boolean }> = [];
    const { container } = await makePause(new CareerStore(), previews);
    byClass(container, 'title-wardrobe-btn').click();
    byData(container, 'skinId', 'deity').click();
    assert.deepEqual(previews.at(-1), { id: 'deity', active: true });
    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    assert.deepEqual(previews.at(-1), { id: 'classic', active: false });
  });
});

test('Run Summary unlock strip equips a new skin inline and opens Wardrobe', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    career.recordWin({
      levelId: 'tutorial', deaths: 0, loadout: ['gust', 'earth', 'boulder'], modifiers: {},
      bestDevotionStreak: 0, sprintRecords: {}, allLevelIds: ['tutorial', 'mt-blunder', 'mt-wipeout'],
    });
    const root = new FakeElement('div');
    let opened = 0;
    const summary = new RunSummary(root as unknown as HTMLElement, {
      onEquipSkin: (id) => career.equipSkin(id),
      onOpenWardrobe: () => { opened++; },
      getEquippedSkin: () => career.equippedSkin,
    });
    summary.setLatestUnlocks(['foothills-graduate', 'osha-compliant']);
    assert.match(byClass(root, 'summary-unlocks-title').textContent, /New Heaven HR Citations/);
    const equipTourist = byData(root, 'equipSkin', 'tourist');
    const equipSafety = byData(root, 'equipSkin', 'safety');
    equipTourist.click();
    assert.equal(career.equippedSkin, 'tourist');
    assert.equal(equipTourist.textContent, 'Equipped ✓');
    assert.equal(equipSafety.textContent, 'Equip');
    equipSafety.click();
    assert.equal(career.equippedSkin, 'safety');
    assert.equal(equipSafety.textContent, 'Equipped ✓');
    assert.equal(equipTourist.textContent, 'Equip');
    assert.equal(equipTourist.disabled, false);
    byClass(root, 'summary-wardrobe-btn').click();
    assert.equal(opened, 1);
  });
});

test('Citation toasts queue sequentially and survive HUD auto-restart resets', async () => {
  const dom = installFakeDom();
  const timers: Array<() => void> = [];
  dom.window.setTimeout = (fn: () => void) => { timers.push(fn); return timers.length; };
  try {
    const { Hud } = await import('../src/ui/hud');
    const parent = new FakeElement('div');
    let stamps = 0;
    const hud = new Hud(parent as unknown as HTMLElement, () => { stamps++; });
    hud.showCitationToast(CITATIONS[0], 'Sunscreen Tourist');
    hud.showCitationToast(CITATIONS[1], 'Bee-Keeper Gary');
    assert.equal(byClass(parent, 'citation-toast-title').textContent, 'FOOTHILLS GRADUATE');
    assert.equal(stamps, 1);
    hud.reset({ mode: 'sprint', modifiers: { ironGary: true }, loadout: ['gust', 'earth'], level: { tutorialSteps: [] }, gary: { x: 0 } } as unknown as Sim);
    assert.equal(byClass(parent, 'citation-toast-title').textContent, 'FOOTHILLS GRADUATE');
    timers.shift()?.();
    assert.equal(byClass(parent, 'citation-toast-title').textContent, 'BLUNDER SURVIVOR');
    assert.equal(stamps, 2);
  } finally {
    dom.restore();
  }
});

test('Clear personal bests leaves Career intact; Reset Wardrobe & Citations is separate', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    grantTourist(career);
    career.equipSkin('tourist');
    localStorage.setItem(BESTS_KEY, '{"tutorial":{"fastestMs":1000,"fewestDeaths":0}}');
    localStorage.setItem(SPRINT_BESTS_KEY, '{}');
    const summaryRoot = new FakeElement('div');
    const summary = new RunSummary(summaryRoot as unknown as HTMLElement);
    const parent = new FakeElement('div');
    const panel = new SettingsPanel({
      parent: parent as unknown as HTMLElement,
      store: new SettingsStore(true),
      isTouch: false,
      onBack: () => {},
      onClearBests: () => summary.clearBests(),
      onResetCareer: () => career.reset(),
      onCue: () => {},
    });
    const clear = byText(parent, 'button', 'Clear bests');
    clear.click();
    byText(parent, 'button', 'Click to confirm').click();
    assert.equal(career.equippedSkin, 'tourist');
    assert.equal(localStorage.getItem(BESTS_KEY), null);
    assert.ok(localStorage.getItem(CAREER_STORAGE_KEY)?.includes('foothills-graduate'));

    const reset = byText(parent, 'button', 'Reset');
    reset.click();
    byText(parent, 'button', 'Confirm reset?').click();
    assert.equal(career.equippedSkin, 'classic');
    assert.deepEqual(career.value.unlockedCitations, []);
    assert.equal(career.equipSkin('tourist'), false);
    panel.onClose();
  });
});

async function withFakeDomAsync(fn: () => Promise<void>) {
  const dom = installFakeDom();
  try {
    await fn();
  } finally {
    dom.restore();
  }
}


function cardsIn(root: FakeElement): FakeElement[] {
  const cards: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains('wardrobe-skin-card')) cards.push(node);
  });
  return cards;
}

test('Wardrobe pins top controls and footer inspector outside the scrollable locker grid', async () => {
  await withFakeDomAsync(async () => {
    const { container } = await makePause();
    byClass(container, 'title-wardrobe-btn').click();
    const view = byClass(container, 'wardrobe-view');
    const top = byClass(view, 'wardrobe-top');
    const scroll = byClass(view, 'wardrobe-grid-scroll');
    const footer = byClass(view, 'wardrobe-footer');
    const detail = byClass(view, 'wardrobe-detail');
    const actions = byClass(view, 'wardrobe-actions');

    assert.ok(scroll.contains(byClass(scroll, 'wardrobe-grid')));
    assert.ok(top.contains(byClass(top, 'wardrobe-header')));
    assert.ok(top.contains(byClass(top, 'wardrobe-controls')));
    assert.equal(top.contains(scroll), false);
    assert.equal(footer.contains(scroll), false);
    assert.equal(scroll.contains(top), false);
    assert.equal(scroll.contains(detail), false);
    assert.equal(scroll.contains(actions), false);
    assert.ok(footer.contains(detail) && footer.contains(actions));
    assert.ok(actions.contains(byText(actions, 'button', 'Back')));
    assert.ok(actions.contains(byClass(actions, 'wardrobe-equip-btn')));
  });
});

test('Wardrobe filters, empty state and Closest sort surface unlock hunting', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    const deaths = ['drowned', 'mauled', 'spiked', 'flattened', 'snowballed'] as const;
    career.recordSimEvents(deaths.map((kind) => ({
      type: 'death', cause: 'Test incident.', kind, x: 0, y: 0,
    })));
    const { container } = await makePause(career);
    byClass(container, 'title-wardrobe-btn').click();
    const grid = byClass(container, 'wardrobe-grid');

    byData(container, 'filter', 'unlocked').click();
    assert.deepEqual(cardsIn(grid).map((card) => card.dataset.skinId), ['classic']);
    byData(container, 'filter', 'locked').click();
    assert.equal(cardsIn(grid).length, 10);
    assert.ok(cardsIn(grid).every((card) => !card.classList.contains('is-equipped')));

    byData(container, 'sort', 'closest').click();
    const closest = cardsIn(grid).map((card) => card.dataset.skinId);
    assert.ok(closest.indexOf('crashtest') >= 0 && closest.indexOf('tinfoil') >= 0);
    assert.ok(closest.indexOf('crashtest') < closest.indexOf('tinfoil'), '5/7 deaths should sort ahead of 0/3 tricks');

    byData(container, 'filter', 'all').click();
    assert.equal(cardsIn(grid).length, 11);

    career.unlockAll();
    byData(container, 'filter', 'locked').click();
    assert.equal(cardsIn(grid).length, 0);
    assert.equal(byClass(container, 'wardrobe-empty').hidden, false);
    assert.match(byClass(container, 'wardrobe-empty').textContent, /Heaven HR is officially out of hats/);
    byData(container, 'filter', 'all').click();
    assert.equal(cardsIn(grid).length, 11);
    assert.equal(byClass(container, 'wardrobe-empty').hidden, true);
  });
});

test('Shuffle toggle is disabled with one unlocked skin and persists once a second unlocks', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    const { container } = await makePause(career);
    byClass(container, 'title-wardrobe-btn').click();
    const shuffle = byClass(container, 'wardrobe-shuffle-btn');
    assert.equal(shuffle.disabled, true);
    assert.match(shuffle.title, /Unlock 2\+ skins to shuffle/);
    shuffle.click();
    assert.equal(career.value.shuffleUnlocked, false);

    grantTourist(career);
    assert.equal(shuffle.disabled, false);
    assert.equal(shuffle.getAttribute('aria-pressed'), 'false');
    shuffle.click();
    assert.equal(career.value.shuffleUnlocked, true);
    assert.equal(shuffle.getAttribute('aria-pressed'), 'true');
    assert.equal(new CareerStore().value.shuffleUnlocked, true);
    shuffle.click();
    assert.equal(career.value.shuffleUnlocked, false);
  });
});

test('Wardrobe scales to a 45-skin catalog with pinned footer, focus scrolling and live filters', () => {
  withFakeDom(() => {
    const catalog: GarySkinDef[] = Array.from({ length: 45 }, (_, index) => {
      if (index === 0) return { ...GARY_SKINS[0] };
      const template = index === 1 ? GARY_SKINS[1] : GARY_SKINS[4];
      return {
        id: `extra-skin-${index}` as GarySkinId,
        name: `Extra Outfit ${index + 1}`,
        tagline: template.tagline,
        citationId: template.citationId,
      };
    });
    const career = new CareerStore();
    grantTourist(career);
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      onCue: () => {},
      skins: catalog,
      citations: CITATIONS,
      prefersReducedMotion: () => false,
    });
    view.show();

    const scroll = byClass(root, 'wardrobe-grid-scroll');
    const grid = byClass(scroll, 'wardrobe-grid');
    const allCards = cardsIn(grid);
    assert.equal(allCards.length, 45);
    assert.equal(byData(root, 'filter', 'all').textContent, 'All (45)');
    assert.equal(byData(root, 'filter', 'unlocked').textContent, 'Unlocked (2)');
    assert.equal(byData(root, 'filter', 'locked').textContent, 'Locked (43)');

    const target = allCards[40];
    target.focus();
    assert.equal(target.scrollIntoViewCalls.length, 1);
    assert.deepEqual(target.scrollIntoViewCalls[0], { block: 'nearest', behavior: 'smooth' });

    byData(root, 'filter', 'unlocked').click();
    assert.equal(cardsIn(grid).length, 2);
    byData(root, 'filter', 'locked').click();
    assert.equal(cardsIn(grid).length, 43);
    assert.equal(career.equippedSkin, 'classic', 'filtering must never unequip the active skin');
    byData(root, 'filter', 'all').click();
    assert.equal(cardsIn(grid).length, 45);

    const detail = byClass(root, 'wardrobe-detail');
    const back = byText(root, 'button', 'Back');
    assert.equal(scroll.contains(detail), false);
    assert.equal(scroll.contains(back), false);
    assert.ok(byClass(root, 'wardrobe-footer').contains(byClass(root, 'wardrobe-actions')));
  });
});

test('pause.css and wardrobe.css hide .wardrobe-view[hidden] so flex layout never leaks onto other screens', () => {
  const pauseCss = readFileSync(new URL('../src/ui/pause.css', import.meta.url), 'utf8');
  const wardrobeCss = readFileSync(new URL('../src/ui/wardrobe.css', import.meta.url), 'utf8');
  assert.match(wardrobeCss, /\.wardrobe-view\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(pauseCss, /\.pause-panel\s*>\s*\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
});

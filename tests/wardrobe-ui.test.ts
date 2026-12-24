import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { CITATIONS, GARY_SKINS, citationTrophyLabel, type GarySkinDef, type GarySkinId } from '../src/sim/citations';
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

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const list: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) list.push(node);
  });
  return list;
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
    () => { throw new Error('No sim needed for Locker menu flows'); },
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

async function withFakeDomAsync(fn: () => Promise<void>) {
  const dom = installFakeDom();
  try {
    await fn();
  } finally {
    dom.restore();
  }
}

function cardsIn(root: FakeElement): FakeElement[] {
  return allByClass(root, 'wardrobe-skin-card');
}

test('Locker opens from Title with 4 category tabs and Back returns to Title cleanly', async () => {
  await withFakeDomAsync(async () => {
    const { container } = await makePause();
    const menu = byClass(container, 'pause-menu');
    assert.equal(menu.dataset.view, 'title');
    const titleBtn = byClass(container, 'title-wardrobe-btn');
    assert.match(titleBtn.innerHTML, /Locker/);
    titleBtn.click();
    assert.equal(menu.dataset.view, 'wardrobe');
    assert.equal(menu.classList.contains('is-title-wardrobe'), true);

    for (const tab of ['gary', 'powers', 'shrines', 'citations'] as const) {
      assert.ok(byData(container, 'tab', tab), `missing tab ${tab}`);
    }

    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    assert.equal(menu.dataset.view, 'title');
  });
});

test('Locker buys affordable items across Gary, Powers, and Shrines, deducts Gold Stars, and blocks unaffordable/Trophy items', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    career.grantStars(160);
    const { container } = await makePause(career);
    byClass(container, 'title-wardrobe-btn').click();

    const bank = byClass(container, 'wardrobe-star-bank');
    const cta = byClass(container, 'wardrobe-equip-btn');
    assert.equal(bank.textContent, '★ 160');

    // Selecting affordable Sunscreen Tourist (55 ★) offers Unlock · ★ 55
    byData(container, 'skinId', 'tourist').click();
    assert.equal(cta.textContent, 'Unlock · ★ 55');
    assert.equal(cta.disabled, false);
    cta.click();
    assert.equal(career.goldStars, 105);
    assert.equal(career.equippedSkin, 'tourist');
    assert.equal(bank.textContent, '★ 105');
    assert.equal(cta.textContent, 'Equipped ✓');
    assert.equal(cta.disabled, true);

    // Selecting Stunt Gary (120 ★) when balance is 105 ★ disables purchase with Need ★ 120
    byData(container, 'skinId', 'stunt').click();
    assert.equal(cta.textContent, 'Need ★ 120');
    assert.equal(cta.disabled, true);

    // Selecting Silver Deity Gary (Trophy) shows Locked · Trophy
    byData(container, 'skinId', 'silver').click();
    assert.equal(cta.textContent, 'Locked · Trophy');
    assert.equal(cta.disabled, true);

    // Switch to Powers tab and buy Sakura Breeze (90 ★)
    byData(container, 'tab', 'powers').click();
    assert.equal(cardsIn(byClass(container, 'wardrobe-grid')).length, 5);
    byData(container, 'powerFxId', 'sakura').click();
    assert.equal(cta.textContent, 'Unlock · ★ 90');
    assert.equal(cta.disabled, false);
    cta.click();
    assert.equal(career.goldStars, 15);
    assert.equal(career.equippedPowerFx, 'sakura');
    assert.equal(cta.textContent, 'Equipped ✓');

    // Switch to Shrines tab: Campfire (60 ★) unaffordable with 15 ★, Golden Gary is Trophy
    byData(container, 'tab', 'shrines').click();
    assert.equal(cardsIn(byClass(container, 'wardrobe-grid')).length, 6);
    byData(container, 'shrineId', 'campfire').click();
    assert.equal(cta.textContent, 'Need ★ 60');
    assert.equal(cta.disabled, true);
    byData(container, 'shrineId', 'goldengary').click();
    assert.equal(cta.textContent, 'Locked · Trophy');
    assert.equal(cta.disabled, true);

    assert.equal(new CareerStore().equippedPowerFx, 'sakura');
    assert.equal(new CareerStore().equippedSkin, 'tourist');
  });
});

test('locked skin previews revert cleanly on tab switch and on Locker close', async () => {
  await withFakeDomAsync(async () => {
    const previews: Array<{ id: string; active: boolean }> = [];
    const { container } = await makePause(new CareerStore(), previews);
    byClass(container, 'title-wardrobe-btn').click();
    byData(container, 'skinId', 'deity').click();
    assert.deepEqual(previews.at(-1), { id: 'deity', active: true });

    // Switching away from Gary tab reverts unowned preview to equipped skin
    byData(container, 'tab', 'powers').click();
    assert.deepEqual(previews.at(-1), { id: 'classic', active: true });

    // Returning to Gary tab restores preview, and closing Locker reverts cleanly
    byData(container, 'tab', 'gary').click();
    assert.deepEqual(previews.at(-1), { id: 'deity', active: true });
    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    assert.deepEqual(previews.at(-1), { id: 'classic', active: false });
  });
});

test('Citations tab lists all 21 bounties with progress bars, closest-first sorting, and PAID badges', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    career.recordWin({
      levelId: 'tutorial',
      deaths: 1,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: ['tutorial', 'mt-blunder', 'mt-wipeout'],
    });
    // Record 12 clutch saves (12/15 = 80%) so Close Call sorts ahead of untouched bounties.
    career.recordSimEvents(
      Array.from({ length: 12 }, () => ({ type: 'clutchSave' as const, x: 0, y: 0, refund: 8 })),
    );

    const { container } = await makePause(career);
    byClass(container, 'title-wardrobe-btn').click();
    const citationsTab = byData(container, 'tab', 'citations');
    assert.equal(citationsTab.classList.contains('has-unseen'), true, 'Citations tab should flag newly completed bounties on Locker open');
    citationsTab.click();
    assert.equal(citationsTab.classList.contains('has-unseen'), false, 'viewing Citations tab clears its unseen badge');

    assert.equal(byClass(container, 'wardrobe-citation-progress-pill').textContent, '1 / 21 Completed');

    // Active tab defaults to 20 incomplete bounties sorted closest-to-done first
    const activeSlips = allByClass(container, 'bounty-slip');
    assert.equal(activeSlips.length, 20);
    assert.equal(activeSlips[0].dataset.citationId, 'close-call');

    // All tab shows all 21 bounties, with completed foothills-graduate stamped PAID
    byData(container, 'citationFilter', 'all').click();
    const allSlips = allByClass(container, 'bounty-slip');
    assert.equal(allSlips.length, 21);
    const doneSlip = byData(container, 'citationId', 'foothills-graduate');
    assert.equal(doneSlip.classList.contains('is-done'), true);
    assert.match(byClass(doneSlip, 'bounty-seal').textContent, /PAID/);

    // Done tab shows only the 1 completed bounty
    byData(container, 'citationFilter', 'done').click();
    assert.equal(allByClass(container, 'bounty-slip').length, 1);
  });
});

test('Run Summary renders HR Stipend receipt, Trophy Citation equips, and Open Locker CTA', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const winResult = career.recordWin({
      levelId: 'tutorial',
      deaths: 0,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 3,
      shrinesBuilt: 3,
      synergiesCount: 2,
      clutchSavesCount: 1,
      sprintRecords: { tutorial: { medal: 'deity' } },
      allLevelIds: ['tutorial', 'mt-blunder', 'mt-wipeout'],
    });
    const root = new FakeElement('div');
    let opened = 0;
    const summary = new RunSummary(root as unknown as HTMLElement, {
      onEquipSkin: (id) => career.equipSkin(id),
      onEquipShrine: (id) => career.equipShrine(id),
      onOpenWardrobe: () => { opened++; },
      getEquippedSkin: () => career.equippedSkin,
      getEquippedShrine: () => career.equippedShrine,
    });
    summary.setLatestUnlocks(winResult.newlyUnlocked, winResult.payout);

    assert.match(byClass(root, 'summary-stipend-total').textContent, /\+\d+ ★ Earned/);
    assert.ok(allByClass(root, 'summary-stipend-chip').length >= 3);
    assert.match(byClass(root, 'summary-unlocks-title').textContent, /New Heaven HR Citations/);

    // Silver Ascension trophy unlocks Silver Deity Gary with 1-click Equip
    const equipSilver = byData(root, 'equipSkin', 'silver');
    equipSilver.click();
    assert.equal(career.equippedSkin, 'silver');
    assert.equal(equipSilver.textContent, 'Equipped ✓');
    assert.equal(equipSilver.disabled, true);

    const openBtn = byClass(root, 'summary-wardrobe-btn');
    assert.equal(openBtn.textContent, 'Open Locker');
    openBtn.click();
    assert.equal(opened, 1);
  });
});

test('Citation toasts display +★ reward, Trophy unlock copy, and survive HUD auto-restart resets', async () => {
  const dom = installFakeDom();
  const timers: Array<() => void> = [];
  dom.window.setTimeout = (fn: () => void) => { timers.push(fn); return timers.length; };
  try {
    const { Hud } = await import('../src/ui/hud');
    const parent = new FakeElement('div');
    let stamps = 0;
    const hud = new Hud(parent as unknown as HTMLElement, () => { stamps++; });
    const silverCitation = CITATIONS.find((c) => c.id === 'silver-ascension')!;
    const foothillsCitation = CITATIONS.find((c) => c.id === 'foothills-graduate')!;

    hud.showCitationToast(silverCitation, citationTrophyLabel(silverCitation));
    hud.showCitationToast(foothillsCitation, citationTrophyLabel(foothillsCitation));
    assert.equal(byClass(parent, 'citation-toast-eyebrow').textContent, `CITATION · +${silverCitation.rewardStars} ★`);
    assert.equal(byClass(parent, 'citation-toast-title').textContent, 'SILVER ASCENSION');
    assert.equal(byClass(parent, 'citation-toast-skin').textContent, 'Unlocked: Silver Deity Gary');
    assert.equal(stamps, 1);

    hud.reset({ mode: 'sprint', modifiers: { ironGary: true }, loadout: ['gust', 'earth'], level: { tutorialSteps: [] }, gary: { x: 0 } } as unknown as Sim);
    assert.equal(byClass(parent, 'citation-toast-title').textContent, 'SILVER ASCENSION');

    timers.shift()?.();
    assert.equal(byClass(parent, 'citation-toast-eyebrow').textContent, `CITATION · +${foothillsCitation.rewardStars} ★`);
    assert.equal(byClass(parent, 'citation-toast-title').textContent, 'FOOTHILLS GRADUATE');
    assert.equal(stamps, 2);
  } finally {
    dom.restore();
  }
});

test('Clear personal bests leaves Career intact; Reset Locker & Citations is separate', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    career.grantStars(100);
    career.buySkin('tourist');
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
    assert.ok(localStorage.getItem(CAREER_STORAGE_KEY)?.includes('tourist'));

    const reset = byText(parent, 'button', 'Reset');
    reset.click();
    byText(parent, 'button', 'Confirm reset?').click();
    assert.equal(career.equippedSkin, 'classic');
    assert.equal(career.goldStars, 0);
    assert.deepEqual(career.value.unlockedCitations, []);
    assert.equal(career.equipSkin('tourist'), false);
    panel.onClose();
  });
});

test('Locker pins top controls and footer inspector outside the scrollable grid', async () => {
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

test('Shuffle toggle is disabled with one owned skin and persists once a second is owned', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    const { container } = await makePause(career);
    byClass(container, 'title-wardrobe-btn').click();
    const shuffle = byClass(container, 'wardrobe-shuffle-btn');
    assert.equal(shuffle.disabled, true);
    shuffle.click();
    assert.equal(career.value.shuffleUnlocked, false);

    career.grantStars(100);
    career.buySkin('tourist');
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

test('Locker scales to a 45-skin catalog with pinned footer, focus scrolling and Owned/Locked filters', () => {
  withFakeDom(() => {
    const catalog: GarySkinDef[] = Array.from({ length: 45 }, (_, index) => {
      if (index === 0) return { ...GARY_SKINS[0] };
      if (index === 1) return { ...GARY_SKINS[1] };
      return {
        id: `extra-skin-${index}` as GarySkinId,
        name: `Extra Outfit ${index + 1}`,
        tagline: GARY_SKINS[4].tagline,
        price: 75,
        citationId: null,
        unlockSource: 'stars',
      };
    });
    const career = new CareerStore();
    career.grantStars(100);
    career.buySkin('tourist');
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
    assert.equal(byData(root, 'filter', 'owned').textContent, 'Owned (2)');
    assert.equal(byData(root, 'filter', 'locked').textContent, 'Locked (43)');

    const target = allCards[40];
    target.focus();
    assert.equal(target.scrollIntoViewCalls.length, 1);
    assert.deepEqual(target.scrollIntoViewCalls[0], { block: 'nearest', behavior: 'smooth' });

    byData(root, 'filter', 'owned').click();
    assert.equal(cardsIn(grid).length, 2);
    byData(root, 'filter', 'locked').click();
    assert.equal(cardsIn(grid).length, 43);
    assert.equal(career.equippedSkin, 'tourist', 'filtering must never unequip the active skin');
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
  assert.match(wardrobeCss, /\.wardrobe-grid\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-citations-list\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-kit-strip\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.bounty-spotlight\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-stage-btn\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /#game\.reduced-motion\s+\.wardrobe-skin-card\.is-trophy::before/);
  assert.match(wardrobeCss, /#game\.reduced-motion\s+\.locker-issued-stamp/);
  assert.match(wardrobeCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(pauseCss, /\.pause-panel\s*>\s*\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
});

test('Active Kit strip reflects equipped combo, updates live on equip, and jumps directly to each tab', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    career.grantStars(300);
    career.buySkin('tourist');
    career.buyPowerFx('sakura');
    career.buyShrine('campfire');

    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show();

    const garyChip = byData(root, 'kitSlot', 'gary');
    const powersChip = byData(root, 'kitSlot', 'powers');
    const shrinesChip = byData(root, 'kitSlot', 'shrines');
    assert.match(garyChip.textContent, /Sunscreen Tourist/);
    assert.match(powersChip.textContent, /Sakura Breeze/);
    assert.match(shrinesChip.textContent, /Campfire & Marshmallows/);

    // Clicking a kit chip jumps straight to that tab and selects the equipped item
    shrinesChip.click();
    assert.equal(view.currentTab, 'shrines');
    assert.equal(byData(root, 'shrineId', 'campfire').classList.contains('is-selected'), true);

    powersChip.click();
    assert.equal(view.currentTab, 'powers');
    assert.equal(byData(root, 'powerFxId', 'sakura').classList.contains('is-selected'), true);

    // Equipping Classic Heaven updates the kit chip live
    byData(root, 'powerFxId', 'classic').click();
    assert.match(powersChip.textContent, /Classic Heaven/);

    garyChip.click();
    assert.equal(view.currentTab, 'gary');
    assert.equal(byData(root, 'skinId', 'tourist').classList.contains('is-selected'), true);
    view.close();
  });
});

test('buying fires onCelebrate("buy"), stamps ISSUED!, and updates Star Bank accurately', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    career.grantStars(150);
    const celebrations: Array<'equip' | 'buy'> = [];
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      onCelebrate: (kind) => celebrations.push(kind),
      prefersReducedMotion: () => true,
    });
    view.show();

    const touristCard = byData(root, 'skinId', 'tourist');
    assert.equal(touristCard.classList.contains('is-affordable'), true);
    touristCard.click();
    byClass(root, 'wardrobe-equip-btn').click();

    assert.deepEqual(celebrations, ['buy']);
    assert.equal(career.goldStars, 95);
    assert.equal(byClass(root, 'wardrobe-star-bank').textContent, '★ 95');
    assert.equal(touristCard.classList.contains('is-issued'), true);
    assert.equal(byClass(root, 'locker-issued-stamp').textContent, 'ISSUED!');

    // Equipping an already-owned item fires onCelebrate('equip')
    byData(root, 'skinId', 'classic').click();
    assert.deepEqual(celebrations, ['buy', 'equip']);
    view.close();
  });
});

test('Powers/Shrines previews, Pose!/Test FX stage buttons, Prestige glow, and full revert on tab switch & close', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const skinPreviews: string[] = [];
    const fxPreviews: Array<{ id: string; fireDemo?: boolean }> = [];
    const shrinePreviews: Array<string | null> = [];
    const prestigeCalls: boolean[] = [];
    let poseCalls = 0;
    const testFxCalls: string[] = [];
    let stageAvailable = true;

    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: (id) => skinPreviews.push(id),
      onPreviewPowerFx: (id, fireDemo) => fxPreviews.push({ id, fireDemo }),
      onPreviewShrine: (id) => shrinePreviews.push(id),
      onPrestigeHighlight: (active) => prestigeCalls.push(active),
      onPoseGary: () => { poseCalls++; },
      onTestPowerFx: (id) => testFxCalls.push(id),
      hasStage: () => stageAvailable,
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show();

    // Gary tab shows Pose! stage button when Title stage is active
    const stageBtn = byClass(root, 'wardrobe-stage-btn');
    assert.equal(stageBtn.hidden, false);
    assert.equal(stageBtn.textContent, 'Pose!');
    stageBtn.click();
    assert.equal(poseCalls, 1);

    // Selecting locked Trophy skin activates prestige highlight
    byData(root, 'skinId', 'deity').click();
    assert.equal(skinPreviews.at(-1), 'deity');
    assert.equal(prestigeCalls.at(-1), true);

    // Switching to Powers tab reverts skin preview, clears prestige, shows Test FX, and previews selected FX
    byData(root, 'lockerTab', 'powers').click();
    assert.equal(skinPreviews.at(-1), 'classic');
    assert.equal(prestigeCalls.at(-1), false);
    assert.equal(stageBtn.hidden, false);
    assert.equal(stageBtn.textContent, 'Test FX');

    byData(root, 'powerFxId', 'volcanic').click();
    assert.deepEqual(fxPreviews.at(-1), { id: 'volcanic', fireDemo: true });
    stageBtn.click();
    assert.deepEqual(testFxCalls, ['volcanic']);

    // Switching to Shrines tab reverts Power FX preview, hides stage button, previews selected shrine
    byData(root, 'lockerTab', 'shrines').click();
    assert.deepEqual(fxPreviews.at(-1), { id: 'classic', fireDemo: false });
    assert.equal(stageBtn.hidden, true);
    assert.equal(shrinePreviews.at(-1), 'classic');

    byData(root, 'shrineId', 'goldengary').click();
    assert.equal(shrinePreviews.at(-1), 'goldengary');
    assert.equal(prestigeCalls.at(-1), true);

    // Closing Locker reverts skin, Power FX, shrine (null), and prestige highlight (false)
    view.close();
    assert.equal(skinPreviews.at(-1), 'classic');
    assert.deepEqual(fxPreviews.at(-1), { id: 'classic', fireDemo: false });
    assert.equal(shrinePreviews.at(-1), null);
    assert.equal(prestigeCalls.at(-1), false);

    // When opened from Run Summary (no 3D stage), Pose! / Test FX stay hidden
    stageAvailable = false;
    view.show();
    byData(root, 'lockerTab', 'gary').click();
    assert.equal(stageBtn.hidden, true);
    byData(root, 'lockerTab', 'powers').click();
    assert.equal(stageBtn.hidden, true);
    view.close();
  });
});

test('Citations tab pins Next Payout spotlight for closest unfinished bounty while keeping all 21 slips', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    // 14 / 15 clutch saves = 93.3% progress -> Close Call is closest to completion
    career.recordSimEvents(
      Array.from({ length: 14 }, () => ({ type: 'clutchSave' as const, x: 0, y: 0, refund: 8 })),
    );
    career.recordWin({
      levelId: 'tutorial',
      deaths: 2,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: ['tutorial', 'mt-blunder', 'mt-wipeout'],
    });

    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show();
    byData(root, 'lockerTab', 'citations').click();

    const spotlight = byClass(root, 'bounty-spotlight');
    assert.equal(spotlight.hidden, false);
    assert.equal(spotlight.dataset.spotlightCitation, 'close-call');
    assert.match(spotlight.textContent, /NEXT PAYOUT/);
    assert.match(spotlight.textContent, /Close Call/);

    // All filter keeps all 21 .bounty-slip cards AND displays the spotlight
    byData(root, 'citationFilter', 'all').click();
    assert.equal(spotlight.hidden, false);
    assert.equal(allByClass(root, 'bounty-slip').length, 21);

    // Done filter hides the Next Payout spotlight
    byData(root, 'citationFilter', 'done').click();
    assert.equal(spotlight.hidden, true);
    assert.equal(allByClass(root, 'bounty-slip').length, 1);

    view.close();
  });
});

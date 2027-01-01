import { COLLECTIONS } from '../src/sim/cosmetic-sets';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { CITATIONS, emptyCareerState, GARY_SKINS, citationTrophyLabel, type GarySkinDef, type GarySkinId } from '../src/sim/citations';
import type { Sim } from '../src/sim/sim';
import { CareerStore, CAREER_STORAGE_KEY } from '../src/ui/career-store';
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

const { WardrobeView } = await import('../src/ui/wardrobe-view');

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

async function openLocker(
  container: FakeElement,
  pause: Awaited<ReturnType<typeof makePause>>['pause'],
) {
  byClass(container, 'title-wardrobe-btn').click();
  await pause.whenWardrobeReady();
}

test('Locker opens from Title with 4 category tabs and Back returns to Title cleanly', async () => {
  await withFakeDomAsync(async () => {
    const { container, pause } = await makePause();
    const menu = byClass(container, 'pause-menu');
    assert.equal(menu.dataset.view, 'title');
    const titleBtn = byClass(container, 'title-wardrobe-btn');
    assert.match(titleBtn.innerHTML, /Locker/);
    await openLocker(container, pause);
    assert.equal(menu.dataset.view, 'wardrobe');
    assert.equal(menu.classList.contains('is-title-wardrobe'), true);

    for (const tab of ['gary', 'powers', 'shrines', 'citations'] as const) {
      assert.ok(byData(container, 'tab', tab), `missing tab ${tab}`);
    }

    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    assert.equal(menu.dataset.view, 'title');
  });
});

test('Career starts with an available expedition, exposes citations and records, and keeps Locker on outfits', async () => {
  await withFakeDomAsync(async () => {
    const { container, pause, career } = await makePause();
    byClass(container, 'title-rank-badge').click();
    const locker = await pause.whenWardrobeReady();
    assert.equal(byClass(container, 'career-stats').hidden, false);
    const goal = byClass(container, 'bounty-spotlight').dataset.spotlightCitation;
    const expedition = CITATIONS.find(citation => citation.id === goal);
    assert.ok(expedition?.levelId && career.isLevelUnlocked(expedition.levelId));
    const pages = allByClass(container, 'career-page');
    pages[1].click();
    assert.equal(byClass(container, 'wardrobe-citations-list').hidden, false);
    pages[2].click();
    assert.equal(byClass(container, 'wardrobe-citations-list').hidden, true);
    assert.ok(byClass(container, 'career-records'));
    pages[3].click();
    assert.ok(allByClass(container, 'hr-ladder-step').some(step => step.dataset.rankStep === String(career.rank.rank)));
    pages[0].click();
    assert.equal(byClass(container, 'shift-note').hidden, false);
    locker.backButton.click();
    await openLocker(container, pause);
    assert.equal(locker.currentTab, 'gary');
    assert.equal(byClass(container, 'shift-note').hidden, true);
    locker.backButton.click();
    byClass(container, 'title-rank-badge').click();
    assert.equal(locker.currentTab, 'citations');
  });
});

test('backing out before the lazy Locker chunk finishes mounting never opens or leaks previews', async () => {
  await withFakeDomAsync(async () => {
    const previews: Array<{ id: string; active: boolean }> = [];
    const { container, pause } = await makePause(new CareerStore(), previews);
    const menu = byClass(container, 'pause-menu');
    byClass(container, 'title-wardrobe-btn').click();
    assert.equal(menu.dataset.view, 'wardrobe');
    // Immediately close via Back before the lazy chunk resolves.
    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    assert.equal(menu.dataset.view, 'title');
    await pause.whenWardrobeReady();
    assert.equal(menu.dataset.view, 'title');
    assert.equal(previews.length, 0);
  });
});

test('re-opening Locker before the lazy chunk resolves only calls show() once', async () => {
  await withFakeDomAsync(async () => {
    const previews: Array<{ id: string; active: boolean }> = [];
    const { container, pause } = await makePause(new CareerStore(), previews);
    const menu = byClass(container, 'pause-menu');
    byClass(container, 'title-wardrobe-btn').click();
    byText(byClass(container, 'wardrobe-view'), 'button', 'Back').click();
    byClass(container, 'title-wardrobe-btn').click();
    assert.equal(menu.dataset.view, 'wardrobe');
    await pause.whenWardrobeReady();
    assert.equal(menu.dataset.view, 'wardrobe');
    assert.equal(previews.length, 1, 'rapid reopen should only trigger a single preview show()');
  });
});

test('Locker buys affordable items across Gary, Powers, and Shrines, deducts Gold Stars, and blocks unaffordable/Trophy items', async () => {
  await withFakeDomAsync(async () => {
    const career = new CareerStore();
    career.grantStars(160);
    const { container, pause } = await makePause(career);
    await openLocker(container, pause);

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

    // Selecting Stunt Gary (progression-locked until Mt. Wipeout) shows Clear Mt. Wipeout
    byData(container, 'skinId', 'stunt').click();
    assert.equal(cta.textContent, 'Clear Mt. Wipeout');
    assert.equal(cta.disabled, true);

    // Selecting Silver Deity Gary (Trophy) shows Locked · Trophy
    byData(container, 'skinId', 'silver').click();
    assert.equal(cta.textContent, 'Locked · Trophy');
    assert.equal(cta.disabled, true);

    // Switch to Powers tab and buy Sakura Breeze (90 ★)
    byData(container, 'tab', 'powers').click();
    assert.equal(cardsIn(byClass(container, 'wardrobe-grid')).length, 6);
    byData(container, 'powerFxId', 'sakura').click();
    assert.equal(cta.textContent, 'Unlock · ★ 90');
    assert.equal(cta.disabled, false);
    cta.click();
    assert.equal(career.goldStars, 15);
    assert.equal(career.equippedPowerFx, 'sakura');
    assert.equal(cta.textContent, 'Equipped ✓');

    // Back on Gary tab: HR Safety Intern (starter, 90 ★) is now unaffordable with 15 ★ -> Need ★ 90
    byData(container, 'tab', 'gary').click();
    byData(container, 'skinId', 'safety').click();
    assert.equal(cta.textContent, 'Need ★ 90');
    assert.equal(cta.disabled, true);

    // Switch to Shrines tab: Campfire (60 ★) unaffordable with 15 ★, Golden Gary is Trophy
    byData(container, 'tab', 'shrines').click();
    assert.equal(cardsIn(byClass(container, 'wardrobe-grid')).length, 10);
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
    const { container, pause } = await makePause(new CareerStore(), previews);
    await openLocker(container, pause);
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

test('Citations tab lists all 24 bounties with progress bars, closest-first sorting, and PAID badges', async () => {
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

    const { container, pause } = await makePause(career);
    await openLocker(container, pause);
    const citationsTab = byData(container, 'tab', 'citations');
    assert.equal(citationsTab.classList.contains('has-unseen'), true, 'Citations tab should flag newly completed bounties on Locker open');
    citationsTab.click();
    assert.equal(citationsTab.classList.contains('has-unseen'), false, 'viewing Citations tab clears its unseen badge');

    assert.match(byClass(container, 'bounty-footer-summary').textContent, new RegExp(`Completed 1 / ${CITATIONS.length} Citations`));

    // Active tab defaults to incomplete bounties sorted closest-to-done first
    const activeSlips = allByClass(container, 'bounty-slip');
    assert.equal(activeSlips.length, CITATIONS.length - 1);
    assert.equal(activeSlips[0].dataset.citationId, 'close-call');

    // All tab shows all bounties, with completed foothills-graduate stamped PAID
    byData(container, 'citationFilter', 'all').click();
    const allSlips = allByClass(container, 'bounty-slip');
    assert.equal(allSlips.length, CITATIONS.length);
    const doneSlip = byData(container, 'citationId', 'foothills-graduate');
    assert.equal(doneSlip.classList.contains('is-done'), true);
    assert.match(byClass(doneSlip, 'bounty-seal').textContent, /PAID/);

    // Done tab shows only the 1 completed bounty
    byData(container, 'citationFilter', 'done').click();
    assert.equal(allByClass(container, 'bounty-slip').length, 1);
  });
});

test('Climb review pages keep every citation reachable and return to the summit on a new review', () => {
  withFakeDom(() => {
    const root = new FakeElement('div');
    const nav = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    summary.attachPages(nav as unknown as HTMLElement);
    const earned = CITATIONS.slice(0, 5).map(citation => citation.id);
    summary.setLatestUnlocks(earned);
    byData(nav, 'review', 'pay').click();
    assert.equal(root.dataset.page, 'pay');
    const cards = allByClass(root, 'summary-unlock-card');
    const visible = () => cards.filter(card => !card.hidden).map(card => card.dataset.citationId);
    const seen = new Set(visible());
    const next = byClass(root, 'citation-pager').children.at(-1)!;
    for (let i = 0; i < earned.length; i++) {
      next.click();
      visible().forEach(id => seen.add(id));
    }
    assert.deepEqual([...seen], earned);
    summary.setLatestUnlocks([]);
    assert.equal(root.dataset.page, 'summit');
    assert.ok(!nav.children.some(button => button.dataset.review === 'pay'));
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
    const stipendChips = allByClass(root, 'summary-stipend-chip');
    assert.ok(stipendChips.length >= 3);
    assert.equal(stipendChips.length, winResult.payout.items.length);
    for (const [index, item] of winResult.payout.items.entries()) {
      assert.equal(stipendChips[index].textContent, `${item.label} +${item.stars}`);
    }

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
    const { container, pause } = await makePause();
    await openLocker(container, pause);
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
    const { container, pause } = await makePause(career);
    await openLocker(container, pause);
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
    const filterTabs = allByClass(root, 'wardrobe-filter-tabs').find(
      (node) => node.getAttribute('aria-label') === 'Filter locker items',
    );
    assert.ok(filterTabs);
    assert.equal(filterTabs.hidden, false, '45-skin catalog keeps All/Owned/Locked filters visible');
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
  assert.match(wardrobeCss, /\.wardrobe-controls\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-filter-tabs\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-power-subtabs\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.bounty-spotlight\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-stage-btn\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(wardrobeCss, /\.wardrobe-view\.no-controls\s+\.wardrobe-grid-scroll\s*\{[^}]*border-top:\s*2px\s+solid/);
  assert.doesNotMatch(wardrobeCss, /\.summary-stipend\b/, 'Run Summary stipend CSS must stay in pause.css so it renders before lazy Locker loads');
  assert.match(pauseCss, /\.summary-stipend\s*\{/);
  assert.match(pauseCss, /\.summary-locker-link\s*\{[^}]*cursor:\s*pointer;/);
  assert.match(wardrobeCss, /#game\.reduced-motion\s+\.wardrobe-skin-card\.is-trophy::before/);
  assert.match(wardrobeCss, /#game\.reduced-motion\s+\.locker-issued-stamp/);
  assert.match(wardrobeCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(pauseCss, /\.pause-panel\s*>\s*\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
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
    assert.equal(stageBtn.textContent, 'Test Gust');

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

test('Citations tab pins Next Payout spotlight for closest unfinished bounty while keeping all 24 slips', () => {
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

    // All filter keeps all .bounty-slip cards AND displays the spotlight
    byData(root, 'citationFilter', 'all').click();
    assert.equal(spotlight.hidden, false);
    assert.equal(allByClass(root, 'bounty-slip').length, CITATIONS.length);

    // Done filter hides the Next Payout spotlight
    byData(root, 'citationFilter', 'done').click();
    assert.equal(spotlight.hidden, true);
    assert.equal(allByClass(root, 'bounty-slip').length, 1);

    view.close();
  });
});

test('Powers tab displays 6 sub-pills with per-catalog custom-SVG cards, live filter counts, and contextual stage labels', () => {
  withFakeDom(() => {
    localStorage.setItem(
      'keep-gary-alive:career-v1',
      JSON.stringify({
        version: 2,
        v2Migrated: true,
        progressionMigrated: true,
        campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle'],
        claimedRanks: [1, 2, 3],
      }),
    );
    const career = new CareerStore();
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
      hasStage: () => true,
    });
    view.show();
    byData(root, 'lockerTab', 'powers').click();

    const strip = byClass(root, 'wardrobe-power-subtabs');
    assert.equal(strip.hidden, false);
    const itemFilterWrap = allByClass(root, 'wardrobe-filter-tabs').find(
      (node) => node.getAttribute('aria-label') === 'Filter locker items',
    );
    assert.ok(itemFilterWrap);
    assert.equal(itemFilterWrap.hidden, true, 'Powers 6-item catalogs hide All/Owned/Locked');
    assert.equal(strip.getAttribute('role'), 'tablist');
    assert.equal(strip.getAttribute('aria-label'), 'Power cosmetics');
    const subtabs = ['gust', 'earth', 'boulder', 'nimbus', 'tether', 'chrono'] as const;
    for (const subtab of subtabs) {
      const button = byData(root, 'powerSubtab', subtab);
      assert.ok(button, `missing ${subtab} sub-pill`);
      assert.equal(button.getAttribute('role'), 'tab');
    }
    assert.equal(byData(root, 'powerSubtab', 'gust').textContent, 'Gust');
    assert.equal(byData(root, 'powerSubtab', 'earth').textContent, 'Earth');
    assert.equal(byData(root, 'powerSubtab', 'boulder').textContent, 'Boulder');
    assert.equal(byData(root, 'powerSubtab', 'nimbus').textContent, 'Nimbus');
    assert.equal(byData(root, 'powerSubtab', 'tether').textContent, 'Tether');

    const expectedLabels: Record<(typeof subtabs)[number], string> = {
      gust: 'Test Gust',
      earth: 'Test Earth',
      boulder: 'Test Boulder',
      nimbus: 'Test Nimbus',
      tether: 'Test Tether',
      chrono: 'Test Chrono',
    };
    const expectedCounts: Record<(typeof subtabs)[number], number> = {
      gust: 6,
      earth: 6,
      boulder: 6,
      nimbus: 6,
      tether: 6,
      chrono: 6,
    };
    const stageBtn = byClass(root, 'wardrobe-stage-btn');
    for (const subtab of subtabs) {
      byData(root, 'powerSubtab', subtab).click();
      assert.equal(byData(root, 'powerSubtab', subtab).getAttribute('aria-selected'), 'true');
      const count = expectedCounts[subtab];
      assert.equal(byData(root, 'filter', 'all').textContent, `All (${count})`);
      assert.equal(byData(root, 'filter', 'owned').textContent, 'Owned (1)');
      assert.equal(byData(root, 'filter', 'locked').textContent, `Locked (${count - 1})`);
      const cards = cardsIn(byClass(root, 'wardrobe-grid'));
      assert.equal(cards.length, count, `${subtab} should show ${count} cosmetic cards`);
      for (const card of cards) {
        const icon = byClass(card, 'wardrobe-tile-icon');
        assert.match(icon.innerHTML, /<svg[^>]*viewBox="0 0 44 44"/);
      }
      assert.equal(stageBtn.hidden, false);
      assert.equal(stageBtn.textContent, expectedLabels[subtab]);
    }

    // Sub-tab strip hides cleanly on the non-Powers tabs.
    for (const tab of ['gary', 'shrines', 'citations'] as const) {
      byData(root, 'lockerTab', tab).click();
      assert.equal(strip.hidden, true, `subtab strip should hide on ${tab}`);
    }
    byData(root, 'lockerTab', 'powers').click();
    assert.equal(strip.hidden, false);
    view.close();
  });
});

test('Locker hides filter tabs on small catalogs and resets filters so switching tabs never hides items', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show();

    const itemFilterWrap = allByClass(root, 'wardrobe-filter-tabs').find(
      (node) => node.getAttribute('aria-label') === 'Filter locker items',
    );
    assert.ok(itemFilterWrap);
    assert.equal(itemFilterWrap.hidden, false, 'Gary (16 skins) keeps filter tabs visible');
    assert.equal(byClass(root, 'wardrobe-controls').hidden, false);

    // Put Gary in the Locked filter, then switch to small catalogs that hide the filter bar.
    byData(root, 'filter', 'locked').click();
    assert.equal(cardsIn(byClass(root, 'wardrobe-grid')).length, 15);

    byData(root, 'lockerTab', 'powers').click();
    assert.equal(itemFilterWrap.hidden, true, 'Powers 6-item sub-tabs hide filter tabs');
    assert.equal(byClass(root, 'wardrobe-controls').hidden, false, 'Powers keeps the power sub-switcher');
    const subCounts = { gust: 6, earth: 6, boulder: 6, nimbus: 6, tether: 6, chrono: 6 } as const;
    for (const subtab of ['gust', 'earth', 'boulder', 'nimbus', 'tether', 'chrono'] as const) {
      byData(root, 'powerSubtab', subtab).click();
      assert.equal(itemFilterWrap.hidden, true, `${subtab} should keep filter tabs hidden`);
      assert.equal(
        cardsIn(byClass(root, 'wardrobe-grid')).length,
        subCounts[subtab],
        `${subtab} should show all ${subCounts[subtab]} items`,
      );
    }

    byData(root, 'lockerTab', 'shrines').click();
    assert.equal(itemFilterWrap.hidden, false, 'Shrines 10-item catalog keeps filter tabs visible');
    assert.equal(byClass(root, 'wardrobe-controls').hidden, false, 'Shrines keeps the filter controls row');
    assert.equal(byData(root, 'filter', 'all').textContent, 'All (10)');
    assert.equal(byData(root, 'filter', 'owned').textContent, 'Owned (1)');
    assert.equal(byData(root, 'filter', 'locked').textContent, 'Locked (9)');
    assert.equal(cardsIn(byClass(root, 'wardrobe-grid')).length, 10, 'Shrines should show all 10 items');
    assert.equal(root.classList.contains('no-controls'), false, 'Shrines tab keeps filter controls visible');

    // Returning to Gary still shows All (the stale Locked filter was reset, not trapped).
    byData(root, 'lockerTab', 'gary').click();
    assert.equal(root.classList.contains('no-controls'), false);
    assert.equal(itemFilterWrap.hidden, false);
    assert.equal(byData(root, 'filter', 'all').getAttribute('aria-selected'), 'true');
    assert.equal(cardsIn(byClass(root, 'wardrobe-grid')).length, 16);
    view.close();
  });
});

test('buying and equipping Earth, Boulder, and Nimbus cosmetics deducts stars, celebrates, stamps ISSUED!, and persists', () => {
  withFakeDom(() => {
    localStorage.setItem(
      'keep-gary-alive:career-v1',
      JSON.stringify({
        version: 2,
        v2Migrated: true,
        progressionMigrated: true,
        campaignClears: ['tutorial', 'mt-blunder'],
        claimedRanks: [1, 2],
        goldStars: 500,
      }),
    );
    const career = new CareerStore();
    const celebrations: Array<'equip' | 'buy'> = [];
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      onCelebrate: (kind) => celebrations.push(kind),
      prefersReducedMotion: () => true,
      hasStage: () => true,
    });
    view.show();
    byData(root, 'lockerTab', 'powers').click();
    const cta = byClass(root, 'wardrobe-equip-btn');

    byData(root, 'powerSubtab', 'earth').click();
    byData(root, 'earthSkinId', 'cabinet').click();
    assert.equal(cta.textContent, 'Unlock · ★ 80');
    cta.click();
    assert.equal(career.goldStars, 420);
    assert.equal(career.equippedEarthSkin, 'cabinet');
    assert.equal(byClass(root, 'wardrobe-star-bank').textContent, '★ 420');
    assert.equal(byClass(root, 'locker-issued-stamp').textContent, 'ISSUED!');
    assert.equal(byData(root, 'earthSkinId', 'cabinet').classList.contains('is-issued'), true);

    byData(root, 'powerSubtab', 'boulder').click();
    byData(root, 'boulderSkinId', 'cheese').click();
    assert.equal(cta.textContent, 'Unlock · ★ 85');
    cta.click();
    assert.equal(career.goldStars, 335);
    assert.equal(career.equippedBoulderSkin, 'cheese');
    assert.equal(byClass(root, 'locker-issued-stamp').textContent, 'ISSUED!');

    byData(root, 'powerSubtab', 'nimbus').click();
    byData(root, 'nimbusSkinId', 'trampoline').click();
    assert.equal(cta.textContent, 'Unlock · ★ 80');
    cta.click();
    assert.equal(career.goldStars, 255);
    assert.equal(career.equippedNimbusSkin, 'trampoline');
    assert.equal(byClass(root, 'locker-issued-stamp').textContent, 'ISSUED!');
    assert.deepEqual(celebrations, ['buy', 'buy', 'buy']);

    // Equipping an owned skin again fires the equip celebration.
    byData(root, 'powerSubtab', 'earth').click();
    byData(root, 'earthSkinId', 'classic').click();
    assert.equal(career.equippedEarthSkin, 'classic');
    assert.deepEqual(celebrations, ['buy', 'buy', 'buy', 'equip']);

    const reloaded = new CareerStore();
    assert.equal(reloaded.equippedEarthSkin, 'classic');
    assert.equal(reloaded.equippedBoulderSkin, 'cheese');
    assert.equal(reloaded.equippedNimbusSkin, 'trampoline');
    view.close();
  });
});

test('Power sub-tabs, main tabs, and closing the Locker revert previews and run contextual Test CTAs', () => {
  withFakeDom(() => {
    localStorage.setItem(
      'keep-gary-alive:career-v1',
      JSON.stringify({
        version: 2,
        v2Migrated: true,
        progressionMigrated: true,
        campaignClears: ['tutorial', 'mt-blunder'],
        claimedRanks: [1, 2],
      }),
    );
    const career = new CareerStore();
    const fxPreviews: Array<{ id: string; fireDemo?: boolean }> = [];
    const earthPreviews: Array<{ id: string | null; trigger?: boolean }> = [];
    const boulderPreviews: Array<{ id: string | null; trigger?: boolean }> = [];
    const nimbusPreviews: Array<{ id: string | null; trigger?: boolean }> = [];
    const testPowerCalls: Array<[string, string]> = [];
    const testFxCalls: string[] = [];
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
      hasStage: () => true,
      onPreviewPowerFx: (id, fireDemo) => fxPreviews.push({ id, fireDemo }),
      onPreviewEarthSkin: (id, trigger) => earthPreviews.push({ id, trigger }),
      onPreviewBoulderSkin: (id, trigger) => boulderPreviews.push({ id, trigger }),
      onPreviewNimbusSkin: (id, trigger) => nimbusPreviews.push({ id, trigger }),
      onTestPowerFx: (id) => testFxCalls.push(id),
      onTestPowerSkin: (...args: unknown[]) => {
        testPowerCalls.push([String(args[0]), String(args[1])]);
      },
    });
    view.show();
    byData(root, 'lockerTab', 'powers').click();
    const stageBtn = byClass(root, 'wardrobe-stage-btn');
    stageBtn.click();
    assert.deepEqual(testFxCalls, ['classic']);

    byData(root, 'powerSubtab', 'earth').click();
    assert.equal(earthPreviews.at(-1)?.id, 'classic');
    assert.equal(boulderPreviews.at(-1)?.id, null);
    assert.equal(nimbusPreviews.at(-1)?.id, null);
    assert.deepEqual(fxPreviews.at(-1), { id: 'classic', fireDemo: false });
    byData(root, 'earthSkinId', 'cabinet').click();
    assert.equal(earthPreviews.at(-1)?.id, 'cabinet');
    assert.equal(earthPreviews.at(-1)?.trigger, true);
    stageBtn.click();
    assert.deepEqual(testPowerCalls.at(-1), ['earth', 'cabinet']);

    byData(root, 'powerSubtab', 'boulder').click();
    assert.equal(earthPreviews.at(-1)?.id, null);
    assert.equal(boulderPreviews.at(-1)?.id, 'classic');
    byData(root, 'boulderSkinId', 'meteor').click();
    assert.equal(boulderPreviews.at(-1)?.id, 'meteor');
    stageBtn.click();
    assert.deepEqual(testPowerCalls.at(-1), ['boulder', 'meteor']);

    byData(root, 'powerSubtab', 'nimbus').click();
    assert.equal(boulderPreviews.at(-1)?.id, null);
    assert.equal(nimbusPreviews.at(-1)?.id, 'classic');
    byData(root, 'nimbusSkinId', 'ufo').click();
    assert.equal(nimbusPreviews.at(-1)?.id, 'ufo');
    stageBtn.click();
    assert.deepEqual(testPowerCalls.at(-1), ['nimbus', 'ufo']);

    byData(root, 'powerSubtab', 'gust').click();
    assert.equal(nimbusPreviews.at(-1)?.id, null);
    assert.deepEqual(fxPreviews.at(-1), { id: 'classic', fireDemo: false });

    byData(root, 'powerSubtab', 'boulder').click();
    byData(root, 'lockerTab', 'shrines').click();
    assert.equal(earthPreviews.at(-1)?.id, null);
    assert.equal(boulderPreviews.at(-1)?.id, null);
    assert.equal(nimbusPreviews.at(-1)?.id, null);
    assert.deepEqual(fxPreviews.at(-1), { id: 'classic', fireDemo: false });

    byData(root, 'lockerTab', 'powers').click();
    byData(root, 'powerSubtab', 'earth').click();
    career.grantStars(150);
    career.buyEarthSkin('pancakes');
    byData(root, 'earthSkinId', 'crystal').click();
    assert.equal(career.equippedEarthSkin, 'pancakes');
    view.close();
    assert.equal(earthPreviews.at(-1)?.id, null);
    assert.equal(boulderPreviews.at(-1)?.id, null);
    assert.equal(nimbusPreviews.at(-1)?.id, null);
    assert.deepEqual(fxPreviews.at(-1), { id: 'classic', fireDemo: false });
  });
});

test('Opening Locker clears only skin/shrine unseen dots while keeping Career unseen citations intact', async () => {
  await withFakeDomAsync(async () => {
    const { container, pause, career } = await makePause();
    career.recordWin({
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
    assert.ok(career.value.unseenSkins.length > 0);
    assert.ok(career.value.unseenCitations.length > 0);

    // Opening Locker on Gary clears unseen skins/shrines, but preserves Career's unseen citations dot.
    await openLocker(container, pause);
    const locker = await pause.whenWardrobeReady();
    assert.equal(career.value.unseenSkins.length, 0);
    assert.equal(career.value.unseenShrines.length, 0);
    assert.ok(career.value.unseenCitations.length > 0);

    // Closing back to Title keeps the Career unseen badge visible until Career is actually opened.
    locker.backButton.click();
    assert.match(byClass(container, 'title-rank-badge').innerHTML, /title-count-pill is-new/);

    byClass(container, 'title-rank-badge').click();
    assert.equal(career.value.unseenCitations.length, 0);
  });
});

test('Climb review tabs and citation pager emit paper cues and layout callbacks without firing on initial render', () => {
  withFakeDom(() => {
    const root = new FakeElement('div');
    const nav = new FakeElement('div');
    const cues: string[] = [];
    let layoutCalls = 0;
    const summary = new RunSummary(root as unknown as HTMLElement, {
      onEquipSkin: () => false,
      onOpenWardrobe: () => {},
      onCue: (cue) => cues.push(cue),
      onLayoutChange: () => { layoutCalls++; },
    });
    summary.attachPages(nav as unknown as HTMLElement);
    summary.setLatestUnlocks(CITATIONS.slice(0, 4).map((c) => c.id));
    assert.deepEqual(cues, [], 'initial programmatic render must not play a paper cue');
    const initialLayouts = layoutCalls;
    assert.ok(initialLayouts > 0);

    byData(nav, 'review', 'pay').click();
    assert.deepEqual(cues, ['paper']);
    assert.ok(layoutCalls > initialLayouts);

    const nextBtn = byClass(root, 'citation-pager').children.at(-1)!;
    nextBtn.click();
    assert.deepEqual(cues, ['paper', 'paper']);
  });
});

test('Chrono previews stay separate from purchases, unseen dots propagate, and the Audacity reward equips from Results', () => {
  withFakeDom(() => {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({
      ...emptyCareerState(), goldStars: 500, campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage'],
      unlockedCitations: ['audacity-survivor'],
      ownedChronoSkins: ['classic', 'heaven-hr'],
      unseenChronoSkins: ['heaven-hr'],
    }));
    const career = new CareerStore();
    const root = new FakeElement('div');
    let preview: string | null = null;
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {}, onBack: () => {}, hasStage: () => true, getSprintRecords: () => ({}),
      onPreviewChronoSkin: id => { preview = id; },
    });
    view.show();
    assert.ok(byData(root, 'lockerTab', 'powers').classList.contains('has-unseen'));
    byData(root, 'lockerTab', 'powers').click();
    assert.ok(byData(root, 'powerSubtab', 'chrono').classList.contains('has-unseen'));
    byData(root, 'powerSubtab', 'chrono').click();
    byData(root, 'chronoSkinId', 'universe').click();
    assert.equal(preview, 'universe');
    assert.equal(career.equippedChronoSkin, 'classic');
    byClass(root, 'wardrobe-equip-btn').click();
    assert.equal(career.equippedChronoSkin, 'universe');
    view.close();
    assert.equal(preview, null);
    assert.equal(career.value.unseenChronoSkins.length, 0);
    const report = new FakeElement('div');
    const summary = new RunSummary(report as unknown as HTMLElement, {
      onEquipSkin: () => false, onOpenWardrobe: () => {},
      getEquippedChrono: () => career.equippedChronoSkin,
      onEquipChrono: id => career.equipChronoSkin(id),
    });
    summary.setLatestUnlocks(['audacity-survivor']);
    byData(report, 'equipChronoSkin', 'heaven-hr').click();
    assert.equal(new CareerStore().equippedChronoSkin, 'heaven-hr');
  });
});

test('Citations tab surfaces Chrono trophy labels on completed Mirage and Audacity bounties', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    career.unlockAll();
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {}, onBack: () => {}, getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show();
    byData(root, 'lockerTab', 'citations').click();
    byData(root, 'citationFilter', 'all').click();
    const mirage = byData(root, 'citationId', 'mirage-survivor');
    const audacity = byData(root, 'citationId', 'audacity-survivor');
    assert.match(byClass(mirage, 'bounty-seal').textContent, /Hourglass Relic · Chrono/);
    assert.match(byClass(audacity, 'bounty-seal').textContent, /Heaven HR · Chrono/);
    view.close();
  });
});

test('Collections require every piece, persist together and lose the pennant when mixed', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const initial = career.value;
    for (const set of COLLECTIONS) assert.equal(career.equipCollection(set), false);
    assert.deepEqual(career.value, initial);
    career.unlockAll();
    const balance = career.goldStars;
    const expectedNewSets: Record<string, Record<string, string>> = {
      'Sun & Sand': {
        equippedSkin: 'nomad', equippedChronoSkin: 'hourglass',
        equippedShrine: 'oasis', equippedTetherSkin: 'lasso',
      },
      'Overtime Approved': {
        equippedSkin: 'executive', equippedTetherSkin: 'velvetRope',
        equippedShrine: 'approvedStamp', equippedChronoSkin: 'heaven-hr',
      },
      'Lava Luau': {
        equippedSkin: 'tiki', equippedPowerFx: 'volcanic',
        equippedShrine: 'tikiAltar', equippedTetherSkin: 'vine',
      },
    };
    for (const name of Object.keys(expectedNewSets)) {
      assert.ok(COLLECTIONS.some((set) => set.name === name), `missing collection ${name}`);
    }
    for (const set of COLLECTIONS) {
      assert.ok(career.equipCollection(set));
      assert.equal(new CareerStore().collection, set);
      assert.equal(career.goldStars, balance);
      const expected = expectedNewSets[set.name];
      if (expected) {
        for (const [key, value] of Object.entries(expected)) {
          assert.equal((career.value as unknown as Record<string, unknown>)[key], value, `${set.name}.${key}`);
        }
      }
      career.equipSkin('classic');
      assert.equal(career.collection, undefined);
    }
  });
});

test('Inspecting and comparing a locked collection piece never equips or buys it', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const root = new FakeElement('div');
    const previews: GarySkinId[] = [];
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: id => previews.push(id), onBack: () => {}, hasStage: () => true,
      getSprintRecords: () => ({}),
    });
    view.show('sets');
    const before = career.value;
    byData(root, 'piece', 'tourist').click();
    const compare = allByClass(root, 'showcase-control')[1];
    compare.click();
    compare.click();
    assert.deepEqual(previews.slice(-3), ['tourist', 'classic', 'tourist']);
    assert.deepEqual(career.value, before);
    view.close();
    assert.equal(previews.at(-1), 'classic');
  });
});

test('buying a skin from the Locked filter switches to Owned with the newly equipped skin visible and selected', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    career.grantStars(150);
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show('gary');

    // Filter down to purchasable/locked skins, select tourist, and buy it.
    byData(root, 'filter', 'locked').click();
    assert.equal(byData(root, 'filter', 'locked').classList.contains('is-active'), true);
    byData(root, 'skinId', 'tourist').click();
    byClass(root, 'wardrobe-equip-btn').click();

    assert.equal(career.equippedSkin, 'tourist');
    assert.equal(byData(root, 'filter', 'owned').classList.contains('is-active'), true);
    assert.equal(byData(root, 'filter', 'locked').classList.contains('is-active'), false);
    const gridCards = cardsIn(byClass(root, 'wardrobe-grid'));
    const touristCard = gridCards.find((card) => card.dataset.skinId === 'tourist');
    assert.ok(touristCard, 'newly bought skin should stay visible in the Owned grid');
    assert.equal(touristCard.classList.contains('is-equipped'), true);
    assert.equal(touristCard.classList.contains('is-issued'), true);
    view.close();
  });
});

test('Locker shows progression requirements on mountain-gated skins while keeping grandfathered owned skins usable', () => {
  withFakeDom(() => {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({
      ...emptyCareerState(),
      goldStars: 500,
      ownedSkins: ['classic', 'nomad'],
    }));
    const career = new CareerStore();
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const previews: string[] = [];
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: (skin) => { previews.push(skin); },
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show('gary');

    // Progression-locked skin (Volcano Explorer requires Mt. Sizzle) can still be previewed, shows lock requirement, and disables Buy.
    const explorerCard = byData(root, 'skinId', 'explorer');
    assert.equal(explorerCard.classList.contains('is-progression-locked'), true);
    explorerCard.click();
    assert.equal(previews.at(-1), 'explorer');
    const cta = byClass(root, 'wardrobe-equip-btn');
    assert.equal(cta.disabled, true);
    assert.equal(cta.textContent, 'Clear Mt. Sizzle');
    assert.match(byClass(root, 'wardrobe-requirement').textContent ?? '', /Mt\. Sizzle/);

    // Grandfathered Mirage Nomad (owned without clearing Mt. Mirage) stays owned and equippable.
    const nomadCard = byData(root, 'skinId', 'nomad');
    assert.equal(nomadCard.classList.contains('is-progression-locked'), false);
    nomadCard.click();
    assert.equal(career.equippedSkin, 'nomad');
    assert.equal(cta.textContent, 'Equipped ✓');
    view.close();
  });
});

test('Citations are surfaced directly on Summit Results, Career Overview, and Locker trophy cards', () => {
  withFakeDom(() => {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({
      ...emptyCareerState(),
      unlockedCitations: ['foothills-graduate', 'close-call'],
    }));
    const career = new CareerStore();

    // 1. Run Summary surfaces newly earned citation pills right on the Summit pane.
    const sumRoot = new FakeElement('div');
    const summitPane = new FakeElement('div');
    summitPane.dataset.pane = 'summit';
    const payPane = new FakeElement('div');
    payPane.dataset.pane = 'pay';
    sumRoot.append(summitPane, payPane);
    (sumRoot as unknown as { querySelector: (sel: string) => FakeElement | null }).querySelector = (sel: string) =>
      sel.includes('summit') ? summitPane : sel.includes('pay') ? payPane : null;
    let openedCareerCitation: string | undefined;
    const summary = new RunSummary(sumRoot as unknown as HTMLElement, {
      onEquipSkin: () => false,
      onOpenWardrobe: () => {},
      onOpenCareer: (focus) => {
        if (focus?.tab === 'citations') openedCareerCitation = focus.citationId;
      },
    });
    summary.setLatestUnlocks(['foothills-graduate', 'close-call']);
    const pills = allByClass(summitPane, 'summary-earned-citation-pill');
    assert.equal(pills.length, 2);
    pills[0].click();
    assert.equal(openedCareerCitation, 'foothills-graduate');

    // 2. Career Overview displays clickable earned citation chips and defaults Citations view to All when earned > 0.
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.show('citations');
    const overviewChips = allByClass(root, 'career-citation-chip');
    assert.equal(overviewChips.length, 2);
    overviewChips[0].click();
    assert.equal(byData(root, 'citationFilter', 'all').classList.contains('is-active'), true);
    assert.ok(allByClass(root, 'bounty-slip').some((s) => s.dataset.citationId === 'foothills-graduate' && s.classList.contains('is-done')));

    // 3. Locker Trophy items offer a direct View Citation › jump into Citations.
    view.show('gary');
    byData(root, 'skinId', 'silver').click();
    const jumpBtn = byData(root, 'jumpCitation', 'silver-ascension');
    jumpBtn.click();
    assert.equal(view.currentTab, 'citations');
    assert.ok(allByClass(root, 'bounty-slip').some((s) => s.dataset.citationId === 'silver-ascension' && s.classList.contains('is-focused')));
    view.close();
  });
});

test('closed Locker ignores CareerStore updates instead of rebuilding hidden DOM', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view.close();
    let renders = 0;
    (view as unknown as { render: () => void }).render = () => { renders += 1; };

    career.grantStars(25);
    assert.equal(renders, 0, 'closed Locker should not render on career updates');

    view.show();
    assert.equal(renders, 1);
    career.grantStars(25);
    assert.equal(renders, 2, 'open Locker should still render on career updates');
    view.close();
  });
});

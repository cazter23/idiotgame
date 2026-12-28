import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import {
  applyClimbWin,
  emptyCareerState,
  parseCareerState,
  type ClimbWinSnapshot,
} from '../src/sim/citations';
import { LEVELS, getLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import {
  STORY_DOCUMENT_IDS,
  STORY_FILMS_BY_CASE,
  parseStoryState,
  selectJanetComment,
} from '../src/sim/story-state';
import {
  collectAffordableItems,
  computeCampaignCta,
  getRewardCounts,
} from '../src/ui/campaign-cta';
import { CAREER_STORAGE_KEY, CareerStore } from '../src/ui/career-store';
import { RunSummary } from '../src/ui/run-summary';
import { SettingsStore } from '../src/ui/settings';
import { FakeElement, installFakeDom, withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const ALL_LEVEL_IDS = LEVELS.map((level) => level.id);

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

function byData(root: FakeElement, key: string, value: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.dataset[key] === value) found = node;
  });
  return found;
}

function winSnap(overrides: Partial<ClimbWinSnapshot> = {}): ClimbWinSnapshot {
  return {
    levelId: 'tutorial',
    deaths: 1,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: {},
    bestDevotionStreak: 0,
    sprintRecords: {},
    allLevelIds: ALL_LEVEL_IDS,
    mode: 'casual',
    officialSprint: false,
    ...overrides,
  };
}

test('first clear vs repeat clear vs Sprint vs custom level story eligibility', () => {
  const fresh = emptyCareerState();

  // Official Sprint on an uncleared case must NOT trigger first campaign clear or pending arrival.
  const sprintRes = applyClimbWin(
    fresh,
    winSnap({ levelId: 'tutorial', mode: 'sprint', officialSprint: true }),
  );
  assert.equal(sprintRes.isFirstCampaignClear, false);
  assert.deepEqual(sprintRes.state.story.pendingArrivals, []);
  assert.deepEqual(sprintRes.state.story.enteredCases, []);

  // Practice Sprint must NOT trigger first campaign clear either.
  const practiceRes = applyClimbWin(
    fresh,
    winSnap({ levelId: 'tutorial', mode: 'sprint', officialSprint: false }),
  );
  assert.equal(practiceRes.isFirstCampaignClear, false);
  assert.deepEqual(practiceRes.state.story.pendingArrivals, []);

  // Non-campaign custom level must NOT trigger first campaign clear or story state.
  const customRes = applyClimbWin(
    fresh,
    winSnap({ levelId: 'custom-community-course', mode: 'casual' }),
  );
  assert.equal(customRes.isFirstCampaignClear, false);
  assert.deepEqual(customRes.state.story.pendingArrivals, []);
  assert.deepEqual(customRes.state.story.enteredCases, []);

  // First eligible casual clear of tutorial.
  const firstRes = applyClimbWin(fresh, winSnap({ levelId: 'tutorial', deaths: 2 }));
  assert.equal(firstRes.isFirstCampaignClear, true);
  assert.deepEqual(firstRes.state.story.enteredCases, ['tutorial']);
  assert.deepEqual(firstRes.state.story.pendingArrivals, ['tutorial']);
  assert.equal(firstRes.promotions.length, 1);

  // Repeat clear of tutorial: no duplicate promotion, payout first-clear bonus, or pending arrival.
  const repeatRes = applyClimbWin(firstRes.state, winSnap({ levelId: 'tutorial', deaths: 0 }));
  assert.equal(repeatRes.isFirstCampaignClear, false);
  assert.deepEqual(repeatRes.state.story.pendingArrivals, ['tutorial']);
  assert.equal(repeatRes.promotions.length, 0);
  assert.equal(
    repeatRes.payout.items.some((item) => item.label === 'First Clear'),
    false,
  );
});

test('story state migration backfills cleared chapters without surprise queues or invented discoveries', () => {
  const legacySave = JSON.stringify({
    ...emptyCareerState(),
    progressionMigrated: true,
    storyMigrated: false,
    story: undefined,
    campaignClears: ['tutorial', 'mt-blunder'],
    claimedRanks: [1, 2],
    unseenLevels: [],
    unseenPowers: [],
  });
  const migrated = parseCareerState(legacySave);
  assert.equal(migrated.storyMigrated, true);
  assert.deepEqual(migrated.story.enteredCases, ['tutorial', 'mt-blunder']);
  assert.deepEqual(migrated.story.handledFilms, [
    ...STORY_FILMS_BY_CASE.tutorial,
    ...STORY_FILMS_BY_CASE['mt-blunder'],
  ]);
  // Never invent discoveries, unread docs, or pending title arrivals.
  assert.deepEqual(migrated.story.discoveries, []);
  assert.deepEqual(migrated.story.readDocuments, []);
  assert.deepEqual(migrated.story.pendingArrivals, []);
  // Merely unlocked mt-wipeout must NOT be marked entered.
  assert.equal(migrated.story.enteredCases.includes('mt-wipeout'), false);
});

test('malformed and partial story saves filter unknown IDs and deduplicate safely', () => {
  const raw = JSON.stringify({
    ...emptyCareerState(),
    storyMigrated: true,
    story: {
      version: 99,
      enteredCases: ['tutorial', 'tutorial', 'fake-peak', 123, null],
      handledFilms: ['001A', '001A', '999Z', false],
      discoveries: ['001-d1', '001-d1', 'secret-bug'],
      readDocuments: [STORY_DOCUMENT_IDS[0], STORY_DOCUMENT_IDS[0], 'doc-999-x9'],
      pendingArrivals: ['mt-blunder', 'mt-blunder', 'bogus'],
    },
  });
  const parsed = parseCareerState(raw);
  assert.equal(parsed.story.version, 1);
  assert.deepEqual(parsed.story.enteredCases, ['tutorial']);
  assert.deepEqual(parsed.story.handledFilms, ['001A']);
  assert.deepEqual(parsed.story.discoveries, ['001-d1']);
  assert.deepEqual(parsed.story.readDocuments, [STORY_DOCUMENT_IDS[0]]);
  assert.deepEqual(parsed.story.pendingArrivals, ['mt-blunder']);

  // Totally corrupt story field should fall back safely without losing career progress.
  const corruptStory = parseCareerState(
    JSON.stringify({
      ...emptyCareerState(),
      goldStars: 120,
      campaignClears: ['tutorial'],
      storyMigrated: true,
      story: 'not-an-object',
    }),
  );
  assert.equal(corruptStory.goldStars, 120);
  assert.deepEqual(corruptStory.story.enteredCases, ['tutorial']);
  assert.deepEqual(corruptStory.story.pendingArrivals, []);

  // Invalid JSON overall falls back cleanly.
  const invalidJson = parseCareerState('{broken');
  assert.deepEqual(invalidJson.story.pendingArrivals, []);

  // Canonical document registry stays at 24 unique IDs.
  assert.equal(new Set(STORY_DOCUMENT_IDS).size, 24);

  // Pure helper with non-array fields stays safe.
  const partial = parseStoryState({ enteredCases: 42, handledFilms: {} }, ['tutorial'], true);
  assert.deepEqual(partial.enteredCases, []);
  assert.deepEqual(partial.handledFilms, []);
});

test('CareerStore persists story mutations, consolidates pending arrivals, and clears story on reset', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    store.recordCaseEntry('tutorial');
    store.recordCaseEntry('not-a-real-case');
    store.markFilmHandled('001A');
    assert.equal(store.recordDiscovery('001-d1'), true);
    assert.equal(store.recordDiscovery('001-d1'), false);
    store.markDocumentRead('doc-001-c1');

    // Simulate two clears before returning to title -> consolidated in campaign order.
    store.recordWin(winSnap({ levelId: 'tutorial' }));
    store.recordWin(winSnap({ levelId: 'mt-blunder' }));
    assert.deepEqual(store.pendingArrivals, ['tutorial', 'mt-blunder']);

    // Reload preserves everything before consume.
    const reloaded = new CareerStore();
    assert.deepEqual(reloaded.story.enteredCases, ['tutorial', 'mt-blunder']);
    assert.deepEqual(reloaded.story.handledFilms, ['001A']);
    assert.deepEqual(reloaded.story.discoveries, ['001-d1']);
    assert.deepEqual(reloaded.story.readDocuments, ['doc-001-c1']);
    assert.deepEqual(reloaded.consumePendingArrivals(), ['tutorial', 'mt-blunder']);
    assert.deepEqual(reloaded.pendingArrivals, []);
    assert.deepEqual(reloaded.consumePendingArrivals(), []);

    // unlockAll() sandbox must not fabricate pending arrivals or discoveries.
    const sandbox = new CareerStore();
    sandbox.reset();
    sandbox.unlockAll();
    assert.deepEqual(sandbox.pendingArrivals, []);
    assert.deepEqual(sandbox.story.discoveries, []);

    // Career reset clears story completely while leaving settings untouched.
    const settings = new SettingsStore(false);
    settings.update({ reducedMotion: true });
    reloaded.reset();
    assert.deepEqual(reloaded.story, {
      version: 1,
      legacyOrientationAccess: false,
      enteredCases: [],
      handledFilms: [],
      discoveries: [],
      readDocuments: [],
      pendingArrivals: [],
    });
    assert.equal(settings.value.reducedMotion, true);
    assert.ok(localStorage.getItem(CAREER_STORAGE_KEY));
  });
});

test('Janet review selection follows strict priority order', () => {
  // Zero deaths wins over everything else.
  assert.equal(
    selectJanetComment({ deaths: 0, friendlyFireDeaths: 5, shrines: 10, clutchSaves: 8 }),
    "I've checked twice. Apparently this is correct.",
  );
  // Friendly fire >= 3 beats deaths >= 10, shrines, and clutch saves.
  assert.equal(
    selectJanetComment({ deaths: 12, friendlyFireDeaths: 3, shrines: 6, clutchSaves: 4 }),
    'You have read the job description, yes?',
  );
  // Total deaths >= 10 beats shrines and clutch saves.
  assert.equal(
    selectJanetComment({ deaths: 10, friendlyFireDeaths: 1, shrines: 7, clutchSaves: 4 }),
    'Afterlife Processing would like a word.',
  );
  // Shrines >= 5 beats clutch saves.
  assert.equal(
    selectJanetComment({ deaths: 3, friendlyFireDeaths: 0, shrines: 5, clutchSaves: 4 }),
    "We've had to register another religion.",
  );
  // Clutch saves >= 3.
  assert.equal(
    selectJanetComment({ deaths: 2, friendlyFireDeaths: 0, shrines: 2, clutchSaves: 3 }),
    'I have developed a nervous twitch.',
  );
  // Fallback.
  assert.equal(
    selectJanetComment({ deaths: 2, friendlyFireDeaths: 1, shrines: 1, clutchSaves: 1 }),
    'One human returned in serviceable condition.',
  );
});

test('contextual campaign CTA adapts to fresh, promoted, returning, and completed careers', () => {
  const fresh = emptyCareerState();
  const freshCta = computeCampaignCta(fresh);
  assert.equal(freshCta.kind, 'fresh');
  assert.equal(freshCta.label, 'Begin first assignment');
  assert.equal(freshCta.targetLevelId, 'tutorial');

  // Newly promoted after clearing Foothills.
  const promoted = applyClimbWin(fresh, winSnap({ levelId: 'tutorial' })).state;
  const promoCta = computeCampaignCta(promoted);
  assert.equal(promoCta.kind, 'promoted');
  assert.equal(promoCta.label, `Start ${getLevel('mt-blunder')!.name}`);
  assert.equal(promoCta.targetLevelId, 'mt-blunder');

  // Returning player who already dismissed NEW/pending arrival for Blunder.
  const returning = {
    ...promoted,
    unseenLevels: [],
    story: { ...promoted.story, pendingArrivals: [] },
  };
  const continueCta = computeCampaignCta(returning);
  assert.equal(continueCta.kind, 'continue');
  assert.equal(continueCta.label, 'Continue campaign');
  assert.equal(continueCta.targetLevelId, 'mt-blunder');

  // Completed campaign.
  const completed = {
    ...returning,
    campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage', 'mt-audacity'],
  };
  const doneCta = computeCampaignCta(completed);
  assert.equal(doneCta.kind, 'complete');
  assert.equal(doneCta.label, 'Choose an assignment');
  assert.equal(doneCta.targetLevelId, null);
});

test('first clear defaults focus to Return to Heaven HR, preserves unseen badges on title return, and deep-links rewards', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const career = new CareerStore();
    const sim = new Sim({ levelId: 'tutorial', seed: 42 });
    const container = new FakeElement('div');
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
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
      career,
    );

    // Clear Sunny Foothills (first eligible campaign clear).
    pause.recordClimb(true);
    const winRes = career.recordWin(winSnap({ levelId: 'tutorial', deaths: 0 }));
    const newlyAffordable = collectAffordableItems(career.value, 0);
    pause.setLatestUnlocks(winRes.newlyUnlocked, winRes.payout, winRes.promotions, {
      isFirstCampaignClear: winRes.isFirstCampaignClear,
      newlyAffordable,
    });
    pause.openSummary();

    const summaryView = byClass(container, 'summary-view')!;
    const returnBtn = byClass(summaryView, 'summary-title-btn')!;
    const nextBtn = byClass(summaryView, 'travel-ticket')!;
    assert.equal(returnBtn.textContent, 'Return to Heaven HR');
    assert.equal(returnBtn.classList.contains('primary'), true);
    assert.equal(document.activeElement, returnBtn);
    assert.equal(nextBtn.hidden, false);
    assert.equal(nextBtn.classList.contains('primary'), false);
    assert.match(nextBtn.textContent, /Mt\. Blunder/);

    // Janet review memo renders on casual RunSummary (innerHTML string in FakeElement).
    const runSummaryEl = byClass(summaryView, 'run-summary')!;
    assert.match(runSummaryEl.innerHTML, /data-janet-review/);
    assert.match(runSummaryEl.innerHTML, /— Janet/);

    // Return to title: consumes pending arrival once, preserves unseen Citation badge!
    const beforeCounts = getRewardCounts(career.value);
    assert.ok(beforeCounts.unseenCitations > 0);
    returnBtn.trigger('click');
    const menu = byClass(container, 'pause-menu')!;
    assert.equal(menu.dataset.view, 'title');
    assert.deepEqual(career.pendingArrivals, []);
    const afterCounts = getRewardCounts(career.value);
    assert.equal(afterCounts.unseenCitations, beforeCounts.unseenCitations);

    const arrivalNote = byClass(container, 'title-arrival-note')!;
    assert.equal(arrivalNote.hidden, false);
    assert.match(arrivalNote.textContent, /Case #001/);

    const titleStart = byClass(byClass(container, 'title-view')!, 'primary')!;
    assert.equal(titleStart.textContent, 'Start climb');

    // Repeat clear puts continuation back as primary rather than forcing Return to Heaven HR.
    pause.recordClimb(true);
    const repeatRes = career.recordWin(winSnap({ levelId: 'tutorial', deaths: 2 }));
    pause.setLatestUnlocks(repeatRes.newlyUnlocked, repeatRes.payout, repeatRes.promotions, {
      isFirstCampaignClear: repeatRes.isFirstCampaignClear,
      newlyAffordable: [],
    });
    assert.equal(returnBtn.classList.contains('primary'), false);
    assert.equal(nextBtn.classList.contains('primary'), true);
  } finally {
    dom.restore();
  }
});

test('RunSummary deep-links Citation and Locker rewards with exact focus targets', () => {
  withFakeDom(() => {
    const root = new FakeElement('div');
    const payPane = new FakeElement('div');
    payPane.dataset.pane = 'pay';
    root.appendChild(payPane);

    let openedCareer: unknown = null;
    let openedLocker: unknown = null;
    const summary = new RunSummary(root as unknown as HTMLElement, {
      onEquipSkin: () => false,
      onOpenWardrobe: (focus) => { openedLocker = focus; },
      onOpenCareer: (focus) => { openedCareer = focus; },
    });

    const state = emptyCareerState();
    const affordable = collectAffordableItems({ ...state, goldStars: 120 }, 0);
    summary.setLatestUnlocks(['mirage-survivor'], null, [], {
      isFirstCampaignClear: true,
      newlyAffordable: affordable,
    });

    const citeLink = byData(root, 'inspectCitation', 'mirage-survivor')!;
    citeLink.click();
    assert.deepEqual(openedCareer, {
      tab: 'citations',
      citationId: 'mirage-survivor',
      citationFilter: 'all',
    });

    const trophyLink = byData(root, 'viewLockerItem', 'hourglass')!;
    trophyLink.click();
    assert.deepEqual(openedLocker, {
      tab: 'powers',
      powerSubtab: 'chrono',
      chronoSkinId: 'hourglass',
      filter: 'owned',
    });

    const affordableChip = byClass(root, 'summary-affordable-chip')!;
    affordableChip.click();
    assert.deepEqual(openedLocker, affordable[0].focus);
  });
});

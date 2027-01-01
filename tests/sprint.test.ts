// Sunset Sprint: canonical determinism, Zeal flow, Feather Landings, tailwind, miracles,
// official death resets, records/medals, and UI mode wiring.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import Matter from 'matter-js';
import { Atmosphere } from '../src/render/atmosphere';
import { FEATHER, GARY, SHRINES, SPRINT, SYNERGY } from '../src/sim/config';
import { LEVELS, getLevel } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';
import { verifySprintReplay } from '../src/sim/sprint-replay';
import { ALL_SYNERGY_KINDS } from '../src/sim/synergies';
import { TutorialState } from '../src/ui/tutorial-state';
import {
  COURSE_REVISION,
  SPRINT_BESTS_KEY,
  formatSprintTime,
  nextSprintMedal,
  parseAllSprintRecords,
  sprintMedalForTime,
  updateSprintRecord,
  type SprintRecord,
} from '../src/ui/run-records';
import { RunSummary } from '../src/ui/run-summary';
import { FakeElement, installFakeDom } from './fake-dom';
import { makeTestLevel, run } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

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

function byData(root: FakeElement, key: string, value: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.dataset[key] === value) found = node;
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

const TARGETS = { seed: 4242, bronzeSeconds: 60, silverSeconds: 50, goldSeconds: 40, deitySeconds: 30 };

test('Sunset Sprint uses a canonical seed per mountain unless an explicit seed is passed', () => {
  const a = new Sim({ levelId: 'tutorial', mode: 'sprint' });
  const b = new Sim({ levelId: 'tutorial', mode: 'sprint' });
  assert.equal(a.mode, 'sprint');
  assert.equal(a.sprintPractice, true, 'without Iron Gary, Sprint is Practice');
  assert.equal(a.officialSprint, false);
  assert.deepEqual(
    a.hazards.map((h) => h.lurePoint()),
    b.hazards.map((h) => h.lurePoint()),
  );
  for (let i = 0; i < 6; i++) assert.equal(a.random(), b.random());

  const explicit = new Sim({ levelId: 'tutorial', mode: 'sprint', seed: 99 });
  const again = new Sim({ levelId: 'tutorial', mode: 'sprint', seed: 99 });
  assert.equal(explicit.random(), again.random());
});

test('Zeal builds on clean uphill walking, decays while stalled in place, and resets on daze/death', () => {
  const sim = new Sim({ level: makeTestLevel(), mode: 'sprint' });
  const g = sim.gary;
  run(sim, 1.5);
  assert.ok(g.zeal > 0, `expected Zeal to build, got ${g.zeal}`);
  assert.ok(sim.peakZeal >= g.zeal);
  assert.ok(g.zealSpeedFactor(sim.now) >= SPRINT.baseSpeedFactor);

  const beforeDecay = g.zeal;
  // Stationary hesitation during notice decays Zeal; clean forward movement preserves it.
  Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
  g.previousX = g.x;
  g.setState('notice', sim.now);
  (g as unknown as { target: unknown }).target = {
    kind: 'bear',
    alluring: () => true,
    lurePoint: () => ({ x: g.x + 100, y: g.y }),
    noticeSteering: () => ({ mode: 'stop' }),
    removed: false,
  };
  g.update(sim.now + 500, sim.hazards);
  assert.ok(g.zeal < beforeDecay, 'stationary notice hesitation should decay Zeal');

  g.zeal = 0.7;
  g.daze(sim.now, false);
  assert.equal(g.zeal, 0);
  g.zeal = 0.5;
  g.kill(sim.now, 'Oops.', 'splat');
  assert.equal(g.zeal, 0);
});

test('in-stride miracles keep Gary in wander, boost Zeal and Faith, and never save an Official checkpoint', () => {
  const sim = new Sim({
    level: makeTestLevel({ sprint: TARGETS }),
    mode: 'sprint',
    modifiers: { ironGary: true },
  });
  const g = sim.gary;
  sim.drainEvents();
  g.zeal = 0.2;
  sim.powers.energy = 10;
  const checkpoint = { ...sim.checkpoint };
  (sim as unknown as { buildShrine(now: number, helper: 'gust'): void }).buildShrine(sim.now, 'gust');

  assert.equal(g.state, 'wander');
  assert.ok(Math.abs(g.zeal - (0.2 + SPRINT.miracleZealBoost)) < 1e-9);
  assert.ok(g.miracleSurgeUntil >= sim.now + SPRINT.miracleSurgeMs);
  assert.equal(sim.miracles, 1);
  assert.equal(sim.shrines.length, 1);
  assert.ok(sim.powers.energy > 10, 'shrine should refill Faith');
  assert.deepEqual(sim.checkpoint, checkpoint, 'Official Sprint never saves checkpoints');
  const shrine = sim.drainEvents().find((e): e is Extract<SimEvent, { type: 'shrine' }> => e.type === 'shrine');
  assert.ok(shrine);
  assert.equal(shrine.inStride, true);

  const practice = new Sim({
    level: makeTestLevel({ sprint: TARGETS }),
    mode: 'sprint',
  });
  Matter.Body.setPosition(practice.gary.body, { x: 300, y: practice.terrain.heightAt(300) - GARY.radius - 4 });
  (practice as unknown as { buildShrine(now: number, helper: 'gust'): void }).buildShrine(practice.now, 'gust');
  assert.ok(practice.checkpoint.x > practice.level.start.x, 'Practice saves checkpoints');
});

test('Zeal scales passive Faith regeneration', () => {
  const sim = new Sim({ level: makeTestLevel(), mode: 'sprint' });
  sim.powers.energy = 0;
  sim.powers.update(sim.now, 0, 1);
  const base = sim.powers.energy;
  sim.powers.energy = 0;
  sim.powers.update(sim.now, 0, 1 + SPRINT.zealFaithBonus);
  const boosted = sim.powers.energy;
  assert.ok(Math.abs(boosted - base * (1 + SPRINT.zealFaithBonus)) < 1e-6);
});

test('forward Tailwind gusts use the higher daze threshold and nudge Zeal; backward gusts daze normally', () => {
  const forward = new Sim({ level: makeTestLevel(), mode: 'sprint' });
  forward.powers.gust(forward.gary.x, forward.gary.y, forward.gary.x + 100, forward.gary.y);
  assert.notEqual(forward.gary.state, 'dazed');
  assert.ok(forward.gary.zeal >= SPRINT.tailwindZealBonus * 0.999);

  const backward = new Sim({ level: makeTestLevel(), mode: 'sprint' });
  backward.gary.zeal = 0.4;
  backward.powers.gust(backward.gary.x, backward.gary.y, backward.gary.x - 100, backward.gary.y);
  assert.equal(backward.gary.state, 'dazed');
  assert.equal(backward.gary.zeal, 0);
});

test('Feather Landing catches fast falls in both modes, absorbs impact, and fires once', () => {
  for (const mode of ['casual', 'sprint'] as const) {
    const sim = new Sim({ level: makeTestLevel(), mode });
    const g = sim.gary;
    Matter.Body.setPosition(g.body, { x: 400, y: 1500 });
    Matter.Body.setVelocity(g.body, { x: 0, y: FEATHER.minFallSpeed + 2 });
    g.lastGroundAt = -1e9;
    sim.powers.gust(g.x, g.y, g.x, g.y - 100);
    assert.ok(sim.featherLandings >= 1, `${mode}: expected a Feather Landing`);
    assert.ok(g.ignoreImpactUntil >= sim.now + FEATHER.graceMs - 1);
    assert.notEqual(g.state, 'dazed');
    if (mode === 'sprint') assert.ok(g.zeal >= FEATHER.zealBonus * 0.999);
    const events = run(sim, 1.2, (_s, e) => e.filter((x) => x.type === 'featherLanding').length > 1);
    assert.equal(events.filter((e) => e.type === 'featherLanding').length <= 1, true);
  }
});

test('Official Sprint death emits sprintReset after the death beat; Practice respawns at checkpoint', () => {
  const official = new Sim({
    level: makeTestLevel({ sprint: TARGETS }),
    mode: 'sprint',
    modifiers: { ironGary: true },
  });
  official.killGary('Oops.', 'splat');
  let resets = 0;
  for (let i = 0; i < Math.ceil((SPRINT.officialDeathMs / 1000 + 0.2) * 60); i++) {
    official.tick();
    resets += official.drainEvents().filter((e) => e.type === 'sprintReset').length;
    if (i < Math.floor((SPRINT.officialDeathMs / 1000 - 0.05) * 60)) {
      assert.equal(resets, 0, 'reset should wait for the full death beat');
    }
  }
  assert.equal(resets, 1);
  assert.ok(!official.gary.alive, 'Official death waits for main.ts to restart cleanly');
  assert.equal(official.ragdoll !== null || official.gary.state === 'dead', true);

  const practice = new Sim({ level: makeTestLevel({ sprint: TARGETS }), mode: 'sprint' });
  practice.checkpoint = { x: 320, y: practice.terrain.heightAt(320) - GARY.radius - 4 };
  practice.killGary('Oops.', 'splat');
  const events = run(practice, GARY.respawnMs / 1000 + 0.2, (_s, e) => e.some((x) => x.type === 'respawn'));
  assert.ok(events.some((e) => e.type === 'respawn'));
  assert.ok(practice.gary.alive);
  assert.ok(Math.abs(practice.gary.x - practice.checkpoint.x) < 5);
});

test('Sprint records, medals, and formatting utilities behave predictably', () => {
  assert.equal(formatSprintTime(38_420), '0:38.42');
  assert.equal(formatSprintTime(102_090), '1:42.09');
  assert.equal(formatSprintTime(60_000), '1:00.00');

  assert.equal(sprintMedalForTime(30_000, TARGETS), 'deity');
  assert.equal(sprintMedalForTime(30_001, TARGETS), 'gold');
  assert.equal(sprintMedalForTime(50_000, TARGETS), 'silver');
  assert.equal(sprintMedalForTime(60_000, TARGETS), 'bronze');
  assert.equal(sprintMedalForTime(60_001, TARGETS), null);

  assert.deepEqual(nextSprintMedal(41_840, TARGETS), { medal: 'gold', deltaMs: 1840 });
  assert.deepEqual(nextSprintMedal(29_000, TARGETS), null);
  assert.deepEqual(nextSprintMedal(70_000, TARGETS), { medal: 'bronze', deltaMs: 10_000 });

  const record: SprintRecord = {
    fastestMs: 41_840,
    medal: 'silver',
    peakZeal: 0.8,
    featherLandings: 2,
    courseRevision: COURSE_REVISION,
  };
  const first = updateSprintRecord(null, record);
  assert.equal(first.newBest, true);
  assert.deepEqual(first.record, record);
  const slower = updateSprintRecord(record, { ...record, fastestMs: 45_000 });
  assert.equal(slower.newBest, false);
  assert.deepEqual(slower.record, record);

  assert.deepEqual(parseAllSprintRecords(JSON.stringify({ tutorial: record })), { tutorial: record });
  for (const raw of [null, 'null', '[]', '{', JSON.stringify({ x: { ...record, fastestMs: -1 } })]) {
    assert.deepEqual(parseAllSprintRecords(raw), {});
  }
});

test('every level with Sprint targets has strictly ordered thresholds', () => {
  for (const entry of LEVELS) {
    const sprint = entry.sprint;
    assert.ok(sprint, `${entry.id} should define Sprint targets`);
    assert.ok(sprint.seed >= 0);
    assert.ok(0 < sprint.deitySeconds);
    assert.ok(sprint.deitySeconds < sprint.goldSeconds);
    assert.ok(sprint.goldSeconds < sprint.silverSeconds);
    assert.ok(sprint.silverSeconds < sprint.bronzeSeconds);
    assert.deepEqual(entry.build().sprint, sprint);
  }
});

test('Sunset Sprint official runs save Sprint PBs; Practice and modifiers do not', () => {
  const dom = installFakeDom();
  try {
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    const baseSim = (modifiers: Record<string, boolean>) =>
      ({
        mode: 'sprint',
        now: 38_420,
        deaths: 0,
        friendlyFireDeaths: 0,
        modifiers,
        shrines: [],
        peakZeal: 0.8,
        featherLandings: 2,
        miracles: 1,
        level: { id: 'tutorial', sprint: TARGETS, caseFile: undefined },
        gary: { injuries: [] },
      }) as unknown as Sim;

    summary.show(baseSim({ ironGary: true }), true);
    assert.match(root.innerHTML, /New Sprint PB!/);
    assert.match(root.innerHTML, /0:38\.42/);
    assert.match(root.innerHTML, /8\.42 s to Deity/);
    const saved = parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY));
    assert.equal(saved.tutorial.fastestMs, 38_420);
    assert.equal(saved.tutorial.medal, 'gold');

    summary.show(baseSim({ ironGary: false, extraDumb: true }), true);
    assert.match(root.innerHTML, /Unranked/);
    assert.match(root.innerHTML, /Practice/);
    assert.match(root.innerHTML, /Extra Dumb/);
    assert.match(root.innerHTML, /no Official Sprint PBs or Medals/i);
    assert.equal(parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY)).tutorial.fastestMs, 38_420);
  } finally {
    dom.restore();
  }
});

test('Sprint RunSummary renders the SVG medal emblem and 4-tier medal bar', () => {
  const dom = installFakeDom();
  try {
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    const baseSim = (now: number) =>
      ({
        mode: 'sprint',
        now,
        deaths: 0,
        friendlyFireDeaths: 0,
        modifiers: { ironGary: true },
        shrines: [],
        peakZeal: 0.8,
        featherLandings: 2,
        miracles: 1,
        level: { id: 'tutorial', sprint: TARGETS, caseFile: undefined },
        gary: { injuries: [] },
      }) as unknown as Sim;

    summary.show(baseSim(38_420), true);
    assert.match(root.innerHTML, /review-log/);
    assert.match(root.innerHTML, /class="medal-stamp is-gold"/);
    assert.match(root.innerHTML, /class="medal-emblem is-gold"/);
    assert.match(root.innerHTML, /class="medal-tier-bar"/);
    assert.equal((root.innerHTML.match(/class="medal-tier /g) ?? []).length, 4);
    assert.match(root.innerHTML, /medal-tier is-bronze is-lit/);
    assert.match(root.innerHTML, /medal-tier is-silver is-lit/);
    assert.match(root.innerHTML, /medal-tier is-gold is-lit/);
    assert.match(root.innerHTML, /medal-tier is-deity is-next/);
    assert.match(root.innerHTML, /8\.42 s to Deity/);
    assert.match(root.innerHTML, /New Sprint PB!/);

    summary.show(baseSim(29_000), true);
    assert.match(root.innerHTML, /class="medal-emblem is-deity"/);
    assert.match(root.innerHTML, /Top tier achieved!/);
    assert.equal((root.innerHTML.match(/is-lit/g) ?? []).length, 4);

    summary.show(baseSim(70_000), true);
    assert.match(root.innerHTML, /class="medal-emblem is-none"/);
    assert.equal((root.innerHTML.match(/is-lit/g) ?? []).length, 0);
  } finally {
    dom.restore();
  }
});

test('TutorialState stays completely hidden in Sunset Sprint', () => {
  const sim = new Sim({ levelId: 'tutorial', mode: 'sprint' });
  const tut = new TutorialState();
  tut.reset(sim);
  assert.equal(tut.update(sim, {
    earth: 'Q',
    boulder: 'Space',
    earthMouse: 'Right-click',
    boulderMouse: '',
    isTouch: false,
  }), null);
});

test('Atmosphere applies a warm-to-dusk Sprint tint with readability clamps and keeps themes distinct', () => {
  const atmo = new Atmosphere(2000, 0, 'sunny');
  atmo.sample(1000);
  const baseSky = atmo.skyTop.getHex();
  const baseSunY = atmo.sun.y;
  atmo.sample(1000, 0);
  const startSky = atmo.skyTop.getHex();
  assert.notEqual(startSky, baseSky, 'Sprint start should already feel warmer than casual');
  atmo.sample(1000, 1);
  assert.notEqual(atmo.skyTop.getHex(), startSky);
  assert.ok(atmo.sun.y < baseSunY, 'sun should sink during the Sprint');
  assert.ok(atmo.hemiIntensity >= 1.05);
  assert.ok(atmo.lightIntensity >= 1.85);

  const storm = new Atmosphere(2000, 0, 'autumn-storm');
  assert.notEqual(storm.sample(1000, 1).skyTop.getHex(), atmo.skyTop.getHex());
});

test('HUD shows the Sprint timer, Zeal gauge and badges, plus the official death retry hint', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    const renderer = { garyHeadScreen: () => ({ x: 0, y: 0 }) };
    const sim = new Sim({ level: makeTestLevel(), mode: 'sprint' });
    sim.now = 38_420;
    sim.gary.zeal = 1;
    hud.reset(sim);
    hud.update(sim, renderer as never);
    assert.equal(byClass(container, 'sprint-hud')?.hidden, false);
    assert.equal(byClass(container, 'sprint-timer')?.textContent, '0:38.42');
    assert.equal(byClass(container, 'sprint-zeal-fill')?.style.width, '100%');
    assert.equal(byClass(container, 'sprint-zeal-fill')?.classList.contains('is-max'), true);
    assert.match(byClass(container, 'sprint-badge')?.textContent ?? '', /PRACTICE/);

    const official = new Sim({ level: makeTestLevel(), mode: 'sprint', modifiers: { ironGary: true } });
    hud.reset(official);
    hud.update(official, renderer as never);
    assert.equal(byClass(container, 'sprint-badge')?.hidden, true);
    hud.onEvents([{ type: 'death', cause: 'Oops.', kind: 'splat', x: 0, y: 0 }], official.now, official);
    assert.match(byClass(container, 'card-hint')?.textContent ?? '', /R \/ Space/);

    const casual = new Sim({ level: makeTestLevel() });
    hud.reset(casual);
    hud.update(casual, renderer as never);
    assert.equal(byClass(container, 'sprint-hud')?.hidden, true);
  } finally {
    dom.restore();
  }
});

test('Pick a Mountain mode toggle switches casual/sprint, hides Iron Gary in Sprint, and Practice controls ironGary', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const { CareerStore } = await import('../src/ui/career-store');
    const { SettingsStore } = await import('../src/ui/settings');
    const career = new CareerStore();
    career.unlockAll();
    const container = new FakeElement('div');
    const prepared: Array<{ selected: Record<string, boolean>; levelId: string; mode?: string }> = [];
    const deployed: Array<{ selected: Record<string, boolean>; mode?: string }> = [];
    let resolvePrepare!: () => void;
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => new Sim({ levelId: 'tutorial', seed: 1 }),
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onPrepareLevel: (selected, levelId, _progress, mode) => {
          prepared.push({ selected: { ...selected }, levelId, mode });
          return new Promise<void>((resolve) => { resolvePrepare = resolve; });
        },
        onDeploy: (selected, _levelId, mode) => {
          deployed.push({ selected: { ...selected }, mode });
        },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      career,
    );

    const menu = byClass(container, 'pause-menu')!;
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    assert.equal(menu.dataset.view, 'levels');
    const levels = byClass(container, 'levels-view')!;
    const sprintBtn = byData(levels, 'mode', 'sprint');
    const casualBtn = byData(levels, 'mode', 'casual');
    assert.ok(sprintBtn && casualBtn);
    assert.equal(byClass(levels, 'sprint-mode-options')!.hidden, true);
    sprintBtn.trigger('click');
    assert.equal(menu.dataset.mode, 'sprint');
    assert.equal(sprintBtn.classList.contains('is-selected'), true);
    assert.equal(byClass(levels, 'sprint-mode-options')!.hidden, false);
    assert.doesNotMatch(sprintBtn.textContent, /Fixed seed/);
    assert.match(sprintBtn.title, /Fixed seed/);
    assert.equal(allByClass(levels, 'mode-btn-sub').length, 0);
    assert.equal(allByClass(levels, 'official-btn-tag').length, 0);
    assert.equal(byText(levels, 'button', 'Sprint Sunny Foothills') !== null, true);
    assert.match(allByClass(levels, 'level-best')[0].textContent, /Gold target 0:24\.00/);
    const ladder = allByClass(levels, 'level-medal-ladder')[0];
    assert.equal(ladder.hidden, false);
    for (const tier of ['Bronze', 'Silver', 'Gold', 'Deity']) {
      assert.match(ladder.innerHTML, new RegExp(tier));
    }

    // Official Sprint keeps Challenges hidden so Official runs are always cleanly ranked.
    const modBtn = byClass(levels, 'level-mod-btn')!;
    assert.equal(modBtn.hidden, true);

    // Switching to Practice reveals Challenges (without Iron Gary) for optional bonus modifiers.
    const practice = byData(levels, 'official', 'false');
    assert.ok(practice);
    assert.doesNotMatch(practice.textContent, /Unranked/);
    assert.match(practice.title, /Unranked/);
    practice.trigger('click');
    assert.equal(modBtn.hidden, false);
    modBtn.trigger('click');
    const challengeView = byClass(container, 'challenge-view')!;
    const ironGaryCard = allByClass(challengeView, 'challenge').find((card) =>
      card.textContent.includes('Iron Gary'),
    );
    assert.ok(ironGaryCard);
    assert.equal(ironGaryCard.hidden, true);
    assert.match(byClass(challengeView, 'challenge-status')!.textContent, /bonus tags only/i);
    byText(challengeView, 'button', 'Back')!.trigger('click');

    byText(levels, 'button', 'Sprint Sunny Foothills')!.trigger('click');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].mode, 'sprint');
    assert.equal(prepared[0].selected.ironGary, false);

    // Loading slip reflects the chosen Sprint mode as a dispatch confirmation with medal targets.
    const overlay = byClass(container, 'level-loading')!;
    assert.equal(overlay.dataset.mode, 'sprint');
    assert.match(byClass(overlay, 'll-mode-badge')!.textContent, /Sunset Sprint/);
    assert.match(byClass(overlay, 'll-mode-badge')!.textContent, /Practice/);
    assert.equal(byClass(overlay, 'll-sprint-tips'), null);
    const medalText = allByClass(overlay, 'll-medal-chip').map((chip) => chip.textContent).join(' ');
    assert.match(medalText, /Bronze 0:45\.00/);
    assert.match(medalText, /Deity 0:18\.00/);
    resolvePrepare();
    await Promise.resolve();
    byClass(overlay, 'll-deploy-btn')!.trigger('click');
    assert.equal(deployed.length, 1);
    assert.equal(deployed[0].mode, 'sprint');
    assert.equal(deployed[0].selected.ironGary, false);
    void pause;
  } finally {
    dom.restore();
  }
});

test('loading slip displays Official badge and medal targets without duplicate controls', async () => {
  const dom = installFakeDom();
  try {
    const { LevelLoadingOverlay } = await import('../src/ui/level-loading');
    const container = new FakeElement('div');
    const overlay = new LevelLoadingOverlay(container as unknown as HTMLElement, {
      entry: getLevel('tutorial')!,
      isReducedMotion: () => true,
      onDeploy: () => {},
      mode: 'sprint',
      modifiers: { ironGary: true },
    });
    const rootEl = overlay.root as unknown as FakeElement;
    assert.equal(rootEl.dataset.mode, 'sprint');
    assert.match(byClass(rootEl, 'll-mode-badge')!.textContent, /Sunset Sprint/);
    assert.match(byClass(rootEl, 'll-mode-badge')!.textContent, /Official/);
    assert.equal(byClass(rootEl, 'll-sprint-tips'), null);
    const targetText = allByClass(rootEl, 'll-medal-chip').map((chip) => chip.textContent).join(' ');
    for (const label of ['Bronze', 'Silver', 'Gold', 'Deity']) assert.match(targetText, new RegExp(label));
  } finally {
    dom.restore();
  }
});

test('Sprint HUD displays live Medal Pace badge and emits floating callouts on Sprint tech', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    const sim = new Sim({ level: makeTestLevel({ sprint: TARGETS }), mode: 'sprint', modifiers: { ironGary: true } });
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 120, y: 80 }),
    } as unknown as import('../src/render/renderer').Renderer;

    hud.reset(sim);
    sim.now = 25_000;
    hud.update(sim, fakeRenderer);
    assert.equal(byClass(container, 'sprint-pace')?.textContent, 'DEITY');

    sim.now = 38_420;
    hud.update(sim, fakeRenderer);
    assert.equal(byClass(container, 'sprint-pace')?.textContent, 'GOLD');

    hud.onEvents([
      { type: 'tailwind', x: 100, y: 100 },
      { type: 'featherLanding', x: 100, y: 100 },
    ], sim.now, sim);
    hud.update(sim, fakeRenderer);
    const callouts = allByClass(container, 'tech-callout').map((el) => el.textContent);
    assert.ok(callouts.includes('TAILWIND! +ZEAL'));
    assert.ok(callouts.includes('FEATHER LANDING!'));
  } finally {
    dom.restore();
  }
});

test('Brief Sprint snags under stallResetMs keep Zeal while sustained stalls still reset it', () => {
  assert.equal(SPRINT.stallResetMs, 650);
  const sim = new Sim({ level: makeTestLevel(), mode: 'sprint' });
  const g = sim.gary;
  g.zeal = 0.7;
  const internals = g as unknown as { sprintStallMs: number; stuckMs: number; stallAnchorX: number };
  internals.stallAnchorX = g.x;
  internals.stuckMs = 0;
  internals.sprintStallMs = 500;
  sim.tick();
  assert.ok(g.zeal > 0.5, `a ~500 ms snag should keep Zeal, got ${g.zeal}`);

  internals.sprintStallMs = SPRINT.stallResetMs;
  sim.tick();
  assert.equal(g.zeal, 0, 'a sustained stall past stallResetMs should still wipe Zeal');
});

test('HUD renders all 9 synergy callouts and pulses the Faith bar with a refund pip', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    const sim = new Sim({ level: makeTestLevel({ sprint: TARGETS }), mode: 'sprint' });
    const fakeRenderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 120, y: 80 }),
    } as unknown as import('../src/render/renderer').Renderer;
    hud.reset(sim);

    const labels: Record<(typeof ALL_SYNERGY_KINDS)[number], string> = {
      bullseye: 'BULLSEYE!',
      lightningRod: 'LIGHTNING ROD!',
      beeSabotage: 'BEE SABOTAGE!',
      ricochet: 'RICOCHET!',
      pondSplash: 'BIG SPLASH!',
      skyPunt: 'SKY PUNT!',
      superBoing: 'SUPER BOING!',
      staticCushion: 'STATIC CUSHION!',
      corkPop: 'CORK POP!',
      slingshot: 'SLINGSHOT!',
      trapeze: 'TRAPEZE!',
      wreckingBall: 'WRECKING BALL!',
      meteorCatch: 'METEOR CATCH!',
      jawbreaker: 'JAWBREAKER!',
      timeBomb: 'TIME BOMB!',
      chronoStep: 'CHRONO STEP!',
      slipstream: 'SLIPSTREAM!',
      dustSurf: 'DUST SURF!',
      eclipse: 'ECLIPSE!',
      paperJam: 'PAPER JAM!',
      expressMail: 'EXPRESS MAIL!',
      haloHop: 'HALO HOP!',
      sunscreen: 'SUNSCREEN!',
    };
    assert.equal(ALL_SYNERGY_KINDS.length, 23);
    const seenCallouts: string[] = [];
    for (let start = 0; start < ALL_SYNERGY_KINDS.length; start += 8) {
      const batch = ALL_SYNERGY_KINDS.slice(start, start + 8);
      const events: SimEvent[] = batch.map((kind, offset) => ({
        type: 'synergy',
        kind,
        x: 100 + start + offset,
        y: 200,
        refund: 12 + start + offset,
      }));
      hud.onEvents(events, sim.now, sim);
      if (start === 0) {
        const pip = byClass(container, 'faith-refund-pip');
        const faith = byClass(container, 'faith');
        assert.ok(pip, 'expected a faith refund pip element');
        assert.ok(faith, 'expected the faith meter');
        assert.equal(pip.textContent, `+${12 + batch.length - 1}`);
        assert.equal(pip.classList.contains('show'), true);
        assert.equal(faith.classList.contains('is-refund'), true);
      }
      for (let i = 0; i < 4; i++) hud.update(sim, fakeRenderer);
      for (const el of allByClass(container, 'tech-callout')) {
        if (el.textContent) seenCallouts.push(el.textContent);
      }
      hud.reset(sim);
    }

    for (let i = 0; i < ALL_SYNERGY_KINDS.length; i++) {
      const kind = ALL_SYNERGY_KINDS[i];
      assert.ok(
        seenCallouts.includes(`${labels[kind]} +${12 + i}`),
        `missing callout for ${kind}: [${seenCallouts.join(' | ')}]`,
      );
    }

    // Clutch Saves and shrines also flash the meter and pop a +N pip.
    hud.reset(sim);
    hud.onEvents([{ type: 'clutchSave', x: 100, y: 200, refund: 18 }], sim.now, sim);
    assert.equal(byClass(container, 'faith-refund-pip')?.textContent, '+18');
    assert.equal(byClass(container, 'faith')?.classList.contains('is-refund'), true);

    hud.onEvents([{ type: 'shrine', x: 100, y: 200, to: 'Gust', power: 'gust' }], sim.now, sim);
    assert.equal(byClass(container, 'faith-refund-pip')?.textContent, `+${SHRINES.refill}`);
    assert.equal(byClass(container, 'faith')?.classList.contains('is-refund'), true);

    // Reduced motion shows the pip cleanly without the glow flash animation.
    hud.applySettings({
      hudControls: true,
      reducedMotion: true,
      earthLabel: 'E',
      boulderLabel: 'B',
      swapMousePowers: false,
    });
    hud.reset(sim);
    hud.onEvents([{ type: 'synergy', kind: 'bullseye', x: 100, y: 200, refund: SYNERGY.bullseyeRefund }], sim.now, sim);
    const reducedPip = byClass(container, 'faith-refund-pip');
    assert.equal(reducedPip?.classList.contains('show'), true);
    assert.equal(reducedPip?.classList.contains('is-reduced'), true);
    assert.equal(byClass(container, 'faith')?.classList.contains('is-refund'), false);
    hud.reset(sim);
  } finally {
    dom.restore();
  }
});

test('Zeal resets when Gary stalls against a tall wall even if he hops, and modifier sprints label Unranked · Modifiers', () => {
  const sim = new Sim({ level: makeTestLevel({ sprint: TARGETS }), mode: 'sprint', modifiers: { ironGary: true } });
  run(sim, 1.5);
  assert.ok(sim.gary.zeal > 0.15, 'expected Zeal to build before hitting wall');
  const wallX = sim.gary.x + 140;
  sim.powers.raiseEarth(wallX, sim.terrain.heightAt(wallX) - 180);
  run(sim, 3.0, (s) => s.gary.zeal === 0);
  assert.equal(sim.gary.zeal, 0, 'stalling behind a tall wall must reset Zeal even across hops');

  const dom = installFakeDom();
  try {
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    const modSim = new Sim({
      level: makeTestLevel({ sprint: TARGETS }),
      mode: 'sprint',
      modifiers: { ironGary: true, extraDumb: true },
    });
    modSim.now = 35_000;
    summary.show(modSim, true);
    assert.match(root.innerHTML, /Unranked · Modifiers/);
    assert.doesNotMatch(root.innerHTML, /Unranked · Practice/);
  } finally {
    dom.restore();
  }
});

test('Sunset Sprint Guide auto-opens once on first Sprint switch, stays replayable, and reflects live tuning & medal targets', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const { CareerStore } = await import('../src/ui/career-store');
    const { SettingsStore } = await import('../src/ui/settings');
    const { isSprintGuideOpen, hasSeenSprintGuide, closeSprintGuideIfOpen } = await import('../src/ui/sprint-guide');
    const career = new CareerStore();
    career.unlockAll();
    const container = new FakeElement('div');
    let currentSim = new Sim({ levelId: 'tutorial', seed: 1, mode: 'sprint', modifiers: { ironGary: true } });
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => currentSim,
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
      true,
      null,
      career,
    );

    assert.equal(hasSeenSprintGuide(), false);
    assert.equal(isSprintGuideOpen(), false);

    // First manual switch to Sunset Sprint opens the guide automatically and marks it seen.
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    const sprintBtn = byData(levels, 'mode', 'sprint')!;
    const casualBtn = byData(levels, 'mode', 'casual')!;
    sprintBtn.trigger('click');
    assert.equal(isSprintGuideOpen(), true);
    assert.equal(hasSeenSprintGuide(), true);

    // Guide renders live SPRINT/SKILL values and Sunny Foothills medal targets.
    const guideEl = byClass(dom.document.body, 'sprint-guide-backdrop')!;
    assert.ok(guideEl);
    assert.match(guideEl.innerHTML, /1\.15× → 2\.2× SPEED/);
    assert.match(guideEl.innerHTML, /\+30% FAITH/);
    assert.match(guideEl.innerHTML, /Sunny Foothills targets/);
    assert.match(guideEl.innerHTML, /0:45\.00/);
    assert.match(guideEl.innerHTML, /0:18\.00/);

    // Escape closes the guide cleanly without leaving Pick a Mountain.
    dom.dispatchWindow('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
    assert.equal(isSprintGuideOpen(), false);
    assert.equal(byClass(container, 'pause-menu')!.dataset.view, 'levels');

    // Switching away and back does not auto-open a second time.
    casualBtn.trigger('click');
    sprintBtn.trigger('click');
    assert.equal(isSprintGuideOpen(), false);

    // Replayable via the ? Guide button on Pick a Mountain.
    const guideBtn = byClass(levels, 'levels-sprint-guide-btn')!;
    guideBtn.trigger('click');
    assert.equal(isSprintGuideOpen(), true);
    closeSprintGuideIfOpen();
    assert.equal(isSprintGuideOpen(), false);

    // Pause menu shows Sprint Guide button during Sprint runs and hides it in Casual runs.
    pause.resume(true);
    byClass(container, 'pause-btn')!.trigger('click');
    const pauseGuideBtn = byClass(container, 'pause-sprint-guide-btn')!;
    assert.equal(pauseGuideBtn.hidden, false);
    pauseGuideBtn.trigger('click');
    assert.equal(isSprintGuideOpen(), true);
    closeSprintGuideIfOpen();

    currentSim = new Sim({ levelId: 'tutorial', seed: 1, mode: 'casual' });
    pause.resume(true);
    byClass(container, 'pause-btn')!.trigger('click');
    assert.equal(pauseGuideBtn.hidden, true);
  } finally {
    dom.restore();
  }
});

test('verifySprintReplay enforces canonical default seed 1337 and accepts restricted allowedPowers loadouts', () => {
  // 1) Level without explicit sprint.seed defaults to 1337 and rejects seed-fishing.
  const noSeedLevel = makeTestLevel({ summitX: 520 });
  assert.equal(noSeedLevel.sprint, undefined);
  const sim = new Sim({ level: noSeedLevel, mode: 'sprint', modifiers: { ironGary: true } });
  assert.equal(sim.seed, 1337);
  for (let i = 0; i < 600 && !sim.won; i++) sim.tick();
  assert.equal(sim.won, true);
  const replay = sim.exportSprintReplay(1);
  assert.ok(replay);
  assert.equal(replay.seed, 1337);
  assert.equal(verifySprintReplay(replay, noSeedLevel).ok, true);

  const fishedSim = new Sim({ level: noSeedLevel, mode: 'sprint', modifiers: { ironGary: true }, seed: 9999 });
  for (let i = 0; i < 600 && !fishedSim.won; i++) fishedSim.tick();
  const fishedReplay = fishedSim.exportSprintReplay(1);
  assert.ok(fishedReplay);
  assert.equal(fishedReplay.seed, 9999);
  assert.equal(verifySprintReplay(fishedReplay, noSeedLevel).ok, false, 'seed-fishing must be rejected when level.sprint.seed is omitted');

  // 2) Restricted allowedPowers (0 or 1 spot power) verify cleanly while banned powers are rejected.
  for (const allowedPowers of [['gust'] as const, ['gust', 'earth'] as const]) {
    const restricted = makeTestLevel({
      summitX: 520,
      rules: { allowedPowers: [...allowedPowers] },
    });
    const rSim = new Sim({ level: restricted, mode: 'sprint', modifiers: { ironGary: true } });
    assert.deepEqual(rSim.loadout, [...allowedPowers]);
    for (let i = 0; i < 600 && !rSim.won; i++) rSim.tick();
    assert.equal(rSim.won, true);
    const rReplay = rSim.exportSprintReplay(1);
    assert.ok(rReplay);
    const okRes = verifySprintReplay(rReplay, restricted);
    assert.equal(okRes.ok, true, `expected valid verification for ${allowedPowers.join(',')}: ${okRes.reason}`);

    const badLoadout = verifySprintReplay({ ...rReplay, loadout: ['gust', 'boulder'] }, restricted);
    assert.equal(badLoadout.ok, false, 'replay using banned power must be rejected');
  }
});

import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import { POWERS } from '../src/sim/config';
import { getLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { computeCoopHrSuperlatives, createCoopStats, playerCanUsePower } from '../src/sim/coop';
import { CareerStore } from '../src/ui/career-store';
import { BESTS_KEY, RunSummary } from '../src/ui/run-summary';
import { SettingsStore } from '../src/ui/settings';
import { makeTestLevel } from './helpers';
import { FakeElement, installFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

function ticks(sim: Sim, n: number) {
  const events = [];
  for (let i = 0; i < n; i++) {
    sim.tick();
    events.push(...sim.drainEvents());
  }
  return events;
}

function runUntilDeath(sim: Sim, maxTicks = 300) {
  for (let i = 0; i < maxTicks; i++) {
    sim.tick();
    const death = sim.drainEvents().find((event) => event.type === 'death');
    if (death?.type === 'death') return death;
  }
  return undefined;
}

function coopSim(opts: {
  coop: { ruleset: 'split' | 'shared'; swapRoles?: boolean };
  loadout?: readonly ('gust' | 'earth' | 'boulder' | 'nimbus' | 'tether' | 'chrono')[];
  startX?: number;
}) {
  const sim = new Sim({
    level: makeTestLevel(),
    seed: 42,
    startX: opts.startX ?? 100,
    loadout: opts.loadout,
    coop: opts.coop,
  });
  sim.powers.energy = 200;
  sim.powers.energyCap = 200;
  return sim;
}

test('split ruleset enforces P1 Gust / P2 Spot ownership and swapRoles flips it', () => {
  assert.equal(playerCanUsePower({ ruleset: 'split' }, 1, 'gust'), true);
  assert.equal(playerCanUsePower({ ruleset: 'split' }, 1, 'earth'), false);
  assert.equal(playerCanUsePower({ ruleset: 'split' }, 2, 'gust'), false);
  assert.equal(playerCanUsePower({ ruleset: 'split' }, 2, 'boulder'), true);
  assert.equal(playerCanUsePower({ ruleset: 'split', swapRoles: true }, 2, 'gust'), true);
  assert.equal(playerCanUsePower({ ruleset: 'split', swapRoles: true }, 1, 'boulder'), true);

  const sim = coopSim({ coop: { ruleset: 'split' } });
  const g = sim.gary;
  const startEnergy = sim.powers.energy;

  // P2 cannot Gust; P1 cannot Spot.
  sim.powers.cast('gust', { kind: 'drag', x0: g.x - 30, y0: g.y, x1: g.x + 30, y1: g.y - 10 }, 2);
  sim.powers.cast('earth', { kind: 'spot', x: g.x + 70, y: g.y - 40 }, 1);
  assert.equal(sim.powers.energy, startEnergy);
  assert.equal(sim.powers.pillars.length, 0);
  assert.equal(sim.coopStats[1].casts, 0);
  assert.equal(sim.coopStats[2].casts, 0);

  // P2 raises a pillar, tagged with actor 2, and P1 casts Gust tagged with actor 1.
  sim.powers.cast('earth', { kind: 'spot', x: g.x + 70, y: g.y - 40 }, 2);
  assert.equal(sim.powers.pillars.length, 1);
  assert.equal(sim.powers.pillars[0].actor, 2);
  assert.equal(sim.powers.energy, startEnergy - POWERS.earth.cost);
  assert.equal(sim.coopStats[2].casts, 1);
  assert.equal(sim.coopStats[2].faithSpent, POWERS.earth.cost);

  sim.powers.cast('gust', { kind: 'drag', x0: g.x - 30, y0: g.y, x1: g.x + 60, y1: g.y - 10 }, 1);
  const gust = sim.drainEvents().find((e) => e.type === 'gust');
  assert.equal(gust?.type, 'gust');
  assert.equal((gust as { actor?: number }).actor, 1);
  assert.equal(sim.coopStats[1].casts, 1);
  assert.ok(sim.coopStats[1].faithSpent > 0);

  // Swap roles: P2 owns Gust, P1 owns both Spot powers.
  const swapped = coopSim({ coop: { ruleset: 'split', swapRoles: true } });
  const sg = swapped.gary;
  const beforeSwap = swapped.powers.energy;
  swapped.powers.cast('gust', { kind: 'drag', x0: sg.x - 30, y0: sg.y, x1: sg.x + 40, y1: sg.y }, 2);
  assert.ok(swapped.powers.energy < beforeSwap);
  assert.ok(swapped.drainEvents().some((e) => e.type === 'gust' && e.actor === 2));
  const beforeSwapSpot = swapped.powers.energy;
  swapped.powers.cast('earth', { kind: 'spot', x: sg.x + 60, y: sg.y }, 1);
  assert.ok(swapped.powers.energy < beforeSwapSpot);
  assert.equal(swapped.powers.pillars[0]?.actor, 1);
  const beforeDisallowed = swapped.powers.energy;
  swapped.powers.cast('gust', { kind: 'drag', x0: sg.x - 30, y0: sg.y, x1: sg.x + 40, y1: sg.y }, 1);
  assert.equal(swapped.powers.energy, beforeDisallowed);
});

test('shared custody lets both players cast all powers from one Faith pool and tags constructs/events', () => {
  const sim = coopSim({
    coop: { ruleset: 'shared' },
    loadout: ['gust', 'earth', 'boulder', 'nimbus', 'tether', 'chrono'],
  });
  const g = sim.gary;
  const start = sim.powers.energy;
  sim.powers.cast('gust', { kind: 'drag', x0: g.x - 20, y0: g.y, x1: g.x + 40, y1: g.y }, 2);
  assert.ok(sim.powers.energy < start);
  sim.powers.cast('earth', { kind: 'spot', x: g.x + 80, y: g.y }, 1);
  sim.powers.cast('boulder', { kind: 'spot', x: g.x + 120, y: g.y }, 2);
  sim.powers.cast('nimbus', { kind: 'spot', x: g.x + 90, y: g.y - 20 }, 1);
  sim.powers.cast('tether', { kind: 'spot', x: g.x + 60, y: g.y - 80 }, 2);
  sim.powers.cast('chrono', { kind: 'spot', x: g.x + 140, y: g.y - 80 }, 1);
  assert.equal(sim.coopStats[1].casts, 3);
  assert.equal(sim.coopStats[2].casts, 3);
  assert.equal(sim.coopStats[1].faithSpent + sim.coopStats[2].faithSpent, start - sim.powers.energy);
  assert.equal(sim.powers.pillars[0]?.actor, 1);
  assert.equal(sim.powers.pending[0]?.actor, 2);
  assert.equal(sim.powers.nimbuses[0]?.actor, 1);
  assert.equal(sim.powers.tethers[0]?.actor, 2);
  assert.equal(sim.powers.chronos[0]?.actor, 1);

  const events = sim.drainEvents();
  assert.ok(events.some((e) => e.type === 'gust' && e.actor === 2));
  assert.ok(events.some((e) => e.type === 'nimbusSpawn' && e.actor === 1));
  assert.ok(events.some((e) => e.type === 'tetherSpawn' && e.actor === 2));
  assert.ok(events.some((e) => e.type === 'chronoSpawn' && e.actor === 1));

  const later = ticks(sim, 240);
  assert.ok(later.some((e) => e.type === 'pillar' && e.actor === 1));
  assert.ok(later.some((e) => e.type === 'boulderLanded' && e.actor === 2));
});

test('friendly-fire blame attributes solo, P1, P2, and joint liability deaths', () => {
  // Solo remains unchanged: "(That was you.)"
  const solo = new Sim({ level: makeTestLevel(), seed: 1, startX: 100 });
  for (let i = 0; i < 30; i++) solo.tick();
  solo.gary.setState('pray', solo.now);
  solo.powers.dropBoulder(solo.gary.x);
  const soloDeath = runUntilDeath(solo);
  assert.match(soloDeath?.cause ?? '', /\(That was you\.\)$/);

  // P2 boulder alone -> "(That was P2.)" and P2 kills counter.
  const p2Sim = coopSim({ coop: { ruleset: 'split' } });
  for (let i = 0; i < 30; i++) p2Sim.tick();
  p2Sim.gary.setState('pray', p2Sim.now);
  p2Sim.powers.cast('boulder', { kind: 'spot', x: p2Sim.gary.x, y: p2Sim.gary.y }, 2);
  const p2Death = runUntilDeath(p2Sim);
  assert.match(p2Death?.cause ?? '', /\(That was P2\.\)$/);
  assert.equal(p2Sim.friendlyFireDeaths, 1);
  assert.equal(p2Sim.coopStats[2].kills, 1);
  assert.equal(p2Sim.coopStats[1].kills, 0);

  // P1 Gust slam -> "(That was P1.)"
  const p1Sim = coopSim({ coop: { ruleset: 'split' } });
  for (let i = 0; i < 30; i++) p1Sim.tick();
  const g = p1Sim.gary;
  p1Sim.powers.cast('gust', { kind: 'drag', x0: g.x, y0: g.y, x1: g.x, y1: g.y - 400 }, 1);
  for (let i = 0; i < 240 && p1Sim.gary.body.velocity.y < 0; i++) p1Sim.tick();
  p1Sim.drainEvents();
  p1Sim.powers.cast('gust', { kind: 'drag', x0: p1Sim.gary.x, y0: p1Sim.gary.y - 20, x1: p1Sim.gary.x, y1: p1Sim.gary.y + 400 }, 1);
  const p1Death = runUntilDeath(p1Sim);
  assert.match(p1Death?.cause ?? '', /\(That was P1\.\)$/);
  assert.equal(p1Sim.coopStats[1].kills, 1);

  // Both players touched Gary within the blame window -> "(Joint liability.)"
  const joint = coopSim({ coop: { ruleset: 'shared' } });
  for (let i = 0; i < 30; i++) joint.tick();
  const jg = joint.gary;
  joint.powers.cast('gust', { kind: 'drag', x0: jg.x - 30, y0: jg.y - 10, x1: jg.x + 30, y1: jg.y - 10 }, 1);
  joint.gary.setState('pray', joint.now);
  joint.powers.cast('boulder', { kind: 'spot', x: joint.gary.x, y: joint.gary.y }, 2);
  const jointDeath = runUntilDeath(joint);
  assert.match(jointDeath?.cause ?? '', /\(Joint liability\.\)$/);
  assert.equal(joint.coopStats[1].jointKills, 1);
  assert.equal(joint.coopStats[2].jointKills, 1);
  assert.equal(joint.coopStats[1].kills, 0);
  assert.equal(joint.coopStats[2].kills, 0);
});

test('Co-Op saves stats and Heaven HR superlatives compute employee, liability, and mutual incompetence', () => {
  const sim = coopSim({ coop: { ruleset: 'split' } });
  sim.debugTriggerMiracle('earth', false);
  assert.equal(sim.coopStats[1].saves, 1);

  const employeeWin = computeCoopHrSuperlatives({
    1: { casts: 4, faithSpent: 20, saves: 3, kills: 0, jointKills: 0 },
    2: { casts: 2, faithSpent: 35, saves: 1, kills: 2, jointKills: 0 },
  });
  assert.equal(employeeWin.employee, 1);
  assert.equal(employeeWin.liability, 2);
  assert.equal(employeeWin.mutuallyIncompetent, false);

  const faithHog = computeCoopHrSuperlatives({
    1: { casts: 2, faithSpent: 80, saves: 2, kills: 0, jointKills: 0 },
    2: { casts: 2, faithSpent: 30, saves: 2, kills: 0, jointKills: 0 },
  });
  assert.equal(faithHog.employee, null);
  assert.equal(faithHog.liability, 1);

  const tied = computeCoopHrSuperlatives(createCoopStats());
  assert.equal(tied.mutuallyIncompetent, true);
  assert.equal(tied.employee, null);
  assert.equal(tied.liability, null);

  // Tie on saves breaks employee by fewer friendly-fire kills.
  const tieBreak = computeCoopHrSuperlatives({
    1: { casts: 1, faithSpent: 10, saves: 2, kills: 1, jointKills: 0 },
    2: { casts: 1, faithSpent: 10, saves: 2, kills: 0, jointKills: 0 },
  });
  assert.equal(tieBreak.employee, 2);
  assert.equal(tieBreak.liability, 1);
});

test('Co-Op summary renders the 2-column Blame Report and never mutates solo records', () => {
  const dom = installFakeDom();
  try {
    const prior = { fastestMs: 42_000, fewestDeaths: 0 };
    localStorage.setItem(BESTS_KEY, JSON.stringify({ [getLevel('tutorial')!.id]: prior }));
    const root = new FakeElement('div');
    const summary = new RunSummary(root as unknown as HTMLElement);
    const sim = new Sim({ levelId: 'tutorial', seed: 1234, coop: { ruleset: 'split' } });
    sim.coopStats[1].saves = 3;
    sim.coopStats[1].faithSpent = 25;
    sim.coopStats[2].saves = 1;
    sim.coopStats[2].kills = 2;
    sim.coopStats[2].faithSpent = 60;
    sim.coopStats[2].jointKills = 1;
    sim.coopStats[1].jointKills = 1;
    summary.show(sim, true);
    assert.match(root.innerHTML, /coop-blame-report/);
    assert.match(root.innerHTML, /Miracles \/ Saves/);
    assert.match(root.innerHTML, /Friendly-Fire Kills/);
    assert.match(root.innerHTML, /Faith Spent/);
    assert.match(root.innerHTML, /EMPLOYEE OF THE SHIFT/);
    assert.match(root.innerHTML, /LIABILITY OF THE SHIFT/);
    assert.match(root.innerHTML, /Joint liability/);
    assert.match(root.innerHTML, /data-player="1"/);
    assert.match(root.innerHTML, /data-player="2"/);
    assert.equal(localStorage.getItem(BESTS_KEY), JSON.stringify({ tutorial: prior }));
    assert.deepEqual(summary.getBest('tutorial'), prior);
  } finally {
    dom.restore();
  }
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

const flushAsync = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('Co-Op Lobby renders ruleset/input/device/mountain controls and launches isolated Casual loading', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const career = new CareerStore();
    career.unlockAll();
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const prepared: Array<{ levelId: string; coop?: unknown; mode?: string }> = [];
    const deployed: Array<{ levelId: string; mode?: string; coop?: { coop?: { ruleset: string }; input: { mode: string; swapDevices?: boolean } } }> = [];
    const coopInputs: Array<unknown> = [];
    const beforeCareer = JSON.stringify(career.value);
    localStorage.setItem(BESTS_KEY, JSON.stringify({ tutorial: { fastestMs: 77777, fewestDeaths: 1 } }));
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onPrepareLevel: async (_selected, levelId, onProgress, _mode, _loadout, _cancelled, coop) => {
          prepared.push({ levelId, coop, mode: 'casual' });
          onProgress(100, 3);
        },
        onDeploy: (_selected, levelId, mode, _loadout, coop) => {
          deployed.push({ levelId, mode, coop });
        },
        onCoopInput: (config) => { coopInputs.push(config); },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      career,
    );
    const menu = byClass(container, 'pause-menu')!;
    const title = byClass(container, 'title-view')!;
    assert.ok(byText(title, 'button', 'Start climb'), 'solo Start climb must be preserved');
    const coopBtn = byText(title, 'button', 'Local MP');
    assert.ok(coopBtn);
    coopBtn.trigger('click');
    assert.equal(menu.dataset.view, 'coop');
    const lobby = byClass(container, 'coop-view')!;
    assert.ok(lobby);
    assert.ok(byText(lobby, 'button', 'Split Powers'));
    assert.ok(byText(lobby, 'button', 'Shared Custody'));
    assert.ok(byText(lobby, 'button', 'Swap Roles'));
    assert.ok(byText(lobby, 'button', 'Mouse & Keyboard + Controller'));
    assert.ok(byText(lobby, 'button', '2 Controllers'));
    assert.ok(byText(lobby, 'button', 'Shared Keyboard'));
    assert.ok(byText(lobby, 'button', 'Swap Devices'));
    assert.ok(byText(lobby, 'button', 'Start Co-Op Climb'));
    const cards = allByClass(lobby, 'coop-device-card');
    assert.equal(cards.length, 2);
    assert.equal(cards[0].dataset.player, '1');
    assert.equal(cards[1].dataset.player, '2');
    assert.ok(byClass(cards[0], 'is-p1'));
    assert.ok(byClass(cards[1], 'is-p2'));
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /P1: Gust of Wind/);
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /P2: Spot 1 & Spot 2/);

    const gustOwners = () => allByClass(lobby, 'coop-device-card')
      .filter(card => byClass(card, 'coop-device-legend')!.textContent.includes('Gust'))
      .map(card => card.dataset.player);
    assert.deepEqual(gustOwners(), ['1']);
    byText(lobby, 'button', 'Swap Roles')!.trigger('click');
    assert.deepEqual(gustOwners(), ['2']);
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /P2: Gust of Wind/);
    byText(lobby, 'button', 'Shared Custody')!.trigger('click');
    assert.deepEqual(gustOwners(), ['1', '2']);
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /shared Faith/);
    byText(lobby, 'button', 'Split Powers')!.trigger('click');
    byText(lobby, 'button', 'Shared Keyboard')!.trigger('click');
    byText(lobby, 'button', 'Swap Devices')!.trigger('click');
    assert.equal(byText(lobby, 'button', 'Shared Keyboard')!.getAttribute('aria-pressed'), 'true');
    assert.ok(allByClass(lobby, 'coop-mountain-btn').some((button) => button.dataset.levelId === 'tutorial'));

    byText(lobby, 'button', 'Start Co-Op Climb')!.trigger('click');
    await flushAsync();
    const overlay = byClass(container, 'level-loading');
    assert.ok(overlay);
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].levelId, 'tutorial');
    assert.deepEqual((prepared[0].coop as { coop: unknown }).coop, { ruleset: 'split', swapRoles: true });
    assert.equal(pause.isLoading, true);
    // Deploy the ready loading overlay.
    const deployBtn = byClass(container, 'll-deploy-btn');
    assert.ok(deployBtn);
    deployBtn.trigger('click');
    assert.equal(deployed.length, 1);
    assert.equal(deployed[0].levelId, 'tutorial');
    assert.equal(deployed[0].mode, 'casual');
    assert.equal(deployed[0].coop?.coop?.ruleset, 'split');
    assert.deepEqual(deployed[0].coop?.input, { mode: 'shared-keyboard', swapDevices: true });
    assert.deepEqual(coopInputs.at(-1), { mode: 'shared-keyboard', swapDevices: true });
    // Co-Op never writes solo progression/story state or records.
    assert.equal(JSON.stringify(career.value), beforeCareer);
    assert.equal(localStorage.getItem(BESTS_KEY), JSON.stringify({ tutorial: { fastestMs: 77777, fewestDeaths: 1 } }));
  } finally {
    dom.restore();
  }
});

test('Shared Keyboard routes P2 arrow cursor, K/L spots, pinned J Gust/quick-tap, and I snap-to-Gary as actor 2', async () => {
  const dom = installFakeDom();
  try {
    const { Input } = await import('../src/ui/input');
    const canvas = new FakeElement('canvas');
    canvas.parentNode = new FakeElement('div');
    Object.defineProperty(canvas, 'parentElement', { value: canvas.parentNode, configurable: true });
    const renderer = {
      canvas: canvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: () => ({ x: 50, y: 50 }),
    };
    const sim = new Sim({
      level: makeTestLevel(),
      seed: 9,
      startX: 100,
      loadout: ['gust', 'earth', 'boulder'],
      coop: { ruleset: 'shared' },
    });
    sim.powers.energy = 200;
    sim.powers.energyCap = 200;
    const input = new Input(renderer as never, () => sim, () => {});
    input.setCoopInput({ mode: 'shared-keyboard' });
    input.update(1 / 60);
    const startX = input.p2.cursorClient!.x;
    dom.dispatchWindow('keydown', { key: 'ArrowRight', code: 'ArrowRight', target: dom.document.body });
    input.update(0.1);
    assert.ok(input.p2.cursorClient!.x > startX, 'ArrowRight should move the P2 reticle');
    dom.dispatchWindow('keyup', { key: 'ArrowRight', code: 'ArrowRight', target: dom.document.body });

    // K -> Spot 1, L -> Spot 2
    dom.dispatchWindow('keydown', { key: 'k', code: 'KeyK', target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 1);
    assert.equal(sim.powers.pillars[0]?.actor, 2);
    dom.dispatchWindow('keydown', { key: 'l', code: 'KeyL', target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 2);
    assert.equal(sim.powers.pending[0]?.actor, 2);

    // Hold J + ArrowUp: reticle stays pinned while charging Gust, then fires on release.
    const pinnedX = input.p2.cursorClient!.x;
    const pinnedY = input.p2.cursorClient!.y;
    dom.dispatchWindow('keydown', { key: 'j', code: 'KeyJ', target: dom.document.body });
    assert.ok(input.p2.dragStart, 'holding J anchors a P2 Gust preview');
    dom.dispatchWindow('keydown', { key: 'ArrowUp', code: 'ArrowUp', target: dom.document.body });
    input.update(0.1);
    assert.equal(input.p2.cursorClient!.x, pinnedX, 'reticle must remain pinned while charging Gust');
    assert.equal(input.p2.cursorClient!.y, pinnedY, 'reticle must remain pinned while charging Gust');
    dom.dispatchWindow('keyup', { key: 'ArrowUp', code: 'ArrowUp', target: dom.document.body });
    dom.dispatchWindow('keyup', { key: 'j', code: 'KeyJ', target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 3);
    assert.ok(sim.drainEvents().some((e) => e.type === 'gust' && e.actor === 2));

    // Quick-tap J without dragging still fires a snappy Gust instead of fizzling.
    for (let i = 0; i < 30; i++) sim.tick();
    sim.drainEvents();
    dom.dispatchWindow('keydown', { key: 'j', code: 'KeyJ', target: dom.document.body });
    dom.dispatchWindow('keyup', { key: 'j', code: 'KeyJ', target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 4);
    assert.ok(sim.drainEvents().some((e) => e.type === 'gust' && e.actor === 2));

    // I snaps reticle back onto Gary's screen coordinates (50, 50).
    dom.dispatchWindow('keydown', { key: 'i', code: 'KeyI', target: dom.document.body });
    assert.deepEqual(input.p2.cursorClient, { x: 50, y: 50 });
  } finally {
    dom.restore();
  }
});

test('two assigned controllers route casts to P1/P2 actors and dual-rumble each player pad', async () => {
  const dom = installFakeDom();
  const effects: Record<number, Array<{ strongMagnitude: number; weakMagnitude: number }>> = { 0: [], 1: [] };
  const makePad = (index: number) => {
    const buttons = new Array(16).fill(false);
    const pad = {
      index,
      connected: true,
      axes: [0, 0, 0, 0],
      buttons,
      vibrationActuator: {
        playEffect: (_type: string, params: { strongMagnitude: number; weakMagnitude: number }) => {
          effects[index].push(params);
        },
        reset: () => {},
      },
    };
    return pad;
  };
  const pads = [makePad(0), makePad(1)];
  const fakePads = pads.map((pad) => ({
    get index() { return pad.index; },
    get connected() { return pad.connected; },
    get axes() { return pad.axes; },
    get buttons() { return pad.buttons.map((pressed) => ({ pressed, value: pressed ? 1 : 0 })); },
    vibrationActuator: pad.vibrationActuator,
  }));
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { getGamepads: () => fakePads },
    configurable: true,
    writable: true,
  });
  try {
    const { GamepadController } = await import('../src/ui/gamepad');
    const { HapticsController } = await import('../src/ui/haptics');
    const casts: Array<{ kind: string; actor?: number }> = [];
    const fakeInput = {
      dragStart: null as { x: number; y: number } | null,
      dragNow: { x: 0, y: 0 },
      cursorClient: null as { x: number; y: number } | null,
      p2: { dragStart: null, dragNow: { x: 0, y: 0 }, cursorClient: null },
      setGamepadCursor() {},
      setActorCursor() {},
      setActorDrag() {},
      clearActorDrag() {},
    };
    const fakeSim = {
      coop: { ruleset: 'shared' },
      gary: { x: 400, y: 300 },
      loadout: ['gust', 'earth', 'boulder'] as const,
      powers: {
        cast(kind: string, _gesture: unknown, actor?: number) { casts.push({ kind, actor }); },
      },
    };
    const renderer = {
      canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }) },
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
    };
    const haptics = new HapticsController();
    haptics.setLevel('normal');
    const gp = new GamepadController({
      renderer: renderer as never,
      input: fakeInput as never,
      haptics,
      getSim: () => fakeSim as never,
      isGameplayActive: () => true,
      isMenuActive: () => false,
      onPause: () => {},
      onRestart: () => {},
      onRequisition: () => {},
      onActivity: () => {},
      onActiveChange: () => {},
    });
    gp.setCoopInput({ mode: 'two-pads', swapDevices: false });
    gp.poll(1 / 60);
    pads[0].buttons[4] = true; // P1 LB = Spot 1
    pads[1].buttons[5] = true; // P2 RB = Spot 2
    gp.poll(1 / 60);
    pads[0].buttons[4] = false;
    pads[1].buttons[5] = false;
    gp.poll(1 / 60);
    assert.ok(casts.some((entry) => entry.kind === 'earth' && entry.actor === 1), JSON.stringify(casts));
    assert.ok(casts.some((entry) => entry.kind === 'boulder' && entry.actor === 2), JSON.stringify(casts));

    haptics.onSimEvents([
      { type: 'pillar', x: 400, y: 300, actor: 1 },
      { type: 'gust', x: 400, y: 300, dx: 1, dy: 0, strength: 0.6, actor: 2 },
    ]);
    assert.ok(effects[0].length >= 1, 'P1 controller should rumble for P1 events');
    assert.ok(effects[1].length >= 1, 'P2 controller should rumble for P2 events');
    gp.dispose();
  } finally {
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete (globalThis as Record<string, unknown>).navigator;
    dom.restore();
  }
});

test('a Co-Op climb preparation and clear never records solo PBs, unlocks, promotions, or career writes', async () => {
  const dom = installFakeDom();
  try {
    const { ClimbSession } = await import('../src/app/climb-session');
    const career = new CareerStore();
    const priorBest = JSON.stringify({ tutorial: { fastestMs: 55555, fewestDeaths: 0 } });
    localStorage.setItem(BESTS_KEY, priorBest);
    const beforeCareer = JSON.stringify(career.value);
    (career as unknown as { recordWin: () => void }).recordWin = () => {
      throw new Error('Co-Op must not call career.recordWin');
    };
    (career as unknown as { recordSimEvents: () => void }).recordSimEvents = () => {
      throw new Error('Co-Op must not call career.recordSimEvents');
    };
    const playedFilms: string[] = [];
    let recordClimbEligible: boolean | null = null;
    const requisition = { open: false, show() { this.open = true; }, close() { this.open = false; } };
    const session = new ClimbSession({
      container: new FakeElement('div') as unknown as HTMLElement,
      career,
      audio: {
        menu: { play() {} },
        prepareLevel() {},
        prepareTrack: () => Promise.resolve(null),
        prepareEnding: () => Promise.resolve(null),
        playEndingCutsceneMusic() {},
        setMode() {},
        update() {},
        onEvents() {},
        playCutsceneCue() {},
        footstep() {},
      },
      settings: { value: { sprintGhost: false, autoPause: false, climbSpeed: 1 } as never },
      restartWipe: { covering: false, cancel() {}, run(fn) { fn(); } },
      reducedMotion: () => false,
      editor: {
        isPlaytesting: false,
        editor: null,
        customLevelDef: null,
        activeCustomDoc: null,
        activeCommunityCourse: null,
        closeEditorIfOpen() {},
        clearCustomCourse() {},
        recordCommunityAttemptIfActive() {},
        recordCommunityClear() {},
        onPlaytestSimEvents() {},
        restartPlaytest() {},
      },
      resetClock() {},
      getDebugTools: () => undefined,
      canRecordClean: true,
      initialLevelId: 'tutorial',
      invincibleParam: false,
      infFaithParam: false,
      initialMode: 'casual',
      initialModifiers: {},
      skipTitle: true,
      editorRequested: false,
    });
    const renderer = {
      canvas: {} as HTMLCanvasElement,
      renderer: {} as never,
      footContact: undefined,
      holdPorch: false,
      setSim() {},
      async prepareSim() {},
      render() {},
      setGarySkin() {},
      setSprintGhost() {},
      onEvents() {},
      playRestartArrival() {},
      visibleDiscoveries: () => [],
      garyHeadScreen: () => ({ x: 0, y: 0 }),
    };
    const hud = {
      reset() {},
      setLoadout() {},
      setCinemascope() {},
      setSprintReference() {},
      showCitationToast() {},
      onEvents() {},
    };
    const input = { paused: false, reset() {} };
    const pause = {
      paused: false,
      onTitleScreen: false,
      isLoading: false,
      canRestart: true,
      setCutsceneActive() {},
      setEditorActive() {},
      selectLevel() {},
      getLoadout: () => ['gust', 'earth', 'boulder'] as const,
      resume() {},
      getSprintBest: () => null,
      getAllBests: () => ({}),
      getAllSprintBests: () => ({}),
      recordClimb(eligible: boolean) { recordClimbEligible = eligible; },
      setLatestUnlocks() {},
      captureSummaryPhoto() {},
      openSummary() {},
      showSummary() {},
      setSprintLeaderboardState() {},
    };
    const storyDirector = {
      isFilmOpen: false,
      isBusy: false,
      player: {} as never,
      registry: { registerLazy() {}, resolve: async () => undefined } as never,
      cancelAll() {},
      beginCeremony() { return () => {}; },
      checkEligibility: () => ({ play: true, reason: 'first-visit' as const, markHandledOnSkip: false }),
      playById: async (id: string) => { playedFilms.push(id); return true; },
      playDefinition: async (def: { id: string }) => { playedFilms.push(def.id); return true; },
      playLazy: async () => false,
      subscribeState: () => () => {},
    };
    const promotionCeremony = { isOpen: false, destroy() {}, play: () => false };
    const title = {
      clearTitleQuip() {},
      disposeTitle() {},
      setRunCallback() {},
      clearRunCallback() {},
      titleIsActive: () => false,
    };
    session.attach({
      renderer, hud, input, pause, storyDirector, promotionCeremony, title, requisition, bindListeners: false,
    });
    await session.onPrepareLevel(
      {},
      'tutorial',
      () => {},
      'casual',
      ['gust', 'earth', 'boulder'],
      undefined,
      { coop: { ruleset: 'split' }, input: { mode: 'shared-keyboard' } },
    );
    assert.equal(session.sim.coop?.ruleset, 'split');
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);
    assert.equal(session.canRecordStory(), false);
    assert.equal(session.chapter(), undefined);
    assert.equal(session.eligibleCampaignClimb(), false);
    assert.deepEqual(playedFilms, []);

    session.sim.debugForceWin();
    session.handleSimEvents(session.sim.drainEvents());
    assert.equal(recordClimbEligible, false);
    assert.equal(JSON.stringify(career.value), beforeCareer);
    assert.equal(localStorage.getItem(BESTS_KEY), priorBest);
  } finally {
    dom.restore();
  }
});

test('blame contacts reset on respawn so a prior-life touch cannot trigger false Joint liability', () => {
  const sim = coopSim({ coop: { ruleset: 'shared' } });
  for (let i = 0; i < 30; i++) sim.tick();
  // P1 touches Gary in life 1, then Gary dies to a natural hazard and respawns.
  sim.notePowerContact(1, sim.now);
  sim.killGary('Testing life 1.', 'splat');
  // Advance past respawnMs so Gary respawns.
  for (let i = 0; i < 180 && !sim.gary.alive; i++) sim.tick();
  assert.equal(sim.gary.alive, true);
  sim.drainEvents();
  // Immediately after respawn, only P2 drops a boulder on Gary -> must blame P2 alone, not Joint liability.
  sim.gary.setState('pray', sim.now);
  sim.powers.cast('boulder', { kind: 'spot', x: sim.gary.x, y: sim.gary.y }, 2);
  const death = runUntilDeath(sim);
  assert.match(death?.cause ?? '', /\(That was P2\.\)$/);
  assert.equal(sim.coopStats[2].kills, 1);
  assert.equal(sim.coopStats[1].jointKills, 0);
});

test('swapDevices keeps P1 virtual cursor isolated from P2 mouse+keyboard casts and two-pads ignores stray mouse', async () => {
  const dom = installFakeDom();
  try {
    const { Input } = await import('../src/ui/input');
    const canvas = new FakeElement('canvas');
    canvas.parentNode = new FakeElement('div');
    Object.defineProperty(canvas, 'parentElement', { value: canvas.parentNode, configurable: true });
    const renderer = {
      canvas: canvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: () => ({ x: 50, y: 50 }),
    };
    const sim = coopSim({ coop: { ruleset: 'shared' } });
    const input = new Input(renderer as never, () => sim, () => {});

    // Swapped kbm-pad: P1 is gamepad, P2 is mouse+keyboard.
    input.setCoopInput({ mode: 'kbm-pad', swapDevices: true });
    input.setActorCursor(1, 100, 120);
    canvas.trigger('pointermove', { pointerType: 'mouse', clientX: 600, clientY: 220 });
    assert.deepEqual(input.cursorClient, { x: 100, y: 120 });
    assert.deepEqual(input.p2.cursorClient, { x: 600, y: 220 });
    // P1 moving their gamepad cursor must not hijack P2's keyboard cast coordinates.
    input.setActorCursor(1, 140, 150);
    dom.dispatchWindow('keydown', { key: 'q', code: 'KeyQ', target: dom.document.body });
    assert.equal(sim.powers.pillars.length, 1);
    assert.equal(sim.powers.pillars[0].actor, 2);
    assert.equal(sim.powers.pillars[0].x, 600);

    // Two-pads: stray mouse motion must not overwrite P1's gamepad reticle.
    input.setCoopInput({ mode: 'two-pads' });
    input.setActorCursor(1, 320, 240);
    canvas.trigger('pointermove', { pointerType: 'mouse', clientX: 700, clientY: 400 });
    assert.deepEqual(input.cursorClient, { x: 320, y: 240 });
  } finally {
    dom.restore();
  }
});

test('actorPowerHints and actorFriendHints resolve every MP input pairing, swap, custom keybind, and gamepad scheme', async () => {
  const { actorPowerHints, actorFriendHints } = await import('../src/ui/coop-input');
  const { DEFAULT_GAMEPAD_BINDINGS, DEFAULT_KEYBINDS } = await import('../src/ui/settings');

  const kbmPadP1 = actorPowerHints({ mode: 'kbm-pad' }, 1, {
    keybinds: { ...DEFAULT_KEYBINDS, earth: 'e', boulder: 'b' },
    gamepadScheme: 'trigger',
    gamepadBindings: { ...DEFAULT_GAMEPAD_BINDINGS, spot1: 2, spot2: 1 },
  });
  assert.deepEqual(kbmPadP1, { device: 'kbm', drag: 'Drag', spot1: 'E', spot2: 'B' });

  const kbmPadP2 = actorPowerHints({ mode: 'kbm-pad' }, 2, {
    keybinds: DEFAULT_KEYBINDS,
    gamepadScheme: 'trigger',
    gamepadBindings: { ...DEFAULT_GAMEPAD_BINDINGS, spot1: 2, spot2: 1 },
  });
  assert.deepEqual(kbmPadP2, { device: 'pad', drag: 'RT', spot1: 'X', spot2: 'B' });

  const southpaw = actorPowerHints({ mode: 'two-pads' }, 1, {
    gamepadScheme: 'southpaw',
    gamepadBindings: DEFAULT_GAMEPAD_BINDINGS,
  });
  assert.deepEqual(southpaw, { device: 'pad', drag: 'LS', spot1: 'LB', spot2: 'RB' });

  const sharedP2 = actorPowerHints({ mode: 'shared-keyboard' }, 2);
  assert.deepEqual(sharedP2, { device: 'arrows', aim: 'Arrows', snap: 'I', drag: 'J', spot1: 'K', spot2: 'L' });
  const sharedSwappedP1 = actorPowerHints({ mode: 'shared-keyboard', swapDevices: true }, 1);
  assert.deepEqual(sharedSwappedP1, sharedP2);

  assert.deepEqual(actorFriendHints({ mode: 'kbm-pad' }, 2), { device: 'pad', move: 'LS', jump: 'A', dive: 'B' });
  assert.deepEqual(actorFriendHints({ mode: 'shared-keyboard' }, 2), { device: 'arrows', move: '←/→', jump: '↑', dive: '↓/R-Shift' });
  assert.deepEqual(actorFriendHints({ mode: 'shared-keyboard', swapDevices: true }, 2), { device: 'kbm', move: 'A/D', jump: 'W/Space', dive: 'S/Shift' });
});

test('HUD updates bottom power hints and rival trays dynamically across all 4 Local MP modes, Round 2 swaps, and solo return', async () => {
  const dom = installFakeDom();
  try {
    const { Hud } = await import('../src/ui/hud');
    const host = new FakeElement('div');
    const hud = new Hud(host as unknown as HTMLElement);
    const renderer = {
      garyHeadScreen: () => ({ x: 100, y: 100 }),
      worldToScreen: () => ({ x: 100, y: 100 }),
    } as never;
    const find = (root: FakeElement, pred: (node: FakeElement) => boolean): FakeElement | null => {
      for (const child of root.children) {
        if (pred(child)) return child;
        const hit = find(child, pred);
        if (hit) return hit;
      }
      return null;
    };
    const hintOf = (kind: string) => {
      const slot = find(host, (n) => n.dataset.powerSlot === kind);
      return slot ? byClass(slot, 'key-hint') : null;
    };
    const auditorKeyOf = (ability: string) => {
      const chip = find(host, (n) => n.dataset.auditorAbility === ability);
      return chip ? byClass(chip, 'auditor-key') : null;
    };
    const friendKeyOf = (ability: string) => {
      const chip = find(host, (n) => n.dataset.friendAbility === ability);
      return chip ? byClass(chip, 'friend-key') : null;
    };

    // 1. Committee of Gods — Split Powers (kbm-pad): P1 owns Gust (Drag), P2 owns Spot 1/2 (LB / RB).
    hud.setCoopInput({ mode: 'kbm-pad' });
    const splitSim = coopSim({ coop: { ruleset: 'split', swapRoles: false } });
    hud.reset(splitSim);
    hud.update(splitSim, renderer);
    assert.equal(hintOf('gust')?.textContent, 'Drag');
    assert.equal(hintOf('earth')?.textContent, 'LB');
    assert.equal(hintOf('boulder')?.textContent, 'RB');

    // Swapping devices flips every slot immediately: P1 now on Pad (RS), P2 on KB/M (Q / Space).
    hud.setCoopInput({ mode: 'kbm-pad', swapDevices: true });
    hud.update(splitSim, renderer);
    assert.equal(hintOf('gust')?.textContent, 'RS');
    assert.equal(hintOf('earth')?.textContent, 'Q');
    assert.equal(hintOf('boulder')?.textContent, 'Space');

    // 2. Shared Custody & Double Booking: dual P1/P2 hints on different devices, single hint on two-pads.
    hud.setCoopInput({ mode: 'shared-keyboard' });
    const sharedSim = coopSim({ coop: { ruleset: 'shared' } });
    hud.update(sharedSim, renderer);
    assert.equal(hintOf('gust')?.textContent, 'Drag/J');
    assert.equal(hintOf('earth')?.textContent, 'Q/K');
    assert.equal(hintOf('boulder')?.textContent, 'Space/L');
    assert.equal(hintOf('earth')?.classList.contains('is-dual'), true);

    const dbSim = new Sim({ level: makeTestLevel(), seed: 7, startX: 100, doubleBooking: { shiftLength: 'full' } });
    hud.setCoopInput({ mode: 'two-pads' });
    hud.update(dbSim, renderer);
    assert.equal(hintOf('gust')?.textContent, 'RS');
    assert.equal(hintOf('earth')?.textContent, 'LB');
    assert.equal(hintOf('boulder')?.textContent, 'RB');
    assert.equal(hintOf('earth')?.classList.contains('is-dual'), false);

    // 3. The Auditor's Shift: Round 1 -> Round 2 flips Guardian dock and Crimson Auditor tray keycaps.
    hud.setCoopInput({ mode: 'shared-keyboard' });
    const audR1 = new Sim({
      level: makeTestLevel(),
      seed: 7,
      startX: 100,
      auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'full', round: 1 },
    });
    hud.reset(audR1);
    hud.update(audR1, renderer);
    assert.equal(hintOf('gust')?.textContent, 'Drag');
    assert.equal(hintOf('earth')?.textContent, 'Q');
    assert.equal(auditorKeyOf('crosswind')?.textContent, 'J');
    assert.equal(auditorKeyOf('lure')?.textContent, 'K');
    assert.equal(auditorKeyOf('form27b')?.textContent, 'L');
    assert.equal(byClass(host, 'auditor-aim-chip')?.hidden, false);

    const audR2 = new Sim({
      level: makeTestLevel(),
      seed: 7,
      startX: 100,
      auditorShift: { guardianActor: 2, auditorActor: 1, shiftLength: 'full', round: 2 },
    });
    hud.reset(audR2);
    hud.update(audR2, renderer);
    assert.equal(hintOf('gust')?.textContent, 'J');
    assert.equal(hintOf('earth')?.textContent, 'K');
    assert.equal(hintOf('boulder')?.textContent, 'L');
    assert.equal(auditorKeyOf('crosswind')?.textContent, 'Drag');
    assert.equal(auditorKeyOf('lure')?.textContent, 'Q');
    assert.equal(auditorKeyOf('form27b')?.textContent, 'Space');
    assert.equal(byClass(host, 'auditor-aim-chip')?.hidden, true);

    // 4. Keep Your Friend Alive: Round 1 -> Round 2 flips Guardian dock and Mint Gary Move/Jump/Dive keycaps.
    hud.setCoopInput({ mode: 'kbm-pad' });
    const frR1 = new Sim({
      level: makeTestLevel(),
      seed: 7,
      startX: 100,
      friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'full', round: 1 },
    });
    hud.reset(frR1);
    hud.update(frR1, renderer);
    assert.equal(hintOf('gust')?.textContent, 'Drag');
    assert.equal(friendKeyOf('move')?.textContent, 'LS');
    assert.equal(friendKeyOf('jump')?.textContent, 'A');
    assert.equal(friendKeyOf('dive')?.textContent, 'B');

    const frR2 = new Sim({
      level: makeTestLevel(),
      seed: 7,
      startX: 100,
      friendMode: { guardianActor: 2, garyActor: 1, shiftLength: 'full', round: 2 },
    });
    hud.reset(frR2);
    hud.update(frR2, renderer);
    assert.equal(hintOf('gust')?.textContent, 'RS');
    assert.equal(hintOf('earth')?.textContent, 'LB');
    assert.equal(friendKeyOf('move')?.textContent, 'A/D');
    assert.equal(friendKeyOf('jump')?.textContent, 'W/Space');
    assert.equal(friendKeyOf('dive')?.textContent, 'S/Shift');

    // 5. Returning to Solo restores standard solo hints with zero leftover dual markup.
    hud.setCoopInput(null);
    const soloSim = new Sim({ level: makeTestLevel(), seed: 7, startX: 100 });
    hud.reset(soloSim);
    hud.update(soloSim, renderer);
    assert.equal(hintOf('gust')?.textContent, 'Drag');
    assert.equal(hintOf('earth')?.textContent, 'Q');
    assert.equal(hintOf('boulder')?.textContent, 'Space');
    assert.equal(hintOf('earth')?.classList.contains('is-dual'), false);
  } finally {
    dom.restore();
  }
});

test('Shared Keyboard clears stale gamepad isActive and Pause menu renders live 2P controls', async () => {
  const dom = installFakeDom();
  try {
    const { GamepadController } = await import('../src/ui/gamepad');
    const { HapticsController } = await import('../src/ui/haptics');
    const { renderPauseHelp } = await import('../src/ui/pause/pause-dom');
    const { defaultSettings } = await import('../src/ui/settings');

    const sim = new Sim({
      level: makeTestLevel(),
      seed: 7,
      startX: 100,
      friendMode: { guardianActor: 2, garyActor: 1, shiftLength: 'full', round: 2 },
    });
    const gp = new GamepadController({
      renderer: { canvas: new FakeElement('canvas'), screenToWorld: () => ({ x: 0, y: 0 }), worldToScreen: () => ({ x: 0, y: 0 }) } as never,
      input: { setGamepadCursor: () => {}, setActorCursor: () => {}, setActorDrag: () => {}, clearActorDrag: () => {} } as never,
      haptics: new HapticsController(),
      getSim: () => sim,
      isGameplayActive: () => true,
      isMenuActive: () => false,
      onPause: () => {},
      onRestart: () => {},
      onRequisition: () => {},
      onActivity: () => {},
      onActiveChange: () => {},
    });
    // Force stale active gamepad state as if a pad was used in the lobby.
    (gp as unknown as { active: boolean }).active = true;
    gp.setCoopInput({ mode: 'shared-keyboard' });
    assert.equal(gp.isActive, false, 'entering Shared Keyboard must clear stale gamepad active state');

    const help = new FakeElement('div');
    renderPauseHelp(sim, defaultSettings(false), false, help as unknown as HTMLElement, { mode: 'kbm-pad' });
    assert.match(help.innerHTML, /pause-mp-controls/);
    assert.match(help.innerHTML, /P1 · Gary/);
    assert.match(help.innerHTML, /A\/D/);
    assert.match(help.innerHTML, /P2 · Guardian/);
    assert.match(help.innerHTML, /LB/);

    // Solo sim preserves classic solo pause chips.
    const soloSim = new Sim({ level: makeTestLevel(), seed: 7, startX: 100 });
    renderPauseHelp(soloSim, defaultSettings(false), false, help as unknown as HTMLElement, null);
    assert.match(help.innerHTML, /pause-power-chip/);
  } finally {
    dom.restore();
  }
});

test('Phase 3: pollCoopGameplay aim assist, P2 Pause, Shared Keyboard gust drift, key swallowing, and fallback slot label', async () => {
  const { GamepadController } = await import('../src/ui/gamepad');
  const { HapticsController } = await import('../src/ui/haptics');
  const { Input } = await import('../src/ui/input');
  const { coopDeviceLabel } = await import('../src/ui/coop-input');
  const { DEFAULT_GAMEPAD_BINDINGS } = await import('../src/ui/settings');

  // 1) coopDeviceLabel reports ready when a single pad connects at browser slot 1.
  assert.equal(coopDeviceLabel({ mode: 'kbm-pad' }, 2, [1]), 'Controller 2 (ready)');
  assert.equal(coopDeviceLabel({ mode: 'kbm-pad' }, 2, []), 'Controller 1 (waiting)');

  const dom = installFakeDom();
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    const sim = new Sim({
      level: makeTestLevel({ bears: [{ minX: 400, maxX: 450, y: 1778, facing: -1 }] }),
      seed: 11,
      startX: 200,
      coop: { ruleset: 'shared' },
    });

    // 2) Aim assist pulls P2 cursor toward Gary when 'strong', and does not when 'off'.
    const padCursor: { x: number; y: number } = { x: 0, y: 0 };
    const makePad = (buttons: boolean[]) => ({
      index: 0,
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: buttons.map((pressed) => ({ pressed, value: pressed ? 1 : 0 })),
    });
    let currentPads: unknown[] = [makePad(new Array(16).fill(false))];
    Object.defineProperty(globalThis, 'navigator', {
      value: { getGamepads: () => currentPads },
      configurable: true,
    });
    let pausedCalls = 0;
    const canvas = new FakeElement('canvas');
    (canvas as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540 } as DOMRect);
    const gp = new GamepadController({
      renderer: {
        canvas: canvas as unknown as HTMLCanvasElement,
        screenToWorld: (x: number, y: number) => ({ x, y: y + (sim.gary.y - 270) }),
        worldToScreen: (x: number, y: number) => ({ x, y: y - (sim.gary.y - 270) }),
      } as never,
      input: {
        setGamepadCursor: () => {},
        setActorCursor: (actor: number, x: number, y: number) => {
          if (actor === 2) {
            padCursor.x = x;
            padCursor.y = y;
          }
        },
        setActorDrag: () => {},
        clearActorDrag: () => {},
      } as never,
      haptics: new HapticsController(),
      getSim: () => sim,
      isGameplayActive: () => true,
      isMenuActive: () => false,
      onPause: () => { pausedCalls++; },
      onRestart: () => {},
      onRequisition: () => {},
      onActivity: () => {},
      onActiveChange: () => {},
    });
    gp.setCoopInput({ mode: 'kbm-pad' });
    gp.applySettings({ scheme: 'twinstick', bindings: DEFAULT_GAMEPAD_BINDINGS, cursorSpeed: 1, aimAssist: 'strong' });
    // First poll snaps cursor near Gary; move slightly away inside magnet radius and poll with zero stick input.
    gp.poll(1 / 60);
    const states = (gp as unknown as { coopPadStates: Map<number, { cursorX: number; cursorY: number }> }).coopPadStates;
    const st = states.get(0)!;
    const startX = sim.gary.x + 60;
    st.cursorX = startX;
    st.cursorY = 270 - 34;
    gp.poll(0.1);
    assert.ok(padCursor.x < startX - 5, `strong aimAssist should pull P2 cursor toward Gary (${padCursor.x} vs ${startX})`);

    gp.applySettings({ scheme: 'twinstick', bindings: DEFAULT_GAMEPAD_BINDINGS, cursorSpeed: 1, aimAssist: 'off' });
    st.cursorX = startX;
    st.cursorY = 270 - 34;
    gp.poll(0.1);
    assert.equal(padCursor.x, startX, 'aimAssist=off must not pull P2 cursor');

    // 3) P2 controller Start button triggers onPause.
    const startBtns = new Array(16).fill(false);
    startBtns[DEFAULT_GAMEPAD_BINDINGS.pause] = true;
    currentPads = [makePad(startBtns)];
    gp.poll(1 / 60);
    assert.equal(pausedCalls, 1, 'P2 controller Start button should trigger onPause');

    // 4) Shared Keyboard J + ArrowLeft produces a leftward gust even if camera scrolls right between keydown and keyup.
    let camScrollX = 0;
    const inputCanvas = new FakeElement('canvas');
    inputCanvas.parentNode = new FakeElement('div');
    Object.defineProperty(inputCanvas, 'parentElement', { value: inputCanvas.parentNode, configurable: true });
    const input = new Input({
      canvas: inputCanvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x: x + camScrollX, y }),
      worldToScreen: (x: number, y: number) => ({ x: x - camScrollX, y }),
    } as never, () => sim, () => {});
    input.setCoopInput({ mode: 'shared-keyboard' });
    input.update(1 / 60);
    dom.dispatchWindow('keydown', { key: 'j', code: 'KeyJ', target: dom.document.body });
    dom.dispatchWindow('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', target: dom.document.body });
    input.update(0.15);
    camScrollX = 500; // Camera pans far right while J is held!
    dom.dispatchWindow('keyup', { key: 'ArrowLeft', code: 'ArrowLeft', target: dom.document.body });
    dom.dispatchWindow('keyup', { key: 'j', code: 'KeyJ', target: dom.document.body });
    const gustEv = sim.drainEvents().find((e) => e.type === 'gust');
    assert.ok(gustEv && gustEv.type === 'gust', 'expected gust event on J release');
    assert.ok(gustEv.dx < -0.5, `expected leftward gust despite camera scroll, got dx=${gustEv.dx}`);

    // 5) Enter and J/K are NOT swallowed in kbm-pad or two-pads modes.
    for (const mode of ['kbm-pad', 'two-pads'] as const) {
      input.setCoopInput({ mode });
      for (const [key, code] of [['Enter', 'Enter'], ['j', 'KeyJ'], ['k', 'KeyK']] as const) {
        let prevented = false;
        dom.dispatchWindow('keydown', {
          key,
          code,
          target: dom.document.body,
          preventDefault: () => { prevented = true; },
        });
    assert.equal(prevented, false, `${key} must not be swallowed in ${mode}`);
      }
    }
  } finally {
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete (globalThis as { navigator?: unknown }).navigator;
    dom.restore();
  }
});

test('Phase 5: Committee Joint Miracle bonus and Lobby live control preview', async () => {
  const { COOP, SYNERGY } = await import('../src/sim/config');
  const { awardSynergy } = await import('../src/sim/synergies');
  const { CoopLobby } = await import('../src/ui/coop-lobby');

  // 1) Joint Miracle bonus triggers when P1 and P2 combine powers in Committee of Gods.
  const sim = new Sim({
    level: makeTestLevel(),
    seed: 13,
    startX: 100,
    coop: { ruleset: 'shared' },
  });
  sim.powers.energy = 40;
  const synCtx = (sim as unknown as { synCtx: Parameters<typeof awardSynergy>[0] }).synCtx;
  const jointRefund = awardSynergy(synCtx, 'superBoing', 300, 1700, SYNERGY.superBoingRefund, 'Super Boing', 0, 1, 2);
  assert.equal(jointRefund, SYNERGY.superBoingRefund + COOP.jointSynergyBonus);
  const jointEv = sim.drainEvents().find((e) => e.type === 'synergy');
  assert.ok(jointEv && jointEv.type === 'synergy' && jointEv.joint === true, 'expected joint: true synergy event');

  // Same actor does NOT earn Joint bonus.
  sim.powers.energy = 40;
  const soloRefund = awardSynergy(synCtx, 'superBoing', 300, 1700, SYNERGY.superBoingRefund, 'Super Boing', 0, 1, 1);
  assert.equal(soloRefund, SYNERGY.superBoingRefund);

  // 2) Lobby renders live P1/P2 control preview matching mode + input pairing + swap toggle.
  const dom = installFakeDom();
  try {
    const host = dom.document.createElement('div') as unknown as HTMLElement;
    const lobby = new CoopLobby(host, {
      isLevelUnlocked: () => true,
      getLoadout: () => ['gust', 'earth', 'boulder'],
      onStart() {},
      onBack() {},
      onCue() {},
    });
    lobby.show();
    const walk = (node: FakeElement, fn: (n: FakeElement) => void) => {
      fn(node);
      for (const ch of node.children) walk(ch, fn);
    };
    const root = host as unknown as FakeElement;
    let previewText = '';
    let vibeCount = 0;
    walk(root, (n) => {
      if (n.classList.contains('coop-vibe-tag')) vibeCount++;
      if (n.classList.contains('coop-control-preview')) previewText = n.textContent;
    });
    assert.equal(vibeCount, 4, 'all 4 mode tabs should display concise vibe tags');
    assert.ok(previewText.length > 0, 'lobby should render live P1/P2 control preview');
    // Split Powers default: P1 owns Gust only (no Spots), P2 owns Spots only.
    const cols: FakeElement[] = [];
    walk(root, (n) => {
      if (n.classList.contains('coop-control-preview-col')) cols.push(n);
    });
    assert.equal(cols.length, 2);
    assert.match(cols[0].textContent, /Gust/);
    assert.doesNotMatch(cols[0].textContent, /Spots/);
    assert.match(cols[1].textContent, /Spots/);
  } finally {
    dom.restore();
  }
});

test('Shared Custody regens Faith at COOP.sharedRegenScale relative to Split Powers and Solo', async () => {
  const { COOP } = await import('../src/sim/config');
  const solo = new Sim({ level: makeTestLevel(), seed: 9, startX: 100 });
  const split = coopSim({ coop: { ruleset: 'split' } });
  const shared = coopSim({ coop: { ruleset: 'shared' } });
  solo.powers.energy = 20;
  split.powers.energy = 20;
  shared.powers.energy = 20;
  for (let i = 0; i < 60; i++) {
    solo.tick();
    split.tick();
    shared.tick();
  }
  const soloGain = solo.powers.energy - 20;
  const splitGain = split.powers.energy - 20;
  const sharedGain = shared.powers.energy - 20;
  assert.ok(Math.abs(splitGain - soloGain) < 0.05, 'Split Powers should match Solo Faith regen');
  assert.ok(
    Math.abs(sharedGain - soloGain * COOP.sharedRegenScale) < 0.05,
    `Shared Custody gain (${sharedGain.toFixed(3)}) should match Solo * ${COOP.sharedRegenScale} (${(soloGain * COOP.sharedRegenScale).toFixed(3)})`,
  );
});

test('Phase 2 round 2: Lobby displays Shared Keyboard caveat only for Double Booking + Shared Keyboard', async () => {
  const { CoopLobby } = await import('../src/ui/coop-lobby');
  const dom = installFakeDom();
  try {
    const host = dom.document.createElement('div') as unknown as HTMLElement;
    const lobby = new CoopLobby(host, {
      isLevelUnlocked: () => true,
      getLoadout: () => ['gust', 'earth', 'boulder'],
      onStart() {},
      onBack() {},
      onCue() {},
    });
    lobby.show();
    const root = host as unknown as FakeElement;
    const findClass = (cls: string): FakeElement | null => {
      let found: FakeElement | null = null;
      const walk = (n: FakeElement) => {
        if (!found && n.classList.contains(cls)) found = n;
        for (const ch of n.children) walk(ch);
      };
      walk(root);
      return found;
    };
    const clickAttr = (attr: 'mpMode' | 'input', value: string) => {
      let target: FakeElement | null = null;
      const walk = (n: FakeElement) => {
        if (!target && n.dataset[attr] === value) target = n;
        for (const ch of n.children) walk(ch);
      };
      walk(root);
      if (!target) throw new Error(`missing button ${attr}=${value}`);
      (target as FakeElement).trigger('click');
    };

    // Double Booking + Shared Keyboard -> shows caveat.
    clickAttr('mpMode', 'doubleBooking');
    clickAttr('input', 'shared-keyboard');
    assert.ok(findClass('coop-input-caveat'), 'Double Booking + Shared Keyboard must show caveat');

    // Double Booking + KBM/Pad -> hides caveat.
    clickAttr('input', 'kbm-pad');
    assert.equal(findClass('coop-input-caveat'), null, 'Double Booking + kbm-pad must omit caveat');

    // Friend Mode + Shared Keyboard -> hides caveat.
    clickAttr('mpMode', 'friend');
    clickAttr('input', 'shared-keyboard');
    assert.equal(findClass('coop-input-caveat'), null, 'Friend Mode + shared-keyboard must omit caveat');
  } finally {
    dom.restore();
  }
});

test('Phase 3 round 2: LevelLoadingOverlay renders bespoke Local MP copy and preserves solo defaults', async () => {
  const { LevelLoadingOverlay } = await import('../src/ui/level-loading');
  const { getLevel } = await import('../src/sim/level');
  const dom = installFakeDom();
  try {
    const entry = getLevel('tutorial')!;
    const findText = (root: FakeElement, cls: string): string => {
      let out = '';
      const walk = (n: FakeElement) => {
        if (!out && n.classList.contains(cls)) out = n.textContent;
        for (const ch of n.children) walk(ch);
      };
      walk(root);
      return out;
    };

    // Local MP descriptor replaces solo Casual Stroll & Gary quote.
    const mpHost = dom.document.createElement('div') as unknown as HTMLElement;
    const mpOverlay = new LevelLoadingOverlay(mpHost, {
      entry,
      isReducedMotion: () => true,
      onDeploy: () => {},
      mode: 'casual',
      localMp: {
        kind: 'auditor',
        modeLabel: "The Auditor's Shift",
        detailLabel: 'Quick Shift · 2 Rounds',
        quoteLabel: 'AUDIT DIVISION:',
        quoteText: 'form 27b is ready.',
        loadLines: ['Printing Form 27B…'],
      },
    });
    const mpRoot = mpHost as unknown as FakeElement;
    assert.equal(mpOverlay.root.dataset.localMp, 'auditor');
    assert.equal(findText(mpRoot, 'll-mode-label'), "The Auditor's Shift");
    assert.doesNotMatch(mpRoot.textContent, /Casual Stroll/);
    assert.match(findText(mpRoot, 'll-rule-pill'), /Quick Shift · 2 Rounds/);
    assert.match(findText(mpRoot, 'll-dispatch-head'), /Solo records untouched/);
    assert.equal(findText(mpRoot, 'll-quote-label'), 'AUDIT DIVISION:');
    assert.match(findText(mpRoot, 'll-quote-text'), /form 27b is ready/);
    assert.equal(findText(mpRoot, 'll-status'), 'Printing Form 27B…');
    mpOverlay.dispose();

    // Omitting localMp keeps solo Casual Stroll / Sunset Sprint behavior intact.
    const soloHost = dom.document.createElement('div') as unknown as HTMLElement;
    const soloOverlay = new LevelLoadingOverlay(soloHost, {
      entry,
      isReducedMotion: () => true,
      onDeploy: () => {},
      mode: 'casual',
    });
    const soloRoot = soloHost as unknown as FakeElement;
    assert.equal(soloOverlay.root.dataset.localMp, undefined);
    assert.equal(findText(soloRoot, 'll-mode-label'), 'Casual Stroll');
    soloOverlay.dispose();

    const sprintHost = dom.document.createElement('div') as unknown as HTMLElement;
    const sprintOverlay = new LevelLoadingOverlay(sprintHost, {
      entry,
      isReducedMotion: () => true,
      onDeploy: () => {},
      mode: 'sprint',
    });
    assert.equal(findText(sprintHost as unknown as FakeElement, 'll-mode-label'), 'Sunset Sprint');
    sprintOverlay.dispose();
  } finally {
    dom.restore();
  }
});

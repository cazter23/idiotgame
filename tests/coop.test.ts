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

    byText(lobby, 'button', 'Swap Roles')!.trigger('click');
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /P2: Gust of Wind/);
    byText(lobby, 'button', 'Shared Custody')!.trigger('click');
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

test('Shared Keyboard routes P2 arrow cursor, Enter/Right Shift spots, and hold-/-release Gust as actor 2', async () => {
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

    dom.dispatchWindow('keydown', { key: 'Enter', code: 'Enter', target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 1);
    assert.equal(sim.powers.pillars[0]?.actor, 2);
    dom.dispatchWindow('keydown', { key: 'Shift', code: 'ShiftRight', location: 2, target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 2);
    assert.equal(sim.powers.pending[0]?.actor, 2);

    dom.dispatchWindow('keydown', { key: '/', code: 'Slash', target: dom.document.body });
    assert.ok(input.p2.dragStart, 'holding / anchors a P2 Gust preview');
    dom.dispatchWindow('keydown', { key: 'ArrowUp', code: 'ArrowUp', target: dom.document.body });
    input.update(0.1);
    dom.dispatchWindow('keyup', { key: 'ArrowUp', code: 'ArrowUp', target: dom.document.body });
    dom.dispatchWindow('keyup', { key: '/', code: 'Slash', target: dom.document.body });
    assert.equal(sim.coopStats[2].casts, 3);
    assert.ok(sim.drainEvents().some((e) => e.type === 'gust' && e.actor === 2));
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

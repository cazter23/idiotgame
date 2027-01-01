import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { ENERGY } from '../src/sim/config';
import type { DeathKind } from '../src/sim/gary';
import { Bear } from '../src/sim/hazards';
import { LEVELS } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { buildLevelBookmarks, stepBookmark } from '../src/ui/debug-bookmarks';
import { FakeElement, installFakeDom } from './fake-dom';
import { SEED, inWorld, makeTestLevel, run, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const ALL_DEATHS: readonly DeathKind[] = [
  'splat',
  'drowned',
  'mauled',
  'spiked',
  'flattened',
  'smitten',
  'flung',
  'zapped',
  'stung',
  'gonged',
];

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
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

test('Sim debug flags: invincible blocks lethal hits while debugKill forces every DeathKind', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  sim.debug.invincible = true;
  sim.killGary('Oops.', 'splat');
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.deaths, 0);
  sim.debugKill('mauled');
  assert.equal(sim.gary.alive, false);
  assert.equal(sim.deaths, 1);
  assert.equal(sim.gary.deathKind, 'mauled');
  const death = sim.drainEvents().find((event) => event.type === 'death');
  assert.ok(death && death.type === 'death');
  assert.equal(death.kind, 'mauled');

  for (const kind of ALL_DEATHS) {
    const forced = new Sim({ level: makeTestLevel(), seed: SEED });
    forced.debug.invincible = true;
    forced.debugKill(kind);
    assert.equal(forced.gary.alive, false, `${kind} should force death while invincible`);
    assert.equal(forced.gary.deathKind, kind);
    assert.equal(forced.deaths, 1);
  }
});

test('Sim debug flags: infiniteFaith casts without draining and clamps energy to max', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  sim.debug.infiniteFaith = true;
  sim.powers.energy = 5;
  sim.powers.dropBoulder(200);
  assert.equal(sim.powers.pending.length, 1);
  assert.equal(sim.powers.energy, ENERGY.max);
  sim.powers.energy = 1;
  sim.powers.raiseEarth(300, 1650);
  assert.equal(sim.powers.pillars.length, 1);
  assert.equal(sim.powers.energy, ENERGY.max);
  assert.equal(sim.drainEvents().some((event) => event.type === 'denied'), false);
});

test('Sim debug flags: ignoreLures lets Gary walk straight past a storm cloud', () => {
  const level = makeTestLevel({ storms: [{ x: 220 }] });
  const sim = new Sim({ level, seed: SEED });
  sim.debug.ignoreLures = true;
  run(sim, 3.5);
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.gary.target, null);
  assert.ok(sim.gary.x > 220, `expected Gary past the cloud, got x=${sim.gary.x}`);
});

test('teleportGary grounds, revives from ragdoll, zeroes motion, and resyncs hazard pass flags', () => {
  const level = makeTestLevel({
    bears: [
      { minX: 180, maxX: 220, y: 1778 },
      { minX: 900, maxX: 950, y: 1778 },
    ],
  });
  const sim = new Sim({ level, seed: SEED });
  const bears = sim.hazardsOf(Bear);
  bears[1].ignoredUntil = 12345;

  sim.debugKill('splat');
  ticks(sim, 1);
  assert.ok(sim.ragdoll, 'death tick should spawn a ragdoll');
  assert.equal(inWorld(sim, sim.gary.body), false);

  const x = 600;
  sim.teleportGary(x);
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.ragdoll, null);
  assert.equal(inWorld(sim, sim.gary.body), true);
  assert.equal(sim.gary.x, x);
  assert.equal(sim.gary.y, sim.terrain.heightAt(x) - 16 - 4);
  assert.equal(sim.gary.body.velocity.x, 0);
  assert.equal(sim.gary.body.velocity.y, 0);
  assert.equal(sim.gary.drown, 0);
  assert.equal(sim.gary.target, null);
  assert.equal(sim.gary.previousX, x);
  assert.equal(sim.gary.previousY, sim.gary.y);
  assert.ok(sim.gary.ignoreImpactUntil >= sim.now + 399);

  const behind = bears.find((bear) => bear.lurePoint().x < x - 120)!;
  const ahead = bears.find((bear) => bear.lurePoint().x >= x - 120)!;
  assert.equal(behind.passed, true);
  assert.equal(ahead.passed, false);
  assert.equal(ahead.ignoredUntil, 0);

  sim.teleportGary(-99999);
  assert.ok(sim.gary.x > -200, 'teleport clamps inside terrain bounds');
  sim.teleportGary(99999);
  assert.ok(sim.gary.x < 1400, 'teleport clamps inside terrain bounds');
});

test('Sim debug helpers spawn boulders, electrify pillars, trigger miracles, and force a win', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const boulder = sim.debugSpawnBoulder(240);
  assert.ok(sim.hazards.includes(boulder));
  assert.equal(boulder.x, sim.gary.x + 240);
  assert.equal(boulder.body.position.y, sim.terrain.heightAt(boulder.x) - boulder.radius);
  assert.ok(boulder.body.velocity.x < 0);
  assert.equal(boulder.body.velocity.y, 0);

  assert.equal(sim.powers.pillars.length, 0);
  assert.equal(sim.debugElectrifyNearestPillar(), true);
  assert.equal(sim.powers.pillars.length, 1);
  const pillar = sim.powers.pillars[0];
  assert.equal(pillar.x, sim.gary.x + 110);
  assert.equal(pillar.phase, 'hold');
  assert.ok((pillar.electrifiedUntil ?? 0) > sim.now);
  assert.equal(sim.debugElectrifyNearestPillar(), true);
  assert.equal(sim.powers.pillars.length, 1, 'reuses the nearest non-sinking pillar');

  const fresh = new Sim({ level: makeTestLevel(), seed: SEED });
  fresh.debugTriggerMiracle();
  assert.equal(fresh.miracles, 1);
  assert.equal(fresh.shrines.length, 1);
  const shrine = fresh.drainEvents().find((event) => event.type === 'shrine');
  assert.ok(shrine && shrine.type === 'shrine');

  fresh.debugForceWin();
  assert.equal(fresh.won, true);
  assert.ok(fresh.gary.x > fresh.level.summitX);
  assert.ok(fresh.drainEvents().some((event) => event.type === 'win'));
});

test('buildLevelBookmarks covers every registered mountain and stepBookmark steps cleanly', () => {
  for (const entry of LEVELS) {
    const def = entry.build();
    const bookmarks = buildLevelBookmarks(def);
    assert.ok(bookmarks.length >= 2, `${entry.id} needs at least Base Camp + Summit Approach`);
    assert.deepEqual(bookmarks[0], { label: 'Base Camp', x: def.start.x, category: 'start' });
    const last = bookmarks[bookmarks.length - 1];
    assert.equal(last.label, 'Summit Approach');
    assert.ok(
      last.x >= def.start.x && last.x <= def.summitX,
      `${entry.id} Summit Approach x=${last.x} should stay within [startX, summitX]`,
    );
    assert.equal(last.category, 'summit');
    for (let i = 1; i < bookmarks.length; i++) {
      assert.ok(bookmarks[i].x > bookmarks[i - 1].x, `${entry.id} bookmarks must strictly ascend`);
    }
    for (const sign of def.signs ?? []) {
      assert.ok(
        bookmarks.some((bookmark) => bookmark.label === sign.text && bookmark.category === 'sign'),
        `${entry.id} missing sign bookmark ${sign.text}`,
      );
    }
    const anchors = [
      ...def.ponds.map((pond) => pond.x1),
      ...def.bears.map((bear) => bear.minX),
      ...(def.goats ?? []).map((goat) => goat.x),
      ...(def.beehives ?? []).map((hive) => hive.x),
      ...def.chasms.map((chasm) => chasm.x1),
      ...def.boulderZones.map((zone) => zone.fromX),
      ...def.storms.map((storm) => storm.x),
    ];
    for (const anchor of anchors) {
      // Hazards perched mid-span on a long suspended set-piece (e.g. Mt. Blunder's 940 px bridge)
      // are covered by the safe entrance bookmark just uphill of that span.
      assert.ok(
        bookmarks.some((bookmark) => bookmark.x <= anchor + 420 && anchor - bookmark.x <= 900),
        `${entry.id} set piece at x=${anchor} is not covered by a bookmark`,
      );
    }
    assert.equal(stepBookmark(bookmarks, last.x, 1).x, last.x);
    assert.equal(stepBookmark(bookmarks, bookmarks[0].x, -1).x, bookmarks[0].x);
    let forward = bookmarks[0].x;
    for (let i = 0; i < bookmarks.length + 2; i++) forward = stepBookmark(bookmarks, forward, 1).x;
    assert.equal(forward, last.x, `${entry.id} stepping forward should reach Summit Approach`);
    let backward = last.x;
    for (let i = 0; i < bookmarks.length + 2; i++) backward = stepBookmark(bookmarks, backward, -1).x;
    assert.equal(backward, bookmarks[0].x, `${entry.id} stepping backward should reach Base Camp`);
  }
});

test('every debug bookmark across all registered mountains lands Gary safely (>= 1.5 s survival)', () => {
  for (const entry of LEVELS) {
    const def = entry.build();
    const bookmarks = buildLevelBookmarks(def);
    for (const bookmark of bookmarks) {
      const sim = new Sim({ levelId: entry.id, seed: SEED });
      sim.teleportGary(bookmark.x);
      let diedAtTick: number | null = null;
      for (let t = 0; t < 90; t++) {
        sim.tick();
        if (!sim.gary.alive) {
          diedAtTick = t;
          break;
        }
      }
      assert.equal(
        diedAtTick,
        null,
        `${entry.id} bookmark "${bookmark.label}" (x=${bookmark.x}) killed Gary at ${(diedAtTick ?? 0) / 60}s (${sim.gary.deathKind})`,
      );
    }
  }
});

test('buildLevelBookmarks auto-fills major hazard clusters when a level has no signs', () => {
  const level = makeTestLevel({
    summitX: 2800,
    ponds: [{ x1: 500, x2: 580, surfaceY: 1800, bottomY: 1900 }],
    bears: [{ minX: 900, maxX: 960, y: 1778 }],
    chasms: [{ x1: 1300, x2: 1380, topY: 1800, floorY: 1900 }],
    boulderZones: [{ fromX: 1700, toX: 1900, spawn: { x: 1890, y: 1750 }, minGapMs: 1000, maxGapMs: 2000 }],
    storms: [{ x: 2200 }],
  });
  const bookmarks = buildLevelBookmarks(level);
  assert.deepEqual(
    bookmarks.map((bookmark) => bookmark.label),
    ['Base Camp', 'Pond 1', 'Bear 1', 'Chasm', 'Boulder Slope 1', 'Storm 1', 'Summit Approach'],
  );
  assert.ok(bookmarks.slice(1, -1).every((bookmark) => bookmark.category === 'hazard'));
  for (let i = 1; i < bookmarks.length; i++) assert.ok(bookmarks[i].x > bookmarks[i - 1].x);
});

test('Debug hotkeys ignore typing in inputs/textareas and keybind capture, and actions taint records', async () => {
  const { DebugTools } = await import('../src/ui/debug-tools');
  const dom = installFakeDom();
  try {
    const sim = new Sim({ level: makeTestLevel({ bears: [{ minX: 400, maxX: 440, y: 1778 }] }), seed: SEED });
    const canvas = new FakeElement('canvas');
    let cameraSnaps = 0;
    const renderer = {
      canvas,
      worldToScreen: (x: number, y: number) => ({ x, y }),
      screenToWorld: (x: number, y: number) => ({ x, y }),
      snapCameraToSim: () => {
        cameraSnaps++;
      },
    };
    const container = new FakeElement('div');
    let taints = 0;
    let capturing = false;
    let timeScale = 1;
    let frozen = false;
    let steps = 0;
    let selectedLevel: string | null = null;
    let selectedMode: string | null = null;
    let tuneOpened = 0;
    let cleared = 0;

    const tools = new DebugTools({
      container: container as unknown as HTMLElement,
      getSim: () => sim,
      getRenderer: () => renderer as unknown as import('../src/render/renderer').Renderer,
      taint: () => {
        taints++;
      },
      isKeybindCapturing: () => capturing,
      getTimeScale: () => timeScale as 0.25 | 0.5 | 1 | 2 | 4,
      setTimeScale: (scale) => {
        timeScale = scale;
      },
      isFrozen: () => frozen,
      setFrozen: (value) => {
        frozen = value;
      },
      stepOneTick: () => {
        steps++;
      },
      selectLevel: (id) => {
        selectedLevel = id;
      },
      selectMode: (mode, official) => {
        selectedMode = `${mode}:${official}`;
      },
      openTune: () => {
        tuneOpened++;
      },
      clearRecords: () => {
        cleared++;
      },
    });

    // Cheat toggles mutate the sim and taint the record.
    const invBtn = byText(container, 'button', 'Invincible (G)');
    assert.ok(invBtn);
    invBtn.trigger('click');
    assert.equal(sim.debug.invincible, true);
    assert.equal(taints, 1);

    // Hotkeys do nothing while typing in an input or textarea.
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const beforeInv = sim.debug.invincible;
    dom.dispatchWindow('keydown', { key: 'g', target: input });
    dom.dispatchWindow('keydown', { key: 'g', target: textarea });
    assert.equal(sim.debug.invincible, beforeInv);
    assert.equal(taints, 1);

    // Hotkeys do nothing while Settings is capturing a keybind.
    capturing = true;
    dom.dispatchWindow('keydown', { key: 'g', target: canvas });
    assert.equal(sim.debug.invincible, beforeInv);
    assert.equal(taints, 1);
    capturing = false;

    // Normal hotkey toggles and taints.
    dom.dispatchWindow('keydown', { key: 'g', target: canvas });
    assert.equal(sim.debug.invincible, false);
    assert.equal(taints, 2);

    // Time scale hotkey updates the scale and taints.
    dom.dispatchWindow('keydown', { key: '=', target: canvas });
    assert.equal(timeScale, 2);
    assert.equal(taints, 3);

    // Freeze + single-step hotkey.
    dom.dispatchWindow('keydown', { key: '\\', target: canvas });
    assert.equal(frozen, true);
    const taintsAfterFreeze = taints;
    dom.dispatchWindow('keydown', { key: '.', target: canvas });
    assert.equal(steps, 1);
    assert.ok(taints > taintsAfterFreeze);

    // Time-scale button, level/mode switchers, and utilities all taint.
    const scaleBtn = byData(container, 'scale', '0.5');
    assert.ok(scaleBtn);
    const t0 = taints;
    scaleBtn.trigger('click');
    assert.equal(timeScale, 0.5);
    assert.ok(taints > t0);

    const modeBtn = byData(container, 'mode', 'sprint-official');
    assert.ok(modeBtn);
    const t1 = taints;
    modeBtn.trigger('click');
    assert.equal(selectedMode, 'sprint:true');
    assert.ok(taints > t1);

    const selects: FakeElement[] = [];
    walk(container, (node) => {
      if (node.tag === 'select') selects.push(node);
    });
    const mountainSelect = selects.find((node) => node.children.some((child) => child.value === 'mt-blunder'));
    assert.ok(mountainSelect);
    mountainSelect.value = 'mt-blunder';
    mountainSelect.trigger('change');
    assert.equal(selectedLevel, 'mt-blunder');

    // Actions warp Gary, spawn a boulder, and taint.
    const t2 = taints;
    dom.dispatchWindow('keydown', { key: 'b', target: canvas });
    assert.ok(sim.hazards.length > 1);
    assert.ok(taints > t2);

    const t3 = taints;
    canvas.trigger('pointerdown', { altKey: true, button: 0, clientX: 520, clientY: 200 });
    assert.equal(sim.gary.x, 520);
    assert.ok(cameraSnaps > 0);
    assert.ok(taints > t3);

    // Utilities invoke their callbacks.
    const tuneBtn = byText(container, 'button', 'Open Tuning');
    const clearBtn = byText(container, 'button', 'Clear Records');
    assert.ok(tuneBtn && clearBtn);
    tuneBtn.trigger('click');
    clearBtn.trigger('click');
    assert.equal(tuneOpened, 1);
    assert.equal(cleared, 1);

    // Drawer toggle via hotkey hides/shows it.
    dom.dispatchWindow('keydown', { key: '`', target: canvas });
    assert.equal(tools.tainted, true);
    tools.dispose();
  } finally {
    dom.restore();
  }
});

test('DebugTools includes snowballed and unsubscribes its CareerStore listener on dispose', async () => {
  const { DebugTools, DEATH_KINDS } = await import('../src/ui/debug-tools');
  const { CareerStore } = await import('../src/ui/career-store');
  assert.ok(DEATH_KINDS.includes('snowballed'));
  const dom = installFakeDom();
  try {
    const career = new CareerStore();
    let unsubscribed = 0;
    const subscribe = career.subscribe.bind(career);
    career.subscribe = (listener) => {
      const unsubscribe = subscribe(listener);
      return () => {
        unsubscribed += 1;
        unsubscribe();
      };
    };
    const sim = new Sim({ level: makeTestLevel(), seed: SEED });
    const canvas = new FakeElement('canvas');
    const renderer = {
      canvas,
      worldToScreen: (x: number, y: number) => ({ x, y }),
      screenToWorld: (x: number, y: number) => ({ x, y }),
      snapCameraToSim: () => {},
    };
    const tools = new DebugTools({
      container: new FakeElement('div') as unknown as HTMLElement,
      getSim: () => sim,
      getRenderer: () => renderer as unknown as import('../src/render/renderer').Renderer,
      taint: () => {},
      isKeybindCapturing: () => false,
      getTimeScale: () => 1,
      setTimeScale: () => {},
      isFrozen: () => false,
      setFrozen: () => {},
      stepOneTick: () => {},
      selectLevel: () => {},
      selectMode: () => {},
      openTune: () => {},
      clearRecords: () => {},
      career,
    });
    tools.dispose();
    assert.equal(unsubscribed, 1);
  } finally {
    dom.restore();
  }
});

test('debugElectrifyNearestPillar works at 0 Faith with snapped body, and debugSetClock keeps gusts/grounding healthy', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  sim.powers.energy = 0;
  assert.equal(sim.debugElectrifyNearestPillar(), true);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  assert.equal(sim.powers.energy, 0, 'debug electrify should not go negative or permanently top up Faith');
  assert.ok(pillar.body.bounds.min.y < pillar.baseY - pillar.h + 10, 'pillar physics body should snap above ground immediately');

  run(sim, 2);
  sim.powers.energy = ENERGY.max;
  sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x + 80, sim.gary.y);
  sim.debugSetClock(0);
  assert.equal(sim.now, 0);
  sim.drainEvents();
  sim.powers.gust(sim.gary.x, sim.gary.y, sim.gary.x + 80, sim.gary.y);
  assert.ok(sim.drainEvents().some((e) => e.type === 'gust'), 'gust cooldown must not lock up after rewinding clock to 0:00');
});

test('debugSetClock resyncs clutch cooldowns and Double Booking slot-2 timers', () => {
  const sim = new Sim({
    level: makeTestLevel({
      surface: [
        { x: -200, y: 1800 },
        { x: 2000, y: 1800 },
      ],
      summitX: 1800,
    }),
    seed: SEED,
    doubleBooking: { shiftLength: 'full' },
  });
  run(sim, 3);
  sim.killGary('Test P2 down', 'splat', sim.gary2!);
  ticks(sim, 1);
  assert.ok(sim.ragdoll2, 'expected ragdoll2 after P2 death');
  sim.ragdoll2.lastThudAt = sim.now;
  sim.ragdoll2.holdUntil = sim.now + 4000;

  const priv = sim as unknown as {
    synergyCooldowns: {
      lastClutchAt: number;
      lastClutchAtByActor: Record<1 | 2, number>;
    };
    lastPowerByActor: Record<1 | 2, { at: number; kind: string }>;
    peril2: { since: number | null; last: number; helped: boolean; helper: string; clutch: boolean };
    pendingShrine2: { until: number; helper: string; clutch: boolean } | null;
  };
  priv.synergyCooldowns.lastClutchAt = sim.now;
  priv.synergyCooldowns.lastClutchAtByActor[1] = sim.now;
  priv.synergyCooldowns.lastClutchAtByActor[2] = sim.now;
  priv.lastPowerByActor[2].at = sim.now;
  priv.peril2 = { since: sim.now - 500, last: sim.now, helped: true, helper: 'gust', clutch: true };
  priv.pendingShrine2 = { until: sim.now + 1000, helper: 'gust', clutch: true };

  sim.debugSetClock(0);

  assert.equal(sim.ragdoll2.lastThudAt, -1e9);
  assert.equal(sim.ragdoll2.holdUntil, 4000);
  assert.equal(priv.synergyCooldowns.lastClutchAt, -1e9);
  assert.equal(priv.synergyCooldowns.lastClutchAtByActor[1], -1e9);
  assert.equal(priv.synergyCooldowns.lastClutchAtByActor[2], -1e9);
  assert.equal(priv.lastPowerByActor[2].at, -1e9);
  assert.equal(priv.peril2.since, null);
  assert.equal(priv.pendingShrine2, null);
});

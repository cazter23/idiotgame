import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Renderer } from '../src/render/renderer';
import { modeCapabilities, registerGameMode } from '../src/sim/game-mode';
import { Sim, type SimEvent, type SimOptions } from '../src/sim/sim';
import { elBefore } from '../src/ui/hud/dom';
import {
  HUD_MODE_PLUGINS, registerHudModePlugin, type HudModePlugin,
} from '../src/ui/hud/mode-plugin';
import { FakeElement, withFakeDom } from './fake-dom';
import { makeTestLevel, SEED } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { Hud } = await import('../src/ui/hud').finally(() => cssHooks.deregister());

const renderer = {
  garyHeadScreen: (slot: number) => ({ x: slot === 2 ? 130 : 120, y: 80 }),
  worldToScreen: (x: number, y: number) => ({ x, y }),
  ghostProgress: () => 0.5,
} as unknown as Renderer;

const auditorShift = {
  guardianActor: 2, auditorActor: 1, shiftLength: 'full', round: 2,
} as const;

function makeSim(options: Partial<SimOptions> = {}) {
  return new Sim({ level: makeTestLevel(), seed: SEED, ...options });
}

function descendants(parent: FakeElement): FakeElement[] {
  return parent.children.flatMap((child) => [child, ...descendants(child)]);
}

function byClass(parent: FakeElement, className: string): FakeElement {
  const match = descendants(parent).find((node) => node.classList.contains(className));
  assert.ok(match, `expected .${className}`);
  return match;
}

function isVisible(node: FakeElement): boolean {
  for (let current: FakeElement | null = node; current; current = current.parentNode) {
    if (current.hidden) return false;
  }
  return true;
}

test('a late-registered HUD plugin receives lifecycle hooks only while its mode is active', () => {
  const id = 'daily-hud-test';
  const capabilities = modeCapabilities(id);
  const unregisterMode = registerGameMode({ capabilities, create: () => ({ id, capabilities }) });
  try {
    const calls: unknown[] = [];
    const plugin: HudModePlugin = {
      id,
      mount(host) {
        const overlay = document.createElement('div');
        overlay.className = id;
        host.root.appendChild(overlay);
        return {
          setActive(active: boolean) {
            overlay.hidden = !active;
            if (active) calls.push('activate');
          },
          reset(sim?: Sim) { calls.push(['reset', sim?.modeId]); },
          onEvents(events: readonly SimEvent[], now: number, sim?: Sim) {
            calls.push(['events', events, now, sim?.modeId]);
          },
          update(sim: Sim) { calls.push(['update', sim.modeId]); },
          onLoadoutChanged(loadout: readonly string[]) { calls.push(['loadout', ...loadout]); },
        };
      },
    };
    const unregisterPlugin = registerHudModePlugin(plugin);
    try {
      assert.throws(() => registerHudModePlugin(plugin), /already registered/);
      withFakeDom(() => {
        const container = new FakeElement('div');
        const hud = new Hud(container as unknown as HTMLElement);
        const casual = makeSim();
        const custom = makeSim({ modeId: id });
        const events: SimEvent[] = [{ type: 'message', text: 'daily test', ms: 1000 }];
        const overlay = byClass(container, id);

        hud.reset(casual);
        hud.onEvents(events, 1, casual);
        hud.update(casual, renderer);
        assert.equal(isVisible(overlay), false);
        assert.deepEqual(calls, []);

        hud.reset(custom);
        assert.equal(isVisible(overlay), true);
        hud.onEvents(events, 2, custom);
        hud.update(custom, renderer);
        hud.setLoadout(['gust', 'earth']);
        hud.reset();
        assert.equal(isVisible(overlay), true);
        const activeCalls = [
          'activate',
          ['reset', id],
          ['events', events, 2, id],
          ['update', id],
          ['loadout', 'gust', 'earth'],
          ['reset', undefined],
        ];
        assert.deepEqual(calls, activeCalls);

        hud.reset(casual);
        hud.onEvents(events, 3, casual);
        hud.update(casual, renderer);
        hud.setLoadout(['gust', 'boulder']);
        assert.equal(isVisible(overlay), false);
        assert.deepEqual(calls, activeCalls);
      });
    } finally {
      unregisterPlugin();
    }
    assert.equal(HUD_MODE_PLUGINS.has(id), false);
    const unregisterAgain = registerHudModePlugin(plugin);
    try {
      unregisterPlugin();
      assert.equal(HUD_MODE_PLUGINS.get(id), plugin);
    } finally {
      unregisterAgain();
    }
  } finally {
    unregisterMode();
  }
});

test('one HUD switches between all built-in overlays without leaving visible mode UI behind', () => {
  const casual = makeSim();
  const sprint = makeSim({ mode: 'sprint' });
  const coop = makeSim({ coop: { ruleset: 'split' } });
  const auditor = makeSim({ auditorShift });
  const friend = makeSim({ friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'full', round: 1 } });
  const race = makeSim({ doubleBooking: { shiftLength: 'full' } });
  friend.gary.sunPullUntil = 1000;
  race.gary2!.say('hi there', 1000, 'babble');
  race.gary2!.drown = 0.5;

  withFakeDom(() => {
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    hud.setCoopInput({ mode: 'shared-keyboard' });
    const modeClasses = [
      'sprint-hud', 'ascent-ghost', 'coop-owner-badge', 'auditor-banner', 'auditor-tray',
      'friend-tray', 'friend-sun-pull', 'db-race-strip', 'db-pip', 'is-p2-faith', 'db-ready-dots',
    ];
    const steps: Array<[Sim, readonly string[]]> = [
      [casual, []],
      [sprint, ['sprint-hud', 'ascent-ghost']],
      [coop, ['coop-owner-badge']],
      [auditor, ['coop-owner-badge', 'auditor-banner', 'auditor-tray']],
      [friend, ['coop-owner-badge', 'auditor-banner', 'friend-tray', 'friend-sun-pull']],
      [race, ['coop-owner-badge', 'db-race-strip', 'db-pip', 'is-p2-faith', 'db-ready-dots']],
      [casual, []],
    ];
    for (const [sim, visible] of steps) {
      hud.reset(sim);
      hud.update(sim, renderer);
      const nodes = descendants(container);
      for (const cls of modeClasses) {
        const matches = nodes.filter((node) => node.classList.contains(cls));
        assert.ok(matches.length, `expected .${cls} to be mounted`);
        for (const node of matches) {
          assert.equal(isVisible(node), visible.includes(cls), `${sim.modeId} visibility for .${cls}`);
        }
      }
      const banner = byClass(container, 'auditor-banner');
      assert.equal(banner.classList.contains('is-friend-mode'), sim === friend);
      for (const node of nodes.filter((el) => el.classList.contains('is-p2-team'))) {
        assert.equal(node.classList.contains('show'), sim === race, `${sim.modeId} P2 overhead cue`);
      }
    }

    // Power decorations and shared chrome preserve their original parents and sibling order.
    const root = byClass(container, 'hud');
    const raceStrip = byClass(container, 'db-race-strip');
    const banner = byClass(container, 'auditor-banner');
    const route = byClass(container, 'route');
    assert.equal(raceStrip.parentNode, root);
    assert.equal(root.children[root.children.indexOf(raceStrip) + 1], banner);
    assert.equal(root.children[root.children.indexOf(banner) + 1], route);
    const badge = byClass(container, 'coop-owner-badge');
    const dots = byClass(container, 'db-ready-dots');
    const slot = badge.parentNode!;
    assert.equal(dots.parentNode, slot);
    assert.equal(slot.children[slot.children.indexOf(badge) + 1], dots);
  });
});

test('campaign Form 27B keeps its suspension label when leaving a PvP jam', () => {
  const auditor = makeSim({ auditorShift, loadout: ['gust', 'earth', 'boulder'] });
  const casual = new Sim({ levelId: 'mt-audacity', seed: SEED, loadout: auditor.loadout });
  auditor.auditor!.form27BJammed = { kind: 'earth', until: 2000 };
  auditor.powers.jam('earth', 2000);
  casual.audacity!.auditor.form27B = { kind: 'earth', until: 3000 };
  casual.powers.suspend('earth', 3000);

  withFakeDom(() => {
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    hud.reset(auditor);
    hud.update(auditor, renderer);

    const earth = descendants(container).find((node) => node.dataset.powerSlot === 'earth')!;
    assert.ok(earth.classList.contains('is-auditor-27b'));
    assert.ok(earth.dataset.suspendLabel);

    hud.reset(casual);
    hud.update(casual, renderer);
    assert.ok(casual.powers.isSuspended('earth'));
    assert.equal(earth.classList.contains('is-auditor-27b'), false);
    assert.ok(earth.classList.contains('is-form27b'));
    assert.ok(earth.classList.contains('is-suspended'));
    assert.ok(earth.dataset.suspendLabel);

    casual.now = 3001;
    hud.update(casual, renderer);
    assert.equal(earth.classList.contains('is-suspended'), false);
    assert.equal(earth.classList.contains('is-form27b'), false);
    assert.equal(earth.dataset.suspendLabel, undefined);
  });
});

test('a legacy Sprint traversal can show its HUD alongside a Local MP overlay', () => {
  const sim = makeSim({ mode: 'sprint', coop: { ruleset: 'shared' } });
  withFakeDom(() => {
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    hud.reset(sim);
    hud.update(sim, renderer);
    assert.ok(isVisible(byClass(container, 'sprint-hud')));
    assert.ok(isVisible(byClass(container, 'coop-owner-badge')));
  });
});

test('switching between shared-banner modes clears stale banner copy before the first update', () => {
  const auditor = makeSim({ auditorShift });
  const friend = makeSim({ friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'full', round: 1 } });
  withFakeDom(() => {
    const container = new FakeElement('div');
    const hud = new Hud(container as unknown as HTMLElement);
    const banner = byClass(container, 'auditor-banner');

    hud.reset(friend);
    hud.update(friend, renderer);
    assert.match(banner.textContent, /GARY/);

    hud.reset(auditor);
    assert.equal(banner.textContent, '', 'stale Friend banner text must not flash after reset to Auditor');

    hud.update(auditor, renderer);
    assert.match(banner.textContent, /AUDITOR/);

    hud.reset(friend);
    assert.equal(banner.textContent, '', 'stale Auditor banner text must not flash after reset to Friend');
  });
});

test('elBefore appends cleanly when sibling is missing without reordering existing children', () => {
  withFakeDom(() => {
    const parent = new FakeElement('div');
    const a = new FakeElement('span');
    const b = new FakeElement('span');
    const detached = new FakeElement('span');
    parent.append(a, b);
    const inserted = elBefore(
      'div',
      'late-overlay',
      parent as unknown as HTMLElement,
      detached as unknown as HTMLElement,
    ) as unknown as FakeElement;
    assert.deepEqual(parent.children, [a, b, inserted]);
  });
});

test('Core HUD leaves built-in mode state and art to its plugins', () => {
  const core = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
  const modeState = 'coop|auditorShift|auditor|friendMode|friend|doubleBooking';
  assert.doesNotMatch(core, new RegExp(String.raw`\bsim\s*(?:\?\.|\.)\s*(?:${modeState})\b`));
  assert.doesNotMatch(core, new RegExp(String.raw`\bsim\s*(?:\?\.)?\s*\[\s*['"](?:${modeState})['"]\s*\]`));
  assert.doesNotMatch(core, /\bauditorIcon\b/);
});

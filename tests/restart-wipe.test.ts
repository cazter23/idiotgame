import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerHooks } from 'node:module';
import { FakeElement, installFakeDom, type FakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

interface FakeTimers {
  advance(ms: number): void;
}

function installFakeTimers(dom: FakeDom): FakeTimers {
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { fn: () => void; at: number }>();
  dom.window.setTimeout = (fn: () => void, ms = 0) => {
    const id = nextId++;
    timers.set(id, { fn, at: now + (ms || 0) });
    return id;
  };
  dom.window.clearTimeout = (id?: number) => {
    if (id !== undefined) timers.delete(id);
  };
  return {
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        let next: [number, { fn: () => void; at: number }] | undefined;
        for (const entry of timers) {
          if (entry[1].at > target) continue;
          if (!next || entry[1].at < next[1].at || (entry[1].at === next[1].at && entry[0] < next[0])) {
            next = entry;
          }
        }
        if (!next) break;
        const [id, timer] = next;
        timers.delete(id);
        now = timer.at;
        timer.fn();
      }
      now = target;
    },
  };
}

async function setup(reduced = false) {
  const dom = installFakeDom();
  const timers = installFakeTimers(dom);
  const { RestartWipe } = await import('../src/ui/restart-wipe');
  const parent = new FakeElement('div');
  const wipe = new RestartWipe(parent as unknown as HTMLElement, () => reduced);
  const root = parent.children.find((child) => child.classList.contains('restart-wipe'));
  assert.ok(root, 'missing .restart-wipe overlay');
  return { dom, timers, parent, wipe, root };
}

test('restart wipe covers, holds, swaps as reveal starts, and clears active classes', async () => {
  const { dom, timers, wipe, root } = await setup();
  try {
    const calls: string[] = [];
    let coveringAtSwap: boolean | null = null;
    wipe.run(
      () => {
        calls.push('swap');
        coveringAtSwap = wipe.covering;
      },
      () => {
        calls.push('done');
      },
    );
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-covering'), true);
    assert.equal(root.classList.contains('is-holding'), false);
    assert.equal(root.classList.contains('is-revealing'), false);

    timers.advance(169);
    assert.deepEqual(calls, []);
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-covering'), true);

    timers.advance(1);
    assert.deepEqual(calls, []);
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-covering'), false);
    assert.equal(root.classList.contains('is-holding'), true);
    assert.equal(root.classList.contains('is-revealing'), false);

    timers.advance(44);
    assert.deepEqual(calls, []);
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-holding'), true);

    timers.advance(1);
    assert.deepEqual(calls, ['swap']);
    assert.equal(coveringAtSwap, false);
    assert.equal(wipe.covering, false);
    assert.equal(root.classList.contains('is-holding'), false);
    assert.equal(root.classList.contains('is-revealing'), true);

    timers.advance(229);
    assert.deepEqual(calls, ['swap']);
    timers.advance(1);
    assert.deepEqual(calls, ['swap', 'done']);
    assert.equal(root.classList.contains('is-covering'), false);
    assert.equal(root.classList.contains('is-holding'), false);
    assert.equal(root.classList.contains('is-revealing'), false);
    assert.equal(root.classList.contains('is-reduced'), false);
  } finally {
    dom.restore();
  }
});

test('rapid re-run mid-cover and mid-hold cancels previous transition and swaps latest only once', async () => {
  const { dom, timers, wipe, root } = await setup();
  try {
    let firstSwaps = 0;
    let secondSwaps = 0;
    let thirdSwaps = 0;
    let firstDone = 0;
    let secondDone = 0;
    let thirdDone = 0;
    wipe.run(() => firstSwaps++, () => firstDone++);
    timers.advance(40);
    wipe.run(() => secondSwaps++, () => secondDone++);

    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-covering'), true);
    timers.advance(169);
    assert.equal(firstSwaps, 0);
    assert.equal(secondSwaps, 0);
    timers.advance(1);
    assert.equal(root.classList.contains('is-holding'), true);
    assert.equal(firstSwaps, 0);
    assert.equal(secondSwaps, 0);

    // Re-run mid-hold: restarts at cover and never fires the stale swap.
    timers.advance(20);
    wipe.run(() => thirdSwaps++, () => thirdDone++);
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-covering'), true);
    assert.equal(root.classList.contains('is-holding'), false);

    timers.advance(169);
    assert.equal(secondSwaps, 0);
    assert.equal(thirdSwaps, 0);
    timers.advance(1);
    assert.equal(root.classList.contains('is-holding'), true);
    timers.advance(45);
    assert.equal(firstSwaps, 0);
    assert.equal(secondSwaps, 0);
    assert.equal(thirdSwaps, 1);
    assert.equal(root.classList.contains('is-revealing'), true);

    timers.advance(230);
    assert.equal(firstDone, 0);
    assert.equal(secondDone, 0);
    assert.equal(thirdDone, 1);
    assert.equal(root.classList.contains('is-revealing'), false);
    assert.equal(root.classList.contains('is-covering'), false);
  } finally {
    dom.restore();
  }
});

test('cancel aborts cover, hold, and reveal phases without firing swaps or done callbacks', async () => {
  const { dom, timers, wipe, root } = await setup();
  try {
    let swaps = 0;
    let done = 0;
    wipe.run(() => swaps++, () => done++);
    timers.advance(40);
    wipe.cancel();
    assert.equal(wipe.covering, false);
    assert.equal(root.classList.contains('is-covering'), false);
    assert.equal(root.classList.contains('is-holding'), false);
    assert.equal(root.classList.contains('is-revealing'), false);
    timers.advance(500);
    assert.equal(swaps, 0);
    assert.equal(done, 0);

    // Mid-hold cancel: still no swap or reveal.
    wipe.run(() => swaps++, () => done++);
    timers.advance(170 + 20);
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-holding'), true);
    wipe.cancel();
    assert.equal(wipe.covering, false);
    assert.equal(root.classList.contains('is-holding'), false);
    timers.advance(500);
    assert.equal(swaps, 0);
    assert.equal(done, 0);

    // Mid-reveal cancel: swap already fired, done must not.
    wipe.run(() => swaps++, () => done++);
    timers.advance(170 + 45);
    assert.equal(swaps, 1);
    assert.equal(root.classList.contains('is-revealing'), true);
    wipe.cancel();
    assert.equal(root.classList.contains('is-revealing'), false);
    timers.advance(500);
    assert.equal(done, 0);
  } finally {
    dom.restore();
  }
});

test('reduced motion uses the opacity fallback class with 90/20/120ms timing and still completes', async () => {
  const { dom, timers, wipe, root } = await setup(true);
  try {
    const calls: string[] = [];
    wipe.run(
      () => {
        calls.push('swap');
      },
      () => {
        calls.push('done');
      },
    );
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-reduced'), true);
    assert.equal(root.classList.contains('is-covering'), true);

    timers.advance(89);
    assert.deepEqual(calls, []);
    timers.advance(1);
    assert.deepEqual(calls, []);
    assert.equal(wipe.covering, true);
    assert.equal(root.classList.contains('is-holding'), true);

    timers.advance(19);
    assert.deepEqual(calls, []);
    timers.advance(1);
    assert.deepEqual(calls, ['swap']);
    assert.equal(wipe.covering, false);
    assert.equal(root.classList.contains('is-revealing'), true);

    timers.advance(119);
    assert.deepEqual(calls, ['swap']);
    timers.advance(1);
    assert.deepEqual(calls, ['swap', 'done']);
    assert.equal(root.classList.contains('is-reduced'), false);
    assert.equal(root.classList.contains('is-revealing'), false);
    assert.equal(root.classList.contains('is-covering'), false);
  } finally {
    dom.restore();
  }
});

test('a throwing onSwap cancels the overlay cleanly instead of leaving it stuck visible', async () => {
  const { dom, timers, wipe, root } = await setup();
  try {
    let done = 0;
    wipe.run(
      () => {
        throw new Error('boom');
      },
      () => {
        done++;
      },
    );
    assert.throws(() => timers.advance(170 + 45), /boom/);
    assert.equal(wipe.covering, false);
    assert.equal(root.classList.contains('is-covering'), false);
    assert.equal(root.classList.contains('is-holding'), false);
    assert.equal(root.classList.contains('is-revealing'), false);
    assert.equal(root.classList.contains('is-reduced'), false);
    timers.advance(500);
    assert.equal(done, 0);
  } finally {
    dom.restore();
  }
});

test('restart-wipe.css uses a warm dusk opacity fade without slab borders and shields cover/hold clicks', () => {
  const css = readFileSync(resolve('src/ui/restart-wipe.css'), 'utf8');
  assert.match(
    css,
    /#game\.reduced-motion\s+\.restart-wipe\.is-reduced\.is-covering[\s\S]*animation:[^;]*!important/,
    'reduced-motion cover fade must override #game.reduced-motion * animation: none !important',
  );
  assert.match(
    css,
    /#game\.reduced-motion\s+\.restart-wipe\.is-reduced\.is-revealing[\s\S]*animation:[^;]*!important/,
    'reduced-motion reveal fade must override #game.reduced-motion * animation: none !important',
  );
  assert.match(css, /\.restart-wipe\s*\{[^}]*pointer-events:\s*none;/);
  assert.match(css, /\.restart-wipe\.is-covering\s*\{[^}]*pointer-events:\s*auto;/);
  assert.match(css, /\.restart-wipe\.is-holding\s*\{[^}]*pointer-events:\s*auto;/);
  assert.match(css, /\.restart-wipe\s*\{[^}]*radial-gradient\(ellipse at 50% 44%/);
  assert.match(css, /\.restart-wipe\s*\{[^}]*inset 0 0 110px/);
  assert.doesNotMatch(css, /\.restart-wipe::before/);
  assert.doesNotMatch(css, /12px\s+solid/);
  assert.doesNotMatch(css, /backdrop-filter/);
  assert.doesNotMatch(
    css,
    /\.restart-wipe\.is-reduced\s*\{[^}]*opacity:\s*0/,
    '.restart-wipe.is-reduced must not re-declare opacity: 0 after .is-holding (causes a 20ms transparent flash in reduced motion)',
  );
  assert.match(css, /170ms/);
  assert.match(css, /230ms/);
  assert.match(css, /90ms/);
  assert.match(css, /120ms/);
});

test('Pause.resume(true) suppresses duplicate cues and Try Official delegates its start cue to onSwitchOfficial', async () => {
  const dom = installFakeDom();
  try {
    const [{ Pause }, { SettingsStore }, { Sim }] = await Promise.all([
      import('../src/ui/pause'),
      import('../src/ui/settings'),
      import('../src/sim/sim'),
    ]);
    const sim = new Sim({ levelId: 'tutorial', mode: 'sprint' });
    const settings = new SettingsStore(false);
    const container = new FakeElement('div');
    const cues: string[] = [];
    let switched = 0;
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      settings,
      {
        onCue: (cue) => cues.push(cue),
        onChange: () => {},
        tuning: false,
        onRestart: () => {},
        onSwitchOfficial: () => {
          switched++;
        },
        onNextLevel: () => {},
        onTitle: () => {},
      },
      false,
    );

    const byClass = (cls: string): FakeElement => {
      const stack: FakeElement[] = [container];
      while (stack.length) {
        const node = stack.pop()!;
        if (node.classList.contains(cls)) return node;
        stack.push(...node.children);
      }
      throw new Error(`missing .${cls}`);
    };

    // Open pause menu (plays 'paper'), then silent resume plays nothing.
    const pauseBtn = byClass('pause-btn');
    pauseBtn.click();
    assert.deepEqual(cues, ['paper']);
    cues.length = 0;

    pause.resume(true);
    assert.equal(pause.paused, false);
    assert.deepEqual(cues, []);

    // Open pause menu again and click Try Official: Pause must not fire a redundant 'start' cue
    // when onSwitchOfficial handles the restart cue.
    pauseBtn.click();
    cues.length = 0;
    const officialBtn = byClass('pause-official-cta');
    officialBtn.click();
    assert.equal(switched, 1);
    assert.deepEqual(cues, []);
  } finally {
    dom.restore();
  }
});

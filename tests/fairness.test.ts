// Fairness: every hazard has to give the player a real chance. Gary's "?" is the warning, and there
// must be time to react between it and his death. Tune freely, but keep these passing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim';

/** The least time a player gets between Gary's "?" and his death, left alone. */
const MIN_WINDOW_MS = 1200;

const HAZARDS: [string, number][] = [
  ['the pond', 650],
  ['the bear', 1700],
  ['the chasm', 2450],
  ['the boulder slope', 3100],
  ['the storm cloud on the ridge', 4380],
];

const MT_BLUNDER_HAZARDS: [string, number][] = [
  ['Twin Ponds (Pond 1)', 520],
  ['Twin Ponds (Pond 2)', 1080],
  ['Honey & Bears (Beehive + Bear)', 1760],
  ['Double-Span Gorge (Chasm 1)', 2660],
  ['Double-Span Gorge (Chasm 2)', 3060],
  ['Boulder-Chasm Crossing', 3720],
  ['Thunder-Bear Plateau', 5720],
  ['Quarry Chute', 6580],
  ['Frostbite Ice Shelf (Chasm)', 7900],
  ['Summit Spire boulder push', 9520],
  ['Twin-Storm Summit Spire (Storm 1)', 10440],
  ['Twin-Storm Summit Spire (Storm 2)', 10760],
];

for (const [levelId, list] of [
  ['tutorial', HAZARDS],
  ['mt-blunder', MT_BLUNDER_HAZARDS],
] as const) {
  for (const [name, at] of list) for (const extraDumb of [false, true]) {
    test(`[${levelId}] ${extraDumb ? 'Extra Dumb' : 'Standard'} — ${name} gives you at least ${MIN_WINDOW_MS / 1000} s between Gary's "?" and his death`, () => {
      for (const seed of [1, 2, 3]) {
        const sim = new Sim({ levelId, startX: at, seed, modifiers: { extraDumb } });
        let warnedAt = -1;
        let died = false;
        for (let i = 0; i < 60 * 40 && !died; i++) {
          sim.tick();
          if (sim.gary.target && warnedAt < 0) warnedAt = sim.now;
          died = sim.drainEvents().some((e) => e.type === 'death');
        }
        assert.ok(died, `left alone, he should die at ${name} (seed ${seed})`);
        assert.ok(warnedAt >= 0, `he should say "?" before dying (seed ${seed})`);
        const window = sim.now - warnedAt;
        assert.ok(window >= MIN_WINDOW_MS, `only ${(window / 1000).toFixed(2)} s from "?" to death (seed ${seed})`);
      }
    });
  }
}

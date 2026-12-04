// What Gary says, and how his deaths are described. The lines themselves live in src/sim/lines.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GARY } from '../src/sim/config';
import { CAUSES, LINES, SHRINE_NAMES, SUMMIT } from '../src/sim/lines';
import { mountain, run, runUntilDeath, ticks } from './helpers';

/** Every list of Gary's own words. */
function garyLines(): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(LINES);
  return out;
}

test("Gary's lines are lowercase (or SHOUTED), and short enough for a speech bubble", () => {
  for (const line of garyLines()) {
    assert.ok(!/\b[A-Z][a-z]/.test(line), `no Capitalised Words in Gary's lines: "${line}"`);
    assert.ok(line.length <= 30, `too long for a speech bubble: "${line}"`);
  }
});

test('death causes (and the summit line) are deadpan sentences, and only the deaths you caused say "(That was you.)"', () => {
  const yours = Object.values(CAUSES.yours).flat();
  const others = Object.entries(CAUSES)
    .filter(([k]) => k !== 'yours')
    .flatMap(([, v]) => v as string[]);
  for (const c of [...yours, ...others]) assert.match(c, /^[A-Z].*\.\)?$/, `"${c}"`);
  for (const c of yours) assert.ok(c.endsWith('(That was you.)'), `"${c}"`);
  for (const c of others) assert.ok(!c.includes('That was you'), `"${c}"`);
  for (const c of SUMMIT) assert.match(c, /^[A-Z][^()]*\.$/, `summit line: "${c}"`);
});

test('every hazard on the mountain has its own warning shouts and things to yell while chasing it', () => {
  const sim = mountain();
  for (const h of sim.hazards) {
    assert.ok(LINES.lure[h.kind]?.length, `no warning shouts for ${h.kind}`);
    assert.ok(LINES.chase[h.kind]?.length, `nothing to yell chasing ${h.kind}`);
  }
  for (const names of Object.values(SHRINE_NAMES)) assert.ok(names.length >= 3);
});

test('what Gary says never changes what happens', () => {
  const a = mountain(3100, 7);
  const b = mountain(3100, 7);
  b.chatter = () => 0.99; // he says completely different things
  run(a, 40);
  run(b, 40);
  assert.equal(a.gary.x, b.gary.x);
  assert.equal(a.deaths, b.deaths);
  assert.deepEqual(
    a.hazards.map((h) => h.lurePoint().x),
    b.hazards.map((h) => h.lurePoint().x),
  );
});

test('walking along with nothing going on, he chats', () => {
  const was = [GARY.chatterMinMs, GARY.chatterMaxMs];
  GARY.chatterMinMs = 1000;
  GARY.chatterMaxMs = 1500;
  try {
    const sim = mountain(); // base camp: a few quiet seconds before the pond
    const said = new Set<string>();
    run(sim, 5, (s) => {
      said.add(s.gary.speech.text);
      return !!s.gary.target;
    });
    const idle = [...LINES.idle, ...LINES.idleHurt, ...LINES.idleHigh];
    assert.ok([...said].some((t) => idle.includes(t)), `he said: ${[...said].join(' / ')}`);
  } finally {
    [GARY.chatterMinMs, GARY.chatterMaxMs] = was;
  }
});

test('a gentle gust that carries him along gets a thank-you', () => {
  const sim = mountain(300);
  ticks(sim, 90);
  const g = sim.gary;
  sim.powers.gust(g.x - 40, g.y, g.x + 20, g.y - 20); // a small one
  assert.ok(LINES.thanks.gust.includes(g.speech.text), `he said "${g.speech.text}"`);
});

test('he comes back from drowning with something to say about it', () => {
  const sim = mountain(650);
  runUntilDeath(sim, 20);
  run(sim, GARY.respawnMs / 1000 + 0.5, (_s, e) => e.some((x) => x.type === 'respawn'));
  assert.ok(LINES.respawn.drowned.includes(sim.gary.speech.text), `he said "${sim.gary.speech.text}"`);
});

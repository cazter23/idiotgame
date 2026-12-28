import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import Matter from 'matter-js';
import { applyClimbWin, computeClimbStarPayout, emptyCareerState, type ClimbWinSnapshot } from '../src/sim/citations';
import { CHALLENGE, ENERGY, GARY, POWERS } from '../src/sim/config';
import { MODIFIER_KEYS, countActiveModifiers, waiverStarMultiplier } from '../src/sim/modifiers';
import { Sim, type Modifiers } from '../src/sim/sim';
import { resolveGaryPillarContact, type SynergyContext } from '../src/sim/synergies';
import { challengeIcon } from '../src/ui/art';
import { activeChallengeCount, challenges } from '../src/ui/challenges';
import type { Renderer } from '../src/render/renderer';
import { withFakeDom } from './fake-dom';
import { SEED, makeTestLevel, run, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const BONUS_MODIFIERS = ['extraDumb', 'clumsyGod', 'turboGary', 'tightFaith', 'lowGravity'] as const;

function winSnapshot(patch: Partial<ClimbWinSnapshot> = {}): ClimbWinSnapshot {
  return {
    levelId: 'mt-blunder',
    deaths: 1,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: {},
    bestDevotionStreak: 0,
    sprintRecords: {},
    allLevelIds: [],
    ...patch,
  };
}

test('Turbo Gary multiplies walk speed and composes with custom level walkSpeedScale', () => {
  function drive(modifiers: Modifiers, walkSpeedScale?: number) {
    const level = makeTestLevel(walkSpeedScale === undefined ? {} : { rules: { walkSpeedScale } });
    const sim = new Sim({ level, seed: SEED, modifiers });
    ticks(sim, 90);
    return { drive: sim.gary.drive ?? 0, x: sim.gary.x };
  }
  const normal = drive({});
  const turbo = drive({ turboGary: true });
  assert.ok(turbo.drive > normal.drive * 1.35, `expected turbo drive ${turbo.drive} > ${normal.drive}`);
  assert.ok(Math.abs(turbo.drive / normal.drive - CHALLENGE.turboWalkFactor) < 0.01);
  assert.ok(turbo.x > normal.x, 'turbo Gary should cover more ground');

  const custom = drive({}, 1.2);
  const customTurbo = drive({ turboGary: true }, 1.2);
  assert.ok(Math.abs(custom.drive - GARY.walkSpeed * 1.2) < 0.01);
  assert.ok(
    Math.abs(customTurbo.drive / custom.drive - CHALLENGE.turboWalkFactor) < 0.01,
    'level walkSpeedScale and Turbo Gary should stack cleanly',
  );
});

test('Tight Faith caps Faith at 65% at start, across ticks, blessings and respawns', () => {
  const cap = ENERGY.max * CHALLENGE.tightFaithMaxScale;
  const sim = new Sim({ level: makeTestLevel(), seed: SEED, modifiers: { tightFaith: true } });
  assert.ok(Math.abs(sim.powers.energy - cap) < 1e-6, 'constructor starts at the reduced cap');
  assert.ok(Math.abs(sim.powers.energyCap - cap) < 1e-6);

  sim.powers.energy = ENERGY.max;
  ticks(sim, 1);
  assert.ok(sim.powers.energy <= cap + 1e-6, 'tick clamps Faith to the reduced cap');

  sim.powers.energy = 0;
  ticks(sim, 10 * 60);
  assert.ok(Math.abs(sim.powers.energy - cap) < 1e-6, 'full regen stops at the reduced cap');
  sim.powers.bless();
  assert.ok(sim.powers.energy <= cap + 1e-6, 'shrine blessings never exceed the reduced cap');

  sim.killGary('Oops.', 'splat');
  run(sim, 4, (s) => s.gary.alive);
  assert.ok(Math.abs(sim.powers.energy - cap) < 1e-6, 'respawn refills to the reduced cap');

  const composed = new Sim({
    level: makeTestLevel({ rules: { faithMaxScale: 1.25 } }),
    seed: SEED,
    modifiers: { tightFaith: true },
  });
  const composedCap = ENERGY.max * 1.25 * CHALLENGE.tightFaithMaxScale;
  assert.ok(Math.abs(composed.powers.energy - composedCap) < 1e-6, 'level faithMaxScale composes with Tight Faith');
});

test('Low Gravity scales world gravity to 55% and composes with level rules and gravity zones', () => {
  const normal = new Sim({ level: makeTestLevel(), seed: SEED });
  assert.equal(normal.engine.gravity.y, 1);

  const moon = new Sim({ level: makeTestLevel(), seed: SEED, modifiers: { lowGravity: true } });
  assert.ok(Math.abs(moon.engine.gravity.y - CHALLENGE.lowGravityScale) < 1e-9);

  const composed = new Sim({
    level: makeTestLevel({
      rules: { gravityScale: 0.8 },
      gravityZones: [{ x1: -100, x2: 200, yTop: 0, yBottom: 3000, gravityScale: 0.5 }],
    }),
    seed: SEED,
    modifiers: { lowGravity: true },
  });
  const expected = 0.8 * CHALLENGE.lowGravityScale * 0.5;
  assert.ok(Math.abs(composed.engine.gravity.y - expected) < 1e-9, `got ${composed.engine.gravity.y}, expected ${expected}`);
  ticks(composed, 2);
  assert.ok(Math.abs(composed.engine.gravity.y - expected) < 1e-9);
});

test('Clumsy God boosts Nimbus Cloud bounce speed and Earth pillar launch impulse', () => {
  function nimbusBounceSpeed(clumsyGod: boolean) {
    const sim = new Sim({
      level: makeTestLevel(),
      loadout: ['gust', 'nimbus', 'earth'],
      seed: SEED,
      modifiers: { clumsyGod },
    });
    sim.powers.energy = ENERGY.max;
    assert.ok(sim.powers.cast('nimbus', { kind: 'spot', x: 140, y: 1785 }) === undefined);
    for (let i = 0; i < 180; i++) {
      sim.tick();
      for (const event of sim.drainEvents()) {
        if (event.type === 'nimbusBounce' && event.kind === 'gary') {
          return { speed: Math.hypot(sim.gary.body.velocity.x, sim.gary.body.velocity.y), vy: sim.gary.body.velocity.y };
        }
      }
    }
    throw new Error('Gary never bounced on the Nimbus Cloud');
  }
  const normal = nimbusBounceSpeed(false);
  const clumsy = nimbusBounceSpeed(true);
  assert.ok(clumsy.vy < normal.vy, 'Clumsy God should launch Gary higher off Nimbus');
  assert.ok(
    Math.abs(clumsy.vy / normal.vy - CHALLENGE.clumsyNimbusFactor) < 0.05,
    `expected roughly ×${CHALLENGE.clumsyNimbusFactor}, got ${(clumsy.vy / normal.vy).toFixed(3)}`,
  );
  assert.ok(clumsy.speed > normal.speed);

  const sim = new Sim({ level: makeTestLevel(), seed: SEED, modifiers: { clumsyGod: true } });
  const g = sim.gary;
  sim.powers.energy = ENERGY.max;
  const pillarX = 300;
  sim.powers.raiseEarth(pillarX, sim.terrain.heightAt(pillarX) - 180);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  run(sim, 1, () => pillar.phase === 'rise');
  const synCtx = (sim as unknown as { synCtx: SynergyContext }).synCtx;
  g.facing = 1;
  g.surfBrakeGraceUntil = 0;
  g.prevVel = { x: 0, y: 0 };
  Matter.Body.setPosition(g.body, { x: pillarX, y: pillar.body.bounds.min.y - 16 });
  Matter.Body.setVelocity(g.body, { x: 1.2, y: -2.4 });
  resolveGaryPillarContact(synCtx, pillar.body, sim.now, true);
  assert.ok(
    Math.abs(g.body.velocity.y - -POWERS.earth.liftUpVel * CHALLENGE.clumsyEarthFactor) < 1e-6,
    `expected boosted Earth launch ${-POWERS.earth.liftUpVel * CHALLENGE.clumsyEarthFactor}, got ${g.body.velocity.y}`,
  );
});

test('any bonus modifier disqualifies Official Sprint while clean Iron Gary remains official', () => {
  function sprintRun(modifiers: Modifiers) {
    return new Sim({ level: makeTestLevel(), mode: 'sprint', seed: SEED, modifiers });
  }
  const official = sprintRun({ ironGary: true });
  assert.equal(official.officialSprint, true);
  assert.equal(official.isOfficialSprint, true);
  assert.equal(sprintRun({}).officialSprint, false);

  for (const bonus of BONUS_MODIFIERS) {
    const sim = sprintRun({ ironGary: true, [bonus]: true });
    assert.equal(sim.officialSprint, false, `${bonus} should disqualify Official Sprint`);
    assert.equal(sim.isOfficialSprint, false, `${bonus} should disqualify isOfficialSprint`);
    assert.equal(sim.exportSprintReplay(1), null);
  }
  const stacked = sprintRun({ ironGary: true, extraDumb: true, turboGary: true, lowGravity: true });
  assert.equal(stacked.officialSprint, false);
});

test('Waiver Gold Star multiplier scales +25% per active waiver up to ×2.50 for all 6', () => {
  assert.equal(countActiveModifiers({}), 0);
  assert.equal(countActiveModifiers({ ironGary: true, turboGary: true }, true), 1);
  assert.equal(countActiveModifiers({ ironGary: true, turboGary: true, tightFaith: true }), 3);
  assert.equal(waiverStarMultiplier({}), 1);
  assert.equal(waiverStarMultiplier({ ironGary: true }), 1.25);
  assert.equal(
    waiverStarMultiplier(Object.fromEntries(MODIFIER_KEYS.map((key) => [key, true]))),
    2.5,
  );

  const state = { ...emptyCareerState(), firstClearsPaid: ['mt-blunder'] };
  for (let count = 1; count <= MODIFIER_KEYS.length; count++) {
    const modifiers = Object.fromEntries(
      MODIFIER_KEYS.slice(0, count).map((key) => [key, true]),
    ) as Modifiers;
    const payout = computeClimbStarPayout(state, winSnapshot({ modifiers }));
    const multiplier = 1 + count * 0.25;
    const expectedBonus = Math.round(40 * (multiplier - 1));
    const item = payout.items.find((entry) => entry.label === `Waiver Multiplier ×${multiplier.toFixed(2)}`);
    assert.ok(item, `missing multiplier line item for ${count} waivers`);
    assert.equal(item.stars, expectedBonus);
    assert.equal(payout.total, 40 + expectedBonus, `total should scale for ${count} waivers`);
  }

  // Waiver Signed counts clears using any of the six modifiers, including the new ones.
  let career = emptyCareerState();
  for (const modifier of ['turboGary', 'tightFaith', 'lowGravity'] as const) {
    const result = applyClimbWin(
      career,
      winSnapshot({ levelId: 'tutorial', modifiers: { [modifier]: true } }),
    );
    career = result.state;
    if (modifier === 'lowGravity') {
      assert.ok(result.newlyUnlocked.includes('waiver-signed'), 'third waiver of any kind unlocks Waiver Signed');
    }
  }
});

test('all 6 challenge entries expose matching names, compact copy and non-empty custom SVGs', () => {
  assert.equal(challenges.length, 6);
  assert.deepEqual(challenges.map(([key]) => key), [...MODIFIER_KEYS]);
  for (const [key, name, description] of challenges) {
    assert.ok(name.length > 0);
    assert.ok(description.length > 0 && description.length <= 90, `${key} copy should stay compact`);
    assert.equal(activeChallengeCount({ [key]: true }), 1);
    const svg = challengeIcon(key);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.match(svg, /viewBox="0 0 40 40"/);
    assert.match(svg, /#141a32/);
    assert.ok(svg.length > 250);
  }
  assert.equal(new Set(challenges.map(([key]) => challengeIcon(key))).size, 6);
});

test('HUD displays the Tight Faith budget-cut cap bar and updates aria-valuemax', async () => {
  const { Hud } = await import('../src/ui/hud');
  const findByClass = (root: HTMLElement, cls: string): HTMLElement | null => {
    if (root.classList?.contains(cls)) return root;
    for (const child of Array.from(root.children ?? [])) {
      const hit = findByClass(child as HTMLElement, cls);
      if (hit) return hit;
    }
    return null;
  };
  withFakeDom(({ document }) => {
    const parent = document.createElement('div') as unknown as HTMLElement;
    const hud = new Hud(parent);
    const stubRenderer = {
      worldToScreen: () => ({ x: 0, y: 0 }),
      garyHeadScreen: () => ({ x: 0, y: 0 }),
      ghostProgress: () => null,
    } as unknown as Renderer;

    const normal = new Sim({ level: makeTestLevel(), seed: SEED });
    hud.update(normal, stubRenderer);
    const faith = findByClass(parent, 'faith');
    const cap = findByClass(parent, 'faith-cap');
    assert.ok(faith && cap);
    assert.equal(faith.getAttribute('aria-valuemax'), String(ENERGY.max));
    assert.equal(cap.hidden, true);

    const tight = new Sim({ level: makeTestLevel(), seed: SEED, modifiers: { tightFaith: true } });
    hud.update(tight, stubRenderer);
    assert.equal(faith.getAttribute('aria-valuemax'), String(Math.round(ENERGY.max * CHALLENGE.tightFaithMaxScale)));
    assert.equal(cap.hidden, false);
    assert.equal(cap.style.left, `${CHALLENGE.tightFaithMaxScale * 100}%`);
    assert.equal(cap.style.width, `${(1 - CHALLENGE.tightFaithMaxScale) * 100}%`);
  });
});

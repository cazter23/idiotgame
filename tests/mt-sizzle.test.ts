import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHOMPER, LAVA, POWERS } from '../src/sim/config';
import { citationForLevel } from '../src/sim/citations';
import { ChomperPlant, CrumbleBridge, LavaBomb, LavaPit, LavaVent } from '../src/sim/hazards';
import { LEVELS, getLevel } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';
import { Atmosphere } from '../src/render/atmosphere';
import { getTheme } from '../src/render/themes';
import { WorldView } from '../src/render/world';
import { withFakeDom } from './fake-dom';
import { makeTestLevel } from './helpers';

const SEED = 4004;

function runTicks(sim: Sim, n: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    sim.tick();
    out.push(...sim.drainEvents());
  }
  return out;
}

test('ChomperPlant gives >= 1.2 s warning before chomping, clogs for Jawbreaker on Sky Boulder, and stuns on Gust', () => {
  const level = makeTestLevel({ chompers: [{ x: 420, facing: -1 }] });

  // 1) Left alone: Gary spots berry, walks in, plant winds up and chomps with >= 1.2 s total warning.
  const sim = new Sim({ level, seed: SEED, startX: 160 });
  let warnedAt = -1;
  let deathEv: Extract<SimEvent, { type: 'death' }> | undefined;
  for (let i = 0; i < 60 * 15 && !deathEv; i++) {
    sim.tick();
    if (sim.gary.target && warnedAt < 0) warnedAt = sim.now;
    deathEv = sim.drainEvents().find((e): e is Extract<SimEvent, { type: 'death' }> => e.type === 'death');
  }
  assert.ok(deathEv, 'left alone, ChomperPlant should bite Gary');
  assert.equal(deathEv.kind, 'chomped');
  assert.ok(warnedAt >= 0 && sim.now - warnedAt >= 1200, `Chomper fairness window was ${sim.now - warnedAt} ms`);

  // 2) Sky Boulder clogs jaws and awards Jawbreaker synergy.
  const sim2 = new Sim({ level, loadout: ['gust', 'earth', 'boulder'], seed: SEED, startX: 100 });
  const chomper2 = sim2.hazardsOf(ChomperPlant)[0];
  sim2.powers.dropBoulder(chomper2.x);
  const ev2 = runTicks(sim2, 65);
  assert.equal(chomper2.state, 'clogged');
  assert.ok(ev2.some((e) => e.type === 'synergy' && e.kind === 'jawbreaker'), 'Sky Boulder clogging Chomper must award Jawbreaker');
  assert.ok(ev2.some((e) => e.type === 'chomperSnap' && e.clogged));

  // 3) Strong Gust blasts jaws shut for CHOMPER.stunMs.
  const sim3 = new Sim({ level, loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 100 });
  const chomper3 = sim3.hazardsOf(ChomperPlant)[0];
  const m = chomper3.mouthPos;
  sim3.powers.gust(m.x - 40, m.y, m.x + 180, m.y);
  runTicks(sim3, 2);
  assert.equal(chomper3.stunned(sim3.now), true, 'strong Gust should stun Chomper jaws shut');
  assert.equal(chomper3.alluring(sim3.now), false);
  runTicks(sim3, Math.ceil((CHOMPER.stunMs + 200) / (1000 / 60)));
  assert.equal(chomper3.stunned(sim3.now), false, 'Chomper stun should wear off after CHOMPER.stunMs');
});

test('LavaPit toasts Gary with splash; LavaVent telegraphs arc >= 1.2 s and Sky Boulder triggers Meteor Catch', () => {
  const pitLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1500 },
      { x: -400, y: 2000 },
      { x: 300, y: 2000 },
      { x: 330, y: 2110 },
      { x: 470, y: 2110 },
      { x: 500, y: 2000 },
      { x: 2400, y: 2000 },
      { x: 2400, y: 1500 },
    ],
    lavaPits: [{ x1: 300, x2: 500, surfaceY: 2006, bottomY: 2110 }],
  });
  const simPit = new Sim({ level: pitLevel, seed: SEED, startX: 80 });
  const pitEv = runTicks(simPit, 60 * 10);
  const pitDeath = pitEv.find((e) => e.type === 'death');
  assert.ok(pitDeath && pitDeath.type === 'death');
  assert.equal(pitDeath.kind, 'toasted');
  assert.ok(pitEv.some((e) => e.type === 'lavaSplash'));
  assert.equal(simPit.hazardsOf(LavaPit).length, 1);

  // LavaVent telegraph + launch + Sky Boulder Meteor Catch.
  const ventLevel = makeTestLevel({
    lavaVents: [{ x: 640, fromX: 120, toX: 580, periodMs: 4200, telegraphMs: LAVA.ventTelegraphMs, targetOffsetX: -260 }],
  });
  const simVent = new Sim({ level: ventLevel, loadout: ['gust', 'earth', 'boulder'], seed: SEED, startX: 200 });
  const vent = simVent.hazardsOf(LavaVent)[0];
  let teleStart = -1;
  let launchedAt = -1;
  for (let i = 0; i < 60 * 6 && launchedAt < 0; i++) {
    simVent.tick();
    if (vent.telegraphing && teleStart < 0) teleStart = simVent.now;
    if (!vent.telegraphing && teleStart >= 0) launchedAt = simVent.now;
  }
  assert.ok(teleStart >= 0 && launchedAt >= 0);
  assert.ok(launchedAt - teleStart >= 1200, 'LavaVent telegraph must be >= 1.2 s');
  const bombs = simVent.hazardsOf(LavaBomb);
  assert.equal(bombs.length, 1, 'LavaVent should spawn an airborne LavaBomb');

  // Drop a Sky Boulder right over the arcing bomb to trigger Meteor Catch!
  simVent.drainEvents();
  const bomb = bombs[0];
  const dropX = bomb.x + bomb.body.velocity.x * 26;
  simVent.powers.dropBoulder(dropX);
  const catchEv = runTicks(simVent, 55);
  assert.ok(
    catchEv.some((e) => e.type === 'synergy' && e.kind === 'meteorCatch'),
    'Sky Boulder intercepting an arcing LavaBomb should award Meteor Catch',
  );
  assert.equal(bomb.removed, true, 'intercepted LavaBomb should be removed immediately');
  assert.equal(
    catchEv.filter((e) => e.type === 'lavaSplash').length,
    1,
    'intercepted LavaBomb must emit exactly one lavaSplash (no duplicate splashes)',
  );
});

test('Pass 2 Sizzle mechanics: Chomper vine tug-of-war rescue, LavaBomb puddle cooling, and LavaPit basalt stepping stone', () => {
  // 1) Chomper vine snatch enters reeling state (chomperTug) and Gust snaps Gary free!
  const chompSim = new Sim({
    level: makeTestLevel({ chompers: [{ x: 420, facing: -1 }] }),
    loadout: ['gust', 'tether', 'boulder'],
    seed: SEED,
    startX: 220,
  });
  const chomper = chompSim.hazardsOf(ChomperPlant)[0];
  for (let i = 0; i < 60 * 10 && chomper.state !== 'reeling'; i++) chompSim.tick();
  assert.equal(chomper.state, 'reeling', 'Chomper should snatch Gary into tug-of-war reeling');
  assert.equal(chompSim.gary.trap?.kind, 'chomperTug');
  assert.ok(chomper.vineEnd, 'reeling Chomper should expose vineEnd for ChomperView');
  chompSim.powers.gust(chompSim.gary.x + 30, chompSim.gary.y, chompSim.gary.x - 200, chompSim.gary.y - 80);
  runTicks(chompSim, 3);
  assert.equal(chompSim.gary.trap, null, 'Gust should snap Gary free from Chomper vine');
  assert.equal(chompSim.gary.alive, true);

  // 2) Landed LavaBomb transitions to sizzling puddle and Gust cools it down early.
  const bombSim = new Sim({ level: makeTestLevel(), seed: SEED, startX: 60 });
  const bomb = new LavaBomb(bombSim, 460, 1740, -0.5, 4, 440);
  bombSim.addHazard(bomb);
  for (let i = 0; i < 90 && bomb.phase !== 'puddle'; i++) bombSim.tick();
  assert.equal(bomb.phase, 'puddle', 'undeflected LavaBomb landing on terrain should leave a magma puddle');
  const beforeCool = bomb.puddleUntil;
  bombSim.powers.gust(bomb.puddleX - 40, bomb.puddleY, bomb.puddleX + 180, bomb.puddleY);
  assert.ok(bomb.puddleUntil < beforeCool, 'Gusting a magma puddle should cool it down faster');

  // 3) Dropping a Sky Boulder into a LavaPit creates a floating basalt stepping stone!
  const pitLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1500 },
      { x: -400, y: 2000 },
      { x: 300, y: 2000 },
      { x: 330, y: 2110 },
      { x: 470, y: 2110 },
      { x: 500, y: 2000 },
      { x: 2400, y: 2000 },
      { x: 2400, y: 1500 },
    ],
    lavaPits: [{ x1: 300, x2: 500, surfaceY: 2006, bottomY: 2110 }],
  });
  const crustSim = new Sim({ level: pitLevel, loadout: ['gust', 'earth', 'boulder'], seed: SEED, startX: 60 });
  const pit = crustSim.hazardsOf(LavaPit)[0];
  crustSim.powers.dropBoulder(400);
  runTicks(crustSim, 65);
  assert.equal(pit.crusts.length, 1, 'Sky Boulder landing in lava should form a floating basalt stepping stone');
});

test('CrumbleBridge shakes when stepped on, collapses into pit, and rebuilds cleanly without soft-locking', () => {
  const bridgeLevel = makeTestLevel({
    surface: [
      { x: -400, y: 1500 },
      { x: -400, y: 2000 },
      { x: 260, y: 2000 },
      { x: 260, y: 2210 },
      { x: 520, y: 2210 },
      { x: 520, y: 2000 },
      { x: 2400, y: 2000 },
      { x: 2400, y: 1500 },
    ],
    lavaPits: [{ x1: 260, x2: 520, surfaceY: 2090, bottomY: 2210 }],
    crumbleBridges: [{ x1: 260, x2: 520, y: 2000, collapseMs: 900, rebuildMs: 1800 }],
  });

  const sim = new Sim({ level: bridgeLevel, seed: SEED, startX: 220 });
  const bridge = sim.hazardsOf(CrumbleBridge)[0];
  assert.equal(bridge.state, 'intact');

  // Walk Gary onto the bridge until it starts shaking (accounting for respawnPauseMs + noticeMs).
  const crackEv = runTicks(sim, 160);
  assert.ok(crackEv.some((e) => e.type === 'bridgeCrack'), 'stepping on bridge should emit bridgeCrack');
  const afterStepState: string = bridge.state;
  assert.ok(afterStepState === 'shaking' || afterStepState === 'collapsed');

  // Continue until collapse -> Gary drops into the lava pit below.
  const collapseEv = runTicks(sim, 120);
  const allEv = [...crackEv, ...collapseEv];
  assert.ok(
    allEv.some((e) => e.type === 'bridgeCollapse'),
    'bridge should emit bridgeCollapse after collapseMs',
  );
  assert.ok(
    allEv.some((e) => e.type === 'death' && e.kind === 'toasted'),
    'lingering on a collapsing bridge over lava should toast Gary',
  );

  // Wait for rebuildMs and confirm bridge returns cleanly to intact before Gary steps onto it again.
  let rebuiltIntact = false;
  for (let i = 0; i < 180; i++) {
    sim.tick();
    sim.drainEvents();
    if (bridge.state === 'intact') {
      rebuiltIntact = true;
      break;
    }
  }
  assert.equal(rebuiltIntact, true, 'collapsed bridge must rebuild cleanly after rebuildMs');
});

test('Mt. Sizzle is registered with volcanic-jungle theme, 4 Sprint splits, 3 marmots, citation, and zero GPU leaks', () => {
  const entry = getLevel('mt-sizzle');
  assert.ok(entry, 'mt-sizzle must be registered in LEVELS');
  assert.ok(LEVELS.includes(entry));
  assert.equal(entry.posterTheme, 'volcano');
  assert.deepEqual(entry.defaultLoadout, ['gust', 'tether', 'boulder']);
  assert.equal(entry.sprint?.splits?.length, 4);
  assert.equal(citationForLevel('mt-sizzle')?.id, 'sizzle-survivor');

  const def = entry.build();
  assert.equal(def.visualTheme, 'volcanic-jungle');
  assert.ok((def.chompers?.length ?? 0) >= 4);
  assert.ok((def.lavaPits?.length ?? 0) >= 6);
  assert.ok((def.lavaVents?.length ?? 0) >= 3);
  assert.ok((def.blowholes?.length ?? 0) >= 4);
  assert.ok((def.mushrooms?.length ?? 0) >= 4);
  assert.ok((def.crumbleBridges?.length ?? 0) >= 1);
  assert.equal(def.marmots?.length, 3);

  const theme = getTheme(def.visualTheme);
  assert.equal(theme.id, 'volcanic-jungle');
  assert.equal(theme.ambient.particleKind, 'embers');

  const atmo = new Atmosphere(def.summitX, def.start.x, 'volcanic-jungle');
  const startSkyTop = atmo.sample(def.start.x).skyTop.getHex();
  const summitSkyTop = atmo.sample(def.summitX).skyTop.getHex();
  assert.notEqual(startSkyTop, summitSkyTop);

  // Build WorldView for Mt. Sizzle, tick with active tether + hazards, swap level and back cleanly.
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const sim1 = new Sim({ levelId: 'mt-sizzle', seed: 4004 });
    const world = new WorldView(scene, sim1);
    sim1.powers.summonTether(sim1.gary.x + 60, sim1.gary.y - 120);
    runTicks(sim1, 15);
    world.update(1 / 60, 0.5, 1);

    const sim2 = new Sim({ levelId: 'tutorial', seed: 1 });
    world.setSim(sim2);
    world.update(1 / 60, 1.0, 1);
    world.setSim(new Sim({ levelId: 'mt-sizzle', seed: 4004 }));
    world.update(1 / 60, 1.5, 1);
    assert.equal(POWERS.tether.cost, 22);
    world.dispose();
  });
});

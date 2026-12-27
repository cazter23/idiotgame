import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { AUDACITY } from '../src/sim/config';
import { PneumaticSoulTube } from '../src/sim/hazards';
import { buildLevel } from '../src/sim/level';
import { audacity } from '../src/sim/levels/mt-audacity';
import { Sim } from '../src/sim/sim';

test('GodPowers setLoadout, suspend (never Gust), oldestConstruct, and voidConstruct work cleanly', () => {
  const sim = new Sim({ levelId: 'mt-audacity', startX: 200, seed: 1, loadout: ['gust', 'earth', 'nimbus'] });
  sim.debug.infiniteFaith = true;

  sim.powers.raiseEarth(260, sim.terrain.heightAt(260) - 120);
  for (let i = 0; i < 6; i++) sim.tick();
  sim.powers.summonNimbus(320, sim.terrain.heightAt(320) - 80);
  sim.tick();

  const oldest = sim.powers.oldestConstruct();
  assert.ok(oldest && oldest.kind === 'pillar', 'pillar spawned first should be oldestConstruct');
  assert.equal(sim.powers.voidConstruct(oldest!), true);
  assert.equal(sim.powers.pillars[0].phase, 'sink');

  // Suspension blocks a spot power and calls denied, while Gust is never suspendable.
  sim.powers.suspend('nimbus', sim.now + 3000);
  assert.equal(sim.powers.has('nimbus'), false);
  assert.equal(sim.powers.has('gust'), true);
  assert.equal(sim.powers.suspendedUntil('gust'), 0);
  assert.equal(sim.powers.summonNimbus(360, sim.terrain.heightAt(360) - 80), null);

  // Mid-climb setLoadout retires constructs of unequipped powers.
  sim.powers.setLoadout(['gust', 'tether', 'chrono']);
  assert.deepEqual([...sim.loadout], ['gust', 'tether', 'chrono']);
  assert.equal(sim.powers.nimbuses.every((n) => n.phase === 'dissolve'), true);
});

test('Mt. Audacity Act 1 Pearly Gates crush unhelped Gary >= 1.2 s after telegraph and answer all powers', () => {
  const gd = audacity.pearlyGates;
  // 1) Unhelped Gary triggers gate telegraph >= 1.2 s before slam crush.
  const sim = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 80, seed: 2 });
  let teleAt = -1;
  let slamAt = -1;
  let diedKind: string | null = null;
  for (let i = 0; i < 60 * 10 && !diedKind; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'audacityBeat' && e.kind === 'gateTelegraph' && teleAt < 0) teleAt = sim.now;
      if (e.type === 'audacityBeat' && e.kind === 'gateSlam' && slamAt < 0) slamAt = sim.now;
      if (e.type === 'death') diedKind = e.kind;
    }
  }
  assert.ok(teleAt >= 0 && slamAt >= 0, 'Pearly Gates should telegraph then slam');
  assert.ok(slamAt - teleAt >= 1200, `gate telegraph was only ${slamAt - teleAt} ms`);
  assert.equal(diedKind, 'stamped');

  // 2) Earth pillar jams gates open.
  const simEarth = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 90, seed: 3, loadout: ['gust', 'earth', 'boulder'] });
  simEarth.powers.raiseEarth(gd.x, gd.groundY - 140);
  for (let i = 0; i < 40; i++) simEarth.tick();
  assert.equal(simEarth.audacity!.gates.state, 'jammed');
  assert.equal(simEarth.audacity!.gates.jamKind, 'earth');

  // 3) Tether latches gates open.
  const simTether = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 90, seed: 4, loadout: ['gust', 'nimbus', 'tether'] });
  simTether.powers.summonTether(gd.x, gd.groundY - 120);
  simTether.tick();
  assert.equal(simTether.audacity!.gates.state, 'jammed');
  assert.equal(simTether.audacity!.gates.jamKind, 'tether');

  // 4) Chrono freezes gates cleanly.
  const simChrono = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 40, seed: 5, loadout: ['gust', 'chrono', 'boulder'] });
  simChrono.powers.summonChrono(gd.x, gd.groundY - 115);
  for (let i = 0; i < 15; i++) simChrono.tick();
  assert.equal(simChrono.audacity!.gates.frozen, true);

  // 5) Sky Boulder jams hinge and is consumed.
  const simBoulder = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 160, seed: 6, loadout: ['gust', 'earth', 'boulder'] });
  simBoulder.powers.dropBoulder(gd.x);
  for (let i = 0; i < 90 && simBoulder.audacity!.gates.jamKind !== 'boulder'; i++) simBoulder.tick();
  assert.equal(simBoulder.audacity!.gates.state, 'jammed');
  assert.equal(simBoulder.audacity!.gates.jamKind, 'boulder');
});

test('Medium Auditor voids oldest construct after >= 1.2 s telegraph, issues safe FORM 27B, and dazes on Boulder', () => {
  const sim = new Sim({ levelId: 'mt-audacity', startX: 3000, seed: 1, loadout: ['gust', 'nimbus', 'boulder'] });
  sim.debug.infiniteFaith = true;
  const aud = sim.audacity!;
  assert.equal(aud.auditor.mode, 'hover');

  // 1) Construct inspection voids oldest construct after >= 1.2 s telegraph.
  sim.powers.summonNimbus(3140, sim.terrain.heightAt(3140) - 90);
  aud.auditor.nextInspectAt = sim.now + 50;
  let inspectAt = -1;
  let voidAt = -1;
  for (let i = 0; i < 60 * 5 && voidAt < 0; i++) {
    sim.tick();
    const mode: string = aud.auditor.mode;
    if (mode === 'inspect' && inspectAt < 0) inspectAt = sim.now;
    if (sim.drainEvents().some((e) => e.type === 'audacityBeat' && e.kind === 'auditorVoid')) voidAt = sim.now;
  }
  assert.ok(inspectAt >= 0 && voidAt >= 0, 'Auditor should inspect and VOID construct');
  assert.ok(voidAt - inspectAt >= 1200, `Auditor telegraph was only ${voidAt - inspectAt} ms`);

  // 2) Spamming Nimbus 4 times on safe ground triggers FORM 27B (5 s suspension); Gust stays live.
  const simSpam = new Sim({ levelId: 'mt-audacity', startX: 3020, seed: 2, loadout: ['gust', 'nimbus', 'tether'] });
  simSpam.debug.infiniteFaith = true;
  // Keep Gary parked safely on Reception/Desk terrace away from voids
  simSpam.gary.setState('pray', simSpam.now);
  simSpam.gary.stateAt = 1e9;
  for (let i = 0; i < AUDACITY.auditorSpamThreshold; i++) {
    simSpam.powers.summonNimbus(3080 + i * 20, simSpam.terrain.heightAt(3080) - 90);
    simSpam.tick();
  }
  assert.equal(simSpam.powers.isSuspended('nimbus'), true, 'spamming Nimbus should trigger FORM 27B');
  assert.equal(simSpam.powers.isSuspended('gust'), false, 'Gust must never be suspended');

  // 3) Safety guard: spamming while Gary is over a Return-to-Sender Void must NOT issue FORM 27B.
  const simVoid = new Sim({ levelId: 'mt-audacity', startX: 3020, seed: 3, loadout: ['gust', 'nimbus', 'tether'] });
  simVoid.debug.infiniteFaith = true;
  const v = audacity.voids[1];
  Matter.Body.setPosition(simVoid.gary.body, { x: (v.x1 + v.x2) * 0.5, y: v.deckY - 40 });
  for (let i = 0; i < AUDACITY.auditorSpamThreshold + 1; i++) {
    simVoid.powers.summonNimbus(v.x1 + 50, v.deckY - 10);
  }
  assert.equal(simVoid.powers.isSuspended('nimbus'), false, 'FORM 27B must not fire over a void');

  // 4) Boulder bonks Auditor into dazed state.
  const simBonk = new Sim({ levelId: 'mt-audacity', startX: 3020, seed: 4, loadout: ['gust', 'earth', 'boulder'] });
  simBonk.debug.infiniteFaith = true;
  simBonk.gary.setState('pray', simBonk.now);
  simBonk.gary.stateAt = 1e9;
  simBonk.powers.dropBoulder(simBonk.audacity!.auditor.x);
  for (let i = 0; i < 90 && simBonk.audacity!.auditor.mode !== 'dazed'; i++) simBonk.tick();
  assert.equal(simBonk.audacity!.auditor.mode, 'dazed');
});

test('Archive Spire pressure pedals flip linked PneumaticSoulTube to EXPRESS UP', () => {
  const sim = new Sim({ levelId: 'mt-audacity', startX: 3680, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  const tube0 = sim.hazardsOf(PneumaticSoulTube)[0];
  assert.equal(tube0.route, 'reject');
  const pedal0 = audacity.spirePedals[0];
  sim.powers.raiseEarth(pedal0.x, pedal0.y - 100);
  for (let i = 0; i < 35; i++) sim.tick();
  assert.equal(tube0.route, 'express', 'Earth pillar on Spire pedal #1 should flip Tube #1 to EXPRESS UP');
});

test('Gravity Office reduces fall under zero-G, returns Gary to Earth in voids, and toggles on Breaker smash', () => {
  const sim = new Sim({ levelId: 'mt-audacity', startX: 6820, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  sim.debug.infiniteFaith = true;
  const aud = sim.audacity!;

  // Advance into OFF phase and verify low-G drop is gentle
  aud.office.phase = 'off';
  aud.office.phaseAt = sim.now;
  aud.office.phaseDurationMs = AUDACITY.officeOffMs;
  Matter.Body.setPosition(sim.gary.body, { x: 6900, y: 3820 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  const y0 = sim.gary.y;
  for (let i = 0; i < 30; i++) sim.tick();
  assert.ok(sim.gary.y - y0 < 45, `expected low-G drop < 45 px, got ${sim.gary.y - y0}`);

  // Falling into Office Void #4 kills Gary with 'returned'
  const v = audacity.voids[3];
  const simVoid = new Sim({ levelId: 'mt-audacity', startX: 7200, seed: 2 });
  Matter.Body.setPosition(simVoid.gary.body, { x: (v.x1 + v.x2) * 0.5, y: v.deckY + 20 });
  let diedKind: string | null = null;
  for (let i = 0; i < 90 && !diedKind; i++) {
    simVoid.tick();
    const d = simVoid.drainEvents().find((e) => e.type === 'death');
    if (d && d.type === 'death') diedKind = d.kind;
  }
  assert.equal(diedKind, 'returned');

  // Boulder smashing Breaker Box toggles gravity immediately
  const simBrk = new Sim({ levelId: 'mt-audacity', startX: audacity.breakerBox.x - 40, seed: 3, loadout: ['gust', 'earth', 'boulder'] });
  simBrk.gary.setState('pray', simBrk.now);
  simBrk.gary.stateAt = 1e9;
  simBrk.tick();
  assert.equal(simBrk.audacity!.office.phase, 'on');
  simBrk.powers.dropBoulder(audacity.breakerBox.x);
  for (let i = 0; i < 90 && simBrk.audacity!.office.phase === 'on'; i++) simBrk.tick();
  assert.equal(simBrk.audacity!.office.phase, 'off');
});

test('Nervous Sun pins via Gust cloud-clear, Tether, Chrono, Boulder, and unlocks Light-Bridge -> Porch win', () => {
  // 1) Gust clears Shyness Cloud at Perch 1 -> unlocks Bridge #1
  const simGust = new Sim({ levelId: 'mt-audacity', startX: 11200, seed: 1, loadout: ['gust', 'nimbus', 'tether'] });
  const sunG = simGust.audacity!.sun;
  assert.equal(sunG.mode, 'hiding');
  assert.equal(simGust.audacity!.bridges[1].state, 'retracted');
  simGust.powers.gust(sunG.x - 40, sunG.y, sunG.x + 120, sunG.y - 30);
  simGust.tick();
  assert.equal(sunG.mode, 'pinned');
  assert.equal(sunG.pinKind, 'gust');
  assert.equal(simGust.audacity!.bridges[1].state, 'solid');

  // 2) Tether lassos the Sun
  const simTether = new Sim({ levelId: 'mt-audacity', startX: 11200, seed: 2, loadout: ['gust', 'nimbus', 'tether'] });
  simTether.powers.summonTether(simTether.audacity!.sun.x, simTether.audacity!.sun.y);
  simTether.tick();
  assert.equal(simTether.audacity!.sun.pinKind, 'tether');

  // 3) Chrono freezes the Sun
  const simChrono = new Sim({ levelId: 'mt-audacity', startX: 11200, seed: 3, loadout: ['gust', 'chrono', 'boulder'] });
  simChrono.powers.summonChrono(simChrono.audacity!.sun.x, simChrono.audacity!.sun.y);
  for (let i = 0; i < 12; i++) simChrono.tick();
  assert.equal(simChrono.audacity!.sun.pinKind, 'chrono');

  // 4) Boulder bonks the Sun at final Perch 3 -> opens Front Porch!
  const simFinal = new Sim({ levelId: 'mt-audacity', startX: 13600, seed: 4, loadout: ['gust', 'earth', 'boulder'] });
  simFinal.gary.setState('pray', simFinal.now);
  simFinal.gary.stateAt = 1e9;
  simFinal.powers.dropBoulder(simFinal.audacity!.sun.x);
  for (let i = 0; i < 90 && !simFinal.audacity!.sun.porchOpen; i++) simFinal.tick();
  assert.equal(simFinal.audacity!.sun.porchOpen, true);
  assert.equal(simFinal.audacity!.bridges[3].locked, true);
});

test('Requisition Desk validates against requisitionPool, emits requisitioned, and Mt. Audacity is deterministic', () => {
  const sim = new Sim({
    levelId: 'mt-audacity',
    startX: 3250,
    seed: 11,
    loadout: ['gust', 'earth', 'boulder'],
    requisitionPool: ['gust', 'earth', 'boulder', 'nimbus'],
  });
  assert.ok(sim.audacity!.deskInRange, 'Gary near Desk #1 should have deskInRange');
  assert.equal(sim.requisition(['gust', 'chrono', 'tether']), false, 'locked powers must be rejected');
  assert.equal(sim.requisition(['gust', 'earth', 'nimbus']), true);
  assert.deepEqual([...sim.loadout], ['gust', 'earth', 'nimbus']);
  assert.equal(sim.drainEvents().some((e) => e.type === 'requisitioned'), true);

  // Determinism check across two seeded sims
  const a = new Sim({ levelId: 'mt-audacity', startX: 2300, seed: 42 });
  const b = new Sim({ levelId: 'mt-audacity', startX: 2300, seed: 42 });
  const evA: string[] = [];
  const evB: string[] = [];
  for (let i = 0; i < 60 * 6; i++) {
    a.tick();
    b.tick();
    for (const e of a.drainEvents()) evA.push(e.type);
    for (const e of b.drainEvents()) evB.push(e.type);
  }
  assert.equal(a.gary.x, b.gary.x);
  assert.equal(a.gary.y, b.gary.y);
  assert.deepEqual(evA, evB);

  // Verify level anchor invariants
  const def = buildLevel('mt-audacity');
  const minX = def.surface[1].x;
  const maxX = def.surface[def.surface.length - 2].x;
  for (const desk of audacity.requisitionDesks) {
    assert.ok(desk.x >= minX && desk.x <= maxX, `desk ${desk.index} inside terrain`);
  }
  for (const p of audacity.sunPerches) {
    assert.ok(p.x >= minX && p.x <= maxX, `sun perch ${p.index} inside terrain`);
  }
});

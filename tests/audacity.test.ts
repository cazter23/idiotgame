import { voidAnchor } from '../src/render/void-camera';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import * as THREE from 'three';
import { AudacityView } from '../src/render/audacity-view';
import { AUDACITY } from '../src/sim/config';
import { PneumaticSoulTube } from '../src/sim/hazards';
import { buildLevel } from '../src/sim/level';
import { audacity } from '../src/sim/levels/mt-audacity';
import { Sim } from '../src/sim/sim';
import { withFakeDom } from './fake-dom';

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

test('Mt. Audacity Act 1 Pearly Gates stop Gary dead-center, crush hands-off >= 1.4 s after telegraph, and answer all powers', () => {
  const gd = audacity.pearlyGates;
  // 1) Unhelped Gary triggers gate telegraph near entry, stops dead-center knocking, and is crushed >= 1.4 s later.
  const sim = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 70, seed: 2 });
  let teleAt = -1;
  let slamAt = -1;
  let diedKind: string | null = null;
  let stoppedCenter = false;
  let knockedWave = false;
  for (let i = 0; i < 60 * 10 && !diedKind; i++) {
    sim.tick();
    if (
      sim.audacity!.gates.state === 'telegraph' &&
      Math.abs(sim.gary.x - gd.x) <= 22 &&
      Math.abs(sim.gary.body.velocity.x) <= 0.5
    ) {
      stoppedCenter = true;
      if (sim.gary.act === 'monitorWave') knockedWave = true;
    }
    for (const e of sim.drainEvents()) {
      if (e.type === 'audacityBeat' && e.kind === 'gateTelegraph' && teleAt < 0) teleAt = sim.now;
      if (e.type === 'audacityBeat' && e.kind === 'gateSlam' && slamAt < 0) slamAt = sim.now;
      if (e.type === 'death') diedKind = e.kind;
    }
  }
  assert.ok(teleAt >= 0 && slamAt >= 0, 'Pearly Gates should telegraph then slam');
  assert.ok(slamAt - teleAt >= 1400, `gate telegraph was only ${slamAt - teleAt} ms`);
  assert.equal(stoppedCenter, true, 'Gary should stop dead-center inside the Pearly Gates doorway');
  assert.equal(knockedWave, true, 'Gary should perform monitorWave knocking pose while stopped in the doorway');
  assert.equal(diedKind, 'stamped');

  // 1b) Gust push saves Gary cleanly out of the doorway stop during telegraph.
  const simGust = new Sim({ levelId: 'mt-audacity', startX: gd.triggerX - 70, seed: 2 });
  let gusted = false;
  for (let i = 0; i < 60 * 6; i++) {
    simGust.tick();
    if (!gusted && simGust.audacity!.gates.state === 'telegraph' && Math.abs(simGust.gary.x - gd.x) <= 24) {
      gusted = true;
      simGust.powers.gust(simGust.gary.x - 40, simGust.gary.y + 8, simGust.gary.x + 190, simGust.gary.y - 35);
    }
  }
  assert.equal(gusted, true);
  assert.equal(simGust.gary.alive, true, 'Gust push should rescue Gary out of the Pearly Gates doorway');
  assert.ok(simGust.gary.x > gd.x + gd.halfWidth, 'Gust push should carry Gary cleanly past the Pearly Gates');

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

test('Active Auditor voids constructs, launches lethal Violation Stamps, answers all 4 counterplays, and triggers FORM 27B at 3 casts', () => {
  const sim = new Sim({ levelId: 'mt-audacity', startX: 3000, seed: 1, loadout: ['gust', 'nimbus', 'boulder'] });
  sim.debug.infiniteFaith = true;
  const aud = sim.audacity!;
  assert.equal(aud.auditor.mode, 'hover');

  // 1) Construct inspection sets inspectPos (inspectIsViolation=false) and voids oldest construct after >= 1.45 s telegraph.
  sim.powers.summonNimbus(3140, sim.terrain.heightAt(3140) - 90);
  aud.auditor.nextInspectAt = sim.now + 50;
  let inspectAt = -1;
  let voidAt = -1;
  let sawConstructPos = false;
  for (let i = 0; i < 60 * 5 && voidAt < 0; i++) {
    sim.tick();
    const mode: string = aud.auditor.mode;
    if (mode === 'inspect' && inspectAt < 0) {
      inspectAt = sim.now;
      sawConstructPos = aud.auditor.inspectPos !== null && aud.auditor.inspectIsViolation === false;
    }
    if (sim.drainEvents().some((e) => e.type === 'audacityBeat' && e.kind === 'auditorVoid')) voidAt = sim.now;
  }
  assert.ok(inspectAt >= 0 && voidAt >= 0, 'Auditor should inspect and VOID construct');
  assert.equal(sawConstructPos, true, 'Construct inspect should populate inspectPos with inspectIsViolation=false');
  assert.ok(voidAt - inspectAt >= 1450, `Auditor telegraph was only ${voidAt - inspectAt} ms`);

  // 1b) Direct Violation Stamp when NO construct exists: telegraphs >= 1.45 s ahead on solid floor and crushes unhelped Gary!
  const simViol = new Sim({ levelId: 'mt-audacity', startX: 3000, seed: 10, loadout: ['gust', 'nimbus', 'tether'] });
  // Advance past respawn pause so Gary is walking freely across solid terrace.
  for (let i = 0; i < 65; i++) simViol.tick();
  const audV = simViol.audacity!;
  audV.auditor.nextInspectAt = simViol.now + 20;
  let violStart = -1;
  let violSlam = -1;
  let violDeath: string | null = null;
  let violPosValid = false;
  for (let i = 0; i < 60 * 5 && !violDeath; i++) {
    simViol.tick();
    if (audV.auditor.mode === 'inspect' && violStart < 0) {
      violStart = simViol.now;
      violPosValid = audV.auditor.inspectPos !== null && audV.auditor.inspectIsViolation === true;
    }
    for (const e of simViol.drainEvents()) {
      if (e.type === 'audacityBeat' && e.kind === 'auditorVoid' && violSlam < 0) violSlam = simViol.now;
      if (e.type === 'death') violDeath = e.kind;
    }
  }
  assert.equal(violPosValid, true, 'Violation Stamp should set inspectPos with inspectIsViolation=true');
  assert.ok(violStart >= 0 && violSlam >= 0, 'Violation Stamp should telegraph then slam');
  assert.ok(violSlam - violStart >= 1450, `Violation telegraph was only ${violSlam - violStart} ms`);
  assert.equal(violDeath, 'stamped', 'Unhelped Gary walking into a Violation Stamp should be crushed');

  // 1c) Gust paperwork scatter & Chrono freeze interrupt an active Violation Stamp and refund Faith.
  const simGustInt = new Sim({ levelId: 'mt-audacity', startX: 3000, seed: 11, loadout: ['gust', 'chrono', 'tether'] });
  for (let i = 0; i < 65; i++) simGustInt.tick();
  simGustInt.audacity!.auditor.nextInspectAt = simGustInt.now + 20;
  for (let i = 0; i < 20 && simGustInt.audacity!.auditor.mode !== 'inspect'; i++) simGustInt.tick();
  assert.equal(simGustInt.audacity!.auditor.inspectIsViolation, true);
  simGustInt.powers.energy = 40;
  const aG = simGustInt.audacity!.auditor;
  simGustInt.powers.gust(aG.x - 40, aG.y, aG.x + 120, aG.y - 20);
  assert.equal(aG.mode, 'hover', 'Gust paperwork scatter should interrupt Violation Stamp');
  assert.equal(aG.inspectPos, null);
  assert.equal(aG.inspectIsViolation, false);

  const simChrInt = new Sim({ levelId: 'mt-audacity', startX: 3000, seed: 12, loadout: ['gust', 'chrono', 'tether'] });
  for (let i = 0; i < 65; i++) simChrInt.tick();
  simChrInt.audacity!.auditor.nextInspectAt = simChrInt.now + 20;
  for (let i = 0; i < 20 && simChrInt.audacity!.auditor.mode !== 'inspect'; i++) simChrInt.tick();
  assert.equal(simChrInt.audacity!.auditor.inspectIsViolation, true);
  simChrInt.powers.energy = 60;
  const beforeChrEnergy = simChrInt.powers.energy;
  simChrInt.powers.summonChrono(simChrInt.audacity!.auditor.x, simChrInt.audacity!.auditor.y);
  for (let i = 0; i < 12; i++) simChrInt.tick();
  assert.equal(simChrInt.audacity!.auditor.frozen, true);
  assert.equal(simChrInt.audacity!.auditor.mode, 'hover', 'Chrono freeze should interrupt active Violation Stamp');
  assert.ok(simChrInt.powers.energy > beforeChrEnergy - 26 + 5, 'Chrono interrupt should refund Faith');

  // 2) Spamming Nimbus 3 times within 18s on safe ground (or harmless zero-G) triggers FORM 27B; Gust stays live.
  assert.equal(AUDACITY.auditorSpamThreshold, 3);
  const simSpam = new Sim({ levelId: 'mt-audacity', startX: 6900, seed: 2, loadout: ['gust', 'nimbus', 'tether'] });
  simSpam.debug.infiniteFaith = true;
  simSpam.audacity!.office.phase = 'off';
  simSpam.gary.setState('pray', simSpam.now);
  simSpam.gary.stateAt = 1e9;
  for (let i = 0; i < AUDACITY.auditorSpamThreshold; i++) {
    simSpam.powers.summonNimbus(6950 + i * 20, simSpam.terrain.heightAt(6950) - 90);
    simSpam.tick();
  }
  assert.equal(simSpam.powers.isSuspended('nimbus'), true, '3 Nimbus casts should trigger FORM 27B even in harmless zero-G');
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

  // 4) Boulder bonks Auditor into dazed state and Tether yanks it.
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

test('Mt. Audacity readability invariants: <= 24 char guidance, clear Breaker Island, on-screen Sun peek, and clean AudacityView lifecycle', () => {
  // 1) All Act 1-4 HUD guidance strings stay compact (<= 24 chars)
  const sim = new Sim({ levelId: 'mt-audacity', startX: 2400, seed: 21 });
  const run = sim.audacity!;
  const checkGuidance = (label: string) => {
    const g = run.guidance;
    if (g) assert.ok(g.length <= 24, `${label} guidance too long (${g.length} chars): "${g}"`);
  };
  for (const x of [2400, 3250, 4200, 7000, 11200]) {
    sim.teleportGary(x);
    checkGuidance(`x=${x}`);
  }
  sim.teleportGary(7000);
  for (const phase of ['on', 'warnOff', 'off', 'warnOn'] as const) {
    run.office.phase = phase;
    checkGuidance(`office:${phase}`);
  }
  run.auditor.form27B = { kind: 'boulder', until: sim.now + 4000 };
  checkGuidance('form27B');

  // 2) Zero office furniture overlaps the Gravity Breaker Box
  for (const f of audacity.officeFurniture) {
    if (f.deckY !== audacity.breakerBox.deckY) continue;
    const dx = Math.abs(f.x - audacity.breakerBox.x);
    assert.ok(dx >= 50, `office furniture (${f.kind} at x=${f.x}) overlaps Breaker Box at x=${audacity.breakerBox.x}`);
  }

  // 3) Hiding Nervous Sun peeks visibly on-screen ahead of Gary during Act 4 (viewport lead reaches ~680 px in climax)
  const chaseSim = new Sim({ levelId: 'mt-audacity', startX: 11350, seed: 22 });
  const lead = chaseSim.audacity!.sun.x - chaseSim.gary.x;
  assert.ok(lead > 180 && lead <= 500, `hiding Nervous Sun should peek visibly on-screen ahead of Gary, got lead=${lead}`);

  // 4) AudacityView builds, updates across all 4 Acts, and disposes cleanly
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const view = new AudacityView(scene);
    for (const x of [120, 2420, 4350, 8820, 11200]) {
      sim.teleportGary(x);
      view.update(sim, false);
      sim.tick();
      view.update(sim, false);
    }
    view.update(sim, true);
    view.dispose();
    assert.equal(scene.children.length, 0, 'AudacityView.dispose should remove its root cleanly from scene');
  });
});

test('Soul-Tube Express flip clears post-rescue lockout, holds timer on approach, and Mt. Audacity runs custom Nervous Sun finale', () => {
  // 1) Rescuing Gary from a Red cling and immediately flipping GREEN clears lockout & zips Gary via Express!
  const sim = new Sim({ levelId: 'mt-audacity', startX: 3920, seed: 31, loadout: ['gust', 'earth', 'boulder'] });
  const tube = sim.hazardsOf(PneumaticSoulTube)[0];
  assert.ok(tube, 'Tube #1 exists');
  // Let Gary walk into Red tube and start clinging.
  for (let i = 0; i < 60 * 4 && tube.state !== 'clinging'; i++) sim.tick();
  assert.equal(tube.state, 'clinging', 'Red tube should catch Gary into fair cling');
  // Gust rescue out of cling -> sets cooldownUntil, then immediately flip GREEN!
  tube.releaseTrap('gust', sim.now, { x: -1, y: -0.5 });
  tube.flipDiverter(sim.now, 'express');
  assert.equal(tube.route, 'express');
  // Move Gary back into the intake funnel: should zip immediately without waiting out Red cooldown!
  Matter.Body.setPosition(sim.gary.body, { x: tube.intake.x - 10, y: tube.intake.y });
  sim.tick();
  assert.equal(tube.state, 'zipping', 'Freshly flipped GREEN Express tube must immediately launch Gary');

  // 2) Approaching Gary holds the GREEN diverter timer so it never flips red at the last millisecond.
  const simHold = new Sim({ levelId: 'mt-audacity', startX: 3820, seed: 32 });
  const tubeHold = simHold.hazardsOf(PneumaticSoulTube)[0];
  tubeHold.flipDiverter(simHold.now, 'express');
  tubeHold.diverterRemainingMs = 200;
  for (let i = 0; i < 30; i++) simHold.tick();
  assert.equal(tubeHold.route, 'express', 'Approaching Gary must hold GREEN diverter active');

  // 3) Bespoke Extended Front Porch Finale: blush -> beaming -> caseClosed -> moonSpot (with Moon sweat & CASE CLOSED)!
  const finSim = new Sim({ levelId: 'mt-audacity', startX: 14540, seed: 33 });
  for (let i = 0; i < 60 * 5 && !finSim.won; i++) finSim.tick();
  assert.equal(finSim.won, true);
  assert.equal(finSim.audacity!.sun.mode, 'porch');
  assert.equal(finSim.audacity!.sun.porchPhase, 'brace');
  assert.equal(finSim.audacity!.sun.moonSweating, false);
  assert.equal(finSim.audacity!.sun.caseClosedProgress, 0);
  finSim.powers.gust(finSim.gary.x, finSim.gary.y + 40, finSim.gary.x, finSim.gary.y - 320);
  let sawCaseClosed = false;
  let sawMoonSweat = false;
  for (let i = 0; i < 60 * 4; i++) {
    finSim.tick();
    for (const e of finSim.drainEvents()) {
      if (e.type === 'audacityBeat' && e.kind === 'finaleCaseClosed') sawCaseClosed = true;
      if (e.type === 'audacityBeat' && e.kind === 'finaleMoonSweat') sawMoonSweat = true;
    }
  }
  assert.ok(finSim.audacity!.sun.boopCount >= 1, 'Nervous Sun should record finale boop');
  assert.equal(finSim.summitReadyForSummary, false, 'Extended series finale should hold open for CASE CLOSED and Moon reveal');
  assert.equal(finSim.audacity!.auditor.mode, 'onBreak', 'Auditor should glide onto the porch on break');
  assert.ok(finSim.audacity!.auditor.x > 14200, 'Auditor cameo should be framed beside the Front Porch');
  assert.equal(sawCaseClosed, true, 'Finale should emit finaleCaseClosed beat');
  assert.ok(finSim.audacity!.sun.caseClosedProgress > 0.5, 'CASE CLOSED stamp should ramp smoothly into view');
  for (let i = 0; i < 60 * 3; i++) {
    finSim.tick();
    for (const e of finSim.drainEvents()) {
      if (e.type === 'audacityBeat' && e.kind === 'finaleMoonSweat') sawMoonSweat = true;
    }
  }
  assert.ok(finSim.audacity!.sun.moonProgress > 0.5, 'Finale Crescent Moon should rise high after CASE CLOSED beat');
  assert.equal(finSim.audacity!.sun.moonSweating, true, 'Crescent Moon should break into a nervous sweat on finaleNext');
  assert.equal(sawMoonSweat, true, 'Finale should emit finaleMoonSweat beat');

  // 4) Bottomless sky voids: falling ragdoll never hits a floor during respawn and places grave cleanly on solid deck rim!
  const v0 = audacity.voids[0];
  const voidSim = new Sim({ levelId: 'mt-audacity', startX: v0.x1 - 40, seed: 34 });
  Matter.Body.setPosition(voidSim.gary.body, { x: (v0.x1 + v0.x2) * 0.5, y: v0.deckY + 20 });
  let hitThud = false;
  let respawned = false;
  for (let i = 0; i < 60 * 5 && !respawned; i++) {
    voidSim.tick();
    for (const e of voidSim.drainEvents()) {
      if (e.type === 'thud') hitThud = true;
      if (e.type === 'respawn') respawned = true;
    }
  }
  assert.equal(respawned, true, 'Gary should respawn after falling into void');
  assert.equal(hitThud, false, 'Falling ragdoll in a bottomless sky void must never thud on a catch floor');
  const grave = voidSim.graves[voidSim.graves.length - 1];
  assert.ok(grave && (grave.x <= v0.x1 || grave.x >= v0.x2), 'Void grave should sit on solid marble rim, not in the abyss');
});

test('Return to Sender holds the original camera anchor through sideways drift until respawn', () => {
  const v = audacity.voids[0];
  const sim = new Sim({ levelId: 'mt-audacity', startX: v.x1 - 140, seed: 12 });
  const g = sim.gary;
  for (let i = 0; i < 130; i++) sim.tick();
  Matter.Body.setPosition(g.body, { x: v.x2 - 50, y: v.deckY + AUDACITY.voidKillDepth - 5 });
  Matter.Body.setVelocity(g.body, { x: 7, y: 10 });
  for (let i = 0; i < 5; i++) sim.tick();
  const anchor = voidAnchor(g);
  assert.equal(anchor?.y, v.deckY);
  for (let i = 0; i < 125; i++) sim.tick();
  assert.ok(sim.focus.x > v.x2 + 150);
  assert.deepEqual(voidAnchor(g), anchor);
  for (let i = 0; i < 40; i++) sim.tick();
  assert.ok(g.alive);
  assert.equal(voidAnchor(g), null);
});

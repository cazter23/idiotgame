import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import * as THREE from 'three';
import { SIZZLE } from '../src/sim/config';
import { ChomperPlant, VolcanicBlowhole } from '../src/sim/hazards';
import { sizzle } from '../src/sim/levels/mt-sizzle';
import { Sim } from '../src/sim/sim';
import { SizzleView } from '../src/render/sizzle-view';

const SEED = 4004;

function runTicks(sim: Sim, n: number) {
  for (let i = 0; i < n; i++) {
    sim.tick();
    sim.drainEvents();
  }
}

test('Zone 1 Stacked Canopy: Mushroom #1 launches Gary to Deck #1, Hanging Coconut clogs Chomper #1, Spring-Bough vaults LavaPit #2', () => {
  // 1) Hanging Coconut #1 drops via Gust and clogs Chomper #1 below.
  const sim = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 1050 });
  assert.ok(sim.sizzle, 'mt-sizzle must initialize SizzleRun');
  const drop0 = sim.sizzle.drops[0];
  const ch0 = sim.hazardsOf(ChomperPlant).find((c) => Math.abs(c.x - drop0.def.targetChomperX) < 20)!;
  assert.ok(ch0);
  assert.equal(drop0.state, 'hanging');

  sim.powers.gust(drop0.x - 50, drop0.y, drop0.x + 120, drop0.y + 30);
  runTicks(sim, 36);
  assert.equal(drop0.state, 'smashed', 'Hanging Coconut should drop and smash into Chomper #1');
  assert.equal(ch0.state, 'clogged', 'Hanging Coconut should clog Chomper #1');

  // 2) Sky Boulder also knocks Hanging Tiki Gong #2 loose onto Chomper #2.
  const sim2 = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 2020 });
  const drop1 = sim2.sizzle!.drops[1];
  const ch1 = sim2.hazardsOf(ChomperPlant).find((c) => Math.abs(c.x - drop1.def.targetChomperX) < 20)!;
  sim2.powers.dropBoulder(drop1.x);
  runTicks(sim2, 70);
  assert.equal(ch1.state, 'clogged', 'Sky Boulder / Hanging Tiki Gong should clog Chomper #2');

  // 3) Two-tier Mushroom #1: walking passively hops cleanly over the cap onto the low trail (no phase-through, no autopilot),
  //    while gusting Gary onto Mushroom #1 launches him cleanly onto High Canopy Deck #1 past Chomper #1!
  const simPassive = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 740 });
  let passiveBounced = false;
  let passiveLandedDeck1 = false;
  for (let i = 0; i < 240; i++) {
    simPassive.tick();
    for (const ev of simPassive.drainEvents()) {
      if (ev.type === 'mushroomBounce') passiveBounced = true;
    }
    if (simPassive.gary.x >= 960 && simPassive.gary.x <= 1480 && simPassive.gary.feetY >= 4240 && simPassive.gary.feetY <= 4272) {
      passiveLandedDeck1 = true;
    }
  }
  assert.equal(passiveBounced, true, 'Walking into Mushroom #1 must hop Gary over the cap instead of phasing through');
  assert.equal(passiveLandedDeck1, false, 'Passive walking into Mushroom #1 must not autopilot Gary onto High Canopy Deck #1');

  const simM1 = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 740 });
  let gustedM1 = false;
  let landedDeck1 = false;
  let clearedDeck1 = false;
  for (let i = 0; i < 480; i++) {
    if (!gustedM1 && simM1.gary.x >= 760) {
      gustedM1 = true;
      simM1.powers.gust(simM1.gary.x - 16, simM1.gary.y + 10, 845, simM1.gary.y - 115);
    }
    simM1.tick();
    simM1.drainEvents();
    if (simM1.gary.x >= 960 && simM1.gary.x <= 1480 && simM1.gary.feetY >= 4240 && simM1.gary.feetY <= 4272) {
      landedDeck1 = true;
    }
    if (landedDeck1 && simM1.gary.x > 1475) {
      clearedDeck1 = true;
      break;
    }
  }
  assert.equal(landedDeck1, true, 'Gusting onto Mushroom #1 should Super-Bounce Gary cleanly onto High Canopy Deck #1');
  assert.equal(
    clearedDeck1,
    true,
    `Gary on High Canopy Deck #1 must walk clean past Chomper #1 below instead of getting stuck (reached x=${Math.round(simM1.gary.x)})`,
  );

  const sim3 = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 1890 });
  let gustedM2b = false;
  let landedDeck2 = false;
  let sprung = false;
  for (let i = 0; i < 420; i++) {
    if (!gustedM2b && sim3.gary.x >= 1905) {
      gustedM2b = true;
      sim3.powers.gust(sim3.gary.x - 16, sim3.gary.y + 10, 1985, sim3.gary.y - 115);
    }
    sim3.tick();
    sim3.drainEvents();
    if (sim3.gary.x >= 2045 && sim3.gary.x <= 2460 && sim3.gary.feetY >= 4140 && sim3.gary.feetY <= 4172) {
      landedDeck2 = true;
    }
    if (sim3.sizzle!.springRecoil > 0) {
      sprung = true;
      break;
    }
  }
  assert.equal(landedDeck2, true, 'Gusting onto Mushroom #2b should Super-Bounce Gary cleanly onto High Canopy Deck #2');
  assert.equal(sprung, true, 'Gary running across Deck #2 should trigger the Bamboo Spring-Bough');
});

test('Zone 2 Caldera Spa: Sinking Pumice Raft sinks under Gary and freezes rock-solid under Chrono Bubble', () => {
  // 1) Standing on Pumice Raft #0 sinks it smoothly; Chrono Bubble halts sinking completely.
  const sim = new Sim({
    levelId: 'mt-sizzle',
    loadout: ['gust', 'nimbus', 'chrono'],
    seed: SEED,
    startX: 3560,
  });
  const raft0 = sim.sizzle!.rafts[0];
  Matter.Body.setPosition(sim.gary.body, { x: raft0.x, y: raft0.y - 22 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  // Hold Gary centered on the raft for 26 ticks (~433 ms) to observe steady sinking before submerging.
  for (let i = 0; i < 26; i++) {
    Matter.Body.setPosition(sim.gary.body, { x: raft0.x, y: sim.gary.body.position.y });
    sim.tick();
    sim.drainEvents();
  }
  const sunkBefore = raft0.sinkFrac;
  assert.ok(sunkBefore > 0.2, `expected Pumice Raft to sink under Gary, got sinkFrac=${sunkBefore}`);

  // Cast Chrono Bubble directly over the raft -> freezes sinking!
  sim.powers.summonChrono(raft0.x, raft0.y);
  for (let i = 0; i < 40; i++) {
    Matter.Body.setPosition(sim.gary.body, { x: raft0.x, y: sim.gary.body.position.y });
    sim.tick();
    sim.drainEvents();
  }
  assert.equal(raft0.frozen, true, 'Chrono Bubble should freeze the Pumice Raft');
  const sunkMid = raft0.sinkFrac;
  for (let i = 0; i < 30; i++) {
    Matter.Body.setPosition(sim.gary.body, { x: raft0.x, y: sim.gary.body.position.y });
    sim.tick();
    sim.drainEvents();
  }
  assert.equal(raft0.sinkFrac, sunkMid, 'frozen Pumice Raft must not sink further');
});

test('Zone 2 Tiki Counterweight Causeway hoists dry via BOTH Sky Boulder and Gust-only loose rock fallback', () => {
  const cwDef = sizzle.counterweight;

  // 1) Sky Boulder slams the Magma Ladle -> hoists submerged Stone Spa Bridge dry!
  const simB = new Sim({ levelId: 'mt-sizzle', loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 4980 });
  assert.equal(simB.sizzle!.counterweight.bridgeRaise, 0);
  simB.powers.dropBoulder(cwDef.ladleX);
  runTicks(simB, 110);
  assert.ok(simB.sizzle!.counterweight.bridgeRaise > 0.9, 'Sky Boulder on Magma Ladle should hoist bridge dry');

  // 2) Gust-only loadout (no Boulder, no Tether) pushes the notched basalt rock into the Ladle!
  const simG = new Sim({ levelId: 'mt-sizzle', loadout: ['gust', 'earth', 'chrono'], seed: SEED, startX: 4980 });
  simG.powers.gust(cwDef.shelfX - 40, cwDef.shelfY, cwDef.ladleX + 90, cwDef.ladleY);
  runTicks(simG, 110);
  assert.equal(simG.sizzle!.counterweight.rockState, 'inLadle', 'Gust should push loose basalt rock into the Ladle');
  assert.ok(simG.sizzle!.counterweight.bridgeRaise > 0.9, 'Gusting loose basalt rock should hoist bridge dry');

  // 3) Once hoisted, Gary walks cleanly from Islet A across the entire flush bridge with zero seam drop!
  let maxWalkX = 0;
  for (let i = 0; i < 520; i++) {
    simB.tick();
    simB.drainEvents();
    maxWalkX = Math.max(maxWalkX, simB.gary.x);
    if (maxWalkX >= cwDef.bridgeX2 - 20) break;
  }
  assert.ok(
    maxWalkX >= cwDef.bridgeX2 - 20,
    `Hoisted Stone Spa Bridge must be walkable flush from Islet A to ${cwDef.bridgeX2 - 20}, reached ${Math.round(maxWalkX)}`,
  );
});

test('Zone 3 Linked Pressure Chimney: Boulder Cork, Raise Earth, and Gusting Tiki Totem all plug Source Blowhole and supercharge Super-Vent B', () => {
  const link0 = sizzle.pressureLinks[0];

  // 1) Sky Boulder Cork
  const simB = new Sim({ levelId: 'mt-sizzle', loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 7940 });
  simB.powers.dropBoulder(link0.sourceBlowholeX);
  runTicks(simB, 90);
  const bhB = simB.hazardsOf(VolcanicBlowhole).find((b) => Math.abs(b.def.x - link0.sourceBlowholeX) < 12)!;
  assert.equal(simB.sizzle!.pressureLinks[0].plugged, true, 'Sky Boulder should cork Source Blowhole');
  assert.equal(bhB.capped, true, 'Boulder Cork should disable Source Blowhole lethal core');
  assert.ok(simB.sizzle!.pressureLinks[0].pressure > 0.75, 'Pressure should surge to uphill Super-Vent B');

  // 2) Raise Earth pillar cap
  const simE = new Sim({ levelId: 'mt-sizzle', loadout: ['gust', 'earth', 'nimbus'], seed: SEED, startX: 7940 });
  const gy = simE.terrain.heightAt(link0.sourceBlowholeX);
  simE.powers.raiseEarth(link0.sourceBlowholeX, gy - 110);
  runTicks(simE, 60);
  assert.equal(simE.sizzle!.pressureLinks[0].earthCapped, true);
  assert.ok(simE.sizzle!.pressureLinks[0].pressure > 0.75, 'Raise Earth cap should fire uphill Super-Vent B');

  // 3) Gusting the Leaning Tiki Totem (works with ANY loadout!)
  const simT = new Sim({ levelId: 'mt-sizzle', loadout: ['gust', 'nimbus', 'chrono'], seed: SEED, startX: 7940 });
  const tgy = simT.terrain.heightAt(link0.totemX);
  simT.powers.gust(link0.totemX - 50, tgy - 50, link0.sourceBlowholeX + 80, tgy - 50);
  runTicks(simT, 70);
  assert.equal(simT.sizzle!.pressureLinks[0].totemState, 'plugged', 'Gust should topple Tiki Totem onto Source Blowhole');
  assert.ok(simT.sizzle!.pressureLinks[0].pressure > 0.75, 'Toppled Tiki Totem should fire uphill Super-Vent B');
});

test('Zone 3 Grand Crater Cork: popping launches Gary over Crater Rim; ignoring past corkTiltFailMs fairly tips him into LavaPit #6', () => {
  const cDef = sizzle.craterCork;

  // 1) Boarding and popping with Gust blasts the cork and launches Gary skyward!
  const sim = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 10940 });
  Matter.Body.setPosition(sim.gary.body, { x: cDef.x, y: cDef.y - 24 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  runTicks(sim, 12);
  assert.ok(sim.sizzle!.craterCork.boardedAt > 0, 'Gary standing on Crater Cork should start buildup');
  sim.powers.gust(cDef.x - 20, cDef.y + 10, cDef.x + 150, cDef.y - 180);
  runTicks(sim, 6);
  assert.equal(sim.sizzle!.craterCork.state, 'launched', 'Gust should blow the Grand Crater Cork');
  assert.ok(sim.gary.body.velocity.y < -10 && sim.gary.body.velocity.x >= SIZZLE.corkLaunchVx * 0.85, 'Crater Cork should launch Gary toward the summit');

  // 2) Leaving Gary untouched on the cork tips it fairly after corkTiltFailMs (>= 1.2 s) and toasts him.
  const simFail = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 10940 });
  Matter.Body.setPosition(simFail.gary.body, { x: cDef.x, y: cDef.y - 24 });
  Matter.Body.setVelocity(simFail.gary.body, { x: 0, y: 0 });
  let died = false;
  let tippedAt = -1;
  for (let i = 0; i < 60 * 6 && !died; i++) {
    if (simFail.sizzle!.craterCork.state !== 'tipped') {
      Matter.Body.setPosition(simFail.gary.body, { x: cDef.x, y: simFail.gary.body.position.y });
    }
    simFail.tick();
    if (simFail.sizzle!.craterCork.state === 'tipped' && tippedAt < 0) tippedAt = simFail.now;
    died = simFail.drainEvents().some((e) => e.type === 'death' && e.kind === 'toasted');
  }
  assert.ok(tippedAt >= 1200, `Crater Cork must give >= 1.2 s before tipping, got ${tippedAt} ms`);
  assert.equal(died, true, 'Unpopped Crater Cork tipping should toast Gary in Crater Throat');
});

test('SizzleView builds, updates across all 3 zones, resets, and disposes with zero leaked geometries', () => {
  const scene = new THREE.Scene();
  const view = new SizzleView(scene);
  const sim1 = new Sim({ levelId: 'mt-sizzle', seed: SEED });
  view.update(sim1, false, 1);

  const countGeos = () => {
    const set = new Set<THREE.BufferGeometry>();
    scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry) set.add(m.geometry);
    });
    return set.size;
  };
  const g1 = countGeos();
  assert.ok(g1 >= 5, 'SizzleView should populate shared geometries');

  // Trigger debris + state changes and rebuild on a fresh Sim -> shared geometry count stays flat!
  runTicks(sim1, 20);
  view.update(sim1, false, 0.5);
  const sim2 = new Sim({ levelId: 'mt-sizzle', seed: SEED + 1 });
  view.update(sim2, false, 1);
  assert.equal(countGeos(), g1, 'rebuilding SizzleView across restarts must reuse shared geometries');

  view.dispose();
  assert.equal(scene.children.length, 0);
});

test('Mt. Sizzle spatial polish: flush Bay A raft entry, zero-splat Blowhole #1 ride, and compact HUD guidance', () => {
  // 1) Walking off Bay A rim lands Gary flush on Pumice Raft #0 and triggers sinking.
  const simRaft = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 3560 });
  let boardedRaft0 = false;
  for (let i = 0; i < 240; i++) {
    simRaft.tick();
    simRaft.drainEvents();
    if (simRaft.sizzle!.rafts[0].garyOn) {
      boardedRaft0 = true;
      break;
    }
  }
  assert.equal(boardedRaft0, true, 'Gary should walk flush onto Bay A Pumice Raft #0 without falling in a shore gap');

  // 2) Riding Blowhole #1 safe outer plume (when player-assisted) onto Bay C Spa Gazebo must never splat Gary.
  const simBh = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 6380 });
  let gustedBh = false;
  let splatted = false;
  for (let i = 0; i < 420; i++) {
    if (!gustedBh && simBh.gary.x >= 6425) {
      gustedBh = true;
      simBh.powers.gust(simBh.gary.x - 15, simBh.gary.y + 10, 6520, simBh.gary.y - 120);
    }
    simBh.tick();
    if (simBh.drainEvents().some((e) => e.type === 'death' && e.kind === 'splat')) {
      splatted = true;
      break;
    }
  }
  assert.equal(splatted, false, 'Blowhole #1 outer plume must not kill Gary with fall damage');

  // 2b) Walking blindly into an erupting Blowhole core without player assist toasts Gary fairly.
  const simBhBurn = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 6410 });
  const bh1 = simBhBurn.hazardsOf(VolcanicBlowhole).find((b) => Math.abs(b.x - 6500) < 12)!;
  let toastedByBlowhole = false;
  for (let i = 0; i < 60 * 10; i++) {
    // Keep Gary walking into the vent right as it erupts to verify core lethality.
    if (bh1.phase !== 'erupt' && simBhBurn.gary.x > 6460) {
      Matter.Body.setPosition(simBhBurn.gary.body, { x: 6425, y: simBhBurn.terrain.heightAt(6425) - 24 });
    }
    simBhBurn.tick();
    if (simBhBurn.drainEvents().some((e) => e.type === 'death' && e.kind === 'toasted')) {
      toastedByBlowhole = true;
      break;
    }
  }
  assert.equal(toastedByBlowhole, true, 'Unassisted Gary walking into an erupting Blowhole core must get toasted');

  // 2c) Mushrooms never let Gary phase through on steep uphill slopes (-24 deg) or during respawn protection.
  const simSteep = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 10360 });
  let steepBounced = false;
  for (let i = 0; i < 180; i++) {
    simSteep.tick();
    if (simSteep.drainEvents().some((e) => e.type === 'mushroomBounce')) {
      steepBounced = true;
      break;
    }
  }
  assert.equal(steepBounced, true, 'Steep-slope Mushroom #5 (x=10420) must bounce Gary even right after spawn/respawn');

  // 3) Every SizzleRun guidance pill stays <= 24 chars so the top-right route pill never collides with FAITH.
  const simHud = new Sim({ levelId: 'mt-sizzle', seed: SEED });
  for (const x of [1100, 3800, 5100, 8100, 9400, 10900, 11180]) {
    Matter.Body.setPosition(simHud.gary.body, { x, y: simHud.terrain.heightAt(x) - 24 });
    const gText = simHud.sizzle!.guidance;
    assert.ok(gText.length <= 24, `Sizzle guidance at x=${x} too long (${gText.length} chars): "${gText}"`);
  }
});

test('every Mt. Sizzle trail checkpoint sits outside unsafeCheckpoint lava/crater zones', () => {
  const sim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
  for (const cx of sizzle.checkpoints) {
    assert.equal(
      sim.sizzle!.unsafeCheckpoint(cx),
      false,
      `Mt. Sizzle checkpoint x=${cx} must not lie inside unsafeCheckpoint()`,
    );
  }
});

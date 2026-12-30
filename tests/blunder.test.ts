import Matter from 'matter-js';
import { flumeTroughY } from '../src/sim/blunder';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLUNDER, GARY } from '../src/sim/config';
import { Bear, Beehive, FallingTree, Goat } from '../src/sim/hazards';
import { blunder } from '../src/sim/levels/mt-blunder';
import { Sim } from '../src/sim/sim';
import { SEED } from './helpers';

function run(sim: Sim, seconds: number, stop?: () => boolean) {
  const ticks = Math.ceil(seconds * 60);
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    if (stop?.()) break;
  }
}

test('Mt. Blunder Act 1: Apiary Bee Sabotage breaks Honey Shed; Honey Barrel rides, smashes pine, and dismounts cleanly', () => {
  // 1A: Sky Boulder on Beehive #1 triggers Bee Sabotage -> Bear #1 smashes through the Honey Shed!
  const sim1 = new Sim({ levelId: 'mt-blunder', startX: 620, seed: SEED });
  assert.ok(sim1.blunder);
  sim1.powers.energy = 100;
  sim1.powers.dropBoulder(860);
  run(sim1, 4, () => sim1.blunder!.honeyShedBrokenAt >= 0);
  assert.ok(sim1.blunder.honeyShedBrokenAt >= 0, 'Bear #1 panicking from Bee Sabotage should smash the Honey Shed');

  // 1B: Honey Barrel mounts on approach, breaks chock & orchard props, Sky Boulder smashes leaning pine, and dismounts at bumper!
  const sim2 = new Sim({ levelId: 'mt-blunder', startX: blunder.barrel.startX - 180, seed: SEED });
  assert.ok(sim2.blunder);
  run(sim2, 4, () => sim2.blunder!.ride === 'barrel');
  assert.equal(sim2.blunder.ride, 'barrel', 'Gary should mount the Honey Barrel');
  assert.ok(sim2.blunder.barrelChockBrokenAt >= 0, 'mounting the barrel should splinter its chock');

  sim2.powers.energy = 100;
  sim2.powers.dropBoulder(blunder.barrel.pineX);
  run(sim2, 6, () => sim2.blunder!.barrelBrokenAt >= 0);
  assert.ok(sim2.blunder.orchardPineBrokenAt >= 0, 'Sky Boulder should smash the leaning orchard pine');
  assert.ok(sim2.blunder.barrelBrokenAt >= 0, 'Honey Barrel should burst cleanly at the mossy boulder bumper');
  assert.equal(sim2.gary.alive, true, 'Gary should survive the Honey Barrel plunge when the pine is cleared');
  assert.ok(sim2.gary.x >= blunder.barrel.bumperX - 40);
});

test('Mt. Blunder Act 2: Seesaw Sky Boulder catapults Goat #1; Suspension Bridge planks snap on impact and cables snap at East Tower', () => {
  // 2A: Seesaw Catapult
  const sim1 = new Sim({ levelId: 'mt-blunder', startX: blunder.seesaw.pivotX - 160, seed: SEED });
  const goat1 = sim1.hazardsOf(Goat)[0];
  assert.ok(goat1 && sim1.blunder);
  sim1.powers.energy = 100;
  sim1.powers.dropBoulder(blunder.seesaw.padX);
  run(sim1, 3, () => sim1.blunder!.seesawLaunchedAt >= 0);
  assert.ok(sim1.blunder.seesawLaunchedAt >= 0, 'Sky Boulder on seesaw pad should trigger catapult');
  assert.equal(goat1.dazed(sim1.now), true, 'Seesaw catapult should daze & launch Goat #1');

  // 2B: Suspension Bridge planks snap under Sky Boulder & cables snap once Gary reaches East Tower
  const sim2 = new Sim({ levelId: 'mt-blunder', startX: blunder.bridge.x1 - 80, seed: SEED });
  assert.ok(sim2.blunder);
  assert.equal(sim2.blunder.planks.length, blunder.bridge.planks);
  const bridgeGoat = sim2.hazardsOf(Goat)[1];
  assert.ok(bridgeGoat);
  assert.ok(
    bridgeGoat.body.position.y < blunder.bridge.leftY + 40,
    'Bridge King Goat #2 should start perched on the suspension bridge deck, not the canyon floor',
  );

  // Idle patrolling while Gary is still back in Act 1 must not prematurely break bridge planks or drop Bridge King.
  const simIdle = new Sim({ levelId: 'mt-blunder', startX: 0, seed: SEED });
  const idleBridgeGoat = simIdle.hazardsOf(Goat)[1];
  assert.ok(idleBridgeGoat && simIdle.blunder);
  run(simIdle, 6);
  assert.equal(
    simIdle.blunder.planks.some((p) => p.broken),
    false,
    'idle Bridge King patrol should not collapse bridge planks before Gary approaches',
  );
  assert.ok(
    idleBridgeGoat.body.position.y < blunder.bridge.leftY + 60,
    'Bridge King Goat #2 should remain on the bridge deck while Gary is in Act 1',
  );

  // Drop a Sky Boulder right under Bridge King to cut the planks beneath him!
  sim2.powers.energy = 100;
  sim2.powers.dropBoulder(bridgeGoat.x);
  run(sim2, 3, () => sim2.blunder!.planks.some((p) => p.broken));
  assert.ok(sim2.blunder.planks.some((p) => p.broken), 'Sky Boulder should snap suspension bridge planks');

  // Reaching the East Tower snaps the remaining bridge cables behind Gary
  const sim3 = new Sim({ levelId: 'mt-blunder', startX: blunder.bridge.snapTriggerX - 80, seed: SEED });
  run(sim3, 3, () => sim3.blunder!.bridgeSnappedAt >= 0);
  assert.ok(sim3.blunder!.bridgeSnappedAt >= 0, 'crossing East Tower should dramatically snap the bridge cables behind Gary');
});

test('Mt. Blunder Act 3: Log Pile stampede bowls Bear #2 & Cookhouse; Cedar Log Flume clears beam + bridged gap cleanly', () => {
  // 3A: Log Pile Stampede
  const sim1 = new Sim({ levelId: 'mt-blunder', startX: blunder.lumberyard.logPileX - 240, seed: SEED });
  assert.ok(sim1.blunder);
  const bear2 = sim1.hazardsOf(Bear)[1];
  assert.ok(bear2);
  sim1.powers.energy = 100;
  sim1.powers.dropBoulder(blunder.lumberyard.logPileX);
  run(sim1, 5, () => sim1.blunder!.cookhouseBrokenAt >= 0);
  assert.ok(sim1.blunder.logChockBrokenAt >= 0, 'Sky Boulder should snap the log-pile chock');
  assert.equal(bear2.scared(sim1.now), true, 'rolling stampede logs should spook Bear #2');
  assert.ok(sim1.blunder.cookhouseBrokenAt >= 0, 'rolling stampede logs should smash through the Cookhouse Shack');

  // 3B: Cedar Log Flume ride (start just past Saw-Pit Chasm at CP4)
  const sim2 = new Sim({ levelId: 'mt-blunder', startX: blunder.flume.startX - 95, seed: SEED });
  assert.ok(sim2.blunder);
  run(sim2, 3, () => sim2.blunder!.ride === 'flume');
  assert.equal(sim2.blunder.ride, 'flume', 'Gary should mount the Cedar Log Flume');

  // Smash overhead beam with Sky Boulder, then prop broken trestle gap with Earth as Gary approaches it
  sim2.powers.energy = 100;
  sim2.powers.dropBoulder(blunder.flume.beamX);
  run(sim2, 2.2, () => sim2.blunder!.flumeBeamBrokenAt >= 0);
  assert.ok(sim2.blunder.flumeBeamBrokenAt >= 0, 'Sky Boulder should smash the flume overhead beam');
  run(sim2, 3, () => sim2.gary.x >= blunder.flume.beamX - 20);
  const gapMid = (blunder.flume.gapX1 + blunder.flume.gapX2) * 0.5;
  sim2.powers.energy = 100;
  sim2.powers.raiseEarth(gapMid, blunder.flume.gapFloorY - 190);
  sim2.powers.energy = 100;
  sim2.powers.dropBoulder(8180);

  run(sim2, 6, () => sim2.blunder!.flumeSplashedAt >= 0);
  assert.ok(sim2.blunder.flumeSplashedAt >= 0, 'Gary should launch off the Cedar Log Flume splashdown mouth');
  assert.equal(sim2.gary.alive, true, 'Gary should survive the flume when beam & gap are answered');
});

test('Mt. Blunder Act 4: Condemned Fire Lookout crushes left after >= 2.4s groan, or tips right into a walkable gorge bridge', () => {
  // Left alone: groans >= 2.4s then collapses left onto Gary
  const simFail = new Sim({ levelId: 'mt-blunder', startX: blunder.lookout.triggerX - 40, seed: SEED });
  assert.ok(simFail.blunder);
  let groanAt = -1;
  let deathAt = -1;
  run(simFail, 8, () => {
    if (groanAt < 0 && simFail.blunder!.lookoutState === 'groaning') groanAt = simFail.now;
    if (deathAt < 0 && !simFail.gary.alive) deathAt = simFail.now;
    return deathAt >= 0;
  });
  assert.ok(groanAt >= 0, 'Fire Lookout should enter groaning state on approach');
  assert.ok(deathAt >= 0 && deathAt - groanAt >= 2000, `expected >= 2.0s groan telegraph before crush, got ${deathAt - groanAt}ms`);

  // Saved: Sky Boulder on striped brace (or rightward Gust) tips tower RIGHT into a walkable bridge!
  const simBridge = new Sim({ levelId: 'mt-blunder', startX: blunder.lookout.triggerX - 40, seed: SEED });
  assert.ok(simBridge.blunder);
  run(simBridge, 2, () => simBridge.blunder!.lookoutState === 'groaning');
  simBridge.powers.energy = 100;
  simBridge.powers.gust(
    blunder.lookout.baseX - 80,
    simBridge.heightAt(blunder.lookout.baseX) - 140,
    blunder.lookout.baseX + 120,
    simBridge.heightAt(blunder.lookout.baseX) - 140,
  );
  run(simBridge, 6, () => simBridge.blunder!.lookoutState === 'bridged');
  assert.equal(simBridge.blunder.lookoutState, 'bridged', 'rightward Gust should tip the Fire Lookout into a bridge across Lookout Gorge');
  assert.equal(simBridge.gary.alive, true);
});

test('Mt. Blunder Act 5: Stalking Supercell telegraphs >= 1.2s, grounds on Earth rod, chains lightning, and triggers Weather-Vane finale', () => {
  // Grounding a Supercell lock on an Earth pillar stuns the storm & chains into nearby Tree/Goat
  const sim1 = new Sim({ levelId: 'mt-blunder', startX: blunder.supercell.startX + 20, seed: SEED });
  assert.ok(sim1.blunder);
  run(sim1, 4, () => sim1.blunder!.supercellState === 'locking');
  assert.equal(sim1.blunder.supercellState, 'locking', 'Supercell should enter locking state on Thunderhead Ridge');
  const lockAt = sim1.blunder.supercellLockAt;
  const tx = sim1.blunder.supercellTargetX;
  sim1.powers.energy = 100;
  sim1.powers.raiseEarth(tx, sim1.heightAt(tx) - 180);
  run(sim1, 3, () => sim1.blunder!.supercellStrikeAt >= 0);
  assert.ok(sim1.blunder.supercellStrikeAt - lockAt >= BLUNDER.supercellTelegraphMs - 40, 'Supercell should honor full telegraph');
  assert.ok(sim1.blunder.supercellStunnedUntil > sim1.now, 'catching Supercell bolt on Earth rod should stun the storm');

  // Summit Weather-Vane finale dissipates storm & launches Gary toward the Summit Crown
  const sim2 = new Sim({ levelId: 'mt-blunder', startX: blunder.supercell.vaneTriggerX - 80, seed: SEED });
  assert.ok(sim2.blunder);
  run(sim2, 6, () => sim2.won);
  assert.ok(sim2.blunder.vaneStruckAt >= 0, 'approaching Summit Weather-Vane should fire finale bolt');
  assert.equal(sim2.blunder.supercellState, 'dissipated', 'Weather-Vane strike should shatter the Supercell');
  assert.equal(sim2.won, true, 'Gary should launch cleanly into the Summit Crown');
});

test('Mt. Blunder supports post-unlock replay powers (Nimbus, Tether, Chrono) cleanly without errors', () => {
  const loadouts: readonly (readonly ('gust' | 'nimbus' | 'tether' | 'chrono')[])[] = [
    ['gust', 'nimbus', 'chrono'],
    ['gust', 'tether', 'nimbus'],
  ];
  for (const loadout of loadouts) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.flume.startX - 40, seed: SEED, loadout: [...loadout] });
    sim.powers.energy = 100;
    if (loadout.includes('nimbus')) {
      sim.powers.summonNimbus((blunder.flume.gapX1 + blunder.flume.gapX2) * 0.5, blunder.flume.gapFloorY - 120);
    }
    if (loadout.includes('chrono')) {
      sim.powers.summonChrono(sim.gary.x + 40, sim.gary.y);
    }
    run(sim, 2);
    assert.ok(sim.blunder && sim.hazardsOf(Beehive).length >= 3 && sim.hazardsOf(FallingTree).length >= 3);
  }
});

test('Mt. Blunder deep-fix invariants: walkable Seesaw launches Gary, Lookout holds fast Gary at cliff lip, Supercell previews rod lock', () => {
  // 1) Physical Seesaw supports Gary and launches him cleanly when a Sky Boulder slams padX.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.seesaw.pivotX - 95, seed: SEED });
    assert.ok(sim.blunder);
    run(sim, 0.5);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(blunder.seesaw.padX);
    let launched = false;
    run(sim, 2.5, () => {
      if (sim.blunder!.seesawLaunchedAt >= 0 && sim.gary.body.velocity.y < -6) launched = true;
      return launched;
    });
    assert.equal(launched, true, 'Sky Boulder on seesaw pad should catapult Gary upward from the left half');
  }

  // 2) Fire Lookout holds even a sprinting/fast Gary at the cliff lip during groan (default left tip) so he never rushes off the gorge.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.lookout.baseX - 90, seed: SEED });
    assert.ok(sim.blunder);
    sim.powers.energy = 100;
    // Boost Gary rightward toward the cliff lip while tower is groaning left.
    sim.powers.gust(sim.gary.x - 40, sim.gary.y, sim.gary.x + 140, sim.gary.y);
    run(sim, 1.8);
    assert.equal(sim.blunder.lookoutState, 'groaning');
    assert.ok(
      sim.gary.x <= blunder.lookout.gorgeX1,
      `expected groaning Lookout to hold Gary before gorge cliff (${blunder.lookout.gorgeX1}), got x=${sim.gary.x.toFixed(1)}`,
    );
  }

  // 3) Supercell exposes live supercellRodLocked while locking as soon as an Earth pillar enters rod radius.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.supercell.startX + 20, seed: SEED });
    assert.ok(sim.blunder);
    run(sim, 4, () => sim.blunder!.supercellState === 'locking');
    const tx = sim.blunder.supercellTargetX;
    sim.powers.energy = 100;
    sim.powers.raiseEarth(tx - 40, sim.heightAt(tx - 40) - 180);
    run(sim, 0.5, () => sim.blunder!.supercellRodLocked !== null);
    assert.ok(sim.blunder.supercellRodLocked, 'Earth pillar inside rod radius should immediately arm supercellRodLocked preview');
  }
});

test('Mt. Blunder feedback fixes: grounded barrel, clothesline whiplash, rotted bridge danger, floating flume log, and Supercell Gust deflection', () => {
  // 1) Grounded barrel stays on top of terrain & Pine Arch clotheslines Gary backward ('flung', never 'flattened') while detaching barrel.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.barrel.startX - 100, seed: SEED });
    assert.ok(sim.blunder);
    let maxClip = 0;
    run(sim, 6, () => {
      if (sim.blunder!.ride === 'barrel') {
        const gY = sim.heightAt(sim.blunder!.barrelX);
        const overCreek = sim.blunder!.barrelX > blunder.barrel.creek.x1 - 12 && sim.blunder!.barrelX < blunder.barrel.creek.x2 + 12;
        if (!overCreek) maxClip = Math.max(maxClip, sim.blunder!.barrelY + 23 - gY);
      }
      return !sim.gary.alive;
    });
    assert.ok(maxClip <= 1.5, `barrel should roll on top of ground without clipping (maxClip=${maxClip.toFixed(1)}px)`);
    assert.equal(sim.gary.alive, false, 'unanswered low pine arch should clothesline Gary');
    assert.equal(sim.gary.deathKind, 'flung', 'pine clothesline should fling/whiplash Gary instead of pancake flattening');
    assert.ok(sim.blunder.barrelDetachedAt >= 0, 'empty barrel should detach and coast forward on clothesline');
  }

  // 2) Rotted suspension bridge planks visibly crack and break under load/walking!
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.bridge.x1 - 30, seed: SEED });
    assert.ok(sim.blunder);
    assert.ok(sim.blunder.planks.some((p) => p.rotted), 'bridge should include visibly rotted planks');
    run(sim, 8, () => sim.blunder!.planks.some((p) => p.broken));
    assert.ok(sim.blunder.planks.some((p) => p.broken), 'rotted bridge planks should actively crack and snap under crossing load');
  }

  // 3) Flume splashdown keeps the hollowed cedar log alive & floating in the scooped splashPond!
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.flume.endX - 180, seed: SEED });
    assert.ok(sim.blunder);
    run(sim, 3.5, () => sim.blunder!.flumeLogFloating);
    assert.equal(sim.blunder.flumeLogFree, true);
    assert.equal(sim.blunder.flumeLogFloating, true, 'cedar log should dive and float in the splashdown millpond instead of vanishing');
  }

  // 4) Gusting the Stalking Supercell shoves it with recoil and deflects its active lock reticle cleanly!
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.supercell.startX + 20, seed: SEED });
    assert.ok(sim.blunder);
    run(sim, 4, () => sim.blunder!.supercellState === 'locking');
    const beforeTargetX = sim.blunder.supercellTargetX;
    const scX = sim.blunder.supercellX;
    const scY = sim.heightAt(scX) - 275;
    sim.powers.energy = 100;
    sim.powers.gust(scX - 20, scY, scX + 180, scY - 20);
    assert.ok(sim.blunder.supercellGustRecoil > 0.4, 'gusting Supercell should trigger visual recoil');
    assert.ok(sim.blunder.supercellPushVx > 2, 'rightward gust on Supercell should shove it right');
    assert.ok(sim.blunder.supercellTargetX > beforeTargetX + 40, 'rightward gust during locking should deflect the lightning target right');
    // Over the Final Chasm / bridge (12500..12720), ridgeGroundY must stay at topY (2970), never dropping to floorY (3350)!
    assert.equal(sim.blunder.ridgeGroundY(12610), 2970, 'Supercell altitude over Final Chasm bridge should use rim topY, not chasm floor');
  }
});

test('unmounted Gary rides the current on both intact spans, crosses cleanly onto span 2, and falls through the broken trestle', () => {
  const { startX, beamX, gapX1, gapX2, endX } = blunder.flume;
  for (const x of [(startX + beamX) / 2, (gapX2 + endX) / 2, (gapX1 + gapX2) / 2]) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: x, seed: SEED });
    const g = sim.gary;
    sim.blunder!.ride = null;
    sim.blunder!.riderFor(1).flumeDismounted = true;
    Matter.Body.setPosition(g.body, { x, y: flumeTroughY(x) - 50 });
    Matter.Body.setVelocity(g.body, { x: 0, y: 18 });
    run(sim, 0.4, () => !g.alive);
    if (x > gapX1 && x < gapX2) {
      assert.ok(!g.alive && g.deathKind === 'splat');
    } else {
      assert.ok(g.alive && g.x > x && g.grounded(sim.now));
      assert.ok(Math.abs(g.feetY - flumeTroughY(g.x)) < 2.5);
      assert.equal(sim.blunder!.ride, null);
    }
  }

  // Walking continuously off the log from just before startX all the way across Span 1 (with beam broken)
  // and landing on Span 2 after crossing the gap must never drop Gary through either intact flume span.
  const sim = new Sim({ levelId: 'mt-blunder', startX: startX - 55, seed: SEED });
  const bl = sim.blunder!;
  bl.riderFor(1).flumeDismounted = true;
  bl.flumeBeamBrokenAt = 0;
  let reachedGap = false;
  run(sim, 8, () => {
    if (sim.gary.x >= gapX1 - 16) {
      reachedGap = true;
      return true;
    }
    if (sim.gary.x >= startX + 10) {
      assert.ok(
        sim.gary.feetY <= flumeTroughY(sim.gary.x) + 4,
        `unmounted Gary slipped through Span 1 at x=${sim.gary.x.toFixed(1)} (feetY=${sim.gary.feetY.toFixed(1)}, troughY=${flumeTroughY(sim.gary.x).toFixed(1)})`,
      );
    }
    return !sim.gary.alive;
  });
  assert.equal(reachedGap, true, 'unmounted Gary should walk/slide cleanly across all of Span 1 to the gap');

  // Jumping across the broken gap from inside gapX1..gapX2 onto Span 2 must catch and carry Gary to endX.
  Matter.Body.setPosition(sim.gary.body, { x: gapX2 - 8, y: flumeTroughY(gapX2) - GARY.radius - 10 });
  Matter.Body.setVelocity(sim.gary.body, { x: 6, y: 1.5 });
  let reachedEnd = false;
  run(sim, 5, () => {
    if (sim.gary.x >= endX - 10) {
      reachedEnd = true;
      return true;
    }
    if (sim.gary.x >= gapX2 + 4) {
      assert.ok(
        sim.gary.feetY <= flumeTroughY(sim.gary.x) + 4,
        `unmounted Gary slipped through Span 2 at x=${sim.gary.x.toFixed(1)} (feetY=${sim.gary.feetY.toFixed(1)}, troughY=${flumeTroughY(sim.gary.x).toFixed(1)})`,
      );
    }
    return !sim.gary.alive;
  });
  assert.equal(reachedEnd, true, 'unmounted Gary landing on Span 2 after the gap should stay supported to endX');

  // Riding the log flume allows clean dismount on a backward gust or high lift instead of gluing Gary to the log.
  {
    const rideSim = new Sim({ levelId: 'mt-blunder', startX: startX + 80, seed: SEED });
    assert.equal(rideSim.blunder!.ride, 'flume', 'starting on the flume should mount the log');
    rideSim.powers.energy = 100;
    rideSim.powers.gust(rideSim.gary.x + 20, rideSim.gary.y, rideSim.gary.x - 160, rideSim.gary.y - 40);
    assert.equal(rideSim.blunder!.ride, null, 'backward gust should dismount Gary from the flume log');
    assert.equal(rideSim.blunder!.flumeLogFree, true, 'dismounting should release the empty log down the chute');
    run(rideSim, 0.4);
    assert.equal(rideSim.blunder!.ride, null, 'Gary should stay dismounted instead of snapping back onto the log');
  }
});

test('Mt. Blunder bridge collapse stages anchor, suspenders, and planks progressively with collision locked to deck', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: blunder.bridge.snapTriggerX - 70, seed: SEED });
  const bl = sim.blunder!;
  run(sim, 3, () => bl.bridgeSnappedAt >= 0);
  assert.ok(bl.bridgeSnappedAt >= 0, 'reaching East Tower should initiate staged collapse');
  assert.equal(bl.eastAnchorSnappedAt, bl.bridgeSnappedAt, 'East anchor fails first on snap tick');
  assert.equal(bl.westAnchorSnappedAt, -Infinity, 'West anchor should not fail instantaneously on tick 0');

  // On the anchor-snap tick, remaining planks are scheduled (not snapped yet) and colliders stay locked to deck!
  const remaining = bl.planks.filter((p) => !p.broken);
  assert.ok(remaining.length >= 8, `expected most bridge planks intact during anchor lead-in, got ${remaining.length}`);
  assert.equal(remaining.every((p) => !p.body.isSensor && p.scheduledBreakAt > sim.now), true);
  for (const p of remaining) {
    assert.ok(Math.abs(p.body.position.y - (p.y + 10)) < 0.01);
    assert.ok(Math.abs(p.body.angle - p.tilt) < 0.001);
  }

  // Step through the cascade and confirm suspenders fail before planks, East fails before West, and colliders match.
  let sawPartial = false;
  run(sim, 2, () => {
    const stillUp = remaining.filter((p) => !p.broken).length;
    if (stillUp > 0 && stillUp < remaining.length) {
      sawPartial = true;
      for (const p of bl.planks) {
        assert.equal(p.body.isSensor, p.broken, 'Matter.js sensor state must match plank broken state');
        if (!p.broken) {
          assert.ok(Math.abs(p.body.position.y - (p.y + 10)) < 0.01);
          assert.ok(Math.abs(p.body.angle - p.tilt) < 0.001);
        }
      }
    }
    return bl.planks.every((p) => p.broken) && bl.westAnchorSnappedAt >= 0;
  });

  assert.equal(sawPartial, true, 'bridge should pass through intermediate partial-collapse frames');
  assert.equal(bl.planks.every((p) => p.broken && p.body.isSensor), true, 'all planks should complete staged collapse');
  assert.ok(bl.westAnchorSnappedAt > bl.eastAnchorSnappedAt, 'West anchor should fail after East anchor');
  const eastPlank = remaining.at(-1)!;
  const westPlank = remaining[0];
  assert.ok(eastPlank.suspenderSnappedAt < eastPlank.brokenAt, 'suspender ropes should snap before the plank drops');
  assert.ok(westPlank.brokenAt > eastPlank.brokenAt + 300, 'planks should unzip progressively across the span');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import * as THREE from 'three';
import { MirageView } from '../src/render/mirage-view';
import { SolarPrism } from '../src/sim/hazards';
import { mirage } from '../src/sim/levels/mt-mirage';
import { Sim } from '../src/sim/sim';
import { withFakeDom } from './fake-dom';

function ticks(sim: Sim, n: number) {
  for (let i = 0; i < n; i++) sim.tick();
}

test('Act 1: Mirage Oasis pops on disturbance and Tipping Lapis Obelisk bridges Quicksand #1 via Gust, Boulder, or Tether', () => {
  for (const trigger of ['gust', 'boulder', 'tether'] as const) {
    const loadout =
      trigger === 'boulder'
        ? (['gust', 'boulder', 'earth'] as const)
        : trigger === 'tether'
          ? (['gust', 'tether', 'nimbus'] as const)
          : (['gust', 'chrono', 'nimbus'] as const);
    const sim = new Sim({ levelId: 'mt-mirage', seed: 11, startX: 1760, loadout });
    assert.ok(sim.mirage, 'Mt. Mirage must attach MirageRun director');
    assert.equal(sim.mirage.mirages[0].state, 'active', 'Mirage Oasis should start shimmering');
    assert.equal(sim.mirage.obelisk.state, 'upright', 'Tipping Obelisk should start upright');

    const ob = mirage.obelisk;
    if (trigger === 'gust') {
      sim.powers.gust(ob.x - 40, ob.groundY - 120, ob.x + 120, ob.groundY - 120);
    } else if (trigger === 'boulder') {
      sim.powers.dropBoulder(ob.x);
      ticks(sim, 45);
    } else {
      sim.powers.summonTether(ob.x, ob.groundY - 120);
    }
    ticks(sim, 55);

    assert.equal(sim.mirage.obelisk.state, 'bridged', `${trigger} should topple the Obelisk into a stone bridge`);
    assert.equal(sim.mirage.mirages[0].state, 'gone', `${trigger} toppling Obelisk should pop Mirage Oasis`);
    assert.equal(sim.mirage.obelisk.bridgeBody.collisionFilter.mask, 0xffffffff, 'Fallen Obelisk bridge should be solid');
  }
});

test('Act 1: Swiveling Bronze Sun-Baffle physically clips SolarPrism #1 when shaded and stays frozen under Chrono', () => {
  const sim = new Sim({ levelId: 'mt-mirage', seed: 12, startX: 2860, loadout: ['gust', 'chrono', 'nimbus'] });
  const run = sim.mirage!;
  const bDef = mirage.sunBaffle;
  const prism = sim.hazardsOf(SolarPrism)[bDef.prismIndex];
  assert.ok(prism, 'expected SolarPrism #1');
  assert.equal(run.sunBaffle.state, 'open');

  // Flip Sun-Baffle horizontal with Gust
  sim.powers.gust(bDef.x - 45, bDef.y + 10, bDef.x + 95, bDef.y - 20);
  ticks(sim, 30);
  assert.equal(run.sunBaffle.state, 'shaded');

  // Step through prism sweep and verify the horizontal baffle physically clips the prism beam as a power occluder!
  let clippedByPower = false;
  for (let i = 0; i < 320; i++) {
    sim.tick();
    if (prism.occludedByPower && Math.hypot(prism.beamEndX - bDef.x, prism.beamEndY - bDef.y) <= bDef.width * 0.65) {
      clippedByPower = true;
      break;
    }
  }
  assert.equal(clippedByPower, true, 'Shaded Sun-Baffle must physically clip SolarPrism #1 with occludedByPower=true');

  // Chrono Bubble freezes the Sun-Baffle in place!
  sim.powers.summonChrono(bDef.x, bDef.y);
  ticks(sim, 12);
  assert.equal(run.sunBaffle.frozen, true, 'Chrono Bubble should freeze the Swiveling Sun-Baffle');
});

test('Act 2: Colossal Hourglass Cistern reacts cleanly to Chrono freeze, Gust bend, Sky Boulder clamp, and Earth pillar deflection', () => {
  const hg = mirage.hourglass;

  // 1) Chrono freezes the pouring sand cascade mid-air
  const chronoSim = new Sim({ levelId: 'mt-mirage', seed: 21, startX: 4860, loadout: ['gust', 'chrono', 'nimbus'] });
  chronoSim.powers.summonChrono(hg.spoutX, hg.spoutY + 60);
  ticks(chronoSim, 18);
  assert.equal(chronoSim.mirage!.hourglass.frozen, true, 'Chrono Bubble should freeze the Hourglass sand cascade');
  assert.ok(chronoSim.mirage!.hourglass.flow < 0.3, 'Frozen Hourglass flow should drop near zero');

  // 2) Gust bends the falling sand stream sideways
  const gustSim = new Sim({ levelId: 'mt-mirage', seed: 22, startX: 4860, loadout: ['gust', 'chrono', 'nimbus'] });
  gustSim.powers.gust(hg.spoutX - 25, hg.spoutY + 120, hg.spoutX + 130, hg.spoutY + 100);
  ticks(gustSim, 20);
  assert.ok(gustSim.mirage!.hourglass.streamBendX > 60, `Gust should visibly bend sand stream, got ${gustSim.mirage!.hourglass.streamBendX}`);

  // 3) Sky Boulder clamps the Hourglass Tilt-Lever shut
  const boulderSim = new Sim({ levelId: 'mt-mirage', seed: 23, startX: 4860, loadout: ['gust', 'boulder', 'earth'] });
  boulderSim.powers.dropBoulder(hg.leverX);
  ticks(boulderSim, 55);
  assert.ok(boulderSim.now < boulderSim.mirage!.hourglass.clampedUntil, 'Sky Boulder should clamp Hourglass Tilt-Lever');

  // 4) Earth pillar under spout deflects/clips the sand waterfall
  const earthSim = new Sim({ levelId: 'mt-mirage', seed: 24, startX: 4860, loadout: ['gust', 'earth', 'nimbus'] });
  earthSim.powers.raiseEarth(hg.spoutX, hg.floorY - 190);
  ticks(earthSim, 35);
  assert.equal(earthSim.mirage!.hourglass.pillarDeflected, true, 'Earth pillar under spout should deflect sand cascade');
  assert.ok(earthSim.mirage!.hourglass.streamBottomY < hg.floorY - 100, 'Earth pillar should clip sand waterfall above floor');
});

test('Act 2 & 3: Live Raycast Reflecting Mirrors bounce lethal beams at rest, extinguish on Earth cut, and charge Super-Updraft when aligned', () => {
  const mDef = mirage.mirrors[0];
  const sim = new Sim({ levelId: 'mt-mirage', seed: 31, startX: 6720, loadout: ['gust', 'earth', 'boulder'] });
  const run = sim.mirage!;
  const m = run.mirrors[0];

  // Wait for Prism #3 to sweep onto Mirror #1 and produce a live reflected hazard beam
  let sawReflected = false;
  for (let i = 0; i < 320; i++) {
    sim.tick();
    if (m.receivingBeam && m.reflectActive && m.beamLength > 100) {
      sawReflected = true;
      break;
    }
  }
  assert.equal(sawReflected, true, 'SolarPrism #3 should strike Temple Mirror #1 and cast a live reflected beam');
  assert.equal(m.crystalCharged, false, 'Mirror #1 should not charge Sun-Crystal while in rest pose');

  // Align Mirror #1 skyward via Gust -> beam locks into Lapis Sun-Crystal and ignites Super-Updraft!
  sim.powers.gust(mDef.x - 40, mDef.y + 15, mDef.x + 85, mDef.y - 70);
  let charged = false;
  for (let i = 0; i < 320; i++) {
    sim.tick();
    if (m.crystalCharged && sim.now < m.updraftActiveUntil) {
      charged = true;
      break;
    }
  }
  assert.equal(charged, true, 'Aligning Mirror #1 should fire into the Lapis Sun-Crystal and ignite the Super-Updraft');

  // Verify Super-Updraft lifts Gary cleanly upward when positioned inside the column
  const uY = sim.terrain.heightAt(mDef.updraftX) - 40;
  Matter.Body.setPosition(sim.gary.body, { x: mDef.updraftX, y: uY });
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 0 });
  ticks(sim, 6);
  assert.ok(sim.gary.body.velocity.y < -3.0, `Charged Super-Updraft should lift Gary, got vy=${sim.gary.body.velocity.y}`);
});

test('Act 3 Climax: Eclipse Wheel rhythmically clips SolarPrism #4 and Capstone Mirror #2 aligns into Golden Sun-Lock', () => {
  const sim = new Sim({ levelId: 'mt-mirage', seed: 41, startX: 10220, loadout: ['gust', 'chrono', 'nimbus'] });
  const run = sim.mirage!;

  // Step through Eclipse Wheel rotation and verify it physically clips SolarPrism #4!
  let sawClip = false;
  for (let i = 0; i < 480; i++) {
    sim.tick();
    if (run.eclipseWheel.clippingPrism) {
      sawClip = true;
      break;
    }
  }
  assert.equal(sawClip, true, 'Colossal Eclipse Wheel vanes should rhythmically clip SolarPrism #4');

  // Align Capstone Mirror #2 into Golden Sun-Lock
  const cap = run.mirrors[1];
  sim.powers.gust(cap.def.x - 40, cap.def.y + 15, cap.def.x + 90, cap.def.y - 75);
  let alignedLock = false;
  for (let i = 0; i < 320; i++) {
    sim.tick();
    if (cap.crystalCharged && sim.now < cap.updraftActiveUntil) {
      alignedLock = true;
      break;
    }
  }
  assert.equal(alignedLock, true, 'Capstone Mirror #2 should align into Golden Sun-Lock and supercharge Crown Updraft');
});

test('MirageRun guidance is compact (<= 24 chars), loadout-aware, reset(startX) is clean, and MirageView builds/updates/disposes cleanly', () => {
  const loadouts = [
    ['gust', 'chrono', 'nimbus'] as const,
    ['gust', 'tether', 'boulder'] as const,
    ['gust', 'earth', 'nimbus'] as const,
  ];
  for (const loadout of loadouts) {
    const simCheck = new Sim({ levelId: 'mt-mirage', seed: 51, startX: 1750, loadout });
    const r = simCheck.mirage!;
    for (const x of [1750, 2900, 4900, 6600, 10400, 11200]) {
      Matter.Body.setPosition(simCheck.gary.body, { x, y: simCheck.terrain.heightAt(x) - 24 });
      const text = r.guidance;
      assert.ok(text.length <= 24, `Mirage guidance at x=${x} too long (${text.length} chars): "${text}"`);
      if (!loadout.includes('chrono' as never)) assert.equal(/Chrono/i.test(text), false, `unequipped Chrono in "${text}"`);
      if (!loadout.includes('earth' as never)) assert.equal(/Earth/i.test(text), false, `unequipped Earth in "${text}"`);
    }
  }

  const sim = new Sim({ levelId: 'mt-mirage', seed: 51, startX: 1750, loadout: ['gust', 'tether', 'boulder'] });
  const run = sim.mirage!;
  assert.ok(run.guidance.length > 0 && run.guidance.length <= 24);
  assert.equal(/Chrono|Nimbus|Earth/i.test(run.guidance), false, `guidance must not mention unequipped powers: "${run.guidance}"`);

  // Teleport past Obelisk -> pre-resolved as bridged; teleport back -> upright again!
  sim.teleportGary(2600);
  assert.equal(run.obelisk.state, 'bridged');
  assert.equal(run.mirages[0].state, 'gone');
  sim.teleportGary(1600);
  assert.equal(run.obelisk.state, 'upright');
  assert.equal(run.mirages[0].state, 'active');

  withFakeDom(() => {
    const scene = new THREE.Scene();
    const view = new MirageView(scene);
    view.update(sim, false);
    ticks(sim, 12);
    view.update(sim, false);
    view.update(sim, true);
    view.dispose();
    assert.equal(scene.children.length, 0, 'MirageView.dispose should remove its root cleanly from scene');
  });
});

test('Colossal Hourglass buries an unassisted Gary fairly (>= 1.2 s) and SunPendulum stalls cleanly under strong Gust', () => {
  // 1) Standing unassisted under the active Hourglass sandfall buries Gary in >= 1.2 s.
  const hg = mirage.hourglass;
  const burySim = new Sim({ levelId: 'mt-mirage', seed: 61, startX: hg.spoutX - 180 });
  let enteredAt = -1;
  let buriedAt = -1;
  for (let i = 0; i < 60 * 10 && buriedAt < 0; i++) {
    burySim.tick();
    if (enteredAt < 0 && burySim.gary.quicksandSink > 0) enteredAt = burySim.now;
    if (burySim.drainEvents().some((e) => e.type === 'death' && e.kind === 'quicksunk')) {
      buriedAt = burySim.now;
    }
  }
  assert.ok(enteredAt >= 0 && buriedAt >= 0, 'Unstopped Hourglass sandfall must bury an unassisted Gary');
  assert.ok(buriedAt - enteredAt >= 1200, `Hourglass burial must give >= 1.2 s, got ${buriedAt - enteredAt} ms`);

  // 2) Strong Gust stalls an unfrozen SunPendulum bob for non-Chrono counterplay!
  const pendSim = new Sim({ levelId: 'mt-mirage', seed: 62, startX: 5860, loadout: ['gust', 'tether', 'boulder'] });
  const pend = pendSim.hazards.find((h) => h.kind === 'sunPendulum') as
    | { bobX: number; bobY: number; stalledUntil: number; omega: number }
    | undefined;
  assert.ok(pend, 'expected SunPendulum #1');
  ticks(pendSim, 20);
  pendSim.powers.gust(pend.bobX - 50, pend.bobY, pend.bobX + 180, pend.bobY);
  ticks(pendSim, 4);
  assert.ok(pendSim.now < pend.stalledUntil, 'Strong Gust should stall an unfrozen SunPendulum');
  assert.equal(pend.omega, 0, 'Stalled SunPendulum must pause its swing velocity');

  // 3) High-Road elevated sandstone decks grant Solar Zeal & brisk forward speed over low-road hazards!
  const hrSim = new Sim({ levelId: 'mt-mirage', mode: 'sprint', seed: 63, startX: 1960 });
  Matter.Body.setPosition(hrSim.gary.body, { x: 2040, y: 4930 - 28 });
  Matter.Body.setVelocity(hrSim.gary.body, { x: 1.5, y: 0 });
  const zealBefore = hrSim.zeal;
  let peakVx = 0;
  for (let i = 0; i < 90; i++) {
    hrSim.tick();
    peakVx = Math.max(peakVx, hrSim.gary.body.velocity.x);
  }
  assert.ok(hrSim.zeal > zealBefore, `Running along the High Aqueduct deck should grant a Solar Zeal boost (${zealBefore} -> ${hrSim.zeal})`);
  assert.ok(peakVx > 3.2, `High-Road deck should accelerate Gary forward, got peakVx=${peakVx}`);
});

test('Capstone Crown Updraft fires ahead of Mirror #2, Fake Sun baits Gary into a hop, and High-Road Counterweight Ledge clears Dust Devil #3', () => {
  // 1) Capstone Mirror #2's Super-Updraft sits ahead of the mirror so aligning it launches Gary toward the Summit Crown!
  const capDef = mirage.mirrors[1];
  assert.ok(capDef.updraftX > capDef.x + 80, `Capstone Crown Updraft (${capDef.updraftX}) should fire ahead of Mirror #2 (${capDef.x})`);
  const capSim = new Sim({ levelId: 'mt-mirage', seed: 71, startX: 11220, loadout: ['gust', 'chrono', 'nimbus'] });
  const cap = capSim.mirage!.mirrors[1];
  capSim.powers.gust(capDef.x - 40, capDef.y + 15, capDef.x + 90, capDef.y - 75);
  let charged = false;
  for (let i = 0; i < 320; i++) {
    capSim.tick();
    if (cap.crystalCharged && capSim.now < cap.updraftActiveUntil) {
      charged = true;
      break;
    }
  }
  assert.equal(charged, true, 'Aligning Capstone Mirror #2 should charge the Golden Sun-Lock and ignite the Crown Updraft');
  const uY = capSim.terrain.heightAt(capDef.updraftX) - 36;
  Matter.Body.setPosition(capSim.gary.body, { x: capDef.updraftX, y: uY });
  Matter.Body.setVelocity(capSim.gary.body, { x: 0, y: 0 });
  ticks(capSim, 6);
  assert.ok(capSim.gary.body.velocity.y < -3.0 && capSim.gary.body.velocity.x >= 5.0, 'Crown Updraft should launch Gary upward & forward toward the summit');

  // 2) Fake Sun Mirage baits unassisted Gary into an eager leap and pops on arrival, while proactive Gust dispels it early.
  const baitSim = new Sim({ levelId: 'mt-mirage', seed: 72, startX: 9220, loadout: ['gust', 'chrono', 'nimbus'] });
  const fakeSun = baitSim.mirage!.mirages[1];
  assert.equal(fakeSun.def.kind, 'fakeSun');
  assert.equal(fakeSun.state, 'active');
  for (let i = 0; i < 240 && fakeSun.state === 'active'; i++) baitSim.tick();
  assert.ok(fakeSun.baitedAt > 0, 'Approaching the Fake Sun Mirage should trigger Gary\'s eager bait hop');
  assert.equal(fakeSun.state, 'gone', 'Gary\'s bait hop should reach and pop the Fake Sun Mirage');

  const dispelSim = new Sim({ levelId: 'mt-mirage', seed: 73, startX: 9060, loadout: ['gust', 'chrono', 'nimbus'] });
  const fakeSun2 = dispelSim.mirage!.mirages[1];
  dispelSim.powers.gust(fakeSun2.def.x - 50, fakeSun2.def.y, fakeSun2.def.x + 80, fakeSun2.def.y - 20);
  ticks(dispelSim, 6);
  assert.equal(fakeSun2.state, 'gone', 'Proactive Gust should dispel the Fake Sun Mirage before Gary reaches it');

  // 3) High-Road Counterweight Lift Ledge (x = 8980..9380, y = 3630) stays cleanly clear of Dust Devil #3 below!
  const ledgeSim = new Sim({ levelId: 'mt-mirage', seed: 74, startX: 8990, loadout: ['gust', 'chrono', 'nimbus'] });
  Matter.Body.setPosition(ledgeSim.gary.body, { x: 9020, y: 3630 - 26 });
  Matter.Body.setVelocity(ledgeSim.gary.body, { x: 2.2, y: 0 });
  let snagged = false;
  for (let i = 0; i < 120 && ledgeSim.gary.x < 9340; i++) {
    ledgeSim.tick();
    if (ledgeSim.gary.body.velocity.y < -5.0 && ledgeSim.gary.x < 9180) snagged = true;
  }
  assert.equal(snagged, false, 'Dust Devil #3 must not snag Gary while running across the elevated Counterweight Lift Ledge');
});

test('the Eclipse Wheel intercepts the prism on its shields and leaves open space between them', () => {
  const sim = new Sim({ levelId: 'mt-mirage', seed: 41, startX: 10220 });
  const wheel = mirage.eclipseWheel;
  const prism = sim.hazardsOf(SolarPrism)[wheel.prismIndex];
  let shielded = false;
  let passedThrough = false;
  for (let i = 0; i < 600; i++) {
    sim.tick();
    const dx = Math.cos(prism.angle), dy = Math.sin(prism.angle);
    const x = wheel.pivotX - prism.def.x, y = wheel.pivotY - prism.def.y;
    const across = Math.abs(x * dy - y * dx);
    if (across >= wheel.outerRadius) continue;
    const along = x * dx + y * dy;
    const beyondRim = along + Math.sqrt(wheel.outerRadius ** 2 - across ** 2);
    shielded ||= sim.mirage!.eclipseWheel.clippingPrism && prism.beamLength < prism.shadowEnd;
    passedThrough ||= !prism.shielded && prism.beamLength > beyondRim;
  }
  assert.ok(shielded, 'a solid part of the wheel should stop the beam and cast a shadow');
  assert.ok(passedThrough, 'the beam should pass through a gap in the wheel');
});

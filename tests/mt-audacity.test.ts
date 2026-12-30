import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import {
  CosmicRubberStamp,
  NervousSunFlare,
  PneumaticSoulTube,
  StarlightDome,
  WingedHallMonitor,
} from '../src/sim/hazards';
import { buildLevel, getLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { makeTestLevel } from './helpers';

test('Mt. Audacity is registered as Case #006 with purely celestial hazards and 4 acts', () => {
  const entry = getLevel('mt-audacity');
  assert.ok(entry, 'mt-audacity should be registered in LEVELS');
  assert.equal(entry.posterTheme, 'celestial');
  assert.equal(entry.caseFile?.code, 'CASE #006 · EXECUTIVE ESCALATION');

  const def = buildLevel('mt-audacity');
  assert.equal(def.visualTheme, 'celestial');
  assert.ok(def.summitX >= 14000, 'Mt. Audacity should be an epic gauntlet >= 14k px');
  // Purely celestial: zero legacy biome hazards.
  assert.equal(def.ponds.length, 0);
  assert.equal(def.bears.length, 0);
  assert.equal(def.chasms.length, 0);
  assert.equal(def.boulderZones.length, 0);
  assert.equal(def.storms.length, 0);
  assert.equal(def.audacity, true, 'Mt. Audacity should enable the AudacityRun set-piece director');
  assert.ok((def.rubberStamps?.length ?? 0) >= 3);
  assert.ok((def.soulTubes?.length ?? 0) >= 3);
  assert.ok((def.hallMonitors?.length ?? 0) >= 2);
  assert.ok((def.sunFlares?.length ?? 0) >= 4);
});

test('CosmicRubberStamp kills unhelped Gary with stamped, props open with Earth (paperJam), and bounces on Nimbus (paperJam)', () => {
  // 1) Unhelped crush -> stamped death after >= 1.2 s telegraph (makeTestLevel ground is y=1800)
  const level = makeTestLevel({
    rubberStamps: [{ x: 340, groundY: 1800, width: 112, hoverHeight: 195, periodMs: 4200, telegraphMs: 1380 }],
  });
  const sim = new Sim({ level, startX: 180, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  let diedKind: string | null = null;
  for (let i = 0; i < 60 * 12 && !diedKind; i++) {
    sim.tick();
    const d = sim.drainEvents().find((e) => e.type === 'death');
    if (d && d.type === 'death') diedKind = d.kind;
  }
  assert.equal(diedKind, 'stamped');

  // 2) Earth pillar underneath props stamp open -> paperJam synergy!
  const simEarth = new Sim({ level, startX: 180, seed: 2, loadout: ['gust', 'earth', 'boulder'] });
  const stamp = simEarth.hazardsOf(CosmicRubberStamp)[0];
  let jammed = false;
  let paperJam = false;
  for (let i = 0; i < 60 * 6 && !paperJam; i++) {
    if (stamp.state === 'telegraph' && stamp.telegraphProgress > 0.45 && simEarth.powers.pillars.length === 0) {
      simEarth.powers.raiseEarth(340, 1800 - 125);
    }
    simEarth.tick();
    for (const e of simEarth.drainEvents()) {
      if (e.type === 'stampJam') jammed = true;
      if (e.type === 'synergy' && e.kind === 'paperJam') paperJam = true;
    }
  }
  assert.equal(jammed, true);
  assert.equal(paperJam, true);
  assert.equal(simEarth.gary.alive, true);

  // 3) Nimbus pad bounces slamming stamp back up -> paperJam synergy!
  const simNim = new Sim({ level, startX: 120, seed: 3, loadout: ['gust', 'nimbus', 'chrono'] });
  const stampN = simNim.hazardsOf(CosmicRubberStamp)[0];
  let bounced = false;
  let nimPaperJam = false;
  for (let i = 0; i < 60 * 6 && !nimPaperJam; i++) {
    if (stampN.state === 'telegraph' && stampN.telegraphProgress > 0.5 && simNim.powers.nimbuses.length === 0) {
      simNim.powers.summonNimbus(340, 1800 - 20);
    }
    simNim.tick();
    for (const e of simNim.drainEvents()) {
      if (e.type === 'stampSlam' && e.bounced) bounced = true;
      if (e.type === 'synergy' && e.kind === 'paperJam') nimPaperJam = true;
    }
  }
  assert.equal(bounced, true);
  assert.equal(nimPaperJam, true);
});

test('PneumaticSoulTube gives >= 1.2 s cling trap, Gust escape, and flips to EXPRESS UP for expressMail synergy', () => {
  const level = makeTestLevel({
    soulTubes: [
      {
        x: 340,
        intakeY: 1776,
        diverter: { x: 358, y: 1670 },
        rejectExit: { x: 140, y: 1680 },
        expressExit: { x: 620, y: 1640 },
      },
    ],
  });

  // 1) Default reject route: Gary clings for >= 1.2 s before zipping
  const sim = new Sim({ level, startX: 200, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  let clingAt = -1;
  let zipAt = -1;
  for (let i = 0; i < 60 * 8 && zipAt < 0; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'tubeCling' && clingAt < 0) clingAt = sim.now;
      if (e.type === 'tubeZip' && clingAt >= 0 && zipAt < 0) zipAt = sim.now;
    }
  }
  assert.ok(clingAt >= 0 && zipAt >= 0, 'Gary should cling then zip through reject tube');
  assert.ok(zipAt - clingAt >= 1200, `tube cling window was only ${zipAt - clingAt} ms`);

  // 2) Flipping Brass Diverter with Gust routes Gary to EXPRESS UP -> expressMail synergy!
  const simExp = new Sim({ level, startX: 200, seed: 2, loadout: ['gust', 'earth', 'boulder'] });
  const tube = simExp.hazardsOf(PneumaticSoulTube)[0];
  simExp.powers.gust(tube.diverter.x - 40, tube.diverter.y, tube.diverter.x + 120, tube.diverter.y - 20);
  assert.equal(tube.route, 'express');
  let expressMail = false;
  for (let i = 0; i < 60 * 8 && !expressMail; i++) {
    simExp.tick();
    if (simExp.drainEvents().some((e) => e.type === 'synergy' && e.kind === 'expressMail')) {
      expressMail = true;
    }
  }
  assert.equal(expressMail, true);
  assert.ok(simExp.gary.x >= 580, 'Express exit should carry Gary far uphill');
});

test('WingedHallMonitor telegraphs whistle >= 1.2 s before eviction punt and supports Chrono haloHop & Boulder daze', () => {
  const level = makeTestLevel({
    hallMonitors: [{ minX: 300, maxX: 420, y: 1740, speed: 1.0, facing: -1 }],
  });
  const sim = new Sim({ level, startX: 180, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  let whistleAt = -1;
  let puntAt = -1;
  for (let i = 0; i < 60 * 8 && puntAt < 0; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'monitorWhistle' && whistleAt < 0) whistleAt = sim.now;
      if (e.type === 'monitorPunt' && whistleAt >= 0 && puntAt < 0) puntAt = sim.now;
    }
  }
  assert.ok(whistleAt >= 0 && puntAt >= 0, 'Hall Monitor should blow whistle then punt Gary');
  assert.ok(puntAt - whistleAt >= 1200, `whistle telegraph was only ${puntAt - whistleAt} ms`);
  assert.equal(sim.gary.alive, true, 'Hall Monitor punt is slapstick eviction, not instant kill');

  // Chrono freeze + landing on frozen halo awards haloHop synergy!
  const simChr = new Sim({ level, startX: 180, seed: 2, loadout: ['gust', 'chrono', 'nimbus'] });
  const mon = simChr.hazardsOf(WingedHallMonitor)[0];
  simChr.powers.summonChrono(mon.x, mon.y);
  for (let i = 0; i < 15; i++) simChr.tick();
  assert.equal(mon.frozen, true);
  Matter.Body.setPosition(simChr.gary.body, { x: mon.x, y: mon.y - mon.radius - 16 });
  let haloHop = false;
  for (let i = 0; i < 15 && !haloHop; i++) {
    simChr.tick();
    if (simChr.drainEvents().some((e) => e.type === 'synergy' && e.kind === 'haloHop')) haloHop = true;
  }
  assert.equal(haloHop, true);

  // Hands-off at Mt. Audacity Hall Monitor #1 (east rim of Void #1) punts Gary squarely into Void #1!
  const simVoidPunt = new Sim({ levelId: 'mt-audacity', startX: 2225, seed: 5 });
  let punted = false;
  let diedKind: string | null = null;
  for (let i = 0; i < 60 * 8 && !diedKind; i++) {
    simVoidPunt.tick();
    for (const e of simVoidPunt.drainEvents()) {
      if (e.type === 'monitorPunt') punted = true;
      if (e.type === 'death') diedKind = e.kind;
    }
  }
  assert.equal(punted, true, 'Hall Monitor #1 should punt unhelped Gary on east rim of Void #1');
  assert.equal(diedKind, 'returned', 'Hall Monitor #1 punt should reliably send Gary into Void #1');
});

test('StarlightDome reduces gravity cleanly for Gary and slow-motion boulders', () => {
  const level = makeTestLevel({
    starlightDomes: [{ x: 400, y: 1620, radius: 240, gravityScale: 0.16 }],
  });
  const sim = new Sim({ level, startX: 380, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  Matter.Body.setPosition(sim.gary.body, { x: 400, y: 1620 });
  Matter.Body.setVelocity(sim.gary.body, { x: 2.2, y: 0 });
  const y0 = sim.gary.y;
  for (let i = 0; i < 30; i++) sim.tick();
  const dome = sim.hazardsOf(StarlightDome)[0];
  assert.equal(dome.garyInside, true);
  assert.equal(sim.gary.inZeroG, true);
  // Under normal gravity, 30 ticks of freefall drops > 100 px; under 16% Zero-G it drops far less.
  assert.ok(sim.gary.y - y0 < 45, `expected low-G float drop < 45 px, got ${sim.gary.y - y0}`);
});

test('NervousSunFlare telegraphs >= 1.2 s, scorches unshielded Gary with flared, and awards sunscreen via Earth parasol', () => {
  const level = makeTestLevel({
    sunFlares: [{ x: 340, groundY: 1800, halfWidth: 32, periodMs: 4200, telegraphMs: 1450, activeMs: 1550, phaseOffsetMs: 900 }],
  });
  // 1) Unshielded Gary dies with 'flared' after telegraph
  const sim = new Sim({ level, startX: 220, seed: 1, loadout: ['gust', 'earth', 'boulder'] });
  let teleAt = -1;
  let eruptAt = -1;
  let diedKind: string | null = null;
  for (let i = 0; i < 60 * 10 && !diedKind; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'flareTelegraph' && teleAt < 0) teleAt = sim.now;
      if (e.type === 'flareErupt' && teleAt >= 0 && eruptAt < 0) eruptAt = sim.now;
      if (e.type === 'death') diedKind = e.kind;
    }
  }
  assert.ok(teleAt >= 0 && eruptAt >= 0);
  assert.ok(eruptAt - teleAt >= 1200);
  assert.equal(diedKind, 'flared');

  // 2) Earth Pillar parasol clips beam & awards sunscreen synergy!
  const simShield = new Sim({ level, startX: 250, seed: 2, loadout: ['gust', 'earth', 'boulder'] });
  const flare = simShield.hazardsOf(NervousSunFlare)[0];
  simShield.powers.raiseEarth(340, 1800 - 140);
  let sunscreen = false;
  for (let i = 0; i < 60 * 6 && !sunscreen; i++) {
    simShield.tick();
    if (flare.phase === 'active') {
      Matter.Body.setPosition(simShield.gary.body, { x: 340, y: 1775 });
    }
    if (simShield.drainEvents().some((e) => e.type === 'synergy' && e.kind === 'sunscreen')) {
      sunscreen = true;
    }
  }
  assert.equal(flare.shieldedByEarth, true);
  assert.equal(sunscreen, true);
  assert.equal(simShield.gary.alive, true);
});

test('Mt. Audacity summit Sun Boop delivers the multi-beat series-finale moon punchline', () => {
  const def = buildLevel('mt-audacity');
  const sim = new Sim({ levelId: 'mt-audacity', startX: def.summitX - 60, seed: 7 });
  for (let i = 0; i < 60 * 5 && !sim.won; i++) sim.tick();
  assert.equal(sim.won, true);
  // Launch Gary up into the Nervous Sun to trigger the high-five boop.
  sim.powers.gust(sim.gary.x, sim.gary.y + 40, sim.gary.x, sim.gary.y - 320);
  let booped = false;
  let sawMoonLine = false;
  let sawStarShower = false;
  let sawCaseClosed = false;
  let sawMoonRise = false;
  let sawMoonSweat = false;
  for (let i = 0; i < 60 * 8; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'sunBoop') booped = true;
      if (e.type === 'audacityBeat' && e.kind === 'finaleStarShower') sawStarShower = true;
      if (e.type === 'audacityBeat' && e.kind === 'finaleCaseClosed') sawCaseClosed = true;
      if (e.type === 'audacityBeat' && e.kind === 'finaleMoonRise') sawMoonRise = true;
      if (e.type === 'audacityBeat' && e.kind === 'finaleMoonSweat') sawMoonSweat = true;
    }
    if (sim.gary.speech.text === 'ooh shiny moon!!') sawMoonLine = true;
  }
  assert.equal(booped, true);
  assert.equal(sawStarShower, true, 'finale should emit Gold Star shower beat');
  assert.equal(sawCaseClosed, true, 'finale should emit golden CASE CLOSED beat');
  assert.equal(sawMoonRise, true, 'finale should emit Giant Crescent Moon rise beat');
  assert.equal(sawMoonSweat, true, 'finale should emit Moon sweat beat');
  assert.equal(sawMoonLine, true, 'Gary should deliver the series-finale moon punchline when the Moon rises');
  assert.ok(sim.audacity!.sun.caseClosedProgress >= 0.99, 'CASE CLOSED stamp should finish popping in');
  assert.ok(sim.audacity!.sun.moonProgress > 0.9, 'Giant Crescent Moon should rise high over the cottage');
  assert.equal(sim.audacity!.sun.moonSweating, true, 'Crescent Moon should be sweating nervously');
});

test('forward Gust across Void #1 carries Gary past Hall Monitor #1 without getting brick-walled back into the gap', () => {
  // Spawn on the west rim of Void #1 (1990..2210) and Gust Gary forward-and-up past Hall Monitor #1 (2235..2375).
  const sim = new Sim({ levelId: 'mt-audacity', startX: 1965, seed: 5 });
  sim.powers.gust(sim.gary.x - 10, sim.gary.y + 30, sim.gary.x + 260, sim.gary.y - 130);
  let maxX = sim.gary.x;
  let diedKind: string | null = null;
  for (let i = 0; i < 60 * 3 && sim.gary.alive; i++) {
    sim.tick();
    if (sim.gary.x > maxX) maxX = sim.gary.x;
    for (const e of sim.drainEvents()) {
      if (e.type === 'death') diedKind = e.kind;
    }
  }
  assert.equal(diedKind, null, `forward-gusted Gary should not die (${diedKind ?? 'alive'}), maxX=${maxX.toFixed(1)}`);
  assert.ok(maxX > 2380, `expected forward Gust to clear Hall Monitor #1 (x > 2380), reached ${maxX.toFixed(1)}`);
});

test('Mt. Audacity celestial theme disables polar aurora so Mt. Wipeout aurora never appears near the summit', async () => {
  const { resolveTheme } = await import('../src/render/themes');
  const def = buildLevel('mt-audacity');
  const profile = resolveTheme(def.visualTheme, def.themeOverrides);
  assert.equal(profile.auroraSky, false);
});

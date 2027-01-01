import Matter from 'matter-js';
import { BLUNDER as B, CAT, GARY, POWERS, SYNERGY, TICK_MS } from '../config';
import { Bear, Beehive, FallingTree, Goat } from '../hazards';
import { blunder } from '../levels/mt-blunder';
import { CAUSES } from '../lines';
import type { Sim } from '../sim';
import { bridgeDeckY, clamp, type BlunderHost, type BridgePlank, type StampedeLog } from './types';

const { Body } = Matter;

// ------------------------------------------------------------------ Construction Helpers

export function createBridgePlanks(): BridgePlank[] {
  const { x1, x2, planks: count } = blunder.bridge;
  const width = (x2 - x1) / count;
  const planks: BridgePlank[] = [];
  for (let i = 0; i < count; i++) {
    const homeX = x1 + (i + 0.5) * width;
    const baseY = bridgeDeckY(homeX);
    const body = Matter.Bodies.rectangle(homeX, baseY + 10, width + 6, 20, {
      isStatic: true,
      label: 'blunderBridgePlank',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    body.friction = 0.55;
    planks.push({
      index: i,
      homeX,
      width,
      baseY,
      body,
      x: homeX,
      y: baseY,
      rotted: i === 2 || i === 5 || i === 8,
      cracks: 0,
      broken: false,
      brokenAt: -Infinity,
      suspenderSnappedAt: -Infinity,
      scheduledBreakAt: -Infinity,
      sag: 0,
      tilt: 0,
      splintered: false,
    });
  }
  return planks;
}

export function createStampedeLogs(): StampedeLog[] {
  return Array.from({ length: 3 }, () => ({
    x: blunder.lumberyard.logPileX,
    y: 0,
    previousX: blunder.lumberyard.logPileX,
    previousY: 0,
    angle: 0,
    previousAngle: 0,
    active: false,
  }));
}

export function createLookoutBridgeBody(): Matter.Body {
  const lgMid = (blunder.lookout.gorgeX1 + blunder.lookout.gorgeX2) * 0.5;
  const lgSpan = blunder.lookout.gorgeX2 - blunder.lookout.gorgeX1 + 48;
  const body = Matter.Bodies.rectangle(lgMid, blunder.lookout.gorgeFloorY + 600, lgSpan, 24, {
    isStatic: true,
    isSensor: true,
    label: 'blunderLookoutBridge',
    collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
  });
  body.friction = 0.6;
  return body;
}

export function seatBridgeGoat(sim: Sim, bridgeGone = false): void {
  for (const goat of sim.hazardsOf(Goat)) {
    if (goat.def.x > blunder.bridge.x1 && goat.def.x < blunder.bridge.x2) {
      if (bridgeGone) {
        Body.setPosition(goat.body, { x: goat.def.x, y: blunder.bridge.floorY - 22 });
        Body.setVelocity(goat.body, { x: 0, y: 0 });
        goat.dazedUntil = sim.now + 1e9;
        goat.passed = true;
      } else {
        const deckY = bridgeDeckY(goat.def.x) - 22;
        Body.setPosition(goat.body, { x: goat.def.x, y: deckY });
        Body.setVelocity(goat.body, { x: 0, y: 0 });
      }
    }
  }
}

export function setLookoutBridgeActive(h: BlunderHost, active: boolean): void {
  const lgMid = (blunder.lookout.gorgeX1 + blunder.lookout.gorgeX2) * 0.5;
  const topY = h.sim.heightAt(blunder.lookout.baseX);
  h.lookoutBridgeBody.isSensor = !active;
  // Height is 24 px, so center at topY + 12 puts the top walkable surface flush at topY (matching the settled fallen tower top).
  Body.setPosition(h.lookoutBridgeBody, {
    x: lgMid,
    y: active ? topY + 12 : blunder.lookout.gorgeFloorY + 600,
  });
}

// ------------------------------------------------------------------ Act 2B: Rope Suspension Bridge

export function gustBridge(h: BlunderHost, x: number, dx: number, strength: number): void {
  if (x > blunder.bridge.x1 - 120 && x < blunder.bridge.x2 + 120) {
    h.bridgeSway = clamp(h.bridgeSway + dx * strength * 0.04, -1.2, 1.2);
  }
}

export function damagePlankAt(h: BlunderHost, worldX: number, amount: number): void {
  const now = h.sim.now;
  let best: BridgePlank | null = null;
  let bestD = Infinity;
  for (const p of h.planks) {
    if (p.broken) continue;
    const d = Math.abs(p.homeX - worldX);
    if (d < bestD && d <= p.width * 0.75) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return;
  best.cracks = Math.min(1, best.cracks + amount);
  if (best.cracks >= 1) snapPlank(h, best, now);
}

function snapPlank(h: BlunderHost, p: BridgePlank, now: number, quiet = false): void {
  if (p.broken) return;
  if (p.suspenderSnappedAt < 0) p.suspenderSnappedAt = now;
  p.broken = true;
  p.brokenAt = now;
  p.scheduledBreakAt = -Infinity;
  p.body.isSensor = true;
  Body.setPosition(p.body, { x: p.homeX, y: blunder.bridge.floorY + 500 });
  Body.setAngle(p.body, 0);
  h.spray(p.homeX, p.y, 'wood', 9, 0);
  if (!quiet) h.sim.emit({ type: 'corniceFall', x: p.homeX, y: p.y });
}

export function tickBridge(h: BlunderHost, now: number): void {
  const alive = h.sim.garys.filter((gr) => gr.alive);
  h.previousBridgeSway = h.bridgeSway;

  const windPush = h.sim.wind.dir * h.sim.wind.strength * 0.45;
  const idleSway = Math.sin(now * 0.0026) * 0.22 + windPush;
  h.bridgeSway += (idleSway - h.bridgeSway) * 0.08;

  // Warn when either Gary approaches the Rope Bridge
  if (!h.bridgeWarned) {
    const approacher = alive.find((gr) => gr.x >= blunder.bridge.x1 - 200 && gr.x < blunder.bridge.x1 + 40);
    if (approacher) {
      h.bridgeWarned = true;
      approacher.say('! BRIDGE KING!!', 1500, 'lure');
    }
  }

  // Find Bridge King Goat #2
  const bridgeGoat = h.sim.hazardsOf(Goat).find(
    (goat) => goat.def.x > blunder.bridge.x1 && goat.def.x < blunder.bridge.x2,
  );
  if (
    bridgeGoat &&
    h.sim.garys.some((gr) => gr.x < blunder.bridge.x2 + 220) &&
    bridgeGoat.body.position.y > blunder.bridge.leftY + 135 &&
    !bridgeGoat.dazed(now)
  ) {
    bridgeGoat.daze(now, 'Bridge King fell!');
    h.sim.emit({ type: 'synergy', kind: 'ricochet', x: bridgeGoat.x, y: bridgeGoat.body.position.y, refund: SYNERGY.ricochetRefund });
  }

  // Dramatic staged cable snap once a Gary safely reaches the East Tower (and no rival is still mid-bridge):
  // Stage 1: East deadman anchor & tie-backs fail; Stage 2: suspenders & planks unzip East -> West; Stage 3: West anchor fails.
  const anyPassedEast = alive.some((gr) => gr.x >= blunder.bridge.snapTriggerX);
  const anyStillOnBridge = alive.some((gr) => gr.x > blunder.bridge.x1 - 40 && gr.x < blunder.bridge.snapTriggerX);
  if (h.bridgeSnappedAt < 0 && anyPassedEast && !anyStillOnBridge) {
    h.bridgeSnappedAt = now;
    h.eastAnchorSnappedAt = now;
    const lastIdx = h.planks.length - 1;
    for (const p of h.planks) {
      if (!p.broken) {
        const orderFromEast = lastIdx - p.index;
        p.scheduledBreakAt = now + B.bridgeAnchorSnapMs + orderFromEast * B.bridgeCascadeStepMs;
      }
    }
    const eastAnchorX = blunder.bridge.rightTowerX + 124;
    h.spray(eastAnchorX, h.sim.heightAt(eastAnchorX) - 12, 'rock', 7, -3);
    h.spray(blunder.bridge.rightTowerX, blunder.bridge.rightY - 120, 'wood', 8, -2);
    h.sim.emit({ type: 'bridgeCrack', x: blunder.bridge.rightTowerX, y: blunder.bridge.rightY });
    h.sim.emit({ type: 'boulderSmash', x: blunder.bridge.rightTowerX, y: blunder.bridge.rightY, r: 28 });
  }

  // West anchor snaps once the unzipping cascade reaches the far western quarter of the span.
  if (h.bridgeSnappedAt >= 0 && h.westAnchorSnappedAt < 0) {
    const westTriggerAt =
      h.bridgeSnappedAt + B.bridgeAnchorSnapMs + Math.max(2, h.planks.length - 3) * B.bridgeCascadeStepMs;
    if (now >= westTriggerAt) {
      h.westAnchorSnappedAt = now;
      const westAnchorX = blunder.bridge.leftTowerX - 124;
      h.spray(westAnchorX, h.sim.heightAt(westAnchorX) - 12, 'rock', 6, 3);
      h.spray(blunder.bridge.leftTowerX, blunder.bridge.leftY - 120, 'wood', 6, 2);
      h.sim.emit({ type: 'bridgeCrack', x: blunder.bridge.leftTowerX, y: blunder.bridge.leftY });
    }
  }

  // Update each plank: dynamic sag, active footstep/rotted stress, neighbor loss sag, and exact-tick staged collapse!
  const headwindBlowing = h.sim.wind.phase === 'blow' && h.sim.wind.dir < 0;
  const anyNearBridge = alive.some((gr) => gr.x >= blunder.bridge.x1 - 180);
  for (const p of h.planks) {
    if (p.broken) continue;

    // Stage 2A: snap suspender ropes ahead of scheduled failure so support visibly fails before the plank drops.
    if (
      p.scheduledBreakAt >= 0 &&
      p.suspenderSnappedAt < 0 &&
      now >= p.scheduledBreakAt - B.bridgeSuspenderLeadMs
    ) {
      p.suspenderSnappedAt = now;
      h.spray(p.homeX, p.y - 38, 'wood', 3, 0);
      if (p.index % 2 === 1) {
        h.sim.emit({ type: 'corniceCrack', x: p.homeX, y: p.y - 24 });
      }
    }

    // Stage 2B: fail the plank & detach its Matter.js collider on its exact scheduled tick.
    if (p.scheduledBreakAt >= 0 && now >= p.scheduledBreakAt) {
      const isClimaxPlank = p.index === Math.floor(h.planks.length * 0.5);
      snapPlank(h, p, now, p.index % 2 === 0 && !isClimaxPlank);
      if (isClimaxPlank) {
        h.sim.emit({ type: 'bridgeCollapse', x: p.homeX, y: p.y });
      }
      continue;
    }

    let load = 0;
    for (const gr of alive) {
      if (Math.abs(gr.x - p.homeX) <= p.width * 0.58 && Math.abs(gr.y - p.y) < 48) {
        load += 1;
        const slowFactor = Math.abs(gr.body.velocity.x) < 1.35 || headwindBlowing ? 1.35 : B.bridgeWalkCrackRate;
        const rotFactor = p.rotted ? B.bridgeRottedRate : 1;
        p.cracks = Math.min(1, p.cracks + (TICK_MS / B.bridgeCrackMs) * slowFactor * rotFactor);
      }
    }
    if (bridgeGoat && Math.abs(bridgeGoat.x - p.homeX) <= p.width * 0.62 && Math.abs(bridgeGoat.body.position.y - p.y) < 54) {
      load += 1.35;
      // Bridge King only cracks planks when actively charging while a Gary is at the bridge;
      // idle patrolling shouldn't collapse the bridge while players are still in Act 1.
      if (anyNearBridge && bridgeGoat.state === 'charge') {
        p.cracks = Math.min(1, p.cracks + (TICK_MS / B.bridgeCrackMs) * 3.2 * (p.rotted ? 1.5 : 1));
      }
    }
    if (!p.splintered && p.cracks >= 0.58 && load > 0) {
      p.splintered = true;
      h.spray(p.homeX, p.y + 4, 'wood', 4, 0);
    }
    // Mid-crossing heavy stress snaps local suspenders just before the plank breaks.
    if (p.suspenderSnappedAt < 0 && p.cracks >= 0.8 && load > 0) {
      p.suspenderSnappedAt = now;
      h.spray(p.homeX, p.y - 34, 'wood', 3, 0);
      h.sim.emit({ type: 'corniceCrack', x: p.homeX, y: p.y - 20 });
    }

    // Unsupported edges (missing neighbor or snapped suspenders) sag deeper & tip toward the open void.
    const spanFrac = (p.index + 0.5) / h.planks.length;
    const midWeight = 0.2 + 0.8 * Math.sin(spanFrac * Math.PI);
    const leftMissing = p.index > 0 && h.planks[p.index - 1].broken;
    const rightMissing = p.index < h.planks.length - 1 && h.planks[p.index + 1].broken;
    const preDropFrac =
      p.scheduledBreakAt >= 0 && p.suspenderSnappedAt >= 0
        ? clamp((now - p.suspenderSnappedAt) / Math.max(1, B.bridgeSuspenderLeadMs), 0, 1)
        : 0;
    if (preDropFrac > 0) {
      p.cracks = Math.max(p.cracks, 0.45 + preDropFrac * 0.55);
    }
    const edgeSag = ((leftMissing ? 6 : 0) + (rightMissing ? 6 : 0)) * midWeight + preDropFrac * 22;
    const targetSag =
      (load * 11 +
        (p.rotted ? 5 : 0) +
        Math.sin(now * 0.005 + p.index * 0.5) * (2.0 + Math.abs(h.bridgeSway) * 4.5)) *
        midWeight +
      edgeSag;
    p.sag += (targetSag - p.sag) * (preDropFrac > 0 ? 0.45 : 0.24);
    p.y = p.baseY + p.sag;

    // Smooth structural tilt only (no high-frequency jitter on the Matter.js one-way collider).
    const edgeTilt = ((rightMissing ? 0.1 : 0) - (leftMissing ? 0.1 : 0)) * midWeight + preDropFrac * 0.26;
    const targetTilt = h.bridgeSway * 0.055 * midWeight + edgeTilt;
    p.tilt += (targetTilt - p.tilt) * (preDropFrac > 0 ? 0.45 : 0.2);
    // Keep Matter.js collider strictly locked to the visible sagging & tilting deck!
    Body.setPosition(p.body, { x: p.homeX, y: p.y + 10 });
    Body.setAngle(p.body, p.tilt);

    if (p.cracks >= 1) snapPlank(h, p, now);
  }

  // Canyon floor fatality if any Gary plummets past the bridge into the canyon rocks
  for (const gr of h.sim.garys) {
    if (
      gr.alive &&
      gr.x > blunder.bridge.x1 + 12 &&
      gr.x < blunder.bridge.x2 - 12 &&
      gr.y > blunder.bridge.floorY - 46
    ) {
      h.sim.killGary(gr.line(CAUSES.fell), 'splat', gr);
    }
  }
}

// ------------------------------------------------------------------ Act 3A: Lumberyard Dominoes

export function gustLumberyard(h: BlunderHost, x: number, y: number, dx: number): void {
  const reach = POWERS.gust.radius + 95;
  if (h.logChockBrokenAt < 0 && Math.hypot(blunder.lumberyard.logPileX - x, h.sim.heightAt(blunder.lumberyard.logPileX) - y) < reach * 0.85) {
    h.spray(blunder.lumberyard.logPileX, h.sim.heightAt(blunder.lumberyard.logPileX) - 24, 'leaf', 4, dx * 4);
  }
}

export function breakCraneAndDropHive(h: BlunderHost, now: number): void {
  if (h.craneBrokenAt >= 0) return;
  h.craneBrokenAt = now;
  const cx = blunder.lumberyard.craneX;
  const cy = h.sim.heightAt(cx);
  h.spray(cx, cy - 85, 'wood', 12, 4);
  h.spray(cx, cy - 60, 'honey', 6, 3);
  for (const hive of h.sim.hazardsOf(Beehive)) {
    if (Math.abs(hive.x - cx) < 120) {
      hive.knockDown(now, true);
    }
  }
}

export function triggerLogStampede(h: BlunderHost, now: number): void {
  if (h.logChockBrokenAt >= 0) return;
  h.logChockBrokenAt = now;
  const lx = blunder.lumberyard.logPileX;
  const ly = h.sim.heightAt(lx);
  h.spray(lx, ly - 18, 'wood', 10, 5);
  h.sim.emit({ type: 'boulderSmash', x: lx, y: ly - 20, r: 26 });
  for (let i = 0; i < h.stampedeLogs.length; i++) {
    const log = h.stampedeLogs[i];
    log.x = log.previousX = lx + i * 32;
    log.y = log.previousY = h.sim.heightAt(log.x) - 18;
    log.active = true;
  }
}

export function tickLumberyard(h: BlunderHost, now: number): void {
  // Check if Falling Tree #1 tipped right toward the crane
  if (h.craneBrokenAt < 0) {
    for (const tree of h.sim.hazardsOf(FallingTree)) {
      if (Math.abs(tree.x - 5560) < 40 && tree.fallDir === 1 && (tree.state === 'falling' || tree.state === 'resting')) {
        if (Math.abs(tree.angle) > 0.72) breakCraneAndDropHive(h, now);
      }
    }
  }

  // Advance bowling stampede logs -> scare/flatten Bear #2 and smash Cookhouse Shack!
  for (const log of h.stampedeLogs) {
    log.previousX = log.x;
    log.previousY = log.y;
    log.previousAngle = log.angle;
    if (!log.active) continue;
    log.x += B.logStampedeSpeed;
    log.y = h.sim.heightAt(log.x) - 18;
    log.angle += B.logStampedeSpeed * 0.055;

    for (const bear of h.sim.hazardsOf(Bear)) {
      if (!bear.scared(now) && Math.abs(bear.x - log.x) < 55) {
        bear.scare(now, log.x - 30);
        h.sim.emit({ type: 'synergy', kind: 'ricochet', x: bear.x, y: bear.body.position.y, refund: SYNERGY.ricochetRefund });
      }
    }
    if (h.cookhouseBrokenAt < 0 && log.x >= blunder.lumberyard.cookhouseX - 24) {
      h.cookhouseBrokenAt = now;
      const cy = h.sim.heightAt(blunder.lumberyard.cookhouseX);
      h.spray(blunder.lumberyard.cookhouseX, cy - 36, 'wood', 14, 6);
      h.spray(blunder.lumberyard.cookhouseX, cy - 52, 'shingle', 9, 5);
      h.sim.emit({ type: 'boulderSmash', x: blunder.lumberyard.cookhouseX, y: cy - 30, r: 30 });
    }
    if (log.x > blunder.lumberyard.cookhouseX + 200) {
      log.active = false;
      h.spray(log.x, log.y, 'wood', 6, 4);
    }
  }

  // Also break Cookhouse if Bear #2 panics through it via Bee Sabotage!
  if (h.cookhouseBrokenAt < 0) {
    for (const bear of h.sim.hazardsOf(Bear)) {
      if (Math.abs(bear.x - blunder.lumberyard.cookhouseX) < 220 && bear.scared(now)) {
        h.cookhouseBrokenAt = now;
        const cy = h.sim.heightAt(blunder.lumberyard.cookhouseX);
        h.spray(blunder.lumberyard.cookhouseX, cy - 36, 'wood', 12, 5);
        h.spray(blunder.lumberyard.cookhouseX, cy - 50, 'shingle', 8, 4);
        break;
      }
    }
  }
}

// ------------------------------------------------------------------ Act 4B: Condemned Fire Lookout Tower

export function gustLookout(h: BlunderHost, x: number, y: number, dx: number): void {
  const reach = POWERS.gust.radius + 95;
  if (
    h.lookoutState === 'groaning' &&
    dx > 0.2 &&
    Math.hypot(blunder.lookout.baseX - x, h.sim.heightAt(blunder.lookout.baseX) - 140 - y) < reach + 150
  ) {
    if (h.lookoutFallDir !== 1) {
      h.lookoutFallDir = 1;
      h.spray(blunder.lookout.baseX, h.sim.heightAt(blunder.lookout.baseX) - 160, 'shingle', 6, 6);
      h.sim.message('Tower tipping across the gorge!', 2000);
    }
  }
}

export function breakLookoutBrace(h: BlunderHost, now: number): void {
  if (h.lookoutBraceBrokenAt >= 0) return;
  h.lookoutBraceBrokenAt = now;
  const bx = blunder.lookout.braceX;
  const by = h.sim.heightAt(bx);
  h.spray(bx, by - 22, 'wood', 10, 4);
  h.spray(bx, by - 16, 'spark', 6, 0);
  h.sim.emit({ type: 'boulderSmash', x: bx, y: by - 20, r: 26 });
  if (h.lookoutState === 'standing' || h.lookoutState === 'groaning') {
    h.lookoutFallDir = 1;
    if (h.lookoutState === 'standing') {
      h.lookoutState = 'groaning';
      h.lookoutStateAt = now;
      h.lookoutStrikeAt = now;
    }
    h.sim.message('Brace snapped! Lookout tipping right!', 2200);
  }
}

export function tickLookout(h: BlunderHost, now: number): void {
  const alive = h.sim.garys.filter((gr) => gr.alive);
  h.previousLookoutAngle = h.lookoutAngle;

  if (!h.lookoutWarned) {
    const approacher = alive.find((gr) => gr.x >= blunder.lookout.triggerX - 140 && gr.x < blunder.lookout.baseX);
    if (approacher) {
      h.lookoutWarned = true;
      approacher.say('! TALLEST TREEHOUSE!!', 1600, 'lure');
    }
  }

  if (h.lookoutState === 'standing' && alive.some((gr) => gr.x >= blunder.lookout.triggerX)) {
    h.lookoutState = 'groaning';
    h.lookoutStateAt = now;
    h.lookoutStrikeAt = now;
    h.lookoutFallDir = h.lookoutBraceBrokenAt >= 0 ? 1 : -1;
    const topY = h.sim.heightAt(blunder.lookout.baseX) - blunder.lookout.height;
    h.spray(blunder.lookout.baseX, topY, 'spark', 14, 0);
    h.spray(blunder.lookout.baseX, topY + 35, 'shingle', 8, h.lookoutFallDir * 2);
    h.sim.emit({
      type: 'lightning',
      x: blunder.lookout.baseX,
      y: topY,
      hitGary: false,
    });
  }

  const pauseAtLip = () => {
    const stopX = blunder.lookout.gorgeX1 - 18;
    for (const gr of alive) {
      if (gr.x > blunder.lookout.baseX - 82 && gr.x < blunder.lookout.gorgeX1 + 12) {
        if (gr.x > stopX) {
          Body.setPosition(gr.body, { x: stopX, y: Math.min(gr.y, h.sim.heightAt(stopX) - GARY.radius) });
        }
        Body.setVelocity(gr.body, { x: Math.min(0, gr.body.velocity.x), y: gr.body.velocity.y });
      }
    }
  };

  if (h.lookoutState === 'groaning') {
    const elapsed = now - h.lookoutStateAt;
    h.lookoutGroanProgress = clamp(elapsed / B.towerGroanMs, 0, 1);
    const shudder = Math.sin(now * 0.042) * 0.032 * h.lookoutGroanProgress;
    h.lookoutAngle = h.lookoutFallDir * (0.06 + h.lookoutGroanProgress * 0.16) + shudder;
    if (h.sim.random() < 0.22) {
      const baseY = h.sim.heightAt(blunder.lookout.baseX);
      h.spray(blunder.lookout.baseX, baseY - 260, 'shingle', 1, h.lookoutFallDir * 2);
    }
    if (elapsed >= B.towerGroanMs) {
      h.lookoutState = 'falling';
      h.lookoutStateAt = now;
      h.sim.emit({ type: 'treeFall', x: blunder.lookout.baseX, y: h.sim.heightAt(blunder.lookout.baseX), cleared: 0 });
    }
    // Pause any Gary in awe right before the cliff lip during groan & fall (regardless of tip direction!)
    // so nobody rushes past into the gorge before the tower either flattens them or bridges the gap.
    pauseAtLip();
  } else if (h.lookoutState === 'falling') {
    const u = clamp((now - h.lookoutStateAt) / B.towerFallMs, 0, 1);
    const ease = u * u;
    h.lookoutAngle = h.lookoutFallDir * (0.22 + ease * (Math.PI * 0.5 - 0.22));
    pauseAtLip();
    if (u >= 1) {
      const baseY = h.sim.heightAt(blunder.lookout.baseX);
      if (h.lookoutFallDir === 1) {
        h.lookoutState = 'bridged';
        h.lookoutBridgedAt = now;
        h.lookoutAngle = Math.PI * 0.5;
        setLookoutBridgeActive(h, true);
        h.spray(blunder.lookout.gorgeX2, baseY - 12, 'shingle', 14, 5);
        h.spray(blunder.lookout.gorgeX2 - 80, baseY - 16, 'wood', 12, 3);
        h.spray(blunder.lookout.gorgeX2, baseY - 10, 'rock', 8, 2);
        const speaker = alive.find((gr) => Math.abs(gr.x - blunder.lookout.baseX) < 380) ?? alive[0];
        if (speaker) speaker.say('free bridge!!', 1200, 'thanks');
        h.sim.emit({ type: 'boulderSmash', x: blunder.lookout.gorgeX2, y: baseY, r: 34 });
        h.sim.emit({ type: 'synergy', kind: 'ricochet', x: blunder.lookout.gorgeX2 - 140, y: baseY - 24, refund: SYNERGY.ricochetRefund });
      } else {
        h.lookoutState = 'collapsedLeft';
        h.lookoutAngle = -Math.PI * 0.5;
        h.spray(blunder.lookout.baseX - 180, baseY - 16, 'wood', 14, -4);
        h.spray(blunder.lookout.baseX - 240, baseY - 20, 'shingle', 12, -5);
        h.sim.emit({ type: 'boulderSmash', x: blunder.lookout.baseX - 180, y: baseY, r: 34 });
        for (const gr of h.sim.garys) {
          if (gr.alive && gr.x > blunder.lookout.baseX - blunder.lookout.height - 20 && gr.x < blunder.lookout.baseX + 20) {
            h.sim.killGary('Flattened by a condemned fire lookout.', 'flattened', gr);
          }
        }
      }
    }
  }

  // Gorge floor fatality if any Gary drops into Lookout Gorge unbridged
  for (const gr of h.sim.garys) {
    if (
      gr.alive &&
      gr.x > blunder.lookout.gorgeX1 + 14 &&
      gr.x < blunder.lookout.gorgeX2 - 14 &&
      gr.y > blunder.lookout.gorgeFloorY - 46
    ) {
      h.sim.killGary(gr.line(CAUSES.fell), 'splat', gr);
    }
  }
}

export function resetBridge(h: BlunderHost, startX: number): void {
  h.bridgeSnappedAt = startX > blunder.bridge.snapTriggerX + 60 ? 0 : -Infinity;
  h.eastAnchorSnappedAt = h.bridgeSnappedAt;
  h.westAnchorSnappedAt = h.bridgeSnappedAt;
  h.bridgeSway = h.previousBridgeSway = 0;
  h.bridgeWarned = startX > blunder.bridge.x1;
  const bridgeAlreadyGone = h.bridgeSnappedAt >= 0;
  for (const p of h.planks) {
    p.x = p.homeX;
    p.y = p.baseY;
    p.rotted = p.index === 2 || p.index === 5 || p.index === 8;
    p.cracks = bridgeAlreadyGone ? 1 : p.index === 5 ? 0.68 : p.rotted ? 0.36 : 0;
    p.broken = bridgeAlreadyGone;
    p.brokenAt = bridgeAlreadyGone ? 0 : -Infinity;
    p.suspenderSnappedAt = bridgeAlreadyGone ? 0 : -Infinity;
    p.scheduledBreakAt = -Infinity;
    p.sag = 0;
    p.tilt = 0;
    p.splintered = false;
    p.body.isSensor = bridgeAlreadyGone;
    Body.setPosition(p.body, { x: p.homeX, y: bridgeAlreadyGone ? blunder.bridge.floorY + 500 : p.baseY + 10 });
    Body.setAngle(p.body, 0);
  }
  seatBridgeGoat(h.sim, bridgeAlreadyGone);
}

export function resetLumberyard(h: BlunderHost, startX: number): void {
  h.craneBrokenAt = startX > blunder.lumberyard.craneX + 140 ? 0 : -Infinity;
  h.logChockBrokenAt = startX > blunder.lumberyard.logPileX + 160 ? 0 : -Infinity;
  h.cookhouseBrokenAt = startX > blunder.lumberyard.cookhouseX + 140 ? 0 : -Infinity;
  const pileY = h.sim.heightAt(blunder.lumberyard.logPileX) - 18;
  for (let i = 0; i < h.stampedeLogs.length; i++) {
    const log = h.stampedeLogs[i];
    log.x = log.previousX = blunder.lumberyard.logPileX + (i - 1) * 16;
    log.y = log.previousY = pileY - (i === 1 ? 18 : 0);
    log.angle = log.previousAngle = 0;
    log.active = false;
  }
}

export function resetLookout(h: BlunderHost, startX: number): void {
  const pastLookout = startX > blunder.lookout.gorgeX2 - 40;
  h.lookoutState = pastLookout ? 'bridged' : 'standing';
  h.lookoutAngle = h.previousLookoutAngle = pastLookout ? Math.PI * 0.5 : 0;
  h.lookoutFallDir = pastLookout ? 1 : -1;
  h.lookoutGroanProgress = pastLookout ? 1 : 0;
  h.lookoutStateAt = -Infinity;
  h.lookoutStrikeAt = pastLookout ? 0 : -Infinity;
  h.lookoutBraceBrokenAt = pastLookout ? 0 : -Infinity;
  h.lookoutBridgedAt = pastLookout ? 0 : -Infinity;
  h.lookoutWarned = pastLookout;
  setLookoutBridgeActive(h, pastLookout);
}

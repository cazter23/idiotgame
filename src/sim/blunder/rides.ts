import Matter from 'matter-js';
import { BLUNDER as B, CAT, GARY, POWERS } from '../config';
import { blunder } from '../levels/mt-blunder';
import { CAUSES } from '../lines';
import type { Gary } from '../gary';
import type { Sim } from '../sim';
import { clamp, flumeTroughY, type BlunderHost, type BlunderRiderState } from './types';

const { Body } = Matter;

/** Create the real one-way physical decks for the Cedar Log Flume (gentle entry ramp + both intact spans). */
export function createFlumeDecks(sim: Sim): Matter.Body[] {
  const makeFlumeDeck = (ax: number, ay: number, bx: number, by: number): Matter.Body => {
    const len = Math.hypot(bx - ax, by - ay);
    const ang = Math.atan2(by - ay, bx - ax);
    const thick = 22;
    const cx = (ax + bx) * 0.5 - Math.sin(ang) * (thick * 0.5);
    const cy = (ay + by) * 0.5 + Math.cos(ang) * (thick * 0.5);
    const body = Matter.Bodies.rectangle(cx, cy, len, thick, {
      isStatic: true,
      angle: ang,
      label: 'blunderFlumeDeck',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    body.friction = 0.28;
    return body;
  };
  const fl = blunder.flume;
  const rampX0 = fl.startX - 44;
  return [
    makeFlumeDeck(rampX0, sim.heightAt(rampX0), fl.startX + 4, flumeTroughY(fl.startX)),
    makeFlumeDeck(fl.startX - 2, flumeTroughY(fl.startX), fl.gapX1, flumeTroughY(fl.gapX1)),
    makeFlumeDeck(fl.gapX2, flumeTroughY(fl.gapX2), fl.endX + 4, flumeTroughY(fl.endX)),
  ];
}

/** Walkable top surface Y of the intact Cedar Log Flume spans at world `x`, or null over the broken gap/outside. */
export function flumeSurfaceYAt(sim: Sim, x: number): number | null {
  const fl = blunder.flume;
  const rampX0 = fl.startX - 44;
  if (x >= rampX0 && x < fl.startX) {
    const t = (x - rampX0) / (fl.startX - rampX0);
    const y0 = sim.heightAt(rampX0);
    return y0 + (fl.startY - y0) * t;
  }
  if ((x >= fl.startX && x <= fl.gapX1) || (x >= fl.gapX2 && x <= fl.endX + 4)) {
    return flumeTroughY(x);
  }
  return null;
}

/** Let Gary phase up through the Cedar Log Flume decks from the creek bed below, but not down through them. */
export function shouldPhaseFlumeOneWay(sim: Sim, g: Gary): boolean {
  const flumeY = flumeSurfaceYAt(sim, g.x);
  return (
    flumeY !== null &&
    g.previousFeetY > flumeY + 10 &&
    g.feetY > flumeY + 10 &&
    g.y - GARY.radius < flumeY + 26
  );
}

// ------------------------------------------------------------------ Act 1B: Runaway Honey Barrel

export function breakOrchardPine(h: BlunderHost, now: number): void {
  if (h.orchardPineBrokenAt >= 0) return;
  h.orchardPineBrokenAt = now;
  const px = blunder.barrel.pineX;
  const py = h.sim.heightAt(px);
  h.spray(px, py - 42, 'wood', 12, 4);
  h.spray(px, py - 58, 'leaf', 12, 2);
  h.spray(px, py - 30, 'spark', 6, 0);
  h.sim.emit({ type: 'boulderSmash', x: px, y: py - 36, r: 28 });
}

export function gustBarrel(h: BlunderHost, x: number, y: number, dx: number, dy: number, strength: number): void {
  const now = h.sim.now;
  const reach = POWERS.gust.radius + 95;
  for (const g of h.sim.garys) {
    const slot: 1 | 2 = g === h.sim.gary2 ? 2 : 1;
    const r = h.riders[slot];
    if (r.ride === 'barrel' && Math.hypot(g.x - x, g.y - y) < reach) {
      const vx = g.body.velocity.x + dx * strength * 0.14;
      const vy = dy < -0.35 ? Math.min(g.body.velocity.y, -7.2) : g.body.velocity.y;
      Body.setVelocity(g.body, { x: clamp(vx, 1.4, B.barrelMaxSpeed + 1.5), y: vy });
      if (dx < -0.25) r.barrelBrakingUntil = now + 700;
      h.spray(r.barrelX, r.barrelY, 'leaf', 4, dx * 4);
    }
  }
}

export function tickBarrel(h: BlunderHost, now: number): void {
  for (const g of h.sim.garys) {
    tickBarrelFor(h, g, g === h.sim.gary2 ? 2 : 1, now);
  }
}

function tickBarrelFor(h: BlunderHost, g: Sim['gary'], slot: 1 | 2, now: number): void {
  const r = h.riders[slot];
  r.previousBarrelX = r.barrelX;
  r.previousBarrelY = r.barrelY;
  r.previousBarrelAngle = r.barrelAngle;

  if (r.barrelBrokenAt >= 0) return;

  // Detached runaway barrel after Gary gets clotheslined off it: keep rolling briefly before bursting!
  if (r.barrelDetachedAt >= 0) {
    r.barrelX += r.barrelFreeVx;
    const gY = h.sim.heightAt(r.barrelX);
    r.barrelFreeVy = Math.min(11, r.barrelFreeVy + 0.38);
    r.barrelY += r.barrelFreeVy;
    if (r.barrelY > gY - 23) {
      r.barrelY = gY - 23;
      r.barrelFreeVy = -Math.abs(r.barrelFreeVy) * 0.28;
    }
    r.barrelAngle += r.barrelFreeVx * 0.05;
    if (now - r.barrelDetachedAt > 620 || r.barrelX >= blunder.barrel.bumperX - 24) {
      r.barrelBrokenAt = now;
      h.spray(r.barrelX, r.barrelY, 'wood', 12, 4);
      h.spray(r.barrelX, r.barrelY, 'honey', 8, 3);
    }
    return;
  }

  // Telegraph before mounting
  if (!h.barrelWarned && g.alive && g.x >= blunder.barrel.startX - 240 && g.x < blunder.barrel.startX) {
    h.barrelWarned = true;
    g.say('! BIG BARREL!!', 1500, 'lure');
  }

  // Mount the runaway Honey Barrel (in Double Booking, each racer gets their own barrel!)
  const canMount =
    r.ride !== 'barrel' &&
    (slot === 2 || h.barrelChockBrokenAt < 0) &&
    g.alive &&
    Math.abs(g.x - blunder.barrel.startX) < 38 &&
    g.y > (slot === 2 ? h.sim.heightAt(blunder.barrel.startX) - 23 : r.barrelY) - 60;
  if (canMount) {
    r.ride = 'barrel';
    // Only slot 1 breaks the shared chock so P2 arriving first cannot lock P1 out in Double Booking.
    if (slot === 1 && h.barrelChockBrokenAt < 0) h.barrelChockBrokenAt = now;
    const cy = h.sim.heightAt(blunder.barrel.startX);
    r.barrelX = r.previousBarrelX = g.x;
    r.barrelY = r.previousBarrelY = cy - 23;
    h.spray(blunder.barrel.startX + 20, cy - 12, 'wood', 9, 4);
    h.spray(blunder.barrel.startX, cy - 22, 'honey', 6, 2);
    Body.setVelocity(g.body, { x: B.barrelMinSpeed + 0.6, y: -1.4 });
    g.say('wheee!!', 1100, 'thanks');
    h.sim.emit({ type: 'powderLand', x: blunder.barrel.startX, y: cy });
  }

  if (r.ride !== 'barrel') return;
  if (!g.alive) {
    r.ride = null;
    return;
  }

  // Check Chrono freeze: hold barrel still if Gary is frozen inside a Chrono Bubble!
  if (h.sim.powers.isPointInChrono(g.x, g.y)) return;

  // Downhill barrel momentum (brakeable with backward Gust; vaultable with Earth pillars!)
  const overCreek = g.x > blunder.barrel.creek.x1 - 12 && g.x < blunder.barrel.creek.x2 + 12;
  const groundY = h.sim.heightAt(g.x);
  const onGround = !overCreek && g.y >= groundY - GARY.radius - 46;

  if (onGround) {
    const accel = now < r.barrelBrakingUntil ? -0.09 : B.barrelAccel;
    const nextVx = clamp(g.body.velocity.x + accel, now < r.barrelBrakingUntil ? 1.8 : B.barrelMinSpeed, B.barrelMaxSpeed);
    Body.setVelocity(g.body, { x: nextVx, y: g.body.velocity.y });
  }

  // Earth pillar raised directly ahead of the barrel acts as a launch ramp!
  for (const p of h.sim.powers.pillars) {
    if (p.phase === 'sink' || p.h < 22) continue;
    if (p.x > g.x - 10 && p.x < g.x + 56 && Math.abs(g.y - (p.baseY - p.h)) < 75) {
      Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 5.8), y: -B.barrelRampVy });
      h.spray(p.x, p.baseY - p.h, 'wood', 6, 3);
      h.spray(p.x, p.baseY - p.h, 'honey', 5, 2);
      h.sim.emit({ type: 'powderLand', x: p.x, y: p.baseY - p.h });
    }
  }

  // Barrel rolls cleanly ON TOP of the ground (radius 23 px, zero terrain clipping!)
  r.barrelX = g.x;
  r.barrelY = overCreek ? g.y - 5 : Math.min(g.y - 5, groundY - 23);
  r.barrelAngle += g.body.velocity.x * 0.042;

  // Periodic golden honey drip trail
  if (h.sim.random() < 0.14) {
    h.spray(r.barrelX - 10, r.barrelY + 8, 'honey', 1, -1);
  }

  // Destructible orchard fence & apple crates
  if (h.orchardFenceBrokenAt < 0 && g.x >= blunder.barrel.fenceX - 24) {
    h.orchardFenceBrokenAt = now;
    const fy = h.sim.heightAt(blunder.barrel.fenceX);
    h.spray(blunder.barrel.fenceX, fy - 24, 'wood', 10, 5);
    h.spray(blunder.barrel.fenceX, fy - 24, 'straw', 5, 3);
    h.sim.emit({ type: 'powderLand', x: blunder.barrel.fenceX, y: fy });
  }
  if (h.orchardCratesBrokenAt < 0 && g.x >= blunder.barrel.cratesX - 24) {
    h.orchardCratesBrokenAt = now;
    const cy = h.sim.heightAt(blunder.barrel.cratesX);
    h.spray(blunder.barrel.cratesX, cy - 26, 'wood', 8, 5);
    h.spray(blunder.barrel.cratesX, cy - 32, 'apple', 10, 4);
    h.spray(blunder.barrel.cratesX, cy - 38, 'straw', 7, 2);
    h.sim.emit({ type: 'powderLand', x: blunder.barrel.cratesX, y: cy });
  }

  // Leaning Orchard Pine Arch: telegraph immediately once rolling so player gets ~1.9s to smash/vault/brake!
  if (!h.pineWarned && h.orchardPineBrokenAt < 0 && g.x >= blunder.barrel.startX + 12) {
    h.pineWarned = true;
    g.say('! LOW PINE!!', 1600, 'lure');
  }
  if (h.orchardPineBrokenAt < 0 && Math.abs(g.x - blunder.barrel.pineX) < 34) {
    const pineGround = h.sim.heightAt(blunder.barrel.pineX);
    const vaultedOver = g.y < pineGround - 92;
    if (!vaultedOver) {
      breakOrchardPine(h, now);
      if (g.body.velocity.x > B.barrelSafeImpact && now >= r.barrelBrakingUntil) {
        // Clothesline whiplash! Detach the barrel forward and whip Gary backward/upward in a spinning cartwheel!
        r.ride = null;
        r.barrelDetachedAt = now;
        r.barrelFreeVx = Math.max(5.8, g.body.velocity.x * 1.05);
        r.barrelFreeVy = -1.6;
        Body.setPosition(g.body, { x: g.x - 10, y: g.y - 18 });
        g.prevVel = { x: -1.0, y: 1.4 };
        Body.setVelocity(g.body, { x: -6.8, y: -4.8 });
        h.sim.killGary('Clotheslined by an autumn pine.', 'flung', g);
        return;
      }
      // Safe braked bump: splinters the rotted pine with a comical backward bonk recoil!
      g.goatButtUntil = now + 460;
      Body.setVelocity(g.body, { x: B.barrelMinSpeed + 0.3, y: -3.6 });
    }
  }

  // Creek Gap fall check: dropping into the rushing creek dismounts & splats
  if (overCreek && g.y > blunder.barrel.creek.floorY - 46) {
    r.ride = null;
    r.barrelBrokenAt = now;
    h.spray(g.x, g.y, 'water', 14, 2);
    h.spray(g.x, g.y, 'wood', 8, 2);
    h.sim.killGary(g.line(CAUSES.fell), 'splat', g);
    return;
  }

  // Creek Lip: tiny helpful lip hop if cruising at speed
  if (g.x >= blunder.barrel.creek.x1 - 18 && g.x <= blunder.barrel.creek.x1 + 8 && g.body.velocity.x >= 3.6 && g.body.velocity.y >= -1) {
    Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 5.4), y: -5.5 });
  }

  // Mossy Boulder Bumper dismount at CP1!
  if (g.x >= blunder.barrel.bumperX - 24) {
    r.ride = null;
    r.barrelBrokenAt = now;
    const by = h.sim.heightAt(blunder.barrel.bumperX);
    h.spray(blunder.barrel.bumperX, by - 26, 'wood', 14, 4);
    h.spray(blunder.barrel.bumperX, by - 26, 'honey', 10, 3);
    h.spray(blunder.barrel.bumperX, by - 20, 'rock', 5, 2);
    Body.setVelocity(g.body, { x: 3.4, y: -4.2 });
    h.sim.emit({ type: 'boulderSmash', x: blunder.barrel.bumperX, y: by - 24, r: 28 });
  }
}

// ------------------------------------------------------------------ Act 3B: Cedar Log Flume

export function breakFlumeBeam(h: BlunderHost, now: number): void {
  if (h.flumeBeamBrokenAt >= 0) return;
  h.flumeBeamBrokenAt = now;
  const bx = blunder.flume.beamX;
  const by = flumeTroughY(bx) - 52;
  h.spray(bx, by, 'wood', 14, 3);
  h.spray(bx, by, 'spark', 6, 0);
  h.sim.emit({ type: 'boulderSmash', x: bx, y: by, r: 26 });
}

export function gustFlume(h: BlunderHost, x: number, y: number, dx: number, dy: number, strength: number): void {
  const now = h.sim.now;
  const reach = POWERS.gust.radius + 95;
  for (const g of h.sim.garys) {
    const slot: 1 | 2 = g === h.sim.gary2 ? 2 : 1;
    const r = h.riders[slot];
    if (r.ride === 'flume' && Math.hypot(g.x - x, g.y - y) < reach) {
      if (dx < -0.35 && strength >= 0.35) {
        dismountFlume(g, r);
        h.spray(g.x, g.y + 12, 'water', 8, -3);
      } else if (dy < -0.25) {
        r.flumeHopUntil = Math.max(r.flumeHopUntil, now + 680);
        Body.setVelocity(g.body, {
          x: Math.max(g.body.velocity.x, B.flumeSpeed + 0.8),
          y: Math.min(g.body.velocity.y, -8.2),
        });
        h.spray(g.x, g.y + 12, 'water', 6, 3);
      } else if (dx > 0.25) {
        Body.setVelocity(g.body, { x: Math.min(9.5, g.body.velocity.x + 1.8), y: g.body.velocity.y });
      }
    }
  }
}

export function tickFlume(h: BlunderHost, now: number): void {
  for (const g of h.sim.garys) {
    tickFlumeFor(h, g, g === h.sim.gary2 ? 2 : 1, now);
  }
}

/** Release Gary from the cedar flume log so he moves freely while the empty log shoots down the chute. */
function dismountFlume(g: Sim['gary'], r: BlunderRiderState): void {
  r.ride = null;
  r.flumeDismounted = true;
  r.flumeLogFree = true;
  r.flumeLogX = clamp(r.flumeLogX, blunder.flume.startX, blunder.flume.endX);
  r.flumeLogY = flumeTroughY(r.flumeLogX) - 10;
  r.flumeLogVx = Math.max(B.flumeSpeed + 0.4, g.body.velocity.x);
  r.flumeLogVy = 0.6;
}

function clothesline(h: BlunderHost, g: Sim['gary'], now: number): void {
  breakFlumeBeam(h, now);
  Body.setPosition(g.body, { x: g.x - 10, y: g.y - 18 });
  g.prevVel = { x: -1.0, y: 1.5 };
  Body.setVelocity(g.body, { x: -6.5, y: -4.8 });
  h.sim.killGary('Clotheslined by a lumber beam.', 'flung', g);
}

/** The chute still supports a dismounted rider: catches high-speed falls onto the one-way deck
 *  and applies the downhill water current while staying inert when Gary is underneath the trestle. */
function landOnFlume(g: Sim['gary'], r: BlunderRiderState, now: number): void {
  const { startX, endX, gapX1, gapX2, startY, endY } = blunder.flume;
  if (!g.alive || g.trap || r.ride || g.x < startX || g.x >= endX || (g.x > gapX1 && g.x < gapX2)) return;
  if (g.body.velocity.y < -0.35) return;
  const y = flumeTroughY(g.x);
  const prevY = flumeTroughY(g.previousX);
  if (g.previousFeetY > prevY + 10 || g.feetY < y - 3) return;
  const vx = Math.max(B.flumeCurrent, g.body.velocity.x);
  if (g.feetY > y) Body.setPosition(g.body, { x: g.x, y: y - GARY.radius });
  Body.setVelocity(g.body, { x: vx, y: vx * (endY - startY) / (endX - startX) });
  g.lastGroundAt = g.lastSolidAt = now;
}

function tickFlumeFor(h: BlunderHost, g: Sim['gary'], slot: 1 | 2, now: number): void {
  const r = h.riders[slot];
  r.previousFlumeLogX = r.flumeLogX;
  r.previousFlumeLogY = r.flumeLogY;
  r.previousFlumeLogAngle = r.flumeLogAngle;

  // Persistent free-running cedar log: shoots out of the spout, dives into the scooped splashdown pool, and bobs!
  if (r.flumeLogFree) {
    const sp = blunder.flume.splashPond;
    if (!r.flumeLogFloating) {
      r.flumeLogX += r.flumeLogVx;
      r.flumeLogVy += 0.36;
      r.flumeLogY += r.flumeLogVy;
      r.flumeLogAngle = clamp(Math.atan2(r.flumeLogVy, Math.max(1.5, r.flumeLogVx)), -0.35, 0.58);
      if (r.flumeLogX >= sp.x1 + 18 && r.flumeLogY >= sp.surfaceY + 6) {
        r.flumeLogFloating = true;
        r.flumeLogVy = Math.min(r.flumeLogVy * 0.42, 3.2);
        r.flumeLogVx *= 0.45;
        h.spray(r.flumeLogX, sp.surfaceY, 'water', 16, 4);
      } else if (r.flumeLogX < sp.x1 + 18) {
        const ty = flumeTroughY(r.flumeLogX) - 10;
        if (r.flumeLogX < blunder.flume.endX && r.flumeLogY > ty) {
          r.flumeLogY = ty;
          r.flumeLogVy = 0.8;
        }
      }
    } else {
      // Gentle buoyant spring bobbing & settling inside the splashdown millpond!
      const restX = clamp(r.flumeLogX + r.flumeLogVx, sp.x1 + 42, sp.x2 - 42);
      r.flumeLogX = restX;
      r.flumeLogVx *= 0.92;
      const targetY = sp.surfaceY + 4 + Math.sin(now * 0.0042) * 3.5;
      r.flumeLogVy = (r.flumeLogVy + (targetY - r.flumeLogY) * 0.08) * 0.86;
      r.flumeLogY += r.flumeLogVy;
      const targetAng = Math.sin(now * 0.0034) * 0.07;
      r.flumeLogAngle += (targetAng - r.flumeLogAngle) * 0.1;
    }
  }

  const { startX, endX, gapX1, gapX2, gapFloorY, beamX } = blunder.flume;
  if (g.alive && r.ride === null && g.x >= startX - 60 && g.x <= endX + 40) {
    if (g.x > gapX1 && g.x < gapX2 && g.y > gapFloorY - 46) {
      h.sim.killGary(g.line(CAUSES.fell), 'splat', g);
    } else if (
      h.flumeBeamBrokenAt < 0 &&
      Math.abs(g.x - beamX) < 30 &&
      Math.abs(g.y - (flumeTroughY(beamX) - 54)) < 54
    ) {
      clothesline(h, g, now);
    } else {
      h.sim.afterStep(() => landOnFlume(g, r, now));
    }
  }
  if (r.flumeDismounted) return;

  if (!h.flumeWarned && g.alive && g.x >= blunder.flume.startX - 200 && g.x < blunder.flume.startX) {
    h.flumeWarned = true;
    g.say('! FREE WATER SLIDE!!', 1500, 'lure');
  }

  // Mount the Cedar Log at the top of the flume chute
  if (
    r.ride !== 'flume' &&
    g.alive &&
    Math.abs(g.x - blunder.flume.startX) < 42 &&
    Math.abs(g.y - flumeTroughY(blunder.flume.startX)) < 68
  ) {
    r.ride = 'flume';
    Body.setVelocity(g.body, { x: B.flumeSpeed, y: 0.6 });
    h.spray(blunder.flume.startX, flumeTroughY(blunder.flume.startX), 'water', 10, 4);
    g.say('wheee!!', 1100, 'thanks');
  }

  if (r.ride !== 'flume') return;
  if (!g.alive) {
    r.ride = null;
    return;
  }

  if (h.sim.powers.isPointInChrono(g.x, g.y)) return;

  const inGap = g.x > blunder.flume.gapX1 + 8 && g.x < blunder.flume.gapX2 - 8;
  const troughY = flumeTroughY(g.x);
  const hopping = now < r.flumeHopUntil && g.y < troughY - 46;

  // Check if an Earth pillar or Nimbus pad bridges the Broken Trestle Gap!
  const gapBridged =
    h.sim.powers.pillars.some(
      (p) => p.phase !== 'sink' && p.h > 40 && p.x >= blunder.flume.gapX1 - 36 && p.x <= blunder.flume.gapX2 + 36,
    ) ||
    h.sim.powers.nimbuses.some(
      (n) => n.phase === 'active' && n.x >= blunder.flume.gapX1 - 45 && n.x <= blunder.flume.gapX2 + 45,
    );
  const crossingBridge =
    gapBridged && g.x >= blunder.flume.gapX1 - 60 && g.x <= blunder.flume.gapX2 + 60;

  // Dismount cleanly if Gary is launched high off the chute (e.g., Earth pillar, Nimbus, strong gust),
  // yanked back behind the flume start, or grabbed by Tether — never glue the log to him in midair!
  const tetherGrabbing = h.sim.powers.tethers.some(
    (t) => t.phase === 'latched' && t.targetKind === 'gary' && t.targetBody === g.body,
  );
  if (
    tetherGrabbing ||
    g.x < blunder.flume.startX - 48 ||
    (!crossingBridge && (g.y < troughY - 145 || (now >= r.flumeHopUntil && g.y < troughY - 105))) ||
    (!inGap && g.y > troughY + 26)
  ) {
    dismountFlume(g, r);
    return;
  }

  if (!inGap || gapBridged) {
    if (!hopping) {
      // Keep Gary smoothly supported along the elevated flume trough above the creek bed!
      const surfY = troughY - GARY.radius - 8;
      if (!inGap && g.y > surfY) {
        Body.setPosition(g.body, { x: g.x, y: surfY });
        Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, B.flumeSpeed), y: 0.4 });
      } else {
        Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, B.flumeSpeed), y: g.body.velocity.y });
      }
      if (gapBridged && g.x >= blunder.flume.gapX1 - 44 && g.x <= blunder.flume.gapX2 + 24) {
        const bridgePillar = h.sim.powers.pillars.find(
          (p) => p.phase !== 'sink' && p.h > 40 && p.x >= blunder.flume.gapX1 - 36 && p.x <= blunder.flume.gapX2 + 36,
        );
        const deckY = bridgePillar ? Math.min(troughY, bridgePillar.baseY - bridgePillar.h) : troughY;
        if (g.y > deckY - GARY.radius - 10) {
          Body.setPosition(g.body, { x: g.x + 2, y: deckY - GARY.radius - 12 });
          Body.setVelocity(g.body, { x: B.flumeSpeed + 1.0, y: -1.8 });
        }
      }
    }
  } else if (g.y > blunder.flume.gapFloorY - 46) {
    // Fell through unbridged broken trestle gap into rocky rapids!
    r.ride = null;
    r.flumeDismounted = true;
    h.spray(g.x, g.y, 'water', 14, 2);
    h.spray(g.x, g.y, 'wood', 8, 2);
    h.sim.killGary(g.line(CAUSES.fell), 'splat', g);
    return;
  }

  // Track log under Gary (staying down in the water trough when Gary hops or lifts above it)
  r.flumeLogX = g.x;
  r.flumeLogY = inGap ? g.y + 16 : Math.max(troughY - 14, g.y + 16);
  if (h.sim.random() < 0.35 && !inGap) {
    h.spray(r.flumeLogX - 18, r.flumeLogY + 4, 'water', 2, -2);
  }

  // Obstacle 1: Low Overhead Cross-Beam (smash with Sky Boulder or hop over with upward Gust!)
  if (h.flumeBeamBrokenAt < 0 && Math.abs(g.x - blunder.flume.beamX) < 30) {
    const beamY = flumeTroughY(blunder.flume.beamX) - 54;
    if (g.y > beamY - 18) {
      r.ride = null;
      r.flumeDismounted = true;
      r.flumeLogFree = true;
      r.flumeLogVx = Math.max(B.flumeSpeed + 1.0, g.body.velocity.x);
      r.flumeLogVy = 0.8;
      clothesline(h, g, now);
      return;
    }
  }

  // Flume mouth splashdown ski-jump! Gary launches cleanly while the cedar log dives & floats in the plunge pool!
  if (g.x >= blunder.flume.endX - 18) {
    r.ride = null;
    r.flumeDismounted = true;
    r.flumeSplashedAt = now;
    r.flumeLogFree = true;
    r.flumeLogVx = 4.6;
    r.flumeLogVy = -1.2;
    g.ignoreImpactUntil = now + 750;
    g.ecoLaunchUntil = now + 900;
    Body.setVelocity(g.body, { x: B.flumeLaunchVx, y: -B.flumeLaunchVy });
    h.spray(blunder.flume.endX, blunder.flume.endY, 'water', 18, 6);
    h.spray(blunder.flume.endX, blunder.flume.endY - 10, 'wood', 5, 4);
    h.sim.emit({ type: 'powderLand', x: blunder.flume.endX, y: blunder.flume.endY });
  }
}

export function resetBarrel(h: BlunderHost, startX: number): void {
  const r1 = h.riders[1];
  r1.barrelX = r1.previousBarrelX = blunder.barrel.startX;
  r1.barrelY = r1.previousBarrelY = h.sim.heightAt(blunder.barrel.startX) - 23;
  r1.barrelAngle = r1.previousBarrelAngle = 0;
  h.barrelChockBrokenAt = startX > blunder.barrel.bumperX ? 0 : -Infinity;
  r1.barrelBrokenAt = startX > blunder.barrel.bumperX ? 0 : -Infinity;
  r1.barrelDetachedAt = -Infinity;
  r1.barrelFreeVx = 0;
  r1.barrelFreeVy = 0;
  r1.barrelBrakingUntil = 0;
  h.orchardFenceBrokenAt = startX > blunder.barrel.fenceX + 80 ? 0 : -Infinity;
  h.orchardCratesBrokenAt = startX > blunder.barrel.cratesX + 80 ? 0 : -Infinity;
  h.orchardPineBrokenAt = startX > blunder.barrel.pineX + 80 ? 0 : -Infinity;
  h.barrelWarned = startX > blunder.barrel.startX;
  h.pineWarned = startX > blunder.barrel.pineX;
}

export function resetFlume(h: BlunderHost, startX: number): void {
  const r1 = h.riders[1];
  const r2 = h.riders[2];
  r1.flumeLogX = r1.previousFlumeLogX = blunder.flume.startX;
  r1.flumeLogY = r1.previousFlumeLogY = flumeTroughY(blunder.flume.startX) - 10;
  r1.flumeLogAngle = r1.previousFlumeLogAngle = 0.24;
  r1.flumeLogVx = 0;
  r1.flumeLogVy = 0;
  r1.flumeLogFree = false;
  r1.flumeLogFloating = startX > blunder.flume.endX;
  if (r1.flumeLogFloating) {
    const sp = blunder.flume.splashPond;
    r1.flumeLogX = r1.previousFlumeLogX = (sp.x1 + sp.x2) * 0.5 + 14;
    r1.flumeLogY = r1.previousFlumeLogY = sp.surfaceY + 4;
    r1.flumeLogAngle = r1.previousFlumeLogAngle = 0.04;
  }
  h.flumeBeamBrokenAt = startX > blunder.flume.beamX + 120 ? 0 : -Infinity;
  r1.flumeSplashedAt = startX > blunder.flume.endX + 80 ? 0 : -Infinity;
  h.flumeWarned = startX > blunder.flume.startX;
  r1.flumeHopUntil = 0;
  r1.flumeDismounted = startX > blunder.flume.endX;
  r2.flumeLogX = r2.previousFlumeLogX = r1.flumeLogX;
  r2.flumeLogY = r2.previousFlumeLogY = r1.flumeLogY;
  r2.flumeLogAngle = r2.previousFlumeLogAngle = r1.flumeLogAngle;
  r2.flumeLogFloating = r1.flumeLogFloating;
  r2.flumeDismounted = r1.flumeDismounted;
  r2.barrelBrokenAt = startX > blunder.barrel.bumperX + 40 ? 0 : -Infinity;
}

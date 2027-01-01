import Matter from 'matter-js';
import {
  BOULDERS,
  CHALLENGE,
  GARY,
  POND,
  POWERS,
  QUICKSAND,
  SHRINES,
  SKILL,
  SNOWBALL,
  SYNERGY,
  WIPEOUT,
} from '../config';
import type { PlayerSlot } from '../coop';
import type { Gary } from '../gary';
import type { Bear } from '../hazards/bear';
import type { RollingBoulder } from '../hazards/boulder';
import type { Goat } from '../hazards/goat';
import type { Hazard } from '../hazards/hazard';
import type { LavaBomb } from '../hazards/lava-bomb';
import type { GrowingSnowball } from '../hazards/snowball';
import { LINES } from '../lines';
import type { ChronoBubble, FrozenBodyState, NimbusPad } from '../powers';
import {
  applyClutchBonus,
  awardSynergy,
  clearFeather,
  isBear,
  isBoulder,
  isChasm,
  isGoat,
  isLavaBomb,
  isLavaPit,
  isSnowball,
  isSunPendulum,
  releaseGaryTrap,
  runProjectileHazardSmash,
  timeBombTrack,
  touchGaryByPower,
  wreckingTrack,
} from './core';
import type { SynergyContext } from './types';

function bounceGaryOnNimbus(ctx: SynergyContext, g: Gary, pad: NimbusPad, now: number, electrified: boolean): void {
  const cfg = POWERS.nimbus;
  const preVy = g.body.velocity.y;
  const preVx = g.body.velocity.x;
  const wasSurfing = g.isSurfing(now) || (g.surfingUntil > now && preVx > GARY.walkSpeed * 1.15);

  // Check Clutch Save BEFORE altering velocity: catching a lethal-speed fall or deep chasm drop!
  const chasmClutch = ctx.hazards.some(
    (h) => isChasm(h) && g.x > h.def.x1 && g.x < h.def.x2 && g.y > h.def.topY + SKILL.clutchChasmDrop,
  );
  const fallClutch =
    !g.grounded(now) &&
    !g.inWater &&
    preVy >= GARY.lethalImpact * SKILL.clutchFallFactor &&
    !(now - g.lastGodTouchAt < GARY.blameMs);
  if (!ctx.won && (chasmClutch || fallClutch)) {
    const peril = ctx.perilFor ? ctx.perilFor(g) : ctx.peril;
    if (peril.since === null) {
      peril.since = now - SHRINES.minPerilMs - 50;
    }
    peril.last = now;
    peril.helped = true;
    peril.helper = 'nimbus';
    peril.helperActor = pad.actor;
    // Award Clutch Save immediately on the catch and clear peril.clutch so buildShrine never double-pays.
    const paidNow = applyClutchBonus(ctx, now, pad.actor, g);
    peril.clutch = !paidNow;
    if (paidNow && g.alive && now >= g.speech.until) g.say(g.line(LINES.clutch), 1400, 'thanks');
  }

  g.interruptPray(now);
  pad.bouncedAt.set(g.body, now);
  pad.lastBounceAt = now;
  let nextVx = wasSurfing
    ? Math.max(preVx * cfg.surfLaunchMult, cfg.forwardBias + 3.0)
    : Math.max(preVx * 0.55, 0) + cfg.forwardBias;
  if (g.trialPhysics && !ctx.won && preVy > 0 && preVx >= WIPEOUT.taperStart) {
    nextVx = Math.max(nextVx, preVx);
    g.trialLaunch('nimbus');
  }
  const bounceScale = ctx.modifiers.clumsyGod ? CHALLENGE.clumsyNimbusFactor : 1;
  nextVx *= bounceScale;
  const upVel = (ctx.won ? cfg.upVel * 1.16 : cfg.upVel) * bounceScale;
  Matter.Body.setVelocity(g.body, { x: nextVx, y: -upVel });

  g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + cfg.bounceGraceMs);
  g.waterGraceUntil = Math.max(g.waterGraceUntil, now + Math.max(POND.gustGraceMs, QUICKSAND.rescueGraceMs));
  g.inQuicksand = false;
  touchGaryByPower(ctx, g, 'nimbus', pad.actor, now);
  if (ctx.won) {
    ctx.onSummitPowerTouch(true, 'nimbus');
    ctx.onSummitGag?.('moonBounce', pad.x, pad.y);
  }
  // Chrono Step check: Nimbus-bouncing off or right beside a Chrono-frozen projectile or Sun-Dial Pendulum!
  for (const bubble of ctx.powers.chronos) {
    if (bubble.phase !== 'active') continue;
    let paidStep = false;
    for (const st of bubble.frozen.values()) {
      if (st.hazardId === null || bubble.stepPaidIds.has(st.hazardId)) continue;
      if (Math.hypot(g.x - st.body.position.x, g.y - st.body.position.y) <= 78) {
        bubble.stepPaidIds.add(st.hazardId);
        awardSynergy(ctx, 'chronoStep', g.x, g.y, SYNERGY.chronoStepRefund, 'Chrono Step', SYNERGY.chronoStepZeal, pad.actor);
        paidStep = true;
        break;
      }
    }
    if (paidStep) break;
    for (const h of ctx.hazards) {
      if (h.removed || !isSunPendulum(h) || !h.frozen || bubble.stepPaidIds.has(h.id)) continue;
      if (Math.hypot(g.x - h.bobX, g.y - h.bobY) <= h.bobRadius + 52) {
        bubble.stepPaidIds.add(h.id);
        awardSynergy(ctx, 'chronoStep', g.x, g.y, SYNERGY.chronoStepRefund, 'Chrono Step', SYNERGY.chronoStepZeal, pad.actor);
        paidStep = true;
        break;
      }
    }
    if (paidStep) break;
  }
  // Trapeze check: bouncing onto Nimbus shortly after a Halo Tether swing!
  if (now - g.lastTetherAt <= POWERS.tether.trapezeWindowMs) {
    const setupActor = g.lastTetherActor;
    g.lastTetherAt = -1e9;
    awardSynergy(ctx, 'trapeze', pad.x, pad.y, SYNERGY.trapezeRefund, 'Trapeze', SYNERGY.synergyZealBonus, pad.actor, setupActor);
  }
  g.lastNimbusBounceAt = now;
  g.lastNimbusBounceActor = pad.actor;
  g.lastGroundAt = -1e9;
  g.lastIceAt = -1e9;
  g.onIce = false;
  g.surfingUntil = 0;
  clearFeather(ctx, g);

  ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'gary', electrified });
  if (electrified) {
    g.daze(now, false);
    if (now >= g.speech.until) g.say(g.line(LINES.startled), 1200, 'startled');
  } else {
    g.react('nimbus', now);
  }
}

/** One-way spring bounce + electrified cushion zaps for active Nimbus Clouds. */
export function stepNimbusInteractions(ctx: SynergyContext, now: number): void {
  if (ctx.powers.nimbuses.length === 0) return;
  const cfg = POWERS.nimbus;

  for (const pad of ctx.powers.nimbuses) {
    if (pad.phase !== 'active') continue;
    const halfW = pad.width / 2;
    const halfH = pad.height / 2;
    const electrified = ctx.powers.isElectrifiedNimbus(pad, now);

    // 1) Gary landing/skimming onto the top of the cloud cushion (skip when rolled inside a snowball).
    for (const g of ctx.garys) {
      if (!g.alive || g.trap?.kind === 'snowballCore') continue;
      const last = pad.bouncedAt.get(g.body) ?? -1e9;
      const withinX = Math.abs(g.x - pad.x) <= halfW + GARY.radius * 0.75;
      const feetY = g.feetY;
      const onTopBand = feetY >= pad.y - halfH - 6 && feetY <= pad.y + halfH + 8 && g.previousFeetY <= pad.y + halfH + 10;
      if (now - last >= cfg.bounceCooldownMs && withinX && onTopBand && g.body.velocity.y >= -0.6) {
        if (g.trap) releaseGaryTrap(ctx, 'nimbus', now, { x: 0, y: -1 }, g);
        bounceGaryOnNimbus(ctx, g, pad, now, electrified);
      }
    }

    // 2) Rolling boulders & Sky Boulders hitting the cloud cushion (Sky Punt & Super Boing).
    for (const h of ctx.hazards) {
      if (h.removed) continue;
      if (isBoulder(h)) {
        const b = h.body;
        const last = pad.bouncedAt.get(b) ?? -1e9;
        if (now - last < cfg.bounceCooldownMs) continue;
        const withinX = Math.abs(b.position.x - pad.x) <= halfW + h.radius * 0.85;
        const onBand = b.position.y + h.radius >= pad.y - halfH - 8 && b.position.y - h.radius <= pad.y + halfH + 6;
        if (!withinX || !onBand || b.velocity.y < -2.5 || h.speed <= BOULDERS.restSpeed) continue;
        pad.bouncedAt.set(b, now);
        pad.lastBounceAt = now;
        const paid = pad.synergyPaidIds?.has(h.id) ?? false;
        if (h.godMade) {
          Matter.Body.setVelocity(b, { x: SYNERGY.superBoingVx, y: -SYNERGY.superBoingVy });
          ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'boulder', electrified });
          if (!paid) {
            (pad.synergyPaidIds ??= new Set()).add(h.id);
            awardSynergy(ctx, 'superBoing', pad.x, pad.y, SYNERGY.superBoingRefund, 'Super Boing', SYNERGY.synergyZealBonus, pad.actor, h.actor);
          }
        } else {
          const dir = b.velocity.x >= 0.5 ? 1 : -1;
          Matter.Body.setVelocity(b, { x: dir * SYNERGY.skyPuntVx, y: -SYNERGY.skyPuntVy });
          ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'boulder', electrified });
          if (!paid) {
            (pad.synergyPaidIds ??= new Set()).add(h.id);
            awardSynergy(ctx, 'skyPunt', pad.x, pad.y, SYNERGY.skyPuntRefund, 'Sky Punt', SYNERGY.synergyZealBonus, pad.actor);
          }
        }
      } else if (isSnowball(h)) {
        const b = h.body;
        if (ctx.powers.isBodyChronoFrozen(b)) continue;
        const last = pad.bouncedAt.get(b) ?? -1e9;
        if (now - last < cfg.bounceCooldownMs) continue;
        const withinX = Math.abs(b.position.x - pad.x) <= halfW + h.radius * 0.85;
        const onBand = b.position.y + h.radius >= pad.y - halfH - 8 && b.position.y - h.radius <= pad.y + halfH + 6;
        if (!withinX || !onBand || b.velocity.y < -2.5 || h.speed <= SNOWBALL.restSpeed) continue;
        pad.bouncedAt.set(b, now);
        pad.lastBounceAt = now;
        if (h.capturedGary) {
          h.popGaryFree(now, { x: 3.6, y: -6.2 }, false);
        } else {
          const dir = b.velocity.x >= 0.5 ? 1 : -1;
          Matter.Body.setVelocity(b, { x: dir * SYNERGY.skyPuntVx, y: -SYNERGY.skyPuntVy });
        }
        ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'snowball', electrified });
        if (!(pad.synergyPaidIds?.has(h.id) ?? false)) {
          (pad.synergyPaidIds ??= new Set()).add(h.id);
          awardSynergy(ctx, 'skyPunt', pad.x, pad.y, SYNERGY.skyPuntRefund, 'Sky Punt', SYNERGY.synergyZealBonus, pad.actor);
        }
      } else if (electrified && (isBear(h) || isGoat(h))) {
        if (pad.zappedIds?.has(h.id)) continue;
        const dist = Math.hypot(h.x - pad.x, h.body.position.y - pad.y);
        if (dist > SYNERGY.staticCushionZapRadius) continue;
        if (isBear(h) && !h.scared(now)) {
          (pad.zappedIds ??= new Set()).add(h.id);
          h.scare(now, pad.x);
          awardSynergy(ctx, 'staticCushion', h.x, h.body.position.y, SYNERGY.staticCushionRefund, 'Static Cushion', SYNERGY.synergyZealBonus, pad.actor);
        } else if (isGoat(h) && !h.dazed(now)) {
          (pad.zappedIds ??= new Set()).add(h.id);
          h.daze(now, 'The electrified Nimbus zaps the goat dizzy!');
          awardSynergy(ctx, 'staticCushion', h.x, h.body.position.y, SYNERGY.staticCushionRefund, 'Static Cushion', SYNERGY.synergyZealBonus, pad.actor);
        }
      }
    }

    // 3) Creatures landing directly on a Nimbus get a springy bounce.
    for (const h of ctx.hazards) {
      if (h.removed || !(isBear(h) || isGoat(h))) continue;
      const b = h.body;
      const last = pad.bouncedAt.get(b) ?? -1e9;
      if (now - last < cfg.bounceCooldownMs * 2) continue;
      const withinX = Math.abs(b.position.x - pad.x) <= halfW + 24;
      const onBand = b.bounds.max.y >= pad.y - halfH - 4 && b.bounds.min.y <= pad.y + halfH;
      if (withinX && onBand && b.velocity.y > 1.5) {
        pad.bouncedAt.set(b, now);
        pad.lastBounceAt = now;
        const bounceScale = ctx.modifiers.clumsyGod ? CHALLENGE.clumsyNimbusFactor : 1;
        Matter.Body.setVelocity(b, { x: b.velocity.x, y: -cfg.upVel * 0.8 * bounceScale });
        ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'creature', electrified });
      }
    }
  }
}

type TetherableHazard = RollingBoulder | GrowingSnowball | LavaBomb | Bear | Goat;

function isTetherableHazard(h: Hazard): h is TetherableHazard {
  return isBoulder(h) || isSnowball(h) || isLavaBomb(h) || isBear(h) || isGoat(h);
}

/** Pure spring-pendulum physics for Halo Tether (zero Matter.Constraint snagging) + Trapeze, Meteor Catch & Wrecking Ball. */
export function stepTetherInteractions(ctx: SynergyContext, now: number): void {
  const cfg = POWERS.tether;
  const refMass = ctx.gary.body.mass;

  // Clear LavaBomb.tethered if its anchor was dissolved externally (e.g. replaced by a second Halo Tether).
  for (const h of ctx.hazards) {
    if (h.removed || !isLavaBomb(h) || !h.tethered) continue;
    const stillLatched = ctx.powers.tethers.some(
      (a) => a.phase === 'latched' && a.targetKind === 'hazard' && a.targetHazardId === h.id,
    );
    if (!stillLatched) {
      h.tethered = false;
      h.tetherReleasedAt = now;
      if (wreckingTrack.has(h.body)) wreckingTrack.get(h.body)!.until = Math.min(wreckingTrack.get(h.body)!.until, now + 1200);
    }
  }

  for (const a of ctx.powers.tethers) {
    if (a.phase === 'armed') {
      // Priority 1: Latch onto nearest alive Gary inside latchRadius.
      let nearestGary: Gary | null = null;
      let dist = Infinity;
      for (const cand of ctx.garys) {
        if (!cand.alive) continue;
        const d = Math.hypot(cand.x - a.x, cand.y - a.y);
        if (d <= cfg.latchRadius && d < dist) {
          nearestGary = cand;
          dist = d;
        }
      }
      if (nearestGary) {
        const g = nearestGary;
        // Check Clutch Yoink BEFORE altering velocity (fast fall, chasm drop, or right above lava).
        const fallClutch =
          !g.grounded(now) &&
          !g.inWater &&
          g.body.velocity.y >= GARY.lethalImpact * SKILL.clutchFallFactor &&
          !(now - g.lastGodTouchAt < GARY.blameMs);
        const chasmClutch = ctx.hazards.some(
          (h) => isChasm(h) && g.x > h.def.x1 && g.x < h.def.x2 && g.y > h.def.topY + SKILL.clutchChasmDrop,
        );
        const lavaClutch = ctx.hazards.some(
          (h) => isLavaPit(h) && g.x > h.def.x1 && g.x < h.def.x2 && g.y > h.def.surfaceY - 36,
        );
        if (!ctx.won && (fallClutch || chasmClutch || lavaClutch)) {
          const peril = ctx.perilFor ? ctx.perilFor(g) : ctx.peril;
          if (peril.since === null) {
            peril.since = now - SHRINES.minPerilMs - 50;
          }
          peril.last = now;
          peril.helped = true;
          peril.helper = 'tether';
          peril.helperActor = a.actor;
          const paidNow = applyClutchBonus(ctx, now, a.actor, g);
          peril.clutch = !paidNow;
          if (paidNow && g.alive && now >= g.speech.until) g.say(g.line(LINES.clutch), 1400, 'thanks');
        }

        a.phase = 'latched';
        a.phaseAt = now;
        a.latchedAt = now;
        a.targetKind = 'gary';
        a.targetBody = g.body;
        a.targetHazardId = null;
        a.restLen = Math.max(48, Math.min(dist * 0.7, cfg.latchRadius * 0.64));

        // Snappy initial upward/anchorward yoink so Gary lifts off ground or danger immediately.
        const ux = dist > 1 ? (a.x - g.x) / dist : 0;
        const uy = dist > 1 ? (a.y - g.y) / dist : -1;
        const summitBoost = ctx.won ? 1.28 : 1;
        Matter.Body.setVelocity(g.body, {
          x: g.body.velocity.x + ux * cfg.yoinkUpVel * 0.95 * summitBoost + (ctx.won ? (a.x >= g.x ? 2.4 : -2.4) : 0),
          y: Math.min(g.body.velocity.y * 0.3, 0) + Math.min(-0.78, uy) * cfg.yoinkUpVel * 1.15 * summitBoost,
        });
        if (ctx.won) {
          ctx.onSummitPowerTouch(true, 'tether');
          ctx.onSummitGag?.('sunLasso', a.x, a.y);
        }

        // Being yoinked into a swing distracts Gary from whatever lethal thing he was staring at below.
        if (g.target) {
          g.ignoreHazard(g.target, now + GARY.scrambleIgnoreMs);
          g.target = null;
        }
        if (g.state === 'notice' || g.state === 'obsess') g.setState('wander', now);
        g.interruptPray(now);

        touchGaryByPower(ctx, g, 'tether', a.actor, now);
        if (g.trap && g.trap.kind !== 'snowballCore') {
          releaseGaryTrap(ctx, 'tether', now, undefined, g);
        }
        g.waterGraceUntil = Math.max(g.waterGraceUntil, now + Math.max(POND.gustGraceMs, QUICKSAND.rescueGraceMs));
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
        g.inWater = false;
        g.inQuicksand = false;
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
        g.surfingUntil = 0;
        clearFeather(ctx, g);
        g.react('tether', now);
        ctx.emit({ type: 'tetherLatch', x: a.x, y: a.y, kind: 'gary' });

        // Trapeze check: Halo Tether latch shortly after a Nimbus bounce!
        if (now - g.lastNimbusBounceAt <= cfg.trapezeWindowMs) {
          const setupActor = g.lastNimbusBounceActor;
          g.lastNimbusBounceAt = -1e9;
          awardSynergy(ctx, 'trapeze', a.x, a.y, SYNERGY.trapezeRefund, 'Trapeze', SYNERGY.synergyZealBonus, a.actor, setupActor);
        }
        g.lastTetherAt = now;
        g.lastTetherActor = a.actor;
        continue;
      }

      // Priority 2: Latch onto nearest non-removed moveable hazard within latchRadius.
      let nearest: TetherableHazard | null = null;
      let nearestDist = Infinity;
      for (const h of ctx.hazards) {
        if (h.removed || !isTetherableHazard(h) || ctx.powers.isBodyChronoFrozen(h.body)) continue;
        const d = Math.hypot(h.body.position.x - a.x, h.body.position.y - a.y);
        if (d <= cfg.latchRadius && d < nearestDist) {
          nearest = h;
          nearestDist = d;
        }
      }
      if (nearest) {
        a.phase = 'latched';
        a.phaseAt = now;
        a.latchedAt = now;
        a.targetKind = 'hazard';
        a.targetBody = nearest.body;
        a.targetHazardId = nearest.id;
        a.restLen = Math.max(48, Math.min(nearestDist * 0.85, cfg.latchRadius * 0.78));
        a.synergyPaidIds ??= new Set();

        const ux = nearestDist > 1 ? (a.x - nearest.body.position.x) / nearestDist : 0;
        const uy = nearestDist > 1 ? (a.y - nearest.body.position.y) / nearestDist : -1;
        const massFactor = Math.min(1, Math.max(0.45, Math.sqrt(refMass / Math.max(0.1, nearest.body.mass))));
        Matter.Body.setVelocity(nearest.body, {
          x: nearest.body.velocity.x + ux * cfg.yoinkUpVel * 0.5 * massFactor,
          y: nearest.body.velocity.y * 0.5 + Math.min(-0.5, uy) * cfg.yoinkUpVel * 0.8 * massFactor,
        });

        if (isLavaBomb(nearest)) {
          nearest.tethered = true;
          nearest.deflected = true;
          nearest.awardMeteorCatch();
        }
        if (isBoulder(nearest) || isSnowball(nearest) || isLavaBomb(nearest)) {
          wreckingTrack.set(nearest.body, { until: now + cfg.latchHoldMs + 1200, paid: a.synergyPaidIds, actor: a.actor });
        }
        ctx.emit({ type: 'tetherLatch', x: a.x, y: a.y, kind: 'hazard' });
      }
      continue;
    }

    if (a.phase !== 'latched') continue;

    // Validate latched target and hold duration.
    let latchedGary: Gary | undefined;
    let latchedHazard: Hazard | undefined;
    if (a.targetKind === 'gary') {
      latchedGary = ctx.garys.find((cand) => cand.body === a.targetBody);
      if (!latchedGary || !latchedGary.alive || !a.targetBody) {
        ctx.powers.dissolveTether(a, now);
        continue;
      }
    } else if (a.targetKind === 'hazard') {
      latchedHazard = ctx.hazards.find((h) => h.id === a.targetHazardId && !h.removed);
      if (!latchedHazard || !a.targetBody) {
        ctx.powers.dissolveTether(a, now);
        continue;
      }
    } else {
      ctx.powers.dissolveTether(a, now);
      continue;
    }

    if (now - a.latchedAt >= cfg.latchHoldMs) {
      if (latchedGary) {
        latchedGary.ignoreImpactUntil = Math.max(latchedGary.ignoreImpactUntil, now + cfg.releaseGraceMs);
        latchedGary.lastTetherAt = now;
      } else if (latchedHazard && isLavaBomb(latchedHazard)) {
        latchedHazard.tethered = false;
        latchedHazard.tetherReleasedAt = now;
      }
      if (a.targetBody && wreckingTrack.has(a.targetBody)) {
        wreckingTrack.get(a.targetBody)!.until = now + 1200;
      }
      ctx.powers.dissolveTether(a, now);
      continue;
    }

    const body = a.targetBody;
    const rx = body.position.x - a.x;
    const ry = body.position.y - a.y;
    const dist = Math.hypot(rx, ry);

    // Spring-pendulum velocity solver (only pulls when taut beyond restLen).
    if (dist > a.restLen && dist > 1e-4) {
      const nx = rx / dist;
      const ny = ry / dist;
      let vx = body.velocity.x;
      let vy = body.velocity.y;
      const vDotN = vx * nx + vy * ny;
      if (vDotN > 0) {
        const speed = Math.hypot(vx, vy);
        const vRadX = vDotN * nx;
        const vRadY = vDotN * ny;
        const vTanX = vx - vRadX;
        const vTanY = vy - vRadY;
        const tanMag = Math.hypot(vTanX, vTanY);
        // Preserve pendulum swing energy along the tangent when the taut rope redirects a fall into an arc.
        const targetTan = Math.min(7.2, Math.max(tanMag, speed * 0.92)) * cfg.swingTangentialKeep;
        if (tanMag > 0.2) {
          vx = (vTanX / tanMag) * targetTan + vRadX * 0.15;
          vy = (vTanY / tanMag) * targetTan + vRadY * 0.15;
        } else {
          vx = vTanX * cfg.swingTangentialKeep + vRadX * 0.15;
          vy = vTanY * cfg.swingTangentialKeep + vRadY * 0.15;
        }
      }
      const stretch = Math.min(1, (dist - a.restLen) / 80);
      const massFactor =
        a.targetKind === 'gary' ? 1 : Math.min(1, Math.max(0.45, Math.sqrt(refMass / Math.max(0.1, body.mass))));
      const pull = cfg.pullAccel * (0.45 + 0.55 * stretch) * massFactor;
      vx -= nx * pull;
      vy -= ny * pull;
      Matter.Body.setVelocity(body, { x: vx, y: vy });
    }

    if (latchedGary) {
      touchGaryByPower(ctx, latchedGary, 'tether', a.actor, now);
      latchedGary.lastTetherAt = now;
      // Auto-apex release: release cleanly uphill so the rope never yanks Gary backward.
      const vx = body.velocity.x;
      const apexRad = (cfg.apexReleaseAngleDeg * Math.PI) / 180;
      const passedApex = rx > 0 && vx > 2.2 && Math.atan2(rx, Math.max(1, ry)) >= apexRad;
      const roseAbove = rx > 0 && vx > 2.2 && body.position.y <= a.y + 10;
      if (passedApex || roseAbove) {
        latchedGary.ignoreImpactUntil = Math.max(latchedGary.ignoreImpactUntil, now + cfg.releaseGraceMs);
        ctx.powers.dissolveTether(a, now);
      }
    } else if (wreckingTrack.has(body)) {
      wreckingTrack.get(body)!.until = now + 1200;
    }
  }

  // Wrecking Ball check: swinging or recently-released tethered projectiles hitting other hazards.
  runProjectileHazardSmash(ctx, now, wreckingTrack, {
    bonusRadius: 14,
    kind: 'wreckingBall',
    label: 'Wrecking Ball',
    refund: SYNERGY.wreckingBallRefund,
    zeal: SYNERGY.synergyZealBonus,
    accepts: (proj) => proj.wreckingEligible,
  });
}

/** Register Kinetic-Banked projectiles on Chrono Bubble pop for Time Bomb tracking and reverse-threat payout. */
export function resolveChronoRelease(
  ctx: SynergyContext,
  bubble: ChronoBubble,
  released: readonly FrozenBodyState[],
  now: number,
): void {
  for (const state of released) {
    if (state.bankedHits <= 0) continue;
    const paid = new Set<number>();
    timeBombTrack.set(state.body, { until: now + 1800, paid, actor: bubble.actor });

    // Notify projectiles (e.g. LavaBomb) when cleanly reversed so they no longer hurt Gary.
    ctx.hazardFor(state.body)?.getSynergyProjectile?.()?.onChronoReversed?.(state.body.velocity.x);

    // Award Time Bomb immediately when cleanly reversing an incoming downhill threat back uphill away from any alive Gary!
    const reversedThreat =
      state.savedVx < -0.5 &&
      state.body.velocity.x >= 3.0 &&
      ctx.garys.some((gr) => gr.alive && state.body.position.x >= gr.x - 60);
    if (reversedThreat) {
      paid.add(-1);
      awardSynergy(
        ctx,
        'timeBomb',
        state.body.position.x,
        state.body.position.y,
        SYNERGY.timeBombRefund,
        'Time Bomb',
        SYNERGY.timeBombZeal,
        bubble.actor,
      );
    }
  }
}

/**
 * Pure simulation step for Power #6 (Chrono Bubble) outside Matter collision callbacks:
 * 1) Freeze overlapping dynamic projectiles (`boulder`, `snowball`, `lavaBomb`, or expansion projectiles) static.
 * 2) Gary Slipstream boost & Faith refund when dashing through an active dome (Gary is never slowed).
 * 3) Chrono Step synergy when Gary lands on / walks across a frozen projectile stepping stone.
 * 4) Time Bomb hazard-smash resolution for Kinetic-Banked projectiles released within the last 1800 ms.
 */
export function stepChronoInteractions(ctx: SynergyContext, now: number): void {
  const cfg = POWERS.chrono;

  for (const bubble of ctx.powers.chronos) {
    if (bubble.phase !== 'active') continue;

    // 1) Capture dynamic projectiles overlapping the active Chrono Bubble.
    for (const h of ctx.hazards) {
      if (h.removed) continue;
      const proj = h.getSynergyProjectile?.();
      if (!proj || !proj.chronoFreezable || ctx.powers.isBodyChronoFrozen(proj.body)) continue;
      const d = Math.hypot(proj.body.position.x - bubble.x, proj.body.position.y - bubble.y);
      if (d <= bubble.radius + proj.radius * 0.6) {
        ctx.powers.freezeBodyInChrono(bubble, proj.body, h.id);
      }
    }

    // 2) Gary Slipstream & trap release for every alive Gary.
    for (const g of ctx.garys) {
      if (!g.alive) continue;
      const distG = Math.hypot(g.x - bubble.x, g.y - bubble.y);
      if (g.trap && distG <= bubble.radius + GARY.radius) {
        releaseGaryTrap(ctx, 'chrono', now, undefined, g);
      }
      const gSlot: PlayerSlot = ctx.garys[1] === g ? 2 : 1;
      const paidFor = (bubble.slipstreamPaidFor ??= {});
      const alreadyPaid = ctx.garys.length > 1 ? Boolean(paidFor[gSlot]) : (bubble.slipstreamPaid || Boolean(paidFor[gSlot]));
      if (!alreadyPaid && distG <= bubble.radius) {
        paidFor[gSlot] = true;
        if (gSlot === 1) bubble.slipstreamPaid = true;
        if (g.facing > 0 && g.state !== 'dead') {
          g.interruptPray(now);
          Matter.Body.setVelocity(g.body, {
            x: Math.max(g.body.velocity.x, GARY.walkSpeed) + cfg.slipstreamSpeedBoost,
            y: g.body.velocity.y,
          });
        }
        touchGaryByPower(ctx, g, 'chrono', bubble.actor, now);
        g.react('chrono', now);
        awardSynergy(
          ctx,
          'slipstream',
          g.x,
          g.y,
          cfg.slipstreamFaithRefund,
          'Slipstream',
          cfg.slipstreamZeal,
          bubble.actor,
        );
      }

      // 3) Chrono Step: Gary walking/standing on a frozen projectile or frozen Sun-Dial Pendulum stepping stone.
      for (const st of bubble.frozen.values()) {
        if (st.hazardId === null || bubble.stepPaidIds.has(st.hazardId)) continue;
        const haz = ctx.hazardFor(st.body);
        const r = (haz && 'radius' in haz ? (haz as { radius: number }).radius : 18) || 18;
        const bx = st.body.position.x;
        const by = st.body.position.y;
        const withinX = Math.abs(g.x - bx) <= r + GARY.radius * 0.85;
        const feetY = g.y + GARY.radius;
        const onTop = feetY >= by - r - 8 && g.y <= by + 4 && g.body.velocity.y >= -2.0;
        if (withinX && onTop) {
          bubble.stepPaidIds.add(st.hazardId);
          g.lastGroundAt = now;
          g.lastSolidAt = now;
          awardSynergy(
            ctx,
            'chronoStep',
            g.x,
            g.y,
            SYNERGY.chronoStepRefund,
            'Chrono Step',
            SYNERGY.chronoStepZeal,
            bubble.actor,
          );
        }
      }
      for (const h of ctx.hazards) {
        if (h.removed || !isSunPendulum(h) || !h.frozen || bubble.stepPaidIds.has(h.id)) continue;
        if (Math.hypot(bubble.x - h.bobX, bubble.y - h.bobY) > bubble.radius + h.bobRadius * 0.7) continue;
        const withinX = Math.abs(g.x - h.bobX) <= h.bobRadius + GARY.radius * 0.85;
        const feetY = g.y + GARY.radius;
        const onTop = feetY >= h.bobY - h.bobRadius - 8 && g.y <= h.bobY + 6 && g.body.velocity.y >= -2.0;
        if (withinX && onTop) {
          bubble.stepPaidIds.add(h.id);
          g.lastGroundAt = now;
          g.lastSolidAt = now;
          awardSynergy(
            ctx,
            'chronoStep',
            g.x,
            g.y,
            SYNERGY.chronoStepRefund,
            'Chrono Step',
            SYNERGY.chronoStepZeal,
            bubble.actor,
          );
        }
      }
    }
  }

  // 4) Time Bomb smash checks for Kinetic-Banked projectiles launched on Chrono pop.
  runProjectileHazardSmash(ctx, now, timeBombTrack, {
    bonusRadius: 16,
    kind: 'timeBomb',
    label: 'Time Bomb',
    refund: SYNERGY.timeBombRefund,
    zeal: SYNERGY.timeBombZeal,
    accepts: (proj) => proj.chronoFreezable,
  });
}

import Matter from 'matter-js';
import {
  AUDITOR_SHIFT,
  CHALLENGE,
  FEATHER,
  GARY,
  POND,
  POWERS,
  QUICKSAND,
  SKILL,
  SPRINT,
  SYNERGY,
  WIND,
  WIPEOUT,
} from '../config';
import type { PlayerSlot } from '../coop';
import type { Gary } from '../gary';
import { LINES } from '../lines';
import type { WindState } from '../sim';
import {
  awardSynergy,
  releaseGaryTrap,
  resolveFeather,
  touchGaryByPower,
} from './core';
import type { SynergyContext } from './types';

/** Apply a directional Gust impulse and resolve Ice Surf, Feather Landing, Alley-Oop, and Tailwind tech. */
export function resolveGust(
  ctx: SynergyContext,
  now: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  s: number,
  actor: PlayerSlot = 1,
): void {
  if (ctx.modifiers.clumsyGod) s *= CHALLENGE.gustFactor;
  const radius = POWERS.gust.radius;
  const garyMass = ctx.gary.body.mass;
  const preStates = new Map<
    Matter.Body,
    { g: Gary; approachVx: number; preVy: number; wasAirborne: boolean; wasOnIce: boolean; wasSurfing: boolean; featherCatch: boolean }
  >();
  for (const g of ctx.garys) {
    const preVy = g.body.velocity.y;
    const wasAirborne = !g.grounded(now) && !g.inWater;
    preStates.set(g.body, {
      g,
      approachVx: g.body.velocity.x,
      preVy,
      wasAirborne,
      wasOnIce: g.onIce || now - g.lastIceAt < 180,
      wasSurfing: g.isSurfing(now),
      featherCatch: wasAirborne && preVy >= FEATHER.minFallSpeed && -dy >= FEATHER.minUpDot,
    });
  }
  ctx.emit({ type: 'gust', x, y, dx, dy, strength: s, actor });
  const bodies = ctx.world.composites.length === 0 ? ctx.world.bodies : Matter.Composite.allBodies(ctx.world);
  for (const body of bodies) {
    const d = Math.hypot(x - body.position.x, y - body.position.y);
    if (d > radius) continue;
    const falloff = 1 - (0.5 * d) / radius;
    if (ctx.powers.isBodyChronoFrozen(body)) {
      const bankDv = s * falloff * POWERS.chrono.bankForceScale;
      if (ctx.powers.bankChronoImpulse(body, dx * bankDv, dy * bankDv)) {
        ctx.emit({ type: 'chronoBank', x: body.position.x, y: body.position.y, dx, dy, power: 'gust' });
      }
      continue;
    }
    if (body.isStatic) continue;
    // Heavy things move less (some hazards, like boulders, take extra push: see Hazard.gustPush).
    const hazard = ctx.hazardFor(body);
    const massFactor = Math.min(1, Math.sqrt(garyMass / body.mass) * (hazard?.gustPush ?? 1));
    const dv = s * falloff * massFactor;
    const v = body.velocity;
    const gState = preStates.get(body);
    // Taper only Gary's travel impulse. The same gust may still need to stop a projectile.
    let thrust = 1;
    if (gState && gState.g.trialPhysics && !ctx.won && dx >= SPRINT.tailwindMinDx &&
        !gState.g.trap && !gState.featherCatch && gState.preVy < FEATHER.minFallSpeed &&
        now - gState.g.lastNimbusBounceAt > POWERS.nimbus.alleyOopWindowMs &&
        !ctx.hazards.some(h => !h.removed && h.threatens?.(gState.g))) {
      const span = Math.max(Number.EPSILON, WIPEOUT.taperEnd - WIPEOUT.taperStart);
      const fraction = Math.max(0, Math.min(1, (gState.approachVx - WIPEOUT.taperStart) / span));
      thrust -= fraction * (1 - WIPEOUT.minThrust);
    }
    Matter.Body.setVelocity(body, { x: v.x + dx * dv * thrust, y: v.y + dy * dv });
    if (gState) {
      const { g, approachVx, wasOnIce, wasSurfing, featherCatch } = gState;
      const wasCleanTrapKind =
        g.trap !== null &&
        (g.trap.kind === 'pendulumCling' || g.trap.kind === 'snowballRide' || g.trap.kind === 'chomperTug');
      const releasedTrap = g.trap
        ? releaseGaryTrap(ctx, 'gust', now, { x: dx * s * falloff, y: dy * s * falloff }, g)
        : false;
      const cleanTrapRelease = Boolean(releasedTrap && wasCleanTrapKind);
      if (ctx.won) ctx.onSummitPowerTouch(false, 'gust');
      const prayInterruptLift = g.state === 'pray' && -dy >= 0.4 && dv >= 2.5;
      if (dx >= SPRINT.tailwindMinDx || prayInterruptLift) g.interruptPray(now);
      if (dx >= SPRINT.tailwindMinDx) g.lastForwardGustAt = now;
      const counterBrake = wasOnIce && dx < -0.3 && wasSurfing;
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + POWERS.gust.impactGraceMs);
      g.waterGraceUntil = now + Math.max(POND.gustGraceMs, QUICKSAND.rescueGraceMs);
      if (dv >= 1.8) g.gustYieldUntil = Math.max(g.gustYieldUntil, now + GARY.gustYieldMs);
      touchGaryByPower(ctx, g, 'gust', actor, now);
      g.lastGroundAt = -1e9;
      g.lastIceAt = -1e9;
      g.onIce = false;
      const surfStart =
        wasOnIce &&
        dx >= SKILL.surfMinDx &&
        Math.abs(dy) <= SKILL.surfMaxAbsDy &&
        dv >= SKILL.surfMinDv &&
        g.state !== 'dazed' &&
        g.state !== 'dead';
      if (surfStart) {
        const surfCap = g.trialPhysics ? Math.max(approachVx, SKILL.surfMaxSpeed) : SKILL.surfMaxSpeed;
        if (g.body.velocity.x > surfCap) {
          Matter.Body.setVelocity(g.body, { x: surfCap, y: g.body.velocity.y });
        }
        if (Math.abs(dy) <= 0.35) {
          g.lastIceAt = now;
          g.onIce = true;
          g.lastGroundAt = now;
        }
        g.surfingUntil = now + SKILL.surfDurationMs;
        g.surfBrakeGraceUntil = now + SKILL.surfDurationMs + 350;
        if (now - ctx.synergyCooldowns.lastSurfCalloutAt >= SKILL.surfCalloutCooldownMs) {
          ctx.synergyCooldowns.lastSurfCalloutAt = now;
          g.say(g.line(LINES.surf), 1400, 'babble');
          ctx.emit({ type: 'iceSurf', x: g.x, y: g.y });
        }
      }
      if (counterBrake) {
        g.surfingUntil = 0;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
        ctx.emit({ type: 'surfBrake', x: g.x, y: g.y });
      }
      if (featherCatch) {
        g.featherReadyUntil = now + FEATHER.graceMs;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + FEATHER.graceMs);
      }
      const latchedTether = ctx.powers.tethers.find(
        (a) => a.phase === 'latched' && a.targetKind === 'gary' && a.targetBody === g.body,
      );
      const slingshot = Boolean(latchedTether && dx >= SPRINT.tailwindMinDx && g.alive && g.state !== 'dead');
      if (slingshot && latchedTether) {
        ctx.powers.dissolveTether(latchedTether, now);
        g.lastTetherAt = now;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + POWERS.tether.releaseGraceMs);
        Matter.Body.setVelocity(g.body, {
          x: Math.min(10.5, g.body.velocity.x + POWERS.tether.slingshotSurgeX),
          y: Math.min(g.body.velocity.y, -POWERS.tether.slingshotUpVel),
        });
        if (g.state === 'dazed') g.setState('wander', now);
        awardSynergy(ctx, 'slingshot', g.x, g.y, SYNERGY.slingshotRefund, 'Slingshot', SYNERGY.synergyZealBonus, actor, latchedTether.actor);
        if (ctx.capabilities.zealEnabled) ctx.boostZeal(POWERS.tether.slingshotZealBonus);
        ctx.emit({ type: 'tetherSlingshot', x: g.x, y: g.y });
      }
      const alleyOop =
        !slingshot &&
        now - g.lastNimbusBounceAt <= POWERS.nimbus.alleyOopWindowMs &&
        dx >= SPRINT.tailwindMinDx &&
        g.alive &&
        g.state !== 'dead';
      if (alleyOop) {
        g.lastNimbusBounceAt = -1e9;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + POWERS.nimbus.bounceGraceMs);
        Matter.Body.setVelocity(g.body, {
          x: g.body.velocity.x + POWERS.nimbus.alleyOopSurgeX,
          y: Math.min(g.body.velocity.y, -1.5),
        });
        if (ctx.capabilities.zealEnabled) ctx.boostZeal(POWERS.nimbus.alleyOopZealBonus);
        ctx.emit({ type: 'alleyOop', x: g.x, y: g.y });
      }
      const forwardPush = dx >= SPRINT.tailwindMinDx;
      const tailwind = ctx.capabilities.zealEnabled && forwardPush;
      const dazeThreshold = surfStart
        ? SKILL.surfDazeSpeed
        : forwardPush || prayInterruptLift
          ? SPRINT.tailwindDazeSpeed
          : GARY.gustDazeSpeed;
      let dazedByGust = false;
      if (!featherCatch && !alleyOop && !slingshot && !cleanTrapRelease && dv > dazeThreshold) {
        dazedByGust = true;
        g.daze(now, dv > GARY.gustScrambleSpeed);
      } else if (!(g.trialPhysics && forwardPush) && !dazedByGust && dv > GARY.gustScrambleSpeed && (g.state === 'notice' || g.state === 'obsess') && g.target) {
        g.loseInterest(now, g.line(LINES.scrambled), GARY.scrambleIgnoreMs, 'scrambled');
      }
      if (tailwind && !alleyOop && !slingshot && !dazedByGust && g.state !== 'dazed') {
        if (now - ctx.synergyCooldowns.lastTailwindZealAt >= POWERS.gust.cooldownMs) {
          ctx.synergyCooldowns.lastTailwindZealAt = now;
          ctx.boostZeal(SPRINT.tailwindZealBonus);
          ctx.emit({ type: 'tailwind', x: g.x, y: g.y });
        }
      }
      if (g.featherReadyUntil > now && g.body.velocity.y < FEATHER.minFallSpeed * 0.5) resolveFeather(ctx, now, g);
      g.react('gust', now);
    }
    hazard?.gusted?.(now, s * falloff, dx, dy);
  }
  for (const h of ctx.hazards) {
    h.gustAt?.(now, x, y, dx, dy, s);
  }
}

/**
 * Apply an Auditor Crosswind gust in The Auditor's Shift:
 * nudges Gary and nearby dynamic hazards with the capped strength and emits a tagged crimson gust
 * without granting Guardian perks (no Feather Landing, Zeal, Alley-Oop, or Guardian friendly-fire blame).
 */
export function resolveAuditorCrosswind(
  ctx: SynergyContext,
  now: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  s: number,
  actor: PlayerSlot,
): void {
  const radius = POWERS.gust.radius;
  const g = ctx.gary;
  const garyMass = g.body.mass;
  ctx.emit({ type: 'gust', x, y, dx, dy, strength: s, actor, auditor: true });
  const bodies = ctx.world.composites.length === 0 ? ctx.world.bodies : Matter.Composite.allBodies(ctx.world);
  for (const body of bodies) {
    const d = Math.hypot(x - body.position.x, y - body.position.y);
    if (d > radius) continue;
    if (body.isStatic) continue;
    const falloff = 1 - (0.5 * d) / radius;
    const hazard = ctx.hazardFor(body);
    const massFactor = Math.min(1, Math.sqrt(garyMass / body.mass) * (hazard?.gustPush ?? 1));
    const dv = s * falloff * massFactor;
    const v = body.velocity;
    const isGaryBody = body === g.body;
    const nextVy = isGaryBody ? v.y + dy * dv * AUDITOR_SHIFT.crosswindVerticalScale : v.y + dy * dv;
    Matter.Body.setVelocity(body, { x: v.x + dx * dv, y: nextVy });
    if (isGaryBody) {
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + POWERS.gust.impactGraceMs);
      if (dv >= 1.5) g.gustYieldUntil = Math.max(g.gustYieldUntil, now + GARY.gustYieldMs);
      if (dy < -0.25 || dv >= 2.2) {
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
      }
      if (Math.hypot(dx * dv, dy * dv * AUDITOR_SHIFT.crosswindVerticalScale) > GARY.gustDazeSpeed) {
        g.daze(now, false);
      }
    }
    hazard?.gusted?.(now, s * falloff, dx, dy);
  }
  for (const h of ctx.hazards) {
    if (h.kind === 'lureSign') continue;
    h.gustAt?.(now, x, y, dx, dy, s, { auditor: true });
  }
}

/** Deterministic periodic alpine crosswinds with Earth-pillar windbreak shelter. */
export function stepCrosswind(ctx: SynergyContext, now: number): void {
  const zones = ctx.level.windZones;
  if (!zones || zones.length === 0 || ctx.won) {
    ctx.wind.phase = 'calm';
    ctx.wind.dir = -1;
    ctx.wind.strength = 0;
    ctx.wind.sheltered = false;
    for (const g of ctx.garys) g.windStrideFactor = 1;
    return;
  }

  let primaryZone: (typeof zones)[number] | undefined;
  let primaryGary: Gary | undefined;
  for (const g of ctx.garys) {
    if (!g.alive || g.inRespawnProtection(now)) {
      g.windStrideFactor = 1;
      continue;
    }
    const z = zones.find((cand) => g.x >= cand.x1 && g.x <= cand.x2);
    if (z && !primaryZone) {
      primaryZone = z;
      primaryGary = g;
    }
  }
  if (!primaryZone || !primaryGary) {
    ctx.wind.phase = 'calm';
    ctx.wind.dir = -1;
    ctx.wind.strength = 0;
    ctx.wind.sheltered = false;
    for (const g of ctx.garys) g.windStrideFactor = 1;
    return;
  }

  const calm = Math.max(0, WIND.calmMs);
  const tele = Math.max(0, WIND.telegraphMs);
  const blow = Math.max(1, WIND.blowMs);
  const period = calm + tele + blow;
  const t = period > 0 ? now % period : 0;

  let phase: WindState['phase'];
  let strength: number;
  if (t < calm) {
    phase = 'calm';
    strength = 0;
  } else if (t < calm + tele) {
    phase = 'telegraph';
    strength = tele > 0 ? 0.35 * ((t - calm) / tele) : 0.35;
  } else {
    phase = 'blow';
    const u = Math.min(1, Math.max(0, (t - calm - tele) / blow));
    // Smooth bell from 0.35 -> 1 -> 0 across the gust duration.
    const peak = 0.35;
    strength =
      u < peak
        ? 0.35 + 0.65 * Math.sin((u / peak) * (Math.PI / 2))
        : Math.cos(((u - peak) / (1 - peak)) * (Math.PI / 2));
  }

  const dir: -1 | 1 = primaryZone.dir ?? -1;
  const prevPhase = ctx.wind.phase;
  const isSheltered = (g: Gary, zDir: -1 | 1) =>
    ctx.powers.pillars.some(
      (p) =>
        p.phase !== 'windup' &&
        p.h > 0 &&
        (p.x - g.x) * zDir < 0 &&
        Math.abs(p.x - g.x) <= WIND.windbreakRange &&
        p.baseY - p.h < g.y,
    );

  ctx.wind.phase = phase;
  ctx.wind.dir = dir;
  ctx.wind.strength = strength;
  ctx.wind.sheltered = isSheltered(primaryGary, dir);

  if (phase === 'blow' && prevPhase !== 'blow') {
    ctx.emit({ type: 'windGust', dir });
  }

  if (strength > 0) {
    const activeZones = new Set<(typeof zones)[number]>();
    for (const g of ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) {
        g.windStrideFactor = 1;
        continue;
      }
      const z = zones.find((cand) => g.x >= cand.x1 && g.x <= cand.x2);
      if (!z) {
        g.windStrideFactor = 1;
        continue;
      }
      activeZones.add(z);
      const zDir: -1 | 1 = z.dir ?? -1;
      const gSheltered = isSheltered(g, zDir);
      if (!gSheltered && !g.onIce) {
        g.windStrideFactor =
          zDir < 0 ? Math.max(0.4, 1 - WIND.dryGroundDrag * strength) : 1 + WIND.dryGroundDrag * 0.85 * strength;
      } else {
        g.windStrideFactor = 1;
      }
      if (!gSheltered && WIND.garyForce > 0) {
        const airBoost = !g.grounded(now) && !g.inWater ? 1.45 : 1;
        Matter.Body.applyForce(g.body, g.body.position, { x: zDir * WIND.garyForce * strength * airBoost, y: 0 });
      }
    }
    for (const zone of activeZones) {
      const zDir: -1 | 1 = zone.dir ?? -1;
      for (const h of ctx.hazards) {
        if (!h.removed) h.onCrosswind?.(zone, zDir, strength);
      }
    }
  } else {
    for (const g of ctx.garys) g.windStrideFactor = 1;
  }
}

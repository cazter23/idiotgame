import Matter from 'matter-js';
import {
  CHALLENGE,
  COOP,
  FEATHER,
  GARY,
  POWERS,
  SKILL,
  SYNERGY,
} from '../config';
import type { CoopConfig, PlayerSlot } from '../coop';
import type { Gary } from '../gary';
import type { Bear } from '../hazards/bear';
import type { Beehive } from '../hazards/beehive';
import type { RollingBoulder } from '../hazards/boulder';
import type { Chasm } from '../hazards/chasm';
import type { Goat } from '../hazards/goat';
import type { Ctx, Hazard, SynergyProjectile, TrapReleaseReason } from '../hazards/hazard';
import type { LavaBomb } from '../hazards/lava-bomb';
import type { LavaPit } from '../hazards/lava-pit';
import type { GrowingSnowball } from '../hazards/snowball';
import type { SunPendulum } from '../hazards/sun-pendulum';
import type { PondDef } from '../level';
import { LINES } from '../lines';
import type { PowerKind } from '../powers';
import type { SynergyContext, SynergyKind } from './types';

export const isBoulder = (h: Hazard): h is RollingBoulder => h.kind === 'boulder';
export const isSnowball = (h: Hazard): h is GrowingSnowball => h.kind === 'snowball';
export const isBear = (h: Hazard): h is Bear => h.kind === 'bear';
export const isGoat = (h: Hazard): h is Goat => h.kind === 'goat';
export const isChasm = (h: Hazard): h is Chasm => h.kind === 'chasm';
export const isBeehive = (h: Hazard): h is Beehive => h.kind === 'beehive';
export const isLavaPit = (h: Hazard): h is LavaPit => h.kind === 'lava';
export const isLavaBomb = (h: Hazard): h is LavaBomb =>
  h.kind === 'lavaBomb' && !(h as { isVent?: boolean }).isVent && (h as LavaBomb).phase === 'airborne';
export const isSunPendulum = (h: Hazard): h is SunPendulum => h.kind === 'sunPendulum';

/** Recently tethered projectiles eligible to trigger Wrecking Ball during swing or within 1200 ms of release. */
export const wreckingTrack = new WeakMap<Matter.Body, { until: number; paid: Set<number>; actor?: PlayerSlot }>();

/** Recently Kinetic-Banked projectiles released from a Chrono Bubble, eligible for Time Bomb hits for 1800 ms. */
export const timeBombTrack = new WeakMap<Matter.Body, { until: number; paid: Set<number>; actor?: PlayerSlot }>();

export interface ProjectileSmashRule {
  readonly bonusRadius: number;
  readonly kind: 'wreckingBall' | 'timeBomb';
  readonly label: string;
  readonly refund: number;
  readonly zeal: number;
  readonly accepts: (proj: SynergyProjectile) => boolean;
}

/**
 * Shared swept-circle projectile-vs-hazard smash resolver for Wrecking Ball and Time Bomb.
 * Consumes each projectile's `paid` set so a single target awards only once per launch.
 */
export function runProjectileHazardSmash(
  ctx: SynergyContext,
  now: number,
  trackMap: WeakMap<Matter.Body, { until: number; paid: Set<number>; actor?: PlayerSlot }>,
  rule: ProjectileSmashRule,
): void {
  for (const proj of ctx.hazards) {
    if (proj.removed) continue;
    const projectile = proj.getSynergyProjectile?.();
    if (!projectile || !rule.accepts(projectile)) continue;
    const track = trackMap.get(projectile.body);
    if (!track || now > track.until) continue;
    const px = projectile.body.position.x;
    const py = projectile.body.position.y;
    const pnx = px + projectile.body.velocity.x;
    const pny = py + projectile.body.velocity.y;
    const pr = projectile.radius;
    const closeEnough = (tx: number, ty: number, tr: number) =>
      Math.min(Math.hypot(px - tx, py - ty), Math.hypot(pnx - tx, pny - ty)) <=
      pr + tr + rule.bonusRadius;

    for (const target of ctx.hazards) {
      if (target.removed || target.id === proj.id || track.paid.has(target.id)) continue;
      const smashTarget = target.getProjectileSmashTarget?.(now, rule.kind);
      if (!smashTarget || !closeEnough(smashTarget.x, smashTarget.y, smashTarget.radius)) continue;
      smashTarget.onHit(now, px, rule.kind);
      track.paid.add(target.id);
      awardSynergy(
        ctx,
        rule.kind,
        smashTarget.x,
        smashTarget.y,
        rule.refund,
        rule.label,
        rule.zeal,
        track.actor,
        projectile.setupActor,
      );
    }
  }
}

/** Stamp a Gary's last god-power touch with its owner and note the blame/sabotage contact. */
export function touchGaryByPower(
  ctx: Pick<SynergyContext, 'notePowerContact'>,
  g: Gary,
  kind: PowerKind,
  actor: PlayerSlot | undefined,
  now: number,
): void {
  g.lastGodTouchAt = now;
  g.lastGodTouchKind = kind;
  g.lastGodTouchActor = actor ?? 1;
  ctx.notePowerContact?.(actor, now, g, kind);
}

/** Release Gary cleanly from any active hazard trap when rescued by a god power. */
export function releaseGaryTrap(
  ctx: Pick<SynergyContext, 'gary' | 'hazards'>,
  reason: TrapReleaseReason,
  now: number,
  dir?: { x: number; y: number },
  target: Gary = ctx.gary,
): boolean {
  const trap = target.trap;
  if (!trap) return false;
  const owner = ctx.hazards.find((h) => h.id === trap.hazardId);
  const res = owner?.releaseTrap?.(reason, now, dir);
  if (res === false) return false;
  if (target.trap?.hazardId === trap.hazardId) target.clearTrap();
  return true;
}

/** Reset a fast-fall catch window to zero. */
export function clearFeather(ctx: SynergyContext, g: Gary = ctx.gary): void {
  g.featherReadyUntil = 0;
}

/** Trigger the one-shot Feather Landing when an armed catch lands or is arrested in mid-air. */
export function resolveFeather(ctx: SynergyContext, now: number, g: Gary = ctx.gary): void {
  if (g.featherReadyUntil <= 0 || now > g.featherReadyUntil) return;
  clearFeather(ctx, g);
  if (ctx.won) return;
  ctx.onFeatherLanding();
  if (ctx.capabilities.zealEnabled) ctx.boostZeal(FEATHER.zealBonus);
  ctx.emit({ type: 'featherLanding', x: g.x, y: g.y });
  if (g.alive && !g.target && g.state === 'wander' && now >= g.speech.until) {
    g.say(g.line(LINES.feather), 1200, 'thanks');
  }
}

/** Expire or resolve an armed Feather Landing once Gary touches down. */
export function stepFeatherLanding(ctx: SynergyContext, now: number): void {
  for (const g of ctx.garys) {
    if (g.featherReadyUntil <= 0) continue;
    if (now > g.featherReadyUntil) {
      clearFeather(ctx, g);
      continue;
    }
    if (g.grounded(now)) resolveFeather(ctx, now, g);
  }
}

/** Award Clutch Save bonus Faith, Hyped speed, and (in Sprint) Zeal, respecting cooldown. */
export function applyClutchBonus(ctx: SynergyContext, now: number, actor?: PlayerSlot, g: Gary = ctx.gary): boolean {
  if (ctx.won) return false;
  const perActor = ctx.powers.splitFaith && ctx.synergyCooldowns.lastClutchAtByActor;
  if (perActor) {
    const slot: PlayerSlot = actor ?? 1;
    if (now - perActor[slot] < SKILL.clutchCooldownMs) return false;
    perActor[slot] = now;
  } else {
    if (now - ctx.synergyCooldowns.lastClutchAt < SKILL.clutchCooldownMs) return false;
    ctx.synergyCooldowns.lastClutchAt = now;
  }
  ctx.onClutchSave(actor, g);
  ctx.powers.refund(SKILL.clutchFaithBonus, actor);
  g.hypedUntil = now + SKILL.clutchHypedMs;
  if (ctx.capabilities.zealEnabled) ctx.boostZeal(SKILL.clutchZealBonus);
  ctx.emit({ type: 'clutchSave', x: g.x, y: g.y, refund: SKILL.clutchFaithBonus });
  return true;
}

/** Refund Faith, emit `{ type: 'synergy' }`, and post the banner message for a cross-power combo. */
export function awardSynergy(
  ctx: Pick<Ctx, 'powers' | 'emit' | 'message'> & Partial<Pick<Ctx, 'mode' | 'capabilities' | 'boostZeal'>> & { readonly won?: boolean; readonly coop?: CoopConfig },
  kind: SynergyKind,
  x: number,
  y: number,
  amount: number,
  label: string,
  zealBonus = SYNERGY.synergyZealBonus,
  actor?: PlayerSlot,
  setupActor?: PlayerSlot,
): number {
  if (ctx.won) return 0;
  const isJoint = Boolean(ctx.coop && actor !== undefined && setupActor !== undefined && actor !== setupActor);
  const refund = ctx.powers.refund(isJoint ? amount + COOP.jointSynergyBonus : amount, actor);
  const fullLabel = isJoint ? `Joint ${label}` : label;
  ctx.emit({ type: 'synergy', kind, x, y, refund, ...(isJoint ? { joint: true } : {}) });
  if ((ctx.capabilities?.zealEnabled ?? ctx.mode === 'sprint') && zealBonus > 0) ctx.boostZeal?.(zealBonus);
  ctx.message(`${fullLabel}! +${refund} Faith`);
  return refund;
}

/** Bank strong Kinetic impulse into a Chrono-frozen projectile when struck or shockwaved by a Sky Boulder. */
export function bankFrozenFromBoulder(
  ctx: Pick<Ctx, 'powers' | 'emit'>,
  body: Matter.Body,
  fromX: number,
  fromY: number,
): boolean {
  let dx = body.position.x - fromX;
  let dy = body.position.y - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 12 || Math.abs(dx) < len * 0.25) {
    // Nearly vertical Sky Boulder drop biases uphill/upward so the Time Bomb blasts forward cleanly.
    dx = 0.78;
    dy = -0.62;
  } else {
    dx /= len;
    dy = Math.min(-0.25, dy / len);
    const nlen = Math.hypot(dx, dy) || 1;
    dx /= nlen;
    dy /= nlen;
  }
  const imp = POWERS.chrono.bankBoulderImpulse;
  if (!ctx.powers.bankChronoImpulse(body, dx * imp, dy * imp)) return false;
  ctx.emit({ type: 'chronoBank', x: body.position.x, y: body.position.y, dx, dy, power: 'boulder' });
  return true;
}

/**
 * Resolve a rolling boulder or growing snowball hitting an Earth pillar:
 * a rising pillar ricochets it cleanly uphill for bonus Faith, while a held pillar smashes it and sinks.
 */
export function resolvePillarBoulderHit(
  ctx: Pick<Ctx, 'now' | 'powers' | 'emit' | 'message'>,
  own: Matter.Body,
  pillarBody: Matter.Body,
  opts: {
    allowRicochet: boolean;
    lastRicochetAt: number;
    smashSpeed: number;
    ricochetLabel: string;
    onRicochet: (now: number) => void;
    onSmash: () => void;
  },
): void {
  if (opts.allowRicochet && ctx.powers.isRisingPillar(pillarBody)) {
    if (ctx.now - opts.lastRicochetAt > 300) {
      opts.onRicochet(ctx.now);
      Matter.Body.setVelocity(own, { x: SYNERGY.ricochetVx, y: -SYNERGY.ricochetVy });
      const actor = ctx.powers.pillars.find((p) => p.body === pillarBody)?.actor;
      awardSynergy(ctx, 'ricochet', own.position.x, own.position.y, SYNERGY.ricochetRefund, opts.ricochetLabel, SYNERGY.synergyZealBonus, actor);
    }
    return;
  }
  if (Math.hypot(own.velocity.x, own.velocity.y) > opts.smashSpeed) {
    opts.onSmash();
    ctx.powers.sinkPillar(pillarBody);
  }
}

/**
 * Resolve a Sky Boulder landing in a pond: scatter nearby bee swarms, spook bears, and daze goats
 * around the pond banks for the Pond Splash Chain synergy.
 */
export function resolvePondSplashChain(
  ctx: Pick<Ctx, 'hazards' | 'powers' | 'emit' | 'message'>,
  pond: PondDef,
  rockX: number,
  now: number,
  onImpact: () => void,
  actor?: PlayerSlot,
): void {
  const midX = (pond.x1 + pond.x2) / 2;
  const chainLeft = pond.x1 - SYNERGY.splashChainRange;
  const chainRight = pond.x2 + SYNERGY.splashChainRange;
  const chainVictims: (Beehive | Bear | Goat)[] = [];
  for (const h of ctx.hazards) {
    if (h.removed) continue;
    if (isBeehive(h)) {
      if (h.state === 'swarm' && h.swarmX >= chainLeft && h.swarmX <= chainRight) chainVictims.push(h);
    } else if (isBear(h)) {
      if (!h.scared(now) && h.x >= chainLeft && h.x <= chainRight) chainVictims.push(h);
    } else if (isGoat(h)) {
      if (!h.dazed(now) && h.x >= chainLeft && h.x <= chainRight) chainVictims.push(h);
    }
  }
  onImpact();
  let affected = 0;
  for (const v of chainVictims) {
    if (isBeehive(v)) {
      v.scatterBySplash(now);
    } else if (isBear(v)) {
      v.scare(now, midX);
    } else if (isGoat(v)) {
      v.daze(now, 'The pond splash soaks the goat dizzy!');
    }
    affected++;
  }
  if (affected > 0) {
    awardSynergy(ctx, 'pondSplash', rockX, pond.surfaceY, SYNERGY.pondSplashRefund, 'Big Splash', SYNERGY.synergyZealBonus, actor);
  } else {
    ctx.message('Splash! The fish have left the pond.');
  }
}

/** Resolve Gary touching an Earth pillar (safe Ice Surf brake, electrified shock, or rising lift). */
export function resolveGaryPillarContact(
  ctx: SynergyContext,
  other: Matter.Body,
  now: number,
  started = true,
  g: Gary = ctx.gary,
): void {
  if (other.label !== 'pillar') return;
  const safePillarStop =
    g.surfBrakeGraceUntil > now &&
    Math.abs(g.prevVel.x) > 2.2 &&
    ctx.powers.pillars.some((p) => p.body === other);
  if (safePillarStop) {
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 250);
    Matter.Body.setVelocity(g.body, { x: 0, y: Math.min(0, g.body.velocity.y) });
    g.surfingUntil = 0;
    g.surfBrakeGraceUntil = 0;
    ctx.emit({ type: 'surfBrake', x: g.x, y: g.y });
  } else if (ctx.powers.isElectrifiedPillar(other, now) && ctx.powers.canShockGary(other, now)) {
    ctx.powers.markGaryShocked(other, now);
    const away = Math.sign(g.x - other.position.x) || 1;
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 400);
    g.staticShockUntil = Math.max(g.staticShockUntil, now + 450);
    Matter.Body.setVelocity(g.body, { x: away * SYNERGY.pillarShockBounceX, y: -SYNERGY.pillarShockBounceY });
    g.daze(now, false);
    if (now >= g.speech.until) g.say(g.line(LINES.startled), 1200, 'startled');
  } else if (ctx.powers.isRisingPillar(other)) {
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + POWERS.earth.liftGraceMs);
    const pillarActor = ctx.powers.pillars.find((p) => p.body === other)?.actor;
    touchGaryByPower(ctx, g, 'earth', pillarActor, now);
    g.react('earth', now);
    const liftingFromTop = g.y <= other.bounds.min.y + GARY.radius * 0.5;
    if (ctx.won && started) {
      ctx.onSummitPowerTouch(false, 'earth');
      // Champion Podium Launch: raising a pillar under Gary at the summit vaults him skyward!
      const podiumVx = g.body.velocity.x * 0.65;
      const podiumVy = Math.min(g.body.velocity.y, -13.8);
      Matter.Body.setVelocity(g.body, { x: podiumVx, y: podiumVy });
      g.lastGroundAt = -1e9;
      g.lastIceAt = -1e9;
      g.onIce = false;
      ctx.afterStep?.(() => {
        if (!g.alive) return;
        Matter.Body.setVelocity(g.body, { x: podiumVx, y: Math.min(g.body.velocity.y, podiumVy) });
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
      });
      ctx.onSummitGag?.('podiumLaunch', g.x, g.y);
    }
    // Grounded springboard vault once on initial top-lift contact (never every 60 Hz collisionActive tick).
    if (!ctx.won && started && liftingFromTop && g.alive && !safePillarStop) {
      g.interruptPray(now);
      const liftUpVel =
        POWERS.earth.liftUpVel * (ctx.modifiers.clumsyGod ? CHALLENGE.clumsyEarthFactor : 1);
      const vx = g.facing > 0 && !g.engaging
        ? Math.max(g.body.velocity.x, Math.min(SKILL.surfMaxSpeed, g.body.velocity.x + POWERS.earth.liftForwardBoost))
        : g.body.velocity.x;
      const vy = Math.min(g.body.velocity.y, -liftUpVel);
      Matter.Body.setVelocity(g.body, { x: vx, y: vy });
      g.lastGroundAt = -1e9;
      g.lastIceAt = -1e9;
      g.onIce = false;
      ctx.afterStep?.(() => {
        if (!g.alive) return;
        Matter.Body.setVelocity(g.body, { x: vx, y: Math.min(g.body.velocity.y, vy) });
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
      });
    } else if (!ctx.won && !started && liftingFromTop && g.alive && !safePillarStop) {
      // While the pillar rises faster than liftUpVel under Gary's boots, prevent its 0.9 static friction
      // and grounded applyDrive from erasing his vault's forward arc (without compounding velocity).
      const liftUpVel =
        POWERS.earth.liftUpVel * (ctx.modifiers.clumsyGod ? CHALLENGE.clumsyEarthFactor : 1);
      const keepVx = g.facing > 0 && g.prevVel.x > GARY.walkSpeed ? g.prevVel.x : null;
      const keepVy = g.prevVel.y < -3 ? -liftUpVel * 0.85 : null;
      if (keepVx !== null || keepVy !== null) {
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
        ctx.afterStep?.(() => {
          if (!g.alive) return;
          Matter.Body.setVelocity(g.body, {
            x: keepVx !== null ? Math.max(g.body.velocity.x, keepVx) : g.body.velocity.x,
            y: keepVy !== null ? Math.min(g.body.velocity.y, keepVy) : g.body.velocity.y,
          });
          g.lastGroundAt = -1e9;
          g.lastIceAt = -1e9;
          g.onIce = false;
        });
      }
    }
  }
}

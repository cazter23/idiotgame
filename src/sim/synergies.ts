import Matter from 'matter-js';
import {
  AUDITOR_SHIFT,
  BOULDERS,
  CHALLENGE,
  COOP,
  FEATHER,
  GARY,
  POND,
  POWERS,
  QUICKSAND,
  SHRINES,
  SKILL,
  SNOWBALL,
  SPRINT,
  SUN_PENDULUM,
  SYNERGY,
  WIND,
  WIPEOUT,
} from './config';
import type { Gary } from './gary';
import type { Bear } from './hazards/bear';
import type { Beehive } from './hazards/beehive';
import type { RollingBoulder } from './hazards/boulder';
import type { Chasm } from './hazards/chasm';
import type { ChomperPlant } from './hazards/chomper';
import type { FallingTree } from './hazards/falling-tree';
import type { Goat } from './hazards/goat';
import type { Ctx, Hazard, TrapReleaseReason } from './hazards/hazard';
import type { LavaBomb } from './hazards/lava-bomb';
import type { LavaPit } from './hazards/lava-pit';
import type { GrowingSnowball } from './hazards/snowball';
import type { SunPendulum } from './hazards/sun-pendulum';
import type { GameMode, LevelDef, PondDef } from './level';
import { LINES } from './lines';
import type { ChronoBubble, FrozenBodyState, GodPowers, NimbusPad, PowerKind } from './powers';
import type { CoopConfig, PlayerSlot } from './coop';
import type { Modifiers, SimEvent, SummitGagKind, WindState } from './sim';

export type SynergyKind =
  | 'bullseye'
  | 'lightningRod'
  | 'beeSabotage'
  | 'ricochet'
  | 'pondSplash'
  | 'skyPunt'
  | 'superBoing'
  | 'staticCushion'
  | 'corkPop'
  | 'slingshot'
  | 'trapeze'
  | 'wreckingBall'
  | 'meteorCatch'
  | 'jawbreaker'
  | 'timeBomb'
  | 'chronoStep'
  | 'slipstream'
  | 'dustSurf'
  | 'eclipse'
  | 'paperJam'
  | 'expressMail'
  | 'haloHop'
  | 'sunscreen';

/** Single source of truth for every cross-power & hazard synergy kind. */
export const ALL_SYNERGY_KINDS: readonly SynergyKind[] = [
  'bullseye',
  'lightningRod',
  'beeSabotage',
  'ricochet',
  'pondSplash',
  'skyPunt',
  'superBoing',
  'staticCushion',
  'corkPop',
  'slingshot',
  'trapeze',
  'wreckingBall',
  'meteorCatch',
  'jawbreaker',
  'timeBomb',
  'chronoStep',
  'slipstream',
  'dustSurf',
  'eclipse',
  'paperJam',
  'expressMail',
  'haloHop',
  'sunscreen',
];

export interface PerilState {
  since: number | null;
  last: number;
  helped: boolean;
  helper: PowerKind;
  helperActor?: PlayerSlot;
  clutch: boolean;
}

export interface SynergyCooldowns {
  lastSurfCalloutAt: number;
  lastTailwindZealAt: number;
  lastClutchAt: number;
  lastClutchAtByActor?: Record<PlayerSlot, number>;
}

/** Narrow context required by cross-power, Nimbus, gust-tech, and windbreak synergy resolvers. */
export interface SynergyContext {
  readonly world: Matter.World;
  readonly level: LevelDef;
  readonly mode: GameMode;
  readonly modifiers: Readonly<Modifiers>;
  readonly coop?: CoopConfig;
  readonly gary: Gary;
  readonly garys: readonly Gary[];
  readonly powers: GodPowers;
  readonly hazards: readonly Hazard[];
  readonly won: boolean;
  readonly wind: WindState;
  readonly peril: PerilState;
  perilFor?(g: Gary): PerilState;
  readonly synergyCooldowns: SynergyCooldowns;
  hazardFor(body: Matter.Body): Hazard | undefined;
  afterStep?(fn: () => void): void;
  emit(event: SimEvent): void;
  message(text: string, ms?: number): void;
  boostZeal(amount: number): void;
  onFeatherLanding(): void;
  onClutchSave(actor?: PlayerSlot, target?: Gary): void;
  notePowerContact?(actor: PlayerSlot | undefined, now: number, target?: Gary, kind?: PowerKind): void;
  onSummitPowerTouch(combo: boolean, power?: PowerKind): void;
  onSummitGag?(kind: SummitGagKind, x: number, y: number): void;
}

const isBoulder = (h: Hazard): h is RollingBoulder => h.kind === 'boulder';
const isSnowball = (h: Hazard): h is GrowingSnowball => h.kind === 'snowball';
const isBear = (h: Hazard): h is Bear => h.kind === 'bear';
const isGoat = (h: Hazard): h is Goat => h.kind === 'goat';
const isChasm = (h: Hazard): h is Chasm => h.kind === 'chasm';
const isFallingTree = (h: Hazard): h is FallingTree => h.kind === 'fallingTree';
const isBeehive = (h: Hazard): h is Beehive => h.kind === 'beehive';
const isChomper = (h: Hazard): h is ChomperPlant => h.kind === 'chomper';
const isLavaPit = (h: Hazard): h is LavaPit => h.kind === 'lava';
const isLavaBomb = (h: Hazard): h is LavaBomb =>
  h.kind === 'lavaBomb' && !(h as { isVent?: boolean }).isVent && (h as LavaBomb).phase === 'airborne';
const isSunPendulum = (h: Hazard): h is SunPendulum => h.kind === 'sunPendulum';

/** Recently tethered projectiles eligible to trigger Wrecking Ball during swing or within 1200 ms of release. */
const wreckingTrack = new WeakMap<Matter.Body, { until: number; paid: Set<number>; actor?: PlayerSlot }>();

/** Recently Kinetic-Banked projectiles released from a Chrono Bubble, eligible for Time Bomb hits for 1800 ms. */
const timeBombTrack = new WeakMap<Matter.Body, { until: number; paid: Set<number>; actor?: PlayerSlot }>();

/** Stamp a Gary's last god-power touch with its owner and note the blame/sabotage contact. */
function touchGaryByPower(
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
  if (ctx.mode === 'sprint') ctx.boostZeal(FEATHER.zealBonus);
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
  if (ctx.mode === 'sprint') ctx.boostZeal(SKILL.clutchZealBonus);
  ctx.emit({ type: 'clutchSave', x: g.x, y: g.y, refund: SKILL.clutchFaithBonus });
  return true;
}

/** Refund Faith, emit `{ type: 'synergy' }`, and post the banner message for a cross-power combo. */
export function awardSynergy(
  ctx: Pick<Ctx, 'powers' | 'emit' | 'message'> & Partial<Pick<Ctx, 'mode' | 'boostZeal'>> & { readonly won?: boolean; readonly coop?: CoopConfig },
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
  if (ctx.mode === 'sprint' && zealBonus > 0) ctx.boostZeal?.(zealBonus);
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
        if (ctx.mode === 'sprint') ctx.boostZeal(POWERS.tether.slingshotZealBonus);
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
        if (ctx.mode === 'sprint') ctx.boostZeal(POWERS.nimbus.alleyOopZealBonus);
        ctx.emit({ type: 'alleyOop', x: g.x, y: g.y });
      }
      const forwardPush = dx >= SPRINT.tailwindMinDx;
      const tailwind = ctx.mode === 'sprint' && forwardPush;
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
    if (isSunPendulum(h)) {
      if (!h.removed && Math.hypot(x - h.bobX, y - h.bobY) <= radius + h.bobRadius * 0.65) {
        if (h.frozen) h.bankImpulse(dx >= 0 ? 1 : -1, 'gust');
        else if (s >= SUN_PENDULUM.gustStallStrength) h.stall(now);
      }
      continue;
    }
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
    if (isSunPendulum(h)) {
      if (!h.removed && Math.hypot(x - h.bobX, y - h.bobY) <= radius + h.bobRadius * 0.65 && !h.frozen && s >= SUN_PENDULUM.gustStallStrength) {
        h.stall(now);
      }
      continue;
    }
    h.gustAt?.(now, x, y, dx, dy, s);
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
        if (h.removed || !isFallingTree(h)) continue;
        if (h.x >= zone.x1 && h.x <= zone.x2) h.windPush(zDir, strength);
      }
      if (WIND.boulderForce > 0) {
        for (const h of ctx.hazards) {
          if (h.removed || !isBoulder(h)) continue;
          const bx = h.body.position.x;
          if (bx >= zone.x1 && bx <= zone.x2) {
            Matter.Body.applyForce(h.body, h.body.position, { x: zDir * WIND.boulderForce * strength, y: 0 });
          }
        }
        for (const h of ctx.hazards) {
          if (h.removed || !isSnowball(h)) continue;
          const bx = h.body.position.x;
          if (bx >= zone.x1 && bx <= zone.x2) {
            Matter.Body.applyForce(h.body, h.body.position, { x: zDir * WIND.boulderForce * strength, y: 0 });
          }
        }
      }
    }
  } else {
    for (const g of ctx.garys) g.windStrideFactor = 1;
  }
}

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
          if (!g.dualRacer) g.target.ignoredUntil = Math.max(g.target.ignoredUntil, now + GARY.scrambleIgnoreMs);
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

  // Wrecking Ball check: swinging or recently-released tethered boulders/snowballs/lava bombs hitting other hazards.
  for (const proj of ctx.hazards) {
    if (proj.removed || !(isBoulder(proj) || isSnowball(proj) || isLavaBomb(proj))) continue;
    const track = wreckingTrack.get(proj.body);
    if (!track || now > track.until) continue;
    const px = proj.body.position.x;
    const py = proj.body.position.y;
    const pnx = px + proj.body.velocity.x;
    const pny = py + proj.body.velocity.y;
    const pr = proj.radius;
    const closeEnough = (tx: number, ty: number, tr: number) =>
      Math.min(Math.hypot(px - tx, py - ty), Math.hypot(pnx - tx, pny - ty)) <= pr + tr + 14;

    for (const target of ctx.hazards) {
      if (target.removed || target.id === proj.id || track.paid.has(target.id)) continue;
      let tx = 0;
      let ty = 0;
      let tr = 0;
      let hit = false;

      if (isBear(target) && !target.scared(now)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        tr = 36;
        if (closeEnough(tx, ty, tr)) {
          target.scare(now, px);
          hit = true;
        }
      } else if (isGoat(target) && !target.dazed(now)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        tr = 32;
        if (closeEnough(tx, ty, tr)) {
          target.daze(now, 'Wrecking Ball sends the goat spinning!');
          hit = true;
        }
      } else if (isChomper(target) && target.state !== 'clogged') {
        const m = target.mouthPos;
        tx = m.x;
        ty = m.y;
        tr = 46;
        if (closeEnough(tx, ty, tr)) {
          target.clog(now, false);
          hit = true;
        }
      } else if (isBeehive(target) && (target.state === 'hanging' || target.state === 'poking')) {
        const lp = target.lurePoint();
        tx = lp.x;
        ty = lp.y;
        tr = 36;
        if (closeEnough(tx, ty, tr)) {
          target.knockDown(now);
          hit = true;
        }
      } else if (isBoulder(target) || isSnowball(target)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        tr = target.radius + 10;
        if (closeEnough(tx, ty, tr)) {
          target.smash();
          hit = true;
        }
      } else if (isLavaBomb(target)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        tr = target.radius + 12;
        if (closeEnough(tx, ty, tr)) {
          target.destroy();
          hit = true;
        }
      }

      if (hit) {
        track.paid.add(target.id);
        const setupActor = isBoulder(proj) && proj.godMade ? proj.actor : undefined;
        awardSynergy(ctx, 'wreckingBall', tx, ty, SYNERGY.wreckingBallRefund, 'Wrecking Ball', SYNERGY.synergyZealBonus, track.actor, setupActor);
      }
    }
  }
}

type ChronoFreezableProjectile = RollingBoulder | GrowingSnowball | LavaBomb;

function isChronoFreezableProjectile(h: Hazard): h is ChronoFreezableProjectile {
  if (isBoulder(h)) return !h.godMade;
  return isSnowball(h) || isLavaBomb(h);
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

    // Reversing a dangerous incoming lava bomb makes it deflected so it never hurts Gary.
    const haz = ctx.hazardFor(state.body);
    if (haz && isLavaBomb(haz) && state.body.velocity.x > 2.0) {
      haz.deflected = true;
    }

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
 * 1) Freeze overlapping dynamic projectiles (`boulder`, `snowball`, `lavaBomb`, `cactus`, `stoneDart`) static.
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
      if (h.removed || !isChronoFreezableProjectile(h)) continue;
      if (ctx.powers.isBodyChronoFrozen(h.body)) continue;
      const d = Math.hypot(h.body.position.x - bubble.x, h.body.position.y - bubble.y);
      if (d <= bubble.radius + h.radius * 0.6) {
        ctx.powers.freezeBodyInChrono(bubble, h.body, h.id);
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
  for (const proj of ctx.hazards) {
    if (proj.removed || !isChronoFreezableProjectile(proj)) continue;
    const track = timeBombTrack.get(proj.body);
    if (!track || now > track.until) continue;
    const px = proj.body.position.x;
    const py = proj.body.position.y;
    const pnx = px + proj.body.velocity.x;
    const pny = py + proj.body.velocity.y;
    const pr = proj.radius;
    const closeEnough = (tx: number, ty: number, tr: number) =>
      Math.min(Math.hypot(px - tx, py - ty), Math.hypot(pnx - tx, pny - ty)) <= pr + tr + 16;

    for (const target of ctx.hazards) {
      if (target.removed || target.id === proj.id || track.paid.has(target.id)) continue;
      let tx = 0;
      let ty = 0;
      let hit = false;

      if (isBear(target) && !target.scared(now)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        if (closeEnough(tx, ty, 38)) {
          target.scare(now, px);
          hit = true;
        }
      } else if (isGoat(target) && !target.dazed(now)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        if (closeEnough(tx, ty, 34)) {
          target.daze(now, 'Time Bomb sends the goat spinning!');
          hit = true;
        }
      } else if (isChomper(target) && target.state !== 'clogged') {
        const m = target.mouthPos;
        tx = m.x;
        ty = m.y;
        if (closeEnough(tx, ty, 46)) {
          target.clog(now, false);
          hit = true;
        }
      } else if (isBeehive(target) && (target.state === 'hanging' || target.state === 'poking')) {
        const lp = target.lurePoint();
        tx = lp.x;
        ty = lp.y;
        if (closeEnough(tx, ty, 36)) {
          target.knockDown(now);
          hit = true;
        }
      } else if (isBoulder(target) || isSnowball(target)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        if (closeEnough(tx, ty, target.radius + 10)) {
          target.smash();
          hit = true;
        }
      } else if (isLavaBomb(target)) {
        tx = target.body.position.x;
        ty = target.body.position.y;
        if (closeEnough(tx, ty, target.radius + 12)) {
          target.destroy();
          hit = true;
        }
      }

      if (hit) {
        track.paid.add(target.id);
        awardSynergy(ctx, 'timeBomb', tx, ty, SYNERGY.timeBombRefund, 'Time Bomb', SYNERGY.timeBombZeal, track.actor);
      }
    }
  }
}

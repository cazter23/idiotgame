import Matter from 'matter-js';
import {
  BOULDERS,
  CHALLENGE,
  ENERGY,
  FEATHER,
  GARY,
  POND,
  POWERS,
  SHRINES,
  SKILL,
  SNOWBALL,
  SPRINT,
  SYNERGY,
  WIND,
} from './config';
import type { Gary } from './gary';
import type { Bear } from './hazards/bear';
import type { Beehive } from './hazards/beehive';
import type { RollingBoulder } from './hazards/boulder';
import type { Chasm } from './hazards/chasm';
import type { Goat } from './hazards/goat';
import type { Ctx, Hazard } from './hazards/hazard';
import type { GrowingSnowball } from './hazards/snowball';
import type { GameMode, LevelDef, PondDef } from './level';
import { LINES } from './lines';
import type { GodPowers, NimbusPad, PowerKind } from './powers';
import type { Modifiers, SimEvent, WindState } from './sim';

export type SynergyKind =
  | 'bullseye'
  | 'lightningRod'
  | 'beeSabotage'
  | 'ricochet'
  | 'pondSplash'
  | 'skyPunt'
  | 'superBoing'
  | 'staticCushion'
  | 'corkPop';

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
];

export interface PerilState {
  since: number | null;
  last: number;
  helped: boolean;
  helper: PowerKind;
  clutch: boolean;
}

export interface SynergyCooldowns {
  lastSurfCalloutAt: number;
  lastTailwindZealAt: number;
  lastClutchAt: number;
}

/** Narrow context required by cross-power, Nimbus, gust-tech, and windbreak synergy resolvers. */
export interface SynergyContext {
  readonly world: Matter.World;
  readonly level: LevelDef;
  readonly mode: GameMode;
  readonly modifiers: Readonly<Modifiers>;
  readonly gary: Gary;
  readonly powers: GodPowers;
  readonly hazards: readonly Hazard[];
  readonly won: boolean;
  readonly wind: WindState;
  readonly peril: PerilState;
  readonly synergyCooldowns: SynergyCooldowns;
  hazardFor(body: Matter.Body): Hazard | undefined;
  emit(event: SimEvent): void;
  message(text: string, ms?: number): void;
  boostZeal(amount: number): void;
  onFeatherLanding(): void;
  onClutchSave(): void;
}

const isBoulder = (h: Hazard): h is RollingBoulder => h.kind === 'boulder';
const isSnowball = (h: Hazard): h is GrowingSnowball => h.kind === 'snowball';
const isBear = (h: Hazard): h is Bear => h.kind === 'bear';
const isGoat = (h: Hazard): h is Goat => h.kind === 'goat';
const isChasm = (h: Hazard): h is Chasm => h.kind === 'chasm';
const isBeehive = (h: Hazard): h is Beehive => h.kind === 'beehive';

/** Reset a fast-fall catch window to zero. */
export function clearFeather(ctx: SynergyContext): void {
  ctx.gary.featherReadyUntil = 0;
}

/** Trigger the one-shot Feather Landing when an armed catch lands or is arrested in mid-air. */
export function resolveFeather(ctx: SynergyContext, now: number): void {
  const g = ctx.gary;
  if (g.featherReadyUntil <= 0 || now > g.featherReadyUntil) return;
  clearFeather(ctx);
  ctx.onFeatherLanding();
  if (ctx.mode === 'sprint') ctx.boostZeal(FEATHER.zealBonus);
  ctx.emit({ type: 'featherLanding', x: g.x, y: g.y });
  if (g.alive && !g.target && g.state === 'wander' && now >= g.speech.until) {
    g.say(g.line(LINES.feather), 1200, 'thanks');
  }
}

/** Expire or resolve an armed Feather Landing once Gary touches down. */
export function stepFeatherLanding(ctx: SynergyContext, now: number): void {
  const g = ctx.gary;
  if (g.featherReadyUntil <= 0) return;
  if (now > g.featherReadyUntil) {
    clearFeather(ctx);
    return;
  }
  if (g.grounded(now)) resolveFeather(ctx, now);
}

/** Award Clutch Save bonus Faith, Hyped speed, and (in Sprint) Zeal, respecting cooldown. */
export function applyClutchBonus(ctx: SynergyContext, now: number): boolean {
  const g = ctx.gary;
  if (now - ctx.synergyCooldowns.lastClutchAt < SKILL.clutchCooldownMs) return false;
  ctx.synergyCooldowns.lastClutchAt = now;
  ctx.onClutchSave();
  ctx.powers.energy = Math.min(ENERGY.max, ctx.powers.energy + SKILL.clutchFaithBonus);
  g.hypedUntil = now + SKILL.clutchHypedMs;
  if (ctx.mode === 'sprint') ctx.boostZeal(SKILL.clutchZealBonus);
  ctx.emit({ type: 'clutchSave', x: g.x, y: g.y, refund: SKILL.clutchFaithBonus });
  return true;
}

/** Refund Faith, emit `{ type: 'synergy' }`, and post the banner message for a cross-power combo. */
export function awardSynergy(
  ctx: Pick<Ctx, 'powers' | 'emit' | 'message'> & Partial<Pick<Ctx, 'mode' | 'boostZeal'>>,
  kind: SynergyKind,
  x: number,
  y: number,
  amount: number,
  label: string,
): number {
  const refund = ctx.powers.refund(amount);
  ctx.emit({ type: 'synergy', kind, x, y, refund });
  if (ctx.mode === 'sprint' && SYNERGY.synergyZealBonus > 0) ctx.boostZeal?.(SYNERGY.synergyZealBonus);
  ctx.message(`${label}! +${refund} Faith`);
  return refund;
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
      awardSynergy(ctx, 'ricochet', own.position.x, own.position.y, SYNERGY.ricochetRefund, opts.ricochetLabel);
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
    awardSynergy(ctx, 'pondSplash', rockX, pond.surfaceY, SYNERGY.pondSplashRefund, 'Big Splash');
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
): void {
  if (other.label !== 'pillar') return;
  const g = ctx.gary;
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
    Matter.Body.setVelocity(g.body, { x: away * SYNERGY.pillarShockBounceX, y: -SYNERGY.pillarShockBounceY });
    g.daze(now, false);
    if (now >= g.speech.until) g.say(g.line(LINES.startled), 1200, 'startled');
  } else if (ctx.powers.isRisingPillar(other)) {
    g.ignoreImpactUntil = now + POWERS.earth.liftGraceMs;
    g.lastGodTouchAt = now;
    g.lastGodTouchKind = 'earth';
    g.react('earth', now);
    // Apply the gentle forward vault nudge once on initial top-lift contact (not every 60 Hz collisionActive tick).
    const liftingFromTop = g.y <= other.bounds.min.y + GARY.radius * 0.5;
    if (started && liftingFromTop && g.alive && g.facing > 0 && !safePillarStop) {
      const boostedVx = Math.max(g.body.velocity.x, g.body.velocity.x + POWERS.earth.liftForwardBoost * 0.5);
      Matter.Body.setVelocity(g.body, {
        x: Math.min(SKILL.surfMaxSpeed, boostedVx),
        y: g.body.velocity.y,
      });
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
): void {
  if (ctx.modifiers.clumsyGod) s *= CHALLENGE.gustFactor;
  const radius = POWERS.gust.radius;
  const g = ctx.gary;
  const garyMass = g.body.mass;
  const preVy = g.body.velocity.y;
  const wasAirborne = !g.grounded(now) && !g.inWater;
  const wasOnIce = g.onIce || now - g.lastIceAt < 180;
  const wasSurfing = g.isSurfing(now);
  const featherCatch = wasAirborne && preVy >= FEATHER.minFallSpeed && -dy >= FEATHER.minUpDot;
  ctx.emit({ type: 'gust', x, y, dx, dy, strength: s });
  for (const body of Matter.Composite.allBodies(ctx.world)) {
    if (body.isStatic) continue;
    const d = Math.hypot(x - body.position.x, y - body.position.y);
    if (d > radius) continue;
    const falloff = 1 - (0.5 * d) / radius;
    // Heavy things move less (some hazards, like boulders, take extra push: see Hazard.gustPush).
    const hazard = ctx.hazardFor(body);
    const massFactor = Math.min(1, Math.sqrt(garyMass / body.mass) * (hazard?.gustPush ?? 1));
    const dv = s * falloff * massFactor;
    const v = body.velocity;
    Matter.Body.setVelocity(body, { x: v.x + dx * dv, y: v.y + dy * dv });
    if (body === g.body) {
      const counterBrake = wasOnIce && dx < -0.3 && wasSurfing;
      g.ignoreImpactUntil = now + POWERS.gust.impactGraceMs;
      g.waterGraceUntil = now + POND.gustGraceMs;
      g.lastGodTouchAt = now;
      g.lastGodTouchKind = 'gust';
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
        if (g.body.velocity.x > SKILL.surfMaxSpeed) {
          Matter.Body.setVelocity(g.body, { x: SKILL.surfMaxSpeed, y: g.body.velocity.y });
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
      const alleyOop =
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
      const tailwind = ctx.mode === 'sprint' && dx >= SPRINT.tailwindMinDx;
      const dazeThreshold = surfStart ? SKILL.surfDazeSpeed : tailwind ? SPRINT.tailwindDazeSpeed : GARY.gustDazeSpeed;
      let dazedByGust = false;
      if (!featherCatch && !alleyOop && dv > dazeThreshold) {
        dazedByGust = true;
        g.daze(now, dv > GARY.gustScrambleSpeed);
      }
      if (tailwind && !alleyOop && !dazedByGust && g.state !== 'dazed') {
        if (now - ctx.synergyCooldowns.lastTailwindZealAt >= POWERS.gust.cooldownMs) {
          ctx.synergyCooldowns.lastTailwindZealAt = now;
          ctx.boostZeal(SPRINT.tailwindZealBonus);
          ctx.emit({ type: 'tailwind', x: g.x, y: g.y });
        }
      }
      if (g.featherReadyUntil > now && g.body.velocity.y < FEATHER.minFallSpeed * 0.5) resolveFeather(ctx, now);
      g.react('gust', now);
    }
    hazard?.gusted?.(now, s * falloff, dx, dy);
  }
  for (const h of ctx.hazards) h.gustAt?.(now, x, y, dx, dy, s);
}

/** Deterministic periodic alpine crosswinds with Earth-pillar windbreak shelter. */
export function stepCrosswind(ctx: SynergyContext, now: number): void {
  const g = ctx.gary;
  const zone = ctx.level.windZones?.find((z) => g.x >= z.x1 && g.x <= z.x2);
  if (!zone || !g.alive || ctx.won || g.inRespawnProtection(now)) {
    ctx.wind.phase = 'calm';
    ctx.wind.dir = zone?.dir ?? -1;
    ctx.wind.strength = 0;
    ctx.wind.sheltered = false;
    return;
  }

  const dir: -1 | 1 = zone.dir ?? -1;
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

  const prevPhase = ctx.wind.phase;
  const sheltered = ctx.powers.pillars.some(
    (p) =>
      p.phase !== 'windup' &&
      p.h > 0 &&
      (p.x - g.x) * dir < 0 &&
      Math.abs(p.x - g.x) <= WIND.windbreakRange &&
      p.baseY - p.h < g.y,
  );

  ctx.wind.phase = phase;
  ctx.wind.dir = dir;
  ctx.wind.strength = strength;
  ctx.wind.sheltered = sheltered;

  if (phase === 'blow' && prevPhase !== 'blow') {
    ctx.emit({ type: 'windGust', dir });
  }

  if (strength > 0) {
    if (!sheltered && WIND.garyForce > 0) {
      Matter.Body.applyForce(g.body, g.body.position, { x: dir * WIND.garyForce * strength, y: 0 });
    }
    if (WIND.boulderForce > 0) {
      for (const h of ctx.hazards) {
        if (h.removed || !isBoulder(h)) continue;
        const bx = h.body.position.x;
        if (bx >= zone.x1 && bx <= zone.x2) {
          Matter.Body.applyForce(h.body, h.body.position, { x: dir * WIND.boulderForce * strength, y: 0 });
        }
      }
      for (const h of ctx.hazards) {
        if (h.removed || !isSnowball(h)) continue;
        const bx = h.body.position.x;
        if (bx >= zone.x1 && bx <= zone.x2) {
          Matter.Body.applyForce(h.body, h.body.position, { x: dir * WIND.boulderForce * strength, y: 0 });
        }
      }
    }
  }
}

function bounceGaryOnNimbus(ctx: SynergyContext, pad: NimbusPad, now: number, electrified: boolean): void {
  const g = ctx.gary;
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
  if (chasmClutch || fallClutch) {
    if (ctx.peril.since === null) {
      ctx.peril.since = now - SHRINES.minPerilMs - 50;
    }
    ctx.peril.last = now;
    ctx.peril.helped = true;
    ctx.peril.helper = 'nimbus';
    // Award Clutch Save immediately on the catch and clear peril.clutch so buildShrine never double-pays.
    const paidNow = applyClutchBonus(ctx, now);
    ctx.peril.clutch = !paidNow;
    if (paidNow && g.alive && now >= g.speech.until) g.say(g.line(LINES.clutch), 1400, 'thanks');
  }

  pad.bouncedAt.set(g.body, now);
  pad.lastBounceAt = now;
  const nextVx = wasSurfing
    ? Math.max(preVx * cfg.surfLaunchMult, cfg.forwardBias + 3.0)
    : Math.max(preVx * 0.55, 0) + cfg.forwardBias;
  Matter.Body.setVelocity(g.body, { x: nextVx, y: -cfg.upVel });

  g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + cfg.bounceGraceMs);
  g.waterGraceUntil = Math.max(g.waterGraceUntil, now + POND.gustGraceMs);
  g.lastGodTouchAt = now;
  g.lastGodTouchKind = 'nimbus';
  g.lastNimbusBounceAt = now;
  g.lastGroundAt = -1e9;
  g.lastIceAt = -1e9;
  g.onIce = false;
  g.surfingUntil = 0;
  clearFeather(ctx);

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
  const g = ctx.gary;

  for (const pad of ctx.powers.nimbuses) {
    if (pad.phase !== 'active') continue;
    const halfW = pad.width / 2;
    const halfH = pad.height / 2;
    const electrified = ctx.powers.isElectrifiedNimbus(pad, now);

    // 1) Gary landing/skimming onto the top of the cloud cushion.
    if (g.alive && !ctx.won) {
      const last = pad.bouncedAt.get(g.body) ?? -1e9;
      const withinX = Math.abs(g.x - pad.x) <= halfW + GARY.radius * 0.75;
      const feetY = g.y + GARY.radius;
      const onTopBand = feetY >= pad.y - halfH - 6 && g.y - GARY.radius <= pad.y + halfH;
      if (now - last >= cfg.bounceCooldownMs && withinX && onTopBand && g.body.velocity.y >= -1.2) {
        bounceGaryOnNimbus(ctx, pad, now, electrified);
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
            awardSynergy(ctx, 'superBoing', pad.x, pad.y, SYNERGY.superBoingRefund, 'Super Boing');
          }
        } else {
          const dir = b.velocity.x >= 0.5 ? 1 : -1;
          Matter.Body.setVelocity(b, { x: dir * SYNERGY.skyPuntVx, y: -SYNERGY.skyPuntVy });
          ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'boulder', electrified });
          if (!paid) {
            (pad.synergyPaidIds ??= new Set()).add(h.id);
            awardSynergy(ctx, 'skyPunt', pad.x, pad.y, SYNERGY.skyPuntRefund, 'Sky Punt');
          }
        }
      } else if (isSnowball(h)) {
        const b = h.body;
        const last = pad.bouncedAt.get(b) ?? -1e9;
        if (now - last < cfg.bounceCooldownMs) continue;
        const withinX = Math.abs(b.position.x - pad.x) <= halfW + h.radius * 0.85;
        const onBand = b.position.y + h.radius >= pad.y - halfH - 8 && b.position.y - h.radius <= pad.y + halfH + 6;
        if (!withinX || !onBand || b.velocity.y < -2.5 || h.speed <= SNOWBALL.restSpeed) continue;
        pad.bouncedAt.set(b, now);
        pad.lastBounceAt = now;
        const dir = b.velocity.x >= 0.5 ? 1 : -1;
        Matter.Body.setVelocity(b, { x: dir * SYNERGY.skyPuntVx, y: -SYNERGY.skyPuntVy });
        ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'snowball', electrified });
        if (!(pad.synergyPaidIds?.has(h.id) ?? false)) {
          (pad.synergyPaidIds ??= new Set()).add(h.id);
          awardSynergy(ctx, 'skyPunt', pad.x, pad.y, SYNERGY.skyPuntRefund, 'Sky Punt');
        }
      } else if (electrified && (isBear(h) || isGoat(h))) {
        if (pad.zappedIds?.has(h.id)) continue;
        const dist = Math.hypot(h.x - pad.x, h.body.position.y - pad.y);
        if (dist > SYNERGY.staticCushionZapRadius) continue;
        if (isBear(h) && !h.scared(now)) {
          (pad.zappedIds ??= new Set()).add(h.id);
          h.scare(now, pad.x);
          awardSynergy(ctx, 'staticCushion', h.x, h.body.position.y, SYNERGY.staticCushionRefund, 'Static Cushion');
        } else if (isGoat(h) && !h.dazed(now)) {
          (pad.zappedIds ??= new Set()).add(h.id);
          h.daze(now, 'The electrified Nimbus zaps the goat dizzy!');
          awardSynergy(ctx, 'staticCushion', h.x, h.body.position.y, SYNERGY.staticCushionRefund, 'Static Cushion');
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
        Matter.Body.setVelocity(b, { x: b.velocity.x, y: -cfg.upVel * 0.8 });
        ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'creature', electrified });
      }
    }
  }
}

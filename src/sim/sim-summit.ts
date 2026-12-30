import Matter from 'matter-js';
import { SUMMIT } from './config';
import type { Gary } from './gary';
import type { Hazard } from './hazards';
import type { LevelDef } from './level';
import { LINES } from './lines';
import type { GodPowers, PowerKind } from './powers';
import type { SimEvent, SunBoopStyle, SummitGagKind, SummitPerformance } from './sim-events';
import type { Terrain } from './terrain';

/** Private Sim summit state mutated by summit helpers, exposed through a narrow adapter. */
export interface SummitState {
  readonly summitAct: SummitPerformance;
  readonly goldenPinballIds: Set<number>;
  summitGroundY: number;
  summitPowerTouches: number;
  summitUsedComboPower: boolean;
  summitLastPowerKind: PowerKind | null;
  summitLastBoopAt: number;
  summitReadyForReboop: boolean;
}

/** Public Sim surface required by summit flight / climax helpers. */
export interface SummitHost {
  readonly now: number;
  readonly gary: Gary;
  readonly level: LevelDef;
  readonly powers: GodPowers;
  readonly hazards: readonly Hazard[];
  readonly terrain: Terrain;
  readonly events: SimEvent[];
  readonly won: boolean;
  readonly wonAt: number | null;
  readonly summitContactY: number;
  /** True when the active mountain owns a custom finale (its own chatter/framing replaces the generic one). */
  readonly customSummitFinale: boolean;
  summitBooped: boolean;
  summitMoonUntil: number;
  summitSpinDir: number;
  summitBoopCount: number;
  summitBoopAt: number | null;
  summitBoopStyle: SunBoopStyle | null;
  summitHaloEarned: boolean;
  summitSunBonked: boolean;
}

export function observeSummitFlight(host: SummitHost, state: SummitState, now: number): void {
  const act = state.summitAct;
  const g = host.gary;
  const rising = g.body.velocity.y < -SUMMIT.presentationTakeoffSpeed;
  const supported = g.lastGroundAt === now && !rising;
  if (rising || !g.grounded(now)) {
    act.airAt ??= now;
  } else if (supported) {
    if (act.airAt !== null) {
      if (now - act.airAt >= SUMMIT.landingMinAirMs) {
        act.landedAt = now;
        act.landedFrom = act.airAt;
        if (act.nearMissAt !== null && act.nearMissAt >= act.airAt && act.touchAt < act.airAt) {
          g.say(g.line(LINES.summitNearMiss), 1500, 'win');
        }
      }
      act.airAt = null;
    }
    // A nudge along the ground can interrupt a pose but can't label a later flight.
    act.power = null;
  }
}

/** A god power physically touched Gary during the free post-win summit sandbox. */
export function onSummitPowerTouch(
  host: SummitHost,
  state: SummitState,
  combo: boolean,
  power?: PowerKind,
): void {
  if (!host.won) return;
  state.summitPowerTouches++;
  if (combo) state.summitUsedComboPower = true;
  if (power) state.summitLastPowerKind = power;
  const act = state.summitAct;
  act.touchAt = host.now;
  // A boost during a moon-bounce or an active orbit extends that same trick.
  if (power === 'gust' && act.airAt !== null &&
      ((act.power === 'nimbus' && host.now < host.summitMoonUntil) ||
       (act.power === 'tether' && host.powers.tethers.some((a) => a.targetBody === host.gary.body && a.phase === 'latched')))) return;
  act.power = power === 'gust' || power === 'earth' || power === 'nimbus' || power === 'tether' ? power : null;
  act.powerAt = host.now;
  const vx = host.gary.body.velocity.x;
  act.direction = Math.abs(vx) > 0.4 ? Math.sign(vx) : host.gary.facing;
}

/** Trigger a power-specific summit finale gag (moon-bounce hangtime, sun lasso spin, podium launch, or golden pinball). */
export function onSummitGag(host: SummitHost, kind: SummitGagKind, x: number, y: number): void {
  if (!host.won) return;
  const g = host.gary;
  if (kind === 'moonBounce') {
    host.summitMoonUntil = host.now + 1500;
    host.summitSpinDir = g.facing >= 0 ? 1 : -1;
    if (!host.customSummitFinale && !host.summitBooped) g.say(g.line(LINES.sunMoonBounce), 1200, 'win');
  } else if (kind === 'sunLasso') {
    host.summitSpinDir = g.body.velocity.x >= 0 ? 1 : -1;
    if (!host.customSummitFinale && !host.summitBooped) g.say(g.line(LINES.sunLasso), 1200, 'win');
  } else if (kind === 'podiumLaunch') {
    if (!host.customSummitFinale && !host.summitBooped) g.say(g.line(LINES.sunPodium), 1200, 'win');
  }
  host.events.push({ type: 'summitGag', kind, x, y });
}

/**
 * Post-win summit victory lap: guardrails, moon-bounce low-G hangtime, hands-off auto-hop,
 * multi-boop sun juggle (1x -> 2x -> 3x Super-Boop), and golden-pinball boulder sun bonks.
 * All stat mutations stay frozen by other guards.
 */
export function stepSummitClimax(host: SummitHost, state: SummitState, now: number): void {
  const g = host.gary;
  if (!g.alive) return;

  // Low-gravity moon-bounce float while airborne after a summit Nimbus Cloud bounce.
  if (now < host.summitMoonUntil && !g.grounded(now)) {
    Matter.Body.setVelocity(g.body, {
      x: g.body.velocity.x,
      y: g.body.velocity.y - SUMMIT.moonBounceLift,
    });
  } else if (g.grounded(now)) {
    host.summitSpinDir = 0;
  }

  // Invisible victory guardrails keep Gary framed beside the Summit Flag and Giant Sun.
  const minX = host.level.summitX - SUMMIT.guardBackPx;
  const maxX = host.level.summitX + SUMMIT.guardForwardPx;
  if (g.x < minX) {
    Matter.Body.setPosition(g.body, { x: minX, y: g.y });
    Matter.Body.setVelocity(g.body, {
      x: Math.max(2.2, Math.abs(g.body.velocity.x) * 0.55),
      y: g.body.velocity.y,
    });
  } else if (g.x > maxX) {
    Matter.Body.setPosition(g.body, { x: maxX, y: g.y });
    Matter.Body.setVelocity(g.body, {
      x: -Math.max(1.8, Math.abs(g.body.velocity.x) * 0.5),
      y: g.body.velocity.y,
    });
  }
  const ceilingY = state.summitGroundY - SUMMIT.boopHeightPx - 90;
  if (g.y < ceilingY) {
    const vy = g.body.velocity.y;
    Matter.Body.setPosition(g.body, { x: g.x, y: ceilingY });
    Matter.Body.setVelocity(g.body, {
      x: g.body.velocity.x,
      y: Math.max(2.5, Math.abs(vy) * 0.35),
    });
  }

  const act = state.summitAct;
  // Hands-off players still get an eager solo super-hop toward the sun after a beat.
  if (
    !host.summitBooped &&
    act.autoJumpAt === null &&
    host.wonAt !== null &&
    now - host.wonAt >= SUMMIT.autoJumpMs &&
    g.grounded(now)
  ) {
    act.autoJumpAt = now;
    Matter.Body.setVelocity(g.body, { x: g.body.velocity.x * 0.4, y: -11.5 });
    host.events.push({ type: 'garyCue', kind: 'hop', x: g.x, y: g.y });
  }

  const boopY = host.summitContactY;

  // A solo hop peaks just shy on regular mountains. A custom finale's reaches its own sun.
  if (
    !host.customSummitFinale &&
    act.autoJumpAt !== null &&
    !host.summitBooped &&
    state.summitPowerTouches === 0 &&
    g.body.velocity.y < 0 &&
    g.y <= boopY + 4
  ) {
    act.nearMissAt ??= now;
    Matter.Body.setVelocity(g.body, { x: g.body.velocity.x, y: 0 });
  }

  // Re-arm sun juggle once Gary drops cleanly below the boop band.
  if (!state.summitReadyForReboop && g.y >= boopY + 26) {
    state.summitReadyForReboop = true;
  }

  // Multi-Boop Sun Juggle (1x -> 2x -> 3x Super-Boop).
  if (
    host.summitBoopCount < SUMMIT.maxBoops &&
    state.summitReadyForReboop &&
    now - state.summitLastBoopAt >= SUMMIT.boopCooldownMs &&
    g.y <= boopY
  ) {
    const nextCount = host.summitBoopCount + 1;
    const style: SunBoopStyle =
      nextCount >= SUMMIT.maxBoops
        ? 'superBoop'
        : nextCount >= 2 || state.summitUsedComboPower || state.summitPowerTouches >= 2
          ? 'cosmicDunk'
          : 'highFive';
    host.summitBooped = true;
    host.summitBoopCount = nextCount;
    host.summitBoopAt = now;
    state.summitLastBoopAt = now;
    host.summitBoopStyle = style;
    act.boopPower = act.power;
    state.summitReadyForReboop = false;
    host.summitMoonUntil = 0;
    if (style === 'cosmicDunk' || style === 'superBoop') host.summitHaloEarned = true;

    // Dissolve any latched tether on Gary so he falls freely in a triumphant arc.
    for (const a of host.powers.tethers) {
      if (a.phase !== 'dissolve' && a.targetKind === 'gary' && a.targetBody === g.body) {
        host.powers.dissolveTether(a, now);
      }
    }
    const targetX = host.level.summitX - 40;
    const pull = Math.max(-3.2, Math.min(3.2, (targetX - g.x) * 0.025));
    Matter.Body.setVelocity(g.body, { x: pull, y: style === 'superBoop' ? 2.1 : 2.6 });

    if (!host.customSummitFinale) {
      const linePool = style === 'superBoop'
        ? LINES.summitSuper
        : nextCount === 2
          ? LINES.summitDunk
          : LINES.summitContact[act.boopPower ?? 'highFive'];
      g.say(g.line(linePool), 3200, 'win');
    } else if (nextCount === 1) {
      g.say(g.line(LINES.sunBoop), 3200, 'win');
    }
    host.events.push({
      type: 'sunBoop',
      style,
      x: g.x,
      y: g.y,
      count: nextCount,
      power: state.summitLastPowerKind ?? undefined,
    });
  }

  // Bonus Sun Bonk + Golden Pinball: a rock hitting the visible sun band bounces back down as a sparkling pinball.
  const minBonkX = host.level.summitX - SUMMIT.guardBackPx - 80;
  const minBonkY = boopY - 120;
  for (const h of host.hazards) {
    if (h.removed || (h.kind !== 'boulder' && h.kind !== 'lavaBomb')) continue;
    if (h.kind === 'lavaBomb' && (h as { isVent?: boolean }).isVent) continue;
    const body = (h as { body?: Matter.Body }).body;
    if (!body) continue;
    const p = body.position;

    // Golden Pinball landing confetti fountain once a sun-bonked rock strikes the summit ground.
    if (state.goldenPinballIds.has(h.id)) {
      const groundY = host.terrain.heightAt(p.x);
      if (p.y >= groundY - 36) {
        state.goldenPinballIds.delete(h.id);
        Matter.Body.setVelocity(body, { x: body.velocity.x * 0.6, y: -5.2 });
        host.events.push({ type: 'summitGag', kind: 'goldenPinball', x: p.x, y: groundY - 12 });
      }
      continue;
    }

    if (!host.summitSunBonked && p.x >= minBonkX && p.y <= boopY && p.y >= minBonkY) {
      host.summitSunBonked = true;
      act.bonkAt = now;
      act.bonkX = p.x;
      state.goldenPinballIds.add(h.id);
      Matter.Body.setVelocity(body, {
        x: (p.x > host.level.summitX ? -1 : 1) * 3.4,
        y: Math.max(4.5, Math.abs(body.velocity.y) * 0.55),
      });
      Matter.Body.setAngularVelocity(body, 0.32);
      host.events.push({ type: 'sunBoop', style: 'sunBonk', x: p.x, y: p.y, count: 0, power: 'boulder' });
      if (!host.customSummitFinale && !host.summitBooped && act.autoJumpAt === null &&
          act.airAt === null && host.wonAt !== null && act.touchAt < host.wonAt) {
        g.say(g.line(LINES.summitRock), 1000, 'win');
      }
    }
  }
}

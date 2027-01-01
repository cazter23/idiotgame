import Matter from 'matter-js';
import { GARY, GEYSER, POWERS, SYNERGY, TICK_MS, WIPEOUT } from '../config';
import type { GeyserDef, Pt } from '../level';
import type { Gary } from '../gary';
import { LINES } from '../lines';
import { RollingBoulder } from './boulder';
import { GrowingSnowball } from './snowball';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ObsessSteering, type TrapReleaseReason } from './hazard';

export type GeyserPhase = 'idle' | 'rumble' | 'erupt';

/**
 * A Hot-Spring Geyser embedded in the glacier ("WARM BUBBLES!!").
 * Runs on a strictly deterministic cycle keyed off `sim.now` (zero randomness):
 *   idle -> rumble (telegraphMs >= 1500 ms) -> erupt (tall vertical jet launching bodies skyward).
 *
 * Counters & Sprint tech:
 * - Raise Earth: planting a pillar directly over the vent caps it cleanly while the pillar stands.
 * - Sky Boulder: dropping a boulder onto the vent plugs it briefly, then triggers Cork Pop (+Faith),
 *   blasting the sky boulder in a high uphill arc to scatter bears/goats/snowballs!
 * - Gust: pull Gary past before eruption, or ride the jet + forward Tailwind Gust + Feather Landing!
 * - Nimbus Cloud: catch Gary's landing safely or chain into a double-height Geyser -> Nimbus skip!
 */
/** Shared eruption jet height envelope (0..1) used by both sim and GeyserView. */
export function geyserEruptEnvelope(p: number): number {
  if (p < 0.14) return 0.45 + 0.55 * Math.max(0, p / 0.14);
  if (p > 0.82) return Math.max(0, (1 - p) / 0.18);
  return 1;
}

export class HotSpringGeyser implements Hazard {
  readonly kind = 'geyser';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  onTrigger(now: number): void {
    this.externalCapUntil = now < this.externalCapUntil ? 0 : now + 60_000;
  }
  readonly lureText: string;
  readonly noticeStyle = 'crouch' as const;
  get lureRadius() {
    return GEYSER.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  phase: GeyserPhase = 'idle';
  /** Progress 0..1 within the current rumble or erupt phase. */
  phaseProgress = 0;
  /** True while an Earth pillar stands over the vent suppressing the jet. */
  capped = false;
  /** External cap timestamp (ms) toggled by linked custom triggerPads. */
  externalCapUntil = 0;
  /** True while a Sky Boulder is plugging the vent just before Cork Pop. */
  plugged = false;
  /** True while Gary is balancing wildly atop the erupting steam-water plume. */
  ridingGary = false;
  private ridingTarget: Gary | null = null;
  private rideStartedAt = 0;

  private lastLaunchAt = -1e9;
  private suppressedUntil = 0;
  private pluggedBoulder: RollingBoulder | null = null;
  private pluggedAt = 0;
  private lastEruptCycle = -1;
  private approachAt?: number;
  private launched = false;
  private pausedMs = 0;
  /** Sky boulders already launched by this geyser, so a flying boulder is never re-grabbed on the next tick. */
  private poppedIds = new Set<number>();

  constructor(
    private ctx: Ctx,
    readonly def: GeyserDef,
  ) {
    this.lureText = def.lureText?.trim() || 'HAND WARMER!!';
  }

  get x() {
    return this.def.x;
  }

  get groundY() {
    return this.def.y ?? this.ctx.terrain.heightAt(this.def.x);
  }

  /** Tilt angle of the steam plume in radians (0 = straight up, positive tilts uphill right). */
  get angleRad(): number {
    return ((this.def.angleDeg ?? 0) * Math.PI) / 180;
  }

  /** Unit vector pointing along the steam plume axis (sim coords: y is down, so up is negative y). */
  get plumeDir(): Pt {
    const a = this.angleRad;
    return { x: Math.sin(a), y: -Math.cos(a) };
  }

  /** Project a world point onto the tilted steam plume: returns axial height s in [0, jetHeight] and signed perpendicular distance. */
  private plumeCoords(x: number, y: number): { s: number; perp: number } {
    const dx = x - this.def.x;
    const dy = y - this.groundY;
    const dir = this.plumeDir;
    const s = dx * dir.x + dy * dir.y;
    // Perpendicular distance from plume centerline.
    const perp = dx * -dir.y + dy * dir.x;
    return { s, perp };
  }

  lurePoint(): Pt {
    return { x: this.def.x, y: this.groundY - GARY.radius };
  }

  alluring(now: number): boolean {
    return !this.capped && now >= this.suppressedUntil;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x + 120) this.passed = true;
  }

  /** Active jet height in px for the current eruption progress. */
  activeJetHeight(): number {
    if (this.capped || this.phase !== 'erupt') return 0;
    return GEYSER.jetHeight * Math.max(0.15, geyserEruptEnvelope(this.phaseProgress));
  }

  private overVent(x: number, y: number, padX = 0): boolean {
    const { s, perp } = this.plumeCoords(x, y);
    const h = this.activeJetHeight() || GEYSER.jetHeight;
    return s >= -16 && s <= h && Math.abs(perp) <= GEYSER.coreHalfWidth + padX;
  }

  private inOuterPlume(x: number, y: number): boolean {
    const { s, perp } = this.plumeCoords(x, y);
    const h = this.activeJetHeight() || GEYSER.jetHeight;
    const outer = this.def.outerHalfWidth ?? GEYSER.outerHalfWidth;
    return s >= -10 && s <= h * 1.05 && Math.abs(perp) <= outer;
  }

  obsessSteering(g: Gary): ObsessSteering {
    if (Math.abs(g.x - this.def.x) < GEYSER.underRange) {
      return { mode: 'stop', act: 'warmHands' };
    }
    return { mode: 'default', act: 'warmHands' };
  }

  obsess(g: Gary): boolean {
    // Gary trots right over the vent to warm his hands!
    return Math.abs(g.x - this.def.x) < GEYSER.underRange;
  }

  releaseTrap(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void {
    if (!this.ridingGary) return;
    const g = this.ridingTarget ?? this.ctx.gary;
    this.ridingGary = false;
    this.ridingTarget = null;
    this.lastLaunchAt = now;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (reason === 'gust' && g.alive && dir) {
      const vx = Math.max(5.2, dir.x * 1.15);
      const vy = Math.min(-4.2, dir.y * 0.55);
      Matter.Body.setVelocity(g.body, { x: vx, y: vy });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 420);
      g.lastGodTouchAt = now;
      g.lastGodTouchKind = 'gust';
    }
    return true;
  }

  threatens(g: Gary): boolean {
    if (!g.alive || this.capped || this.ctx.now < this.suppressedUntil) return false;
    return (this.phase === 'rumble' || this.phase === 'erupt') && Math.abs(g.x - this.def.x) <= GEYSER.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (!g.alive || this.capped || this.ctx.now < this.suppressedUntil) return false;
    return (
      Math.abs(g.x - this.def.x) <= GEYSER.ventHalfWidth + 18 &&
      ((this.phase === 'rumble' && this.phaseProgress >= 0.72) || this.phase === 'erupt')
    );
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.def.x) <= GEYSER.ventHalfWidth + 18;
  }

  update(now: number) {
    if (this.ctx.powers.isPointInChrono(this.def.x, this.groundY - 24)) {
      this.pausedMs += TICK_MS;
      if (this.suppressedUntil > now) this.suppressedUntil += TICK_MS;
      if (this.pluggedBoulder) this.pluggedAt += TICK_MS;
      return;
    }
    const period = Math.max(2500, this.def.periodMs ?? GEYSER.periodMs);
    const telegraph = Math.max(1200, this.def.telegraphMs ?? GEYSER.telegraphMs);
    const erupt = Math.max(400, this.def.eruptMs ?? GEYSER.eruptMs);
    const idle = Math.max(0, period - telegraph - erupt);
    const offset = this.def.phaseOffsetMs ?? 0;

    // Check if an Earth pillar is capping the vent.
    const cap = this.ctx.powers.pillars.find(
      (p) =>
        p.phase !== 'windup' &&
        p.h > 10 &&
        Math.abs(p.x - this.def.x) <= GEYSER.ventHalfWidth + POWERS.earth.width * 0.45,
    );

    this.capped = now < this.externalCapUntil || !!cap;
    // Let steam pressure settle for one cycle after the cap sinks so stepping over
    // our own pillar cannot immediately send Gary back to the same vent.
    const trialCap = this.def.onApproach || this.ctx.garys.some((g) => g.trialPhysics);
    if (
      trialCap &&
      cap?.phase === 'hold' &&
      this.ctx.garys.some((g) => g.alive && Math.abs(g.x - cap.x) < WIPEOUT.capReleasePx)
    ) {
      this.ctx.powers.sinkPillar(cap.body);
    }
    if (trialCap && cap?.phase === 'sink') {
      this.suppressedUntil = now + period;
    }
    if (now < this.suppressedUntil) {
      this.phase = 'idle';
      this.phaseProgress = 0;
      return;
    }

    // Check if a Sky Boulder is plugging the vent for Cork Pop!
    this.checkCorkPlug(now);

    let effectiveNow = now - this.pausedMs;
    if (this.def.onApproach) {
      if (this.approachAt === undefined) {
        if (!this.ctx.garys.some((g) => g.alive && g.x >= this.def.x - WIPEOUT.approachPx)) return;
        this.approachAt = effectiveNow;
      }
      effectiveNow = effectiveNow - this.approachAt + idle;
    }
    const t = (((effectiveNow + offset) % period) + period) % period;
    const cycleIndex = Math.floor((effectiveNow + offset) / period);
    const prevPhase = this.phase;

    if (t < idle) {
      this.phase = 'idle';
      this.phaseProgress = idle > 0 ? t / idle : 0;
    } else if (t < idle + telegraph) {
      this.launched = false;
      this.phase = 'rumble';
      this.phaseProgress = (t - idle) / telegraph;
      if (prevPhase !== 'rumble' && !this.capped) {
        this.ctx.emit({ type: 'geyserRumble', x: this.def.x, y: this.groundY });
      }
    } else {
      this.phase = 'erupt';
      this.phaseProgress = (t - idle - telegraph) / erupt;
      if (prevPhase !== 'erupt' && !this.capped && cycleIndex !== this.lastEruptCycle) {
        this.lastEruptCycle = cycleIndex;
        this.ctx.emit({ type: 'geyserErupt', x: this.def.x, y: this.groundY });
      }
    }

    // If plugged by a Sky Boulder, pop it skyward on eruption (or after a 260 ms pressure build-up).
    if (this.pluggedBoulder && !this.pluggedBoulder.removed) {
      const pressureReady = now - this.pluggedAt >= 260 && (this.phase === 'erupt' || this.phase === 'rumble' || now - this.pluggedAt >= 360);
      if (pressureReady) {
        this.triggerCorkPop(now, this.pluggedBoulder);
        return;
      }
      return;
    }

    if (this.capped || this.phase !== 'erupt') {
      if (this.ridingGary) this.finishFountainRide(now);
      return;
    }

    this.blastBodies(now);
  }

  private finishFountainRide(now: number) {
    const g = this.ridingTarget ?? this.ctx.gary;
    this.ridingGary = false;
    this.ridingTarget = null;
    this.lastLaunchAt = now;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (!g.alive) return;
    g.lastGodTouchAt = -1e9;
    g.lastGodTouchKind = '';
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
    g.lastGroundAt = -1e9;
    const dir = this.plumeDir;
    const launchVx = Math.max(g.body.velocity.x, GEYSER.launchVx + dir.x * 5.2);
    Matter.Body.setVelocity(g.body, { x: launchVx, y: -5.2 });
    g.daze(now, true);
  }

  private checkCorkPlug(now: number) {
    if (this.pluggedBoulder && this.pluggedBoulder.removed) {
      this.pluggedBoulder = null;
      this.plugged = false;
    }
    if (this.capped || this.pluggedBoulder) return;
    const gy = this.groundY;
    for (const h of this.ctx.hazards) {
      if (!(h instanceof RollingBoulder) || !h.godMade || h.removed || this.poppedIds.has(h.id)) continue;
      const b = h.body;
      if (b.velocity.y < -1.5) continue;
      const dx = Math.abs(b.position.x - this.def.x);
      const dy = gy - b.bounds.max.y;
      if (dx <= GEYSER.ventHalfWidth + h.radius && dy <= 55 && dy >= -30) {
        this.pluggedBoulder = h;
        this.pluggedAt = now;
        this.plugged = true;
        Matter.Body.setPosition(b, { x: this.def.x, y: gy - h.radius });
        Matter.Body.setVelocity(b, { x: 0, y: 0 });
        return;
      }
    }
  }

  private triggerCorkPop(now: number, boulder: RollingBoulder) {
    this.pluggedBoulder = null;
    this.plugged = false;
    this.poppedIds.add(boulder.id);
    this.suppressedUntil = now + 1800;
    Matter.Body.setVelocity(boulder.body, { x: SYNERGY.corkPopVx, y: -SYNERGY.corkPopVy });
    this.ctx.emit({ type: 'geyserErupt', x: this.def.x, y: this.groundY });
    awardSynergy(this.ctx, 'corkPop', this.def.x, this.groundY - 24, SYNERGY.corkPopRefund, 'Cork Pop');
    const g = this.ctx.gary;
    if (g.target === this) g.loseInterest(now, g.line(LINES.corkPop), 2500, 'startled');
  }

  private blastBodies(now: number) {
    const dir = this.plumeDir;
    if (this.ridingGary) {
      const g = this.ridingTarget ?? this.ctx.gary;
      if (!g.alive || g.trap?.hazardId !== this.id) {
        this.ridingGary = false;
        this.ridingTarget = null;
      } else {
        const elapsed = now - this.rideStartedAt;
        const progress = Math.min(1, elapsed / Math.max(200, GEYSER.rideMs));
        g.trap.progress = progress;
        const rideDist = GEYSER.jetHeight * GEYSER.rideHeightRatio;
        const peakX = this.def.x + dir.x * rideDist;
        const peakY = this.groundY + dir.y * rideDist;
        if (elapsed < 280 && g.y > peakY + 12) {
          // Rapid fountain lift along the angled water column (preserves punchy upward velocity).
          Matter.Body.setVelocity(g.body, {
            x: GEYSER.launchVx * 0.55 + dir.x * GEYSER.launchVy * 0.62,
            y: dir.y * GEYSER.launchVy * 0.68,
          });
        } else {
          // Bob wildly atop the crest of the angled water jet until released!
          const wobble = Math.sin(elapsed * 0.022) * 14;
          const bob = Math.sin(elapsed * 0.03) * 10;
          const targetX = peakX + -dir.y * wobble;
          const targetY = peakY + dir.y * bob;
          Matter.Body.setPosition(g.body, {
            x: g.x + (targetX - g.x) * 0.24 + GEYSER.launchVx * 0.08,
            y: g.y + (targetY - g.y) * 0.35,
          });
          Matter.Body.setVelocity(g.body, { x: GEYSER.launchVx * 0.6 + dir.x * 2.4, y: -1.2 });
        }
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 160);
        g.lastGroundAt = -1e9;
        if (progress >= 1) this.finishFountainRide(now);
      }
    }
    for (const g of this.ctx.garys) {
      if (this.ridingGary && g === this.ridingTarget) continue;
      if (!g.alive || g.inRespawnProtection(now) || !this.inOuterPlume(g.x, g.y)) continue;
      const inCore = !this.def.gentle && this.overVent(g.x, g.y, GARY.radius * 0.45);
      const fastPassing = g.body.velocity.x > GARY.walkSpeed * 1.9;
      if (!this.ridingGary && inCore && !fastPassing && !this.ctx.won && g.trap === null && now - this.lastLaunchAt >= 480) {
        // Direct hit over the scalding core jet traps Gary atop the fountain column (dangerous if un-rescued).
        this.lastLaunchAt = now;
        this.ridingGary = true;
        this.ridingTarget = g;
        this.rideStartedAt = now;
        // Geyser caused this launch, so an earlier god touch must not be blamed if he splats.
        g.lastGodTouchAt = -1e9;
        g.lastGodTouchKind = '';
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
        g.lastGroundAt = -1e9;
        g.onIce = false;
        g.surfingUntil = 0;
        g.setTrap({ kind: 'geyserPlume', hazardId: this.id, startedAt: now, progress: 0 });
        const carryVx = Math.max(g.body.velocity.x, GEYSER.launchVx * 0.6 + dir.x * 4.2);
        Matter.Body.setVelocity(g.body, { x: carryVx, y: -GEYSER.launchVy * 0.72 });
        g.say(g.line(LINES.geyserRide), 1000, 'babble');
      } else {
        if (g.trialPhysics && !this.launched && !inCore && !g.trap && !this.ctx.won) {
          this.launched = true;
          Matter.Body.setVelocity(g.body, {
            x: Math.min(GARY.maxGroundSpeed, Math.max(g.body.velocity.x, WIPEOUT.steamSpeed)),
            y: Math.min(g.body.velocity.y, -WIPEOUT.steamLift),
          });
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + WIPEOUT.launchGraceMs);
          if (g.target === this) {
            g.target = null;
            g.setState('wander', now);
          }
          g.trialLaunch('steam');
        }
        // Useful lifting outer steam plume (or fast skim across): adds controllable lift while preserving horizontal speed!
        const vx = Math.min(GARY.maxGroundSpeed, Math.max(g.body.velocity.x, g.body.velocity.x + dir.x * GEYSER.outerLiftAccel * 1.25));
        const vy = this.launched && g.body.velocity.y < -GEYSER.outerMaxVy
          ? g.body.velocity.y
          : Math.max(-GEYSER.outerMaxVy, g.body.velocity.y + dir.y * GEYSER.outerLiftAccel);
        Matter.Body.setVelocity(g.body, { x: vx, y: vy });
        g.lastGroundAt = -1e9;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 240);
      }
    }

    // Launch nearby boulders & snowballs cleanly upward if they roll over an erupting vent.
    for (const h of this.ctx.hazards) {
      if (h.removed) continue;
      if (h instanceof RollingBoulder || h instanceof GrowingSnowball) {
        const b = h.body;
        if (this.overVent(b.position.x, b.position.y, h.radius * 0.5) && b.velocity.y > -4) {
          Matter.Body.setVelocity(b, { x: b.velocity.x, y: -GEYSER.launchVy * 0.72 });
        }
      }
    }
  }

  reset() {
    this.phase = 'idle';
    this.phaseProgress = 0;
    this.capped = false;
    this.externalCapUntil = 0;
    this.plugged = false;
    this.ridingGary = false;
    this.ridingTarget = null;
    this.rideStartedAt = 0;
    this.pluggedBoulder = null;
    this.lastLaunchAt = -1e9;
    this.suppressedUntil = 0;
    this.lastEruptCycle = -1;
    this.approachAt = undefined;
    this.launched = false;
    this.pausedMs = 0;
    this.poppedIds.clear();
  }
}

export const GEYSER_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.geysers ?? []).map((d) => new HotSpringGeyser(ctx, d)),
};

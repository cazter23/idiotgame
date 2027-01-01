import Matter from 'matter-js';
import { CAT, GARY, POWERS, SUN_PENDULUM, SYNERGY, TICK_MS } from '../config';
import type { Pt, SunPendulumDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ObsessSteering, type TrapReleaseReason } from './hazard';

/**
 * Giant Swinging Sun-Dial Pendulum suspended from a desert temple arch.
 * - Unfrozen: lethal swinging bronze-and-gold sun disc that flings/flattens Gary on fast contact.
 * - Inside Chrono Bubble: freezes solid mid-air into a safe stepping platform (CHRONO STEP!).
 * - Kinetic Banking: hitting a frozen pendulum with Gust or Sky Boulder banks angular whip force
 *   that blasts it wide open on Chrono release (TIME BOMB!).
 */
export class SunPendulum implements Hazard {
  readonly kind = 'sunPendulum';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly noticeStyle = 'skyward' as const;
  get lureRadius(): number {
    return Math.max(SUN_PENDULUM.lureRadius, Math.sin(this.maxAngle) * this.armLength + this.bobRadius + 150);
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly bobBody: Matter.Body;
  readonly bobRadius: number;
  readonly armLength: number;
  readonly maxAngle: number;
  readonly periodMs: number;
  readonly phaseOffsetMs: number;

  /** Current angle from straight down in radians (+ uphill/right, - downhill/left). */
  angle = 0;
  /** Angular velocity in rad/tick. */
  omega = 0;
  bobX: number;
  bobY: number;
  /** True while frozen in temporal stasis by an active Chrono Bubble. */
  frozen = false;
  /** Number of Gust/Sky Boulder Kinetic Bank hits stored while frozen. */
  bankHits = 0;
  /** Direction (+1 or -1) of banked angular whip impulse. */
  bankDir: 1 | -1 = 1;

  /** True while Gary is clinging joyfully to the rim of the swinging sun-disc! */
  clingingGary = false;
  private clingingTarget: Gary | null = null;
  /** Timestamp until which an unfrozen pendulum is harmlessly stalled by a strong Gust or Sky Boulder. */
  stalledUntil = -1e9;
  private clingStartedAt = 0;
  private clingCooldownUntil = 0;
  private lastGrabHopAt = -1e9;
  private pausedMs = 0;
  private whipAngle = 0;
  private whipOmega = 0;

  constructor(
    private ctx: Ctx,
    readonly def: SunPendulumDef,
  ) {
    this.lureText = def.lureText?.trim() || 'GIANT SWING!!';
    this.armLength = Math.max(80, def.armLength);
    this.bobRadius = Math.max(22, def.bobRadius ?? SUN_PENDULUM.bobRadius);
    this.maxAngle = Math.max(0.25, def.maxAngle ?? SUN_PENDULUM.maxAngle);
    this.periodMs = Math.max(1600, def.periodMs ?? SUN_PENDULUM.periodMs);
    this.phaseOffsetMs = def.phaseOffsetMs ?? 0;

    this.angle = this.baseAngle(0);
    this.bobX = def.pivotX + Math.sin(this.angle) * this.armLength;
    this.bobY = def.pivotY + Math.cos(this.angle) * this.armLength;

    this.bobBody = Matter.Bodies.circle(this.bobX, this.bobY, this.bobRadius, {
      isStatic: true,
      friction: 0.88,
      label: 'sunPendulum',
      collisionFilter: {
        category: CAT.default,
        mask: 0xffffffff,
        group: 0,
      },
    });
    Matter.Composite.add(ctx.world, this.bobBody);
  }

  private baseAngle(elapsedMs: number): number {
    const phase = ((elapsedMs + this.phaseOffsetMs) / this.periodMs) * Math.PI * 2;
    return Math.sin(phase) * this.maxAngle;
  }

  lurePoint(): Pt {
    return { x: this.def.pivotX, y: this.def.pivotY + this.armLength };
  }

  alluring(): boolean {
    return !this.removed && !this.frozen && this.ctx.now >= this.stalledUntil;
  }

  checkPassed(g: Gary): void {
    const maxReach = this.def.pivotX + Math.sin(this.maxAngle) * this.armLength + this.bobRadius;
    if (g.x > maxReach + 90) this.passed = true;
  }

  obsessSteering(g: Gary, now: number): ObsessSteering {
    if (this.frozen) return { mode: 'default' };
    // Eagerly hop upward trying to grab the swinging golden playground disc when it passes overhead!
    if (
      g.grounded(now) &&
      now - this.lastGrabHopAt >= 900 &&
      Math.abs(g.x - this.bobX) <= this.bobRadius + 38 &&
      g.y > this.bobY + 18 &&
      g.y - this.bobY <= 145
    ) {
      this.lastGrabHopAt = now;
      Matter.Body.setVelocity(g.body, { x: Math.sign(this.bobX - g.x) * 1.4, y: -SUN_PENDULUM.grabHopVy });
      g.lastGroundAt = -1e9;
    }
    return { mode: 'default', act: 'swingGrab' };
  }

  obsess(g: Gary): boolean {
    if (this.frozen || this.ctx.now < this.stalledUntil) return false;
    return this.clingingGary || Math.abs(g.x - this.def.pivotX) <= this.armLength * 0.75 + this.bobRadius;
  }

  releaseTrap(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void {
    if (!this.clingingGary) return;
    const g = this.clingingTarget ?? this.ctx.gary;
    this.clingingGary = false;
    this.clingingTarget = null;
    this.clingCooldownUntil = now + 900;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (!g.alive || reason === 'respawn') return true;
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 450);
    if (reason === 'chrono') {
      // Chrono-freezing mid-cling seats Gary safely on top of the frozen golden disc (Chrono Step!).
      Matter.Body.setPosition(g.body, { x: this.bobX, y: this.bobY - this.bobRadius - GARY.radius - 2 });
      Matter.Body.setVelocity(g.body, { x: 1.5, y: 0 });
      g.lastGroundAt = now;
      g.lastSolidAt = now;
    } else if (reason === 'gust' && dir) {
      // Deliberate release inherits exact tangential velocity at the release point without dazing Gary!
      const tangentVx = Math.cos(this.angle) * this.omega * this.armLength;
      const tangentVy = -Math.sin(this.angle) * this.omega * this.armLength;
      const launchVx = Math.max(-10, Math.min(12.5, tangentVx * 1.35 + dir.x * 0.6));
      const launchVy = Math.max(-13.5, Math.min(-4.8, tangentVy * 1.2 + dir.y * 0.45 - 2.6));
      Matter.Body.setVelocity(g.body, { x: launchVx, y: launchVy });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 560);
      g.lastGroundAt = -1e9;
      g.target = null;
      if (g.state !== 'wander') g.setState('wander', now);
      if (launchVx > 4.5) g.say(g.line(LINES.uphillBoost), 1000, 'thanks');
    }
    return true;
  }

  owns(body: Matter.Body): boolean {
    return body === this.bobBody;
  }

  gustAt(
    now: number,
    x: number,
    y: number,
    dx: number,
    _dy: number,
    strength: number,
    opts?: { auditor?: boolean },
  ): void {
    if (this.removed) return;
    if (Math.hypot(x - this.bobX, y - this.bobY) > POWERS.gust.radius + this.bobRadius * 0.65) return;
    if (this.frozen) {
      if (!opts?.auditor) this.bankImpulse(dx >= 0 ? 1 : -1, 'gust');
    } else if (strength >= SUN_PENDULUM.gustStallStrength) {
      this.stall(now);
    }
  }

  /** Bank Kinetic impulse from a Gust or Sky Boulder while the pendulum is Chrono-frozen. */
  bankImpulse(dirX: number, power: 'gust' | 'boulder'): boolean {
    if (!this.frozen || this.removed) return false;
    this.bankDir = dirX >= 0 ? 1 : -1;
    this.bankHits = Math.min(4, this.bankHits + (power === 'boulder' ? 2 : 1));
    this.ctx.emit({
      type: 'chronoBank',
      x: this.bobX,
      y: this.bobY,
      dx: this.bankDir * 0.92,
      dy: -0.38,
      power,
    });
    return true;
  }

  /** Briefly stall an unfrozen swinging pendulum (non-Chrono Gust / Sky Boulder counterplay). */
  stall(now: number): boolean {
    if (this.removed || this.frozen) return false;
    const wasStalled = now < this.stalledUntil;
    this.stalledUntil = Math.max(this.stalledUntil, now + SUN_PENDULUM.stallMs);
    this.omega = 0;
    this.whipOmega = 0;
    if (this.clingingGary) this.releaseTrap('gust', now, { x: 4, y: -3 });
    if (!wasStalled) {
      this.ctx.emit({ type: 'boulderSmash', x: this.bobX, y: this.bobY, r: this.bobRadius * 0.55 });
    }
    return true;
  }

  shockwave(point: Pt, radius: number): void {
    if (this.removed) return;
    const d = Math.hypot(point.x - this.bobX, point.y - this.bobY);
    if (d <= radius + this.bobRadius) {
      if (this.frozen) {
        const dirX = this.bobX - point.x;
        this.bankImpulse(dirX >= -10 ? 1 : -1, 'boulder');
      } else {
        this.stall(this.ctx.now);
      }
    }
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.frozen || this.ctx.now < this.stalledUntil || !g.alive) return false;
    return Math.hypot(g.x - this.bobX, g.y - this.bobY) <= this.bobRadius + SUN_PENDULUM.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.frozen || this.ctx.now < this.stalledUntil || !g.alive) return false;
    return (
      Math.abs(this.omega) >= SUN_PENDULUM.lethalOmega &&
      Math.hypot(g.x - this.bobX, g.y - this.bobY) <= this.bobRadius + GARY.radius + 54
    );
  }

  private strikeGary(g: Gary, now: number): void {
    if (!g.alive || this.ctx.won || g.inRespawnProtection(now) || this.frozen || now < this.stalledUntil || this.clingingGary) return;
    const dir = this.omega !== 0 ? Math.sign(this.omega) : Math.sign(g.x - this.bobX) || -1;
    const speed = Math.abs(this.omega);
    // Only genuinely slow turning-apex contact allows playful clinging; any active mid-swing hit reliably gongs Gary!
    const voluntaryGrab = g.trap === null && now >= this.clingCooldownUntil && speed < SUN_PENDULUM.lethalOmega;
    if (!voluntaryGrab && speed >= SUN_PENDULUM.lethalOmega) {
      Matter.Body.setVelocity(g.body, {
        x: dir * SUN_PENDULUM.hitLaunchSpeed,
        y: -7.8,
      });
      this.ctx.emit({ type: 'pendulumHit', x: this.bobX, y: this.bobY });
      this.ctx.killGary(g.line(CAUSES.sunPendulum), 'gonged', g);
    } else if (g.trap === null && now >= this.clingCooldownUntil) {
      // Slow apex or eager grab: Gary grabs right onto the rim like a giant playground swing!
      this.clingingGary = true;
      this.clingingTarget = g;
      this.clingStartedAt = now;
      g.setTrap({ kind: 'pendulumCling', hazardId: this.id, startedAt: now, progress: 0 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 260);
      g.lastGroundAt = -1e9;
      g.say(g.line(LINES.pendulumCling), 1100, 'babble');
    }
  }

  touchGary(_body: Matter.Body, started: boolean): void {
    const g = this.ctx.gary;
    const now = this.ctx.now;
    if (!g.alive) return;
    if (this.frozen) {
      // Harmless golden stepping bridge when frozen!
      if (g.y < this.bobY) {
        g.lastGroundAt = now;
        g.lastSolidAt = now;
      }
      return;
    }
    if (started || Math.abs(this.omega) >= SUN_PENDULUM.lethalOmega) {
      this.strikeGary(g, now);
    }
  }

  update(now: number): void {
    if (this.removed) return;

    const wasFrozen = this.frozen;
    const frozenByChrono = this.ctx.powers.chronos.some((bubble) => {
      if (bubble.phase !== 'active') return false;
      return Math.hypot(bubble.x - this.bobX, bubble.y - this.bobY) <= bubble.radius + this.bobRadius * 0.7;
    });

    if (frozenByChrono) {
      this.frozen = true;
      if (this.clingingGary) this.releaseTrap('chrono', now);
      this.pausedMs += TICK_MS;
      this.omega = 0;
      return;
    }

    this.frozen = false;
    if (wasFrozen && this.bankHits > 0) {
      const mult = Math.min(3, this.bankHits);
      this.whipOmega += this.bankDir * mult * SUN_PENDULUM.bankWhipOmega;
      this.bankHits = 0;
      awardSynergy(
        this.ctx,
        'timeBomb',
        this.bobX,
        this.bobY,
        SYNERGY.timeBombRefund,
        'Time Bomb',
        SYNERGY.timeBombZeal,
      );
    }

    if (now < this.stalledUntil) {
      this.pausedMs += TICK_MS;
      this.omega = 0;
      return;
    }

    // Damped spring decay for banked angular whip offset.
    if (Math.abs(this.whipOmega) > 1e-4 || Math.abs(this.whipAngle) > 1e-4) {
      this.whipAngle += this.whipOmega;
      this.whipOmega = this.whipOmega * 0.945 - this.whipAngle * 0.022;
      if (Math.abs(this.whipAngle) > 0.7) {
        this.whipAngle = Math.sign(this.whipAngle) * 0.7;
        this.whipOmega *= -0.35;
      }
    } else {
      this.whipAngle = 0;
      this.whipOmega = 0;
    }

    const prevAngle = this.angle;
    this.angle = this.baseAngle(Math.max(0, now - this.pausedMs)) + this.whipAngle;
    this.omega = this.angle - prevAngle;
    this.bobX = this.def.pivotX + Math.sin(this.angle) * this.armLength;
    this.bobY = this.def.pivotY + Math.cos(this.angle) * this.armLength;
    Matter.Body.setPosition(this.bobBody, { x: this.bobX, y: this.bobY });

    if (this.clingingGary) {
      const g = this.clingingTarget ?? this.ctx.gary;
      if (!g.alive || g.trap?.hazardId !== this.id) {
        this.clingingGary = false;
        this.clingingTarget = null;
      } else {
        const elapsed = now - this.clingStartedAt;
        const progress = Math.min(1, elapsed / Math.max(600, SUN_PENDULUM.clingMs));
        g.trap.progress = progress;
        const hangX = this.bobX + Math.sin(this.angle) * (this.bobRadius + GARY.radius * 0.65);
        const hangY = this.bobY + Math.cos(this.angle) * (this.bobRadius + GARY.radius * 0.65);
        const tangentVx = Math.cos(this.angle) * this.omega * this.armLength;
        const tangentVy = -Math.sin(this.angle) * this.omega * this.armLength;
        Matter.Body.setPosition(g.body, { x: hangX, y: hangY });
        Matter.Body.setVelocity(g.body, { x: tangentVx, y: tangentVy });
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
        g.lastGroundAt = -1e9;
        if (progress >= 1) {
          this.clingingGary = false;
          this.clingingTarget = null;
          this.clingCooldownUntil = now + 1100;
          g.clearTrap();
          g.lastGodTouchAt = -1e9;
          g.lastGodTouchKind = '';
          Matter.Body.setVelocity(g.body, {
            x: Math.max(-9, Math.min(9, tangentVx * 1.45)),
            y: Math.min(-5.5, tangentVy - 4.5),
          });
          g.daze(now, true);
        }
      }
      return;
    }
    const spikePad = Math.abs(this.omega) >= SUN_PENDULUM.lethalOmega ? 10 : 2;
    for (const g of this.ctx.garys) {
      if (g.alive && !g.inRespawnProtection(now)) {
        const dist = g.distToCapsule(this.bobX, this.bobY);
        // Include visible sun-ray spike tips (+10 px) while swinging so spikes never visibly clip Gary without registering.
        if (dist <= this.bobRadius + GARY.radius + spikePad) {
          this.strikeGary(g, now);
          if (this.clingingGary) break;
        }
      }
    }
  }

  reset(): void {
    this.pausedMs = 0;
    this.frozen = false;
    this.stalledUntil = -1e9;
    this.clingingGary = false;
    this.clingingTarget = null;
    this.clingStartedAt = 0;
    this.clingCooldownUntil = 0;
    this.lastGrabHopAt = -1e9;
    this.bankHits = 0;
    this.bankDir = 1;
    this.whipAngle = 0;
    this.whipOmega = 0;
    this.omega = 0;
    this.angle = this.baseAngle(0);
    this.bobX = this.def.pivotX + Math.sin(this.angle) * this.armLength;
    this.bobY = this.def.pivotY + Math.cos(this.angle) * this.armLength;
    Matter.Body.setPosition(this.bobBody, { x: this.bobX, y: this.bobY });
  }
}

export const SUN_PENDULUM_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.sunPendulums ?? []).map((d) => new SunPendulum(ctx, d)),
  deaths: {
    // Giant brass-gong golf-ball launch: high spinning cartoon arc, losing his beanie!
    gonged: ({ g, facing, killerAt, spawn, pose }) => {
      const dir =
        Math.abs(g.body.velocity.x) > 1.5
          ? Math.sign(g.body.velocity.x)
          : killerAt
            ? Math.sign(g.x - killerAt.x) || -facing
            : -facing;
      spawn.vel = { x: dir * 11.5, y: -9.6 };
      spawn.spin = dir * 0.34;
      Object.assign(pose, { shL: -2.6, elL: 0.2, shR: 2.6, elR: -0.2, hipL: -1.0, knL: 0.5, hipR: 1.0, knR: 0.5 });
      return { lost: 'beanie' };
    },
  },
};

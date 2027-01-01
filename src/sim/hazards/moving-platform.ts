import Matter from 'matter-js';
import { CAT, GARY, MOVING_PLATFORM, TICK_MS } from '../config';
import type { MovingPlatformDef, MovingPlatformStyle, Pt } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/**
 * An oscillating or weight-triggered solid platform slab (Counterweight Stone Elevator,
 * Ski-Lift Gondola, or Basalt Magma Ferry).
 * - Carries Gary smoothly along (x1, y1) <-> (x2, y2) without jitter or false splat impacts.
 * - In `trigger: 'weight'` mode, waits ready at endpoint 1, launches smoothly to endpoint 2 the
 *   instant Gary steps onto it (zero red-light waiting!), and glides back once he exits.
 * - Freezes dead in place while overlapped by an active Chrono Bubble.
 */
export class MovingPlatform implements Hazard {
  readonly kind = 'movingPlatform';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  readonly lureText = '';
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly body: Matter.Body;
  readonly width: number;
  readonly thickness: number;
  readonly style: MovingPlatformStyle;
  readonly periodMs: number;
  readonly phaseOffsetMs: number;
  readonly trigger: 'cycle' | 'weight';
  readonly travelMs: number;
  readonly holdMs: number;

  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dx = 0;
  dy = 0;
  /** 0..1 eased interpolation progress from endpoint 1 to endpoint 2. */
  progress = 0;
  /** True while paused inside an active Chrono Bubble. */
  frozen = false;
  /** True while actively lifting/carrying in 'weight' mode (used for subtle visual feedback). */
  active = false;
  /** External toggle state flipped by linked custom triggerPads. */
  private triggerActive = false;

  private pausedMs = 0;
  private linearT = 0;
  private weightState: 'idle' | 'going' | 'holding' | 'returning' = 'idle';
  private holdRemainingMs = 0;

  constructor(
    private ctx: Ctx,
    readonly def: MovingPlatformDef,
  ) {
    this.width = Math.max(36, def.width);
    this.thickness = Math.max(12, def.thickness ?? MOVING_PLATFORM.thickness);
    this.style = def.style ?? 'counterweight';
    this.periodMs = Math.max(1200, def.periodMs ?? MOVING_PLATFORM.periodMs);
    this.phaseOffsetMs = def.phaseOffsetMs ?? 0;
    this.trigger = def.trigger ?? 'cycle';
    this.travelMs = Math.max(600, def.travelMs ?? Math.round(this.periodMs * 0.4));
    this.holdMs = Math.max(300, def.holdMs ?? 1100);

    const init = this.trigger === 'weight' ? { x: def.x1, y: def.y1, u: 0 } : this.sampleCyclePos(0);
    this.x = init.x;
    this.y = init.y;
    this.prevX = init.x;
    this.prevY = init.y;
    this.progress = init.u;

    this.body = Matter.Bodies.rectangle(this.x, this.y, this.width, this.thickness, {
      isStatic: true,
      friction: 0.9,
      label: 'movingPlatform',
      collisionFilter: {
        category: CAT.default,
        mask: 0xffffffff,
        group: 0,
      },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  private sampleCyclePos(elapsedMs: number): { x: number; y: number; u: number } {
    const theta = ((elapsedMs + this.phaseOffsetMs) / this.periodMs) * Math.PI * 2;
    const u = 0.5 - 0.5 * Math.cos(theta);
    return {
      x: this.def.x1 + (this.def.x2 - this.def.x1) * u,
      y: this.def.y1 + (this.def.y2 - this.def.y1) * u,
      u,
    };
  }

  private posFromT(t: number): { x: number; y: number; u: number } {
    const clamped = Math.max(0, Math.min(1, t));
    const u = 0.5 - 0.5 * Math.cos(clamped * Math.PI);
    return {
      x: this.def.x1 + (this.def.x2 - this.def.x1) * u,
      y: this.def.y1 + (this.def.y2 - this.def.y1) * u,
      u,
    };
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.y };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    const maxX = Math.max(this.def.x1, this.def.x2) + this.width / 2;
    if (g.x > maxX + 120) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  owns(body: Matter.Body): boolean {
    return body === this.body;
  }

  onTrigger(): void {
    this.triggerToggle();
  }

  /** Toggle/activate this platform from a linked custom triggerPad. */
  triggerToggle(): void {
    this.triggerActive = !this.triggerActive;
    if (this.trigger === 'weight') {
      this.weightState = this.triggerActive ? 'going' : 'returning';
    } else {
      this.frozen = this.triggerActive;
    }
  }

  update(now: number): void {
    if (this.removed) return;

    const halfW = this.width / 2;
    const halfH = this.thickness / 2;

    // Universal Chrono Freeze: lock the platform dead in place while overlapped by an active Chrono Bubble.
    const frozenByChrono = this.ctx.powers.chronos.some((bubble) => {
      if (bubble.phase !== 'active') return false;
      const closestX = Math.max(this.x - halfW, Math.min(this.x + halfW, bubble.x));
      const closestY = Math.max(this.y - halfH, Math.min(this.y + halfH, bubble.y));
      return Math.hypot(bubble.x - closestX, bubble.y - closestY) <= bubble.radius;
    });

    if (frozenByChrono || (this.trigger === 'cycle' && this.triggerActive)) {
      this.frozen = true;
      this.pausedMs += TICK_MS;
      this.dx = 0;
      this.dy = 0;
      return;
    }

    this.frozen = false;
    this.prevX = this.x;
    this.prevY = this.y;
    const riders = this.ctx.garys.filter(
      (g) =>
        g.alive &&
        Math.abs(g.x - this.prevX) <= halfW + GARY.radius * 0.45 &&
        g.feetY >= this.prevY - halfH - 8 &&
        g.feetY <= this.prevY - halfH + 10 &&
        g.previousFeetY <= this.prevY - halfH + 10 &&
        g.body.velocity.y >= -1.8,
    );
    const wasRiding = riders.length > 0;

    let next: { x: number; y: number; u: number };
    if (this.trigger === 'weight') {
      if (wasRiding && (this.weightState === 'idle' || this.weightState === 'returning')) {
        this.weightState = 'going';
      }
      if (this.weightState === 'going') {
        this.linearT = Math.min(1, this.linearT + TICK_MS / this.travelMs);
        if (this.linearT >= 1) {
          this.weightState = 'holding';
          this.holdRemainingMs = this.holdMs;
        }
      } else if (this.weightState === 'holding') {
        if (wasRiding) {
          this.holdRemainingMs = Math.max(this.holdRemainingMs, 450);
        } else {
          this.holdRemainingMs -= TICK_MS;
          if (this.holdRemainingMs <= 0) {
            this.weightState = 'returning';
          }
        }
      } else if (this.weightState === 'returning') {
        this.linearT = Math.max(0, this.linearT - TICK_MS / (this.travelMs * 1.15));
        if (this.linearT <= 0) {
          this.weightState = 'idle';
        }
      }
      this.active = this.weightState === 'going' || this.weightState === 'holding';
      next = this.posFromT(this.linearT);
    } else {
      this.active = true;
      next = this.sampleCyclePos(Math.max(0, now - this.pausedMs));
    }

    this.dx = next.x - this.prevX;
    this.dy = next.y - this.prevY;
    this.x = next.x;
    this.y = next.y;
    this.progress = next.u;

    Matter.Body.setPosition(this.body, { x: this.x, y: this.y });

    for (const g of riders) {
      const targetTopY = this.y - halfH - GARY.radius - 0.5;
      const nextGaryX = g.x + this.dx;
      const nextGaryY = this.dy < 0 ? Math.min(g.y + this.dy, targetTopY) : g.y + this.dy;
      Matter.Body.setPosition(g.body, { x: nextGaryX, y: nextGaryY });
      if (g.body.velocity.y > 0) {
        Matter.Body.setVelocity(g.body, { x: g.body.velocity.x, y: Math.min(0.4, g.body.velocity.y) });
      }
      g.lastGroundAt = now;
      g.lastSolidAt = now;
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 140);
    }
  }

  reset(): void {
    this.pausedMs = 0;
    this.frozen = false;
    this.active = false;
    this.triggerActive = false;
    this.linearT = 0;
    this.weightState = 'idle';
    this.holdRemainingMs = 0;
    this.dx = 0;
    this.dy = 0;
    const init = this.trigger === 'weight' ? { x: this.def.x1, y: this.def.y1, u: 0 } : this.sampleCyclePos(0);
    this.x = init.x;
    this.y = init.y;
    this.prevX = init.x;
    this.prevY = init.y;
    this.progress = init.u;
    Matter.Body.setPosition(this.body, { x: this.x, y: this.y });
  }
}

export const MOVING_PLATFORM_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.movingPlatforms ?? []).map((d) => new MovingPlatform(ctx, d)),
};

import Matter from 'matter-js';
import { CAT, GARY, GOAT, POWERS } from '../config';
import type { GoatDef, Pt } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

export type GoatState = 'idle' | 'windup' | 'charge' | 'dazed';

const GOAT_W = 56;
const GOAT_H = 38;

/**
 * A territorial mountain goat ("GOAT!! PET!!"). When Gary wanders close, it lowers its horns in a readable
 * windup telegraph, then charges and headbutts him flying backward down the mountain (non-lethal on flat ground,
 * treacherous near ponds, chasms, drops, or ice). Block it with Raise Earth, blow it dizzy with a strong Gust,
 * or rattle it with a nearby Sky Boulder.
 */
export class Goat implements Hazard {
  readonly kind = 'goat';
  readonly id = nextHazardId();
  readonly lureText = 'GOAT!! PET!!';
  get lureRadius() {
    return GOAT.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;
  readonly minX: number;
  readonly maxX: number;
  readonly startY: number;

  state: GoatState = 'idle';
  stateAt = 0;
  facing: 1 | -1;
  dir: 1 | -1;
  chargeDir: 1 | -1 = -1;
  dazedUntil = 0;
  cooldownUntil = 0;
  /** Last time it headbutted Gary (for renderer horn-flick recoil). */
  buttAt = -1e9;
  private gustedUntil = -1e9;
  private driveVx = 0;

  constructor(
    private ctx: Ctx,
    readonly def: GoatDef,
  ) {
    this.minX = def.minX ?? def.x - 45;
    this.maxX = def.maxX ?? def.x + 45;
    this.facing = def.facing ?? -1;
    this.dir = this.facing;
    this.startY = ctx.terrain.heightAt(def.x) - GOAT_H / 2 - 2;
    this.body = Matter.Bodies.rectangle(def.x, this.startY, GOAT_W, GOAT_H, {
      chamfer: { radius: 12 },
      density: 0.003,
      friction: 0.05,
      frictionStatic: 0,
      label: 'goat',
      collisionFilter: { category: CAT.goat, mask: 0xffffffff, group: 0 },
    });
    Matter.Body.setInertia(this.body, Infinity);
    Matter.Composite.add(ctx.world, this.body);
  }

  get x() {
    return this.body.position.x;
  }

  get gustPush() {
    return 1.2;
  }

  dazed(now: number) {
    return now < this.dazedUntil;
  }

  /** Windup progress in [0, 1] while lowering horns before a charge. */
  windupProgress(now: number) {
    if (this.state !== 'windup') return 0;
    return Math.min(1, Math.max(0, (now - this.stateAt) / Math.max(1, GOAT.windupMs)));
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring(now: number) {
    return !this.dazed(now);
  }

  checkPassed(g: Gary) {
    if (g.x > this.maxX + 110 && g.x > this.x + 80) this.passed = true;
  }

  obsess(g: Gary, now: number): boolean {
    if (this.dazed(now)) return false;
    const d = Math.hypot(g.x - this.x, g.y - this.body.position.y);
    return d < GOAT.dangerDistance || this.state === 'windup' || this.state === 'charge';
  }

  /** Winding up or charging at Gary counts as peril even if he isn't locked onto the goat. */
  threatens(g: Gary): boolean {
    if (!g.alive || this.dazed(this.ctx.now)) return false;
    const d = Math.hypot(g.x - this.x, g.y - this.body.position.y);
    return (this.state === 'windup' || this.state === 'charge') && d < GOAT.lureRadius;
  }

  daze(now: number, notice?: string) {
    const already = this.dazed(now);
    this.dazedUntil = Math.max(this.dazedUntil, now + GOAT.dazedMs);
    this.state = 'dazed';
    this.stateAt = now;
    this.driveVx = 0;
    if (!already) {
      if (notice) this.ctx.message(notice);
      this.ctx.emit({ type: 'hazardCue', kind: 'goatDaze', x: this.x, y: this.body.position.y });
    }
  }

  private headbutt(g: Gary, now: number) {
    if (!g.alive || this.dazed(now) || now < this.cooldownUntil) return;
    const dir = this.chargeDir || (g.x <= this.x ? -1 : 1);
    // Keep the headbutt launch non-lethal on flat ground; peril comes from ponds, chasms, drops, or ice behind him.
    g.ignoreImpactUntil = now + 200;
    g.lastGroundAt = -1e9;
    g.lastIceAt = -1e9;
    // The goat caused this launch, so an earlier gust/pillar must not be blamed if he hits a wall or cliff.
    g.lastGodTouchAt = -1e9;
    g.lastGodTouchKind = '';
    g.onIce = false;
    Matter.Body.setVelocity(g.body, { x: dir * GOAT.knockbackX, y: -GOAT.knockbackY });
    g.daze(now, true);
    this.buttAt = now;
    this.cooldownUntil = now + GOAT.cooldownMs;
    this.state = 'idle';
    this.stateAt = now;
    this.driveVx = 0;
    this.ctx.emit({
      type: 'goatHit',
      x: (this.x + g.x) / 2,
      y: (this.body.position.y + g.y) / 2,
      kind: 'butt',
    });
  }

  private hasGapAt(probeX: number) {
    return this.ctx.hazards.some((h) => h !== this && h.coversGround?.(probeX));
  }

  update(now: number) {
    const g = this.ctx.gary;
    if (this.dazed(now)) {
      // Stay dizzy while Gary is nearby so he can walk safely past.
      if (g.alive && Math.abs(g.x - this.x) < GOAT.lureRadius) {
        this.dazedUntil = Math.max(this.dazedUntil, now + GOAT.calmMs);
      }
      this.state = 'dazed';
      this.driveVx = 0;
      this.body.collisionFilter.mask = 0xffffffff & ~CAT.gary;
      return;
    }

    if (this.state === 'dazed') {
      this.state = 'idle';
      this.stateAt = now;
    }
    this.body.collisionFilter.mask = 0xffffffff;

    const dx = g.x - this.x;
    const dy = g.y - this.body.position.y;
    const dist = Math.hypot(dx, dy);

    switch (this.state) {
      case 'idle': {
        if (g.alive && now >= this.cooldownUntil && Math.abs(dx) < GOAT.aggroRadius && Math.abs(dy) < 140) {
          this.facing = dx <= 0 ? -1 : 1;
          this.state = 'windup';
          this.stateAt = now;
          this.driveVx = 0;
          this.ctx.emit({ type: 'hazardCue', kind: 'goatWindup', x: this.x, y: this.body.position.y });
          break;
        }
        if (this.maxX - this.minX < 8) {
          // Perched guard goat: return to post if displaced, then stand watch.
          const toPost = this.def.x - this.x;
          if (Math.abs(toPost) > 6 && !this.hasGapAt(this.x + Math.sign(toPost) * 32)) {
            this.dir = toPost > 0 ? 1 : -1;
            this.facing = this.dir;
            this.driveVx = this.dir * GOAT.patrolSpeed;
          } else {
            this.facing = this.def.facing ?? -1;
            this.driveVx = 0;
          }
        } else {
          if (this.x > this.maxX) this.dir = -1;
          if (this.x < this.minX) this.dir = 1;
          if (this.hasGapAt(this.x + this.dir * 36)) this.dir = this.dir === 1 ? -1 : 1;
          this.facing = this.dir;
          this.driveVx = this.dir * GOAT.patrolSpeed;
        }
        break;
      }
      case 'windup': {
        this.driveVx = 0;
        if (!g.alive || dist > GOAT.lureRadius * 1.45) {
          this.state = 'idle';
          this.stateAt = now;
          break;
        }
        this.facing = dx <= 0 ? -1 : 1;
        if (now - this.stateAt >= GOAT.windupMs) {
          this.chargeDir = this.facing;
          this.state = 'charge';
          this.stateAt = now;
        }
        break;
      }
      case 'charge': {
        this.facing = this.chargeDir;
        // Stop before charging into a pond/chasm, far off its ledge, or past the charge duration.
        const tooFar = this.x < this.minX - 240 || this.x > this.maxX + 240;
        if (now - this.stateAt >= GOAT.chargeMs || tooFar || this.hasGapAt(this.x + this.chargeDir * 42)) {
          this.state = 'idle';
          this.stateAt = now;
          this.driveVx = 0;
          break;
        }
        // Check for a live Earth pillar blocking the charge (handles pillars already touching during windup).
        const blockingPillar = this.ctx.powers.pillars.find(
          (p) =>
            p.phase !== 'windup' &&
            p.h > 14 &&
            Math.sign(p.x - this.x) === this.chargeDir &&
            Math.abs(p.x - this.x) < POWERS.earth.width / 2 + GOAT_W / 2 + 8,
        );
        if (blockingPillar) {
          this.bonkPillar(now, blockingPillar.body);
          break;
        }
        this.driveVx = this.chargeDir * GOAT.chargeSpeed;
        if (g.alive && dist < GARY.radius + GOAT.reach) {
          this.headbutt(g, now);
        }
        break;
      }
    }
  }

  private bonkPillar(now: number, pillarBody: Matter.Body) {
    const bounce = -(this.chargeDir || this.facing) * 2.4;
    Matter.Body.setVelocity(this.body, { x: bounce, y: -2.2 });
    this.daze(now, 'The goat bonks head-first into your pillar!');
    this.ctx.emit({ type: 'goatHit', x: this.x, y: this.body.position.y, kind: 'bonk' });
    this.ctx.powers.sinkPillar(pillarBody);
  }

  applyDrive() {
    // Let gust pushes and dazed tumbles carry out physically instead of snapping vx immediately.
    if (this.state === 'dazed' || this.ctx.now < this.gustedUntil) return;
    Matter.Body.setVelocity(this.body, { x: this.driveVx, y: this.body.velocity.y });
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  touchGary(_body: Matter.Body, _started: boolean) {
    if (this.state === 'charge') this.headbutt(this.ctx.gary, this.ctx.now);
  }

  contact(_own: Matter.Body, other: Matter.Body) {
    if (other.label === 'pillar' && !this.dazed(this.ctx.now)) {
      if (this.state === 'charge' || this.ctx.powers.isRisingPillar(other)) {
        this.bonkPillar(this.ctx.now, other);
        return true;
      }
    }
    return false;
  }

  shockwave({ x, y }: Pt) {
    if (Math.hypot(this.x - x, this.body.position.y - y) <= GOAT.shockRadius) {
      this.daze(this.ctx.now, 'The shockwave rattles the goat dizzy!');
      this.ctx.emit({ type: 'goatHit', x: this.x, y: this.body.position.y, kind: 'bonk' });
    }
  }

  struck(now: number, _fromX: number, speed: number) {
    if (speed > GOAT.boulderDazeSpeed) {
      this.daze(now, 'A boulder bonks the goat dizzy!');
      this.ctx.emit({ type: 'goatHit', x: this.x, y: this.body.position.y, kind: 'bonk' });
    }
  }

  gusted(now: number, strength: number) {
    this.gustedUntil = now + 350;
    if (strength > GOAT.gustDazeStrength) {
      this.daze(now, 'The gust tumbles the goat dizzy!');
    }
  }

  reset() {
    Matter.Body.setPosition(this.body, { x: this.def.x, y: this.startY });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    this.state = 'idle';
    this.stateAt = 0;
    this.facing = this.def.facing ?? -1;
    this.dir = this.facing;
    this.dazedUntil = 0;
    this.cooldownUntil = 0;
    this.buttAt = -1e9;
    this.gustedUntil = -1e9;
    this.driveVx = 0;
  }
}

export const GOAT_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.goats ?? []).map((d) => new Goat(ctx, d)),
};

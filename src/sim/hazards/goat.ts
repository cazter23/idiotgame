import Matter from 'matter-js';
import { CAT, GARY, GOAT, POWERS, SKILL, SYNERGY, TICK_MS } from '../config';
import type { Pillar } from '../powers';
import type { GoatDef, Pt } from '../level';
import type { Gary } from '../gary';
import { LINES } from '../lines';
import { awardSynergy } from '../synergies';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
  type ProjectileSmashTarget,
} from './hazard';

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
  readonly lureText: string;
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
  readonly surfaceY: number;
  readonly elevated: boolean;

  state: GoatState = 'idle';
  stateAt = 0;
  facing: 1 | -1;
  dir: 1 | -1;
  chargeDir: 1 | -1 = -1;
  dazedUntil = 0;
  cooldownUntil = 0;
  /** Last time it headbutted Gary (for renderer horn-flick recoil). */
  buttAt = -1e9;
  private buttStanceUntil = 0;
  private windupAnchorX = 0;
  private gustedUntil = -1e9;
  private driveVx = 0;
  private chronoFrozen = false;

  constructor(
    private ctx: Ctx,
    readonly def: GoatDef,
  ) {
    this.lureText = def.lureText?.trim() || 'GOAT!! PET!!';
    this.minX = def.minX ?? def.x - 45;
    this.maxX = def.maxX ?? def.x + 45;
    this.facing = def.facing ?? -1;
    this.dir = this.facing;
    const terrainY = ctx.terrain.heightAt(def.x);
    this.surfaceY = def.y ?? terrainY;
    this.elevated = def.y !== undefined && def.y < terrainY - 12;
    this.startY = this.surfaceY - GOAT_H / 2 - 2;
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

  getProjectileSmashTarget(now: number, reason: 'wreckingBall' | 'timeBomb'): ProjectileSmashTarget | null {
    if (this.dazed(now)) return null;
    const message = reason === 'wreckingBall'
      ? 'Wrecking Ball sends the goat spinning!'
      : 'Time Bomb sends the goat spinning!';
    return {
      x: this.body.position.x,
      y: this.body.position.y,
      radius: reason === 'wreckingBall' ? 32 : 34,
      onHit: (hitNow) => this.daze(hitNow, message),
    };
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

  noticeSteering(): NoticeSteering {
    // Gary plants his boots and lowers his head to imitate the goat's charge.
    return { mode: 'stop', act: 'goatCharge' };
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'default', act: 'goatCharge' };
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

  clutch(g: Gary): boolean {
    const now = this.ctx.now;
    if (this.removed || this.dazed(now)) return false;
    if (this.state !== 'windup' && this.state !== 'charge') return false;
    return Math.hypot(g.x - this.x, g.y - this.body.position.y) <= SKILL.clutchGoatDist;
  }

  daze(now: number, notice?: string) {
    const already = this.dazed(now);
    this.dazedUntil = Math.max(this.dazedUntil, now + GOAT.dazedMs);
    this.state = 'dazed';
    this.stateAt = now;
    this.driveVx = 0;
    // Immediately clear collisions with Gary and boulders so a sky rock falls cleanly onto the ground
    // instead of perching on the dazed goat's box while the visual steps into the background lane.
    this.body.collisionFilter.mask = 0xffffffff & ~CAT.gary & ~CAT.boulder;
    if (!already) {
      if (notice) this.ctx.message(notice);
      this.ctx.emit({ type: 'hazardCue', kind: 'goatDaze', x: this.x, y: this.body.position.y });
    }
  }

  private headbutt(g: Gary, now: number, keepCharging = false) {
    if (this.chronoFrozen || !g.alive || this.ctx.won || g.inRespawnProtection(now) || this.dazed(now) || now < this.cooldownUntil) return;
    const dir = this.chargeDir || (g.x <= this.x ? -1 : 1);
    g.ignoreImpactUntil = now + 380;
    g.lastGroundAt = -1e9;
    g.lastIceAt = -1e9;
    // The goat caused this launch, so an earlier gust/pillar must not be blamed if he hits a wall or cliff.
    g.lastGodTouchAt = -1e9;
    g.lastGodTouchKind = '';
    g.onIce = false;
    if (dir > 0) {
      // Redirected uphill goat launch: send Gary soaring uphill onto a real shortcut without cancelling momentum via daze!
      Matter.Body.setVelocity(g.body, { x: GOAT.boostVx, y: -GOAT.boostVy });
      g.ecoLaunchUntil = now + 1150;
      g.target = null;
      if (g.state !== 'wander') g.setState('wander', now);
      this.ignoredUntil = now + 2600;
      g.say(g.line(LINES.uphillBoost), 1100, 'thanks');
    } else {
      // Uncontrolled downhill headbutt: readable comedic tumble with an opportunity to save him.
      Matter.Body.setVelocity(g.body, { x: dir * GOAT.knockbackX, y: -GOAT.knockbackY });
      g.goatButtUntil = now + 520;
      g.resetZeal();
      g.daze(now, true);
    }
    this.facing = dir;
    this.buttAt = now;
    this.cooldownUntil = now + GOAT.cooldownMs;
    if (keepCharging) {
      this.chargeDir = dir;
      this.state = 'charge';
      this.stateAt = now;
      this.buttStanceUntil = 0;
      this.gustedUntil = -1e9;
      this.driveVx = dir * GOAT.chargeSpeed;
    } else {
      // Snappy follow-through recoil hop and brief stance facing Gary instead of dead-stopping and turning away.
      Matter.Body.setVelocity(this.body, { x: -dir * 2.2, y: -1.8 });
      this.gustedUntil = now + 220;
      this.buttStanceUntil = now + 650;
      this.state = 'idle';
      this.stateAt = now;
      this.driveVx = 0;
    }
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

  private canChargeToward(dir: 1 | -1) {
    const tooFar = (dir < 0 && this.x < this.minX - 220) || (dir > 0 && this.x > this.maxX + 220);
    return !tooFar && !this.hasGapAt(this.x + dir * 48);
  }

  update(now: number) {
    let g = this.ctx.gary;
    if (this.ctx.garys.length > 1) {
      let bestDist = Infinity;
      for (const cand of this.ctx.garys) {
        if (!cand.alive) continue;
        const d = Math.hypot(cand.x - this.x, cand.y - this.body.position.y);
        if (d < bestDist) {
          bestDist = d;
          g = cand;
        }
      }
    }
    if (this.ctx.powers.isPointInChrono(this.x, this.body.position.y)) {
      this.chronoFrozen = true;
      this.driveVx = 0;
      this.stateAt += TICK_MS;
      if (this.dazedUntil > now) this.dazedUntil += TICK_MS;
      if (this.cooldownUntil > now) this.cooldownUntil += TICK_MS;
      if (this.buttStanceUntil > now) this.buttStanceUntil += TICK_MS;
      Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
      return;
    }
    this.chronoFrozen = false;
    if (this.elevated) {
      Matter.Body.setPosition(this.body, { x: this.body.position.x, y: this.startY });
      Matter.Body.setVelocity(this.body, { x: this.body.velocity.x, y: 0 });
    }
    if (this.dazed(now)) {
      // Stay dizzy while any Gary is nearby so he can walk safely past.
      if (this.ctx.garys.some((gr) => gr.alive && Math.abs(gr.x - this.x) < GOAT.lureRadius)) {
        this.dazedUntil = Math.max(this.dazedUntil, now + GOAT.calmMs);
      }
      this.state = 'dazed';
      this.driveVx = 0;
      this.body.collisionFilter.mask = 0xffffffff & ~CAT.gary & ~CAT.boulder;
      return;
    }

    if (this.state === 'dazed') {
      this.state = 'idle';
      this.stateAt = now;
    }
    if (this.zapFromElectrifiedPillar(now)) return;
    this.body.collisionFilter.mask = 0xffffffff;

    const dx = g.x - this.x;
    const dy = g.y - this.body.position.y;
    const dist = Math.hypot(dx, dy);

    switch (this.state) {
      case 'idle': {
        // Brief triumphant pause facing Gary right after a headbutt so the horn-flick reads cleanly.
        if (now < this.buttStanceUntil) {
          this.driveVx = 0;
          break;
        }
        const toward: 1 | -1 = dx <= 0 ? -1 : 1;
        if (
          g.alive &&
          now >= this.cooldownUntil &&
          Math.abs(dx) < GOAT.aggroRadius &&
          Math.abs(dy) < 140 &&
          this.canChargeToward(toward)
        ) {
          this.facing = toward;
          this.windupAnchorX = this.x;
          this.state = 'windup';
          this.stateAt = now;
          this.driveVx = 0;
          this.ctx.emit({ type: 'hazardCue', kind: 'goatWindup', x: this.x, y: this.body.position.y });
          break;
        }
        // If displaced outside its patrol ledge (e.g. after a charge), trot briskly back to guard its post.
        if (this.x < this.minX - 6 || this.x > this.maxX + 6) {
          const back: 1 | -1 = this.x < this.minX ? 1 : -1;
          if (!this.hasGapAt(this.x + back * 36)) {
            this.dir = back;
            this.facing = back;
            this.driveVx = back * Math.max(GOAT.patrolSpeed * 2.6, 1.65);
            break;
          }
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
        const toward: 1 | -1 = dx <= 0 ? -1 : 1;
        if (!g.alive || dist > GOAT.lureRadius * 1.45 || !this.canChargeToward(toward)) {
          this.state = 'idle';
          this.stateAt = now;
          this.cooldownUntil = Math.max(this.cooldownUntil, now + 350);
          this.driveVx = 0;
          break;
        }
        this.facing = toward;
        // Brace firmly against windupAnchorX so Gary walking into it can't shove it backwards across the ledge.
        const drift = this.windupAnchorX - this.x;
        this.driveVx = Math.abs(drift) > 1 ? Math.max(-2.5, Math.min(2.5, drift * 0.45)) : 0;
        const elapsed = now - this.stateAt;
        // Unleash early only if Gary literally collides with lowered horns near the end of the telegraph beat.
        if (elapsed >= GOAT.windupMs || (elapsed >= GOAT.windupMs * 0.85 && dist < GARY.radius + GOAT.reach + 4)) {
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
          this.cooldownUntil = Math.max(this.cooldownUntil, now + 700);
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
        for (const gr of this.ctx.garys) {
          const grDx = gr.x - this.x;
          const grDy = gr.y - this.body.position.y;
          const ahead = grDx * this.chargeDir;
          if (gr.alive && ahead >= -14 && ahead < GARY.radius + GOAT.reach && Math.abs(grDy) <= 34) {
            this.headbutt(gr, now);
            break;
          }
        }
        break;
      }
    }
  }

  private bonkPillar(now: number, pillarBody: Matter.Body) {
    const pillar = this.ctx.powers.pillars.find((p) => p.body === pillarBody);
    const electrified = this.ctx.powers.isElectrifiedPillar(pillarBody, now);
    const away = this.state === 'charge' ? -(this.chargeDir || this.facing) : Math.sign(this.x - pillarBody.position.x) || -(this.facing);
    Matter.Body.setVelocity(this.body, { x: away * 2.4, y: -2.2 });
    this.daze(now, electrified ? 'The electrified pillar zaps the goat dizzy!' : 'The goat bonks head-first into your pillar!');
    this.ctx.emit({ type: 'goatHit', x: this.x, y: this.body.position.y, kind: 'bonk' });
    if (electrified) {
      // The charged pillar stays up; the goat only gets one payout from each zap.
      if (pillar && !pillar.zappedIds?.has(this.id)) {
        (pillar.zappedIds ??= new Set()).add(this.id);
        this.rewardLightningRod(pillar);
      }
    } else {
      this.ctx.powers.sinkPillar(pillarBody);
    }
  }

  private zapFromElectrifiedPillar(now: number): boolean {
    for (const p of this.ctx.powers.pillars) {
      if (p.electrifiedUntil === undefined || now >= p.electrifiedUntil || p.h <= 10) continue;
      if (Math.abs(this.x - p.x) > SYNERGY.pillarZapRadius) continue;
      if (Math.abs(this.body.position.y - p.baseY) > p.h + 60) continue;
      if (p.zappedIds?.has(this.id)) continue;
      (p.zappedIds ??= new Set()).add(this.id);
      this.daze(now);
      this.rewardLightningRod(p);
      return true;
    }
    return false;
  }

  private rewardLightningRod(pillar: Pillar) {
    if (!this.ctx.powers.isElectrifiedPillar(pillar.body)) return;
    awardSynergy(this.ctx, 'lightningRod', this.x, this.body.position.y, SYNERGY.lightningRodRefund, 'Lightning Rod');
  }

  applyDrive() {
    if (this.chronoFrozen) {
      Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
      return;
    }
    if (this.elevated) {
      Matter.Body.setPosition(this.body, { x: this.body.position.x, y: this.startY });
      Matter.Body.setVelocity(this.body, { x: this.body.velocity.x, y: 0 });
    }
    // Let gust pushes and dazed tumbles carry out physically instead of snapping vx immediately.
    if (this.state === 'dazed' || this.ctx.now < this.gustedUntil) return;
    Matter.Body.setVelocity(this.body, { x: this.driveVx, y: this.elevated ? 0 : this.body.velocity.y });
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  touchGary(_body: Matter.Body, _started: boolean) {
    if (this.state === 'charge') this.headbutt(this.ctx.gary, this.ctx.now);
  }

  contact(_own: Matter.Body, other: Matter.Body) {
    if (other.label === 'pillar' && !this.dazed(this.ctx.now)) {
      if (this.state === 'charge' || this.ctx.powers.isRisingPillar(other) || this.ctx.powers.isElectrifiedPillar(other)) {
        this.bonkPillar(this.ctx.now, other);
        return true;
      }
    }
    return false;
  }

  shockwave({ x, y }: Pt, radius: number) {
    const now = this.ctx.now;
    if (this.dazed(now)) return;
    const extra = Math.max(0, radius - POWERS.boulder.radius);
    if (Math.hypot(this.x - x, this.body.position.y - y) <= GOAT.shockRadius + extra) {
      const away = Math.sign(this.x - x) || -this.facing;
      Matter.Body.setVelocity(this.body, { x: away * 2.8, y: -3.2 });
      this.gustedUntil = now + 320;
      this.daze(now, 'The shockwave rattles the goat dizzy!');
      this.ctx.emit({ type: 'goatHit', x: this.x, y: this.body.position.y, kind: 'bonk' });
    }
  }

  struck(now: number, fromX: number, speed: number) {
    if (this.dazed(now)) return;
    if (speed > GOAT.boulderDazeSpeed) {
      const away = Math.sign(this.x - fromX) || -this.facing;
      Matter.Body.setVelocity(this.body, { x: away * 3.4, y: -3.6 });
      this.gustedUntil = now + 320;
      this.daze(now, 'A boulder bonks the goat dizzy!');
      this.ctx.emit({ type: 'goatHit', x: this.x, y: this.body.position.y, kind: 'bonk' });
    }
  }

  gusted(now: number, strength: number, dx = 0) {
    this.gustedUntil = now + 350;
    const g = this.ctx.gary;
    const alertIdle = this.state === 'idle' && g.alive && Math.abs(g.x - this.x) < GOAT.aggroRadius;
    const forwardRedirect =
      (this.state === 'windup' || this.state === 'charge' || alertIdle) &&
      dx >= 0.35 &&
      strength >= GOAT.gustRedirectStrength &&
      strength <= GOAT.gustRedirectMaxStrength;
    if (!forwardRedirect && strength > GOAT.gustDazeStrength) {
      this.daze(now, 'The gust tumbles the goat dizzy!');
    } else if (
      (this.state === 'windup' || this.state === 'charge' || alertIdle) &&
      strength >= GOAT.gustRedirectStrength &&
      Math.abs(dx) >= 0.35
    ) {
      // Moderate directional gust redirects the goat's committed charge vector!
      const newDir: 1 | -1 = dx >= 0 ? 1 : -1;
      this.facing = newDir;
      this.chargeDir = newDir;
      this.state = 'charge';
      this.stateAt = now;
      // Forward-gust Goat Boost: if Gary is close when the goat stampedes uphill, scoop him cleanly onto a shortcut
      // while letting the goat keep charging forward to ram any Falling Tree ahead!
      if (
        newDir > 0 &&
        g.alive &&
        !g.inRespawnProtection(now) &&
        Math.abs(g.x - this.x) <= 95 &&
        Math.abs(g.y - this.body.position.y) <= 65
      ) {
        this.headbutt(g, now, true);
      }
    }
  }

  reset() {
    Matter.Body.setPosition(this.body, { x: this.def.x, y: this.startY });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    this.body.collisionFilter.mask = 0xffffffff;
    this.state = 'idle';
    this.stateAt = 0;
    this.facing = this.def.facing ?? -1;
    this.dir = this.facing;
    this.dazedUntil = 0;
    this.cooldownUntil = 0;
    this.buttAt = -1e9;
    this.buttStanceUntil = 0;
    this.windupAnchorX = this.def.x;
    this.gustedUntil = -1e9;
    this.driveVx = 0;
    this.chronoFrozen = false;
  }
}

export const GOAT_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.goats ?? []).map((d) => new Goat(ctx, d)),
};

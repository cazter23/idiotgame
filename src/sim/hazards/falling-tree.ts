import Matter from 'matter-js';
import { CAT, GARY, POWERS, SYNERGY, TICK_MS, TREE } from '../config';
import type { FallingTreeDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { awardSynergy } from '../synergies';
import { Bear } from './bear';
import { Beehive } from './beehive';
import { Goat } from './goat';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
} from './hazard';

export type FallingTreeState = 'standing' | 'groaning' | 'falling' | 'resting';

/** Shared hinge pivot height above terrain (px) used by FallingTree sim & FallingTreeView. */
export const TREE_PIVOT_OFFSET_PX = 16;

/**
 * A notched, groaning autumn tree on a creaking hinge stump ("FREE BRIDGE!!").
 *
 * - Wind during the groaning telegraph flips fall direction (`fallDir`).
 * - A Sky Boulder, charging Goat, or Lightning strike fells it early.
 * - A raised Earth pillar under the falling sweep catches & props it as an angled ramp.
 * - Its physical sweep knocks away / spooks / dazes Bears, Goats, and Beehives in its path!
 * - Stepping on the rising seesaw butt-end launches Gary uphill once cleanly (never pins him).
 * - Telegraphed crushing under the heavy falling crown is lethal ('flattened'); once resting,
 *   the trunk creates a safe, walkable one-way timber bridge/ramp.
 */
export class FallingTree implements Hazard {
  readonly kind = 'fallingTree';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly lureRadius = 280;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly height: number;
  state: FallingTreeState = 'standing';
  /** +1 falls right/uphill, -1 falls left/downhill. */
  fallDir: 1 | -1;
  /** Current tilt angle from vertical (0 = upright, positive = clockwise/right, negative = left). */
  angle = 0;
  /** Target resting tilt angle (computed against terrain slope or propped Earth pillar). */
  restAngle = 0;
  /** 0..1 progress through the groaning telegraph. */
  groanProgress = 0;
  /** True if caught & propped by an Earth pillar during the fall. */
  propped = false;

  private stateAt = 0;
  private fallStartAngle = 0;
  restBody: Matter.Body | null = null;
  private hitActorIds = new Set<number>();
  private launchedGary = false;
  private clearedCount = 0;
  private propRewarded = false;
  private rampBoosted = false;

  constructor(
    private ctx: Ctx,
    readonly def: FallingTreeDef,
  ) {
    this.lureText = def.lureText?.trim() || 'FREE BRIDGE!!';
    this.height = def.height ?? TREE.height;
    this.fallDir = def.leanDir ?? 1;
    this.angle = this.fallDir * 0.08;
  }

  get x(): number {
    return this.def.x;
  }

  get baseY(): number {
    return this.ctx.terrain.heightAt(this.def.x);
  }

  /** World Y of the hinge pivot point (shared with FallingTreeView). */
  get pivotY(): number {
    return this.baseY - TREE_PIVOT_OFFSET_PX;
  }

  /** World position of the trunk's crown tip at its current tilt angle. */
  get tipPos(): Pt {
    return {
      x: this.def.x + Math.sin(this.angle) * this.height,
      y: this.pivotY - Math.cos(this.angle) * this.height,
    };
  }

  /** Top surface Y of the resting timber bridge at world x, or null if not resting or outside span. */
  surfaceYAt(px: number): number | null {
    if (this.state !== 'resting' || !this.restBody) return null;
    const sinA = Math.sin(this.angle);
    if (Math.abs(sinA) < 0.25) return null;
    const along = (px - this.def.x) / sinA;
    if (along < -12 || along > this.height + 12) return null;
    const cosA = Math.cos(this.angle);
    return this.pivotY - cosA * along - TREE.thickness * 0.5;
  }

  shouldPhaseOneWay(g: Gary): boolean {
    if (this.state !== 'resting' || !this.restBody) return false;
    const topY = this.surfaceYAt(g.x);
    if (topY === null || g.previousFeetY <= topY + 10) return false;
    return g.feetY > topY + 10 && g.y - GARY.radius < topY + 28;
  }

  onCrosswind(zone: { readonly x1: number; readonly x2: number }, dir: -1 | 1, strength: number): void {
    if (this.x >= zone.x1 && this.x <= zone.x2) this.windPush(dir, strength);
  }

  lurePoint(): Pt {
    if (this.state === 'groaning' || this.state === 'falling') {
      return { x: this.def.x + this.fallDir * this.height * 0.45, y: this.baseY - 24 };
    }
    return { x: this.def.x, y: this.baseY - 40 };
  }

  alluring(): boolean {
    // Gary gets excited about the "free bridge" while it's groaning/tipping!
    return !this.removed && this.state === 'groaning';
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'stop', act: 'treeBridge' };
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'walkTo', x: this.def.x + this.fallDir * this.height * 0.55, act: 'treeBridge' };
  }

  checkPassed(g: Gary): void {
    if (g.x > this.def.x + this.height + 120) this.passed = true;
  }

  obsess(g: Gary): boolean {
    return this.state === 'falling' && Math.abs(g.x - (this.def.x + this.fallDir * this.height * 0.6)) < 85;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (this.state !== 'groaning' && this.state !== 'falling') return false;
    const dx = (g.x - this.def.x) * this.fallDir;
    return dx > 30 && dx < this.height + 35 && Math.abs(g.y - this.baseY) < 120;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive || this.state !== 'falling') return false;
    const dx = (g.x - this.def.x) * this.fallDir;
    return dx > 55 && dx < this.height + 15;
  }

  /** Start groaning telegraph if standing. */
  startGroan(now: number, dir?: 1 | -1): void {
    if (this.state !== 'standing') return;
    if (dir) this.fallDir = dir;
    this.state = 'groaning';
    this.stateAt = now;
    this.groanProgress = 0;
    this.ctx.emit({ type: 'treeGroan', x: this.def.x, y: this.baseY - 40 });
  }

  /** Immediately fell the tree (called by Sky Boulder impact, Lightning strike, or charging Goat). */
  fellNow(now: number, dir?: 1 | -1): void {
    if (this.state === 'falling' || this.state === 'resting') return;
    if (dir) this.fallDir = dir;
    this.state = 'falling';
    this.stateAt = now;
    this.fallStartAngle = this.angle;
    this.groanProgress = 1;
    this.propped = false;
    this.restAngle = this.computeRestAngle();
  }

  private computeRestAngle(): number {
    // Check if an Earth pillar on the falling side will catch & prop the trunk!
    const baseY = this.baseY;
    let bestAngle = this.fallDir * (Math.PI * 0.48);
    // Match terrain height at tip X so the resting bridge lies naturally across slopes or gaps.
    const tipX = this.def.x + this.fallDir * this.height * 0.94;
    const tipGroundY = this.ctx.terrain.heightAt(tipX);
    // Clamp deep gap drops so a tree spanning a chasm rests horizontally across the far bank instead of diving into the pit.
    const farBankY = Math.min(tipGroundY, baseY + 35);
    const dy = farBankY - (baseY - 12);
    const naturalAngle = Math.atan2(this.fallDir * this.height * 0.94, -dy);
    bestAngle = this.fallDir > 0
      ? Math.max(0.85, Math.min(Math.PI * 0.54, naturalAngle))
      : -Math.max(0.85, Math.min(Math.PI * 0.54, Math.abs(naturalAngle)));

    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'windup' || p.h < 25) continue;
      const along = (p.x - this.def.x) * this.fallDir;
      if (along < 35 || along > this.height * 0.92) continue;
      const pillarTopY = p.baseY - p.h;
      const liftY = Math.max(18, baseY - pillarTopY);
      const propRad = Math.atan2(along, liftY);
      if (Math.abs(propRad) < Math.abs(bestAngle)) {
        bestAngle = this.fallDir * Math.max(0.55, propRad);
        this.propped = true;
      }
    }
    return bestAngle;
  }

  private buildRestingBridge(): void {
    this.clearRestBody();
    const sinA = Math.sin(this.angle);
    const cosA = Math.cos(this.angle);
    const cx = this.def.x + sinA * (this.height * 0.5);
    const cy = this.pivotY - cosA * (this.height * 0.5);
    // One-way platform collision category guarantees Gary can walk across the top cleanly and NEVER gets pinned underneath!
    const bodyAngle = Math.atan2(cosA * -1, sinA); // tangent along trunk from base to tip
    const slab = Matter.Bodies.rectangle(cx, cy, this.height, TREE.thickness, {
      isStatic: true,
      angle: bodyAngle,
      friction: 0.15,
      label: 'fallingTree',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    Matter.Composite.add(this.ctx.world, slab);
    this.restBody = slab;
  }

  private clearRestBody(): void {
    if (this.restBody) {
      Matter.Composite.remove(this.ctx.world, this.restBody);
      this.restBody = null;
    }
  }

  gustAt(now: number, x: number, y: number, dx: number, _dy: number, strength: number): void {
    if (this.removed || this.state === 'resting') return;
    if (Math.hypot(x - this.def.x, y - (this.baseY - this.height * 0.45)) > POWERS.gust.radius + 95) return;
    if (this.state === 'groaning' && strength >= TREE.gustFlipStrength && Math.abs(dx) >= 0.3) {
      const nextDir: 1 | -1 = dx >= 0 ? 1 : -1;
      if (nextDir !== this.fallDir) {
        this.fallDir = nextDir;
        this.ctx.message(nextDir > 0 ? 'The wind shifts the tree uphill!' : 'The wind shifts the tree downhill!');
      }
    } else if (this.state === 'standing' && strength >= TREE.gustFlipStrength + 1.8 && Math.abs(dx) >= 0.35) {
      this.startGroan(now, dx >= 0 ? 1 : -1);
    }
  }

  shockwave(point: Pt, radius: number): void {
    if (this.removed || this.state === 'falling' || this.state === 'resting') return;
    if (Math.hypot(point.x - this.def.x, point.y - (this.baseY - 40)) <= radius + 125) {
      // A direct hit near the trunk fells it in its natural lean direction; an off-center blast tips it away.
      const dir: 1 | -1 = Math.abs(point.x - this.def.x) <= 28 ? this.fallDir : point.x < this.def.x ? 1 : -1;
      this.fellNow(this.ctx.now, dir);
      this.ctx.message('Timber! The boulder fells the weakened tree!');
    }
  }

  /** Strong ridge crosswinds shift a creaking tree's fall direction unless counter-gusted. */
  windPush(dir: 1 | -1, strength: number): void {
    if (this.removed || this.state !== 'groaning' || strength <= 0.6 || this.fallDir === dir) return;
    this.fallDir = dir;
    this.ctx.message('The ridge gale shifts the creaking tree!');
  }

  /** Lightning strike from a nearby StormCloud fells the tree immediately toward its lean/gap! */
  strikeByLightning(now: number): void {
    if (this.state === 'falling' || this.state === 'resting') return;
    this.fellNow(now, this.fallDir);
    this.ctx.message('Lightning splits the trunk — timber!');
  }

  /** Check physical sweep collisions against Bears, Goats, Beehives, and Gary during the fall. */
  private sweepActors(now: number, frac: number): void {
    const sinA = Math.sin(this.angle);
    const cosA = Math.cos(this.angle);
    const bx = this.def.x;
    const by = this.pivotY;

    // Helper: signed distance along trunk [0..height] and perpendicular distance to trunk axis.
    const project = (px: number, py: number) => {
      const rx = px - bx;
      const ry = py - by;
      const along = rx * sinA + ry * -cosA;
      const perp = Math.abs(rx * cosA + ry * sinA);
      return { along, perp };
    };

    // 1) Actor-to-actor consequences: clear Bears, Goats, and Beehives caught in the timber sweep!
    for (const h of this.ctx.hazards) {
      if (h === this || h.removed || this.hitActorIds.has(h.id)) continue;
      if (h instanceof Bear && !h.scared(now)) {
        const { along, perp } = project(h.x, h.body.position.y);
        if (along >= 25 && along <= this.height + 28 && perp <= 46) {
          this.hitActorIds.add(h.id);
          this.clearedCount++;
          h.scare(now, this.def.x);
          Matter.Body.setVelocity(h.body, { x: this.fallDir * 5.2, y: -4.2 });
          awardSynergy(this.ctx, 'ricochet', h.x, h.body.position.y, SYNERGY.ricochetRefund, 'Timber Clear');
        }
      } else if (h instanceof Goat && !h.dazed(now)) {
        const { along, perp } = project(h.x, h.body.position.y);
        if (along >= 25 && along <= this.height + 28 && perp <= 44) {
          this.hitActorIds.add(h.id);
          this.clearedCount++;
          h.daze(now, 'TIMBER!! The falling trunk bonks the goat dizzy!');
          Matter.Body.setVelocity(h.body, { x: this.fallDir * 4.8, y: -4.6 });
          awardSynergy(this.ctx, 'ricochet', h.x, h.body.position.y, SYNERGY.ricochetRefund, 'Timber Clear');
        }
      } else if (h instanceof Beehive && (h.state === 'hanging' || h.state === 'poking')) {
        const lp = h.lurePoint();
        const { along, perp } = project(lp.x, lp.y);
        if (along >= 20 && along <= this.height + 35 && perp <= 50) {
          this.hitActorIds.add(h.id);
          this.clearedCount++;
          h.knockDown(now);
        }
      }
    }

    // 2) Gary interactions: rising seesaw butt-end launches him uphill once; heavy falling crown crushes once!
    for (const g of this.ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) continue;

      // Seesaw launch: Gary standing right behind the stump (opposite fallDir) or riding the rising base hinge!
      if (!this.launchedGary && frac >= 0.15 && frac <= 0.82) {
        const behind = (this.def.x - g.x) * this.fallDir;
        if (behind >= -18 && behind <= 68 && Math.abs(g.y - (this.baseY - GARY.radius)) < 62) {
          this.launchedGary = true;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
          g.ecoLaunchUntil = now + 1200;
          g.lastGroundAt = -1e9;
          g.onIce = false;
          g.target = null;
          if (g.state !== 'wander') g.setState('wander', now);
          Matter.Body.setVelocity(g.body, { x: TREE.seesawVx, y: -TREE.seesawVy });
          g.say(g.line(LINES.uphillBoost), 1100, 'thanks');
          continue;
        }
      }

      // Heavy crown crush: only while rapidly descending (frac 0.55..0.96), unpropped, testing full Gary capsule under outer half/foliage!
      if (!this.propped && frac >= 0.55 && frac <= 0.96) {
        const seg = g.hitSegment();
        const midY = (seg.topY + seg.bottomY) * 0.5;
        const pFeet = project(seg.x, seg.bottomY);
        const pMid = project(seg.x, midY);
        const pHead = project(seg.x, seg.topY);
        const hit = [pFeet, pMid, pHead].some(({ along, perp }) => {
          const crownReach = along >= this.height * 0.62 ? 28 : TREE.thickness * 0.5;
          return along >= this.height * 0.45 && along <= this.height + 16 && perp <= crownReach + GARY.radius * 0.75;
        });
        if (hit) {
          this.ctx.killGary(g.line(CAUSES.fallingTree), 'flattened', g);
        }
      }
    }
  }

  update(now: number): void {
    if (this.removed) return;
    if (this.ctx.powers.isPointInChrono(this.def.x, this.baseY - 60)) {
      this.stateAt += TICK_MS;
      return;
    }

    const g = this.ctx.gary;

    if (this.state === 'standing') {
      // A charging goat slamming into the stump knocks the weakened tree over immediately!
      for (const h of this.ctx.hazards) {
        if (h instanceof Goat && h.state === 'charge' && Math.abs(h.x - this.def.x) <= 48) {
          this.fellNow(now, h.chargeDir);
          h.daze(now, 'The goat rams the weakened tree right over!');
          return;
        }
      }
      if (
        (this.def.triggerOnApproach ?? true) &&
        g.alive &&
        !g.inRespawnProtection(now) &&
        Math.abs(g.x - this.def.x) <= TREE.triggerRadius &&
        Math.abs(g.y - this.baseY) < 160
      ) {
        this.startGroan(now);
      }
      return;
    }

    if (this.state === 'groaning') {
      this.groanProgress = Math.min(1, (now - this.stateAt) / Math.max(1200, TREE.groanMs));
      const wobble = Math.sin(this.groanProgress * Math.PI * 6) * 0.045 * this.groanProgress;
      this.angle = this.fallDir * (0.08 + 0.16 * this.groanProgress) + wobble;
      if (this.groanProgress >= 1) {
        this.fellNow(now, this.fallDir);
      }
      return;
    }

    if (this.state === 'falling') {
      const frac = Math.min(1, (now - this.stateAt) / Math.max(350, TREE.fallMs));
      // Ease-in gravity acceleration curve (starts smoothly from actual angle at trigger, accelerates toward impact!).
      const eased = frac * frac;
      this.angle = this.fallStartAngle + (this.restAngle - this.fallStartAngle) * eased;
      this.sweepActors(now, frac);
      if (frac >= 1) {
        this.state = 'resting';
        this.angle = this.restAngle;
        this.buildRestingBridge();
        if (this.propped && !this.propRewarded) {
          this.propRewarded = true;
          const refund = this.ctx.powers.refund(TREE.propFaithRefund);
          this.ctx.message(`Timber ramp! +${refund} Faith`);
        }
        this.ctx.emit({ type: 'treeFall', x: this.tipPos.x, y: this.tipPos.y, cleared: this.clearedCount });
        for (const gr of this.ctx.garys) {
          if (gr.target === this) {
            gr.target = null;
            if (gr.state === 'obsess' || gr.state === 'notice') gr.setState('wander', now);
          }
        }
      }
      return;
    }

    if (this.state === 'resting' && this.propped && !this.rampBoosted && this.fallDir > 0) {
      const tip = this.tipPos;
      for (const gr of this.ctx.garys) {
        if (!gr.alive || gr.inRespawnProtection(now)) continue;
        if (gr.x >= tip.x - 36 && gr.x <= tip.x + 28 && Math.abs(gr.y - tip.y) < 46 && gr.grounded(now)) {
          this.rampBoosted = true;
          gr.hypedUntil = Math.max(gr.hypedUntil, now + TREE.propHypedMs);
          gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 400);
          gr.lastGroundAt = -1e9;
          gr.onIce = false;
          Matter.Body.setVelocity(gr.body, {
            x: Math.max(gr.body.velocity.x, 6.2),
            y: Math.min(gr.body.velocity.y, -5.8),
          });
          gr.say(gr.line(LINES.uphillBoost), 1100, 'thanks');
          break;
        }
      }
    }
  }

  reset(): void {
    this.clearRestBody();
    this.state = 'standing';
    this.fallDir = this.def.leanDir ?? 1;
    this.angle = this.fallDir * 0.08;
    this.fallStartAngle = this.angle;
    this.restAngle = 0;
    this.groanProgress = 0;
    this.propped = false;
    this.passed = false;
    this.ignoredUntil = 0;
    this.hitActorIds.clear();
    this.launchedGary = false;
    this.clearedCount = 0;
    this.propRewarded = false;
    this.rampBoosted = false;
  }
}

export const FALLING_TREE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.fallingTrees ?? []).map((d) => new FallingTree(ctx, d)),
};

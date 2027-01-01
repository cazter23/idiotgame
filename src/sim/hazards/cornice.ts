import Matter from 'matter-js';
import { CAT, CORNICE, GARY, POWERS, TICK_MS, WIPEOUT } from '../config';
import type { CorniceDef, Pt } from '../level';
import type { Gary } from '../gary';
import { LINES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ThinDeckSpan } from './hazard';

export type CorniceState = 'intact' | 'cracking' | 'fallen';

/**
 * An overhanging wind-sculpted snow Cornice jutting out over a snow drop/bowl.
 * Visually distinct from Sizzle's CrumbleBridge: cantilevered from one anchored bank with a
 * visible fracture seam and icicles underneath.
 *
 * - Weight starts progressive cracking, then a local shear drop (visual snow chunks only — zero debris clutter).
 * - Speed carries Gary cleanly across before failure!
 * - Raise Earth under the span props/reinforces it; Nimbus catches below; Gust carries onto the far/lower bank.
 */
export class Cornice implements Hazard {
  readonly kind = 'cornice';
  readonly id = nextHazardId();
  readonly lureText = '';
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly body: Matter.Body;
  readonly width: number;
  readonly midX: number;
  readonly anchorSide: 'left' | 'right';
  state: CorniceState = 'intact';
  /** 0..1 progressive cracking & sag progress before shearing off. */
  crackProgress = 0;
  /** True while an Earth pillar underneath is reinforcing the overhanging span. */
  propped = false;
  private stateAt = 0;
  private pausedMs = 0;

  constructor(
    private ctx: Ctx,
    readonly def: CorniceDef,
  ) {
    this.width = Math.max(60, def.x2 - def.x1);
    this.midX = (def.x1 + def.x2) / 2;
    this.anchorSide = def.anchorSide ?? 'left';
    this.body = Matter.Bodies.rectangle(this.midX, def.y + CORNICE.thickness / 2, this.width, CORNICE.thickness, {
      isStatic: true,
      friction: 0.04,
      label: 'cornice',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  /** Current downward sag angle in radians (sim Y-down: positive tilts right tip down, negative tilts left tip down). */
  get sagAngle(): number {
    if (this.state !== 'cracking') return 0;
    const sign = this.anchorSide === 'left' ? 1 : -1;
    // Holds nearly level while fault lines spread, then tips sharply in the final beat before shearing off.
    const t = Math.max(0, (this.crackProgress - 0.58) / 0.42);
    return sign * t * t * 0.14;
  }

  /** Sync Matter body pose to the sagging snow overhang pivot so Gary walks on the actual visual surface. */
  private syncBodyPose(): void {
    const anchorX = this.anchorSide === 'left' ? this.def.x1 : this.def.x2;
    const sign = this.anchorSide === 'left' ? 1 : -1;
    const a = this.sagAngle;
    const halfW = this.width * 0.5 * sign;
    const halfT = CORNICE.thickness * 0.5;
    const cx = anchorX + halfW * Math.cos(a) - halfT * Math.sin(a);
    const cy = this.def.y + halfW * Math.sin(a) + halfT * Math.cos(a);
    Matter.Body.setPosition(this.body, { x: cx, y: cy });
    Matter.Body.setAngle(this.body, a);
  }

  /** Top surface Y of the (possibly sagging) cornice at world x, or null if outside span. */
  surfaceYAt(px: number): number | null {
    if (this.state === 'fallen') return null;
    if (px < this.def.x1 - 8 || px > this.def.x2 + 8) return null;
    const anchorX = this.anchorSide === 'left' ? this.def.x1 : this.def.x2;
    return this.def.y + (px - anchorX) * Math.tan(this.sagAngle);
  }

  shouldPhaseOneWay(g: Gary): boolean {
    if (this.state !== 'intact' && this.state !== 'cracking') return false;
    const topY = this.surfaceYAt(g.x);
    if (topY === null || g.previousFeetY <= topY + 8) return false;
    return g.feetY > topY + 8 && g.y - GARY.radius < topY + 24;
  }

  getThinDeck(x: number): ThinDeckSpan | null {
    if (this.state !== 'intact' && this.state !== 'cracking') return null;
    const topY = this.surfaceYAt(x) ?? this.def.y;
    return { x1: this.def.x1, x2: this.def.x2, topY };
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.y };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.def.x2 + 90) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  threatens(g: Gary): boolean {
    if (!g.alive || this.state === 'intact' || this.propped) return false;
    return g.x >= this.def.x1 - 20 && g.x <= this.def.x2 + 20 && Math.abs(g.y - this.def.y) < 95;
  }

  coversGround(x: number): boolean {
    return x >= this.def.x1 && x <= this.def.x2;
  }

  owns(body: Matter.Body): boolean {
    return body === this.body;
  }

  update(now: number): void {
    if (this.removed) return;
    const crackMs = Math.max(500, this.def.crackMs ?? CORNICE.crackMs);
    const rebuildMs = Math.max(1500, this.def.rebuildMs ?? CORNICE.rebuildMs);

    // Earth pillar underneath reinforces the weak snow overhang!
    this.propped = this.ctx.powers.pillars.some(
      (p) =>
        p.phase !== 'windup' &&
        p.h > 12 &&
        p.x >= this.def.x1 - POWERS.earth.width * 0.5 &&
        p.x <= this.def.x2 + POWERS.earth.width * 0.5 &&
        p.baseY - p.h <= this.def.y + 32,
    );

    if (this.ctx.powers.isPointInChrono(this.midX, this.def.y)) {
      this.pausedMs += TICK_MS;
      return;
    }

    const riderOnSpan = this.ctx.garys.find((gr) => {
      if (!gr.alive) return false;
      const deckY = this.surfaceYAt(gr.x) ?? this.def.y;
      return (
        gr.x >= this.def.x1 - 8 &&
        gr.x <= this.def.x2 + 8 &&
        gr.y + GARY.radius >= deckY - 12 &&
        gr.y + GARY.radius <= deckY + CORNICE.thickness + 12 &&
        gr.body.velocity.y >= -1.5
      );
    });

    if (this.state === 'intact') {
      this.body.collisionFilter.mask = 0xffffffff;
      if (riderOnSpan && !this.propped) {
        this.state = 'cracking';
        if (riderOnSpan.trialPhysics && !riderOnSpan.target) {
          riderOnSpan.say(riderOnSpan.line(LINES.crackingSnow), WIPEOUT.reactionMs, 'startled');
        }
        this.stateAt = now;
        this.pausedMs = 0;
        this.crackProgress = 0;
        this.ctx.emit({ type: 'corniceCrack', x: this.midX, y: this.def.y });
      }
      return;
    }

    if (this.state === 'cracking') {
      if (this.propped) {
        this.pausedMs += TICK_MS;
        return;
      }
      const elapsed = Math.max(0, now - this.stateAt - this.pausedMs);
      this.crackProgress = Math.min(1, elapsed / crackMs);
      this.syncBodyPose();
      if (this.crackProgress >= 1) {
        this.state = 'fallen';
        this.stateAt = now;
        this.pausedMs = 0;
        this.body.collisionFilter.mask = 0;
        this.ctx.emit({ type: 'corniceFall', x: this.midX, y: this.def.y });
      }
      return;
    }

    // Fallen state: rebuild after rebuildMs once all Garys are clear of the span so the deck never solidifies inside one.
    const fallenElapsed = Math.max(0, now - this.stateAt - this.pausedMs);
    const garyBlockingRebuild = this.ctx.garys.some(
      (gr) =>
        gr.alive &&
        gr.x >= this.def.x1 - GARY.radius &&
        gr.x <= this.def.x2 + GARY.radius &&
        gr.y + GARY.radius >= this.def.y - 10 &&
        gr.y - GARY.radius <= this.def.y + CORNICE.thickness + 10,
    );
    if (fallenElapsed >= rebuildMs && !garyBlockingRebuild) {
      this.state = 'intact';
      this.crackProgress = 0;
      this.pausedMs = 0;
      this.syncBodyPose();
      this.body.collisionFilter.mask = 0xffffffff;
    }
  }

  reset(): void {
    this.state = 'intact';
    this.crackProgress = 0;
    this.propped = false;
    this.pausedMs = 0;
    this.passed = false;
    this.syncBodyPose();
    this.body.collisionFilter.mask = 0xffffffff;
  }
}

export const CORNICE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.cornices ?? []).map((d) => new Cornice(ctx, d)),
};

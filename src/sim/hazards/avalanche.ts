import Matter from 'matter-js';
import { AVALANCHE, CAT, GARY, POWERS, TICK_MS, WIPEOUT } from '../config';
import type { AvalancheDef, Pt } from '../level';
import type { AvalancheBehavior } from '../mountains';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
} from './hazard';

export type AvalancheState = 'dormant' | 'telegraph' | 'flowing' | 'dissipated';
export type AvalancheMode = AvalancheBehavior['mode'];

export interface AvalancheMass {
  readonly body: Matter.Body;
  readonly radius: number;
  diverted: boolean;
  smashed: boolean;
}

/**
 * A bounded, world-space Avalanche with a cracking ridge telegraph and 3–4 readable,
 * divertible snow masses rolling along a powder front.
 *
 * - Never snaps to Gary or rubber-bands to catch him: follows slope energy and dissipates at `runoutX`.
 * - Never triggers on top of a respawn inside the avalanche zone.
 * - Defensive: Gust diverts snow masses; Raise Earth splits the flow and shelters Gary behind/atop a pillar.
 * - Expert: Skim the leading powder edge for a forward speed boost, or leave it behind completely!
 */
export class Avalanche implements Hazard {
  readonly kind = 'avalanche';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly lureRadius = 420;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  state: AvalancheState = 'dormant';
  /** 0..1 progress through the ridge-cracking telegraph before flow release. */
  telegraphProgress = 0;
  /** Leading horizontal coordinate of the snow front in world space. */
  frontX: number;
  /** Current flow speed of the snow front in px/tick. */
  frontSpeed = 0;
  /** Readable, individually divertible snow masses carried along the front. */
  readonly masses: AvalancheMass[] = [];
  private readonly burialByGary = new Map<Gary, number>();
  /** Highest active burial progress across alive Garys (0..1). */
  get burial(): number {
    let max = 0;
    for (const [gr, progress] of this.burialByGary) {
      if (gr.alive && progress > max) max = progress;
    }
    return max;
  }
  /** Per-Gary avalanche burial progress (0..1). */
  burialFor(g: Gary): number {
    return g.alive ? (this.burialByGary.get(g) ?? 0) : 0;
  }
  /** Sim timestamp when the wave transitioned to `'dissipated'`, for smooth runout settling visuals. */
  dissipatedAt = -Infinity;
  /** Whether the perched trigger boulder has already sheared off and impacted the snowpack during telegraph. */
  rockDropped = false;
  private stateAt = 0;
  private readonly lastSkimAtByGary = new Map<Gary, number>();
  /** Lazily evaluated on first alive tick so checkpoint respawn / startX positioning always runs first. */
  private armedChecked = false;
  /** Disarmed if Gary spawned/respawned already past triggerX so it never spawns on top of him. */
  private respawnDisarmed = false;

  private readonly behaviorOverride?: Partial<AvalancheBehavior>;

  constructor(
    private ctx: Ctx,
    readonly def: AvalancheDef,
    behavior?: Partial<AvalancheBehavior>,
  ) {
    this.lureText = def.lureText?.trim() || 'WHOA BIG SNOW!!';
    this.frontX = def.ridgeX;
    this.behaviorOverride = behavior;
  }

  /** Behavioral mode derived from explicit options or the active mountain director (`'chase'` vs `'burial'`). */
  get avalancheMode(): AvalancheMode {
    return this.behaviorOverride?.mode ?? this.ctx.avalancheBehavior?.mode ?? 'burial';
  }

  private get bridgeGapSpans(): readonly (readonly [number, number, ...number[]])[] {
    return this.behaviorOverride?.bridgeGapSpans ?? this.ctx.avalancheBehavior?.bridgeGapSpans ?? [];
  }

  private get isChaseMode(): boolean {
    return this.avalancheMode === 'chase';
  }

  // Snow pours across narrow ravines at lip height. Don't strand its leading masses on the floor.
  flowY(x: number): number {
    for (const [left, right] of this.bridgeGapSpans) {
      if (x < left || x > right) continue;
      const y = this.ctx.terrain.heightAt(left - 1);
      return y + (this.ctx.terrain.heightAt(right + 1) - y) * (x - left) / (right - left);
    }
    return this.ctx.terrain.heightAt(x);
  }

  get frontY(): number {
    return this.flowY(this.frontX);
  }

  /** Sim timestamp when the wave transitioned into `'flowing'`, for smooth emergence visuals. */
  get flowStartedAt(): number {
    return this.state === 'flowing' ? this.stateAt : -Infinity;
  }

  get gustPush(): number {
    return 1.85;
  }

  lurePoint(): Pt {
    if (this.state === 'telegraph') {
      return { x: this.frontX, y: this.frontY - 60 };
    }
    return { x: this.frontX, y: this.frontY - 36 };
  }

  alluring(): boolean {
    // Only show the moving warning cue during the ridge crack telegraph; during flow Gary runs freely!
    return !this.removed && this.state === 'telegraph';
  }

  noticeSteering(): NoticeSteering {
    // Never brake Gary during an avalanche warning!
    return { mode: 'keepMoving', speedFactor: 1.05 };
  }

  checkPassed(g: Gary): void {
    if (this.state === 'dissipated' || g.x > this.def.runoutX + 120) this.passed = true;
  }

  obsess(g: Gary): boolean {
    return this.state === 'flowing' && Math.abs(g.x - this.frontX) < 160;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (this.state === 'telegraph') return true;
    if (this.state !== 'flowing') return false;
    return g.x >= this.frontX - 180 && g.x <= this.frontX + 200;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive || this.state !== 'flowing') return false;
    return Math.abs(g.x - this.frontX) <= 85;
  }

  owns(body: Matter.Body): boolean {
    return this.masses.some((m) => !m.smashed && m.body === body);
  }

  gusted(_now: number, strength: number): void {
    if (strength >= 3.0) {
      // Mark closest non-diverted mass as diverted so Gust cleanly deflects it away from any alive Gary.
      let best: AvalancheMass | null = null;
      let bestD = Infinity;
      for (const m of this.masses) {
        if (m.smashed || m.diverted) continue;
        for (const g of this.ctx.garys) {
          if (!g.alive) continue;
          const d = Math.hypot(m.body.position.x - g.x, m.body.position.y - g.y);
          if (d < bestD) {
            best = m;
            bestD = d;
          }
        }
      }
      if (best && bestD < POWERS.gust.radius + 90) {
        best.diverted = true;
      }
    }
  }

  gustAt(_now: number, x: number, y: number, dx: number, dy: number, strength: number): void {
    if (this.state !== 'flowing' || strength < 2.6) return;
    for (const m of this.masses) {
      if (m.smashed) continue;
      if (Math.hypot(m.body.position.x - x, m.body.position.y - y) <= POWERS.gust.radius + m.radius + 20) {
        m.diverted = true;
        Matter.Body.setVelocity(m.body, {
          x: m.body.velocity.x + dx * strength * 0.65,
          y: Math.min(-4.2, m.body.velocity.y + dy * strength * 0.55 - 3.5),
        });
      }
    }
  }

  shockwave(point: Pt, radius: number): void {
    if (this.state !== 'flowing') return;
    for (const m of this.masses) {
      if (m.smashed) continue;
      if (Math.hypot(m.body.position.x - point.x, m.body.position.y - point.y) <= radius + m.radius + 60) {
        this.smashMass(m);
      }
    }
  }

  private smashMass(m: AvalancheMass): void {
    if (m.smashed) return;
    m.smashed = true;
    const px = m.body.position.x;
    const py = m.body.position.y;
    this.ctx.afterStep(() => {
      Matter.Composite.remove(this.ctx.world, m.body);
      this.ctx.emit({ type: 'snowballSmash', x: px, y: py, r: m.radius });
    });
  }

  private isGarySheltered(g: Gary): boolean {
    const gy = this.flowY(g.x);
    // High overhead flight or elevated shelf clears the ground-hugging snow front.
    if (g.y < gy - 78) return true;
    // Standing atop or immediately downwind of a raised Earth pillar splits and shelters Gary from the flow!
    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'windup' || p.h < 35) continue;
      if (g.x >= p.x - POWERS.earth.width * 0.65 && g.x <= p.x + 150) return true;
    }
    return false;
  }

  touchGary(body: Matter.Body): void {
    if (this.state !== 'flowing') return;
    const mass = this.masses.find((m) => !m.smashed && m.body === body);
    if (!mass || mass.diverted) return;
    const g = this.ctx.gary;
    if (!g.alive || g.inRespawnProtection(this.ctx.now) || this.isGarySheltered(g)) return;
    const v = body.velocity;
    if (Math.hypot(v.x, v.y) < 1.8) return;
    this.ctx.killGary(g.line(CAUSES.avalanche), 'snowballed', g);
  }

  contact(own: Matter.Body, other: Matter.Body): boolean {
    const mass = this.masses.find((m) => !m.smashed && m.body === own);
    if (!mass) return false;
    if (other.label === 'pillar' || other.label === 'godBoulder') {
      this.smashMass(mass);
      return true;
    }
    return false;
  }

  private spawnMasses(): void {
    this.clearMasses();
    const count = Math.max(2, Math.min(5, this.def.massCount ?? 3));
    for (let i = 0; i < count; i++) {
      const r = AVALANCHE.massRadius + (i % 2) * 4;
      const mx = this.frontX - i * 48;
      const my = this.flowY(mx) - r - 6 - i * 10;
      const body = Matter.Bodies.circle(mx, my, r, {
        density: 0.0024,
        friction: 0.02,
        frictionAir: 0.004,
        restitution: 0.25,
        label: 'avalancheMass',
        collisionFilter: { category: CAT.boulder, mask: this.isChaseMode ? 0xffffffff & ~CAT.gary : 0xffffffff, group: 0 },
      });
      Matter.Body.setVelocity(body, { x: this.frontSpeed * 1.05, y: -0.8 });
      Matter.Composite.add(this.ctx.world, body);
      this.masses.push({ body, radius: r, diverted: false, smashed: false });
    }
  }

  private clearMasses(): void {
    for (const m of this.masses) {
      if (!m.smashed) Matter.Composite.remove(this.ctx.world, m.body);
    }
    this.masses.length = 0;
  }

  update(now: number): void {
    if (this.removed) return;

    if (this.state === 'dormant') {
      if (!this.armedChecked && this.ctx.garys.some((gr) => gr.alive)) {
        this.armedChecked = true;
        if (!this.isChaseMode && this.ctx.garys.every((gr) => !gr.alive || gr.x >= this.def.triggerX - 40)) {
          this.respawnDisarmed = true;
          return;
        }
      }
      if (this.respawnDisarmed) return;
      const triggerGary = this.ctx.garys.find(
        (gr) => gr.alive && !gr.inRespawnProtection(now) && gr.x >= this.def.triggerX && gr.x < this.def.runoutX - 100,
      );
      if (triggerGary) {
        this.state = 'telegraph';
        this.stateAt = now;
        this.telegraphProgress = 0;
        this.frontX = this.isChaseMode ? Math.max(this.def.ridgeX, triggerGary.x - 430) : this.def.ridgeX;
        if (triggerGary.trialPhysics && !triggerGary.target) triggerGary.say(triggerGary.line(LINES.lure.avalanche!), AVALANCHE.telegraphMs, 'lure');
        this.ctx.emit({ type: 'avalancheCrack', x: this.frontX, y: this.frontY });
        this.ctx.message('The ridge cracks! Outrun or divert the avalanche!');
      }
      return;
    }

    if (this.state === 'telegraph') {
      if (this.ctx.powers.isPointInChrono(this.frontX, this.frontY - 40)) {
        this.stateAt += TICK_MS;
        return;
      }
      this.telegraphProgress = Math.min(1, (now - this.stateAt) / Math.max(1200, AVALANCHE.telegraphMs));
      if (!this.rockDropped && this.telegraphProgress >= 0.52) {
        this.rockDropped = true;
        this.ctx.emit({
          type: 'resortBeat',
          kind: 'avalancheRockDrop',
          x: this.frontX + 52,
          y: this.flowY(this.frontX + 52),
        });
      }
      if (this.telegraphProgress >= 1) {
        this.state = 'flowing';
        this.stateAt = now;
        this.frontSpeed = this.def.speed ?? AVALANCHE.baseSpeed;
        this.spawnMasses();
      }
      return;
    }

    if (this.state === 'flowing') {
      if (this.ctx.powers.isPointInChrono(this.frontX, this.frontY - 35)) return;

      // World-space flow driven purely by terrain slope (never rubber-bands to Gary).
      const slope = this.isChaseMode
        ? Math.atan2(this.flowY(this.frontX + 10) - this.flowY(this.frontX - 10), 20)
        : this.ctx.terrain.slopeAt(this.frontX);
      const sinSlope = Math.sin(slope); // >0 = downhill right
      const base = this.def.speed ?? AVALANCHE.baseSpeed;
      if (sinSlope > 0.05) {
        const target = base + sinSlope * AVALANCHE.slopeGain;
        this.frontSpeed = Math.min(target, this.frontSpeed + 0.08);
      } else {
        // Loses energy on flat/uphill terrain and approaches runout naturally.
        this.frontSpeed = Math.max(0, this.frontSpeed - AVALANCHE.uphillDrain - Math.max(0, -sinSlope) * 0.06);
      }

      if (this.isChaseMode) this.frontSpeed = Math.max(base * .9, this.frontSpeed);

      // Earth pillars standing in the flow split and slow the leading edge slightly.
      const splitByPillar = this.ctx.powers.pillars.some(
        (p) => p.phase !== 'windup' && p.h > 30 && Math.abs(p.x - this.frontX) < 42,
      );
      const stepVx = splitByPillar ? this.frontSpeed * 0.55 : this.frontSpeed;
      this.frontX += stepVx;

      // Guide non-diverted snow masses smoothly with the wave front.
      for (let i = 0; i < this.masses.length; i++) {
        const m = this.masses[i];
        if (m.smashed || m.diverted) continue;
        if (this.ctx.powers.isBodyChronoFrozen(m.body)) continue;
        const desiredX = this.frontX - i * 42;
        if (this.isChaseMode && m.body.position.y > this.flowY(desiredX) - m.radius + 6) {
          Matter.Body.setPosition(m.body, { x: desiredX, y: this.flowY(desiredX) - m.radius - 4 });
          Matter.Body.setVelocity(m.body, { x: stepVx, y: -1 });
        }
        const delta = desiredX - m.body.position.x;
        const vx = Math.max(1.2, Math.min(stepVx + 2.4, stepVx + delta * 0.04));
        Matter.Body.setVelocity(m.body, { x: vx, y: m.body.velocity.y });
      }

      for (const gr of this.ctx.garys) {
        // Expert Avalanche Skim: riding right along the leading powder wave near the snow surface grants a forward push!
        const lastSkimAt = this.lastSkimAtByGary.get(gr) ?? -1e9;
        if (
          gr.alive &&
          !gr.inRespawnProtection(now) &&
          now - lastSkimAt >= 900 &&
          gr.x >= this.frontX - 14 &&
          gr.x <= this.frontX + AVALANCHE.skimWindowPx &&
          gr.y >= this.frontY - 95 &&
          gr.body.velocity.x >= 2.2
        ) {
          this.lastSkimAtByGary.set(gr, now);
          const nextVx = Math.min(GARY.maxGroundSpeed, gr.body.velocity.x + AVALANCHE.skimPushVx);
          Matter.Body.setVelocity(gr.body, { x: nextVx, y: Math.min(gr.body.velocity.y, -2.0) });
          gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 260);
          gr.say(gr.line(LINES.avalancheSkim), 950, 'thanks');
          this.ctx.boostZeal(0.14);
        }

        // Core burial check if Gary gets engulfed behind the unsheltered front without diverting/escaping.
        if (
          gr.alive &&
          !gr.inRespawnProtection(now) &&
          !this.isChaseMode && !this.isGarySheltered(gr) &&
          gr.x < this.frontX - 48 &&
          gr.x > this.frontX - 170 &&
          this.masses.some((m) => !m.smashed && !m.diverted)
        ) {
          this.ctx.killGary(gr.line(CAUSES.avalanche), 'snowballed', gr);
        }
      }

      // The chase wave carries each caught Gary along its face. A jump or a pillar breaks contact.
      if (this.isChaseMode) {
        const hasActiveMass = this.masses.some((m) => !m.diverted && !m.smashed);
        for (const gr of this.ctx.garys) {
          if (!gr.alive || gr.inRespawnProtection(now)) {
            this.burialByGary.delete(gr);
            continue;
          }
          const prev = this.burialByGary.get(gr) ?? 0;
          const caught =
            gr.x < this.frontX - 10 &&
            (prev > 0 || gr.x > this.frontX - 90) &&
            !this.isGarySheltered(gr) &&
            hasActiveMass;
          if (caught) {
            if (prev === 0) {
              gr.say('PULL ME OUT!!', WIPEOUT.burialMs, 'startled');
              this.ctx.message('Gust up! Pull Gary out of the avalanche!');
            }
            const next = prev + TICK_MS / WIPEOUT.burialMs;
            this.burialByGary.set(gr, next);
            const carry = stepVx + (this.frontX - 45 - gr.x) * 0.1;
            Matter.Body.setVelocity(gr.body, { x: Math.max(carry, gr.body.velocity.x), y: gr.body.velocity.y });
            if (next >= 1) {
              this.burialByGary.delete(gr);
              this.ctx.killGary(gr.line(CAUSES.avalanche), 'snowballed', gr);
            }
          } else {
            this.burialByGary.delete(gr);
          }
        }
      }

      if (this.frontX >= this.def.runoutX || this.frontSpeed <= 0.35) {
        const runoutX = this.frontX;
        const runoutY = this.flowY(runoutX);
        this.burialByGary.clear();
        this.state = 'dissipated';
        this.dissipatedAt = now;
        this.passed = true;
        this.clearMasses();
        this.ctx.emit({ type: 'resortBeat', kind: 'avalancheRunout', x: runoutX, y: runoutY });
        if (this.isChaseMode) {
          for (const gr of this.ctx.garys) {
            if (gr.alive && gr.x >= this.def.runoutX - 180) {
              gr.say('take that, snow!', 1200, 'thanks');
            }
          }
        }
      }
    }
  }

  reset(): void {
    this.burialByGary.clear();
    this.dissipatedAt = -Infinity;
    this.rockDropped = false;
    this.clearMasses();
    this.state = 'dormant';
    this.telegraphProgress = 0;
    this.frontX = this.def.ridgeX;
    this.frontSpeed = 0;
    this.passed = false;
    this.ignoredUntil = 0;
    this.lastSkimAtByGary.clear();
    // Re-evaluate lazily on next alive tick after Sim places Gary at checkpoint/startX.
    this.armedChecked = false;
    this.respawnDisarmed = false;
  }
}

export const AVALANCHE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.avalanches ?? []).map((d) => new Avalanche(ctx, d)),
};

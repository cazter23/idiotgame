import Matter from 'matter-js';
import { BOULDERS, CAT, CHALLENGE, GARY, ICE, POWERS, RAGDOLL, SKILL, SYNERGY, TICK_MS, WIND } from '../config';
import type { BoulderZoneDef, Pt } from '../level';
import type { Gary } from '../gary';
import type { PlayerSlot } from '../coop';
import { CAUSES } from '../lines';
import { awardSynergy, bankFrozenFromBoulder, resolvePillarBoulderHit } from '../synergies';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ProjectileSmashTarget,
  type RagdollLaunch,
  type Spawner,
  type SynergyProjectile,
} from './hazard';

const isRock = (o: Matter.Body) => o.label === 'boulder' || o.label === 'godBoulder';

/**
 * A boulder rolling down a slope ("BALL!!"), or a rock you dropped from the sky (`godMade`). Either one
 * flattens him if it's coming at him fast enough; slow ones just shove. A rock from the sky smashes a boulder it
 * hits hard, and a boulder smashes on your pillars.
 */
export class RollingBoulder implements Hazard {
  readonly kind = 'boulder';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return BOULDERS.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;
  private born: number;
  private landedAt = -1;
  private restingSince: number | null = null;
  /** Already due to break up after this physics step. */
  private smashing = false;
  /** True once a god power has deflected this boulder: physical danger remains, fascination will not replay. */
  fascinationSpent = false;
  /** Last time a rising pillar ricocheted this boulder uphill. */
  private lastRicochetAt = -1e9;
  /** Level-relative safety floor below the deepest terrain vertex (matches world.ts). */
  private readonly killY: number;

  constructor(
    private ctx: Ctx,
    x: number,
    y: number,
    readonly radius: number,
    readonly godMade: boolean,
    density = BOULDERS.density,
    lureText?: string,
    private readonly launchDir: 1 | -1 = -1,
    readonly actor?: PlayerSlot,
  ) {
    this.lureText = lureText?.trim() || 'BALL!!';
    this.born = ctx.now;
    const surface = ctx.terrain.surface;
    const maxSurfaceY = surface.reduce((max, p) => Math.max(max, p.y), surface[0]?.y ?? 3000);
    this.killY = maxSurfaceY + 600;
    this.body = Matter.Bodies.circle(x, y, radius, {
      density,
      friction: 0.05,
      frictionAir: 0.002,
      restitution: 0.15,
      label: godMade ? 'godBoulder' : 'boulder',
      // Pass cleanly through jump-through one-way High Roads so Sky Boulders hit ground threats below and ricochets never snag undersides.
      collisionFilter: { category: CAT.boulder, mask: 0xffffffff & ~CAT.oneWay, group: 0 },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  get x() {
    return this.body.position.x;
  }

  get speed() {
    return Math.hypot(this.body.velocity.x, this.body.velocity.y);
  }

  /** True once a Sky Boulder has already landed, started smashing, or been removed (prevents double-banking). */
  get isSpent(): boolean {
    return this.removed || this.smashing || (this.godMade && this.landedAt >= 0);
  }

  /** Moving fast enough to flatten him. A boulder at rest is just a rock (and loses its halo). */
  get lethal() {
    return !this.removed && !this.ctx.powers.isBodyChronoFrozen(this.body) && this.speed > BOULDERS.lethalSpeed;
  }

  get gustPush() {
    // Boulders get extra push, so the wind is a real answer to one.
    return POWERS.gust.boulderPush;
  }

  getAmbientForceBody(): Matter.Body | null {
    return this.body;
  }

  onCrosswind(zone: { readonly x1: number; readonly x2: number }, dir: -1 | 1, strength: number): void {
    if (WIND.boulderForce <= 0) return;
    const bx = this.body.position.x;
    if (bx >= zone.x1 && bx <= zone.x2) {
      Matter.Body.applyForce(this.body, this.body.position, { x: dir * WIND.boulderForce * strength, y: 0 });
    }
  }

  getSynergyProjectile(): SynergyProjectile {
    return {
      body: this.body,
      radius: this.radius,
      chronoFreezable: !this.godMade,
      wreckingEligible: true,
      ...(this.godMade ? { setupActor: this.actor } : {}),
    };
  }

  getProjectileSmashTarget(): ProjectileSmashTarget {
    return {
      x: this.body.position.x,
      y: this.body.position.y,
      radius: this.radius + 10,
      onHit: () => this.smash(),
    };
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring() {
    // Once it's rolled past him or been deflected by a god power, he won't restart the fascination joke.
    const approaching = this.launchDir === 1 ? this.x < this.ctx.gary.x + 40 : this.x > this.ctx.gary.x - 40;
    return (
      !this.removed &&
      !this.fascinationSpent &&
      !this.ctx.powers.isBodyChronoFrozen(this.body) &&
      this.speed > BOULDERS.chaseMinSpeed &&
      approaching
    );
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'stop' };
  }

  gusted(_now: number, strength: number) {
    if (strength >= 2.2) {
      this.fascinationSpent = true;
      for (const g of this.ctx.garys) {
        if (g.target === this) {
          g.target = null;
          if (g.state === 'notice' || g.state === 'obsess') {
            g.setState('wander', this.ctx.now);
          }
        }
      }
    }
  }

  checkPassed(g: Gary) {
    if (this.launchDir === 1) {
      if (this.x > g.x + 80) this.passed = true;
    } else {
      if (this.x < g.x - 80) this.passed = true;
    }
  }

  obsess(g: Gary): boolean {
    return Math.hypot(g.x - this.x, g.y - this.body.position.y) < this.radius + BOULDERS.dangerDistance;
  }

  /** Rolling at him and about to arrive, whether or not he's interested in it. */
  threatens(g: Gary): boolean {
    if (this.godMade || this.removed || !g.alive) return false;
    const dx = g.x - this.x;
    const dy = g.y - this.body.position.y;
    const d = Math.hypot(dx, dy) || 1;
    const v = this.body.velocity;
    const closing = (v.x * dx + v.y * dy) / d;
    if (closing < BOULDERS.chaseMinSpeed) return false;
    const gap = d - this.radius - GARY.radius;
    return gap < (closing * BOULDERS.dangerMs) / TICK_MS;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    const v = this.body.velocity;
    if (Math.hypot(v.x, v.y) < BOULDERS.lethalSpeed) return false;
    const dx = g.x - this.body.position.x;
    if (v.x * dx <= 0) return false;
    const gap = Math.max(0, Math.abs(dx) - this.radius - GARY.radius);
    const etaMs = gap / ((Math.abs(v.x) / TICK_MS) || Infinity);
    return etaMs <= SKILL.clutchBoulderMs;
  }

  update(now: number) {
    if (this.removed) return;
    if (this.ctx.powers.isBodyChronoFrozen(this.body)) {
      this.born += TICK_MS;
      this.restingSince = null;
      return;
    }
    if (now - this.born > BOULDERS.lifetimeMs || this.body.position.y > this.killY) {
      this.destroy();
      return;
    }
    const onIce = this.ctx.terrain.isIceAt(this.x);
    this.body.friction = onIce ? ICE.boulderFriction : 0.05;
    this.body.frictionStatic = onIce ? 0 : 0.5;
    this.body.frictionAir = onIce ? 0.0004 : 0.002;
    if (!this.godMade && this.ctx.level.boulderCatches?.length) {
      const inCatch = this.ctx.level.boulderCatches.some((c) => this.x >= c.x1 && this.x <= c.x2);
      if (inCatch && this.body.position.y + this.radius >= this.ctx.terrain.heightAt(this.x) - 24) {
        Matter.Body.setVelocity(this.body, {
          x: this.body.velocity.x * BOULDERS.catchDrag,
          y: this.body.velocity.y,
        });
      }
    }
    if (this.speed > BOULDERS.restSpeed) this.restingSince = null;
    else if (this.restingSince === null) this.restingSince = now;
    else if (now - this.restingSince > BOULDERS.crumbleMs) this.smash();
    // If a previously deflected boulder truly returns at lethal speed, show a brief incoming warning without re-obsessing.
    for (const g of this.ctx.garys) {
      if (this.fascinationSpent && this.threatens(g)) {
        g.warnIncoming(now);
      }
      // Upright capsule check catches boulders hitting Gary's upper torso/head (above his foot circle).
      if (
        g.alive &&
        !g.inRespawnProtection(now) &&
        this.speed > BOULDERS.lethalSpeed &&
        g.distToCapsule(this.x, this.body.position.y) <= this.radius + GARY.radius * 0.78
      ) {
        this.touchGaryFor(this.body, false, g);
      }
    }
  }

  /** Break up into gravel (a puff for the renderer) once this physics step is over. */
  smash() {
    if (this.removed || this.smashing) return;
    this.smashing = true;
    this.ctx.afterStep(() => {
      this.smashing = false;
      if (this.removed) return;
      this.ctx.emit({ type: 'boulderSmash', x: this.x, y: this.body.position.y, r: this.radius });
      this.destroy();
    });
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  touchGary(body: Matter.Body, started: boolean) {
    this.touchGaryFor(body, started, this.ctx.gary);
  }

  private touchGaryFor(body: Matter.Body, started: boolean, g: Gary) {
    if (this.ctx.powers.isBodyChronoFrozen(body)) return;
    const now = this.ctx.now;
    if (!g.alive || g.inRespawnProtection(now)) return;
    // A boulder lying still is just a rock: bumping or hopping into it doesn't hurt (or count as your doing).
    const v = body.velocity;
    if (Math.hypot(v.x, v.y) <= BOULDERS.restSpeed) return;
    if (this.godMade) {
      g.lastGodTouchActor = this.actor ?? 1;
      this.ctx.notePowerContact?.(this.actor, now, g, 'boulder');
      if (started) {
        g.lastGodTouchAt = now;
        g.lastGodTouchKind = 'boulder';
      }
    }
    // What kills him is how fast the boulder itself is coming at him, checked for as long as they touch.
    // So it's the same whether he's standing still or running at it, and a boulder that picks up speed
    // while leaning on him still gets him. Slower ones just shove him about.
    const dx = g.x - body.position.x;
    const dy = g.y - body.position.y;
    const closing = (v.x * dx + v.y * dy) / (Math.hypot(dx, dy) || 1);
    if (closing > BOULDERS.lethalSpeed) {
      const chasing = g.target === this;
      if (this.godMade) this.ctx.killGary(g.line(CAUSES.yours.smite), 'smitten', g);
      else this.ctx.killGary(g.line(chasing ? CAUSES.caught : CAUSES.flattened), 'flattened', g);
    }
  }

  shockwave(point: Pt, radius: number) {
    const distance = Math.hypot(this.x - point.x, this.body.position.y - point.y);
    if (!this.godMade && distance <= radius + this.radius + BOULDERS.smashReach) {
      if (this.ctx.powers.isBodyChronoFrozen(this.body)) {
        bankFrozenFromBoulder(this.ctx, this.body, point.x, point.y);
        return;
      }
      this.ctx.emit({
        type: 'hazardCounter',
        hazard: 'boulder',
        hazardId: this.id,
        power: 'boulder',
        outcome: 'smash',
        x: this.x,
        y: this.body.position.y,
      });
      this.smash();
    }
  }

  land(extraRadius = 0, skipShockwaveBody?: Matter.Body) {
    // The same impact can touch several rocks or terrain slabs in one physics step; a god boulder bursts once.
    if (this.landedAt === this.ctx.now || (this.godMade && this.landedAt >= 0)) return;
    this.landedAt = this.ctx.now;
    const point = this.lurePoint();
    this.ctx.emit({ type: 'boulderLanded', ...point, god: this.godMade, ...(this.actor ? { actor: this.actor } : {}) });
    if (!this.godMade) return;
    for (const h of this.ctx.hazards) {
      if (h === this || h.removed) continue;
      if (skipShockwaveBody && h.owns?.(skipShockwaveBody)) continue;
      h.shockwave?.(point, this.radius + extraRadius);
    }
    for (const g of this.ctx.garys) {
      if (g.alive && Math.abs(point.x - g.x) < 160) g.react('boulder', this.ctx.now);
    }
  }

  contact(own: Matter.Body, other: Matter.Body) {
    const ctx = this.ctx;
    // A Sky Boulder hitting a Chrono-frozen projectile banks kinetic velocity once without destroying it mid-stasis!
    if (this.godMade && ctx.powers.isBodyChronoFrozen(other)) {
      if (!this.isSpent) {
        bankFrozenFromBoulder(ctx, other, own.position.x, own.position.y);
        this.land(0, other);
        this.smash();
      }
      return true;
    }
    if (ctx.powers.isBodyChronoFrozen(own)) {
      if (other.label === 'godBoulder') {
        const rock = ctx.hazardFor(other);
        if (rock instanceof RollingBoulder && !rock.isSpent) {
          bankFrozenFromBoulder(ctx, own, other.position.x, other.position.y);
          rock.land(0, own);
          rock.smash();
        }
        return true;
      }
      return false;
    }
    // Slamming into one of your pillars breaks it, so a wall is a whole answer, not a pile-up. The pillar has
    // done its job and sinks straight away, so Gary isn't left waiting behind it. A rising pillar instead
    // ricochets a rolling boulder cleanly uphill and stays standing.
    if (other.label === 'pillar') {
      resolvePillarBoulderHit(ctx, own, other, {
        allowRicochet: !this.godMade,
        lastRicochetAt: this.lastRicochetAt,
        smashSpeed: BOULDERS.smashSpeed,
        ricochetLabel: 'Boulder Ricochet',
        onRicochet: (now) => {
          this.lastRicochetAt = now;
          this.fascinationSpent = true;
          ctx.emit({
            type: 'hazardCounter',
            hazard: 'boulder',
            hazardId: this.id,
            power: 'earth',
            outcome: 'ricochet',
            x: own.position.x,
            y: own.position.y,
          });
        },
        onSmash: () => {
          if (!this.godMade) {
            ctx.emit({
              type: 'hazardCounter',
              hazard: 'boulder',
              hazardId: this.id,
              power: 'earth',
              outcome: 'block',
              x: own.position.x,
              y: own.position.y,
            });
          }
          this.smash();
        },
      });
      return true;
    }
    // A rock from the sky hitting another boulder hard smashes both: how you clear a slope. A boulder
    // already ricocheted uphill off a rising pillar shatters another rolling boulder the same way.
    if (isRock(other)) {
      const rock = ctx.hazardFor(other);
      const otherBoulder = rock instanceof RollingBoulder ? rock : null;
      const godPair = this.godMade || other.label === 'godBoulder';
      const ricochetPair =
        otherBoulder !== null && !this.godMade && !otherBoulder.godMade && (this.lastRicochetAt > 0 || otherBoulder.lastRicochetAt > 0);
      if ((godPair || ricochetPair) && otherBoulder && !this.smashing && !otherBoulder.smashing) {
        const rel = Math.hypot(own.velocity.x - other.velocity.x, own.velocity.y - other.velocity.y);
        if (rel > BOULDERS.smashSpeed) {
          const godRock = this.godMade ? this : otherBoulder;
          const naturalRock = this.godMade ? otherBoulder : this;
          const bullseye = godPair && this.godMade !== otherBoulder.godMade && godRock.landedAt < 0;
          if (godPair && this.godMade !== otherBoulder.godMade) {
            ctx.emit({
              type: 'hazardCounter',
              hazard: 'boulder',
              hazardId: naturalRock.id,
              power: 'boulder',
              outcome: bullseye ? 'bullseye' : 'smash',
              x: naturalRock.x,
              y: naturalRock.body.position.y,
            });
          }
          this.smash();
          if (bullseye) godRock.land(SYNERGY.bullseyeShockBonus);
          else if (godPair) godRock.land();
          otherBoulder.smash();
          if (bullseye) {
            const midX = (own.position.x + other.position.x) / 2;
            const midY = (own.position.y + other.position.y) / 2;
            awardSynergy(ctx, 'bullseye', midX, midY, SYNERGY.bullseyeRefund, 'Bullseye');
          }
          return true;
        }
      }
    }
    // Spooks bears (and anything else that minds being hit), and thumps when it lands.
    const rel = Math.hypot(own.velocity.x - other.velocity.x, own.velocity.y - other.velocity.y);
    ctx.hazardFor(other)?.struck?.(ctx.now, own.position.x, rel);
    const directCreatureImpact = this.godMade && (other.label === 'goat' || other.label === 'bear');
    if ((other.isStatic || directCreatureImpact) && rel > 6) this.land();
    return false;
  }

  destroy() {
    if (this.removed) return;
    this.removed = true;
    this.ctx.powers.forgetFrozenBody(this.body);
    Matter.Composite.remove(this.ctx.world, this.body);
  }

  reset() {
    this.destroy();
  }
}

/** A rock from the sky: your boulder power, dropped at (x, y). */
export function skyRock(ctx: Ctx, x: number, y: number, actor?: PlayerSlot) {
  const { clumsyGod } = ctx.modifiers;
  const density = POWERS.boulder.density * (clumsyGod ? CHALLENGE.massFactor : 1);
  const b = new RollingBoulder(ctx, x, y, POWERS.boulder.radius, true, density, undefined, -1, actor);
  Matter.Body.setVelocity(b.body, { x: 0, y: POWERS.boulder.dropSpeed * (clumsyGod ? CHALLENGE.speedFactor : 1) });
  return b;
}

/** The top of a boulder slope: rolls boulders down at Gary while he's on it. */
export class BoulderZone implements Spawner {
  private nextAt = 0;
  private wasInside = false;
  private spawned = 0;
  private lastTriggerSpawnAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: BoulderZoneDef,
  ) {}

  get triggerId(): string | undefined { return this.def.id; }

  onTrigger(now: number): void {
    this.triggerSpawn(now);
  }

  /** Immediately launch a rolling boulder on external triggerPad activation (with anti-spam cooldown). */
  triggerSpawn(now: number) {
    if (now - this.lastTriggerSpawnAt < 400) return;
    this.lastTriggerSpawnAt = now;
    this.spawnBoulder(now);
  }

  private spawnBoulder(now: number) {
    const midX = (this.def.fromX + this.def.toX) * 0.5;
    const spawnOnLeft = this.def.spawn.x < midX;
    const r = BOULDERS.minRadius + Math.floor(this.ctx.random() * (Math.max(BOULDERS.minRadius, BOULDERS.maxRadius) - BOULDERS.minRadius + 1));
    const spawnX = this.def.spawn.x + (this.ctx.random() - 0.5) * 40;
    const spawnY = this.def.spawn.y - r;
    const launchDir: 1 | -1 = spawnOnLeft ? 1 : -1;
    const b = new RollingBoulder(this.ctx, spawnX, spawnY, r, false, BOULDERS.density, this.def.lureText, launchDir);
    const launchSpeed = this.def.rollSpeed ?? BOULDERS.rollSpeed;
    Matter.Body.setVelocity(b.body, { x: launchDir * launchSpeed, y: 0 });
    this.ctx.addHazard(b);
    this.ctx.emit({ type: 'boulderSpawn', x: spawnX, y: spawnY, r });
    this.spawned++;
    this.nextAt = now + this.def.minGapMs + this.ctx.random() * (this.def.maxGapMs - this.def.minGapMs);
  }

  update(now: number) {
    const midX = (this.def.fromX + this.def.toX) * 0.5;
    const spawnOnLeft = this.def.spawn.x < midX;
    // Keep spawnClearance away from Gary so boulders never drop right on top of him.
    const low = spawnOnLeft ? Math.max(this.def.fromX, this.def.spawn.x + BOULDERS.spawnClearance) : this.def.fromX;
    const top = spawnOnLeft ? this.def.toX : Math.min(this.def.toX, this.def.spawn.x - BOULDERS.spawnClearance);
    const inside = this.ctx.garys.some((g) => g.state !== 'dead' && g.x > low && g.x < top);
    const cap = this.def.maxSpawns ?? BOULDERS.defaultMaxSpawns;
    if (inside && !this.wasInside) {
      this.nextAt = now + (this.def.firstDelayMs ?? BOULDERS.firstDelayMs);
      if (this.spawned < cap) this.ctx.message('Rumbling from up the slope...');
    }
    this.wasInside = inside;
    if (!inside || now < this.nextAt || this.spawned >= cap) return;
    this.spawnBoulder(now);
  }

  /** Exhaust remaining spawns for the current pass (e.g. when a quarry boulder stack is shattered early). */
  disarm() {
    this.spawned = this.def.maxSpawns ?? BOULDERS.defaultMaxSpawns;
  }

  reset() {
    this.wasInside = false;
    this.spawned = 0;
    this.lastTriggerSpawnAt = -1e9;
  }
}

// Pancake: frozen flat where he stood (the renderer squashes him), then boing.
// Arms and legs out, so he's a starfish when the renderer turns him to face you.
const pancake: RagdollLaunch = ({ spawn, pose }) => {
  spawn.vel = { x: 0, y: 0 };
  spawn.holdMs = RAGDOLL.pancakeMs;
  spawn.ignore = CAT.boulder;
  spawn.ignoreMs = RAGDOLL.pancakeMs + 300;
  Object.assign(pose, { shL: -1.1, elL: 0, shR: 1.1, elR: 0, hipL: -0.35, knL: 0, hipR: 0.35, knR: 0 });
  return { lost: 'boot' };
};

export const BOULDER_TYPE: HazardType = {
  spawnersFromLevel: (ctx, level) => level.boulderZones.map((d) => new BoulderZone(ctx, d)),
  deaths: { flattened: pancake, smitten: pancake },
};

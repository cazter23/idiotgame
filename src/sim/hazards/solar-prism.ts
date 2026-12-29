import type Matter from 'matter-js';
import { GARY, POWERS, SOLAR_PRISM, SYNERGY, TICK_MS } from '../config';
import type { Pt, SolarPrismDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type NoticeSteering, type ObsessSteering } from './hazard';

/** Ray (ox, oy) + t*(dx, dy) vs segment (ax, ay)-(bx, by). Returns t >= 0 or Infinity. */
export function raySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const sx = bx - ax;
  const sy = by - ay;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-6) return Infinity;
  const qx = ax - ox;
  const qy = ay - oy;
  const t = (qx * sy - qy * sx) / denom;
  const u = (qx * dy - qy * dx) / denom;
  if (t >= 0 && u >= 0 && u <= 1) return t;
  return Infinity;
}

/** Ray (ox, oy) + t*(dx, dy) vs AABB [minX, maxX] x [minY, maxY]. Returns entry t >= 0 or Infinity. */
export function rayAabb(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): number {
  let tmin = -Infinity;
  let tmax = Infinity;

  if (Math.abs(dx) < 1e-7) {
    if (ox < minX || ox > maxX) return Infinity;
  } else {
    let t1 = (minX - ox) / dx;
    let t2 = (maxX - ox) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }

  if (Math.abs(dy) < 1e-7) {
    if (oy < minY || oy > maxY) return Infinity;
  } else {
    let t1 = (minY - oy) / dy;
    let t2 = (maxY - oy) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }

  if (tmax < 0 || tmin > tmax) return Infinity;
  return tmin >= 0 ? tmin : tmax;
}

/** Ray (ox, oy) + t*(dx, dy) vs oriented box centered at (cx, cy), rotated by `angle`, half-extents (hw, hh). */
export function rayObb(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  angle: number,
  hw: number,
  hh: number,
  halfBeam = 0,
): number {
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  const rx = ox - cx;
  const ry = oy - cy;
  const lox = rx * c - ry * s;
  const loy = rx * s + ry * c;
  const ldx = dx * c - dy * s;
  const ldy = dx * s + dy * c;
  if (!halfBeam) return rayAabb(lox, loy, ldx, ldy, -hw, -hh, hw, hh);

  // Sweep the entire flat beam tip. Project it onto the two box axes,
  // then clip against the box extent along the beam to reject padded corners.
  const w = hw + halfBeam * Math.abs(ldy);
  const h = hh + halfBeam * Math.abs(ldx);
  const entry = rayAabb(lox, loy, ldx, ldy, -w, -h, w, h);
  const center = -(lox * ldx + loy * ldy);
  const extent = hw * Math.abs(ldx) + hh * Math.abs(ldy);
  return entry <= center + extent ? Math.max(entry, center - extent) : Infinity;
}

/** Ray (ox, oy) + t*(dx, dy) vs circle (cx, cy, r). Returns entry t >= 0 or Infinity. */
export function rayCircle(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  r: number,
): number {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return Infinity;
  const root = Math.sqrt(disc);
  const t1 = (-b - root) / 2;
  if (t1 >= 0) return t1;
  const t2 = (-b + root) / 2;
  return t2 >= 0 ? t2 : Infinity;
}

/**
 * Ancient rotating Solar Prism emitting a sweeping raycast sun-laser beam.
 * - Terrain, solid platforms, MovingPlatforms, Earth Pillars, Sky Boulders, and Chrono-frozen bodies
 *   physically clip the beam, casting a genuine safe shadow pocket behind the occluder!
 * - Sheltering Gary inside a power-cast shadow awards the ECLIPSE! synergy.
 * - Sustained exposure (~280 ms sizzle grace) scorches Gary ('scorched' DeathKind).
 * - Chrono Bubble freezes the prism's sweep angle dead in place.
 */
export class SolarPrism implements Hazard {
  readonly kind = 'solarPrism';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly lureRadius = 260;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly range: number;
  readonly periodMs: number;
  readonly phaseOffsetMs: number;

  /** Current sweep angle in radians (0 = right, PI/2 = down, PI = left). */
  angle: number;
  /** End point of the physically clipped laser beam. */
  beamEndX: number;
  beamEndY: number;
  /** Clipped beam length in px. */
  beamLength: number;
  /** True when the beam hit an occluder shorter than `range`. */
  occluded = false;
  /** A rotating shield, rather than the terrain, stopped this beam. */
  shielded = false;
  /** First solid surface behind the shield, for the cast shadow. */
  shadowEnd = 0;
  /** True when the closest occluder is a player power (Earth pillar, Sky Boulder, or Chrono-frozen body). */
  occludedByPower = false;
  /** True while the prism crystal's sweep is frozen inside an active Chrono Bubble. */
  frozen = false;
  /** True while Gary has stopped inside the warm beam spotlight to sunbathe. */
  sunbathingGary = false;

  private pausedMs = 0;
  private lastEclipseAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: SolarPrismDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh free tan!!';
    this.range = Math.max(120, def.range ?? SOLAR_PRISM.range);
    this.periodMs = Math.max(1800, def.periodMs ?? SOLAR_PRISM.periodMs);
    this.phaseOffsetMs = def.phaseOffsetMs ?? 0;
    this.angle = this.sampleAngle(0);
    this.beamLength = this.range;
    this.beamEndX = def.x + Math.cos(this.angle) * this.range;
    this.beamEndY = def.y + Math.sin(this.angle) * this.range;
    this.computeBeam();
  }

  private sampleAngle(elapsedMs: number): number {
    const phase = ((elapsedMs + this.phaseOffsetMs) / this.periodMs) * Math.PI * 2;
    const u = 0.5 - 0.5 * Math.cos(phase);
    return this.def.minAngle + (this.def.maxAngle - this.def.minAngle) * u;
  }

  lurePoint(): Pt {
    const reach = Math.min(this.beamLength, 170);
    return {
      x: this.def.x + Math.cos(this.angle) * reach,
      y: this.def.y + Math.sin(this.angle) * reach,
    };
  }

  alluring(): boolean {
    return !this.removed && !this.frozen && !this.occludedByPower;
  }

  checkPassed(g: Gary): void {
    const maxX = this.def.x + this.range * 0.65;
    if (g.x > maxX + 120) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    // Follows the reflection while running; only stops to tan if caught inside the spotlight.
    return { mode: 'keepMoving', speedFactor: 0.85 };
  }

  obsessSteering(g: Gary, now: number): ObsessSteering {
    if (this.occludedByPower) {
      if (this.sunbathingGary) {
        this.sunbathingGary = false;
        g.loseInterest(now, g.line(LINES.solarShade), 2400, 'aww');
      }
      return { mode: 'default' };
    }
    const inSpotlight = this.distToGary(g) <= SOLAR_PRISM.beamHalfWidth + GARY.radius + 16;
    if (inSpotlight) {
      this.sunbathingGary = true;
      return { mode: 'stop', act: 'sunbathe' };
    }
    this.sunbathingGary = false;
    return { mode: 'walkTo', x: this.beamEndX, act: 'none' };
  }

  obsess(g: Gary): boolean {
    if (this.occludedByPower) return false;
    return this.distToGary(g) <= SOLAR_PRISM.dangerDistance;
  }

  private distToGary(g: Gary): number {
    if (this.shielded) {
      // A round distance-to-segment cap would burn Gary through thin stone.
      const seg = g.hitSegment();
      const dx = Math.cos(this.angle), dy = Math.sin(this.angle);
      const nearY = dy >= 0 ? seg.topY : seg.bottomY;
      if ((seg.x - this.beamEndX) * dx + (nearY - this.beamEndY) * dy > seg.radius) return Infinity;
    }
    return g.distToSegment(this.def.x, this.def.y, this.beamEndX, this.beamEndY);
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (g.inSolarBeam || g.solarHeat > 0.15) return true;
    return this.distToGary(g) <= SOLAR_PRISM.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return g.inSolarBeam && g.solarHeat >= 0.45;
  }

  /** Raycast along current angle against terrain, solid platforms, MovingPlatforms, pillars, boulders & frozen bodies. */
  private computeBeam(): void {
    const ox = this.def.x;
    const oy = this.def.y;
    const dx = Math.cos(this.angle);
    const dy = Math.sin(this.angle);
    const minT = 14;
    let bestT = this.range;
    let byPower = false;

    this.shielded = false;
    const consider = (t: number, powerOccluder: boolean, shield = false) => {
      if (t >= minT && t < bestT) {
        bestT = t;
        this.shielded = shield;
        byPower = powerOccluder;
      }
    };

    // 1) Terrain surface polyline segments.
    const surf = this.ctx.terrain.surface;
    for (let i = 0; i < surf.length - 1; i++) {
      const a = surf[i];
      const b = surf[i + 1];
      consider(raySegment(ox, oy, dx, dy, a.x, a.y, b.x, b.y), false);
    }

    // 2) Elevated platforms (solid slabs and sandstone decks cast real shadow).
    for (const p of this.ctx.terrain.platforms) {
      consider(rayAabb(ox, oy, dx, dy, p.x1, p.y, p.x2, p.y + (p.thickness ?? 18)), false);
    }

    // 3) Raise Earth pillars (power occluder -> casts ECLIPSE! shadow).
    for (const p of this.ctx.powers?.pillars ?? []) {
      if (p.phase === 'windup' || p.h < 10) continue;
      const hw = POWERS.earth.width / 2;
      consider(rayAabb(ox, oy, dx, dy, p.x - hw, p.baseY - p.h, p.x + hw, p.baseY), true);
    }

    this.shadowEnd = bestT;

    // 4) Hazards: MovingPlatforms, RotatingSlabs, intact bridges/cornices, FallingTrees, Sky/Rolling Boulders, frozen SunPendulums & Chrono-frozen bodies.
    for (const h of this.ctx.hazards ?? []) {
      if (h.removed) continue;
      if (h.kind === 'movingPlatform') {
        const mp = h as unknown as { x: number; y: number; width: number; thickness: number; frozen: boolean };
        const hw = mp.width / 2;
        const hh = mp.thickness / 2;
        consider(rayAabb(ox, oy, dx, dy, mp.x - hw, mp.y - hh, mp.x + hw, mp.y + hh), mp.frozen);
      } else if (h.kind === 'rotatingSlab') {
        const rs = h as unknown as {
          pivotX: number;
          pivotY: number;
          length: number;
          thickness: number;
          angle: number;
          frozen: boolean;
        };
        consider(
          rayObb(ox, oy, dx, dy, rs.pivotX, rs.pivotY, rs.angle, rs.length / 2, rs.thickness / 2, SOLAR_PRISM.beamHalfWidth),
          rs.frozen, true,
        );
      } else if (h.kind === 'crumbleBridge') {
        const cb = h as unknown as { def: { x1: number; x2: number; y: number }; state: string };
        if (cb.state !== 'gone') {
          consider(rayAabb(ox, oy, dx, dy, cb.def.x1, cb.def.y, cb.def.x2, cb.def.y + 14), false);
        }
      } else if (h.kind === 'cornice') {
        const cn = h as unknown as { def: { x1: number; x2: number; y: number }; state: string };
        if (cn.state === 'intact' || cn.state === 'cracking') {
          consider(rayAabb(ox, oy, dx, dy, cn.def.x1, cn.def.y, cn.def.x2, cn.def.y + 16), false);
        }
      } else if (h.kind === 'sunPendulum') {
        const sp = h as unknown as { bobX: number; bobY: number; bobRadius: number; frozen: boolean };
        consider(rayCircle(ox, oy, dx, dy, sp.bobX, sp.bobY, sp.bobRadius), sp.frozen);
      } else if (h.kind === 'boulder' || h.kind === 'snowball' || h.kind === 'lavaBomb') {
        const proj = h as unknown as {
          body?: Matter.Body;
          radius?: number;
          godMade?: boolean;
          isVent?: boolean;
          phase?: string;
        };
        if (proj.isVent || !proj.body || (h.kind === 'lavaBomb' && proj.phase !== 'airborne')) continue;
        const frozen = this.ctx.powers?.isBodyChronoFrozen(proj.body) ?? false;
        consider(
          rayCircle(ox, oy, dx, dy, proj.body.position.x, proj.body.position.y, (proj.radius ?? 20) + 2),
          Boolean(proj.godMade) || frozen,
        );
      }
    }

    // 5) Optional Mt. Mirage optical set-piece occluders (Swiveling Sun-Baffle, Reflecting Mirrors, Eclipse Wheel).
    for (const occ of this.ctx.mirage?.solarOccluders() ?? []) {
      const width = occ.wheel ? SOLAR_PRISM.beamHalfWidth : 0;
      consider(rayObb(ox, oy, dx, dy, occ.cx, occ.cy, occ.angle, occ.halfW, occ.halfH, width), occ.byPower, occ.wheel);
    }

    this.beamLength = bestT;
    this.beamEndX = ox + dx * bestT;
    this.beamEndY = oy + dy * bestT;
    this.occluded = bestT < this.range - 1;
    this.occludedByPower = byPower && this.occluded;
  }

  update(now: number): void {
    if (this.removed) return;

    // Universal Chrono Freeze: freeze the prism's sweep angle cleanly while overlapped by a Chrono Bubble.
    const frozenByChrono = this.ctx.powers.chronos.some((bubble) => {
      if (bubble.phase !== 'active') return false;
      return Math.hypot(bubble.x - this.def.x, bubble.y - this.def.y) <= bubble.radius + 22;
    });

    if (frozenByChrono) {
      this.frozen = true;
      this.pausedMs += TICK_MS;
    } else {
      this.frozen = false;
      this.angle = this.sampleAngle(Math.max(0, now - this.pausedMs));
    }

    this.computeBeam();

    for (const g of this.ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) continue;

      const hitDist = this.distToGary(g);
      const beamHitRadius = SOLAR_PRISM.beamHalfWidth + GARY.radius * 0.9;
      if (hitDist <= beamHitRadius) {
        g.inSolarBeam = true;
        // If Gary was walking into the spotlight to tan, snap cleanly into his sunbathe pose on beam contact.
        if (g.target === this && g.state === 'notice') {
          g.setState('obsess', now);
          this.sunbathingGary = true;
          g.act = 'sunbathe';
        }
        const scorchWindow = g.act === 'sunbathe' ? SOLAR_PRISM.sunbatheScorchMs : SOLAR_PRISM.scorchMs;
        g.solarHeat = Math.min(1, g.solarHeat + TICK_MS / Math.max(120, scorchWindow));
        if (g.solarHeat >= 1) {
          this.sunbathingGary = false;
          this.ctx.emit({ type: 'solarScorch', x: g.x, y: g.y });
          this.ctx.killGary(g.line(CAUSES.solarPrism), 'scorched', g);
        }
        continue;
      }

      // ECLIPSE! synergy: Gary stands safely inside the real shadow pocket behind a power-cast occluder.
      if (this.occludedByPower && now - this.lastEclipseAt >= SOLAR_PRISM.eclipseCooldownMs) {
        const dx = Math.cos(this.angle);
        const dy = Math.sin(this.angle);
        const proj = (g.x - this.def.x) * dx + (g.y - this.def.y) * dy;
        const perp = Math.abs((g.x - this.def.x) * -dy + (g.y - this.def.y) * dx);
        if (proj > this.beamLength + 4 && proj <= this.range && perp <= SOLAR_PRISM.beamHalfWidth + GARY.radius + 22) {
          this.lastEclipseAt = now;
          if (this.sunbathingGary) {
            this.sunbathingGary = false;
            if (g.target === this) g.loseInterest(now, g.line(LINES.solarShade), 2400, 'aww');
          }
          awardSynergy(
            this.ctx,
            'eclipse',
            g.x,
            g.y,
            SYNERGY.eclipseRefund,
            'Eclipse',
            SYNERGY.eclipseZeal,
          );
        }
      }
    }
  }

  reset(): void {
    this.pausedMs = 0;
    this.frozen = false;
    this.sunbathingGary = false;
    this.lastEclipseAt = -1e9;
    this.angle = this.sampleAngle(0);
    this.computeBeam();
  }
}

export const SOLAR_PRISM_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.solarPrisms ?? []).map((d) => new SolarPrism(ctx, d)),
  deaths: {
    // Crispy scorched hop upward with arms out like toasted toast, popping off his beanie.
    scorched: ({ facing, spawn, pose }) => {
      spawn.vel = { x: -facing * 2.2, y: -5.4 };
      spawn.spin = -facing * 0.16;
      Object.assign(pose, { shL: -2.2, elL: -0.5, shR: 2.2, elR: 0.5, hipL: -0.4, knL: 0.9, hipR: 0.4, knR: 0.9 });
      return { lost: 'beanie' };
    },
  },
};

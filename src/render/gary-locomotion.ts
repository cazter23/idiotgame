import { MathUtils } from 'three';
import { GARY, TICK_MS } from '../sim/config';
import type { Gary } from '../sim/gary';
import { MovingPlatform } from '../sim/hazards/moving-platform';
import type { Sim } from '../sim/sim';
import { UNIT } from './coords';

const { clamp, smoothstep, lerp } = MathUtils;
export const SIDE_YAW = Math.PI / 2 - 0.8;
const scale = UNIT * 1.2;
const forward = Math.sin(SIDE_YAW);
const lateral = Math.cos(SIDE_YAW);
// The boot pivot sits slightly ahead of the shin in buildLeg.
const thigh = 0.24;
const shin = Math.hypot(0.21, 0.04);
const ankleOffset = Math.atan2(0.04, 0.21);
const sole = 0.055;
const maxStepsPerSecond = 5.5;
const maxCyclesPerTick = maxStepsPerSecond * TICK_MS / 2000;

export interface FootContact { x: number; y: number }

function solveLeg(z: number, down: number, pitch: number) {
  const knee = Math.acos(clamp((z * z + down * down - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
  const hip = Math.atan2(z, down) + Math.atan2(shin * Math.sin(knee), thigh + shin * Math.cos(knee));
  return { hip, knee: knee + ankleOffset, boot: hip - knee - ankleOffset + pitch };
}

// A stance stores the landing in travelled pixels. Changing speed halfway through
// a step must never move that landing or rescale the distance already covered.
class Foot {
  private plant = 0;
  private reach = 0;
  private release = 0;
  private liftPhase = 0;

  sample(phase: number, distance: number, advance: number, cycle: number, reach: number, reset: boolean) {
    const landed = phase < advance;
    if (reset || landed) {
      this.reach = reach;
      this.plant = distance - phase * cycle + reach;
      this.liftPhase = 0;
    }
    const offset = this.plant - distance;
    if (!this.liftPhase && (offset <= -this.reach || phase >= 0.58)) {
      // Interpolate the toe-off between frames, even if a fast bound passed
      // the end of stance in a single render.
      this.liftPhase = clamp(phase + Math.min(0, offset + this.reach) / cycle, 0.001, 0.58);
      this.release = Math.max(-this.reach, offset);
    }
    if (!this.liftPhase) return { offset, arc: 0, roll: 0, landed };
    const u = (phase - this.liftPhase) / (1 - this.liftPhase);
    return {
      offset: lerp(this.release, reach, smoothstep(u, 0, 1)),
      arc: Math.sin(Math.PI * u),
      roll: Math.sin(2 * Math.PI * u),
      landed,
    };
  }
}

/** Presentation-only gait. The clock advances with interpolated travel, including
 * fractional physics ticks, independently of the mountain origin and Zeal. */
export class GaryLocomotion {
  private lastTime = -Infinity;
  private lastX = 0;
  private facing = 0;
  private platform?: MovingPlatform;
  private distance = 0;
  private phase = 0;
  private speed = 0;
  private left = new Foot();
  private right = new Foot();
  contact?: FootContact;

  get active() {
    return Number.isFinite(this.lastTime);
  }

  reset() {
    this.lastTime = -Infinity;
    this.contact = undefined;
  }

  sample(sim: Sim, x: number, y: number, alpha: number, reduced: boolean, garyOverride?: Gary) {
    const g = garyOverride ?? sim.gary;
    const time = sim.now - (1 - alpha) * TICK_MS;
    const ticks = (time - this.lastTime) / TICK_MS;
    const floor = y + GARY.radius;
    const deck = sim.level.movingPlatforms?.length ? sim.hazards.find((h): h is MovingPlatform => {
      if (!(h instanceof MovingPlatform) || h.removed) return false;
      return Math.abs(g.x - h.x) <= h.width / 2 + 3 && Math.abs(g.feetY - h.y + h.thickness / 2) < 5;
    }) : undefined;
    const localX = x - (deck ? lerp(deck.prevX, deck.x, alpha) : 0);
    const dx = (localX - this.lastX) * g.facing;
    const reset = ticks < 0 || ticks > 10 || this.facing !== g.facing || deck !== this.platform || Math.abs(dx) > 65;
    const travel = reset || ticks <= 0 ? 0 : Math.max(0, dx);
    if (reset) {
      this.speed = this.phase = this.distance = 0;
    } else if (ticks > 0) {
      this.speed = lerp(this.speed, travel / ticks, 1 - Math.exp(-ticks / 3));
    }
    this.lastX = localX;
    this.lastTime = time;
    this.facing = g.facing;
    this.platform = deck;
    this.contact = undefined;

    // Pillars, bridges and decks may be hundreds of pixels above the terrain.
    // Never follow a cliff down to a chasm floor during grounding grace.
    const base = sim.terrain.heightAt(x);
    const elevated = deck || Math.abs(base - floor) > 6;
    const height = (at: number) => {
      if (elevated) return floor;
      const h = sim.terrain.heightAt(at);
      return Math.abs(h - base) > 10 ? base : h;
    };
    const grade = clamp((height(x - 8) - height(x + 8)) * g.facing / 16, -0.75, 0.75);
    const climb = smoothstep(grade, 0, 0.62);
    const descent = smoothstep(-grade, 0, 0.62);
    const amount = smoothstep(this.speed, 0.025, 0.32);
    const walk = smoothstep(this.speed, 0.35, 1.55);
    const jog = smoothstep(this.speed, 1.6, 2.55);
    const run = smoothstep(this.speed, 2.45, 3.55);
    // Short steps become longer bounds. At extreme speeds extend flight time
    // instead of asking a toy-sized leg to reach farther than its full length.
    const step = (13 + 14 * walk + 6 * jog + 7 * run) * (1 - 0.12 * climb + 0.05 * descent);
    const cycle = Math.max(2 * step, this.speed / maxCyclesPerTick);
    const advance = Math.min(travel / cycle, Math.max(0, ticks) * maxCyclesPerTick);
    this.phase = (this.phase + advance) % 1;
    this.distance += travel;
    const reach = (5.8 + 2.3 * walk + 0.6 * jog) * (1 - 0.3 * (climb + descent));
    const lift = 0.055 + 0.045 * walk + 0.045 * jog + 0.04 * run + 0.075 * climb;
    const foot = (leg: Foot, phase: number, side: number) => {
      const { offset, arc, roll, landed } = leg.sample(phase, this.distance, advance, cycle, reach, reset);
      // Sweep the heel back on push-off and reach forward just before landing.
      const sweep = offset - roll * (1 + 2.4 * jog);
      const z = 0.04 + amount * sweep / (scale * forward);
      const at = x + scale * (side * 0.1 * lateral + g.facing * z * forward);
      const ground = height(at);
      if (landed && amount > 0.25) this.contact = { x: at, y: ground };
      const angle = Math.atan(clamp((height(at + 4) - height(at - 4)) / 8, -0.8, 0.8));
      const tilt = roll * (0.21 + 0.22 * jog);
      const pitch = angle * forward * g.facing + amount * tilt;
      // At walking pace roll onto the toe until the opposite heel lands.
      // Running releases the toe early so both boots can be airborne.
      const toeRise = 0.125 * Math.max(0, Math.sin(tilt));
      const clearance = lerp(toeRise, arc * lift, Math.max(jog, smoothstep(phase, 0.5, 0.68)));
      const down = (ground - y) / scale + 0.12 - sole - amount * clearance;
      return { z, down, pitch };
    };
    const l = foot(this.left, this.phase, -1);
    const r = foot(this.right, (this.phase + 0.5) % 1, 1);
    const beat = this.phase * Math.PI * 2;
    const bob = Math.sin(beat - 0.55) ** 2;
    const bounce = amount * (reduced ? 0.35 : 1) * (0.012 + 0.018 * walk + 0.03 * jog + 0.035 * run);
    // Lower the pelvis when either ankle would otherwise be out of reach.
    const limit = (f: typeof l) => Math.sqrt(Math.max(0, (thigh + shin - 0.001) ** 2 - f.z ** 2)) - f.down;
    const pelvis = Math.min(-0.015 * (1 - walk) + bounce * bob, limit(l), limit(r));
    return {
      left: solveLeg(l.z, Math.max(0.12, l.down + pelvis), l.pitch),
      right: solveLeg(r.z, Math.max(0.12, r.down + pelvis), r.pitch),
      bodyY: -0.05 + pelvis * 1.2,
      pump: Math.cos(beat - 0.35) * amount, bounce: bounce * (bob - 0.5),
      amount, walk, jog, run, climb, descent,
    };
  }
}

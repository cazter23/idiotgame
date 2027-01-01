import Matter from 'matter-js';
import { CAT, RAGDOLL, TICK_MS } from './config';
import type { DeathKind } from './gary';
import type { PondDef, Pt } from './level';

/**
 * Gary after he dies: a 10-part Matter.js ragdoll that inherits whatever killed
 * him, so he tumbles, bounces off rocks and flops down slopes. Pure sim, so it
 * reacts to gusts and boulders like everything else (yes, you can gust the body).
 *
 * Sizes match the placeholder model in render/models.ts (makeGary). If Gary's
 * proportions change a lot, update SKELETON so his limbs line up with the art.
 *
 * Angles follow Matter.js: radians, y down, positive = clockwise on screen.
 * Every segment hangs straight down at angle 0 (the torso and head point up),
 * which is also the rig's rest pose, so the renderer can copy relative angles.
 */

export type PartName =
  | 'torso'
  | 'head'
  | 'upperArmL'
  | 'foreArmL'
  | 'upperArmR'
  | 'foreArmR'
  | 'thighL'
  | 'shinL'
  | 'thighR'
  | 'shinR';

/** Offsets in px, in the torso's frame, origin at the pelvis (hip joint), y down. */
export const SKELETON = {
  torso: { w: 17, h: 30, cy: -12 },
  neckY: -28.8,
  head: { r: 12, cy: -9.6 },
  shoulderY: -20.2,
  upperArm: { w: 6.5, len: 10.6 },
  foreArm: { w: 5.5, len: 14 },
  thigh: { w: 8, len: 11.5 },
  shin: { w: 7, len: 13 },
};

/** Joint angles relative to the parent segment (radians, before mirroring for facing). */
export interface Pose {
  neck: number;
  shL: number;
  elL: number;
  shR: number;
  elR: number;
  hipL: number;
  knL: number;
  hipR: number;
  knR: number;
}

interface Joint {
  a: Matter.Body;
  b: Matter.Body;
  /** Allowed range of b.angle - a.angle, or null for a free joint (shoulders). */
  limit: [number, number] | null;
}

/** Ragdoll parts never collide with each other: one shared negative group. */
const RAGDOLL_GROUP = -7;

const BUOYANCY: Record<PartName, number> = {
  torso: 1.7,
  head: 1.5,
  upperArmL: 1.15,
  upperArmR: 1.15,
  foreArmL: 1.1,
  foreArmR: 1.1,
  thighL: 1.15,
  thighR: 1.15,
  shinL: 1.05,
  shinR: 1.05,
};

export interface RagdollSpawn {
  /** Pelvis position. */
  x: number;
  y: number;
  /** Torso angle. */
  angle: number;
  /** Which way Gary was facing (+1 right, -1 left). Mirrors the joint limits. */
  facing: number;
  vel: Pt;
  /** Initial spin of the torso (rad/step). The limbs follow through the joints. */
  spin: number;
  kind: DeathKind;
  now: number;
  pose?: Partial<Pose>;
  /** Categories to ignore for a moment, so he doesn't spawn wedged inside the bear or boulder that got him. */
  ignore?: number;
  ignoreMs?: number;
  /** Phasing through the chasm bridge when he died: keep ignoring it. */
  ignoreBridge?: boolean;
  /** Freeze in place (static) for this long, then boing upward. The pancake gag. */
  holdMs?: number;
}

export class Ragdoll {
  readonly parts: Record<PartName, Matter.Body>;
  readonly facing: number;
  readonly kind: DeathKind;
  readonly bornAt: number;
  /** Set for spikes: the point he's stuck on. */
  pin: Matter.Constraint | null = null;
  lastThudAt = -1e9;
  thuds = 0;
  /** What got knocked off him (it's a Souvenir now), so the renderer can hide it. */
  lost: 'beanie' | 'bootR' | null = null;
  /** Frozen until this time (pancake), 0 when not held. */
  holdUntil = 0;
  private joints: Joint[] = [];
  private constraints: Matter.Constraint[] = [];
  private ignoreUntil: number;
  private baseMask: number;

  constructor(
    private world: Matter.World,
    o: RagdollSpawn,
  ) {
    this.facing = o.facing >= 0 ? 1 : -1;
    this.kind = o.kind;
    this.bornAt = o.now;
    this.ignoreUntil = o.now + (o.ignoreMs ?? 0);
    // One-way jump-through decks should never act as solid ceilings when a bear or goat swats Gary upward.
    this.baseMask = 0xffffffff & ~CAT.gary & ~CAT.oneWay & ~(o.ignoreBridge ? CAT.bridge : 0);
    const f = this.facing;
    const pose: Pose = { neck: 0, shL: -0.3, elL: -0.4, shR: 0.4, elR: -0.3, hipL: -0.25, knL: 0.3, hipR: 0.2, knR: 0.2, ...o.pose };
    // Poses are authored for facing right; mirror them for facing left.
    for (const k of Object.keys(pose) as (keyof Pose)[]) pose[k] *= f;

    const S = SKELETON;
    const P = { x: o.x, y: o.y };
    const th = o.angle;
    const at = (base: Pt, ang: number, dx: number, dy: number): Pt => {
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return { x: base.x + dx * c - dy * s, y: base.y + dx * s + dy * c };
    };
    const opts = (label: string, extra: Matter.IChamferableBodyDefinition = {}): Matter.IChamferableBodyDefinition => ({
      label,
      density: 0.0012,
      friction: 0.6,
      frictionAir: 0.015,
      restitution: 0.25,
      collisionFilter: { group: RAGDOLL_GROUP, category: CAT.ragdoll, mask: this.maskAt(o.now, o.ignore ?? 0) },
      ...extra,
    });
    const box = (c: Pt, w: number, h: number, angle: number) =>
      Matter.Bodies.rectangle(c.x, c.y, w, h, opts('ragdoll', { angle, chamfer: { radius: Math.min(w, h) * 0.45 } }));

    const torso = box(at(P, th, 0, S.torso.cy), S.torso.w, S.torso.h, th);
    const neck = at(P, th, 0, S.neckY);
    const headA = th + pose.neck;
    const headC = at(neck, headA, 0, S.head.cy);
    const head = Matter.Bodies.circle(headC.x, headC.y, S.head.r, opts('ragdoll', { angle: headA, restitution: 0.4 }));

    const shoulder = at(P, th, 0, S.shoulderY);
    const arm = (sh: number, el: number) => {
      const ua = th + sh;
      const upper = box(at(shoulder, ua, 0, S.upperArm.len / 2), S.upperArm.w, S.upperArm.len + 2, ua);
      const elbow = at(shoulder, ua, 0, S.upperArm.len);
      const fa = ua + el;
      const fore = box(at(elbow, fa, 0, S.foreArm.len / 2), S.foreArm.w, S.foreArm.len, fa);
      return { upper, fore, elbow };
    };
    const leg = (hip: number, kn: number) => {
      const ta = th + hip;
      const thigh = box(at(P, ta, 0, S.thigh.len / 2), S.thigh.w, S.thigh.len + 2, ta);
      const knee = at(P, ta, 0, S.thigh.len);
      const sa = ta + kn;
      const shin = box(at(knee, sa, 0, S.shin.len / 2), S.shin.w, S.shin.len, sa);
      return { thigh, shin, knee };
    };
    const aL = arm(pose.shL, pose.elL);
    const aR = arm(pose.shR, pose.elR);
    const lL = leg(pose.hipL, pose.knL);
    const lR = leg(pose.hipR, pose.knR);

    this.parts = {
      torso,
      head,
      upperArmL: aL.upper,
      foreArmL: aL.fore,
      upperArmR: aR.upper,
      foreArmR: aR.fore,
      thighL: lL.thigh,
      shinL: lL.shin,
      thighR: lR.thigh,
      shinR: lR.shin,
    };

    // Joint limits, authored for facing right (see the angle convention above):
    // knees bend backwards (+), elbows forwards (-), hips swing mostly forwards (-).
    const lim = (lo: number, hi: number): [number, number] => (f > 0 ? [lo, hi] : [-hi, -lo]);
    this.join(torso, head, neck, lim(-0.7, 0.7));
    this.join(torso, aL.upper, shoulder, null);
    this.join(torso, aR.upper, shoulder, null);
    this.join(aL.upper, aL.fore, aL.elbow, lim(-2.5, 0));
    this.join(aR.upper, aR.fore, aR.elbow, lim(-2.5, 0));
    this.join(torso, lL.thigh, P, lim(-2.1, 0.7));
    this.join(torso, lR.thigh, P, lim(-2.1, 0.7));
    this.join(lL.thigh, lL.shin, lL.knee, lim(0, 2.5));
    this.join(lR.thigh, lR.shin, lR.knee, lim(0, 2.5));

    const all = this.bodies;
    Matter.Composite.add(world, [...all, ...this.constraints]);
    if (o.holdMs) {
      this.holdUntil = o.now + o.holdMs;
      for (const b of all) Matter.Body.setStatic(b, true);
      return;
    }
    // Launch: every part gets the body's velocity plus the spin's tangential velocity,
    // so the whole thing rotates as one before the joints loosen up.
    const c = torso.position;
    for (const b of all) {
      const rx = b.position.x - c.x;
      const ry = b.position.y - c.y;
      Matter.Body.setVelocity(b, { x: o.vel.x - ry * o.spin, y: o.vel.y + rx * o.spin });
      Matter.Body.setAngularVelocity(b, o.spin);
    }
  }

  get bodies(): Matter.Body[] {
    return Object.values(this.parts);
  }

  /** Pelvis (hip joint) in world px: where the renderer anchors the rig. */
  get pelvis(): Pt {
    const t = this.parts.torso;
    const a = t.angle;
    const dy = -SKELETON.torso.cy;
    return { x: t.position.x - dy * Math.sin(a), y: t.position.y + dy * Math.cos(a) };
  }

  /** Stick him on a spike: a soft pin at his belly so he wobbles around it. */
  pinTo(p: Pt) {
    const t = this.parts.torso;
    this.pin = Matter.Constraint.create({
      bodyA: t,
      pointA: { x: 0, y: 0 },
      pointB: p,
      length: 0,
      stiffness: 0.05,
      damping: 0.02,
    });
    Matter.Composite.add(this.world, this.pin);
  }

  update(now: number, ponds: PondDef[]) {
    if (this.holdUntil) {
      if (now < this.holdUntil) return;
      // Boing: un-flatten straight up, then flop.
      this.holdUntil = 0;
      for (const b of this.bodies) {
        Matter.Body.setStatic(b, false);
        Matter.Body.setVelocity(b, { x: -this.facing * 0.8, y: -RAGDOLL.pancakeBoing });
      }
      Matter.Body.setAngularVelocity(this.parts.torso, -this.facing * 0.06);
    }
    if (now >= this.ignoreUntil && this.ignoreUntil > 0) {
      for (const b of this.bodies) b.collisionFilter.mask = this.baseMask;
      this.ignoreUntil = 0;
    }
    this.enforceLimits();
    this.float(ponds);
  }

  /** Widest gap between two joined parts, in px. A few px is normal; much more means the ragdoll broke. */
  jointGap(): number {
    let gap = 0;
    for (const c of this.constraints) {
      const a = Matter.Constraint.pointAWorld(c);
      const b = Matter.Constraint.pointBWorld(c);
      gap = Math.max(gap, Math.hypot(a.x - b.x, a.y - b.y));
    }
    return gap;
  }

  destroy() {
    Matter.Composite.remove(this.world, [...this.bodies, ...this.constraints]);
    if (this.pin) Matter.Composite.remove(this.world, this.pin);
  }

  private maskAt(now: number, ignore: number) {
    return now < this.ignoreUntil ? this.baseMask & ~ignore : this.baseMask;
  }

  private join(a: Matter.Body, b: Matter.Body, p: Pt, limit: [number, number] | null) {
    this.constraints.push(
      Matter.Constraint.create({
        bodyA: a,
        bodyB: b,
        pointA: { x: p.x - a.position.x, y: p.y - a.position.y },
        pointB: { x: p.x - b.position.x, y: p.y - b.position.y },
        length: 0,
        stiffness: 0.9,
        damping: 0.05,
      }),
    );
    this.joints.push({ a, b, limit });
  }

  /**
   * Matter has no joint limits, so push joints back into range with angular
   * velocity, plus a bit of joint friction so the limbs settle instead of spinning.
   */
  private enforceLimits() {
    for (const j of this.joints) {
      const { a, b } = j;
      const ia = a.inverseInertia;
      const ib = b.inverseInertia;
      const sum = ia + ib || 1;
      const relW = b.angularVelocity - a.angularVelocity;
      let fix = -relW * 0.06;
      if (j.limit) {
        const rel = wrap(b.angle - a.angle);
        const [lo, hi] = j.limit;
        const err = rel < lo ? rel - lo : rel > hi ? rel - hi : 0;
        if (err !== 0) {
          // Kill motion further out of range, then pull back in.
          if (relW * err > 0) fix -= relW;
          fix -= err * 0.3;
        }
      }
      if (fix === 0) continue;
      Matter.Body.setAngularVelocity(b, b.angularVelocity + fix * (ib / sum));
      Matter.Body.setAngularVelocity(a, a.angularVelocity - fix * (ia / sum));
    }
  }

  /** Corpses float. Torso floats best, which leaves him face-down with his limbs dangling. */
  private float(ponds: PondDef[]) {
    const g = this.world.gravity;
    const gravityY = g && Number.isFinite(g.y * g.scale) ? Math.max(0, g.y * g.scale) : 0.001;
    const gravityPerStep = gravityY * TICK_MS * TICK_MS;
    let wet = false;
    for (const [name, b] of Object.entries(this.parts) as [PartName, Matter.Body][]) {
      const p = b.position;
      const pond = ponds.find((d) => p.x > d.x1 && p.x < d.x2 && p.y > d.surfaceY - 6);
      if (!pond) continue;
      if (name === 'torso') wet = true;
      const depth = Math.min(1, (p.y - pond.surfaceY + 6) / 14);
      const v = b.velocity;
      Matter.Body.setVelocity(b, { x: v.x * 0.94, y: v.y * 0.9 - gravityPerStep * BUOYANCY[name] * depth });
    }
    if (wet) {
      // Roll face-down, slowly: the first ripple of a cartoon drowning.
      const t = this.parts.torso;
      const err = wrap(this.facing * (Math.PI / 2) - t.angle);
      Matter.Body.setAngularVelocity(t, t.angularVelocity * 0.9 + err * 0.004);
    }
  }
}

/**
 * A beanie or boot knocked off in a death. It stays on the mountain as a souvenir
 * (until there are too many). Collides with the scenery but never with Gary.
 */
export class Souvenir {
  private static nextId = 1;
  readonly id = Souvenir.nextId++;
  readonly body: Matter.Body;

  constructor(
    world: Matter.World,
    readonly kind: 'beanie' | 'boot',
    x: number,
    y: number,
    vel: Pt,
    spin: number,
  ) {
    const filter = { category: CAT.debris, mask: 0xffffffff & ~CAT.gary, group: 0 };
    const common = { friction: 0.9, frictionAir: 0.01, restitution: 0.35, density: 0.001, collisionFilter: filter, label: 'souvenir' };
    // A dome, not a circle: a round beanie would roll all the way back to base camp.
    const dome = Array.from({ length: 7 }, (_, i) => {
      const a = Math.PI + (i / 6) * Math.PI;
      return { x: Math.cos(a) * 10, y: Math.sin(a) * 9 };
    });
    this.body =
      kind === 'beanie'
        ? Matter.Bodies.fromVertices(x, y, [dome], common)
        : Matter.Bodies.rectangle(x, y, 12, 6, { ...common, chamfer: { radius: 2 } });
    Matter.Body.setVelocity(this.body, vel);
    Matter.Body.setAngularVelocity(this.body, spin);
    Matter.Composite.add(world, this.body);
  }
}

/** Wrap an angle to (-PI, PI]. */
export function wrap(a: number) {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

import Matter from 'matter-js';
import { CAT, CHASM, GARY, SKILL } from '../config';
import type { ChasmDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/** A spiked chasm with a rope bridge and a shiny coin at the bottom: "SHINY!!" He jumps in after it. */
export class Chasm implements Hazard {
  readonly kind = 'chasm';
  readonly id = nextHazardId();
  readonly lureText = 'SHINY!!';
  get lureRadius() {
    return CHASM.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly bridge: Matter.Body;

  constructor(
    private ctx: Ctx,
    readonly def: ChasmDef,
  ) {
    const w = def.x2 - def.x1;
    this.bridge = Matter.Bodies.rectangle(def.x1 + w / 2, def.topY + 5, w + 8, 10, {
      isStatic: true,
      friction: 0.9,
      label: 'bridge',
      collisionFilter: { category: CAT.bridge, mask: 0xffffffff, group: 0 },
    });
    Matter.Composite.add(ctx.world, this.bridge);
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
  }

  /** Where the shiny coin sits, on the spikes. */
  get coin(): Pt {
    return { x: this.midX, y: this.def.floorY - 26 };
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.topY };
  }

  alluring() {
    return true;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 100 && g.y < this.def.topY + 20) this.passed = true;
  }

  obsess(g: Gary, now: number): boolean {
    const inside = g.x > this.def.x1 && g.x < this.def.x2 && g.y > this.def.topY + 8;
    if (!inside && Math.abs(g.x - this.midX) < 14 && g.grounded(now) && g.y < this.def.topY) {
      g.say(g.line(LINES.jump), 1200);
      g.phaseBridgeUntil = now + CHASM.phaseMs;
      Matter.Body.setVelocity(g.body, { x: 0, y: -CHASM.jumpVelocity });
    }
    return inside;
  }

  clutch(g: Gary): boolean {
    return !this.removed && g.x >= this.def.x1 && g.x <= this.def.x2 && g.y > this.def.topY + SKILL.clutchChasmDrop;
  }

  update(now: number) {
    const g = this.ctx.gary;
    if (g.state === 'dead' || g.inRespawnProtection(now)) return;
    const { x1, x2, floorY } = this.def;
    if (g.x > x1 && g.x < x2 && g.y + GARY.radius > floorY - CHASM.spikeDepth) {
      this.ctx.killGary(g.line(g.target === this ? CAUSES.coin : CAUSES.spikes), 'spiked');
    }
  }

  owns(body: Matter.Body) {
    return body === this.bridge;
  }

  coversGround(x: number) {
    return x > this.def.x1 - 20 && x < this.def.x2 + 20;
  }

  reset() {}
}

export const CHASM_TYPE: HazardType = {
  fromLevel: (ctx, level) => level.chasms.map((d) => new Chasm(ctx, d)),
  deaths: {
    // Stuck on the spikes, wobbling.
    spiked: ({ g, facing, level, spawn, pose }) => {
      spawn.angle = facing * 0.35;
      spawn.ignoreBridge = true;
      Object.assign(pose, { shL: -2.4, shR: -1.9, hipL: -0.9, knL: 1.2 });
      const c = level.chasms.find((c) => g.x > c.x1 - 20 && g.x < c.x2 + 20);
      return { lost: 'boot', settle: (rd) => c && rd.pinTo({ x: rd.pelvis.x, y: c.floorY - 20 }) };
    },
  },
};

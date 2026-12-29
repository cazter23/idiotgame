import Matter from 'matter-js';
import { GARY, POWERS, RAGDOLL, SKILL, STORM, SYNERGY, TICK_MS } from '../config';
import type { Pt, StormDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { FallingTree } from './falling-tree';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/** Your things that stick up high enough to take a bolt: pillars, and rocks piled up on them. */
const RODS = new Set(['pillar', 'boulder', 'godBoulder']);

/**
 * A little storm cloud over the summit ridge, full of sparkles: "ooh... sparkly!" He stands under it reaching up to
 * touch them, and it charges up and strikes the tallest thing below it. Left alone that's Gary. Raise a pillar
 * beside him, taller than his hands, and it takes the bolt instead (it's a lightning rod). Or blow the cloud apart
 * with a strong gust.
 */
export class StormCloud implements Hazard {
  readonly kind = 'storm';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return STORM.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  /** 0 to 1 while he's reaching up under it: at 1 it strikes. The renderer makes it flicker harder. */
  charge = 0;
  /** After a bolt it rumbles quietly until then. */
  calmUntil = 0;
  /** Blown apart by a gust until then. */
  scatteredUntil = 0;
  /** The last bolt: when, and where it hit (for the renderer). */
  lastStrike: { at: number; x: number; y: number } | null = null;

  constructor(
    private ctx: Ctx,
    readonly def: StormDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh... sparkly!';}

  get x() {
    return this.def.x;
  }

  /** The middle of the cloud. */
  get centre(): Pt {
    return { x: this.def.x, y: this.ctx.terrain.heightAt(this.def.x) - STORM.cloudHeight };
  }

  /** Minimum pillar height (px) at `rodX` required to exceed Gary's raised hands under this cloud (uses exact strike() rules). */
  recommendedRodHeight(rodX: number): number {
    const stanceGroundY = this.ctx.terrain.heightAt(this.def.x);
    const handTopY = stanceGroundY - GARY.radius * 2 - STORM.handReach;
    const rodGroundY = this.ctx.terrain.heightAt(rodX);
    return Math.min(POWERS.earth.maxHeight, Math.max(125, rodGroundY - handTopY + 44));
  }

  /** Where he stands to reach for it: right under it. */
  lurePoint(): Pt {
    return { x: this.def.x, y: this.ctx.terrain.heightAt(this.def.x) - GARY.radius };
  }

  alluring(now: number) {
    return now >= this.calmUntil && now >= this.scatteredUntil;
  }

  scattered(now: number) {
    return now < this.scatteredUntil;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x + 120) this.passed = true;
  }

  private under(g: Gary) {
    return Math.abs(g.x - this.def.x) < STORM.underRange;
  }

  obsess(g: Gary): boolean {
    // In mortal danger from the moment he's under it, reaching up (so he doesn't get bored of it either).
    return this.under(g);
  }

  clutch(g: Gary): boolean {
    return !g.alive ? false : !this.removed && !this.scattered(this.ctx.now) && this.charge >= SKILL.clutchStormFraction;
  }

  update(now: number) {
    const c = this.centre;
    if (
      this.ctx.powers.isPointInChrono(c.x, c.y) ||
      this.ctx.powers.isPointInChrono(this.def.x, this.ctx.terrain.heightAt(this.def.x) - 30)
    ) {
      if (this.calmUntil > now) this.calmUntil += TICK_MS;
      if (this.scatteredUntil > now) this.scatteredUntil += TICK_MS;
      return;
    }
    const victim = this.ctx.garys.find(
      (g) => g.state === 'obsess' && g.target === this && this.under(g) && this.alluring(now) && !g.inRespawnProtection(now),
    );
    // It only charges while a Gary is under it on purpose, arms up. Push him out from under it and it starts over.
    if (!victim) {
      this.charge = 0;
      return;
    }
    this.charge += TICK_MS / STORM.chargeMs;
    if (this.charge >= 1) this.strike(now, victim);
  }

  /** The bolt hits the tallest thing under the cloud. */
  private strike(now: number, g: Gary) {
    const ctx = this.ctx;
    this.charge = 0;
    this.calmUntil = now + STORM.rechargeMs;
    // The top of Gary, reaching up. Anything of yours that sticks up higher takes the bolt instead.
    let top = g.y - GARY.radius - STORM.handReach;
    let rod: Matter.Body | null = null;
    let nimbusPad = null as (typeof ctx.powers.nimbuses)[number] | null;
    const bodies = ctx.world.composites.length === 0 ? ctx.world.bodies : Matter.Composite.allBodies(ctx.world);
    for (const b of bodies) {
      if (!RODS.has(b.label)) continue;
      if (b.bounds.max.x < this.def.x - STORM.strikeRange || b.bounds.min.x > this.def.x + STORM.strikeRange) continue;
      if (b.bounds.min.y < top) {
        top = b.bounds.min.y;
        rod = b;
      }
    }
    for (const pad of ctx.powers.nimbuses) {
      if (pad.phase === 'dissolve') continue;
      if (pad.x + pad.width / 2 < this.def.x - STORM.strikeRange || pad.x - pad.width / 2 > this.def.x + STORM.strikeRange) continue;
      const padTop = pad.y - pad.height / 2;
      if (padTop < top) {
        top = padTop;
        rod = null;
        nimbusPad = pad;
      }
    }
    if (nimbusPad) {
      this.lastStrike = { at: now, x: nimbusPad.x, y: top };
      ctx.emit({ type: 'lightning', x: nimbusPad.x, y: top, hitGary: false });
      ctx.powers.electrifyNimbus(nimbusPad, SYNERGY.staticCushionMs);
      for (const gr of ctx.garys) {
        if (gr.target === this) gr.loseInterest(now, gr.line(LINES.startled), GARY.ignoreMs, 'startled');
      }
      ctx.message('Your Nimbus Cloud absorbs the bolt and crackles with charge!');
      return;
    }
    if (rod) {
      const x = rod.position.x;
      this.lastStrike = { at: now, x, y: top };
      ctx.emit({ type: 'lightning', x, y: top, hitGary: false });
      // The bolt charges a pillar instead of shattering it: it stays up as an electrified lightning rod.
      if (rod.label === 'pillar') {
        ctx.powers.electrifyPillar(rod, SYNERGY.electrifiedMs);
        ctx.powers.refund(STORM.rodFaithRefund);
        ctx.emit({ type: 'hazardCounter', hazard: 'storm', hazardId: this.id, power: 'earth', outcome: 'rod', x, y: top });
        for (const gr of ctx.garys) {
          if (Math.abs(gr.x - x) <= 220) gr.hypedUntil = Math.max(gr.hypedUntil, now + STORM.rodHypedMs);
        }
      }
      for (const gr of ctx.garys) {
        if (Math.abs(gr.x - x) <= 160) gr.staticShockUntil = Math.max(gr.staticShockUntil, now + 380);
      }
      // An adjacent weakened tree within arc range gets felled by the redirected discharge!
      for (const h of ctx.hazards) {
        if (h instanceof FallingTree && (h.state === 'standing' || h.state === 'groaning') && Math.abs(h.x - x) <= STORM.strikeRange + 115) {
          h.strikeByLightning(now);
        }
      }
      // The bang right next to him knocks the sparkles clean out of his head.
      for (const gr of ctx.garys) {
        if (gr.target === this) gr.loseInterest(now, gr.line(LINES.startled), GARY.ignoreMs, 'startled');
      }
      if (rod.label === 'pillar') {
        ctx.message('Your pillar catches the bolt and crackles with charge!');
      } else {
        const what = rod.label === 'godBoulder' ? 'your boulder' : 'a boulder';
        ctx.message(`The lightning hit ${what} instead.`);
      }
      return;
    }
    // Check if a tall standing/groaning FallingTree directly under the storm draws the bolt!
    const struckTree = ctx.hazards.find(
      (h): h is FallingTree =>
        h instanceof FallingTree &&
        (h.state === 'standing' || h.state === 'groaning') &&
        Math.abs(h.x - this.def.x) <= STORM.strikeRange + 25 &&
        h.baseY - h.height < top,
    );
    if (struckTree) {
      const ty = struckTree.baseY - struckTree.height * 0.8;
      this.lastStrike = { at: now, x: struckTree.x, y: ty };
      ctx.emit({ type: 'lightning', x: struckTree.x, y: ty, hitGary: false });
      struckTree.strikeByLightning(now);
      for (const gr of ctx.garys) {
        if (gr.target === this) gr.loseInterest(now, gr.line(LINES.startled), GARY.ignoreMs, 'startled');
      }
      return;
    }
    this.lastStrike = { at: now, x: g.x, y: top };
    ctx.emit({ type: 'lightning', x: g.x, y: top, hitGary: true });
    // Standing on your pillar (or bounced/swung up by Nimbus or Halo Tether), he was the tallest thing for miles.
    const lifted =
      (g.lastGodTouchKind === 'earth' || g.lastGodTouchKind === 'nimbus' || g.lastGodTouchKind === 'tether') &&
      now - g.lastGodTouchAt < GARY.blameMs;
    ctx.killGary(g.line(lifted ? CAUSES.yours.zapped : CAUSES.zapped), 'zapped', g);
  }

  /** A strong enough gust where the cloud is blows it apart for a while. */
  gustAt(now: number, x: number, y: number, _dx: number, _dy: number, strength: number) {
    const c = this.centre;
    const d = Math.hypot(x - c.x, y - c.y);
    const radius = POWERS.gust.radius + STORM.cloudSize;
    if (d > radius || strength * (1 - (0.5 * d) / radius) <= STORM.gustScatter) return;
    if (!this.scattered(now)) {
      this.ctx.message('The wind blows the storm cloud apart.');
      this.ctx.emit({ type: 'hazardCue', kind: 'stormScatter', x: c.x, y: c.y });
      this.ctx.emit({ type: 'hazardCounter', hazard: 'storm', hazardId: this.id, power: 'gust', outcome: 'scatter', x: c.x, y: c.y });
    }
    this.scatteredUntil = now + STORM.scatteredMs;
    this.charge = 0;
  }

  reset() {
    this.charge = 0;
    this.calmUntil = 0;
    this.scatteredUntil = 0;
    this.lastStrike = null;
  }
}

export const STORM_TYPE: HazardType = {
  fromLevel: (ctx, level) => level.storms.map((d) => new StormCloud(ctx, d)),
  deaths: {
    // Stiff as a board with his arms still up, for a moment. Then he topples.
    zapped: ({ spawn, pose }) => {
      spawn.vel = { x: 0, y: 0 };
      spawn.holdMs = RAGDOLL.zappedMs;
      Object.assign(pose, { shL: Math.PI, elL: 0, shR: Math.PI, elR: 0, hipL: 0, knL: 0, hipR: 0, knR: 0 });
      return { lost: 'beanie' };
    },
  },
};

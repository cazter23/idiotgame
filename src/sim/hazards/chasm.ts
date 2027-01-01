import Matter from 'matter-js';
import { CAT, CHASM, GARY, SKILL } from '../config';
import type { ChasmDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ThinDeckSpan } from './hazard';

const PANEL_OPEN_MS = 220;
const PANEL_RECLOSE_MS = 2200;

/** A spiked chasm with a rope bridge and a shiny coin at the bottom: "SHINY!!" He jumps in after it. */
export class Chasm implements Hazard {
  readonly kind = 'chasm';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return CHASM.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly bridge: Matter.Body;
  readonly bridgeBodies: readonly Matter.Body[];
  readonly centerPanel: Matter.Body | null;
  readonly panelWidth: number;
  private panelOpenedAt = -1;
  private coinBuriedUntil = 0;

  constructor(
    private ctx: Ctx,
    readonly def: ChasmDef,
  ) {
    this.lureText = def.lureText?.trim() || 'SHINY!!';
    const w = def.x2 - def.x1;
    const requestedPanel = def.dropPanelWidth ?? 0;
    const panelW = requestedPanel > 0 ? Math.min(w - 40, Math.max(36, requestedPanel)) : 0;
    this.panelWidth = panelW;
    const bridgeOpts = {
      isStatic: true,
      friction: 0.9,
      label: 'bridge',
      collisionFilter: { category: CAT.bridge, mask: 0xffffffff, group: 0 },
    };
    if (panelW > 0) {
      const mid = (def.x1 + def.x2) / 2;
      const leftStart = def.x1 - 4;
      const leftEnd = mid - panelW / 2;
      const rightStart = mid + panelW / 2;
      const rightEnd = def.x2 + 4;
      const leftBody = Matter.Bodies.rectangle((leftStart + leftEnd) / 2, def.topY + 5, leftEnd - leftStart, 10, bridgeOpts);
      const centerBody = Matter.Bodies.rectangle(mid, def.topY + 5, panelW, 10, bridgeOpts);
      const rightBody = Matter.Bodies.rectangle((rightStart + rightEnd) / 2, def.topY + 5, rightEnd - rightStart, 10, bridgeOpts);
      this.bridge = leftBody;
      this.centerPanel = centerBody;
      this.bridgeBodies = [leftBody, centerBody, rightBody];
      Matter.Composite.add(ctx.world, [...this.bridgeBodies]);
    } else {
      this.bridge = Matter.Bodies.rectangle(def.x1 + w / 2, def.topY + 5, w + 8, 10, bridgeOpts);
      this.centerPanel = null;
      this.bridgeBodies = [this.bridge];
      Matter.Composite.add(ctx.world, this.bridge);
    }
  }

  get hasDropPanel(): boolean {
    return this.centerPanel !== null;
  }

  get isPanelOpen(): boolean {
    return this.panelOpenedAt >= 0;
  }

  /** 0 when closed, 1 when fully swung open (read by ChasmView). */
  get panelOpenFraction(): number {
    if (this.panelOpenedAt < 0) return 0;
    return Math.min(1, Math.max(0, (this.ctx.now - this.panelOpenedAt) / PANEL_OPEN_MS));
  }

  private setPanelOpen(open: boolean, now: number) {
    if (!this.centerPanel) return;
    if (open) {
      if (this.panelOpenedAt < 0) this.panelOpenedAt = now;
      this.centerPanel.collisionFilter.mask = 0;
    } else {
      this.panelOpenedAt = -1;
      this.centerPanel.collisionFilter.mask = 0xffffffff;
    }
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

  alluring(now = this.ctx.now) {
    return now >= this.coinBuriedUntil;
  }

  shockwave(point: Pt, radius: number) {
    const now = this.ctx.now;
    const halfSpan = (this.def.x2 - this.def.x1) * 0.5 + radius;
    if (Math.abs(point.x - this.midX) > halfSpan || point.y < this.def.topY - 40) return;
    const wasAlluring = this.alluring(now);
    this.coinBuriedUntil = now + CHASM.coinBuryMs;
    if (wasAlluring) {
      this.ctx.message('The boulder buries the shiny coin. Nothing to dive for!');
      for (const g of this.ctx.garys) {
        if (g.alive && g.target === this) {
          g.loseInterest(now, g.line(LINES.bored), GARY.ignoreMs);
        }
      }
    }
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 100 && g.y < this.def.topY + 20) this.passed = true;
  }

  obsess(g: Gary, now: number): boolean {
    const inside = g.x > this.def.x1 && g.x < this.def.x2 && g.y > this.def.topY + 8;
    if (!inside && Math.abs(g.x - this.midX) < 14 && g.grounded(now) && g.y < this.def.topY) {
      g.say(g.line(LINES.jump), 1200);
      if (this.hasDropPanel) {
        // Open only the localized center board panel; the flanking bridge planks stay physically solid.
        this.setPanelOpen(true, now);
      } else {
        g.phaseBridgeUntil = now + CHASM.phaseMs;
      }
      const diveVx = this.hasDropPanel ? (this.midX - g.x) * 0.15 : 0;
      Matter.Body.setVelocity(g.body, { x: diveVx, y: -CHASM.jumpVelocity });
    }
    return inside;
  }

  clutch(g: Gary): boolean {
    return !this.removed && g.x >= this.def.x1 && g.x <= this.def.x2 && g.y > this.def.topY + SKILL.clutchChasmDrop;
  }

  update(now: number) {
    if (this.hasDropPanel && this.isPanelOpen) {
      const clearOfOpening = this.ctx.garys.every(
        (g) =>
          !g.alive ||
          (now - this.panelOpenedAt > PANEL_RECLOSE_MS &&
            (g.y < this.def.topY - 4 || Math.abs(g.x - this.midX) > this.panelWidth * 0.85)),
      );
      if (clearOfOpening) this.setPanelOpen(false, now);
    }
    const { x1, x2, floorY } = this.def;
    for (const g of this.ctx.garys) {
      if (g.state === 'dead' || g.inRespawnProtection(now)) continue;
      if (g.x > x1 && g.x < x2 && g.y + GARY.radius > floorY - CHASM.spikeDepth) {
        this.ctx.killGary(g.line(g.target === this ? CAUSES.coin : CAUSES.spikes), 'spiked', g);
      }
    }
  }

  owns(body: Matter.Body) {
    return this.bridgeBodies.includes(body);
  }

  coversGround(x: number) {
    return x > this.def.x1 - 20 && x < this.def.x2 + 20;
  }

  getThinDeck(): ThinDeckSpan | null {
    if (!this.bridge) return null;
    return { x1: this.def.x1, x2: this.def.x2, topY: this.def.topY };
  }

  reset() {
    this.setPanelOpen(false, 0);
    this.coinBuriedUntil = 0;
  }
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

import Matter from 'matter-js';
import { BRIDGE, GARY, TICK_MS } from '../config';
import type { CrumbleBridgeDef, Pt } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ThinDeckSpan } from './hazard';

export type BridgeState = 'intact' | 'shaking' | 'collapsed';

/**
 * A crumbling basalt bridge spanning a LavaPit or Chasm.
 * The moment Gary steps onto the deck it shakes & cracks for BRIDGE.collapseMs before dropping out;
 * rebuilds cleanly after BRIDGE.rebuildMs so respawn or waiting never soft-locks.
 */
export class CrumbleBridge implements Hazard {
  readonly kind = 'crumbleBridge';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  onTrigger(now: number): void {
    this.triggerToggle(now);
  }
  readonly lureText: string;
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly body: Matter.Body;
  state: BridgeState = 'intact';
  stateAt = 0;
  /** 0..1 progress through the shaking telegraph before collapse. */
  shakeProgress = 0;
  private bodyInWorld = false;

  constructor(
    private ctx: Ctx,
    readonly def: CrumbleBridgeDef,
  ) {
    this.lureText = def.lureText?.trim() || 'NEAT BRIDGE!!';
    const w = def.x2 - def.x1;
    const h = BRIDGE.deckThickness;
    this.body = Matter.Bodies.rectangle(def.x1 + w / 2, def.y + h / 2, w + 8, h, {
      isStatic: true,
      friction: 0.9,
      label: 'crumbleBridge',
    });
    this.attachBody();
  }

  private attachBody() {
    if (this.bodyInWorld) return;
    Matter.Composite.add(this.ctx.world, this.body);
    this.bodyInWorld = true;
  }

  private detachBody() {
    if (!this.bodyInWorld) return;
    Matter.Composite.remove(this.ctx.world, this.body);
    this.bodyInWorld = false;
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.y };
  }

  alluring() {
    return false;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 100) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  coversGround(x: number) {
    return x > this.def.x1 - 16 && x < this.def.x2 + 16;
  }

  getThinDeck(): ThinDeckSpan | null {
    if (this.state === 'collapsed') return null;
    return { x1: this.def.x1, x2: this.def.x2, topY: this.def.y };
  }

  private garyOnDeck(g: Gary): boolean {
    return (
      g.alive &&
      g.x >= this.def.x1 - 4 &&
      g.x <= this.def.x2 + 4 &&
      g.y + GARY.radius >= this.def.y - 6 &&
      g.y <= this.def.y + BRIDGE.deckThickness + 12
    );
  }

  private startShaking(now: number) {
    if (this.state !== 'intact') return;
    this.state = 'shaking';
    this.stateAt = now;
    this.shakeProgress = 0;
    this.ctx.emit({ type: 'bridgeCrack', x: this.midX, y: this.def.y });
  }

  /** External trigger toggle: collapse an intact bridge immediately or rebuild a collapsed one. */
  triggerToggle(now: number) {
    if (this.state === 'intact') {
      this.startShaking(now);
    } else if (this.state === 'collapsed') {
      this.state = 'intact';
      this.stateAt = now;
      this.shakeProgress = 0;
      this.attachBody();
    }
  }

  touchGary(_body: Matter.Body, started: boolean) {
    if (!started && this.state !== 'intact') return;
    const g = this.ctx.gary;
    if (this.state === 'intact' && g.alive && g.y <= this.def.y + 4) {
      this.startShaking(this.ctx.now);
    }
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (this.state === 'shaking') return g.x >= this.def.x1 - 24 && g.x <= this.def.x2 + 24;
    if (this.state === 'collapsed') return g.x >= this.def.x1 - 90 && g.x <= this.def.x2 + 20;
    return false;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return this.state === 'shaking' && this.shakeProgress >= 0.7 && g.x >= this.def.x1 && g.x <= this.def.x2;
  }

  update(now: number) {
    if (this.removed) return;
    // Universal Chrono Freeze: pause bridge shake, collapse, or rebuild timers cleanly inside a Chrono Bubble.
    const frozenByChrono = this.ctx.powers.chronos.some((bubble) => {
      if (bubble.phase !== 'active') return false;
      const closestX = Math.max(this.def.x1, Math.min(this.def.x2, bubble.x));
      return Math.hypot(bubble.x - closestX, bubble.y - this.def.y) <= bubble.radius;
    });
    if (frozenByChrono) {
      if (this.state !== 'intact') this.stateAt += TICK_MS;
      return;
    }
    const collapseMs = Math.max(400, this.def.collapseMs ?? BRIDGE.collapseMs);
    const rebuildMs = Math.max(1500, this.def.rebuildMs ?? BRIDGE.rebuildMs);

    if (this.state === 'intact') {
      if (this.ctx.garys.some((g) => this.garyOnDeck(g))) {
        this.startShaking(now);
      }
    } else if (this.state === 'shaking') {
      const elapsed = now - this.stateAt;
      this.shakeProgress = Math.min(1, elapsed / collapseMs);
      if (elapsed >= collapseMs) {
        this.state = 'collapsed';
        this.stateAt = now;
        this.shakeProgress = 0;
        this.detachBody();
        this.ctx.emit({ type: 'bridgeCollapse', x: this.midX, y: this.def.y });
      }
    } else if (this.state === 'collapsed') {
      if (now - this.stateAt >= rebuildMs) {
        this.state = 'intact';
        this.stateAt = now;
        this.attachBody();
      }
    }
  }

  reset() {
    this.state = 'intact';
    this.stateAt = 0;
    this.shakeProgress = 0;
    this.attachBody();
  }
}

export const CRUMBLE_BRIDGE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.crumbleBridges ?? []).map((d) => new CrumbleBridge(ctx, d)),
};

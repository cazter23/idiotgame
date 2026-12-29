import Matter from 'matter-js';
import { GARY, SIZZLE as S, TICK_MS } from './config';
import { ChomperPlant, LavaBomb, LavaPit, RollingBoulder, VolcanicBlowhole } from './hazards';
import { sizzle, type CanopyDropDef, type PressureLinkDef, type PumiceRaftDef } from './levels/mt-sizzle';
import type { Sim, SimEvent } from './sim';

export type SizzleDebrisKind = 'bamboo' | 'coconut' | 'basalt' | 'lava' | 'steam' | 'spark' | 'gong';

export interface SizzleDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  seed: number;
  born: number;
  life: number;
  kind: SizzleDebrisKind;
}

export interface CanopyDropState {
  readonly def: CanopyDropDef;
  state: 'hanging' | 'falling' | 'smashed';
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vx: number;
  vy: number;
  angle: number;
  sway: number;
  droppedAt: number;
}

export interface PumiceRaftState {
  readonly def: PumiceRaftDef;
  readonly width: number;
  readonly body: Matter.Body;
  x: number;
  y: number;
  previousY: number;
  /** 0 = dry & buoyant; 1 = submerged into magma. */
  sinkFrac: number;
  /** Brief upward bounce offset (px, negative = higher) when popped by a Sky Boulder or unloaded. */
  popOffset: number;
  tilt: number;
  frozen: boolean;
  garyOn: boolean;
  privateLastHissAt: number;
}

export interface CounterweightState {
  rockState: 'perched' | 'falling' | 'inLadle';
  rockX: number;
  rockY: number;
  previousRockX: number;
  previousRockY: number;
  rockVx: number;
  rockVy: number;
  /** 0 = submerged below magma, 1 = hoisted completely dry. */
  bridgeRaise: number;
  previousBridgeRaise: number;
  bridgeHoldUntil: number;
  ladleDrop: number;
  frozen: boolean;
  readonly bridgeBody: Matter.Body;
  bridgeY: number;
  previousBridgeY: number;
  privateLastDripAt: number;
}

export interface PressureLinkState {
  readonly def: PressureLinkDef;
  totemState: 'leaning' | 'falling' | 'plugged';
  totemAngle: number;
  previousTotemAngle: number;
  totemFallAt: number;
  totemPlugUntil: number;
  boulderCorkUntil: number;
  earthCapped: boolean;
  chronoCapped: boolean;
  plugged: boolean;
  /** 0..1 pressure routed through the glowing cliff-face conduit to Super-Vent B. */
  pressure: number;
  superVentGroundY: number;
  sourceGroundY: number;
  liftingGary: boolean;
  privateLastPulseAt: number;
}

export interface CraterCorkState {
  state: 'seated' | 'trembling' | 'launched' | 'tipped';
  readonly body: Matter.Body;
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vx: number;
  vy: number;
  angle: number;
  previousAngle: number;
  /** 0..1 pressure buildup once Gary boards the cork. */
  pressure: number;
  boardedAt: number;
  triggeredAt: number;
  /** Timestamp until which the towering crater eruption plume shoots skyward after pop. */
  plumeUntil: number;
  warned: boolean;
  poppedByPlayer: boolean;
}

const { Body } = Matter;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const OFF_Y = 9200;

/**
 * Mountain-local set-piece director for Mt. Sizzle (CASE #004 · THERMAL HAZARD).
 *
 * Distinct from Wipeout (speed rides + avalanche) and Blunder (domino contraptions + storm chase):
 * zero on-rails vehicles, stacked vertical canopy drops, a continuous reactive Caldera Spa,
 * linked volcanic pressure plumbing, and the Grand Crater Cork summit launch.
 * Works cleanly with every power in the game (Gust, Tether, Boulder, Earth, Nimbus, Chrono).
 */
export class SizzleRun {
  generation = 0;
  readonly debris: SizzleDebris[] = [];

  // Zone 1: Stacked Jungle Canopy
  readonly drops: CanopyDropState[] = [];
  springRecoil = 0;
  welcomeGateCrossedAt = -Infinity;
  private lastSpringAt = -1e9;

  // Zone 2: Living Caldera Spa
  readonly rafts: PumiceRaftState[] = [];
  readonly counterweight: CounterweightState;
  private lastRaftPopAt = -1e9;

  // Zone 3: Linked Pressure Chimney & Grand Crater Cork
  readonly pressureLinks: PressureLinkState[] = [];
  readonly craterCork: CraterCorkState;

  private readonly pits: LavaPit[];
  private readonly blowholes: VolcanicBlowhole[];
  private emittingSelf = false;
  private lastCheckpointIdx = -1;

  constructor(private sim: Sim) {
    this.pits = sim.hazardsOf(LavaPit);
    this.blowholes = sim.hazardsOf(VolcanicBlowhole);

    for (const def of sizzle.canopyDrops) {
      this.drops.push({
        def,
        state: 'hanging',
        x: def.x,
        y: def.y,
        previousX: def.x,
        previousY: def.y,
        vx: 0,
        vy: 0,
        angle: 0,
        sway: 0,
        droppedAt: -Infinity,
      });
    }

    for (const def of sizzle.rafts) {
      const width = def.width ?? S.raftWidth;
      const y = def.surfaceY - 22;
      const body = Matter.Bodies.rectangle(def.x, y + 11, width, 22, {
        isStatic: true,
        friction: 0.88,
        label: 'ground',
      });
      Matter.Composite.add(sim.world, body);
      this.rafts.push({
        def,
        width,
        body,
        x: def.x,
        y,
        previousY: y,
        sinkFrac: 0,
        popOffset: 0,
        tilt: 0,
        frozen: false,
        garyOn: false,
        privateLastHissAt: -1e9,
      });
    }

    const cw = sizzle.counterweight;
    const bridgeW = cw.bridgeX2 - cw.bridgeX1;
    const bridgeCx = (cw.bridgeX1 + cw.bridgeX2) * 0.5;
    const subY = cw.pitSurfaceY + S.bridgeSubmergeDepth;
    const bridgeBody = Matter.Bodies.rectangle(bridgeCx, subY + 12, bridgeW, 24, {
      isStatic: true,
      friction: 0.85,
      label: 'ground',
    });
    Matter.Composite.add(sim.world, bridgeBody);
    this.counterweight = {
      rockState: 'perched',
      rockX: cw.shelfX,
      rockY: cw.shelfY,
      previousRockX: cw.shelfX,
      previousRockY: cw.shelfY,
      rockVx: 0,
      rockVy: 0,
      bridgeRaise: 0,
      previousBridgeRaise: 0,
      bridgeHoldUntil: -Infinity,
      ladleDrop: 0,
      frozen: false,
      bridgeBody,
      bridgeY: subY,
      previousBridgeY: subY,
      privateLastDripAt: -1e9,
    };

    for (const def of sizzle.pressureLinks) {
      this.pressureLinks.push({
        def,
        totemState: 'leaning',
        totemAngle: 0.14,
        previousTotemAngle: 0.14,
        totemFallAt: -Infinity,
        totemPlugUntil: -Infinity,
        boulderCorkUntil: -Infinity,
        earthCapped: false,
        chronoCapped: false,
        plugged: false,
        pressure: 0,
        sourceGroundY: sim.terrain.heightAt(def.sourceBlowholeX),
        superVentGroundY: sim.terrain.heightAt(def.superVentX),
        liftingGary: false,
        privateLastPulseAt: -1e9,
      });
    }

    const corkBody = Matter.Bodies.rectangle(sizzle.craterCork.x, sizzle.craterCork.y + 18, sizzle.craterCork.width, 36, {
      isStatic: true,
      friction: 0.85,
      label: 'ground',
    });
    Matter.Composite.add(sim.world, corkBody);
    this.craterCork = {
      state: 'seated',
      body: corkBody,
      x: sizzle.craterCork.x,
      y: sizzle.craterCork.y,
      previousX: sizzle.craterCork.x,
      previousY: sizzle.craterCork.y,
      vx: 0,
      vy: 0,
      angle: 0,
      previousAngle: 0,
      pressure: 0,
      boardedAt: -Infinity,
      triggeredAt: -Infinity,
      plumeUntil: -Infinity,
      warned: false,
      poppedByPlayer: false,
    };

    this.reset(sim.gary.x);
  }

  /** True while camera should pull back to frame stacked altitudes or the Caldera Spa basin. */
  get crossing(): boolean {
    return this.sim.garys.some(
      (gr) => (gr.x > 820 && gr.x < 3360) || (gr.x > 3560 && gr.x < 7520) || (gr.x > 8020 && gr.x < 10540),
    );
  }

  /** True during the Crater Rim Grand Cork finale. */
  get climax(): boolean {
    return this.sim.garys.some((gr) => gr.x > 10700 && gr.x < 11680);
  }

  /** Compact contextual badge shown in the top-right route pill (kept <= 22 chars so HUD never collides). */
  get guidance(): string {
    const alive = this.sim.garys.filter((gr) => gr.alive);
    if (alive.length === 0 || this.sim.won) return '';
    const g = alive.reduce((best, cur) => (cur.x > best.x ? cur : best), alive[0]);

    if (g.x > 10780 && g.x < 11380 && this.craterCork.state !== 'launched') {
      return this.craterCork.boardedAt > 0 ? '↑ Pop Crater Cork!' : 'Board Crater Cork';
    }
    for (const link of this.pressureLinks) {
      if (g.x > link.def.totemX - 180 && g.x < link.def.superVentX + 80 && !link.plugged) {
        return '⚡ Plug Blowhole';
      }
    }
    if (g.x > 4980 && g.x < 5770 && this.counterweight.bridgeRaise < 0.65) {
      return '↓ Weigh Magma Ladle';
    }
    if (g.x > 3560 && g.x < 4480) {
      return '→ Skip Sinking Rafts';
    }
    if (g.x > 960 && g.x < 1460 && this.drops[0]?.state === 'hanging') {
      return 'Drop Nut / High Road';
    }
    return '';
  }

  /** Never place a respawn checkpoint on a sinking raft, hoisted bridge, lava bay, or crater cork. */
  unsafeCheckpoint(x: number): boolean {
    for (const pit of this.pits) {
      if (x >= pit.def.x1 - 36 && x <= pit.def.x2 + 36) return true;
    }
    if (x >= sizzle.craterCork.throatX1 - 45 && x <= sizzle.craterCork.throatX2 + 45) return true;
    return false;
  }

  private emitDebris(
    x: number,
    y: number,
    count: number,
    kind: SizzleDebrisKind,
    spreadVx: number,
    baseVy: number,
    sizeLo = 8,
    sizeHi = 18,
    lifeMs = 900,
  ) {
    const now = this.sim.now;
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= 72) this.debris.shift();
      const vx = (this.sim.random() - 0.5) * 2 * spreadVx;
      const vy = baseVy - this.sim.random() * 4.5;
      this.debris.push({
        x: x + (this.sim.random() - 0.5) * 24,
        y: y + (this.sim.random() - 0.5) * 16,
        vx,
        vy,
        angle: this.sim.random() * Math.PI * 2,
        spin: (this.sim.random() - 0.5) * 0.32,
        size: sizeLo + this.sim.random() * (sizeHi - sizeLo),
        seed: this.sim.random(),
        born: now,
        life: lifeMs + this.sim.random() * 400,
        kind,
      });
    }
  }

  /** Trigger a Hanging Canopy Coconut, Tiki Gong, or Obsidian Lantern to plummet onto the Chomper below. */
  private releaseDrop(drop: CanopyDropState, vxBias = 0) {
    if (drop.state !== 'hanging') return;
    drop.state = 'falling';
    drop.droppedAt = this.sim.now;
    drop.vx = vxBias;
    drop.vy = 1.6;
    const debrisKind: SizzleDebrisKind = drop.def.kind === 'gong' ? 'gong' : drop.def.kind === 'lantern' ? 'basalt' : 'bamboo';
    this.emitDebris(drop.x, drop.y - 16, 6, debrisKind, 3.2, -1.8, 6, 12, 650);
  }

  /** Trigger the Tiki Counterweight Ladle to hoist the submerged Stone Spa Bridge dry out of the caldera. */
  private triggerCounterweight(label?: string) {
    const now = this.sim.now;
    const cw = this.counterweight;
    const wasDry = cw.bridgeRaise > 0.7;
    cw.bridgeHoldUntil = Math.max(cw.bridgeHoldUntil, now + S.bridgeHoldMs);
    cw.ladleDrop = 1;
    this.emitDebris(sizzle.counterweight.ladleX, sizzle.counterweight.ladleY, 10, 'spark', 4.6, -4.5, 6, 14, 750);
    this.emittingSelf = true;
    this.sim.emit({ type: 'boulderSmash', x: sizzle.counterweight.ladleX, y: sizzle.counterweight.ladleY, r: 22 });
    this.emittingSelf = false;
    if (!wasDry) {
      this.sim.powers.refund(8);
      this.sim.message(label ?? 'Counterweight slammed! Stone Spa Bridge rising!');
      const near = this.sim.garys.find((gr) => gr.alive && Math.abs(gr.x - sizzle.counterweight.craneX) < 420);
      if (near) {
        near.say('ooh fancy bridge!!', 1300, 'thanks');
      }
    }
  }

  /** Wedge a smoking pale-pumice Boulder Cork into a Pressure-Linked Source Blowhole. */
  private plugWithBoulder(link: PressureLinkState) {
    const now = this.sim.now;
    const wasPlugged = link.plugged;
    link.boulderCorkUntil = Math.max(link.boulderCorkUntil, now + S.boulderCorkMs);
    this.emitDebris(link.def.sourceBlowholeX, link.sourceGroundY - 24, 12, 'steam', 5.2, -5.8, 8, 16, 850);
    this.emitDebris(link.def.sourceBlowholeX, link.sourceGroundY - 20, 6, 'basalt', 4.2, -4.5, 7, 13, 750);
    if (!wasPlugged) {
      this.sim.powers.refund(8);
      this.sim.message('Blowhole corked! Pressure surging into uphill Super-Vent!');
    }
  }

  /** Tip a Leaning Tiki Totem over onto its adjacent Pressure-Linked Source Blowhole. */
  private tipTotem(link: PressureLinkState) {
    if (link.totemState !== 'leaning') return;
    link.totemState = 'falling';
    link.totemFallAt = this.sim.now;
    this.emitDebris(link.def.totemX, link.sourceGroundY - 38, 8, 'bamboo', 3.8, -3.5, 7, 14, 700);
  }

  /** Blast the Grand Crater Cork skyward, launching Gary cleanly over the Crater Rim toward the sun! */
  private popCraterCork(byPlayer: boolean) {
    const cork = this.craterCork;
    if (cork.state === 'launched' || cork.state === 'tipped') return;
    const now = this.sim.now;
    cork.state = 'launched';
    cork.triggeredAt = now;
    cork.plumeUntil = now + 1850;
    cork.poppedByPlayer = byPlayer;
    cork.vx = 1.6;
    cork.vy = -15.5;
    Body.setPosition(cork.body, { x: cork.x, y: OFF_Y });

    this.emitDebris(cork.x, cork.y, 18, 'steam', 7.2, -9.5, 10, 22, 1200);
    this.emitDebris(cork.x, cork.y + 8, 12, 'lava', 6.4, -8.5, 7, 15, 1000);
    this.emitDebris(cork.x, cork.y, 10, 'basalt', 6.8, -7.8, 8, 16, 1000);
    this.sim.emit({ type: 'geyserErupt', x: cork.x, y: cork.y });

    let launchedAny = false;
    for (const g of this.sim.garys) {
      if (g.alive && Math.abs(g.x - cork.x) <= 145 && Math.abs(g.y - cork.y) <= 135) {
        g.interruptPray(now);
        Body.setVelocity(g.body, {
          x: Math.max(g.body.velocity.x, S.corkLaunchVx),
          y: -S.corkLaunchVy,
        });
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 1600);
        g.lastGroundAt = -1e9;
        g.lastGodTouchAt = now;
        g.say('WOOHOO SPA FLIGHT!!', 1500, 'thanks');
        launchedAny = true;
      }
    }
    if (launchedAny) {
      this.sim.powers.refund(10);
      this.sim.message('Crater Cork blown! Next stop: the sun!');
    }
  }

  /** Called by Sim whenever the player drags a Gust. */
  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    if (strength < 1.8) return;

    // 1) Gust snaps hanging Canopy Coconuts / Tiki Gongs / Obsidian Lanterns loose.
    for (const drop of this.drops) {
      if (drop.state !== 'hanging') continue;
      if (Math.hypot(x - drop.x, y - drop.y) <= S.dropTriggerRadius + 46) {
        this.releaseDrop(drop, dx * 2.2);
      }
    }

    // 2) Gust blasts the notched loose basalt counterweight rock right off its shelf into the Magma Ladle!
    const cw = this.counterweight;
    if (cw.rockState === 'perched') {
      const dShelf = Math.hypot(x - cw.rockX, y - cw.rockY);
      const dLadle = Math.hypot(x - sizzle.counterweight.ladleX, y - sizzle.counterweight.ladleY);
      if ((dShelf <= 155 || dLadle <= 140) && dx >= 0.15) {
        cw.rockState = 'falling';
        cw.rockVx = 4.6;
        cw.rockVy = -2.2;
        this.emitDebris(cw.rockX, cw.rockY, 6, 'bamboo', 3.4, -2.5, 6, 12, 650);
      }
    }

    // 3) Gust topples Leaning Tiki Plug Totems right onto their Pressure-Linked Source Blowhole!
    for (const link of this.pressureLinks) {
      if (link.totemState !== 'leaning') continue;
      const d = Math.hypot(x - link.def.totemX, y - (link.sourceGroundY - 52));
      if (d <= 155 && dx >= 0.1) {
        this.tipTotem(link);
      }
    }

    // 4) Gust pops the Grand Crater Cork (when Gary is boarding/near it)!
    const cork = this.craterCork;
    if ((cork.state === 'seated' || cork.state === 'trembling') && Math.hypot(x - cork.x, y - cork.y) <= 185) {
      if (dy < -0.15 || dx > 0.25 || strength >= 3.0) {
        this.popCraterCork(true);
      }
    }
  }

  /** Listen to SimEvents (Sky Boulder impacts, Tether latches, Nimbus bounces, Chrono pops). */
  onEvent(ev: SimEvent) {
    if (this.emittingSelf) return;
    const now = this.sim.now;
    if (ev.type === 'boulderSmash') {
      // Canopy drops: Sky Boulder knocking them down
      for (const drop of this.drops) {
        if (drop.state === 'hanging' && Math.abs(ev.x - drop.x) <= S.dropTriggerRadius) {
          this.releaseDrop(drop, 0);
        }
      }
      // Counterweight ladle or rock shelf
      const cw = sizzle.counterweight;
      if (Math.hypot(ev.x - cw.ladleX, ev.y - cw.ladleY) <= S.ladleHitRadius + 30 || Math.abs(ev.x - cw.craneX) <= 105) {
        this.triggerCounterweight('Sky Boulder slams the Magma Ladle — Spa Bridge rising!');
      }
      // Pressure-linked Source Blowhole Boulder Cork or Leaning Totem
      for (const link of this.pressureLinks) {
        if (Math.abs(ev.x - link.def.sourceBlowholeX) <= S.corkDropRadius) {
          this.plugWithBoulder(link);
        } else if (link.totemState === 'leaning' && Math.abs(ev.x - link.def.totemX) <= 88) {
          this.tipTotem(link);
        }
      }
      // Pumice Raft chain pop catapult!
      if (now - this.lastRaftPopAt > 450) {
        for (const raft of this.rafts) {
          if (Math.abs(ev.x - raft.x) <= raft.width * 0.65 && Math.abs(ev.y - raft.y) <= 95) {
            this.lastRaftPopAt = now;
            raft.popOffset = -20;
            raft.sinkFrac = 0;
            this.emitDebris(raft.x, raft.y, 8, 'lava', 4.5, -5.0, 6, 13, 700);
            for (const g of this.sim.garys) {
              if (g.alive && Math.abs(g.x - raft.x) <= raft.width * 0.72 && Math.abs(g.feetY - raft.y) <= 42) {
                Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 5.4), y: -S.raftPopVy });
                g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
                g.lastGroundAt = -1e9;
              }
            }
          }
        }
      }
      // Grand Crater Cork pop
      const cork = this.craterCork;
      if ((cork.state === 'seated' || cork.state === 'trembling') && Math.abs(ev.x - cork.x) <= 130) {
        this.popCraterCork(true);
      }
    } else if (ev.type === 'tetherLatch') {
      // Halo Tether latching near a Canopy Drop yanks it loose!
      for (const drop of this.drops) {
        if (drop.state === 'hanging' && Math.hypot(ev.x - drop.x, ev.y - drop.y) <= S.dropTriggerRadius + 30) {
          this.releaseDrop(drop, 0);
        }
      }
      // Halo Tether latching Gary over the trembling Crater Cork blows the cork underneath him!
      const cork = this.craterCork;
      if (
        ev.kind === 'gary' &&
        (cork.state === 'seated' || cork.state === 'trembling') &&
        this.sim.garys.some((gr) => gr.alive && Math.abs(gr.x - cork.x) <= 135) &&
        cork.boardedAt > 0
      ) {
        this.popCraterCork(true);
      }
    } else if (ev.type === 'nimbusBounce' && ev.kind === 'gary') {
      const cork = this.craterCork;
      if ((cork.state === 'seated' || cork.state === 'trembling') && Math.abs(ev.x - cork.x) <= 145) {
        this.popCraterCork(true);
      }
    }
  }

  /** Step all Mt. Sizzle set pieces once per 60 Hz sim tick. */
  tick() {
    const now = this.sim.now;
    const dt = TICK_MS / 1000;
    const g = this.sim.gary;

    this.tickDebris(now);
    this.tickCanopy(now, dt, g);
    this.tickRafts(now, dt, g);
    this.tickCounterweight(now, dt);
    this.tickPressureLinks(now, dt, g);
    this.tickCraterCork(now, dt, g);
    this.advanceCheckpoints();
  }

  private readonly lastCheckpointIdxBySlot: Record<1 | 2, number> = { 1: -1, 2: -1 };

  private advanceCheckpoints() {
    if (this.sim.modifiers.ironGary) return;
    for (const g of this.sim.garys) {
      if (!g.alive) continue;
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      for (let i = this.lastCheckpointIdxBySlot[slot] + 1; i < sizzle.checkpoints.length; i++) {
        const cx = sizzle.checkpoints[i];
        if (g.x >= cx) {
          this.lastCheckpointIdxBySlot[slot] = i;
          if (slot === 1) this.lastCheckpointIdx = i;
          this.sim.advanceTrailCheckpoint(g, cx, this.sim.heightAt(cx) - GARY.radius - 4);
        }
      }
    }
  }

  private tickDebris(now: number) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      if (now - d.born >= d.life) {
        this.debris.splice(i, 1);
        continue;
      }
      const grav = d.kind === 'steam' ? -0.05 : d.kind === 'spark' ? 0.08 : 0.28;
      d.vy += grav;
      d.vx *= d.kind === 'steam' ? 0.96 : 0.99;
      d.x += d.vx;
      d.y += d.vy;
      d.angle += d.spin;
    }
  }

  private tickCanopy(now: number, dt: number, _g: Sim['gary']) {
    if (this.springRecoil > 0) {
      this.springRecoil = Math.max(0, this.springRecoil - dt * 3.2);
    }

    // Welcome Gate bunting pop!
    for (const g of this.sim.garys) {
      if (this.welcomeGateCrossedAt < 0 && g.alive && g.x >= sizzle.welcomeGateX) {
        this.welcomeGateCrossedAt = now;
        this.emitDebris(sizzle.welcomeGateX, this.sim.terrain.heightAt(sizzle.welcomeGateX) - 70, 10, 'bamboo', 4.4, -4.2, 6, 13, 850);
        if (now >= g.speech.until) g.say('ooh warm jacuzzi!!', 1300, 'babble');
        break;
      }
    }

    // Bamboo Spring-Bough at tip of High Canopy Deck #2 -> vaults Gary over LavaPit #2 onto Deck #3!
    const sb = sizzle.springBough;
    for (const g of this.sim.garys) {
      if (
        g.alive &&
        !this.sim.won &&
        now - this.lastSpringAt >= 480 &&
        Math.abs(g.x - sb.x) <= sb.width * 0.55 &&
        g.feetY >= sb.y - 16 &&
        g.feetY <= sb.y + 22 &&
        g.body.velocity.y >= -1.4
      ) {
        this.lastSpringAt = now;
        this.springRecoil = 1;
        g.interruptPray(now);
        Body.setVelocity(g.body, {
          x: Math.max(g.body.velocity.x, S.springBoughVx),
          y: -S.springBoughVy,
        });
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 560);
        g.lastGroundAt = -1e9;
        this.sim.emit({ type: 'mushroomBounce', x: sb.x, y: sb.y });
        this.emitDebris(sb.x, sb.y, 7, 'bamboo', 4.0, -4.0, 6, 12, 700);
      }
    }

    // Hanging Canopy Coconuts, Tiki Gong & Obsidian Lantern
    const chompers = this.sim.hazardsOf(ChomperPlant);
    const boulders = this.sim.hazardsOf(RollingBoulder);
    for (const drop of this.drops) {
      drop.previousX = drop.x;
      drop.previousY = drop.y;

      if (drop.state === 'hanging') {
        drop.sway = Math.sin(now * 0.0032 + drop.def.id * 1.7) * 0.12;
        // Sky Boulder passing straight down through the one-way canopy deck knocks the drop loose!
        for (const rock of boulders) {
          if (rock.removed || !rock.godMade) continue;
          if (Math.hypot(rock.body.position.x - drop.x, rock.body.position.y - drop.y) <= S.dropTriggerRadius * 0.72) {
            this.releaseDrop(drop, rock.body.velocity.x * 0.2);
            break;
          }
        }
        continue;
      }

      if (drop.state === 'falling') {
        if (this.sim.powers.isPointInChrono(drop.x, drop.y)) continue;
        drop.vy = Math.min(16, drop.vy + 0.48);
        drop.x += drop.vx;
        drop.y += drop.vy;
        drop.angle += 0.18;

        // Check direct hit into target Chomper's jaws!
        let clogged = false;
        for (const ch of chompers) {
          if (ch.removed || ch.state === 'clogged') continue;
          const m = ch.mouthPos;
          if (Math.hypot(drop.x - m.x, drop.y - m.y) <= 64) {
            ch.clog(now, false);
            this.sim.powers.refund(8);
            const label =
              drop.def.kind === 'gong'
                ? 'Tiki Gong bonks the Chomper!'
                : drop.def.kind === 'lantern'
                  ? 'Obsidian Lantern clogs the Chomper!'
                  : 'Canopy Coconut clogs the Chomper!';
            this.sim.message(`${label} +8 Faith`);
            const debrisKind: SizzleDebrisKind =
              drop.def.kind === 'gong' ? 'gong' : drop.def.kind === 'lantern' ? 'basalt' : 'coconut';
            this.emitDebris(m.x, m.y, 12, debrisKind, 5.2, -5.2, 8, 16, 850);
            drop.state = 'smashed';
            clogged = true;
            break;
          }
        }
        if (clogged) continue;

        const floorY = this.sim.terrain.heightAt(drop.x);
        if (drop.y >= floorY - 12) {
          drop.state = 'smashed';
          const debrisKind: SizzleDebrisKind =
            drop.def.kind === 'gong' ? 'gong' : drop.def.kind === 'lantern' ? 'basalt' : 'coconut';
          this.emitDebris(drop.x, floorY - 10, 10, debrisKind, 4.6, -4.5, 7, 14, 800);
        }
      }
    }
  }

  private tickRafts(now: number, dt: number, _g: Sim['gary']) {
    for (const raft of this.rafts) {
      raft.previousY = raft.y;
      const pit = this.pits[raft.def.pitIndex];
      const baseSurface = pit ? pit.currentSurfaceY : raft.def.surfaceY;
      raft.frozen = Boolean(this.sim.powers.isPointInChrono(raft.x, raft.y));

      const rider = this.sim.garys.find(
        (gr) =>
          gr.alive &&
          !this.sim.won &&
          Math.abs(gr.x - raft.x) <= raft.width * 0.5 + GARY.radius * 0.45 &&
          gr.feetY >= raft.y - 16 &&
          gr.feetY <= raft.y + 24 &&
          gr.body.velocity.y >= -2.5,
      );
      const onRaft = Boolean(rider);
      raft.garyOn = onRaft;

      if (!raft.frozen) {
        if (onRaft && rider) {
          raft.sinkFrac = Math.min(1, raft.sinkFrac + (dt * 1000) / Math.max(900, S.raftSinkMs));
          const offsetX = clamp((rider.x - raft.x) / (raft.width * 0.5), -1, 1);
          raft.tilt += (offsetX * 0.14 - raft.tilt) * 0.18;
          if (now - raft.privateLastHissAt > 240) {
            raft.privateLastHissAt = now;
            this.emitDebris(raft.x + offsetX * 36, baseSurface - 4, 2, 'steam', 1.8, -2.6, 7, 13, 600);
          }
        } else {
          raft.sinkFrac = Math.max(0, raft.sinkFrac - dt * 0.85);
          raft.tilt *= 0.88;
        }
        if (raft.popOffset < 0) {
          raft.popOffset = Math.min(0, raft.popOffset + dt * 52);
        }
      }

      // Deck starts 22 px above live magma surface; sinking lowers it beneath currentSurfaceY so LavaPit toasts lingerers.
      raft.y = baseSurface - 22 + raft.sinkFrac * S.raftMaxSink + raft.popOffset;
      Body.setPosition(raft.body, { x: raft.x, y: raft.y + 11 });
    }
  }

  private tickCounterweight(now: number, dt: number) {
    const cw = this.counterweight;
    const def = sizzle.counterweight;
    cw.previousRockX = cw.rockX;
    cw.previousRockY = cw.rockY;
    cw.previousBridgeRaise = cw.bridgeRaise;
    cw.previousBridgeY = cw.bridgeY;

    const bridgeCx = (def.bridgeX1 + def.bridgeX2) * 0.5;
    cw.frozen =
      Boolean(this.sim.powers.isPointInChrono(def.ladleX, def.ladleY)) ||
      Boolean(this.sim.powers.isPointInChrono(bridgeCx, cw.bridgeY));

    // Step loose basalt counterweight rock rolling off the bamboo shelf into the Magma Ladle.
    if (cw.rockState === 'falling' && !cw.frozen) {
      cw.rockVy = Math.min(12, cw.rockVy + 0.36);
      cw.rockX += cw.rockVx;
      cw.rockY += cw.rockVy;
      if (Math.hypot(cw.rockX - def.ladleX, cw.rockY - def.ladleY) <= 44 || cw.rockY >= def.ladleY + 18) {
        cw.rockState = 'inLadle';
        cw.rockX = def.ladleX;
        cw.rockY = def.ladleY;
        this.triggerCounterweight('Basalt counterweight drops into the Ladle — Spa Bridge rising!');
      }
    }

    // Check airborne LavaBombs (e.g. tethered Wrecking Ball or Gust-deflected!) striking the Magma Ladle!
    for (const bomb of this.sim.hazardsOf(LavaBomb)) {
      if (bomb.removed || bomb.phase !== 'airborne') continue;
      if (Math.hypot(bomb.x - def.ladleX, bomb.y - def.ladleY) <= S.ladleHitRadius * 0.65) {
        bomb.destroy();
        this.triggerCounterweight('Lava Bomb slams the Magma Ladle — Spa Bridge rising!');
      }
    }

    // Check Sky Boulders falling directly past the Magma Ladle before terrain impact!
    for (const rock of this.sim.hazardsOf(RollingBoulder)) {
      if (rock.removed || !rock.godMade) continue;
      if (Math.hypot(rock.body.position.x - def.ladleX, rock.body.position.y - def.ladleY) <= S.ladleHitRadius * 0.68) {
        rock.smash();
        this.triggerCounterweight('Sky Boulder slams the Magma Ladle — Spa Bridge rising!');
      }
    }

    if (cw.frozen && now < cw.bridgeHoldUntil) {
      cw.bridgeHoldUntil += TICK_MS;
    }

    const pit = this.pits[def.pitIndex];
    const subY = (pit ? pit.currentSurfaceY : def.pitSurfaceY) + S.bridgeSubmergeDepth;
    const travelPx = Math.max(20, subY - def.bridgeDryY);
    const rate = S.bridgeRaiseSpeed / travelPx;

    if (!cw.frozen) {
      if (now < cw.bridgeHoldUntil) {
        cw.bridgeRaise = Math.min(1, cw.bridgeRaise + dt * rate);
      } else {
        cw.bridgeRaise = Math.max(0, cw.bridgeRaise - dt * rate * 0.35);
      }
      cw.ladleDrop += ((cw.bridgeRaise > 0.1 ? 1 : 0) - cw.ladleDrop) * 0.14;
    }

    if (cw.bridgeRaise > 0.12 && cw.bridgeRaise < 0.96 && now - cw.privateLastDripAt > 180) {
      cw.privateLastDripAt = now;
      const dx = def.bridgeX1 + this.sim.random() * (def.bridgeX2 - def.bridgeX1);
      this.emitDebris(dx, cw.bridgeY + 12, 2, 'lava', 1.2, 0.8, 6, 11, 550);
    }

    cw.bridgeY = subY + (def.bridgeDryY - subY) * cw.bridgeRaise;
    Body.setPosition(cw.bridgeBody, { x: bridgeCx, y: cw.bridgeY + 12 });
    if (pit) {
      const dry = cw.bridgeRaise > 0.72;
      pit.bridgedAtRim = dry;
      pit.bridgedSpan = dry ? { x1: def.bridgeX1, x2: def.bridgeX2 } : null;
      if (dry) {
        for (const gr of this.sim.garys) {
          if (gr.target === pit && gr.x <= def.bridgeX2 - 24) {
            gr.loseInterest(now, 'ooh dry bridge!!', 1200, 'thanks');
          }
        }
      }
    }
  }

  private tickPressureLinks(now: number, dt: number, _g: Sim['gary']) {
    const boulders = this.sim.hazardsOf(RollingBoulder);

    for (const link of this.pressureLinks) {
      link.previousTotemAngle = link.totemAngle;
      link.liftingGary = false;

      // Step toppling Leaning Tiki Plug Totem onto Source Blowhole.
      if (link.totemState === 'falling') {
        const p = clamp((now - link.totemFallAt) / 380, 0, 1);
        link.totemAngle = 0.14 + p * (Math.PI * 0.46 - 0.14);
        if (p >= 1) {
          link.totemState = 'plugged';
          const wasPlugged = link.plugged;
          link.totemPlugUntil = now + S.totemPlugMs;
          this.emitDebris(link.def.sourceBlowholeX, link.sourceGroundY - 16, 10, 'steam', 4.6, -5.2, 8, 15, 800);
          if (!wasPlugged) {
            this.sim.powers.refund(8);
            this.sim.message('Tiki Totem plugs the Blowhole! Uphill Super-Vent firing!');
          }
        }
      } else if (link.totemState === 'plugged' && now >= link.totemPlugUntil) {
        link.totemState = 'leaning';
        link.totemAngle = 0.14;
      }

      // Direct Sky Boulder drop onto Source Blowhole wedges a pale-pumice Boulder Cork cleanly
      // before terrain contact so corking an active vent never accidentally smites Gary beside it!
      for (const rock of boulders) {
        if (rock.removed || !rock.godMade) continue;
        const bx = rock.body.position.x;
        const by = rock.body.position.y;
        if (Math.abs(bx - link.def.sourceBlowholeX) <= S.corkDropRadius * 0.85 && by >= link.sourceGroundY - 104) {
          for (const gr of this.sim.garys) {
            if (gr.alive && Math.abs(gr.x - link.def.sourceBlowholeX) <= 115) {
              gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 420);
            }
          }
          rock.destroy();
          this.plugWithBoulder(link);
        }
      }

      const bh = this.blowholes.find((b) => Math.abs(b.def.x - link.def.sourceBlowholeX) < 12);
      link.earthCapped = this.sim.powers.pillars.some(
        (p) => p.phase !== 'windup' && p.h > 14 && Math.abs(p.x - link.def.sourceBlowholeX) <= 68,
      );
      link.chronoCapped = Boolean(this.sim.powers.isPointInChrono(link.def.sourceBlowholeX, link.sourceGroundY - 36));
      const externalUntil = Math.max(link.boulderCorkUntil, link.totemPlugUntil);
      if (bh && externalUntil > now) {
        bh.externalCapUntil = Math.max(bh.externalCapUntil, externalUntil);
      }

      link.plugged = link.earthCapped || link.chronoCapped || externalUntil > now;
      const targetP = link.plugged ? 1 : 0;
      link.pressure += (targetP - link.pressure) * clamp(dt * 4.5, 0, 1);

      // Super-Vent B plume physics: gentle safe thermal when idle, towering turquoise-gold rocket when plugged!
      const ventX = link.def.superVentX;
      const ventY = link.superVentGroundY;
      const curH = S.baseVentHeight + (S.superPlumeHeight - S.baseVentHeight) * link.pressure;
      const halfW = 68 + 26 * link.pressure;

      if (link.pressure > 0.35 && now - link.privateLastPulseAt > 170) {
        link.privateLastPulseAt = now;
        this.emitDebris(ventX, ventY - 18, 2, 'steam', 2.4, -7.2, 8, 16, 820);
      }

      for (const gr of this.sim.garys) {
        if (
          gr.alive &&
          !this.sim.won &&
          !gr.inRespawnProtection(now) &&
          Math.abs(gr.x - ventX) <= halfW + GARY.radius * 0.5 &&
          gr.y <= ventY + 12 &&
          gr.y >= ventY - curH
        ) {
          const superActive = link.pressure >= 0.45;
          const airborne = !gr.grounded(now) || now - gr.lastGodTouchAt < 750;
          if (superActive || airborne) {
            link.liftingGary = true;
            const v = gr.body.velocity;
            const lift = superActive ? S.superPlumeLift : S.superPlumeLift * 0.45;
            const maxVy = superActive ? S.superPlumeMaxVy : S.superPlumeMaxVy * 0.58;
            const nextVy = Math.max(-maxVy, v.y - lift);
            const nextVx = superActive
              ? Math.min(GARY.maxGroundSpeed, Math.max(v.x, S.superPlumeForwardVx))
              : Math.max(v.x, 3.6);
            Body.setVelocity(gr.body, { x: nextVx, y: nextVy });
            gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 320);
            gr.lastGroundAt = -1e9;
          }
        }
      }
    }
  }

  private tickCraterCork(now: number, dt: number, _g: Sim['gary']) {
    const cork = this.craterCork;
    const def = sizzle.craterCork;
    cork.previousX = cork.x;
    cork.previousY = cork.y;
    cork.previousAngle = cork.angle;

    if (cork.state === 'launched') {
      cork.vy += 0.35;
      cork.x += cork.vx;
      cork.y += cork.vy;
      cork.angle += 0.16;
      return;
    }

    if (cork.state === 'tipped') {
      cork.angle = Math.min(1.18, cork.angle + dt * 4.5);
      cork.y = Math.min(def.y + 115, cork.y + dt * 210);
      return;
    }

    // Tremble on approach!
    const approver = this.sim.garys.find((gr) => gr.alive && gr.x >= def.triggerX);
    if (cork.state === 'seated' && approver) {
      cork.state = 'trembling';
      if (!cork.warned) {
        cork.warned = true;
        approver.say('comfy warm rock!!', 1350, 'babble');
      }
    }

    const riders = this.sim.garys.filter(
      (gr) =>
        gr.alive &&
        !this.sim.won &&
        Math.abs(gr.x - cork.x) <= def.width * 0.56 &&
        gr.feetY >= cork.y - 18 &&
        gr.feetY <= cork.y + 30,
    );
    const onCork = riders.length > 0;

    // Capping Blowhole #4 right beside the throat with Raise Earth over-pressurizes the Crater Cork and pops it!
    const bh4Capped = this.sim.powers.pillars.some(
      (p) => p.phase !== 'windup' && p.h > 14 && Math.abs(p.x - def.blowholeX) <= 68,
    );
    if (bh4Capped && (onCork || this.sim.garys.some((gr) => gr.alive && Math.abs(gr.x - cork.x) <= 125))) {
      this.popCraterCork(true);
      return;
    }

    // Chrono Bubble Slipstream on the Crater Cork pops it with a clean launch!
    if (onCork && this.sim.powers.isPointInChrono(cork.x, cork.y)) {
      this.popCraterCork(true);
      return;
    }

    if (onCork) {
      if (cork.boardedAt < 0) {
        cork.boardedAt = now;
        this.emitDebris(cork.x, cork.y - 10, 6, 'steam', 3.4, -4.4, 7, 14, 750);
      }
      // Hold Gary admiring the warm trembling cork during buildup so he doesn't stroll off the far lip before pop!
      for (const r of riders) {
        if (cork.state === 'trembling' && now - r.lastGodTouchAt > 260) {
          const pull = clamp((cork.x - r.x) * 0.035, -1.6, 1.6);
          Body.setVelocity(r.body, { x: r.body.velocity.x * 0.68 + pull, y: r.body.velocity.y });
        }
      }
      cork.pressure = clamp((now - cork.boardedAt) / Math.max(1200, S.corkTiltFailMs), 0, 1);
      // Unpopped past corkTiltFailMs -> tips aside into the Crater Throat lava fairly!
      if (cork.pressure >= 1) {
        cork.state = 'tipped';
        Body.setPosition(cork.body, { x: cork.x, y: OFF_Y });
        this.emitDebris(cork.x, cork.y, 10, 'lava', 4.6, -5.2, 7, 14, 800);
        for (const r of riders) Body.setVelocity(r.body, { x: 0.6, y: 2.5 });
      }
    } else if (cork.state === 'trembling') {
      cork.pressure = Math.max(0.15, cork.pressure - dt * 0.6);
    }

    if (cork.state === 'seated' || cork.state === 'trembling') {
      const jitterY = cork.state === 'trembling' ? Math.sin(now * 0.045) * (1.2 + cork.pressure * 3.2) : 0;
      Body.setPosition(cork.body, { x: cork.x, y: cork.y + 18 + jitterY });
    }
  }

  /** Reset all set pieces cleanly for respawn, checkpoint reload, or `?at=` start. */
  reset(startX: number) {
    this.generation++;
    this.debris.length = 0;
    this.springRecoil = 0;
    this.lastSpringAt = -1e9;
    this.lastRaftPopAt = -1e9;
    this.welcomeGateCrossedAt = startX > sizzle.welcomeGateX ? 0 : -Infinity;
    this.lastCheckpointIdx = -1;
    for (let i = 0; i < sizzle.checkpoints.length; i++) {
      if (startX >= sizzle.checkpoints[i] - 20) this.lastCheckpointIdx = i;
    }
    this.lastCheckpointIdxBySlot[1] = this.lastCheckpointIdx;
    this.lastCheckpointIdxBySlot[2] = this.lastCheckpointIdx;

    for (const drop of this.drops) {
      drop.state = startX > drop.def.x + 120 ? 'smashed' : 'hanging';
      drop.x = drop.def.x;
      drop.y = drop.def.y;
      drop.previousX = drop.def.x;
      drop.previousY = drop.def.y;
      drop.vx = 0;
      drop.vy = 0;
      drop.angle = 0;
      drop.sway = 0;
      drop.droppedAt = -Infinity;
    }

    for (const raft of this.rafts) {
      const pit = this.pits[raft.def.pitIndex];
      const baseSurface = pit ? pit.currentSurfaceY : raft.def.surfaceY;
      raft.sinkFrac = 0;
      raft.popOffset = 0;
      raft.tilt = 0;
      raft.frozen = false;
      raft.garyOn = false;
      raft.y = baseSurface - 22;
      raft.previousY = raft.y;
      raft.privateLastHissAt = -1e9;
      Body.setPosition(raft.body, { x: raft.x, y: raft.y + 11 });
    }

    const cw = this.counterweight;
    const cwDef = sizzle.counterweight;
    const bridgeCx = (cwDef.bridgeX1 + cwDef.bridgeX2) * 0.5;
    const subY = cwDef.pitSurfaceY + S.bridgeSubmergeDepth;
    cw.rockState = 'perched';
    cw.rockX = cwDef.shelfX;
    cw.rockY = cwDef.shelfY;
    cw.previousRockX = cwDef.shelfX;
    cw.previousRockY = cwDef.shelfY;
    cw.rockVx = 0;
    cw.rockVy = 0;
    cw.bridgeRaise = 0;
    cw.previousBridgeRaise = 0;
    cw.bridgeHoldUntil = -Infinity;
    cw.ladleDrop = 0;
    cw.frozen = false;
    cw.bridgeY = subY;
    cw.previousBridgeY = subY;
    cw.privateLastDripAt = -1e9;
    Body.setPosition(cw.bridgeBody, { x: bridgeCx, y: subY + 12 });
    const cwPit = this.pits[cwDef.pitIndex];
    if (cwPit) {
      cwPit.bridgedAtRim = false;
      cwPit.bridgedSpan = null;
    }

    for (const link of this.pressureLinks) {
      link.totemState = 'leaning';
      link.totemAngle = 0.14;
      link.previousTotemAngle = 0.14;
      link.totemFallAt = -Infinity;
      link.totemPlugUntil = -Infinity;
      link.boulderCorkUntil = -Infinity;
      link.earthCapped = false;
      link.chronoCapped = false;
      link.plugged = false;
      link.pressure = 0;
      link.liftingGary = false;
      link.privateLastPulseAt = -1e9;
    }

    const cork = this.craterCork;
    const cDef = sizzle.craterCork;
    cork.state = startX > cDef.rimX ? 'launched' : 'seated';
    cork.x = cDef.x;
    cork.y = cDef.y;
    cork.previousX = cDef.x;
    cork.previousY = cDef.y;
    cork.vx = 0;
    cork.vy = 0;
    cork.angle = 0;
    cork.previousAngle = 0;
    cork.pressure = 0;
    cork.boardedAt = -Infinity;
    cork.triggeredAt = -Infinity;
    cork.plumeUntil = -Infinity;
    cork.warned = false;
    cork.poppedByPlayer = false;
    Body.setPosition(cork.body, { x: cDef.x, y: cork.state === 'launched' ? OFF_Y : cDef.y + 18 });
  }
}

import Matter from 'matter-js';
import { POND, POWERS, SUNNY, TICK_MS } from './config';
import { Bear, BoulderZone, Chasm, RollingBoulder, StormCloud } from './hazards';
import type { Sim, SimEvent } from './sim';

export type SunnyDebrisKind = 'wood' | 'paint' | 'rock' | 'spark' | 'water' | 'fruit' | 'leaf';

export interface SunnyDebris {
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
  kind: SunnyDebrisKind;
}

export interface HatState {
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vx: number;
  vy: number;
  angle: number;
  previousAngle: number;
  spin: number;
  gusted: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Mountain-local set-piece director for Sunny Foothills (CASE #001 · ORIENTATION).
 *
 * Adds 4 lightweight, destructible physical gags that show each starter power's purpose
 * through immediate cause-and-effect while leaving core hazards, fairness, and bots intact.
 */
export class SunnyRun {
  generation = 0;
  readonly debris: SunnyDebris[] = [];

  // Beat 1: Base Camp loose picnic hat Gust toy + springy pond diving plank + wet scoop trail.
  readonly hat: HatState = {
    x: SUNNY.hatStartX,
    y: 0,
    previousX: SUNNY.hatStartX,
    previousY: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    previousAngle: 0,
    spin: 0,
    gusted: false,
  };
  plankFlex = 0;
  previousPlankFlex = 0;
  plankSprungAt = -Infinity;
  wetUntil = -Infinity;
  private readonly wasInWaterBySlot: Record<1 | 2, boolean> = { 1: false, 2: false };
  private readonly wetUntilBySlot: Record<1 | 2, number> = { 1: -Infinity, 2: -Infinity };

  // Beat 2: Destructible Bear Picnic campsite + splintering chasm bridge planks.
  picnicBrokenAt = -Infinity;
  bridgeSnappedAt = -Infinity;
  bridgeCreak = 0;
  private wasPanelOpen = false;

  // Beat 3: Sacrificial Tier 1 quarry barricade + teetering Tier 2 domino boulder stack.
  barricadeBrokenAt = -Infinity;
  stackState: 'intact' | 'wobbling' | 'shattered' = 'intact';
  stackShatteredAt = -Infinity;

  // Beat 4: Sacrificial metal trail pole demo lightning bolt + cloud-buster + victory kicker.
  demoBoltAt = -Infinity;
  poleBent = false;
  cloudBustedAt = -Infinity;
  kickerAt = -Infinity;

  private handlingEvent = false;

  constructor(private sim: Sim) {
    this.resetHat();
  }

  private resetHat() {
    const x = SUNNY.hatStartX;
    const y = this.sim.heightAt(x) - 8;
    this.hat.x = this.hat.previousX = x;
    this.hat.y = this.hat.previousY = y;
    this.hat.vx = this.hat.vy = 0;
    this.hat.angle = this.hat.previousAngle = -0.14;
    this.hat.spin = 0;
    this.hat.gusted = false;
  }

  reset(startX = 0) {
    this.generation++;
    this.debris.length = 0;
    this.resetHat();
    this.plankFlex = this.previousPlankFlex = 0;
    this.plankSprungAt = -Infinity;
    this.wetUntil = -Infinity;
    this.wasInWaterBySlot[1] = false;
    this.wasInWaterBySlot[2] = false;
    this.wetUntilBySlot[1] = -Infinity;
    this.wetUntilBySlot[2] = -Infinity;
    this.picnicBrokenAt = startX > SUNNY.picnicX + 160 ? 0 : -Infinity;
    this.bridgeSnappedAt = -Infinity;
    this.bridgeCreak = 0;
    this.wasPanelOpen = false;
    this.barricadeBrokenAt = startX > SUNNY.barricadeX + 120 ? 0 : -Infinity;
    this.stackState = startX > SUNNY.stackX + 80 ? 'shattered' : 'intact';
    this.stackShatteredAt = startX > SUNNY.stackX + 80 ? 0 : -Infinity;
    this.demoBoltAt = startX > SUNNY.demoPoleX + 120 ? 0 : -Infinity;
    this.poleBent = startX > SUNNY.demoPoleX + 120;
    this.cloudBustedAt = -Infinity;
    this.kickerAt = -Infinity;
  }

  spray(x: number, y: number, kind: SunnyDebrisKind, count = 8, dirX = 0) {
    const now = this.sim.now;
    const spark = kind === 'spark';
    const rock = kind === 'rock';
    const water = kind === 'water';
    const leaf = kind === 'leaf';
    for (let i = 0; i < count; i++) {
      const seed = this.sim.random();
      const spread = (this.sim.random() - 0.5) * (spark ? 11 : water ? 8.5 : 10);
      const vx = dirX * (0.4 + this.sim.random() * 0.7) + spread;
      const vy = spark
        ? -2 - this.sim.random() * 8
        : water
          ? -2.4 - this.sim.random() * 3.4
          : leaf
            ? -2.8 - this.sim.random() * 4.5
            : rock
              ? -3.5 - this.sim.random() * 7.5
              : -3.2 - this.sim.random() * 6.8;
      this.debris.push({
        x: x + (this.sim.random() - 0.5) * 26,
        y: y - this.sim.random() * 24,
        vx,
        vy,
        angle: spark ? Math.atan2(vy, vx) : this.sim.random() * Math.PI * 2,
        spin: spark ? 0 : (this.sim.random() - 0.5) * (leaf ? 0.2 : 0.42),
        size: spark ? 0.75 + seed * 0.55 : rock ? 0.75 + seed * 0.65 : 0.75 + seed * 0.6,
        seed,
        born: now,
        life: spark ? 260 + seed * 150 : water ? 520 + seed * 280 : leaf ? 1150 + seed * 450 : 780 + seed * 420,
        kind,
      });
    }
    if (this.debris.length > 64) this.debris.splice(0, this.debris.length - 64);
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    const reach = POWERS.gust.radius + 90;
    // Beat 1: First Gust sends the loose Base Camp picnic hat tumbling/fluttering toward the pond!
    const hd = Math.hypot(this.hat.x - x, this.hat.y - y);
    if (hd < reach && strength > 0.6) {
      const falloff = 1 - 0.5 * (hd / reach);
      const push = strength * falloff;
      this.hat.vx = clamp(this.hat.vx + dx * push * 0.95 + 1.4, -10, 12);
      this.hat.vy = clamp(this.hat.vy + dy * push * 0.8 - 3.6, -11, 4);
      this.hat.spin = clamp(dx * 0.24 + (this.hat.vx >= 0 ? 0.14 : -0.14), -0.35, 0.35);
      if (!this.hat.gusted) {
        this.hat.gusted = true;
        this.spray(this.hat.x, this.hat.y, 'leaf', 6, dx * 4);
      }
    }
    // Gusting over the pond kicks up cheerful water droplets.
    if (x > 870 && x < 1190 && Math.abs(y - 2914) < 130 && strength > 2) {
      this.spray(clamp(x, 910, 1150), 2914, 'water', 5, dx * 3);
    }
  }

  onEvent(event: SimEvent) {
    if (this.handlingEvent) return;
    this.handlingEvent = true;
    try {
      const now = this.sim.now;
      if (event.type === 'boulderSmash') {
        this.spray(event.x, event.y, 'rock', 9);
        this.spray(event.x, event.y, 'spark', 6);
        if (this.stackState !== 'shattered' && Math.abs(event.x - SUNNY.stackX) <= SUNNY.stackHitRadius) {
          this.shatterStack(false);
        }
      } else if (event.type === 'boulderLanded' && event.god) {
        // Proactive Sky Boulder hit directly on the teetering Tier 2 quarry stack!
        if (this.stackState !== 'shattered' && Math.abs(event.x - SUNNY.stackX) <= SUNNY.stackHitRadius) {
          this.shatterStack(true);
        }
        // Sky Boulder landing near Bear Picnic shatters the table too.
        if (this.picnicBrokenAt < 0 && Math.abs(event.x - SUNNY.picnicX) <= 105) {
          this.breakPicnic(0);
        }
        // Sky Boulder landing on the chasm bridge splinters center planks.
        const chasm = this.sim.hazardsOf(Chasm)[0];
        if (chasm && event.x >= chasm.def.x1 && event.x <= chasm.def.x2 && event.y < chasm.def.topY + 40) {
          this.bridgeSnappedAt = now;
          this.spray(event.x, chasm.def.topY, 'wood', 8);
        }
      } else if (event.type === 'hazardCounter' && event.hazard === 'storm' && event.outcome === 'rod') {
        // Beat 4 payoff: pillar overcharges and blasts the grumpy summit cloud away!
        this.cloudBustedAt = now;
        this.spray(event.x, event.y, 'spark', 12);
        const storm = this.sim.hazardsOf(StormCloud)[0];
        if (storm) {
          storm.scatteredUntil = Math.max(storm.scatteredUntil, now + SUNNY.cloudBustMs);
          storm.charge = 0;
        }
      }
    } finally {
      this.handlingEvent = false;
    }
  }

  private breakPicnic(dirX: number) {
    if (this.picnicBrokenAt >= 0) return;
    this.picnicBrokenAt = this.sim.now;
    const y = this.sim.heightAt(SUNNY.picnicX) - 18;
    this.spray(SUNNY.picnicX, y, 'wood', 9, dirX);
    this.spray(SUNNY.picnicX, y - 10, 'fruit', 7, dirX);
    this.spray(SUNNY.picnicX, y - 6, 'leaf', 5, dirX);
  }

  private shatterStack(emitCounter: boolean) {
    if (this.stackState === 'shattered') return;
    const now = this.sim.now;
    this.stackState = 'shattered';
    this.stackShatteredAt = now;
    const sy = this.sim.heightAt(SUNNY.stackX) - 24;
    this.spray(SUNNY.stackX, sy, 'rock', 14, -2.5);
    this.spray(SUNNY.stackX, sy, 'spark', 9);
    this.spray(SUNNY.stackX, sy + 10, 'wood', 6, -1.5);
    // Disarm remaining Tier 2 spawns for this pass so the early smash genuinely clears the slope!
    for (const spawner of this.sim.spawners) {
      if (spawner instanceof BoulderZone && spawner.def.spawn.x > 4000) {
        spawner.disarm();
      }
    }
    this.sim.emit({ type: 'boulderSmash', x: SUNNY.stackX, y: sy, r: 34 });
    if (emitCounter) {
      this.sim.emit({
        type: 'hazardCounter',
        hazard: 'boulder',
        hazardId: -1,
        power: 'boulder',
        outcome: 'bullseye',
        x: SUNNY.stackX,
        y: sy,
      });
      this.sim.message('Quarry stack shattered! Path clear!', 2200);
    }
  }

  private tickHat() {
    const h = this.hat;
    h.previousX = h.x;
    h.previousY = h.y;
    h.previousAngle = h.angle;
    const groundY = this.sim.heightAt(h.x) - 8;
    if (Math.abs(h.vx) < 0.03 && Math.abs(h.vy) < 0.03 && h.y >= groundY - 1) return;
    h.vy += 0.28;
    h.vx *= 0.985;
    h.x = clamp(h.x + h.vx, -120, 960);
    h.y += h.vy;
    h.angle += h.spin;
    const floorY = this.sim.heightAt(h.x) - 8;
    // Float gently if blown all the way onto the pond surface!
    const pondFloor = h.x > 900 && h.x < 1150 ? Math.min(floorY, 2910) : floorY;
    if (h.y > pondFloor) {
      h.y = pondFloor;
      if (h.vy > 1.8) {
        h.vy = -h.vy * 0.38;
        h.vx *= 0.72;
        h.spin *= 0.65;
      } else {
        h.vy = 0;
        h.vx *= 0.84;
        h.spin *= 0.75;
      }
    }
  }

  private tickDebris(now: number) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const bit = this.debris[i];
      if (now - bit.born > bit.life) {
        this.debris.splice(i, 1);
        continue;
      }
      bit.x += bit.vx;
      bit.y += bit.vy;
      if (bit.kind === 'leaf') {
        bit.vy = Math.min(2.1, bit.vy + 0.09);
        bit.vx = bit.vx * 0.96 + Math.sin(now * 0.012 + bit.seed * 12) * 0.16;
      } else if (bit.kind === 'spark') {
        bit.vx *= 0.92;
        bit.vy = bit.vy * 0.92 + 0.08;
        bit.angle = Math.atan2(bit.vy, bit.vx);
      } else {
        bit.vy += bit.kind === 'rock' ? 0.42 : 0.32;
        bit.vx *= 0.988;
      }
      if (bit.kind !== 'spark') bit.angle += bit.spin;
      const floor = this.sim.heightAt(bit.x) - 3;
      if (bit.y > floor && bit.vy > 0) {
        bit.y = floor;
        bit.vy = bit.kind === 'rock' || bit.kind === 'fruit' ? -bit.vy * 0.36 : -bit.vy * 0.22;
        bit.vx *= 0.68;
        bit.spin *= 0.55;
      }
    }
  }

  tick() {
    const { now } = this.sim;
    this.tickDebris(now);
    this.tickHat();

    // Smooth diving plank spring decay
    this.previousPlankFlex = this.plankFlex;
    this.plankFlex *= 0.82;
    if (this.plankFlex < 0.01) this.plankFlex = 0;

    // Beat 2A: Spooked Bear plows straight through the picnic campsite!
    if (this.picnicBrokenAt < 0) {
      const bear = this.sim.hazardsOf(Bear)[0];
      if (bear && bear.scared(now) && Math.abs(bear.x - SUNNY.picnicX) < 165) {
        this.breakPicnic(bear.fleeDir * 4.5);
      }
    }

    // Beat 3A: First Tier 1 rolling boulder smashes straight through the wooden quarry barricade!
    if (this.barricadeBrokenAt < 0) {
      for (const h of this.sim.hazards) {
        if (!(h instanceof RollingBoulder) || h.godMade || h.removed) continue;
        if (Math.abs(h.x - SUNNY.barricadeX) < h.radius + 24 && h.speed > 1.2) {
          this.barricadeBrokenAt = now;
          const by = this.sim.heightAt(SUNNY.barricadeX) - 22;
          this.spray(SUNNY.barricadeX, by, 'paint', 8, -5);
          this.spray(SUNNY.barricadeX, by, 'wood', 8, -4);
          this.spray(SUNNY.barricadeX, by, 'rock', 4, -3);
          break;
        }
      }
    }

    const chasm = this.sim.hazardsOf(Chasm)[0];
    let anyOnBridge = false;
    let anyAlive = false;

    for (const g of this.sim.garys) {
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      if (!g.alive) {
        this.wasInWaterBySlot[slot] = false;
        continue;
      }
      anyAlive = true;

      // Beat 1A: Springy wooden diving plank at the left pond bank (bypassed by high-speed Sprint skims).
      const onPlank =
        g.grounded(now) &&
        !g.inWater &&
        g.x >= SUNNY.plankX - 24 &&
        g.x <= SUNNY.plankX + 18 &&
        g.body.velocity.x < POND.skimSpeed - 1.5;
      if (onPlank && now - this.plankSprungAt > 1400) {
        this.plankSprungAt = now;
        this.plankFlex = 1;
        Matter.Body.setVelocity(g.body, {
          x: Math.max(g.body.velocity.x, SUNNY.plankBounceVx),
          y: -SUNNY.plankBounceVy,
        });
        g.lastGroundAt = -Infinity;
        this.spray(SUNNY.plankX + 26, 2914, 'water', 7, 2);
      }

      // Beat 1B: Splash droplets on pond entry & soggy trail on exit!
      if (g.inWater && !this.wasInWaterBySlot[slot]) {
        this.spray(g.x, 2914, 'water', 10, g.body.velocity.x * 0.4);
      } else if (!g.inWater && this.wasInWaterBySlot[slot]) {
        this.wetUntilBySlot[slot] = now + 950;
        if (slot === 1) this.wetUntil = this.wetUntilBySlot[slot];
        this.spray(g.x, 2914, 'water', 9, g.body.velocity.x * 0.5);
      }
      this.wasInWaterBySlot[slot] = g.inWater;
      if (now < this.wetUntilBySlot[slot] && Math.floor(now / TICK_MS) % 5 === 0) {
        this.spray(g.x, g.y, 'water', 1, -g.body.velocity.x * 0.25);
      }

      // Beat 2B: Chasm rope bridge creaks under any Gary.
      if (chasm && g.x > chasm.def.x1 + 10 && g.x < chasm.def.x2 - 10 && g.y < chasm.def.topY + 12) {
        anyOnBridge = true;
        if (Math.floor(now / TICK_MS) % 18 === 0) {
          this.spray(g.x, chasm.def.topY + 4, 'wood', 1, 0);
        }
      }

      // Beat 3B: Teetering Tier 2 quarry stack starts wobbling visibly as either Gary climbs Tier 2.
      if (this.stackState === 'intact' && g.x >= 3820) {
        this.stackState = 'wobbling';
      }

      // Beat 4A: Harmless demonstration lightning strike on the tall metal trail pole before Storm Knoll!
      if (this.demoBoltAt < 0 && g.x >= SUNNY.demoTriggerX && g.x < SUNNY.demoPoleX - 20) {
        const storm = this.sim.hazardsOf(StormCloud)[0];
        if (storm && !storm.scattered(now)) {
          this.demoBoltAt = now;
          this.poleBent = true;
          const poleTopY = this.sim.heightAt(SUNNY.demoPoleX) - SUNNY.demoPoleHeight;
          this.sim.emit({ type: 'lightning', x: SUNNY.demoPoleX, y: poleTopY, hitGary: false });
          this.spray(SUNNY.demoPoleX, poleTopY, 'spark', 10, -1.5);
        }
      }

      // Beat 4B: Celebratory victory meadow kicker launches Gary playfully toward the Practice Sun!
      if (
        !this.sim.won &&
        this.kickerAt < 0 &&
        g.feetY >= this.sim.heightAt(g.x) - 22 &&
        g.x >= SUNNY.kickerX - 10 &&
        g.x <= SUNNY.kickerX + 42
      ) {
        this.kickerAt = now;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 500);
        Matter.Body.setVelocity(g.body, {
          x: Math.max(g.body.velocity.x, SUNNY.kickerVx),
          y: -SUNNY.kickerVy,
        });
        g.lastGroundAt = -Infinity;
        this.spray(SUNNY.kickerX, this.sim.heightAt(SUNNY.kickerX) - 6, 'leaf', 10, 3);
        this.spray(SUNNY.kickerX, this.sim.heightAt(SUNNY.kickerX) - 10, 'spark', 6, 2);
      }
    }

    if (chasm && anyAlive) {
      this.bridgeCreak = anyOnBridge ? Math.min(1, this.bridgeCreak + 0.08) : this.bridgeCreak * 0.85;
      if (chasm.isPanelOpen && !this.wasPanelOpen) {
        this.bridgeSnappedAt = now;
        this.spray(chasm.midX, chasm.def.topY + 4, 'wood', 10, 0);
      } else if (!chasm.isPanelOpen && this.wasPanelOpen) {
        this.bridgeSnappedAt = -Infinity;
      }
      this.wasPanelOpen = chasm.isPanelOpen;
    }
  }
}

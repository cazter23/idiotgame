import Phaser from 'phaser';
import { ENERGY, POWERS } from './config';
import type { Terrain } from './terrain';

interface Pillar {
  body: MatterJS.BodyType;
  x: number;
  baseY: number;
  targetH: number;
  h: number;
  phase: 'windup' | 'rise' | 'hold' | 'sink';
  phaseAt: number;
}

interface PendingBoulder {
  x: number;
  at: number;
}

export type PowerKind = 'earth' | 'gust' | 'boulder';

export interface PowerHooks {
  /** A power was used (for shrine/miracle bookkeeping). */
  onUse(kind: PowerKind): void;
  /** Apply a gust to every dynamic body near (x, y). */
  onGust(x: number, y: number, dirX: number, dirY: number, strength: number): void;
  /** Spawn a god-boulder. */
  onBoulder(x: number, y: number): void;
  denied(): void;
}

const FULL_H = POWERS.earth.maxHeight + 160;

/**
 * The player's toolkit. Everything has a wind-up or a physical gesture, so
 * panicking makes you worse at it.
 *   Left-drag  : gust of wind (drag length = strength)
 *   Right-click: raise a pillar of earth up to the cursor
 *   F / Space  : drop a boulder from the heavens
 */
export class GodPowers {
  energy: number = ENERGY.max;
  readonly pillars: Pillar[] = [];
  private pending: PendingBoulder[] = [];
  private dragStart: Phaser.Math.Vector2 | null = null;
  private dragNow = new Phaser.Math.Vector2();
  private lastGustAt = 0;
  private gustFx: { x: number; y: number; dx: number; dy: number; s: number; at: number }[] = [];
  private keys: { f: Phaser.Input.Keyboard.Key; space: Phaser.Input.Keyboard.Key; q: Phaser.Input.Keyboard.Key };
  enabled = true;

  constructor(
    private scene: Phaser.Scene,
    private terrain: Terrain,
    private hooks: PowerHooks,
  ) {
    const input = scene.input;
    input.mouse?.disableContextMenu();
    const kb = input.keyboard!;
    this.keys = {
      f: kb.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
    };

    input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.enabled) return;
      if (p.rightButtonDown()) {
        this.raiseEarth(p.worldX, p.worldY);
      } else if (p.middleButtonDown()) {
        this.dropBoulder(p.worldX);
      } else if (p.leftButtonDown()) {
        this.dragStart = new Phaser.Math.Vector2(p.worldX, p.worldY);
        this.dragNow.set(p.worldX, p.worldY);
      }
    });
    input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.dragStart) this.dragNow.set(p.worldX, p.worldY);
    });
    input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.dragStart) return;
      this.dragNow.set(p.worldX, p.worldY);
      this.releaseGust();
    });
  }

  private spend(cost: number): boolean {
    if (this.energy < cost) {
      this.hooks.denied();
      return false;
    }
    this.energy -= cost;
    return true;
  }

  raiseEarth(x: number, y: number) {
    const cfg = POWERS.earth;
    const baseY = this.terrain.heightAt(x);
    const h = Phaser.Math.Clamp(baseY - y, cfg.minHeight, cfg.maxHeight);
    if (!this.spend(cfg.cost)) return;
    // Too many pillars: the oldest starts sinking.
    const live = this.pillars.filter((p) => p.phase !== 'sink');
    if (live.length >= cfg.maxActive) {
      live[0].phase = 'sink';
      live[0].phaseAt = this.scene.time.now;
    }
    const body = this.scene.matter.add.rectangle(x, baseY + FULL_H / 2 + 2, cfg.width, FULL_H, {
      isStatic: true,
      friction: 0.9,
      label: 'pillar',
    });
    this.pillars.push({ body, x, baseY, targetH: h, h: 0, phase: 'windup', phaseAt: this.scene.time.now });
    this.hooks.onUse('earth');
  }

  dropBoulder(x: number) {
    if (!this.spend(POWERS.boulder.cost)) return;
    this.pending.push({ x, at: this.scene.time.now + POWERS.boulder.windupMs });
    this.hooks.onUse('boulder');
  }

  private releaseGust() {
    const start = this.dragStart!;
    this.dragStart = null;
    const cfg = POWERS.gust;
    const now = this.scene.time.now;
    const dx = this.dragNow.x - start.x;
    const dy = this.dragNow.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 12 || now - this.lastGustAt < cfg.cooldownMs) return;
    const strength = Math.min(cfg.maxStrength, len * cfg.strengthPerPx);
    if (!this.spend(cfg.baseCost + strength * cfg.costPerStrength)) return;
    this.lastGustAt = now;
    this.hooks.onGust(start.x, start.y, dx / len, dy / len, strength);
    this.gustFx.push({ x: start.x, y: start.y, dx: dx / len, dy: dy / len, s: strength, at: now });
    this.hooks.onUse('gust');
  }

  /** Whether a body is a pillar that's currently rising. */
  isRisingPillar(body: MatterJS.BodyType) {
    return this.pillars.some((p) => p.body === body && p.phase === 'rise');
  }

  update(now: number, dt: number, cameraTop: number) {
    this.energy = Math.min(ENERGY.max, this.energy + (ENERGY.regenPerSec * dt) / 1000);

    // Keyboard powers act at the pointer.
    const ptr = this.scene.input.activePointer;
    if (this.enabled && (Phaser.Input.Keyboard.JustDown(this.keys.f) || Phaser.Input.Keyboard.JustDown(this.keys.space))) {
      ptr.updateWorldPoint(this.scene.cameras.main);
      this.dropBoulder(ptr.worldX);
    }
    if (this.enabled && Phaser.Input.Keyboard.JustDown(this.keys.q)) {
      ptr.updateWorldPoint(this.scene.cameras.main);
      this.raiseEarth(ptr.worldX, ptr.worldY);
    }

    const cfg = POWERS.earth;
    const m = this.scene.matter.body;
    for (const p of this.pillars) {
      const t = now - p.phaseAt;
      switch (p.phase) {
        case 'windup':
          if (t > cfg.windupMs) {
            p.phase = 'rise';
            p.phaseAt = now;
          }
          break;
        case 'rise':
          p.h = Math.min(p.targetH, p.h + (cfg.riseSpeed * dt) / 1000);
          if (p.h >= p.targetH) {
            p.phase = 'hold';
            p.phaseAt = now;
          }
          break;
        case 'hold':
          if (t > cfg.holdMs) {
            p.phase = 'sink';
            p.phaseAt = now;
          }
          break;
        case 'sink':
          p.h = Math.max(0, p.h - (cfg.sinkSpeed * dt) / 1000);
          break;
      }
      m.setPosition(p.body, { x: p.x, y: p.baseY - p.h + FULL_H / 2 + 2 }, false);
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      if (p.phase === 'sink' && p.h <= 0) {
        this.scene.matter.world.remove(p.body);
        this.pillars.splice(i, 1);
      }
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (now >= this.pending[i].at) {
        this.hooks.onBoulder(this.pending[i].x, cameraTop - 40);
        this.pending.splice(i, 1);
      }
    }
    this.gustFx = this.gustFx.filter((f) => now - f.at < 450);
  }

  clear() {
    for (const p of this.pillars) this.scene.matter.world.remove(p.body);
    this.pillars.length = 0;
    this.pending.length = 0;
    this.dragStart = null;
  }

  draw(g: Phaser.GameObjects.Graphics, now: number) {
    const cfg = POWERS.earth;
    for (const p of this.pillars) {
      if (p.phase === 'windup') {
        // Rumble: cracks and dust where it's about to come up.
        const jitter = Math.sin(now / 20) * 2;
        g.lineStyle(3, 0x2b211b, 1);
        g.lineBetween(p.x - 18 + jitter, p.baseY, p.x - 6, p.baseY - 6);
        g.lineBetween(p.x - 6, p.baseY - 6, p.x + 8 + jitter, p.baseY + 2);
        g.lineBetween(p.x + 8, p.baseY + 2, p.x + 20, p.baseY - 4);
        g.fillStyle(0xcdb89a, 0.6);
        for (let i = 0; i < 4; i++) g.fillCircle(p.x - 20 + i * 13, p.baseY - 4 - Math.abs(Math.sin(now / 60 + i)) * 10, 4);
        // Ghost of where the top will be.
        g.lineStyle(2, 0xfff3a0, 0.6);
        g.strokeRect(p.x - cfg.width / 2, p.baseY - p.targetH, cfg.width, p.targetH);
        continue;
      }
      if (p.h <= 0) continue;
      g.fillStyle(0x7a6352, 1);
      g.fillRect(p.x - cfg.width / 2, p.baseY - p.h, cfg.width, p.h + 4);
      g.fillStyle(0x6fbf4a, 1);
      g.fillRect(p.x - cfg.width / 2, p.baseY - p.h, cfg.width, 6);
      g.lineStyle(2, 0x4a3c33, 1);
      g.strokeRect(p.x - cfg.width / 2, p.baseY - p.h, cfg.width, p.h + 4);
      if (p.phase === 'hold' && now - p.phaseAt > cfg.holdMs - 1200) {
        // Flicker before it sinks.
        if (Math.floor(now / 120) % 2 === 0) {
          g.lineStyle(3, 0xffffff, 0.8);
          g.strokeRect(p.x - cfg.width / 2, p.baseY - p.h, cfg.width, p.h);
        }
      }
    }

    for (const b of this.pending) {
      const ground = this.terrain.heightAt(b.x);
      const pulse = 0.5 + 0.5 * Math.sin(now / 50);
      g.lineStyle(3, 0xff4040, 0.5 + 0.5 * pulse);
      g.strokeCircle(b.x, ground - 10, 16);
      g.lineBetween(b.x - 22, ground - 10, b.x + 22, ground - 10);
      g.lineBetween(b.x, ground - 32, b.x, ground + 12);
    }

    // Live drag arrow.
    if (this.dragStart) {
      const s = this.dragStart;
      const dx = this.dragNow.x - s.x;
      const dy = this.dragNow.y - s.y;
      const len = Math.hypot(dx, dy);
      const strength = Math.min(POWERS.gust.maxStrength, len * POWERS.gust.strengthPerPx);
      const frac = strength / POWERS.gust.maxStrength;
      const col = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x9fe8ff),
        Phaser.Display.Color.ValueToColor(0xff5050),
        100,
        frac * 100,
      );
      const c = Phaser.Display.Color.GetColor(col.r, col.g, col.b);
      g.lineStyle(2, c, 0.35);
      g.strokeCircle(s.x, s.y, POWERS.gust.radius);
      if (len > 4) {
        g.lineStyle(5, c, 0.9);
        g.lineBetween(s.x, s.y, this.dragNow.x, this.dragNow.y);
        const ux = dx / len;
        const uy = dy / len;
        g.fillStyle(c, 0.9);
        g.fillTriangle(
          this.dragNow.x + ux * 14,
          this.dragNow.y + uy * 14,
          this.dragNow.x - uy * 9,
          this.dragNow.y + ux * 9,
          this.dragNow.x + uy * 9,
          this.dragNow.y - ux * 9,
        );
      }
    }

    // Gust streaks.
    for (const f of this.gustFx) {
      const t = (now - f.at) / 450;
      g.lineStyle(3, 0xeaffff, 0.8 * (1 - t));
      for (let i = -2; i <= 2; i++) {
        const ox = -f.dy * i * 22;
        const oy = f.dx * i * 22;
        const start = t * 160 - 40;
        const len = 30 + f.s * 4;
        g.lineBetween(f.x + ox + f.dx * start, f.y + oy + f.dy * start, f.x + ox + f.dx * (start + len), f.y + oy + f.dy * (start + len));
      }
    }
  }
}

import Phaser from 'phaser';
import { GARY, PX_PER_METRE, RESPAWN_MS, VIEW_H, VIEW_W, ENERGY, POWERS } from './config';
import { buildLevel, type LevelDef, type Pt } from './level';
import { Terrain } from './terrain';
import { Gary } from './gary';
import { Bear, BoulderZone, Chasm, Pond, RollingBoulder, type Ctx, type Hazard } from './hazards';
import { GodPowers, type PowerKind } from './powers';

interface Shrine {
  x: number;
  y: number;
  to: string;
}

const WORSHIP: Record<PowerKind, string> = {
  earth: 'a rock that stood up',
  gust: 'the wind',
  boulder: 'a rock that fell from the sky',
};

export class GameScene extends Phaser.Scene implements Ctx {
  level!: LevelDef;
  terrain!: Terrain;
  gary!: Gary;
  powers!: GodPowers;
  hazards: Hazard[] = [];
  bears: Bear[] = [];
  zones: BoulderZone[] = [];

  private dynG!: Phaser.GameObjects.Graphics;
  private frontG!: Phaser.GameObjects.Graphics;
  private markerG!: Phaser.GameObjects.Graphics;
  private hudG!: Phaser.GameObjects.Graphics;
  private hudText!: Phaser.GameObjects.Text;
  private msgText!: Phaser.GameObjects.Text;
  private bigText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private msgUntil = 0;
  private deniedUntil = 0;

  checkpoint!: Pt;
  shrines: Shrine[] = [];
  graves: Pt[] = [];
  deaths = 0;
  miracles = 0;
  bestAlt = 0;
  startedAt = 0;
  private respawnAt: number | null = null;
  private won = false;

  private peril = { since: null as number | null, last: -1e9, helped: false, helper: 'earth' as PowerKind };
  private lastPower = { at: -1e9, kind: 'earth' as PowerKind };
  private pendingShrine: { until: number; helper: PowerKind } | null = null;

  constructor() {
    super('game');
  }

  get host(): Phaser.Scene {
    return this;
  }

  create() {
    this.hazards = [];
    this.bears = [];
    this.zones = [];
    this.shrines = [];
    this.graves = [];
    this.deaths = 0;
    this.miracles = 0;
    this.bestAlt = 0;
    this.respawnAt = null;
    this.won = false;
    this.pendingShrine = null;
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth' };
    this.lastPower = { at: -1e9, kind: 'earth' };

    this.level = buildLevel();
    this.checkpoint = { ...this.level.start };
    this.matter.world.setGravity(0, 1);

    this.drawBackdrop();
    this.terrain = new Terrain(this, this.level.surface);
    // Chasms are dark inside, so they read as pits rather than windows.
    const pitG = this.add.graphics().setDepth(4);
    for (const c of this.level.chasms) {
      pitG.fillGradientStyle(0x3a302a, 0x3a302a, 0x16110e, 0x16110e, 1);
      pitG.fillRect(c.x1, c.topY - 2, c.x2 - c.x1, c.floorY - c.topY + 4);
    }
    const worldG = this.add.graphics().setDepth(5);
    this.terrain.draw(worldG, 3900);
    this.drawLandmarks(worldG);

    this.markerG = this.add.graphics().setDepth(6);
    this.dynG = this.add.graphics().setDepth(10);
    this.frontG = this.add.graphics().setDepth(11);

    this.gary = new Gary(this, this.level.start.x, this.level.start.y);

    for (const d of this.level.ponds) this.hazards.push(new Pond(this, d));
    for (const d of this.level.bears) {
      const b = new Bear(this, d);
      this.bears.push(b);
      this.hazards.push(b);
    }
    for (const d of this.level.chasms) this.hazards.push(new Chasm(this, d));
    for (const d of this.level.boulderZones) this.zones.push(new BoulderZone(this, d));

    this.powers = new GodPowers(this, this.terrain, {
      onUse: (kind) => this.onPowerUsed(kind),
      onGust: (x, y, dx, dy, s) => this.applyGust(x, y, dx, dy, s),
      onBoulder: (x, y) => {
        const b = new RollingBoulder(this, x, y, POWERS.boulder.radius, true, this.time.now, POWERS.boulder.density);
        this.matter.body.setVelocity(b.body, { x: 0, y: 6 });
        this.addHazard(b);
      },
      denied: () => {
        this.deniedUntil = this.time.now + 600;
      },
    });

    this.matter.world.on('beforeupdate', () => {
      const now = this.time.now;
      this.gary.step(now);
      for (const b of this.bears) b.step();
    });
    this.matter.world.on('collisionstart', (e: Phaser.Physics.Matter.Events.CollisionStartEvent) => this.onCollide(e.pairs, true));
    this.matter.world.on('collisionactive', (e: Phaser.Physics.Matter.Events.CollisionActiveEvent) => this.onCollide(e.pairs, false));

    this.createHud();

    const cam = this.cameras.main;
    cam.setBackgroundColor('#a8d8f7');
    cam.centerOn(this.gary.x + 200, this.gary.y - 120);

    this.input.keyboard!.on('keydown-R', () => this.scene.restart());

    this.startedAt = this.time.now;
    this.message('Gary wants to touch the sun. Keep him alive on the way up.', 4000);
    (window as unknown as { __game: GameScene }).__game = this;
    // Dev shortcut: ?at=2400 starts Gary further up the mountain.
    const at = Number(new URLSearchParams(location.search).get('at'));
    if (at) {
      this.checkpoint = { x: at, y: this.terrain.heightAt(at) - GARY.radius - 4 };
      this.gary.respawn(this.checkpoint.x, this.checkpoint.y, this.time.now);
      for (const h of this.hazards) if (h.lurePoint().x < at - 100) h.passed = true;
    }
  }

  // ------------------------------------------------------------------ Ctx

  killGary(cause: string) {
    if (this.gary.state === 'dead' || this.won) return;
    const now = this.time.now;
    this.gary.kill(now, cause);
    this.deaths++;
    this.graves.push({ x: this.gary.x, y: Math.min(this.gary.y + GARY.radius, this.terrain.heightAt(this.gary.x)) });
    this.respawnAt = now + RESPAWN_MS;
    this.pendingShrine = null;
    this.peril.since = null;
    this.bigText.setText('GARY DIED').setVisible(true);
    this.subText.setText(cause).setVisible(true);
    this.cameras.main.shake(180, 0.006);
  }

  addHazard(h: Hazard) {
    this.hazards.push(h);
  }

  message(text: string, ms = 2500) {
    this.msgText.setText(text).setAlpha(1);
    this.msgUntil = this.time.now + ms;
  }

  // ------------------------------------------------------------------ loop

  update(_time: number, delta: number) {
    const now = this.time.now;
    const dt = Math.min(delta, 50);
    const g = this.gary;

    // Impact check against the velocity we left him with last frame.
    if (g.state !== 'dead' && !this.won && now > g.ignoreImpactUntil) {
      const dv = g.impactSinceLastFrame();
      if (dv > GARY.lethalImpact) this.killGary(this.impactCause(now));
    }

    g.beginFrame();
    for (const h of this.hazards) h.update(now, dt);
    for (const z of this.zones) z.update(now);
    g.update(now, dt, this.hazards);
    this.hazards = this.hazards.filter((h) => !h.removed);

    this.updatePeril(now);
    this.powers.update(now, dt, this.cameras.main.worldView.top);

    if (this.respawnAt !== null && now >= this.respawnAt) this.respawn(now);

    if (!this.won && g.state !== 'dead' && g.x > this.level.summitX) this.win(now);

    const alt = Math.max(0, (this.level.start.y - g.y) / PX_PER_METRE);
    if (g.state !== 'dead') this.bestAlt = Math.max(this.bestAlt, alt);

    this.updateCamera(dt);
    this.draw(now);
    this.updateHud(now, alt);
    g.endFrame();
  }

  private impactCause(now: number): string {
    const g = this.gary;
    if (now - g.lastGodTouchAt < 2500) {
      switch (g.lastGodTouchKind) {
        case 'gust':
          return 'Blown into the scenery by divine wind. (That was you.)';
        case 'earth':
          return 'Launched by a miracle pillar. (That was you.)';
        case 'boulder':
          return 'Smitten. (That was you.)';
      }
    }
    return 'Fell. Hard.';
  }

  private onCollide(pairs: Phaser.Types.Physics.Matter.MatterCollisionPair[], started: boolean) {
    const g = this.gary;
    const now = this.time.now;
    for (const pair of pairs) {
      const a = pair.bodyA.parent ?? pair.bodyA;
      const b = pair.bodyB.parent ?? pair.bodyB;
      let other: MatterJS.BodyType | null = null;
      if (a === g.body) other = b;
      else if (b === g.body) other = a;

      if (other) {
        // Grounded if any contact point is under him.
        const col = pair.collision as unknown as { supports: MatterJS.Vector[]; supportCount?: number };
        const n = col.supportCount ?? col.supports.length;
        for (let i = 0; i < n; i++) {
          const s = col.supports[i];
          if (s && s.y > g.y + GARY.radius * 0.35) g.lastGroundAt = now;
        }
        if (other.label === 'pillar' && this.powers.isRisingPillar(other)) {
          g.ignoreImpactUntil = now + 150;
          g.lastGodTouchAt = now;
          g.lastGodTouchKind = 'earth';
        }
        if (started && (other.label === 'boulder' || other.label === 'godBoulder')) {
          const rel = Math.hypot(other.velocity.x - g.body.velocity.x, other.velocity.y - g.body.velocity.y);
          const god = other.label === 'godBoulder';
          if (god) {
            g.lastGodTouchAt = now;
            g.lastGodTouchKind = 'boulder';
          }
          if (rel > 4.5) {
            const chasing = g.target && g.target.kind === 'boulder' && (g.target as RollingBoulder).body === other;
            this.killGary(
              god
                ? 'Smitten by a rock from the heavens. (That was you.)'
                : chasing
                  ? 'Tried to catch a boulder.'
                  : 'Flattened by a boulder.',
            );
          }
        }
        continue;
      }

      // Boulders spook bears.
      if (started) {
        for (const bear of this.bears) {
          const o = a === bear.body ? b : b === bear.body ? a : null;
          if (o && (o.label === 'boulder' || o.label === 'godBoulder')) {
            const rel = Math.hypot(o.velocity.x - bear.body.velocity.x, o.velocity.y - bear.body.velocity.y);
            if (rel > 3) bear.scare(now, o.position.x);
          }
        }
      }
    }
  }

  private applyGust(x: number, y: number, dx: number, dy: number, s: number) {
    const now = this.time.now;
    const radius = POWERS.gust.radius;
    const garyMass = this.gary.body.mass;
    for (const body of this.matter.world.getAllBodies()) {
      if (body.isStatic) continue;
      const d = Phaser.Math.Distance.Between(x, y, body.position.x, body.position.y);
      if (d > radius) continue;
      const falloff = 1 - (0.5 * d) / radius;
      const massFactor = Math.min(1, Math.sqrt(garyMass / body.mass));
      const dv = s * falloff * massFactor;
      const v = body.velocity;
      this.matter.body.setVelocity(body, { x: v.x + dx * dv, y: v.y + dy * dv });
      if (body === this.gary.body) {
        const g = this.gary;
        g.ignoreImpactUntil = now + 120;
        g.waterGraceUntil = now + 450;
        g.lastGodTouchAt = now;
        g.lastGodTouchKind = 'gust';
        g.lastGroundAt = -1e9;
        if (dv > 3) g.daze(now, dv > 6);
      }
      for (const bear of this.bears) {
        if (bear.body === body && s * falloff > 5) bear.scare(now, bear.x - dx * 100);
      }
    }
  }

  private onPowerUsed(kind: PowerKind) {
    const now = this.time.now;
    this.lastPower = { at: now, kind };
    if (this.peril.since !== null) {
      this.peril.helped = true;
      this.peril.helper = kind;
    }
  }

  /**
   * Shrines: if Gary was in real danger, you intervened, and he lived, he
   * witnessed a miracle. He builds a shrine to whatever he thinks saved him,
   * and that shrine becomes the checkpoint.
   */
  private updatePeril(now: number) {
    const g = this.gary;
    if (g.state === 'dead' || this.won) return;
    const v = g.body.velocity;
    const inPeril = g.engaging || g.drown > 0.25 || (!g.grounded(now) && !g.inWater && v.y > 9);
    if (inPeril) {
      if (this.peril.since === null) {
        // A power used just before the danger started counts too (you saw it coming).
        this.peril.since = now;
        this.peril.helped = now - this.lastPower.at < 700;
        this.peril.helper = this.lastPower.kind;
      }
      this.peril.last = now;
    } else if (this.peril.since !== null && now - this.peril.last > 1000 && g.grounded(now)) {
      if (this.peril.helped && this.peril.last - this.peril.since > 250) {
        this.pendingShrine = { until: now + 12000, helper: this.peril.helper };
      }
      this.peril.since = null;
      this.peril.helped = false;
    }

    if (this.pendingShrine) {
      if (now > this.pendingShrine.until) {
        this.pendingShrine = null;
      } else if (this.onNaturalGround(now)) {
        this.buildShrine(now, this.pendingShrine.helper);
        this.pendingShrine = null;
      }
    }
  }

  private onNaturalGround(now: number) {
    const g = this.gary;
    if (!g.grounded(now) || g.inWater) return false;
    const ground = this.terrain.heightAt(g.x);
    if (Math.abs(g.y + GARY.radius - ground) > 10) return false;
    for (const c of this.level.chasms) if (g.x > c.x1 - 20 && g.x < c.x2 + 20) return false;
    for (const p of this.level.ponds) if (g.x > p.x1 - 20 && g.x < p.x2 + 20) return false;
    return true;
  }

  private buildShrine(now: number, helper: PowerKind) {
    const g = this.gary;
    this.miracles++;
    g.target = null;
    g.setState('pray', now);
    g.say('A MIRACLE!!', 1800);
    if (this.shrines.some((s) => Math.abs(s.x - g.x) < 350)) {
      this.message('Gary gives thanks to the shrine nearby.');
      return;
    }
    const to = WORSHIP[helper];
    const y = this.terrain.heightAt(g.x);
    this.shrines.push({ x: g.x + 26, y, to });
    if (g.x > this.checkpoint.x) this.checkpoint = { x: g.x, y: y - GARY.radius - 4 };
    this.message(`Gary built a shrine to ${to}. Checkpoint saved.`, 3500);
  }

  private respawn(now: number) {
    this.respawnAt = null;
    this.powers.clear();
    this.powers.energy = ENERGY.max;
    for (const h of this.hazards) h.reset();
    this.hazards = this.hazards.filter((h) => !h.removed);
    for (const z of this.zones) z.reset();
    for (const h of this.hazards) {
      if (h.lurePoint().x > this.checkpoint.x - 100) {
        h.passed = false;
        h.ignoredUntil = 0;
      }
    }
    this.gary.respawn(this.checkpoint.x, this.checkpoint.y, now);
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth' };
    this.bigText.setVisible(false);
    this.subText.setVisible(false);
  }

  private win(now: number) {
    this.won = true;
    this.gary.state = 'won';
    this.gary.say('hi sun!!! :D', 1e9);
    this.powers.enabled = false;
    const secs = Math.round((now - this.startedAt) / 1000);
    const mins = Math.floor(secs / 60);
    this.bigText.setText('GARY MADE IT').setVisible(true);
    this.subText
      .setText(
        `He is reaching for the sun. The sun is not reaching back.\n` +
          `${mins}m ${secs % 60}s   ·   ${this.deaths} deaths   ·   ${this.miracles} miracles\nPress R to do it all again.`,
      )
      .setVisible(true);
  }

  // ------------------------------------------------------------------ camera & drawing

  private updateCamera(dt: number) {
    const cam = this.cameras.main;
    const g = this.gary;
    // Look ahead (uphill) so the player can see trouble coming.
    const tx = g.x - VIEW_W * 0.38;
    const ty = g.y - VIEW_H * 0.58;
    const k = 1 - Math.pow(0.0025, dt / 1000);
    cam.scrollX += (tx - cam.scrollX) * k;
    cam.scrollY += (ty - cam.scrollY) * k;
  }

  private drawBackdrop() {
    const far = this.add.graphics().setScrollFactor(0.15, 0.1).setDepth(0);
    const peaks = [0, 380, 160, 520, 300, 700, 210, 600, 340, 520, 140, 420, 260, 480];
    far.fillStyle(0x86a9cc, 1);
    far.beginPath();
    far.moveTo(-200, 1600);
    peaks.forEach((h, i) => far.lineTo(-200 + i * 220, 760 - h / 2));
    far.lineTo(-200 + peaks.length * 220, 1600);
    far.closePath();
    far.fillPath();
    // Snow caps.
    far.fillStyle(0xeef5fb, 1);
    peaks.forEach((h, i) => {
      if (h < 400) return;
      const px = -200 + i * 220;
      const py = 760 - h / 2;
      far.fillTriangle(px, py, px - 40, py + 36, px + 40, py + 36);
    });

    const clouds = this.add.graphics().setScrollFactor(0.3, 0.2).setDepth(1);
    clouds.fillStyle(0xffffff, 0.85);
    for (let i = 0; i < 14; i++) {
      const cx = i * 420 + (i % 3) * 90;
      const cy = 620 + ((i * 137) % 260);
      clouds.fillCircle(cx, cy, 30);
      clouds.fillCircle(cx + 32, cy - 12, 38);
      clouds.fillCircle(cx + 70, cy, 28);
    }
  }

  private drawLandmarks(g: Phaser.GameObjects.Graphics) {
    const { sun, start, summitX } = this.level;
    // The sun: Gary's ultimate goal and worst idea.
    g.fillStyle(0xfff1a8, 0.25);
    g.fillCircle(sun.x, sun.y, 200);
    g.fillStyle(0xffe066, 0.5);
    g.fillCircle(sun.x, sun.y, 130);
    g.fillStyle(0xffd23f, 1);
    g.fillCircle(sun.x, sun.y, 90);

    // Base camp sign.
    const by = this.terrain.heightAt(start.x - 120);
    g.fillStyle(0x8a5a2b, 1);
    g.fillRect(start.x - 124, by - 60, 8, 60);
    g.fillRect(start.x - 170, by - 80, 100, 30);
    this.add
      .text(start.x - 120, by - 65, 'BASE CAMP', { fontFamily: 'Trebuchet MS, Arial', fontSize: '14px', color: '#fff3d6', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(6);

    // Summit flag.
    const sy = this.terrain.heightAt(summitX);
    g.fillStyle(0xdddddd, 1);
    g.fillRect(summitX, sy - 110, 5, 110);
    g.fillStyle(0xe63946, 1);
    g.fillTriangle(summitX + 5, sy - 110, summitX + 60, sy - 92, summitX + 5, sy - 74);
  }

  private draw(now: number) {
    const d = this.dynG;
    d.clear();
    for (const h of this.hazards) h.draw(d, now);
    this.powers.draw(d, now);
    this.gary.draw(d, now);
    this.frontG.clear();
    for (const h of this.hazards) h.drawFront?.(this.frontG, now);

    const m = this.markerG;
    m.clear();
    for (const gr of this.graves) {
      m.fillStyle(0x9a9a9a, 1);
      m.fillRoundedRect(gr.x - 9, gr.y - 22, 18, 24, { tl: 9, tr: 9, bl: 0, br: 0 });
      m.lineStyle(2, 0x5a5a5a, 1);
      m.lineBetween(gr.x - 4, gr.y - 14, gr.x + 4, gr.y - 14);
      m.lineBetween(gr.x, gr.y - 18, gr.x, gr.y - 6);
    }
    for (const s of this.shrines) {
      // A wobbly cairn with a little flame.
      m.fillStyle(0x8f8579, 1);
      m.fillEllipse(s.x, s.y - 6, 30, 14);
      m.fillEllipse(s.x + 1, s.y - 17, 22, 11);
      m.fillEllipse(s.x - 1, s.y - 26, 14, 9);
      const flick = Math.sin(now / 90) * 2;
      m.fillStyle(0xffa62b, 1);
      m.fillTriangle(s.x - 5, s.y - 31, s.x + 5, s.y - 31, s.x + flick, s.y - 46);
    }
  }

  // ------------------------------------------------------------------ HUD

  private createHud() {
    const style = { fontFamily: 'Trebuchet MS, Arial, sans-serif', color: '#ffffff', stroke: '#1b1d2b', strokeThickness: 4 };
    this.hudG = this.add.graphics().setScrollFactor(0).setDepth(100);
    this.hudText = this.add.text(20, 16, '', { ...style, fontSize: '18px', lineSpacing: 2 }).setScrollFactor(0).setDepth(101);
    this.msgText = this.add
      .text(VIEW_W / 2, 24, '', { ...style, fontSize: '20px', align: 'center' })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(101);
    this.bigText = this.add
      .text(VIEW_W / 2, 190, '', { ...style, fontSize: '64px', fontStyle: 'bold', strokeThickness: 8 })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(102)
      .setVisible(false);
    this.subText = this.add
      .text(VIEW_W / 2, 238, '', { ...style, fontSize: '22px', align: 'center' })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(102)
      .setVisible(false);
    this.add
      .text(
        VIEW_W / 2,
        VIEW_H - 14,
        'LEFT-DRAG: gust of wind     RIGHT-CLICK / Q: raise earth     F / SPACE: drop boulder     R: restart',
        { ...style, fontSize: '15px', strokeThickness: 3 },
      )
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(101);
  }

  private updateHud(now: number, alt: number) {
    this.hudText.setText(
      `FAITH\n\nALTITUDE ${alt.toFixed(0)} m   (best ${this.bestAlt.toFixed(0)} m)\n` +
        `DEATHS ${this.deaths}    SHRINES ${this.shrines.length}`,
    );
    const h = this.hudG;
    h.clear();
    const x = 84;
    const y = 21;
    const w = 220;
    const denied = now < this.deniedUntil && Math.floor(now / 80) % 2 === 0;
    h.fillStyle(0x1b1d2b, 0.7);
    h.fillRoundedRect(x - 3, y - 3, w + 6, 20, 6);
    h.fillStyle(denied ? 0xff4040 : 0xffd84a, 1);
    h.fillRoundedRect(x, y, (w * this.powers.energy) / ENERGY.max, 14, 5);
    // Cost ticks so you can tell what you can afford.
    h.lineStyle(2, 0x1b1d2b, 0.8);
    for (const c of [POWERS.earth.cost, POWERS.boulder.cost]) h.lineBetween(x + (w * c) / ENERGY.max, y, x + (w * c) / ENERGY.max, y + 14);

    if (now > this.msgUntil) this.msgText.setAlpha(Math.max(0, this.msgText.alpha - 0.03));
  }
}

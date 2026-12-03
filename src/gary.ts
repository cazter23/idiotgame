import Phaser from 'phaser';
import { CAT, GARY } from './config';
import type { Hazard } from './hazards';

export type GaryState = 'wander' | 'notice' | 'obsess' | 'dazed' | 'pray' | 'dead' | 'won';

/**
 * Gary. Walks uphill. Sees something lethal. Wants it more than anything.
 * Every bad decision is telegraphed so the player always has a chance.
 */
export class Gary {
  readonly body: MatterJS.BodyType;
  state: GaryState = 'wander';
  stateAt = 0;
  target: Hazard | null = null;
  facing = 1;

  lastGroundAt = -1e9;
  inWater = false;
  diving = false;
  drown = 0;
  phaseBridgeUntil = 0;
  /** Briefly ignore water drag after a gust so it can actually pull him out. */
  waterGraceUntil = 0;

  /** Engaging = actively in the jaws of his current obsession this frame. */
  engaging = false;
  private stuckMs = 0;
  private frustrationMs = 0;
  private lastHopAt = 0;
  private walkPhase = 0;
  private lastX = 0;
  /** Desired horizontal speed, applied every physics step (null = let physics be). */
  drive: number | null = null;

  /** Velocity we left him with last frame, for impact detection. */
  prevVel = { x: 0, y: 0 };
  ignoreImpactUntil = 0;
  lastGodTouchAt = -1e9;
  lastGodTouchKind: 'earth' | 'gust' | 'boulder' | '' = '';

  private bubble: Phaser.GameObjects.Text;
  private bubbleUntil = 0;
  deathCause = '';
  deathAt = 0;

  constructor(
    private scene: Phaser.Scene,
    x: number,
    y: number,
  ) {
    this.body = scene.matter.add.circle(x, y, GARY.radius, {
      density: 0.001,
      friction: 0.02,
      frictionStatic: 0,
      frictionAir: 0.01,
      restitution: 0.05,
      label: 'gary',
    });
    scene.matter.body.setInertia(this.body, Infinity);
    this.bubble = scene.add
      .text(x, y, '', {
        fontFamily: 'Trebuchet MS, Arial, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#1b1d2b',
        backgroundColor: '#ffffff',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(50)
      .setVisible(false);
  }

  get x() {
    return this.body.position.x;
  }
  get y() {
    return this.body.position.y;
  }

  grounded(now: number) {
    return now - this.lastGroundAt < 120;
  }

  say(text: string, ms = 1500) {
    this.bubble.setText(text).setVisible(true);
    this.bubbleUntil = this.scene.time.now + ms;
  }

  setState(s: GaryState, now: number) {
    if (s !== 'obsess') this.diving = false;
    this.state = s;
    this.stateAt = now;
    this.stuckMs = 0;
  }

  beginFrame() {
    this.inWater = false;
    this.engaging = false;
  }

  /** Called after the physics step; returns velocity change since last frame. */
  impactSinceLastFrame(): number {
    const v = this.body.velocity;
    return Math.hypot(v.x - this.prevVel.x, v.y - this.prevVel.y);
  }

  update(now: number, dt: number, hazards: Hazard[]) {
    const m = this.scene.matter.body;
    const grounded = this.grounded(now);

    // Drop through the bridge when he's decided to jump.
    this.body.collisionFilter.mask = now < this.phaseBridgeUntil ? 0xffffffff & ~CAT.bridge : 0xffffffff;

    if (!this.inWater) this.drown = Math.max(0, this.drown - dt / 2000);

    if (this.state === 'dead' || this.state === 'won') {
      this.drive = this.state === 'won' ? 0 : null;
      this.updateBubble(now);
      return;
    }

    // Stuck detection: trying to walk, but not going anywhere.
    // Only counts as stuck if last frame he actually wanted to go somewhere.
    const tryingToMove = (this.state === 'wander' || this.state === 'obsess') && !!this.drive;
    // Measure actual movement, normalised to one 60Hz step.
    const moved = (Math.abs(this.x - this.lastX) * (1000 / 60)) / Math.max(dt, 1);
    this.lastX = this.x;
    if (tryingToMove && grounded && moved < 0.3) this.stuckMs += dt;
    else this.stuckMs = 0;
    this.drive = null;

    for (const h of hazards) if (!h.passed && !h.removed) h.checkPassed(this);

    switch (this.state) {
      case 'wander': {
        this.walk(1, GARY.walkSpeed);
        const seen = this.lookForTrouble(now, hazards);
        if (seen) {
          this.target = seen;
          this.setState('notice', now);
          this.say('?', 400);
        }
        break;
      }
      case 'notice': {
        const t = this.target;
        if (!t || t.removed || !t.alluring(now)) {
          this.loseInterest(now, 'huh?', 2000);
          break;
        }
        this.facing = Math.sign(t.lurePoint().x - this.x) || 1;
        this.drive = 0;
        if (now - this.stateAt > 400 && this.bubble.text === '?') this.say('!  ' + t.lureText, GARY.noticeMs);
        if (now - this.stateAt > GARY.noticeMs) {
          this.frustrationMs = 0;
          this.setState('obsess', now);
        }
        break;
      }
      case 'obsess': {
        const t = this.target;
        if (!t || t.removed || !t.alluring(now)) {
          this.loseInterest(now, 'aww.', 2500);
          break;
        }
        const lp = t.lurePoint();
        const dx = lp.x - this.x;
        const dist = Math.hypot(dx, lp.y - this.y);
        if (dist > t.lureRadius * 1.7) {
          this.loseInterest(now, 'huh? where did it go', 3000);
          break;
        }
        if (Math.abs(dx) > 8) this.walk(Math.sign(dx), GARY.obsessSpeed);
        else this.drive = 0;
        this.engaging = t.obsess(this, now);
        if (this.state !== 'obsess') break; // obsess() may have killed him

        // Hopping uselessly at a wall counts as frustration too.
        const blocked = this.stuckMs > 0 || Math.abs(dx) <= 8 || now - this.lastHopAt < 1200;
        if (!this.engaging && blocked) this.frustrationMs += dt;
        if (this.frustrationMs > GARY.boredomMs) {
          this.loseInterest(now, 'meh. boring.', GARY.ignoreMs);
          break;
        }
        if (this.bubbleUntil < now) this.say(t.lureText, 600);
        break;
      }
      case 'dazed': {
        if (now - this.stateAt > GARY.dazedMs && (grounded || this.inWater)) {
          this.setState(this.target ? 'obsess' : 'wander', now);
        }
        break;
      }
      case 'pray': {
        this.drive = 0;
        if (now - this.stateAt > 1800) this.setState('wander', now);
        break;
      }
    }

    // Hop when walking into something. Clears small bumps, not god-sized walls.
    if (this.stuckMs > 350 && now - this.lastHopAt > 900 && grounded) {
      this.lastHopAt = now;
      m.setVelocity(this.body, { x: this.facing * 1.5, y: -GARY.hopVelocity });
    }

    this.walkPhase += Math.abs(this.body.velocity.x) * 0.15;
    this.updateBubble(now);
  }

  private walk(dir: number, speed: number) {
    this.facing = dir;
    this.drive = dir * speed;
  }

  /** Called before every physics step: keeps his walking speed steady at any frame rate. */
  step(now: number) {
    if (this.drive === null) return;
    if (!this.inWater && !this.grounded(now)) return;
    const speed = this.inWater ? this.drive * 0.8 : this.drive;
    const v = this.body.velocity;
    this.scene.matter.body.setVelocity(this.body, { x: speed, y: v.y });
  }

  private lookForTrouble(now: number, hazards: Hazard[]): Hazard | null {
    let best: Hazard | null = null;
    let bestD = Infinity;
    for (const h of hazards) {
      if (h.passed || h.removed || now < h.ignoredUntil || !h.alluring(now)) continue;
      const p = h.lurePoint();
      if (p.x < this.x - 40) continue; // he only looks forward
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < h.lureRadius && d < bestD) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  loseInterest(now: number, line: string, ignoreMs: number) {
    if (this.target) this.target.ignoredUntil = now + ignoreMs;
    this.target = null;
    this.frustrationMs = 0;
    this.setState('wander', now);
    this.say(line, 1400);
  }

  daze(now: number, strong: boolean) {
    if (this.state === 'dead' || this.state === 'won' || this.state === 'pray') return;
    if (strong && this.target) {
      // A big gust scrambles what little brain he has. If you threw him past the
      // thing, he won't look back.
      this.target.ignoredUntil = now + 2500;
      this.target = null;
      this.say('whoa!', 900);
    }
    this.diving = false;
    this.drive = null;
    this.state = 'dazed';
    this.stateAt = now;
  }

  kill(now: number, cause: string) {
    if (this.state === 'dead') return;
    this.deathCause = cause;
    this.deathAt = now;
    this.target = null;
    this.setState('dead', now);
    this.bubble.setVisible(false);
  }

  respawn(x: number, y: number, now: number) {
    const m = this.scene.matter.body;
    m.setPosition(this.body, { x, y }, false);
    m.setVelocity(this.body, { x: 0, y: 0 });
    this.lastX = x;
    this.prevVel = { x: 0, y: 0 };
    this.drown = 0;
    this.target = null;
    this.diving = false;
    this.frustrationMs = 0;
    this.ignoreImpactUntil = now + 500;
    this.lastGodTouchAt = -1e9;
    this.setState('wander', now);
    this.say('hi!', 1200);
  }

  endFrame() {
    const v = this.body.velocity;
    this.prevVel = { x: v.x, y: v.y };
  }

  private updateBubble(now: number) {
    if (now > this.bubbleUntil) this.bubble.setVisible(false);
    this.bubble.setPosition(this.x, this.y - GARY.radius - 14);
  }

  draw(g: Phaser.GameObjects.Graphics, now: number) {
    const { x, y } = this;
    const r = GARY.radius;
    const dead = this.state === 'dead';

    if (dead) {
      // A little ghost floats up from the body.
      const t = Math.min(1, (now - this.deathAt) / 1800);
      g.fillStyle(0xffffff, 0.7 * (1 - t));
      g.fillCircle(x, y - 20 - t * 80, 12);
      g.fillTriangle(x - 12, y - 20 - t * 80, x + 12, y - 20 - t * 80, x, y - t * 80);
    }

    // Legs.
    const legSwing = Math.sin(this.walkPhase) * 5;
    g.lineStyle(4, 0x2d2a26, 1);
    g.lineBetween(x - 6, y + r - 4, x - 6 + legSwing, y + r + 5);
    g.lineBetween(x + 6, y + r - 4, x + 6 - legSwing, y + r + 5);

    // Body.
    const obsessed = this.state === 'obsess' || this.state === 'notice';
    g.fillStyle(dead ? 0xb7b39a : 0xffd34d, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(3, 0x2d2a26, 1);
    g.strokeCircle(x, y, r);

    // Eyes look at whatever he wants to die on.
    let lx = this.facing;
    let ly = 0;
    if (this.target) {
      const p = this.target.lurePoint();
      const d = Math.hypot(p.x - x, p.y - y) || 1;
      lx = (p.x - x) / d;
      ly = (p.y - y) / d;
    }
    const eyeR = obsessed ? 7 : 5.5;
    const ex1 = x + this.facing * 3 - 5;
    const ex2 = x + this.facing * 3 + 6;
    const ey = y - 4;
    if (dead) {
      g.lineStyle(2.5, 0x2d2a26, 1);
      for (const ex of [ex1, ex2]) {
        g.lineBetween(ex - 4, ey - 4, ex + 4, ey + 4);
        g.lineBetween(ex - 4, ey + 4, ex + 4, ey - 4);
      }
    } else {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(ex1, ey, eyeR);
      g.fillCircle(ex2, ey - 1, eyeR + 1); // mismatched, obviously
      g.fillStyle(0x000000, 1);
      g.fillCircle(ex1 + lx * 2.5, ey + ly * 2.5, 2.4);
      g.fillCircle(ex2 + lx * 3, ey - 1 + ly * 3, obsessed ? 4 : 2.8);
      if (obsessed) {
        // Sparkles of terrible intent.
        g.fillStyle(0xffffff, 1);
        g.fillCircle(ex2 + lx * 3 + 1.5, ey - 2.5 + ly * 3, 1.3);
      }
    }
    // Mouth.
    g.lineStyle(2, 0x2d2a26, 1);
    if (obsessed) {
      g.fillStyle(0x8a2b2b, 1);
      g.fillEllipse(x + this.facing * 4, y + 7, 9, 7);
    } else if (!dead) {
      g.beginPath();
      g.arc(x + this.facing * 3, y + 4, 5, 0.2, Math.PI - 0.2);
      g.strokePath();
    }

    // Drowning meter.
    if (this.drown > 0.05 && !dead) {
      g.fillStyle(0x000000, 0.5);
      g.fillRect(x - 20, y - r - 12, 40, 5);
      g.fillStyle(0x7fd3ff, 1);
      g.fillRect(x - 20, y - r - 12, 40 * (1 - this.drown), 5);
    }

    // Faint line to his obsession, so the player can read his intent at a glance.
    if (this.target && obsessed) {
      const p = this.target.lurePoint();
      g.lineStyle(2, 0xff5a5a, 0.35);
      const d = Math.hypot(p.x - x, p.y - y);
      const steps = Math.floor(d / 14);
      for (let i = 0; i < steps; i += 2) {
        const a = i / steps;
        const b = (i + 1) / steps;
        g.lineBetween(x + (p.x - x) * a, y + (p.y - y) * a, x + (p.x - x) * b, y + (p.y - y) * b);
      }
    }
  }
}

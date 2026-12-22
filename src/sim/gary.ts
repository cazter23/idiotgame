import Matter from 'matter-js';
import { BEEHIVE, CAT, CHALLENGE, GARY, ICE, POND, TICK_MS } from './config';
import type { Modifiers, SimEvent } from './sim';
import type { Hazard } from './hazards';
import type { PowerKind } from './powers';
import { LINES, pickLine } from './lines';

export type GaryState = 'wander' | 'notice' | 'obsess' | 'dazed' | 'pray' | 'dead' | 'won';

/** How he died, so the renderer can pick the right slapstick. */
export type DeathKind = 'drowned' | 'mauled' | 'spiked' | 'flattened' | 'smitten' | 'splat' | 'flung' | 'zapped' | 'stung';

/** Semantic cue attached to a speech bubble so audio never reverse-matches rendered dialogue text. */
export type SpeechCue =
  | 'babble'
  | 'notice'
  | 'lure'
  | 'respawn'
  | 'miracle'
  | 'miracleAgain'
  | 'win'
  | 'startled'
  | 'aww'
  | 'far'
  | 'thanks'
  | 'dive'
  | 'jump'
  | 'scrambled';

/** Pool-identity fallback for callers outside Gary that call `g.say(g.line(LINES.*))` without an explicit cue. */
const POOL_CUES = new WeakMap<readonly string[], SpeechCue>([
  [LINES.dive, 'dive'],
  [LINES.jump, 'jump'],
  [LINES.startled, 'startled'],
  [LINES.far, 'far'],
  [LINES.bored, 'aww'],
  [LINES.goneAny, 'aww'],
  [LINES.scrambled, 'scrambled'],
  [LINES.miracle, 'miracle'],
  [LINES.miracleAgain, 'miracleAgain'],
  [LINES.win, 'win'],
  [LINES.respawnAgain, 'respawn'],
  ...Object.values(LINES.gone)
    .filter((pool): pool is readonly string[] => Boolean(pool))
    .map((pool) => [pool, 'aww'] as const),
  ...Object.values(LINES.thanks).map((pool) => [pool, 'thanks'] as const),
  ...Object.values(LINES.respawn).map((pool) => [pool, 'respawn'] as const),
]);

export interface Clock {
  readonly modifiers: Readonly<Modifiers>;
  readonly now: number;
  /** How high he is, in metres (for what he chats about). */
  readonly altitude: number;
  /** Random numbers for what he says: separate from the gameplay ones, so talking never changes what happens. */
  chatter(): number;
  /** Emit a discrete simulation event for the renderer, HUD, and audio. */
  emit(event: SimEvent): void;
}

/**
 * Gary. Walks uphill. Sees something lethal. Wants it more than anything.
 * Every bad decision is telegraphed so the player always has a chance.
 *
 * Pure simulation: no drawing. The renderer reads the public fields.
 */
export class Gary {
  readonly body: Matter.Body;
  state: GaryState = 'wander';
  stateAt = 0;
  target: Hazard | null = null;
  facing = 1;

  lastGroundAt = -1e9;
  lastIceAt = -1e9;
  lastSolidAt = -1e9;
  onIce = false;
  inWater = false;
  diving = false;
  /** True while chased by an active bee swarm: sprints blindly uphill into whatever is ahead. */
  panicking = false;
  drown = 0;
  phaseBridgeUntil = 0;
  /** Briefly ignore water drag after a gust so it can actually pull him out. */
  waterGraceUntil = 0;

  /** Engaging = actively in the jaws of his current obsession this tick. */
  engaging = false;
  /** Just respawned: standing still, not looking for trouble yet. */
  private pausedUntil = 0;
  /** What he shouted when he spotted his current obsession. */
  private lureLine = '';
  /** The last line said from each list, so he doesn't repeat himself back to back. */
  private lastLine = new Map<readonly string[], string>();
  /** Tracks the pool reference used by the most recent `line()` call for `POOL_CUES` lookup. */
  private lastPicked?: { text: string; pool: readonly string[] };
  /** When he'll next pipe up about nothing in particular. */
  /** He lets the opening message have the stage before he starts chatting. */
  private nextChatAt = 2500;
  private reactedAt = -1e9;
  private stuckMs = 0;
  private frustrationMs = 0;
  lastHopAt = 0;
  /** Position just before the latest physics step, after any respawn teleport. */
  previousX: number;
  previousY: number;
  private lastX = 0;
  /** Desired horizontal speed, applied before each physics step (null = let physics be). */
  drive: number | null = null;

  /** Velocity we left him with last tick, for impact detection. */
  prevVel = { x: 0, y: 0 };
  ignoreImpactUntil = 0;
  lastGodTouchAt = -1e9;
  lastGodTouchKind: PowerKind | '' = '';

  /** Speech bubble. */
  speech = { text: '', until: 0 };
  deathCause = '';
  deathKind: DeathKind = 'splat';
  deathAt = 0;
  /** Velocity at the moment of death, and just before the hit that caused it (for the ragdoll launch). */
  deathVel = { x: 0, y: 0 };
  preDeathVel = { x: 0, y: 0 };
  deathFacing = 1;
  /** Every death leaves a mark. The renderer turns these into bandages, casts and soot. */
  readonly injuries: DeathKind[] = [];

  constructor(
    world: Matter.World,
    private clock: Clock,
    x: number,
    y: number,
  ) {
    this.previousX = x;
    this.previousY = y;
    this.body = Matter.Bodies.circle(x, y, GARY.radius, {
      density: 0.001,
      friction: 0.02,
      frictionStatic: 0,
      frictionAir: 0.01,
      restitution: 0.05,
      label: 'gary',
      collisionFilter: { category: CAT.gary, mask: 0xffffffff, group: 0 },
    });
    Matter.Body.setInertia(this.body, Infinity);
    Matter.Composite.add(world, this.body);
    this.lastX = x;
  }

  get x() {
    return this.body.position.x;
  }
  get y() {
    return this.body.position.y;
  }
  get alive() {
    return this.state !== 'dead';
  }

  grounded(now: number) {
    return now - this.lastGroundAt < 120;
  }

  say(text: string, ms = 1500, cue?: SpeechCue) {
    const resolvedCue =
      cue ?? (this.lastPicked?.text === text ? POOL_CUES.get(this.lastPicked.pool) : undefined) ?? 'babble';
    this.speech = { text, until: this.clock.now + ms };
    const gap = GARY.chatterMinMs + this.clock.chatter() * Math.max(0, GARY.chatterMaxMs - GARY.chatterMinMs);
    this.nextChatAt = this.clock.now + ms + gap;
    this.clock.emit({ type: 'garySpeak', text, ms, cue: resolvedCue, x: this.x, y: this.y });
  }

  /** A line from one of the lists in lines.ts (not the same one twice in a row). */
  line(pool: readonly string[]) {
    const text = pickLine(pool, () => this.clock.chatter(), this.lastLine.get(pool));
    this.lastLine.set(pool, text);
    this.lastPicked = { text, pool };
    return text;
  }

  /** One of your powers just moved him and he's fine: he says thanks, if he isn't busy. */
  react(power: PowerKind, now: number) {
    if (this.state !== 'wander' && this.state !== 'dazed') return;
    if (this.target || now < this.speech.until || now - this.reactedAt < GARY.reactGapMs) return;
    this.reactedAt = now;
    this.say(this.line(LINES.thanks[power]), 1400, 'thanks');
  }

  setState(s: GaryState, now: number) {
    const prev = this.state;
    if (s !== 'obsess') this.diving = false;
    this.state = s;
    this.stateAt = now;
    this.stuckMs = 0;
    if (s !== prev) {
      if (s === 'notice') {
        this.clock.emit({ type: 'garyCue', kind: 'notice', x: this.x, y: this.y });
      } else if (s === 'obsess') {
        this.clock.emit({ type: 'garyCue', kind: 'obsess', x: this.x, y: this.y, hazard: this.target?.kind });
      }
    }
  }

  beginTick() {
    this.inWater = false;
    this.engaging = false;
    this.panicking = false;
  }

  /** Velocity change since the end of last tick (i.e. caused by the physics step). */
  impactSinceLastTick(): number {
    const v = this.body.velocity;
    return Math.hypot(v.x - this.prevVel.x, v.y - this.prevVel.y);
  }

  update(now: number, hazards: Hazard[]) {
    const dt = TICK_MS;
    const grounded = this.grounded(now);
    this.onIce = grounded && !this.inWater && this.lastIceAt >= this.lastSolidAt && now - this.lastIceAt < 120;
    // Matter.js accumulates persistent tangent impulses on inertia=Infinity circles; zero contact friction
    // while on ice so ICE.traction and ICE.friction control his glide cleanly.
    this.body.friction = this.onIce ? 0 : 0.02;

    // Drop through the bridge when he's decided to jump.
    const base = 0xffffffff & ~CAT.debris;
    this.body.collisionFilter.mask = now < this.phaseBridgeUntil ? base & ~CAT.bridge : base;

    if (!this.inWater) this.drown = Math.max(0, this.drown - dt / 2000);

    if (this.state === 'dead' || this.state === 'won') {
      this.drive = this.state === 'won' ? 0 : null;
      this.panicking = false;
      return;
    }

    // Stuck detection: he wanted to walk last tick but didn't go anywhere.
    const tryingToMove = (this.state === 'wander' || this.state === 'obsess') && !!this.drive;
    const moved = Math.abs(this.x - this.lastX);
    this.lastX = this.x;
    if (tryingToMove && grounded && moved < 0.3) this.stuckMs += dt;
    else this.stuckMs = 0;
    this.drive = null;

    for (const h of hazards) if (!h.passed && !h.removed) h.checkPassed(this);

    // Blind bee-panic sprint: bolts uphill ignoring normal notice stops until the swarm is scattered.
    if (this.panicking && this.state !== 'dazed' && this.state !== 'pray') {
      this.target = null;
      this.frustrationMs = 0;
      if (this.state !== 'wander') this.setState('wander', now);
      this.walk(1, BEEHIVE.panicSpeed);
      if (this.speech.until < now) this.say(this.line(LINES.beePanic), 650, 'babble');
    } else switch (this.state) {
      case 'wander': {
        if (now < this.pausedUntil) {
          this.drive = 0;
          break;
        }
        this.walk(1, GARY.walkSpeed);
        const seen = this.lookForTrouble(now, hazards);
        if (seen) {
          this.target = seen;
          this.lureLine = this.line(LINES.lure[seen.kind] ?? [seen.lureText]);
          this.setState('notice', now);
          this.say('?', 400, 'notice');
        } else if (now >= this.nextChatAt && now >= this.speech.until) {
          this.say(this.line(this.idlePool()), 2000, 'babble');
        }
        break;
      }
      case 'notice': {
        const noticeMs = GARY.noticeMs * (this.clock.modifiers.extraDumb ? CHALLENGE.noticeFactor : 1);
        const t = this.target;
        if (!t || t.removed || !t.alluring(now)) {
          this.loseInterest(now, this.line((t && LINES.gone[t.kind]) || LINES.goneAny), forgetMs(t, 2000), 'aww');
          break;
        }
        this.facing = Math.sign(t.lurePoint().x - this.x) || 1;
        this.drive = 0;
        if (now - this.stateAt > 400 && this.speech.text === '?') this.say('!  ' + this.lureLine, noticeMs, 'lure');
        if (now - this.stateAt > noticeMs) {
          this.frustrationMs = 0;
          this.setState('obsess', now);
        }
        break;
      }
      case 'obsess': {
        const t = this.target;
        if (!t || t.removed || !t.alluring(now)) {
          this.loseInterest(now, this.line((t && LINES.gone[t.kind]) || LINES.goneAny), forgetMs(t, 2500), 'aww');
          break;
        }
        const lp = t.lurePoint();
        const dx = lp.x - this.x;
        const dist = Math.hypot(dx, lp.y - this.y);
        if (dist > t.lureRadius * 1.7) {
          this.loseInterest(now, this.line(LINES.far), 3000, 'far');
          break;
        }
        const speed = GARY.obsessSpeed * (this.clock.modifiers.extraDumb ? CHALLENGE.chargeFactor : 1);
        if (Math.abs(dx) > 8) this.walk(Math.sign(dx), speed);
        else this.drive = 0;
        this.engaging = t.obsess(this, now);
        if (this.state !== 'obsess') break; // obsess() may have killed him

        // Hopping uselessly at a wall counts as frustration too.
        const blocked = this.stuckMs > 0 || Math.abs(dx) <= 8 || now - this.lastHopAt < 1200;
        if (!this.engaging && blocked) this.frustrationMs += dt;
        if (this.frustrationMs > GARY.boredomMs) {
          this.loseInterest(now, this.line(LINES.bored), GARY.ignoreMs, 'aww');
          break;
        }
        if (this.speech.until < now) this.say(this.line(LINES.chase[t.kind] ?? [this.lureLine]), 700, 'babble');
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
        if (now - this.stateAt > GARY.prayMs) this.setState('wander', now);
        break;
      }
    }

    // Hop when walking into something. Clears small bumps, not god-sized walls.
    if (this.stuckMs > GARY.stuckHopMs && now - this.lastHopAt > GARY.hopCooldownMs && grounded) {
      this.lastHopAt = now;
      Matter.Body.setVelocity(this.body, { x: this.facing * 1.5, y: -GARY.hopVelocity });
      this.clock.emit({ type: 'garyCue', kind: 'hop', x: this.x, y: this.y });
    }
  }

  private walk(dir: number, speed: number) {
    this.facing = dir;
    this.drive = dir * speed;
  }

  /** Called right before each physics step: keeps his walking speed steady (or sliding smoothly on ice). */
  applyDrive(now: number) {
    if (!this.inWater && !this.grounded(now)) return;
    if (this.drive === null) {
      if (this.onIce && !this.inWater) {
        const vx = this.body.velocity.x;
        Matter.Body.setVelocity(this.body, { x: vx * (1 - ICE.friction), y: this.body.velocity.y });
      }
      return;
    }
    const speed = this.inWater ? this.drive * POND.swimFactor : this.drive;
    if (this.onIce && !this.inWater) {
      const vx = this.body.velocity.x;
      Matter.Body.setVelocity(this.body, { x: vx + (speed - vx) * ICE.traction, y: this.body.velocity.y });
      return;
    }
    Matter.Body.setVelocity(this.body, { x: speed, y: this.body.velocity.y });
  }

  private lookForTrouble(now: number, hazards: Hazard[]): Hazard | null {
    let best: Hazard | null = null;
    let bestD = Infinity;
    for (const h of hazards) {
      if (h.passed || h.removed || now < h.ignoredUntil || !h.alluring(now)) continue;
      const p = h.lurePoint();
      if (p.x < this.x - 40) continue; // he only looks forward
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < h.lureRadius * (this.clock.modifiers.extraDumb ? CHALLENGE.lureFactor : 1) && d < bestD) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  loseInterest(now: number, line: string, ignoreMs: number, cue: SpeechCue = 'aww') {
    if (this.target) this.target.ignoredUntil = now + ignoreMs;
    this.target = null;
    this.frustrationMs = 0;
    this.setState('wander', now);
    this.say(line, 1400, cue);
  }

  daze(now: number, strong: boolean) {
    if (this.state === 'dead' || this.state === 'won' || this.state === 'pray') return;
    const wasDazed = this.state === 'dazed';
    const scrambled = strong && Boolean(this.target);
    if (strong && this.target) {
      // A big gust scrambles what little brain he has. If you threw him past the
      // thing, he won't look back.
      this.target.ignoredUntil = now + GARY.scrambleIgnoreMs;
      this.target = null;
    }
    this.diving = false;
    this.drive = null;
    this.state = 'dazed';
    this.stateAt = now;
    if (!wasDazed) {
      const fast = Math.hypot(this.body.velocity.x, this.body.velocity.y) > 7;
      this.clock.emit({ type: 'garyCue', kind: 'dazed', x: this.x, y: this.y, fast });
    }
    if (scrambled) {
      this.say(this.line(LINES.scrambled), 900, 'scrambled');
    }
  }

  kill(now: number, cause: string, kind: DeathKind) {
    if (this.state === 'dead') return;
    this.deathCause = cause;
    this.deathKind = kind;
    this.deathAt = now;
    this.deathVel = { x: this.body.velocity.x, y: this.body.velocity.y };
    this.preDeathVel = { ...this.prevVel };
    this.deathFacing = this.facing;
    this.injuries.push(kind);
    this.target = null;
    this.drive = null;
    this.onIce = false;
    this.setState('dead', now);
    this.speech = { text: '', until: 0 };
  }

  respawn(x: number, y: number, now: number) {
    Matter.Body.setPosition(this.body, { x, y });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    this.lastX = x;
    this.prevVel = { x: 0, y: 0 };
    this.lastGroundAt = -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.onIce = false;
    this.drown = 0;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.target = null;
    this.diving = false;
    this.frustrationMs = 0;
    this.ignoreImpactUntil = now + GARY.respawnGraceMs;
    this.pausedUntil = now + GARY.respawnPauseMs;
    this.lastGodTouchAt = -1e9;
    this.lastGodTouchKind = '';
    this.setState('wander', now);
    this.say(this.line(this.respawnPool()), 1400, this.injuries.length ? 'respawn' : 'babble');
  }

  /** What to chat about while walking: sometimes how high he is, or how battered. */
  private idlePool(): readonly string[] {
    const r = this.clock.chatter();
    if (this.clock.altitude > 100 && r < 0.4) return LINES.idleHigh;
    if (this.injuries.length >= 2 && r > 0.6) return LINES.idleHurt;
    return LINES.idle;
  }

  private respawnPool(): readonly string[] {
    const last = this.injuries[this.injuries.length - 1];
    if (!last) return LINES.hello;
    if (this.injuries.length >= 5 && this.clock.chatter() < 0.35) return LINES.respawnAgain;
    return LINES.respawn[last];
  }

  endTick() {
    this.previousX = this.x;
    this.previousY = this.y;
    const v = this.body.velocity;
    this.prevVel = { x: v.x, y: v.y };
  }
}

/**
 * How long he ignores something that stopped being interesting. Not boulders: one that stalls (say, blown
 * back up the hill) and then rolls back down at him should get the full "?" warning again straight away,
 * not ambush him while he's ignoring it.
 */
function forgetMs(t: Hazard | null, ms: number) {
  return t?.kind === 'boulder' ? 0 : ms;
}

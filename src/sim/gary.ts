import Matter from 'matter-js';
import { BEEHIVE, CAT, CHALLENGE, GARY, ICE, POND, QUICKSAND, SKILL, SPRINT, TICK_MS } from './config';
import type { Modifiers, SimDebugFlags, SimEvent } from './sim';
import type { GameMode } from './level';
import type { GaryAct, GaryTrap, Hazard } from './hazards';
import type { PowerKind } from './powers';
import { LINES, pickLine } from './lines';

export type GaryState = 'wander' | 'notice' | 'obsess' | 'dazed' | 'pray' | 'dead' | 'won';

/** How he died, so the renderer can pick the right slapstick. */
export type DeathKind =
  | 'drowned'
  | 'mauled'
  | 'spiked'
  | 'flattened'
  | 'snowballed'
  | 'smitten'
  | 'splat'
  | 'flung'
  | 'zapped'
  | 'stung'
  | 'toasted'
  | 'chomped'
  | 'quicksunk'
  | 'scorched'
  | 'gonged';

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
  [LINES.sunBoop, 'win'],
  [LINES.sunCosmicDunk, 'win'],
  [LINES.sunBonk, 'win'],
  [LINES.zeal, 'babble'],
  [LINES.feather, 'thanks'],
  [LINES.clutch, 'thanks'],
  [LINES.surf, 'babble'],
  [LINES.respawnAgain, 'respawn'],
  ...Object.values(LINES.gone)
    .filter((pool): pool is readonly string[] => Boolean(pool))
    .map((pool) => [pool, 'aww'] as const),
  ...Object.values(LINES.thanks).map((pool) => [pool, 'thanks'] as const),
  ...Object.values(LINES.respawn).map((pool) => [pool, 'respawn'] as const),
]);

export interface Clock {
  readonly modifiers: Readonly<Modifiers>;
  readonly debug: Readonly<SimDebugFlags>;
  readonly now: number;
  readonly mode: GameMode;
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
  /** True while wading/sinking inside an unfrozen Quicksand Pit. */
  inQuicksand = false;
  /** 0..1 progressive sinking progress in Quicksand; dies 'quicksunk' at 1. */
  quicksandSink = 0;
  /** True while touched by an active unblocked Solar Prism beam this tick. */
  inSolarBeam = false;
  /** 0..1 brief heat sizzle exposure in a Solar Prism beam; dies 'scorched' at 1. */
  solarHeat = 0;
  /** True while chased by an active bee swarm: sprints blindly uphill into whatever is ahead. */
  panicking = false;
  drown = 0;
  phaseBridgeUntil = 0;
  /** Briefly ignore water drag after a gust so it can actually pull him out. */
  waterGraceUntil = 0;
  /** Timestamp of Gary's latest uphill Gust boost (enables Dust Devil Dust Surf). */
  lastForwardGustAt = -1e9;
  /** Sunset Sprint momentum, 0..1. */
  zeal = 0;
  /** Armed by catching a fast fall with an upward gust; landing splat damage is absorbed until then. */
  featherReadyUntil = 0;
  /** End time of the brief post-miracle speed surge in Sunset Sprint. */
  miracleSurgeUntil = 0;
  /** End time of the post-Clutch Save walk-speed boost. */
  hypedUntil = 0;
  /** End time of an active Ice Surf glide and its safe Earth-pillar braking grace. */
  surfingUntil = 0;
  surfBrakeGraceUntil = 0;
  /** Timestamp of Gary's latest Nimbus Cloud bounce (used for Alley-Oop gust & Trapeze combos). */
  lastNimbusBounceAt = -1e9;
  /** Timestamp of Gary's latest Halo Tether latch/release (used for Trapeze combos with Nimbus). */
  lastTetherAt = -1e9;

  /** Engaging = actively in the jaws of his current obsession this tick. */
  engaging = false;
  /** Bespoke slapstick act driven by the current obsession's steering directive. */
  act: GaryAct = 'none';
  /** Active physical trap (snowball core, chomper vine, dust vortex, geyser plume, pendulum cling), or null. */
  trap: GaryTrap | null = null;
  /** Just respawned: standing still, not looking for trouble yet. */
  private pausedUntil = 0;
  /** Respawn invulnerability window (separate from gust/pillar impact grace). */
  private respawnGraceUntil = 0;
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
  private sprintStallMs = 0;
  private stallAnchorX = 0;
  private frustrationMs = 0;
  private nextZealBarkAt = -1e9;
  private zealTier: 0 | 1 | 2 = 0;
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
    this.stallAnchorX = x;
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

  /** Actively gliding on ice from a shallow forward surf gust. */
  isSurfing(now: number): boolean {
    return (
      this.alive &&
      this.surfingUntil > now &&
      this.state === 'wander' &&
      (this.onIce || now - this.lastIceAt < 180) &&
      this.body.velocity.x > GARY.walkSpeed * 1.15
    );
  }

  /** Sunset Sprint walking speed multiplier from Zeal plus any post-miracle surge. */
  zealSpeedFactor(now: number) {
    if (this.clock.mode !== 'sprint') return 1;
    const base = SPRINT.baseSpeedFactor + (SPRINT.maxSpeedFactor - SPRINT.baseSpeedFactor) * this.zeal;
    return base * (now < this.miracleSurgeUntil ? SPRINT.miracleSurgeFactor : 1);
  }

  /** Add Zeal (clamped to 0..1) and emit tier transitions upward. */
  boostZeal(amount: number) {
    if (this.clock.mode !== 'sprint') return;
    this.zeal = Math.min(1, Math.max(0, this.zeal + amount));
    this.emitZealTiers();
  }

  resetZeal() {
    if (this.clock.mode !== 'sprint') return;
    this.zeal = 0;
    this.zealTier = 0;
    this.miracleSurgeUntil = 0;
    this.sprintStallMs = 0;
    this.stallAnchorX = this.x;
  }

  private emitZealTiers() {
    if (this.zeal < 0.45) this.zealTier = 0;
    else if (this.zealTier === 2 && this.zeal < 0.9) this.zealTier = 1;
    if (this.zeal >= 0.95 && this.zealTier < 2) {
      this.zealTier = 2;
      this.clock.emit({ type: 'zealTier', tier: 2, x: this.x, y: this.y });
    } else if (this.zeal >= 0.5 && this.zealTier < 1) {
      this.zealTier = 1;
      this.clock.emit({ type: 'zealTier', tier: 1, x: this.x, y: this.y });
    }
  }

  private updateZeal(now: number, dt: number, moved: number, grounded: boolean) {
    if (this.clock.mode !== 'sprint' || !this.alive || this.state === 'won') return;
    const forwardDx = this.x - this.previousX;
    if (this.state === 'wander' || this.panicking) {
      if (this.x > this.stallAnchorX + 6) {
        this.stallAnchorX = this.x;
        this.sprintStallMs = 0;
      } else if (!this.inWater && now >= this.pausedUntil) {
        this.sprintStallMs += dt;
      }
    } else {
      this.stallAnchorX = this.x;
      this.sprintStallMs = 0;
    }
    if (this.stuckMs >= SPRINT.stallResetMs || this.sprintStallMs >= SPRINT.stallResetMs) {
      this.resetZeal();
      return;
    }
    if (this.inWater || this.state === 'notice' || this.state === 'obsess') {
      this.zeal = Math.max(0, this.zeal - (SPRINT.zealDecayPerSec * dt) / 1000);
    } else if (this.state === 'wander' || this.panicking) {
      const uphill = moved > 0.35 && forwardDx > 0;
      const airbornePush = !grounded && this.body.velocity.x > 1.5;
      if (uphill || airbornePush) {
        this.zeal = Math.min(1, this.zeal + (SPRINT.zealGainPerSec * dt) / 1000);
      }
    }
    this.emitZealTiers();
    if (
      this.zeal >= 0.75 &&
      now >= this.nextZealBarkAt &&
      !this.target &&
      this.state === 'wander' &&
      now >= this.speech.until
    ) {
      this.nextZealBarkAt = now + SPRINT.barkCooldownMs;
      this.say(this.line(LINES.zeal), 1100, 'babble');
    }
  }

  /** True while Gary is still in his post-respawn grace or pause window. */
  inRespawnProtection(now: number) {
    return now < this.pausedUntil || now < this.respawnGraceUntil;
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
    if (s !== 'obsess') {
      this.diving = false;
      this.act = 'none';
    }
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

  /** Enter or update a physical slapstick trap state (resets boredom/diving). */
  setTrap(trap: GaryTrap | null) {
    this.trap = trap;
    if (trap) {
      this.diving = false;
      this.frustrationMs = 0;
      this.stuckMs = 0;
    }
  }

  /** Clear any active trap state cleanly. */
  clearTrap() {
    this.trap = null;
  }

  beginTick() {
    this.inWater = false;
    this.inQuicksand = false;
    this.inSolarBeam = false;
    this.engaging = false;
    this.panicking = false;
    this.act = 'none';
  }

  /** Velocity change since the end of last tick (i.e. caused by the physics step). */
  impactSinceLastTick(): number {
    const v = this.body.velocity;
    return Math.hypot(v.x - this.prevVel.x, v.y - this.prevVel.y);
  }

  update(now: number, hazards: Hazard[], phaseOneWay = false) {
    const dt = TICK_MS;
    const grounded = this.grounded(now);
    this.onIce = grounded && !this.inWater && this.lastIceAt >= this.lastSolidAt && now - this.lastIceAt < 120;
    // Matter.js accumulates persistent tangent impulses on inertia=Infinity circles; zero contact friction
    // while on ice so ICE.traction and ICE.friction control his glide cleanly.
    this.body.friction = this.onIce ? 0 : 0.02;

    // Drop through chasm bridge when jumping, and pass cleanly upward through one-way High-Road ledges.
    let mask = 0xffffffff & ~CAT.debris;
    if (now < this.phaseBridgeUntil) mask &= ~CAT.bridge;
    if (phaseOneWay) mask &= ~CAT.oneWay;
    this.body.collisionFilter.mask = mask;

    if (!this.inWater) this.drown = Math.max(0, this.drown - dt / 2000);
    if (!this.inQuicksand) this.quicksandSink = Math.max(0, this.quicksandSink - dt / 1800);
    if (!this.inSolarBeam) this.solarHeat = Math.max(0, this.solarHeat - dt / 400);

    if (this.state === 'dead' || this.state === 'won') {
      this.drive = null;
      this.panicking = false;
      return;
    }

    if ((this.state === 'notice' || this.state === 'obsess') || (!this.onIce && now - this.lastIceAt > 200)) {
      this.surfingUntil = 0;
    }

    // Stuck detection: he wanted to walk last tick but didn't go anywhere.
    const tryingToMove = (this.state === 'wander' || this.state === 'obsess') && !!this.drive;
    const moved = Math.abs(this.x - this.lastX);
    this.lastX = this.x;
    if (tryingToMove && grounded && moved < 0.3) this.stuckMs += dt;
    else this.stuckMs = 0;
    this.drive = null;

    for (const h of hazards) if (!h.passed && !h.removed) h.checkPassed(this);

    // Physically trapped inside a hazard (snowball, chomper vine, dust vortex, geyser plume, pendulum cling):
    // let the owning hazard manage motion until rescued or resolved.
    if (this.trap !== null) {
      this.drive = null;
      this.frustrationMs = 0;
      this.stuckMs = 0;
      this.engaging = true;
      if (this.clock.mode === 'sprint') this.updateZeal(now, dt, moved, grounded);
      return;
    }

    // Blind bee-panic sprint: bolts uphill ignoring normal notice stops until the swarm is scattered.
    if (this.panicking && this.state !== 'dazed' && this.state !== 'pray') {
      this.target = null;
      this.frustrationMs = 0;
      if (this.state !== 'wander') this.setState('wander', now);
      this.walk(1, Math.max(BEEHIVE.panicSpeed, GARY.walkSpeed * this.zealSpeedFactor(now)));
      if (this.speech.until < now) this.say(this.line(LINES.beePanic), 650, 'babble');
    } else switch (this.state) {
      case 'wander': {
        if (now < this.pausedUntil) {
          this.drive = 0;
          break;
        }
        const hopFactor = now < this.hypedUntil ? SKILL.clutchHypedFactor : 1;
        this.walk(1, GARY.walkSpeed * this.zealSpeedFactor(now) * hopFactor);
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
        const noticeMs =
          GARY.noticeMs *
          (this.clock.modifiers.extraDumb ? CHALLENGE.noticeFactor : 1) *
          (this.clock.mode === 'sprint' ? SPRINT.noticeFactor : 1);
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
        const steer = t.obsessSteering?.(this, now) ?? { mode: 'default' as const };
        this.act = steer.act ?? 'none';
        let customManaged = false;
        switch (steer.mode) {
          case 'stop':
            if (steer.facing) this.facing = steer.facing;
            this.drive = 0;
            break;
          case 'walkTo': {
            const targetDx = steer.x - this.x;
            const walkSpeed = steer.speed ?? speed;
            if (Math.abs(targetDx) > 8) this.walk(Math.sign(targetDx), walkSpeed);
            else {
              this.drive = 0;
              if (steer.facing) this.facing = steer.facing;
            }
            break;
          }
          case 'managed':
            this.drive = null;
            customManaged = true;
            break;
          default:
            if (Math.abs(dx) > 8) this.walk(Math.sign(dx), speed);
            else this.drive = 0;
            break;
        }
        this.engaging = t.obsess(this, now);
        if (this.state !== 'obsess' || this.trap !== null) break; // obsess() may have killed or trapped him

        // Hopping uselessly at a wall counts as frustration too (never while deliberately posed/managed).
        const blocked =
          !customManaged &&
          steer.mode !== 'stop' &&
          (this.stuckMs > 0 || Math.abs(dx) <= 8 || now - this.lastHopAt < 1200);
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

    if (this.clock.mode === 'sprint') this.updateZeal(now, dt, moved, grounded);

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
    if (this.trap !== null) return;
    if (this.state === 'won') {
      // Victory sandbox: no air drag (so powers launch him cleanly) and gentle ground damping.
      if (!this.inWater && !this.grounded(now)) return;
      if (this.grounded(now) && !this.inWater) {
        Matter.Body.setVelocity(this.body, { x: this.body.velocity.x * 0.9, y: this.body.velocity.y });
      }
      return;
    }
    if (!this.inWater && !this.inQuicksand && !this.grounded(now)) return;
    if (this.onIce && !this.inWater && this.isSurfing(now)) {
      const vx = Math.min(SKILL.surfMaxSpeed, Math.max(0, this.body.velocity.x));
      const glide = vx + (SKILL.surfMaxSpeed - vx) * 0.06;
      Matter.Body.setVelocity(this.body, { x: glide, y: this.body.velocity.y });
      return;
    }
    if (this.drive === null) {
      if (this.onIce && !this.inWater) {
        const vx = this.body.velocity.x;
        Matter.Body.setVelocity(this.body, { x: vx * (1 - ICE.friction), y: this.body.velocity.y });
      }
      return;
    }
    const speed = this.inQuicksand
      ? this.drive * QUICKSAND.wadeFactor
      : this.inWater
        ? this.drive * POND.swimFactor
        : this.drive;
    if (this.onIce && !this.inWater) {
      const vx = this.body.velocity.x;
      Matter.Body.setVelocity(this.body, { x: vx + (speed - vx) * ICE.traction, y: this.body.velocity.y });
      return;
    }
    Matter.Body.setVelocity(this.body, { x: speed, y: this.body.velocity.y });
  }

  private lookForTrouble(now: number, hazards: Hazard[]): Hazard | null {
    if (this.clock.debug.ignoreLures) return null;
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

  /** Wake Gary out of a shrine prayer without disturbing any other state. */
  interruptPray(now: number): void {
    if (this.state === 'pray') this.setState('wander', now);
  }

  daze(now: number, strong: boolean) {
    if (this.state === 'dead' || this.state === 'won' || this.state === 'pray') return;
    this.resetZeal();
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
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
    this.resetZeal();
    this.featherReadyUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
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
    this.act = 'none';
    this.trap = null;
    this.setState('dead', now);
    this.speech = { text: '', until: 0 };
  }

  /** Move him cleanly (debug teleport) and reset transient motion/obsession state. */
  teleportTo(x: number, y: number, now: number) {
    Matter.Body.setPosition(this.body, { x, y });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.body, 0);
    this.previousX = x;
    this.previousY = y;
    this.lastX = x;
    this.stallAnchorX = x;
    this.sprintStallMs = 0;
    this.stuckMs = 0;
    this.frustrationMs = 0;
    this.drown = 0;
    this.inQuicksand = false;
    this.quicksandSink = 0;
    this.inSolarBeam = false;
    this.solarHeat = 0;
    this.lastForwardGustAt = -1e9;
    this.target = null;
    this.drive = null;
    this.diving = false;
    this.inWater = false;
    this.onIce = false;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.featherReadyUntil = 0;
    this.ignoreImpactUntil = now + 400;
    this.lastGroundAt = -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.respawnGraceUntil = 0;
    this.pausedUntil = 0;
    this.lastGodTouchAt = -1e9;
    this.lastGodTouchKind = '';
    this.prevVel = { x: 0, y: 0 };
    this.engaging = false;
    this.panicking = false;
    this.act = 'none';
    this.trap = null;
    this.hypedUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
    this.setState('wander', now);
  }

  /** Re-anchor transient time-based windows after a debug clock jump. */
  resyncClock(now: number) {
    this.stateAt = now;
    this.lastGroundAt = this.grounded(now) ? now : -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.lastHopAt = -1e9;
    this.reactedAt = -1e9;
    this.nextChatAt = now + 2500;
    this.nextZealBarkAt = -1e9;
    this.ignoreImpactUntil = 0;
    this.respawnGraceUntil = 0;
    this.pausedUntil = 0;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.featherReadyUntil = 0;
    this.miracleSurgeUntil = 0;
    this.hypedUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
    this.lastForwardGustAt = -1e9;
    this.lastGodTouchAt = -1e9;
    if (this.speech.until > now) this.speech = { text: '', until: 0 };
  }

  respawn(x: number, y: number, now: number) {
    Matter.Body.setPosition(this.body, { x, y });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    this.lastX = x;
    this.stallAnchorX = x;
    this.sprintStallMs = 0;
    this.prevVel = { x: 0, y: 0 };
    this.lastGroundAt = -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.onIce = false;
    this.drown = 0;
    this.inQuicksand = false;
    this.quicksandSink = 0;
    this.inSolarBeam = false;
    this.solarHeat = 0;
    this.lastForwardGustAt = -1e9;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.featherReadyUntil = 0;
    this.hypedUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
    this.target = null;
    this.diving = false;
    this.act = 'none';
    this.trap = null;
    this.frustrationMs = 0;
    this.resetZeal();
    this.ignoreImpactUntil = now + GARY.respawnGraceMs;
    this.respawnGraceUntil = now + GARY.respawnGraceMs;
    this.pausedUntil = this.clock.mode === 'sprint' ? 0 : now + GARY.respawnPauseMs;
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
  return t?.kind === 'boulder' ||
    t?.kind === 'snowball' ||
    t?.kind === 'lavaBomb'
    ? 0
    : ms;
}

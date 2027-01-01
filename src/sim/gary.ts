import Matter from 'matter-js';
import { BEEHIVE, CAT, CHALLENGE, FRIEND_MODE, GARY, ICE, POND, QUICKSAND, SKILL, SPRINT, TICK_MS, WIPEOUT } from './config';
import type { Modifiers, SimDebugFlags, SimEvent } from './sim';
import type { GameMode, LevelDef } from './level';
import type { ModeCapabilities } from './game-mode';
import type { TrialPhysicsConfig } from './mountains';
import type { GaryAct, GaryTrap, Hazard } from './hazards';
import type { PowerKind } from './powers';
import type { PlayerSlot } from './coop';
import type { FriendInputState, FriendSabotageStats } from './friend-mode';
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
  | 'gonged'
  | 'stamped'
  | 'flared'
  | 'returned';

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
  [LINES.friendDive, 'dive'],
  [LINES.sunPull, 'lure'],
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
  readonly level?: LevelDef;
  readonly engine?: { readonly gravity: Matter.Gravity };
  readonly modifiers: Readonly<Modifiers>;
  readonly debug: Readonly<SimDebugFlags>;
  readonly now: number;
  readonly mode: GameMode;
  readonly capabilities: Readonly<ModeCapabilities>;
  /** Optional ski-trial locomotion overrides provided by the active mountain director. */
  readonly trialPhysics?: TrialPhysicsConfig;
  /** How high he is, in metres (for what he chats about). */
  readonly altitude: number;
  /** Optional terrain slope query (rad, y down: positive = downhill right) for momentum physics. */
  slopeAt?(x: number): number;
  /** Optional terrain surface height query (sim px, y down) for airborne trajectory prediction. */
  heightAt?(x: number): number;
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
  /** True while floating inside an active Zero-G Starlight Dome this tick. */
  inZeroG = false;
  /** True while chased by an active bee swarm: sprints blindly uphill into whatever is ahead. */
  panicking = false;
  /** True while tucked aerodynamically down a steep slope or off a ski lip. */
  tucking = false;
  drown = 0;
  phaseBridgeUntil = 0;
  /** Briefly ignore water drag after a gust so it can actually pull him out. */
  waterGraceUntil = 0;
  /** Brief window after a gust where Gary's boots yield instead of immediately braking or snapping back. */
  gustYieldUntil = 0;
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
  lastNimbusBounceActor?: PlayerSlot;
  /** Timestamp of Gary's latest Halo Tether latch/release (used for Trapeze combos with Nimbus). */
  lastTetherAt = -1e9;
  lastTetherActor?: PlayerSlot;
  /** End time of an intentional uphill ecosystem launch (Goat Boost / Tree Seesaw) for superhero air pose. */
  ecoLaunchUntil = 0;
  /** End time of a hostile backward Goat headbutt recoil pose. */
  goatButtUntil = 0;
  /** End time of a comical static-electricity frizz buzz near lightning rods / electrified pillars. */
  staticShockUntil = 0;
  /** Dry-ground stride multiplier applied by unsheltered alpine crosswinds (1 = calm or sheltered). */
  windStrideFactor = 1;
  /** End time of Playable Gary's Ragdoll Dive / Hug Lunge flop (Keep Your Friend Alive). */
  diveUntil = 0;
  /** Cooldown end time for Playable Gary's Ragdoll Dive / Hug Lunge. */
  diveCooldownUntil = 0;
  /** Cooldown end time for Playable Gary's Jump. */
  jumpCooldownUntil = 0;
  /** End time of the anti-stall Sun Pull urge pulling Playable Gary briskly uphill. */
  sunPullUntil = 0;
  /** Horizontal direction of Playable Gary's active Ragdoll Dive (-1 or 1). */
  diveDir: -1 | 1 = 1;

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
  /** Semantic cue of the currently active speech bubble, so flavor chatter never drowns out warnings. */
  private speechCue: SpeechCue = 'babble';
  /** Hazards Gary already waved at during a clean airborne/high-road pass this life. */
  private glancedIds = new Set<number>();
  /** Rate-limit incoming warning callouts for returning deflected projectiles. */
  private lastIncomingAlertAt = -1e9;
  /** When he'll next pipe up about nothing in particular. */
  /** He lets the opening message have the stage before he starts chatting. */
  private nextChatAt = 2500;
  get trialPhysics() {
    return Boolean(this.clock.trialPhysics);
  }

  private jumpArmed = false;
  private lastLaunchAt = -1e9;

  trialLaunch(kind: 'steam' | 'snow' | 'nimbus' | 'jump') {
    const now = this.clock.now;
    this.clock.emit({ type: 'trialLaunch', kind, x: this.x, y: this.y });
    this.ecoLaunchUntil = now + WIPEOUT.launchGraceMs;
    if (now - this.lastLaunchAt < GARY.reactGapMs || (now < this.speech.until && this.isCriticalCue(this.speechCue))) return;
    this.lastLaunchAt = this.reactedAt = now;
    this.say(this.line(LINES.trial[kind]), WIPEOUT.reactionMs, 'babble');
  }

  awareness?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  private awarenessBarks = 0;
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
  lastGodTouchActor: PlayerSlot = 1;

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
  /** True in Double Booking so each Gary tracks passed/ignored hazards independently. */
  readonly dualRacer: boolean;
  private readonly passedHazardIds = new Set<number>();
  private readonly ignoredHazardUntil = new Map<number, number>();

  constructor(
    private readonly world: Matter.World,
    private clock: Clock,
    x: number,
    y: number,
    opts?: { collisionGroup?: number; dualRacer?: boolean },
  ) {
    this.dualRacer = Boolean(opts?.dualRacer);
    this.previousX = x;
    this.previousY = y;
    this.body = Matter.Bodies.circle(x, y, GARY.radius, {
      density: 0.001,
      friction: 0.02,
      frictionStatic: 0,
      frictionAir: 0.01,
      restitution: 0.05,
      label: 'gary',
      collisionFilter: { category: CAT.gary, mask: 0xffffffff, group: opts?.collisionGroup ?? 0 },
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
  get feetY() {
    return this.body.position.y + GARY.radius;
  }
  get previousFeetY() {
    return this.previousY + GARY.radius;
  }
  get alive() {
    return this.state !== 'dead';
  }

  /**
   * Upright capsule centerline representing Gary's full visual body (~72 px standing, ~48 px tucked)
   * while keeping his Matter.js ground locomotion on the stable lower circle.
   */
  hitSegment(): { x: number; topY: number; bottomY: number; radius: number } {
    const torsoReach = this.tucking || this.diving ? 24 : 42;
    return {
      x: this.x,
      topY: this.y - torsoReach,
      bottomY: this.y,
      radius: GARY.radius,
    };
  }

  /** Closest distance from a world point (px, py) to Gary's upright capsule centerline. */
  distToCapsule(px: number, py: number): number {
    const seg = this.hitSegment();
    const cy = Math.max(seg.topY, Math.min(seg.bottomY, py));
    return Math.hypot(px - seg.x, py - cy);
  }

  /** Closest distance from world segment (ax, ay)-(bx, by) to Gary's upright capsule centerline. */
  distToSegment(ax: number, ay: number, bx: number, by: number): number {
    const seg = this.hitSegment();
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return this.distToCapsule(ax, ay);

    const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
    // Check intersection of the segment with the vertical centerline x = seg.x first.
    if (Math.abs(dx) > 1e-6) {
      const tCross = (seg.x - ax) / dx;
      if (tCross >= 0 && tCross <= 1) {
        const yCross = ay + dy * tCross;
        if (yCross >= seg.topY && yCross <= seg.bottomY) return 0;
      }
    }
    // Otherwise closest distance occurs at one of the 4 endpoint-to-other-segment projections.
    const ptToSeg = (px: number, py: number) => {
      const t = clamp01(((px - ax) * dx + (py - ay) * dy) / lenSq);
      return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
    };
    return Math.min(
      this.distToCapsule(ax, ay),
      this.distToCapsule(bx, by),
      ptToSeg(seg.x, seg.topY),
      ptToSeg(seg.x, seg.bottomY),
    );
  }

  /** True when Gary's upright capsule overlaps axis-aligned rectangle [x1, x2] x [y1, y2] expanded by `pad`. */
  overlapsRect(x1: number, y1: number, x2: number, y2: number, pad = 0): boolean {
    const seg = this.hitSegment();
    const r = seg.radius + pad;
    return seg.x + r >= x1 && seg.x - r <= x2 && seg.bottomY + r >= y1 && seg.topY - r <= y2;
  }

  grounded(now: number) {
    return now - this.lastGroundAt < 120;
  }

  /** Actively gliding on ice from a shallow forward surf gust (survives moving notice). */
  isSurfing(now: number): boolean {
    return (
      this.alive &&
      this.surfingUntil > now &&
      (this.state === 'wander' || this.state === 'notice') &&
      (this.onIce || now - this.lastIceAt < 220) &&
      this.body.velocity.x > GARY.walkSpeed * 1.15
    );
  }

  /** Sunset Sprint walking speed multiplier from Zeal plus any post-miracle surge. */
  zealSpeedFactor(now: number) {
    if (!this.clock.capabilities.zealEnabled) return 1;
    const base = SPRINT.baseSpeedFactor + (SPRINT.maxSpeedFactor - SPRINT.baseSpeedFactor) * this.zeal;
    return base * (now < this.miracleSurgeUntil ? SPRINT.miracleSurgeFactor : 1);
  }

  /** Add Zeal (clamped to 0..1) and emit tier transitions upward. */
  boostZeal(amount: number) {
    if (!this.clock.capabilities.zealEnabled) return;
    this.zeal = Math.min(1, Math.max(0, this.zeal + amount));
    this.emitZealTiers();
  }

  resetZeal() {
    if (!this.clock.capabilities.zealEnabled) return;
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
    if (!this.clock.capabilities.zealEnabled || !this.alive || this.state === 'won') return;
    const forwardDx = this.x - this.previousX;
    const makingProgress = (moved > 0.35 && forwardDx > 0) || (!grounded && this.body.velocity.x > 1.5);
    if (this.state === 'wander' || this.state === 'notice' || this.panicking) {
      if (this.x > this.stallAnchorX + 6) {
        this.stallAnchorX = this.x;
        this.sprintStallMs = 0;
      } else if (!this.inWater && !this.inQuicksand && now >= this.pausedUntil) {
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
    const slowedNotice = this.state === 'notice' && !makingProgress;
    const slowedObsess = this.state === 'obsess' && (this.engaging || !makingProgress);
    if (this.inWater || this.inQuicksand || slowedNotice || slowedObsess) {
      this.zeal = Math.max(0, this.zeal - (SPRINT.zealDecayPerSec * dt) / 1000);
    } else if (makingProgress) {
      this.zeal = Math.min(1, this.zeal + (SPRINT.zealGainPerSec * dt) / 1000);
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

  /** True while Gary is still in his post-death respawn invulnerability window. */
  inRespawnProtection(now: number) {
    return now < this.respawnGraceUntil;
  }

  /** Grant brief respawn-style invulnerability and impact grace (e.g., after a Double Booking warp). */
  grantGrace(now: number, durationMs: number) {
    this.respawnGraceUntil = Math.max(this.respawnGraceUntil, now + durationMs);
    this.ignoreImpactUntil = Math.max(this.ignoreImpactUntil, now + durationMs);
  }

  /** Clear per-Gary passed/ignored hazard memory ahead of `minX` (Double Booking independent respawn/warp). */
  clearHazardMemoryAhead(minX: number, hazards: readonly Hazard[]) {
    if (!this.dualRacer) return;
    this.ignoredHazardUntil.clear();
    for (const h of hazards) {
      if (h.lurePoint().x > minX) this.passedHazardIds.delete(h.id);
    }
  }

  /** Mark hazards behind `minX` as passed for this Gary (used on ?at=<x> start jumps in Double Booking). */
  markHazardsPassedBefore(minX: number, hazards: readonly Hazard[]) {
    if (!this.dualRacer) return;
    for (const h of hazards) {
      if (h.lurePoint().x < minX) this.passedHazardIds.add(h.id);
    }
  }

  private isCriticalCue(cue: SpeechCue): boolean {
    return cue === 'notice' || cue === 'lure' || cue === 'startled' || cue === 'dive' || cue === 'jump';
  }

  say(text: string, ms = 1500, cue?: SpeechCue) {
    const resolvedCue =
      cue ?? (this.lastPicked?.text === text ? POOL_CUES.get(this.lastPicked.pool) : undefined) ?? 'babble';
    // Never let idle flavor chatter overwrite an active critical warning bubble.
    if (
      this.clock.now < this.speech.until &&
      this.isCriticalCue(this.speechCue) &&
      (resolvedCue === 'babble' ||
        (this.trialPhysics && this.speechCue === 'lure' && (resolvedCue === 'aww' || resolvedCue === 'far')))
    ) {
      return;
    }
    this.speech = { text, until: this.clock.now + ms };
    this.speechCue = resolvedCue;
    const gap = GARY.chatterMinMs + this.clock.chatter() * Math.max(0, GARY.chatterMaxMs - GARY.chatterMinMs);
    this.nextChatAt = this.clock.now + ms + gap;
    this.clock.emit({ type: 'garySpeak', text, ms, cue: resolvedCue, x: this.x, y: this.y });
  }

  /** Brief non-obsessive warning shout when a previously deflected projectile genuinely returns at speed. */
  warnIncoming(now: number) {
    if (!this.alive || this.state === 'dead' || this.state === 'won') return;
    if (now - this.lastIncomingAlertAt < 1400) return;
    this.lastIncomingAlertAt = now;
    this.say(this.line(LINES.incoming), 900, 'startled');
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
    const firstDay = this.clock.level?.id === 'tutorial' && this.clock.mode === 'casual';
    let pool: Record<PowerKind, readonly string[]>;
    if (this.awareness !== undefined && this.awareness >= 3) {
      // Keep higher-awareness contextual reactions infrequent (max 2 per climb) so they stay special.
      if (this.awarenessBarks < 2 && this.clock.chatter() < 0.42) {
        this.awarenessBarks++;
        if (this.awareness >= 5) {
          const levelLines = this.awareness === 6 && this.clock.level?.id
            ? LINES.postgameByLevel[this.clock.level.id]
            : undefined;
          this.say(this.line(levelLines ?? (this.awareness === 6 ? LINES.friends : LINES.companion)), 1400, 'thanks');
          return;
        }
        pool = this.awareness === 4 ? LINES.trust : LINES.suspect;
      } else {
        pool = LINES.thanks;
      }
    } else {
      pool = this.awareness === 2 ? LINES.pattern : this.awareness === 1 ? LINES.luck
        : firstDay ? LINES.firstDay : LINES.thanks;
    }
    this.say(this.line(pool[power]), 1400, 'thanks');
  }

  setState(s: GaryState, now: number) {
    const prev = this.state;
    if (s !== 'obsess' && s !== 'notice') {
      this.diving = false;
      this.act = 'none';
    } else if (s === 'notice') {
      this.diving = false;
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
    this.inZeroG = false;
    this.engaging = false;
    this.panicking = false;
    this.act = 'none';
  }

  /** Velocity change since the end of last tick (i.e. caused by the physics step). */
  impactSinceLastTick(): number {
    const v = this.body.velocity;
    return Math.hypot(v.x - this.prevVel.x, v.y - this.prevVel.y);
  }

  update(
    now: number,
    hazards: Hazard[],
    phaseOneWay = false,
    friendControl?: { input: FriendInputState; actor: PlayerSlot; stats: FriendSabotageStats },
  ) {
    const dt = TICK_MS;
    let grounded = this.grounded(now);
    const trialCfg = this.clock.trialPhysics;
    if (trialCfg && this.alive && this.state !== 'won') {
      const jumpX = trialCfg.jumpLipX;
      const vx = this.body.velocity.x;
      const fastEnough = trialCfg.minJumpSpeed <= 0 ? vx > 0 : vx >= trialCfg.minJumpSpeed;
      if (this.jumpArmed && grounded && this.lastX < jumpX && this.x >= jumpX && fastEnough && !this.trap) {
        // Only a fast crossing of the lip converts the descent into a jump.
        this.lastGroundAt = -1e9;
        grounded = false;
        this.ignoreImpactUntil = Math.max(this.ignoreImpactUntil, now + WIPEOUT.launchGraceMs);
        Matter.Body.setVelocity(this.body, {
          x: Math.min(GARY.maxGroundSpeed, Math.max(trialCfg.minLaunchVx, vx + WIPEOUT.jumpPush)),
          y: -WIPEOUT.jumpLift,
        });
        this.jumpArmed = false;
        this.trialLaunch('jump');
      } else if (grounded) this.jumpArmed = this.x < jumpX;
      else if (this.jumpArmed && this.x >= jumpX + WIPEOUT.jumpDistance) {
        this.jumpArmed = false;
        this.trialLaunch('jump');
      }
    }
    this.onIce = grounded && !this.inWater && this.lastIceAt >= this.lastSolidAt && now - this.lastIceAt < 120;
    // Matter.js caches pair.friction on collisionStart and accumulates tangent impulses on inertia=Infinity
    // circles; keep contact friction at 0 while alive so applyDrive owns all traction, braking, and momentum.
    this.body.friction = this.state === 'dead' ? 0.5 : 0;

    // Drop through chasm bridge when jumping, and pass cleanly upward through one-way High-Road ledges.
    let mask = 0xffffffff & ~CAT.debris;
    if (now < this.phaseBridgeUntil) mask &= ~CAT.bridge;
    if (phaseOneWay) mask &= ~CAT.oneWay;
    this.body.collisionFilter.mask = mask;

    if (!this.inWater) this.drown = Math.max(0, this.drown - dt / 2000);
    if (!this.inQuicksand) this.quicksandSink = Math.max(0, this.quicksandSink - dt / 1800);
    if (!this.inSolarBeam) this.solarHeat = Math.max(0, this.solarHeat - dt / 1200);

    if (this.state === 'dead' || this.state === 'won') {
      this.drive = null;
      this.panicking = false;
      return;
    }

    if (
      this.state === 'obsess' ||
      this.state === 'dazed' ||
      this.state === 'pray' ||
      this.inWater ||
      this.inQuicksand ||
      (!this.onIce && now - this.lastIceAt > 220) ||
      (grounded && this.body.velocity.x < GARY.walkSpeed * 0.85)
    ) {
      this.surfingUntil = 0;
    }

    // Ski-tuck on genuine downhill runs: Gary ducks in and lets gravity build speed.
    const slope = this.clock.slopeAt?.(this.x) ?? 0;
    const tuckRad = (GARY.tuckSlopeDeg * Math.PI) / 180;
    this.tucking =
      grounded &&
      !this.inWater &&
      !this.inQuicksand &&
      this.state !== 'pray' &&
      this.state !== 'dazed' &&
      slope >= tuckRad &&
      this.body.velocity.x > GARY.walkSpeed * 1.15;

    // Stuck detection: he wanted to walk last tick but didn't go anywhere.
    const tryingToMove = (this.state === 'wander' || this.state === 'obsess') && !!this.drive;
    const moved = Math.abs(this.x - this.lastX);
    this.lastX = this.x;
    if (tryingToMove && grounded && moved < 0.3) this.stuckMs += dt;
    else this.stuckMs = 0;
    this.drive = null;

    if (this.dualRacer) {
      for (const h of hazards) {
        if (h.removed || this.passedHazardIds.has(h.id)) continue;
        const prevPassed = h.passed;
        h.passed = false;
        h.checkPassed(this);
        if (h.passed) this.passedHazardIds.add(h.id);
        h.passed = prevPassed;
      }
    } else {
      for (const h of hazards) if (!h.passed && !h.removed) h.checkPassed(this);
    }

    // Physically trapped inside a hazard (snowball, chomper vine, dust vortex, geyser plume, pendulum cling):
    // let the owning hazard manage motion until rescued or resolved.
    if (this.trap !== null) {
      this.drive = null;
      this.frustrationMs = 0;
      this.stuckMs = 0;
      this.engaging = true;
      if (this.clock.capabilities.zealEnabled) this.updateZeal(now, dt, moved, grounded);
      return;
    }

    // Blind bee-panic sprint: bolts uphill ignoring normal notice stops until the swarm is scattered.
    if (this.panicking && this.state !== 'dazed' && this.state !== 'pray') {
      this.target = null;
      this.frustrationMs = 0;
      if (this.state !== 'wander') this.setState('wander', now);
      this.walk(1, Math.max(BEEHIVE.panicSpeed, GARY.walkSpeed * this.zealSpeedFactor(now)));
      if (this.speech.until < now) this.say(this.line(LINES.beePanic), 650, 'babble');
    } else if (friendControl) {
      const { input, actor, stats } = friendControl;
      const wantDive = input.divePressed;
      const wantJump = input.jumpPressed;
      input.divePressed = false;
      input.jumpPressed = false;
      this.target = null;
      this.frustrationMs = 0;
      if (now < this.pausedUntil) {
        this.drive = 0;
      } else {
        if (this.state === 'notice' || this.state === 'obsess') this.setState('wander', now);

        const sunPullActive = now < this.sunPullUntil;
        const canActOnGround =
          this.state !== 'dazed' &&
          this.state !== 'pray' &&
          !this.inWater &&
          !this.inQuicksand;
        if (
          wantDive &&
          now >= this.diveCooldownUntil &&
          canActOnGround &&
          now - this.lastGroundAt <= FRIEND_MODE.diveCoyoteMs
        ) {
          const dir: -1 | 1 = sunPullActive ? 1 : input.moveX !== 0 ? input.moveX : this.facing >= 0 ? 1 : -1;
          this.facing = dir;
          this.diveDir = dir;
          this.diveUntil = now + FRIEND_MODE.diveDurationMs;
          this.diveCooldownUntil = now + FRIEND_MODE.diveCooldownMs;
          this.lastGroundAt = -1e9;
          Matter.Body.setVelocity(this.body, { x: dir * FRIEND_MODE.diveVx, y: -FRIEND_MODE.diveVy });
          this.ignoreImpactUntil = Math.max(this.ignoreImpactUntil, now + 180);
          stats.dives++;
          this.say(this.line(LINES.friendDive), 950, 'dive');
          this.clock.emit({ type: 'garyDive', x: this.x, y: this.y, dir, actor });
        } else if (
          wantJump &&
          now >= this.jumpCooldownUntil &&
          canActOnGround &&
          now - this.lastGroundAt <= FRIEND_MODE.coyoteMs
        ) {
          this.jumpCooldownUntil = now + FRIEND_MODE.jumpCooldownMs;
          this.lastGroundAt = -1e9;
          Matter.Body.setVelocity(this.body, { x: this.body.velocity.x, y: -FRIEND_MODE.jumpVel });
          stats.jumps++;
          this.clock.emit({ type: 'garyCue', kind: 'hop', x: this.x, y: this.y, actor });
        }

        if (now < this.diveUntil) {
          this.drive = null;
        } else if (this.state === 'dazed') {
          if (now - this.stateAt > GARY.dazedMs && (grounded || this.inWater)) {
            this.setState('wander', now);
          }
        } else if (this.state === 'pray') {
          this.drive = 0;
          if (now - this.stateAt > GARY.prayMs) this.setState('wander', now);
        } else {
          const hopFactor = now < this.hypedUntil ? SKILL.clutchHypedFactor : 1;
          if (sunPullActive) {
            const factor =
              input.moveX === 1
                ? Math.max(FRIEND_MODE.sunPullSpeedFactor, FRIEND_MODE.sprintFactor)
                : FRIEND_MODE.sunPullSpeedFactor;
            this.walk(1, GARY.walkSpeed * factor * hopFactor);
          } else if (input.moveX === 1) {
            this.walk(1, GARY.walkSpeed * FRIEND_MODE.sprintFactor * hopFactor);
          } else if (input.moveX === -1) {
            this.walk(-1, GARY.walkSpeed * FRIEND_MODE.reverseFactor * hopFactor);
          } else {
            this.walk(1, GARY.walkSpeed * FRIEND_MODE.walkBias * hopFactor);
          }
        }
      }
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
          (this.clock.capabilities.sprintNoticeFactor ? SPRINT.noticeFactor : 1);
        const t = this.target;
        if (!t || t.removed || !t.alluring(now)) {
          this.loseInterest(now, this.line((t && LINES.gone[t.kind]) || LINES.goneAny), forgetMs(t, 2000), 'aww');
          break;
        }
        const lp = t.lurePoint();
        // If Gary already zoomed cleanly past or soared high above the hazard during notice, drop it without stalling.
        if (
          (t.kind !== 'lureSign' && lp.x < this.x - 65 && !t.threatens?.(this)) ||
          (!grounded && this.predictRelevance(false, t) === 'glance')
        ) {
          this.target = null;
          this.setState('wander', now);
          break;
        }
        const nsteer = t.noticeSteering?.(this, now) ?? { mode: 'stop' as const };
        this.act = nsteer.act ?? 'none';
        const baseWalk = GARY.walkSpeed * this.zealSpeedFactor(now);
        const fastCarry = this.isSurfing(now) || this.body.velocity.x > GARY.walkSpeed * 2.1;
        if (!grounded) {
          // Airborne attention never overwrites velocity.
          this.drive = null;
          if (Math.abs(this.body.velocity.x) < 1.2) this.facing = Math.sign(lp.x - this.x) || 1;
        } else if (nsteer.mode === 'stop' && !fastCarry) {
          this.facing = Math.sign(lp.x - this.x) || 1;
          this.drive = 0;
        } else if (nsteer.mode === 'slow' && !fastCarry) {
          this.facing = 1;
          this.drive = baseWalk * (nsteer.speedFactor ?? 0.52);
        } else {
          this.facing = 1;
          const factor = 'speedFactor' in nsteer && nsteer.speedFactor !== undefined ? nsteer.speedFactor : 0.82;
          this.drive = baseWalk * factor;
        }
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
        if (dist > t.lureRadius * 1.7 || (t.kind !== 'lureSign' && this.x - lp.x > GARY.obsessBehindDropPx && !t.threatens?.(this))) {
          this.loseInterest(now, this.line(LINES.far), 3000, 'far');
          break;
        }
        const speed =
          GARY.obsessSpeed *
          (this.clock.modifiers.extraDumb ? CHALLENGE.chargeFactor : 1) *
          (this.clock.modifiers.turboGary ? CHALLENGE.turboWalkFactor : 1);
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

    if (this.clock.capabilities.zealEnabled) this.updateZeal(now, dt, moved, grounded);

    // Hop when walking into something. Clears small bumps, not god-sized walls.
    // In Friend Mode, P2 owns Jump except during an active anti-stall Sun Pull override.
    const allowAutoHop = !friendControl || now < this.sunPullUntil;
    if (allowAutoHop && this.stuckMs > GARY.stuckHopMs && now - this.lastHopAt > GARY.hopCooldownMs && grounded) {
      this.lastHopAt = now;
      Matter.Body.setVelocity(this.body, { x: this.facing * 1.5, y: -GARY.hopVelocity });
      this.clock.emit({ type: 'garyCue', kind: 'hop', x: this.x, y: this.y });
    }
  }

  private walk(dir: number, speed: number) {
    this.facing = dir;
    const windMult = dir > 0 && this.state === 'wander' && !this.onIce && !this.inWater && !this.inQuicksand
      ? this.windStrideFactor
      : 1;
    this.drive = dir * speed * windMult;
  }

  /** Active downward gravity acceleration (world units: gravity.y * gravity.scale), matching Matter.js. */
  private activeGravityY(): number {
    const g = this.clock.engine?.gravity ?? this.world.gravity;
    if (!g) return 0.001;
    const accel = g.y * g.scale;
    return Number.isFinite(accel) ? accel : 0.001;
  }

  /** Called right before each physics step: accelerates toward target speed while preserving downhill & launch momentum. */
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
    const slope = this.clock.slopeAt?.(this.x) ?? 0;
    const sinSlope = Math.sin(slope); // >0 = downhill right, <0 = uphill right
    const maxCap = GARY.maxGroundSpeed;

    if (this.onIce && !this.inWater && this.isSurfing(now)) {
      let vx = Math.max(0, this.body.velocity.x);
      if (sinSlope > 0.06) {
        // Steep downhill ice accelerates past base surf speed cleanly!
        vx = Math.min(maxCap, vx + sinSlope * GARY.downhillGain * 1.45);
      } else {
        const targetSurf = SKILL.surfMaxSpeed;
        if (vx < targetSurf) vx = vx + (targetSurf - vx) * 0.06;
        else vx = vx - (vx - targetSurf) * 0.012;
      }
      Matter.Body.setVelocity(this.body, { x: Math.min(maxCap, vx), y: this.body.velocity.y });
      return;
    }
    if (now < this.diveUntil) {
      if (this.grounded(now) && !this.inWater && !this.inQuicksand) {
        const vx = Math.max(-maxCap, Math.min(maxCap, this.body.velocity.x * 0.985));
        Matter.Body.setVelocity(this.body, { x: vx, y: this.body.velocity.y });
      }
      return;
    }
    if (this.drive === null) {
      if (this.onIce && !this.inWater) {
        let vx = this.body.velocity.x * (1 - ICE.friction);
        if (sinSlope > 0.06) vx = Math.min(maxCap, vx + sinSlope * GARY.downhillGain * 1.15);
        Matter.Body.setVelocity(this.body, { x: vx, y: this.body.velocity.y });
      } else if (!this.inWater && !this.inQuicksand) {
        const vx = this.body.velocity.x * 0.96;
        Matter.Body.setVelocity(this.body, { x: vx, y: this.body.velocity.y });
      }
      return;
    }
    const target = this.inQuicksand
      ? this.drive * QUICKSAND.wadeFactor
      : this.inWater
        ? this.drive * POND.swimFactor
        : this.drive;

    if (this.inWater || this.inQuicksand) {
      Matter.Body.setVelocity(this.body, { x: target, y: this.body.velocity.y });
      return;
    }

    if (now < this.gustYieldUntil) {
      const vx = this.body.velocity.x * (this.trialPhysics && target > 0 ? 1 - 0.05 * WIPEOUT.flatDrag : 0.95);
      Matter.Body.setVelocity(this.body, { x: Math.max(-maxCap, Math.min(maxCap, vx)), y: this.body.velocity.y });
      return;
    }

    let vx = this.body.velocity.x;
    if (this.onIce) {
      if (target > 0 && vx > target) {
        // Carrying fast glide/downhill momentum on ice: let downhill gravity add speed, gently bleed excess on uphill.
        if (sinSlope > 0.05) vx = Math.min(maxCap, vx + sinSlope * GARY.downhillGain * 1.35);
        else vx = Math.max(target, vx * (1 - ICE.friction - Math.max(0, -sinSlope) * 0.015));
      } else {
        vx = vx + (target - vx) * ICE.traction;
        if (sinSlope > 0.08 && target >= 0) vx = Math.min(maxCap, vx + sinSlope * GARY.downhillGain * 1.15);
      }
      Matter.Body.setVelocity(this.body, { x: Math.max(-maxCap, Math.min(maxCap, vx)), y: this.body.velocity.y });
      return;
    }

    // Normal ground: accelerate briskly up to target speed (overcoming uphill slope),
    // preserve excess forward momentum, and let downhill slopes build speed.
    if (target === 0) {
      if (Math.abs(vx) < 1.1) {
        vx = 0;
        // Cancel slope gravity while boots are deliberately planted (keeps body.friction = 0).
        const gravityY = this.activeGravityY();
        if (gravityY > 0) {
          const clampedTan = Math.max(-1.2, Math.min(1.2, Math.tan(slope)));
          Matter.Body.applyForce(this.body, this.body.position, {
            x: -this.body.mass * gravityY * clampedTan,
            y: 0,
          });
        }
      } else {
        vx *= 0.62;
      }
    } else if (target > 0) {
      if (vx < target) {
        if (vx < 0) {
          // Recover smoothly from backward knockback instead of snapping instantaneously.
          vx = Math.min(target, vx + GARY.groundAccel * 2.2);
        } else {
          // Firm boot traction accelerates promptly to walking speed and overcomes uphill contact friction.
          vx = Math.min(target, vx + Math.max(GARY.groundAccel * 3.5, target - vx));
        }
      } else {
        // Excess forward momentum!
        if (sinSlope > 0.08) {
          const downhillCap = Math.max(vx, GARY.downhillMaxSpeed);
          vx = Math.min(Math.min(maxCap, downhillCap), vx + sinSlope * GARY.downhillGain);
        } else {
          // Keep big launches gliding smoothly, but settle low-speed excess briskly so normal walking feels crisp.
          const baseDrag = vx - target <= 1.2 ? Math.max(GARY.excessDrag, 0.06) : GARY.excessDrag;
          const drag = baseDrag * (this.trialPhysics ? WIPEOUT.flatDrag : 1)
            + Math.max(0, -sinSlope) * GARY.uphillDrag * (this.trialPhysics ? WIPEOUT.climbDrag : 1);
          vx = target + (vx - target) * (1 - drag);
          if (vx - target < 0.06) vx = target;
        }
      }
      // Natural downhill acceleration even from walk speed when slope is steep.
      if (sinSlope > 0.12 && vx < GARY.downhillMaxSpeed) {
        vx = Math.min(GARY.downhillMaxSpeed, vx + sinSlope * GARY.downhillGain);
      }
    } else {
      // Walking left toward a lure behind him.
      if (vx > target) {
        if (vx > 0) {
          vx = Math.max(target, vx - GARY.groundAccel * 2.2);
        } else {
          vx = Math.max(target, vx - Math.max(GARY.groundAccel * 3.5, vx - target));
        }
      } else {
        vx = target + (vx - target) * (1 - GARY.excessDrag);
      }
    }
    Matter.Body.setVelocity(this.body, { x: Math.max(-maxCap, Math.min(maxCap, vx)), y: this.body.velocity.y });
  }

  /**
   * Predict whether a candidate hazard is genuinely relevant along Gary's current trajectory
   * or if he is soaring / riding high cleanly overhead (worthy of a passing wave without braking).
   */
  private predictRelevance(grounded: boolean, h: Hazard): 'engage' | 'glance' {
    const lp = h.lurePoint();
    // Overhead storms always remain engaging regardless of elevation.
    if (h.kind === 'storm') {
      return 'engage';
    }
    const clearY = GARY.airGlanceClearY;
    const isProjectile = h.kind === 'boulder' || h.kind === 'snowball' || h.kind === 'lavaBomb';
    // Grounded high road (e.g. lookout/trestle/aqueduct) far above a low-route hazard or rolling rock below.
    if (grounded && this.body.velocity.x >= -0.25) {
      const clearance = isProjectile ? clearY * 1.25 : clearY * 1.15;
      if (this.y < lp.y - clearance) {
        return 'glance';
      }
    }
    if (isProjectile) {
      return 'engage';
    }
    if (!grounded && this.body.velocity.x > 1.8 && this.y < lp.y - clearY * 0.75) {
      // Simulate clean ballistic path for up to ~1.05s to see where Gary actually lands.
      const gravityY = Math.max(0, this.activeGravityY());
      const gPerTick = gravityY * TICK_MS * TICK_MS;
      let px = this.x;
      let py = this.y;
      let vx = this.body.velocity.x;
      let vy = this.body.velocity.y;
      let clearedOverhead = false;
      for (let step = 0; step < 16; step++) {
        const dtTicks = 4;
        px += vx * dtTicks;
        py += vy * dtTicks + 0.5 * gPerTick * dtTicks * dtTicks;
        vy += gPerTick * dtTicks;
        if (px >= lp.x - 12 && py < lp.y - clearY * 0.65) clearedOverhead = true;
        if (this.clock.heightAt) {
          const gy = this.clock.heightAt(px) - GARY.radius;
          if (py >= gy) {
            py = gy;
            break;
          }
        }
      }
      const landDist = Math.hypot(px - lp.x, py - lp.y);
      if (Number.isFinite(landDist) && clearedOverhead && px > lp.x + 60 && landDist > Math.max(120, h.lureRadius * 0.45)) {
        return 'glance';
      }
    }
    return 'engage';
  }

  private lookForTrouble(now: number, hazards: Hazard[]): Hazard | null {
    if (this.clock.debug.ignoreLures) return null;
    const grounded = this.grounded(now);
    let best: Hazard | null = null;
    let bestD = Infinity;
    for (const h of hazards) {
      const isPassed = this.dualRacer ? this.passedHazardIds.has(h.id) : h.passed;
      const ignoredUntil = this.dualRacer
        ? Math.max(h.ignoredUntil, this.ignoredHazardUntil.get(h.id) ?? 0)
        : h.ignoredUntil;
      if (isPassed || h.removed || now < ignoredUntil || !h.alluring(now)) continue;
      const p = h.lurePoint();
      if (p.x < this.x - 40 && h.kind !== 'lureSign') continue; // he only looks forward (except Auditor lure signs)
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      const radius = h.lureRadius * (this.clock.modifiers.extraDumb ? CHALLENGE.lureFactor : 1);
      if (d < radius) {
        if (this.predictRelevance(grounded, h) === 'glance') {
          if (!this.glancedIds.has(h.id) && p.x > this.x - 20 && p.x < this.x + 240) {
            this.glancedIds.add(h.id);
            if (now >= this.speech.until) {
              this.say(this.line(LINES.passBy), 950, 'babble');
            }
          }
          continue;
        }
        if (d < bestD) {
          best = h;
          bestD = d;
        }
      }
    }
    return best;
  }

  /** Record that this Gary should ignore `h` until `until` (per-Gary in Double Booking, shared on the hazard otherwise). */
  ignoreHazard(h: Hazard, until: number): void {
    if (this.dualRacer) {
      this.ignoredHazardUntil.set(h.id, Math.max(this.ignoredHazardUntil.get(h.id) ?? 0, until));
    } else {
      h.ignoredUntil = Math.max(h.ignoredUntil, until);
    }
  }

  loseInterest(now: number, line: string, ignoreMs: number, cue: SpeechCue = 'aww') {
    if (this.target) {
      if (this.dualRacer) this.ignoredHazardUntil.set(this.target.id, now + ignoreMs);
      else this.target.ignoredUntil = now + ignoreMs;
    }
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
      if (this.dualRacer) this.ignoredHazardUntil.set(this.target.id, now + GARY.scrambleIgnoreMs);
      else this.target.ignoredUntil = now + GARY.scrambleIgnoreMs;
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
    this.ecoLaunchUntil = 0;
    this.goatButtUntil = 0;
    this.staticShockUntil = 0;
    this.windStrideFactor = 1;
    this.diveUntil = 0;
    this.diveCooldownUntil = 0;
    this.jumpCooldownUntil = 0;
    this.sunPullUntil = 0;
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
    this.tucking = false;
    this.act = 'none';
    this.trap = null;
    this.glancedIds.clear();
    this.setState('dead', now);
    this.speech = { text: '', until: 0 };
    this.speechCue = 'babble';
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
    this.inZeroG = false;
    this.lastForwardGustAt = -1e9;
    this.target = null;
    this.drive = null;
    this.diving = false;
    this.inWater = false;
    this.onIce = false;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.gustYieldUntil = 0;
    this.featherReadyUntil = 0;
    this.ignoreImpactUntil = now + 400;
    this.lastGroundAt = -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.respawnGraceUntil = 0;
    this.pausedUntil = 0;
    this.lastGodTouchAt = -1e9;
    this.lastGodTouchKind = '';
    this.lastGodTouchActor = 1;
    this.prevVel = { x: 0, y: 0 };
    this.engaging = false;
    this.panicking = false;
    this.tucking = false;
    this.act = 'none';
    this.trap = null;
    this.jumpArmed = false;
    this.lastLaunchAt = -1e9;
    this.glancedIds.clear();
    this.lastIncomingAlertAt = -1e9;
    this.speechCue = 'babble';
    this.hypedUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
    this.ecoLaunchUntil = 0;
    this.goatButtUntil = 0;
    this.staticShockUntil = 0;
    this.windStrideFactor = 1;
    this.diveUntil = 0;
    this.diveCooldownUntil = 0;
    this.jumpCooldownUntil = 0;
    this.sunPullUntil = 0;
    this.setState('wander', now);
  }

  /** Re-anchor transient time-based windows after a debug clock jump. */
  resyncClock(now: number, prevNow?: number) {
    const wasGrounded = prevNow !== undefined ? this.grounded(prevNow) : this.grounded(now);
    this.stateAt = now;
    this.lastGroundAt = wasGrounded ? now : -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.lastHopAt = -1e9;
    this.jumpArmed = false;
    this.lastLaunchAt = -1e9;
    this.reactedAt = -1e9;
    this.nextChatAt = now + 2500;
    this.nextZealBarkAt = -1e9;
    this.lastIncomingAlertAt = -1e9;
    this.ignoredHazardUntil.clear();
    this.ignoreImpactUntil = 0;
    this.respawnGraceUntil = 0;
    this.pausedUntil = 0;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.gustYieldUntil = 0;
    this.featherReadyUntil = 0;
    this.miracleSurgeUntil = 0;
    this.hypedUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
    this.ecoLaunchUntil = 0;
    this.goatButtUntil = 0;
    this.staticShockUntil = 0;
    this.windStrideFactor = 1;
    this.diveUntil = 0;
    this.diveCooldownUntil = 0;
    this.jumpCooldownUntil = 0;
    this.sunPullUntil = 0;
    this.lastForwardGustAt = -1e9;
    this.lastGodTouchAt = -1e9;
    if (this.speech.until > now) this.speech = { text: '', until: 0 };
  }

  respawn(x: number, y: number, now: number, withGrace = true) {
    this.jumpArmed = false;
    this.lastLaunchAt = -1e9;
    Matter.Body.setPosition(this.body, { x, y });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.body, 0);
    this.previousX = x;
    this.previousY = y;
    this.lastX = x;
    this.stallAnchorX = x;
    this.sprintStallMs = 0;
    this.stuckMs = 0;
    this.prevVel = { x: 0, y: 0 };
    this.drive = null;
    this.lastGroundAt = -1e9;
    this.lastIceAt = -1e9;
    this.lastSolidAt = -1e9;
    this.inWater = false;
    this.onIce = false;
    this.engaging = false;
    this.panicking = false;
    this.drown = 0;
    this.inQuicksand = false;
    this.quicksandSink = 0;
    this.inSolarBeam = false;
    this.solarHeat = 0;
    this.inZeroG = false;
    this.lastForwardGustAt = -1e9;
    this.phaseBridgeUntil = 0;
    this.waterGraceUntil = 0;
    this.gustYieldUntil = 0;
    this.featherReadyUntil = 0;
    this.hypedUntil = 0;
    this.surfingUntil = 0;
    this.surfBrakeGraceUntil = 0;
    this.lastNimbusBounceAt = -1e9;
    this.lastTetherAt = -1e9;
    this.ecoLaunchUntil = 0;
    this.goatButtUntil = 0;
    this.staticShockUntil = 0;
    this.windStrideFactor = 1;
    this.diveUntil = 0;
    this.diveCooldownUntil = 0;
    this.jumpCooldownUntil = 0;
    this.sunPullUntil = 0;
    this.target = null;
    this.diving = false;
    this.tucking = false;
    this.act = 'none';
    this.trap = null;
    this.glancedIds.clear();
    this.lastIncomingAlertAt = -1e9;
    this.speechCue = 'babble';
    this.frustrationMs = 0;
    this.facing = 1;
    this.miracleSurgeUntil = 0;
    this.resetZeal();
    this.ignoreImpactUntil = withGrace ? now + GARY.respawnGraceMs : 0;
    this.respawnGraceUntil = withGrace ? now + GARY.respawnGraceMs : 0;
    this.pausedUntil = this.clock.capabilities.instantRespawn ? 0 : now + GARY.respawnPauseMs;
    this.lastGodTouchAt = -1e9;
    this.lastGodTouchKind = '';
    this.lastGodTouchActor = 1;
    this.setState('wander', now);
    this.say(this.line(this.respawnPool()), 1400, this.injuries.length ? 'respawn' : 'babble');
  }

  /** Clear post-respawn movement pause (used on initial Friend Mode start placement). */
  clearRespawnPause() {
    this.pausedUntil = 0;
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

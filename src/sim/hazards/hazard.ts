import type Matter from 'matter-js';
import type { GameMode, LevelDef, Pt } from '../level';
import type { ModeCapabilities } from '../game-mode';
import type { AvalancheBehavior, PuntTargetSpan } from '../mountains';
import type { DeathKind, Gary } from '../gary';
import type { Terrain } from '../terrain';
import type { GodPowers, PowerKind } from '../powers';
import type { PlayerSlot } from '../coop';
import type { Pose, Ragdoll, RagdollSpawn } from '../ragdoll';
import type { Modifiers, SimEvent } from '../sim';

/** What hazards need from the simulation. */
export interface Ctx {
  readonly mode: GameMode;
  readonly capabilities: Readonly<ModeCapabilities>;
  readonly modifiers: Readonly<Modifiers>;
  readonly hazards: readonly Hazard[];
  readonly now: number;
  readonly won?: boolean;
  readonly world: Matter.World;
  readonly level: LevelDef;
  /** Resolved avalanche flow behavior from active mountain directors (defaults to classic 'burial'). */
  readonly avalancheBehavior?: AvalancheBehavior;
  /** Drop/void spans exposed by active mountain directors for eviction-aiming hazards (e.g. HallMonitor). */
  puntTargetSpans?(): readonly PuntTargetSpan[];
  gary: Gary;
  /** All Garys in the simulation (`[gary]` normally; `[gary, gary2]` in Double Booking). */
  readonly garys: readonly Gary[];
  terrain: Terrain;
  readonly powers: GodPowers;
  killGary(cause: string, kind: DeathKind, target?: Gary): void;
  addHazard(h: Hazard): void;
  /** The hazard a physics body belongs to, if any. */
  hazardFor(body: Matter.Body): Hazard | undefined;
  /** Tell the renderer, HUD and audio that something happened. */
  emit(event: SimEvent): void;
  /** Do this once the current physics step is over (removing bodies in the middle of one confuses Matter). */
  afterStep(fn: () => void): void;
  message(text: string): void;
  /** Add Sunset Sprint Zeal (no-op in Casual). */
  boostZeal(amount: number): void;
  /** Record a player's power touching a Gary (for Co-Op blame and Double Booking sabotage attribution). */
  notePowerContact?(actor: PlayerSlot | undefined, now: number, target?: Gary, kind?: PowerKind): void;
  /** The sim's random numbers in [0, 1). Seedable, so tests are repeatable. Never use Math.random in the sim. */
  random(): number;
  /** Optional Mt. Mirage director hook exposing live optical occluders to SolarPrism. */
  readonly mirage?: {
    solarOccluders(): readonly import('../mirage').MirageSolarOccluder[];
  };
}

export type HazardKind =
  | 'pond'
  | 'bear'
  | 'goat'
  | 'beehive'
  | 'chasm'
  | 'boulder'
  | 'snowball'
  | 'snowballPatch'
  | 'avalanche'
  | 'cornice'
  | 'fallingTree'
  | 'geyser'
  | 'storm'
  | 'chomper'
  | 'lava'
  | 'blowhole'
  | 'lavaBomb'
  | 'crumbleBridge'
  | 'movingPlatform'
  | 'rotatingSlab'
  | 'sunPendulum'
  | 'solarPrism'
  | 'updraft'
  | 'mushroom'
  | 'dustDevil'
  | 'quicksand'
  | 'rubberStamp'
  | 'soulTube'
  | 'hallMonitor'
  | 'starlightDome'
  | 'sunFlare'
  | 'lureSign';

/** Hazards that can actively lure Gary into an obsession (excludes passive traversal props). */
export type LuringHazardKind = Exclude<HazardKind, 'crumbleBridge' | 'cornice' | 'blowhole' | 'movingPlatform' | 'rotatingSlab' | 'updraft' | 'mushroom'>;

/** Distinct notice-beat physical style while Gary is reacting with "?" / "!". */
export type NoticeStyle = 'default' | 'skyward' | 'crouch' | 'tiptoe';

/** Bespoke slapstick act Gary is performing during a notice or obsession (drives GaryAnimation poses). */
export type GaryAct =
  | 'none'
  | 'warmHands'
  | 'sunbathe'
  | 'tugTreasure'
  | 'toeDip'
  | 'outfieldTrack'
  | 'swingGrab'
  | 'nibbleReach'
  | 'snowmanBuild'
  | 'carnivalSpin'
  | 'bearArms'
  | 'goatCharge'
  | 'skiTuck'
  | 'snowballBalance'
  | 'chomperVine'
  | 'treeBridge'
  | 'zeroGFloat'
  | 'stampGawk'
  | 'monitorWave'
  | 'tubeCling';

/** Steering directive while Gary is in his "?" -> "!" notice beat (separates attention from braking). */
export type NoticeSteering =
  | { mode: 'keepMoving'; speedFactor?: number; act?: GaryAct }
  | { mode: 'slow'; speedFactor?: number; act?: GaryAct }
  | { mode: 'stop'; act?: GaryAct };

/** Non-instant physical trap states giving the player a 1-2 s rescue window with god powers. */
export type GaryTrapKind =
  | 'snowballCore'
  | 'snowballRide'
  | 'geyserPlume'
  | 'chomperTug'
  | 'vortexOrbit'
  | 'pendulumCling'
  | 'tubeSuction';

export type TrapReleaseReason = 'gust' | 'boulder' | 'earth' | 'nimbus' | 'tether' | 'chrono' | 'respawn';

export interface GaryTrap {
  readonly kind: GaryTrapKind;
  readonly hazardId: number;
  readonly startedAt: number;
  /** Progress 0..1 toward lethal or ejection climax (drives animation, HUD & Clutch Save). */
  progress: number;
}

/** Optional steering override returned by `Hazard.obsessSteering` so hazards can script bespoke Gary movement. */
export type ObsessSteering =
  | { mode: 'default'; act?: GaryAct }
  | { mode: 'stop'; facing?: 1 | -1; act?: GaryAct }
  | { mode: 'walkTo'; x: number; speed?: number; facing?: 1 | -1; act?: GaryAct }
  | { mode: 'managed'; act?: GaryAct };

/** Active thin deck span returned by `Hazard.getThinDeck` for swept anti-tunneling catches. */
export interface ThinDeckSpan {
  readonly x1: number;
  readonly x2: number;
  readonly topY: number;
  readonly ice?: boolean;
}

/** Projectile metadata exposed by hazards participating in Wrecking Ball / Chrono / Time Bomb loops. */
export interface SynergyProjectile {
  readonly body: Matter.Body;
  readonly radius: number;
  readonly chronoFreezable: boolean;
  readonly wreckingEligible: boolean;
  readonly setupActor?: PlayerSlot;
  onChronoReversed?(vx: number): void;
}

/** Smash/stun target descriptor returned by hazards hit by Wrecking Ball or Time Bomb projectiles. */
export interface ProjectileSmashTarget {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  onHit(now: number, fromX: number, reason: 'wreckingBall' | 'timeBomb'): void;
}

/**
 * Anything Gary can become obsessed with. Hazards are only half the danger:
 * the other half is Gary actively seeking them out.
 *
 * Pure simulation. Renderers look at `kind` and the public fields to draw them (see src/render/hazards/).
 * Everything a hazard does lives in its own file: the optional hooks below are how the Sim asks it about
 * collisions, gusts and so on, so the Sim never needs to know which hazards exist.
 */
export interface Hazard {
  readonly kind: HazardKind;
  /** Stable id, so the renderer can match views to hazards. */
  readonly id: number;
  /** Optional creator item id so linked custom triggerPads can dispatch without type checks. */
  readonly triggerId?: string;
  /** Activate this hazard from a linked triggerPad (immediate or delayed). */
  onTrigger?(now: number): void;
  readonly lureText: string;
  readonly lureRadius: number;
  /** Optional notice-beat posture style (defaults to standard double-take & crouch). */
  readonly noticeStyle?: NoticeStyle;
  ignoredUntil: number;
  passed: boolean;
  removed: boolean;
  lurePoint(): Pt;
  alluring(now: number): boolean;
  checkPassed(g: Gary): void;
  /**
   * Optional movement behavior while Gary is noticing this hazard ("?" -> "!").
   * Defaults to moving smoothly (`keepMoving`) so alerts coexist with running, surfing, or flight.
   */
  noticeSteering?(g: Gary, now: number): NoticeSteering;
  /**
   * Optional custom steering for Gary while obsessed with this hazard.
   * When omitted, Gary walks straight toward `lurePoint().x` at `GARY.obsessSpeed`.
   */
  obsessSteering?(g: Gary, now: number): ObsessSteering;
  /**
   * Called every tick Gary is obsessed with this hazard. The hazard can steer
   * him. Returns true while Gary is actually "engaging" (in mortal danger).
   */
  obsess(g: Gary, now: number): boolean;
  /**
   * Called when a god power (or respawn) attempts to bust Gary free from an active trap owned by this hazard.
   * Return `false` if the trap resists (e.g., too weak a gust); any other return confirms release.
   */
  releaseTrap?(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void;
  update(now: number): void;
  /** Optional: is this about to kill Gary even though he isn't going for it? (Counts as danger for shrines.) */
  threatens?(g: Gary): boolean;
  /** Optional: is this hazard in its last split second of lethality (for Clutch Save bonuses)? */
  clutch?(g: Gary): boolean;
  /** Called right before each physics step (for things that drive themselves). */
  applyDrive?(): void;
  /** Called when Gary respawns. */
  reset(): void;

  /** Whether a physics body is part of this hazard. */
  owns?(body: Matter.Body): boolean;
  /** One of its bodies is touching Gary (`started`: they just met, rather than still touching). */
  touchGary?(body: Matter.Body, started: boolean): void;
  /**
   * One of its bodies (`own`) just hit something else that isn't Gary. Return true if that's the end of this
   * collision (the other side's hazard, if any, isn't asked about it).
   */
  contact?(own: Matter.Body, other: Matter.Body): boolean;
  /** A sky rock hit the ground or another rock nearby. */
  shockwave?(point: Pt, radius: number): void;
  /** Something heavy hit it at `speed` (px/step), coming from `fromX`. */
  struck?(now: number, fromX: number, speed: number): void;
  /** One of its bodies is caught in one of your gusts: `strength` after falloff, blowing along (dx, dy). */
  gusted?(now: number, strength: number, dx: number, dy: number): void;
  /**
   * You made a gust starting at (x, y), blowing along (dx, dy) at full `strength`. For hazards without a body to
   * catch it (a cloud): the hazard decides whether it was close enough to feel it.
   */
  gustAt?(
    now: number,
    x: number,
    y: number,
    dx: number,
    dy: number,
    strength: number,
    opts?: { auditor?: boolean },
  ): void;
  /** How much harder than usual your gusts push its bodies (1 if left out). */
  readonly gustPush?: number;
  /** Whether it takes up the ground at x (Gary never builds a shrine there). */
  coversGround?(x: number): boolean;
  /** Optional one-way deck phasing check for hazards owning `CAT.oneWay` surfaces (e.g. Cornice, resting FallingTree). */
  shouldPhaseOneWay?(g: Gary): boolean;
  /** Optional active thin deck span at world `x` for swept anti-tunneling catches. */
  getThinDeck?(x: number): ThinDeckSpan | null;
  /** Optional dynamic physics body subject to ambient wind bias and buoyancy fields (e.g. RollingBoulder). */
  getAmbientForceBody?(): Matter.Body | null;
  /** Optional spatial physics field applied to dynamic bodies before Matter steps (e.g. StarlightDome buoyancy). */
  applyFieldForce?(body: Matter.Body, gravityY: number, engineGravityScale: number, isGary: boolean): void;
  /** Optional periodic ridge crosswind reaction inside an active wind zone. */
  onCrosswind?(zone: { readonly x1: number; readonly x2: number }, dir: -1 | 1, strength: number): void;
  /** Optional projectile descriptor for shared Chrono freeze, Wrecking Ball, and Time Bomb loops. */
  getSynergyProjectile?(): SynergyProjectile | null;
  /** Optional smash/stun target descriptor for Wrecking Ball and Time Bomb projectile collisions. */
  getProjectileSmashTarget?(now: number, reason: 'wreckingBall' | 'timeBomb'): ProjectileSmashTarget | null;
}

/** Something that keeps making hazards while Gary is nearby (the rumbling top of a boulder slope). */
export interface Spawner {
  /** Optional creator item id so linked custom triggerPads can dispatch without type checks. */
  readonly triggerId?: string;
  /** Activate this spawner from a linked triggerPad (immediate or delayed). */
  onTrigger?(now: number): void;
  update(now: number): void;
  reset(): void;
}

/** What Gary loses when he dies (it stays on the mountain as a souvenir). */
export type LostItem = 'beanie' | 'boot';

/** How Gary died, for a hazard to decide how his ragdoll flies (by changing `spawn` and `pose`). */
export interface Death {
  g: Gary;
  /** +1 or -1: which way he was facing. */
  facing: number;
  /** Where the thing he was going for was, if anything. */
  killerAt: Pt | null;
  level: LevelDef;
  spawn: RagdollSpawn;
  pose: Partial<Pose>;
}

/** Sets up his ragdoll for one way of dying. `settle` runs once the ragdoll exists (to pin it to the spikes, say). */
export type RagdollLaunch = (d: Death) => { lost: LostItem | null; settle?: (rd: Ragdoll) => void };

/** Everything about one kind of hazard that isn't per hazard: where they come from and how they kill. */
export interface HazardType {
  /** This kind's hazards from the level layout, in the order the level lists them. */
  fromLevel?(ctx: Ctx, level: LevelDef): Hazard[];
  /** Spawners from the level layout (made after every kind's hazards). */
  spawnersFromLevel?(ctx: Ctx, level: LevelDef): Spawner[];
  /** The ragdoll for each way this kind of hazard kills him. Deaths no hazard claims are falls (see Sim). */
  deaths?: Partial<Record<DeathKind, RagdollLaunch>>;
}

let nextId = 1;

/** A fresh id for a new hazard: one counter for every kind, so ids never clash. */
export function nextHazardId() {
  return nextId++;
}

import type Matter from 'matter-js';
import type { GameMode, LevelDef, Pt } from '../level';
import type { DeathKind, Gary } from '../gary';
import type { Terrain } from '../terrain';
import type { GodPowers } from '../powers';
import type { Pose, Ragdoll, RagdollSpawn } from '../ragdoll';
import type { Modifiers, SimEvent } from '../sim';

/** What hazards need from the simulation. */
export interface Ctx {
  readonly mode: GameMode;
  readonly modifiers: Readonly<Modifiers>;
  readonly hazards: readonly Hazard[];
  readonly now: number;
  readonly world: Matter.World;
  gary: Gary;
  terrain: Terrain;
  readonly powers: GodPowers;
  killGary(cause: string, kind: DeathKind): void;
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
  /** The sim's random numbers in [0, 1). Seedable, so tests are repeatable. Never use Math.random in the sim. */
  random(): number;
}

export type HazardKind =
  | 'pond'
  | 'bear'
  | 'goat'
  | 'beehive'
  | 'chasm'
  | 'boulder'
  | 'snowball'
  | 'geyser'
  | 'storm'
  | 'chomper'
  | 'lava'
  | 'lavaBomb'
  | 'crumbleBridge';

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
  readonly lureText: string;
  readonly lureRadius: number;
  ignoredUntil: number;
  passed: boolean;
  removed: boolean;
  lurePoint(): Pt;
  alluring(now: number): boolean;
  checkPassed(g: Gary): void;
  /**
   * Called every tick Gary is obsessed with this hazard. The hazard can steer
   * him. Returns true while Gary is actually "engaging" (in mortal danger).
   */
  obsess(g: Gary, now: number): boolean;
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
  gustAt?(now: number, x: number, y: number, dx: number, dy: number, strength: number): void;
  /** How much harder than usual your gusts push its bodies (1 if left out). */
  readonly gustPush?: number;
  /** Whether it takes up the ground at x (Gary never builds a shrine there). */
  coversGround?(x: number): boolean;
}

/** Something that keeps making hazards while Gary is nearby (the rumbling top of a boulder slope). */
export interface Spawner {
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

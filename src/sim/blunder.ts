import Matter from 'matter-js';
import { BLUNDER as B, CAT, GARY, POWERS, SYNERGY, TICK_MS } from './config';
import { Bear, Beehive, FallingTree, Goat, RollingBoulder, StormCloud } from './hazards';
import { blunder } from './levels/mt-blunder';
import { CAUSES } from './lines';
import type { Gary } from './gary';
import type { Sim, SimEvent } from './sim';

export type BlunderDebrisKind =
  | 'wood'
  | 'honey'
  | 'apple'
  | 'straw'
  | 'leaf'
  | 'rock'
  | 'spark'
  | 'water'
  | 'shingle';

export interface BlunderDebris {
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
  kind: BlunderDebrisKind;
}

export type BlunderRide = 'barrel' | 'flume';

export interface BlunderRiderState {
  ride: BlunderRide | null;
  barrelX: number;
  barrelY: number;
  previousBarrelX: number;
  previousBarrelY: number;
  barrelAngle: number;
  previousBarrelAngle: number;
  barrelBrokenAt: number;
  barrelDetachedAt: number;
  barrelFreeVx: number;
  barrelFreeVy: number;
  barrelBrakingUntil: number;
  flumeLogX: number;
  flumeLogY: number;
  previousFlumeLogX: number;
  previousFlumeLogY: number;
  flumeLogAngle: number;
  previousFlumeLogAngle: number;
  flumeLogVx: number;
  flumeLogVy: number;
  flumeLogFree: boolean;
  flumeLogFloating: boolean;
  flumeSplashedAt: number;
  flumeHopUntil: number;
  flumeDismounted: boolean;
}

function makeBlunderRider(): BlunderRiderState {
  return {
    ride: null,
    barrelX: blunder.barrel.startX,
    barrelY: 0,
    previousBarrelX: blunder.barrel.startX,
    previousBarrelY: 0,
    barrelAngle: 0,
    previousBarrelAngle: 0,
    barrelBrokenAt: -Infinity,
    barrelDetachedAt: -Infinity,
    barrelFreeVx: 0,
    barrelFreeVy: 0,
    barrelBrakingUntil: 0,
    flumeLogX: blunder.flume.startX,
    flumeLogY: 0,
    previousFlumeLogX: blunder.flume.startX,
    previousFlumeLogY: 0,
    flumeLogAngle: 0.24,
    previousFlumeLogAngle: 0.24,
    flumeLogVx: 0,
    flumeLogVy: 0,
    flumeLogFree: false,
    flumeLogFloating: false,
    flumeSplashedAt: -Infinity,
    flumeHopUntil: 0,
    flumeDismounted: false,
  };
}

export interface BridgePlank {
  readonly index: number;
  readonly homeX: number;
  readonly width: number;
  readonly baseY: number;
  readonly body: Matter.Body;
  x: number;
  y: number;
  rotted: boolean;
  cracks: number;
  broken: boolean;
  brokenAt: number;
  suspenderSnappedAt: number;
  scheduledBreakAt: number;
  sag: number;
  tilt: number;
  splintered: boolean;
}

export interface StampedeLog {
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  angle: number;
  previousAngle: number;
  active: boolean;
}

export type LookoutState = 'standing' | 'groaning' | 'falling' | 'bridged' | 'collapsedLeft';
export type SupercellState = 'idle' | 'stalking' | 'locking' | 'striking' | 'stunned' | 'dissipated';

const { Body } = Matter;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Compute the catenary deck Y along the Rope Suspension Bridge at world x. */
export function bridgeDeckY(x: number): number {
  const { x1, x2, leftY, rightY } = blunder.bridge;
  const t = clamp((x - x1) / Math.max(1, x2 - x1), 0, 1);
  const linear = leftY + (rightY - leftY) * t;
  return linear + Math.sin(t * Math.PI) * B.bridgeSag;
}

/** Compute the Cedar Log Flume trough Y at world x. */
export function flumeTroughY(x: number): number {
  const { startX, endX, startY, endY } = blunder.flume;
  const t = clamp((x - startX) / Math.max(1, endX - startX), 0, 1);
  return startY + (endY - startY) * t;
}

/**
 * Mountain-local set-piece director for Mt. Blunder (CASE #002 · PROBATION EXTENDED).
 *
 * Uses Gary's normal Matter.js body throughout so every power (including post-unlock
 * Nimbus, Tether, and Chrono) keeps its natural targets across all 5 acts.
 */
export class BlunderRun {
  generation = 0;
  private readonly riders: Record<1 | 2, BlunderRiderState> = {
    1: makeBlunderRider(),
    2: makeBlunderRider(),
  };
  /** Per-racer ride state for Double Booking (slot 1 backs all legacy top-level accessors). */
  riderFor(slot: 1 | 2): BlunderRiderState {
    return this.riders[slot];
  }
  get ride(): BlunderRide | null { return this.riders[1].ride; }
  set ride(v: BlunderRide | null) { this.riders[1].ride = v; }
  readonly debris: BlunderDebris[] = [];

  // Act 1A: Destructible Ranger Apiary yard
  apiaryFenceBrokenAt = -Infinity;
  honeyShedBrokenAt = -Infinity;

  // Act 1B: Runaway Honey Barrel ride (slot 1 accessors keep solo & legacy views identical)
  get barrelX(): number { return this.riders[1].barrelX; }
  set barrelX(v: number) { this.riders[1].barrelX = v; }
  get barrelY(): number { return this.riders[1].barrelY; }
  set barrelY(v: number) { this.riders[1].barrelY = v; }
  get previousBarrelX(): number { return this.riders[1].previousBarrelX; }
  set previousBarrelX(v: number) { this.riders[1].previousBarrelX = v; }
  get previousBarrelY(): number { return this.riders[1].previousBarrelY; }
  set previousBarrelY(v: number) { this.riders[1].previousBarrelY = v; }
  get barrelAngle(): number { return this.riders[1].barrelAngle; }
  set barrelAngle(v: number) { this.riders[1].barrelAngle = v; }
  get previousBarrelAngle(): number { return this.riders[1].previousBarrelAngle; }
  set previousBarrelAngle(v: number) { this.riders[1].previousBarrelAngle = v; }
  barrelChockBrokenAt = -Infinity;
  get barrelBrokenAt(): number { return this.riders[1].barrelBrokenAt; }
  set barrelBrokenAt(v: number) { this.riders[1].barrelBrokenAt = v; }
  get barrelDetachedAt(): number { return this.riders[1].barrelDetachedAt; }
  set barrelDetachedAt(v: number) { this.riders[1].barrelDetachedAt = v; }
  get barrelFreeVx(): number { return this.riders[1].barrelFreeVx; }
  set barrelFreeVx(v: number) { this.riders[1].barrelFreeVx = v; }
  get barrelFreeVy(): number { return this.riders[1].barrelFreeVy; }
  set barrelFreeVy(v: number) { this.riders[1].barrelFreeVy = v; }
  get barrelBrakingUntil(): number { return this.riders[1].barrelBrakingUntil; }
  set barrelBrakingUntil(v: number) { this.riders[1].barrelBrakingUntil = v; }
  orchardFenceBrokenAt = -Infinity;
  orchardCratesBrokenAt = -Infinity;
  orchardPineBrokenAt = -Infinity;
  private barrelWarned = false;
  private pineWarned = false;

  // Act 2A: Seesaw Crag
  seesawAngle = -0.32;
  previousSeesawAngle = -0.32;
  seesawOmega = 0;
  seesawLaunchedAt = -Infinity;
  private seesawBody: Matter.Body;
  private seesawPivotY = 0;
  private seesawWarned = false;

  // Act 2B: Swaying Rope Suspension Bridge
  readonly planks: BridgePlank[] = [];
  bridgeSnappedAt = -Infinity;
  eastAnchorSnappedAt = -Infinity;
  westAnchorSnappedAt = -Infinity;
  bridgeSway = 0;
  previousBridgeSway = 0;
  private bridgeWarned = false;

  // Act 3A: Lumberyard Dominoes
  craneBrokenAt = -Infinity;
  logChockBrokenAt = -Infinity;
  cookhouseBrokenAt = -Infinity;
  readonly stampedeLogs: StampedeLog[] = Array.from({ length: 3 }, () => ({
    x: blunder.lumberyard.logPileX,
    y: 0,
    previousX: blunder.lumberyard.logPileX,
    previousY: 0,
    angle: 0,
    previousAngle: 0,
    active: false,
  }));

  // Act 3B: Cedar Log Flume (slot 1 accessors keep solo & legacy views identical)
  get flumeLogX(): number { return this.riders[1].flumeLogX; }
  set flumeLogX(v: number) { this.riders[1].flumeLogX = v; }
  get flumeLogY(): number { return this.riders[1].flumeLogY; }
  set flumeLogY(v: number) { this.riders[1].flumeLogY = v; }
  get previousFlumeLogX(): number { return this.riders[1].previousFlumeLogX; }
  set previousFlumeLogX(v: number) { this.riders[1].previousFlumeLogX = v; }
  get previousFlumeLogY(): number { return this.riders[1].previousFlumeLogY; }
  set previousFlumeLogY(v: number) { this.riders[1].previousFlumeLogY = v; }
  get flumeLogAngle(): number { return this.riders[1].flumeLogAngle; }
  set flumeLogAngle(v: number) { this.riders[1].flumeLogAngle = v; }
  get previousFlumeLogAngle(): number { return this.riders[1].previousFlumeLogAngle; }
  set previousFlumeLogAngle(v: number) { this.riders[1].previousFlumeLogAngle = v; }
  get flumeLogVx(): number { return this.riders[1].flumeLogVx; }
  set flumeLogVx(v: number) { this.riders[1].flumeLogVx = v; }
  get flumeLogVy(): number { return this.riders[1].flumeLogVy; }
  set flumeLogVy(v: number) { this.riders[1].flumeLogVy = v; }
  get flumeLogFree(): boolean { return this.riders[1].flumeLogFree; }
  set flumeLogFree(v: boolean) { this.riders[1].flumeLogFree = v; }
  get flumeLogFloating(): boolean { return this.riders[1].flumeLogFloating; }
  set flumeLogFloating(v: boolean) { this.riders[1].flumeLogFloating = v; }
  flumeBeamBrokenAt = -Infinity;
  get flumeSplashedAt(): number { return this.riders[1].flumeSplashedAt; }
  set flumeSplashedAt(v: number) { this.riders[1].flumeSplashedAt = v; }
  private flumeWarned = false;

  // Act 4B: Condemned Fire Lookout Tower
  lookoutState: LookoutState = 'standing';
  lookoutAngle = 0;
  previousLookoutAngle = 0;
  lookoutFallDir: -1 | 1 = -1;
  lookoutGroanProgress = 0;
  lookoutStateAt = -Infinity;
  lookoutStrikeAt = -Infinity;
  lookoutBraceBrokenAt = -Infinity;
  lookoutBridgedAt = -Infinity;
  private lookoutBridgeBody: Matter.Body;
  private lookoutWarned = false;

  // Act 5: Stalking Thunderhead Supercell & Summit Weather-Vane
  supercellState: SupercellState = 'idle';
  supercellX: number = blunder.supercell.startX + 120;
  previousSupercellX: number = blunder.supercell.startX + 120;
  supercellTargetX: number = blunder.supercell.startX + 120;
  supercellLockAt = -Infinity;
  supercellStrikeAt = -Infinity;
  supercellNextLockAt = 0;
  supercellStunnedUntil = -Infinity;
  supercellRodPos: { x: number; y: number } | null = null;
  supercellArcTarget: { x: number; y: number } | null = null;
  /** Live Earth-pillar lightning rod preview while Supercell is locking (for immediate visual feedback). */
  supercellRodLocked: { x: number; y: number } | null = null;
  /** True while the Supercell yields altitude/focus to an underlying static StormCloud. */
  supercellYielding = false;
  /** Horizontal shove velocity applied by player Gusts hitting the Supercell anvil. */
  supercellPushVx = 0;
  /** 0..1 visual billow-recoil intensity when the Supercell gets shoved by a Gust. */
  supercellGustRecoil = 0;
  /** Locks supercellTargetX against auto-tracking once a player actively Gusts to dodge or deflect it. */
  private supercellTargetPinned = false;
  vaneStruckAt = -Infinity;

  private handledSkyRocks = new Set<number>();
  private lastCheckpointIdxBySlot: Record<1 | 2, number> = { 1: -1, 2: -1 };
  private lastCheckpointIdx = -1;
  private handlingEvent = false;

  constructor(private sim: Sim) {
    const { x1, x2, planks: count } = blunder.bridge;
    const width = (x2 - x1) / count;
    for (let i = 0; i < count; i++) {
      const homeX = x1 + (i + 0.5) * width;
      const baseY = bridgeDeckY(homeX);
      const body = Matter.Bodies.rectangle(homeX, baseY + 10, width + 6, 20, {
        isStatic: true,
        label: 'blunderBridgePlank',
        collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
      });
      body.friction = 0.55;
      this.planks.push({
        index: i,
        homeX,
        width,
        baseY,
        body,
        x: homeX,
        y: baseY,
        rotted: i === 2 || i === 5 || i === 8,
        cracks: 0,
        broken: false,
        brokenAt: -Infinity,
        suspenderSnappedAt: -Infinity,
        scheduledBreakAt: -Infinity,
        sag: 0,
        tilt: 0,
        splintered: false,
      });
    }
    Matter.Composite.add(sim.world, this.planks.map((p) => p.body));

    // Real physical walkable plank for the Act 2A Seesaw Crag so Gary & Goat #1 walk ON it instead of through it.
    this.seesawPivotY = sim.heightAt(blunder.seesaw.pivotX) - 20;
    this.seesawBody = Matter.Bodies.rectangle(
      blunder.seesaw.pivotX,
      this.seesawPivotY,
      blunder.seesaw.halfSpan * 2 + 12,
      14,
      {
        isStatic: true,
        label: 'blunderSeesaw',
        collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
      },
    );
    this.seesawBody.friction = 0.65;
    Matter.Composite.add(sim.world, this.seesawBody);

    // Pre-allocated static bridge deck for the fallen Fire Lookout Tower (parked underground until bridged).
    const lgMid = (blunder.lookout.gorgeX1 + blunder.lookout.gorgeX2) * 0.5;
    const lgSpan = blunder.lookout.gorgeX2 - blunder.lookout.gorgeX1 + 48;
    this.lookoutBridgeBody = Matter.Bodies.rectangle(lgMid, blunder.lookout.gorgeFloorY + 600, lgSpan, 24, {
      isStatic: true,
      isSensor: true,
      label: 'blunderLookoutBridge',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    this.lookoutBridgeBody.friction = 0.6;
    Matter.Composite.add(sim.world, this.lookoutBridgeBody);

    // Real one-way physical decks for the Cedar Log Flume (gentle entry ramp + both intact spans)
    // so an unmounted Gary walks/slides reliably on every inch of the chute without slipping through.
    const makeFlumeDeck = (ax: number, ay: number, bx: number, by: number): Matter.Body => {
      const len = Math.hypot(bx - ax, by - ay);
      const ang = Math.atan2(by - ay, bx - ax);
      const thick = 22;
      const cx = (ax + bx) * 0.5 - Math.sin(ang) * (thick * 0.5);
      const cy = (ay + by) * 0.5 + Math.cos(ang) * (thick * 0.5);
      const body = Matter.Bodies.rectangle(cx, cy, len, thick, {
        isStatic: true,
        angle: ang,
        label: 'blunderFlumeDeck',
        collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
      });
      body.friction = 0.28;
      return body;
    };
    const fl = blunder.flume;
    const rampX0 = fl.startX - 44;
    Matter.Composite.add(sim.world, [
      makeFlumeDeck(rampX0, sim.heightAt(rampX0), fl.startX + 4, flumeTroughY(fl.startX)),
      makeFlumeDeck(fl.startX - 2, flumeTroughY(fl.startX), fl.gapX1, flumeTroughY(fl.gapX1)),
      makeFlumeDeck(fl.gapX2, flumeTroughY(fl.gapX2), fl.endX + 4, flumeTroughY(fl.endX)),
    ]);

    this.reset(sim.level.start.x);
  }

  /** Walkable top surface Y of the intact Cedar Log Flume spans at world `x`, or null over the broken gap/outside. */
  flumeSurfaceYAt(x: number): number | null {
    const fl = blunder.flume;
    const rampX0 = fl.startX - 44;
    if (x >= rampX0 && x < fl.startX) {
      const t = (x - rampX0) / (fl.startX - rampX0);
      const y0 = this.sim.heightAt(rampX0);
      return y0 + (fl.startY - y0) * t;
    }
    if ((x >= fl.startX && x <= fl.gapX1) || (x >= fl.gapX2 && x <= fl.endX + 4)) {
      return flumeTroughY(x);
    }
    return null;
  }

  /** Let Gary phase up through the Cedar Log Flume decks from the creek bed below, but not down through them. */
  shouldPhaseOneWay(g: Gary): boolean {
    const flumeY = this.flumeSurfaceYAt(g.x);
    return (
      flumeY !== null &&
      g.previousFeetY > flumeY + 10 &&
      g.feetY > flumeY + 10 &&
      g.y - GARY.radius < flumeY + 26
    );
  }

  /** True when either Gary is over a wide abyssal crossing (triggers wider diorama camera pullback). */
  get crossing(): boolean {
    return this.sim.garys.some(
      (g) =>
        (g.x > blunder.bridge.x1 - 240 && g.x < blunder.bridge.x2 + 120) ||
        (g.x > blunder.flume.gapX1 - 220 && g.x < blunder.flume.gapX2 + 160) ||
        (g.x > blunder.lookout.baseX - 260 && g.x < blunder.lookout.gorgeX2 + 140),
    );
  }

  /** True while the Stalking Supercell is actively hunting either Gary on Thunderhead Ridge. */
  get chase(): boolean {
    return (
      this.supercellState !== 'dissipated' &&
      this.sim.garys.some(
        (g) => g.x >= blunder.supercell.startX - 80 && g.x < blunder.supercell.vaneTriggerX + 60,
      )
    );
  }

  /** Concise Wipeout-style contextual prompt shown in the HUD during high-speed / telegraph windows. */
  get guidance(): string {
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return '';
    if (this.ride === 'barrel' && this.orchardPineBrokenAt < 0 && g.x < blunder.barrel.pineX + 10) {
      return g.body.velocity.x <= B.barrelSafeImpact ? '✓ Safe speed' : '← Brake / Smash Pine';
    }
    if (this.ride === 'flume') {
      if (this.flumeBeamBrokenAt < 0 && g.x < blunder.flume.beamX + 15) return 'Smash / ↑ Hop Beam';
      if (g.x >= blunder.flume.beamX && g.x < blunder.flume.gapX2) return 'Earth / ↑ Clear Gap';
    }
    if (this.lookoutState === 'groaning') {
      return this.lookoutFallDir === 1 ? '✓ Tipping right' : '→ Gust / Smash Brace';
    }
    if (this.supercellState === 'locking') {
      return '⚡ Plant Earth Rod';
    }
    return '';
  }

  unsafeCheckpoint(x: number): boolean {
    return (
      (x > blunder.barrel.creek.x1 - 70 && x < blunder.barrel.creek.x2 + 40) ||
      (x > blunder.bridge.x1 - 80 && x < blunder.bridge.x2 + 60) ||
      (x > blunder.flume.startX - 40 && x < blunder.flume.endX + 60) ||
      (x > blunder.lookout.gorgeX1 - 90 && x < blunder.lookout.gorgeX2 + 60)
    );
  }

  /** Suppress generic impact splats during intentional ride bounces/dismounts for `g`. */
  wreck(g: Sim['gary'] = this.sim.gary): boolean {
    const r = this.riders[g === this.sim.gary2 ? 2 : 1];
    if (r.ride === 'barrel' || r.ride === 'flume') return true;
    const now = this.sim.now;
    if (now - r.barrelBrokenAt < 450 || now - r.flumeSplashedAt < 650 || now - this.vaneStruckAt < 900) {
      return true;
    }
    return false;
  }

  reset(startX = 0) {
    this.generation++;
    this.riders[1] = makeBlunderRider();
    this.riders[2] = makeBlunderRider();
    this.debris.length = 0;
    this.handledSkyRocks.clear();

    // Act 1A
    this.apiaryFenceBrokenAt = startX > blunder.apiary.fenceX + 120 ? 0 : -Infinity;
    this.honeyShedBrokenAt = startX > blunder.apiary.shedX + 140 ? 0 : -Infinity;

    // Act 1B
    this.barrelX = this.previousBarrelX = blunder.barrel.startX;
    this.barrelY = this.previousBarrelY = this.sim.heightAt(blunder.barrel.startX) - 23;
    this.barrelAngle = this.previousBarrelAngle = 0;
    this.barrelChockBrokenAt = startX > blunder.barrel.bumperX ? 0 : -Infinity;
    this.barrelBrokenAt = startX > blunder.barrel.bumperX ? 0 : -Infinity;
    this.barrelDetachedAt = -Infinity;
    this.barrelFreeVx = 0;
    this.barrelFreeVy = 0;
    this.barrelBrakingUntil = 0;
    this.orchardFenceBrokenAt = startX > blunder.barrel.fenceX + 80 ? 0 : -Infinity;
    this.orchardCratesBrokenAt = startX > blunder.barrel.cratesX + 80 ? 0 : -Infinity;
    this.orchardPineBrokenAt = startX > blunder.barrel.pineX + 80 ? 0 : -Infinity;
    this.barrelWarned = startX > blunder.barrel.startX;
    this.pineWarned = startX > blunder.barrel.pineX;

    // Act 2A
    this.seesawAngle = this.previousSeesawAngle = -0.32;
    this.seesawOmega = 0;
    this.seesawLaunchedAt = -Infinity;
    this.seesawWarned = startX > blunder.seesaw.pivotX + blunder.seesaw.halfSpan;
    this.seesawPivotY = this.sim.heightAt(blunder.seesaw.pivotX) - 20;
    Body.setPosition(this.seesawBody, { x: blunder.seesaw.pivotX, y: this.seesawPivotY });
    Body.setAngle(this.seesawBody, this.seesawAngle);

    // Act 2B: restore all 12 suspension bridge planks & perch Bridge King Goat #2 cleanly on deck.
    this.bridgeSnappedAt = startX > blunder.bridge.snapTriggerX + 60 ? 0 : -Infinity;
    this.eastAnchorSnappedAt = this.bridgeSnappedAt;
    this.westAnchorSnappedAt = this.bridgeSnappedAt;
    this.bridgeSway = this.previousBridgeSway = 0;
    this.bridgeWarned = startX > blunder.bridge.x1;
    const bridgeAlreadyGone = this.bridgeSnappedAt >= 0;
    for (const p of this.planks) {
      p.x = p.homeX;
      p.y = p.baseY;
      p.rotted = p.index === 2 || p.index === 5 || p.index === 8;
      // Pre-crack visibly rotted planks (plank 5 beside the mid-canyon stone spire is hanging by a thread!).
      p.cracks = bridgeAlreadyGone ? 1 : p.index === 5 ? 0.68 : p.rotted ? 0.36 : 0;
      p.broken = bridgeAlreadyGone;
      p.brokenAt = bridgeAlreadyGone ? 0 : -Infinity;
      p.suspenderSnappedAt = bridgeAlreadyGone ? 0 : -Infinity;
      p.scheduledBreakAt = -Infinity;
      p.sag = 0;
      p.tilt = 0;
      p.splintered = false;
      p.body.isSensor = bridgeAlreadyGone;
      Body.setPosition(p.body, { x: p.homeX, y: bridgeAlreadyGone ? blunder.bridge.floorY + 500 : p.baseY + 10 });
      Body.setAngle(p.body, 0);
    }
    this.seatBridgeGoat(bridgeAlreadyGone);

    // Act 3A
    this.craneBrokenAt = startX > blunder.lumberyard.craneX + 140 ? 0 : -Infinity;
    this.logChockBrokenAt = startX > blunder.lumberyard.logPileX + 160 ? 0 : -Infinity;
    this.cookhouseBrokenAt = startX > blunder.lumberyard.cookhouseX + 140 ? 0 : -Infinity;
    const pileY = this.sim.heightAt(blunder.lumberyard.logPileX) - 18;
    for (let i = 0; i < this.stampedeLogs.length; i++) {
      const log = this.stampedeLogs[i];
      log.x = log.previousX = blunder.lumberyard.logPileX + (i - 1) * 16;
      log.y = log.previousY = pileY - (i === 1 ? 18 : 0);
      log.angle = log.previousAngle = 0;
      log.active = false;
    }

    // Act 3B
    this.flumeLogX = this.previousFlumeLogX = blunder.flume.startX;
    this.flumeLogY = this.previousFlumeLogY = flumeTroughY(blunder.flume.startX) - 10;
    this.flumeLogAngle = this.previousFlumeLogAngle = 0.24;
    this.flumeLogVx = 0;
    this.flumeLogVy = 0;
    this.flumeLogFree = false;
    this.flumeLogFloating = startX > blunder.flume.endX;
    if (this.flumeLogFloating) {
      const sp = blunder.flume.splashPond;
      this.flumeLogX = this.previousFlumeLogX = (sp.x1 + sp.x2) * 0.5 + 14;
      this.flumeLogY = this.previousFlumeLogY = sp.surfaceY + 4;
      this.flumeLogAngle = this.previousFlumeLogAngle = 0.04;
    }
    this.flumeBeamBrokenAt = startX > blunder.flume.beamX + 120 ? 0 : -Infinity;
    this.flumeSplashedAt = startX > blunder.flume.endX + 80 ? 0 : -Infinity;
    this.flumeWarned = startX > blunder.flume.startX;
    this.riders[1].flumeHopUntil = 0;
    this.riders[1].flumeDismounted = startX > blunder.flume.endX;
    this.riders[2].flumeLogX = this.riders[2].previousFlumeLogX = this.riders[1].flumeLogX;
    this.riders[2].flumeLogY = this.riders[2].previousFlumeLogY = this.riders[1].flumeLogY;
    this.riders[2].flumeLogAngle = this.riders[2].previousFlumeLogAngle = this.riders[1].flumeLogAngle;
    this.riders[2].flumeLogFloating = this.riders[1].flumeLogFloating;
    this.riders[2].flumeDismounted = this.riders[1].flumeDismounted;
    this.riders[2].barrelBrokenAt = startX > blunder.barrel.bumperX + 40 ? 0 : -Infinity;

    // Act 4B
    const pastLookout = startX > blunder.lookout.gorgeX2 - 40;
    this.lookoutState = pastLookout ? 'bridged' : 'standing';
    this.lookoutAngle = this.previousLookoutAngle = pastLookout ? Math.PI * 0.5 : 0;
    this.lookoutFallDir = pastLookout ? 1 : -1;
    this.lookoutGroanProgress = pastLookout ? 1 : 0;
    this.lookoutStateAt = -Infinity;
    this.lookoutStrikeAt = pastLookout ? 0 : -Infinity;
    this.lookoutBraceBrokenAt = pastLookout ? 0 : -Infinity;
    this.lookoutBridgedAt = pastLookout ? 0 : -Infinity;
    this.lookoutWarned = pastLookout;
    this.setLookoutBridgeActive(pastLookout);

    // Act 5
    this.supercellState = startX > blunder.supercell.vaneTriggerX ? 'dissipated' : 'idle';
    const scX = Math.max(blunder.supercell.startX + 120, startX + 90);
    this.supercellX = this.previousSupercellX = scX;
    this.supercellTargetX = scX;
    this.supercellLockAt = -Infinity;
    this.supercellStrikeAt = -Infinity;
    this.supercellNextLockAt = this.sim.now + 1800;
    this.supercellStunnedUntil = -Infinity;
    this.supercellRodPos = null;
    this.supercellArcTarget = null;
    this.supercellRodLocked = null;
    this.supercellYielding = false;
    this.supercellPushVx = 0;
    this.supercellGustRecoil = 0;
    this.supercellTargetPinned = false;
    this.vaneStruckAt = startX > blunder.supercell.vaneX + 80 ? 0 : -Infinity;

    this.lastCheckpointIdx = -1;
    for (let i = 0; i < blunder.checkpoints.length; i++) {
      if (startX >= blunder.checkpoints[i] - 20) this.lastCheckpointIdx = i;
    }
    this.lastCheckpointIdxBySlot[1] = this.lastCheckpointIdx;
    this.lastCheckpointIdxBySlot[2] = this.lastCheckpointIdx;

    // Support direct warp (?at=<x>) onto the bridge or inside rides gracefully.
    if (startX > blunder.bridge.x1 + 10 && startX < blunder.bridge.x2 - 10) {
      const deckY = bridgeDeckY(startX) - GARY.radius - 4;
      Body.setPosition(this.sim.gary.body, { x: startX, y: deckY });
      Body.setVelocity(this.sim.gary.body, { x: 0, y: 0 });
    } else if (startX > blunder.barrel.startX + 10 && startX < blunder.barrel.bumperX - 40) {
      this.barrelX = this.previousBarrelX = startX;
      this.barrelY = this.previousBarrelY = this.sim.heightAt(startX) - 23;
      this.barrelChockBrokenAt = 0;
      this.ride = 'barrel';
    } else if (startX > blunder.flume.startX + 10 && startX < blunder.flume.endX - 40) {
      this.flumeLogX = this.previousFlumeLogX = startX;
      this.flumeLogY = this.previousFlumeLogY = flumeTroughY(startX) - 10;
      this.ride = 'flume';
    }
  }

  private seatBridgeGoat(bridgeGone = false) {
    for (const goat of this.sim.hazardsOf(Goat)) {
      if (goat.def.x > blunder.bridge.x1 && goat.def.x < blunder.bridge.x2) {
        if (bridgeGone) {
          Body.setPosition(goat.body, { x: goat.def.x, y: blunder.bridge.floorY - 22 });
          Body.setVelocity(goat.body, { x: 0, y: 0 });
          goat.dazedUntil = this.sim.now + 1e9;
          goat.passed = true;
        } else {
          const deckY = bridgeDeckY(goat.def.x) - 22;
          Body.setPosition(goat.body, { x: goat.def.x, y: deckY });
          Body.setVelocity(goat.body, { x: 0, y: 0 });
        }
      }
    }
  }

  /** Walkable ridge height at x: stays at chasm rim/bridge topY across chasms so the Supercell & target reticle never plunge into pits! */
  ridgeGroundY(x: number): number {
    for (const ch of this.sim.level.chasms) {
      if (x >= ch.x1 - 4 && x <= ch.x2 + 4) return ch.topY;
    }
    return this.sim.heightAt(x);
  }

  private setLookoutBridgeActive(active: boolean) {
    const lgMid = (blunder.lookout.gorgeX1 + blunder.lookout.gorgeX2) * 0.5;
    const topY = this.sim.heightAt(blunder.lookout.baseX);
    this.lookoutBridgeBody.isSensor = !active;
    // Height is 24 px, so center at topY + 12 puts the top walkable surface flush at topY (matching the settled fallen tower top).
    Body.setPosition(this.lookoutBridgeBody, {
      x: lgMid,
      y: active ? topY + 12 : blunder.lookout.gorgeFloorY + 600,
    });
  }

  spray(x: number, y: number, kind: BlunderDebrisKind, count = 8, biasVx = 0) {
    const now = this.sim.now;
    const spark = kind === 'spark';
    const water = kind === 'water';
    const leaf = kind === 'leaf' || kind === 'straw';
    const heavy = kind === 'rock' || kind === 'apple' || kind === 'honey';
    for (let i = 0; i < count; i++) {
      const seed = this.sim.random();
      const spread = (this.sim.random() - 0.5) * (spark ? 12 : water ? 8.5 : 10.5);
      const vx = biasVx * (0.45 + this.sim.random() * 0.65) + spread;
      const vy = spark
        ? -2.2 - this.sim.random() * 8.2
        : water
          ? -3.6 - this.sim.random() * 6.0
          : leaf
            ? -2.2 - this.sim.random() * 4.2
            : heavy
              ? -3.4 - this.sim.random() * 6.6
              : -3.2 - this.sim.random() * 6.8;
      this.debris.push({
        x: x + (this.sim.random() - 0.5) * 28,
        y: y - this.sim.random() * 26,
        vx,
        vy,
        angle: spark ? Math.atan2(vy, vx) : this.sim.random() * Math.PI * 2,
        spin: spark ? 0 : (this.sim.random() - 0.5) * (leaf ? 0.22 : 0.44),
        size: 0.72 + seed * 0.58,
        seed,
        born: now,
        life: spark ? 280 + seed * 160 : water ? 520 + seed * 260 : leaf ? 1250 + seed * 450 : 860 + seed * 440,
        kind,
      });
    }
    if (this.debris.length > 72) this.debris.splice(0, this.debris.length - 72);
  }

  onEvent(event: SimEvent) {
    if (this.handlingEvent) return;
    this.handlingEvent = true;
    try {
      // Act 1A: Bee sabotage or synergy bursts the Honey Shed in wood, shingles & golden honey!
      if (
        event.type === 'synergy' &&
        this.honeyShedBrokenAt < 0 &&
        Math.abs(event.x - blunder.apiary.shedX) < 340
      ) {
        this.breakHoneyShed(this.sim.now, 5);
      }
      // Act 2B: Charging Bridge King headbutt/slam cracks the plank beneath it.
      if (event.type === 'goatHit' && event.x > blunder.bridge.x1 && event.x < blunder.bridge.x2) {
        this.damagePlankAt(event.x, B.bridgeGoatCrack);
      }
      // Act 3A: Tree #1 smashing down knocks the Beehive Crane Gantry & drops Beehive #2 onto Bear #2!
      if (event.type === 'treeFall' && Math.abs(event.x - 5560) < 280 && this.craneBrokenAt < 0) {
        this.breakCraneAndDropHive(this.sim.now);
      }
    } finally {
      this.handlingEvent = false;
    }
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    const now = this.sim.now;
    const reach = POWERS.gust.radius + 95;

    // Act 1B: Gust controls any runaway Honey Barrel rider in reach (back to brake, forward to speed up, up to hop!).
    for (const g of this.sim.garys) {
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      const r = this.riders[slot];
      if (r.ride === 'barrel' && Math.hypot(g.x - x, g.y - y) < reach) {
        const vx = g.body.velocity.x + dx * strength * 0.14;
        const vy = dy < -0.35 ? Math.min(g.body.velocity.y, -7.2) : g.body.velocity.y;
        Body.setVelocity(g.body, { x: clamp(vx, 1.4, B.barrelMaxSpeed + 1.5), y: vy });
        if (dx < -0.25) r.barrelBrakingUntil = now + 700;
        this.spray(r.barrelX, r.barrelY, 'leaf', 4, dx * 4);
      }
    }

    // Act 2B: Gust sways the Rope Suspension Bridge visibly.
    if (x > blunder.bridge.x1 - 120 && x < blunder.bridge.x2 + 120) {
      this.bridgeSway = clamp(this.bridgeSway + dx * strength * 0.04, -1.2, 1.2);
    }

    // Act 3A: Strong Gust near the log-pile chock rattles leaves; big gust can tip it loose too.
    if (this.logChockBrokenAt < 0 && Math.hypot(blunder.lumberyard.logPileX - x, this.sim.heightAt(blunder.lumberyard.logPileX) - y) < reach * 0.85) {
      this.spray(blunder.lumberyard.logPileX, this.sim.heightAt(blunder.lumberyard.logPileX) - 24, 'leaf', 4, dx * 4);
    }

    // Act 3B: Gust during the Cedar Log Flume:
    // - Backward gust yanks Gary cleanly off the log (releasing the empty log down the chute).
    // - Upward gust hops over the overhead beam / broken gap; forward gust boosts speed.
    for (const g of this.sim.garys) {
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      const r = this.riders[slot];
      if (r.ride === 'flume' && Math.hypot(g.x - x, g.y - y) < reach) {
        if (dx < -0.35 && strength >= 0.35) {
          this.dismountFlume(g, r);
          this.spray(g.x, g.y + 12, 'water', 8, -3);
        } else if (dy < -0.25) {
          r.flumeHopUntil = Math.max(r.flumeHopUntil, now + 680);
          Body.setVelocity(g.body, {
            x: Math.max(g.body.velocity.x, B.flumeSpeed + 0.8),
            y: Math.min(g.body.velocity.y, -8.2),
          });
          this.spray(g.x, g.y + 12, 'water', 6, 3);
        } else if (dx > 0.25) {
          Body.setVelocity(g.body, { x: Math.min(9.5, g.body.velocity.x + 1.8), y: g.body.velocity.y });
        }
      }
    }

    // Act 4B: Rightward Gust on the groaning Fire Lookout Tower flips it RIGHT across the gorge!
    if (
      this.lookoutState === 'groaning' &&
      dx > 0.2 &&
      Math.hypot(blunder.lookout.baseX - x, this.sim.heightAt(blunder.lookout.baseX) - 140 - y) < reach + 150
    ) {
      if (this.lookoutFallDir !== 1) {
        this.lookoutFallDir = 1;
        this.spray(blunder.lookout.baseX, this.sim.heightAt(blunder.lookout.baseX) - 160, 'shingle', 6, 6);
        this.sim.message('Tower tipping across the gorge!', 2000);
      }
    }

    // Act 5: Crisp, intentional Gust physics on the Stalking Supercell!
    if (this.supercellState !== 'idle' && this.supercellState !== 'dissipated') {
      const scAlt = this.supercellState === 'locking' ? 275 : this.supercellYielding ? 410 : 300;
      const scY = this.ridgeGroundY(this.supercellX) - scAlt;
      const hitCloud = Math.hypot(this.supercellX - x, scY - y) < reach + 165;
      if (hitCloud) {
        this.supercellPushVx = clamp(this.supercellPushVx + dx * strength * 1.45, -18, 18);
        this.supercellGustRecoil = Math.min(1, this.supercellGustRecoil + 0.85);
        this.spray(this.supercellX, scY + 24, 'spark', 6, dx * 6);
        this.spray(this.supercellX, scY + 32, 'water', 5, dx * 5);
        if (this.supercellState === 'locking') {
          this.supercellTargetX = clamp(
            this.supercellTargetX + dx * strength * 24,
            blunder.supercell.startX + 40,
            blunder.supercell.vaneTriggerX - 20,
          );
          if (!this.supercellTargetPinned) {
            this.sim.message('Gust deflected the storm lock!', 1600);
          }
          this.supercellTargetPinned = true;
        }
      } else if (
        this.supercellState === 'locking' &&
        this.sim.garys.some((gr) => gr.alive && Math.hypot(gr.x - x, gr.y - y) < reach)
      ) {
        // Dodging with a Gust on either Gary freezes auto-tracking so the reticle doesn't rubber-band back onto them.
        this.supercellTargetPinned = true;
      }
    }
  }

  tick() {
    const now = this.sim.now;

    this.advanceCheckpoints();
    this.pollSkyBoulderImpacts(now);
    this.tickApiary(now);
    this.tickBarrel(now);
    this.tickSeesaw(now);
    this.tickBridge(now);
    this.tickLumberyard(now);
    this.tickFlume(now);
    this.tickLookout(now);
    this.tickSupercell(now);
    this.tickDebris(now);

    // Clear each rider's ride cleanly on death
    for (const g of this.sim.garys) {
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      if (!g.alive && this.riders[slot].ride) this.riders[slot].ride = null;
    }
  }

  private advanceCheckpoints() {
    if (this.sim.modifiers.ironGary) return;
    for (const g of this.sim.garys) {
      if (!g.alive) continue;
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      for (let i = this.lastCheckpointIdxBySlot[slot] + 1; i < blunder.checkpoints.length; i++) {
        const cx = blunder.checkpoints[i];
        if (g.x >= cx) {
          this.lastCheckpointIdxBySlot[slot] = i;
          if (slot === 1) this.lastCheckpointIdx = i;
          this.sim.advanceTrailCheckpoint(g, cx, this.sim.heightAt(cx) - GARY.radius - 4);
        }
      }
    }
  }

  /** Detect Sky Boulder impacts against all strikeable Mt. Blunder set-piece targets. */
  private pollSkyBoulderImpacts(now: number) {
    for (const b of this.sim.hazardsOf(RollingBoulder)) {
      if (!b.godMade) continue;
      const bx = b.x;
      const by = b.body.position.y;
      const groundY = this.sim.heightAt(bx);
      const nearSurface = by >= groundY - b.radius - 36 || Math.abs(b.body.velocity.y) < 1.8;

      // 1A: Sky Boulder hits Honey Shed roof
      if (this.honeyShedBrokenAt < 0 && nearSurface && Math.abs(bx - blunder.apiary.shedX) < 95) {
        this.breakHoneyShed(now, 3);
      }

      // 1B: Sky Boulder smashes Leaning Orchard Pine
      if (
        this.orchardPineBrokenAt < 0 &&
        Math.abs(bx - blunder.barrel.pineX) < B.pineSmashRadius &&
        by >= this.sim.heightAt(blunder.barrel.pineX) - 165
      ) {
        this.breakOrchardPine(now);
        b.removed = true;
        Matter.Composite.remove(this.sim.world, b.body);
        continue;
      }

      // 2A: Sky Boulder slams the striped Seesaw drop pad -> catapults Goat #1 (or Gary)!
      if (
        !this.handledSkyRocks.has(b.id) &&
        nearSurface &&
        Math.abs(bx - blunder.seesaw.padX) < B.seesawHitRadius
      ) {
        this.handledSkyRocks.add(b.id);
        this.triggerSeesawCatapult(now);
      }

      // 2B: Sky Boulder snaps the Suspension Bridge plank right under impact!
      if (bx > blunder.bridge.x1 - 20 && bx < blunder.bridge.x2 + 20) {
        const deckY = bridgeDeckY(bx);
        if (by >= deckY - b.radius - 26 && by <= deckY + 80) {
          this.damagePlankAt(bx, 1.1);
          this.damagePlankAt(bx - 52, 0.45);
          this.damagePlankAt(bx + 52, 0.45);
        }
      }

      // 3A: Sky Boulder hits the Lumberyard Log-Pile Chock -> unleashes 3 bowling logs!
      if (
        this.logChockBrokenAt < 0 &&
        nearSurface &&
        Math.abs(bx - blunder.lumberyard.logPileX) < B.logChockRadius
      ) {
        this.triggerLogStampede(now);
      }

      // 3B: Sky Boulder smashes the Flume Overhead Cross-Beam!
      if (
        this.flumeBeamBrokenAt < 0 &&
        Math.abs(bx - blunder.flume.beamX) < B.flumeBeamRadius &&
        by >= flumeTroughY(blunder.flume.beamX) - 160
      ) {
        this.breakFlumeBeam(now);
        b.removed = true;
        Matter.Composite.remove(this.sim.world, b.body);
        continue;
      }

      // 4B: Sky Boulder smashes the Fire Lookout striped uphill brace -> tips tower RIGHT!
      if (
        this.lookoutBraceBrokenAt < 0 &&
        nearSurface &&
        Math.abs(bx - blunder.lookout.braceX) < B.towerBraceRadius
      ) {
        this.breakLookoutBrace(now);
      }
    }
  }

  // ------------------------------------------------------------------ Act 1A: Apiary Yard

  private tickApiary(now: number) {
    const g = this.sim.gary;
    if (this.apiaryFenceBrokenAt < 0 && g.alive && Math.abs(g.x - blunder.apiary.fenceX) < 34) {
      this.apiaryFenceBrokenAt = now;
      const fy = this.sim.heightAt(blunder.apiary.fenceX);
      this.spray(blunder.apiary.fenceX, fy - 24, 'wood', 10, Math.max(3, g.body.velocity.x * 1.4));
      this.spray(blunder.apiary.fenceX, fy - 20, 'honey', 4, 2);
      this.sim.emit({ type: 'powderLand', x: blunder.apiary.fenceX, y: fy });
    }
    if (this.honeyShedBrokenAt < 0) {
      for (const bear of this.sim.hazardsOf(Bear)) {
        if (Math.abs(bear.x - blunder.apiary.shedX) < 160 && bear.scared(now)) {
          this.breakHoneyShed(now, 5);
          break;
        }
      }
    }
  }

  private breakHoneyShed(now: number, biasVx: number) {
    if (this.honeyShedBrokenAt >= 0) return;
    this.honeyShedBrokenAt = now;
    const sx = blunder.apiary.shedX;
    const sy = this.sim.heightAt(sx);
    this.spray(sx, sy - 38, 'wood', 12, biasVx);
    this.spray(sx, sy - 54, 'shingle', 8, biasVx * 0.7);
    this.spray(sx, sy - 26, 'honey', 10, biasVx * 0.5);
    this.sim.emit({ type: 'boulderSmash', x: sx, y: sy - 30, r: 30 });
  }

  // ------------------------------------------------------------------ Act 1B: Runaway Honey Barrel

  private breakOrchardPine(now: number) {
    if (this.orchardPineBrokenAt >= 0) return;
    this.orchardPineBrokenAt = now;
    const px = blunder.barrel.pineX;
    const py = this.sim.heightAt(px);
    this.spray(px, py - 42, 'wood', 12, 4);
    this.spray(px, py - 58, 'leaf', 12, 2);
    this.spray(px, py - 30, 'spark', 6, 0);
    this.sim.emit({ type: 'boulderSmash', x: px, y: py - 36, r: 28 });
  }

  private tickBarrel(now: number) {
    for (const g of this.sim.garys) {
      this.tickBarrelFor(g, g === this.sim.gary2 ? 2 : 1, now);
    }
  }

  private tickBarrelFor(g: Sim['gary'], slot: 1 | 2, now: number) {
    const r = this.riders[slot];
    r.previousBarrelX = r.barrelX;
    r.previousBarrelY = r.barrelY;
    r.previousBarrelAngle = r.barrelAngle;

    if (r.barrelBrokenAt >= 0) return;

    // Detached runaway barrel after Gary gets clotheslined off it: keep rolling briefly before bursting!
    if (r.barrelDetachedAt >= 0) {
      r.barrelX += r.barrelFreeVx;
      const gY = this.sim.heightAt(r.barrelX);
      r.barrelFreeVy = Math.min(11, r.barrelFreeVy + 0.38);
      r.barrelY += r.barrelFreeVy;
      if (r.barrelY > gY - 23) {
        r.barrelY = gY - 23;
        r.barrelFreeVy = -Math.abs(r.barrelFreeVy) * 0.28;
      }
      r.barrelAngle += r.barrelFreeVx * 0.05;
      if (now - r.barrelDetachedAt > 620 || r.barrelX >= blunder.barrel.bumperX - 24) {
        r.barrelBrokenAt = now;
        this.spray(r.barrelX, r.barrelY, 'wood', 12, 4);
        this.spray(r.barrelX, r.barrelY, 'honey', 8, 3);
      }
      return;
    }

    // Telegraph before mounting
    if (!this.barrelWarned && g.alive && g.x >= blunder.barrel.startX - 240 && g.x < blunder.barrel.startX) {
      this.barrelWarned = true;
      g.say('! BIG BARREL!!', 1500, 'lure');
    }

    // Mount the runaway Honey Barrel (in Double Booking, each racer gets their own barrel!)
    const canMount =
      r.ride !== 'barrel' &&
      (slot === 2 || this.barrelChockBrokenAt < 0) &&
      g.alive &&
      Math.abs(g.x - blunder.barrel.startX) < 38 &&
      g.y > (slot === 2 ? this.sim.heightAt(blunder.barrel.startX) - 23 : r.barrelY) - 60;
    if (canMount) {
      r.ride = 'barrel';
      if (this.barrelChockBrokenAt < 0) this.barrelChockBrokenAt = now;
      const cy = this.sim.heightAt(blunder.barrel.startX);
      r.barrelX = r.previousBarrelX = g.x;
      r.barrelY = r.previousBarrelY = cy - 23;
      this.spray(blunder.barrel.startX + 20, cy - 12, 'wood', 9, 4);
      this.spray(blunder.barrel.startX, cy - 22, 'honey', 6, 2);
      Body.setVelocity(g.body, { x: B.barrelMinSpeed + 0.6, y: -1.4 });
      g.say('wheee!!', 1100, 'thanks');
      this.sim.emit({ type: 'powderLand', x: blunder.barrel.startX, y: cy });
    }

    if (r.ride !== 'barrel') return;
    if (!g.alive) {
      r.ride = null;
      return;
    }

    // Check Chrono freeze: hold barrel still if Gary is frozen inside a Chrono Bubble!
    if (this.sim.powers.isPointInChrono(g.x, g.y)) return;

    // Downhill barrel momentum (brakeable with backward Gust; vaultable with Earth pillars!)
    const overCreek = g.x > blunder.barrel.creek.x1 - 12 && g.x < blunder.barrel.creek.x2 + 12;
    const groundY = this.sim.heightAt(g.x);
    const onGround = !overCreek && g.y >= groundY - GARY.radius - 46;

    if (onGround) {
      const accel = now < r.barrelBrakingUntil ? -0.09 : B.barrelAccel;
      const nextVx = clamp(g.body.velocity.x + accel, now < r.barrelBrakingUntil ? 1.8 : B.barrelMinSpeed, B.barrelMaxSpeed);
      Body.setVelocity(g.body, { x: nextVx, y: g.body.velocity.y });
    }

    // Earth pillar raised directly ahead of the barrel acts as a launch ramp!
    for (const p of this.sim.powers.pillars) {
      if (p.phase === 'sink' || p.h < 22) continue;
      if (p.x > g.x - 10 && p.x < g.x + 56 && Math.abs(g.y - (p.baseY - p.h)) < 75) {
        Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 5.8), y: -B.barrelRampVy });
        this.spray(p.x, p.baseY - p.h, 'wood', 6, 3);
        this.spray(p.x, p.baseY - p.h, 'honey', 5, 2);
        this.sim.emit({ type: 'powderLand', x: p.x, y: p.baseY - p.h });
      }
    }

    // Barrel rolls cleanly ON TOP of the ground (radius 23 px, zero terrain clipping!)
    r.barrelX = g.x;
    r.barrelY = overCreek ? g.y - 5 : Math.min(g.y - 5, groundY - 23);
    r.barrelAngle += g.body.velocity.x * 0.042;

    // Periodic golden honey drip trail
    if (this.sim.random() < 0.14) {
      this.spray(r.barrelX - 10, r.barrelY + 8, 'honey', 1, -1);
    }

    // Destructible orchard fence & apple crates
    if (this.orchardFenceBrokenAt < 0 && g.x >= blunder.barrel.fenceX - 24) {
      this.orchardFenceBrokenAt = now;
      const fy = this.sim.heightAt(blunder.barrel.fenceX);
      this.spray(blunder.barrel.fenceX, fy - 24, 'wood', 10, 5);
      this.spray(blunder.barrel.fenceX, fy - 24, 'straw', 5, 3);
      this.sim.emit({ type: 'powderLand', x: blunder.barrel.fenceX, y: fy });
    }
    if (this.orchardCratesBrokenAt < 0 && g.x >= blunder.barrel.cratesX - 24) {
      this.orchardCratesBrokenAt = now;
      const cy = this.sim.heightAt(blunder.barrel.cratesX);
      this.spray(blunder.barrel.cratesX, cy - 26, 'wood', 8, 5);
      this.spray(blunder.barrel.cratesX, cy - 32, 'apple', 10, 4);
      this.spray(blunder.barrel.cratesX, cy - 38, 'straw', 7, 2);
      this.sim.emit({ type: 'powderLand', x: blunder.barrel.cratesX, y: cy });
    }

    // Leaning Orchard Pine Arch: telegraph immediately once rolling so player gets ~1.9s to smash/vault/brake!
    if (!this.pineWarned && this.orchardPineBrokenAt < 0 && g.x >= blunder.barrel.startX + 12) {
      this.pineWarned = true;
      g.say('! LOW PINE!!', 1600, 'lure');
    }
    if (this.orchardPineBrokenAt < 0 && Math.abs(g.x - blunder.barrel.pineX) < 34) {
      const pineGround = this.sim.heightAt(blunder.barrel.pineX);
      const vaultedOver = g.y < pineGround - 92;
      if (!vaultedOver) {
        this.breakOrchardPine(now);
        if (g.body.velocity.x > B.barrelSafeImpact && now >= r.barrelBrakingUntil) {
          // Clothesline whiplash! Detach the barrel forward and whip Gary backward/upward in a spinning cartwheel!
          r.ride = null;
          r.barrelDetachedAt = now;
          r.barrelFreeVx = Math.max(5.8, g.body.velocity.x * 1.05);
          r.barrelFreeVy = -1.6;
          Body.setPosition(g.body, { x: g.x - 10, y: g.y - 18 });
          g.prevVel = { x: -1.0, y: 1.4 };
          Body.setVelocity(g.body, { x: -6.8, y: -4.8 });
          this.sim.killGary('Clotheslined by an autumn pine.', 'flung', g);
          return;
        }
        // Safe braked bump: splinters the rotted pine with a comical backward bonk recoil!
        g.goatButtUntil = now + 460;
        Body.setVelocity(g.body, { x: B.barrelMinSpeed + 0.3, y: -3.6 });
      }
    }

    // Creek Gap fall check: dropping into the rushing creek dismounts & splats
    if (overCreek && g.y > blunder.barrel.creek.floorY - 46) {
      r.ride = null;
      r.barrelBrokenAt = now;
      this.spray(g.x, g.y, 'water', 14, 2);
      this.spray(g.x, g.y, 'wood', 8, 2);
      this.sim.killGary(g.line(CAUSES.fell), 'splat', g);
      return;
    }

    // Creek Lip: tiny helpful lip hop if cruising at speed
    if (g.x >= blunder.barrel.creek.x1 - 18 && g.x <= blunder.barrel.creek.x1 + 8 && g.body.velocity.x >= 3.6 && g.body.velocity.y >= -1) {
      Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 5.4), y: -5.5 });
    }

    // Mossy Boulder Bumper dismount at CP1!
    if (g.x >= blunder.barrel.bumperX - 24) {
      r.ride = null;
      r.barrelBrokenAt = now;
      const by = this.sim.heightAt(blunder.barrel.bumperX);
      this.spray(blunder.barrel.bumperX, by - 26, 'wood', 14, 4);
      this.spray(blunder.barrel.bumperX, by - 26, 'honey', 10, 3);
      this.spray(blunder.barrel.bumperX, by - 20, 'rock', 5, 2);
      Body.setVelocity(g.body, { x: 3.4, y: -4.2 });
      this.sim.emit({ type: 'boulderSmash', x: blunder.barrel.bumperX, y: by - 24, r: 28 });
    }
  }

  // ------------------------------------------------------------------ Act 2A: Seesaw Crag

  private triggerSeesawCatapult(now: number) {
    this.seesawLaunchedAt = now;
    this.seesawOmega = 0.24;
    const py = this.sim.heightAt(blunder.seesaw.pivotX);
    this.spray(blunder.seesaw.padX, py - 18, 'wood', 10, -2);
    this.spray(blunder.seesaw.padX, py - 12, 'rock', 6, 0);
    this.sim.emit({ type: 'boulderSmash', x: blunder.seesaw.padX, y: py - 16, r: 26 });

    // Launch Goat #1 if near the seesaw or right uphill of it!
    for (const goat of this.sim.hazardsOf(Goat)) {
      if (Math.abs(goat.x - blunder.seesaw.pivotX) < 300) {
        Body.setVelocity(goat.body, { x: B.seesawLaunchVx * 1.15, y: -B.seesawLaunchVy });
        goat.daze(now, 'Seesaw Catapult!');
        this.sim.emit({ type: 'synergy', kind: 'ricochet', x: goat.x, y: goat.body.position.y, refund: SYNERGY.ricochetRefund });
      }
    }

    // Or launch any Gary forward in a high arc right over Goat #1 if standing on the left half of the seesaw!
    for (const g of this.sim.garys) {
      if (g.alive && g.x >= blunder.seesaw.pivotX - blunder.seesaw.halfSpan - 25 && g.x <= blunder.seesaw.pivotX + 25) {
        g.ignoreImpactUntil = now + 850;
        g.ecoLaunchUntil = now + 1100;
        Body.setVelocity(g.body, { x: B.seesawLaunchVx * 1.1, y: -B.seesawLaunchVy * 0.85 });
        g.say('wheee!!', 1200, 'thanks');
      }
    }
  }

  private tickSeesaw(now: number) {
    this.previousSeesawAngle = this.seesawAngle;
    const px = blunder.seesaw.pivotX;
    const half = blunder.seesaw.halfSpan;
    const onPlank = this.sim.garys.find((gr) => gr.alive && Math.abs(gr.x - px) <= half + 18);
    // Rest tilted left-down so Gary rolls smoothly onto the plank while the right bullseye target sticks high up in the air.
    let targetAngle = -0.32 + Math.sin(now * 0.0022) * 0.025;
    if (onPlank) {
      const frac = clamp((onPlank.x - px) / half, -1, 1);
      // Left half keeps the entry tip kissing the hillside; crossing past pivot tilts right end down to exit onto the slope.
      targetAngle = frac < 0 ? -0.32 - (1 + frac) * 0.02 : -0.26 + frac * 0.28;
      if (!this.seesawWarned && frac < -0.1) {
        this.seesawWarned = true;
        onPlank.say('ooh seesaw!!', 1300, 'lure');
      }
    } else {
      // If Goat #1 steps onto the uphill end, its weight dips the right end slightly.
      const goat1 = this.sim.hazardsOf(Goat).find((gt) => Math.abs(gt.x - px) < half + 30);
      if (goat1) {
        targetAngle = -0.06;
      }
    }
    this.seesawOmega += (targetAngle - this.seesawAngle) * 0.1;
    this.seesawOmega *= 0.82;
    this.seesawAngle = clamp(this.seesawAngle + this.seesawOmega, -0.36, 0.24);
    Body.setPosition(this.seesawBody, { x: px, y: this.seesawPivotY });
    Body.setAngle(this.seesawBody, this.seesawAngle);
  }

  // ------------------------------------------------------------------ Act 2B: Rope Suspension Bridge

  private damagePlankAt(worldX: number, amount: number) {
    const now = this.sim.now;
    let best: BridgePlank | null = null;
    let bestD = Infinity;
    for (const p of this.planks) {
      if (p.broken) continue;
      const d = Math.abs(p.homeX - worldX);
      if (d < bestD && d <= p.width * 0.75) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return;
    best.cracks = Math.min(1, best.cracks + amount);
    if (best.cracks >= 1) this.snapPlank(best, now);
  }

  private snapPlank(p: BridgePlank, now: number, quiet = false) {
    if (p.broken) return;
    if (p.suspenderSnappedAt < 0) p.suspenderSnappedAt = now;
    p.broken = true;
    p.brokenAt = now;
    p.scheduledBreakAt = -Infinity;
    p.body.isSensor = true;
    Body.setPosition(p.body, { x: p.homeX, y: blunder.bridge.floorY + 500 });
    Body.setAngle(p.body, 0);
    this.spray(p.homeX, p.y, 'wood', 9, 0);
    if (!quiet) this.sim.emit({ type: 'corniceFall', x: p.homeX, y: p.y });
  }

  private tickBridge(now: number) {
    const alive = this.sim.garys.filter((gr) => gr.alive);
    this.previousBridgeSway = this.bridgeSway;

    const windPush = this.sim.wind.dir * this.sim.wind.strength * 0.45;
    const idleSway = Math.sin(now * 0.0026) * 0.22 + windPush;
    this.bridgeSway += (idleSway - this.bridgeSway) * 0.08;

    // Warn when either Gary approaches the Rope Bridge
    if (!this.bridgeWarned) {
      const approacher = alive.find((gr) => gr.x >= blunder.bridge.x1 - 200 && gr.x < blunder.bridge.x1 + 40);
      if (approacher) {
        this.bridgeWarned = true;
        approacher.say('! BRIDGE KING!!', 1500, 'lure');
      }
    }

    // Find Bridge King Goat #2
    const bridgeGoat = this.sim.hazardsOf(Goat).find(
      (goat) => goat.def.x > blunder.bridge.x1 && goat.def.x < blunder.bridge.x2,
    );
    if (
      bridgeGoat &&
      this.sim.garys.some((gr) => gr.x < blunder.bridge.x2 + 220) &&
      bridgeGoat.body.position.y > blunder.bridge.leftY + 135 &&
      !bridgeGoat.dazed(now)
    ) {
      bridgeGoat.daze(now, 'Bridge King fell!');
      this.sim.emit({ type: 'synergy', kind: 'ricochet', x: bridgeGoat.x, y: bridgeGoat.body.position.y, refund: SYNERGY.ricochetRefund });
    }

    // Dramatic staged cable snap once a Gary safely reaches the East Tower (and no rival is still mid-bridge):
    // Stage 1: East deadman anchor & tie-backs fail; Stage 2: suspenders & planks unzip East -> West; Stage 3: West anchor fails.
    const anyPassedEast = alive.some((gr) => gr.x >= blunder.bridge.snapTriggerX);
    const anyStillOnBridge = alive.some((gr) => gr.x > blunder.bridge.x1 - 40 && gr.x < blunder.bridge.snapTriggerX);
    if (this.bridgeSnappedAt < 0 && anyPassedEast && !anyStillOnBridge) {
      this.bridgeSnappedAt = now;
      this.eastAnchorSnappedAt = now;
      const lastIdx = this.planks.length - 1;
      for (const p of this.planks) {
        if (!p.broken) {
          const orderFromEast = lastIdx - p.index;
          p.scheduledBreakAt = now + B.bridgeAnchorSnapMs + orderFromEast * B.bridgeCascadeStepMs;
        }
      }
      const eastAnchorX = blunder.bridge.rightTowerX + 124;
      this.spray(eastAnchorX, this.sim.heightAt(eastAnchorX) - 12, 'rock', 7, -3);
      this.spray(blunder.bridge.rightTowerX, blunder.bridge.rightY - 120, 'wood', 8, -2);
      this.sim.emit({ type: 'bridgeCrack', x: blunder.bridge.rightTowerX, y: blunder.bridge.rightY });
      this.sim.emit({ type: 'boulderSmash', x: blunder.bridge.rightTowerX, y: blunder.bridge.rightY, r: 28 });
    }

    // West anchor snaps once the unzipping cascade reaches the far western quarter of the span.
    if (this.bridgeSnappedAt >= 0 && this.westAnchorSnappedAt < 0) {
      const westTriggerAt =
        this.bridgeSnappedAt + B.bridgeAnchorSnapMs + Math.max(2, this.planks.length - 3) * B.bridgeCascadeStepMs;
      if (now >= westTriggerAt) {
        this.westAnchorSnappedAt = now;
        const westAnchorX = blunder.bridge.leftTowerX - 124;
        this.spray(westAnchorX, this.sim.heightAt(westAnchorX) - 12, 'rock', 6, 3);
        this.spray(blunder.bridge.leftTowerX, blunder.bridge.leftY - 120, 'wood', 6, 2);
        this.sim.emit({ type: 'bridgeCrack', x: blunder.bridge.leftTowerX, y: blunder.bridge.leftY });
      }
    }

    // Update each plank: dynamic sag, active footstep/rotted stress, neighbor loss sag, and exact-tick staged collapse!
    const headwindBlowing = this.sim.wind.phase === 'blow' && this.sim.wind.dir < 0;
    const anyNearBridge = alive.some((gr) => gr.x >= blunder.bridge.x1 - 180);
    for (const p of this.planks) {
      if (p.broken) continue;

      // Stage 2A: snap suspender ropes ahead of scheduled failure so support visibly fails before the plank drops.
      if (
        p.scheduledBreakAt >= 0 &&
        p.suspenderSnappedAt < 0 &&
        now >= p.scheduledBreakAt - B.bridgeSuspenderLeadMs
      ) {
        p.suspenderSnappedAt = now;
        this.spray(p.homeX, p.y - 38, 'wood', 3, 0);
        if (p.index % 2 === 1) {
          this.sim.emit({ type: 'corniceCrack', x: p.homeX, y: p.y - 24 });
        }
      }

      // Stage 2B: fail the plank & detach its Matter.js collider on its exact scheduled tick.
      if (p.scheduledBreakAt >= 0 && now >= p.scheduledBreakAt) {
        const isClimaxPlank = p.index === Math.floor(this.planks.length * 0.5);
        this.snapPlank(p, now, p.index % 2 === 0 && !isClimaxPlank);
        if (isClimaxPlank) {
          this.sim.emit({ type: 'bridgeCollapse', x: p.homeX, y: p.y });
        }
        continue;
      }

      let load = 0;
      for (const gr of alive) {
        if (Math.abs(gr.x - p.homeX) <= p.width * 0.58 && Math.abs(gr.y - p.y) < 48) {
          load += 1;
          const slowFactor = Math.abs(gr.body.velocity.x) < 1.35 || headwindBlowing ? 1.35 : B.bridgeWalkCrackRate;
          const rotFactor = p.rotted ? B.bridgeRottedRate : 1;
          p.cracks = Math.min(1, p.cracks + (TICK_MS / B.bridgeCrackMs) * slowFactor * rotFactor);
        }
      }
      if (bridgeGoat && Math.abs(bridgeGoat.x - p.homeX) <= p.width * 0.62 && Math.abs(bridgeGoat.body.position.y - p.y) < 54) {
        load += 1.35;
        // Bridge King only cracks planks when actively charging while a Gary is at the bridge;
        // idle patrolling shouldn't collapse the bridge while players are still in Act 1.
        if (anyNearBridge && bridgeGoat.state === 'charge') {
          p.cracks = Math.min(1, p.cracks + (TICK_MS / B.bridgeCrackMs) * 3.2 * (p.rotted ? 1.5 : 1));
        }
      }
      if (!p.splintered && p.cracks >= 0.58 && load > 0) {
        p.splintered = true;
        this.spray(p.homeX, p.y + 4, 'wood', 4, 0);
      }
      // Mid-crossing heavy stress snaps local suspenders just before the plank breaks.
      if (p.suspenderSnappedAt < 0 && p.cracks >= 0.8 && load > 0) {
        p.suspenderSnappedAt = now;
        this.spray(p.homeX, p.y - 34, 'wood', 3, 0);
        this.sim.emit({ type: 'corniceCrack', x: p.homeX, y: p.y - 20 });
      }

      // Unsupported edges (missing neighbor or snapped suspenders) sag deeper & tip toward the open void.
      const spanFrac = (p.index + 0.5) / this.planks.length;
      const midWeight = 0.2 + 0.8 * Math.sin(spanFrac * Math.PI);
      const leftMissing = p.index > 0 && this.planks[p.index - 1].broken;
      const rightMissing = p.index < this.planks.length - 1 && this.planks[p.index + 1].broken;
      const preDropFrac =
        p.scheduledBreakAt >= 0 && p.suspenderSnappedAt >= 0
          ? clamp((now - p.suspenderSnappedAt) / Math.max(1, B.bridgeSuspenderLeadMs), 0, 1)
          : 0;
      if (preDropFrac > 0) {
        p.cracks = Math.max(p.cracks, 0.45 + preDropFrac * 0.55);
      }
      const edgeSag = ((leftMissing ? 6 : 0) + (rightMissing ? 6 : 0)) * midWeight + preDropFrac * 22;
      const targetSag =
        (load * 11 +
          (p.rotted ? 5 : 0) +
          Math.sin(now * 0.005 + p.index * 0.5) * (2.0 + Math.abs(this.bridgeSway) * 4.5)) *
          midWeight +
        edgeSag;
      p.sag += (targetSag - p.sag) * (preDropFrac > 0 ? 0.45 : 0.24);
      p.y = p.baseY + p.sag;

      // Smooth structural tilt only (no high-frequency jitter on the Matter.js one-way collider).
      const edgeTilt = ((rightMissing ? 0.1 : 0) - (leftMissing ? 0.1 : 0)) * midWeight + preDropFrac * 0.26;
      const targetTilt = this.bridgeSway * 0.055 * midWeight + edgeTilt;
      p.tilt += (targetTilt - p.tilt) * (preDropFrac > 0 ? 0.45 : 0.2);
      // Keep Matter.js collider strictly locked to the visible sagging & tilting deck!
      Body.setPosition(p.body, { x: p.homeX, y: p.y + 10 });
      Body.setAngle(p.body, p.tilt);

      if (p.cracks >= 1) this.snapPlank(p, now);
    }

    // Canyon floor fatality if any Gary plummets past the bridge into the canyon rocks
    for (const gr of this.sim.garys) {
      if (
        gr.alive &&
        gr.x > blunder.bridge.x1 + 12 &&
        gr.x < blunder.bridge.x2 - 12 &&
        gr.y > blunder.bridge.floorY - 46
      ) {
        this.sim.killGary(gr.line(CAUSES.fell), 'splat', gr);
      }
    }
  }

  // ------------------------------------------------------------------ Act 3A: Lumberyard Dominoes

  private breakCraneAndDropHive(now: number) {
    if (this.craneBrokenAt >= 0) return;
    this.craneBrokenAt = now;
    const cx = blunder.lumberyard.craneX;
    const cy = this.sim.heightAt(cx);
    this.spray(cx, cy - 85, 'wood', 12, 4);
    this.spray(cx, cy - 60, 'honey', 6, 3);
    for (const hive of this.sim.hazardsOf(Beehive)) {
      if (Math.abs(hive.x - cx) < 120) {
        hive.knockDown(now, true);
      }
    }
  }

  private triggerLogStampede(now: number) {
    if (this.logChockBrokenAt >= 0) return;
    this.logChockBrokenAt = now;
    const lx = blunder.lumberyard.logPileX;
    const ly = this.sim.heightAt(lx);
    this.spray(lx, ly - 18, 'wood', 10, 5);
    this.sim.emit({ type: 'boulderSmash', x: lx, y: ly - 20, r: 26 });
    for (let i = 0; i < this.stampedeLogs.length; i++) {
      const log = this.stampedeLogs[i];
      log.x = log.previousX = lx + i * 32;
      log.y = log.previousY = this.sim.heightAt(log.x) - 18;
      log.active = true;
    }
  }

  private tickLumberyard(now: number) {
    // Check if Falling Tree #1 tipped right toward the crane
    if (this.craneBrokenAt < 0) {
      for (const tree of this.sim.hazardsOf(FallingTree)) {
        if (Math.abs(tree.x - 5560) < 40 && tree.fallDir === 1 && (tree.state === 'falling' || tree.state === 'resting')) {
          if (Math.abs(tree.angle) > 0.72) this.breakCraneAndDropHive(now);
        }
      }
    }

    // Advance bowling stampede logs -> scare/flatten Bear #2 and smash Cookhouse Shack!
    for (const log of this.stampedeLogs) {
      log.previousX = log.x;
      log.previousY = log.y;
      log.previousAngle = log.angle;
      if (!log.active) continue;
      log.x += B.logStampedeSpeed;
      log.y = this.sim.heightAt(log.x) - 18;
      log.angle += B.logStampedeSpeed * 0.055;

      for (const bear of this.sim.hazardsOf(Bear)) {
        if (!bear.scared(now) && Math.abs(bear.x - log.x) < 55) {
          bear.scare(now, log.x - 30);
          this.sim.emit({ type: 'synergy', kind: 'ricochet', x: bear.x, y: bear.body.position.y, refund: SYNERGY.ricochetRefund });
        }
      }
      if (this.cookhouseBrokenAt < 0 && log.x >= blunder.lumberyard.cookhouseX - 24) {
        this.cookhouseBrokenAt = now;
        const cy = this.sim.heightAt(blunder.lumberyard.cookhouseX);
        this.spray(blunder.lumberyard.cookhouseX, cy - 36, 'wood', 14, 6);
        this.spray(blunder.lumberyard.cookhouseX, cy - 52, 'shingle', 9, 5);
        this.sim.emit({ type: 'boulderSmash', x: blunder.lumberyard.cookhouseX, y: cy - 30, r: 30 });
      }
      if (log.x > blunder.lumberyard.cookhouseX + 200) {
        log.active = false;
        this.spray(log.x, log.y, 'wood', 6, 4);
      }
    }

    // Also break Cookhouse if Bear #2 panics through it via Bee Sabotage!
    if (this.cookhouseBrokenAt < 0) {
      for (const bear of this.sim.hazardsOf(Bear)) {
        if (Math.abs(bear.x - blunder.lumberyard.cookhouseX) < 220 && bear.scared(now)) {
          this.cookhouseBrokenAt = now;
          const cy = this.sim.heightAt(blunder.lumberyard.cookhouseX);
          this.spray(blunder.lumberyard.cookhouseX, cy - 36, 'wood', 12, 5);
          this.spray(blunder.lumberyard.cookhouseX, cy - 50, 'shingle', 8, 4);
          break;
        }
      }
    }
  }

  // ------------------------------------------------------------------ Act 3B: Cedar Log Flume

  private breakFlumeBeam(now: number) {
    if (this.flumeBeamBrokenAt >= 0) return;
    this.flumeBeamBrokenAt = now;
    const bx = blunder.flume.beamX;
    const by = flumeTroughY(bx) - 52;
    this.spray(bx, by, 'wood', 14, 3);
    this.spray(bx, by, 'spark', 6, 0);
    this.sim.emit({ type: 'boulderSmash', x: bx, y: by, r: 26 });
  }

  private tickFlume(now: number) {
    for (const g of this.sim.garys) {
      this.tickFlumeFor(g, g === this.sim.gary2 ? 2 : 1, now);
    }
  }

  /** Release Gary from the cedar flume log so he moves freely while the empty log shoots down the chute. */
  private dismountFlume(g: Sim['gary'], r: BlunderRiderState) {
    r.ride = null;
    r.flumeDismounted = true;
    r.flumeLogFree = true;
    r.flumeLogX = clamp(r.flumeLogX, blunder.flume.startX, blunder.flume.endX);
    r.flumeLogY = flumeTroughY(r.flumeLogX) - 10;
    r.flumeLogVx = Math.max(B.flumeSpeed + 0.4, g.body.velocity.x);
    r.flumeLogVy = 0.6;
  }

  private clothesline(g: Sim['gary'], now: number) {
    this.breakFlumeBeam(now);
    Body.setPosition(g.body, { x: g.x - 10, y: g.y - 18 });
    g.prevVel = { x: -1.0, y: 1.5 };
    Body.setVelocity(g.body, { x: -6.5, y: -4.8 });
    this.sim.killGary('Clotheslined by a lumber beam.', 'flung', g);
  }

  /** The chute still supports a dismounted rider: catches high-speed falls onto the one-way deck
   *  and applies the downhill water current while staying inert when Gary is underneath the trestle. */
  private landOnFlume(g: Sim['gary'], r: BlunderRiderState, now: number) {
    const { startX, endX, gapX1, gapX2, startY, endY } = blunder.flume;
    if (!g.alive || g.trap || r.ride || g.x < startX || g.x >= endX || (g.x > gapX1 && g.x < gapX2)) return;
    if (g.body.velocity.y < -0.35) return;
    const y = flumeTroughY(g.x);
    const prevY = flumeTroughY(g.previousX);
    if (g.previousFeetY > prevY + 10 || g.feetY < y - 3) return;
    const vx = Math.max(B.flumeCurrent, g.body.velocity.x);
    if (g.feetY > y) Body.setPosition(g.body, { x: g.x, y: y - GARY.radius });
    Body.setVelocity(g.body, { x: vx, y: vx * (endY - startY) / (endX - startX) });
    g.lastGroundAt = g.lastSolidAt = now;
  }

  private tickFlumeFor(g: Sim['gary'], slot: 1 | 2, now: number) {
    const r = this.riders[slot];
    r.previousFlumeLogX = r.flumeLogX;
    r.previousFlumeLogY = r.flumeLogY;
    r.previousFlumeLogAngle = r.flumeLogAngle;

    // Persistent free-running cedar log: shoots out of the spout, dives into the scooped splashdown pool, and bobs!
    if (r.flumeLogFree) {
      const sp = blunder.flume.splashPond;
      if (!r.flumeLogFloating) {
        r.flumeLogX += r.flumeLogVx;
        r.flumeLogVy += 0.36;
        r.flumeLogY += r.flumeLogVy;
        r.flumeLogAngle = clamp(Math.atan2(r.flumeLogVy, Math.max(1.5, r.flumeLogVx)), -0.35, 0.58);
        if (r.flumeLogX >= sp.x1 + 18 && r.flumeLogY >= sp.surfaceY + 6) {
          r.flumeLogFloating = true;
          r.flumeLogVy = Math.min(r.flumeLogVy * 0.42, 3.2);
          r.flumeLogVx *= 0.45;
          this.spray(r.flumeLogX, sp.surfaceY, 'water', 16, 4);
        } else if (r.flumeLogX < sp.x1 + 18) {
          const ty = flumeTroughY(r.flumeLogX) - 10;
          if (r.flumeLogX < blunder.flume.endX && r.flumeLogY > ty) {
            r.flumeLogY = ty;
            r.flumeLogVy = 0.8;
          }
        }
      } else {
        // Gentle buoyant spring bobbing & settling inside the splashdown millpond!
        const restX = clamp(r.flumeLogX + r.flumeLogVx, sp.x1 + 42, sp.x2 - 42);
        r.flumeLogX = restX;
        r.flumeLogVx *= 0.92;
        const targetY = sp.surfaceY + 4 + Math.sin(now * 0.0042) * 3.5;
        r.flumeLogVy = (r.flumeLogVy + (targetY - r.flumeLogY) * 0.08) * 0.86;
        r.flumeLogY += r.flumeLogVy;
        const targetAng = Math.sin(now * 0.0034) * 0.07;
        r.flumeLogAngle += (targetAng - r.flumeLogAngle) * 0.1;
      }
    }

    const { startX, endX, gapX1, gapX2, gapFloorY, beamX } = blunder.flume;
    if (g.alive && r.ride === null && g.x >= startX - 60 && g.x <= endX + 40) {
      if (g.x > gapX1 && g.x < gapX2 && g.y > gapFloorY - 46) {
        this.sim.killGary(g.line(CAUSES.fell), 'splat', g);
      } else if (
        this.flumeBeamBrokenAt < 0 &&
        Math.abs(g.x - beamX) < 30 &&
        Math.abs(g.y - (flumeTroughY(beamX) - 54)) < 54
      ) {
        this.clothesline(g, now);
      } else {
        this.sim.afterStep(() => this.landOnFlume(g, r, now));
      }
    }
    if (r.flumeDismounted) return;

    if (!this.flumeWarned && g.alive && g.x >= blunder.flume.startX - 200 && g.x < blunder.flume.startX) {
      this.flumeWarned = true;
      g.say('! FREE WATER SLIDE!!', 1500, 'lure');
    }

    // Mount the Cedar Log at the top of the flume chute
    if (
      r.ride !== 'flume' &&
      g.alive &&
      Math.abs(g.x - blunder.flume.startX) < 42 &&
      Math.abs(g.y - flumeTroughY(blunder.flume.startX)) < 68
    ) {
      r.ride = 'flume';
      Body.setVelocity(g.body, { x: B.flumeSpeed, y: 0.6 });
      this.spray(blunder.flume.startX, flumeTroughY(blunder.flume.startX), 'water', 10, 4);
      g.say('wheee!!', 1100, 'thanks');
    }

    if (r.ride !== 'flume') return;
    if (!g.alive) {
      r.ride = null;
      return;
    }

    if (this.sim.powers.isPointInChrono(g.x, g.y)) return;

    const inGap = g.x > blunder.flume.gapX1 + 8 && g.x < blunder.flume.gapX2 - 8;
    const troughY = flumeTroughY(g.x);
    const hopping = now < r.flumeHopUntil && g.y < troughY - 46;

    // Check if an Earth pillar or Nimbus pad bridges the Broken Trestle Gap!
    const gapBridged =
      this.sim.powers.pillars.some(
        (p) => p.phase !== 'sink' && p.h > 40 && p.x >= blunder.flume.gapX1 - 36 && p.x <= blunder.flume.gapX2 + 36,
      ) ||
      this.sim.powers.nimbuses.some(
        (n) => n.phase === 'active' && n.x >= blunder.flume.gapX1 - 45 && n.x <= blunder.flume.gapX2 + 45,
      );
    const crossingBridge =
      gapBridged && g.x >= blunder.flume.gapX1 - 60 && g.x <= blunder.flume.gapX2 + 60;

    // Dismount cleanly if Gary is launched high off the chute (e.g., Earth pillar, Nimbus, strong gust),
    // yanked back behind the flume start, or grabbed by Tether — never glue the log to him in midair!
    const tetherGrabbing = this.sim.powers.tethers.some(
      (t) => t.phase === 'latched' && t.targetKind === 'gary' && t.targetBody === g.body,
    );
    if (
      tetherGrabbing ||
      g.x < blunder.flume.startX - 48 ||
      (!crossingBridge && (g.y < troughY - 145 || (now >= r.flumeHopUntil && g.y < troughY - 105))) ||
      (!inGap && g.y > troughY + 26)
    ) {
      this.dismountFlume(g, r);
      return;
    }

    if (!inGap || gapBridged) {
      if (!hopping) {
        // Keep Gary smoothly supported along the elevated flume trough above the creek bed!
        const surfY = troughY - GARY.radius - 8;
        if (!inGap && g.y > surfY) {
          Body.setPosition(g.body, { x: g.x, y: surfY });
          Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, B.flumeSpeed), y: 0.4 });
        } else {
          Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, B.flumeSpeed), y: g.body.velocity.y });
        }
        if (gapBridged && g.x >= blunder.flume.gapX1 - 44 && g.x <= blunder.flume.gapX2 + 24) {
          const bridgePillar = this.sim.powers.pillars.find(
            (p) => p.phase !== 'sink' && p.h > 40 && p.x >= blunder.flume.gapX1 - 36 && p.x <= blunder.flume.gapX2 + 36,
          );
          const deckY = bridgePillar ? Math.min(troughY, bridgePillar.baseY - bridgePillar.h) : troughY;
          if (g.y > deckY - GARY.radius - 10) {
            Body.setPosition(g.body, { x: g.x + 2, y: deckY - GARY.radius - 12 });
            Body.setVelocity(g.body, { x: B.flumeSpeed + 1.0, y: -1.8 });
          }
        }
      }
    } else if (g.y > blunder.flume.gapFloorY - 46) {
      // Fell through unbridged broken trestle gap into rocky rapids!
      r.ride = null;
      r.flumeDismounted = true;
      this.spray(g.x, g.y, 'water', 14, 2);
      this.spray(g.x, g.y, 'wood', 8, 2);
      this.sim.killGary(g.line(CAUSES.fell), 'splat', g);
      return;
    }

    // Track log under Gary (staying down in the water trough when Gary hops or lifts above it)
    r.flumeLogX = g.x;
    r.flumeLogY = inGap ? g.y + 16 : Math.max(troughY - 14, g.y + 16);
    if (this.sim.random() < 0.35 && !inGap) {
      this.spray(r.flumeLogX - 18, r.flumeLogY + 4, 'water', 2, -2);
    }

    // Obstacle 1: Low Overhead Cross-Beam (smash with Sky Boulder or hop over with upward Gust!)
    if (this.flumeBeamBrokenAt < 0 && Math.abs(g.x - blunder.flume.beamX) < 30) {
      const beamY = flumeTroughY(blunder.flume.beamX) - 54;
      if (g.y > beamY - 18) {
        r.ride = null;
        r.flumeDismounted = true;
        r.flumeLogFree = true;
        r.flumeLogVx = Math.max(B.flumeSpeed + 1.0, g.body.velocity.x);
        r.flumeLogVy = 0.8;
        this.clothesline(g, now);
        return;
      }
    }

    // Flume mouth splashdown ski-jump! Gary launches cleanly while the cedar log dives & floats in the plunge pool!
    if (g.x >= blunder.flume.endX - 18) {
      r.ride = null;
      r.flumeDismounted = true;
      r.flumeSplashedAt = now;
      r.flumeLogFree = true;
      r.flumeLogVx = 4.6;
      r.flumeLogVy = -1.2;
      g.ignoreImpactUntil = now + 750;
      g.ecoLaunchUntil = now + 900;
      Body.setVelocity(g.body, { x: B.flumeLaunchVx, y: -B.flumeLaunchVy });
      this.spray(blunder.flume.endX, blunder.flume.endY, 'water', 18, 6);
      this.spray(blunder.flume.endX, blunder.flume.endY - 10, 'wood', 5, 4);
      this.sim.emit({ type: 'powderLand', x: blunder.flume.endX, y: blunder.flume.endY });
    }
  }

  // ------------------------------------------------------------------ Act 4B: Condemned Fire Lookout Tower

  private breakLookoutBrace(now: number) {
    if (this.lookoutBraceBrokenAt >= 0) return;
    this.lookoutBraceBrokenAt = now;
    const bx = blunder.lookout.braceX;
    const by = this.sim.heightAt(bx);
    this.spray(bx, by - 22, 'wood', 10, 4);
    this.spray(bx, by - 16, 'spark', 6, 0);
    this.sim.emit({ type: 'boulderSmash', x: bx, y: by - 20, r: 26 });
    if (this.lookoutState === 'standing' || this.lookoutState === 'groaning') {
      this.lookoutFallDir = 1;
      if (this.lookoutState === 'standing') {
        this.lookoutState = 'groaning';
        this.lookoutStateAt = now;
        this.lookoutStrikeAt = now;
      }
      this.sim.message('Brace snapped! Lookout tipping right!', 2200);
    }
  }

  private tickLookout(now: number) {
    const alive = this.sim.garys.filter((gr) => gr.alive);
    this.previousLookoutAngle = this.lookoutAngle;

    if (!this.lookoutWarned) {
      const approacher = alive.find((gr) => gr.x >= blunder.lookout.triggerX - 140 && gr.x < blunder.lookout.baseX);
      if (approacher) {
        this.lookoutWarned = true;
        approacher.say('! TALLEST TREEHOUSE!!', 1600, 'lure');
      }
    }

    if (this.lookoutState === 'standing' && alive.some((gr) => gr.x >= blunder.lookout.triggerX)) {
      this.lookoutState = 'groaning';
      this.lookoutStateAt = now;
      this.lookoutStrikeAt = now;
      this.lookoutFallDir = this.lookoutBraceBrokenAt >= 0 ? 1 : -1;
      const topY = this.sim.heightAt(blunder.lookout.baseX) - blunder.lookout.height;
      this.spray(blunder.lookout.baseX, topY, 'spark', 14, 0);
      this.spray(blunder.lookout.baseX, topY + 35, 'shingle', 8, this.lookoutFallDir * 2);
      this.sim.emit({
        type: 'lightning',
        x: blunder.lookout.baseX,
        y: topY,
        hitGary: false,
      });
    }

    const pauseAtLip = () => {
      const stopX = blunder.lookout.gorgeX1 - 18;
      for (const gr of alive) {
        if (gr.x > blunder.lookout.baseX - 82 && gr.x < blunder.lookout.gorgeX1 + 12) {
          if (gr.x > stopX) {
            Body.setPosition(gr.body, { x: stopX, y: Math.min(gr.y, this.sim.heightAt(stopX) - GARY.radius) });
          }
          Body.setVelocity(gr.body, { x: Math.min(0, gr.body.velocity.x), y: gr.body.velocity.y });
        }
      }
    };

    if (this.lookoutState === 'groaning') {
      const elapsed = now - this.lookoutStateAt;
      this.lookoutGroanProgress = clamp(elapsed / B.towerGroanMs, 0, 1);
      const shudder = Math.sin(now * 0.042) * 0.032 * this.lookoutGroanProgress;
      this.lookoutAngle = this.lookoutFallDir * (0.06 + this.lookoutGroanProgress * 0.16) + shudder;
      if (this.sim.random() < 0.22) {
        const baseY = this.sim.heightAt(blunder.lookout.baseX);
        this.spray(blunder.lookout.baseX, baseY - 260, 'shingle', 1, this.lookoutFallDir * 2);
      }
      if (elapsed >= B.towerGroanMs) {
        this.lookoutState = 'falling';
        this.lookoutStateAt = now;
        this.sim.emit({ type: 'treeFall', x: blunder.lookout.baseX, y: this.sim.heightAt(blunder.lookout.baseX), cleared: 0 });
      }
      // Pause any Gary in awe right before the cliff lip during groan & fall (regardless of tip direction!)
      // so nobody rushes past into the gorge before the tower either flattens them or bridges the gap.
      pauseAtLip();
    } else if (this.lookoutState === 'falling') {
      const u = clamp((now - this.lookoutStateAt) / B.towerFallMs, 0, 1);
      const ease = u * u;
      this.lookoutAngle = this.lookoutFallDir * (0.22 + ease * (Math.PI * 0.5 - 0.22));
      pauseAtLip();
      if (u >= 1) {
        const baseY = this.sim.heightAt(blunder.lookout.baseX);
        if (this.lookoutFallDir === 1) {
          this.lookoutState = 'bridged';
          this.lookoutBridgedAt = now;
          this.lookoutAngle = Math.PI * 0.5;
          this.setLookoutBridgeActive(true);
          this.spray(blunder.lookout.gorgeX2, baseY - 12, 'shingle', 14, 5);
          this.spray(blunder.lookout.gorgeX2 - 80, baseY - 16, 'wood', 12, 3);
          this.spray(blunder.lookout.gorgeX2, baseY - 10, 'rock', 8, 2);
          const speaker = alive.find((gr) => Math.abs(gr.x - blunder.lookout.baseX) < 380) ?? alive[0];
          if (speaker) speaker.say('free bridge!!', 1200, 'thanks');
          this.sim.emit({ type: 'boulderSmash', x: blunder.lookout.gorgeX2, y: baseY, r: 34 });
          this.sim.emit({ type: 'synergy', kind: 'ricochet', x: blunder.lookout.gorgeX2 - 140, y: baseY - 24, refund: SYNERGY.ricochetRefund });
        } else {
          this.lookoutState = 'collapsedLeft';
          this.lookoutAngle = -Math.PI * 0.5;
          this.spray(blunder.lookout.baseX - 180, baseY - 16, 'wood', 14, -4);
          this.spray(blunder.lookout.baseX - 240, baseY - 20, 'shingle', 12, -5);
          this.sim.emit({ type: 'boulderSmash', x: blunder.lookout.baseX - 180, y: baseY, r: 34 });
          for (const gr of this.sim.garys) {
            if (gr.alive && gr.x > blunder.lookout.baseX - blunder.lookout.height - 20 && gr.x < blunder.lookout.baseX + 20) {
              this.sim.killGary('Flattened by a condemned fire lookout.', 'flattened', gr);
            }
          }
        }
      }
    }

    // Gorge floor fatality if any Gary drops into Lookout Gorge unbridged
    for (const gr of this.sim.garys) {
      if (
        gr.alive &&
        gr.x > blunder.lookout.gorgeX1 + 14 &&
        gr.x < blunder.lookout.gorgeX2 - 14 &&
        gr.y > blunder.lookout.gorgeFloorY - 46
      ) {
        this.sim.killGary(gr.line(CAUSES.fell), 'splat', gr);
      }
    }
  }

  // ------------------------------------------------------------------ Act 5: Stalking Supercell & Summit Weather-Vane

  private tickSupercell(now: number) {
    const aliveOnRidge = this.sim.garys.filter(
      (gr) => gr.alive && gr.x >= blunder.supercell.startX - 80 && gr.x <= blunder.supercell.vaneTriggerX + 60,
    );
    const g =
      aliveOnRidge.length > 0
        ? aliveOnRidge.reduce((best, cur) =>
            Math.abs(cur.x - this.supercellX) < Math.abs(best.x - this.supercellX) ? cur : best,
          )
        : this.sim.gary;
    this.previousSupercellX = this.supercellX;

    if (this.supercellState === 'dissipated') {
      this.supercellRodLocked = null;
      this.supercellYielding = false;
      return;
    }

    // Activate once Gary crosses onto Thunderhead Ridge
    if (this.supercellState === 'idle') {
      this.supercellRodLocked = null;
      this.supercellYielding = false;
      if (g.alive && g.x >= blunder.supercell.startX) {
        this.supercellState = 'stalking';
        this.supercellX = this.previousSupercellX = g.x + 140;
        this.supercellNextLockAt = now + 1500;
        g.say('ooh buzzy sky!!', 1500, 'lure');
      }
      return;
    }

    // Summit Weather-Vane Finale!
    if (g.alive && g.x >= blunder.supercell.vaneTriggerX && this.vaneStruckAt < 0) {
      this.vaneStruckAt = now;
      this.supercellState = 'dissipated';
      this.supercellRodLocked = null;
      this.supercellYielding = false;
      const vx = blunder.supercell.vaneX;
      const vy = this.sim.heightAt(vx);
      this.supercellX = vx;
      this.spray(vx, vy - 70, 'spark', 18, 0);
      this.spray(vx, vy - 24, 'wood', 8, 4);
      this.sim.emit({
        type: 'lightning',
        x: vx,
        y: vy - 80,
        hitGary: false,
      });
      g.ignoreImpactUntil = now + 900;
      Body.setVelocity(g.body, { x: B.vaneLaunchVx, y: -B.vaneLaunchVy });
      g.say('wheee!!', 1400, 'thanks');
      this.sim.message('Weather-Vane Launch! Storm shattered!', 2600);
      return;
    }

    if (!g.alive) {
      this.supercellRodLocked = null;
      return;
    }

    const underStaticStorm = this.sim
      .hazardsOf(StormCloud)
      .some((s) => Math.abs(g.x - s.x) < 235);
    this.supercellYielding = underStaticStorm && this.supercellState === 'stalking';

    // Track slightly ahead of Gary (or trail higher/wider when yielding to a static StormCloud) + player Gust shove!
    const lead = this.supercellYielding ? -75 : 105;
    const desiredX = clamp(g.x + lead, blunder.supercell.startX, blunder.supercell.vaneX);
    this.supercellX = clamp(
      this.supercellX + (desiredX - this.supercellX) * 0.055 + this.supercellPushVx,
      blunder.supercell.startX - 40,
      blunder.supercell.vaneX + 40,
    );
    this.supercellPushVx *= 0.86;
    this.supercellGustRecoil *= 0.9;

    if (this.supercellState === 'stunned') {
      this.supercellRodLocked = null;
      if (now >= this.supercellStunnedUntil) {
        this.supercellState = 'stalking';
        this.supercellNextLockAt = now + 1400;
      }
      return;
    }

    if (this.supercellState === 'striking') {
      this.supercellRodLocked = null;
      if (now - this.supercellStrikeAt > 380) {
        this.supercellRodPos = null;
        this.supercellArcTarget = null;
        this.supercellState = now < this.supercellStunnedUntil ? 'stunned' : 'stalking';
      }
      return;
    }

    if (this.supercellState === 'stalking') {
      this.supercellRodLocked = null;
      if (!underStaticStorm && now >= this.supercellNextLockAt && g.x < blunder.supercell.vaneTriggerX - 80) {
        this.supercellState = 'locking';
        this.supercellLockAt = now;
        this.supercellTargetPinned = false;
        this.supercellTargetX = clamp(g.x + Math.max(70, g.body.velocity.x * 58), blunder.supercell.startX + 60, blunder.supercell.vaneTriggerX - 30);
      }
      return;
    }

    // Locking -> fire targeted bolt after supercellTelegraphMs (>= 1.48 s!)
    if (this.supercellState === 'locking') {
      // Gently track Gary during the first half of the lock UNLESS a player Gust already deflected or dodged it!
      if (!this.supercellTargetPinned && now - this.supercellLockAt < B.supercellTelegraphMs * 0.45) {
        this.supercellTargetX += (g.x + 55 - this.supercellTargetX) * 0.08;
      }
      // Live rod-catch preview so the renderer snaps a crackling tether onto an Earth pillar immediately!
      const rod = this.sim.powers.pillars
        .filter((p) => p.phase !== 'sink' && p.h > 24 && Math.abs(p.x - this.supercellTargetX) <= B.supercellRodRadius)
        .sort((a, b) => Math.abs(a.x - this.supercellTargetX) - Math.abs(b.x - this.supercellTargetX))[0];
      this.supercellRodLocked = rod ? { x: rod.x, y: rod.baseY - rod.h } : null;
      if (now - this.supercellLockAt >= B.supercellTelegraphMs) {
        this.fireSupercellBolt(now);
      }
    }
  }

  private fireSupercellBolt(now: number) {
    const tx = this.supercellTargetX;
    const ty = this.ridgeGroundY(tx);

    this.supercellState = 'striking';
    this.supercellStrikeAt = now;
    this.supercellNextLockAt = now + B.supercellPeriodMs;
    this.supercellRodPos = null;
    this.supercellArcTarget = null;

    // 1. Check Earth pillars within rod radius -> CATCH BOLT, STUN SUPERCELL, ARC CHAIN-LIGHTNING!
    const rod = this.sim.powers.pillars
      .filter((p) => p.phase !== 'sink' && p.h > 24 && Math.abs(p.x - tx) <= B.supercellRodRadius)
      .sort((a, b) => Math.abs(a.x - tx) - Math.abs(b.x - tx))[0];

    if (rod) {
      const rodTopY = rod.baseY - rod.h;
      this.supercellRodPos = { x: rod.x, y: rodTopY };
      this.supercellStunnedUntil = now + B.supercellStunMs;
      // Electrify briefly (1.6 s) so the rod crackles & arcs cleanly without trapping Gary behind a permanent wall.
      this.sim.powers.electrifyPillar(rod.body, 1600);
      this.spray(rod.x, rodTopY, 'spark', 14, 0);
      this.sim.emit({ type: 'lightning', x: rod.x, y: rodTopY, hitGary: false });
      this.sim.emit({ type: 'hazardCounter', hazard: 'storm', hazardId: -1, power: 'earth', outcome: 'rod', x: rod.x, y: rodTopY });
      this.sim.emit({ type: 'synergy', kind: 'lightningRod', x: rod.x, y: rodTopY, refund: SYNERGY.lightningRodRefund });

      // Arc chain-lightning from the electrified rod into nearby Falling Tree or Goat!
      const nearTree = this.sim.hazardsOf(FallingTree).find(
        (t) => (t.state === 'standing' || t.state === 'groaning') && Math.abs(t.x - rod.x) <= B.supercellArcRadius,
      );
      if (nearTree) {
        this.supercellArcTarget = { x: nearTree.x, y: nearTree.baseY - 70 };
        nearTree.strikeByLightning(now);
      } else {
        const nearGoat = this.sim.hazardsOf(Goat).find(
          (goat) => !goat.dazed(now) && Math.abs(goat.x - rod.x) <= B.supercellArcRadius,
        );
        if (nearGoat) {
          this.supercellArcTarget = { x: nearGoat.x, y: nearGoat.body.position.y };
          nearGoat.daze(now, 'Chain Lightning!');
        }
      }
      return;
    }

    // 2. Unprotected strike on the ground reticle (kills every Gary inside strike radius!)
    this.spray(tx, ty - 10, 'spark', 14, 0);
    this.spray(tx, ty - 8, 'rock', 6, 0);
    const victims = this.sim.garys.filter(
      (gr) => gr.alive && Math.abs(gr.x - tx) <= B.supercellStrikeRadius && Math.abs(gr.y - ty) <= 120,
    );
    this.sim.emit({ type: 'lightning', x: tx, y: ty, hitGary: victims.length > 0 });
    for (const v of victims) {
      this.sim.killGary(v.line(CAUSES.zapped), 'zapped', v);
    }
  }

  // ------------------------------------------------------------------ Debris Pool

  private tickDebris(now: number) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      if (now - d.born >= d.life) {
        this.debris.splice(i, 1);
        continue;
      }
      const drag = d.kind === 'leaf' || d.kind === 'straw' ? 0.94 : d.kind === 'spark' ? 0.92 : 0.985;
      const grav = d.kind === 'leaf' || d.kind === 'straw' ? 0.08 : d.kind === 'spark' ? 0.14 : 0.36;
      d.vx *= drag;
      d.vy = d.vy * drag + grav;
      d.x += d.vx;
      d.y += d.vy;
      d.angle += d.spin;
      const ground = this.sim.heightAt(d.x);
      if (d.y > ground - 4 && d.vy > 0 && d.kind !== 'water' && d.kind !== 'spark') {
        d.y = ground - 4;
        d.vy *= d.kind === 'apple' ? -0.45 : -0.25;
        d.vx *= 0.72;
      }
    }
  }
}

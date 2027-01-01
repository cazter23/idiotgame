import Matter from 'matter-js';
import { BLUNDER as B, GARY } from './config';
import { RollingBoulder } from './hazards';
import { blunder } from './levels/mt-blunder';
import type { Gary } from './gary';
import type { Sim, SimEvent } from './sim';
import {
  bridgeDeckY,
  flumeTroughY,
  makeBlunderRider,
  type BlunderDebris,
  type BlunderDebrisKind,
  type BlunderHost,
  type BlunderRide,
  type BlunderRiderState,
  type BridgePlank,
  type LookoutState,
  type StampedeLog,
  type SupercellState,
} from './blunder/types';
import {
  breakHoneyShed,
  createSeesawBody,
  resetApiary,
  resetSeesaw,
  tickApiary,
  tickSeesaw,
  triggerSeesawCatapult,
} from './blunder/apiary-seesaw';
import {
  breakFlumeBeam,
  breakOrchardPine,
  createFlumeDecks,
  flumeSurfaceYAt,
  gustBarrel,
  gustFlume,
  resetBarrel,
  resetFlume,
  shouldPhaseFlumeOneWay,
  tickBarrel,
  tickFlume,
} from './blunder/rides';
import {
  breakCraneAndDropHive,
  breakLookoutBrace,
  createBridgePlanks,
  createLookoutBridgeBody,
  createStampedeLogs,
  damagePlankAt,
  gustBridge,
  gustLookout,
  gustLumberyard,
  resetBridge,
  resetLookout,
  resetLumberyard,
  tickBridge,
  tickLookout,
  tickLumberyard,
  triggerLogStampede,
} from './blunder/bridge-lookout';
import {
  gustSupercell,
  resetSupercell,
  sprayDebris,
  tickDebris,
  tickSupercell,
} from './blunder/supercell';

export {
  bridgeDeckY,
  flumeTroughY,
  type BlunderDebris,
  type BlunderDebrisKind,
  type BlunderRide,
  type BlunderRiderState,
  type BridgePlank,
  type LookoutState,
  type StampedeLog,
  type SupercellState,
};

const { Body } = Matter;

/**
 * Mountain-local set-piece director for Mt. Blunder (CASE #002 · PROBATION EXTENDED).
 *
 * Uses Gary's normal Matter.js body throughout so every power (including post-unlock
 * Nimbus, Tether, and Chrono) keeps its natural targets across all 5 acts.
 */
export class BlunderRun implements BlunderHost {
  generation = 0;
  readonly riders: Record<1 | 2, BlunderRiderState> = {
    1: makeBlunderRider(),
    2: makeBlunderRider(),
  };
  /** Per-racer ride state for Double Booking (slot 1 backs all legacy top-level accessors). */
  riderFor(slot: 1 | 2): BlunderRiderState {
    return this.riders[slot];
  }
  get ride(): BlunderRide | null { return this.riders[1].ride; }
  set ride(v: BlunderRide | null) { this.riders[1].ride = v; }
  isRiding(g: Gary): boolean {
    return this.riders[g === this.sim.gary2 ? 2 : 1].ride !== null;
  }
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
  barrelWarned = false;
  pineWarned = false;

  // Act 2A: Seesaw Crag
  seesawAngle = -0.32;
  previousSeesawAngle = -0.32;
  seesawOmega = 0;
  seesawLaunchedAt = -Infinity;
  readonly seesawBody: Matter.Body;
  seesawPivotY = 0;
  seesawWarned = false;

  // Act 2B: Swaying Rope Suspension Bridge
  readonly planks: BridgePlank[];
  bridgeSnappedAt = -Infinity;
  eastAnchorSnappedAt = -Infinity;
  westAnchorSnappedAt = -Infinity;
  bridgeSway = 0;
  previousBridgeSway = 0;
  bridgeWarned = false;

  // Act 3A: Lumberyard Dominoes
  craneBrokenAt = -Infinity;
  logChockBrokenAt = -Infinity;
  cookhouseBrokenAt = -Infinity;
  readonly stampedeLogs: StampedeLog[] = createStampedeLogs();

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
  flumeWarned = false;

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
  readonly lookoutBridgeBody: Matter.Body;
  lookoutWarned = false;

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
  supercellTargetPinned = false;
  vaneStruckAt = -Infinity;

  private handledSkyRocks = new Set<number>();
  private lastCheckpointIdxBySlot: Record<1 | 2, number> = { 1: -1, 2: -1 };
  private lastCheckpointIdx = -1;
  private handlingEvent = false;

  constructor(readonly sim: Sim) {
    // Preserve exact Matter.js body creation order for determinism.
    this.planks = createBridgePlanks();
    Matter.Composite.add(sim.world, this.planks.map((p) => p.body));

    // Real physical walkable plank for the Act 2A Seesaw Crag so Gary & Goat #1 walk ON it instead of through it.
    this.seesawPivotY = sim.heightAt(blunder.seesaw.pivotX) - 20;
    this.seesawBody = createSeesawBody(this.seesawPivotY);
    Matter.Composite.add(sim.world, this.seesawBody);

    // Pre-allocated static bridge deck for the fallen Fire Lookout Tower (parked underground until bridged).
    this.lookoutBridgeBody = createLookoutBridgeBody();
    Matter.Composite.add(sim.world, this.lookoutBridgeBody);

    // Real one-way physical decks for the Cedar Log Flume (gentle entry ramp + both intact spans).
    Matter.Composite.add(sim.world, createFlumeDecks(sim));

    this.reset(sim.level.start.x);
  }

  /** Walkable top surface Y of the intact Cedar Log Flume spans at world `x`, or null over the broken gap/outside. */
  flumeSurfaceYAt(x: number): number | null {
    return flumeSurfaceYAt(this.sim, x);
  }

  /** Let Gary phase up through the Cedar Log Flume decks from the creek bed below, but not down through them. */
  shouldPhaseOneWay(g: Gary): boolean {
    return shouldPhaseFlumeOneWay(this.sim, g);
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

    // Act 1A, 1B, 2A, 2B, 3A, 3B, 4B, 5
    resetApiary(this, startX);
    resetBarrel(this, startX);
    resetSeesaw(this, startX);
    resetBridge(this, startX);
    resetLumberyard(this, startX);
    resetFlume(this, startX);
    resetLookout(this, startX);
    resetSupercell(this, startX);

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

  /** Walkable ridge height at x: stays at chasm rim/bridge topY across chasms so the Supercell & target reticle never plunge into pits! */
  ridgeGroundY(x: number): number {
    for (const ch of this.sim.level.chasms) {
      if (x >= ch.x1 - 4 && x <= ch.x2 + 4) return ch.topY;
    }
    return this.sim.heightAt(x);
  }

  spray(x: number, y: number, kind: BlunderDebrisKind, count = 8, biasVx = 0) {
    sprayDebris(this, x, y, kind, count, biasVx);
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
        breakHoneyShed(this, this.sim.now, 5);
      }
      // Act 2B: Charging Bridge King headbutt/slam cracks the plank beneath it.
      if (event.type === 'goatHit' && event.x > blunder.bridge.x1 && event.x < blunder.bridge.x2) {
        damagePlankAt(this, event.x, B.bridgeGoatCrack);
      }
      // Act 3A: Tree #1 smashing down knocks the Beehive Crane Gantry & drops Beehive #2 onto Bear #2!
      if (event.type === 'treeFall' && Math.abs(event.x - 5560) < 280 && this.craneBrokenAt < 0) {
        breakCraneAndDropHive(this, this.sim.now);
      }
    } finally {
      this.handlingEvent = false;
    }
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    gustBarrel(this, x, y, dx, dy, strength);
    gustBridge(this, x, dx, strength);
    gustLumberyard(this, x, y, dx);
    gustFlume(this, x, y, dx, dy, strength);
    gustLookout(this, x, y, dx);
    gustSupercell(this, x, y, dx, strength);
  }

  tick() {
    const now = this.sim.now;

    this.advanceCheckpoints();
    this.pollSkyBoulderImpacts(now);
    tickApiary(this, now);
    tickBarrel(this, now);
    tickSeesaw(this, now);
    tickBridge(this, now);
    tickLumberyard(this, now);
    tickFlume(this, now);
    tickLookout(this, now);
    tickSupercell(this, now);
    tickDebris(this, now);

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
        breakHoneyShed(this, now, 3);
      }

      // 1B: Sky Boulder smashes Leaning Orchard Pine
      if (
        this.orchardPineBrokenAt < 0 &&
        Math.abs(bx - blunder.barrel.pineX) < B.pineSmashRadius &&
        by >= this.sim.heightAt(blunder.barrel.pineX) - 165
      ) {
        breakOrchardPine(this, now);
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
        triggerSeesawCatapult(this, now);
      }

      // 2B: Sky Boulder snaps the Suspension Bridge plank right under impact!
      if (bx > blunder.bridge.x1 - 20 && bx < blunder.bridge.x2 + 20) {
        const deckY = bridgeDeckY(bx);
        if (by >= deckY - b.radius - 26 && by <= deckY + 80) {
          damagePlankAt(this, bx, 1.1);
          damagePlankAt(this, bx - 52, 0.45);
          damagePlankAt(this, bx + 52, 0.45);
        }
      }

      // 3A: Sky Boulder hits the Lumberyard Log-Pile Chock -> unleashes 3 bowling logs!
      if (
        this.logChockBrokenAt < 0 &&
        nearSurface &&
        Math.abs(bx - blunder.lumberyard.logPileX) < B.logChockRadius
      ) {
        triggerLogStampede(this, now);
      }

      // 3B: Sky Boulder smashes the Flume Overhead Cross-Beam!
      if (
        this.flumeBeamBrokenAt < 0 &&
        Math.abs(bx - blunder.flume.beamX) < B.flumeBeamRadius &&
        by >= flumeTroughY(blunder.flume.beamX) - 160
      ) {
        breakFlumeBeam(this, now);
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
        breakLookoutBrace(this, now);
      }
    }
  }
}

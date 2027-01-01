import Matter from 'matter-js';
import { AUDACITY, TICK_MS } from './config';
import { RollingBoulder } from './hazards';
import { audacity, type RequisitionDeskDef } from './levels/mt-audacity';
import type { SummitClimaxConfig } from './mountains';
import type { PowerKind, SpotPowerKind } from './powers';
import type { Sim, SimEvent } from './sim';
import {
  DEBRIS_COUNT,
  type AudacityBeatKind,
  type AudacityDebris,
  type AudacityDebrisKind,
  type AudacityHost,
  type AuditorMode,
  type AuditorState,
  type CutoutState,
  type GravityOfficeState,
  type GravityPhase,
  type LightBridgeState,
  type NervousSunState,
  type OfficeFurnitureState,
  type PearlyGatesState,
  type PorchFinalePhase,
  type SpireBumperState,
  type SpireDrawerState,
  type SpirePedalState,
  type SunBossMode,
  type SunPinKind,
  type VoidLureState,
} from './audacity/types';
import {
  createCutouts,
  createPearlyGatesState,
  gustCutouts,
  gustGates,
  jamGates,
  resetPearlyGates,
  updatePearlyGates,
  updateVoidLure,
  updateWalkway,
} from './audacity/pearly-gates';
import {
  createAuditorState,
  createSpireStates,
  dazeAuditor,
  gustAuditor,
  gustSpirePedals,
  onAuditorPowerUsed,
  resetAuditor,
  resetSpire,
  triggerPedal,
  updateArchiveSpire,
  updateAuditor,
} from './audacity/auditor-spire';
import {
  applyGravityOverride,
  createFurnitureStates,
  createOfficeState,
  gustOffice,
  resetOffice,
  toggleBreaker,
  updateGravityOffice,
  updateReturnVoids,
} from './audacity/gravity-office';
import {
  createLightBridges,
  createNervousSunState,
  gustSun,
  pinSun,
  resetFinaleSun,
  updateNervousSun,
} from './audacity/finale-sun';

export type {
  AudacityBeatKind,
  AudacityDebris,
  AudacityDebrisKind,
  AuditorMode,
  AuditorState,
  CutoutState,
  GravityOfficeState,
  GravityPhase,
  LightBridgeState,
  NervousSunState,
  OfficeFurnitureState,
  PearlyGatesState,
  PorchFinalePhase,
  SpireBumperState,
  SpireDrawerState,
  SpirePedalState,
  SunBossMode,
  SunPinKind,
  VoidLureState,
};

/**
 * Pure 60 Hz deterministic director for Mt. Audacity (CASE #006, Finale):
 * - Act 1: Moving queue walkway, Lost & Found Void #1, Pearly Gates crusher doors, Auditor intro
 * - Act 2: Vertical Archive Spire pinball tower (3 tiers, pressure pedals, bumpers, sliding drawers, hook rings)
 * - Act 3: Gravity Is A Privilege open-plan office (cycling gravity breaker, 12 floating furniture bodies, void holes)
 * - Act 4: The Nervous Sun boss chase (4 perches, retracting light-bridges, Shyness Cloud, all-power pins, Front Porch)
 * - Cross-cutting: Medium Auditor Rival (VOID inspections + safe FORM 27B spam suspensions), 11 Return-to-Sender Voids,
 *   and 3 opt-in Requisition Desks for mid-climb loadout swaps.
 */
export class AudacityRun implements AudacityHost {
  readonly cutouts: CutoutState[];
  readonly gates: PearlyGatesState;
  readonly auditor: AuditorState;
  readonly pedals: SpirePedalState[];
  readonly bumpers: SpireBumperState[];
  readonly drawers: SpireDrawerState[];
  readonly office: GravityOfficeState;
  readonly furniture: OfficeFurnitureState[];
  readonly sun: NervousSunState;
  readonly bridges: LightBridgeState[];
  readonly voidLure: VoidLureState;
  readonly debris: AudacityDebris[];
  /** The Front Porch finale replaces the generic sun-boop climax, so it owns its own live-tuned timings. */
  get summitConfig(): SummitClimaxConfig {
    return {
      climaxMs: AUDACITY.finaleClimaxMs,
      postBoopMs: AUDACITY.finalePostBoopMs,
      maxClimaxMs: AUDACITY.finaleMaxClimaxMs,
      customFinale: true,
    };
  }

  private debrisCursor = 0;
  private emittingSelf = false;
  lastWalkwayBarkAt = -1e9;
  lastGateBarkAt = -1e9;
  gateKnockSaid = false;
  readonly gateEscapedUntilBySlot: Record<1 | 2, number> = { 1: -1e9, 2: -1e9 };
  readonly voidLureBySlot: Record<1 | 2, { noticed: boolean; jumped: boolean }> = {
    1: { noticed: false, jumped: false },
    2: { noticed: false, jumped: false },
  };
  lastSunBarkAt = -1e9;
  lastFinaleStarAt = -1e9;
  finaleNextHopped = false;
  readonly lastPedalPressAt: number[];
  readonly lastBumperHitAt: number[];
  readonly spotCasts = new Map<SpotPowerKind, number[]>();

  constructor(readonly sim: Sim) {
    // Preserve exact Matter.js body creation order for determinism.
    this.cutouts = createCutouts();
    this.gates = createPearlyGatesState(sim);
    this.auditor = createAuditorState();

    const spire = createSpireStates();
    this.pedals = spire.pedals;
    this.lastPedalPressAt = spire.lastPedalPressAt;
    this.bumpers = spire.bumpers;
    this.lastBumperHitAt = spire.lastBumperHitAt;
    this.drawers = spire.drawers;

    this.office = createOfficeState();
    this.furniture = createFurnitureStates(sim);
    this.bridges = createLightBridges(sim);
    this.sun = createNervousSunState();
    this.voidLure = { voidDef: audacity.voids[0], noticed: false, jumped: false };

    this.debris = Array.from({ length: DEBRIS_COUNT }, () => ({
      active: false,
      kind: 'paper' as AudacityDebrisKind,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      spin: 0,
      size: 6,
      age: 0,
      life: 1,
    }));
  }

  // ------------------------------------------------------------------ camera & HUD queries

  /** True while either Gary is climbing the vertical Archive Spire (enables vertical camera bias). */
  get spire(): boolean {
    return this.sim.garys.some((gr) => gr.x >= audacity.spireSpan.x1 - 80 && gr.x <= audacity.spireSpan.x2);
  }

  /** True while either Gary is inside the Gravity Office. */
  get inOffice(): boolean {
    return this.sim.garys.some((gr) => gr.x >= audacity.officeSpan.x1 - 80 && gr.x <= audacity.officeSpan.x2 + 80);
  }

  /** True during the Act 4 Nervous Sun Boss Chase (pulls camera wider & hides far sky sun). */
  get climax(): boolean {
    return this.sim.garys.some((gr) => gr.x >= audacity.sunSpan.x1 - 120);
  }

  /** True while crossing wide void/set-piece areas that benefit from wider framing. */
  get crossing(): boolean {
    return (
      this.sim.garys.some((gr) => gr.x >= 1860 && gr.x <= 2780) ||
      this.inOffice ||
      this.climax
    );
  }

  /** Active Requisition Desk within click/interaction range of Gary, or null. */
  get deskInRange(): RequisitionDeskDef | null {
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return null;
    for (const desk of audacity.requisitionDesks) {
      if (Math.abs(g.x - desk.x) <= 230 && Math.abs(g.y - desk.y) <= 180) return desk;
    }
    return null;
  }

  /** Live, compact loadout-aware contextual hint for HUD banner (<= 24 chars so top HUD stays uncrowded). */
  get guidance(): string | null {
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return null;
    const gx = g.x;

    if (this.auditor.form27B && this.sim.now < this.auditor.form27B.until) {
      const rem = Math.ceil((this.auditor.form27B.until - this.sim.now) / 1000);
      return `VOIDED: ${this.auditor.form27B.kind.toUpperCase()} (${rem}s)`;
    }

    if (gx >= 2240 && gx <= 2720 && this.gates.state !== 'jammed') {
      return 'Jam Gates / Gust thru';
    }

    if (this.deskInRange) {
      return 'Requisition Desk [E]';
    }

    if (this.spire && gx < 5820) {
      return 'Flip Diverters → UP!';
    }

    if (this.inOffice) {
      if (this.office.phase === 'warnOn') return 'GRAVITY RETURNING!';
      if (this.office.phase === 'warnOff') return 'GRAVITY OFF SOON!';
      if (this.office.phase === 'off') return 'ZERO-G: stay on floor';
    }

    if (this.climax && this.sun.mode === 'hiding') {
      return 'Pin Sun → Light Bridge';
    }

    return null;
  }

  /** Block shrine checkpoints inside doors, voids, spire vertical shafts, office holes, and Sun bridges. */
  unsafeCheckpoint(x: number): boolean {
    if (Math.abs(x - audacity.pearlyGates.x) < 95) return true;
    for (const v of audacity.voids) {
      if (x >= v.x1 - 55 && x <= v.x2 + 55) return true;
    }
    if (x >= 3840 && x <= 4140) return true;
    if (x >= 4640 && x <= 5140) return true;
    if (x >= 5560 && x <= 5840) return true;
    // Never save a checkpoint inside a Stamp or Sun Flare landing zone
    for (const rs of this.sim.level.rubberStamps ?? []) {
      if (Math.abs(x - rs.x) < 95) return true;
    }
    for (const sf of this.sim.level.sunFlares ?? []) {
      if (Math.abs(x - sf.x) < 85) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ power hooks & events

  /** Graves must never plant inside a Return-to-Sender Void. */
  extraGravePitSpans(): readonly { x1: number; x2: number }[] {
    return audacity.voids;
  }

  /** Called from Sim.onPowerUsed() to track Auditor FORM 27B spam detection (Gust is never tracked). */
  onPowerUsed(kind: PowerKind): void {
    onAuditorPowerUsed(this, kind);
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number): void {
    const now = this.sim.now;
    gustCutouts(this, x, y, dx, strength);
    gustGates(this, x, y, strength, now);
    gustAuditor(this, x, y, strength, now);
    gustSpirePedals(this, x, y, strength, now);
    gustOffice(this, x, y, dx, dy, strength, now);
    gustSun(this, x, y, strength, now);
  }

  onEvent(event: SimEvent): void {
    if (this.emittingSelf) return;
    const now = this.sim.now;

    if (event.type === 'tetherSpawn') {
      // Snap Tether cleanly onto nearby Archive Spire hook rings or Gravity Office sprinkler rings
      const newest = this.sim.powers.tethers[this.sim.powers.tethers.length - 1];
      if (newest) {
        for (const ring of [...audacity.spireHookRings, ...audacity.sprinklerRings]) {
          if (Math.hypot(newest.x - ring.x, newest.y - ring.y) < 90) {
            newest.x = ring.x;
            newest.y = ring.y;
            break;
          }
        }
      }

      // Tether on Pearly Gates latches doors open
      const gd = audacity.pearlyGates;
      if (Math.hypot(event.x - gd.x, event.y - (gd.groundY - 115)) < 165) {
        jamGates(this, 'tether', AUDACITY.gateJamMs, now);
      }

      // Tether on Auditor yanks its clipboard & dazes it
      if (
        (this.auditor.mode === 'hover' || this.auditor.mode === 'inspect') &&
        Math.hypot(event.x - this.auditor.x, event.y - this.auditor.y) < 165
      ) {
        dazeAuditor(this, AUDACITY.auditorDazeMs * 0.8, now);
      }

      // Tether on Nervous Sun lassos the Sun itself!
      if (
        this.sun.mode !== 'porch' &&
        Math.hypot(event.x - this.sun.x, event.y - this.sun.y) < 225
      ) {
        pinSun(this, 'tether', AUDACITY.sunPinControlMs, now);
      }
    }

    if (event.type === 'pillar') {
      // Earth pillar inside Pearly Gates doorway props them open
      if (Math.abs(event.x - audacity.pearlyGates.x) <= 82) {
        jamGates(this, 'earth', AUDACITY.gateJamMs, now);
      }
      // Earth pillar under an Archive Spire Pressure Pedal flips its linked Soul-Tube!
      for (const pedal of this.pedals) {
        if (Math.abs(event.x - pedal.def.x) <= AUDACITY.spirePedalRadius) {
          triggerPedal(this, pedal, now);
        }
      }
    }

    if (event.type === 'boulderLanded') {
      // Boulder near Spire pedal or Breaker Box
      for (const pedal of this.pedals) {
        if (Math.hypot(event.x - pedal.def.x, event.y - pedal.def.y) <= AUDACITY.spirePedalRadius + 30) {
          triggerPedal(this, pedal, now);
        }
      }
      if (Math.hypot(event.x - audacity.breakerBox.x, event.y - audacity.breakerBox.y) <= 115) {
        toggleBreaker(this, now);
      }
    }
  }

  // ------------------------------------------------------------------ tick

  tick(): void {
    const now = this.sim.now;
    updateWalkway(this, now);
    updateVoidLure(this, now);
    updatePearlyGates(this, now);
    updateAuditor(this, now);
    updateArchiveSpire(this, now);
    updateGravityOffice(this, now);
    updateNervousSun(this, now);
    updateReturnVoids(this, now);
    this.updateSkyBoulderHits(now);
    this.updateDebris();
  }

  /** Counteract Matter gravity in the Act 3 Gravity Office during zero-G (called right before Engine.update). */
  applyGravityOverride(): void {
    applyGravityOverride(this);
  }

  // ------------------------------------------------------------------ Sky Boulders

  private updateSkyBoulderHits(now: number): void {
    for (const h of this.sim.hazards) {
      if (h.removed || !(h instanceof RollingBoulder) || !h.godMade) continue;
      const bx = h.body.position.x;
      const by = h.body.position.y;

      // 1) Pearly Gates hinge jam
      const gd = audacity.pearlyGates;
      if (
        Math.abs(bx - gd.x) <= 95 &&
        by >= gd.lintelY - 20 &&
        by <= gd.groundY + 10
      ) {
        jamGates(this, 'boulder', AUDACITY.gateBoulderJamMs, now);
        this.consumeSkyBoulder(h);
        continue;
      }

      // 2) Auditor bonk!
      if (
        (this.auditor.mode === 'hover' || this.auditor.mode === 'inspect') &&
        Math.hypot(bx - this.auditor.x, by - this.auditor.y) <= 82
      ) {
        dazeAuditor(this, AUDACITY.auditorDazeMs, now);
        this.consumeSkyBoulder(h);
        continue;
      }

      // 3) Archive Spire Pressure Pedals & Drawers
      let consumed = false;
      for (const pedal of this.pedals) {
        if (Math.hypot(bx - pedal.def.x, by - pedal.def.y) <= AUDACITY.spirePedalRadius) {
          triggerPedal(this, pedal, now);
          this.consumeSkyBoulder(h);
          consumed = true;
          break;
        }
      }
      if (consumed) continue;

      for (const drawer of this.drawers) {
        if (drawer.state !== 'smashed' && Math.hypot(bx - drawer.def.x, by - drawer.def.y) <= 78) {
          drawer.state = 'smashed';
          drawer.cooldownUntil = now + 6000;
          this.spawnDebris('brass', drawer.def.x, drawer.def.y, 10, 4.8);
          this.consumeSkyBoulder(h);
          consumed = true;
          break;
        }
      }
      if (consumed) continue;

      // 4) Gravity Office Breaker Box smash
      if (Math.hypot(bx - audacity.breakerBox.x, by - audacity.breakerBox.y) <= 92) {
        toggleBreaker(this, now);
        this.consumeSkyBoulder(h);
        continue;
      }

      // 5) Nervous Sun bonk!
      if (
        this.sun.mode !== 'porch' &&
        Math.abs(bx - this.sun.x) <= 130 &&
        Math.abs(by - this.sun.y) <= 118
      ) {
        pinSun(this, 'boulder', AUDACITY.sunPinBoulderMs, now);
        this.consumeSkyBoulder(h);
        continue;
      }
    }
  }

  private consumeSkyBoulder(b: RollingBoulder): void {
    if (b.removed) return;
    b.removed = true;
    Matter.Composite.remove(this.sim.world, b.body);
  }

  // ------------------------------------------------------------------ debris & reset

  spawnDebris(kind: AudacityDebrisKind, x: number, y: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const d = this.debris[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % DEBRIS_COUNT;
      const a = this.sim.random() * Math.PI * 2;
      const spd = speed * (0.45 + this.sim.random() * 0.8);
      d.active = true;
      d.kind = kind;
      d.x = x + (this.sim.random() - 0.5) * 20;
      d.y = y + (this.sim.random() - 0.5) * 20;
      d.vx = Math.cos(a) * spd;
      d.vy = Math.sin(a) * spd - 2.2;
      d.angle = this.sim.random() * Math.PI * 2;
      d.spin = (this.sim.random() - 0.5) * 0.25;
      d.size = 5 + this.sim.random() * 5;
      d.age = 0;
      d.life = 0.65 + this.sim.random() * 0.55;
    }
  }

  private updateDebris(): void {
    const dt = TICK_MS / 1000;
    for (const d of this.debris) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.active = false;
        continue;
      }
      const grav = d.kind === 'paper' || d.kind === 'cloud' ? 0.08 : 0.28;
      d.vy += grav;
      d.vx *= d.kind === 'paper' ? 0.96 : 0.985;
      d.x += d.vx;
      d.y += d.vy;
      d.angle += d.spin;
    }
  }

  emitBeat(kind: AudacityBeatKind, x: number, y: number): void {
    this.emitSelf({ type: 'audacityBeat', kind, x, y });
  }

  emitSelf(event: SimEvent): void {
    this.emittingSelf = true;
    try {
      this.sim.emit(event);
    } finally {
      this.emittingSelf = false;
    }
  }

  /** Reset all Mt. Audacity mechanisms cleanly for a respawn or warp to `startX`. */
  reset(startX: number): void {
    const now = this.sim.now;
    this.spotCasts.clear();
    this.sim.powers.clearSuspensions();

    resetPearlyGates(this, startX, now);
    resetAuditor(this, startX, now);
    resetSpire(this, now);
    resetOffice(this, now);
    resetFinaleSun(this, startX, now);

    for (const d of this.debris) d.active = false;
  }
}

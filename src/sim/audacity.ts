import Matter from 'matter-js';
import { AUDACITY, CAT, GARY, SOUL_TUBE, TICK_MS } from './config';
import { PneumaticSoulTube, RollingBoulder } from './hazards';
import {
  audacity,
  type LightBridgeDef,
  type OfficeFurnitureDef,
  type RequisitionDeskDef,
  type ReturnVoidDef,
  type SpireBumperDef,
  type SpireDrawerDef,
  type SpirePedalDef,
  type SunPerchDef,
} from './levels/mt-audacity';
import { CAUSES, LINES } from './lines';
import type { SummitClimaxConfig } from './mountains';
import type { ConstructRef, PowerKind, SpotPowerKind } from './powers';
import type { Sim, SimEvent } from './sim';

export type AudacityBeatKind =
  | 'gateTelegraph'
  | 'gateSlam'
  | 'gateJam'
  | 'auditorIntro'
  | 'auditorVoid'
  | 'auditorForm27B'
  | 'auditorDaze'
  | 'auditorBreak'
  | 'pedalPress'
  | 'bumperBoing'
  | 'drawerSlam'
  | 'gravityWarn'
  | 'gravityFlip'
  | 'breakerSmash'
  | 'sunFlinch'
  | 'sunFlee'
  | 'sunPin'
  | 'bridgeLock'
  | 'bridgeRetract'
  | 'voidReturn'
  | 'finaleStarShower'
  | 'finaleCaseClosed'
  | 'finaleMoonRise'
  | 'finaleMoonSweat';

export type AudacityDebrisKind = 'paper' | 'pearl' | 'brass' | 'ink' | 'sunspark' | 'cloud' | 'spark';

export interface AudacityDebris {
  active: boolean;
  kind: AudacityDebrisKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  age: number;
  life: number;
}

export interface CutoutState {
  readonly x: number;
  wobble: number;
  wobbleVel: number;
}

export interface PearlyGatesState {
  state: 'open' | 'telegraph' | 'closed' | 'jammed';
  /** 1 = wide open, 0 = slammed shut. */
  doorOpen: number;
  stateAt: number;
  telegraphProgress: number;
  jammedUntil: number;
  jamKind: 'none' | 'earth' | 'boulder' | 'tether' | 'gust';
  frozen: boolean;
  triggered: boolean;
  readonly blockerBody: Matter.Body;
}

export type AuditorMode = 'hidden' | 'hover' | 'inspect' | 'stamp' | 'dazed' | 'onBreak';

export interface AuditorState {
  mode: AuditorMode;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  stateAt: number;
  nextInspectAt: number;
  dazedUntil: number;
  frozen: boolean;
  inspectTarget: ConstructRef | null;
  /** World target of the active inspection (construct position or ground Violation Stamp spot). */
  inspectPos: { readonly x: number; readonly y: number } | null;
  /** True when the active inspection is a direct ground Violation Stamp rather than a construct VOID. */
  inspectIsViolation: boolean;
  inspectProgress: number;
  stampHeight: number;
  form27B: { readonly kind: SpotPowerKind; readonly until: number } | null;
  introShown: boolean;
}

export interface SpirePedalState {
  readonly def: SpirePedalDef;
  depressed: number;
  pressedUntil: number;
}

export interface SpireBumperState {
  readonly def: SpireBumperDef;
  lastHitAt: number;
}

export interface SpireDrawerState {
  readonly def: SpireDrawerDef;
  state: 'closed' | 'telegraph' | 'extended' | 'smashed';
  stateAt: number;
  extension: number;
  cooldownUntil: number;
  frozen: boolean;
}

export type GravityPhase = 'on' | 'warnOff' | 'off' | 'warnOn';

export interface GravityOfficeState {
  active: boolean;
  phase: GravityPhase;
  phaseAt: number;
  phaseDurationMs: number;
  phaseProgress: number;
  breakerFlashUntil: number;
  lastBarkAt: number;
}

export interface OfficeFurnitureState {
  readonly def: OfficeFurnitureDef;
  readonly body: Matter.Body;
  frozen: boolean;
}

export type SunBossMode = 'perched' | 'flinch' | 'flee' | 'hiding' | 'pinned' | 'porch';
export type SunPinKind = 'none' | 'gust' | 'tether' | 'chrono' | 'boulder' | 'cornered';
export type PorchFinalePhase = 'none' | 'brace' | 'blush' | 'beaming' | 'caseClosed' | 'moonSpot';

export interface LightBridgeState {
  readonly def: LightBridgeDef;
  state: 'retracted' | 'solid' | 'flicker';
  locked: boolean;
  solidUntil: number;
  retractAt: number;
  readonly body: Matter.Body;
}

export interface NervousSunState {
  mode: SunBossMode;
  perchIndex: number;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  stateAt: number;
  flinchProgress: number;
  /** 1 = full puffy Shyness Cloud covering the Sun, 0 = blown away. */
  cloudIntegrity: number;
  pinKind: SunPinKind;
  pinnedUntil: number;
  frozen: boolean;
  porchOpen: boolean;
  /** Front Porch finale phase starring the actual Nervous Sun (brace -> blush -> beaming -> caseClosed -> moonSpot). */
  porchPhase: PorchFinalePhase;
  porchPhaseAt: number;
  boopCount: number;
  /** 0..1 pop-in progress of the Auditor's golden CASE CLOSED stamp on the Front Porch. */
  caseClosedProgress: number;
  /** 0..1 rising progress of the finale Crescent Moon above the cottage roof. */
  moonProgress: number;
  /** True once Gary hops & yells for the next mountain, making the Crescent Moon break into a nervous sweat. */
  moonSweating: boolean;
}

export interface VoidLureState {
  readonly voidDef: ReturnVoidDef;
  noticed: boolean;
  jumped: boolean;
}

const DEBRIS_COUNT = 72;
const WALKWAY_BARK_COOLDOWN_MS = 4500;
const GATE_BARK_COOLDOWN_MS = 3500;
const GRAVITY_BARK_COOLDOWN_MS = 4200;

/**
 * Pure 60 Hz deterministic director for Mt. Audacity (CASE #006, Finale):
 * - Act 1: Moving queue walkway, Lost & Found Void #1, Pearly Gates crusher doors, Auditor intro
 * - Act 2: Vertical Archive Spire pinball tower (3 tiers, pressure pedals, bumpers, sliding drawers, hook rings)
 * - Act 3: Gravity Is A Privilege open-plan office (cycling gravity breaker, 12 floating furniture bodies, void holes)
 * - Act 4: The Nervous Sun boss chase (4 perches, retracting light-bridges, Shyness Cloud, all-power pins, Front Porch)
 * - Cross-cutting: Medium Auditor Rival (VOID inspections + safe FORM 27B spam suspensions), 11 Return-to-Sender Voids,
 *   and 3 opt-in Requisition Desks for mid-climb loadout swaps.
 */
export class AudacityRun {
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
  private lastWalkwayBarkAt = -1e9;
  private lastGateBarkAt = -1e9;
  private gateKnockSaid = false;
  private gateEscapedUntilBySlot: Record<1 | 2, number> = { 1: -1e9, 2: -1e9 };
  private voidLureBySlot: Record<1 | 2, { noticed: boolean; jumped: boolean }> = {
    1: { noticed: false, jumped: false },
    2: { noticed: false, jumped: false },
  };
  private lastSunBarkAt = -1e9;
  private lastFinaleStarAt = -1e9;
  private finaleNextHopped = false;
  private lastPedalPressAt: number[];
  private lastBumperHitAt: number[];
  private readonly spotCasts = new Map<SpotPowerKind, number[]>();

  constructor(private readonly sim: Sim) {
    this.cutouts = audacity.walkway.cutoutXs.map((x) => ({ x, wobble: 0, wobbleVel: 0 }));

    // Pearly Gates static door blocker (collision toggled on when slammed shut)
    const gDef = audacity.pearlyGates;
    const blockerBody = Matter.Bodies.rectangle(
      gDef.x,
      gDef.groundY - gDef.height * 0.5,
      26,
      gDef.height - 8,
      {
        isStatic: true,
        label: 'pearlyGate',
        collisionFilter: { category: CAT.default, mask: 0, group: 0 },
      },
    );
    Matter.Composite.add(sim.world, blockerBody);
    this.gates = {
      state: 'open',
      doorOpen: 1,
      stateAt: 0,
      telegraphProgress: 0,
      jammedUntil: -1e9,
      jamKind: 'none',
      frozen: false,
      triggered: false,
      blockerBody,
    };

    this.auditor = {
      mode: 'hidden',
      x: audacity.auditorIntroX + 140,
      y: 4920,
      targetX: audacity.auditorIntroX + 140,
      targetY: 4920,
      stateAt: 0,
      nextInspectAt: AUDACITY.auditorInspectMs,
      dazedUntil: -1e9,
      frozen: false,
      inspectTarget: null,
      inspectPos: null,
      inspectIsViolation: false,
      inspectProgress: 0,
      stampHeight: 0,
      form27B: null,
      introShown: false,
    };

    this.pedals = audacity.spirePedals.map((def) => ({ def, depressed: 0, pressedUntil: -1e9 }));
    this.lastPedalPressAt = audacity.spirePedals.map(() => -1e9);
    this.bumpers = audacity.spireBumpers.map((def) => ({ def, lastHitAt: -1e9 }));
    this.lastBumperHitAt = audacity.spireBumpers.map(() => -1e9);
    this.drawers = audacity.spireDrawers.map((def) => ({
      def,
      state: 'closed',
      stateAt: 0,
      extension: 0,
      cooldownUntil: -1e9,
      frozen: false,
    }));

    this.office = {
      active: false,
      phase: 'on',
      phaseAt: 0,
      phaseDurationMs: AUDACITY.officeOnMs,
      phaseProgress: 0,
      breakerFlashUntil: -1e9,
      lastBarkAt: -1e9,
    };

    this.furniture = audacity.officeFurniture.map((def) => {
      const body = Matter.Bodies.rectangle(def.x, def.deckY - def.height * 0.5, def.width, def.height, {
        density: 0.0028,
        friction: 0.65,
        frictionAir: 0.015,
        restitution: 0.15,
        label: 'officeFurniture',
        collisionFilter: {
          category: CAT.debris,
          mask: CAT.default | CAT.bridge | CAT.oneWay,
          group: 0,
        },
      });
      Matter.Composite.add(sim.world, body);
      return { def, body, frozen: false };
    });

    this.bridges = audacity.lightBridges.map((def) => {
      const dx = def.x2 - def.x1;
      const dy = def.y2 - def.y1;
      const len = Math.hypot(dx, dy) + 16;
      const angle = Math.atan2(dy, dx);
      const body = Matter.Bodies.rectangle((def.x1 + def.x2) * 0.5, (def.y1 + def.y2) * 0.5 + 8, len, 16, {
        isStatic: true,
        angle,
        friction: 0.9,
        label: 'lightBridge',
        collisionFilter: { category: CAT.bridge, mask: def.index === 0 ? 0xffffffff : 0, group: 0 },
      });
      Matter.Composite.add(sim.world, body);
      return {
        def,
        state: def.index === 0 ? 'solid' : 'retracted',
        locked: def.index === 0,
        solidUntil: def.index === 0 ? 1e12 : -1e9,
        retractAt: -1e9,
        body,
      };
    });

    const p0 = audacity.sunPerches[0];
    this.sun = {
      mode: 'perched',
      perchIndex: 0,
      x: p0.x,
      y: p0.y,
      fromX: p0.x,
      fromY: p0.y,
      stateAt: 0,
      flinchProgress: 0,
      cloudIntegrity: 0,
      pinKind: 'none',
      pinnedUntil: -1e9,
      frozen: false,
      porchOpen: false,
      porchPhase: 'none',
      porchPhaseAt: 0,
      boopCount: 0,
      caseClosedProgress: 0,
      moonProgress: 0,
      moonSweating: false,
    };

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
    if (this.sim.auditorShift) return;
    if (kind === 'gust') return;
    if (this.auditor.mode === 'hidden' || this.auditor.mode === 'onBreak' || this.auditor.mode === 'dazed' || this.auditor.frozen) {
      return;
    }
    const now = this.sim.now;
    const windowMs = AUDACITY.auditorSpamWindowMs;
    const list = this.spotCasts.get(kind) ?? [];
    list.push(now);
    while (list.length > 0 && now - list[0] > windowMs) list.shift();
    this.spotCasts.set(kind, list);

    if (list.length >= AUDACITY.auditorSpamThreshold && this.safeToIssueForm27B()) {
      const until = now + AUDACITY.auditorSuspendMs;
      this.sim.powers.suspend(kind, until);
      list.length = 0;
      this.auditor.form27B = { kind, until };
      this.spawnDebris('paper', this.auditor.x, this.auditor.y, 10, 4.5);
      this.spawnDebris('ink', this.auditor.x, this.auditor.y, 6, 3.8);
      this.emitBeat('auditorForm27B', this.auditor.x, this.auditor.y);
      this.sim.message(`FORM 27B: ${kind.toUpperCase()} suspended 5s!`, 2600);
    }
  }

  /** Medium Auditor fairness guard: never suspend a power when Gary is in imminent danger or over a void. */
  private safeToIssueForm27B(): boolean {
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return false;
    if (this.sim.inPeril) return false;
    // Never suspend while Gary is over/near any Return-to-Sender Void.
    for (const v of audacity.voids) {
      if (g.x >= v.x1 - 70 && g.x <= v.x2 + 70) return false;
    }
    // Never suspend during an active Pearly Gates telegraph or Gravity Office resume warning.
    if (this.gates.state === 'telegraph' && Math.abs(g.x - audacity.pearlyGates.x) < 240) return false;
    if (this.inOffice && this.office.phase === 'warnOn') return false;
    return true;
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number): void {
    const now = this.sim.now;

    // 1) Wobble Act 1 cardboard queue cutouts
    for (const c of this.cutouts) {
      if (Math.hypot(x - c.x, y - (audacity.walkway.y - 36)) < 150) {
        c.wobbleVel += dx * Math.min(0.45, strength * 0.06);
      }
    }

    // 2) Pearly Gates: strong gust holds them open briefly
    const gd = audacity.pearlyGates;
    if (
      Math.hypot(x - gd.x, y - (gd.groundY - gd.height * 0.5)) < 175 &&
      strength >= 2.6 &&
      !this.gates.frozen &&
      (this.gates.state === 'open' || this.gates.state === 'telegraph')
    ) {
      this.gates.state = 'jammed';
      this.gates.jamKind = 'gust';
      this.gates.jammedUntil = Math.max(this.gates.jammedUntil, now + AUDACITY.gateGustHoldMs);
      this.gates.doorOpen = 1;
      this.spawnDebris('pearl', gd.x, gd.groundY - 120, 6, 3.6);
      this.emitBeat('gateJam', gd.x, gd.groundY - 110);
    }

    // 3) Auditor counterplay: Gust blows paperwork away, interrupting any active VOID or Violation Stamp!
    if (
      (this.auditor.mode === 'hover' || this.auditor.mode === 'inspect') &&
      !this.auditor.frozen &&
      Math.hypot(x - this.auditor.x, y - this.auditor.y) < 195 &&
      strength >= 2.4
    ) {
      const wasInspect = this.auditor.mode === 'inspect';
      this.auditor.nextInspectAt = Math.max(this.auditor.nextInspectAt, now + AUDACITY.auditorPaperworkDelayMs);
      if (wasInspect) {
        this.auditor.mode = 'hover';
        this.auditor.inspectTarget = null;
        this.auditor.inspectPos = null;
        this.auditor.inspectIsViolation = false;
        this.auditor.inspectProgress = 0;
        this.auditor.stampHeight = 0;
        this.sim.powers.refund(AUDACITY.actionFaithRefund);
      }
      this.spawnDebris('paper', this.auditor.x, this.auditor.y, 12, 5.2);
      this.emitBeat('auditorDaze', this.auditor.x, this.auditor.y);
    }

    // 4) Archive Spire Pressure Pedals: strong gust presses pedal -> flips linked tube
    for (const pedal of this.pedals) {
      if (Math.hypot(x - pedal.def.x, y - (pedal.def.y - 16)) < AUDACITY.spirePedalRadius + 40 && strength >= 2.5) {
        this.triggerPedal(pedal, now);
      }
    }

    // 5) Gravity Office Breaker Box + floating furniture push
    if (Math.hypot(x - audacity.breakerBox.x, y - audacity.breakerBox.y) < 115 && strength >= 3.2) {
      this.toggleBreaker(now);
    }
    if (this.inOffice) {
      for (const f of this.furniture) {
        if (f.frozen) continue;
        const d = Math.hypot(f.body.position.x - x, f.body.position.y - y);
        if (d < 200) {
          const k = (1 - d / 200) * strength * 0.55;
          Matter.Body.setVelocity(f.body, {
            x: f.body.velocity.x + dx * k,
            y: f.body.velocity.y + dy * k,
          });
        }
      }
    }

    // 6) Nervous Sun: Gust blows away its Shyness Cloud -> pins Sun in embarrassment!
    if (
      this.sun.mode !== 'porch' &&
      this.sun.mode !== 'flee' &&
      Math.hypot(x - this.sun.x, y - this.sun.y) < 195 &&
      strength >= 2.2
    ) {
      this.sun.cloudIntegrity = 0;
      this.pinSun('gust', AUDACITY.sunPinGustMs, now);
      this.spawnDebris('cloud', this.sun.x, this.sun.y, 12, 5.4);
    }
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
        this.jamGates('tether', AUDACITY.gateJamMs, now);
      }

      // Tether on Auditor yanks its clipboard & dazes it
      if (
        (this.auditor.mode === 'hover' || this.auditor.mode === 'inspect') &&
        Math.hypot(event.x - this.auditor.x, event.y - this.auditor.y) < 165
      ) {
        this.dazeAuditor(AUDACITY.auditorDazeMs * 0.8, now);
      }

      // Tether on Nervous Sun lassos the Sun itself!
      if (
        this.sun.mode !== 'porch' &&
        Math.hypot(event.x - this.sun.x, event.y - this.sun.y) < 225
      ) {
        this.pinSun('tether', AUDACITY.sunPinControlMs, now);
      }
    }

    if (event.type === 'pillar') {
      // Earth pillar inside Pearly Gates doorway props them open
      if (Math.abs(event.x - audacity.pearlyGates.x) <= 82) {
        this.jamGates('earth', AUDACITY.gateJamMs, now);
      }
      // Earth pillar under an Archive Spire Pressure Pedal flips its linked Soul-Tube!
      for (const pedal of this.pedals) {
        if (Math.abs(event.x - pedal.def.x) <= AUDACITY.spirePedalRadius) {
          this.triggerPedal(pedal, now);
        }
      }
    }

    if (event.type === 'boulderLanded') {
      // Boulder near Spire pedal or Breaker Box
      for (const pedal of this.pedals) {
        if (Math.hypot(event.x - pedal.def.x, event.y - pedal.def.y) <= AUDACITY.spirePedalRadius + 30) {
          this.triggerPedal(pedal, now);
        }
      }
      if (Math.hypot(event.x - audacity.breakerBox.x, event.y - audacity.breakerBox.y) <= 115) {
        this.toggleBreaker(now);
      }
    }
  }

  // ------------------------------------------------------------------ tick

  tick(): void {
    const now = this.sim.now;
    this.updateWalkway(now);
    this.updateVoidLure(now);
    this.updatePearlyGates(now);
    this.updateAuditor(now);
    this.updateArchiveSpire(now);
    this.updateGravityOffice(now);
    this.updateNervousSun(now);
    this.updateReturnVoids(now);
    this.updateSkyBoulderHits(now);
    this.updateDebris();
  }

  /** Counteract Matter gravity in the Act 3 Gravity Office during zero-G (called right before Engine.update). */
  applyGravityOverride(): void {
    if (!this.office.active) return;
    if (this.office.phase !== 'off' && this.office.phase !== 'warnOn') return;
    const gy = this.sim.engine.gravity.y;
    const gs = this.sim.engine.gravity.scale;
    const scale = AUDACITY.officeGravityScale;
    for (const g of this.sim.garys) {
      if (g.alive && g.x >= audacity.officeSpan.x1 - 40 && g.x <= audacity.officeSpan.x2 + 40 && !g.body.isStatic) {
        const counter = (1 - scale) * g.body.mass * gy * gs;
        Matter.Body.applyForce(g.body, g.body.position, { x: 0, y: -counter });
        const vx = g.body.velocity.x * 0.992;
        const vy = g.body.velocity.y * 0.985 - (this.office.phase === 'off' ? 0.014 : 0);
        const spd = Math.hypot(vx, vy);
        if (spd > 9.5) {
          Matter.Body.setVelocity(g.body, { x: (vx / spd) * 9.5, y: (vy / spd) * 9.5 });
        } else {
          Matter.Body.setVelocity(g.body, { x: vx, y: vy });
        }
      }
    }
    for (const f of this.furniture) {
      if (f.frozen || f.body.isStatic) continue;
      const counter = (1 - scale) * f.body.mass * gy * gs;
      Matter.Body.applyForce(f.body, f.body.position, { x: 0, y: -counter });
      const hoverCeiling = f.def.deckY - 210;
      const lift = this.office.phase === 'off' && f.body.position.y > hoverCeiling ? -0.022 : 0;
      Matter.Body.setVelocity(f.body, {
        x: f.body.velocity.x * 0.988,
        y: Math.max(-3.6, Math.min(4.2, f.body.velocity.y * 0.985 + lift)),
      });
    }
  }

  // ------------------------------------------------------------------ Act 1

  private updateWalkway(now: number): void {
    const w = audacity.walkway;
    // Spring-damp cardboard cutouts
    for (const c of this.cutouts) {
      c.wobbleVel += -c.wobble * 0.14;
      c.wobbleVel *= 0.88;
      c.wobble += c.wobbleVel;
    }
    if (this.sim.won) return;
    for (const g of this.sim.garys) {
      if (!g.alive) continue;
      if (
        g.x >= w.x1 &&
        g.x <= w.x2 &&
        g.grounded(now) &&
        Math.abs(g.feetY - w.y) <= 22 &&
        now > g.gustYieldUntil
      ) {
        // Moving walkway pushes left unless Gary is being boosted forward by a power
        if (g.body.velocity.x > -2.2 && g.body.velocity.x < 4.5) {
          Matter.Body.setVelocity(g.body, {
            x: g.body.velocity.x - AUDACITY.walkwaySpeed * 0.24,
            y: g.body.velocity.y,
          });
        }
        if (now - this.lastWalkwayBarkAt > WALKWAY_BARK_COOLDOWN_MS && !g.target && now >= g.speech.until) {
          for (const c of this.cutouts) {
            if (Math.abs(g.x - c.x) < 60) {
              this.lastWalkwayBarkAt = now;
              c.wobbleVel += 0.16;
              g.say(g.line(LINES.queueFriends), 1400, 'babble');
              break;
            }
          }
        }
      }
    }
  }

  private updateVoidLure(now: number): void {
    const v = this.voidLure.voidDef;
    if (this.sim.won || !v.lureCoin) return;
    for (const g of this.sim.garys) {
      if (!g.alive) continue;
      const slot: 1 | 2 = g === this.sim.gary2 ? 2 : 1;
      const st = this.voidLureBySlot[slot];
      // Notice the Lost & Found coin ~190 px before the edge so fairness >= 1.8 s
      if (!st.noticed && g.x >= v.x1 - 190 && g.x < v.x1 - 10) {
        st.noticed = true;
        if (slot === 1) this.voidLure.noticed = true;
        g.say('? SHINY!!', 1400, 'notice');
      }
      if (!st.jumped && g.x >= v.x1 - 24 && g.x <= v.x1 + 14 && g.grounded(now) && now > g.gustYieldUntil) {
        st.jumped = true;
        if (slot === 1) this.voidLure.jumped = true;
        g.say(g.line(LINES.jump), 1200, 'jump');
        Matter.Body.setVelocity(g.body, { x: 3.1, y: -3.2 });
      }
    }
  }

  private updatePearlyGates(now: number): void {
    const gd = audacity.pearlyGates;
    const gate = this.gates;

    // Chrono Bubble freezes gate doors cleanly
    const frozen = this.sim.powers.isPointInChrono(gd.x, gd.groundY - 115) !== null;
    gate.frozen = frozen;

    // Earth pillar standing in the doorway continuously props them open
    if (
      this.sim.powers.pillars.some(
        (p) => p.phase !== 'sink' && Math.abs(p.x - gd.x) <= 78 && p.baseY - p.h < gd.groundY - 36,
      )
    ) {
      if (gate.state !== 'jammed') this.jamGates('earth', AUDACITY.gateJamMs, now);
      else gate.jammedUntil = Math.max(gate.jammedUntil, now + 400);
    }

    if (frozen) {
      gate.blockerBody.collisionFilter.mask = gate.state === 'closed' ? 0xffffffff : 0;
      return;
    }

    // Approach trigger: as soon as either Gary walks up to the Pearly Gates, admire them and trigger a fair 1.5 s slam!
    const nearGary = this.sim.garys.find(
      (gr) => gr.alive && gr.x >= gd.triggerX - 90 && gr.x <= gd.x + gd.halfWidth + 20 && gr.feetY > gd.lintelY + 12,
    );
    if (nearGary && now - this.lastGateBarkAt > GATE_BARK_COOLDOWN_MS && now >= nearGary.speech.until) {
      this.lastGateBarkAt = now;
      nearGary.say(nearGary.line(LINES.pearlyGates), 1400, 'lure');
    }

    if (gate.state === 'jammed') {
      gate.doorOpen = Math.min(1, gate.doorOpen + 0.14);
      gate.telegraphProgress = 0;
      this.gateKnockSaid = false;
      if (now >= gate.jammedUntil) {
        gate.state = 'open';
        gate.jamKind = 'none';
        gate.stateAt = now;
      }
    } else if (gate.state === 'open') {
      gate.doorOpen = Math.min(1, gate.doorOpen + 0.1);
      gate.telegraphProgress = 0;
      this.gateKnockSaid = false;
      const openDur = Math.max(1200, AUDACITY.gatePeriodMs - AUDACITY.gateTelegraphMs - AUDACITY.gateClosedMs);
      const reactiveTrigger =
        !gate.triggered &&
        this.sim.garys.some(
          (gr) => gr.alive && gr.x >= gd.triggerX && gr.x <= gd.x + 40 && gr.feetY > gd.lintelY + 12,
        );
      if (reactiveTrigger || (gate.triggered && now - gate.stateAt >= openDur)) {
        gate.triggered = true;
        gate.state = 'telegraph';
        gate.stateAt = now;
        this.gateKnockSaid = false;
        this.emitBeat('gateTelegraph', gd.x, gd.groundY - 120);
      }
    } else if (gate.state === 'telegraph') {
      const elapsed = now - gate.stateAt;
      const teleMs = Math.max(1400, AUDACITY.gateTelegraphMs);
      gate.telegraphProgress = Math.min(1, elapsed / teleMs);
      gate.doorOpen = 1 - gate.telegraphProgress * 0.2;
      for (const gr of this.sim.garys) {
        const slot: 1 | 2 = gr === this.sim.gary2 ? 2 : 1;
        // Release doorway stop if a god power actively intervened on this Gary (Gust, Nimbus, Tether, etc.).
        const godIntervened =
          now <= gr.gustYieldUntil ||
          now - gr.lastNimbusBounceAt <= 750 ||
          now - gr.lastTetherAt <= 750 ||
          (now - gr.lastGodTouchAt <= 360 && (Math.abs(gr.body.velocity.x) > 3.0 || !gr.grounded(now)));
        if (godIntervened) {
          this.gateEscapedUntilBySlot[slot] = Math.max(this.gateEscapedUntilBySlot[slot], now + 1100);
        }
        // Gary stops dead-center inside the Pearly Gates doorway to gawk & knock unless a player intervenes!
        if (
          gr.alive &&
          !this.sim.won &&
          now >= this.gateEscapedUntilBySlot[slot] &&
          gr.grounded(now) &&
          gr.x >= gd.x - 18 &&
          gr.x <= gd.x + 24 &&
          gr.feetY > gd.lintelY + 20
        ) {
          const dxCenter = gd.x - gr.x;
          const stopVx = Math.abs(dxCenter) > 2 ? Math.max(-1.4, Math.min(1.4, dxCenter * 0.22)) : 0;
          Matter.Body.setVelocity(gr.body, { x: stopVx, y: gr.body.velocity.y });
          gr.drive = 0;
          gr.facing = 1;
          gr.act = 'monitorWave';
          if (!this.gateKnockSaid) {
            this.gateKnockSaid = true;
            this.lastGateBarkAt = now;
            gr.say(gr.line(LINES.pearlyGatesKnock), 1400, 'lure');
          }
        }
      }
      if (elapsed >= teleMs) {
        gate.state = 'closed';
        gate.stateAt = now;
        gate.doorOpen = 0;
        gate.telegraphProgress = 0;
        this.gateKnockSaid = false;
        this.spawnDebris('pearl', gd.x, gd.groundY - 105, 10, 4.4);
        this.emitBeat('gateSlam', gd.x, gd.groundY - 105);
        // Crush check inside the slamming doorway (checks all racing Garys)
        for (const gr of this.sim.garys) {
          if (
            gr.alive &&
            !this.sim.won &&
            Math.abs(gr.x - gd.x) <= gd.halfWidth - 6 &&
            gr.feetY > gd.lintelY + 14
          ) {
            this.sim.message('APPLICATION DENIED', 2200);
            this.sim.killGary(gr.line(CAUSES.gateSlam), 'stamped', gr);
          }
        }
      }
    } else if (gate.state === 'closed') {
      gate.doorOpen = 0;
      this.gateKnockSaid = false;
      if (now - gate.stateAt >= AUDACITY.gateClosedMs) {
        gate.state = 'open';
        gate.stateAt = now;
      }
    }

    gate.blockerBody.collisionFilter.mask = gate.state === 'closed' ? 0xffffffff : 0;
  }

  private jamGates(kind: 'earth' | 'boulder' | 'tether', durationMs: number, now: number): void {
    const gd = audacity.pearlyGates;
    const wasJammed = this.gates.state === 'jammed';
    this.gates.state = 'jammed';
    this.gates.jamKind = kind;
    this.gates.jammedUntil = Math.max(this.gates.jammedUntil, now + durationMs);
    this.gates.doorOpen = 1;
    this.gates.telegraphProgress = 0;
    this.spawnDebris('pearl', gd.x, gd.groundY - 120, 8, 4.2);
    this.emitBeat('gateJam', gd.x, gd.groundY - 110);
    if (!wasJammed) {
      this.sim.powers.refund(AUDACITY.actionFaithRefund);
    }
  }

  // ------------------------------------------------------------------ The Auditor (Acts 1–3, Medium)

  private updateAuditor(now: number): void {
    const a = this.auditor;
    const aliveInSpan = this.sim.garys.filter(
      (gr) => gr.alive && gr.x >= audacity.auditorIntroX - 80 && gr.x < audacity.auditorClockOutX,
    );
    const g =
      aliveInSpan.length > 0
        ? aliveInSpan.reduce((best, cur) =>
            Math.abs(cur.x - a.x) < Math.abs(best.x - a.x) ? cur : best,
          )
        : this.sim.gary;

    // Clear expired FORM 27B display
    if (a.form27B && now >= a.form27B.until) {
      a.form27B = null;
    }

    // Activate on arrival after Pearly Gates
    if (a.mode === 'hidden') {
      if (g.x >= audacity.auditorIntroX && g.x < audacity.auditorClockOutX) {
        a.mode = 'hover';
        a.stateAt = now;
        a.nextInspectAt = now + AUDACITY.auditorInspectMs * 0.65;
        a.x = g.x + 180;
        a.y = g.y - 340;
        if (!a.introShown) {
          a.introShown = true;
          this.emitBeat('auditorIntro', a.x, a.y);
          if (g.alive) g.say(g.line(LINES.auditorUhOh), 1800, 'notice');
          this.sim.message('The Auditor has clocked in! Rotate powers to avoid FORM 27B.', 3200);
        }
      }
      return;
    }

    // Clock out cleanly at Act 4 (Solar Threshold)
    if (g.x >= audacity.auditorClockOutX && a.mode !== 'onBreak') {
      a.mode = 'onBreak';
      a.stateAt = now;
      a.inspectTarget = null;
      a.inspectPos = null;
      a.inspectIsViolation = false;
      a.inspectProgress = 0;
      a.form27B = null;
      this.sim.powers.clearSuspensions();
      this.emitBeat('auditorBreak', a.x, a.y);
      this.sim.message('The Auditor clocked out for coffee. Just you and the Sun!', 2800);
      return;
    }

    if (a.mode === 'onBreak') {
      // During the Front Porch grand finale, updateNervousSun glides the Auditor onto the porch edge.
      if (this.sim.won && this.sun.boopCount >= 1) return;
      // Float lazily upward and off to the coffee break perch
      a.x += (audacity.auditorClockOutX - 40 - a.x) * 0.03;
      a.y += (3520 - a.y) * 0.03;
      return;
    }

    // Chrono Bubble freezes the Auditor and interrupts any active VOID or Violation Stamp with a Faith refund!
    const wasFrozen = a.frozen;
    a.frozen = this.sim.powers.isPointInChrono(a.x, a.y) !== null;
    if (a.frozen) {
      if (a.mode === 'inspect') {
        a.mode = 'hover';
        a.inspectTarget = null;
        a.inspectPos = null;
        a.inspectIsViolation = false;
        a.inspectProgress = 0;
        a.stampHeight = 0;
        a.nextInspectAt = Math.max(a.nextInspectAt, now + AUDACITY.auditorPaperworkDelayMs);
        this.sim.powers.refund(AUDACITY.actionFaithRefund);
        this.emitBeat('auditorDaze', a.x, a.y);
      } else if (!wasFrozen) {
        a.nextInspectAt = Math.max(a.nextInspectAt, now + 2600);
      }
      return;
    }

    if (a.mode === 'dazed') {
      if (now >= a.dazedUntil) {
        a.mode = 'hover';
        a.stateAt = now;
        a.nextInspectAt = now + AUDACITY.auditorInspectMs * 0.8;
      }
      return;
    }

    if (a.mode === 'hover') {
      let wantX = g.x + 150;
      for (const stamp of this.sim.level.rubberStamps ?? []) {
        const dx = wantX - stamp.x;
        if (Math.abs(dx) < 125) {
          wantX = stamp.x + (dx >= 0 ? 125 : -125);
        }
      }
      a.targetX = wantX;
      a.targetY = g.y - 262 + Math.sin(now * 0.0032) * 12;
      a.x += (a.targetX - a.x) * 0.055;
      a.y += (a.targetY - a.y) * 0.055;
      a.stampHeight = 0;

      if (now >= a.nextInspectAt && g.alive && !this.sim.won) {
        const target = this.sim.powers.oldestConstruct();
        if (target && Math.abs(target.x - g.x) < 620) {
          a.mode = 'inspect';
          a.stateAt = now;
          a.inspectTarget = target;
          a.inspectPos = { x: target.x, y: target.y };
          a.inspectIsViolation = false;
          a.inspectProgress = 0;
        } else {
          // Proactively launch a direct Violation Stamp ahead of Gary's path on solid floor!
          const spot = this.findViolationSpot();
          if (spot) {
            a.mode = 'inspect';
            a.stateAt = now;
            a.inspectTarget = null;
            a.inspectPos = spot;
            a.inspectIsViolation = true;
            a.inspectProgress = 0;
          } else {
            a.nextInspectAt = now + 450;
          }
        }
      }
    } else if (a.mode === 'inspect') {
      const pos = a.inspectPos;
      if (!pos) {
        a.mode = 'hover';
        a.inspectTarget = null;
        a.inspectIsViolation = false;
        a.inspectProgress = 0;
        return;
      }
      const elapsed = now - a.stateAt;
      const teleMs = Math.max(1450, AUDACITY.auditorTelegraphMs);
      a.inspectProgress = Math.min(1, elapsed / teleMs);
      a.targetX = pos.x;
      a.targetY = pos.y - 155 - a.inspectProgress * 34;
      a.x += (a.targetX - a.x) * 0.14;
      a.y += (a.targetY - a.y) * 0.14;
      a.stampHeight = a.inspectProgress;

      // Gary slows curiously over an active Violation Stamp floor reticle unless nudged by a god power.
      if (
        a.inspectIsViolation &&
        g.alive &&
        !this.sim.won &&
        g.grounded(now) &&
        now > g.gustYieldUntil &&
        now - g.lastGodTouchAt > 360 &&
        Math.abs(g.x - pos.x) <= 34 &&
        Math.abs(g.feetY - pos.y) <= 36
      ) {
        Matter.Body.setVelocity(g.body, { x: g.body.velocity.x * 0.52, y: g.body.velocity.y });
        g.act = 'stampGawk';
      }

      if (elapsed >= teleMs) {
        a.mode = 'stamp';
        a.stateAt = now;
        a.x = pos.x;
        a.y = pos.y - 45;
        a.stampHeight = 0;
        if (a.inspectTarget) {
          const voided = this.sim.powers.voidConstruct(a.inspectTarget);
          if (voided) {
            this.spawnDebris('paper', pos.x, pos.y, 10, 4.6);
            this.spawnDebris('ink', pos.x, pos.y, 8, 4.0);
            this.emitBeat('auditorVoid', pos.x, pos.y);
          }
        } else {
          this.spawnDebris('paper', pos.x, pos.y, 12, 5.0);
          this.spawnDebris('ink', pos.x, pos.y, 10, 4.4);
          this.emitBeat('auditorVoid', pos.x, pos.y);
        }
        const hitX = a.inspectIsViolation ? 44 : 32;
        const hitY = a.inspectIsViolation ? 48 : 34;
        for (const gr of this.sim.garys) {
          const vertHit = a.inspectIsViolation
            ? Math.abs(gr.feetY - pos.y) <= hitY || Math.abs(gr.y - pos.y) <= hitY
            : Math.abs(gr.y - pos.y) <= hitY || Math.abs(gr.feetY - pos.y) <= hitY;
          if (gr.alive && !this.sim.won && !gr.inRespawnProtection(now) && Math.abs(gr.x - pos.x) <= hitX && vertHit) {
            this.sim.killGary(gr.line(CAUSES.auditorStamp), 'stamped', gr);
          }
        }
      }
    } else if (a.mode === 'stamp') {
      if (now - a.stateAt >= 460) {
        a.mode = 'hover';
        a.stateAt = now;
        a.inspectTarget = null;
        a.inspectPos = null;
        a.inspectIsViolation = false;
        a.inspectProgress = 0;
        a.nextInspectAt = now + AUDACITY.auditorInspectMs;
      }
    }
  }

  /** Pick a fair solid-floor spot ~85px ahead of Gary (never inside a void or across a cliff) for a direct Violation Stamp. */
  private findViolationSpot(): { readonly x: number; readonly y: number } | null {
    const g = this.sim.gary;
    if (!g.alive || g.trap !== null) return null;
    const minX = audacity.auditorIntroX - 80;
    const maxX = audacity.auditorClockOutX - 40;
    const dir = g.facing >= 0 ? 1 : -1;
    const offsets = [85 * dir, 50 * dir, 120 * dir, 20 * dir, 0];
    for (const dx of offsets) {
      const cx = Math.max(minX, Math.min(maxX, g.x + dx));
      if (audacity.voids.some((v) => cx >= v.x1 - 24 && cx <= v.x2 + 24)) continue;
      const cy = this.sim.terrain.heightAt(cx);
      if (Math.abs(cy - g.feetY) > 130) continue;
      return { x: cx, y: cy };
    }
    return null;
  }

  private dazeAuditor(durationMs: number, now: number): void {
    const a = this.auditor;
    const wasDazed = a.mode === 'dazed';
    a.mode = 'dazed';
    a.stateAt = now;
    a.dazedUntil = Math.max(a.dazedUntil, now + durationMs);
    a.inspectTarget = null;
    a.inspectPos = null;
    a.inspectIsViolation = false;
    a.inspectProgress = 0;
    a.stampHeight = 0;
    this.spawnDebris('paper', a.x, a.y, 14, 5.4);
    this.spawnDebris('spark', a.x, a.y, 6, 4.2);
    this.emitBeat('auditorDaze', a.x, a.y);
    if (!wasDazed) {
      this.sim.powers.refund(AUDACITY.actionFaithRefund);
    }
  }

  // ------------------------------------------------------------------ Act 2: Archive Spire

  private updateArchiveSpire(now: number): void {

    // 1) Pressure Pedals animation + Earth pillar press check
    for (const pedal of this.pedals) {
      const held = now < pedal.pressedUntil;
      pedal.depressed += ((held ? 1 : 0) - pedal.depressed) * 0.22;
      if (
        !held &&
        this.sim.powers.pillars.some(
          (p) => p.phase !== 'sink' && Math.abs(p.x - pedal.def.x) <= AUDACITY.spirePedalRadius,
        )
      ) {
        this.triggerPedal(pedal, now);
      }
    }

    // 2) Pinball Stamp Bumpers
    if (!this.sim.won) {
      for (const gr of this.sim.garys) {
        if (!gr.alive) continue;
        for (let i = 0; i < this.bumpers.length; i++) {
          const b = this.bumpers[i];
          const d = Math.hypot(gr.x - b.def.x, gr.y - b.def.y);
          if (d <= b.def.radius + GARY.radius + 4 && now - this.lastBumperHitAt[i] >= 360) {
            this.lastBumperHitAt[i] = now;
            b.lastHitAt = now;
            const kickVx = Math.max(5.4, Math.min(9.2, gr.body.velocity.x + 2.8));
            const kickVy = -AUDACITY.spireBumperKick;
            Matter.Body.setVelocity(gr.body, { x: kickVx, y: kickVy });
            gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 700);
            gr.gustYieldUntil = Math.max(gr.gustYieldUntil, now + 450);
            this.spawnDebris('brass', b.def.x, b.def.y, 8, 4.8);
            this.emitBeat('bumperBoing', b.def.x, b.def.y);
            if (now >= gr.speech.until) gr.say(gr.line(LINES.tubeWhee), 1100, 'thanks');
          }
        }
      }
    }

    // 3) Reactive Sliding Filing Drawers
    for (const d of this.drawers) {
      d.frozen = this.sim.powers.isPointInChrono(d.def.x, d.def.y) !== null;
      if (d.frozen) continue;

      if (d.state === 'smashed') {
        d.extension = Math.max(0, d.extension - 0.16);
        if (now >= d.cooldownUntil) {
          d.state = 'closed';
          d.stateAt = now;
        }
        continue;
      }

      if (d.state === 'closed') {
        d.extension = Math.max(0, d.extension - 0.12);
        if (
          now >= d.cooldownUntil &&
          this.sim.garys.some(
            (gr) => gr.alive && Math.abs(gr.x - d.def.x) < 145 && Math.abs(gr.y - d.def.y) < 62,
          )
        ) {
          d.state = 'telegraph';
          d.stateAt = now;
        }
      } else if (d.state === 'telegraph') {
        d.extension = 0.12 * Math.sin((now - d.stateAt) * 0.05) + 0.12;
        if (now - d.stateAt >= 480) {
          d.state = 'extended';
          d.stateAt = now;
          this.emitBeat('drawerSlam', d.def.x, d.def.y);
          this.spawnDebris('paper', d.def.x + d.def.dir * 34, d.def.y, 6, 3.8);
        }
      } else if (d.state === 'extended') {
        d.extension = Math.min(1, d.extension + 0.28);
        const tipX = d.def.x + d.def.dir * (d.extension * AUDACITY.spireDrawerReach);
        const hit =
          !this.sim.won &&
          this.sim.garys.find(
            (gr) =>
              gr.alive &&
              Math.abs(gr.x - tipX) < 42 &&
              Math.abs(gr.y - d.def.y) < 34 &&
              now > gr.gustYieldUntil,
          );
        if (hit) {
          Matter.Body.setVelocity(hit.body, { x: d.def.dir * 4.4, y: -3.6 });
          hit.gustYieldUntil = Math.max(hit.gustYieldUntil, now + 380);
          hit.ignoreImpactUntil = Math.max(hit.ignoreImpactUntil, now + 400);
          d.cooldownUntil = now + 2600;
          d.state = 'closed';
        }
        if (now - d.stateAt >= 1200) {
          d.state = 'closed';
          d.cooldownUntil = now + 2200;
        }
      }
    }
  }

  private triggerPedal(pedal: SpirePedalState, now: number): void {
    const idx = pedal.def.index;
    const tubes = this.sim.hazardsOf(PneumaticSoulTube);
    const tube = tubes[pedal.def.tubeIndex];
    const freshlyPressed = now - this.lastPedalPressAt[idx] >= 900;
    this.lastPedalPressAt[idx] = now;
    pedal.pressedUntil = now + 2400;
    pedal.depressed = 1;
    if (tube) {
      const wasReject = tube.route !== 'express';
      tube.route = 'express';
      tube.diverterRemainingMs = SOUL_TUBE.diverterHoldMs;
      if (wasReject || freshlyPressed) {
        this.emitSelf({ type: 'tubeFlip', x: tube.diverter.x, y: tube.diverter.y, route: 'express' });
        this.emitBeat('pedalPress', pedal.def.x, pedal.def.y);
        this.spawnDebris('brass', pedal.def.x, pedal.def.y - 12, 8, 4.0);
        if (wasReject) this.sim.powers.refund(AUDACITY.actionFaithRefund);
      }
    }
  }

  // ------------------------------------------------------------------ Act 3: Gravity Office

  private updateGravityOffice(now: number): void {
    const o = this.office;
    const insideGary = this.sim.garys.find(
      (gr) => gr.alive && gr.x >= audacity.officeSpan.x1 - 40 && gr.x <= audacity.officeSpan.x2 + 40,
    );
    const g = insideGary ?? this.sim.gary;
    const inside = Boolean(insideGary);
    o.active = inside;

    if (!inside) {
      o.phase = 'on';
      o.phaseAt = now;
      o.phaseDurationMs = AUDACITY.officeOnMs;
      o.phaseProgress = 0;
      return;
    }

    const elapsed = now - o.phaseAt;
    o.phaseProgress = Math.min(1, elapsed / Math.max(1, o.phaseDurationMs));

    if (elapsed >= o.phaseDurationMs) {
      if (o.phase === 'on') {
        o.phase = 'warnOff';
        o.phaseDurationMs = Math.max(1200, AUDACITY.officeWarnMs);
        this.emitBeat('gravityWarn', g.x, g.y - 80);
      } else if (o.phase === 'warnOff') {
        o.phase = 'off';
        o.phaseDurationMs = AUDACITY.officeOffMs;
        this.emitBeat('gravityFlip', g.x, g.y - 60);
        // Kick furniture gently upward so the zero-G office immediately comes alive
        for (const f of this.furniture) {
          if (!f.frozen) {
            Matter.Body.setVelocity(f.body, {
              x: (this.sim.random() - 0.5) * 1.4,
              y: -(1.4 + this.sim.random() * 1.5),
            });
            Matter.Body.setAngularVelocity(f.body, (this.sim.random() - 0.5) * 0.04);
          }
        }
        if (g.alive && now - o.lastBarkAt > GRAVITY_BARK_COOLDOWN_MS && now >= g.speech.until) {
          o.lastBarkAt = now;
          g.say(g.line(this.sim.chatter() < 0.5 ? LINES.flyingDesk : LINES.freeWater), 1500, 'babble');
        }
      } else if (o.phase === 'off') {
        o.phase = 'warnOn';
        o.phaseDurationMs = Math.max(1200, AUDACITY.officeWarnMs);
        this.emitBeat('gravityWarn', g.x, g.y - 80);
      } else {
        o.phase = 'on';
        o.phaseDurationMs = AUDACITY.officeOnMs;
        this.emitBeat('gravityFlip', g.x, g.y - 60);
      }
      o.phaseAt = now;
      o.phaseProgress = 0;
    }

    if (g.alive && (o.phase === 'off' || o.phase === 'warnOn')) {
      g.inZeroG = true;
      g.act = 'zeroGFloat';
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
    }

    // Update furniture: Chrono freeze, floor clamping, and falling-desk crush check when gravity resumes
    for (const f of this.furniture) {
      const bubble = this.sim.powers.isPointInChrono(f.body.position.x, f.body.position.y);
      if (bubble) {
        if (!f.frozen) {
          f.frozen = true;
          this.sim.powers.freezeBodyInChrono(bubble, f.body, null);
        }
        continue;
      } else if (f.frozen && !this.sim.powers.isBodyChronoFrozen(f.body)) {
        f.frozen = false;
      }

      // Clamp furniture horizontally to its island span so desks don't vanish into voids
      const px = f.body.position.x;
      const py = f.body.position.y;
      const minX = f.def.floorMinX + f.def.width * 0.5;
      const maxX = f.def.floorMaxX - f.def.width * 0.5;
      const maxY = f.def.deckY - f.def.height * 0.5;
      if (px < minX || px > maxX || py > maxY + 4) {
        Matter.Body.setPosition(f.body, {
          x: Math.max(minX, Math.min(maxX, px)),
          y: Math.min(maxY, py),
        });
        if (px < minX || px > maxX) {
          Matter.Body.setVelocity(f.body, { x: -f.body.velocity.x * 0.4, y: f.body.velocity.y });
        }
      }

      // Falling furniture crush check when gravity snaps ON (after 1.5 s warnOn klaxon!)
      for (const gr of this.sim.garys) {
        if (
          gr.alive &&
          !this.sim.won &&
          o.phase === 'on' &&
          f.body.velocity.y > 3.8 &&
          py < gr.y - 8 &&
          Math.abs(px - gr.x) < f.def.width * 0.5 + GARY.radius * 0.6 &&
          Math.abs(py - gr.y) < f.def.height * 0.5 + GARY.radius + 4
        ) {
          this.sim.killGary(gr.line(CAUSES.furnitureDrop), 'flattened', gr);
        }
      }
    }
  }

  private toggleBreaker(now: number): void {
    const o = this.office;
    const g = this.sim.gary;
    if (now < o.breakerFlashUntil) return;
    o.breakerFlashUntil = now + 900;
    this.spawnDebris('spark', audacity.breakerBox.x, audacity.breakerBox.y, 12, 5.2);
    this.emitBeat('breakerSmash', audacity.breakerBox.x, audacity.breakerBox.y);
    this.sim.powers.refund(AUDACITY.actionFaithRefund);

    const overVoid = audacity.voids.some((v) => g.x >= v.x1 - 30 && g.x <= v.x2 + 30);
    if (o.phase === 'on' || o.phase === 'warnOff') {
      o.phase = 'off';
      o.phaseAt = now;
      o.phaseDurationMs = AUDACITY.officeOffMs + AUDACITY.officeBreakerForceMs;
      this.emitBeat('gravityFlip', audacity.breakerBox.x, audacity.breakerBox.y);
    } else if (overVoid) {
      // Extend low-G so Gary glides safely to the island!
      o.phase = 'off';
      o.phaseAt = now;
      o.phaseDurationMs = AUDACITY.officeBreakerForceMs;
    } else {
      // Snap gravity back ON safely over solid ground
      o.phase = 'on';
      o.phaseAt = now;
      o.phaseDurationMs = AUDACITY.officeOnMs;
      this.emitBeat('gravityFlip', audacity.breakerBox.x, audacity.breakerBox.y);
    }
  }

  // ------------------------------------------------------------------ Act 4: Nervous Sun Boss Chase

  private updateNervousSun(now: number): void {
    const s = this.sun;
    const alive = this.sim.garys.filter((gr) => gr.alive);
    const g =
      alive.length > 0
        ? alive.reduce((best, cur) => (cur.x > best.x ? cur : best), alive[0])
        : this.sim.gary;
    const perches = audacity.sunPerches;

    // 1) Update Light-Bridges (retract timers & permanent lock-on-cross)
    for (const b of this.bridges) {
      if (!b.locked && g.alive && g.x >= b.def.x2 - 14) {
        b.locked = true;
        b.state = 'solid';
        b.solidUntil = 1e12;
      }
      if (b.locked) {
        b.state = 'solid';
      } else if (b.state === 'solid') {
        if (now >= b.solidUntil - AUDACITY.bridgeRetractTelegraphMs) {
          b.state = 'flicker';
          b.retractAt = b.solidUntil;
          this.emitBeat('bridgeRetract', (b.def.x1 + b.def.x2) * 0.5, b.def.y1);
        }
      } else if (b.state === 'flicker') {
        if (now >= b.retractAt) {
          b.state = 'retracted';
        }
      }
      b.body.collisionFilter.mask = b.state === 'retracted' ? 0 : 0xffffffff;
    }

    if (this.sim.won || s.mode === 'porch') {
      s.mode = 'porch';
      s.porchOpen = true;
      s.cloudIntegrity = Math.max(0, s.cloudIntegrity - 0.08);
      if (this.sim.won) {
        if (s.porchPhase === 'none') {
          s.porchPhase = 'brace';
          s.porchPhaseAt = now;
          this.lastFinaleStarAt = -1e9;
          this.finaleNextHopped = false;
        }
        if (this.sim.summitBoopCount > s.boopCount) {
          s.boopCount = this.sim.summitBoopCount;
          if (s.porchPhase === 'brace') {
            s.porchPhase = 'blush';
            s.porchPhaseAt = now;
          }
          this.spawnDebris('sunspark', s.x, s.y, 20, 6.8);
          this.spawnDebris('brass', s.x, s.y, 12, 5.4);
        }
        if (s.porchPhase === 'blush' && now - s.porchPhaseAt >= 900) {
          s.porchPhase = 'beaming';
          s.porchPhaseAt = now;
          this.lastFinaleStarAt = now;
          this.emitBeat('finaleStarShower', s.x, s.y);
          this.spawnDebris('brass', s.x, s.y - 20, 14, 6.2);
          this.spawnDebris('sunspark', s.x, s.y - 20, 14, 5.8);
          if (g.alive) g.say(g.line(LINES.finaleStars), 1800, 'win');
        } else if (s.porchPhase === 'beaming' && now - s.porchPhaseAt >= 1500) {
          s.porchPhase = 'caseClosed';
          s.porchPhaseAt = now;
          this.emitBeat('finaleCaseClosed', this.auditor.x, this.auditor.y);
          this.spawnDebris('brass', this.auditor.x, this.auditor.y, 14, 5.6);
          this.spawnDebris('sunspark', this.auditor.x, this.auditor.y, 10, 5.0);
        } else if (s.porchPhase === 'caseClosed' && now - s.porchPhaseAt >= 1500) {
          s.porchPhase = 'moonSpot';
          s.porchPhaseAt = now;
          this.emitBeat('finaleMoonRise', 14960, 2940);
          if (g.alive) {
            g.facing = 1;
            g.say(g.line(LINES.finaleMoon), 1800, 'win');
          }
        }

        // Ramp golden CASE CLOSED seal progress cleanly from 0 -> 1 once stamped on the porch.
        if (s.porchPhase === 'caseClosed' || s.porchPhase === 'moonSpot') {
          s.caseClosedProgress = Math.min(1, s.caseClosedProgress + TICK_MS / 650);
        }

        // Continuous celebratory lifetime-supply Gold Star fountain once the Sun beams!
        if (
          (s.porchPhase === 'beaming' || s.porchPhase === 'caseClosed' || s.porchPhase === 'moonSpot') &&
          now - this.lastFinaleStarAt >= 260
        ) {
          this.lastFinaleStarAt = now;
          this.spawnDebris('brass', s.x + (this.sim.random() - 0.5) * 90, s.y - 18, 4, 5.6);
          this.spawnDebris('sunspark', s.x + (this.sim.random() - 0.5) * 120, s.y - 24, 3, 5.0);
        }

        // Giant 3D Crescent Moon rises majestically during moonSpot, followed by Gary's eager parting hop & Moon sweat!
        if (s.porchPhase === 'moonSpot') {
          s.moonProgress = Math.min(1, s.moonProgress + TICK_MS / 1800);
          if (!this.finaleNextHopped && now - s.porchPhaseAt >= 1350) {
            this.finaleNextHopped = true;
            s.moonSweating = true;
            this.emitBeat('finaleMoonSweat', 14960, 2940);
            if (g.alive) {
              g.facing = 1;
              g.say(g.line(LINES.finaleNext), 2600, 'win');
              if (g.grounded(now)) {
                Matter.Body.setVelocity(g.body, { x: 2.2, y: -8.6 });
                this.emitSelf({ type: 'garyCue', kind: 'hop', x: g.x, y: g.y });
              }
            }
          }
        }

        // Fly the off-duty Auditor smoothly onto the left porch edge with his coffee cup to applaud the finale!
        if (s.boopCount >= 1) {
          this.auditor.mode = 'onBreak';
          if (this.auditor.x < 14100) {
            this.auditor.x = 14140;
            this.auditor.y = 3050;
          }
          this.auditor.x += (14405 - this.auditor.x) * 0.06;
          this.auditor.y += (3160 + Math.sin(now * 0.004) * 10 - this.auditor.y) * 0.06;
        }

        // Hover right at the Front Porch boop target so Gary literally high-fives the Nervous Sun itself!
        const targetX = this.sim.level.summitX + 36;
        const targetY = this.sim.terrain.heightAt(this.sim.level.summitX) - 208 + Math.sin(now * 0.0035) * 10;
        s.x += (targetX - s.x) * 0.08;
        s.y += (targetY - s.y) * 0.08;
      } else {
        const last = perches[perches.length - 1];
        s.x += (last.x - s.x) * 0.08;
        s.y += (last.y + Math.sin(now * 0.003) * 14 - s.y) * 0.08;
      }
      return;
    }

    // Chrono Bubble freezes & pins the Sun!
    const chrono = this.sim.powers.isPointInChrono(s.x, s.y);
    s.frozen = chrono !== null;
    if (chrono && s.mode !== 'pinned') {
      this.pinSun('chrono', AUDACITY.sunPinControlMs, now);
    }

    // Nimbus / Earth Cornering Ledge check on the deck right before the Sun's hiding perch!
    if (g.alive && (s.mode === 'hiding' || s.mode === 'perched') && s.perchIndex >= 1) {
      const prevPerch = perches[s.perchIndex - 1];
      const ledge = prevPerch.cornerLedge;
      if (
        ledge &&
        g.x >= ledge.x1 - 24 &&
        g.x <= ledge.x2 + 24 &&
        g.feetY <= ledge.y + 20
      ) {
        this.pinSun('cornered', AUDACITY.sunPinControlMs, now);
      }
    }

    if (s.mode === 'perched') {
      const p = perches[s.perchIndex];
      s.x = p.x;
      s.y = p.y + Math.sin(now * 0.0035) * 14;
      s.flinchProgress = 0;

      if (g.alive && s.perchIndex < perches.length - 1 && g.x >= p.triggerX) {
        s.mode = 'flinch';
        s.stateAt = now;
        this.emitBeat('sunFlinch', s.x, s.y);
        if (now - this.lastSunBarkAt > 3000) {
          this.lastSunBarkAt = now;
          g.say(g.line(LINES.sunHug), 1400, 'lure');
        }
      }
    } else if (s.mode === 'flinch') {
      if (s.frozen) return;
      const elapsed = now - s.stateAt;
      const flinchMs = Math.max(1200, AUDACITY.sunFlinchMs);
      s.flinchProgress = Math.min(1, elapsed / flinchMs);
      const p = perches[s.perchIndex];
      s.x = p.x + Math.sin(now * 0.06) * 7;
      s.y = p.y - s.flinchProgress * 22;

      if (elapsed >= flinchMs) {
        s.mode = 'flee';
        s.stateAt = now;
        s.fromX = s.x;
        s.fromY = s.y;
        s.perchIndex = Math.min(perches.length - 1, s.perchIndex + 1);
        this.emitBeat('sunFlee', s.x, s.y);
        this.spawnDebris('sunspark', s.x, s.y, 12, 5.0);
        if (g.alive && now >= g.speech.until) {
          g.say(g.line(LINES.sunRunsAway), 1500, 'aww');
        }
      }
    } else if (s.mode === 'flee') {
      const dest: SunPerchDef = perches[s.perchIndex];
      const dist = Math.hypot(dest.x - s.fromX, dest.y - s.fromY);
      const durMs = Math.max(450, (dist / Math.max(200, AUDACITY.sunFleeSpeed)) * 1000);
      const t = Math.min(1, (now - s.stateAt) / durMs);
      const ease = 1 - Math.pow(1 - t, 3);
      s.x = s.fromX + (dest.x - s.fromX) * ease;
      s.y = s.fromY + (dest.y - s.fromY) * ease - Math.sin(t * Math.PI) * 90;
      if (t >= 1) {
        s.mode = 'hiding';
        s.stateAt = now;
        s.x = dest.x;
        s.y = dest.y;
        s.cloudIntegrity = 1;
      }
    } else if (s.mode === 'hiding') {
      const p = perches[s.perchIndex];
      // Peek nervously leftward toward the bridge lip so the Boss stays visibly on-screen while remaining safe for Tether/Boulder!
      const peekMinX = p.x - 320;
      const wantX = Math.min(p.x, Math.max(g.x + 340, peekMinX));
      s.x += (wantX - s.x) * 0.08 + Math.sin(now * 0.004) * 0.6;
      s.y = p.y + Math.sin(now * 0.005) * 8;
      s.cloudIntegrity = Math.min(1, s.cloudIntegrity + 0.02);
      // If a speedrunner vaults the retracted bridge onto this perch deck without pinning first, the Sun panics and flees ahead!
      if (g.alive && s.perchIndex < perches.length - 1 && g.x >= p.deckX1) {
        s.mode = 'flinch';
        s.stateAt = now;
        s.cloudIntegrity = 0;
        this.emitBeat('sunFlinch', s.x, s.y);
      }
    } else if (s.mode === 'pinned') {
      const p = perches[s.perchIndex];
      s.x = p.x + (s.pinKind === 'boulder' ? Math.sin(now * 0.04) * 5 : 0);
      s.y = p.y;
      const garyArrived =
        g.alive &&
        s.perchIndex < perches.length - 1 &&
        Boolean(this.bridges[s.perchIndex]?.locked) &&
        g.x >= p.triggerX;
      if (now >= s.pinnedUntil || garyArrived) {
        if (s.perchIndex >= perches.length - 1) {
          s.mode = 'porch';
          s.porchOpen = true;
        } else if (garyArrived) {
          // Gary just reached the Sun's perch deck — it panics and immediately flinches to flee ahead!
          s.mode = 'flinch';
          s.pinKind = 'none';
          s.stateAt = now;
          this.emitBeat('sunFlinch', s.x, s.y);
          if (now - this.lastSunBarkAt > 3000) {
            this.lastSunBarkAt = now;
            g.say(g.line(LINES.sunHug), 1400, 'lure');
          }
        } else {
          const bridge = this.bridges[s.perchIndex];
          s.mode = bridge?.locked ? 'perched' : 'hiding';
          s.pinKind = 'none';
          s.stateAt = now;
        }
      }
    }
  }

  private pinSun(kind: SunPinKind, durationMs: number, now: number): void {
    const s = this.sun;
    const wasPinned = s.mode === 'pinned' || s.mode === 'porch';
    s.pinKind = kind;
    s.pinnedUntil = Math.max(s.pinnedUntil, now + durationMs);
    if (kind === 'gust') s.cloudIntegrity = 0;

    // Unlock the Light-Bridge leading onto the Sun's current perch!
    const bridge = this.bridges[s.perchIndex];
    if (bridge) {
      bridge.state = 'solid';
      bridge.solidUntil = Math.max(bridge.solidUntil, now + 9500);
      bridge.body.collisionFilter.mask = 0xffffffff;
      this.emitBeat('bridgeLock', (bridge.def.x1 + bridge.def.x2) * 0.5, bridge.def.y1);
    }

    if (s.perchIndex >= audacity.sunPerches.length - 1) {
      s.mode = 'porch';
      s.porchOpen = true;
      if (bridge) {
        bridge.locked = true;
        bridge.solidUntil = 1e12;
      }
      this.sim.message('The Sun surrendered! Run onto its Front Porch!', 2800);
    } else {
      s.mode = 'pinned';
      s.stateAt = now;
    }

    this.spawnDebris('sunspark', s.x, s.y, 14, 5.2);
    this.emitBeat('sunPin', s.x, s.y);
    if (!wasPinned) {
      this.sim.powers.refund(AUDACITY.actionFaithRefund);
    }
  }

  // ------------------------------------------------------------------ Return-to-Sender Voids & Boulders

  private updateReturnVoids(now: number): void {
    if (this.sim.won) return;
    for (const g of this.sim.garys) {
      if (!g.alive) continue;
      // Never void-kill while zipping inside a Pneumatic Soul-Tube
      if (g.trap?.kind === 'tubeSuction') continue;
      for (const v of audacity.voids) {
        if (g.x > v.x1 + 6 && g.x < v.x2 - 6 && g.y > v.deckY + AUDACITY.voidKillDepth) {
          const blamed = now - g.lastGodTouchAt < GARY.blameMs;
          this.emitBeat('voidReturn', g.x, v.deckY);
          this.sim.killGary(g.line(blamed ? CAUSES.yours.returned : CAUSES.returned), 'returned', g);
          break;
        }
      }
    }
  }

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
        this.jamGates('boulder', AUDACITY.gateBoulderJamMs, now);
        this.consumeSkyBoulder(h);
        continue;
      }

      // 2) Auditor bonk!
      if (
        (this.auditor.mode === 'hover' || this.auditor.mode === 'inspect') &&
        Math.hypot(bx - this.auditor.x, by - this.auditor.y) <= 82
      ) {
        this.dazeAuditor(AUDACITY.auditorDazeMs, now);
        this.consumeSkyBoulder(h);
        continue;
      }

      // 3) Archive Spire Pressure Pedals & Drawers
      let consumed = false;
      for (const pedal of this.pedals) {
        if (Math.hypot(bx - pedal.def.x, by - pedal.def.y) <= AUDACITY.spirePedalRadius) {
          this.triggerPedal(pedal, now);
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
        this.toggleBreaker(now);
        this.consumeSkyBoulder(h);
        continue;
      }

      // 5) Nervous Sun bonk!
      if (
        this.sun.mode !== 'porch' &&
        Math.abs(bx - this.sun.x) <= 130 &&
        Math.abs(by - this.sun.y) <= 118
      ) {
        this.pinSun('boulder', AUDACITY.sunPinBoulderMs, now);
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

  private spawnDebris(kind: AudacityDebrisKind, x: number, y: number, count: number, speed: number): void {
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

  private emitBeat(kind: AudacityBeatKind, x: number, y: number): void {
    this.emitSelf({ type: 'audacityBeat', kind, x, y });
  }

  private emitSelf(event: SimEvent): void {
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

    for (const c of this.cutouts) {
      c.wobble = 0;
      c.wobbleVel = 0;
    }

    const pastVoidLure = startX > this.voidLure.voidDef.x1;
    this.voidLure.noticed = pastVoidLure;
    this.voidLure.jumped = pastVoidLure;
    this.voidLureBySlot[1] = { noticed: pastVoidLure, jumped: pastVoidLure };
    this.voidLureBySlot[2] = { noticed: pastVoidLure, jumped: pastVoidLure };

    this.gates.state = 'open';
    this.gates.doorOpen = 1;
    this.gates.stateAt = now;
    this.gates.telegraphProgress = 0;
    this.gates.jammedUntil = -1e9;
    this.gates.jamKind = 'none';
    this.gates.frozen = false;
    this.gates.triggered = false;
    this.gates.blockerBody.collisionFilter.mask = 0;
    this.gateKnockSaid = false;
    this.gateEscapedUntilBySlot[1] = -1e9;
    this.gateEscapedUntilBySlot[2] = -1e9;

    if (startX >= audacity.auditorClockOutX) {
      this.auditor.mode = 'onBreak';
      this.auditor.introShown = true;
    } else if (startX >= audacity.auditorIntroX) {
      this.auditor.mode = 'hover';
      this.auditor.introShown = true;
      this.auditor.x = startX + 150;
      this.auditor.y = this.sim.terrain.heightAt(startX) - 250;
    } else {
      this.auditor.mode = 'hidden';
      this.auditor.introShown = false;
      this.auditor.x = audacity.auditorIntroX + 140;
      this.auditor.y = 4920;
    }
    this.auditor.stateAt = now;
    this.auditor.nextInspectAt = now + AUDACITY.auditorInspectMs;
    this.auditor.dazedUntil = -1e9;
    this.auditor.frozen = false;
    this.auditor.inspectTarget = null;
    this.auditor.inspectPos = null;
    this.auditor.inspectIsViolation = false;
    this.auditor.inspectProgress = 0;
    this.auditor.stampHeight = 0;
    this.auditor.form27B = null;

    for (let i = 0; i < this.pedals.length; i++) {
      this.pedals[i].depressed = 0;
      this.pedals[i].pressedUntil = -1e9;
      this.lastPedalPressAt[i] = -1e9;
    }
    for (let i = 0; i < this.bumpers.length; i++) {
      this.bumpers[i].lastHitAt = -1e9;
      this.lastBumperHitAt[i] = -1e9;
    }
    for (const d of this.drawers) {
      d.state = 'closed';
      d.stateAt = now;
      d.extension = 0;
      d.cooldownUntil = -1e9;
      d.frozen = false;
    }

    this.office.active = false;
    this.office.phase = 'on';
    this.office.phaseAt = now;
    this.office.phaseDurationMs = AUDACITY.officeOnMs;
    this.office.phaseProgress = 0;
    this.office.breakerFlashUntil = -1e9;
    for (const f of this.furniture) {
      f.frozen = false;
      if (f.body.isStatic) Matter.Body.setStatic(f.body, false);
      Matter.Body.setPosition(f.body, { x: f.def.x, y: f.def.deckY - f.def.height * 0.5 });
      Matter.Body.setVelocity(f.body, { x: 0, y: 0 });
      Matter.Body.setAngle(f.body, 0);
      Matter.Body.setAngularVelocity(f.body, 0);
    }

    // Position the Nervous Sun & Light-Bridges consistently with startX so warps & checkpoints never softlock.
    const perches = audacity.sunPerches;
    let perchIdx = 0;
    let mode: SunBossMode = 'perched';
    let porchOpen = false;
    if (startX >= 14350) {
      perchIdx = 3;
      mode = 'porch';
      porchOpen = true;
    } else if (startX >= 13350) {
      perchIdx = 3;
      mode = 'hiding';
    } else if (startX >= 12100) {
      perchIdx = 2;
      mode = 'hiding';
    } else if (startX >= 10900) {
      perchIdx = 1;
      mode = 'hiding';
    }
    const p = perches[perchIdx];
    let initSunX = p.x;
    if (mode === 'hiding' && perchIdx > 0) {
      const peekMinX = p.x - 320;
      initSunX = Math.min(p.x, Math.max(startX + 340, peekMinX));
    }
    this.sun.mode = mode;
    this.sun.perchIndex = perchIdx;
    this.sun.x = initSunX;
    this.sun.y = p.y;
    this.sun.fromX = initSunX;
    this.sun.fromY = p.y;
    this.sun.stateAt = now;
    this.sun.flinchProgress = 0;
    this.sun.cloudIntegrity = mode === 'hiding' ? 1 : 0;
    this.sun.pinKind = 'none';
    this.sun.pinnedUntil = -1e9;
    this.sun.frozen = false;
    this.sun.porchOpen = porchOpen;
    this.sun.porchPhase = 'none';
    this.sun.porchPhaseAt = now;
    this.sun.boopCount = 0;
    this.sun.caseClosedProgress = 0;
    this.sun.moonProgress = 0;
    this.sun.moonSweating = false;
    this.lastFinaleStarAt = -1e9;
    this.finaleNextHopped = false;

    for (const b of this.bridges) {
      const locked = porchOpen || b.def.index === 0 || startX >= b.def.x2 - 14;
      b.locked = locked;
      b.state = locked ? 'solid' : 'retracted';
      b.solidUntil = locked ? 1e12 : -1e9;
      b.retractAt = -1e9;
      b.body.collisionFilter.mask = locked ? 0xffffffff : 0;
    }

    for (const d of this.debris) d.active = false;
  }
}

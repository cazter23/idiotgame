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
  | 'voidReturn';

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

  private debrisCursor = 0;
  private emittingSelf = false;
  private lastWalkwayBarkAt = -1e9;
  private lastGateBarkAt = -1e9;
  private lastSunBarkAt = -1e9;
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

  /** True while Gary is climbing the vertical Archive Spire (enables vertical camera bias). */
  get spire(): boolean {
    const gx = this.sim.gary.x;
    return gx >= audacity.spireSpan.x1 - 80 && gx <= audacity.spireSpan.x2;
  }

  /** True while Gary is inside the Gravity Office. */
  get inOffice(): boolean {
    const gx = this.sim.gary.x;
    return gx >= audacity.officeSpan.x1 - 80 && gx <= audacity.officeSpan.x2 + 80;
  }

  /** True during the Act 4 Nervous Sun Boss Chase (pulls camera wider & hides far sky sun). */
  get climax(): boolean {
    return this.sim.gary.x >= audacity.sunSpan.x1 - 120;
  }

  /** True while crossing wide void/set-piece areas that benefit from wider framing. */
  get crossing(): boolean {
    const gx = this.sim.gary.x;
    return (
      (gx >= 1860 && gx <= 2780) ||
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

  /** Live, compact loadout-aware contextual hint for HUD banner (<= 34 chars so top HUD stays uncrowded). */
  get guidance(): string | null {
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return null;
    const gx = g.x;

    if (this.auditor.form27B && this.sim.now < this.auditor.form27B.until) {
      const rem = Math.ceil((this.auditor.form27B.until - this.sim.now) / 1000);
      return `FORM 27B: ${this.auditor.form27B.kind.toUpperCase()} (${rem}s)`;
    }

    if (gx >= 2240 && gx <= 2720 && this.gates.state !== 'jammed') {
      return 'Jam Gates or Gust through!';
    }

    if (this.deskInRange) {
      return 'Requisition Desk [E]';
    }

    if (this.spire && gx < 5820) {
      return 'Flip Diverters → EXPRESS UP!';
    }

    if (this.inOffice) {
      if (this.office.phase === 'warnOn') return 'KLAXON: GRAVITY RESUMING!';
      if (this.office.phase === 'warnOff') return 'GRAVITY SUSPENDED SOON!';
      if (this.office.phase === 'off') return 'ZERO-G — stay over floor!';
    }

    if (this.climax && this.sun.mode === 'hiding') {
      return 'Pin Sun → extend Bridge!';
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

  /** Called from Sim.onPowerUsed() to track Auditor FORM 27B spam detection (Gust is never tracked). */
  onPowerUsed(kind: PowerKind): void {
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

    if (list.length >= AUDACITY.auditorSpamThreshold && this.safeToIssueForm27B(now)) {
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
  private safeToIssueForm27B(now: number): boolean {
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return false;
    if (this.sim.inPeril) return false;
    if (this.sim.hazards.some((h) => !h.removed && (h.threatens?.(g) ?? false))) return false;
    // Never suspend while Gary is airborne over any Return-to-Sender Void.
    for (const v of audacity.voids) {
      if (g.x >= v.x1 - 70 && g.x <= v.x2 + 70) return false;
    }
    // Never suspend during an active Pearly Gates telegraph or Gravity Office resume warning.
    if (this.gates.state === 'telegraph' && Math.abs(g.x - audacity.pearlyGates.x) < 240) return false;
    if (this.inOffice && (this.office.phase === 'warnOn' || this.office.phase === 'off')) return false;
    // Never suspend if Auditor is about to VOID stamp within 1.6 s.
    if (this.auditor.mode === 'inspect' && AUDACITY.auditorTelegraphMs - (now - this.auditor.stateAt) < 1600) return false;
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

    // 3) Auditor counterplay: Gust blows paperwork away, delaying next inspection
    if (
      (this.auditor.mode === 'hover' || this.auditor.mode === 'inspect') &&
      !this.auditor.frozen &&
      Math.hypot(x - this.auditor.x, y - this.auditor.y) < 175 &&
      strength >= 2.6
    ) {
      this.auditor.nextInspectAt = Math.max(this.auditor.nextInspectAt, now + AUDACITY.auditorPaperworkDelayMs);
      if (this.auditor.mode === 'inspect' && this.auditor.inspectProgress < 0.85) {
        this.auditor.mode = 'hover';
        this.auditor.inspectTarget = null;
        this.auditor.inspectProgress = 0;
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
    const g = this.sim.gary;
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
    const g = this.sim.gary;
    const w = audacity.walkway;
    // Spring-damp cardboard cutouts
    for (const c of this.cutouts) {
      c.wobbleVel += -c.wobble * 0.14;
      c.wobbleVel *= 0.88;
      c.wobble += c.wobbleVel;
    }
    if (!g.alive || this.sim.won) return;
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

  private updateVoidLure(now: number): void {
    const g = this.sim.gary;
    const v = this.voidLure.voidDef;
    if (!g.alive || this.sim.won || !v.lureCoin) return;
    // Notice the Lost & Found coin ~190 px before the edge so fairness >= 1.8 s
    if (!this.voidLure.noticed && g.x >= v.x1 - 190 && g.x < v.x1 - 10) {
      this.voidLure.noticed = true;
      g.say('? SHINY!!', 1400, 'notice');
    }
    if (!this.voidLure.jumped && g.x >= v.x1 - 24 && g.x <= v.x1 + 14 && g.grounded(now) && now > g.gustYieldUntil) {
      this.voidLure.jumped = true;
      g.say(g.line(LINES.jump), 1200, 'jump');
      Matter.Body.setVelocity(g.body, { x: 3.1, y: -3.2 });
    }
  }

  private updatePearlyGates(now: number): void {
    const gd = audacity.pearlyGates;
    const gate = this.gates;
    const g = this.sim.gary;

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

    // Approach trigger: as soon as Gary walks up to the Pearly Gates, he admires them and triggers a fair 1.5 s slam!
    const nearDoor = g.alive && g.x >= gd.triggerX - 90 && g.x <= gd.x + gd.halfWidth + 20 && g.feetY > gd.lintelY + 12;
    if (nearDoor && now - this.lastGateBarkAt > GATE_BARK_COOLDOWN_MS && now >= g.speech.until) {
      this.lastGateBarkAt = now;
      g.say(g.line(LINES.pearlyGates), 1400, 'lure');
    }

    if (gate.state === 'jammed') {
      gate.doorOpen = Math.min(1, gate.doorOpen + 0.14);
      gate.telegraphProgress = 0;
      if (now >= gate.jammedUntil) {
        gate.state = 'open';
        gate.jamKind = 'none';
        gate.stateAt = now;
      }
    } else if (gate.state === 'open') {
      gate.doorOpen = Math.min(1, gate.doorOpen + 0.1);
      gate.telegraphProgress = 0;
      const openDur = Math.max(1200, AUDACITY.gatePeriodMs - AUDACITY.gateTelegraphMs - AUDACITY.gateClosedMs);
      const reactiveTrigger = !gate.triggered && g.alive && g.x >= gd.triggerX && g.x <= gd.x + 40 && g.feetY > gd.lintelY + 12;
      if (reactiveTrigger || (gate.triggered && now - gate.stateAt >= openDur)) {
        gate.triggered = true;
        gate.state = 'telegraph';
        gate.stateAt = now;
        this.emitBeat('gateTelegraph', gd.x, gd.groundY - 120);
      }
    } else if (gate.state === 'telegraph') {
      const elapsed = now - gate.stateAt;
      gate.telegraphProgress = Math.min(1, elapsed / Math.max(1200, AUDACITY.gateTelegraphMs));
      gate.doorOpen = 1 - gate.telegraphProgress * 0.2;
      // Gary marvels at the gleaming pearly doors while inside the doorway unless boosted by a god power
      if (
        g.alive &&
        g.x >= gd.x - 42 &&
        g.x <= gd.x + 28 &&
        g.feetY > gd.lintelY + 20 &&
        now > g.gustYieldUntil
      ) {
        Matter.Body.setVelocity(g.body, { x: g.body.velocity.x * 0.72, y: g.body.velocity.y });
      }
      if (elapsed >= Math.max(1200, AUDACITY.gateTelegraphMs)) {
        gate.state = 'closed';
        gate.stateAt = now;
        gate.doorOpen = 0;
        gate.telegraphProgress = 0;
        this.spawnDebris('pearl', gd.x, gd.groundY - 105, 10, 4.4);
        this.emitBeat('gateSlam', gd.x, gd.groundY - 105);
        // Crush check inside the slamming doorway
        if (
          g.alive &&
          !this.sim.won &&
          Math.abs(g.x - gd.x) <= gd.halfWidth - 6 &&
          g.feetY > gd.lintelY + 14
        ) {
          this.sim.killGary(g.line(CAUSES.gateSlam), 'stamped');
        }
      }
    } else if (gate.state === 'closed') {
      gate.doorOpen = 0;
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
    const g = this.sim.gary;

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
      a.inspectProgress = 0;
      a.form27B = null;
      this.sim.powers.clearSuspensions();
      this.emitBeat('auditorBreak', a.x, a.y);
      this.sim.message('The Auditor clocked out for coffee. Just you and the Sun!', 2800);
      return;
    }

    if (a.mode === 'onBreak') {
      // Float lazily upward and off to the coffee break perch
      a.x += (audacity.auditorClockOutX - 40 - a.x) * 0.03;
      a.y += (3520 - a.y) * 0.03;
      return;
    }

    // Chrono Bubble freezes the Auditor!
    a.frozen = this.sim.powers.isPointInChrono(a.x, a.y) !== null;
    if (a.frozen) return;

    if (a.mode === 'dazed') {
      if (now >= a.dazedUntil) {
        a.mode = 'hover';
        a.stateAt = now;
        a.nextInspectAt = now + AUDACITY.auditorInspectMs * 0.8;
      }
      return;
    }

    if (a.mode === 'hover') {
      a.targetX = g.x + 150;
      a.targetY = g.y - 255 + Math.sin(now * 0.0032) * 14;
      a.x += (a.targetX - a.x) * 0.055;
      a.y += (a.targetY - a.y) * 0.055;
      a.stampHeight = 0;

      if (now >= a.nextInspectAt && g.alive && !this.sim.won) {
        const target = this.sim.powers.oldestConstruct();
        if (target && Math.abs(target.x - g.x) < 620) {
          a.mode = 'inspect';
          a.stateAt = now;
          a.inspectTarget = target;
          a.inspectProgress = 0;
        }
      }
    } else if (a.mode === 'inspect') {
      const target = a.inspectTarget;
      if (!target) {
        a.mode = 'hover';
        return;
      }
      const elapsed = now - a.stateAt;
      const teleMs = Math.max(1200, AUDACITY.auditorTelegraphMs);
      a.inspectProgress = Math.min(1, elapsed / teleMs);
      a.targetX = target.x;
      a.targetY = target.y - 155 - a.inspectProgress * 34;
      a.x += (a.targetX - a.x) * 0.12;
      a.y += (a.targetY - a.y) * 0.12;
      a.stampHeight = a.inspectProgress;

      if (elapsed >= teleMs) {
        a.mode = 'stamp';
        a.stateAt = now;
        a.x = target.x;
        a.y = target.y - 45;
        a.stampHeight = 0;
        const voided = this.sim.powers.voidConstruct(target);
        if (voided) {
          this.spawnDebris('paper', target.x, target.y, 10, 4.6);
          this.spawnDebris('ink', target.x, target.y, 8, 4.0);
          this.emitBeat('auditorVoid', target.x, target.y);
        }
        // Only crushes Gary if he is standing directly under the targeted construct
        if (
          g.alive &&
          !this.sim.won &&
          Math.abs(g.x - target.x) < 28 &&
          Math.abs(g.y - target.y) < 30
        ) {
          this.sim.killGary(g.line(CAUSES.auditorStamp), 'stamped');
        }
      }
    } else if (a.mode === 'stamp') {
      if (now - a.stateAt >= 460) {
        a.mode = 'hover';
        a.stateAt = now;
        a.inspectTarget = null;
        a.inspectProgress = 0;
        a.nextInspectAt = now + AUDACITY.auditorInspectMs;
      }
    }
  }

  private dazeAuditor(durationMs: number, now: number): void {
    const a = this.auditor;
    const wasDazed = a.mode === 'dazed';
    a.mode = 'dazed';
    a.stateAt = now;
    a.dazedUntil = Math.max(a.dazedUntil, now + durationMs);
    a.inspectTarget = null;
    a.inspectProgress = 0;
    this.spawnDebris('paper', a.x, a.y, 14, 5.4);
    this.spawnDebris('spark', a.x, a.y, 6, 4.2);
    this.emitBeat('auditorDaze', a.x, a.y);
    if (!wasDazed) {
      this.sim.powers.refund(AUDACITY.actionFaithRefund);
    }
  }

  // ------------------------------------------------------------------ Act 2: Archive Spire

  private updateArchiveSpire(now: number): void {
    const g = this.sim.gary;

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
    if (g.alive && !this.sim.won) {
      for (let i = 0; i < this.bumpers.length; i++) {
        const b = this.bumpers[i];
        const d = Math.hypot(g.x - b.def.x, g.y - b.def.y);
        if (d <= b.def.radius + GARY.radius + 4 && now - this.lastBumperHitAt[i] >= 360) {
          this.lastBumperHitAt[i] = now;
          b.lastHitAt = now;
          const kickVx = Math.max(5.4, Math.min(9.2, g.body.velocity.x + 2.8));
          const kickVy = -AUDACITY.spireBumperKick;
          Matter.Body.setVelocity(g.body, { x: kickVx, y: kickVy });
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 700);
          g.gustYieldUntil = Math.max(g.gustYieldUntil, now + 450);
          this.spawnDebris('brass', b.def.x, b.def.y, 8, 4.8);
          this.emitBeat('bumperBoing', b.def.x, b.def.y);
          if (now >= g.speech.until) g.say(g.line(LINES.tubeWhee), 1100, 'thanks');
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
          g.alive &&
          now >= d.cooldownUntil &&
          Math.abs(g.x - d.def.x) < 145 &&
          Math.abs(g.y - d.def.y) < 62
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
        if (
          g.alive &&
          !this.sim.won &&
          Math.abs(g.x - tipX) < 42 &&
          Math.abs(g.y - d.def.y) < 34 &&
          now > g.gustYieldUntil
        ) {
          Matter.Body.setVelocity(g.body, { x: d.def.dir * 4.4, y: -3.6 });
          g.gustYieldUntil = Math.max(g.gustYieldUntil, now + 380);
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 400);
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
    const g = this.sim.gary;
    const o = this.office;
    const inside = g.x >= audacity.officeSpan.x1 - 40 && g.x <= audacity.officeSpan.x2 + 40;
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
      if (
        g.alive &&
        !this.sim.won &&
        o.phase === 'on' &&
        f.body.velocity.y > 3.8 &&
        py < g.y - 8 &&
        Math.abs(px - g.x) < f.def.width * 0.5 + GARY.radius * 0.6 &&
        Math.abs(py - g.y) < f.def.height * 0.5 + GARY.radius + 4
      ) {
        this.sim.killGary(g.line(CAUSES.furnitureDrop), 'flattened');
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
    const g = this.sim.gary;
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

    if (s.mode === 'porch') {
      const last = perches[perches.length - 1];
      s.x += (last.x - s.x) * 0.08;
      s.y += (last.y + Math.sin(now * 0.003) * 14 - s.y) * 0.08;
      s.porchOpen = true;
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
      s.x = p.x + Math.sin(now * 0.004) * 10;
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
    const g = this.sim.gary;
    if (!g.alive || this.sim.won) return;
    // Never void-kill while zipping inside a Pneumatic Soul-Tube
    if (g.trap?.kind === 'tubeSuction') return;

    for (const v of audacity.voids) {
      if (g.x > v.x1 + 6 && g.x < v.x2 - 6 && g.y > v.deckY + AUDACITY.voidKillDepth) {
        const blamed = now - g.lastGodTouchAt < GARY.blameMs;
        this.emitBeat('voidReturn', g.x, v.deckY);
        this.sim.killGary(g.line(blamed ? CAUSES.yours.returned : CAUSES.returned), 'returned');
        return;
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
        Math.hypot(bx - this.auditor.x, by - this.auditor.y) <= 74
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

    this.voidLure.noticed = startX > this.voidLure.voidDef.x1;
    this.voidLure.jumped = startX > this.voidLure.voidDef.x1;

    this.gates.state = 'open';
    this.gates.doorOpen = 1;
    this.gates.stateAt = now;
    this.gates.telegraphProgress = 0;
    this.gates.jammedUntil = -1e9;
    this.gates.jamKind = 'none';
    this.gates.frozen = false;
    this.gates.triggered = false;
    this.gates.blockerBody.collisionFilter.mask = 0;

    if (startX >= audacity.auditorClockOutX) {
      this.auditor.mode = 'onBreak';
      this.auditor.introShown = true;
    } else if (startX >= audacity.auditorIntroX) {
      this.auditor.mode = 'hover';
      this.auditor.introShown = true;
      this.auditor.x = startX + 150;
      this.auditor.y = this.sim.terrain.heightAt(startX) - 210;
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
    this.sun.mode = mode;
    this.sun.perchIndex = perchIdx;
    this.sun.x = p.x;
    this.sun.y = p.y;
    this.sun.fromX = p.x;
    this.sun.fromY = p.y;
    this.sun.stateAt = now;
    this.sun.flinchProgress = 0;
    this.sun.cloudIntegrity = mode === 'hiding' ? 1 : 0;
    this.sun.pinKind = 'none';
    this.sun.pinnedUntil = -1e9;
    this.sun.frozen = false;
    this.sun.porchOpen = porchOpen;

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

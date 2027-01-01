import type Matter from 'matter-js';
import type {
  LightBridgeDef,
  OfficeFurnitureDef,
  ReturnVoidDef,
  SpireBumperDef,
  SpireDrawerDef,
  SpirePedalDef,
} from '../levels/mt-audacity';
import type { ConstructRef, SpotPowerKind } from '../powers';
import type { Sim, SimEvent } from '../sim';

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

export const DEBRIS_COUNT = 72;
export const WALKWAY_BARK_COOLDOWN_MS = 4500;
export const GATE_BARK_COOLDOWN_MS = 3500;
export const GRAVITY_BARK_COOLDOWN_MS = 4200;

/** Internal shared host interface exposed by AudacityRun to act helper modules. */
export interface AudacityHost {
  readonly sim: Sim;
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
  readonly inOffice: boolean;

  lastWalkwayBarkAt: number;
  lastGateBarkAt: number;
  gateKnockSaid: boolean;
  readonly gateEscapedUntilBySlot: Record<1 | 2, number>;
  readonly voidLureBySlot: Record<1 | 2, { noticed: boolean; jumped: boolean }>;
  lastSunBarkAt: number;
  lastFinaleStarAt: number;
  finaleNextHopped: boolean;
  readonly lastPedalPressAt: number[];
  readonly lastBumperHitAt: number[];
  readonly spotCasts: Map<SpotPowerKind, number[]>;

  spawnDebris(kind: AudacityDebrisKind, x: number, y: number, count: number, speed: number): void;
  emitBeat(kind: AudacityBeatKind, x: number, y: number): void;
  emitSelf(event: SimEvent): void;
}

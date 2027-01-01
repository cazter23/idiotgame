import type Matter from 'matter-js';
import { BLUNDER as B } from '../config';
import { blunder } from '../levels/mt-blunder';
import type { Sim } from '../sim';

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

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function makeBlunderRider(): BlunderRiderState {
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

/** Internal shared host contract exposed by BlunderRun to subsystem helper modules. */
export interface BlunderHost {
  readonly sim: Sim;
  readonly riders: Record<1 | 2, BlunderRiderState>;
  readonly debris: BlunderDebris[];
  readonly planks: BridgePlank[];
  readonly stampedeLogs: StampedeLog[];
  readonly lookoutBridgeBody: Matter.Body;
  readonly seesawBody: Matter.Body;

  apiaryFenceBrokenAt: number;
  honeyShedBrokenAt: number;

  barrelChockBrokenAt: number;
  orchardFenceBrokenAt: number;
  orchardCratesBrokenAt: number;
  orchardPineBrokenAt: number;
  barrelWarned: boolean;
  pineWarned: boolean;

  seesawAngle: number;
  previousSeesawAngle: number;
  seesawOmega: number;
  seesawLaunchedAt: number;
  seesawPivotY: number;
  seesawWarned: boolean;

  bridgeSnappedAt: number;
  eastAnchorSnappedAt: number;
  westAnchorSnappedAt: number;
  bridgeSway: number;
  previousBridgeSway: number;
  bridgeWarned: boolean;

  craneBrokenAt: number;
  logChockBrokenAt: number;
  cookhouseBrokenAt: number;

  flumeBeamBrokenAt: number;
  flumeWarned: boolean;

  lookoutState: LookoutState;
  lookoutAngle: number;
  previousLookoutAngle: number;
  lookoutFallDir: -1 | 1;
  lookoutGroanProgress: number;
  lookoutStateAt: number;
  lookoutStrikeAt: number;
  lookoutBraceBrokenAt: number;
  lookoutBridgedAt: number;
  lookoutWarned: boolean;

  supercellState: SupercellState;
  supercellX: number;
  previousSupercellX: number;
  supercellTargetX: number;
  supercellLockAt: number;
  supercellStrikeAt: number;
  supercellNextLockAt: number;
  supercellStunnedUntil: number;
  supercellRodPos: { x: number; y: number } | null;
  supercellArcTarget: { x: number; y: number } | null;
  supercellRodLocked: { x: number; y: number } | null;
  supercellYielding: boolean;
  supercellPushVx: number;
  supercellGustRecoil: number;
  supercellTargetPinned: boolean;
  vaneStruckAt: number;

  spray(x: number, y: number, kind: BlunderDebrisKind, count?: number, biasVx?: number): void;
  ridgeGroundY(x: number): number;
}

// Synchronous per-mountain presentation hooks (camera pullbacks, look-ahead framing, weather mood,
// event punches). Deliberately separate from the lazy 3D set-piece view modules: every hook here
// is cheap math over sim state, so the renderer can query it each frame without loading mountain geometry.

import type { AudacityRun } from '../sim/audacity';
import type { BlunderRun } from '../sim/blunder';
import { StormCloud } from '../sim/hazards';
import { audacity } from '../sim/levels/mt-audacity';
import { blunder } from '../sim/levels/mt-blunder';
import { mirage } from '../sim/levels/mt-mirage';
import { sizzle } from '../sim/levels/mt-sizzle';
import type { MirageRun } from '../sim/mirage';
import type { SizzleRun } from '../sim/sizzle';
import type { Sim, SimEvent } from '../sim/sim';
import type { WinterRun } from '../sim/winter';
import { toY } from './coords';

/** Context for `MountainPresentation.onEvents`. */
export interface MountainPresentationEventContext {
  readonly reducedMotion: boolean;
  readonly auroraSky: boolean;
}

/** Result of `MountainPresentation.onEvents`: a camera punch and/or an aurora flare trigger. */
export interface MountainPresentationEventResult {
  camPunch?: number;
  triggerAurora?: boolean;
}

/** Result of `MountainPresentation.lookAheadY`: a vertical framing bias, and/or a hard zero-bias lock. */
export interface MountainLookAheadYResult {
  bias?: number;
  lockZero?: boolean;
}

/** Context for `MountainPresentation.frameCamera`. */
export interface MountainCameraFrameContext {
  readonly title: boolean;
  readonly reducedMotion: boolean;
  readonly aspect: number;
  readonly screenShake: boolean;
  readonly camDistOffset: number;
}

/** One presentation's camera-frame contribution for a single render frame. */
export interface MountainCameraFrame {
  /** Pullback contribution added to the camera distance offset. */
  distOffset?: number;
  /** Additive target offsets applied to the desired camera target. */
  wantX?: number;
  wantY?: number;
  /** Overrides the default camera Y offset of 4 when provided. */
  camYOffset?: number;
  /** Horizontal clamp ratios around the focus X (Winter's trial framing). */
  clampFocusRatio?: { min: number; max: number };
  /** Base-camp arrival ease Y (the renderer defaults to 1.1 without one). */
  arrivalY?: number;
  /** Camera rumble amplitude (Winter avalanche telegraph / chase). */
  rumble?: number;
  /** Suppresses the renderer's generic summit framing (custom-finale mountains). */
  suppressGenericSummitFraming?: boolean;
  /** Suppresses the renderer's generic sun-boop reaction (custom-finale mountains). */
  suppressGenericSunBoop?: boolean;
  /** Hides the far-sky sun so the mountain's own sun set-piece stars instead. */
  hideSkySun?: boolean;
}

/** Weather mood contribution for `applyAtmosphere`. */
export interface MountainStormMood {
  level: number;
  tintSunGlow?: boolean;
}

/** Inclusive or padded horizontal span in sim pixels. */
export interface SimXSpan {
  readonly x1: number;
  readonly x2: number;
}

/** Water-face cutout and bank-tinting basin for a mountain's carved ponds/creeks/flumes. */
export interface TerrainWaterCutout extends SimXSpan {
  /** Horizontal face padding (px) when classifying upward faces as pond bed. */
  readonly facePadX: number;
  /** Paint upward faces as pond bed when triangle midSimY > faceMinY. */
  readonly faceMinY: number;
  /** Water surface Y used to tint surrounding rock banks. */
  readonly surfaceY: number;
  /** Basin floor Y used to fade bank silt tinting downward. */
  readonly floorY: number;
}

/** Chasm/gorge cutout and wall-darkening pit for a mountain's carved spans. */
export interface TerrainChasmCutout extends SimXSpan {
  /** Horizontal face padding (px) when classifying upward faces as chasm floor. */
  readonly facePadX: number;
  /** Paint upward faces as chasm floor when triangle midSimY > faceMinY. */
  readonly faceMinY: number;
  /** Top rim Y used to darken vertical pit walls. */
  readonly topY: number;
  /** Pit floor Y used to bound vertical pit-wall darkening. */
  readonly floorY: number;
}

/** Per-mountain terrain geometry cutouts consumed by `world-terrain.ts`. */
export interface MountainTerrainCutouts {
  readonly waterBasins: readonly TerrainWaterCutout[];
  readonly chasmPits: readonly TerrainChasmCutout[];
  /** Spans where the front turf lip and glossy ice sheen strip are omitted. */
  readonly skipLipSpans: readonly SimXSpan[];
}

/** Per-mountain trail bounds for decorative scenery prop patches (e.g. Blunder chanterelles). */
export interface SceneryPropBounds {
  readonly maxX: number;
  readonly excludeSpans: readonly SimXSpan[];
}

/** Synchronous presentation hooks the renderer queries for the active mountain(s). All hooks are optional. */
export interface MountainPresentation {
  /** Optional terrain cutouts/tint basins for mountains with carved creeks, flumes, or gorges. */
  readonly terrainCutouts?: MountainTerrainCutouts;
  /** Optional X spans where background/foreground scenery keeps interactive set-pieces unobstructed. */
  readonly sceneryClearSpans?: readonly SimXSpan[];
  /** Optional padded X spans where scenery props must never spawn over carved water/gorges. */
  readonly sceneryBlockedSpans?: readonly SimXSpan[];
  /** Optional trail bounds for mountain-specific decorative prop patches (e.g. Blunder chanterelles). */
  readonly sceneryPropBounds?: SceneryPropBounds;
  /** World-unit clearance above Gary's rig root for speech bubbles, or null for the default head anchor. */
  headClearance?(sim: Sim, slot: 1 | 2): number | null;
  onEvents?(sim: Sim, events: readonly SimEvent[], ctx: MountainPresentationEventContext): MountainPresentationEventResult | void;
  lookAheadY?(sim: Sim, reducedMotion: boolean): MountainLookAheadYResult | void;
  voidRimFloorY?(sim: Sim, simX: number): number | null;
  frameCamera?(sim: Sim, dt: number, ctx: MountainCameraFrameContext): MountainCameraFrame | void;
  stormMood?(sim: Sim): MountainStormMood | void;
  /** Reset transient presentation timers (e.g. pullback bursts) when the camera snaps on respawn or warp. */
  reset?(): void;
}

/** THREE.MathUtils.smoothstep semantics, kept local so this module needs no three.js import. */
function smoothstep(x: number, min: number, max: number): number {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

/** Sunny Foothills: an alluring storm cloud overhead drives the storm mood and tints the sun glow. */
export function createSunnyPresentation(_sim: Sim): MountainPresentation {
  return {
    stormMood(sim) {
      if (!sim.level.sunny) return { level: 0 };
      const nearStorm = sim.hazards.some(
        (h) => h instanceof StormCloud && h.alluring(sim.now) && Math.abs(sim.gary.x - h.x) < 280,
      );
      // Keep tintSunGlow active on Sunny Foothills so sunGlow fades smoothly while stormMood decays back to 0.
      return { level: nearStorm ? 0.55 : 0, tintSunGlow: true };
    },
  };
}

const BLUNDER_TERRAIN_CUTOUTS: MountainTerrainCutouts = {
  waterBasins: [
    {
      x1: blunder.barrel.creek.x1,
      x2: blunder.barrel.creek.x2,
      facePadX: 2,
      faceMinY: blunder.barrel.creek.surfaceY - 12,
      surfaceY: blunder.barrel.creek.surfaceY,
      floorY: blunder.barrel.creek.floorY,
    },
    {
      x1: blunder.flume.gapX1,
      x2: blunder.flume.gapX2,
      facePadX: 6,
      faceMinY: 4175,
      surfaceY: 4195,
      floorY: blunder.flume.gapFloorY,
    },
    {
      x1: blunder.flume.splashPond.x1,
      x2: blunder.flume.splashPond.x2,
      facePadX: 2,
      faceMinY: blunder.flume.splashPond.surfaceY - 8,
      surfaceY: blunder.flume.splashPond.surfaceY,
      floorY: blunder.flume.splashPond.floorY,
    },
  ],
  chasmPits: [
    {
      x1: blunder.bridge.x1,
      x2: blunder.bridge.x2,
      facePadX: 2,
      faceMinY: 3950,
      topY: Math.min(blunder.bridge.leftY, blunder.bridge.rightY),
      floorY: blunder.bridge.floorY,
    },
    {
      x1: blunder.flume.gapX1,
      x2: blunder.flume.gapX2,
      facePadX: 2,
      faceMinY: Infinity,
      topY: 4150,
      floorY: blunder.flume.gapFloorY,
    },
    {
      x1: blunder.lookout.gorgeX1,
      x2: blunder.lookout.gorgeX2,
      facePadX: 2,
      faceMinY: 3690,
      topY: 3660,
      floorY: blunder.lookout.gorgeFloorY,
    },
  ],
  skipLipSpans: [
    { x1: blunder.barrel.creek.x1, x2: blunder.barrel.creek.x2 },
    { x1: blunder.bridge.x1, x2: blunder.bridge.x2 },
    { x1: blunder.flume.gapX1, x2: blunder.flume.gapX2 },
    { x1: blunder.flume.splashPond.x1, x2: blunder.flume.splashPond.x2 },
    { x1: blunder.lookout.gorgeX1, x2: blunder.lookout.gorgeX2 },
  ],
};

const BLUNDER_SCENERY_BLOCKED: readonly SimXSpan[] = [
  { x1: blunder.barrel.creek.x1 - 35, x2: blunder.barrel.creek.x2 + 35 },
  { x1: blunder.bridge.x1 - 50, x2: blunder.bridge.x2 + 50 },
  { x1: blunder.flume.gapX1 - 35, x2: blunder.flume.gapX2 + 35 },
  { x1: blunder.lookout.gorgeX1 - 45, x2: blunder.lookout.gorgeX2 + 45 },
];

const BLUNDER_CLEAR_SPANS: readonly SimXSpan[] = blunder.clearSpans.map(([x1, x2]) => ({ x1, x2 }));
const BLUNDER_PROP_BOUNDS: SceneryPropBounds = {
  maxX: blunder.lookout.triggerX,
  excludeSpans: [{ x1: blunder.flume.startX, x2: blunder.flume.splashPond.x2 }],
};

/** Mt. Blunder: chase/crossing pullbacks, lookout framing, supercell storm mood, arrival ease. */
export function createBlunderPresentation(sim: Sim): MountainPresentation {
  return {
    ...(sim.level.blunder
      ? {
          terrainCutouts: BLUNDER_TERRAIN_CUTOUTS,
          sceneryClearSpans: BLUNDER_CLEAR_SPANS,
          sceneryBlockedSpans: BLUNDER_SCENERY_BLOCKED,
          sceneryPropBounds: BLUNDER_PROP_BOUNDS,
        }
      : {}),
    frameCamera(sim, _dt, ctx) {
      const blunder = sim.getDirector<BlunderRun>('blunder');
      if (!blunder) return;
      const nearLookout = !ctx.title && !ctx.reducedMotion && sim.gary.x > 9480 && sim.gary.x < 10220;
      const distOffset =
        !ctx.title && !ctx.reducedMotion
          ? (blunder.chase ? 7.5 : blunder.crossing ? 5.5 : 0) + (nearLookout ? 4.8 : 0)
          : 0;
      return {
        distOffset,
        arrivalY: 1.9,
        ...(nearLookout ? { wantX: 0.9, wantY: 1.65 } : {}),
      };
    },
    stormMood(sim) {
      return { level: sim.getDirector<BlunderRun>('blunder')?.chase ? 1 : 0 };
    },
  };
}

/** Mt. Wipeout: ball/gate/avalanche pullbacks, finish-gate punch, head clearance, rumble, trial clamp. */
export function createWinterPresentation(_sim: Sim): MountainPresentation {
  // Owned by this presentation instance (recreated on every setSim): the finish-gate pullback timer.
  let gatePullback = 0;
  return {
    headClearance(sim, slot) {
      const winter = sim.getDirector<WinterRun>('winter');
      const gary = sim.garyForSlot(slot);
      const rider = winter?.riderFor(slot);
      if (!rider?.ride || !gary.alive) return null;
      return rider.ride === 'ball' ? rider.radius / 40 + 0.32 : 1.65;
    },
    onEvents(_sim, events, ctx) {
      if (ctx.reducedMotion) return;
      let camPunch: number | undefined;
      let triggerAurora = false;
      for (const event of events) {
        if (event.type !== 'resortBeat') continue;
        switch (event.kind) {
          case 'hutSmash':
            camPunch = Math.max(camPunch ?? 0, 0.65);
            break;
          case 'chairSnap':
            camPunch = Math.max(camPunch ?? 0, 1.1);
            break;
          case 'avalancheRockDrop':
            camPunch = Math.max(camPunch ?? 0, 0.58);
            break;
          case 'avalancheStart':
            camPunch = Math.max(camPunch ?? 0, 0.95);
            break;
          case 'avalancheRunout':
            camPunch = Math.max(camPunch ?? 0, 0.78);
            break;
          case 'bridgeLaunch':
            camPunch = Math.max(camPunch ?? 0, 0.6);
            break;
          case 'flipStomp':
            camPunch = Math.max(camPunch ?? 0, 0.48);
            break;
          case 'finishGate':
            camPunch = Math.max(camPunch ?? 0, 0.9);
            gatePullback = 1.9;
            if (ctx.auroraSky) triggerAurora = true;
            break;
          default:
            break;
        }
      }
      if (camPunch === undefined && !triggerAurora) return;
      return { camPunch, triggerAurora };
    },
    frameCamera(sim, dt, ctx) {
      // The finish-gate timer decays every frame, exactly as the renderer used to decay it.
      gatePullback = Math.max(0, gatePullback - dt);
      const winter = sim.getDirector<WinterRun>('winter');
      if (!winter) return;
      const wave = winter.wave;
      const telegraphing = !ctx.title && !ctx.reducedMotion && wave?.state === 'telegraph';
      const ballR1 = winter.riderFor(1).ride === 'ball' ? winter.riderFor(1).radius : 0;
      const ballR2 = sim.doubleBooking && winter.riderFor(2).ride === 'ball' ? winter.riderFor(2).radius : 0;
      const maxBallR = Math.max(ballR1, ballR2);
      const ballPullback =
        !ctx.title && !ctx.reducedMotion && maxBallR > 0 ? Math.min(8, Math.max(0, (maxBallR - 35) / 14)) : 0;
      const gateZoom =
        !ctx.title && !ctx.reducedMotion && gatePullback > 0
          ? 6 * Math.sin(Math.min(1, gatePullback / 1.9) * Math.PI * 0.5)
          : 0;
      const avZoom = telegraphing ? 4.2 + 3 * wave.telegraphProgress : 0;
      const distOffset =
        !ctx.title && !ctx.reducedMotion
          ? (winter.chase ? 10 : winter.crossing ? 6 : 0) + ballPullback + gateZoom + avZoom
          : 0;
      let wantX = 0;
      let wantY = 0;
      if (distOffset) {
        if (winter.chase) wantX -= Math.min(5.5, ctx.aspect * 3);
        else if (telegraphing) wantX -= Math.min(6.2, ctx.aspect * 3.4);
        if (winter.crossing && winter.ride !== 'chair') wantY -= 1.65;
        if (gateZoom > 0) wantY += gateZoom * 0.25;
      }
      let rumble = 0;
      if (!ctx.title && !ctx.reducedMotion && ctx.screenShake && wave) {
        if (wave.state === 'telegraph') {
          rumble = 0.025 + wave.telegraphProgress * 0.075;
        } else if (wave.state === 'flowing' && winter.chase) {
          const dist = Math.max(0, sim.gary.x - wave.frontX);
          rumble = 0.13 * Math.max(0, 1 - dist / 650);
        }
      }
      return {
        distOffset,
        wantX,
        wantY,
        clampFocusRatio: { min: -0.45, max: 0.5 },
        arrivalY: 1.45,
        rumble,
      };
    },
    stormMood(sim) {
      const winter = sim.getDirector<WinterRun>('winter');
      if (!winter) return { level: 0 };
      if (winter.chase) return { level: 1 };
      const wave = winter.wave;
      return { level: wave?.state === 'telegraph' ? 0.25 + 0.48 * wave.telegraphProgress : 0 };
    },
    reset() {
      gatePullback = 0;
    },
  };
}

const SIZZLE_CLEAR_SPANS: readonly SimXSpan[] = sizzle.clearSpans.map(([x1, x2]) => ({ x1, x2 }));
const MIRAGE_CLEAR_SPANS: readonly SimXSpan[] = mirage.clearSpans.map(([x1, x2]) => ({ x1, x2 }));

/** Mt. Sizzle: climax/crossing pullbacks. */
export function createSizzlePresentation(sim: Sim): MountainPresentation {
  return {
    ...(sim.level.sizzle ? { sceneryClearSpans: SIZZLE_CLEAR_SPANS } : {}),
    frameCamera(sim, _dt, ctx) {
      const sizzle = sim.getDirector<SizzleRun>('sizzle');
      if (!sizzle || ctx.title || ctx.reducedMotion) return { distOffset: 0 };
      return { distOffset: sizzle.climax ? 6.2 : sizzle.crossing ? 4.8 : 0 };
    },
  };
}

/** Mt. Mirage: hourglass look-ahead bias, climax/gallery pullbacks. */
export function createMiragePresentation(sim: Sim): MountainPresentation {
  return {
    ...(sim.level.mirage ? { sceneryClearSpans: MIRAGE_CLEAR_SPANS } : {}),
    lookAheadY(sim) {
      if (!sim.getDirector<MirageRun>('mirage')) return;
      const g = sim.gary;
      const distance = Math.abs(g.x - mirage.hourglass.spoutX + 125);
      return { bias: 2.15 * (1 - smoothstep(distance, 260, 610)) };
    },
    frameCamera(sim, _dt, ctx) {
      const mirageRun = sim.getDirector<MirageRun>('mirage');
      if (!mirageRun || ctx.title || ctx.reducedMotion) return { distOffset: 0 };
      return { distOffset: mirageRun.climax ? 7.4 : mirageRun.templeGallery ? 5.8 : 0 };
    },
  };
}

/** Mt. Audacity: custom finale framing, spire/void look-ahead, void rim, sun hiding, event punches. */
export function createAudacityPresentation(sim: Sim): MountainPresentation {
  return {
    ...(sim.level.audacity ? { sceneryClearSpans: audacity.clearSpans } : {}),
    onEvents(_sim, events, ctx) {
      if (ctx.reducedMotion) return;
      let camPunch: number | undefined;
      let triggerAurora = false;
      for (const event of events) {
        if (event.type !== 'audacityBeat') continue;
        if (event.kind === 'finaleMoonRise') {
          triggerAurora = true;
        } else if (event.kind === 'finaleCaseClosed') {
          camPunch = Math.max(camPunch ?? 0, 0.65);
        } else if (event.kind === 'auditorVoid') {
          camPunch = Math.max(camPunch ?? 0, 0.55);
        }
      }
      if (camPunch === undefined && !triggerAurora) return;
      return { camPunch, triggerAurora };
    },
    lookAheadY(sim, reducedMotion) {
      const audacityRun = sim.getDirector<AudacityRun>('audacity');
      if (!audacityRun) return;
      const g = sim.gary;
      const lockZero =
        !reducedMotion &&
        audacity.voids.some((v) => g.x > v.x1 - 24 && g.x < v.x2 + 24 && g.y > v.deckY - 12);
      const bias = audacityRun.spire ? 2.4 : undefined;
      if (bias === undefined && !lockZero) return;
      return { bias, lockZero: lockZero || undefined };
    },
    voidRimFloorY(_sim, simX) {
      for (const v of audacity.voids) {
        if (simX >= v.x1 - 45 && simX <= v.x2 + 45) return toY(v.deckY + 70);
      }
      return null;
    },
    frameCamera(sim, _dt, ctx) {
      const audacityRun = sim.getDirector<AudacityRun>('audacity');
      if (!audacityRun) return;
      const gary = sim.gary;
      const finalePhase = !ctx.title && sim.won ? audacityRun.sun.porchPhase : 'none';
      const moonEase = !ctx.title && sim.won ? 1 - (1 - audacityRun.sun.moonProgress) ** 2 : 0;
      const caseClosedEase = !ctx.title && sim.won ? Math.min(1, audacityRun.sun.caseClosedProgress ?? 0) : 0;
      const finalePullback =
        !ctx.title && sim.won
          ? finalePhase === 'moonSpot'
            ? 9.2 + moonEase * 3.1
            : finalePhase === 'caseClosed'
              ? 6.4 + caseClosedEase * 0.8
              : 3.1
          : 0;
      const distOffset = !ctx.title
        ? sim.won
          ? finalePullback
          : !ctx.reducedMotion
            ? audacityRun.climax
              ? 6.4
              : audacityRun.spire
                ? 6.8
                : audacityRun.crossing
                  ? 4.5
                  : gary.x < 3100
                    ? 3.6
                    : 0
            : 0
        : 0;
      let wantX = 0;
      let wantY = 0;
      if (distOffset && !sim.won && gary.x < 3100) {
        // Leave room for the admissions crest above the crusher.
        wantY += 1.35 * (1 - smoothstep(gary.x, 2680, 3100));
      } else if (!ctx.title && sim.won) {
        if (finalePhase === 'moonSpot') {
          wantX += -0.6 + moonEase * 3.6;
          wantY += 1.2 + moonEase * 3.3;
        } else if (finalePhase === 'caseClosed') {
          wantX += -0.9;
          wantY += 1.15;
        } else {
          wantX += 0.45;
          wantY += 0.85;
        }
      }
      return {
        distOffset,
        wantX,
        wantY,
        ...(!ctx.title && sim.won && finalePhase === 'moonSpot' ? { camYOffset: 4 - moonEase * 2.1 } : {}),
        suppressGenericSummitFraming: true,
        suppressGenericSunBoop: true,
        hideSkySun: !ctx.title && (audacityRun.climax || sim.won),
      };
    },
  };
}

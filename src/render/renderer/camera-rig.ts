import * as THREE from 'three';
import { DOUBLE_BOOKING } from '../../sim/config';
import type { Sim, SimEvent } from '../../sim/sim';
import { fromX, fromY, toX, toY } from '../coords';
import { summitContactOffset } from '../gary-animation';
import type { GaryView } from '../gary-view';
import type { MountainCameraFrame, MountainPresentation } from '../mountain-presentation';
import { activeGarys } from '../mountain-kit';
import type { Panorama } from '../panorama';
import type { SunView } from '../sun-view';
import { voidAnchor } from '../void-camera';

/** Manual camera framing used by the Level Creator (x, y in sim px; zoom = 1 matches default game framing). */
export interface EditorCamera {
  x: number;
  y: number;
  zoom: number;
}

export const CAM_DIST = 25;
export const FOV = 32;
export const LOOK_UPHILL = 5;
export const LOOK_DOWNHILL = -2.5;

export function desiredLookAhead(sim: Sim): number {
  const g = sim.gary;
  if (sim.won) return 1.2;
  if (sim.ragdoll) {
    const vx = sim.ragdoll.parts.torso.velocity.x;
    return vx < -1.5 ? -1.5 : 2.5;
  }
  const vx = g.body.velocity.x;
  if (vx < -1.2) return LOOK_DOWNHILL;
  if (g.facing < 0) return -1.5;
  if (g.alive && vx > 2.2) {
    const t = Math.min(1, Math.max(0, (vx - 2.2) / 6.0));
    return LOOK_UPHILL + t * 4.2;
  }
  return LOOK_UPHILL;
}

export function desiredLookAheadY(
  sim: Sim,
  activePresentations: MountainPresentation[],
  reducedMotion: boolean,
): number {
  const g = sim.gary;
  if (sim.won || sim.ragdoll || !g.alive) return 0;
  let bias = 0;
  // Hazard-aware vertical framing so overhead storm clouds and chasm coins/spikes stay inside HUD-safe bounds.
  const nearStorm = sim.level.storms.some((s) => Math.abs(g.x - s.x) < 260);
  let presentedBias: number | undefined;
  let lockZero = false;
  for (const presentation of activePresentations) {
    const result = presentation.lookAheadY?.(sim, reducedMotion);
    if (!result) continue;
    if (result.lockZero) lockZero = true;
    if (presentedBias === undefined && result.bias !== undefined) presentedBias = result.bias;
  }
  if (nearStorm) {
    bias = 1.2;
  } else if (presentedBias !== undefined) {
    bias = presentedBias;
  } else if (sim.level.chasms.some((c) => g.x > c.x1 - 240 && g.x < c.x2 + 60)) {
    bias = -0.95;
  }
  if (reducedMotion) return bias;
  // A presentation can lock the bias to zero (e.g. poised at a floating deck rim over a sky void).
  if (lockZero) return 0;
  const vy = g.body.velocity.y;
  // Sim y is down, Three.js y is up: falling fast looks downward (-y) to frame the landing, rising looks slightly up.
  if (vy > 3.2) return Math.min(bias, -Math.min(2.1, ((vy - 3.2) / 8) * 2.1));
  if (vy < -4.2) return Math.max(bias, Math.min(1.4, ((-vy - 4.2) / 9) * 1.4));
  return bias;
}

export function frameTrialTarget(
  target: THREE.Vector3,
  focusX: number,
  clampFocusRatio: { min: number; max: number } | null,
  camDistOffset: number,
  aspect: number,
): void {
  if (!clampFocusRatio) return;
  const dist = CAM_DIST + camDistOffset;
  const halfWidth = dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect;
  target.x = THREE.MathUtils.clamp(
    target.x,
    focusX + halfWidth * clampFocusRatio.min,
    focusX + halfWidth * clampFocusRatio.max,
  );
}

export function voidRimFloorY(
  sim: Sim,
  activePresentations: MountainPresentation[],
  simX: number,
): number | null {
  for (const presentation of activePresentations) {
    const floorY = presentation.voidRimFloorY?.(sim, simX);
    if (floorY !== null && floorY !== undefined) return floorY;
  }
  return null;
}

export function desiredCameraTarget(
  out: THREE.Vector3,
  sim: Sim,
  gary: GaryView,
  gary2: GaryView | null,
  lookAhead: number,
  lookAheadY: number,
  activePresentations: MountainPresentation[],
  followWalk = false,
): THREE.Vector3 {
  const lift = sim.won ? 2.5 : 1.8;
  const anchor = voidAnchor(sim.gary);
  if (sim.doubleBooking && sim.gary2) {
    const anchor2 = voidAnchor(sim.gary2);
    const p1x = anchor ? toX(anchor.x) : sim.ragdoll
      ? toX(sim.ragdoll.pelvis.x)
      : followWalk && !sim.gary.inWater
        ? gary.rig.root.position.x
        : toX(sim.gary.x);
    const p1y = anchor ? toY(anchor.y) : sim.ragdoll
      ? toY(sim.ragdoll.pelvis.y)
      : followWalk && !sim.gary.inWater
        ? gary.rig.root.position.y
        : toY(sim.gary.y);
    const p2x = anchor2 ? toX(anchor2.x) : sim.ragdoll2
      ? toX(sim.ragdoll2.pelvis.x)
      : followWalk && !sim.gary2.inWater && gary2
        ? gary2.rig.root.position.x
        : toX(sim.gary2.x);
    const p2y = anchor2 ? toY(anchor2.y) : sim.ragdoll2
      ? toY(sim.ragdoll2.pelvis.y)
      : followWalk && !sim.gary2.inWater && gary2
        ? gary2.rig.root.position.y
        : toY(sim.gary2.y);
    const midX = (p1x + p2x) * 0.5;
    const midY = (p1y + p2y) * 0.5;
    const leadX = Math.max(p1x, p2x);
    const sepUnits = Math.abs(p1x - p2x);
    // Gentle uphill lookahead that fades as racers separate, clamped so leader stays comfortably in frame.
    const spreadFade = 1 - THREE.MathUtils.smoothstep(sepUnits, 6, 18);
    const ahead = Math.max(0.8, lookAhead * (0.45 + 0.55 * spreadFade));
    const targetX = Math.min(midX + ahead, leadX + 3.5);
    const clampY = voidRimFloorY(sim, activePresentations, fromX(midX));
    const y = clampY !== null ? Math.max(midY + lift + lookAheadY * 0.4, clampY + lift) : midY + lift + lookAheadY * 0.4;
    return out.set(targetX, y, 0);
  }
  if (anchor) return out.set(toX(anchor.x) + lookAhead, toY(anchor.y) + lift, 0);
  // Follow Gary (or his ragdoll), shifting horizontal and vertical lookahead at speed.
  if (followWalk && !sim.ragdoll && !sim.gary.inWater) {
    const pos = gary.rig.root.position;
    const clampY = voidRimFloorY(sim, activePresentations, sim.gary.x);
    const y = clampY !== null ? Math.max(pos.y + lift + lookAheadY, clampY + lift) : pos.y + lift + lookAheadY;
    return out.set(pos.x + lookAhead, y, 0);
  }
  const f = sim.focus;
  const clampY = voidRimFloorY(sim, activePresentations, f.x);
  const y = clampY !== null ? Math.max(toY(f.y) + lift + lookAheadY, clampY + lift) : toY(f.y) + lift + lookAheadY;
  return out.set(toX(f.x) + lookAhead, y, 0);
}

export function computeDoubleBookingPullback(sim: Sim): number {
  if (!sim.doubleBooking || !sim.gary2) return 0;
  const p1 = voidAnchor(sim.gary) ?? sim.ragdoll?.pelvis ?? sim.gary;
  const p2 = voidAnchor(sim.gary2) ?? sim.ragdoll2?.pelvis ?? sim.gary2;
  const sepPx = Math.abs(p1.x - p2.x);
  const sepPy = Math.abs(p1.y - p2.y);
  const spanNorm = Math.min(1, Math.max(sepPx / Math.max(1, DOUBLE_BOOKING.maxSeparationPx), sepPy / 420));
  return Math.min(DOUBLE_BOOKING.maxCamPullback, spanNorm * DOUBLE_BOOKING.maxCamPullback);
}

export function applyEditorCameraState(
  camera: THREE.PerspectiveCamera,
  camTarget: THREE.Vector3,
  fog: THREE.Fog,
  cam: EditorCamera,
): void {
  const zoom = Math.max(0.15, Math.min(3.5, cam.zoom));
  const dist = CAM_DIST / zoom;
  const yTilt = Math.min(14, 4 / zoom);
  camTarget.set(toX(cam.x), toY(cam.y), 0);
  camera.position.set(camTarget.x, camTarget.y + yTilt, dist);
  camera.lookAt(camTarget.x, camTarget.y, 0);
  camera.updateMatrixWorld();
  const extraDist = Math.max(0, dist - CAM_DIST);
  fog.near = 54 + extraDist;
  fog.far = 340 + extraDist;
}

export function projectPoint(
  camera: THREE.PerspectiveCamera,
  canvasRect: { left: number; top: number; width: number; height: number },
  projectedVec: THREE.Vector3,
  v: THREE.Vector3,
): { x: number; y: number } {
  const p = projectedVec.copy(v).project(camera);
  return {
    x: canvasRect.left + ((p.x + 1) / 2) * canvasRect.width,
    y: canvasRect.top + ((1 - p.y) / 2) * canvasRect.height,
  };
}

export interface CameraFollowState {
  sim: Sim;
  gary: GaryView;
  gary2: GaryView | null;
  camera: THREE.PerspectiveCamera;
  camTarget: THREE.Vector3;
  wantVec: THREE.Vector3;
  activePresentations: MountainPresentation[];
  frames: MountainCameraFrame[];
  clampFocusRatio: { min: number; max: number } | null;
  lookAhead: number;
  lookAheadY: number;
  camDistOffset: number;
  camPunch: number;
  camYOffset: number;
  visitedCamps: Set<string>;
  arrivalSim?: Sim;
  reducedMotion: boolean;
  title: boolean;
  dt: number;
  t: number;
  shake: number;
  hasDragStart: boolean;
}

export function stepFollowCamera(s: CameraFollowState): {
  lookAhead: number;
  lookAheadY: number;
  camDistOffset: number;
  camPunch: number;
  camYOffset: number;
  arrivalSim: Sim | undefined;
  suppressSummitFraming: boolean;
} {
  const sim = s.sim;
  const dt = s.dt;
  const lookAhead = THREE.MathUtils.lerp(s.lookAhead, desiredLookAhead(sim), 1 - Math.exp(-dt * 2.8));
  const lookAheadY = THREE.MathUtils.lerp(
    s.lookAheadY,
    desiredLookAheadY(sim, s.activePresentations, s.reducedMotion),
    1 - Math.exp(-dt * 2.4),
  );

  let speed = 0;
  for (const g of activeGarys(sim)) {
    if (!g.alive) continue;
    if (g.body.velocity.x > 0 || !g.grounded(sim.now)) {
      speed = Math.max(speed, Math.hypot(g.body.velocity.x, g.body.velocity.y));
    }
  }
  const suppressSummitFraming = s.frames.some((frame) => frame.suppressGenericSummitFraming);
  const prep = !s.title && !suppressSummitFraming && !s.reducedMotion ? sim.summitPreparation ?? 0 : 0;
  const portraitRoom = !s.title && sim.won && !suppressSummitFraming
    ? 3.1 * (1 - THREE.MathUtils.smoothstep(s.camera.aspect, 0.55, 1.05)) : 0;
  const superRoom = !s.title && !suppressSummitFraming && !s.reducedMotion && sim.summitBoopStyle === 'superBoop'
    ? 1.15 * (1 - THREE.MathUtils.smoothstep(sim.now - (sim.summitBoopAt ?? 0), 380, 1430)) : 0;
  const wantDist = !s.title && sim.won
    ? (s.reducedMotion ? 0.6 : 2.1)
    : !s.title && !s.reducedMotion ? Math.min(1, Math.max(0, (speed - 2.4) / 7.0)) * 3.4 : 0;
  const mountainPullback = s.frames.reduce((sum, frame) => sum + (frame.distOffset ?? 0), 0);
  const doubleBookingPullback = !s.title ? computeDoubleBookingPullback(sim) : 0;
  const summitFraming = suppressSummitFraming ? 0 : portraitRoom + superRoom - 0.48 * THREE.MathUtils.smoothstep(prep, 0.63, 0.97);
  const camDistOffset = s.camDistOffset + (wantDist + summitFraming + mountainPullback + doubleBookingPullback - s.camDistOffset) * (1 - Math.exp(-dt * 2.4));
  const camPunch = Math.max(0, s.camPunch - dt * 4.5);
  const wantCamYOffset = s.frames.find((frame) => frame.camYOffset !== undefined)?.camYOffset ?? 4;
  const camYOffset = s.camYOffset + (wantCamYOffset - s.camYOffset) * (1 - Math.exp(-dt * 2.2));

  const want = desiredCameraTarget(s.wantVec, sim, s.gary, s.gary2, lookAhead, lookAheadY, s.activePresentations, !s.title);
  want.x += s.frames.reduce((sum, frame) => sum + (frame.wantX ?? 0), 0);
  want.y += s.frames.reduce((sum, frame) => sum + (frame.wantY ?? 0), 0);
  let arrivalSim = s.arrivalSim;
  if (!s.title && !sim.level.baseCampSign && sim.mode !== 'sprint' && !sim.won && !sim.ragdoll) {
    const atCamp = 1 - THREE.MathUtils.smoothstep(sim.gary.x - sim.level.start.x, 15, 215);
    want.x -= 1.85 * atCamp;
    if (!s.visitedCamps.has(sim.level.id)) {
      s.visitedCamps.add(sim.level.id);
      if (sim.now < 400 && atCamp && !s.reducedMotion) arrivalSim = sim;
    }
    if (arrivalSim === sim) {
      if (s.reducedMotion || s.hasDragStart || sim.now >= 1650 || !atCamp) arrivalSim = undefined;
      else {
        const ease = 1 - THREE.MathUtils.smoothstep(sim.now, 100, 1650);
        want.x -= ease * 1.35;
        want.y += ease * (s.frames.find((frame) => frame.arrivalY !== undefined)?.arrivalY ?? 1.1);
        if (sim.now < 100) s.camTarget.copy(want);
      }
    }
  }
  s.camTarget.lerp(want, 1 - Math.exp(-dt * (speed > 4.5 ? 5.2 : 3.6)));
  const focusX = !s.title && !sim.ragdoll && !sim.gary.inWater && !sim.doubleBooking ? s.gary.rig.root.position.x : toX(sim.focus.x);
  frameTrialTarget(s.camTarget, focusX, s.clampFocusRatio, camDistOffset, s.camera.aspect);
  const rumble = s.frames.reduce((max, frame) => Math.max(max, frame.rumble ?? 0), 0);
  const sx = (s.shake ? (Math.random() - 0.5) * s.shake : 0) + rumble * Math.sin(s.t * 47);
  const sy = (s.shake ? (Math.random() - 0.5) * s.shake : 0) + rumble * Math.cos(s.t * 53) * 0.7;
  s.camera.position.set(s.camTarget.x + sx, s.camTarget.y + camYOffset + sy, CAM_DIST + camDistOffset - camPunch);
  s.camera.lookAt(s.camTarget.x + sx, s.camTarget.y + sy, 0);
  return { lookAhead, lookAheadY, camDistOffset, camPunch, camYOffset, arrivalSim, suppressSummitFraming };
}

export function screenToWorldPoint(
  camera: THREE.PerspectiveCamera,
  canvasRect: { left: number; top: number; width: number; height: number },
  raycaster: THREE.Raycaster,
  plane: THREE.Plane,
  ndc: THREE.Vector2,
  rayHit: THREE.Vector3,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  camera.updateMatrixWorld();
  ndc.set(
    ((clientX - canvasRect.left) / canvasRect.width) * 2 - 1,
    -((clientY - canvasRect.top) / canvasRect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  rayHit.set(0, 0, 0);
  raycaster.ray.intersectPlane(plane, rayHit);
  return { x: fromX(rayHit.x), y: fromY(rayHit.y) };
}

export function processCameraEvents(
  sim: Sim,
  events: SimEvent[],
  activePresentations: MountainPresentation[],
  sunView: SunView,
  panorama: Panorama,
  auroraSky: boolean,
  suppressGenericSunBoop: boolean,
  reducedMotion: boolean,
  camPunch: number,
): number {
  const suppressSunBoop = sim.customSummitFinale || suppressGenericSunBoop;
  let nextPunch = camPunch;
  for (const event of events) {
    if (event.type === 'sunBoop') {
      if (!suppressSunBoop) {
        if (event.style === 'sunBonk') {
          sunView.triggerBoop(event.style, 0, toX(event.x), toY(event.y));
        } else {
          const act = sim.summitPerformance;
          const offset = summitContactOffset(act.boopPower, event.count ?? 1, false);
          const direction = act.boopPower ? act.direction : sim.gary.facing;
          sunView.triggerBoop(event.style, event.count ?? 1, toX(event.x) + direction * offset.x, toY(event.y) + offset.y);
        }
      }
      if (event.style !== 'sunBonk' && auroraSky) panorama.triggerAuroraFlare();
      if (!reducedMotion && !suppressSunBoop && event.style !== 'sunBonk') {
        nextPunch = Math.max(nextPunch, event.style === 'superBoop' ? 0.36 : event.style === 'cosmicDunk' ? 0.47 : 0.32);
      }
    }
  }
  if (!reducedMotion) {
    for (const event of events) {
      if (event.type === 'clutchSave') nextPunch = Math.max(nextPunch, 0.85);
      else if (event.type === 'synergy') nextPunch = Math.max(nextPunch, 0.55);
      else if (event.type === 'alleyOop') nextPunch = Math.max(nextPunch, 0.45);
      else if (event.type === 'win') nextPunch = Math.max(nextPunch, 1.4);
    }
  }
  for (const presentation of activePresentations) {
    const result = presentation.onEvents?.(sim, events, { reducedMotion, auroraSky });
    if (!result) continue;
    if (result.camPunch !== undefined) nextPunch = Math.max(nextPunch, result.camPunch);
    if (result.triggerAurora) panorama.triggerAuroraFlare();
  }
  return nextPunch;
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Sim, SimEvent } from '../sim/sim';
import { fromX, toX, toY } from './coords';
import { toonRamp } from './materials';

export interface PerchPoint {
  x: number;
  y: number;
  z: number;
}

export interface BirdFlushInfo {
  x: number;
  y: number;
  count: number;
}

const MAX_BIRDS = 10;
const FLUSH_RADIUS_PX = 320;
const FLUSH_EVENTS = new Set(['gust', 'boulderLanded', 'lightning', 'boulderSmash', 'goatHit']);

function signPerch(sim: Sim, x: number, width = 2.2, rotZ = 0, snowy = false): PerchPoint {
  const localX = width * 0.28;
  const localY = snowy ? 1.97 : 1.91;
  const cos = Math.cos(rotZ);
  const sin = Math.sin(rotZ);
  return {
    x: toX(x) + localX * cos - localY * sin,
    y: toY(sim.terrain.heightAt(x)) - 0.04 + localX * sin + localY * cos,
    z: -3.62,
  };
}

/** Combine sign perches with actual ridge-rock / dead-tree tops collected while scattering scenery. */
export function buildPerchPoints(sim: Sim, scatterPerches: readonly PerchPoint[]): PerchPoint[] {
  const points: PerchPoint[] = [];
  const signs = [...(sim.level.signs ?? [])].sort((a, b) => a.x - b.x);
  const chosenSigns = new Set<number>();
  const maxSigns = Math.min(6, signs.length);
  if (maxSigns > 0) {
    const step = signs.length <= maxSigns ? 1 : (signs.length - 1) / (maxSigns - 1);
    for (let i = 0; i < maxSigns; i++) {
      const idx = signs.length <= maxSigns ? i : Math.round(i * step);
      if (chosenSigns.has(idx)) continue;
      chosenSigns.add(idx);
      const s = signs[idx];
      points.push(signPerch(sim, s.x, s.width, s.rotZ ?? 0, Boolean(s.snowy)));
    }
  }

  // Add ridge/dead-tree perches with breathing room between birds, then top up closely spaced ones.
  const unused = scatterPerches.filter(
    (p) =>
      p.x * 40 >= sim.level.start.x - 100 &&
      p.x * 40 <= sim.level.summitX + 120 &&
      p.z > -5.5 &&
      p.z < -3.75,
  );
  const addScatter = (minGapPx: number) => {
    for (const p of unused) {
      if (points.length >= MAX_BIRDS) return;
      if (points.some((q) => q.x === p.x && q.y === p.y && q.z === p.z)) continue;
      if (points.some((q) => Math.abs(q.x - p.x) * 40 < minGapPx)) continue;
      points.push({ ...p });
    }
  };
  addScatter(290);
  if (points.length < 6) addScatter(55);

  // If a sparse level still has spare signs, fill up to six perches.
  for (let i = 0; i < signs.length && points.length < 6; i++) {
    if (chosenSigns.has(i)) continue;
    const s = signs[i];
    const p = signPerch(sim, s.x, s.width, s.rotZ ?? 0, Boolean(s.snowy));
    if (points.some((q) => Math.abs(q.x - p.x) * 40 < 180)) continue;
    points.push(p);
  }

  // Final ridge-rock fallback around the summit crown for very sparse custom levels.
  const crownX = [sim.level.summitX - 90, sim.level.summitX + 65, sim.level.summitX + 25];
  for (let i = 0; i < crownX.length && points.length < 6; i++) {
    const cx = crownX[i];
    const p: PerchPoint = {
      x: toX(cx),
      y: toY(sim.terrain.heightAt(cx)) + 1.55,
      z: -4.15 - i * 0.18,
    };
    if (points.some((q) => Math.abs(q.x - p.x) * 40 < 70)) continue;
    points.push(p);
  }
  return points.slice(0, MAX_BIRDS);
}

interface BirdState {
  perch: PerchPoint;
  phase: number;
  facing: number;
  scale: number;
  flying: boolean;
  gone: boolean;
  u: number;
  dur: number;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  dirX: number;
}

/**
 * Instanced perched crows / alpine choughs (2 draw calls total) that idle on trail signs,
 * dead trees and ridge rocks, then flush upward and glide across the background when a
 * nearby gust, boulder impact, lightning bolt or goat hit spooks them.
 */
export class PerchedBirds {
  readonly group = new THREE.Group();
  private bodyGeo: THREE.BufferGeometry | null = null;
  private wingGeo: THREE.BufferGeometry | null = null;
  private mat: THREE.MeshToonMaterial | null = null;
  private bodyMesh: THREE.InstancedMesh | null = null;
  private wingMesh: THREE.InstancedMesh | null = null;
  private birds: BirdState[] = [];
  private visibleOk = true;

  constructor(parent: THREE.Object3D, perches: readonly PerchPoint[]) {
    this.group.name = 'perchedBirds';
    parent.add(this.group);
    if (perches.length === 0) {
      this.group.visible = false;
      return;
    }

    this.bodyGeo = buildBirdBodyGeo();
    this.wingGeo = buildWingGeo();
    this.mat = new THREE.MeshToonMaterial({
      color: 0x2e364a,
      gradientMap: toonRamp,
      side: THREE.DoubleSide,
    });
    const n = Math.min(perches.length, MAX_BIRDS);
    this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.mat, n);
    this.wingMesh = new THREE.InstancedMesh(this.wingGeo, this.mat, n * 2);
    this.bodyMesh.name = 'perchedBirdBodies';
    this.wingMesh.name = 'perchedBirdWings';
    for (const mesh of [this.bodyMesh, this.wingMesh]) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
    }
    // Prime instanceColor buffers upfront so the shader program never recompiles mid-flight.
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const tint = i % 3 === 0 ? 0x323a50 : i % 3 === 1 ? 0x2a3142 : 0x394156;
      c.setHex(tint);
      this.bodyMesh.setColorAt(i, c);
      this.wingMesh.setColorAt(i * 2, c);
      this.wingMesh.setColorAt(i * 2 + 1, c);
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.wingMesh.instanceColor) this.wingMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < n; i++) {
      const p = perches[i];
      const phase = (i * 2.17 + p.x * 0.07) % 6.28318;
      this.birds.push({
        perch: { ...p },
        phase,
        facing: i % 2 === 0 ? 0 : Math.PI,
        scale: 0.85 + (i % 3) * 0.08,
        flying: false,
        gone: false,
        u: 0,
        dur: 4,
        startX: p.x,
        startY: p.y,
        startZ: p.z,
        endX: p.x,
        endY: p.y,
        endZ: p.z,
        dirX: 1,
      });
    }
    this.update(0, 0);
  }

  setQuality(q: 'low' | 'medium' | 'high') {
    this.visibleOk = q !== 'low';
    this.group.visible = this.visibleOk && this.birds.length > 0;
  }

  reset() {
    for (const b of this.birds) {
      b.flying = false;
      b.gone = false;
      b.u = 0;
    }
    this.update(0, 0);
  }

  private flush(b: BirdState, eventX: number) {
    if (b.flying || b.gone) return;
    b.flying = true;
    b.u = 0;
    b.startX = b.perch.x;
    b.startY = b.perch.y;
    b.startZ = b.perch.z;
    const away = fromX(b.perch.x) - eventX;
    const dir = Math.abs(away) > 1 ? Math.sign(away) : [1, -1][Math.floor(b.phase) % 2];
    b.dirX = dir || 1;
    const r1 = (b.phase * 0.731 + 0.13) % 1;
    const r2 = (b.phase * 1.337 + 0.41) % 1;
    const r3 = (b.phase * 0.517 + 0.67) % 1;
    b.dur = 3.7 + r1 * 1.9;
    b.endX = b.startX + b.dirX * (11 + r2 * 6);
    b.endY = b.startY + 3.0 + r3 * 2.6;
    b.endZ = THREE.MathUtils.clamp(b.startZ - 0.75 - r1 * 1.1, -5.5, -3.85);
  }

  onEvents(events: readonly SimEvent[], _sim: Sim): BirdFlushInfo | null {
    if (!this.visibleOk || this.birds.length === 0) return null;
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    for (const e of events) {
      if (!FLUSH_EVENTS.has(e.type)) continue;
      const ev = e as Extract<SimEvent, { type: 'gust' | 'boulderLanded' | 'lightning' | 'boulderSmash' | 'goatHit' }>;
      const ex = ev.x;
      const ey = ev.y;
      for (const b of this.birds) {
        if (b.flying || b.gone) continue;
        if (Math.abs(fromX(b.perch.x) - ex) > FLUSH_RADIUS_PX) continue;
        this.flush(b, ex);
        count++;
        sumX += ex;
        sumY += ey;
      }
    }
    if (count === 0) return null;
    return { x: sumX / count, y: sumY / count, count };
  }

  update(dt: number, t: number) {
    if (!this.bodyMesh || !this.wingMesh || this.birds.length === 0) return;
    if (!this.group.visible) return;

    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      let x = b.perch.x;
      let y = b.perch.y;
      let z = b.perch.z;
      let yaw = b.facing;
      let tilt = 0;
      let bank = 0;
      let wingFlap = 0;
      let wingFold = 0;

      if (b.flying) {
        b.u += dt / b.dur;
        if (b.u >= 1) {
          b.flying = false;
          b.gone = true;
          b.u = 1;
        } else {
          const u = b.u;
          const ease = u * u * (3 - 2 * u);
          const arc = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.72);
          x = THREE.MathUtils.lerp(b.startX, b.endX, ease);
          y = THREE.MathUtils.lerp(b.startY, b.endY, u) + arc * 2.2;
          z = THREE.MathUtils.lerp(b.startZ, b.endZ, ease);
          yaw = b.dirX >= 0 ? 0 : Math.PI;
          tilt = -0.28 - Math.sin(u * Math.PI) * 0.16;
          bank = Math.sin(t * 5.5 + b.phase) * 0.16;
          // Fast flapping climb, then a smoother glide toward the far background.
          const glide = THREE.MathUtils.smoothstep(u, 0.52, 0.95);
          wingFlap = Math.sin(t * (16 + b.phase % 3) + b.phase) * (0.95 - glide * 0.72);
          wingFold = 0.15 * glide;
        }
      }
      if (b.gone) {
        // Stay departed off-screen until reset()/setSim() instead of teleporting back onto the perch.
        _scale.set(0, 0, 0);
        _pos.set(0, 0, 0);
        _bodyMat.compose(_pos, _quat.identity(), _scale);
        this.bodyMesh.setMatrixAt(i, _bodyMat);
        this.wingMesh.setMatrixAt(i * 2, _bodyMat);
        this.wingMesh.setMatrixAt(i * 2 + 1, _bodyMat);
        continue;
      }
      if (!b.flying) {
        // Idle perched: occasional head bob, wing tuck and tiny tail sway.
        const bob = Math.sin(t * 1.9 + b.phase) * 0.5 + 0.5;
        const peck = Math.max(0, Math.sin(t * 0.72 + b.phase * 1.3));
        y += Math.max(0, Math.sin(t * 2.4 + b.phase)) * 0.012;
        tilt = Math.sin(t * 0.9 + b.phase) * 0.04 + peck * peck * 0.16;
        yaw += Math.sin(t * 0.45 + b.phase) * 0.12;
        wingFlap = -0.55 - bob * 0.08;
        wingFold = 0.5;
      }

      _pos.set(x, y, z);
      _euler.set(bank, yaw, tilt, 'YXZ');
      _quat.setFromEuler(_euler);
      _scale.setScalar(b.scale);
      _bodyMat.compose(_pos, _quat, _scale);
      this.bodyMesh.setMatrixAt(i, _bodyMat);

      for (let side = 0; side < 2; side++) {
        const s = side === 0 ? -1 : 1;
        const foldScale = side === 0 ? 1 : -1;
        _wingLocal.makeTranslation(0.02, 0.04, s * 0.055);
        _wingRot.makeRotationX(s === 1 ? -wingFlap : wingFlap);
        _wingScale.set(1, 1, wingFold > 0 ? foldScale * (1 - wingFold * 0.35) : foldScale);
        _wingMat.multiplyMatrices(_wingLocal, _wingRot);
        _wingMat.scale(_wingScale);
        _outMat.multiplyMatrices(_bodyMat, _wingMat);
        this.wingMesh.setMatrixAt(i * 2 + side, _outMat);
      }
    }
    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.wingMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.bodyGeo?.dispose();
    this.wingGeo?.dispose();
    this.mat?.dispose();
    this.bodyMesh?.dispose();
    this.wingMesh?.dispose();
    this.bodyGeo = this.wingGeo = null;
    this.mat = null;
    this.bodyMesh = this.wingMesh = null;
    this.birds = [];
  }
}

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _bodyMat = new THREE.Matrix4();
const _wingLocal = new THREE.Matrix4();
const _wingRot = new THREE.Matrix4();
const _wingScale = new THREE.Vector3();
const _wingMat = new THREE.Matrix4();
const _outMat = new THREE.Matrix4();

function buildBirdBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, matrix: THREE.Matrix4) => {
    geo.applyMatrix4(matrix);
    parts.push(geo);
  };
  const m = new THREE.Matrix4();
  const body = new THREE.SphereGeometry(0.1, 6, 5);
  add(body, m.clone().makeScale(1.55, 0.92, 0.82));
  const head = new THREE.SphereGeometry(0.068, 6, 5);
  add(head, new THREE.Matrix4().makeTranslation(0.145, 0.06, 0));
  const beak = new THREE.ConeGeometry(0.032, 0.095, 4);
  add(beak, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(0.236, 0.05, 0));
  const tail = new THREE.ConeGeometry(0.055, 0.23, 4);
  tail.scale(1, 0.45, 1);
  add(tail, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.17, 0.005, 0));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return merged;
}

function buildWingGeo(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, -0.008,
        -0.1, 0, 0.22,
        0.08, 0, 0.3,
        0.035, 0, 0.08,
      ],
      3,
    ),
  );
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
  geo.setIndex([0, 1, 3, 1, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

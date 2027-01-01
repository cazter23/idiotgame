import * as THREE from 'three';
import type { Sim, SimEvent } from '../sim/sim';
import { toX, toY } from './coords';
import { activeGarys } from './mountain-kit';

/** Hard cap per scar type so persistent run scarring never grows unbounded. */
export const MAX_SCARS_PER_TYPE = 24;
const EMBER_LIFE = 2.4;
const MAGMA_EMBER_LIFE = 3.2;
const TETHER_SCUFF_LIFE = 1.6;
const FROST_INTERVAL = 0.11;

interface ScarSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  slope: number;
  rot: number;
  sx: number;
  sz: number;
  age: number;
  life: number;
  colorHex: number;
}

interface ScarPool {
  mesh: THREE.InstancedMesh;
  slots: ScarSlot[];
  next: number;
  used: number;
}

function makeSlots(): ScarSlot[] {
  const out: ScarSlot[] = [];
  for (let i = 0; i < MAX_SCARS_PER_TYPE; i++) {
    out.push({ active: false, x: 0, y: 0, z: 0, slope: 0, rot: 0, sx: 1, sz: 1, age: 0, life: 1, colorHex: 0xffb347 });
  }
  return out;
}

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _color = new THREE.Color();

/**
 * Persistent pooled ground decals from the run: lightning scorch rings, boulder impact
 * scuffs and frost skid marks from Ice Surfing. Each type is one InstancedMesh with a
 * fixed 24-slot ring buffer, disabled on low quality and cleared on restart.
 */
export class RunScars {
  readonly group = new THREE.Group();
  private soot: ScarPool;
  private scuff: ScarPool;
  private frost: ScarPool;
  private ember: ScarPool;
  private emberActive = false;
  private frostTimers: [number, number] = [0, 0];
  private rngState = 0x51a7f391;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'runScars';

    const sootGeo = new THREE.RingGeometry(0.54, 0.86, 18);
    const emberGeo = new THREE.RingGeometry(0.22, 0.39, 14);
    const scuffGeo = new THREE.RingGeometry(0.34, 0.58, 9);
    const frostGeo = new THREE.CircleGeometry(1, 12);
    this.geometries = [sootGeo, emberGeo, scuffGeo, frostGeo];

    const sootMat = new THREE.MeshBasicMaterial({
      color: 0x1f181a,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const scuffMat = new THREE.MeshBasicMaterial({
      color: 0x5d5148,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const frostMat = new THREE.MeshBasicMaterial({
      color: 0xd9f4ff,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials = [sootMat, emberMat, scuffMat, frostMat];

    this.soot = this.makePool(sootGeo, sootMat);
    this.ember = this.makePool(emberGeo, emberMat);
    this.scuff = this.makePool(scuffGeo, scuffMat);
    this.frost = this.makePool(frostGeo, frostMat);
    this.group.add(this.soot.mesh, this.ember.mesh, this.scuff.mesh, this.frost.mesh);
  }

  private makePool(geo: THREE.BufferGeometry, mat: THREE.Material): ScarPool {
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_SCARS_PER_TYPE);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.renderOrder = 1;
    if (mat === this.materials[1]) {
      // Prime per-instance colours for the fading additive ember ring.
      _color.setRGB(0, 0, 0);
      for (let i = 0; i < MAX_SCARS_PER_TYPE; i++) mesh.setColorAt(i, _color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return { mesh, slots: makeSlots(), next: 0, used: 0 };
  }

  setQuality(q: 'low' | 'medium' | 'high') {
    this.group.visible = q !== 'low';
  }

  clear() {
    for (const pool of [this.soot, this.scuff, this.frost, this.ember]) {
      for (const slot of pool.slots) slot.active = false;
      pool.next = 0;
      pool.used = 0;
      pool.mesh.count = 0;
    }
    this.emberActive = false;
    this.frostTimers = [0, 0];
    this.rngState = 0x51a7f391;
  }

  /** Active decal counts per type (used by tests to assert ring-buffer bounds). */
  counts() {
    return {
      scorch: this.soot.used,
      ember: this.ember.used,
      scuff: this.scuff.used,
      frost: this.frost.used,
    };
  }

  private rand() {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }

  private onSolidGround(sim: Sim, simX: number): boolean {
    if (sim.level.ponds.some((p) => simX > p.x1 && simX < p.x2)) return false;
    if (sim.level.chasms.some((c) => simX > c.x1 && simX < c.x2)) return false;
    if ((sim.level.lavaPits ?? []).some((p) => simX > p.x1 && simX < p.x2)) return false;
    if ((sim.level.quicksands ?? []).some((p) => simX > p.x1 && simX < p.x2)) return false;
    return true;
  }

  private add(
    pool: ScarPool,
    sim: Sim,
    simX: number,
    scaleMul = 1,
    life = 1,
    sxMul = 1,
    szMul = 1,
    opts?: { z?: number; rot?: number; scale?: number; yOffset?: number; colorHex?: number },
  ): { idx: number; z: number; rot: number; scale: number } {
    const idx = pool.next;
    const slot = pool.slots[idx];
    pool.next = (idx + 1) % MAX_SCARS_PER_TYPE;
    pool.used = Math.min(MAX_SCARS_PER_TYPE, Math.max(pool.used, idx + 1));
    slot.active = true;
    const z = opts?.z ?? -0.35 + this.rand() * 0.7;
    const rot = opts?.rot ?? this.rand() * Math.PI * 2;
    const scale = opts?.scale ?? scaleMul * (0.82 + this.rand() * 0.36);
    slot.x = toX(simX);
    slot.y = toY(sim.terrain.heightAt(simX)) + (opts?.yOffset ?? 0.032);
    slot.z = z;
    slot.slope = -sim.slopeAt(simX);
    slot.rot = rot;
    slot.age = 0;
    slot.life = life;
    slot.colorHex = opts?.colorHex ?? 0xffb347;
    slot.sx = scale * sxMul;
    slot.sz = scale * szMul;
    pool.mesh.count = pool.used;
    this.writeMatrix(pool.mesh, idx, slot, 1);
    pool.mesh.instanceMatrix.needsUpdate = true;
    return { idx, z, rot, scale };
  }

  private writeMatrix(mesh: THREE.InstancedMesh, index: number, slot: ScarSlot, scaleFade = 1) {
    if (!slot.active) {
      _scale.set(0, 0, 0);
      _pos.set(0, 0, 0);
      _mat.compose(_pos, _quat.identity(), _scale);
      mesh.setMatrixAt(index, _mat);
      return;
    }
    _pos.set(slot.x, slot.y, slot.z);
    _euler.set(-Math.PI / 2, 0, slot.slope, 'ZYX');
    _quat.setFromEuler(_euler);
    if (slot.rot !== 0) {
      _spinQuat.setFromAxisAngle(_zAxis, slot.rot);
      _quat.multiply(_spinQuat);
    }
    _scale.set(slot.sx * scaleFade, slot.sz * scaleFade, 1);
    _mat.compose(_pos, _quat, _scale);
    mesh.setMatrixAt(index, _mat);
  }

  private addScorch(sim: Sim, simX: number) {
    if (!this.onSolidGround(sim, simX)) return;
    const placed = this.add(this.soot, sim, simX, 1);
    // Keep the glowing ember ring concentric with its soot ring instead of rolling a second random offset.
    const { idx } = this.add(this.ember, sim, simX, 1, EMBER_LIFE, 1, 1, {
      z: placed.z,
      rot: placed.rot,
      scale: placed.scale,
      yOffset: 0.038,
      colorHex: 0xffb347,
    });
    // The ember ring starts warm and fades additively to black over its life.
    this.ember.mesh.setColorAt(idx, _color.setHex(0xffb347));
    if (this.ember.mesh.instanceColor) this.ember.mesh.instanceColor.needsUpdate = true;
    this.emberActive = true;
  }

  private addMagmaCrater(sim: Sim, simX: number) {
    if (!this.onSolidGround(sim, simX)) return;
    const placed = this.add(this.soot, sim, simX, 0.92);
    const { idx } = this.add(this.ember, sim, simX, 1, MAGMA_EMBER_LIFE, 1.05, 1.05, {
      z: placed.z,
      rot: placed.rot,
      scale: placed.scale,
      yOffset: 0.04,
      colorHex: 0xff6a1a,
    });
    this.ember.mesh.setColorAt(idx, _color.setHex(0xff6a1a));
    if (this.ember.mesh.instanceColor) this.ember.mesh.instanceColor.needsUpdate = true;
    this.emberActive = true;
  }

  private addTetherScuff(sim: Sim, simX: number) {
    if (!this.onSolidGround(sim, simX)) return;
    const { idx } = this.add(this.ember, sim, simX, 1, TETHER_SCUFF_LIFE, 0.65, 0.65, {
      yOffset: 0.036,
      colorHex: 0xffe066,
    });
    this.ember.mesh.setColorAt(idx, _color.setHex(0xffe066));
    if (this.ember.mesh.instanceColor) this.ember.mesh.instanceColor.needsUpdate = true;
    this.emberActive = true;
  }

  onEvents(events: readonly SimEvent[], sim: Sim) {
    if (!this.group.visible) return;
    for (const e of events) {
      if (e.type === 'lightning') {
        this.addScorch(sim, e.x);
      } else if (e.type === 'boulderLanded') {
        if (e.god && this.onSolidGround(sim, e.x)) this.add(this.scuff, sim, e.x, 1.05);
      } else if (e.type === 'boulderSmash') {
        if (this.onSolidGround(sim, e.x)) this.add(this.scuff, sim, e.x, Math.min(1.35, 0.72 + e.r * 0.01));
      } else if (e.type === 'lavaSplash') {
        // Only stamp cooling magma craters when the splash actually hits near solid ground (skip mid-air catches).
        if (Math.abs(sim.terrain.heightAt(e.x) - e.y) <= 65) {
          this.addMagmaCrater(sim, e.x);
        }
      } else if (e.type === 'tetherSpawn') {
        if (Math.abs(sim.terrain.heightAt(e.x) - e.y) <= 90) {
          this.addTetherScuff(sim, e.x);
        }
      }
    }
  }

  update(dt: number, sim: Sim) {
    if (!this.group.visible) return;

    if (this.emberActive) {
      let anyActive = false;
      for (let i = 0; i < this.ember.used; i++) {
        const slot = this.ember.slots[i];
        if (!slot.active) {
          this.writeMatrix(this.ember.mesh, i, slot, 0);
          this.ember.mesh.setColorAt(i, _color.setRGB(0, 0, 0));
          continue;
        }
        slot.age += dt;
        const k = slot.age / slot.life;
        if (k >= 1) {
          slot.active = false;
          this.writeMatrix(this.ember.mesh, i, slot, 0);
          this.ember.mesh.setColorAt(i, _color.setRGB(0, 0, 0));
          continue;
        }
        anyActive = true;
        const fade = 1 - k;
        this.writeMatrix(this.ember.mesh, i, slot, 0.85 + fade * 0.3);
        _color.setHex(slot.colorHex).multiplyScalar(fade * fade);
        this.ember.mesh.setColorAt(i, _color);
      }
      // Inactive slots beyond the live cursor may still be left from earlier wraps; zero their scale.
      this.ember.mesh.count = this.ember.used;
      this.ember.mesh.instanceMatrix.needsUpdate = true;
      if (this.ember.mesh.instanceColor) this.ember.mesh.instanceColor.needsUpdate = true;
      if (!anyActive) {
        this.emberActive = false;
        this.ember.mesh.count = 0;
      }
    }

    const garys = activeGarys(sim);
    for (let slot = 0; slot < Math.min(2, garys.length); slot++) {
      const g = garys[slot];
      if (g.isSurfing(sim.now)) {
        this.frostTimers[slot] += dt;
        while (this.frostTimers[slot] >= FROST_INTERVAL) {
          this.frostTimers[slot] -= FROST_INTERVAL;
          // Frost skids are elongated smears aligned along the trail slope (rot = 0).
          if (this.onSolidGround(sim, g.x)) {
            this.add(this.frost, sim, g.x, 0.82, 1, 1.55, 0.55, { rot: 0 });
          }
        }
      } else {
        this.frostTimers[slot] = 0;
      }
    }
    if (garys.length < 2) this.frostTimers[1] = 0;
  }

  dispose() {
    this.group.removeFromParent();
    for (const mesh of [this.soot.mesh, this.ember.mesh, this.scuff.mesh, this.frost.mesh]) mesh.dispose();
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
  }
}

import * as THREE from 'three';
import type { GhostSample, Sim } from '../sim/sim';
import { makeGary, type GaryRig } from './gary-model';
import { SIDE_YAW } from './gary-animation';
import { toX, toY } from './coords';
import { sampleGhostAt, type GhostPoint } from '../ui/sprint-ghost';

const GHOST_Z = -0.38;
const GHOST_OPACITY = 0.42;
const FINISHED_OPACITY = 0.28;

/** Translucent golden PB ghost: a lightweight visual-only Gary rig following a recorded trail. */
export class GhostView {
  readonly root: THREE.Group;
  readonly rig: GaryRig;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly halo: THREE.Mesh;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly haloGeo: THREE.TorusGeometry;
  private samples: readonly GhostSample[] | null = null;
  private enabled = false;
  private disposed = false;

  constructor(private scene: THREE.Scene) {
    this.rig = makeGary();
    this.root = this.rig.root;
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffd65c,
      transparent: true,
      opacity: GHOST_OPACITY,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = this.material;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      // Hide inverted-hull outline shells so translucent gold limbs don't double-render.
      if (mesh.name === 'outline') mesh.visible = false;
    });

    this.haloGeo = new THREE.TorusGeometry(0.24, 0.045, 8, 20);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xfff1a8,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.halo = new THREE.Mesh(this.haloGeo, this.haloMat);
    this.halo.position.set(0, 1.58, 0);
    this.halo.rotation.x = -0.18;
    this.halo.renderOrder = 2;
    this.halo.castShadow = false;
    this.root.add(this.halo);
    this.root.position.z = GHOST_Z;
    this.root.visible = false;
    this.scene.add(this.root);
  }

  setGhost(samples: readonly GhostSample[] | null, enabled: boolean) {
    this.enabled = enabled;
    this.samples = enabled && samples && samples.length >= 2 ? samples : null;
    this.root.visible = this.enabled && this.samples !== null;
  }

  update(sim: Sim, dt: number) {
    if (this.disposed) return;
    if (sim.mode !== 'sprint' || !this.enabled || !this.samples) {
      this.root.visible = false;
      return;
    }
    const clockMs = sim.runTimeMs ?? sim.now;
    const pt = sampleGhostAt(this.samples, clockMs);
    if (!pt) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    const time = sim.now / 1000;
    const baseY = toY(pt.y);
    const frozen = sim.won || (Boolean(sim.modifiers.ironGary) && !sim.gary.alive);
    const bob = pt.finished || frozen ? Math.sin(time * 3.2) * 0.05 : 0;
    this.root.position.set(toX(pt.x), baseY + bob, GHOST_Z);
    this.applyPose(frozen ? { ...pt, vx: 0 } : pt, clockMs);
    this.material.opacity = pt.finished ? FINISHED_OPACITY : GHOST_OPACITY;
    this.haloMat.opacity = pt.finished ? 0.52 : 0.85;
    this.halo.position.y = 1.58 + Math.sin(time * 2.2) * 0.03;
    void dt;
  }

  private applyPose(pt: GhostPoint, now: number) {
    const r = this.rig;
    const speed = Math.abs(pt.vx);
    const run = Math.min(1, speed / 180);
    const phase = (now / 1000) * (6 + run * 7);
    const swing = Math.sin(phase) * 0.72 * run;
    r.body.rotation.y = SIDE_YAW * pt.facing;
    r.root.rotation.z = -pt.facing * 0.12 * run;
    r.torso.rotation.x = 0.1 * run;
    r.hipL.rotation.x = swing;
    r.hipR.rotation.x = -swing;
    r.kneeL.rotation.x = Math.max(0, -Math.sin(phase)) * 0.9 * run;
    r.kneeR.rotation.x = Math.max(0, Math.sin(phase)) * 0.9 * run;
    r.shoulderL.rotation.x = -swing * 0.9;
    r.shoulderR.rotation.x = swing * 0.9;
    r.elbowL.rotation.x = 0.25 + run * 0.45;
    r.elbowR.rotation.x = 0.25 + run * 0.45;
  }

  progress(sim: Sim): number | null {
    if (sim.mode !== 'sprint' || !this.enabled || !this.samples) return null;
    const pt = sampleGhostAt(this.samples, sim.runTimeMs ?? sim.now);
    if (!pt) return null;
    const span = sim.level.summitX - sim.level.start.x;
    if (span <= 0) return 0;
    return Math.max(0, Math.min(1, (pt.x - sim.level.start.x) / span));
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.root);
    this.root.visible = false;
    this.haloGeo.dispose();
    this.material.dispose();
    this.haloMat.dispose();
    this.samples = null;
    this.enabled = false;
  }
}

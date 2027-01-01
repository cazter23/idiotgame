import * as THREE from 'three';
import { flumeTroughY, type BlunderRiderState, type BlunderRun } from '../sim/blunder';
import type { Gary } from '../sim/gary';
import type { Sim } from '../sim/sim';
import { toX, toY } from './coords';
import type { GaryRig } from './gary-model';
import { makeGroup as group } from './mountain-kit';
import { fallsTime, shaderTime, type BlunderContext, type BlunderMove } from './blunder/materials';
import { buildLogPile, buildLookoutTower, buildSuspensionBridge } from './blunder/bridge-lookout';
import { buildBarrelCreek, buildFlume, buildFlumeLogMesh, buildHoneyBarrelMesh } from './blunder/rides-props';
import { buildSupercell } from './blunder/supercell-fx';
import { buildApiary, buildCookhouse, buildCrane, buildSeesaw } from './blunder/yard-props';

/**
 * 3D view for Mt. Blunder's 5-Act set-piece director (BlunderRun).
 * All geometries & special shaders are module-shared for zero GPU leaks across restarts.
 */
export class BlunderView {
  private reducedMotion = false;
  private root = new THREE.Group();
  private run?: BlunderRun;
  private generation = -1;
  private moves: BlunderMove[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.scale.setScalar(1 / 40);
    scene.add(this.root);
  }

  private build(sim: Sim, b: BlunderRun) {
    const ctx: BlunderContext = {
      root: this.root,
      sim,
      moves: this.moves,
      reducedMotion: () => this.reducedMotion,
    };

    // Act 1A: Ranger Apiary Yard + Honey Shed
    buildApiary(ctx);
    // Act 1B: Runaway Honey Barrel, Orchard Crates, Low Pine Arch & Creek Rapids
    buildBarrelCreek(ctx);
    // Act 2A: Walkable Scenic Crag (tourist landmark west of the launch)
    buildSeesaw(ctx);
    // Act 2B: Suspension Bridge + Layered Canyon
    buildSuspensionBridge(ctx, b);
    // Act 3A: Lumberyard Dominoes (Crane, Log Cradle, Cookhouse)
    buildCrane(ctx);
    buildLogPile(ctx, b);
    buildCookhouse(ctx);
    // Act 3B: Ribbed Cedar Log Flume
    buildFlume(ctx);
    // Act 4B: Condemned Fire Lookout Tower
    buildLookoutTower(ctx);
    // Act 5: Stalking Supercell + Weather-Vane + Debris Pool
    buildSupercell(ctx, b);
  }

  private p2Barrel: THREE.Group | null = null;
  private p2FlumeLog: THREE.Group | null = null;
  private p2BowWake: THREE.Mesh | null = null;

  private ensureP2Barrel(): THREE.Group {
    if (this.p2Barrel) return this.p2Barrel;
    const g = group(this.root, 0, 0, 0);
    buildHoneyBarrelMesh(g, 0x5cc8ff);
    this.p2Barrel = g;
    return g;
  }

  private ensureP2FlumeLog(): THREE.Group {
    if (this.p2FlumeLog) return this.p2FlumeLog;
    const g = group(this.root, 0, 0, 0);
    this.p2BowWake = buildFlumeLogMesh(g, 0x5cc8ff);
    this.p2FlumeLog = g;
    return g;
  }

  private clear() {
    this.root.clear();
    this.moves = [];
    this.p2Barrel = null;
    this.p2FlumeLog = null;
    this.p2BowWake = null;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.root);
  }

  private poseBlunderRider(
    rig: GaryRig,
    g: Gary,
    r: BlunderRiderState,
    t: number,
    alpha: number,
    supercellLocking: boolean,
  ) {
    if (r.ride === 'barrel') {
      const bx = THREE.MathUtils.lerp(r.previousBarrelX, r.barrelX, alpha);
      const by = THREE.MathUtils.lerp(r.previousBarrelY, r.barrelY, alpha);
      const runCycle = t * 18;
      rig.root.position.set(toX(bx), toY(by - 23), 0);
      rig.root.rotation.z = Math.sin(runCycle * 0.5) * 0.14;
      rig.body.rotation.set(0, 1.24, 0);
      rig.body.position.y = 0.08 + Math.abs(Math.sin(runCycle)) * 0.07;
      rig.body.scale.setScalar(1);
      rig.hipL.rotation.x = Math.sin(runCycle) * 0.95;
      rig.hipR.rotation.x = -Math.sin(runCycle) * 0.95;
      rig.kneeL.rotation.x = Math.max(0, -Math.sin(runCycle)) * 0.85;
      rig.kneeR.rotation.x = Math.max(0, Math.sin(runCycle)) * 0.85;
      rig.torso.rotation.x = 0.12;
      rig.head.rotation.set(-0.1, 0, 0);
      rig.hat.rotation.set(-0.22 + Math.sin(runCycle) * 0.14, 0, 0);
      rig.shoulderL.rotation.set(0, 0, -2.0 + Math.sin(runCycle * 0.8) * 0.45);
      rig.shoulderR.rotation.set(0, 0, 2.0 + Math.sin(runCycle * 0.8) * 0.45);
      rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.35;
    } else if (r.ride === 'flume') {
      const lx = THREE.MathUtils.lerp(r.previousFlumeLogX, r.flumeLogX, alpha);
      const ly = THREE.MathUtils.lerp(r.previousFlumeLogY, r.flumeLogY, alpha);
      const hopping = g.y < flumeTroughY(g.x) - 52;
      if (!hopping) {
        const surfWave = Math.sin(t * 14) * 0.08;
        rig.root.position.set(toX(lx), toY(ly - 18), 0);
        rig.root.rotation.z = -0.22 + surfWave;
        rig.body.rotation.set(0, 0.72, 0);
        rig.body.position.y = 0.04;
        rig.body.scale.setScalar(1);
        rig.hipL.rotation.x = -0.55;
        rig.hipR.rotation.x = 0.45;
        rig.kneeL.rotation.x = 0.65;
        rig.kneeR.rotation.x = 0.55;
        rig.torso.rotation.x = -0.1;
        rig.head.rotation.set(0.05, 0.35, 0);
        rig.hat.rotation.set(-0.28, 0, 0);
        rig.shoulderL.rotation.set(-0.2, 0, -1.85 + surfWave * 2);
        rig.shoulderR.rotation.set(-0.2, 0, 1.85 + surfWave * 2);
        rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.4;
      }
    } else if (supercellLocking) {
      rig.hat.rotation.x = -0.55 + Math.sin(t * 36) * 0.14;
    }
  }

  /** Update BlunderView meshes and lock Gary's rig cleanly during Honey Barrel / Log Flume rides. */
  update(sim: Sim, rig: GaryRig, title: boolean, alpha = 1, reducedMotion = false, rig2?: GaryRig) {
    this.reducedMotion = reducedMotion;
    const b = sim.blunder;
    if (!b) {
      if (this.run) {
        this.clear();
        this.run = undefined;
        this.generation = -1;
      }
      this.root.visible = false;
      return;
    }
    if (b !== this.run || this.generation !== b.generation) {
      this.clear();
      this.run = b;
      this.generation = b.generation;
      this.build(sim, b);
    }
    this.root.visible = !title;
    const t = sim.now / 1000;
    shaderTime.value = t;
    fallsTime.value = reducedMotion ? 0 : t;
    for (const move of this.moves) move(b, t, alpha);

    const g = sim.gary;
    if (title) {
      if (this.p2Barrel) this.p2Barrel.visible = false;
      if (this.p2FlumeLog) this.p2FlumeLog.visible = false;
      return;
    }

    if (g.alive) {
      this.poseBlunderRider(rig, g, b.riderFor(1), t, alpha, b.supercellState === 'locking');
    }

    // Double Booking: outlined sky-blue-trimmed P2 barrel/flume visuals and full ride animations.
    if (sim.doubleBooking && sim.gary2 && rig2) {
      const g2 = sim.gary2;
      const r2 = b.riderFor(2);
      if (g2.alive && r2.ride === 'barrel') {
        const bx = THREE.MathUtils.lerp(r2.previousBarrelX, r2.barrelX, alpha);
        const by = THREE.MathUtils.lerp(r2.previousBarrelY, r2.barrelY, alpha);
        const ang = THREE.MathUtils.lerp(r2.previousBarrelAngle, r2.barrelAngle, alpha);
        const mesh = this.ensureP2Barrel();
        mesh.visible = true;
        mesh.position.set(bx, -by, 0);
        mesh.rotation.z = -ang;
      } else if (this.p2Barrel) {
        this.p2Barrel.visible = false;
      }
      if (g2.alive && r2.ride === 'flume') {
        const lx = THREE.MathUtils.lerp(r2.previousFlumeLogX, r2.flumeLogX, alpha);
        const ly = THREE.MathUtils.lerp(r2.previousFlumeLogY, r2.flumeLogY, alpha);
        const logAng = THREE.MathUtils.lerp(r2.previousFlumeLogAngle, r2.flumeLogAngle, alpha);
        const bob = r2.flumeLogFree ? 0 : Math.sin(t * 16) * 2.5;
        const mesh = this.ensureP2FlumeLog();
        mesh.visible = true;
        mesh.position.set(lx, -ly + bob, 0);
        mesh.rotation.z = -logAng;
        if (this.p2BowWake) this.p2BowWake.visible = !r2.flumeLogFree || !r2.flumeLogFloating;
      } else if (this.p2FlumeLog) {
        this.p2FlumeLog.visible = false;
      }
      if (g2.alive) {
        this.poseBlunderRider(rig2, g2, r2, t, alpha, b.supercellState === 'locking');
      }
    } else {
      if (this.p2Barrel) this.p2Barrel.visible = false;
      if (this.p2FlumeLog) this.p2FlumeLog.visible = false;
    }
  }
}

import * as THREE from 'three';
import { Spindrift } from './resort-detail';
import { cableY, type WinterRiderState, type WinterRun } from '../sim/winter';
import { resort } from '../sim/levels/resort';
import { WIPEOUT } from '../sim/config';
import type { Sim } from '../sim/sim';
import type { Gary } from '../sim/gary';
import { toX, toY } from './coords';
import type { GaryRig } from './gary-model';
import { ICO_GEO as snow } from './mountain-kit';
import {
  P2_SKY,
  chair,
  cherry,
  honey,
  makeSnowballShell,
  rideAngle,
  shape,
  vehicle,
  white,
  type WinterContext,
  type WinterMove,
} from './winter/materials';
import { buildResortGaps, buildResortProps } from './winter/resort-trail';
import {
  buildChairAndRiderGear,
  buildDebris,
  buildDriftsAndMitten,
  buildResortMarkers,
} from './winter/resort-structures';
import { buildAvalanche, buildFrozenRiver, buildLake } from './winter/resort-motion';

/** Construct once per active course. All geometry and materials are shared across restarts. */
export class WinterView {
  private root = new THREE.Group();
  private drift = new Spindrift();
  private beard = new THREE.Group();
  private collar = new THREE.Group();
  private neckWorld = new THREE.Vector3();
  private scarfRef?: THREE.Group;
  private beaconMat = new THREE.MeshBasicMaterial({ color: cherry });
  private paddleMat10?: THREE.MeshBasicMaterial;
  private paddleMat2?: THREE.MeshBasicMaterial;
  private ownedMats: THREE.Material[] = [];
  private ownedTexs: THREE.Texture[] = [];
  private liftedHat?: { hat: THREE.Object3D; y: number };
  private run?: WinterRun;
  private generation = -1;
  private moves: WinterMove[] = [];
  constructor(private readonly scene: THREE.Scene) {
    this.root.scale.setScalar(1 / 40);
    scene.add(this.root);
    for (let i = -2; i <= 2; i++) {
      shape(this.beard, white, i * .068, Math.abs(i) * .035, .21 - i * i * .01, .12, .135, .12, 0, snow);
    }
    // Wrapped wool scarf collar attached directly to Gary's torso neck pivot so it never floats detached.
    const band = shape(this.collar, cherry, 0, 0.34, 0.0, 0.38, 0.11, 0.34, 0, snow);
    band.rotation.x = 0.08;
    shape(this.collar, honey, -0.14, 0.31, 0.08, 0.12, 0.11, 0.12, 0.25, snow);
  }

  private build(sim: Sim, w: WinterRun) {
    const root = this.root;
    const moves = this.moves;
    root.add(this.drift.mesh);
    moves.push((s, _t, x) => this.drift.update(sim, s, x, sim.gary.feetY));
    const ctx: WinterContext = { root, sim, moves };
    buildResortGaps(ctx);
    buildResortMarkers(ctx);
    buildResortProps(ctx, w);
    buildDriftsAndMitten(ctx, w);
    buildFrozenRiver(ctx);
    buildLake(ctx, w);
    const paddle = { mat10: this.paddleMat10, mat2: this.paddleMat2 };
    this.scarfRef = buildChairAndRiderGear(ctx, {
      beaconMat: this.beaconMat,
      ownedMats: this.ownedMats,
      ownedTexs: this.ownedTexs,
      paddle,
    });
    this.paddleMat10 = paddle.mat10;
    this.paddleMat2 = paddle.mat2;
    buildDebris(ctx);
    buildAvalanche(ctx);
  }

  dispose() {
    if (this.liftedHat) {
      this.liftedHat.hat.position.y = this.liftedHat.y;
      this.liftedHat = undefined;
    }
    this.root.clear();
    this.moves.length = 0;
    this.scarfRef = undefined;
    for (const m of this.ownedMats) m.dispose();
    for (const tex of this.ownedTexs) tex.dispose();
    this.ownedMats.length = 0;
    this.ownedTexs.length = 0;
    this.paddleMat10 = undefined;
    this.paddleMat2 = undefined;
    this.beaconMat.dispose();
    this.drift.mesh.geometry.dispose();
    (this.drift.mesh.material as THREE.Material).dispose();
    this.drift.mesh.dispose();
    this.beard.removeFromParent();
    this.collar.removeFromParent();
    this.disposeP2Rides();
    this.scene.remove(this.root);
  }

  private p2Sled: THREE.Group | null = null;
  private p2Board: THREE.Group | null = null;
  private p2Ball: THREE.Group | null = null;
  private p2Chair: THREE.Group | null = null;

  private disposeP2Rides() {
    this.p2Sled = null;
    this.p2Board = null;
    this.p2Ball = null;
    this.p2Chair = null;
  }

  private ensureP2Mesh(kind: 'sled' | 'board' | 'ball' | 'chair'): THREE.Group {
    if (kind === 'sled') {
      if (!this.p2Sled) this.p2Sled = vehicle(this.root, 'sled', P2_SKY);
      return this.p2Sled;
    }
    if (kind === 'board') {
      if (!this.p2Board) this.p2Board = vehicle(this.root, 'board', P2_SKY);
      return this.p2Board;
    }
    if (kind === 'ball') {
      if (!this.p2Ball) this.p2Ball = makeSnowballShell(this.root, P2_SKY);
      return this.p2Ball;
    }
    if (!this.p2Chair) this.p2Chair = vehicle(this.root, 'chair', P2_SKY);
    return this.p2Chair;
  }

  private poseRider(
    sim: Sim,
    w: WinterRun,
    r: WinterRiderState,
    g: Gary,
    rig: GaryRig,
    gx: number,
    gy: number,
    feetY: number,
    a: number,
    trackHatAndScarf: boolean,
  ) {
    if (r.ride === 'ball') {
      const spin = Math.abs(r.spin - r.previousSpin) < Math.PI ? THREE.MathUtils.lerp(r.previousSpin, r.spin, a) : r.spin;
      rig.root.position.set(toX(gx), toY(feetY - r.radius) + .03, r.radius / 40 * 1.03);
      rig.root.rotation.z = Math.atan2(-Math.sin(spin), Math.cos(spin));
      rig.body.scale.setScalar(.78);
    } else if (r.ride) {
      const t = sim.now / 1000;
      const seated = r.ride === 'sled' || (r.ride === 'chair' && !r.standing);
      const grounded = g.grounded(sim.now);
      const speedFrac = THREE.MathUtils.clamp(Math.abs(g.body.velocity.x) / WIPEOUT.rideLimit, 0, 1);
      const braking = sim.now < r.brakingUntil ? (r.brakingUntil - sim.now) / WIPEOUT.brakeMs : 0;
      const carveEnv = sim.now < r.carveUntil ? Math.sin(((r.carveUntil - sim.now) / 520) * Math.PI) : 0;
      const landAge = (sim.now - r.landedAt) / 1000;
      const landSquash = landAge >= 0 && landAge < .26 ? Math.sin(landAge / .26 * Math.PI) * .18 : 0;
      const swing = THREE.MathUtils.lerp(r.previousSwing, r.swing, a);
      const angle = rideAngle(r, sim.now, a);
      const buzz = grounded && r.ride !== 'chair' ? Math.sin(t * 42) * speedFrac * .018 : 0;
      if (r.ride === 'chair') {
        // Lock Gary cleanly on top of the cushion (seatUp=-8, +5 forward along chair frame) with back against backrest.
        const chairX = THREE.MathUtils.lerp(r.previousChairX, r.chairX, a);
        const seatX = chairX + Math.sin(swing) * WIPEOUT.liftArm;
        const seatY = -cableY(chairX) - Math.cos(swing) * WIPEOUT.liftArm;
        const seatUp = r.standing ? 11 : -8;
        const seatFwd = r.standing ? 9 : 4;
        const cx = seatX - Math.sin(swing) * seatUp + Math.cos(swing) * seatFwd;
        const cy = seatY + Math.cos(swing) * seatUp + Math.sin(swing) * seatFwd;
        rig.root.position.set(cx / 40, cy / 40, 0);
        rig.root.rotation.z = swing;
        rig.body.rotation.set(0, 1.28, 0);
        rig.body.position.y = seated ? .12 : .24;
        rig.body.scale.setScalar(1);
      } else {
        rig.root.position.set(toX(gx), toY(gy) + buzz, carveEnv * .35);
        rig.root.rotation.z = -angle;
        rig.body.rotation.y = r.ride === 'board' ? .52 + carveEnv * .25 : 1.24 - carveEnv * .35;
        rig.body.rotation.z = carveEnv * .28;
        rig.body.position.y = (seated ? -.18 : .13) - landSquash * .22;
        rig.body.scale.set(1 + landSquash * .2, 1 - landSquash * .35, 1 + landSquash * .2);
      }

      if (r.ride === 'sled') {
        const panic = !grounded ? 1 : 0;
        const brace = braking * .55;
        const tuck = speedFrac * .28 * (1 - braking) * (1 - panic);
        rig.hipL.rotation.x = -1.38 - brace * .32 + panic * Math.sin(t * 20) * .28;
        rig.hipR.rotation.x = -1.38 - brace * .32 - panic * Math.sin(t * 20) * .28;
        rig.kneeL.rotation.x = .34 - brace * .2 + panic * .25;
        rig.kneeR.rotation.x = .34 - brace * .2 + panic * .25;
        rig.torso.rotation.x = -.14 + tuck - brace * .48 - panic * .22;
        rig.head.rotation.x = -tuck * .7 + brace * .25;
        rig.head.rotation.y = carveEnv * .55;
        rig.hat.rotation.x = -.12 - speedFrac * .22 - panic * .18;
        const wave = panic ? Math.sin(t * 24) * .35 : Math.sin(t * 16) * speedFrac * .06;
        const arms = panic ? 2.45 : .58 + brace * .55;
        rig.shoulderL.rotation.z = -(arms + wave);
        rig.shoulderR.rotation.z = arms - wave;
        rig.shoulderL.rotation.x = panic ? -.3 : .45 - brace * .65;
        rig.shoulderR.rotation.x = panic ? -.3 : .45 - brace * .65;
        rig.elbowL.rotation.x = rig.elbowR.rotation.x = panic ? -.25 : -.65 - brace * .35;
      } else if (r.ride === 'board') {
        const air = !grounded ? 1 : 0;
        const trick = THREE.MathUtils.clamp((sim.now - r.flipAt) / 520, 0, 1);
        const grab = Math.sin(trick * Math.PI) ** 2;
        const lip = resort.boardFlips.find(f => gx < f.x && gx > f.x - 150);
        const coil = lip && grounded ? 1 - (lip.x - gx) / 150 : 0;
        const crouch = .22 + landSquash * 1.4 + speedFrac * .15 + grab * .53 + coil * .36;
        rig.body.position.y -= .22 * grab + .11 * coil;
        rig.body.rotation.y += r.flipDirection * grab * .56;
        rig.head.rotation.x = -.25 * grab + .14 * coil;
        rig.hipL.rotation.x = rig.hipR.rotation.x = -.44 - crouch;
        rig.kneeL.rotation.x = rig.kneeR.rotation.x = .76 + crouch * 1.1;
        rig.torso.rotation.x = .18 + crouch * .35 - air * .15;
        rig.head.rotation.y = carveEnv * .45;
        const bal = air ? Math.sin(t * 18) * .28 + THREE.MathUtils.clamp(r.omega * 10, -.5, .5) : Math.sin(t * 10) * .12;
        rig.shoulderL.rotation.z = -(1.45 + air * .6 + bal);
        rig.shoulderR.rotation.z = 1.45 + air * .6 - bal;
        rig.elbowL.rotation.x = rig.elbowR.rotation.x = -.35;
        rig.shoulderL.rotation.z *= 1 - grab * .89;
        rig.shoulderL.rotation.x = -.85 * grab;
        rig.shoulderR.rotation.x = .7 * grab;
        rig.elbowL.rotation.x -= .66 * grab;
        rig.kneeL.rotation.x += .45 * grab;
        rig.hipL.rotation.x -= .32 * grab;
      } else {
        // Chairlift 3-phase custom animation:
        // 1) cruising: relaxed lean against backrest, thighs flat on cushion, calves hanging over lip, hand on bar
        // 2) high cableStress: tense forward hunch, both hands clutching safety bar, nervously glancing up at pulley
        // 3) standing: braced on seat edge leaning forward, waving proudly toward the summit.
        const strain = w.cableStress;
        const tremor = strain > .35 ? Math.sin(t * 36) * .06 * strain : 0;
        rig.hipL.rotation.x = rig.hipR.rotation.x = seated ? -1.48 : -.32;
        const kick = Math.sin(t * 3.6) * (1 - strain * .6) * .28;
        rig.kneeL.rotation.x = seated ? 1.44 + kick : .44;
        rig.kneeR.rotation.x = seated ? 1.44 - kick : .44;
        rig.bootL.rotation.x = rig.bootR.rotation.x = seated ? .12 : 0;
        rig.torso.rotation.x = seated ? -.14 + strain * .38 + tremor : .1 + Math.sin(t * 3.2) * .04;
        rig.head.rotation.y = strain > .35 ? -.22 : 0;
        rig.head.rotation.x = r.standing ? -.24 * strain : seated ? .06 - strain * .52 : .04;
        rig.hat.rotation.x = -.05 - .14 * strain;
        const wave = r.standing ? Math.sin(t * 7.5) * .36 : 0;
        if (r.standing) {
          rig.shoulderL.rotation.z = -(.62);
          rig.shoulderR.rotation.z = 2.4 - wave;
          rig.shoulderL.rotation.x = -.75;
          rig.shoulderR.rotation.x = -.15;
          rig.elbowL.rotation.x = -.55;
          rig.elbowR.rotation.x = -.22;
        } else {
          rig.shoulderL.rotation.z = -(.22 + tremor);
          rig.shoulderR.rotation.z = .22 - tremor;
          rig.shoulderL.rotation.x = rig.shoulderR.rotation.x = -.95 - strain * .18;
          rig.elbowL.rotation.x = rig.elbowR.rotation.x = -.52 - strain * .28;
        }
      }
      if (sim.now < r.tumbleUntil) {
        const progress = (r.tumbleUntil - sim.now) / WIPEOUT.remountMs;
        if (trackHatAndScarf && r.ride === 'sled') {
          this.liftedHat = { hat: rig.hat, y: rig.hat.position.y };
          rig.hat.position.y += Math.sin(progress * Math.PI) * .45;
        }
        const squash = Math.sin(Math.min(1, (1 - progress) * 5) * Math.PI);
        rig.body.scale.set(1 + squash * .42, 1 - squash * .46, 1);
        rig.head.rotation.x = -.45 * Math.sin(progress * Math.PI);
        rig.shoulderL.rotation.z = -2.7 * progress;
        rig.shoulderR.rotation.z = 2.7 * progress;
        rig.root.rotation.z += progress * Math.PI * 2;
        rig.root.position.y += Math.sin(progress * Math.PI) * .65;
      }
      // Snap trailing scarf anchor to the live posed neck collar with zero 1-frame lag.
      if (trackHatAndScarf && this.scarfRef && (r.ride === 'sled' || r.ride === 'board')) {
        rig.root.updateMatrixWorld(true);
        this.collar.getWorldPosition(this.neckWorld);
        this.scarfRef.position.set(this.neckWorld.x * 40 - 2, this.neckWorld.y * 40 + 4, this.neckWorld.z * 40 - 2);
      }
    } else if (sim.now < r.tumbleUntil) {
      rig.root.rotation.z = (r.tumbleUntil - sim.now) * .013;
      rig.root.position.y += .36;
      rig.body.rotation.z = 0;
    } else {
      rig.body.rotation.z = 0;
    }
  }

  update(sim: Sim, rig: GaryRig, title: boolean, alpha = 1, rig2?: GaryRig) {
    if (this.liftedHat) {
      this.liftedHat.hat.position.y = this.liftedHat.y;
      this.liftedHat = undefined;
    }
    this.beard.visible = false;
    this.collar.visible = false;
    const w = sim.winter;
    if (this.run !== w || this.generation !== (w?.generation ?? -1)) {
      this.generation = w?.generation ?? -1;
      this.disposeP2Rides();
      this.root.clear();
      this.moves.length = 0;
      this.scarfRef = undefined;
      this.run = w;
      if (w) this.build(sim, w);
    }
    this.root.visible = !!w && !title;
    if (!w || title) return;
    const g = sim.gary;
    const stepSq = (g.x - g.previousX) ** 2 + (g.y - g.previousY) ** 2;
    const a = stepSq < 2500 ? alpha : 1;
    const gx = THREE.MathUtils.lerp(g.previousX, g.x, a);
    const gy = THREE.MathUtils.lerp(g.previousY, g.y, a);
    const feetY = THREE.MathUtils.lerp(g.previousFeetY, g.feetY, a);
    for (const move of this.moves) move(w, sim.now / 1000, gx, a);
    const hideP2Rides = () => {
      if (this.p2Sled) this.p2Sled.visible = false;
      if (this.p2Board) this.p2Board.visible = false;
      if (this.p2Ball) this.p2Ball.visible = false;
      if (this.p2Chair) this.p2Chair.visible = false;
    };
    const updateP2 = () => {
      if (!sim.doubleBooking || !sim.gary2 || !rig2 || !sim.gary2.alive || sim.won) {
        hideP2Rides();
        return;
      }
      const g2 = sim.gary2;
      const r2 = w.riderFor(2);
      const t = sim.now / 1000;
      const s2 = (g2.x - g2.previousX) ** 2 + (g2.y - g2.previousY) ** 2;
      const a2 = s2 < 2500 ? alpha : 1;
      const x2 = THREE.MathUtils.lerp(g2.previousX, g2.x, a2);
      const y2 = THREE.MathUtils.lerp(g2.previousY, g2.y, a2);
      const fy2 = THREE.MathUtils.lerp(g2.previousFeetY, g2.feetY, a2);
      hideP2Rides();
      if (r2.ride === 'sled' || r2.ride === 'board') {
        const m = this.ensureP2Mesh(r2.ride);
        const angle = rideAngle(r2, sim.now, a2);
        const landAge = t - r2.landedAt / 1000;
        const squash = landAge >= 0 && landAge < .26 ? Math.sin(landAge / .26 * Math.PI) * .16 : 0;
        const carveLeft = r2.carveUntil / 1000 - t;
        const carveEnv = carveLeft > 0 ? Math.sin(Math.min(1, carveLeft / .52) * Math.PI) : 0;
        const buzz = g2.grounded(sim.now) ? Math.sin(t * 42) * Math.min(.7, Math.abs(g2.body.velocity.x) * .05) : 0;
        const offset = r2.ride === 'board' ? fy2 - y2 : 0;
        m.visible = true;
        m.position.set(x2 - offset * Math.sin(angle), -fy2 + buzz + offset * (1 - Math.cos(angle)), carveEnv * 14);
        m.rotation.z = -angle;
        m.rotation.x = carveEnv * .22;
        m.scale.set(1 + squash * .45, 1 - squash, 1);
      } else if (r2.ride === 'ball') {
        const m = this.ensureP2Mesh('ball');
        const spin = Math.abs(r2.spin - r2.previousSpin) < Math.PI ? THREE.MathUtils.lerp(r2.previousSpin, r2.spin, a2) : r2.spin;
        m.visible = true;
        m.scale.setScalar(r2.radius);
        m.position.set(x2, -(fy2 - r2.radius), 0);
        m.rotation.z = -spin;
      } else if (r2.ride === 'chair') {
        const cx = THREE.MathUtils.lerp(r2.previousChairX, r2.chairX, a2);
        const sw = THREE.MathUtils.lerp(r2.previousSwing, r2.swing, a2);
        const m = this.ensureP2Mesh('chair');
        m.visible = true;
        m.position.set(cx + Math.sin(sw) * WIPEOUT.liftArm, -cableY(cx) - Math.cos(sw) * WIPEOUT.liftArm, 0);
        m.rotation.z = sw;
      }
      this.poseRider(sim, w, r2, g2, rig2, x2, y2, fy2, a2, false);
    };
    updateP2();
    if (!g.alive || sim.won) return;
    if (gx < chair.x && w.drifts.some(d => d.tunnel)) {
      if (this.beard.parent !== rig.head) rig.head.add(this.beard);
      this.beard.visible = true;
    }
    if (w.ride === 'sled' || w.ride === 'board') {
      if (this.collar.parent !== rig.torso) rig.torso.add(this.collar);
      this.collar.visible = true;
    }
    this.poseRider(sim, w, w.riderFor(1), g, rig, gx, gy, feetY, a, true);
  }
}

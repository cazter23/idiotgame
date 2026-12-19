import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { GARY, RAGDOLL } from '../sim/config';
import { wrap, type Ragdoll } from '../sim/ragdoll';
import { makeGary, makeStar, type GaryRig } from './gary-model';
import { fromX, toX, toY } from './coords';

const lerp = THREE.MathUtils.lerp;

/** Turn toward the camera a bit so we see his face while he walks sideways. */
const SIDE_YAW = Math.PI / 2 - 0.8;
/** More side-on while ragdolling, so the 3D limbs line up with the 2D physics. */
const RAGDOLL_YAW = Math.PI / 2 - 0.45;

/**
 * Gary's animation. Alive: procedural poses driven by his sim state. Dead: the
 * rig copies the sim's ragdoll, joint by joint.
 */
export class GaryView {
  readonly rig: GaryRig;
  private shadow = new THREE.Mesh(new THREE.CircleGeometry(.52, 24),
    new THREE.MeshBasicMaterial({ color: 0x39253b, transparent: true, opacity: .28, depthWrite: false }));
  private airborne = 0;
  private landing = 0;
  private yaw = SIDE_YAW;
  private stars: THREE.Group;
  private t = 0;
  private shownInjuries = 0;
  /** Pancake squash: scales the whole rig about the ground point under him. */
  private squash = new THREE.Group();
  private unsquash = new THREE.Group();
  /** Height of the hip joint above the rig's origin, in units. */
  private pelvisUp: number;
  private ragdolling = false;
  private ragYaw = 0;
  private axis = new THREE.Vector3();
  private tmpM = new THREE.Matrix4();
  private headBox = new THREE.Box3();

  constructor(scene: THREE.Scene) {
    scene.add(this.shadow);
    this.rig = makeGary();
    this.unsquash.matrixAutoUpdate = false;
    scene.add(this.squash);
    this.squash.add(this.unsquash);
    this.unsquash.add(this.rig.root);
    this.stars = new THREE.Group();
    for (let i = 0; i < 3; i++) this.stars.add(makeStar(0.09));
    this.stars.visible = false;
    this.rig.root.add(this.stars);
    this.rig.root.updateMatrixWorld(true);
    this.pelvisUp = this.rig.hips.getWorldPosition(new THREE.Vector3()).y;
  }

  /** World position of the top of his head (for speech bubbles). */
  headWorld(out: THREE.Vector3) {
    return this.rig.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.95, 0));
  }

  update(sim: Sim, dt: number, title = false) {
    this.t += dt;
    const t = this.t;
    const g = sim.gary;
    const r = this.rig;

    if (sim.now === 0 || sim.ragdoll) this.airborne = this.landing = 0;
    if (sim.ragdoll) {
      this.shadow.visible = false;
      this.updateRagdoll(sim, sim.ragdoll);
      this.updateStars(sim.ragdoll.kind !== 'drowned', t);
      return;
    }
    if (this.ragdolling) this.endRagdoll(g.facing);
    const now = sim.now;
    const vx = g.body.velocity.x;
    const grounded = title || g.grounded(now);

    const standY = sim.terrain.heightAt(g.x);
    r.root.position.set(toX(g.x), toY(title ? standY - GARY.radius : g.y), 0);
    this.shadow.visible = grounded && !g.inWater && (title || Math.abs(standY - g.y - GARY.radius) < 9);
    if (this.shadow.visible) {
      this.shadow.position.set(toX(g.x), toY(standY) + .025, 0);
      this.shadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(g.x), 'ZYX');
    }

    // Reveal one injury per death, on respawn.
    if (g.alive) {
      const n = Math.min(g.injuries.length, r.injuries.length);
      if (n !== this.shownInjuries) {
        r.injuries.forEach((o, i) => (o.visible = i < n));
        this.shownInjuries = n;
      }
    }

    // Default pose, then layer state-specific motion on top.
    const pose = {
      bodyY: 0,
      bodyRotZ: 0,
      bodyRotX: 0,
      sx: 1,
      sy: 1,
      lean: 0,
      headTilt: 0,
      shL: 0.1,
      shR: -0.1,
      shLz: 0.12,
      shRz: -0.12,
      elL: -0.2,
      elR: -0.2,
      hipL: 0,
      hipR: 0,
      knL: 0,
      knR: 0,
      pupil: 1,
      mouthOpen: 0.3,
      yaw: SIDE_YAW * g.facing,
    };

    const speed = Math.abs(vx);
    const swing = Math.min(1, speed / 2.6);
    const ph = g.walkPhase * 1.4;

    if (grounded || g.inWater) {
      // Walk / run cycle.
      pose.hipL = Math.sin(ph) * 0.8 * swing;
      pose.hipR = -Math.sin(ph) * 0.8 * swing;
      pose.knL = Math.max(0, -Math.cos(ph)) * 1.1 * swing;
      pose.knR = Math.max(0, Math.cos(ph)) * 1.1 * swing;
      pose.shL = -Math.sin(ph) * 0.7 * swing;
      pose.shR = Math.sin(ph) * 0.7 * swing;
      pose.bodyY = Math.abs(Math.sin(ph)) * 0.05 * swing;
      pose.lean = 0.12 * swing;
    } else {
      // Airborne: flail.
      pose.shLz = 1.2 + Math.sin(t * 22) * 0.5;
      pose.shRz = -1.2 - Math.cos(t * 22) * 0.5;
      pose.hipL = Math.sin(t * 18) * 0.6;
      pose.hipR = -Math.sin(t * 18) * 0.6;
      pose.knL = 0.6;
      pose.knR = 0.6;
      pose.mouthOpen = 1;
      pose.bodyRotZ = THREE.MathUtils.clamp(-vx * 0.05, -0.5, 0.5);
    }

    switch (g.state) {
      case 'notice': {
        // A double take timed to the switch from question mark to shout.
        const hop = Math.max(0, 1 - Math.abs(now - g.stateAt - 480) / 125);
        if (grounded) pose.bodyY += .23 * Math.sin(hop * Math.PI / 2);
        pose.yaw = SIDE_YAW * g.facing * 0.6;
        pose.lean = -0.15;
        pose.pupil = 1.5;
        pose.mouthOpen = 0.9;
        pose.shLz = 0.6;
        pose.shRz = -0.6;
        pose.headTilt = 0.15;
        break;
      }
      case 'obsess': {
        // Arms up, running at it, mouth open, ecstatic.
        pose.shLz = 2.6 + Math.sin(t * 16) * 0.35;
        pose.shRz = -2.6 - Math.sin(t * 16 + 1) * 0.35;
        pose.shL = 0;
        pose.shR = 0;
        pose.elL = -0.3;
        pose.elR = -0.3;
        pose.pupil = 1.35;
        pose.mouthOpen = 1;
        pose.lean = 0.25 * swing;
        if (g.target?.kind === 'bear') {
          pose.shL = pose.shR = -1.55;
          pose.shLz = 0.85;
          pose.shRz = -0.85;
          pose.bodyY += .09 * Math.abs(Math.sin(ph));
        }
        if (g.diving) {
          // Head-first, kicking his little legs.
          pose.bodyRotZ = -g.facing * 2.6;
          pose.hipL = Math.sin(t * 14) * 0.5;
          pose.hipR = -Math.sin(t * 14) * 0.5;
        }
        break;
      }
      case 'dazed': {
        pose.headTilt = Math.sin(t * 9) * 0.3;
        pose.bodyRotZ += Math.sin(t * 7) * 0.15;
        pose.pupil = 0.6;
        break;
      }
      case 'pray': {
        pose.yaw = 0;
        pose.hipL = 0.1;
        pose.hipR = 0.1;
        pose.knL = 1.5;
        pose.knR = 1.5;
        pose.bodyY = -0.22;
        pose.lean = 0.25;
        pose.shL = -2.6;
        pose.shR = -2.6;
        pose.elL = -0.4;
        pose.elR = -0.4;
        pose.shLz = -0.2;
        pose.shRz = 0.2;
        pose.headTilt = -0.25;
        pose.mouthOpen = 0.6;
        break;
      }
      case 'won': {
        pose.yaw = 0;
        pose.shLz = 2.8;
        pose.shRz = -2.8;
        pose.bodyY = Math.abs(Math.sin(t * 6)) * 0.25;
        pose.headTilt = -0.3;
        pose.mouthOpen = 1;
        break;
      }
    }
    if (g.inWater && !g.diving && g.alive) {
      // Doggy paddle.
      pose.shL = -1.6 + Math.sin(t * 10) * 0.7;
      pose.shR = -1.6 - Math.sin(t * 10) * 0.7;
    }

    if (title) {
      pose.yaw = .32 + .26 * Math.sin(t * 1.4);
      pose.shRz = -2.45 + .3 * Math.sin(t * 7);
      pose.headTilt = -.12 + .08 * Math.sin(t * 2);
      pose.bodyY = .035 * Math.sin(t * 3);
      pose.mouthOpen = .85;
    }
    // Secondary motion belongs to the rig so the collision circle stays put.
    if (!grounded && !g.inWater && !title) this.airborne += dt;
    else {
      if (this.airborne > .18 && !g.inWater) this.landing = 1;
      this.airborne = 0;
    }
    this.landing = Math.max(0, this.landing - dt * 4);
    const squash = .16 * Math.sin(Math.PI * this.landing);
    pose.sx += squash * .6;
    pose.sy -= squash;
    pose.bodyY -= squash * .7;
    r.pack.position.y = .2 + swing * .045 * Math.cos(2 * ph) - squash * .25;
    r.pack.rotation.x = .14 * swing * Math.sin(ph);
    const lure = g.target?.lurePoint();
    const gaze = lure ? THREE.MathUtils.clamp((g.y - lure.y) / Math.max(45, Math.abs(lure.x - g.x)), -1, 1) : 0;
    r.pupilL.position.y = .25 + gaze * .04;
    r.pupilR.position.y = .27 + gaze * .04;
    r.pupilL.position.x = -.1 + (lure ? .027 * g.facing : 0);
    r.pupilR.position.x = .11 + (lure ? .027 * g.facing : 0);
    // Apply, smoothing where it helps.
    const k = 1 - Math.exp(-dt * 14);
    this.yaw = lerp(this.yaw, pose.yaw, k);
    r.body.rotation.y = this.yaw;
    r.body.position.y = pose.bodyY;
    // Tilt/fall in the screen plane on the root, so it's independent of which way he faces.
    r.root.rotation.z = lerp(r.root.rotation.z, pose.bodyRotZ, g.alive ? k : 1);
    r.body.rotation.x = pose.bodyRotX;
    r.body.scale.set(pose.sx, pose.sy, pose.sx);
    r.torso.rotation.x = lerp(r.torso.rotation.x, pose.lean, k);
    r.head.rotation.x = lerp(r.head.rotation.x, pose.headTilt, k);
    r.shoulderL.rotation.set(lerp(r.shoulderL.rotation.x, pose.shL, k), 0, lerp(r.shoulderL.rotation.z, -pose.shLz, k));
    r.shoulderR.rotation.set(lerp(r.shoulderR.rotation.x, pose.shR, k), 0, lerp(r.shoulderR.rotation.z, -pose.shRz, k));
    r.elbowL.rotation.x = lerp(r.elbowL.rotation.x, pose.elL, k);
    r.elbowR.rotation.x = lerp(r.elbowR.rotation.x, pose.elR, k);
    r.hipL.rotation.x = lerp(r.hipL.rotation.x, -pose.hipL, k);
    r.hipR.rotation.x = lerp(r.hipR.rotation.x, -pose.hipR, k);
    r.kneeL.rotation.x = lerp(r.kneeL.rotation.x, pose.knL, k);
    r.kneeR.rotation.x = lerp(r.kneeR.rotation.x, pose.knR, k);
    r.pupilL.scale.setScalar(lerp(r.pupilL.scale.x, pose.pupil, k));
    r.pupilR.scale.setScalar(lerp(r.pupilR.scale.x, pose.pupil * 1.15, k));
    r.mouth.scale.y = lerp(r.mouth.scale.y, 0.3 + pose.mouthOpen * 0.7, k);

    // Diving head-first, his head pokes well past his round physics body, so at the bottom of a pond it went
    // through the floor. Lift him so his head rests on the bottom instead.
    if (g.inWater) {
      r.root.updateMatrixWorld(true);
      const head = this.headBox.setFromObject(r.head);
      const floor = toY(sim.terrain.heightAt(fromX((head.min.x + head.max.x) / 2)));
      if (head.min.y < floor) r.root.position.y += floor - head.min.y;
    }

    this.updateStars(g.state === 'dazed', t);
  }

  private updateStars(on: boolean, t: number) {
    const r = this.rig;
    this.stars.visible = on;
    if (!on) return;
    const head = new THREE.Vector3();
    r.head.getWorldPosition(head);
    r.root.worldToLocal(head);
    this.stars.position.copy(head).add(new THREE.Vector3(0, 0.55, 0));
    this.stars.children.forEach((s, i) => {
      const a = t * 4 + (i * Math.PI * 2) / 3;
      s.position.set(Math.cos(a) * 0.35, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.35);
      s.rotation.y = -a;
    });
  }

  /**
   * Copy the ragdoll onto the rig. Every ragdoll segment hangs straight down at
   * angle 0, like the rig's rest pose, so each joint just takes its segment's
   * angle relative to its parent. The rotation axis is the camera's view axis
   * expressed in Gary's (yawed) body frame, so limbs swing in the screen plane
   * exactly like the 2D physics while he stays turned a bit toward the camera.
   */
  private updateRagdoll(sim: Sim, rd: Ragdoll) {
    const r = this.rig;
    const P = rd.parts;
    if (!this.ragdolling) {
      this.ragdolling = true;
      for (const p of [r.pupilL, r.pupilR]) p.visible = false;
      r.deadFace.visible = true;
      r.mouth.scale.y = 1;
      r.body.position.set(0, 0, 0);
      r.body.scale.set(1, 1, 1);
      r.hips.rotation.set(0, 0, 0);
      r.torso.rotation.set(0, 0, 0);
      this.ragYaw = rd.holdUntil ? 0 : rd.facing * RAGDOLL_YAW;
    }
    r.hat.visible = rd.lost !== 'beanie';
    r.bootR.visible = rd.lost !== 'bootR';

    // Pancaked: facing the camera (a squashed starfish), then turn side-on as he boings.
    const pancake = rd.kind === 'flattened' || rd.kind === 'smitten';
    const since = (sim.now - rd.bornAt) / 1000;
    const wantYaw = rd.holdUntil ? 0 : rd.facing * RAGDOLL_YAW;
    this.ragYaw = lerp(this.ragYaw, wantYaw, rd.holdUntil ? 1 : 0.25);
    const yaw = this.ragYaw;
    r.body.rotation.set(0, yaw, 0);
    const A = this.axis.set(-Math.sin(yaw), 0, Math.cos(yaw));
    // Sim angles are clockwise-positive on screen (y down); three.js is counter-clockwise.
    const rel = (child: { angle: number }, parent: { angle: number }) => -wrap(child.angle - parent.angle);
    r.head.quaternion.setFromAxisAngle(A, rel(P.head, P.torso));
    r.shoulderL.quaternion.setFromAxisAngle(A, rel(P.upperArmL, P.torso));
    r.elbowL.quaternion.setFromAxisAngle(A, rel(P.foreArmL, P.upperArmL));
    r.shoulderR.quaternion.setFromAxisAngle(A, rel(P.upperArmR, P.torso));
    r.elbowR.quaternion.setFromAxisAngle(A, rel(P.foreArmR, P.upperArmR));
    r.hipL.quaternion.setFromAxisAngle(A, rel(P.thighL, P.torso));
    r.kneeL.quaternion.setFromAxisAngle(A, rel(P.shinL, P.thighL));
    r.hipR.quaternion.setFromAxisAngle(A, rel(P.thighR, P.torso));
    r.kneeR.quaternion.setFromAxisAngle(A, rel(P.shinR, P.thighR));

    // Whole body: rotate with the torso, positioned so the hip joint sits on the pelvis.
    const ta = P.torso.angle;
    const pel = rd.pelvis;
    r.root.rotation.set(0, 0, -ta);
    r.root.position.set(toX(pel.x) - Math.sin(ta) * this.pelvisUp, toY(pel.y) - Math.cos(ta) * this.pelvisUp, 0);

    // Pancake: accordion-flat for a beat, then he boings back up, wobbling.
    let s = 0;
    if (pancake) {
      const hold = RAGDOLL.pancakeMs / 1000;
      s = since < hold ? Math.min(1, since / 0.05) : Math.exp(-6 * (since - hold)) * Math.cos(18 * (since - hold));
    }
    if (Math.abs(s) > 0.002) {
      let low = -Infinity;
      for (const b of rd.bodies) low = Math.max(low, b.position.y);
      const slope = -sim.slopeAt(pel.x);
      this.squash.position.set(toX(pel.x), toY(low + 4), 0);
      this.squash.rotation.set(0, 0, slope);
      this.squash.scale.set(1 + 0.6 * s, 1 - 0.82 * s, 1 + 0.3 * s);
      this.tmpM.makeRotationZ(slope).setPosition(this.squash.position);
      this.unsquash.matrix.copy(this.tmpM).invert();
    } else this.clearSquash();
  }

  private clearSquash() {
    this.squash.position.set(0, 0, 0);
    this.squash.rotation.set(0, 0, 0);
    this.squash.scale.set(1, 1, 1);
    this.unsquash.matrix.identity();
  }

  /** Back to the living: reset every joint so the procedural poses start clean. */
  private endRagdoll(facing: number) {
    const r = this.rig;
    this.ragdolling = false;
    this.clearSquash();
    for (const j of [r.hips, r.torso, r.head, r.shoulderL, r.shoulderR, r.elbowL, r.elbowR, r.hipL, r.hipR, r.kneeL, r.kneeR]) {
      j.rotation.set(0, 0, 0);
    }
    r.root.rotation.set(0, 0, 0);
    for (const p of [r.pupilL, r.pupilR]) p.visible = true;
    r.deadFace.visible = false;
    r.hat.visible = true;
    r.bootR.visible = true;
    this.yaw = SIDE_YAW * facing;
  }
}

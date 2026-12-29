import * as THREE from 'three';
import type { GarySkinId } from '../sim/citations';
import { GaryAnimation, SIDE_YAW } from './gary-animation';
import type { Sim, SimEvent } from '../sim/sim';
import type { Gary } from '../sim/gary';
import { GARY, RAGDOLL } from '../sim/config';
import { wrap, type Ragdoll } from '../sim/ragdoll';
import { makeGary, makeStar, type GaryRig } from './gary-model';
import { fromX, toX, toY } from './coords';

const lerp = THREE.MathUtils.lerp;

/** More side-on while ragdolling, so the 3D limbs line up with the 2D physics. */
const RAGDOLL_YAW = Math.PI / 2 - 0.45;
const VICTORY_HALO_GEO = new THREE.TorusGeometry(0.24, 0.042, 8, 22);
const VICTORY_HALO_MAT = new THREE.MeshBasicMaterial({
  color: 0xffe46b,
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
});

/**
 * Gary's animation. Alive: procedural poses driven by his sim state. Dead: the
 * rig copies the sim's ragdoll, joint by joint.
 */
export class GaryView {
  rig: GaryRig;
  private skinId: GarySkinId = 'classic';
  private reducedMotion = false;
  private shadow = new THREE.Mesh(new THREE.CircleGeometry(.52, 24),
    new THREE.MeshBasicMaterial({ color: 0x39253b, transparent: true, opacity: .28, depthWrite: false }));
  private titleTime = 0;
  private yaw = SIDE_YAW;
  private stars: THREE.Group;
  private victoryHalo: THREE.Mesh;
  private animation = new GaryAnimation();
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
  private starsHead = new THREE.Vector3();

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
    this.victoryHalo = new THREE.Mesh(VICTORY_HALO_GEO, VICTORY_HALO_MAT);
    this.victoryHalo.name = 'victoryHalo';
    this.victoryHalo.rotation.x = Math.PI / 2;
    this.victoryHalo.visible = false;
    this.rig.head.add(this.victoryHalo);
    this.rig.root.updateMatrixWorld(true);
    this.pelvisUp = this.rig.hips.getWorldPosition(this.starsHead).y;
  }

  dispose() {
    this.shadow.removeFromParent();
    this.shadow.geometry.dispose();
    if (Array.isArray(this.shadow.material)) this.shadow.material.forEach((m) => m.dispose());
    else this.shadow.material.dispose();
    this.squash.removeFromParent();
    this.unsquash.remove(this.rig.root);
  }

  private pennant?: number;
  private teamTint: number | null = null;

  private rebuildRig(skinId: GarySkinId, pennant: number | undefined, teamTint: number | null) {
    const facing = this.yaw < 0 ? -1 : 1;
    this.unsquash.remove(this.rig.root);
    this.rig = makeGary(skinId, pennant, teamTint);
    this.skinId = skinId;
    this.pennant = pennant;
    this.teamTint = teamTint;
    this.unsquash.add(this.rig.root);
    this.rig.root.add(this.stars);
    this.stars.visible = false;
    this.rig.head.add(this.victoryHalo);
    this.victoryHalo.visible = false;
    // Injury visibility belongs to the rig, so force the next update to reveal the sim's current total again.
    this.shownInjuries = 0;
    this.rig.root.updateMatrixWorld(true);
    this.pelvisUp = this.rig.hips.getWorldPosition(this.starsHead).y;
    this.reset(facing);
  }

  setSkin(skinId: GarySkinId, pennant?: number) {
    if (skinId === this.skinId && pennant === this.pennant) return;
    this.rebuildRig(skinId, pennant, this.teamTint);
  }

  /** Set or clear Double Booking team beanie tint (null restores the player's equipped skin hat). */
  setTeamTint(colorHex: number | null) {
    if (colorHex === this.teamTint) return;
    this.rebuildRig(this.skinId, this.pennant, colorHex);
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    this.animation.setReducedMotion(reducedMotion);
  }

  /** World position of the top of his head (for speech bubbles). */
  headWorld(out: THREE.Vector3) {
    this.rig.head.getWorldPosition(out);
    out.y += 0.95;
    return out;
  }

  onEvents(events: SimEvent[], sim: Sim, garyOverride?: Gary) {
    this.animation.onEvents(events, sim, garyOverride);
  }

  reset(facing: number) {
    this.endRagdoll(facing);
    const r = this.rig;
    r.root.visible = true;
    r.body.scale.setScalar(1);
    r.body.position.y = r.bootL.rotation.x = r.bootR.rotation.x = 0;
    r.hat.rotation.set(0, 0, 0);
    r.body.rotation.set(0, this.yaw, 0);
    r.thumbL.scale.z = 1;
    r.mouth.scale.set(1.3, 0.43, 0.16);
    r.pupilL.scale.setScalar(1);
    r.browL.visible = r.browR.visible = true;
    r.browL.position.y = 0.305;
    r.browR.position.y = 0.322;
    r.browL.rotation.z = 0.06;
    r.browR.rotation.z = -0.06;
    r.teeth.visible = false;
    r.mug.rotation.z = 0;
    this.animation = new GaryAnimation();
    this.animation.setReducedMotion(this.reducedMotion);
    this.victoryHalo.visible = false;
  }

  get footContact() {
    return this.ragdolling ? undefined : this.animation.locomotion.contact;
  }

  update(sim: Sim, dt: number, title = false, alpha = 1, garyOverride?: Gary, ragdollOverride?: Ragdoll | null) {
    const t = sim.now / 1000;
    const g = garyOverride ?? sim.gary;
    const rd = ragdollOverride !== undefined ? ragdollOverride : sim.ragdoll;
    const r = this.rig;
    const speed = Math.hypot(g.body.velocity.x, g.body.velocity.y);
    r.hat.rotation.z = 0;
    r.skinExtras?.update(t, speed, this.reducedMotion);

    if (rd) {
      r.root.visible = true;
      this.shadow.visible = false;
      this.victoryHalo.visible = false;
      this.updateRagdoll(sim, rd);
      this.updateStars(rd.kind !== 'drowned', t);
      return;
    }
    if (this.ragdolling) this.reset(g.facing);

    const grounded = title || g.grounded(sim.now);

    // Render between fixed ticks; skip blending only across large teleports/respawns.
    const trappedInBall = g.trap?.kind === 'snowballCore';
    r.root.visible = !trappedInBall;
    const stepSq = (g.x - g.previousX) ** 2 + (g.y - g.previousY) ** 2;
    const blend = !title && !g.inWater && !g.trap && stepSq < 2500 ? alpha : 1;
    const x = lerp(g.previousX, g.x, blend);
    const y = lerp(g.previousY, g.y, blend);
    const standY = sim.terrain.heightAt(x);
    const quicksandDrop = g.inQuicksand ? g.quicksandSink * 0.55 : 0;
    r.root.position.set(toX(x), toY(title ? standY - GARY.radius : y) - quicksandDrop, 0);
    if (trappedInBall) r.root.updateMatrixWorld(true);
    this.shadow.visible =
      !trappedInBall &&
      !g.inQuicksand &&
      grounded &&
      !g.inWater &&
      (title || Math.abs(standY - y - GARY.radius) < 9);
    if (this.shadow.visible) {
      this.shadow.position.set(toX(x), toY(standY) + .025, 0);
      this.shadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(x), 'ZYX');
    }

    // Reveal one injury per death, on respawn.
    if (g.alive) {
      const n = Math.min(g.injuries.length, r.injuries.length);
      if (n !== this.shownInjuries) {
        r.injuries.forEach((o, i) => (o.visible = i < n));
        this.shownInjuries = n;
      }
    }

    this.titleTime = title ? this.titleTime + Math.max(0, dt) : 0;
    const pose = this.animation.sample(sim, title ? this.titleTime : undefined, x, y, blend, g);
    r.pack.position.y = 0.2 + pose.packBob + (pose.stretch - 1) * 0.25;
    r.pack.rotation.x = pose.packTilt;
    r.mug.rotation.z = pose.packTilt * 2.2;
    // Feet follow contact quickly. The hands, head and hat settle a little later.
    const k = 1 - Math.exp(-Math.max(0, dt) * 16);
    // Filtering solved joints independently makes planted soles slide.
    const feet = this.animation.locomotion.active && dt > 0 ? 1 : 1 - Math.exp(-Math.max(0, dt) * 42);
    const lag = 1 - Math.exp(-Math.max(0, dt) * 11);
    this.yaw = lerp(this.yaw, pose.yaw, k);
    r.body.rotation.y = this.yaw;
    const stretch = lerp(r.body.scale.y, pose.stretch, feet);
    const width = 1 / Math.sqrt(stretch);
    r.body.scale.set(width, stretch, width);
    // Anchor squash at the soles, not the centre of the physics circle.
    r.body.position.y = lerp(r.body.position.y, pose.bodyY + 0.36 * (pose.stretch - 1), feet);
    // Tilt/fall in the screen plane on the root, so it's independent of which way he faces.
    r.root.rotation.z = lerp(r.root.rotation.z, pose.bodyRotZ, g.alive ? k : 1);
    r.head.rotation.y = lerp(r.head.rotation.y, pose.headTurn, k);
    r.hat.rotation.x = lerp(r.hat.rotation.x, pose.hatTilt, lag);
    r.torso.rotation.x = lerp(r.torso.rotation.x, pose.lean, k);
    r.head.rotation.x = lerp(r.head.rotation.x, pose.headTilt, k);
    r.shoulderL.rotation.set(lerp(r.shoulderL.rotation.x, pose.shL, k), 0, lerp(r.shoulderL.rotation.z, -pose.shLz, k));
    r.shoulderR.rotation.set(lerp(r.shoulderR.rotation.x, pose.shR, k), 0, lerp(r.shoulderR.rotation.z, -pose.shRz, k));
    r.elbowL.rotation.x = lerp(r.elbowL.rotation.x, pose.elL, k);
    r.elbowR.rotation.x = lerp(r.elbowR.rotation.x, pose.elR, k);
    r.hipL.rotation.x = lerp(r.hipL.rotation.x, -pose.hipL, feet);
    r.hipR.rotation.x = lerp(r.hipR.rotation.x, -pose.hipR, feet);
    r.kneeL.rotation.x = lerp(r.kneeL.rotation.x, pose.knL, feet);
    r.kneeR.rotation.x = lerp(r.kneeR.rotation.x, pose.knR, feet);
    r.bootL.rotation.x = lerp(r.bootL.rotation.x, pose.bootL, feet);
    r.bootR.rotation.x = lerp(r.bootR.rotation.x, pose.bootR, feet);
    const open = 1 - 0.93 * pose.blink;
    r.eyeL.scale.y = r.eyeR.scale.y = open;
    const size = lerp(r.pupilL.scale.x, pose.pupil, k);
    r.pupilL.scale.set(size, size * open, size);
    r.pupilR.scale.copy(r.pupilL.scale).multiplyScalar(1.1);
    r.pupilL.position.x = r.eyeL.position.x + pose.gazeX * 0.022 + pose.eyeCross * 0.021;
    r.pupilR.position.x = r.eyeR.position.x + pose.gazeX * 0.022 - pose.eyeCross * 0.021;
    r.pupilL.position.y = r.eyeL.position.y + pose.gazeY * open * 0.02;
    r.pupilR.position.y = r.eyeR.position.y + pose.gazeY * open * 0.02;
    r.thumbL.scale.z = lerp(r.thumbL.scale.z, 1 + pose.thumb * 1.6, k);
    r.mouth.scale.x = lerp(r.mouth.scale.x, 1.3 * pose.mouthWidth, k);
    r.mouth.scale.y = lerp(r.mouth.scale.y, 0.2 + pose.mouthOpen * 0.78, k);
    r.teeth.visible = g.alive && pose.mouthOpen > 0.65;

    // Articulated eyebrows driven from sim state so ? / ! / dazed read instantaneously.
    let browLift = 0;
    let browRotL = 0.06;
    let browRotR = -0.06;
    if (g.state === 'notice') {
      browLift = 0.022;
      browRotL = 0.22;
      browRotR = -0.1;
    } else if (g.state === 'obsess' || sim.won) {
      browLift = 0.028;
      browRotL = 0.18;
      browRotR = -0.18;
    } else if (g.state === 'dazed') {
      browLift = -0.012;
      browRotL = -0.24;
      browRotR = 0.2;
    }
    r.browL.visible = r.browR.visible = g.alive;
    r.browL.position.y = lerp(r.browL.position.y, 0.305 + browLift, k);
    r.browR.position.y = lerp(r.browR.position.y, 0.322 + browLift, k);
    r.browL.rotation.z = lerp(r.browL.rotation.z, browRotL, k);
    r.browR.rotation.z = lerp(r.browR.rotation.z, browRotR, k);

    // Diving head-first, his head pokes well past his round physics body, so at the bottom of a pond it went
    // through the floor. Lift him so his head rests on the bottom instead.
    if (g.inWater) {
      r.root.updateMatrixWorld(true);
      const head = this.headBox.setFromObject(r.head);
      const floor = toY(sim.terrain.heightAt(fromX((head.min.x + head.max.x) / 2)));
      if (head.min.y < floor) r.root.position.y += floor - head.min.y;
    }

    const dbWinner = sim.doubleBooking
      ? sim.doubleBooking.raceEnded && (sim.doubleBooking.tied || sim.doubleBooking.winner === sim.slotForGary(g))
      : false;
    const showHalo = !title && sim.won && (sim.doubleBooking ? dbWinner : sim.summitHaloEarned);
    this.victoryHalo.visible = showHalo;
    if (showHalo) {
      const hover = this.reducedMotion ? 0 : Math.sin(t * 5.2) * 0.04;
      this.victoryHalo.position.set(0, 0.72 + hover, 0);
      this.victoryHalo.rotation.set(Math.PI / 2 - 0.14, 0, this.reducedMotion ? 0 : t * 2.4);
      this.victoryHalo.scale.setScalar(this.reducedMotion ? 1 : 0.96 + 0.06 * Math.sin(t * 7));
    }
    this.updateStars(g.state === 'dazed', t);
  }

  private updateStars(on: boolean, t: number) {
    const r = this.rig;
    this.stars.visible = on;
    if (!on) return;
    const head = this.starsHead;
    r.head.getWorldPosition(head);
    r.root.worldToLocal(head);
    this.stars.position.copy(head);
    this.stars.position.y += 0.55;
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
      for (const p of [r.pupilL, r.pupilR, r.browL, r.browR, r.teeth]) p.visible = false;
      r.deadFace.visible = true;
      r.eyeL.scale.y = r.eyeR.scale.y = 1;
      r.hat.rotation.x = r.bootL.rotation.x = r.bootR.rotation.x = 0;
      r.thumbL.scale.z = 1;
      r.mouth.scale.set(1.3, 0.95, 0.16);
      r.body.position.set(0, 0, 0);
      r.body.scale.set(1, 1, 1);
      r.hips.rotation.set(0, 0, 0);
      r.torso.rotation.set(0, 0, 0);
      this.ragYaw = rd.holdUntil ? 0 : rd.facing * RAGDOLL_YAW;
    }
    // A hard-shell helmet can turn around its rim while the head follows the ragdoll.
    if (!this.reducedMotion && ['crashtest', 'safety', 'stunt'].includes(this.skinId)) {
      const spin = Math.min(1, (sim.now - rd.bornAt) / 640);
      r.hat.rotation.y = rd.facing * Math.PI * (1 - (1 - spin) ** 3);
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
    r.hat.rotation.y = 0;
    r.hat.visible = true;
    r.bootR.visible = true;
    this.yaw = SIDE_YAW * facing;
  }
}

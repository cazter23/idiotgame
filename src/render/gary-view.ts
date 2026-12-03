import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { GARY } from '../sim/config';
import { makeGary, makeStar, type GaryRig } from './models';
import { toLen, toX, toY } from './coords';

const lerp = THREE.MathUtils.lerp;

/** Turn toward the camera a bit so we see his face while he walks sideways. */
const SIDE_YAW = Math.PI / 2 - 0.8;

/**
 * Procedural animation for Gary, driven entirely by the simulation's state.
 * (A physics ragdoll for deaths is the next step; for now deaths are poses.)
 */
export class GaryView {
  readonly rig: GaryRig;
  private yaw = SIDE_YAW;
  private stars: THREE.Group;
  private t = 0;
  private shownInjuries = 0;

  constructor(scene: THREE.Scene) {
    this.rig = makeGary();
    scene.add(this.rig.root);
    this.stars = new THREE.Group();
    for (let i = 0; i < 3; i++) this.stars.add(makeStar(0.09));
    this.stars.visible = false;
    this.rig.root.add(this.stars);
  }

  /** World position of the top of his head (for speech bubbles). */
  headWorld(out: THREE.Vector3) {
    return this.rig.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.55, 0));
  }

  update(sim: Sim, dt: number) {
    this.t += dt;
    const t = this.t;
    const g = sim.gary;
    const r = this.rig;
    const now = sim.now;
    const vx = g.body.velocity.x;
    const grounded = g.grounded(now);

    r.root.position.set(toX(g.x), toY(g.y), 0);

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
        // Freeze, lean back, eyes huge.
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
      case 'dead':
        this.deadPose(pose, sim, t);
        break;
    }
    if (g.inWater && !g.diving && g.alive) {
      // Doggy paddle.
      pose.shL = -1.6 + Math.sin(t * 10) * 0.7;
      pose.shR = -1.6 - Math.sin(t * 10) * 0.7;
    }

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

    // Daze stars.
    const starsOn = g.state === 'dazed' || (g.state === 'dead' && g.deathKind !== 'drowned');
    this.stars.visible = starsOn;
    if (starsOn) {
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
  }

  private deadPose(pose: Record<string, number>, sim: Sim, t: number) {
    const g = sim.gary;
    const since = (sim.now - g.deathAt) / 1000;
    const fall = Math.min(1, since / 0.25);
    const dir = g.deathVel.x >= 0 ? 1 : -1;
    pose.pupil = 0.4;
    pose.mouthOpen = 1;
    switch (g.deathKind) {
      case 'flattened':
      case 'smitten': {
        // Pancake. Classic.
        const squash = Math.min(1, since / 0.08);
        pose.sy = lerp(1, 0.14, squash);
        pose.sx = lerp(1, 1.7, squash);
        pose.bodyY = -toLen(GARY.radius) * 0.88 * squash;
        pose.shLz = 1.4;
        pose.shRz = -1.4;
        pose.hipL = 0.5;
        pose.hipR = -0.5;
        pose.yaw = 0;
        break;
      }
      case 'drowned': {
        pose.bodyRotZ = dir * Math.PI * 0.5;
        pose.bodyY = Math.sin(t * 2) * 0.05;
        pose.shLz = 2.2;
        pose.shRz = -2.2;
        break;
      }
      case 'mauled': {
        // Tossed, spinning, then splayed.
        const air = Math.max(0, 1 - since / 0.7);
        pose.bodyY = Math.sin(Math.min(1, since / 0.7) * Math.PI) * 1.6;
        pose.bodyRotZ = air > 0 ? -dir * since * 18 : -dir * Math.PI * 0.5;
        pose.shLz = 2.0;
        pose.shRz = -1.0;
        pose.hipL = 0.9;
        pose.hipR = -0.4;
        break;
      }
      default: {
        // Splat: face-plant, limbs akimbo.
        pose.bodyRotZ = -dir * Math.PI * 0.5 * fall;
        pose.bodyY = -0.15 * fall;
        pose.shLz = 1.9;
        pose.shRz = -0.6;
        pose.shL = -0.4;
        pose.hipL = 0.7;
        pose.hipR = -0.3;
        pose.knR = 1.2;
      }
    }
  }
}

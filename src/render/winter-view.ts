import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { cableY, type WinterRun } from '../sim/winter';
import { resort } from '../sim/levels/resort';
import { WIPEOUT } from '../sim/config';
import { part } from './materials';
import { makeBear } from './models';
import { toX, toY } from './coords';
import type { GaryRig } from './gary-model';

const cube = new THREE.BoxGeometry();
const snow = new THREE.IcosahedronGeometry(.5, 1);
const cone = new THREE.ConeGeometry(.5, 1, 7);
const shard = new THREE.ConeGeometry(.5, 1, 3);
const rockChip = new THREE.DodecahedronGeometry(.5, 0);
const sparkMat = new THREE.MeshToonMaterial({ color: 0xfff08a, emissive: 0xffe46b, emissiveIntensity: 0.9 });
const abyssMat = new THREE.MeshBasicMaterial({ color: 0x0a1529 });
const fangDarkMat = new THREE.MeshToonMaterial({ color: 0x104a73, emissive: 0x062038 });
const fangMidMat = new THREE.MeshToonMaterial({ color: 0x2299d4, emissive: 0x0d4c78 });
const fangGlowMat = new THREE.MeshToonMaterial({ color: 0x8ef0ff, emissive: 0x2aa8d6, emissiveIntensity: 0.55 });
const fangAuroraMat = new THREE.MeshToonMaterial({ color: 0x62f5cf, emissive: 0x1ca685, emissiveIntensity: 0.65 });
const tipWhiteMat = new THREE.MeshToonMaterial({ color: 0xf6ffff, emissive: 0x9ceeff, emissiveIntensity: 0.45 });
const mistMat = new THREE.MeshBasicMaterial({ color: 0xc2eeff, transparent: true, opacity: 0.22, depthWrite: false });
const glass = new THREE.MeshToonMaterial({ color: 0x259dcc, transparent: true, opacity: .48, depthWrite: false });
const white = 0xf6ffff, frost = 0xbfeaff, ink = 0x243651, cherry = 0xe63344, honey = 0xffb634, wood = 0xa64e2c, blue = 0x168dba;
const chair = resort.rides[1];
const { lake } = resort;

// The trick makes one revolution. Player trim determines the remaining angle at touchdown.
function rideAngle(w: WinterRun, now: number, alpha: number) {
  const trim = THREE.MathUtils.lerp(w.previousAngle, w.angle, alpha);
  if (w.ride !== 'board') return trim;
  const turn = THREE.MathUtils.smoothstep(now - w.flipAt, 0, 520);
  return trim + turn * w.flipDirection * Math.PI * 2;
}

// Local units are pixels, with the same upward axis as the character rig.
function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  parent.add(node);
  node.position.set(x, y, z);
  return node;
}
function shape(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number,
  angle = 0, geo: THREE.BufferGeometry = cube) {
  const node = part(geo, color, { outline: false, castShadow: false });
  node.position.set(x, y, z);
  node.scale.set(w, h, d);
  node.rotation.z = angle;
  parent.add(node);
  return node;
}
function beam(parent: THREE.Object3D, color: number, x: number, y: number, x2: number, y2: number, z: number, w: number) {
  return shape(parent, color, (x + x2) / 2, (y + y2) / 2, z, Math.hypot(x2 - x, y2 - y), w, w, Math.atan2(y2 - y, x2 - x));
}

function vehicle(parent: THREE.Object3D, kind: 'sled' | 'board' | 'chair') {
  const node = group(parent);
  if (kind === 'sled') {
    for (const z of [-14, 14]) {
      shape(node, ink, 0, 3, z, 88, 5, 5);
      beam(node, cherry, 40, 4.5, 53, 21, z, 4.2);
      for (const x of [-29, 27]) shape(node, cherry, x, 10.5, z, 6, 10, 6.2);
    }
    for (let i = -2; i <= 2; i++) shape(node, i % 2 ? honey : wood, 0, 17, i * 8, 82, 5.5, 7);
    shape(node, cherry, 48, 17, 0, 5.5, 5.5, 35, -.6);
    shape(node, honey, 53, 22.5, 0, 4.8, 4.8, 36.5);
  } else if (kind === 'board') {
    shape(node, ink, 0, 2.5, 0, 88, 5, 28);
    shape(node, 0x16cbb7, 0, 6.5, 0, 85, 3.4, 26.6);
    for (const side of [-1, 1]) {
      shape(node, honey, side * 46, 8, 0, 19, 6.5, 27.2, side * .48);
      shape(node, cherry, side * 32, 8.8, 0, 6, 3.6, 28.8);
    }
  } else {
    shape(node, ink, 0, 0, 0, 58, 9, 65);
    shape(node, cherry, 0, 6, 0, 55, 8, 62);
    shape(node, cherry, -24, 24, 0, 9, 38, 62, .08);
    beam(node, ink, -26, 0, -26, WIPEOUT.liftArm - 16, -22, 5);
    beam(node, ink, -26, WIPEOUT.liftArm - 16, 0, WIPEOUT.liftArm, -22, 6);
    shape(node, honey, 0, WIPEOUT.liftArm, -22, 20, 14, 12);
    shape(node, ink, 0, 17, 28, 55, 4, 4);
  }
  return node;
}

function passenger(parent: THREE.Object3D) {
  const bear = makeBear(true);
  bear.root.scale.setScalar(37);
  bear.root.position.y = 24;
  bear.root.rotation.y = Math.PI + .25;
  parent.add(bear.root);
}

function snowman(parent: THREE.Object3D) {
  shape(parent, white, 0, 24, 0, 52, 53, 52, 0, snow);
  shape(parent, white, 0, 57, 0, 39, 39, 39, 0, snow);
  shape(parent, cherry, 0, 43, 0, 43, 8, 43);
  for (const s of [-1, 1]) shape(parent, ink, s * 7, 62, 17, 5, 5, 5, 0, snow);
  shape(parent, 0xff8235, 8, 54, 21, 10, 23, 10, -1.45, cone);
}

/** Construct once per active course. All geometry and materials are shared across restarts. */
export class WinterView {
  private root = new THREE.Group();
  private beard = new THREE.Group();
  private liftedHat?: { hat: THREE.Object3D; y: number };
  private run?: WinterRun;
  private generation = -1;
  private moves: ((w: WinterRun, t: number, x: number, alpha: number) => void)[] = [];
  constructor(scene: THREE.Scene) {
    this.root.scale.setScalar(1 / 40);
    scene.add(this.root);
    for (let i = -2; i <= 2; i++) {
      shape(this.beard, white, i * .068, Math.abs(i) * .035, .21 - i * i * .01, .12, .135, .12, 0, snow);
    }
  }

  private build(sim: Sim, w: WinterRun) {
    const root = this.root;
    const moves = this.moves;
    for (const [a, b, floor] of resort.gaps) {
      const span = b - a;
      const pit = group(root, a, -floor, 0);
      const isRiver = a === resort.river.x;
      const isAurora = a >= 16400;
      const leftLipY = floor - sim.heightAt(a - 18);
      const rightLipY = floor - sim.heightAt(b + 18);

      if (isRiver) {
        // Freezing glacial riverbed: dark cobble floor, boulders, and churning underwater current puffs.
        const bed = new THREE.Mesh(cube, abyssMat);
        bed.position.set(span / 2, -16, -8);
        bed.scale.set(span + 12, 36, 150);
        pit.add(bed);
        const rockCount = Math.max(5, Math.floor(span / 68));
        for (let i = 0; i < rockCount; i++) {
          const rx = (i + .5) * (span / rockCount) + Math.sin(i * 4.1) * 14;
          const rw = 44 + (i % 3) * 18;
          const rh = 28 + ((i * 7) % 3) * 14;
          shape(pit, i % 2 ? ink : 0x3b5370, rx, rh * .35, (i % 3 - 1) * 26, rw, rh, rw * .85, i * .7, rockChip);
        }
        const foam = Array.from({ length: 6 }, (_, i) => {
          const m = new THREE.Mesh(snow, mistMat);
          m.scale.set(34 + (i % 3) * 14, 14, 24);
          pit.add(m);
          return m;
        });
        moves.push((_s, t, x) => {
          pit.visible = x > a - 1300 && x < b + 1300;
          if (!pit.visible) return;
          foam.forEach((m, i) => {
            const p = ((t * .45 + i / foam.length) % 1);
            m.position.set(p * span, 220 + Math.sin(t * 5 + i * 2) * 18, (i % 2 ? 18 : -18));
          });
        });
        continue;
      }

      // Deep dark abyss slab so the crevasse bottom reads as genuinely ominous and bottomless.
      const abyss = new THREE.Mesh(cube, abyssMat);
      abyss.position.set(span / 2, -18, -6);
      abyss.scale.set(span + 24, 48, 175);
      pit.add(abyss);

      const addFang = (x: number, y: number, z: number, w: number, h: number, tilt: number, mat: THREE.Material, tip = false) => {
        const m = new THREE.Mesh(shard, mat);
        m.position.set(x, y + Math.cos(tilt) * h * .5, z);
        m.scale.set(w, h, w * .92);
        m.rotation.set(0, x * .13 + z * .07, tilt);
        pit.add(m);
        if (tip) {
          const cap = new THREE.Mesh(shard, tipWhiteMat);
          cap.position.set(x - Math.sin(tilt) * h * .82, y + Math.cos(tilt) * h * .82, z);
          cap.scale.set(w * .38, h * .34, w * .38);
          cap.rotation.set(0, x * .13 + z * .07, tilt);
          pit.add(cap);
        }
      };

      // 3 staggered Z-depth rows of jagged glacial crystal fangs.
      const backN = Math.max(5, Math.ceil(span / 62));
      for (let i = 0; i < backN; i++) {
        const u = (i + .5) / backN;
        const fx = u * span + Math.sin(i * 3.7 + a) * 16;
        const fh = 115 + Math.abs(Math.sin(i * 2.3 + a)) * 85;
        const tilt = (u < .3 ? -.2 : u > .7 ? .2 : Math.sin(i * 5.1) * .16);
        addFang(fx, -6, -50 + Math.sin(i * 2.9) * 10, 44 + (i % 3) * 12, fh, tilt, fangDarkMat, false);
      }

      const midN = Math.max(6, Math.ceil(span / 44));
      for (let i = 0; i < midN; i++) {
        const u = (i + .5) / midN;
        const fx = u * span + Math.cos(i * 4.3 + a) * 12;
        const fh = 82 + Math.abs(Math.sin(i * 1.9 + a * .3)) * 78;
        const tilt = Math.sin(i * 3.1 + a) * .26;
        const mat = isAurora ? (i % 2 ? fangAuroraMat : fangGlowMat) : (i % 3 === 0 ? fangGlowMat : fangMidMat);
        addFang(fx, -4, Math.sin(i * 2.1) * 14, 30 + (i % 3) * 10, fh, tilt, mat, i % 2 === 0);
      }

      const frontN = Math.max(5, Math.ceil(span / 58));
      for (let i = 0; i < frontN; i++) {
        const u = (i + .5) / frontN;
        const fx = u * span + Math.sin(i * 5.3 + a) * 14;
        const fh = 52 + Math.abs(Math.cos(i * 2.7 + a)) * 56;
        const tilt = Math.cos(i * 3.9) * .28;
        addFang(fx, -2, 42 + Math.cos(i * 2.2) * 8, 26 + (i % 2) * 10, fh, tilt, isAurora ? fangAuroraMat : fangGlowMat, true);
      }

      // Giant inward-leaning ice spears jutting out of both vertical chasm walls like open jaws.
      for (let k = 0; k < 2; k++) {
        const wyL = Math.min(leftLipY - 90, 95 + k * 105);
        const wyR = Math.min(rightLipY - 90, 95 + k * 105);
        if (wyL > 65) addFang(14, wyL, k ? -22 : 16, 30, 88 + k * 18, -1.05, isAurora ? fangAuroraMat : fangGlowMat, true);
        if (wyR > 65) addFang(span - 14, wyR, k ? 18 : -20, 30, 88 + k * 18, 1.05, isAurora ? fangAuroraMat : fangGlowMat, true);
      }

      // Hanging stalactite icicle teeth framing both cliff lips overhead.
      for (const [edgeX, lipY, dir] of [[6, leftLipY, 1], [span - 6, rightLipY, -1]] as const) {
        for (let k = 0; k < 4; k++) {
          const ih = 32 + ((k * 17) % 28);
          const ic = new THREE.Mesh(shard, k % 2 ? fangGlowMat : tipWhiteMat);
          ic.position.set(edgeX + dir * (4 + k * 11), lipY - ih * .5 - 4, (k - 1.5) * 18);
          ic.scale.set(13, ih, 13);
          ic.rotation.z = Math.PI + dir * .08;
          pit.add(ic);
        }
      }

      // Slapstick ski-resort wreckage skewered among the spires (unique storytelling per crevasse!).
      if (a === 3340) {
        // Dead Man's Gap: crumpled old sled + snapped skis & impaled beanie.
        const oldSled = vehicle(pit, 'sled');
        oldSled.position.set(span * .44, 68, 12);
        oldSled.rotation.set(.2, .3, -.62);
        shape(pit, cherry, span * .66, 98, 8, 14, 72, 5, .38);
        shape(pit, honey, span * .69, 92, 12, 12, 64, 5, -.25);
        shape(pit, cherry, span * .28, 122, 10, 22, 18, 20, .3, snow);
      } else if (a === resort.liftGapX) {
        // Last Chair chasm: two wrecked old chairlift seats wedged in the abyss!
        for (const [frac, ang] of [[.34, -.72], [.72, .85]] as const) {
          const wreckedChair = vehicle(pit, 'chair');
          wreckedChair.scale.setScalar(.86);
          wreckedChair.position.set(span * frac, 74, 8);
          wreckedChair.rotation.set(.15, .2, ang);
        }
      } else if (a === 11340) {
        // Black Diamond & Halfpipe: snapped snowboard jammed nose-first into the ice fangs.
        const stuckBoard = vehicle(pit, 'board');
        stuckBoard.position.set(span * .42, 82, 10);
        stuckBoard.rotation.set(.18, .35, -1.12);
      } else if (a === resort.bridgeGapX) {
        // Crumbling bridge pit: splintered bridge planks wedged across the teeth.
        for (let k = 0; k < 4; k++) {
          shape(pit, k % 2 ? wood : honey, span * (.25 + k * .17), 62 + (k % 2) * 28, (k - 1.5) * 14, 74, 10, 14, (k % 2 ? .42 : -.38));
        }
      }

      // Warning flag posts on both cliff lips.
      for (const x of [a - 22, b + 22]) {
        const post = group(pit, x - a, floor - sim.heightAt(x), -18);
        shape(post, ink, 0, 28, 0, 6, 60, 6);
        for (const y of [20, 38, 56]) shape(post, honey, 0, y, 0, 8, 9, 8);
        shape(post, cherry, 13, 54, 0, 19, 30, 6, -Math.PI / 2, cone);
      }

      // Slowly rising cold crevasse mist drifting up between the fangs.
      const mistCount = Math.min(8, Math.max(4, Math.floor(span / 110)));
      const mists = Array.from({ length: mistCount }, (_, i) => {
        const m = new THREE.Mesh(snow, mistMat);
        m.scale.set(62 + (i % 3) * 24, 24 + (i % 2) * 10, 38);
        pit.add(m);
        return m;
      });
      moves.push((_s, t, x) => {
        pit.visible = x > a - 1300 && x < b + 1300;
        if (!pit.visible) return;
        mists.forEach((m, i) => {
          const cycle = (t * .22 + i / mists.length) % 1;
          m.position.set(
            ((i + .5) / mists.length) * span + Math.sin(t * .9 + i * 2.1) * 28,
            34 + cycle * 135,
            (i % 2 ? 26 : -24),
          );
          const s = Math.sin(cycle * Math.PI);
          m.scale.y = Math.max(1, (22 + (i % 2) * 10) * (.5 + s * .8));
        });
      });
    }
    for (const r of resort.rides) {
      if (r.kind === 'chair') continue;
      const model = vehicle(root, r.kind);
      model.position.set(r.x, -sim.heightAt(r.x), 0);
      model.rotation.z = -sim.slopeAt(r.x);
      const marker = shape(model, honey, 0, 60, 0, 19, 17, 16, Math.PI, cone);
      moves.push((s, t, x) => {
        model.visible = s.available(r.x) && Math.abs(x - r.x) < 1200;
        marker.position.y = 60 + 5 * Math.sin(t * 5);
      });
    }
    for (const x of resort.rolls) {
      const mound = group(root, x + 80, -sim.heightAt(x + 80), 0);
      mound.rotation.z = -sim.slopeAt(x + 80);
      for (let i = -2; i <= 2; i++) shape(mound, i % 2 ? frost : white, i * 34, 4, 8, 68, 45 + (2 - Math.abs(i)) * 17, 59, 0, snow);
      moves.push((s, _t, gx) => { mound.visible = !s.rolled(x) && Math.abs(gx - x) < 1200; });
    }
    for (const x of resort.jumps) {
      const arrow = group(root, x, -sim.heightAt(x) - 2, -36);
      shape(arrow, ink, 0, 39, 0, 5, 84, 6);
      shape(arrow, cherry, 0, 76, 0, 45, 26, 7, .15);
      for (const dx of [-9, 5]) {
        beam(arrow, white, dx - 5, 68, dx + 4, 76, 5, 4);
        beam(arrow, white, dx + 4, 76, dx - 5, 84, 5, 4);
      }
    }
    for (const p of w.props) {
      const hut = p.kind === 'hut', tree = p.kind === 'tree' || p.kind === 'scenery', gate = p.kind === 'gate';
      const node = group(root, p.x, -sim.heightAt(p.x), p.kind === 'scenery' ? -145 : hut ? -86 : -12);
      if (p.kind === 'bear') {
        const bear = makeBear(true);
        bear.root.scale.setScalar(37);
        bear.root.position.y = 24;
        node.add(bear.root);
        moves.push((_s, t, x, alpha) => {
          const age = t - p.broken / 1000;
          const px = THREE.MathUtils.lerp(p.previousX, p.x, alpha);
          node.visible = Math.abs(px - x) < 1300 && (p.broken < 0 || age < .46 && !p.packed);
          if (!node.visible) return;
          node.position.set(px, -sim.heightAt(px), -12);
          if (p.broken >= 0) {
            node.rotation.z = -age * 3.4;
            node.scale.y = Math.max(.02, 1 - age * 2.1);
            return;
          }
          node.rotation.z = 0;
          node.scale.y = 1;
          const face = p.dir;
          bear.root.rotation.y = face > 0 ? -.35 : Math.PI + .35;
          const ground = -sim.slopeAt(px);
          bear.root.rotation.z = face > 0 ? ground : -ground;
          bear.legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 7 + (i % 2 ? Math.PI : 0)) * .36; });
          bear.body.position.y = Math.abs(Math.sin(t * 7)) * .04;
          bear.head.rotation.z = Math.sin(t * 3.5) * .06;
        });
        continue;
      }
      if (p.kind === 'rock') {
        shape(node, ink, 0, 30, 0, 80, 78, 66, .2, snow);
        shape(node, white, 0, 58, 0, 64, 25, 60, .15, snow);
        for (const side of [-1, 1]) shape(node, cherry, 0, 34, 35, 40, 7, 6, side * .75);
      } else if (p.kind === 'branch') {
        shape(node, wood, 0, 51, -55, 19, 108, 19);
        shape(node, wood, 0, 94, 0, 16, 16, 112);
        shape(node, white, 0, 104, 0, 19, 7, 112);
        shape(node, cherry, 0, 94, 52, 24, 17, 11);
      } else if (hut) {
        shape(node, wood, 0, 41, 0, 116, 86, 98);
        shape(node, ink, 0, 28, 48, 25, 58, 6);
        for (const sign of [-1, 1]) {
          shape(node, honey, sign * 34, 49, 50, 25, 26, 4);
          shape(node, ink, sign * 34, 49, 54, 3, 26, 3);
          shape(node, ink, sign * 34, 49, 54, 25, 3, 3);
          shape(node, ink, sign * 33, 98, 0, 85, 17, 118, -sign * .42);
          shape(node, white, sign * 33, 108, 0, 85, 13, 120, -sign * .42);
        }
        shape(node, wood, 33, 118, -22, 18, 45, 20);
      } else if (tree) {
        shape(node, wood, 0, 48, 0, 17, 100, 17);
        if (p.kind === 'tree') {
          shape(node, cherry, 0, 27, 9, 28, 30, 8);
          for (const y of [20, 34]) shape(node, white, 0, y, 15, 30, 6, 4, -.3);
        }
        for (let i = 0; i < 3; i++) {
          shape(node, 0x1c6468, 0, 76 + i * 31, 0, 97 - i * 18, 85, 96 - i * 18, 0, cone);
          shape(node, white, 0, 88 + i * 31, 0, 83 - i * 17, 75, 82 - i * 17, 0, cone);
        }
      } else {
        const h = gate ? 86 : 37;
        for (const dx of [-25, 25]) shape(node, wood, dx, h / 2, 0, 8, h + 14, 9);
        shape(node, cherry, 0, h, 0, 73, 17, 12);
        for (const dx of [-24, 0, 24]) shape(node, white, dx, h, 7.2, 11, 16.5, 1.6, -.4);
        shape(node, white, 0, h + 10.5, 0, 76, 5, 15);
      }
      moves.push((_s, t, x) => {
        const age = t - p.broken / 1000;
        const hitAge = t - p.hitAt / 1000;
        node.visible = Math.abs(p.x - x) < 1300 && (p.broken < 0 || age < .46 && !p.packed);
        if (!node.visible) return;
        if (p.broken >= 0) {
          node.rotation.z = -age * 3.4;
          node.scale.set(1, Math.max(.02, 1 - age * 2.1), 1);
        } else if (hitAge >= 0 && hitAge < 1.1) {
          if (tree) {
            node.rotation.z = -Math.sin(hitAge * 34) * Math.exp(-hitAge * 4.5) * .26;
            node.scale.set(1, 1, 1);
          } else if (p.kind === 'branch') {
            node.rotation.z = Math.sin(hitAge * 36) * Math.exp(-hitAge * 5) * .32;
            node.scale.set(1, 1, 1);
          } else {
            const jolt = Math.sin(hitAge * 46) * Math.exp(-hitAge * 8.5) * .09;
            node.rotation.z = 0;
            node.scale.set(1 + jolt, 1 - jolt, 1);
          }
        } else {
          node.rotation.z = 0;
          node.scale.set(1, 1, 1);
        }
      });
    }
    const mitten = group(root);
    shape(mitten, cherry, 0, 0, 0, 12, 22, 14, 0, snow);
    shape(mitten, ink, 0, -9, 0, 11, 5, 13);
    shape(mitten, 0xe4ad53, 0, 13, 0, 21, 7, 12, .3);
    moves.push((_s, t, x) => {
      const drift = w.drifts.find(d => d.tunnel && d.depth > 55 && Math.abs(x - d.x) < 23);
      mitten.visible = !!drift && !w.ride && sim.gary.alive && sim.gary.feetY > sim.heightAt(x) - 25;
      if (drift) mitten.position.set(x + 18, -sim.heightAt(x) + drift.depth + 5 * Math.sin(t * 18), 42);
    });
    for (const d of w.drifts) {
      const node = group(root, d.x, -sim.heightAt(d.x), 0);
      const bank = shape(node, frost, 0, 0, -24, 56, 1, 48, 0, snow);
      const crust = shape(node, white, 0, 0, 28, 52, 1, 28, 0, snow);
      const hole = shape(node, 0x78accd, 0, 12, 42, 40, 24, 10, 0, snow);
      moves.push((_s, _t, x) => {
        node.visible = d.depth > 0 && Math.abs(x - d.x) < 1000;
        // Keep foreground powder waist-deep so Gary and patrolling bears stay clearly visible above the drifts.
        bank.scale.y = d.depth * 0.95;
        bank.position.y = d.depth * 0.28;
        crust.scale.y = d.depth * 0.56;
        crust.position.y = d.depth * 0.16;
        hole.visible = d.tunnel && d.depth > 38;
      });
    }
    const river = resort.river;
    const current = group(root, river.x, -river.y, 0);
    const span = river.end - river.x;
    shape(current, blue, span / 2, -200, -14, span, 390, 160).material = glass;
    const crust = group(current);
    for (let i = 0; i < 9; i++) {
      shape(crust, frost, 25 + i * 50, -6, 0, 48, 12, 120);
      shape(crust, blue, 25 + i * 50, 1, 0, 2, 2, 85).rotation.y = i % 2 ? .4 : -.4;
    }
    moves.push(s => { crust.visible = !s.brokenRiver; });
    const water = shape(root, blue, lake.x + lake.width * lake.count / 2, -lake.y - 130, -20, lake.width * lake.count, 240, 151);
    water.material = glass;
    const fish = group(root, lake.x + 550, -lake.y - 40, 46);
    shape(fish, honey, 0, 0, 0, 40, 20, 12, 0, snow);
    shape(fish, cherry, -21, 0, 0, 22, 18, 6, -Math.PI / 2, cone);
    shape(fish, ink, 10, 3, 6, 4, 4, 4, 0, snow);
    moves.push((_s, t) => { fish.position.x = lake.x + 550 + Math.sin(t * 2) * 50; fish.position.y = -lake.y - 42 + Math.cos(t * 4) * 9; });
    for (const f of w.floes) {
      const node = group(root, f.x, -lake.y, 0);
      shape(node, blue, 0, -14.5, 0, lake.width - 2, 16, 117);
      shape(node, frost, 0, -3.5, 0, lake.width - 1, 6.5, 120);
      shape(node, white, -8, -2.5, 61.2, 66, 2.8, 2.4);
      const cracks = Array.from({ length: 4 }, (_, i) => {
        const crack = group(node, i * 16 - 24, 0, 62.5);
        beam(crack, ink, -6, 0, 3, -7, 0, 2.4);
        beam(crack, ink, 3, -7, -2, -19, 0, 2.4);
        beam(crack, ink, 3, -7, 9, -10, 0, 1.8);
        shape(crack, ink, -4, 0.8, -28, 2.6, 1.6, 62).rotation.y = i % 2 ? .34 : -.28;
        return crack;
      });
      moves.push((_s, _t, x) => {
        node.visible = !f.broken && Math.abs(f.x - x) < 1050;
        node.position.x = f.x;
        node.position.y = -lake.y - f.offset;
        node.rotation.z = -f.tilt;
        cracks.forEach((c, i) => { c.visible = f.cracks > i * .25; });
      });
    }

    const cables: THREE.Mesh[] = [];
    for (let i = 0; i < 32; i++) {
      const x = chair.x + i * (chair.end - chair.x) / 32;
      const x2 = x + (chair.end - chair.x) / 32;
      cables.push(beam(root, ink, x, -cableY(x), x2, -cableY(x2), -22, 5));
      beam(root, ink, x, -cableY(x), x2, -cableY(x2), -108, 4);
    }
    for (const x of [chair.x, chair.end]) {
      const base = -sim.heightAt(x);
      beam(root, ink, x, base, x, -cableY(x), -43, 16);
      shape(root, honey, x, -cableY(x), -33, 90, 14, 40);
      for (const dx of [-32, 32]) shape(root, ink, x + dx, -cableY(x) + 6, -26, 22, 22, 16, 0, snow);
    }
    for (let i = 0; i < 3; i++) {
      const seat = vehicle(root, 'chair');
      seat.scale.setScalar(.78);
      if (i === 1) passenger(seat);
      else snowman(seat);
      moves.push((_s, t) => {
        const x = chair.end - ((t * 122 + i * 760) % (chair.end - chair.x));
        seat.position.set(x, -cableY(x) - 90, -90);
        seat.rotation.z = Math.sin(t * 2 + i) * .1;
      });
    }
    const seat = vehicle(root, 'chair');
    const fray = group(seat, 0, WIPEOUT.liftArm, -22);
    const strands = Array.from({ length: 7 }, (_, i) => beam(fray, i % 2 ? cherry : honey,
      0, 0, (i-3)*10, -15 - i*2, 10, 4));
    moves.push((s, t, _x, alpha) => {
      const dt = t - s.snappedAt / 1000;
      const detached = Number.isFinite(dt);
      const chairX = THREE.MathUtils.lerp(s.previousChairX, s.chairX, alpha);
      const swing = THREE.MathUtils.lerp(s.previousSwing, s.swing, alpha);
      strands.forEach((wire, i) => { wire.visible = s.cableStress * strands.length > i; });
      fray.rotation.z = Math.sin(t * 30) * s.cableStress * .3;
      seat.visible = !detached || dt < 1.2;
      seat.position.set(chairX + Math.sin(swing) * WIPEOUT.liftArm,
        -cableY(chairX) - Math.cos(swing) * WIPEOUT.liftArm - (detached ? 450 * dt * dt : 0), 0);
      seat.rotation.z = swing + (detached ? 4 * dt : 0);
      for (const c of cables) if (detached && Math.abs(c.position.x - s.chairX) < 90) {
        c.visible = false;
      }
    });

    const ends = [-1, 1].map(side => ({ side, wire: shape(root, ink, 0, 0, -22, 80, 5, 5) }));
    moves.push((s, t) => {
      const dt = t - s.snappedAt / 1000;
      for (const { side, wire } of ends) {
        wire.visible = Number.isFinite(dt);
        if (!wire.visible) continue;
        const angle = Math.min(1, dt * 5) * 1.25 + Math.sin(dt * 12) * Math.exp(-dt * 2) * .35;
        const anchor = s.chairX + side * 90;
        wire.position.set(anchor - side * Math.cos(angle) * 40, -cableY(anchor) - Math.sin(angle) * 40, -22);
        wire.rotation.z = side * angle;
      }
    });
    const sled = vehicle(root, 'sled'), board = vehicle(root, 'board');
    const wreckedSled = vehicle(root, 'sled'), wreckedBoard = vehicle(root, 'board');
    wreckedSled.visible = wreckedBoard.visible = false;
    const scarf = group(root);
    const ribbons = Array.from({ length: 8 }, (_, i) => shape(scarf, i === 6 ? honey : cherry, -i * 9, 0, 0, 12, 8, 5));
    const ball = group(root);
    shape(ball, frost, 0, 0, 0, 2, 2, 2, 0, snow);
    for (let i = 0; i < 10; i++) {
      const a = i * .628;
      shape(ball, i % 2 ? white : frost, Math.sin(a) * .82, Math.cos(a) * .82, .15, .52, .49, .56, a, snow);
    }
    // A boot and a mitten stick out of the rolling shell. A window keeps Gary's face readable.
    shape(ball, ink, .23, 1.03, .15, .36, .24, .33, .24, snow);
    shape(ball, cherry, -.95, -.36, .1, .28, .39, .3, .6, snow);
    const fractures = Array.from({length: 6}, (_, i) => {
      const mark = group(ball);
      mark.rotation.z = i * Math.PI / 3;
      beam(mark, ink, .07, .85, -.06, .68, .82, .035);
      beam(mark, ink, -.06, .68, .12, .46, .94, .04);
      return mark;
    });
    const cargo = Array.from({ length: 5 }, (_, i) => shape(ball, i % 2 ? cherry : wood, Math.sin(i * 2) * .86, Math.cos(i * 2) * .86, .54, .18, .73, .2, i * 2));
    moves.push((s, t, _x, alpha) => {
      const g = sim.gary;
      const ride = g.alive ? s.ride : null;
      const stepSq = (g.x - g.previousX) ** 2 + (g.y - g.previousY) ** 2;
      const a = stepSq < 2500 ? alpha : 1;
      const gx = THREE.MathUtils.lerp(g.previousX, g.x, a);
      const gy = THREE.MathUtils.lerp(g.previousY, g.y, a);
      const feetY = THREE.MathUtils.lerp(g.previousFeetY, g.feetY, a);
      const angle = rideAngle(s, sim.now, a);
      const spin = Math.abs(s.spin - s.previousSpin) < Math.PI ? THREE.MathUtils.lerp(s.previousSpin, s.spin, a) : s.spin;
      sled.visible = ride === 'sled';
      board.visible = ride === 'board';
      ball.visible = ride === 'ball';
      scarf.visible = sled.visible || board.visible;
      if (scarf.visible) {
        const model = sled.visible ? sled : board;
        const landAge = t - s.landedAt / 1000;
        const squash = landAge >= 0 && landAge < .26 ? Math.sin(landAge / .26 * Math.PI) * .16 : 0;
        const carveLeft = s.carveUntil / 1000 - t;
        const carveEnv = carveLeft > 0 ? Math.sin(Math.min(1, carveLeft / .52) * Math.PI) : 0;
        const buzz = g.grounded(sim.now) ? Math.sin(t * 42) * Math.min(.7, Math.abs(g.body.velocity.x) * .05) : 0;
        model.position.set(gx, -feetY + buzz, carveEnv * 14);
        model.rotation.z = -angle;
        model.rotation.x = carveEnv * .22;
        model.scale.set(1 + squash * .45, 1 - squash, 1);
        scarf.position.set(gx - 7, -gy + (sled.visible ? 23 : 37) - squash * 8, -8 + carveEnv * 14);
        ribbons.forEach((bit, i) => {
          bit.position.x = -i * Math.min(9.5, 4 + Math.abs(g.body.velocity.x) * .58);
          bit.position.y = Math.sin(t * (14 + Math.abs(g.body.velocity.x) * .6) - i * .9) * i * .85 - i * .45;
        });
      }
      wreckedSled.visible = s.wrecked?.kind === 'sled';
      wreckedBoard.visible = s.wrecked?.kind === 'board';
      if (s.wrecked) {
        const wr = s.wrecked;
        const model = wr.kind === 'sled' ? wreckedSled : wreckedBoard;
        model.position.set(wr.x, -wr.y, 6);
        model.rotation.z = -wr.angle;
      }
      if (ball.visible) {
        fractures.forEach((m, i) => { m.visible = s.crushing * 7 > i; });
        ball.position.set(gx, -feetY + s.radius, 0);
        ball.scale.setScalar(s.radius);
        ball.rotation.z = -spin;
        const n = s.props.filter(p => p.packed).length;
        cargo.forEach((bit, i) => { bit.visible = i < n; });
      }
    });
    const debris = Array.from({ length: 72 }, () => shape(root, wood, 0, 0, 0, 1, 1, 1));
    const woodMat = debris[0].material;
    const woodLightMat = part(cube, honey, { outline: false }).material;
    const paintRedMat = part(cube, cherry, { outline: false }).material;
    const iceMat = part(shard, frost, { outline: false }).material;
    const iceBrightMat = part(shard, white, { outline: false }).material;
    const snowMat = part(snow, white, { outline: false }).material;
    const pineDarkMat = part(shard, 0x16565a, { outline: false }).material;
    const pineLightMat = part(shard, 0x247d78, { outline: false }).material;
    const coneMat = part(rockChip, 0x7c4627, { outline: false }).material;
    const rockDarkMat = part(rockChip, 0x354760, { outline: false }).material;
    const rockLightMat = part(rockChip, 0x627794, { outline: false }).material;
    moves.push((s, t) => debris.forEach((mesh, i) => {
      const bit = s.debris[i];
      mesh.visible = !!bit;
      if (!bit) return;
      const age = Math.max(0, t * 1000 - bit.born);
      const frac = THREE.MathUtils.clamp(age / bit.life, 0, 1);
      const fade = frac > .72 ? Math.max(.01, (1 - frac) / .28) : 1;
      const sz = bit.size * fade;
      mesh.position.set(bit.x, -bit.y, 18 + (bit.seed - .5) * 16);
      mesh.rotation.set(bit.kind === 'spark' ? 0 : bit.angle * .6, bit.kind === 'spark' ? 0 : bit.seed * 6.28, bit.angle);
      if (bit.kind === 'pine') {
        mesh.geometry = shard;
        mesh.scale.set(11 * sz, 24 * sz, 4.5 * sz);
        mesh.material = bit.seed > .45 ? pineDarkMat : pineLightMat;
      } else if (bit.kind === 'cone') {
        mesh.geometry = rockChip;
        mesh.scale.set(10 * sz, 14 * sz, 10 * sz);
        mesh.material = coneMat;
      } else if (bit.kind === 'rock') {
        mesh.geometry = rockChip;
        const ax = 1.25 - bit.seed * .55;
        const ay = .75 + bit.seed * .6;
        mesh.scale.set(15 * sz * ax, 14 * sz * ay, 12 * sz);
        mesh.material = bit.seed > .5 ? rockDarkMat : rockLightMat;
      } else if (bit.kind === 'spark') {
        mesh.geometry = shard;
        mesh.rotation.set(0, 0, bit.angle - Math.PI / 2);
        mesh.scale.set(6 * sz, 24 * sz * (1 - frac * .55), 4 * sz);
        mesh.material = sparkMat;
      } else if (bit.kind === 'ice') {
        mesh.geometry = shard;
        mesh.scale.set(13 * sz, 22 * sz, 6 * sz);
        mesh.material = bit.seed > .65 ? iceBrightMat : iceMat;
      } else if (bit.kind === 'snow') {
        mesh.geometry = snow;
        const puff = (1 + frac * .25) * sz;
        mesh.scale.set(13 * puff, 11 * puff, 12 * puff);
        mesh.material = snowMat;
      } else if (bit.kind === 'paint') {
        mesh.geometry = cube;
        mesh.scale.set(24 * sz, 6.5 * sz, 4.5 * sz);
        mesh.material = bit.seed > .45 ? paintRedMat : iceBrightMat;
      } else {
        mesh.geometry = cube;
        mesh.scale.set((22 + bit.seed * 12) * sz, 5.5 * sz, 7 * sz);
        mesh.material = bit.seed > .6 ? woodLightMat : woodMat;
      }
    }));
    const wall = group(root);
    const clouds = Array.from({ length: 24 }, (_, i) => shape(wall, i % 3 ? white : frost, 0, 0, -60 - i % 3 * 24, 1, 1, 1, 0, snow));
    const rocks = Array.from({ length: 5 }, (_, i) => shape(wall, i % 2 ? ink : 0x627493, 0, 0, -24, 43, 37, 36, 0, snow));
    const rescue = group(root);
    shape(rescue, ink, 0, 0, 0, 90, 13, 4);
    const time = shape(rescue, cherry, 0, 0, 4, 83, 8, 3);
    moves.push((s, t) => {
      const wave = s.wave;
      wall.visible = wave?.state === 'flowing';
      if (wave && wall.visible) clouds.forEach((c, i) => {
        const x = wave.frontX - 55 - (i % 8) * 72;
        const size = 175 + (i % 8) * 31 + 15 * Math.sin(i + t * 9);
        c.position.set(x, -wave.flowY(x) + size * (.18 + Math.floor(i / 8) * .34), c.position.z);
        c.scale.setScalar(size);
        c.rotation.z = -t * 2 - i;
      });
      if (wave && wall.visible) rocks.forEach((rock, i) => {
        const x = wave.frontX - 80 - i * 102;
        rock.position.set(x, -wave.flowY(x) + 40 + Math.abs(Math.sin(t * 4 + i)) * 128, -28);
        rock.rotation.z = -t * (3 + i);
      });
      const danger = Math.max(s.crushing, wave?.burial ?? 0, s.submerged / WIPEOUT.swimMs);
      rescue.visible = danger > 0 && sim.gary.alive;
      rescue.position.set(sim.gary.x, -sim.gary.y + 99, 52);
      time.scale.x = 83 * Math.max(0, 1 - danger);
      time.position.x = (time.scale.x - 83) / 2;
    });
  }

  update(sim: Sim, rig: GaryRig, title: boolean, alpha = 1) {
    if (this.liftedHat) {
      this.liftedHat.hat.position.y = this.liftedHat.y;
      this.liftedHat = undefined;
    }
    this.beard.visible = false;
    const w = sim.winter;
    if (this.run !== w || this.generation !== (w?.generation ?? -1)) {
      this.generation = w?.generation ?? -1;
      this.root.clear();
      this.moves.length = 0;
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
    if (!g.alive || sim.won) return;
    if (gx < chair.x && w.drifts.some(d => d.tunnel)) {
      if (this.beard.parent !== rig.head) rig.head.add(this.beard);
      this.beard.visible = true;
    }
    if (w.ride === 'ball') {
      const spin = Math.abs(w.spin - w.previousSpin) < Math.PI ? THREE.MathUtils.lerp(w.previousSpin, w.spin, a) : w.spin;
      rig.root.position.set(toX(gx), toY(feetY - w.radius) + .03, w.radius / 40 * .78);
      rig.root.rotation.z = Math.atan2(-Math.sin(spin), Math.cos(spin));
      rig.body.scale.setScalar(.78);
    } else if (w.ride) {
      const t = sim.now / 1000;
      const seated = w.ride === 'sled' || (w.ride === 'chair' && !w.standing);
      const grounded = g.grounded(sim.now);
      const speedFrac = THREE.MathUtils.clamp(Math.abs(g.body.velocity.x) / WIPEOUT.rideLimit, 0, 1);
      const braking = sim.now < w.brakingUntil ? (w.brakingUntil - sim.now) / WIPEOUT.brakeMs : 0;
      const carveEnv = sim.now < w.carveUntil ? Math.sin(((w.carveUntil - sim.now) / 520) * Math.PI) : 0;
      const landAge = (sim.now - w.landedAt) / 1000;
      const landSquash = landAge >= 0 && landAge < .26 ? Math.sin(landAge / .26 * Math.PI) * .18 : 0;
      const swing = THREE.MathUtils.lerp(w.previousSwing, w.swing, a);
      const angle = rideAngle(w, sim.now, a);
      const buzz = grounded && w.ride !== 'chair' ? Math.sin(t * 42) * speedFrac * .018 : 0;
      rig.root.position.set(toX(gx), toY(gy) + buzz, carveEnv * .35);
      rig.root.rotation.z = w.ride === 'chair' ? swing : -angle;
      rig.body.rotation.y = w.ride === 'board' ? .52 + carveEnv * .25 : 1.24 - carveEnv * .35;
      rig.body.rotation.z = carveEnv * .28;
      rig.body.position.y = (seated ? -.18 : .13) - landSquash * .22;
      rig.body.scale.set(1 + landSquash * .2, 1 - landSquash * .35, 1 + landSquash * .2);
      if (w.ride === 'chair' && w.standing) rig.root.position.y += .85;

      if (w.ride === 'sled') {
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
      } else if (w.ride === 'board') {
        const air = !grounded ? 1 : 0;
        const crouch = .22 + landSquash * .7 + speedFrac * .15;
        rig.hipL.rotation.x = rig.hipR.rotation.x = -.44 - crouch;
        rig.kneeL.rotation.x = rig.kneeR.rotation.x = .76 + crouch * 1.1;
        rig.torso.rotation.x = .18 + crouch * .35 - air * .15;
        rig.head.rotation.y = carveEnv * .45;
        const bal = air ? Math.sin(t * 18) * .28 + THREE.MathUtils.clamp(w.omega * 10, -.5, .5) : Math.sin(t * 10) * .12;
        rig.shoulderL.rotation.z = -(1.45 + air * .6 + bal);
        rig.shoulderR.rotation.z = 1.45 + air * .6 - bal;
        rig.elbowL.rotation.x = rig.elbowR.rotation.x = -.35;
      } else {
        // Chairlift: dangle legs while seated; wave enthusiastically when standing up for the marmot!
        rig.hipL.rotation.x = rig.hipR.rotation.x = seated ? -1.38 : -.36;
        rig.kneeL.rotation.x = seated ? .85 + Math.sin(t * 6.5) * .42 : .55;
        rig.kneeR.rotation.x = seated ? .85 - Math.sin(t * 6.5) * .42 : .55;
        rig.torso.rotation.x = seated ? -.12 : .12 + Math.sin(t * 9) * .08;
        const wave = w.standing ? Math.sin(t * 18) * .45 : 0;
        rig.shoulderL.rotation.z = -(w.standing ? 2.55 + wave : .52);
        rig.shoulderR.rotation.z = w.standing ? 2.35 - wave : .52;
      }
      if (sim.now < w.tumbleUntil) {
        const progress = (w.tumbleUntil - sim.now) / WIPEOUT.remountMs;
        if (w.ride === 'sled') {
          this.liftedHat = { hat: rig.hat, y: rig.hat.position.y };
          rig.hat.position.y += Math.sin(progress * Math.PI) * .45;
        }
        rig.root.rotation.z += progress * Math.PI * 2;
        rig.root.position.y += Math.sin(progress * Math.PI) * .65;
      }
    } else if (sim.now < w.tumbleUntil) {
      rig.root.rotation.z = (w.tumbleUntil - sim.now) * .013;
      rig.root.position.y += .36;
      rig.body.rotation.z = 0;
    } else {
      rig.body.rotation.z = 0;
    }
  }
}

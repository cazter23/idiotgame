import { glacier, Spindrift } from './resort-detail';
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
const deepWaterMat = new THREE.MeshToonMaterial({ color: 0x0b4b75, transparent: true, opacity: .76, depthWrite: false });
const rippleMat = new THREE.MeshBasicMaterial({ color: 0xeafaff, transparent: true, opacity: .46, depthWrite: false });
const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xdff8ff, transparent: true, opacity: .55, depthWrite: false });
const crackGlowMat = new THREE.MeshBasicMaterial({ color: 0xdcfaff });
const splashMat = new THREE.MeshBasicMaterial({ color: 0xf4fdff, transparent: true, opacity: .78, depthWrite: false });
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
    shape(node, cherry, 0, 13, 16, 81, 9, 3);
    for (const x of [-31, -14, 14, 31]) shape(node, honey, x, 13, 18, 4, 4, 3, 0, snow);
    for (const side of [-1, 1]) beam(node, ink, 49, 23, 13, 30, side * 12, 2);
  } else if (kind === 'board') {
    shape(node, ink, 0, 2.5, 0, 88, 5, 28);
    shape(node, 0x16cbb7, 0, 6.5, 0, 85, 3.4, 26.6);
    for (const side of [-1, 1]) {
      shape(node, honey, side * 46, 8, 0, 19, 6.5, 27.2, side * .48);
      shape(node, ink, side * 14, 12, 0, 13, 9, 21, side * .12);
      shape(node, honey, side * 14, 14, 10, 14, 3, 3, side * .12);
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
  private drift = new Spindrift();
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
    root.add(this.drift.mesh);
    moves.push((s, _t, x) => this.drift.update(sim, s, x, sim.gary.feetY));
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

      glacier(pit, span, leftLipY, rightLipY);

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
      // Sculpted wind-carved snow-roll drift with a perched starter snowball and resort stake.
      const mound = group(root, x + 80, -sim.heightAt(x + 80), 0);
      mound.rotation.z = -sim.slopeAt(x + 80);
      // Soft glacier-blue shadow base tucked along the slope
      shape(mound, 0x9cd6f0, -8, -4, -14, 178, 30, 68, .05, snow);
      shape(mound, frost, 6, 4, -8, 152, 34, 62, -.06, snow);
      // Smooth tapered windward crest sweeping up into a curled snow lip
      shape(mound, white, -38, 6, 6, 86, 28, 56, .16, snow);
      shape(mound, white, 8, 14, 8, 108, 38, 58, -.04, snow);
      shape(mound, white, 54, 5, 6, 72, 24, 52, -.24, snow);
      // Perched starter snowball poised right on the crest
      shape(mound, frost, 16, 36, 10, 44, 42, 42, .25, snow);
      shape(mound, white, 14, 39, 13, 38, 36, 36, -.15, snow);
      // Jaunty red-striped alpine marker stake poking from the back bank
      beam(mound, ink, -52, 6, -46, 56, -24, 5);
      shape(mound, cherry, -47, 46, -24, 16, 12, 6, .12);
      shape(mound, white, -47, 46, -20.5, 16, 4, 2, .12);
      moves.push((s, _t, gx) => { mound.visible = !s.rolled(x) && Math.abs(gx - x) < 1200; });
    }
    // The final gate echoes the race bib colours and frames the last launch.
    const gateX = resort.summitLip - 90;
    const finish = group(root, gateX, -sim.heightAt(gateX), -59);
    for (const side of [-1, 1]) {
      const x = side * 102;
      const foot = sim.heightAt(gateX) - sim.heightAt(gateX + x);
      beam(finish, ink, x, foot, x, 205, 0, 10);
      shape(finish, cherry, x, foot + 32, 0, 22, 74, 22);
      for (const dy of [18, 35]) shape(finish, white, x, foot + dy, 0, 23, 8, 23);
      shape(finish, honey, x, 207, 0, 17, 17, 17, 0, snow);
    }
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
      shape(finish, (i + j) % 2 ? ink : white, (i - 5.5) * 17, 182 + j * 17, 6, 17, 17, 4);
    }
    moves.push((_s, _t, x) => { finish.visible = Math.abs(x - gateX) < 1150; });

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
        shape(node, ink, 0, 30, 0, 82, 84, 70, .2, rockChip);
        shape(node, 0x596780, 5, 36, 6, 69, 69, 58, -.45, rockChip);
        for (const side of [-1, 1]) shape(node, 0x414d65, side * 28, 10, 10, 31, 34, 35, side * .4, rockChip);
        beam(node, ink, 14, 55, 6, 42, 31, 3);
        beam(node, ink, 6, 42, 17, 34, 31, 3);
        shape(node, white, 0, 58, 0, 64, 25, 60, .15, snow);
        for (const side of [-1, 1]) shape(node, cherry, 0, 34, 35, 40, 7, 6, side * .75);
      } else if (p.kind === 'branch') {
        shape(node, wood, 0, 51, -55, 19, 108, 19);
        shape(node, wood, 0, 94, 0, 16, 16, 112);
        shape(node, white, 0, 104, 0, 19, 7, 112);
        shape(node, cherry, 0, 94, 52, 24, 17, 11);
      } else if (hut) {
        for (const x of [-52, 52]) shape(node, ink, x, 40, 48, 8, 81, 7);
        for (const y of [8, 71]) shape(node, 0x753f32, 0, y, 50, 111, 5, 4);
        shape(node, honey, 8, 30, 53, 5, 5, 4, 0, snow);
        shape(node, cherry, 0, 64, 52, 34, 8, 10);
        shape(node, white, 0, 69, 52, 36, 5, 11);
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
        shape(node, white, 33, 141, -22, 24, 7, 25);
        for (let i = 0; i < 4; i++) {
          const puff = shape(node, white, 0, 0, -22, 1, 1, 1, 0, snow);
          moves.push((_s, t) => {
            if (!node.visible) return;
            const life = (t * .5 + i / 4 + p.x) % 1;
            puff.position.set(33 - 51 * life * life + Math.sin(t * 3 + i) * 3, 148 + life * 75, -22);
            puff.scale.setScalar(5 + 19 * Math.sin(life * Math.PI));
          });
        }
      } else if (tree) {
        shape(node, wood, 0, 48, 0, 17, 100, 17);
        for (let i = 0; i < 8; i++) {
          const side = i % 2 ? 1 : -1;
          const y = 55 + i * 11;
          const x = side * (46 - i * 4);
          shape(node, 0x13595c, x, y, 12, 46 - i * 3, 20, 38, side * .38, snow);
          shape(node, white, x, y + 6, 14, 44 - i * 3, 14, 39, side * .38, snow);
        }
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
      if (p.kind === 'tree' || p.kind === 'rock') {
        const pine = p.kind === 'tree';
        const burst = group(root, p.x, -sim.heightAt(p.x), 45);
        const bits = Array.from({ length: 17 }, (_, i) => shape(burst,
          pine ? (i % 3 ? white : frost) : (i % 2 ? honey : 0xfff8a5),
          0, 0, 0, 1, 1, 1, 0, pine ? snow : shard));
        moves.push((_s, t) => {
          const age = t - p.hitAt / 1000;
          burst.visible = age >= 0 && age < (pine ? .95 : .38);
          if (!burst.visible) return;
          bits.forEach((bit, i) => {
            const phase = i * 2.4;
            if (pine) {
              const u = Math.max(0, age - (i % 5) * .04);
              bit.position.set(Math.sin(phase) * (24 + u * 132), 62 + i * 5 + u * (90 + i * 7) - u * u * 610, 0);
              bit.scale.setScalar(bit.position.y > 0 ? (14 + i % 4 * 6) * (1 - u) : 0);
            } else {
              const r = 26 + age * 205;
              bit.position.set(-30 + Math.cos(phase) * r, 35 + Math.sin(phase) * r, 0);
              bit.rotation.z = phase - Math.PI / 2;
              bit.scale.set(6, (1 - age / .38) * (22 + i % 3 * 18), 5);
            }
          });
        });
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
    for (let di = 0; di < w.drifts.length; di++) {
      const d = w.drifts[di];
      const slope = -sim.slopeAt(d.x);
      const node = group(root, d.x, -sim.heightAt(d.x), 0);
      node.rotation.z = slope;
      // Sculpted overlapping wind-swept snowdrifts rather than tall bulbous pillars.
      const bank = shape(node, 0xa8dbf2, -6, 0, -24, 86, 1, 56, .12, snow);
      const crest = shape(node, white, 4, 0, -14, 78, 1, 42, -.08, snow);
      const apron = shape(node, di % 2 ? white : 0xeef9ff, 2, 0, 26, 74, 1, 24, .06, snow);
      const holeRim = shape(node, white, 0, 12, 34, 48, 28, 10, 0, snow);
      const hole = shape(node, 0x4b7fa3, 0, 10, 39, 36, 22, 10, 0, snow);
      moves.push((_s, _t, x) => {
        node.visible = d.depth > 0 && Math.abs(x - d.x) < 1000;
        // Keep foreground powder waist-deep so Gary and patrolling bears stay clearly visible above the drifts.
        bank.scale.y = d.depth * 0.86;
        bank.position.y = d.depth * 0.22;
        crest.scale.y = d.depth * 0.72;
        crest.position.y = d.depth * 0.26;
        apron.scale.y = d.depth * 0.44;
        apron.position.y = d.depth * 0.12;
        holeRim.visible = hole.visible = d.tunnel && d.depth > 38;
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
    // Detailed glacial Lake Hypothermia: deep lakebed, submerged rocks & kelp, icy banks, layered water,
    // undulating ripples, rising bubbles, a darting school of minnows, bobbing warning buoy, and the hero fish!
    const lakeW = lake.width * lake.count;
    const lakeGroup = group(root, lake.x, -lake.y, 0);
    // Deep indigo abyss bed & rocky basin walls
    const lakeBed = new THREE.Mesh(cube, abyssMat);
    lakeBed.position.set(lakeW / 2, -264, -22);
    lakeBed.scale.set(lakeW + 44, 40, 185);
    lakeGroup.add(lakeBed);
    for (let i = 0; i < 9; i++) {
      const rx = 38 + i * (lakeW - 76) / 8 + Math.sin(i * 3.1) * 18;
      const rw = 46 + (i % 3) * 20;
      const rh = 24 + ((i * 5) % 3) * 14;
      shape(lakeGroup, i % 2 ? 0x1a3554 : 0x264b70, rx, -246 + rh * .32, (i % 3 - 1) * 28 - 14, rw, rh, rw * .8, i * .6, rockChip);
    }
    const kelps = Array.from({ length: 7 }, (_, i) => {
      const kx = 64 + i * (lakeW - 128) / 6;
      const kh = 54 + (i % 3) * 24;
      const k = shape(lakeGroup, i % 2 ? 0x116670 : 0x187d7d, kx, -242 + kh * .5, -36 + (i % 2) * 20, 10, kh, 6, 0, shard);
      return { mesh: k, baseX: kx, h: kh, phase: i * 1.3 };
    });
    // Icy snow-overhung shoreline ledges on both banks
    for (const [bx, dir] of [[-10, 1], [lakeW + 10, -1]] as const) {
      shape(lakeGroup, 0x286794, bx, -124, -18, 32, 248, 146);
      shape(lakeGroup, frost, bx + dir * 10, -6, 0, 38, 18, 128);
      shape(lakeGroup, white, bx + dir * 6, 5, 2, 34, 10, 132, -dir * .08, snow);
      for (let k = 0; k < 3; k++) {
        const ih = 24 + k * 14;
        const ic = new THREE.Mesh(shard, k % 2 ? fangGlowMat : tipWhiteMat);
        ic.position.set(bx + dir * (16 + k * 6), -14 - ih * .5, (k - 1) * 26);
        ic.scale.set(11, ih, 11);
        ic.rotation.z = Math.PI + dir * .08;
        lakeGroup.add(ic);
      }
    }
    // Two-tone layered glacial water (deep lower teal + translucent turquoise surface)
    const deepWater = new THREE.Mesh(cube, deepWaterMat);
    deepWater.position.set(lakeW / 2, -162, -46);
    deepWater.scale.set(lakeW + 8, 195, 130);
    lakeGroup.add(deepWater);
    const water = shape(lakeGroup, blue, lakeW / 2, -118, -16, lakeW + 4, 224, 146);
    water.material = glass;
    // Animated surface meniscus ripples along the top of the lake
    const ripples = Array.from({ length: 12 }, (_, i) => {
      const m = new THREE.Mesh(cube, rippleMat);
      m.scale.set(42 + (i % 3) * 18, 3.2, 6);
      lakeGroup.add(m);
      return { mesh: m, baseX: (i + .5) * (lakeW / 12), z: i % 2 ? 56 : -44, phase: i * .9 };
    });
    // Rising trapped air bubbles drifting up from the lakebed
    const bubbles = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, bubbleMat);
      const r = 5 + (i % 3) * 3.5;
      m.scale.setScalar(r);
      lakeGroup.add(m);
      return { mesh: m, baseX: 45 + ((i * 83) % (lakeW - 90)), z: (i % 3 - 1) * 24, speed: .22 + (i % 4) * .06, phase: i * .37 };
    });
    // Small darting minnow silhouettes deep under the ice
    const minnows = Array.from({ length: 4 }, (_, i) => {
      const m = group(lakeGroup, 0, -110 - i * 28, -22 + (i % 2) * 32);
      shape(m, i % 2 ? 0x7fd8f0 : 0x5ab7d6, 0, 0, 0, 22, 10, 6, 0, snow);
      shape(m, 0x9ceeff, -12, 0, 0, 11, 10, 4, -Math.PI / 2, cone);
      return { node: m, baseX: 110 + i * 145, amp: 55 + i * 15, speed: 1.4 + i * .35, phase: i * 1.9, y: -102 - i * 26 };
    });
    // Slapstick red/white warning buoy bobbing in the open-water hole
    const holeX = ((resort.openWater[0] ?? 3) + .5) * lake.width;
    const buoy = group(lakeGroup, holeX, -8, -14);
    shape(buoy, cherry, 0, 10, 0, 18, 22, 18, 0, snow);
    shape(buoy, white, 0, 12, 0, 20, 6, 20);
    beam(buoy, ink, 0, 20, 0, 42, 0, 3);
    shape(buoy, honey, 0, 44, 0, 9, 9, 9, 0, snow);
    // Hero golden-orange alpine fish with wagging tail & smooth turn-around
    const fish = group(lakeGroup, 520, -48, 38);
    shape(fish, honey, 0, 0, 0, 42, 22, 14, 0, snow);
    const fishTail = shape(fish, cherry, -22, 0, 0, 24, 20, 6, -Math.PI / 2, cone);
    shape(fish, cherry, 4, 11, 0, 16, 10, 4, .35, shard);
    shape(fish, white, 12, 4, 6.5, 7, 7, 3, 0, snow);
    shape(fish, ink, 13.5, 4, 8, 3.8, 3.8, 3, 0, snow);
    moves.push((_s, t, x) => {
      lakeGroup.visible = x > lake.x - 1300 && x < lake.x + lakeW + 1300;
      if (!lakeGroup.visible) return;
      const fx = lakeW * .68 + Math.sin(t * 1.45) * 115;
      const vx = Math.cos(t * 1.45);
      fish.position.set(fx, -54 + Math.sin(t * 3.1) * 14, 38);
      fish.scale.x = vx >= 0 ? 1 : -1;
      fish.rotation.z = Math.cos(t * 3.1) * .18;
      fishTail.rotation.y = Math.sin(t * 13) * .42;
      buoy.position.y = -6 + Math.sin(t * 2.8) * 5;
      buoy.rotation.z = Math.sin(t * 2.1 + .6) * .22;
      for (const r of ripples) {
        r.mesh.position.set(r.baseX + Math.sin(t * 1.7 + r.phase) * 14, -3 + Math.sin(t * 3.4 + r.phase) * 2.4, r.z);
      }
      for (const b of bubbles) {
        const u = (t * b.speed + b.phase) % 1;
        b.mesh.position.set(b.baseX + Math.sin(t * 3.2 + b.phase * 6) * 9, -236 + u * 224, b.z);
        const s = Math.sin(u * Math.PI);
        b.mesh.scale.setScalar((4 + (b.phase * 10 % 4)) * (.35 + s * .8));
      }
      for (const m of minnows) {
        const dir = Math.cos(t * m.speed + m.phase);
        m.node.position.set(m.baseX + Math.sin(t * m.speed + m.phase) * m.amp, m.y + Math.sin(t * 2.4 + m.phase) * 7, m.node.position.z);
        m.node.scale.x = dir >= 0 ? 1 : -1;
      }
      for (const k of kelps) {
        k.mesh.rotation.z = Math.sin(t * 1.9 + k.phase) * .2;
      }
    });

    // Progressive cracking ice floes: two-half slab geometry, continuously growing fracture spiderweb,
    // pre-break frost flash + shudder, and animated split-apart sink & splash when shattered!
    for (let fi = 0; fi < w.floes.length; fi++) {
      const f = w.floes[fi];
      const node = group(root, f.x, -lake.y, 0);
      const halfW = (lake.width - 3) / 2;
      const halves = [-1, 1].map((side) => {
        const half = group(node, 0, 0, 0);
        const cx = side * (halfW / 2 + .5);
        // Deep cyan translucent ice body + bright frost deck + snow-rimmed front edge
        shape(half, 0x249fd0, cx, -15, 0, halfW, 17, 114);
        shape(half, 0x62ccf0, cx, -7.5, 58, halfW - 1, 9, 4);
        shape(half, frost, cx, -3.2, 0, halfW + .6, 6.2, 120);
        shape(half, white, cx, -1.2, 58.8, halfW - 4, 3.2, 4.2);
        // Underside hanging icicle teeth so each floe looks thick and glacial
        const ic = new THREE.Mesh(shard, fangGlowMat);
        ic.position.set(cx + side * 6, -29 - (fi % 2) * 5, 22 * side);
        ic.scale.set(14, 18 + (fi % 3) * 6, 12);
        ic.rotation.z = Math.PI + side * .1;
        half.add(ic);
        return { half, side };
      });

      // Progressive fracture network: razor-thin inlaid top-surface ice fissures + flush front cross-section
      // V-cracks that race across the slab as f.cracks grows from 0 -> 1.
      const crackSpec: { x: number; y: number; z: number; len: number; w: number; rz: number; ry: number; front: boolean; start: number; end: number }[] = [
        // Primary center fault line across the top deck & jagged split down the front ice edge
        { x: 0, y: .12, z: 4, len: 108, w: 1.8, rz: 0, ry: Math.PI / 2 + .14, front: false, start: .04, end: .36 },
        { x: -1.5, y: -5.5, z: 60.6, len: 14, w: 1.8, rz: -1.18, ry: 0, front: true, start: .06, end: .34 },
        { x: 2.5, y: -15, z: 60.6, len: 15, w: 1.7, rz: -1.95, ry: 0, front: true, start: .18, end: .48 },
        // Secondary diagonal ice fractures branching outward across the surface
        { x: -16, y: .12, z: 18, len: 56, w: 1.5, rz: 0, ry: .62, front: false, start: .26, end: .62 },
        { x: 18, y: .12, z: -12, len: 60, w: 1.5, rz: 0, ry: -.54, front: false, start: .38, end: .74 },
        // Front edge fracture forks
        { x: -20, y: -7.5, z: 60.6, len: 16, w: 1.5, rz: -1.02, ry: 0, front: true, start: .45, end: .78 },
        { x: 22, y: -8.5, z: 60.6, len: 16, w: 1.5, rz: -2.12, ry: 0, front: true, start: .56, end: .88 },
        // Critical cross-fractures right before shattering
        { x: 0, y: .12, z: 32, len: 80, w: 1.7, rz: 0, ry: .08, front: false, start: .68, end: .98 },
      ];
      const crackMeshes = crackSpec.map((c) => {
        const g = group(node, c.x, c.y, c.z);
        g.rotation.set(0, c.ry, c.rz);
        // Flush deep glacier-navy hairline fissure (flat on top or flush on front face — never a thick rod)
        const dark = c.front
          ? shape(g, 0x164a72, 0, 0, 0, c.len, c.w, .9)
          : shape(g, 0x164a72, 0, 0, 0, c.len, .55, c.w);
        // Thin crystalline cyan-white refraction highlight hugging the fissure edge
        const glow = new THREE.Mesh(cube, crackGlowMat);
        if (c.front) {
          glow.position.set(1.2, 0, .2);
          glow.scale.set(c.len * .92, c.w * .48, .65);
        } else {
          glow.position.set(0, .16, c.w * .72);
          glow.scale.set(c.len * .94, .35, c.w * .55);
        }
        g.add(glow);
        return { g, dark, glow, start: c.start, end: c.end };
      });
      // Thin center fault flash seam that gleams icy-white when the floe is about to give way
      const stressBar = new THREE.Mesh(cube, crackGlowMat);
      stressBar.position.set(0, .32, 0);
      stressBar.scale.set(3.5, .7, 118);
      stressBar.visible = false;
      node.add(stressBar);

      // Water splash droplets that burst up when this floe shatters
      const splashGroup = group(root, f.x, -lake.y, 26);
      const splashDrops = Array.from({ length: 7 }, (_, i) => {
        const m = new THREE.Mesh(snow, splashMat);
        splashGroup.add(m);
        return { m, vx: (i - 3) * 26 + (i % 2 ? 7 : -7), vy: 95 + (3 - Math.abs(i - 3)) * 28, r: 9 + (i % 3) * 5 };
      });
      splashGroup.visible = false;

      moves.push((_s, t, x) => {
        const near = Math.abs(f.x - x) < 1100;
        const breakAge = f.broken && f.brokenAt >= 0 ? t - f.brokenAt / 1000 : -1;
        const breaking = breakAge >= 0 && breakAge < .88;
        node.visible = near && (!f.broken || breaking);
        splashGroup.visible = near && breakAge >= 0 && breakAge < .58;

        if (splashGroup.visible) {
          splashGroup.position.set(f.x, -lake.y, 26);
          const u = breakAge / .58;
          for (const d of splashDrops) {
            d.m.position.set(d.vx * breakAge, Math.max(-18, d.vy * breakAge - 260 * breakAge * breakAge), 0);
            d.m.scale.setScalar(Math.max(.1, d.r * (1 - u * .85)));
          }
        }
        if (!node.visible) return;

        node.position.x = f.x;
        if (breaking) {
          // Hinged split-apart & sink into the icy water!
          node.position.y = -lake.y - f.offset;
          node.rotation.z = 0;
          stressBar.visible = false;
          for (const c of crackMeshes) c.g.visible = false;
          const sink = breakAge * breakAge * 215;
          const fade = Math.max(.05, 1 - Math.max(0, (breakAge - .42) / .46));
          for (const { half, side } of halves) {
            half.position.set(side * (6 + breakAge * 26), -sink, 0);
            half.rotation.z = side * breakAge * 1.45;
            half.scale.setScalar(fade);
          }
          return;
        }

        // Intact (or cracking) floe: subtle shudder as cracks approach critical failure
        const crit = THREE.MathUtils.clamp((f.cracks - .62) / .38, 0, 1);
        const shudderX = crit > 0 ? Math.sin(t * 54 + fi * 2) * crit * 2.4 : 0;
        const shudderY = crit > 0 ? Math.cos(t * 46 + fi) * crit * 1.8 : 0;
        node.position.set(f.x + shudderX, -lake.y - f.offset - crit * 4 + shudderY, 0);
        node.rotation.z = -f.tilt;
        for (const { half } of halves) {
          half.position.set(0, 0, 0);
          half.rotation.z = 0;
          half.scale.setScalar(1);
        }
        for (const c of crackMeshes) {
          const p = THREE.MathUtils.clamp((f.cracks - c.start) / Math.max(.01, c.end - c.start), 0, 1);
          c.g.visible = p > 0;
          if (!c.g.visible) continue;
          // Grow smoothly along the crack axis and widen slightly under heavy stress
          c.g.scale.set(p, .55 + p * .6 + crit * .45, .6 + p * .5);
          c.glow.visible = p > .25;
        }
        stressBar.visible = crit > .15;
        if (stressBar.visible) {
          const pulse = .5 + .5 * Math.sin(t * 28 + fi);
          stressBar.scale.set(3 + crit * 7 * (.6 + pulse * .6), 2.4, 118 * crit);
        }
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
      for (const dx of [-32, 32]) {
        beam(root, ink, x, -cableY(x) - 48, x + dx, -cableY(x), -43, 6);
        shape(root, ink, x + dx, -cableY(x) + 6, -26, 22, 22, 16, 0, snow);
        shape(root, honey, x + dx, -cableY(x) + 6, -16, 10, 10, 5, 0, snow);
      }
      for (let y = base + 12; y < -cableY(x) - 24; y += 18) shape(root, 0x7495b2, x, y, -33, 21, 4, 5);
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
    const stress = shape(fray, cherry, 0, 0, 14, 1, 1, 1, 0, snow);
    const strands = Array.from({ length: 7 }, (_, i) => beam(fray, i % 2 ? cherry : honey,
      0, 0, (i-3)*10, -15 - i*2, 10, 4));
    moves.push((s, t, _x, alpha) => {
      const dt = t - s.snappedAt / 1000;
      const detached = Number.isFinite(dt);
      const chairX = THREE.MathUtils.lerp(s.previousChairX, s.chairX, alpha);
      const swing = THREE.MathUtils.lerp(s.previousSwing, s.swing, alpha);
      strands.forEach((wire, i) => { wire.visible = s.cableStress * strands.length > i; });
      stress.scale.setScalar(s.cableStress * (17 + Math.sin(t * 21) * 5));
      fray.rotation.z = Math.sin(t * 30) * s.cableStress * .3;
      seat.visible = !detached || dt < 1.2;
      seat.position.set(chairX + Math.sin(swing) * WIPEOUT.liftArm,
        -cableY(chairX) - Math.cos(swing) * WIPEOUT.liftArm - (detached ? 450 * dt * dt : 0), 0);
      seat.rotation.z = swing + (detached ? 4 * dt : 0);
      for (const c of cables) {
        const dist = c.position.x - chairX;
        c.visible = !detached || Math.abs(dist) >= 90;
        c.position.y = -cableY(c.position.x) + (detached ? 0 :
          Math.sin(t * 30 + dist * .024) * s.cableStress * 4 * Math.exp(-Math.abs(dist) / 160));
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
    const cracks = group(sled, 0, 18, 19);
    beam(cracks, ink, -7, 4, 3, -2, 0, 3);
    beam(cracks, ink, 3, -2, -3, -5, 0, 3);
    beam(cracks, ink, -3, -5, 5, -10, 0, 3);
    const wreckedSled = group(root), wreckedBoard = vehicle(root, 'board');
    const halves = [-1, 1].map(side => {
      const half = group(wreckedSled);
      for (const z of [-14, 14]) {
        shape(half, ink, 0, 3, z, 43, 5, 5);
        shape(half, cherry, side * 7, 11, z, 6, 13, 6);
        if (side > 0) beam(half, cherry, 19, 4, 31, 23, z, 5);
      }
      for (let i = -2; i <= 2; i++) {
        shape(half, i % 2 ? honey : wood, 0, 17, i * 8, 40 + i * side * 3, 6, 7, i * .04);
      }
      return { half, side };
    });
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
    // A blue shadow around Gary keeps the spinning shell legible against white powder.
    shape(ball, 0x75bfde, 0, .15, .94, 1.06, 1.25, .12, 0, snow);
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
      cracks.visible = s.props.some(p => p.kind === 'tree' && p.hitAt >= 0);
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
        // Rotate the board around Gary's centre of mass so boots stay on the bindings.
        const offset = ride === 'board' ? feetY - gy : 0;
        model.position.set(gx - offset * Math.sin(angle), -feetY + buzz + offset * (1 - Math.cos(angle)), carveEnv * 14);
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
        if (wr.kind === 'sled') for (const { half, side } of halves) {
          const age = t - wr.at / 1000;
          const split = 1 - Math.exp(-age * 7);
          half.position.set(side * (21 + 26 * split), Math.max(0, age * (side > 0 ? 170 : 90) - 230 * age * age), side * 13);
          half.rotation.z = side * split * .65 + Math.min(age, .72) * (side > 0 ? 6 : -3);
        }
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
      const dissAge = wave?.state === 'dissipated' && Number.isFinite(wave.dissipatedAt)
        ? t - wave.dissipatedAt / 1000
        : -1;
      const dissipating = dissAge >= 0 && dissAge < 2.25;
      wall.visible = wave?.state === 'flowing' || dissipating;
      if (wave && wall.visible) {
        const diss = dissipating ? THREE.MathUtils.clamp(dissAge / 2.25, 0, 1) : 0;
        // Decelerating forward surge, slump downward into the crevasse/runout, and billow fade-out!
        const surgeX = dissipating ? 125 * (1 - Math.exp(-dissAge * 2.1)) : 0;
        const fade = dissipating ? 1 - THREE.MathUtils.smoothstep(diss, .18, 1) : 1;
        clouds.forEach((c, i) => {
          const tier = Math.floor(i / 8);
          const col = i % 8;
          const x = wave.frontX + surgeX - 55 - col * (72 + diss * 22);
          const baseSize = 175 + col * 31 + 15 * Math.sin(i + t * 9 * (1 - diss * .7));
          const spreadY = dissipating ? (tier === 2 ? diss * 85 : -diss * diss * (110 + tier * 24)) : 0;
          const size = Math.max(.5, baseSize * (1 + diss * .24) * fade);
          c.position.set(x, -wave.flowY(x) + baseSize * (.18 + tier * .34) + spreadY, c.position.z);
          c.scale.set(size * (1 + diss * .38), size * (1 - diss * .28), size);
          c.rotation.z = -(t * (2 - diss * 1.4)) - i;
        });
        rocks.forEach((rock, i) => {
          const baseX = wave.frontX - 80 - i * 102;
          if (dissipating) {
            const rx = baseX + dissAge * (165 + i * 28);
            const ry = -wave.flowY(baseX) + 55 + dissAge * (90 - i * 12) - 270 * dissAge * dissAge;
            rock.position.set(rx, ry, -28);
            rock.scale.setScalar(Math.max(.1, (1 - diss) * (43 - i * 2)));
            rock.rotation.z = -t * (3 + i) * (1 - diss * .5);
          } else {
            rock.position.set(baseX, -wave.flowY(baseX) + 40 + Math.abs(Math.sin(t * 4 + i)) * 128, -28);
            rock.scale.set(43, 37, 36);
            rock.rotation.z = -t * (3 + i);
          }
        });
      }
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
      rig.root.position.set(toX(gx), toY(feetY - w.radius) + .03, w.radius / 40 * 1.03);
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
      if (w.ride === 'chair') {
        // Lock Gary directly to the chair seat's exact interpolated arc so Matter gravity ticks never cause jitter!
        const chairX = THREE.MathUtils.lerp(w.previousChairX, w.chairX, a);
        const seatX = chairX + Math.sin(swing) * WIPEOUT.liftArm;
        const seatY = -cableY(chairX) - Math.cos(swing) * WIPEOUT.liftArm;
        const seatUp = w.standing ? 6 : -17;
        rig.root.position.set((seatX - Math.sin(swing) * seatUp) / 40, (seatY + Math.cos(swing) * seatUp) / 40, 0);
        rig.root.rotation.z = swing;
        rig.body.rotation.set(0, 1.24, 0);
        rig.body.position.y = seated ? -.18 : .13;
        rig.body.scale.setScalar(1);
      } else {
        rig.root.position.set(toX(gx), toY(gy) + buzz, carveEnv * .35);
        rig.root.rotation.z = -angle;
        rig.body.rotation.y = w.ride === 'board' ? .52 + carveEnv * .25 : 1.24 - carveEnv * .35;
        rig.body.rotation.z = carveEnv * .28;
        rig.body.position.y = (seated ? -.18 : .13) - landSquash * .22;
        rig.body.scale.set(1 + landSquash * .2, 1 - landSquash * .35, 1 + landSquash * .2);
      }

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
        const trick = THREE.MathUtils.clamp((sim.now - w.flipAt) / 520, 0, 1);
        const grab = Math.sin(trick * Math.PI) ** 2;
        const lip = resort.boardFlips.find(f => gx < f.x && gx > f.x - 150);
        const coil = lip && grounded ? 1 - (lip.x - gx) / 150 : 0;
        const crouch = .22 + landSquash * 1.4 + speedFrac * .15 + grab * .53 + coil * .36;
        rig.body.position.y -= .22 * grab + .11 * coil;
        rig.body.rotation.y += w.flipDirection * grab * .56;
        rig.head.rotation.x = -.25 * grab + .14 * coil;
        rig.hipL.rotation.x = rig.hipR.rotation.x = -.44 - crouch;
        rig.kneeL.rotation.x = rig.kneeR.rotation.x = .76 + crouch * 1.1;
        rig.torso.rotation.x = .18 + crouch * .35 - air * .15;
        rig.head.rotation.y = carveEnv * .45;
        const bal = air ? Math.sin(t * 18) * .28 + THREE.MathUtils.clamp(w.omega * 10, -.5, .5) : Math.sin(t * 10) * .12;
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
        // Chairlift: smooth seated leg-swing holding the armrests, then proudly standing & waving at the marmot.
        // Explicitly set every joint channel so GaryAnimation's midair flail cannot leak through and shake him.
        const strain = w.cableStress;
        rig.hipL.rotation.x = rig.hipR.rotation.x = seated ? -1.36 : -.28;
        const kick = Math.sin(t * 3.8) * .34;
        rig.kneeL.rotation.x = seated ? .82 + kick : .42;
        rig.kneeR.rotation.x = seated ? .82 - kick : .42;
        rig.bootL.rotation.x = rig.bootR.rotation.x = 0;
        rig.torso.rotation.x = seated ? -.10 : .08 + Math.sin(t * 3.2) * .04;
        rig.head.rotation.y = 0;
        rig.head.rotation.x = w.standing ? -.28 * strain : .04 * Math.sin(t * 2.1);
        rig.hat.rotation.x = -.05 - .08 * strain;
        const wave = w.standing ? Math.sin(t * 7.5) * .36 : 0;
        rig.shoulderL.rotation.z = -(w.standing ? 2.5 + wave : .48);
        rig.shoulderR.rotation.z = w.standing ? 2.4 - wave : .48;
        rig.shoulderL.rotation.x = rig.shoulderR.rotation.x = seated ? .32 : -.12;
        rig.elbowL.rotation.x = rig.elbowR.rotation.x = seated ? -.58 : -.22;
      }
      if (sim.now < w.tumbleUntil) {
        const progress = (w.tumbleUntil - sim.now) / WIPEOUT.remountMs;
        if (w.ride === 'sled') {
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
    } else if (sim.now < w.tumbleUntil) {
      rig.root.rotation.z = (w.tumbleUntil - sim.now) * .013;
      rig.root.position.y += .36;
      rig.body.rotation.z = 0;
    } else {
      rig.body.rotation.z = 0;
    }
  }
}

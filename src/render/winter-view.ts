import { glacier, Spindrift } from './resort-detail';
import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import type { Gary } from '../sim/gary';
import { cableY, type WinterRiderState, type WinterRun } from '../sim/winter';
import { resort } from '../sim/levels/resort';
import { WIPEOUT } from '../sim/config';
import { makeContactShadow, part } from './materials';
import { makeBear } from './models';
import { toX, toY } from './coords';
import type { GaryRig } from './gary-model';

const cube = new THREE.BoxGeometry();
const snow = new THREE.IcosahedronGeometry(.5, 1);
const cone = new THREE.ConeGeometry(.5, 1, 7);
/** Faceted hexagonal glacial quartz prism with a chiseled beveled point (richer than a 3-sided pyramid). */
const shard = (() => {
  const g = new THREE.CylinderGeometry(0.28, 0.46, 1, 6, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0.46) pos.setXYZ(i, 0.03, 0.56, -0.02);
    else if (y > -0.1) pos.setXYZ(i, pos.getX(i) * 1.08, 0.18, pos.getZ(i) * 1.08);
  }
  const flat = g.index ? g.toNonIndexed() : g;
  flat.computeVertexNormals();
  return flat;
})();
const shelfBlock = new THREE.DodecahedronGeometry(0.5, 0);
const rockChip = new THREE.DodecahedronGeometry(.5, 0);
const sparkMat = new THREE.MeshToonMaterial({ color: 0xfff08a, emissive: 0xffe46b, emissiveIntensity: 0.9 });
const abyssMat = new THREE.MeshBasicMaterial({ color: 0x0a1529 });
const fangDarkMat = new THREE.MeshToonMaterial({ color: 0x104a73, emissive: 0x062038 });
const fangMidMat = new THREE.MeshToonMaterial({ color: 0x2299d4, emissive: 0x0d4c78 });
const fangGlowMat = new THREE.MeshToonMaterial({ color: 0x8ef0ff, emissive: 0x2aa8d6, emissiveIntensity: 0.55 });
const fangAuroraMat = new THREE.MeshToonMaterial({ color: 0x62f5cf, emissive: 0x1ca685, emissiveIntensity: 0.65 });
const tipWhiteMat = new THREE.MeshToonMaterial({ color: 0xf6ffff, emissive: 0x9ceeff, emissiveIntensity: 0.45 });
const mistMat = new THREE.MeshBasicMaterial({ color: 0xc2eeff, transparent: true, opacity: 0.22, depthWrite: false });
const glassFrontMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vec3 topCol = vec3(0.24, 0.78, 0.96);
      vec3 midCol = vec3(0.08, 0.44, 0.68);
      vec3 botCol = vec3(0.04, 0.19, 0.36);
      float topMix = smoothstep(0.45, 0.96, vUv.y);
      float botMix = smoothstep(0.0, 0.55, vUv.y);
      vec3 col = mix(botCol, midCol, botMix);
      col = mix(col, topCol, topMix);
      float meniscus = smoothstep(0.962, 0.992, vUv.y);
      col = mix(col, vec3(0.88, 0.98, 1.0), meniscus * 0.85);
      float alpha = mix(0.68, 0.30, topMix);
      alpha = mix(alpha, 0.82, meniscus);
      gl_FragColor = vec4(col, alpha);
      #include <colorspace_fragment>
    }`,
});
const glassBackMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vec3 topCol = vec3(0.16, 0.62, 0.84);
      vec3 botCol = vec3(0.05, 0.21, 0.38);
      float h = smoothstep(0.0, 1.0, vUv.y);
      vec3 col = mix(botCol, topCol, h);
      float alpha = mix(0.84, 0.48, h);
      gl_FragColor = vec4(col, alpha);
      #include <colorspace_fragment>
    }`,
});
const rippleMat = new THREE.MeshBasicMaterial({ color: 0xeafaff, transparent: true, opacity: .52, depthWrite: false });
const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xdff8ff, transparent: true, opacity: .58, depthWrite: false });
const crackGlowMat = new THREE.MeshBasicMaterial({ color: 0xdcfaff });
const splashMat = new THREE.MeshBasicMaterial({ color: 0xf4fdff, transparent: true, opacity: .78, depthWrite: false });
const waveBellyMat = new THREE.MeshToonMaterial({ color: 0x4b7096, emissive: 0x162a42, emissiveIntensity: .3 });
const waveCrestMat = new THREE.MeshToonMaterial({ color: 0xf4fcff, emissive: 0x5aa4c8, emissiveIntensity: .22 });
const wavePlumeMat = new THREE.MeshToonMaterial({ color: 0xdcf4ff, transparent: true, opacity: .62, depthWrite: false });
const waterPlaneGeo = new THREE.PlaneGeometry(1, 1);
const white = 0xf6ffff, frost = 0xbfeaff, ink = 0x243651, cherry = 0xe63344, honey = 0xffb634, wood = 0xa64e2c;
const chair = resort.rides[1];
const { lake } = resort;

// The trick makes one revolution. Player trim determines the remaining angle at touchdown.
function rideAngle(
  w: Pick<WinterRiderState, 'ride' | 'previousAngle' | 'angle' | 'flipAt' | 'flipDirection'>,
  now: number,
  alpha: number,
) {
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

const P2_SKY = 0x3b9eff;

function vehicle(parent: THREE.Object3D, kind: 'sled' | 'board' | 'chair', accent = cherry) {
  const node = group(parent);
  if (kind === 'sled') {
    for (const z of [-14, 14]) {
      shape(node, ink, 0, 3, z, 88, 5, 5);
      beam(node, accent, 40, 4.5, 53, 21, z, 4.2);
      for (const x of [-29, 27]) shape(node, accent, x, 10.5, z, 6, 10, 6.2);
    }
    for (let i = -2; i <= 2; i++) shape(node, i % 2 ? honey : wood, 0, 17, i * 8, 82, 5.5, 7);
    shape(node, accent, 48, 17, 0, 5.5, 5.5, 35, -.6);
    shape(node, honey, 53, 22.5, 0, 4.8, 4.8, 36.5);
    shape(node, accent, 0, 13, 16, 81, 9, 3);
    for (const x of [-31, -14, 14, 31]) shape(node, honey, x, 13, 18, 4, 4, 3, 0, snow);
    for (const side of [-1, 1]) beam(node, ink, 49, 23, 13, 30, side * 12, 2);
  } else if (kind === 'board') {
    shape(node, ink, 0, 2.5, 0, 88, 5, 28);
    shape(node, accent === cherry ? 0x16cbb7 : accent, 0, 6.5, 0, 85, 3.4, 26.6);
    for (const side of [-1, 1]) {
      shape(node, honey, side * 46, 8, 0, 19, 6.5, 27.2, side * .48);
      shape(node, ink, side * 14, 12, 0, 13, 9, 21, side * .12);
      shape(node, honey, side * 14, 14, 10, 14, 3, 3, side * .12);
      shape(node, accent, side * 32, 8.8, 0, 6, 3.6, 28.8);
    }
  } else {
    // Calibrated chairlift seat: wider pan, cushion pad at y=8, backrest pushed to x=-26, bar clearance at y=24/z=32.
    shape(node, ink, 0, 0, 0, 62, 10, 65);
    shape(node, accent, 0, 6, 0, 58, 7, 62);
    shape(node, honey, 2, 9.2, 0, 52, 2.5, 58);
    shape(node, accent, -26, 26, 0, 8, 40, 62, .06);
    beam(node, ink, -28, 0, -28, WIPEOUT.liftArm - 16, -22, 5);
    beam(node, ink, -28, WIPEOUT.liftArm - 16, 0, WIPEOUT.liftArm, -22, 6);
    shape(node, honey, 0, WIPEOUT.liftArm, -22, 22, 13, 14);
    shape(node, ink, 2, 24, 32, 56, 4.0, 4.0);
  }
  return node;
}

function makeSnowballShell(parent: THREE.Object3D, accent = cherry) {
  const ball = group(parent);
  shape(ball, frost, 0, 0, 0, 2, 2, 2, 0, snow);
  for (let i = 0; i < 10; i++) {
    const a = i * .628;
    shape(ball, i % 2 ? white : frost, Math.sin(a) * .82, Math.cos(a) * .82, .15, .52, .49, .56, a, snow);
  }
  shape(ball, ink, .23, 1.03, .15, .36, .24, .33, .24, snow);
  shape(ball, accent, -.95, -.36, .1, .28, .39, .3, .6, snow);
  shape(ball, 0x75bfde, 0, .15, .94, 1.06, 1.25, .12, 0, snow);
  return ball;
}

function passenger(parent: THREE.Object3D) {
  const bear = makeBear('polar');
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
  private moves: ((w: WinterRun, t: number, x: number, alpha: number) => void)[] = [];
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
    for (const [a, b, floor] of resort.gaps) {
      const span = b - a;
      const pit = group(root, a, -floor, 0);
      const isRiver = a === resort.river.x;
      const isAurora = a >= 16400;
      const leftLipY = floor - sim.heightAt(a - 18);
      const rightLipY = floor - sim.heightAt(b + 18);

      if (isRiver) {
        // Fast glacial mountain river interior: cobble floor, terraced canyon back-wall ledges,
        // hanging icicles, sunken footbridge/resort wreckage, light shafts, darting fish,
        // racing current streaks, and ceiling foam crests hugging beneath the ice crust.
        const riverH = 580; // river.y = 3880 vs gap floor = 4460
        const bed = new THREE.Mesh(cube, abyssMat);
        bed.position.set(span / 2, -16, -8);
        bed.scale.set(span + 12, 36, 150);
        pit.add(bed);
        const rockCount = Math.max(6, Math.floor(span / 62));
        for (let i = 0; i < rockCount; i++) {
          const rx = (i + .5) * (span / rockCount) + Math.sin(i * 4.1) * 14;
          const rw = 44 + (i % 3) * 18;
          const rh = 28 + ((i * 7) % 3) * 14;
          shape(pit, i % 2 ? ink : 0x355373, rx, rh * .38, (i % 3 - 1) * 26, rw, rh, rw * .85, i * .7, rockChip);
        }
        // Terraced back-wall rocky canyon shelves with hanging under-ice stalactites.
        for (let i = 0; i < 3; i++) {
          const sx = 90 + i * (span - 180) / 2;
          const sy = 185 + (i % 2) * 155;
          shape(pit, 0x1c3d5c, sx, sy, -48, 128 + (i % 2) * 34, 24, 26, i % 2 ? -.09 : .08, rockChip);
          for (let k = 0; k < 2; k++) {
            const st = new THREE.Mesh(shard, fangMidMat);
            st.position.set(sx + (k - .5) * 44, sy - 26, -44);
            st.scale.set(13, 38 + k * 14, 11);
            st.rotation.z = Math.PI;
            pit.add(st);
          }
        }
        // Slapstick sunken river wreckage behind z = -30 (callback to collapsing bridge uphill!).
        const plank = group(pit, span * .36, 26, -34);
        shape(plank, wood, 0, 12, 0, 92, 10, 22, .22);
        shape(plank, 0x7a4b2a, -18, 22, 2, 14, 26, 12, -.48);
        shape(plank, honey, 32, 18, 10, 22, 6, 6, .5);
        // Jammed pine log wedged between boulders on the right side.
        const log = group(pit, span * .72, 42, -32);
        shape(log, 0x5c3a22, 0, 0, 0, 118, 20, 20, -.32);
        shape(log, 0x1f6d6c, -36, 12, 6, 28, 18, 14, .4, cone);
        // Lost yellow ski pole + red barrel resting on the cobble bed.
        const lostPole = group(pit, span * .52, 24, -30);
        beam(lostPole, honey, -26, -8, 26, 24, 0, 4.5);
        shape(lostPole, ink, 16, 15, 0, 15, 15, 5, .45, snow);
        const barrel = group(pit, span * .18, 30, -34);
        shape(barrel, cherry, 0, 0, 0, 34, 42, 32, .62);
        shape(barrel, ink, 0, 8, 0, 36, 5, 34, .62);
        shape(barrel, ink, 0, -8, 0, 36, 5, 34, .62);
        // Diagonal sunlit caustic shafts slicing down through the center ice fracture.
        for (const [lx, rot, w] of [[span * .44, -.24, 88], [span * .62, -.19, 62]] as const) {
          const shaft = new THREE.Mesh(waterPlaneGeo, mistMat);
          shaft.position.set(lx, riverH * .54, -22);
          shaft.scale.set(w, riverH * .94, 1);
          shaft.rotation.z = rot;
          pit.add(shaft);
        }
        // Horizontal current ribbons streaking downstream (proves it's a rushing river!).
        const currents = Array.from({ length: 7 }, (_, i) => {
          const m = new THREE.Mesh(waterPlaneGeo, rippleMat);
          m.scale.set(58 + (i % 3) * 34, 4 + (i % 2) * 2.5, 1);
          pit.add(m);
          return { m, y: 120 + (i * 68) % 390, z: (i % 2 ? -14 : 14) - 8, spd: .42 + (i % 3) * .16, off: i / 7 };
        });
        // Small school of darting fish silhouettes holding against the river current.
        const fishSchool = Array.from({ length: 6 }, (_, i) => {
          const fg = group(pit, span * .5, 220 + (i % 3) * 65, -26 - (i % 2) * 10);
          shape(fg, 0x0f2f4a, 0, 0, 0, 22, 10, 6, 0, snow);
          shape(fg, 0x0f2f4a, -13, 0, 0, 12, 12, 3, Math.PI / 2, shard);
          return { fg, baseX: 70 + (i * 64) % (span - 140), baseY: 165 + (i % 3) * 72 + (i > 2 ? 140 : 0), phase: i * 1.4 };
        });
        // Rising/sweeping bubbles carried downstream + compact foam crests hugging under the ice ceiling.
        const bubbles = Array.from({ length: 8 }, (_, i) => {
          const m = new THREE.Mesh(snow, bubbleMat);
          m.scale.setScalar(5 + (i % 3) * 3.5);
          pit.add(m);
          return { m, off: i / 8, lane: (i % 3 - 1) * 16 };
        });
        const foam = Array.from({ length: 6 }, (_, i) => {
          const m = new THREE.Mesh(snow, splashMat);
          m.scale.set(36 + (i % 3) * 14, 10, 22);
          pit.add(m);
          return m;
        });
        moves.push((_s, t, x) => {
          pit.visible = x > a - 1300 && x < b + 1300;
          if (!pit.visible) return;
          currents.forEach((c) => {
            const p = (t * c.spd + c.off) % 1;
            c.m.position.set(14 + p * (span - 28), c.y + Math.sin(t * 4 + c.off * 9) * 8, c.z);
          });
          fishSchool.forEach((f) => {
            const swim = Math.sin(t * 2.1 + f.phase) * 34;
            f.fg.position.set(f.baseX + swim, f.baseY + Math.cos(t * 3.2 + f.phase) * 10, f.fg.position.z);
            f.fg.rotation.y = Math.cos(t * 2.1 + f.phase) > 0 ? 0 : Math.PI;
          });
          bubbles.forEach((bu) => {
            const p = (t * .55 + bu.off) % 1;
            bu.m.position.set(22 + p * (span - 44), 60 + p * (riverH - 85) + Math.sin(t * 6 + bu.off * 11) * 10, bu.lane);
          });
          foam.forEach((m, i) => {
            const p = ((t * .65 + i / foam.length) % 1);
            m.position.set(24 + p * (span - 48), riverH - 22 + Math.sin(t * 7 + i * 2) * 4, (i % 2 ? 16 : -16));
          });
        });
        continue;
      }

      // Deep dark abyss slab so the crevasse bottom reads as genuinely ominous and bottomless.
      const abyss = new THREE.Mesh(cube, abyssMat);
      abyss.position.set(span / 2, -18, -6);
      abyss.scale.set(span + 24, 48, 175);
      pit.add(abyss);

      const addFang = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        tilt: number,
        mat: THREE.Material,
        tip = false,
        cluster = false,
      ) => {
        const m = new THREE.Mesh(shard, mat);
        m.position.set(x, y + Math.cos(tilt) * h * .5, z);
        m.scale.set(w, h, w * .92);
        m.rotation.set(0, x * .13 + z * .07, tilt);
        pit.add(m);
        if (tip) {
          const cap = new THREE.Mesh(shard, tipWhiteMat);
          cap.position.set(x - Math.sin(tilt) * h * .72, y + Math.cos(tilt) * h * .72, z);
          cap.scale.set(w * .42, h * .34, w * .42);
          cap.rotation.set(0, x * .13 + z * .07, tilt);
          pit.add(cap);
        }
        if (cluster) {
          // Asymmetric sidekick crystal bud emerging from the base of the main spire
          const side = (Math.floor(x) % 2 === 0 ? 1 : -1);
          const subH = h * 0.56;
          const subTilt = tilt + side * 0.28;
          const sub = new THREE.Mesh(shard, mat);
          sub.position.set(x + side * w * 0.36, y + Math.cos(subTilt) * subH * 0.46, z + side * 8);
          sub.scale.set(w * 0.62, subH, w * 0.58);
          sub.rotation.set(0.08 * side, x * 0.2, subTilt);
          pit.add(sub);
        }
      };

      // Stepped glacial ice ledges & frost shelves breaking up the vertical crevasse walls.
      for (const [side, lipY] of [
        [-1, leftLipY],
        [1, rightLipY],
      ] as const) {
        const wx = side < 0 ? 18 : span - 18;
        for (let k = 0; k < 2; k++) {
          const ly = Math.min(lipY - 70, 72 + k * 102);
          if (ly < 50) continue;
          const ledge = new THREE.Mesh(shelfBlock, k === 0 ? fangDarkMat : fangMidMat);
          ledge.position.set(wx, ly, (k === 0 ? -18 : 14) * side);
          ledge.scale.set(46 + k * 10, 26, 54);
          ledge.rotation.set(0.1, side * 0.5, side * -0.18);
          pit.add(ledge);
        }
      }

      // Leave low saddles in front of the wrecks. A dark distant face anchors each
      // fan so the luminous points stay distinct even at the bottom of Last Chair.
      const fans = Math.max(3, Math.round(span / 170));
      for (let i = 0; i < fans; i++) {
        const x = (i + .5) * span / fans;
        const h = 106 + Math.sin(a + i * 4.7) * 62;
        const tilt = Math.sin(i * 2.4) * .3;
        addFang(x, -8, -68, 92, h + 40, tilt, fangDarkMat, false, true);
        addFang(x - 24, -6, -31, 48, h, tilt + .26, fangMidMat, false, true);
        addFang(x + 21, -4, -19, 32, h * .78, tilt - .23, isAurora ? fangAuroraMat : fangGlowMat, true);
        addFang(x - 12, -4, 43, 39, 32 + (i % 3) * 9, .28, fangMidMat, false, true);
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
          wreckedChair.position.set(span * frac, 37, 8);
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
    shape(finish, cherry, 0, 190.5, 2, 227, 52, 6);
    shape(finish, white, 0, 218, 2, 230, 6, 9);
    shape(finish, ink, 0, 190.5, 4, 210, 40, 4.5);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
      shape(finish, (i + j) % 2 ? ink : white, (i - 5.5) * 17, 182 + j * 17, 6.5, 17, 17, 4);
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
    let hutIdx = 0;
    for (const p of w.props) {
      const hut = p.kind === 'hut', tree = p.kind === 'tree' || p.kind === 'scenery', gate = p.kind === 'gate';
      const node = group(root, p.x, -sim.heightAt(p.x), p.kind === 'scenery' ? -145 : hut ? -86 : -12);
      if (p.kind === 'bear') {
        const bear = makeBear('polar');
        bear.root.scale.setScalar(37);
        bear.root.position.y = 24;
        node.add(bear.root);
        // Subtle frosty breath puffs drifting off the patrolling polar bear's snout.
        const breath = Array.from({ length: 2 }, () => shape(node, white, 0, 0, 14, 1, 1, 1, 0, snow));
        moves.push((_s, t, x, alpha) => {
          const age = t - p.broken / 1000;
          const px = THREE.MathUtils.lerp(p.previousX, p.x, alpha);
          node.visible = Math.abs(px - x) < 1300 && (p.broken < 0 || age < .46 && !p.packed);
          if (!node.visible) return;
          node.position.set(px, -sim.heightAt(px), -12);
          if (p.broken >= 0) {
            node.rotation.z = -age * 3.4;
            node.scale.y = Math.max(.02, 1 - age * 2.1);
            breath.forEach(b => { b.visible = false; });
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
          breath.forEach((b, i) => {
            const u = (t * .8 + i * .5 + p.x * .01) % 1;
            b.visible = u < .72;
            if (!b.visible) return;
            const k = u / .72;
            b.position.set(face * (44 + k * 28), 38 + k * 14, 14);
            b.scale.setScalar((4 + 9 * Math.sin(k * Math.PI)) * (1 - k * .45));
          });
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
        // Sequential silhouette cycling guarantees neighboring Snowball Valley cabins never repeat.
        const variant = hutIdx++ % 4;
        const slope = sim.slopeAt(p.x);
        const slopeAng = -Math.atan(slope);
        const wallColor = [0x8b4d32, 0x6b5240, 0x7b6a58, 0x5d4a44][variant];
        const awningColor = [cherry, 0x1e7d74, 0xd46b2c, 0x2f6da3][variant];
        const roofTrimColor = [ink, 0x2a3f57, 0x3b3544, 0x2c3442][variant];
        const footW = [104, 148, 86, 114][variant];
        // Deep stone foundation + corner quoins extending well below any downhill corner (never hovers).
        const baseMesh = shape(node, 0x3b4d63, 0, -40, -2, footW + 10, 86, 104);
        baseMesh.castShadow = true;
        for (const sx of [-1, 1]) {
          shape(node, 0x2b3a4d, sx * (footW * 0.5 + 3), -24, 49, 10, 56, 7);
        }
        // Upper level water-table band tucked directly into the siding + slope-aligned cap slab.
        shape(node, 0x52657d, 0, 1, 50, footW + 11, 8, 6);
        shape(node, 0x6c8099, 0, -3 - Math.abs(slope) * 4, 51, footW + 14, 10, 8, slopeAng);
        // Sculpted snow-drift skirt hugging the front & both sides, pitched along the hillside.
        const skirt = group(node, 0, -2, 0);
        skirt.rotation.z = slopeAng;
        for (const [mx, my, mz, mw, mh, md] of [
          [0, -2, 54, footW * 0.68, 18, 28],
          [-footW * 0.42, 0, 44, 44, 22, 42],
          [footW * 0.42, 0, 44, 44, 22, 42],
          [0, -6, 66, footW * 0.42, 10, 26],
        ] as const) {
          shape(skirt, white, mx, my, mz, mw, mh, md, 0, snow);
        }
        // Small wooden doorstep & shoveled front entry pad tying the doorway visually to the trail.
        shape(skirt, 0x6b452c, variant === 1 ? -26 : variant === 3 ? -22 : 0, 2, 54, 30, 6, 14);
        shape(skirt, 0xdcf0fa, variant === 1 ? -26 : variant === 3 ? -22 : 0, -1, 68, 26, 4, 24);
        // Sloped ground contact shadow under the hut base so it feels firmly planted.
        const shadow = makeContactShadow(1, 0.48);
        shadow.position.set(0, -1, 54);
        shadow.rotation.set(-Math.PI / 2, 0, slopeAng, 'ZYX');
        shadow.scale.set(footW * 1.18, 42, 1);
        node.add(shadow);
        let chimX = 33, chimTop = 148;
        if (variant === 0) {
          // Variant 0: Tall narrow A-frame alpine chalet with triangular loft window & front balcony rail.
          shape(node, wallColor, 0, 42, 0, 96, 86, 94);
          shape(node, wallColor, 0, 92, 0, 56, 48, 92);
          for (const sign of [-1, 1]) {
            shape(node, roofTrimColor, sign * 30, 82, 0, 14, 152, 116, sign * .4);
            shape(node, white, sign * 34, 86, 0, 12, 150, 118, sign * .4);
          }
          shape(node, honey, 0, 92, 48, 32, 34, 4);
          shape(node, roofTrimColor, 0, 92, 51, 3, 34, 3);
          shape(node, roofTrimColor, 0, 28, 48, 24, 58, 6);
          shape(node, roofTrimColor, 0, 62, 56, 62, 6, 14);
          for (const bx of [-24, -8, 8, 24]) shape(node, roofTrimColor, bx, 69, 61, 3, 14, 3);
          shape(node, roofTrimColor, 0, 76, 61, 62, 3, 4);
          chimX = 24; chimTop = 160;
          shape(node, 0x4b5c72, chimX, 130, -22, 18, 48, 20);
          shape(node, white, chimX, 154, -22, 24, 7, 25);
        } else if (variant === 1) {
          // Variant 1: Wide log lodge with offset covered porch awning, stacked firewood, & twin glowing windows.
          shape(node, wallColor, 0, 38, 0, 144, 80, 98);
          for (const sign of [-1, 1]) {
            shape(node, roofTrimColor, sign * 42, 92, 0, 96, 16, 118, -sign * .34);
            shape(node, white, sign * 42, 102, 0, 96, 13, 120, -sign * .34);
          }
          shape(node, roofTrimColor, -26, 26, 50, 26, 54, 5);
          shape(node, awningColor, -26, 58, 56, 46, 8, 18);
          shape(node, white, -26, 63, 56, 48, 5, 19);
          for (const wx of [18, 50]) {
            shape(node, honey, wx, 42, 50, 22, 26, 4);
            shape(node, roofTrimColor, wx, 42, 53, 3, 26, 3);
            shape(node, roofTrimColor, wx, 42, 53, 22, 3, 3);
          }
          // Stacked firewood rack tucked on left end.
          for (let li = 0; li < 3; li++) shape(node, li % 2 ? 0x8f5d34 : 0x5c3a22, -60, 10 + li * 10, 50, 22, 8, 10);
          chimX = -48; chimTop = 136;
          shape(node, 0x4b5c72, chimX, 112, -22, 20, 42, 20);
          shape(node, white, chimX, 133, -22, 25, 7, 25);
        } else if (variant === 2) {
          // Variant 2: Compact ski-patrol ticket kiosk with steep hip roof & big glowing service counter window.
          shape(node, wallColor, 0, 34, 0, 82, 72, 82);
          shape(node, roofTrimColor, 0, 90, 0, 108, 46, 104, 0, cone);
          shape(node, white, 0, 98, 0, 94, 34, 92, 0, cone);
          shape(node, honey, 0, 42, 42, 54, 28, 4);
          shape(node, roofTrimColor, 0, 42, 45, 3, 28, 3);
          shape(node, awningColor, 0, 62, 49, 64, 9, 16);
          shape(node, white, 0, 67, 49, 66, 5, 17);
          // Ski-patrol red cross badge above the counter awning.
          shape(node, white, 0, 21, 43, 18, 18, 3);
          shape(node, cherry, 0, 21, 45, 12, 4, 2);
          shape(node, cherry, 0, 21, 45, 4, 12, 2);
          chimX = 20; chimTop = 128;
          shape(node, 0x4b5c72, chimX, 108, -16, 14, 34, 16);
        } else {
          // Variant 3: Clockhouse gable chalet with side bay bump-out, stone chimney, & eaves icicles.
          shape(node, wallColor, -6, 46, 0, 106, 94, 98);
          shape(node, 0x705846, 48, 34, 2, 28, 68, 72);
          for (const sign of [-1, 1]) {
            shape(node, roofTrimColor, -6 + sign * 30, 104, 0, 78, 15, 116, -sign * .48);
            shape(node, white, -6 + sign * 30, 113, 0, 78, 12, 118, -sign * .48);
          }
          shape(node, roofTrimColor, 50, 72, 2, 36, 10, 78, -.28);
          shape(node, white, 50, 78, 2, 38, 8, 80, -.28);
          shape(node, honey, 48, 42, 39, 16, 22, 4);
          shape(node, roofTrimColor, -22, 28, 50, 24, 56, 5);
          shape(node, honey, 14, 50, 50, 24, 24, 4);
          // Round illuminated clockface near the peak.
          shape(node, white, -6, 86, 50, 22, 22, 4, 0, snow);
          beam(node, ink, -6, 86, -6, 94, 53, 2.5);
          beam(node, ink, -6, 86, 0, 84, 53, 2.5);
          for (let ic = -2; ic <= 2; ic++) {
            const c = new THREE.Mesh(shard, tipWhiteMat);
            c.position.set(-6 + ic * 22, 86, 58);
            c.scale.set(6, 16 + (ic & 1) * 8, 6);
            c.rotation.z = Math.PI;
            node.add(c);
          }
          chimX = -40; chimTop = 152;
          shape(node, 0x4b5c72, chimX, 126, -22, 20, 46, 22);
          shape(node, white, chimX, 149, -22, 26, 7, 26);
        }
        for (let i = 0; i < 4; i++) {
          const puff = shape(node, white, 0, 0, -22, 1, 1, 1, 0, snow);
          moves.push((_s, t) => {
            if (!node.visible) return;
            const life = (t * .5 + i / 4 + p.x) % 1;
            puff.position.set(chimX - 48 * life * life + Math.sin(t * 3 + i) * 3, chimTop + life * 72, -22);
            puff.scale.setScalar(5 + 17 * Math.sin(life * Math.PI));
          });
        }
      } else if (tree) {
        // Stylized Nordic spruce: tapered trunk + 4 staggered overlapping evergreen tiers with flush draped snow caps.
        const seed = Math.abs(Math.sin(p.x * 0.137));
        const hScale = 0.88 + seed * 0.34;
        const wScale = 0.9 + (Math.abs(Math.cos(p.x * 0.21)) * 0.22);
        const greens = [0x114f54, 0x175f63, 0x1e6f72, 0x28807f];
        // Low snow collar grounding the trunk.
        shape(node, white, 0, 6, 0, 52 * wScale, 14, 46 * wScale, 0, snow);
        shape(node, wood, 0, 36 * hScale, 0, 17, 78 * hScale, 17);
        if (p.kind === 'tree') {
          // Crisp red/white practice-pine band wrapped cleanly around the lower trunk.
          shape(node, cherry, 0, 26, 0, 23, 20, 23);
          shape(node, white, 0, 26, 0, 24.5, 6, 24.5);
        }
        const tiers: readonly [number, number, number][] = [
          [72, 108, 72],
          [104, 88, 66],
          [134, 68, 58],
          [162, 46, 52],
        ];
        tiers.forEach(([ty, tw, th], i) => {
          const jitterX = Math.sin(p.x + i * 2.1) * 4;
          const tilt = Math.cos(p.x * 0.7 + i * 1.4) * 0.045;
          const w = tw * wScale;
          const h = th * hScale;
          const y = ty * hScale;
          shape(node, greens[i], jitterX, y, 0, w, h, w * 0.92, tilt, cone);
          // Flush top snow cap resting on the upper slope (never sideways floating macarons).
          shape(node, white, jitterX, y + h * 0.28, 1.5, w * 0.68, h * 0.44, w * 0.64, tilt, cone);
        });
        node.rotation.z = (seed - 0.5) * 0.07;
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
    // Frozen River: full-depth gradient water column down to the riverbed (y = -580),
    // snow-overhung rocky banks on both lips, and varied fractured crust tiles.
    const river = resort.river;
    const current = group(root, river.x, -river.y, 0);
    const span = river.end - river.x;
    const riverDepth = 582;
    const rBack = new THREE.Mesh(waterPlaneGeo, glassBackMat);
    rBack.position.set(span / 2, -riverDepth / 2 - 4, -56);
    rBack.scale.set(span + 8, riverDepth, 1);
    const rFront = new THREE.Mesh(waterPlaneGeo, glassFrontMat);
    rFront.position.set(span / 2, -riverDepth / 2 - 4, 48);
    rFront.scale.set(span + 4, riverDepth, 1);
    current.add(rBack, rFront);
    for (const [bx, dir] of [[-12, 1], [span + 12, -1]] as const) {
      shape(current, 0x2a5678, bx, -riverDepth / 2, -10, 34, riverDepth, 128);
      shape(current, frost, bx + dir * 10, -8, 0, 42, 18, 126);
      shape(current, white, bx + dir * 6, 4, 4, 38, 11, 130, -dir * .08, snow);
      for (let k = 0; k < 3; k++) {
        const ih = 26 + k * 14;
        const ic = new THREE.Mesh(shard, k % 2 ? fangGlowMat : tipWhiteMat);
        ic.position.set(bx + dir * (16 + k * 6), -18 - ih * .5, (k - 1) * 26);
        ic.scale.set(11, ih, 11);
        ic.rotation.z = Math.PI + dir * .08;
        current.add(ic);
      }
    }
    // Continuous translucent ice crust spanning the Frozen River with branching spiderweb cracks
    // and hinged jagged slabs that tilt/drop with ice shards when Gary breaks through!
    const crust = group(current);
    const slabCount = 4;
    const slabW = span / slabCount;
    const riverSlabs = Array.from({ length: slabCount }, (_, si) => {
      const cx = (si + .5) * slabW;
      const sg = group(crust, cx, -6, 0);
      const slabMatCol = si % 2 ? 0xc2ecff : 0xd5f4ff;
      shape(sg, slabMatCol, 0, 0, 0, slabW + 2, 13, 122);
      // Thin frosted snow top lip + translucent deep-blue underside edge.
      shape(sg, 0xf2fbff, 0, 6.2, 42, slabW - 10, 2.2, 26);
      shape(sg, 0x3f95bf, 0, -7, 56, slabW, 4, 10);
      // Branching hairline spiderweb fractures across top surface & front cutaway face.
      const cracks: { x: number; y: number; z: number; len: number; w: number; rz: number; ry: number; front: boolean }[] = [
        { x: (si % 2 ? -8 : 10), y: 7.2, z: 0, len: 48, w: 1.9, rz: 0, ry: Math.PI / 2 + (si % 2 ? .28 : -.24), front: false },
        { x: (si % 2 ? 8 : -10), y: 7.2, z: 28, len: 36, w: 1.4, rz: 0, ry: .54 * (si % 2 ? -1 : 1), front: false },
        { x: -16, y: 7.2, z: -22, len: 42, w: 1.3, rz: 0, ry: -.46, front: false },
        { x: 18, y: 7.2, z: -16, len: 34, w: 1.2, rz: 0, ry: .72, front: false },
        { x: -12 + si * 5, y: 1, z: 61.5, len: 13, w: 1.7, rz: -1.18, ry: 0, front: true },
        { x: -6 + si * 5, y: -4, z: 61.5, len: 11, w: 1.3, rz: -2.06, ry: 0, front: true },
      ];
      const glowBars = cracks.map((c) => {
        const cg = group(sg, c.x, c.y, c.z);
        cg.rotation.set(0, c.ry, c.rz);
        if (c.front) {
          shape(cg, 0x164a72, 0, 0, 0, c.len, c.w, .9);
        } else {
          shape(cg, 0x164a72, 0, 0, 0, c.len, .55, c.w);
        }
        const gl = new THREE.Mesh(cube, crackGlowMat);
        gl.scale.set(c.len * .92, c.front ? c.w * .46 : .35, c.front ? .65 : c.w * .55);
        gl.position.set(c.front ? 1.1 : 0, c.front ? 0 : .18, c.front ? .2 : c.w * .7);
        cg.add(gl);
        return gl;
      });
      // Hanging underside icicle teeth so the slab reads thick & glacial when plunging.
      for (const ix of [-slabW * .26, slabW * .22]) {
        const ic = new THREE.Mesh(shard, fangGlowMat);
        ic.position.set(ix, -16, 18);
        ic.scale.set(14, 22, 12);
        ic.rotation.z = Math.PI + (si % 2 ? .08 : -.08);
        sg.add(ic);
      }
      return { sg, cx, side: si < slabCount / 2 ? -1 : 1, glowBars };
    });
    const riverShards = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(shard, i % 2 ? fangGlowMat : tipWhiteMat);
      m.visible = false;
      current.add(m);
      return { m, ox: span * (.12 + (i / 10) * .76), vx: (i - 4.5) * 42, vy: 110 + (i % 4) * 38 };
    });
    moves.push((s, t, gx) => {
      if (!s.brokenRiver) {
        crust.visible = true;
        const near = gx > river.x - 140 && gx < river.end + 60;
        const shudder = near ? Math.sin(t * 48) * 1.1 : 0;
        riverSlabs.forEach((r, si) => {
          r.sg.position.set(r.cx, -6 + shudder * (si === 1 || si === 2 ? 1 : .4), 0);
          r.sg.rotation.set(0, 0, 0);
          r.sg.scale.set(1, 1, 1);
          r.glowBars.forEach(gl => { gl.visible = near; });
        });
        riverShards.forEach(sh => { sh.m.visible = false; });
        return;
      }
      const age = Math.max(0, t - s.riverBrokenAt / 1000);
      const active = Number.isFinite(s.riverBrokenAt) && age < 1.05;
      crust.visible = active;
      if (!active) return;
      riverSlabs.forEach((r, si) => {
        const delay = (si === 1 || si === 2 ? 0 : .08);
        const u = Math.max(0, age - delay);
        r.sg.position.set(r.cx + r.side * u * 28, -6 - 380 * u * u, 0);
        r.sg.rotation.z = r.side * u * (si === 1 || si === 2 ? 1.35 : .85);
        r.sg.rotation.x = (si % 2 ? .4 : -.3) * u;
        r.sg.scale.setScalar(Math.max(.05, 1 - u * .85));
      });
      riverShards.forEach((sh) => {
        sh.m.visible = age < .85;
        if (!sh.m.visible) return;
        sh.m.position.set(sh.ox + sh.vx * age, 4 + sh.vy * age - 460 * age * age, 34);
        sh.m.rotation.set(age * 5, age * 3, age * 6);
        sh.m.scale.set(12 * (1 - age * .9), 22 * (1 - age * .9), 8 * (1 - age * .9));
      });
    });

    // Detailed glacial Lake Hypothermia: seamless full-depth gradient water reaching the snowy floor
    // (no floating mid-air shelf, no black bed slab), grounded cobbles & kelp, vibrant hero fish,
    // bobbing warning buoy, and varied ice floe fractures.
    const lakeW = lake.width * lake.count;
    const lakeDepth = 280; // floor is y = 4680 vs lake.y = 4400
    const lakeGroup = group(root, lake.x, -lake.y, 0);
    for (let i = 0; i < 9; i++) {
      const rx = 38 + i * (lakeW - 76) / 8 + Math.sin(i * 3.1) * 18;
      const rw = 46 + (i % 3) * 20;
      const rh = 24 + ((i * 5) % 3) * 14;
      shape(lakeGroup, i % 2 ? 0x1e4066 : 0x2c5680, rx, -lakeDepth + rh * .38, -32 - (i % 3) * 14, rw, rh, rw * .8, i * .6, rockChip);
    }
    // Rich underwater kelp/pondweed clusters (multi-blade swaying fronds behind Gary).
    const kelps: { mesh: THREE.Object3D; phase: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const kx = 64 + i * (lakeW - 128) / 6;
      const cluster = group(lakeGroup, kx, -lakeDepth + 6, -34 + (i % 2) * 18);
      const blades = 2 + (i % 2);
      for (let b = 0; b < blades; b++) {
        const bh = 54 + ((i + b) % 3) * 28;
        const frond = shape(cluster, (i + b) % 2 ? 0x116670 : 0x1f8e88, (b - 0.5) * 12, bh * 0.48, b * 4, 11, bh, 5, (b - 0.5) * 0.2, shard);
        kelps.push({ mesh: frond, phase: i * 1.3 + b * 0.7 });
      }
    }
    // Rocky back-wall shelf ledges + under-ice stalactites adding glacial depth.
    for (let i = 0; i < 4; i++) {
      const sx = 95 + i * (lakeW - 190) / 3;
      shape(lakeGroup, 0x1a3b5c, sx, -142 - (i % 2) * 44, -48, 128 + (i % 2) * 42, 22, 28, (i % 2 ? 0.08 : -0.06), rockChip);
      for (let k = 0; k < 2; k++) {
        const st = new THREE.Mesh(shard, fangMidMat);
        st.position.set(sx + (k - 0.5) * 48, -162 - (i % 2) * 44, -46);
        st.scale.set(14, 34 + k * 14, 12);
        st.rotation.z = Math.PI;
        lakeGroup.add(st);
      }
    }
    // Slapstick sunken ski-resort props resting behind Gary on the lakebed cobbles (lost ski boot + bent ski pole).
    const lostBoot = group(lakeGroup, lakeW * 0.28, -lakeDepth + 24, -34);
    shape(lostBoot, cherry, 0, 12, 0, 16, 28, 18, 0.35);
    shape(lostBoot, ink, 12, 3, 2, 24, 12, 18, 0.35);
    const lostPole = group(lakeGroup, lakeW * 0.62, -lakeDepth + 28, -32);
    beam(lostPole, honey, -24, -8, 22, 26, 0, 4.5);
    shape(lostPole, ink, 14, 16, 0, 14, 14, 5, 0.5, snow);
    // Diagonal sunlit caustic light shaft pouring down through the open-water hole.
    const holeX = ((resort.openWater[0] ?? 3) + .5) * lake.width;
    const beamShaft = new THREE.Mesh(waterPlaneGeo, mistMat);
    beamShaft.position.set(holeX - 28, -lakeDepth * 0.45, -18);
    beamShaft.scale.set(110, lakeDepth * 0.92, 1);
    beamShaft.rotation.z = -0.22;
    lakeGroup.add(beamShaft);
    // Icy snow-overhung shoreline ledges on both banks descending cleanly to the floor
    for (const [bx, dir] of [[-10, 1], [lakeW + 10, -1]] as const) {
      shape(lakeGroup, 0x286794, bx, -lakeDepth / 2, -16, 34, lakeDepth + 4, 146);
      shape(lakeGroup, frost, bx + dir * 10, -6, 0, 38, 18, 128);
      shape(lakeGroup, white, bx + dir * 6, 5, 2, 34, 10, 132, -dir * .08, snow);
      for (let k = 0; k < 3; k++) {
        const ih = 24 + k * 14;
        const ic = new THREE.Mesh(shard, k % 2 ? fangGlowMat : tipWhiteMat);
        ic.position.set(bx + dir * (16 + k * 6), -16 - ih * .5, (k - 1) * 26);
        ic.scale.set(11, ih, 11);
        ic.rotation.z = Math.PI + dir * .08;
        lakeGroup.add(ic);
      }
    }
    // Single seamless glacial gradient from surface meniscus (-4) down to snowy basin floor (-284)
    const lakeWaterBack = new THREE.Mesh(waterPlaneGeo, glassBackMat);
    lakeWaterBack.position.set(lakeW / 2, -lakeDepth / 2 - 4, -56);
    lakeWaterBack.scale.set(lakeW + 12, lakeDepth, 1);
    const lakeWaterFront = new THREE.Mesh(waterPlaneGeo, glassFrontMat);
    lakeWaterFront.position.set(lakeW / 2, -lakeDepth / 2 - 4, 48);
    lakeWaterFront.scale.set(lakeW + 6, lakeDepth, 1);
    lakeGroup.add(lakeWaterBack, lakeWaterFront);
    // Animated surface meniscus ripples along the top of the lake
    const ripples = Array.from({ length: 12 }, (_, i) => {
      const m = new THREE.Mesh(cube, rippleMat);
      m.scale.set(42 + (i % 3) * 18, 3.6, 6);
      lakeGroup.add(m);
      return { mesh: m, baseX: (i + .5) * (lakeW / 12), z: i % 2 ? 52 : -44, phase: i * .9 };
    });
    // Rising trapped air bubbles drifting up from the lakebed cobbles
    const bubbles = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, bubbleMat);
      const r = 5 + (i % 3) * 3.5;
      m.scale.setScalar(r);
      lakeGroup.add(m);
      return { mesh: m, baseX: 45 + ((i * 83) % (lakeW - 90)), z: (i % 3 - 1) * 24, speed: .22 + (i % 4) * .06, phase: i * .37 };
    });
    // Lively school of 8 darting minnows at two depths behind Gary.
    const minnows = Array.from({ length: 8 }, (_, i) => {
      const m = group(lakeGroup, 0, -90 - (i % 4) * 34, -26 - (i % 2) * 14);
      shape(m, i % 3 === 0 ? 0x9ceeff : i % 2 ? 0x7fd8f0 : 0x5ab7d6, 0, 0, 0, 20 + (i % 3) * 5, 9, 6, 0, snow);
      shape(m, 0xbef6ff, -12, 0, 0, 11, 10, 4, -Math.PI / 2, cone);
      return { node: m, baseX: 85 + (i % 4) * 155 + (i >= 4 ? 50 : 0), amp: 48 + (i % 3) * 20, speed: 1.2 + (i % 4) * .35, phase: i * 1.35, y: -92 - (i % 4) * 34 };
    });
    // Slapstick red/white warning buoy bobbing in the open-water hole
    const buoy = group(lakeGroup, holeX, -8, -14);
    shape(buoy, cherry, 0, 10, 0, 18, 22, 18, 0, snow);
    shape(buoy, white, 0, 12, 0, 20, 6, 20);
    beam(buoy, ink, 0, 20, 0, 42, 0, 3);
    shape(buoy, honey, 0, 44, 0, 9, 9, 9, 0, snow);
    // Hero golden-orange alpine fish placed cleanly near the sunlit front plane so colors stay vibrant
    const fish = group(lakeGroup, 520, -68, 56);
    shape(fish, 0xff9b26, 0, 0, 0, 42, 22, 14, 0, snow);
    const fishTail = shape(fish, cherry, -22, 0, 0, 24, 20, 6, -Math.PI / 2, cone);
    shape(fish, cherry, 4, 11, 0, 16, 10, 4, .35, shard);
    shape(fish, white, 12, 4, 6.5, 7, 7, 3, 0, snow);
    shape(fish, ink, 13.5, 4, 8, 3.8, 3.8, 3, 0, snow);
    moves.push((_s, t, x) => {
      lakeGroup.visible = x > lake.x - 1300 && x < lake.x + lakeW + 1300;
      if (!lakeGroup.visible) return;
      const fx = lakeW * .68 + Math.sin(t * 1.45) * 115;
      const vx = Math.cos(t * 1.45);
      fish.position.set(fx, -68 + Math.sin(t * 3.1) * 14, 56);
      fish.scale.x = vx >= 0 ? 1 : -1;
      fish.rotation.z = Math.cos(t * 3.1) * .18;
      fishTail.rotation.y = Math.sin(t * 13) * .42;
      buoy.position.y = -6 + Math.sin(t * 2.8) * 5;
      buoy.rotation.z = Math.sin(t * 2.1 + .6) * .22;
      for (const r of ripples) {
        r.mesh.position.set(r.baseX + Math.sin(t * 1.7 + r.phase) * 14, -4 + Math.sin(t * 3.4 + r.phase) * 2.2, r.z);
      }
      for (const b of bubbles) {
        const u = (t * b.speed + b.phase) % 1;
        b.mesh.position.set(b.baseX + Math.sin(t * 3.2 + b.phase * 6) * 9, -264 + u * 250, b.z);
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

      // Jagged branching spiderweb fracture network radiating from impact center (tapered zig-zag segments).
      const crackSpec: { x: number; y: number; z: number; len: number; w: number; rz: number; ry: number; front: boolean; start: number; end: number }[] = [
        // Main jagged fault zigzagging across top surface
        { x: 0, y: .14, z: 0, len: 34, w: 2.2, rz: 0, ry: Math.PI / 2 + .24, front: false, start: .04, end: .26 },
        { x: 8, y: .14, z: 24, len: 38, w: 1.8, rz: 0, ry: Math.PI / 2 - .32, front: false, start: .14, end: .38 },
        { x: -6, y: .14, z: -26, len: 36, w: 1.6, rz: 0, ry: Math.PI / 2 + .36, front: false, start: .2, end: .46 },
        // Front cross-section lightning forks racing downward
        { x: -2, y: -5, z: 60.6, len: 13, w: 2.1, rz: -1.1, ry: 0, front: true, start: .06, end: .32 },
        { x: 3, y: -13, z: 60.6, len: 14, w: 1.7, rz: -2.02, ry: 0, front: true, start: .18, end: .46 },
        { x: -1, y: -21, z: 60.6, len: 12, w: 1.3, rz: -1.24, ry: 0, front: true, start: .32, end: .6 },
        // Radial branching spurs across top deck
        { x: -16, y: .14, z: 10, len: 42, w: 1.4, rz: 0, ry: .52, front: false, start: .26, end: .58 },
        { x: -34, y: .14, z: 22, len: 24, w: 1.0, rz: 0, ry: .96, front: false, start: .42, end: .72 },
        { x: 18, y: .14, z: -6, len: 44, w: 1.4, rz: 0, ry: -.48, front: false, start: .34, end: .66 },
        { x: 34, y: .14, z: -18, len: 24, w: 1.0, rz: 0, ry: -.92, front: false, start: .5, end: .8 },
        // Secondary side edge cracks & final cross-stress shear
        { x: -21, y: -7.5, z: 60.6, len: 16, w: 1.4, rz: -.96, ry: 0, front: true, start: .46, end: .78 },
        { x: 22, y: -8.5, z: 60.6, len: 16, w: 1.4, rz: -2.18, ry: 0, front: true, start: .56, end: .88 },
        { x: 0, y: .14, z: 32, len: 74, w: 1.6, rz: 0, ry: .06, front: false, start: .68, end: .98 },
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
      // Striped crash padding below the ladder keeps the playable chair silhouette clear.
      shape(root, cherry, x, base + 32, -43, 34, 70, 34);
      for (const y of [38, 53]) shape(root, white, x, base + y, -43, 35, 7, 35);
      shape(root, honey, x, -cableY(x), -33, 90, 14, 40);
      for (const dx of [-32, 32]) {
        beam(root, ink, x, -cableY(x) - 48, x + dx, -cableY(x), -43, 6);
        shape(root, ink, x + dx, -cableY(x) + 4, -26, 20, 20, 14, 0, snow);
        shape(root, honey, x + dx, -cableY(x) + 4, -18, 9, 9, 4, 0, snow);
      }
      for (let y = base + 75; y < -cableY(x) - 24; y += 18) shape(root, 0x7495b2, x, y, -33, 21, 4, 5);
    }
    // Blinking red warning beacon atop the far chairlift tower, escalating with cableStress.
    const beaconMat = this.beaconMat;
    const beacon = new THREE.Mesh(snow, beaconMat);
    beacon.position.set(chair.end, -cableY(chair.end) + 26, -33);
    beacon.scale.setScalar(18);
    root.add(beacon);
    moves.push((s, t, gx) => {
      beacon.visible = Math.abs(gx - chair.end) < 1600;
      if (!beacon.visible) return;
      const freq = 3 + s.cableStress * 18;
      const on = Math.sin(t * freq) > (s.cableStress > 0.3 ? -0.15 : 0.45);
      beaconMat.color.setHex(on ? 0xff3b4c : 0x5c1922);
      beacon.scale.setScalar(on ? 20 + s.cableStress * 10 : 14);
    });
    // Deadpan judge score paddle behind the halfpipe backflip landing ('10' on stomp, '2' on flub).
    if (!this.paddleMat10 || !this.paddleMat2) {
      const makeScoreTex = (label: string, accent: string) => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        if (g) {
          g.fillStyle = '#fff6df';
          g.fillRect(0, 0, 128, 128);
          g.strokeStyle = '#151930';
          g.lineWidth = 10;
          g.strokeRect(5, 5, 118, 118);
          g.fillStyle = accent;
          g.font = 'bold 78px Trebuchet MS, Arial, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(label, 64, 68);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        this.ownedTexs.push(tex);
        return tex;
      };
      this.paddleMat10 = new THREE.MeshBasicMaterial({ map: makeScoreTex('10', '#168dba') });
      this.paddleMat2 = new THREE.MeshBasicMaterial({ map: makeScoreTex('2', '#e63344') });
      this.ownedMats.push(this.paddleMat10, this.paddleMat2);
    }
    const paddleMat10 = this.paddleMat10;
    const paddleMat2 = this.paddleMat2;
    const paddle = group(root, resort.backflipLanding + 115, -sim.heightAt(resort.backflipLanding + 115), -74);
    beam(paddle, ink, 0, 0, 0, 74, 0, 6);
    const paddleCard = new THREE.Mesh(cube, paddleMat10);
    paddleCard.position.set(0, 92, 0);
    paddleCard.scale.set(54, 54, 5);
    paddle.add(paddleCard);
    paddle.visible = false;
    moves.push((s, t) => {
      const res = s.flipResult;
      const age = res ? t - res.at / 1000 : -1;
      paddle.visible = !!res && age >= 0 && age < 3.4;
      if (!paddle.visible || !res) return;
      paddleCard.material = res.score === 10 ? paddleMat10 : paddleMat2;
      const pop = age < 0.25 ? Math.sin((age / 0.25) * Math.PI * 0.5) * 1.15 : 1 + Math.sin(age * 6) * 0.04;
      paddle.scale.setScalar(pop);
      paddle.rotation.z = age < 0.35 ? Math.sin(age * 24) * 0.16 * (1 - age / 0.35) : 0;
    });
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
    // Trolley friction sparks spraying off the pulley wheel while the cable frays.
    const liftSparks = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(shard, sparkMat);
      m.scale.set(5, 16, 4);
      m.visible = false;
      fray.add(m);
      return { m, phase: i / 6 };
    });
    moves.push((s, t, _x, alpha) => {
      const dt = t - s.snappedAt / 1000;
      const detached = Number.isFinite(dt);
      const chairX = THREE.MathUtils.lerp(s.previousChairX, s.chairX, alpha);
      const swing = THREE.MathUtils.lerp(s.previousSwing, s.swing, alpha);
      strands.forEach((wire, i) => { wire.visible = s.cableStress * strands.length > i; });
      stress.scale.setScalar(s.cableStress * (17 + Math.sin(t * 21) * 5));
      fray.rotation.z = Math.sin(t * 30) * s.cableStress * .3;
      const sparking = !detached && s.cableStress > 0.35;
      liftSparks.forEach((sp, i) => {
        sp.m.visible = sparking;
        if (!sparking) return;
        const u = (t * 2.8 + sp.phase) % 1;
        sp.m.position.set((i % 2 ? 1 : -1) * u * 34, -u * u * 48 + (1 - u) * 10, 12);
        sp.m.rotation.z = (i % 2 ? -0.9 : 0.9) + u * 2.2;
        sp.m.scale.set(4.5 * (1 - u * 0.6), 18 * (1 - u * 0.7), 4);
      });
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
    this.scarfRef = scarf;
    const ribbons = Array.from({ length: 8 }, (_, i) => {
      const taper = 1 - i * 0.045;
      return shape(scarf, i === 6 ? honey : cherry, -i * 6.5, 0, 0, 12.5, 8.2 * taper, 5.2 * taper);
    });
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
        const velMag = Math.abs(g.body.velocity.x);
        ribbons.forEach((bit, i) => {
          const step = Math.min(7.5, 4.2 + velMag * 0.36);
          bit.position.x = -i * step;
          bit.position.y = Math.sin(t * (14 + velMag * .6) - i * .85) * i * .68 - i * .22;
          bit.rotation.z = Math.cos(t * (14 + velMag * .6) - i * .85) * 0.14;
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
    // Layered curling alpine avalanche wave: dark icy underbelly + bright forward-curling crest lip
    // + tall translucent backlit powder plume + forward spindrift streaks + mixed resort debris.
    const wall = group(root);
    const belly = Array.from({ length: 8 }, (_, i) => {
      const m = new THREE.Mesh(snow, waveBellyMat);
      m.position.z = -56 - (i % 2) * 16;
      wall.add(m);
      return m;
    });
    const crest = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, waveCrestMat);
      m.position.z = -42 - (i % 3) * 14;
      wall.add(m);
      return m;
    });
    const plumes = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, wavePlumeMat);
      m.position.z = -84 - (i % 2) * 28;
      wall.add(m);
      return m;
    });
    const streaks = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(cube, splashMat);
      wall.add(m);
      return m;
    });
    const rocks = Array.from({ length: 5 }, (_, i) => shape(wall, i % 2 ? ink : 0x627493, 0, 0, -24, 43, 37, 36, 0, rockChip));
    const waveDebris = Array.from({ length: 6 }, (_, i) => {
      const m = i % 3 === 0
        ? shape(wall, 0x175f63, 0, 0, -22, 34, 52, 22, 0, cone)
        : i % 3 === 1
          ? shape(wall, cherry, 0, 0, -20, 62, 11, 8)
          : shape(wall, honey, 0, 0, -22, 54, 7, 7);
      return m;
    });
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
        const emerge = !dissipating && Number.isFinite(wave.flowStartedAt)
          ? THREE.MathUtils.smoothstep(t - wave.flowStartedAt / 1000, 0, .48)
          : 1;
        const surgeX = dissipating ? 125 * (1 - Math.exp(-dissAge * 2.1)) : 0;
        const fade = dissipating ? 1 - THREE.MathUtils.smoothstep(diss, .18, 1) : 1;
        const env = (0.28 + 0.72 * emerge) * fade;
        wavePlumeMat.opacity = 0.62 * fade * emerge;
        // 1) Dark dense underbelly hugging the ground.
        belly.forEach((b, i) => {
          const x = wave.frontX + surgeX - 42 - i * (68 + diss * 20);
          const sz = Math.max(.5, (128 + (i % 3) * 28 + Math.sin(t * 10 + i * 1.9) * 14) * env);
          b.position.set(x, -wave.flowY(x) + sz * .2 - diss * diss * 92, b.position.z);
          b.scale.set(sz * (1.28 + diss * .35), sz * .72, sz);
          b.rotation.z = -(t * 2.8) - i * 1.2;
        });
        // 2) Bright forward-curling crest lip arcing ahead over the slope.
        crest.forEach((c, i) => {
          const arcFwd = i < 3 ? 28 - i * 8 : 0;
          const x = wave.frontX + surgeX + arcFwd - 18 - i * (58 + diss * 18);
          const base = 148 + (i % 4) * 26 + Math.sin(t * 13 + i * 1.3) * 18;
          const sz = Math.max(.5, base * env * (1 + diss * .16));
          const lift = (i < 3 ? 125 + i * 24 : 108 + (i % 3) * 42) * emerge - diss * diss * 108;
          c.position.set(x, -wave.flowY(x) + lift, c.position.z);
          c.scale.set(sz * (1.22 + diss * .4), sz * Math.max(.2, .86 - diss * .3), sz);
          c.rotation.z = -(t * (3.6 + (i % 3) * .6)) - i;
        });
        // 3) Tall translucent backlit powder plume billowing behind the crest.
        plumes.forEach((p, i) => {
          const x = wave.frontX + surgeX - 115 - i * (72 + diss * 24);
          const sz = Math.max(.5, (215 + i * 24 + Math.sin(t * 6 + i) * 16) * (0.35 + 0.65 * emerge) * fade * (1 + diss * .28));
          p.position.set(x, -wave.flowY(x) + (195 + (i % 3) * 58) * emerge + diss * 82, p.position.z);
          p.scale.set(sz * (1.35 + diss * .32), sz * .92, sz);
          p.rotation.z = -(t * 1.1) - i;
        });
        // Forward wind/spindrift streaks whipping past the leading edge toward Gary.
        streaks.forEach((st, i) => {
          st.visible = !dissipating;
          if (!st.visible) return;
          const u = (t * 2.8 + i / streaks.length) % 1;
          const x = wave.frontX + 20 + u * 260;
          st.position.set(x, -wave.flowY(x) + 34 + (i % 4) * 44, 18 + (i % 2) * 14);
          st.scale.set((54 + (i % 3) * 28) * emerge, 4.5, 4);
          st.rotation.z = -sim.slopeAt(x) * .8;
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
            rock.position.set(baseX, -wave.flowY(baseX) + (40 + Math.abs(Math.sin(t * 4 + i)) * 128) * emerge, -28);
            rock.scale.set(43 * env, 37 * env, 36 * env);
            rock.rotation.z = -t * (3 + i);
          }
        });
        waveDebris.forEach((db, i) => {
          const bx = wave.frontX + surgeX - 45 - i * 82;
          const lift = (78 + Math.abs(Math.sin(t * 5.2 + i * 1.7)) * 142) * emerge - diss * diss * 96;
          db.position.set(bx, -wave.flowY(bx) + lift, -20);
          db.scale.setScalar(Math.max(.1, env));
          db.rotation.set(t * 2 + i, t * 1.3, -(t * (4 + (i % 3))));
        });
      }
      const danger = Math.max(s.crushing, wave?.burial ?? 0, s.submerged / WIPEOUT.swimMs);
      rescue.visible = danger > 0 && sim.gary.alive;
      rescue.position.set(sim.gary.x, -sim.gary.y + 99, 52);
      time.scale.x = 83 * Math.max(0, 1 - danger);
      time.position.x = (time.scale.x - 83) / 2;
    });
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

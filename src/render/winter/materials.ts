import * as THREE from 'three';
import type { WinterRiderState, WinterRun } from '../../sim/winter';
import { resort } from '../../sim/levels/resort';
import { WIPEOUT } from '../../sim/config';
import { part } from '../materials';
import { makeBear } from '../models';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  DODEC_GEO as shelfBlock,
  ICO_GEO as snow,
  basicMat,
  celMat,
  createCelMat,
  makeGroup as group,
} from '../mountain-kit';

export type WinterMove = (w: WinterRun, t: number, x: number, alpha: number) => void;
export interface WinterContext {
  root: THREE.Group;
  sim: import('../../sim/sim').Sim;
  moves: WinterMove[];
}

/** Faceted hexagonal glacial quartz prism with a chiseled beveled point (richer than a 3-sided pyramid). */
export const shard = (() => {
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
export const rockChip = shelfBlock;
export const sparkMat = celMat(0xfff08a, { emissive: 0xffe46b, emissiveIntensity: 0.9 });
export const abyssMat = basicMat(0x0a1529);
export const fangDarkMat = celMat(0x104a73, { emissive: 0x062038 });
export const fangMidMat = celMat(0x2299d4, { emissive: 0x0d4c78 });
export const fangGlowMat = celMat(0x8ef0ff, { emissive: 0x2aa8d6, emissiveIntensity: 0.55 });
export const fangAuroraMat = celMat(0x62f5cf, { emissive: 0x1ca685, emissiveIntensity: 0.65 });
export const tipWhiteMat = celMat(0xf6ffff, { emissive: 0x9ceeff, emissiveIntensity: 0.45 });
export const mistMat = basicMat(0xc2eeff, 0.22);
export const glassFrontMat = new THREE.ShaderMaterial({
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
export const glassBackMat = new THREE.ShaderMaterial({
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
export const rippleMat = basicMat(0xeafaff, 0.52);
export const bubbleMat = basicMat(0xdff8ff, 0.58);
export const crackGlowMat = basicMat(0xdcfaff);
export const splashMat = basicMat(0xf4fdff, 0.78);
export const waveBellyMat = celMat(0x4b7096, { emissive: 0x162a42, emissiveIntensity: .3 });
export const waveCrestMat = celMat(0xf4fcff, { emissive: 0x5aa4c8, emissiveIntensity: .22 });
export const wavePlumeMat = createCelMat(0xdcf4ff, { transparent: true, opacity: .62, depthWrite: false });
export const white = 0xf6ffff, frost = 0xbfeaff, ink = 0x243651, cherry = 0xe63344, honey = 0xffb634, wood = 0xa64e2c;
export const chair = resort.rides[1];
export const lake = resort.lake;

// The trick makes one revolution. Player trim determines the remaining angle at touchdown.
export function rideAngle(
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
export function shape(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number,
  angle = 0, geo: THREE.BufferGeometry = cube) {
  const node = part(geo, color, { outline: false, castShadow: false });
  node.position.set(x, y, z);
  node.scale.set(w, h, d);
  node.rotation.z = angle;
  parent.add(node);
  return node;
}
export function beam(parent: THREE.Object3D, color: number, x: number, y: number, x2: number, y2: number, z: number, w: number) {
  return shape(parent, color, (x + x2) / 2, (y + y2) / 2, z, Math.hypot(x2 - x, y2 - y), w, w, Math.atan2(y2 - y, x2 - x));
}

export const P2_SKY = 0x3b9eff;

export function vehicle(parent: THREE.Object3D, kind: 'sled' | 'board' | 'chair', accent = cherry) {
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

export function makeSnowballShell(parent: THREE.Object3D, accent = cherry) {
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

export function passenger(parent: THREE.Object3D) {
  const bear = makeBear('polar');
  bear.root.scale.setScalar(37);
  bear.root.position.y = 24;
  bear.root.rotation.y = Math.PI + .25;
  parent.add(bear.root);
}

export function snowman(parent: THREE.Object3D) {
  shape(parent, white, 0, 24, 0, 52, 53, 52, 0, snow);
  shape(parent, white, 0, 57, 0, 39, 39, 39, 0, snow);
  shape(parent, cherry, 0, 43, 0, 43, 8, 43);
  for (const s of [-1, 1]) shape(parent, ink, s * 7, 62, 17, 5, 5, 5, 0, snow);
  shape(parent, 0xff8235, 8, 54, 21, 10, 23, 10, -1.45, cone);
}

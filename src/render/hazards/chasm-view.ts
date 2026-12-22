import * as THREE from 'three';
import type { Chasm } from '../../sim/hazards';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { part, toon } from '../materials';
import { COLORS, makeCoin } from '../models';
import type { HazardView } from './view';

/** Visual height lift (three.js units) above Chasm.coin so the shiny lure clears foreground spikes and the bottom HUD. */
const COIN_LIFT = 5.5;

// Shared clock for the chasm mist plane, updated while the chasm's coin is active.
const mistClock = { value: 0 };
const BRIDGE_POST_GEO = new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6);

function makeCragRib(side: -1 | 1, width: number, height: number, depth: number, color: number, seed: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, height);
  s.lineTo(side * (width * 0.55), height);
  s.lineTo(side * (width * (0.85 + 0.1 * Math.sin(seed))), height * 0.76);
  s.lineTo(side * (width * (0.62 + 0.15 * Math.cos(seed * 1.7))), height * 0.54);
  s.lineTo(side * (width * (0.95 + 0.1 * Math.sin(seed * 2.3))), height * 0.3);
  s.lineTo(side * (width * 1.1), 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

export const CHASM_VIEW: HazardView<Chasm> = {
  build(c, _sim, { group, decor, onDispose }) {
    const d = c.def;
    const x1 = toX(d.x1);
    const x2 = toX(d.x2);
    const width = x2 - x1;
    const midX = (x1 + x2) / 2;
    const top = toY(d.topY);
    const floor = toY(d.floorY);
    const pitH = top - floor - 0.04;

    // Deeper cavern backdrop so the layered crags and golden coin read clearly.
    const backGeo = new THREE.PlaneGeometry(width, pitH);
    const back = new THREE.Mesh(backGeo, toon(0x171211));
    back.position.set(midX, floor + pitH / 2, BACK_Z + 0.02);
    group.add(back);
    onDispose(() => backGeo.dispose());

    // Two layered rocky crag wall ribs framing the left and right walls while leaving the centre dark.
    const leftBack = makeCragRib(1, 1.55, pitH, 0.55, 0x2b2422, 1.2);
    leftBack.position.set(x1, floor, BACK_Z + 0.45);
    const rightBack = makeCragRib(-1, 1.5, pitH, 0.55, 0x2b2422, 2.7);
    rightBack.position.set(x2, floor, BACK_Z + 0.45);
    const leftMid = makeCragRib(1, 1.05, pitH * 0.94, 0.5, 0x39312e, 4.1);
    leftMid.position.set(x1, floor, BACK_Z + 1.05);
    const rightMid = makeCragRib(-1, 0.98, pitH * 0.92, 0.5, 0x39312e, 5.4);
    rightMid.position.set(x2, floor, BACK_Z + 1.05);
    decor.add(leftBack, rightBack, leftMid, rightMid);

    // Hanging gnarled roots/vines dangling from the upper chasm lip (strictly behind Gary and above the coin).
    const rootMat = toon(0x4a3425);
    const roots: [number, number, number, number][] = [
      [x1 + 0.85, -1.6, 1.45, 0.14],
      [x1 + 1.65, -2.5, 1.95, -0.09],
      [midX - 0.55, -2.2, 1.15, 0.07],
      [midX + 0.85, -2.7, 1.6, -0.12],
      [x2 - 1.35, -1.8, 1.75, -0.15],
      [x2 - 0.65, -2.4, 1.25, 0.11],
    ];
    for (const [rx, rz, len, tilt] of roots) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(tilt * 0.9, -len * 0.45, 0.06),
        new THREE.Vector3(-tilt * 0.6, -len * 0.78, -0.04),
        new THREE.Vector3(tilt * 0.35, -len, 0),
      ]);
      const vine = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.036, 4), rootMat);
      vine.position.set(rx, top - 0.06, rz);
      decor.add(vine);
    }

    // Subtle rising pit-mist plane placed behind the coin (z = -0.9 vs coin at z = 0.35).
    const mistH = pitH * 0.56;
    const mistGeo = new THREE.PlaneGeometry(width - 0.08, mistH);
    const mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: mistClock },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vertical = (1.0 - smoothstep(0.05, 0.96, vUv.y));
          float wispA = 0.5 + 0.5 * sin(vUv.x * 7.5 + uTime * 0.55 + vUv.y * 2.2);
          float wispB = 0.5 + 0.5 * sin(vUv.x * 13.0 - uTime * 0.4 + 1.7);
          float alpha = vertical * (0.45 + 0.55 * wispA * 0.65 + 0.35 * wispB) * 0.24;
          gl_FragColor = vec4(vec3(0.557, 0.647, 0.729), alpha);
          #include <colorspace_fragment>
        }`,
    });
    const mist = new THREE.Mesh(mistGeo, mistMat);
    mist.position.set(midX, floor + mistH * 0.5 + 0.15, -0.9);
    mist.renderOrder = 1;
    group.add(mist);
    onDispose(() => {
      mistGeo.dispose();
      mistMat.dispose();
    });

    // Spikes (leave a small sightline pocket in front of the coin so it reads clearly).
    const spikeGeo = new THREE.ConeGeometry(0.16, 0.55, 6);
    for (let x = x1 + 0.2; x < x2 - 0.1; x += 0.42) {
      for (let z = BACK_Z + 0.6; z < FRONT_Z - 0.2; z += 0.7) {
        const sx = x + (Math.round(z * 10) % 2 ? 0.2 : 0);
        if (Math.abs(sx - midX) < 0.45 && z > 0.2) continue;
        const s = part(spikeGeo, 0xd9d9d9, { outline: 0.015 });
        s.position.set(sx, floor + 0.27, z);
        decor.add(s);
      }
    }

    // Tiny comedic wedged crate + old boot silhouette tucked at the far back-left corner of the spikes.
    const crate = part(new THREE.BoxGeometry(0.62, 0.56, 0.58), 0x8a5d36, { outline: 0.015, castShadow: false });
    crate.position.set(x1 + 0.7, floor + 0.46, -2.5);
    crate.rotation.set(0.18, 0.42, -0.32);
    const bootUpper = part(new THREE.CylinderGeometry(0.09, 0.1, 0.28, 7), 0x5c3c22, { outline: 0.012, castShadow: false });
    bootUpper.position.set(x1 + 1.05, floor + 0.48, -2.42);
    bootUpper.rotation.z = -0.65;
    decor.add(crate, bootUpper);

    // Broken splintered beam jutting from the left wall underneath the bridge.
    const stub = part(new THREE.BoxGeometry(1.15, 0.15, 0.26), 0x6f4b2b, { outline: 0.014, castShadow: false });
    stub.position.set(x1 + 0.46, top - 1.35, -1.0);
    stub.rotation.z = -0.26;
    decor.add(stub);

    // Rope bridge: alternating plank tones, posts, catenary ropes, and vertical suspension cords.
    const plankGeo = new THREE.BoxGeometry(0.34, 0.12, 2.0);
    for (let x = x1 + 0.2, idx = 0; x < x2; x += 0.4, idx++) {
      const p = part(plankGeo, idx % 2 ? 0x9c6b3c : 0x865930, { outline: 0.015 });
      p.position.set(x, top - 0.08, 0);
      p.rotation.z = Math.sin(x * 13) * 0.05;
      decor.add(p);
    }
    const postLeft = x1 - 0.1;
    const postRight = x2 + 0.1;
    const ropeMat = toon(0xd8b07a);
    for (const z of [-1.0, 1.0]) {
      for (const x of [postLeft, postRight]) {
        const post = part(BRIDGE_POST_GEO, COLORS.wood, { outline: 0.015 });
        post.position.set(x, top + 0.45, z);
        post.castShadow = false;
        group.add(post);
      }
      const ropeYAt = (t: number) => top + 0.85 - Math.sin(t * Math.PI) * 0.35;
      const curve = new THREE.CatmullRomCurve3(
        Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return new THREE.Vector3(postLeft + (postRight - postLeft) * t, ropeYAt(t), z);
        }),
      );
      const ropeGeo = new THREE.TubeGeometry(curve, 24, 0.03, 5);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      group.add(rope);
      onDispose(() => ropeGeo.dispose());
      // 7 vertical suspension cords tying the handrail rope to the planks.
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const cx = postLeft + (postRight - postLeft) * t;
        const ry = ropeYAt(t);
        const cordH = ry - (top - 0.04);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, cordH, 4), ropeMat);
        cord.position.set(cx, top - 0.04 + cordH * 0.5, z);
        decor.add(cord);
      }
    }
  },

  // The shiny coin down on the spikes, spinning and glinting.
  follow(c) {
    const coin = makeCoin();
    coin.position.set(toX(c.coin.x), toY(c.coin.y) + COIN_LIFT, 0.35);
    const disc = coin.getObjectByName('coinDisc');
    const glint = coin.getObjectByName('glint');
    return {
      object: coin,
      update(_sim, _dt, t) {
        mistClock.value = t;
        if (disc) disc.rotation.y = t * 2.8;
        if (glint) {
          glint.rotation.z = t * 1.6;
          glint.scale.setScalar(0.95 + Math.sin(t * 5) * 0.2);
        }
        coin.position.y = toY(c.coin.y) + COIN_LIFT + Math.sin(t * 3) * 0.12;
      },
    };
  },

  // Point at the coin he's after, down in the pit (the sim's lure point is on the bridge).
  dangerPoint: (c) => ({ x: toX(c.coin.x), y: toY(c.coin.y) + COIN_LIFT, z: 0.35 }),
};

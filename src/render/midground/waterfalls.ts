import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toX } from '../coords';
import { toon, toonRamp } from '../materials';
import { addBakedToGroup } from './primitives';

export function buildWaterfall(
  group: THREE.Group,
  disposables: (() => void)[],
  waterfallTime: { value: number },
  waterfallX: number,
  crestY: number,
  tint = 0x6bc7e6,
  kind: 'water' | 'lava' = 'water',
  style: 'meadow' | 'cliff' = 'cliff',
): { mistMesh: THREE.Mesh | null; mistBaseY: number } {
  const x = toX(waterfallX);
  const meadow = style === 'meadow' && kind === 'water';
  const height = meadow ? 3.5 : 4.35;
  const lava = kind === 'lava';
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: waterfallTime,
      uBase: { value: new THREE.Color(tint) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: lava
      ? /* glsl */ `
      uniform float uTime;
      uniform vec3 uBase;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float flowA = sin(vUv.x * 16.0 + sin(vUv.y * 7.0 + uTime * 2.4)) * 0.5 +
                      sin(vUv.y * 10.0 + uTime * 2.8) * 0.5;
        float flowB = cos(vUv.x * 22.0 - 1.2) * 0.5 + sin(vUv.y * 14.0 + uTime * 3.6 + 0.9) * 0.5;
        float centerHot = 1.0 - abs(vUv.x - 0.5) * 1.85;
        float core = clamp(smoothstep(0.25, 0.88, max(flowA, flowB) * 0.7 + centerHot * 0.55), 0.0, 1.0);
        float fadeBot = smoothstep(0.0, 0.14, vUv.y);
        vec3 darkCrust = vec3(0.24, 0.09, 0.09);
        vec3 brightCore = vec3(1.0, 0.86, 0.30);
        vec3 col = mix(darkCrust, uBase, clamp(0.45 + centerHot * 0.55 + flowA * 0.25, 0.0, 1.0));
        col = mix(col, brightCore, core * 0.88);
        float alpha = edge * fadeBot * (0.86 + core * 0.14);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`
      : /* glsl */ `
      uniform float uTime;
      uniform vec3 uBase;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        float streakA = smoothstep(0.68, 0.9, sin(vUv.x * 26.0) * 0.5 + sin(vUv.y * 12.0 + uTime * 3.8) * 0.5);
        float streakB = smoothstep(0.75, 0.95, sin(vUv.x * 19.0 + 1.9) * 0.5 + sin(vUv.y * 18.0 + uTime * 5.2 + 1.1) * 0.5);
        float topFoam = smoothstep(0.9, 1.0, vUv.y);
        float fadeBot = smoothstep(0.0, 0.14, vUv.y);
        float foam = clamp(max(max(streakA, streakB) * 0.85, topFoam), 0.0, 1.0);
        vec3 baseCol = mix(uBase, vec3(0.94, 0.99, 1.0), foam);
        float alpha = edge * fadeBot * (0.72 + foam * 0.2);
        gl_FragColor = vec4(baseCol, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const ribbonW = meadow ? 1.15 : 1.42;
  const ribbonGeo = lava
    ? new THREE.PlaneGeometry(1.35, height)
    : (() => {
        // Ballistic arching water sheet so waterfalls arc gently out of a carved notch instead of hanging like a flat curtain.
        const g = new THREE.PlaneGeometry(ribbonW, height, 4, 10);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i);
          const py = pos.getY(i);
          const dropFrac = THREE.MathUtils.clamp((height * 0.5 - py) / height, 0, 1);
          const spread = 0.76 + 0.34 * Math.pow(dropFrac, 0.65);
          const archZ = Math.sin(Math.min(1, dropFrac * 1.15) * Math.PI * 0.5) * (meadow ? 0.42 : 0.58);
          const waveZ = Math.cos((px / (ribbonW * 0.5)) * Math.PI * 0.5) * 0.14;
          pos.setXYZ(i, px * spread, py, archZ + waveZ);
        }
        g.computeVertexNormals();
        return g;
      })();
  const ribbon = new THREE.Mesh(ribbonGeo, mat);
  ribbon.position.set(x, crestY - height * 0.5 - (meadow ? 0.35 : 0.12), -22.82);
  group.add(ribbon);
  disposables.push(
    () => ribbonGeo.dispose(),
    () => mat.dispose(),
  );

  // Rocky cliff spillway shoulders & backing. Water cascades nest into asymmetric stepped ledges + plunge pools;
  // lava falls keep their obsidian volcanic cliff geometry untouched.
  const ledgeGroup = new THREE.Group();
  const rockCol = lava ? 0x3a2e38 : meadow ? 0x6f7c78 : 0x4b6a82;
  const bluffDark = lava ? 0x2b222a : 0x325069;
  const shoulderGeo = new THREE.DodecahedronGeometry(0.75, 0);
  if (meadow) {
    const grassBankMat = toon(0x639856);
    const rockMat = toon(rockCol);
    const darkRockMat = toon(0x4b626e);
    const brookGeo = new THREE.CylinderGeometry(0.62, 0.78, 0.22, 10);
    const brookMat = toon(tint);
    const brook = new THREE.Mesh(brookGeo, brookMat);
    brook.scale.set(1.38, 1, 0.85);
    brook.position.set(x, crestY - 0.32, -23.1);
    const leftBank = new THREE.Mesh(shoulderGeo, grassBankMat);
    leftBank.scale.set(1.24, 0.72, 0.96);
    leftBank.position.set(x - 1.04, crestY - 0.68, -23.12);
    leftBank.rotation.set(0.08, 0.3, 0.36);
    const rightBank = new THREE.Mesh(shoulderGeo, grassBankMat);
    rightBank.scale.set(1.18, 0.78, 0.92);
    rightBank.position.set(x + 1.06, crestY - 0.62, -23.12);
    rightBank.rotation.set(-0.06, -0.26, -0.34);
    for (const [ox, oy, oz, sx, sy, rot] of [
      [-0.78, -0.64, -22.92, 0.82, 0.66, 0.22],
      [0.8, -0.58, -22.9, 0.76, 0.64, -0.18],
      [-1.08, -1.78, -22.84, 0.92, 0.86, 0.35],
      [1.14, -2.02, -22.82, 0.88, 0.92, -0.28],
      [-0.86, -3.12, -22.72, 0.78, 0.62, 0.14],
      [0.92, -3.22, -22.7, 0.82, 0.58, -0.16],
    ] as const) {
      const crag = new THREE.Mesh(shoulderGeo, oy < -1.5 ? darkRockMat : rockMat);
      crag.scale.set(sx, sy, 0.84);
      crag.position.set(x + ox, crestY + oy, oz);
      crag.rotation.set(0.1, ox, rot);
      ledgeGroup.add(crag);
    }
    const poolGeo = new THREE.CylinderGeometry(1.75, 1.5, 0.28, 12);
    const pool = new THREE.Mesh(poolGeo, brookMat);
    pool.scale.set(1.22, 1, 0.78);
    pool.position.set(x, crestY - height - 0.28, -22.42);
    const foamGeo = new THREE.RingGeometry(0.42, 1.05, 14);
    const foam = new THREE.Mesh(foamGeo, toon(0xe8fbff));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(x, crestY - height - 0.11, -22.34);
    ledgeGroup.add(leftBank, rightBank, brook, pool, foam);
    addBakedToGroup(group, disposables, ledgeGroup, 64);
    shoulderGeo.dispose();
    brookGeo.dispose();
    poolGeo.dispose();
    foamGeo.dispose();
  } else if (!lava) {
    const rockMat = toon(rockCol);
    const darkMat = toon(bluffDark);
    const poolMat = toon(tint);
    for (const [ox, oy, oz, sx, sy, rz] of [
      [-1.08, -0.16, -22.92, 1.32, 0.92, 0.2],
      [1.12, -0.1, -22.9, 1.36, 0.98, -0.18],
      [-1.34, -1.62, -23.02, 1.24, 1.28, 0.28],
      [1.36, -1.84, -23.0, 1.28, 1.36, -0.24],
      [-1.12, -3.35, -22.88, 1.18, 1.08, 0.15],
      [1.18, -3.48, -22.86, 1.22, 1.05, -0.18],
      [0, -2.05, -23.48, 1.55, 2.25, 0.04],
    ] as const) {
      const crag = new THREE.Mesh(shoulderGeo, oy < -1.0 ? darkMat : rockMat);
      crag.scale.set(sx, sy, 0.92);
      crag.position.set(x + ox, crestY + oy, oz);
      crag.rotation.set(0.08, ox * 0.7, rz);
      ledgeGroup.add(crag);
    }
    const poolGeo = new THREE.CylinderGeometry(1.9, 1.6, 0.3, 12);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.scale.set(1.22, 1, 0.8);
    pool.position.set(x, crestY - height - 0.08, -22.36);
    const foamGeo = new THREE.RingGeometry(0.48, 1.18, 14);
    const foam = new THREE.Mesh(foamGeo, toon(0xeaf9ff));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(x, crestY - height + 0.09, -22.28);
    ledgeGroup.add(pool, foam);
    addBakedToGroup(group, disposables, ledgeGroup, 64);
    shoulderGeo.dispose();
    poolGeo.dispose();
    foamGeo.dispose();
  } else {
    // Sculpted asymmetric stepped obsidian cliff notch + glowing magma plunge pool (replaces flat box bluff).
    const rockMat = toon(rockCol);
    const darkMat = toon(bluffDark);
    const lavaPoolMat = toon(0xff6b24, { emissive: 0xd93e0c });
    const crustMat = toon(0x28212b);
    for (const [ox, oy, oz, sx, sy, rz] of [
      [-1.06, -0.14, -22.92, 1.38, 0.96, 0.22],
      [1.1, -0.08, -22.9, 1.42, 1.02, -0.18],
      [-1.32, -1.65, -23.02, 1.28, 1.32, 0.26],
      [1.36, -1.88, -23.0, 1.32, 1.38, -0.22],
      [-1.14, -3.38, -22.88, 1.2, 1.12, 0.16],
      [1.18, -3.48, -22.86, 1.24, 1.08, -0.18],
      [0, -2.08, -23.48, 1.62, 2.32, 0.04],
    ] as const) {
      const crag = new THREE.Mesh(shoulderGeo, oy < -1.0 ? darkMat : rockMat);
      crag.scale.set(sx, sy, 0.92);
      crag.position.set(x + ox, crestY + oy, oz);
      crag.rotation.set(0.08, ox * 0.7, rz);
      ledgeGroup.add(crag);
    }
    const poolGeo = new THREE.CylinderGeometry(1.95, 1.65, 0.3, 12);
    const pool = new THREE.Mesh(poolGeo, lavaPoolMat);
    pool.scale.set(1.26, 1, 0.8);
    pool.position.set(x, crestY - height - 0.08, -22.36);
    const crustRimGeo = new THREE.RingGeometry(0.95, 1.72, 12);
    const crustRim = new THREE.Mesh(crustRimGeo, crustMat);
    crustRim.rotation.x = -Math.PI / 2;
    crustRim.position.set(x, crestY - height + 0.08, -22.34);
    ledgeGroup.add(pool, crustRim);
    addBakedToGroup(group, disposables, ledgeGroup, 64);
    shoulderGeo.dispose();
    poolGeo.dispose();
    crustRimGeo.dispose();
  }

  // Merge the 4 base mist puffs into one draw call.
  const mistGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.SphereGeometry(0.45, 7, 5);
    g.scale(1.15, 0.72, 1);
    g.translate((i - 1.5) * 0.42, 0, (i % 2) * 0.18);
    mistGeos.push(g);
  }
  const mergedMist = mergeGeometries(mistGeos, false);
  for (const g of mistGeos) g.dispose();
  if (mergedMist) {
    mergedMist.computeBoundingBox();
    mergedMist.computeBoundingSphere();
    const mistMat = new THREE.MeshToonMaterial({
      color: lava ? 0xd9a082 : 0xebf7ff,
      emissive: lava ? 0x8a3818 : 0x000000,
      emissiveIntensity: lava ? 0.5 : 0,
      gradientMap: toonRamp,
      transparent: true,
      opacity: lava ? 0.54 : 0.48,
      depthWrite: false,
    });
    const mistMesh = new THREE.Mesh(mergedMist, mistMat);
    const mistBaseY = crestY - height + 0.35;
    mistMesh.position.set(x, mistBaseY, -22.5);
    group.add(mistMesh);
    disposables.push(
      () => mergedMist.dispose(),
      () => mistMat.dispose(),
    );
    return { mistMesh, mistBaseY };
  }
  return { mistMesh: null, mistBaseY: 0 };
}

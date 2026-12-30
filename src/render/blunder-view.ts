import * as THREE from 'three';
import { BLUNDER } from '../sim/config';
import { bridgeDeckY, flumeTroughY, type BlunderRiderState, type BlunderRun } from '../sim/blunder';
import { blunder } from '../sim/levels/mt-blunder';
import type { Gary } from '../sim/gary';
import type { Sim } from '../sim/sim';
import { bakeStatic } from './bake';
import { toX, toY } from './coords';
import type { GaryRig } from './gary-model';
import { makeContactShadow, part } from './materials';

// Shared geometries — constructed once at module load so GPU counts stay flat across restarts.
const cube = new THREE.BoxGeometry();
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const ropeCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 7);
const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 1, 8);
const sphere = new THREE.SphereGeometry(0.5, 12, 9);
const cone = new THREE.ConeGeometry(0.5, 1, 7);
const pyramid = new THREE.ConeGeometry(0.5, 1, 4);
const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
const ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);
const discGeo = new THREE.CircleGeometry(0.5, 20);
const planeGeo = new THREE.PlaneGeometry(1, 1);

/** Unit contoured trapezoidal water basin (full width at top, tapered at bottom to hug sloped creek banks). */
const trapezoidWaterGeo = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1, 6, 2, 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Taper bottom inward to match U-shaped sloped banks, and softly round front/back edges.
    const tBot = Math.max(0, Math.min(1, 0.5 - y));
    const widthScale = 1 - tBot * 0.36;
    const depthScale = 1 - tBot * 0.14;
    pos.setXYZ(i, x * widthScale, y, z * depthScale);
  }
  g.computeVertexNormals();
  return g;
})();

/** Unit parabolic waterfall sheet curving from (0, 0) forward & down to (1, -1) with smooth flow UVs. */
const curvedWaterfallGeo = (() => {
  const segs = 10;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const v = i / segs;
    // Parabolic ballistic spill: horizontal ease-out, vertical gravity acceleration.
    const x = Math.pow(v, 0.62);
    const y = -(v * v);
    pos.push(x, y, -0.5, x, y, 0.5);
    uvs.push(0, v, 1, v);
    if (i < segs) {
      const r = i * 2;
      idx.push(r, r + 1, r + 2, r + 1, r + 3, r + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
})();

// Shared shader clock uniform driven every frame by BlunderView.update().
const shaderTime = { value: 0 };

/** Translucent depth-graded river/millpond water shader (replaces opaque cyan cubes). */
const blunderWaterMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: shaderTime },
  vertexShader: /* glsl */ `
    varying vec3 vLocal;
    varying vec3 vWorld;
    varying vec3 vNorm;
    void main() {
      vLocal = position;
      vNorm = normalize(normal);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec3 vLocal;
    varying vec3 vWorld;
    varying vec3 vNorm;
    void main() {
      float depth = clamp(0.5 - vLocal.y, 0.0, 1.0);
      vec3 shallow = vec3(0.17, 0.61, 0.69);
      vec3 deep = vec3(0.06, 0.17, 0.24);
      vec3 foamCol = vec3(0.86, 0.96, 0.98);
      vec3 col = mix(shallow, deep, smoothstep(0.0, 0.78, depth));

      float isTop = step(0.45, vNorm.y);
      // Animated surface ripples & sunlit glints on the top plane.
      float wA = sin(vWorld.x * 2.8 - uTime * 3.1 + sin(vWorld.z * 3.2 + uTime * 1.4));
      float wB = sin(vWorld.x * 5.2 - uTime * 4.4 - vWorld.z * 2.4);
      float glint = smoothstep(0.62, 0.96, 0.5 * wA + 0.5 * wB);
      float shoreFoam = smoothstep(0.32, 0.49, abs(vLocal.x)) * 0.65;
      float topLight = clamp(glint * 0.78 + shoreFoam, 0.0, 1.0);

      // Subtle underwater caustic ribbons & bright surface meniscus on the front cutaway.
      float meniscus = 1.0 - smoothstep(0.0, 0.09, depth);
      float caustic = smoothstep(0.55, 0.92, sin(vWorld.x * 3.4 - uTime * 2.2 + depth * 7.0)) * (1.0 - depth) * 0.25;
      float sideLight = clamp(meniscus * 0.85 + caustic, 0.0, 1.0);

      float light = mix(sideLight, topLight, isTop);
      vec3 finalCol = mix(col, foamCol, light);
      // Softly feather bank edges & bottom seam so water tucks naturally into sloped mossy ground without rigid box corners.
      float bankSoft = 1.0 - smoothstep(0.36, 0.5, abs(vLocal.x)) * (1.0 - isTop) * 0.45;
      float botSoft = 1.0 - smoothstep(0.72, 1.0, depth) * (1.0 - isTop) * 0.35;
      float alpha = mix(0.62 + 0.24 * depth + 0.12 * meniscus, 0.72 + 0.22 * topLight, isTop) * bankSoft * botSoft;
      gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.94));
      #include <colorspace_fragment>
    }
  `,
});

/** Scrolling whitewater rapids shader flowing smoothly downhill inside the Cedar Log Flume. */
const flumeRapidsMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: shaderTime },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vWorld;
    varying vec3 vNorm;
    void main() {
      vUv = uv;
      vNorm = normalize(normal);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv;
    varying vec3 vWorld;
    varying vec3 vNorm;
    void main() {
      float flow = vWorld.x * 1.45 - uTime * 7.5;
      float streakA = sin(flow * 2.1 + sin(vWorld.z * 5.0 + flow * 0.6));
      float streakB = sin(flow * 4.3 - vWorld.z * 6.2);
      float foam = smoothstep(0.45, 0.92, 0.55 * streakA + 0.45 * streakB);
      float edgeFoam = smoothstep(0.32, 0.49, abs(vUv.y - 0.5)) * 0.65;
      vec3 base = vec3(0.16, 0.64, 0.76);
      vec3 bright = vec3(0.88, 0.97, 0.99);
      float f = clamp(foam * 0.72 + edgeFoam * 0.55, 0.0, 1.0);
      vec3 col = mix(base, bright, f);
      gl_FragColor = vec4(col, 0.76 + 0.18 * f);
      #include <colorspace_fragment>
    }
  `,
});

/** Scrolling parabolic waterfall sheet shader for the broken flume chute gap. */
const waterfallShaderMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: { uTime: shaderTime },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      float scroll = vUv.y * 5.5 - uTime * 5.8;
      float sA = sin(scroll * 3.1 + sin(vUv.x * 11.0));
      float sB = sin(scroll * 5.7 - vUv.x * 16.0);
      float foam = smoothstep(0.2, 0.85, 0.55 * sA + 0.45 * sB);
      float edge = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
      float tip = smoothstep(0.0, 0.1, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
      vec3 col = mix(vec3(0.24, 0.74, 0.86), vec3(0.92, 0.98, 1.0), foam * 0.75 + (1.0 - vUv.y) * 0.2);
      gl_FragColor = vec4(col, edge * tip * (0.58 + 0.34 * foam));
      #include <colorspace_fragment>
    }
  `,
});

// Recessed basalt shelves and a pair of silver cascades. The fall is deliberately
// off centre so the marker on the playable spire always has dark rock behind it.
const fallsTime = { value: 0 };
function makeFallsMaterial(span: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: fallsTime, span: { value: span } },
    vertexShader: /* glsl */ `
      varying vec2 p;
      void main() {
        p = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 p;
      uniform float clock;
      uniform float span;
      float hash(float x) { return fract(sin(x*13.67)*1234.56); }
      void main() {
        float x = p.x;
        float y = p.y;
        vec3 rock = mix(vec3(.037,.063,.115),vec3(.21,.32,.38),y);
        for (int i=0;i<3;i++) {
          float k = float(i);
          float u = x*span/(38.+k*9.)+k*11.+y*(x-.5)*2.;
          float block = hash(floor(u));
          float ledge = .77 - .21*k + .14*block + abs(x-.5)*.28 + .035*sin(u*3.) + .05*sin(x*16.+k);
          vec3 facet = vec3(.042,.091,.135)*(.72+block*.7-.22*k);
          facet += vec3(.045,.047,.048)*step(.72,fract(u));
          if(y<ledge) rock = mix(facet,vec3(.22,.34,.39),min(.56,(ledge-y)*1.7));
        }
        float spread = .036 + .024*(1.-y) + .004*sin(24.*y + clock*3.);
        float d = min(abs(x-.275)/spread,abs(x-.355)/.012);
        float streak = hash(floor(x*span*.32));
        float foam = smoothstep(.55,.98,sin(y*28.+clock*5.+streak*9.));
        float water = 1.-smoothstep(.86,1.04,d+.14*streak);
        vec3 falls = mix(vec3(.085,.37,.45),vec3(.65,.89,.88),streak*.46+foam*.26);
        vec3 color = mix(rock,falls,water);
        float mist = .42*exp(-pow(abs(y-.61-.05*sin(x*11.+clock*.3))*9.,2.));
        color = mix(color,vec3(.23,.35,.39),mist);
        color = mix(color,vec3(.29,.46,.53),.45*(1.-smoothstep(.12,.63,y)));
        gl_FragColor = vec4(color,1.-smoothstep(.78,.99,y));
        #include <colorspace_fragment>
      }
    `,
  });
}
const bridgeFalls = makeFallsMaterial(blunder.bridge.x2 - blunder.bridge.x1);
const lookoutFalls = makeFallsMaterial(blunder.lookout.gorgeX2 - blunder.lookout.gorgeX1);

const chasmBackMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vec3 topCol = vec3(0.21, 0.19, 0.27);
      vec3 midCol = vec3(0.13, 0.12, 0.17);
      vec3 botCol = vec3(0.06, 0.05, 0.08);
      float strata = 0.022 * sin(vUv.y * 26.0 + sin(vUv.x * 7.0) * 1.4);
      vec3 col = vUv.y < 0.5
        ? mix(botCol, midCol, vUv.y * 2.0)
        : mix(midCol, topCol, (vUv.y - 0.5) * 2.0);
      float topFade = 1.0 - smoothstep(0.76, 1.0, vUv.y);
      gl_FragColor = vec4(col + strata, topFade * 0.94);
      #include <colorspace_fragment>
    }
  `,
});

/** Drifting autumn-slate wisps for canyon/gorge pit depth (soft feathered edges, zero hard top seam). */
const canyonMistMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: shaderTime },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      float vert = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.22, 0.94, vUv.y));
      float horiz = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
      float wispA = 0.5 + 0.5 * sin(vUv.x * 8.5 + uTime * 0.42 + vUv.y * 2.8);
      float wispB = 0.5 + 0.5 * sin(vUv.x * 14.0 - uTime * 0.31 + 1.9);
      float alpha = vert * horiz * (0.35 + 0.65 * (wispA * 0.6 + wispB * 0.4)) * 0.34;
      gl_FragColor = vec4(vec3(0.50, 0.48, 0.62), alpha);
      #include <colorspace_fragment>
    }
  `,
});

// Shared special materials
const sparkMat = new THREE.MeshToonMaterial({ color: 0xfff599, emissive: 0xffe45e, emissiveIntensity: 0.95 });
const honeyMat = new THREE.MeshToonMaterial({ color: 0xe6a825, emissive: 0xb06608, emissiveIntensity: 0.28 });
const windowGlowMat = new THREE.MeshToonMaterial({ color: 0xffd26a, emissive: 0xd9841e, emissiveIntensity: 0.48 });
const foamMat = new THREE.MeshBasicMaterial({ color: 0xeaf8fb, transparent: true, opacity: 0.82, depthWrite: false });
const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xfaffff, transparent: true, opacity: 0.98, depthWrite: false });
const boltGlowMat = new THREE.MeshBasicMaterial({ color: 0x7ef0ff, transparent: true, opacity: 0.48, depthWrite: false });
const rodArcCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff9c4, transparent: true, opacity: 0.96, depthWrite: false });
const rodArcGlowMat = new THREE.MeshBasicMaterial({ color: 0x4ef2d8, transparent: true, opacity: 0.52, depthWrite: false });
const rainMat = new THREE.MeshBasicMaterial({ color: 0xc2d4f0, transparent: true, opacity: 0.34, depthWrite: false });
const reticleCaughtMat = new THREE.MeshBasicMaterial({ color: 0x56f5d6, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthTest: false });
const reticleWarnMat = new THREE.MeshBasicMaterial({ color: 0xff4b4b, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false });
const reticleGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthTest: false });
const shockwaveMat = new THREE.MeshBasicMaterial({ color: 0xaef6ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
const smokeMat = new THREE.MeshBasicMaterial({ color: 0x8e92a6, transparent: true, opacity: 0.42, depthWrite: false });
const crackGlowMat = new THREE.MeshBasicMaterial({ color: 0xff6230, transparent: true, opacity: 0.92, depthWrite: false });
const splashDebrisMat = new THREE.MeshBasicMaterial({ color: 0x7fdcf0, transparent: true, opacity: 0.85, depthWrite: false });

// Sculpted anvil supercell materials (transparent-capable for smooth approach/shatter fade).
const cellBaseMat = new THREE.MeshToonMaterial({ color: 0x2a2e4c, emissive: 0x15182d, emissiveIntensity: 0.42, transparent: true, opacity: 1 });
const cellMidMat = new THREE.MeshToonMaterial({ color: 0x44456e, emissive: 0x222042, emissiveIntensity: 0.32, transparent: true, opacity: 1 });
const cellCrownMat = new THREE.MeshToonMaterial({ color: 0x676291, emissive: 0x2f2854, emissiveIntensity: 0.24, transparent: true, opacity: 1 });
const cellRimMat = new THREE.MeshToonMaterial({ color: 0x998cc0, emissive: 0x45356e, emissiveIntensity: 0.2, transparent: true, opacity: 1 });
const cellGlowMat = new THREE.MeshToonMaterial({ color: 0x446894, emissive: 0x62d8ff, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });

// Unified Autumn-Storm Timber Reserve palette (harmonized with AUTUMN_STORM_TERRAIN in themes.ts).
const CREAM = 0xdccfba;
const WHITE = 0xe5dccb;
const SIGNAL_RED = 0xa83834;
const DEEP_RED = 0x752624;
const HAZARD_YEL = 0xe5a928;
const INK = 0x1e1c28;
const TEAL_IRON = 0x354d62;
const OAK_LIGHT = 0xbf864b;
const OAK_MID = 0x945e30;
const OAK_DARK = 0x613c20;
const CEDAR = 0xa85f32;
const WOOD_GRAIN = 0xd9ba8c;
const WOOD_HEART = 0x966638;
const ROPE_CREAM = 0xdccaa4;
const PINE_TEAL = 0x2d4b73;
const PINE_LIGHT = 0x3b5e8a;
const COPPER = 0xc97b42;
const INSULATOR = 0x5ba8ba;
const STONE_LIGHT = 0x827d87;
const STONE_MID = 0x5d5a6b;
const STONE_DARK = 0x3b384a;
const MOSS = 0x8c7238;
const LEAF_GOLD = 0xd98e2b;
const LEAF_RUST = 0xc24c2a;
const APPLE_RED = 0xc43a3a;
const STRAW = 0xdcb860;

function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}

/** Real 3D toon primitive with optional inverted-hull outline and shadow casting. */
function solid(
  parent: THREE.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle = 0,
  geo: THREE.BufferGeometry = cube,
  outlineSize: number | false = 0.02,
  castShadow = true,
) {
  const m = part(geo, color, { outline: outlineSize, castShadow });
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.rotation.z = angle;
  parent.add(m);
  return m;
}

/** Un-outlined detail trim / rail / slat (keeps thin stretched bars clean and draw calls light). */
function detail(
  parent: THREE.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle = 0,
  geo: THREE.BufferGeometry = cube,
) {
  return solid(parent, color, x, y, z, w, h, d, angle, geo, false, false);
}

function beam(
  parent: THREE.Object3D,
  color: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z: number,
  thickness: number,
  geo: THREE.BufferGeometry = cube,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  if (geo === ropeCyl) {
    return detail(parent, color, (x1 + x2) * 0.5, (y1 + y2) * 0.5, z, thickness, len + 2, thickness, ang - Math.PI / 2, ropeCyl);
  }
  return detail(parent, color, (x1 + x2) * 0.5, (y1 + y2) * 0.5, z, len, thickness, thickness, ang);
}

// All paddles rotate as one. Reuse the baked geometry across checkpoints.
let wheelTemplate: THREE.Group | undefined;
function millWheel() {
  if (!wheelTemplate) {
    const wheel = new THREE.Group();
    detail(wheel, OAK_MID, 0, 0, 0, 86, 86, 1, 0, ringGeo);
    detail(wheel, COPPER, 0, 0, 4, 80, 80, 1, 0, ringGeo);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const arm = group(wheel);
      arm.rotation.z = a;
      detail(arm, OAK_LIGHT, 0, 39, 6, 8, 78, 8);
      detail(arm, CEDAR, 0, 85, 0, 31, 11, 32);
      detail(arm, TEAL_IRON, 0, 75, 11, 6, 6, 5, 0, sphere);
    }
    detail(wheel, TEAL_IRON, 0, 0, 11, 36, 14, 36, 0, cyl).rotation.x = Math.PI / 2;
    detail(wheel, COPPER, 0, 0, 20, 20, 6, 20, 0, cyl).rotation.x = Math.PI / 2;
    wheelTemplate = bakeStatic(wheel, Infinity);
  }
  return wheelTemplate.clone();
}

/** Weathered ochre/ink hazard stripe plank so strike targets read physically in the world. */
function stripedPad(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, stripes = 5) {
  const g = group(parent, x, y, z);
  detail(g, OAK_DARK, 0, -h * 0.5 - 1.5, 0, w + 4, 3, d + 4);
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    detail(g, i % 2 === 0 ? HAZARD_YEL : INK, -w * 0.5 + (i + 0.5) * sw, 0, 0, sw + 0.3, h, d);
  }
  return g;
}

/** Shared soft contact shadow decal scaled in pixel space and pitched along slopeAngle. */
function addShadow(parent: THREE.Object3D, x: number, y: number, z: number, rx: number, rz: number, slopeAngle = 0) {
  const s = makeContactShadow(1, 0.42);
  s.position.set(x, y + 1.5, z);
  s.rotation.set(-Math.PI / 2, 0, slopeAngle, 'ZYX');
  s.scale.set(rx, rz, 1);
  parent.add(s);
  return s;
}

/** Tuck mossy autumn stones & leaf clumps around a structure base so it blends naturally into the hillside. */
function addBaseDressing(parent: THREE.Object3D, halfW: number, zBack = -12, seed = 1) {
  for (const s of [-1, 1] as const) {
    const rx = s * (halfW + 10 + (seed % 3) * 4);
    solid(parent, s < 0 ? STONE_MID : STONE_LIGHT, rx, 6, zBack + 16, 22, 14, 18, s * 0.16, rockGeo, 0.015, false);
    detail(parent, MOSS, rx, 12, zBack + 17, 15, 5, 14, s * 0.1, sphere);
    detail(parent, s < 0 ? LEAF_GOLD : LEAF_RUST, rx - s * 10, 4, zBack + 24, 16, 8, 12, 0, sphere);
  }
}

/** Small reed/cattail cluster flanking creeks and the flume plunge pool. */
function addReedCluster(parent: THREE.Object3D, x: number, y: number, z: number, scale = 1) {
  const g = group(parent, x, y, z);
  for (let i = 0; i < 4; i++) {
    const h = (26 + (i % 3) * 10) * scale;
    detail(g, i % 2 ? MOSS : 0x6f6838, (i - 1.5) * 6 * scale, h * 0.5, (i % 2 ? 4 : -4), 3.2 * scale, h, 3.2 * scale, (i - 1.5) * 0.14, cone);
  }
  detail(g, OAK_DARK, 3 * scale, 34 * scale, 2, 5.5 * scale, 11 * scale, 5.5 * scale, -0.08, cyl);
}

/** Pitched gable roof with overhanging eaves, fascia trim, and tucked gable fill. */
function addGableRoof(
  parent: THREE.Object3D,
  roofColor: number,
  trimColor: number,
  yTop: number,
  width: number,
  depth: number,
  rise: number,
) {
  const half = width * 0.5 + 10;
  const slopeLen = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  const gable = detail(parent, CREAM, 0, yTop + 2, 0, width * 0.56, rise * 0.78, depth - 6, Math.PI / 4, cube);
  gable.position.set(0, yTop + 2, 0);
  for (const s of [-1, 1] as const) {
    solid(parent, roofColor, s * half * 0.5, yTop + rise * 0.52, 0, slopeLen + 6, 10, depth + 16, -s * ang, cube, 0.015, true);
    detail(parent, trimColor, s * half * 0.5, yTop + rise * 0.52 - 5, depth * 0.5 + 8, slopeLen + 6, 4, 4, -s * ang);
  }
  detail(parent, trimColor, 0, yTop + rise + 4, 0, 12, 8, depth + 18);
}

/** Multi-segment jagged lightning bolt (outer glow + crisp white core) regenerated cleanly on strike. */
function makeBoltRig(
  parent: THREE.Object3D,
  segs: number,
  z: number,
  coreMat: THREE.Material = boltCoreMat,
  glowMat: THREE.Material = boltGlowMat,
) {
  const g = group(parent, 0, 0, z);
  const items = Array.from({ length: segs }, () => {
    const glow = new THREE.Mesh(cube, glowMat);
    const core = new THREE.Mesh(cube, coreMat);
    g.add(glow, core);
    return { glow, core };
  });
  const forks = Array.from({ length: 2 }, () => {
    const glow = new THREE.Mesh(cube, glowMat);
    const core = new THREE.Mesh(cube, coreMat);
    g.add(glow, core);
    return { glow, core };
  });
  g.visible = false;
  return {
    group: g,
    update(ax: number, ay: number, bx: number, by: number, width: number, seed: number, forkScale = 1) {
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      let px = ax;
      let py = ay;
      for (let i = 0; i < items.length; i++) {
        const u = (i + 1) / items.length;
        const j = i === items.length - 1 ? 0 : Math.sin(seed * 19.3 + i * 4.7) * Math.min(34, len * 0.14) * forkScale;
        const qx = ax + dx * u + nx * j;
        const qy = ay + dy * u + ny * j;
        const sl = Math.hypot(qx - px, qy - py);
        const ang = Math.atan2(qy - py, qx - px);
        const mx = (px + qx) * 0.5;
        const my = (py + qy) * 0.5;
        const taper = 1 - u * 0.25;
        items[i].core.position.set(mx, my, 0.5);
        items[i].core.rotation.z = ang;
        items[i].core.scale.set(sl + 4, Math.max(2.2, width * 0.48 * taper), 3);
        items[i].glow.position.set(mx, my, 0);
        items[i].glow.rotation.z = ang;
        items[i].glow.scale.set(sl + 8, Math.max(6, width * 1.55 * taper), 3);
        if (i === 1 || i === 3) {
          const fk = forks[i === 1 ? 0 : 1];
          const showFork = forkScale > 0.35;
          fk.core.visible = fk.glow.visible = showFork;
          if (showFork) {
            const side = i === 1 ? 1 : -1;
            const fx = qx + (dx * 0.16 + nx * side * 42 * forkScale);
            const fy = qy + (dy * 0.16 + ny * side * 42 * forkScale);
            const fl = Math.hypot(fx - qx, fy - qy);
            const fa = Math.atan2(fy - qy, fx - qx);
            fk.core.position.set((qx + fx) * 0.5, (qy + fy) * 0.5, 0.4);
            fk.core.rotation.z = fa;
            fk.core.scale.set(fl, Math.max(1.8, width * 0.3), 2.5);
            fk.glow.position.set((qx + fx) * 0.5, (qy + fy) * 0.5, 0);
            fk.glow.rotation.z = fa;
            fk.glow.scale.set(fl + 4, Math.max(4.5, width * 1.0), 2.5);
          }
        }
        px = qx;
        py = qy;
      }
    },
  };
}

/** Place a mullioned glowing window frame. */
function addWindow(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, trimColor = TEAL_IRON) {
  detail(parent, trimColor, x, y, z, w + 6, h + 6, 3);
  const pane = new THREE.Mesh(cube, windowGlowMat);
  pane.position.set(x, y, z + 1.2);
  pane.scale.set(w, h, 2.2);
  parent.add(pane);
  detail(parent, trimColor, x, y, z + 2.8, 3, h + 2, 2);
  detail(parent, trimColor, x, y, z + 2.8, w + 2, 3, 2);
}

/**
 * Build a rich layered gorge interior inside any Mt. Blunder pit:
 * - Vertically shaded dark cavern back wall (strictly tucked below the cliff rim sightline)
 * - Stepped jagged rocky cliff ribs framing both vertical walls
 * - Overhanging rim-shoulder boulders & dangling roots breaking the 90° cutaway lips
 * - Animated GLSL drifting canyon mist strata
 */
function fillCanyonDepth(
  parent: THREE.Object3D,
  x1: number,
  x2: number,
  topY: number,
  floorY: number,
  kind: 'creek' | 'bridge' | 'flume' | 'lookout',
) {
  const span = x2 - x1;
  const midX = (x1 + x2) * 0.5;
  // Keep cavern back wall cleanly below camera sightline (camera looks slightly down across topY).
  const pitH = Math.max(70, floorY - topY - 48);
  const floor3D = -floorY;
  const top3D = -topY;

  // 1. Dark vertically shaded gorge backdrop tucked inside BACK_Z (-280 px).
  const wallMat = kind === 'bridge' ? bridgeFalls : kind === 'lookout' ? lookoutFalls : chasmBackMat;
  const backWall = new THREE.Mesh(planeGeo, wallMat);
  backWall.position.set(midX, floor3D + pitH * 0.5, -210);
  backWall.scale.set(span + 12, pitH, 1);
  parent.add(backWall);

  // 2. Stepped jagged rocky cliff ribs hugging both vertical walls at two depths.
  const tiers = Math.max(2, Math.min(5, Math.floor(pitH / 88)));
  for (const side of [-1, 1] as const) {
    const wallX = side < 0 ? x1 : x2;
    for (let t = 0; t < tiers; t++) {
      const frac = (t + 0.5) / tiers;
      const ry = floor3D + frac * (pitH - 12);
      const rw = 44 + ((t * 17 + (side > 0 ? 9 : 0)) % 30) + (1 - frac) * 26;
      const rh = 78 + (t % 2) * 32;
      detail(parent, t % 2 ? STONE_DARK : STONE_MID, wallX - side * (rw * 0.28), ry, -125 - (t % 2) * 32, rw, rh, 64, side * 0.14, rockGeo);
      if (t % 2 === 0) {
        detail(parent, STONE_MID, wallX - side * (rw * 0.18), ry - 12, -48, rw * 0.72, rh * 0.72, 42, -side * 0.12, rockGeo);
      }
    }
    // Overhanging rim-shoulder boulders breaking the harsh 90° terrain cutaway edge!
    solid(parent, STONE_MID, wallX + side * 8, top3D - 10, 68, 34, 24, 28, side * 0.18, rockGeo, 0.015, false);
    solid(parent, STONE_DARK, wallX + side * 4, top3D - 42, 58, 28, 32, 24, -side * 0.15, rockGeo, 0.014, false);
    detail(parent, MOSS, wallX + side * 12, top3D + 2, 70, 22, 8, 20, 0, sphere);
    // Exposed gnarled root dangling beneath the upper cliff lip.
    detail(parent, OAK_DARK, wallX - side * 14, top3D - 36, -34, 7, 52, 7, side * 0.22, trunkGeo);
  }

  // 3. Rocky gorge floor boulders & mid-span terraced crag buttresses so wide gorges never look flat!
  const rockCount = Math.max(3, Math.floor(span / 95));
  for (let i = 0; i < rockCount; i++) {
    const rx = x1 + ((i + 0.5) / rockCount) * span + Math.sin(i * 2.7) * 14;
    const rw = 58 + (i % 3) * 28;
    const rh = (kind === 'lookout' || kind === 'bridge' ? 110 : 48) + ((i * 5) % 3) * 48;
    detail(parent, i % 2 ? STONE_DARK : STONE_MID, rx, floor3D + rh * 0.42, -165 - (i % 2) * 24, rw, rh, 56, i % 2 ? 0.1 : -0.09, rockGeo);
    detail(parent, STONE_MID, rx + (i % 2 ? 12 : -12), floor3D + 16, -46 + (i % 3) * 28, 36, 22, 32, 0.15, rockGeo);
  }

  // 4. Two layered animated GLSL canyon mist planes.
  if (kind !== 'creek') {
    const mistH = Math.min(pitH * 0.78, 240);
    const backMist = new THREE.Mesh(planeGeo, canyonMistMat);
    backMist.position.set(midX, floor3D + mistH * 0.48, -110);
    backMist.scale.set(span + 16, mistH, 1);
    const frontMist = new THREE.Mesh(planeGeo, canyonMistMat);
    frontMist.position.set(midX, floor3D + mistH * 0.34, -26);
    frontMist.scale.set(span + 8, mistH * 0.72, 1);
    parent.add(backMist, frontMist);
  }

  // 5. Pit-specific storytelling debris so every chasm feels distinct.
  if (kind === 'bridge') {
    // Deep canyon pines & distant crag peaks inside the gorge (no stray floating beam near East Tower).
    for (const px of [x1 + span * 0.24, x1 + span * 0.76]) {
      detail(parent, OAK_DARK, px, floor3D + 44, -145, 10, 88, 10, 0.08, trunkGeo);
      detail(parent, PINE_TEAL, px, floor3D + 92, -145, 58, 72, 48, 0.08, cone);
    }
  } else if (kind === 'flume') {
    // Smashed trestle timber beams jutting out from the rocky creek bed below the broken flume!
    detail(parent, OAK_DARK, midX - 24, floor3D + 24, -14, 68, 9, 10, 0.42);
    detail(parent, OAK_MID, midX + 26, floor3D + 20, 12, 58, 8, 9, -0.32);
    // Frothy creek rapids pool tucked organically inside the sloped gully banks catching the waterfall!
    const pool = new THREE.Mesh(trapezoidWaterGeo, blunderWaterMat);
    pool.position.set(midX, floor3D + 22, -4);
    pool.scale.set(span - 8, 42, 148);
    pool.renderOrder = 2;
    parent.add(pool);
    for (const side of [-1, 1] as const) {
      solid(parent, STONE_MID, midX + side * (span * 0.44), floor3D + 30, 56, 34, 24, 28, side * 0.22, rockGeo, 0.015, false);
      detail(parent, MOSS, midX + side * (span * 0.44), floor3D + 40, 56, 20, 7, 18, 0, sphere);
    }
  } else if (kind === 'lookout') {
    // Central layered gorge ridges + dead windswept pine snags jutting from the cliff walls.
    detail(parent, STONE_DARK, midX - 55, floor3D + pitH * 0.48, -180, 145, pitH * 0.72, 48, 0.06, rockGeo);
    detail(parent, STONE_MID, midX + 62, floor3D + pitH * 0.38, -172, 130, pitH * 0.58, 46, -0.08, rockGeo);
    detail(parent, OAK_DARK, x1 + 36, top3D - 110, -44, 9, 76, 9, -0.95, trunkGeo);
    detail(parent, OAK_DARK, x2 - 38, top3D - 145, -52, 10, 84, 10, 0.85, trunkGeo);
    detail(parent, SIGNAL_RED, midX + 18, floor3D + 16, -24, 42, 8, 18, 0.22);
  }
}

/**
 * 3D view for Mt. Blunder's 5-Act set-piece director (BlunderRun).
 * All geometries & special shaders are module-shared for zero GPU leaks across restarts.
 */
export class BlunderView {
  private reducedMotion = false;
  private root = new THREE.Group();
  private run?: BlunderRun;
  private generation = -1;
  private moves: ((b: BlunderRun, t: number, alpha: number) => void)[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.scale.setScalar(1 / 40);
    scene.add(this.root);
  }

  private build(sim: Sim, b: BlunderRun) {
    const root = this.root;
    const moves = this.moves;

    // =========================================================================
    // ACT 1A: RANGER APIARY YARD (harmonized autumn palette + hillside dressing)
    // =========================================================================
    const standX = blunder.apiary.standX;
    const standSlope = -Math.atan(sim.slopeAt(standX));
    const stand = group(root, standX, -sim.heightAt(standX), -44);
    solid(stand, STONE_MID, 0, -8, 0, 128, 22, 48, standSlope, cube, 0.015);
    addShadow(stand, 0, 0, 8, 134, 52, standSlope);
    addBaseDressing(stand, 60, -8, 1);
    for (let i = 0; i < 2; i++) {
      const ox = (i - 0.5) * 44;
      solid(stand, CREAM, ox, 24, 0, 32, 46, 28, 0, cube, 0.018);
      solid(stand, TEAL_IRON, ox, 50, 0, 38, 7, 34, 0, cube, 0.014);
      for (const hy of [16, 27, 38]) detail(stand, OAK_DARK, ox, hy, 15, 22, 3, 2);
      detail(stand, honeyMat.color.getHex(), ox + (i ? -4 : 5), 22, 16, 6, 8, 2);
    }
    for (const px of [-54, 54]) {
      solid(stand, OAK_DARK, px, 46, 6, 8, 92, 8, 0, cube, 0.016);
      beam(stand, OAK_MID, px, 72, px * 0.72, 92, 6, 5);
    }
    for (let i = 0; i < 6; i++) {
      const col = i % 2 === 0 ? SIGNAL_RED : WHITE;
      detail(stand, col, -45 + i * 18, 96, 8, 18.4, 10, 44, -0.06);
      detail(stand, col, -45 + i * 18, 88, 28, 16, 11, 5, 0, sphere);
    }
    solid(stand, STONE_LIGHT, -68, 12, 10, 14, 24, 14, 0, cyl, 0.016);
    detail(stand, COPPER, -68, 27, 10, 10, 10, 10, 0, cone);
    const apiaryDrip = new THREE.Mesh(sphere, honeyMat);
    apiaryDrip.scale.set(7, 11, 7);
    apiaryDrip.position.set(16, 80, 22);
    stand.add(apiaryDrip);
    moves.push((_r, t) => {
      const cycle = (t * 0.9) % 1;
      apiaryDrip.position.y = 82 - cycle * 44;
      apiaryDrip.scale.set(6.5 + cycle * 2, 10.5 - cycle * 3, 6.5);
    });

    // Destructible Weathered Cedar Split-Rail Apiary Fence + perched honey pot
    const fenceX = blunder.apiary.fenceX;
    const fence = group(root, fenceX, -sim.heightAt(fenceX), 0);
    // Three sturdy bark-brown timber posts with beveled caps
    for (const [px, hVar, tilt] of [
      [-28, 46, 0.05],
      [0, 44, -0.04],
      [28, 48, -0.06],
    ] as const) {
      solid(fence, OAK_DARK, px, hVar * 0.5, 0, 8, hVar, 8, tilt, cyl, 0.015);
      detail(fence, OAK_MID, px, hVar + 2, 0, 9.5, 4, 9.5, tilt, cyl);
    }
    // Two hand-split cedar cross-rails & a rustic diagonal brace
    solid(fence, OAK_MID, 0, 33, 2, 68, 6.5, 5, 0.025, cube, 0.012);
    solid(fence, OAK_LIGHT, 0, 16, 2, 68, 6.5, 5, -0.02, cube, 0.012);
    detail(fence, OAK_DARK, -14, 24, -1, 30, 5, 4, 0.58);
    // Tiny golden honey pot balanced atop the right fence post (flies away when smashed!)
    const postPot = new THREE.Mesh(sphere, honeyMat);
    postPot.position.set(28, 55, 0);
    postPot.scale.set(9.5, 10, 9.5);
    fence.add(postPot);
    detail(fence, OAK_MID, 28, 61, 0, 8, 3, 8, 0, cyl);
    addShadow(fence, 0, 0, 2, 74, 22, -Math.atan(sim.slopeAt(fenceX)));
    moves.push((r) => {
      fence.visible = r.apiaryFenceBrokenAt < 0;
    });

    // Destructible Honey Shed (weathered barn-rust gable, stone plinth, mullioned amber window, jars)
    const shedX = blunder.apiary.shedX;
    const shedSlope = -Math.atan(sim.slopeAt(shedX));
    const shed = group(root, shedX, -sim.heightAt(shedX), -22);
    solid(shed, STONE_MID, 0, -14, 0, 108, 32, 64, shedSlope, cube, 0.015);
    addShadow(shed, 0, 0, 18, 128, 52, shedSlope);
    addBaseDressing(shed, 54, -2, 2);
    solid(shed, CREAM, 0, 40, 0, 96, 78, 54, 0, cube, 0.018);
    for (const sx of [-48, 48]) detail(shed, OAK_MID, sx, 40, 27, 6, 78, 5);
    addGableRoof(shed, 0x246565, 0x173846, 78, 102, 56, 36);
    // A striped market awning and a bee-shaped gilded trade sign.
    for (let i = 0; i < 7; i++) {
      const color = i % 2 ? CREAM : HAZARD_YEL;
      detail(shed, color, (i - 3) * 14, 73, 39, 14, 5, 28).rotation.x = 0.29;
      detail(shed, color, (i - 3) * 14, 68, 51, 14, 12, 5, 0, sphere);
    }
    const bee = group(shed, 0, 94, 37);
    for (const side of [-1, 1]) detail(bee, WHITE, side * 8, 8, 0, 14, 21, 6, -side * 0.6, sphere);
    detail(bee, INK, 0, 0, 2, 38, 23, 10, 0, sphere);
    for (const x of [-7, 5]) detail(bee, HAZARD_YEL, x, 0, 5, 8, 21, 7, 0, sphere);
    detail(bee, WHITE, 13, 2, 7, 4, 4, 4, 0, sphere);
    detail(shed, OAK_DARK, -24, 3, 30, 32, 6, 12);
    detail(shed, TEAL_IRON, -24, 28, 28, 24, 48, 4);
    detail(shed, OAK_LIGHT, -17, 26, 31, 4, 4, 3, 0, sphere);
    addWindow(shed, 20, 48, 27, 28, 22, OAK_DARK);
    detail(shed, OAK_MID, 20, 32, 31, 42, 4, 10);
    for (let i = 0; i < 3; i++) {
      const jar = new THREE.Mesh(cyl, honeyMat);
      jar.position.set(8 + i * 12, 39, 32);
      jar.scale.set(8, 12, 8);
      shed.add(jar);
      detail(shed, SIGNAL_RED, 8 + i * 12, 46, 32, 9, 3, 9, 0, cyl);
    }
    const shedRuins = group(root, shedX, -sim.heightAt(shedX), -22);
    solid(shedRuins, OAK_MID, -26, 8, 0, 28, 14, 38, -0.35, cube, 0.018);
    solid(shedRuins, SIGNAL_RED, 22, 10, 4, 48, 10, 42, 0.25, cube, 0.018);
    const honeyPuddle = new THREE.Mesh(discGeo, honeyMat);
    honeyPuddle.rotation.x = -Math.PI / 2;
    honeyPuddle.position.set(4, 2, 14);
    honeyPuddle.scale.set(82, 44, 1);
    shedRuins.add(honeyPuddle);
    shedRuins.visible = false;
    moves.push((r) => {
      shed.visible = r.honeyShedBrokenAt < 0;
      shedRuins.visible = r.honeyShedBrokenAt >= 0;
    });

    // =========================================================================
    // ACT 1B: RUNAWAY HONEY BARREL, ORCHARD CRATES, LOW PINE ARCH & CREEK RAPIDS
    // =========================================================================
    const chockX = blunder.barrel.startX + 24;
    const chock = stripedPad(root, chockX, -sim.heightAt(chockX) + 9, 4, 28, 18, 24, 4);
    moves.push((r) => {
      chock.visible = r.barrelChockBrokenAt < 0;
    });

    const barrelGrp = group(root, blunder.barrel.startX, -sim.heightAt(blunder.barrel.startX) + 24, 0);
    const barrelSpin = group(barrelGrp, 0, 0, 0);
    buildHoneyBarrelMesh(barrelSpin, TEAL_IRON);
    const barrelShadow = addShadow(root, blunder.barrel.startX, -sim.heightAt(blunder.barrel.startX), 0, 56, 34);
    moves.push((r, t, alpha) => {
      const intact = r.barrelBrokenAt < 0;
      barrelGrp.visible = intact;
      const bx = THREE.MathUtils.lerp(r.previousBarrelX, r.barrelX, alpha);
      const overCreek = bx > blunder.barrel.creek.x1 - 8 && bx < blunder.barrel.creek.x2 + 8;
      barrelShadow.visible = intact && !overCreek;
      if (!intact) return;
      const by = THREE.MathUtils.lerp(r.previousBarrelY, r.barrelY, alpha);
      const ang = THREE.MathUtils.lerp(r.previousBarrelAngle, r.barrelAngle, alpha);
      const idleRock = r.barrelChockBrokenAt < 0 ? Math.sin(t * 4.5) * 0.1 : 0;
      barrelGrp.position.set(bx, -by, 0);
      barrelSpin.rotation.z = -(ang + idleRock);
      barrelShadow.position.set(bx, -sim.heightAt(bx) + 1.5, 0);
    });

    const ofX = blunder.barrel.fenceX;
    const oFence = group(root, ofX, -sim.heightAt(ofX), 0);
    for (let i = -1; i <= 1; i++) solid(oFence, OAK_MID, i * 18, 22, 0, 8, 44, 8, 0, cube, 0.016);
    detail(oFence, CREAM, 0, 30, 5, 52, 7, 4);
    detail(oFence, SIGNAL_RED, 0, 16, 5, 52, 7, 4);
    addShadow(oFence, 0, 0, 2, 62, 20, -Math.atan(sim.slopeAt(ofX)));
    moves.push((r) => {
      oFence.visible = r.orchardFenceBrokenAt < 0;
    });

    const crX = blunder.barrel.cratesX;
    const oCrates = group(root, crX, -sim.heightAt(crX), 0);
    addShadow(oCrates, 0, 0, 4, 72, 34, -Math.atan(sim.slopeAt(crX)));
    for (const cx of [-16, 16]) {
      solid(oCrates, OAK_LIGHT, cx, 14, 0, 27, 26, 26, 0, cube, 0.018);
      for (const sx of [-11, 11]) detail(oCrates, OAK_DARK, cx + sx, 14, 14, 4, 26, 2);
      detail(oCrates, OAK_DARK, cx, 14, 14, 24, 3.5, 2);
    }
    for (let i = 0; i < 5; i++) detail(oCrates, APPLE_RED, -20 + i * 10, 31 + (i % 2) * 3, 4, 10, 10, 10, 0, sphere);
    // Charming autumn scarecrow behind the apple crates
    detail(oCrates, OAK_MID, 0, 46, -12, 7, 74, 7);
    detail(oCrates, OAK_MID, 0, 58, -12, 54, 6, 6);
    solid(oCrates, SIGNAL_RED, 0, 52, -12, 24, 26, 12, 0, cube, 0.018);
    detail(oCrates, STRAW, -28, 58, -12, 10, 8, 8, 0.3, cone);
    detail(oCrates, STRAW, 28, 58, -12, 10, 8, 8, -0.3, cone);
    solid(oCrates, STRAW, 0, 74, -12, 22, 22, 20, 0, sphere, 0.02);
    solid(oCrates, OAK_DARK, 0, 84, -12, 32, 6, 30, 0.08, cyl, 0.015);
    solid(oCrates, OAK_DARK, 0, 92, -12, 18, 12, 18, 0.08, cyl, 0.015);
    moves.push((r) => {
      oCrates.visible = r.orchardCratesBrokenAt < 0;
    });

    // Unmistakable Low Overhanging Splintered Pine Arch (set at Gary's head height atop the grounded barrel!)
    const pineX = blunder.barrel.pineX;
    const oPine = group(root, pineX, -sim.heightAt(pineX), 0);
    addShadow(oPine, 0, 0, 4, 96, 38, -Math.atan(sim.slopeAt(pineX)));
    // Broken stump rooted behind the lane so the barrel rolls cleanly below while the low bough overhangs head height!
    solid(oPine, OAK_DARK, 28, 42, -22, 22, 86, 22, 0.08, trunkGeo, 0.02);
    solid(oPine, STONE_MID, 38, 10, -18, 28, 18, 24, 0.14, rockGeo, 0.015, false);
    const pineArch = group(oPine, 24, 78, -16);
    // Cracked horizontal-leaning main trunk arching straight across Gary's head lane (z = 0)!
    solid(pineArch, OAK_MID, -26, 8, 16, 86, 18, 18, -0.14, trunkGeo, 0.02);
    // Exposed pale wood splinters at the snapped elbow
    detail(pineArch, WOOD_GRAIN, 12, 4, 16, 16, 14, 14, 0.25);
    // Bold weathered hazard clearance board & dangling flags hanging right at Gary's head height!
    stripedPad(pineArch, -24, 2, 22, 56, 15, 16, 5);
    const pineFlagL = detail(pineArch, SIGNAL_RED, -42, -14, 22, 11, 18, 3);
    const pineFlagR = detail(pineArch, HAZARD_YEL, -8, -14, 22, 11, 18, 3);
    // Autumn steel-blue pine foliage tiers crowning above the arch (matching Mt. Blunder's mountain pines!)
    for (const [bx, by, tw, th, col, rot] of [
      [-14, 34, 88, 52, PINE_TEAL, 0.12],
      [-28, 62, 68, 46, PINE_LIGHT, 0.05],
      [-38, 86, 46, 38, PINE_TEAL, -0.04],
    ] as const) {
      solid(pineArch, col, bx, by, 10, tw, th, tw * 0.85, rot, cone, 0.018);
    }
    moves.push((r, t) => {
      oPine.visible = r.orchardPineBrokenAt < 0;
      if (oPine.visible) {
        pineArch.rotation.z = Math.sin(t * 3.6) * 0.035;
        pineFlagL.rotation.z = Math.sin(t * 7.5) * 0.22;
        pineFlagR.rotation.z = Math.sin(t * 7.5 + 1.1) * 0.22;
      }
    });

    // Forest Creek Crossing: sunlit mountain stream sitting naturally near bank level (never a dark basement shaft!).
    const ck = blunder.barrel.creek;
    const ckSpan = ck.x2 - ck.x1;
    const ckMid = (ck.x1 + ck.x2) * 0.5;
    const ckDepth = Math.max(48, ck.floorY - ck.surfaceY);
    // Submerged riverbed cobbles & a sunken honey barrel visible through the translucent stream!
    for (let i = 0; i < 7; i++) {
      const sx = ck.x1 + 24 + (i / 6) * (ckSpan - 48);
      detail(root, i % 2 ? STONE_DARK : STONE_MID, sx, -ck.floorY + 12 + (i % 2) * 7, -28 + (i % 3) * 28, 28, 16, 26, i * 0.4, rockGeo);
    }
    const sunkBarrel = detail(root, OAK_DARK, ckMid + 10, -ck.floorY + 24, -18, 30, 32, 30, 0.42, cyl);
    sunkBarrel.rotation.x = Math.PI / 2;
    // Natural bank-side mossy boulders cradling both sloped creek lips so the stream never looks rectangular!
    for (const [bx, by, bz, bw, bh, rot] of [
      [ck.x1 + 4, -4322, 54, 34, 24, 0.22],
      [ck.x1 + 14, -4348, -48, 38, 26, -0.18],
      [ck.x2 - 4, -4340, 56, 36, 24, -0.2],
      [ck.x2 - 14, -4362, -46, 34, 24, 0.16],
    ] as const) {
      solid(root, STONE_MID, bx, by, bz, bw, bh, 30, rot, rockGeo, 0.015, false);
      detail(root, MOSS, bx, by + bh * 0.42, bz, bw * 0.65, 7, 20, rot * 0.5, sphere);
    }
    // Contoured trapezoidal water volume tucked cleanly inside the sloped U-shaped creek banks!
    const creekWater = new THREE.Mesh(trapezoidWaterGeo, blunderWaterMat);
    creekWater.position.set(ckMid, -ck.surfaceY - ckDepth * 0.5, -6);
    creekWater.scale.set(ckSpan - 6, ckDepth, 150);
    creekWater.renderOrder = 2;
    root.add(creekWater);
    // Bank reeds & driftwood flanking both creek lips.
    addReedCluster(root, ck.x1 - 18, -sim.heightAt(ck.x1 - 18), -26, 1.0);
    addReedCluster(root, ck.x2 + 22, -sim.heightAt(ck.x2 + 22), -22, 0.92);
    detail(root, OAK_DARK, ck.x1 + 8, -4324, -36, 38, 7, 8, -0.25);
    const creekFoams = Array.from({ length: 4 }, () => {
      const fm = new THREE.Mesh(sphere, foamMat);
      fm.scale.set(22, 4.5, 18);
      fm.renderOrder = 3;
      root.add(fm);
      return fm;
    });
    moves.push((_r, t) => {
      creekFoams.forEach((fm, i) => {
        const u = (t * 0.65 + i / creekFoams.length) % 1;
        fm.position.set(ck.x1 + 20 + u * (ckSpan - 40), -ck.surfaceY + 1.5 + Math.sin(t * 7 + i * 2) * 2.2, (i % 2 ? 22 : -18));
      });
    });

    const bumper = group(root, blunder.barrel.bumperX, -sim.heightAt(blunder.barrel.bumperX), 0);
    addShadow(bumper, 0, 0, 2, 54, 28);
    solid(bumper, STONE_LIGHT, 0, 22, 0, 44, 42, 38, 0.2, rockGeo, 0.022);
    detail(bumper, MOSS, -2, 38, 6, 28, 9, 24, 0.14, sphere);

    // =========================================================================
    // ACT 2A: PHYSICAL WALKABLE SEESAW CRAG (at z = 0 matching seesawBody 1:1!)
    // =========================================================================
    const ssX = blunder.seesaw.pivotX;
    const ssY = -sim.heightAt(ssX);
    const fulcrum = group(root, ssX, ssY, 0);
    addShadow(fulcrum, 0, 0, 2, 92, 42, -Math.atan(sim.slopeAt(ssX)));
    addBaseDressing(fulcrum, 38, -14, 3);
    // Heavy stone-cribbed timber fulcrum sitting solidly under the pivot
    solid(fulcrum, STONE_MID, 0, 8, -4, 62, 20, 44, 0, pyramid, 0.018);
    beam(fulcrum, OAK_DARK, -18, 2, 0, 22, 20, 7);
    beam(fulcrum, OAK_DARK, 18, 2, 0, 22, 20, 7);
    beam(fulcrum, OAK_DARK, -18, 2, 0, 22, -20, 7);
    beam(fulcrum, OAK_DARK, 18, 2, 0, 22, -20, 7);
    detail(fulcrum, TEAL_IRON, 0, 20, 22, 12, 12, 6, 0, cyl).rotation.x = Math.PI / 2;
    const ssPlank = group(root, ssX, ssY + 20, 0);
    solid(ssPlank, OAK_LIGHT, 0, 0, 0, blunder.seesaw.halfSpan * 2 + 12, 12, 36, 0, cube, 0.015);
    detail(ssPlank, OAK_MID, 0, 6.2, 0, blunder.seesaw.halfSpan * 2 + 8, 3, 30);
    for (const sx of [-blunder.seesaw.halfSpan, blunder.seesaw.halfSpan]) {
      detail(ssPlank, TEAL_IRON, sx, 0, 0, 9, 15, 38);
    }
    // Left launch end: subtle painted cream boot-launch chevron pad
    detail(ssPlank, CREAM, -blunder.seesaw.halfSpan * 0.62, 8.2, 0, 42, 3.5, 28);
    detail(ssPlank, SIGNAL_RED, -blunder.seesaw.halfSpan * 0.62, 10.4, 0, 20, 3, 18);
    // Right boulder drop end: weathered striped timber bullseye target (no sci-fi cyan ring!)
    const ssPad = stripedPad(ssPlank, blunder.seesaw.padX - ssX, 11, 0, 56, 11, 34, 5);
    const ssBullOuter = detail(ssPlank, SIGNAL_RED, blunder.seesaw.padX - ssX, 17.2, 0, 28, 2.5, 24, 0, cyl);
    const ssBullInner = detail(ssPlank, WHITE, blunder.seesaw.padX - ssX, 18.2, 0, 14, 2.5, 14, 0, cyl);
    moves.push((r, t, alpha) => {
      const ang = THREE.MathUtils.lerp(r.previousSeesawAngle, r.seesawAngle, alpha);
      ssPlank.rotation.z = -ang;
      const pulse = 1 + Math.sin(t * 5) * 0.05;
      ssBullOuter.scale.set(28 * pulse, 2.5, 24 * pulse);
      ssBullInner.scale.set(14 * pulse, 2.5, 14 * pulse);
      ssPad.position.y = 11;
    });

    // =========================================================================
    // ACT 2B: HERO MULTI-SLAT ROPE SUSPENSION BRIDGE + LAYERED CANYON DEPTH
    // =========================================================================
    const br = blunder.bridge;
    fillCanyonDepth(root, br.x1, br.x2, Math.min(br.leftY, br.rightY), br.floorY, 'bridge');

    // Stone cairn & fluttering ochre trail pennant marking the mid-canyon Earth spire anchor (replaces sci-fi ring!)
    const spireMarker = group(root, br.spireX, -br.spireTopY, -16);
    // A bright shelf outlines the actual landing width against the gorge.
    detail(spireMarker, STONE_LIGHT, 0, -5, -66, br.spireHalfW * 2, 13, 374);
    for (const side of [-1, 1]) {
      detail(spireMarker, STONE_MID, side * 39, -43, 109, 40, 85, 43, side * 0.14, rockGeo);
      detail(spireMarker, MOSS, side * 39, 0, 106, 25, 9, 31, 0, sphere);
    }
    solid(spireMarker, STONE_LIGHT, 0, 8, 0, 24, 16, 20, 0.1, rockGeo, 0.015, false);
    detail(spireMarker, OAK_DARK, 0, 32, 0, 5, 48, 5);
    const spireFlag = detail(spireMarker, HAZARD_YEL, 19, 48, 0, 24, 37, 5, -Math.PI / 2, cone);

    for (const [tx, ty, side] of [
      [br.leftTowerX, -br.leftY, -1],
      [br.rightTowerX, -br.rightY, 1],
    ] as const) {
      const tw = group(root, tx, ty, 0);
      // Heavy stacked stone & log cribbing anchoring tower to the cliff lip
      solid(tw, STONE_MID, 0, -10, 0, 52, 26, 78, 0, cube, 0.015);
      solid(tw, OAK_DARK, 0, 4, 0, 44, 10, 74, 0, cube, 0.014);
      addShadow(tw, 0, 0, 0, 62, 82);
      addBaseDressing(tw, 28, -22, side < 0 ? 4 : 5);
      for (const zp of [-26, 26]) {
        solid(tw, OAK_MID, 0, 78, zp, 15, 156, 15, 0, cube, 0.016);
      }
      // Timber X-bracing & crossbeam + cable saddle cap
      beam(tw, OAK_LIGHT, -4, 24, 4, 90, 28, 5.5);
      beam(tw, OAK_LIGHT, 4, 24, -4, 90, 28, 5.5);
      beam(tw, OAK_DARK, -4, 90, 4, 140, -28, 5.5);
      solid(tw, OAK_DARK, 0, 146, 0, 28, 14, 78, 0, cube, 0.015);
      solid(tw, TEAL_IRON, 0, 156, -24, 20, 8, 14, 0, cube, 0.014);
      solid(tw, TEAL_IRON, 0, 156, 24, 20, 8, 14, 0, cube, 0.014);
      solid(tw, SIGNAL_RED, 0, 166, 0, 34, 20, 84, 0, pyramid, 0.016);
      // Brass-capped lantern hanging toward the span.
      detail(tw, TEAL_IRON, -side * 15, 136, 34, 39, 5, 6);
      detail(tw, INK, -side * 32, 127, 34, 3, 18, 3);
      const lamp = new THREE.Mesh(cyl, windowGlowMat);
      lamp.position.set(-side * 32, 112, 34);
      lamp.scale.set(14, 19, 14);
      tw.add(lamp);
      for (const y of [102, 122]) detail(tw, COPPER, -side * 32, y, 34, 18, 4, 18, 0, cyl);
      // Angled rear tie-back cables staked into a mossy deadman boulder
      const anchorX = side * 124;
      const anchorY = -sim.heightAt(tx + anchorX) - ty;
      const tieBack = beam(tw, ROPE_CREAM, 0, 148, anchorX, anchorY + 12, 24, 5, ropeCyl);
      const tieBackB = beam(tw, ROPE_CREAM, 0, 148, anchorX, anchorY + 12, -24, 5, ropeCyl);
      const tieBaseX = anchorX * 0.5;
      const tieBaseY = (148 + anchorY + 12) * 0.5;
      const tieBaseAng = Math.atan2(anchorY + 12 - 148, anchorX) - Math.PI / 2;
      const tieBaseLen = Math.hypot(anchorX, anchorY + 12 - 148) + 2;
      solid(tw, STONE_DARK, anchorX, anchorY + 10, 0, 36, 26, 48, 0.15, rockGeo, 0.02);
      detail(tw, MOSS, anchorX, anchorY + 20, 4, 22, 8, 22, 0, sphere);
      moves.push((r, t) => {
        const snappedAt = side > 0 ? r.eastAnchorSnappedAt : r.westAnchorSnappedAt;
        const aAge = snappedAt < 0 ? -1 : Math.max(0, (sim.now - snappedAt) / 1000);
        // Brief structural shudder when this tower's tie-back anchor snaps!
        const shudder = aAge >= 0 && aAge < 0.36 ? Math.sin(t * 58) * (1 - aAge / 0.36) * 0.045 : 0;
        tw.rotation.z = shudder;
        const showTie = aAge < 0 || aAge < 0.72;
        tieBack.visible = tieBackB.visible = showTie;
        if (!showTie) return;
        if (aAge < 0) {
          tieBack.position.set(tieBaseX, tieBaseY, 24);
          tieBackB.position.set(tieBaseX, tieBaseY, -24);
          tieBack.rotation.z = tieBackB.rotation.z = tieBaseAng;
          tieBack.scale.set(5, tieBaseLen, 5);
          tieBackB.scale.set(5, tieBaseLen, 5);
        } else {
          // Whip loose & drop from the tower saddle as tension releases.
          const u = aAge / 0.72;
          const drop = u * u * 165;
          const recoilX = -side * u * 34;
          tieBack.position.set(tieBaseX + recoilX, tieBaseY - drop, 24);
          tieBackB.position.set(tieBaseX + recoilX, tieBaseY - drop, -24);
          tieBack.rotation.z = tieBaseAng - side * u * 1.35;
          tieBackB.rotation.z = tieBaseAng - side * u * 1.15;
          const lenScale = Math.max(0.15, 1 - u * 0.55);
          tieBack.scale.set(5, tieBaseLen * lenScale, 5);
          tieBackB.scale.set(5, tieBaseLen * lenScale, 5);
        }
      });
    }

    // Multi-slat weathered bridge sections (6 individual narrow boards + twin under-stringers + dynamic suspenders!)
    const plankTones = [OAK_LIGHT, OAK_MID, CEDAR, OAK_LIGHT, OAK_DARK, OAK_MID];
    const plankNodes = b.planks.map((p, pIdx) => {
      const n = group(root, p.homeX, -p.baseY, 0);
      const leftHalf = group(n, -p.width * 0.25, 0, 0);
      const rightHalf = group(n, p.width * 0.25, 0, 0);
      const halfW = p.width * 0.5;
      // Twin longitudinal timber/rope carrier stringers beneath each half
      for (const half of [leftHalf, rightHalf]) {
        detail(half, OAK_DARK, 0, -10, -15, halfW * 0.96, 6, 7);
        detail(half, OAK_DARK, 0, -10, 15, halfW * 0.96, 6, 7);
      }
      // 2 narrow weathered slats per half (4 slats per section); rotted planks use darker crooked boards so danger telegraphs!
      const slatW = (halfW - 5) / 2;
      const isRotted = p.rotted;
      for (let s = 0; s < 2; s++) {
        const sx = -halfW * 0.5 + (s + 0.5) * (halfW / 2);
        const jitterL = Math.sin(pIdx * 7.3 + s * 2.1) * (isRotted ? 0.14 : 0.04);
        const jitterR = Math.cos(pIdx * 5.7 + s * 3.1) * (isRotted ? 0.14 : 0.04);
        const colL = isRotted ? (s === 0 ? OAK_DARK : STONE_DARK) : plankTones[(pIdx + s) % plankTones.length];
        const colR = isRotted ? (s === 1 ? OAK_DARK : OAK_MID) : plankTones[(pIdx + s + 2) % plankTones.length];
        detail(leftHalf, colL, sx, -3.5 + (s % 2) * 0.8, 0, slatW * (isRotted ? 0.86 : 1), 7.5, 44, jitterL);
        detail(rightHalf, colR, sx, -3.5 + ((s + 1) % 2) * 0.8, 0, slatW * (isRotted ? 0.84 : 1), 7.5, 44, jitterR);
      }
      // Dynamic vertical suspender ropes (scaled live in moves() from upper handrail cable down to p.y!)
      const suspBack = detail(root, ROPE_CREAM, p.homeX, -p.baseY + 36, -24, 3.6, 72, 3.6, 0, ropeCyl);
      const suspFront = detail(root, ROPE_CREAM, p.homeX, -p.baseY + 36, 24, 3.0, 72, 3.0, 0, ropeCyl);
      const crackMesh = new THREE.Mesh(cube, crackGlowMat);
      crackMesh.position.set(0, 1.5, 0);
      crackMesh.scale.set(5, 4, 44);
      crackMesh.visible = false;
      n.add(crackMesh);
      return { n, leftHalf, rightHalf, suspBack, suspFront, crackMesh };
    });

    // Smooth 16-segment curved catenary main cables (handrails + lower carrier cables + rear safety netting)
    const cableSegs: { mesh: THREE.Mesh; ax: number; ay: number; bx: number; by: number; z: number; segFrac: number }[] = [];
    const pennants: { mesh: THREE.Mesh; y0: number; segFrac: number }[] = [];
    const segCount = 16;
    for (let i = 0; i < segCount; i++) {
      const ax = br.leftTowerX + ((br.rightTowerX - br.leftTowerX) * i) / segCount;
      const bx2 = br.leftTowerX + ((br.rightTowerX - br.leftTowerX) * (i + 1)) / segCount;
      const segFrac = (i + 0.5) / segCount;
      const ayTop = -(bridgeDeckY(ax) - 74);
      const byTop = -(bridgeDeckY(bx2) - 74);
      const ayMid = -(bridgeDeckY(ax) - 36);
      const byMid = -(bridgeDeckY(bx2) - 36);
      const ayBot = -(bridgeDeckY(ax) + 8);
      const byBot = -(bridgeDeckY(bx2) + 8);
      // Upper front & rear handrail cables
      cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayTop, bx2, byTop, -24, 6, ropeCyl), ax, ay: ayTop, bx: bx2, by: byTop, z: -24, segFrac });
      cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayTop, bx2, byTop, 24, 5, ropeCyl), ax, ay: ayTop, bx: bx2, by: byTop, z: 24, segFrac });
      // Lower deck carrier cables
      cableSegs.push({ mesh: beam(root, OAK_DARK, ax, ayBot, bx2, byBot, -22, 4.5, ropeCyl), ax, ay: ayBot, bx: bx2, by: byBot, z: -22, segFrac });
      cableSegs.push({ mesh: beam(root, OAK_DARK, ax, ayBot, bx2, byBot, 22, 4, ropeCyl), ax, ay: ayBot, bx: bx2, by: byBot, z: 22, segFrac });
      // Rear mid-height rope safety netting diagonals
      if (i % 2 === 0) {
        cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayTop, bx2, byMid, -24, 2.5, ropeCyl), ax, ay: ayTop, bx: bx2, by: byMid, z: -24, segFrac });
        cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayMid, bx2, byTop, -24, 2.5, ropeCyl), ax, ay: ayMid, bx: bx2, by: byTop, z: -24, segFrac });
      }
      if (i % 4 === 2) {
        const y0 = (ayTop + byTop) * 0.5 - 12;
        const pen = detail(root, i % 8 === 2 ? SIGNAL_RED : HAZARD_YEL, (ax + bx2) * 0.5, y0, 26, 16, 20, 3, Math.PI, cone);
        pennants.push({ mesh: pen, y0, segFrac });
      }
    }

    moves.push((r, t, alpha) => {
      const sway = THREE.MathUtils.lerp(r.previousBridgeSway, r.bridgeSway, alpha);
      spireFlag.rotation.z = -Math.PI / 2 + Math.sin(t * 7.5) * 0.16;
      const snapAge = r.bridgeSnappedAt < 0 ? -1 : Math.max(0, (sim.now - r.bridgeSnappedAt) / 1000);
      const totalCascadeSec = Math.max(0.05, ((r.planks.length - 1) * BLUNDER.bridgeCascadeStepMs) / 1000);
      const anchorLeadSec = BLUNDER.bridgeAnchorSnapMs / 1000;
      const cableDelayFor = (segFrac: number) => anchorLeadSec * 0.65 + (1 - segFrac) * totalCascadeSec;

      for (let i = 0; i < cableSegs.length; i++) {
        const c = cableSegs[i];
        const localAge = snapAge < 0 ? -1 : snapAge - cableDelayFor(c.segFrac);
        const showSeg = localAge < 1.05;
        c.mesh.visible = showSeg;
        if (!showSeg) continue;
        const baseAng = Math.atan2(c.by - c.ay, c.bx - c.ax) - Math.PI / 2;
        if (localAge <= 0) {
          // Pre-fail tension shudder while the unzipping wave approaches from the East tower.
          const tension = snapAge >= 0 ? Math.sin(t * 46 + i) * 3.5 : 0;
          c.mesh.position.set((c.ax + c.bx) * 0.5, (c.ay + c.by) * 0.5 + tension, c.z + sway * 4);
          c.mesh.rotation.z = baseAng;
        } else {
          const drop = localAge * localAge * 410;
          c.mesh.position.set((c.ax + c.bx) * 0.5 - localAge * 18, (c.ay + c.by) * 0.5 - drop, c.z);
          c.mesh.rotation.z = baseAng - localAge * (0.95 + (i % 3) * 0.28);
        }
      }
      for (let i = 0; i < pennants.length; i++) {
        const p = pennants[i];
        const localAge = snapAge < 0 ? -1 : snapAge - cableDelayFor(p.segFrac);
        const showPen = localAge < 1.05;
        p.mesh.visible = showPen;
        if (!showPen) continue;
        const drop = localAge <= 0 ? 0 : localAge * localAge * 390;
        p.mesh.position.y = p.y0 - drop;
        p.mesh.rotation.z = Math.PI + sway * 0.45 + Math.sin(t * 8 + i) * 0.14 + (localAge > 0 ? localAge * 2.2 : 0);
      }
      for (let i = 0; i < r.planks.length; i++) {
        const p = r.planks[i];
        const v = plankNodes[i];
        // Suspender ropes fail independently right before each plank drops (with recoil animation instead of popping).
        const topY = -(bridgeDeckY(p.homeX) - 74);
        const botY = -p.y - 2;
        const suspH = Math.max(12, topY - botY);
        const midY = (topY + botY) * 0.5;
        const suspAge = p.suspenderSnappedAt < 0 ? -1 : Math.max(0, (sim.now - p.suspenderSnappedAt) / 1000);
        if (suspAge < 0) {
          v.suspBack.visible = true;
          v.suspFront.visible = true;
          v.suspBack.position.set(p.homeX, midY, -24 + sway * 5);
          v.suspBack.rotation.z = 0;
          v.suspBack.scale.set(3.6, suspH, 3.6);
          v.suspFront.position.set(p.homeX, midY, 24 + sway * 5);
          v.suspFront.rotation.z = 0;
          v.suspFront.scale.set(3.0, suspH, 3.0);
        } else if (suspAge < 0.45) {
          const u = suspAge / 0.45;
          const drop = u * u * 175;
          v.suspBack.visible = true;
          v.suspFront.visible = true;
          v.suspBack.position.set(p.homeX - u * 16, midY - drop, -24);
          v.suspBack.rotation.z = -u * 1.4;
          v.suspBack.scale.set(3.6, suspH * Math.max(0.15, 1 - u * 0.65), 3.6);
          v.suspFront.position.set(p.homeX + u * 14, midY - drop, 24);
          v.suspFront.rotation.z = u * 1.2;
          v.suspFront.scale.set(3.0, suspH * Math.max(0.15, 1 - u * 0.65), 3.0);
        } else {
          v.suspBack.visible = false;
          v.suspFront.visible = false;
        }

        if (!p.broken) {
          v.n.visible = true;
          v.n.position.set(p.homeX, -p.y, sway * 10);
          // Negate p.tilt to match Matter.js clockwise y-down angle on Three.js y-up axes; add tiny visual shudder when cracking.
          const crackBuzz = p.cracks > 0.45 ? Math.sin(t * 48 + i) * 0.03 * p.cracks : 0;
          v.n.rotation.z = -p.tilt + crackBuzz;
          v.leftHalf.position.set(-p.width * 0.25, 0, 0);
          v.leftHalf.rotation.z = 0;
          v.rightHalf.position.set(p.width * 0.25, 0, 0);
          v.rightHalf.rotation.z = 0;
          v.crackMesh.visible = p.cracks > 0.15;
          if (v.crackMesh.visible) v.crackMesh.scale.set(3 + p.cracks * 10, 4, 44);
        } else {
          const age = (sim.now - p.brokenAt) / 1000;
          v.n.visible = age >= 0 && age < 1.35;
          if (v.n.visible) {
            const drop = age * age * 460;
            v.n.position.set(p.homeX, -p.y - drop, 0);
            v.n.rotation.z = -p.tilt;
            v.leftHalf.position.set(-p.width * 0.25 - age * 35, 0, 0);
            v.leftHalf.rotation.z = -age * 2.8;
            v.rightHalf.position.set(p.width * 0.25 + age * 35, 0, 0);
            v.rightHalf.rotation.z = age * 2.8;
            v.crackMesh.visible = false;
          }
        }
      }
    });

    // =========================================================================
    // ACT 3A: LUMBERYARD DOMINOES (Autumn-harmonized Crane, Log Cradle, Cookhouse)
    // =========================================================================
    const craneX = blunder.lumberyard.craneX + 95;
    const crane = group(root, craneX, -sim.heightAt(craneX), -62);
    solid(crane, STONE_MID, -16, -6, 0, 48, 22, 42, 0, cube, 0.015);
    addShadow(crane, -16, 0, 8, 66, 36);
    solid(crane, OAK_MID, -18, 86, 0, 14, 174, 14, 0, cube, 0.016);
    solid(crane, SIGNAL_RED, 16, 164, 0, 96, 14, 14, 0, cube, 0.015);
    beam(crane, CREAM, -18, 114, 34, 164, 6, 6);
    beam(crane, TEAL_IRON, -18, 164, -42, 44, 0, 3.5);
    solid(crane, STONE_DARK, -38, 158, 0, 26, 20, 24, 0, cube, 0.018);
    const craneHook = group(crane, 52, 162, 0);
    detail(craneHook, INK, 0, -28, 0, 3, 56, 3);
    detail(craneHook, HAZARD_YEL, 0, -58, 0, 14, 14, 10, 0, rockGeo);
    moves.push((r, t) => {
      crane.visible = r.craneBrokenAt < 0;
      if (crane.visible) craneHook.rotation.z = Math.sin(t * 2.2) * 0.14;
    });

    const lpX = blunder.lumberyard.logPileX;
    const lpY = -sim.heightAt(lpX);
    const logRack = group(root, lpX, lpY, 0);
    addShadow(logRack, 0, 0, 4, 92, 44, -Math.atan(sim.slopeAt(lpX)));
    solid(logRack, OAK_DARK, -18, 6, 0, 52, 12, 58, 0, cube, 0.015);
    solid(logRack, OAK_MID, -42, 24, 0, 9, 44, 52, 0, cube, 0.016);
    const lpChock = stripedPad(logRack, 34, 11, 6, 32, 22, 28, 4);
    const lpFlag = detail(logRack, SIGNAL_RED, 44, 32, 8, 16, 10, 3, -Math.PI / 2, cone);
    const lpFlagPost = detail(logRack, OAK_DARK, 36, 24, 8, 4, 28, 4);
    const stampedeMeshes = b.stampedeLogs.map(() => {
      const lg = group(root, lpX, lpY + 18, 0);
      solid(lg, CEDAR, 0, 0, 0, 32, 54, 32, 0, cyl, 0.02).rotation.x = Math.PI / 2;
      detail(lg, WOOD_GRAIN, 0, 0, 27.6, 25, 2.5, 25, 0, cyl).rotation.x = Math.PI / 2;
      detail(lg, WOOD_HEART, 0, 0, 29, 13, 1.5, 13, 0, cyl).rotation.x = Math.PI / 2;
      detail(lg, TEAL_IRON, 0, 0, 14, 34, 5.5, 34, 0, cyl).rotation.x = Math.PI / 2;
      detail(lg, TEAL_IRON, 0, 0, -14, 34, 5.5, 34, 0, cyl).rotation.x = Math.PI / 2;
      return lg;
    });
    moves.push((r, t, alpha) => {
      const intact = r.logChockBrokenAt < 0;
      lpChock.visible = intact;
      lpFlag.visible = intact;
      lpFlagPost.visible = intact;
      if (intact) lpFlag.rotation.z = -Math.PI / 2 + Math.sin(t * 7) * 0.16;
      for (let i = 0; i < r.stampedeLogs.length; i++) {
        const l = r.stampedeLogs[i];
        const m = stampedeMeshes[i];
        m.visible = intact || l.active;
        if (!m.visible) continue;
        const lx = THREE.MathUtils.lerp(l.previousX, l.x, alpha);
        const ly = THREE.MathUtils.lerp(l.previousY, l.y, alpha);
        const ang = THREE.MathUtils.lerp(l.previousAngle, l.angle, alpha);
        m.position.set(lx, -ly, 0);
        m.rotation.z = -ang;
      }
    });

    const ckX = blunder.lumberyard.cookhouseX;
    const ckSlope = -Math.atan(sim.slopeAt(ckX));
    const cookhouse = group(root, ckX, -sim.heightAt(ckX), -22);
    solid(cookhouse, STONE_MID, 0, -14, 0, 118, 32, 66, ckSlope, cube, 0.015);
    addShadow(cookhouse, 0, 0, 18, 138, 56, ckSlope);
    addBaseDressing(cookhouse, 60, -4, 6);
    solid(cookhouse, CEDAR, 0, 44, 0, 104, 86, 56, 0, cube, 0.018);
    for (const sx of [-52, 52]) detail(cookhouse, OAK_MID, sx, 44, 28, 6, 86, 5);
    for (let y = 7; y < 86; y += 11) {
      detail(cookhouse, OAK_DARK, 0, y, 28, 106, 2, 1);
      for (const side of [-1, 1]) {
        detail(cookhouse, WOOD_GRAIN, side * 52, y, 32, 9, 4, 9, 0, cyl).rotation.x = Math.PI / 2;
      }
    }
    addGableRoof(cookhouse, SIGNAL_RED, DEEP_RED, 86, 112, 58, 48);
    detail(cookhouse, DEEP_RED, 0, 88, 33, 110, 9, 8);
    detail(cookhouse, INK, 0, 104, 33, 21, 4, 21, 0, cyl).rotation.x = Math.PI / 2;
    detail(cookhouse, HAZARD_YEL, 0, 104, 36, 15, 3, 15, 0, cyl).rotation.x = Math.PI / 2;
    for (const x of [-4, 40]) detail(cookhouse, TEAL_IRON, x, 48, 31, 8, 30, 5);
    solid(cookhouse, STONE_MID, 36, 116, -12, 20, 48, 20, 0, cube, 0.016);
    detail(cookhouse, STONE_LIGHT, 36, 141, -12, 24, 6, 24);
    detail(cookhouse, OAK_DARK, -26, 3, 32, 30, 6, 12);
    detail(cookhouse, TEAL_IRON, -26, 28, 29, 24, 52, 4);
    detail(cookhouse, HAZARD_YEL, -19, 26, 32, 4, 4, 3, 0, sphere);
    detail(cookhouse, HAZARD_YEL, -44, 68, 30, 12, 14, 12, 0, cone);
    addWindow(cookhouse, 18, 48, 28, 34, 24, TEAL_IRON);
    solid(cookhouse, OAK_MID, -72, 12, 16, 22, 24, 22, 0, cyl, 0.018);
    detail(cookhouse, WOOD_GRAIN, -72, 24.5, 16, 20, 2, 20, 0, cyl);
    for (let li = 0; li < 3; li++) detail(cookhouse, li % 2 ? OAK_LIGHT : OAK_DARK, 66, 8 + li * 8, 18, 24, 7, 16);
    const cookSmokes = Array.from({ length: 3 }, () => {
      const sm = new THREE.Mesh(sphere, smokeMat);
      cookhouse.add(sm);
      return sm;
    });
    const cookRuins = group(root, ckX, -sim.heightAt(ckX), -22);
    solid(cookRuins, SIGNAL_RED, 16, 12, 0, 62, 12, 48, 0.22, cube, 0.018);
    solid(cookRuins, CREAM, -26, 10, 4, 34, 18, 36, -0.3, cube, 0.018);
    cookRuins.visible = false;
    moves.push((r, t) => {
      cookhouse.visible = r.cookhouseBrokenAt < 0;
      cookRuins.visible = r.cookhouseBrokenAt >= 0;
      if (cookhouse.visible) {
        cookSmokes.forEach((sm, i) => {
          const cyc = (t * 0.42 + i / cookSmokes.length) % 1;
          sm.position.set(36 - cyc * 34 + Math.sin(t * 2 + i) * 6, 146 + cyc * 64, -12);
          sm.scale.setScalar(10 + cyc * 22);
        });
      }
    });

    // =========================================================================
    // ACT 3B: RIBBED CEDAR LOG FLUME (stave trough, battered bents, GLSL rapids, curved waterfall, millpond)
    // =========================================================================
    const fl = blunder.flume;
    // Mill race behind the loading platform. Keep all paddles behind the ride.
    const millX = fl.startX + 82;
    const mill = group(root, millX, -flumeTroughY(millX), -218);
    detail(mill, OAK_DARK, -115, 68, -40, 174, 180, 66);
    for (const x of [-195, -118, -35]) detail(mill, CEDAR, x, 68, -4, 11, 182, 8);
    for (const x of [-158, -77]) addWindow(mill, x, 114, -5, 44, 46, OAK_MID);
    detail(mill, TEAL_IRON, -115, 163, -37, 202, 14, 98, -0.08);
    detail(mill, CEDAR, -110, 181, 2, 248, 12, 21, -0.06);
    for (const side of [-1, 1]) beam(mill, OAK_DARK, side * 53, -23, 0, 80, -28, 14);
    const wheel = millWheel();
    wheel.position.y = 77;
    mill.add(wheel);
    moves.push((_run, t) => { wheel.rotation.z = this.reducedMotion ? 0 : -t * 0.46; });
    fillCanyonDepth(root, fl.gapX1, fl.gapX2, 4155, fl.gapFloorY, 'flume');

    const buildFlumeSpan = (ax: number, bx2: number, splinterLeft: boolean, splinterRight: boolean) => {
      const ay = -flumeTroughY(ax);
      const by2 = -flumeTroughY(bx2);
      const len = Math.hypot(bx2 - ax, by2 - ay);
      const ang = Math.atan2(by2 - ay, bx2 - ax);
      const midX = (ax + bx2) * 0.5;
      const midY = (ay + by2) * 0.5;
      // Weathered board-sided timber trough: tall plank back, recessed lower front lip, heavy bottom sill
      solid(root, OAK_MID, midX, midY - 2, -25, len, 26, 7, ang, cube, 0.012, true);
      detail(root, OAK_LIGHT, midX, midY + 9, -25, len, 5, 8, ang);
      solid(root, OAK_MID, midX, midY - 8, 25, len, 13, 6, ang, cube, 0.012, false);
      detail(root, OAK_DARK, midX, midY - 16, 0, len, 9, 54, ang);
      // Animated GLSL whitewater rapids flowing downhill inside the chute!
      const water = new THREE.Mesh(cube, flumeRapidsMat);
      water.position.set(midX, midY - 2, 0);
      water.scale.set(len - 4, 15, 44);
      water.rotation.z = ang;
      water.renderOrder = 2;
      root.add(water);

      // External timber yoke ribs & iron tie bands every 68 px so the chute reads as crafted timber!
      for (let rx = ax + 34; rx < bx2 - 20; rx += 68) {
        const ry = -flumeTroughY(rx);
        detail(root, OAK_DARK, rx, ry - 17, 0, 7, 10, 62, ang);
        detail(root, OAK_DARK, rx, ry - 2, -29, 7, 30, 7, ang);
        detail(root, OAK_DARK, rx, ry - 6, 29, 7, 18, 7, ang);
        detail(root, TEAL_IRON, rx, ry - 12, 29, 8, 5, 8, ang);
      }

      // Splintered broken plank ends jutting dramatically into the broken trestle gap!
      if (splinterRight) {
        const ey = -flumeTroughY(bx2);
        detail(root, OAK_LIGHT, bx2 + 12, ey - 10, -18, 28, 6, 6, ang - 0.14);
        detail(root, WOOD_GRAIN, bx2 + 16, ey - 15, 8, 34, 5, 6, ang - 0.24);
        detail(root, OAK_MID, bx2 + 9, ey - 6, 22, 22, 5, 5, ang + 0.08);
      }
      if (splinterLeft) {
        const sy = -flumeTroughY(ax);
        detail(root, OAK_LIGHT, ax - 12, sy - 11, -18, 28, 6, 6, ang + 0.16);
        detail(root, WOOD_GRAIN, ax - 15, sy - 16, 6, 32, 5, 6, ang + 0.22);
      }

      // Battered (angled) timber trestle bents + horizontal ledger beams + bay-to-bay X-bracing + stone footings
      const bents: { x: number; topY: number; botY: number }[] = [];
      for (let px = ax + 56; px < bx2 - 26; px += 124) {
        const topY = -flumeTroughY(px) - 18;
        const botY = -sim.terrain.heightAt(px) - 12;
        const drop = Math.max(24, topY - botY);
        bents.push({ x: px, topY, botY });
        // Slight outward batter on front/rear posts + horizontal cap ledger
        const legMidY = topY - drop * 0.5;
        solid(root, OAK_DARK, px, legMidY, -22, 10, drop, 10, 0.04, cube, 0.012, true);
        solid(root, OAK_MID, px, legMidY, 22, 10, drop, 10, -0.04, cube, 0.012, false);
        detail(root, OAK_DARK, px, topY - 4, 0, 14, 9, 58);
        solid(root, STONE_MID, px, botY + 6, 0, 28, 18, 56, 0, rockGeo, 0.014, false);
      }
      // Bay-to-bay diagonal X-bracing connecting adjacent trestle bents
      for (let bi = 0; bi < bents.length - 1; bi++) {
        const aB = bents[bi];
        const bB = bents[bi + 1];
        const lowTop = Math.min(aB.topY, bB.topY) - 8;
        const highBot = Math.max(aB.botY, bB.botY) + 14;
        if (lowTop - highBot > 34) {
          beam(root, OAK_LIGHT, aB.x, lowTop, bB.x, highBot, -20, 4.5);
          beam(root, OAK_LIGHT, bB.x, lowTop, aB.x, highBot, -20, 4.5);
          beam(root, OAK_DARK, aB.x, (lowTop + highBot) * 0.5, bB.x, (lowTop + highBot) * 0.5, -20, 5);
        }
      }
    };
    buildFlumeSpan(fl.startX - 40, fl.gapX1, false, true);
    buildFlumeSpan(fl.gapX2, fl.endX, true, false);

    // Flared timber discharge spout collar & continuous parabolic exit waterfall spilling into the scooped plunge pool!
    const exitY = -flumeTroughY(fl.endX);
    const spout = group(root, fl.endX, exitY, 0);
    solid(spout, OAK_DARK, 8, -14, 0, 26, 10, 60, -0.18, cube, 0.014, false);
    detail(spout, TEAL_IRON, 0, -4, 28, 10, 22, 6, -0.18);
    detail(spout, TEAL_IRON, 0, -4, -28, 10, 22, 6, -0.18);
    const sp = fl.splashPond;
    const spSpan = sp.x2 - sp.x1;
    const spMid = (sp.x1 + sp.x2) * 0.5;
    const spDepth = Math.max(38, sp.floorY - sp.surfaceY);
    const exitDrop = Math.max(26, exitY - (-sp.surfaceY));
    const exitWf = new THREE.Mesh(curvedWaterfallGeo, waterfallShaderMat);
    exitWf.position.set(fl.endX + 4, exitY - 6, 0);
    exitWf.scale.set(54, exitDrop + 18, 40);
    exitWf.renderOrder = 3;
    root.add(exitWf);

    // Rustic Timber Sluice Gatehouse at startX (replaces flat single slab)
    const loadY = -flumeTroughY(fl.startX);
    const gate = group(root, fl.startX - 42, loadY, 0);
    solid(gate, OAK_DARK, 0, -14, 0, 62, 12, 62, 0, cube, 0.015);
    for (const zp of [-26, 26]) solid(gate, OAK_MID, -16, 26, zp, 10, 76, 10, 0, cube, 0.016);
    solid(gate, SIGNAL_RED, -16, 68, 0, 26, 14, 68, 0, cube, 0.015);
    detail(gate, TEAL_IRON, -16, 46, 0, 6, 24, 52);
    detail(gate, OAK_LIGHT, -16, 80, -24, 5, 28, 5);
    const startFlag = detail(gate, HAZARD_YEL, -4, 88, -24, 24, 13, 3, -Math.PI / 2, cone);

    // Curved parabolic cascading waterfall pouring out of gapX1 into the rocky rapids below!
    const gapTopY = -flumeTroughY(fl.gapX1);
    const gapDrop = Math.max(64, gapTopY - (-fl.gapFloorY + 22));
    const wfMesh = new THREE.Mesh(curvedWaterfallGeo, waterfallShaderMat);
    wfMesh.position.set(fl.gapX1 - 2, gapTopY - 6, 0);
    wfMesh.scale.set(66, gapDrop, 40);
    wfMesh.renderOrder = 3;
    root.add(wfMesh);
    const gapMists = Array.from({ length: 5 }, () => {
      const m = new THREE.Mesh(sphere, foamMat);
      m.renderOrder = 3;
      root.add(m);
      return m;
    });

    // Natural Scooped Splashdown Plunge Pool tucked INSIDE the carved hillside basin (zero above-ground rectangular box!)
    const pondGrp = group(root, spMid, -sp.surfaceY, 0);
    const basinWater = new THREE.Mesh(trapezoidWaterGeo, blunderWaterMat);
    basinWater.position.set(0, -spDepth * 0.5 + 2, -6);
    basinWater.scale.set(spSpan - 6, spDepth + 4, 148);
    basinWater.renderOrder = 2;
    pondGrp.add(basinWater);
    // Submerged riverbed stones & mossy bank boulders framing the natural shoreline organically!
    for (let i = 0; i < 6; i++) {
      const rx = -spSpan * 0.36 + (i / 5) * spSpan * 0.72;
      detail(pondGrp, i % 2 ? STONE_DARK : STONE_MID, rx, -spDepth + 12 + (i % 2) * 6, -24 + (i % 3) * 24, 28, 14, 24, i * 0.35, rockGeo);
    }
    for (const [bx, by, bz, s] of [
      [-spSpan * 0.48, 2, 54, 1.05],
      [spSpan * 0.48, 4, 52, 1.0],
      [-spSpan * 0.34, 4, -56, 1.12],
      [spSpan * 0.38, 6, -54, 0.95],
    ] as const) {
      solid(pondGrp, STONE_MID, bx, by, bz, 36 * s, 24 * s, 28 * s, 0.18, rockGeo, 0.015, false);
      detail(pondGrp, MOSS, bx, by + 11 * s, bz, 22 * s, 7 * s, 18 * s, 0, sphere);
    }
    addReedCluster(pondGrp, -spSpan * 0.46, 2, -36, 1.0);
    addReedCluster(pondGrp, spSpan * 0.48, 6, -34, 0.95);
    const splashRing = new THREE.Mesh(ringGeo, foamMat);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(-spSpan * 0.16, 2.5, 0);
    splashRing.renderOrder = 3;
    pondGrp.add(splashRing);
    const exitMists = Array.from({ length: 4 }, () => {
      const em = new THREE.Mesh(sphere, foamMat);
      em.renderOrder = 3;
      pondGrp.add(em);
      return em;
    });

    const bmX = fl.beamX;
    const bmY = -flumeTroughY(bmX);
    const flumeBeam = group(root, bmX, bmY, 0);
    solid(flumeBeam, OAK_MID, 0, 44, -26, 12, 88, 12, 0, cube, 0.016);
    solid(flumeBeam, OAK_MID, 0, 44, 26, 12, 88, 12, 0, cube, 0.016);
    stripedPad(flumeBeam, 0, 62, 0, 42, 20, 62, 5);
    const beamFlagL = detail(flumeBeam, SIGNAL_RED, -10, 44, 24, 10, 20, 3);
    const beamFlagR = detail(flumeBeam, HAZARD_YEL, 10, 44, 24, 10, 20, 3);

    // Sculpted hollowed cedar flume log with iron nose bands & bow wake foam
    const flumeLog = group(root, fl.startX, -flumeTroughY(fl.startX) + 10, 0);
    const bowWake = buildFlumeLogMesh(flumeLog, TEAL_IRON);
    flumeLog.rotation.z = -0.24;

    moves.push((r, t, alpha) => {
      startFlag.rotation.z = -Math.PI / 2 + Math.sin(t * 7) * 0.16;
      const ringCycle = (t * 0.95) % 1;
      splashRing.scale.setScalar(14 + ringCycle * 36);
      exitMists.forEach((em, i) => {
        const u = (t * 1.1 + i / exitMists.length) % 1;
        em.position.set(-spSpan * 0.18 + Math.sin(t * 5 + i * 1.7) * 18, 4 + u * 34, (i % 2 ? 14 : -12));
        em.scale.setScalar(12 + u * 18);
      });
      gapMists.forEach((m, i) => {
        const u = (t * 0.95 + i / gapMists.length) % 1;
        m.position.set(fl.gapX1 + 58 + Math.sin(t * 4.5 + i) * 16, -fl.gapFloorY + 26 + u * 54, (i % 2 ? 12 : -10));
        m.scale.setScalar(16 + u * 24);
      });
      flumeBeam.visible = r.flumeBeamBrokenAt < 0;
      if (flumeBeam.visible) {
        beamFlagL.rotation.z = Math.sin(t * 9) * 0.25;
        beamFlagR.rotation.z = Math.sin(t * 9 + 1) * 0.25;
      }
      // Keep the hollowed cedar log visible even after dismount so it dives & bobs naturally in the splashdown pool!
      flumeLog.visible = true;
      const lx = THREE.MathUtils.lerp(r.previousFlumeLogX, r.flumeLogX, alpha);
      const ly = THREE.MathUtils.lerp(r.previousFlumeLogY, r.flumeLogY, alpha);
      const lang = THREE.MathUtils.lerp(r.previousFlumeLogAngle, r.flumeLogAngle, alpha);
      const bob = r.flumeLogFree ? 0 : r.ride === 'flume' ? Math.sin(t * 16) * 2.5 : Math.sin(t * 4) * 3.5;
      flumeLog.position.set(lx, -ly + bob, 0);
      flumeLog.rotation.z = -lang;
      bowWake.visible = r.ride === 'flume' || (r.flumeLogFree && !r.flumeLogFloating);
      if (bowWake.visible) {
        bowWake.scale.set(16 + Math.sin(t * 22) * 4, 10 + Math.cos(t * 18) * 3, 26);
      }
    });

    // =========================================================================
    // ACT 4B: CONDEMNED FIRE LOOKOUT TOWER (walk-on-top settled truss + shattered cabin on impact!)
    // =========================================================================
    const lo = blunder.lookout;
    const loBaseY = -sim.heightAt(lo.baseX);
    fillCanyonDepth(root, lo.gorgeX1, lo.gorgeX2, 3670, lo.gorgeFloorY, 'lookout');
    // Heavy stone cliff abutment footing cantilevered onto the cliff lip at gorgeX1
    solid(root, STONE_MID, lo.baseX - 4, loBaseY - 24, 0, 76, 52, 68, 0, cube, 0.015);
    solid(root, STONE_DARK, lo.baseX + 8, loBaseY - 58, 0, 56, 44, 62, 0, rockGeo, 0.018);
    addShadow(root, lo.baseX - 10, loBaseY + 2, 0, 74, 58);

    const loBrace = group(root, lo.braceX, -sim.heightAt(lo.braceX), 0);
    stripedPad(loBrace, 0, 14, 0, 44, 24, 34, 5);
    beam(loBrace, ROPE_CREAM, 0, 24, lo.baseX - lo.braceX - 18, 170, 0, 5, ropeCyl);
    const braceFlag = detail(loBrace, SIGNAL_RED, -24, 34, 14, 16, 11, 3, Math.PI / 2, cone);
    detail(loBrace, OAK_DARK, -16, 20, 14, 4, 32, 4);

    const towerPivot = group(root, lo.baseX, loBaseY, 0);
    // Structural timber stilt shaft (±20 px width -> when lying flat at loBaseY - 20, top face sits flush at loBaseY!)
    for (const sx of [-20, 20]) {
      solid(towerPivot, OAK_MID, sx, 136, -18, 12, 272, 12, 0, cube, 0.016);
      solid(towerPivot, OAK_LIGHT, sx, 136, 18, 12, 272, 12, 0, cube, 0.016);
    }
    // Planked timber walkway deck attached along the LEFT side (-20 px, which becomes the TOP walking surface when tipped RIGHT!)
    detail(towerPivot, OAK_LIGHT, -22, 152, 0, 7, 296, 42);
    for (let tier = 0; tier < 3; tier++) {
      const y0 = 18 + tier * 84;
      const y1 = y0 + 78;
      beam(towerPivot, CREAM, -20, y0, 20, y1, 22, 5.5);
      beam(towerPivot, CREAM, 20, y0, -20, y1, 22, 5.5);
      detail(towerPivot, OAK_LIGHT, 0, y1, 0, 52, 8, 42);
      // Zigzag exterior staircase on rear side (z = -24, clear of Gary's walking lane!)
      beam(towerPivot, OAK_DARK, tier % 2 ? 20 : -20, y0 + 4, tier % 2 ? -20 : 20, y1 - 2, -24, 6.5);
    }

    // Intact upright cabin & hip roof (shatters cleanly on far-cliff impact when bridged so Gary never clips through it!)
    const cabinIntact = group(towerPivot, 0, 0, 0);
    solid(cabinIntact, CREAM, 0, 274, 0, 104, 10, 72, 0, cube, 0.015);
    for (const rx of [-48, -24, 0, 24, 48]) detail(cabinIntact, OAK_DARK, rx, 290, 32, 4, 24, 4);
    detail(cabinIntact, OAK_DARK, 0, 302, 32, 102, 4, 4);
    solid(cabinIntact, CREAM, 0, 314, 0, 82, 70, 58, 0, cube, 0.018);
    addWindow(cabinIntact, 0, 320, 30, 62, 28, TEAL_IRON);
    solid(cabinIntact, SIGNAL_RED, 0, 368, 0, 110, 42, 82, 0, pyramid, 0.018);
    solid(cabinIntact, COPPER, 0, 404, 0, 9, 44, 9, 0, cyl, 0.016);
    detail(cabinIntact, DEEP_RED, 0, 348, 0, 111, 7, 87);
    detail(cabinIntact, SIGNAL_RED, 0, 310, 33, 87, 5, 6);
    for (const x of [-39, 39]) detail(cabinIntact, CEDAR, x, 315, 31, 6, 65, 5);
    // Striped wind sock stays attached to the cabin as it tips.
    const sock = group(cabinIntact, 0, 409, 0);
    for (let i = 0; i < 5; i++) {
      const d = 19 - i * 2;
      detail(sock, i % 2 ? WHITE : SIGNAL_RED, -8 - i * 13, 0, 0, d, 14, d, Math.PI / 2, cyl);
    }
    moves.push((_run, t) => { sock.rotation.z = this.reducedMotion ? 0.15 : 0.15 + Math.sin(t * 4) * 0.08; });
    const towerTipGlow = new THREE.Mesh(sphere, sparkMat);
    towerTipGlow.position.set(0, 426, 0);
    towerTipGlow.scale.setScalar(13);
    cabinIntact.add(towerTipGlow);
    const bell = detail(cabinIntact, HAZARD_YEL, -44, 264, 22, 13, 15, 13, 0, cone);

    // Crushed flat cabin deck ruin shown after bridging RIGHT: sits flush with walkway & tucked behind z = -22!
    const cabinBridgedRuin = group(towerPivot, 0, 0, 0);
    solid(cabinBridgedRuin, OAK_LIGHT, -22, 342, 0, 10, 128, 44, 0, cube, 0.015);
    solid(cabinBridgedRuin, CREAM, 10, 320, -24, 44, 86, 36, 0.14, cube, 0.015);
    solid(cabinBridgedRuin, SIGNAL_RED, 22, 376, -26, 56, 34, 46, -0.22, cube, 0.015);
    detail(cabinBridgedRuin, COPPER, 12, 405, -24, 8, 36, 8, 0.35, cyl);
    cabinBridgedRuin.visible = false;

    // Collapsed-LEFT cabin wreckage: under +90° CCW rotation, local +X maps to world +Y (UPWARD above ground!),
    // and keeping local y <= 338 keeps the entire flattened ruin squarely on the flat 9560..9920 Lookout mesa!
    const cabinCollapsedLeftRuin = group(towerPivot, 0, 0, 0);
    solid(cabinCollapsedLeftRuin, CREAM, 6, 286, -4, 34, 72, 54, 0.14, cube, 0.016);
    solid(cabinCollapsedLeftRuin, SIGNAL_RED, 26, 316, 2, 34, 58, 62, -0.26, cube, 0.016);
    solid(cabinCollapsedLeftRuin, OAK_MID, 14, 258, 16, 22, 48, 12, 0.28, cube, 0.014);
    detail(cabinCollapsedLeftRuin, COPPER, 22, 336, 0, 8, 32, 8, 0.42, cyl);
    cabinCollapsedLeftRuin.visible = false;

    const roofSmokes: THREE.Mesh[] = Array.from({ length: 4 }, () => {
      const sm = new THREE.Mesh(sphere, smokeMat);
      sm.visible = false;
      root.add(sm);
      return sm;
    });

    moves.push((r, t, alpha) => {
      loBrace.visible = r.lookoutBraceBrokenAt < 0 && r.lookoutState !== 'bridged' && r.lookoutState !== 'collapsedLeft';
      if (loBrace.visible) braceFlag.rotation.z = Math.PI / 2 + Math.sin(t * 7.8) * 0.2;
      const ang = THREE.MathUtils.lerp(r.previousLookoutAngle, r.lookoutAngle, alpha);
      const idleSway = r.lookoutState === 'standing' ? Math.sin(t * 2.4) * 0.022 : 0;
      towerPivot.rotation.z = -(ang + idleSway);
      // Right fall settles -20 px so the upper plank face sits flush with the gorge lip;
      // Left fall LIFTS +26 px so the lower stilt leg outer edge (localX = -26) rests flush ON TOP of the mesa!
      let pivotOffsetY = 0;
      if (r.lookoutState === 'bridged') {
        pivotOffsetY = -20;
      } else if (r.lookoutState === 'collapsedLeft') {
        pivotOffsetY = 26;
      } else if (r.lookoutState === 'falling') {
        const u = THREE.MathUtils.clamp((sim.now - r.lookoutStateAt) / BLUNDER.towerFallMs, 0, 1);
        const s = THREE.MathUtils.smoothstep(u, 0.45, 1);
        pivotOffsetY = r.lookoutFallDir === 1 ? -s * 20 : s * 26;
      }
      towerPivot.position.set(lo.baseX, loBaseY + pivotOffsetY, 0);

      const bridged = r.lookoutState === 'bridged';
      const collapsedLeft = r.lookoutState === 'collapsedLeft';
      cabinIntact.visible = !bridged && !collapsedLeft;
      cabinBridgedRuin.visible = bridged;
      cabinCollapsedLeftRuin.visible = collapsedLeft;
      bell.rotation.z = Math.sin(t * (r.lookoutState === 'groaning' ? 18 : 5)) * 0.35;
      towerTipGlow.visible = r.lookoutState === 'standing' || r.lookoutState === 'groaning';
      if (towerTipGlow.visible) {
        towerTipGlow.scale.setScalar(r.lookoutState === 'groaning' ? 18 + Math.sin(t * 28) * 6 : 10 + Math.sin(t * 12) * 3);
      }
      for (let i = 0; i < roofSmokes.length; i++) {
        const sm = roofSmokes[i];
        sm.visible = bridged;
        if (bridged) {
          const cyc = (t * 0.42 + i / roofSmokes.length) % 1;
          sm.position.set(lo.baseX + 320 + Math.sin(t * 2 + i) * 14, loBaseY + 12 + cyc * 96, -18);
          sm.scale.setScalar(14 + cyc * 28);
        }
      }
    });

    // =========================================================================
    // ACT 5: SCULPTED STALKING SUPERCELL + RAIN STREAKS + LIVE ROD-CATCH TETHER + WEATHER-VANE
    // =========================================================================
    const sc = blunder.supercell;
    const supercellGrp = group(root, sc.startX + 180, -sim.heightAt(sc.startX) + 520, -18);
    const cloudPuffs: { mesh: THREE.Mesh; bx: number; by: number; bz: number; sx: number; sy: number; sz: number }[] = [];
    const addLobe = (mat: THREE.Material, lx: number, ly: number, lz: number, lw: number, lh: number, ld: number) => {
      const m = new THREE.Mesh(sphere, mat);
      m.position.set(lx, ly, lz);
      m.scale.set(lw, lh, ld);
      supercellGrp.add(m);
      cloudPuffs.push({ mesh: m, bx: lx, by: ly, bz: lz, sx: lw, sy: lh, sz: ld });
      return m;
    };
    // Layered rounded cartoon thunderhead anvil (11 smooth billows + asymmetric central electric belly glow!)
    addLobe(cellBaseMat, -108, -22, 4, 132, 62, 76);
    addLobe(cellBaseMat, 0, -28, 8, 178, 66, 86);
    addLobe(cellBaseMat, 108, -20, 4, 128, 60, 74);
    const glowCoreL = addLobe(cellGlowMat, -12, -40, 10, 138, 22, 52);
    const glowCoreR = addLobe(cellGlowMat, 36, -34, 12, 74, 18, 42);
    addLobe(cellMidMat, -82, 16, -2, 122, 82, 74);
    addLobe(cellMidMat, 76, 14, -2, 118, 78, 72);
    addLobe(cellCrownMat, -18, 36, -4, 148, 98, 80);
    addLobe(cellCrownMat, 42, 44, -6, 118, 86, 72);
    addLobe(cellRimMat, -36, 80, -8, 142, 54, 66);
    addLobe(cellRimMat, 28, 76, -8, 134, 50, 64);

    // 14 animated diagonal rain-streak shafts beneath the thunderhead (replaces single flat grey sheet!)
    const rainStreaks = Array.from({ length: 14 }, (_, i) => {
      const rs = new THREE.Mesh(cube, rainMat);
      rs.scale.set(2.4, 32 + (i % 3) * 14, 2);
      rs.rotation.z = -0.18;
      supercellGrp.add(rs);
      return { mesh: rs, x0: -125 + (i / 13) * 250, phase: (i * 0.37) % 1, z: -26 + (i % 3) * 12 };
    });

    // Ground strike target reticle: ONLY visible during active 'locking' (never wanders ambiguously while stalking!)
    const targetReticle = group(root, sc.startX, -sim.heightAt(sc.startX), 6);
    const outerRing = new THREE.Mesh(ringGeo, reticleWarnMat);
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(ringGeo, reticleGoldMat);
    innerRing.rotation.x = -Math.PI / 2;
    const risingSparks = Array.from({ length: 4 }, () => {
      const sp = new THREE.Mesh(sphere, sparkMat);
      targetReticle.add(sp);
      return sp;
    });
    targetReticle.add(outerRing, innerRing);
    targetReticle.visible = false;

    // Crisp vertical static leader beam connecting cloud -> ground target (or snapping directly onto a caught Earth rod!)
    const leaderRig = makeBoltRig(root, 5, 7, boltCoreMat, boltGlowMat);
    const rodCatchRig = makeBoltRig(root, 5, 8, rodArcCoreMat, rodArcGlowMat);
    const boltRig = makeBoltRig(root, 6, 9, boltCoreMat, boltGlowMat);
    const arcRig = makeBoltRig(root, 4, 10, rodArcCoreMat, rodArcGlowMat);
    const shockwave = new THREE.Mesh(ringGeo, shockwaveMat);
    shockwave.rotation.x = -Math.PI / 2;
    shockwave.visible = false;
    root.add(shockwave);

    // Ornate Copper Summit Weather-Vane Lightning Tower
    const vaneY = -sim.heightAt(sc.vaneX);
    const vaneGrp = group(root, sc.vaneX, vaneY, 0);
    addShadow(vaneGrp, 0, 0, 2, 66, 36);
    addBaseDressing(vaneGrp, 24, -10, 7);
    solid(vaneGrp, STONE_MID, 0, 10, 0, 42, 22, 36, 0, cube, 0.016);
    solid(vaneGrp, COPPER, 0, 62, 0, 12, 106, 12, 0, cyl, 0.018);
    for (const iy of [46, 62, 78]) detail(vaneGrp, INSULATOR, 0, iy, 0, 20, 6, 20, 0, cyl);
    detail(vaneGrp, TEAL_IRON, 0, 96, 0, 56, 5, 5);
    detail(vaneGrp, TEAL_IRON, 0, 96, 0, 5, 5, 56);
    // Copper lightning collector with a porcelain collar and a gilded rooster.
    for (const side of [-1, 1]) {
      beam(vaneGrp, COPPER, side * 25, 12, 0, 46, -6, 6);
      detail(vaneGrp, HAZARD_YEL, side * 29, 96, 0, 9, 9, 9, 0, sphere);
    }
    const vaneSpin = group(vaneGrp, 0, 114, 0);
    detail(vaneSpin, HAZARD_YEL, 0, 0, 0, 72, 7, 5);
    detail(vaneSpin, SIGNAL_RED, 34, 0, 0, 18, 22, 5, -Math.PI / 2, cone);
    detail(vaneSpin, CREAM, -32, 0, 0, 22, 18, 4);
    detail(vaneSpin, COPPER, -13, 17, 0, 29, 20, 11, 0.22, sphere);
    detail(vaneSpin, HAZARD_YEL, -3, 27, 0, 15, 16, 11, 0, sphere);
    detail(vaneSpin, INK, 0, 29, 0, 3, 3, 12, 0, sphere);
    detail(vaneSpin, SIGNAL_RED, -6, 35, 0, 13, 8, 7, 0.3, sphere);
    detail(vaneSpin, COPPER, 8, 26, 0, 8, 11, 7, -Math.PI / 2, cone);
    detail(vaneSpin, SIGNAL_RED, -26, 22, 0, 11, 25, 8, 0.78, sphere);
    stripedPad(vaneGrp, -26, 8, 6, 48, 12, 32, 4);
    const vaneSpark = new THREE.Mesh(sphere, sparkMat);
    vaneSpark.position.set(0, 124, 0);
    vaneSpark.scale.setScalar(13);
    vaneGrp.add(vaneSpark);

    // Smoothly interpolated cloud render state (eliminates every 1-frame pop-in / pop-out / stun snap / chasm dip!)
    let cloudAlt = 345;
    let cloudScale = 0.88;
    let cloudOpacity = 0;
    let cloudGroundY = b.ridgeGroundY(b.supercellX);

    moves.push((r, t, alpha) => {
      const gx = sim.gary.x;
      const idleApproaching = r.supercellState === 'idle' && gx > 10150;
      const vaneAge = r.vaneStruckAt >= 0 ? (sim.now - r.vaneStruckAt) / 1000 : -1;
      const shattering = r.supercellState === 'dissipated' && vaneAge >= 0 && vaneAge < 1.45;
      const active = r.supercellState !== 'idle' && r.supercellState !== 'dissipated';

      const targetAlt = r.supercellState === 'idle'
        ? 345
        : r.supercellState === 'stunned'
          ? 360
          : r.supercellYielding
            ? 410
            : r.supercellState === 'locking'
              ? 275
              : 300;
      const targetScale = r.supercellState === 'idle'
        ? 0.86
        : r.supercellState === 'stunned'
          ? 0.85
          : r.supercellState === 'locking'
            ? 1.05
            : 1.0;
      const targetOp = shattering
        ? Math.max(0, 1 - vaneAge / 1.35)
        : active
          ? 1
          : idleApproaching
            ? THREE.MathUtils.smoothstep(gx, 10150, sc.startX - 40) * 0.92
            : 0;

      cloudAlt += (targetAlt - cloudAlt) * 0.08;
      cloudScale += (targetScale - cloudScale) * 0.09;
      cloudOpacity += (targetOp - cloudOpacity) * (shattering ? 0.25 : 0.1);

      const sx = r.supercellState === 'idle'
        ? sc.startX + 40
        : THREE.MathUtils.lerp(r.previousSupercellX, r.supercellX, alpha);
      // Track ridge rim height (ignoring chasm floor drops!) with gentle smoothing so the cloud glides cleanly over bridges.
      const targetGroundY = r.ridgeGroundY(sx);
      cloudGroundY += (targetGroundY - cloudGroundY) * 0.14;

      const showCloud = cloudOpacity > 0.02;
      supercellGrp.visible = showCloud;
      if (showCloud) {
        const sy = -cloudGroundY + cloudAlt + Math.sin(t * 2.1) * 9 + (shattering ? vaneAge * 130 : 0) + r.supercellGustRecoil * 16;
        supercellGrp.position.set(sx, sy, -18);
        supercellGrp.rotation.z = THREE.MathUtils.clamp(-r.supercellPushVx * 0.016, -0.24, 0.24);
        supercellGrp.scale.set(
          cloudScale * (1 + r.supercellGustRecoil * 0.14),
          cloudScale * (1 - r.supercellGustRecoil * 0.1),
          cloudScale,
        );

        const charged = r.supercellState === 'locking' || r.supercellState === 'striking';
        const flicker = charged ? 0.72 + Math.sin(t * 28) * 0.28 + Math.sin(t * 47) * 0.14 : 0.22 + Math.sin(t * 3) * 0.08;
        cellGlowMat.emissiveIntensity = r.supercellState === 'stunned' ? 0.08 : flicker;
        cellBaseMat.opacity = cloudOpacity;
        cellMidMat.opacity = cloudOpacity;
        cellCrownMat.opacity = cloudOpacity;
        cellRimMat.opacity = cloudOpacity;
        cellGlowMat.opacity = cloudOpacity * (charged ? 0.86 : 0.42);

        // Gently breathe billows (or burst them apart cleanly on Weather-Vane shatter!)
        const burst = shattering ? vaneAge * 115 : 0;
        for (let i = 0; i < cloudPuffs.length; i++) {
          const cp = cloudPuffs[i];
          const breathe = 1 + Math.sin(t * 1.9 + i * 1.3) * 0.035;
          cp.mesh.position.set(
            cp.bx + (shattering ? Math.sign(cp.bx || (i % 2 ? 1 : -1)) * burst * 0.85 : 0),
            cp.by + (shattering ? Math.abs(cp.by) * vaneAge * 0.6 : 0),
            cp.bz,
          );
          cp.mesh.scale.set(cp.sx * breathe, cp.sy * breathe, cp.sz * breathe);
        }
        glowCoreL.scale.x = 138 + (charged ? Math.sin(t * 24) * 20 : 0);
        glowCoreR.scale.x = 74 + (charged ? Math.cos(t * 22) * 14 : 0);

        // Animate diagonal rain streaks falling beneath the cloud (only once cloud is actively stalking!)
        const rainOp = !active || shattering ? 0 : cloudOpacity * (r.supercellState === 'stunned' ? 0.08 : 0.34);
        rainMat.opacity = rainOp;
        for (let i = 0; i < rainStreaks.length; i++) {
          const rs = rainStreaks[i];
          rs.mesh.visible = rainOp > 0.02;
          if (!rs.mesh.visible) continue;
          const u = (t * 1.65 + rs.phase) % 1;
          rs.mesh.position.set(rs.x0 - u * 44, -44 - u * 230, rs.z);
        }
      }

      // Ground targeting & vertical static leader beam ONLY while actively 'locking'!
      const locking = r.supercellState === 'locking';
      const caught = locking && !!r.supercellRodLocked;
      targetReticle.visible = locking;
      leaderRig.group.visible = locking && !caught;
      rodCatchRig.group.visible = caught;
      if (locking) {
        const tx = r.supercellTargetX;
        const ty = -r.ridgeGroundY(tx) + 5;
        const prog = THREE.MathUtils.clamp((sim.now - r.supercellLockAt) / BLUNDER.supercellTelegraphMs, 0, 1);
        const cx = THREE.MathUtils.lerp(r.previousSupercellX, r.supercellX, alpha);
        const cy = -cloudGroundY + cloudAlt - 32;

        targetReticle.position.set(tx, ty, 6);
        outerRing.material = caught ? reticleCaughtMat : reticleWarnMat;
        innerRing.material = caught ? reticleCaughtMat : reticleGoldMat;
        outerRing.scale.setScalar(BLUNDER.supercellStrikeRadius * (1.1 - prog * 0.22));
        innerRing.scale.setScalar(BLUNDER.supercellStrikeRadius * (0.25 + (1 - prog) * 0.58));

        risingSparks.forEach((sp, i) => {
          const su = (t * 2.4 + i * 0.25) % 1;
          const ang = i * 1.57 + t * 4;
          sp.position.set(Math.cos(ang) * 28 * (1 - su), 6 + su * 54, Math.sin(ang) * 16);
          sp.scale.setScalar((1 - su) * (6 + prog * 5));
        });

        if (caught && r.supercellRodLocked) {
          // Immediately snap a crackling cyan-gold capture arc to the player's Earth pillar!
          rodCatchRig.update(cx, cy, r.supercellRodLocked.x, -r.supercellRodLocked.y, 4.5 + prog * 4.5, Math.floor(t * 20), 0.72);
        } else {
          // Thin flickering vertical static leader connecting cloud belly straight down to the ground target!
          leaderRig.update(cx, cy, tx, ty, 2.2 + prog * 4.2, Math.floor(t * 16), 0.45);
        }
      }

      const boltAge = (sim.now - r.supercellStrikeAt) / 1000;
      const boltActive = boltAge >= 0 && boltAge < 0.34;
      boltRig.group.visible = boltActive;
      shockwave.visible = boltActive;
      if (boltActive) {
        const endX = r.supercellRodPos ? r.supercellRodPos.x : r.supercellTargetX;
        const endY = r.supercellRodPos ? -r.supercellRodPos.y : -r.ridgeGroundY(r.supercellTargetX);
        const startX = r.supercellX;
        const startY = -cloudGroundY + cloudAlt - 28;
        const w = (1 - boltAge / 0.34) * 16;
        boltRig.update(startX, startY, endX, endY, w, Math.floor(t * 24), 1);
        shockwave.position.set(endX, endY + 4, 6);
        shockwave.scale.setScalar(22 + (boltAge / 0.34) * 115);
      }

      arcRig.group.visible = boltActive && !!r.supercellRodPos && !!r.supercellArcTarget;
      if (arcRig.group.visible && r.supercellRodPos && r.supercellArcTarget) {
        arcRig.update(
          r.supercellRodPos.x,
          -r.supercellRodPos.y,
          r.supercellArcTarget.x,
          -r.supercellArcTarget.y,
          10 * (1 - boltAge / 0.34),
          Math.floor(t * 28) + 7,
          0.9,
        );
      }

      const vaneSpinRate = r.vaneStruckAt >= 0 ? 18 : 2.8;
      vaneSpin.rotation.y = t * vaneSpinRate;
      vaneSpark.scale.setScalar(r.vaneStruckAt >= 0 ? 22 + Math.sin(t * 25) * 6 : 11 + Math.sin(t * 8) * 3);
    });

    // =========================================================================
    // POOLED TYPED DEBRIS SYSTEM (72 meshes, zero per-burst allocations)
    // =========================================================================
    const debrisMeshes: THREE.Mesh[] = [];
    const kindMat = {
      wood: part(cube, OAK_LIGHT, { outline: false, castShadow: false }).material as THREE.Material,
      honey: honeyMat,
      apple: part(sphere, APPLE_RED, { outline: false, castShadow: false }).material as THREE.Material,
      straw: part(cube, STRAW, { outline: false, castShadow: false }).material as THREE.Material,
      leaf: part(cube, LEAF_RUST, { outline: false, castShadow: false }).material as THREE.Material,
      rock: part(rockGeo, STONE_DARK, { outline: false, castShadow: false }).material as THREE.Material,
      spark: sparkMat,
      water: splashDebrisMat,
      shingle: part(cube, DEEP_RED, { outline: false, castShadow: false }).material as THREE.Material,
    };
    const kindGeo = {
      wood: cube,
      honey: sphere,
      apple: sphere,
      straw: cube,
      leaf: cube,
      rock: rockGeo,
      spark: cube,
      water: sphere,
      shingle: cube,
    };
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(cube, kindMat.wood);
      m.visible = false;
      root.add(m);
      debrisMeshes.push(m);
    }
    moves.push((r) => {
      const now = sim.now;
      for (let i = 0; i < debrisMeshes.length; i++) {
        const d = r.debris[i];
        const m = debrisMeshes[i];
        if (!d) {
          m.visible = false;
          continue;
        }
        const fade = Math.max(0, 1 - (now - d.born) / Math.max(1, d.life));
        m.visible = fade > 0.02;
        if (!m.visible) continue;
        if (m.geometry !== kindGeo[d.kind]) m.geometry = kindGeo[d.kind];
        if (m.material !== kindMat[d.kind]) m.material = kindMat[d.kind];
        m.position.set(d.x, -d.y, (d.seed - 0.5) * 32);
        m.rotation.set(d.angle * 0.5, d.angle * 0.3, -d.angle);
        const s = d.size * (0.45 + fade * 0.55);
        if (d.kind === 'wood') m.scale.set(22 * s, 6 * s, 7 * s);
        else if (d.kind === 'shingle') m.scale.set(16 * s, 4 * s, 12 * s);
        else if (d.kind === 'spark') m.scale.set(16 * s, 4 * s, 4 * s);
        else if (d.kind === 'straw' || d.kind === 'leaf') m.scale.set(12 * s, 3 * s, 8 * s);
        else m.scale.set(10 * s, 10 * s, 10 * s);
      }
    });
  }

  private p2Barrel: THREE.Group | null = null;
  private p2FlumeLog: THREE.Group | null = null;
  private p2BowWake: THREE.Mesh | null = null;

  private ensureP2Barrel(): THREE.Group {
    if (this.p2Barrel) return this.p2Barrel;
    const g = group(this.root, 0, 0, 0);
    buildHoneyBarrelMesh(g, 0x5cc8ff);
    this.p2Barrel = g;
    return g;
  }

  private ensureP2FlumeLog(): THREE.Group {
    if (this.p2FlumeLog) return this.p2FlumeLog;
    const g = group(this.root, 0, 0, 0);
    this.p2BowWake = buildFlumeLogMesh(g, 0x5cc8ff);
    this.p2FlumeLog = g;
    return g;
  }

  private clear() {
    this.root.clear();
    this.moves = [];
    this.p2Barrel = null;
    this.p2FlumeLog = null;
    this.p2BowWake = null;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.root);
  }

  private poseBlunderRider(
    rig: GaryRig,
    g: Gary,
    r: BlunderRiderState,
    t: number,
    alpha: number,
    supercellLocking: boolean,
  ) {
    if (r.ride === 'barrel') {
      const bx = THREE.MathUtils.lerp(r.previousBarrelX, r.barrelX, alpha);
      const by = THREE.MathUtils.lerp(r.previousBarrelY, r.barrelY, alpha);
      const runCycle = t * 18;
      rig.root.position.set(toX(bx), toY(by - 23), 0);
      rig.root.rotation.z = Math.sin(runCycle * 0.5) * 0.14;
      rig.body.rotation.set(0, 1.24, 0);
      rig.body.position.y = 0.08 + Math.abs(Math.sin(runCycle)) * 0.07;
      rig.body.scale.setScalar(1);
      rig.hipL.rotation.x = Math.sin(runCycle) * 0.95;
      rig.hipR.rotation.x = -Math.sin(runCycle) * 0.95;
      rig.kneeL.rotation.x = Math.max(0, -Math.sin(runCycle)) * 0.85;
      rig.kneeR.rotation.x = Math.max(0, Math.sin(runCycle)) * 0.85;
      rig.torso.rotation.x = 0.12;
      rig.head.rotation.set(-0.1, 0, 0);
      rig.hat.rotation.set(-0.22 + Math.sin(runCycle) * 0.14, 0, 0);
      rig.shoulderL.rotation.set(0, 0, -2.0 + Math.sin(runCycle * 0.8) * 0.45);
      rig.shoulderR.rotation.set(0, 0, 2.0 + Math.sin(runCycle * 0.8) * 0.45);
      rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.35;
    } else if (r.ride === 'flume') {
      const lx = THREE.MathUtils.lerp(r.previousFlumeLogX, r.flumeLogX, alpha);
      const ly = THREE.MathUtils.lerp(r.previousFlumeLogY, r.flumeLogY, alpha);
      const hopping = g.y < flumeTroughY(g.x) - 52;
      if (!hopping) {
        const surfWave = Math.sin(t * 14) * 0.08;
        rig.root.position.set(toX(lx), toY(ly - 18), 0);
        rig.root.rotation.z = -0.22 + surfWave;
        rig.body.rotation.set(0, 0.72, 0);
        rig.body.position.y = 0.04;
        rig.body.scale.setScalar(1);
        rig.hipL.rotation.x = -0.55;
        rig.hipR.rotation.x = 0.45;
        rig.kneeL.rotation.x = 0.65;
        rig.kneeR.rotation.x = 0.55;
        rig.torso.rotation.x = -0.1;
        rig.head.rotation.set(0.05, 0.35, 0);
        rig.hat.rotation.set(-0.28, 0, 0);
        rig.shoulderL.rotation.set(-0.2, 0, -1.85 + surfWave * 2);
        rig.shoulderR.rotation.set(-0.2, 0, 1.85 + surfWave * 2);
        rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.4;
      }
    } else if (supercellLocking) {
      rig.hat.rotation.x = -0.55 + Math.sin(t * 36) * 0.14;
    }
  }

  /** Update BlunderView meshes and lock Gary's rig cleanly during Honey Barrel / Log Flume rides. */
  update(sim: Sim, rig: GaryRig, title: boolean, alpha = 1, reducedMotion = false, rig2?: GaryRig) {
    this.reducedMotion = reducedMotion;
    const b = sim.blunder;
    if (!b) {
      if (this.run) {
        this.clear();
        this.run = undefined;
        this.generation = -1;
      }
      this.root.visible = false;
      return;
    }
    if (b !== this.run || this.generation !== b.generation) {
      this.clear();
      this.run = b;
      this.generation = b.generation;
      this.build(sim, b);
    }
    this.root.visible = !title;
    const t = sim.now / 1000;
    shaderTime.value = t;
    fallsTime.value = reducedMotion ? 0 : t;
    for (const move of this.moves) move(b, t, alpha);

    const g = sim.gary;
    if (title) {
      if (this.p2Barrel) this.p2Barrel.visible = false;
      if (this.p2FlumeLog) this.p2FlumeLog.visible = false;
      return;
    }

    if (g.alive) {
      this.poseBlunderRider(rig, g, b.riderFor(1), t, alpha, b.supercellState === 'locking');
    }

    // Double Booking: outlined sky-blue-trimmed P2 barrel/flume visuals and full ride animations.
    if (sim.doubleBooking && sim.gary2 && rig2) {
      const g2 = sim.gary2;
      const r2 = b.riderFor(2);
      if (g2.alive && r2.ride === 'barrel') {
        const bx = THREE.MathUtils.lerp(r2.previousBarrelX, r2.barrelX, alpha);
        const by = THREE.MathUtils.lerp(r2.previousBarrelY, r2.barrelY, alpha);
        const ang = THREE.MathUtils.lerp(r2.previousBarrelAngle, r2.barrelAngle, alpha);
        const mesh = this.ensureP2Barrel();
        mesh.visible = true;
        mesh.position.set(bx, -by, 0);
        mesh.rotation.z = -ang;
      } else if (this.p2Barrel) {
        this.p2Barrel.visible = false;
      }
      if (g2.alive && r2.ride === 'flume') {
        const lx = THREE.MathUtils.lerp(r2.previousFlumeLogX, r2.flumeLogX, alpha);
        const ly = THREE.MathUtils.lerp(r2.previousFlumeLogY, r2.flumeLogY, alpha);
        const logAng = THREE.MathUtils.lerp(r2.previousFlumeLogAngle, r2.flumeLogAngle, alpha);
        const bob = r2.flumeLogFree ? 0 : Math.sin(t * 16) * 2.5;
        const mesh = this.ensureP2FlumeLog();
        mesh.visible = true;
        mesh.position.set(lx, -ly + bob, 0);
        mesh.rotation.z = -logAng;
        if (this.p2BowWake) this.p2BowWake.visible = !r2.flumeLogFree || !r2.flumeLogFloating;
      } else if (this.p2FlumeLog) {
        this.p2FlumeLog.visible = false;
      }
      if (g2.alive) {
        this.poseBlunderRider(rig2, g2, r2, t, alpha, b.supercellState === 'locking');
      }
    } else {
      if (this.p2Barrel) this.p2Barrel.visible = false;
      if (this.p2FlumeLog) this.p2FlumeLog.visible = false;
    }
  }
}

function buildHoneyBarrelMesh(parent: THREE.Object3D, hoopColor: number) {
  const bodyCyl = solid(parent, OAK_LIGHT, 0, 0, 0, 46, 48, 46, 0, cyl, 0.022);
  bodyCyl.rotation.x = Math.PI / 2;
  const endCapF = detail(parent, OAK_MID, 0, 0, 24.5, 42, 2, 42, 0, cyl);
  endCapF.rotation.x = Math.PI / 2;
  for (const zo of [-19, 0, 19]) {
    const hoop = detail(parent, hoopColor, 0, 0, zo, 48.5, 6.5, 48.5, 0, cyl);
    hoop.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    detail(parent, CREAM, Math.cos(a) * 16, Math.sin(a) * 16, 26.5, 11, 5, 2.5, a);
  }
  const bung = new THREE.Mesh(sphere, honeyMat);
  bung.position.set(0, 22, 0);
  bung.scale.set(14, 9, 14);
  parent.add(bung);
}

function buildFlumeLogMesh(parent: THREE.Object3D, bandColor: number): THREE.Mesh {
  solid(parent, CEDAR, 0, 0, 0, 24, 88, 24, -Math.PI / 2, cyl, 0.02);
  detail(parent, OAK_DARK, 0, 9, 0, 56, 5, 16);
  detail(parent, WOOD_GRAIN, 44, 0, 0, 20, 3, 20, -Math.PI / 2, cyl);
  detail(parent, WOOD_GRAIN, -44, 0, 0, 20, 3, 20, -Math.PI / 2, cyl);
  detail(parent, bandColor, 22, 0, 0, 27, 6, 27, -Math.PI / 2, cyl);
  detail(parent, bandColor, -22, 0, 0, 27, 6, 27, -Math.PI / 2, cyl);
  const bowWake = new THREE.Mesh(sphere, foamMat);
  bowWake.position.set(42, -6, 0);
  bowWake.scale.set(16, 10, 26);
  bowWake.renderOrder = 3;
  parent.add(bowWake);
  return bowWake;
}

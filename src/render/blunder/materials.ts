import * as THREE from 'three';
import { blunder } from '../../sim/levels/mt-blunder';
import type { BlunderRun } from '../../sim/blunder';
import type { Sim } from '../../sim/sim';
import { bakeStatic } from '../bake';
import { makeContactShadow, part } from '../materials';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  CYL_FINE_GEO as cyl,
  DODEC_GEO as rockGeo,
  SPHERE_GEO as sphere,
  basicMat,
  celMat,
  createBasicMat,
  createCelMat,
  makeGroup as group,
} from '../mountain-kit';

export type BlunderMove = (b: BlunderRun, t: number, alpha: number) => void;
export interface BlunderContext {
  root: THREE.Group;
  sim: Sim;
  moves: BlunderMove[];
  reducedMotion: () => boolean;
}

// Shared mountain-specific geometries — constructed once at module load so GPU counts stay flat across restarts.
export const ropeCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 7);
export const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 1, 8);
export const ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);

/** Unit contoured trapezoidal water basin (full width at top, tapered at bottom to hug sloped creek banks). */
export const trapezoidWaterGeo = (() => {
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
export const curvedWaterfallGeo = (() => {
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
export const shaderTime = { value: 0 };

/** Translucent depth-graded river/millpond water shader (replaces opaque cyan cubes). */
export const blunderWaterMat = new THREE.ShaderMaterial({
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
export const flumeRapidsMat = new THREE.ShaderMaterial({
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
export const waterfallShaderMat = new THREE.ShaderMaterial({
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
export const fallsTime = { value: 0 };
export function makeFallsMaterial(span: number) {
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
export const bridgeFalls = makeFallsMaterial(blunder.bridge.x2 - blunder.bridge.x1);
export const lookoutFalls = makeFallsMaterial(blunder.lookout.gorgeX2 - blunder.lookout.gorgeX1);

export const chasmBackMat = new THREE.ShaderMaterial({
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
export const canyonMistMat = new THREE.ShaderMaterial({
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

// Shared special materials (3-step cel ramp via mountain-kit; dynamic supercell materials stay uncached).
export const sparkMat = celMat(0xfff599, { emissive: 0xffe45e, emissiveIntensity: 0.95 });
export const honeyMat = celMat(0xe6a825, { emissive: 0xb06608, emissiveIntensity: 0.28 });
export const windowGlowMat = celMat(0xffd26a, { emissive: 0xd9841e, emissiveIntensity: 0.48 });
export const foamMat = basicMat(0xeaf8fb, 0.82);
export const boltCoreMat = basicMat(0xfaffff, 0.98);
export const boltGlowMat = basicMat(0x7ef0ff, 0.48);
export const rodArcCoreMat = basicMat(0xfff9c4, 0.96);
export const rodArcGlowMat = basicMat(0x4ef2d8, 0.52);
export const rainMat = createBasicMat(0xc2d4f0, 0.34);
export const reticleCaughtMat = basicMat(0x56f5d6, { opacity: 0.94, side: THREE.DoubleSide, depthTest: false });
export const reticleWarnMat = basicMat(0xff4b4b, { opacity: 0.95, side: THREE.DoubleSide, depthTest: false });
export const reticleGoldMat = basicMat(0xffd54f, { opacity: 0.92, side: THREE.DoubleSide, depthTest: false });
export const shockwaveMat = basicMat(0xaef6ff, { opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
export const smokeMat = basicMat(0x8e92a6, 0.42);
export const crackGlowMat = basicMat(0xff6230, 0.92);
export const splashDebrisMat = basicMat(0x7fdcf0, 0.85);

// Sculpted anvil supercell materials (uncached so live opacity/emissive animation never leaks across materials).
export const cellBaseMat = createCelMat(0x2a2e4c, { emissive: 0x15182d, emissiveIntensity: 0.42, transparent: true, opacity: 1 });
export const cellMidMat = createCelMat(0x44456e, { emissive: 0x222042, emissiveIntensity: 0.32, transparent: true, opacity: 1 });
export const cellCrownMat = createCelMat(0x676291, { emissive: 0x2f2854, emissiveIntensity: 0.24, transparent: true, opacity: 1 });
export const cellRimMat = createCelMat(0x998cc0, { emissive: 0x45356e, emissiveIntensity: 0.2, transparent: true, opacity: 1 });
export const cellGlowMat = createCelMat(0x446894, { emissive: 0x62d8ff, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });

// Unified Autumn-Storm Timber Reserve palette (harmonized with AUTUMN_STORM_TERRAIN in themes.ts).
export const CREAM = 0xdccfba;
export const WHITE = 0xe5dccb;
export const SIGNAL_RED = 0xa83834;
export const DEEP_RED = 0x752624;
export const HAZARD_YEL = 0xe5a928;
export const INK = 0x1e1c28;
export const TEAL_IRON = 0x354d62;
export const OAK_LIGHT = 0xbf864b;
export const OAK_MID = 0x945e30;
export const OAK_DARK = 0x613c20;
export const CEDAR = 0xa85f32;
export const WOOD_GRAIN = 0xd9ba8c;
export const WOOD_HEART = 0x966638;
export const ROPE_CREAM = 0xdccaa4;
export const PINE_TEAL = 0x2d4b73;
export const PINE_LIGHT = 0x3b5e8a;
export const COPPER = 0xc97b42;
export const INSULATOR = 0x5ba8ba;
export const STONE_LIGHT = 0x827d87;
export const STONE_MID = 0x5d5a6b;
export const STONE_DARK = 0x3b384a;
export const MOSS = 0x8c7238;
export const LEAF_GOLD = 0xd98e2b;
export const LEAF_RUST = 0xc24c2a;
export const APPLE_RED = 0xc43a3a;
export const STRAW = 0xdcb860;

/** Real 3D toon primitive with optional inverted-hull outline and shadow casting. */
export function solid(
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
export function detail(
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

export function beam(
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
export function millWheel() {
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
export function stripedPad(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, stripes = 5) {
  const g = group(parent, x, y, z);
  detail(g, OAK_DARK, 0, -h * 0.5 - 1.5, 0, w + 4, 3, d + 4);
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    detail(g, i % 2 === 0 ? HAZARD_YEL : INK, -w * 0.5 + (i + 0.5) * sw, 0, 0, sw + 0.3, h, d);
  }
  return g;
}

/** Shared soft contact shadow decal scaled in pixel space and pitched along slopeAngle. */
export function addShadow(parent: THREE.Object3D, x: number, y: number, z: number, rx: number, rz: number, slopeAngle = 0) {
  const s = makeContactShadow(1, 0.42);
  s.position.set(x, y + 1.5, z);
  s.rotation.set(-Math.PI / 2, 0, slopeAngle, 'ZYX');
  s.scale.set(rx, rz, 1);
  parent.add(s);
  return s;
}

/** Tuck mossy autumn stones & leaf clumps around a structure base so it blends naturally into the hillside. */
export function addBaseDressing(parent: THREE.Object3D, halfW: number, zBack = -12, seed = 1) {
  for (const s of [-1, 1] as const) {
    const rx = s * (halfW + 10 + (seed % 3) * 4);
    solid(parent, s < 0 ? STONE_MID : STONE_LIGHT, rx, 6, zBack + 16, 22, 14, 18, s * 0.16, rockGeo, 0.015, false);
    detail(parent, MOSS, rx, 12, zBack + 17, 15, 5, 14, s * 0.1, sphere);
    detail(parent, s < 0 ? LEAF_GOLD : LEAF_RUST, rx - s * 10, 4, zBack + 24, 16, 8, 12, 0, sphere);
  }
}

/** Small reed/cattail cluster flanking creeks and the flume plunge pool. */
export function addReedCluster(parent: THREE.Object3D, x: number, y: number, z: number, scale = 1) {
  const g = group(parent, x, y, z);
  for (let i = 0; i < 4; i++) {
    const h = (26 + (i % 3) * 10) * scale;
    detail(g, i % 2 ? MOSS : 0x6f6838, (i - 1.5) * 6 * scale, h * 0.5, (i % 2 ? 4 : -4), 3.2 * scale, h, 3.2 * scale, (i - 1.5) * 0.14, cone);
  }
  detail(g, OAK_DARK, 3 * scale, 34 * scale, 2, 5.5 * scale, 11 * scale, 5.5 * scale, -0.08, cyl);
}

/** Pitched gable roof with overhanging eaves, fascia trim, and tucked gable fill. */
export function addGableRoof(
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
export function makeBoltRig(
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
export function addWindow(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, trimColor = TEAL_IRON) {
  detail(parent, trimColor, x, y, z, w + 6, h + 6, 3);
  const pane = new THREE.Mesh(cube, windowGlowMat);
  pane.position.set(x, y, z + 1.2);
  pane.scale.set(w, h, 2.2);
  parent.add(pane);
  detail(parent, trimColor, x, y, z + 2.8, 3, h + 2, 2);
  detail(parent, trimColor, x, y, z + 2.8, w + 2, 3, 2);
}

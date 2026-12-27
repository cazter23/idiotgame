import * as THREE from 'three';
import { mirage } from '../sim/levels/mt-mirage';
import type { MirageDebrisKind, MirageRun } from '../sim/mirage';
import type { Sim } from '../sim/sim';
import { FRONT_Z, toLen, toX, toY } from './coords';
import { toonRamp } from './materials';

const POOL = 72;

// Shared module-level geometries (allocated once, zero GPU leaks across restarts or level swaps).
const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const TAPER_GEO = new THREE.CylinderGeometry(0.32, 0.54, 1, 4);
const CONE_GEO = new THREE.ConeGeometry(0.5, 1, 8);
const UMBRELLA_GEO = new THREE.ConeGeometry(0.5, 1, 8, 1, true);
const PYRAMID_GEO = new THREE.ConeGeometry(0.54, 1, 4);
const SPHERE_GEO = new THREE.SphereGeometry(0.5, 10, 8);
const OCT_GEO = new THREE.OctahedronGeometry(0.5, 0);
const RING_GEO = new THREE.TorusGeometry(0.5, 0.085, 8, 24);
const THIN_RING_GEO = new THREE.TorusGeometry(0.5, 0.045, 6, 20);
const DISC_GEO = new THREE.CylinderGeometry(0.5, 0.5, 0.16, 16);
const OPEN_CYL_GEO = new THREE.CylinderGeometry(1, 1.12, 1, 16, 1, true);
const PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const SAND_RIBBON_GEO = new THREE.PlaneGeometry(1, 1, 2, 14);

const toon = (color: number, opts?: { emissive?: number; emissiveIntensity?: number }) =>
  new THREE.MeshToonMaterial({
    color,
    gradientMap: toonRamp,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
  });

const basic = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });

// Mt. Mirage Anti-Sand-Soup Signal Palette:
// - Royal Lapis Blue & Oxidized Verdigris Teal = interactive temple clockwork & optical cradles
// - Dark Inked Bronze & Burnished Gold = frames, gears, baffles, hourglass & Eclipse Wheel
// - Bright Mirror Silver & Luminous Cyan-Gold = live reflected beams, Sun-Crystals & Eclipse shade
// - Cream Limestone & Cool Dusk Temple Stone = cut-away temple architecture clearly receding behind foreground
const LAPIS_MAT = toon(0x2458b8, { emissive: 0x0d255c, emissiveIntensity: 0.25 });
const LAPIS_DARK = toon(0x183978);
const VERDIGRIS_MAT = toon(0x2eb8a6, { emissive: 0x0b4c45, emissiveIntensity: 0.22 });
const BRONZE_DARK = toon(0x523c28);
const BRONZE_MID = toon(0x8c6438);
const GOLD_MAT = toon(0xf2c64c, { emissive: 0x5c3e08, emissiveIntensity: 0.25 });
const GOLD_BRIGHT = basic(0xffe680);
const LIMESTONE_LIGHT = toon(0xe9d8b4);
const LIMESTONE_MID = toon(0xcda976);
const COLONNADE_STONE = toon(0xd8bf98);
const COLONNADE_DADO = toon(0xc7a77d);
const COLONNADE_CAP = toon(0x526e96);
const GEAR_CAVITY_MAT = basic(0x30201a);
const MIRROR_SILVER = toon(0xeef7ff, { emissive: 0x5282b8, emissiveIntensity: 0.35 });
const INK_MAT = basic(0x1b1d2b);
const SAND_MAT = toon(0xf0c96c);
const GLASS_MAT = new THREE.MeshBasicMaterial({
  color: 0xdff6ff,
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
});
const SUN_SHAFT_MAT = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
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
      float edgeX = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
      float topFade = 1.0 - smoothstep(0.72, 1.0, vUv.y);
      float botFade = smoothstep(0.0, 0.28, vUv.y);
      gl_FragColor = vec4(1.0, 0.89, 0.56, 0.14 * edgeX * topFade * botFade);
      #include <colorspace_fragment>
    }`,
});
const ECLIPSE_AURA_MAT = new THREE.MeshBasicMaterial({
  color: 0x62ecff,
  transparent: true,
  opacity: 0.48,
  depthWrite: false,
});
const MIRAGE_FOAM_MAT = new THREE.MeshBasicMaterial({
  color: 0xbefcf8,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
});

const DEBRIS_MATS: Record<MirageDebrisKind, THREE.Material> = {
  sand: SAND_MAT,
  sandstone: LIMESTONE_MID,
  lapis: LAPIS_MAT,
  bronze: GOLD_MAT,
  sparkle: basic(0x7af8ee, 0.85),
  crystal: GOLD_BRIGHT,
};

/** Seamless curved GLSL sand-waterfall shader for the Colossal Hourglass (zero cylinder-ring banding). */
function makeSandStreamMat(): {
  mat: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uBend: { value: number };
    uFlow: { value: number };
    uFrozen: { value: number };
  };
} {
  const uniforms = {
    uTime: { value: 0 },
    uBend: { value: 0 },
    uFlow: { value: 1 },
    uFrozen: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uBend;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // uv.y = 1 at top spout, 0 at floor; parabolic wind bend grows cleanly toward the bottom.
        float drop = 1.0 - uv.y;
        vec3 pos = position;
        // Taper subtly wider as the sand plume falls.
        pos.x *= mix(0.84, 1.12, drop);
        pos.x += uBend * drop * drop;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFlow, uFrozen;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
        float topFade = 1.0 - smoothstep(0.92, 1.0, vUv.y);
        float botFade = smoothstep(0.0, 0.08, vUv.y);
        float t = uFrozen > 0.5 ? 0.0 : uTime;
        float streak1 = sin(vUv.x * 26.0 + sin(vUv.y * 14.0 + t * 14.0)) * 0.5 + 0.5;
        float streak2 = sin(vUv.x * 42.0 - vUv.y * 22.0 - t * 20.0) * 0.5 + 0.5;
        float grain = streak1 * 0.6 + streak2 * 0.4;
        vec3 warmSand = mix(vec3(0.84, 0.62, 0.28), vec3(0.99, 0.87, 0.54), grain);
        vec3 frozenSand = mix(vec3(0.45, 0.88, 0.96), vec3(0.82, 0.98, 1.0), grain);
        vec3 col = mix(warmSand, frozenSand, uFrozen);
        float strength = mix(clamp(uFlow, 0.0, 1.0), 0.92, uFrozen);
        float alpha = edge * topFade * botFade * strength * (0.72 + 0.28 * grain);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/** Shimmering heat-haze hologram shader for Mirage Oasis & Fake Sun decoys. */
function makeMirageHoloMat(hex: number, stripeHex?: number): {
  mat: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number } };
} {
  const uniforms = { uTime: { value: 0 } };
  const c1 = new THREE.Color(hex);
  const c2 = new THREE.Color(stripeHex ?? hex);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uColA: { value: c1 },
      uColB: { value: c2 },
      uStriped: { value: stripeHex !== undefined ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStriped;
      uniform vec3 uColA, uColB;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        float scan = 0.78 + 0.22 * sin(vWorldPos.y * 16.0 - uTime * 7.5);
        float shimmer = 0.85 + 0.15 * sin(vWorldPos.x * 5.0 + uTime * 5.0);
        float stripe = uStriped > 0.5 ? step(0.5, fract(vUv.x * 4.0)) : 0.0;
        vec3 col = mix(uColA, uColB, stripe) * (0.95 + 0.18 * scan);
        gl_FragColor = vec4(col, 0.72 * scan * shimmer);
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/** Feathered turquoise-gold Super-Updraft plume shader for Crystal-Charged Mirrors. */
function makeSolarPlumeMat(): {
  mat: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number }; uOpacity: { value: number } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float edge = pow(abs(dot(n, v)), 1.3);
        float botFade = smoothstep(0.0, 0.14, vUv.y);
        float topFade = 1.0 - smoothstep(0.65, 1.0, vUv.y);
        float swirl = sin(vUv.x * 18.85 + sin(vUv.y * 9.0 - uTime * 8.0)) * 0.5 + 0.5;
        vec3 col = mix(vec3(0.32, 0.9, 0.82), vec3(1.0, 0.86, 0.36), smoothstep(0.2, 0.9, swirl * 0.55 + (1.0 - vUv.y) * 0.55));
        float alpha = edge * botFade * topFade * uOpacity * (0.45 + 0.55 * swirl);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/** Framed box helper (behind-only ink backing so silhouettes read crisp without z-fighting). */
function framedBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  border = 0.06,
  castShadow = true,
): THREE.Group {
  const g = new THREE.Group();
  const main = new THREE.Mesh(BOX_GEO, mat);
  main.scale.set(w, h, d);
  main.castShadow = castShadow;
  main.receiveShadow = true;
  g.add(main);
  if (border > 0) {
    const back = new THREE.Mesh(BOX_GEO, INK_MAT);
    back.scale.set(w + border * 2, h + border * 2, d * 0.45);
    back.position.z = -d * 0.36;
    back.castShadow = false;
    g.add(back);
  }
  return g;
}

/** Stepped sandstone footing plinth so vertical poles & pedestals anchor cleanly on sloped desert terrain. */
function makeSlopePlinth(x: number, groundY: number, z: number, width = 1.15): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, groundY, z);
  const base = new THREE.Mesh(BOX_GEO, LIMESTONE_MID);
  base.scale.set(width, 0.72, width);
  base.position.y = -0.22;
  base.receiveShadow = true;
  g.add(base);
  const cap = new THREE.Mesh(BOX_GEO, BRONZE_DARK);
  cap.scale.set(width * 0.78, 0.24, width * 0.78);
  cap.position.y = 0.22;
  g.add(cap);
  return g;
}

/** Build an overhead brass-and-lapis Temple Tether Arch with stepped plinths and bracketed hanger ring. */
function makeTempleArch(xPx: number, beamYPx: number, sim: Sim): THREE.Group {
  const g = new THREE.Group();
  const cx = toX(xPx);
  const beamY = toY(beamYPx);
  const spanU = 2.6;
  for (const sign of [-1, 1] as const) {
    const px = xPx + sign * spanU * 40;
    const surfY = toY(sim.terrain.heightAt(px));
    const groundY = toY(sim.terrain.heightAt(px) + 140);
    const poleH = Math.max(2.0, beamY + 0.14 - groundY);
    const pole = framedBox(0.32, poleH, 0.32, BRONZE_DARK, 0.03, false);
    pole.position.set(toX(px), groundY + poleH * 0.5, -1.68);
    g.add(pole);
    g.add(makeSlopePlinth(toX(px), surfY, -1.68, 0.85));
  }
  const beam = framedBox(spanU * 2 + 0.8, 0.34, 0.42, LAPIS_MAT, 0.03, false);
  beam.position.set(cx, beamY, -1.55);
  g.add(beam);
  // Solid brass hanger bracket connecting the crossbeam forward and down to the gold ring (never floating!)
  const strutZ = new THREE.Mesh(BOX_GEO, BRONZE_MID);
  strutZ.scale.set(0.22, 0.2, 1.15);
  strutZ.position.set(cx, beamY - 0.06, -1.0);
  g.add(strutZ);
  const dropRod = new THREE.Mesh(CYL_GEO, GOLD_MAT);
  dropRod.scale.set(0.16, 0.42, 0.16);
  dropRod.position.set(cx, beamY - 0.24, -0.45);
  g.add(dropRod);
  const ring = new THREE.Mesh(RING_GEO, GOLD_MAT);
  ring.scale.setScalar(0.72);
  ring.position.set(cx, beamY - 0.62, -0.45);
  g.add(ring);
  return g;
}

interface MirrorRefs {
  pivot: THREE.Group;
  beamGroup: THREE.Group;
  beamCore: THREE.Mesh;
  beamGlow: THREE.Mesh;
  beamCoreMat: THREE.MeshBasicMaterial;
  beamGlowMat: THREE.MeshBasicMaterial;
  flare: THREE.Mesh;
  flareMat: THREE.MeshBasicMaterial;
  crystal: THREE.Mesh;
  crystalRing: THREE.Mesh;
  crystalMat: THREE.MeshToonMaterial;
  plumeMesh: THREE.Mesh;
  plumeUniforms: { uTime: { value: number }; uOpacity: { value: number } };
  plumeRings: THREE.Mesh[];
  stasisRing: THREE.Mesh;
}

/**
 * 3D view for Mt. Mirage (CASE #005 · SANDS OF OVERTIME):
 * - Act 1: Shimmering Mirage Oasis hologram, Tipping Lapis Obelisk, Swiveling Bronze Sun-Baffle
 * - Act 2: Textured Cut-Away Sun-Clock Temple colonnade & sun-shafts, compact Colossal Pouring Hourglass
 *          with seamless GLSL sand waterfall, Hall of Reflecting Mirrors (#1) + mounted Sun-Crystal
 * - Act 3: Recessed front-cliff turning bronze clockwork gears, Mirage Fake Sun, z-fight-free Eclipse Wheel,
 *          and elevated Grand Capstone Mirror (#2) Sun-Dial Alignment climax.
 */
export class MirageView {
  private readonly root = new THREE.Group();
  private builtFor: MirageRun | null = null;
  private disposables: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private time = 0;

  private mirageGroups: THREE.Group[] = [];
  private holoUniforms: { uTime: { value: number } }[] = [];
  private obeliskPivot: THREE.Group | null = null;
  private bafflePivot: THREE.Group | null = null;
  private baffleAura: THREE.Mesh | null = null;
  private hourglassTopSand: THREE.Mesh | null = null;
  private hourglassBotSand: THREE.Mesh | null = null;
  private hourglassLever: THREE.Group | null = null;
  private sandRibbon: THREE.Mesh | null = null;
  private sandUniforms: {
    uTime: { value: number };
    uBend: { value: number };
    uFlow: { value: number };
    uFrozen: { value: number };
  } | null = null;
  private sandSplash: THREE.Mesh | null = null;
  private mirrorRefs: MirrorRefs[] = [];
  private eclipseRingGroup: THREE.Group | null = null;
  private eclipseAura: THREE.Mesh | null = null;
  private cliffGears: THREE.Group[] = [];
  private debrisMeshes: THREE.Mesh[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.name = 'mirageSetPieces';
    scene.add(this.root);
  }

  private clear() {
    this.root.clear();
    for (const m of this.disposables) m.dispose();
    this.disposables.length = 0;
    for (const tx of this.textures) tx.dispose();
    this.textures.length = 0;
    this.mirageGroups = [];
    this.holoUniforms = [];
    this.obeliskPivot = null;
    this.bafflePivot = null;
    this.baffleAura = null;
    this.hourglassTopSand = null;
    this.hourglassBotSand = null;
    this.hourglassLever = null;
    this.sandRibbon = null;
    this.sandUniforms = null;
    this.sandSplash = null;
    this.mirrorRefs = [];
    this.eclipseRingGroup = null;
    this.eclipseAura = null;
    this.cliffGears = [];
    this.debrisMeshes = [];
    this.builtFor = null;
  }

  private build(sim: Sim, run: MirageRun) {
    this.clear();
    this.builtFor = run;

    // -----------------------------------------------------------------------
    // 1. SHIMMERING MIRAGES (Oasis over Quicksand #1 + Fake Sun on Pyramid Tier 2)
    // -----------------------------------------------------------------------
    const holoWater = makeMirageHoloMat(0x28e6d8);
    const holoFrond = makeMirageHoloMat(0x38d89e);
    const holoUmbrella = makeMirageHoloMat(0x2de8dc, 0xffdf7a);
    const holoGold = makeMirageHoloMat(0xffe066);
    this.disposables.push(holoWater.mat, holoFrond.mat, holoUmbrella.mat, holoGold.mat);
    this.holoUniforms.push(holoWater.uniforms, holoFrond.uniforms, holoUmbrella.uniforms, holoGold.uniforms);

    for (const def of mirage.mirages) {
      const g = new THREE.Group();
      g.position.set(toX(def.x), toY(def.y), -0.35);
      if (def.kind === 'oasis') {
        // Shimmering turquoise oasis pool sized cleanly inside the basin walls (never clips aqueduct pillars!)
        const pool = new THREE.Mesh(DISC_GEO, holoWater.mat);
        pool.scale.set(8.6, 0.2, 2.25);
        pool.position.set(0, 0.24, 0.06);
        pool.renderOrder = 3;
        g.add(pool);
        const ripple = new THREE.Mesh(THIN_RING_GEO, MIRAGE_FOAM_MAT);
        ripple.rotation.x = Math.PI * 0.5;
        ripple.scale.set(7.4, 1.95, 1);
        ripple.position.set(0, 0.32, 0.06);
        ripple.renderOrder = 4;
        g.add(ripple);

        // Curved holographic desert palm with arched trunk & 6 two-segment drooping fronds
        const palmGroup = new THREE.Group();
        palmGroup.position.set(-2.25, 0.22, -0.28);
        const seg1 = new THREE.Mesh(CYL_GEO, holoGold.mat);
        seg1.scale.set(0.24, 1.05, 0.24);
        seg1.position.set(0, 0.52, 0);
        seg1.rotation.z = -0.14;
        palmGroup.add(seg1);
        const seg2 = new THREE.Mesh(CYL_GEO, holoGold.mat);
        seg2.scale.set(0.18, 1.0, 0.18);
        seg2.position.set(0.18, 1.44, 0);
        seg2.rotation.z = -0.28;
        palmGroup.add(seg2);
        const crown = new THREE.Mesh(SPHERE_GEO, holoGold.mat);
        crown.scale.setScalar(0.32);
        crown.position.set(0.32, 1.92, 0);
        palmGroup.add(crown);
        for (let i = 0; i < 6; i++) {
          const yaw = (i / 6) * Math.PI * 2 + 0.25;
          const frondPivot = new THREE.Group();
          frondPivot.position.set(0.32, 1.96, 0);
          frondPivot.rotation.y = yaw;
          const inner = new THREE.Mesh(CONE_GEO, holoFrond.mat);
          inner.rotation.z = -Math.PI * 0.38;
          inner.scale.set(0.26, 0.85, 0.14);
          inner.position.set(0.38, 0.18, 0);
          frondPivot.add(inner);
          const outer = new THREE.Mesh(CONE_GEO, holoFrond.mat);
          outer.rotation.z = -Math.PI * 0.64;
          outer.scale.set(0.22, 0.82, 0.12);
          outer.position.set(0.95, 0.04, 0);
          frondPivot.add(outer);
          palmGroup.add(frondPivot);
        }
        g.add(palmGroup);

        // Ribbed striped holographic beach umbrella with finial
        const pole = new THREE.Mesh(CYL_GEO, holoGold.mat);
        pole.scale.set(0.12, 1.55, 0.12);
        pole.position.set(2.0, 0.96, -0.24);
        pole.rotation.z = 0.08;
        g.add(pole);
        const umbrella = new THREE.Mesh(UMBRELLA_GEO, holoUmbrella.mat);
        umbrella.scale.set(1.85, 0.56, 1.85);
        umbrella.position.set(1.94, 1.7, -0.24);
        umbrella.rotation.z = 0.08;
        g.add(umbrella);
        const finial = new THREE.Mesh(SPHERE_GEO, holoGold.mat);
        finial.scale.setScalar(0.22);
        finial.position.set(1.92, 2.0, -0.24);
        g.add(finial);
      } else {
        // Fake Shortcut Sun mirage on Pyramid Tier 2 (floating mini-sun with concentric shimmer rings)
        const sunDisc = new THREE.Mesh(SPHERE_GEO, holoGold.mat);
        sunDisc.scale.setScalar(1.32);
        g.add(sunDisc);
        const halo = new THREE.Mesh(RING_GEO, holoWater.mat);
        halo.scale.setScalar(2.05);
        g.add(halo);
        const outerShimmer = new THREE.Mesh(THIN_RING_GEO, holoGold.mat);
        outerShimmer.scale.setScalar(2.65);
        outerShimmer.position.z = -0.06;
        g.add(outerShimmer);
      }
      this.root.add(g);
      this.mirageGroups.push(g);
    }

    // -----------------------------------------------------------------------
    // 2. TIPPING LAPIS OBELISK (x = 1885, cleanly left of Aqueduct pillar)
    // -----------------------------------------------------------------------
    const ob = mirage.obelisk;
    const obX = toX(ob.x);
    const obBaseY = toY(ob.groundY);
    const obLenU = toLen(ob.length);

    const plinth = framedBox(1.45, 1.6, 1.45, BRONZE_DARK, 0.04, false);
    plinth.position.set(obX, obBaseY - 0.72, -0.25);
    this.root.add(plinth);

    const obPivot = new THREE.Group();
    obPivot.position.set(obX, obBaseY + 0.08, -0.05);
    const shaft = new THREE.Mesh(TAPER_GEO, LIMESTONE_LIGHT);
    shaft.scale.set(1.18, obLenU * 0.88, 1.18);
    shaft.position.set(0, obLenU * 0.44, 0);
    shaft.rotation.y = Math.PI * 0.25;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    obPivot.add(shaft);

    for (let i = 0; i < 4; i++) {
      const band = framedBox(0.95 - i * 0.08, 0.34, 0.96 - i * 0.08, LAPIS_MAT, 0.03, false);
      band.position.set(0, obLenU * (0.18 + i * 0.2), 0);
      obPivot.add(band);
    }
    const tip = new THREE.Mesh(PYRAMID_GEO, GOLD_MAT);
    tip.scale.set(0.76, obLenU * 0.14, 0.76);
    tip.position.set(0, obLenU * 0.94, 0);
    tip.rotation.y = Math.PI * 0.25;
    tip.castShadow = true;
    obPivot.add(tip);

    this.root.add(obPivot);
    this.obeliskPivot = obPivot;

    // -----------------------------------------------------------------------
    // 3. SWIVELING BRONZE SUN-BAFFLE (x = 3060, y = 4745)
    // -----------------------------------------------------------------------
    const bDef = mirage.sunBaffle;
    const bx = toX(bDef.x);
    const by = toY(bDef.y);
    const bSurfY = toY(sim.terrain.heightAt(bDef.x));
    const bGroundY = toY(sim.terrain.heightAt(bDef.x) + 120);
    const bPoleH = Math.max(1.8, by - bGroundY);

    const bPedestal = framedBox(0.55, bPoleH, 0.55, BRONZE_DARK, 0.03, false);
    bPedestal.position.set(bx, bGroundY + bPoleH * 0.5, -1.15);
    this.root.add(bPedestal);
    this.root.add(makeSlopePlinth(bx, bSurfY, -1.15, 1.1));

    const bCollar = framedBox(0.95, 0.48, 0.95, LAPIS_MAT, 0.03, false);
    bCollar.position.set(bx, by, -1.05);
    this.root.add(bCollar);

    const bPivot = new THREE.Group();
    bPivot.position.set(bx, by, -0.15);
    const vaneW = toLen(bDef.width);
    const vaneH = toLen(bDef.thickness);
    const vane = framedBox(vaneW, vaneH, 1.35, LAPIS_MAT, 0.04, true);
    bPivot.add(vane);
    const trim = framedBox(vaneW + 0.14, vaneH * 0.45, 1.46, GOLD_MAT, 0, false);
    trim.position.y = vaneH * 0.35;
    bPivot.add(trim);
    const bAura = new THREE.Mesh(THIN_RING_GEO, ECLIPSE_AURA_MAT);
    bAura.scale.set(vaneW * 0.92, vaneW * 0.4, 1);
    bAura.rotation.x = Math.PI * 0.5;
    bAura.visible = false;
    bPivot.add(bAura);
    this.root.add(bPivot);
    this.bafflePivot = bPivot;
    this.baffleAura = bAura;

    // -----------------------------------------------------------------------
    // 4. CUT-AWAY SUN-CLOCK TEMPLE ARCHITECTURE (Act 2: x = 3540 .. 7660)
    // Cool-recessed ashlar masonry behind z = -2.0 so foreground reads crisply.
    // -----------------------------------------------------------------------
    const ts = mirage.templeSpan;
    for (const gateX of [ts.entryGateX, ts.exitGateX]) {
      const gx = toX(gateX);
      const surfY = toY(sim.terrain.heightAt(gateX));
      const gy = toY(sim.terrain.heightAt(gateX) + 120);
      for (const side of [-1, 1] as const) {
        const px = gx + side * 1.9;
        // Tapered sandstone pylon tower (no stark pitch-black side boxes) + stepped plinth on the slope
        const pylon = new THREE.Mesh(TAPER_GEO, LIMESTONE_MID);
        pylon.scale.set(2.1, 7.6, 1.7);
        pylon.rotation.y = Math.PI * 0.25;
        pylon.position.set(px, gy + 3.8, -2.55);
        pylon.receiveShadow = true;
        this.root.add(pylon);
        const plinthY = toY(sim.terrain.heightAt(gateX + side * 76));
        this.root.add(makeSlopePlinth(px, plinthY, -2.55, 2.0));
        const lapisStrip = new THREE.Mesh(BOX_GEO, LAPIS_MAT);
        lapisStrip.scale.set(1.62, 0.46, 1.42);
        lapisStrip.position.set(px, gy + 6.55, -2.48);
        this.root.add(lapisStrip);
        const goldTrim = new THREE.Mesh(BOX_GEO, GOLD_MAT);
        goldTrim.scale.set(1.68, 0.16, 1.48);
        goldTrim.position.set(px, gy + 6.86, -2.46);
        this.root.add(goldTrim);
      }
      const lintel = framedBox(6.1, 1.05, 1.5, LAPIS_DARK, 0.04, false);
      lintel.position.set(gx, gy + 7.72, -2.42);
      this.root.add(lintel);
      const lintelCap = new THREE.Mesh(BOX_GEO, GOLD_MAT);
      lintelCap.scale.set(6.35, 0.22, 1.6);
      lintelCap.position.set(gx, gy + 8.32, -2.4);
      this.root.add(lintelCap);
      const sunMedallion = new THREE.Mesh(DISC_GEO, GOLD_MAT);
      sunMedallion.rotation.x = Math.PI * 0.5;
      sunMedallion.scale.set(1.05, 0.5, 1.05);
      sunMedallion.position.set(gx, gy + 7.72, -1.62);
      this.root.add(sunMedallion);
      void surfY;
    }

    // Sunlit Open-Air Sun-Clock Temple Colonnade (zero dark brick backwall — desert sky & pyramids shine cleanly through!)
    const colStart = ts.x1 + 180;
    const colEnd = ts.x2 - 160;
    const colStep = 460;
    const colXs: number[] = [];
    for (let px = colStart; px <= colEnd; px += colStep) colXs.push(px);
    const colSurfYs = colXs.map((px) => toY(sim.terrain.heightAt(px)));
    const colFloorYs = colXs.map((px) => toY(sim.terrain.heightAt(px) + 120));
    const colH = 8.4;
    // Match both columns of every lintel-capped bay to the higher column's top so lotus capitals sit flush with zero air gaps!
    const colTopYs = colFloorYs.map((fy) => fy + colH);
    for (let i = 0; i < colXs.length - 1; i += 2) {
      const bayTopY = Math.max(colFloorYs[i], colFloorYs[i + 1]) + colH;
      colTopYs[i] = bayTopY;
      colTopYs[i + 1] = bayTopY;
    }

    for (let i = 0; i < colXs.length; i++) {
      const cx = toX(colXs[i]);
      const surfY = colSurfYs[i];
      const floorY = colFloorYs[i];
      const topY = colTopYs[i];
      const shaftH = Math.max(colH, topY - floorY);

      // Low carved pale-sandstone parapet wall along the column bases (keeps horizon & sky 100% open!)
      if (i + 1 < colXs.length) {
        const midSurfY = Math.min(surfY, colSurfYs[i + 1]);
        const parapet = new THREE.Mesh(BOX_GEO, COLONNADE_DADO);
        parapet.scale.set(toLen(colStep + 14), 1.35, 0.55);
        parapet.position.set(cx + toLen(colStep * 0.5), midSurfY + 0.12, -5.0);
        this.root.add(parapet);
      }

      // Slender sunlit limestone colonnade column with stepped footing & muted lapis lotus capital
      const col = new THREE.Mesh(CYL_GEO, COLONNADE_STONE);
      col.scale.set(0.76, shaftH, 0.76);
      col.position.set(cx, floorY + shaftH * 0.5, -4.65);
      col.receiveShadow = true;
      this.root.add(col);
      this.root.add(makeSlopePlinth(cx, surfY, -4.65, 1.25));
      const cap = new THREE.Mesh(BOX_GEO, COLONNADE_CAP);
      cap.scale.set(1.26, 0.46, 1.15);
      cap.position.set(cx, topY + 0.14, -4.62);
      this.root.add(cap);

      // Alternating weathered overhead sandstone architrave lintels seated directly on both flush capitals
      if (i % 2 === 0 && i + 1 < colXs.length) {
        const lintelY = topY + 0.62;
        const lintel = new THREE.Mesh(BOX_GEO, COLONNADE_STONE);
        lintel.scale.set(toLen(colStep + 48), 0.72, 0.85);
        lintel.position.set(cx + toLen(colStep * 0.5), lintelY, -4.65);
        this.root.add(lintel);
        const trim = new THREE.Mesh(BOX_GEO, COLONNADE_CAP);
        trim.scale.set(toLen(colStep + 56), 0.22, 0.94);
        trim.position.set(cx + toLen(colStep * 0.5), lintelY + 0.44, -4.62);
        this.root.add(trim);

        const shaftMesh = new THREE.Mesh(PLANE_GEO, SUN_SHAFT_MAT);
        shaftMesh.scale.set(2.6, 8.2, 1);
        shaftMesh.position.set(cx + 2.4, floorY + 4.8, -3.5);
        shaftMesh.rotation.z = -0.32;
        shaftMesh.renderOrder = 2;
        this.root.add(shaftMesh);
      }
    }

    // -----------------------------------------------------------------------
    // 5. COMPACT COLOSSAL HOURGLASS CISTERN (both bulbs fit cleanly inside 720p!)
    // -----------------------------------------------------------------------
    const hg = mirage.hourglass;
    const hgx = toX(hg.spoutX);
    const hgSpoutY = toY(hg.spoutY);
    const hgCenterY = hgSpoutY + 1.85;

    const hgGroup = new THREE.Group();
    hgGroup.position.set(hgx, hgCenterY, -1.75);

    for (const cy of [1.72, -1.72]) {
      const capBox = framedBox(3.4, 0.4, 1.85, BRONZE_DARK, 0.04, false);
      capBox.position.y = cy;
      hgGroup.add(capBox);
      const lapisTrim = framedBox(3.05, 0.2, 1.96, LAPIS_MAT, 0, false);
      lapisTrim.position.y = cy + (cy > 0 ? -0.24 : 0.24);
      hgGroup.add(lapisTrim);
    }
    for (const rx of [-1.42, 1.42]) {
      const rod = new THREE.Mesh(CYL_GEO, GOLD_MAT);
      rod.scale.set(0.18, 3.45, 0.18);
      rod.position.set(rx, 0, 0.52);
      hgGroup.add(rod);
    }
    const topGlass = new THREE.Mesh(CONE_GEO, GLASS_MAT);
    topGlass.scale.set(2.45, 1.62, 1.72);
    topGlass.rotation.x = Math.PI;
    topGlass.position.y = 0.82;
    hgGroup.add(topGlass);

    const botGlass = new THREE.Mesh(CONE_GEO, GLASS_MAT);
    botGlass.scale.set(2.45, 1.62, 1.72);
    botGlass.position.y = -0.82;
    hgGroup.add(botGlass);

    const topSand = new THREE.Mesh(CONE_GEO, SAND_MAT);
    topSand.rotation.x = Math.PI;
    topSand.position.y = 0.56;
    hgGroup.add(topSand);
    this.hourglassTopSand = topSand;

    const botSand = new THREE.Mesh(CONE_GEO, SAND_MAT);
    botSand.position.y = -1.26;
    hgGroup.add(botSand);
    this.hourglassBotSand = botSand;

    const spoutCollar = framedBox(1.36, 0.42, 1.25, BRONZE_MID, 0.03, false);
    spoutCollar.position.set(0, -1.86, 0.88);
    hgGroup.add(spoutCollar);
    this.root.add(hgGroup);

    // Horizontal bronze mounting strut connecting Hourglass collar cleanly to the Tilt-Lever hub
    const leverX = toX(hg.leverX);
    const leverY = toY(hg.leverY);
    const strutW = Math.max(0.6, leverX - hgx);
    const leverStrut = framedBox(strutW, 0.26, 0.32, BRONZE_DARK, 0.03, false);
    leverStrut.position.set((hgx + leverX) * 0.5, leverY, -0.58);
    this.root.add(leverStrut);

    const leverGroup = new THREE.Group();
    leverGroup.position.set(leverX, leverY, -0.35);
    const leverHub = new THREE.Mesh(CYL_GEO, BRONZE_DARK);
    leverHub.rotation.x = Math.PI * 0.5;
    leverHub.scale.set(0.68, 0.6, 0.68);
    leverGroup.add(leverHub);
    const leverArm = framedBox(2.05, 0.26, 0.34, GOLD_MAT, 0.03, false);
    leverArm.position.set(0.7, 0, 0);
    leverGroup.add(leverArm);
    const leverGem = new THREE.Mesh(OCT_GEO, VERDIGRIS_MAT);
    leverGem.scale.setScalar(0.65);
    leverGem.position.set(1.65, 0, 0.12);
    leverGroup.add(leverGem);
    this.root.add(leverGroup);
    this.hourglassLever = leverGroup;

    // Overhead Brass Tether Arch above the Hourglass (bracketed gold ring + stepped plinths)
    this.root.add(makeTempleArch(hg.tetherArchX, hg.tetherArchY, sim));

    // Seamless GLSL Sand Waterfall Ribbon (replaces banded multi-cylinder stack)
    const { mat: sandStreamMat, uniforms: sandUniforms } = makeSandStreamMat();
    this.disposables.push(sandStreamMat);
    this.sandUniforms = sandUniforms;
    const sandRibbon = new THREE.Mesh(SAND_RIBBON_GEO, sandStreamMat);
    sandRibbon.renderOrder = 3;
    this.root.add(sandRibbon);
    this.sandRibbon = sandRibbon;

    const splash = new THREE.Mesh(CONE_GEO, SAND_MAT);
    splash.scale.set(2.1, 0.72, 1.4);
    splash.position.set(hgx, toY(hg.floorY) + 0.25, -0.2);
    this.root.add(splash);
    this.sandSplash = splash;

    // -----------------------------------------------------------------------
    // 6. LIVE RAYCAST REFLECTING MIRRORS (#1 Temple, #2 Capstone) + MOUNTED SUN-CRYSTALS
    // -----------------------------------------------------------------------
    for (const def of mirage.mirrors) {
      const mx = toX(def.x);
      const my = toY(def.y);
      const mSurfY = toY(sim.terrain.heightAt(def.x));
      const mGroundY = toY(sim.terrain.heightAt(def.x) + 120);
      const pedH = Math.max(1.2, my - mGroundY);

      // Grounded Lapis & Bronze Mirror Cradle behind Gary's plane (z = -1.15) with stepped sandstone footing
      const pedestal = framedBox(0.74, pedH, 0.74, LAPIS_DARK, 0.03, false);
      pedestal.position.set(mx, mGroundY + pedH * 0.5, -1.15);
      this.root.add(pedestal);
      this.root.add(makeSlopePlinth(mx, mSurfY, -1.15, 1.35));
      const cradleCap = framedBox(1.25, 0.38, 1.0, GOLD_MAT, 0.03, false);
      cradleCap.position.set(mx, my - 0.34, -1.05);
      this.root.add(cradleCap);
      // Forward bronze axle arm joining cradle to mirror pivot
      const axleArm = new THREE.Mesh(CYL_GEO, BRONZE_MID);
      axleArm.rotation.x = Math.PI * 0.5;
      axleArm.scale.set(0.28, 0.85, 0.28);
      axleArm.position.set(mx, my, -0.72);
      this.root.add(axleArm);

      // Pivoting Silvered Temple Mirror Frame (slightly behind Gary so he never clips visually)
      const pivot = new THREE.Group();
      pivot.position.set(mx, my, -0.32);
      const lenU = toLen(def.halfLen * 2);
      const backing = framedBox(lenU, 0.3, 1.12, BRONZE_DARK, 0.04, true);
      pivot.add(backing);
      const silverFace = new THREE.Mesh(BOX_GEO, MIRROR_SILVER);
      silverFace.scale.set(lenU * 0.92, 0.14, 0.98);
      silverFace.position.y = 0.18;
      pivot.add(silverFace);
      const lapisGemL = new THREE.Mesh(OCT_GEO, LAPIS_MAT);
      lapisGemL.scale.setScalar(0.36);
      lapisGemL.position.set(-lenU * 0.48, 0.05, 0.18);
      pivot.add(lapisGemL);
      const lapisGemR = lapisGemL.clone();
      lapisGemR.position.x = lenU * 0.48;
      pivot.add(lapisGemR);

      const stasisRing = new THREE.Mesh(THIN_RING_GEO, ECLIPSE_AURA_MAT);
      stasisRing.scale.setScalar(lenU * 0.72);
      stasisRing.position.z = 0.22;
      stasisRing.visible = false;
      pivot.add(stasisRing);
      this.root.add(pivot);

      // Live Reflected Laser Beam (core + additive glow + impact scorch flare)
      const beamGroup = new THREE.Group();
      beamGroup.position.set(mx, my, 0.1);
      const beamCoreMat = new THREE.MeshBasicMaterial({
        color: 0xfff8d6,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      });
      const beamGlowMat = new THREE.MeshBasicMaterial({
        color: 0xffa824,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flareMat = new THREE.MeshBasicMaterial({
        color: 0xffd252,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.disposables.push(beamCoreMat, beamGlowMat, flareMat);

      const beamCore = new THREE.Mesh(CYL_GEO, beamCoreMat);
      const beamGlow = new THREE.Mesh(CYL_GEO, beamGlowMat);
      beamCore.renderOrder = 4;
      beamGlow.renderOrder = 4;
      beamGroup.add(beamCore, beamGlow);
      beamGroup.visible = false;
      this.root.add(beamGroup);

      const flare = new THREE.Mesh(SPHERE_GEO, flareMat);
      flare.renderOrder = 5;
      flare.visible = false;
      this.root.add(flare);

      // Overhead Lapis Sun-Crystal / Golden Capstone Sun-Lock with mounted bronze prongs & stepped base plinth
      const cx = toX(def.crystalX);
      const cy = toY(def.crystalY);
      const cSurfY = toY(sim.terrain.heightAt(def.crystalX));
      const cGroundY = toY(sim.terrain.heightAt(def.crystalX) + 120);
      const cPostH = Math.max(1.5, cy - 0.68 - cGroundY);
      const cPost = framedBox(0.36, cPostH, 0.36, BRONZE_DARK, 0.03, false);
      cPost.position.set(cx, cGroundY + cPostH * 0.5, -1.25);
      this.root.add(cPost);
      this.root.add(makeSlopePlinth(cx, cSurfY, -1.25, 0.95));

      // Bronze neck bracket connecting post cleanly to the crystal ring
      const neckZ = new THREE.Mesh(BOX_GEO, BRONZE_MID);
      neckZ.scale.set(0.28, 0.28, 0.9);
      neckZ.position.set(cx, cy - 0.72, -0.82);
      this.root.add(neckZ);
      const neckCollar = new THREE.Mesh(CYL_GEO, GOLD_MAT);
      neckCollar.scale.set(0.34, 0.24, 0.34);
      neckCollar.position.set(cx, cy - 0.68, -0.4);
      this.root.add(neckCollar);

      const crystalMat = toon(def.id === 'capstone' ? 0xf2c64c : 0x2a66cc, {
        emissive: def.id === 'capstone' ? 0x6b4808 : 0x0e2a66,
        emissiveIntensity: 0.3,
      });
      this.disposables.push(crystalMat);
      const crystal = new THREE.Mesh(OCT_GEO, crystalMat);
      crystal.scale.set(0.88, 1.24, 0.88);
      crystal.position.set(cx, cy, -0.35);
      crystal.castShadow = false;
      this.root.add(crystal);

      const crystalRing = new THREE.Mesh(RING_GEO, GOLD_MAT);
      crystalRing.scale.setScalar(1.48);
      crystalRing.position.set(cx, cy, -0.4);
      // 4 diagonal bronze prongs clamping the crystal inside its gold ring!
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2 + Math.PI * 0.25;
        const prong = new THREE.Mesh(BOX_GEO, BRONZE_DARK);
        prong.scale.set(0.24, 0.07, 0.08);
        prong.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.02);
        prong.rotation.z = a;
        crystalRing.add(prong);
      }
      this.root.add(crystalRing);

      // Crystal-Charged Golden Super-Updraft Plume
      const { mat: plumeMat, uniforms: plumeUniforms } = makeSolarPlumeMat();
      this.disposables.push(plumeMat);
      const plumeH = toLen(def.updraftHeight);
      const plumeR = toLen(def.updraftWidth) * 0.44;
      const uGroundY = toY(sim.terrain.heightAt(def.updraftX));
      const plumeMesh = new THREE.Mesh(OPEN_CYL_GEO, plumeMat);
      plumeMesh.scale.set(plumeR, plumeH, plumeR * 0.65);
      plumeMesh.position.set(toX(def.updraftX), uGroundY + plumeH * 0.5 - 0.15, -0.22);
      plumeMesh.renderOrder = 3;
      plumeMesh.visible = false;
      this.root.add(plumeMesh);

      const plumeRings: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const pr = new THREE.Mesh(THIN_RING_GEO, ECLIPSE_AURA_MAT);
        pr.rotation.x = Math.PI * 0.5;
        pr.scale.setScalar(plumeR * 1.45);
        pr.position.set(toX(def.updraftX), uGroundY + (i + 0.5) * (plumeH / 3), -0.18);
        pr.visible = false;
        this.root.add(pr);
        plumeRings.push(pr);
      }

      this.mirrorRefs.push({
        pivot,
        beamGroup,
        beamCore,
        beamGlow,
        beamCoreMat,
        beamGlowMat,
        flare,
        flareMat,
        crystal,
        crystalRing,
        crystalMat,
        plumeMesh,
        plumeUniforms,
        plumeRings,
        stasisRing,
      });
    }

    // -----------------------------------------------------------------------
    // 7. GREAT PYRAMID RECESSED CLIFF-FACE CLOCKWORK GEARS & Z-FIGHT-FREE ECLIPSE WHEEL
    // -----------------------------------------------------------------------
    for (let i = 0; i < mirage.pyramidSpan.gearXs.length; i++) {
      const gx = mirage.pyramidSpan.gearXs[i];
      const gy = sim.terrain.heightAt(gx) + 102;
      const radius = 1.18 + (i % 2) * 0.34;

      // Dark recessed stone housing socket + beveled bronze collar mounted into the pyramid cliff face
      const socket = new THREE.Group();
      socket.position.set(toX(gx), toY(gy), FRONT_Z + 0.04);
      const cavity = new THREE.Mesh(DISC_GEO, GEAR_CAVITY_MAT);
      cavity.rotation.x = Math.PI * 0.5;
      cavity.scale.set(radius * 2.48, 0.35, radius * 2.48);
      socket.add(cavity);
      const collar = new THREE.Mesh(THIN_RING_GEO, BRONZE_DARK);
      collar.scale.set(radius * 2.52, radius * 2.52, 1.3);
      collar.position.z = 0.04;
      socket.add(collar);
      this.root.add(socket);

      const gear = new THREE.Group();
      gear.position.set(toX(gx), toY(gy), FRONT_Z + 0.11);
      const rim = new THREE.Mesh(THIN_RING_GEO, BRONZE_DARK);
      rim.scale.set(radius * 2, radius * 2, 1.4);
      gear.add(rim);
      const innerRim = new THREE.Mesh(THIN_RING_GEO, GOLD_MAT);
      innerRim.scale.set(radius * 1.56, radius * 1.56, 1.0);
      innerRim.position.z = 0.04;
      gear.add(innerRim);
      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(BOX_GEO, BRONZE_MID);
        spoke.scale.set(radius * 1.72, 0.2, 0.12);
        spoke.rotation.z = (s / 3) * Math.PI;
        spoke.position.z = -0.02;
        gear.add(spoke);
      }
      const hub = new THREE.Mesh(DISC_GEO, LAPIS_MAT);
      hub.rotation.x = Math.PI * 0.5;
      hub.scale.set(radius * 0.66, 0.85, radius * 0.66);
      hub.position.z = 0.05;
      gear.add(hub);
      const centerPin = new THREE.Mesh(DISC_GEO, GOLD_MAT);
      centerPin.rotation.x = Math.PI * 0.5;
      centerPin.scale.set(radius * 0.28, 1.15, radius * 0.28);
      centerPin.position.z = 0.09;
      gear.add(centerPin);
      for (let t = 0; t < 12; t++) {
        const a = (t / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(BOX_GEO, GOLD_MAT);
        tooth.scale.set(0.3, 0.24, 0.14);
        tooth.position.set(Math.cos(a) * radius * 1.1, Math.sin(a) * radius * 1.1, 0.01);
        tooth.rotation.z = a;
        gear.add(tooth);
      }
      this.root.add(gear);
      this.cliffGears.push(gear);
    }

    // Colossal Rotating Bronze & Lapis Eclipse Wheel synchronized with RotatingSlab #4 (z-fight-free & terrain-clear!)
    const ew = mirage.eclipseWheel;
    const ewGroup = new THREE.Group();
    ewGroup.position.set(toX(ew.pivotX), toY(ew.pivotY), -0.95);
    const ewR = toLen(ew.outerRadius);

    const outerRing = new THREE.Mesh(RING_GEO, BRONZE_DARK);
    outerRing.scale.set(ewR * 2, ewR * 2, 1.8);
    ewGroup.add(outerRing);
    const goldInlay = new THREE.Mesh(THIN_RING_GEO, GOLD_MAT);
    goldInlay.scale.set(ewR * 1.78, ewR * 1.78, 1.3);
    goldInlay.position.z = 0.12;
    ewGroup.add(goldInlay);

    // 4 spokes recessed cleanly at z = -0.18 inside the inner rim (zero z-fighting against outerRing / goldInlay!)
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(BOX_GEO, BRONZE_MID);
      spoke.scale.set(ewR * 1.7, 0.22, 0.18);
      spoke.rotation.z = (s / 4) * Math.PI;
      spoke.position.z = -0.18;
      ewGroup.add(spoke);
    }
    const ewHub = new THREE.Mesh(DISC_GEO, LAPIS_DARK);
    ewHub.rotation.x = Math.PI * 0.5;
    ewHub.scale.set(1.1, 1.4, 1.1);
    ewHub.position.z = -0.12;
    ewGroup.add(ewHub);

    const ewVaneW = toLen(ew.vaneWidth);
    for (const sign of [-1, 1] as const) {
      const vane = framedBox(0.56, ewVaneW, 1.1, LAPIS_MAT, 0.03, false);
      vane.position.set(sign * ewR, 0, 0.26);
      ewGroup.add(vane);
      const goldCap = new THREE.Mesh(BOX_GEO, GOLD_MAT);
      goldCap.scale.set(0.66, ewVaneW * 0.4, 1.18);
      goldCap.position.set(sign * ewR, 0, 0.3);
      ewGroup.add(goldCap);
    }
    const ewAura = new THREE.Mesh(THIN_RING_GEO, ECLIPSE_AURA_MAT);
    ewAura.scale.setScalar(ewR * 2.16);
    ewAura.position.z = 0.28;
    ewAura.visible = false;
    ewGroup.add(ewAura);

    this.root.add(ewGroup);
    this.eclipseRingGroup = ewGroup;
    this.eclipseAura = ewAura;

    // Overhead Pyramid Tether Arch at Eclipse Wheel (bracketed gold ring + stepped plinths)
    this.root.add(makeTempleArch(ew.tetherArchX, ew.tetherArchY, sim));

    // -----------------------------------------------------------------------
    // 8. TYPED 3D DEBRIS POOL
    // -----------------------------------------------------------------------
    for (let i = 0; i < POOL; i++) {
      const mesh = new THREE.Mesh(BOX_GEO, SAND_MAT);
      mesh.visible = false;
      this.root.add(mesh);
      this.debrisMeshes.push(mesh);
    }
  }

  update(sim: Sim, title = false) {
    const run = sim.mirage;
    if (!run || title) {
      this.root.visible = false;
      if (!run && this.builtFor) this.clear();
      return;
    }
    if (this.builtFor !== run) this.build(sim, run);
    this.root.visible = true;
    this.time = sim.now * 0.001;
    const t = this.time;

    for (const hu of this.holoUniforms) hu.uTime.value = t;

    // 1. Update Shimmering Mirages
    for (let i = 0; i < run.mirages.length; i++) {
      const st = run.mirages[i];
      const grp = this.mirageGroups[i];
      if (!grp) continue;
      grp.visible = st.state === 'active';
      if (grp.visible) {
        grp.position.y = toY(st.def.y) + Math.sin(t * 3.8 + i * 2) * 0.1;
        const pulse = 0.97 + 0.04 * Math.sin(t * 7.2 + i);
        grp.scale.set(pulse, 1 / pulse, 1);
      }
    }

    // 2. Update Tipping Lapis Obelisk rotation (sim +angle clockwise -> Three.js -rotation.z)
    if (this.obeliskPivot) {
      this.obeliskPivot.rotation.z = -run.obelisk.angle;
    }

    // 3. Update Swiveling Bronze Sun-Baffle
    if (this.bafflePivot) {
      this.bafflePivot.rotation.z = -run.sunBaffle.angle;
    }
    if (this.baffleAura) {
      this.baffleAura.visible = run.sunBaffle.state === 'shaded' || run.sunBaffle.frozen;
      if (this.baffleAura.visible) {
        this.baffleAura.rotation.z = t * 1.8;
      }
    }

    // 4. Update Colossal Hourglass Cistern & seamless GLSL Sand Waterfall
    const hg = mirage.hourglass;
    const hgState = run.hourglass;
    if (this.hourglassTopSand && this.hourglassBotSand) {
      const f = hgState.topBulbFill;
      this.hourglassTopSand.scale.set(1.85 * f, 1.22 * f, 1.3 * f);
      this.hourglassTopSand.position.y = 0.06 + 0.62 * f;
      const bf = 1.02 - f * 0.6;
      this.hourglassBotSand.scale.set(1.9 * bf, 1.15 * bf, 1.32 * bf);
      this.hourglassBotSand.position.y = -1.6 + 0.56 * bf;
    }
    if (this.hourglassLever) {
      const clamped = sim.now < hgState.clampedUntil;
      const targetRot = clamped ? 0.85 : -0.35;
      this.hourglassLever.rotation.z += (targetRot - this.hourglassLever.rotation.z) * 0.2;
    }

    const showSand = hgState.flow > 0.06 || hgState.frozen;
    const spoutX = hg.spoutX;
    const spoutY = hg.spoutY;
    const botY = hgState.streamBottomY;
    const totalH = Math.max(24, botY - spoutY);
    if (this.sandRibbon && this.sandUniforms) {
      this.sandRibbon.visible = showSand;
      if (showSand) {
        const wU = toLen(hg.width) * 0.92;
        const hU = toLen(totalH);
        this.sandRibbon.position.set(toX(spoutX), toY((spoutY + botY) * 0.5), -0.22);
        this.sandRibbon.scale.set(wU, hU, 1);
        this.sandUniforms.uTime.value = t;
        this.sandUniforms.uBend.value = toLen(hgState.streamBendX) / Math.max(0.1, wU);
        this.sandUniforms.uFlow.value = hgState.flow;
        this.sandUniforms.uFrozen.value = hgState.frozen ? 1 : 0;
      }
    }
    if (this.sandSplash) {
      this.sandSplash.visible = showSand && !hgState.frozen && hgState.flow > 0.25;
      if (this.sandSplash.visible) {
        const endX = spoutX + hgState.streamBendX;
        const buryBoost = 1 + hgState.bury * 1.35;
        const s = 0.88 + 0.16 * Math.sin(t * 16);
        const hScale = 0.72 * hgState.flow * buryBoost;
        this.sandSplash.position.set(toX(endX), toY(botY) + hScale * 0.42, -0.22);
        this.sandSplash.scale.set(2.0 * s * hgState.flow * (1 + hgState.bury * 0.7), hScale, 1.3 * s);
      }
    }

    // 5. Update Live Raycast Reflecting Mirrors & Crystal-Charged Super-Updrafts
    for (let i = 0; i < run.mirrors.length; i++) {
      const m = run.mirrors[i];
      const ref = this.mirrorRefs[i];
      if (!ref) continue;

      ref.pivot.rotation.z = -m.surfaceAngle;
      ref.stasisRing.visible = m.frozen;
      if (m.frozen) ref.stasisRing.rotation.z = -t * 1.4;

      if (m.reflectActive && m.beamLength > 10) {
        ref.beamGroup.visible = true;
        const ox = toX(m.beamOriginX);
        const oy = toY(m.beamOriginY);
        const ex = toX(m.beamEndX);
        const ey = toY(m.beamEndY);
        const len = Math.max(0.1, toLen(m.beamLength));
        const dx = Math.cos(m.beamAngle);
        const dy = -Math.sin(m.beamAngle);
        const threeAngle = Math.atan2(dy, dx) - Math.PI * 0.5;

        ref.beamGroup.position.set(ox, oy, 0.11);
        ref.beamGroup.rotation.z = threeAngle;
        const pulse = 0.92 + 0.14 * Math.sin(t * 24 + i);
        ref.beamCore.scale.set(0.24 * pulse, len, 0.24 * pulse);
        ref.beamCore.position.y = len * 0.5;
        ref.beamGlow.scale.set(0.58 * pulse, len, 0.58 * pulse);
        ref.beamGlow.position.y = len * 0.5;

        const aligned = m.state === 'aligned';
        ref.beamCoreMat.color.setHex(aligned ? 0xd8ffff : 0xfff8d6);
        ref.beamGlowMat.color.setHex(aligned ? 0x3ef0e0 : 0xff981e);
        ref.flareMat.color.setHex(aligned ? 0x7ef8ff : 0xffca42);

        ref.flare.visible = true;
        ref.flare.position.set(ex, ey, 0.18);
        ref.flare.scale.setScalar((aligned ? 0.95 : 0.72) + 0.16 * Math.sin(t * 20));
      } else {
        ref.beamGroup.visible = false;
        ref.flare.visible = false;
      }

      const charged = m.crystalCharged || sim.now < m.updraftActiveUntil;
      ref.crystal.rotation.y = t * (charged ? 3.8 : 1.1);
      ref.crystalRing.rotation.z = t * (charged ? 2.6 : 0.5);
      ref.crystalMat.color.setHex(charged ? 0x7efcf2 : m.def.id === 'capstone' ? 0xf2c64c : 0x2a66cc);
      ref.crystalMat.emissive.setHex(charged ? 0x24d4c8 : m.def.id === 'capstone' ? 0x6b4808 : 0x0e2a66);
      ref.crystalMat.emissiveIntensity = charged ? 0.82 : 0.28;

      const updraftOn = sim.now < m.updraftActiveUntil;
      ref.plumeMesh.visible = updraftOn;
      ref.plumeUniforms.uTime.value = t;
      ref.plumeUniforms.uOpacity.value = updraftOn ? 0.74 : 0;
      const uGroundY = toY(sim.terrain.heightAt(m.def.updraftX));
      const plumeH = toLen(m.def.updraftHeight);
      for (let r = 0; r < ref.plumeRings.length; r++) {
        const ring = ref.plumeRings[r];
        ring.visible = updraftOn;
        if (updraftOn) {
          const frac = (t * 0.95 + r / ref.plumeRings.length) % 1;
          ring.position.y = uGroundY + frac * plumeH;
          const sc = toLen(m.def.updraftWidth) * (0.45 + 0.35 * Math.sin(frac * Math.PI));
          ring.scale.set(sc, sc, 1);
        }
      }
    }

    // 6. Update Pyramid Cliff-Face Clockwork Gears & Colossal Eclipse Wheel
    for (let i = 0; i < this.cliffGears.length; i++) {
      this.cliffGears[i].rotation.z = t * (i % 2 === 0 ? 0.55 : -0.45);
    }
    if (this.eclipseRingGroup) {
      this.eclipseRingGroup.rotation.z = -run.eclipseWheel.angle;
    }
    if (this.eclipseAura) {
      this.eclipseAura.visible = run.eclipseWheel.clippingPrism || run.eclipseWheel.frozen;
      if (this.eclipseAura.visible) {
        this.eclipseAura.rotation.z = -t * 1.6;
      }
    }

    // 7. Update Typed 3D Debris Pool
    for (let i = 0; i < POOL; i++) {
      const d = run.debris[i];
      const mesh = this.debrisMeshes[i];
      if (!mesh) continue;
      if (!d || !d.active) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.material = DEBRIS_MATS[d.kind];
      mesh.position.set(toX(d.x), toY(d.y), 0.14);
      mesh.rotation.set(d.angle * 0.6, d.angle * 0.4, -d.angle);
      const fade = Math.max(0.15, 1 - d.age / Math.max(1, d.life));
      const s = toLen(d.size) * fade;
      mesh.scale.set(s, d.kind === 'sparkle' ? s * 1.35 : s, s * 0.85);
    }
  }

  dispose() {
    this.clear();
    this.scene.remove(this.root);
  }
}

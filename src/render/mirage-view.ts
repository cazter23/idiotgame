import * as THREE from 'three';
import { mirage } from '../sim/levels/mt-mirage';
import type { MirageDebrisKind, MirageRun } from '../sim/mirage';
import type { Sim } from '../sim/sim';
import { FRONT_Z, toLen, toX, toY } from './coords';
import { toonRamp } from './materials';

const POOL = 72;
const SAND_SEGMENTS = 6;

// Shared module-level geometries (allocated once, zero GPU leaks across restarts or level swaps).
const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const TAPER_GEO = new THREE.CylinderGeometry(0.32, 0.54, 1, 4);
const CONE_GEO = new THREE.ConeGeometry(0.5, 1, 8);
const PYRAMID_GEO = new THREE.ConeGeometry(0.54, 1, 4);
const SPHERE_GEO = new THREE.SphereGeometry(0.5, 10, 8);
const OCT_GEO = new THREE.OctahedronGeometry(0.5, 0);
const RING_GEO = new THREE.TorusGeometry(0.5, 0.085, 8, 24);
const THIN_RING_GEO = new THREE.TorusGeometry(0.5, 0.045, 6, 20);
const DISC_GEO = new THREE.CylinderGeometry(0.5, 0.5, 0.16, 16);
const OPEN_CYL_GEO = new THREE.CylinderGeometry(1, 1.12, 1, 16, 1, true);
const PLANE_GEO = new THREE.PlaneGeometry(1, 1);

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
// - Cream Limestone & Shaded Temple Stone = cut-away temple architecture & obelisk masonry
const LAPIS_MAT = toon(0x2458b8, { emissive: 0x0d255c, emissiveIntensity: 0.25 });
const LAPIS_DARK = toon(0x183978);
const VERDIGRIS_MAT = toon(0x2eb8a6, { emissive: 0x0b4c45, emissiveIntensity: 0.22 });
const BRONZE_DARK = toon(0x523c28);
const BRONZE_MID = toon(0x8c6438);
const GOLD_MAT = toon(0xf2c64c, { emissive: 0x5c3e08, emissiveIntensity: 0.25 });
const GOLD_BRIGHT = basic(0xffe680);
const LIMESTONE_LIGHT = toon(0xe9d8b4);
const LIMESTONE_MID = toon(0xcda976);
const TEMPLE_WALL = toon(0x8a6448);
const TEMPLE_RECESS = toon(0x5c4234);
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
      gl_FragColor = vec4(1.0, 0.89, 0.56, 0.16 * edgeX * topFade * botFade);
      #include <colorspace_fragment>
    }`,
});
const ECLIPSE_AURA_MAT = new THREE.MeshBasicMaterial({
  color: 0x62ecff,
  transparent: true,
  opacity: 0.48,
  depthWrite: false,
});
const FROZEN_SAND_MAT = new THREE.MeshBasicMaterial({
  color: 0x8ef4ff,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
});
const SAND_STREAM_MAT = new THREE.MeshBasicMaterial({
  color: 0xf4cf6e,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
});
const MIRAGE_WATER_MAT = new THREE.MeshBasicMaterial({
  color: 0x2de8dc,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
});
const MIRAGE_FOAM_MAT = new THREE.MeshBasicMaterial({
  color: 0xbefcf8,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
});
const MIRAGE_GOLD_MAT = new THREE.MeshBasicMaterial({
  color: 0xffe26a,
  transparent: true,
  opacity: 0.78,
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
function framedBox(w: number, h: number, d: number, mat: THREE.Material, border = 0.06): THREE.Group {
  const g = new THREE.Group();
  const main = new THREE.Mesh(BOX_GEO, mat);
  main.scale.set(w, h, d);
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);
  if (border > 0) {
    const back = new THREE.Mesh(BOX_GEO, INK_MAT);
    back.scale.set(w + border * 2, h + border * 2, d * 0.45);
    back.position.z = -d * 0.34;
    g.add(back);
  }
  return g;
}

/** Build an overhead brass-and-lapis Temple Tether Arch with deeply grounded rear poles. */
function makeTempleArch(xPx: number, beamYPx: number, sim: Sim): THREE.Group {
  const g = new THREE.Group();
  const cx = toX(xPx);
  const beamY = toY(beamYPx);
  const spanU = 2.6;
  for (const sign of [-1, 1] as const) {
    const px = xPx + sign * spanU * 40;
    const groundY = toY(sim.terrain.heightAt(px) + 140);
    const poleH = Math.max(2.0, beamY + 0.14 - groundY);
    const pole = framedBox(0.32, poleH, 0.32, BRONZE_DARK, 0.04);
    pole.position.set(toX(px), groundY + poleH * 0.5, -1.68);
    g.add(pole);
  }
  const beam = framedBox(spanU * 2 + 0.8, 0.34, 0.42, LAPIS_MAT, 0.04);
  beam.position.set(cx, beamY, -1.55);
  g.add(beam);
  const ring = new THREE.Mesh(RING_GEO, GOLD_MAT);
  ring.scale.setScalar(0.75);
  ring.position.set(cx, beamY - 0.36, -0.45);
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
 * - Act 1: Shimmering Mirage Oasis, Tipping Lapis Obelisk, Swiveling Bronze Sun-Baffle
 * - Act 2: Cut-Away Sun-Clock Temple colonnade & sun-shafts, Colossal Pouring Hourglass,
 *          Hall of Reflecting Mirrors (#1) with live raycast reflected laser & Sun-Crystal Super-Updraft
 * - Act 3: Front-cliff turning bronze clockwork gears, Mirage Fake Sun, Colossal Eclipse Wheel,
 *          and Grand Capstone Mirror (#2) Sun-Dial Alignment climax.
 */
export class MirageView {
  private readonly root = new THREE.Group();
  private builtFor: MirageRun | null = null;
  private disposables: THREE.Material[] = [];
  private time = 0;

  private mirageGroups: THREE.Group[] = [];
  private obeliskPivot: THREE.Group | null = null;
  private bafflePivot: THREE.Group | null = null;
  private baffleAura: THREE.Mesh | null = null;
  private hourglassTopSand: THREE.Mesh | null = null;
  private hourglassBotSand: THREE.Mesh | null = null;
  private hourglassLever: THREE.Group | null = null;
  private sandSegments: THREE.Mesh[] = [];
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
    this.mirageGroups = [];
    this.obeliskPivot = null;
    this.bafflePivot = null;
    this.baffleAura = null;
    this.hourglassTopSand = null;
    this.hourglassBotSand = null;
    this.hourglassLever = null;
    this.sandSegments = [];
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
    for (const def of mirage.mirages) {
      const g = new THREE.Group();
      g.position.set(toX(def.x), toY(def.y), -0.35);
      if (def.kind === 'oasis') {
        // Shimmering turquoise oasis pool floating cleanly above the quicksand surface
        const pool = new THREE.Mesh(DISC_GEO, MIRAGE_WATER_MAT);
        pool.scale.set(10.8, 0.22, 2.75);
        pool.position.set(0, 0.28, 0.05);
        pool.renderOrder = 3;
        g.add(pool);
        const ripple = new THREE.Mesh(THIN_RING_GEO, MIRAGE_FOAM_MAT);
        ripple.rotation.x = Math.PI * 0.5;
        ripple.scale.set(9.4, 2.35, 1);
        ripple.position.set(0, 0.36, 0.05);
        ripple.renderOrder = 4;
        g.add(ripple);
        // Holographic oasis palm + striped beach umbrella sitting clearly on the oasis surface
        const trunk = new THREE.Mesh(CYL_GEO, MIRAGE_GOLD_MAT);
        trunk.scale.set(0.24, 2.0, 0.24);
        trunk.position.set(-2.9, 1.25, -0.32);
        trunk.rotation.z = -0.18;
        g.add(trunk);
        for (let i = 0; i < 4; i++) {
          const frond = new THREE.Mesh(BOX_GEO, MIRAGE_WATER_MAT);
          frond.scale.set(1.25, 0.14, 0.34);
          const a = (i / 4) * Math.PI * 2;
          frond.position.set(-2.7 + Math.cos(a) * 0.55, 2.2, -0.32 + Math.sin(a) * 0.32);
          frond.rotation.z = Math.cos(a) * 0.42;
          g.add(frond);
        }
        const pole = new THREE.Mesh(CYL_GEO, MIRAGE_GOLD_MAT);
        pole.scale.set(0.14, 1.45, 0.14);
        pole.position.set(2.5, 0.98, -0.25);
        g.add(pole);
        const umbrella = new THREE.Mesh(CONE_GEO, MIRAGE_WATER_MAT);
        umbrella.scale.set(1.75, 0.58, 1.75);
        umbrella.position.set(2.5, 1.72, -0.25);
        g.add(umbrella);
      } else {
        // Fake Shortcut Sun mirage on Pyramid Tier 2
        const sunDisc = new THREE.Mesh(SPHERE_GEO, MIRAGE_GOLD_MAT);
        sunDisc.scale.setScalar(1.35);
        g.add(sunDisc);
        const halo = new THREE.Mesh(RING_GEO, MIRAGE_WATER_MAT);
        halo.scale.setScalar(2.1);
        g.add(halo);
        const post = new THREE.Mesh(CYL_GEO, MIRAGE_GOLD_MAT);
        post.scale.set(0.14, 1.4, 0.14);
        post.position.set(0, -1.1, -0.2);
        g.add(post);
      }
      this.root.add(g);
      this.mirageGroups.push(g);
    }

    // -----------------------------------------------------------------------
    // 2. TIPPING LAPIS OBELISK (x = 1915, bridges Quicksand #1)
    // -----------------------------------------------------------------------
    const ob = mirage.obelisk;
    const obX = toX(ob.x);
    const obBaseY = toY(ob.groundY);
    const obLenU = toLen(ob.length);

    const plinth = framedBox(1.5, 1.8, 1.5, BRONZE_DARK, 0.05);
    plinth.position.set(obX, obBaseY - 0.82, -0.25);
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

    // Royal Lapis chevron inlay bands along the obelisk so it pops as an interactive landmark
    for (let i = 0; i < 4; i++) {
      const band = framedBox(0.95 - i * 0.08, 0.34, 0.96 - i * 0.08, LAPIS_MAT, 0.03);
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
    const bGroundY = toY(sim.terrain.heightAt(bDef.x) + 120);
    const bPoleH = Math.max(1.8, by - bGroundY);

    const bPedestal = framedBox(0.55, bPoleH, 0.55, BRONZE_DARK, 0.04);
    bPedestal.position.set(bx, bGroundY + bPoleH * 0.5, -1.15);
    this.root.add(bPedestal);

    const bCollar = framedBox(0.95, 0.48, 0.95, LAPIS_MAT, 0.03);
    bCollar.position.set(bx, by, -1.05);
    this.root.add(bCollar);

    const bPivot = new THREE.Group();
    bPivot.position.set(bx, by, -0.15);
    const vaneW = toLen(bDef.width);
    const vaneH = toLen(bDef.thickness);
    const vane = framedBox(vaneW, vaneH, 1.35, LAPIS_MAT, 0.04);
    bPivot.add(vane);
    const trim = framedBox(vaneW + 0.14, vaneH * 0.45, 1.46, GOLD_MAT, 0);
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
    // Strictly behind z = -2.0 so Gary & gameplay at z = 0 stay 100% crisp.
    // -----------------------------------------------------------------------
    const ts = mirage.templeSpan;
    // Entrance & Exit Egyptian Temple Pylon Gates (proportioned to frame cleanly inside 720p)
    for (const gateX of [ts.entryGateX, ts.exitGateX]) {
      const gx = toX(gateX);
      const gy = toY(sim.terrain.heightAt(gateX) + 120);
      for (const side of [-1, 1] as const) {
        const pylon = framedBox(1.65, 7.6, 1.35, LIMESTONE_MID, 0.06);
        pylon.position.set(gx + side * 1.85, gy + 3.8, -2.5);
        this.root.add(pylon);
        const lapisStrip = framedBox(1.74, 0.48, 1.44, LAPIS_MAT, 0);
        lapisStrip.position.set(gx + side * 1.85, gy + 6.55, -2.48);
        this.root.add(lapisStrip);
      }
      const lintel = framedBox(5.9, 1.1, 1.5, LAPIS_DARK, 0.05);
      lintel.position.set(gx, gy + 7.75, -2.42);
      this.root.add(lintel);
      const sunMedallion = new THREE.Mesh(DISC_GEO, GOLD_MAT);
      sunMedallion.rotation.x = Math.PI * 0.5;
      sunMedallion.scale.set(1.05, 0.5, 1.05);
      sunMedallion.position.set(gx, gy + 7.75, -1.62);
      this.root.add(sunMedallion);
    }

    // Recessed Cut-Away Temple Backwall, Lapis Colonnade & Soft-Faded Golden Light Shafts
    const colStart = ts.x1 + 160;
    const colEnd = ts.x2 - 140;
    const colStep = 440;
    for (let px = colStart; px <= colEnd; px += colStep) {
      const cx = toX(px);
      const floorY = toY(sim.terrain.heightAt(px) + 120);
      const wallH = 10.6;
      // Recessed shaded temple panel
      const panel = new THREE.Mesh(BOX_GEO, TEMPLE_RECESS);
      panel.scale.set(toLen(colStep + 18), wallH, 0.6);
      panel.position.set(cx + toLen(colStep * 0.5), floorY + wallH * 0.5, -5.4);
      panel.receiveShadow = true;
      this.root.add(panel);

      // Carved warm sandstone upper frieze & lapis cornice
      const frieze = new THREE.Mesh(BOX_GEO, TEMPLE_WALL);
      frieze.scale.set(toLen(colStep + 18), 1.3, 0.72);
      frieze.position.set(cx + toLen(colStep * 0.5), floorY + wallH - 0.65, -5.05);
      this.root.add(frieze);

      const cornice = new THREE.Mesh(BOX_GEO, LAPIS_DARK);
      cornice.scale.set(toLen(colStep + 18), 0.38, 0.84);
      cornice.position.set(cx + toLen(colStep * 0.5), floorY + wallH + 0.14, -4.95);
      this.root.add(cornice);

      // Fluted colonnade column with lotus capital
      const col = new THREE.Mesh(CYL_GEO, LIMESTONE_MID);
      col.scale.set(0.88, wallH - 1.0, 0.88);
      col.position.set(cx, floorY + (wallH - 1.0) * 0.5, -4.35);
      col.receiveShadow = true;
      this.root.add(col);
      const cap = new THREE.Mesh(BOX_GEO, LAPIS_MAT);
      cap.scale.set(1.4, 0.56, 1.3);
      cap.position.set(cx, floorY + wallH - 1.08, -4.3);
      this.root.add(cap);

      // Soft-feathered golden sun-shaft streaming diagonally from below the temple frieze
      if (Math.round(px / colStep) % 2 === 0) {
        const shaftMesh = new THREE.Mesh(PLANE_GEO, SUN_SHAFT_MAT);
        shaftMesh.scale.set(2.9, 8.8, 1);
        shaftMesh.position.set(cx + 2.4, floorY + 5.1, -3.2);
        shaftMesh.rotation.z = -0.32;
        shaftMesh.renderOrder = 2;
        this.root.add(shaftMesh);
      }
    }

    // -----------------------------------------------------------------------
    // 5. COLOSSAL HOURGLASS CISTERN (x = 5085, spoutY = 4335)
    // Compactly proportioned so twin crystal bulbs & bronze frame fit inside 720p!
    // -----------------------------------------------------------------------
    const hg = mirage.hourglass;
    const hgx = toX(hg.spoutX);
    const hgSpoutY = toY(hg.spoutY);
    const hgCenterY = hgSpoutY + 2.55;

    const hgGroup = new THREE.Group();
    hgGroup.position.set(hgx, hgCenterY, -1.75);

    // Ornate bronze & lapis top/bottom caps + corner frame rods
    for (const cy of [2.35, -2.35]) {
      const capBox = framedBox(3.8, 0.48, 2.0, BRONZE_DARK, 0.05);
      capBox.position.y = cy;
      hgGroup.add(capBox);
      const lapisTrim = framedBox(3.45, 0.22, 2.12, LAPIS_MAT, 0);
      lapisTrim.position.y = cy + (cy > 0 ? -0.28 : 0.28);
      hgGroup.add(lapisTrim);
    }
    for (const rx of [-1.58, 1.58]) {
      const rod = new THREE.Mesh(CYL_GEO, GOLD_MAT);
      rod.scale.set(0.2, 4.7, 0.2);
      rod.position.set(rx, 0, 0.55);
      hgGroup.add(rod);
    }
    // Twin translucent crystal hourglass bulbs
    const topGlass = new THREE.Mesh(CONE_GEO, GLASS_MAT);
    topGlass.scale.set(2.75, 2.25, 1.9);
    topGlass.rotation.x = Math.PI;
    topGlass.position.y = 1.12;
    hgGroup.add(topGlass);

    const botGlass = new THREE.Mesh(CONE_GEO, GLASS_MAT);
    botGlass.scale.set(2.75, 2.25, 1.9);
    botGlass.position.y = -1.12;
    hgGroup.add(botGlass);

    // Live animated golden sand reservoirs inside the bulbs
    const topSand = new THREE.Mesh(CONE_GEO, SAND_MAT);
    topSand.rotation.x = Math.PI;
    topSand.position.y = 0.8;
    hgGroup.add(topSand);
    this.hourglassTopSand = topSand;

    const botSand = new THREE.Mesh(CONE_GEO, SAND_MAT);
    botSand.position.y = -1.75;
    hgGroup.add(botSand);
    this.hourglassBotSand = botSand;

    // Bronze neck collar at the bottom pour spout
    const spoutCollar = framedBox(1.42, 0.48, 1.3, BRONZE_MID, 0.04);
    spoutCollar.position.set(0, -2.55, 0.9);
    hgGroup.add(spoutCollar);
    this.root.add(hgGroup);

    // Horizontal bronze mounting strut connecting the Hourglass collar cleanly to the Tilt-Lever hub!
    const leverX = toX(hg.leverX);
    const leverY = toY(hg.leverY);
    const strutW = Math.max(0.6, leverX - hgx);
    const leverStrut = framedBox(strutW, 0.28, 0.34, BRONZE_DARK, 0.03);
    leverStrut.position.set((hgx + leverX) * 0.5, leverY, -0.58);
    this.root.add(leverStrut);

    // Bronze Tilt-Lever mounted squarely on the strut (clampable by Sky Boulder, Gust, or Tether!)
    const leverGroup = new THREE.Group();
    leverGroup.position.set(leverX, leverY, -0.35);
    const leverHub = new THREE.Mesh(CYL_GEO, BRONZE_DARK);
    leverHub.rotation.x = Math.PI * 0.5;
    leverHub.scale.set(0.68, 0.6, 0.68);
    leverGroup.add(leverHub);
    const leverArm = framedBox(2.05, 0.26, 0.34, GOLD_MAT, 0.03);
    leverArm.position.set(0.7, 0, 0);
    leverGroup.add(leverArm);
    const leverGem = new THREE.Mesh(OCT_GEO, VERDIGRIS_MAT);
    leverGem.scale.setScalar(0.65);
    leverGem.position.set(1.65, 0, 0.12);
    leverGroup.add(leverGem);
    this.root.add(leverGroup);
    this.hourglassLever = leverGroup;

    // Overhead Brass Tether Arch above the Hourglass
    this.root.add(makeTempleArch(hg.tetherArchX, hg.tetherArchY, sim));

    // Multi-segment curving Sand Waterfall ribbon + ground splash cone
    for (let i = 0; i < SAND_SEGMENTS; i++) {
      const seg = new THREE.Mesh(CYL_GEO, SAND_STREAM_MAT);
      seg.renderOrder = 3;
      this.root.add(seg);
      this.sandSegments.push(seg);
    }
    const splash = new THREE.Mesh(CONE_GEO, SAND_MAT);
    splash.scale.set(2.1, 0.72, 1.4);
    splash.position.set(hgx, toY(hg.floorY) + 0.25, -0.2);
    this.root.add(splash);
    this.sandSplash = splash;

    // -----------------------------------------------------------------------
    // 6. LIVE RAYCAST REFLECTING MIRRORS (#1 Temple, #2 Capstone) + SUN-CRYSTALS
    // -----------------------------------------------------------------------
    for (const def of mirage.mirrors) {
      const mx = toX(def.x);
      const my = toY(def.y);
      const mGroundY = toY(sim.terrain.heightAt(def.x) + 120);
      const pedH = Math.max(1.2, my - mGroundY);

      // Grounded Lapis & Bronze Mirror Cradle
      const pedestal = framedBox(0.86, pedH, 0.86, LAPIS_DARK, 0.04);
      pedestal.position.set(mx, mGroundY + pedH * 0.5, -0.85);
      this.root.add(pedestal);
      const cradleCap = framedBox(1.32, 0.42, 1.1, GOLD_MAT, 0.03);
      cradleCap.position.set(mx, my - 0.35, -0.78);
      this.root.add(cradleCap);

      // Pivoting Silvered Temple Mirror Frame
      const pivot = new THREE.Group();
      pivot.position.set(mx, my, -0.15);
      const lenU = toLen(def.halfLen * 2);
      const backing = framedBox(lenU, 0.32, 1.25, BRONZE_DARK, 0.05);
      pivot.add(backing);
      const silverFace = new THREE.Mesh(BOX_GEO, MIRROR_SILVER);
      silverFace.scale.set(lenU * 0.92, 0.14, 1.08);
      silverFace.position.y = 0.18;
      pivot.add(silverFace);
      const lapisGemL = new THREE.Mesh(OCT_GEO, LAPIS_MAT);
      lapisGemL.scale.setScalar(0.36);
      lapisGemL.position.set(-lenU * 0.48, 0.05, 0.2);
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

      // Overhead Lapis Sun-Crystal / Golden Capstone Sun-Lock
      const cx = toX(def.crystalX);
      const cy = toY(def.crystalY);
      const cGroundY = toY(sim.terrain.heightAt(def.crystalX) + 120);
      const cPostH = Math.max(1.5, cy - cGroundY);
      const cPost = framedBox(0.36, cPostH, 0.36, BRONZE_DARK, 0.03);
      cPost.position.set(cx, cGroundY + cPostH * 0.5, -1.25);
      this.root.add(cPost);

      const crystalMat = toon(def.id === 'capstone' ? 0xf2c64c : 0x2a66cc, {
        emissive: def.id === 'capstone' ? 0x6b4808 : 0x0e2a66,
        emissiveIntensity: 0.3,
      });
      this.disposables.push(crystalMat);
      const crystal = new THREE.Mesh(OCT_GEO, crystalMat);
      crystal.scale.set(0.95, 1.35, 0.95);
      crystal.position.set(cx, cy, -0.35);
      crystal.castShadow = true;
      this.root.add(crystal);

      const crystalRing = new THREE.Mesh(RING_GEO, GOLD_MAT);
      crystalRing.scale.setScalar(1.45);
      crystalRing.position.set(cx, cy, -0.4);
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
    // 7. GREAT PYRAMID FRONT-CLIFF CLOCKWORK GEARS & COLOSSAL ECLIPSE WHEEL
    // Embossed on FRONT_Z + 0.08 with crisp radial spokes & outward brass teeth!
    // -----------------------------------------------------------------------
    for (let i = 0; i < mirage.pyramidSpan.gearXs.length; i++) {
      const gx = mirage.pyramidSpan.gearXs[i];
      const gy = sim.terrain.heightAt(gx) + 95;
      const gear = new THREE.Group();
      gear.position.set(toX(gx), toY(gy), FRONT_Z + 0.1);
      const radius = 1.2 + (i % 2) * 0.38;
      // Thin dark-bronze spoked outer ring + crisp inner lapis hub
      const rim = new THREE.Mesh(THIN_RING_GEO, BRONZE_DARK);
      rim.scale.set(radius * 2, radius * 2, 1.6);
      gear.add(rim);
      const innerRim = new THREE.Mesh(THIN_RING_GEO, GOLD_MAT);
      innerRim.scale.set(radius * 1.56, radius * 1.56, 1.1);
      innerRim.position.z = 0.04;
      gear.add(innerRim);
      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(BOX_GEO, BRONZE_MID);
        spoke.scale.set(radius * 1.88, 0.22, 0.14);
        spoke.rotation.z = (s / 3) * Math.PI;
        spoke.position.z = 0.02;
        gear.add(spoke);
      }
      const hub = new THREE.Mesh(DISC_GEO, LAPIS_MAT);
      hub.rotation.x = Math.PI * 0.5;
      hub.scale.set(radius * 0.66, 0.85, radius * 0.66);
      hub.position.z = 0.05;
      gear.add(hub);
      const centerPin = new THREE.Mesh(DISC_GEO, GOLD_MAT);
      centerPin.rotation.x = Math.PI * 0.5;
      centerPin.scale.set(radius * 0.26, 1.0, radius * 0.26);
      centerPin.position.z = 0.08;
      gear.add(centerPin);
      for (let t = 0; t < 12; t++) {
        const a = (t / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(BOX_GEO, GOLD_MAT);
        tooth.scale.set(0.32, 0.26, 0.16);
        tooth.position.set(Math.cos(a) * radius * 1.14, Math.sin(a) * radius * 1.14, 0.02);
        tooth.rotation.z = a;
        gear.add(tooth);
      }
      this.root.add(gear);
      this.cliffGears.push(gear);
    }

    // Colossal Rotating Bronze & Lapis Eclipse Wheel synchronized with RotatingSlab #4
    const ew = mirage.eclipseWheel;
    const ewGroup = new THREE.Group();
    ewGroup.position.set(toX(ew.pivotX), toY(ew.pivotY), -0.92);
    const ewR = toLen(ew.outerRadius);

    const outerRing = new THREE.Mesh(RING_GEO, BRONZE_DARK);
    outerRing.scale.set(ewR * 2, ewR * 2, 1.8);
    ewGroup.add(outerRing);
    const goldInlay = new THREE.Mesh(THIN_RING_GEO, GOLD_MAT);
    goldInlay.scale.set(ewR * 1.78, ewR * 1.78, 1.4);
    goldInlay.position.z = 0.08;
    ewGroup.add(goldInlay);

    // 4 spokes + 2 broad opposing Lapis & Gold Eclipse Shade Vanes (matching MirageRun.solarOccluders()!)
    for (let s = 0; s < 4; s++) {
      const spoke = framedBox(ewR * 1.92, 0.24, 0.34, BRONZE_MID, 0.03);
      spoke.rotation.z = (s / 4) * Math.PI;
      ewGroup.add(spoke);
    }
    const ewVaneW = toLen(ew.vaneWidth);
    for (const sign of [-1, 1] as const) {
      const vane = framedBox(0.56, ewVaneW, 1.2, LAPIS_MAT, 0.04);
      vane.position.set(sign * ewR, 0, 0.25);
      ewGroup.add(vane);
      const goldCap = framedBox(0.68, ewVaneW * 0.42, 1.28, GOLD_MAT, 0);
      goldCap.position.set(sign * ewR, 0, 0.3);
      ewGroup.add(goldCap);
    }
    const ewAura = new THREE.Mesh(THIN_RING_GEO, ECLIPSE_AURA_MAT);
    ewAura.scale.setScalar(ewR * 2.16);
    ewAura.position.z = 0.25;
    ewAura.visible = false;
    ewGroup.add(ewAura);

    this.root.add(ewGroup);
    this.eclipseRingGroup = ewGroup;
    this.eclipseAura = ewAura;

    // Overhead Pyramid Tether Arch at Eclipse Wheel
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

    // 1. Update Shimmering Mirages
    for (let i = 0; i < run.mirages.length; i++) {
      const st = run.mirages[i];
      const grp = this.mirageGroups[i];
      if (!grp) continue;
      grp.visible = st.state === 'active';
      if (grp.visible) {
        grp.position.y = toY(st.def.y) + Math.sin(t * 3.8 + i * 2) * 0.12;
        const pulse = 0.96 + 0.06 * Math.sin(t * 7.2 + i);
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

    // 4. Update Colossal Hourglass Cistern & live Sand Waterfall
    const hg = mirage.hourglass;
    const hgState = run.hourglass;
    if (this.hourglassTopSand && this.hourglassBotSand) {
      const f = hgState.topBulbFill;
      this.hourglassTopSand.scale.set(2.1 * f, 1.65 * f, 1.45 * f);
      this.hourglassTopSand.position.y = 0.08 + 0.85 * f;
      const bf = 1.05 - f * 0.65;
      this.hourglassBotSand.scale.set(2.15 * bf, 1.55 * bf, 1.5 * bf);
      this.hourglassBotSand.position.y = -2.2 + 0.75 * bf;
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
    const streamMat = hgState.frozen ? FROZEN_SAND_MAT : SAND_STREAM_MAT;
    for (let i = 0; i < this.sandSegments.length; i++) {
      const seg = this.sandSegments[i];
      seg.visible = showSand;
      if (!showSand) continue;
      seg.material = streamMat;
      const u0 = i / SAND_SEGMENTS;
      const u1 = (i + 1) / SAND_SEGMENTS;
      const uMid = (u0 + u1) * 0.5;
      const x0 = spoutX + hgState.streamBendX * u0 * u0;
      const x1 = spoutX + hgState.streamBendX * u1 * u1;
      const y0 = spoutY + totalH * u0;
      const y1 = spoutY + totalH * u1;
      const dxU = toX(x1) - toX(x0);
      const dyU = toY(y1) - toY(y0);
      const segLen = Math.max(0.15, Math.hypot(dxU, dyU));
      const wScale = toLen(hg.width) * (0.64 + 0.08 * uMid) * (hgState.frozen ? 0.92 : Math.max(0.25, hgState.flow));
      const shimmer = hgState.frozen ? 1 : 0.96 + 0.06 * Math.sin(t * 20 - i * 0.8);
      seg.position.set(toX((x0 + x1) * 0.5), toY((y0 + y1) * 0.5), -0.22);
      seg.rotation.z = Math.atan2(dyU, dxU) - Math.PI * 0.5;
      seg.scale.set(wScale * shimmer, segLen * 1.24, wScale * 0.74);
    }
    if (this.sandSplash) {
      this.sandSplash.visible = showSand && !hgState.frozen && hgState.flow > 0.25;
      if (this.sandSplash.visible) {
        const endX = spoutX + hgState.streamBendX;
        this.sandSplash.position.set(toX(endX), toY(botY) + 0.22, -0.22);
        const s = 0.85 + 0.2 * Math.sin(t * 16);
        this.sandSplash.scale.set(1.9 * s * hgState.flow, 0.65 * hgState.flow, 1.25 * s);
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

      // Live reflected laser beam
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

        // Distinct cyan-gold beam when aligned into the Sun-Crystal vs blazing solar-orange hazard sweep!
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

      // Sun-Crystal spin & glow
      const charged = m.crystalCharged || sim.now < m.updraftActiveUntil;
      ref.crystal.rotation.y = t * (charged ? 3.8 : 1.1);
      ref.crystalRing.rotation.z = t * (charged ? 2.6 : 0.5);
      ref.crystalMat.color.setHex(charged ? 0x7efcf2 : m.def.id === 'capstone' ? 0xf2c64c : 0x2a66cc);
      ref.crystalMat.emissive.setHex(charged ? 0x24d4c8 : m.def.id === 'capstone' ? 0x6b4808 : 0x0e2a66);
      ref.crystalMat.emissiveIntensity = charged ? 0.82 : 0.28;

      // Golden Super-Updraft plume visibility & swirl animation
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

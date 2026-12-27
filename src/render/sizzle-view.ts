import { buildSprings } from './sizzle-springs';
import * as THREE from 'three';
import { SIZZLE as S } from '../sim/config';
import { sizzle } from '../sim/levels/mt-sizzle';
import type { Sim } from '../sim/sim';
import type { SizzleDebrisKind, SizzleRun } from '../sim/sizzle';
import { FRONT_Z, toLen, toX, toY } from './coords';
import { part, toonRamp } from './materials';

const POOL = 72;

// Shared module-level geometries (allocated once, zero GPU leaks across restarts or level swaps).
const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const TAPER_CYL_GEO = new THREE.CylinderGeometry(0.42, 0.56, 1, 8);
const HEX_CYL_GEO = new THREE.CylinderGeometry(0.52, 0.64, 1, 6);
const OCT_CYL_GEO = new THREE.CylinderGeometry(0.54, 0.44, 1, 8);
const CONE_GEO = new THREE.ConeGeometry(0.5, 1, 7);
const SPHERE_GEO = new THREE.SphereGeometry(0.5, 10, 8);
const DODEC_GEO = new THREE.DodecahedronGeometry(0.5, 0);
const RING_GEO = new THREE.TorusGeometry(0.5, 0.11, 8, 20);
const THIN_RING_GEO = new THREE.TorusGeometry(0.5, 0.065, 6, 16);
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

// Volcanic Spa Signal Palette:
// - Warm toasted bamboo, rattan & hammered brass = interactive spa contraptions
// - Luminous turquoise / seafoam = safe bounce, thermal lift, and super-plumes
// - Craggy pale ash-pumice & dark basalt = floating rafts, piers & crater plug
// - Fiery molten orange = heat cracks, torches & active lava veins
const BAMBOO_LIGHT = toon(0xead9a8);
const BAMBOO_MID = toon(0xcfae6e);
const BAMBOO_DARK = toon(0x8a6432);
const ROPE_MAT = toon(0x6b4a26);
const BRASS_GOLD = toon(0xf4c44e, { emissive: 0x5c3e08, emissiveIntensity: 0.25 });
const BRASS_BRIGHT = basic(0xffe07a);
const IRON_MAT = toon(0x36323e);
const TURQUOISE = toon(0x38d8c8, { emissive: 0x0e5e56, emissiveIntensity: 0.28 });
const TURQUOISE_RING = new THREE.MeshBasicMaterial({
  color: 0xa6fcf2,
  transparent: true,
  opacity: 0.5,
  depthWrite: false,
});
const CORAL_ACCENT = toon(0xf05d4e);
const PUMICE_LIGHT = toon(0xc8bfb5);
const OBSIDIAN_MAT = toon(0x312b38);
const COCONUT_MAT = toon(0x7c4a26);
const LAVA_GLOW_MAT = basic(0xff6b24);
const FROZEN_SHIMMER = new THREE.MeshBasicMaterial({
  color: 0x7ef2ff,
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
});

const DEBRIS_MATS: Record<SizzleDebrisKind, THREE.Material> = {
  bamboo: BAMBOO_LIGHT,
  coconut: COCONUT_MAT,
  basalt: PUMICE_LIGHT,
  lava: basic(0xff7426),
  steam: basic(0xaefcf4, 0.65),
  spark: BRASS_BRIGHT,
  gong: BRASS_GOLD,
};

/** Feathered view-angle & top/bottom faded turquoise-gold thermal plume shader (zero hard cylinder edges!). */
function makeFeatheredPlumeMat(): {
  mat: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number }; uIntensity: { value: number }; uOpacity: { value: number } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.35 },
    uOpacity: { value: 0.65 },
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
      uniform float uTime, uIntensity, uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float edge = pow(abs(dot(n, v)), 1.35);
        float botFade = smoothstep(0.0, 0.14, vUv.y);
        float topFade = 1.0 - smoothstep(0.62, 1.0, vUv.y);
        float wisp = sin(vUv.x * 18.85 + sin(vUv.y * 8.0 - uTime * 7.5)) * 0.5 + 0.5;
        float core = sin(vUv.x * 6.283 + uTime * 4.0) * 0.2 + 0.8;
        vec3 idleCol = vec3(0.32, 0.82, 0.78);
        vec3 superCol = mix(vec3(0.35, 0.96, 0.88), vec3(1.0, 0.9, 0.52), smoothstep(0.45, 0.95, wisp * 0.65 + (1.0 - vUv.y) * 0.45));
        vec3 col = mix(idleCol, superCol, uIntensity);
        float alpha = edge * botFade * topFade * uOpacity * (0.48 + 0.52 * wisp) * core;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/** Add segmented bamboo culm with dark rope node rings. */
function makeBambooPole(radius: number, height: number, mat: THREE.Material = BAMBOO_MID): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(CYL_GEO, mat);
  shaft.scale.set(radius * 2, height, radius * 2);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);
  const joints = Math.max(1, Math.min(5, Math.floor(height / 1.15)));
  for (let i = 1; i <= joints; i++) {
    const ring = new THREE.Mesh(THIN_RING_GEO, ROPE_MAT);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(radius * 2.22, radius * 2.22, radius * 1.8);
    ring.position.y = -height * 0.5 + (i / (joints + 1)) * height;
    g.add(ring);
  }
  return g;
}

interface DropView {
  group: THREE.Group;
  rope: THREE.Mesh;
  body: THREE.Group;
}

interface RaftView {
  group: THREE.Group;
  glowStrip: THREE.Mesh;
  glowMat: THREE.MeshBasicMaterial;
  freezeWrap: THREE.Mesh;
  chainL: THREE.Mesh;
  chainR: THREE.Mesh;
}

interface PressureLinkView {
  totemPivot: THREE.Group;
  boulderCork: THREE.Group;
  veinSegs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>;
  superPlumeGroup: THREE.Group;
  superPlumeMesh: THREE.Mesh;
  plumeUniforms: { uTime: { value: number }; uIntensity: { value: number }; uOpacity: { value: number } };
  superRings: THREE.Mesh[];
  gaugePivot: THREE.Group;
  gaugeLedMat: THREE.MeshBasicMaterial;
}

/**
 * Sculpted 3D diorama view for Mt. Sizzle's authored Volcanic Spa set pieces
 * (all geometries shared at module scope — zero GPU leaks across restarts).
 */
export class SizzleView {
  private readonly root = new THREE.Group();
  private builtFor: SizzleRun | null = null;
  private lastGen = -1;

  // Zone 1
  private dropViews: DropView[] = [];
  private springBoard: THREE.Group | null = null;
  private gatePennants: THREE.Group | null = null;
  private gateFlames: THREE.Mesh[] = [];
  private tetherRings: THREE.Group[] = [];

  // Zone 2
  private raftViews: RaftView[] = [];
  private cwRock: THREE.Group | null = null;
  private cwLadle: THREE.Group | null = null;
  private cwPulley: THREE.Group | null = null;
  private cwBridge: THREE.Group | null = null;
  private cwCable: THREE.Mesh | null = null;
  private cwBridgeChainL: THREE.Mesh | null = null;
  private cwBridgeChainR: THREE.Mesh | null = null;
  private cwBridgeFreeze: THREE.Mesh | null = null;

  // Zone 3
  private linkViews: PressureLinkView[] = [];
  private corkGroup: THREE.Group | null = null;
  private corkCrackMat: THREE.MeshBasicMaterial | null = null;
  private corkJetL: THREE.Mesh | null = null;
  private corkJetR: THREE.Mesh | null = null;
  private corkPlumeMesh: THREE.Mesh | null = null;
  private corkPlumeUniforms: { uTime: { value: number }; uIntensity: { value: number }; uOpacity: { value: number } } | null = null;

  // Debris pool & per-build disposables (materials & canvas textures only)
  private debrisPool: THREE.Mesh[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTexs: THREE.Texture[] = [];

  constructor(private scene: THREE.Scene) {
    this.root.name = 'sizzleSetPieces';
    this.root.visible = false;
    this.scene.add(this.root);
  }

  private springs?: ReturnType<typeof buildSprings>;

  private clearBuilt() {
    this.springs?.dispose();
    this.springs = undefined;
    this.root.clear();
    for (const m of this.ownedMats) m.dispose();
    for (const tex of this.ownedTexs) tex.dispose();
    this.ownedMats.length = 0;
    this.ownedTexs.length = 0;
    this.dropViews.length = 0;
    this.tetherRings.length = 0;
    this.gateFlames.length = 0;
    this.raftViews.length = 0;
    this.linkViews.length = 0;
    this.debrisPool.length = 0;
    this.springBoard = null;
    this.gatePennants = null;
    this.cwRock = null;
    this.cwLadle = null;
    this.cwPulley = null;
    this.cwBridge = null;
    this.cwCable = null;
    this.cwBridgeChainL = null;
    this.cwBridgeChainR = null;
    this.cwBridgeFreeze = null;
    this.corkGroup = null;
    this.corkCrackMat = null;
    this.corkJetL = null;
    this.corkJetR = null;
    this.corkPlumeMesh = null;
    this.corkPlumeUniforms = null;
    this.builtFor = null;
  }

  private build(sim: Sim, run: SizzleRun) {
    this.clearBuilt();
    this.builtFor = run;
    this.springs = buildSprings(this.root, sim);
    this.lastGen = run.generation;

    // 1) Overhead Sculpted Bamboo & Brass Tether Arches (anchored into lava-surface basalt caissons!)
    const lavaPits = sim.level.lavaPits ?? [];
    for (const arch of sizzle.tetherArches) {
      const g = new THREE.Group();
      const spanU = toLen(arch.span);
      const ax = toX(arch.x);
      const ay = toY(arch.y);
      const beamY = ay + 0.52;

      for (const [dx, side] of [
        [-spanU * 0.48, -1],
        [spanU * 0.48, 1],
      ] as const) {
        const postSimX = arch.x + side * arch.span * 0.48;
        const hostPit = lavaPits.find((lp) => postSimX >= lp.x1 - 24 && postSimX <= lp.x2 + 24);
        const surfaceY = hostPit ? toY(hostPit.surfaceY) : toY(sim.terrain.heightAt(postSimX));
        const baseY = toY(sim.terrain.heightAt(postSimX) + 120);
        const h = Math.max(2.2, beamY - baseY + 0.25);
        const pole = makeBambooPole(0.18, h, BAMBOO_MID);
        pole.position.set(ax + dx, baseY + h * 0.5, -1.65);
        g.add(pole);

        // Grounded stepped basalt caisson rising cleanly OUT of the lava/ground surface with brass bracket!
        const caissonTopY = surfaceY + (hostPit ? 0.52 : 0.36);
        const caissonH = Math.max(1.8, caissonTopY - baseY + 0.4);
        const pier = part(HEX_CYL_GEO, 0x2c2532, { outline: 0.016, emissive: 0x240b05, castShadow: false });
        pier.scale.set(1.12, caissonH, 1.05);
        pier.position.set(ax + dx, caissonTopY - caissonH * 0.5, -1.65);
        const capRock = part(DODEC_GEO, 0x3f3747, { outline: 0.014, castShadow: false });
        capRock.scale.set(1.38, 0.78, 1.2);
        capRock.position.set(ax + dx, surfaceY + (hostPit ? 0.12 : 0.04), -1.65);
        const brassCollar = new THREE.Mesh(RING_GEO, BRASS_GOLD);
        brassCollar.rotation.x = Math.PI / 2;
        brassCollar.scale.set(0.56, 0.56, 0.85);
        brassCollar.position.set(ax + dx, caissonTopY + 0.06, -1.65);
        g.add(pier, capRock, brassCollar);

        // Angled bamboo knee-brace & hanging warm tiki lantern at each corner
        const brace = new THREE.Mesh(CYL_GEO, BAMBOO_DARK);
        brace.scale.set(0.16, 1.15, 0.16);
        brace.position.set(ax + dx - side * 0.36, beamY - 0.44, -1.56);
        brace.rotation.z = side * 0.78;
        const lantern = new THREE.Mesh(SPHERE_GEO, BRASS_BRIGHT);
        lantern.scale.set(0.32, 0.38, 0.32);
        lantern.position.set(ax + dx - side * 0.55, beamY - 0.72, -1.42);
        g.add(brace, lantern);
      }

      // Twin lashed bamboo overhead beam + thatch ridge cap (no non-uniform scaled outline end-spikes!)
      const beamMain = part(CYL_GEO, 0xead9a8, { outline: false, castShadow: true });
      beamMain.rotation.z = Math.PI / 2;
      beamMain.scale.set(0.36, spanU * 1.06, 0.36);
      beamMain.position.set(ax, beamY, -1.54);
      const thatchCap = part(BOX_GEO, 0xd4a448, { outline: false, castShadow: false });
      thatchCap.scale.set(spanU * 0.96, 0.22, 0.62);
      thatchCap.position.set(ax, beamY + 0.24, -1.54);
      g.add(beamMain, thatchCap);

      // Decorative turquoise & coral spa pennants flanking the brass ring
      for (const side of [-1, 1]) {
        const flag = part(CONE_GEO, side < 0 ? 0x38d8c8 : 0xf05d4e, { outline: 0.01, castShadow: false });
        flag.scale.set(0.46, 0.72, 0.14);
        flag.rotation.z = Math.PI;
        flag.position.set(ax + side * 1.35, ay - 0.02, -0.92);
        g.add(flag);
      }

      // Gleaming multi-ring Brass Halo Tether anchor with rotating inner diamond glint
      const ringGroup = new THREE.Group();
      ringGroup.position.set(ax, ay - 0.16, -0.35);
      const outerRing = new THREE.Mesh(RING_GEO, BRASS_GOLD);
      outerRing.scale.set(1.22, 1.22, 1.22);
      const innerRing = new THREE.Mesh(THIN_RING_GEO, BRASS_BRIGHT);
      innerRing.scale.set(0.92, 0.92, 0.92);
      const glint = new THREE.Mesh(DODEC_GEO, TURQUOISE);
      glint.scale.set(0.28, 0.36, 0.28);
      ringGroup.add(outerRing, innerRing, glint);
      g.add(ringGroup);
      this.tetherRings.push(ringGroup);
      this.root.add(g);
    }

    // 2) Zone 1/3 Canopy Drops (Coconut Cluster, Hammered Brass Tiki Gong, Obsidian Crystal Lantern)
    for (const drop of run.drops) {
      const group = new THREE.Group();
      const rope = new THREE.Mesh(CYL_GEO, ROPE_MAT);
      rope.scale.set(0.09, 1, 0.09);
      group.add(rope);

      const body = new THREE.Group();
      if (drop.def.kind === 'coconut') {
        for (const [cx, cy, cz, sc] of [
          [0, 0, 0, 1.0],
          [-0.36, 0.18, 0.14, 0.72],
          [0.34, 0.14, -0.1, 0.68],
        ] as const) {
          const nut = part(SPHERE_GEO, 0x7c4a26, { outline: 0.016, castShadow: true });
          nut.scale.set(0.92 * sc, 1.06 * sc, 0.88 * sc);
          nut.position.set(cx, cy, cz);
          body.add(nut);
        }
        for (const side of [-1, 1]) {
          const leaf = part(CONE_GEO, 0x34b262, { outline: 0.012, castShadow: false });
          leaf.scale.set(0.42, 1.15, 0.16);
          leaf.position.set(side * 0.42, 0.56, 0.04);
          leaf.rotation.z = side * -1.12;
          body.add(leaf);
        }
        const lash = new THREE.Mesh(THIN_RING_GEO, BAMBOO_LIGHT);
        lash.rotation.x = Math.PI * 0.5;
        lash.scale.set(0.92, 0.92, 0.92);
        lash.position.y = 0.28;
        body.add(lash);
      } else if (drop.def.kind === 'gong') {
        const disc = part(CYL_GEO, 0xf4c44e, { outline: 0.018, emissive: 0x5c3e08, castShadow: true });
        disc.rotation.x = Math.PI * 0.5;
        disc.scale.set(1.42, 0.22, 1.42);
        const boss = part(SPHERE_GEO, 0xf05d4e, { outline: 0.014, castShadow: false });
        boss.scale.set(0.54, 0.54, 0.34);
        boss.position.z = 0.12;
        const rim = new THREE.Mesh(RING_GEO, BAMBOO_LIGHT);
        rim.scale.set(1.46, 1.46, 0.95);
        const tassel = part(CONE_GEO, 0x38d8c8, { outline: 0.01, castShadow: false });
        tassel.scale.set(0.24, 0.48, 0.24);
        tassel.position.set(0, -0.82, 0.04);
        body.add(disc, boss, rim, tassel);
      } else {
        const cage = part(HEX_CYL_GEO, 0x363040, { outline: 0.016, castShadow: true });
        cage.scale.set(1.12, 1.15, 1.12);
        const core = part(DODEC_GEO, 0x4ef0de, { outline: false, emissive: 0x1aa89c, castShadow: false });
        core.scale.set(0.86, 0.92, 0.86);
        const cap = part(CONE_GEO, 0xf4c44e, { outline: 0.014, castShadow: false });
        cap.scale.set(1.38, 0.48, 1.38);
        cap.position.y = 0.78;
        const baseLip = part(CYL_GEO, 0x2b2532, { outline: 0.012, castShadow: false });
        baseLip.scale.set(1.05, 0.2, 1.05);
        baseLip.position.y = -0.62;
        body.add(cage, core, cap, baseLip);
      }
      group.add(body);
      this.root.add(group);
      this.dropViews.push({ group, rope, body });
    }

    // 3) High Canopy Sculpted Bamboo Spring-Bough (tip of Deck #2)
    const sb = sizzle.springBough;
    const sbW = toLen(sb.width);
    const sbGroup = new THREE.Group();
    sbGroup.position.set(toX(sb.x - sb.width * 0.4), toY(sb.y), 0);
    const mountBlock = part(BOX_GEO, 0x6b4a26, { outline: 0.014, castShadow: true });
    mountBlock.scale.set(0.45, 0.42, 1.56);
    mountBlock.position.set(0.15, -0.02, 0);
    // Three parallel laminated bamboo diving slats
    for (const dz of [-0.46, 0, 0.46]) {
      const slat = part(CYL_GEO, dz === 0 ? 0xf2e3be : 0xd9be84, { outline: 0.014, castShadow: true });
      slat.rotation.z = Math.PI / 2;
      slat.scale.set(0.24, sbW, 0.36);
      slat.position.set(sbW * 0.48, 0.06, dz);
      sbGroup.add(slat);
    }
    const tipPad = part(BOX_GEO, 0x38d8c8, { outline: 0.014, emissive: 0x0e5e56, castShadow: false });
    tipPad.scale.set(0.62, 0.24, 1.48);
    tipPad.position.set(sbW * 0.86, 0.12, 0);
    const chevron = part(CONE_GEO, 0xffe07a, { outline: 0.01, castShadow: false });
    chevron.scale.set(0.32, 0.42, 0.14);
    chevron.rotation.z = -Math.PI / 2;
    chevron.position.set(sbW * 0.88, 0.28, 0.25);
    // Coiled brass leaf-spring bolted underneath
    for (const [cx, cy] of [[sbW * 0.24, -0.24], [sbW * 0.46, -0.18]] as const) {
      const coil = new THREE.Mesh(RING_GEO, BRASS_GOLD);
      coil.scale.set(0.44, 0.44, 0.72);
      coil.position.set(cx, cy, 0);
      sbGroup.add(coil);
    }
    sbGroup.add(mountBlock, tipPad, chevron);
    this.springBoard = sbGroup;
    this.root.add(sbGroup);

    // 4) Sculpted Tiki Spa Welcome Gate ("HOT TUB SPA · OPEN" archway before Caldera Rim)
    const gateX = toX(sizzle.welcomeGateX);
    const gateY = toY(sim.terrain.heightAt(sizzle.welcomeGateX));
    const gateGroup = new THREE.Group();
    gateGroup.position.set(gateX, gateY, -1.25);
    for (const [dx, side] of [[-1.35, -1], [1.35, 1]] as const) {
      const post = makeBambooPole(0.18, 4.1, BAMBOO_LIGHT);
      post.position.set(dx, 2.02, 0);
      const foot = part(DODEC_GEO, 0x3b333d, { outline: 0.014, castShadow: false });
      foot.scale.set(0.95, 0.62, 0.88);
      foot.position.set(dx, 0.22, 0);
      const brace = new THREE.Mesh(CYL_GEO, BAMBOO_DARK);
      brace.scale.set(0.14, 0.86, 0.14);
      brace.position.set(dx - side * 0.3, 3.32, 0);
      brace.rotation.z = side * 0.78;
      // Carved obsidian tiki torch bowl + flickering teardrop flame
      const bowl = part(OCT_CYL_GEO, 0x36303d, { outline: 0.014, castShadow: false });
      bowl.scale.set(0.62, 0.42, 0.62);
      bowl.position.set(dx, 4.18, 0);
      const flame = new THREE.Mesh(CONE_GEO, LAVA_GLOW_MAT);
      flame.scale.set(0.38, 0.68, 0.38);
      flame.position.set(dx, 4.65, 0);
      this.gateFlames.push(flame);
      gateGroup.add(post, foot, brace, bowl, flame);
    }
    const header = part(BOX_GEO, 0x6b4726, { outline: 0.016, castShadow: true });
    header.scale.set(3.45, 0.58, 0.36);
    header.position.set(0, 3.82, 0);
    // Pitched palm-thatch gate roof eave
    const roofL = part(BOX_GEO, 0xd4a448, { outline: 0.013, castShadow: false });
    roofL.scale.set(2.05, 0.18, 0.78);
    roofL.position.set(-0.92, 4.24, 0);
    roofL.rotation.z = 0.12;
    const roofR = part(BOX_GEO, 0xba8b34, { outline: 0.013, castShadow: false });
    roofR.scale.set(2.05, 0.18, 0.78);
    roofR.position.set(0.92, 4.24, 0);
    roofR.rotation.z = -0.12;
    gateGroup.add(header, roofL, roofR);

    // Canvas-textured "HOT TUB SPA · OPEN" sign face (replaces empty teal rectangle!)
    if (typeof document !== 'undefined') {
      const gcv = document.createElement('canvas');
      gcv.width = 512;
      gcv.height = 96;
      const gg = gcv.getContext('2d');
      if (gg) {
        gg.fillStyle = '#1e5b5e';
        gg.fillRect(0, 0, 512, 96);
        gg.strokeStyle = '#ffd166';
        gg.lineWidth = 8;
        gg.strokeRect(5, 5, 502, 86);
        gg.fillStyle = '#fff5dc';
        gg.font = 'bold 40px Trebuchet MS, Arial, sans-serif';
        gg.textAlign = 'center';
        gg.textBaseline = 'middle';
        gg.fillText('HOT TUB SPA · OPEN', 256, 50);
      }
      const gTex = new THREE.CanvasTexture(gcv);
      gTex.colorSpace = THREE.SRGBColorSpace;
      this.ownedTexs.push(gTex);
      const gMat = new THREE.MeshBasicMaterial({ map: gTex });
      this.ownedMats.push(gMat);
      const signFace = new THREE.Mesh(PLANE_GEO, gMat);
      signFace.scale.set(3.2, 0.48, 1);
      signFace.position.set(0, 3.82, 0.19);
      gateGroup.add(signFace);
    } else {
      const fallback = new THREE.Mesh(PLANE_GEO, TURQUOISE);
      fallback.scale.set(3.2, 0.48, 1);
      fallback.position.set(0, 3.82, 0.19);
      gateGroup.add(fallback);
    }

    const pennants = new THREE.Group();
    for (let i = -3; i <= 3; i++) {
      const p = part(CONE_GEO, i % 2 === 0 ? 0x38d8c8 : 0xf05d4e, { outline: 0.008, castShadow: false });
      p.scale.set(0.32, 0.54, 0.1);
      p.rotation.z = Math.PI;
      p.position.set(i * 0.39, 3.26 - Math.abs(i) * 0.05, 0.14);
      pennants.add(p);
    }
    gateGroup.add(pennants);
    this.gatePennants = pennants;
    this.root.add(gateGroup);

    // 5) Zone 2: 6 High-Contrast Obsidian-Hull & Turquoise-Trim Spa Rafts (unmistakable against molten lava!)
    for (const raft of run.rafts) {
      const group = new THREE.Group();
      const wU = toLen(raft.width);
      // Deep charcoal-obsidian 3-lobe basalt hull with crisp ink outline so rafts pop off bright magma
      const coreRock = part(DODEC_GEO, 0x26212c, { outline: 0.022, castShadow: true });
      coreRock.scale.set(wU * 0.96, 0.76, 1.52);
      coreRock.position.set(0, -0.02, 0);
      const lobeL = part(DODEC_GEO, 0x332c3b, { outline: 0.018, castShadow: false });
      lobeL.scale.set(wU * 0.46, 0.62, 1.36);
      lobeL.position.set(-wU * 0.35, -0.08, 0.06);
      lobeL.rotation.y = 0.5;
      const lobeR = part(DODEC_GEO, 0x2e2836, { outline: 0.018, castShadow: false });
      lobeR.scale.set(wU * 0.46, 0.62, 1.36);
      lobeR.position.set(wU * 0.35, -0.08, -0.06);
      lobeR.rotation.y = -0.45;
      const underKeel = part(HEX_CYL_GEO, 0x1a1620, { outline: 0.014, castShadow: false });
      underKeel.scale.set(wU * 0.84, 0.36, 1.24);
      underKeel.position.set(0, -0.34, 0);

      // Cool turquoise-seafoam spa bumper rail (Mt. Sizzle's "safe platform" cue!) + dark-teak walkable deck planks
      const bumperFront = part(BOX_GEO, 0x38d8c8, { outline: false, emissive: 0x0e5e56, castShadow: false });
      bumperFront.scale.set(wU * 0.94, 0.16, 0.16);
      bumperFront.position.set(0, 0.22, 0.66);
      const bumperBack = part(BOX_GEO, 0x26a69a, { outline: false, castShadow: false });
      bumperBack.scale.set(wU * 0.94, 0.14, 0.14);
      bumperBack.position.set(0, 0.22, -0.66);
      const deckBase = part(BOX_GEO, 0x4f321e, { outline: false, castShadow: false });
      deckBase.scale.set(wU * 0.9, 0.12, 1.24);
      deckBase.position.set(0, 0.22, 0);

      const slatCount = 6;
      for (let s = 0; s < slatCount; s++) {
        const sx = -wU * 0.41 + (s / (slatCount - 1)) * wU * 0.82;
        const slat = part(BOX_GEO, s % 2 === 0 ? 0x7a4e2c : 0x643e22, { outline: 0.01, castShadow: false });
        slat.scale.set(0.46, 0.11, 1.32);
        slat.position.set(sx, 0.31, 0);
        group.add(slat);
      }
      // Corner brass/iron mooring bollards so every raft silhouette reads as a solid floating dock
      for (const [bx, bz] of [
        [-wU * 0.42, 0.56],
        [wU * 0.42, 0.56],
        [-wU * 0.42, -0.56],
        [wU * 0.42, -0.56],
      ] as const) {
        const bollard = part(CYL_GEO, 0x2b2634, { outline: 0.012, castShadow: false });
        bollard.scale.set(0.2, 0.34, 0.2);
        bollard.position.set(bx, 0.42, bz);
        const cap = new THREE.Mesh(SPHERE_GEO, BRASS_GOLD);
        cap.scale.set(0.22, 0.16, 0.22);
        cap.position.set(bx, 0.58, bz);
        group.add(bollard, cap);
      }

      const glowMat = basic(0xff6b24, 0.08);
      this.ownedMats.push(glowMat);
      const glowStrip = new THREE.Mesh(HEX_CYL_GEO, glowMat);
      glowStrip.scale.set(wU * 0.88, 0.16, 1.32);
      glowStrip.position.y = -0.18;
      const freezeWrap = new THREE.Mesh(BOX_GEO, FROZEN_SHIMMER);
      freezeWrap.scale.set(wU * 1.06, 0.88, 1.58);
      freezeWrap.visible = false;

      // Slack anchor chains descending into the magma bed
      const chainL = new THREE.Mesh(CYL_GEO, IRON_MAT);
      chainL.scale.set(0.11, 2.8, 0.11);
      chainL.position.set(-wU * 0.36, -1.5, -0.55);
      const chainR = new THREE.Mesh(CYL_GEO, IRON_MAT);
      chainR.scale.set(0.11, 2.8, 0.11);
      chainR.position.set(wU * 0.36, -1.5, -0.55);

      group.add(coreRock, lobeL, lobeR, underKeel, bumperFront, bumperBack, deckBase, glowStrip, freezeWrap, chainL, chainR);
      this.root.add(group);
      this.raftViews.push({ group, glowStrip, glowMat, freezeWrap, chainL, chainR });
    }

    // 6) Zone 2B: Compact Camera-Framed Tiki Counterweight Crane, Iron-Banded Ladle & Stone Spa Causeway Bridge
    const cwDef = sizzle.counterweight;
    const craneX = toX(cwDef.craneX);
    const craneBaseY = toY(sim.terrain.heightAt(cwDef.craneX));
    const craneTopY = craneBaseY + 3.65; // Compact height stays cleanly BELOW the top HUD bar!
    const craneGroup = new THREE.Group();

    const legL = makeBambooPole(0.16, 3.85, BAMBOO_LIGHT);
    legL.position.set(craneX - 0.68, craneBaseY + 1.82, -1.15);
    legL.rotation.z = -0.18;
    const legR = makeBambooPole(0.16, 3.85, BAMBOO_LIGHT);
    legR.position.set(craneX + 0.68, craneBaseY + 1.82, -1.15);
    legR.rotation.z = 0.18;
    const crossBrace = part(CYL_GEO, 0x8a6432, { outline: 0.01, castShadow: false });
    crossBrace.rotation.z = Math.PI / 2;
    crossBrace.scale.set(0.16, 1.45, 0.16);
    crossBrace.position.set(craneX, craneBaseY + 1.45, -1.15);
    for (const fx of [-0.96, 0.96]) {
      const fRock = part(DODEC_GEO, 0x3b333d, { outline: 0.014, castShadow: false });
      fRock.scale.set(0.82, 0.56, 0.78);
      fRock.position.set(craneX + fx, craneBaseY + 0.18, -1.15);
      craneGroup.add(fRock);
    }

    // Horizontal crane boom spanning cleanly from A-frame to far hoist shackle (ends neatly over bridge)
    const bridgeRightShackleX = toX(cwDef.bridgeX2 - 55);
    const boomLeftX = craneX - 1.3;
    const boomLen = Math.max(4, bridgeRightShackleX + 0.7 - boomLeftX);
    const arm = part(CYL_GEO, 0xcfae6e, { outline: false, castShadow: true });
    arm.rotation.z = Math.PI / 2;
    arm.scale.set(0.32, boomLen, 0.32);
    arm.position.set(boomLeftX + boomLen * 0.5, craneTopY, -1.05);

    // Braced timber counterweight trigger shelf holding the Gustable basalt rock
    const shelf = part(BOX_GEO, 0xead9a8, { outline: 0.014, castShadow: true });
    shelf.scale.set(1.75, 0.24, 0.92);
    shelf.position.set(toX(cwDef.shelfX), toY(cwDef.shelfY) - 0.44, -0.45);
    const shelfProp = part(CYL_GEO, 0x8a6432, { outline: 0.01, castShadow: false });
    shelfProp.scale.set(0.16, 1.9, 0.16);
    shelfProp.position.set(toX(cwDef.shelfX) - 0.4, toY(cwDef.shelfY) - 1.4, -0.58);
    craneGroup.add(legL, legR, crossBrace, arm, shelf, shelfProp);

    // Spoked brass pulley wheel
    const pulley = new THREE.Group();
    pulley.position.set(toX(cwDef.ladleX), craneTopY, -0.78);
    const wheel = new THREE.Mesh(RING_GEO, BRASS_GOLD);
    wheel.scale.set(0.92, 0.92, 0.92);
    const spokeA = new THREE.Mesh(BOX_GEO, BAMBOO_DARK);
    spokeA.scale.set(0.84, 0.13, 0.14);
    const spokeB = new THREE.Mesh(BOX_GEO, BAMBOO_DARK);
    spokeB.scale.set(0.13, 0.84, 0.14);
    pulley.add(wheel, spokeA, spokeB);
    craneGroup.add(pulley);
    this.cwPulley = pulley;

    // Sculpted Gustable Basalt Counterweight Rock
    const rockGroup = new THREE.Group();
    const rockMain = part(DODEC_GEO, 0x5b5563, { outline: 0.018, castShadow: true });
    rockMain.scale.set(1.12, 0.96, 1.02);
    const rockRim = part(THIN_RING_GEO, 0xf4c44e, { outline: false, castShadow: false });
    rockRim.rotation.x = Math.PI / 2;
    rockRim.scale.set(0.95, 0.95, 0.95);
    rockGroup.add(rockMain, rockRim);
    this.cwRock = rockGroup;
    this.root.add(rockGroup);

    // Iron hoist chains linking the crane boom cleanly down to the Stone Spa Bridge
    const chainL = new THREE.Mesh(CYL_GEO, IRON_MAT);
    chainL.scale.set(0.1, 1, 0.1);
    const chainR = new THREE.Mesh(CYL_GEO, IRON_MAT);
    chainR.scale.set(0.1, 1, 0.1);
    this.cwBridgeChainL = chainL;
    this.cwBridgeChainR = chainR;
    this.root.add(chainL, chainR);

    // Sculpted Iron-Banded Volcanic Cauldron Ladle
    const ladle = new THREE.Group();
    const bowl = part(OCT_CYL_GEO, 0x322b38, { outline: 0.018, castShadow: true });
    bowl.scale.set(1.62, 0.78, 1.48);
    const band = new THREE.Mesh(THIN_RING_GEO, IRON_MAT);
    band.rotation.x = Math.PI * 0.5;
    band.scale.set(1.56, 1.56, 1.3);
    band.position.y = -0.05;
    const rim = new THREE.Mesh(RING_GEO, BRASS_GOLD);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(1.72, 1.72, 1.12);
    rim.position.y = 0.36;
    const targetRing = new THREE.Mesh(THIN_RING_GEO, CORAL_ACCENT);
    targetRing.rotation.x = Math.PI * 0.5;
    targetRing.scale.set(1.0, 1.0, 1.0);
    targetRing.position.y = 0.4;
    ladle.add(bowl, band, rim, targetRing);
    this.cwLadle = ladle;
    this.root.add(ladle);

    // Vertical hoist cable from pulley to ladle
    const cable = new THREE.Mesh(CYL_GEO, IRON_MAT);
    cable.scale.set(0.09, 1, 0.09);
    this.cwCable = cable;
    this.root.add(cable);

    // Sculpted Stone & Bamboo Spa Causeway Bridge (outline: false on wide spans avoids non-uniform end-cap spikes!)
    const bridgeW = toLen(cwDef.bridgeX2 - cwDef.bridgeX1);
    const bridgeGroup = new THREE.Group();
    const bridgeDeck = part(BOX_GEO, 0x5c5360, { outline: false, castShadow: true });
    bridgeDeck.scale.set(bridgeW, 0.62, 1.88);
    const bambooTop = part(BOX_GEO, 0xead9a8, { outline: false, castShadow: false });
    bambooTop.scale.set(bridgeW * 0.98, 0.16, 1.74);
    bambooTop.position.y = 0.34;
    // Carved side stone parapet curbs & glowing underside magma lip
    const curb = part(BOX_GEO, 0x413946, { outline: false, castShadow: false });
    curb.scale.set(bridgeW * 0.99, 0.24, 0.22);
    curb.position.set(0, 0.42, -0.86);
    const bridgeGlow = new THREE.Mesh(BOX_GEO, LAVA_GLOW_MAT);
    bridgeGlow.scale.set(bridgeW * 0.95, 0.14, 1.82);
    bridgeGlow.position.y = -0.32;
    // Stone arch ribs underneath
    for (let r = -2; r <= 2; r++) {
      const rib = part(HEX_CYL_GEO, 0x3b333d, { outline: 0.012, castShadow: false });
      rib.scale.set(0.62, 0.48, 1.65);
      rib.position.set((r / 2.4) * bridgeW * 0.46, -0.34, 0);
      bridgeGroup.add(rib);
    }
    const bridgeFreeze = new THREE.Mesh(BOX_GEO, FROZEN_SHIMMER);
    bridgeFreeze.scale.set(bridgeW * 1.03, 0.98, 2.12);
    bridgeFreeze.visible = false;
    bridgeGroup.add(bridgeDeck, bambooTop, curb, bridgeGlow, bridgeFreeze);
    this.cwBridge = bridgeGroup;
    this.cwBridgeFreeze = bridgeFreeze;
    this.root.add(craneGroup, bridgeGroup);

    // 7) Zone 3: 2 Linked Pressure Plumbing Systems (Carved Tiki Idol + Volcanic Fissure Conduit + Feathered Super-Vent B)
    for (const link of run.pressureLinks) {
      const def = link.def;

      // Sculpted Multi-Tier Carved Cedar Tiki Plug Idol (replaces plain beige tilted rectangle!)
      const totemPivot = new THREE.Group();
      totemPivot.position.set(toX(def.totemX), toY(sim.terrain.heightAt(def.totemX)), 0);
      const plinth = part(HEX_CYL_GEO, 0x3b333d, { outline: 0.015, castShadow: false });
      plinth.scale.set(0.95, 0.45, 0.95);
      plinth.position.y = 0.2;
      const trunk = part(TAPER_CYL_GEO, 0x8c5630, { outline: 0.018, castShadow: true });
      trunk.scale.set(0.86, 2.65, 0.86);
      trunk.position.y = 1.56;
      const collarRing = part(THIN_RING_GEO, 0xead9a8, { outline: 0.01, castShadow: false });
      collarRing.rotation.x = Math.PI / 2;
      collarRing.scale.set(0.84, 0.84, 1.2);
      collarRing.position.y = 1.15;
      const mask = part(BOX_GEO, 0xd84b3e, { outline: 0.015, castShadow: false });
      mask.scale.set(0.82, 0.86, 0.72);
      mask.position.set(0, 2.1, 0.14);
      const brow = part(BOX_GEO, 0x38d8c8, { outline: 0.014, castShadow: false });
      brow.scale.set(0.96, 0.24, 0.84);
      brow.position.set(0, 2.62, 0.14);
      const grin = part(BOX_GEO, 0xf2e3be, { outline: 0.01, castShadow: false });
      grin.scale.set(0.56, 0.16, 0.18);
      grin.position.set(0, 1.84, 0.46);
      const eyeL = new THREE.Mesh(SPHERE_GEO, BRASS_BRIGHT);
      eyeL.scale.set(0.22, 0.22, 0.2);
      eyeL.position.set(-0.2, 2.24, 0.48);
      const eyeR = new THREE.Mesh(SPHERE_GEO, BRASS_BRIGHT);
      eyeR.scale.set(0.22, 0.22, 0.2);
      eyeR.position.set(0.2, 2.24, 0.48);
      // Leafy tropical palm headdress on top of the tiki idol
      for (const [fx, rz] of [[-0.28, 0.55], [0, 0.05], [0.28, -0.55]] as const) {
        const frond = part(CONE_GEO, 0x34b262, { outline: 0.01, castShadow: false });
        frond.scale.set(0.32, 0.78, 0.18);
        frond.position.set(fx, 3.04, 0.04);
        frond.rotation.z = rz;
        totemPivot.add(frond);
      }
      totemPivot.add(plinth, trunk, collarRing, mask, brow, grin, eyeL, eyeR);
      this.root.add(totemPivot);

      // Smoking Pale-Pumice Boulder Cork (wedges into Source Blowhole when Sky Boulder plugs it)
      const boulderCork = new THREE.Group();
      const corkRock = part(DODEC_GEO, 0xc8bfb5, { outline: 0.018, castShadow: true });
      corkRock.scale.set(1.52, 1.32, 1.35);
      const corkRing = new THREE.Mesh(RING_GEO, TURQUOISE);
      corkRing.rotation.x = Math.PI * 0.5;
      corkRing.scale.set(1.42, 1.42, 1.0);
      corkRing.position.y = -0.35;
      boulderCork.add(corkRock, corkRing);
      boulderCork.position.set(toX(def.sourceBlowholeX), toY(link.sourceGroundY) + 0.65, 0);
      boulderCork.visible = false;
      this.root.add(boulderCork);

      // Continuous sculpted subterranean volcanic fissure conduit carved into the front cliff wall
      const veinSegs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
      const segs = 10;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= segs; i++) {
        const frac = i / segs;
        const sx = def.sourceBlowholeX + (def.superVentX - def.sourceBlowholeX) * frac;
        // Keep the conduit strictly embedded inside the rock face below the slope surface
        const sy = sim.terrain.heightAt(sx) + 46 + Math.sin(frac * Math.PI) * 18;
        pts.push({ x: toX(sx), y: toY(sy) });
      }
      for (let i = 0; i < segs; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) + 0.08;
        const ang = Math.atan2(dy, dx);
        // Dark carved obsidian fissure channel flush against the cliff cutaway
        const groove = new THREE.Mesh(BOX_GEO, OBSIDIAN_MAT);
        groove.scale.set(len, 0.34, 0.1);
        groove.position.set(mx, my, FRONT_Z + 0.01);
        groove.rotation.z = ang;
        this.root.add(groove);
        // Glowing inner magma/turquoise fissure vein bar
        const mat = basic(0xff6a22, 0.96);
        this.ownedMats.push(mat);
        const vein = new THREE.Mesh(BOX_GEO, mat);
        vein.scale.set(len * 0.98, 0.14, 0.12);
        vein.position.set(mx, my, FRONT_Z + 0.045);
        vein.rotation.z = ang;
        this.root.add(vein);
        veinSegs.push({ mesh: vein, mat });
        // Carved basalt joint socket hiding segment bends
        const node = new THREE.Mesh(DODEC_GEO, OBSIDIAN_MAT);
        node.scale.set(0.32, 0.32, 0.16);
        node.position.set(a.x, a.y, FRONT_Z + 0.02);
        this.root.add(node);
      }

      // Super-Vent B: deeply skirted hexagonal obsidian chimney + slope-aligned apron & terrain-grounded fins/gauge
      const ventGroup = new THREE.Group();
      const ventY = toY(link.superVentGroundY);
      const ventSlope = -sim.terrain.slopeAt(def.superVentX);
      ventGroup.position.set(toX(def.superVentX), ventY, 0);
      const collar = part(HEX_CYL_GEO, 0x322b38, { outline: 0.018, castShadow: true });
      collar.scale.set(2.1, 3.25, 1.85);
      collar.position.y = -1.0;
      // Slope-tilted volcanic mound apron wrapping where the vertical chimney erupts from the 23 deg hillside
      const apron = part(HEX_CYL_GEO, 0x26202c, { outline: 0.016, emissive: 0x280d05, castShadow: false });
      apron.scale.set(2.75, 0.78, 2.15);
      apron.position.set(0, -0.22, 0);
      apron.rotation.z = ventSlope;
      ventGroup.add(apron);
      for (const side of [-1, 1]) {
        const finSimX = def.superVentX + side * 38;
        const finGroundRelY = toY(sim.terrain.heightAt(finSimX)) - ventY;
        const fin = part(DODEC_GEO, 0x453d4d, { outline: 0.014, castShadow: false });
        fin.scale.set(0.88, 1.05, 0.85);
        fin.position.set(side * 0.95, finGroundRelY + 0.14, 0.12);
        ventGroup.add(fin);
      }
      const brassLip = new THREE.Mesh(RING_GEO, BRASS_GOLD);
      brassLip.rotation.x = Math.PI * 0.5;
      brassLip.scale.set(1.78, 1.78, 1.18);
      brassLip.position.y = 0.64;

      // Compact brass pressure gauge dial on a ground-anchored pipe stalk
      const stalkGroundRelY = toY(sim.terrain.heightAt(def.superVentX + 49)) - ventY - 0.35;
      const dialY = Math.max(1.18, stalkGroundRelY + 1.05);
      const stalkH = Math.max(0.85, dialY - stalkGroundRelY);
      const stalk = part(CYL_GEO, 0x4a434f, { outline: 0.01, castShadow: false });
      stalk.scale.set(0.16, stalkH, 0.16);
      stalk.position.set(1.22, stalkGroundRelY + stalkH * 0.5, -0.78);
      const dialRim = part(CYL_GEO, 0xf4c44e, { outline: 0.012, castShadow: false });
      dialRim.rotation.x = Math.PI * 0.5;
      dialRim.scale.set(0.92, 0.16, 0.92);
      dialRim.position.set(1.22, dialY, -0.78);
      const dial = new THREE.Mesh(CYL_GEO, BAMBOO_LIGHT);
      dial.rotation.x = Math.PI * 0.5;
      dial.scale.set(0.76, 0.18, 0.76);
      dial.position.set(1.22, dialY, -0.74);
      const gaugePivot = new THREE.Group();
      gaugePivot.position.set(1.22, dialY, -0.62);
      const needleBlade = new THREE.Mesh(BOX_GEO, CORAL_ACCENT);
      needleBlade.scale.set(0.09, 0.36, 0.1);
      needleBlade.position.y = 0.14;
      const needleHub = new THREE.Mesh(SPHERE_GEO, IRON_MAT);
      needleHub.scale.set(0.18, 0.18, 0.18);
      gaugePivot.add(needleBlade, needleHub);
      const gaugeLedMat = basic(0xff5a22);
      this.ownedMats.push(gaugeLedMat);
      const gaugeLed = new THREE.Mesh(SPHERE_GEO, gaugeLedMat);
      gaugeLed.scale.set(0.26, 0.26, 0.26);
      gaugeLed.position.set(1.22, dialY + 0.54, -0.72);
      ventGroup.add(collar, brassLip, stalk, dialRim, dial, gaugePivot, gaugeLed);

      // Feathered GLSL turquoise-gold thermal plume (zero hard cylinder edges!)
      const superPlumeGroup = new THREE.Group();
      const { mat: plumeMat, uniforms: plumeUniforms } = makeFeatheredPlumeMat();
      this.ownedMats.push(plumeMat);
      const superPlumeMesh = new THREE.Mesh(OPEN_CYL_GEO, plumeMat);
      superPlumeMesh.position.y = 0.5;
      superPlumeGroup.add(superPlumeMesh);
      const superRings: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(THIN_RING_GEO, TURQUOISE_RING);
        ring.rotation.x = Math.PI * 0.5;
        superPlumeGroup.add(ring);
        superRings.push(ring);
      }
      ventGroup.add(superPlumeGroup);
      this.root.add(ventGroup);

      this.linkViews.push({
        totemPivot,
        boulderCork,
        veinSegs,
        superPlumeGroup,
        superPlumeMesh,
        plumeUniforms,
        superRings,
        gaugePivot,
        gaugeLedMat,
      });
    }

    // 8) Zone 3 Finale: Sculpted Tapered Octagonal Volcanic Grand Crater Cork + Roaring Eruption Column!
    const corkGroup = new THREE.Group();
    const wCork = toLen(sizzle.craterCork.width);
    const corkPlug = part(OCT_CYL_GEO, 0x5c5360, { outline: 0.022, castShadow: true });
    corkPlug.scale.set(wCork * 0.96, 1.48, 1.92);
    corkPlug.position.y = -0.14;
    // Craggy pale pumice crown + lashed bamboo landing pad on top
    const corkCrown = part(HEX_CYL_GEO, 0xc8bfb5, { outline: 0.018, castShadow: true });
    corkCrown.scale.set(wCork * 0.94, 0.42, 1.88);
    corkCrown.position.y = 0.46;
    const corkDeck = part(BOX_GEO, 0xead9a8, { outline: 0.012, castShadow: false });
    corkDeck.scale.set(wCork * 0.84, 0.14, 1.56);
    corkDeck.position.y = 0.68;
    // Riveted iron & brass pressure hoops cinching the caldera cork
    const hoopTop = new THREE.Mesh(THIN_RING_GEO, BRASS_GOLD);
    hoopTop.rotation.x = Math.PI / 2;
    hoopTop.scale.set(wCork * 0.98, 1.84, 1.35);
    hoopTop.position.y = 0.24;
    const hoopBot = new THREE.Mesh(THIN_RING_GEO, IRON_MAT);
    hoopBot.rotation.x = Math.PI / 2;
    hoopBot.scale.set(wCork * 0.86, 1.64, 1.35);
    hoopBot.position.y = -0.32;
    const crackMat = basic(0xff7224, 0.35);
    this.ownedMats.push(crackMat);
    const corkCrack = new THREE.Mesh(OCT_CYL_GEO, crackMat);
    corkCrack.scale.set(wCork * 0.92, 0.28, 1.88);
    corkCrack.position.y = -0.1;

    const { mat: jetMat } = makeFeatheredPlumeMat();
    this.ownedMats.push(jetMat);
    const jetL = new THREE.Mesh(CONE_GEO, jetMat);
    jetL.scale.set(0.72, 2.1, 0.72);
    jetL.position.set(-wCork * 0.46, 0.62, 0);
    jetL.rotation.z = 0.44;
    const jetR = new THREE.Mesh(CONE_GEO, jetMat);
    jetR.scale.set(0.72, 2.1, 0.72);
    jetR.position.set(wCork * 0.46, 0.62, 0);
    jetR.rotation.z = -0.44;
    corkGroup.add(corkPlug, corkCrown, corkDeck, hoopTop, hoopBot, corkCrack, jetL, jetR);
    this.corkGroup = corkGroup;
    this.corkCrackMat = crackMat;
    this.corkJetL = jetL;
    this.corkJetR = jetR;
    this.root.add(corkGroup);

    // Roaring feathered turquoise-gold Crater Eruption Column bursting from the throat on cork pop!
    const { mat: corkPlumeMat, uniforms: corkPlumeUniforms } = makeFeatheredPlumeMat();
    this.ownedMats.push(corkPlumeMat);
    const corkPlumeMesh = new THREE.Mesh(OPEN_CYL_GEO, corkPlumeMat);
    corkPlumeMesh.position.set(toX(sizzle.craterCork.x), toY(sizzle.craterCork.y) + 4.5, -0.1);
    corkPlumeMesh.scale.set(wCork * 0.48, 12.5, wCork * 0.32);
    corkPlumeMesh.visible = false;
    this.corkPlumeMesh = corkPlumeMesh;
    this.corkPlumeUniforms = corkPlumeUniforms;
    this.root.add(corkPlumeMesh);

    // 9) Pooled Debris Meshes
    for (let i = 0; i < POOL; i++) {
      const m = new THREE.Mesh(DODEC_GEO, BAMBOO_LIGHT);
      m.visible = false;
      this.root.add(m);
      this.debrisPool.push(m);
    }
  }

  update(sim: Sim, title: boolean, alpha = 1, animate = true) {
    const run = sim.sizzle;
    if (!run || title) {
      this.root.visible = false;
      return;
    }
    if (this.builtFor !== run) {
      this.build(sim, run);
    }
    this.root.visible = true;
    const now = sim.now;
    const t = now * 0.001;
    if (this.lastGen !== run.generation) {
      this.lastGen = run.generation;
    }

    this.springs?.update(t, animate, toX(sim.gary.x));

    // Spin overhead Brass Tether Rings gently
    for (let i = 0; i < this.tetherRings.length; i++) {
      this.tetherRings[i].rotation.y = t * 1.4 + i * 0.9;
    }
    // Flicker Welcome Gate tiki torches
    for (let i = 0; i < this.gateFlames.length; i++) {
      const f = this.gateFlames[i];
      const pulse = 0.88 + 0.18 * Math.sin(t * 14 + i * 2.1);
      f.scale.set(0.38 * pulse, 0.68 * (0.9 + 0.22 * Math.sin(t * 19 + i)), 0.38 * pulse);
    }

    // Zone 1: Canopy Drops
    for (let i = 0; i < run.drops.length; i++) {
      const d = run.drops[i];
      const v = this.dropViews[i];
      if (!v) continue;
      if (d.state === 'smashed') {
        v.group.visible = false;
        continue;
      }
      v.group.visible = true;
      const sx = d.previousX + (d.x - d.previousX) * alpha;
      const sy = d.previousY + (d.y - d.previousY) * alpha;
      v.group.position.set(toX(sx), toY(sy), 0);
      if (d.state === 'hanging') {
        const ropeLen = Math.max(0.3, toLen(d.y - d.def.deckY));
        v.rope.visible = true;
        v.rope.scale.set(0.09, ropeLen, 0.09);
        v.rope.position.set(0, ropeLen * 0.5, 0);
        v.body.rotation.z = d.sway;
      } else {
        v.rope.visible = false;
        v.body.rotation.z = d.angle;
      }
    }

    // Zone 1: Bamboo Spring-Bough recoil & Welcome Gate bunting
    if (this.springBoard) {
      const w = run.springRecoil;
      this.springBoard.rotation.z = Math.sin(w * Math.PI * 3.0) * w * 0.42;
    }
    if (this.gatePennants) {
      this.gatePennants.visible = run.welcomeGateCrossedAt < 0;
    }

    // Zone 2A/C: Sinking Pumice Rafts
    for (let i = 0; i < run.rafts.length; i++) {
      const r = run.rafts[i];
      const v = this.raftViews[i];
      if (!v) continue;
      const sy = r.previousY + (r.y - r.previousY) * alpha;
      v.group.position.set(toX(r.x), toY(sy) - 0.32, 0);
      v.group.rotation.z = -r.tilt;
      v.glowMat.opacity = 0.06 + r.sinkFrac * 0.86;
      v.glowStrip.scale.y = 0.14 + r.sinkFrac * 0.2;
      v.freezeWrap.visible = r.frozen;
    }

    // Zone 2B: Tiki Counterweight Causeway
    const cw = run.counterweight;
    const cwDef = sizzle.counterweight;
    if (this.cwRock) {
      const rx = cw.previousRockX + (cw.rockX - cw.previousRockX) * alpha;
      const ry = cw.previousRockY + (cw.rockY - cw.previousRockY) * alpha;
      this.cwRock.position.set(toX(rx), toY(ry), 0);
      this.cwRock.visible = cw.rockState !== 'inLadle';
    }
    const ladleYSim = cwDef.ladleY + cw.ladleDrop * 64;
    if (this.cwLadle) {
      this.cwLadle.position.set(toX(cwDef.ladleX), toY(ladleYSim), 0);
    }
    if (this.cwCable && this.cwPulley) {
      const topY = this.cwPulley.position.y;
      const botY = toY(ladleYSim) + 0.34;
      const len = Math.max(0.2, topY - botY);
      this.cwCable.scale.set(0.09, len, 0.09);
      this.cwCable.position.set(toX(cwDef.ladleX), botY + len * 0.5, -0.4);
      const raise = cw.previousBridgeRaise + (cw.bridgeRaise - cw.previousBridgeRaise) * alpha;
      this.cwPulley.rotation.z = -raise * Math.PI * 2.5;
    }
    if (this.cwBridge) {
      const by = cw.previousBridgeY + (cw.bridgeY - cw.previousBridgeY) * alpha;
      const bcx = (cwDef.bridgeX1 + cwDef.bridgeX2) * 0.5;
      const bridgeTopY = toY(by) - 0.32;
      this.cwBridge.position.set(toX(bcx), bridgeTopY, 0);
      if (this.cwBridgeFreeze) this.cwBridgeFreeze.visible = cw.frozen;
      if (this.cwBridgeChainL && this.cwBridgeChainR && this.cwPulley) {
        const topY = this.cwPulley.position.y;
        const len = Math.max(0.4, topY - bridgeTopY);
        this.cwBridgeChainL.scale.set(0.09, len, 0.09);
        this.cwBridgeChainL.position.set(toX(cwDef.bridgeX1 + 65), bridgeTopY + len * 0.5, -0.82);
        this.cwBridgeChainR.scale.set(0.09, len, 0.09);
        this.cwBridgeChainR.position.set(toX(cwDef.bridgeX2 - 55), bridgeTopY + len * 0.5, -0.82);
      }
    }

    // Zone 3: Linked Pressure Plumbing & Feathered Super-Vents
    for (let i = 0; i < run.pressureLinks.length; i++) {
      const link = run.pressureLinks[i];
      const v = this.linkViews[i];
      if (!v) continue;

      const ang = link.previousTotemAngle + (link.totemAngle - link.previousTotemAngle) * alpha;
      v.totemPivot.rotation.z = -ang;
      v.boulderCork.visible = now < link.boulderCorkUntil;

      // Continuous volcanic fissure conduit pulses traveling from Source Blowhole -> Super-Vent B
      const p = link.pressure;
      for (let k = 0; k < v.veinSegs.length; k++) {
        const seg = v.veinSegs[k];
        const wave = Math.sin(t * (p > 0.25 ? 11 : 4) - k * 0.72) * 0.5 + 0.5;
        if (p > 0.25) {
          seg.mat.color.setHex(wave > 0.55 ? 0x62f4e2 : 0xffe07a);
          seg.mesh.scale.y = 0.16 + wave * 0.12 * p;
        } else {
          seg.mat.color.setHex(wave > 0.5 ? 0xff7b28 : 0xc43c14);
          seg.mesh.scale.y = 0.13 + wave * 0.06;
        }
      }

      // Feathered Super-Vent B plume height, uniforms & rising turquoise rings
      const curH = S.baseVentHeight + (S.superPlumeHeight - S.baseVentHeight) * p;
      const hU = toLen(curH);
      const rU = toLen(58 + 24 * p);
      v.superPlumeMesh.scale.set(rU, hU, rU * 0.58);
      v.superPlumeMesh.position.y = hU * 0.5 + 0.42;
      v.plumeUniforms.uTime.value = t;
      v.plumeUniforms.uIntensity.value = p;
      v.plumeUniforms.uOpacity.value = 0.34 + 0.44 * p;
      for (let r = 0; r < v.superRings.length; r++) {
        const ring = v.superRings[r];
        const frac = (t * (0.9 + p * 1.1) + r / v.superRings.length) % 1;
        ring.position.y = 0.5 + frac * hU * 0.9;
        const sc = rU * (0.76 + Math.sin(frac * Math.PI) * 0.32);
        ring.scale.set(sc, sc, 1);
      }
      v.gaugePivot.rotation.z = 1.05 - p * 2.1;
      v.gaugeLedMat.color.setHex(p > 0.35 ? 0x62f4e2 : 0xff5a22);
    }

    // Zone 3 Finale: Grand Crater Cork & Roaring Eruption Column
    const cork = run.craterCork;
    if (this.corkGroup) {
      const cx = cork.previousX + (cork.x - cork.previousX) * alpha;
      const cy = cork.previousY + (cork.y - cork.previousY) * alpha;
      const cAng = cork.previousAngle + (cork.angle - cork.previousAngle) * alpha;
      const vib = cork.state === 'trembling' ? Math.sin(t * 48) * (0.04 + cork.pressure * 0.16) : 0;
      this.corkGroup.position.set(toX(cx) + vib, toY(cy) - 0.62, 0);
      this.corkGroup.rotation.z = -cAng;
      if (this.corkCrackMat) {
        this.corkCrackMat.opacity = 0.25 + cork.pressure * 0.75;
      }
      const showJets = cork.state === 'trembling' && cork.pressure > 0.1;
      if (this.corkJetL && this.corkJetR) {
        this.corkJetL.visible = showJets;
        this.corkJetR.visible = showJets;
        const jScale = 0.65 + cork.pressure * 1.5;
        this.corkJetL.scale.set(0.68, 1.6 * jScale, 0.68);
        this.corkJetR.scale.set(0.68, 1.6 * jScale, 0.68);
      }
    }
    if (this.corkPlumeMesh && this.corkPlumeUniforms) {
      const remain = cork.plumeUntil - now;
      if (remain > 0) {
        const fade = Math.min(1, remain / 650);
        const rise = Math.min(1, (1850 - remain) / 260);
        this.corkPlumeMesh.visible = true;
        const hU = 13.5 * rise;
        this.corkPlumeMesh.scale.set(toLen(sizzle.craterCork.width) * 0.56, Math.max(0.5, hU), toLen(sizzle.craterCork.width) * 0.36);
        this.corkPlumeMesh.position.y = toY(sizzle.craterCork.y) - 0.6 + hU * 0.5;
        this.corkPlumeUniforms.uTime.value = t * 1.6;
        this.corkPlumeUniforms.uIntensity.value = 1;
        this.corkPlumeUniforms.uOpacity.value = 0.85 * fade;
      } else {
        this.corkPlumeMesh.visible = false;
      }
    }

    // Debris Pool
    for (let i = 0; i < POOL; i++) {
      const mesh = this.debrisPool[i];
      const d = run.debris[i];
      if (!d) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.material = DEBRIS_MATS[d.kind];
      const age = Math.min(1, Math.max(0, (now - d.born) / Math.max(1, d.life)));
      const sc = toLen(d.size) * (1 - age * 0.45);
      mesh.position.set(toX(d.x), toY(d.y), 0.35 + (d.seed - 0.5) * 0.4);
      mesh.scale.set(sc, sc * (d.kind === 'bamboo' ? 0.38 : 1), sc);
      mesh.rotation.set(d.angle * 0.5, d.angle * 0.7, d.angle);
    }
  }

  dispose() {
    this.clearBuilt();
    this.scene.remove(this.root);
  }
}

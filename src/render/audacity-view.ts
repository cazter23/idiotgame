import { campusTraffic } from './audacity/campus';
import { auditor, buildFinaleMoonHero, buildNervousSunHero, type FinaleMoonRig, type NervousSunRig } from './audacity/cast';
import { admissions, lattice } from './audacity/admissions';
import { archive } from './audacity/archive';
import { Studio } from './audacity/studio';
import { buildOffice, furnish, officeMotion } from './audacity/office';
import * as THREE from 'three';
import { AUDACITY } from '../sim/config';
import { audacity } from '../sim/levels/mt-audacity';
import type { AudacityDebrisKind, AudacityRun } from '../sim/audacity';
import type { Sim } from '../sim/sim';
import { toLen, toX, toY } from './coords';
import { toonRamp } from './materials';

const POOL = 72;

// Shared module-level geometries (allocated once, zero GPU leaks across restarts or level swaps).
const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE_GEO = new THREE.SphereGeometry(0.5, 12, 10);
const RING_GEO = new THREE.TorusGeometry(0.5, 0.09, 8, 24);
const THIN_RING_GEO = new THREE.TorusGeometry(0.5, 0.045, 6, 20);
const ARC_GEO = new THREE.TorusGeometry(0.5, 0.055, 6, 16, Math.PI * 0.72);
const DISC_GEO = new THREE.CylinderGeometry(0.5, 0.5, 0.16, 18);
const PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const PYRAMID_GEO = new THREE.ConeGeometry(0.56, 1, 4);
const GATE_ARCH_MOLD_GEO = new THREE.TorusGeometry(1.34, 0.095, 8, 18, Math.PI * 0.5);

function makeGateLeafGeo(dir: -1 | 1, pad: number, depth: number): THREE.ExtrudeGeometry {
  const w = 1.34;
  const straightH = 4.28;
  const r = 1.34 + pad;
  const shape = new THREE.Shape();
  if (dir === 1) {
    shape.moveTo(-pad, -pad);
    shape.lineTo(w + pad, -pad);
    shape.lineTo(w + pad, straightH + r);
    shape.absarc(w, straightH, r, Math.PI * 0.5, Math.PI, false);
    shape.lineTo(-pad, -pad);
  } else {
    shape.moveTo(-w - pad, -pad);
    shape.lineTo(pad, -pad);
    shape.lineTo(pad, straightH);
    shape.absarc(-w, straightH, r, 0, Math.PI * 0.5, false);
    shape.lineTo(-w - pad, straightH + r);
    shape.lineTo(-w - pad, -pad);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

const GATE_LEAF_LEFT_GEO = makeGateLeafGeo(1, 0, 0.36);
const GATE_LEAF_LEFT_INK_GEO = makeGateLeafGeo(1, 0.075, 0.42);
const GATE_LEAF_RIGHT_GEO = makeGateLeafGeo(-1, 0, 0.36);
const GATE_LEAF_RIGHT_INK_GEO = makeGateLeafGeo(-1, 0.075, 0.42);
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

// Mt. Audacity Signal Palette:
// - Burnished Brass + Glowing Teal = interactive poke-able mechanisms (hinges, pedals, bumpers, breaker, desks)
// - Crimson Ink + Amber Klaxon = danger zones (VOID target, void rims, gate warning, gravity alarm)
// - Open-Air Marble & Translucent Skylight = architectural framing that lets the real sky & clouds breathe behind!
const BRASS_MAT = toon(0xd9a438, { emissive: 0x4f3204, emissiveIntensity: 0.28 });
const BRASS_DARK = toon(0x7c551a);
const TEAL_GLOW = toon(0x2cdbc8, { emissive: 0x0e7368, emissiveIntensity: 0.5 });
const TEAL_RING = basic(0x52fff0, 0.88);
const PEARL_MAT = toon(0xfff9ee, { emissive: 0x524b3a, emissiveIntensity: 0.15 });
const GOLD_MAT = toon(0xffcf48, { emissive: 0x6e4a05, emissiveIntensity: 0.25 });
const MARBLE_LIGHT = toon(0xf1eadb);
const OFFICE_MULLION = toon(0x7b92ab);

const DESK_WOOD = toon(0xc28a52);
const COOLER_WATER = basic(0x5ed2ff, 0.88);
const CABINET_MAT = toon(0x6d8094);
const CABINET_HOUSING = toon(0x4a5969);
const COPIER_MAT = toon(0xeef2f6);
const INK_MAT = basic(0x1a1c28);
const CRIMSON_MAT = toon(0xd92e2e, { emissive: 0x6b0b0b, emissiveIntensity: 0.35 });
const AMBER_MAT = toon(0xffa424, { emissive: 0x7c3e00, emissiveIntensity: 0.4 });
const CLOUD_MAT = toon(0xffffff, { emissive: 0x7c9ec2, emissiveIntensity: 0.14 });
const PAPER_MAT = basic(0xfffaf0);
const FROST_MAT = basic(0x7af2ff, 0.52);
const VELVET_RED = toon(0xb82238);
const NAVY_TRIM = toon(0x263454);
const BELT_SLATE = toon(0x2f3b54);
const BELT_GLASS = basic(0xb8e6ff, 0.28);
const INK_BACK_MAT = new THREE.MeshBasicMaterial({ color: 0x1a1c28, side: THREE.BackSide });

function boxed(w: number, h: number, d: number, mat: THREE.Material, outline = 0.08): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(BOX_GEO, mat);
  mesh.scale.set(w, h, d);
  const ink = new THREE.Mesh(BOX_GEO, INK_BACK_MAT);
  ink.scale.set(w + outline, h + outline, d + outline);
  g.add(mesh, ink);
  return g;
}

/** Positive-scale BackSide ink-outlined mesh helper (preserves winding order on every primitive). */
function outlined(
  geo: THREE.BufferGeometry,
  sx: number,
  sy: number,
  sz: number,
  mat: THREE.Material,
  pad = 0.08,
): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(sx, sy, sz);
  const ink = new THREE.Mesh(geo, INK_BACK_MAT);
  ink.scale.set(sx + pad, sy + pad, sz + pad);
  g.add(mesh, ink);
  return g;
}

const DEBRIS_MATS: Record<AudacityDebrisKind, THREE.Material> = {
  paper: PAPER_MAT,
  pearl: PEARL_MAT,
  brass: GOLD_MAT,
  ink: CRIMSON_MAT,
  sunspark: basic(0xffe46b, 0.95),
  cloud: basic(0xffffff, 0.85),
  spark: TEAL_RING,
};

function makeOnBreakSign(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: new THREE.MeshBasicMaterial({ color: 0xffa424 }), tex: null };
  canvas.width = 256;
  canvas.height = 96;
  c2d.fillStyle = '#ffbe3d';
  c2d.fillRect(0, 0, 256, 96);
  c2d.strokeStyle = '#1a1c28';
  c2d.lineWidth = 10;
  c2d.strokeRect(5, 5, 246, 86);
  c2d.fillStyle = '#1a1c28';
  c2d.font = '900 38px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText('ON BREAK', 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex }), tex };
}

function makeCaseClosedSign(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: new THREE.MeshBasicMaterial({ color: 0xffd24a }), tex: null };
  canvas.width = 448;
  canvas.height = 128;
  const grad = c2d.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#fff4b8');
  grad.addColorStop(0.5, '#ffd24a');
  grad.addColorStop(1, '#e09a24');
  c2d.fillStyle = grad;
  c2d.fillRect(0, 0, 448, 128);
  c2d.strokeStyle = '#1a1c28';
  c2d.lineWidth = 10;
  c2d.strokeRect(5, 5, 438, 118);
  c2d.strokeStyle = '#a82236';
  c2d.lineWidth = 5;
  c2d.strokeRect(16, 16, 416, 96);
  c2d.fillStyle = '#a82236';
  c2d.font = '900 40px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  // Shift text right to give the sculpted 3D wax seal on the left generous clearance.
  c2d.fillText('CASE CLOSED', 262, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex }), tex };
}

function makeVoidPadSign(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: basic(0xe6293b, 0.72), tex: null };
  canvas.width = 256;
  canvas.height = 256;
  const rad = c2d.createRadialGradient(128, 128, 12, 128, 128, 118);
  rad.addColorStop(0, 'rgba(235, 36, 56, 0.56)');
  rad.addColorStop(0.72, 'rgba(215, 24, 48, 0.28)');
  rad.addColorStop(1, 'rgba(215, 24, 48, 0)');
  c2d.fillStyle = rad;
  c2d.beginPath();
  c2d.arc(128, 128, 118, 0, Math.PI * 2);
  c2d.fill();
  c2d.strokeStyle = '#ff384b';
  c2d.lineWidth = 10;
  c2d.setLineDash([22, 14]);
  c2d.beginPath();
  c2d.arc(128, 128, 102, 0, Math.PI * 2);
  c2d.stroke();
  c2d.setLineDash([]);
  c2d.strokeStyle = '#fff0f2';
  c2d.lineWidth = 4;
  c2d.beginPath();
  c2d.arc(128, 128, 82, 0, Math.PI * 2);
  c2d.stroke();
  c2d.save();
  c2d.translate(128, 128);
  c2d.rotate(-0.14);
  c2d.fillStyle = '#fff5f5';
  c2d.strokeStyle = '#1a1c28';
  c2d.lineWidth = 8;
  c2d.font = '900 54px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.strokeText('VOID', 0, 2);
  c2d.fillText('VOID', 0, 2);
  c2d.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return {
    mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    tex,
  };
}

function makeVoidFloatingBadge(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: basic(0xd92e2e, 0.9), tex: null };
  canvas.width = 256;
  canvas.height = 96;
  c2d.fillStyle = 'rgba(28, 14, 24, 0.84)';
  c2d.beginPath();
  c2d.roundRect(10, 10, 236, 76, 14);
  c2d.fill();
  c2d.strokeStyle = '#ff384b';
  c2d.lineWidth = 8;
  c2d.beginPath();
  c2d.roundRect(10, 10, 236, 76, 14);
  c2d.stroke();
  c2d.fillStyle = '#ff4b5c';
  c2d.font = '900 48px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText('VOID', 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), tex };
}

function makeReqDeskFascia(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: new THREE.MeshBasicMaterial({ color: 0x263454 }), tex: null };
  canvas.width = 256;
  canvas.height = 128;
  c2d.fillStyle = '#263454';
  c2d.fillRect(0, 0, 256, 128);
  c2d.strokeStyle = '#ce9048';
  c2d.lineWidth = 8;
  c2d.strokeRect(8, 8, 240, 112);
  c2d.fillStyle = '#ffe69e';
  c2d.font = '900 30px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText('REQUISITION', 128, 46);
  c2d.fillStyle = '#52fff0';
  c2d.font = '800 24px system-ui, sans-serif';
  c2d.fillText('LOADOUT [E]', 128, 86);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex }), tex };
}

function makeLightBridgeMat(): {
  mat: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uAlpha: { value: number };
    uFlicker: { value: number };
    uSweep: { value: number };
  };
} {
  const uniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 1 },
    uFlicker: { value: 0 },
    uSweep: { value: 2 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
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
      uniform float uTime;
      uniform float uAlpha;
      uniform float uFlicker, uSweep;
      varying vec2 vUv;
      void main() {
        float wave = fract(vUv.x*12. - uTime*.6);
        float filigree = abs(abs(wave-.5)*2. - abs(vUv.y-.5)*2.);
        float stripe = 1.0-smoothstep(.04,.12,filigree);
        float edge = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
        float blink = uFlicker > 0.5 && uTime > 0. ? (0.35 + 0.65 * step(0.0, sin(uTime * 28.0))) : 1.0;
        vec3 col = mix(vec3(.22,.85,1.),vec3(1.,1.,.76),stripe);
        col = mix(vec3(1.,.61,.12),col,edge);
        col += vec3(.6,.5,.3)*pow(wave,8.);
        // The whole span is walkable immediately. Sweep a highlight over the inlay on activation.
        float segment = floor(vUv.x * 14.) / 14.;
        col += vec3(1.,.86,.47) * (1.-smoothstep(.0,.19,abs(segment-uSweep)));
        if (uFlicker > 0.5) col = mix(col, vec3(1.0, 0.35, 0.22), 0.5);
        gl_FragColor = vec4(col, uAlpha * blink * (1.0 - 0.22 * edge));
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/** Faint pulsing dotted golden outline showing where a retracted Light-Bridge will materialize. */
function makeBridgeGhostMat(): { mat: THREE.ShaderMaterial; uniforms: { uTime: { value: number } } } {
  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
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
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float dash = step(0.45, fract(vUv.x * 11.0 - uTime * 1.4));
        float pulse = 0.26 + 0.16 * sin(uTime * 4.2);
        gl_FragColor = vec4(1.0, 0.86, 0.42, dash * pulse);
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/**
 * Dedicated 3D toon view for Mt. Audacity (CASE #006, Finale):
 * - Act 1: Moving queue walkway + VIP velvet runner, outlined cardboard cutouts, Pearly Gates crusher jaws
 * - Rival: Sculpted ink-outlined Heaven HR Auditor with feathered wings, VOID stamp hand, ground reticle & ON BREAK sign
 * - Act 2: Archive Spire stacks, pneumatic tubes, drawers and pinball hardware
 * - Act 3: Panoramic celestial curtain-wall Gravity Office, caged Klaxon strobes, mounted sprinkler pipes, outlined furniture
 * - Act 4: Ink-outlined Nervous Sun boss with swirling wind cues, peeking Shyness Cloud, and dotted bridge anchors
 * - Open Return-to-Sender voids above the cloud city
 */
export class AudacityView {
  private readonly root = new THREE.Group();
  private built = false;
  private releases: (() => void)[] = [];
  private traffic?: ReturnType<typeof campusTraffic>;
  private animateOffice?: ReturnType<typeof officeMotion>;
  private studio(root = this.root) {
    return new Studio(root, (...fns) => this.releases.push(...fns));
  }

  // Act 1
  private treadChevrons: THREE.Group[] = [];
  private cutoutGroups: THREE.Group[] = [];
  private voidCoin?: THREE.Group;
  private denial?: THREE.Mesh;
  private gateLeftDoor?: THREE.Group;
  private gateRightDoor?: THREE.Group;
  private gateKnockers: THREE.Group[] = [];
  private gateWarnGlow?: THREE.Mesh;
  private gateJamProp?: THREE.Mesh;

  // Auditor
  private animateAuditor?: ReturnType<typeof auditor>;
  private sunHero?: NervousSunRig;
  private moonHero?: FinaleMoonRig;
  private auditorGroup?: THREE.Group;
  private auditorStampHand?: THREE.Group;
  private auditorSightGroup?: THREE.Group;
  private auditorSightBeam?: THREE.Mesh;
  private auditorSightGlow?: THREE.Mesh;
  private auditorSightTicks: THREE.Mesh[] = [];
  private auditorVoidPad?: THREE.Group;
  private auditorLockRing?: THREE.Mesh;
  private auditorVoidBadge?: THREE.Mesh;
  private auditorGroundShadow?: THREE.Mesh;
  private auditorDazeStars?: THREE.Group;
  private auditorBreakSign?: THREE.Group;
  private auditorCaseClosedBadge?: THREE.Group;
  private auditorFrost?: THREE.Mesh;

  // Act 2 Spire
  private pedalMeshes: THREE.Group[] = [];
  private bumperGroups: THREE.Group[] = [];
  private drawerGroups: THREE.Group[] = [];

  // Act 3 Office
  private klaxonLights: THREE.Mesh[] = [];
  private klaxonRings: THREE.Mesh[] = [];
  private furnitureGroups: { group: THREE.Group; frost: THREE.Mesh; shadow: THREE.Mesh }[] = [];
  private breakerLever?: THREE.Group;
  private breakerGlow?: THREE.Mesh;

  // Act 4 Nervous Sun, Finale Moon & Light-Bridges
  private sunGroup?: THREE.Group;
  private sunFrost?: THREE.Mesh;
  private sunLasso?: THREE.Mesh;
  private sunCloud?: THREE.Group;
  private sunCloudSwirls?: THREE.Group;
  private finaleMoon?: THREE.Group;
  private voidStreaks: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
  private bridgeEntries: {
    group: THREE.Group;
    ghost: THREE.Mesh;
    uniforms: {
      uTime: { value: number };
      uAlpha: { value: number };
      uFlicker: { value: number };
      uSweep: { value: number };
    };
    ghostUniforms: { uTime: { value: number } };
    litAt: number;
  }[] = [];

  // Requisition Desks
  private deskRings: THREE.Mesh[] = [];

  // Void wisps
  private voidWisps: { mesh: THREE.Object3D; baseX: number; baseY: number; phase: number }[] = [];

  // Debris pool
  private debrisMeshes: THREE.Mesh[] = [];

  // Custom shader materials & textures to dispose cleanly on teardown
  private ownedMaterials: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.visible = false;
    this.scene.add(this.root);
  }

  private clear(): void {
    this.traffic = undefined;
    this.animateOffice = undefined;
    this.animateAuditor = undefined;
    this.sunHero = undefined;
    this.moonHero = undefined;
    this.finaleMoon = undefined;
    this.gateKnockers = [];
    this.auditorSightGroup = undefined;
    this.auditorSightBeam = undefined;
    this.auditorSightGlow = undefined;
    this.auditorSightTicks = [];
    this.auditorVoidPad = undefined;
    this.auditorLockRing = undefined;
    this.auditorVoidBadge = undefined;
    this.auditorCaseClosedBadge = undefined;
    for (const release of this.releases) release();
    this.releases = [];
    while (this.root.children.length > 0) this.root.remove(this.root.children[0]);
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials = [];
    for (const tx of this.ownedTextures) tx.dispose();
    this.ownedTextures = [];
    this.treadChevrons = [];
    this.cutoutGroups = [];
    this.pedalMeshes = [];
    this.bumperGroups = [];
    this.drawerGroups = [];
    this.klaxonLights = [];
    this.klaxonRings = [];
    this.furnitureGroups = [];
    this.bridgeEntries = [];
    this.deskRings = [];
    this.voidWisps = [];
    this.voidStreaks = [];
    this.denial = undefined;
    this.debrisMeshes = [];
    this.built = false;
  }

  private build(run: AudacityRun, sim: Sim): void {
    this.clear();
    this.built = true;

    this.traffic = campusTraffic(this.studio());
    this.buildWalkway();
    this.buildPearlyGates();
    this.buildAuditor();
    this.buildArchiveSpire();
    this.buildGravityOffice(run);
    this.buildNervousSun();
    this.buildReturnVoids(sim);
    this.buildRequisitionDesks();
    this.buildDebrisPool();
  }

  private buildWalkway(): void {
    const w = audacity.walkway;
    const len = toLen(w.x2 - w.x1);
    const cx = toX((w.x1 + w.x2) * 0.5);
    const y = toY(w.y);

    // 3D Art-Deco celestial airport moving walkway: recessed dark-slate belt, brushed brass skirts, end rollers & glass balustrade.
    const beltBed = boxed(len, 0.24, 1.32, BELT_SLATE, 0.05);
    beltBed.position.set(cx, y - 0.02, 0);
    this.root.add(beltBed);
    for (const sz of [-0.72, 0.72]) {
      const skirt = boxed(len + 0.36, 0.34, 0.16, BRASS_MAT, 0.04);
      skirt.position.set(cx, y + 0.03, sz);
      const navyTrim = boxed(len + 0.32, 0.12, 0.19, NAVY_TRIM, 0.02);
      navyTrim.position.set(cx, y - 0.05, sz);
      this.root.add(skirt, navyTrim);
    }
    // Rounded brass end-roller drums & yellow/navy safety comb-plates at both ends.
    for (const ex of [toX(w.x1), toX(w.x2)]) {
      const drum = outlined(CYL_GEO, 0.34, 1.48, 0.34, BRASS_DARK, 0.05);
      drum.rotation.x = Math.PI * 0.5;
      drum.position.set(ex, y - 0.02, 0);
      const comb = boxed(0.46, 0.1, 1.36, GOLD_MAT, 0.03);
      comb.position.set(ex, y + 0.11, 0);
      this.root.add(drum, comb);
    }
    // Rear frosted-glass & brass moving-walkway balustrade.
    const glassPanel = new THREE.Mesh(BOX_GEO, BELT_GLASS);
    glassPanel.scale.set(len, 0.78, 0.06);
    glassPanel.position.set(cx, y + 0.58, -0.78);
    const topRail = boxed(len + 0.2, 0.11, 0.16, BRASS_MAT, 0.03);
    topRail.position.set(cx, y + 1.0, -0.78);
    const cord = boxed(len, 0.06, 0.1, VELVET_RED, 0.02);
    cord.position.set(cx, y + 0.94, -0.72);
    this.root.add(glassPanel, topRail, cord);
    const postCount = 7;
    for (let i = 0; i <= postCount; i++) {
      const px = toX(w.x1) + (i / postCount) * len;
      const post = boxed(0.12, 0.96, 0.12, NAVY_TRIM, 0.03);
      post.position.set(px, y + 0.52, -0.78);
      const knob = outlined(SPHERE_GEO, 0.2, 0.2, 0.2, GOLD_MAT, 0.03);
      knob.position.set(px, y + 1.08, -0.78);
      this.root.add(post, knob);
    }

    // Visible crimson-and-gold VIP velvet runner along the front edge of the Act 1 overhead catwalk (1040..1760, y=5195)
    const vipLen = toLen(1760 - 1040);
    const vipCx = toX((1040 + 1760) * 0.5);
    const vipY = toY(5195);
    const vipRunner = boxed(vipLen, 0.18, 0.18, VELVET_RED, 0.04);
    vipRunner.position.set(vipCx, vipY + 0.05, 0.68);
    this.root.add(vipRunner);

    // 18 inlaid 3D golden directional V-chevron treads (`◄`) gliding leftward along the belt surface.
    const count = 18;
    for (let i = 0; i < count; i++) {
      const cg = new THREE.Group();
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(BOX_GEO, GOLD_MAT);
        arm.scale.set(0.46, 0.045, 0.13);
        arm.position.set(0.12, 0, side * 0.18);
        arm.rotation.y = side * 0.62;
        cg.add(arm);
      }
      const slat = new THREE.Mesh(BOX_GEO, NAVY_TRIM);
      slat.scale.set(0.06, 0.035, 1.24);
      slat.position.set(-0.34, -0.01, 0);
      cg.add(slat);
      cg.position.set(toX(w.x1) + (i / count) * len, y + 0.12, 0);
      this.treadChevrons.push(cg);
      this.root.add(cg);
    }

    // 4 sculpted 3D easel-mounted queue standees holding crimson waiting tickets.
    for (const cxPx of w.cutoutXs) {
      const g = new THREE.Group();
      g.position.set(toX(cxPx), y + 0.12, -0.45);
      // Wooden A-frame easel backing leg so it unmistakably reads as a comical cardboard standee.
      const easelLeg = boxed(0.14, 1.28, 0.1, DESK_WOOD, 0.03);
      easelLeg.position.set(0, 0.62, -0.34);
      easelLeg.rotation.x = 0.42;
      const baseFoot = boxed(0.76, 0.1, 0.44, DESK_WOOD, 0.03);
      baseFoot.position.set(0, 0.05, -0.06);
      const torso = boxed(0.74, 1.24, 0.14, PAPER_MAT, 0.06);
      torso.position.y = 0.72;
      const tie = boxed(0.14, 0.52, 0.06, NAVY_TRIM, 0.02);
      tie.position.set(0, 0.88, 0.09);
      const head = outlined(SPHERE_GEO, 0.56, 0.56, 0.18, PAPER_MAT, 0.06);
      head.position.y = 1.62;
      const halo = outlined(THIN_RING_GEO, 0.52, 0.52, 0.52, GOLD_MAT, 0.05);
      halo.rotation.x = Math.PI * 0.5;
      halo.position.y = 2.04;
      const ticket = boxed(0.32, 0.22, 0.06, CRIMSON_MAT, 0.03);
      ticket.position.set(0.42, 1.02, 0.09);
      ticket.rotation.z = -0.14;
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(SPHERE_GEO, INK_MAT);
        eye.scale.set(0.075, 0.11, 0.05);
        eye.position.set(side * 0.11, 1.63, 0.11);
        const brow = new THREE.Mesh(BOX_GEO, INK_MAT);
        brow.scale.set(0.13, 0.03, 0.04);
        brow.position.set(side * 0.11, 1.72, 0.11);
        g.add(eye, brow);
      }
      g.add(easelLeg, baseFoot, torso, tie, head, halo, ticket);
      this.cutoutGroups.push(g);
      this.root.add(g);
    }
  }

  private buildPearlyGates(): void {
    const studio = this.studio();
    this.denial = admissions(studio);
    const gd = audacity.pearlyGates;
    const gx = toX(gd.x);
    const gy = toY(gd.groundY);
    const h = toLen(gd.height);
    const archGroup = new THREE.Group();
    archGroup.position.set(gx, gy, 0);

    // Twin golden columns + recessed lintel framing a wider, less obstructive doorway
    for (const side of [-1, 1]) {
      const col = boxed(0.48, h + 0.6, 0.78, GOLD_MAT, 0.08);
      col.position.set(side * 1.84, (h + 0.6) * 0.5, -0.78);
      archGroup.add(col);
      // Glowing brass/teal interactive hinge knob
      const hinge = outlined(SPHERE_GEO, 0.44, 0.44, 0.44, TEAL_GLOW, 0.06);
      hinge.position.set(side * 1.68, h * 0.72, -0.18);
      archGroup.add(hinge);
    }
    const lintel = boxed(4.5, 0.58, 0.84, PEARL_MAT, 0.08);
    lintel.position.set(0, h + 0.42, -0.68);
    archGroup.add(lintel);

    // Left & right arched pearl-and-gold double crusher doors with gilded arch moldings, finials, brass knockers,
    // ornamental vertical bars, and interlocking crimson-and-gold crusher teeth along the center seam!
    const makeDoor = (dir: -1 | 1) => {
      const dg = new THREE.Group();
      const leafGeo = dir === 1 ? GATE_LEAF_LEFT_GEO : GATE_LEAF_RIGHT_GEO;
      const inkGeo = dir === 1 ? GATE_LEAF_LEFT_INK_GEO : GATE_LEAF_RIGHT_INK_GEO;
      const leafInk = new THREE.Mesh(inkGeo, INK_MAT);
      leafInk.position.z = -0.05;
      const leafSlab = new THREE.Mesh(leafGeo, PEARL_MAT);
      dg.add(leafInk, leafSlab);

      // Recessed navy-and-gold filigree lattice panel inset cleanly in the lower door bay.
      new Studio(dg, studio.cleanup).panel('lattice', dir * 26, -92, 0.23, 40, 168, lattice, 2);

      // Gilded top quarter-arch molding curve + golden crest finial & springline rosette!
      const archMold = new THREE.Mesh(GATE_ARCH_MOLD_GEO, GOLD_MAT);
      archMold.position.set(dir * 1.34, 4.28, 0.22);
      archMold.rotation.z = dir === 1 ? Math.PI * 0.5 : 0;
      const archMoldInk = new THREE.Mesh(GATE_ARCH_MOLD_GEO, INK_BACK_MAT);
      archMoldInk.position.copy(archMold.position);
      archMoldInk.rotation.z = archMold.rotation.z;
      archMoldInk.scale.setScalar(1.045);
      dg.add(archMold, archMoldInk);

      // Crown crest jewel finial along the arch shoulder & apex (sits cleanly beneath the marble lintel!) + outer rosette.
      const finialStem = outlined(CYL_GEO, 0.13, 0.28, 0.13, GOLD_MAT, 0.035);
      finialStem.position.set(dir * 1.18, 5.44, 0.26);
      const finialOrb = outlined(SPHERE_GEO, 0.28, 0.28, 0.24, GOLD_MAT, 0.04);
      finialOrb.position.set(dir * 1.18, 5.58, 0.28);
      const shoulderFinial = outlined(SPHERE_GEO, 0.22, 0.22, 0.2, GOLD_MAT, 0.035);
      shoulderFinial.position.set(dir * 0.54, 5.18, 0.27);
      const hingeRosette = outlined(SPHERE_GEO, 0.26, 0.26, 0.22, GOLD_MAT, 0.04);
      hingeRosette.position.set(dir * 0.12, 4.3, 0.26);
      dg.add(finialStem, finialOrb, shoulderFinial, hingeRosette);

      // 3 ornamental 3D gilded vertical bars + 2 horizontal brass cross-rails.
      for (const bx of [0.34, 0.68, 1.02]) {
        const barH = 3.88 + bx * 0.68;
        const bar = outlined(CYL_GEO, 0.095, barH, 0.095, GOLD_MAT, 0.03);
        bar.position.set(dir * bx, 0.24 + barH * 0.5, 0.25);
        dg.add(bar);
      }
      for (const ry of [0.32, 2.0, 4.22]) {
        const rail = boxed(1.18, 0.14, 0.12, BRASS_MAT, 0.03);
        rail.position.set(dir * 0.64, ry, 0.25);
        dg.add(rail);
      }

      // Gleaming 3D brass ring knocker + lion-rosette backplate (rattles during telegraph!).
      const knockerPlate = outlined(DISC_GEO, 0.44, 0.34, 0.44, GOLD_MAT, 0.05);
      knockerPlate.rotation.x = Math.PI * 0.5;
      knockerPlate.position.set(dir * 0.72, 2.75, 0.27);
      const knockerPivot = new THREE.Group();
      knockerPivot.position.set(dir * 0.72, 2.66, 0.34);
      const knockerRing = outlined(RING_GEO, 0.46, 0.46, 0.46, GOLD_MAT, 0.05);
      knockerRing.position.y = -0.2;
      knockerPivot.add(knockerRing);
      this.gateKnockers.push(knockerPivot);
      dg.add(knockerPlate, knockerPivot);

      // Crimson-and-gold jaw bar + 6 sharp interlocking 3D warning crusher teeth along the center seam!
      const jaw = boxed(0.18, 5.42, 0.48, CRIMSON_MAT, 0.04);
      jaw.position.set(dir * 1.3, 2.76, 0.03);
      dg.add(jaw);
      const toothOffset = dir === 1 ? 0.52 : 0.92;
      for (let i = 0; i < 6; i++) {
        const ty = toothOffset + i * 0.82;
        if (ty > 5.38) continue;
        const collar = boxed(0.12, 0.26, 0.32, GOLD_MAT, 0.03);
        collar.position.set(dir * 1.36, ty, 0.06);
        const tooth = outlined(PYRAMID_GEO, 0.32, 0.38, 0.26, i % 2 === 0 ? CRIMSON_MAT : GOLD_MAT, 0.04);
        tooth.position.set(dir * 1.54, ty, 0.06);
        tooth.rotation.z = dir === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
        dg.add(collar, tooth);
      }

      return dg;
    };
    this.gateLeftDoor = makeDoor(1);
    this.gateLeftDoor.position.set(-1.36, 0.05, 0);
    this.gateRightDoor = makeDoor(-1);
    this.gateRightDoor.position.set(1.36, 0.05, 0);
    archGroup.add(this.gateLeftDoor, this.gateRightDoor);

    // Permanent subtle floor caution strip + pulsing crimson telegraph glow
    const baseThreshold = new THREE.Mesh(BOX_GEO, AMBER_MAT);
    baseThreshold.scale.set(2.9, 0.06, 1.4);
    baseThreshold.position.set(0, 0.02, 0);
    archGroup.add(baseThreshold);

    this.gateWarnGlow = new THREE.Mesh(PLANE_GEO, basic(0xff3b30, 0.0));
    this.ownedMaterials.push(this.gateWarnGlow.material as THREE.Material);
    this.gateWarnGlow.rotation.x = -Math.PI * 0.5;
    this.gateWarnGlow.scale.set(2.9, 1.5, 1);
    this.gateWarnGlow.position.set(0, 0.07, 0);
    archGroup.add(this.gateWarnGlow);

    // Jammed visual wedge
    this.gateJamProp = new THREE.Mesh(BOX_GEO, TEAL_GLOW);
    this.gateJamProp.scale.set(0.68, 0.68, 0.68);
    this.gateJamProp.position.set(0, h * 0.68, 0.18);
    this.gateJamProp.visible = false;
    archGroup.add(this.gateJamProp);

    this.root.add(archGroup);
  }

  private buildAuditor(): void {
    const g = new THREE.Group();
    g.visible = false;

    // Giant VOID Rubber Stamp Hand (populated exclusively by cast.ts auditor())
    const stamp = new THREE.Group();
    stamp.position.set(0.98, -0.35, 0.35);
    this.auditorStampHand = stamp;
    g.add(stamp);
    this.animateAuditor = auditor(this.studio(g), stamp);

    // Dazed spinning stars
    const stars = new THREE.Group();
    stars.position.y = 2.08;
    for (let i = 0; i < 3; i++) {
      const s = outlined(PYRAMID_GEO, 0.3, 0.3, 0.3, GOLD_MAT, 0.04);
      const a = (i / 3) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78);
      stars.add(s);
    }
    stars.visible = false;
    this.auditorDazeStars = stars;
    g.add(stars);

    // ON BREAK coffee cup + painted readable sign
    const brk = new THREE.Group();
    const cup = outlined(CYL_GEO, 0.42, 0.52, 0.42, PAPER_MAT, 0.05);
    cup.position.set(0.92, 0.1, 0.46);
    const { mat: signMat, tex: signTex } = makeOnBreakSign();
    this.ownedMaterials.push(signMat);
    if (signTex) this.ownedTextures.push(signTex);
    const signBack = boxed(1.85, 0.66, 0.12, AMBER_MAT, 0.06);
    signBack.position.set(0, 2.38, 0.14);
    const signFace = new THREE.Mesh(PLANE_GEO, signMat);
    signFace.scale.set(1.78, 0.62, 1);
    signFace.position.set(0, 2.38, 0.22);
    brk.add(cup, signBack, signFace);
    brk.visible = false;
    this.auditorBreakSign = brk;
    g.add(brk);

    // Gleaming floating 3D golden CASE CLOSED ribbon/seal badge beside the off-duty Auditor on the porch!
    const closedBadge = new THREE.Group();
    closedBadge.position.set(0.28, 2.52, 0.52);
    closedBadge.rotation.z = -0.09;
    const { mat: ccMat, tex: ccTex } = makeCaseClosedSign();
    this.ownedMaterials.push(ccMat);
    if (ccTex) this.ownedTextures.push(ccTex);
    const ccGlowMat = basic(0xffe46b, 0.32);
    ccGlowMat.blending = THREE.AdditiveBlending;
    this.ownedMaterials.push(ccGlowMat);
    const ccGlow = new THREE.Mesh(SPHERE_GEO, ccGlowMat);
    ccGlow.scale.set(3.95, 1.65, 0.15);
    ccGlow.position.z = -0.14;
    const ccPlaque = boxed(3.04, 0.88, 0.14, GOLD_MAT, 0.07);
    const ccFace = new THREE.Mesh(PLANE_GEO, ccMat);
    ccFace.scale.set(2.92, 0.8, 1);
    ccFace.position.z = 0.09;
    // Crimson velvet ribbon tails + sculpted golden wax-seal medallion rosette parked cleanly left of the lettering.
    for (const [rx, rz] of [
      [-1.4, 0.22],
      [-1.1, -0.18],
    ] as const) {
      const tail = boxed(0.26, 0.72, 0.06, VELVET_RED, 0.03);
      tail.position.set(rx, -0.58, -0.04);
      tail.rotation.z = rz;
      closedBadge.add(tail);
    }
    const sealDisc = outlined(DISC_GEO, 0.68, 0.48, 0.68, GOLD_MAT, 0.06);
    sealDisc.rotation.x = Math.PI * 0.5;
    sealDisc.position.set(-1.3, -0.02, 0.12);
    const sealRing = outlined(RING_GEO, 0.58, 0.58, 0.38, CRIMSON_MAT, 0.04);
    sealRing.position.set(-1.3, -0.02, 0.18);
    closedBadge.add(ccGlow, ccPlaque, ccFace, sealDisc, sealRing);
    closedBadge.visible = false;
    this.auditorCaseClosedBadge = closedBadge;
    g.add(closedBadge);

    // Chrono frost shell
    const frost = new THREE.Mesh(SPHERE_GEO, FROST_MAT);
    frost.scale.setScalar(2.7);
    frost.visible = false;
    this.auditorFrost = frost;
    g.add(frost);

    this.auditorGroup = g;
    this.root.add(g);

    // Ground-projected crimson shadow disc directly beneath the Auditor for clear spatial tracking
    const shadowMat = basic(0x28365e, 0.24);
    this.ownedMaterials.push(shadowMat);
    const gShadow = new THREE.Mesh(DISC_GEO, shadowMat);
    gShadow.scale.set(1.9, 0.2, 1.1);
    gShadow.visible = false;
    this.auditorGroundShadow = gShadow;
    this.root.add(gShadow);

    // Crisp pulsing crimson audit sightline from the Auditor down to inspectPos (construct VOIDs & Violation Stamps!).
    const sightGroup = new THREE.Group();
    const beamCoreMat = basic(0xff2e44, 0.92);
    const beamGlowMat = basic(0xff5268, 0.34);
    beamGlowMat.blending = THREE.AdditiveBlending;
    const tickMat = basic(0xffe46b, 0.95);
    this.ownedMaterials.push(beamCoreMat, beamGlowMat, tickMat);
    const beamCore = new THREE.Mesh(BOX_GEO, beamCoreMat);
    beamCore.scale.set(1, 0.09, 0.06);
    const beamGlow = new THREE.Mesh(BOX_GEO, beamGlowMat);
    beamGlow.scale.set(1, 0.28, 0.04);
    sightGroup.add(beamGlow, beamCore);
    for (let i = 0; i < 5; i++) {
      const tick = new THREE.Mesh(PYRAMID_GEO, tickMat);
      tick.scale.set(0.24, 0.32, 0.12);
      sightGroup.add(tick);
      this.auditorSightTicks.push(tick);
    }
    sightGroup.visible = false;
    this.auditorSightGroup = sightGroup;
    this.auditorSightBeam = beamCore;
    this.auditorSightGlow = beamGlow;
    this.root.add(sightGroup);

    // Unmistakable pulsing crimson VOID ground reticle pad + shrinking lock-on ring + floating VOID stamp badge!
    const voidPad = new THREE.Group();
    const { mat: padMat, tex: padTex } = makeVoidPadSign();
    const { mat: badgeMat, tex: badgeTex } = makeVoidFloatingBadge();
    const lockRingMat = basic(0xff2e44, 0.92);
    this.ownedMaterials.push(padMat, badgeMat, lockRingMat);
    if (padTex) this.ownedTextures.push(padTex);
    if (badgeTex) this.ownedTextures.push(badgeTex);

    const padPlane = new THREE.Mesh(PLANE_GEO, padMat);
    padPlane.rotation.x = -Math.PI * 0.42;
    padPlane.scale.set(2.85, 2.85, 1);
    padPlane.position.y = 0.08;
    const lockRing = new THREE.Mesh(RING_GEO, lockRingMat);
    lockRing.rotation.x = -Math.PI * 0.42;
    lockRing.position.y = 0.14;
    const badgeMesh = new THREE.Mesh(PLANE_GEO, badgeMat);
    badgeMesh.scale.set(1.75, 0.66, 1);
    badgeMesh.position.set(0, 1.05, 0.48);
    voidPad.add(padPlane, lockRing, badgeMesh);
    voidPad.visible = false;
    this.auditorVoidPad = voidPad;
    this.auditorLockRing = lockRing;
    this.auditorVoidBadge = badgeMesh;
    this.root.add(voidPad);
  }

  private buildArchiveSpire(): void {
    archive(this.studio());

    // Diagonal brass wall brackets beneath the 2 fire-escape step ledges so they never float
    for (const [lx, ly] of [
      [3990, 4960],
      [5690, 4210],
    ] as const) {
      for (const side of [-1.45, 1.45]) {
        const strut = new THREE.Mesh(BOX_GEO, BRASS_DARK);
        strut.scale.set(0.16, 1.35, 0.24);
        strut.position.set(toX(lx) + side, toY(ly) - 0.72, -0.58);
        strut.rotation.z = side > 0 ? 0.36 : -0.36;
        this.root.add(strut);
      }
    }

    // 3 Brass Pressure Pedals + visible brass pipes up to each Soul-Tube diverter
    const tubeDiverters = [
      { x: 3960, y: 5025 },
      { x: 4742, y: 4665 },
      { x: 5660, y: 4285 },
    ];
    for (let i = 0; i < audacity.spirePedals.length; i++) {
      const p = audacity.spirePedals[i];
      const pg = new THREE.Group();
      pg.position.set(toX(p.x), toY(p.y), 0.15);
      const base = boxed(1.65, 0.25, 0.9, BRASS_DARK, 0.05);
      base.position.y = 0.12;
      const plate = boxed(1.35, 0.28, 0.72, TEAL_GLOW, 0.06);
      plate.position.y = 0.36;
      pg.add(base, plate);
      this.pedalMeshes.push(plate);
      this.root.add(pg);

      const div = tubeDiverters[i];
      if (div) {
        const x1 = toX(p.x);
        const y1 = toY(p.y) + 0.2;
        const x2 = toX(div.x);
        const y2 = toY(div.y);
        const horiz = new THREE.Mesh(CYL_GEO, BRASS_MAT);
        horiz.scale.set(0.2, Math.abs(x2 - x1), 0.2);
        horiz.rotation.z = Math.PI * 0.5;
        horiz.position.set((x1 + x2) * 0.5, y1, -0.62);
        const vert = new THREE.Mesh(CYL_GEO, BRASS_MAT);
        vert.scale.set(0.2, Math.abs(y2 - y1), 0.2);
        vert.position.set(x2, (y1 + y2) * 0.5, -0.62);
        this.root.add(horiz, vert);
      }
    }

    // 3 Pinball Stamp Bumpers mounted on brass pinball backplates with ink rims
    for (const b of audacity.spireBumpers) {
      const bg = new THREE.Group();
      bg.position.set(toX(b.x), toY(b.y), -0.05);
      const backplate = outlined(DISC_GEO, toLen(b.radius * 2.35), 0.9, toLen(b.radius * 2.35), BRASS_DARK, 0.08);
      backplate.rotation.x = Math.PI * 0.5;
      backplate.position.z = -0.3;
      const mountRod = new THREE.Mesh(CYL_GEO, BRASS_DARK);
      mountRod.rotation.x = Math.PI * 0.5;
      mountRod.scale.set(0.28, 3.6, 0.28);
      mountRod.position.z = -2.1;
      const disc = outlined(DISC_GEO, toLen(b.radius * 2), 1.6, toLen(b.radius * 2), CRIMSON_MAT, 0.08);
      disc.rotation.x = Math.PI * 0.5;
      const rim = new THREE.Mesh(RING_GEO, TEAL_RING);
      rim.scale.setScalar(toLen(b.radius * 2.1));
      rim.position.z = 0.14;
      const seal = outlined(THIN_RING_GEO, 1.1, 1.1, 0.28, GOLD_MAT, 0.03);
      seal.position.z = 0.16;
      for (const side of [-1, 1]) {
        const chevron = boxed(0.44, 0.13, 0.07, PEARL_MAT, 0.02);
        chevron.rotation.z = -side * 0.66;
        chevron.position.set(side * 0.16, 0.04, 0.22);
        bg.add(chevron);
      }
      bg.add(backplate, mountRod, disc, rim, seal);
      this.bumperGroups.push(bg);
      this.root.add(bg);
    }

    // 2 Sliding Filing Drawers seated cleanly inside framed slate-and-brass cabinet housings (z = -0.36)
    for (const d of audacity.spireDrawers) {
      const housing = boxed(toLen(d.width) + 0.55, toLen(d.height) + 1.1, 1.0, CABINET_HOUSING, 0.07);
      housing.position.set(toX(d.x) - d.dir * 0.35, toY(d.y) + 0.05, -0.95);
      this.root.add(housing);

      const dg = new THREE.Group();
      dg.position.set(toX(d.x), toY(d.y), -0.36);
      const box = boxed(toLen(d.width), toLen(d.height), 0.78, CABINET_MAT, 0.06);
      const handle = boxed(0.22, 0.28, 0.42, BRASS_MAT, 0.04);
      handle.position.set(d.dir * toLen(d.width * 0.52), 0, 0.22);
      const folders = boxed(toLen(d.width * 0.76), 0.32, 0.55, PAPER_MAT, 0.04);
      folders.position.y = toLen(d.height * 0.54);
      const slot = boxed(0.83, 0.39, 0.09, BRASS_MAT, 0.035);
      slot.position.z = 0.45;
      const ticket = boxed(0.64, 0.2, 0.04, PAPER_MAT, 0.01);
      ticket.position.z = 0.51;
      for (let i = 0; i < 4; i++) {
        const file = boxed(0.36, 0.45, 0.16, i % 2 ? GOLD_MAT : DESK_WOOD, 0.03);
        file.position.set(i * 0.37 - 0.55, 0.49 + Math.sin(i) * 0.06, 0.21);
        file.rotation.z = i * 0.1 - 0.2;
        dg.add(file);
      }
      dg.add(box, handle, folders, slot, ticket);
      this.drawerGroups.push(dg);
      this.root.add(dg);
    }

    // 3 Golden Hook Rings anchored cleanly by vertical brass ceiling drop-rods
    for (const ring of audacity.spireHookRings) {
      const rx = toX(ring.x);
      const ry = toY(ring.y);
      const rod = new THREE.Mesh(CYL_GEO, BRASS_MAT);
      rod.scale.set(0.14, 2.2, 0.14);
      rod.position.set(rx, ry + 1.45, -0.15);
      const collar = boxed(0.45, 0.22, 0.45, BRASS_DARK, 0.04);
      collar.position.set(rx, ry + 2.52, -0.15);
      const rg = outlined(RING_GEO, 0.88, 0.88, 0.88, TEAL_GLOW, 0.06);
      rg.position.set(rx, ry, 0);
      this.root.add(rod, collar, rg);
    }
  }

  private buildGravityOffice(run: AudacityRun): void {
    const o = audacity.officeSpan;
    const w = toLen(o.x2 - o.x1);
    const cx = toX((o.x1 + o.x2) * 0.5);
    const ceilY = toY(3610);

    const studio = this.studio();
    buildOffice(studio);
    this.animateOffice = officeMotion(studio);

    // Slim slate-blue window mullions & gilded top cornice letting clouds/horizon shine through
    const cornice = new THREE.Mesh(BOX_GEO, OFFICE_MULLION);
    cornice.scale.set(w + 0.6, 0.5, 0.75);
    cornice.position.set(cx, ceilY, -2.55);
    const goldRail = new THREE.Mesh(BOX_GEO, BRASS_MAT);
    goldRail.scale.set(w + 0.6, 0.14, 0.82);
    goldRail.position.set(cx, ceilY - 0.28, -2.52);
    this.root.add(cornice, goldRail);

    // Caged industrial-brass Gravity Klaxon strobe fixtures bolted cleanly to the ceiling beam
    for (const [kx, ky] of [
      [7050, 3675],
      [7900, 3675],
      [9005, 3632],
      [9640, 3648],
    ] as const) {
      const wx = toX(kx);
      const wy = toY(ky);
      const mountH = Math.max(0.4, ceilY - wy - 0.35);
      const stem = new THREE.Mesh(CYL_GEO, BRASS_DARK);
      stem.scale.set(0.24, mountH, 0.24);
      stem.position.set(wx, wy + 0.35 + mountH * 0.5, -1.85);
      const hood = boxed(1.1, 0.26, 0.85, BRASS_DARK, 0.05);
      hood.position.set(wx, wy + 0.32, -1.85);
      const kMat = basic(0x40c8ff, 0.94);
      this.ownedMaterials.push(kMat);
      const dome = new THREE.Mesh(SPHERE_GEO, kMat);
      dome.scale.set(0.74, 0.72, 0.74);
      dome.position.set(wx, wy - 0.06, -1.85);
      const cage = outlined(THIN_RING_GEO, 0.94, 0.94, 0.94, BRASS_MAT, 0.04);
      cage.position.set(wx, wy - 0.06, -1.85);
      const pulseMat = basic(0x40c8ff, 0.45);
      this.ownedMaterials.push(pulseMat);
      const pulseRing = new THREE.Mesh(THIN_RING_GEO, pulseMat);
      pulseRing.scale.setScalar(1.35);
      pulseRing.position.set(wx, wy - 0.06, -1.8);
      this.klaxonLights.push(dome);
      this.klaxonRings.push(pulseRing);
      this.root.add(stem, hood, dome, cage, pulseRing);
    }

    // 4 Ceiling Sprinkler Rings anchored cleanly by vertical ceiling pipes + brass sprinkler heads
    for (const ring of audacity.sprinklerRings) {
      const rx = toX(ring.x);
      const ry = toY(ring.y);
      const pipeH = Math.max(0.8, ceilY - ry - 0.35);
      const pipe = new THREE.Mesh(CYL_GEO, OFFICE_MULLION);
      pipe.scale.set(0.14, pipeH, 0.14);
      pipe.position.set(rx, ry + 0.38 + pipeH * 0.5, -0.15);
      const nozzle = boxed(0.46, 0.22, 0.46, BRASS_MAT, 0.04);
      nozzle.position.set(rx, ry + 0.42, -0.15);
      const m = outlined(RING_GEO, 0.82, 0.82, 0.82, TEAL_GLOW, 0.06);
      m.position.set(rx, ry, 0);
      this.root.add(pipe, nozzle, m);
    }

    // Gravity Breaker Box on brass pedestal at x = 8965 (clear of furniture!)
    const bb = audacity.breakerBox;
    const bg = new THREE.Group();
    bg.position.set(toX(bb.x), toY(bb.deckY), -0.15);
    const stand = boxed(0.75, 1.5, 0.75, BRASS_DARK, 0.06);
    stand.position.y = 0.75;
    const panel = boxed(1.35, 1.55, 0.72, BRASS_MAT, 0.07);
    panel.position.y = 1.95;
    const glow = new THREE.Mesh(BOX_GEO, TEAL_GLOW);
    glow.scale.set(0.95, 0.35, 0.16);
    glow.position.set(0, 2.32, 0.35);
    this.breakerGlow = glow;
    const lever = new THREE.Group();
    lever.position.set(0, 1.75, 0.38);
    const rod = boxed(0.16, 0.82, 0.16, CRIMSON_MAT, 0.03);
    rod.position.y = 0.35;
    const knob = outlined(SPHERE_GEO, 0.32, 0.32, 0.32, GOLD_MAT, 0.04);
    knob.position.y = 0.76;
    lever.add(rod, knob);
    this.breakerLever = lever;
    bg.add(stand, panel, glow, lever);
    this.root.add(bg);

    // 12 dynamic office furniture meshes bound to Matter bodies (cleanly behind Gary at z = -0.62, human-scaled visuals)
    const contact = basic(0x49314f, 0.22);
    this.ownedMaterials.push(contact);
    for (const f of run.furniture) {
      const fg = new THREE.Group();
      const visual = new THREE.Group();
      const fw = toLen(f.def.width);
      const fh = toLen(f.def.height);
      const visScale = 1.22;
      visual.scale.setScalar(visScale);
      visual.position.y = fh * (visScale - 1) * 0.5;
      if (f.def.kind === 'desk') {
        const top = boxed(fw, fh * 0.32, 0.9, DESK_WOOD, 0.06);
        top.position.y = fh * 0.34;
        for (const sx of [-fw * 0.38, fw * 0.38]) {
          const leg = boxed(0.18, fh * 0.72, 0.72, BRASS_DARK, 0.04);
          leg.position.set(sx, -fh * 0.14, 0);
          visual.add(leg);
        }
        visual.add(top);
      } else if (f.def.kind === 'cooler') {
        const base = boxed(fw, fh * 0.56, 0.75, COPIER_MAT, 0.07);
        base.position.y = -fh * 0.22;
        const jug = outlined(CYL_GEO, fw * 0.78, fh * 0.48, fw * 0.78, COOLER_WATER, 0.06);
        jug.position.y = fh * 0.28;
        visual.add(base, jug);
      } else if (f.def.kind === 'cabinet') {
        const body = boxed(fw, fh, 0.82, CABINET_MAT, 0.07);
        visual.add(body);
      } else {
        const body = boxed(fw, fh, 0.92, COPIER_MAT, 0.07);
        const lid = boxed(fw * 0.96, 0.16, 0.88, TEAL_GLOW, 0.04);
        lid.position.y = fh * 0.56;
        visual.add(body, lid);
      }
      visual.add(furnish(studio, f.def));
      fg.add(visual);
      const frost = new THREE.Mesh(BOX_GEO, FROST_MAT);
      frost.scale.set(fw * visScale + 0.24, fh * visScale + 0.24, 1.25);
      frost.position.y = visual.position.y;
      frost.visible = false;
      fg.add(frost);
      const shadow = new THREE.Mesh(DISC_GEO, contact);
      shadow.position.set(toX(f.def.x), toY(f.def.deckY) + 0.025, -0.6);
      this.furnitureGroups.push({ group: fg, frost, shadow });
      this.root.add(fg, shadow);
    }
  }

  private buildNervousSun(): void {
    const sg = new THREE.Group();
    sg.position.set(toX(audacity.sunPerches[0].x), toY(audacity.sunPerches[0].y), -1.4);

    // Chrono frost & Tether golden lasso rings
    const frost = new THREE.Mesh(SPHERE_GEO, FROST_MAT);
    frost.scale.set(5.0, 5.0, 2.6);
    frost.visible = false;
    this.sunFrost = frost;
    sg.add(frost);

    const lasso = new THREE.Mesh(RING_GEO, TEAL_RING);
    lasso.scale.setScalar(4.8);
    lasso.visible = false;
    this.sunLasso = lasso;
    sg.add(lasso);

    // Ink-outlined puffy 3D Shyness Cloud seated low enough for the Sun's wide eyes to peek over!
    const cloud = new THREE.Group();
    cloud.position.set(-0.22, -1.25, 1.55);
    const puffs: readonly [number, number, number][] = [
      [-1.38, -0.15, 1.58],
      [0, 0.16, 1.98],
      [1.38, -0.1, 1.62],
      [-0.7, 0.58, 1.28],
      [0.72, 0.54, 1.3],
    ];
    for (const [px, py, sc] of puffs) {
      const puff = outlined(SPHERE_GEO, sc, sc * 0.82, sc * 0.72, CLOUD_MAT, 0.1);
      puff.position.set(px, py, 0);
      cloud.add(puff);
    }
    const swirls = new THREE.Group();
    for (const [sx, sy, rot] of [
      [-1.95, 0.4, 0.25],
      [1.98, 0.25, -2.5],
      [0.15, -0.95, -0.9],
    ] as const) {
      const arc = new THREE.Mesh(ARC_GEO, TEAL_RING);
      arc.scale.setScalar(1.1);
      arc.position.set(sx, sy, 0.56);
      arc.rotation.z = rot;
      swirls.add(arc);
    }
    this.sunCloudSwirls = swirls;
    cloud.add(swirls);
    this.sunCloud = cloud;
    sg.add(cloud);

    // Sculpted 3D toon Nervous Sun hero rig (orb, dual 3D ray rings, unified 3D face, floating mitten-hands).
    this.sunHero = buildNervousSunHero(this.studio(sg), sg, cloud);
    this.sunGroup = sg;
    this.root.add(sg);

    // Storybook Sculpted 3D Finale Crescent Moon (crisp tapered horns, radial glow, 4-pt diamond stars, expressive face!)
    const moon = new THREE.Group();
    this.moonHero = buildFinaleMoonHero(this.studio(moon), moon);
    moon.position.set(toX(14975), toY(3240), -5.2);
    moon.rotation.z = 0.18;
    moon.visible = false;
    this.finaleMoon = moon;
    this.root.add(moon);

    // 4 Holographic Light-Bridges + Brass Anchor Pylons + Dotted Retracted Preview!
    for (const b of audacity.lightBridges) {
      const { mat, uniforms } = makeLightBridgeMat();
      const { mat: ghostMat, uniforms: ghostUniforms } = makeBridgeGhostMat();
      this.ownedMaterials.push(mat, ghostMat);
      const dx = toX(b.x2) - toX(b.x1);
      const dy = toY(b.y2) - toY(b.y1);
      const len = Math.max(0.5, Math.hypot(dx, dy) - 0.06);
      const angle = Math.atan2(dy, dx);
      const midX = (toX(b.x1) + toX(b.x2)) * 0.5;
      const midY = (toY(b.y1) + toY(b.y2)) * 0.5 - 0.14;

      const bg = new THREE.Group();
      bg.position.set(midX, midY, 0);
      bg.rotation.z = angle;
      const deck = new THREE.Mesh(BOX_GEO, mat);
      deck.scale.set(len, 0.36, 1.35);
      bg.add(deck);
      this.root.add(bg);

      // Dotted holographic preview shown when bridge is retracted so players instantly read the gap!
      const ghost = new THREE.Mesh(PLANE_GEO, ghostMat);
      ghost.scale.set(len, 0.24, 1);
      ghost.position.set(midX, midY + 0.06, 0.12);
      ghost.rotation.z = angle;
      ghost.renderOrder = 3;
      ghost.visible = false;
      this.root.add(ghost);

      // Brass bridge emitter pylons on both cliff edges
      for (const [ax, ay] of [
        [b.x1, b.y1],
        [b.x2, b.y2],
      ] as const) {
        const pylon = boxed(0.32, 0.72, 0.42, BRASS_MAT, 0.05);
        pylon.position.set(toX(ax), toY(ay) + 0.34, -0.58);
        const orb = outlined(SPHERE_GEO, 0.26, 0.26, 0.26, TEAL_GLOW, 0.04);
        orb.position.set(toX(ax), toY(ay) + 0.82, -0.58);
        this.root.add(pylon, orb);
      }

      this.bridgeEntries.push({ group: bg, ghost, uniforms, ghostUniforms, litAt: 0 });
    }
  }

  private buildReturnVoids(sim: Sim): void {
    const cloudPuffMat = basic(0xf5f9ff, 0.86);
    this.ownedMaterials.push(cloudPuffMat);

    for (const v of audacity.voids) {
      const w = toLen(v.x2 - v.x1);
      const cx = toX((v.x1 + v.x2) * 0.5);
      const topY = toY(v.deckY);

      // Crisp amber-and-ink warning curb markers flanking the cloud hole
      for (const sx of [toX(v.x1) - 0.14, toX(v.x2) + 0.14]) {
        const edge = boxed(0.28, 0.32, 1.45, AMBER_MAT, 0.05);
        const right = sx > cx;
        const curbY = right ? toY(sim.terrain.heightAt(v.x2 + 1)) : topY;
        edge.position.set(sx, curbY - 0.08, 0.05);
        this.root.add(edge);
      }

      // Soft multi-sphere cloud wisps & vertical downward sky-draft wind streaks rushing through the bottomless abyss.
      const streakMat = basic(0xdcf0ff, 0.34);
      this.ownedMaterials.push(streakMat);
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Mesh(BOX_GEO, streakMat);
        st.scale.set(0.08, 1.85 + (i % 2) * 0.7, 0.08);
        const sx = cx + (i - 1) * (w * 0.26);
        const sy = topY - 2.6 - i * 1.4;
        st.position.set(sx, sy, -0.55);
        this.voidStreaks.push({ mesh: st, baseY: topY - 1.2, phase: v.id * 1.3 + i * 2.1 });
        this.root.add(st);
      }
      for (let i = 0; i < 2; i++) {
        const wisp = new THREE.Group();
        for (const [ox, oy, sc] of [
          [-0.35, 0, 0.52],
          [0, 0.1, 0.68],
          [0.38, -0.02, 0.5],
        ] as const) {
          const p = new THREE.Mesh(SPHERE_GEO, cloudPuffMat);
          p.scale.set(sc * 1.35, sc * 0.68, 0.28);
          p.position.set(ox, oy, 0);
          wisp.add(p);
        }
        const bx = cx + (i === 0 ? -w * 0.2 : w * 0.2);
        const by = topY - 2.8 - i * 2.2;
        wisp.position.set(bx, by, -0.36);
        this.voidWisps.push({ mesh: wisp, baseX: bx, baseY: by, phase: v.id * 1.7 + i * 3.1 });
        this.root.add(wisp);
      }

      // Void #1 gleaming Lost & Found coin lure
      if (v.lureCoin) {
        const cg = new THREE.Group();
        cg.position.set(toX(v.lureCoin.x), toY(v.lureCoin.y), 0.1);
        const coin = outlined(DISC_GEO, 0.85, 0.85, 0.85, GOLD_MAT, 0.06);
        coin.rotation.x = Math.PI * 0.5;
        const glint = new THREE.Mesh(THIN_RING_GEO, TEAL_RING);
        glint.scale.setScalar(1.08);
        cg.add(coin, glint);
        this.voidCoin = cg;
        this.root.add(cg);
      }
    }
  }

  private buildRequisitionDesks(): void {
    const { mat: fasciaMat, tex: fasciaTex } = makeReqDeskFascia();
    this.ownedMaterials.push(fasciaMat);
    if (fasciaTex) this.ownedTextures.push(fasciaTex);

    for (const desk of audacity.requisitionDesks) {
      const dg = new THREE.Group();
      dg.position.set(toX(desk.x), toY(desk.y), -0.65);

      const plinth = boxed(2.58, 0.22, 1.24, NAVY_TRIM, 0.06);
      plinth.position.y = 0.11;
      const counter = boxed(2.36, 1.28, 1.08, MARBLE_LIGHT, 0.08);
      counter.position.y = 0.82;
      const fascia = new THREE.Mesh(PLANE_GEO, fasciaMat);
      fascia.scale.set(1.96, 0.96, 1);
      fascia.position.set(0, 0.82, 0.56);
      const top = boxed(2.68, 0.22, 1.28, BRASS_MAT, 0.06);
      top.position.y = 1.54;
      for (const side of [-1.06, 1.06]) {
        const post = boxed(0.14, 0.78, 0.14, BRASS_MAT, 0.04);
        post.position.set(side, 1.98, -0.18);
        const cap = outlined(SPHERE_GEO, 0.24, 0.24, 0.24, GOLD_MAT, 0.04);
        cap.position.set(side, 2.42, -0.18);
        dg.add(post, cap);
      }
      const holo = outlined(SPHERE_GEO, 0.68, 0.68, 0.68, TEAL_GLOW, 0.06);
      holo.position.y = 2.34;
      const ring = new THREE.Mesh(RING_GEO, TEAL_RING);
      ring.scale.setScalar(1.32);
      ring.position.y = 2.34;
      this.deskRings.push(ring);
      dg.add(plinth, counter, fascia, top, holo, ring);
      this.root.add(dg);
    }
  }

  private buildDebrisPool(): void {
    for (let i = 0; i < POOL; i++) {
      const m = new THREE.Mesh(BOX_GEO, PAPER_MAT);
      m.visible = false;
      this.debrisMeshes.push(m);
      this.root.add(m);
    }
  }

  update(sim: Sim, title = false, reducedMotion = false, holdPorch = false): void {
    const run = sim.audacity;
    if (!run || title) {
      if (this.built && !run) this.clear();
      this.root.visible = false;
      return;
    }
    if (!this.built) this.build(run, sim);
    this.root.visible = true;
    const t = sim.now * 0.001;
    const ambient = reducedMotion ? 0 : t;
    this.traffic?.(ambient);

    // 1) Act 1 Walkway chevrons + wobbling cardboard cutouts
    const w = audacity.walkway;
    const wLen = toLen(w.x2 - w.x1);
    const wStart = toX(w.x1);
    const scroll = (ambient * 0.084) % 1;
    for (let i = 0; i < this.treadChevrons.length; i++) {
      const frac = (i / this.treadChevrons.length - scroll + 1) % 1;
      this.treadChevrons[i].position.x = wStart + frac * wLen;
    }
    for (let i = 0; i < this.cutoutGroups.length; i++) {
      this.cutoutGroups[i].rotation.z = run.cutouts[i].wobble;
    }

    // Void #1 coin spin
    if (this.voidCoin) {
      this.voidCoin.rotation.y = t * 3.8;
      this.voidCoin.position.y = toY(audacity.voids[0].lureCoin!.y) + Math.sin(t * 4.2) * 0.14;
    }

    // 2) Pearly Gates animation (keep crimson warning jaws visibly peeking when open!)
    const gate = run.gates;
    if (this.denial) {
      this.denial.visible = gate.state === 'closed';
      this.denial.scale.y = 0.95 * (reducedMotion ? 1 : Math.min(1, (sim.now - gate.stateAt) / 140));
    }
    const shudder = !reducedMotion && gate.state === 'telegraph' ? Math.sin(t * 42) * 0.08 * gate.telegraphProgress : 0;
    const openOffset = gate.doorOpen * 1.18;
    const openRecessZ = -0.46 * gate.doorOpen;
    if (this.gateLeftDoor) {
      this.gateLeftDoor.position.x = -1.36 - openOffset + shudder;
      this.gateLeftDoor.position.z = openRecessZ;
    }
    if (this.gateRightDoor) {
      this.gateRightDoor.position.x = 1.36 + openOffset - shudder;
      this.gateRightDoor.position.z = openRecessZ;
    }
    for (let i = 0; i < this.gateKnockers.length; i++) {
      this.gateKnockers[i].rotation.x =
        !reducedMotion && gate.state === 'telegraph' ? Math.abs(Math.sin(t * 36 + i)) * 0.55 : 0;
    }
    if (this.gateWarnGlow) {
      const mat = this.gateWarnGlow.material as THREE.MeshBasicMaterial;
      mat.opacity =
        gate.state === 'telegraph' ? 0.3 + 0.48 * (0.5 + 0.5 * Math.sin(t * 24)) : gate.state === 'closed' ? 0.65 : 0;
    }
    if (this.gateJamProp) {
      this.gateJamProp.visible = gate.state === 'jammed';
      this.gateJamProp.rotation.y = t * 2.4;
    }

    // 3) The Auditor + ground-projected tracking shadow
    const aud = run.auditor;
    this.animateAuditor?.(aud, ambient);
    if (this.auditorGroup) {
      this.auditorGroup.visible = aud.mode !== 'hidden';
      this.auditorGroup.position.set(toX(aud.x), toY(aud.y), 0.35);
      this.auditorGroup.rotation.z = reducedMotion
        ? 0
        : aud.mode === 'dazed'
          ? Math.sin(t * 14) * 0.28
          : Math.sin(t * 2.5) * 0.06;
      if (this.auditorStampHand) {
        this.auditorStampHand.position.y =
          aud.mode === 'inspect'
            ? -0.25 + aud.stampHeight * 1.15
            : aud.mode === 'stamp'
              ? -1.25
              : -0.35 + Math.sin(t * 4) * 0.08;
      }
      if (this.auditorDazeStars) {
        this.auditorDazeStars.visible = aud.mode === 'dazed';
        this.auditorDazeStars.rotation.y = t * 6.5;
      }
      const ccProgress = run.sun.caseClosedProgress ?? 0;
      const showCaseClosed = aud.mode === 'onBreak' && ccProgress > 0.01;
      if (this.auditorBreakSign) {
        this.auditorBreakSign.visible = aud.mode === 'onBreak' && !showCaseClosed;
      }
      if (this.auditorCaseClosedBadge) {
        this.auditorCaseClosedBadge.visible = showCaseClosed;
        if (showCaseClosed) {
          const elastic =
            reducedMotion || ccProgress >= 1
              ? 1
              : 1 - Math.pow(2, -10 * ccProgress) * Math.cos((ccProgress * 10 - 0.75) * ((2 * Math.PI) / 3));
          this.auditorCaseClosedBadge.scale.setScalar(Math.max(0.01, elastic));
          this.auditorCaseClosedBadge.position.y = 2.52 + Math.sin(ambient * 3.8) * 0.08;
          this.auditorCaseClosedBadge.position.z =
            0.52 + (reducedMotion ? 0 : (1 - Math.min(1, ccProgress * 3.2)) * 1.5);
        }
      }
      if (this.auditorFrost) {
        this.auditorFrost.visible = aud.frozen;
      }
    }
    if (this.auditorGroundShadow) {
      const showShadow = aud.mode === 'hover' || aud.mode === 'inspect' || aud.mode === 'stamp';
      this.auditorGroundShadow.visible = showShadow;
      if (showShadow) {
        const gy = toY(sim.terrain.heightAt(aud.x));
        this.auditorGroundShadow.position.set(toX(aud.x), gy + 0.05, 0.05);
        const sMat = this.auditorGroundShadow.material as THREE.MeshBasicMaterial;
        sMat.color.setHex(aud.mode === 'inspect' || aud.mode === 'stamp' ? 0xd92e2e : 0x28365e);
        sMat.opacity = aud.mode === 'inspect' ? 0.38 + 0.2 * Math.sin(t * 16) : 0.22;
      }
    }
    const inspectPos = aud.inspectPos ?? aud.inspectTarget;
    const showAuditTelegraph = aud.mode === 'inspect' && inspectPos !== null;
    if (this.auditorSightGroup && this.auditorSightBeam && this.auditorSightGlow) {
      this.auditorSightGroup.visible = showAuditTelegraph;
      if (showAuditTelegraph && inspectPos) {
        const sx = toX(aud.x) + 0.48;
        const sy = toY(aud.y) - 0.12;
        const ex = toX(inspectPos.x);
        const ey = toY(inspectPos.y);
        const dx = ex - sx;
        const dy = ey - sy;
        const dist = Math.max(0.15, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        const urgent = aud.inspectIsViolation ? 1.3 : 1;
        const pulse = reducedMotion ? 1 : 0.78 + 0.32 * Math.sin(t * (16 + aud.inspectProgress * 18) * urgent);
        this.auditorSightBeam.position.set((sx + ex) * 0.5, (sy + ey) * 0.5, 0.44);
        this.auditorSightBeam.rotation.z = ang;
        this.auditorSightBeam.scale.set(dist, (0.075 + aud.inspectProgress * 0.06) * pulse, 0.06);
        this.auditorSightGlow.position.set((sx + ex) * 0.5, (sy + ey) * 0.5, 0.41);
        this.auditorSightGlow.rotation.z = ang;
        this.auditorSightGlow.scale.set(dist, (0.24 + aud.inspectProgress * 0.16) * pulse, 0.04);
        for (let i = 0; i < this.auditorSightTicks.length; i++) {
          const frac = (i / this.auditorSightTicks.length + (reducedMotion ? 0 : t * (1.2 + aud.inspectProgress * 1.1))) % 1;
          const tick = this.auditorSightTicks[i];
          tick.position.set(sx + dx * frac, sy + dy * frac, 0.47);
          tick.rotation.z = ang - Math.PI * 0.5;
        }
      }
    }
    if (this.auditorVoidPad && this.auditorLockRing && this.auditorVoidBadge) {
      this.auditorVoidPad.visible = showAuditTelegraph;
      if (showAuditTelegraph && inspectPos) {
        const ex = toX(inspectPos.x);
        const ey = toY(inspectPos.y);
        this.auditorVoidPad.position.set(ex, ey, 0.22);
        const lockScale = 2.65 - aud.inspectProgress * 1.7;
        this.auditorLockRing.scale.setScalar(lockScale);
        this.auditorLockRing.rotation.z = ambient * (3.8 + aud.inspectProgress * 5.0);
        const badgePulse = reducedMotion ? 1 : 1 + 0.12 * Math.sin(t * (14 + aud.inspectProgress * 14));
        this.auditorVoidBadge.scale.set(1.75 * badgePulse, 0.66 * badgePulse, 1);
        this.auditorVoidBadge.position.y = 1.05 + Math.sin(ambient * 10) * 0.08;
      }
    }

    // 4) Archive Spire Pedals, Bumpers, Drawers
    for (let i = 0; i < this.pedalMeshes.length; i++) {
      this.pedalMeshes[i].position.y = 0.36 - run.pedals[i].depressed * 0.16;
    }
    for (let i = 0; i < this.bumperGroups.length; i++) {
      const age = (sim.now - run.bumpers[i].lastHitAt) * 0.001;
      const bounce = age >= 0 && age < 0.28 ? 1 + Math.sin((age / 0.28) * Math.PI) * 0.32 : 1;
      this.bumperGroups[i].scale.setScalar(bounce);
    }
    for (let i = 0; i < this.drawerGroups.length; i++) {
      const d = run.drawers[i];
      const extPx = d.extension * AUDACITY.spireDrawerReach;
      this.drawerGroups[i].position.x = toX(d.def.x + d.def.dir * extPx);
    }

    // 5) Gravity Office Klaxons, Breaker, 12 Furniture bodies
    const o = run.office;
    this.animateOffice?.(o, ambient, reducedMotion);
    for (let i = 0; i < this.klaxonLights.length; i++) {
      const mat = this.klaxonLights[i].material as THREE.MeshBasicMaterial;
      const ring = this.klaxonRings[i];
      const rMat = ring.material as THREE.MeshBasicMaterial;
      if (o.phase === 'warnOn') {
        const blink = reducedMotion || Math.sin(t * 26 + i) > 0;
        mat.color.setHex(blink ? 0xff2b22 : 0x551111);
        rMat.color.setHex(0xff2b22);
        rMat.opacity = blink ? 0.85 : 0.15;
        ring.scale.setScalar(1.3 + 0.45 * (0.5 + 0.5 * Math.sin(t * 26)));
      } else if (o.phase === 'warnOff') {
        const blink = reducedMotion || Math.sin(t * 20 + i) > 0;
        mat.color.setHex(blink ? 0xffb824 : 0x5c3e08);
        rMat.color.setHex(0xffb824);
        rMat.opacity = blink ? 0.78 : 0.15;
        ring.scale.setScalar(1.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 20)));
      } else if (o.phase === 'off') {
        mat.color.setHex(0x46f0ff);
        rMat.color.setHex(0x46f0ff);
        rMat.opacity = 0.65;
        ring.scale.setScalar(1.35 + 0.18 * Math.sin(t * 6 + i));
      } else {
        mat.color.setHex(0x5288a8);
        rMat.opacity = 0.08;
        ring.scale.setScalar(1.1);
      }
    }
    if (this.breakerLever) {
      const offTarget = o.phase === 'off' || o.phase === 'warnOn' ? -0.55 : 0.55;
      this.breakerLever.rotation.z += (offTarget - this.breakerLever.rotation.z) * 0.2;
    }
    if (this.breakerGlow) {
      this.breakerGlow.scale.x = sim.now < o.breakerFlashUntil ? 1.25 : 0.95;
    }
    for (let i = 0; i < this.furnitureGroups.length; i++) {
      const f = run.furniture[i];
      const entry = this.furnitureGroups[i];
      entry.group.position.set(toX(f.body.position.x), toY(f.body.position.y), -0.62);
      entry.group.rotation.z = -f.body.angle;
      entry.frost.visible = f.frozen;
      const falloff = THREE.MathUtils.clamp(1 - (f.def.deckY - f.body.position.y - f.def.height / 2) / 250, 0, 1);
      entry.shadow.position.x = entry.group.position.x;
      entry.shadow.scale.set(toLen(f.def.width + 18) * falloff, 0.09, 1.1 * falloff);
    }

    // 6) Sculpted 3D Nervous Sun Boss, Finale Crescent Moon & Light-Bridges
    const s = run.sun;
    if (this.sunGroup) {
      // Keep the actual 3D Nervous Sun live on its Front Porch through the entire finale (never swap to generic SunView!).
      this.sunGroup.visible = true;
      this.sunGroup.position.set(toX(s.x), toY(s.y), -1.4);
      this.sunHero?.update(holdPorch && sim.won ? { ...s, porchPhase: 'brace' } : s, sim.gary.x, sim.gary.y, s.frozen ? 0 : ambient, reducedMotion);

      if (this.sunFrost) this.sunFrost.visible = s.frozen || (s.mode === 'pinned' && s.pinKind === 'chrono');
      if (this.sunLasso) {
        this.sunLasso.visible = s.mode === 'pinned' && s.pinKind === 'tether';
        this.sunLasso.rotation.z = t * 4.0;
      }
      if (this.sunCloud) {
        this.sunCloud.visible = s.cloudIntegrity > 0.05;
        this.sunCloud.scale.setScalar(Math.max(0.01, s.cloudIntegrity));
        this.sunCloud.position.x = -0.22 + Math.sin(ambient * 2.2) * 0.14;
      }
      if (this.sunCloudSwirls) {
        this.sunCloudSwirls.rotation.z = Math.sin(ambient * 3.0) * 0.18;
      }
    }
    if (this.finaleMoon) {
      this.finaleMoon.visible = s.moonProgress > 0.01;
      if (this.finaleMoon.visible) {
        const ease = 1 - Math.pow(1 - s.moonProgress, 3);
        this.finaleMoon.position.y = toY(3250 - ease * 425) + Math.sin(ambient * 2.2) * 0.14;
        this.finaleMoon.scale.setScalar(0.32 + 0.92 * ease);
        this.finaleMoon.rotation.z = 0.18 + Math.sin(ambient * 1.4) * 0.04;
        this.moonHero?.update(s, ambient, reducedMotion);
      }
    }

    for (let i = 0; i < this.bridgeEntries.length; i++) {
      const b = run.bridges[i];
      const entry = this.bridgeEntries[i];
      entry.uniforms.uTime.value = ambient;
      entry.ghostUniforms.uTime.value = ambient;
      if (b.state === 'retracted') {
        entry.group.visible = false;
        entry.ghost.visible = true;
      } else {
        if (!entry.group.visible) entry.litAt = t;
        entry.uniforms.uSweep.value = reducedMotion ? 2 : (t - entry.litAt) * 2.8;
        entry.group.visible = true;
        entry.ghost.visible = false;
        entry.uniforms.uAlpha.value = b.locked ? 0.96 : 0.84;
        entry.uniforms.uFlicker.value = b.state === 'flicker' ? 1 : 0;
      }
    }

    // 7) Return-to-Sender Void rushing cloud puffs & downward air-draft streaks
    for (const wisp of this.voidWisps) {
      wisp.mesh.position.x = wisp.baseX + Math.sin(ambient * 1.4 + wisp.phase) * 0.7;
      wisp.mesh.position.y = wisp.baseY + ((ambient * 1.8 + wisp.phase) % 2.4) - 1.2;
    }
    for (const st of this.voidStreaks) {
      const cycle = (ambient * 3.2 + st.phase) % 7.5;
      st.mesh.position.y = st.baseY - cycle;
    }

    // 8) Requisition Desk range rings
    const activeDesk = run.deskInRange;
    for (let i = 0; i < this.deskRings.length; i++) {
      const isNear = activeDesk?.index === i;
      this.deskRings[i].rotation.z = t * (isNear ? 3.8 : 1.1);
      this.deskRings[i].scale.setScalar(isNear ? 1.55 + Math.sin(t * 9) * 0.16 : 1.15);
    }

    // 9) Pooled debris
    for (let i = 0; i < POOL; i++) {
      const d = run.debris[i];
      const m = this.debrisMeshes[i];
      if (!d.active) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.material = DEBRIS_MATS[d.kind];
      m.position.set(toX(d.x), toY(d.y), 0.35);
      m.rotation.set(d.angle * 0.5, d.angle * 0.7, -d.angle);
      const fade = Math.max(0.15, 1 - d.age / d.life);
      const sz = toLen(d.size) * fade;
      m.scale.set(
        d.kind === 'paper' ? sz * 1.6 : sz,
        d.kind === 'paper' ? sz * 1.1 : sz,
        d.kind === 'paper' ? 0.04 : sz,
      );
    }
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.root);
  }
}

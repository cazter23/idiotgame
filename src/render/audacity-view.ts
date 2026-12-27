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
const CONE_GEO = new THREE.ConeGeometry(0.52, 1, 8);
const SPHERE_GEO = new THREE.SphereGeometry(0.5, 12, 10);
const RING_GEO = new THREE.TorusGeometry(0.5, 0.09, 8, 24);
const THIN_RING_GEO = new THREE.TorusGeometry(0.5, 0.045, 6, 20);
const DISC_GEO = new THREE.CylinderGeometry(0.5, 0.5, 0.16, 18);
const PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const PYRAMID_GEO = new THREE.ConeGeometry(0.56, 1, 4);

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
// - Ivory Marble + Pastel Cloud = background office/spire architecture receding cleanly behind foreground
const BRASS_MAT = toon(0xd9a438, { emissive: 0x4f3204, emissiveIntensity: 0.28 });
const BRASS_DARK = toon(0x805a1b);
const TEAL_GLOW = toon(0x32e0cc, { emissive: 0x107a6f, emissiveIntensity: 0.55 });
const TEAL_RING = basic(0x52fff0, 0.88);
const PEARL_MAT = toon(0xfff9ee, { emissive: 0x524b3a, emissiveIntensity: 0.15 });
const GOLD_MAT = toon(0xffcf48, { emissive: 0x6e4a05, emissiveIntensity: 0.25 });
const MARBLE_LIGHT = toon(0xf1eadb);
const SPIRE_SHELL = toon(0xe6dcc8);
const SPIRE_TRIM = toon(0xbfa982);
const OFFICE_WALL = toon(0xdee8f2);
const OFFICE_TRIM = toon(0x8ea3b8);
const DESK_WOOD = toon(0xc28a52);
const COOLER_WATER = basic(0x63d6ff, 0.85);
const CABINET_MAT = toon(0x7c8e9e);
const COPIER_MAT = toon(0xeef2f6);
const INK_MAT = basic(0x1a1c28);
const CRIMSON_MAT = toon(0xd92e2e, { emissive: 0x6b0b0b, emissiveIntensity: 0.35 });
const AMBER_MAT = toon(0xffa424, { emissive: 0x7c3e00, emissiveIntensity: 0.4 });
const ROBE_NAVY = toon(0x28365e, { emissive: 0x0d152b, emissiveIntensity: 0.2 });
const CLOUD_MAT = toon(0xffffff, { emissive: 0x7c9ec2, emissiveIntensity: 0.16 });
const PAPER_MAT = basic(0xfffaf0);
const SUN_BODY_MAT = toon(0xffd23f, { emissive: 0xff8c14, emissiveIntensity: 0.45 });
const SUN_RAY_MAT = basic(0xffe878, 0.92);
const SUN_BLUSH_MAT = basic(0xff6b84, 0.85);
const FROST_MAT = basic(0x7af2ff, 0.52);
const VOID_SKY_MAT = basic(0x6ab4e8, 0.92);
const VELVET_RED = toon(0xb82238);

const DEBRIS_MATS: Record<AudacityDebrisKind, THREE.Material> = {
  paper: PAPER_MAT,
  pearl: PEARL_MAT,
  brass: GOLD_MAT,
  ink: CRIMSON_MAT,
  sunspark: basic(0xffe46b, 0.95),
  cloud: basic(0xffffff, 0.85),
  spark: TEAL_RING,
};

/** Shared ink BackSide material so we don't allocate new materials per outlined box. */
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

function makeLightBridgeMat(): {
  mat: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number }; uAlpha: { value: number }; uFlicker: { value: number } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 1 },
    uFlicker: { value: 0 },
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
      uniform float uFlicker;
      varying vec2 vUv;
      void main() {
        float stripe = 0.55 + 0.45 * sin(vUv.x * 26.0 - uTime * 8.0);
        float edge = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
        float blink = uFlicker > 0.5 ? (0.35 + 0.65 * step(0.0, sin(uTime * 28.0))) : 1.0;
        vec3 col = mix(vec3(0.25, 0.92, 0.85), vec3(1.0, 0.86, 0.35), stripe);
        if (uFlicker > 0.5) col = mix(col, vec3(1.0, 0.35, 0.22), 0.5);
        gl_FragColor = vec4(col, uAlpha * blink * (0.52 + 0.42 * edge));
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/**
 * Dedicated 3D toon view for Mt. Audacity (CASE #006, Finale):
 * - Act 1: Moving queue walkway + cardboard soul cutouts, Lost & Found void coin, Pearly Gates crusher doors
 * - Rival: Floating Heaven HR Auditor with giant stamp hand, VOID target ring, dazed stars & ON BREAK coffee cup
 * - Act 2: Cut-away Archive Spire filing tower, brass pressure pedals + pipes, stamp bumpers, sliding drawers, hook rings
 * - Act 3: Open-plan Gravity Office backdrop, klaxon strobes, 12 synced furniture meshes, breaker box, sprinkler rings
 * - Act 4: Near-plane Nervous Sun boss actor with expressive face states, Shyness Cloud, and 4 Light-Bridges
 * - All 11 Return-to-Sender Voids with miniature 5-mountain campaign diorama far below + 3 Requisition Desk kiosks
 */
export class AudacityView {
  private readonly root = new THREE.Group();
  private built = false;
  private time = 0;

  // Act 1
  private treadChevrons: THREE.Mesh[] = [];
  private cutoutGroups: THREE.Group[] = [];
  private voidCoin?: THREE.Group;
  private gateLeftDoor?: THREE.Group;
  private gateRightDoor?: THREE.Group;
  private gateWarnGlow?: THREE.Mesh;
  private gateJamProp?: THREE.Mesh;

  // Auditor
  private auditorGroup?: THREE.Group;
  private auditorStampHand?: THREE.Group;
  private auditorTargetRing?: THREE.Mesh;
  private auditorDazeStars?: THREE.Group;
  private auditorBreakSign?: THREE.Group;
  private auditorFrost?: THREE.Mesh;

  // Act 2 Spire
  private pedalMeshes: THREE.Group[] = [];
  private bumperGroups: THREE.Group[] = [];
  private drawerGroups: THREE.Group[] = [];

  // Act 3 Office
  private klaxonLights: THREE.Mesh[] = [];
  private furnitureGroups: { group: THREE.Group; frost: THREE.Mesh }[] = [];
  private breakerLever?: THREE.Group;
  private breakerGlow?: THREE.Mesh;

  // Act 4 Nervous Sun & Light-Bridges
  private sunGroup?: THREE.Group;
  private sunRays?: THREE.Group;
  private sunCalmFace?: THREE.Group;
  private sunPanicFace?: THREE.Group;
  private sunDazedFace?: THREE.Group;
  private sunBlush?: THREE.Group;
  private sunFrost?: THREE.Mesh;
  private sunLasso?: THREE.Mesh;
  private sunCloud?: THREE.Group;
  private bridgeEntries: {
    group: THREE.Group;
    uniforms: { uTime: { value: number }; uAlpha: { value: number }; uFlicker: { value: number } };
    mat: THREE.ShaderMaterial;
  }[] = [];

  // Requisition Desks
  private deskRings: THREE.Mesh[] = [];

  // Void wisps
  private voidWisps: { mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }[] = [];

  // Debris pool
  private debrisMeshes: THREE.Mesh[] = [];

  // Custom shader materials to dispose cleanly on teardown
  private ownedMaterials: THREE.Material[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.visible = false;
    this.scene.add(this.root);
  }

  private clear(): void {
    while (this.root.children.length > 0) this.root.remove(this.root.children[0]);
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials = [];
    this.treadChevrons = [];
    this.cutoutGroups = [];
    this.pedalMeshes = [];
    this.bumperGroups = [];
    this.drawerGroups = [];
    this.klaxonLights = [];
    this.furnitureGroups = [];
    this.bridgeEntries = [];
    this.deskRings = [];
    this.voidWisps = [];
    this.debrisMeshes = [];
    this.built = false;
  }

  private build(run: AudacityRun): void {
    this.clear();
    this.built = true;

    this.buildWalkway();
    this.buildPearlyGates();
    this.buildAuditor();
    this.buildArchiveSpire();
    this.buildGravityOffice(run);
    this.buildNervousSun();
    this.buildReturnVoids();
    this.buildRequisitionDesks();
    this.buildDebrisPool();
  }

  private buildWalkway(): void {
    const w = audacity.walkway;
    const len = toLen(w.x2 - w.x1);
    const cx = toX((w.x1 + w.x2) * 0.5);
    const y = toY(w.y);

    // Conveyor frame & velvet rope rail
    const belt = boxed(len, 0.28, 1.35, BRASS_DARK, 0.05);
    belt.position.set(cx, y - 0.04, 0);
    this.root.add(belt);

    const rail = new THREE.Mesh(BOX_GEO, VELVET_RED);
    rail.scale.set(len, 0.09, 0.09);
    rail.position.set(cx, y + 1.0, -0.78);
    this.root.add(rail);

    // Animated tread chevrons moving leftward
    const count = 16;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(BOX_GEO, TEAL_GLOW);
      m.scale.set(0.32, 0.08, 1.15);
      m.position.set(toX(w.x1) + (i / count) * len, y + 0.12, 0.02);
      this.treadChevrons.push(m);
      this.root.add(m);
    }

    // 4 cardboard soul cut-outs waiting in line
    for (const cxPx of w.cutoutXs) {
      const g = new THREE.Group();
      g.position.set(toX(cxPx), y + 0.12, -0.45);
      const body = boxed(0.68, 1.35, 0.12, PAPER_MAT, 0.05);
      body.position.y = 0.7;
      const head = new THREE.Mesh(SPHERE_GEO, PAPER_MAT);
      head.scale.set(0.54, 0.54, 0.14);
      head.position.y = 1.62;
      const halo = new THREE.Mesh(THIN_RING_GEO, GOLD_MAT);
      halo.scale.setScalar(0.5);
      halo.rotation.x = Math.PI * 0.5;
      halo.position.y = 2.02;
      const ticket = new THREE.Mesh(BOX_GEO, CRIMSON_MAT);
      ticket.scale.set(0.24, 0.16, 0.06);
      ticket.position.set(0.36, 1.05, 0.08);
      g.add(body, head, halo, ticket);
      this.cutoutGroups.push(g);
      this.root.add(g);
    }
  }

  private buildPearlyGates(): void {
    const gd = audacity.pearlyGates;
    const gx = toX(gd.x);
    const gy = toY(gd.groundY);
    const h = toLen(gd.height);
    const archGroup = new THREE.Group();
    archGroup.position.set(gx, gy, 0);

    // Twin golden columns + lintel
    for (const side of [-1, 1]) {
      const col = boxed(0.55, h + 0.6, 0.9, GOLD_MAT, 0.08);
      col.position.set(side * 1.55, (h + 0.6) * 0.5, -0.55);
      archGroup.add(col);
      // Glowing brass/teal interactive hinge knob
      const hinge = new THREE.Mesh(SPHERE_GEO, TEAL_GLOW);
      hinge.scale.setScalar(0.45);
      hinge.position.set(side * 1.35, h * 0.72, 0.15);
      archGroup.add(hinge);
    }
    const lintel = boxed(4.1, 0.65, 1.2, PEARL_MAT, 0.08);
    lintel.position.set(0, h + 0.35, -0.2);
    archGroup.add(lintel);

    // Left & right slamming pearl-studded crusher doors
    const makeDoor = (dir: -1 | 1) => {
      const dg = new THREE.Group();
      const slab = boxed(1.32, h - 0.15, 0.42, PEARL_MAT, 0.08);
      slab.position.set(dir * 0.66, (h - 0.15) * 0.5, 0);
      dg.add(slab);
      for (let i = 0; i < 4; i++) {
        const pearl = new THREE.Mesh(SPHERE_GEO, GOLD_MAT);
        pearl.scale.setScalar(0.28);
        pearl.position.set(dir * 0.66, 0.8 + i * 1.2, 0.24);
        dg.add(pearl);
      }
      return dg;
    };
    this.gateLeftDoor = makeDoor(1);
    this.gateLeftDoor.position.set(-1.32, 0.05, 0);
    this.gateRightDoor = makeDoor(-1);
    this.gateRightDoor.position.set(1.32, 0.05, 0);
    archGroup.add(this.gateLeftDoor, this.gateRightDoor);

    // Warning floor glow strip
    this.gateWarnGlow = new THREE.Mesh(PLANE_GEO, basic(0xff3b30, 0.0));
    this.ownedMaterials.push(this.gateWarnGlow.material as THREE.Material);
    this.gateWarnGlow.rotation.x = -Math.PI * 0.5;
    this.gateWarnGlow.scale.set(2.9, 1.5, 1);
    this.gateWarnGlow.position.set(0, 0.06, 0);
    archGroup.add(this.gateWarnGlow);

    // Jammed visual wedge
    this.gateJamProp = new THREE.Mesh(BOX_GEO, TEAL_GLOW);
    this.gateJamProp.scale.set(0.65, 0.65, 0.65);
    this.gateJamProp.position.set(0, h * 0.68, 0.15);
    this.gateJamProp.visible = false;
    archGroup.add(this.gateJamProp);

    this.root.add(archGroup);
  }

  private buildAuditor(): void {
    const g = new THREE.Group();
    g.visible = false;

    // Floating bureaucrat angel torso (navy executive robe + gold lapels)
    const robe = new THREE.Mesh(CONE_GEO, ROBE_NAVY);
    robe.scale.set(1.45, 2.0, 1.15);
    robe.position.y = -0.2;
    const head = new THREE.Mesh(SPHERE_GEO, PEARL_MAT);
    head.scale.set(0.95, 0.95, 0.85);
    head.position.y = 1.05;
    // Stern half-moon glasses
    for (const sx of [-0.22, 0.22]) {
      const lens = new THREE.Mesh(BOX_GEO, INK_MAT);
      lens.scale.set(0.32, 0.14, 0.12);
      lens.position.set(sx, 1.08, 0.44);
      g.add(lens);
    }
    // Crooked gold halo
    const halo = new THREE.Mesh(RING_GEO, GOLD_MAT);
    halo.scale.setScalar(0.95);
    halo.rotation.set(Math.PI * 0.46, 0.12, 0.18);
    halo.position.set(0.05, 1.72, 0);
    // Wings
    for (const side of [-1, 1]) {
      const wing = boxed(1.1, 0.48, 0.14, PAPER_MAT, 0.05);
      wing.position.set(side * 1.05, 0.55, -0.35);
      wing.rotation.z = side * 0.35;
      g.add(wing);
    }
    // Clipboard
    const board = boxed(0.75, 0.95, 0.1, BRASS_MAT, 0.05);
    board.position.set(-0.92, 0.25, 0.45);
    board.rotation.z = 0.18;
    const sheet = new THREE.Mesh(BOX_GEO, PAPER_MAT);
    sheet.scale.set(0.58, 0.72, 0.12);
    sheet.position.set(-0.92, 0.25, 0.47);
    sheet.rotation.z = 0.18;
    g.add(robe, head, halo, board, sheet);

    // Giant VOID Rubber Stamp Hand
    const stamp = new THREE.Group();
    const handle = new THREE.Mesh(CYL_GEO, BRASS_MAT);
    handle.scale.set(0.45, 0.95, 0.45);
    handle.position.y = 0.5;
    const pad = boxed(1.6, 0.42, 0.95, CRIMSON_MAT, 0.08);
    stamp.add(handle, pad);
    stamp.position.set(0.95, -0.35, 0.35);
    this.auditorStampHand = stamp;
    g.add(stamp);

    // Dazed spinning stars
    const stars = new THREE.Group();
    stars.position.y = 1.95;
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(PYRAMID_GEO, GOLD_MAT);
      s.scale.setScalar(0.28);
      const a = (i / 3) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75);
      stars.add(s);
    }
    stars.visible = false;
    this.auditorDazeStars = stars;
    g.add(stars);

    // ON BREAK coffee cup + sign
    const brk = new THREE.Group();
    const cup = new THREE.Mesh(CYL_GEO, PAPER_MAT);
    cup.scale.set(0.42, 0.52, 0.42);
    cup.position.set(0.9, 0.1, 0.45);
    const sign = boxed(1.6, 0.52, 0.12, AMBER_MAT, 0.06);
    sign.position.set(0, 2.25, 0.15);
    brk.add(cup, sign);
    brk.visible = false;
    this.auditorBreakSign = brk;
    g.add(brk);

    // Chrono frost shell
    const frost = new THREE.Mesh(SPHERE_GEO, FROST_MAT);
    frost.scale.setScalar(2.6);
    frost.visible = false;
    this.auditorFrost = frost;
    g.add(frost);

    this.auditorGroup = g;
    this.root.add(g);

    // Pulsing red VOID target ring placed on the inspected construct
    this.auditorTargetRing = new THREE.Mesh(RING_GEO, CRIMSON_MAT);
    this.auditorTargetRing.visible = false;
    this.root.add(this.auditorTargetRing);
  }

  private buildArchiveSpire(): void {
    const sp = audacity.spireSpan;
    const w = toLen(sp.x2 - sp.x1);
    const h = toLen(sp.baseY - sp.roofY) + 5;
    const cx = toX((sp.x1 + sp.x2) * 0.5);
    const cy = toY((sp.baseY + sp.roofY) * 0.5) + 1.5;

    // Cut-away filing-cabinet skyscraper shell behind the climb (z = -2.9)
    const back = new THREE.Mesh(BOX_GEO, SPIRE_SHELL);
    back.scale.set(w, h, 0.6);
    back.position.set(cx, cy, -3.1);
    this.root.add(back);

    // Vertical filing cabinet bay trim & brass drawer pulls
    for (let i = 0; i < 6; i++) {
      const bx = toX(sp.x1 + 320 + i * 440);
      const pillar = new THREE.Mesh(BOX_GEO, SPIRE_TRIM);
      pillar.scale.set(0.45, h, 0.5);
      pillar.position.set(bx, cy, -2.75);
      this.root.add(pillar);
      for (let r = 0; r < 5; r++) {
        const pull = new THREE.Mesh(BOX_GEO, BRASS_MAT);
        pull.scale.set(1.4, 0.14, 0.2);
        pull.position.set(bx + 3.2, toY(sp.baseY) + 2.2 + r * 5.8, -2.65);
        this.root.add(pull);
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

      // Visible brass pressure pipe linking pedal -> diverter
      const div = tubeDiverters[i];
      if (div) {
        const x1 = toX(p.x);
        const y1 = toY(p.y) + 0.2;
        const x2 = toX(div.x);
        const y2 = toY(div.y);
        const horiz = new THREE.Mesh(CYL_GEO, BRASS_MAT);
        horiz.scale.set(0.18, Math.abs(x2 - x1), 0.18);
        horiz.rotation.z = Math.PI * 0.5;
        horiz.position.set((x1 + x2) * 0.5, y1, -0.55);
        const vert = new THREE.Mesh(CYL_GEO, BRASS_MAT);
        vert.scale.set(0.18, Math.abs(y2 - y1), 0.18);
        vert.position.set(x2, (y1 + y2) * 0.5, -0.55);
        this.root.add(horiz, vert);
      }
    }

    // 3 Pinball Stamp Bumpers
    for (const b of audacity.spireBumpers) {
      const bg = new THREE.Group();
      bg.position.set(toX(b.x), toY(b.y), 0.1);
      const disc = new THREE.Mesh(DISC_GEO, CRIMSON_MAT);
      disc.rotation.x = Math.PI * 0.5;
      disc.scale.set(toLen(b.radius * 2), 1.8, toLen(b.radius * 2));
      const rim = new THREE.Mesh(RING_GEO, TEAL_RING);
      rim.scale.setScalar(toLen(b.radius * 2.1));
      bg.add(disc, rim);
      this.bumperGroups.push(bg);
      this.root.add(bg);
    }

    // 2 Sliding Filing Drawers
    for (const d of audacity.spireDrawers) {
      const dg = new THREE.Group();
      dg.position.set(toX(d.x), toY(d.y), -0.1);
      const box = boxed(toLen(d.width), toLen(d.height), 0.9, CABINET_MAT, 0.06);
      const handle = new THREE.Mesh(BOX_GEO, BRASS_MAT);
      handle.scale.set(0.2, 0.26, 0.45);
      handle.position.set(d.dir * toLen(d.width * 0.52), 0, 0.2);
      const folders = new THREE.Mesh(BOX_GEO, PAPER_MAT);
      folders.scale.set(toLen(d.width * 0.8), 0.3, 0.65);
      folders.position.y = toLen(d.height * 0.55);
      dg.add(box, handle, folders);
      this.drawerGroups.push(dg);
      this.root.add(dg);
    }

    // 3 Golden Hook Rings (Tether targets)
    for (const ring of audacity.spireHookRings) {
      const rg = new THREE.Mesh(RING_GEO, TEAL_GLOW);
      rg.scale.setScalar(0.85);
      rg.position.set(toX(ring.x), toY(ring.y), 0);
      this.root.add(rg);
    }
  }

  private buildGravityOffice(run: AudacityRun): void {
    const o = audacity.officeSpan;
    const w = toLen(o.x2 - o.x1);
    const cx = toX((o.x1 + o.x2) * 0.5);
    const cy = toY(3720);

    // Open-plan office wall + ceiling beam behind the floors (z = -3.1)
    const wall = new THREE.Mesh(BOX_GEO, OFFICE_WALL);
    wall.scale.set(w, 16, 0.5);
    wall.position.set(cx, cy + 0.8, -3.1);
    this.root.add(wall);

    const beam = new THREE.Mesh(BOX_GEO, OFFICE_TRIM);
    beam.scale.set(w, 0.45, 0.8);
    beam.position.set(cx, toY(3640), -2.45);
    this.root.add(beam);

    // Grounded cubicle partitions placed ONLY on solid islands (never floating over void holes!)
    const solidDividers: readonly [number, number][] = [
      [6960, 3960],
      [7740, 3960],
      [8470, 3840],
      [9410, 3840],
      [9860, 3840],
    ];
    for (const [dx, floorY] of solidDividers) {
      const div = new THREE.Mesh(BOX_GEO, OFFICE_TRIM);
      div.scale.set(0.32, 3.2, 0.55);
      div.position.set(toX(dx), toY(floorY) + 1.6, -2.55);
      this.root.add(div);
    }
    // Klaxon strobes mounted cleanly below the ceiling beam inside the viewport
    for (const [kx, ky] of [
      [7050, 3700],
      [7900, 3700],
      [8965, 3655],
      [9640, 3655],
    ] as const) {
      const kMat = basic(0x40c8ff, 0.9);
      this.ownedMaterials.push(kMat);
      const klaxon = new THREE.Mesh(SPHERE_GEO, kMat);
      klaxon.scale.setScalar(0.66);
      klaxon.position.set(toX(kx), toY(ky), -1.8);
      this.klaxonLights.push(klaxon);
      this.root.add(klaxon);
    }

    // 4 Ceiling Sprinkler Rings over the cubicle holes (Tether anchor cues)
    for (const ring of audacity.sprinklerRings) {
      const m = new THREE.Mesh(RING_GEO, TEAL_GLOW);
      m.scale.setScalar(0.78);
      m.position.set(toX(ring.x), toY(ring.y), 0);
      this.root.add(m);
    }

    // Gravity Breaker Box on brass pedestal at x = 8895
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
    const rod = new THREE.Mesh(BOX_GEO, CRIMSON_MAT);
    rod.scale.set(0.16, 0.82, 0.16);
    rod.position.y = 0.35;
    const knob = new THREE.Mesh(SPHERE_GEO, GOLD_MAT);
    knob.scale.setScalar(0.32);
    knob.position.y = 0.76;
    lever.add(rod, knob);
    this.breakerLever = lever;
    bg.add(stand, panel, glow, lever);
    this.root.add(bg);

    // 12 dynamic office furniture meshes bound to Matter bodies
    for (const f of run.furniture) {
      const fg = new THREE.Group();
      const fw = toLen(f.def.width);
      const fh = toLen(f.def.height);
      if (f.def.kind === 'desk') {
        const top = boxed(fw, fh * 0.32, 0.9, DESK_WOOD, 0.06);
        top.position.y = fh * 0.34;
        for (const sx of [-fw * 0.38, fw * 0.38]) {
          const leg = boxed(0.18, fh * 0.72, 0.72, BRASS_DARK, 0.04);
          leg.position.set(sx, -fh * 0.14, 0);
          fg.add(leg);
        }
        const monitor = boxed(0.45, 0.36, 0.14, OFFICE_TRIM, 0.04);
        monitor.position.set(0.1, fh * 0.65, 0);
        fg.add(top, monitor);
      } else if (f.def.kind === 'cooler') {
        const base = boxed(fw, fh * 0.56, 0.75, COPIER_MAT, 0.06);
        base.position.y = -fh * 0.22;
        const jug = new THREE.Mesh(CYL_GEO, COOLER_WATER);
        jug.scale.set(fw * 0.78, fh * 0.48, fw * 0.78);
        jug.position.y = fh * 0.28;
        fg.add(base, jug);
      } else if (f.def.kind === 'cabinet') {
        const body = boxed(fw, fh, 0.82, CABINET_MAT, 0.06);
        fg.add(body);
        for (const sy of [-0.25, 0.15]) {
          const hnd = new THREE.Mesh(BOX_GEO, BRASS_MAT);
          hnd.scale.set(fw * 0.45, 0.09, 0.12);
          hnd.position.set(0, sy, 0.44);
          fg.add(hnd);
        }
      } else {
        // Photocopier
        const body = boxed(fw, fh, 0.92, COPIER_MAT, 0.06);
        const lid = boxed(fw * 0.96, 0.16, 0.88, TEAL_GLOW, 0.04);
        lid.position.y = fh * 0.56;
        fg.add(body, lid);
      }
      const frost = new THREE.Mesh(BOX_GEO, FROST_MAT);
      frost.scale.set(fw + 0.28, fh + 0.28, 1.15);
      frost.visible = false;
      fg.add(frost);
      this.furnitureGroups.push({ group: fg, frost });
      this.root.add(fg);
    }
  }

  private buildNervousSun(): void {
    const sg = new THREE.Group();
    sg.position.set(toX(audacity.sunPerches[0].x), toY(audacity.sunPerches[0].y), -1.4);

    // Glowing core disc
    const disc = new THREE.Mesh(SPHERE_GEO, SUN_BODY_MAT);
    disc.scale.set(4.2, 4.2, 1.2);
    sg.add(disc);

    // 14 rotating cartoon rays
    const rays = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const ray = new THREE.Mesh(CONE_GEO, SUN_RAY_MAT);
      ray.scale.set(0.55, 1.25, 0.2);
      ray.position.set(Math.cos(a) * 2.55, Math.sin(a) * 2.55, -0.15);
      ray.rotation.z = a - Math.PI * 0.5;
      rays.add(ray);
    }
    this.sunRays = rays;
    sg.add(rays);

    // Calm / Nervous face
    const calm = new THREE.Group();
    for (const sx of [-0.62, 0.62]) {
      const eye = new THREE.Mesh(SPHERE_GEO, INK_MAT);
      eye.scale.set(0.28, 0.36, 0.1);
      eye.position.set(sx, 0.32, 0.66);
      calm.add(eye);
    }
    const mouth = new THREE.Mesh(BOX_GEO, INK_MAT);
    mouth.scale.set(0.65, 0.12, 0.1);
    mouth.position.set(0, -0.42, 0.66);
    calm.add(mouth);
    this.sunCalmFace = calm;
    sg.add(calm);

    // Panic face (wide O-mouth + sweat drops!)
    const panic = new THREE.Group();
    for (const sx of [-0.65, 0.65]) {
      const white = new THREE.Mesh(SPHERE_GEO, PAPER_MAT);
      white.scale.set(0.48, 0.55, 0.1);
      white.position.set(sx, 0.38, 0.65);
      const pupil = new THREE.Mesh(SPHERE_GEO, INK_MAT);
      pupil.scale.set(0.18, 0.22, 0.12);
      pupil.position.set(sx - 0.08, 0.36, 0.72);
      panic.add(white, pupil);
    }
    const oMouth = new THREE.Mesh(RING_GEO, INK_MAT);
    oMouth.scale.set(0.52, 0.66, 0.2);
    oMouth.position.set(0, -0.48, 0.68);
    const sweat = new THREE.Mesh(CONE_GEO, COOLER_WATER);
    sweat.scale.set(0.32, 0.58, 0.15);
    sweat.position.set(1.45, 0.95, 0.72);
    panic.add(oMouth, sweat);
    panic.visible = false;
    this.sunPanicFace = panic;
    sg.add(panic);

    // Dazed face (X eyes)
    const dazed = new THREE.Group();
    for (const sx of [-0.62, 0.62]) {
      for (const rot of [0.75, -0.75]) {
        const bar = new THREE.Mesh(BOX_GEO, INK_MAT);
        bar.scale.set(0.48, 0.12, 0.1);
        bar.position.set(sx, 0.32, 0.68);
        bar.rotation.z = rot;
        dazed.add(bar);
      }
    }
    dazed.visible = false;
    this.sunDazedFace = dazed;
    sg.add(dazed);

    // Embarrassed blush cheeks (Gust cloud-clear pin!)
    const blush = new THREE.Group();
    for (const sx of [-1.05, 1.05]) {
      const cheek = new THREE.Mesh(SPHERE_GEO, SUN_BLUSH_MAT);
      cheek.scale.set(0.58, 0.32, 0.1);
      cheek.position.set(sx, -0.15, 0.68);
      blush.add(cheek);
    }
    blush.visible = false;
    this.sunBlush = blush;
    sg.add(blush);

    // Chrono frost & Tether golden lasso rings
    const frost = new THREE.Mesh(SPHERE_GEO, FROST_MAT);
    frost.scale.set(4.8, 4.8, 1.6);
    frost.visible = false;
    this.sunFrost = frost;
    sg.add(frost);

    const lasso = new THREE.Mesh(RING_GEO, TEAL_RING);
    lasso.scale.setScalar(4.6);
    lasso.visible = false;
    this.sunLasso = lasso;
    sg.add(lasso);

    // Puffy Shyness Cloud in front of the Sun
    const cloud = new THREE.Group();
    cloud.position.set(-0.35, -0.1, 1.05);
    const puffs: readonly [number, number, number][] = [
      [-1.3, -0.2, 1.6],
      [0, 0.25, 2.05],
      [1.35, -0.15, 1.65],
      [-0.6, 0.75, 1.35],
      [0.75, 0.65, 1.4],
    ];
    for (const [px, py, sc] of puffs) {
      const puff = new THREE.Mesh(SPHERE_GEO, CLOUD_MAT);
      puff.scale.set(sc, sc * 0.82, sc * 0.65);
      puff.position.set(px, py, 0);
      cloud.add(puff);
    }
    // Subtle teal glow ring so players immediately recognize the Gust-able Shyness Cloud!
    const cloudCue = new THREE.Mesh(THIN_RING_GEO, TEAL_RING);
    cloudCue.scale.set(4.2, 2.7, 1);
    cloudCue.position.z = 0.55;
    cloud.add(cloudCue);
    this.sunCloud = cloud;
    sg.add(cloud);

    this.sunGroup = sg;
    this.root.add(sg);

    // 4 Holographic Light-Bridges
    for (const b of audacity.lightBridges) {
      const { mat, uniforms } = makeLightBridgeMat();
      this.ownedMaterials.push(mat);
      const dx = toX(b.x2) - toX(b.x1);
      const dy = toY(b.y2) - toY(b.y1);
      const len = Math.hypot(dx, dy) + 0.35;
      const angle = Math.atan2(dy, dx);
      const bg = new THREE.Group();
      bg.position.set((toX(b.x1) + toX(b.x2)) * 0.5, (toY(b.y1) + toY(b.y2)) * 0.5 - 0.14, 0);
      bg.rotation.z = angle;
      const deck = new THREE.Mesh(BOX_GEO, mat);
      deck.scale.set(len, 0.36, 1.35);
      bg.add(deck);
      this.bridgeEntries.push({ group: bg, uniforms, mat });
      this.root.add(bg);
    }
  }

  private buildReturnVoids(): void {
    for (const v of audacity.voids) {
      const w = toLen(v.x2 - v.x1);
      const cx = toX((v.x1 + v.x2) * 0.5);
      const topY = toY(v.deckY);

      // Deep open sky window showing the miniature 5-mountain campaign diorama far below!
      const win = new THREE.Mesh(PLANE_GEO, VOID_SKY_MAT);
      win.scale.set(w + 0.3, 12, 1);
      win.position.set(cx, topY - 5.9, -0.55);
      this.root.add(win);

      // Pulsing amber-red warning edge markers flanking the cloud hole
      for (const sx of [toX(v.x1) - 0.14, toX(v.x2) + 0.14]) {
        const edge = new THREE.Mesh(BOX_GEO, AMBER_MAT);
        edge.scale.set(0.28, 0.32, 1.45);
        edge.position.set(sx, topY - 0.08, 0.05);
        this.root.add(edge);
      }

      // Miniature 5-mountain diorama clearly framed inside the open sky void window (Sunny, Blunder, Wipeout, Sizzle, Mirage)
      const dioY = topY - 4.85;
      const horizon = new THREE.Mesh(PLANE_GEO, basic(0xffe7b8, 0.55));
      this.ownedMaterials.push(horizon.material as THREE.Material);
      horizon.scale.set(w + 0.2, 1.35, 1);
      horizon.position.set(cx, dioY + 0.5, -0.5);
      this.root.add(horizon);
      const miniSpecs: readonly [number, number, number, number][] = [
        [-0.36, 1.05, 0x4db854, 0.95], // Sunny Foothills
        [-0.18, 1.4, 0x267848, 1.05], // Mt. Blunder
        [0.0, 1.65, 0xf2f8ff, 1.15], // Mt. Wipeout
        [0.18, 1.45, 0x733834, 1.1], // Mt. Sizzle
        [0.36, 1.3, 0xe8b94c, 1.05], // Mt. Mirage pyramid
      ];
      for (const [frac, mh, col, mw] of miniSpecs) {
        const mat = basic(col, 0.96);
        this.ownedMaterials.push(mat);
        const peak = new THREE.Mesh(frac > 0.3 ? PYRAMID_GEO : CONE_GEO, mat);
        peak.scale.set(mw, mh, 0.35);
        peak.position.set(cx + frac * w, dioY + mh * 0.45, -0.42);
        this.root.add(peak);
      }

      // Drifting white cloud wisps rushing upward across the abyss
      for (let i = 0; i < 2; i++) {
        const wisp = new THREE.Mesh(BOX_GEO, CLOUD_MAT);
        wisp.scale.set(1.1, 0.2, 0.12);
        const bx = cx + (i === 0 ? -w * 0.22 : w * 0.22);
        const by = topY - 2.2 - i * 1.9;
        wisp.position.set(bx, by, -0.35);
        this.voidWisps.push({ mesh: wisp, baseX: bx, baseY: by, phase: v.id * 1.7 + i * 3.1 });
        this.root.add(wisp);
      }

      // Void #1 gleaming Lost & Found coin lure
      if (v.lureCoin) {
        const cg = new THREE.Group();
        cg.position.set(toX(v.lureCoin.x), toY(v.lureCoin.y), 0.1);
        const coin = new THREE.Mesh(DISC_GEO, GOLD_MAT);
        coin.rotation.x = Math.PI * 0.5;
        coin.scale.set(0.85, 0.85, 0.85);
        const glint = new THREE.Mesh(THIN_RING_GEO, TEAL_RING);
        glint.scale.setScalar(1.05);
        cg.add(coin, glint);
        this.voidCoin = cg;
        this.root.add(cg);
      }
    }
  }

  private buildRequisitionDesks(): void {
    for (const desk of audacity.requisitionDesks) {
      const dg = new THREE.Group();
      dg.position.set(toX(desk.x), toY(desk.y), -0.65);

      const counter = boxed(2.3, 1.35, 1.1, MARBLE_LIGHT, 0.08);
      counter.position.y = 0.68;
      const top = boxed(2.55, 0.22, 1.25, BRASS_MAT, 0.06);
      top.position.y = 1.42;
      const holo = new THREE.Mesh(SPHERE_GEO, TEAL_GLOW);
      holo.scale.set(0.7, 0.7, 0.7);
      holo.position.y = 2.25;
      const ring = new THREE.Mesh(RING_GEO, TEAL_RING);
      ring.scale.setScalar(1.35);
      ring.position.y = 2.25;
      this.deskRings.push(ring);
      dg.add(counter, top, holo, ring);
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

  update(sim: Sim, title = false): void {
    const run = sim.audacity;
    if (!run || title) {
      if (this.built && !run) this.clear();
      this.root.visible = false;
      return;
    }
    if (!this.built) this.build(run);
    this.root.visible = true;
    this.time = sim.now * 0.001;
    const t = this.time;

    // 1) Act 1 Walkway chevrons + wobbling cardboard cutouts
    const w = audacity.walkway;
    const wLen = toLen(w.x2 - w.x1);
    const wStart = toX(w.x1);
    const scroll = (t * 2.1) % 1;
    for (let i = 0; i < this.treadChevrons.length; i++) {
      const frac = ((i / this.treadChevrons.length) - scroll + 1) % 1;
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

    // 2) Pearly Gates animation
    const gate = run.gates;
    const shudder = gate.state === 'telegraph' ? Math.sin(t * 42) * 0.08 * gate.telegraphProgress : 0;
    const openOffset = gate.doorOpen * 1.12;
    if (this.gateLeftDoor) this.gateLeftDoor.position.x = -1.32 - openOffset + shudder;
    if (this.gateRightDoor) this.gateRightDoor.position.x = 1.32 + openOffset - shudder;
    if (this.gateWarnGlow) {
      const mat = this.gateWarnGlow.material as THREE.MeshBasicMaterial;
      mat.opacity =
        gate.state === 'telegraph'
          ? 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 24))
          : gate.state === 'closed'
            ? 0.6
            : 0;
    }
    if (this.gateJamProp) {
      this.gateJamProp.visible = gate.state === 'jammed';
      this.gateJamProp.rotation.y = t * 2.4;
    }

    // 3) The Auditor
    const aud = run.auditor;
    if (this.auditorGroup) {
      this.auditorGroup.visible = aud.mode !== 'hidden';
      this.auditorGroup.position.set(toX(aud.x), toY(aud.y), 0.35);
      this.auditorGroup.rotation.z =
        aud.mode === 'dazed' ? Math.sin(t * 14) * 0.28 : Math.sin(t * 2.5) * 0.06;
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
      if (this.auditorBreakSign) {
        this.auditorBreakSign.visible = aud.mode === 'onBreak';
      }
      if (this.auditorFrost) {
        this.auditorFrost.visible = aud.frozen;
      }
    }
    if (this.auditorTargetRing) {
      const showRing = aud.mode === 'inspect' && aud.inspectTarget !== null;
      this.auditorTargetRing.visible = showRing;
      if (showRing && aud.inspectTarget) {
        this.auditorTargetRing.position.set(toX(aud.inspectTarget.x), toY(aud.inspectTarget.y), 0.45);
        const pulse = 1.65 - aud.inspectProgress * 0.75;
        this.auditorTargetRing.scale.setScalar(pulse);
        this.auditorTargetRing.rotation.z = t * 5.0;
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
    for (let i = 0; i < this.klaxonLights.length; i++) {
      const mat = this.klaxonLights[i].material as THREE.MeshBasicMaterial;
      if (o.phase === 'warnOn') {
        const blink = Math.sin(t * 26 + i) > 0;
        mat.color.setHex(blink ? 0xff2b22 : 0x551111);
      } else if (o.phase === 'warnOff') {
        const blink = Math.sin(t * 20 + i) > 0;
        mat.color.setHex(blink ? 0xffb824 : 0x5c3e08);
      } else if (o.phase === 'off') {
        mat.color.setHex(0x46f0ff);
      } else {
        mat.color.setHex(0x5288a8);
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
      entry.group.position.set(toX(f.body.position.x), toY(f.body.position.y), -0.32);
      entry.group.rotation.z = -f.body.angle;
      entry.frost.visible = f.frozen;
    }

    // 6) Nervous Sun Boss & Light-Bridges
    const s = run.sun;
    if (this.sunGroup) {
      // Hide near-plane Sun boss once the summit win celebration hands over to the giant SunView!
      this.sunGroup.visible = !sim.won;
      this.sunGroup.position.set(toX(s.x), toY(s.y), -1.4);
      const scale = s.mode === 'flinch' ? 1 + 0.08 * Math.sin(t * 36) : 1;
      this.sunGroup.scale.setScalar(scale);
      if (this.sunRays) this.sunRays.rotation.z = t * (s.mode === 'flee' ? 4.5 : s.frozen ? 0 : 0.9);

      const isDazed = s.mode === 'pinned' && s.pinKind === 'boulder';
      const isPanic = s.mode === 'flinch' || s.mode === 'flee' || s.mode === 'hiding' || (s.mode === 'pinned' && !isDazed);
      if (this.sunCalmFace) this.sunCalmFace.visible = !isPanic && !isDazed;
      if (this.sunPanicFace) this.sunPanicFace.visible = isPanic;
      if (this.sunDazedFace) this.sunDazedFace.visible = isDazed;
      if (this.sunBlush) this.sunBlush.visible = s.mode === 'pinned' && s.pinKind === 'gust';
      if (this.sunFrost) this.sunFrost.visible = s.frozen || (s.mode === 'pinned' && s.pinKind === 'chrono');
      if (this.sunLasso) {
        this.sunLasso.visible = s.mode === 'pinned' && s.pinKind === 'tether';
        this.sunLasso.rotation.z = t * 4.0;
      }
      if (this.sunCloud) {
        this.sunCloud.visible = s.cloudIntegrity > 0.05;
        this.sunCloud.scale.setScalar(Math.max(0.01, s.cloudIntegrity));
        this.sunCloud.position.x = -0.35 + Math.sin(t * 2.2) * 0.14;
      }
    }

    for (let i = 0; i < this.bridgeEntries.length; i++) {
      const b = run.bridges[i];
      const entry = this.bridgeEntries[i];
      entry.uniforms.uTime.value = t;
      if (b.state === 'retracted') {
        entry.group.visible = false;
      } else {
        entry.group.visible = true;
        entry.uniforms.uAlpha.value = b.locked ? 0.96 : 0.84;
        entry.uniforms.uFlicker.value = b.state === 'flicker' ? 1 : 0;
      }
    }

    // 7) Return-to-Sender Void rushing wisps
    for (const wisp of this.voidWisps) {
      wisp.mesh.position.x = wisp.baseX + Math.sin(t * 1.4 + wisp.phase) * 0.8;
      wisp.mesh.position.y = wisp.baseY + ((t * 1.8 + wisp.phase) % 2.4) - 1.2;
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
      m.scale.set(d.kind === 'paper' ? sz * 1.6 : sz, d.kind === 'paper' ? sz * 1.1 : sz, d.kind === 'paper' ? 0.04 : sz);
    }
  }
}

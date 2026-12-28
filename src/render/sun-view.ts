import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Atmosphere } from './atmosphere';
import type { SummitTargetKind } from '../sim/campaigns';
import type { CustomSkyFx } from '../sim/custom-theme-contract';
import { toX, toY } from './coords';
import { summitContactOffset } from './gary-animation';
import type { Sim, SunBoopStyle } from '../sim/sim';

/** How far back the sun hangs: behind the clouds (so they can drift across it), in front of the far mountains. */
const SUN_Z = -200;
const RAY_COUNT = 14;
/** Shared expanding shockwave ring for a Giant Sun boop (local radius relative to the sun disc). */
// Shared module-level geometries for the boop shockwave ring and expressive summit cartoon sun face.
const BOOP_RING_GEO = new THREE.RingGeometry(0.95, 1.18, 48);
const EYE_ARC_GEO = new THREE.RingGeometry(0.11, 0.165, 18, 1, 0.25, Math.PI - 0.5);
const SMILE_ARC_GEO = new THREE.RingGeometry(0.24, 0.305, 22, 1, Math.PI + 0.32, Math.PI - 0.64);
const CHEEK_GEO = new THREE.CircleGeometry(0.11, 14);
const WINCE_BAR_GEO = new THREE.PlaneGeometry(0.2, 0.055);
const O_MOUTH_GEO = new THREE.RingGeometry(0.065, 0.125, 18);
const SHADE_LENS_GEO = new THREE.PlaneGeometry(0.42, 0.24);
const SHADE_BRIDGE_GEO = new THREE.PlaneGeometry(0.18, 0.055);
const SHADE_SHINE_GEO = new THREE.PlaneGeometry(0.065, 0.19);

/** Glow rings around the disc: size (× sun radius), opacity, and how far up the climb they've fully faded in. */
const RINGS = [
  { size: 1.22, opacity: 0.34, fullAt: 0 },
  { size: 1.55, opacity: 0.2, fullAt: 0.45 },
  { size: 2.0, opacity: 0.12, fullAt: 0.75 },
];

function basic(color: number, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    depthWrite: false,
    fog: false,
  });
}

let cachedGlowTex: THREE.CanvasTexture | null = null;
let cachedSunbeamTex: THREE.CanvasTexture | null = null;

/** Soft round glow: white in the middle fading to nothing, tinted by the material colour. */
function glowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedGlowTex) return cachedGlowTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTex = tex;
  return tex;
}

/** Cached vertical + horizontal soft-falloff texture for diagonal golden-hour sunbeams. */
function sunbeamTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSunbeamTex) return cachedSunbeamTex;
  const w = 64;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  // Vertical falloff: soft near the sun disc, brightest along upper-mid shaft, fading cleanly to 0 at bottom.
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, 'rgba(255,255,255,0)');
  vGrad.addColorStop(0.12, 'rgba(255,255,255,0.85)');
  vGrad.addColorStop(0.55, 'rgba(255,255,255,0.38)');
  vGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);
  // Horizontal edge feathering so each quad has smooth atmospheric edges.
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.28, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.72, 'rgba(255,255,255,1)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSunbeamTex = tex;
  return tex;
}

/** Single merged BufferGeometry of 3 tapered diagonal god-ray quads radiating down-left from the sun disc. */
function sunbeamsGeometry(): THREE.BufferGeometry {
  const specs = [
    { angle: -2.28, start: 0.75, len: 7.0, wTop: 0.52, wBot: 1.85 },
    { angle: -2.04, start: 0.85, len: 6.1, wTop: 0.42, wBot: 1.55 },
    { angle: -2.52, start: 0.9, len: 5.6, wTop: 0.36, wBot: 1.32 },
  ] as const;
  const quads: THREE.BufferGeometry[] = [];
  for (const s of specs) {
    const dx = Math.cos(s.angle);
    const dy = Math.sin(s.angle);
    const px = -dy;
    const py = dx;
    const x0 = dx * s.start;
    const y0 = dy * s.start;
    const x1 = dx * (s.start + s.len);
    const y1 = dy * (s.start + s.len);
    const tlX = x0 - px * s.wTop * 0.5;
    const tlY = y0 - py * s.wTop * 0.5;
    const trX = x0 + px * s.wTop * 0.5;
    const trY = y0 + py * s.wTop * 0.5;
    const blX = x1 - px * s.wBot * 0.5;
    const blY = y1 - py * s.wBot * 0.5;
    const brX = x1 + px * s.wBot * 0.5;
    const brY = y1 + py * s.wBot * 0.5;

    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [tlX, tlY, 0, blX, blY, 0, brX, brY, 0, tlX, tlY, 0, brX, brY, 0, trX, trY, 0],
        3,
      ),
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1], 2));
    quads.push(g);
  }
  const merged = mergeGeometries(quads, false)!;
  for (const g of quads) g.dispose();
  return merged;
}

/** A starburst of thin cartoon rays between radius 1.15 and 2.7 (× sun radius). */
function raysGeometry() {
  const v: number[] = [];
  for (let i = 0; i < RAY_COUNT; i++) {
    const a = (i / RAY_COUNT) * Math.PI * 2;
    const long = i % 2 === 0 ? 2.7 : 2.15;
    const w = 0.09;
    v.push(
      Math.cos(a - w) * 1.15, Math.sin(a - w) * 1.15, 0,
      Math.cos(a) * long, Math.sin(a) * long, 0,
      Math.cos(a + w) * 1.15, Math.sin(a + w) * 1.15, 0,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}

/**
 * The sun, Gary's destination. It's so far away that it doesn't scroll with the mountain: it keeps its place on
 * screen (high on the upper right, ahead of you) and grows, warms and gathers glow rings as you climb, until on
 * the summit it's huge and right above Gary.
 */
export class SunView {
  readonly group = new THREE.Group();
  private core: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private highlight: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private rays: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private sunbeams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private sunBoopRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private boopRingMat: THREE.MeshBasicMaterial;
  private sunFace = new THREE.Group();
  private happyFace = new THREE.Group();
  private winceFace = new THREE.Group();
  private watchFace = new THREE.Group();
  private eyes: THREE.Mesh[];
  private pupils: THREE.Mesh[];
  private watchMouth: THREE.Mesh;
  private eyeWhiteMat: THREE.MeshBasicMaterial;
  private bloodMoonRing = new THREE.Color(0xc83838);
  private shades = new THREE.Group();
  private faceInkMat: THREE.MeshBasicMaterial;
  private cheekMat: THREE.MeshBasicMaterial;
  private shadesMat: THREE.MeshBasicMaterial;
  private shadesShineMat: THREE.MeshBasicMaterial;
  private discGeo: THREE.CircleGeometry;
  private quality: 'low' | 'medium' | 'high' = 'high';
  private reducedMotion = false;
  private targetKind: SummitTargetKind = 'sun';
  private summitMode = false;
  private boopDone = false;
  private boopActive = false;
  private boopStartT: number | null = null;
  private boopStyle: SunBoopStyle | null = null;
  private shadesOn = false;
  private shadesDrop = 0;
  private faceFade = 0;
  private winceRemaining = 0;
  private raySpinAngle = 0;
  private raySpinBoost = 0;
  private lastUpdateT: number | null = null;
  private boopFlash = new THREE.Color(0xfffbe0);
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -SUN_Z);
  private ndc = new THREE.Vector2();
  private hit = new THREE.Vector3();
  private forward = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private white = new THREE.Color(0xffffff);
  private projectedGary = new THREE.Vector3();
  private projectedContact = new THREE.Vector3();
  private screenX = 0;
  private screenY = 0;
  private framingReady = false;
  private contactWorldX = 0;
  private contactWorldY = 0;
  private hasContactPoint = false;

  constructor(scene: THREE.Scene) {
    const disc = new THREE.CircleGeometry(1, 48);
    this.discGeo = disc;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), basic(0xffffff, 0.5));
    this.halo.name = 'sunHalo';
    const glowTex = glowTexture();
    if (glowTex) this.halo.material.map = glowTex;
    // Sun disc, halo & rays sit between Panorama layer 0 (-22) and layers 1-2 (-19, -16) so the sun sets
    // naturally behind closer mountain ridges, while additive sunbeams (-11) wash across the valleys!
    this.halo.renderOrder = -21;
    this.halo.position.z = -0.5;

    const beamTex = sunbeamTexture();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      ...(beamTex ? { map: beamTex } : {}),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.sunbeams = new THREE.Mesh(sunbeamsGeometry(), beamMat);
    this.sunbeams.name = 'sunbeams';
    this.sunbeams.renderOrder = -11;
    this.sunbeams.position.z = -0.55;
    this.sunbeams.visible = false;

    this.rays = new THREE.Mesh(raysGeometry(), basic(0xffffff, 0.3));
    this.rays.renderOrder = -21;
    this.rays.position.z = -0.45;
    this.boopRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.sunBoopRing = new THREE.Mesh(BOOP_RING_GEO, this.boopRingMat);
    this.sunBoopRing.name = 'sunBoopRing';
    this.sunBoopRing.visible = false;
    this.sunBoopRing.renderOrder = -7;
    this.sunBoopRing.position.z = -0.22;
    this.group.add(this.sunbeams, this.halo, this.rays, this.sunBoopRing);
    RINGS.forEach((r, i) => {
      // Hollow annuli tucked cleanly behind the opaque core (r = 1) so the giant summit sun never overdraws 3 extra full discs.
      const inner = Math.min(0.95, 0.96 / r.size);
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, 1, 48), basic(0xffffff, r.opacity));
      ring.scale.setScalar(r.size);
      ring.renderOrder = -21;
      ring.position.z = -0.1 * (i + 1);
      this.rings.push(ring);
      this.group.add(ring);
    });
    this.core = new THREE.Mesh(disc, basic(0xffffff));
    this.core.name = 'sunCore';
    // The disc hides the inner part of the rings behind it.
    this.core.material.depthWrite = true;
    this.core.renderOrder = -20;
    this.highlight = new THREE.Mesh(disc, basic(0xffffff, 0.55));
    this.highlight.scale.setScalar(0.8);
    this.highlight.position.set(-0.05, 0.05, 0.05);
    this.highlight.renderOrder = -20;
    this.group.add(this.core, this.highlight);

    // Expressive cartoon summit face: fades in cleanly once Gary reaches the summit!
    this.faceInkMat = basic(0x4a2414, 0);
    this.cheekMat = basic(0xff7e5f, 0);
    this.shadesMat = basic(0x1b1e30, 0);
    this.shadesShineMat = basic(0xffffff, 0);

    const makePart = (geo: THREE.BufferGeometry, mat: THREE.MeshBasicMaterial, x: number, y: number, z = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.z = rz;
      m.renderOrder = 0;
      return m;
    };

    // Happy face: beaming ^ ^ eyes, rosy cheeks, warm grin.
    this.happyFace.name = 'sunHappyFace';
    this.happyFace.add(
      makePart(EYE_ARC_GEO, this.faceInkMat, -0.32, 0.06),
      makePart(EYE_ARC_GEO, this.faceInkMat, 0.32, 0.06),
      makePart(SMILE_ARC_GEO, this.faceInkMat, 0, -0.02),
      makePart(CHEEK_GEO, this.cheekMat, -0.52, -0.1),
      makePart(CHEEK_GEO, this.cheekMat, 0.52, -0.1),
    );

    this.watchFace.name = 'sunWatchFace';
    this.watchFace.visible = false;
    this.eyeWhiteMat = basic(0xffefc4, 0);
    this.eyes = [-0.31, 0.31].map((x) => makePart(CHEEK_GEO, this.eyeWhiteMat, x, 0.10));
    this.pupils = [-0.31, 0.31].map((x) => makePart(CHEEK_GEO, this.faceInkMat, x, 0.10, 0.014));
    this.watchMouth = makePart(SMILE_ARC_GEO, this.faceInkMat, 0, -0.10);
    this.watchFace.add(...this.eyes, ...this.pupils, this.watchMouth);

    // Wince face: comical > < squints + tiny surprised 'o' mouth when bonked by a boulder.
    this.winceFace.name = 'sunWinceFace';
    this.winceFace.visible = false;
    this.winceFace.add(
      makePart(WINCE_BAR_GEO, this.faceInkMat, -0.32, 0.14, 0, -0.42),
      makePart(WINCE_BAR_GEO, this.faceInkMat, -0.32, 0.04, 0, 0.42),
      makePart(WINCE_BAR_GEO, this.faceInkMat, 0.32, 0.14, 0, 0.42),
      makePart(WINCE_BAR_GEO, this.faceInkMat, 0.32, 0.04, 0, -0.42),
      makePart(O_MOUTH_GEO, this.faceInkMat, 0, -0.22),
    );

    // Cool cartoon sunglasses dropping in smoothly on Cosmic Dunk / 3x Super-Boop!
    this.shades.name = 'sunShades';
    this.shades.visible = false;
    this.shades.add(
      makePart(SHADE_LENS_GEO, this.shadesMat, -0.31, 0, 0.01),
      makePart(SHADE_LENS_GEO, this.shadesMat, 0.31, 0, 0.01),
      makePart(SHADE_BRIDGE_GEO, this.shadesMat, 0, 0.06, 0.01),
      makePart(SHADE_SHINE_GEO, this.shadesShineMat, -0.38, 0, 0.02, -0.42),
      makePart(SHADE_SHINE_GEO, this.shadesShineMat, 0.24, 0, 0.02, -0.42),
    );

    this.sunFace.name = 'sunFace';
    this.sunFace.position.z = 0.08;
    this.sunFace.visible = false;
    this.sunFace.add(this.happyFace, this.watchFace, this.winceFace, this.shades);
    this.group.add(this.sunFace);
    scene.add(this.group);
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.quality = quality;
    if (quality === 'low') {
      this.sunbeams.visible = false;
      this.sunBoopRing.visible = false;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  private reduceFlashes = false;

  setReduceFlashes(enabled: boolean) {
    this.reduceFlashes = enabled;
  }

  /** Typed hook for campaign summit targets (e.g. the future Night Shift Moon). Sun art stays unchanged today. */
  setTargetKind(kind: SummitTargetKind): void {
    if (this.targetKind === kind) return;
    this.targetKind = kind;
    this.clearReaction();
  }

  /** Toggle the playful summit invitation glow and expressive sun face while Gary is in the victory lap. */
  setSummitMode(active: boolean) {
    const wasActive = this.summitMode;
    this.summitMode = active && this.targetKind === 'sun' && this.group.visible;
    if (!this.summitMode && (wasActive || this.boopActive)) this.clearReaction();
  }

  private clearReaction() {
    this.boopDone = false;
    this.boopActive = false;
    this.boopStartT = null;
    this.boopStyle = null;
    this.shadesOn = false;
    this.shadesDrop = 0;
    this.faceFade = 0;
    this.winceRemaining = 0;
    this.raySpinBoost = 0;
    this.framingReady = false;
    this.hasContactPoint = false;
    this.sunFace.visible = false;
    this.shades.visible = false;
    this.watchFace.visible = false;
    this.winceFace.visible = false;
    this.sunBoopRing.visible = false;
    this.boopRingMat.opacity = 0;
  }

  /** Trigger the Giant Sun's elastic squash-stretch flinch, expression change, color flash, and expanding shockwave ring. */
  triggerBoop(style: SunBoopStyle, count = 1, contactX?: number, contactY?: number) {
    if (this.targetKind !== 'sun' || !this.group.visible) return;
    // If two contacts share a frame, keep the personal finisher as the sun's main reaction.
    if (style === 'sunBonk' && this.boopActive && this.boopStyle !== 'sunBonk' &&
        (this.boopStartT === null || (this.lastUpdateT ?? 0) - this.boopStartT < 0.24)) return;
    this.boopActive = true;
    this.boopStartT = null;
    this.boopStyle = style;
    // Only pin sun framing to Gary's own contacts; stray boulder bonks recoil via joltX without pulling the sun away.
    const isPersonalContact = style !== 'sunBonk' && contactX !== undefined && contactY !== undefined;
    this.hasContactPoint = isPersonalContact;
    if (isPersonalContact) {
      this.contactWorldX = contactX;
      this.contactWorldY = contactY;
    }
    if (style !== 'sunBonk') this.boopDone = true;
    if (style === 'cosmicDunk' || style === 'superBoop') {
      this.shadesOn = true;
    }
    if (style === 'sunBonk') {
      this.winceRemaining = 0.85;
      this.raySpinBoost = -4.5;
    } else if (style === 'superBoop') {
      this.raySpinBoost = 4.2;
    } else {
      this.raySpinBoost = 1.6 + Math.min(2, count) * 0.9;
    }
    this.boopFlash.setHex(
      style === 'sunBonk' ? 0xffd08a : style === 'superBoop' ? 0xffffff : 0xfffbe0,
    );
    this.boopRingMat.color.setHex(
      style === 'sunBonk'
        ? 0xffd08a
        : style === 'superBoop'
          ? 0xffffff
          : style === 'cosmicDunk'
            ? 0xfff2a8
            : 0xffe46b,
    );
  }

  /** Hide the far-sky sun disc (used during Mt. Audacity Act 4 so only the near-plane Nervous Sun is on screen). */
  setHidden(hidden: boolean) {
    if (hidden && this.group.visible) this.setSummitMode(false);
    this.group.visible = !hidden;
  }

  /** Reset summit mode and boop reaction cleanly when the simulation changes. */
  reset() {
    this.group.visible = true;
    this.summitMode = false;
    this.clearReaction();
    this.raySpinAngle = 0;
    this.lastUpdateT = null;
    this.group.scale.setScalar(1);
    this.group.position.set(0, 0, 0);
  }

  /** Call after the camera has moved this frame. */
  update(camera: THREE.PerspectiveCamera, atmo: Atmosphere, t: number, skyFx?: CustomSkyFx, summit?: Sim) {
    const { clamp, smoothstep, lerp } = THREE.MathUtils;
    const dt = this.lastUpdateT === null ? 1 / 60 : clamp(t - this.lastUpdateT, 0, 0.1);
    this.lastUpdateT = t;
    camera.updateMatrixWorld();
    this.ndc.set(atmo.sun.x, atmo.sun.y);
    const fresh = this.boopActive && this.boopStartT === null;
    if (fresh) this.boopStartT = t;
    const boopAge = this.boopActive && this.boopStartT !== null ? Math.max(0, t - this.boopStartT) : Infinity;
    let radius = atmo.sun.radius;
    if (this.summitMode && summit) {
      const g = summit.gary;
      const act = summit.summitPerformance;
      const settling = smoothstep(summit.now - (summit.wonAt ?? summit.now), 0, 450);
      const launched = act.airAt !== null && (summit.summitBoopAt === null || act.airAt > summit.summitBoopAt ||
        act.touchAt > summit.summitBoopAt);
      const power = launched ? act.power : act.boopPower;
      const count = launched ? summit.summitBoopCount + 1 : summit.summitBoopCount;
      const offset = summitContactOffset(power, count, false);
      const prep = summit.summitPreparation ?? 0;
      const hand = Math.sin(Math.PI * smoothstep(prep, 0.36, 0.77));
      this.projectedGary.set(toX(g.x) + hand * 0.35, toY(g.y) + 0.8 + hand * 0.48, 0).project(camera);
      const pinned = this.hasContactPoint && boopAge < 0.19 && !launched;
      this.projectedContact.set(
        pinned ? this.contactWorldX : toX(g.x) + offset.x * (power ? act.direction : g.facing),
        pinned ? this.contactWorldY : toY(summit.summitContactY) + offset.y,
        0,
      ).project(camera);
      // Place the lower rim near the contact height, leaving room on small screens for the face.
      radius = Math.min(radius, camera.aspect * 0.38);
      const inset = 1 - radius / camera.aspect * 1.18;
      const targetX = clamp(this.projectedContact.x, -inset, inset);
      const gap = act.nearMissAt !== null && !summit.summitBooped ? 0.036 : 0;
      const rimHeight = pinned ? 0.85 : this.boopDone ? 0.99 : 1.08;
      const targetY = clamp(this.projectedContact.y + radius * rimHeight + gap, 0.04, 0.91 - radius);
      if (!this.framingReady) {
        this.screenX = clamp(atmo.sun.x, -inset, inset);
        this.screenY = atmo.sun.y;
        this.framingReady = true;
      }
      const blend = fresh && pinned && !this.reducedMotion ? 0.57 : 1 - Math.exp(-dt * (launched ? 9 : 5));
      this.screenX = lerp(this.screenX, targetX, blend);
      this.screenY = lerp(this.screenY, targetY, blend);
      this.ndc.set(this.screenX, lerp(atmo.sun.y, this.screenY, settling));
    }
    this.raycaster.setFromCamera(this.ndc, camera);
    if (!this.raycaster.ray.intersectPlane(this.plane, this.hit)) return;
    this.group.position.copy(this.hit);
    this.group.quaternion.copy(camera.quaternion);

    // Radius in world units for a radius of atmo.sun.radius screen half-heights at this depth.
    camera.getWorldDirection(this.forward);
    const depth = this.offset.copy(this.hit).sub(camera.position).dot(this.forward);
    const r = radius * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

    const climb = atmo.climb;
    const motionT = this.reducedMotion ? 0 : t;
    const activeBoopStyle = this.boopStyle;

    const isEclipse = skyFx === 'eclipse';
    const isBloodMoon = skyFx === 'bloodMoon';
    if (isEclipse) {
      this.core.material.color.setHex(0x101322);
    } else if (isBloodMoon) {
      this.core.material.color.setHex(0xd64848);
    } else {
      this.core.material.color.copy(atmo.sunCore);
    }
    if (boopAge < 0.35) {
      const flash = Math.max(0, 1 - boopAge / 0.35);
      this.core.material.color.lerp(this.boopFlash, Math.min(1, flash) * (this.reduceFlashes ? 0.06 : this.reducedMotion ? 0.12 : 0.34));
    }
    if (isEclipse) {
      this.highlight.material.color.setHex(0xffb84d);
      this.highlight.material.opacity = 0.08;
    } else if (isBloodMoon) {
      this.highlight.material.color.setHex(0x7c1f29);
      this.highlight.material.opacity = 0.48;
    } else {
      this.highlight.material.color.copy(atmo.sunGlow).lerp(this.white, 0.45);
      this.highlight.material.opacity = THREE.MathUtils.lerp(0.45, 0.2, climb);
    }
    RINGS.forEach((spec, i) => {
      const m = this.rings[i].material;
      m.color.copy(isBloodMoon ? this.bloodMoonRing : atmo.sunGlow);
      const fade = isEclipse
        ? i === 0 ? 1 : 0.65
        : spec.fullAt === 0 ? 1 : THREE.MathUtils.smoothstep(climb, spec.fullAt - 0.35, spec.fullAt);
      m.opacity = spec.opacity * fade * (isEclipse && i === 0 ? 2.1 : 1);
      this.rings[i].visible = m.opacity > 0.005;
    });
    const invitation = this.summitMode && !this.boopDone;
    const invitePulse = this.reducedMotion ? 1 : 1 + Math.sin(motionT * 3.1) * 0.035;
    this.halo.material.color.copy(atmo.sunGlow);
    this.halo.material.opacity =
      THREE.MathUtils.lerp(0.35, 0.75, climb) +
      (invitation ? 0.12 + (this.reducedMotion ? 0 : 0.03 * Math.sin(motionT * 4.2)) : 0);
    this.halo.scale.setScalar(THREE.MathUtils.lerp(2.6, 3.4, climb));
    this.rays.material.color.copy(atmo.sunGlow);
    this.rays.material.opacity = 0.32 * THREE.MathUtils.smoothstep(climb, 0.35, 0.85);
    this.rays.visible = this.rays.material.opacity > 0.005;
    if (!this.reducedMotion) {
      this.raySpinAngle += dt * (0.06 + this.raySpinBoost);
      this.raySpinBoost *= Math.exp(-dt * 2.4);
    } else {
      this.raySpinBoost = 0;
    }
    this.rays.rotation.z = this.reducedMotion ? 0 : this.raySpinAngle;

    // Diagonal golden-hour sunbeams (1 draw call, hidden on low quality, steady on reducedMotion).
    const sunbeamOpacity =
      Math.max(
        THREE.MathUtils.smoothstep(climb, 0.45, 0.92),
        THREE.MathUtils.smoothstep(atmo.dusk, 0.18, 0.65),
      ) * 0.22;
    this.sunbeams.visible = this.quality !== 'low' && sunbeamOpacity > 0.004;
    if (this.sunbeams.visible) {
      this.sunbeams.material.color.copy(atmo.sunGlow);
      const breathe = this.reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(t * 0.85);
      this.sunbeams.material.opacity = sunbeamOpacity * breathe;
      // Rotate god-rays gently to follow the directional sunlight vector (held at 0 under reducedMotion).
      const lightAngle = Math.atan2(-Math.max(4, atmo.lightFrom.y), -atmo.lightFrom.x);
      const baseTilt = THREE.MathUtils.clamp((lightAngle - -2.28) * 0.45, -0.55, 0.72);
      this.sunbeams.rotation.z = this.reducedMotion ? 0 : baseTilt + Math.sin(t * 0.32) * 0.035;
      const beamScale = this.reducedMotion ? 1 : 0.98 + 0.04 * Math.cos(t * 0.55);
      this.sunbeams.scale.set(beamScale, 1, 1);
    }

    // A gentle breathing pulse once he's close, so it feels alive.
    const pulse = 1 + Math.sin(motionT * 1.7) * 0.025 * climb;
    this.rings.forEach((ring, i) => ring.scale.setScalar(RINGS[i].size * pulse));

    const act = summit?.summitPerformance;
    const prep = summit?.summitPreparation ?? 0;
    const nearAge = summit && act?.nearMissAt != null && act.touchAt <= act.nearMissAt
      ? summit.now - act.nearMissAt : Infinity;
    const approaching = !!(this.summitMode && summit && act?.airAt != null &&
      summit.gary.body.velocity.y < -1 && nearAge === Infinity);
    const brace = approaching && summit
      ? 1 - smoothstep(summit.gary.y - summit.summitContactY, 4, 95)
      : 0.55 * smoothstep(prep, 0.64, 0.98);
    const bonk = activeBoopStyle === 'sunBonk';
    const stunned = boopAge < (bonk ? 0.17 : 0.24);
    let squash = this.summitMode ? brace * 0.054 : 0;
    let joltX = 0;
    if (boopAge < 0.75 && !this.reducedMotion) {
      const strength = activeBoopStyle === 'superBoop' ? 1.42 : activeBoopStyle === 'cosmicDunk' ? 1.18 : 0.92;
      squash += Math.exp(-6.8 * boopAge) * Math.cos(boopAge * 19) * 0.17 * strength;
      if (bonk) joltX = Math.exp(-7 * boopAge) * Math.cos(boopAge * 24) * 0.18 * r;
    }
    if (this.reducedMotion) squash = 0;
    this.group.position.x += joltX;
    const baseR = r * (invitation ? 1.12 * invitePulse : 1);
    this.group.scale.set(baseR * (1 + squash), baseR * (1 - squash), baseR);

    if (this.winceRemaining > 0) this.winceRemaining = Math.max(0, this.winceRemaining - dt);
    if (this.summitMode) {
      this.faceFade = Math.min(1, this.faceFade + dt * 3.2);
      const count = summit?.summitBoopCount ?? 0;
      const wincing = stunned || (brace > 0.60 && !this.shadesOn);
      const accusing = !stunned && this.winceRemaining > 0;
      const watching = !wincing && (count > 0 || accusing || prep > 0.29 || approaching || nearAge < 1550);
      this.sunFace.visible = true;
      this.winceFace.visible = wincing;
      this.watchFace.visible = watching;
      this.happyFace.visible = !wincing && !watching;
      this.faceInkMat.opacity = 0.88 * this.faceFade;
      this.cheekMat.opacity = 0.45 * this.faceFade;
      this.eyeWhiteMat.opacity = 0.97 * this.faceFade;
      if (watching) {
        const resigned = count >= 3;
        const relief = nearAge < 310;
        const concern = !resigned && (count > 0 || approaching || prep > 0.46);
        const safeR = Math.max(0.05, radius);
        const gazeX = accusing ? 0 : clamp((this.projectedGary.x - this.ndc.x) * camera.aspect / safeR, -1, 1);
        const gazeY = accusing ? 0 : clamp((this.projectedGary.y - this.ndc.y) / safeR, -1, 1);
        for (let i = 0; i < 2; i++) {
          const eye = this.eyes[i];
          const pupil = this.pupils[i];
          const open = relief && i === 1 ? 0.11 : resigned ? 0.64 : accusing ? 0.83 : 1.38 - brace * 0.53;
          eye.scale.set(1.23, open, 1);
          pupil.scale.set(0.52, 0.68 * open, 1);
          pupil.position.x = eye.position.x + 0.067 * gazeX;
          pupil.position.y = eye.position.y + 0.042 * gazeY * open;
          pupil.visible = open > 0.15;
        }
        this.watchMouth.rotation.z = accusing ? 3.33 : concern && nearAge === Infinity ? 2.87 : 0;
        this.watchMouth.scale.set(resigned ? 0.86 : 1.06, resigned ? 0.28 : concern ? 0.51 : 0.86, 1);
        this.watchMouth.position.y = accusing || (concern && nearAge === Infinity) ? -0.25 : -0.11;
      }
      this.shades.visible = this.shadesOn;
      if (this.shadesOn) {
        this.shadesDrop = this.reducedMotion ? 1 : Math.min(1, this.shadesDrop + dt * 4.5);
        const eased = 1 - (1 - this.shadesDrop) ** 2;
        this.shades.position.y = lerp(0.56, 0.1, eased);
        this.shadesMat.opacity = 0.94 * this.faceFade;
        this.shadesShineMat.opacity = 0.72 * this.faceFade;
      }
    } else {
      this.sunFace.visible = false;
    }

    // Expanding golden shockwave ring fades out over 0.65 s (hidden on low quality, static fade on reducedMotion).
    if (boopAge <= 0.65 && this.quality !== 'low') {
      const u = Math.max(0, Math.min(1, boopAge / 0.65));
      this.sunBoopRing.visible = true;
      this.sunBoopRing.scale.setScalar(this.reducedMotion ? 1.26 : 1.0 + 1.60 * u);
      this.boopRingMat.opacity = (this.reducedMotion ? 0.30 : 0.66) * (1 - u);
      if (this.boopRingMat.opacity <= 0.004) this.sunBoopRing.visible = false;
    } else {
      this.sunBoopRing.visible = false;
      this.boopRingMat.opacity = 0;
    }
    if (boopAge >= 0.75) {
      this.boopActive = false;
      this.boopStartT = null;
      this.boopStyle = null;
    }
  }

  dispose() {
    this.discGeo.dispose();
    this.halo.geometry.dispose();
    this.halo.material.dispose();
    this.sunbeams.geometry.dispose();
    this.sunbeams.material.dispose();
    this.rays.geometry.dispose();
    this.rays.material.dispose();
    this.core.material.dispose();
    this.highlight.material.dispose();
    this.boopRingMat.dispose();
    this.faceInkMat.dispose();
    this.cheekMat.dispose();
    this.eyeWhiteMat.dispose();
    this.shadesMat.dispose();
    this.shadesShineMat.dispose();
    for (const ring of this.rings) {
      ring.geometry.dispose();
      ring.material.dispose();
    }
    this.group.removeFromParent();
  }
}

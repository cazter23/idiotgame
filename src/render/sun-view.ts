import * as THREE from 'three';
import type { Atmosphere } from './atmosphere';

/** How far back the sun hangs: behind the clouds (so they can drift across it), in front of the far mountains. */
const SUN_Z = -200;
const RAY_COUNT = 14;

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

/** Soft round glow: white in the middle fading to nothing, tinted by the material colour. */
function glowTexture() {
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
  return tex;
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
  private rings: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = [];
  private rays: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -SUN_Z);
  private ndc = new THREE.Vector2();
  private hit = new THREE.Vector3();
  private forward = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private white = new THREE.Color(0xffffff);

  constructor(scene: THREE.Scene) {
    const disc = new THREE.CircleGeometry(1, 48);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), basic(0xffffff, 0.5));
    this.halo.material.map = glowTexture();
    this.halo.renderOrder = -10;
    this.halo.position.z = -0.5;
    this.rays = new THREE.Mesh(raysGeometry(), basic(0xffffff, 0.3));
    this.rays.renderOrder = -9;
    this.rays.position.z = -0.45;
    this.group.add(this.halo, this.rays);
    RINGS.forEach((r, i) => {
      const ring = new THREE.Mesh(disc, basic(0xffffff, r.opacity));
      ring.scale.setScalar(r.size);
      ring.renderOrder = -8 + (RINGS.length - i);
      ring.position.z = -0.1 * (i + 1);
      this.rings.push(ring);
      this.group.add(ring);
    });
    this.core = new THREE.Mesh(disc, basic(0xffffff));
    // The disc hides the inner part of the rings behind it.
    this.core.material.depthWrite = true;
    this.core.renderOrder = -2;
    this.highlight = new THREE.Mesh(disc, basic(0xffffff, 0.55));
    this.highlight.scale.setScalar(0.8);
    this.highlight.position.set(-0.05, 0.05, 0.05);
    this.highlight.renderOrder = -1;
    this.group.add(this.core, this.highlight);
    scene.add(this.group);
  }

  /** Call after the camera has moved this frame. */
  update(camera: THREE.PerspectiveCamera, atmo: Atmosphere, t: number) {
    camera.updateMatrixWorld();
    this.ndc.set(atmo.sun.x, atmo.sun.y);
    this.raycaster.setFromCamera(this.ndc, camera);
    if (!this.raycaster.ray.intersectPlane(this.plane, this.hit)) return;
    this.group.position.copy(this.hit);
    this.group.quaternion.copy(camera.quaternion);

    // Radius in world units for a radius of atmo.sun.radius screen half-heights at this depth.
    camera.getWorldDirection(this.forward);
    const depth = this.offset.copy(this.hit).sub(camera.position).dot(this.forward);
    const r = atmo.sun.radius * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    this.group.scale.setScalar(r);

    const climb = atmo.climb;
    this.core.material.color.copy(atmo.sunCore);
    this.highlight.material.color.copy(atmo.sunGlow).lerp(this.white, 0.45);
    this.highlight.material.opacity = THREE.MathUtils.lerp(0.45, 0.2, climb);
    RINGS.forEach((spec, i) => {
      const m = this.rings[i].material;
      m.color.copy(atmo.sunGlow);
      const fade = spec.fullAt === 0 ? 1 : THREE.MathUtils.smoothstep(climb, spec.fullAt - 0.35, spec.fullAt);
      m.opacity = spec.opacity * fade;
      this.rings[i].visible = m.opacity > 0.005;
    });
    this.halo.material.color.copy(atmo.sunGlow);
    this.halo.material.opacity = THREE.MathUtils.lerp(0.35, 0.75, climb);
    this.halo.scale.setScalar(THREE.MathUtils.lerp(3.2, 4.6, climb));
    this.rays.material.color.copy(atmo.sunGlow);
    this.rays.material.opacity = 0.32 * THREE.MathUtils.smoothstep(climb, 0.35, 0.85);
    this.rays.visible = this.rays.material.opacity > 0.005;
    this.rays.rotation.z = t * 0.06;
    // A gentle breathing pulse once he's close, so it feels alive.
    const pulse = 1 + Math.sin(t * 1.7) * 0.025 * climb;
    this.rings.forEach((ring, i) => ring.scale.setScalar(RINGS[i].size * pulse));
  }
}

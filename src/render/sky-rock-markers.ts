import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { RollingBoulder } from '../sim/hazards';
import { toX, toY } from './coords';

// Markers share their shapes and materials: new ones are made after each restart, and each used to leave its
// own on the GPU.
const SHADE = new THREE.CircleGeometry(1, 32);
const SHADE_MAT = new THREE.MeshBasicMaterial({ color: 0x321438, transparent: true, opacity: 0.42, depthWrite: false });
const RING = new THREE.RingGeometry(0.36, 0.48, 28);
const INNER_RING = new THREE.RingGeometry(0.14, 0.22, 20);
const RING_MAT = new THREE.MeshBasicMaterial({ color: 0xff4c42, transparent: true, opacity: 0.92, depthTest: false });
const INNER_RING_MAT = new THREE.MeshBasicMaterial({
  color: 0xffd25a,
  transparent: true,
  opacity: 0.85,
  depthTest: false,
});

/** Tapered soft vertical drop-column fading upward instead of a harsh solid laser line. */
function makeDropColumnGeo(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 10.5, 1, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Narrow near ground impact, gently widening upward like a soft falling silhouette
    const widthScale = y > 0 ? 0.62 : 0.16;
    pos.setX(i, pos.getX(i) * widthScale);
  }
  return g;
}

function makeDropColumnMat(): THREE.MeshBasicMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshBasicMaterial({ color: 0xff5a45, transparent: true, opacity: 0.2, depthWrite: false });
  }
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 128, 0, 0);
    grad.addColorStop(0, 'rgba(255, 92, 68, 0.48)');
    grad.addColorStop(0.32, 'rgba(255, 132, 74, 0.22)');
    grad.addColorStop(1, 'rgba(255, 150, 90, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 128);
    // Soft horizontal falloff across column edges
    g.globalCompositeOperation = 'destination-in';
    const hGrad = g.createLinearGradient(0, 0, 32, 0);
    hGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
    hGrad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hGrad;
    g.fillRect(0, 0, 32, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
}

const CHEVRON_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.34, 0.2);
  s.lineTo(0, -0.14);
  s.lineTo(0.34, 0.2);
  s.lineTo(0.22, 0.28);
  s.lineTo(0, 0.06);
  s.lineTo(-0.22, 0.28);
  s.closePath();
  return new THREE.ShapeGeometry(s);
})();
const CHEVRON_MAT = new THREE.MeshBasicMaterial({
  color: 0xffe066,
  transparent: true,
  opacity: 0.92,
  depthTest: false,
  side: THREE.DoubleSide,
});

const COLUMN = makeDropColumnGeo();
const COLUMN_MAT = makeDropColumnMat();

/** First collision surface Y (sim coords) a falling sky rock hits at x (solid platforms or terrain; one-way platforms are passed through). */
function firstSkyRockSurfaceY(sim: Sim, x: number): number {
  let y = sim.terrain.heightAt(x);
  for (const p of sim.terrain.platforms) {
    if (p.solid && x >= p.x1 && x <= p.x2 && p.y < y) {
      y = p.y;
    }
  }
  return y;
}

/** Target reticles where your rocks from the sky are about to land: soft drop column, concentric reticle, and bouncing chevron. */
export class SkyRockMarkers {
  private markers: THREE.Group[] = [];

  constructor(private parent: THREE.Object3D) {}

  update(sim: Sim, t: number) {
    const pend = sim.powers.pending.map((p) => ({ x: p.x, size: 0.22 }));
    for (const b of sim.hazardsOf(RollingBoulder)) {
      const falling = b.godMade && b.body.velocity.y > 2;
      const surfaceY = firstSkyRockSurfaceY(sim, b.x);
      if (falling && surfaceY - b.body.position.y > b.radius + 6) {
        const height = surfaceY - b.body.position.y;
        pend.push({ x: b.x, size: 0.22 + 0.83 * THREE.MathUtils.clamp(1 - height / 500, 0, 1) });
      }
    }
    while (this.markers.length < pend.length) {
      const m = new THREE.Group();
      const ring = new THREE.Mesh(RING, RING_MAT);
      const innerRing = new THREE.Mesh(INNER_RING, INNER_RING_MAT);
      const column = new THREE.Mesh(COLUMN, COLUMN_MAT);
      column.position.y = 5.25;
      const chevron = new THREE.Mesh(CHEVRON_GEO, CHEVRON_MAT);
      chevron.position.y = 0.72;
      ring.renderOrder = 10;
      innerRing.renderOrder = 10;
      chevron.renderOrder = 10;
      m.add(ring, column, new THREE.Mesh(SHADE, SHADE_MAT), innerRing, chevron);
      this.parent.add(m);
      this.markers.push(m);
    }
    this.markers.forEach((m, i) => {
      const target = pend[i];
      m.visible = !!target;
      if (!target) return;
      const { x, size } = target;
      const surfaceY = firstSkyRockSurfaceY(sim, x);
      m.position.set(toX(x), toY(surfaceY) + 0.5, 0.6);
      const pulse = Math.sin(t * 24);
      m.children[0].scale.setScalar(1 + pulse * 0.12);
      const innerRing = m.children[3];
      innerRing.scale.setScalar(0.88 - pulse * 0.14);
      const chevron = m.children[4];
      chevron.position.y = 0.76 + Math.abs(Math.sin(t * 9)) * 0.34;
      const shadow = m.children[2];
      shadow.position.set(0, -0.465, -0.6);
      shadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(x), 'ZYX');
      shadow.scale.setScalar(size);
    });
  }

  /** Forget the markers (a fresh climb; their parent has been cleared). */
  clear() {
    for (const m of this.markers) this.parent.remove(m);
    this.markers = [];
  }
}

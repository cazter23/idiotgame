import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { RollingBoulder } from '../sim/hazards';
import { toX, toY } from './coords';

// Markers share their shapes and materials: new ones are made after each restart, and each used to leave its
// own on the GPU.
const SHADE = new THREE.CircleGeometry(1, 32);
const SHADE_MAT = new THREE.MeshBasicMaterial({color: 0x321438, transparent: true, opacity: .42, depthWrite: false});
const RING = new THREE.RingGeometry(0.35, 0.47, 24);
const RING_MAT = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, depthTest: false });
const BEAM = new THREE.PlaneGeometry(0.08, 14);
const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.35, depthWrite: false });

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

/** Red target reticles where your rocks from the sky are about to land: while they wind up, and all the way down. */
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
      const beam = new THREE.Mesh(BEAM, BEAM_MAT);
      beam.position.y = 7;
      ring.renderOrder = 10;
      m.add(ring, beam, new THREE.Mesh(SHADE, SHADE_MAT));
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
      m.children[0].scale.setScalar(1 + Math.sin(t * 25) * 0.12);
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

import * as THREE from 'three';

const ORIGIN = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Keeps the sun's shadow map on a fixed texel grid while it follows the camera.
 *
 * Re-centring the shadow camera by fractions of a texel each frame made every shadow edge crawl, which read as
 * Gary's whole model shimmering whenever he walked (the camera only moves then). The grid is anchored near the
 * camera rather than at the world origin, so the slow turn of the sun over the climb barely shifts it either.
 */
export class ShadowSnap {
  private anchor: THREE.Vector3 | null = null;
  private basis = new THREE.Matrix4();
  private ax = new THREE.Vector3();
  private ay = new THREE.Vector3();
  private az = new THREE.Vector3();
  private d = new THREE.Vector3();

  /** Re-anchor once the camera has drifted this far (units), before the sun's turn adds up to a visible creep. */
  constructor(private reanchorDistance = 6) {}

  /** Moves `center` (in place) onto the nearest texel of a shadow map seen from direction `from`. */
  snap(center: THREE.Vector3, from: THREE.Vector3, texelX: number, texelY: number) {
    // Same axes as the shadow camera, which sits at `center + from` looking at `center` with +y up.
    this.basis.lookAt(from, ORIGIN, UP).extractBasis(this.ax, this.ay, this.az);
    if (!this.anchor) this.anchor = center.clone();
    const d = this.d.subVectors(center, this.anchor);
    const u = d.dot(this.ax);
    const v = d.dot(this.ay);
    center.addScaledVector(this.ax, Math.round(u / texelX) * texelX - u)
      .addScaledVector(this.ay, Math.round(v / texelY) * texelY - v);
    // The new anchor lies on the current grid, so moving it causes no jump.
    if (center.distanceTo(this.anchor) > this.reanchorDistance) this.anchor.copy(center);
    return center;
  }
}

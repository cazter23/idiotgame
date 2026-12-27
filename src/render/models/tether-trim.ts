import * as THREE from 'three';
import type { TetherSkinId } from '../../sim/citations';

const bead = new THREE.OctahedronGeometry(1);
const trimColors = {
  classic: [0xffce45, 0xffffff],
  vine: [0x328939, 0xbbe854],
  lasso: [0x844526, 0xffcd6a],
  candy: [0xff3169, 0xfffaf1],
  plasma: [0x95ffff, 0xf77bff],
  velvetRope: [0xb01f3d, 0xffd45c],
};

/** One draw for the entire strand. Gameplay follows a taut beam, the display follows a slack curve. */
export class TetherTrim {
  private piece = new THREE.Object3D();
  private color = new THREE.Color();
  private last?: TetherSkinId;
  readonly mesh = new THREE.InstancedMesh(bead, new THREE.MeshBasicMaterial(), 24);

  constructor(parent: THREE.Object3D) {
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }

  update(id: TetherSkinId, t: number, length: number, curve?: THREE.Curve<THREE.Vector3>) {
    this.mesh.visible = id !== 'classic';
    if (!this.mesh.visible) return;
    const leaf = id === 'vine';
    const bolt = id === 'plasma';
    const velvet = id === 'velvetRope';
    const count = leaf ? 8 : velvet ? 20 : 24;
    this.mesh.count = count;
    const piece = this.piece;
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const side = i % 2 ? 1 : -1;
      const phase = u * 23 - t * 5;
      if (curve) curve.getPoint(u, piece.position);
      else piece.position.set(0, (u - 0.5) * length, 0);
      const wave = bolt ? Math.sin(phase * 2) * 0.13 : Math.sin(phase) * (velvet ? 0.04 : 0.052);
      piece.position.x += leaf ? side * 0.095 : wave;
      piece.position.z += leaf || bolt ? 0.075 : Math.cos(phase) * 0.072;
      piece.rotation.z = leaf ? side * (0.94 + 0.2 * Math.sin(phase)) :
        (curve ? 0.38 : 0) + (bolt ? side * 0.72 : 0.48 * Math.cos(phase));
      if (leaf) piece.scale.set(0.066, 0.14, 0.04);
      else if (velvet) piece.scale.set(0.074, length / count * 0.98, 0.064);
      else piece.scale.set(bolt ? 0.033 : 0.062, length / count * 0.95, 0.055);
      piece.updateMatrix();
      this.mesh.setMatrixAt(i, piece.matrix);
      if (this.last !== id) this.mesh.setColorAt(i, this.color.setHex(trimColors[id][i % 2]));
    }
    if (this.last !== id && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.last = id;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.material.dispose();
  }
}

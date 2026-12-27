import * as THREE from 'three';
import { TREE } from '../../sim/config';
import { TREE_PIVOT_OFFSET_PX, type FallingTree } from '../../sim/hazards';
import { cloneAsset } from '../assets';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import { SNOW_LUMP } from '../models/shared';
import type { HazardView } from './view';

const STUMP_SKIRT_GEO = new THREE.CylinderGeometry(0.4, 0.68, 1.05, 8);
const ROOT_GEO = new THREE.CylinderGeometry(0.11, 0.18, 0.72, 6);
const TRUNK_GEO = new THREE.CylinderGeometry(0.22, 0.37, 1, 9);
const BARK_RING_GEO = new THREE.TorusGeometry(0.32, 0.06, 6, 10);
const BRANCH_STUB_GEO = new THREE.CylinderGeometry(0.065, 0.11, 0.68, 6);
const WEDGE_GEO = new THREE.ConeGeometry(0.36, 0.42, 4);
const LEVER_ROOT_GEO = new THREE.BoxGeometry(0.95, 0.16, 0.46);
/** Sculpted scalloped conifer bough lobe: softer than a bare dodecahedron and free of pointy cone tips. */
const BOUGH_LOBE_GEO = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const droop = v.y < 0 ? 1.12 : 0.86;
    const scallop = 1 + 0.12 * Math.cos(Math.atan2(v.z, v.x) * 5);
    pos.setXYZ(i, v.x * scallop, v.y * droop, v.z * scallop);
  }
  const flat = g.index ? g.toNonIndexed() : g;
  flat.computeVertexNormals();
  return flat;
})();

/**
 * Weakened axe-notched autumn pine on a rooted hinge stump (reusing preloaded CC0 TreeStump.glb).
 * Pivot height strictly matches `TREE_PIVOT_OFFSET_PX` so Gary walks flush on the resting timber bridge!
 */
export const FALLING_TREE_VIEW: HazardView<FallingTree> = {
  follow(tree, biomes) {
    const object = new THREE.Group();
    const hUnit = toLen(tree.height);
    const pivotY = toLen(TREE_PIVOT_OFFSET_PX);
    const thickScale = toLen(TREE.thickness) / 0.58;
    const isRidge = biomes?.at(tree.x) === 'ridge';

    // Deeply rooted stump skirt extending -0.62u underground so downhill edges never float on slopes.
    const stumpGroup = new THREE.Group();
    const cc0Stump = cloneAsset('stump', {
      height: 0.78,
      outline: 0.022,
      tint: 0x7d4e2d,
      castShadow: true,
    });
    if (cc0Stump) {
      cc0Stump.position.y = -0.1;
      stumpGroup.add(cc0Stump);
    }
    const rootSkirt = part(STUMP_SKIRT_GEO, 0x623c22, { outline: 0.022, castShadow: true });
    rootSkirt.position.y = -0.12;
    stumpGroup.add(rootSkirt);
    // Spreading anchor roots gripping the slope on both sides.
    for (const dir of [-1, 1] as const) {
      const root = part(ROOT_GEO, 0x5c3720, { outline: 0.016, castShadow: false });
      root.position.set(dir * 0.46, -0.06, dir * 0.14);
      root.rotation.z = -dir * 0.78;
      stumpGroup.add(root);
    }
    object.add(stumpGroup);

    // Carved V-shaped heartwood axe notch at the hinge (widens and glows warm amber while groaning!).
    const notch = part(WEDGE_GEO, 0xf2c57c, { outline: 0.014, emissive: 0x3b2206, castShadow: false });
    notch.position.set(tree.fallDir * 0.2, pivotY + 0.04, 0.18);
    notch.rotation.z = tree.fallDir * Math.PI * 0.5;
    object.add(notch);

    // Pivoting trunk + sculpted organic autumn foliage crown.
    const pivot = new THREE.Group();
    pivot.position.set(0, pivotY, 0);

    // Trunk terminates cleanly inside the foliage crown (0.78 * hUnit) so it never pokes through the pine tip!
    const trunkH = hUnit * 0.78;
    const trunk = part(TRUNK_GEO, isRidge ? 0x674736 : 0x7d4e2d, { outline: 0.025, castShadow: true });
    trunk.scale.set(thickScale, trunkH, thickScale);
    trunk.position.y = trunkH * 0.5;
    pivot.add(trunk);

    // Flared butt-root collar + levered seesaw root spur opposite the fall side (signals the catapult end!).
    const collar = part(BARK_RING_GEO, 0x6a4124, { outline: 0.016, castShadow: false });
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(thickScale * 1.25, thickScale * 1.15, 1.35);
    collar.position.y = 0.1;
    pivot.add(collar);

    const leverRoot = part(LEVER_ROOT_GEO, 0x8f5b34, { outline: 0.015, castShadow: false });
    leverRoot.position.set(-tree.fallDir * 0.55, -0.04, 0);
    leverRoot.rotation.z = tree.fallDir * 0.14;
    pivot.add(leverRoot);

    // Bark branch stubs jutting along the mid-trunk so the lower shaft reads as timber, not a smooth pole.
    for (const [frac, side, tilt] of [
      [0.27, -1, 0.85],
      [0.42, 1, -0.78],
    ] as const) {
      const stub = part(BRANCH_STUB_GEO, isRidge ? 0x674736 : 0x744729, { outline: 0.015, castShadow: false });
      stub.position.set(side * 0.26 * thickScale, hUnit * frac, side * 0.08);
      stub.rotation.z = tilt;
      pivot.add(stub);
    }

    // 4-tier asymmetric scalloped conifer bough silhouette (autumn amber in lowlands, frosted russet-slate on ridge).
    const crownTiers: {
      frac: number;
      rx: number;
      ry: number;
      col: number;
      sideCol: number;
      spread: number;
      snow?: boolean;
    }[] = isRidge
      ? [
          { frac: 0.52, rx: 1.18, ry: 0.52, col: 0x7e4d41, sideCol: 0x6f4339, spread: 0.62, snow: true },
          { frac: 0.66, rx: 0.98, ry: 0.48, col: 0x9c6745, sideCol: 0x87563c, spread: 0.48, snow: true },
          { frac: 0.79, rx: 0.76, ry: 0.44, col: 0xb6845c, sideCol: 0xa1714d, spread: 0.32, snow: true },
          { frac: 0.91, rx: 0.5, ry: 0.48, col: 0xcbd7e6, sideCol: 0xb8c8da, spread: 0.14 },
        ]
      : [
          { frac: 0.52, rx: 1.18, ry: 0.52, col: 0xc94e24, sideCol: 0xb2401f, spread: 0.62 },
          { frac: 0.66, rx: 0.98, ry: 0.48, col: 0xde6e28, sideCol: 0xc85921, spread: 0.48 },
          { frac: 0.79, rx: 0.76, ry: 0.44, col: 0xed922d, sideCol: 0xd97926, spread: 0.32 },
          { frac: 0.91, rx: 0.5, ry: 0.48, col: 0xd65826, sideCol: 0xc04620, spread: 0.14 },
        ];
    for (let i = 0; i < crownTiers.length; i++) {
      const tier = crownTiers[i];
      const y = hUnit * tier.frac;
      const center = part(BOUGH_LOBE_GEO, tier.col, { outline: 0.022, castShadow: true });
      center.scale.set(tier.rx, tier.ry, tier.rx * 0.82);
      center.position.set(i % 2 === 0 ? -0.05 : 0.06, y, 0);
      center.rotation.y = i * 1.15;
      pivot.add(center);

      if (i < 3) {
        for (const side of [-1, 1] as const) {
          const bough = part(BOUGH_LOBE_GEO, tier.sideCol, { outline: 0.018, castShadow: true });
          bough.scale.set(tier.rx * 0.56, tier.ry * 0.72, tier.rx * 0.54);
          bough.position.set(side * tier.spread, y - 0.14 - (side === 1 ? 0.04 : 0), side * 0.16);
          bough.rotation.set(0, i * 0.9 + side * 0.5, -side * 0.24);
          pivot.add(bough);
        }
      }

      if (tier.snow) {
        const cap = part(SNOW_LUMP, 0xebf3fc, { outline: 0.012, castShadow: false });
        cap.scale.set(tier.rx * 0.72, 0.24, tier.rx * 0.58);
        cap.position.set(i % 2 === 0 ? -0.08 : 0.1, y + tier.ry * 0.62, 0.08);
        cap.rotation.z = i % 2 === 0 ? 0.1 : -0.08;
        pivot.add(cap);
      }
    }

    object.add(pivot);

    return {
      object,
      update(_sim, _dt, t) {
        object.position.set(toX(tree.x), toY(tree.baseY), 0);
        // Sim angle: positive = tilt clockwise (right). Three.js rotation.z: negative = clockwise (right).
        pivot.rotation.z = -tree.angle;
        notch.visible = tree.state !== 'resting';
        notch.position.x = tree.fallDir * 0.22;
        notch.rotation.z = tree.fallDir * Math.PI * 0.5;
        leverRoot.position.x = -tree.fallDir * 0.55;
        leverRoot.rotation.z = tree.fallDir * 0.14;
        if (tree.state === 'groaning') {
          const pulse = 1 + 0.35 * Math.sin(t * 28) * tree.groanProgress;
          notch.scale.set(pulse, 0.9 + 0.55 * tree.groanProgress, pulse);
        } else {
          notch.scale.setScalar(1);
        }
      },
      dispose() {},
    };
  },
};

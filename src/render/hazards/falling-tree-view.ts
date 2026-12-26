import * as THREE from 'three';
import { TREE } from '../../sim/config';
import { TREE_PIVOT_OFFSET_PX, type FallingTree } from '../../sim/hazards';
import { cloneAsset } from '../assets';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

const STUMP_SKIRT_GEO = new THREE.CylinderGeometry(0.4, 0.68, 1.05, 8);
const ROOT_GEO = new THREE.CylinderGeometry(0.11, 0.18, 0.72, 6);
const TRUNK_GEO = new THREE.CylinderGeometry(0.22, 0.37, 1, 9);
const BARK_RING_GEO = new THREE.TorusGeometry(0.32, 0.06, 6, 10);
const WEDGE_GEO = new THREE.ConeGeometry(0.36, 0.42, 4);
const LEVER_ROOT_GEO = new THREE.BoxGeometry(0.95, 0.16, 0.46);
const BOUGH_GEO = new THREE.DodecahedronGeometry(0.95, 0);
const TOP_CONE_GEO = new THREE.ConeGeometry(0.95, 1.55, 7);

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

    // Layered storybook foliage clusters (warm autumn amber/orange in lowlands, frosted russet-slate on the ridge).
    const crownTiers: [number, number, number, number][] = isRidge
      ? [
          [0.64, 1.12, 0.82, 0x8b5649],
          [0.77, 0.96, 0.85, 0xb5794d],
          [0.89, 0.78, 0.82, 0xcad6e4],
        ]
      : [
          [0.64, 1.12, 0.82, 0xd45b2a],
          [0.77, 0.96, 0.85, 0xe8862e],
          [0.89, 0.78, 0.82, 0xc74428],
        ];
    for (let i = 0; i < crownTiers.length; i++) {
      const [frac, rx, ry, col] = crownTiers[i];
      const cluster = part(i === 2 ? TOP_CONE_GEO : BOUGH_GEO, col, { outline: 0.022, castShadow: true });
      cluster.scale.set(rx, ry, rx * 0.86);
      cluster.position.set((i % 2 === 0 ? -0.06 : 0.08), hUnit * frac, 0);
      cluster.rotation.y = i * 1.1;
      pivot.add(cluster);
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

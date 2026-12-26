import * as THREE from 'three';
import { CORNICE } from '../../sim/config';
import type { Cornice } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import { SNOW_LUMP } from '../models/shared';
import type { HazardView } from './view';

const SLAB_GEO = new THREE.BoxGeometry(1, 1, 1.38);
const LIP_CURL_GEO = new THREE.CylinderGeometry(0.22, 0.22, 1.4, 8);
const ICICLE_GEO = new THREE.ConeGeometry(0.11, 0.54, 5);
const SEAM_GEO = new THREE.ConeGeometry(0.16, 0.56, 4);
const CHUNK_GEO = new THREE.DodecahedronGeometry(0.28, 0);
const PROP_GLOW_GEO = new THREE.BoxGeometry(1, 0.22, 1.48);

/**
 * Wind-sculpted cantilevered snow Cornice overhang:
 * - Buried cliff-shoulder drift baked into the static bank behind `anchorX`
 * - Curled snow lip, frosted blue underside, hanging icicles, and jagged fault crack
 * - Visual sag strictly synced to `cornice.sagAngle`
 * - Clear visual feedback when Earth-propped or Chrono-frozen!
 */
export const CORNICE_VIEW: HazardView<Cornice> = {
  build(cornice, _sim, scene) {
    const sign = cornice.anchorSide === 'left' ? 1 : -1;
    const anchorX = cornice.anchorSide === 'left' ? cornice.def.x1 : cornice.def.x2;
    // Buried snow-bank shoulder apron blending the anchored root seamlessly into the cliff bank.
    const shoulder = part(SNOW_LUMP, 0xeef7ff, { outline: 0.018, castShadow: true });
    shoulder.scale.set(0.95, 0.58, 1.05);
    shoulder.position.set(toX(anchorX) - sign * 0.42, toY(cornice.def.y) - 0.34, 0);
    scene.decor.add(shoulder);
  },

  follow(cornice) {
    const object = new THREE.Group();
    const wUnit = toLen(cornice.width);
    const hUnit = toLen(CORNICE.thickness);

    const pivot = new THREE.Group();
    const sign = cornice.anchorSide === 'left' ? 1 : -1;
    const anchorX = cornice.anchorSide === 'left' ? cornice.def.x1 : cornice.def.x2;
    pivot.position.set(toX(anchorX), toY(cornice.def.y), 0);

    // Sculpted upper snow deck + curled wind-carved lip along the free tip.
    const slab = part(SLAB_GEO, 0xf2f9ff, { outline: 0.024, castShadow: true });
    slab.scale.set(wUnit, hUnit * 1.08, 1);
    slab.position.set((sign * wUnit) / 2, -hUnit * 0.48, 0);
    pivot.add(slab);

    // Soft puffy snow-drift crown along the top edge so it reads as sculpted snow, not a sharp plank.
    const driftCount = Math.max(2, Math.min(5, Math.round(wUnit * 0.7)));
    for (let i = 0; i < driftCount; i++) {
      const frac = (i + 0.45) / driftCount;
      const puff = part(SNOW_LUMP, 0xf7fbff, { outline: 0.014, castShadow: false });
      puff.scale.set(wUnit / (driftCount * 1.45), hUnit * 0.52, 0.76);
      puff.position.set(sign * frac * wUnit, -hUnit * 0.14, (i % 2 ? 0.1 : -0.1));
      pivot.add(puff);
    }

    const lipCurl = part(LIP_CURL_GEO, 0xe6f4ff, { outline: 0.018, castShadow: false });
    lipCurl.rotation.x = Math.PI / 2;
    lipCurl.position.set(sign * (wUnit - 0.04), -hUnit * 0.56, 0);
    pivot.add(lipCurl);

    // Icy shaded blue underside + jagged icicle teeth.
    const under = part(SLAB_GEO, 0x90cbe8, { outline: 0.014, castShadow: false });
    under.scale.set(wUnit * 0.94, hUnit * 0.46, 0.88);
    under.position.set((sign * wUnit) / 2, -hUnit * 1.0, 0);
    pivot.add(under);

    const icicleCount = Math.max(3, Math.min(7, Math.floor(wUnit * 1.15)));
    for (let i = 0; i < icicleCount; i++) {
      const frac = (i + 0.5) / icicleCount;
      const icicle = part(ICICLE_GEO, 0xbbe8ff, { outline: 0.012, castShadow: false });
      icicle.rotation.x = Math.PI;
      icicle.position.set(sign * frac * wUnit, -hUnit * 1.42, i % 2 === 0 ? 0.28 : -0.24);
      icicle.scale.setScalar(0.72 + (i % 3) * 0.24);
      pivot.add(icicle);
    }

    // Jagged dark glacier fracture seam near the anchor edge that widens as crackProgress builds.
    const seamGroup = new THREE.Group();
    for (const [ox, oz, rz] of [
      [0.18, 0.68, 0.24],
      [0.34, 0.7, -0.3],
      [0.24, -0.68, -0.18],
    ] as const) {
      const crack = part(SEAM_GEO, 0x1f3d58, { outline: false, castShadow: false });
      crack.position.set(sign * ox, -hUnit * 0.48, oz);
      crack.rotation.z = rz;
      seamGroup.add(crack);
    }
    pivot.add(seamGroup);

    // Subtle earthen reinforcement sheen underneath when propped by a Raise Earth pillar.
    const propMat = new THREE.MeshBasicMaterial({
      color: 0xa4d97c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const propBand = new THREE.Mesh(PROP_GLOW_GEO, propMat);
    propBand.scale.set(wUnit * 0.92, 1, 1);
    propBand.position.set((sign * wUnit) / 2, -hUnit * 1.18, 0);
    propBand.visible = false;
    pivot.add(propBand);

    object.add(pivot);

    // Purely visual falling snow chunks animated when state === 'fallen'.
    const chunks: { mesh: THREE.Object3D; ox: number; vx: number; spin: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const mesh = part(CHUNK_GEO, i % 2 ? 0xe8f5ff : 0xbce6fc, { outline: 0.015 });
      mesh.visible = false;
      object.add(mesh);
      chunks.push({
        mesh,
        ox: (i / 5 - 0.5) * wUnit * 0.88,
        vx: (i - 2.5) * 0.62,
        spin: (i % 2 === 0 ? 1 : -1) * (3 + i * 0.75),
      });
    }

    let fallStart = -1;
    let prevState = cornice.state;

    return {
      object,
      update(_sim, _dt, t) {
        if (prevState !== 'fallen' && cornice.state === 'fallen') {
          fallStart = t;
        }
        prevState = cornice.state;

        pivot.visible = cornice.state !== 'fallen';
        if (pivot.visible) {
          const p = cornice.crackProgress;
          const jitter = cornice.state === 'cracking' && !cornice.propped ? Math.sin(t * 48) * 0.045 * p : 0;
          pivot.position.set(toX(anchorX), toY(cornice.def.y) + jitter, 0);
          pivot.rotation.z = -cornice.sagAngle;
          seamGroup.scale.set(1 + p * 1.8, 1 + p * 0.45, 1);
          propBand.visible = cornice.propped;
          if (propBand.visible) {
            propMat.opacity = 0.4 + 0.2 * Math.sin(t * 6);
          }
        }

        const showChunks = cornice.state === 'fallen' && fallStart >= 0 && t - fallStart < 1.3;
        const midX = toX(cornice.midX);
        const topY = toY(cornice.def.y);
        for (const c of chunks) {
          c.mesh.visible = showChunks;
          if (!showChunks) continue;
          const age = t - fallStart;
          c.mesh.position.set(midX + c.ox + c.vx * age, topY - 4.8 * age * age, 0.1);
          c.mesh.rotation.z = c.spin * age;
          c.mesh.scale.setScalar(Math.max(0.05, 1 - age / 1.3));
        }
      },
      dispose() {
        propMat.dispose();
      },
    };
  },
};

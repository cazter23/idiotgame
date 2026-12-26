import * as THREE from 'three';
import type { MovingPlatform } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { buildSupportColumn } from '../grounding';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for oscillating/weight-triggered platforms, tracks, and gondola hangers.
const DECK_GEO = new THREE.BoxGeometry(1, 1, 2.04);
const TRIM_GEO = new THREE.BoxGeometry(1.03, 0.24, 2.12);
const GLYPH_GEO = new THREE.BoxGeometry(0.16, 0.42, 0.08);
const PLATE_GEO = new THREE.BoxGeometry(0.68, 0.14, 1.48);
const RAIL_GEO = new THREE.BoxGeometry(0.14, 1, 0.14);
const CABLE_GEO = new THREE.BoxGeometry(0.08, 1, 0.08);
const HANGER_GEO = new THREE.BoxGeometry(0.12, 2.25, 0.14);
const CANOPY_GEO = new THREE.BoxGeometry(1.12, 0.22, 1.92);
const PULLEY_GEO = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12);
const WEIGHT_GEO = new THREE.BoxGeometry(0.68, 0.56, 0.52);
const STASIS_GEO = new THREE.BoxGeometry(1.06, 1.28, 2.2);

const STYLE_COLORS = {
  counterweight: { deck: 0xd8a264, trim: 0x9b6232, glyph: 0xf4c44e, weight: 0x7b563c },
  gondola: { deck: 0xc93b34, trim: 0x2f3b4d, glyph: 0xf8e7c4, weight: 0x526175 },
  basalt: { deck: 0x4b424d, trim: 0x2e2830, glyph: 0xff7b28, weight: 0x3a323c },
  cloudLift: { deck: 0xfaf7ef, trim: 0xe6b94c, glyph: 0x72e8ff, weight: 0xd8b058 },
} as const;

/**
 * 3D view for MovingPlatform (Counterweight Stone Elevator / Ski-Lift Gondola / Basalt Ferry):
 * - Biome-styled platform slab with overhead ski-lift cable (gondola) or counterweight block (elevator/ferry)
 * - Lit top pressure-plate trim for weight-triggered platforms
 * - Glowing cyan-gold stasis shell when frozen in place by a Chrono Bubble
 */
export const MOVING_PLATFORM_VIEW: HazardView<MovingPlatform> = {
  build(mp, sim, scene) {
    const isGondola = mp.style === 'gondola';
    const trackOffsetY = isGondola ? 2.35 : 0.3;
    const supportZ = isGondola ? -0.62 : -1.04;
    const style = mp.style === 'basalt' ? 'basalt' : mp.style === 'gondola' ? 'alpine' : 'sandstone';
    const top1 = toY(mp.def.y1) + trackOffsetY;
    const top2 = toY(mp.def.y2) + trackOffsetY;
    // Anchor both endpoints (or the single top pulley column for vertical elevators) straight into terrain.
    if (Math.abs(mp.def.x2 - mp.def.x1) < 24) {
      scene.decor.add(buildSupportColumn(sim, mp.def.x1, Math.max(top1, top2) + 0.18, supportZ, style));
    } else {
      scene.decor.add(buildSupportColumn(sim, mp.def.x1, top1, supportZ, style));
      scene.decor.add(buildSupportColumn(sim, mp.def.x2, top2, supportZ, style));
    }
  },
  follow(mp) {
    const root = new THREE.Group();
    const pal = STYLE_COLORS[mp.style] ?? STYLE_COLORS.counterweight;
    const w = toLen(mp.width);
    const h = toLen(mp.thickness);

    const p1x = toX(mp.def.x1);
    const p1y = toY(mp.def.y1);
    const p2x = toX(mp.def.x2);
    const p2y = toY(mp.def.y2);
    const trackLen = Math.max(0.2, Math.hypot(p2x - p1x, p2y - p1y));
    const trackAngle = Math.atan2(p2y - p1y, p2x - p1x) - Math.PI / 2;

    const isGondola = mp.style === 'gondola';
    const trackOffsetY = isGondola ? 2.35 : 0;
    const trackZ = isGondola ? -0.45 : -0.92;

    const rail = part(isGondola ? CABLE_GEO : RAIL_GEO, isGondola ? 0x263242 : 0x5c4738, {
      outline: 0.012,
      castShadow: false,
    });
    rail.scale.set(1, trackLen + 0.5, 1);
    rail.position.set((p1x + p2x) * 0.5, (p1y + p2y) * 0.5 + trackOffsetY, trackZ);
    rail.rotation.z = trackAngle;
    root.add(rail);

    for (const [px, py] of [
      [p1x, p1y],
      [p2x, p2y],
    ]) {
      const pulley = part(PULLEY_GEO, pal.trim, { outline: 0.014, castShadow: false });
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(px, py + trackOffsetY, trackZ + 0.08);
      root.add(pulley);
    }

    let counterweight: THREE.Object3D | null = null;
    if (!isGondola) {
      counterweight = part(WEIGHT_GEO, pal.weight, { outline: 0.016, castShadow: false });
      counterweight.position.set(p2x, p2y, -0.78);
      root.add(counterweight);
    }

    const slabGroup = new THREE.Group();
    const deck = part(DECK_GEO, pal.deck, { outline: 0.02, castShadow: true });
    deck.scale.set(w, h, 1);
    slabGroup.add(deck);

    const trim = part(TRIM_GEO, pal.trim, { outline: 0.014, castShadow: false });
    trim.scale.set(w, h, 1);
    trim.position.set(0, -h * 0.38, 0);
    slabGroup.add(trim);

    for (const gx of [-w * 0.28, 0, w * 0.28]) {
      const glyph = part(GLYPH_GEO, pal.glyph, { outline: 0.01, emissive: 0x3b2608, castShadow: false });
      glyph.position.set(gx, 0.02, 1.04);
      slabGroup.add(glyph);
    }

    // Ski-lift gondola overhead hanger struts + vintage red-trimmed canopy bar (clear of Gary's 82 px beanie!).
    if (isGondola) {
      for (const hx of [-w * 0.38, w * 0.38]) {
        const strut = part(HANGER_GEO, 0x2f3b4d, { outline: 0.012, castShadow: false });
        strut.position.set(hx, h * 0.5 + 1.12, -0.45);
        slabGroup.add(strut);
      }
      const canopy = part(CANOPY_GEO, 0xd9483b, { outline: 0.014, castShadow: false });
      canopy.scale.set(w, 1, 1);
      canopy.position.set(0, h * 0.5 + 2.24, -0.45);
      slabGroup.add(canopy);
    }

    // Subtle pressure-plate indicator strip on top of weight-triggered lifts.
    let plateMat: THREE.MeshBasicMaterial | null = null;
    if (mp.trigger === 'weight') {
      plateMat = new THREE.MeshBasicMaterial({ color: pal.glyph, transparent: true, opacity: 0.75 });
      const plate = new THREE.Mesh(PLATE_GEO, plateMat);
      plate.scale.set(w, 1, 1);
      plate.position.set(0, h * 0.5 + 0.03, 0);
      slabGroup.add(plate);
    }

    const stasisMat = new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const stasisShell = new THREE.Mesh(STASIS_GEO, stasisMat);
    stasisShell.scale.set(w, h, 1);
    stasisShell.visible = false;
    slabGroup.add(stasisShell);

    slabGroup.position.set(toX(mp.x), toY(mp.y), 0);
    root.add(slabGroup);

    return {
      object: root,
      update(_sim, _dt, t, alpha) {
        const ix = mp.prevX + (mp.x - mp.prevX) * alpha;
        const iy = mp.prevY + (mp.y - mp.prevY) * alpha;
        slabGroup.position.set(toX(ix), toY(iy), 0);
        if (counterweight) {
          const invU = 1 - mp.progress;
          counterweight.position.set(
            p1x + (p2x - p1x) * invU,
            p1y + (p2y - p1y) * invU,
            -0.78,
          );
        }
        if (plateMat) {
          plateMat.opacity = mp.active ? 0.95 : 0.45 + 0.18 * Math.sin(t * 4);
        }
        if (mp.frozen) {
          stasisShell.visible = true;
          stasisMat.opacity = 0.22 + 0.08 * Math.sin(t * 7);
        } else {
          stasisShell.visible = false;
        }
      },
      dispose() {
        stasisMat.dispose();
        plateMat?.dispose();
      },
    };
  },
};

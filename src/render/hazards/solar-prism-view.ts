import * as THREE from 'three';
import { SOLAR_PRISM } from '../../sim/config';
import type { SolarPrism } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { buildSupportColumn } from '../grounding';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for the Ancient Rotating Solar Prism & its raycast beam.
const HOUSING_GEO = new THREE.CylinderGeometry(0.42, 0.52, 0.56, 8);
const RING_GEO = new THREE.TorusGeometry(0.56, 0.07, 8, 20);
const CRYSTAL_GEO = new THREE.OctahedronGeometry(0.36, 0);
const BEAM_CORE_GEO = new THREE.CylinderGeometry(0.125, 0.125, 1, 10);
const BEAM_GLOW_GEO = new THREE.CylinderGeometry(0.3, 0.3, 1, 10);
const SHADE_GEO = new THREE.PlaneGeometry(1, 1);
const FLARE_GEO = new THREE.SphereGeometry(0.34, 12, 10);
const ECLIPSE_RING_GEO = new THREE.TorusGeometry(0.48, 0.055, 8, 20);
const STASIS_RING_GEO = new THREE.TorusGeometry(0.72, 0.055, 8, 24);
const SPOTLIGHT_GEO = new THREE.CircleGeometry(0.78, 18);

/**
 * 3D view for Sweeping Solar Prism:
 * - Carved sandstone & bronze pedestal housing with a gleaming rotating solar crystal
 * - Physically clipped golden laser beam matching the sim's exact raycast occlusion length
 * - Scorch flare at the hit point (flaring cyan-gold when occluded by a player power for ECLIPSE!)
 * - Chrono stasis ring around the prism crystal when its sweep angle is frozen
 */
export const SOLAR_PRISM_VIEW: HazardView<SolarPrism> = {
  build(prism, sim, scene) {
    // Slender sandstone obelisk spire anchoring the floating prism housing cleanly to terrain or an underlying platform.
    const col = buildSupportColumn(sim, prism.def.x, toY(prism.def.y) - 0.1, -0.96, 'obelisk');
    scene.decor.add(col);
    // Stepped sandstone & bronze collar footing so steep pyramid slopes never look like bare sticks jabbed into sand.
    const gx = toX(prism.def.x);
    const gy = toY(sim.terrain.heightAt(prism.def.x));
    const plinth = part(HOUSING_GEO, 0xb88652, { outline: 0.016, castShadow: false });
    plinth.scale.set(1.25, 0.72, 1.25);
    plinth.position.set(gx, gy - 0.06, -0.96);
    scene.decor.add(plinth);
  },
  follow(prism) {
    const root = new THREE.Group();
    const ox = toX(prism.def.x);
    const oy = toY(prism.def.y);

    // Prism housing at origin.
    const housingGroup = new THREE.Group();
    housingGroup.position.set(ox, oy, -0.05);

    const mount = part(HOUSING_GEO, 0x9b6638, { outline: 0.02, castShadow: true });
    mount.rotation.x = Math.PI / 2;
    mount.position.z = -0.22;
    housingGroup.add(mount);

    const focusRing = part(RING_GEO, 0xdba43a, { outline: 0.014, emissive: 0x3b2406, castShadow: false });
    housingGroup.add(focusRing);

    const crystal = part(CRYSTAL_GEO, 0xffe478, { outline: 0.016, emissive: 0xc97b12, castShadow: false });
    crystal.position.z = 0.08;
    housingGroup.add(crystal);

    const stasisMat = new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const stasisRing = new THREE.Mesh(STASIS_RING_GEO, stasisMat);
    stasisRing.position.z = 0.16;
    stasisRing.visible = false;
    housingGroup.add(stasisRing);

    root.add(housingGroup);

    // Clipped golden solar laser beam (unit Y cylinder rotated to match beam direction).
    const beamGroup = new THREE.Group();
    beamGroup.position.set(ox, oy, 0.08);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff8d6,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffa824,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamCore = new THREE.Mesh(BEAM_CORE_GEO, coreMat);
    const beamGlow = new THREE.Mesh(BEAM_GLOW_GEO, glowMat);
    beamCore.renderOrder = 4;
    beamGlow.renderOrder = 4;
    const shadeMat = new THREE.MeshBasicMaterial({
      color: 0x243263, transparent: true, opacity: 0.28, depthWrite: false,
    });
    const shade = new THREE.Mesh(SHADE_GEO, shadeMat);
    shade.visible = false;
    beamGroup.add(beamCore, beamGlow, shade);
    root.add(beamGroup);

    // Impact scorch flare at the exact occlusion point.
    const flareMat = new THREE.MeshBasicMaterial({
      color: 0xffd252,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flare = new THREE.Mesh(FLARE_GEO, flareMat);
    flare.renderOrder = 5;

    const eclipseMat = new THREE.MeshBasicMaterial({
      color: 0x72f0ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const eclipseRing = new THREE.Mesh(ECLIPSE_RING_GEO, eclipseMat);
    eclipseRing.renderOrder = 6;
    eclipseRing.visible = false;

    const spotMat = new THREE.MeshBasicMaterial({
      color: 0xffe47a,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spotlight = new THREE.Mesh(SPOTLIGHT_GEO, spotMat);
    spotlight.rotation.x = -Math.PI / 2;
    spotlight.renderOrder = 4;
    spotlight.visible = false;

    root.add(flare, eclipseRing, spotlight);

    return {
      object: root,
      update(_sim, _dt, t) {
        const len = Math.max(0.1, toLen(prism.beamLength));
        // Sim angle: 0 = +X, +PI/2 = +Y (down in sim, -Y in Three.js).
        const dx = Math.cos(prism.angle);
        const dy = -Math.sin(prism.angle);
        const threeAngle = Math.atan2(dy, dx) - Math.PI / 2;

        beamGroup.rotation.z = threeAngle;
        const pulse = 0.92 + 0.14 * Math.sin(t * 22);
        beamCore.scale.set(pulse, len, pulse);
        beamCore.position.y = len * 0.5;
        const width = toLen(SOLAR_PRISM.beamHalfWidth);
        beamGlow.scale.set(width / 0.3, len, width / 0.3);
        shade.visible = prism.shielded && prism.shadowEnd > prism.beamLength;
        if (shade.visible) {
          const span = toLen(prism.shadowEnd - prism.beamLength);
          shade.scale.set(2 * width, span, 1);
          shade.position.set(0, len + span / 2, -0.2);
        }
        beamGlow.position.y = len * 0.5;

        if (!prism.frozen) {
          crystal.rotation.y = t * 1.8;
          crystal.rotation.z = Math.sin(t * 2.4) * 0.35;
          focusRing.rotation.z = threeAngle;
          stasisRing.visible = false;
        } else {
          stasisRing.visible = true;
          stasisMat.opacity = 0.65 + 0.22 * Math.sin(t * 7);
          stasisRing.rotation.z = -t * 1.1;
        }

        if (prism.occluded) {
          const ex = toX(prism.beamEndX);
          const ey = toY(prism.beamEndY);
          flare.visible = true;
          flare.position.set(ex, ey, prism.shielded ? 0.95 : 0.16);
          flare.scale.setScalar((prism.occludedByPower ? 1.18 : 0.85) + 0.18 * Math.sin(t * 24));
          flareMat.color.setHex(prism.shielded ? 0x72f0ff : prism.occludedByPower ? 0xffe478 : 0xff9b28);

          eclipseRing.visible = prism.occludedByPower;
          if (prism.occludedByPower) {
            eclipseRing.position.set(ex, ey, 0.22);
            eclipseRing.rotation.z = t * 2.4;
            eclipseRing.scale.setScalar(0.95 + 0.14 * Math.sin(t * 12));
          }
          spotlight.visible = !prism.occludedByPower && !prism.shielded;
          if (spotlight.visible) {
            const warm = prism.sunbathingGary ? 1.28 : 1.0;
            spotlight.position.set(ex, ey + 0.04, 0);
            spotlight.scale.setScalar(warm + 0.12 * Math.sin(t * 14));
            spotMat.opacity = (prism.sunbathingGary ? 0.62 : 0.42) + 0.1 * Math.sin(t * 14);
          }
        } else {
          flare.visible = false;
          eclipseRing.visible = false;
          spotlight.visible = false;
        }
      },
      dispose() {
        stasisMat.dispose();
        coreMat.dispose();
        glowMat.dispose();
        shadeMat.dispose();
        flareMat.dispose();
        eclipseMat.dispose();
        spotMat.dispose();
      },
    };
  },
};

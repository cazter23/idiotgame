import * as THREE from 'three';
import type { CosmicRubberStamp } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part, toon } from '../materials';
import type { HazardView } from './view';

const HEAD_GEO = new THREE.BoxGeometry(1, 1, 2.0);
const PAD_GEO = new THREE.BoxGeometry(1.04, 0.22, 2.06);
const HANDLE_STEM_GEO = new THREE.CylinderGeometry(0.28, 0.36, 1.3, 12);
const HANDLE_KNOB_GEO = new THREE.SphereGeometry(0.54, 14, 10);
const PISTON_GEO = new THREE.CylinderGeometry(0.11, 0.11, 1, 8);
const RING_GEO = new THREE.RingGeometry(0.74, 0.96, 28);
const INK_DISC_GEO = new THREE.CircleGeometry(0.95, 24);
const STASIS_GEO = new THREE.BoxGeometry(1.12, 1.4, 2.25);

/**
 * 3D view for Cosmic Rubber Stamp (Heaven HR "DENIED" Sky-Press):
 * - Oversized mahogany & gold rubber stamp descending on twin brass pistons
 * - Pulsing crimson target ring on the marble floor during the >= 1.38 s telegraph
 * - Lingering red ink splotch after slamming, Nimbus bounce squash wobble, and Chrono stasis cage
 */
export const RUBBER_STAMP_VIEW: HazardView<CosmicRubberStamp> = {
  follow(stamp) {
    const root = new THREE.Group();
    const wx = toX(stamp.x);
    const floorY = toY(stamp.groundY);
    const w = toLen(stamp.headWidth);
    const headH = toLen(44);

    // Pulsing floor target ring + lingering red DENIED ink splotch.
    const targetMat = new THREE.MeshBasicMaterial({
      color: 0xe6293d,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const targetRing = new THREE.Mesh(RING_GEO, targetMat);
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.scale.set(w * 0.56, 0.85, 1);
    targetRing.position.set(wx, floorY + 0.03, 0);
    targetRing.renderOrder = 3;
    root.add(targetRing);

    const inkMat = new THREE.MeshBasicMaterial({
      color: 0xc81d34,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const inkDisc = new THREE.Mesh(INK_DISC_GEO, inkMat);
    inkDisc.rotation.x = -Math.PI / 2;
    inkDisc.scale.set(w * 0.5, 0.72, 1);
    inkDisc.position.set(wx, floorY + 0.025, 0);
    inkDisc.renderOrder = 2;
    root.add(inkDisc);

    // Moving stamp head group.
    const headGroup = new THREE.Group();
    const baseWood = part(HEAD_GEO, 0x7b3326, { outline: 0.022, castShadow: true });
    baseWood.scale.set(w, headH, 1);
    headGroup.add(baseWood);

    const goldBand = part(PAD_GEO, 0xf2c54b, { outline: 0.015, emissive: 0x3b2606, castShadow: false });
    goldBand.scale.set(w, 1, 1);
    goldBand.position.y = headH * 0.32;
    headGroup.add(goldBand);

    const rubberPad = part(PAD_GEO, 0xd62b3e, { outline: 0.015, castShadow: false });
    rubberPad.scale.set(w * 0.96, 1, 0.96);
    rubberPad.position.y = -headH * 0.48;
    headGroup.add(rubberPad);

    // Sculpted mahogany & gold handle rising off the top deck.
    const stem = part(HANDLE_STEM_GEO, 0x8f3d2c, { outline: 0.018, castShadow: true });
    stem.position.set(0, headH * 0.5 + 0.65, -0.32);
    headGroup.add(stem);

    const knob = part(HANDLE_KNOB_GEO, 0xf4c84d, { outline: 0.02, emissive: 0x3b2606, castShadow: true });
    knob.position.set(0, headH * 0.5 + 1.48, -0.32);
    headGroup.add(knob);

    // Twin vertical brass pistons connecting the stamp upward into the clouds.
    const pistons: THREE.Mesh[] = [];
    for (const px of [-w * 0.36, w * 0.36]) {
      const p = part(PISTON_GEO, 0xd8a846, { outline: 0.012, castShadow: false });
      p.position.set(px, headH * 0.5 + 3.2, -0.58);
      p.scale.set(1, 6.4, 1);
      headGroup.add(p);
      pistons.push(p);
    }

    const stasisMat = new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0,
      wireframe: true,
      depthWrite: false,
    });
    const stasisBox = new THREE.Mesh(STASIS_GEO, stasisMat);
    stasisBox.scale.set(w, headH, 1);
    stasisBox.visible = false;
    headGroup.add(stasisBox);

    root.add(headGroup);

    // Subtle brass plaque accent on the front face.
    const plaqueMat = toon(0xfff4d6, { emissive: 0x3b2b10 });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, headH * 0.42, 0.08), plaqueMat);
    plaque.position.set(0, 0, 1.02);
    headGroup.add(plaque);

    return {
      object: root,
      update(_alpha, t) {
        const hy = toY(stamp.bottomY) + headH * 0.5;
        let shakeX = 0;
        let squash = 1;
        if (stamp.state === 'telegraph') {
          shakeX = Math.sin(t * 48) * 0.06 * stamp.telegraphProgress;
        }
        const bounceAge = (t * 1000 - stamp.lastBounceAt) / 1000;
        if (bounceAge >= 0 && bounceAge < 0.45) {
          squash = 1 + Math.sin(bounceAge * 26) * Math.exp(-bounceAge * 6) * 0.16;
        }
        headGroup.position.set(wx + shakeX, hy, 0);
        headGroup.scale.set(1 / Math.sqrt(squash), squash, 1);

        // Floor target telegraph pulse.
        const pulse = stamp.state === 'telegraph' ? 0.5 + 0.5 * Math.sin(t * 20) : 0.25;
        targetMat.opacity =
          stamp.state === 'telegraph'
            ? 0.35 + stamp.telegraphProgress * 0.55 + pulse * 0.12
            : stamp.state === 'slam'
              ? 0.95
              : stamp.state === 'jammed'
                ? 0.18
                : 0.22;
        const ringScale = stamp.state === 'telegraph' ? 1 - stamp.telegraphProgress * 0.18 : 1;
        targetRing.scale.set(w * 0.56 * ringScale, 0.85 * ringScale, 1);
        inkMat.opacity = stamp.inkAlpha * 0.62;

        stasisBox.visible = stamp.frozen;
        stasisMat.opacity = stamp.frozen ? 0.55 + 0.18 * Math.sin(t * 6) : 0;
        void pistons;
      },
      dispose() {
        targetMat.dispose();
        inkMat.dispose();
        stasisMat.dispose();
        plaque.geometry.dispose();
        plaqueMat.dispose();
      },
    };
  },
};

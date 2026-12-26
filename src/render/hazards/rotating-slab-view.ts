import * as THREE from 'three';
import type { RotatingSlab } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { buildSupportColumn } from '../grounding';
import { outline, part, toonRamp } from '../materials';
import type { HazardView } from './view';

const SLAB_GEO = new THREE.BoxGeometry(1, 1, 1.56);
const AXLE_GEO = new THREE.CylinderGeometry(0.46, 0.52, 1.92, 10);
const CAP_GEO = new THREE.CylinderGeometry(0.3, 0.3, 2.08, 8);
const GEAR_TOOTH_GEO = new THREE.BoxGeometry(0.18, 0.26, 0.36);
const ARROW_GEO = new THREE.ConeGeometry(0.18, 0.38, 3);
const RIM_GEO = new THREE.BoxGeometry(0.98, 0.22, 1.64);
const BRACKET_GEO = new THREE.BoxGeometry(0.75, 0.68, 0.65);
const STASIS_GEO = new THREE.BoxGeometry(1.06, 1.32, 1.72);

/**
 * Massive carved sandstone temple slab rotating on a grounded sandstone pedestal & toothed bronze
 * gear axle. Features toon ink outlines, carved golden reliefs, directional launch arrows,
 * and a crisp cyan-gold Chrono stasis shell when frozen.
 */
export const ROTATING_SLAB_VIEW: HazardView<RotatingSlab> = {
  build(slab, sim, scene) {
    // Grounded sandstone pedestal column supporting the axle housing into terrain (or underlying platform).
    const col = buildSupportColumn(sim, slab.pivotX, toY(slab.pivotY) - 0.14, -0.96, 'sandstone');
    const bracket = part(BRACKET_GEO, 0x8f5d2c, { outline: 0.016, castShadow: true });
    bracket.position.set(toX(slab.pivotX), toY(slab.pivotY), -0.78);
    col.add(bracket);
    scene.decor.add(col);
  },

  follow(slab) {
    const object = new THREE.Group();
    const lenU = toLen(slab.length);
    const thickU = toLen(slab.thickness);

    // Visible toothed bronze gear axle & carved sun-gold hub at pivot.
    const axle = part(AXLE_GEO, 0xa8742a, { outline: 0.024, castShadow: true });
    axle.rotation.x = Math.PI / 2;
    const gearRing = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tooth = part(GEAR_TOOTH_GEO, 0xc78f34, { outline: 0.012, castShadow: false });
      tooth.position.set(Math.cos(a) * 0.52, Math.sin(a) * 0.52, -0.45);
      tooth.rotation.z = a - Math.PI / 2;
      gearRing.add(tooth);
    }
    const cap = part(CAP_GEO, 0xf2c954, { outline: 0.018 });
    cap.rotation.x = Math.PI / 2;
    object.add(axle, gearRing, cap);

    // Rotating carved stone deck matching the physics collider exactly (with proper toon ink outline!).
    const deck = new THREE.Group();
    const stoneMat = new THREE.MeshToonMaterial({ color: 0xd9b37c, gradientMap: toonRamp });
    const stone = new THREE.Mesh(SLAB_GEO, stoneMat);
    stone.scale.set(lenU, thickU, 1);
    stone.castShadow = true;
    stone.receiveShadow = true;
    outline(stone, 0.022);
    deck.add(stone);

    // Carved gold trim band along both top & bottom faces (continuous slabs flip 180 deg).
    for (const face of [-1, 1] as const) {
      const trim = part(RIM_GEO, face > 0 ? 0xe8b84b : 0xb88238, { outline: 0.014 });
      trim.scale.set(lenU, 1, 1);
      trim.position.y = face * thickU * 0.44;
      deck.add(trim);
    }

    // Outlined directional golden chevrons near both ends to show rotation direction & launch edge cleanly.
    const chevrons: THREE.Object3D[] = [];
    for (const side of [-1, 1] as const) {
      const arrow = part(ARROW_GEO, 0xffe066, { outline: 0.012, emissive: 0x4a3108, castShadow: false });
      arrow.position.set(side * lenU * 0.38, 0, 0.84);
      deck.add(arrow);
      chevrons.push(arrow);
    }

    // Translucent cyan Chrono stasis shell matching MovingPlatform / SunPendulum visual language.
    const stasisMat = new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const stasisShell = new THREE.Mesh(STASIS_GEO, stasisMat);
    stasisShell.scale.set(lenU, thickU, 1);
    stasisShell.visible = false;
    deck.add(stasisShell);

    object.add(deck);

    return {
      object,
      update(_sim, _dt, t) {
        object.position.set(toX(slab.pivotX), toY(slab.pivotY), 0);
        // Sim angle is clockwise-positive (y down); Three.js rotation.z is counter-clockwise (y up).
        deck.rotation.z = -slab.angle;
        gearRing.rotation.z = -slab.angle * 1.5;
        cap.rotation.y = -slab.angle * 2;

        // Point chevrons in the current vertical direction of motion of each end!
        const movingDir = slab.frozen ? 0 : Math.sign(slab.omega);
        for (let i = 0; i < chevrons.length; i++) {
          const side = i === 0 ? -1 : 1;
          const goingUp = -side * movingDir > 0;
          chevrons[i].rotation.z = goingUp ? 0 : Math.PI;
          const pulse = slab.frozen ? 0.72 : 0.84 + 0.22 * Math.sin(t * 7 + i);
          chevrons[i].scale.setScalar(pulse);
        }

        if (slab.frozen) {
          stoneMat.color.setHex(0xbbeeff);
          stasisShell.visible = true;
          stasisMat.opacity = 0.24 + 0.08 * Math.sin(t * 7);
        } else {
          stoneMat.color.setHex(0xd9b37c);
          stasisShell.visible = false;
        }
      },
      dispose() {
        stoneMat.dispose();
        stasisMat.dispose();
      },
    };
  },
};

import * as THREE from 'three';
import { evalQuadBezier, type PneumaticSoulTube } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

const RIM_GEO = new THREE.TorusGeometry(0.68, 0.16, 10, 20);
const NOZZLE_GEO = new THREE.CylinderGeometry(0.55, 0.72, 0.58, 14);
const FAN_BLADE_GEO = new THREE.BoxGeometry(0.95, 0.14, 0.08);
const SWITCH_BOX_GEO = new THREE.BoxGeometry(0.85, 0.62, 0.52);
const LEVER_GEO = new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8);
const KNOB_GEO = new THREE.SphereGeometry(0.2, 10, 8);
const ZIP_RING_GEO = new THREE.TorusGeometry(0.62, 0.07, 8, 18);

function buildPipeTube(p0: { x: number; y: number }, p1: { x: number; y: number }, p2: { x: number; y: number }, z: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const pt = evalQuadBezier(p0, p1, p2, i / 18);
    pts.push(new THREE.Vector3(toX(pt.x), toY(pt.y), z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 24, 0.44, 10, false);
}

/**
 * 3D view for Heaven HR Pneumatic Soul-Tube:
 * - Gleaming brass suction mouth with spinning vacuum fan blades
 * - Dual translucent golden-glass curved sky-pipes (REJECT in warm amber-red, EXPRESS UP in radiant emerald-gold)
 * - Overhead Brass Diverter Lever that flips visibly and lights up green when set to EXPRESS UP!
 */
export const SOUL_TUBE_VIEW: HazardView<PneumaticSoulTube> = {
  follow(tube) {
    const root = new THREE.Group();
    const ix = toX(tube.intake.x);
    const iy = toY(tube.intake.y);
    const dx = toX(tube.diverter.x);
    const dy = toY(tube.diverter.y);

    // Dual curved translucent glass pipes behind the lane.
    const rejectGeo = buildPipeTube(tube.intake, tube.rejectCtrl, tube.rejectExit, -0.35);
    const expressGeo = buildPipeTube(tube.intake, tube.expressCtrl, tube.expressExit, -0.25);

    const rejectMat = new THREE.MeshBasicMaterial({
      color: 0xff7b63,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const expressMat = new THREE.MeshBasicMaterial({
      color: 0x5ef2a8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const rejectPipe = new THREE.Mesh(rejectGeo, rejectMat);
    const expressPipe = new THREE.Mesh(expressGeo, expressMat);
    rejectPipe.renderOrder = 2;
    expressPipe.renderOrder = 2;
    root.add(rejectPipe, expressPipe);

    // Brass suction intake funnel + spinning turbine fan.
    const intakeGroup = new THREE.Group();
    intakeGroup.position.set(ix, iy, 0);
    const mouth = part(NOZZLE_GEO, 0xdba53d, { outline: 0.02, castShadow: true });
    mouth.rotation.z = Math.PI / 2;
    intakeGroup.add(mouth);

    const rim = part(RIM_GEO, 0xf7d469, { outline: 0.016, emissive: 0x3b2608, castShadow: false });
    rim.rotation.y = Math.PI / 2;
    rim.position.x = -0.28;
    intakeGroup.add(rim);

    const fan = new THREE.Group();
    fan.position.x = -0.14;
    for (let i = 0; i < 3; i++) {
      const blade = part(FAN_BLADE_GEO, 0xfff3c8, { outline: 0.01, castShadow: false });
      blade.rotation.z = (i * Math.PI) / 3;
      blade.rotation.y = Math.PI / 2;
      fan.add(blade);
    }
    intakeGroup.add(fan);
    root.add(intakeGroup);

    // Brass nozzle caps at both exits.
    for (const [pt, col] of [
      [tube.rejectExit, 0xd6453d],
      [tube.expressExit, 0x34c77b],
    ] as const) {
      const cap = part(RIM_GEO, col, { outline: 0.018, castShadow: false });
      cap.position.set(toX(pt.x), toY(pt.y), -0.15);
      cap.scale.setScalar(0.88);
      root.add(cap);
    }

    // Overhead Brass Diverter Switch box + animated lever.
    const switchGroup = new THREE.Group();
    switchGroup.position.set(dx, dy, -0.12);
    const housing = part(SWITCH_BOX_GEO, 0xc79234, { outline: 0.018, castShadow: true });
    switchGroup.add(housing);

    const leverPivot = new THREE.Group();
    leverPivot.position.set(0, 0.24, 0.14);
    const lever = part(LEVER_GEO, 0xf2dc9b, { outline: 0.014, castShadow: false });
    lever.position.y = 0.45;
    leverPivot.add(lever);

    const knobMat = new THREE.MeshBasicMaterial({ color: 0xff4c4c });
    const knob = new THREE.Mesh(KNOB_GEO, knobMat);
    knob.position.y = 0.94;
    leverPivot.add(knob);
    switchGroup.add(leverPivot);
    root.add(switchGroup);

    // Glowing swoosh halo tracking Gary while he zips visibly inside the glass tube!
    const zipMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const zipRing = new THREE.Mesh(ZIP_RING_GEO, zipMat);
    zipRing.renderOrder = 5;
    zipRing.visible = false;
    root.add(zipRing);

    return {
      object: root,
      update(_alpha, t) {
        const isExpress = tube.route === 'express';
        if (!tube.frozen && !tube.plugged) {
          fan.rotation.x += isExpress ? 0.34 : 0.22;
        }
        const targetAngle = isExpress ? -0.58 : 0.58;
        leverPivot.rotation.z += (targetAngle - leverPivot.rotation.z) * 0.22;
        knobMat.color.setHex(isExpress ? 0x4cff9b : 0xff4c4c);

        rejectMat.opacity = isExpress ? 0.14 : 0.38 + 0.08 * Math.sin(t * 6);
        expressMat.opacity = isExpress ? 0.48 + 0.12 * Math.sin(t * 8) : 0.16;

        zipRing.visible = tube.state === 'zipping';
        if (zipRing.visible) {
          zipRing.position.set(toX(tube.zipPos.x), toY(tube.zipPos.y), 0.15);
          zipRing.scale.setScalar(1 + 0.18 * Math.sin(t * 28));
          zipMat.color.setHex(isExpress ? 0x5ef2a8 : 0xff9b7a);
          zipMat.opacity = 0.85;
        }
      },
      dispose() {
        rejectGeo.dispose();
        expressGeo.dispose();
        rejectMat.dispose();
        expressMat.dispose();
        knobMat.dispose();
        zipMat.dispose();
      },
    };
  },
};

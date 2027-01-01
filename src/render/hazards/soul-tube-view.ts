import * as THREE from 'three';
import { evalQuadBezier, type PneumaticSoulTube } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

const RIM_GEO = new THREE.TorusGeometry(0.68, 0.16, 10, 20);
const NOZZLE_GEO = new THREE.CylinderGeometry(0.55, 0.72, 0.58, 14);
const FAN_BLADE_GEO = new THREE.BoxGeometry(0.95, 0.14, 0.08);
const SWITCH_BOX_GEO = new THREE.BoxGeometry(0.95, 0.68, 0.56);
const LAMP_GEO = new THREE.SphereGeometry(0.18, 10, 8);
const LEVER_GEO = new THREE.CylinderGeometry(0.09, 0.09, 1.05, 8);
const KNOB_GEO = new THREE.SphereGeometry(0.24, 10, 8);
const ZIP_RING_GEO = new THREE.TorusGeometry(0.62, 0.08, 8, 18);

function buildPipeTube(p0: { x: number; y: number }, p1: { x: number; y: number }, p2: { x: number; y: number }, z: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const pt = evalQuadBezier(p0, p1, p2, i / 20);
    pts.push(new THREE.Vector3(toX(pt.x), toY(pt.y), z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 28, 0.46, 10, false);
}

/** Scrolling GLSL directional chevron shader so REJECT vs EXPRESS UP tubes read at a glance! */
function makeTubeFlowMat(
  baseHex: number,
  arrowHex: number,
): { mat: THREE.ShaderMaterial; uniforms: { uTime: { value: number }; uActive: { value: number } } } {
  const uniforms = {
    uTime: { value: 0 },
    uActive: { value: 0 },
    uBase: { value: new THREE.Color(baseHex) },
    uArrow: { value: new THREE.Color(arrowHex) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    // FrontSide prevents opaque brass seam bands from z-fighting across front/back pipe walls.
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uActive;
      uniform vec3 uBase, uArrow;
      varying vec2 vUv;
      void main() {
        // vUv.x runs 0->1 along the pipe from intake to exit; vUv.y wraps around circumference.
        float vWrap = abs(fract(vUv.y * 2.0) - 0.5) * 2.0;
        float speed = mix(0.6, 2.4, uActive);
        float phase = fract(vUv.x * 7.5 - uTime * speed - vWrap * 0.28);
        float chev = smoothstep(0.08, 0.22, phase) * (1.0 - smoothstep(0.42, 0.56, phase));
        float rim = smoothstep(0.0, 0.18, vWrap) * 0.25;
        vec3 col = mix(uBase, uArrow, chev * (0.55 + 0.45 * uActive) + rim);
        float alpha = mix(0.18, 0.62, uActive) + chev * mix(0.1, 0.34, uActive);
        float glass = pow(abs(cos(vUv.y * 6.283185)), 14.0);
        float seam = abs(fract(vUv.x * 5.0 + .5) - .5);
        col = mix(col, vec3(.77,1.,1.),glass*.75);
        alpha += glass*.42;
        if (vUv.x > 0.08 && vUv.x < 0.92 && seam < .063) {
          col = seam < .027 ? vec3(1.,.72,.32) : vec3(.34,.15,.055);
          alpha = .98;
        }
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

/**
 * 3D view for Heaven HR Pneumatic Soul-Tube:
 * - Gleaming brass suction mouth with spinning vacuum fan blades
 * - Dual curved glass sky-pipes with scrolling directional chevrons (crimson REJECT vs emerald EXPRESS UP)
 * - Overhead Brass Diverter Switch box with glowing red/green status lamp and animated lever
 */
export const SOUL_TUBE_VIEW: HazardView<PneumaticSoulTube> = {
  follow(tube) {
    const root = new THREE.Group();
    const ix = toX(tube.intake.x);
    const iy = toY(tube.intake.y);
    const dx = toX(tube.diverter.x);
    const dy = toY(tube.diverter.y);

    // Dual curved directional-flow glass pipes behind the lane.
    const rejectGeo = buildPipeTube(tube.intake, tube.rejectCtrl, tube.rejectExit, -0.45);
    const expressGeo = buildPipeTube(tube.intake, tube.expressCtrl, tube.expressExit, -0.25);

    const { mat: rejectMat, uniforms: rejectUniforms } = makeTubeFlowMat(0xc9382e, 0xffb38a);
    const { mat: expressMat, uniforms: expressUniforms } = makeTubeFlowMat(0x169c5b, 0xa8ffcf);
    const rejectPipe = new THREE.Mesh(rejectGeo, rejectMat);
    const expressPipe = new THREE.Mesh(expressGeo, expressMat);
    rejectPipe.renderOrder = 2;
    expressPipe.renderOrder = 3;
    root.add(rejectPipe, expressPipe);
    for (const [ctrl,exit] of [[tube.rejectCtrl,tube.rejectExit],[tube.expressCtrl,tube.expressExit]]) {
      for(const u of [.4,.8]){
        const p = evalQuadBezier(tube.intake,ctrl,exit,u);
        const bracket = part(LEVER_GEO,0x61432e,{outline:.012,castShadow:false});
        bracket.rotation.x=Math.PI/2;
        // Stop cleanly behind the glass pipe wall so brackets never poke through the tube tip.
        bracket.scale.set(1.3,5.0,1.3);
        bracket.position.set(toX(p.x),toY(p.y),-3.75);
        root.add(bracket);
      }
    }

    // Brass suction intake funnel + spinning turbine fan + grounded brass pedestal collar.
    const intakeGroup = new THREE.Group();
    intakeGroup.position.set(ix, iy, 0);
    const baseFoot = part(SWITCH_BOX_GEO, 0x8f6224, { outline: 0.018, castShadow: true });
    baseFoot.scale.set(0.82, 0.56, 1.18);
    baseFoot.position.set(0.18, -0.52, -0.08);
    intakeGroup.add(baseFoot);
    const mouth = part(NOZZLE_GEO, 0xdba53d, { outline: 0.022, castShadow: true });
    mouth.rotation.z = Math.PI / 2;
    intakeGroup.add(mouth);

    const rim = part(RIM_GEO, 0xf7d469, { outline: 0.018, emissive: 0x3b2608, castShadow: false });
    rim.rotation.y = Math.PI / 2;
    rim.position.x = -0.28;
    intakeGroup.add(rim);

    // Live color-coded suction glow ring right on the intake mouth (crimson REJECT vs emerald EXPRESS UP).
    const intakeGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff453a,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const intakeGlow = new THREE.Mesh(ZIP_RING_GEO, intakeGlowMat);
    intakeGlow.rotation.y = Math.PI / 2;
    intakeGlow.position.x = -0.4;
    intakeGlow.scale.setScalar(1.12);
    intakeGroup.add(intakeGlow);

    const suctionRingMat = new THREE.MeshBasicMaterial({
      color: 0xff453a,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const suctionRing = new THREE.Mesh(ZIP_RING_GEO, suctionRingMat);
    suctionRing.rotation.y = Math.PI / 2;
    suctionRing.position.x = -0.75;
    intakeGroup.add(suctionRing);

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

    // Brass nozzle collars at both exits (separated radially and in Z so rings never z-fight).
    for (const [pt, col, zOff] of [
      [tube.rejectExit, 0xd63b33, -0.36],
      [tube.expressExit, 0x22c56e, -0.16],
    ] as const) {
      const cap = part(RIM_GEO, col, { outline: 0.022, castShadow: false });
      cap.position.set(toX(pt.x), toY(pt.y), zOff);
      cap.scale.setScalar(0.92);
      root.add(cap);
      const innerBrass = part(RIM_GEO, 0xf2c952, { outline: 0.012, castShadow: false });
      innerBrass.position.set(toX(pt.x), toY(pt.y), zOff + 0.14);
      innerBrass.scale.setScalar(0.54);
      root.add(innerBrass);
    }

    // Overhead Brass Diverter Switch box anchored to the spire wall + glowing status lamp + animated lever.
    const switchGroup = new THREE.Group();
    switchGroup.position.set(dx, dy, -0.05);
    const wallStrut = part(LEVER_GEO, 0x6b4a26, { outline: 0.014, castShadow: false });
    wallStrut.rotation.x = Math.PI / 2;
    wallStrut.scale.set(1.9, 2.75, 1.9);
    wallStrut.position.set(0, 0, -1.55);
    switchGroup.add(wallStrut);
    const wallPlate = part(SWITCH_BOX_GEO, 0x263454, { outline: 0.016, castShadow: false });
    wallPlate.scale.set(1.16, 1.18, 0.32);
    wallPlate.position.set(0, 0, -0.34);
    switchGroup.add(wallPlate);
    const housing = part(SWITCH_BOX_GEO, 0xb88228, { outline: 0.022, castShadow: true });
    switchGroup.add(housing);

    const lampMat = new THREE.MeshBasicMaterial({ color: 0xff453a });
    const lamp = new THREE.Mesh(LAMP_GEO, lampMat);
    lamp.position.set(0, -0.06, 0.32);
    switchGroup.add(lamp);

    const leverPivot = new THREE.Group();
    leverPivot.position.set(0, 0.28, 0.14);
    const lever = part(LEVER_GEO, 0xf7e3a8, { outline: 0.016, castShadow: false });
    lever.position.y = 0.48;
    leverPivot.add(lever);

    const knobMat = new THREE.MeshBasicMaterial({ color: 0xff453a });
    const knob = new THREE.Mesh(KNOB_GEO, knobMat);
    knob.position.y = 1.02;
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
      update(_sim, _dt, t) {
        const isExpress = tube.route === 'express';
        if (!tube.frozen && !tube.plugged) {
          fan.rotation.x += isExpress ? 0.34 : 0.22;
        }
        const targetAngle = isExpress ? -0.62 : 0.62;
        leverPivot.rotation.z += (targetAngle - leverPivot.rotation.z) * 0.22;
        const activeCol = isExpress ? 0x3dff92 : 0xff453a;
        knobMat.color.setHex(activeCol);
        lampMat.color.setHex(activeCol);
        intakeGlowMat.color.setHex(activeCol);
        suctionRingMat.color.setHex(activeCol);
        const pullPhase = tube.frozen || tube.plugged ? 0 : (t * (isExpress ? 2.6 : 1.5)) % 1;
        suctionRing.visible = !tube.frozen && !tube.plugged;
        suctionRing.position.x = -1.25 + pullPhase * 0.9;
        suctionRing.scale.setScalar(1.38 - pullPhase * 0.52);
        suctionRingMat.opacity = Math.sin(pullPhase * Math.PI) * (isExpress ? 0.65 : 0.42);

        const flowTime = tube.frozen ? 0 : t;
        rejectUniforms.uTime.value = flowTime;
        expressUniforms.uTime.value = flowTime;
        rejectUniforms.uActive.value += ((isExpress ? 0 : 1) - rejectUniforms.uActive.value) * 0.2;
        expressUniforms.uActive.value += ((isExpress ? 1 : 0) - expressUniforms.uActive.value) * 0.2;

        zipRing.visible = tube.state === 'zipping';
        if (zipRing.visible) {
          zipRing.position.set(toX(tube.zipPos.x), toY(tube.zipPos.y), 0.15);
          zipRing.scale.setScalar(1 + 0.18 * Math.sin(t * 28));
          zipMat.color.setHex(isExpress ? 0x5ef2a8 : 0xff9b7a);
          zipMat.opacity = 0.88;
        }
      },
      dispose() {
        rejectGeo.dispose();
        expressGeo.dispose();
        rejectMat.dispose();
        expressMat.dispose();
        lampMat.dispose();
        knobMat.dispose();
        intakeGlowMat.dispose();
        suctionRingMat.dispose();
        zipMat.dispose();
      },
    };
  },
};

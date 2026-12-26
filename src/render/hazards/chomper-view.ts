import * as THREE from 'three';
import type { ChomperPlant } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { glowsEnabled, makeGlowMesh, part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries (reused across all Chomper Plants).
const BULB_SKIRT_GEO = new THREE.CylinderGeometry(0.32, 0.54, 0.82, 8);
const STEM_GEO = new THREE.CylinderGeometry(0.16, 0.24, 0.92, 8);
const LEAF_GEO = new THREE.ConeGeometry(0.32, 0.72, 5);
const JAW_GEO = new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54);
const TOOTH_GEO = new THREE.ConeGeometry(0.08, 0.22, 4);
const BERRY_STEM_GEO = new THREE.CylinderGeometry(0.028, 0.036, 0.45, 5);
const BERRY_GEO = new THREE.SphereGeometry(0.18, 10, 8);
const CLOG_ROCK_GEO = new THREE.DodecahedronGeometry(0.38, 0);
const VINE_GEO = new THREE.CylinderGeometry(0.055, 0.075, 1, 6);

function makeJawHalf(isTop: boolean): THREE.Group {
  const g = new THREE.Group();
  const outer = part(JAW_GEO, 0x269e4f, { outline: 0.022, castShadow: true });
  if (!isTop) outer.rotation.x = Math.PI;
  outer.scale.set(1.15, 0.85, 0.92);
  g.add(outer);

  const mouth = part(JAW_GEO, 0xd63654, { outline: false, castShadow: false, side: THREE.DoubleSide });
  if (!isTop) mouth.rotation.x = Math.PI;
  mouth.scale.set(1.02, 0.72, 0.8);
  g.add(mouth);

  // Cartoon serrated white teeth along the rim.
  for (const [tx, tz] of [
    [-0.44, 0.24],
    [-0.22, 0.42],
    [0.05, 0.46],
    [0.3, 0.36],
    [0.46, 0.16],
    [-0.28, -0.34],
    [0.2, -0.36],
  ] as const) {
    const tooth = part(TOOTH_GEO, 0xfff8e6, { outline: 0.012, castShadow: false });
    tooth.position.set(tx, isTop ? -0.05 : 0.05, tz);
    tooth.rotation.x = isTop ? Math.PI : 0;
    g.add(tooth);
  }
  return g;
}

/**
 * Stylized cartoon carnivorous Chomper Plant with a glowing bobbing berry lure,
 * quivering jaws during windup, a snappy bite, and a wedged boulder when clogged.
 */
export const CHOMPER_VIEW: HazardView<ChomperPlant> = {
  follow(chomper) {
    const root = new THREE.Group();

    // Buried root bulb extending -0.65u underground + base leaves so steep 22 deg slopes never float.
    const base = new THREE.Group();
    const bulb = part(BULB_SKIRT_GEO, 0x1b6639, { outline: 0.016, castShadow: false });
    bulb.position.y = -0.32;
    base.add(bulb);
    for (let i = 0; i < 4; i++) {
      const leaf = part(LEAF_GEO, i % 2 ? 0x1e8048 : 0x2fa85a, { outline: 0.016, castShadow: false });
      const ang = (i * Math.PI) / 2 + 0.4;
      leaf.position.set(Math.cos(ang) * 0.36, 0.12, Math.sin(ang) * 0.28);
      leaf.rotation.set(Math.sin(ang) * 0.9, 0, -Math.cos(ang) * 0.9);
      base.add(leaf);
    }
    const stem = part(STEM_GEO, 0x248f4c, { outline: 0.018, castShadow: true });
    stem.position.y = 0.46;
    base.add(stem);
    root.add(base);

    // Head pivot (faces chomper.facing: -1 looks left downhill toward Gary).
    const head = new THREE.Group();
    head.position.set(0, 0.96, 0);
    head.rotation.y = chomper.facing < 0 ? Math.PI : 0;

    const topJaw = makeJawHalf(true);
    const botJaw = makeJawHalf(false);
    head.add(topJaw, botJaw);

    // Glowing bobbing berry dangling slightly out in front of the mouth.
    const berryPivot = new THREE.Group();
    berryPivot.position.set(0.45, 0.36, 0);
    const bStem = part(BERRY_STEM_GEO, 0x3ec45a, { outline: 0.012, castShadow: false });
    bStem.position.set(0.08, -0.14, 0);
    bStem.rotation.z = -0.35;
    const berry = part(BERRY_GEO, 0xff5a7a, { outline: 0.016, emissive: 0xff2e58, castShadow: false });
    berry.position.set(0.16, -0.32, 0);
    const berryGlow = makeGlowMesh(0.46, 0xff4f7a, 0.42);
    berryGlow.name = 'chomperBerryGlow';
    berryGlow.visible = glowsEnabled();
    berryGlow.position.set(0.16, -0.32, 0.06);
    berryPivot.add(bStem, berry, berryGlow);
    head.add(berryPivot);

    // Wedged boulder shown when clogged (Jawbreaker / rock feed).
    const clogRock = part(CLOG_ROCK_GEO, 0x8f8880, { outline: 0.02, castShadow: false });
    clogRock.position.set(0.18, 0.02, 0);
    clogRock.visible = false;
    head.add(clogRock);

    root.add(head);

    // Taut cartoon green vine tongue stretching from the Chomper's mouth to Gary during tug-of-war reeling.
    const vineMat = new THREE.MeshBasicMaterial({ color: 0x3ec45a });
    const vine = new THREE.Mesh(VINE_GEO, vineMat);
    vine.visible = false;
    root.add(vine);

    return {
      object: root,
      update(sim, _dt, t) {
        const vx = toX(chomper.x);
        const vy = toY(chomper.groundY);
        root.position.set(vx, vy, 0);

        const stunned = chomper.stunned(sim.now);
        const clogged = chomper.state === 'clogged';
        clogRock.visible = clogged;
        berryPivot.visible = !clogged && !stunned;

        let openAngle = 0.48 + Math.sin(t * 2.6 + chomper.id) * 0.08;
        let shakeX = 0;
        let headTilt = Math.sin(t * 2.1 + chomper.id) * 0.06;

        if (clogged) {
          // Comically chewing on the wedged rock!
          const chew = Math.abs(Math.sin(t * 7.5 + chomper.id));
          openAngle = 0.32 + chew * 0.16;
          clogRock.rotation.set(t * 0.8, t * 1.1, 0);
          headTilt = Math.sin(t * 7.5) * 0.1;
        } else if (stunned) {
          // Blasted shut & drooping from a Gust.
          openAngle = 0.04;
          headTilt = -0.35 + Math.sin(t * 10) * 0.05;
        } else if (chomper.state === 'windup') {
          const p = chomper.windupProgress;
          openAngle = 0.65 + p * 0.45;
          shakeX = Math.sin(t * 52 + chomper.id) * 0.06 * (0.3 + p);
          headTilt = 0.15 + p * 0.2;
        } else if (chomper.state === 'reeling') {
          const p = chomper.reelProgress;
          openAngle = 0.82 + 0.18 * Math.sin(t * 24) + p * 0.25;
          shakeX = Math.sin(t * 42 + chomper.id) * 0.05;
          headTilt = 0.18 + 0.12 * Math.sin(t * 24);
        } else if (chomper.state === 'snap') {
          openAngle = 0.02;
          headTilt = -0.18;
        } else if (chomper.state === 'chewing') {
          openAngle = 0.08 + Math.abs(Math.sin(t * 14)) * 0.24;
          headTilt = Math.sin(t * 14) * 0.08;
        }

        head.position.set(shakeX, 0.96 + Math.sin(t * 3 + chomper.id) * 0.03, 0);
        head.rotation.z = headTilt;
        topJaw.rotation.z = openAngle;
        botJaw.rotation.z = -openAngle * 0.8;

        const ve = chomper.vineEnd;
        if (ve && chomper.state !== 'clogged') {
          const m = chomper.mouthPos;
          const dx = toX(ve.x) - toX(m.x);
          const dy = toY(ve.y) - toY(m.y);
          const len = Math.max(0.08, Math.hypot(dx, dy));
          vine.visible = true;
          vine.position.set(toX(m.x) - vx + dx * 0.5, toY(m.y) - vy + dy * 0.5, 0.12);
          vine.scale.set(1 + Math.sin(t * 36) * 0.12, len, 1);
          vine.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
        } else {
          vine.visible = false;
        }

        if (berryPivot.visible) {
          berryPivot.rotation.z = Math.sin(t * 4.2 + chomper.id) * 0.18;
          const pulse = 1 + Math.sin(t * 6.5 + chomper.id) * 0.12;
          berry.scale.setScalar(pulse);
          berryGlow.visible = glowsEnabled();
          if (berryGlow.visible) {
            berryGlow.scale.setScalar(0.46 * pulse);
            berryGlow.material.opacity = 0.34 + 0.14 * Math.sin(t * 6.5 + chomper.id);
          }
        }
      },
      dispose() {
        berryGlow.material.dispose();
        vineMat.dispose();
      },
    };
  },
};

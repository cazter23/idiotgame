import * as THREE from 'three';
import type { StormCloud } from '../../sim/hazards';
import { GARY, STORM } from '../../sim/config';
import { toLen, toX, toY } from '../coords';
import { activeGarys } from '../mountain-kit';
import { makeSparkle, makeStormCloud } from '../models';
import type { HazardView } from './view';

/** How long a bolt stays on screen (ms of game time). */
const BOLT_MS = 350;
/** Kinks in a bolt. */
const BOLT_STEPS = 9;

export const STORM_VIEW: HazardView<StormCloud> = {
  follow(storm) {
    const object = new THREE.Group();
    const cloud = makeStormCloud();
    object.add(cloud);
    const sparkles = cloud.children.filter((c) => c.name === 'sparkle');
    const rainStreaks = cloud.children.filter((c) => c.name === 'rainStreak');
    const rainBaseX = rainStreaks.map((r) => r.position.x);
    const chargeGlow = cloud.getObjectByName('chargeGlow') as THREE.Mesh | undefined;
    const chargeGlowMat = chargeGlow?.material as THREE.MeshBasicMaterial | undefined;

    // The bolt: a bright core and a soft glow, each a strip of quads along a jagged line. Made for this cloud
    // (redrawn for every bolt), so freed in dispose().
    const core = boltStrip(0xfffbe0, 1);
    const glow = boltStrip(0xffd23f, 0.55);
    glow.mesh.renderOrder = 3;
    core.mesh.renderOrder = 4;
    object.add(glow.mesh, core.mesh);
    let drawnFor = -1;

    // Sparks fizzing round his raised hands while it charges: the warning.
    const fizz = Array.from({ length: 3 }, () => makeSparkle());
    for (const f of fizz) object.add(f);

    // Diegetic lightning-rod stake & ground chalk target preview while learning (driven by sim's recommendedRodHeight).
    let rodGuide: THREE.Group | null = null;
    let rodGuideShaft: THREE.Mesh | null = null;
    let rodGuideRings: THREE.Mesh[] = [];
    let rodGuideCap: THREE.Group | null = null;
    let rodGuideMat: THREE.MeshBasicMaterial | null = null;
    let rodSoftMat: THREE.MeshBasicMaterial | null = null;
    let rodInkMat: THREE.MeshBasicMaterial | null = null;
    const guideDisposables: Array<{ dispose(): void }> = [];
    if (storm.def.rodHintX !== undefined) {
      rodGuide = new THREE.Group();
      const ringOuterGeo = new THREE.RingGeometry(0.46, 0.62, 24);
      const ringInnerGeo = new THREE.CircleGeometry(0.44, 24);
      const shaftGeo = new THREE.CylinderGeometry(0.08, 0.11, 1, 8, 1, true);
      const collarGeo = new THREE.TorusGeometry(0.24, 0.032, 6, 16);
      const boltBarGeo = new THREE.BoxGeometry(0.09, 0.28, 0.05);
      const capRingGeo = new THREE.TorusGeometry(0.32, 0.038, 6, 20);
      rodGuideMat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      rodSoftMat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      rodInkMat = new THREE.MeshBasicMaterial({
        color: 0x1b1d2b,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      guideDisposables.push(
        ringOuterGeo,
        ringInnerGeo,
        shaftGeo,
        collarGeo,
        boltBarGeo,
        capRingGeo,
        rodGuideMat,
        rodSoftMat,
        rodInkMat,
      );

      // Soft ground chalk target ring hugging the snow crest.
      const groundOuter = new THREE.Mesh(ringOuterGeo, rodGuideMat);
      groundOuter.rotation.x = -Math.PI / 2;
      groundOuter.position.y = 0.04;
      const groundFill = new THREE.Mesh(ringInnerGeo, rodInkMat);
      groundFill.rotation.x = -Math.PI / 2;
      groundFill.position.y = 0.03;
      rodGuide.add(groundFill, groundOuter);

      // Translucent silhouette pillar core + rising pulse collars showing target rod height.
      rodGuideShaft = new THREE.Mesh(shaftGeo, rodSoftMat);
      rodGuide.add(rodGuideShaft);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(collarGeo, rodGuideMat);
        ring.rotation.x = Math.PI / 2;
        ring.userData.slot = i;
        rodGuideRings.push(ring);
        rodGuide.add(ring);
      }

      // Floating lightning-bolt finial at recommended rod tip height.
      rodGuideCap = new THREE.Group();
      const capHalo = new THREE.Mesh(capRingGeo, rodSoftMat);
      capHalo.rotation.x = Math.PI / 2;
      const b1 = new THREE.Mesh(boltBarGeo, rodGuideMat);
      b1.position.set(-0.04, 0.16, 0.02);
      b1.rotation.z = -0.4;
      const b2 = new THREE.Mesh(boltBarGeo, rodGuideMat);
      b2.position.set(0.03, 0.01, 0.02);
      b2.rotation.z = 0.58;
      b2.scale.y = 0.65;
      const b3 = new THREE.Mesh(boltBarGeo, rodGuideMat);
      b3.position.set(-0.02, -0.14, 0.02);
      b3.rotation.z = -0.38;
      rodGuideCap.add(capHalo, b1, b2, b3);
      rodGuide.add(rodGuideCap);
      rodGuide.renderOrder = 3;
      rodGuide.visible = false;
      object.add(rodGuide);
    }

    let size = 1;
    return {
      object,
      update(sim, dt, t) {
        const now = sim.now;
        const c = storm.centre;
        const charge = storm.charge;
        // A blown-apart cloud shrinks away, and gathers again when it's ready.
        size += ((storm.scattered(now) ? 0.25 : 1) - size) * Math.min(1, dt * 3);
        cloud.scale.setScalar(size);
        // It bobs, and shudders harder as it charges.
        cloud.position.set(toX(c.x) + Math.sin(t * 60) * 0.05 * charge, toY(c.y) + Math.sin(t * 0.9) * 0.08, 0);
        // Sparkles only while it's sparkly (not right after a bolt, not blown apart), flickering faster as it charges.
        const live = storm.alluring(now);
        sparkles.forEach((s, i) => {
          const flicker = Math.sin(t * (4 + charge * 30) + i * 2.1);
          s.visible = live && flicker > -0.3;
          s.scale.setScalar(0.75 + 0.5 * Math.max(0, flicker) + charge * 0.55);
          s.rotation.y = t * 3.5 + i * 1.4;
          s.rotation.z = Math.sin(t * 5 + i) * 0.45;
        });
        const raining = !storm.scattered(now);
        rainStreaks.forEach((drop, i) => {
          drop.visible = raining;
          if (!raining) return;
          const u = (t * (1.5 + charge * 1.8) + i * 0.37) % 1;
          drop.position.set(rainBaseX[i] - u * 0.22, -0.42 - u * 1.25, drop.position.z);
          drop.scale.set(1, 0.7 + charge * 0.55, 1);
        });
        if (chargeGlow && chargeGlowMat) {
          chargeGlow.visible = !storm.scattered(now);
          if (chargeGlow.visible) {
            const pulse = 0.75 + 0.25 * Math.sin(t * 24);
            chargeGlowMat.opacity = Math.min(0.78, (0.06 + charge * 0.72) * pulse);
          }
        }

        let g = sim.gary;
        let bestDist = Infinity;
        for (const candidate of activeGarys(sim)) {
          if (!candidate.alive) continue;
          const d = Math.abs(candidate.x - storm.x);
          if (d < bestDist) {
            bestDist = d;
            g = candidate;
          }
        }
        const hands = toY(g.y - GARY.radius - STORM.handReach * 0.9);
        fizz.forEach((f, i) => {
          f.visible = charge > 0.25 && g.alive;
          if (!f.visible) return;
          const a = t * 9 + (i * Math.PI * 2) / 3;
          f.position.set(toX(g.x) + Math.cos(a) * 0.32, hands + Math.sin(a * 1.7) * 0.12, 0.8);
          f.scale.setScalar(0.4 + charge * 0.6 + Math.sin(t * 40 + i) * 0.15);
          f.rotation.y = t * 6 + i;
        });

        // The bolt, for a moment after it strikes.
        const hit = storm.lastStrike;
        const showBolt = !!hit && now - hit.at < BOLT_MS;
        core.mesh.visible = glow.mesh.visible = showBolt;
        if (hit && showBolt) {
          if (drawnFor !== hit.at) {
            drawnFor = hit.at;
            const path = jagged(toX(c.x), toY(c.y) - 0.45, toX(hit.x), toY(hit.y));
            core.draw(path, 0.11);
            glow.draw(path, 0.45);
          }
          const fade = 1 - (now - hit.at) / BOLT_MS;
          core.material.opacity = fade;
          glow.material.opacity = 0.55 * fade;
        }

        // Diegetic tutorial lightning-rod target preview (only when approaching an active cloud in Casual).
        if (rodGuide && rodGuideShaft && rodGuideCap && rodGuideMat && rodSoftMat && rodInkMat && storm.def.rodHintX !== undefined) {
          const rx = storm.def.rodHintX;
          const hasTallRod = sim.powers.pillars.some(
            (p) => p.phase !== 'sink' && Math.abs(p.x - storm.x) <= STORM.strikeRange && p.targetH >= 110,
          );
          const showGuide =
            sim.mode !== 'sprint' &&
            sim.powers.has('earth') &&
            g.alive &&
            !sim.won &&
            storm.alluring(now) &&
            !hasTallRod &&
            g.x > storm.x - 320 &&
            g.x < storm.x + 80;
          rodGuide.visible = showGuide;
          if (showGuide) {
            const groundY = sim.terrain.heightAt(rx);
            const hPx = storm.recommendedRodHeight(rx);
            const hUnits = toLen(hPx);
            rodGuide.position.set(toX(rx), toY(groundY), 0.18);
            rodGuideShaft.scale.set(1, hUnits, 1);
            rodGuideShaft.position.y = hUnits * 0.5;
            rodGuideCap.position.y = hUnits + 0.16 + Math.sin(t * 4.2) * 0.07;
            rodGuideCap.rotation.y = t * 1.4;
            for (const ring of rodGuideRings) {
              const slot = ring.userData.slot as number;
              const u = (t * 0.65 + slot / rodGuideRings.length) % 1;
              ring.position.y = 0.18 + u * (hUnits - 0.28);
              const sc = 1.15 - u * 0.45;
              ring.scale.setScalar(sc);
            }
            const pulse = 0.78 + 0.22 * Math.sin(t * 5.2);
            rodGuideMat.opacity = Math.min(0.92, (0.64 + charge * 0.28) * pulse);
            rodSoftMat.opacity = (0.18 + charge * 0.16) * pulse;
            rodInkMat.opacity = 0.42 * pulse;
          }
        }
      },
      dispose() {
        chargeGlowMat?.dispose();
        for (const d of guideDisposables) d.dispose();
        for (const b of [core, glow]) {
          b.mesh.geometry.dispose();
          b.material.dispose();
        }
      },
    };
  },

  // The danger line points up at the sparkles he's reaching for.
  dangerPoint: (storm) => ({ x: toX(storm.centre.x), y: toY(storm.centre.y), z: 0.6 }),
};

/** A jagged line from the cloud (x0, y0) down to where the bolt hits (x1, y1), in three.js units. */
function jagged(x0: number, y0: number, x1: number, y1: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= BOLT_STEPS; i++) {
    const k = i / BOLT_STEPS;
    const kink = i === 0 || i === BOLT_STEPS ? 0 : (Math.random() - 0.5) * toLen(28);
    pts.push(new THREE.Vector2(x0 + (x1 - x0) * k + kink, y0 + (y1 - y0) * k));
  }
  return pts;
}

/** A flat strip of quads that can be redrawn along a path. */
function boltStrip(color: number, opacity: number) {
  const positions = new Float32Array(BOLT_STEPS * 6 * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    material,
    draw(path: THREE.Vector2[], width: number) {
      const z = 0.5;
      let o = 0;
      for (let i = 0; i < BOLT_STEPS; i++) {
        const a = path[i];
        const b = path[i + 1];
        // Sideways across the segment, half the width each way.
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = (-(b.y - a.y) / len) * (width / 2);
        const ny = ((b.x - a.x) / len) * (width / 2);
        for (const [x, y] of [
          [a.x - nx, a.y - ny],
          [b.x - nx, b.y - ny],
          [b.x + nx, b.y + ny],
          [a.x - nx, a.y - ny],
          [b.x + nx, b.y + ny],
          [a.x + nx, a.y + ny],
        ]) {
          positions[o++] = x;
          positions[o++] = y;
          positions[o++] = z;
        }
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

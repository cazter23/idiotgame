import * as THREE from 'three';
import { LAVA } from '../../sim/config';
import { LavaBomb, LavaVent } from '../../sim/hazards';
import { fromX, toLen, toX, toY } from '../coords';
import { glowsEnabled, makeGlowMesh, outline, part, toonRamp } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for vents, dotted warning arcs, and airborne magma bombs.
const VENT_SKIRT_GEO = new THREE.CylinderGeometry(0.58, 1.42, 2.45, 8);
const VENT_APRON_GEO = new THREE.CylinderGeometry(0.84, 1.54, 0.72, 8);
const VENT_ROCK_GEO = new THREE.DodecahedronGeometry(0.32, 0);
const VENT_CORE_GEO = new THREE.CircleGeometry(0.48, 12);
const ARC_DOT_GEO = new THREE.SphereGeometry(0.11, 6, 5);
const BOMB_GEO = new THREE.DodecahedronGeometry(1, 0);
const BOMB_GLOW_GEO = new THREE.SphereGeometry(1.22, 10, 8);
const TAIL_GEO = new THREE.ConeGeometry(0.55, 1.85, 6);
const PUDDLE_RIM_GEO = new THREE.TorusGeometry(0.92, 0.16, 6, 16);
const PUDDLE_GEO = new THREE.CylinderGeometry(0.92, 1.0, 0.14, 14);
const ARC_SAMPLES = 14;

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

/**
 * Renders deeply skirted volcanic mortar LavaVents (jagged basalt rim rocks + dotted parabolic
 * telegraph arc) and toon-outlined airborne LavaBombs with fiery tails & crusted bubbling puddles.
 */
export const LAVA_BOMB_VIEW: HazardView<LavaVent | LavaBomb> = {
  follow(hazard) {
    if (hazard instanceof LavaVent) {
      const vent = hazard;
      const root = new THREE.Group();
      const ventGroup = new THREE.Group();

      // Deeply buried obsidian mortar pedestal (-1.96u) + slope-tilted rocky collar so 27 deg chimney slopes never hover.
      const crater = part(VENT_SKIRT_GEO, 0x3b333d, { outline: 0.022, castShadow: true });
      crater.position.y = -0.74;
      const apron = part(VENT_APRON_GEO, 0x2c2530, { outline: 0.018, emissive: 0x280d05, castShadow: false });
      apron.position.y = -0.22;
      ventGroup.add(crater, apron);

      const rimRocks: Array<{ mesh: THREE.Object3D; rx: number }> = [];
      for (const [rx, rz, sc] of [
        [-0.72, 0.18, 1.05],
        [0.74, -0.12, 0.96],
        [-0.26, -0.6, 0.86],
        [0.3, 0.58, 0.84],
      ] as const) {
        const rock = part(VENT_ROCK_GEO, 0x2d2630, { outline: 0.016, emissive: 0x2e0f06, castShadow: false });
        rock.position.set(rx, 0.14, rz);
        rock.scale.set(sc * 1.18, sc * 0.86, sc);
        ventGroup.add(rock);
        rimRocks.push({ mesh: rock, rx });
      }
      let grounded = false;

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xff621a });
      const core = new THREE.Mesh(VENT_CORE_GEO, coreMat);
      core.rotation.x = -Math.PI / 2;
      core.position.y = 0.51;
      ventGroup.add(core);
      root.add(ventGroup);

      // Pulsing vent-mouth additive glow pool brightening strongly during mortar telegraph windup.
      const ventGlow = makeGlowMesh(0.95, 0xff7a24, 0.22);
      ventGlow.name = 'lavaVentGlow';
      ventGlow.visible = glowsEnabled();
      root.add(ventGlow);

      // Pooled dotted parabolic warning arc (1 draw call, visible during vent telegraph).
      const dotMat = new THREE.MeshBasicMaterial({
        color: 0xffc845,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const arcDots = new THREE.InstancedMesh(ARC_DOT_GEO, dotMat, ARC_SAMPLES + 1);
      arcDots.frustumCulled = false;
      arcDots.castShadow = false;
      arcDots.receiveShadow = false;
      arcDots.visible = false;
      root.add(arcDots);

      let cachedArc = vent.arcPoints(ARC_SAMPLES);
      let lastFlightMs = LAVA.bombFlightMs;

      return {
        object: root,
        update(sim, _dt, t) {
          if (LAVA.bombFlightMs !== lastFlightMs) {
            cachedArc = vent.arcPoints(ARC_SAMPLES);
            lastFlightMs = LAVA.bombFlightMs;
          }
          const vx = toX(vent.x);
          const vy = toY(vent.groundY);
          if (!grounded) {
            grounded = true;
            apron.rotation.z = -sim.terrain.slopeAt(vent.x);
            for (const r of rimRocks) {
              const localY = toY(sim.terrain.heightAt(fromX(vx + r.rx))) - vy;
              r.mesh.position.y = localY + 0.12;
            }
          }
          const shake = vent.telegraphing ? Math.sin(t * 48 + vent.id) * 0.06 * vent.telegraphProgress : 0;
          ventGroup.position.set(vx + shake, vy, 0);

          const glow = vent.telegraphing ? 0.5 + 0.5 * vent.telegraphProgress : 0.2 + 0.1 * Math.sin(t * 3 + vent.id);
          coreMat.color.setRGB(1.0, THREE.MathUtils.lerp(0.28, 0.82, glow), THREE.MathUtils.lerp(0.06, 0.22, glow));

          ventGlow.visible = glowsEnabled();
          if (ventGlow.visible) {
            ventGlow.position.set(vx + shake, vy + 0.62, 0.08);
            const telegraph = vent.telegraphing ? vent.telegraphProgress : 0;
            const pulse = 0.9 + 0.1 * Math.sin(t * (telegraph > 0 ? 18 : 3.4) + vent.id);
            ventGlow.scale.setScalar((0.88 + telegraph * 0.55) * pulse);
            ventGlow.material.opacity = (0.18 + telegraph * 0.56) * pulse;
          }

          arcDots.visible = vent.telegraphing;
          if (vent.telegraphing) {
            const pulse = 0.72 + 0.28 * Math.sin(t * 20);
            dotMat.opacity = (0.45 + 0.45 * vent.telegraphProgress) * pulse;
            for (let i = 0; i < cachedArc.length; i++) {
              const p = cachedArc[i];
              const s = 0.75 + 0.35 * Math.sin(t * 14 - i * 0.55);
              _pos.set(toX(p.x), toY(p.y), 0.35);
              _scale.setScalar(s * (0.7 + 0.3 * vent.telegraphProgress));
              _mat.compose(_pos, _quat, _scale);
              arcDots.setMatrixAt(i, _mat);
            }
            arcDots.instanceMatrix.needsUpdate = true;
          }
        },
        dispose() {
          ventGlow.material.dispose();
          coreMat.dispose();
          dotMat.dispose();
          arcDots.dispose();
        },
      };
    }

    // Airborne LavaBomb rock with proper toon outline, fiery comet tail, and crusted landing puddle.
    const bomb = hazard;
    const root = new THREE.Group();
    const r = toLen(bomb.radius);
    const rockMat = new THREE.MeshToonMaterial({
      color: 0x3b262a,
      emissive: 0xff5a14,
      emissiveIntensity: 0.85,
      gradientMap: toonRamp,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffaa2b,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tailMat = new THREE.MeshBasicMaterial({
      color: 0xff7b24,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });

    const rock = new THREE.Mesh(BOMB_GEO, rockMat);
    rock.scale.setScalar(r);
    rock.castShadow = true;
    outline(rock, 0.028);
    const aura = new THREE.Mesh(BOMB_GLOW_GEO, glowMat);
    aura.scale.setScalar(r);
    const tail = new THREE.Mesh(TAIL_GEO, tailMat);
    tail.scale.setScalar(r);

    const puddleGroup = new THREE.Group();
    const puddleMat = new THREE.MeshBasicMaterial({
      color: 0xff6214,
      transparent: true,
      opacity: 0.92,
    });
    const puddleCore = new THREE.Mesh(PUDDLE_GEO, puddleMat);
    const puddleRim = part(PUDDLE_RIM_GEO, 0x3b2b30, { outline: 0.015, emissive: 0x521806, castShadow: false });
    puddleRim.rotation.x = Math.PI / 2;
    puddleRim.scale.set(1, 0.72, 0.5);
    puddleGroup.add(puddleCore, puddleRim);
    puddleGroup.visible = false;
    root.add(rock, aura, tail, puddleGroup);

    return {
      object: root,
      update(sim, _dt, t, alpha) {
        if (bomb.phase === 'puddle') {
          rock.visible = false;
          aura.visible = false;
          tail.visible = false;
          puddleGroup.visible = true;
          const remain = Math.max(0, bomb.puddleUntil - sim.now);
          const shrink = 0.45 + 0.55 * Math.min(1, remain / 1400);
          const pr = toLen(LAVA.puddleRadius) * shrink;
          root.position.set(toX(bomb.puddleX), toY(bomb.puddleY) + 0.04, 0);
          puddleGroup.rotation.z = -sim.slopeAt(bomb.puddleX) * 0.85;
          puddleGroup.scale.set(pr, 0.85 + 0.3 * Math.sin(t * 16 + bomb.id), pr * 0.72);
          const fade = Math.min(1, remain / Math.max(1, LAVA.puddleDurationMs));
          puddleMat.opacity = Math.min(0.95, 0.28 + fade * 0.72);
          puddleMat.color.setRGB(1, THREE.MathUtils.lerp(0.2, 0.58, fade), THREE.MathUtils.lerp(0.05, 0.16, fade));
          return;
        }
        rock.visible = true;
        aura.visible = true;
        tail.visible = true;
        puddleGroup.visible = false;
        const pose = sim.poseBetweenTicks(bomb.body, alpha);
        root.position.set(toX(pose.x), toY(pose.y), 0);
        rock.rotation.set(t * 4.5, t * 3.2, -pose.angle);
        const v = bomb.body.velocity;
        const spd = Math.hypot(v.x, v.y);
        if (spd > 1.2) {
          // Aim fiery comet tail opposite velocity (note sim y-down vs Three.js y-up).
          const ang = Math.atan2(v.y, -v.x) - Math.PI / 2;
          tail.rotation.z = ang;
          tail.position.set((-v.x / spd) * r * 1.1, (v.y / spd) * r * 1.1, -0.05);
          tail.scale.set(r * 0.85, r * Math.min(1.8, 0.7 + spd * 0.08), r * 0.85);
          tail.visible = true;
        } else {
          tail.visible = false;
        }
        const pulse = 1 + Math.sin(t * 24 + bomb.id) * 0.14;
        aura.scale.setScalar(r * pulse);
        rockMat.emissiveIntensity = bomb.deflected ? 0.35 : 0.85;
        glowMat.opacity = bomb.deflected ? 0.2 : 0.44;
      },
      dispose() {
        rockMat.dispose();
        glowMat.dispose();
        tailMat.dispose();
        puddleMat.dispose();
      },
    };
  },
};

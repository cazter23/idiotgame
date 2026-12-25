import * as THREE from 'three';
import { LAVA } from '../../sim/config';
import { LavaBomb, LavaVent } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { glowsEnabled, makeGlowMesh, part, toonRamp } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for vents, dotted warning arcs, and airborne magma bombs.
const VENT_RIM_GEO = new THREE.CylinderGeometry(0.56, 0.92, 0.52, 8);
const VENT_CORE_GEO = new THREE.CircleGeometry(0.46, 12);
const ARC_DOT_GEO = new THREE.SphereGeometry(0.11, 6, 5);
const BOMB_GEO = new THREE.DodecahedronGeometry(1, 0);
const BOMB_GLOW_GEO = new THREE.SphereGeometry(1.18, 10, 8);
const PUDDLE_GEO = new THREE.CylinderGeometry(1, 1.08, 0.14, 14);
const ARC_SAMPLES = 14;

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

/**
 * Renders both volcanic mortar LavaVents (obsidian crater + dotted parabolic telegraph arc)
 * and airborne LavaBombs (glowing spinning magma rocks with fiery aura).
 */
export const LAVA_BOMB_VIEW: HazardView<LavaVent | LavaBomb> = {
  follow(hazard) {
    if (hazard instanceof LavaVent) {
      const vent = hazard;
      const root = new THREE.Group();

      const crater = part(VENT_RIM_GEO, 0x3b333d, { outline: 0.022, castShadow: true });
      crater.position.y = 0.24;
      root.add(crater);

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xff621a });
      const core = new THREE.Mesh(VENT_CORE_GEO, coreMat);
      core.rotation.x = -Math.PI / 2;
      core.position.y = 0.51;
      root.add(core);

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
        update(_sim, _dt, t) {
          if (LAVA.bombFlightMs !== lastFlightMs) {
            cachedArc = vent.arcPoints(ARC_SAMPLES);
            lastFlightMs = LAVA.bombFlightMs;
          }
          const vx = toX(vent.x);
          const vy = toY(vent.groundY);
          const shake = vent.telegraphing ? Math.sin(t * 48 + vent.id) * 0.06 * vent.telegraphProgress : 0;
          crater.position.set(vx + shake, vy + 0.24, 0);
          core.position.set(vx + shake, vy + 0.51, 0);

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

    // Airborne LavaBomb rock.
    const bomb = hazard;
    const root = new THREE.Group();
    const r = toLen(bomb.radius);
    const rockMat = new THREE.MeshToonMaterial({
      color: 0x3b262a,
      emissive: 0xff5a14,
      emissiveIntensity: 0.8,
      gradientMap: toonRamp,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffaa2b,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });

    const rock = new THREE.Mesh(BOMB_GEO, rockMat);
    rock.scale.setScalar(r);
    rock.castShadow = true;
    const aura = new THREE.Mesh(BOMB_GLOW_GEO, glowMat);
    aura.scale.setScalar(r);
    const puddleMat = new THREE.MeshBasicMaterial({
      color: 0xff6214,
      transparent: true,
      opacity: 0.92,
    });
    const puddle = new THREE.Mesh(PUDDLE_GEO, puddleMat);
    puddle.visible = false;
    root.add(rock, aura, puddle);

    return {
      object: root,
      update(sim, _dt, t, alpha) {
        if (bomb.phase === 'puddle') {
          rock.visible = false;
          aura.visible = false;
          puddle.visible = true;
          const remain = Math.max(0, Math.min(1, (bomb.puddleUntil - sim.now) / Math.max(1, LAVA.puddleDurationMs)));
          const pr = toLen(LAVA.puddleRadius) * (0.45 + 0.55 * Math.sqrt(remain));
          root.position.set(toX(bomb.puddleX), toY(bomb.puddleY) + 0.04, 0);
          puddle.scale.set(pr, 0.8 + 0.35 * Math.sin(t * 16 + bomb.id), pr * 0.68);
          puddleMat.opacity = Math.min(0.95, 0.25 + remain * 0.75);
          puddleMat.color.setRGB(1, THREE.MathUtils.lerp(0.18, 0.52, remain), THREE.MathUtils.lerp(0.05, 0.14, remain));
          return;
        }
        rock.visible = true;
        aura.visible = true;
        puddle.visible = false;
        const pose = sim.poseBetweenTicks(bomb.body, alpha);
        root.position.set(toX(pose.x), toY(pose.y), 0);
        rock.rotation.set(t * 4.5, t * 3.2, -pose.angle);
        const pulse = 1 + Math.sin(t * 24 + bomb.id) * 0.14;
        aura.scale.setScalar(r * pulse);
        rockMat.emissiveIntensity = bomb.deflected ? 0.35 : 0.85;
        glowMat.opacity = bomb.deflected ? 0.2 : 0.44;
      },
      dispose() {
        rockMat.dispose();
        glowMat.dispose();
        puddleMat.dispose();
      },
    };
  },
};

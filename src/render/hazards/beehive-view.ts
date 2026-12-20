import * as THREE from 'three';
import type { Beehive } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { makeBeehive, makeCartoonBee } from '../models';
import type { HazardView } from './view';

const POOL_SIZE = 14;
const SCATTER_MS = 550;
const KNOCK_DROP_MS = 650;

export const BEEHIVE_VIEW: HazardView<Beehive> = {
  follow(hive) {
    const object = new THREE.Group();
    const rig = makeBeehive();
    object.add(rig.root);

    // Fixed pool of cartoon bees: reused across all states with zero GPU allocations or leaks.
    const bees = Array.from({ length: POOL_SIZE }, () => {
      const b = makeCartoonBee();
      b.root.visible = false;
      object.add(b.root);
      return b;
    });

    return {
      object,
      update(sim, _dt, t) {
        const now = sim.now;
        const hx = toX(hive.x);
        const hy = toY(hive.hiveY);
        rig.root.position.set(hx, hy, 0);

        if (hive.state === 'knocked') {
          const age = Math.max(0, (now - hive.endedAt) / KNOCK_DROP_MS);
          rig.hive.visible = age < 1;
          if (rig.hive.visible) {
            rig.hive.position.set(age * 0.4, 0.48 - age * age * 2.8, 0);
            rig.hive.rotation.z = age * 4.2;
            rig.hive.scale.setScalar(Math.max(0.01, 1 - age * 0.6));
          }
          for (const b of bees) b.root.visible = false;
          return;
        }

        // Restore hive position & scale after respawn resets state to 'hanging'.
        rig.hive.visible = true;
        rig.hive.position.set(0, 0.48, 0);
        rig.hive.scale.setScalar(1);

        if (hive.state === 'hanging') {
          rig.hive.rotation.z = Math.sin(t * 2.2) * 0.05;
          rig.drip.scale.setScalar(0.9 + 0.16 * Math.sin(t * 3.5));
          bees.forEach((b, i) => {
            const active = i < 3;
            b.root.visible = active;
            if (!active) return;
            const a = t * (2.6 + i * 0.5) + i * 2.1;
            b.root.position.set(hx + Math.cos(a) * 0.58, hy + Math.sin(a * 1.6) * 0.28, 0.25 + Math.sin(a) * 0.28);
            b.root.rotation.y = Math.sin(a) > 0 ? Math.PI : 0;
            const flap = Math.sin(t * 50 + i * 3) * 0.55;
            b.wingL.rotation.x = flap;
            b.wingR.rotation.x = -flap;
          });
        } else if (hive.state === 'poking') {
          const p = hive.poke;
          // Rocks violently as Gary keeps poking it.
          rig.hive.rotation.z = Math.sin(t * (18 + p * 26)) * (0.14 + p * 0.22);
          rig.drip.scale.setScalar(1 + p * 0.2);
          bees.forEach((b, i) => {
            const active = i < 7;
            b.root.visible = active;
            if (!active) return;
            const a = t * (6 + i * 0.8 + p * 4) + i * 0.9;
            const rad = 0.5 + p * 0.35 + (i % 3) * 0.12;
            b.root.position.set(hx + Math.cos(a) * rad, hy + Math.sin(a * 1.9) * 0.42, 0.35 + Math.sin(a) * 0.35);
            b.root.rotation.y = Math.sin(a) > 0 ? Math.PI : 0;
            const flap = Math.sin(t * 62 + i * 2) * 0.65;
            b.wingL.rotation.x = flap;
            b.wingR.rotation.x = -flap;
          });
        } else if (hive.state === 'swarm') {
          rig.hive.rotation.z = Math.sin(t * 8) * 0.08;
          const sx = toX(hive.swarmX);
          const sy = toY(hive.swarmY);
          bees.forEach((b, i) => {
            b.root.visible = true;
            const speed = 7.5 + (i % 5) * 1.3;
            const a = t * speed + i * 1.37;
            const rx = 0.34 + (i % 4) * 0.14;
            const ry = 0.26 + ((i + 1) % 3) * 0.12;
            const ox = Math.cos(a) * rx;
            const oy = Math.sin(a * 1.5 + i) * ry;
            const oz = 0.25 + Math.sin(a * 0.9 + i * 0.7) * 0.42;
            b.root.position.set(sx + ox, sy + oy, oz);
            b.root.rotation.y = Math.sin(a) > 0 ? Math.PI : 0;
            b.root.rotation.z = Math.cos(a * 1.5) * 0.25;
            const flap = Math.sin(t * 68 + i * 1.9) * 0.7;
            b.wingL.rotation.x = flap;
            b.wingR.rotation.x = -flap;
          });
        } else {
          // Scattered: zip outward radially and disappear cleanly.
          rig.hive.rotation.z = Math.sin(t * 2) * 0.04;
          const age = Math.max(0, (now - hive.endedAt) / SCATTER_MS);
          const show = age < 1;
          const sx = toX(hive.swarmX);
          const sy = toY(hive.swarmY);
          bees.forEach((b, i) => {
            b.root.visible = show;
            if (!show) return;
            const dir = (i / POOL_SIZE) * Math.PI * 2 + 0.3;
            const dist = 0.4 + age * 4.5;
            b.root.position.set(sx + Math.cos(dir) * dist, sy + Math.sin(dir) * dist + age * 1.2, 0.3);
            b.root.scale.setScalar(Math.max(0.01, 1 - age));
            const flap = Math.sin(t * 70 + i) * 0.7;
            b.wingL.rotation.x = flap;
            b.wingR.rotation.x = -flap;
          });
        }
        // Reset scale when returning from scattered (on respawn).
        if (hive.state !== 'scattered') {
          for (const b of bees) b.root.scale.setScalar(1);
        }
      },
    };
  },

  dangerPoint: (hive) => ({ x: toX(hive.x), y: toY(hive.hiveY), z: 0.4 }),
};

import type { Group, Object3D } from 'three';
import type { Sim } from '../../sim/sim';
import { toX, toY } from '../coords';
import { Kit, group, ink, cream, gold, teal, red, ease, pulse } from './kit';
import { wood, plank, snow, pine, barrier, cloud, moon, ladder } from './ridge';
import { makeAuditor, makeCourier } from './visitors';

export function reserveField(sim: Sim, parent: Group) {
  const k = new Kit(),
    landmarks: Record<string, Object3D> = {},
    groups: [number, Group][] = [];
  function place(x: number, z = -4.6, h = 0) {
    const g = group(parent, toX(x), toY(sim.terrain.heightAt(x)) + h, z);
    groups.push([x, g]);
    return g;
  }
  let animate: (x: number, t: number, r: boolean) => void;
  if (sim.level.id === 'mt-blunder') {
    const hut = place(302, -5);
    for (let i = 0; i < 9; i++) k.box(hut, i % 2 ? wood : plank, 0, 0.13 + i * 0.306, 0, 3.54, 0.32, 1.63);
    k.box(hut, 0x374453, 0, 2.88, 0, 3.96, 0.23, 2.25).rotation.x = 0.13;
    k.box(hut, teal, 0, 2.48, 0.94, 3.11, 0.48, 0.11);
    k.text(hut, 'RANGER   ★   STATION', 0, 2.49, 1, 2.81, 0.34);
    k.box(hut, ink, 0.51, 1.48, 0.88, 1.57, 1.32, 0.13);
    k.box(hut, gold, 0.51, 1.48, 0.96, 1.42, 1.14, 0.06).material.emissive.setHex(0x793112);
    k.drum(hut, gold, 1.56, 1.68, 1.01, 0.28, 0.48);
    k.prop(hut, ink, 1.56, 2, 1, 0.51, 0.25, 0.51, 'cone');
    const ranger = group(hut, 0.51, 1.38, 1);
    k.oval(ranger, ink, 0, 0, 0, 0.59, 0.66, 0.1);
    k.oval(ranger, ink, 0, -0.51, 0, 1, 0.68, 0.1);
    k.box(ranger, ink, 0, 0.31, 0, 0.97, 0.094, 0.14);
    k.box(ranger, ink, 0, 0.43, 0, 0.54, 0.28, 0.14);
    const doors = [-1, 1].map((s) => {
      k.oval(ranger, cream, s * 0.134, 0.03, 0.06, 0.081, 0.15, 0.04);
      const d = group(hut, 0.51 + s * 0.79, 1.46, 1.13);
      for (let i = 0; i < 4; i++) k.box(d, teal, -s * 0.39, 0.48 - 0.32 * i, 0, 0.79, 0.317, 0.11);
      k.box(d, wood, -s * 0.39, 0, 0.06, 0.098, 1.33, 0.09).rotation.z = s * 0.52;
      return d;
    });
    k.box(hut, cream, -0.99, 1.32, 0.91, 0.84, 1.16, 0.08);
    k.text(hut, 'BEES!', -0.99, 1.67, 0.96, 0.72, 0.27, '#ac3d31');
    for (let i = 0; i < 3; i++) {
      k.oval(hut, gold, -1.19, 1.35 - i * 0.214, 0.98, 0.24, 0.15, 0.05);
      k.box(hut, ink, -1.19, 1.35 - i * 0.214, 1.01, 0.05, 0.15, 0.02);
      k.box(hut, red, -0.86, 1.35 - i * 0.214, 0.97, 0.33, 0.052, 0.03);
    }
    const gate = barrier(k, place(463, -3.45));
    gate.g.scale.setScalar(1.25);
    const picnic = place(1040);
    for (const s of [-1, 1]) {
      k.box(picnic, wood, s * 1.03, 0.51, 0, 0.21, 1.31, 1);
      const chair = group(picnic, s * 1.92, 0.11, 0);
      chair.rotation.z = s * 0.34;
      k.box(chair, wood, 0, 0.48, 0, 0.99, 0.2, 0.87);
      for (const j of [-1, 1]) k.box(chair, plank, j * 0.33, 0.63, 0, 0.163, 1.77 + 0.36 * j, 0.17);
      k.box(chair, wood, 0, 1.38, 0, 0.99, 0.31, 0.18).rotation.z = -0.28;
    }
    k.box(picnic, red, 0, 1.02, 0, 2.93, 0.45, 1.43);
    for (let i = -4; i <= 4; i++) k.text(picnic, '✿', i * 0.31, 1.04, 0.72, 0.25, 0.26);
    for (const x of [-0.6, 0.35, 0.83]) {
      k.drum(picnic, gold, x, 1.5, 0, 0.38, 0.51);
      k.drum(picnic, cream, x, 1.78, 0, 0.45, 0.11);
    }
    const barrels = place(1480);
    for (const s of [-1, 0, 1]) {
      const keg = group(barrels, s * 0.64, s ? 0 : 1.24, 0);
      k.drum(keg, plank, 0, 0.62, 0, 1.22, 1.23);
      for (const y of [0.16, 1.08]) k.drum(keg, teal, 0, y, 0, 1.25, 0.116);
      k.box(keg, cream, 0, 0.64, 0.601, 0.89, 0.59, 0.058);
      k.text(keg, 'OSB HONEY', 0, 0.76, 0.64, 0.8, 0.21, '#423239');
      k.text(keg, 'EXPIRED 1998', 0, 0.51, 0.64, 0.82, 0.2, '#b73d36');
    }
    const log = place(3500, -3.61);
    k.drum(log, wood, 0, 0.53, 0, 1.46, 1.22);
    k.drum(log, plank, 0, 1.15, 0, 1.48, 0.1);
    k.box(log, teal, 0, 1.38, 0, 1.44, 0.45, 0.97);
    k.box(log, ink, 0, 1.98, -0.48, 1.45, 0.97, 0.13).rotation.x = -0.27;
    k.box(log, gold, 0, 1.36, 0.5, 0.2, 0.21, 0.05);
    const book = group(log, 0, 1.89, 0.12);
    landmarks['002-d1'] = book;
    for (const s of [-1, 1]) {
      const page = group(book, s * 0.289, 0, 0);
      page.rotation.y = s * 0.25;
      k.box(page, cream, 0, 0, 0, 0.6, 0.83, 0.09);
      k.text(page, s === 1 ? 'LOG' : '★', 0, 0.23, 0.052, 0.43, 0.23, '#763c27');
      for (let i = 0; i < 4; i++) k.box(page, wood, 0, 0.04 - i * 0.093, 0.054, 0.42, 0.021, 0.01);
    }
    const mill = place(5620, -5.62);
    for (const s of [-1, 1]) {
      k.box(mill, wood, s * 1.87, 1.89, 0, 0.33, 4.52, 0.48);
      k.box(mill, plank, 0, 1.74, 0, 0.23, 5.19, 0.28).rotation.z = s * 0.86;
    }
    k.box(mill, wood, 0, 3.94, 0, 4.82, 0.37, 1.29).rotation.z = 0.12;
    const wheel = group(mill, 0, 1.94, 0.63);
    k.ring(wheel, wood, 0, 0, 0.18, 1.61, 0.142);
    k.oval(wheel, teal, 0, 0, 0.26, 0.54);
    for (let i = 0; i < 12; i++) {
      const spoke = group(wheel);
      spoke.rotation.z = (i * Math.PI) / 6;
      k.box(spoke, plank, 0, 0.83, 0, 0.14, 1.72, 0.18);
      k.box(spoke, wood, 0, 1.72, 0, 0.22, 0.41, 0.91);
    }
    const tree = place(7680, -5.5);
    pine(k, tree, 0, 0, 0, false).scale.setScalar(2.38);
    const steps = group(tree, -0.74, 1.47, 0.88);
    ladder(k, steps);
    steps.rotation.z = -0.22;
    const rock = place(8610, -3.42);
    k.oval(rock, 0x777581, 0, 0.56, 0, 1.87, 1.33, 1.42);
    k.oval(rock, 0x7d9b49, 0, 1.05, 0, 1.43, 0.52, 1.11);
    k.box(rock, cream, 0, 1.39, 0.52, 1.23, 0.78, 0.084);
    k.text(rock, 'CLAIM #002-R', 0, 1.57, 0.57, 1.11, 0.21, '#47372a');
    landmarks['002-d2'] = k.oval(rock, gold, 0, 1.18, 0.59, 0.51, 0.51, 0.08);
    k.text(rock, '★', 0, 1.18, 0.641, 0.36, 0.36);
    const ridge = place(9640, -6.14, 2.07),
      audit = makeAuditor(k);
    ridge.add(audit.root);
    audit.root.scale.setScalar(0.74);
    k.oval(ridge, 0x6d5363, 0, -2.76, 0, 4.19, 5.46, 1.38);
    animate = (x, t, r) => {
      ranger.position.x = 0.52 + 0.26 * pulse(x, 65, 161, 222, 253);
      ranger.rotation.z = -0.31 * pulse(x, 89, 167, 211, 254);
      doors.forEach((d, i) => (d.rotation.y = (i ? 1 : -1) * 2.79 * (1 - ease(x, 246, 277))));
      gate.tail.rotation.z = 0.34 * Math.sin(t * 3);
      wheel.rotation.z = -0.214 * t;
      book.rotation.x = -0.46 + 0.09 * Math.sin(t * 3);
      if (ridge.visible) {
        audit.act('binoculars', (x - 9330) / 190, r);
        audit.root.rotation.y = 1.94 * ease(x, 9360, 9870) - 1;
      }
    };
  } else {
    const tent = place(640);
    for (const s of [-1, 1]) {
      k.box(tent, 0xea713b, 0.69 * s, 0.86, 0, 2.34, 0.13, 2).rotation.z = -s * 0.91;
      k.oval(tent, snow, s, 0.27, 0.61, 2.43, 0.89, 1.5);
    }
    k.box(tent, wood, 0, 1.58, 0, 0.08, 3.2, 0.08);
    k.box(tent, red, 0.39, 2.9, 0, 0.81, 0.4, 0.09);
    k.drum(tent, teal, 1.63, 0.82, 0.91, 0.29, 0.76);
    k.drum(tent, cream, 1.63, 1.22, 0.91, 0.31, 0.13);
    const station = place(6935, -5.3);
    for (const s of [-1, 1]) k.box(station, teal, 0.62 * s, 1.98, 0, 0.17, 4.49, 0.24).rotation.z = 0.22 * s;
    for (let i = 0; i < 10; i++) k.drum(station, i % 2 ? red : cream, 0, 0.52 * i, 0, 0.24, 0.54);
    const vane = group(station, 0, 4.97, 0);
    k.box(vane, gold, 0, 0, 0, 2.14, 0.09, 0.1);
    k.prop(vane, gold, 1, 0, 0, 0.51, 0.64, 0.51, 'cone').rotation.z = -1.57;
    k.ring(vane, gold, -0.82, 0.06, 0, 0.27, 0.08);
    k.box(station, teal, 0, 1.4, 0.41, 2.66, 0.9, 0.16);
    k.text(station, 'WEATHER DEPT', 0, 1.58, 0.51, 2.39, 0.31);
    k.text(station, 'STAFF ONLY', 0, 1.19, 0.51, 1.82, 0.28, '#ffd453');
    const tech = group(station, -1.34, 3.26, 0);
    k.oval(tech, teal, 0, 0, 0, 0.63, 0.89, 0.49);
    for (const s of [-1, 1]) {
      k.oval(tech, cream, 0.36 * s, 0.05, 0, 0.66, 0.33, 0.24).rotation.z = 0.69 * s;
      k.oval(tech, ink, s * 0.116, 0.46, 0.31, 0.08, 0.13, 0.06);
    }
    k.oval(tech, 0xd98e65, 0, 0.46, 0, 0.67);
    k.oval(tech, gold, 0, 0.73, 0, 0.76, 0.56, 0.73);
    k.drum(tech, gold, 0, 0.63, 0, 0.92, 0.1);
    const wrench = group(tech, 0.32, 0, 0.31);
    k.box(wrench, gold, 0, 0.48, 0, 0.13, 0.92, 0.13);
    k.ring(wrench, gold, 0, 1.01, 0, 0.21, 0.08, 4.46).rotation.z = 2.44;
    const puff = cloud(k, station, -2.56, 3.51, 0);
    const flakes = Array.from({ length: 12 }, (_, i) => k.oval(puff, snow, 0.137 * i - 0.78, 0, 0, 0.132));
    const hatch = place(6992, -3.15);
    k.drum(hatch, gold, 0, 0.22, 0, 1.51, 0.49);
    k.drum(hatch, ink, 0, 0.48, 0, 1.28, 0.033);
    const lid = group(hatch, 0, 0.51, -0.69);
    k.drum(lid, plank, 0, 0, 0.69, 1.48, 0.11);
    k.ring(lid, gold, 0, 0, 0.69, 0.68, 0.07).rotation.x = 1.57;
    const spy = makeCourier(k, { mail: false });
    hatch.add(spy.root);
    const plan = place(7160, -3.84);
    k.box(plan, wood, 0, 0.72, 0, 0.21, 1.74, 0.24);
    landmarks['003-d1'] = k.box(plan, gold, 0, 1.74, 0, 1.86, 1.44, 0.21);
    k.box(plan, 0x245787, 0, 1.74, 0.11, 1.76, 1.34, 0.04);
    k.text(plan, 'SNOW   /   FIG. 3', 0, 2.22, 0.15, 1.48, 0.19);
    cloud(k, plan, -0.17, 1.8, 0.19).scale.setScalar(0.48);
    k.ring(plan, cream, 0.52, 1.86, 0.17, 0.163, 0.025);
    k.box(plan, gold, 0.6, 1.75, 0.21, 0.041, 0.34, 0.04).rotation.z = 0.56;
    k.text(plan, '❄   ❄   ❄', -0.14, 1.39, 0.17, 1.07, 0.22);
    const post = place(9280, -3.54);
    k.box(post, plank, 0, 0.82, 0, 0.28, 1.84, 0.24);
    k.box(post, gold, 0, 1.69, 0.12, 0.97, 0.19, 0.09);
    for (const s of [-1, 1]) {
      k.oval(post, gold, s * 0.26, 1.68, 0.19, 0.52, 0.39, 0.18);
      k.oval(post, ink, s * 0.26, 1.68, 0.25, 0.42, 0.29, 0.16);
    }
    const badge = place(12424, -3.2);
    badge.rotation.z = -0.27;
    k.box(badge, 0xb38a44, 0, 0.71, 0, 1.07, 1.42, 0.17);
    k.box(badge, cream, 0, 0.73, 0.09, 0.91, 1.23, 0.036);
    k.ring(badge, gold, 0, 1.46, 0, 0.17, 0.057);
    k.text(badge, '✦   MP   ✦', 0, 1.14, 0.12, 0.79, 0.23, '#806036');
    landmarks['003-d2'] = k.box(badge, ink, 0, 0.83, 0.13, 0.84, 0.16, 0.04);
    k.oval(badge, snow, 0, 0.26, 0.24, 2.22, 0.67, 0.75);
    const steps = place(14600, -6);
    ladder(k, steps, 24);
    cloud(k, steps, 0, 9, 0.61).scale.setScalar(2.8);
    const sky = place(18780, -6.42, 4.42);
    moon(k, sky, 0, 0, 0);
    cloud(k, sky, 0.54, -0.79, 0.42).scale.set(1.46, 0.52, 0.44);
    animate = (x, t, r) => {
      vane.rotation.y = t * 1.36;
      const hit = Math.pow(Math.max(0, Math.sin(4 * t)), 3);
      wrench.rotation.z = -0.44 + 1.57 * hit;
      puff.scale.y = 1 - 0.32 * hit;
      flakes.forEach((f, i) => {
        f.position.y = -0.23 - ((t * 1.6 + i * 0.31) % 2.9);
        f.scale.setScalar(0.08 + hit * 0.14);
      });
      lid.rotation.x = -1.64 * pulse(x, 6760, 6830, 7100, 7150);
      const up = pulse(x, 6810, 6880, 7040, 7110);
      spy.root.position.y = -1.22 + 1.76 * up;
      spy.root.visible = up > 0.12;
      if (hatch.visible) spy.act(x < 6950 ? 'check' : 'employee', (x - 6820) / 96, r);
    };
  }
  return {
    landmarks,
    dispose: () => k.dispose(),
    update(x: number, t: number, r: boolean) {
      for (const [at, g] of groups) g.visible = Math.abs(x - at) < 940;
      animate(x, r ? 0 : t, r);
    },
  };
}

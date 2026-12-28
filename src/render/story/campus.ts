import type { Group } from 'three';
import type { Sim } from '../../sim/sim';
import { toX, toY } from '../coords';
import { Kit, group, cream, teal, red, gold, ink, ease, pulse } from './kit';
import { ladder, cloud } from './ridge';
import { cabinet } from './records';
import { makeJanet } from './staff';
import { makeCourier } from './visitors';

export function campus(sim: Sim, parent: Group, files?: { totalDeaths: number; totalShrines: number }) {
  const k = new Kit(),
    locations: [number, Group][] = [];
  function place(x: number, z = -2.69) {
    const p = group(parent, toX(x), toY(sim.terrain.heightAt(x)), z);
    locations.push([x, p]);
    return p;
  }
  function doorway(p: Group, name: string) {
    k.box(p, ink, 0, 1.27, 0, 1.85, 2.68, 0.23);
    const hinge = group(p, -0.817, 0, 0.178);
    k.box(hinge, name === 'SUITE 4B' ? 0xe6c59e : teal, 0.815, 1.24, 0, 1.63, 2.48, 0.12);
    k.box(hinge, gold, 1.32, 1.1, 0.15, 0.31, 0.071, 0.09);
    k.box(hinge, ink, 0.815, 1.72, 0.071, 1.32, 0.52, 0.04);
    k.text(hinge, 'HEAVEN HR', 0.815, 1.84, 0.101, 1.02, 0.17);
    k.text(hinge, 'STAFF ONLY', 0.815, 1.61, 0.101, 1.04, 0.18, '#ffcf65');
    k.box(p, gold, 0, 2.72, 0.17, 2, 0.41, 0.19);
    k.text(p, name, 0, 2.72, 0.272, 1.61, 0.225, '#38223b');
    return hinge;
  }
  const suite = place(120);
  doorway(suite, 'SUITE 4B').rotation.y = -0.63;
  for (let i = 0; i < 4; i++) k.box(suite, gold, 0, 0.29 - 0.09 * i, 0.45 + i * 0.31, 1.96, 0.116, 0.35);
  const ticket = place(1860, -0.83);
  k.drum(ticket, gold, 0, 0.91, 0, 0.095, 1.82);
  k.drum(ticket, ink, 0, 0.086, 0, 0.706, 0.17);
  k.oval(ticket, gold, 0, 1.93, 0, 0.29);
  const stub = group(ticket, 0, 1.87, 0.18);
  stub.rotation.z = -0.154;
  k.box(stub, 0xffd892, 0, 0, 0, 1.57, 1.38, 0.075);
  for (let i = 0; i < 6; i++) k.box(stub, 0xc37238, -0.61 + i * 0.24, -0.291, 0.04, 0.13, 0.032, 0.009);
  k.text(stub, '◆   #0001   ◆', 0, 0.38, 0.044, 1.36, 0.31, '#934632');
  k.text(stub, 'TRANSIT APPEAL', 0, 0.019, 0.044, 1.39, 0.19, '#382237');
  k.text(stub, 'EST. 4,000 YEARS', 0, -0.493, 0.044, 1.38, 0.146, '#703841');
  k.oval(stub, gold, 0, 0.64, 0.068, 0.125);
  const board = place(2860, -1.37);
  k.box(board, gold, 0, 1.64, 0, 3.47, 2.58, 0.23, 0.11);
  const directory = k.box(board, ink, 0, 1.64, 0.08, 3.29, 2.41, 0.12);
  [
    'EMPLOYEE DIRECTORY',
    'WEATHER AFFAIRS    •    02',
    'SOLAR RELATIONS    •    07',
    'MARMOT',
    'START DATE: BEFORE TIME',
    'REPORTS TO: NOBODY',
  ].forEach((s, i) =>
    k.text(
      board,
      s,
      0,
      2.56 - 0.371 * i,
      0.153,
      i === 3 ? 1.54 : 2.96,
      i === 3 ? 0.306 : 0.235,
      i % 3 ? '#fff0c1' : '#ffd15a',
    ),
  );
  for (const s of [-1, 1]) k.drum(board, gold, 1.39 * s, 0.28, 0, 0.14, 0.56);
  const staff = place(2304, -1.92),
    entry = doorway(staff, 'RESTRICTED');
  k.box(staff, ink, -1.12, 0.81, 0, 0.42, 0.58, 0.27);
  const light = k.oval(staff, 0x9d2021, -1.12, 0.84, 0.168, 0.225);
  const spy = makeCourier(k, { mail: false });
  const carrier = group(staff);
  carrier.scale.setScalar(1.37);
  carrier.add(spy.root);
  let badgeAt: number | undefined;
  const weather = place(3360, -1.62);
  k.box(weather, teal, 0, 0.62, 0, 3.42, 1.23, 0.86);
  k.box(weather, gold, 0, 1.25, 0, 3.58, 0.12, 0.96);
  k.text(weather, 'WEATHER AFFAIRS', 0, 0.87, 0.45, 2.87, 0.29);
  for (let i = 0; i < 3; i++)
    k.wire(
      weather,
      0x9efaff,
      0.032,
      [-1.42 + i, 0.37, 0.45],
      [-0.94 + i, 0.39, 0.45],
      [-0.87 + i, 0.55, 0.45],
      [-1.03 + i, 0.59, 0.45],
      [-1.08 + i, 0.49, 0.45],
    );
  const puff = cloud(k, weather, -0.37, 1.94, 0);
  puff.scale.setScalar(0.91);
  // Weather Affairs maintenance sticker slapped onto the cloud flank
  const sticker = group(puff, 0.56, -0.05, 0.52);
  sticker.rotation.z = -0.11;
  k.box(sticker, 0xffd54a, 0, 0, 0, 0.68, 0.27, 0.03);
  k.text(sticker, 'INSP. 1998', 0, 0, 0.02, 0.62, 0.16, '#382237');
  k.drum(weather, gold, 1.08, 2.16, 0, 0.095, 1.91);
  const vane = group(weather, 1.08, 3.06, 0);
  for (let i = 0; i < 3; i++) {
    const arm = group(vane);
    arm.rotation.y = i * 2.094;
    k.box(arm, ink, 0.31, 0, 0, 0.66, 0.063, 0.071);
    k.oval(arm, gold, 0.66, 0, 0, 0.35, 0.34, 0.21);
  }
  k.ring(weather, ink, -1.27, 1.71, 0.32, 0.13, 0.065, 4.8);
  k.box(weather, ink, -1.27, 1.51, 0.32, 0.087, 0.39, 0.07);
  if (files) cabinet(k, place(4250, -1.61), files.totalDeaths);
  const shrine = place(5910, -1.47);
  k.box(shrine, ink, 0, 0.44, 0, 2.86, 0.88, 1.16);
  for (const y of [0.88, 2.49]) k.box(shrine, gold, 0, y, 0, 2.91, 0.152, 1.17);
  for (const s of [-1, 1]) k.drum(shrine, gold, s * 1.26, 1.67, 0, 0.14, 1.67);
  k.oval(shrine, red, 0, 1.06, 0, 1.78, 0.37, 0.96);
  k.oval(shrine, 0x83737a, 0, 1.48, 0, 0.89, 0.69, 0.78);
  k.oval(shrine, 0x7e963d, 0, 1.73, 0, 0.71, 0.28, 0.64);
  k.ring(shrine, gold, 0, 2.05, 0, 0.33, 0.046).rotation.x = 1.34;
  k.text(shrine, 'REGISTERED DEITY #002-R', 0, 0.575, 0.59, 2.65, 0.223);
  if (files) k.text(shrine, 'SHRINES FILED   •   ' + files.totalShrines, 0, 0.231, 0.59, 1.94, 0.172, '#ffca5a');
  // Framed "Employee of the Month" portrait of the literal mossy rock
  const rockFrame = group(shrine, 1.88, 1.48, 0.18);
  rockFrame.rotation.z = -0.04;
  k.box(rockFrame, gold, 0, 0, 0, 0.78, 0.94, 0.06);
  k.box(rockFrame, cream, 0, 0.02, 0.035, 0.66, 0.8, 0.02);
  k.oval(rockFrame, 0x83737a, 0, 0.09, 0.06, 0.34, 0.25, 0.08);
  k.oval(rockFrame, 0x7e963d, 0, 0.19, 0.075, 0.25, 0.1, 0.05);
  k.text(rockFrame, 'EMP. OF MO.', 0, -0.25, 0.055, 0.6, 0.12, '#6b3e2e');
  const missing = place(7380);
  k.box(missing, 0x804335, 0, 1.67, 0, 2.81, 3.07, 0.14);
  k.box(missing, cream, 0, 1.67, 0.081, 2.57, 2.86, 0.034);
  k.text(missing, 'MISSING', 0, 2.79, 0.109, 1.96, 0.36, '#aa2732');
  k.text(missing, 'ONE (1) WOODEN LADDER', 0, 2.41, 0.109, 2.39, 0.154, '#443040');
  const sketch = group(missing, -0.38, 0.76, 0.16);
  sketch.scale.setScalar(0.311);
  sketch.rotation.z = -0.43;
  ladder(k, sketch);
  k.text(missing, 'LAST SEEN: EVERYWHERE.', 0, 0.54, 0.116, 2.31, 0.177, '#543046');
  const exit = place(10040, -1.93),
    door = doorway(exit, 'SOLAR ACCESS');
  const j = makeJanet(k);
  exit.add(j.root);
  j.root.scale.setScalar(0.79);
  j.root.position.set(-1.72, 1.08, 0.25);
  k.box(exit, teal, -1.89, 0.548, 1.02, 1.84, 1.09, 0.48);
  k.box(exit, gold, -1.89, 1.08, 1.03, 1.97, 0.08, 0.64);
  return {
    landmarks: { '006-d1': directory, '006-d2': stub },
    dispose: () => k.dispose(),
    update(x: number, t: number, low: boolean) {
      for (const [at, p] of locations) p.visible = Math.abs(x - at) < 1050;
      if (weather.visible && !low) {
        vane.rotation.y = t * 3;
        puff.position.y = 1.94 + 0.12 * Math.sin(t * 2);
      }
      if (x < 2010) badgeAt = undefined;
      if (x > 2120 && badgeAt === undefined) badgeAt = t;
      if (staff.visible) {
        const a = t - (badgeAt ?? t),
          u = ease(a, 0, 0.75),
          scan = pulse(a, 0.43, 0.83, 1.02, 1.22),
          walk = ease(a, 1.97, 2.84);
        carrier.visible = walk < 1;
        carrier.position.set(
          -2.93 + u * 1.55 + walk * 1.47,
          low ? 0 : 0.034 * Math.abs(Math.sin(a * 12)) * (1 - scan),
          0.65 - walk * 0.66,
        );
        spy.act(a < 1 ? 'employee' : 'camera', a - 1, low);
        spy.card.position.set(0.26 * scan, 0.299 + 0.27 * scan, 0.211 + 0.12 * scan);
        light.material.color.setHex(a > 0.84 && a < 3 ? 0x36ff80 : 0xc52823);
        entry.rotation.y = -1.46 * pulse(a, 1.86, 2.41, 2.89, 3.27);
      }
      if (exit.visible) {
        const hold = pulse(x, 9750, 9930, 10082, 10241);
        door.rotation.y = -1.49 * hold;
        j.act(x < 9880 ? 'nervous' : hold ? 'sympathy' : 'type', t, 5, low, {
          look: pulse(x, 9520, 9610, 9650, 9760),
        });
        j.headset.visible = false;
        if (hold) j.right(0.69 + 0.36 * hold, 0.24, 0.46 + 0.62 * hold);
      }
    },
  };
}

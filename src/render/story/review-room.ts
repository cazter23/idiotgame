import type { Group } from 'three';
import { Kit, group, ease, ink, cream, gold, red, teal, pulse } from './kit';
import { makeJanet } from './staff';
import { makeAuditor } from './visitors';
import { officeSet } from './office-set';
import { file } from './props-story';
import type { Episode } from '../../cinematics/reserve';

type Camera = (x: number, y: number, z: number, d: number, yaw?: number, up?: number) => void;

export function reviewRoom(k: Kit, p: Group, id: Episode, shot: Camera) {
  const office = officeSet(k, 1.99),
    janet = makeJanet(k);
  p.add(office.root, janet.root);
  office.keys.visible = office.name.visible = office.assignment.visible = office.phone.visible = false;
  office.stationery.visible = false;
  office.printer.feed(0, false);
  const start = id === '002A' ? 8 : id === '002B' ? 10.2 : 20;
  const stage = id === '003B' ? 2 : 1;
  const cabinet = id === '002A' ? locker(k, p) : null;
  const auditor = cabinet ? null : makeAuditor(k);
  if (auditor) p.add(auditor.root);
  const slide = id === '003B' ? evidence(k, p) : null;
  const papers = id === '002B' ? dispute(k, p) : null;
  return {
    start,
    freeze: (canvas: HTMLCanvasElement) => slide?.freeze(canvas),
    draw(t: number, r: boolean) {
      office.setStage(stage, t - start, r);
      if (cabinet) {
        office.printer.base.visible = false;
        janet.root.position.x = 0.84;
        janet.mug.root.visible = false;
        const open = ease(t, 8.28, 9.27);
        janet.act(t < 11 ? 'brow' : 'blink', t - 8, stage, r, { look: -0.43 });
        cabinet.door.rotation.x = -1.88 * open;
        cabinet.icons.forEach((cell, idx) => {
          const gleam = r ? 0 : pulse(t, 9.25 + idx * 0.14, 9.5 + idx * 0.14, 9.65 + idx * 0.14, 10.2 + idx * 0.14);
          cell.scale.setScalar(1 + 0.11 * gleam);
        });
        janet.left(-0.71, 0.18 + 1.04 * open, 0.98 + 0.46 * Math.sin(open * Math.PI));
        shot(-0.35, 1.03, 0.73, 5.31 - (r ? 0 : 0.66 * ease(t, 9.2, 12)), 0.086, 0.084);
      } else if (auditor && papers) {
        const reach = ease(t, 15.05, 16.25),
          pull = ease(t, 16.3, 17.15);
        const feed = ease(t, 10.22, 11.15),
          take = ease(t, 11.65, 12.55);
        papers.report.position.set(-2.11 + 1.87 * take, 0.37 + feed - 0.67 * take, 1.08 + 0.11 * take);
        papers.report.rotation.set(-0.19 * take, 0.22 * (1 - take), 0.06 * take);
        papers.report.visible = t < 13.4;
        janet.act(t < 12.55 ? 'read' : t < 14.3 ? 'sigh' : 'nervous', t - (t < 12.55 ? 10.2 : 12.55), stage, r, {
          look: -0.86 + take * 0.59 - pull * 0.67,
        });
        janet.doc.visible = false;
        if (t < 13.4) janet.left(-0.52 - 0.81 * Math.sin(take * Math.PI), 0.24 + 0.43 * take, 1.16);
        const sign = ease(t, 13.6, 14.55);
        papers.pen.visible = t >= 13.4 && t < 15.6;
        papers.pen.position.set(
          0.22 + 0.36 * sign,
          0.19 + 0.37 * (1 - sign) - 0.063 * pulse(t, 13.52, 13.7, 14.45, 14.75),
          1.43 + 0.054 * Math.sin(sign * 23),
        );
        if (papers.pen.visible)
          janet.right(papers.pen.position.x + 0.12, papers.pen.position.y + 0.22, papers.pen.position.z);
        papers.signature.scale.x = 0.36 * sign;
        papers.signature.position.x = 0.22 + 0.18 * sign;
        papers.order.position.z = 1.22 + 1.77 * ease(t, 19.21, 20);
        papers.folder.position.x = -0.47 - 1.67 * pull;
        auditor.root.visible = t >= 15;
        auditor.root.position.set(-3.75 + 2.48 * reach, 0, 0.01);
        auditor.root.scale.setScalar(0.93);
        auditor.act(t < 17.95 ? 'deliver' : 'stamp', t < 17.95 ? t - 15.0 : t - 17.98, r);
        auditor.folder.visible = false;
        office.printer.base.visible = t < 15;
        papers.mark.visible = t >= 18.72;
        auditor.stamp.position.y += 0.138;
        papers.mark.scale.setScalar(1 + (r ? 0 : 0.09 * pulse(t, 18.72, 18.76, 18.77, 18.91)));
        if (t < 17.95)
          auditor.glove.position.set(
            (papers.folder.position.x - 0.21 - auditor.root.position.x) / 0.93,
            0.29,
            1.48,
          );
        const recoil = ease(t, 18.78, 19.23);
        auditor.otherGlove.position.z -= 1.1 * recoil;
        auditor.stamp.position.z -= 1.06 * recoil;
        auditor.glove.position.z -= 1.06 * recoil;
        auditor.glove.position.y += 0.58 * recoil;
        auditor.stamp.position.y += 0.58 * recoil;
        if (t < 11.7) shot(-2.12, 1.24, 1.09, 2.51, 0.21, 0.01);
        else if (t < 13.4) shot(-0.56, 0.9, 0.67, 4.35, 0.1, 0.12);
        else if (t < 15) shot(0.08, 0.12, 1.24, 2.28, 0.04, 1.28);
        else {
          const zoom = r ? Number(t >= 18.91) : ease(t, 18.56, 19.37);
          shot(
            -0.76 - 0.73 * zoom,
            0.64 - 0.53 * zoom,
            0.97 + 0.39 * zoom,
            4.69 - 2.85 * zoom,
            0.05,
            0.21 + 0.79 * zoom,
          );
        }
      } else if (auditor && slide) {
        const clip = ease(t, 23.03, 24.38),
          pan = r ? Number(t > 20.72) : ease(t, 20.25, 21.87);
        office.printer.base.visible = false;
        janet.root.position.x = 1.04;
        janet.mug.root.visible = false;
        janet.act('nervous', t - 20, stage, r, { look: -0.88 });
        janet.left(-0.33 - 0.56 * clip, 0.28 + 0.41 * clip, 0.87 + 0.64 * clip);
        auditor.root.position.set(-1.06, 0.31, 0.13);
        auditor.root.rotation.y = 0.18;
        auditor.act('inspect', t - 20.79, r);
        auditor.folder.visible = false;
        slide.tab.visible = t >= 22.63;
        slide.order.position.set(2.92 - 2.43 * clip, 0.34 + 0.17 * clip, 0.86 + 0.72 * clip);
        slide.order.rotation.z = -0.36 + 0.23 * clip;
        slide.clip.visible = t >= 24.34;
        const push = r ? 0 : ease(t, 23.95, 25);
        shot(
          -0.33 + 0.22 * pan + 0.58 * push,
          0.61 + 0.31 * pan - 0.42 * push,
          1.44 - 0.55 * pan + 0.69 * push,
          1.34 + 3.47 * pan - 3.4 * push,
          0.115 * pan,
          0.08 * pan,
        );
      }
    },
  };
}
function locker(k: Kit, p: Group) {
  const g = group(p, -1.17, 0, 1);
  k.box(g, 0x8997a2, 0, 0.67, 0, 2.29, 1.35, 0.73, 0.1);
  k.box(g, ink, 0, 0.62, 0.36, 2.16, 1.13, 0.12);
  const icons: Group[] = [];
  for (let i = -1; i <= 1; i++) {
    const cell = group(g, i * 0.69, 0.69, 0.475);
    icons.push(cell);
    k.box(cell, teal, 0, 0, 0, 0.644, 0.91, 0.08);
    k.text(cell, ['GUST', 'EARTH', 'BOULDER'][i + 1], 0, -0.31, 0.059, 0.55, 0.139);
    if (i < 0)
      for (let j = 0; j < 3; j++)
        k.wire(
          cell,
          0x96ecff,
          0.034,
          [-0.25, 0.23 - j * 0.126, 0.13],
          [0.13, 0.23 - j * 0.126, 0.13],
          [0.21, 0.27 - j * 0.126, 0.13],
          [0.16, 0.33 - j * 0.126, 0.13],
        );
    if (i === 0)
      for (let j = -1; j <= 1; j++) {
        k.box(cell, 0xb6743e, j * 0.16, 0.04 - j * j * 0.07, 0.128, 0.15, 0.41, 0.14);
        k.box(cell, 0x84bd52, j * 0.16, 0.25 - j * j * 0.07, 0.13, 0.16, 0.096, 0.15);
      }
    if (i > 0) {
      k.oval(cell, 0x99848a, 0, 0.11, 0.149, 0.49, 0.46, 0.42);
      k.oval(cell, 0xc6bbc0, -0.086, 0.21, 0.31, 0.142, 0.093, 0.083);
    }
  }
  const door = group(g, 0, 1.27, 0.58);
  k.box(door, 0xaebbc2, 0, -0.59, 0, 2.25, 1.18, 0.12);
  for (const s of [-1, 1]) {
    k.box(door, teal, 0, -0.61, s * 0.062, 1.83, 0.49, 0.031);
    const name = k.text(door, 'STARTER KIT', 0, -0.61, s * 0.084, 1.62, 0.29);
    if (s < 0) name.rotation.x = Math.PI;
  }
  k.box(door, gold, 0, -1.05, 0.12, 0.46, 0.08, 0.12);
  return { door, icons };
}
function dispute(k: Kit, p: Group) {
  const report = group(p);
  k.box(report, cream, 0, 0, 0, 0.98, 0.94, 0.03);
  k.box(report, teal, 0, 0.29, 0.02, 0.92, 0.26, 0.01);
  k.text(report, 'DIVINITY DISPUTE', 0, 0.34, 0.028, 0.83, 0.11);
  k.text(report, '#002-R', 0, 0.228, 0.028, 0.39, 0.092);
  k.text(report, 'CLAIMANT:', 0, 0.073, 0.024, 0.53, 0.092, '#473443');
  k.text(report, 'ROCK (MOSSY)', 0, -0.057, 0.024, 0.86, 0.14, '#ad3244');
  k.oval(report, 0x817282, 0, -0.28, 0.026, 0.39, 0.22, 0.028);
  k.oval(report, 0x7f9e4c, 0, -0.21, 0.037, 0.29, 0.11, 0.032);
  const folder = file(k, 'Assignment', 'GARY');
  p.add(folder);
  folder.rotation.x = -1.57;
  folder.position.set(-0.47, 0.16, 1.65);
  const order = group(p, 0.38, 0.17, 1.22);
  order.rotation.x = -1.57;
  k.box(order, 0x8ad3fc, 0, 0, 0, 0.83, 0.81, 0.043);
  k.text(order, 'NIMBUS', 0, 0.27, 0.026, 0.64, 0.128, '#1a4763');
  for (let i = -1; i <= 1; i++) k.oval(order, cream, 0.118 * i, 0.074 - 0.053 * i * i, 0.025, 0.226, 0.22, 0.054);
  const signature = k.text(order, 'Janet', 0, -0.23, 0.027, 0.36, 0.121, '#3e3854');
  const pen = group(p);
  k.drum(pen, ink, 0.105, 0.201, 0, 0.051, 0.49).rotation.z = -0.48;
  k.oval(pen, gold, 0, 0, 0, 0.054);
  const mark = group(p, -1.49, 0.207, 1.36);
  mark.rotation.set(-1.57, 0, 0.072);
  k.box(mark, red, 0, 0, 0, 1.12, 0.28, 0.021);
  k.text(mark, 'UNDER REVIEW', 0, 0, 0.013, 1.04, 0.167);
  return { folder, report, order, signature, pen, mark };
}
function evidence(k: Kit, p: Group) {
  const slide = group(p, -0.33, 0.61, 1.41);
  k.box(slide, ink, 0, 0, 0, 1.52, 0.926, 0.051);
  const photo = k.print(slide, 'exhibit', 0, 0, 0.03, 1.38, 0.776, () => {});
  const texture = photo.material.map!;
  const tab = group(slide, -0.49, -0.33, 0.06);
  tab.rotation.z = 0.14;
  k.box(tab, red, 0, 0, 0, 0.58, 0.19, 0.029);
  k.text(tab, 'BREACH', 0, 0, 0.022, 0.51, 0.124);
  const order = group(p);
  k.box(order, gold, 0, 0, 0, 0.68, 0.87, 0.063);
  k.box(order, cream, 0, 0, 0.035, 0.597, 0.78, 0.016);
  k.text(order, 'RETRIEVAL ORDER', 0, 0.292, 0.05, 0.56, 0.105, '#8c4318');
  k.ring(order, gold, 0, 0.105, 0.058, 0.164, 0.029).scale.y = 0.44;
  k.wire(
    order,
    teal,
    0.016,
    [0.13, 0.102, 0.061],
    [0.2, -0.135, 0.06],
    [-0.099, -0.187, 0.06],
    [0, -0.026, 0.06],
    [0.021, -0.118, 0.06],
  );
  k.text(order, 'HALO TETHER', 0, -0.296, 0.051, 0.51, 0.092, '#8c4318');
  const clip = k.wire(
    order,
    ink,
    0.014,
    [-0.19, 0.313, 0.08],
    [-0.201, 0.459, 0.082],
    [-0.137, 0.452, 0.078],
    [-0.131, 0.312, 0.078],
    [-0.169, 0.297, 0.078],
    [-0.166, 0.388, 0.078],
  );
  return {
    tab,
    order,
    clip,
    freeze(canvas: HTMLCanvasElement) {
      // Re-render the exact final mountain pose on a seek directly into the office.
      const sheet = texture.image as HTMLCanvasElement;
      sheet.width = 960;
      sheet.height = 540;
      const c = sheet.getContext('2d')!;
      c.filter = 'grayscale(1) contrast(1.14)';
      c.drawImage(canvas, 0, 0, 960, 540);
      texture.needsUpdate = true;
    },
  };
}

import * as T from 'three';
import { Kit, group, contact, ease, lerp, pulse, ink, red, gold, cream, teal } from './kit';
import { makeActor } from './gary-poses';
import { makeJanet } from './staff';
import { makeAuditor, makeSun } from './visitors';
import { officeSet } from './office-set';
import { blanket, file, rubberStamp } from './props-story';
import { ellipse, gradient, label, line, navy, rect, type Paint } from '../audacity/studio';

export type ShotFn = (x: number, y: number, z: number, distance: number, yaw?: number, up?: number) => void;

const bamboo = 0xd6b06c,
  bambooDark = 0x8f6230,
  thatch = 0xc98b44,
  basalt = 0x3b3244,
  basaltMid = 0x52455c,
  jungle = 0x2f7c54,
  jungleBright = 0x4da866,
  lavaOrange = 0xff6b24,
  lavaGold = 0xffcb45,
  turquoise = 0x35d6c6,
  hibiscus = 0xf2576b;

function palm(k: Kit, p: T.Group, x: number, y: number, z: number, lean = 0.16, scale = 1) {
  const g = group(p, x, y, z);
  g.scale.setScalar(scale);
  for (let i = 0; i < 6; i++) {
    const seg = k.drum(g, i % 2 ? bambooDark : 0x7b4c28, lean * i * i * 0.08, 0.3 + i * 0.56, 0, 0.28 - i * 0.022, 0.62);
    seg.rotation.z = -lean * (0.2 + i * 0.12);
  }
  const crown = group(g, lean * 2.1, 3.65, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.25;
    const frond = group(crown);
    frond.rotation.y = a;
    frond.rotation.z = -0.38 - (i % 2) * 0.16;
    k.oval(frond, i % 2 ? jungle : jungleBright, 0.92, 0.12, 0, 1.85, 0.2, 0.55);
    k.oval(frond, jungleBright, 1.72, -0.1, 0, 0.9, 0.14, 0.36).rotation.z = -0.35;
  }
  for (const [cx, cz] of [
    [-0.14, 0.12],
    [0.14, 0.08],
    [0, -0.14],
  ])
    k.oval(crown, 0x6f4325, cx, -0.18, cz, 0.26);
  return g;
}

function hibiscusFlower(k: Kit, p: T.Group, x: number, y: number, z: number, s = 1, col = hibiscus) {
  const f = group(p, x, y, z);
  f.scale.setScalar(s);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    k.oval(f, col, Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0, 0.17, 0.17, 0.05);
  }
  k.oval(f, lavaGold, 0, 0, 0.03, 0.1);
  return f;
}

function tikiArch(k: Kit, p: T.Group, x: number, y: number, z: number, scorched = true) {
  const g = group(p, x, y, z);
  for (const s of [-1, 1]) {
    k.drum(g, bamboo, s * 1.48, 1.45, 0, 0.26, 2.95);
    for (let j = 0; j < 4; j++) k.ring(g, bambooDark, s * 1.48, 0.42 + j * 0.68, 0, 0.14, 0.03).rotation.x = Math.PI / 2;
    k.box(g, scorched ? 0x6a4332 : bambooDark, s * 1.48, 0.12, 0, 0.48, 0.24, 0.48);
  }
  k.ring(g, bamboo, 0, 2.65, 0, 1.5, 0.14, Math.PI);
  k.ring(g, thatch, 0, 2.86, 0, 1.62, 0.22, Math.PI);
  k.box(g, 0x0b4c5b, 0, 2.88, 0.24, 2.48, 0.66, 0.1, 0.04);
  k.box(g, gold, 0, 2.88, 0.21, 2.58, 0.74, 0.06, 0.04);
  k.text(g, 'TIKI SPA', 0, 3.01, 0.31, 1.9, 0.28, '#fff4cf');
  k.text(g, 'OPEN FOREVER', 0, 2.71, 0.31, 1.75, 0.18, '#ffd468');
  hibiscusFlower(k, g, -1.32, 2.68, 0.24, 1.15, hibiscus);
  hibiscusFlower(k, g, 1.32, 2.68, 0.24, 1.15, scorched ? 0x453238 : 0xff9f45);
  if (scorched) {
    // Crooked scorched lantern & dangling bunting
    k.wire(g, ink, 0.018, [-1.3, 2.38, 0.18], [-0.45, 2.02, 0.18], [0.45, 2.06, 0.18], [1.3, 2.35, 0.18]);
    for (let i = -2; i <= 2; i++) {
      const flag = k.prop(g, i === 1 ? 0x3b2a30 : i % 2 ? hibiscus : gold, i * 0.44, 2.02 + Math.abs(i) * 0.06, 0.18, 0.26, 0.32, 0.04, 'cone');
      flag.rotation.z = Math.PI + (i === 1 ? 0.3 : 0);
    }
  }
  return g;
}

function paintBrochureLeft(c: Paint) {
  rect(c, '#fff6df', 0, 0, 100, 100);
  rect(c, '#0e6974', 4, 4, 92, 16);
  label(c, '★ ★ ★ ★ ★', 50, 12, 9.5, '#ffd84d');
  label(c, 'NATURALLY', 50, 29, 9.5, '#0e6974');
  label(c, 'HEATED POOLS', 50, 39, 9.5, '#e05344');
  // Sparkling pool icon
  ellipse(c, '#32d2c7', 50, 58, 34, 14);
  ellipse(c, '#aaf7f0', 46, 55, 22, 6);
  for (let i = 0; i < 3; i++) line(c, '#ffffff', 1.8, 30 + i * 16, 48, 34 + i * 16, 44, 30 + i * 16, 40);
  // Hibiscus blooms
  for (const [hx, hy, col] of [
    [22, 80, '#f2576b'],
    [78, 80, '#ff9843'],
  ] as const) {
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ellipse(c, col, hx + Math.cos(a) * 6, hy + Math.sin(a) * 6, 6, 6);
    }
    ellipse(c, '#ffd84d', hx, hy, 4, 4);
  }
  label(c, 'FREE TOWELS', 50, 82, 7.2, navy);
  label(c, 'WARM YEAR ROUND', 50, 91, 6.2, '#6c5a4d');
}

function paintBrochureCenter(c: Paint) {
  rect(c, gradient(c, 0, 100, '#58d4e8', '#fff4cc'), 0, 0, 100, 100);
  // Friendly turquoise sea & golden beach
  rect(c, '#21b8b0', 0, 56, 100, 26);
  ellipse(c, '#8bf2ea', 50, 68, 44, 9);
  rect(c, '#f6d186', 0, 78, 100, 22);
  // Golden tropical sun
  ellipse(c, '#ffe05c', 78, 22, 13, 13);
  // Cheerful palm silhouettes
  line(c, '#7c4e2a', 4, 16, 80, 12, 54, 17, 36);
  for (const [dx, dy] of [
    [-14, -3],
    [14, -4],
    [-11, 7],
    [12, 6],
  ])
    line(c, '#2e9c5c', 3.4, 17, 36, 17 + dx, 36 + dy);
  // Smiling Gary-style holidaymaker floating happily in the turquoise pool
  ellipse(c, '#ff6e7f', 52, 69, 15, 6);
  ellipse(c, '#32d2c7', 52, 69, 7, 3);
  ellipse(c, '#ffc594', 52, 61, 7, 7);
  rect(c, '#e0473c', 45, 53, 14, 5, 2);
  ellipse(c, '#fff6da', 55, 50, 3, 3);
  ellipse(c, navy, 49, 60, 1.3, 1.3);
  ellipse(c, navy, 55, 60, 1.3, 1.3);
  line(c, navy, 1.4, 49, 64, 52, 66, 55, 64);
  // Header banner
  rect(c, '#0b4c5b', 6, 6, 88, 18, 4);
  label(c, 'TIKI SPA', 50, 15.5, 13.5, '#fff4cf');
  // Bottom golden ribbon
  rect(c, '#ffb939', 10, 81, 80, 13, 3);
  label(c, 'OPEN FOREVER', 50, 88, 9.2, '#1d1e30');
}

function paintBrochureRight(c: Paint) {
  rect(c, '#fff6df', 0, 0, 100, 100);
  rect(c, '#e05344', 4, 4, 92, 15);
  label(c, 'SPECTACULAR', 50, 11.5, 8.8, '#fff6df');
  label(c, 'MOUNTAIN VIEWS', 50, 27, 8.4, '#0e6974');
  // Suspiciously optimistic cartoon volcano puffing heart steam
  c.fillStyle = '#5f4b5c';
  c.beginPath();
  c.moveTo(18, 72);
  c.lineTo(40, 44);
  c.lineTo(60, 44);
  c.lineTo(82, 72);
  c.closePath();
  c.fill();
  rect(c, '#ff9f45', 40, 43, 20, 4);
  ellipse(c, '#ffffff', 46, 36, 7, 5);
  ellipse(c, '#ffffff', 55, 34, 8, 6);
  // Sunglasses on happy volcano
  rect(c, '#1d1e30', 37, 53, 11, 6, 2);
  rect(c, '#1d1e30', 52, 53, 11, 6, 2);
  line(c, '#1d1e30', 2, 48, 56, 52, 56);
  line(c, '#fff6df', 2, 44, 64, 50, 68, 56, 64);
  label(c, '★★★★★', 50, 80, 10, '#e3961a');
  label(c, 'NO REFUNDS · ENJOY!', 50, 90, 5.8, '#6c5a4d');
}

function paintVolcanoMonitor(c: Paint) {
  rect(c, '#2d1c30', 0, 0, 100, 100);
  rect(c, gradient(c, 0, 100, '#5a223a', '#ff7426'), 4, 4, 92, 76);
  c.fillStyle = '#2d2334';
  c.beginPath();
  c.moveTo(8, 80);
  c.lineTo(38, 32);
  c.lineTo(62, 32);
  c.lineTo(92, 80);
  c.closePath();
  c.fill();
  // Lava burst
  ellipse(c, '#ffcb45', 50, 26, 16, 12);
  ellipse(c, '#ff6b24', 50, 20, 22, 11);
  for (const [x, y] of [
    [28, 18],
    [72, 16],
    [34, 10],
    [66, 10],
  ])
    ellipse(c, '#ff9843', x, y, 4, 4);
  rect(c, '#1d1e30', 4, 80, 92, 16);
  label(c, 'MT. SIZZLE · LIVE', 50, 88, 7.6, '#ffd84d');
}

function paintTetherManual(c: Paint) {
  rect(c, '#ffd64d', 0, 0, 100, 100);
  rect(c, '#1d1e30', 4, 4, 92, 17);
  label(c, 'HALO TETHER', 50, 12.5, 10.5, '#ffd84d');
  label(c, 'FIELD MANUAL · ALREADY ISSUED', 50, 26.5, 5.4, '#3d2c1c');
  // Central glowing circular halo loop — matches into Tiki Spa Welcome Gate!
  c.strokeStyle = '#1d1e30';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(50, 54, 21, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = '#fff5c8';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(50, 54, 21, 0, Math.PI * 2);
  c.stroke();
  line(c, '#0e6974', 3.5, 50, 75, 50, 88, 66, 84);
  ellipse(c, '#ff8e3c', 50, 54, 6, 6);
  rect(c, '#0e6974', 10, 88, 80, 8, 2);
  label(c, 'SWING ABOVE LAVA', 50, 92, 5.8, '#fff6df');
}

function paintChronoSeal(c: Paint) {
  rect(c, '#16283e', 0, 0, 100, 100);
  c.strokeStyle = '#52f0ff';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(50, 48, 33, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = '#ffd84d';
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(50, 48, 27, 0, Math.PI * 2);
  c.stroke();
  // Hourglass emblem
  c.fillStyle = '#ffd84d';
  c.beginPath();
  c.moveTo(36, 30);
  c.lineTo(64, 30);
  c.lineTo(50, 48);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(36, 66);
  c.lineTo(64, 66);
  c.lineTo(50, 48);
  c.closePath();
  c.fill();
  ellipse(c, '#52f0ff', 50, 48, 5, 5);
  label(c, 'CHRONO AUTHORISED', 50, 90, 7.2, '#52f0ff');
}

/** 004A — Luxury Accommodation (18s) */
export function buildSizzleIntro(
  k: Kit,
  outside: T.Group,
  hr: T.Group,
  actor: ReturnType<typeof makeActor>,
  shot: ShotFn,
) {
  // ---- SHOT 1 & MATCH-CUT GATE: Volcanic Tiki Spa Resort ----
  const resort = group(outside);
  // Boardwalk & volcanic rim terrain
  k.box(resort, basalt, 0, -1.6, -2.5, 22, 3.2, 9, 0.22);
  k.box(resort, jungle, 0, -0.08, -2.2, 22, 0.3, 6.4, 0.14);
  for (let i = -7; i <= 7; i++) k.box(resort, i % 2 ? bamboo : bambooDark, i * 0.56, 0.05, 0.35, 0.52, 0.1, 2.3);
  // Glowing molten caldera moat behind the boardwalk
  const lavaPool = k.box(resort, lavaOrange, 0, -0.12, -5.8, 20, 0.32, 3.6);
  lavaPool.material.emissive.setHex(0xc93a0c);
  // Towering erupting volcano behind the dilapidated resort
  const volcano = group(resort, 0.4, -0.8, -11.5);
  k.prop(volcano, 0x3b2c3d, 0, 4.8, 0, 12.5, 11.4, 9.5, 'cone');
  k.prop(volcano, 0x2b2030, -4.6, 3.2, -1.5, 8.5, 8.2, 7.5, 'cone');
  k.prop(volcano, 0x2f2336, 4.9, 3.6, -1.2, 9, 8.8, 7.5, 'cone');
  // Glowing caldera mouth & magma rivers running down slopes
  const craterGlow = k.oval(volcano, lavaGold, 0, 8.6, 0.8, 2.9, 1.3, 2.2);
  craterGlow.material.emissive.setHex(0xff741c);
  for (const [vx, rot] of [
    [-0.75, 0.22],
    [0.15, -0.05],
    [0.85, -0.25],
  ]) {
    const vein = k.box(volcano, lavaOrange, vx * 1.6, 5.4, 2.8, 0.38, 6.2, 0.32);
    vein.rotation.z = rot;
    vein.material.emissive.setHex(0xd64810);
  }
  const arch = tikiArch(k, resort, 0, 0.08, -1.65, true);
  palm(k, resort, -3.4, 0.04, -1.8, -0.18, 1.05);
  palm(k, resort, 3.55, 0.04, -2.1, 0.2, 1.12);
  palm(k, resort, -5.4, 0.04, -4.2, -0.12, 1.3);
  palm(k, resort, 5.6, 0.04, -4.4, 0.14, 1.25);
  // Dilapidated umbrella + crooked sun lounger
  const lounger = group(resort, -2.5, 0.12, -0.35);
  lounger.rotation.y = 0.28;
  k.box(lounger, bamboo, 0, 0.18, 0, 1.5, 0.12, 0.65);
  k.box(lounger, 0x3a2b30, -0.45, 0.42, 0, 0.6, 0.1, 0.62).rotation.z = -0.58;
  k.drum(lounger, bambooDark, 0.72, 1.05, -0.25, 0.09, 2.1).rotation.z = -0.22;
  const umb = k.prop(lounger, hibiscus, 0.96, 1.98, -0.25, 1.85, 0.62, 1.85, 'cone');
  umb.rotation.z = -0.28;
  // Volcanic bombs & embers (instanced, deterministic!)
  const bombMat = new T.MeshBasicMaterial();
  const bombs = new T.InstancedMesh(k.own(new T.IcosahedronGeometry(0.42, 0)), bombMat, 42);
  for (let i = 0; i < 42; i++) bombs.setColorAt(i, new T.Color(i % 3 === 0 ? lavaGold : i % 2 ? lavaOrange : 0x453540));
  bombs.frustumCulled = false;
  resort.add(bombs);
  k.release.push(() => {
    bombs.dispose();
    bombMat.dispose();
  });
  const tmpObj = new T.Object3D();

  // Gary standing on boardwalk
  const garyWrap = group(resort, -0.25, 0.1, 0.55);
  garyWrap.add(actor.root);
  contact(garyWrap, 0, 0.01, 0, 1.05, 0.72);

  // Glossy 3-panel trifold holiday brochure held close to camera in Shot 1
  const brochure = group(resort, -0.25, 1.48, 2.55);
  const bCenter = group(brochure);
  k.box(bCenter, cream, 0, 0, -0.015, 0.92, 1.24, 0.025, 0.01);
  k.print(bCenter, 'brochure-c', 0, 0, 0.006, 0.88, 1.19, paintBrochureCenter);
  const bLeft = group(brochure, -0.46, 0, 0);
  k.box(bLeft, cream, -0.46, 0, -0.015, 0.92, 1.24, 0.025, 0.01);
  k.print(bLeft, 'brochure-l', -0.46, 0, 0.006, 0.88, 1.19, paintBrochureLeft);
  bLeft.rotation.y = 0.28;
  const bRight = group(brochure, 0.46, 0, 0);
  k.box(bRight, cream, 0.46, 0, -0.015, 0.92, 1.24, 0.025, 0.01);
  k.print(bRight, 'brochure-r', 0.46, 0, 0.006, 0.88, 1.19, paintBrochureRight);
  bRight.rotation.y = -0.28;
  // Gary's peach thumbs & fingers gripping both wings so he physically holds and lowers the brochure
  for (const [wing, sx] of [
    [bLeft, -0.92],
    [bRight, 0.92],
  ] as const) {
    const dir = Math.sign(sx);
    k.oval(wing, 0xffc699, sx - dir * 0.04, -0.06, 0.045, 0.16, 0.12, 0.09).rotation.z = dir * 0.25;
    k.oval(wing, 0xffc699, sx + dir * 0.05, -0.09, -0.04, 0.18, 0.22, 0.11);
  }
  const tmpV = new T.Vector3();

  // ---- SHOT 2 & 3: Heaven HR Briefing Room (stage 3) ----
  const office = officeSet(k, 2.15),
    janet = makeJanet(k),
    auditor = makeAuditor(k, 'UNDER REVIEW');
  hr.add(office.root, janet.root, auditor.root);
  office.keys.visible = office.name.visible = office.phone.visible = office.assignment.visible = office.printer.base.visible = false;
  office.stationery.visible = false;
  janet.root.position.set(0.15, 0, 0);
  auditor.root.position.set(1.95, 0.22, 0.42);
  auditor.root.rotation.y = -0.58;
  auditor.root.scale.setScalar(0.86);

  // Tall wooden presentation easel on left side of briefing room
  const easel = group(hr, -1.85, -1.42, -0.55);
  easel.rotation.y = 0.24;
  for (const s of [-1, 1]) {
    const leg = k.box(easel, bambooDark, s * 0.72, 1.65, 0, 0.11, 3.45, 0.11);
    leg.rotation.z = s * 0.15;
  }
  k.box(easel, bambooDark, 0, 1.55, -0.52, 0.11, 3.25, 0.11).rotation.x = 0.26;
  // White presentation board
  k.box(easel, cream, 0, 2.28, 0.12, 1.96, 1.72, 0.08, 0.02);
  // Left, right, bottom frame rails + split top frame pieces that SNAP when line punches through!
  k.box(easel, bambooDark, 0, 1.4, 0.16, 2.12, 0.14, 0.16);
  for (const s of [-1, 1]) k.box(easel, bambooDark, s * 1.0, 2.28, 0.14, 0.12, 1.78, 0.12);
  const topFrameL = group(easel, -0.45, 3.16, 0.14);
  k.box(topFrameL, bambooDark, 0, 0, 0, 1.18, 0.12, 0.12);
  const topFrameR = group(easel, 0.65, 3.16, 0.14);
  k.box(topFrameR, bambooDark, 0, 0, 0, 0.76, 0.12, 0.12);
  k.text(easel, 'MIRACLE EXPENDITURE', 0, 2.94, 0.175, 1.72, 0.16, '#1d1e30');
  k.text(easel, 'SUBJECT: GARY', 0, 2.75, 0.175, 1.15, 0.12, '#b83243');
  // Chart grid axes
  k.box(easel, ink, -0.76, 2.12, 0.17, 0.035, 1.18, 0.02);
  k.box(easel, ink, 0.02, 1.56, 0.17, 1.62, 0.035, 0.02);
  // Chunky 3D red expenditure curve: starts low on board, shoots THROUGH the top frame and UP THE WALL!
  const chartLine = k.wire(
    easel,
    red,
    0.048,
    [-0.72, 1.64, 0.21],
    [-0.36, 1.72, 0.21],
    [-0.04, 1.92, 0.21],
    [0.24, 2.34, 0.21],
    [0.44, 3.18, 0.21],
    [0.52, 4.18, -0.25],
    [0.56, 5.45, -1.2],
  );
  // Wall continuation red line painted right up the back wall!
  const wallBreakLine = k.box(hr, red, -1.16, 3.65, -4.1, 0.13, 3.4, 0.08);
  wallBreakLine.rotation.z = -0.05;
  // Wood splinters & falling plaster dust puffs when graph punches through the easel
  const splinters = Array.from({ length: 7 }, (_, i) => {
    const m = k.box(easel, i % 2 ? bambooDark : cream, 0.44, 3.22, 0.24, 0.14, 0.05, 0.05);
    return m;
  });

  // Live volcano feed board pinned on the right wall
  const feedBoard = group(hr, 2.25, 1.85, -1.65);
  feedBoard.rotation.y = -0.22;
  k.box(feedBoard, ink, 0, 0, 0, 1.54, 1.38, 0.09);
  k.print(feedBoard, 'volcano-feed', 0, 0, 0.06, 1.4, 1.24, paintVolcanoMonitor);

  // Brass pointers for Janet and Auditor
  const janetPointer = group(hr);
  k.drum(janetPointer, gold, 0, 0.42, 0, 0.035, 0.92).rotation.z = 0.55;
  const auditorPointer = group(hr);
  k.drum(auditorPointer, gold, 0, 0.55, 0, 0.036, 1.22).rotation.z = -0.92;

  // Bright yellow Halo Tether manual slid across desk in Shot 3 (elevated cleanly above desk clutter)
  const manual = group(hr, 0.12, 0.34, 1.38);
  manual.rotation.x = -Math.PI / 2;
  k.box(manual, gold, 0, 0, 0, 0.96, 1.16, 0.06, 0.02);
  k.print(manual, 'tether-manual', 0, 0, 0.036, 0.9, 1.09, paintTetherManual);
  const manualHalo = k.ring(manual, 0xfff5c8, 0, -0.04, 0.055, 0.21, 0.026);

  return {
    isOutside: (t: number) => t < 6 || t >= 16.55,
    draw(t: number, r: boolean) {
      const m = r ? 0 : t;
      if (t < 6) {
        // Shot 1: Brochure -> Volcanic Reveal
        garyWrap.visible = true;
        const drop = ease(t, 2.45, 3.48);
        const delight = ease(t, 3.65, 4.45);
        brochure.visible = drop < 0.99;
        brochure.position.set(-0.25, 1.48 - drop * 2.55, 2.55 - drop * 0.4);
        brochure.rotation.set(drop * 0.42, r ? 0 : Math.sin(m * 1.4) * 0.04, drop * 0.18);
        bLeft.rotation.y = 0.28 + drop * 0.35;
        bRight.rotation.y = -0.28 - drop * 0.35;
        // Gary reacts with pure joy once brochure drops
        actor.act(
          { pose: 'idleBreath', time: m },
          r,
          { pose: t < 4.35 ? 'realise' : 'waveBig', time: t - 3.5 },
          delight,
        );
        actor.rig.head.rotation.x -= 0.24 * delight;
        garyWrap.position.set(-0.25, 0.1, 0.55);
        garyWrap.rotation.y = 0.12 * (1 - delight);
        // Erupting lava bombs & embers
        for (let i = 0; i < 42; i++) {
          const cycle = (m * (0.42 + (i % 5) * 0.07) + i * 0.37) % 1;
          const arcX = Math.sin(i * 4.3) * (1.2 + cycle * 6.8);
          const arcY = 7.8 + Math.sin(cycle * Math.PI) * (3.2 + (i % 4) * 1.15) - cycle * 4.2;
          const arcZ = -10.8 + Math.cos(i * 2.7) * (1.1 + cycle * 4.2);
          tmpObj.position.set(arcX, arcY, arcZ);
          const sc = (0.14 + (i % 4) * 0.08) * (1 - cycle * 0.55);
          tmpObj.scale.setScalar(r ? sc * 0.85 : sc);
          tmpObj.rotation.set(m * 2 + i, m * 3 + i, i);
          tmpObj.updateMatrix();
          bombs.setMatrixAt(i, tmpObj.matrix);
        }
        bombs.instanceMatrix.needsUpdate = true;
        craterGlow.scale.setScalar(1 + (r ? 0 : 0.12 * Math.sin(m * 11)));
        // Camera: crisp full 3-panel brochure close-up -> rapid comic pull-back & upward tilt revealing erupting volcano!
        const rev = r ? Number(t >= 2.9) : ease(t, 2.55, 3.85);
        shot(-0.22 + 0.18 * rev, 1.48 + 0.85 * rev, 2.55 - 3.6 * rev, 3.25 + 5.25 * rev, 0.04 * rev, -0.02 + 0.2 * rev);
      } else if (t < 16.55) {
        // Shot 2 & 3: Heaven HR Briefing Room
        office.setStage(3, t - 6, r);
        const punch = ease(t, 6.85, 8.35);
        const snapped = punch > 0.62;
        const graphSegs = Math.max(1, Math.round(24 * ease(t, 6.1, 8.6)));
        chartLine.geometry.setDrawRange(0, graphSegs * 48);
        wallBreakLine.visible = punch > 0.72;
        wallBreakLine.scale.y = ease(t, 7.65, 8.65);
        topFrameL.rotation.z = snapped ? 0.24 * ease(t, 7.55, 8.1) : 0;
        topFrameR.rotation.z = snapped ? -0.46 * ease(t, 7.55, 8.1) : 0;
        topFrameR.position.y = 3.16 + (snapped ? 0.16 * ease(t, 7.55, 8.1) : 0);
        splinters.forEach((sp, i) => {
          const u = ease(t, 7.52, 8.75);
          sp.visible = u > 0 && u < 1 && !r;
          sp.position.set(0.42 + Math.sin(i * 2.5) * u * 1.4, 3.22 + Math.sin(u * Math.PI) * 0.7 - u * 1.9, 0.24 + u * 0.5);
          sp.rotation.set(u * 5 + i, u * 4, u * 7);
        });
        // Auditor silently points at the volcano feed at t = 9.0..12.8
        const audPoint = ease(t, 9.0, 9.6) * (1 - ease(t, 12.7, 13.2));
        auditor.act(t < 8.8 ? 'straighten' : audPoint > 0.2 ? 'point' : 'paperwork', t < 8.8 ? t - 6.2 : t - 9.0, r);
        auditor.folder.visible = t < 8.9 || t >= 13.0;
        auditorPointer.visible = audPoint > 0.1;
        if (auditorPointer.visible) {
          auditor.root.updateMatrixWorld(true);
          auditor.otherGlove.getWorldPosition(tmpV);
          auditorPointer.position.set(tmpV.x - 0.14, tmpV.y - 0.12, tmpV.z - 0.18);
          auditorPointer.rotation.set(0, -0.45 * audPoint, 0.25 * audPoint);
        }
        // Janet follows the pointer, then calmly slides Halo Tether manual forward at t = 13.0..16.55
        const follow = ease(t, 9.8, 10.6) * (1 - ease(t, 12.8, 13.4));
        const slide = ease(t, 13.3, 14.95);
        janet.act(
          t < 9.7 ? 'blink' : t < 13.0 ? 'brow' : 'slide',
          t < 9.7 ? t - 7.7 : t < 13.0 ? t - 9.7 : t - 13.0,
          3,
          r,
          { look: -0.45 * (1 - follow) + 0.85 * follow - 0.15 * slide, raise: follow * 0.8 },
        );
        janet.doc.visible = false;
        janetPointer.visible = t < 13.35;
        const jPtrY = 0.52 - 0.36 * ease(t, 12.6, 13.2);
        janetPointer.position.set(-0.58, jPtrY, 0.78);
        if (janetPointer.visible) {
          janet.left(-0.48, jPtrY + 0.08, 0.82);
        }
        if (t >= 13.0) {
          janet.left(-0.24, 0.12, 1.05 + 0.58 * slide);
          janet.right(0.32, 0.12, 1.05 + 0.58 * slide);
        }
        manual.visible = t >= 13.0;
        manual.position.set(0.12, 0.34, 1.25 + 0.58 * slide);
        manual.rotation.z = -0.08 * (1 - slide);
        manualHalo.scale.setScalar(1 + 0.12 * Math.sin(m * 6) * slide);
        if (t < 13.0) {
          const pan = r ? Number(t >= 9.0) : ease(t, 8.85, 10.2);
          shot(-0.35 + 0.95 * pan, 1.32 - 0.1 * pan, 0.15, 6.25 - 0.4 * pan, -0.08 + 0.16 * pan, 0.08);
        } else {
          // Frame the bright yellow Halo Tether manual cleanly, then push straight into its golden halo emblem!
          const tiltDown = r ? 1 : ease(t, 13.0, 14.3);
          const push = r ? Number(t >= 15.6) : ease(t, 15.1, 16.55);
          shot(
            0.12,
            0.88 - 0.54 * tiltDown,
            1.28 + 0.55 * tiltDown,
            4.35 - 1.55 * tiltDown - 2.18 * push,
            0.03 * (1 - tiltDown),
            0.28 + 0.88 * tiltDown + 0.38 * push,
          );
        }
      } else {
        // Final 1.45s match-cut: circular halo loop expands straight into Tiki Spa Welcome Gate!
        brochure.visible = false;
        garyWrap.visible = false;
        const glide = r ? 0.5 : ease(t, 16.55, 18.0);
        arch.position.set(0, 0.08, -1.65);
        for (let i = 0; i < 42; i++) {
          tmpObj.position.set(Math.sin(i * 4.3) * 5, 6 + (i % 4), -12);
          tmpObj.scale.setScalar(0.16);
          tmpObj.updateMatrix();
          bombs.setMatrixAt(i, tmpObj.matrix);
        }
        bombs.instanceMatrix.needsUpdate = true;
        shot(0, 2.2 - 0.8 * glide, -1.65 - 2.4 * glide, 3.2 - 1.6 * glide, 0, 0.04);
      }
    },
  };
}

/** 004B — Performance Review (25s) */
export function buildSizzleOutro(
  k: Kit,
  outside: T.Group,
  hr: T.Group,
  actor: ReturnType<typeof makeActor>,
  shot: ShotFn,
) {
  // ---- SHOT 1 & 2: Volcanic Crater Rim Summit ----
  const summit = group(outside);
  k.box(summit, basalt, 0, -1.55, -2.5, 22, 3.1, 8.5, 0.25);
  k.box(summit, basaltMid, 0, -0.05, -0.8, 14, 0.32, 4.6, 0.12);
  // Glowing boiling magma caldera right behind the rim
  const magma = k.box(summit, lavaOrange, 0, -0.65, -5.8, 22, 0.5, 6.2);
  magma.material.emissive.setHex(0xd93e0c);
  for (let i = 0; i < 7; i++) {
    const cr = k.oval(summit, lavaGold, (i - 3) * 2.1, -0.36, -4.8 - (i % 2) * 1.4, 1.4, 0.18, 0.9);
    cr.material.emissive.setHex(0xff8418);
  }
  // Obsidian spires framing the caldera
  for (const [ox, oy, oz, h] of [
    [-4.2, 0.1, -3.4, 3.8],
    [4.4, 0.1, -3.2, 4.2],
    [-2.8, 0.1, -4.6, 2.6],
    [3.1, 0.1, -4.8, 3.1],
  ]) {
    k.prop(summit, basalt, ox, oy + h * 0.5, oz, 1.5, h, 1.4, 'cone');
  }
  // Summit flag 004 + scorched resort towel rack
  const flag = group(summit, -2.15, 0.12, -1.2);
  k.drum(flag, ink, 0, 1.25, 0, 0.06, 2.55);
  k.oval(flag, gold, 0, 2.55, 0, 0.16);
  const flagCloth = group(flag, 0, 2.22, 0);
  k.box(flagCloth, red, -0.46, 0, 0, 0.92, 0.44, 0.05);
  k.text(flagCloth, '004', -0.46, 0, 0.032, 0.52, 0.26);

  const rack = group(summit, 2.1, 0.1, -1.1);
  for (const s of [-1, 1]) k.drum(rack, bambooDark, s * 0.42, 0.58, 0, 0.08, 1.2);
  k.drum(rack, bamboo, 0, 1.06, 0, 0.08, 0.95).rotation.z = Math.PI / 2;
  k.box(rack, cream, -0.14, 0.85, 0.02, 0.34, 0.48, 0.12);
  k.box(rack, 0x3b2a30, 0.2, 0.82, 0.02, 0.32, 0.44, 0.12);

  // Parting geothermal steam banks + rising plume column
  const steamL = group(summit, -1.35, 1.8, -2.5);
  const steamR = group(summit, 1.35, 1.8, -2.5);
  for (const [bank, dir] of [
    [steamL, -1],
    [steamR, 1],
  ] as const) {
    for (let i = 0; i < 7; i++) {
      const p = k.oval(bank, i % 2 ? 0xd9fff8 : 0xbef5ee, dir * (i % 3) * 0.65, (i - 3) * 0.48, (i % 2) * 0.4, 2.1, 1.35, 1.2);
      p.material.emissive.setHex(0x1f5a59);
    }
  }
  const plumeCol = k.drum(summit, turquoise, -2.05, 0.55, -3.9, 1.15, 2.2);
  plumeCol.material.emissive.setHex(0x166e66);

  // Impact ash puffs & dizzy stars for faceplant comedy!
  const ashPuffs = Array.from({ length: 8 }, () => k.oval(summit, 0xc9c2b8, 0, 0.18, 0.2, 0.28));
  const dizzyStars = group(summit, 0.15, 0.68, 0.35);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    k.oval(dizzyStars, gold, Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34, 0.14, 0.14, 0.06);
  }

  // Nervous Sun hero above the caldera (closer than ever!)
  const sun = makeSun(k);
  summit.add(sun.root);

  // Gary + his slightly singed (yet intact!) blue blanket with embroidered yellow sun
  const garyWrap = group(summit, 0, 0.12, 0.25);
  garyWrap.add(actor.root);
  const shade = contact(summit, 0, 0.12, 0.25, 1.15, 0.78);
  const giftBlanket = blanket(k, 'offered', true);
  summit.add(giftBlanket);
  const tmpV = new T.Vector3();

  // ---- SHOT 3 & 4: Overwhelmed Heaven HR Office (stage 3) ----
  const office = officeSet(k, 2.05),
    janet = makeJanet(k),
    auditor = makeAuditor(k, 'FORMAL INVESTIGATION');
  hr.add(office.root, janet.root, auditor.root);
  office.keys.visible = office.name.visible = office.phone.visible = office.assignment.visible = office.printer.base.visible = false;
  office.stationery.visible = false;
  janet.root.position.set(0.75, 0, 0);
  auditor.root.position.set(-1.35, 0.22, 0.22);
  auditor.root.rotation.y = 0.24;
  auditor.root.scale.setScalar(0.92);

  // Monolithic burgundy leather-bound dossier (absurd thickness & weight!)
  const dossier = group(hr, -0.22, 0.24, 1.38);
  k.box(dossier, 0x6f1f30, 0, 0, 0, 1.24, 0.44, 0.96, 0.03);
  k.box(dossier, cream, 0.04, 0, 0.01, 1.16, 0.36, 0.89, 0.01);
  k.box(dossier, 0x6f1f30, 0, 0.22, 0, 1.26, 0.05, 0.98, 0.015);
  k.box(dossier, gold, -0.58, 0.22, 0, 0.12, 0.46, 0.98, 0.01);
  k.text(dossier, 'DOSSIER: GARY', 0.05, 0.255, -0.14, 0.96, 0.16, '#ffd84d').rotation.x = -Math.PI / 2;
  k.text(dossier, 'VOL. IV (ABRIDGED)', 0.05, 0.255, 0.06, 0.88, 0.11, '#fff3cf').rotation.x = -Math.PI / 2;
  // Colored tabs sticking out of the massive tome
  for (let i = 0; i < 6; i++)
    k.box(dossier, [red, gold, teal][i % 3], 0.65, -0.12 + i * 0.052, -0.28 + i * 0.11, 0.14, 0.024, 0.09);
  // Crimson FORMAL INVESTIGATION stamp mark on top of dossier
  const invMark = group(dossier, 0.04, 0.262, 0.2);
  invMark.rotation.set(-Math.PI / 2, 0, 0.08);
  k.box(invMark, red, 0, 0, 0, 1.06, 0.25, 0.018);
  k.text(invMark, 'FORMAL INVESTIGATION', 0, 0, 0.014, 0.98, 0.13);

  // Loose desk papers that leap into the air on dossier impact!
  const jumpPapers = Array.from({ length: 7 }, (_, i) => {
    const f = file(k, i % 2 ? 'Incident report' : 'Official form', '', false);
    hr.add(f);
    f.rotation.x = -Math.PI / 2;
    return f;
  });

  // Second pneumatic delivery tube right above the Auditor's shoulder for PROMOTION APPROVED!
  const promoTube = group(hr, 0.72, 2.55, 1.38);
  k.drum(promoTube, 0xb86740, 0, 0.75, 0, 0.34, 1.5);
  k.drum(promoTube, gold, 0, 0.02, 0, 0.44, 0.14);

  const promoScroll = group(hr, 0.82, 0.12, 1.48);
  promoScroll.rotation.set(-Math.PI / 2, 0, -0.08);
  k.box(promoScroll, cream, 0, 0, 0, 0.98, 0.72, 0.035);
  k.box(promoScroll, gold, 0, 0.24, 0.022, 0.92, 0.18, 0.015);
  k.text(promoScroll, 'PROMOTION APPROVED', 0, 0.24, 0.036, 0.86, 0.12, '#1d1e30');
  k.text(promoScroll, 'FIELD DIRECTOR', 0, 0.02, 0.028, 0.76, 0.13, '#0e6974');
  k.text(promoScroll, '★  ★  ★  ★', 0, -0.18, 0.028, 0.65, 0.11, '#d88e1c');

  // Chrono equipment authorisation seal lifting toward camera for PromotionCeremony match-cut
  const chronoCard = group(hr, 0.35, 0.32, 1.55);
  k.box(chronoCard, 0x52f0ff, 0, 0, -0.02, 0.96, 0.96, 0.05, 0.06);
  k.print(chronoCard, 'chrono-auth', 0, 0, 0.016, 0.88, 0.88, paintChronoSeal);

  // Separate stamp mesh for clean slam animation onto the high dossier
  const bigStamp = rubberStamp(k, 'INVESTIGATION');
  hr.add(bigStamp);
  bigStamp.scale.setScalar(1.38);

  return {
    isOutside: (t: number) => t < 11.0,
    draw(t: number, r: boolean) {
      const m = r ? 0 : t;
      if (t < 11.0) {
        // Shot 1 (0-5s): Launch out of plume -> Faceplant -> Thumbs up!
        flagCloth.rotation.y = r ? 0 : 0.42 * Math.sin(m * 6);
        plumeCol.scale.set(1 + (r ? 0 : 0.12 * Math.sin(m * 11)), 1 + (r ? 0 : 0.08 * Math.cos(m * 9)), 1);
        const arc = ease(t, 0.05, 1.92);
        const landed = t >= 1.92;
        const stand = ease(t, 5.15, 6.05);
        const thumbRaise = ease(t, 3.05, 3.85) * (1 - stand);
        const offer = ease(t, 6.35, 7.25);

        if (t < 5.15) {
          // Flying arc -> face-first crash -> single heroic thumbs-up
          const x = lerp(-2.2, 0.12, arc);
          const y = landed ? 0.12 : 0.35 + Math.sin(arc * Math.PI) * 3.45;
          garyWrap.position.set(x, y, 0.25);
          garyWrap.rotation.set(landed ? 1.48 : arc * 5.2, 0.32, landed ? 0.15 : arc * 2.4);
          actor.act({ pose: 'idleBreath', time: m }, r, { pose: 'thumbsUp', time: t - 3.05 }, thumbRaise);
          if (landed) {
            actor.rig.root.position.y = 0.24 - 0.08 * pulse(t, 1.92, 2.02, 2.05, 2.24);
            actor.rig.deadFace.visible = thumbRaise < 0.25;
            // Gary is pitched +1.48 rad forward (face-down), so local shoulderL +1.55 rad lifts his left arm straight UP into the sky!
            actor.rig.shoulderL.rotation.set(1.52 * thumbRaise - 0.4 * (1 - thumbRaise), 0, -0.25);
            actor.rig.elbowL.rotation.set(-0.05, 0, 0);
            actor.rig.thumbL.scale.z = 1 + 2.4 * thumbRaise;
          } else {
            actor.rig.deadFace.visible = false;
            actor.rig.shoulderL.rotation.z = -1.6;
            actor.rig.shoulderR.rotation.z = 1.6;
          }
          shade.position.set(x, 0.13, 0.25);
          shade.scale.setScalar(landed ? 1.35 : 0.65);
        } else {
          // Shot 2 (5-11s): Steam parts, Gary shows singed blue blanket to Nervous Sun
          actor.rig.deadFace.visible = false;
          garyWrap.position.set(0.12, 0.12, 0.25);
          garyWrap.rotation.set(1.48 * (1 - stand), 0.32 - 0.18 * offer, 0.15 * (1 - stand));
          actor.act({ pose: 'idleBreath', time: m }, r, { pose: 'offer', time: t - 6.3 }, offer);
          actor.rig.head.rotation.x -= 0.45 * offer;
          actor.rig.shoulderL.rotation.x -= 0.52 * offer;
          actor.rig.shoulderR.rotation.x -= 0.52 * offer;
          shade.position.set(0.12, 0.13, 0.25);
          shade.scale.setScalar(1);
        }

        // Ash puffs & dizzy stars after faceplant
        const puff = ease(t, 1.92, 2.72);
        ashPuffs.forEach((p, i) => {
          const a = (i * Math.PI * 2) / 8;
          p.visible = puff > 0 && puff < 1 && !r;
          p.position.set(0.12 + Math.cos(a) * (0.2 + puff * 1.15), 0.18 + Math.sin(puff * Math.PI) * 0.45, 0.25 + Math.sin(a) * (0.2 + puff * 0.7));
          p.scale.setScalar(0.32 * (1 - puff));
        });
        dizzyStars.visible = landed && t < 4.95;
        dizzyStars.rotation.y = m * 4.2;

        // Blanket physically anchored to Gary's grip hands (intact, slightly singed corner)
        giftBlanket.visible = t >= 6.15;
        if (giftBlanket.visible) {
          summit.updateMatrixWorld(true);
          actor.grip.getWorldPosition(tmpV);
          summit.worldToLocal(tmpV);
          giftBlanket.position.set(tmpV.x, tmpV.y + 0.04, tmpV.z + 0.14);
          giftBlanket.rotation.set(-0.22 * offer, 0.12, r ? 0 : Math.sin(m * 3.5) * 0.05);
          giftBlanket.scale.setScalar(1.22 * ease(t, 6.15, 6.75));
        }

        // Parting volcanic steam reveals the Nervous Sun
        const part = ease(t, 5.05, 6.45);
        steamL.position.x = -1.35 - part * 3.8;
        steamR.position.x = 1.35 + part * 3.8;
        steamL.visible = steamR.visible = part < 0.98;

        // Sun: starts waving happily at Gary -> glances down at roaring lava -> freezes & retracts rays!
        sun.root.visible = t >= 5.1;
        sun.root.position.set(0.55, 3.65, -3.2);
        sun.root.scale.setScalar(0.66 * ease(t, 5.1, 6.1));
        const seesLava = ease(t, 8.45, 9.15);
        const panic = ease(t, 9.15, 10.1);
        sun.act(
          seesLava < 0.35 ? 'amused' : panic < 0.4 ? 'nervous' : 'terrified',
          t,
          r,
          {
            wave: 1 - seesLava,
            lookX: -0.15,
            lookY: -0.2 - 0.85 * seesLava,
            rayRetract: 0.88 * panic,
            shield: 0.72 * panic,
          },
        );

        // Camera framing across Shot 1 & Shot 2
        if (t < 5.0) {
          shot(-0.2 + 0.3 * arc, 1.05 + (landed ? -0.18 : 0.75 * Math.sin(arc * Math.PI)), 0.2, 5.8 - 1.1 * thumbRaise, 0.08, 0.1);
        } else if (t < 7.8) {
          const lift = r ? Number(t >= 6.2) : ease(t, 5.6, 7.2);
          shot(0.18, 1.25 + 0.65 * lift, 0.1, 4.9 + 0.8 * lift, -0.06, 0.02 - 0.14 * lift);
        } else {
          // Reveal both Sun reacting AND glowing boiling lava below!
          const tilt = r ? 1 : ease(t, 7.8, 8.8);
          shot(0.42, 2.35 + 0.65 * tilt, -1.8, 6.9 - 0.7 * tilt, 0.04, -0.08 + 0.12 * ease(t, 9.0, 10.6));
        }
      } else {
        // Shot 3 & 4 (11-25s): Heaven HR Performance Review & Contradictory Paperwork
        office.setStage(3, t - 11, r);
        const drop = ease(t, 11.55, 11.98);
        const impact = pulse(t, 11.98, 12.06, 12.14, 12.55);
        const mugArc = pulse(t, 11.98, 12.34, 12.38, 12.88);
        const stampLift = ease(t, 18.05, 18.58);
        const stampSlam = ease(t, 18.66, 18.85);
        const stampOut = ease(t, 19.08, 19.55);
        const tubeDrop = ease(t, 19.22, 19.72);
        const promoShow = ease(t, 19.65, 20.05);
        const chronoPop = ease(t, 22.8, 24.4);

        // Monolithic dossier slams onto desk
        dossier.position.set(-0.22, 0.24 + 1.65 * (1 - drop), 1.38);
        dossier.rotation.z = 0.05 * (1 - drop);
        invMark.visible = t >= 18.84;
        invMark.scale.setScalar(1 + (r ? 0 : 0.1 * pulse(t, 18.84, 18.89, 18.92, 19.12)));

        // Loose desk papers jump wildly into the air on impact!
        jumpPapers.forEach((p, i) => {
          const u = ease(t, 11.98, 13.15 + (i % 3) * 0.14);
          const jump = Math.sin(u * Math.PI);
          p.position.set(
            -0.95 + i * 0.36 + Math.sin(i * 4) * 0.18 * jump,
            0.045 + i * 0.008 + (r ? 0 : jump * (0.42 + (i % 3) * 0.18)),
            1.68 + Math.cos(i * 3) * 0.24,
          );
          p.rotation.z = 0.3 * Math.sin(i * 5) + (r ? 0 : jump * 0.65 * (i % 2 ? 1 : -1));
        });

        // Auditor delivers dossier, straightens edges, then slams FORMAL INVESTIGATION stamp
        auditor.act(
          t < 12.9 ? 'deliver' : t < 14.0 ? 'straighten' : t < 18.0 ? 'paperwork' : 'stamp',
          t < 12.9 ? t - 11.3 : t < 14.0 ? t - 12.9 : t < 18.0 ? t - 14.0 : t - 18.0,
          r,
        );
        auditor.folder.visible = false;
        auditor.stamp.visible = false;
        bigStamp.visible = t >= 18.0 && t < 19.75;
        bigStamp.position.set(
          -0.2,
          0.48 + 1.15 * stampLift * (1 - stampSlam) + 0.9 * stampOut,
          1.52 - 0.55 * stampOut,
        );
        if (bigStamp.visible) {
          hr.updateMatrixWorld(true);
          tmpV.set(bigStamp.position.x, bigStamp.position.y + 0.52, bigStamp.position.z);
          auditor.root.worldToLocal(tmpV);
          auditor.glove.position.copy(tmpV);
        }

        // Janet barely flinches; effortlessly steadies her bouncing cold coffee mug, raises dry brow, then eyes both documents!
        const glanceLeft = pulse(t, 20.55, 20.95, 21.15, 21.45);
        const glanceRight = pulse(t, 21.35, 21.75, 21.95, 22.35);
        const ask = ease(t, 15.9, 16.5) * (1 - ease(t, 17.7, 18.1));
        janet.act(
          t < 15.8 ? 'blink' : t < 18.0 ? 'brow' : t < 20.5 ? 'sigh' : 'brow',
          t - 11,
          3,
          r,
          {
            look: -0.65 * (1 - glanceRight) + 0.72 * glanceRight - 0.35 * glanceLeft,
            raise: ask * 0.95 + ease(t, 21.8, 22.5) * 0.7,
          },
        );
        janet.doc.visible = false;
        // Coffee mug jumps & rattles on dossier drop!
        janet.mug.root.position.set(
          0.96,
          0.012 + (r ? 0 : 0.44 * mugArc),
          0.93,
        );
        janet.mug.root.rotation.set(0, 0, r ? 0 : 0.24 * mugArc * Math.sin(m * 35));
        if (mugArc > 0.05) janet.right(0.96, 0.24 + (r ? 0 : 0.38 * mugArc), 0.93);

        // Pneumatic PROMOTION APPROVED scroll lands cleanly beside the crimson FORMAL INVESTIGATION dossier!
        promoScroll.visible = t >= 19.2;
        promoScroll.position.set(
          1.08,
          0.26 + 2.35 * (1 - tubeDrop),
          1.46,
        );
        promoScroll.scale.set(0.35 + 0.65 * promoShow, 1, 1);

        // Glowing Chrono Equipment Authorisation lifts forward to match PromotionCeremony Act II/III
        chronoCard.visible = t >= 22.65;
        chronoCard.position.set(0.35, 0.22 + 0.72 * chronoPop, 1.55 + 1.1 * chronoPop);
        chronoCard.rotation.set(-0.35 * (1 - chronoPop), 0, r ? 0 : 0.06 * Math.sin(m * 4));
        chronoCard.scale.setScalar(0.35 + 1.15 * chronoPop);

        const shakeY = r ? 0 : (impact * 0.08 + pulse(t, 18.84, 18.89, 18.92, 19.12) * 0.09) * Math.sin(m * 55);
        if (t < 18.0) {
          shot(0.05, 0.85 + shakeY, 0.75, 5.15, 0.04, 0.14);
        } else if (t < 22.65) {
          const pull = r ? Number(t >= 19.8) : ease(t, 19.4, 20.6);
          shot(0.22 * pull, 0.74 + shakeY, 1.15, 4.45 + 0.75 * pull, 0.03, 0.26 - 0.08 * pull);
        } else {
          // Smooth push straight into glowing Chrono Authorisation crest
          shot(0.35, 0.94, 2.65, 3.4 - 1.95 * (r ? 0.5 : chronoPop), 0, 0.06);
        }
      }
    },
  };
}

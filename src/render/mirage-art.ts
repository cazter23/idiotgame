import * as THREE from 'three';
import { seededRng } from './rng';

function plate(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const rect = (color: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const circle = (color: string, x: number, y: number, r: number, line = 0) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (line) {
      c.strokeStyle = color;
      c.lineWidth = line;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  };
  const stroke = (color: string, w: number, ...p: number[]) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.stroke();
  };
  return { c, texture, rect, circle, stroke };
}

// Four successive reliefs: bear hug, falling rock, reach for the sun, fall back down.
export function templeBay(index: number) {
  const { c, texture, rect, circle, stroke } = plate(1024);
  const r = seededRng(811 + index);
  const stone = c.createLinearGradient(0, 250, 0, 900);
  stone.addColorStop(0, '#12152f');
  stone.addColorStop(0.45, '#343362');
  stone.addColorStop(1, '#13203e');
  rect(stone, 0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y += 68) {
    for (let x = -(y % 136); x < 1024; x += 170) {
      rect('#02062132', x, y, 168, 66);
      rect('#8ab5dc18', x, y, 168, 3);
    }
  }
  for (let i = 0; i < 130; i++) {
    const x = r() * 1024,
      y = r() * 515;
    rect('#fdcf8888', x - 4, y, 10, 2);
    rect('#ffd59699', x, y - 4, 2, 10);
  }
  for (const x of [175, 849]) {
    rect('#171930', x - 65, 427, 130, 460);
    rect('#765082', x - 58, 434, 116, 430);
    const g = c.createLinearGradient(0, 446, 0, 735);
    g.addColorStop(0, '#ffdd9d');
    g.addColorStop(0.28, '#d68773');
    g.addColorStop(1, '#4b3862');
    rect(g, x - 49, 446, 98, 284);
    circle('#ffe6b6', x, 519, 28);
    stroke('#895066', 14, x - 45, 623, x + 5, 569, x + 45, 613);
    for (let i = 0; i < 4; i++) rect('#39284b', x - 50, 625 + i * 22, 100, 6);
  }
  const ink = '#bf956b',
    jade = '#438590';
  c.save();
  c.translate(512, 602);
  circle('#171d3c', 0, 0, 185);
  circle('#674866', 0, 0, 179, 10);
  circle(jade, 0, 0, 155, 3);
  for (let i = 0; i < 48; i++) {
    c.rotate(Math.PI / 24);
    rect(i % 4 ? jade : ink, -3, 158, 6, 14);
  }
  c.save();
  if (index === 3) c.rotate(2.72);
  // Pom-pom, nose and upturned boots keep the stick figure recognisable at game scale.
  circle(ink, -38, -20, 25);
  circle(ink, -15, -16, 9);
  rect(jade, -69, -46, 62, 13);
  circle(jade, -38, -48, 20);
  circle(ink, -38, -74, 8);
  stroke(ink, 15, -38, 4, -38, 44, -67, 77, -51, 77);
  stroke(ink, 14, -38, 43, -7, 75, 8, 75);
  stroke(ink, 12, -74, -7, -63, 23, -38, 10, 0, 14, 19, -15);
  c.restore();
  if (index === 0) {
    for (const x of [35, 80]) circle(jade, x, -39, 15);
    circle(jade, 56, -14, 33);
    circle(jade, 55, 44, 38);
    circle(ink, 32, -7, 13);
    circle('#141835', 47, -21, 5);
    stroke(jade, 17, 42, 19, 6, 3);
  } else if (index === 1) {
    circle(ink, 46, -51, 45);
    stroke(jade, 7, 46, 9, 46, 58);
    stroke(jade, 7, 26, 43, 46, 65, 66, 43);
  } else {
    c.translate(62, -54);
    circle(ink, 0, 0, 28);
    for (let i = 0; i < 10; i++) {
      c.rotate(Math.PI / 5);
      rect(ink, -3, 35, 6, 12);
    }
  }
  c.restore();
  for (const x of [49, 275, 749, 975]) {
    const g = c.createLinearGradient(x - 40, 0, x + 40, 0);
    g.addColorStop(0, '#242442');
    g.addColorStop(0.6, '#605277');
    g.addColorStop(1, '#38355c');
    rect(g, x - 34, 405, 68, 560);
    for (const y of [408, 751]) {
      rect('#18213f', x - 43, y, 86, 51);
      for (let i = -2; i <= 2; i++) stroke(i % 2 ? ink : jade, 7, x + i * 15, y + 8, x + i * 11, y + 36);
      rect('#bd8061', x - 46, y, 92, 5);
      rect('#b6815e', x - 42, y + 44, 84, 4);
    }
  }
  rect('#202444', 0, 357, 1024, 53);
  for (let x = 0; x < 1024; x += 32) stroke(jade, 5, x, 367, x + 16, 395, x + 32, 367);
  for (const y of [355, 404, 784, 807]) rect('#94625f', 0, y, 1024, 6);
  c.save();
  c.transform(1, 0, -0.36, 1, 180, 0);
  for (const x of [175, 849]) {
    const light = c.createLinearGradient(0, 447, 0, 872);
    light.addColorStop(0, '#ffda9677');
    light.addColorStop(1, '#ffc07300');
    rect(light, x - 49, 446, 98, 431);
    for (let i = 0; i < 55; i++) circle('#fff7bc77', x - 50 + r() * 100, 457 + r() * 351, r() * 2.6);
  }
  c.restore();
  return texture;
}

export function dial(gear = false) {
  const { c, texture, rect, circle, stroke } = plate(768);
  c.translate(384, 384);
  const gold = gear ? '#936052' : '#ffd485';
  circle('#472344', 0, 0, 337, 42);
  circle(gold, 0, 0, 359, 6);
  circle(gold, 0, 0, 318, 5);
  for (let i = 0; i < 96; i++) {
    c.rotate(Math.PI / 48);
    rect(i % 4 ? gold : '#ffefd0', -2, 322, 4, i % 4 ? 12 : 30);
    if (gear && i % 3 === 0) rect(gold, -16, 358, 32, 23);
    if (i % 12 === 0) {
      if (gear) stroke('#754353', 22, 0, 30, 0, 318);
      else stroke(gold, 5, -12, 299, 0, 276, 12, 299, 0, 315, -12, 299);
      circle(gold, 0, 340, 11);
      circle('#379492', 0, 340, 7);
    }
  }
  if (gear) {
    circle('#352440', 0, 0, 76);
    circle(gold, 0, 0, 62, 10);
    circle('#c38e58', 0, 0, 25);
  }
  return texture;
}

import * as T from 'three';
import { Studio, gradient, glow, ellipse, rect, line, type Paint } from './audacity/studio';
import { auditor } from './audacity/cast';
import { makeFlowers, makeShrine } from './models';

const cube = new T.BoxGeometry();
const sphere = new T.SphereGeometry(0.5, 16, 12);
const cone = new T.ConeGeometry(0.5, 1, 8);

export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** Only the set's paints, panels and instance buffers belong to the film.
 * Gary, the cast and the model library share meshes with the live game. */
export class Sets {
  readonly release: (() => void)[] = [];
  private paints = new Map<number, T.MeshStandardMaterial>();
  studio(root: T.Group) {
    return new Studio(root, (...fns) => this.release.push(...fns));
  }

  prop(parent: T.Object3D, color: number, x: number, y: number, z: number,
    w: number, h: number, d: number, shape: 'box' | 'orb' | 'cone' = 'box') {
    let mat = this.paints.get(color);
    if (!mat) {
      mat = new T.MeshStandardMaterial({ color, roughness: 0.82 });
      this.paints.set(color, mat);
    }
    const mesh = new T.Mesh(shape === 'orb' ? sphere : shape === 'cone' ? cone : cube, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }

  dispose() {
    this.release.forEach(fn => fn());
    this.paints.forEach(mat => mat.dispose());
  }
}

// Paint distant ridges into the sky. The closer peaks and clouds move in parallax.
export function sky(night: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const c = canvas.getContext('2d')!;
  rect(c, gradient(c, 0, 720, ...(night ? ['#101334','#38347a','#ba7096','#ffbc99'] :
    ['#655aae','#ee8381','#ffc076','#fff1ae'])), 0, 0, 1600, 900);
  glow(c, 630, 490, 550, night ? '#e998ad45' : '#fffad2c0');
  for (let i = 1; i <= 180; i++) {
    const x = (i * 237.67) % 1600, y = (i * i * 3.713) % 555;
    c.globalAlpha = night ? 0.8 : 0.35;
    ellipse(c, '#fff6cc', x, y, 0.7 + i % 3 * 0.45);
    if (i % 11 === 0) {
      ellipse(c, '#fffce4', x, y, 1, 7);
      ellipse(c, '#fffce4', x, y, 5, 1);
    }
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 22; i++) {
    const x = i * 137 % 1750, y = 240 + i * 109 % 300;
    ellipse(c, night ? '#fbbbf51c' : '#fff1ca55', x, y, 65 + i % 5 * 42, 2 + i % 6);
  }
  const colors = night ? ['#805a92','#624780','#3d3769','#292754'] : ['#e19687','#bd7483','#875b81','#534470'];
  colors.forEach((color, j) => {
    for (let i = -1; i < 12; i++) {
      const x = i * 180 + j * 82, y = 432 + j * 94 + Math.sin(i * 32 + j * 7) * 95;
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x - 280, 940);
      c.lineTo(x - 130, y + 150);
      c.lineTo(x - 55, y + 88);
      c.lineTo(x, y);
      c.lineTo(x + 245, y + 255);
      c.lineTo(x + 300, 940);
      c.fill();
      c.fillStyle = night ? '#d6cbff5c' : '#fff4cfaa';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - 42, y + 68);
      c.lineTo(x, y + 38);
      c.lineTo(x + 14, y + 52);
      c.lineTo(x + 10, y + 28);
      c.lineTo(x + 65, y + 68);
      c.fill();
    }
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function vista(set: Sets, root: T.Group) {
  const peaks = set.studio(root);
  for (let i = -5; i <= 5; i++) {
    const h = 4.8 + 1.9 * Math.cos(i * 3.4);
    peaks.solid(i * 110, 285 - h * 20, -8, 330, h * 40, 6, 0x665581, 0, 'cone');
    peaks.solid(i * 110, 285 - h * 36, -8, 67, h * 8, 1.24, 0xffdab1, 0, 'cone');
  }
  for (let i = 0; i < 8; i++) {
    const x = (i - 4) * 145, y = 90 + Math.cos(i * 4) * 32;
    for (let k = -2; k <= 2; k++) {
      peaks.solid(x + k * 36, y + k * k * 5, -4.5, 130, 65 - k * k * 7, 1.3, 0xffdfc7, 0, 'orb');
    }
  }
  peaks.flush();
}

export function porch(set: Sets, root: T.Group) {
  const deck = set.studio(root);
  for (let i = -9; i <= 9; i++) {
    deck.solid(i * 24, 4, -1.91, 23.6, 8, 4.32, i % 2 ? 0xc26d46 : 0xd98852);
    deck.solid(i * 24, -0.1, 0.09, 1.6, 0.7, 0.04, 0x644040, 0, 'orb');
  }
  deck.solid(0, 14, -0.03, 462, 15, 0.37, 0x653548);
  deck.solid(0, 10, 0.18, 462, 3, 0.05, 0xffb444);
  for (const side of [-1, 1]) {
    for (const x of [92, 164]) {
      deck.solid(side * x, 65, -0.1, 12, 100, 0.32, 0x663548);
      deck.solid(side * x, 31, -0.12, 9, 56, 0.26, 0x9a4b36, side * 0.75);
    }
    deck.solid(side * 150, -21, -1.1, 10, 46, 0.26, 0x743949);
    deck.solid(side * 150, -42, -1.1, 14, 6, 0.36, 0xffad46);
    deck.solid(side * 150, -52, -1.1, 17, 17, 0.42, 0xffda6b, 0, 'orb');
    deck.solid(side * 189, -33, -1.1, 77, 5, 0.2, 0x773842);
    const flowers = makeFlowers(1.3);
    flowers.position.set(side * 2.8, 0, -0.6);
    root.add(flowers);
  }
  deck.flush();
}

function lettering(c: Paint, text: string, y: number, size: number) {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = size + 'px Lilita, sans-serif';
  c.fillStyle = '#42233a';
  c.fillText(text, 50, y, 92);
}

export function lastShrine(set: Sets, root: T.Group) {
  const altar = group(root, 0.76, 0, -0.28);
  const base = makeShrine('gust');
  base.scale.setScalar(0.56);
  altar.add(base);
  const sign = group(altar, 0, 0.83, 0.38);
  for (const x of [-0.48, 0.48]) set.prop(sign, 0x6f372c, x, -0.26, -0.08, 0.08, 1, 0.07);
  const panel = set.studio(sign).panel('thanks', 0, 0, 0, 100, 42, c => {
    rect(c, '#452437', 0, 0, 100, 42, 3);
    rect(c, '#bc6d40', 1, 1, 98, 40, 2);
    rect(c, '#ffdb91', 1, 1, 98, 37, 2);
    for (const x of [4, 96]) ellipse(c, '#925447', x, 4, 1);
    lettering(c, 'TO WHOEVER', 9, 9.1);
    lettering(c, 'KEEPS SAVING ME', 20, 10.7);
    line(c, '#be6145', 0.65, 21, 28, 76, 27);
    lettering(c, '♥  gary', 33.5, 7.4);
  }, 8);
  panel.scale.multiplyScalar(0.73);
  const leaves = Array.from({length: 28}, (_, i) =>
    set.prop(root, [0xffab2d,0xffe586,0xe96144][i % 3], 0, 0, 0, 0.135, 0.063, 0.023, 'orb'));
  return { base, sign, leaves };
}

export function office(set: Sets, root: T.Group) {
  const clerk = group(root, 1.37, 0.82, -0.48);
  clerk.scale.setScalar(0.67);
  const stamp = group(root, -0.36, 0.4, 0.74);
  const animate = auditor(set.studio(clerk), stamp);
  const desk = group(root);
  const room = set.studio(desk);
  room.solid(0, 10, 0, 360, 20, 2.25, 0x542d40);
  room.solid(0, 2, 0, 366, 5, 2.32, 0xa14d38);
  room.solid(0, 6, 1.15, 366, 2, 0.05, 0xffbe4c);
  for (const side of [-1, 1]) {
    room.solid(side * 138, -51, -2, 22, 195, 0.62, 0xf6c297);
    for (const y of [-120,-115,0]) room.solid(side * 138, y, -2, 32, 4, 0.8, 0xffb546);
    for (let i = 0; i < 23; i++) {
      room.solid(side * (113 + Math.sin(i * 0.6) * 5), -3 - 3 * i, -0.24, 39, 2.6, 0.81,
        [0xffedbd,0xefa94b,0xdf7b47,0xfff6df][i % 4], 0.04 * Math.sin(i));
    }
  }
  room.flush();
  const file = group(desk, -0.49, 0, 0.25);
  set.prop(file, 0xffb438, 0, 0.14, 0, 1.7, 0.28, 1);
  set.prop(file, 0xffedc6, 0, 0.14, 0.02, 1.65, 0.22, 1.02);
  set.prop(file, 0xb93344, 0.45, 0.14, 0, 0.15, 0.36, 1.06);
  const papers = Array.from({length: 32}, (_, i) => set.prop(root, i % 3 ? 0xfff1d3 : 0xf5b360, 0, 0, 0, 0.4, 0.54, 0.01));
  const mug = group(desk, 1.95, 0.19, 0.55);
  set.prop(mug, 0xe06543, 0, 0, 0, 0.32, 0.37, 0.32);
  set.prop(mug, 0x48203a, 0, 0.19, 0, 0.28, 0.01, 0.28);
  set.prop(mug, 0xe06543, 0.19, 0, 0, 0.13, 0.16, 0.06, 'orb');
  return { clerk, stamp, animate, desk, file, papers, mug };
}

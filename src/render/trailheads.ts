import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BaseCampStyle } from './themes';

const ink = 0x202237,
  ivory = 0xfff2cb,
  gold = 0xffbc32,
  oak = 0x93492a,
  beam = 0x522c24,
  red = 0xdc3931,
  teal = 0x087c78,
  sky = 0x80deec;

// Model coordinates are relative to Gary's arrival point. Bake one colored mesh
// per moving assembly so hundreds of architectural details share a draw call.
export function buildTrailhead(style: BaseCampStyle, onDispose: (fn: () => void) => void) {
  const root = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const motions: ((time: number) => void)[] = [];
  const batches = new Map<THREE.Group, THREE.BufferGeometry[]>();
  const clean: (() => void)[] = [() => paint.dispose()];
  let parent = root;
  function assembly(x: number, y: number, z: number, build: () => void, move: (node: THREE.Group, t: number) => void) {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    const prev = parent;
    prev.add(node);
    parent = node;
    build();
    parent = prev;
    motions.push((t) => move(node, t));
  }
  function shape(
    g: THREE.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    rx = 0,
  ) {
    const part = g.index ? g.toNonIndexed() : g;
    if (part !== g) g.dispose();
    part.scale(w, h, d).rotateX(rx).rotateZ(r).translate(x, y, z);
    const n = part.getAttribute('position').count;
    const colors = new Float32Array(3 * n);
    const color = new THREE.Color(c);
    for (let i = 0; i < n; i++) color.toArray(colors, 3 * i);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!batches.has(parent)) batches.set(parent, []);
    batches.get(parent)!.push(part);
  }
  const box = (c: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) =>
    shape(new THREE.BoxGeometry(), c, x, y, z, w, h, d, r);
  const oval = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, r = 0) =>
    shape(new THREE.SphereGeometry(0.5, 12, 8), c, x, y, z, w, h, d, r);
  const drum = (c: number, x: number, y: number, z: number, w: number, h: number, top = 1, sides = 12) =>
    shape(new THREE.CylinderGeometry(0.5 * top, 0.5, 1, sides), c, x, y, z, w, h, w);
  const ring = (c: number, x: number, y: number, z: number, r: number, tube: number, flat = false) =>
    shape(new THREE.TorusGeometry(r, tube, 6, 28), c, x, y, z, 1, 1, 1, 0, flat ? Math.PI / 2 : 0);
  type TrailheadSignStyle = BaseCampStyle | 'counter';
  function sign(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    bg: string,
    fg: string,
    sub = '',
    signStyle: TrailheadSignStyle = style,
  ) {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    const W = 1024;
    const H = Math.round((W * h) / w);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const paint = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (signStyle === 'ranger') {
        // Condemned Forestry / Timber Reserve stencil: weathered planks, steel corner rivets, condensed Impact uppercase.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (let py = Math.round(H * 0.24); py < H - 12; py += Math.round(H * 0.26)) {
          ctx.fillRect(10, py, W - 20, Math.max(4, Math.round(H * 0.025)));
        }
        ctx.strokeStyle = fg;
        ctx.lineWidth = Math.max(8, Math.round(H * 0.036));
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.strokeStyle = 'rgba(255, 236, 176, 0.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(24, 24, W - 48, H - 48);
        const rOff = Math.max(30, Math.round(H * 0.11));
        ctx.fillStyle = '#c8a96e';
        for (const [rx, ry] of [[rOff, rOff], [W - rOff, rOff], [rOff, H - rOff], [W - rOff, H - rOff]]) {
          ctx.beginPath();
          ctx.arc(rx, ry, Math.max(7, Math.round(H * 0.032)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.font = `900 ${Math.floor(H * (sub ? 0.50 : 0.68))}px Impact, "Arial Black", "Helvetica Neue", sans-serif`;
        ctx.fillStyle = 'rgba(12, 18, 14, 0.55)';
        ctx.fillText(text.toUpperCase(), W * 0.5 + 4, H * (sub ? 0.39 : 0.54) + 4, W - 110);
        ctx.fillStyle = fg;
        ctx.fillText(text.toUpperCase(), W * 0.5, H * (sub ? 0.37 : 0.52), W - 110);
        if (sub) {
          ctx.fillStyle = 'rgba(255, 231, 164, 0.85)';
          ctx.fillRect(110, Math.round(H * 0.62), W - 220, Math.max(3, Math.round(H * 0.014)));
          ctx.font = `900 ${Math.floor(H * 0.17)}px ui-monospace, "Courier New", monospace`;
          ctx.fillStyle = '#f8ecd0';
          ctx.fillText(sub.toUpperCase(), W * 0.5, H * 0.78, W - 120);
        }
      } else if (signStyle === 'lodge') {
        // European Alpine Piste Enamel: crisp diagonal ski-run stripes, black-diamond markers, bold italic Nunito.
        ctx.strokeStyle = fg;
        ctx.lineWidth = Math.max(7, Math.round(H * 0.04));
        ctx.strokeRect(8, 8, W - 16, H - 16);
        // Alpine chevron / red racing stripe trim on left & right flanks
        const stripeW = Math.round(W * 0.055);
        ctx.fillStyle = bg === '#bd2831' ? '#ffd166' : '#e03a3e';
        ctx.fillRect(18, 18, stripeW, H - 36);
        ctx.fillRect(W - 18 - stripeW, 18, stripeW, H - 36);
        // Crisp alpine diamond emblem in corners of main lodge banner
        const dm = Math.max(12, Math.round(H * 0.14));
        ctx.fillStyle = '#f4f9ff';
        for (const dx of [18 + stripeW + dm * 1.4, W - 18 - stripeW - dm * 1.4]) {
          ctx.beginPath();
          ctx.moveTo(dx, H * 0.5 - dm);
          ctx.lineTo(dx + dm, H * 0.5);
          ctx.lineTo(dx, H * 0.5 + dm);
          ctx.lineTo(dx - dm, H * 0.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.font = `italic 900 ${Math.floor(H * (sub ? 0.50 : 0.64))}px Nunito, "Trebuchet MS", Arial, sans-serif`;
        ctx.fillStyle = 'rgba(8, 16, 36, 0.52)';
        ctx.fillText(text.toUpperCase(), W * 0.5 + 4, H * (sub ? 0.41 : 0.54) + 4, W - stripeW * 2 - dm * 6);
        ctx.fillStyle = fg;
        ctx.fillText(text.toUpperCase(), W * 0.5, H * (sub ? 0.39 : 0.52), W - stripeW * 2 - dm * 6);
        if (sub) {
          ctx.font = `900 ${Math.floor(H * 0.18)}px Nunito, sans-serif`;
          ctx.fillStyle = '#cfe8ff';
          ctx.fillText(sub.toUpperCase(), W * 0.5, H * 0.78, W - 160);
        }
      } else if (signStyle === 'cabana') {
        // Retro 1960s Tiki Resort Marquee: coral/gold double frame, starburst corner accents, tilted 3D-shadow display script.
        ctx.strokeStyle = '#ff6b52';
        ctx.lineWidth = Math.max(10, Math.round(H * 0.045));
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.strokeStyle = '#ffe694';
        ctx.lineWidth = 4;
        ctx.strokeRect(26, 26, W - 52, H - 52);
        // Retro mid-century starburst dots along left & right edges
        ctx.fillStyle = '#ff7b54';
        for (const sx of [56, W - 56]) {
          ctx.beginPath();
          ctx.arc(sx, H * 0.5, Math.max(8, Math.round(H * 0.045)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.translate(W * 0.5, H * (sub ? 0.40 : 0.52));
        ctx.rotate(sub ? -0.028 : -0.015);
        ctx.font = `italic 900 ${Math.floor(H * (sub ? 0.46 : 0.60))}px Georgia, "Palatino Linotype", "Times New Roman", serif`;
        // Layered retro coral + deep teal 3D drop shadow
        ctx.fillStyle = '#062b34';
        ctx.fillText(text, 7, 8, W - 150);
        ctx.fillStyle = '#ff5c47';
        ctx.fillText(text, 3, 4, W - 150);
        ctx.fillStyle = fg;
        ctx.fillText(text, 0, 0, W - 150);
        ctx.restore();
        if (sub) {
          ctx.fillStyle = '#ff7b54';
          ctx.fillRect(180, Math.round(H * 0.67), W - 360, 4);
          ctx.font = `900 ${Math.floor(H * 0.16)}px Nunito, "Trebuchet MS", sans-serif`;
          ctx.fillStyle = '#7bf2e8';
          ctx.fillText(`✦  ${sub.toUpperCase()}  ✦`, W * 0.5, H * 0.81, W - 140);
        }
      } else if (signStyle === 'oasis') {
        // Royal Sandstone & Lapis Cartouche: stately serif + golden stepped border & diamond motifs.
        ctx.strokeStyle = fg;
        ctx.lineWidth = Math.max(8, Math.round(H * 0.032));
        ctx.strokeRect(12, 12, W - 24, H - 24);
        ctx.strokeStyle = 'rgba(255, 228, 148, 0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(28, 28, W - 56, H - 56);
        const d = Math.max(10, Math.round(H * 0.045));
        ctx.fillStyle = fg;
        for (const [cx, cy] of [[46, 46], [W - 46, 46], [46, H - 46], [W - 46, H - 46]]) {
          ctx.beginPath();
          ctx.moveTo(cx, cy - d);
          ctx.lineTo(cx + d, cy);
          ctx.lineTo(cx, cy + d);
          ctx.lineTo(cx - d, cy);
          ctx.closePath();
          ctx.fill();
        }
        ctx.font = `900 ${Math.floor(H * (sub ? 0.34 : 0.56))}px Georgia, "Palatino Linotype", serif`;
        ctx.fillStyle = 'rgba(10, 14, 42, 0.55)';
        ctx.fillText(text.toUpperCase(), W * 0.5 + 3, H * (sub ? 0.38 : 0.53) + 4, W - 120);
        ctx.fillStyle = fg;
        ctx.fillText(text.toUpperCase(), W * 0.5, H * (sub ? 0.37 : 0.51), W - 120);
        if (sub) {
          ctx.fillStyle = fg;
          ctx.fillRect(150, Math.round(H * 0.59), W - 300, 4);
          ctx.font = `800 ${Math.floor(H * 0.16)}px Georgia, serif`;
          ctx.fillStyle = '#fff3d4';
          ctx.fillText(sub.toUpperCase(), W * 0.5, H * 0.76, W - 140);
        }
      } else if (signStyle === 'counter') {
        // Digital/mechanical Heaven HR ticket counter display (monospace LED digits).
        ctx.strokeStyle = fg;
        ctx.lineWidth = 10;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.font = `900 ${Math.floor(H * 0.64)}px ui-monospace, "Courier New", monospace`;
        ctx.fillStyle = fg;
        ctx.fillText(text, W * 0.5, H * 0.53, W - 80);
      } else if (signStyle === 'celestial') {
        // Heaven HR Bureaucratic Plaque: brushed navy/gold border, authoritative serif heading + monospace subtitle.
        ctx.strokeStyle = fg;
        ctx.lineWidth = Math.max(8, Math.round(H * 0.045));
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.strokeStyle = 'rgba(255, 232, 160, 0.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.font = `900 ${Math.floor(H * (sub ? 0.44 : 0.62))}px Georgia, "Palatino Linotype", serif`;
        ctx.fillStyle = 'rgba(8, 12, 30, 0.55)';
        ctx.fillText(text, W * 0.5 + 3, H * (sub ? 0.40 : 0.54) + 3, W - 96);
        ctx.fillStyle = fg;
        ctx.fillText(text, W * 0.5, H * (sub ? 0.38 : 0.52), W - 96);
        if (sub) {
          ctx.font = `900 ${Math.floor(H * 0.18)}px ui-monospace, "Courier New", monospace`;
          ctx.fillStyle = '#fff5d6';
          ctx.fillText(sub.toUpperCase(), W * 0.5, H * 0.77, W - 110);
        }
      } else {
        // Sunny Foothills National Park Routed Cedar: chunky Lilita display + routed double border + pegs.
        ctx.fillStyle = 'rgba(56, 28, 12, 0.16)';
        ctx.fillRect(14, Math.round(H * 0.25), W - 28, Math.max(5, Math.round(H * 0.04)));
        ctx.fillRect(14, Math.round(H * 0.72), W - 28, Math.max(5, Math.round(H * 0.04)));
        ctx.strokeStyle = fg;
        ctx.lineWidth = 8;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.strokeStyle = 'rgba(255, 242, 188, 0.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.font = `${Math.floor(H * (sub ? 0.54 : 0.68))}px Lilita, "Trebuchet MS", sans-serif`;
        ctx.fillStyle = '#2d150899';
        ctx.fillText(text, W * 0.5 + 3, H * (sub ? 0.42 : 0.55) + 3, W - 88);
        ctx.fillStyle = fg;
        ctx.fillText(text, W * 0.5, H * (sub ? 0.40 : 0.52), W - 88);
        if (sub) {
          ctx.font = `900 ${Math.floor(H * 0.19)}px Nunito, sans-serif`;
          ctx.fillText(sub, W * 0.5, H * 0.79, W - 96);
        }
      }
    };

    paint();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    let disposed = false;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (disposed) return;
        paint();
        map.needsUpdate = true;
      });
    }
    const mat = new THREE.MeshBasicMaterial({ map });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    face.position.set(x, y, z);
    parent.add(face);
    clean.push(() => {
      disposed = true;
      map.dispose();
      mat.dispose();
      face.geometry.dispose();
    });
  }
  function wheel(x: number, y: number, z: number, r: number, c: number, speed: number) {
    assembly(
      x,
      y,
      z,
      () => {
        ring(c, 0, 0, 0, r, 0.08);
        oval(gold, 0, 0, 0.12, 0.34, 0.34, 0.22);
        // Microscopic z-stagger prevents crossed spokes from z-fighting at the hub.
        for (let i = 0; i < 5; i++) box(c, 0, 0, (i - 2) * 0.006, r * 2, 0.074, 0.095, (i * Math.PI) / 5);
      },
      (node, t) => (node.rotation.z = t * speed),
    );
  }
  function windows(x: number, y: number, z: number, count: number, step: number, h: number) {
    for (let i = 0; i < count; i++) {
      const xx = x + i * step;
      box(beam, xx, y, z, step * 0.85, h, 0.18);
      box(0xffd371, xx, y, z + 0.105, step * 0.68, h * 0.81, 0.04);
      box(oak, xx, y, z + 0.14, 0.07, h, 0.06);
      box(oak, xx, y + 0.1, z + 0.14, step * 0.8, 0.07, 0.06);
    }
  }
  function rail(x: number, y: number, z: number, w: number) {
    box(beam, x, y, z, w, 0.18, 0.18);
    box(oak, x, y + 0.61, z, w, 0.12, 0.12);
    const posts = Math.ceil(w / 0.36);
    for (let i = 0; i <= posts; i++) box(beam, x - w / 2 + (w * i) / posts, y + 0.32, z, 0.08, 0.68, 0.09);
  }
  function flowers(x: number, y: number, z: number, c: number) {
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      oval(c, x + Math.sin(a) * 0.2, y + Math.cos(a) * 0.2, z, 0.2, 0.38, 0.12, -a);
    }
    oval(0xff9822, x, y, z + 0.06, 0.29, 0.29, 0.17);
  }
  function bear(x: number, y: number, z: number, size: number, goggles = false) {
    const brown = 0x86401e;
    for (const side of [-1, 1]) {
      oval(beam, x + side * 0.39 * size, y + 0.39 * size, z, 0.42 * size);
      oval(0xcf7941, x + side * 0.39 * size, y + 0.39 * size, z + 0.13 * size, 0.24 * size);
    }
    oval(brown, x, y, z, 1.17 * size, 1.02 * size, 0.77 * size);
    oval(0xf5b565, x, y - 0.19 * size, z + 0.34 * size, 0.64 * size, 0.46 * size, 0.37 * size);
    oval(ink, x, y - 0.105 * size, z + 0.52 * size, 0.25 * size, 0.16 * size, 0.12 * size);
    for (const side of [-1, 1])
      oval(ink, x + side * 0.26 * size, y + 0.08 * size, z + 0.36 * size, 0.1 * size, 0.14 * size, 0.09 * size);
    if (goggles) {
      box(ink, x, y + 0.1 * size, z + 0.4 * size, size, 0.32 * size, 0.1);
      box(sky, x, y + 0.1 * size, z + 0.47 * size, 0.89 * size, 0.21 * size, 0.08);
    }
  }
  function meadow() {
    // A map of Gary's very optimistic shortcut to the summit.
    for (const x of [-8.32, -7.02]) box(oak, x, 0.85, -1.51, 0.11, 1.87, 0.13);
    box(beam, -7.67, 1.36, -1.47, 1.63, 1.18, 0.12);
    box(ivory, -7.67, 1.36, -1.38, 1.52, 1.06, 0.05);
    oval(gold, -7.23, 1.61, -1.33, 0.34, 0.34, 0.06);
    box(0x6f9958, -7.89, 1.12, -1.33, 0.56, 0.56, 0.02, 0.78);
    for (let i = 0; i < 6; i++) oval(red, -8.18 + 0.155 * i, 1.05 + 0.089 * i, -1.29, 0.072, 0.072, 0.025);
    box(beam, -6.35, 0.1, -4, 5.9, 0.34, 3.5);
    for (const side of [-1, 1]) {
      box(0xffaf22, -6.35 + side * 1.31, 1.85, -4, 4.22, 0.16, 3.65, -side * 0.89);
      box(ivory, -6.35 + side * 1.31, 1.85, -2.15, 4.25, 0.18, 0.14, -side * 0.89);
      box(0xc86320, -6.35 + side * 1.55, 1.49, -2.36, 0.69, 3.24, 0.23, side * 0.51);
      box(beam, -6.35 + side * 1.12, 1.94, -2.52, 0.108, 4.18, 0.12, side * 0.58);
    }
    box(0x70301d, -6.35, 1.12, -5.32, 3.1, 2.3, 0.2);
    box(teal, -6.7, 0.44, -3.1, 2.44, 0.39, 1.1);
    oval(ivory, -7.35, 0.67, -3, 1, 0.38, 0.88);
    drum(gold, -5.15, 0.66, -2.57, 0.44, 0.63);
    ring(beam, -5.15, 1.05, -2.57, 0.15, 0.032);
    box(oak, -6.35, 3.55, -4, 0.15, 0.15, 4);
    box(beam, -6.35, 4, -3, 0.09, 1.14, 0.1);
    box(red, -5.91, 4.29, -3, 0.84, 0.46, 0.06, -0.08);
    for (let i = 0; i < 9; i++) {
      const x = -6.31 + i * 0.54,
        y = 3.68 - 0.55 * Math.sin((i * Math.PI) / 9);
      box(beam, x, y, -2.61, 0.58, 0.036, 0.04, -0.33 * Math.cos((i * Math.PI) / 9));
      assembly(
        x,
        y,
        -2.61,
        () => shape(new THREE.ConeGeometry(0.23, 0.44, 3), [red, teal, gold][i % 3], 0, -0.21, 0, 1, 1, 1, Math.PI),
        (node, time) => (node.rotation.x = 0.55 * Math.sin(time * 3 + i * 0.6)),
      );
    }
    for (const side of [-1, 1]) {
      drum(oak, side * 2.04, 1.8, -2.62, 0.33, 3.9, 0.9);
      drum(beam, side * 2.04, 0.35, -2.62, 0.59, 0.72);
      box(beam, side * 1.62, 3.18, -2.62, 0.19, 1.36, 0.25, -side * 0.73);
      box(0x49773d, side * 1.42, 4.26, -2.6, 3.05, 0.25, 0.62, -side * 0.18);
      flowers(side * 2.13, 3.44, -2.28, gold);
      for (let t = 0; t < 5; t++)
        oval(
          0x529c43,
          side * (2.03 + 0.12 * Math.cos(t * 3)),
          3 - t * 0.21,
          -2.4,
          0.2,
          0.42,
          0.16,
          0.8 * Math.cos(t * 3),
        );
    }
    box(beam, 0, 3.8, -2.55, 4.44, 0.92, 0.32);
    sign(`SUNNY FOOTHILLS`, 0, 3.8, -2.37, 4.27, 0.8, `#854323`, `#fff2bc`);
    flowers(0, 4.56, -2.36, gold);
    box(oak, -4.28, 0.72, -1.8, 1.85, 0.14, 0.88);
    for (const location of [-4.91, -3.7]) box(beam, location, 0.34, -1.8, 0.17, 0.77, 0.54);
    box(ivory, -4.38, 0.81, -1.8, 0.92, 0.05, 0.66);
    drum(red, -3.68, 0.98, -1.74, 0.33, 0.35);
    box(0x387257, -2.93, 0.61, -1.48, 0.72, 1.12, 0.67);
    box(beam, -2.93, 0.56, -1.1, 0.57, 0.4, 0.13);
    oval(0xc74c2d, -2.93, 1.25, -1.48, 1.18, 0.43, 0.46);
  }
  function ranger() {
    // The lookout silhouette sits above the ranger office roof.
    for (const location of [-8.32, -6.13]) box(beam, location, 3.34, -6, 0.22, 7, 0.22);
    for (const tilt of [-0.75, 0.75]) box(oak, -7.22, 4.62, -6, 0.11, 3.22, 0.16, tilt);
    box(0xb7612d, -7.22, 6.45, -6, 2.54, 1.45, 1.92);
    windows(-8.02, 6.62, -5, 3, 0.8, 0.88);
    rail(-7.22, 5.91, -4.78, 3.4);
    drum(0x205748, -7.22, 7.44, -6, 4.6, 0.91, 0.12, 4);
    box(beam, -7.22, 8.14, -6, 0.07, 1.14, 0.08);
    box(red, -6.77, 8.47, -6, 0.87, 0.42, 0.07);
    box(oak, -6.65, 1.84, -4.39, 5.47, 4.03, 2.46);
    for (let i = 0; i < 15; i++) box(i % 2 ? 0xac562c : 0xbe6b32, -6.65, 0.24 * i, -3.1, 5.57, 0.208, 0.16);
    for (const location of [1.03, 2.9]) windows(-8.62, location, -2.94, 5, 0.96, 1.14);
    for (const location of [-9, -7.02, -5.98, -4.12]) box(beam, location, 1.74, -2.64, 0.18, 3.48, 0.21);
    rail(-6.62, 1.94, -2.36, 5.77);
    box(0x214f38, -6.65, 3.88, -4.36, 6.49, 0.46, 4.15);
    box(0x3a7654, -6.65, 4.19, -4.36, 5.78, 0.35, 3.52);
    box(0x923525, -6.47, 0.97, -2.59, 0.95, 1.96, 0.22);
    oval(gold, -6.16, 1, -2.4, 0.11);
    sign(`RANGER HQ`, -6.59, 2.17, -2.21, 2.29, 0.55, `#154634`, `#ffecb0`);
    wheel(-4.49, 1.06, -1.81, 0.89, oak, -0.39);
    drum(0x777069, -1.76, 0.36, -2.95, 3.26, 0.79, 0.92, 8);
    drum(0x514235, -1.76, 0.84, -2.95, 2.97, 0.24);
    oval(beam, -1.76, 2.46, -3.18, 2.66, 3.59, 1.78);
    bear(-1.76, 4.15, -3, 2.36);
    for (let i = -3; i <= 3; i++) oval(ink, -1.76 + i * 0.09, 3.59 + 0.009 * i * i, -1.79, 0.12, 0.08, 0.09);
    box(beam, -1.76, 2.28, -1.9, 4.12, 1.56, 0.31);
    sign(`MT. BLUNDER`, -1.76, 2.28, -1.72, 3.95, 1.4, `#184739`, `#ffe7a4`, `NATIONAL WILDLIFE RESERVE`);
    for (const side of [-1, 1]) {
      oval(0x97522e, -1.76 + side * 1.69, 3.04, -1.75, 0.72, 0.48, 0.68);
      for (let t = -1; t <= 1; t++) oval(0xffcf84, -1.76 + side * 1.69 + t * 0.16, 2.9, -1.41, 0.1, 0.18, 0.09);
      oval(0x6a3823, -1.76 + side * 0.71, 1.21, -2.2, 0.91, 0.67, 0.94);
    }
    assembly(
      -2.6,
      5.34,
      -3,
      () => {
        oval(gold, 0, 0, 0, 0.51, 0.34, 0.32);
        oval(red, 0.17, 0.17, 0, 0.29);
        oval(ink, 0.22, 0.2, 0.13, 0.06);
        box(gold, 0.35, 0.15, 0, 0.15, 0.08, 0.08);
      },
      (node, time) => (node.position.y = 5.34 + 0.24 * Math.max(0, Math.sin(time * 4))),
    );
  }
  // Return cabins inside the terminal, where the roof hides the loop seam.
  function lodge() {
    const alpine = 0x113a66,
      snow = 0xf6fbff;
    box(ink, 10, 7.14, -5.63, 34, 0.078, 0.09, 0.15);
    for (let cabin = 0; cabin < 4; cabin++)
      assembly(
        0,
        0,
        -5.62,
        () => {
          box(ink, 0, 0.98, 0, 0.1, 0.72, 0.12);
          box(ink, 0, 1.33, 0, 0.52, 0.14, 0.24);
          box(alpine, 0, 0, 0, 1.94, 1.44, 1.18);
          box(0x94deee, 0, 0.12, 0.61, 1.72, 0.85, 0.06);
          box(cabin % 2 ? gold : red, 0, -0.49, 0, 2.03, 0.52, 1.3);
          box(ink, 0, 0.07, 0.68, 0.064, 0.98, 0.06);
          box(red, 0, 0.75, 0, 2.13, 0.16, 1.36);
          box(snow, 0, 0.91, 0, 1.91, 0.17, 1.2);
          if (cabin % 2) {
            bear(-0.3, 0.05, 0.66, 0.8, true);
          } else {
            box(ivory, 0.4, 0.2, 0.66, 0.11, 0.74, 0.05, -0.46);
          }
        },
        (node, time) => {
          const x = -6.4 + ((time * 1.2 + cabin * 7 + 2) % 28);
          node.position.set(x, 4.3 + x * 0.151, -5.62);
          node.rotation.z = 0.045 * Math.sin(2 * time + cabin);
        },
      );
    box(alpine, -5.1, 1.87, -4.11, 7.19, 4.27, 2.15);
    for (let i = 0; i < 9; i++) box(0x437a97, -8.14 + i * 0.78, 2.24, -2.99, 0.68, 2.83, 0.18);
    box(ink, -3.37, 1.36, -2.75, 3.38, 2.9, 0.32);
    wheel(-3.13, 2, -2.53, 1.05, 0x658294, 1);
    rail(-3.5, 0.2, -1.96, 3.53);
    box(red, -6.55, 1.21, -2.6, 2.55, 2.65, 1.31);
    windows(-7.1, 1.6, -1.9, 2, 1, 1.14);
    box(snow, -6.55, 2.8, -2.5, 2.94, 0.4, 1.79);
    sign(`LIFT PASSES`, -6.55, 0.71, -1.85, 2.11, 0.51, `#bd2831`, `white`);
    box(alpine, -4.76, 4.09, -3.36, 8.14, 1.45, 3.92);
    box(red, -4.76, 3.43, -3.32, 8.2, 0.17, 4.1);
    box(snow, -4.76, 4.93, -3.36, 8.38, 0.36, 4.14);
    for (let i = 0; i < 12; i++) {
      oval(snow, -8.62 + i * 0.7, 5.04, -1.47, 1.04, 0.43, 0.56);
      if (i % 3 === 0) {
        shape(new THREE.ConeGeometry(0.1, 0.52, 6), sky, -8.65 + i * 0.7, 4.65, -1.18, 1, 1, 1, Math.PI);
      }
    }
    sign(`MT. WIPEOUT`, -3.92, 4.12, -1.36, 5.78, 1.04, `#103364`, `#ffffff`);
    oval(ink, -7.5, 4.13, -1.31, 1.56, 1.56, 0.37);
    oval(ivory, -7.5, 4.13, -1.19, 1.39, 1.39, 0.34);
    for (let i = 0; i < 12; i++)
      oval(ink, -7.5 + 0.55 * Math.cos((i * Math.PI) / 6), 4.13 + 0.55 * Math.sin((i * Math.PI) / 6), -1.07, 0.075);
    box(ink, -7.63, 4.23, -0.98, 0.09, 0.4, 0.07, 0.87);
    assembly(
      -7.5,
      4.13,
      -0.96,
      () => box(red, 0, 0.25, 0, 0.06, 0.54, 0.04),
      (node, time) => (node.rotation.z = (-time * Math.PI) / 30),
    );
    for (let i = 0; i < 5; i++) box([red, sky, gold][i % 3], -5.3 + i * 0.27, 1.11, -1.46, 0.21, 2.3, 0.12, -0.11 * i);
    for (let t = 0; t < 3; t++) {
      const x = -1.22 + t * 0.97;
      drum(red, x, 0.47, -2.39, 0.1, 0.94);
      oval(red, x, 0.98, -2.39, 0.2);
      if (t < 2) {
        box(alpine, x + 0.49, 0.86, -2.39, 0.99, 0.062, 0.07);
      }
    }
    oval(snow, -0.85, 0.55, -3.33, 1.28, 1.34, 1.27);
    oval(snow, -0.85, 1.51, -3.33, 0.92);
    drum(ink, -0.85, 2.07, -3.33, 0.78, 0.44);
    drum(ink, -0.85, 1.9, -3.33, 1, 0.11);
    for (const location of [-0.99, -0.71]) oval(ink, location, 1.59, -2.9, 0.095);
    box(0xff7c16, -0.69, 1.42, -2.8, 0.46, 0.12, 0.12, 0.16);
    ring(red, -0.85, 1.11, -3.33, 0.42, 0.103, true);
  }
  // Keep the thatch behind the marquee even at the widest arrival angle.
  function cabana() {
    const coral = 0xff584a;
    for (const location of [-9.28, -7.66, -6.1, -4.55]) drum(oak, location, 1.63, -4, 0.21, 3.49);
    box(0x197674, -6.91, 1.7, -5.83, 5.2, 3.8, 0.22);
    for (let i = 0; i < 24; i++)
      box(gold, -8.96 + (i % 8) * 0.38, 1.63 + Math.floor(i / 8) * 0.44, -5.65, 0.12, 0.25, 0.1);
    box(oak, -6.81, 0.56, -3.44, 5.22, 1.31, 0.91);
    for (let i = 0; i < 16; i++) drum(i % 2 ? 0xb9652c : 0xdb9037, -9.14 + i * 0.31, 0.54, -2.95, 0.27, 1.15);
    box(teal, -6.81, 1.29, -3.41, 5.43, 0.17, 1.16);
    drum(gold, -6.7, 1.45, -3.27, 0.4, 0.2, 0.6);
    oval(gold, -6.7, 1.62, -3.27, 0.14);
    sign(`RECEPTION`, -7.91, 0.77, -2.77, 2.24, 0.54, `#11525b`, `#fff4bb`);
    for (let i = 0; i < 2; i++) {
      const radius = 2.89 - i * 0.55;
      drum(0xcb7e22, -7.67, 3.62 + i * 1.08, -5.35, radius * 2, 0.98, 0.35, 12);
      drum(0xf1b944, -7.67, 3.19 + i * 1.08, -5.35, radius * 2, 0.2, 0.99, 12);
      for (let n = 0; n < 16; n++) {
        const angle = (Math.PI * n) / 15;
        oval(
          0xf6bc54,
          -7.67 + (radius - 0.19) * Math.cos(angle),
          3.15 + i * 1.08,
          -5.35 + (radius - 0.19) * Math.sin(angle),
          0.76,
          0.39,
          0.59,
        );
      }
    }
    drum(teal, -7.67, 5.24, -5.35, 2.58, 0.58, 0);
    for (const location of [-8.45, -5.54]) {
      drum(beam, location, 2.85, -3.9, 0.07, 0.6);
      assembly(
        location,
        2.62,
        -3.9,
        () => {
          box(beam, 0, 0, 0, 1.91, 0.08, 0.23);
          box(beam, 0, 0, 0, 0.23, 0.08, 1.91);
          oval(ivory, 0, -0.1, 0, 0.25);
        },
        (node, time) => (node.rotation.y = time * 3),
      );
    }
    oval(ivory, -2.43, 0.06, -3.3, 6.66, 0.78, 3.52);
    oval(0x1cc5bf, -2.43, 0.23, -3.3, 6.31, 0.64, 3.24);
    for (const location of [-3.61, -1.89]) {
      drum(coral, location, 1.47, -3.64, 0.19, 2.62);
      drum(ivory, location, 0.79, -3.64, 0.31, 0.58);
    }
    assembly(
      -1.37,
      0.67,
      -2.35,
      () => {
        oval(gold, 0, 0, 0, 0.72, 0.39, 0.48);
        oval(gold, 0.2, 0.23, 0, 0.36);
        oval(ink, 0.25, 0.28, 0.15, 0.07);
        box(0xff6b21, 0.41, 0.19, 0, 0.21, 0.08, 0.18);
      },
      (node, time) => {
        node.position.x = -1.62 + 0.44 * Math.cos(time);
        node.rotation.z = 0.14 * Math.sin(2 * time);
      },
    );
    box(0x112e3a, -2.58, 2.74, -3.37, 5.87, 2.19, 0.45);
    box(coral, -2.58, 2.74, -3.35, 5.73, 2.1, 0.53);
    sign(`Sizzle Springs`, -2.58, 2.74, -3.06, 5.53, 1.9, `#075260`, `#fff0b0`, `THE HOTTEST GETAWAY`, 'cabana');
    for (let i = 0; i < 15; i++)
      for (const side of [-1, 1]) oval(ivory, -5.24 + i * 0.38, 2.74 + side * 1.01, -3.05, 0.105);
    oval(gold, -2.61, 4.5, -3.47, 2.82, 2.82, 0.58);
    drum(0x97412c, -2.61, 4.44, -3.02, 2.69, 1.56, 0.39);
    drum(coral, -2.61, 5.18, -3.02, 1.26, 0.21, 0.9);
    for (const side of [-1, 1]) {
      oval(ink, -2.61 + side * 0.45, 4.49, -2.14, 0.87, 0.6, 0.25, -side * 0.11);
      box(sky, -2.68 + side * 0.45, 4.57, -1.99, 0.09, 0.26, 0.03, -0.63);
      flowers(-2.58 + side * 2.72, 3.66, -2.94, coral);
    }
    box(ink, -2.61, 4.57, -2.1, 0.41, 0.1, 0.14);
    for (let i = -4; i <= 4; i++) oval(ivory, -2.61 + i * 0.09, 4.01 + 0.009 * i * i, -1.84, 0.13, 0.115, 0.12);
    for (let i = 0; i < 3; i++)
      assembly(
        -2.62,
        5.2,
        -3,
        () => oval(ivory, 0, 0, 0, 0.58, 0.42, 0.48),
        (node, time) => {
          const phase = (time * 0.45 + i / 3) % 1;
          node.position.set(-2.61 + phase * 0.7, 5.29 + phase * 1.91, -3);
          node.scale.setScalar(Math.sin(phase * Math.PI));
        },
      );
    for (let t = 0; t < 3; t++) {
      box([teal, coral, gold][t], -4.82, 0.24 + t * 0.45, -1.45, 1.42, 0.42, 0.68, t * 0.047);
      for (const side of [-1, 1]) box(beam, -4.82 + side * 0.41, 0.24 + t * 0.45, -1.1, 0.1, 0.43, 0.05);
    }
  }
  function oasis() {
    const sand = 0xe1a253,
      lapis = 0x203776;
    box(sand, -6.82, 2.25, -5.67, 6.83, 4.88, 2.16);
    for (let t = 0; t < 11; t++) box(sand, -9.95 + t * 0.62, 4.94, -4.87, 0.37, 0.54, 0.51);
    for (const location of [-9.12, -6.91, -4.7]) {
      box(lapis, location, 1.24, -4.5, 1.6, 2.7, 0.26);
      oval(lapis, location, 2.47, -4.53, 1.56, 1.65, 0.22);
      box(gold, location, 3.58, -4.28, 0.39, 0.39, 0.16, 0.78);
      for (const side of [-1, 1]) {
        drum(ivory, location + side * 0.87, 1.67, -4.14, 0.24, 3.5);
        drum(gold, location + side * 0.87, 3.3, -4.14, 0.44, 0.4, 1.32);
      }
    }
    drum(lapis, -7, 4.96, -6, 4.22, 0.6);
    oval(teal, -7, 5.19, -6, 4.04, 4.17, 4.04);
    ring(gold, -7, 5.39, -6, 2.02, 0.068, true);
    drum(gold, -7, 7.62, -6, 0.26, 1.05, 0);
    oval(gold, -7, 7.46, -6, 0.43);
    for (let i = 0; i < 12; i++) {
      const x = -9.4 + i * 0.49,
        fabric = i % 2 ? 0x8b1441 : 0xc73148,
        zOff = (i % 2) * 0.008;
      box(fabric, x, 2.81, -3.49 + zOff, 0.486, 0.17, 2.01);
      oval(fabric, x, 2.58, -2.52 + zOff, 0.486, 0.69, 0.16);
      oval(gold, x, 2.27, -2.52 + zOff, 0.107);
    }
    oval(ivory, -6.53, 0.15, -2.62, 5.23, 0.91, 2.82);
    oval(0x19bec1, -6.53, 0.37, -2.62, 4.98, 0.63, 2.55);
    drum(teal, -6.53, 1.05, -2.62, 0.6, 1.51, 0.49);
    drum(gold, -6.53, 1.48, -2.62, 0.82, 0.5, 2);
    // Offset both jets so drops travel in continuous arcs.
    for (let i = 0; i < 12; i++)
      assembly(
        -6.53,
        2,
        -2.62,
        () => oval(sky, 0, 0, 0, 0.135, 0.29, 0.135),
        (node, time) => {
          const phase = (time * 0.9 + i / 12) % 1;
          node.position.set(-6.53 + 1.55 * phase * (i % 2 ? 1 : -1), 1.81 + 3.24 * phase - 4.4 * phase * phase, -2.42);
        },
      );
    for (const side of [-1, 1]) {
      const x = -2.24 + 1.53 * side;
      box(sand, x, 2.09, -3, 0.76, 4.6, 0.88, side * 0.06);
      for (const location of [0.45, 3.92]) box(gold, x, location, -3, 1.09, 0.33, 1.15);
      box(lapis, x, 2.15, -2.49, 0.35, 3.22, 0.11);
      for (let i = 0; i < 7; i++) box(gold, x, 0.87 + 0.42 * i, -2.39, 0.21, 0.21, 0.1, 0.78);
      // Step each wing feather backward in Z so adjacent feathers layer cleanly without coplanar z-fighting.
      for (let i = 0; i < 6; i++)
        box(
          i % 2 ? gold : teal,
          -2.24 + side * (0.88 + 0.27 * i),
          4.52 + i * 0.13,
          -3.04 - i * 0.032,
          0.31,
          1.58 - i * 0.11,
          0.22,
          -side * 0.51,
        );
    }
    box(sand, -2.24, 2.13, -3.26, 2.54, 4.23, 0.46);
    sign(`MT. MIRAGE`, -2.24, 2.61, -2.86, 2.24, 1.12, `#233576`, `#ffe494`, `ROYAL OASIS`);
    oval(gold, -2.24, 4.57, -2.88, 1.74, 1.74, 0.3);
    ring(gold, -2.24, 4.57, -2.68, 1.03, 0.084);
    wheel(-2.24, 4.57, -2.54, 0.75, lapis, 0.18);
    for (let i = 0; i < 3; i++) {
      drum(i % 2 ? red : teal, -2.96 + i * 0.74, 0.66, -2.26, 0.56, 1.36, 0.74);
      drum(gold, -2.96 + i * 0.74, 1.3, -2.26, 0.51, 0.13);
    }
  }
  function admissions() {
    const navy = 0x203059;
    for (const location of [-8.5, -1.53]) {
      drum(ivory, location, 2.5, -3, 0.81, 5.9);
      for (const height of [0.36, 0.72, 4.83, 5.17]) drum(gold, location, height, -3, 1.14, 0.22);
    }
    box(navy, -5.04, 5.53, -3, 8.38, 0.84, 1.39);
    sign(`HEAVEN   ★   HR`, -5.04, 5.48, -2.28, 6.19, 0.79, `#172343`, `#ffdb6d`);
    ring(gold, -5.04, 6.3, -3, 0.68, 0.14);
    for (const side of [-1, 1])
      for (let t = 0; t < 4; t++)
        oval(ivory, -5.04 + side * (0.78 + 0.39 * t), 6.12 + 0.15 * t, -3, 0.47, 1.12, 0.35, -side * 0.83);
    box(navy, -5.08, 0.84, -2.99, 5.46, 1.97, 1.01);
    box(gold, -5.08, 1.84, -2.98, 5.84, 0.17, 1.32);
    box(ivory, -5.08, 1.99, -2.98, 5.93, 0.18, 1.37);
    sign(`ONBOARDING`, -5.05, 0.97, -2.45, 3.49, 0.88, `#263564`, `#ffd871`, `TAKE A NUMBER`);
    for (let i = 0; i < 13; i++)
      box(
        i % 2 ? ivory : 0xe2bc87,
        -6.93 + 0.084 * Math.sin(i),
        2.15 + i * 0.104,
        -3,
        1.24,
        0.105,
        0.74,
        0.03 * Math.sin(i),
      );
    for (const location of [-4.95, -3.77]) {
      oval(ink, location, 2.61, -3, 0.93, 1.42, 0.65);
      oval(ivory, location, 2.96, -3, 0.97, 0.91, 0.82);
      for (const side of [-1, 1]) oval(ink, location + 0.17 * side, 3, -2.61, 0.12, 0.21, 0.09);
      ring(gold, location, 3.68, -3, 0.45, 0.063, true);
    }
    assembly(
      -4.96,
      2.45,
      -2.53,
      () => {
        box(red, 0, 0, 0, 0.67, 0.15, 0.44);
        oval(oak, 0, 0.22, 0, 0.32);
      },
      (node, time) => (node.position.y = 2.21 + 0.43 * Math.abs(Math.sin(3 * time))),
    );
    for (const location of [-1.42, 0.13, 1.68]) {
      drum(gold, location, 0.58, -1.73, 0.1, 1.18);
      oval(gold, location, 1.18, -1.73, 0.24);
      drum(gold, location, 0.11, -1.73, 0.54, 0.23, 0.4);
      if (location < 1)
        for (let t = 0; t < 10; t++)
          box(
            red,
            location + 0.08 + t * 0.155,
            1.08 - 0.3 * Math.sin((t * Math.PI) / 9),
            -1.73,
            0.19,
            0.09,
            0.1,
            -0.57 * Math.cos((t * Math.PI) / 9),
          );
    }
    drum(navy, -2.43, 0.96, -1.32, 0.25, 1.92);
    box(red, -2.43, 1.97, -1.32, 1.14, 1.29, 0.68);
    sign(`99,999`, -2.43, 2.15, -0.96, 1.06, 0.51, `#20152c`, `#ffcd59`, '', 'counter');
    assembly(
      -2.43,
      1.68,
      -0.92,
      () => box(ivory, 0, -0.29, 0, 0.61, 0.58, 0.07),
      (node, time) => (node.scale.y = 0.64 + 0.36 * Math.sin(3 * time)),
    );
  }
  switch (style) {
    case 'meadow':
      meadow();
      break;
    case 'ranger':
      ranger();
      break;
    case 'lodge':
      lodge();
      break;
    case 'cabana':
      cabana();
      break;
    case 'oasis':
      oasis();
      break;
    case 'celestial':
      admissions();
      break;
  }
  for (const [node, geometries] of batches) {
    const geometry = mergeGeometries(geometries)!;
    for (const g of geometries) g.dispose();
    node.add(new THREE.Mesh(geometry, paint));
    clean.push(() => geometry.dispose());
  }
  onDispose(() => {
    for (const fn of clean) fn();
  });
  return {
    root,
    update: (t: number) => {
      for (const move of motions) move(t);
    },
  };
}

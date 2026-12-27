import { seededRng } from './rng';

// The far bank stays fixed to the pyramid. The river and the foreground dunes slide
// independently so the same valley opens up again when we emerge above the temple.
export function paintKingdom(c: CanvasRenderingContext2D, layer: number) {
  const r = seededRng(171 + layer);
  const tau = Math.PI * 2;
  type Paint = string | CanvasGradient;
  function grad(y: number, h: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function rect(color: Paint, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function poly(color: Paint, ...points: number[]) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function oval(color: Paint, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, tau);
    c.fill();
  }
  function palm(x: number, y: number, h: number) {
    const s = h / 28;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    poly('#84565a', -1, 0, 1, 0, 4, -26, 3, -26);
    for (let i = -3; i <= 3; i++) {
      c.save();
      c.translate(3, -25);
      c.rotate(i * 0.63);
      c.fillStyle = i % 2 ? '#267578' : '#489781';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-5, -9, 3, -14);
      c.lineTo(1, -4);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  function town(x: number, y: number, s: number) {
    for (let i = 0; i < 32; i++) {
      const dx = x + (r() - 0.5) * 170 * s,
        dy = y + r() * 13 * s,
        w = (7 + r() * 16) * s,
        h = (8 + r() * 23) * s;
      if (i % 5 === 0) oval('#6babb3', dx + w / 2, dy - h, w * 0.49, w * 0.5);
      rect('#ffe4ba', dx, dy - h, w, h);
      rect('#bd7873', dx, dy - h, w * 0.32, h);
      rect('#fff7d2', dx - 1, dy - h, w + 2, 2 * s);
      rect('#81566a', dx + w * 0.6, dy - h * 0.75, 2 * s, 4 * s);
    }
  }
  if (layer === 0) {
    for (let j = 0; j < 2; j++) {
      for (let x = -100; x < 2200; x += 65) {
        const y = 225 + 42 * j + r() * 32,
          w = 65 + r() * 90;
        poly(j ? '#c18185' : '#b992a2', x - w, 380, x - 30, y + 5, x + 18, y, x + 35, y + 32, x + w, 380);
        poly('#ffd1a085', x - 30, y + 5, x + 18, y, x + 35, y + 32, x + w, 380, x + 20, 380);
      }
    }
    rect(grad(305, 300, '#efab7f', '#ffda93'), 0, 305, 2048, 335);
    for (const [x, y, s] of [
      [388, 304, 0.46],
      [1570, 302, 0.55],
      [1080, 311, 0.94],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        for (let i = 0; i < 13; i++) {
          const w = 36 + i * 17;
          rect(side === 1 ? '#ffe8b7' : '#bd7874', 0, -211 + i * 17, w, 18);
          rect(side === 1 ? '#fffae1' : '#e79e7f', 0, -211 + i * 17, w, 3);
          if (i % 4 === 2) rect(side === 1 ? '#589297' : '#6d637f', 0, -204 + i * 17, w, 5);
        }
        poly('#ffe0a3', 0, -214, 14, -214, 66, 5, 0, 5);
        for (let i = 0; i < 30; i++) rect('#ad6a60', 0, -210 + 7 * i, 12 + i * 1.65, 2);
        for (const d of [95, 170]) {
          poly('#a26a6d', d - 8, 0, d - 4, -107, d, -122, d + 4, -107, d + 8, 0);
          poly('#ffda97', d, 0, d, -122, d + 4, -107, d + 8, 0);
        }
        c.restore();
      }
      poly('#ffbc33', -39, -210, 0, -256, 39, -210);
      poly('#fffbd7', 0, -256, 39, -210, 0, -210);
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = '#ffdc86';
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(0, -241, 54, 19, i * 1.04, 0, tau);
        c.stroke();
      }
      const glow = c.createRadialGradient(0, -250, 0, 0, -250, 85);
      glow.addColorStop(0, '#fffde5ad');
      glow.addColorStop(1, '#ffe89f00');
      rect(glow, -85, -335, 170, 170);
      c.restore();
    }
    for (let i = 100; i < 2000; i += 190) town(i, 312, 0.9);
    for (let i = 0; i < 17; i++) {
      const x = 100 + r() * 1800,
        y = 100 + r() * 100;
      c.strokeStyle = '#74516a';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 8, y);
      c.quadraticCurveTo(x - 2, y, x, y + 4);
      c.quadraticCurveTo(x + 2, y, x + 8, y - 2);
      c.stroke();
    }
  } else if (layer === 1) {
    const bank = (x: number) => 324 + 11 * Math.cos((x * tau) / 512) + 6 * Math.sin((x * tau) / 256);
    for (let x = 0; x < 2048; x += 2) {
      const y = bank(x);
      rect('#649e80', x, y - 7, 2, 18);
      rect('#ffe4a6', x, y + 7, 2, 4);
    }
    const water = grad(329, 180, '#81e6ce', '#279ba9', '#226987');
    for (let x = 0; x < 2048; x += 2) rect(water, x, bank(x) + 10, 2, 320);
    for (let i = 0; i < 121; i++) {
      const x = r() * 2048;
      palm(x, bank(x), 10 + r() * 32);
    }
    for (let i = 0; i < 620; i++) rect('#e2fff97a', r() * 2048, 350 + r() * 160, 2 + r() * 33, 1 + r() * 2);
    for (let x = 68; x < 2048; x += 183 + r() * 160) {
      const y = 372 + r() * 48;
      poly('#784554', x - 24, y, x + 23, y - 2, x + 14, y + 6, x - 16, y + 6);
      rect('#714559', x, y - 51, 2, 53);
      poly('#fff5c8', x + 2, y - 51, x + 2, y - 6, x + 27, y - 8);
      poly('#ffb476', x - 2, y - 42, x - 2, y - 6, x - 17, y - 7);
      poly('#cf5e50', x, y - 50, x, y - 44, x - 13, y - 45);
      oval('#ffebaf55', x, y + 11, 25, 2);
    }
  } else {
    for (let j = 0; j < 3; j++) {
      const y = 424 + j * 52;
      const fill = grad(
        y - 34,
        120,
        ...[
          ['#f6c578', '#da7661'],
          ['#ffe090', '#f48c53'],
          ['#ffd47c', '#d7644f'],
        ][j],
      );
      for (let k = -1; k < 5; k++) {
        const x = k * 512 + j * 153,
          peak = y - 41 + 12 * Math.cos(k * Math.PI);
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + 135, y + 12, x + 175, peak, x + 317, peak);
        c.bezierCurveTo(x + 362, peak, x + 430, y - 6, x + 512, y);
        c.lineTo(x + 512, 660);
        c.lineTo(x, 660);
        c.fill();
        c.fillStyle = '#af536054';
        c.beginPath();
        c.moveTo(x + 317, peak);
        c.bezierCurveTo(x + 360, peak, x + 431, y - 6, x + 512, y);
        c.quadraticCurveTo(x + 433, y + 28, x + 317, peak);
        c.fill();
      }
    }
    for (let x = 30; x < 2040; x += 185 + r() * 200) {
      for (let i = 0; i < 4; i++) palm(x + r() * 47, 470 + r() * 11, 32 + r() * 60);
    }
  }
}

/** The three parallax strips share a 2048 × 640 horizon. Repeat complete motifs so the
 * village lights and individual tree crowns stay intact across the texture seam. */
export function paintWinterRange(c: CanvasRenderingContext2D, layer: number, random: () => number) {
  const width = c.canvas.width;
  function wrap(x: number, y: number, draw: () => void) {
    for (const dx of [-width, 0, width]) {
      c.save();
      c.translate(x + dx, y);
      draw();
      c.restore();
    }
  }
  function fill(color: string | CanvasGradient, ...p: number[]) {
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function fade(y: number, bottom: number, a: string, b: string) {
    const g = c.createLinearGradient(0, y, 0, bottom);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }
  if (layer === 0) {
    // Small hanging valleys interrupt the long diagonal of the two main massifs.
    for (let i = 0; i < 16; i++) {
      const y = 208 + random() * 88;
      wrap(i * 128, y, () => {
        fill(
          fade(0, 160, '#b6c6de', '#ffe6ca'),
          -205,
          166,
          -72,
          61,
          -48,
          58,
          0,
          0,
          44,
          53,
          58,
          54,
          180,
          150,
          190,
          500,
          -205,
          500,
        );
        fill('#fff0dc', -72, 61, -48, 58, 0, 0, 25, 33, 2, 19, -30, 65, -25, 44);
      });
    }
    for (const [x, y, w, h] of [
      [95, 176, 1.1, 0.73],
      [530, 120, 0.85, 0.95],
      [1150, 227, 1.2, 0.6],
      [1700, 153, 1.22, 0.89],
      [775, 155, 0.73, 0.76],
      [1480, 98, 0.89, 1.12],
    ]) {
      wrap(x, y, () => {
        c.scale(w, h);
        fill(
          fade(0, 296, '#ffe1c8', '#a7c7e3'),
          -410,
          320,
          -235,
          187,
          -181,
          164,
          -132,
          101,
          -99,
          94,
          -47,
          29,
          -27,
          26,
          0,
          0,
          55,
          85,
          130,
          148,
          312,
          326,
          400,
          950,
          -410,
          950,
        );
        fill(
          fade(0, 300, '#455787', '#adcee0'),
          0,
          0,
          30,
          24,
          59,
          74,
          94,
          90,
          126,
          153,
          185,
          181,
          213,
          219,
          333,
          296,
          361,
          364,
          -150,
          380,
          -55,
          204,
          -9,
          158,
          -22,
          133,
          7,
          59,
        );
        fill(
          '#fff5e3',
          -236,
          188,
          -181,
          164,
          -132,
          101,
          -99,
          94,
          -47,
          29,
          -27,
          26,
          0,
          0,
          7,
          60,
          -17,
          36,
          -51,
          104,
          -49,
          71,
          -94,
          136,
          -116,
          127,
          -153,
          167,
          -145,
          142,
        );
        fill('#ffd3b2', 0, 0, 30, 24, 59, 74, 94, 90, 118, 134, 74, 99, 86, 120, 36, 62, 22, 58);
        fill('#627ba6', -99, 94, -125, 150, -196, 210, -141, 151);
        fill('#7991b5', -50, 103, -42, 81, -31, 112, -74, 171, -162, 245, -101, 174);
        fill('#c3daeb', 7, 59, 33, 108, 29, 136, 86, 218, 13, 150, 17, 132, -13, 163);
        fill('#35487566', 59, 74, 94, 90, 126, 153, 185, 181, 222, 234, 108, 161);
        fill('#ebfaff88', -225, 263, -134, 213, -43, 182, -92, 217, -82, 204);
        fill('#fff3db99', -55, 204, -9, 158, -28, 192, -118, 282);
      });
    }
    return;
  }

  const tau = (2 * Math.PI) / width;
  function ridge(x: number) {
    const a = x * tau;
    return layer === 1
      ? 327 + 52 * Math.sin(a * 3) + 28 * Math.cos(a * 5) + 8 * Math.sin(a * 14)
      : 419 + 43 * Math.cos(a * 2 + 0.3) + 29 * Math.sin(a * 4) + 8 * Math.cos(a * 11);
  }
  const bank = [];
  for (let x = 0; x <= width; x += 4) bank.push(x, ridge(x));
  fill(
    layer === 1 ? fade(260, 465, '#657eaa', '#b8dce5') : fade(340, 550, '#325475', '#80afc4'),
    ...bank,
    width,
    640,
    0,
    640,
  );
  for (let x = 0; x < width; x += 3 + random() * 4) {
    const h = layer === 1 ? 4 + random() * 10 : (10 + random() * 27) * (1 + Math.sin(x * tau * 7) * 0.58);
    const color = layer === 1 ? '#708baf' : random() > 0.5 ? '#315879' : '#436789';
    wrap(x, ridge(x) + 3, () => {
      c.scale(h, h);
      fill(
        color,
        0,
        -1,
        0.15,
        -0.52,
        0.09,
        -0.54,
        0.23,
        -0.2,
        0.15,
        -0.22,
        0.3,
        0.05,
        -0.29,
        0.05,
        -0.15,
        -0.23,
        -0.23,
        -0.2,
        -0.1,
        -0.57,
        -0.16,
        -0.53,
      );
    });
  }
  if (layer === 1) return;
  for (const village of [160, 680, 1250, 1700]) {
    for (let i = 0; i < 6; i++) {
      const x = village + i * 41;
      const s = 0.65 + random() * 0.68;
      wrap(x, ridge(x) + 6 + 12 * Math.sin(i * 2), () => {
        c.scale(s, s);
        fill('#203957', -16, 3, -16, -14, -6, -26, 16, -14, 16, 3);
        fill('#253755', 6, -30, 10, -30, 10, -19, 6, -19);
        fill('#ffe7d3', -21, -13, -7, -29, 11, -27, 21, -13, -1, -13, -7, -23, -16, -13);
        c.fillStyle = '#ffc376';
        for (const u of [-12, -6, 3, 10]) c.fillRect(u, -9, 3, 5);
        fill('#99c4d8', -29, 8, -9, 0, 13, 2, 25, 5);
      });
    }
  }
}

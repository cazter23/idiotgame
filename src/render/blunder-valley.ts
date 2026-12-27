/** Three wrapping prints, with finer detail and deeper inks toward the camera. */
export function paintTimberValley(c: CanvasRenderingContext2D, layer: number, random: () => number) {
  const width = 2048;
  function wash(y: number, h: number, from: string, to: string) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  }
  function cut(ink: string | CanvasGradient, ...p: number[]) {
    c.fillStyle = ink;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fill();
  }
  function wrap(x: number, draw: (x: number) => void) {
    draw(x);
    draw(x + (x < 1024 ? width : -width));
  }
  if (!layer) {
    // Broken ribbons of high cloud leave room around the moving sun.
    for (let i = 0; i < 16; i++) {
      const y = 36 + random() * 170,
        w = 50 + random() * 240;
      wrap(random() * width, (x) =>
        cut('#ffdfac54', x - w, y, x - 12, y - 4, x + 13, y - 9, x + w * 0.47, y - 6, x + w, y - 7, x + 15, y + 2),
      );
    }
    // Uneven saddles, snow gullies and sunlit faces of the high country.
    for (const [cx, y, w] of [
      [46, 156, 210],
      [320, 81, 245],
      [421, 119, 148],
      [767, 182, 238],
      [1090, 64, 296],
      [1245, 137, 201],
      [1640, 161, 290],
      [1775, 111, 211],
    ]) {
      wrap(cx, (x) => {
        c.save();
        c.translate(x, y);
        c.scale(w / 240, (395 - y) / 300);
        const sun = wash(0, 260, '#e3a079', '#ffdeb1'),
          shade = wash(0, 260, '#364764', '#c88b82');
        cut(sun, -327, 333, -187, 153, -139, 138, -80, 59, -61, 66, -16, 8, 0, 0, 93, 176, 275, 333);
        cut(
          shade,
          0,
          0,
          32,
          35,
          56,
          38,
          105,
          112,
          132,
          100,
          183,
          166,
          206,
          170,
          339,
          333,
          -132,
          333,
          -34,
          162,
          12,
          97,
          -8,
          68,
        );
        cut('#42597799', 56, 38, 105, 112, 82, 159, 95, 192, 55, 256, 71, 164, 51, 105);
        cut('#8c657575', -80, 59, -61, 66, -84, 121, -130, 162);
        cut('#fff1d2', -80, 59, -61, 66, -16, 8, 0, 0, -18, 39, -43, 49, -100, 131, -71, 78, -103, 95);
        cut('#c8ccde', 0, 0, 32, 35, 56, 38, 85, 82, 48, 56, 52, 81, 9, 29, 17, 68, -8, 52);
        cut('#ffebca', -16, 60, -51, 128, -33, 109, -93, 195, -57, 131);
        cut('#cad2e3', 132, 100, 159, 135, 139, 121, 128, 131, 129, 116, 89, 163);
        c.restore();
      });
    }
  }
  const base = [262, 298, 376][layer];
  const ink = ['#666785', '#385866', '#214956'][layer];
  const haze = ['#ffcca9', '#ecad8d', '#8598a0'][layer];
  const height = (x: number) => {
    const t = (x * Math.PI) / 1024;
    return base + Math.sin(3 * t + layer * 1.9) * 47 + Math.cos(5 * t + layer) * 22 + Math.sin(t * 12) * 6;
  };
  const fill = wash(base - 40, 180, ink, haze);
  c.beginPath();
  for (let x = 0; x <= width; x += 4) c.lineTo(x, height(x));
  c.lineTo(width, 640);
  c.lineTo(0, 640);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  for (let x = 0; x < width; x += 2 + random() * 5) {
    const y = height(x) + 5;
    const h = (8 + random() ** 2 * 25) * (0.48 + layer * 0.48);
    const w = h * 0.19;
    wrap(x, (u) => {
      for (let i = 0; i < 3; i++) {
        const r = w * (0.54 + i * 0.23),
          v = y - h + i * h * 0.25;
        cut(fill, u, v, u + r, v + h * 0.5, u, v + h * 0.44, u - r, v + h * 0.5);
      }
    });
  }
  if (layer === 2) {
    for (let x = 0; x < width; x += 9) {
      const y = height(x) + 12 + random() * 32,
        r = 6 + random() * 18;
      const tone = ['#b54434', '#e47738', '#f8ad44', '#963c40'][Math.floor(random() * 4)];
      wrap(x, (u) => {
        c.fillStyle = tone;
        c.beginPath();
        c.arc(u, y, r, 0, Math.PI * 2);
        c.fill();
        cut('#64334766', u - r, y, u, y - r * 0.34, u + r, y, u + r, y + r, u - r, y + r);
      });
    }
  }
  c.fillStyle = wash(base - 50, 155, haze + '00', haze + 'bb');
  c.fillRect(0, base - 50, width, 340);
}

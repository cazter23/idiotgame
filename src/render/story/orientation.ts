import type * as T from 'three';
import { Kit, group, cream, red, teal, gold, ink, ease, pulse } from './kit';
import { snapshot } from './garden-set';
import { ellipse, line, rect, label, navy } from '../audacity/studio';

export function orientation(k: Kit, p: T.Group) {
  const card = group(p, 0, 0.06, 1.23);
  card.rotation.x = -Math.PI / 2;
  k.box(card, teal, 0, 0, 0, 2.13, 1.16, 0.042, 0.02);
  k.box(card, cream, 0, 0, 0.025, 2.08, 1.11, 0.024);
  const words = (s: string, x: number, y: number, w: number, h: number, col = '#28304a') =>
    k.text(card, s, x, y, 0.045, w, h, col);
  words('HEAVEN HR   /   GUARDIAN DEITY', 0, 0.43, 1.48, 0.094, '#227787');
  words('Welcome, Probationary Intern!', 0, 0.266, 1.85, 0.151);
  words('1   Never be seen.', -0.468, -0.016, 0.88, 0.109);
  words('2   Make it look accidental.', -0.342, -0.211, 1.15, 0.104);
  words('MINOR MIRACLES   •   01', -0.451, -0.43, 0.94, 0.081, '#b74b3b');
  k.box(card, teal, 0.733, -0.318, 0.06, 0.478, 0.044, 0.025);
  const vase = group(card, 0.582, -0.293, 0.078);
  k.print(vase, 'vase', 0, 0.204, 0, 0.266, 0.414, (c) => {
    ellipse(c, navy, 50, 71, 41, 29);
    rect(c, navy, 30, 25, 40, 51);
    ellipse(c, '#f96543', 50, 70, 35, 26);
    rect(c, '#f96543', 36, 27, 28, 47);
    line(c, '#fff4bb', 6, 22, 68, 41, 76, 59, 67, 80, 74);
    line(c, navy, 5, 50, 30, 46, 9);
    ellipse(c, '#ffb024', 46, 10, 14, 10);
  });
  const gust = k.print(card, 'gust', 0.44, -0.19, 0.119, 0.51, 0.32, (c) => {
    c.strokeStyle = '#1bbddc';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(3, 47);
    c.bezierCurveTo(141, 58, 84, -17, 61, 17);
    c.quadraticCurveTo(49, 33, 73, 31);
    c.stroke();
    line(c, '#1bbddc', 6, 28, 66, 79, 66, 91, 79);
  });
  const check = words('✓', 0.91, 0.051, 0.137, 0.156, '#178652');
  const folder = group(p, 0, 0.064, 1.2);
  folder.rotation.x = -Math.PI / 2;
  k.box(folder, 0xe89a40, 0, 0, 0, 1.95, 1.13, 0.06);
  k.box(folder, gold, 0.63, 0.55, 0, 0.54, 0.141, 0.05);
  k.box(folder, cream, 0, 0, 0.035, 1.85, 1.04, 0.026);
  k.print(folder, 'assignment', 0, 0, 0.051, 1.84, 1.03, (c) => {
    rect(c, '#347382', 2, 3, 96, 17);
    c.save();
    c.scale(0.56, 1);
    label(c, 'HEAVEN HR    /    CASE   001', 89, 12, 11, 'white');
    label(c, 'Subject    GARY', 109, 34, 13, navy);
    label(c, 'Risk assessment', 105, 52, 9, navy);
    label(c, 'NEGLIGIBLE', 106, 64, 13, '#337768');
    label(c, 'Expected duration', 66, 84, 9, navy);
    label(c, '15 minutes', 141, 84, 7, '#b93438');
    c.restore();
  });
  const photo = k.print(folder, 'photo', -0.623, 0.026, 0.067, 0.465, 0.465, snapshot);
  photo.rotation.z = 0.115;
  const cover = group(folder, -0.971, 0, 0.09);
  k.box(cover, 0xf6af4e, 0.97, 0, 0, 1.94, 1.14, 0.036);
  k.text(cover, 'CASE  #001', 0.97, 0, 0.025, 1.2, 0.24, '#864236');
  const circle = k.ring(folder, red, 0.534, -0.351, 0.065, 0.235, 0.009);
  const mark = k.own(circle.geometry.clone());
  circle.geometry = mark;
  // A tube's index order runs around its cross section. Sort by path segment for the pen stroke.
  const indices = mark.index!;
  const sorted: number[] = [];
  for (let i = 0; i < 48; i++)
    for (let j = 0; j < 9; j++) for (let a = 0; a < 6; a++) sorted.push(indices.getX((j * 48 + i) * 6 + a));
  mark.setIndex(sorted);
  const pen = group(folder);
  k.box(pen, red, 0, 0, 0.282, 0.056, 0.056, 0.51);
  k.box(pen, ink, 0, 0, 0.028, 0.024, 0.024, 0.052);
  pen.rotation.y = 0.69;
  k.oval(pen, 0xffc699, 0, 0.01, 0.35, 0.254, 0.221, 0.21);
  for (let i = 0; i < 3; i++) k.oval(pen, 0xffca9a, -0.053, 0.069 - i * 0.061, 0.275, 0.123, 0.076, 0.092);
  return (t: number, r: boolean) => {
    card.visible = t >= 3 && t < 7.55;
    folder.visible = t >= 8.7;
    card.rotation.z = r ? 0 : 0.04 + 0.46 * (1 - ease(t, 3, 3.38));
    card.position.x = r ? 0 : -2.77 * (1 - ease(t, 3, 3.36));
    const tip = pulse(t, 4.48, 5.61, 5.68, 6.46);
    vase.rotation.z = tip * 0.98 - (r ? 0 : 0.144 * pulse(t, 6.22, 6.49, 6.54, 6.84));
    vase.position.x = 0.594 - 0.138 * tip + 0.145 * ease(t, 5.62, 6.45);
    vase.position.y = -0.293 - 0.085 * tip + 0.064 * pulse(t, 5.64, 6, 6, 6.39);
    gust.visible = t > 5.4 && t < 6.65;
    gust.position.x = 0.288 + 0.224 * ease(t, 5.4, 6.6);
    check.visible = t >= 6.55;
    const arrive = ease(t, 8.7, 9.25);
    folder.position.set(r ? 0 : -1.65 * (1 - arrive), 0.064 + (r ? 0 : 0.39 * (1 - arrive)), 1.2);
    folder.rotation.z = r ? 0 : -0.26 * (1 - arrive);
    cover.rotation.y = -3.12 * ease(t, 9.26, 9.96);
    photo.position.z = 0.067 + (r ? 0 : 0.263 * pulse(t, 9.54, 9.88, 9.9, 10.32));
    const a = ease(t, 12.58, 13.59);
    mark.setDrawRange(0, 54 * Math.round(48 * (r ? Math.round(a) : a)));
    pen.visible = t >= 12.26 && t < 13.97 && !r;
    pen.position.set(
      0.534 + 0.235 * Math.cos(a * 6.283),
      -0.351 + 0.235 * Math.sin(a * 6.283),
      0.068 + 0.72 * (1 - pulse(t, 12.26, 12.58, 13.59, 13.97)),
    );
  };
}

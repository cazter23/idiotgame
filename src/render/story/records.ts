import type { Object3D } from 'three';
import { Kit, group, ink, teal, red, cream, gold } from './kit';
import { citationDefById, type CitationId } from '../../sim/citations';

export function cabinet(k: Kit, parent: Object3D, deaths: number) {
  const root = group(parent);
  const pages = deaths >= 100 ? 17 : deaths >= 10 ? 9 : deaths ? 4 : 1;
  for (let n = 0; n < (deaths >= 100 ? 2 : 1); n++) {
    const g = group(root, n * -1.85, 0, -n * 0.36);
    k.box(g, ink, 0, 0.78, 0, 1.81, 1.56, 0.81);
    for (let i = 0; i < 3; i++) {
      k.box(g, teal, 0, 0.27 + i * 0.51, 0.43, 1.73, 0.46, 0.12);
      k.box(g, gold, 0, 0.28 + i * 0.51, 0.52, 0.57, 0.076, 0.082);
    }
    k.box(g, cream, 0, 1.32, 0.51, 1.62, 0.33, 0.04);
    k.text(g, n ? 'GARY — ADDITIONAL DEATHS' : 'MORTAL: GARY', 0, 1.32, 0.539, 1.52, 0.19, '#482435');
    if (!n) k.text(g, deaths + ' RECORDED', 0, 0.61, 0.51, 1.07, 0.14);
    for (let i = 0; i < pages - n * 8; i++) {
      const file = group(g, 0.09 * Math.sin(i * 8), 1.615 + i * 0.096, 0);
      file.rotation.y = 0.12 * Math.cos(i * 2);
      k.box(file, cream, 0, 0, 0, 1.49, 0.093, 0.79);
      k.box(file, [red, gold, 0xb27557][i % 3], 0, 0.038, 0, 1.53, 0.029, 0.82);
      k.box(file, red, ((i % 4) - 1.5) * 0.31, 0.034, 0.442, 0.27, 0.039, 0.15);
    }
  }
  return root;
}
export function registry(k: Kit, p: Object3D, n: number, ids: readonly string[]) {
  const board = group(p);
  k.box(board, gold, 0, 0, 0, 2.43, 0.94, 0.09);
  k.box(board, ink, 0, 0, 0.05, 2.35, 0.86, 0.06);
  k.text(board, 'SHRINE REGISTRY   •   ' + n, 0, 0.216, 0.092, 2.13, 0.218);
  ids.slice(-4).forEach((id, i) => {
    const def = citationDefById(id as CitationId);
    if (!def) return;
    const x = (i - (ids.length - 1) / 2) * 0.51;
    k.box(board, [red, teal, 0x963259, 0x496ab7][i], x, -0.2, 0.113, 0.29, 0.42, 0.04);
    k.oval(board, gold, x, -0.156, 0.155, 0.324, 0.324, 0.054);
    k.text(
      board,
      def.title
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 3),
      x,
      -0.145,
      0.19,
      0.247,
      0.139,
      '#57293b',
    );
  });
  return board;
}

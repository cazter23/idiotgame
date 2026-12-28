import { Kit, cream, gold, group, ink } from './kit';
import { portrait } from './props-story';
import type { Group } from 'three';

export function firstPhoto(k: Kit, stage: Group) {
  const frame = group(stage, 0, 0.56, 0);
  frame.rotation.set(-0.15, 0.21, -0.09);
  k.box(frame, 0x763828, 0, 0, 0, 1.01, 1.14, 0.16, 0.077);
  k.box(frame, gold, 0, 0, 0.07, 0.94, 1.066, 0.048);
  k.box(frame, cream, 0, 0, 0.099, 0.86, 0.989, 0.026);
  k.print(frame, 'first', 0, 0.055, 0.118, 0.79, 0.82, portrait);
  k.text(frame, '#001 • FIRST DAY', 0, -0.402, 0.121, 0.658, 0.099, '#663e37');
  k.oval(frame, gold, -0.38, 0.429, 0.146, 0.232, 0.232, 0.047);
  k.text(frame, '★', -0.38, 0.43, 0.177, 0.166, 0.174);
  const wave = group(frame, 0.212, -0.23, 0.145);
  k.oval(wave, ink, 0, 0.09, 0, 0.119, 0.24, 0.033);
  k.oval(wave, gold, 0, 0.091, 0.017, 0.089, 0.21, 0.028);
  k.oval(wave, 0xffc395, 0, 0.208, 0.037, 0.136, 0.146, 0.038);
  k.oval(wave, 0xffc395, -0.061, 0.182, 0.047, 0.058, 0.068, 0.039);
  return (t: number) => {
    wave.rotation.z = -0.62 + (t < 0 ? 0 : 0.44 + 0.58 * Math.sin(15 * t));
  };
}

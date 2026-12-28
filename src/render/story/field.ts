import type { Sim } from '../../sim/sim';
import { toX, toY } from '../coords';
import type * as T from 'three';

export interface StoryField {
  landmarks: Record<string, T.Object3D>;
  dispose: () => void;
  update: (x: number, t: number, reduced: boolean) => void;
}

/**
 * Lazily load and mount the active mountain's story field props.
 * Each mountain's module is fetched via dynamic import() so index bundles stay lean.
 */
export async function loadField(
  sim: Sim,
  parent: T.Group,
  files?: { totalDeaths: number; totalShrines: number },
  shouldCancel?: () => boolean,
): Promise<StoryField | null> {
  if (sim.level.id === 'mt-audacity') {
    const { campus } = await import('./campus');
    if (shouldCancel?.()) return null;
    return campus(sim, parent, files);
  }
  if (sim.level.id === 'mt-sizzle' || sim.level.id === 'mt-mirage') {
    const { escalationField } = await import('./escalation-field');
    if (shouldCancel?.()) return null;
    return escalationField(sim, parent);
  }
  if (sim.level.id !== 'tutorial') {
    const { reserveField } = await import('./reserve-field');
    if (shouldCancel?.()) return null;
    return reserveField(sim, parent);
  }
  const [{ Kit, group, cream, gold, teal, red, ease }, { gardenSet, fence, leaflet }, { ladder: buildLadder }] =
    await Promise.all([import('./kit'), import('./garden-set'), import('./ridge')]);
  if (shouldCancel?.()) return null;
  const k = new Kit();
  const ground = (x: number) => toY(sim.terrain.heightAt(x));
  const garden = gardenSet(k, true);
  garden.root.position.set(-0.18, ground(0), -1.99);
  parent.add(garden.root);
  const drawing = garden.root.getObjectByName('001-d1')!;
  const rail = fence(k, parent, toX(1280), -3.93, 7);
  rail.position.y = ground(1280);
  const sheet = k.print(rail, 'leaflet', 0, 0.94, 0.17, 0.81, 1.06, leaflet);
  k.oval(rail, gold, 0, 0.79, 0.214, 0.095);
  const ladder = group(parent, toX(2940), ground(2940) - 0.16, -5.78);
  ladder.rotation.z = -0.24;
  buildLadder(k, ladder);
  const sign = group(parent, toX(2480), ground(2480), -4.21);
  sign.rotation.z = 0.146;
  k.box(sign, 0x88533d, 0, 0.54, 0, 0.11, 1.25, 0.13);
  k.box(sign, 0xb07550, 0, 1.09, 0.06, 1.91, 0.54, 0.13);
  k.text(sign, 'GOOD LUCK   ↑', 0, 1.14, 0.134, 1.62, 0.231);
  k.text(sign, '—  ???', 0.4, 0.937, 0.134, 0.52, 0.099);
  const post = group(parent, toX(3920), ground(3920) + 3.59, -5.61);
  const bag = group(post);
  k.box(bag, teal, 0, 0, 0, 0.72, 0.52, 0.38, 0.09);
  k.box(bag, red, 0, 0.089, 0.19, 0.76, 0.28, 0.09);
  k.oval(bag, gold, 0, 0, 0.25, 0.105);
  k.ring(bag, gold, 0, 0.45, 0, 0.24, 0.026).rotation.x = 1.36;
  const wings = [-1, 1].map((s) => {
    const wing = group(bag, s * 0.32, 0.1, 0);
    for (let j = 0; j < 3; j++)
      k.oval(wing, cream, s * (0.27 - j * 0.04), 0.19 - j * 0.118, 0, 0.66 - j * 0.07, 0.18, 0.13).rotation.z =
        s * 0.54;
    return wing;
  });
  const memo = k.print(post, 'leaflet', 0, 0, 0, 0.47, 0.58, leaflet);
  return {
    landmarks: { '001-d1': drawing, '001-d2': sheet },
    dispose: () => k.dispose(),
    update(x: number, t: number, reduced: boolean) {
      garden.root.visible = x < 920;
      garden.animate(reduced ? 0 : t);
      sheet.rotation.z = 0.23 + (reduced ? 0 : 0.109 * Math.sin(5 * t));
      rail.visible = Math.abs(x - 1280) < 920;
      const u = ease(x, 3450, 4160);
      post.visible = u > 0 && u < 1;
      bag.position.set(7 - 13 * u, reduced ? 0 : 0.22 * Math.sin(t * 4), 0);
      wings.forEach((wing, i) => (wing.rotation.z = reduced ? 0 : (i ? 1 : -1) * 0.31 * Math.sin(t * 13)));
      const drop = ease(u, 0.38, 0.88);
      memo.visible = u > 0.38;
      memo.position.set(2.06 - 2 * drop + (reduced ? 0 : 0.62 * Math.sin(drop * 10)), -0.23 - 5.13 * drop, 0.15);
      memo.rotation.z = reduced ? 0.51 : drop * 7;
    },
  };
}

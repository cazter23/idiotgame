import * as T from 'three';
import { CAMPAIGN_ORDER } from '../../sim/progression';
import { getLevel } from '../../sim/level';
import { Kit, group, contact, cream, gold, red, teal, ease, pulse } from './kit';
import { souvenirs } from './desk-souvenirs';
import { activity } from './title-activity';

export type DeskCue = 'paper' | 'stamp' | 'land' | 'bee' | 'snow' | 'lava' | 'chime';
const walnut = 0x813c26,
  jade = 0x269183;
function folder(k: Kit, parent: T.Group, title: string, subtitle: string) {
  const file = group(parent);
  k.box(file, 0xd47b2b, 0, 0, 0, 2.53, 1.19, 0.085);
  k.box(file, gold, -0.71, 0.595, 0, 1.02, 0.251, 0.083);
  k.box(file, cream, 0, 0.03, 0.058, 2.41, 1.095, 0.069);
  k.box(file, 0xffcd68, 0, -0.061, 0.11, 2.543, 1.024, 0.055);
  k.box(file, cream, 0, -0.04, 0.156, 2.27, 0.792, 0.039);
  k.text(file, title, 0, 0.166, 0.185, 1.739, 0.197, '#a54a2a');
  k.text(file, subtitle, 0, -0.146, 0.185, 2.054, 0.331, '#322138');
  k.ring(file, teal, 0.895, 0.388, 0.16, 0.057, 0.017).scale.y = 2.35;
  return file;
}
function delivery(k: Kit, parent: T.Group, index: number) {
  const root = group(parent);
  const closed = folder(k, root, 'HEAVEN HR   •   00' + (index + 1), getLevel(CAMPAIGN_ORDER[index])!.name);
  const next = CAMPAIGN_ORDER[index + 1];
  const open = folder(
    k,
    root,
    next ? 'NEXT ASSIGNMENT' : 'ALL CASES CLOSED',
    next ? getLevel(next)!.name : 'Permanent tenure',
  );
  const mark = group(closed, 0.32, -0.213, 0.21);
  mark.rotation.z = 0.19;
  k.box(mark, red, 0, 0, 0, 1.445, 0.474, 0.04);
  k.text(mark, 'CLOSED', 0, 0, 0.028, 1.35, 0.425);
  const stamp = group(closed, 0.32, -0.213, 0.269);
  k.box(stamp, walnut, 0, 0, 0, 1.55, 0.544, 0.174);
  k.oval(stamp, gold, 0, 0, 0.09, 0.589, 0.452, 0.11);
  k.oval(stamp, red, 0, 0, 0.274, 0.386, 0.382, 0.44);
  return (t: number) => {
    root.visible = t < 3;
    closed.position.x = (1 - ease(t, 0, 0.35)) * 5 - 4 * ease(t, 1.21, 1.71);
    closed.rotation.z = -0.078 + 0.084 * pulse(t, 0.44, 0.49, 0.51, 0.65);
    closed.visible = t < 1.72;
    mark.visible = t >= 0.48;
    stamp.visible = t > 0.27 && t < 0.78;
    stamp.position.y = -0.213 + 3 * (1 - pulse(t, 0.27, 0.49, 0.52, 0.78));
    open.position.set(5 * (1 - ease(t, 1.4, 1.98)), 2.37 * ease(t, 2.65, 3), 0.46);
    open.rotation.z = 0.056 + 0.16 * (1 - ease(t, 1.51, 2.16));
    open.visible = t >= 1.4;
  };
}

/** Camera-space shelf. Dimensions use the same viewport fractions as the accessible tray. */
export function guardianDesk(
  camera: T.Camera,
  stage: T.Group,
  sky: T.Group,
  clears: readonly string[],
  cue: (s: DeskCue) => void,
) {
  const k = new Kit(),
    root = group(camera, 0, 0, -4),
    surface = group(root);
  surface.rotation.x = 0.39;
  const slab = group(surface);
  k.box(slab, walnut, 0, -0.258, 0, 2, 0.4, 1.9, 0.082);
  k.box(slab, gold, 0, -0.137, 0, 2.01, 0.103, 1.92, 0.047);
  k.box(slab, cream, 0, -0.066, 0, 2.015, 0.132, 1.929, 0.058);
  for (const z of [-0.84, 0.828]) k.box(slab, 0xe6b05a, 0, 0.002, z, 2, 0.012, 0.027);
  const chapter = clears.reduce((max, id) => {
    const idx = CAMPAIGN_ORDER.indexOf(id);
    return idx >= 0 ? Math.max(max, idx + 1) : max;
  }, 0);
  const papers = group(surface);
  papers.rotation.y = -0.16;
  const folderCount = Math.min(6, Math.max(1, chapter + 1));
  for (let i = 0; i < folderCount; i++) {
    const file = group(papers, 0, i * 0.082, 0);
    file.rotation.y = 0.05 * i + (i >= 4 ? (i % 2 ? 0.09 : -0.07) : 0);
    k.box(file, 0xffb74a, 0, 0, 0, 1.64, 0.072, 1.13);
    k.box(file, cream, 0, 0.038, 0, 1.57, 0.032, 1.08);
    k.box(file, [red, teal, gold, jade, 0xd47b2b, red][i], 0.828, 0, (i % 4) * 0.22 - 0.34, 0.159, 0.061, 0.189);
  }
  const topY = (folderCount - 1) * 0.082 + 0.063;
  k.text(papers, 'HEAVEN HR', 0, topY, 0, 1.26, 0.32, '#a16b44').rotation.x = -Math.PI / 2;
  const stamp = group(papers, -0.63, topY - 0.002, -0.11);
  k.box(stamp, walnut, 0, 0.09, 0, 0.541, 0.18, 0.327);
  k.drum(stamp, gold, 0, 0.196, 0, 0.265, 0.05);
  k.oval(stamp, red, 0, 0.363, 0, 0.271, 0.417, 0.268);
  // Personal mug earned once the guardian has survived two+ mountains
  if (chapter >= 2) {
    const mug = group(papers, 1.18, 0, 0.24);
    mug.rotation.y = -0.25;
    k.drum(mug, cream, 0, 0.24, 0, 0.44, 0.48);
    k.drum(mug, 0x4b2a1c, 0, 0.46, 0, 0.36, 0.05);
    k.ring(mug, cream, 0.25, 0.24, 0, 0.14, 0.045);
    k.text(mug, 'MOST PATIENT', 0, 0.24, 0.235, 0.42, 0.14, '#7e3a2d');
    contact(mug, 0, 0, 0, 0.48, 0.48);
  }
  const pen = group(surface);
  pen.rotation.y = -0.21;
  k.drum(pen, teal, 0, 0.071, 0, 0.127, 1.65).rotation.z = Math.PI / 2;
  for (const x of [-0.72, 0.47, 0.73]) k.drum(pen, gold, x, 0.071, 0, 0.139, 0.056).rotation.z = Math.PI / 2;
  k.mesh(pen, gold, k.own(new T.ConeGeometry(0.066, 0.239, 12)), -0.94, 0.071, 0).rotation.z = Math.PI / 2;
  contact(pen, 0, 0, 0, 1.11, 0.154);
  const sweep: T.Mesh = k.oval(surface, gold, 0, 0.049, 0, 3, 0.052, 1.64);
  const glow = new T.MeshBasicMaterial({
    color: 0xffb527,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  k.release.push(() => glow.dispose());
  sweep.material = glow;
  const items = CAMPAIGN_ORDER.flatMap((id, i) => {
    if (!clears.includes(id)) return [];
    const anchor = group(surface),
      object = group(anchor);
    object.rotation.x = -0.27;
    const animate = souvenirs[i](k, object);
    animate(-1, 0);
    contact(anchor, 0, 0, 0, 0.782, 0.625);
    const star = k.text(anchor, '✦', 0.423, 1, 0.1, 0.386, 0.49, '#fffbc4');
    return [{ i, id, anchor, object, animate, star }];
  });
  const play = activity(k, stage, sky, chapter);
  const inbox = group(root, 0, 0, 1.2);
  let arrive: ReturnType<typeof delivery> | undefined;
  let arrival = 3,
    pending: readonly string[] = [],
    selected = -1,
    hover = -1,
    elapsed = 3;
  function settle() {
    arrival = 3;
    inbox.visible = false;
  }
  return {
    play,
    settle,
    resetToy() {
      selected = hover = -1;
      elapsed = 3;
    },
    welcome(ids: readonly string[]) {
      pending = ids;
      const latest = CAMPAIGN_ORDER.indexOf(ids[ids.length - 1]);
      if (latest < 0) return;
      arrival = 0;
      inbox.visible = true;
      arrive = delivery(k, inbox, latest);
      cue('paper');
    },
    inspect(index: number, activate: boolean) {
      hover = index;
      if (activate) {
        settle();
        selected = index;
        elapsed = 0;
        cue((['paper', 'bee', 'snow', 'lava', 'chime', 'paper'] as const)[index]);
      }
    },
    draw(w: number, h: number, clock: number, dt: number, reduced: boolean, dressing: boolean) {
      root.visible = !dressing;
      if (dressing || reduced) settle();
      if (dressing) return;
      const before = arrival;
      arrival = Math.min(3, arrival + dt);
      if (before < 0.48 && arrival >= 0.48) cue('stamp');
      if (before < 0.98 && arrival >= 0.98) cue('land');
      if (before < 1.4 && arrival >= 1.4) cue('paper');
      inbox.position.set(0.112 * w, 0.267 * h, 1.2);
      inbox.scale.setScalar(Math.min(w * 0.107, h * 0.163));
      arrive?.(arrival);
      surface.position.y = -0.423 * h;
      surface.scale.setScalar(h * 0.131);
      const width = w / surface.scale.x;
      slab.scale.x = width * 0.523;
      papers.position.set(width * (chapter >= 4 ? -0.458 : 0.398), 0, -0.056);
      pen.position.set(width * (chapter >= 3 ? -0.22 : 0.173), 0.007, 0.396);
      elapsed += dt;
      if (elapsed >= 2.85) selected = -1;
      const t = reduced ? 1.33 : elapsed;
      sweep.visible = selected === 4 && elapsed < 2.72 && !reduced;
      if (sweep.visible) {
        sweep.position.x = width * (ease(t, 0, 2.72) - 0.5);
        glow.opacity = 0.51 * pulse(t, 0, 0.51, 2.24, 2.72);
      }
      for (const { anchor, object, star, animate, i, id } of items) {
        const active = i === selected && elapsed < 2.85;
        const lift = active ? (reduced ? 1 : pulse(t, 0, 0.27, 2.5, 2.85)) : 0;
        const fresh = pending.includes(id);
        const drop = fresh ? 1 - ease(arrival, 0.7, 1) : 0;
        anchor.visible = drop < 1;
        const bounce = fresh ? 0.206 * Math.sin(Math.PI * ease(arrival, 1, 1.38)) : 0;
        const size = Math.min(1, width * 0.066);
        anchor.position.x = width * (0.019 + i * 0.086);
        anchor.scale.setScalar(size);
        object.scale.setScalar(1 + lift * (1.83 / size - 1) + (i === hover && !reduced ? 0.078 : 0));
        object.position.set(
          (lift * (width * (i < 3 ? 0.043 : 0.382) - anchor.position.x)) / size,
          drop * 3 + bounce + (1.72 * lift) / size,
          (1.31 * lift) / size,
        );
        star.visible = fresh && arrival > 0.92 && arrival < 1.52;
        star.scale.setScalar(0.62 * pulse(arrival, 0.92, 1.09, 1.15, 1.52));
        star.rotation.z = arrival * 3;
        if (active || i === 3 || selected === i || object.userData.wasActive)
          animate(active ? t : -1, reduced ? 0 : clock);
        object.userData.wasActive = active;
      }
      return arrival;
    },
    dispose() {
      play?.dispose();
      root.removeFromParent();
      k.dispose();
    },
  };
}

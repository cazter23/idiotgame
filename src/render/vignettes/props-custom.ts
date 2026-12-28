import * as THREE from 'three';
import { toon } from '../materials';
import type { DecorStyle } from '../models';
import type { PropBuildCtx } from './prop-ctx';

/** Field Architect-exclusive decorative props, built in the same crisp low-poly toon style as campaign vignettes. */
export function addCampfireRing(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const flat = { ...opts, castShadow: false };
  const stones = [0x7b7f88, 0x686d77, 0x8b8f97];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = ctx.part(
      new THREE.DodecahedronGeometry(0.17, 0),
      stones[i % stones.length],
      flat,
    );
    stone.scale.set(1.12, 0.72, 1.0);
    stone.position.set(Math.cos(a) * 0.54, 0.08, Math.sin(a) * 0.46);
    stone.rotation.y = a;
    g.add(stone);
  }
  const ash = ctx.part(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 10), 0x3b352f, flat);
  ash.position.y = 0.03;
  g.add(ash);

  const logA = ctx.part(new THREE.CylinderGeometry(0.085, 0.095, 0.86, 6), 0x6a4327, opts);
  logA.position.set(0, 0.18, 0);
  logA.rotation.set(Math.PI / 2 - 0.22, 0.55, 0.15);
  const logB = ctx.part(new THREE.CylinderGeometry(0.08, 0.09, 0.82, 6), 0x56351f, opts);
  logB.position.set(0, 0.19, 0);
  logB.rotation.set(Math.PI / 2 - 0.2, -0.72, -0.12);
  const logC = ctx.part(new THREE.CylinderGeometry(0.065, 0.075, 0.68, 5), 0x7a4d2c, opts);
  logC.position.set(0, 0.23, 0);
  logC.rotation.set(Math.PI / 2 + 0.15, 0.12, 0.85);
  g.add(logA, logB, logC);

  const ember = ctx.part(new THREE.DodecahedronGeometry(0.2, 0), 0xff7a22, {
    outline: false,
    emissive: 0xff4a00,
    castShadow: false,
  });
  ember.scale.set(1.15, 0.45, 1.0);
  ember.position.y = 0.18;
  const flameOuter = ctx.part(new THREE.ConeGeometry(0.26, 0.68, 6), 0xff7a22, {
    outline: style.outline ?? 0.012,
    ink: style.ink,
    emissive: 0xff4e00,
    castShadow: false,
  });
  flameOuter.position.set(0, 0.55, 0);
  const flameMid = ctx.part(new THREE.ConeGeometry(0.17, 0.48, 5), 0xffb238, {
    outline: false,
    emissive: 0xff7a00,
    castShadow: false,
  });
  flameMid.position.set(0.03, 0.5, 0.03);
  const flameCore = ctx.part(new THREE.ConeGeometry(0.1, 0.32, 5), 0xffe67a, {
    outline: false,
    emissive: 0xffc42e,
    castShadow: false,
  });
  flameCore.position.set(-0.02, 0.44, 0.05);
  g.add(ember, flameOuter, flameMid, flameCore);
  g.position.set(wx, wy - 0.03, wz);
  decor.add(g);
}

export function addTrailLantern(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const ironDark = 0x2f3440;
  const base = ctx.part(new THREE.CylinderGeometry(0.2, 0.26, 0.18, 8), 0x6d7078, opts);
  base.position.y = 0.09;
  const post = ctx.part(new THREE.CylinderGeometry(0.085, 0.13, 2.1, 7), 0x6f4c2e, opts);
  post.position.set(0, 1.08, 0);
  post.rotation.z = -0.055;
  const arm = ctx.part(new THREE.BoxGeometry(0.7, 0.1, 0.1), 0x5b3d24, opts);
  arm.position.set(0.23, 2.06, 0);
  arm.rotation.z = 0.06;
  const brace = ctx.part(new THREE.CylinderGeometry(0.035, 0.04, 0.48, 5), 0x5b3d24, { ...opts, castShadow: false });
  brace.position.set(0.15, 1.86, 0);
  brace.rotation.z = -0.72;
  const chain = ctx.part(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 5), ironDark, { ...opts, castShadow: false });
  chain.position.set(0.48, 1.86, 0);
  const cap = ctx.part(new THREE.ConeGeometry(0.2, 0.16, 6), ironDark, opts);
  cap.position.set(0.48, 1.71, 0);
  const housing = ctx.part(new THREE.CylinderGeometry(0.125, 0.155, 0.34, 6), ironDark, opts);
  housing.position.set(0.48, 1.46, 0);
  const glass = ctx.part(new THREE.CylinderGeometry(0.095, 0.115, 0.26, 6), 0xffe08a, {
    outline: false,
    emissive: 0xffa31a,
    castShadow: false,
  });
  glass.position.set(0.48, 1.46, 0);
  const bottom = ctx.part(new THREE.CylinderGeometry(0.17, 0.14, 0.07, 6), ironDark, { ...opts, castShadow: false });
  bottom.position.set(0.48, 1.26, 0);
  g.add(base, post, arm, brace, chain, cap, housing, glass, bottom);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addWaypost(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const base = ctx.part(new THREE.DodecahedronGeometry(0.26, 0), 0x8a8d92, { ...opts, castShadow: false });
  base.scale.set(1.3, 0.5, 1.0);
  base.position.y = 0.08;
  const post = ctx.part(new THREE.CylinderGeometry(0.085, 0.13, 2.2, 7), 0x7a5331, opts);
  post.position.y = 1.08;
  post.rotation.z = 0.045;
  g.add(base, post);

  const arrows: readonly [number, 1 | -1, number, number][] = [
    [1.76, 1, 0xa67444, 0.06],
    [1.38, -1, 0x8e613a, -0.04],
    [1.0, 1, 0xb2824e, 0.05],
  ];
  for (const [y, dir, color, tilt] of arrows) {
    const arrow = new THREE.Group();
    arrow.position.set(0, y, 0.02);
    arrow.rotation.z = tilt;
    const plank = ctx.part(new THREE.BoxGeometry(0.9, 0.26, 0.09), color, opts);
    plank.position.set(dir * 0.24, 0, 0);
    const tip = ctx.part(new THREE.ConeGeometry(0.165, 0.28, 4), color, opts);
    tip.position.set(dir * 0.81, 0, 0);
    tip.rotation.z = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    tip.scale.set(1, 1, 0.27);
    const nail = ctx.part(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), 0x40434a, {
      outline: false,
      castShadow: false,
    });
    nail.rotation.x = Math.PI / 2;
    nail.position.set(dir * 0.06, 0, 0.07);
    arrow.add(plank, tip, nail);
    g.add(arrow);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addIceStatue(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const base = ctx.part(new THREE.BoxGeometry(1.06, 0.26, 0.88), 0xeaf6ff, opts);
  base.position.y = 0.13;
  const step = ctx.part(new THREE.BoxGeometry(0.88, 0.18, 0.72), 0xd6eefc, opts);
  step.position.y = 0.35;
  const snow = ctx.part(new THREE.SphereGeometry(0.52, 8, 5), 0xf4fbff, {
    ...opts,
    castShadow: false,
  });
  snow.scale.set(1.18, 0.24, 0.95);
  snow.position.set(0, 0.47, 0.02);
  const plaque = ctx.part(new THREE.BoxGeometry(0.42, 0.12, 0.05), 0x9ad9ef, {
    outline: false,
    emissive: 0x1b6d86,
    castShadow: false,
  });
  plaque.position.set(0, 0.21, 0.455);
  g.add(base, step, snow, plaque);

  const statue = new THREE.Group();
  const iceMesh = (
    geo: THREE.BufferGeometry,
    color: number,
    opacity = 0.84,
    emissive = 0x1d7d9e,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(
      ctx.trackGeo(geo),
      toon(color, { transparent: true, opacity, emissive }),
    );
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  for (const side of [-1, 1]) {
    const leg = iceMesh(new THREE.CylinderGeometry(0.13, 0.16, 0.5, 5), 0x86dcf6);
    leg.position.set(side * 0.16, 0.25, 0);
    statue.add(leg);
  }
  const torso = iceMesh(new THREE.CylinderGeometry(0.26, 0.34, 0.68, 6), 0x9be9ff);
  torso.position.y = 0.8;
  const belt = iceMesh(new THREE.CylinderGeometry(0.345, 0.345, 0.09, 6), 0x6fd4f5, 0.78, 0x15617a);
  belt.position.y = 0.55;
  const head = iceMesh(new THREE.DodecahedronGeometry(0.3, 0), 0xbdf5ff);
  head.position.y = 1.36;
  const beanie = iceMesh(new THREE.ConeGeometry(0.31, 0.28, 6), 0x72cde8);
  beanie.position.y = 1.68;
  beanie.rotation.z = -0.08;
  const brim = iceMesh(new THREE.CylinderGeometry(0.32, 0.33, 0.08, 6), 0x5ab9da);
  brim.position.y = 1.58;
  const pom = iceMesh(new THREE.SphereGeometry(0.085, 6, 5), 0xd9f9ff, 0.9, 0x2a92b0);
  pom.position.set(-0.03, 1.86, 0);
  statue.add(torso, belt, head, beanie, brim, pom);

  const armWave = iceMesh(new THREE.CylinderGeometry(0.085, 0.105, 0.58, 5), 0x8fe4fb);
  armWave.position.set(0.48, 1.16, 0);
  armWave.rotation.z = -0.86;
  const hand = iceMesh(new THREE.SphereGeometry(0.12, 7, 5), 0xc8f7ff);
  hand.position.set(0.72, 1.46, 0);
  const armDown = iceMesh(new THREE.CylinderGeometry(0.085, 0.1, 0.52, 5), 0x8fe4fb);
  armDown.position.set(-0.38, 0.8, 0);
  armDown.rotation.z = 0.28;
  statue.add(armWave, hand, armDown);

  statue.position.y = 0.43;
  statue.rotation.y = -0.12;
  g.add(statue);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addSkiPylon(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const steel = 0x6f7b8a;
  const foot = ctx.part(new THREE.BoxGeometry(0.5, 0.18, 0.5), 0x4e5864, opts);
  foot.position.y = 0.09;
  const footCap = ctx.part(new THREE.BoxGeometry(0.36, 0.12, 0.36), steel, opts);
  footCap.position.y = 0.23;
  g.add(foot, footCap);

  for (let i = 0; i < 5; i++) {
    const bottomR = 0.23 - i * 0.016;
    const topR = 0.214 - i * 0.016;
    const seg = ctx.part(
      new THREE.CylinderGeometry(topR, bottomR, 0.6, 7),
      i % 2 === 0 ? 0xd84339 : 0xf4f7fa,
      opts,
    );
    seg.position.y = 0.58 + i * 0.6;
    g.add(seg);
  }
  const crossbar = ctx.part(new THREE.BoxGeometry(1.82, 0.13, 0.14), steel, opts);
  crossbar.position.set(0, 2.82, 0);
  g.add(crossbar);
  for (const side of [-1, 1]) {
    const brace = ctx.part(new THREE.BoxGeometry(0.78, 0.07, 0.08), steel, { ...opts, castShadow: false });
    brace.position.set(side * 0.46, 2.52, 0);
    brace.rotation.z = side * 0.62;
    const pulley = ctx.part(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 10), 0x39414d, opts);
    pulley.position.set(side * 0.84, 2.82, 0.02);
    pulley.rotation.x = Math.PI / 2;
    g.add(brace, pulley);
  }

  const chairX = 0.84;
  const cable = ctx.part(new THREE.CylinderGeometry(0.02, 0.02, 0.66, 5), 0x2f3540, {
    ...opts,
    castShadow: false,
  });
  cable.position.set(chairX, 2.45, 0);
  const hanger = ctx.part(new THREE.BoxGeometry(0.46, 0.07, 0.07), 0x4e5864, opts);
  hanger.position.set(chairX, 2.1, 0);
  const seat = ctx.part(new THREE.BoxGeometry(0.56, 0.1, 0.34), 0x39414d, opts);
  seat.position.set(chairX, 1.92, 0.03);
  const back = ctx.part(new THREE.BoxGeometry(0.56, 0.36, 0.09), 0x39414d, opts);
  back.position.set(chairX, 2.08, -0.12);
  back.rotation.x = -0.12;
  const stripe = ctx.part(new THREE.BoxGeometry(0.5, 0.08, 0.04), 0xd84339, {
    ...opts,
    castShadow: false,
  });
  stripe.position.set(chairX, 2.13, -0.18);
  stripe.rotation.x = -0.12;
  g.add(cable, hanger, seat, back, stripe);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addTikiTorch(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const stone = ctx.part(new THREE.DodecahedronGeometry(0.26, 0), 0x6d6a62, { ...opts, castShadow: false });
  stone.scale.set(1.2, 0.42, 1.0);
  stone.position.y = 0.06;
  g.add(stone);

  for (let i = 0; i < 4; i++) {
    const seg = ctx.part(
      new THREE.CylinderGeometry(0.105, 0.115, 0.56, 6),
      i % 2 === 0 ? 0xb0a65a : 0x9c9448,
      opts,
    );
    seg.position.y = 0.4 + i * 0.56;
    g.add(seg);
    const ring = ctx.part(new THREE.CylinderGeometry(0.13, 0.13, 0.055, 6), 0x625a2b, {
      ...opts,
      castShadow: false,
    });
    ring.position.y = 0.68 + i * 0.56;
    g.add(ring);
  }

  // Carved tiki mask details on the upper bamboo segment.
  const brow = ctx.part(new THREE.BoxGeometry(0.23, 0.055, 0.06), 0x5b3b22, { ...opts, castShadow: false });
  brow.position.set(0, 1.68, 0.11);
  for (const side of [-1, 1]) {
    const eye = ctx.part(new THREE.SphereGeometry(0.035, 6, 5), 0xffd24a, {
      outline: false,
      emissive: 0xff8c1a,
      castShadow: false,
    });
    eye.position.set(side * 0.075, 1.6, 0.12);
    g.add(eye);
  }
  const mouth = ctx.part(new THREE.BoxGeometry(0.19, 0.07, 0.05), 0x3b2214, { ...opts, castShadow: false });
  mouth.position.set(0, 1.48, 0.11);
  g.add(brow, mouth);

  const bowl = ctx.part(new THREE.CylinderGeometry(0.25, 0.16, 0.28, 7), 0x5a3820, opts);
  bowl.position.y = 2.62;
  const rim = ctx.part(new THREE.CylinderGeometry(0.28, 0.25, 0.075, 7), 0x744a2b, opts);
  rim.position.y = 2.78;
  const coals = ctx.part(new THREE.DodecahedronGeometry(0.18, 0), 0xff7a1a, {
    outline: false,
    emissive: 0xff4a00,
    castShadow: false,
  });
  coals.scale.set(1.15, 0.42, 1.0);
  coals.position.y = 2.82;
  const flameOuter = ctx.part(new THREE.ConeGeometry(0.23, 0.62, 6), 0xff7a22, {
    outline: style.outline ?? 0.012,
    ink: style.ink,
    emissive: 0xff4e00,
    castShadow: false,
  });
  flameOuter.position.set(0, 3.12, 0);
  const flameMid = ctx.part(new THREE.ConeGeometry(0.15, 0.44, 5), 0xffb238, {
    outline: false,
    emissive: 0xff7a00,
    castShadow: false,
  });
  flameMid.position.set(0.03, 3.08, 0.02);
  const flameCore = ctx.part(new THREE.ConeGeometry(0.085, 0.28, 5), 0xffe67a, {
    outline: false,
    emissive: 0xffc42e,
    castShadow: false,
  });
  flameCore.position.set(-0.02, 3.02, 0.04);
  g.add(bowl, rim, coals, flameOuter, flameMid, flameCore);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addGlowShrooms(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: style.castShadow ?? true };
  const specs: readonly [number, number, number, number, number, number, number][] = [
    [-0.36, -0.06, 0.52, 0.3, 0x66ece6, 0x0b6e78, 0xc7f4ef],
    [0.02, 0.04, 0.96, 0.39, 0xbe8cff, 0x4d259e, 0xdcd1f4],
    [0.42, 0.16, 0.42, 0.24, 0x5ce4e0, 0x0a6670, 0xbdeee9],
  ];
  for (const [x, z, h, r, capColor, emissive, stemColor] of specs) {
    const stem = ctx.part(new THREE.CylinderGeometry(0.06, 0.1, h, 6), stemColor, opts);
    stem.position.set(x, h * 0.5, z);
    const cap = ctx.part(
      new THREE.SphereGeometry(r, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2),
      capColor,
      { ...opts, emissive, castShadow: false },
    );
    cap.scale.set(1.0, 0.72, 1.0);
    cap.position.set(x, h, z);
    const spotA = ctx.part(new THREE.SphereGeometry(r * 0.18, 6, 5), 0xf2ffff, {
      outline: false,
      emissive: 0x62e0e4,
      castShadow: false,
    });
    spotA.scale.set(1.0, 0.45, 1.0);
    spotA.position.set(x - r * 0.3, h + r * 0.6, z + r * 0.18);
    const spotB = ctx.part(new THREE.SphereGeometry(r * 0.13, 6, 5), 0xf2ffff, {
      outline: false,
      emissive: 0x62e0e4,
      castShadow: false,
    });
    spotB.scale.set(1.0, 0.45, 1.0);
    spotB.position.set(x + r * 0.34, h + r * 0.52, z + r * 0.12);
    g.add(stem, cap, spotA, spotB);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addSaguaro(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const green = 0x3e8f58;
  const greenDark = 0x32784a;
  const base = ctx.part(new THREE.DodecahedronGeometry(0.34, 0), 0xb69363, { ...opts, castShadow: false });
  base.scale.set(1.1, 0.38, 0.9);
  base.position.y = 0.05;
  const trunk = ctx.part(new THREE.CylinderGeometry(0.2, 0.26, 2.24, 8), green, opts);
  trunk.position.y = 1.12;
  g.add(base, trunk);

  for (const [x, y, h, d] of [
    [-0.46, 1.66, 0.76, 3.2],
    [0.43, 1.46, 0.68, -3.2],
    [-0.38, 1.05, 0.45, 4.1],
  ] as const) {
    const armX = x < 0 ? -0.33 : 0.33;
    const connector = ctx.part(
      new THREE.CylinderGeometry(0.11, 0.125, 0.36, 6),
      green,
      opts,
    );
    connector.position.set(armX, y, 0);
    connector.rotation.z = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    const elbow = ctx.part(new THREE.SphereGeometry(0.14, 7, 5), green, opts);
    elbow.position.set(x, y, 0);
    const upright = ctx.part(new THREE.CylinderGeometry(0.105, 0.125, h, 6), green, opts);
    upright.position.set(x, y + h * 0.5 - 0.02, 0);
    upright.rotation.z = d * 0.008;
    // Soft rib stripe on the front of each arm.
    const rib = ctx.part(new THREE.BoxGeometry(0.04, h * 0.72, 0.04), greenDark, {
      outline: false,
      castShadow: false,
    });
    rib.position.set(x, y + h * 0.5, 0.115);
    g.add(connector, elbow, upright, rib);
  }

  const ribA = ctx.part(new THREE.BoxGeometry(0.045, 1.85, 0.045), greenDark, {
    outline: false,
    castShadow: false,
  });
  ribA.position.set(-0.09, 1.14, 0.19);
  const ribB = ctx.part(new THREE.BoxGeometry(0.045, 1.85, 0.045), greenDark, {
    outline: false,
    castShadow: false,
  });
  ribB.position.set(0.09, 1.14, 0.19);
  g.add(ribA, ribB);

  // Tiny pink crown blossom.
  const center = ctx.part(new THREE.SphereGeometry(0.075, 6, 5), 0xffd24a, {
    outline: false,
    emissive: 0x8a5a00,
    castShadow: false,
  });
  center.position.set(0, 2.33, 0);
  g.add(center);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = ctx.part(new THREE.SphereGeometry(0.075, 6, 4), 0xff7aa8, {
      outline: false,
      emissive: 0x8a2548,
      castShadow: false,
    });
    petal.scale.set(1.0, 0.55, 1.4);
    petal.position.set(Math.cos(a) * 0.13, 2.31, Math.sin(a) * 0.13);
    petal.rotation.y = -a;
    g.add(petal);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addSundial(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const base = ctx.part(new THREE.BoxGeometry(1.02, 0.24, 0.88), 0xc9965e, opts);
  base.position.y = 0.12;
  const mid = ctx.part(new THREE.BoxGeometry(0.78, 0.22, 0.68), 0xd6a467, opts);
  mid.position.y = 0.35;
  const pedestal = ctx.part(new THREE.CylinderGeometry(0.26, 0.36, 0.62, 8), 0xc08a52, opts);
  pedestal.position.y = 0.76;
  const collar = ctx.part(new THREE.CylinderGeometry(0.34, 0.3, 0.12, 8), 0xb47e48, opts);
  collar.position.y = 1.1;
  const dial = ctx.part(new THREE.CylinderGeometry(0.7, 0.76, 0.15, 12), 0xd9ab70, opts);
  dial.position.y = 1.23;
  const face = ctx.part(new THREE.CylinderGeometry(0.61, 0.61, 0.045, 12), 0xe4b982, {
    ...opts,
    castShadow: false,
  });
  face.position.y = 1.32;
  g.add(base, mid, pedestal, collar, dial, face);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tick = ctx.part(new THREE.BoxGeometry(0.055, 0.025, 0.14), 0x9b7345, {
      outline: false,
      castShadow: false,
    });
    tick.position.set(Math.cos(a) * 0.48, 1.35, Math.sin(a) * 0.48);
    tick.rotation.y = -a;
    g.add(tick);
  }
  const brassRing = ctx.part(new THREE.TorusGeometry(0.53, 0.035, 5, 16), 0xe8b93b, {
    outline: false,
    emissive: 0x5c3c08,
    castShadow: false,
  });
  brassRing.rotation.x = Math.PI / 2;
  brassRing.position.y = 1.36;
  const gnomon = ctx.part(new THREE.BoxGeometry(0.075, 0.74, 0.4), 0xe8b93b, {
    outline: style.outline ?? 0.012,
    ink: style.ink,
    emissive: 0x5c3c08,
    castShadow: true,
  });
  gnomon.position.set(0.04, 1.66, 0);
  gnomon.rotation.z = -0.28;
  const tip = ctx.part(new THREE.SphereGeometry(0.055, 6, 5), 0xffe27a, {
    outline: false,
    emissive: 0x8a5a00,
    castShadow: false,
  });
  tip.position.set(0.14, 2.01, 0);
  g.add(brassRing, gnomon, tip);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addNeonGate(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const dark = 0x221d3a;
  const cyan = 0x37f4ff;
  const magenta = 0xff4bd4;
  const glowOpts = (emissive: number): { outline: false; emissive: number; castShadow: false } => ({
    outline: false,
    emissive,
    castShadow: false,
  });

  for (const side of [-1, 1]) {
    const foot = ctx.part(new THREE.BoxGeometry(0.44, 0.16, 0.5), 0x171428, opts);
    foot.position.set(side * 1.05, 0.08, 0);
    const pillar = ctx.part(new THREE.BoxGeometry(0.28, 2.66, 0.34), dark, opts);
    pillar.position.set(side * 1.05, 1.42, 0);
    const strip = ctx.part(
      new THREE.BoxGeometry(0.09, 2.26, 0.06),
      side < 0 ? cyan : magenta,
      glowOpts(side < 0 ? 0x00b4d8 : 0xb2149e),
    );
    strip.position.set(side * 1.05, 1.44, 0.19);
    const footGlow = ctx.part(
      new THREE.BoxGeometry(0.32, 0.065, 0.06),
      side < 0 ? cyan : magenta,
      glowOpts(side < 0 ? 0x00b4d8 : 0xb2149e),
    );
    footGlow.position.set(side * 1.05, 0.09, 0.26);
    g.add(foot, pillar, strip, footGlow);
  }
  const beam = ctx.part(new THREE.BoxGeometry(2.5, 0.3, 0.36), dark, opts);
  beam.position.set(0, 2.84, 0);
  const beamCyan = ctx.part(new THREE.BoxGeometry(1.02, 0.09, 0.06), cyan, glowOpts(0x00b4d8));
  beamCyan.position.set(-0.53, 2.84, 0.2);
  const beamMagenta = ctx.part(new THREE.BoxGeometry(1.02, 0.09, 0.06), magenta, glowOpts(0xb2149e));
  beamMagenta.position.set(0.53, 2.84, 0.2);
  const cornerL = ctx.part(new THREE.BoxGeometry(0.16, 0.16, 0.42), cyan, glowOpts(0x00b4d8));
  cornerL.position.set(-1.05, 2.84, 0);
  const cornerR = ctx.part(new THREE.BoxGeometry(0.16, 0.16, 0.42), magenta, glowOpts(0xb2149e));
  cornerR.position.set(1.05, 2.84, 0);
  const crown = ctx.part(new THREE.BoxGeometry(0.38, 0.14, 0.42), dark, opts);
  crown.position.set(0, 3.06, 0);
  const crownGlow = ctx.part(new THREE.BoxGeometry(0.24, 0.08, 0.16), 0xfff27a, glowOpts(0xffb830));
  crownGlow.position.set(0, 3.06, 0.22);
  g.add(beam, beamCyan, beamMagenta, cornerL, cornerR, crown, crownGlow);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addCrystalCluster(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const rock = ctx.part(new THREE.DodecahedronGeometry(0.52, 0), 0x37324a, opts);
  rock.scale.set(1.28, 0.52, 1.0);
  rock.position.y = 0.15;
  g.add(rock);

  const shards: readonly [number, number, number, number, number, number, number, number][] = [
    [0.0, 0.0, 1.55, 0.35, 0.04, -0.05, 0xb07dff, 0x4a1fa8],
    [-0.43, 0.12, 1.08, 0.24, 0.34, 0.08, 0x5ce6ff, 0x0d7b9e],
    [0.4, -0.05, 1.22, 0.26, -0.3, -0.06, 0x9a6cff, 0x3e1b92],
    [0.18, 0.28, 0.82, 0.2, -0.12, -0.34, 0x7fe8ff, 0x127f9f],
    [-0.22, -0.2, 0.72, 0.18, 0.18, 0.3, 0xc9a3ff, 0x5c2cb8],
  ];
  for (const [x, z, h, r, tiltZ, tiltX, color, emissive] of shards) {
    const shard = ctx.part(new THREE.ConeGeometry(r, h, 5), color, {
      outline: style.outline ?? 0.012,
      ink: style.ink,
      emissive,
      castShadow: true,
    });
    shard.position.set(x, 0.22 + h * 0.44, z);
    shard.rotation.set(tiltX, x * 2.2, tiltZ);
    g.add(shard);
  }
  const chipA = ctx.part(new THREE.ConeGeometry(0.13, 0.42, 4), 0xdab8ff, {
    outline: false,
    emissive: 0x6d38d6,
    castShadow: false,
  });
  chipA.position.set(-0.58, 0.32, 0.24);
  chipA.rotation.z = 0.55;
  const chipB = ctx.part(new THREE.ConeGeometry(0.11, 0.36, 4), 0x9df0ff, {
    outline: false,
    emissive: 0x1c9ab8,
    castShadow: false,
  });
  chipB.position.set(0.6, 0.28, 0.2);
  chipB.rotation.z = -0.52;
  g.add(chipA, chipB);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addRadarDish(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const steel = 0x596170;
  const legs: readonly [number, number, number, number][] = [
    [-0.32, 0.18, -0.38, 0],
    [0.32, 0.18, 0.38, 0],
    [0, -0.38, 0, 0.38],
  ];
  for (const [lx, lz, rz, rx] of legs) {
    const leg = ctx.part(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 6), steel, opts);
    leg.position.set(lx, 0.46, lz);
    leg.rotation.set(rx, 0, rz);
    g.add(leg);
  }
  const plinth = ctx.part(new THREE.CylinderGeometry(0.2, 0.27, 0.28, 8), 0x7b8494, opts);
  plinth.position.y = 0.98;
  const collar = ctx.part(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 8), 0x3f4653, opts);
  collar.position.y = 1.16;
  g.add(plinth, collar);

  const dishGroup = new THREE.Group();
  dishGroup.position.set(0.04, 1.56, 0);
  dishGroup.rotation.z = -0.62;
  dishGroup.rotation.x = 0.14;
  const dish = ctx.part(
    new THREE.CylinderGeometry(0.68, 0.2, 0.3, 10, 1, true),
    0xf4f7fb,
    { ...opts, side: THREE.DoubleSide },
  );
  dish.position.y = 0.18;
  const dishInner = ctx.part(
    new THREE.ConeGeometry(0.54, 0.2, 10, 1, true),
    0xd9e4ee,
    { outline: false, side: THREE.DoubleSide, castShadow: false },
  );
  dishInner.position.y = 0.25;
  dishInner.rotation.x = Math.PI;
  const rim = ctx.part(new THREE.TorusGeometry(0.68, 0.055, 6, 18), 0xf2c952, {
    outline: style.outline ?? 0.012,
    ink: style.ink,
    emissive: 0x5c3c08,
  });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.33;
  const stem = ctx.part(new THREE.CylinderGeometry(0.03, 0.035, 0.62, 5), 0x7b8494, opts);
  stem.position.y = 0.24;
  const feed = ctx.part(new THREE.SphereGeometry(0.1, 7, 5), 0xffe47a, {
    outline: false,
    emissive: 0x8a5a00,
    castShadow: false,
  });
  feed.position.y = 0.57;
  const strutA = ctx.part(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 4), 0x596170, {
    outline: false,
    castShadow: false,
  });
  strutA.position.set(-0.18, 0.33, 0);
  strutA.rotation.z = -0.58;
  const strutB = ctx.part(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 4), 0x596170, {
    outline: false,
    castShadow: false,
  });
  strutB.position.set(0.18, 0.33, 0);
  strutB.rotation.z = 0.58;
  dishGroup.add(dish, dishInner, rim, stem, feed, strutA, strutB);
  g.add(dishGroup);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addStreetLamp(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const iron = 0x272b36;
  const base = ctx.part(new THREE.CylinderGeometry(0.18, 0.27, 0.28, 8), iron, opts);
  base.position.y = 0.14;
  const baseRing = ctx.part(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 8), 0x353b48, opts);
  baseRing.position.y = 0.35;
  const post = ctx.part(new THREE.CylinderGeometry(0.065, 0.095, 2.2, 8), iron, opts);
  post.position.y = 1.45;
  const collar = ctx.part(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), 0x353b48, opts);
  collar.position.y = 2.48;
  g.add(base, baseRing, post, collar);

  // Gooseneck arch rising out of the post top (0, 2.53) and curving over to (0.45, 2.98).
  const arm = ctx.part(new THREE.TorusGeometry(0.45, 0.055, 6, 12, Math.PI / 2), iron, opts);
  arm.position.set(0.45, 2.53, 0);
  arm.rotation.z = Math.PI / 2;
  const hanger = ctx.part(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 5), iron, { ...opts, castShadow: false });
  hanger.position.set(0.45, 2.91, 0);
  const cap = ctx.part(new THREE.ConeGeometry(0.23, 0.18, 8), iron, opts);
  cap.position.set(0.45, 2.82, 0);
  const globe = ctx.part(new THREE.SphereGeometry(0.2, 10, 8), 0xffe08a, {
    outline: style.outline ?? 0.012,
    ink: style.ink,
    emissive: 0xffae2e,
    castShadow: false,
  });
  globe.position.set(0.45, 2.62, 0);
  const finial = ctx.part(new THREE.ConeGeometry(0.095, 0.16, 6), iron, {
    ...opts,
    castShadow: false,
  });
  finial.position.set(0.45, 2.38, 0);
  finial.rotation.x = Math.PI;
  g.add(arm, hanger, cap, globe, finial);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

export function addTrophyPlinth(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.014, ink: style.ink, castShadow: style.castShadow ?? true };
  const gold = 0xf6c744;
  const goldGlow = { outline: style.outline ?? 0.012, ink: style.ink, emissive: 0x5c3e08, castShadow: true };

  const base = ctx.part(new THREE.BoxGeometry(0.98, 0.22, 0.88), 0xe8e4da, opts);
  base.position.y = 0.11;
  const column = ctx.part(new THREE.BoxGeometry(0.8, 0.5, 0.72), 0xf2eee5, opts);
  column.position.y = 0.47;
  const top = ctx.part(new THREE.BoxGeometry(0.92, 0.14, 0.82), 0xdfd9cd, opts);
  top.position.y = 0.79;
  const veinA = ctx.part(new THREE.BoxGeometry(0.52, 0.055, 0.03), 0xc7c1b5, {
    outline: false,
    castShadow: false,
  });
  veinA.position.set(0.02, 0.55, 0.37);
  veinA.rotation.z = 0.16;
  const veinB = ctx.part(new THREE.BoxGeometry(0.38, 0.045, 0.03), 0xc7c1b5, {
    outline: false,
    castShadow: false,
  });
  veinB.position.set(-0.08, 0.37, 0.37);
  veinB.rotation.z = -0.22;
  const plaque = ctx.part(new THREE.BoxGeometry(0.44, 0.16, 0.04), 0xd8a846, {
    outline: false,
    emissive: 0x3f2a06,
    castShadow: false,
  });
  plaque.position.set(0, 0.46, 0.39);
  g.add(base, column, top, veinA, veinB, plaque);

  const foot = ctx.part(new THREE.CylinderGeometry(0.24, 0.3, 0.13, 8), gold, goldGlow);
  foot.position.y = 0.93;
  const stem = ctx.part(new THREE.CylinderGeometry(0.075, 0.1, 0.28, 8), gold, goldGlow);
  stem.position.y = 1.12;
  const collar = ctx.part(new THREE.CylinderGeometry(0.14, 0.1, 0.08, 8), 0xffe27a, goldGlow);
  collar.position.y = 1.28;
  const cup = ctx.part(new THREE.CylinderGeometry(0.43, 0.24, 0.54, 10), gold, goldGlow);
  cup.position.y = 1.58;
  const rim = ctx.part(new THREE.TorusGeometry(0.43, 0.045, 6, 16), gold, {
    ...goldGlow,
    emissive: 0x6b4708,
  });
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.85;
  const inner = ctx.part(new THREE.CylinderGeometry(0.36, 0.3, 0.06, 10), 0x6f4d0e, {
    outline: false,
    castShadow: false,
  });
  inner.position.y = 1.86;
  const handleL = ctx.part(new THREE.TorusGeometry(0.16, 0.042, 5, 10), gold, goldGlow);
  handleL.position.set(-0.48, 1.62, 0);
  handleL.scale.set(0.75, 1.0, 1.0);
  handleL.rotation.z = 0.18;
  const handleR = ctx.part(new THREE.TorusGeometry(0.16, 0.042, 5, 10), gold, goldGlow);
  handleR.position.set(0.48, 1.62, 0);
  handleR.scale.set(0.75, 1.0, 1.0);
  handleR.rotation.z = -0.18;
  const emblem = ctx.part(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 5), 0xffe98a, {
    outline: false,
    emissive: 0x8a5c08,
    castShadow: false,
  });
  emblem.position.set(0, 1.58, 0.36);
  emblem.rotation.x = Math.PI / 2;
  g.add(foot, stem, collar, cup, rim, inner, handleL, handleR, emblem);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

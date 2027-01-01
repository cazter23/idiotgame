import * as THREE from 'three';
import { toon, toonCraft } from '../materials';
import { cloth, geo, mesh, thin } from './shared';

export function makeExplorerHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.105, -0.015);
  crown.rotation.x = -0.1;
  hat.add(crown);
  // Wide domed safari pith brim sits clear of the eyebrows.
  const brim = cloth(geo('explorer-pith-brim', () => {
    const g = new THREE.CylinderGeometry(0.36, 0.39, 0.04, 20);
    g.scale(1, 1, 0.92);
    return g;
  }), 0xe2d2a8);
  brim.position.y = 0.012;
  thin(brim);
  crown.add(brim);
  const dome = cloth(
    geo('explorer-pith-dome', () => new THREE.SphereGeometry(0.265, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    0xe2d2a8,
  );
  dome.position.y = 0.03;
  thin(dome);
  crown.add(dome);
  const band = thin(new THREE.Mesh(
    geo('explorer-pith-band', () => new THREE.CylinderGeometry(0.272, 0.278, 0.062, 18, 1, true)),
    toon(0x4f5e34),
  ));
  band.position.y = 0.058;
  crown.add(band);
  const badge = thin(new THREE.Mesh(
    geo('explorer-pith-badge', () => new THREE.CylinderGeometry(0.04, 0.04, 0.018, 12)),
    toon(0xffd966, { emissive: 0x6b4100 }),
  ));
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0, 0.085, 0.272);
  crown.add(badge);
  // Glowing brass headlamp perched above the brow line so eyes & brows stay readable.
  const lampHousing = mesh(
    geo('explorer-headlamp-housing', () => new THREE.CylinderGeometry(0.072, 0.062, 0.06, 12)),
    0x4a4d36,
    0.012,
  );
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.152, 0.245);
  crown.add(lampHousing);
  const lampLens = thin(new THREE.Mesh(
    geo('explorer-headlamp-lens', () => new THREE.CircleGeometry(0.052, 12)),
    toon(0xffd966, { emissive: 0xffb830 }),
  ));
  lampLens.position.set(0, 0.152, 0.279);
  crown.add(lampLens);
  const lampRing = thin(new THREE.Mesh(
    geo('explorer-headlamp-ring', () => new THREE.TorusGeometry(0.058, 0.012, 5, 14)),
    toon(0xc9982f, { emissive: 0x4a2f00 }),
  ));
  lampRing.position.set(0, 0.152, 0.281);
  crown.add(lampRing);
  return hat;
}

export function makeTikiHat(): THREE.Group {
  const hat = new THREE.Group();
  // Festival headband wraps around the forehead above the brows.
  const band = thin(new THREE.Mesh(
    geo('tiki-headband-band', () => new THREE.CylinderGeometry(0.262, 0.27, 0.055, 18, 1, true)),
    toon(0x8c5630),
  ));
  band.position.y = 0.13;
  hat.add(band);
  // Miniature carved tiki mask perched high on the forehead (eyes & brows stay fully visible).
  const mask = mesh(geo('tiki-mask-front', () => new THREE.BoxGeometry(0.17, 0.135, 0.05)), 0x8c5630, 0.014);
  mask.position.set(0, 0.192, 0.242);
  hat.add(mask);
  const maskBrow = thin(new THREE.Mesh(
    geo('tiki-mask-brow', () => new THREE.BoxGeometry(0.15, 0.028, 0.016)),
    toon(0x45d6c2, { emissive: 0x0b514a }),
  ));
  maskBrow.position.set(0, 0.232, 0.266);
  hat.add(maskBrow);
  for (const x of [-0.043, 0.043]) {
    const eye = thin(new THREE.Mesh(
      geo('tiki-mask-eye', () => new THREE.BoxGeometry(0.036, 0.026, 0.016)),
      toon(0xffd24a, { emissive: 0x6b4100 }),
    ));
    eye.position.set(x, 0.198, 0.268);
    hat.add(eye);
    const stripe = thin(new THREE.Mesh(
      geo('tiki-mask-cheek-stripe', () => new THREE.BoxGeometry(0.02, 0.044, 0.012)),
      toon(0x45d6c2, { emissive: 0x0b514a }),
    ));
    stripe.position.set(x * 1.55, 0.168, 0.264);
    hat.add(stripe);
  }
  const mouth = thin(new THREE.Mesh(
    geo('tiki-mask-mouth', () => new THREE.BoxGeometry(0.096, 0.032, 0.016)),
    toon(0x3a2113),
  ));
  mouth.position.set(0, 0.158, 0.266);
  hat.add(mouth);
  const teeth = thin(new THREE.Mesh(
    geo('tiki-mask-teeth', () => new THREE.BoxGeometry(0.072, 0.012, 0.012)),
    toon(0xfff8e0),
  ));
  teeth.position.set(0, 0.158, 0.272);
  hat.add(teeth);
  const hibiscus = new THREE.Group();
  const petalGeo = geo('tiki-hibiscus-petal', () => new THREE.SphereGeometry(0.034, 8, 6));
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const petal = thin(new THREE.Mesh(petalGeo, toon(0xff6fa1, { emissive: 0x4a1024 })));
    petal.position.set(Math.sin(a) * 0.042, Math.cos(a) * 0.042, 0);
    petal.scale.set(0.8, 1.25, 0.32);
    petal.rotation.z = -a;
    hibiscus.add(petal);
  }
  const flowerCenter = thin(new THREE.Mesh(
    geo('tiki-hibiscus-center', () => new THREE.SphereGeometry(0.02, 8, 6)),
    toon(0xffd24a, { emissive: 0x6b4100 }),
  ));
  flowerCenter.position.z = 0.014;
  flowerCenter.scale.z = 0.6;
  hibiscus.add(flowerCenter);
  hibiscus.position.set(-0.145, 0.168, 0.21);
  hibiscus.rotation.z = 0.25;
  hat.add(hibiscus);
  // 3 upright emerald palm feathers fanning from the crown.
  const featherGeo = geo('tiki-palm-feather', () => new THREE.ConeGeometry(0.038, 0.2, 5));
  for (const [x, rot, scale] of [[-0.07, 0.34, 0.92], [0, 0, 1.08], [0.07, -0.34, 0.92]] as const) {
    const feather = thin(new THREE.Mesh(featherGeo, toon(0x2ea85e, { emissive: 0x0b3f24 })));
    feather.position.set(x, 0.305, 0.06);
    feather.rotation.z = rot;
    feather.scale.set(scale, scale, scale * 0.7);
    hat.add(feather);
    const featherTip = thin(new THREE.Mesh(featherGeo, toon(0x45d6c2, { emissive: 0x0b4f48 })));
    featherTip.position.set(x + Math.sin(-rot) * 0.055, 0.375, 0.06);
    featherTip.rotation.z = rot;
    featherTip.scale.set(scale * 0.48, scale * 0.48, scale * 0.38);
    hat.add(featherTip);
  }
  return hat;
}

export function makeNomadHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.10, -0.02);
  crown.rotation.x = -0.1;
  hat.add(crown);
  const hood = cloth(
    geo('nomad-hood-dome', () => new THREE.SphereGeometry(0.285, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    0xe8d3a4,
    { side: THREE.DoubleSide },
  );
  thin(hood);
  crown.add(hood);
  const band = thin(new THREE.Mesh(
    geo('nomad-hood-band', () => new THREE.CylinderGeometry(0.272, 0.289, 0.052, 18, 1, true)),
    toonCraft(0x2b9c98, 'cloth', { side: THREE.DoubleSide }),
  ));
  band.position.y = 0.018;
  crown.add(band);
  // Sand-gold agal cord cinching the keffiyeh crown, with a tiny teal tassel.
  const cord = mesh(geo('nomad-agal-ring', () => new THREE.TorusGeometry(0.25, 0.022, 6, 18)), 0xe8c56d, 0.012);
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.12;
  crown.add(cord);
  const tassel = thin(new THREE.Mesh(
    geo('nomad-hood-tassel', () => new THREE.SphereGeometry(0.028, 8, 6)),
    toon(0x2b9c98, { emissive: 0x0b3b39 }),
  ));
  tassel.position.set(0.24, 0.09, 0.085);
  crown.add(tassel);
  // Draped side curtains frame Gary's face without hiding his eyes or brows.
  for (const side of [-1, 1] as const) {
    const drape = cloth(geo('nomad-hood-drape', () => new THREE.BoxGeometry(0.075, 0.34, 0.3)), 0xe8d3a4, { outline: 0.016 });
    drape.position.set(side * 0.255, -0.085, -0.035);
    drape.rotation.set(0.05, side * -0.18, side * 0.12);
    const trim = thin(new THREE.Mesh(
      geo('nomad-drape-trim', () => new THREE.BoxGeometry(0.079, 0.052, 0.305)),
      toon(0x2b9c98),
    ));
    trim.position.y = -0.16;
    trim.position.z = 0.006;
    drape.add(trim);
    crown.add(drape);
  }
  const back = cloth(geo('nomad-hood-back', () => new THREE.BoxGeometry(0.42, 0.36, 0.065)), 0xe8d3a4, { outline: 0.014 });
  back.position.set(0, -0.07, -0.255);
  back.rotation.x = 0.12;
  const backTrim = thin(new THREE.Mesh(
    geo('nomad-hood-back-trim', () => new THREE.BoxGeometry(0.42, 0.05, 0.069)),
    toon(0x2b9c98),
  ));
  backTrim.position.y = -0.16;
  back.add(backTrim);
  crown.add(back);
  return hat;
}

export function makeExecutiveHat(): THREE.Group {
  const hat = new THREE.Group();
  const crown = new THREE.Group();
  crown.position.set(0, 0.098, -0.018);
  crown.rotation.x = -0.1;
  hat.add(crown);
  const cap = mesh(
    geo('exec-cap-shell', () => new THREE.SphereGeometry(0.276, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    0x223456,
    0.014,
  );
  thin(cap);
  crown.add(cap);
  const band = thin(new THREE.Mesh(
    geo('exec-cap-band', () => new THREE.CylinderGeometry(0.27, 0.282, 0.06, 18, 1, true)),
    toon(0xcfd9e6, { emissive: 0x233246 }),
  ));
  band.position.y = 0.024;
  crown.add(band);
  const visor = mesh(geo('exec-cap-visor', () => new THREE.BoxGeometry(0.33, 0.03, 0.17)), 0x151b2a, 0.012);
  visor.position.set(0, 0.012, 0.235);
  visor.rotation.x = 0.08;
  thin(visor);
  crown.add(visor);
  const badge = new THREE.Mesh(geo('exec-cap-badge', () => new THREE.BoxGeometry(0.06, 0.042, 0.016)), toon(0xd9a33a, { emissive: 0x5c3a00 }));
  badge.position.set(0, 0.108, 0.242);
  crown.add(badge);
  // Tiny silver halo-band gleaming above the peaked executive cap.
  const halo = thin(new THREE.Mesh(
    geo('exec-halo-ring', () => new THREE.TorusGeometry(0.165, 0.017, 6, 22)),
    toon(0xdfe9f7, { emissive: 0x4c6488 }),
  ));
  halo.name = 'exec-halo-ring';
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.385;
  crown.add(halo);
  return hat;
}

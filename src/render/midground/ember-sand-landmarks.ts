import * as THREE from 'three';
import type { Biome, BiomeMap } from '../biomes';
import { toX } from '../coords';
import { toon, toonRamp } from '../materials';
import {
  addBakedToGroup,
  type DecorGeos,
  type DecorMats,
  type MidgroundMatFactory,
  type MidgroundTheme,
} from './primitives';

export function addCabin(
  decor: THREE.Group,
  factory: MidgroundMatFactory,
  extraGeos: THREE.BufferGeometry[],
  mg: MidgroundTheme,
  cabinX: number,
  cy: number,
  smokeOrigin: THREE.Vector3,
): void {
  const cx = toX(cabinX);
  const cabin = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(1.15, 0.82, 0.86);
  const roofGeo = new THREE.ConeGeometry(0.92, 0.55, 4);
  const winGeo = new THREE.BoxGeometry(0.36, 0.24, 0.04);
  const chimneyGeo = new THREE.BoxGeometry(0.14, 0.45, 0.14);
  extraGeos.push(bodyGeo, roofGeo, winGeo, chimneyGeo);
  if (mg.landmarkStyle === 'volcanic') {
    const plinth = factory.mgMesh(bodyGeo, 0x352c3c);
    plinth.scale.set(1.45, 0.45, 1.3);
    plinth.position.y = -0.22;
    const body = factory.mgMesh(bodyGeo, 0x463b4e);
    const eave1 = factory.mgMesh(roofGeo, 0x382e40);
    eave1.scale.set(1.32, 0.72, 1.32);
    eave1.rotation.y = Math.PI / 4;
    eave1.position.y = 0.65;
    const tier2 = factory.mgMesh(bodyGeo, 0x52465c);
    tier2.scale.set(0.66, 0.68, 0.66);
    tier2.position.y = 1.05;
    const eave2 = factory.mgMesh(roofGeo, 0x32283a);
    eave2.scale.set(0.95, 0.82, 0.95);
    eave2.rotation.y = Math.PI / 4;
    eave2.position.y = 1.56;
    const glowWin = factory.mgMesh(winGeo, 0xff8428, { emissive: 0xff5214, pull: 0.9 });
    glowWin.position.set(0, 0.08, 0.45);
    const topGlow = factory.mgMesh(winGeo, 0xffbe42, { emissive: 0xff6e18, pull: 0.9 });
    topGlow.scale.set(0.7, 0.72, 1);
    topGlow.position.set(0, 1.06, 0.32);
    cabin.add(plinth, body, eave1, tier2, eave2, glowWin, topGlow);
    smokeOrigin.set(cx, cy + 1.95, -25.1);
  } else if (mg.landmarkStyle === 'desert') {
    const body = factory.mgMesh(bodyGeo, 0xd4965b);
    const roof = factory.mgMesh(roofGeo, 0xe8b84b);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.68;
    const glowWin = factory.mgMesh(winGeo, 0xffe184, { emissive: 0xffb838, pull: 0.9 });
    glowWin.position.set(0.05, 0.05, 0.45);
    cabin.add(body, roof, glowWin);
    smokeOrigin.set(cx, cy + 1.02, -25.1);
  } else {
    const body = factory.mgMesh(bodyGeo, 0x6e544a);
    const roof = factory.mgMesh(roofGeo, mg.snowRoof ? 0xdeeffa : 0x4b4a5e);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.67;
    const windowMesh = factory.mgMesh(winGeo, 0xffd26a, { emissive: 0xffb340, pull: 0.9 });
    windowMesh.position.set(0.05, 0.05, 0.45);
    const chimney = factory.mgMesh(chimneyGeo, 0x5d5b6e);
    chimney.position.set(-0.32, 0.86, -0.12);
    cabin.add(body, roof, windowMesh, chimney);
    smokeOrigin.set(cx - 0.32, cy + 1.08, -25.1);
  }
  cabin.position.set(cx, cy, -25.2);
  cabin.rotation.y = -0.22;
  decor.add(cabin);
}

export const VOLCANO_PUFF_COUNT = 8;
export const STEAM_PUFF_COUNT = 24;

export function buildVolcanicCluster(
  geos: DecorGeos,
  mats: DecorMats,
  b: Biome,
  r: () => number,
): THREE.Group {
  // Rich volcanic alpine & ridge midground silhouettes: clustered organ-pipe spires, distant spa cabanas,
  // windswept scorched palms, and glowing ruined caldera shrines (eliminates bare brown hills!).
  const pick = r();
  const cluster = new THREE.Group();
  const s = 0.95 + r() * 0.72;
  if (b === 'alpine' && pick < 0.28) {
    // Distant string-lit Tiki Spa Cabana on bamboo stilts with warm glowing lantern windows & eaves
    const stiltL = new THREE.Mesh(geos.palmTrunkGeo, mats.trunkMat);
    stiltL.scale.set(1.1, 0.82, 1.1);
    stiltL.position.set(-0.52, 0.52, 0);
    const stiltR = new THREE.Mesh(geos.palmTrunkGeo, mats.trunkMat);
    stiltR.scale.set(1.1, 0.82, 1.1);
    stiltR.position.set(0.52, 0.52, 0);
    const deck = new THREE.Mesh(geos.cabanaBodyGeo, mats.trunkMat);
    deck.scale.set(1.38, 0.22, 1.15);
    deck.position.y = 0.94;
    const body = new THREE.Mesh(geos.cabanaBodyGeo, mats.trunkMat);
    body.position.y = 1.32;
    const roof = new THREE.Mesh(geos.cabanaRoofGeo, mats.thatchMat);
    roof.scale.set(1.15, 1, 1.15);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.98;
    const win = new THREE.Mesh(geos.emberDotGeo, mats.cabanaGlowMat);
    win.scale.set(1.25, 0.88, 0.5);
    win.position.set(0, 1.3, 0.46);
    for (const lx of [-0.76, 0.76]) {
      const lantern = new THREE.Mesh(geos.emberDotGeo, mats.cabanaGlowMat);
      lantern.scale.set(0.55, 0.65, 0.55);
      lantern.position.set(lx, 1.56, 0.42);
      cluster.add(lantern);
    }
    cluster.add(stiltL, stiltR, deck, body, roof, win);
  } else if (b === 'alpine' && pick < 0.48) {
    // Windswept scorched transition palm leaning over the caldera rim
    const lean = (r() < 0.5 ? 1 : -1) * (0.18 + r() * 0.14);
    const tr = new THREE.Mesh(geos.palmTrunkGeo, mats.trunkMat);
    tr.scale.set(1.05, 1.22, 1.05);
    tr.position.set(lean * 0.68, 0.86, 0);
    tr.rotation.z = -lean;
    cluster.add(tr);
    const crownX = lean * 1.32;
    const crownY = 1.68;
    for (let f = 0; f < 4; f++) {
      const leaf = new THREE.Mesh(geos.palmLeafGeo, mats.alpinePineMat);
      const side = f < 2 ? -1 : 1;
      const tier = f % 2;
      leaf.scale.set(1.32 - tier * 0.18, 0.32, 0.58);
      leaf.position.set(crownX + side * (0.55 - tier * 0.1), crownY - 0.06 + tier * 0.16, (tier - 0.5) * 0.2);
      leaf.rotation.z = side * -(0.5 - tier * 0.16);
      cluster.add(leaf);
    }
  } else if (b === 'ridge' && pick < 0.28) {
    // Ruined stepped obsidian caldera shrine arch with glowing magma brazier
    for (const px of [-0.55, 0.55]) {
      const col = new THREE.Mesh(geos.hexSpireGeo, mats.basaltDarkMat);
      col.scale.set(0.75, 0.92, 0.75);
      col.position.set(px, 1.02, 0);
      cluster.add(col);
    }
    const lintel = new THREE.Mesh(geos.cabanaBodyGeo, mats.basaltMidMat);
    lintel.scale.set(1.25, 0.45, 0.72);
    lintel.position.set(0, 2.08, 0);
    const flame = new THREE.Mesh(geos.emberDotGeo, mats.cabanaGlowMat);
    flame.scale.set(1.1, 1.25, 0.9);
    flame.position.set(0, 1.18, 0.18);
    cluster.add(lintel, flame);
  } else {
    // Clustered hexagonal basalt organ-pipe spires (3 staggered volcanic columns + optional ember crevice)
    for (const [ox, hMul, rMul, dark] of [
      [0, 1.15, 1.05, false],
      [-0.58, 0.78, 0.85, true],
      [0.54, 0.64, 0.8, true],
    ] as const) {
      const spire = new THREE.Mesh(geos.hexSpireGeo, dark ? mats.basaltDarkMat : mats.basaltMidMat);
      spire.scale.set(rMul, hMul, rMul);
      spire.position.set(ox, hMul * 1.08, 0);
      spire.rotation.y = ox + r();
      cluster.add(spire);
    }
    if (r() < 0.48) {
      const ember = new THREE.Mesh(geos.emberDotGeo, mats.cabanaGlowMat);
      ember.scale.set(1.15, 0.68, 0.85);
      ember.position.set(0, 0.58, 0.36);
      cluster.add(ember);
    }
  }
  cluster.scale.setScalar(s);
  return cluster;
}

export function buildDesertLookoutTower(
  group: THREE.Group,
  disposables: (() => void)[],
  towerX: number,
  crestY: number,
): void {
  const tower = new THREE.Group();
  // Tall sandstone temple obelisk spire with gleaming golden pyramidion.
  const shaftGeo = new THREE.CylinderGeometry(0.32, 0.56, 3.6, 4);
  const capGeo = new THREE.ConeGeometry(0.42, 0.85, 4);
  const shaft = new THREE.Mesh(shaftGeo, toon(0xd4965b));
  shaft.position.y = 1.8;
  shaft.rotation.y = Math.PI / 4;
  const cap = new THREE.Mesh(capGeo, toon(0xffcf4d, { emissive: 0x6b4208 }));
  cap.position.y = 4.0;
  cap.rotation.y = Math.PI / 4;
  tower.add(shaft, cap);
  tower.position.set(toX(towerX), crestY - 0.35, -27);
  addBakedToGroup(group, disposables, tower, 100);
  shaftGeo.dispose();
  capGeo.dispose();
}

export function buildVolcanicLookoutTower(
  group: THREE.Group,
  disposables: (() => void)[],
  factory: MidgroundMatFactory,
  towerX: number,
  crestY: number,
): void {
  const tower = new THREE.Group();
  // Multi-tiered carved basalt caldera watch-temple with glowing magma beacon & flanking organ-pipe columns.
  const plinthGeo = new THREE.CylinderGeometry(1.12, 1.38, 0.65, 6);
  const baseGeo = new THREE.CylinderGeometry(0.56, 0.84, 2.35, 6);
  const ribGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.55, 6);
  const lanternGeo = new THREE.OctahedronGeometry(0.52, 0);
  const eaveGeo = new THREE.ConeGeometry(1.32, 0.62, 6);
  const capGeo = new THREE.ConeGeometry(0.92, 0.72, 6);
  const darkObsidian = factory.mgMat(0x362d3e);
  const midObsidian = factory.mgMat(0x4b4054);
  const emberMat = factory.mgMat(0xff8428, { emissive: 0xff5a12, pull: 0.9 });

  const plinth = new THREE.Mesh(plinthGeo, darkObsidian);
  plinth.position.y = 0.25;
  const base = new THREE.Mesh(baseGeo, midObsidian);
  base.position.y = 1.48;
  for (const [rx, rh] of [
    [-0.78, 1.0],
    [0.78, 0.82],
  ] as const) {
    const rib = new THREE.Mesh(ribGeo, darkObsidian);
    rib.scale.y = rh;
    rib.position.set(rx, 0.55 + rh * 0.72, 0.15);
    tower.add(rib);
  }
  const lowerEave = new THREE.Mesh(eaveGeo, darkObsidian);
  lowerEave.position.y = 2.68;
  const lantern = new THREE.Mesh(lanternGeo, emberMat);
  lantern.position.y = 3.22;
  const cap = new THREE.Mesh(capGeo, darkObsidian);
  cap.position.y = 3.92;
  tower.add(plinth, base, lowerEave, lantern, cap);
  tower.position.set(toX(towerX), crestY - 0.35, -27);
  addBakedToGroup(group, disposables, tower, 100);
  plinthGeo.dispose();
  baseGeo.dispose();
  ribGeo.dispose();
  lanternGeo.dispose();
  eaveGeo.dispose();
  capGeo.dispose();
}

export function buildVolcanicConesAndPlumes(
  group: THREE.Group,
  disposables: (() => void)[],
  factory: MidgroundMatFactory,
  biomes: BiomeMap,
  summitX: number,
  minDomain: number,
  maxDomain: number,
  terrainAt: (sx: number) => number,
  nearHeight: (sx: number) => number,
  farHeight: (sx: number) => number,
): {
  volcanoPuff: THREE.InstancedMesh;
  volcanoPuffMat: THREE.MeshToonMaterial;
  volcanoPuffOrigins: THREE.Vector3[];
  steamPlumes: THREE.InstancedMesh;
  steamOrigins: THREE.Vector3[];
} {
  const puffGeo = new THREE.SphereGeometry(0.72, 7, 5);
  const puffMat = new THREE.MeshToonMaterial({
    color: 0x382a38,
    emissive: 0xd8541c,
    emissiveIntensity: 0.52,
    gradientMap: toonRamp,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const puff = new THREE.InstancedMesh(puffGeo, puffMat, VOLCANO_PUFF_COUNT);
  puff.name = 'volcanoPuff';
  puff.frustumCulled = false;
  puff.castShadow = false;
  puff.receiveShadow = false;
  puff.count = 0;
  puff.visible = false;

  // Anchor TWO 3D silhouetted erupting volcano cones on farBand so both Zone 2 & Zone 3 have a live smoking peak!
  const coneGeo = new THREE.CylinderGeometry(2.3, 9.4, 13.5, 9);
  const glowRimGeo = new THREE.CylinderGeometry(2.1, 2.38, 0.72, 9);
  const coneMat = factory.mgMat(0x3a2a3c, { pull: 1.32 });
  const glowRimMat = factory.mgMat(0xff7c34, { emissive: 0xd84e18, pull: 0.85 });
  const volcanoPuffOrigins: THREE.Vector3[] = [];
  for (const frac of [0.28, 0.76]) {
    const puffSimX = THREE.MathUtils.clamp(
      biomes.alpineX + (summitX - biomes.alpineX) * frac,
      minDomain + 800,
      maxDomain - 400,
    );
    const coneTopY = terrainAt(puffSimX) + farHeight(puffSimX) + 5.8;
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.position.set(toX(puffSimX), coneTopY - 6.6, -46.4);
    const glowRim = new THREE.Mesh(glowRimGeo, glowRimMat);
    glowRim.position.set(toX(puffSimX), coneTopY - 0.12, -46.2);
    group.add(coneMesh, glowRim);
    volcanoPuffOrigins.push(new THREE.Vector3(toX(puffSimX), coneTopY + 0.3, -46));
  }
  disposables.push(
    () => coneGeo.dispose(),
    () => glowRimGeo.dispose(),
  );
  group.add(puff);
  disposables.push(
    () => puffGeo.dispose(),
    () => puffMat.dispose(),
    () => puff.dispose(),
  );

  // Living backlit geothermal spa steam plumes drifting up from valley vents across all 3 zones (1 draw call!).
  const steamGeo = new THREE.SphereGeometry(0.62, 7, 5);
  const steamMat = new THREE.MeshToonMaterial({
    color: 0xffd8c2,
    emissive: 0xc45828,
    emissiveIntensity: 0.36,
    gradientMap: toonRamp,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const steam = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_PUFF_COUNT);
  steam.name = 'calderaSteamPlumes';
  steam.frustumCulled = false;
  steam.castShadow = false;
  steam.receiveShadow = false;
  steam.count = 0;
  const steamOrigins: THREE.Vector3[] = [];
  for (const sx of [1820, 3960, 5620, 6940, 8920, 10860]) {
    if (sx <= minDomain + 200 || sx >= maxDomain - 200) continue;
    steamOrigins.push(new THREE.Vector3(toX(sx), terrainAt(sx) + nearHeight(sx) - 1.2, -21.2));
  }
  group.add(steam);
  disposables.push(
    () => steamGeo.dispose(),
    () => steamMat.dispose(),
    () => steam.dispose(),
  );

  return {
    volcanoPuff: puff,
    volcanoPuffMat: puffMat,
    volcanoPuffOrigins,
    steamPlumes: steam,
    steamOrigins,
  };
}

export function buildTimberGlacierPlumes(
  group: THREE.Group,
  disposables: (() => void)[],
  isGlacier: boolean,
  minDomain: number,
  maxDomain: number,
  terrainAt: (sx: number) => number,
  nearHeight: (sx: number) => number,
): { steamPlumes: THREE.InstancedMesh; steamOrigins: THREE.Vector3[] } {
  // Single-draw-call atmospheric midground plumes: slow pine-valley mist on Mt. Blunder, wind-whipped spindrift off glacier peaks on Mt. Wipeout!
  const steamGeo = new THREE.SphereGeometry(isGlacier ? 0.54 : 0.78, 7, 5);
  const steamMat = new THREE.MeshToonMaterial({
    color: isGlacier ? 0xe8f9ff : 0xdfd2e6,
    emissive: isGlacier ? 0x4d92b5 : 0x5c4768,
    emissiveIntensity: isGlacier ? 0.28 : 0.22,
    gradientMap: toonRamp,
    transparent: true,
    opacity: isGlacier ? 0.32 : 0.26,
    depthWrite: false,
  });
  const steam = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_PUFF_COUNT);
  steam.name = isGlacier ? 'glacierSpindriftPlumes' : 'valleyMistPlumes';
  steam.frustumCulled = false;
  steam.castShadow = false;
  steam.receiveShadow = false;
  steam.count = 0;
  const span = maxDomain - minDomain;
  const steamOrigins: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const sx = minDomain + span * (0.1 + i * 0.16);
    if (sx <= minDomain + 200 || sx >= maxDomain - 200) continue;
    const yBase = terrainAt(sx) + nearHeight(sx) + (isGlacier ? 0.25 : -1.4);
    steamOrigins.push(new THREE.Vector3(toX(sx), yBase, isGlacier ? -23.5 : -21.8));
  }
  group.add(steam);
  disposables.push(
    () => steamGeo.dispose(),
    () => steamMat.dispose(),
    () => steam.dispose(),
  );
  return { steamPlumes: steam, steamOrigins };
}

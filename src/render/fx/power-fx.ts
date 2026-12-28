import * as THREE from 'three';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, TetherSkinId } from '../../sim/citations';
import type { RollingBoulder } from '../../sim/hazards/boulder';
import type { Sim, SimEvent } from '../../sim/sim';
import { toX, toY } from '../coords';
import {
  BOULDER_SKIN_FX,
  EARTH_SKIN_FX,
  NIMBUS_SKIN_FX,
  TETHER_SKIN_FX,
  type SkinFxPalette,
} from '../models/power-cosmetics';
import { getPowerFxRecipe } from '../power-fx-themes';
import {
  acquireBasicMaterial,
  chipGeo,
  impactGeo,
  puffGeo,
  streakGeo,
  type FxHost,
  type StonePalette,
} from './pools';
import { isReducedMotionEnabled } from './settings';

type EventOf<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** Resolve the active boulder skin's palette overrides for the current power theme. */
export function boulderSkinFx(id: BoulderSkinId): SkinFxPalette | null {
  return id !== 'classic' ? BOULDER_SKIN_FX[id] : null;
}

/** Resolve the active earth-pillar skin's palette overrides. */
export function earthSkinFx(id: EarthSkinId): SkinFxPalette | null {
  return id !== 'classic' ? EARTH_SKIN_FX[id] : null;
}

/** Resolve the active nimbus skin's palette overrides. */
export function nimbusSkinFx(id: NimbusSkinId): SkinFxPalette | null {
  return id !== 'classic' ? NIMBUS_SKIN_FX[id] : null;
}

/** Resolve the active tether skin's palette overrides. */
export function tetherSkinFx(id: TetherSkinId): SkinFxPalette | null {
  return id !== 'classic' ? TETHER_SKIN_FX[id] : null;
}

/** Resolve the active power-theme aura color for chrono effects. */
export function chronoColor(tint: number | null, fallback: number): number {
  return tint ?? fallback;
}

export function gustFx(
  host: FxHost,
  x: number,
  y: number,
  dx: number,
  dy: number,
  strength: number,
) {
  const recipe = getPowerFxRecipe(host.powerFxId);
  const streaks = recipe.gustStreaks;
  for (let i = 0; i < 7; i++) {
    const mat = acquireBasicMaterial(host.basicMatPool, streaks[i % streaks.length], 0.85);
    const mesh = new THREE.Mesh(streakGeo, mat);
    const off = (i - 3) * 0.35;
    mesh.position.set(x - dy * off - dx * 1.2, y + dx * off - dy * 1.2, 0.8 + (Math.random() - 0.5));
    mesh.rotation.z = Math.atan2(dy, dx);
    mesh.scale.set(.6 + strength * .1 + .2 * (i % 3), i % 2 ? 1 : -1, 1);
    host.streaks.push({ mesh, vel: new THREE.Vector3(dx, dy, 0).multiplyScalar(6 + strength), life: 0 });
    host.group.add(mesh);
  }
  if (recipe.gustChipCount > 0 && recipe.gustChips.length > 0) {
    const count = isReducedMotionEnabled() ? Math.max(2, Math.ceil(recipe.gustChipCount / 2)) : recipe.gustChipCount;
    for (let i = 0; i < count; i++) {
      const col = recipe.gustChips[i % recipe.gustChips.length];
      const mat = acquireBasicMaterial(host.basicMatPool, col, 0.92);
      const mesh = new THREE.Mesh(chipGeo, mat);
      const off = (Math.random() - 0.5) * 1.8;
      mesh.position.set(x - dy * off - dx * 0.6, y + dx * off - dy * 0.6, 0.85 + (Math.random() - 0.5) * 0.6);
      mesh.scale.set(0.55, 0.32, 0.55);
      mesh.rotation.z = Math.random() * Math.PI * 2;
      host.group.add(mesh);
      host.streaks.push({
        mesh,
        vel: new THREE.Vector3(
          dx * (4.5 + strength * 0.7) + (Math.random() - 0.5) * 1.4,
          dy * (4.5 + strength * 0.7) + (Math.random() - 0.3) * 1.6,
          0,
        ),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.25,
        gravity: host.powerFxId === 'sakura' ? 1.8 : 0.8,
      });
    }
    host.puff(x, y, 0.45, isReducedMotionEnabled() ? 2 : 3, recipe.gustPuff, 1.5);
  }
}

export function boulderLandedFx(host: FxHost, e: EventOf<'boulderLanded'>, sim: Sim) {
  const recipe = getPowerFxRecipe(host.powerFxId);
  const godSkin = boulderSkinFx(host.boulderSkinId);
  const godDust = godSkin ? godSkin.dust : recipe.boulder.impactDust;
  host.puff(
    toX(e.x),
    toY(e.y) - 0.4,
    0,
    e.god ? 10 : 5,
    e.god ? godDust : 0xd9c8aa,
  );
  if (e.god) {
    const palette: StonePalette | undefined = godSkin
      ? { ring: godSkin.ring, chips: godSkin.chips }
      : host.powerFxId !== 'classic'
        ? { ring: recipe.boulder.impactRing, chips: recipe.boulder.impactChips }
        : undefined;
    host.burst(toX(e.x), toY(e.y) - 0.4, 'stone', palette);
  }
  if (e.god) host.shakeAmount = Math.max(host.shakeAmount, 0.25);
  host.foliageBurst(sim, e.x);
}

export function pillarFx(host: FxHost, e: EventOf<'pillar'>) {
  const pillarFx = getPowerFxRecipe(host.powerFxId).pillar;
  const earthSkin = earthSkinFx(host.earthSkinId);
  const palette: StonePalette | undefined = earthSkin
    ? { ring: earthSkin.ring, chips: earthSkin.chips }
    : pillarFx
      ? { ring: pillarFx.ghost, chips: pillarFx.chips }
      : undefined;
  host.burst(toX(e.x), toY(e.y), 'stone', palette);
  host.puff(toX(e.x), toY(e.y), 0, 8, earthSkin ? earthSkin.dust : pillarFx ? pillarFx.dust : 0xd9c8aa);
}

export function nimbusSpawnFx(host: FxHost, e: EventOf<'nimbusSpawn'>) {
  const nimbusFx = getPowerFxRecipe(host.powerFxId).nimbus;
  const skinFx = nimbusSkinFx(host.nimbusSkinId);
  const palette: SkinFxPalette = skinFx ?? {
    ring: nimbusFx.ring,
    chips: [nimbusFx.puff, nimbusFx.ring],
    dust: nimbusFx.puff,
    puff: nimbusFx.puff,
  };
  const nx = toX(e.x);
  const ny = toY(e.y);
  host.puff(nx, ny, 0.25, isReducedMotionEnabled() ? 4 : 8, palette.puff, 1.8);
  host.spark(nx, ny, impactGeo, palette.ring, 0, 0, 0, 0.36, 0, 1, 1, 0.45);
  if (skinFx && skinFx.chips.length > 0) {
    const chipCount = isReducedMotionEnabled() ? 2 : 4;
    for (let i = 0; i < chipCount; i++) {
      const col = skinFx.chips[i % skinFx.chips.length];
      host.spark(
        nx + (Math.random() - 0.5) * 0.8,
        ny + 0.12,
        chipGeo,
        col,
        (Math.random() - 0.5) * 2.6,
        1.4 + Math.random() * 1.8,
        7,
        0.36,
      );
    }
  }
}

export function nimbusBounceFx(host: FxHost, e: EventOf<'nimbusBounce'>) {
  const nimbusFx = getPowerFxRecipe(host.powerFxId).nimbus;
  const skinFx = nimbusSkinFx(host.nimbusSkinId);
  const palette: SkinFxPalette = skinFx ?? {
    ring: nimbusFx.ring,
    chips: [nimbusFx.puff, nimbusFx.ring],
    dust: nimbusFx.puff,
    puff: nimbusFx.puff,
  };
  const nx = toX(e.x);
  const ny = toY(e.y);
  host.puff(
    nx,
    ny + 0.1,
    0.3,
    isReducedMotionEnabled() ? 4 : 7,
    e.electrified ? 0x9ef4ff : palette.puff,
    2.2,
  );
  host.spark(nx, ny, impactGeo, e.electrified ? 0x5ef2ff : palette.ring, 0, 0.3, 0, 0.38, 0, 1, 1, 0.5);
  if (skinFx && !e.electrified && skinFx.chips.length > 0) {
    const chipCount = isReducedMotionEnabled() ? 2 : 5;
    for (let i = 0; i < chipCount; i++) {
      const col = skinFx.chips[i % skinFx.chips.length];
      host.spark(
        nx + (Math.random() - 0.5) * 0.7,
        ny + 0.16,
        chipGeo,
        col,
        (Math.random() - 0.5) * 2.8,
        1.6 + Math.random() * 2.1,
        8,
        0.32,
      );
    }
  }
}

export function tetherSpawnFx(host: FxHost, e: EventOf<'tetherSpawn'>) {
  const tx = toX(e.x);
  const ty = toY(e.y);
  const recipe = getPowerFxRecipe(host.powerFxId);
  const skinFx = tetherSkinFx(host.tetherSkinId);
  const haloCol = skinFx ? skinFx.ring : recipe.nimbus.halo;
  host.spark(tx, ty, impactGeo, haloCol, 0, 0, 0, 0.34, 0, 1, 1, 0.5);
  if (skinFx) {
    host.puff(tx, ty, 0.35, isReducedMotionEnabled() ? 2 : 4, skinFx.puff, 1.6);
    const chipCount = isReducedMotionEnabled() ? 2 : 4;
    for (let i = 0; i < chipCount; i++) {
      const col = skinFx.chips[i % skinFx.chips.length];
      host.spark(
        tx + (Math.random() - 0.5) * 0.6,
        ty + 0.08,
        chipGeo,
        col,
        (Math.random() - 0.5) * 1.8,
        1.0 + Math.random() * 1.5,
        6,
        0.34,
      );
    }
  } else {
    host.goldenRise(tx, ty, 4, 2.0);
  }
}

export function tetherLatchFx(host: FxHost, e: EventOf<'tetherLatch'>) {
  const tx = toX(e.x);
  const ty = toY(e.y);
  const recipe = getPowerFxRecipe(host.powerFxId);
  const skinFx = tetherSkinFx(host.tetherSkinId);
  const haloCol = skinFx ? skinFx.ring : recipe.nimbus.halo;
  host.spark(tx, ty, impactGeo, haloCol, 0, 0, 0, 0.32, 0, 1.15, 1.15, 0.55);
  host.puff(tx, ty, 0.3, isReducedMotionEnabled() ? 3 : 5, skinFx ? skinFx.puff : 0xfff3b0, 1.8);
  const sparkCount = isReducedMotionEnabled() ? 2 : 5;
  for (let i = 0; i < sparkCount; i++) {
    const ang = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.4;
    const chipCol = skinFx
      ? skinFx.chips[i % skinFx.chips.length]
      : i % 2 === 0
        ? 0xfff5b8
        : haloCol;
    host.spark(
      tx,
      ty,
      chipGeo,
      chipCol,
      Math.cos(ang) * (2.6 + Math.random() * 2.2),
      Math.sin(ang) * (2.6 + Math.random() * 2.2),
      8,
      0.34,
      ang,
      0.42,
      0.42,
    );
  }
}

export function tetherReleaseFx(host: FxHost, e: EventOf<'tetherRelease'>) {
  const tx = toX(e.x);
  const ty = toY(e.y);
  const skinFx = tetherSkinFx(host.tetherSkinId);
  if (skinFx) {
    host.puff(tx, ty, 0.3, isReducedMotionEnabled() ? 2 : 3, skinFx.puff, 1.4);
    const chipCount = isReducedMotionEnabled() ? 1 : 3;
    for (let i = 0; i < chipCount; i++) {
      const col = skinFx.chips[i % skinFx.chips.length];
      host.spark(
        tx + (Math.random() - 0.5) * 0.5,
        ty + 0.05,
        chipGeo,
        col,
        (Math.random() - 0.5) * 1.6,
        1.2 + Math.random() * 1.4,
        5,
        0.32,
      );
    }
  } else {
    host.goldenRise(tx, ty, 3, 2.2);
  }
}

export function tetherSlingshotFx(host: FxHost, e: EventOf<'tetherSlingshot'>) {
  const sx = toX(e.x);
  const sy = toY(e.y);
  const recipe = getPowerFxRecipe(host.powerFxId);
  const skinFx = tetherSkinFx(host.tetherSkinId);
  host.puff(sx, sy, 0.35, isReducedMotionEnabled() ? 4 : 8, skinFx ? skinFx.puff : recipe.nimbus.halo, 2.6);
  host.spark(
    sx,
    sy,
    impactGeo,
    skinFx ? skinFx.ring : recipe.nimbus.halo,
    0,
    0,
    0,
    0.4,
    0,
    1.25,
    1.25,
    0.55,
  );
  if (skinFx) {
    const chipCount = isReducedMotionEnabled() ? 3 : 7;
    for (let i = 0; i < chipCount; i++) {
      const col = skinFx.chips[i % skinFx.chips.length];
      host.spark(
        sx + (Math.random() - 0.5) * 0.7,
        sy + 0.12,
        chipGeo,
        col,
        (Math.random() - 0.5) * 3.4,
        2.2 + Math.random() * 2.4,
        8,
        0.42,
      );
    }
  } else {
    host.goldenRise(sx, sy, 8, 3.4);
  }
}

export function chronoSpawnFx(host: FxHost, e: EventOf<'chronoSpawn'>) {
  const cx = toX(e.x);
  const cy = toY(e.y);
  host.spark(cx, cy, impactGeo, chronoColor(host.chronoTint, 0x62f0ff), 0, 0, 0, 0.42, 0, 1.45, 1.45, 0.58);
  host.puff(
    cx,
    cy,
    0.3,
    isReducedMotionEnabled() ? 3 : 6,
    chronoColor(host.chronoTint, 0x8ef7ff),
    1.8,
  );
}

export function chronoPopFx(host: FxHost, e: EventOf<'chronoPop'>) {
  const cx = toX(e.x);
  const cy = toY(e.y);
  host.spark(
    cx,
    cy,
    impactGeo,
    e.bankedCount > 0 ? 0xffd24a : chronoColor(host.chronoTint, 0x7ef2ff),
    0,
    0,
    0,
    0.48,
    0,
    1.9,
    1.9,
    0.68,
  );
  host.puff(
    cx,
    cy,
    0.35,
    isReducedMotionEnabled() ? 4 : 9,
    e.bankedCount > 0 ? 0xffe478 : chronoColor(host.chronoTint, 0x7ef2ff),
    2.6,
  );
  if (e.bankedCount > 0) host.shakeAmount = Math.max(host.shakeAmount, 0.2);
}

export function chronoBankFx(host: FxHost, e: EventOf<'chronoBank'>) {
  const bx = toX(e.x);
  const by = toY(e.y);
  host.spark(bx, by, impactGeo, e.power === 'boulder' ? 0xff9436 : 0xffe066, 0, 0, 0, 0.32, 0, 0.95, 0.95, 0.62);
  host.puff(bx, by, 0.22, isReducedMotionEnabled() ? 2 : 5, 0xffd94a, 1.8);
}

/** Pooled crumb/ember trail behind a moving god-made boulder, themed by skin and power theme. */
export function updateBoulderTrailFx(host: FxHost, dt: number, sim: Sim) {
  const skin = host.boulderSkinId;
  if (skin !== 'classic' && !isReducedMotionEnabled() && host.quality !== 'low') {
    host.trailClock += dt;
    if (host.trailClock >= 0.065) {
      host.trailClock = 0;
      for (const hazard of sim.hazards) {
        if (hazard.kind !== 'boulder' || hazard.removed) continue;
        const rock = hazard as RollingBoulder;
        if (!rock.godMade || rock.body.speed < 1.3) continue;
        const { x, y } = rock.body.position;
        const shade = BOULDER_SKIN_FX[skin].chips;
        const color = shade[Math.floor(Math.random() * shade.length)];
        const crumb = skin === 'cheese';
        const hot = skin === 'meteor';
        host.spark(
          toX(x),
          toY(y),
          crumb ? puffGeo : impactGeo,
          color,
          (Math.random() - 0.5) * 2.4,
          hot ? 2.8 : 0.8,
          crumb ? 8 : 0,
          hot ? 0.44 : 0.28,
          Math.random() * 3,
          crumb ? 0.35 : 0.18,
          hot ? 0.54 : 0.18,
        );
      }
    }
  }
}

/** Peak-tension Halo Tether crackle sparks along the taut beam (~10 Hz, off on low / reducedMotion). */
export function updateTetherCrackleFx(host: FxHost, dt: number, sim: Sim) {
  if (host.quality !== 'low' && !isReducedMotionEnabled() && sim.powers.tethers.length > 0) {
    let peakAnchor: (typeof sim.powers.tethers)[number] | null = null;
    for (const a of sim.powers.tethers) {
      if (a.phase !== 'latched' || !a.targetBody) continue;
      const len = Math.hypot(a.targetBody.position.x - a.x, a.targetBody.position.y - a.y);
      const rest = Math.max(20, a.restLen);
      const tension = THREE.MathUtils.clamp((len - rest * 0.85) / (rest * 0.4), 0, 1);
      if (tension > 0.72) {
        peakAnchor = a;
        break;
      }
    }
    if (peakAnchor && peakAnchor.targetBody) {
      host.tetherCrackleT += dt;
      if (host.tetherCrackleT >= 0.1) {
        host.tetherCrackleT = 0;
        const u = 0.25 + Math.random() * 0.5;
        const sx = THREE.MathUtils.lerp(toX(peakAnchor.x), toX(peakAnchor.targetBody.position.x), u);
        const sy = THREE.MathUtils.lerp(toY(peakAnchor.y), toY(peakAnchor.targetBody.position.y), u);
        const skinFx = tetherSkinFx(host.tetherSkinId);
        const classicSparkles = getPowerFxRecipe(host.powerFxId).sparkles;
        const crackleCol = skinFx
          ? skinFx.chips[Math.floor(Math.random() * skinFx.chips.length) % skinFx.chips.length]
          : classicSparkles[Math.floor(Math.random() * classicSparkles.length) % classicSparkles.length] ?? 0xffe066;
        host.spark(
          sx,
          sy,
          chipGeo,
          crackleCol,
          (Math.random() - 0.5) * 4.2,
          (Math.random() - 0.5) * 4.2,
          6,
          0.22,
          Math.random() * Math.PI,
          0.34,
          0.34,
          0.4,
        );
      }
    } else {
      host.tetherCrackleT = 0;
    }
  } else {
    host.tetherCrackleT = 0;
  }
}

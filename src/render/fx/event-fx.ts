import type { Sim, SimEvent, SynergyKind } from '../../sim/sim';
import { summitContactOffset } from '../gary-animation';
import { toX, toY } from '../coords';
import { AUDITOR_CRIMSON, FRIEND_MINT, coopAccentHex } from '../coop-accent';
import { getPowerFxRecipe } from '../power-fx-themes';
import { resolveTheme } from '../themes';
import {
  chipGeo,
  impactGeo,
  rayGeo,
  type FxHost,
} from './pools';
import {
  boulderLandedFx,
  chronoBankFx,
  chronoPopFx,
  chronoSpawnFx,
  gustFx,
  nimbusBounceFx,
  nimbusSpawnFx,
  pillarFx,
  tetherLatchFx,
  tetherReleaseFx,
  tetherSlingshotFx,
  tetherSpawnFx,
} from './power-fx';
import { isReduceFlashesEnabled, isReducedMotionEnabled } from './settings';

function synergyBurst(host: FxHost, x: number, y: number, kind: SynergyKind) {
  const rnd = (n: number) => (Math.random() - 0.5) * n;
  const themed = host.powerFxId !== 'classic' ? getPowerFxRecipe(host.powerFxId) : null;
  if (themed) {
    const [c0, c1, c2] = themed.synergy;
    host.spark(x, y, impactGeo, c0, 0, 0, 0, 0.5);
    if (kind === 'lightningRod' || kind === 'staticCushion') {
      for (let i = 0; i < 2; i++) {
        host.spark(x, y, rayGeo, i ? c0 : c2, rnd(2), 0, 0, 0.28, i ? 0.65 : -0.65, 0.35, 1.1);
      }
    }
    const chipCount = isReducedMotionEnabled() ? 6 : 11;
    for (let i = 0; i < chipCount; i++) {
      const col = i % 3 === 0 ? c0 : i % 3 === 1 ? c1 : c2;
      host.spark(x + rnd(0.9), y + 0.15 + rnd(0.3), chipGeo, col, rnd(7.5), 3 + Math.random() * 5, 22, 0.44 + Math.random() * 0.12);
    }
    host.puff(x, y + 0.15, 0.35, isReducedMotionEnabled() ? 3 : 5, c1, 1.8);
    return;
  }
  if (kind === 'bullseye') {
    host.spark(x, y, impactGeo, 0xffe356, 0, 0, 0, 0.5);
    for (let i = 0; i < 9; i++) {
      const gold = i % 2 === 0;
      host.spark(x + rnd(0.8), y + 0.15 + rnd(0.3), chipGeo, gold ? 0xffe356 : 0xcaa36a, rnd(8), 2.5 + Math.random() * 4, 22, 0.42 + Math.random() * 0.1);
    }
    host.puff(x, y + 0.15, 0.35, 4, 0xffefb0, 1.4);
  } else if (kind === 'lightningRod') {
    for (let i = 0; i < 2; i++) {
      host.spark(x, y, rayGeo, i ? 0xffe870 : 0x5ef2ff, rnd(2), 0, 0, 0.28, i ? 0.65 : -0.65, 0.35, 1.1);
    }
    for (let i = 0; i < 9; i++) {
      const cyan = i % 2 === 0;
      host.spark(x + rnd(0.7), y + 0.1 + rnd(0.4), chipGeo, cyan ? 0x5ef2ff : 0xffe870, rnd(7), 1.5 + Math.random() * 4.5, 14, 0.34 + Math.random() * 0.12);
    }
  } else if (kind === 'beeSabotage') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const c = i % 2 ? 0xffd22b : 0xffb01f;
      host.spark(
        x + Math.cos(a) * 0.35,
        y + Math.sin(a) * 0.25,
        chipGeo,
        c,
        -Math.sin(a) * (3 + Math.random() * 2),
        Math.cos(a) * (2.2 + Math.random() * 1.6) + 1.2,
        10,
        0.45 + Math.random() * 0.1,
        0,
        0.9,
        0.9,
      );
    }
    host.puff(x, y + 0.2, 0.4, 5, 0xffd24a, 1.8);
  } else if (kind === 'ricochet' || kind === 'skyPunt' || kind === 'superBoing') {
    const ringColor = kind === 'superBoing' ? 0xffd966 : kind === 'skyPunt' ? 0xfff5c0 : 0xffe870;
    host.spark(x, y, impactGeo, ringColor, 0, 0, 0, 0.46);
    for (let i = 0; i < 9; i++) {
      const stone = i % 3 === 0;
      host.spark(
        x + rnd(0.6),
        y + 0.1 + rnd(0.2),
        chipGeo,
        stone ? 0xfffbf0 : ringColor,
        rnd(6),
        3 + Math.random() * 5,
        22,
        0.38 + Math.random() * 0.12,
      );
    }
    host.puff(x, y + 0.1, 0.35, 5, kind === 'ricochet' ? 0xd9c8aa : 0xfff8dc, 1.8);
  } else if (kind === 'staticCushion') {
    for (let i = 0; i < 2; i++) {
      host.spark(x, y, rayGeo, i ? 0xffe870 : 0x5ef2ff, rnd(2), 0, 0, 0.28, i ? 0.6 : -0.6, 0.32, 1.0);
    }
    for (let i = 0; i < 8; i++) {
      host.spark(x + rnd(0.7), y + 0.1 + rnd(0.4), chipGeo, i % 2 ? 0xffe870 : 0x5ef2ff, rnd(7), 2 + Math.random() * 4, 14, 0.35);
    }
    host.puff(x, y + 0.15, 0.35, 5, 0xfffbf0, 1.6);
  } else if (kind === 'corkPop') {
    host.spark(x, y, impactGeo, 0x7ef2ff, 0, 0, 0, 0.5);
    for (let i = 0; i < 12; i++) {
      const col = i % 3 === 0 ? 0xffdf6a : i % 3 === 1 ? 0xffffff : 0x7ef2ff;
      host.spark(x + rnd(0.9), y + 0.2, chipGeo, col, rnd(5), 5.5 + Math.random() * 6, 26, 0.48 + Math.random() * 0.14);
    }
    host.puff(x, y + 0.2, 0.4, 7, 0xeaf8ff, 2.5);
  } else if (kind === 'slingshot' || kind === 'trapeze') {
    host.spark(x, y, impactGeo, 0xffe066, 0, 0, 0, 0.48);
    for (let i = 0; i < 10; i++) {
      const col = i % 2 ? 0xffe36a : 0xfff8d6;
      host.spark(x + rnd(0.7), y + 0.1 + rnd(0.3), chipGeo, col, rnd(7), 3 + Math.random() * 5, 16, 0.42);
    }
    host.puff(x, y + 0.15, 0.35, 5, 0xfff3b0, 2.0);
  } else if (kind === 'wreckingBall' || kind === 'meteorCatch' || kind === 'jawbreaker') {
    host.spark(x, y, impactGeo, 0xff7b24, 0, 0, 0, 0.5);
    for (let i = 0; i < 11; i++) {
      const col = i % 3 === 0 ? 0xff621a : i % 3 === 1 ? 0xffd24a : 0x9a8f80;
      host.spark(x + rnd(0.8), y + 0.15 + rnd(0.3), chipGeo, col, rnd(8), 3 + Math.random() * 5, 22, 0.45);
    }
    host.puff(x, y + 0.15, 0.35, 6, 0xffaa44, 2.2);
  } else {
    host.spark(x, y, impactGeo, 0x8ff3ff, 0, 0, 0, 0.55);
    for (let i = 0; i < 12; i++) {
      const white = i % 3 === 0;
      host.spark(x + rnd(1.1), y + 0.15, chipGeo, white ? 0xffffff : 0x8ff3ff, rnd(5), 5 + Math.random() * 6, 30, 0.5 + Math.random() * 0.15, 0, 0.8, 0.8);
    }
    host.puff(x, y + 0.12, 0.35, 3, 0xd8f3ff, 1.15);
  }
}

const COOP_ACCENT_EVENTS = new Set<SimEvent['type']>([
  'gust', 'pillar', 'boulderLanded', 'nimbusSpawn', 'tetherSpawn', 'chronoSpawn',
]);

export function onEvents(host: FxHost, events: SimEvent[], sim: Sim) {
  for (const e of events) {
    if ((sim.coop || sim.auditorShift || sim.friendMode || sim.doubleBooking) && COOP_ACCENT_EVENTS.has(e.type) && 'actor' in e && e.actor !== undefined && 'x' in e && 'y' in e) {
      const color = coopAccentHex(e.actor, sim.auditorShift?.auditorActor, sim.friendMode?.guardianActor);
      host.spark(toX(e.x), toY(e.y), impactGeo, color, 0, 0, 0, 0.34, 0, 1.45, 1.45, 0.46);
    }
    switch (e.type) {
      case 'death': {
        const gx = toX(e.x);
        const ground = toY(sim.terrain.heightAt(e.x));
        host.thudSplats = 0;
        if (e.kind === 'drowned') {
          const pond = sim.level.ponds.find((p) => e.x >= p.x1 && e.x <= p.x2);
          if (pond) host.bubble(gx, toY(e.y), toY(pond.surfaceY), 6);
          else host.puff(gx, toY(e.y), 0.4, 6, 0xbfe6ff, 1.0);
        }
        // Lightning: a puff of smoke; stung: puffy golden cloud; snowballed: snowy burst; toasted: soot & embers; chomped: leafy puff.
        else if (e.kind === 'zapped') host.puff(gx, toY(e.y) + 0.5, 0.4, 12, 0x4a4a52, 1.6);
        else if (e.kind === 'stung') host.puff(gx, toY(e.y) + 0.35, 0.4, 10, 0xffe066, 2.0);
        else if (e.kind === 'snowballed') host.puff(gx, toY(e.y) + 0.3, 0.4, 14, 0xf2f8ff, 2.6);
        else if (e.kind === 'toasted') {
          host.puff(gx, toY(e.y) + 0.4, 0.4, 10, 0x383238, 2.1);
          host.puff(gx, toY(e.y) + 0.3, 0.4, 6, 0xff6a1a, 2.5);
        } else if (e.kind === 'chomped') {
          const cy = toY(e.y) + 0.35;
          host.puff(gx, cy, 0.4, 9, 0x35b86c, 2.2);
          host.puff(gx, cy, 0.45, 3, 0xff5a7a, 1.8);
          const leafCount = isReducedMotionEnabled() ? 3 : 6;
          for (let i = 0; i < leafCount; i++) {
            host.spark(
              gx + (Math.random() - 0.5) * 0.7,
              cy + Math.random() * 0.3,
              chipGeo,
              i % 2 === 0 ? 0x2fa85a : 0x1e8048,
              (Math.random() - 0.5) * 5.2,
              2.2 + Math.random() * 3.4,
              16,
              0.55 + Math.random() * 0.2,
              Math.random() * Math.PI,
              0.65,
              0.38,
            );
          }
        } else if (e.kind === 'quicksunk') {
          host.puff(gx, toY(e.y) + 0.15, 0.4, 10, 0xdca75e, 1.6);
        } else if (e.kind === 'scorched') {
          host.puff(gx, toY(e.y) + 0.35, 0.35, 8, 0xffc83d, 2.5);
          host.puff(gx, toY(e.y) + 0.35, 0.35, 6, 0x3b3532, 2.1);
          host.splat(gx, ground, -sim.slopeAt(e.x), 'medium');
        } else if (e.kind === 'gonged') {
          host.puff(gx, toY(e.y) + 0.4, 0.45, 12, 0xffda58, 3.2);
          host.splat(gx, ground, -sim.slopeAt(e.x), 'big');
        } else if (e.kind === 'returned') {
          host.spark(gx, toY(e.y) + 0.3, impactGeo, 0xd8f0ff, 0, 0, 0, 0.55, 0, 1.8, 1.8, 0.65);
          host.puff(gx, toY(e.y) + 0.25, 0.55, 16, 0xe8f4ff, 3.0);
          host.puff(gx, toY(e.y) - 0.5, 0.35, 9, 0xffe4a0, 2.2);
        } else {
          const big = e.kind === 'flattened' || e.kind === 'smitten' || e.kind === 'splat';
          host.splat(gx, ground, -sim.slopeAt(e.x), big ? 'big' : 'medium');
        }
        host.shakeAmount = e.kind === 'flattened' || e.kind === 'smitten' || e.kind === 'gonged' ? 0.52 : 0.3;
        break;
      }
      case 'gust': {
        // Gust direction in 3D: sim y points down.
        gustFx(host, toX(e.x), toY(e.y), e.dx, -e.dy, e.strength, Boolean(e.auditor));
        break;
      }
      case 'auditorLure': {
        const lx = toX(e.x);
        const ly = toY(e.y);
        if (e.kind === 'place') {
          host.spark(lx, ly + 0.4, impactGeo, AUDITOR_CRIMSON, 0, 0, 0, 0.38, 0, 1.5, 1.5, 0.55);
          host.puff(lx, ly + 0.2, 0.3, isReducedMotionEnabled() ? 3 : 6, 0xe5be82, 1.8);
        } else if (e.kind === 'smash') {
          host.spark(lx, ly + 0.6, impactGeo, 0xffd447, 0, 0, 0, 0.38, 0, 1.4, 1.4, 0.55);
          host.puff(lx, ly + 0.5, 0.35, isReducedMotionEnabled() ? 4 : 9, 0xd8a869, 2.4);
          const splinters = isReducedMotionEnabled() ? 4 : 9;
          for (let i = 0; i < splinters; i++) {
            host.spark(
              lx + (Math.random() - 0.5) * 0.7,
              ly + 0.6 + Math.random() * 0.5,
              chipGeo,
              i % 3 === 0 ? AUDITOR_CRIMSON : i % 2 === 0 ? 0xd8a869 : 0x7a4e2a,
              (Math.random() - 0.5) * 6.8,
              2.2 + Math.random() * 4.2,
              18,
              0.5 + Math.random() * 0.2,
              Math.random() * Math.PI,
              0.55,
              0.38,
            );
          }
          host.shakeAmount = Math.max(host.shakeAmount, 0.2);
        } else if (e.kind === 'gust') {
          host.spark(lx, ly + 0.55, impactGeo, 0xffd447, 0, 0, 0, 0.28, 0, 1.05, 1.05, 0.48);
          host.puff(lx, ly + 0.5, 0.28, isReducedMotionEnabled() ? 3 : 6, 0xe5be82, 2.0);
        } else {
          host.puff(lx, ly + 0.6, 0.3, 5, 0xe5be82, 1.4);
        }
        break;
      }
      case 'auditorForm27B': {
        const fx = toX(e.x);
        const fy = toY(e.y);
        host.spark(fx, fy + 0.4, impactGeo, AUDITOR_CRIMSON, 0, 0, 0, 0.48, 0, 2.0, 2.0, 0.72);
        host.puff(fx, fy + 0.3, 0.4, isReducedMotionEnabled() ? 4 : 8, 0xe63244, 2.2);
        const sheets = isReducedMotionEnabled() ? 4 : 10;
        for (let i = 0; i < sheets; i++) {
          host.spark(
            fx + (Math.random() - 0.5) * 1.0,
            fy + 0.4 + (Math.random() - 0.5) * 0.5,
            chipGeo,
            i % 3 === 0 ? AUDITOR_CRIMSON : i % 3 === 1 ? 0xfffaf0 : 0xffbe3d,
            (Math.random() - 0.5) * 6.4,
            1.8 + Math.random() * 3.8,
            6.2,
            0.75 + Math.random() * 0.3,
            Math.random() * Math.PI,
            0.76,
            0.44,
            0.8,
          );
        }
        host.shakeAmount = Math.max(host.shakeAmount, 0.22);
        break;
      }
      case 'garyDive': {
        const dx = toX(e.x);
        const dy = toY(e.y);
        host.spark(dx, dy + 0.25, impactGeo, FRIEND_MINT, 0, 0, 0, 0.36, 0, 1.35, 1.35, 0.62);
        host.puff(dx, dy + 0.15, 0.28, isReducedMotionEnabled() ? 3 : 6, 0x9ef5c8, 1.9);
        const chips = isReducedMotionEnabled() ? 3 : 6;
        for (let i = 0; i < chips; i++) {
          host.spark(
            dx + (Math.random() - 0.5) * 0.4,
            dy + 0.2 + Math.random() * 0.3,
            chipGeo,
            i % 2 === 0 ? FRIEND_MINT : 0xb8ffdb,
            -e.dir * (2.5 + Math.random() * 3.5),
            1.4 + Math.random() * 2.8,
            14,
            0.38 + Math.random() * 0.12,
            Math.random() * Math.PI,
            0.48,
            0.36,
          );
        }
        break;
      }
      case 'sunPull': {
        const sx = toX(e.x);
        const sy = toY(e.y);
        host.spark(sx, sy + 0.4, impactGeo, 0xffe066, 0, 0, 0, 0.44, 0, 1.65, 1.65, 0.68);
        host.goldenRise(sx, sy + 0.1, isReducedMotionEnabled() ? 4 : 9, 3.2);
        break;
      }
      case 'friendIntercept': {
        const ix = toX(e.x);
        const iy = toY(e.y);
        host.spark(ix, iy + 0.35, impactGeo, 0xffd447, 0, 0, 0, 0.4, 0, 1.55, 1.55, 0.65);
        host.puff(ix, iy + 0.3, 0.3, isReducedMotionEnabled() ? 3 : 7, FRIEND_MINT, 2.1);
        break;
      }
      case 'doubleBookingWarp': {
        const col = coopAccentHex(e.actor);
        host.puff(toX(e.fromX), toY(e.fromY) + 0.2, 0.32, isReducedMotionEnabled() ? 3 : 6, col, 1.8);
        const tx = toX(e.toX);
        const ty = toY(e.toY);
        host.burst(tx, ty - 0.6, 'light');
        host.spark(tx, ty + 0.35, impactGeo, col, 0, 0, 0, 0.44, 0, 1.75, 1.75, 0.72);
        host.puff(tx, ty + 0.25, 0.36, isReducedMotionEnabled() ? 4 : 10, col, 2.3);
        break;
      }
      case 'doubleBookingSabotage': {
        const col = coopAccentHex(e.attacker);
        const sx = toX(e.x);
        const sy = toY(e.y);
        host.spark(sx, sy + 0.35, impactGeo, col, 0, 0, 0, 0.5, 0, 2.1, 2.1, 0.8);
        host.fireworkBurst(sx, sy + 0.3, [col, 0xffffff, 0xff5a5a], isReducedMotionEnabled() ? 6 : 14, 5.4);
        host.shakeAmount = Math.max(host.shakeAmount, 0.32);
        break;
      }
      case 'doubleBookingWin': {
        const col = e.winner ? coopAccentHex(e.winner) : 0xffe46b;
        const wx = toX(e.x);
        const wy = toY(e.y);
        host.burst(wx, wy, 'light');
        host.goldenRise(wx, wy - 0.1, isReducedMotionEnabled() ? 5 : 14, 4.0);
        host.fireworkBurst(wx, wy + 0.4, [col, 0xffe46b, 0xffffff], isReducedMotionEnabled() ? 8 : 22, 7.6);
        break;
      }
      case 'boulderLanded':
        boulderLandedFx(host, e, sim);
        break;
      case 'pillar':
        pillarFx(host, e);
        break;
      case 'lightning': {
        const dampened = isReduceFlashesEnabled();
        host.puff(toX(e.x), toY(e.y), 0.4, dampened ? 2 : 6, dampened ? 0xe8d9a0 : 0xfff3a0, dampened ? 1.2 : 2.4);
        host.shakeAmount = Math.max(host.shakeAmount, dampened ? 0.1 : 0.35);
        break;
      }
      case 'shrine': {
        const sx = toX(e.x);
        const sy = toY(e.y);
        host.puff(sx, sy, -0.9, e.inStride ? 12 : 10, 0xfff3a0, e.inStride ? 1.9 : 1.5);
        if (e.inStride) host.goldenRise(sx, sy - 0.15, 8, 3.1);
        break;
      }
      case 'featherLanding':
        host.featherBurst(toX(e.x), toY(e.y));
        break;
      case 'zealTier':
        host.goldenRise(toX(e.x), toY(e.y) - 0.2, e.tier === 2 ? 10 : 5, e.tier === 2 ? 3.6 : 2.4);
        break;
      case 'respawn':
        host.burst(toX(e.x), toY(e.y)-.8, 'light');
        host.puff(toX(e.x), toY(e.y), 0, 8, 0xffffff, 1.5);
        break;
      case 'win': {
        if (sim.doubleBooking) break;
        const gx = toX(sim.gary.x);
        const gy = toY(sim.gary.y);
        host.burst(gx, gy, 'light');
        host.goldenRise(gx, gy - 0.1, isReducedMotionEnabled() ? 5 : 14, 4.0);
        const colors = [0xffe36a, 0xfff6c2, 0xffc532, 0xfffbf0];
        const count = isReducedMotionEnabled() ? 8 : 22;
        for (let i = 0; i < count; i++) {
          const s = 0.34 + Math.random() * 0.3;
          host.spawnStreak('chip', {
            x: gx + (Math.random() - 0.5) * 1.4,
            y: gy + 0.2 + Math.random() * 0.5,
            z: 0.75 + (Math.random() - 0.5) * 0.6,
            vx: (Math.random() - 0.5) * 5,
            vy: 3.2 + Math.random() * 4.5,
            vz: (Math.random() - 0.5) * 1.4,
            sx: s,
            sy: s,
            sz: s,
            color: colors[i % colors.length],
            opacity: 0.95,
            maxLife: 0.8 + Math.random() * 0.4,
            gravity: 8.5,
          });
        }
        break;
      }
      case 'sunBoop': {
        const superB = e.style === 'superBoop';
        const cosmic = e.style === 'cosmicDunk';
        const bonk = e.style === 'sunBonk';
        const calm = isReducedMotionEnabled();
        const porch = !!sim.audacity && e.count === 1;
        const power = sim.summitPerformance.boopPower;
        const direction = power ? sim.summitPerformance.direction : sim.gary.facing;
        const offset = summitContactOffset(power, e.count ?? (superB ? 3 : 1), porch);
        const sx = toX(e.x) + (bonk ? 0 : direction * offset.x);
        const sy = toY(e.y) + (bonk ? 0 : offset.y);
        const color = superB || bonk ? 0xffe46b : porch ? 0xfff6c2
          : power === 'nimbus' ? 0xbcf0ff : power === 'gust' ? 0xfffbf0
            : power === 'earth' ? 0xffbc68 : 0xffe46b;
        const accent = superB ? 1.08 : bonk || cosmic ? 0.84 : 0.68;
        host.spark(sx, sy, impactGeo, color, 0, 0, 0, calm ? 0.27 : 0.4, 0, accent, accent, 0.86);

        if (superB) {
          for (let i = 0; i < (calm ? 2 : 4); i++) {
            const a = i * Math.PI / (calm ? 1 : 2) + 0.11;
            host.spark(sx, sy, rayGeo, 0xffe46b, 0, 0, 0, 0.22, a, 0.10, i % 2 ? 0.038 : 0.061, 0.84);
          }
        }
        if (!calm && !bonk && !porch && !superB && (e.count ?? 1) === 1) {
          if (power === 'gust') {
            for (let i = 0; i < 3; i++) {
              // rayGeo is 16 units tall, so scaleY = 0.075 produces a crisp ~1.2-unit motion streak.
              host.spark(sx - direction * (0.15 + 0.15 * i), sy - 0.13 * i, rayGeo, color,
                direction * (1.4 + i * 0.3), 0.36, 0, 0.24, direction * 1.31, 0.075, 0.075, 0.72);
            }
          } else if (power === 'earth') {
            host.puff(sx, sy - 0.14, 0.31, 4, 0xe9b072, 1.36);
            host.spark(sx + 0.14, sy - 0.08, chipGeo, color, 0.78, 1.2, 4, 0.35, 0.3, 0.49, 0.49);
          } else if (power === 'nimbus') {
            host.puff(sx, sy - 0.12, 0.40, 5, color, 1.2);
            host.spark(sx - 0.27, sy + 0.23, impactGeo, 0xfff6c2, -0.36, 0.68, 0, 0.45, 0, 0.38, 0.38);
          } else if (power === 'tether') {
            for (let i = 0; i < 3; i++) {
              const a = -0.65 + i * 0.66;
              host.spark(sx + direction * Math.sin(a) * 0.38, sy + Math.cos(a) * 0.34, rayGeo, color,
                direction * Math.cos(a), -Math.sin(a), 0, 0.3, direction * (a + Math.PI / 2), 0.085, 0.045);
            }
          }
        }

        const palette = superB
          ? [0xffffff, 0xffe36a, 0xff5ca8, 0x5ef2ff, 0x7eff96, 0xff9b42]
          : cosmic ? [0xffe36a, 0xff6b6b, 0x66e0ff, 0xffffff]
            : bonk ? [0xff9d3b, 0xffd24a] : [color, 0xfff6c2, 0xfffbf0];
        const fullCount = superB ? 32 : cosmic && (e.count ?? 2) > 1 ? 20 : bonk ? 5 : 8;
        host.fireworkBurst(sx, sy, palette, calm ? Math.min(7, fullCount) : fullCount, superB ? 8.6 : 4.2);

        // 3x Super-Boop queues a 3-wave celebratory firework barrage across the summit sky!
        if (superB && !calm && host.quality !== 'low') {
          host.fireworkQueue.push(
            { delay: 0.24, x: sx - 2.6, y: sy + 1.1, palette: [0xffe36a, 0xff6b9d, 0x66e0ff, 0xffffff], count: 22 },
            { delay: 0.5, x: sx + 2.5, y: sy + 0.9, palette: [0x7eff96, 0xffe36a, 0xff9b42, 0xffffff], count: 22 },
          );
        }

        // Mountain-specific summit finale spectacles (driven declaratively by ThemeProfile.summitSpectacle).
        if (!bonk) {
          const spectacle = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).summitSpectacle;
          const flagSimX = sim.level.summitX - 125;
          const flagWorldX = toX(flagSimX);
          const flagGroundY = toY(sim.terrain.heightAt(flagSimX));
          if (spectacle === 'petals') {
            // Sunny Foothills: pastel picnic petal & bluebird spiral shower around the summit flag.
            host.fireworkBurst(
              flagWorldX,
              flagGroundY + 2.8,
              [0xffa6c9, 0x7fd8ff, 0xfff08a, 0x98e890, 0xffffff],
              16,
              5.8,
            );
          } else if (spectacle === 'lightning') {
            // Mt. Blunder: harmless golden victory lightning strikes the summit flagpole -> crackling sparkler!
            host.spark(flagWorldX, flagGroundY + 3.2, rayGeo, 0xffe870, 0, 0, 0, 0.45, Math.PI, 0.85, 1.3, 0.72);
            host.spark(flagWorldX, flagGroundY + 2.4, impactGeo, 0xfff6c2, 0, 0, 0, 0.48, 0, 1.8, 1.8, 0.74);
            host.flagSparklerPos = { x: flagWorldX, y: flagGroundY + 2.65 };
            host.flagSparklerUntil = sim.now + 2600;
          } else if (spectacle === 'aurora') {
            // Mt. Wipeout: shimmering emerald/cyan/violet ice-crystal firework starbursts.
            host.fireworkBurst(
              sx,
              sy + 0.6,
              [0x4cf5b5, 0x9a6bff, 0xa8f4ff, 0xffffff],
              18,
              7.6,
            );
          } else if (spectacle === 'volcano') {
            // Mt. Sizzle: staggered festive volcano firework geysers shooting up from behind the summit ridge!
            host.fireworkBurst(flagWorldX - 2.4, flagGroundY + 1.4, [0xff8c24, 0xffe066, 0xff5a2b, 0xffffff], 14, 6.2);
            if (!isReducedMotionEnabled() && host.quality !== 'low') {
              host.fireworkQueue.push(
                { delay: 0.2, x: flagWorldX + 3.2, y: flagGroundY + 1.8, palette: [0xff7a1a, 0xffe46b, 0xffc845, 0xffffff], count: 16 },
                { delay: 0.42, x: flagWorldX + 0.4, y: flagGroundY + 2.8, palette: [0xff621a, 0xfff3a8, 0xffaa33, 0xffffff], count: 18 },
              );
            }
          } else if (spectacle === 'solar') {
            // Mt. Mirage: Sun-Dial high-noon solar halo rings + golden sand-spark vortex!
            host.spark(sx, sy + 0.4, impactGeo, 0xffe478, 0, 0, 0, 0.48, 0, 1.38, 1.38, 0.66);
            host.spark(flagWorldX, flagGroundY + 2.6, impactGeo, 0x62f0ff, 0, 0, 0, 0.58, 0, 2.0, 2.0, 0.65);
            host.fireworkBurst(
              flagWorldX + 0.8,
              flagGroundY + 2.2,
              [0xffe066, 0xffaa33, 0x62f0ff, 0xfff6d0],
              18,
              6.8,
            );
            if (!isReducedMotionEnabled() && host.quality !== 'low') {
              host.fireworkQueue.push(
                { delay: 0.22, x: sx, y: sy + 0.4, palette: [0xffd24a, 0xffe88c, 0x62f0ff, 0xffffff], count: 16 },
              );
            }
          } else if (spectacle === 'grandFinale') {
            // Mt. Audacity Series Finale: petals + aurora + golden fireworks + double ring burst!
            host.spark(sx, sy, impactGeo, 0xffe478, 0, 0, 0, 0.45, 0, 1.15, 1.15, 0.66);
            host.spark(flagWorldX, flagGroundY + 2.6, rayGeo, 0xfff8cc, 0, 0, 0, 0.5, Math.PI, 1.0, 1.5, 0.75);
            host.fireworkBurst(
              sx,
              sy + 0.4,
              [0xffe066, 0x72f0ff, 0xff8fb8, 0x5ef2a8, 0xffffff],
              22,
              8.2,
            );
            if (!isReducedMotionEnabled() && host.quality !== 'low') {
              host.fireworkQueue.push(
                { delay: 0.18, x: flagWorldX - 2.0, y: flagGroundY + 2.4, palette: [0xffe066, 0xffa6c9, 0x72f0ff, 0xffffff], count: 18 },
                { delay: 0.36, x: flagWorldX + 2.4, y: flagGroundY + 2.6, palette: [0x4cf5b5, 0xffe46b, 0x9a6bff, 0xffffff], count: 18 },
                { delay: 0.56, x: sx, y: sy + 0.8, palette: [0xffe066, 0xfff8cc, 0xff9f40, 0xffffff], count: 22 },
              );
            }
          }
        }
        break;
      }
      case 'summitGag': {
        const gx = toX(e.x);
        const gy = toY(e.y);
        if (e.kind === 'moonBounce') {
          host.spark(gx, gy, impactGeo, 0x8ef4ff, 0, 0.4, 0, 0.42, 0, 1.05, 1.05, 0.6);
          host.fireworkBurst(gx, gy + 0.3, [0x8ef4ff, 0xffe46b, 0xffffff], 7, 3.2);
        } else if (e.kind === 'sunLasso') {
          host.spark(gx, gy, impactGeo, 0xffe066, 0, 0, 0, 0.45, 0, 1.6, 1.6, 0.62);
          host.goldenRise(gx, gy, isReducedMotionEnabled() ? 3 : 7, 3.4);
        } else if (e.kind === 'podiumLaunch') {
          host.spark(gx, gy, impactGeo, 0xffd24a, 0, 0.2, 0, 0.42, 0, 1.15, 1.15, 0.6);
          host.fireworkBurst(gx, gy + 0.4, [0xffd24a, 0xfff6c2, 0xff9f40], 7, 3.8);
        } else if (e.kind === 'goldenPinball') {
          host.spark(gx, gy, impactGeo, 0xffe066, 0, 0, 0, 0.48, 0, 2.0, 2.0, 0.65);
          host.fireworkBurst(gx, gy + 0.2, [0xffe066, 0xff9d3b, 0xffffff, 0xffd24a], 18, 7.2);
          host.shakeAmount = Math.max(host.shakeAmount, 0.22);
        }
        break;
      }
      case 'thud': {
        // Ragdoll bounce: dust, a bit of shake, and the odd small splat where he lands.
        const x = toX(e.x);
        const y = toY(e.y);
        const ground = toY(sim.terrain.heightAt(e.x));
        host.puff(x, y - 0.2, 0.3, Math.min(7, 2 + Math.floor(e.speed * 0.4)), 0xd9c8aa, 1.4);
        if (e.speed > 7.5 && host.thudSplats < 3 && Math.abs(y - ground) < 1.2) {
          host.thudSplats++;
          host.splat(x, ground, -sim.slopeAt(e.x), 'small');
        }
        host.shakeAmount = Math.max(host.shakeAmount, Math.min(0.3, e.speed * 0.025));
        break;
      }
      case 'boulderSpawn': {
        // Gravel dust puff bursting out of the uphill rock chute as a boulder drops.
        const x = toX(e.x);
        const y = toY(e.y);
        host.puff(x, y, 0.25, 6, 0x9e9282, 1.5);
        host.puff(x - 0.2, y + 0.1, 0.2, 4, 0xd9c8aa, 1.1);
        host.shakeAmount = Math.max(host.shakeAmount, 0.06);
        break;
      }
      case 'boulderSmash': {
        // Gravel and grit where the boulder was.
        const x = toX(e.x);
        const y = toY(e.y);
        const n = Math.round(6 + e.r * 0.4);
        host.puff(x, y, 0.3, n, 0x9a8f80, 2.6);
        host.puff(x, y, 0.3, Math.round(n / 2), 0xd9c8aa, 1.6);
        host.shakeAmount = Math.max(host.shakeAmount, 0.2);
        break;
      }
      case 'poof':
        // Cartoon corpse disposal.
        host.puff(toX(e.x), toY(e.y), 0.3, 12, 0xffffff, 2.2);
        break;
      case 'goatHit':
        host.puff(toX(e.x), toY(e.y), 0.3, e.kind === 'butt' ? 9 : 7, e.kind === 'butt' ? 0xf5efe0 : 0xcbc2b0, 2.4);
        host.shakeAmount = Math.max(host.shakeAmount, e.kind === 'butt' ? 0.28 : 0.18);
        break;
      case 'beeSwarm':
        host.puff(toX(e.x), toY(e.y), 0.35, e.kind === 'burst' ? 10 : 9, e.kind === 'burst' ? 0xffd84a : 0xfff5cc, e.kind === 'burst' ? 2.2 : 3.2);
        if (e.kind === 'burst') host.shakeAmount = Math.max(host.shakeAmount, 0.14);
        break;
      case 'hiveKnock':
        host.puff(toX(e.x), toY(e.y), 0.3, 8, 0xe8b23a, 2.1);
        host.shakeAmount = Math.max(host.shakeAmount, 0.16);
        break;
      case 'stampSlam':
        host.puff(toX(e.x), toY(e.y), 0.35, e.bounced ? 8 : 11, e.bounced ? 0xfffbf0 : 0xd62b3e, e.bounced ? 2.2 : 2.6);
        host.shakeAmount = Math.max(host.shakeAmount, e.bounced ? 0.16 : 0.3);
        break;
      case 'stampJam':
        host.spark(toX(e.x), toY(e.y), impactGeo, 0xffe066, 0, 0, 0, 0.42);
        host.puff(toX(e.x), toY(e.y), 0.3, 7, 0xfff2c2, 1.8);
        host.shakeAmount = Math.max(host.shakeAmount, 0.22);
        break;
      case 'tubeFlip':
        host.spark(toX(e.x), toY(e.y), impactGeo, e.route === 'express' ? 0x5ef2a8 : 0xff6b57, 0, 0, 0, 0.36);
        host.puff(toX(e.x), toY(e.y), 0.24, 5, e.route === 'express' ? 0xb8ffd8 : 0xffc2b8, 1.5);
        break;
      case 'tubeZip':
        host.puff(toX(e.x), toY(e.y), 0.32, 8, e.route === 'express' ? 0x7effbe : 0xffe29a, 2.4);
        break;
      case 'monitorPunt':
        host.spark(toX(e.x), toY(e.y), impactGeo, 0xffe066, 0, 0, 0, 0.4);
        host.puff(toX(e.x), toY(e.y), 0.3, 7, 0xfff8e6, 2.0);
        host.shakeAmount = Math.max(host.shakeAmount, 0.2);
        break;
      case 'monitorDaze':
        host.puff(toX(e.x), toY(e.y), 0.28, 7, 0xffe47a, 1.8);
        break;
      case 'zeroGEnter':
        host.spark(toX(e.x), toY(e.y), impactGeo, 0x8ef2ff, 0, 0, 0, 0.45);
        break;
      case 'flareErupt':
        host.puff(toX(e.x), toY(e.y), 0.35, 9, 0xffe47a, 2.2);
        host.shakeAmount = Math.max(host.shakeAmount, 0.16);
        break;
      case 'flareSuperheat':
        host.spark(toX(e.x), toY(e.y), impactGeo, 0xffd24a, 0, 0, 0, 0.45);
        host.puff(toX(e.x), toY(e.y), 0.35, 9, 0xffb830, 2.5);
        break;
      case 'synergy': {
        const x = toX(e.x);
        const y = toY(e.y);
        synergyBurst(host, x, y, e.kind);
        host.shakeAmount = Math.max(host.shakeAmount, e.kind === 'pondSplash' || e.kind === 'bullseye' ? 0.28 : 0.22);
        break;
      }
      case 'clutchSave': {
        const x = toX(e.x);
        const y = toY(e.y);
        host.spark(x, y - 0.35, impactGeo, 0xffe36a, 0, 0, 0, 0.48);
        host.spark(x, y - 0.35, rayGeo, 0xfff6c2, 0, 0, 0, 0.32);
        host.puff(x, y + 0.05, 0.4, isReducedMotionEnabled() ? 4 : 8, 0xffd65c, 2.4);
        host.goldenRise(x, y - 0.15, isReducedMotionEnabled() ? 4 : 9, 3.3);
        break;
      }
      case 'trialLaunch':
      case 'iceSurf':
        host.puff(toX(e.x), toY(e.y) + 0.12, 0.2, isReducedMotionEnabled() ? 3 : 7, 0xdff5ff, 2.1);
        break;
      case 'surfBrake':
        host.puff(toX(e.x), toY(e.y) + 0.12, 0.2, isReducedMotionEnabled() ? 4 : 9, 0xeaf9ff, 2.5);
        host.spark(toX(e.x), toY(e.y) + 0.1, impactGeo, 0xbfeaff, 0, 0, 0, 0.32, 0, 1, 1, 0.5);
        break;
      case 'nimbusSpawn':
        nimbusSpawnFx(host, e);
        break;
      case 'nimbusBounce':
        nimbusBounceFx(host, e);
        break;
      case 'alleyOop': {
        const ax = toX(e.x);
        const ay = toY(e.y);
        host.puff(ax, ay, 0.35, isReducedMotionEnabled() ? 4 : 7, 0xfff3b0, 2.1);
        host.goldenRise(ax, ay, 7, 3.2);
        break;
      }
      case 'snowballMount':
        host.puff(toX(e.x), toY(e.y), 0.3, isReducedMotionEnabled() ? 4 : 8, 0xf2f8ff, 2.2);
        break;
      case 'snowballBailout':
        host.puff(toX(e.x), toY(e.y), 0.35, isReducedMotionEnabled() ? 5 : 10, 0xe8f6ff, 2.8);
        host.goldenRise(toX(e.x), toY(e.y), 6, 2.8);
        break;
      case 'avalancheCrack':
        host.puff(toX(e.x), toY(e.y), 0.35, isReducedMotionEnabled() ? 6 : 12, 0xeef7ff, 3.0);
        host.shakeAmount = Math.max(host.shakeAmount, 0.32);
        break;
      case 'corniceCrack':
        host.puff(toX(e.x), toY(e.y) - 0.15, 0.25, isReducedMotionEnabled() ? 3 : 6, 0xdff2ff, 1.8);
        break;
      case 'corniceFall':
        host.puff(toX(e.x), toY(e.y) - 0.2, 0.3, isReducedMotionEnabled() ? 5 : 10, 0xe8f5ff, 2.6);
        host.shakeAmount = Math.max(host.shakeAmount, 0.2);
        break;
      case 'treeGroan':
        host.puff(toX(e.x), toY(e.y), 0.25, isReducedMotionEnabled() ? 3 : 5, 0xc89a66, 1.5);
        break;
      case 'treeFall':
        host.puff(toX(e.x), toY(e.y), 0.35, isReducedMotionEnabled() ? 6 : 12, 0xb87a42, 2.8);
        host.puff(toX(e.x), toY(e.y) + 0.2, 0.3, isReducedMotionEnabled() ? 4 : 8, 0xd9662c, 2.4);
        host.shakeAmount = Math.max(host.shakeAmount, 0.28);
        break;
      case 'snowballSmash': {
        const sx = toX(e.x);
        const sy = toY(e.y);
        const n = Math.round(7 + e.r * 0.32);
        host.puff(sx, sy, 0.3, n, 0xf4f9ff, 2.6);
        host.puff(sx, sy, 0.3, Math.round(n / 2), 0xbde8ff, 1.8);
        host.shakeAmount = Math.max(host.shakeAmount, 0.16);
        break;
      }
      case 'snowballBonk':
        host.puff(toX(e.x), toY(e.y), 0.3, 6, 0xf4f9ff, 1.9);
        break;
      case 'geyserRumble':
        host.puff(toX(e.x), toY(e.y) + 0.25, 0.2, 5, 0xdff8ff, 1.3);
        break;
      case 'geyserErupt': {
        const gx = toX(e.x);
        const gy = toY(e.y);
        host.puff(gx, gy + 0.5, 0.25, isReducedMotionEnabled() ? 5 : 10, 0xeefbff, 2.8);
        host.spark(gx, gy + 0.2, impactGeo, 0x7ef2ff, 0, 0.5, 0, 0.42, 0, 1, 1, 0.5);
        host.shakeAmount = Math.max(host.shakeAmount, 0.22);
        break;
      }
      case 'tetherSpawn':
        tetherSpawnFx(host, e);
        break;
      case 'tetherLatch':
        tetherLatchFx(host, e);
        break;
      case 'tetherRelease':
        tetherReleaseFx(host, e);
        break;
      case 'tetherSlingshot':
        tetherSlingshotFx(host, e);
        break;
      case 'lavaSplash': {
        const lx = toX(e.x);
        const ly = toY(e.y);
        host.puff(lx, ly + 0.15, 0.3, isReducedMotionEnabled() ? 4 : 8, 0xff6a1a, 2.4);
        host.puff(lx, ly + 0.25, 0.25, isReducedMotionEnabled() ? 2 : 5, 0xffc845, 2.0);
        break;
      }
      case 'chomperSnap': {
        const cx = toX(e.x);
        const cy = toY(e.y);
        host.puff(cx, cy, 0.3, e.clogged ? 9 : 6, e.clogged ? 0x9a8f80 : 0x35b86c, 2.2);
        host.shakeAmount = Math.max(host.shakeAmount, e.clogged ? 0.2 : 0.14);
        break;
      }
      case 'bridgeCrack': {
        const bx = toX(e.x);
        const by = toY(e.y);
        host.puff(bx, by - 0.1, 0.2, 5, 0x6b6068, 1.4);
        break;
      }
      case 'bridgeCollapse': {
        const bx = toX(e.x);
        const by = toY(e.y);
        host.puff(bx, by - 0.2, 0.25, isReducedMotionEnabled() ? 5 : 10, 0x524952, 2.5);
        host.shakeAmount = Math.max(host.shakeAmount, 0.22);
        break;
      }
      case 'chronoSpawn':
        chronoSpawnFx(host, e);
        break;
      case 'chronoPop':
        chronoPopFx(host, e);
        break;
      case 'chronoBank':
        chronoBankFx(host, e);
        break;
      case 'pendulumHit': {
        const px = toX(e.x);
        const py = toY(e.y);
        host.spark(px, py, impactGeo, 0xffd94a, 0, 0, 0, 0.42, 0, 1.4, 1.4, 0.65);
        host.puff(px, py, 0.32, isReducedMotionEnabled() ? 4 : 9, 0xf0be4a, 2.6);
        host.shakeAmount = Math.max(host.shakeAmount, 0.38);
        break;
      }
      case 'solarScorch': {
        const sx = toX(e.x);
        const sy = toY(e.y);
        host.spark(sx, sy, impactGeo, 0xfff2a6, 0, 0, 0, 0.45, 0, 1.5, 1.5, 0.72);
        host.puff(sx, sy, 0.3, isReducedMotionEnabled() ? 4 : 8, 0xffa828, 2.4);
        host.shakeAmount = Math.max(host.shakeAmount, 0.25);
        break;
      }
      case 'dustSurf': {
        const dx = toX(e.x);
        const dy = toY(e.y);
        host.puff(dx, dy, 0.35, isReducedMotionEnabled() ? 4 : 9, 0xf2c678, 2.8);
        host.spark(dx, dy, impactGeo, 0xffe066, 0, 0, 0, 0.4, 0, 1.35, 1.35, 0.56);
        break;
      }
      case 'dustFling': {
        const dx = toX(e.x);
        const dy = toY(e.y);
        host.puff(dx, dy, 0.35, isReducedMotionEnabled() ? 4 : 8, 0xd49254, 2.5);
        host.shakeAmount = Math.max(host.shakeAmount, 0.16);
        break;
      }
      case 'mushroomBounce': {
        const mx = toX(e.x);
        const my = toY(e.y);
        host.puff(mx, my, 0.3, isReducedMotionEnabled() ? 3 : 7, 0xffd26e, 2.2);
        host.spark(mx, my, impactGeo, 0xff7052, 0, 0, 0, 0.35, 0, 1.15, 1.15, 0.58);
        break;
      }
      case 'audacityBeat': {
        const ax = toX(e.x);
        const ay = toY(e.y);
        if (e.kind === 'auditorVoid') {
          // Juicy crimson ink splatter + expanding VOID shock ring + fluttering paperwork burst!
          host.spark(ax, ay + 0.1, impactGeo, 0xe6293b, 0, 0, 0, 0.52, 0, 2.2, 2.2, 0.72);
          host.puff(ax, ay + 0.2, 0.45, isReducedMotionEnabled() ? 5 : 10, 0xd92e3e, 2.6);
          const inkDrops = isReducedMotionEnabled() ? 6 : 14;
          for (let i = 0; i < inkDrops; i++) {
            const col = i % 3 === 0 ? 0x1a1c28 : i % 3 === 1 ? 0xc81d32 : 0xf03a4f;
            host.spark(
              ax + (Math.random() - 0.5) * 0.9,
              ay + 0.15 + Math.random() * 0.35,
              chipGeo,
              col,
              (Math.random() - 0.5) * 8.2,
              2.6 + Math.random() * 5.0,
              19,
              0.55 + Math.random() * 0.22,
              Math.random() * Math.PI,
              0.54,
              0.42,
              0.78,
            );
          }
          const sheets = isReducedMotionEnabled() ? 4 : 9;
          for (let i = 0; i < sheets; i++) {
            host.spark(
              ax + (Math.random() - 0.5) * 1.1,
              ay + 0.25 + Math.random() * 0.45,
              chipGeo,
              i % 2 === 0 ? 0xfffaf0 : 0xffe8b8,
              (Math.random() - 0.5) * 5.6,
              2.4 + Math.random() * 3.8,
              5.8,
              0.85 + Math.random() * 0.35,
              Math.random() * Math.PI,
              0.82,
              0.46,
              0.82,
            );
          }
          host.shakeAmount = Math.max(host.shakeAmount, 0.34);
        } else if (e.kind === 'auditorForm27B') {
          host.spark(ax, ay, impactGeo, 0xff3b30, 0, 0, 0, 0.48, 0, 2.0, 2.0, 0.74);
          host.puff(ax, ay + 0.1, 0.4, isReducedMotionEnabled() ? 4 : 8, 0xe63244, 2.2);
          const sheets = isReducedMotionEnabled() ? 5 : 10;
          for (let i = 0; i < sheets; i++) {
            host.spark(
              ax + (Math.random() - 0.5) * 1.0,
              ay + (Math.random() - 0.5) * 0.5,
              chipGeo,
              i % 3 === 0 ? 0xd92e3e : i % 3 === 1 ? 0xfffaf0 : 0xffbe3d,
              (Math.random() - 0.5) * 6.4,
              1.8 + Math.random() * 3.8,
              6.2,
              0.75 + Math.random() * 0.3,
              Math.random() * Math.PI,
              0.76,
              0.44,
              0.8,
            );
          }
          host.shakeAmount = Math.max(host.shakeAmount, 0.22);
        } else if (e.kind === 'finaleCaseClosed') {
          // Gleaming golden CASE CLOSED wax-seal sparkle burst beside the off-duty Auditor!
          host.spark(ax, ay + 1.4, impactGeo, 0xffe46b, 0, 0, 0, 0.62, 0, 2.6, 2.6, 0.85);
          host.goldenRise(ax, ay + 1.1, isReducedMotionEnabled() ? 5 : 14, 3.8);
          host.fireworkBurst(ax, ay + 1.5, [0xffe46b, 0xfff6c2, 0xffbe3d, 0xffffff, 0xe8485c], 20, 6.4);
          host.shakeAmount = Math.max(host.shakeAmount, 0.18);
        } else if (e.kind === 'finaleMoonSweat') {
          // Comic glossy cyan sweat-drop pop right beside the startled Crescent Moon!
          host.spark(ax, ay, impactGeo, 0x72e4ff, 0, 0, 0, 0.48, 0, 1.8, 1.8, 0.72);
          const drops = isReducedMotionEnabled() ? 4 : 9;
          for (let i = 0; i < drops; i++) {
            host.spark(
              ax + (Math.random() - 0.5) * 0.9,
              ay + (Math.random() - 0.5) * 0.5,
              chipGeo,
              i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x6ce0ff : 0xbcf2ff,
              (Math.random() - 0.5) * 5.2,
              2.2 + Math.random() * 3.2,
              11,
              0.55 + Math.random() * 0.22,
              Math.random() * Math.PI,
              0.52,
              0.68,
              0.76,
            );
          }
        } else if (e.kind === 'finaleStarShower') {
          host.spark(ax, ay, impactGeo, 0xffe46b, 0, 0, 0, 0.65, 0, 2.5, 2.5, 0.78);
          host.goldenRise(ax, ay - 0.5, isReducedMotionEnabled() ? 5 : 16, 4.2);
          host.fireworkBurst(ax, ay + 0.8, [0xffe066, 0xfff8cc, 0xff9f40, 0x7eff96, 0xffffff], 24, 8.2);
          if (!isReducedMotionEnabled() && host.quality !== 'low') {
            host.fireworkQueue.push(
              { delay: 0.32, x: ax - 3.2, y: ay + 1.5, palette: [0xffe066, 0xff8fb8, 0x72f0ff, 0xffffff], count: 20 },
              { delay: 0.68, x: ax + 3.4, y: ay + 1.8, palette: [0x5ef2a8, 0xffe46b, 0xffa6c9, 0xffffff], count: 20 },
            );
          }
        } else if (e.kind === 'finaleMoonRise') {
          host.spark(ax, ay, impactGeo, 0xbfd8ff, 0, 0, 0, 0.85, 0, 3.2, 3.2, 0.75);
          host.fireworkBurst(ax, ay, [0xdbeaff, 0xffe46b, 0x72f0ff, 0xffffff], 26, 8.6);
          if (!isReducedMotionEnabled() && host.quality !== 'low') {
            host.fireworkQueue.push(
              { delay: 0.45, x: ax - 5.4, y: ay - 0.6, palette: [0xffe066, 0xff6b9d, 0xffffff, 0x72f0ff], count: 22 },
              { delay: 0.95, x: ax + 2.2, y: ay + 1.2, palette: [0x7eff96, 0xffe46b, 0xdbeaff, 0xffffff], count: 24 },
              { delay: 1.55, x: ax - 2.4, y: ay + 1.6, palette: [0xffe066, 0xfff8cc, 0xff8fb8, 0x72f0ff, 0xffffff], count: 28 },
            );
          }
        }
        break;
      }
      case 'powderLand': {
        const px = toX(e.x);
        const py = toY(e.y);
        host.puff(px, py, 0.38, isReducedMotionEnabled() ? 5 : 12, 0xf4fbff, 2.6);
        break;
      }
      case 'resortBeat': {
        const bx = toX(e.x);
        const by = toY(e.y);
        switch (e.kind) {
          case 'sledMount':
          case 'chairMount':
            host.puff(bx, by - 0.1, 0.25, isReducedMotionEnabled() ? 3 : 6, 0xe8f7ff, 1.8);
            break;
          case 'ravineLaunch':
            host.puff(bx - 0.25, by - 0.15, 0.3, isReducedMotionEnabled() ? 4 : 9, 0xdcf4ff, 2.4);
            break;
          case 'hutSmash': {
            // Slapstick cabin-swallow: dark chimney soot + warm honey lantern sparks + wood shingles!
            host.puff(bx, by + 0.35, 0.45, isReducedMotionEnabled() ? 5 : 11, 0x3f434e, 2.6);
            host.puff(bx, by + 0.25, 0.42, isReducedMotionEnabled() ? 4 : 8, 0xf2f8ff, 2.4);
            const n = isReducedMotionEnabled() ? 4 : 10;
            for (let i = 0; i < n; i++) {
              host.spark(
                bx + (Math.random() - 0.5) * 1.1,
                by + 0.2 + Math.random() * 0.5,
                chipGeo,
                i % 3 === 0 ? 0xffb634 : i % 3 === 1 ? 0xe63344 : 0x8f5532,
                (Math.random() - 0.5) * 7.5,
                3.2 + Math.random() * 4.5,
                14,
                0.65 + Math.random() * 0.3,
                Math.random() * Math.PI,
                0.72,
                0.45,
              );
            }
            host.shakeAmount = Math.max(host.shakeAmount, 0.42);
            break;
          }
          case 'ballCrack':
            host.puff(bx, by + 0.2, 0.4, isReducedMotionEnabled() ? 5 : 10, 0xd8f6ff, 2.8);
            host.spark(bx, by + 0.1, impactGeo, 0x7ce2ff, 0, 0, 0, 0.32, 0, 1.35, 1.35, 0.65);
            break;
          case 'floeBreak':
          case 'riverBreak': {
            // Tall icy splash column + flying turquoise shards.
            host.puff(bx, by + 0.15, 0.42, isReducedMotionEnabled() ? 5 : 11, 0xc9f1ff, 2.8);
            const drops = isReducedMotionEnabled() ? 4 : 10;
            for (let i = 0; i < drops; i++) {
              host.spark(
                bx + (Math.random() - 0.5) * 1.2,
                by + 0.1,
                chipGeo,
                i % 2 ? 0xffffff : 0x55caf2,
                (Math.random() - 0.5) * 5.6,
                4.5 + Math.random() * 4.8,
                16,
                0.58 + Math.random() * 0.25,
                Math.random() * Math.PI,
                0.58,
                0.48,
              );
            }
            host.shakeAmount = Math.max(host.shakeAmount, 0.34);
            break;
          }
          case 'chairSnap': {
            host.spark(bx, by, impactGeo, 0xffea70, 0, 0, 0, 0.36, 0, 1.65, 1.65, 0.9);
            host.fireworkBurst(bx, by, [0xffe066, 0xff8235, 0xe63344, 0xffffff], 14, 8.2);
            host.shakeAmount = Math.max(host.shakeAmount, 0.55);
            break;
          }
          case 'chairSave':
            host.fireworkBurst(bx, by, [0xffd84d, 0xffffff, 0x8ef0ff], 10, 6.2);
            break;
          case 'flipLaunch':
            host.puff(bx, by - 0.1, 0.3, isReducedMotionEnabled() ? 4 : 9, 0xbef2ff, 2.6);
            break;
          case 'flipStomp':
            host.puff(bx, by, 0.45, isReducedMotionEnabled() ? 6 : 14, 0xf6fdff, 3.1);
            host.fireworkBurst(bx, by + 0.35, [0xffb634, 0xe63344, 0x16cbb7, 0xffffff], 16, 7.6);
            host.shakeAmount = Math.max(host.shakeAmount, 0.3);
            break;
          case 'flipFlub':
            host.puff(bx, by + 0.1, 0.45, isReducedMotionEnabled() ? 5 : 12, 0xf0f9ff, 2.8);
            break;
          case 'avalancheRockDrop': {
            host.puff(bx, by + 0.35, 0.72, isReducedMotionEnabled() ? 6 : 14, 0xf2fbff, 3.4);
            host.spark(bx, by + 0.25, impactGeo, 0x9ceeff, 0, 0, 0, 0.42, 0, 1.85, 1.85, 0.72);
            const chips = isReducedMotionEnabled() ? 4 : 10;
            for (let i = 0; i < chips; i++) {
              host.spark(
                bx + (Math.random() - 0.5) * 0.9,
                by + 0.2,
                chipGeo,
                i % 3 === 0 ? 0x4b5c74 : i % 3 === 1 ? 0x7a90ab : 0xf4fbff,
                1.2 + Math.random() * 5.2,
                3.4 + Math.random() * 4.4,
                16,
                0.6 + Math.random() * 0.28,
                Math.random() * Math.PI,
                0.65,
                0.55,
              );
            }
            host.shakeAmount = Math.max(host.shakeAmount, 0.38);
            break;
          }
          case 'avalancheStart':
            host.puff(bx, by + 0.5, 0.85, isReducedMotionEnabled() ? 6 : 15, 0xf4fbff, 3.6);
            host.shakeAmount = Math.max(host.shakeAmount, 0.52);
            break;
          case 'avalancheRunout': {
            // Dramatic payoff plume & tumbling snow/rock spray erupting out of the termination crevasse!
            host.puff(bx - 1.2, by + 0.9, 1.2, isReducedMotionEnabled() ? 8 : 20, 0xf4fbff, 4.6);
            host.puff(bx - 0.4, by + 1.4, 0.95, isReducedMotionEnabled() ? 6 : 14, 0xbfeaff, 3.8);
            host.spark(bx - 0.8, by + 0.6, impactGeo, 0xd8f6ff, 0, 0, 0, 0.62, 0, 2.8, 2.8, 0.78);
            const bits = isReducedMotionEnabled() ? 5 : 14;
            for (let i = 0; i < bits; i++) {
              host.spark(
                bx - 1.5 + (Math.random() - 0.5) * 2.4,
                by + 0.4,
                chipGeo,
                i % 4 === 0 ? 0x3b4d63 : i % 4 === 1 ? 0x175f63 : 0xf4fbff,
                (Math.random() - 0.35) * 6.8,
                5.2 + Math.random() * 5.8,
                13,
                0.85 + Math.random() * 0.4,
                Math.random() * Math.PI,
                0.82,
                0.62,
              );
            }
            host.shakeAmount = Math.max(host.shakeAmount, 0.56);
            break;
          }
          case 'bridgeLaunch':
            host.fireworkBurst(bx, by - 0.15, [0x8f5532, 0xc28a52, 0xf2fbff, 0x38c6e8], 10, 6.8);
            host.shakeAmount = Math.max(host.shakeAmount, 0.32);
            break;
          case 'finishGate': {
            // Twin race-palette confetti cannons shooting up from both gate finials!
            const palette = [0xe63344, 0xffb634, 0x38c6e8, 0xffffff];
            const perSide = isReducedMotionEnabled() ? 10 : 20;
            for (const side of [-1, 1] as const) {
              const px = bx + side * 2.55;
              const py = by + 4.9;
              host.spark(px, py, impactGeo, 0xffe470, 0, 0, 0, 0.36, 0, 1.35, 1.35, 1.15);
              for (let i = 0; i < perSide; i++) {
                const col = palette[i % palette.length];
                host.spark(
                  px + (Math.random() - 0.5) * 0.5,
                  py + (Math.random() - 0.5) * 0.3,
                  chipGeo,
                  col,
                  side * (1.2 + Math.random() * 4.2) + (Math.random() - 0.5) * 3.4,
                  4.8 + Math.random() * 4.8,
                  7.2,
                  1.15 + Math.random() * 0.45,
                  Math.random() * Math.PI,
                  1.15,
                  0.68,
                  1.2,
                );
              }
            }
            host.puff(bx, by + 0.5, 0.5, isReducedMotionEnabled() ? 5 : 10, 0xf6ffff, 2.8);
            break;
          }
        }
        break;
      }
    }
  }
}

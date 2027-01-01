import Matter from 'matter-js';
import { BLUNDER as B, POWERS, SYNERGY } from '../config';
import { FallingTree, Goat, StormCloud } from '../hazards';
import { blunder } from '../levels/mt-blunder';
import { CAUSES } from '../lines';
import { clamp, type BlunderDebrisKind, type BlunderHost } from './types';

const { Body } = Matter;

// ------------------------------------------------------------------ Act 5: Stalking Supercell & Summit Weather-Vane

export function gustSupercell(h: BlunderHost, x: number, y: number, dx: number, strength: number): void {
  if (h.supercellState === 'idle' || h.supercellState === 'dissipated') return;
  const reach = POWERS.gust.radius + 95;
  const scAlt = h.supercellState === 'locking' ? 275 : h.supercellYielding ? 410 : 300;
  const scY = h.ridgeGroundY(h.supercellX) - scAlt;
  const hitCloud = Math.hypot(h.supercellX - x, scY - y) < reach + 165;
  if (hitCloud) {
    h.supercellPushVx = clamp(h.supercellPushVx + dx * strength * 1.45, -18, 18);
    h.supercellGustRecoil = Math.min(1, h.supercellGustRecoil + 0.85);
    h.spray(h.supercellX, scY + 24, 'spark', 6, dx * 6);
    h.spray(h.supercellX, scY + 32, 'water', 5, dx * 5);
    if (h.supercellState === 'locking') {
      h.supercellTargetX = clamp(
        h.supercellTargetX + dx * strength * 24,
        blunder.supercell.startX + 40,
        blunder.supercell.vaneTriggerX - 20,
      );
      if (!h.supercellTargetPinned) {
        h.sim.message('Gust deflected the storm lock!', 1600);
      }
      h.supercellTargetPinned = true;
    }
  } else if (
    h.supercellState === 'locking' &&
    h.sim.garys.some((gr) => gr.alive && Math.hypot(gr.x - x, gr.y - y) < reach)
  ) {
    // Dodging with a Gust on either Gary freezes auto-tracking so the reticle doesn't rubber-band back onto them.
    h.supercellTargetPinned = true;
  }
}

export function tickSupercell(h: BlunderHost, now: number): void {
  const aliveOnRidge = h.sim.garys.filter(
    (gr) => gr.alive && gr.x >= blunder.supercell.startX - 80 && gr.x <= blunder.supercell.vaneTriggerX + 60,
  );
  const g =
    aliveOnRidge.length > 0
      ? aliveOnRidge.reduce((best, cur) =>
          Math.abs(cur.x - h.supercellX) < Math.abs(best.x - h.supercellX) ? cur : best,
        )
      : h.sim.gary;
  h.previousSupercellX = h.supercellX;

  if (h.supercellState === 'dissipated') {
    h.supercellRodLocked = null;
    h.supercellYielding = false;
    return;
  }

  // Activate once Gary crosses onto Thunderhead Ridge
  if (h.supercellState === 'idle') {
    h.supercellRodLocked = null;
    h.supercellYielding = false;
    if (g.alive && g.x >= blunder.supercell.startX) {
      h.supercellState = 'stalking';
      h.supercellX = h.previousSupercellX = g.x + 140;
      h.supercellNextLockAt = now + 1500;
      g.say('ooh buzzy sky!!', 1500, 'lure');
    }
    return;
  }

  // Summit Weather-Vane Finale!
  if (g.alive && g.x >= blunder.supercell.vaneTriggerX && h.vaneStruckAt < 0) {
    h.vaneStruckAt = now;
    h.supercellState = 'dissipated';
    h.supercellRodLocked = null;
    h.supercellYielding = false;
    const vx = blunder.supercell.vaneX;
    const vy = h.sim.heightAt(vx);
    h.supercellX = vx;
    h.spray(vx, vy - 70, 'spark', 18, 0);
    h.spray(vx, vy - 24, 'wood', 8, 4);
    h.sim.emit({
      type: 'lightning',
      x: vx,
      y: vy - 80,
      hitGary: false,
    });
    g.ignoreImpactUntil = now + 900;
    Body.setVelocity(g.body, { x: B.vaneLaunchVx, y: -B.vaneLaunchVy });
    g.say('wheee!!', 1400, 'thanks');
    h.sim.message('Weather-Vane Launch! Storm shattered!', 2600);
    return;
  }

  if (!g.alive) {
    h.supercellRodLocked = null;
    return;
  }

  const underStaticStorm = h.sim
    .hazardsOf(StormCloud)
    .some((s) => Math.abs(g.x - s.x) < 235);
  h.supercellYielding = underStaticStorm && h.supercellState === 'stalking';

  // Track slightly ahead of Gary (or trail higher/wider when yielding to a static StormCloud) + player Gust shove!
  const lead = h.supercellYielding ? -75 : 105;
  const desiredX = clamp(g.x + lead, blunder.supercell.startX, blunder.supercell.vaneX);
  h.supercellX = clamp(
    h.supercellX + (desiredX - h.supercellX) * 0.055 + h.supercellPushVx,
    blunder.supercell.startX - 40,
    blunder.supercell.vaneX + 40,
  );
  h.supercellPushVx *= 0.86;
  h.supercellGustRecoil *= 0.9;

  if (h.supercellState === 'stunned') {
    h.supercellRodLocked = null;
    if (now >= h.supercellStunnedUntil) {
      h.supercellState = 'stalking';
      h.supercellNextLockAt = now + 1400;
    }
    return;
  }

  if (h.supercellState === 'striking') {
    h.supercellRodLocked = null;
    if (now - h.supercellStrikeAt > 380) {
      h.supercellRodPos = null;
      h.supercellArcTarget = null;
      h.supercellState = now < h.supercellStunnedUntil ? 'stunned' : 'stalking';
    }
    return;
  }

  if (h.supercellState === 'stalking') {
    h.supercellRodLocked = null;
    if (!underStaticStorm && now >= h.supercellNextLockAt && g.x < blunder.supercell.vaneTriggerX - 80) {
      h.supercellState = 'locking';
      h.supercellLockAt = now;
      h.supercellTargetPinned = false;
      h.supercellTargetX = clamp(g.x + Math.max(70, g.body.velocity.x * 58), blunder.supercell.startX + 60, blunder.supercell.vaneTriggerX - 30);
    }
    return;
  }

  // Locking -> fire targeted bolt after supercellTelegraphMs (>= 1.48 s!)
  if (h.supercellState === 'locking') {
    // Gently track Gary during the first half of the lock UNLESS a player Gust already deflected or dodged it!
    if (!h.supercellTargetPinned && now - h.supercellLockAt < B.supercellTelegraphMs * 0.45) {
      h.supercellTargetX += (g.x + 55 - h.supercellTargetX) * 0.08;
    }
    // Live rod-catch preview so the renderer snaps a crackling tether onto an Earth pillar immediately!
    const rod = h.sim.powers.pillars
      .filter((p) => p.phase !== 'sink' && p.h > 24 && Math.abs(p.x - h.supercellTargetX) <= B.supercellRodRadius)
      .sort((a, b) => Math.abs(a.x - h.supercellTargetX) - Math.abs(b.x - h.supercellTargetX))[0];
    h.supercellRodLocked = rod ? { x: rod.x, y: rod.baseY - rod.h } : null;
    if (now - h.supercellLockAt >= B.supercellTelegraphMs) {
      fireSupercellBolt(h, now);
    }
  }
}

function fireSupercellBolt(h: BlunderHost, now: number): void {
  const tx = h.supercellTargetX;
  const ty = h.ridgeGroundY(tx);

  h.supercellState = 'striking';
  h.supercellStrikeAt = now;
  h.supercellNextLockAt = now + B.supercellPeriodMs;
  h.supercellRodPos = null;
  h.supercellArcTarget = null;

  // 1. Check Earth pillars within rod radius -> CATCH BOLT, STUN SUPERCELL, ARC CHAIN-LIGHTNING!
  const rod = h.sim.powers.pillars
    .filter((p) => p.phase !== 'sink' && p.h > 24 && Math.abs(p.x - tx) <= B.supercellRodRadius)
    .sort((a, b) => Math.abs(a.x - tx) - Math.abs(b.x - tx))[0];

  if (rod) {
    const rodTopY = rod.baseY - rod.h;
    h.supercellRodPos = { x: rod.x, y: rodTopY };
    h.supercellStunnedUntil = now + B.supercellStunMs;
    // Electrify briefly (1.6 s) so the rod crackles & arcs cleanly without trapping Gary behind a permanent wall.
    h.sim.powers.electrifyPillar(rod.body, 1600);
    h.spray(rod.x, rodTopY, 'spark', 14, 0);
    h.sim.emit({ type: 'lightning', x: rod.x, y: rodTopY, hitGary: false });
    h.sim.emit({ type: 'hazardCounter', hazard: 'storm', hazardId: -1, power: 'earth', outcome: 'rod', x: rod.x, y: rodTopY });
    h.sim.emit({ type: 'synergy', kind: 'lightningRod', x: rod.x, y: rodTopY, refund: SYNERGY.lightningRodRefund });

    // Arc chain-lightning from the electrified rod into nearby Falling Tree or Goat!
    const nearTree = h.sim.hazardsOf(FallingTree).find(
      (t) => (t.state === 'standing' || t.state === 'groaning') && Math.abs(t.x - rod.x) <= B.supercellArcRadius,
    );
    if (nearTree) {
      h.supercellArcTarget = { x: nearTree.x, y: nearTree.baseY - 70 };
      nearTree.strikeByLightning(now);
    } else {
      const nearGoat = h.sim.hazardsOf(Goat).find(
        (goat) => !goat.dazed(now) && Math.abs(goat.x - rod.x) <= B.supercellArcRadius,
      );
      if (nearGoat) {
        h.supercellArcTarget = { x: nearGoat.x, y: nearGoat.body.position.y };
        nearGoat.daze(now, 'Chain Lightning!');
      }
    }
    return;
  }

  // 2. Unprotected strike on the ground reticle (kills every Gary inside strike radius!)
  h.spray(tx, ty - 10, 'spark', 14, 0);
  h.spray(tx, ty - 8, 'rock', 6, 0);
  const victims = h.sim.garys.filter(
    (gr) => gr.alive && Math.abs(gr.x - tx) <= B.supercellStrikeRadius && Math.abs(gr.y - ty) <= 120,
  );
  h.sim.emit({ type: 'lightning', x: tx, y: ty, hitGary: victims.length > 0 });
  for (const v of victims) {
    h.sim.killGary(v.line(CAUSES.zapped), 'zapped', v);
  }
}

// ------------------------------------------------------------------ Debris Pool

export function sprayDebris(
  h: BlunderHost,
  x: number,
  y: number,
  kind: BlunderDebrisKind,
  count = 8,
  biasVx = 0,
): void {
  const now = h.sim.now;
  const spark = kind === 'spark';
  const water = kind === 'water';
  const leaf = kind === 'leaf' || kind === 'straw';
  const heavy = kind === 'rock' || kind === 'apple' || kind === 'honey';
  for (let i = 0; i < count; i++) {
    const seed = h.sim.random();
    const spread = (h.sim.random() - 0.5) * (spark ? 12 : water ? 8.5 : 10.5);
    const vx = biasVx * (0.45 + h.sim.random() * 0.65) + spread;
    const vy = spark
      ? -2.2 - h.sim.random() * 8.2
      : water
        ? -3.6 - h.sim.random() * 6.0
        : leaf
          ? -2.2 - h.sim.random() * 4.2
          : heavy
            ? -3.4 - h.sim.random() * 6.6
            : -3.2 - h.sim.random() * 6.8;
    h.debris.push({
      x: x + (h.sim.random() - 0.5) * 28,
      y: y - h.sim.random() * 26,
      vx,
      vy,
      angle: spark ? Math.atan2(vy, vx) : h.sim.random() * Math.PI * 2,
      spin: spark ? 0 : (h.sim.random() - 0.5) * (leaf ? 0.22 : 0.44),
      size: 0.72 + seed * 0.58,
      seed,
      born: now,
      life: spark ? 280 + seed * 160 : water ? 520 + seed * 260 : leaf ? 1250 + seed * 450 : 860 + seed * 440,
      kind,
    });
  }
  if (h.debris.length > 72) h.debris.splice(0, h.debris.length - 72);
}

export function tickDebris(h: BlunderHost, now: number): void {
  for (let i = h.debris.length - 1; i >= 0; i--) {
    const d = h.debris[i];
    if (now - d.born >= d.life) {
      h.debris.splice(i, 1);
      continue;
    }
    const drag = d.kind === 'leaf' || d.kind === 'straw' ? 0.94 : d.kind === 'spark' ? 0.92 : 0.985;
    const grav = d.kind === 'leaf' || d.kind === 'straw' ? 0.08 : d.kind === 'spark' ? 0.14 : 0.36;
    d.vx *= drag;
    d.vy = d.vy * drag + grav;
    d.x += d.vx;
    d.y += d.vy;
    d.angle += d.spin;
    const ground = h.sim.heightAt(d.x);
    if (d.y > ground - 4 && d.vy > 0 && d.kind !== 'water' && d.kind !== 'spark') {
      d.y = ground - 4;
      d.vy *= d.kind === 'apple' ? -0.45 : -0.25;
      d.vx *= 0.72;
    }
  }
}

export function resetSupercell(h: BlunderHost, startX: number): void {
  h.supercellState = startX > blunder.supercell.vaneTriggerX ? 'dissipated' : 'idle';
  const scX = Math.max(blunder.supercell.startX + 120, startX + 90);
  h.supercellX = h.previousSupercellX = scX;
  h.supercellTargetX = scX;
  h.supercellLockAt = -Infinity;
  h.supercellStrikeAt = -Infinity;
  h.supercellNextLockAt = h.sim.now + 1800;
  h.supercellStunnedUntil = -Infinity;
  h.supercellRodPos = null;
  h.supercellArcTarget = null;
  h.supercellRodLocked = null;
  h.supercellYielding = false;
  h.supercellPushVx = 0;
  h.supercellGustRecoil = 0;
  h.supercellTargetPinned = false;
  h.vaneStruckAt = startX > blunder.supercell.vaneX + 80 ? 0 : -Infinity;
}

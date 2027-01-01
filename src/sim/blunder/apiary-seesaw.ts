import Matter from 'matter-js';
import { BLUNDER as B, CAT, SYNERGY } from '../config';
import { Bear, Goat } from '../hazards';
import { blunder } from '../levels/mt-blunder';
import { clamp, type BlunderHost } from './types';

const { Body } = Matter;

/** Create the real physical walkable plank for the Act 2A Seesaw Crag. */
export function createSeesawBody(pivotY: number): Matter.Body {
  const body = Matter.Bodies.rectangle(
    blunder.seesaw.pivotX,
    pivotY,
    blunder.seesaw.halfSpan * 2 + 12,
    14,
    {
      isStatic: true,
      label: 'blunderSeesaw',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    },
  );
  body.friction = 0.65;
  return body;
}

export function resetApiary(h: BlunderHost, startX: number): void {
  h.apiaryFenceBrokenAt = startX > blunder.apiary.fenceX + 120 ? 0 : -Infinity;
  h.honeyShedBrokenAt = startX > blunder.apiary.shedX + 140 ? 0 : -Infinity;
}

export function resetSeesaw(h: BlunderHost, startX: number): void {
  h.seesawAngle = h.previousSeesawAngle = -0.32;
  h.seesawOmega = 0;
  h.seesawLaunchedAt = -Infinity;
  h.seesawWarned = startX > blunder.seesaw.pivotX + blunder.seesaw.halfSpan;
  h.seesawPivotY = h.sim.heightAt(blunder.seesaw.pivotX) - 20;
  Body.setPosition(h.seesawBody, { x: blunder.seesaw.pivotX, y: h.seesawPivotY });
  Body.setAngle(h.seesawBody, h.seesawAngle);
}

// ------------------------------------------------------------------ Act 1A: Apiary Yard

export function tickApiary(h: BlunderHost, now: number): void {
  const g = h.sim.gary;
  if (h.apiaryFenceBrokenAt < 0 && g.alive && Math.abs(g.x - blunder.apiary.fenceX) < 34) {
    h.apiaryFenceBrokenAt = now;
    const fy = h.sim.heightAt(blunder.apiary.fenceX);
    h.spray(blunder.apiary.fenceX, fy - 24, 'wood', 10, Math.max(3, g.body.velocity.x * 1.4));
    h.spray(blunder.apiary.fenceX, fy - 20, 'honey', 4, 2);
    h.sim.emit({ type: 'powderLand', x: blunder.apiary.fenceX, y: fy });
  }
  if (h.honeyShedBrokenAt < 0) {
    for (const bear of h.sim.hazardsOf(Bear)) {
      if (Math.abs(bear.x - blunder.apiary.shedX) < 160 && bear.scared(now)) {
        breakHoneyShed(h, now, 5);
        break;
      }
    }
  }
}

export function breakHoneyShed(h: BlunderHost, now: number, biasVx: number): void {
  if (h.honeyShedBrokenAt >= 0) return;
  h.honeyShedBrokenAt = now;
  const sx = blunder.apiary.shedX;
  const sy = h.sim.heightAt(sx);
  h.spray(sx, sy - 38, 'wood', 12, biasVx);
  h.spray(sx, sy - 54, 'shingle', 8, biasVx * 0.7);
  h.spray(sx, sy - 26, 'honey', 10, biasVx * 0.5);
  h.sim.emit({ type: 'boulderSmash', x: sx, y: sy - 30, r: 30 });
}

// ------------------------------------------------------------------ Act 2A: Seesaw Crag

export function triggerSeesawCatapult(h: BlunderHost, now: number): void {
  h.seesawLaunchedAt = now;
  h.seesawOmega = 0.24;
  const py = h.sim.heightAt(blunder.seesaw.pivotX);
  h.spray(blunder.seesaw.padX, py - 18, 'wood', 10, -2);
  h.spray(blunder.seesaw.padX, py - 12, 'rock', 6, 0);
  h.sim.emit({ type: 'boulderSmash', x: blunder.seesaw.padX, y: py - 16, r: 26 });

  // Launch Goat #1 if near the seesaw or right uphill of it!
  for (const goat of h.sim.hazardsOf(Goat)) {
    if (Math.abs(goat.x - blunder.seesaw.pivotX) < 300) {
      Body.setVelocity(goat.body, { x: B.seesawLaunchVx * 1.15, y: -B.seesawLaunchVy });
      goat.daze(now, 'Seesaw Catapult!');
      h.sim.emit({ type: 'synergy', kind: 'ricochet', x: goat.x, y: goat.body.position.y, refund: SYNERGY.ricochetRefund });
    }
  }

  // Or launch any Gary forward in a high arc right over Goat #1 if standing on the left half of the seesaw!
  for (const g of h.sim.garys) {
    if (g.alive && g.x >= blunder.seesaw.pivotX - blunder.seesaw.halfSpan - 25 && g.x <= blunder.seesaw.pivotX + 25) {
      g.ignoreImpactUntil = now + 850;
      g.ecoLaunchUntil = now + 1100;
      Body.setVelocity(g.body, { x: B.seesawLaunchVx * 1.1, y: -B.seesawLaunchVy * 0.85 });
      g.say('wheee!!', 1200, 'thanks');
    }
  }
}

export function tickSeesaw(h: BlunderHost, now: number): void {
  h.previousSeesawAngle = h.seesawAngle;
  const px = blunder.seesaw.pivotX;
  const half = blunder.seesaw.halfSpan;
  const onPlank = h.sim.garys.find((gr) => gr.alive && Math.abs(gr.x - px) <= half + 18);
  // Rest tilted left-down so Gary rolls smoothly onto the plank while the right bullseye target sticks high up in the air.
  let targetAngle = -0.32 + Math.sin(now * 0.0022) * 0.025;
  if (onPlank) {
    const frac = clamp((onPlank.x - px) / half, -1, 1);
    // Left half keeps the entry tip kissing the hillside; crossing past pivot tilts right end down to exit onto the slope.
    targetAngle = frac < 0 ? -0.32 - (1 + frac) * 0.02 : -0.26 + frac * 0.28;
    if (!h.seesawWarned && frac < -0.1) {
      h.seesawWarned = true;
      onPlank.say('ooh seesaw!!', 1300, 'lure');
    }
  } else {
    // If Goat #1 steps onto the uphill end, its weight dips the right end slightly.
    const goat1 = h.sim.hazardsOf(Goat).find((gt) => Math.abs(gt.x - px) < half + 30);
    if (goat1) {
      targetAngle = -0.06;
    }
  }
  h.seesawOmega += (targetAngle - h.seesawAngle) * 0.1;
  h.seesawOmega *= 0.82;
  h.seesawAngle = clamp(h.seesawAngle + h.seesawOmega, -0.36, 0.24);
  Body.setPosition(h.seesawBody, { x: px, y: h.seesawPivotY });
  Body.setAngle(h.seesawBody, h.seesawAngle);
}

import Matter from 'matter-js';
import { AUDACITY, CAT, GARY } from '../config';
import { audacity } from '../levels/mt-audacity';
import { CAUSES, LINES } from '../lines';
import type { Sim } from '../sim';
import {
  GRAVITY_BARK_COOLDOWN_MS,
  type AudacityHost,
  type GravityOfficeState,
  type OfficeFurnitureState,
} from './types';

export function createOfficeState(): GravityOfficeState {
  return {
    active: false,
    phase: 'on',
    phaseAt: 0,
    phaseDurationMs: AUDACITY.officeOnMs,
    phaseProgress: 0,
    breakerFlashUntil: -1e9,
    lastBarkAt: -1e9,
  };
}

export function createFurnitureStates(sim: Sim): OfficeFurnitureState[] {
  return audacity.officeFurniture.map((def) => {
    const body = Matter.Bodies.rectangle(def.x, def.deckY - def.height * 0.5, def.width, def.height, {
      density: 0.0028,
      friction: 0.65,
      frictionAir: 0.015,
      restitution: 0.15,
      label: 'officeFurniture',
      collisionFilter: {
        category: CAT.debris,
        mask: CAT.default | CAT.bridge | CAT.oneWay,
        group: 0,
      },
    });
    Matter.Composite.add(sim.world, body);
    return { def, body, frozen: false };
  });
}

export function resetOffice(h: AudacityHost, now: number): void {
  h.office.active = false;
  h.office.phase = 'on';
  h.office.phaseAt = now;
  h.office.phaseDurationMs = AUDACITY.officeOnMs;
  h.office.phaseProgress = 0;
  h.office.breakerFlashUntil = -1e9;
  for (const f of h.furniture) {
    f.frozen = false;
    if (f.body.isStatic) Matter.Body.setStatic(f.body, false);
    Matter.Body.setPosition(f.body, { x: f.def.x, y: f.def.deckY - f.def.height * 0.5 });
    Matter.Body.setVelocity(f.body, { x: 0, y: 0 });
    Matter.Body.setAngle(f.body, 0);
    Matter.Body.setAngularVelocity(f.body, 0);
  }
}

/** Counteract Matter gravity in the Act 3 Gravity Office during zero-G (called right before Engine.update). */
export function applyGravityOverride(h: AudacityHost): void {
  if (!h.office.active) return;
  if (h.office.phase !== 'off' && h.office.phase !== 'warnOn') return;
  const gy = h.sim.engine.gravity.y;
  const gs = h.sim.engine.gravity.scale;
  const scale = AUDACITY.officeGravityScale;
  for (const g of h.sim.garys) {
    if (g.alive && g.x >= audacity.officeSpan.x1 - 40 && g.x <= audacity.officeSpan.x2 + 40 && !g.body.isStatic) {
      const counter = (1 - scale) * g.body.mass * gy * gs;
      Matter.Body.applyForce(g.body, g.body.position, { x: 0, y: -counter });
      const vx = g.body.velocity.x * 0.992;
      const vy = g.body.velocity.y * 0.985 - (h.office.phase === 'off' ? 0.014 : 0);
      const spd = Math.hypot(vx, vy);
      if (spd > 9.5) {
        Matter.Body.setVelocity(g.body, { x: (vx / spd) * 9.5, y: (vy / spd) * 9.5 });
      } else {
        Matter.Body.setVelocity(g.body, { x: vx, y: vy });
      }
    }
  }
  for (const f of h.furniture) {
    if (f.frozen || f.body.isStatic) continue;
    const counter = (1 - scale) * f.body.mass * gy * gs;
    Matter.Body.applyForce(f.body, f.body.position, { x: 0, y: -counter });
    const hoverCeiling = f.def.deckY - 210;
    const lift = h.office.phase === 'off' && f.body.position.y > hoverCeiling ? -0.022 : 0;
    Matter.Body.setVelocity(f.body, {
      x: f.body.velocity.x * 0.988,
      y: Math.max(-3.6, Math.min(4.2, f.body.velocity.y * 0.985 + lift)),
    });
  }
}

export function gustOffice(
  h: AudacityHost,
  x: number,
  y: number,
  dx: number,
  dy: number,
  strength: number,
  now: number,
): void {
  // 5) Gravity Office Breaker Box + floating furniture push
  if (Math.hypot(x - audacity.breakerBox.x, y - audacity.breakerBox.y) < 115 && strength >= 3.2) {
    toggleBreaker(h, now);
  }
  if (h.inOffice) {
    for (const f of h.furniture) {
      if (f.frozen) continue;
      const d = Math.hypot(f.body.position.x - x, f.body.position.y - y);
      if (d < 200) {
        const k = (1 - d / 200) * strength * 0.55;
        Matter.Body.setVelocity(f.body, {
          x: f.body.velocity.x + dx * k,
          y: f.body.velocity.y + dy * k,
        });
      }
    }
  }
}

export function toggleBreaker(h: AudacityHost, now: number): void {
  const o = h.office;
  const g = h.sim.gary;
  if (now < o.breakerFlashUntil) return;
  o.breakerFlashUntil = now + 900;
  h.spawnDebris('spark', audacity.breakerBox.x, audacity.breakerBox.y, 12, 5.2);
  h.emitBeat('breakerSmash', audacity.breakerBox.x, audacity.breakerBox.y);
  h.sim.powers.refund(AUDACITY.actionFaithRefund);

  const overVoid = audacity.voids.some((v) => g.x >= v.x1 - 30 && g.x <= v.x2 + 30);
  if (o.phase === 'on' || o.phase === 'warnOff') {
    o.phase = 'off';
    o.phaseAt = now;
    o.phaseDurationMs = AUDACITY.officeOffMs + AUDACITY.officeBreakerForceMs;
    h.emitBeat('gravityFlip', audacity.breakerBox.x, audacity.breakerBox.y);
  } else if (overVoid) {
    // Extend low-G so Gary glides safely to the island!
    o.phase = 'off';
    o.phaseAt = now;
    o.phaseDurationMs = AUDACITY.officeBreakerForceMs;
  } else {
    // Snap gravity back ON safely over solid ground
    o.phase = 'on';
    o.phaseAt = now;
    o.phaseDurationMs = AUDACITY.officeOnMs;
    h.emitBeat('gravityFlip', audacity.breakerBox.x, audacity.breakerBox.y);
  }
}

export function updateGravityOffice(h: AudacityHost, now: number): void {
  const o = h.office;
  const insideGary = h.sim.garys.find(
    (gr) => gr.alive && gr.x >= audacity.officeSpan.x1 - 40 && gr.x <= audacity.officeSpan.x2 + 40,
  );
  const g = insideGary ?? h.sim.gary;
  const inside = Boolean(insideGary);
  o.active = inside;

  if (!inside) {
    o.phase = 'on';
    o.phaseAt = now;
    o.phaseDurationMs = AUDACITY.officeOnMs;
    o.phaseProgress = 0;
    return;
  }

  const elapsed = now - o.phaseAt;
  o.phaseProgress = Math.min(1, elapsed / Math.max(1, o.phaseDurationMs));

  if (elapsed >= o.phaseDurationMs) {
    if (o.phase === 'on') {
      o.phase = 'warnOff';
      o.phaseDurationMs = Math.max(1200, AUDACITY.officeWarnMs);
      h.emitBeat('gravityWarn', g.x, g.y - 80);
    } else if (o.phase === 'warnOff') {
      o.phase = 'off';
      o.phaseDurationMs = AUDACITY.officeOffMs;
      h.emitBeat('gravityFlip', g.x, g.y - 60);
      // Kick furniture gently upward so the zero-G office immediately comes alive
      for (const f of h.furniture) {
        if (!f.frozen) {
          Matter.Body.setVelocity(f.body, {
            x: (h.sim.random() - 0.5) * 1.4,
            y: -(1.4 + h.sim.random() * 1.5),
          });
          Matter.Body.setAngularVelocity(f.body, (h.sim.random() - 0.5) * 0.04);
        }
      }
      if (g.alive && now - o.lastBarkAt > GRAVITY_BARK_COOLDOWN_MS && now >= g.speech.until) {
        o.lastBarkAt = now;
        g.say(g.line(h.sim.chatter() < 0.5 ? LINES.flyingDesk : LINES.freeWater), 1500, 'babble');
      }
    } else if (o.phase === 'off') {
      o.phase = 'warnOn';
      o.phaseDurationMs = Math.max(1200, AUDACITY.officeWarnMs);
      h.emitBeat('gravityWarn', g.x, g.y - 80);
    } else {
      o.phase = 'on';
      o.phaseDurationMs = AUDACITY.officeOnMs;
      h.emitBeat('gravityFlip', g.x, g.y - 60);
    }
    o.phaseAt = now;
    o.phaseProgress = 0;
  }

  if (g.alive && (o.phase === 'off' || o.phase === 'warnOn')) {
    g.inZeroG = true;
    g.act = 'zeroGFloat';
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
  }

  // Update furniture: Chrono freeze, floor clamping, and falling-desk crush check when gravity resumes
  for (const f of h.furniture) {
    const bubble = h.sim.powers.isPointInChrono(f.body.position.x, f.body.position.y);
    if (bubble) {
      if (!f.frozen) {
        f.frozen = true;
        h.sim.powers.freezeBodyInChrono(bubble, f.body, null);
      }
      continue;
    } else if (f.frozen && !h.sim.powers.isBodyChronoFrozen(f.body)) {
      f.frozen = false;
    }

    // Clamp furniture horizontally to its island span so desks don't vanish into voids
    const px = f.body.position.x;
    const py = f.body.position.y;
    const minX = f.def.floorMinX + f.def.width * 0.5;
    const maxX = f.def.floorMaxX - f.def.width * 0.5;
    const maxY = f.def.deckY - f.def.height * 0.5;
    if (px < minX || px > maxX || py > maxY + 4) {
      Matter.Body.setPosition(f.body, {
        x: Math.max(minX, Math.min(maxX, px)),
        y: Math.min(maxY, py),
      });
      if (px < minX || px > maxX) {
        Matter.Body.setVelocity(f.body, { x: -f.body.velocity.x * 0.4, y: f.body.velocity.y });
      }
    }

    // Falling furniture crush check when gravity snaps ON (after 1.5 s warnOn klaxon!)
    for (const gr of h.sim.garys) {
      if (
        gr.alive &&
        !h.sim.won &&
        o.phase === 'on' &&
        f.body.velocity.y > 3.8 &&
        py < gr.y - 8 &&
        Math.abs(px - gr.x) < f.def.width * 0.5 + GARY.radius * 0.6 &&
        Math.abs(py - gr.y) < f.def.height * 0.5 + GARY.radius + 4
      ) {
        h.sim.killGary(gr.line(CAUSES.furnitureDrop), 'flattened', gr);
      }
    }
  }
}

export function updateReturnVoids(h: AudacityHost, now: number): void {
  if (h.sim.won) return;
  for (const g of h.sim.garys) {
    if (!g.alive) continue;
    // Never void-kill while zipping inside a Pneumatic Soul-Tube
    if (g.trap?.kind === 'tubeSuction') continue;
    for (const v of audacity.voids) {
      if (g.x > v.x1 + 6 && g.x < v.x2 - 6 && g.y > v.deckY + AUDACITY.voidKillDepth) {
        const blamed = now - g.lastGodTouchAt < GARY.blameMs;
        h.emitBeat('voidReturn', g.x, v.deckY);
        h.sim.killGary(g.line(blamed ? CAUSES.yours.returned : CAUSES.returned), 'returned', g);
        break;
      }
    }
  }
}

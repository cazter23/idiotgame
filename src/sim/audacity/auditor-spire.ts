import Matter from 'matter-js';
import { AUDACITY, GARY, SOUL_TUBE } from '../config';
import { PneumaticSoulTube } from '../hazards';
import { audacity } from '../levels/mt-audacity';
import { CAUSES, LINES } from '../lines';
import type { PowerKind } from '../powers';
import type {
  AudacityHost,
  AuditorState,
  SpireBumperState,
  SpireDrawerState,
  SpirePedalState,
} from './types';

export function createAuditorState(): AuditorState {
  return {
    mode: 'hidden',
    x: audacity.auditorIntroX + 140,
    y: 4920,
    targetX: audacity.auditorIntroX + 140,
    targetY: 4920,
    stateAt: 0,
    nextInspectAt: AUDACITY.auditorInspectMs,
    dazedUntil: -1e9,
    frozen: false,
    inspectTarget: null,
    inspectPos: null,
    inspectIsViolation: false,
    inspectProgress: 0,
    stampHeight: 0,
    form27B: null,
    introShown: false,
  };
}

export function createSpireStates(): {
  pedals: SpirePedalState[];
  bumpers: SpireBumperState[];
  drawers: SpireDrawerState[];
  lastPedalPressAt: number[];
  lastBumperHitAt: number[];
} {
  return {
    pedals: audacity.spirePedals.map((def) => ({ def, depressed: 0, pressedUntil: -1e9 })),
    lastPedalPressAt: audacity.spirePedals.map(() => -1e9),
    bumpers: audacity.spireBumpers.map((def) => ({ def, lastHitAt: -1e9 })),
    lastBumperHitAt: audacity.spireBumpers.map(() => -1e9),
    drawers: audacity.spireDrawers.map((def) => ({
      def,
      state: 'closed',
      stateAt: 0,
      extension: 0,
      cooldownUntil: -1e9,
      frozen: false,
    })),
  };
}

export function resetAuditor(h: AudacityHost, startX: number, now: number): void {
  if (startX >= audacity.auditorClockOutX) {
    h.auditor.mode = 'onBreak';
    h.auditor.introShown = true;
  } else if (startX >= audacity.auditorIntroX) {
    h.auditor.mode = 'hover';
    h.auditor.introShown = true;
    h.auditor.x = startX + 150;
    h.auditor.y = h.sim.terrain.heightAt(startX) - 250;
  } else {
    h.auditor.mode = 'hidden';
    h.auditor.introShown = false;
    h.auditor.x = audacity.auditorIntroX + 140;
    h.auditor.y = 4920;
  }
  h.auditor.stateAt = now;
  h.auditor.nextInspectAt = now + AUDACITY.auditorInspectMs;
  h.auditor.dazedUntil = -1e9;
  h.auditor.frozen = false;
  h.auditor.inspectTarget = null;
  h.auditor.inspectPos = null;
  h.auditor.inspectIsViolation = false;
  h.auditor.inspectProgress = 0;
  h.auditor.stampHeight = 0;
  h.auditor.form27B = null;
}

export function resetSpire(h: AudacityHost, now: number): void {
  for (let i = 0; i < h.pedals.length; i++) {
    h.pedals[i].depressed = 0;
    h.pedals[i].pressedUntil = -1e9;
    h.lastPedalPressAt[i] = -1e9;
  }
  for (let i = 0; i < h.bumpers.length; i++) {
    h.bumpers[i].lastHitAt = -1e9;
    h.lastBumperHitAt[i] = -1e9;
  }
  for (const d of h.drawers) {
    d.state = 'closed';
    d.stateAt = now;
    d.extension = 0;
    d.cooldownUntil = -1e9;
    d.frozen = false;
  }
}

// ------------------------------------------------------------------ The Auditor (Acts 1–3, Medium)

/** Track Auditor FORM 27B spam detection (Gust is never tracked). */
export function onAuditorPowerUsed(h: AudacityHost, kind: PowerKind): void {
  if (h.sim.auditorShift) return;
  if (kind === 'gust') return;
  if (
    h.auditor.mode === 'hidden' ||
    h.auditor.mode === 'onBreak' ||
    h.auditor.mode === 'dazed' ||
    h.auditor.frozen
  ) {
    return;
  }
  const now = h.sim.now;
  const windowMs = AUDACITY.auditorSpamWindowMs;
  const list = h.spotCasts.get(kind) ?? [];
  list.push(now);
  while (list.length > 0 && now - list[0] > windowMs) list.shift();
  h.spotCasts.set(kind, list);

  if (list.length >= AUDACITY.auditorSpamThreshold && safeToIssueForm27B(h)) {
    const until = now + AUDACITY.auditorSuspendMs;
    h.sim.powers.suspend(kind, until);
    list.length = 0;
    h.auditor.form27B = { kind, until };
    h.spawnDebris('paper', h.auditor.x, h.auditor.y, 10, 4.5);
    h.spawnDebris('ink', h.auditor.x, h.auditor.y, 6, 3.8);
    h.emitBeat('auditorForm27B', h.auditor.x, h.auditor.y);
    h.sim.message(`FORM 27B: ${kind.toUpperCase()} suspended 5s!`, 2600);
  }
}

/** Medium Auditor fairness guard: never suspend a power when Gary is in imminent danger or over a void. */
function safeToIssueForm27B(h: AudacityHost): boolean {
  const g = h.sim.gary;
  if (!g.alive || h.sim.won) return false;
  if (h.sim.inPeril) return false;
  // Never suspend while Gary is over/near any Return-to-Sender Void.
  for (const v of audacity.voids) {
    if (g.x >= v.x1 - 70 && g.x <= v.x2 + 70) return false;
  }
  // Never suspend during an active Pearly Gates telegraph or Gravity Office resume warning.
  if (h.gates.state === 'telegraph' && Math.abs(g.x - audacity.pearlyGates.x) < 240) return false;
  if (h.inOffice && h.office.phase === 'warnOn') return false;
  return true;
}

export function gustAuditor(h: AudacityHost, x: number, y: number, strength: number, now: number): void {
  // 3) Auditor counterplay: Gust blows paperwork away, interrupting any active VOID or Violation Stamp!
  if (
    (h.auditor.mode === 'hover' || h.auditor.mode === 'inspect') &&
    !h.auditor.frozen &&
    Math.hypot(x - h.auditor.x, y - h.auditor.y) < 195 &&
    strength >= 2.4
  ) {
    const wasInspect = h.auditor.mode === 'inspect';
    h.auditor.nextInspectAt = Math.max(h.auditor.nextInspectAt, now + AUDACITY.auditorPaperworkDelayMs);
    if (wasInspect) {
      h.auditor.mode = 'hover';
      h.auditor.inspectTarget = null;
      h.auditor.inspectPos = null;
      h.auditor.inspectIsViolation = false;
      h.auditor.inspectProgress = 0;
      h.auditor.stampHeight = 0;
      h.sim.powers.refund(AUDACITY.actionFaithRefund);
    }
    h.spawnDebris('paper', h.auditor.x, h.auditor.y, 12, 5.2);
    h.emitBeat('auditorDaze', h.auditor.x, h.auditor.y);
  }
}

export function dazeAuditor(h: AudacityHost, durationMs: number, now: number): void {
  const a = h.auditor;
  const wasDazed = a.mode === 'dazed';
  a.mode = 'dazed';
  a.stateAt = now;
  a.dazedUntil = Math.max(a.dazedUntil, now + durationMs);
  a.inspectTarget = null;
  a.inspectPos = null;
  a.inspectIsViolation = false;
  a.inspectProgress = 0;
  a.stampHeight = 0;
  h.spawnDebris('paper', a.x, a.y, 14, 5.4);
  h.spawnDebris('spark', a.x, a.y, 6, 4.2);
  h.emitBeat('auditorDaze', a.x, a.y);
  if (!wasDazed) {
    h.sim.powers.refund(AUDACITY.actionFaithRefund);
  }
}

export function updateAuditor(h: AudacityHost, now: number): void {
  const a = h.auditor;
  const aliveInSpan = h.sim.garys.filter(
    (gr) => gr.alive && gr.x >= audacity.auditorIntroX - 80 && gr.x < audacity.auditorClockOutX,
  );
  const g =
    aliveInSpan.length > 0
      ? aliveInSpan.reduce((best, cur) =>
          Math.abs(cur.x - a.x) < Math.abs(best.x - a.x) ? cur : best,
        )
      : h.sim.gary;

  // Clear expired FORM 27B display
  if (a.form27B && now >= a.form27B.until) {
    a.form27B = null;
  }

  // Activate on arrival after Pearly Gates
  if (a.mode === 'hidden') {
    if (g.x >= audacity.auditorIntroX && g.x < audacity.auditorClockOutX) {
      a.mode = 'hover';
      a.stateAt = now;
      a.nextInspectAt = now + AUDACITY.auditorInspectMs * 0.65;
      a.x = g.x + 180;
      a.y = g.y - 340;
      if (!a.introShown) {
        a.introShown = true;
        h.emitBeat('auditorIntro', a.x, a.y);
        if (g.alive) g.say(g.line(LINES.auditorUhOh), 1800, 'notice');
        h.sim.message('The Auditor has clocked in! Rotate powers to avoid FORM 27B.', 3200);
      }
    }
    return;
  }

  // Clock out cleanly at Act 4 (Solar Threshold)
  if (g.x >= audacity.auditorClockOutX && a.mode !== 'onBreak') {
    a.mode = 'onBreak';
    a.stateAt = now;
    a.inspectTarget = null;
    a.inspectPos = null;
    a.inspectIsViolation = false;
    a.inspectProgress = 0;
    a.form27B = null;
    h.sim.powers.clearSuspensions();
    h.emitBeat('auditorBreak', a.x, a.y);
    h.sim.message('The Auditor clocked out for coffee. Just you and the Sun!', 2800);
    return;
  }

  if (a.mode === 'onBreak') {
    // During the Front Porch grand finale, updateNervousSun glides the Auditor onto the porch edge.
    if (h.sim.won && h.sun.boopCount >= 1) return;
    // Float lazily upward and off to the coffee break perch
    a.x += (audacity.auditorClockOutX - 40 - a.x) * 0.03;
    a.y += (3520 - a.y) * 0.03;
    return;
  }

  // Chrono Bubble freezes the Auditor and interrupts any active VOID or Violation Stamp with a Faith refund!
  const wasFrozen = a.frozen;
  a.frozen = h.sim.powers.isPointInChrono(a.x, a.y) !== null;
  if (a.frozen) {
    if (a.mode === 'inspect') {
      a.mode = 'hover';
      a.inspectTarget = null;
      a.inspectPos = null;
      a.inspectIsViolation = false;
      a.inspectProgress = 0;
      a.stampHeight = 0;
      a.nextInspectAt = Math.max(a.nextInspectAt, now + AUDACITY.auditorPaperworkDelayMs);
      h.sim.powers.refund(AUDACITY.actionFaithRefund);
      h.emitBeat('auditorDaze', a.x, a.y);
    } else if (!wasFrozen) {
      a.nextInspectAt = Math.max(a.nextInspectAt, now + 2600);
    }
    return;
  }

  if (a.mode === 'dazed') {
    if (now >= a.dazedUntil) {
      a.mode = 'hover';
      a.stateAt = now;
      a.nextInspectAt = now + AUDACITY.auditorInspectMs * 0.8;
    }
    return;
  }

  if (a.mode === 'hover') {
    let wantX = g.x + 150;
    for (const stamp of h.sim.level.rubberStamps ?? []) {
      const dx = wantX - stamp.x;
      if (Math.abs(dx) < 125) {
        wantX = stamp.x + (dx >= 0 ? 125 : -125);
      }
    }
    a.targetX = wantX;
    a.targetY = g.y - 262 + Math.sin(now * 0.0032) * 12;
    a.x += (a.targetX - a.x) * 0.055;
    a.y += (a.targetY - a.y) * 0.055;
    a.stampHeight = 0;

    if (now >= a.nextInspectAt && g.alive && !h.sim.won) {
      const target = h.sim.powers.oldestConstruct();
      if (target && Math.abs(target.x - g.x) < 620) {
        a.mode = 'inspect';
        a.stateAt = now;
        a.inspectTarget = target;
        a.inspectPos = { x: target.x, y: target.y };
        a.inspectIsViolation = false;
        a.inspectProgress = 0;
      } else {
        // Proactively launch a direct Violation Stamp ahead of Gary's path on solid floor!
        const spot = findViolationSpot(h);
        if (spot) {
          a.mode = 'inspect';
          a.stateAt = now;
          a.inspectTarget = null;
          a.inspectPos = spot;
          a.inspectIsViolation = true;
          a.inspectProgress = 0;
        } else {
          a.nextInspectAt = now + 450;
        }
      }
    }
  } else if (a.mode === 'inspect') {
    const pos = a.inspectPos;
    if (!pos) {
      a.mode = 'hover';
      a.inspectTarget = null;
      a.inspectIsViolation = false;
      a.inspectProgress = 0;
      return;
    }
    const elapsed = now - a.stateAt;
    const teleMs = Math.max(1450, AUDACITY.auditorTelegraphMs);
    a.inspectProgress = Math.min(1, elapsed / teleMs);
    a.targetX = pos.x;
    a.targetY = pos.y - 155 - a.inspectProgress * 34;
    a.x += (a.targetX - a.x) * 0.14;
    a.y += (a.targetY - a.y) * 0.14;
    a.stampHeight = a.inspectProgress;

    // Gary slows curiously over an active Violation Stamp floor reticle unless nudged by a god power.
    if (
      a.inspectIsViolation &&
      g.alive &&
      !h.sim.won &&
      g.grounded(now) &&
      now > g.gustYieldUntil &&
      now - g.lastGodTouchAt > 360 &&
      Math.abs(g.x - pos.x) <= 34 &&
      Math.abs(g.feetY - pos.y) <= 36
    ) {
      Matter.Body.setVelocity(g.body, { x: g.body.velocity.x * 0.52, y: g.body.velocity.y });
      g.act = 'stampGawk';
    }

    if (elapsed >= teleMs) {
      a.mode = 'stamp';
      a.stateAt = now;
      a.x = pos.x;
      a.y = pos.y - 45;
      a.stampHeight = 0;
      if (a.inspectTarget) {
        const voided = h.sim.powers.voidConstruct(a.inspectTarget);
        if (voided) {
          h.spawnDebris('paper', pos.x, pos.y, 10, 4.6);
          h.spawnDebris('ink', pos.x, pos.y, 8, 4.0);
          h.emitBeat('auditorVoid', pos.x, pos.y);
        }
      } else {
        h.spawnDebris('paper', pos.x, pos.y, 12, 5.0);
        h.spawnDebris('ink', pos.x, pos.y, 10, 4.4);
        h.emitBeat('auditorVoid', pos.x, pos.y);
      }
      const hitX = a.inspectIsViolation ? 44 : 32;
      const hitY = a.inspectIsViolation ? 48 : 34;
      for (const gr of h.sim.garys) {
        const vertHit = a.inspectIsViolation
          ? Math.abs(gr.feetY - pos.y) <= hitY || Math.abs(gr.y - pos.y) <= hitY
          : Math.abs(gr.y - pos.y) <= hitY || Math.abs(gr.feetY - pos.y) <= hitY;
        if (gr.alive && !h.sim.won && !gr.inRespawnProtection(now) && Math.abs(gr.x - pos.x) <= hitX && vertHit) {
          h.sim.killGary(gr.line(CAUSES.auditorStamp), 'stamped', gr);
        }
      }
    }
  } else if (a.mode === 'stamp') {
    if (now - a.stateAt >= 460) {
      a.mode = 'hover';
      a.stateAt = now;
      a.inspectTarget = null;
      a.inspectPos = null;
      a.inspectIsViolation = false;
      a.inspectProgress = 0;
      a.nextInspectAt = now + AUDACITY.auditorInspectMs;
    }
  }
}

/** Pick a fair solid-floor spot ~85px ahead of Gary (never inside a void or across a cliff) for a direct Violation Stamp. */
function findViolationSpot(h: AudacityHost): { readonly x: number; readonly y: number } | null {
  const g = h.sim.gary;
  if (!g.alive || g.trap !== null) return null;
  const minX = audacity.auditorIntroX - 80;
  const maxX = audacity.auditorClockOutX - 40;
  const dir = g.facing >= 0 ? 1 : -1;
  const offsets = [85 * dir, 50 * dir, 120 * dir, 20 * dir, 0];
  for (const dx of offsets) {
    const cx = Math.max(minX, Math.min(maxX, g.x + dx));
    if (audacity.voids.some((v) => cx >= v.x1 - 24 && cx <= v.x2 + 24)) continue;
    const cy = h.sim.terrain.heightAt(cx);
    if (Math.abs(cy - g.feetY) > 130) continue;
    return { x: cx, y: cy };
  }
  return null;
}

// ------------------------------------------------------------------ Act 2: Archive Spire

export function gustSpirePedals(h: AudacityHost, x: number, y: number, strength: number, now: number): void {
  // 4) Archive Spire Pressure Pedals: strong gust presses pedal -> flips linked tube
  for (const pedal of h.pedals) {
    if (Math.hypot(x - pedal.def.x, y - (pedal.def.y - 16)) < AUDACITY.spirePedalRadius + 40 && strength >= 2.5) {
      triggerPedal(h, pedal, now);
    }
  }
}

export function triggerPedal(h: AudacityHost, pedal: SpirePedalState, now: number): void {
  const idx = pedal.def.index;
  const tubes = h.sim.hazardsOf(PneumaticSoulTube);
  const tube = tubes[pedal.def.tubeIndex];
  const freshlyPressed = now - h.lastPedalPressAt[idx] >= 900;
  h.lastPedalPressAt[idx] = now;
  pedal.pressedUntil = now + 2400;
  pedal.depressed = 1;
  if (tube) {
    const wasReject = tube.route !== 'express';
    tube.route = 'express';
    tube.diverterRemainingMs = SOUL_TUBE.diverterHoldMs;
    if (wasReject || freshlyPressed) {
      h.emitSelf({ type: 'tubeFlip', x: tube.diverter.x, y: tube.diverter.y, route: 'express' });
      h.emitBeat('pedalPress', pedal.def.x, pedal.def.y);
      h.spawnDebris('brass', pedal.def.x, pedal.def.y - 12, 8, 4.0);
      if (wasReject) h.sim.powers.refund(AUDACITY.actionFaithRefund);
    }
  }
}

export function updateArchiveSpire(h: AudacityHost, now: number): void {
  // 1) Pressure Pedals animation + Earth pillar press check
  for (const pedal of h.pedals) {
    const held = now < pedal.pressedUntil;
    pedal.depressed += ((held ? 1 : 0) - pedal.depressed) * 0.22;
    if (
      !held &&
      h.sim.powers.pillars.some(
        (p) => p.phase !== 'sink' && Math.abs(p.x - pedal.def.x) <= AUDACITY.spirePedalRadius,
      )
    ) {
      triggerPedal(h, pedal, now);
    }
  }

  // 2) Pinball Stamp Bumpers
  if (!h.sim.won) {
    for (const gr of h.sim.garys) {
      if (!gr.alive) continue;
      for (let i = 0; i < h.bumpers.length; i++) {
        const b = h.bumpers[i];
        const d = Math.hypot(gr.x - b.def.x, gr.y - b.def.y);
        if (d <= b.def.radius + GARY.radius + 4 && now - h.lastBumperHitAt[i] >= 360) {
          h.lastBumperHitAt[i] = now;
          b.lastHitAt = now;
          const kickVx = Math.max(5.4, Math.min(9.2, gr.body.velocity.x + 2.8));
          const kickVy = -AUDACITY.spireBumperKick;
          Matter.Body.setVelocity(gr.body, { x: kickVx, y: kickVy });
          gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 700);
          gr.gustYieldUntil = Math.max(gr.gustYieldUntil, now + 450);
          h.spawnDebris('brass', b.def.x, b.def.y, 8, 4.8);
          h.emitBeat('bumperBoing', b.def.x, b.def.y);
          if (now >= gr.speech.until) gr.say(gr.line(LINES.tubeWhee), 1100, 'thanks');
        }
      }
    }
  }

  // 3) Reactive Sliding Filing Drawers
  for (const d of h.drawers) {
    d.frozen = h.sim.powers.isPointInChrono(d.def.x, d.def.y) !== null;
    if (d.frozen) continue;

    if (d.state === 'smashed') {
      d.extension = Math.max(0, d.extension - 0.16);
      if (now >= d.cooldownUntil) {
        d.state = 'closed';
        d.stateAt = now;
      }
      continue;
    }

    if (d.state === 'closed') {
      d.extension = Math.max(0, d.extension - 0.12);
      if (
        now >= d.cooldownUntil &&
        h.sim.garys.some(
          (gr) => gr.alive && Math.abs(gr.x - d.def.x) < 145 && Math.abs(gr.y - d.def.y) < 62,
        )
      ) {
        d.state = 'telegraph';
        d.stateAt = now;
      }
    } else if (d.state === 'telegraph') {
      d.extension = 0.12 * Math.sin((now - d.stateAt) * 0.05) + 0.12;
      if (now - d.stateAt >= 480) {
        d.state = 'extended';
        d.stateAt = now;
        h.emitBeat('drawerSlam', d.def.x, d.def.y);
        h.spawnDebris('paper', d.def.x + d.def.dir * 34, d.def.y, 6, 3.8);
      }
    } else if (d.state === 'extended') {
      d.extension = Math.min(1, d.extension + 0.28);
      const tipX = d.def.x + d.def.dir * (d.extension * AUDACITY.spireDrawerReach);
      const hit =
        !h.sim.won &&
        h.sim.garys.find(
          (gr) =>
            gr.alive &&
            Math.abs(gr.x - tipX) < 42 &&
            Math.abs(gr.y - d.def.y) < 34 &&
            now > gr.gustYieldUntil,
        );
      if (hit) {
        Matter.Body.setVelocity(hit.body, { x: d.def.dir * 4.4, y: -3.6 });
        hit.gustYieldUntil = Math.max(hit.gustYieldUntil, now + 380);
        hit.ignoreImpactUntil = Math.max(hit.ignoreImpactUntil, now + 400);
        d.cooldownUntil = now + 2600;
        d.state = 'closed';
      }
      if (now - d.stateAt >= 1200) {
        d.state = 'closed';
        d.cooldownUntil = now + 2200;
      }
    }
  }
}

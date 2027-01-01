import Matter from 'matter-js';
import { AUDACITY, CAT } from '../config';
import { audacity } from '../levels/mt-audacity';
import { CAUSES, LINES } from '../lines';
import type { Sim } from '../sim';
import {
  GATE_BARK_COOLDOWN_MS,
  WALKWAY_BARK_COOLDOWN_MS,
  type AudacityHost,
  type CutoutState,
  type PearlyGatesState,
} from './types';

export function createCutouts(): CutoutState[] {
  return audacity.walkway.cutoutXs.map((x) => ({ x, wobble: 0, wobbleVel: 0 }));
}

export function createPearlyGatesState(sim: Sim): PearlyGatesState {
  // Pearly Gates static door blocker (collision toggled on when slammed shut)
  const gDef = audacity.pearlyGates;
  const blockerBody = Matter.Bodies.rectangle(
    gDef.x,
    gDef.groundY - gDef.height * 0.5,
    26,
    gDef.height - 8,
    {
      isStatic: true,
      label: 'pearlyGate',
      collisionFilter: { category: CAT.default, mask: 0, group: 0 },
    },
  );
  Matter.Composite.add(sim.world, blockerBody);
  return {
    state: 'open',
    doorOpen: 1,
    stateAt: 0,
    telegraphProgress: 0,
    jammedUntil: -1e9,
    jamKind: 'none',
    frozen: false,
    triggered: false,
    blockerBody,
  };
}

export function resetPearlyGates(h: AudacityHost, startX: number, now: number): void {
  for (const c of h.cutouts) {
    c.wobble = 0;
    c.wobbleVel = 0;
  }

  const pastVoidLure = startX > h.voidLure.voidDef.x1;
  h.voidLure.noticed = pastVoidLure;
  h.voidLure.jumped = pastVoidLure;
  h.voidLureBySlot[1] = { noticed: pastVoidLure, jumped: pastVoidLure };
  h.voidLureBySlot[2] = { noticed: pastVoidLure, jumped: pastVoidLure };

  h.gates.state = 'open';
  h.gates.doorOpen = 1;
  h.gates.stateAt = now;
  h.gates.telegraphProgress = 0;
  h.gates.jammedUntil = -1e9;
  h.gates.jamKind = 'none';
  h.gates.frozen = false;
  h.gates.triggered = false;
  h.gates.blockerBody.collisionFilter.mask = 0;
  h.gateKnockSaid = false;
  h.gateEscapedUntilBySlot[1] = -1e9;
  h.gateEscapedUntilBySlot[2] = -1e9;
}

export function gustCutouts(h: AudacityHost, x: number, y: number, dx: number, strength: number): void {
  // 1) Wobble Act 1 cardboard queue cutouts
  for (const c of h.cutouts) {
    if (Math.hypot(x - c.x, y - (audacity.walkway.y - 36)) < 150) {
      c.wobbleVel += dx * Math.min(0.45, strength * 0.06);
    }
  }
}

export function gustGates(h: AudacityHost, x: number, y: number, strength: number, now: number): void {
  // 2) Pearly Gates: strong gust holds them open briefly
  const gd = audacity.pearlyGates;
  if (
    Math.hypot(x - gd.x, y - (gd.groundY - gd.height * 0.5)) < 175 &&
    strength >= 2.6 &&
    !h.gates.frozen &&
    (h.gates.state === 'open' || h.gates.state === 'telegraph')
  ) {
    h.gates.state = 'jammed';
    h.gates.jamKind = 'gust';
    h.gates.jammedUntil = Math.max(h.gates.jammedUntil, now + AUDACITY.gateGustHoldMs);
    h.gates.doorOpen = 1;
    h.spawnDebris('pearl', gd.x, gd.groundY - 120, 6, 3.6);
    h.emitBeat('gateJam', gd.x, gd.groundY - 110);
  }
}

export function jamGates(
  h: AudacityHost,
  kind: 'earth' | 'boulder' | 'tether',
  durationMs: number,
  now: number,
): void {
  const gd = audacity.pearlyGates;
  const wasJammed = h.gates.state === 'jammed';
  h.gates.state = 'jammed';
  h.gates.jamKind = kind;
  h.gates.jammedUntil = Math.max(h.gates.jammedUntil, now + durationMs);
  h.gates.doorOpen = 1;
  h.gates.telegraphProgress = 0;
  h.spawnDebris('pearl', gd.x, gd.groundY - 120, 8, 4.2);
  h.emitBeat('gateJam', gd.x, gd.groundY - 110);
  if (!wasJammed) {
    h.sim.powers.refund(AUDACITY.actionFaithRefund);
  }
}

export function updateWalkway(h: AudacityHost, now: number): void {
  const w = audacity.walkway;
  // Spring-damp cardboard cutouts
  for (const c of h.cutouts) {
    c.wobbleVel += -c.wobble * 0.14;
    c.wobbleVel *= 0.88;
    c.wobble += c.wobbleVel;
  }
  if (h.sim.won) return;
  for (const g of h.sim.garys) {
    if (!g.alive) continue;
    if (
      g.x >= w.x1 &&
      g.x <= w.x2 &&
      g.grounded(now) &&
      Math.abs(g.feetY - w.y) <= 22 &&
      now > g.gustYieldUntil
    ) {
      // Moving walkway pushes left unless Gary is being boosted forward by a power
      if (g.body.velocity.x > -2.2 && g.body.velocity.x < 4.5) {
        Matter.Body.setVelocity(g.body, {
          x: g.body.velocity.x - AUDACITY.walkwaySpeed * 0.24,
          y: g.body.velocity.y,
        });
      }
      if (now - h.lastWalkwayBarkAt > WALKWAY_BARK_COOLDOWN_MS && !g.target && now >= g.speech.until) {
        for (const c of h.cutouts) {
          if (Math.abs(g.x - c.x) < 60) {
            h.lastWalkwayBarkAt = now;
            c.wobbleVel += 0.16;
            g.say(g.line(LINES.queueFriends), 1400, 'babble');
            break;
          }
        }
      }
    }
  }
}

export function updateVoidLure(h: AudacityHost, now: number): void {
  const v = h.voidLure.voidDef;
  if (h.sim.won || !v.lureCoin) return;
  for (const g of h.sim.garys) {
    if (!g.alive) continue;
    const slot: 1 | 2 = g === h.sim.gary2 ? 2 : 1;
    const st = h.voidLureBySlot[slot];
    // Notice the Lost & Found coin ~190 px before the edge so fairness >= 1.8 s
    if (!st.noticed && g.x >= v.x1 - 190 && g.x < v.x1 - 10) {
      st.noticed = true;
      if (slot === 1) h.voidLure.noticed = true;
      g.say('? SHINY!!', 1400, 'notice');
    }
    if (!st.jumped && g.x >= v.x1 - 24 && g.x <= v.x1 + 14 && g.grounded(now) && now > g.gustYieldUntil) {
      st.jumped = true;
      if (slot === 1) h.voidLure.jumped = true;
      g.say(g.line(LINES.jump), 1200, 'jump');
      Matter.Body.setVelocity(g.body, { x: 3.1, y: -3.2 });
    }
  }
}

export function updatePearlyGates(h: AudacityHost, now: number): void {
  const gd = audacity.pearlyGates;
  const gate = h.gates;
  // Chrono Bubble freezes gate doors cleanly
  const frozen = h.sim.powers.isPointInChrono(gd.x, gd.groundY - 115) !== null;
  gate.frozen = frozen;

  // Earth pillar standing in the doorway continuously props them open
  if (
    h.sim.powers.pillars.some(
      (p) => p.phase !== 'sink' && Math.abs(p.x - gd.x) <= 78 && p.baseY - p.h < gd.groundY - 36,
    )
  ) {
    if (gate.state !== 'jammed') jamGates(h, 'earth', AUDACITY.gateJamMs, now);
    else gate.jammedUntil = Math.max(gate.jammedUntil, now + 400);
  }

  if (frozen) {
    gate.blockerBody.collisionFilter.mask = gate.state === 'closed' ? 0xffffffff : 0;
    return;
  }

  // Approach trigger: as soon as either Gary walks up to the Pearly Gates, admire them and trigger a fair 1.5 s slam!
  const nearGary = h.sim.garys.find(
    (gr) => gr.alive && gr.x >= gd.triggerX - 90 && gr.x <= gd.x + gd.halfWidth + 20 && gr.feetY > gd.lintelY + 12,
  );
  if (nearGary && now - h.lastGateBarkAt > GATE_BARK_COOLDOWN_MS && now >= nearGary.speech.until) {
    h.lastGateBarkAt = now;
    nearGary.say(nearGary.line(LINES.pearlyGates), 1400, 'lure');
  }

  if (gate.state === 'jammed') {
    gate.doorOpen = Math.min(1, gate.doorOpen + 0.14);
    gate.telegraphProgress = 0;
    h.gateKnockSaid = false;
    if (now >= gate.jammedUntil) {
      gate.state = 'open';
      gate.jamKind = 'none';
      gate.stateAt = now;
    }
  } else if (gate.state === 'open') {
    gate.doorOpen = Math.min(1, gate.doorOpen + 0.1);
    gate.telegraphProgress = 0;
    h.gateKnockSaid = false;
    const openDur = Math.max(1200, AUDACITY.gatePeriodMs - AUDACITY.gateTelegraphMs - AUDACITY.gateClosedMs);
    const reactiveTrigger =
      !gate.triggered &&
      h.sim.garys.some(
        (gr) => gr.alive && gr.x >= gd.triggerX && gr.x <= gd.x + 40 && gr.feetY > gd.lintelY + 12,
      );
    if (reactiveTrigger || (gate.triggered && now - gate.stateAt >= openDur)) {
      gate.triggered = true;
      gate.state = 'telegraph';
      gate.stateAt = now;
      h.gateKnockSaid = false;
      h.emitBeat('gateTelegraph', gd.x, gd.groundY - 120);
    }
  } else if (gate.state === 'telegraph') {
    const elapsed = now - gate.stateAt;
    const teleMs = Math.max(1400, AUDACITY.gateTelegraphMs);
    gate.telegraphProgress = Math.min(1, elapsed / teleMs);
    gate.doorOpen = 1 - gate.telegraphProgress * 0.2;
    for (const gr of h.sim.garys) {
      const slot: 1 | 2 = gr === h.sim.gary2 ? 2 : 1;
      // Release doorway stop if a god power actively intervened on this Gary (Gust, Nimbus, Tether, etc.).
      const godIntervened =
        now <= gr.gustYieldUntil ||
        now - gr.lastNimbusBounceAt <= 750 ||
        now - gr.lastTetherAt <= 750 ||
        (now - gr.lastGodTouchAt <= 360 && (Math.abs(gr.body.velocity.x) > 3.0 || !gr.grounded(now)));
      if (godIntervened) {
        h.gateEscapedUntilBySlot[slot] = Math.max(h.gateEscapedUntilBySlot[slot], now + 1100);
      }
      // Gary stops dead-center inside the Pearly Gates doorway to gawk & knock unless a player intervenes!
      if (
        gr.alive &&
        !h.sim.won &&
        now >= h.gateEscapedUntilBySlot[slot] &&
        gr.grounded(now) &&
        gr.x >= gd.x - 18 &&
        gr.x <= gd.x + 24 &&
        gr.feetY > gd.lintelY + 20
      ) {
        const dxCenter = gd.x - gr.x;
        const stopVx = Math.abs(dxCenter) > 2 ? Math.max(-1.4, Math.min(1.4, dxCenter * 0.22)) : 0;
        Matter.Body.setVelocity(gr.body, { x: stopVx, y: gr.body.velocity.y });
        gr.drive = 0;
        gr.facing = 1;
        gr.act = 'monitorWave';
        if (!h.gateKnockSaid) {
          h.gateKnockSaid = true;
          h.lastGateBarkAt = now;
          gr.say(gr.line(LINES.pearlyGatesKnock), 1400, 'lure');
        }
      }
    }
    if (elapsed >= teleMs) {
      gate.state = 'closed';
      gate.stateAt = now;
      gate.doorOpen = 0;
      gate.telegraphProgress = 0;
      h.gateKnockSaid = false;
      h.spawnDebris('pearl', gd.x, gd.groundY - 105, 10, 4.4);
      h.emitBeat('gateSlam', gd.x, gd.groundY - 105);
      // Crush check inside the slamming doorway (checks all racing Garys)
      for (const gr of h.sim.garys) {
        if (
          gr.alive &&
          !h.sim.won &&
          Math.abs(gr.x - gd.x) <= gd.halfWidth - 6 &&
          gr.feetY > gd.lintelY + 14
        ) {
          h.sim.message('APPLICATION DENIED', 2200);
          h.sim.killGary(gr.line(CAUSES.gateSlam), 'stamped', gr);
        }
      }
    }
  } else if (gate.state === 'closed') {
    gate.doorOpen = 0;
    h.gateKnockSaid = false;
    if (now - gate.stateAt >= AUDACITY.gateClosedMs) {
      gate.state = 'open';
      gate.stateAt = now;
    }
  }

  gate.blockerBody.collisionFilter.mask = gate.state === 'closed' ? 0xffffffff : 0;
}

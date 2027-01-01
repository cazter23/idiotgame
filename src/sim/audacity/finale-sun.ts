import Matter from 'matter-js';
import { AUDACITY, CAT, TICK_MS } from '../config';
import { audacity, type SunPerchDef } from '../levels/mt-audacity';
import { LINES } from '../lines';
import type { Sim } from '../sim';
import type { AudacityHost, LightBridgeState, NervousSunState, SunBossMode, SunPinKind } from './types';

export function createLightBridges(sim: Sim): LightBridgeState[] {
  return audacity.lightBridges.map((def) => {
    const dx = def.x2 - def.x1;
    const dy = def.y2 - def.y1;
    const len = Math.hypot(dx, dy) + 16;
    const angle = Math.atan2(dy, dx);
    const body = Matter.Bodies.rectangle((def.x1 + def.x2) * 0.5, (def.y1 + def.y2) * 0.5 + 8, len, 16, {
      isStatic: true,
      angle,
      friction: 0.9,
      label: 'lightBridge',
      collisionFilter: { category: CAT.bridge, mask: def.index === 0 ? 0xffffffff : 0, group: 0 },
    });
    Matter.Composite.add(sim.world, body);
    return {
      def,
      state: def.index === 0 ? 'solid' : 'retracted',
      locked: def.index === 0,
      solidUntil: def.index === 0 ? 1e12 : -1e9,
      retractAt: -1e9,
      body,
    };
  });
}

export function createNervousSunState(): NervousSunState {
  const p0 = audacity.sunPerches[0];
  return {
    mode: 'perched',
    perchIndex: 0,
    x: p0.x,
    y: p0.y,
    fromX: p0.x,
    fromY: p0.y,
    stateAt: 0,
    flinchProgress: 0,
    cloudIntegrity: 0,
    pinKind: 'none',
    pinnedUntil: -1e9,
    frozen: false,
    porchOpen: false,
    porchPhase: 'none',
    porchPhaseAt: 0,
    boopCount: 0,
    caseClosedProgress: 0,
    moonProgress: 0,
    moonSweating: false,
  };
}

export function resetFinaleSun(h: AudacityHost, startX: number, now: number): void {
  // Position the Nervous Sun & Light-Bridges consistently with startX so warps & checkpoints never softlock.
  const perches = audacity.sunPerches;
  let perchIdx = 0;
  let mode: SunBossMode = 'perched';
  let porchOpen = false;
  if (startX >= 14350) {
    perchIdx = 3;
    mode = 'porch';
    porchOpen = true;
  } else if (startX >= 13350) {
    perchIdx = 3;
    mode = 'hiding';
  } else if (startX >= 12100) {
    perchIdx = 2;
    mode = 'hiding';
  } else if (startX >= 10900) {
    perchIdx = 1;
    mode = 'hiding';
  }
  const p = perches[perchIdx];
  let initSunX = p.x;
  if (mode === 'hiding' && perchIdx > 0) {
    const peekMinX = p.x - 320;
    initSunX = Math.min(p.x, Math.max(startX + 340, peekMinX));
  }
  h.sun.mode = mode;
  h.sun.perchIndex = perchIdx;
  h.sun.x = initSunX;
  h.sun.y = p.y;
  h.sun.fromX = initSunX;
  h.sun.fromY = p.y;
  h.sun.stateAt = now;
  h.sun.flinchProgress = 0;
  h.sun.cloudIntegrity = mode === 'hiding' ? 1 : 0;
  h.sun.pinKind = 'none';
  h.sun.pinnedUntil = -1e9;
  h.sun.frozen = false;
  h.sun.porchOpen = porchOpen;
  h.sun.porchPhase = 'none';
  h.sun.porchPhaseAt = now;
  h.sun.boopCount = 0;
  h.sun.caseClosedProgress = 0;
  h.sun.moonProgress = 0;
  h.sun.moonSweating = false;
  h.lastFinaleStarAt = -1e9;
  h.finaleNextHopped = false;

  for (const b of h.bridges) {
    const locked = porchOpen || b.def.index === 0 || startX >= b.def.x2 - 14;
    b.locked = locked;
    b.state = locked ? 'solid' : 'retracted';
    b.solidUntil = locked ? 1e12 : -1e9;
    b.retractAt = -1e9;
    b.body.collisionFilter.mask = locked ? 0xffffffff : 0;
  }
}

export function gustSun(h: AudacityHost, x: number, y: number, strength: number, now: number): void {
  // 6) Nervous Sun: Gust blows away its Shyness Cloud -> pins Sun in embarrassment!
  if (
    h.sun.mode !== 'porch' &&
    h.sun.mode !== 'flee' &&
    Math.hypot(x - h.sun.x, y - h.sun.y) < 195 &&
    strength >= 2.2
  ) {
    h.sun.cloudIntegrity = 0;
    pinSun(h, 'gust', AUDACITY.sunPinGustMs, now);
    h.spawnDebris('cloud', h.sun.x, h.sun.y, 12, 5.4);
  }
}

export function pinSun(h: AudacityHost, kind: SunPinKind, durationMs: number, now: number): void {
  const s = h.sun;
  const wasPinned = s.mode === 'pinned' || s.mode === 'porch';
  s.pinKind = kind;
  s.pinnedUntil = Math.max(s.pinnedUntil, now + durationMs);
  if (kind === 'gust') s.cloudIntegrity = 0;

  // Unlock the Light-Bridge leading onto the Sun's current perch!
  const bridge = h.bridges[s.perchIndex];
  if (bridge) {
    bridge.state = 'solid';
    bridge.solidUntil = Math.max(bridge.solidUntil, now + 9500);
    bridge.body.collisionFilter.mask = 0xffffffff;
    h.emitBeat('bridgeLock', (bridge.def.x1 + bridge.def.x2) * 0.5, bridge.def.y1);
  }

  if (s.perchIndex >= audacity.sunPerches.length - 1) {
    s.mode = 'porch';
    s.porchOpen = true;
    if (bridge) {
      bridge.locked = true;
      bridge.solidUntil = 1e12;
    }
    h.sim.message('The Sun surrendered! Run onto its Front Porch!', 2800);
  } else {
    s.mode = 'pinned';
    s.stateAt = now;
  }

  h.spawnDebris('sunspark', s.x, s.y, 14, 5.2);
  h.emitBeat('sunPin', s.x, s.y);
  if (!wasPinned) {
    h.sim.powers.refund(AUDACITY.actionFaithRefund);
  }
}

export function updateNervousSun(h: AudacityHost, now: number): void {
  const s = h.sun;
  const alive = h.sim.garys.filter((gr) => gr.alive);
  const g =
    alive.length > 0
      ? alive.reduce((best, cur) => (cur.x > best.x ? cur : best), alive[0])
      : h.sim.gary;
  const perches = audacity.sunPerches;

  // 1) Update Light-Bridges (retract timers & permanent lock-on-cross)
  for (const b of h.bridges) {
    if (!b.locked && g.alive && g.x >= b.def.x2 - 14) {
      b.locked = true;
      b.state = 'solid';
      b.solidUntil = 1e12;
    }
    if (b.locked) {
      b.state = 'solid';
    } else if (b.state === 'solid') {
      if (now >= b.solidUntil - AUDACITY.bridgeRetractTelegraphMs) {
        b.state = 'flicker';
        b.retractAt = b.solidUntil;
        h.emitBeat('bridgeRetract', (b.def.x1 + b.def.x2) * 0.5, b.def.y1);
      }
    } else if (b.state === 'flicker') {
      if (now >= b.retractAt) {
        b.state = 'retracted';
      }
    }
    b.body.collisionFilter.mask = b.state === 'retracted' ? 0 : 0xffffffff;
  }

  if (h.sim.won || s.mode === 'porch') {
    s.mode = 'porch';
    s.porchOpen = true;
    s.cloudIntegrity = Math.max(0, s.cloudIntegrity - 0.08);
    if (h.sim.won) {
      if (s.porchPhase === 'none') {
        s.porchPhase = 'brace';
        s.porchPhaseAt = now;
        h.lastFinaleStarAt = -1e9;
        h.finaleNextHopped = false;
      }
      if (h.sim.summitBoopCount > s.boopCount) {
        s.boopCount = h.sim.summitBoopCount;
        if (s.porchPhase === 'brace') {
          s.porchPhase = 'blush';
          s.porchPhaseAt = now;
        }
        h.spawnDebris('sunspark', s.x, s.y, 20, 6.8);
        h.spawnDebris('brass', s.x, s.y, 12, 5.4);
      }
      if (s.porchPhase === 'blush' && now - s.porchPhaseAt >= 900) {
        s.porchPhase = 'beaming';
        s.porchPhaseAt = now;
        h.lastFinaleStarAt = now;
        h.emitBeat('finaleStarShower', s.x, s.y);
        h.spawnDebris('brass', s.x, s.y - 20, 14, 6.2);
        h.spawnDebris('sunspark', s.x, s.y - 20, 14, 5.8);
        if (g.alive) g.say(g.line(LINES.finaleStars), 1800, 'win');
      } else if (s.porchPhase === 'beaming' && now - s.porchPhaseAt >= 1500) {
        s.porchPhase = 'caseClosed';
        s.porchPhaseAt = now;
        h.emitBeat('finaleCaseClosed', h.auditor.x, h.auditor.y);
        h.spawnDebris('brass', h.auditor.x, h.auditor.y, 14, 5.6);
        h.spawnDebris('sunspark', h.auditor.x, h.auditor.y, 10, 5.0);
      } else if (s.porchPhase === 'caseClosed' && now - s.porchPhaseAt >= 1500) {
        s.porchPhase = 'moonSpot';
        s.porchPhaseAt = now;
        h.emitBeat('finaleMoonRise', 14960, 2940);
        if (g.alive) {
          g.facing = 1;
          g.say(g.line(LINES.finaleMoon), 1800, 'win');
        }
      }

      // Ramp golden CASE CLOSED seal progress cleanly from 0 -> 1 once stamped on the porch.
      if (s.porchPhase === 'caseClosed' || s.porchPhase === 'moonSpot') {
        s.caseClosedProgress = Math.min(1, s.caseClosedProgress + TICK_MS / 650);
      }

      // Continuous celebratory lifetime-supply Gold Star fountain once the Sun beams!
      if (
        (s.porchPhase === 'beaming' || s.porchPhase === 'caseClosed' || s.porchPhase === 'moonSpot') &&
        now - h.lastFinaleStarAt >= 260
      ) {
        h.lastFinaleStarAt = now;
        h.spawnDebris('brass', s.x + (h.sim.random() - 0.5) * 90, s.y - 18, 4, 5.6);
        h.spawnDebris('sunspark', s.x + (h.sim.random() - 0.5) * 120, s.y - 24, 3, 5.0);
      }

      // Giant 3D Crescent Moon rises majestically during moonSpot, followed by Gary's eager parting hop & Moon sweat!
      if (s.porchPhase === 'moonSpot') {
        s.moonProgress = Math.min(1, s.moonProgress + TICK_MS / 1800);
        if (!h.finaleNextHopped && now - s.porchPhaseAt >= 1350) {
          h.finaleNextHopped = true;
          s.moonSweating = true;
          h.emitBeat('finaleMoonSweat', 14960, 2940);
          if (g.alive) {
            g.facing = 1;
            g.say(g.line(LINES.finaleNext), 2600, 'win');
            if (g.grounded(now)) {
              Matter.Body.setVelocity(g.body, { x: 2.2, y: -8.6 });
              h.emitSelf({ type: 'garyCue', kind: 'hop', x: g.x, y: g.y });
            }
          }
        }
      }

      // Fly the off-duty Auditor smoothly onto the left porch edge with his coffee cup to applaud the finale!
      if (s.boopCount >= 1) {
        h.auditor.mode = 'onBreak';
        if (h.auditor.x < 14100) {
          h.auditor.x = 14140;
          h.auditor.y = 3050;
        }
        h.auditor.x += (14405 - h.auditor.x) * 0.06;
        h.auditor.y += (3160 + Math.sin(now * 0.004) * 10 - h.auditor.y) * 0.06;
      }

      // Hover right at the Front Porch boop target so Gary literally high-fives the Nervous Sun itself!
      const targetX = h.sim.level.summitX + 36;
      const targetY = h.sim.terrain.heightAt(h.sim.level.summitX) - 208 + Math.sin(now * 0.0035) * 10;
      s.x += (targetX - s.x) * 0.08;
      s.y += (targetY - s.y) * 0.08;
    } else {
      const last = perches[perches.length - 1];
      s.x += (last.x - s.x) * 0.08;
      s.y += (last.y + Math.sin(now * 0.003) * 14 - s.y) * 0.08;
    }
    return;
  }

  // Chrono Bubble freezes & pins the Sun!
  const chrono = h.sim.powers.isPointInChrono(s.x, s.y);
  s.frozen = chrono !== null;
  if (chrono && s.mode !== 'pinned') {
    pinSun(h, 'chrono', AUDACITY.sunPinControlMs, now);
  }

  // Nimbus / Earth Cornering Ledge check on the deck right before the Sun's hiding perch!
  if (g.alive && (s.mode === 'hiding' || s.mode === 'perched') && s.perchIndex >= 1) {
    const prevPerch = perches[s.perchIndex - 1];
    const ledge = prevPerch.cornerLedge;
    if (
      ledge &&
      g.x >= ledge.x1 - 24 &&
      g.x <= ledge.x2 + 24 &&
      g.feetY <= ledge.y + 20
    ) {
      pinSun(h, 'cornered', AUDACITY.sunPinControlMs, now);
    }
  }

  if (s.mode === 'perched') {
    const p = perches[s.perchIndex];
    s.x = p.x;
    s.y = p.y + Math.sin(now * 0.0035) * 14;
    s.flinchProgress = 0;

    if (g.alive && s.perchIndex < perches.length - 1 && g.x >= p.triggerX) {
      s.mode = 'flinch';
      s.stateAt = now;
      h.emitBeat('sunFlinch', s.x, s.y);
      if (now - h.lastSunBarkAt > 3000) {
        h.lastSunBarkAt = now;
        g.say(g.line(LINES.sunHug), 1400, 'lure');
      }
    }
  } else if (s.mode === 'flinch') {
    if (s.frozen) return;
    const elapsed = now - s.stateAt;
    const flinchMs = Math.max(1200, AUDACITY.sunFlinchMs);
    s.flinchProgress = Math.min(1, elapsed / flinchMs);
    const p = perches[s.perchIndex];
    s.x = p.x + Math.sin(now * 0.06) * 7;
    s.y = p.y - s.flinchProgress * 22;

    if (elapsed >= flinchMs) {
      s.mode = 'flee';
      s.stateAt = now;
      s.fromX = s.x;
      s.fromY = s.y;
      s.perchIndex = Math.min(perches.length - 1, s.perchIndex + 1);
      h.emitBeat('sunFlee', s.x, s.y);
      h.spawnDebris('sunspark', s.x, s.y, 12, 5.0);
      if (g.alive && now >= g.speech.until) {
        g.say(g.line(LINES.sunRunsAway), 1500, 'aww');
      }
    }
  } else if (s.mode === 'flee') {
    const dest: SunPerchDef = perches[s.perchIndex];
    const dist = Math.hypot(dest.x - s.fromX, dest.y - s.fromY);
    const durMs = Math.max(450, (dist / Math.max(200, AUDACITY.sunFleeSpeed)) * 1000);
    const t = Math.min(1, (now - s.stateAt) / durMs);
    const ease = 1 - Math.pow(1 - t, 3);
    s.x = s.fromX + (dest.x - s.fromX) * ease;
    s.y = s.fromY + (dest.y - s.fromY) * ease - Math.sin(t * Math.PI) * 90;
    if (t >= 1) {
      s.mode = 'hiding';
      s.stateAt = now;
      s.x = dest.x;
      s.y = dest.y;
      s.cloudIntegrity = 1;
    }
  } else if (s.mode === 'hiding') {
    const p = perches[s.perchIndex];
    // Peek nervously leftward toward the bridge lip so the Boss stays visibly on-screen while remaining safe for Tether/Boulder!
    const peekMinX = p.x - 320;
    const wantX = Math.min(p.x, Math.max(g.x + 340, peekMinX));
    s.x += (wantX - s.x) * 0.08 + Math.sin(now * 0.004) * 0.6;
    s.y = p.y + Math.sin(now * 0.005) * 8;
    s.cloudIntegrity = Math.min(1, s.cloudIntegrity + 0.02);
    // If a speedrunner vaults the retracted bridge onto this perch deck without pinning first, the Sun panics and flees ahead!
    if (g.alive && s.perchIndex < perches.length - 1 && g.x >= p.deckX1) {
      s.mode = 'flinch';
      s.stateAt = now;
      s.cloudIntegrity = 0;
      h.emitBeat('sunFlinch', s.x, s.y);
    }
  } else if (s.mode === 'pinned') {
    const p = perches[s.perchIndex];
    s.x = p.x + (s.pinKind === 'boulder' ? Math.sin(now * 0.04) * 5 : 0);
    s.y = p.y;
    const garyArrived =
      g.alive &&
      s.perchIndex < perches.length - 1 &&
      Boolean(h.bridges[s.perchIndex]?.locked) &&
      g.x >= p.triggerX;
    if (now >= s.pinnedUntil || garyArrived) {
      if (s.perchIndex >= perches.length - 1) {
        s.mode = 'porch';
        s.porchOpen = true;
      } else if (garyArrived) {
        // Gary just reached the Sun's perch deck — it panics and immediately flinches to flee ahead!
        s.mode = 'flinch';
        s.pinKind = 'none';
        s.stateAt = now;
        h.emitBeat('sunFlinch', s.x, s.y);
        if (now - h.lastSunBarkAt > 3000) {
          h.lastSunBarkAt = now;
          g.say(g.line(LINES.sunHug), 1400, 'lure');
        }
      } else {
        const bridge = h.bridges[s.perchIndex];
        s.mode = bridge?.locked ? 'perched' : 'hiding';
        s.pinKind = 'none';
        s.stateAt = now;
      }
    }
  }
}

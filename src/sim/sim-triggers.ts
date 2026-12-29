import { GARY } from './config';
import type { Gary } from './gary';
import {
  BoulderZone,
  CosmicRubberStamp,
  CrumbleBridge,
  HotSpringGeyser,
  MovingPlatform,
  NervousSunFlare,
  PneumaticSoulTube,
  RotatingSlab,
  VolcanicBlowhole,
  type Hazard,
  type Spawner,
} from './hazards';
import type { LevelDef, Pt } from './level';
import type { Modifiers } from './sim-events';
import type { Terrain } from './terrain';

/** Public Sim surface required by custom-level trigger helpers. */
export interface TriggerHost {
  readonly level: LevelDef;
  readonly gary: Gary;
  readonly garys?: readonly Gary[];
  readonly terrain: Terrain;
  readonly modifiers: Readonly<Modifiers>;
  readonly reachedCheckpoints: Set<number>;
  readonly triggerPadPressed: boolean[];
  readonly pendingTriggerFires: Array<{ fireAt: number; targetId: string }>;
  readonly firedQuipAt: Map<number, number>;
  readonly hazards: readonly Hazard[];
  readonly spawners: readonly Spawner[];
  checkpoint: Pt;
  readonly won: boolean;
  message(text: string, ms?: number): void;
}

export function stepCustomCheckpoints(host: TriggerHost): void {
  const cps = host.level.checkpoints;
  if (!cps || cps.length === 0) return;
  const garys = host.garys ?? [host.gary];
  for (let i = 0; i < cps.length; i++) {
    if (host.reachedCheckpoints.has(i)) continue;
    const cp = cps[i];
    const cpY = cp.y ?? host.terrain.heightAt(cp.x);
    const hit = garys.some(
      (g) => g.alive && g.x >= cp.x && (cp.y === undefined || Math.abs(g.feetY - cpY) <= 72),
    );
    if (!hit) continue;
    host.reachedCheckpoints.add(i);
    const save = !host.modifiers.ironGary && cp.x > host.checkpoint.x;
    if (save) {
      host.checkpoint = { x: cp.x, y: cpY - GARY.radius - 4 };
      host.message(`Checkpoint: ${cp.label ?? 'Flag'} · Saved`, 2600);
    }
  }
}

export function stepQuipTriggers(host: TriggerHost, now: number): void {
  const quips = host.level.quipTriggers;
  if (!quips || quips.length === 0) return;
  const garys = host.garys ?? [host.gary];
  for (let i = 0; i < quips.length; i++) {
    const qt = quips[i];
    const g = garys.find(
      (gr) =>
        gr.alive &&
        Math.abs(gr.x - qt.x) <= 32 &&
        (qt.y === undefined || Math.abs(gr.feetY - qt.y) <= 84),
    );
    if (!g) continue;
    const last = host.firedQuipAt.get(i);
    if (qt.once !== false) {
      if (last !== undefined) continue;
    } else if (last !== undefined && now - last < 4000) {
      continue;
    }
    host.firedQuipAt.set(i, now);
    g.say(qt.text, 2200, 'notice');
  }
}

/** Fire one trigger pad target (immediate or after queued delay). */
export function activateTriggerTarget(host: TriggerHost, targetId: string, now: number): void {
  for (const h of host.hazards) {
    if (h.removed) continue;
    if (h instanceof MovingPlatform && h.def.id === targetId) {
      h.triggerToggle();
    } else if (h instanceof RotatingSlab && h.def.id === targetId) {
      h.triggerToggle();
    } else if (h instanceof HotSpringGeyser && h.def.id === targetId) {
      h.externalCapUntil = now < h.externalCapUntil ? 0 : now + 60_000;
    } else if (h instanceof VolcanicBlowhole && h.def.id === targetId) {
      h.externalCapUntil = now < h.externalCapUntil ? 0 : now + 60_000;
    } else if (h instanceof PneumaticSoulTube && h.def.id === targetId) {
      h.flipDiverter(now, h.route === 'express' ? 'reject' : 'express');
    } else if (h instanceof CrumbleBridge && h.def.id === targetId) {
      h.triggerToggle(now);
    } else if (h instanceof CosmicRubberStamp && h.def.id === targetId) {
      h.triggerToggle();
    } else if (h instanceof NervousSunFlare && h.def.id === targetId) {
      h.triggerToggle();
    }
  }
  for (const spawner of host.spawners) {
    if (spawner instanceof BoulderZone && spawner.def.id === targetId) {
      spawner.triggerSpawn(now);
    }
  }
}

/** Return deduplicated trigger-target item IDs in order from `targetIds` then legacy `targetId`. */
function getTriggerPadTargets(pad: {
  targetId?: string;
  targetIds?: readonly string[];
}): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw: unknown): void => {
    if (typeof raw !== 'string') return;
    const id = raw.trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  if (Array.isArray(pad.targetIds)) {
    for (const id of pad.targetIds) add(id);
  }
  add(pad.targetId);
  return out;
}

export function stepTriggerPads(host: TriggerHost, now: number): void {
  const pads = host.level.triggerPads;
  const garys = host.garys ?? [host.gary];
  if (pads && pads.length > 0 && !host.won) {
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      const hw = (pad.width ?? 64) / 2;
      const padY = pad.y ?? host.terrain.heightAt(pad.x);
      const on = garys.some(
        (g) => g.alive && Math.abs(g.x - pad.x) <= hw + GARY.radius * 0.5 && Math.abs(g.feetY - padY) <= 28,
      );
      const wasOn = host.triggerPadPressed[i] ?? false;
      host.triggerPadPressed[i] = on;
      if (!on || wasOn) continue;
      const targets = getTriggerPadTargets(pad);
      if (targets.length === 0) continue;
      const delayMs = pad.delayMs ?? 0;
      for (const targetId of targets) {
        if (delayMs <= 0) activateTriggerTarget(host, targetId, now);
        else host.pendingTriggerFires.push({ fireAt: now + delayMs, targetId });
      }
    }
  }
  if (host.pendingTriggerFires.length > 0) {
    for (let i = 0; i < host.pendingTriggerFires.length; ) {
      const pending = host.pendingTriggerFires[i];
      if (pending.fireAt <= now) {
        host.pendingTriggerFires.splice(i, 1);
        activateTriggerTarget(host, pending.targetId, now);
      } else {
        i++;
      }
    }
  }
}

// Pure deterministic Official Sunset Sprint replay format & headless verifier.
// Zero DOM / Three.js dependencies: safe to run in tests or a Cloudflare Worker.

import { SPRINT_REPLAY_MAX_INPUTS } from './config';
import { buildLevel, getLevel, type LevelDef } from './level';
import { normalizeLoadout, resolveAllowedLoadout, type PowerKind } from './powers';
import { Sim } from './sim';
import type { WorldAction } from './world-rules';

export const SPRINT_REPLAY_VERSION = 1;

export type SprintReplayAction =
  | { kind: 'gust'; x: number; y: number; dx: number; dy: number }
  | { kind: 'earth' | 'boulder' | 'nimbus' | 'tether' | 'chrono'; x: number; y: number };

export type SprintReplayInput =
  | { tick: number; kind: 'gust'; x: number; y: number; dx: number; dy: number }
  | { tick: number; kind: 'earth' | 'boulder' | 'nimbus' | 'tether' | 'chrono'; x: number; y: number }
  | { tick: number; kind: 'worldAction'; action: WorldAction };

export interface SprintReplayPayload {
  version: typeof SPRINT_REPLAY_VERSION;
  levelId: string;
  courseRevision: number;
  seed: number;
  loadout: PowerKind[];
  totalTicks: number;
  timeMs: number;
  inputs: SprintReplayInput[];
}

export interface SprintReplayVerification {
  ok: boolean;
  reason?: string;
  verifiedTimeMs?: number;
}

/** Verification replay cap (5 minutes): longest Official Sprint bronze target is well under this. */
const MAX_VERIFY_TICKS = 60 * 60 * 5;
/** Allowed drift between the claimed finish time and the replayed finish time. */
const VERIFY_TIME_TOLERANCE_MS = 50;
/** Generous coordinate magnitude guard so malformed payloads cannot destabilize the sim. */
const MAX_INPUT_MAGNITUDE = 1_000_000;
const VALID_POWER_KINDS: ReadonlySet<string> = new Set<PowerKind>(['gust', 'earth', 'boulder', 'nimbus', 'tether', 'chrono']);

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validInputNumber(value: unknown): value is number {
  return finiteNumber(value) && Math.abs(value) <= MAX_INPUT_MAGNITUDE;
}

function validateLoadout(raw: unknown, allowedPowers?: readonly PowerKind[]): raw is PowerKind[] {
  if (!Array.isArray(raw) || raw.length === 0) return false;
  if (!raw.every((kind) => typeof kind === 'string' && VALID_POWER_KINDS.has(kind))) return false;
  const normalized = allowedPowers
    ? resolveAllowedLoadout(raw as PowerKind[], allowedPowers)
    : normalizeLoadout(raw as PowerKind[]);
  return normalized.length === raw.length && normalized.every((kind, index) => kind === raw[index]);
}

function validateWorldAction(raw: unknown): raw is WorldAction {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const action = raw as Record<string, unknown>;
  if (action.type !== 'toggleTide') return false;
  return Object.keys(action).every((key) => key === 'type');
}

function validateInput(raw: unknown, maxTick: number): raw is SprintReplayInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const input = raw as Record<string, unknown>;
  if (!Number.isInteger(input.tick) || (input.tick as number) < 0 || (input.tick as number) > maxTick) {
    return false;
  }
  if (input.kind === 'worldAction') {
    if (!Object.keys(input).every((key) => key === 'tick' || key === 'kind' || key === 'action')) {
      return false;
    }
    return validateWorldAction(input.action);
  }
  if (!validInputNumber(input.x) || !validInputNumber(input.y)) return false;
  if (input.kind === 'gust') {
    return validInputNumber(input.dx) && validInputNumber(input.dy);
  }
  return (
    input.kind === 'earth' ||
    input.kind === 'boulder' ||
    input.kind === 'nimbus' ||
    input.kind === 'tether' ||
    input.kind === 'chrono'
  );
}

function resolveLevel(payload: SprintReplayPayload, levelOverride?: LevelDef): LevelDef | string {
  if (levelOverride) {
    if (typeof payload.levelId !== 'string' || payload.levelId !== levelOverride.id) {
      return 'Replay levelId does not match the supplied level.';
    }
    return levelOverride;
  }
  if (typeof payload.levelId !== 'string' || payload.levelId.length === 0) {
    return 'Replay is missing a levelId.';
  }
  const entry = getLevel(payload.levelId);
  if (!entry) return `Unknown mountain "${payload.levelId}".`;
  return buildLevel(payload.levelId);
}

function applyReplayInput(sim: Sim, input: SprintReplayInput): void {
  switch (input.kind) {
    case 'gust':
      sim.powers.gustDelta(input.x, input.y, input.dx, input.dy);
      break;
    case 'earth':
      sim.powers.raiseEarth(input.x, input.y);
      break;
    case 'boulder':
      sim.powers.dropBoulder(input.x);
      break;
    case 'nimbus':
      sim.powers.summonNimbus(input.x, input.y);
      break;
    case 'tether':
      sim.powers.summonTether(input.x, input.y);
      break;
    case 'chrono':
      sim.powers.summonChrono(input.x, input.y);
      break;
    case 'worldAction':
      sim.dispatchWorldAction(input.action);
      break;
  }
}

/**
 * Re-simulate an Official Sunset Sprint replay payload headlessly and confirm it
 * reaches the summit cleanly at the claimed time. Pure and deterministic.
 */
export function verifySprintReplay(
  payload: SprintReplayPayload,
  levelOverride?: LevelDef,
): SprintReplayVerification {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'Replay payload is missing.' };
  }
  if (payload.version !== SPRINT_REPLAY_VERSION) {
    return { ok: false, reason: `Unsupported replay version ${String(payload.version)}.` };
  }
  if (!Number.isInteger(payload.courseRevision) || payload.courseRevision < 1) {
    return { ok: false, reason: 'Replay courseRevision must be a positive integer.' };
  }
  if (!validInputNumber(payload.timeMs) || payload.timeMs < 0) {
    return { ok: false, reason: 'Replay timeMs is invalid.' };
  }
  if (!Number.isSafeInteger(payload.seed) || payload.seed < 0) {
    return { ok: false, reason: 'Replay seed is invalid.' };
  }
  if (!Number.isInteger(payload.totalTicks) || payload.totalTicks < 0) {
    return { ok: false, reason: 'Replay totalTicks is invalid.' };
  }
  if (payload.totalTicks > MAX_VERIFY_TICKS) {
    return { ok: false, reason: 'Replay is too long to verify.' };
  }

  const level = resolveLevel(payload, levelOverride);
  if (typeof level === 'string') return { ok: false, reason: level };
  if (!validateLoadout(payload.loadout, level.rules?.allowedPowers)) {
    return { ok: false, reason: 'Replay loadout is invalid.' };
  }
  const canonicalSeed = level.sprint?.seed ?? 1337;
  if (payload.seed !== canonicalSeed) {
    return { ok: false, reason: 'Replay seed does not match the mountain\u2019s Official Sprint seed.' };
  }

  if (!Array.isArray(payload.inputs)) {
    return { ok: false, reason: 'Replay inputs must be an array.' };
  }
  if (payload.inputs.length > SPRINT_REPLAY_MAX_INPUTS) {
    return { ok: false, reason: `Replay has more than ${SPRINT_REPLAY_MAX_INPUTS} inputs.` };
  }
  let previousTick = -1;
  for (const input of payload.inputs) {
    if (!validateInput(input, payload.totalTicks)) {
      return { ok: false, reason: 'Replay contains a malformed input.' };
    }
    if (input.tick < previousTick) {
      return { ok: false, reason: 'Replay inputs are out of tick order.' };
    }
    previousTick = input.tick;
  }

  const sim = new Sim({
    level,
    mode: 'sprint',
    modifiers: { ironGary: true },
    loadout: [...payload.loadout],
    seed: payload.seed,
  });
  // Verifier inputs are already quantized; never re-quantize or record during playback.
  sim.powers.captureReplay = false;

  const maxTicks = Math.min(payload.totalTicks + 60, MAX_VERIFY_TICKS);
  let inputIndex = 0;
  for (let tick = 0; tick < maxTicks && !sim.won; tick++) {
    while (inputIndex < payload.inputs.length && payload.inputs[inputIndex].tick === tick) {
      applyReplayInput(sim, payload.inputs[inputIndex]);
      inputIndex++;
    }
    sim.tick();
    if (sim.deaths > 0) break;
  }

  if (sim.deaths > 0) {
    return { ok: false, reason: 'Replay includes a death.' };
  }
  if (!sim.won || sim.wonAt === null) {
    return { ok: false, reason: 'Replay did not reach the summit.' };
  }

  const verifiedTimeMs = Math.round(sim.wonAt);
  if (Math.abs(verifiedTimeMs - payload.timeMs) > VERIFY_TIME_TOLERANCE_MS) {
    return {
      ok: false,
      reason: 'Replayed finish time does not match the claimed time.',
      verifiedTimeMs,
    };
  }
  return { ok: true, verifiedTimeMs };
}

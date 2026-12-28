import { MathUtils, type BufferGeometry, type Mesh, type Object3D } from 'three';
import type { MarmotGag } from '../../sim/level';
import type { MarmotRig } from '../models/creatures';

export type MarmotReaction = 'shrine' | 'gust' | 'impact' | 'summit' | 'death' | 'lightning' | 'bees';
type StampMark = 'check' | 'cross' | 'star';
type Encounter = 'busy' | 'notice' | 'payoff' | 'recover' | 'done';

// In priority order. An interrupted reaction can finish its remaining beat after the higher-priority one.
const REACTION_SECONDS = {
  lightning: 1.45,
  death: 2.5,
  summit: 3.8,
  impact: 1.3,
  gust: 0.95,
  bees: 1.05,
  shrine: 1.55,
} satisfies Record<MarmotReaction, number>;
const REACTION_ORDER = Object.keys(REACTION_SECONDS) as MarmotReaction[];

export interface MarmotGagPose {
  move: number;
  hop: number;
  rotX: number;
  rotZ: number;
  headX: number;
  headY: number;
  leftX: number;
  rightX: number;
  leftZ: number;
  rightZ: number;
  shock: number;
}

export interface MarmotGagAnimInput {
  rig: MarmotRig;
  t: number;
  facing: 1 | -1;
  beanie: boolean;
  near: boolean;
  offset: number;
  approachSide: number;
  notice: number;
  progress: number;
  action: number;
  motion: number;
  reaction: MarmotReaction | null;
  reactionTime: number;
  react: number;
  gustDir: number;
  mark: StampMark;
}

function snapshot(node: Object3D) {
  return { node, position: node.position.clone(), rotation: node.rotation.clone(), scale: node.scale.clone(), visible: node.visible };
}

export interface MarmotPerformance {
  readonly rig: MarmotRig;
  readonly x: number;
  readonly gag?: MarmotGag;
  readonly facing: 1 | -1;
  readonly summitParty: boolean;
  readonly paddle?: Mesh;
  readonly props: ReturnType<typeof snapshot>[];
  readonly pose: MarmotGagPose;
  readonly input: MarmotGagAnimInput;
  readonly baseY: number;
  phase: Encounter;
  elapsed: number;
  approachSide: number;
  reaction: MarmotReaction | null;
  reactionTime: number;
  timers: Record<MarmotReaction, number>;
  gustDir: number;
  shrineTier: number;
  cheerTier: number;
  cheerTimer: number;
  readonly duckTimer: number;
  readonly eyeCoverTimer: number;
  readonly paddleTimer: number;
  resting: boolean;
  eyesCovered: boolean;
  mark: StampMark;
  partyPop: number;
  card: { index: number; age: number; duration: number; upsideDown: boolean; large: boolean };
}

const smooth = MathUtils.smoothstep;
const clamp01 = (n: number) => MathUtils.clamp(n, 0, 1);

export function makeMarmotPerformance(
  rig: MarmotRig, x: number, facing: 1 | -1, gag: MarmotGag | undefined, beanie: boolean, summitParty = false, paddle?: Mesh,
): MarmotPerformance {
  const { doll, tool, detail, extra, assistant } = rig.set;
  const props = [doll, tool, detail, extra, assistant?.root, assistant?.head, assistant?.paw, assistant?.helmet, rig.helmet]
    .filter((node) => node !== undefined).map(snapshot);
  const pose = { move: 0, hop: 0, rotX: 0, rotZ: 0, headX: -0.1, headY: 0, leftX: -2.08, rightX: -2.36, leftZ: -0.12, rightZ: 0.12, shock: 0 };
  const input: MarmotGagAnimInput = {
    rig, t: 0, facing, beanie, near: false, offset: 0, approachSide: -1, notice: 0, progress: 0, action: 0, motion: 1,
    reaction: null, reactionTime: 0, react: 0, gustDir: 1, mark: 'check',
  };
  const actor: MarmotPerformance = {
    rig, x, facing, gag, summitParty, paddle, props, pose, input, baseY: rig.root.position.y,
    phase: 'busy', elapsed: 0, approachSide: -1, reaction: null, reactionTime: 0,
    timers: { lightning: 0, death: 0, summit: 0, impact: 0, gust: 0, bees: 0, shrine: 0 },
    gustDir: 1, shrineTier: 1, cheerTier: 0, resting: false, eyesCovered: false, mark: 'check', partyPop: 0,
    get cheerTimer() { return Math.max(this.timers.summit, this.timers.shrine); },
    set cheerTimer(seconds) {
      this.timers.summit = this.timers.summit > 0 ? seconds : 0;
      this.timers.shrine = this.timers.shrine > 0 ? seconds : 0;
    },
    get duckTimer() { return Math.max(this.timers.impact, this.timers.lightning); },
    get eyeCoverTimer() { return this.eyesCovered ? this.timers.death : 0; },
    get paddleTimer() { return Math.max(0, this.card.duration - this.card.age); },
    card: { index: 0, age: 0, duration: 0, upsideDown: false, large: false },
  };
  resetMarmotPerformance(actor);
  return actor;
}

export function resetMarmotPerformance(actor: MarmotPerformance) {
  actor.phase = 'busy';
  actor.elapsed = 0;
  actor.approachSide = -1;
  actor.reaction = null;
  actor.reactionTime = 0;
  for (const kind of REACTION_ORDER) actor.timers[kind] = 0;
  actor.shrineTier = 1;
  actor.cheerTier = 0;
  actor.resting = false;
  actor.gustDir = 1;
  actor.eyesCovered = false;
  actor.mark = 'check';
  actor.partyPop = 0;
  actor.card.duration = 0;
  actor.card.age = 0;
  actor.card.index = 0;
  actor.card.upsideDown = false;
  actor.card.large = false;
  // Put the whole set back into its idle pose, including actors outside the camera.
  poseMarmot(actor, -500, 0, false);
  actor.rig.root.visible = !actor.summitParty;
  if (actor.paddle) {
    actor.paddle.position.set(0, 0.5, 0.44);
    actor.paddle.rotation.set(0, 0, 0);
    actor.paddle.scale.setScalar(0.92);
  }
}

function reactionDuration(actor: MarmotPerformance, kind: MarmotReaction) {
  return kind === 'shrine' && actor.shrineTier >= 3 ? 2.2 : REACTION_SECONDS[kind];
}

function arbitrateReaction(actor: MarmotPerformance) {
  actor.reaction = null;
  actor.reactionTime = 0;
  for (const kind of REACTION_ORDER) {
    const remaining = actor.timers[kind];
    if (remaining > 0) {
      actor.reaction = kind;
      actor.reactionTime = reactionDuration(actor, kind) - remaining;
      actor.mark = kind === 'summit' || (kind === 'shrine' && actor.shrineTier >= 3)
        ? 'star'
        : kind === 'death' || kind === 'impact' || kind === 'lightning' ? 'cross' : 'check';
      break;
    }
  }
  actor.cheerTier = actor.timers.summit > 0 ? 3 : actor.timers.shrine > 0 ? actor.shrineTier : 0;
}

export function triggerMarmotReaction(
  actor: MarmotPerformance, kind: MarmotReaction, options?: { dir?: number; tier?: number; eyesCovered?: boolean },
) {
  if (kind === 'gust') actor.gustDir = options?.dir ?? 1;
  if (kind === 'death') actor.eyesCovered = options?.eyesCovered ?? false;
  if (kind === 'shrine') actor.shrineTier = options?.tier ?? 1;
  actor.timers[kind] = reactionDuration(actor, kind);
  arbitrateReaction(actor);
}

export function showMarmotScore(actor: MarmotPerformance, geometry: BufferGeometry, index: number, summit: boolean, large = false) {
  if (!actor.paddle) return;
  actor.paddle.geometry = geometry;
  actor.paddle.visible = true;
  actor.card.index = index;
  actor.card.age = 0;
  actor.card.duration = summit ? 3.2 : 2.5;
  actor.card.upsideDown = !large && (actor.facing < 0 || Math.round(actor.x / 10) % 2 === 0);
  actor.card.large = large;
}

function advanceEncounter(actor: MarmotPerformance, offset: number, dt: number, lead: number) {
  const distance = Math.abs(offset);
  actor.elapsed += dt;
  if (actor.phase === 'done' && distance > 445) {
    actor.phase = 'busy';
    actor.elapsed = 0;
    if (!actor.reaction) actor.mark = 'check';
  } else if (actor.phase === 'busy' && distance <= 215 + lead * 0.64) {
    actor.phase = 'notice';
    actor.elapsed = 0;
    actor.approachSide = Math.sign(offset) || -1;
  } else if (actor.phase === 'notice' && actor.elapsed >= 0.32 && (offset * actor.approachSide <= 18 + lead || actor.elapsed >= 1.15)) {
    // Hold the look long enough to read even if a Gust rockets Gary past the set.
    actor.phase = 'payoff';
    actor.elapsed = 0;
  } else if (actor.phase === 'payoff' && actor.elapsed >= 1.3) {
    actor.phase = 'recover';
    actor.elapsed = 0;
  } else if (actor.phase === 'recover' && actor.elapsed >= 0.65) {
    actor.phase = 'done';
    actor.elapsed = 0;
  }
}

function animateScore(actor: MarmotPerformance, out: MarmotGagPose, reduced: boolean, allowed: boolean) {
  const { paddle, card, rig, facing } = actor;
  if (!paddle) return;
  const delay = card.large ? 0.16 : card.index >= 6 ? 0.58 : 0.06;
  const age = card.age - delay;
  paddle.visible = allowed && actor.paddleTimer > 0;
  if (!paddle.visible) return;
  const lift = smooth(age, 0, card.large ? 0.87 : 0.26);
  const effort = !reduced && card.large ? Math.sin(age * 19) * 0.046 * (1 - lift) : 0;
  const flip = card.upsideDown && !reduced ? Math.PI * (1 - smooth(age, 0.43, 0.78)) : 0;
  paddle.position.set(facing * 0.13, 0.47 + lift * (card.large ? 0.77 : 0.6) + effort, 0.45);
  paddle.rotation.set(-0.11, age < 0 && card.index >= 6 ? 1.52 : 0, flip + effort);
  paddle.scale.setScalar(card.large ? 1.65 : 0.96);
  out.leftX = -1.65 - 1.31 * lift;
  out.rightX = -1.68 - 1.28 * lift;
  out.leftZ = 0.25;
  out.rightZ = -0.25;
  out.headX = age < 0 && card.index >= 6 ? 0.22 : -0.04 - lift * 0.33;
  out.hop *= 0.12;
  const helper = rig.set.assistant;
  if (helper) {
    helper.head.rotation.y = helper.root.position.x > 0 ? -0.66 : 0.66;
    helper.head.rotation.x = -0.29;
    helper.root.rotation.z = helper.root.position.x > 0 ? 0.13 : -0.13;
  }
}

export function updateMarmotPerformance(
  actor: MarmotPerformance, garyX: number, dt: number, t: number, reduced: boolean, won: boolean, lead = 0,
) {
  const offset = garyX - actor.x;
  const distance = Math.abs(offset);
  if (actor.reaction) {
    for (const kind of REACTION_ORDER) actor.timers[kind] = Math.max(0, actor.timers[kind] - dt);
    arbitrateReaction(actor);
  }
  actor.card.age += dt;
  if (actor.summitParty) actor.partyPop = won ? (reduced ? 1 : Math.min(1, actor.partyPop + dt * 4.5)) : 0;
  actor.rig.root.visible = !actor.summitParty || won;
  if (actor.gag) advanceEncounter(actor, offset, dt, lead);
  // A faraway set holds its idle pose if the editor pans to it.
  if (distance > 1000 || !actor.rig.root.visible) {
    if (!actor.resting) poseMarmot(actor, offset, 0, reduced, true);
    actor.resting = true;
    return;
  }
  actor.resting = false;
  poseMarmot(actor, offset, t, reduced);
}

function poseMarmot(actor: MarmotPerformance, offset: number, t: number, reduced: boolean, resting = false) {
  const { rig, input, pose } = actor;
  for (const prop of actor.props) {
    prop.node.position.copy(prop.position);
    prop.node.rotation.copy(prop.rotation);
    prop.node.scale.copy(prop.scale);
    prop.node.visible = prop.visible;
  }
  pose.move = pose.hop = pose.rotX = pose.rotZ = pose.headY = pose.shock = 0;
  pose.headX = -0.1;
  pose.leftX = -2.08;
  pose.rightX = -2.36;
  pose.leftZ = -0.12;
  pose.rightZ = 0.12;

  const elapsed = actor.elapsed;
  const phase = resting ? 'busy' : actor.phase;
  const payoff = phase === 'payoff';
  input.progress = payoff ? clamp01(elapsed / 1.3) : phase === 'recover' ? 1 : 0;
  input.action = payoff ? smooth(elapsed, 0, 0.48) : phase === 'recover' ? 1 - smooth(elapsed, 0.21, 0.65) : 0;
  input.notice = phase === 'notice' ? smooth(elapsed, 0.01, 0.13) : payoff ? 1 - smooth(elapsed, 0, 0.38) : 0;
  input.near = Math.abs(offset) < 250;
  input.offset = offset;
  input.approachSide = actor.approachSide;
  input.t = reduced ? 0 : t + actor.x * 0.004;
  input.motion = reduced ? 0 : 1;
  input.reaction = resting ? null : actor.reaction;
  input.reactionTime = actor.reactionTime;
  const end = input.reaction ? reactionDuration(actor, input.reaction) : 0;
  input.react = end ? (reduced ? 1 : smooth(actor.reactionTime, 0, 0.09) * (1 - smooth(actor.reactionTime, end * 0.62, end))) : 0;
  input.gustDir = actor.gustDir;
  input.mark = actor.mark;

  if (actor.gag) MARMOT_GAG_ANIMATORS[actor.gag](input, pose);
  else animateDefaultMarmot(input, pose);
  if (phase === 'recover' && !input.reaction) {
    pose.headY *= 1 - smooth(elapsed, 0.1, 0.47);
    pose.headX = MathUtils.lerp(pose.headX, -0.1, smooth(elapsed, 0.15, 0.52));
  }
  applyReaction(input, pose, actor);
  animateScore(actor, pose, reduced, !resting && (!input.reaction || input.reaction === 'summit' || (input.reaction === 'death' && !actor.eyesCovered)));
  const comic = input.react > 0.15
    ? actor.reaction === 'shrine' || actor.reaction === 'summit' ? 2 : actor.reaction === 'death' ? 4 : 1
    : input.notice > 0.75 ? 0 : -1;
  if (rig.symbols) {
    for (let i = 0; i < rig.symbols.length; i++) {
      const node = rig.symbols[i];
      node.visible = i === comic && (actor.gag !== 'stampOffice' || input.action < 0.7);
      if (node.visible) node.position.set(pose.move - 0.15, 0.99 + pose.hop, 0.37);
    }
  }
  const [left, right] = rig.arms;
  left.rotation.set(pose.leftX, 0, pose.leftZ);
  right.rotation.set(pose.rightX, 0, pose.rightZ);
  rig.head.rotation.set(pose.headX, pose.headY, 0);
  for (let i = 0; i < rig.pupils.length; i++) {
    rig.pupils[i].position.x = (i === 0 ? -0.081 : 0.081) + MathUtils.clamp(pose.headY * 0.037, -0.026, 0.026);
  }
  rig.mouth.scale.y = 0.019 + 0.049 * pose.shock;
  rig.performer.rotation.set(
    reduced ? MathUtils.clamp(pose.rotX, -0.2, 0.2) : pose.rotX, actor.facing * 0.35,
    reduced ? MathUtils.clamp(pose.rotZ, -0.2, 0.2) : pose.rotZ,
  );
  rig.performer.position.set(pose.move, pose.hop, 0);
  rig.root.position.y = actor.baseY - (actor.summitParty ? (1 - actor.partyPop) * 0.9 : 0);
}

function applyReaction(input: MarmotGagAnimInput, pose: MarmotGagPose, actor: MarmotPerformance) {
  const { react, motion, t, gustDir } = input;
  // A single reaction owns the paws, so a duck and a cheer never compete.
  switch (input.reaction) {
    case 'lightning':
    case 'impact':
      pose.hop = Math.min(pose.hop, -0.18 * react);
      pose.headX = MathUtils.lerp(pose.headX, 0.42, react);
      pose.leftX = pose.rightX = -2.56;
      pose.leftZ = 0.42;
      pose.rightZ = -0.42;
      pose.shock = react;
      break;
    case 'gust':
    case 'bees': {
      const flail = 0.36 * motion * Math.sin(t * 22) * react;
      pose.hop += 0.12 * react * motion;
      pose.rotZ -= gustDir * (motion ? 0.38 : 0.13) * react;
      pose.leftX = -2.84 + flail;
      pose.rightX = -2.84 - flail;
      pose.leftZ = -0.47;
      pose.rightZ = 0.47;
      pose.shock = react;
      break;
    }
    case 'death':
      if (actor.eyesCovered) {
        pose.leftX = pose.rightX = -2.7;
        pose.leftZ = 0.62;
        pose.rightZ = -0.62;
        pose.headX = 0.22;
        pose.hop *= 1 - react;
      } else if (actor.card.index >= 6 && actor.card.age < 0.58) {
        pose.headX = 0.22;
        pose.headY = -0.37 * actor.facing;
      }
      break;
    case 'shrine':
    case 'summit': {
      const cheer = t * (actor.cheerTier >= 3 ? 8 : 5.5);
      pose.leftX = -2.76 + motion * Math.sin(cheer) * 0.21;
      pose.rightX = -2.76 - motion * Math.sin(cheer) * 0.21;
      pose.leftZ = -0.41;
      pose.rightZ = 0.41;
      pose.headX = -0.34;
      pose.hop += motion * react * Math.abs(Math.sin(cheer)) * (actor.cheerTier >= 3 ? 0.13 : 0.06);
      break;
    }
  }
}

function lookAtGary(input: MarmotGagAnimInput, out: MarmotGagPose) {
  out.headY = MathUtils.clamp(input.offset / 120, -0.7, 0.7) * input.notice;
  out.headX = -0.13 - input.notice * 0.11 + input.action * 0.21;
  out.shock = Math.max(input.notice * 0.3, input.action * 0.65);
}

function gust(input: MarmotGagAnimInput) {
  return input.reaction === 'gust' ? input.gustDir * input.react : 0;
}

function acclaim(input: MarmotGagAnimInput) {
  return input.reaction === 'shrine' || input.reaction === 'summit' ? input.react : 0;
}

/** All handlers pose prebuilt pieces using the same encounter timing. */
export const MARMOT_GAG_ANIMATORS: Record<MarmotGag, (input: MarmotGagAnimInput, out: MarmotGagPose) => void> = {
  sketch(input, out) {
    const { doll, tool } = input.rig.set;
    lookAtGary(input, out);
    out.leftX = -1.48 - input.notice * 0.58;
    out.rightX = -1.38 + Math.sin(input.t * 5) * 0.18 * (1 - input.notice) * input.motion;
    out.rightZ = -0.37;
    if (tool) {
      tool.rotation.z = 0.13 + Math.PI * input.action * (input.motion ? 1 : 0.35) + gust(input) * 0.29;
      tool.position.y += 0.26 * (input.notice + input.action);
    }
    if (doll) {
      doll.position.x -= 0.15 * input.action;
      doll.position.y += 0.23 * input.action;
      doll.rotation.y = -0.35 * input.notice;
    }
    out.headY += input.action * 0.61;
  },
  practiceHop(input, out) {
    const { doll } = input.rig.set;
    lookAtGary(input, out);
    const leap = Math.sin(Math.PI * smooth(input.progress, 0, 0.53));
    out.hop = leap * 0.45 * input.motion;
    out.move = input.action * 0.25;
    out.leftX -= leap * 0.75;
    out.rightX -= leap * 0.65;
    if (doll) {
      doll.rotation.z = -1.52 * Math.max(input.action, Math.abs(gust(input)) * 0.72);
      doll.position.x += input.action * 0.13;
      doll.position.y += input.action * 0.13;
    }
    out.headY += input.action * 0.51;
  },
  miniShrine(input, out) {
    lookAtGary(input, out);
    const worship = Math.max(input.action, acclaim(input));
    out.rotX = 0.39 * worship;
    out.headX = 0.52 * worship;
    out.move = 0.17 * worship;
    out.leftX = out.rightX = -1.7 - 0.69 * worship;
    const { tool, doll } = input.rig.set;
    if (tool) tool.rotation.z = (input.t * 1.6) % (2 * Math.PI);
    if (doll) doll.rotation.x = -0.16 * worship;
  },
  honeyHeist(input, out) {
    const { doll, tool, detail } = input.rig.set;
    lookAtGary(input, out);
    const decoy = Math.max(input.action, input.reaction === 'bees' ? input.react : 0);
    const wind = gust(input);
    if (tool) {
      tool.position.x += 1.04 * decoy + Math.sin(input.t * 6) * 0.11 * input.motion + wind * 0.42;
      tool.position.y += Math.cos(input.t * 8) * 0.09 * input.motion - 0.22 * decoy;
      tool.rotation.y = Math.sin(input.t * 4) * 0.52 * input.motion;
    }
    if (doll) doll.rotation.z = -0.41 * decoy;
    if (detail) detail.position.x -= 0.37 * decoy;
    out.move = -0.34 * decoy;
    out.rightX = -1.72 - 0.82 * decoy;
    out.leftZ = 0.43;
  },
  sled(input, out) {
    const { tool, doll, detail } = input.rig.set;
    lookAtGary(input, out);
    const slide = Math.max(input.action, input.reaction === 'impact' ? input.react : 0);
    if (tool) {
      tool.position.x += 0.94 * slide + 0.27 * gust(input);
      tool.position.y += 0.11 * slide;
      tool.rotation.z = 0.23 * slide;
    }
    if (doll) doll.rotation.x = -0.19 * slide;
    if (detail) detail.rotation.z = -0.8 * slide;
    out.rightX = -1.45 - 1.06 * slide;
    out.rotZ = -0.18 * slide;
  },
  staticSummit(input, out) {
    const show = Math.max(input.action, acclaim(input), input.reaction === 'lightning' ? input.react : 0);
    lookAtGary(input, out);
    const { doll } = input.rig.set;
    if (doll) {
      doll.position.x -= 0.32 * show;
      doll.position.y += 0.69 * show;
    }
    out.rightX = -1.83 - 0.88 * show;
    out.leftX = -1.73 - 0.91 * show;
    out.rotZ = input.motion * Math.sin(input.t * 13) * 0.09 * show;
  },
  snowboard(input, out) {
    const { doll, assistant } = input.rig.set;
    lookAtGary(input, out);
    const jump = Math.sin(Math.PI * smooth(input.progress, 0, 0.65));
    if (doll) {
      doll.position.x += 0.86 * input.action + gust(input) * 0.3;
      doll.position.y += 0.58 * jump * input.motion;
      doll.rotation.z = -0.92 * input.action + 0.55 * jump * input.motion;
      doll.rotation.y = 0.59 * input.action;
    }
    if (assistant) {
      assistant.root.rotation.z = -0.25 * input.action;
      assistant.paw.rotation.x = -2.25 * input.action;
    }
    out.move = 0.18 * input.notice;
  },
  marshmallow(input, out) {
    const { doll, tool, detail } = input.rig.set;
    lookAtGary(input, out);
    const toast = Math.max(input.action, input.reaction === 'lightning' ? input.react : 0);
    if (tool) tool.scale.y = 1 + toast * 0.95 + Math.abs(gust(input)) * 0.25;
    if (doll) {
      doll.position.x += 0.29 * toast;
      doll.position.y += 0.25 * toast;
      doll.rotation.z = -0.68 * toast;
    }
    if (detail) detail.visible = toast > 0.57;
    out.rightX = -1.18 - 1.12 * toast;
    out.rightZ = 0.51;
  },
  auroraCheer(input, out) {
    const { doll, tool, assistant } = input.rig.set;
    lookAtGary(input, out);
    const lift = Math.max(input.action, acclaim(input));
    if (doll) {
      doll.position.y += 0.82 * lift;
      doll.position.x -= 0.53 * lift;
      doll.rotation.z = -0.14 * lift;
    }
    if (tool) {
      tool.visible = lift > 0.65;
      tool.position.set(0.11, 1.48, 0.27);
      tool.rotation.z = input.t * 1.3;
    }
    if (assistant) assistant.head.rotation.x = 0.61 * lift;
    out.leftX = out.rightX = -1.82 - 1.19 * lift;
  },
  sunbathe(input, out) {
    const { tool, doll } = input.rig.set;
    lookAtGary(input, out);
    const shade = Math.max(input.action, Math.abs(gust(input)));
    if (tool) {
      tool.rotation.z = -0.68 * shade - 0.63 * gust(input);
      tool.position.x += 0.17 * shade;
    }
    if (doll) doll.rotation.z = -0.36 * shade;
    out.move = 0.37 * shade;
    out.headX = 0.52 * shade;
    out.hop = -0.17 * shade;
    out.shock = shade;
  },
  lavaSmore(input, out) {
    const { tool, doll, detail, extra } = input.rig.set;
    lookAtGary(input, out);
    const scorch = Math.max(input.action, input.reaction === 'impact' || input.reaction === 'lightning' ? input.react : 0);
    if (tool) tool.rotation.z = 0.66 * scorch + gust(input) * 0.42;
    if (doll) doll.rotation.z = -0.31 * scorch;
    if (detail) detail.scale.y = 1 + 2.1 * scorch;
    if (extra) extra.visible = scorch > 0.55;
    out.move = -0.29 * scorch;
    out.rightX = -1.61 - 1.12 * scorch;
  },
  palmFan(input, out) {
    const { tool, detail } = input.rig.set;
    lookAtGary(input, out);
    const fan = Math.max(input.action, Math.abs(gust(input)));
    if (tool) {
      tool.position.x += 0.13 * fan;
      tool.rotation.z = -0.65 * fan + Math.sin(input.t * (5 + 6 * fan)) * 0.32 * input.motion + 0.38 * gust(input);
    }
    if (detail) detail.rotation.z = -0.16 * fan;
    out.rightX = -1.71 + Math.sin(input.t * (5 + 6 * fan)) * 0.39 * input.motion;
    out.headX = 0.3 * fan;
    out.rotZ = 0.37 * fan;
    out.hop = -0.16 * fan;
  },
  sunHat(input, out) {
    const { tool, doll } = input.rig.set;
    lookAtGary(input, out);
    if (tool) {
      tool.position.y += 0.37 * input.action;
      tool.rotation.z = Math.PI * 0.12 * input.action + gust(input) * 0.36;
    }
    if (doll) doll.position.y += 0.43 * input.action;
    out.headY += (input.motion ? Math.sin(input.t * 9) : 0.7) * input.action * 0.58;
    out.leftX = out.rightX = -1.54 - 0.88 * input.action;
  },
  sandCastle(input, out) {
    const { tool, doll, detail, assistant } = input.rig.set;
    lookAtGary(input, out);
    const built = Math.max(input.action, acclaim(input));
    if (tool) {
      tool.scale.y = 0.15 + 0.89 * built;
      tool.rotation.z = 0.17 * gust(input);
    }
    if (doll) {
      doll.rotation.z = -0.45 * built;
      doll.visible = built < 0.74;
    }
    if (detail) detail.rotation.z = -1.5 * built;
    if (assistant) assistant.root.rotation.z = 0.24 * built;
    out.rightX = -1.75 - 0.57 * built;
  },
  obeliskCheer(input, out) {
    const { tool, doll, assistant } = input.rig.set;
    lookAtGary(input, out);
    const reveal = Math.max(input.action, acclaim(input));
    if (tool) {
      tool.position.x += 0.42 * reveal;
      tool.position.y -= 0.11 * reveal;
      tool.rotation.z = -0.94 * reveal;
    }
    if (doll) {
      doll.visible = reveal > 0.26;
      doll.position.y += 0.26 * reveal;
    }
    if (assistant) assistant.head.rotation.x = 0.59 * reveal;
    out.leftX = out.rightX = -1.54 - reveal * 1.08;
  },
  cloudClipboard(input, out) {
    const { tool, detail, doll } = input.rig.set;
    lookAtGary(input, out);
    if (tool) tool.rotation.z = 0.13 - 0.31 * input.action;
    if (detail) {
      detail.position.x -= 0.64 * input.action - 0.49 * gust(input);
      detail.position.y += 0.28 * input.action;
      detail.rotation.z = 0.33 * input.action;
    }
    if (doll) doll.rotation.z = 0.09 * input.action;
    out.headX = 0.28 * input.action;
    out.rightX = -1.52 - input.action * 0.64;
  },
  zeroGFloat(input, out) {
    const { doll, tool } = input.rig.set;
    lookAtGary(input, out);
    const drift = Math.max(input.action, Math.abs(gust(input)));
    out.move = -0.59 * drift;
    out.hop = (input.motion ? 0.72 : 0.25) * drift;
    out.rotZ = 0.89 * drift;
    out.leftZ = -0.62 * drift;
    if (tool) tool.rotation.z = -0.42 * drift;
    if (doll) {
      doll.position.x += 0.68 * drift + gust(input) * 0.22;
      doll.position.y += (input.motion ? 0.79 : 0.32) * drift;
      doll.rotation.z = -1.44 * drift;
    }
  },
  finalePanel(input, out) {
    const { doll, tool, assistant } = input.rig.set;
    lookAtGary(input, out);
    const verdict = Math.max(input.action, acclaim(input));
    const knock = 1 - smooth(input.progress, 0.35, 0.56);
    if (tool) {
      tool.position.y += 0.24 * verdict * knock;
      tool.rotation.z = -verdict * (0.49 + 0.77 * knock);
    }
    if (doll) doll.rotation.y = 0.24 * verdict;
    if (assistant) {
      assistant.head.rotation.x = 0.48 * verdict;
      assistant.root.rotation.z = 0.19 * verdict;
      assistant.paw.rotation.x = -1.63 * verdict;
    }
    out.move = -0.21 * verdict;
    out.headX = 0.48 * verdict;
  },
  safetyDemo(input, out) {
    const { doll, tool, assistant } = input.rig.set;
    lookAtGary(input, out);
    const wind = gust(input);
    const impact = input.reaction === 'impact' && input.reactionTime >= 0.12;
    const toss = smooth(input.progress, 0.03, 0.42);
    if (doll) {
      doll.position.x += 0.25 * input.action - Math.abs(wind) * 0.62;
      doll.position.y += Math.sin(Math.PI * toss) * 0.4 * input.motion + 0.18 * Math.abs(wind) - 0.14 * input.action;
      doll.rotation.z = -1.48 * input.action + 0.87 * wind;
    }
    if (tool) {
      tool.scale.y = 1 + 0.48 * input.action;
      tool.rotation.z = 0.35 * input.action;
    }
    if (assistant) {
      assistant.paw.rotation.x = -1.2 - 1.64 * Math.sin(Math.PI * toss) * input.motion;
      assistant.root.rotation.z = 0.23 * input.action;
      if (assistant.helmet) assistant.helmet.visible = impact;
    }
    if (input.rig.helmet) input.rig.helmet.visible = impact;
    out.leftX = -1.91 - 0.62 * input.notice;
    out.rightX = -1.9 - 0.66 * input.action;
  },
  burrowRelay(input, out) {
    lookAtGary(input, out);
    const popped = input.notice > 0 || input.action > 0;
    const route = -0.65 * input.approachSide;
    const firstHole = input.progress === 0 && Math.abs(input.offset) > 103;
    out.move = (input.progress > 0.32 || input.reaction === 'gust' ? 1 : popped && firstHole ? -1 : 0) * route;
    const diving = input.motion * Math.sin(Math.PI * smooth(input.progress, 0.02, 0.32)) * 0.62;
    out.hop = input.reaction === 'lightning' ? -0.82 : (popped ? -0.15 : -0.36) - diving;
    const disguise = input.rig.set.tool;
    if (disguise) {
      const wind = gust(input);
      disguise.visible = input.reaction !== 'lightning' && (input.progress > 0.34 && input.action > 0.17 || input.reaction === 'gust');
      disguise.position.x += 0.81 * wind;
      disguise.position.y -= 0.33 * Math.abs(wind);
      disguise.rotation.z = wind * 1.6;
    }
  },
  fieldCamera(input, out) {
    const { tool, detail, assistant } = input.rig.set;
    lookAtGary(input, out);
    const wind = Math.abs(gust(input));
    if (tool) {
      tool.rotation.y = MathUtils.lerp(MathUtils.clamp(input.offset / 190, -0.65, 0.65), -Math.PI * 0.57, wind);
      tool.rotation.x = -0.21 * input.action;
    }
    if (detail) {
      detail.visible = input.action > 0.5 || wind > 0.55;
      detail.position.y += 0.49 * Math.max(input.action, wind);
      detail.position.x += 0.2 * input.action;
      detail.rotation.z = -0.21 * input.action;
    }
    if (assistant) {
      assistant.root.position.x -= 0.35 * input.action;
      assistant.root.position.y += (input.motion ? 0.21 : 0.05) * input.action;
      assistant.root.rotation.z = 0.36 * input.action;
    }
    out.rightX = -1.47 - 0.66 * input.notice;
  },
  impactLab(input, out) {
    const { tool, detail, extra } = input.rig.set;
    lookAtGary(input, out);
    const impact = input.reaction === 'impact';
    const dialTime = impact ? input.reactionTime : input.progress * 1.3;
    const offscale = impact ? smooth(dialTime, 0, 0.18) * input.react : input.action;
    const correction = offscale * smooth(dialTime, 0.31, input.motion ? 0.69 : 0.91);
    if (tool) tool.rotation.z = -2.65 * correction;
    if (detail) {
      const wind = gust(input);
      detail.rotation.z = 0.6 - 2.03 * offscale + wind * (input.motion ? 15 * input.reactionTime : 0.65);
    }
    if (extra && input.reaction === 'lightning') {
      extra.position.y -= 0.75 * input.react;
      extra.rotation.z = 0.73 * input.react;
    }
    out.rightX = -1.71 - 0.77 * correction;
    out.headY += 0.45 * correction;
  },
  emergencyCrew(input, out) {
    const { tool, assistant } = input.rig.set;
    lookAtGary(input, out);
    const rescue = input.reaction === 'death' ? input.react : 0;
    const wind = gust(input);
    const deploy = Math.max(input.notice, input.action, rescue);
    const launch = Math.sin(Math.PI * smooth(input.progress, 0.07, 0.85)) * input.action;
    if (tool) {
      tool.position.x += 0.15 * rescue;
      tool.scale.x = (0.55 + 0.45 * deploy) * (1 - 0.64 * Math.abs(wind));
      tool.scale.y = 1 - 0.37 * launch;
      tool.rotation.z = 1.2 * wind + 0.27 * (1 - deploy);
    }
    if (assistant) {
      assistant.root.position.y += launch * (input.motion ? 1.09 : 0.31) - 0.16 * Math.abs(wind);
      assistant.root.position.x -= 0.33 * Math.abs(wind) - 0.18 * input.action;
      assistant.root.rotation.z = -1.42 * launch + 0.55 * wind;
    }
    out.move = 0.37 * Math.max(rescue, input.action);
    out.hop = (0.1 + (input.motion ? 0.19 : 0) * (1 - launch)) * input.action;
  },
  stampOffice(input, out) {
    const { tool, detail, extra, assistant } = input.rig.set;
    lookAtGary(input, out);
    const stamping = Math.max(input.action, input.react);
    const slip = smooth(input.progress, 0.29, 0.58) * input.action;
    const timing = input.t * 4 + 24 * input.progress * input.progress + input.reactionTime * 9 * stamping;
    const pound = input.motion ? Math.abs(Math.sin(timing)) : 0;
    if (tool) {
      tool.position.y += 0.23 * pound * (1 - slip) + 0.17 * slip;
      tool.position.x += 0.22 * slip + 0.22 * gust(input);
      tool.rotation.z = -1.02 * slip;
    }
    if (detail) detail.position.x += 0.17 * pound - 0.24 * slip;
    if (extra) {
      extra.visible = slip > 0.69 || input.react > 0.68;
      for (const seal of extra.children) seal.visible = seal.name === input.mark;
    }
    if (assistant) assistant.head.rotation.z = -0.29 * slip;
    out.rightX = -1.78 - 0.62 * pound;
    out.leftX = -1.37;
  },
};

export function animateDefaultMarmot(input: MarmotGagAnimInput, out: MarmotGagPose): void {
  const cheer = input.near && input.beanie;
  const p = input.t * (cheer ? 5.1 : 2.3);
  const swing = input.motion * (cheer ? 0.3 : 0.11);
  out.leftX = (cheer ? -2.6 : -2.08) + Math.sin(p) * swing;
  out.rightX = (cheer ? -2.6 : -2.36) + Math.cos(p) * swing;
  out.headY = input.near ? MathUtils.clamp(input.offset / 230, -0.36, 0.36) : 0;
  out.hop = cheer ? Math.abs(Math.sin(p)) * 0.05 * input.motion : 0;
}

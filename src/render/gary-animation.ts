import { MathUtils } from 'three';
import { GARY } from '../sim/config';
import type { LuringHazardKind } from '../sim/hazards/hazard';
import type { Sim, SimEvent } from '../sim/sim';
import type { Gary } from '../sim/gary';
import { UNIT } from './coords';

const { clamp, smoothstep } = MathUtils;
export const SIDE_YAW = Math.PI / 2 - 0.8;
const tau = Math.PI * 2;
const stance = 0.35; // fraction of a cycle the boot stays planted within leg reach

function neutral(g: Gary) {
  return {
    bodyY: 0, bodyRotZ: 0, stretch: 1, lean: 0, yaw: SIDE_YAW * g.facing,
    headTilt: 0, headTurn: 0, hatTilt: 0, gazeX: 0, gazeY: 0, blink: 0,
    packBob: 0, packTilt: 0, pupil: 1, mouthOpen: 0.3, mouthWidth: 1, thumb: 0,
    shL: 0.1, shR: -0.1, shLz: 0.12, shRz: -0.12, elL: -0.2, elR: -0.2,
    hipL: 0, hipR: 0, knL: 0, knR: 0, bootL: 0, bootR: 0,
  };
}
type Pose = ReturnType<typeof neutral>;

// Solve the two leg segments to a boot position. During stance the foot travels
// backwards by the distance Gary moves, including the foreshortening from yaw.
function stepLeg(phase: number, stride: number, slope: number, side: number, lift: number) {
  const swing = phase >= stance;
  const u = swing ? (phase - stance) / (1 - stance) : phase / stance;
  const z = stride * (swing ? 2 * smoothstep(u, 0, 1) - 1 : 1 - 2 * u);
  // Fuller arc than sin^2 so the swinging boot clears rising uphill terrain from toe-off to heel-strike.
  const up = swing ? Math.sin(Math.PI * u) ** 0.82 : 0;
  const slopeY = slope * (z * Math.sin(SIDE_YAW) + side * 0.1 * Math.cos(SIDE_YAW));
  const down = clamp(0.397 - up * lift - slopeY, 0.13, 0.446);
  const d = Math.min(0.45, Math.hypot(z, down));
  const knee = Math.acos(clamp((d * d - 0.24 ** 2 - 0.21 ** 2) / (2 * 0.24 * 0.21), -1, 1));
  const hip = Math.atan2(z, down) + Math.atan2(0.21 * Math.sin(knee), 0.24 + 0.21 * Math.cos(knee));
  return { hip, knee, boot: hip - knee - Math.atan(slope) * Math.sin(SIDE_YAW) - up * 0.34 };
}

function walk(p: Pose, g: Gary, slope: number, x: number, sprintZeal = 0) {
  // Contact friction changes the reported velocity even on a steady walk.
  // Use the faster of intent and actual horizontal speed so momentum glides keep striding naturally.
  const speed = Math.max(Math.abs(g.drive ?? 0), Math.abs(g.body.velocity.x));
  const amount = smoothstep(speed, 0, 1.1);
  const run = Math.max(smoothstep(speed, 1.6, 2.6), sprintZeal * 0.65);
  const cycle = 40 - 7 * sprintZeal; // px travelled per full stride (gentle shrink so boots stay planted at high Zeal)
  const phase = ((x * g.facing / cycle) % 1 + 1) % 1;
  const stride = Math.min(0.24, amount * cycle * stance / (2 * UNIT * 1.2 * Math.sin(SIDE_YAW)));
  const uphill = Math.max(0, slope);
  const lift = amount * (0.12 + run * 0.055 + uphill * 0.11);
  const left = stepLeg(phase, stride, slope, -1, lift);
  const right = stepLeg((phase + 0.5) % 1, stride, slope, 1, lift);
  p.hipL = left.hip;
  p.hipR = right.hip;
  p.knL = left.knee;
  p.knR = right.knee;
  p.bootL = left.boot;
  p.bootR = right.boot;
  const pump = Math.cos(phase * tau) * amount;
  p.shL = pump * (0.6 + run * 0.36 + sprintZeal * 0.1);
  p.shR = -p.shL;
  p.elL = p.elR = -0.25 - run * 0.65;
  const bob = Math.sin(phase * tau) ** 2;
  // Exact circle-on-slope compensation (without over-sinking the boots into the terrain on steep climbs).
  const secMinus1 = 1 / Math.cos(Math.atan(slope)) - 1;
  const slopeSink = secMinus1 * 0.28;
  p.bodyY = -0.05 - slopeSink + amount * (0.012 + Math.min(0.016, run * 0.012)) * bob;
  p.packBob = amount * 0.012 * (bob - 0.5);
  p.packTilt = 0.045 * pump;
  p.lean = amount * (0.12 + run * 0.14 + sprintZeal * 0.11 + uphill * 0.16);
  p.headTilt = -0.6 * p.lean + 0.016 * pump;
  p.hatTilt = 0.025 * pump;
}

function notice(p: Pose, g: Gary, age: number, moving: boolean) {
  const turn = smoothstep(age, 90, 300);
  const delight = smoothstep(age, 390, 480);
  const crouch = moving ? 0 : smoothstep(age, GARY.noticeMs * 0.72, GARY.noticeMs * 0.96);
  const gasp = smoothstep(age, 180, 340) * (1 - delight);
  p.yaw *= 1 - (moving ? 0.25 : 0.45) * turn;
  p.headTurn = g.facing * 0.35 * turn;
  p.headTilt = -p.gazeY * 0.45 * turn + 0.12 * gasp;
  p.lean = (moving ? p.lean : 0) - 0.18 * gasp + 0.32 * crouch;
  p.pupil = 1 + 0.5 * turn;
  p.mouthOpen = 0.15 + 0.75 * gasp + delight;
  p.mouthWidth = 1 - 0.4 * gasp + 0.3 * delight;
  p.shLz = 0.12 + gasp * 0.55 + delight * 2.32 - crouch * 2.12;
  p.shRz = -p.shLz;
  p.shL = p.shR = crouch * 0.95;
  p.stretch = 1 + 0.08 * gasp - 0.12 * crouch;
  if (!moving) {
    p.bodyY = -0.05 - 0.09 * crouch;
    p.hipL = p.hipR = 0.45 + 0.35 * crouch;
    p.knL = p.knR = 2 * p.hipL;
    p.bootL = p.bootR = -p.hipL;
  }
  if (g.act === 'bearArms') {
    // Deliberate hesitation: after gasping, opens arms wide for a bear hug as he delights and readies to charge.
    p.shL = p.shR = p.shL * (1 - delight) - 1.45 * delight;
    p.shLz = Math.max(p.shLz, 1.35 * delight);
    p.shRz = -p.shLz;
  } else if (g.act === 'goatCharge') {
    // Lowers his head to imitate the goat's charge while moving.
    p.lean = 0.58 * turn;
    p.headTilt = 0.46 * turn;
    p.shL = p.shR = 0.65 * turn;
    p.elL = p.elR = -0.85 * turn;
  }
  if (g.target?.kind === 'pond') p.yaw += 0.28 * crouch * Math.sin(age * 0.041);
  const style = g.target?.noticeStyle;
  if (style === 'skyward') {
    p.gazeY = 1;
    p.headTilt = -0.62 * turn;
    p.lean = -0.22 * turn;
  } else if (style === 'crouch') {
    p.lean += 0.24 * delight;
    p.bodyY -= 0.05 * delight;
  } else if (style === 'tiptoe') {
    p.lean += 0.3 * turn;
    p.bootL += 0.28 * turn;
    p.bootR += 0.28 * turn;
  }
}

type ChasePoseFn = (p: Pose, g: Gary, age: number, beat: number, ground: boolean) => void;

/** Compile-time exhaustive pose registry so every luring hazard has a bespoke Gary comedy gag. */
export const CHASE_POSES: Record<LuringHazardKind, ChasePoseFn> = {
  bear(p, g, _age, beat, ground) {
    // A hug that closes as he gets within reach.
    p.shL = p.shR = -1.55;
    p.shLz = g.engaging ? 0.25 : 1.08 + 0.12 * beat;
    p.shRz = -p.shLz;
    if (ground) p.bodyY += 0.09 * Math.max(0, beat);
  },
  goat(p, _g, _age, beat) {
    // Lowers his head to imitate the mountain goat's charge!
    p.lean = 0.68;
    p.headTilt = 0.52;
    p.shL = 0.72 + 0.14 * beat;
    p.shR = 0.72 - 0.14 * beat;
    p.shLz = 0.38;
    p.shRz = -0.38;
    p.elL = -0.95;
    p.elR = -0.95;
    p.mouthWidth = 1.3;
  },
  beehive(p, g, age, beat, ground) {
    // Reaching up excitedly to poke the hanging beehive.
    p.shL = -2.65 + (g.engaging ? 0.35 * Math.sin(age * 0.032) : 0.15 * beat);
    p.shR = -1.85 - 0.15 * beat;
    p.shLz = 0.32;
    p.shRz = -0.28;
    p.elL = -0.35;
    p.elR = -0.45;
    p.headTilt = -0.58;
    if (ground && g.engaging) p.bodyY += 0.08 * Math.max(0, Math.sin(age * 0.032));
  },
  pond(p, g, _age, beat) {
    p.shL = p.shR = g.diving ? -2.95 : 0.95;
    p.shLz = 0.24;
    p.shRz = -0.24;
    if (g.diving) {
      p.bodyRotZ = -g.facing * 2.6;
      p.hipL = 0.5 * beat;
      p.hipR = -p.hipL;
      p.knL = 0.4 - 0.4 * beat;
      p.knR = 0.4 + 0.4 * beat;
    } else {
      p.lean = 0.45;
      p.headTilt = -0.35;
    }
  },
  chasm(p, _g, _age, beat, ground) {
    p.shL = -1.94 + 0.16 * beat;
    p.shR = -1.55 - 0.16 * beat;
    p.shLz = 0.15;
    p.shRz = -0.24;
    p.lean = 0.42;
    if (ground) {
      p.bodyY += 0.055;
      p.bootL += 0.42;
      p.bootR += 0.42;
    }
  },
  boulder(p, _g, _age, _beat, ground) {
    p.shL = p.shR = -1.1;
    p.shLz = 0.52;
    p.shRz = -0.52;
    p.elL = p.elR = -1.1;
    p.lean = -0.14;
    if (ground) {
      p.bodyY -= 0.07;
      p.knL += 0.35;
      p.knR += 0.35;
      p.hipL += 0.18;
      p.hipR += 0.18;
    }
  },
  storm(p, g, _age, beat, ground) {
    p.shR = -2.95;
    p.shL = g.engaging ? -2.85 : -0.6;
    p.shLz = 0.78;
    p.shRz = -0.52;
    p.headTilt = -0.68;
    p.lean = -0.14;
    if (ground && g.engaging) p.bodyY += 0.14 * Math.max(0, beat);
  },
  snowball(p, _g, age, beat, ground) {
    // Eager snowman-building patting arms out in front!
    const pat = Math.sin(age * 0.024);
    p.shL = -1.42 + 0.22 * pat;
    p.shR = -1.42 - 0.22 * pat;
    p.shLz = 0.72 + 0.14 * beat;
    p.shRz = -0.72 - 0.14 * beat;
    p.elL = -0.72;
    p.elR = -0.72;
    p.lean = 0.24;
    if (ground) p.bodyY += 0.05 * Math.max(0, beat);
  },
  snowballPatch(p, _g, age, beat, ground) {
    // Eager surf crouch leaning into the loose snow mound.
    const hop = Math.sin(age * 0.022);
    p.shL = -0.55;
    p.shR = -0.55;
    p.shLz = 1.48 + 0.16 * beat;
    p.shRz = -1.48 - 0.16 * beat;
    p.elL = -0.35;
    p.elR = -0.35;
    p.lean = 0.36;
    if (ground) p.bodyY += 0.04 * Math.abs(hop);
  },
  avalanche(p, _g, age, _beat, ground) {
    // Wide-eyed head-over-shoulder look back while bolting ahead of the wave!
    const pump = Math.sin(age * 0.03);
    p.headTurn = -0.55;
    p.shL = -1.75 + 0.45 * pump;
    p.shR = -1.75 - 0.45 * pump;
    p.shLz = 0.92;
    p.shRz = -0.92;
    p.lean = 0.44;
    p.mouthOpen = 1;
    if (ground) p.bodyY += 0.06 * Math.abs(pump);
  },
  fallingTree(p, _g, age, beat, ground) {
    // Eager tightrope-walk arms out believing the tipping tree is a free bridge!
    const sway = Math.sin(age * 0.018);
    p.shL = -0.25 + 0.14 * sway;
    p.shR = -0.25 - 0.14 * sway;
    p.shLz = 1.48;
    p.shRz = -1.48;
    p.lean = 0.22;
    p.headTilt = -0.18;
    if (ground) p.bodyY += 0.05 * Math.abs(beat);
  },
  geyser(p, g, age, beat, ground) {
    // Crouching over the steaming vent rubbing his hands warm like a campfire.
    const rub = Math.sin(age * 0.028);
    const warming = g.act === 'warmHands' || g.engaging;
    p.shL = -1.18 + 0.14 * rub;
    p.shR = -1.18 - 0.14 * rub;
    p.shLz = 0.14;
    p.shRz = -0.14;
    p.elL = -1.25;
    p.elR = -1.25;
    p.lean = warming ? 0.56 : 0.34;
    p.headTilt = warming ? 0.26 : 0.1;
    if (ground && warming) {
      p.bodyY -= 0.12;
      p.hipL = p.hipR = 0.72;
      p.knL = p.knR = 1.38;
      p.bootL = p.bootR = -0.52;
    } else if (ground) {
      p.bodyY += 0.04 * Math.max(0, beat);
    }
  },
  chomper(p, g, age, beat, ground) {
    // Leaning far forward with mouth wide open trying to nibble the dangling berry!
    const chomp = Math.sin(age * 0.022);
    p.shL = 0.55;
    p.shR = 0.55;
    p.shLz = 0.42;
    p.shRz = -0.42;
    p.elL = p.elR = -0.65;
    p.lean = g.act === 'nibbleReach' ? 0.62 : 0.42;
    p.headTilt = -0.35 + 0.12 * chomp;
    p.mouthOpen = 0.75 + 0.25 * Math.abs(chomp);
    p.mouthWidth = 1.38;
    if (ground && g.act === 'nibbleReach') p.bodyY += 0.04 * beat;
  },
  lava(p, g, age, beat, ground) {
    // Tiptoe rim balance extending one tentative boot out toward the forbidden soup.
    const wobble = Math.sin(age * 0.018);
    p.shL = -0.32 + 0.18 * wobble;
    p.shR = -0.32 - 0.18 * wobble;
    p.shLz = 1.38;
    p.shRz = -1.38;
    p.elL = p.elR = -0.18;
    p.lean = g.act === 'toeDip' ? 0.38 : 0.24;
    p.headTilt = 0.24;
    if (ground && g.act === 'toeDip') {
      p.hipR = 0.78 + 0.16 * beat;
      p.knR = 0.12;
      p.bootR = 0.55;
      p.bodyRotZ = -g.facing * (0.14 + 0.06 * wobble);
    }
  },
  lavaBomb(p, _g, _age, beat, ground) {
    // Baseball outfielder staring straight up with cupped glove hands tracking the fly ball!
    p.gazeY = 1;
    p.headTilt = -0.78;
    p.shL = -2.15;
    p.shR = -2.15;
    p.shLz = 0.36;
    p.shRz = -0.36;
    p.elL = p.elR = -0.88;
    p.lean = -0.22;
    if (ground) p.bodyY += 0.045 * Math.abs(beat);
  },
  quicksand(p, g, age, _beat, ground) {
    // Planting boots and heaving backward with both hands on the buried relic!
    const heave = Math.sin(age * 0.02);
    const tugging = g.act === 'tugTreasure' || g.inQuicksand;
    p.shL = -1.38 + (tugging ? 0.26 * heave : 0);
    p.shR = -1.38 + (tugging ? 0.26 * heave : 0);
    p.shLz = 0.18;
    p.shRz = -0.18;
    p.elL = p.elR = tugging ? -0.45 - 0.35 * Math.max(0, heave) : -0.4;
    p.lean = tugging ? -0.36 - 0.18 * heave : 0.28;
    p.headTilt = tugging ? 0.28 : 0.12;
    if (ground && tugging) {
      p.hipL = 0.55;
      p.hipR = 0.35;
      p.knL = 0.95;
      p.knR = 0.75;
    }
  },
  dustDevil(p, g, age, _beat, ground) {
    // Carnival ride airplane arms leaning eagerly into the spinning sand funnel!
    const bank = Math.sin(age * 0.025);
    p.shL = -0.12;
    p.shR = -0.12;
    p.shLz = 1.72 + 0.18 * bank;
    p.shRz = -1.72 + 0.18 * bank;
    p.elL = p.elR = -0.08;
    p.lean = 0.36;
    p.bodyRotZ = -g.facing * (0.16 + 0.08 * bank);
    p.mouthWidth = 1.45;
    if (ground) p.bodyY += 0.06 * Math.abs(bank);
  },
  sunPendulum(p, _g, age, beat, ground) {
    // Playground swing leap — both arms stretched overhead trying to grab the swinging disc!
    const hop = Math.max(0, Math.sin(age * 0.019));
    p.gazeY = 1;
    p.shL = -2.85;
    p.shR = -2.85;
    p.shLz = 0.42;
    p.shRz = -0.42;
    p.elL = p.elR = -0.15;
    p.headTilt = -0.64;
    p.lean = 0.1;
    if (ground) p.bodyY += 0.12 * hop + 0.03 * Math.max(0, beat);
  },
  solarPrism(p, g, age, beat, ground) {
    // Beach sunbathing tourist leaning way back with hands behind head!
    const tanning = g.act === 'sunbathe' || g.inSolarBeam;
    if (tanning) {
      p.yaw = 0;
      p.shL = -2.35;
      p.shR = -2.35;
      p.shLz = 0.95;
      p.shRz = -0.95;
      p.elL = p.elR = -1.85;
      p.lean = -0.44;
      p.headTilt = -0.34;
      p.blink = 0.85;
      p.mouthOpen = 0.25;
      p.mouthWidth = 1.42;
      if (ground) {
        p.bodyY -= 0.06;
        p.hipL = 0.32;
        p.hipR = -0.18;
        p.knL = 0.55;
        p.knR = 0.18;
      }
      return;
    }
    p.shL = -1.65;
    p.shR = -1.65;
    p.shLz = 0.95 + 0.1 * beat;
    p.shRz = -0.95 - 0.1 * beat;
    p.elL = p.elR = -0.4;
    p.headTilt = -0.32 + 0.06 * Math.sin(age * 0.014);
  },
  rubberStamp(p, _g, age, beat, ground) {
    // Staring eagerly down at the glowing red DENIED floor target!
    p.lean = 0.34;
    p.headTilt = 0.42;
    p.shL = -0.85 + 0.2 * Math.sin(age * 0.02);
    p.shR = -0.85 - 0.2 * Math.sin(age * 0.02);
    p.shLz = 0.65 + 0.12 * beat;
    p.shRz = -0.65 - 0.12 * beat;
    if (ground) p.bodyY += 0.04 * Math.max(0, beat);
  },
  soulTube(p, _g, age, beat) {
    // Reaching eagerly toward the gleaming brass vacuum tube!
    p.lean = 0.42;
    p.shL = -1.75 + 0.18 * Math.sin(age * 0.024);
    p.shR = -1.65 - 0.18 * Math.sin(age * 0.024);
    p.shLz = 0.55 + 0.12 * beat;
    p.shRz = -0.55 - 0.12 * beat;
  },
  hallMonitor(p, _g, age, beat, ground) {
    // Enthusiastically waving one arm high for a cherub high-five!
    p.shL = -2.75 + 0.32 * Math.sin(age * 0.026);
    p.shR = -0.45;
    p.shLz = 0.72 + 0.15 * beat;
    p.shRz = -0.25;
    p.headTilt = -0.25;
    if (ground) p.bodyY += 0.07 * Math.max(0, beat);
  },
  starlightDome(p, _g, age) {
    // Dreamy zero-G space-float pose!
    const sway = Math.sin(age * 0.012);
    p.shL = -1.35 + 0.24 * sway;
    p.shR = -1.35 - 0.24 * sway;
    p.shLz = 1.45;
    p.shRz = -1.45;
    p.bodyRotZ = sway * 0.22;
  },
  sunFlare(p, g, age, beat, ground) {
    // Warm admiring gaze upward at the nervous glowing Sun!
    p.gazeY = 1;
    p.headTilt = -0.58;
    p.lean = g.inSolarBeam ? -0.35 : -0.14;
    p.shL = -2.25;
    p.shR = -2.25;
    p.shLz = 0.95 + 0.12 * beat;
    p.shRz = -0.95 - 0.12 * beat;
    if (ground) p.bodyY += 0.03 * Math.sin(age * 0.016);
  },
};

function chase(p: Pose, g: Gary, age: number, ground: boolean) {
  const beat = Math.sin(age * 0.014);
  p.mouthOpen = 1;
  p.pupil = 1.32;
  p.headTilt = -0.2 * p.gazeY - p.lean;
  p.elL = p.elR = -0.25;
  const kind = g.target?.kind;
  if (kind && kind in CHASE_POSES) {
    CHASE_POSES[kind as LuringHazardKind](p, g, age, beat, ground);
  }
}

/** Dramatic animated slapstick poses while Gary is caught in a physical trap rescue window. */
function trapPose(p: Pose, g: Gary, t: number) {
  const trap = g.trap;
  if (!trap) return;
  p.mouthOpen = 1;
  p.pupil = 1.42;
  switch (trap.kind) {
    case 'snowballCore':
      p.bodyRotZ = t * 14;
      p.hipL = p.hipR = 1.1;
      p.knL = p.knR = 1.6;
      p.shL = p.shR = -2.2;
      break;
    case 'snowballRide': {
      // Balances triumphantly atop the growing snowball, then windmills arms wildly as progress rises!
      const wob = trap.progress > 0.45 ? (trap.progress - 0.45) / 0.55 : 0;
      const mill = Math.sin(t * (12 + wob * 18));
      p.bodyRotZ = mill * (0.14 + 0.34 * wob);
      p.shL = -0.45 + mill * (0.25 + 1.45 * wob);
      p.shR = -0.45 - mill * (0.25 + 1.45 * wob);
      p.shLz = 1.55 + 0.45 * wob;
      p.shRz = -1.55 - 0.45 * wob;
      p.hipL = 0.55 + 0.35 * Math.sin(t * 14);
      p.hipR = 0.55 - 0.35 * Math.sin(t * 14);
      p.knL = p.knR = 0.9;
      p.mouthWidth = 1.4;
      break;
    }
    case 'geyserPlume': {
      const wob = Math.sin(t * 22);
      p.bodyRotZ = wob * 0.34;
      p.shLz = 1.65 + 0.35 * wob;
      p.shRz = -1.65 + 0.35 * wob;
      p.shL = -0.3 + 0.25 * wob;
      p.shR = -0.3 - 0.25 * wob;
      p.hipL = 0.55 * Math.sin(t * 26);
      p.hipR = -p.hipL;
      p.knL = p.knR = 0.8;
      p.gazeY = -1;
      break;
    }
    case 'chomperTug': {
      const pull = Math.sin(t * 24);
      p.lean = -0.52 + 0.1 * pull;
      p.shL = -1.45 + 0.35 * pull;
      p.shR = -1.45 - 0.35 * pull;
      p.shLz = 0.85;
      p.shRz = -0.85;
      p.hipL = 0.85;
      p.hipR = 0.52;
      p.knL = 0.45;
      p.knR = 0.35;
      p.bootL = p.bootR = -0.55;
      p.bodyRotZ = g.facing * 0.26;
      break;
    }
    case 'vortexOrbit': {
      const spin = t * 18;
      p.yaw = spin;
      p.bodyRotZ = Math.sin(spin * 0.7) * 0.55;
      p.shLz = 2.1 + 0.3 * Math.sin(spin);
      p.shRz = -2.1 - 0.3 * Math.cos(spin);
      p.hipL = 0.7 * Math.sin(spin);
      p.hipR = -0.7 * Math.sin(spin);
      p.knL = p.knR = 0.9;
      p.mouthWidth = 1.5;
      break;
    }
    case 'pendulumCling': {
      const kick = Math.sin(t * 15);
      p.shL = p.shR = -3.05;
      p.shLz = 0.22;
      p.shRz = -0.22;
      p.elL = p.elR = -0.2;
      p.headTilt = -0.45;
      p.hipL = 0.45 + 0.45 * kick;
      p.hipR = 0.45 - 0.45 * kick;
      p.knL = 0.75 + 0.35 * kick;
      p.knR = 0.75 - 0.35 * kick;
      p.bodyRotZ = clamp(-g.body.velocity.x * 0.045, -0.45, 0.45);
      break;
    }
    case 'tubeSuction': {
      // Gripping the brass suction rim horizontally while boots kick furiously!
      const kick = Math.sin(t * 26);
      p.bodyRotZ = -g.facing * 1.15;
      p.shL = p.shR = -2.85;
      p.shLz = 0.22;
      p.shRz = -0.22;
      p.hipL = 0.45 + 0.55 * kick;
      p.hipR = 0.45 - 0.55 * kick;
      p.knL = 0.65 + 0.4 * kick;
      p.knR = 0.65 - 0.4 * kick;
      p.mouthWidth = 1.45;
      break;
    }
  }
}

function airborne(p: Pose, g: Gary, t: number, now = 0) {
  if (g.inZeroG) {
    // Dreamy zero-gravity astronaut float!
    const drift = Math.sin(t * 3.6);
    p.bodyRotZ = clamp(-g.body.velocity.x * 0.035 + drift * 0.18, -0.55, 0.55);
    p.shL = -1.25 + 0.35 * drift;
    p.shR = -1.25 - 0.35 * drift;
    p.shLz = 1.45 + 0.25 * Math.cos(t * 3.2);
    p.shRz = -1.45 - 0.25 * Math.cos(t * 3.2);
    p.hipL = 0.35 + 0.3 * drift;
    p.hipR = 0.35 - 0.3 * drift;
    p.knL = 0.55 + 0.2 * drift;
    p.knR = 0.55 - 0.2 * drift;
    p.mouthOpen = 0.55;
    p.mouthWidth = 1.35;
    p.gazeY = 0.4;
    return;
  }
  const { x, y } = g.body.velocity;
  if (now < g.ecoLaunchUntil) {
    // Ecstatic "wheee!" superhero glide off a Goat Boost or Falling Tree Seesaw!
    const kick = Math.sin(t * 14);
    p.shL = -1.85;
    p.shR = -1.85;
    p.shLz = 1.95 + 0.14 * kick;
    p.shRz = -1.95 - 0.14 * kick;
    p.elL = p.elR = -0.15;
    p.hipL = 0.42 + 0.22 * kick;
    p.hipR = -0.35 - 0.22 * kick;
    p.knL = 0.65;
    p.knR = 0.45;
    p.lean = 0.38;
    p.headTilt = -0.28;
    p.bodyRotZ = clamp(-x * 0.032, -0.32, 0.32);
    p.stretch = 1 + 0.015 * Math.min(8, Math.abs(y));
    p.mouthOpen = 0.95;
    p.mouthWidth = 1.48;
    p.pupil = 1.28;
    p.gazeY = 0.6;
    return;
  }
  if (now < g.goatButtUntil) {
    // Hostile backward goat-butt recoil: wide-eyed shock, knees tucked, clutching tailbone!
    const shake = Math.sin(t * 32);
    p.headTurn = -g.facing * 0.45;
    p.headTilt = -0.22;
    p.shL = 0.95 + 0.15 * shake;
    p.shR = 0.95 - 0.15 * shake;
    p.shLz = 0.28;
    p.shRz = -0.28;
    p.elL = p.elR = -1.35;
    p.hipL = p.hipR = 1.05;
    p.knL = p.knR = 1.55;
    p.bodyRotZ = clamp(-x * 0.055 + shake * 0.08, -0.58, 0.58);
    p.mouthOpen = 1;
    p.mouthWidth = 0.72;
    p.pupil = 1.5;
    p.hatTilt = -0.24;
    return;
  }
  const fall = smoothstep(y, -2, 4);
  p.shLz = 0.54 + fall * (1.6 + Math.sin(t * 21) * 0.44);
  p.shRz = -0.72 - fall * (1.4 + Math.cos(t * 21) * 0.44);
  p.hipL = 0.95 - fall * 0.8;
  p.hipR = -0.33 + fall * 0.55;
  p.knL = 1.3 - fall;
  p.knR = 0.6;
  p.mouthOpen = 0.6 + fall * 0.5;
  p.bodyRotZ = clamp(-x * 0.05, -0.5, 0.5);
  p.stretch = 1 + 0.012 * Math.min(9, Math.abs(y));
  p.hatTilt = clamp(y * 0.03, -0.2, 0.2);
  p.gazeY = 1 - 2 * fall;
}

function idle(p: Pose, t: number) {
  const breathe = Math.sin(t * 3);
  p.stretch += 0.014 * breathe;
  const beat = t % 11;
  if (beat > 3 && beat < 4.2) {
    const glance = Math.sin((beat - 3) * Math.PI / 1.2);
    p.headTurn = -p.yaw * glance;
    p.gazeX = -Math.sign(p.yaw) * glance;
  } else if (beat > 8 && beat < 9.1) {
    p.shL = -2.8;
    p.shLz = 0.45;
    p.elL = -0.85 + 0.35 * Math.sin(24 * t);
    p.headTilt += 0.13;
    p.hatTilt += 0.12 * Math.sin(24 * t);
  }
}

function slipOnIce(p: Pose, g: Gary, t: number) {
  const vx = g.body.velocity.x;
  const mismatch = Math.abs(vx - (g.drive ?? 0));
  // Subtle outstretched balance arms on ice, widening into a windmill when actively sliding.
  const slip = clamp(0.28 + mismatch * 0.32, 0.28, 1);
  const wave = Math.sin(t * 13);
  const alt = Math.cos(t * 13);
  p.shLz += slip * (0.55 + 0.32 * wave);
  p.shRz -= slip * (0.55 + 0.32 * alt);
  p.shL += slip * 0.28 * alt;
  p.shR -= slip * 0.28 * wave;
  p.bodyRotZ += clamp(-vx * 0.035, -0.22, 0.22) + slip * 0.07 * wave;
  p.hatTilt += slip * 0.09 * wave;
}

function skiTuckPose(p: Pose, g: Gary, t: number) {
  const vib = Math.sin(t * 24) * 0.03;
  p.lean = 0.62;
  p.headTilt = -0.36;
  p.bodyY = -0.14 + vib;
  p.hipL = 0.95;
  p.hipR = 0.85;
  p.knL = 1.55;
  p.knR = 1.45;
  p.bootL = -0.45;
  p.bootR = -0.4;
  p.shL = 0.95;
  p.shR = 0.95;
  p.elL = -0.75;
  p.elR = -0.75;
  p.shLz = 0.32;
  p.shRz = -0.32;
  p.bodyRotZ = clamp(-g.body.velocity.x * 0.025, -0.18, 0.18);
  p.mouthOpen = 0.85;
  p.mouthWidth = 1.45;
}

function surfPose(p: Pose, g: Gary, t: number) {
  const sway = Math.sin(t * 15);
  const bob = Math.sin(t * 19);
  p.yaw = SIDE_YAW * g.facing * 0.92;
  p.bodyY = -0.12 + bob * 0.025;
  p.bodyRotZ = clamp(-g.body.velocity.x * 0.035, -0.24, 0.24) + sway * 0.055;
  p.lean = 0.42;
  p.headTilt = -0.2;
  p.hatTilt = 0.12 * sway;
  p.hipL = 0.82 + sway * 0.05;
  p.hipR = 0.56 - sway * 0.05;
  p.knL = 1.38;
  p.knR = 1.12;
  p.bootL = -0.24;
  p.bootR = -0.18;
  p.shL = -0.28 + sway * 0.1;
  p.shR = -0.28 - sway * 0.1;
  p.shLz = 1.62 + sway * 0.16;
  p.shRz = -1.58 + sway * 0.16;
  p.elL = p.elR = -0.12;
  p.mouthOpen = 0.9;
  p.mouthWidth = 1.48;
  p.pupil = 1.16;
}

/** Only visual history lives here. Time comes from the sim so pausing freezes every beat. */
export class GaryAnimation {
  private fallSpeed = 0;
  private landedAt = -Infinity;
  private impact = 0;
  private duckAt = -Infinity;
  private rescuedAt = -Infinity;
  private stridePumpAt = -Infinity;
  private chasing = false;
  private reducedMotion = false;

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  onEvents(events: SimEvent[], sim: Sim) {
    const g = sim.gary;
    for (const e of events) {
      if (e.type === 'boulderLanded' && e.god && Math.hypot(g.x - e.x, g.y - e.y) < 145) {
        this.duckAt = sim.now;
      } else if (e.type === 'shrine' && e.inStride) {
        this.stridePumpAt = sim.now;
      }
    }
  }

  sample(sim: Sim, titleTime?: number, x = sim.gary.x): Pose {
    const { gary: g, now } = sim;
    const p = neutral(g);
    // The title diorama animates before the simulation clock starts.
    if (titleTime !== undefined) {
      const t = titleTime;
      p.yaw = 0.32 + 0.26 * Math.sin(t * 1.4);
      p.shRz = -2.45 + 0.3 * Math.sin(t * 7);
      p.headTilt = -0.12 + 0.08 * Math.sin(t * 2);
      p.bodyY = 0.035 * Math.sin(t * 3);
      p.mouthOpen = 0.85;
      return p;
    }
    const t = now / 1000;
    const age = now - g.stateAt;
    const vy = g.body.velocity.y;
    // Grounding includes a grace period for gameplay. Show the launch immediately.
    const ground = g.grounded(now) && vy > -3 && !g.inWater;
    if (ground) {
      if (this.fallSpeed > 2) {
        this.landedAt = now;
        this.impact = Math.min(1, this.fallSpeed / 9);
      }
      walk(p, g, clamp(-Math.tan(sim.slopeAt(x)) * g.facing, -0.62, 0.62), x, sim.mode === 'sprint' ? g.zeal : 0);
    } else if (!g.inWater) airborne(p, g, t, now);
    this.fallSpeed = ground || g.inWater ? 0 : Math.max(this.fallSpeed, vy);

    // Irregular spacing without consuming gameplay randomness.
    const clock = t % 10.7;
    const blink = Math.min(Math.abs(clock - 2.1), Math.abs(clock - 6.3), Math.abs(clock - 8.8));
    p.blink = 1 - smoothstep(blink, 0.02, 0.09);
    if (g.target && (g.state === 'notice' || g.state === 'obsess')) {
      const lure = g.target.lurePoint();
      p.gazeX = clamp((lure.x - g.x) / 40, -1, 1);
      p.gazeY = g.target.kind === 'storm' ? 1 : clamp((g.y - 28 - lure.y) / 60, -1, 1);
      p.blink = 0;
    }

    if (this.chasing && !g.target && (g.state === 'wander' || g.state === 'dazed')) this.rescuedAt = now;
    this.chasing = g.state === 'obsess' || g.state === 'notice';
    switch (g.state) {
      case 'wander':
        if (ground) idle(p, t);
        break;
      case 'notice': {
        const moving = !ground || Math.abs(g.body.velocity.x) > 0.45 || (g.drive !== null && g.drive !== 0);
        notice(p, g, age, moving);
        // Double take as the question mark changes to a shout.
        if (ground && !moving) {
          p.bodyY += 0.23 * Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(age - 480) * Math.PI / 250)));
        }
        break;
      }
      case 'obsess':
        chase(p, g, age, ground);
        break;
      case 'dazed':
        p.headTilt = Math.sin(t * 9) * 0.3;
        p.bodyRotZ += Math.sin(t * 7) * 0.15;
        p.pupil = 0.6;
        break;
      case 'pray':
        Object.assign(p, { yaw: 0, hipL: 0.1, hipR: 0.1, knL: 1.5, knR: 1.5, bootL: 0, bootR: 0,
          bodyY: -0.22, lean: 0.25, shL: -2.6, shR: -2.6, elL: -0.4, elR: -0.4,
          shLz: -0.2, shRz: 0.2, headTilt: -0.25, mouthOpen: 0.6 });
        return p;
      case 'won': {
        const calm = this.reducedMotion;
        if (!sim.summitBooped && ground) {
          // Pre-boop on ground: excited hopping and beckoning skyward at the giant sun.
          const hop = calm ? 0.08 : Math.abs(Math.sin(t * 7.5)) * 0.26;
          const wave = calm ? 0 : Math.sin(t * 7.5);
          Object.assign(p, {
            yaw: 0,
            shL: -2.65,
            shR: -2.65,
            shLz: 2.45 + 0.28 * wave,
            shRz: -2.45 + 0.28 * wave,
            elL: -0.25,
            elR: -0.25,
            headTilt: -0.45,
            gazeY: 1,
            bodyY: -0.04 + hop,
            packBob: hop * 0.25,
            mouthOpen: 0.95,
            mouthWidth: 1.25,
            pupil: 1.15,
          });
        } else if (!ground) {
          const vy = g.body.velocity.y;
          if (!sim.summitBooped) {
            // Rising toward the sun: Moon-Bounce / Sun-Lasso backflip spin or Superman High-Five Reach!
            const rising = clamp(-vy / 9, 0, 1);
            const spinning = !calm && (sim.summitMoonUntil > now || sim.summitSpinDir !== 0);
            const spinDir = sim.summitSpinDir || g.facing;
            Object.assign(p, {
              yaw: SIDE_YAW * g.facing,
              shR: -3.05,
              shRz: -0.15,
              shL: spinning ? -2.6 : 0.85,
              shLz: spinning ? 0.9 : 0.55,
              elR: -0.1,
              elL: -0.35,
              lean: 0.22 + 0.08 * rising,
              headTilt: -0.4,
              gazeY: 1,
              mouthOpen: 1,
              mouthWidth: 1.35,
              pupil: 1.35,
              stretch: 1 + 0.07 * rising,
              bodyRotZ: spinning ? -spinDir * ((t * 9.5) % (Math.PI * 2)) : clamp(-g.body.velocity.x * 0.02, -0.18, 0.18),
              hipL: spinning ? 1.05 : 0.6,
              hipR: spinning ? 0.95 : -0.25,
              knL: spinning ? 1.5 : 0.6,
              knR: spinning ? 1.5 : 1.1,
            });
          } else {
            // Just after boop: triumphant Starfish Victory Glide / Spin.
            const kick = calm ? 0 : Math.sin(t * 8);
            Object.assign(p, {
              yaw: calm ? 0 : Math.sin(t * 5) * 0.35,
              shLz: 2.6,
              shRz: -2.6,
              shL: -0.1,
              shR: 0.1,
              elL: -0.15,
              elR: -0.15,
              hipL: 0.6 + kick * 0.25,
              hipR: -0.5 - kick * 0.25,
              knL: 1.1,
              knR: 0.5,
              bodyRotZ: calm ? 0 : Math.sin(t * 4.5) * 0.25,
              headTilt: -0.3,
              gazeY: clamp(-vy / 8, -0.4, 1),
              mouthOpen: 1,
              mouthWidth: 1.45,
              pupil: 1.25,
            });
          }
        } else {
          // Post-boop Champion Pose beside the summit flag: proud, chest puffed, double victory fists.
          const pump = calm ? 0 : Math.sin(t * 5.5) * 0.12;
          Object.assign(p, {
            yaw: 0,
            shLz: 2.85 + pump,
            shRz: -2.85 - pump,
            shL: -0.05,
            shR: 0.05,
            elL: -0.12,
            elR: -0.12,
            stretch: 1.04,
            bodyY: -0.05 + (calm ? 0 : Math.abs(Math.sin(t * 4.5)) * 0.08),
            headTilt: -0.12,
            mouthOpen: 0.85,
            mouthWidth: 1.35,
            pupil: 1.15,
          });
        }
        return p;
      }
    }
    if (g.panicking && g.state !== 'dazed') {
      const flail = Math.sin(t * 28);
      const flailB = Math.cos(t * 28);
      p.shL = -2.7 + 0.45 * flail;
      p.shR = -2.7 - 0.45 * flail;
      p.shLz = 0.65 + 0.35 * flailB;
      p.shRz = -0.65 - 0.35 * flailB;
      p.elL = -0.45 + 0.25 * flail;
      p.elR = -0.45 - 0.25 * flail;
      p.lean = 0.34;
      p.headTilt = -0.22 + 0.14 * flail;
      p.mouthOpen = 1;
      p.pupil = 1.4;
    }
    const surfing = g.isSurfing(now);
    if (ground && g.onIce && g.state !== 'notice' && !surfing) slipOnIce(p, g, t);
    if (g.trap !== null) {
      trapPose(p, g, t);
      return p;
    }
    if (g.inWater && !g.diving) {
      p.shL = -1.6 + Math.sin(t * 10) * 0.7;
      p.shR = -1.6 - Math.sin(t * 10) * 0.7;
      p.knL = 0.7 + 0.6 * Math.sin(t * 14);
      p.knR = 1.4 - p.knL;
      p.headTilt = -0.32;
    }
    if (g.inQuicksand && g.act !== 'tugTreasure') {
      const flail = Math.sin(t * 13);
      const sink = clamp(g.quicksandSink, 0, 1);
      p.shL = -1.9 - sink * 0.9 + flail * 0.55;
      p.shR = -1.9 - sink * 0.9 - flail * 0.55;
      p.shLz = 0.55 + sink * 0.45;
      p.shRz = -0.55 - sink * 0.45;
      p.headTilt = -0.25 - sink * 0.25;
      p.mouthOpen = Math.max(p.mouthOpen, 0.55 + sink * 0.45);
    }
    if (surfing) surfPose(p, g, t);
    else if (ground && g.tucking && g.state === 'wander') skiTuckPose(p, g, t);
    else if (ground && !g.inWater && !g.panicking && g.state === 'wander' && sim.wind.strength > 0.2 && !sim.wind.sheltered) {
      // Alpine crosswind response: clutch red beanie into headwinds, lean joyfully into tailwinds!
      const w = clamp((sim.wind.strength - 0.2) / 0.8, 0, 1);
      if (sim.wind.dir < 0) {
        p.lean += 0.34 * w;
        p.shL = -2.45 * w + p.shL * (1 - w);
        p.shLz = 0.38 * w + p.shLz * (1 - w);
        p.elL = -1.15 * w + p.elL * (1 - w);
        p.headTilt += 0.16 * w;
        p.hatTilt -= 0.14 * w;
        p.packTilt -= 0.16 * w;
      } else {
        p.lean += 0.22 * w;
        p.hatTilt += 0.18 * w;
        p.packTilt += 0.12 * w;
        p.mouthWidth = Math.max(p.mouthWidth, 1.28);
      }
    }
    this.react(p, g, ground, now);
    if (now < g.staticShockUntil && !this.reducedMotion) {
      // Snappy static-electricity frizz buzz near lightning rods or electrified pillars.
      const buzz = Math.sin(t * 75);
      p.bodyRotZ += buzz * 0.12;
      p.hatTilt += 0.25 + 0.08 * buzz;
      p.shLz = Math.max(p.shLz, 1.35);
      p.shRz = Math.min(p.shRz, -1.35);
      p.pupil = Math.max(p.pupil, 1.48);
      p.mouthOpen = Math.max(p.mouthOpen, 0.85);
    }
    this.stridePump(p, g, now);
    return p;
  }

  /** Brief triumphant raised-arm pump for an in-stride shrine without interrupting the run cycle. */
  private stridePump(p: Pose, g: Gary, now: number) {
    const elapsed = now - this.stridePumpAt;
    if (elapsed < 0 || elapsed > 500 || !g.alive) return;
    const wave = Math.sin((elapsed / 500) * Math.PI);
    const bob = Math.sin(elapsed * 0.045);
    p.shR = -2.45 - 0.35 * bob;
    p.shRz = -0.35;
    p.elR = -0.3 - 0.25 * wave;
    p.headTilt = Math.min(p.headTilt, -0.15 * wave);
    p.mouthOpen = Math.max(p.mouthOpen, 0.65 + 0.25 * wave);
    p.mouthWidth = Math.max(p.mouthWidth, 1.2);
  }

  private react(p: Pose, g: Gary, ground: boolean, now: number) {
    const touch = now - g.lastGodTouchAt;
    const duck = now - this.duckAt;
    const saved = now - this.rescuedAt;
    const landing = (now - this.landedAt) / 1000;
    if (ground && landing < 0.4) {
      const squash = this.impact * Math.cos(landing * 22) * Math.exp(-9 * landing);
      p.stretch -= 0.23 * squash;
      p.lean += 0.42 * squash;
      p.hatTilt += 0.32 * squash;
      p.headTilt += 0.18 * squash;
      if (g.state === 'wander') {
        const wobble = Math.sin(landing * 19) * this.impact * (1 - landing / 0.4);
        p.bodyRotZ += 0.24 * wobble;
        p.shLz += 1.15 * Math.abs(wobble);
        p.shRz -= 1.15 * Math.abs(wobble);
      }
    }
    if (g.diving || g.state === 'notice' || g.isSurfing(now)) return;
    if (g.lastGodTouchKind === 'gust' && touch < 480) {
      const pedal = Math.sin(touch * 0.022);
      p.shL = p.shR = Math.sign(g.body.velocity.x) * g.facing * 1.35;
      p.shLz = 0.45;
      p.shRz = -0.45;
      p.hipL = 0.85 * pedal;
      p.hipR = -p.hipL;
      p.knL = 0.8 + 0.7 * pedal;
      p.knR = 1.6 - p.knL;
      p.mouthWidth = 1.45;
      p.mouthOpen = 0.18;
      p.hatTilt = -0.23;
    } else if (g.lastGodTouchKind === 'earth' && touch < 300) {
      p.stretch = touch < 65 ? 0.84 : 1.12;
      p.knL = p.knR = touch < 65 ? 1.25 : 0.35;
      p.hipL = p.hipR = p.knL / 2;
      p.shLz = 1.25;
      p.shRz = -1.25;
      p.gazeY = -1;
    } else if (ground && g.state === 'wander' && duck < 540) {
      p.stretch = 0.83 + 0.17 * smoothstep(duck, 240, 540);
      p.shL = p.shR = -2.7;
      p.shLz = 0.4;
      p.shRz = -0.4;
      p.headTilt = duck < 260 ? 0.35 : -0.15;
      p.blink = duck < 260 ? 1 : 0;
    } else if (ground && g.state === 'wander' && saved > 450 && saved < 1100) {
      p.headTurn = -p.yaw;
      p.headTilt = 0.16 * Math.sin(saved * 0.024);
      p.shLz = 0.52;
      p.shL = -1.1;
      p.elL = -0.6;
      p.thumb = 1;
      p.mouthWidth = 1.35;
    }
  }
}

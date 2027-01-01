import { MathUtils } from 'three';
import { GARY, SUMMIT } from '../sim/config';
import type { LuringHazardKind } from '../sim/hazards/hazard';
import type { Sim, SimEvent, SummitContactPower } from '../sim/sim';
import type { Gary } from '../sim/gary';
import { GaryLocomotion, SIDE_YAW } from './gary-locomotion';
export { SIDE_YAW } from './gary-locomotion';

const { clamp, smoothstep } = MathUtils;
function neutral(facing: number) {
  return {
    bodyY: 0, bodyRotZ: 0, stretch: 1, lean: 0, yaw: SIDE_YAW * facing,
    headTilt: 0, headTurn: 0, hatTilt: 0, gazeX: 0, gazeY: 0, eyeCross: 0, blink: 0,
    packBob: 0, packTilt: 0, pupil: 1, mouthOpen: 0.3, mouthWidth: 1, thumb: 0,
    shL: 0.1, shR: -0.1, shLz: 0.12, shRz: -0.12, elL: -0.2, elR: -0.2,
    hipL: 0, hipR: 0, knL: 0, knR: 0, bootL: 0, bootR: 0,
  };
}
type Pose = ReturnType<typeof neutral>;

function walk(p: Pose, stride: ReturnType<GaryLocomotion['sample']>, zeal: number) {
  const { left, right, pump, amount, walk, jog, run, climb, descent, bounce } = stride;
  p.hipL = left.hip;
  p.hipR = right.hip;
  p.knL = left.knee;
  p.knR = right.knee;
  p.bootL = left.boot;
  p.bootR = right.boot;
  p.bodyY = stride.bodyY;
  p.shL = pump * (0.25 + 0.4 * walk + 0.28 * jog + 0.24 * run + 0.18 * climb);
  p.shR = -p.shL;
  p.shLz += amount * descent * 0.85;
  p.shRz = -p.shLz;
  p.elL = p.elR = -0.2 - jog * 0.65 - run * 0.2 - zeal * 0.18;
  p.packBob = bounce * 0.8;
  p.packTilt = 0.055 * pump - 0.14 * run;
  p.lean = amount * (0.09 + jog * 0.12 + run * 0.1 + zeal * 0.08 + climb * 0.24 - descent * 0.3);
  p.headTilt = -0.6 * p.lean + 0.025 * pump;
  p.hatTilt = 0.035 * pump - zeal * 0.12 - bounce;
  p.mouthOpen += zeal * 0.45;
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
  lureSign(p, _g, _age, beat, ground) {
    // Wide open arms sprinting joyfully toward the cardboard FREE HUGS sign!
    p.shL = p.shR = -1.5;
    p.shLz = 1.12 + 0.14 * beat;
    p.shRz = -p.shLz;
    p.lean = 0.24;
    if (ground) p.bodyY += 0.08 * Math.max(0, beat);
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
const SUMMIT_IDLE: Partial<Pose> = {
  yaw: 0.36, gazeY: 0.7, headTilt: -0.28, mouthOpen: 0.48, mouthWidth: 1.25,
  shL: -0.08, shR: 0.16, shLz: 0.31, shRz: -0.28, hipL: 0.1, hipR: 0.06,
};
const REACH: Partial<Pose> = {
  shL: -2.88, shLz: 0.42, elL: -0.08, shR: 0.62, shRz: -0.55, elR: -0.68,
  hipL: 0.56, hipR: -0.27, knL: 0.95, knR: 0.47, headTilt: -0.57,
  gazeY: 1, mouthOpen: 0.78, pupil: 1.28, hatTilt: 0.19,
};
const WINDSOCK: Partial<Pose> = {
  shL: 0.91, shR: 0.57, shLz: 0.34, shRz: -0.68, elL: -0.08, elR: -0.21,
  hipL: -0.47, hipR: 0.22, knL: 0.25, knR: 1.06, headTilt: -0.4,
  gazeY: 0.6, mouthWidth: 0.62, mouthOpen: 0.32, pupil: 1.48, packTilt: 0.24,
};
const CLOUD_CURL: Partial<Pose> = {
  shL: -0.87, shR: -0.42, elL: -1.41, elR: -1.13,
  hipL: 1.38, hipR: 1.08, knL: 1.97, knR: 1.66, lean: 0.27, headTilt: 0.31,
  gazeY: -0.6, blink: 0.92, mouthOpen: 0.22, mouthWidth: 0.73,
};
const TUCK: Partial<Pose> = {
  shL: -0.71, shR: -0.62, shLz: 0.18, shRz: -0.18, elL: -1.17, elR: -1.34,
  hipL: 1.34, hipR: 1.27, knL: 1.93, knR: 1.81, lean: 0.35, headTilt: 0.2,
  mouthOpen: 0.57, mouthWidth: 1.3,
};
const GLIDE: Partial<Pose> = {
  shL: -0.41, shR: 0.16, shLz: 1.94, shRz: -1.28, elL: -0.36, elR: -0.51,
  hipL: 0.64, hipR: -0.18, knL: 1.36, knR: 0.46, headTilt: -0.31,
  mouthOpen: 0.86, mouthWidth: 0.87, pupil: 1.33,
};
const GENTLE: Partial<Pose> = {
  shL: -2.62, shR: -2.62, shLz: 0.52, shRz: -0.52, elL: -0.42, elR: -0.42,
  headTilt: -0.47, gazeY: 1, mouthOpen: 0.46, mouthWidth: 1.28, pupil: 1.14,
  hipL: 0.33, hipR: -0.12, knL: 0.48, knR: 0.36,
};
const DUNK: Partial<Pose> = {
  shL: -2.91, shR: -2.94, shLz: 0.31, shRz: -0.31, elL: -0.25, elR: -0.23,
  hipL: 1.1, hipR: 0.54, knL: 1.63, knR: 1.15, lean: 0.27, mouthOpen: 1, pupil: 1.38,
};
const MAJESTIC: Partial<Pose> = {
  shL: -2.91, shR: 0.44, shLz: 0.44, shRz: -1.22, elL: -0.15, elR: -0.24,
  hipL: 0.08, hipR: -0.39, knL: 0.08, knR: 0.21, headTilt: -0.28,
  mouthOpen: 0.53, mouthWidth: 1.48, gazeY: 1, hatTilt: -0.22,
};

const SUMMIT_CONTACT = {
  highFive: { x: 0.26, y: 1.04 },
  gust: { x: 0.81, y: 0.46 },
  earth: { x: 0.12, y: 1.03 },
  nimbus: { x: -0.41, y: 0.62 },
  tether: { x: -0.32, y: 0.72 },
  dunk: { x: 0.18, y: 1.12 },
  crown: { x: 0.06, y: 1.34 },
  gentle: { x: 0.43, y: 1.03 },
} as const;

/** Approximate contact points in world units for the far-sky rim and the pooled impact effects. */
export function summitContactOffset(power: SummitContactPower | null, count: number, porch: boolean) {
  return SUMMIT_CONTACT[porch ? 'gentle' : count >= SUMMIT.maxBoops ? 'crown' : count === 2 ? 'dunk' : power ?? 'highFive'];
}

function blendPose(p: Pose, target: Partial<Pose>, amount: number) {
  for (const channel in target) {
    const key = channel as keyof Pose;
    p[key] += (target[key]! - p[key]) * amount;
  }
}

function crouch(p: Pose, depth: number) {
  p.hipL = p.hipR = depth;
  p.knL = p.knR = 2 * depth;
  p.bootL = p.bootR = -depth;
  p.bodyY = -0.44 * (1 - Math.cos(depth));
}

function royalWave(p: Pose, age: number, calm: boolean, weight = 1) {
  const wave = calm ? 0 : Math.sin(age * 0.012);
  p.shL += (-2.13 - p.shL) * weight;
  p.shLz += (0.74 - p.shLz) * weight;
  p.elL += (-0.8 + 0.42 * wave - p.elL) * weight;
  p.headTilt += (-0.36 - p.headTilt) * weight;
  p.mouthWidth += (1.4 - p.mouthWidth) * weight;
}

function prepareSummit(p: Pose, progress: number, calm: boolean, porch: boolean) {
  const awe = smoothstep(progress, 0.03, 0.27);
  const armL = Math.sin(Math.PI * smoothstep(progress, 0.25, 0.48));
  const armR = Math.sin(Math.PI * smoothstep(progress, 0.42, 0.60));
  const nod = Math.sin(Math.PI * smoothstep(progress, 0.49, 0.66));
  const deliberateReach = Math.sin(Math.PI * smoothstep(progress, 0.56, 0.78));
  const squat = smoothstep(progress, 0.66, 0.99);
  p.yaw = 0.49;
  crouch(p, 0.26 * (1 - awe) + squat * (calm ? 0.48 : 1.04));
  p.headTilt = -0.09 - 0.49 * awe + 0.21 * nod - squat * 0.19;
  p.gazeY = 0.2 + 0.8 * awe;
  p.mouthOpen = 0.24 + awe * 0.65 - 0.56 * smoothstep(progress, 0.27, 0.61);
  p.mouthWidth = 0.83 + 0.32 * nod;
  p.shL = -0.14 - 1.95 * armL - 2.02 * deliberateReach + 1.12 * squat;
  p.shR = 0.06 - 1.93 * armR + 1.24 * squat;
  p.shLz = 0.28 + armL * 1.02 + deliberateReach * 0.35;
  p.shRz = -0.28 - armR * 0.83;
  p.elL = -0.28 - 0.80 * armL + 0.22 * deliberateReach;
  p.elR = -0.32 - 0.79 * armR;
  p.lean = 0.09 - 0.13 * awe + 0.43 * squat;
  p.packBob = calm ? 0 : 0.14 * smoothstep(progress, 0.76, 1) - 0.06 * (1 - awe);
  p.packTilt = calm ? 0 : -0.22 * squat;
  if (porch) {
    const empathy = smoothstep(progress, 0.45, 0.87);
    p.mouthOpen += (0.39 - p.mouthOpen) * empathy;
    p.mouthWidth += (1.28 - p.mouthWidth) * empathy;
    p.shL -= empathy * 1.25;
    p.shR -= empathy * 1.43;
    p.lean *= 1 - empathy * 0.74;
  }
}

function summitApproach(p: Pose, sim: Sim, calm: boolean, porch: boolean, garyOverride?: Gary) {
  const { power, powerAt, airAt, direction: launchDirection } = sim.summitPerformance;
  const g = garyOverride ?? sim.gary;
  const { x, y } = g.body.velocity;
  const direction = power ? launchDirection : Math.abs(x) > 0.4 ? Math.sign(x) : g.facing;
  const age = sim.now - (power ? powerAt : airAt ?? sim.now);
  const boopY = sim.summitContactY;
  const close = 1 - smoothstep(g.y - boopY, 4, 48);
  p.yaw = 0.68 * direction;
  if (porch) {
    blendPose(p, GENTLE, 1);
    return;
  }
  blendPose(p, REACH, 1);
  p.stretch = calm ? 1 : 1 + 0.11 * smoothstep(-y, 2, 12);
  switch (power) {
    case 'gust':
      blendPose(p, WINDSOCK, 1);
      p.bodyRotZ = -direction * (calm ? 0.74 : 1.24);
      p.packBob = calm ? 0 : 0.08;
      break;
    case 'earth':
      royalWave(p, age, calm);
      p.shR = 0.48;
      p.elR = -1.04;
      p.lean = -0.23;
      p.hipL = 0.06;
      p.hipR = -0.07;
      p.knL = p.knR = 0.09;
      break;
    case 'nimbus':
      blendPose(p, CLOUD_CURL, 1);
      p.bodyRotZ = -direction * 0.56;
      // He uncurls feet-first only when the sun is within kicking distance.
      p.bodyRotZ -= direction * close * (calm ? 0.70 : 2.03);
      p.hipL -= 1.26 * close;
      p.knL -= 1.87 * close;
      p.shL -= close * 1.52;
      p.blink *= 1 - close * 0.78;
      break;
    case 'tether': {
      const spin = sim.summitSpinDir || direction;
      blendPose(p, TUCK, 1);
      p.bodyRotZ = -spin * (calm ? 0.78 : 2.36) * smoothstep(age, 0, 280);
      p.hipL *= 1 - 0.82 * close;
      p.knL *= 1 - 0.77 * close;
      p.shRz -= 1.1 * close;
      break;
    }
  }
  if (sim.summitBoopCount === SUMMIT.maxBoops - 1) {
    blendPose(p, MAJESTIC, close);
    p.bodyRotZ *= 1 - close;
  } else if (sim.summitBoopCount === 1) {
    blendPose(p, DUNK, close);
    p.bodyRotZ *= 1 - close * 0.8;
  }
  if (y > 0) {
    const settle = smoothstep(y, 3, 12);
    p.bodyRotZ *= 1 - settle;
    blendPose(p, GLIDE, settle * 0.7);
  }
}

function summitImpact(p: Pose, sim: Sim, age: number, calm: boolean, porch: boolean, garyOverride?: Gary) {
  const g = garyOverride ?? sim.gary;
  const { boopPower } = sim.summitPerformance;
  const direction = boopPower ? sim.summitPerformance.direction : g.facing;
  const release = smoothstep(age, 70, porch ? 520 : 350);
  const squash = 1 - smoothstep(age, 34, 145);
  const superBoop = !porch && sim.summitBoopStyle === 'superBoop';
  const dunk = !porch && !superBoop && sim.summitBoopCount > 1;
  const kick = calm ? 0 : Math.sin(age * 0.025) * release * (1 - smoothstep(age, 530, 790));
  p.yaw = direction * 0.55;
  blendPose(p, porch ? GENTLE : superBoop ? MAJESTIC : dunk ? DUNK : REACH, 1);
  if (!porch && !superBoop && !dunk) {
    switch (boopPower) {
      case 'gust':
        blendPose(p, WINDSOCK, 1);
        p.bodyRotZ = -direction * 1.27;
        p.hipL = 1.12;
        p.hipR = 0.79;
        p.knL = 1.42;
        p.blink = 0.79;
        break;
      case 'earth':
        royalWave(p, age, calm);
        crouch(p, 0.65);
        p.headTilt = 0.24;
        p.elL = -1.6;
        break;
      case 'nimbus':
        blendPose(p, CLOUD_CURL, 1);
        p.bodyRotZ = -direction * (calm ? 1.24 : 2.56);
        p.hipL = 0.03;
        p.knL = 0.13;
        p.shR = -2.25;
        p.blink = 0;
        break;
      case 'tether':
        p.bodyRotZ = -(sim.summitSpinDir || direction) * (calm ? 0.82 : 2.20);
        p.shLz = 1.91;
        p.shRz = -2.04;
        p.hipL = 0.14;
        p.hipR = 0.8;
        break;
    }
  }
  p.stretch = 1 - squash * (calm ? 0.045 : boopPower === 'earth' ? 0.25 : 0.14);
  p.hatTilt = -0.31 * squash;
  blendPose(p, GLIDE, release * (porch ? 0.68 : 1));
  p.bodyRotZ *= 1 - release;
  const aboveGround = smoothstep(sim.terrain.heightAt(g.x) - g.feetY, 10, 68);
  if (superBoop) {
    const plank = smoothstep(age, 85, 235) * (1 - smoothstep(age, 390, 720));
    p.bodyRotZ -= direction * (calm ? 0.52 : 1.46) * plank * aboveGround;
    p.hipL *= 1 - plank;
    p.hipR *= 1 - plank;
    p.knL *= 1 - plank;
    p.knR *= 1 - plank;
  }
  if (dunk) {
    p.shL += 0.65 * release;
    p.shR += 0.65 * release;
    p.hipL += 0.73 * kick;
    p.hipR -= 0.73 * kick;
    p.knL += 0.32 * kick;
    p.knR -= 0.32 * kick;
  }
  if (g.body.velocity.y > 0) p.bodyRotZ *= aboveGround;
  if (porch) p.mouthWidth = 1.45;
}

function summitRecovery(p: Pose, sim: Sim, age: number, missed: boolean, rebound: boolean, calm: boolean, porch: boolean) {
  const compression = 1 - smoothstep(age, 36, 155);
  const gag = smoothstep(age, 130, 270) * (1 - smoothstep(age, 765, 1020));
  const { boopPower } = sim.summitPerformance;
  crouch(p, 0.10 + compression * (calm ? 0.42 : rebound && boopPower === 'earth' ? 1.06 : 0.78));
  p.lean = compression * 0.36;
  p.packBob = calm ? 0 : -0.09 * Math.sin(Math.PI * smoothstep(age, 0, 180));
  p.packTilt = compression * 0.2;
  p.stretch = 1 - compression * (calm ? 0.025 : 0.08);
  p.yaw = 0.32;
  if (!missed && !rebound) return;
  if (porch) {
    blendPose(p, GENTLE, gag * 0.63);
    p.mouthWidth = 1.48;
    return;
  }
  if (sim.summitBoopStyle === 'superBoop' && !missed) {
    const bow = gag * (1 - smoothstep(age, 370, 560));
    p.lean += bow * (calm ? 0.35 : 0.94);
    p.headTilt = bow * 0.45 - smoothstep(age, 490, 630) * gag * 0.69;
    p.shL = -0.58 * gag;
    p.shR = 0.48 * gag;
    p.gazeY = 1;
    p.eyeCross = smoothstep(age, 490, 630) * (1 - smoothstep(age, 780, 1020));
    return;
  }
  if (missed) {
    const tiptoe = smoothstep(age, 420, 620) * gag;
    p.shL = -1.15 * gag - 1.88 * tiptoe;
    p.elL = -1.15 * (gag - tiptoe);
    p.headTilt += 0.45 * gag - 0.91 * tiptoe;
    p.gazeY += -1.42 * gag + 1.73 * tiptoe;
    p.bodyY += 0.07 * tiptoe;
    p.bootL += 0.43 * tiptoe;
    p.bootR += 0.43 * tiptoe;
  } else if (boopPower === 'earth') {
    royalWave(p, age, calm, gag);
    p.elR -= 1.16 * gag;
    p.lean -= 0.18 * gag;
  } else if (boopPower === 'nimbus') {
    const nap = gag * (1 - smoothstep(age, 570, 730));
    crouch(p, 0.1 + 0.76 * Math.max(nap, compression));
    p.headTilt += nap * 0.82;
    p.blink = nap * 0.91;
    p.shL = -0.83 * nap;
    p.elL -= 0.98 * nap;
  } else if (boopPower === 'tether') {
    const wrongWay = gag * (1 - smoothstep(age, 480, 720));
    p.yaw -= 1.14 * wrongWay;
    p.headTurn -= 0.77 * wrongWay;
    p.gazeX = -wrongWay;
    p.shRz -= 1.46 * wrongWay;
    p.shR -= 0.74 * wrongWay;
  } else {
    // Use the same near hand for the nose check and the slightly extended hand he blows on.
    p.shL = -(boopPower === 'gust' ? 1.31 : 1.53) * gag;
    p.elL -= (boopPower === 'gust' ? 1.55 : 1.09) * gag;
    p.headTilt += 0.48 * gag;
    p.yaw -= 0.46 * gag;
    p.gazeY -= 1.58 * gag;
    p.mouthWidth -= 0.58 * gag;
    p.mouthOpen += (boopPower !== 'gust' ? 0.34 : 0.1) * gag * smoothstep(age, 310, 430);
  }
}

function summitPose(p: Pose, sim: Sim, calm: boolean, garyOverride?: Gary) {
  const { now, summitBoopAt } = sim;
  const g = garyOverride ?? sim.gary;
  const act = sim.summitPerformance;
  const phase = sim.audacity?.sun.porchPhase;
  const airborne = act.airAt !== null || g.body.velocity.y < -SUMMIT.presentationTakeoffSpeed;
  const newTouch = act.touchAt > (summitBoopAt ?? -Infinity);
  const contactAge = now - (summitBoopAt ?? -Infinity);
  const landingAge = now - (act.landedAt ?? -Infinity);
  const flightAt = (airborne ? act.airAt : act.landedFrom) ?? now;
  const missed = act.nearMissAt !== null && act.nearMissAt >= flightAt && act.touchAt <= act.nearMissAt && summitBoopAt === null;
  const rebound = !newTouch && summitBoopAt !== null && flightAt <= summitBoopAt;
  const porch = !!sim.audacity && (phase === 'brace' || phase === 'blush' || phase === 'none');
  blendPose(p, SUMMIT_IDLE, 1);

  // Physical departures and fresh touches take precedence over the previous performance.
  if (airborne) {
    if (rebound) {
      summitImpact(p, sim, contactAge, calm, porch && sim.summitBoopCount === 1, g);
    } else {
      summitApproach(p, sim, calm, porch && !act.power, g);
      if (missed) {
        const age = now - act.nearMissAt!;
        const reach = 1 - smoothstep(age, 160, 410);
        const bicycle = calm ? 0 : Math.sin(age * 0.027) * (0.46 + reach * 0.28);
        blendPose(p, REACH, reach);
        p.hipL = 0.52 + bicycle;
        p.hipR = -0.14 - bicycle;
        p.knL = 1.08 - bicycle * 0.47;
        p.knR = 0.68 + bicycle * 0.47;
        p.bodyRotZ = -g.facing * 0.15 * (1 - reach);
        p.pupil = 1.58;
        p.mouthOpen = 1;
        p.mouthWidth = 0.71;
      }
    }
  } else if (newTouch && now - act.touchAt < 190) {
    // Horizontal nudges can move Gary without taking him off his feet.
    p.lean = clamp(g.body.velocity.x * 0.14 * g.facing, -0.52, 0.52);
    p.shLz = 1.07;
    p.shRz = -0.83;
    crouch(p, 0.36);
  } else if (landingAge < 1020 && (missed || rebound || landingAge < 155)) {
    summitRecovery(p, sim, landingAge, missed, rebound, calm, porch && rebound);
  } else if (!sim.audacity && now - act.bonkAt < 590 && act.bonkAt > act.touchAt && !sim.summitBooped) {
    const point = Math.sin(Math.PI * smoothstep(now - act.bonkAt, 0, 590));
    const direction = Math.sign(act.bonkX - g.x) || g.facing;
    p.yaw = direction * 0.66;
    p.headTurn = direction * 0.33 * point;
    p.gazeX = direction * point;
    p.shL = -2.18 * point;
    p.shLz += 0.55 * point;
    p.mouthOpen += point * 0.43;
  } else {
    const progress = sim.summitPreparation;
    if (progress !== null) prepareSummit(p, progress, calm, porch);
    else p.bodyY = calm ? 0 : 0.012 * Math.sin(now * 0.004);
  }

  if (phase === 'moonSpot' && !act.power && (airborne || landingAge >= 155)) {
    p.headTilt = -0.63;
    p.headTurn = 0.48;
    p.gazeX = 0.85;
    p.gazeY = 1;
    p.mouthOpen = 0.82;
    p.yaw = 0.73;
  }
}

export class GaryAnimation {
  readonly locomotion = new GaryLocomotion();
  private fallSpeed = 0;
  private landedAt = -Infinity;
  private impact = 0;
  private duckAt = -Infinity;
  private rescuedAt = -Infinity;
  private stridePumpAt = -Infinity;
  private chasing = false;
  private reducedMotion = false;
  private readonly summitNeutral = neutral(1);
  private readonly summitSample = { ...this.summitNeutral };

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  onEvents(events: SimEvent[], sim: Sim, garyOverride?: Gary) {
    const g = garyOverride ?? sim.gary;
    for (const e of events) {
      if (e.type === 'boulderLanded' && e.god && Math.hypot(g.x - e.x, g.y - e.y) < 145) {
        this.duckAt = sim.now;
      } else if (e.type === 'shrine' && e.inStride) {
        this.stridePumpAt = sim.now;
      }
    }
  }

  sample(sim: Sim, titleTime?: number, x?: number, y?: number, alpha = 1, garyOverride?: Gary): Pose {
    const g = garyOverride ?? sim.gary;
    const now = sim.now;
    const sx = x ?? g.x;
    const sy = y ?? g.y;
    if (titleTime === undefined && g.state === 'won' && !sim.doubleBooking) {
      this.locomotion.reset();
      const p = Object.assign(this.summitSample, this.summitNeutral);
      summitPose(p, sim, this.reducedMotion, g);
      return p;
    }
    const p = neutral(g.facing);
    // The title diorama animates before the simulation clock starts.
    if (titleTime !== undefined) {
      this.locomotion.reset();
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
    if (ground && this.fallSpeed > 2) {
      this.landedAt = now;
      this.impact = Math.min(1, this.fallSpeed / 9);
    }
    const skiing = g.tucking && g.state === 'wander';
    if (ground && !g.trap && !g.isSurfing(now) && !skiing && !g.inQuicksand &&
        (g.state === 'wander' || g.state === 'notice' || g.state === 'obsess')) {
      walk(p, this.locomotion.sample(sim, sx, sy, alpha, this.reducedMotion, g), sim.mode === 'sprint' ? g.zeal : 0);
    } else {
      this.locomotion.reset();
      if (!ground && !g.inWater) airborne(p, g, t, now);
    }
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
    if (now < g.diveUntil) {
      // Slapstick Superman belly-flop / outstretched-arms Ragdoll Dive!
      const kick = Math.sin(t * 26);
      p.bodyRotZ = -g.diveDir * 1.32;
      p.lean = 0.55;
      p.headTilt = -0.5;
      p.shL = p.shR = -2.45;
      p.shLz = 1.05;
      p.shRz = -1.05;
      p.elL = p.elR = -0.1;
      p.hipL = -0.4 + 0.45 * kick;
      p.hipR = -0.4 - 0.45 * kick;
      p.knL = 0.45 + 0.35 * kick;
      p.knR = 0.45 - 0.35 * kick;
      p.mouthOpen = 1;
      p.mouthWidth = 1.48;
      p.pupil = 1.35;
      return p;
    }
    if (now < g.sunPullUntil) {
      // Joyful anti-stall Sun Pull urge: head tilted skyward with arms raised!
      const wave = Math.sin(t * 16);
      p.headTilt = -0.62;
      p.gazeY = 1;
      p.shL = -2.55 + 0.2 * wave;
      p.shR = -2.55 - 0.2 * wave;
      p.shLz = 0.72;
      p.shRz = -0.72;
      p.elL = p.elR = -0.2;
      p.mouthOpen = 0.88;
      p.mouthWidth = 1.38;
      p.pupil = 1.25;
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
    else if (ground && skiing) skiTuckPose(p, g, t);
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

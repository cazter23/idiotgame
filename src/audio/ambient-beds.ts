import { POWERS } from '../sim/config';
import { Avalanche, Beehive, GrowingSnowball, HotSpringGeyser, RollingBoulder, StormCloud } from '../sim/hazards';
import type { Sim } from '../sim/sim';
import { AMBIENCE, EFFECTS, WHISTLE } from './config';

/**
 * Continuous, smoothly modulated procedural beds that sit cleanly under the music and one-shot SFX:
 *  1. Warm breathy wooden slide-whistle for falling boulders (replaces a harsh raw triangle wave).
 *  2. Low rolling-stone rumble when fast boulders barrel down a nearby slope.
 *  3. Rising electric static fizz & hum while a storm cloud charges over Gary.
 *  4. Gentle high-altitude mountain breeze that fades in as Gary climbs toward the summit.
 *  5. Animated buzzing bee swarm bed near beehives and chasing swarms.
 */
export class AmbientBeds {
  private readonly whistleOsc: OscillatorNode;
  private readonly whistleHarm: OscillatorNode;
  private readonly whistleBreathFilter: BiquadFilterNode;
  private readonly whistleLevel: GainNode;

  private readonly rumbleLevel: GainNode;
  private readonly stormHum: OscillatorNode;
  private readonly stormCrackleFilter: BiquadFilterNode;
  private readonly stormLevel: GainNode;
  private readonly windFilter: BiquadFilterNode;
  private readonly windLevel: GainNode;
  private readonly beeOscA: OscillatorNode;
  private readonly beeOscB: OscillatorNode;
  private readonly beeLevel: GainNode;
  private readonly waterFilter: BiquadFilterNode;
  private readonly waterLevel: GainNode;
  private readonly clothFilter: BiquadFilterNode;
  private readonly clothLevel: GainNode;
  private readonly woodFilter: BiquadFilterNode;
  private readonly woodLevel: GainNode;
  private readonly avalancheHissFilter: BiquadFilterNode;
  private readonly avalancheLevel: GainNode;

  private lastSparkAt = 0;
  private readonly lastTargets = new Map<AudioParam, number>();

  constructor(private context: AudioContext, output: AudioNode) {
    const noise = createNoiseBuffer(context, 2.5);

    // 1. Breathy wooden slide whistle: pure sine + gentle 2nd harmonic + narrow tracked breath noise.
    const whistleSum = context.createGain();
    const whistleTone = context.createBiquadFilter();
    whistleTone.type = 'lowpass';
    whistleTone.frequency.value = 2400;
    this.whistleLevel = context.createGain();
    this.whistleLevel.gain.value = 0;

    this.whistleOsc = context.createOscillator();
    this.whistleOsc.type = 'sine';
    this.whistleOsc.frequency.value = WHISTLE.pitch[0];
    this.whistleOsc.connect(whistleSum);

    this.whistleHarm = context.createOscillator();
    this.whistleHarm.type = 'sine';
    this.whistleHarm.frequency.value = WHISTLE.pitch[0] * 2;
    const harmGain = context.createGain();
    harmGain.gain.value = WHISTLE.harmonic2Ratio;
    this.whistleHarm.connect(harmGain).connect(whistleSum);

    const whistleNoise = loopingNoise(context, noise);
    this.whistleBreathFilter = context.createBiquadFilter();
    this.whistleBreathFilter.type = 'bandpass';
    this.whistleBreathFilter.frequency.value = WHISTLE.pitch[0] * 1.6;
    this.whistleBreathFilter.Q.value = 4.5;
    const breathGain = context.createGain();
    breathGain.gain.value = WHISTLE.breathRatio;
    whistleNoise.connect(this.whistleBreathFilter).connect(breathGain).connect(whistleSum);

    whistleSum.connect(whistleTone).connect(this.whistleLevel).connect(output);
    this.whistleOsc.start();
    this.whistleHarm.start();

    // 2. Rolling boulder low rumble.
    const rumbleNoise = loopingNoise(context, noise);
    const rumbleFilter = context.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 118;
    rumbleFilter.Q.value = 1.4;
    this.rumbleLevel = context.createGain();
    this.rumbleLevel.gain.value = 0;
    rumbleNoise.connect(rumbleFilter).connect(this.rumbleLevel).connect(output);

    // 3. Storm cloud electric static fizz & rising hum.
    const stormSum = context.createGain();
    const stormNoise = loopingNoise(context, noise);
    this.stormCrackleFilter = context.createBiquadFilter();
    this.stormCrackleFilter.type = 'bandpass';
    this.stormCrackleFilter.frequency.value = 2600;
    this.stormCrackleFilter.Q.value = 2.4;
    stormNoise.connect(this.stormCrackleFilter).connect(stormSum);

    this.stormHum = context.createOscillator();
    this.stormHum.type = 'sawtooth';
    this.stormHum.frequency.value = 110;
    const humFilter = context.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 340;
    const humGain = context.createGain();
    humGain.gain.value = 0.22;
    this.stormHum.connect(humFilter).connect(humGain).connect(stormSum);
    this.stormHum.start();

    this.stormLevel = context.createGain();
    this.stormLevel.gain.value = 0;
    stormSum.connect(this.stormLevel).connect(output);

    // 4. Gentle high-altitude mountain breeze.
    const windNoise = loopingNoise(context, noise);
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 540;
    this.windFilter.Q.value = 1.6;
    this.windLevel = context.createGain();
    this.windLevel.gain.value = 0;
    windNoise.connect(this.windFilter).connect(this.windLevel).connect(output);

    // 5. Detuned dual-sawtooth cartoon bee swarm buzz through a warm bandpass filter.
    const beeFilter = context.createBiquadFilter();
    beeFilter.type = 'bandpass';
    beeFilter.frequency.value = 640;
    beeFilter.Q.value = 1.7;
    this.beeLevel = context.createGain();
    this.beeLevel.gain.value = 0;

    this.beeOscA = context.createOscillator();
    this.beeOscA.type = 'sawtooth';
    this.beeOscA.frequency.value = 185;
    this.beeOscB = context.createOscillator();
    this.beeOscB.type = 'sawtooth';
    this.beeOscB.frequency.value = 202;
    this.beeOscA.connect(beeFilter);
    this.beeOscB.connect(beeFilter);
    beeFilter.connect(this.beeLevel).connect(output);
    this.beeOscA.start();
    this.beeOscB.start();

    // 6. Gentle creek/waterfall bed driven by proximity to ponds and midground waterfalls.
    const waterNoise = loopingNoise(context, noise);
    this.waterFilter = context.createBiquadFilter();
    this.waterFilter.type = 'bandpass';
    this.waterFilter.frequency.value = 760;
    this.waterFilter.Q.value = 0.9;
    this.waterLevel = context.createGain();
    this.waterLevel.gain.value = 0;
    waterNoise.connect(this.waterFilter).connect(this.waterLevel).connect(output);

    // 7. Flapping prayer-flag cloth + low wooden creak near windy summit ridges.
    const clothNoise = loopingNoise(context, noise);
    this.clothFilter = context.createBiquadFilter();
    this.clothFilter.type = 'bandpass';
    this.clothFilter.frequency.value = 1120;
    this.clothFilter.Q.value = 0.7;
    this.clothLevel = context.createGain();
    this.clothLevel.gain.value = 0;
    clothNoise.connect(this.clothFilter).connect(this.clothLevel).connect(output);

    const creakNoise = loopingNoise(context, noise);
    this.woodFilter = context.createBiquadFilter();
    this.woodFilter.type = 'bandpass';
    this.woodFilter.frequency.value = 190;
    this.woodFilter.Q.value = 3.2;
    this.woodLevel = context.createGain();
    this.woodLevel.gain.value = 0;
    creakNoise.connect(this.woodFilter).connect(this.woodLevel).connect(output);

    // 8. Continuous layered avalanche roar (deep sub-rumble + rushing snow hiss) during telegraph & chase.
    const avSum = context.createGain();
    const avSubNoise = loopingNoise(context, noise);
    const avSubFilter = context.createBiquadFilter();
    avSubFilter.type = 'lowpass';
    avSubFilter.frequency.value = 96;
    avSubFilter.Q.value = 1.2;
    const avSubGain = context.createGain();
    avSubGain.gain.value = 0.85;
    avSubNoise.connect(avSubFilter).connect(avSubGain).connect(avSum);

    const avHissNoise = loopingNoise(context, noise);
    this.avalancheHissFilter = context.createBiquadFilter();
    this.avalancheHissFilter.type = 'bandpass';
    this.avalancheHissFilter.frequency.value = 820;
    this.avalancheHissFilter.Q.value = 0.65;
    const avHissGain = context.createGain();
    avHissGain.gain.value = 0.42;
    avHissNoise.connect(this.avalancheHissFilter).connect(avHissGain).connect(avSum);

    this.avalancheLevel = context.createGain();
    this.avalancheLevel.gain.value = 0;
    avSum.connect(this.avalancheLevel).connect(output);

    for (const gain of [
      this.whistleLevel.gain,
      this.rumbleLevel.gain,
      this.stormLevel.gain,
      this.windLevel.gain,
      this.beeLevel.gain,
      this.waterLevel.gain,
      this.clothLevel.gain,
      this.woodLevel.gain,
      this.avalancheLevel.gain,
    ]) {
      this.lastTargets.set(gain, 0);
    }
  }

  private setTarget(param: AudioParam, target: number, now: number, timeConstant: number, eps: number) {
    const prev = this.lastTargets.get(param);
    if (prev !== undefined && (target !== 0 || prev === 0) && Math.abs(target - prev) < eps) return;
    this.lastTargets.set(param, target);
    param.setTargetAtTime(target, now, timeConstant);
  }

  silence() {
    const now = this.context.currentTime;
    this.whistleLevel.gain.setTargetAtTime(0, now, 0.015);
    this.rumbleLevel.gain.setTargetAtTime(0, now, 0.02);
    this.stormLevel.gain.setTargetAtTime(0, now, 0.02);
    this.windLevel.gain.setTargetAtTime(0, now, 0.04);
    this.beeLevel.gain.setTargetAtTime(0, now, 0.02);
    this.waterLevel.gain.setTargetAtTime(0, now, 0.05);
    this.clothLevel.gain.setTargetAtTime(0, now, 0.05);
    this.woodLevel.gain.setTargetAtTime(0, now, 0.05);
    this.avalancheLevel.gain.setTargetAtTime(0, now, 0.04);
    this.lastTargets.set(this.whistleLevel.gain, 0);
    this.lastTargets.set(this.rumbleLevel.gain, 0);
    this.lastTargets.set(this.stormLevel.gain, 0);
    this.lastTargets.set(this.windLevel.gain, 0);
    this.lastTargets.set(this.beeLevel.gain, 0);
    this.lastTargets.set(this.waterLevel.gain, 0);
    this.lastTargets.set(this.clothLevel.gain, 0);
    this.lastTargets.set(this.woodLevel.gain, 0);
    this.lastTargets.set(this.avalancheLevel.gain, 0);
  }

  update(sim: Sim) {
    const now = this.context.currentTime;

    // Slide whistle + rolling boulder rumble + storm + beehive buzz in one pass over hazards.
    let whistleGain = 0;
    let whistlePitch = WHISTLE.pitch[0];
    let rumbleIntensity = 0;
    let maxStormCharge = 0;
    let beeIntensity = 0;
    let beeAgitation = 0;
    let avalancheIntensity = 0;
    let avalancheHissHz = 760;

    for (const h of sim.hazards) {
      if (h.removed) continue;
      if (h instanceof RollingBoulder) {
        const distGain = unit(1 - Math.abs(h.x - sim.focus.x) / EFFECTS.rockRange);
        if (distGain <= 0) continue;
        const clearance = sim.terrain.heightAt(h.x) - h.body.bounds.max.y;

        if (h.body.velocity.y >= WHISTLE.minSpeed && clearance >= WHISTLE.minClearance) {
          const fallen = h.godMade
            ? unit(1 - clearance / POWERS.boulder.dropHeight)
            : unit((h.body.velocity.y - WHISTLE.minSpeed) / (WHISTLE.fullSpeed - WHISTLE.minSpeed));
          const gain = distGain * mix(WHISTLE.gain, fallen);
          if (gain > whistleGain) {
            whistleGain = gain;
            whistlePitch = mix(WHISTLE.pitch, fallen);
          }
        }

        if (!h.godMade && clearance <= AMBIENCE.rumbleMaxClearance && h.speed >= AMBIENCE.rumbleMinSpeed) {
          const speedFrac = unit((h.speed - AMBIENCE.rumbleMinSpeed) / (AMBIENCE.rumbleFullSpeed - AMBIENCE.rumbleMinSpeed));
          rumbleIntensity = Math.max(rumbleIntensity, distGain * speedFrac);
        }
      } else if (h instanceof GrowingSnowball) {
        const distGain = unit(1 - Math.abs(h.x - sim.focus.x) / EFFECTS.rockRange);
        if (distGain > 0 && h.speed >= AMBIENCE.rumbleMinSpeed * 0.8) {
          const speedFrac = unit(h.speed / AMBIENCE.rumbleFullSpeed);
          rumbleIntensity = Math.max(rumbleIntensity, distGain * speedFrac * (0.45 + 0.55 * h.growth));
        }
      } else if (h instanceof HotSpringGeyser) {
        if (!h.capped && (h.phase === 'rumble' || h.phase === 'erupt')) {
          const distGain = unit(1 - Math.abs(h.x - sim.focus.x) / EFFECTS.rockRange);
          if (distGain > 0) {
            const geyserWeight = h.phase === 'erupt' ? 0.95 : 0.3 + 0.5 * h.phaseProgress;
            rumbleIntensity = Math.max(rumbleIntensity, distGain * geyserWeight * 0.7);
          }
        }
      } else if (h instanceof StormCloud) {
        if (h.charge > maxStormCharge) maxStormCharge = h.charge;
      } else if (h instanceof Beehive) {
        if (h.state === 'scattered' || h.state === 'knocked') continue;
        const bx = h.state === 'swarm' ? h.swarmX : h.x;
        const distGain = unit(1 - Math.abs(bx - sim.focus.x) / AMBIENCE.beeRange);
        if (distGain <= 0) continue;
        const stateWeight = h.state === 'swarm' ? 1 : h.state === 'poking' ? 0.3 + h.poke * 0.45 : 0.14;
        const level = distGain * stateWeight;
        if (level > beeIntensity) {
          beeIntensity = level;
          beeAgitation = h.state === 'swarm' ? 0.65 + h.sting * 0.35 : h.state === 'poking' ? h.poke * 0.5 : 0;
        }
      } else if (h instanceof Avalanche) {
        if (h.state === 'telegraph') {
          const p = h.telegraphProgress;
          const intensity = 0.08 + p * p * 0.52;
          if (intensity > avalancheIntensity) {
            avalancheIntensity = intensity;
            avalancheHissHz = 640 + p * 420;
          }
        } else if (h.state === 'flowing') {
          const dist = Math.abs(h.frontX - sim.focus.x);
          const prox = unit(1 - dist / 1450);
          const speedWeight = unit(0.45 + h.frontSpeed / 8);
          const intensity = (0.3 + 0.7 * prox) * speedWeight;
          if (intensity > avalancheIntensity) {
            avalancheIntensity = intensity;
            avalancheHissHz = 780 + prox * 540;
          }
        }
      }
    }

    this.setTarget(this.whistleLevel.gain, whistleGain, now, WHISTLE.glide, GAIN_EPS);
    if (whistleGain > 0) {
      this.setTarget(this.whistleOsc.frequency, whistlePitch, now, WHISTLE.glide, HZ_EPS);
      this.setTarget(this.whistleHarm.frequency, whistlePitch * 2, now, WHISTLE.glide, HZ_EPS);
      this.setTarget(this.whistleBreathFilter.frequency, whistlePitch * 1.5, now, WHISTLE.glide, HZ_EPS);
    }

    this.setTarget(this.rumbleLevel.gain, rumbleIntensity * AMBIENCE.rumbleMaxGain, now, AMBIENCE.glide, GAIN_EPS);

    // Storm cloud electric static + micro-spark pops while charging.
    if (maxStormCharge > 0) {
      const sparkHz = mix(AMBIENCE.stormSparkRateHz, maxStormCharge);
      const flutter = now - this.lastSparkAt >= 1 / sparkHz ? 1.45 : 0.78;
      if (flutter > 1) {
        this.lastSparkAt = now;
        this.stormCrackleFilter.frequency.setValueAtTime(1900 + Math.random() * 2400, now);
      }
      const level = maxStormCharge * AMBIENCE.stormMaxGain * flutter;
      this.setTarget(this.stormLevel.gain, level, now, 0.025, GAIN_EPS);
      this.setTarget(this.stormHum.frequency, 105 + maxStormCharge * 165, now, 0.04, HZ_EPS);
    } else {
      this.setTarget(this.stormLevel.gain, 0, now, 0.03, GAIN_EPS);
    }

    // Subtle mountain breeze rising with altitude, swelling during active alpine crosswinds.
    const altFrac = unit((sim.altitude - AMBIENCE.windStartAltM) / (AMBIENCE.windFullAltM - AMBIENCE.windStartAltM));
    const sway = 0.85 + 0.15 * Math.sin(now * 0.7);
    const crosswind = sim.wind.strength * (sim.wind.sheltered ? 0.55 : 1);
    const windGain = altFrac * AMBIENCE.windMaxGain * sway + crosswind * AMBIENCE.crosswindMaxGain;
    this.setTarget(this.windLevel.gain, windGain, now, 0.2, GAIN_EPS);
    if (windGain > GAIN_EPS) {
      this.setTarget(
        this.windFilter.frequency,
        480 + altFrac * 420 + crosswind * 380 + Math.sin(now * 0.45) * 90,
        now,
        0.2,
        HZ_EPS,
      );
    }

    // Buzzing bee swarm bed.
    if (beeIntensity > 0.005) {
      const buzzWobble = Math.sin(now * 26) * 12 * (0.4 + beeAgitation);
      const baseHz = 178 + beeAgitation * 48 + buzzWobble;
      this.setTarget(this.beeOscA.frequency, baseHz, now, 0.03, HZ_EPS);
      this.setTarget(this.beeOscB.frequency, baseHz * 1.09, now, 0.03, HZ_EPS);
      this.setTarget(this.beeLevel.gain, beeIntensity * AMBIENCE.beeMaxGain, now, 0.04, GAIN_EPS);
    } else {
      this.setTarget(this.beeLevel.gain, 0, now, 0.04, GAIN_EPS);
    }

    // Positional creek/waterfall pocket driven by Gary's proximity to existing level landmarks.
    const gx = sim.gary.x;
    let waterProximity = 0;
    const waterfallX = sim.level.midground?.waterfallX;
    if (waterfallX !== undefined) {
      const dist = Math.abs(gx - waterfallX);
      if (dist < AMBIENCE.waterRangePx) waterProximity = Math.max(waterProximity, 1 - dist / AMBIENCE.waterRangePx);
    }
    for (const pond of sim.level.ponds) {
      const dist = gx < pond.x1 ? pond.x1 - gx : gx > pond.x2 ? gx - pond.x2 : 0;
      if (dist < AMBIENCE.waterRangePx) {
        waterProximity = Math.max(waterProximity, (1 - dist / AMBIENCE.waterRangePx) * 0.85);
      }
    }
    const waterSway = 0.82 + 0.18 * Math.sin(now * 1.9 + gx * 0.002);
    this.setTarget(this.waterLevel.gain, waterProximity * AMBIENCE.waterMaxGain * waterSway, now, 0.12, GAIN_EPS);
    if (waterProximity > 0) {
      this.setTarget(this.waterFilter.frequency, 700 + waterProximity * 260 + Math.sin(now * 0.8) * 70, now, 0.15, HZ_EPS);
    }

    // Prayer-flag cloth flutter and low wooden creak near the summit and across windy ridges.
    const summitDist = Math.abs(gx - sim.level.summitX);
    const summitProx = Math.max(0, 1 - summitDist / AMBIENCE.summitRangePx);
    const ridgeProx = sim.gary.x >= sim.level.biomes.ridgeX - 200 ? 0.35 : 0;
    const windBase = Math.min(1, sim.wind.strength * (sim.wind.sheltered ? 0.45 : 1));
    const clothBase = Math.max(summitProx, ridgeProx) * (0.35 + windBase * 0.9);
    const flap = 0.55 + 0.45 * Math.sin(now * 5.2) * Math.sin(now * 2.1);
    const clothGain = clothBase * flap * AMBIENCE.summitClothMaxGain;
    this.setTarget(this.clothLevel.gain, clothGain, now, 0.07, GAIN_EPS);
    if (clothGain > GAIN_EPS) {
      this.setTarget(this.clothFilter.frequency, 980 + 360 * windBase + Math.sin(now * 3.1) * 180, now, 0.08, HZ_EPS);
    }
    const creakPulse = 0.5 + 0.5 * Math.sin(now * 0.62 + 0.4);
    const woodGain = summitProx * (0.3 + windBase * 0.7) * creakPulse * AMBIENCE.summitCreakMaxGain;
    this.setTarget(this.woodLevel.gain, woodGain, now, 0.25, GAIN_EPS);
    if (woodGain > GAIN_EPS) {
      this.setTarget(this.woodFilter.frequency, 175 + creakPulse * 45, now, 0.2, HZ_EPS);
    }

    // Distance-scaled avalanche roar & snow-hiss bed (swells across telegraph, peaks on close chase, drops cleanly on runout).
    const avGain = avalancheIntensity * AMBIENCE.avalancheMaxGain;
    this.setTarget(this.avalancheLevel.gain, avGain, now, avGain > 0 ? 0.12 : 0.22, GAIN_EPS);
    if (avGain > GAIN_EPS) {
      this.setTarget(this.avalancheHissFilter.frequency, avalancheHissHz + Math.sin(now * 2.7) * 85, now, 0.12, HZ_EPS);
    }
  }
}

const GAIN_EPS = 1e-4;
const HZ_EPS = 0.5;

function createNoiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.round(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic PRNG for clean, repeatable pink-ish filtered noise texture.
  let seed = 0x51a7f391;
  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    b0 = 0.92 * b0 + white * 0.08;
    b1 = 0.55 * b1 + white * 0.45;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1) * 0.8));
  }
  return buffer;
}

function loopingNoise(context: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mix(range: readonly number[], progress: number) {
  return range[0] + (range[1] - range[0]) * progress;
}

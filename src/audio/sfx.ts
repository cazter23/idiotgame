import { POWERS, RAGDOLL } from '../sim/config';
import type { DeathKind } from '../sim/gary';
import type { HazardKind } from '../sim/hazards/hazard';
import type { Sim, SimEvent, SummitGagKind, SunBoopStyle } from '../sim/sim';
import { EFFECTS, GARY_VOICE, MIX } from './config';
import type { AudioLoader } from './loader';
import { playBuffer, stopSources, VariantPicker, type CueOptions } from './playback';
import type { Clip } from './samples';
import {
  GARY_DAZED,
  GARY_HOP,
  GARY_HUH,
  GARY_MIRACLE,
  GARY_OOF,
  GARY_OOH,
  GARY_OW,
  GARY_RESPAWN,
  GARY_THANKS,
  GARY_WHOA,
  GARY_WIN,
  PRI_GRUNT,
  PRI_LINE,
  PRI_MAJOR,
  type VoiceController,
} from './voice';

export { playBuffer, stopSources, VariantPicker, type CueOptions };

const ROCK_BREAKS: readonly Clip[] = ['rockBreak1', 'rockBreak2', 'rockBreak3'];
const IMPACTS_HEAVY: readonly Clip[] = ['impactHeavy1', 'impactHeavy2'];
const BODY_THUDS: readonly Clip[] = ['thud1', 'thud2', 'thud3'];
const HEAD_BONKS: readonly Clip[] = ['bonk1', 'bonk2'];
const PUNCH_HEAVY: readonly Clip[] = ['punchHeavy1', 'punchHeavy2'];
const SPIKE_HITS: readonly Clip[] = ['spikeHit1', 'spikeHit2'];
const BOINGS: readonly Clip[] = ['boing1', 'boing2'];
const BUBBLES: readonly Clip[] = ['bubbleSmall', 'bubbleMed', 'bubbleLarge'];
const DENIED_CLIPS: readonly Clip[] = ['deniedKnock', 'deniedWobble'];

export function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function mixRange(range: readonly number[], progress: number) {
  return range[0] + (range[1] - range[0]) * progress;
}

export function stereoPan(sim: Sim, x: number) {
  const norm = (x - sim.focus.x) / MIX.stereoRange;
  return Math.max(-MIX.maxPan, Math.min(MIX.maxPan, norm * MIX.maxPan));
}

export const STYLE_CHAIN_WINDOW_MS = 4000;
export const STYLE_CHAIN_MAX = 4;
export const STYLE_CHAIN_STEP = 0.065;

/** Pure combo-chain step: rapid stylish events escalate pitch up to +4 steps, decaying after 4 s or on clock rollback. */
export function stepStyleChain(lastStyleAt: number, styleChain: number, now: number) {
  const restarted = now < lastStyleAt;
  const expired = now - lastStyleAt > STYLE_CHAIN_WINDOW_MS;
  const chain = restarted || expired ? 0 : Math.min(STYLE_CHAIN_MAX, styleChain + 1);
  return { lastStyleAt: now, styleChain: chain, pitch: 1 + chain * STYLE_CHAIN_STEP };
}

/**
 * Handles all discrete gameplay SFX driven by `SimEvent`s plus continuous water/pancake timers.
 * Zero per-frame hazard-class polling or `Set` allocations.
 */
export class SfxController {
  readonly picker = new VariantPicker();
  private readonly active = new Set<AudioBufferSourceNode>();
  private sim?: Sim;

  private inWater = false;
  private lastSplashAt = -Infinity;
  private lastBubbleAt = -Infinity;
  private lastNoticeAt = -Infinity;
  private lastObsessAt = -Infinity;
  private lastDeniedAt = -Infinity;
  private lastHopVoiceAt = -Infinity;
  private lastThudGruntAt = -Infinity;
  private lastStyleAt = -Infinity;
  private styleChain = 0;
  private pancakePopAt: number | null = null;

  constructor(
    private readonly context: AudioContext,
    private readonly bus: AudioNode,
    private readonly loader: AudioLoader,
  ) {}

  reset(sim: Sim) {
    this.stop();
    this.sim = sim;
    this.inWater = false;
    this.lastSplashAt = -Infinity;
    this.lastBubbleAt = -Infinity;
    this.lastNoticeAt = -Infinity;
    this.lastObsessAt = -Infinity;
    this.lastDeniedAt = -Infinity;
    this.lastHopVoiceAt = -Infinity;
    this.lastThudGruntAt = -Infinity;
    this.lastStyleAt = -Infinity;
    this.styleChain = 0;
    this.pancakePopAt = null;
  }

  private nextStylePitch(now: number): number {
    const next = stepStyleChain(this.lastStyleAt, this.styleChain, now);
    this.lastStyleAt = next.lastStyleAt;
    this.styleChain = next.styleChain;
    return next.pitch;
  }

  stop() {
    stopSources(this.active);
  }

  /** Plays a one-shot SFX cue. Non-critical clips gracefully no-op while prioritizing any unloaded clip. */
  cue(name: Clip, gain: number, opts: CueOptions = {}) {
    if (gain <= 0) return;
    const baseRate = opts.rate ?? 1;
    const spread = opts.jitter ?? 0;
    const rate = spread > 0 ? baseRate * (1 + (Math.random() * 2 - 1) * spread) : baseRate;
    const pan = opts.pan ?? 0;
    const delay = opts.delay ?? 0;

    const ready = this.loader.get(name);
    if (ready) {
      if (this.context.state === 'running') {
        playBuffer(this.context, this.bus, ready, gain, rate, this.context.currentTime + delay, pan, this.active, opts.filter);
      }
      return;
    }

    if (!opts.critical) {
      this.loader.prioritize([name]);
      return;
    }

    const at = performance.now();
    const sim = this.sim;
    void this.loader.load(name).then((buffer) => {
      if (buffer && sim === this.sim && this.context.state === 'running' && performance.now() - at <= MIX.maxCueDelayMs) {
        playBuffer(this.context, this.bus, buffer, gain, rate, this.context.currentTime + delay, pan, this.active, opts.filter);
      }
    });
  }

  onEvent(sim: Sim, event: SimEvent, voice: VoiceController) {
    switch (event.type) {
      case 'gust': {
        const strength = unit(event.strength / POWERS.gust.maxStrength);
        const clip: Clip = strength < 0.36 ? 'gustLight' : strength < 0.72 ? 'gustMed' : 'gustStrong';
        const baseRate = mixRange(EFFECTS.gustRate, strength) * (event.auditor ? 0.86 : 1);
        this.cue(clip, mixRange(EFFECTS.gustGain, strength), {
          rate: baseRate,
          jitter: 0.05,
          pan: stereoPan(sim, event.x),
          critical: true,
        });
        break;
      }
      case 'windGust': {
        this.cue('gustMed', EFFECTS.windGustGain, {
          rate: 0.72,
          jitter: 0.06,
          pan: -event.dir * 0.28,
          filter: { type: 'lowpass', frequency: 720 },
        });
        break;
      }
      case 'pillar': {
        const pan = stereoPan(sim, event.x);
        this.cue('earthRumble', EFFECTS.earthRumbleGain, { rate: 1.02, jitter: 0.06, pan, critical: true });
        this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.earthCrunchGain, { rate: 0.9, jitter: 0.07, pan });
        break;
      }
      case 'powerCue': {
        const pan = stereoPan(sim, event.x);
        if (event.kind === 'boulderSummon') {
          this.cue('swishMed', EFFECTS.summonGain, { rate: 1.14, jitter: 0.06, pan, critical: true });
        } else {
          this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.pillarSinkGain, { rate: 0.74, jitter: 0.06, pan });
        }
        break;
      }
      case 'boulderLanded': {
        const pan = stereoPan(sim, event.x);
        if (inPond(sim, event.x, event.y)) {
          this.cue('splash', EFFECTS.pondRockSplashGain, { rate: 0.74, jitter: 0.05, pan, critical: true });
          this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.4, { rate: 0.78, delay: 0.08, pan });
          break;
        }
        const loudness = event.god ? 1 : rockLoudness(sim, event.x);
        const hit = event.god ? 'impactHeavy1' : this.picker.pick('impact', IMPACTS_HEAVY);
        this.cue(hit, EFFECTS.impactGain * loudness, { rate: event.god ? 0.96 : 1.05, jitter: 0.06, pan, critical: event.god });
        this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * loudness, { rate: 0.92, jitter: 0.08, pan });
        break;
      }
      case 'boulderSmash': {
        const [small, large] = EFFECTS.gravelRadius;
        const size = unit((event.r - small) / (large - small));
        const loudness = rockLoudness(sim, event.x);
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('rock', ROCK_BREAKS), mixRange(EFFECTS.gravelGain, size) * loudness, {
          rate: mixRange(EFFECTS.gravelRate, size),
          jitter: 0.07,
          pan,
        });
        this.cue('debrisBurst', mixRange(EFFECTS.burstGain, size) * loudness, {
          rate: mixRange([1.12, 0.86], size),
          jitter: 0.05,
          pan,
        });
        break;
      }
      case 'death':
        this.playDeathCue(sim, event.kind, event.x, voice);
        break;
      case 'thud': {
        const speed = unit((event.speed - RAGDOLL.thudSpeed) / Math.max(1, EFFECTS.fullThudSpeed - RAGDOLL.thudSpeed));
        const pan = stereoPan(sim, event.x);
        const clip = event.head ? this.picker.pick('bonk', HEAD_BONKS) : this.picker.pick('thud', BODY_THUDS);
        this.cue(clip, mixRange(EFFECTS.thudGain, speed), {
          rate: mixRange(EFFECTS.thudRate, speed),
          jitter: 0.08,
          pan,
        });
        if (event.speed >= GARY_VOICE.thudMinSpeed && sim.now - this.lastThudGruntAt >= GARY_VOICE.thudGapMs) {
          this.lastThudGruntAt = sim.now;
          const grunt = event.head ? this.picker.pick('gary-ow', GARY_OW) : this.picker.pick('gary-oof', GARY_OOF);
          voice.speak(sim, grunt, GARY_VOICE.gruntGain * (0.72 + speed * 0.35), PRI_GRUNT, { pan });
        }
        break;
      }
      case 'poof':
        this.cue('poof', EFFECTS.poofGain, { jitter: 0.06, pan: stereoPan(sim, event.x) });
        break;
      case 'respawn':
        this.pancakePopAt = null;
        this.cue('respawnPop', EFFECTS.respawnGain, { rate: 1.04, jitter: 0.04, critical: true });
        this.cue('obsessBubble', EFFECTS.respawnGain * 0.7, { rate: 1.12, delay: 0.04 });
        voice.speak(sim, this.picker.pick('gary-respawn', GARY_RESPAWN), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.06 });
        break;
      case 'shrine': {
        const pan = stereoPan(sim, event.x);
        if (event.inStride) {
          const pitch = this.nextStylePitch(sim.now);
          this.cue('shrineChime', EFFECTS.shrineGain * 1.1, {
            rate: Math.min(1.65, 1.16 * pitch),
            jitter: 0.02,
            pan,
            critical: true,
          });
          this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.05, {
            rate: Math.min(1.65, 1.18 * pitch),
            delay: 0.05,
            pan,
          });
        } else {
          this.cue('shrineChime', EFFECTS.shrineGain, { jitter: 0.02, pan, critical: true });
          this.cue('shrineShimmer', EFFECTS.shrineShimmerGain, { delay: 0.06, pan });
        }
        voice.speak(sim, this.picker.pick('gary-miracle', GARY_MIRACLE), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
        break;
      }
      case 'featherLanding': {
        const pan = stereoPan(sim, event.x);
        const pitch = this.nextStylePitch(sim.now);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, {
          rate: Math.min(1.65, 1.28 * pitch),
          jitter: 0.04,
          pan,
        });
        this.cue('gustLight', EFFECTS.gustGain[0] * 0.9, { rate: 1.32, jitter: 0.05, delay: 0.03, pan });
        break;
      }
      case 'clutchSave': {
        const pan = stereoPan(sim, event.x);
        const pitch = this.nextStylePitch(sim.now);
        this.cue('shrineChime', EFFECTS.shrineGain * 1.05, {
          rate: Math.min(1.65, 1.38 * pitch),
          jitter: 0.02,
          pan,
          critical: true,
        });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.7, {
          rate: Math.min(1.65, 1.34 * pitch),
          delay: 0.035,
          pan,
        });
        voice.speak(sim, 'garyClutch1', GARY_VOICE.lineGain * 0.9, PRI_LINE, { delay: 0.04, pan });
        break;
      }
      case 'devotion': {
        if (event.tier === 3) {
          const pan = stereoPan(sim, event.x);
          this.cue('shrineChime', EFFECTS.shrineGain, { rate: 1.15, jitter: 0.015, pan, critical: true });
          this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.8, { rate: 1.08, delay: 0.06, pan });
        }
        break;
      }
      case 'trialLaunch':
      case 'iceSurf': {
        const pan = stereoPan(sim, event.x);
        const pitch = this.nextStylePitch(sim.now);
        this.cue('gustLight', EFFECTS.gustGain[0] * 0.95, {
          rate: Math.min(1.65, 1.24 * pitch),
          jitter: 0.05,
          pan,
        });
        this.cue('stepStone3', EFFECTS.footstepGain * 1.8, {
          rate: Math.min(1.65, 1.42 * pitch),
          jitter: 0.08,
          delay: 0.025,
          pan,
        });
        break;
      }
      case 'surfBrake': {
        const pan = stereoPan(sim, event.x);
        this.cue('stepStone2', EFFECTS.footstepGain * 2.1, { rate: 1.34, jitter: 0.07, pan });
        this.cue('gustLight', EFFECTS.gustGain[0] * 0.75, { rate: 1.08, jitter: 0.05, delay: 0.02, pan });
        break;
      }
      case 'zealTier': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.55, {
          rate: event.tier === 2 ? 1.46 : 1.28,
          jitter: 0.03,
          pan,
        });
        break;
      }
      case 'lightning': {
        const pan = stereoPan(sim, event.x);
        this.cue('thunder', EFFECTS.thunderGain, { jitter: 0.04, pan, critical: true });
        this.cue('impactHeavy1', EFFECTS.lightningCrackGain, { rate: 1.32, jitter: 0.05, pan });
        if (!event.hitGary) {
          this.cue('zap', EFFECTS.lightningRodZapGain, { rate: 1.15, pan });
        }
        break;
      }
      case 'sprintSplit': {
        const pan = stereoPan(sim, sim.gary.x);
        this.cue('shrineChime', EFFECTS.shrineGain * 0.72, { rate: 1.2, jitter: 0.015, pan, critical: true });
        break;
      }
      case 'denied':
        if (sim.now - this.lastDeniedAt >= EFFECTS.deniedGapMs) {
          this.lastDeniedAt = sim.now;
          this.cue(this.picker.pick('denied', DENIED_CLIPS), EFFECTS.deniedGain, {
            rate: event.auditor ? 0.85 : 1,
            jitter: 0.05,
            critical: true,
          });
        }
        break;
      case 'auditorLure': {
        const pan = stereoPan(sim, event.x);
        if (event.kind === 'place') {
          this.cue('woodHeavy', EFFECTS.impactRockGain * 0.75, { rate: 1.12, jitter: 0.05, pan, critical: true });
          this.cue('hopPlup', EFFECTS.hopGain * 0.9, { rate: 1.05, delay: 0.03, pan });
        } else if (event.kind === 'smash') {
          this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.8, { rate: 1.18, jitter: 0.06, pan, critical: true });
          this.cue('debrisBurst', EFFECTS.burstGain[1] * 0.85, { rate: 1.15, delay: 0.02, pan });
        } else if (event.kind === 'gust') {
          this.cue('menuPaperTouch', EFFECTS.birdFlutterGain * 1.1, { rate: 1.25, jitter: 0.06, pan });
          this.cue('swishMed', EFFECTS.summonGain * 0.72, { rate: 1.22, pan });
        } else {
          this.cue('poof', EFFECTS.poofGain * 0.7, { rate: 1.05, pan });
        }
        break;
      }
      case 'auditorForm27B': {
        const pan = stereoPan(sim, event.x);
        this.cue('woodHeavy', EFFECTS.impactRockGain * 0.95, { rate: 0.88, pan, critical: true });
        this.cue('obsessAlert', EFFECTS.obsessGain * 0.98, { rate: 0.84, delay: 0.02, pan, critical: true });
        this.cue('menuPaperTouch', EFFECTS.birdFlutterGain * 1.05, { rate: 1.12, delay: 0.05, pan });
        break;
      }
      case 'auditorRoundEnd':
      case 'friendRoundEnd': {
        if (event.reason !== 'goal') {
          this.cue('woodHeavy', EFFECTS.impactRockGain * 0.9, { rate: 0.82, critical: true });
          this.cue('obsessAlert', EFFECTS.obsessGain * 0.9, { rate: 0.78, delay: 0.04, critical: true });
        }
        break;
      }
      case 'garyDive': {
        const pan = stereoPan(sim, event.x);
        this.cue('hopPlup', EFFECTS.hopGain * 1.15, { rate: 1.18, jitter: 0.06, pan, critical: true });
        this.cue('swishMed', EFFECTS.summonGain * 0.95, { rate: 1.12, jitter: 0.06, delay: 0.02, pan });
        voice.speak(sim, this.picker.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain * 0.9, PRI_LINE, { pan });
        break;
      }
      case 'sunPull': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.05, { rate: 1.32, jitter: 0.03, pan, critical: true });
        this.cue('shrineChime', EFFECTS.shrineGain * 0.7, { rate: 1.28, delay: 0.04, pan });
        voice.speak(sim, this.picker.pick('gary-ooh', GARY_OOH), GARY_VOICE.lineGain * 0.85, PRI_LINE, { delay: 0.04, pan });
        break;
      }
      case 'friendIntercept': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineChime', EFFECTS.shrineGain * 0.78, { rate: 1.26, jitter: 0.03, pan, critical: true });
        this.cue('noticePop', EFFECTS.noticeGain * 0.9, { rate: 1.34, delay: 0.025, pan });
        break;
      }
      case 'doubleBookingWarp': {
        const pan = stereoPan(sim, event.toX);
        this.cue('swishHard', EFFECTS.gustGain[1] * 0.88, { rate: 1.35, jitter: 0.04, pan, critical: true });
        this.cue('respawnPop', EFFECTS.respawnGain * 0.95, { rate: 1.16, delay: 0.04, pan, critical: true });
        break;
      }
      case 'doubleBookingSabotage': {
        const pan = stereoPan(sim, event.x);
        this.cue('obsessAlert', EFFECTS.obsessGain * 0.96, { rate: 1.18, jitter: 0.03, pan, critical: true });
        this.cue('noticePop', EFFECTS.noticeGain * 1.05, { rate: 1.36, delay: 0.035, pan, critical: true });
        break;
      }
      case 'doubleBookingWin': {
        this.cue('winFanfare', EFFECTS.winFanfareGain, { critical: true });
        this.cue('winPopper', EFFECTS.winPopperGain, { delay: 0.14 });
        this.cue('winApplause', EFFECTS.winApplauseGain, { delay: 0.35 });
        voice.speak(sim, this.picker.pick('gary-win', GARY_WIN), GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.08 });
        break;
      }
      case 'win':
        if (sim.doubleBooking) break;
        this.cue('winFanfare', EFFECTS.winFanfareGain, { critical: true });
        this.cue('obsessCoin', 0.24, { rate: 1.05, delay: 0.04 });
        this.cue('winPopper', EFFECTS.winPopperGain, { delay: 0.14 });
        this.cue('winApplause', EFFECTS.winApplauseGain, { delay: 0.35 });
        voice.speak(sim, this.picker.pick('gary-win', GARY_WIN), GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.08 });
        break;
      case 'goatHit': {
        const pan = stereoPan(sim, event.x);
        if (event.kind === 'butt') {
          this.cue(this.picker.pick('punch', PUNCH_HEAVY), EFFECTS.goatButtGain, { rate: 1.08, jitter: 0.05, pan, critical: true });
          this.cue(this.picker.pick('boing', BOINGS), EFFECTS.goatButtGain * 0.72, { rate: 1.12, delay: 0.04, pan });
          voice.speak(sim, this.picker.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.04, pan });
        } else {
          this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain, { rate: 0.92, jitter: 0.06, pan, critical: true });
        }
        break;
      }
      case 'beeSwarm': {
        const pan = stereoPan(sim, event.x);
        if (event.kind === 'burst') {
          this.cue('swishHard', EFFECTS.beeBurstGain, { rate: 1.22, jitter: 0.06, pan, critical: true });
          this.cue('obsessAlert', EFFECTS.beeBurstGain * 0.75, { rate: 1.18, delay: 0.03, pan });
          voice.speak(sim, 'garyBeePanic', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05, pan });
        } else {
          this.cue('cloudScatter', EFFECTS.beeScatterGain, { rate: 1.12, jitter: 0.05, pan, critical: true });
          voice.speak(sim, this.picker.pick('gary-thanks', GARY_THANKS), GARY_VOICE.lineGain * 0.9, PRI_LINE, { delay: 0.06, pan });
        }
        break;
      }
      case 'hiveKnock': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.hiveKnockGain, { rate: 1.1, jitter: 0.06, pan, critical: true });
        this.cue('hopPlup', EFFECTS.hiveKnockGain * 0.75, { rate: 0.88, delay: 0.06, pan });
        break;
      }
      case 'synergy': {
        const pan = stereoPan(sim, event.x);
        const pitch = this.nextStylePitch(sim.now);
        const chimeRate =
          event.kind === 'lightningRod' || event.kind === 'staticCushion'
            ? 1.34
            : event.kind === 'pondSplash' || event.kind === 'corkPop'
              ? 1.28
              : event.kind === 'beeSabotage' || event.kind === 'superBoing'
                ? 1.26
                : event.kind === 'ricochet' || event.kind === 'skyPunt'
                  ? 1.22
                  : 1.18;
        this.cue('shrineChime', EFFECTS.shrineGain * 0.86, {
          rate: Math.min(1.65, chimeRate * pitch),
          jitter: 0.025,
          pan,
          critical: true,
        });
        this.cue('noticePop', EFFECTS.noticeGain * 0.95, {
          rate: Math.min(1.65, 1.42 * pitch),
          delay: 0.035,
          pan,
        });
        if (event.kind === 'lightningRod' || event.kind === 'staticCushion') {
          this.cue('zap', EFFECTS.lightningRodZapGain, { rate: 1.3, delay: 0.02, pan });
        } else if (event.kind === 'pondSplash' || event.kind === 'corkPop') {
          this.cue('splash', EFFECTS.splashGain, { rate: event.kind === 'corkPop' ? 1.26 : 1.1, delay: 0.02, pan });
        } else if (event.kind === 'bullseye' || event.kind === 'ricochet') {
          this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.85, { rate: event.kind === 'ricochet' ? 1.24 : 1.12, delay: 0.02, pan });
        } else if (event.kind === 'skyPunt' || event.kind === 'superBoing') {
          this.cue('springBoing', EFFECTS.nimbusBounceGain, { rate: event.kind === 'superBoing' ? 1.24 : 1.12, delay: 0.02, pan });
        } else {
          this.cue('swishMed', EFFECTS.summonGain, { rate: 1.2, delay: 0.02, pan });
        }
        break;
      }
      case 'nimbusSpawn': {
        const pan = stereoPan(sim, event.x);
        this.cue('poof', EFFECTS.nimbusSpawnGain, { rate: 1.22, jitter: 0.05, pan, critical: true });
        this.cue('hopPlup', EFFECTS.nimbusSpawnGain * 0.72, { rate: 1.15, delay: 0.03, pan });
        break;
      }
      case 'nimbusBounce': {
        const pan = stereoPan(sim, event.x);
        const rate = event.kind === 'gary' ? 1.12 : event.kind === 'boulder' ? 0.92 : 1.05;
        this.cue('springBoing', EFFECTS.nimbusBounceGain, { rate, jitter: 0.05, pan, critical: true });
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.nimbusBounceGain * 0.65, { rate: rate * 1.08, delay: 0.025, pan });
        if (event.electrified) {
          this.cue('zap', EFFECTS.lightningRodZapGain, { rate: 1.22, delay: 0.02, pan });
        }
        if (event.kind === 'gary') {
          voice.speak(sim, 'garyPowerNimbus', GARY_VOICE.lineGain * 0.9, PRI_LINE, { delay: 0.03, pan });
        }
        break;
      }
      case 'alleyOop': {
        const pan = stereoPan(sim, event.x);
        const pitch = this.nextStylePitch(sim.now);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.9, {
          rate: Math.min(1.65, 1.34 * pitch),
          jitter: 0.03,
          pan,
        });
        this.cue('gustLight', EFFECTS.gustGain[0] * 0.95, { rate: 1.36, delay: 0.02, pan });
        break;
      }
      case 'tailwind': {
        const pan = stereoPan(sim, event.x);
        const pitch = this.nextStylePitch(sim.now);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.72, {
          rate: Math.min(1.65, 1.28 * pitch),
          jitter: 0.03,
          pan,
        });
        break;
      }
      case 'snowballSmash': {
        const pan = stereoPan(sim, event.x);
        const loudness = rockLoudness(sim, event.x);
        this.cue('poof', EFFECTS.snowballSmashGain * loudness, { rate: 0.95, jitter: 0.07, pan });
        this.cue('debrisBurst', EFFECTS.snowballSmashGain * 0.72 * loudness, { rate: 1.16, jitter: 0.06, pan });
        break;
      }
      case 'snowballBonk': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.snowballSmashGain * 0.9, { rate: 1.18, jitter: 0.06, pan });
        this.cue('poof', EFFECTS.poofGain * 0.55, { rate: 1.15, delay: 0.02, pan });
        break;
      }
      case 'snowballMount': {
        const pan = stereoPan(sim, event.x);
        this.cue('poof', EFFECTS.poofGain * 0.85, { rate: 1.1, jitter: 0.05, pan });
        this.cue('hopPlup', EFFECTS.snowballSmashGain * 0.8, { rate: 1.05, delay: 0.03, pan });
        break;
      }
      case 'snowballBailout': {
        const pan = stereoPan(sim, event.x);
        this.cue('springBoing', EFFECTS.nimbusBounceGain * 0.9, { rate: 1.18, jitter: 0.05, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 0.9, { rate: 1.25, delay: 0.02, pan });
        break;
      }
      case 'avalancheCrack': {
        const pan = stereoPan(sim, event.x);
        this.cue('earthRumble', EFFECTS.geyserRumbleGain * 1.15, { rate: 0.72, jitter: 0.04, pan, critical: true });
        this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.9, { rate: 0.85, delay: 0.04, pan });
        break;
      }
      case 'corniceCrack': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.7, { rate: 1.32, jitter: 0.06, pan });
        break;
      }
      case 'corniceFall': {
        const pan = stereoPan(sim, event.x);
        this.cue('debrisBurst', EFFECTS.snowballSmashGain, { rate: 0.92, jitter: 0.05, pan });
        this.cue('poof', EFFECTS.poofGain * 0.85, { rate: 0.88, delay: 0.03, pan });
        break;
      }
      case 'treeGroan': {
        const pan = stereoPan(sim, event.x);
        this.cue('earthRumble', EFFECTS.geyserRumbleGain * 0.85, { rate: 0.78, jitter: 0.04, pan });
        break;
      }
      case 'treeFall': {
        const pan = stereoPan(sim, event.x);
        this.cue('impactHeavy1', EFFECTS.impactRockGain * 1.05, { rate: 0.88, jitter: 0.05, pan, critical: true });
        this.cue('debrisBurst', EFFECTS.snowballSmashGain * 0.85, { rate: 0.95, delay: 0.03, pan });
        break;
      }
      case 'stampSlam': {
        const pan = stereoPan(sim, event.x);
        if (event.bounced) {
          this.cue('springBoing', EFFECTS.nimbusBounceGain * 1.05, { rate: 0.92, jitter: 0.04, pan, critical: true });
        } else {
          this.cue('impactHeavy1', EFFECTS.impactRockGain * 1.1, { rate: 0.78, jitter: 0.04, pan, critical: true });
          this.cue('splat', EFFECTS.splatGain * 0.55, { rate: 1.15, delay: 0.02, pan });
        }
        break;
      }
      case 'stampJam': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain * 1.1, { rate: 0.84, pan, critical: true });
        this.cue('shrineChime', EFFECTS.shrineGain * 0.7, { rate: 1.12, delay: 0.04, pan });
        break;
      }
      case 'tubeCling': {
        const pan = stereoPan(sim, event.x);
        this.cue('gustStrong', EFFECTS.gustGain[0] * 0.9, { rate: 1.32, jitter: 0.04, pan });
        break;
      }
      case 'tubeFlip': {
        const pan = stereoPan(sim, event.x);
        this.cue('noticePop', EFFECTS.noticeGain * 1.05, { rate: event.route === 'express' ? 1.42 : 0.86, pan, critical: true });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.55, { rate: event.route === 'express' ? 1.3 : 0.9, delay: 0.02, pan });
        break;
      }
      case 'tubeZip': {
        const pan = stereoPan(sim, event.x);
        this.cue('swishHard', EFFECTS.gustGain[1] * 0.95, { rate: event.route === 'express' ? 1.42 : 1.02, pan, critical: true });
        this.cue('hopPlup', EFFECTS.hopGain * 1.1, { rate: event.route === 'express' ? 1.38 : 0.88, delay: 0.04, pan });
        voice.speak(sim, 'garyTubeWhee', GARY_VOICE.lineGain * 0.92, PRI_LINE, { delay: 0.04, pan });
        break;
      }
      case 'monitorWhistle': {
        const pan = stereoPan(sim, event.x);
        this.cue('obsessAlert', EFFECTS.beeBurstGain * 0.85, { rate: 1.45, jitter: 0.03, pan, critical: true });
        break;
      }
      case 'monitorPunt': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.goatButtGain * 0.95, { rate: 1.18, pan, critical: true });
        voice.speak(sim, this.picker.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.04, pan });
        break;
      }
      case 'monitorDaze': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain, { rate: 1.12, pan, critical: true });
        break;
      }
      case 'zeroGEnter': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.72, { rate: 1.24, jitter: 0.03, pan });
        break;
      }
      case 'flareTelegraph': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.5, { rate: 1.48, pan });
        break;
      }
      case 'flareErupt': {
        const pan = stereoPan(sim, event.x);
        this.cue('gustStrong', EFFECTS.geyserEruptGain * 0.8, { rate: 1.36, pan, critical: true });
        break;
      }
      case 'flareSuperheat': {
        const pan = stereoPan(sim, event.x);
        this.cue('zap', EFFECTS.lightningRodZapGain * 0.9, { rate: 1.28, pan, critical: true });
        break;
      }
      case 'requisitioned': {
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, { rate: 1.25, critical: true });
        this.cue('menuPaperTouch', EFFECTS.birdFlutterGain * 0.8, { rate: 1.05, delay: 0.04 });
        break;
      }
      case 'audacityBeat': {
        const pan = stereoPan(sim, event.x);
        switch (event.kind) {
          case 'gateTelegraph':
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.65, { rate: 1.35, pan });
            break;
          case 'gateSlam':
            this.cue('impactHeavy1', EFFECTS.impactRockGain * 1.1, { rate: 0.78, pan, critical: true });
            break;
          case 'gateJam':
          case 'pedalPress':
            this.cue('impactHeavy1', EFFECTS.impactRockGain * 0.72, { rate: 1.18, pan, critical: true });
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.55, { rate: 1.4, delay: 0.03, pan });
            break;
          case 'auditorIntro':
          case 'auditorBreak':
            this.cue('noticePop', EFFECTS.noticeGain * 0.9, { rate: 0.88, pan });
            if (event.kind === 'auditorIntro') {
              voice.speak(sim, 'garyAuditorUhOh', GARY_VOICE.lineGain * 0.92, PRI_LINE, { delay: 0.05, pan });
            }
            break;
          case 'auditorVoid':
            this.cue('impactHeavy1', EFFECTS.impactRockGain * 1.25, { rate: 0.78, pan, critical: true });
            this.cue('splat', EFFECTS.splatGain * 0.62, { rate: 1.16, delay: 0.015, pan });
            this.cue('menuPaperTouch', EFFECTS.birdFlutterGain * 1.05, { rate: 0.94, delay: 0.045, pan });
            break;
          case 'auditorForm27B':
            this.cue('woodHeavy', EFFECTS.impactRockGain * 0.95, { rate: 0.88, pan, critical: true });
            this.cue('obsessAlert', EFFECTS.obsessGain * 0.98, { rate: 0.84, delay: 0.02, pan, critical: true });
            this.cue('menuPaperTouch', EFFECTS.birdFlutterGain * 1.05, { rate: 1.12, delay: 0.05, pan });
            break;
          case 'auditorDaze':
            this.cue('dazedSpin', EFFECTS.dazedGain * 1.0, { rate: 1.08, pan, critical: true });
            break;
          case 'bumperBoing':
            this.cue('springBoing', EFFECTS.nimbusBounceGain * 1.0, { rate: 1.15, pan, critical: true });
            break;
          case 'drawerSlam':
            this.cue('thud1', EFFECTS.impactRockGain * 0.78, { rate: 1.05, pan });
            break;
          case 'gravityWarn':
            this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.28, pan, critical: true });
            break;
          case 'gravityFlip':
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, { rate: 0.82, pan, critical: true });
            break;
          case 'breakerSmash':
            this.cue('zap', EFFECTS.lightningRodZapGain * 0.85, { rate: 1.12, pan, critical: true });
            break;
          case 'sunFlinch':
            this.cue('yelp', EFFECTS.goatWindupGain * 0.9, { rate: 1.42, pan, critical: true });
            break;
          case 'sunFlee':
            this.cue('gustStrong', EFFECTS.geyserEruptGain * 0.75, { rate: 1.38, pan, critical: true });
            break;
          case 'sunPin':
          case 'bridgeLock':
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.95, { rate: 1.32, pan, critical: true });
            break;
          case 'bridgeRetract':
            this.cue('poof', EFFECTS.poofGain * 0.7, { rate: 0.85, pan });
            break;
          case 'voidReturn':
            this.cue('bloop', EFFECTS.hopGain * 1.1, { rate: 1.3, pan, critical: true });
            break;
          case 'finaleStarShower':
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.05, { rate: 1.38, pan, critical: true });
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.9, { rate: 1.62, delay: 0.12, pan });
            voice.speak(sim, 'garyFinaleStars', GARY_VOICE.deathGain * 0.9, PRI_MAJOR, { delay: 0.08, pan });
            break;
          case 'finaleCaseClosed':
            this.cue('impactHeavy1', EFFECTS.impactRockGain * 1.05, { rate: 0.86, pan, critical: true });
            this.cue('woodHeavy', EFFECTS.impactRockGain * 0.75, { rate: 1.08, delay: 0.02, pan });
            this.cue('shrineChime', EFFECTS.shrineGain * 1.05, { rate: 1.24, delay: 0.07, pan, critical: true });
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.95, { rate: 1.44, delay: 0.13, pan });
            break;
          case 'finaleMoonSweat':
            this.cue('springBoing', EFFECTS.nimbusBounceGain * 0.85, { rate: 1.28, pan, critical: true });
            this.cue('bloop', EFFECTS.hopGain * 1.25, { rate: 1.38, delay: 0.06, pan });
            this.cue('bubbleMed', EFFECTS.bubbleGain * 1.45, { rate: 1.24, delay: 0.12, pan });
            voice.speak(sim, 'garyFinaleMoon', GARY_VOICE.deathGain * 0.9, PRI_MAJOR, { delay: 0.08, pan });
            break;
          case 'finaleMoonRise':
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.1, { rate: 1.12, pan, critical: true });
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.95, { rate: 1.48, delay: 0.16, pan });
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.9, { rate: 1.76, delay: 0.34, pan });
            voice.speak(sim, 'garyFinaleNext', GARY_VOICE.deathGain * 0.92, PRI_MAJOR, { delay: 0.12, pan });
            break;
        }
        break;
      }
      case 'geyserRumble': {
        const pan = stereoPan(sim, event.x);
        const loudness = rockLoudness(sim, event.x);
        this.cue('earthRumble', EFFECTS.geyserRumbleGain * loudness, { rate: 0.85, jitter: 0.05, pan });
        this.cue(this.picker.pick('bubble', BUBBLES), EFFECTS.bubbleGain * 1.2 * loudness, { rate: 0.95, delay: 0.08, pan });
        break;
      }
      case 'geyserErupt': {
        const pan = stereoPan(sim, event.x);
        const loudness = rockLoudness(sim, event.x);
        this.cue('splash', EFFECTS.geyserEruptGain * loudness, { rate: 1.18, jitter: 0.05, pan, critical: true });
        this.cue('gustStrong', EFFECTS.geyserEruptGain * 0.85 * loudness, { rate: 1.22, delay: 0.02, pan });
        break;
      }
      case 'tetherSpawn': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.9, { rate: 1.38, jitter: 0.04, pan, critical: true });
        this.cue('noticePop', EFFECTS.noticeGain * 0.8, { rate: 1.32, delay: 0.02, pan });
        break;
      }
      case 'tetherLatch': {
        const pan = stereoPan(sim, event.x);
        this.cue('springBoing', EFFECTS.nimbusBounceGain * 0.85, {
          rate: event.kind === 'gary' ? 1.26 : 1.04,
          jitter: 0.04,
          pan,
          critical: true,
        });
        this.cue('hopPlup', EFFECTS.hopGain * 0.85, { rate: 1.22, delay: 0.02, pan });
        if (event.kind === 'gary') {
          voice.speak(sim, 'garyPowerTether', GARY_VOICE.lineGain * 0.9, PRI_LINE, { delay: 0.03, pan });
        }
        break;
      }
      case 'tetherRelease': {
        const pan = stereoPan(sim, event.x);
        this.cue('swishMed', EFFECTS.summonGain * 0.72, { rate: 1.32, jitter: 0.05, pan });
        break;
      }
      case 'tetherSlingshot': {
        // Synergy('slingshot') already plays the combo-escalated chime; pair it with a crisp elastic snap.
        const pan = stereoPan(sim, event.x);
        this.cue('swishHard', EFFECTS.gustGain[1] * 0.9, { rate: 1.36, jitter: 0.04, pan, critical: true });
        break;
      }
      case 'chomperSnap': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain * 1.05, {
          rate: event.clogged ? 0.78 : 1.15,
          jitter: 0.06,
          pan,
          critical: true,
        });
        if (event.clogged) {
          this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.85, { rate: 0.92, delay: 0.03, pan });
        } else {
          this.cue(this.picker.pick('punch', PUNCH_HEAVY), EFFECTS.goatButtGain * 0.65, { rate: 1.24, delay: 0.02, pan });
        }
        break;
      }
      case 'lavaSplash': {
        const pan = stereoPan(sim, event.x);
        const loudness = rockLoudness(sim, event.x);
        this.cue('splash', EFFECTS.splashGain * 0.95 * loudness, {
          rate: 1.34,
          jitter: 0.06,
          pan,
          filter: { type: 'highpass', frequency: 900 },
        });
        this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.25 * loudness, { rate: 0.82, delay: 0.04, pan });
        break;
      }
      case 'bridgeCrack': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.75, { rate: 1.18, jitter: 0.06, pan });
        break;
      }
      case 'bridgeCollapse': {
        const pan = stereoPan(sim, event.x);
        this.cue('earthRumble', EFFECTS.earthRumbleGain * 0.88, { rate: 0.84, jitter: 0.05, pan, critical: true });
        this.cue('debrisBurst', EFFECTS.burstGain[1] * 0.85, { rate: 0.9, delay: 0.04, pan });
        break;
      }
      case 'chronoSpawn': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.95, { rate: 1.52, jitter: 0.03, pan, critical: true });
        this.cue('noticePop', EFFECTS.noticeGain * 0.78, { rate: 0.82, delay: 0.02, pan });
        voice.speak(sim, 'garyPowerChrono', GARY_VOICE.lineGain * 0.88, PRI_LINE, { delay: 0.04, pan });
        break;
      }
      case 'chronoPop': {
        const pan = stereoPan(sim, event.x);
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.82, {
          rate: event.bankedCount > 0 ? 1.65 : 0.74,
          jitter: 0.04,
          pan,
          critical: true,
        });
        if (event.bankedCount > 0) {
          this.cue('swishHard', EFFECTS.gustGain[1] * 0.92, { rate: 1.32, delay: 0.02, pan });
        }
        break;
      }
      case 'chronoBank': {
        const pan = stereoPan(sim, event.x);
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain * 0.85, {
          rate: event.power === 'boulder' ? 1.38 : 1.55,
          jitter: 0.05,
          pan,
        });
        break;
      }
      case 'pendulumHit': {
        const pan = stereoPan(sim, event.x);
        this.cue('impactHeavy1', EFFECTS.impactGain * 0.92, { rate: 1.08, jitter: 0.05, pan, critical: true });
        this.cue(this.picker.pick('spike', SPIKE_HITS), EFFECTS.spikeHitGain * 0.85, { rate: 0.84, delay: 0.02, pan });
        break;
      }
      case 'solarScorch': {
        const pan = stereoPan(sim, event.x);
        this.cue('zap', EFFECTS.zapDeathGain * 0.85, { rate: 1.22, jitter: 0.04, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 0.85, { rate: 1.1, delay: 0.04, pan });
        break;
      }
      case 'dustSurf': {
        const pan = stereoPan(sim, event.x);
        this.cue('gustStrong', EFFECTS.gustGain[1] * 0.92, { rate: 1.24, jitter: 0.04, pan, critical: true });
        break;
      }
      case 'dustFling': {
        const pan = stereoPan(sim, event.x);
        this.cue('swishHard', EFFECTS.gustGain[1] * 0.88, { rate: 0.88, jitter: 0.05, pan, critical: true });
        break;
      }
      case 'mushroomBounce': {
        const pan = stereoPan(sim, event.x);
        this.cue('springBoing', EFFECTS.nimbusBounceGain * 1.05, { rate: 1.06, jitter: 0.05, pan, critical: true });
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.hopGain * 1.1, { rate: 1.15, delay: 0.02, pan });
        break;
      }
      case 'powderLand': {
        const pan = stereoPan(sim, event.x);
        this.cue('poof', EFFECTS.poofGain * 1.05, { rate: 0.88, jitter: 0.06, pan });
        break;
      }
      case 'resortBeat': {
        const pan = stereoPan(sim, event.x);
        switch (event.kind) {
          case 'sledMount':
            this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 0.82, pan });
            this.cue('gustLight', EFFECTS.gustGain[0] * 0.9, { rate: 1.05, delay: 0.05, pan });
            break;
          case 'ravineLaunch':
            this.cue('gustMed', EFFECTS.gustGain[1] * 0.95, { rate: 1.12, pan });
            this.cue('swishHard', EFFECTS.gustGain[1] * 0.85, { rate: 1.18, delay: 0.02, pan });
            break;
          case 'hutSmash':
            this.cue('woodHeavy', EFFECTS.impactRockGain * 1.05, { rate: 0.92, pan, critical: true });
            this.cue(this.picker.pick('heavy', IMPACTS_HEAVY), EFFECTS.impactRockGain * 0.9, { rate: 0.84, delay: 0.02, pan });
            this.cue('debrisBurst', EFFECTS.poofGain * 1.0, { rate: 1.05, delay: 0.045, pan });
            break;
          case 'ballCrack':
            this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.95, { rate: 1.45, pan });
            this.cue('earthRumble', EFFECTS.impactRockGain * 0.72, { rate: 0.9, delay: 0.03, pan });
            break;
          case 'floeBreak':
            this.cue('splash', EFFECTS.drownDeathGain * 0.9, { rate: 1.06, pan, critical: true });
            this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.8, { rate: 1.5, delay: 0.02, pan });
            break;
          case 'submerge':
            this.cue('drownGurgle', EFFECTS.drownDeathGain * 0.8, { rate: 0.95, pan });
            this.cue('bubbleMed', EFFECTS.bubbleGain * 1.15, { rate: 0.9, delay: 0.08, pan });
            break;
          case 'chairMount':
            this.cue('noticePop', EFFECTS.noticeGain, { rate: 0.9, pan });
            break;
          case 'chairSnap':
            this.cue(this.picker.pick('spike', SPIKE_HITS), EFFECTS.spikeHitGain * 1.1, { rate: 1.55, pan, critical: true });
            this.cue('earthRumble', EFFECTS.impactRockGain * 0.9, { rate: 0.82, delay: 0.03, pan });
            break;
          case 'chairSave':
            this.cue('shrineChime', EFFECTS.shrineGain * 0.92, { rate: 1.18, pan });
            this.cue('gustStrong', EFFECTS.gustGain[1] * 0.85, { rate: 1.15, pan });
            break;
          case 'flipLaunch':
            this.cue('swishHard', EFFECTS.gustGain[1] * 0.95, { rate: 1.24, pan });
            this.cue(this.picker.pick('boing', BOINGS), EFFECTS.hopGain * 1.15, { rate: 1.25, delay: 0.02, pan });
            break;
          case 'flipStomp':
            this.cue('impactSoft', EFFECTS.flattenImpactGain * 0.82, { rate: 1.04, pan });
            this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.15, { rate: 1.28, delay: 0.03, pan });
            this.cue('winPopper', EFFECTS.shrineGain * 0.82, { rate: 1.08, delay: 0.05, pan });
            break;
          case 'flipFlub':
            this.cue(this.picker.pick('thud', BODY_THUDS), EFFECTS.impactRockGain * 0.72, { rate: 0.96, pan });
            this.cue('deflate', EFFECTS.flattenDeflateGain * 0.85, { rate: 1.15, delay: 0.06, pan });
            break;
          case 'avalancheRockDrop':
            this.cue('impactHeavy1', EFFECTS.impactGain * 0.88, { rate: 0.78, pan, critical: true });
            this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 1.05, { rate: 0.82, delay: 0.02, pan });
            this.cue('poof', EFFECTS.poofGain * 0.95, { rate: 0.76, delay: 0.05, pan });
            break;
          case 'avalancheStart':
            this.cue('earthRumble', EFFECTS.impactRockGain * 1.25, { rate: 0.7, pan, critical: true });
            this.cue('thunder', EFFECTS.impactRockGain * 0.88, { rate: 0.74, delay: 0.03, pan, filter: { type: 'lowpass', frequency: 420 } });
            break;
          case 'avalancheRunout':
            this.cue('thunder', EFFECTS.impactRockGain * 0.95, { rate: 0.64, pan, critical: true, filter: { type: 'lowpass', frequency: 310 } });
            this.cue('impactHeavy1', EFFECTS.impactGain * 0.78, { rate: 0.72, delay: 0.04, pan });
            this.cue('debrisBurst', EFFECTS.snowballSmashGain * 0.92, { rate: 0.78, delay: 0.08, pan });
            this.cue('poof', EFFECTS.poofGain * 1.05, { rate: 0.72, delay: 0.14, pan });
            break;
          case 'bridgeLaunch':
            this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain * 0.92, { rate: 1.05, pan });
            this.cue('woodHeavy', EFFECTS.impactRockGain * 0.85, { rate: 0.94, delay: 0.055, pan });
            this.cue('bonk2', EFFECTS.goatBonkGain * 0.78, { rate: 0.86, delay: 0.11, pan });
            break;
          case 'riverBreak':
            this.cue('rockBreak2', EFFECTS.impactRockGain * 0.92, { rate: 1.5, pan });
            this.cue('splash', EFFECTS.drownDeathGain * 0.88, { rate: 0.98, delay: 0.03, pan });
            break;
          case 'finishGate':
            this.cue('winPopper', EFFECTS.shrineGain * 1.05, { rate: 1.02, pan, critical: true });
            this.cue('shrineChime', EFFECTS.shrineGain * 0.95, { rate: 1.32, delay: 0.05, pan });
            this.cue('winApplause', EFFECTS.shrineGain * 0.75, { rate: 1.0, delay: 0.1 });
            break;
        }
        break;
      }
      case 'hazardCue':
        this.onHazardCue(sim, event);
        break;
      case 'garyCue':
        this.onGaryCue(sim, event, voice);
        break;
      case 'garySpeak':
        if (event.cue === 'miracleAgain') {
          this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, { rate: 1.08 });
        } else if (event.cue === 'jump') {
          this.cue(this.picker.pick('boing', BOINGS), EFFECTS.chasmJumpGain, { rate: 1.14, jitter: 0.05 });
        }
        voice.onSpeak(sim, event);
        break;
    }
  }

  /** Celebratory Sun Boop layers with pitch escalation across 1x/2x/3x juggles, plus comedic bonk for Sun Bonk. */
  sunBoop(style: SunBoopStyle, x?: number, count = 1) {
    const pan = this.sim ? stereoPan(this.sim, x ?? this.sim.gary.x) : 0;
    const step = Math.max(0, Math.min(2, count - 1));
    const escalate = 1 + step * 0.14;
    switch (style) {
      case 'superBoop':
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.6, { rate: 1.62, jitter: 0.02, pan, critical: true });
        this.cue('shrineChime', EFFECTS.shrineGain * 0.95, { rate: 1.32, delay: 0.02, pan, critical: true });
        this.cue('shrineChime', EFFECTS.shrineGain * 0.98, { rate: 1.56, delay: 0.1, pan, critical: true });
        this.cue('shrineChime', EFFECTS.shrineGain * 1.05, { rate: 1.82, delay: 0.18, pan, critical: true });
        this.cue('swishHard', EFFECTS.summonGain * 1.55, { rate: 1.32, jitter: 0.03, delay: 0.01, pan, critical: true });
        break;
      case 'cosmicDunk':
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.45, { rate: 1.44 * escalate, jitter: 0.03, pan, critical: true });
        this.cue('shrineChime', EFFECTS.shrineGain * 0.92, { rate: 1.38 * escalate, delay: 0.04, pan, critical: true });
        this.cue('swishHard', EFFECTS.summonGain * 1.55, { rate: 1.24, jitter: 0.04, delay: 0.02, pan, critical: true });
        break;
      case 'sunBonk':
        this.cue(this.picker.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain * 1.12, { rate: 0.82, jitter: 0.05, pan, critical: true });
        this.cue(this.picker.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * 0.9, { rate: 0.9, delay: 0.03, pan });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.72, { rate: 0.86, jitter: 0.06, delay: 0.06, pan });
        break;
      case 'highFive':
      default:
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 1.22, { rate: 1.32 * escalate, jitter: 0.03, pan, critical: true });
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.hopGain * 1.45, { rate: 1.18 * escalate, jitter: 0.05, delay: 0.03, pan, critical: true });
        this.cue('noticePop', EFFECTS.noticeGain, { rate: 1.46 * escalate, delay: 0.07, pan });
        break;
    }
  }

  /** Distinct celebratory SFX cues for power-specific summit finale gags. */
  summitGag(kind: SummitGagKind, x?: number) {
    const pan = this.sim ? stereoPan(this.sim, x ?? this.sim.gary.x) : 0;
    switch (kind) {
      case 'moonBounce':
        this.cue('springBoing', EFFECTS.nimbusBounceGain * 1.1, { rate: 0.78, jitter: 0.03, pan, critical: true });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, { rate: 1.48, delay: 0.06, pan });
        break;
      case 'sunLasso':
        this.cue('swishHard', EFFECTS.summonGain * 1.25, { rate: 1.42, jitter: 0.04, pan, critical: true });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, { rate: 1.54, delay: 0.03, pan });
        break;
      case 'podiumLaunch':
        this.cue('shrineChime', EFFECTS.shrineGain * 0.9, { rate: 1.28, jitter: 0.03, pan, critical: true });
        this.cue('earthRumble', EFFECTS.earthRumbleGain * 0.8, { rate: 1.18, pan });
        break;
      case 'goldenPinball':
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.hopGain * 1.55, { rate: 1.38, jitter: 0.04, pan, critical: true });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.95, { rate: 1.58, delay: 0.02, pan });
        break;
    }
  }

  /** Continuous non-event cues: pancake spring pop timer and water splash/drown bubbles. */
  update(sim: Sim, voice: VoiceController) {
    const g = sim.gary;

    if (this.pancakePopAt !== null && sim.now >= this.pancakePopAt) {
      this.pancakePopAt = null;
      if (sim.ragdoll) {
        const pan = stereoPan(sim, sim.ragdoll.pelvis.x);
        this.cue('springBoing', EFFECTS.pancakeSpringGain, { rate: 1.05, jitter: 0.05, pan });
        voice.speak(sim, 'garyOw1', GARY_VOICE.gruntGain * 0.9, PRI_GRUNT, { delay: 0.06, pan });
      }
    }

    const inWaterNow = g.alive && g.inWater;
    if (inWaterNow && !this.inWater && sim.now - this.lastSplashAt >= EFFECTS.splashGapMs) {
      this.cue('splash', EFFECTS.splashGain, { jitter: 0.07 });
      this.lastSplashAt = sim.now;
    }
    this.inWater = inWaterNow;

    if (inWaterNow && g.diving && g.drown > 0.03) {
      const gap = mixRange(EFFECTS.bubbleGapMs, unit(g.drown));
      if (sim.now - this.lastBubbleAt >= gap) {
        this.lastBubbleAt = sim.now;
        this.cue(this.picker.pick('bubble', BUBBLES), EFFECTS.bubbleGain * (0.75 + g.drown * 0.45), {
          rate: 0.9 + g.drown * 0.34,
          jitter: 0.09,
        });
      }
    }
  }

  /** Soft feathery wing-flutter cue when perched scatter birds flush from a nearby event. */
  birdFlutter(x: number) {
    if (!this.sim) return;
    const pan = stereoPan(this.sim, x);
    this.cue('swishMed', EFFECTS.birdFlutterGain, { rate: 1.55, jitter: 0.12, pan });
    this.cue('menuPaperTouch', EFFECTS.birdFlutterGain * 0.55, { rate: 1.35, jitter: 0.1, delay: 0.04, pan });
  }

  private onHazardCue(sim: Sim, event: Extract<SimEvent, { type: 'hazardCue' }>) {
    const pan = stereoPan(sim, event.x);
    switch (event.kind) {
      case 'bearSpook':
        this.cue('yelp', EFFECTS.bearSpookGain, { rate: 0.68, jitter: 0.05, pan, critical: true });
        this.cue('thud1', EFFECTS.bearScurryGain, { rate: 1.15, delay: 0.14, pan });
        this.cue('thud2', EFFECTS.bearScurryGain * 0.8, { rate: 1.24, delay: 0.27, pan });
        break;
      case 'goatWindup':
        this.cue('yelp', EFFECTS.goatWindupGain, { rate: 1.38, jitter: 0.06, pan });
        this.cue('stepStone1', EFFECTS.goatWindupGain * 0.75, { rate: 1.18, delay: 0.12, pan });
        this.cue('stepStone2', EFFECTS.goatWindupGain * 0.75, { rate: 1.26, delay: 0.28, pan });
        break;
      case 'goatDaze':
        this.cue('dazedSpin', EFFECTS.goatDazedGain, { rate: 1.1, jitter: 0.05, pan });
        break;
      case 'stormScatter':
        this.cue('cloudScatter', EFFECTS.cloudScatterGain, { jitter: 0.05, pan, critical: true });
        break;
    }
  }

  private onGaryCue(sim: Sim, event: Extract<SimEvent, { type: 'garyCue' }>, voice: VoiceController) {
    switch (event.kind) {
      case 'notice':
        this.cue('noticePop', EFFECTS.noticeGain, { rate: 1.08, jitter: 0.05, critical: true });
        if (sim.now - this.lastNoticeAt >= GARY_VOICE.noticeGapMs) {
          this.lastNoticeAt = sim.now;
          voice.speak(sim, this.picker.pick('gary-huh', GARY_HUH), GARY_VOICE.lineGain * 0.92, PRI_LINE);
        }
        break;
      case 'obsess':
        if (sim.now - this.lastObsessAt >= EFFECTS.obsessGapMs) {
          this.playObsessCue(sim, event.hazard, voice);
          this.lastObsessAt = sim.now;
        }
        break;
      case 'dazed':
        this.cue('dazedSpin', EFFECTS.dazedGain, { rate: 1.05, jitter: 0.06 });
        if (event.fast) {
          voice.speak(sim, this.picker.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain, PRI_LINE);
        } else {
          voice.speak(sim, this.picker.pick('gary-dazed', GARY_DAZED), GARY_VOICE.gruntGain, PRI_GRUNT);
        }
        break;
      case 'hop':
        this.cue('hopPlup', EFFECTS.hopGain, { rate: 1.0, jitter: 0.08 });
        if (sim.now - this.lastHopVoiceAt >= GARY_VOICE.hopGapMs) {
          this.lastHopVoiceAt = sim.now;
          voice.speak(sim, this.picker.pick('gary-hop', GARY_HOP), GARY_VOICE.gruntGain, PRI_GRUNT);
        }
        break;
      case 'souvenir':
        this.cue('hopPlup', EFFECTS.souvenirGain, { rate: 1.22, jitter: 0.07, pan: stereoPan(sim, event.x) });
        break;
    }
  }

  private playObsessCue(sim: Sim, kind: HazardKind | undefined, voice: VoiceController) {
    if (kind === 'chasm') {
      this.cue('obsessCoin', EFFECTS.obsessGain * 0.85, { rate: 1.06, jitter: 0.03 });
      voice.speak(sim, 'garyObsessChasm', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'pond') {
      this.cue('obsessBubble', EFFECTS.obsessGain * 0.9, { rate: 1.0, jitter: 0.04 });
      voice.speak(sim, 'garyObsessPond', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'bear') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.0, jitter: 0.04 });
      voice.speak(sim, 'garyObsessBear', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'goat') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.06, jitter: 0.04 });
      voice.speak(sim, 'garyObsessGoat', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'beehive') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.12, jitter: 0.04 });
      voice.speak(sim, 'garyObsessBeehive', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'boulder') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.05, jitter: 0.04 });
      voice.speak(sim, 'garyObsessBoulder', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'snowball') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.14, jitter: 0.04 });
      voice.speak(sim, 'garyObsessSnowball', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'snowballPatch') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.18, jitter: 0.04 });
      voice.speak(sim, 'garyObsessSnowpatch', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'avalanche') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 0.94, jitter: 0.04 });
      voice.speak(sim, 'garyObsessAvalanche', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'fallingTree') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.02, jitter: 0.04 });
      voice.speak(sim, 'garyObsessTree', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'geyser') {
      this.cue('obsessBubble', EFFECTS.obsessGain * 0.9, { rate: 1.12, jitter: 0.04 });
      voice.speak(sim, 'garyObsessGeyser', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'lava') {
      this.cue('obsessBubble', EFFECTS.obsessGain * 0.9, { rate: 0.92, jitter: 0.04 });
      voice.speak(sim, 'garyObsessLava', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'chomper') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.16, jitter: 0.04 });
      voice.speak(sim, 'garyObsessChomper', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'lavaBomb') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.12, jitter: 0.04 });
      voice.speak(sim, 'garyObsessLavaBomb', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'sunPendulum') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.1, jitter: 0.04 });
      voice.speak(sim, 'garyObsessPendulum', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'solarPrism') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.24, jitter: 0.04 });
      voice.speak(sim, 'garyObsessPrism', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'quicksand') {
      this.cue('obsessBubble', EFFECTS.obsessGain * 0.88, { rate: 0.86, jitter: 0.04 });
      voice.speak(sim, 'garyObsessQuicksand', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'dustDevil') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.14, jitter: 0.04 });
      voice.speak(sim, 'garyObsessDustDevil', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'storm') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.1, jitter: 0.04 });
      voice.speak(sim, 'garyObsessStorm', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'rubberStamp') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 0.96, jitter: 0.04 });
      voice.speak(sim, 'garyObsessStamp', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'soulTube') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.22, jitter: 0.04 });
      voice.speak(sim, 'garyObsessTube', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'hallMonitor') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.18, jitter: 0.04 });
      voice.speak(sim, 'garyObsessMonitor', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'starlightDome') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.32, jitter: 0.04 });
      voice.speak(sim, 'garyObsessDome', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'sunFlare') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.26, jitter: 0.04 });
      voice.speak(sim, 'garyObsessFlare', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else {
      this.cue('obsessAlert', EFFECTS.obsessGain, { rate: 1.0, jitter: 0.04 });
      voice.speak(sim, this.picker.pick('gary-ooh', GARY_OOH), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    }
  }

  private playDeathCue(sim: Sim, kind: DeathKind, x: number, voice: VoiceController) {
    const pan = stereoPan(sim, x);
    switch (kind) {
      case 'drowned':
        this.cue('drownGurgle', EFFECTS.drownDeathGain, { rate: 0.92, pan, critical: true });
        this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.4, { rate: 0.72, delay: 0.1, pan });
        voice.speak(sim, 'garyDeathDrown', GARY_VOICE.deathGain * 0.9, PRI_MAJOR, { pan });
        break;
      case 'mauled':
        this.cue('roar', EFFECTS.roarGain, { jitter: 0.05, pan, critical: true });
        this.cue(this.picker.pick('punch', PUNCH_HEAVY), EFFECTS.maulWhackGain, { rate: 0.95, delay: 0.04, pan });
        this.cue('swishHard', EFFECTS.maulSwishGain, { rate: 0.9, delay: 0.09, pan });
        voice.speak(sim, 'garyDeathFlung', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.06, pan });
        break;
      case 'spiked':
        this.cue(this.picker.pick('spike', SPIKE_HITS), EFFECTS.spikeHitGain, { jitter: 0.08, pan, critical: true });
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.spikeBoingGain, { rate: 1.08, delay: 0.04, pan });
        voice.speak(sim, 'garyDeathSpiked', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'snowballed':
        this.cue('impactSoft', EFFECTS.flattenImpactGain * 0.92, { rate: 0.88, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 1.1, { rate: 0.86, delay: 0.04, pan });
        voice.speak(sim, 'garyDeathSnowballed', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.03, pan });
        break;
      case 'flattened':
      case 'smitten':
        this.cue('impactSoft', EFFECTS.flattenImpactGain, { rate: 0.95, pan, critical: true });
        this.cue('deflate', EFFECTS.flattenDeflateGain, { rate: 1.05, delay: 0.05, pan });
        voice.speak(sim, 'garyDeathFlat', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.03, pan });
        this.pancakePopAt = sim.now + RAGDOLL.pancakeMs;
        break;
      case 'zapped':
        this.cue('zap', EFFECTS.zapDeathGain, { rate: 1.0, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 0.65, { rate: 0.85, delay: 0.18, pan });
        voice.speak(sim, 'garyDeathZapped', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'stung':
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.stungDeathGain, { rate: 1.24, jitter: 0.06, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 0.7, { rate: 1.12, delay: 0.06, pan });
        voice.speak(sim, 'garyDeathStung', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'toasted':
        this.cue('splash', EFFECTS.splashGain * 1.05, {
          rate: 1.4,
          pan,
          critical: true,
          filter: { type: 'highpass', frequency: 1000 },
        });
        this.cue('poof', EFFECTS.poofGain * 0.95, { rate: 0.9, delay: 0.05, pan });
        voice.speak(sim, 'garyDeathToasted', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'chomped':
        this.cue(this.picker.pick('punch', PUNCH_HEAVY), EFFECTS.maulWhackGain, { rate: 1.08, pan, critical: true });
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.spikeBoingGain, { rate: 1.15, delay: 0.05, pan });
        voice.speak(sim, 'garyDeathChomped', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.04, pan });
        break;
      case 'quicksunk':
        this.cue('drownGurgle', EFFECTS.drownDeathGain * 0.92, { rate: 0.78, pan, critical: true });
        this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.25, { rate: 0.68, delay: 0.08, pan });
        voice.speak(sim, 'garyDeathQuicksunk', GARY_VOICE.deathGain * 0.9, PRI_MAJOR, { pan });
        break;
      case 'scorched':
        this.cue('zap', EFFECTS.zapDeathGain * 0.95, { rate: 1.18, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 0.9, { rate: 1.05, delay: 0.06, pan });
        voice.speak(sim, 'garyDeathScorched', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'gonged':
        this.cue(this.picker.pick('spike', SPIKE_HITS), EFFECTS.spikeHitGain * 1.15, { rate: 0.62, pan, critical: true });
        this.cue('impactHeavy1', EFFECTS.flattenImpactGain * 0.95, { rate: 0.85, pan });
        this.cue(this.picker.pick('boing', BOINGS), EFFECTS.spikeBoingGain * 0.9, { rate: 0.78, delay: 0.06, pan });
        voice.speak(sim, 'garyDeathGonged', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.05, pan });
        break;
      case 'stamped':
        this.cue('impactHeavy1', EFFECTS.flattenImpactGain * 1.1, { rate: 0.8, pan, critical: true });
        this.cue('deflate', EFFECTS.flattenDeflateGain, { rate: 0.96, delay: 0.04, pan });
        voice.speak(sim, 'garyDeathStamped', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.03, pan });
        this.pancakePopAt = sim.now + RAGDOLL.pancakeMs;
        break;
      case 'flared':
        this.cue('zap', EFFECTS.zapDeathGain * 0.98, { rate: 1.24, pan, critical: true });
        this.cue('poof', EFFECTS.poofGain * 0.9, { rate: 1.12, delay: 0.05, pan });
        voice.speak(sim, 'garyDeathScorched', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'returned':
        this.cue('bloop', EFFECTS.hopGain * 1.15, { rate: 1.35, pan, critical: true });
        this.cue('deflate', EFFECTS.flattenDeflateGain * 0.95, { rate: 0.72, delay: 0.08, pan });
        this.cue('poof', EFFECTS.poofGain * 0.75, { rate: 0.65, delay: 0.34, pan });
        voice.speak(sim, 'garyDeathReturned', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'flung':
        this.cue('splat', EFFECTS.splatGain, { jitter: 0.06, pan, critical: true });
        this.cue(this.picker.pick('punch', PUNCH_HEAVY), EFFECTS.punchDeathGain, { rate: 1.06, pan });
        this.cue('bloop', EFFECTS.hopGain, { rate: 0.85, delay: 0.05, pan });
        voice.speak(sim, 'garyDeathFlung', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'splat':
      default:
        this.cue('splat', EFFECTS.splatGain, { jitter: 0.06, pan, critical: true });
        this.cue(this.picker.pick('punch', PUNCH_HEAVY), EFFECTS.punchDeathGain, { rate: 0.94, pan });
        voice.speak(sim, this.picker.pick('gary-oof', GARY_OOF), GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
    }
  }
}

function inPond(sim: Sim, x: number, y: number) {
  const reach = POWERS.boulder.radius + 12;
  return sim.level.ponds.some((p) => x >= p.x1 - 12 && x <= p.x2 + 12 && y >= p.surfaceY - reach);
}

function rockLoudness(sim: Sim, x: number) {
  return unit(1 - Math.abs(x - sim.focus.x) / EFFECTS.rockRange);
}

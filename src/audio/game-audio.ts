import { POWERS, RAGDOLL } from '../sim/config';
import type { DeathKind, GaryState } from '../sim/gary';
import { Bear, Goat, StormCloud } from '../sim/hazards';
import { LINES } from '../sim/lines';
import type { Pillar } from '../sim/powers';
import type { Sim, SimEvent } from '../sim/sim';
import { AmbientBeds } from './ambient-beds';
import { EFFECTS, GARY_VOICE, MIX, VOICE } from './config';
import { MenuAudio } from './menu-audio';
import { decodeClips, fetchSamples, fetchTracks, type Clip, type SampleFiles, type TrackFiles } from './samples';
import { Score } from './score';

export type AudioMode = 'menu' | 'climb' | 'paused';

export type FootstepSurface = 'grass' | 'wood' | 'stone' | 'ice';

export interface AudioMix {
  master: number;
  music: number;
  sfx: number;
  voice: number;
}

/** Mouse activates audio on pointerdown; touch and pen activate on pointerup. */
export function shouldUnlockAudio(event: { type: string; pointerType?: string; isTrusted?: boolean }): boolean {
  if (!event.isTrusted) return false;
  if (event.type === 'pointerdown') return event.pointerType === 'mouse';
  if (event.type === 'pointerup') return event.pointerType !== 'mouse';
  return true;
}

/** Picks the walking surface from level biome ranges and terrain ice zones. */
export function footstepSurface(sim: Sim): FootstepSurface {
  const gx = sim.gary.x;
  for (const c of sim.level.chasms) {
    if (gx >= c.x1 - 8 && gx <= c.x2 + 8 && Math.abs(sim.gary.y - c.topY) < 42) return 'wood';
  }
  for (const p of sim.powers.pillars) {
    if (Math.abs(gx - p.x) <= POWERS.earth.width * 0.65 && p.h > 8) return 'stone';
  }
  if (sim.terrain.isIceAt(gx)) return 'ice';
  return gx >= sim.level.biomes.alpineX ? 'stone' : 'grass';
}

const ROCK_BREAKS: readonly Clip[] = ['rockBreak1', 'rockBreak2', 'rockBreak3'];
const IMPACTS_HEAVY: readonly Clip[] = ['impactHeavy1', 'impactHeavy2'];
const BODY_THUDS: readonly Clip[] = ['thud1', 'thud2', 'thud3'];
const HEAD_BONKS: readonly Clip[] = ['bonk1', 'bonk2'];
const PUNCH_HEAVY: readonly Clip[] = ['punchHeavy1', 'punchHeavy2'];
const SPIKE_HITS: readonly Clip[] = ['spikeHit1', 'spikeHit2'];
const BOINGS: readonly Clip[] = ['boing1', 'boing2'];
const BUBBLES: readonly Clip[] = ['bubbleSmall', 'bubbleMed', 'bubbleLarge'];
const DENIED_CLIPS: readonly Clip[] = ['deniedKnock', 'deniedWobble'];
const STEPS_GRASS: readonly Clip[] = ['stepGrass1', 'stepGrass2', 'stepGrass3'];
const STEPS_WOOD: readonly Clip[] = ['stepWood1', 'stepWood2', 'stepWood3'];
const STEPS_STONE: readonly Clip[] = ['stepStone1', 'stepStone2', 'stepStone3'];

// Gary's custom vocal reaction pools.
const GARY_HUH: readonly Clip[] = ['garyHuh1', 'garyHuh2', 'garyOoh'];
const GARY_HOP: readonly Clip[] = ['garyHop1', 'garyHop2'];
const GARY_JUMP: readonly Clip[] = ['garyJump1', 'garyJump2'];
const GARY_WHOA: readonly Clip[] = ['garyWhoa1', 'garyWhoa2'];
const GARY_OOF: readonly Clip[] = ['garyOof1', 'garyOof2'];
const GARY_OW: readonly Clip[] = ['garyOw1', 'garyOw2'];
const GARY_THANKS: readonly Clip[] = ['garyThanks1', 'garyThanks2'];
const GARY_RESPAWN: readonly Clip[] = ['garyRespawn1', 'garyRespawn2'];

const STARTLED_LINES = new Set<string>(LINES.startled);
const AWW_LINES = new Set<string>([
  ...LINES.goneAny,
  ...LINES.bored,
  ...Object.values(LINES.gone).flatMap((pool) => pool ?? []),
]);
const FAR_LINES = new Set<string>(LINES.far);
const THANKS_LINES = new Set<string>([
  ...LINES.thanks.gust,
  ...LINES.thanks.earth,
  ...LINES.thanks.boulder,
]);
const DIVE_LINES = new Set<string>(LINES.dive);
const JUMP_LINES = new Set<string>(LINES.jump);
const SCRAMBLED_LINES = new Set<string>(LINES.scrambled);
const MIRACLE_LINES = new Set<string>(LINES.miracle);
const MIRACLE_AGAIN_LINES = new Set<string>(LINES.miracleAgain);
const WIN_LINES = new Set<string>(LINES.win);
const RESPAWN_LINES = new Set<string>([
  ...LINES.respawnAgain,
  ...Object.values(LINES.respawn).flat(),
]);

/** Voice channel priority so Gary never speaks or grunts over himself. */
type VoicePriority = 0 | 1 | 2 | 3;
const PRI_BABBLE: VoicePriority = 0;
const PRI_GRUNT: VoicePriority = 1;
const PRI_LINE: VoicePriority = 2;
const PRI_MAJOR: VoicePriority = 3;

export class GameAudio {
  readonly menu: MenuAudio;
  private mixer?: AudioMixer;
  private mode: AudioMode = 'climb';
  private mix: AudioMix = { master: MIX.defaultVolume, music: 1, sfx: 1, voice: 1 };

  constructor() {
    const samples = fetchSamples();
    const tracks = fetchTracks();
    this.menu = new MenuAudio(samples);
    this.menu.setVolume(this.mix.master * this.mix.sfx);
    const unlock = (event: Event) => {
      if (typeof AudioContext === 'undefined') return;
      if (!shouldUnlockAudio(event as Event & { pointerType?: string })) return;
      if (!this.mixer) {
        try {
          this.mixer = new AudioMixer(new AudioContext(), this.mix, samples, tracks, this.mode);
        } catch (error) {
          console.warn('Could not start game audio.', error);
        }
      }
      if (this.mode !== 'paused' && !document.hidden) this.mixer?.resume();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('pointerup', unlock, true);
    window.addEventListener('click', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.mixer?.suspend();
      else if (this.mode !== 'paused') this.mixer?.resume();
    });
  }

  setMix(mix: AudioMix) {
    this.mix = { ...mix };
    this.menu.setVolume(mix.master * mix.sfx);
    this.mixer?.setMix(mix);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    this.mixer?.update(sim, events);
  }

  /** Switches between menu music, active climb audio, and mid-climb pause (which freezes everything in place). */
  setMode(mode: AudioMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.mixer?.setMode(mode);
    if (mode === 'paused' || document.hidden) this.mixer?.suspend();
    else this.mixer?.resume();
  }
}

interface CueOptions {
  rate?: number;
  jitter?: number;
  pan?: number;
  delay?: number;
  filter?: { type: BiquadFilterType; frequency: number };
}

class AudioMixer {
  private readonly master: GainNode;
  private readonly musicBus: GainNode;
  private readonly sfxBus: GainNode;
  private readonly voiceBus: GainNode;
  private readonly beds: AmbientBeds;
  private readonly score: Score;
  private readonly loading: Promise<Map<Clip, AudioBuffer>>;
  private clips?: Map<Clip, AudioBuffer>;
  private sim?: Sim;

  private inWater = false;
  private lastSplashAt = -Infinity;
  private lastBubbleAt = -Infinity;
  private lastGaryState: GaryState = 'wander';
  private lastNoticeAt = -Infinity;
  private lastObsessAt = -Infinity;
  private lastDeniedAt = -Infinity;
  private lastHopAt = 0;
  private lastHopVoiceAt = -Infinity;
  private lastThudGruntAt = -Infinity;
  private wasPhasingBridge = false;
  private lastFootX = 0;
  private footstepDist = 0;
  private souvenirCount = 0;
  private miracleCount = 0;
  private pancakePopAt: number | null = null;
  private speech?: Sim['gary']['speech'];
  private waitingSpeech?: Sim['gary']['speech'];
  private voicePriority: VoicePriority = PRI_BABBLE;
  private suppressBabbleUntil = -Infinity;

  private readonly seenPending = new Set<string>();
  private readonly pillarPhases = new Map<number, Pillar['phase']>();
  private readonly spookedBears = new Set<number>();
  private readonly windingGoats = new Set<number>();
  private readonly dazedGoats = new Set<number>();
  private readonly scatteredStorms = new Set<number>();
  private readonly lastVariant = new Map<string, number>();
  private readonly effects = new Set<AudioBufferSourceNode>();
  private readonly voice = new Set<AudioBufferSourceNode>();

  constructor(
    private context: AudioContext,
    mix: AudioMix,
    samples: SampleFiles,
    tracks: TrackFiles,
    initialMode: AudioMode,
  ) {
    this.master = context.createGain();
    this.master.gain.value = mix.master;

    this.musicBus = context.createGain();
    this.musicBus.gain.value = mix.music;
    this.musicBus.connect(this.master);

    this.sfxBus = context.createGain();
    this.sfxBus.gain.value = mix.sfx;
    this.sfxBus.connect(this.master);

    this.voiceBus = context.createGain();
    this.voiceBus.gain.value = mix.voice;
    this.voiceBus.connect(this.master);

    // Gentle soft-limiter keeps chaotic multi-hazard moments punchy without clipping.
    if (typeof context.createDynamicsCompressor === 'function') {
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -5;
      limiter.knee.value = 10;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.12;
      this.master.connect(limiter).connect(context.destination);
    } else {
      this.master.connect(context.destination);
    }

    this.beds = new AmbientBeds(context, this.sfxBus);
    this.score = new Score(context, this.musicBus, tracks);
    this.setMode(initialMode);
    this.loading = decodeClips(context, samples);
    void this.loading.then((clips) => { this.clips = clips; });
  }

  setMode(mode: AudioMode) {
    if (mode === 'menu') {
      this.stop(this.effects);
      this.stopVoice();
      this.beds.silence();
      this.score.setTrack('menu');
    } else if (mode === 'climb') {
      this.score.setTrack('climb');
    }
  }

  resume() {
    const state: string = this.context.state;
    if (state === 'suspended' || state === 'interrupted') {
      void this.context.resume().catch(() => {
        // Retry at the next trusted gesture if the browser still blocks playback.
      });
    }
  }

  suspend() {
    if (this.context.state === 'running') void this.context.suspend().catch(() => {});
  }

  setMix(mix: AudioMix) {
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(mix.master, now, MIX.fade);
    this.musicBus.gain.setTargetAtTime(mix.music, now, MIX.fade);
    this.sfxBus.gain.setTargetAtTime(mix.sfx, now, MIX.fade);
    this.voiceBus.gain.setTargetAtTime(mix.voice, now, MIX.fade);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    if (sim !== this.sim) {
      this.resetSimState(sim);
    }
    // Events from a suspended tab shouldn't all play at once when its clock resumes.
    if (this.context.state !== 'running') return;

    let builtShrine = false;
    for (const event of events) {
      if (event.type === 'shrine') builtShrine = true;
      this.onEvent(sim, event);
    }
    if (sim.miracles > this.miracleCount && !builtShrine) {
      // Gary thanked an existing nearby shrine on the move.
      this.cue('shrineShimmer', EFFECTS.shrineShimmerGain * 0.85, { rate: 1.08 });
      this.speakGary(sim, 'garyThanks1', GARY_VOICE.lineGain * 0.9, PRI_LINE);
    }
    this.miracleCount = sim.miracles;

    this.updateGaryCues(sim);
    this.updatePowersCues(sim);
    this.updateHazardCues(sim);
    this.beds.update(sim);
    this.updateSpeech(sim);
    this.score.update(sim.gary.alive && (sim.gary.state === 'obsess' || sim.gary.panicking));
  }

  private resetSimState(sim: Sim) {
    this.stop(this.effects);
    this.stopVoice();
    this.beds.silence();
    this.sim = sim;
    this.inWater = false;
    this.lastSplashAt = -Infinity;
    this.lastBubbleAt = -Infinity;
    this.lastGaryState = sim.gary.state;
    this.lastNoticeAt = -Infinity;
    this.lastObsessAt = -Infinity;
    this.lastDeniedAt = -Infinity;
    this.lastHopAt = sim.gary.lastHopAt;
    this.lastHopVoiceAt = -Infinity;
    this.lastThudGruntAt = -Infinity;
    this.wasPhasingBridge = false;
    this.lastFootX = sim.gary.x;
    this.footstepDist = 0;
    this.souvenirCount = sim.souvenirs.length;
    this.miracleCount = sim.miracles;
    this.pancakePopAt = null;
    this.speech = undefined;
    this.waitingSpeech = undefined;
    this.suppressBabbleUntil = -Infinity;
    this.seenPending.clear();
    this.pillarPhases.clear();
    this.spookedBears.clear();
    this.windingGoats.clear();
    this.dazedGoats.clear();
    this.scatteredStorms.clear();
  }

  private onEvent(sim: Sim, event: SimEvent) {
    switch (event.type) {
      case 'gust': {
        const strength = unit(event.strength / POWERS.gust.maxStrength);
        const clip: Clip = strength < 0.36 ? 'gustLight' : strength < 0.72 ? 'gustMed' : 'gustStrong';
        this.cue(clip, mix(EFFECTS.gustGain, strength), {
          rate: mix(EFFECTS.gustRate, strength),
          jitter: 0.05,
          pan: this.pan(sim, event.x),
        });
        break;
      }
      case 'pillar': {
        const pan = this.pan(sim, event.x);
        this.cue('earthRumble', EFFECTS.earthRumbleGain, { rate: 1.02, jitter: 0.06, pan });
        this.cue(this.pick('rock', ROCK_BREAKS), EFFECTS.earthCrunchGain, { rate: 0.9, jitter: 0.07, pan });
        break;
      }
      case 'boulderLanded': {
        const pan = this.pan(sim, event.x);
        if (this.inPond(sim, event.x, event.y)) {
          // A sky rock splashing into a pond scatters the fish: big deep water splash instead of a dry rock thud.
          this.cue('splash', EFFECTS.pondRockSplashGain, { rate: 0.74, jitter: 0.05, pan });
          this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.4, { rate: 0.78, delay: 0.08, pan });
          break;
        }
        const loudness = event.god ? 1 : this.rockLoudness(sim, event.x);
        const hit = event.god ? 'impactHeavy1' : this.pick('impact', IMPACTS_HEAVY);
        this.cue(hit, EFFECTS.impactGain * loudness, { rate: event.god ? 0.96 : 1.05, jitter: 0.06, pan });
        this.cue(this.pick('rock', ROCK_BREAKS), EFFECTS.impactRockGain * loudness, { rate: 0.92, jitter: 0.08, pan });
        break;
      }
      case 'boulderSmash': {
        const [small, large] = EFFECTS.gravelRadius;
        const size = unit((event.r - small) / (large - small));
        const loudness = this.rockLoudness(sim, event.x);
        const pan = this.pan(sim, event.x);
        this.cue(this.pick('rock', ROCK_BREAKS), mix(EFFECTS.gravelGain, size) * loudness, {
          rate: mix(EFFECTS.gravelRate, size),
          jitter: 0.07,
          pan,
        });
        this.cue('debrisBurst', mix(EFFECTS.burstGain, size) * loudness, {
          rate: mix([1.12, 0.86], size),
          jitter: 0.05,
          pan,
        });
        break;
      }
      case 'death':
        this.playDeathCue(sim, event.kind, event.x);
        break;
      case 'thud': {
        const speed = unit((event.speed - RAGDOLL.thudSpeed) / Math.max(1, EFFECTS.fullThudSpeed - RAGDOLL.thudSpeed));
        const pan = this.pan(sim, event.x);
        const clip = event.head ? this.pick('bonk', HEAD_BONKS) : this.pick('thud', BODY_THUDS);
        this.cue(clip, mix(EFFECTS.thudGain, speed), {
          rate: mix(EFFECTS.thudRate, speed),
          jitter: 0.08,
          pan,
        });
        if (event.speed >= GARY_VOICE.thudMinSpeed && sim.now - this.lastThudGruntAt >= GARY_VOICE.thudGapMs) {
          this.lastThudGruntAt = sim.now;
          const grunt = event.head ? this.pick('gary-ow', GARY_OW) : this.pick('gary-oof', GARY_OOF);
          this.speakGary(sim, grunt, GARY_VOICE.gruntGain * (0.72 + speed * 0.35), PRI_GRUNT, { pan });
        }
        break;
      }
      case 'poof':
        this.cue('poof', EFFECTS.poofGain, { jitter: 0.06, pan: this.pan(sim, event.x) });
        break;
      case 'respawn':
        this.pancakePopAt = null;
        this.cue('respawnPop', EFFECTS.respawnGain, { rate: 1.04, jitter: 0.04 });
        this.cue('obsessBubble', EFFECTS.respawnGain * 0.7, { rate: 1.12, delay: 0.04 });
        this.speakGary(sim, this.pick('gary-respawn', GARY_RESPAWN), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.06 });
        break;
      case 'shrine':
        this.cue('shrineChime', EFFECTS.shrineGain, { jitter: 0.02, pan: this.pan(sim, event.x) });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain, { delay: 0.06, pan: this.pan(sim, event.x) });
        this.speakGary(sim, 'garyMiracle', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
        break;
      case 'lightning': {
        const pan = this.pan(sim, event.x);
        this.cue('thunder', EFFECTS.thunderGain, { jitter: 0.04, pan });
        this.cue('impactHeavy1', EFFECTS.lightningCrackGain, { rate: 1.32, jitter: 0.05, pan });
        if (!event.hitGary) {
          // Pillar lightning rod takes the bolt and shatters.
          this.cue('zap', EFFECTS.lightningRodZapGain, { rate: 1.15, pan });
        }
        break;
      }
      case 'denied':
        if (sim.now - this.lastDeniedAt >= EFFECTS.deniedGapMs) {
          this.lastDeniedAt = sim.now;
          this.cue(this.pick('denied', DENIED_CLIPS), EFFECTS.deniedGain, { jitter: 0.05 });
        }
        break;
      case 'win':
        this.cue('winFanfare', EFFECTS.winFanfareGain);
        this.cue('winPopper', EFFECTS.winPopperGain, { delay: 0.14 });
        this.cue('winApplause', EFFECTS.winApplauseGain, { delay: 0.35 });
        this.speakGary(sim, 'garyWin', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.08 });
        break;
      case 'goatHit': {
        const pan = this.pan(sim, event.x);
        if (event.kind === 'butt') {
          this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.goatButtGain, { rate: 1.08, jitter: 0.05, pan });
          this.cue(this.pick('boing', BOINGS), EFFECTS.goatButtGain * 0.72, { rate: 1.12, delay: 0.04, pan });
          this.speakGary(sim, this.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.04, pan });
        } else {
          this.cue(this.pick('bonk', HEAD_BONKS), EFFECTS.goatBonkGain, { rate: 0.92, jitter: 0.06, pan });
          this.cue('dazedSpin', EFFECTS.goatDazedGain, { rate: 1.15, delay: 0.06, pan });
        }
        break;
      }
      case 'beeSwarm': {
        const pan = this.pan(sim, event.x);
        if (event.kind === 'burst') {
          this.cue('swishHard', EFFECTS.beeBurstGain, { rate: 1.22, jitter: 0.06, pan });
          this.cue('obsessAlert', EFFECTS.beeBurstGain * 0.75, { rate: 1.18, delay: 0.03, pan });
          this.speakGary(sim, this.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05, pan });
        } else {
          this.cue('cloudScatter', EFFECTS.beeScatterGain, { rate: 1.12, jitter: 0.05, pan });
          this.speakGary(sim, this.pick('gary-thanks', GARY_THANKS), GARY_VOICE.lineGain * 0.9, PRI_LINE, { delay: 0.06, pan });
        }
        break;
      }
      case 'hiveKnock': {
        const pan = this.pan(sim, event.x);
        this.cue(this.pick('bonk', HEAD_BONKS), EFFECTS.hiveKnockGain, { rate: 1.1, jitter: 0.06, pan });
        this.cue('hopPlup', EFFECTS.hiveKnockGain * 0.75, { rate: 0.88, delay: 0.06, pan });
        break;
      }
    }
  }

  private playDeathCue(sim: Sim, kind: DeathKind, x: number) {
    const pan = this.pan(sim, x);
    switch (kind) {
      case 'drowned':
        this.cue('drownGurgle', EFFECTS.drownDeathGain, { rate: 0.92, pan });
        this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.4, { rate: 0.72, delay: 0.1, pan });
        this.speakGary(sim, 'garyDeathDrown', GARY_VOICE.deathGain * 0.9, PRI_MAJOR, { pan });
        break;
      case 'mauled':
        this.cue('roar', EFFECTS.roarGain, { jitter: 0.05, pan });
        this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.maulWhackGain, { rate: 0.95, delay: 0.04, pan });
        this.cue('swishHard', EFFECTS.maulSwishGain, { rate: 0.9, delay: 0.09, pan });
        this.speakGary(sim, 'garyDeathFlung', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.06, pan });
        break;
      case 'spiked':
        this.cue(this.pick('spike', SPIKE_HITS), EFFECTS.spikeHitGain, { jitter: 0.08, pan });
        this.cue(this.pick('boing', BOINGS), EFFECTS.spikeBoingGain, { rate: 1.08, delay: 0.04, pan });
        this.speakGary(sim, 'garyDeathSpiked', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'flattened':
      case 'smitten':
        this.cue('impactSoft', EFFECTS.flattenImpactGain, { rate: 0.95, pan });
        this.cue('deflate', EFFECTS.flattenDeflateGain, { rate: 1.05, delay: 0.05, pan });
        this.speakGary(sim, 'garyDeathFlat', GARY_VOICE.deathGain, PRI_MAJOR, { delay: 0.03, pan });
        this.pancakePopAt = sim.now + RAGDOLL.pancakeMs;
        break;
      case 'zapped':
        this.cue('zap', EFFECTS.zapDeathGain, { rate: 1.0, pan });
        this.cue('poof', EFFECTS.poofGain * 0.65, { rate: 0.85, delay: 0.18, pan });
        this.speakGary(sim, 'garyDeathZapped', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'stung':
        this.cue(this.pick('boing', BOINGS), EFFECTS.stungDeathGain, { rate: 1.24, jitter: 0.06, pan });
        this.cue('poof', EFFECTS.poofGain * 0.7, { rate: 1.12, delay: 0.06, pan });
        this.speakGary(sim, this.pick('gary-ow', GARY_OW), GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'flung':
        this.cue('splat', EFFECTS.splatGain, { jitter: 0.06, pan });
        this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.punchDeathGain, { rate: 1.06, pan });
        this.cue('bloop', EFFECTS.hopGain, { rate: 0.85, delay: 0.05, pan });
        this.speakGary(sim, 'garyDeathFlung', GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
      case 'splat':
      default:
        this.cue('splat', EFFECTS.splatGain, { jitter: 0.06, pan });
        this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.punchDeathGain, { rate: 0.94, pan });
        this.speakGary(sim, this.pick('gary-oof', GARY_OOF), GARY_VOICE.deathGain, PRI_MAJOR, { pan });
        break;
    }
  }

  private updateGaryCues(sim: Sim) {
    const g = sim.gary;

    // Scheduled pancake un-squash spring boing.
    if (this.pancakePopAt !== null && sim.now >= this.pancakePopAt) {
      this.pancakePopAt = null;
      if (sim.ragdoll) {
        const pan = this.pan(sim, sim.ragdoll.pelvis.x);
        this.cue('springBoing', EFFECTS.pancakeSpringGain, { rate: 1.05, jitter: 0.05, pan });
        this.speakGary(sim, 'garyOw1', GARY_VOICE.gruntGain * 0.9, PRI_GRUNT, { delay: 0.06, pan });
      }
    }

    // Souvenir pop-off (lost beanie or boot).
    if (sim.souvenirs.length > this.souvenirCount) {
      const latest = sim.souvenirs[sim.souvenirs.length - 1];
      this.cue('hopPlup', EFFECTS.souvenirGain, {
        rate: 1.22,
        jitter: 0.07,
        pan: this.pan(sim, latest.body.position.x),
      });
    }
    this.souvenirCount = sim.souvenirs.length;

    // Gary state transitions: "?" notice pop + huh?, "!" hazard-tailored obsess sting + shout, dazed spin + groan.
    if (g.alive && g.state !== this.lastGaryState) {
      if (g.state === 'notice') {
        this.cue('noticePop', EFFECTS.noticeGain, { rate: 1.08, jitter: 0.05 });
        if (sim.now - this.lastNoticeAt >= GARY_VOICE.noticeGapMs) {
          this.lastNoticeAt = sim.now;
          this.speakGary(sim, this.pick('gary-huh', GARY_HUH), GARY_VOICE.lineGain * 0.92, PRI_LINE);
        }
      } else if (g.state === 'obsess' && sim.now - this.lastObsessAt >= EFFECTS.obsessGapMs) {
        this.playObsessCue(sim, g.target?.kind);
        this.lastObsessAt = sim.now;
      } else if (g.state === 'dazed') {
        this.cue('dazedSpin', EFFECTS.dazedGain, { rate: 1.05, jitter: 0.06 });
        if (Math.hypot(g.body.velocity.x, g.body.velocity.y) > 7) {
          this.speakGary(sim, this.pick('gary-whoa', GARY_WHOA), GARY_VOICE.lineGain, PRI_LINE);
        } else {
          this.speakGary(sim, 'garyDazed', GARY_VOICE.gruntGain, PRI_GRUNT);
        }
      }
    }
    this.lastGaryState = g.state;

    // Cartoon hop over terrain bumps.
    if (g.alive && g.lastHopAt > this.lastHopAt) {
      this.cue('hopPlup', EFFECTS.hopGain, { rate: 1.0, jitter: 0.08 });
      if (sim.now - this.lastHopVoiceAt >= GARY_VOICE.hopGapMs) {
        this.lastHopVoiceAt = sim.now;
        this.speakGary(sim, this.pick('gary-hop', GARY_HOP), GARY_VOICE.gruntGain, PRI_GRUNT);
      }
    }
    this.lastHopAt = g.lastHopAt;

    // Chasm leap off the rope bridge ("Wheee!" / "Geronimo!").
    const phasingBridge = g.alive && sim.now < g.phaseBridgeUntil;
    if (phasingBridge && !this.wasPhasingBridge) {
      this.cue(this.pick('boing', BOINGS), EFFECTS.chasmJumpGain, { rate: 1.14, jitter: 0.05 });
      this.speakGary(sim, this.pick('gary-jump', GARY_JUMP), GARY_VOICE.lineGain, PRI_LINE);
    }
    this.wasPhasingBridge = phasingBridge;

    // Pond splash on entry + rising underwater bubbles while diving/drowning.
    const inWater = g.alive && g.inWater;
    if (inWater && !this.inWater && sim.now - this.lastSplashAt >= EFFECTS.splashGapMs) {
      this.cue('splash', EFFECTS.splashGain, { jitter: 0.07 });
      this.lastSplashAt = sim.now;
    }
    this.inWater = inWater;

    if (inWater && g.diving && g.drown > 0.03) {
      const gap = mix(EFFECTS.bubbleGapMs, unit(g.drown));
      if (sim.now - this.lastBubbleAt >= gap) {
        this.lastBubbleAt = sim.now;
        this.cue(this.pick('bubble', BUBBLES), EFFECTS.bubbleGain * (0.75 + g.drown * 0.45), {
          rate: 0.9 + g.drown * 0.34,
          jitter: 0.09,
        });
      }
    }

    // Soft surface-aware footsteps paced to Gary's horizontal stride.
    const walking = g.alive && !g.inWater && g.grounded(sim.now) && (g.state === 'wander' || g.state === 'obsess');
    if (walking) {
      const stepDx = Math.abs(g.x - this.lastFootX);
      if (stepDx < 40) this.footstepDist += stepDx;
      if (this.footstepDist >= EFFECTS.footstepStridePx) {
        this.footstepDist %= EFFECTS.footstepStridePx;
        const surface = footstepSurface(sim);
        const fast = g.state === 'obsess';
        const gain = EFFECTS.footstepGain * (fast ? 1.25 : 1);
        if (surface === 'ice') {
          // Existing stone sample pitched up and high-passed for a crisp icy crunch.
          this.cue(this.pick('step-ice', STEPS_STONE), gain * 0.92, {
            rate: fast ? 1.3 : 1.18,
            jitter: 0.07,
            filter: { type: 'highpass', frequency: 1800 },
          });
        } else {
          const pool = surface === 'wood' ? STEPS_WOOD : surface === 'stone' ? STEPS_STONE : STEPS_GRASS;
          this.cue(this.pick(`step-${surface}`, pool), gain, {
            rate: fast ? 1.12 : 1.0,
            jitter: 0.09,
          });
        }
      }
    } else {
      this.footstepDist = 0;
    }
    this.lastFootX = g.x;
  }

  private updatePowersCues(sim: Sim) {
    // Immediate tactile airy swish when summoning a sky rock (during the 150 ms windup).
    const activePending = new Set<string>();
    for (const p of sim.powers.pending) {
      const key = `${p.at}:${Math.round(p.x)}`;
      activePending.add(key);
      if (!this.seenPending.has(key)) {
        this.cue('swishMed', EFFECTS.summonGain, { rate: 1.14, jitter: 0.06, pan: this.pan(sim, p.x) });
      }
    }
    this.seenPending.clear();
    for (const key of activePending) this.seenPending.add(key);

    // Subtle stone crumble when a pillar starts sinking (timed out, replaced, or shattered).
    const activeIds = new Set<number>();
    for (const p of sim.powers.pillars) {
      activeIds.add(p.id);
      const prev = this.pillarPhases.get(p.id);
      if (prev && prev !== 'sink' && p.phase === 'sink') {
        this.cue(this.pick('rock', ROCK_BREAKS), EFFECTS.pillarSinkGain, {
          rate: 0.74,
          jitter: 0.06,
          pan: this.pan(sim, p.x),
        });
      }
      this.pillarPhases.set(p.id, p.phase);
    }
    for (const id of this.pillarPhases.keys()) {
      if (!activeIds.has(id)) this.pillarPhases.delete(id);
    }
  }

  private updateHazardCues(sim: Sim) {
    for (const h of sim.hazards) {
      if (h.removed) continue;
      if (h instanceof Bear) {
        const scared = h.scared(sim.now);
        if (scared && !this.spookedBears.has(h.id)) {
          this.spookedBears.add(h.id);
          const pan = this.pan(sim, h.x);
          this.cue('yelp', EFFECTS.bearSpookGain, { rate: 0.68, jitter: 0.05, pan });
          this.cue('thud1', EFFECTS.bearScurryGain, { rate: 1.15, delay: 0.14, pan });
          this.cue('thud2', EFFECTS.bearScurryGain * 0.8, { rate: 1.24, delay: 0.27, pan });
        } else if (!scared && this.spookedBears.has(h.id)) {
          this.spookedBears.delete(h.id);
        }
      } else if (h instanceof Goat) {
        const pan = this.pan(sim, h.x);
        const winding = h.state === 'windup';
        if (winding && !this.windingGoats.has(h.id)) {
          this.windingGoats.add(h.id);
          this.cue('yelp', EFFECTS.goatWindupGain, { rate: 1.38, jitter: 0.06, pan });
          this.cue('stepStone1', EFFECTS.goatWindupGain * 0.75, { rate: 1.18, delay: 0.12, pan });
          this.cue('stepStone2', EFFECTS.goatWindupGain * 0.75, { rate: 1.26, delay: 0.28, pan });
        } else if (!winding && this.windingGoats.has(h.id)) {
          this.windingGoats.delete(h.id);
        }
        const dazed = h.dazed(sim.now);
        if (dazed && !this.dazedGoats.has(h.id)) {
          this.dazedGoats.add(h.id);
          this.cue('dazedSpin', EFFECTS.goatDazedGain, { rate: 1.1, jitter: 0.05, pan });
        } else if (!dazed && this.dazedGoats.has(h.id)) {
          this.dazedGoats.delete(h.id);
        }
      } else if (h instanceof StormCloud) {
        const scattered = h.scattered(sim.now);
        if (scattered && !this.scatteredStorms.has(h.id)) {
          this.scatteredStorms.add(h.id);
          this.cue('cloudScatter', EFFECTS.cloudScatterGain, { jitter: 0.05, pan: this.pan(sim, h.x) });
        } else if (!scattered && this.scatteredStorms.has(h.id)) {
          this.scatteredStorms.delete(h.id);
        }
      }
    }
  }

  private playObsessCue(sim: Sim, kind: string | undefined) {
    if (kind === 'chasm') {
      // Bright coin glint + "Ooh, shiny!"
      this.cue('obsessCoin', EFFECTS.obsessGain * 0.85, { rate: 1.06, jitter: 0.03 });
      this.speakGary(sim, 'garyObsessChasm', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'pond') {
      // Bubbly playful perk-up + "Ooh, fishies!"
      this.cue('obsessBubble', EFFECTS.obsessGain * 0.9, { rate: 1.0, jitter: 0.04 });
      this.speakGary(sim, 'garyObsessPond', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'bear') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.0, jitter: 0.04 });
      this.speakGary(sim, 'garyObsessBear', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'goat') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.06, jitter: 0.04 });
      this.speakGary(sim, 'garyOoh', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'beehive') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.12, jitter: 0.04 });
      this.speakGary(sim, 'garyOoh', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'boulder') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.05, jitter: 0.04 });
      this.speakGary(sim, 'garyObsessBoulder', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else if (kind === 'storm') {
      this.cue('obsessAlert', EFFECTS.obsessGain * 0.85, { rate: 1.1, jitter: 0.04 });
      this.speakGary(sim, 'garyObsessStorm', GARY_VOICE.lineGain, PRI_LINE, { delay: 0.05 });
    } else {
      this.cue('obsessAlert', EFFECTS.obsessGain, { rate: 1.0, jitter: 0.04 });
    }
  }

  private inPond(sim: Sim, x: number, y: number) {
    const reach = POWERS.boulder.radius + 12;
    return sim.level.ponds.some((p) => x >= p.x1 - 12 && x <= p.x2 + 12 && y >= p.surfaceY - reach);
  }

  private rockLoudness(sim: Sim, x: number) {
    return unit(1 - Math.abs(x - sim.focus.x) / EFFECTS.rockRange);
  }

  private pan(sim: Sim, x: number) {
    const norm = (x - sim.focus.x) / MIX.stereoRange;
    return Math.max(-MIX.maxPan, Math.min(MIX.maxPan, norm * MIX.maxPan));
  }

  private pick(group: string, choices: readonly Clip[]): Clip {
    if (choices.length <= 1) return choices[0];
    const prev = this.lastVariant.get(group) ?? -1;
    let index = Math.floor(Math.random() * choices.length);
    if (index === prev) index = (index + 1) % choices.length;
    this.lastVariant.set(group, index);
    return choices[index];
  }

  private matchSpeechVoiceline(text: string): Clip | 'skip' | null {
    // Notice "?" and "!" lure shouts are already voiced by state-transition cues.
    if (text === '?' || text.startsWith('!')) return 'skip';
    // Respawn, shrine and summit victory lines are already voiced by their SimEvents.
    if (RESPAWN_LINES.has(text) || MIRACLE_LINES.has(text) || MIRACLE_AGAIN_LINES.has(text) || WIN_LINES.has(text)) {
      return 'skip';
    }
    if (STARTLED_LINES.has(text)) return 'garyStartled';
    if (AWW_LINES.has(text)) return 'garyAww';
    if (FAR_LINES.has(text)) return this.pick('gary-huh', GARY_HUH);
    if (THANKS_LINES.has(text)) return this.pick('gary-thanks', GARY_THANKS);
    if (DIVE_LINES.has(text)) return 'garyDeathDrown';
    if (JUMP_LINES.has(text)) return this.pick('gary-jump', GARY_JUMP);
    if (SCRAMBLED_LINES.has(text)) return this.pick('gary-whoa', GARY_WHOA);
    return null;
  }

  private updateSpeech(sim: Sim) {
    const speech = sim.gary.speech;
    const remaining = (speech.until - sim.now) / 1000;
    const visible = remaining > 0 && speech.text;
    // Only stop syllable babble when a speech bubble expires; never cut off a full spoken voiceline mid-word.
    if (!visible && this.voicePriority === PRI_BABBLE) this.stopVoice();
    if (!visible || this.speech === speech) return;
    const clips = this.clips;
    if (!clips) {
      this.deferSpeech(sim, speech);
      return;
    }
    this.speech = speech;
    this.playSpeech(sim, speech, remaining, clips);
  }

  private deferSpeech(sim: Sim, speech: Sim['gary']['speech']) {
    if (this.waitingSpeech === speech) return;
    this.waitingSpeech = speech;
    void this.loading.then((clips) => {
      if (this.waitingSpeech !== speech) return;
      this.waitingSpeech = undefined;
      if (this.sim !== sim || this.speech === speech || sim.gary.speech !== speech) return;
      if (this.context.state !== 'running') return;
      const remaining = (speech.until - sim.now) / 1000;
      if (remaining <= 0 || !speech.text) return;
      this.clips = clips;
      this.speech = speech;
      this.playSpeech(sim, speech, remaining, clips);
    });
  }

  private playSpeech(sim: Sim, speech: Sim['gary']['speech'], remaining: number, clips: Map<Clip, AudioBuffer>) {
    const matched = this.matchSpeechVoiceline(speech.text);
    if (matched === 'skip') return;
    if (matched) {
      this.speakGary(sim, matched, GARY_VOICE.lineGain, PRI_LINE);
      return;
    }

    // Don't start babble syllables right over a spoken Gary voiceline or grunt.
    if (sim.now < this.suppressBabbleUntil || (this.voice.size > 0 && this.voicePriority > PRI_BABBLE)) return;
    this.stopVoice();

    // Keep groups of adjacent vowels together and give each word a short break.
    const words = speech.text.match(/[a-z]+/gi) ?? [];
    const syllables = words.flatMap((word, index) => {
      const vowels = word.toLowerCase().match(/[aeiou]+/g) ?? ['u'];
      return vowels.map((group, i) => ({ vowel: group[0], wordBreak: index > 0 && i === 0 }));
    });
    if (!syllables.length) syllables.push({ vowel: 'u', wordBreak: false });

    const excited = /!!|[A-Z]{2,}/.test(speech.text) ? 1 : 0;
    const count = Math.min(VOICE.maxSyllables, syllables.length);
    const spacing = Math.max(VOICE.minSpacing, Math.min(VOICE.spacing[excited], remaining / count));
    const now = this.context.currentTime;
    let delay = 0;
    this.voicePriority = PRI_BABBLE;
    for (let i = 0; i < count; i++) {
      const { vowel, wordBreak } = syllables[i];
      if (wordBreak) delay += VOICE.wordGap;
      if (delay >= remaining) break;
      let rate = VOICE.pitch[excited] * VOICE.contour[i % VOICE.contour.length];
      rate *= 1 + (Math.random() * 2 - 1) * VOICE.jitter;
      if (i === count - 1) rate *= speech.text.endsWith('?') ? VOICE.questionLift : VOICE.finalDrop;
      const buffer = clips.get(`voice-${vowel}` as Clip);
      if (buffer) {
        this.playVoice(buffer, VOICE.gain[excited], rate, VOICE.warmthHz[excited], now + delay);
      }
      delay += spacing;
    }
  }

  /** Plays a single spoken voiceline or grunt on Gary's dedicated voice channel with priority control. */
  private speakGary(sim: Sim, name: Clip, gain: number, priority: VoicePriority, opts: CueOptions = {}) {
    if (gain <= 0) return;
    if (this.voice.size > 0 && this.voicePriority > priority) return;
    if (priority >= PRI_LINE) {
      this.suppressBabbleUntil = Math.max(this.suppressBabbleUntil, sim.now + GARY_VOICE.babbleSuppressMs);
    }
    const baseRate = opts.rate ?? 1;
    const spread = opts.jitter ?? GARY_VOICE.jitter;
    const rate = spread > 0 ? baseRate * (1 + (Math.random() * 2 - 1) * spread) : baseRate;
    const pan = opts.pan ?? 0;
    const delay = opts.delay ?? 0;
    const at = performance.now();
    const run = (clips: Map<Clip, AudioBuffer>) => {
      const buffer = clips.get(name);
      if (!buffer || sim !== this.sim || this.context.state !== 'running' || performance.now() - at > MIX.maxCueDelayMs) {
        return;
      }
      if (this.voice.size > 0 && this.voicePriority > priority) return;
      this.stopVoice();
      this.voicePriority = priority;
      this.play(buffer, gain, rate, this.context.currentTime + delay, pan, this.voice, undefined, () => {
        if (this.voice.size === 0) this.voicePriority = PRI_BABBLE;
      });
    };
    if (this.clips) run(this.clips);
    else void this.loading.then(run);
  }

  private cue(name: Clip, gain: number, opts: CueOptions = {}) {
    if (gain <= 0) return;
    const baseRate = opts.rate ?? 1;
    const spread = opts.jitter ?? 0;
    const rate = spread > 0 ? baseRate * (1 + (Math.random() * 2 - 1) * spread) : baseRate;
    const pan = opts.pan ?? 0;
    const delay = opts.delay ?? 0;
    const at = performance.now();
    const sim = this.sim;
    const play = (clips: Map<Clip, AudioBuffer>) => {
      const buffer = clips.get(name);
      if (buffer && sim === this.sim && this.context.state === 'running' && performance.now() - at <= MIX.maxCueDelayMs) {
        this.play(buffer, gain, rate, this.context.currentTime + delay, pan, this.effects, opts.filter);
      }
    };
    if (this.clips) play(this.clips);
    else void this.loading.then(play);
  }

  private play(
    buffer: AudioBuffer,
    gain: number,
    rate: number,
    when: number,
    pan: number,
    active: Set<AudioBufferSourceNode>,
    filter?: { type: BiquadFilterType; frequency: number },
    onDone?: () => void,
  ) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = this.context.createGain();
    level.gain.value = gain;
    const filterNode = filter ? this.context.createBiquadFilter() : undefined;
    if (filterNode && filter) {
      filterNode.type = filter.type;
      filterNode.frequency.value = filter.frequency;
      source.connect(filterNode).connect(level);
    } else {
      source.connect(level);
    }

    let tail: AudioNode = level;
    if (Math.abs(pan) > 0.02 && typeof this.context.createStereoPanner === 'function') {
      const panner = this.context.createStereoPanner();
      panner.pan.value = pan;
      level.connect(panner);
      tail = panner;
    }
    tail.connect(active === this.voice ? this.voiceBus : this.sfxBus);

    active.add(source);
    source.onended = () => {
      active.delete(source);
      filterNode?.disconnect();
      level.disconnect();
      if (tail !== level) tail.disconnect();
      onDone?.();
    };
    source.start(when);
  }

  private playVoice(buffer: AudioBuffer, gain: number, rate: number, warmthHz: number, when: number) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(rate * 0.97, when);
    source.playbackRate.linearRampToValueAtTime(rate, when + 0.045);

    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = warmthHz;

    const level = this.context.createGain();
    level.gain.value = gain;

    source.connect(filter).connect(level).connect(this.voiceBus);
    this.voice.add(source);
    source.onended = () => {
      this.voice.delete(source);
      filter.disconnect();
      level.disconnect();
      if (this.voice.size === 0) this.voicePriority = PRI_BABBLE;
    };
    source.start(when);
  }

  private stopVoice() {
    this.stop(this.voice);
    this.voicePriority = PRI_BABBLE;
  }

  private stop(active: Set<AudioBufferSourceNode>) {
    for (const source of active) {
      try {
        source.stop();
      } catch {
        // Already ended.
      }
    }
    active.clear();
  }
}

function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mix(range: readonly number[], progress: number) {
  return range[0] + (range[1] - range[0]) * progress;
}

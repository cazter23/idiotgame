import type { Sim, SimEvent, SummitGagKind, SunBoopStyle } from '../sim/sim';
import { AmbientBeds } from './ambient-beds';
import { MIX, SOUNDTRACK } from './config';
import { SharedAudioContext, shouldUnlockAudio } from './context';
import { footstepSurface, FootstepTracker, type FootstepSurface } from './footsteps';
import { AudioLoader } from './loader';
import { MenuAudio } from './menu-audio';
import { Score } from './score';
import { SfxController } from './sfx';
import { VoiceController } from './voice';
import { trackForLevel } from './samples';

export { footstepSurface, shouldUnlockAudio };
export type { FootstepSurface };

export type AudioMode = 'menu' | 'climb' | 'summary' | 'paused';
export type CutsceneCue = 'shutter' | 'stamp' | 'chime' | 'sweat';

export interface AudioMix {
  master: number;
  music: number;
  sfx: number;
  voice: number;
}

/**
 * Top-level audio coordinator: owns the single shared `AudioContext`, tiered lazy `AudioLoader`,
 * `MenuAudio`, and lazily-created `AudioMixer`. Public API is kept stable for `src/main.ts` and UI.
 */
export class GameAudio {
  readonly menu: MenuAudio;
  readonly sharedContext: SharedAudioContext;
  readonly loader: AudioLoader;
  private mixer?: AudioMixer;
  private mode: AudioMode = 'menu';
  private mix: AudioMix = { master: MIX.defaultVolume, music: 1, sfx: 1, voice: 1 };
  private endingMusicActive = false;

  constructor() {
    this.sharedContext = new SharedAudioContext();
    this.loader = new AudioLoader(this.sharedContext);
    this.loader.startTier1();
    this.menu = new MenuAudio(this.sharedContext, this.loader);
    this.menu.setVolume(this.mix.master * this.mix.sfx);
    this.sharedContext.onReady((ctx) => {
      const dest = this.sharedContext.output ?? ctx.destination;
      this.mixer = new AudioMixer(ctx, dest, this.mix, this.loader, this.mode);
      if (this.endingMusicActive) this.mixer.playEndingCutsceneMusic();
    });
    const unlock = (event: Event) => {
      if (typeof AudioContext === 'undefined') return;
      if (!shouldUnlockAudio(event as Event & { pointerType?: string }) || !this.sharedContext.ensure()) return;
      if (!document.hidden) void this.sharedContext.resume();
    };
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) window.addEventListener(type, unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sharedContext.suspend();
      else void this.sharedContext.resume();
    });
  }

  setMix(mix: AudioMix) {
    this.mix = { ...mix };
    this.menu.setVolume(mix.master * mix.sfx);
    this.mixer?.setMix(mix);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    this.loader.startTier2(sim.level);
    this.mixer?.update(sim, events);
  }

  /** Routes event-driven audio extras (summit Sun Boop & power finale gags) through the mixer. */
  onEvents(events: readonly SimEvent[], sim: Sim) {
    for (const event of events) {
      if (event.type === 'sunBoop') this.mixer?.sunBoop(sim, event.style, event.x, event.count);
      else if (event.type === 'summitGag') this.mixer?.summitGag(sim, event.kind, event.x);
    }
  }

  /** Positional scatter-bird wing flutter, mixed on the SFX bus so mute and SFX volume apply. */
  birdFlutter(x: number) {
    this.mixer?.birdFlutter(x);
  }

  /** Switches between menu music, active climb audio, and mid-climb pause (muting gameplay while keeping menu clicks live). */
  setMode(mode: AudioMode) {
    if (mode === 'climb') this.loader.startTier2();
    if (mode === this.mode) return;
    this.mode = mode;
    this.mixer?.setMode(mode);
    if (!document.hidden) void this.sharedContext.resume();
  }

  /** Start the warm brass/bell finale fanfare and twilight epilogue loop. */
  playEndingCutsceneMusic() {
    this.endingMusicActive = true;
    this.sharedContext.ensure();
    if (!document.hidden) void this.sharedContext.resume();
    this.mixer?.playEndingCutsceneMusic();
  }
  /** Fade out the Ending Cutscene music and return to the active soundtrack. */
  stopEndingCutsceneMusic() { this.endingMusicActive = false; this.mixer?.stopEndingCutsceneMusic(); }
  /** Trigger a synthesized Ending Cutscene scene foley cue on the SFX bus. */
  playCutsceneCue(cue: CutsceneCue) {
    this.sharedContext.ensure();
    if (!document.hidden) void this.sharedContext.resume();
    this.mixer?.playCutsceneCue(cue);
  }
}

/**
 * Coordinates the gameplay audio buses (`music`, `sfx`, `voice`), `Score`, `AmbientBeds`,
 * `SfxController`, `VoiceController`, and `FootstepTracker` on the shared `AudioContext`.
 */
export class AudioMixer {
  private readonly master: GainNode;
  private readonly musicBus: GainNode;
  private readonly sfxBus: GainNode;
  private readonly voiceBus: GainNode;
  private readonly beds: AmbientBeds;
  private readonly score: Score;
  private readonly sfx: SfxController;
  private readonly voice: VoiceController;
  private readonly footsteps = new FootstepTracker();
  private mix: AudioMix;
  private mode: AudioMode;
  private sim?: Sim;
  private levelId?: string;
  private endingPlaying = false;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    mix: AudioMix,
    loader: AudioLoader,
    initialMode: AudioMode,
  ) {
    this.mix = { ...mix };
    this.mode = initialMode;

    this.master = context.createGain();
    this.master.gain.value = initialMode === 'paused' ? 0 : mix.master;
    this.master.connect(output);
    this.musicBus = context.createGain(); this.musicBus.gain.value = mix.music; this.musicBus.connect(this.master);
    this.sfxBus = context.createGain(); this.sfxBus.gain.value = mix.sfx; this.sfxBus.connect(this.master);
    this.voiceBus = context.createGain(); this.voiceBus.gain.value = mix.voice; this.voiceBus.connect(this.master);
    this.beds = new AmbientBeds(context, this.sfxBus);
    this.score = new Score(context, this.musicBus, loader);
    this.sfx = new SfxController(context, this.sfxBus, loader);
    this.voice = new VoiceController(context, this.voiceBus, loader);
    this.applyMode(initialMode);
  }

  setMode(mode: AudioMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.applyMode(mode);
  }

  setMix(mix: AudioMix) {
    this.mix = { ...mix };
    const now = this.context.currentTime;
    const masterGain = this.mode === 'paused' ? 0 : mix.master;
    this.master.gain.setTargetAtTime(masterGain, now, MIX.fade);
    this.musicBus.gain.setTargetAtTime(mix.music, now, MIX.fade);
    this.sfxBus.gain.setTargetAtTime(mix.sfx, now, MIX.fade);
    this.voiceBus.gain.setTargetAtTime(mix.voice, now, MIX.fade);
  }

  birdFlutter(x: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    this.sfx.birdFlutter(x);
  }

  /** Play a summit Sun Boop celebration layer on the SFX bus. */
  sunBoop(sim: Sim, style: SunBoopStyle, x?: number, count?: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    if (sim !== this.sim) this.resetSimState(sim);
    this.sfx.sunBoop(style, x, count);
  }

  /** Play a power-specific summit finale gag cue on the SFX bus. */
  summitGag(sim: Sim, kind: SummitGagKind, x?: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    if (sim !== this.sim) this.resetSimState(sim);
    this.sfx.summitGag(kind, x);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    if (sim !== this.sim) {
      this.resetSimState(sim);
    }
    // Events from a paused modal or suspended tab shouldn't all play at once when resuming.
    if (this.mode === 'paused' || this.context.state !== 'running') return;

    for (const event of events) {
      this.sfx.onEvent(sim, event, this.voice);
      if (event.type === 'win') this.score.setTrack(null, SOUNDTRACK.summitFadeOut);
    }
    this.sfx.update(sim, this.voice);
    this.footsteps.update(sim, this.sfx);
    this.voice.update(sim);
    this.beds.update(sim);
    this.score.update(sim.gary.alive && (sim.gary.state === 'obsess' || sim.gary.panicking));
  }

  private applyMode(mode: AudioMode) {
    const now = this.context.currentTime;
    if (mode === 'paused') {
      // Mute gameplay buses cleanly while leaving the shared AudioContext running for MenuAudio foley.
      this.master.gain.setTargetAtTime(0, now, MIX.fade);
      this.beds.silence();
      return;
    }
    this.master.gain.setTargetAtTime(this.mix.master, now, MIX.fade);
    if (mode === 'menu' || mode === 'summary') {
      if (mode === 'menu') this.sfx.stop();
      this.voice.stop(); this.beds.silence();
      if (!this.endingPlaying) this.score.setTrack(mode);
    } else {
      if (!this.endingPlaying) this.score.setTrack(trackForLevel(this.sim?.level ?? this.levelId));
    }
  }

  /** Crossfade to the Ending Cutscene Lyria soundtrack (Sun-Porch Credits Waltz). */
  playEndingCutsceneMusic() {
    if (this.endingPlaying) return;
    this.endingPlaying = true;
    this.beds.silence();
    this.sfx.stop();
    this.score.setTrack('ending', 0.45);
  }

  /** Fade out Ending Cutscene music cleanly and restore the active soundtrack. */
  stopEndingCutsceneMusic() {
    if (!this.endingPlaying) return;
    this.endingPlaying = false;
    if (this.mode !== 'paused') this.score.setTrack(this.mode === 'climb' ? trackForLevel(this.sim?.level ?? this.levelId) : this.mode);
  }

  /** Synthesize scene foley cues for the Ending Cutscene on the SFX bus. */
  playCutsceneCue(cue: CutsceneCue) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    const t = this.context.currentTime;
    if (cue === 'shutter') {
      this.noise(this.sfxBus, t, 0.045, 2100, 0.14);
      this.tone(this.sfxBus, 920, 380, t, 0.055, 'triangle', 0.12);
      this.tone(this.sfxBus, 640, 260, t + 0.045, 0.05, 'sine', 0.09);
    } else if (cue === 'stamp') {
      this.tone(this.sfxBus, 165, 48, t, 0.22, 'sine', 0.34);
      this.noise(this.sfxBus, t, 0.09, 950, 0.16);
      [72, 76, 79, 84].forEach((m, i) => this.bell(this.sfxBus, m, t + 0.06 + i * 0.055, 0.72, 0.095));
    } else if (cue === 'chime') {
      [79, 83, 86, 91].forEach((m, i) => this.bell(this.sfxBus, m, t + i * 0.09, 0.95, 0.08));
    } else if (cue === 'sweat') {
      this.tone(this.sfxBus, 330, 620, t, 0.11, 'sine', 0.15);
      this.tone(this.sfxBus, 620, 440, t + 0.11, 0.12, 'sine', 0.11);
      this.tone(this.sfxBus, 880, 1340, t + 0.21, 0.09, 'triangle', 0.085);
    }
  }

  private routeFiltered(src: AudioScheduledSourceNode, dest: AudioNode, env: GainNode, t: number, fType?: BiquadFilterType, freq?: number) {
    if (fType && freq && typeof this.context.createBiquadFilter === 'function') {
      const f = this.context.createBiquadFilter();
      f.type = fType; f.frequency.setValueAtTime(freq, t);
      src.connect(f).connect(env).connect(dest);
      src.onended = () => { f.disconnect(); env.disconnect(); };
    } else { src.connect(env).connect(dest); src.onended = () => env.disconnect(); }
  }

  private tone(dest: AudioNode, f0: number, f1: number, t: number, dur: number, type: OscillatorType, peak: number, lp?: number) {
    const osc = this.context.createOscillator(), env = this.context.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f0, t);
    if (f1 > 0 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + (lp ? Math.min(0.28, dur * 0.25) : 0.01));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.routeFiltered(osc, dest, env, t, lp ? 'lowpass' : undefined, lp);
    osc.start(t); osc.stop(t + dur + 0.04);
  }

  private bell(dest: AudioNode, midi: number, t: number, dur: number, peak: number) {
    const hz = midiToHz(midi);
    this.tone(dest, hz, 0, t, dur, 'sine', peak);
    this.tone(dest, hz * 2, 0, t, dur * 0.72, 'triangle', peak * 0.24);
  }

  private noise(dest: AudioNode, t: number, dur: number, freqHz: number, peak: number) {
    if (typeof this.context.createBuffer !== 'function') return;
    const rate = this.context.sampleRate || 44100, frames = Math.max(128, Math.floor(rate * dur));
    const buf = this.context.createBuffer(1, frames, rate), ch = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = this.context.createBufferSource(), env = this.context.createGain();
    src.buffer = buf; env.gain.setValueAtTime(peak, t); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.routeFiltered(src, dest, env, t, 'bandpass', freqHz);
    src.start(t); src.stop(t + dur + 0.02);
  }

  private resetSimState(sim: Sim) {
    this.sim = sim; this.levelId = sim.level.id; this.beds.silence(); this.sfx.reset(sim); this.voice.reset(sim); this.footsteps.reset(sim.gary.x);
    if (this.mode === 'climb' && !this.endingPlaying) this.score.setTrack(trackForLevel(sim.level));
  }
}

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

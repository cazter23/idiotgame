import { storySound, storySounds, type StorySound } from './story-audio';
import type { CutsceneCue } from '../ending-timeline';
import type { FilmMusicSpec } from '../cinematics/types';
import type { Sim, SimEvent, SummitGagKind, SunBoopStyle } from '../sim/sim';
import { AmbientBeds } from './ambient-beds';
import { MIX, SOUNDTRACK } from './config';
import { SharedAudioContext, shouldUnlockAudio } from './context';
import { footstepSurface, playFootstep, type FootstepSurface } from './footsteps';
import { AudioLoader } from './loader';
import { MenuAudio } from './menu-audio';
import { PromotionAudio, type PromotionAudioCue } from './promotion';
import { Score } from './score';
import { SfxController } from './sfx';
import { VoiceController } from './voice';
import { trackForLevel, type MusicTrack } from './samples';

export { footstepSurface, shouldUnlockAudio };
export type { FootstepSurface };

export type AudioMode = 'menu' | 'editor' | 'climb' | 'summary' | 'paused';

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
  private endingOffset: FilmMusicSpec | number | null | undefined;
  private pendingSim?: Sim;

  constructor() {
    this.sharedContext = new SharedAudioContext();
    this.loader = new AudioLoader(this.sharedContext);
    this.loader.startTier1();
    this.menu = new MenuAudio(this.sharedContext, this.loader);
    this.menu.setVolume(this.mix.master * this.mix.sfx);
    this.sharedContext.onReady((ctx) => {
      const dest = this.sharedContext.output ?? ctx.destination;
      this.mixer = new AudioMixer(ctx, dest, this.mix, this.loader, this.mode, this.pendingSim);
      if (this.endingOffset !== undefined) this.mixer.playEndingCutsceneMusic(this.endingOffset);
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

  footstep(sim: Sim, x: number) {
    this.mixer?.footstep(sim, x);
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

  /** Sync active level before switching to 'climb' so stale mountain tracks never play. */
  prepareLevel(sim: Sim) { this.pendingSim = sim; this.mixer?.prepareLevel(sim); }
  /** Decode a soundtrack during scene prep so its opening lands cleanly on the cut. */
  prepareTrack(track: MusicTrack) { this.sharedContext.ensure(); return this.loader.loadTrack(track); }
  prepareEnding() { return this.prepareTrack('ending'); }

  /** Seek a film score, switch cutscene beds, or leave only dialogue and effects for silence beats. */
  playEndingCutsceneMusic(spec: FilmMusicSpec | number | null = 0) {
    this.loader.prioritize(['garyOoh', 'garyHuh1', 'garyThanks1', 'noticePop']);
    this.endingOffset = spec;
    this.sharedContext.ensure();
    if (!document.hidden) void this.sharedContext.resume();
    this.mixer?.playEndingCutsceneMusic(spec);
  }
  /** Fade out the Ending Cutscene music and return to the active soundtrack. */
  stopEndingCutsceneMusic() { this.endingOffset = undefined; this.mixer?.stopEndingCutsceneMusic(); }
  /** Trigger a synthesized Ending Cutscene scene foley cue on the SFX bus. */
  playCutsceneCue(cue: CutsceneCue) {
    this.sharedContext.ensure();
    if (!document.hidden) void this.sharedContext.resume();
    this.mixer?.playCutsceneCue(cue);
  }
  playPromotionCue(cue: PromotionAudioCue) {
    this.sharedContext.ensure();
    if (!document.hidden) void this.sharedContext.resume();
    this.mixer?.playPromotionCue(cue);
  }
  duckForPromotion(active: boolean) { this.mixer?.duckForPromotion(active); }
  cancelPromotionAudio() { this.mixer?.cancelPromotionAudio(); }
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
  private readonly promotion: PromotionAudio;
  private mix: AudioMix;
  private mode: AudioMode;
  private sim?: Sim;
  private levelId?: string;
  private endingPlaying = false;
  private noiseBuffer?: AudioBuffer;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    mix: AudioMix,
    loader: AudioLoader,
    initialMode: AudioMode,
    initialSim?: Sim,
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
    this.promotion = new PromotionAudio(context, this.sfxBus, this.musicBus);
    if (initialSim) { this.sim = initialSim; this.levelId = initialSim.level.id; }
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
    this.promotion.syncMusicVolume(mix.music);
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
    if (sim !== this.sim) this.prepareLevel(sim);
    this.sfx.sunBoop(style, x, count);
  }

  footstep(sim: Sim, x: number) {
    if (this.mode === 'climb' && this.context.state === 'running') playFootstep(sim, this.sfx, x);
  }

  /** Play a power-specific summit finale gag cue on the SFX bus. */
  summitGag(sim: Sim, kind: SummitGagKind, x?: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    if (sim !== this.sim) this.prepareLevel(sim);
    this.sfx.summitGag(kind, x);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    if (sim !== this.sim) this.prepareLevel(sim);
    // Events from a paused modal or suspended tab shouldn't all play at once when resuming.
    if (this.mode === 'paused' || this.context.state !== 'running') return;

    for (const event of events) {
      this.sfx.onEvent(sim, event, this.voice);
      if (event.type === 'win') this.score.setTrack(null, SOUNDTRACK.summitFadeOut);
    }
    this.sfx.update(sim, this.voice);
    this.voice.update(sim);
    this.beds.update(sim);
    this.score.update(sim.gary.alive && (sim.gary.state === 'obsess' || sim.gary.panicking));
  }

  private applyMode(mode: AudioMode) {
    const now = this.context.currentTime;
    if (mode === 'paused') {
      // Mute gameplay buses cleanly while leaving the shared AudioContext running for MenuAudio foley.
      this.master.gain.setTargetAtTime(0, now, MIX.fade);
      this.beds.setActive(false);
      return;
    }
    this.master.gain.setTargetAtTime(this.mix.master, now, MIX.fade);
    if (mode === 'menu' || mode === 'summary' || mode === 'editor') {
      if (mode === 'menu' || mode === 'editor') this.sfx.stop();
      this.voice.stop(); this.beds.setActive(false);
      if (!this.endingPlaying) this.score.setTrack(mode);
    } else {
      if (!this.endingPlaying) { this.beds.setActive(true); this.score.setTrack(trackForLevel(this.sim?.level ?? this.levelId)); }
    }
  }

  playEndingCutsceneMusic(spec: FilmMusicSpec | number | null = 0) {
    this.endingPlaying = true; this.beds.setActive(false); this.sfx.stop(); this.voice.stop(); this.score.seekFilm(spec);
  }
  stopEndingCutsceneMusic() {
    if (!this.endingPlaying) return;
    this.endingPlaying = false; this.voice.stop(); if (this.mode === 'climb') this.beds.setActive(true);
    if (this.mode !== 'paused') this.score.setTrack(this.mode === 'climb' ? trackForLevel(this.sim?.level ?? this.levelId) : this.mode);
  }

  /** Synthesize scene foley cues for the Ending Cutscene on the SFX bus. */
  playCutsceneCue(cue: CutsceneCue) {
    if ((this.mode === 'paused' && !this.endingPlaying) || this.context.state !== 'running') return;
    const t = this.context.currentTime;
    if (cue === 'birds' || cue === 'printer' || cue === 'tube' || cue === 'scribble' || storySounds.some(s => s === cue)) {
      storySound(cue as StorySound, (d,a,b,l,g) => this.tone(this.sfxBus,a,b,t+d,l,'triangle',g), (d,l,h,g) => this.noise(this.sfxBus,t+d,l,h,g));
    } else if (cue === 'notice') {
      this.sfx.cue('noticePop', 0.32, { critical: true });
      this.voice.filmLine('garyHuh1');
    } else if (cue === 'wow' || cue === 'huh' || cue === 'thanks') {
      this.voice.filmLine(cue === 'wow' ? 'garyOoh' : cue === 'thanks' ? 'garyThanks1' : 'garyHuh1');
    } else if (cue === 'breeze') {
      for (let i = 0; i < 7; i++) this.noise(this.sfxBus, t + i * 0.13, 0.7, 490 + i * 124, 0.024);
    } else if (cue === 'thud') {
      this.tone(this.sfxBus, 146, 44, t, 0.16, 'sine', 0.3);
      this.noise(this.sfxBus, t, 0.12, 670, 0.11);
    } else if (cue === 'paper') {
      for (let i = 0; i < 5; i++) this.noise(this.sfxBus, t + i * 0.074, 0.13, 2100 + i * 280, 0.048);
    } else if (cue === 'shutter') {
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

  playPromotionCue(cue: PromotionAudioCue) {
    if (this.context.state === 'running' && this.mix.master > 0 && this.mix.sfx > 0) this.promotion.play(cue);
  }
  duckForPromotion(active: boolean) { this.promotion.duckMusic(active, this.mix.music); }
  cancelPromotionAudio() { this.promotion.cancelAll(); this.promotion.duckMusic(false, this.mix.music); }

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
    if (!this.noiseBuffer) {
      const rate = this.context.sampleRate || 44100, frames = Math.max(128, Math.floor(rate * 2)), buf = this.context.createBuffer(1, frames, rate), ch = buf.getChannelData(0);
      for (let i = 0; i < frames; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    const buf = this.noiseBuffer, src = this.context.createBufferSource(), env = this.context.createGain();
    src.buffer = buf; src.loop = true; env.gain.setValueAtTime(peak, t); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.routeFiltered(src, dest, env, t, 'bandpass', freqHz); src.start(t, Math.random() * (buf.duration || 2)); src.stop(t + dur + 0.02);
  }

  prepareLevel(sim: Sim) {
    if (sim === this.sim) return;
    this.sim = sim; this.levelId = sim.level.id; this.beds.silence(); this.sfx.reset(sim); this.voice.reset(sim);
    if (this.mode === 'climb' && !this.endingPlaying) this.score.setTrack(trackForLevel(sim.level));
  }
}

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

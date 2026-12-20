import { MenuAudio } from './menu-audio';
import { POWERS, RAGDOLL } from '../sim/config';
import { RollingBoulder } from '../sim/hazards';
import type { Sim, SimEvent } from '../sim/sim';
import { EFFECTS, MIX, VOICE, WHISTLE } from './config';
import { addAudioControls } from './controls';
import { decodeSamples, fetchSamples, fetchTracks, type Clip, type TrackFiles } from './samples';
import { Score } from './score';

export type AudioMode = 'menu' | 'climb' | 'paused';

export class GameAudio {
  readonly menu = new MenuAudio();
  private mixer?: AudioMixer;
  private mode: AudioMode = 'climb';

  constructor(container: HTMLElement) {
    const samples = fetchSamples();
    const tracks = fetchTracks();
    let volume: number = MIX.defaultVolume;
    const unlock = (event: Event) => {
      if (!event.isTrusted || typeof AudioContext === 'undefined') return;
      if (event instanceof PointerEvent) {
        // Mouse activation occurs on pointerdown. Touch and pen activate on pointerup.
        if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
        if (event.type === 'pointerup' && event.pointerType !== 'mouse') return;
      }
      if (!this.mixer) {
        try {
          this.mixer = new AudioMixer(new AudioContext(), volume, samples, tracks, this.mode);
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

    addAudioControls(container, (gain) => {
      volume = gain;
      this.menu.setVolume(gain);
      this.mixer?.setVolume(gain);
    });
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

class AudioMixer {
  private readonly master: GainNode;
  private readonly whistle: OscillatorNode;
  private readonly whistleLevel: GainNode;
  private readonly score: Score;
  private readonly loading: Promise<Map<Clip, AudioBuffer>>;
  private clips?: Map<Clip, AudioBuffer>;
  private sim?: Sim;
  private inWater = false;
  private lastSplashAt = -Infinity;
  private wasObsessed = false;
  private lastObsessAt = -Infinity;
  private speech?: Sim['gary']['speech'];
  private readonly effects = new Set<AudioBufferSourceNode>();
  private readonly voice = new Set<AudioBufferSourceNode>();

  constructor(
    private context: AudioContext,
    volume: number,
    samples: ReturnType<typeof fetchSamples>,
    tracks: TrackFiles,
    initialMode: AudioMode,
  ) {
    this.master = context.createGain();
    this.master.gain.value = volume;
    this.master.connect(context.destination);
    this.whistle = context.createOscillator();
    this.whistle.type = 'triangle';
    this.whistle.frequency.value = WHISTLE.pitch[0];
    this.whistleLevel = context.createGain();
    this.whistleLevel.gain.value = 0;
    this.whistle.connect(this.whistleLevel).connect(this.master);
    this.whistle.start();
    this.score = new Score(context, this.master, tracks);
    this.setMode(initialMode);
    this.loading = decodeSamples(context, samples);
    void this.loading.then((clips) => { this.clips = clips; });
  }

  setMode(mode: AudioMode) {
    if (mode === 'menu') {
      this.stop(this.effects);
      this.stop(this.voice);
      this.whistleLevel.gain.setTargetAtTime(0, this.context.currentTime, 0.01);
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

  setVolume(gain: number) {
    this.master.gain.setTargetAtTime(gain, this.context.currentTime, MIX.fade);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    if (sim !== this.sim) {
      this.stop(this.effects);
      this.stop(this.voice);
      this.sim = sim;
      this.inWater = false;
      this.lastSplashAt = -Infinity;
      this.wasObsessed = false;
      this.lastObsessAt = -Infinity;
      this.speech = undefined;
    }
    // Events from a suspended tab shouldn't all play at once when its clock resumes.
    if (this.context.state !== 'running') return;
    for (const event of events) this.onEvent(sim, event);

    const inWater = sim.gary.alive && sim.gary.inWater;
    if (inWater && !this.inWater && sim.now - this.lastSplashAt >= EFFECTS.splashGapMs) {
      this.cue('splash', EFFECTS.splashGain);
      this.lastSplashAt = sim.now;
    }
    this.inWater = inWater;

    const obsessed = sim.gary.alive && sim.gary.state === 'obsess';
    if (obsessed && !this.wasObsessed && sim.now - this.lastObsessAt >= EFFECTS.obsessGapMs) {
      this.playObsessCue();
      this.lastObsessAt = sim.now;
    }
    this.wasObsessed = obsessed;

    this.updateWhistle(sim);
    this.updateSpeech(sim);
    this.score.update(obsessed);
  }

  private onEvent(sim: Sim, event: SimEvent) {
    switch (event.type) {
      case 'gust': {
        const strength = unit(event.strength / POWERS.gust.maxStrength);
        this.cue('gust', mix(EFFECTS.gustGain, strength), mix(EFFECTS.gustRate, strength));
        break;
      }
      case 'pillar':
        this.cue('earth', EFFECTS.earthGain);
        break;
      case 'boulderLanded': {
        const loudness = event.god ? 1 : this.rockLoudness(sim, event.x);
        this.cue('impact', EFFECTS.impactGain * loudness);
        break;
      }
      case 'boulderSmash': {
        const [small, large] = EFFECTS.gravelRadius;
        const size = unit((event.r - small) / (large - small));
        const gain = mix(EFFECTS.gravelGain, size) * this.rockLoudness(sim, event.x);
        this.cue('gravel', gain, mix(EFFECTS.gravelRate, size));
        break;
      }
      case 'death':
        if (event.kind === 'mauled') this.cue('roar', EFFECTS.roarGain);
        this.cue('splat', EFFECTS.splatGain);
        break;
      case 'thud': {
        const speed = unit((event.speed - RAGDOLL.thudSpeed) / Math.max(1, EFFECTS.fullThudSpeed - RAGDOLL.thudSpeed));
        this.cue(event.head ? 'bonk' : 'thud', mix(EFFECTS.thudGain, speed), mix(EFFECTS.thudRate, speed));
        break;
      }
      case 'poof':
        this.cue('poof', EFFECTS.poofGain);
        break;
      case 'shrine':
        this.cue('shrine', EFFECTS.shrineGain);
        break;
      case 'lightning':
        // No thunder sample: a sharp impact for the crack, and the earth rumble slowed down for the roll.
        this.cue('impact', EFFECTS.thunderGain[0], EFFECTS.thunderRate[0]);
        this.cue('earth', EFFECTS.thunderGain[1], EFFECTS.thunderRate[1]);
        break;
    }
  }

  private updateWhistle(sim: Sim) {
    let level = 0;
    let pitch = WHISTLE.pitch[0];
    // Give the most audible falling rock one continuous slide whistle.
    for (const rock of sim.hazards) {
      if (!(rock instanceof RollingBoulder) || rock.removed || rock.body.velocity.y < WHISTLE.minSpeed) continue;
      const distanceGain = this.rockLoudness(sim, rock.x);
      const clearance = sim.terrain.heightAt(rock.x) - rock.body.bounds.max.y;
      if (distanceGain === 0 || clearance < WHISTLE.minClearance) continue;
      // A rock from the sky slides down as it nears the ground: by height, so the whole slide plays however fast
      // they're tuned to fall. A rolling boulder bouncing down the slope whistles by how fast it's dropping.
      const fallen = rock.godMade
        ? unit(1 - clearance / POWERS.boulder.dropHeight)
        : unit((rock.body.velocity.y - WHISTLE.minSpeed) / (WHISTLE.fullSpeed - WHISTLE.minSpeed));
      const gain = distanceGain * mix(WHISTLE.gain, fallen);
      if (gain <= level) continue;
      level = gain;
      pitch = mix(WHISTLE.pitch, fallen);
    }
    const now = this.context.currentTime;
    this.whistleLevel.gain.setTargetAtTime(level, now, WHISTLE.glide);
    this.whistle.frequency.setTargetAtTime(pitch, now, WHISTLE.glide);
  }

  private rockLoudness(sim: Sim, x: number) {
    return unit(1 - Math.abs(x - sim.focus.x) / EFFECTS.rockRange);
  }

  private updateSpeech(sim: Sim) {
    const speech = sim.gary.speech;
    const remaining = (speech.until - sim.now) / 1000;
    const visible = remaining > 0 && speech.text;
    if (!visible || this.speech !== speech) this.stop(this.voice);
    if (!visible || this.speech === speech || !this.clips) return;
    this.speech = speech;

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
    for (let i = 0; i < count; i++) {
      const { vowel, wordBreak } = syllables[i];
      if (wordBreak) delay += VOICE.wordGap;
      if (delay >= remaining) break;
      let rate = VOICE.pitch[excited] * VOICE.contour[i % VOICE.contour.length];
      if (i === count - 1) rate *= speech.text.endsWith('?') ? VOICE.questionLift : VOICE.finalDrop;
      const buffer = this.clips.get(`voice-${vowel}` as Clip);
      if (buffer) this.play(buffer, VOICE.gain[excited], rate, now + delay, this.voice);
      delay += spacing;
    }
  }

  private cue(name: Clip, gain: number, rate = 1) {
    if (gain <= 0) return;
    const at = performance.now();
    const sim = this.sim;
    const play = (clips: Map<Clip, AudioBuffer>) => {
      const buffer = clips.get(name);
      if (buffer && sim === this.sim && this.context.state === 'running' && performance.now() - at <= MIX.maxCueDelayMs) {
        this.play(buffer, gain, rate, this.context.currentTime, this.effects);
      }
    };
    if (this.clips) play(this.clips);
    else void this.loading.then(play);
  }

  private play(buffer: AudioBuffer, gain: number, rate: number, when: number, active: Set<AudioBufferSourceNode>) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = this.context.createGain();
    level.gain.value = gain;
    source.connect(level).connect(this.master);
    active.add(source);
    source.onended = () => {
      active.delete(source);
      level.disconnect();
    };
    source.start(when);
  }

  /** Playful two-note rising perk-up sting (G5 -> D6, in key with the climb theme) when Gary locks onto a hazard. */
  private playObsessCue() {
    const now = this.context.currentTime;
    const hit = (freq: number, delay: number, duration: number, gain: number) => {
      const start = now + delay;
      const end = start + duration;
      const osc = this.context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.94, start);
      osc.frequency.exponentialRampToValueAtTime(freq, start + 0.018);
      const env = this.context.createGain();
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(gain, start + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(env).connect(this.master);
      osc.onended = () => env.disconnect();
      osc.start(start);
      osc.stop(end);
    };
    hit(784, 0, 0.095, EFFECTS.obsessGain * 0.85);
    hit(1174.66, 0.068, 0.16, EFFECTS.obsessGain);
  }

  private stop(active: Set<AudioBufferSourceNode>) {
    for (const source of active) source.stop();
    active.clear();
  }
}

function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mix(range: readonly number[], progress: number) {
  return range[0] + (range[1] - range[0]) * progress;
}

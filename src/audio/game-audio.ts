import { POWERS, RAGDOLL } from '../sim/config';
import type { DeathKind, GaryState } from '../sim/gary';
import { Bear, StormCloud } from '../sim/hazards';
import type { Pillar } from '../sim/powers';
import type { Sim, SimEvent } from '../sim/sim';
import { AmbientBeds } from './ambient-beds';
import { EFFECTS, MIX, VOICE } from './config';
import { addAudioControls } from './controls';
import { MenuAudio } from './menu-audio';
import { decodeClips, fetchSamples, fetchTracks, type Clip, type SampleFiles, type TrackFiles } from './samples';
import { Score } from './score';

export type AudioMode = 'menu' | 'climb' | 'paused';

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

export class GameAudio {
  readonly menu: MenuAudio;
  private mixer?: AudioMixer;
  private mode: AudioMode = 'climb';

  constructor(container: HTMLElement) {
    const samples = fetchSamples();
    const tracks = fetchTracks();
    this.menu = new MenuAudio(samples);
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

interface CueOptions {
  rate?: number;
  jitter?: number;
  pan?: number;
  delay?: number;
}

class AudioMixer {
  private readonly master: GainNode;
  private readonly beds: AmbientBeds;
  private readonly score: Score;
  private readonly loading: Promise<Map<Clip, AudioBuffer>>;
  private clips?: Map<Clip, AudioBuffer>;
  private sim?: Sim;

  private inWater = false;
  private lastSplashAt = -Infinity;
  private lastBubbleAt = -Infinity;
  private lastGaryState: GaryState = 'wander';
  private lastObsessAt = -Infinity;
  private lastDeniedAt = -Infinity;
  private lastHopAt = 0;
  private wasPhasingBridge = false;
  private lastFootX = 0;
  private footstepDist = 0;
  private souvenirCount = 0;
  private miracleCount = 0;
  private pancakePopAt: number | null = null;
  private speech?: Sim['gary']['speech'];

  private readonly seenPending = new Set<string>();
  private readonly pillarPhases = new Map<number, Pillar['phase']>();
  private readonly spookedBears = new Set<number>();
  private readonly scatteredStorms = new Set<number>();
  private readonly lastVariant = new Map<string, number>();
  private readonly effects = new Set<AudioBufferSourceNode>();
  private readonly voice = new Set<AudioBufferSourceNode>();

  constructor(
    private context: AudioContext,
    volume: number,
    samples: SampleFiles,
    tracks: TrackFiles,
    initialMode: AudioMode,
  ) {
    this.master = context.createGain();
    this.master.gain.value = volume;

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

    this.beds = new AmbientBeds(context, this.master);
    this.score = new Score(context, this.master, tracks);
    this.setMode(initialMode);
    this.loading = decodeClips(context, samples);
    void this.loading.then((clips) => { this.clips = clips; });
  }

  setMode(mode: AudioMode) {
    if (mode === 'menu') {
      this.stop(this.effects);
      this.stop(this.voice);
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

  setVolume(gain: number) {
    this.master.gain.setTargetAtTime(gain, this.context.currentTime, MIX.fade);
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
    }
    this.miracleCount = sim.miracles;

    this.updateGaryCues(sim);
    this.updatePowersCues(sim);
    this.updateHazardCues(sim);
    this.beds.update(sim);
    this.updateSpeech(sim);
    this.score.update(sim.gary.alive && sim.gary.state === 'obsess');
  }

  private resetSimState(sim: Sim) {
    this.stop(this.effects);
    this.stop(this.voice);
    this.beds.silence();
    this.sim = sim;
    this.inWater = false;
    this.lastSplashAt = -Infinity;
    this.lastBubbleAt = -Infinity;
    this.lastGaryState = sim.gary.state;
    this.lastObsessAt = -Infinity;
    this.lastDeniedAt = -Infinity;
    this.lastHopAt = sim.gary.lastHopAt;
    this.wasPhasingBridge = false;
    this.lastFootX = sim.gary.x;
    this.footstepDist = 0;
    this.souvenirCount = sim.souvenirs.length;
    this.miracleCount = sim.miracles;
    this.pancakePopAt = null;
    this.speech = undefined;
    this.seenPending.clear();
    this.pillarPhases.clear();
    this.spookedBears.clear();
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
        const clip = event.head ? this.pick('bonk', HEAD_BONKS) : this.pick('thud', BODY_THUDS);
        this.cue(clip, mix(EFFECTS.thudGain, speed), {
          rate: mix(EFFECTS.thudRate, speed),
          jitter: 0.08,
          pan: this.pan(sim, event.x),
        });
        break;
      }
      case 'poof':
        this.cue('poof', EFFECTS.poofGain, { jitter: 0.06, pan: this.pan(sim, event.x) });
        break;
      case 'respawn':
        this.pancakePopAt = null;
        this.cue('respawnPop', EFFECTS.respawnGain, { rate: 1.04, jitter: 0.04 });
        this.cue('obsessBubble', EFFECTS.respawnGain * 0.7, { rate: 1.12, delay: 0.04 });
        break;
      case 'shrine':
        this.cue('shrineChime', EFFECTS.shrineGain, { jitter: 0.02, pan: this.pan(sim, event.x) });
        this.cue('shrineShimmer', EFFECTS.shrineShimmerGain, { delay: 0.06, pan: this.pan(sim, event.x) });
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
        break;
    }
  }

  private playDeathCue(sim: Sim, kind: DeathKind, x: number) {
    const pan = this.pan(sim, x);
    switch (kind) {
      case 'drowned':
        this.cue('drownGurgle', EFFECTS.drownDeathGain, { rate: 0.92, pan });
        this.cue('bubbleLarge', EFFECTS.bubbleGain * 1.4, { rate: 0.72, delay: 0.1, pan });
        break;
      case 'mauled':
        this.cue('roar', EFFECTS.roarGain, { jitter: 0.05, pan });
        this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.maulWhackGain, { rate: 0.95, delay: 0.04, pan });
        this.cue('swishHard', EFFECTS.maulSwishGain, { rate: 0.9, delay: 0.09, pan });
        break;
      case 'spiked':
        this.cue(this.pick('spike', SPIKE_HITS), EFFECTS.spikeHitGain, { jitter: 0.08, pan });
        this.cue(this.pick('boing', BOINGS), EFFECTS.spikeBoingGain, { rate: 1.08, delay: 0.04, pan });
        break;
      case 'flattened':
      case 'smitten':
        this.cue('impactSoft', EFFECTS.flattenImpactGain, { rate: 0.95, pan });
        this.cue('deflate', EFFECTS.flattenDeflateGain, { rate: 1.05, delay: 0.05, pan });
        this.pancakePopAt = sim.now + RAGDOLL.pancakeMs;
        break;
      case 'zapped':
        this.cue('zap', EFFECTS.zapDeathGain, { rate: 1.0, pan });
        this.cue('poof', EFFECTS.poofGain * 0.65, { rate: 0.85, delay: 0.18, pan });
        break;
      case 'flung':
        this.cue('splat', EFFECTS.splatGain, { jitter: 0.06, pan });
        this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.punchDeathGain, { rate: 1.06, pan });
        this.cue('bloop', EFFECTS.hopGain, { rate: 0.85, delay: 0.05, pan });
        break;
      case 'splat':
      default:
        this.cue('splat', EFFECTS.splatGain, { jitter: 0.06, pan });
        this.cue(this.pick('punch', PUNCH_HEAVY), EFFECTS.punchDeathGain, { rate: 0.94, pan });
        break;
    }
  }

  private updateGaryCues(sim: Sim) {
    const g = sim.gary;

    // Scheduled pancake un-squash spring boing.
    if (this.pancakePopAt !== null && sim.now >= this.pancakePopAt) {
      this.pancakePopAt = null;
      if (sim.ragdoll) {
        this.cue('springBoing', EFFECTS.pancakeSpringGain, {
          rate: 1.05,
          jitter: 0.05,
          pan: this.pan(sim, sim.ragdoll.pelvis.x),
        });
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

    // Gary state transitions: "?" notice pop, "!" hazard-tailored obsess sting, dazed cartoon spin.
    if (g.alive && g.state !== this.lastGaryState) {
      if (g.state === 'notice') {
        this.cue('noticePop', EFFECTS.noticeGain, { rate: 1.08, jitter: 0.05 });
      } else if (g.state === 'obsess' && sim.now - this.lastObsessAt >= EFFECTS.obsessGapMs) {
        this.playObsessCue(g.target?.kind);
        this.lastObsessAt = sim.now;
      } else if (g.state === 'dazed') {
        this.cue('dazedSpin', EFFECTS.dazedGain, { rate: 1.05, jitter: 0.06 });
        if (Math.hypot(g.body.velocity.x, g.body.velocity.y) > 7) {
          this.cue('yelp', EFFECTS.dazedYelpGain, { rate: 1.25, jitter: 0.06 });
        }
      }
    }
    this.lastGaryState = g.state;

    // Cartoon hop over terrain bumps.
    if (g.alive && g.lastHopAt > this.lastHopAt) {
      this.cue('hopPlup', EFFECTS.hopGain, { rate: 1.0, jitter: 0.08 });
    }
    this.lastHopAt = g.lastHopAt;

    // Chasm leap off the rope bridge ("YEEHAW!!").
    const phasingBridge = g.alive && sim.now < g.phaseBridgeUntil;
    if (phasingBridge && !this.wasPhasingBridge) {
      this.cue(this.pick('boing', BOINGS), EFFECTS.chasmJumpGain, { rate: 1.14, jitter: 0.05 });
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
        const surface = this.surfaceUnderGary(sim);
        const pool = surface === 'wood' ? STEPS_WOOD : surface === 'stone' ? STEPS_STONE : STEPS_GRASS;
        const fast = g.state === 'obsess';
        this.cue(this.pick(`step-${surface}`, pool), EFFECTS.footstepGain * (fast ? 1.25 : 1), {
          rate: fast ? 1.12 : 1.0,
          jitter: 0.09,
        });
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

  private playObsessCue(kind: string | undefined) {
    if (kind === 'chasm') {
      // Bright coin glint for "SHINY!!"
      this.cue('obsessCoin', EFFECTS.obsessGain * 0.95, { rate: 1.06, jitter: 0.03 });
    } else if (kind === 'pond') {
      // Bubbly playful perk-up for "ooh... fishies!"
      this.cue('obsessBubble', EFFECTS.obsessGain * 1.05, { rate: 1.0, jitter: 0.04 });
    } else {
      // Warm acoustic marimba double-note for bear, boulder, storm
      this.cue('obsessAlert', EFFECTS.obsessGain, { rate: 1.0, jitter: 0.04 });
    }
  }

  private surfaceUnderGary(sim: Sim): 'grass' | 'wood' | 'stone' {
    const gx = sim.gary.x;
    for (const c of sim.level.chasms) {
      if (gx >= c.x1 - 8 && gx <= c.x2 + 8 && Math.abs(sim.gary.y - c.topY) < 42) return 'wood';
    }
    for (const p of sim.powers.pillars) {
      if (Math.abs(gx - p.x) <= POWERS.earth.width * 0.65 && p.h > 8) return 'stone';
    }
    if (sim.altitude >= EFFECTS.stoneAltitudeM) return 'stone';
    return 'grass';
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
      rate *= 1 + (Math.random() * 2 - 1) * VOICE.jitter;
      if (i === count - 1) rate *= speech.text.endsWith('?') ? VOICE.questionLift : VOICE.finalDrop;
      const buffer = this.clips.get(`voice-${vowel}` as Clip);
      if (buffer) {
        this.playVoice(buffer, VOICE.gain[excited], rate, VOICE.warmthHz[excited], now + delay);
      }
      delay += spacing;
    }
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
        this.play(buffer, gain, rate, this.context.currentTime + delay, pan, this.effects);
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
  ) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = this.context.createGain();
    level.gain.value = gain;

    let tail: AudioNode = level;
    if (Math.abs(pan) > 0.02 && typeof this.context.createStereoPanner === 'function') {
      const panner = this.context.createStereoPanner();
      panner.pan.value = pan;
      level.connect(panner);
      tail = panner;
    }
    source.connect(level);
    tail.connect(this.master);

    active.add(source);
    source.onended = () => {
      active.delete(source);
      level.disconnect();
      if (tail !== level) tail.disconnect();
    };
    source.start(when);
  }

  private playVoice(buffer: AudioBuffer, gain: number, rate: number, warmthHz: number, when: number) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(rate * 0.96, when);
    source.playbackRate.linearRampToValueAtTime(rate, when + 0.045);

    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = warmthHz;

    const level = this.context.createGain();
    level.gain.value = gain;

    source.connect(filter).connect(level).connect(this.master);
    this.voice.add(source);
    source.onended = () => {
      this.voice.delete(source);
      filter.disconnect();
      level.disconnect();
    };
    source.start(when);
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

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SharedAudioContext } from '../src/audio/context';
import { AudioMixer, footstepSurface, shouldUnlockAudio } from '../src/audio/game-audio';
import { AudioLoader } from '../src/audio/loader';
import { MenuAudio } from '../src/audio/menu-audio';
import { SOUNDTRACK } from '../src/audio/config';
import { Score, trimLoopBounds } from '../src/audio/score';
import { stepStyleChain, STYLE_CHAIN_MAX, STYLE_CHAIN_WINDOW_MS } from '../src/audio/sfx';
import {
  CLIP_FILES,
  CORE_GAMEPLAY_CLIPS,
  HAZARD_CLIPS,
  MENU_CLIPS,
  MUSIC_TRACKS,
  musicFile,
  SUMMIT_CLIPS,
  TIER1_CLIPS,
  type Clip,
  type MusicTrack,
} from '../src/audio/samples';
import { Bear, Beehive, Goat, StormCloud } from '../src/sim/hazards';
import { LEVELS, buildLevel, type LevelDef } from '../src/sim/level';
import { LINES } from '../src/sim/lines';
import { Sim, type SimEvent } from '../src/sim/sim';
import { run, SEED } from './helpers';

const AUDIO_DIR = join(import.meta.dirname, '../public/assets/audio');
const AUDIO_SRC_DIR = join(import.meta.dirname, '../src/audio');

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(relative(AUDIO_DIR, full).replace(/\\/g, '/'));
  }
  return out;
}

interface FakeAudioBuffer extends AudioBuffer {
  readonly clipTag: string;
}

interface PlayedCue {
  tag: string;
  gain: number;
  when: number;
  rate: number;
}

/** Minimal deterministic Web Audio mock for testing SharedAudioContext, AudioLoader, MenuAudio, and AudioMixer. */
function makeFakeAudioContext() {
  const played: PlayedCue[] = [];
  const decodedTags: string[] = [];
  const gainNodes: Array<{ gain: { value: number; target?: number } }> = [];
  const oscillators: Array<Record<string, unknown>> = [];
  const disconnectCounts = new WeakMap<object, number>();
  const stoppedNodes = new WeakSet<object>();

  function recordDisconnect(node: object) {
    disconnectCounts.set(node, (disconnectCounts.get(node) ?? 0) + 1);
  }

  function makeParam(initial = 0) {
    const param = {
      value: initial,
      target: undefined as number | undefined,
      setValueAtTime(v: number) {
        param.value = v;
      },
      linearRampToValueAtTime(v: number) {
        param.value = v;
      },
      exponentialRampToValueAtTime(v: number) {
        param.value = v;
      },
      setTargetAtTime(v: number) {
        param.value = v;
        param.target = v;
      },
      cancelScheduledValues() {},
    };
    return param;
  }

  function makeNode(extra: Record<string, unknown> = {}) {
    const node: Record<string, unknown> & { connect(dest: unknown): unknown; disconnect(): void } = {
      connect(dest: unknown) {
        return dest;
      },
      disconnect() {
        recordDisconnect(node);
      },
      ...extra,
    };
    return node;
  }

  const context = {
    state: 'running' as AudioContextState,
    currentTime: 10,
    sampleRate: 24000,
    destination: makeNode(),
    async resume() {
      context.state = 'running';
    },
    async suspend() {
      context.state = 'suspended';
    },
    createGain() {
      const gain = makeParam(1);
      const node = makeNode({ gain });
      gainNodes.push(node as unknown as { gain: { value: number; target?: number } });
      return node;
    },
    createBiquadFilter() {
      return makeNode({ type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1) });
    },
    createStereoPanner() {
      return makeNode({ pan: makeParam(0) });
    },
    createDynamicsCompressor() {
      return makeNode({
        threshold: makeParam(-5),
        knee: makeParam(10),
        ratio: makeParam(6),
        attack: makeParam(0.004),
        release: makeParam(0.12),
      });
    },
    createOscillator() {
      const osc = makeNode({ type: 'sine', frequency: makeParam(440), start() {}, stop() {}, onended: null });
      osc.stop = () => {
        stoppedNodes.add(osc);
        const ended = osc.onended as (() => void) | null;
        ended?.();
      };
      oscillators.push(osc);
      return osc;
    },
    createBuffer(_channels: number, length: number, sampleRate: number) {
      const data = new Float32Array(length);
      return {
        length,
        sampleRate,
        duration: length / sampleRate,
        numberOfChannels: 1,
        getChannelData: () => data,
      };
    },
    createBufferSource() {
      let connectedGain = 1;
      const source = {
        buffer: null as FakeAudioBuffer | null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: makeParam(1),
        onended: null as (() => void) | null,
        connect(dest: { gain?: { value: number }; connect?: (next: unknown) => unknown }) {
          if (dest?.gain) connectedGain = dest.gain.value;
          return dest;
        },
        disconnect() {},
        start(when = 0) {
          if (source.buffer?.clipTag) {
            played.push({ tag: source.buffer.clipTag, gain: connectedGain, when, rate: source.playbackRate.value });
          }
        },
        stop() {
          stoppedNodes.add(source);
          source.onended?.();
        },
      };
      return source;
    },
    async decodeAudioData(buf: ArrayBuffer) {
      const tag = new TextDecoder().decode(new Uint8Array(buf));
      decodedTags.push(tag);
      const data = new Float32Array(240);
      data.fill(0.5);
      return {
        clipTag: tag,
        length: data.length,
        sampleRate: 24000,
        duration: 10,
        numberOfChannels: 1,
        getChannelData: () => data,
      } as unknown as FakeAudioBuffer;
    },
  };

  return {
    context: context as unknown as AudioContext,
    raw: context,
    played,
    decodedTags,
    gainNodes,
    oscillators,
    disconnectCount: (node: object) => disconnectCounts.get(node) ?? 0,
    isStopped: (node: object) => stoppedNodes.has(node),
  };
}

function encodeTag(tag: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(tag);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i++) {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  }
}

test('every SFX clip in CLIP_FILES exists on disk and is non-empty', () => {
  const entries = Object.entries(CLIP_FILES) as [Clip, string][];
  assert.ok(entries.length >= 60, `expected rich SFX catalog, found only ${entries.length} clips`);
  for (const [name, relPath] of entries) {
    const full = join(AUDIO_DIR, relPath);
    const stat = statSync(full);
    assert.ok(stat.size > 1000, `clip "${name}" (${relPath}) looks empty (${stat.size} bytes)`);
  }
});

test('every registered soundtrack exists and is non-empty', () => {
  for (const track of MUSIC_TRACKS) {
    assert.ok(statSync(join(AUDIO_DIR, musicFile(track))).size > 0, track);
  }
});

test('no unused audio files are left in public/assets/audio/', () => {
  const expected = new Set<string>([...Object.values(CLIP_FILES), ...MUSIC_TRACKS.map(musicFile)]);
  const actual = listFiles(AUDIO_DIR);
  const orphans = actual.filter((file) => !expected.has(file));
  assert.deepEqual(orphans, [], `unused audio files on disk: ${orphans.join(', ')}`);
});

test('every menu clip is present in CLIP_FILES', () => {
  for (const name of MENU_CLIPS) {
    assert.ok(name in CLIP_FILES, `menu clip "${name}" is missing from CLIP_FILES`);
  }
});

test('dead punchMed clip is not registered for boot loading', () => {
  assert.equal('punchMed' in CLIP_FILES, false);
});

test('every clip in CLIP_FILES is covered by a tier or hazard bank, and Tier 1 stays lean', () => {
  const covered = new Set<Clip>([
    ...TIER1_CLIPS,
    ...CORE_GAMEPLAY_CLIPS,
    ...SUMMIT_CLIPS,
    ...Object.values(HAZARD_CLIPS).flat(),
  ]);
  const missing = (Object.keys(CLIP_FILES) as Clip[]).filter((c) => !covered.has(c));
  assert.deepEqual(missing, [], `clips missing from tiered banks: ${missing.join(', ')}`);
  for (const clip of MENU_CLIPS) {
    assert.ok(TIER1_CLIPS.includes(clip), `menu clip "${clip}" must be in TIER1_CLIPS`);
  }
  assert.ok(TIER1_CLIPS.length <= 20, `Tier 1 should stay lean at boot, got ${TIER1_CLIPS.length} clips`);
});

test('Web Audio unlock follows pointer type: mouse down, touch/pen up', () => {
  assert.equal(shouldUnlockAudio({ type: 'pointerdown', pointerType: 'mouse', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'mouse', isTrusted: true }), false);
  assert.equal(shouldUnlockAudio({ type: 'pointerdown', pointerType: 'touch', isTrusted: true }), false);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'touch', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'pointerdown', pointerType: 'pen', isTrusted: true }), false);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'pen', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'click', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'keydown', isTrusted: true }), true);
  assert.equal(shouldUnlockAudio({ type: 'pointerup', pointerType: 'touch', isTrusted: false }), false);
});

test('every registered mountain maps footsteps to grass, alpine stone, and ice surfaces', () => {
  for (const entry of LEVELS) {
    const def = entry.build();
    const isClear = (x: number) =>
      !def.ponds.some((p) => x >= p.x1 - 20 && x <= p.x2 + 20) &&
      !def.chasms.some((c) => x >= c.x1 - 20 && x <= c.x2 + 20);

    let grassX = def.start.x + 100;
    while (grassX < def.biomes.alpineX && (!isClear(grassX) || def.iceZones?.some(z => grassX >= z.x1 && grassX <= z.x2))) {
      grassX += 60;
    }
    assert.ok(grassX < def.biomes.alpineX);
    const meadow = new Sim({ level: def, startX: grassX, seed: SEED });
    assert.equal(footstepSurface(meadow), 'grass', `${entry.id}: expected grass at x=${grassX}`);

    let stoneX = def.biomes.alpineX + 200;
    while (stoneX < def.summitX && (!isClear(stoneX) || (def.iceZones ?? []).some((z) => stoneX >= z.x1 && stoneX <= z.x2))) {
      stoneX += 120;
    }
    const alpine = new Sim({ level: def, startX: stoneX, seed: SEED });
    assert.ok(alpine.gary.x >= def.biomes.alpineX);
    assert.equal(alpine.terrain.isIceAt(alpine.gary.x), false);
    assert.equal(footstepSurface(alpine), 'stone', `${entry.id}: expected stone at x=${stoneX}`);

    const firstIce = def.iceZones?.[0];
    if (firstIce) {
      let iceX = firstIce.x1 + 60;
      while (iceX < firstIce.x2 - 20 && !isClear(iceX)) iceX += 60;
      const ice = new Sim({ level: def, startX: iceX, seed: SEED });
      assert.equal(ice.terrain.isIceAt(ice.gary.x), true);
      assert.equal(footstepSurface(ice), 'ice', `${entry.id}: expected ice at x=${iceX}`);
    }
  }
});

test('tiered lazy loader fetches only Tier 1 at boot with bounded concurrency and prioritizes active mountain hazards in Tier 2', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  const fetchedClips: Clip[] = [];
  const fetchedTracks: MusicTrack[] = [];
  const idleCallbacks: Array<() => void> = [];
  let inFlight = 0;
  let peakConcurrency = 0;

  const loader = new AudioLoader(shared, {
    maxConcurrent: 4,
    idleConcurrency: 2,
    scheduleIdle: (fn) => idleCallbacks.push(fn),
    fetchClip: async (clip) => {
      fetchedClips.push(clip);
      inFlight++;
      peakConcurrency = Math.max(peakConcurrency, inFlight);
      await Promise.resolve();
      inFlight--;
      return encodeTag(clip);
    },
    fetchTrack: async (track) => {
      fetchedTracks.push(track);
      return encodeTag(`track:${track}`);
    },
  });

  // Boot / Title: Tier 1 ONLY.
  loader.startTier1();
  await flushMicrotasks(20);
  assert.equal(fetchedClips.length, TIER1_CLIPS.length, 'boot should fetch only Tier 1 clips');
  assert.equal(fetchedTracks.length, 0, 'boot should not eagerly fetch soundtrack MP3s');
  assert.ok(peakConcurrency <= 4, `concurrency should respect batch limit (peak=${peakConcurrency})`);
  assert.equal(loader.decodedCount, 0, 'raw Tier 1 bytes wait until AudioContext is created');

  // Unlocking the shared context decodes Tier 1 once.
  shared.ensure();
  await flushMicrotasks(20);
  assert.equal(loader.decodedCount, TIER1_CLIPS.length);

  // Build a stripped custom mountain with ONLY a pond (no storms, bears, goats, beehives, chasms).
  const base = buildLevel('tutorial');
  const pondOnlyLevel: LevelDef = {
    ...base,
    id: 'pond-only-test',
    bears: [],
    goats: [],
    beehives: [],
    chasms: [],
    boulderZones: [],
    storms: [],
  };

  loader.startTier2(pondOnlyLevel);
  await flushMicrotasks(240);
  assert.ok(loader.isLoaded('splash'), 'active pond hazard clip should be loaded in Tier 2');
  assert.ok(loader.isLoaded('garyObsessPond'), 'active pond voice clip should be loaded in Tier 2');
  assert.equal(loader.hasFetched('thunder'), false, 'storm clip should not be fetched on a stormless mountain');
  assert.equal(loader.hasFetched('roar'), false, 'bear clip should not be fetched on a bearless mountain');
  assert.equal(loader.hasFetched('winFanfare'), false, 'summit fanfare waits for idle background batches');
  assert.ok(idleCallbacks.length > 0, 'idle background batch should be scheduled for summit clips');

  // Flush idle batches and verify summit clips load without exceeding concurrency.
  while (idleCallbacks.length > 0) {
    idleCallbacks.shift()!();
    await flushMicrotasks(20);
  }
  assert.ok(loader.isLoaded('winFanfare'));
  assert.ok(peakConcurrency <= 4, `Tier 2 peak concurrency stayed within batch limit (peak=${peakConcurrency})`);
});

test('MenuAudio and AudioMixer share one AudioContext, decode MENU_CLIPS once, and keep menu foley live while paused', async () => {
  const fake = makeFakeAudioContext();
  let createdContexts = 0;
  const shared = new SharedAudioContext(() => {
    createdContexts++;
    return fake.context;
  });
  const fetchedTracks: MusicTrack[] = [];
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async (clip) => encodeTag(clip),
    fetchTrack: async (track) => {
      fetchedTracks.push(track);
      return encodeTag(`track:${track}`);
    },
  });
  loader.startTier1();

  const menu = new MenuAudio(shared, loader);
  menu.setVolume(0.6);

  let mixer: AudioMixer | undefined;
  shared.onReady((ctx) => {
    mixer = new AudioMixer(ctx, shared.output ?? ctx.destination, { master: 0.7, music: 1, sfx: 1, voice: 1 }, loader, 'menu');
  });

  // Clicking a menu button unlocks the single shared AudioContext and attaches AudioMixer.
  menu.play('paper');
  await flushMicrotasks(30);
  assert.equal(createdContexts, 1, 'MenuAudio and AudioMixer must share exactly one AudioContext');
  assert.ok(mixer, 'AudioMixer should attach on shared context ready');
  assert.deepEqual(fetchedTracks, ['menu'], 'menu mode should lazily fetch only music-menu.mp3');

  // Every MENU_CLIPS entry is decoded at most once across MenuAudio + AudioMixer.
  for (const clip of MENU_CLIPS) {
    const count = fake.decodedTags.filter((tag) => tag === clip).length;
    assert.equal(count, 1, `menu clip "${clip}" should be decoded exactly once, got ${count}`);
  }
  assert.ok(fake.played.some((p) => p.tag.startsWith('menu')), 'menu paper cue should have played');

  // Entering climb lazily loads climb music; pausing mutes gameplay without silencing MenuAudio.
  mixer!.setMode('climb');
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb'], 'climb mode lazily fetches music-climb.mp3');

  // Switching to Mt. Blunder lazily fetches music-blunder.mp3, and Mt. Wipeout fetches music-wipeout.mp3.
  const blunderSim = new Sim({ levelId: 'mt-blunder', seed: SEED });
  mixer!.setMode('climb');
  mixer!.update(blunderSim, []);
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder'], 'mt-blunder lazily fetches music-blunder.mp3');

  const wipeoutSim = new Sim({ levelId: 'mt-wipeout', seed: SEED });
  mixer!.update(wipeoutSim, []);
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder', 'wipeout'], 'mt-wipeout lazily fetches music-wipeout.mp3');

  const sizzleSim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
  mixer!.update(sizzleSim, []);
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder', 'wipeout', 'sizzle'], 'mt-sizzle lazily fetches music-sizzle.mp3');

  const mirageSim = new Sim({ levelId: 'mt-mirage', seed: SEED });
  mixer!.update(mirageSim, []);
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder', 'wipeout', 'sizzle', 'mirage'], 'mt-mirage lazily fetches music-mirage.mp3');

  const audacitySim = new Sim({ levelId: 'mt-audacity', seed: SEED });
  mixer!.update(audacitySim, []);
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder', 'wipeout', 'sizzle', 'mirage', 'audacity'], 'mt-audacity lazily fetches music-audacity.mp3');

  mixer!.setMode('summary');
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder', 'wipeout', 'sizzle', 'mirage', 'audacity', 'summary'], 'summary mode lazily fetches music-summary.mp3');

  mixer!.playEndingCutsceneMusic();
  await flushMicrotasks(20);
  assert.deepEqual(fetchedTracks, ['menu', 'climb', 'blunder', 'wipeout', 'sizzle', 'mirage', 'audacity', 'summary', 'ending'], 'ending cutscene lazily fetches its score');

  const playedBeforePause = fake.played.length;
  mixer!.setMode('paused');
  mixer!.setMix({ master: 0.85, music: 1, sfx: 1, voice: 1 });
  const sim = new Sim({ levelId: 'tutorial', seed: SEED });
  mixer!.update(sim, [{ type: 'gust', x: sim.gary.x, y: sim.gary.y, dx: 1, dy: 0, strength: 10 }]);
  assert.equal(fake.played.length, playedBeforePause, 'paused AudioMixer must ignore gameplay events');

  // Menu clicks still play while gameplay is paused.
  menu.play('start');
  await flushMicrotasks(20);
  assert.ok(
    fake.played.slice(playedBeforePause).some((p) => p.tag === 'menuStart'),
    'MenuAudio must stay audible on the shared AudioContext while gameplay is paused',
  );
});

test('non-critical unloaded clips gracefully no-op while prioritizing background load', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const pending = new Map<Clip, (buf: ArrayBuffer | null) => void>();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: (clip) => new Promise((resolve) => { pending.set(clip, resolve); }),
    fetchTrack: async () => null,
  });

  const mixer = new AudioMixer(fake.context, shared.output ?? fake.context.destination, { master: 1, music: 1, sfx: 1, voice: 1 }, loader, 'climb');
  const sim = new Sim({ levelId: 'tutorial', seed: SEED });

  // Fire non-critical events (thud + babble) while zero clips are decoded yet.
  mixer.update(sim, [
    { type: 'thud', x: sim.gary.x, y: sim.gary.y, speed: 12, head: false },
    { type: 'garySpeak', text: 'hello mountain', ms: 1500, cue: 'babble', x: sim.gary.x, y: sim.gary.y },
  ]);
  assert.equal(fake.played.length, 0, 'unloaded non-critical clips should gracefully no-op');
  assert.ok(loader.fetchedCount > 0, 'missing clips should be prioritized for background loading');
});

test('Sim emits explicit hazardCue, powerCue, garyCue, and garySpeak events and AudioMixer reacts without polling or text matching', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async (clip) => encodeTag(clip),
    fetchTrack: async () => null,
  });
  const mtBlunder = buildLevel('mt-blunder');
  loader.startTier1();
  loader.startTier2(mtBlunder);
  await flushMicrotasks(240);

  const mixer = new AudioMixer(fake.context, shared.output ?? fake.context.destination, { master: 1, music: 1, sfx: 1, voice: 1 }, loader, 'climb');

  // 1. Power cues: sky boulder summon + pillar sink.
  const sim = new Sim({ levelId: 'mt-blunder', startX: 400, seed: SEED });
  sim.drainEvents();
  sim.powers.dropBoulder(500);
  sim.powers.raiseEarth(520, sim.terrain.heightAt(520) - 90);
  sim.powers.sinkPillar(sim.powers.pillars[0].body);
  const powerEvents = sim.drainEvents();
  assert.ok(powerEvents.some((e) => e.type === 'powerCue' && e.kind === 'boulderSummon'));
  assert.ok(powerEvents.some((e) => e.type === 'powerCue' && e.kind === 'pillarSink'));
  mixer.update(sim, powerEvents);
  assert.ok(fake.played.some((p) => p.tag === 'swishMed'), 'boulderSummon should trigger swishMed');
  assert.ok(fake.played.some((p) => p.tag.startsWith('rockBreak')), 'pillarSink should trigger rockBreak');

  // 2. Hazard cues: bear spook, goat windup/daze, storm scatter, beehive knock.
  const bear = sim.hazardsOf(Bear)[0];
  bear.scare(sim.now, bear.x - 50);
  const goat = sim.hazardsOf(Goat)[0];
  goat.daze(sim.now, 'dizzy');
  const storm = sim.hazardsOf(StormCloud)[0];
  storm.gustAt(sim.now, storm.centre.x, storm.centre.y, 1, 0, 40);
  const hive = sim.hazardsOf(Beehive)[0];
  hive.knockDown(sim.now);
  const hazardEvents = sim.drainEvents();
  assert.ok(hazardEvents.some((e) => e.type === 'hazardCue' && e.kind === 'bearSpook'));
  assert.ok(hazardEvents.some((e) => e.type === 'hazardCue' && e.kind === 'goatDaze'));
  assert.ok(hazardEvents.some((e) => e.type === 'hazardCue' && e.kind === 'stormScatter'));
  assert.ok(hazardEvents.some((e) => e.type === 'hiveKnock'));

  fake.played.length = 0;
  mixer.update(sim, [
    ...hazardEvents,
    { type: 'hazardCue', kind: 'goatWindup', x: goat.x, y: goat.body.position.y },
  ]);
  const hazardTags = new Set(fake.played.map((p) => p.tag));
  assert.ok(hazardTags.has('yelp'), 'bearSpook / goatWindup should trigger yelp');
  assert.ok(hazardTags.has('dazedSpin'), 'goatDaze should trigger dazedSpin');
  assert.ok(hazardTags.has('cloudScatter'), 'stormScatter should trigger cloudScatter');
  assert.ok(hazardTags.has('hopPlup'), 'hiveKnock should trigger hopPlup');

  // 3. Semantic garySpeak cues work even when speech text is arbitrary (no LINES.* string matching).
  fake.played.length = 0;
  sim.gary.say('completely custom uncatalogued line', 1200, 'startled');
  const speakEvents = sim.drainEvents();
  const speakEvent = speakEvents.find((e): e is Extract<SimEvent, { type: 'garySpeak' }> => e.type === 'garySpeak');
  assert.ok(speakEvent);
  assert.equal(speakEvent.cue, 'startled');
  mixer.update(sim, speakEvents);
  assert.ok(fake.played.some((p) => p.tag.startsWith('garyStartled')), 'garySpeak cue=startled must trigger garyStartled variant without text matching');

  // 4. Unowned hazards calling g.say(g.line(LINES.dive / LINES.jump)) still emit semantic cues.
  sim.gary.say(sim.gary.line(LINES.dive), 900);
  sim.gary.say(sim.gary.line(LINES.jump), 1200);
  const poolEvents = sim.drainEvents().filter((e): e is Extract<SimEvent, { type: 'garySpeak' }> => e.type === 'garySpeak');
  assert.deepEqual(poolEvents.map((e) => e.cue), ['dive', 'jump']);

  // 5. Goat windup + Gary notice/obsess cues emit during live simulation when Gary approaches.
  const goatSim = new Sim({ levelId: 'mt-blunder', startX: mtBlunder.goats![0].x - 280, seed: SEED });
  let sawWindup = false;
  let sawObsess = false;
  const liveEvents = run(goatSim, 6, (_s, ev) => {
    if (ev.some((e) => e.type === 'hazardCue' && e.kind === 'goatWindup')) sawWindup = true;
    if (ev.some((e) => e.type === 'garyCue' && e.kind === 'obsess' && e.hazard === 'goat')) sawObsess = true;
    return sawWindup && sawObsess;
  });
  assert.ok(liveEvents.some((e) => e.type === 'hazardCue' && e.kind === 'goatWindup'));
  assert.ok(liveEvents.some((e) => e.type === 'garyCue' && e.kind === 'notice'));
  assert.ok(liveEvents.some((e) => e.type === 'garyCue' && e.kind === 'obsess' && e.hazard === 'goat'));

  // 6. Alpine crosswind gusts trigger a filtered wind swell using existing wind clips.
  fake.played.length = 0;
  mixer.update(sim, [{ type: 'windGust', dir: -1 }]);
  assert.ok(fake.played.some((p) => p.tag === 'gustMed'), 'windGust should trigger filtered gustMed swell');
});

test('combo-chain pitch escalates across rapid stylish events, caps cleanly, decays after 4 s, and resets on clock rollback', () => {
  const approx = (actual: number, expected: number) => {
    assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
  };
  let lastStyleAt = -Infinity;
  let styleChain = 0;
  const pitches: number[] = [];
  for (const now of [1000, 1500, 2000, 2500, 3000, 3500]) {
    const next = stepStyleChain(lastStyleAt, styleChain, now);
    lastStyleAt = next.lastStyleAt;
    styleChain = next.styleChain;
    pitches.push(next.pitch);
  }
  approx(pitches[0], 1);
  approx(pitches[1], 1.065);
  approx(pitches[2], 1.13);
  approx(pitches[3], 1.195);
  approx(pitches[4], 1.26);
  approx(pitches[5], 1.26);
  assert.equal(styleChain, STYLE_CHAIN_MAX);

  // A gap longer than 4 s drops the chain back to step 0.
  const decayed = stepStyleChain(lastStyleAt, styleChain, lastStyleAt + STYLE_CHAIN_WINDOW_MS + 1);
  approx(decayed.pitch, 1);
  assert.equal(decayed.styleChain, 0);

  // A sim clock rollback (restart) starts fresh immediately and never underflows the chain.
  const restarted = stepStyleChain(lastStyleAt, styleChain, 1200);
  approx(restarted.pitch, 1);
  assert.equal(restarted.styleChain, 0);
  assert.equal(restarted.lastStyleAt, 1200);
});

test('rapid stylish gameplay events escalate chime pitch through AudioMixer and reset after a restart', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async (clip) => encodeTag(clip),
    fetchTrack: async () => null,
  });
  loader.startTier1();
  loader.startTier2();
  await flushMicrotasks(240);
  assert.ok(loader.isLoaded('shrineChime'), 'shrineChime should be decoded for combo pitch checks');

  const mixer = new AudioMixer(fake.context, shared.output ?? fake.context.destination, { master: 1, music: 1, sfx: 1, voice: 1 }, loader, 'climb');
  const sim = new Sim({ levelId: 'tutorial', seed: SEED });
  const chimeRates = () => fake.played.filter((p) => p.tag === 'shrineChime').map((p) => p.rate);
  const synergyEvent: SimEvent = { type: 'synergy', kind: 'bullseye', x: sim.gary.x, y: sim.gary.y, refund: 16 };

  sim.now = 1000;
  mixer.update(sim, [synergyEvent]);
  sim.now = 1200;
  mixer.update(sim, [synergyEvent]);
  const rapid = chimeRates();
  assert.equal(rapid.length, 2);
  assert.ok(rapid[1] > rapid[0] * 1.01, `second combo chime should be noticeably higher (${rapid.join(' -> ')})`);

  // More than 4 s later the chain decays back to its base rate.
  sim.now = 6000;
  mixer.update(sim, [synergyEvent]);
  const decayed = chimeRates();
  assert.equal(decayed.length, 3);
  assert.ok(decayed[2] < rapid[1], 'decayed chime should drop back toward base pitch');

  // A clock rollback (fresh restart) also resets the chain immediately.
  sim.now = 100;
  mixer.update(sim, [synergyEvent]);
  const restarted = chimeRates();
  assert.equal(restarted.length, 4);
  assert.ok(restarted[3] < rapid[1], 'restarted run should start back at the base pitch');
  assert.ok(restarted[3] < 1.22 && restarted[3] > 1.14, `restarted chime should sit near its base 1.18 rate (got ${restarted[3]})`);

  // Tailwind is a stylish event too, with a pitched shimmer cue.
  const beforeTailwind = fake.played.length;
  sim.now = 200;
  mixer.update(sim, [{ type: 'tailwind', x: sim.gary.x, y: sim.gary.y }]);
  const tailwindCues = fake.played.slice(beforeTailwind);
  assert.ok(
    tailwindCues.some((p) => p.tag === 'shrineShimmer' && p.rate >= 1),
    'tailwind should play a pitched shimmer cue',
  );
});

test('audio modules stay decoupled from hazard polling, LINES text matching, and monolithic game-audio.ts', () => {
  const gameAudio = readFileSync(join(AUDIO_SRC_DIR, 'game-audio.ts'), 'utf8');
  const sfx = readFileSync(join(AUDIO_SRC_DIR, 'sfx.ts'), 'utf8');
  const voice = readFileSync(join(AUDIO_SRC_DIR, 'voice.ts'), 'utf8');

  assert.ok(gameAudio.split(/\r?\n/).length <= 350, 'game-audio.ts should remain a lean coordinator (<= 350 lines)');
  for (const [name, src] of [
    ['game-audio.ts', gameAudio],
    ['sfx.ts', sfx],
    ['voice.ts', voice],
  ]) {
    assert.doesNotMatch(src, /instanceof\s+(Bear|Goat|StormCloud)/, `${name} must not poll hazard classes`);
    assert.doesNotMatch(src, /from\s+['"]\.\.\/sim\/lines['"]/, `${name} must not reverse-match LINES text`);
  }
});

test('Score.seekFilm supports looping cutscene beds, timed non-looping seeks, and silence windows', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async (track) => encodeTag(`track:${track}`),
  });
  const score = new Score(fake.context, shared.output ?? fake.context.destination, loader);

  // Looping cutscene bed starts once and does not restart on repeat seekFilm for the same bed.
  score.seekFilm({ track: 'menu', loop: true });
  await flushMicrotasks(20);
  const startsAfterLoop = fake.played.filter((p) => p.tag === 'track:menu').length;
  assert.equal(startsAfterLoop, 1);

  score.seekFilm({ track: 'menu', loop: true });
  await flushMicrotasks(10);
  assert.equal(fake.played.filter((p) => p.tag === 'track:menu').length, 1);

  // Timed non-looping film track seeks cleanly on each call, and null silences cleanly.
  score.seekFilm({ track: 'ending', offset: 2, loop: false });
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:ending').length, 1);

  score.seekFilm({ track: 'ending', offset: 5, loop: false });
  await flushMicrotasks(10);
  assert.equal(fake.played.filter((p) => p.tag === 'track:ending').length, 2);

  score.seekFilm(null);
  await flushMicrotasks(10);
  assert.equal(fake.played.filter((p) => p.tag === 'track:ending').length, 2);
});

test('Score synth fallback runs for any failed climb track (not just climb) and trimLoopBounds is cached (audit 4.5)', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const failingLoader = {
    loadTrack: async () => null,
  } as unknown as AudioLoader;

  // A failed Mt. Blunder track must fall back to the synth loop, like 'climb' always has.
  const score = new Score(fake.context, shared.output ?? fake.context.destination, failingLoader);
  score.setTrack('blunder');
  await flushMicrotasks(10);
  const gainsBefore = fake.gainNodes.length;
  score.update(false);
  assert.ok(fake.gainNodes.length > gainsBefore, 'failed blunder track should drive the fallback synth (notes create gain nodes)');

  // Non-climb tracks (menu) must not trigger the synth fallback even when they fail.
  const menuScore = new Score(fake.context, shared.output ?? fake.context.destination, failingLoader);
  menuScore.setTrack('menu');
  await flushMicrotasks(10);
  const gainsBeforeMenu = fake.gainNodes.length;
  menuScore.update(false);
  assert.equal(fake.gainNodes.length, gainsBeforeMenu, 'failed menu track should stay silent, not synth');

  // trimLoopBounds caches per buffer: the second call must not rescan channel data.
  let channelReads = 0;
  const data = new Float32Array(240_000);
  data.fill(0.5, 1000, 239_000);
  const buffer = {
    length: data.length,
    sampleRate: 24_000,
    duration: data.length / 24_000,
    numberOfChannels: 1,
    getChannelData: () => {
      channelReads++;
      return data;
    },
  } as unknown as AudioBuffer;
  const first = trimLoopBounds(buffer, 0.01);
  const readsAfterFirst = channelReads;
  assert.ok(readsAfterFirst > 0, 'first trimLoopBounds call should scan the buffer');
  const second = trimLoopBounds(buffer, 0.01);
  assert.equal(channelReads, readsAfterFirst, 'second trimLoopBounds call should hit the cache without rescanning');
  assert.equal(second, first, 'cached bounds should be returned as-is');
});

test('AudioMixer.playCutsceneCue plays while paused when an ending film is playing (audit 4.7)', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async (clip) => encodeTag(clip),
    fetchTrack: async (track) => encodeTag(`track:${track}`),
  });
  const mixer = new AudioMixer(fake.context, shared.output ?? fake.context.destination, { master: 1, music: 1, sfx: 1, voice: 1 }, loader, 'climb');
  await flushMicrotasks(20);

  mixer.setMode('paused');
  const gainsAtPause = fake.gainNodes.length;
  mixer.playCutsceneCue('thud');
  assert.equal(fake.gainNodes.length, gainsAtPause, 'paused without an ending film should still mute cutscene cues');

  mixer.playEndingCutsceneMusic(null);
  await flushMicrotasks(10);
  const gainsBeforeCue = fake.gainNodes.length;
  mixer.playCutsceneCue('thud');
  assert.ok(fake.gainNodes.length > gainsBeforeCue, 'endingPlaying should let cutscene foley play even while mode is paused');
});

test('AudioMixer.prepareLevel prevents the previous mountain track from playing on climb transition', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async (track) => encodeTag(`track:${track}`),
  });
  const mixer = new AudioMixer(fake.context, shared.output ?? fake.context.destination, { master: 1, music: 1, sfx: 1, voice: 1 }, loader, 'climb');
  const firstSim = new Sim({ levelId: 'tutorial', seed: SEED });
  mixer.update(firstSim, []);
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:climb').length, 1);

  mixer.setMode('menu');
  const nextSim = new Sim({ levelId: 'mt-blunder', seed: SEED });
  mixer.prepareLevel(nextSim);
  await flushMicrotasks(10);
  // Still in menu mode — must not start climb track early.
  assert.equal(fake.played.filter((p) => p.tag === 'track:blunder').length, 0);

  mixer.setMode('climb');
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:blunder').length, 1);
  // The old mountain track must NOT have been restarted on the transition.
  assert.equal(fake.played.filter((p) => p.tag === 'track:climb').length, 1);
});

test('AudioMixer routes Field Architect editor mode across enter, playtest, pause, stop, exit, and mix controls', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async (track) => encodeTag(`track:${track}`),
  });
  const mixer = new AudioMixer(
    fake.context,
    shared.output ?? fake.context.destination,
    { master: 0.8, music: 0.7, sfx: 1, voice: 1 },
    loader,
    'menu',
  );
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:menu').length, 1);

  // Entering Field Architect switches cleanly to the dedicated editor soundtrack.
  mixer.setMode('editor');
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:editor').length, 1);

  // Volume/mute adjustments apply directly to the shared master and music buses in editor mode.
  mixer.setMix({ master: 0, music: 0.25, sfx: 1, voice: 1 });
  assert.equal(fake.gainNodes[0].gain.value, 0, 'master mute should zero the master bus in editor mode');
  assert.equal(fake.gainNodes[1].gain.value, 0.25, 'music slider should update musicBus in editor mode');
  mixer.setMix({ master: 0.8, music: 0.7, sfx: 1, voice: 1 });
  assert.equal(fake.gainNodes[0].gain.value, 0.8);

  // Entering playtest prepares the custom level track and transitions to climb mode.
  const playtestSim = new Sim({ levelId: 'mt-wipeout', seed: SEED });
  mixer.prepareLevel(playtestSim);
  mixer.setMode('climb');
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:wipeout').length, 1);

  // Pausing during playtest mutes gameplay cleanly; stopping playtest returns to editor music.
  mixer.setMode('paused');
  assert.equal(fake.gainNodes[0].gain.value, 0);
  mixer.setMode('editor');
  await flushMicrotasks(20);
  assert.equal(fake.gainNodes[0].gain.value, 0.8);
  assert.equal(fake.played.filter((p) => p.tag === 'track:editor').length, 2);

  // Exiting Field Architect returns cleanly to the menu soundtrack.
  mixer.setMode('menu');
  await flushMicrotasks(20);
  assert.equal(fake.played.filter((p) => p.tag === 'track:menu').length, 2);
});

test('MenuAudio.tone() disconnects its oscillator and gain nodes when a toy chime ends', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async () => null,
  });
  const menu = new MenuAudio(shared, loader);
  menu.setVolume(0.8);
  menu.play('chime');
  await flushMicrotasks(10);

  assert.equal(fake.oscillators.length, 3, 'chime should synthesize its three bell partials');
  for (const osc of fake.oscillators) {
    assert.ok(fake.disconnectCount(osc) > 0, 'tone oscillator should disconnect on ended');
  }
  const disconnectedGains = fake.gainNodes.filter((gain) => fake.disconnectCount(gain) > 0);
  assert.equal(disconnectedGains.length, fake.oscillators.length, 'each tone gain should disconnect on ended');
});

test('AudioLoader evicts failed soundtrack fetches (null or rejection) so later loadTrack can retry', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  let attempts = 0;
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async (track) => {
      attempts++;
      if (attempts === 1) return null;
      if (attempts === 2) throw new Error('network offline');
      return encodeTag(`track:${track}`);
    },
  });

  assert.equal(await loader.loadTrack('climb'), null);
  assert.equal(await loader.loadTrack('climb'), null);
  const buffer = await loader.loadTrack('climb');
  assert.ok(buffer, 'third attempt should succeed after failures were evicted');
  assert.equal(attempts, 3);
});

test('Score retries a failed soundtrack after cooldown, bounded, without permanent failure caching', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  let attempts = 0;
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async (track) => {
      attempts++;
      return attempts === 2 ? encodeTag(`track:${track}`) : null;
    },
  });
  const score = new Score(fake.context, shared.output ?? fake.context.destination, loader);
  const clock = fake.context as unknown as { currentTime: number };

  score.setTrack('climb');
  await flushMicrotasks(10);
  assert.equal(attempts, 1);
  const gainsBeforeFallback = fake.gainNodes.length;
  score.update(false);
  assert.ok(fake.gainNodes.length > gainsBeforeFallback, 'failed climb track should still drive the fallback synth');

  // Within the cooldown no retry is attempted.
  score.update(false);
  assert.equal(attempts, 1);

  clock.currentTime += SOUNDTRACK.trackRetryCooldown + 0.1;
  score.update(false);
  await flushMicrotasks(10);
  assert.equal(attempts, 2, 'failed track should be retried after the cooldown');
  assert.equal(fake.played.filter((p) => p.tag === 'track:climb').length, 1, 'retried track should start playing');

  // A perpetually failing track is retried only up to the bounded attempt cap.
  const fake2 = makeFakeAudioContext();
  const shared2 = new SharedAudioContext(() => fake2.context);
  shared2.ensure();
  let failingAttempts = 0;
  const failingLoader = new AudioLoader(shared2, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async () => {
      failingAttempts++;
      return null;
    },
  });
  const score2 = new Score(fake2.context, shared2.output ?? fake2.context.destination, failingLoader);
  const clock2 = fake2.context as unknown as { currentTime: number };
  score2.setTrack('blunder');
  await flushMicrotasks(10);
  for (let i = 0; i < SOUNDTRACK.trackMaxAttempts + 4; i++) {
    clock2.currentTime += SOUNDTRACK.trackRetryCooldown + 0.1;
    score2.update(false);
    await flushMicrotasks(5);
  }
  assert.equal(failingAttempts, SOUNDTRACK.trackMaxAttempts);
});

test('AmbientBeds only runs DSP while gameplay ambient is active and releases it on menus/pause', async () => {
  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const loader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async () => null,
  });
  const mixer = new AudioMixer(fake.context, shared.output ?? fake.context.destination, { master: 1, music: 1, sfx: 1, voice: 1 }, loader, 'menu');
  assert.equal(fake.oscillators.length, 0, 'menu mode should not build ambient oscillator beds');

  mixer.setMode('climb');
  const climbOscillators = [...fake.oscillators];
  assert.ok(climbOscillators.length > 0, 'climb mode should activate ambient oscillator beds');

  mixer.setMode('paused');
  for (const osc of climbOscillators) {
    assert.ok(fake.isStopped(osc), 'pausing should stop ambient oscillators');
  }
  assert.equal(fake.oscillators.length, climbOscillators.length, 'pausing should not spawn replacement oscillators');

  // Re-activating climb mode reuses the cached noise buffer instead of rebuilding 120k samples.
  let bufferCreations = 0;
  const origCreateBuffer = fake.context.createBuffer.bind(fake.context);
  fake.context.createBuffer = (...args: Parameters<AudioContext['createBuffer']>) => {
    bufferCreations++;
    return origCreateBuffer(...args);
  };
  mixer.setMode('climb');
  assert.equal(bufferCreations, 0, 're-activating ambient beds should reuse the cached noise buffer');
});

test('PromotionAudio.cancelAll() fades active gains before stopping and disconnects sources and nodes on ended', async () => {
  const { PromotionAudio } = await import('../src/audio/promotion');
  const fake = makeFakeAudioContext();
  const sfxBus = fake.context.createGain();
  const musicBus = fake.context.createGain();
  const promo = new PromotionAudio(fake.context, sfxBus, musicBus);
  promo.play({ type: 'promotionFlourish' });
  assert.ok(fake.oscillators.length > 0, 'promotionFlourish should schedule oscillators');
  const activeOscs = [...fake.oscillators];
  promo.cancelAll();
  for (const osc of activeOscs) {
    assert.ok(fake.isStopped(osc), 'cancelAll should stop scheduled promotion sources');
    assert.ok(fake.disconnectCount(osc) > 0, 'ended promotion sources should disconnect themselves');
  }
});

test('PromotionAudio.cancelAll() holds future-scheduled gain nodes at 0 instead of Web Audio default 1.0', async () => {
  const { PromotionAudio } = await import('../src/audio/promotion');
  const fake = makeFakeAudioContext();
  const trackedGains: Array<{
    events: Array<{ op: string; value: number; time: number }>;
    heldValue: number | null;
    ramps: Array<{ value: number; time: number }>;
  }> = [];

  const origCreateGain = fake.context.createGain.bind(fake.context);
  fake.context.createGain = () => {
    const node = origCreateGain() as unknown as {
      gain: Record<string, unknown>;
      connect: (dest: unknown) => unknown;
      disconnect: () => void;
    };
    const record = {
      events: [] as Array<{ op: string; value: number; time: number }>,
      heldValue: null as number | null,
      ramps: [] as Array<{ value: number; time: number }>,
    };
    // Real Web Audio GainNode.gain defaults to 1.0; simulate timeline evaluation at `now`.
    let intrinsicValue = 1;
    const param: Record<string, unknown> = {
      get value() {
        return intrinsicValue;
      },
      set value(v: number) {
        intrinsicValue = v;
        record.events.push({ op: 'value', value: v, time: fake.context.currentTime });
      },
      setValueAtTime(v: number, t: number) {
        record.events.push({ op: 'setValueAtTime', value: v, time: t });
        if (t <= fake.context.currentTime) intrinsicValue = v;
      },
      linearRampToValueAtTime(v: number, t: number) {
        record.ramps.push({ value: v, time: t });
        record.events.push({ op: 'linearRampToValueAtTime', value: v, time: t });
      },
      exponentialRampToValueAtTime(v: number, t: number) {
        record.events.push({ op: 'exponentialRampToValueAtTime', value: v, time: t });
      },
      setTargetAtTime(v: number, t: number) {
        record.events.push({ op: 'setTargetAtTime', value: v, time: t });
      },
      cancelScheduledValues(t: number) {
        record.events.push({ op: 'cancelScheduledValues', value: intrinsicValue, time: t });
      },
      cancelAndHoldAtTime(t: number) {
        // Evaluate last setValueAtTime at or before `t` (defaulting to Web Audio's 1.0 if none).
        let held = 1;
        for (const ev of record.events) {
          if (ev.op === 'value' && ev.time <= t) held = ev.value;
          if (ev.op === 'setValueAtTime' && ev.time <= t) held = ev.value;
        }
        record.heldValue = held;
        record.events.push({ op: 'cancelAndHoldAtTime', value: held, time: t });
      },
    };
    node.gain = param;
    trackedGains.push(record);
    return node as unknown as GainNode;
  };

  const sfxBus = fake.context.createGain();
  const musicBus = fake.context.createGain();
  // In real Web Audio, osc.stop(futureTime) does not fire onended synchronously during scheduling.
  const origCreateOsc = fake.context.createOscillator.bind(fake.context);
  fake.context.createOscillator = () => {
    const osc = origCreateOsc();
    osc.stop = () => {};
    return osc;
  };
  const gainsBeforePlay = trackedGains.length;
  const promo = new PromotionAudio(fake.context, sfxBus, musicBus);
  // promotionFlourish schedules future notes at t + 0.085, t + 0.17, t + 0.26, and a bell at t + 0.27.
  promo.play({ type: 'promotionFlourish' });
  const envGains = trackedGains.slice(gainsBeforePlay);
  assert.ok(envGains.length > 0, 'promotionFlourish should allocate envelope gain nodes');

  const hasFutureNote = envGains.some((g) =>
    g.events.some((e) => e.op === 'setValueAtTime' && e.time > fake.context.currentTime),
  );
  assert.ok(hasFutureNote, 'expected at least one future-scheduled note in promotionFlourish');

  promo.cancelAll();
  for (const g of envGains) {
    const isFuture = g.events.some((e) => e.op === 'setValueAtTime' && e.time > fake.context.currentTime);
    if (isFuture) {
      assert.equal(g.heldValue, 0, 'future-scheduled gain must hold 0 (never default Web Audio gain 1.0)');
    } else {
      assert.ok(g.heldValue !== null && g.heldValue <= 0.0001, `immediate gain must stay quiet, got ${g.heldValue}`);
    }
  }
});

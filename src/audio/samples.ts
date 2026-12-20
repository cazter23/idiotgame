/**
 * Manifest of all SFX clips under `public/assets/audio/`.
 * Short percussive clips use 24 kHz mono WAV for zero-latency onset across all browsers (including Safari);
 * longer stingers and ambient impacts use stereo MP3 to keep total bundle weight small.
 */
export const CLIP_FILES = {
  // Wind & air
  gustLight: 'sfx-kit/whoosh-fast-medium.wav',
  gustMed: 'sfx-kit/whoosh-medium-medium.wav',
  gustStrong: 'sfx-kit/whoosh-medium-hard.wav',
  swishMed: 'sfx-kit/swish-medium.wav',
  swishHard: 'sfx-kit/swish-hard.wav',

  // Earth, stone & impacts
  earthRumble: 'sfx-kit/bass-rumble-short.wav',
  impactHeavy1: 'sfx-kit/impact-deep-hard.wav',
  impactHeavy2: 'sfx-kit/impact-heavy-hard.wav',
  impactSoft: 'sfx-kit/impact-deep-soft.wav',
  rockBreak1: 'kenney/impactMining_000.wav',
  rockBreak2: 'kenney/impactMining_001.wav',
  rockBreak3: 'kenney/impactMining_002.wav',
  debrisBurst: 'sfx-kit/appear-burst.wav',

  // Water
  splash: 'sfx-kit/props-splash.wav',
  bubbleSmall: 'sfx-kit/pop-small-bubble.wav',
  bubbleMed: 'sfx-kit/pop-medium-bubble.wav',
  bubbleLarge: 'sfx-kit/pop-large-bubble.wav',
  drownGurgle: 'sfx-kit/transform-empty.wav',

  // Cartoon slapstick & physical hits
  roar: 'roar.wav',
  splat: 'splat.wav',
  punchHeavy1: 'kenney/impactPunch_heavy_000.wav',
  punchHeavy2: 'kenney/impactPunch_heavy_001.wav',
  punchMed: 'kenney/impactPunch_medium_000.wav',
  thud1: 'kenney/impactSoft_heavy_000.wav',
  thud2: 'kenney/impactSoft_heavy_001.wav',
  thud3: 'kenney/impactSoft_heavy_002.wav',
  bonk1: 'kenney/impactWood_medium_000.wav',
  bonk2: 'kenney/impactWood_medium_001.wav',
  woodHeavy: 'kenney/impactWood_heavy_000.wav',
  spikeHit1: 'kenney/impactMetal_medium_000.wav',
  spikeHit2: 'kenney/impactMetal_medium_001.wav',
  deflate: 'sfx-kit/transform-deflate.wav',
  springBoing: 'sfx-kit/move-spring.wav',
  dazedSpin: 'sfx-kit/move-spin.wav',
  boing1: 'ezduzziteh/bing_01.wav',
  boing2: 'ezduzziteh/bing_02.wav',
  bloop: 'ezduzziteh/bloop.wav',
  hopPlup: 'ezduzziteh/plup.wav',
  yelp: 'ezduzziteh/uah.wav',

  // Storm & electricity
  thunder: 'sfx-kit/cinematic-thunder-big.mp3',
  zap: 'sfx-kit/digital-interference.wav',
  cloudScatter: 'sfx-kit/appear-dissolve.wav',

  // Footsteps (grass, wood bridge, stone/pillar)
  stepGrass1: 'kenney/footstep_grass_000.wav',
  stepGrass2: 'kenney/footstep_grass_001.wav',
  stepGrass3: 'kenney/footstep_grass_002.wav',
  stepWood1: 'kenney/footstep_wood_000.wav',
  stepWood2: 'kenney/footstep_wood_001.wav',
  stepWood3: 'kenney/footstep_wood_002.wav',
  stepStone1: 'kenney/footstep_concrete_000.wav',
  stepStone2: 'kenney/footstep_concrete_001.wav',
  stepStone3: 'kenney/footstep_concrete_002.wav',

  // Alerts, magic, shrines, respawn & celebration
  noticePop: 'sfx-kit/pop-medium-in.wav',
  respawnPop: 'sfx-kit/pop-large-in.wav',
  obsessAlert: 'sfx-kit/notification-alert-soft.wav',
  obsessBubble: 'sfx-kit/notification-message-in-soft.wav',
  obsessCoin: 'sfx-kit/tone-ding-high.wav',
  deniedKnock: 'sfx-kit/notification-failure-knock.wav',
  deniedWobble: 'sfx-kit/notification-failure-wobble.wav',
  shrineChime: 'sfx-kit/notification-success-sparkle.wav',
  shrineShimmer: 'sfx-kit/shimmer-medium-sparkle.wav',
  poof: 'sfx-kit/appear-poof.wav',
  winFanfare: 'sfx-kit/sting-playful-long.mp3',
  winPopper: 'sfx-kit/celebration-popper.wav',
  winApplause: 'sfx-kit/celebration-applause-small.mp3',

  // Heaven HR menu foley
  menuPageTurn: 'sfx-kit/props-page-turn.wav',
  menuPaperTouch: 'sfx-kit/foley-paper-touch.wav',
  menuBookFlip1: 'kenney/bookFlip1.wav',
  menuBookFlip2: 'kenney/bookFlip2.wav',
  menuBookClose: 'sfx-kit/props-book-close.wav',
  menuStart: 'sfx-kit/sting-warm-short.mp3',

  // Gary's custom voicelines & grunts (Gemini 3.8 Flash TTS)
  garyHuh1: 'gary/huh-1.wav',
  garyHuh2: 'gary/huh-2.wav',
  garyOoh: 'gary/ooh-1.wav',
  garyObsessBear: 'gary/obsess-bear.wav',
  garyObsessPond: 'gary/obsess-pond.wav',
  garyObsessChasm: 'gary/obsess-chasm.wav',
  garyObsessBoulder: 'gary/obsess-boulder.wav',
  garyObsessStorm: 'gary/obsess-storm.wav',
  garyHop1: 'gary/hop-1.wav',
  garyHop2: 'gary/hop-2.wav',
  garyJump1: 'gary/jump-1.wav',
  garyJump2: 'gary/jump-2.wav',
  garyWhoa1: 'gary/whoa-1.wav',
  garyWhoa2: 'gary/whoa-2.wav',
  garyDazed: 'gary/dazed-1.wav',
  garyStartled: 'gary/startled.wav',
  garyOof1: 'gary/oof-1.wav',
  garyOof2: 'gary/oof-2.wav',
  garyOw1: 'gary/ow-1.wav',
  garyOw2: 'gary/ow-2.wav',
  garyDeathFlung: 'gary/death-flung.wav',
  garyDeathSpiked: 'gary/death-spiked.wav',
  garyDeathFlat: 'gary/death-flat.wav',
  garyDeathDrown: 'gary/death-drown.wav',
  garyDeathZapped: 'gary/death-zapped.wav',
  garyAww: 'gary/aww.wav',
  garyThanks1: 'gary/thanks-1.wav',
  garyThanks2: 'gary/thanks-2.wav',
  garyMiracle: 'gary/miracle.wav',
  garyRespawn1: 'gary/respawn-1.wav',
  garyRespawn2: 'gary/respawn-2.wav',
  garyWin: 'gary/win.wav',

  // Gary's real-voice babble syllables (Gemini 3.8 Flash TTS)
  'voice-a': 'voice-a.wav',
  'voice-e': 'voice-e.wav',
  'voice-i': 'voice-i.wav',
  'voice-o': 'voice-o.wav',
  'voice-u': 'voice-u.wav',
} as const;

export type Clip = keyof typeof CLIP_FILES;

export type SampleFiles = Record<Clip, Promise<ArrayBuffer | null>>;

export const MENU_CLIPS: readonly Clip[] = [
  'menuPageTurn',
  'menuPaperTouch',
  'menuBookFlip1',
  'menuBookFlip2',
  'menuBookClose',
  'woodHeavy',
  'menuStart',
];

export function fetchSamples(): SampleFiles {
  const entries = (Object.keys(CLIP_FILES) as Clip[]).map((name) => {
    const promise = (async (): Promise<ArrayBuffer | null> => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}assets/audio/${CLIP_FILES[name]}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.arrayBuffer();
      } catch (error) {
        console.warn(`Could not load audio clip "${name}".`, error);
        return null;
      }
    })();
    return [name, promise] as const;
  });
  return Object.fromEntries(entries) as SampleFiles;
}

export async function decodeClips(
  context: AudioContext,
  files: SampleFiles,
  names: readonly Clip[] = Object.keys(CLIP_FILES) as Clip[],
): Promise<Map<Clip, AudioBuffer>> {
  const clips = new Map<Clip, AudioBuffer>();
  await Promise.all(names.map(async (name) => {
    const data = await files[name];
    if (!data) return;
    try {
      // Slice before decoding so both MenuAudio and AudioMixer can share the same fetched ArrayBuffer safely.
      clips.set(name, await context.decodeAudioData(data.slice(0)));
    } catch (error) {
      console.warn(`Could not decode audio clip "${name}".`, error);
    }
  }));
  return clips;
}

const TRACKS = ['menu', 'climb'] as const;

export type MusicTrack = typeof TRACKS[number];

export type TrackFiles = Record<MusicTrack, Promise<ArrayBuffer | null>>;

export function fetchTracks(): TrackFiles {
  const fetchOne = async (name: MusicTrack) => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}assets/audio/music-${name}.mp3`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.arrayBuffer();
    } catch (error) {
      console.warn(`Could not load soundtrack "${name}".`, error);
      return null;
    }
  };
  return {
    menu: fetchOne('menu'),
    climb: fetchOne('climb'),
  };
}

export async function decodeTrack(
  context: AudioContext,
  name: MusicTrack,
  file: Promise<ArrayBuffer | null>,
): Promise<AudioBuffer | null> {
  const data = await file;
  if (!data) return null;
  try {
    // decodeAudioData detaches the passed buffer; slice keeps retries safe if ever needed.
    return await context.decodeAudioData(data.slice(0));
  } catch (error) {
    console.warn(`Could not decode soundtrack "${name}".`, error);
    return null;
  }
}

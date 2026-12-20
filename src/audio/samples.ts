const CLIPS = [
  'gust', 'earth', 'impact', 'gravel', 'splash', 'roar', 'splat', 'thud', 'bonk', 'poof', 'shrine',
  'voice-a', 'voice-e', 'voice-i', 'voice-o', 'voice-u',
] as const;

export type Clip = typeof CLIPS[number];

export function fetchSamples() {
  return CLIPS.map(async (name) => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}assets/audio/${name}.wav`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { name, data: await response.arrayBuffer() };
    } catch (error) {
      console.warn(`Could not load audio clip "${name}".`, error);
      return null;
    }
  });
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

export async function decodeSamples(context: AudioContext, files: ReturnType<typeof fetchSamples>) {
  const clips = new Map<Clip, AudioBuffer>();
  await Promise.all(files.map(async (file) => {
    const sample = await file;
    if (!sample) return;
    try {
      clips.set(sample.name, await context.decodeAudioData(sample.data));
    } catch (error) {
      console.warn(`Could not decode audio clip "${sample.name}".`, error);
    }
  }));
  return clips;
}

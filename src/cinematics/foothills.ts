import type { WebGLRenderer } from 'three';
import type { CinematicDefinition, FilmMusicSpec } from './types';
import type { CutsceneCue } from '../ending-timeline';
import type { MusicTrack } from '../audio/samples';

const reels = {
  '001A': {
    title: 'First Day at Heaven HR',
    duration: 15,
    shots: [
      [0, 'Heaven HR'],
      [3, 'Minor miracles'],
      [7.55, 'Your assignment'],
      [12, 'Fifteen minutes'],
    ],
    sounds: [
      [0.1, 'breeze'],
      [0.6, 'chime'],
      [1.31, 'printer'],
      [1.69, 'printer'],
      [2.13, 'thud'],
      [2.32, 'paper'],
      [3, 'paper'],
      [4.86, 'sweat'],
      [5.46, 'breeze'],
      [6.55, 'chime'],
      [7.55, 'tube'],
      [8.45, 'thud'],
      [9.07, 'paper'],
      [9.91, 'shutter'],
      [12.58, 'scribble'],
    ],
  },
  '001B': {
    title: 'Gary’s Big Idea',
    duration: 20,
    shots: [
      [0, 'Breakfast'],
      [5, 'Friends'],
      [10, 'The idea'],
      [14, 'Route prediction'],
      [18, 'The trail'],
    ],
    sounds: [
      [0.1, 'birds'],
      [1.84, 'paper'],
      [2.94, 'birds'],
      [3.74, 'wow'],
      [5.67, 'chime'],
      [7.52, 'paper'],
      [10, 'notice'],
      [11.15, 'chime'],
      [11.25, 'wow'],
      [12.65, 'thud'],
      [12.94, 'paper'],
      [13.22, 'sweat'],
      [13.52, 'thud'],
      [14, 'printer'],
      [14.41, 'printer'],
      [14.86, 'printer'],
      [15.31, 'printer'],
      [15.73, 'printer'],
      [16.15, 'printer'],
      [16.55, 'printer'],
      [17.28, 'sweat'],
      [18.14, 'birds'],
    ],
  },
  '001C': {
    title: 'Almost There',
    duration: 15,
    shots: [
      [0, 'One small leap'],
      [5, 'Mt. Blunder'],
      [9, 'Second thoughts'],
      [11.3, 'Reassignment'],
    ],
    sounds: [
      [0.14, 'birds'],
      [1.82, 'tube'],
      [2.25, 'breeze'],
      [3.16, 'thud'],
      [3.72, 'wow'],
      [5.23, 'breeze'],
      [6.15, 'chime'],
      [7.9, 'paper'],
      [8.47, 'paper'],
      [10.45, 'sweat'],
      [11.45, 'paper'],
      [12.25, 'thud'],
      [14.66, 'stamp'],
    ],
  },
} as const satisfies Record<
  string,
  { title: string; duration: number; shots: readonly [number, string][]; sounds: readonly [number, CutsceneCue][] }
>;
export type Reel = keyof typeof reels;
function caption(id: Reel, t: number) {
  const bubble = (line: string, x: number, y: number, cls = '') =>
    `<div class="ec-say ${cls}" style="left:${x}%;top:${y}%">${line}</div>`;
  if (id === '001A') {
    if (t < 2.84) return '<div class="ec-place"><small>ORIENTATION</small>Heaven HR</div>';
    if (t >= 10.9 && t < 13.4) return bubble('Should take fifteen minutes.', 50, 9, 'ec-janet ec-tail-none');
  }
  if (id === '001B') {
    if (t >= 3.48 && t < 4.96) return bubble('hi sun', 29, 13);
    if (t >= 10 && t < 11.13) return bubble('?', 63, 18);
    if (t >= 11.13 && t < 12.55) return bubble('! SUN!! HUG!!', 76, 18, 'ec-danger');
    if (t >= 16.65 && t < 18) return bubble('Oh.', 73, 18, 'ec-janet');
  }
  if (id === '001C') {
    if (t >= 3.6 && t < 4.98) return bubble('almost!!', 37, 22);
    if (t >= 6.51 && t < 7.91) return bubble('bigger hill', 49, 24);
    if (t >= 11.4 && t < 14.15) return bubble("He's leaving the designated training area.", 50, 8, 'ec-janet');
  }
  return '';
}

function musicForReel(id: Reel, t: number): FilmMusicSpec {
  if (id === '001A') return { track: 'cutscene-hr-bossa', loop: true };
  if (id === '001B') {
    return { track: t >= 14 && t < 18 ? 'cutscene-hr-bossa' : 'cutscene-gary-whimsy', loop: true };
  }
  return { track: t >= 11.3 ? 'cutscene-hr-bossa' : 'cutscene-gary-whimsy', loop: true };
}

// One borrowed canvas and one Skip for the opening double bill. Individual reels remain seekable.
export function foothills(
  gl: WebGLRenderer,
  id: Reel,
  trail?: () => void,
  prepareTrack?: (track: MusicTrack) => Promise<unknown> | void,
): CinematicDefinition {
  const pair = id === '001A' && !!trail;
  const ids: Reel[] = pair ? ['001A', '001B'] : [id];
  const duration = pair ? 35 : reels[id].duration;
  const shots = ids.flatMap((key) =>
    reels[key].shots.map(([at, name]) => ({
      id: key + '-' + at,
      name,
      start: at + (pair && key === '001B' ? 15 : 0),
    })),
  );
  const preloadTracks: MusicTrack[] =
    id === '001A' && !pair ? ['cutscene-hr-bossa'] : ['cutscene-hr-bossa', 'cutscene-gary-whimsy'];
  let create: typeof import('../render/story/first-day').firstDay;
  return {
    id,
    title: reels[id].title,
    duration,
    chapters: shots.map((s, i) => ({ ...s, end: shots[i + 1]?.start ?? duration })),
    cues: ids.flatMap((key) =>
      reels[key].sounds.map(([at, cue]) => ({ at: at + (pair && key === '001B' ? 15 : 0), cue })),
    ),
    music: (time) => (pair && time >= 15 ? musicForReel('001B', time - 15) : musicForReel(id, time)),
    async prepare() {
      const [mod] = await Promise.all([
        import('../render/story/first-day'),
        ...preloadTracks.map((tr) => Promise.resolve().then(() => prepareTrack?.(tr)).catch(() => {})),
      ]);
      create = mod.firstDay;
    },
    createScene: (ctx) => create(gl, ctx, id, trail),
    caption: ({ time }) => (pair && time >= 15 ? caption('001B', time - 15) : caption(id, time)),
    veilOpacity: ({ time }) =>
      pair ? Math.max(0, 1 - Math.abs(time - 34.35) * 4) : id === '001A' ? Math.max(0, (time - 14.65) / 0.35) : 0,
  };
}

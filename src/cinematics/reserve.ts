import type { WebGLRenderer } from 'three';
import type { CinematicDefinition, FilmMusicSpec } from './types';
import type { CutsceneCue } from '../ending-timeline';
import type { MusicTrack } from '../audio/samples';

export const episodes = {
  '002A': [
    'Closed for a Reason',
    12,
    [
      [0, 'Condemned'],
      [4, 'An invitation'],
      [8, 'Standard issue'],
    ],
    [
      [0.1, 'leaves'],
      [1.8, 'creak'],
      [3.1, 'leaves'],
      [4.84, 'notice'],
      [5.45, 'wow'],
      [6.81, 'creak'],
      [7.55, 'thud'],
      [8.37, 'clip'],
      [9.17, 'thud'],
      [9.45, 'chime'],
    ],
  ],
  '002B': [
    'Divine Intervention',
    20,
    [
      [0, 'Crosswind'],
      [5.6, 'Local deity'],
      [10.2, 'Attribution dispute'],
      [15, 'Under review'],
    ],
    [
      [0.1, 'leaves'],
      [1, 'gale'],
      [1.42, 'fabric'],
      [1.71, 'huh'],
      [3.1, 'gentle'],
      [5.43, 'paper'],
      [5.57, 'thud'],
      [7.15, 'notice'],
      [7.7, 'thanks'],
      [8.65, 'tock'],
      [9.0, 'tock'],
      [9.35, 'tock'],
      [9.7, 'chime'],
      [10.28, 'printer'],
      [10.7, 'printer'],
      [12.1, 'paper'],
      [13.8, 'scribble'],
      [14.65, 'clip'],
      [15.45, 'paper'],
      [16.55, 'creak'],
      [18.72, 'review'],
      [18.73, 'stamp'],
      [19.56, 'paper'],
    ],
  ],
  '003A': [
    'Proper Equipment',
    15,
    [
      [0, 'Last chair'],
      [5, 'Sun looks cold'],
      [11, 'No brakes'],
    ],
    [
      [0.1, 'gale'],
      [0.88, 'fabric'],
      [1.97, 'thud'],
      [2.5, 'fabric'],
      [3.28, 'sweat'],
      [4.23, 'fabric'],
      [5.42, 'breeze'],
      [6.25, 'huh'],
      [7.53, 'creak'],
      [8.07, 'fabric'],
      [8.6, 'chime'],
      [10.11, 'fabric'],
      [10.63, 'clip'],
      [11.63, 'notice'],
      [12.98, 'wow'],
      [13.55, 'thud'],
      [13.72, 'sled'],
    ],
  ],
  '003B': [
    'Someone There?',
    25,
    [
      [0, 'Above the storm'],
      [6, 'A little warmth'],
      [12, 'A gentle breeze'],
      [16, 'Someone there?'],
      [20, 'Exhibit A'],
    ],
    [
      [0.05, 'gale'],
      [1.42, 'breeze'],
      [3.12, 'fabric'],
      [6.25, 'fabric'],
      [7.29, 'breeze'],
      [8.41, 'fabric'],
      [9.21, 'clip'],
      [20, 'shutter'],
      [20.32, 'paper'],
      [21.32, 'clip'],
      [22.63, 'tock'],
      [23.49, 'paper'],
      [24.36, 'clip'],
    ],
  ],
} as const satisfies Record<
  string,
  readonly [string, number, readonly [number, string][], readonly [number, CutsceneCue][]]
>;
export type Episode = keyof typeof episodes;
const lines: Record<Episode, [number, number, string, number, number, string?][]> = {
  '002A': [
    [5.0, 6.5, 'bears live here?!', 72, 12],
    [9.34, 11.88, 'Try to be sensible with this.', 64, 9, 'ec-janet'],
  ],
  '002B': [
    [1.69, 2.8, 'hey!!', 28, 20],
    [7.6, 9.1, 'thank u rock', 28, 15],
  ],
  '003A': [
    [6.02, 7.54, 'sun looks cold', 32, 16],
    [8.73, 10.34, "i'll bring this", 79, 19],
    [13.55, 14.8, 'wheee!!', 72, 24],
  ],
  '003B': [
    [21.07, 24.48, 'Potential breach of mortal awareness regulations.', 50, 9, 'ec-official'],
  ],
};
function musicForEpisode(id: Episode, t: number): FilmMusicSpec {
  if (id === '002A') return { track: t >= 8 ? 'cutscene-hr-bossa' : 'cutscene-gary-whimsy', loop: true };
  if (id === '002B') {
    if (t >= 15) return { track: 'cutscene-auditor-loop', loop: true };
    return { track: t >= 10.2 ? 'cutscene-hr-bossa' : 'cutscene-gary-whimsy', loop: true };
  }
  if (id === '003A') return { track: 'cutscene-gary-whimsy', loop: true };
  return { track: 'cutscene-003b-someone-there', offset: t, loop: false };
}

const PRELOAD_BY_EPISODE: Record<Episode, readonly MusicTrack[]> = {
  '002A': ['cutscene-gary-whimsy', 'cutscene-hr-bossa'],
  '002B': ['cutscene-gary-whimsy', 'cutscene-hr-bossa', 'cutscene-auditor-loop'],
  '003A': ['cutscene-gary-whimsy'],
  '003B': ['cutscene-003b-someone-there'],
};

export function reserve(
  gl: WebGLRenderer,
  id: Episode,
  prepareTrack?: (track: MusicTrack) => Promise<unknown> | void,
): CinematicDefinition {
  const [title, duration, shots, sounds] = episodes[id];
  let build: typeof import('../render/story/reserve-film').reserveFilm;
  return {
    id,
    title,
    duration,
    chapters: shots.map(([start, name], i) => ({
      id: id + '-' + start,
      start,
      name,
      end: shots[i + 1]?.[0] ?? duration,
    })),
    cues: sounds.map(([at, cue]) => ({ at, cue })),
    music: (time) => musicForEpisode(id, time),
    waits:
      id === '003B'
        ? [
            {
              id: 'breeze',
              start: 12,
              timeoutAt: 16,
              prompt: 'Send a gentle breeze',
              keyLabel: 'Space',
              actionCue: 'gentle',
              emitOnRespond: true,
            },
          ]
        : [],
    async prepare() {
      const [mod] = await Promise.all([
        import('../render/story/reserve-film'),
        ...PRELOAD_BY_EPISODE[id].map((tr) => Promise.resolve().then(() => prepareTrack?.(tr)).catch(() => {})),
      ]);
      build = mod.reserveFilm;
    },
    createScene: (ctx) => build(gl, ctx, id),
    caption: ({ time, waitResponses }) => {
      if (id === '003B' && time < 20) {
        const resp = waitResponses.breeze ?? 16;
        const reactAt = Math.min(16.1, resp + 0.55);
        if (time >= reactAt + 2.15 && time < Math.min(19.95, reactAt + 3.85)) {
          return '<div class="ec-say ec-soft" style="left:74%;top:36%">hello?</div>';
        }
      }
      const line = lines[id].find(([a, b]) => time >= a && time < b);
      return line
        ? `<div class="ec-say ${line[5] ?? ''}" style="left:${line[3]}%;top:${line[4]}%">${line[2]}</div>`
        : '';
    },
    veilOpacity: ({ time }) => (id.endsWith('A') ? Math.max(0, 1 - (duration - time) * 4) : 0),
  };
}

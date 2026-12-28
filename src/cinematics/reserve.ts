import type { WebGLRenderer } from 'three';
import type { CinematicDefinition } from './types';
import type { CutsceneCue } from '../ending-timeline';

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
      [6, 'Local deity'],
      [11, 'Attribution dispute'],
      [16, 'Under review'],
    ],
    [
      [0.1, 'leaves'],
      [1, 'gale'],
      [1.42, 'fabric'],
      [1.71, 'huh'],
      [3.1, 'gentle'],
      [5.43, 'paper'],
      [5.57, 'thud'],
      [7.74, 'notice'],
      [8.27, 'thanks'],
      [9.23, 'tock'],
      [9.6, 'tock'],
      [9.97, 'tock'],
      [10.28, 'chime'],
      [11.08, 'printer'],
      [11.5, 'printer'],
      [12.93, 'paper'],
      [14.63, 'scribble'],
      [15.57, 'clip'],
      [16.51, 'paper'],
      [17.51, 'creak'],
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
const lines: Record<Episode, [number, number, string, number, number][]> = {
  '002A': [
    [5.24, 6.74, 'bears live here?!', 72, 12],
    [9.34, 11.88, 'Try to be sensible with this.', 50, 9],
  ],
  '002B': [
    [1.69, 2.8, 'hey!!', 28, 20],
    [8.15, 9.57, 'thank u rock', 28, 15],
  ],
  '003A': [
    [6.02, 7.54, 'sun looks cold', 32, 16],
    [8.73, 10.34, "i'll bring this", 79, 19],
  ],
  '003B': [
    [18.79, 19.98, 'hello?', 74, 36],
    [21.07, 24.48, 'Potential breach of mortal awareness regulations.', 50, 9],
  ],
};
export function reserve(gl: WebGLRenderer, id: Episode): CinematicDefinition {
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
    audioOffset: () => null,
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
      build = (await import('../render/story/reserve-film')).reserveFilm;
    },
    createScene: (ctx) => build(gl, ctx, id),
    caption: ({ time }) => {
      const line = lines[id].find(([a, b]) => time >= a && time < b);
      return line ? `<div class="ec-say" style="left:${line[3]}%;top:${line[4]}%">${line[2]}</div>` : '';
    },
    veilOpacity: ({ time }) => (id.endsWith('A') ? Math.max(0, 1 - (duration - time) * 4) : 0),
  };
}

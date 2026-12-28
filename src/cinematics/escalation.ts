import type { WebGLRenderer } from 'three';
import type { CinematicDefinition } from './types';
import type { CutsceneCue } from '../ending-timeline';
import type { MusicTrack } from '../audio/samples';

export const escalationEpisodes = {
  '004A': [
    'Luxury Accommodation',
    18,
    [
      [0, 'The advertisement'],
      [6, 'Expenditure meeting'],
      [13, 'Emergency equipment'],
    ],
    [
      [2.48, 'paper'],
      [2.82, 'scratch'],
      [3.02, 'volcano'],
      [3.92, 'wow'],
      [6.1, 'scribble'],
      [7.52, 'crack'],
      [7.72, 'thud'],
      [9.12, 'tock'],
      [13.35, 'paper'],
      [15.4, 'tether'],
      [16.6, 'steam'],
    ],
  ],
  '004B': [
    'Performance Review',
    25,
    [
      [0, 'Five-star landing'],
      [5, "Gary's gift"],
      [11, 'The performance review'],
      [18, 'Contradictory paperwork'],
    ],
    [
      [0.08, 'steam'],
      [1.92, 'thud'],
      [3.3, 'thanks'],
      [5.15, 'steam'],
      [6.45, 'fabric'],
      [6.85, 'chime'],
      [7.15, 'wow'],
      [8.55, 'shrink'],
      [8.95, 'sweat'],
      [11.98, 'heavy'],
      [13.15, 'tock'],
      [13.52, 'tock'],
      [18.84, 'review'],
      [18.85, 'stamp'],
      [19.55, 'tube'],
      [20.12, 'chime'],
      [22.85, 'chrono'],
    ],
  ],
  '005A': [
    'The Way Upstairs',
    20,
    [
      [0, 'Too many friends'],
      [5, 'Ancient history'],
      [13, 'System active'],
    ],
    [
      [0.1, 'desert'],
      [1.15, 'wow'],
      [3.22, 'mirage'],
      [3.52, 'huh'],
      [6.22, 'mural'],
      [8.22, 'mural'],
      [10.22, 'mural'],
      [10.55, 'huh'],
      [14.08, 'clip'],
      [14.22, 'alarm'],
      [15.2, 'sweat'],
      [16.05, 'spin'],
      [18.6, 'machinery'],
    ],
  ],
  '005B': [
    'The Door',
    35,
    [
      [0, 'The celestial staircase'],
      [9, 'Staff only'],
      [15, 'Crisis upstairs'],
      [21, "Janet's decision"],
      [27, 'Final authorisation'],
    ],
    [
      [0.15, 'desert'],
      [2.15, 'machinery'],
      [5.6, 'wow'],
      [11.0, 'knock'],
      [13.78, 'clip'],
      [13.92, 'creak'],
      [15.15, 'alarm'],
      [16.05, 'tube'],
      [16.55, 'paper'],
      [18.2, 'alarm'],
      [26.1, 'tock'],
      [27.25, 'drawer'],
      [32.55, 'chime'],
    ],
  ],
} as const satisfies Record<
  string,
  readonly [string, number, readonly [number, string][], readonly [number, CutsceneCue][]]
>;

export type EscalationEpisode = keyof typeof escalationEpisodes;

const lines: Record<EscalationEpisode, [number, number, string, number, number, string?][]> = {
  '004A': [
    [3.88, 5.75, 'hot tub!!', 22, 34],
  ],
  '004B': [
    [3.35, 4.92, 'nice spa', 36, 24],
    [6.65, 8.35, 'got u something!!', 32, 18],
    [13.85, 15.85, 'This mortal has exceeded his projected survival.', 50, 8, 'ec-official'],
    [16.05, 17.55, "Isn't that the point?", 68, 13, 'ec-janet'],
    [21.15, 22.85, 'Congratulations, apparently.', 50, 9, 'ec-janet'],
  ],
  '005A': [
    [0.95, 2.35, 'friends!!', 34, 18],
    [10.3, 11.35, 'oh', 36, 20],
    [11.4, 12.9, "there's stairs", 62, 18],
  ],
  '005B': [
    [5.45, 7.45, 'ooh golden stairs!!', 34, 20],
    [29.4, 31.35, "I suppose you'll be needing these.", 50, 9, 'ec-janet ec-tail-none'],
    [31.95, 34.15, 'Do try to bring him home.', 50, 10, 'ec-janet ec-tail-none'],
  ],
};

const TRACK_BY_ESCALATION: Record<EscalationEpisode, MusicTrack> = {
  '004A': 'cutscene-004a-tiki-contrast',
  '004B': 'cutscene-004b-review',
  '005A': 'cutscene-005a-mirage-mural',
  '005B': 'cutscene-005b-the-door',
};

export function escalation(
  gl: WebGLRenderer,
  id: EscalationEpisode,
  prepareTrack?: (track: MusicTrack) => Promise<unknown> | void,
): CinematicDefinition {
  const [title, duration, shots, sounds] = escalationEpisodes[id];
  const track = TRACK_BY_ESCALATION[id];
  let build: typeof import('../render/story/escalation-film').escalationFilm;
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
    music: (time) => ({ track, offset: time, loop: false }),
    async prepare() {
      const [mod] = await Promise.all([
        import('../render/story/escalation-film'),
        Promise.resolve().then(() => prepareTrack?.(track)).catch(() => {}),
      ]);
      build = mod.escalationFilm;
    },
    createScene: (ctx) => build(gl, ctx, id),
    caption: ({ time }) => {
      const line = lines[id].find(([a, b]) => time >= a && time < b);
      return line
        ? `<div class="ec-say ${line[5] ?? ''}" style="left:${line[3]}%;top:${line[4]}%">${line[2]}</div>`
        : '';
    },
    veilOpacity: ({ time, reducedMotion }) => {
      if (id === '004A') {
        const endVeil = Math.max(0, 1 - (duration - time) * 4);
        const matchFlash = reducedMotion ? 0 : 0.72 * Math.max(0, 1 - Math.abs(time - 16.55) / 0.14);
        return Math.max(endVeil, matchFlash);
      }
      if (id.endsWith('A')) return Math.max(0, 1 - (duration - time) * 4);
      // Gentle transition veil on 004B / 005B final 0.35s into PromotionCeremony
      return Math.max(0, (time - (duration - 0.35)) / 0.35);
    },
  };
}

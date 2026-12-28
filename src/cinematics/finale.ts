import type { WebGLRenderer } from 'three';
import type { CinematicDefinition } from './types';
import type { MusicTrack } from '../audio/samples';

export function finale(
  gl: WebGLRenderer,
  id: '006A' | '006B',
  prepareTrack?: (track: MusicTrack) => Promise<unknown> | void,
): CinematicDefinition {
  const intake = id === '006A',
    duration = intake ? 30 : 18,
    track: MusicTrack = intake ? 'cutscene-006a-intake-lobby' : 'cutscene-006b-front-porch';
  const shots: [number, string][] = intake
    ? [
        [0, 'Afterlife intake'],
        [7, 'Now serving'],
        [13, 'Solar Relations'],
        [19, 'Security breach'],
        [25, 'Office break'],
      ]
    : [
        [0, 'At last'],
        [4.5, 'A step back'],
        [9, 'For you'],
        [13.5, 'A warm ray'],
      ];
  const sounds: [number, string][] = intake
    ? [
        [0.1, 'lobby'],
        [2, 'tube'],
        [5.99, 'chime'],
        [7.08, 'ticket'],
        [8.64, 'tock'],
        [10.4, 'tock'],
        [11.4, 'tock'],
        [12.4, 'tock'],
        [14.73, 'wow'],
        [16.6, 'fabric'],
        [19.55, 'paper'],
        [22.1, 'alarm'],
        [22.68, 'thud'],
        [23, 'paper'],
        [24, 'alarm'],
        [25.21, 'birds'],
        [26.96, 'huh'],
        [27.47, 'sweat'],
        [28, 'clip'],
        [28.28, 'gale'],
      ]
    : [
        [0.1, 'birds'],
        [2, 'shrink'],
        [5.1, 'huh'],
        [9.28, 'fabric'],
        [11.85, 'puff'],
        [14.52, 'ray'],
        [16.1, 'fabric'],
      ];
  let build: typeof import('../render/story/intake').intakeFilm;
  return {
    id,
    title: intake ? 'Please Take a Number' : 'The Sun’s Front Porch',
    duration,
    chapters: shots.map(([start, name], i) => ({ start, name, id: id + i, end: shots[i + 1]?.[0] ?? duration })),
    cues: sounds.map(([at, cue]) => ({ at, cue })),
    music: (time) => ({ track, offset: time, loop: false }),
    async prepare() {
      const [mod] = await Promise.all([
        intake ? import('../render/story/intake') : import('../render/story/front-porch'),
        Promise.resolve().then(() => prepareTrack?.(track)).catch(() => {}),
      ]);
      build = intake
        ? (mod as typeof import('../render/story/intake')).intakeFilm
        : (mod as typeof import('../render/story/front-porch')).porchFilm;
    },
    createScene: (ctx) => build(gl, ctx),
    caption: ({ time: t }, { totalDeaths: d }) => {
      const say = (s: string, x = 50, cls = '') => `<div class="ec-say ${cls}" style="left:${x}%;top:12%">${s}</div>`;
      if (intake) {
        if (t >= 4 && t < 6.95)
          return say(
            d >= 100 ? "I've kept your chair." : d ? 'Afternoon, Gary.' : 'Please take a number.',
            50,
            'ec-official',
          );
        if (t >= 14.75 && t < 16.58) return say('oh there he is', 31);
        if (t >= 26.82 && t < 28.59) return say('! SUN!! HUG!!', 32, 'ec-danger');
      } else {
        if (t >= 5.08 && t < 6.18) return say('oh', 32, 'ec-soft');
        if (t >= 7 && t < 8.83) return say('sorry', 31, 'ec-soft');
        if (t >= 12.74 && t < 13.87) return say('oops', 32);
      }
      return '';
    },
    veilOpacity: ({ time }) => (intake ? Math.max(0, 1 - (30 - time) * 3) : 0),
  };
}

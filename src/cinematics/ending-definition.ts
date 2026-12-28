import { getSummitPhoto } from '../ui/summit-photos';
import type * as T from 'three';
import { chapters as endingChapters, cues as endingCues, endTime, musicEnd, EndingTimeline } from '../ending-timeline';
import type { makeEndingFilm } from '../render/ending-film';
import type { porchFilm } from '../render/story/front-porch';
import type {
  CinematicChapter,
  CinematicContext,
  CinematicCueDef,
  CinematicDefinition,
  CinematicFrameState,
} from './types';

export const ENDING_CINEMATIC_ID = '006C';

const locations = ['Sunny Foothills', 'Mt. Blunder', 'Mt. Wipeout', 'Mt. Sizzle', 'Mt. Mirage', 'Mt. Audacity'];
const credits = [
  ['Starring', 'Gary'],
  ['Emotional support', 'The Nervous Sun'],
  ['Health & safety', 'Nobody'],
  ['Legal representation', 'Heaven HR'],
  ['Stunt double', 'Also Gary'],
  ['Guardian angel', 'You'],
];

const BUILT_CHAPTERS: readonly CinematicChapter[] = endingChapters.map((c, i) => ({
  id: `006C-ch${i}`,
  name: c.name,
  start: c.start,
  end: i + 1 < endingChapters.length ? endingChapters[i + 1].start : endTime,
}));

const BUILT_CUES: readonly CinematicCueDef[] = endingCues.map(([at, cue]) => ({
  at,
  cue,
  kind: 'sfx',
}));

function buildEndingCaption(state: CinematicFrameState, data: CinematicContext): string {
  const t = state.time;
  const reduced = state.reducedMotion;
  const windAt = state.waitResponses['breeze'] ?? (state.time >= 29 ? 29 : Infinity);
  const say = (text: string, style = '') => '<div class="ec-say ' + style + '">' + text + '</div>';
  if (t < 7) return t > 4.35 && t < 6.74 ? say('wow.') : '';
  if (t < 19) {
    const n = Math.min(locations.length - 1, Math.floor((t - 7) / 2));
    return (
      '<div class="ec-place"><small>FIELD NOTES &nbsp; / &nbsp; 0' +
      (n + 1) +
      '</small>' +
      locations[n] +
      '</div>'
    );
  }
  if (t < 34) {
    // The interactive breeze button renders via the player's accessible wait prompt while waiting.
    if (state.activeWait?.id === 'breeze') return '';
    if (t >= 24 && t < 26) return say('are you still there?', 'ec-ask');
    if (t >= 31.2 && t < 33.8) return say('thank u.', reduced ? 'ec-ask' : 'ec-close');
    if (t >= windAt + 0.54 && t < windAt + 2.05) {
      return say('i knew it!!', t < 29 || reduced ? 'ec-ask' : 'ec-close');
    }
    return '';
  }
  if (t < 43) {
    if (t < 35.85) return '<div class="ec-place"><small>UPSTAIRS</small>Heaven HR</div>';
    return `<section class="ec-file">
      <small>HEAVEN HR &nbsp; / &nbsp; CASE 006</small>
      <strong>Incident report</strong>
      <div>Mountains cleared <b>${data.mountainsCleared} / ${data.totalMountains}</b></div>
      <div>Gary deaths <b>${data.totalDeaths}</b></div>
      <div>Clutch saves <b>${data.totalSaves}</b></div>
      <div>Shrines built <b>${data.totalShrines}</b></div>
      ${t >= 39 ? '<em>PERMANENT TENURE</em>' : ''}
      ${t >= 41.2 ? '<em>RETIREMENT DENIED</em>' : ''}
    </section>`;
  }
  if (t < 51) {
    const pair = Math.floor((t - 43) / (8 / 3)) * 2;
    return (
      '<div class="ec-cast">' +
      credits
        .slice(pair, pair + 2)
        .map(([role, name]) => '<small>' + role + '</small><strong>' + name + '</strong>')
        .join('') +
      '</div>'
    );
  }
  if (t < 53) return '<div class="ec-end">KEEP GARY ALIVE<small>Thanks for looking after him.</small></div>';
  if (t < 53.7) return '';
  if (t < 56) return say('?', 'ec-alert');
  if (t < 57.45) return say('! MOON!! HUG!!', 'ec-alert ec-danger');
  if (t < 59.5) return '';
  return '<div class="ec-file ec-next-case"><small>HEAVEN HR &nbsp; / &nbsp; CASE 007</small><strong>Mt. Lunacy</strong>384,400 km</div>';
}

/**
 * Create the reference CinematicDefinition for Mt. Audacity's existing ending (`006C`),
 * preserving every chapter, cue, caption, breeze wait, music sync point, and 3D scene beat.
 */
export function createEndingDefinition(
  getRenderer: () => T.WebGLRenderer,
  prepareMusic?: () => Promise<unknown> | void,
): CinematicDefinition<CinematicContext> {
  const adapter = new EndingTimeline();
  let build: typeof makeEndingFilm, porch: typeof porchFilm;
  return {
    id: ENDING_CINEMATIC_ID,
    title: 'One last miracle (Mt. Audacity)',
    ariaLabel: 'One last miracle',
    duration: endTime,
    musicEnd,
    chapters: BUILT_CHAPTERS,
    cues: BUILT_CUES,
    waits: [
      {
        id: 'breeze',
        start: 26,
        timeoutAt: 29,
        prompt: 'Send a gentle breeze',
        keyLabel: 'Space',
        actionCue: 'gentle',
        emitOnRespond: true,
      },
    ],
    audioOffset: (time) => (time >= musicEnd ? null : time),
    async prepare() {
      const [ending, front] = await Promise.all([
        import('../render/ending-film'), import('../render/story/front-porch'),
        Promise.resolve().then(prepareMusic).catch(() => {}),
      ]);
      build = ending.makeEndingFilm;
      porch = front.porchFilm;
    },
    createScene: (ctx) => {
      const film = build(getRenderer(), ctx, getSummitPhoto);
      const opening = porch(getRenderer(), ctx, true);
      return {
        draw: (state) => {
          if (state.time < 7) return opening.draw(state);
          adapter.time = state.time;
          adapter.windAt = state.waitResponses['breeze'] ?? (state.time >= 29 ? 29 : Infinity);
          film.draw(adapter);
        },
        dispose() { opening.dispose(); film.dispose(); },
      };
    },
    caption: buildEndingCaption,
    veilOpacity: ({ time: t }) => Math.max(0, 1 - Math.abs(53 - t) * 2.3, (t - 61.5) * 2),
  };
}

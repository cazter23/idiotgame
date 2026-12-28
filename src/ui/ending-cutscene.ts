import type { GarySkinId } from '../sim/citations';
import { chapters, cues, EndingTimeline, endTime, musicEnd, type CutsceneCue } from '../ending-timeline';
import { CinematicPlayer } from '../cinematics/player';
import type { CinematicContext, CinematicDefinition, CinematicFrameState } from '../cinematics/types';
import './ending-cutscene.css';

export interface EndingCutsceneData {
  skinId: GarySkinId;
  pennant?: number;
  mountainsCleared: number;
  totalMountains: number;
  totalShrines: number;
  totalDeaths: number;
  totalSaves: number;
}

interface EndingCutsceneHooks {
  canvas: HTMLCanvasElement;
  createFilm: (data: EndingCutsceneData, reduced: boolean) => {
    draw: (line: EndingTimeline) => void;
    dispose: () => void;
  };
  isReducedMotion: () => boolean;
  onMusic: (offset: number | null) => void;
  onStopMusic: () => void;
  onCue: (cue: CutsceneCue) => void;
}

const locations = ['Sunny Foothills', 'Mt. Blunder', 'Mt. Wipeout', 'Mt. Sizzle', 'Mt. Mirage', 'Mt. Audacity'];
const credits = [
  ['Starring', 'Gary'],
  ['Emotional support', 'The Nervous Sun'],
  ['Health & safety', 'Nobody'],
  ['Legal representation', 'Heaven HR'],
  ['Stunt double', 'Also Gary'],
  ['Guardian angel', 'You'],
];

function caption(state: CinematicFrameState, data: EndingCutsceneData, reduced: boolean) {
  const t = state.time;
  const windAt = state.waitResponses['breeze'] ?? Infinity;
  const say = (text: string, style = '') => '<div class="ec-say ' + style + '">' + text + '</div>';
  if (t < 7) return t > 4.35 && t < 6.74 ? say('wow.') : '';
  if (t < 19) {
    const n = Math.min(locations.length - 1, Math.floor((t - 7) / 2));
    return '<div class="ec-place"><small>FIELD NOTES &nbsp; / &nbsp; 0' + (n + 1) + '</small>' + locations[n] + '</div>';
  }
  if (t < 34) {
    if (state.activeWait?.id === 'breeze') return '';
    if (t >= 24 && t < 26) return say('are you still there?', 'ec-ask');
    if (t >= 31.2 && t < 33.8) return say('thank u.', reduced ? 'ec-ask' : 'ec-close');
    if (t >= windAt + 0.54 && t < windAt + 2.05) return say('i knew it!!', t < 29 || reduced ? 'ec-ask' : 'ec-close');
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
    return '<div class="ec-cast">' + credits.slice(pair, pair + 2).map(([role, name]) =>
      '<small>' + role + '</small><strong>' + name + '</strong>').join('') + '</div>';
  }
  if (t < 53) return '<div class="ec-end">KEEP GARY ALIVE<small>Thanks for looking after him.</small></div>';
  if (t < 53.7) return '';
  if (t < 56) return say('?', 'ec-alert');
  if (t < 57.45) return say('! MOON!! HUG!!', 'ec-alert ec-danger');
  if (t < 59.5) return '';
  return '<div class="ec-file ec-next-case"><small>HEAVEN HR &nbsp; / &nbsp; CASE 007</small><strong>Mt. Lunacy</strong>384,400 km</div>';
}

/**
 * Legacy adapter keeping EndingCutscene's public API while delegating all playback,
 * canvas borrowing, controls, focus management, seeking, and cleanup to CinematicPlayer.
 */
export class EndingCutscene {
  private readonly player: CinematicPlayer;

  constructor(parent: HTMLElement, private readonly hooks: EndingCutsceneHooks) {
    this.player = new CinematicPlayer(parent, {
      canvas: hooks.canvas,
      onMusic: hooks.onMusic,
      onStopMusic: hooks.onStopMusic,
      onCue: (event) => hooks.onCue(event.cue as CutsceneCue),
    });
  }

  get isOpen() {
    return this.player.isOpen;
  }

  get currentScene() {
    return this.player.currentScene;
  }

  get currentTime() {
    return this.player.currentTime;
  }

  play(data: EndingCutsceneData, done: () => void, startScene = 0) {
    const reduced = this.hooks.isReducedMotion();
    const adapter = new EndingTimeline();
    const def: CinematicDefinition<CinematicContext> = {
      id: '006C',
      title: 'One last miracle',
      ariaLabel: 'One last miracle',
      duration: endTime,
      musicEnd,
      chapters: chapters.map((c, i) => ({
        id: `006C-ch${i}`,
        name: c.name,
        start: c.start,
        end: i + 1 < chapters.length ? chapters[i + 1].start : endTime,
      })),
      cues: cues.map(([at, cue]) => ({ at, cue, kind: 'sfx' as const })),
      waits: [
        {
          id: 'breeze',
          start: 26,
          timeoutAt: 29,
          prompt: 'Send a gentle breeze',
          keyLabel: 'Space',
          actionCue: 'breeze',
          emitOnRespond: true,
        },
      ],
      audioOffset: (time) => (time >= musicEnd ? null : time),
      createScene: () => {
        const film = this.hooks.createFilm(data, reduced);
        return {
          draw: (state) => {
            adapter.time = state.time;
            adapter.windAt = state.waitResponses['breeze'] ?? Infinity;
            film.draw(adapter);
          },
          dispose: () => film.dispose(),
        };
      },
      caption: (state) => caption(state, data, reduced),
      veilOpacity: ({ time: t }) => Math.max(0, 1 - t * 3, 1 - Math.abs(53 - t) * 2.3, (t - 61.5) * 2),
    };
    this.player.play(
      def,
      {
        skinId: data.skinId,
        pennant: data.pennant,
        mountainsCleared: data.mountainsCleared,
        totalMountains: data.totalMountains,
        totalShrines: data.totalShrines,
        totalDeaths: data.totalDeaths,
        totalSaves: data.totalSaves,
        reducedMotion: reduced,
      },
      {
        startScene,
        onDone: done,
        onError: () => done(),
      },
    );
  }

  goToScene(index: number) {
    this.player.goToScene(index);
  }

  seekTime(seconds: number) {
    this.player.seekTime(seconds);
  }

  togglePause() {
    return this.player.togglePause();
  }

  advance() {
    this.player.advance();
  }

  skip() {
    this.player.skip();
  }

  destroy() {
    this.player.destroy();
  }
}

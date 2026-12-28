import type { GarySkinId } from '../sim/citations';
import type { MusicTrack } from '../audio/samples';

/** Music directive returned by a cinematic timeline for looping beds, timed scores, or silence. */
export interface FilmMusicSpec {
  readonly track: MusicTrack;
  /** Seek offset in seconds for exact-timed non-looping film cues. */
  readonly offset?: number;
  /** True for reusable seamless loop beds; false (default) for exact-timed film cues. */
  readonly loop?: boolean;
  /** Optional fade duration (seconds) when transitioning into this track. */
  readonly fade?: number;
}

/** Stable identifier for a registered cinematic (e.g. '001A', '006C', or custom dev fixtures). */
export type CinematicId = string;

/** Playback intent determines eligibility, handled-film recording, and failure recovery. */
export type CinematicKind = 'opening' | 'closing' | 'replay' | 'preview';

export interface CinematicShot {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly label?: string;
}

export interface CinematicChapter {
  readonly id: string;
  readonly name: string;
  readonly start: number;
  readonly end: number;
  readonly shots?: readonly CinematicShot[];
}

export interface CinematicCueDef {
  readonly at: number;
  readonly cue: string;
  /** Optional channel hint; defaults to 'sfx'. */
  readonly kind?: 'sfx' | 'music' | 'custom';
}

export interface CinematicWaitBeat {
  readonly id: string;
  readonly start: number;
  readonly timeoutAt: number;
  readonly prompt: string;
  readonly keyLabel?: string;
  /** Cue emitted when the beat resolves via timeout (or action if emitOnRespond is true). */
  readonly actionCue?: string;
  readonly emitOnRespond?: boolean;
}

export interface CinematicCaption {
  readonly html: string;
  /** Accessible speaker or sound description when helpful. */
  readonly ariaText?: string;
  /** Keep 'off' during rapid counters or repeated states to avoid duplicate announcements. */
  readonly ariaLive?: 'polite' | 'off';
}

/** Dynamic snapshot captured before a cinematic opens. Never mutates live career/sim state. */
export interface CinematicContext {
  skinId: GarySkinId;
  pennant?: number;
  mountainsCleared: number;
  totalMountains: number;
  totalShrines: number;
  totalDeaths: number;
  fromPorch?: boolean;
  citations?: readonly string[];
  totalSaves: number;
  reducedMotion: boolean;
  isPreview?: boolean;
  isManualReplay?: boolean;
}

/** Immutable view of timeline state passed to scene renderers and caption builders each frame. */
export interface CinematicFrameState {
  readonly time: number;
  readonly duration: number;
  readonly chapter: number;
  readonly chapterDef: CinematicChapter;
  readonly shotIndex: number;
  readonly paused: boolean;
  readonly speed: number;
  readonly reducedMotion: boolean;
  readonly activeWait: CinematicWaitBeat | null;
  readonly waitResponses: Readonly<Record<string, number>>;
}

export interface CinematicSceneHandle {
  draw(state: CinematicFrameState): void;
  dispose(): void;
}

/** Authored definition of one seekable, chaptered cinematic. */
export interface CinematicDefinition<TContext extends CinematicContext = CinematicContext> {
  readonly id: CinematicId;
  readonly title: string;
  readonly ariaLabel?: string;
  readonly duration: number;
  readonly chapters: readonly CinematicChapter[];
  readonly cues: readonly CinematicCueDef[];
  readonly waits?: readonly CinematicWaitBeat[];
  /** Optional timestamp (seconds) after which film music stops while SFX/captions continue. */
  readonly musicEnd?: number;
  /** Optional CSS root class appended onto the player overlay (e.g. legacy styling hooks). */
  readonly rootClass?: string;
  /** Return music seek offset (seconds) for a given timeline time, or null when music should be silent. */
  audioOffset?: (time: number) => number | null;
  /** Return a multi-track film music directive for the current timeline time, or null for intentional silence. */
  music?: (time: number) => FilmMusicSpec | null;
  /** Optional async lazy-loading/preparation hook run before the canvas is borrowed. */
  prepare?: (ctx: TContext, signal: AbortSignal) => Promise<void> | void;
  /** Create the isolated scene renderer/animator attached to the borrowed stage. */
  createScene: (ctx: TContext, stage: HTMLElement) => CinematicSceneHandle;
  /** Build live HTML caption markup for the current frame state. */
  caption: (state: CinematicFrameState, ctx: TContext) => string | CinematicCaption;
  /** Optional transition veil opacity [0..1] for cuts/fades. */
  veilOpacity?: (state: CinematicFrameState) => number;
}

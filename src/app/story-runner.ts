import type { GameAudio } from '../audio/game-audio';
import type { CinematicContext } from '../cinematics/types';
import type { GarySkinId } from '../sim/citations';
import { LEVELS } from '../sim/level';
import type { Sim } from '../sim/sim';
import { isStoryCaseId } from '../sim/story-state';
import { buildPreviewPromotions, type CeremonyPreviewPreset } from '../ui/promotion-payload';
import { isCareerProgressionAllowed, isStoryCinematicAllowed } from './mode-policy';
import type { ClimbSessionDeps, ClimbSessionRuntime } from './climb-session-types';

export const ENDING_CINEMATIC_ID = '006C';

/** Bridge to live ClimbSession state used by story/cinematic/ceremony orchestration helpers. */
export interface StoryRunnerHost {
  readonly deps: ClimbSessionDeps;
  requireRuntime(): ClimbSessionRuntime;
  getActiveClimbSkin(): GarySkinId;
  getCareerEligible(): boolean;
  getSim(): Sim;
  isRequisitionOpen(): boolean;
  getCeremonyOwner(): (() => void) | null;
  setCeremonyOwner(owner: (() => void) | null): void;
}

/** Register all lazy story chapter cinematics with the StoryDirector registry. */
export function registerStoryChapters(host: StoryRunnerHost): void {
  const rt = host.requireRuntime();
  const prepTrack = (track: Parameters<GameAudio['prepareTrack']>[0]) =>
    host.deps.audio.prepareTrack(track);
  const foothillsReels = [
    ['001A', 'First Day at Heaven HR', 15],
    ['001B', 'Gary’s Big Idea', 20],
    ['001C', 'Almost There', 15],
  ] as const;
  for (const [id, title, duration] of foothillsReels) {
    rt.storyDirector.registry.registerLazy({ id, title, duration }, async () => {
      const { foothills } = await import('../cinematics/foothills');
      return foothills(rt.renderer.renderer, id, undefined, prepTrack);
    });
  }
  const reserveReels = [
    ['002A', 'Closed for a Reason', 12],
    ['002B', 'Divine Intervention', 20],
    ['003A', 'Proper Equipment', 15],
    ['003B', 'Someone There?', 25],
  ] as const;
  for (const [id, title, duration] of reserveReels) {
    rt.storyDirector.registry.registerLazy({ id, title, duration }, async () => {
      const { reserve } = await import('../cinematics/reserve');
      return reserve(rt.renderer.renderer, id, prepTrack);
    });
  }
  const escalationReels = [
    ['004A', 'Luxury Accommodation', 18],
    ['004B', 'Performance Review', 25],
    ['005A', 'The Way Upstairs', 20],
    ['005B', 'The Door', 35],
  ] as const;
  for (const [id, title, duration] of escalationReels) {
    rt.storyDirector.registry.registerLazy({ id, title, duration }, async () => {
      const { escalation } = await import('../cinematics/escalation');
      return escalation(rt.renderer.renderer, id, prepTrack);
    });
  }
  const finaleReels = [
    ['006A', 'Please Take a Number', 30],
    ['006B', 'The Sun’s Front Porch', 18],
  ] as const;
  for (const [id, title, duration] of finaleReels) {
    rt.storyDirector.registry.registerLazy({ id, title, duration }, async () => {
      const { finale } = await import('../cinematics/finale');
      return finale(rt.renderer.renderer, id, prepTrack);
    });
  }
  rt.storyDirector.registry.registerLazy(
    { id: ENDING_CINEMATIC_ID, title: 'One last miracle (Mt. Audacity)', duration: 62 },
    async () => {
      const { createEndingDefinition } = await import('../cinematics/ending-definition');
      return createEndingDefinition(
        () => rt.renderer.renderer,
        () => host.deps.audio.prepareEnding(),
      );
    },
  );
}

export function freshEligible(host: StoryRunnerHost): boolean {
  return (
    host.deps.canRecordClean &&
    !host.deps.getDebugTools()?.tainted &&
    !host.deps.editor.customLevelDef &&
    !host.deps.editor.editor
  );
}

export function canRecordStory(host: StoryRunnerHost): boolean {
  const ed = host.deps.editor;
  const sim = host.getSim();
  return (
    freshEligible(host) &&
    isStoryCinematicAllowed(sim, {
      isCustom: Boolean(ed.activeCustomDoc || ed.activeCommunityCourse),
      isPlaytesting: ed.isPlaytesting,
    })
  );
}

export function eligibleCampaignClimb(host: StoryRunnerHost): boolean {
  const ed = host.deps.editor;
  const sim = host.getSim();
  return (
    isStoryCaseId(sim.level.id) &&
    sim.mode === 'casual' &&
    isCareerProgressionAllowed(sim, {
      isCustom: Boolean(ed.activeCommunityCourse || ed.activeCustomDoc),
      isPlaytesting: ed.isPlaytesting,
    }) &&
    host.getCareerEligible() &&
    freshEligible(host)
  );
}

export function chapter(host: StoryRunnerHost) {
  if (!eligibleCampaignClimb(host)) return;
  return host.getSim().level.chapter;
}

export function buildCinematicContext(
  host: StoryRunnerHost,
  opts?: {
    isPreview?: boolean;
    isManualReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  },
): CinematicContext {
  const careerState = host.deps.career.value;
  const replay = Boolean(opts?.isManualReplay);
  const skinId = opts?.skinOverride ?? (replay ? careerState.equippedSkin : host.getActiveClimbSkin());
  return {
    skinId,
    pennant:
      !opts?.skinOverride && skinId === host.deps.career.equippedSkin
        ? host.deps.career.collection?.color
        : undefined,
    mountainsCleared: careerState.campaignClears.length,
    citations: careerState.unlockedCitations.slice(-4),
    totalMountains: LEVELS.length,
    totalShrines: careerState.totalShrines,
    totalDeaths: careerState.totalDeaths,
    totalSaves: careerState.totalClutchSaves,
    reducedMotion: opts?.forceReducedMotion || host.deps.reducedMotion(),
    isPreview: Boolean(opts?.isPreview),
    isManualReplay: Boolean(opts?.isManualReplay),
  };
}

export function playEndingCutscene(
  host: StoryRunnerHost,
  opts?: {
    onDone?: () => void;
    scene?: number;
    isPreview?: boolean;
    isReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  },
): void {
  const rt = host.requireRuntime();
  const ed = host.deps.editor;
  const sim = host.getSim();
  const isCasualCampaign =
    sim.mode === 'casual' &&
    isStoryCinematicAllowed(sim, {
      isCustom: Boolean(ed.activeCustomDoc || ed.activeCommunityCourse),
      isPlaytesting: ed.isPlaytesting,
    });
  const kind = opts?.isPreview ? 'preview' : opts?.isReplay ? 'replay' : 'closing';
  void rt.storyDirector.playById(ENDING_CINEMATIC_ID, {
    kind,
    context: buildCinematicContext(host, {
      isPreview: opts?.isPreview,
      isManualReplay: opts?.isReplay,
      skinOverride: opts?.skinOverride,
      forceReducedMotion: opts?.forceReducedMotion,
    }),
    startScene: opts?.scene ?? 0,
    restoreFocus: kind !== 'closing',
    isCasualCampaign,
    isEligible: host.getCareerEligible(),
    onDone: () => {
      opts?.onDone?.();
    },
  });
}

/** Console/debug facade for the ending cutscene player exposed on `window.__game`. */
export function createEndingCutsceneHandle(host: StoryRunnerHost) {
  const rt = host.requireRuntime();
  return {
    get isOpen() { return rt.storyDirector.isFilmOpen; },
    get currentScene() { return rt.storyDirector.player.currentScene; },
    get currentTime() { return rt.storyDirector.player.currentTime; },
    goToScene: (index: number) => rt.storyDirector.player.goToScene(index),
    seekTime: (seconds: number) => rt.storyDirector.player.seekTime(seconds),
    togglePause: () => rt.storyDirector.player.togglePause(),
    advance: () => rt.storyDirector.player.advance(),
    skip: () => rt.storyDirector.player.skip(),
    destroy: () => rt.storyDirector.cancelAll(),
  };
}

type GardenSetModule = typeof import('../render/story/garden-set');
let gardenSetPromise: Promise<GardenSetModule> | null = null;

function loadGardenSet(): Promise<GardenSetModule> {
  if (!gardenSetPromise) {
    gardenSetPromise = import('../render/story/garden-set').catch((err) => {
      gardenSetPromise = null;
      throw err;
    });
  }
  return gardenSetPromise;
}

export async function openArchives(host: StoryRunnerHost, onRedraw: () => void): Promise<void> {
  const rt = host.requireRuntime();
  let openArchivesModal: typeof import('../ui/first-case').openArchives;
  let gardenSet: GardenSetModule;
  try {
    [{ openArchives: openArchivesModal }, gardenSet] = await Promise.all([
      import('../ui/first-case'),
      loadGardenSet(),
    ]);
  } catch (err) {
    console.error('Failed to open archives:', err);
    return;
  }
  if (!rt.title.titleIsActive() || rt.storyDirector.isBusy || document.querySelector('dialog.first-case')) return;
  openArchivesModal(
    host.deps.career,
    rt.storyDirector.registry,
    rt.pause.getAllBests(),
    rt.pause.getAllSprintBests(),
    (ids, done) => {
      const context = buildCinematicContext(host, { isManualReplay: true });
      const finish = (failed = false, cancelled = false) => { onRedraw(); done(failed, cancelled); };
      const play = (index: number) => {
        const id = ids[index];
        if (!id) { finish(); return; }
        void rt.storyDirector.playById(id, {
          kind: 'replay',
          context: { ...context, fromPorch: ids[index - 1] === '006B' },
          restoreFocus: false,
          hasNextFilm: index < ids.length - 1,
          onDone: () => play(index + 1),
          onSkip: () => finish(),
          onCancel: () => finish(false, true),
          onError: () => finish(true),
        });
      };
      play(0);
    },
    () => host.deps.audio.menu.play('paper'),
    { drawing: gardenSet.drawing, leaflet: gardenSet.leaflet, snapshot: gardenSet.snapshot },
  );
}

export function releaseCeremony(host: StoryRunnerHost): void {
  const release = host.getCeremonyOwner();
  if (!release) return;
  host.setCeremonyOwner(null);
  release();
}

export function playPromotionPreview(
  host: StoryRunnerHost,
  preset: CeremonyPreviewPreset,
  forceReducedMotion = false,
): void {
  const rt = host.requireRuntime();
  releaseCeremony(host);
  rt.promotionCeremony.destroy();
  const wasPaused = rt.pause.paused;
  const fakePromotions = buildPreviewPromotions(preset);
  host.setCeremonyOwner(rt.storyDirector.beginCeremony(() => rt.promotionCeremony.destroy()));
  rt.promotionCeremony.play(
    fakePromotions,
    () => {
      releaseCeremony(host);
      host.deps.resetClock();
      rt.input.paused =
        wasPaused ||
        rt.pause.paused ||
        host.deps.restartWipe.covering ||
        host.isRequisitionOpen();
    },
    { preview: true, forceReducedMotion },
  );
}

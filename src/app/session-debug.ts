import type { CinematicContext } from '../cinematics/types';
import type { GarySkinId } from '../sim/citations';
import { resolveLevelId, type GameMode } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import type { Modifiers, Sim } from '../sim/sim';
import type { TimeScale } from '../ui/debug-tools';
import type { CeremonyPreviewPreset } from '../ui/promotion-ceremony';
import type { ClimbSessionDeps, ClimbSessionRuntime } from './climb-session-types';

export interface DebugHooksSession {
  sim: Sim;
  mode: GameMode;
  modifiers: Modifiers;
  debugTimeScale: TimeScale;
  debugFrozen: boolean;
  recordEligible: boolean;
  careerEligible: boolean;
  setDebugRun(nextLevelId: string, nextMode: GameMode, official: boolean): void;
  setFrozen(frozen: boolean): void;
  stepOneTick(): void;
  playPromotionPreview(preset: CeremonyPreviewPreset, forceReducedMotion?: boolean): void;
  buildCinematicContext(opts?: {
    isPreview?: boolean;
    isManualReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  }): CinematicContext;
}

export interface DebugRunSession {
  levelId: string;
  climbStart: number | undefined;
  mode: GameMode;
  modifiers: Modifiers;
  loadout: readonly PowerKind[] | undefined;
  recordEligible: boolean;
  careerEligible: boolean;
  clearMatch(): void;
  resetClimbState(): void;
}

export interface SkipAudacityFinaleSession {
  summitAt: number | null;
  skipSummitSummary: boolean;
  skipped3DFinale: boolean;
}

/** Debug-tools callbacks wired to the active climb session (no static import of debug-tools). */
export function debugHooks(
  session: DebugHooksSession,
  rt: ClimbSessionRuntime,
  onTaintEditor: () => void,
) {
  return {
    getSim: () => session.sim,
    taint: () => {
      session.recordEligible = false;
      session.careerEligible = false;
      session.sim.tainted = true;
      onTaintEditor();
    },
    getTimeScale: () => session.debugTimeScale,
    setTimeScale: (scale: TimeScale) => { session.debugTimeScale = scale; },
    isFrozen: () => session.debugFrozen,
    setFrozen: (frozen: boolean) => session.setFrozen(frozen),
    stepOneTick: () => session.stepOneTick(),
    selectLevel: (nextLevelId: string) =>
      session.setDebugRun(nextLevelId, session.mode, Boolean(session.modifiers.ironGary)),
    selectMode: (nextMode: GameMode, official: boolean) =>
      session.setDebugRun(session.sim.level.id, nextMode, official),
    previewPromotion: (preset: CeremonyPreviewPreset, forceReduced?: boolean) => {
      session.recordEligible = false;
      session.careerEligible = false;
      session.playPromotionPreview(preset, forceReduced);
    },
    previewStory: ({ filmId, skinOverride, reducedMotion: forceReduced, startScene }: {
      filmId: string;
      skinOverride?: GarySkinId | null;
      reducedMotion?: boolean;
      startScene?: number;
    }) => {
      session.recordEligible = false;
      session.careerEligible = false;
      return rt.storyDirector.playById(filmId, {
        kind: 'preview',
        context: session.buildCinematicContext({ isPreview: true, skinOverride, forceReducedMotion: forceReduced }),
        startScene: startScene ?? 0,
        restoreFocus: true,
      });
    },
  };
}

export function setDebugRun(
  session: DebugRunSession,
  deps: ClimbSessionDeps,
  rt: ClimbSessionRuntime,
  nextLevelId: string,
  nextMode: GameMode,
  official: boolean,
): void {
  deps.editor.closeEditorIfOpen();
  deps.editor.clearCustomCourse();
  deps.restartWipe.cancel();
  rt.input.paused = rt.pause.paused;
  rt.title.clearTitleQuip();
  rt.title.disposeTitle();
  const prevLevelId = session.levelId;
  session.levelId = resolveLevelId(nextLevelId);
  session.climbStart = undefined;
  session.clearMatch();
  rt.pause.clearCoopInput?.();
  session.mode = nextMode;
  session.modifiers = nextMode === 'sprint' && official ? { ironGary: true } : {};
  if (session.levelId !== prevLevelId) session.loadout = rt.pause.getLoadout(session.levelId);
  session.recordEligible = false;
  session.careerEligible = false;
  rt.pause.selectLevel(session.levelId);
  session.resetClimbState();
  rt.pause.resume();
}

export function skipAudacityFinale(
  session: SkipAudacityFinaleSession,
  rt: ClimbSessionRuntime | null,
  deps: ClimbSessionDeps,
): void {
  if (
    !rt ||
    session.summitAt === null ||
    rt.pause.paused ||
    rt.pause.onTitleScreen ||
    rt.pause.isLoading ||
    deps.restartWipe.covering ||
    rt.storyDirector.isFilmOpen
  ) {
    return;
  }
  session.summitAt = null;
  session.skipSummitSummary = true;
  session.skipped3DFinale = true;
}

import type { FilmPlaybackMode } from '../ui/settings';

export interface FilmEligibilityInput {
  readonly filmMode: FilmPlaybackMode;
  readonly filmId: string;
  readonly implemented: boolean;
  readonly isCasualCampaign: boolean;
  readonly isEligible: boolean;
  readonly handledFilms: readonly string[];
  readonly isQuickRestart?: boolean;
  readonly isReplay?: boolean;
  readonly isPreview?: boolean;
}

export interface FilmEligibilityDecision {
  readonly play: boolean;
  /** Whether the caller should record `filmId` as handled when suppressed by preference. */
  readonly markHandledOnSkip: boolean;
  readonly reason:
    | 'manual-replay'
    | 'preview'
    | 'unimplemented'
    | 'ineligible-mode'
    | 'quick-restart'
    | 'preference-skip'
    | 'already-handled'
    | 'first-visit'
    | 'always-mode';
}

/**
 * Pure policy deciding whether a cinematic plays automatically and whether it records handled state.
 * Guarantees:
 * - Manual replays & developer previews always play without mutating handled films.
 * - Unimplemented films and non-casual/ineligible runs never play and never mark handledFilms.
 * - Quick restarts/deaths never replay intros, even when filmMode is 'always'.
 */
export function evaluateFilmEligibility(input: FilmEligibilityInput): FilmEligibilityDecision {
  if (input.isPreview) {
    return { play: true, markHandledOnSkip: false, reason: 'preview' };
  }
  if (input.isReplay) {
    return { play: true, markHandledOnSkip: false, reason: 'manual-replay' };
  }
  if (!input.implemented) {
    return { play: false, markHandledOnSkip: false, reason: 'unimplemented' };
  }
  if (!input.isCasualCampaign || !input.isEligible) {
    return { play: false, markHandledOnSkip: false, reason: 'ineligible-mode' };
  }
  if (input.isQuickRestart) {
    return { play: false, markHandledOnSkip: false, reason: 'quick-restart' };
  }
  if (input.filmMode === 'skip') {
    return { play: false, markHandledOnSkip: true, reason: 'preference-skip' };
  }
  if (input.filmMode === 'always') {
    return { play: true, markHandledOnSkip: false, reason: 'always-mode' };
  }
  if (input.handledFilms.includes(input.filmId)) {
    return { play: false, markHandledOnSkip: false, reason: 'already-handled' };
  }
  return { play: true, markHandledOnSkip: false, reason: 'first-visit' };
}

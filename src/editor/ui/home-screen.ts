import { EditorWelcomeView } from '../ui-welcome';
import type { EditorUiCallbacks } from './types';

export interface HomeScreenDeps {
  cb: EditorUiCallbacks;
  modalCard: HTMLElement;
  openBlueprints: () => void;
  openImport: () => void;
}

export function createEditorHomeScreen(deps: HomeScreenDeps): EditorWelcomeView {
  return new EditorWelcomeView({
    onNewMountain: () => deps.cb.onNewMountain(),
    onContinueEditing: () => deps.cb.onContinueEditing(),
    onOpenBlueprints: () => deps.openBlueprints(),
    onOpenTemplates: () => {
      deps.openBlueprints();
      window.requestAnimationFrame(() => {
        const section = deps.modalCard.querySelector<HTMLElement>('[data-section="templates"]');
        section?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
    },
    onOpenImport: () => deps.openImport(),
    onStartOrientation: () => deps.cb.onStartOrientation(),
    onExit: () => deps.cb.onExit(),
    onCue: (cue) => deps.cb.onCue?.(cue),
  });
}

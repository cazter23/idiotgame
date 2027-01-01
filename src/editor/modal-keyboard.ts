import { isEditableElement as isEditableTarget } from './utils';

/**
 * Capture-phase keydown behavior while an editor modal is open.
 * Escape dismisses/blurs; other keys inside the modal card pass through to the
 * modal's own controls while keys outside it are swallowed before editor shortcuts.
 */
export function handleModalKeyDown(
  event: KeyboardEvent,
  modalCard: HTMLElement,
  cancelModal: () => void,
): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (isEditableTarget(event.target) && event.target instanceof HTMLElement) {
      event.target.blur();
    } else {
      cancelModal();
    }
    return;
  }
  const isNode =
    typeof Node !== 'undefined'
      ? event.target instanceof Node
      : Boolean(event.target && typeof (event.target as { nodeType?: unknown }).nodeType === 'number');
  if (isNode && modalCard.contains(event.target as Node)) return;
  event.stopImmediatePropagation();
}

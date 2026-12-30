import { directionForKey, focusInDirection, isTypingTarget, type NavDirection } from '../menu-nav';
import type { LevelsView } from '../levels-view';
import { isSprintGuideOpen } from '../sprint-guide';
import type { MenuView } from './pause-dom';

export interface PauseNavContext {
  isEditorActive: () => boolean;
  isCutsceneActive: () => boolean;
  isStarting: () => boolean;
  isCapturingKey: () => boolean;
  menuView: () => MenuView | null;
  levels: LevelsView;
  views: Record<MenuView, HTMLElement>;
  firstButton: Record<MenuView, HTMLButtonElement>;
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!isTypingTarget(target)) return false;
  const node = target as { tagName?: string; type?: string };
  const isInput =
    (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) ||
    node.tagName?.toUpperCase() === 'INPUT';
  if (isInput && (node.type === 'range' || node.type === 'checkbox' || node.type === 'radio')) {
    return false;
  }
  return true;
}

export function isInsideArchives(target: EventTarget | null): boolean {
  if (target instanceof Element && target.closest('.first-case')) return true;
  const active = document.activeElement;
  if (active instanceof Element && active.closest('.first-case')) return true;
  return Boolean(document.querySelector?.('dialog.first-case[open]'));
}

/** WASD/arrow focus navigation for the visible menu overlay. */
export function onNavKey(event: KeyboardEvent, ctx: PauseNavContext) {
  if (event.target instanceof Element && event.target.closest('.first-case')) return;
  if (isSprintGuideOpen()) return;
  if (ctx.isEditorActive() || ctx.isCutsceneActive() || ctx.isStarting() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (ctx.isCapturingKey()) return;
  const view = ctx.menuView();
  if (!view) return;
  const target = event.target;
  if (isTextEntryTarget(target)) return;
  const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
  const direction = directionForKey(key);
  if (!direction) return;

  // The tab strips handle selection themselves before the spatial navigation fallback.
  if (target instanceof Element && target.closest('.settings-tab') &&
      (direction === 'up' || direction === 'down')) return;
  if (
    target instanceof Element &&
    target.closest('.wardrobe-cat-tab, .wardrobe-power-subtab, .wardrobe-filter-tab, .comm-tab') &&
    (key === 'a' || key === 'd' || key === 'arrowleft' || key === 'arrowright')
  ) {
    return;
  }
  if (adjustMenuControl(event, view, direction)) return;

  if (view === 'levels' && (direction === 'left' || direction === 'right')) {
    const focused = document.activeElement instanceof Element ? document.activeElement : target;
    if (ctx.levels.isMapTarget(focused)) {
      event.preventDefault();
      ctx.levels.stepLevel(direction === 'left' ? -1 : 1);
      return;
    }
  }

  event.preventDefault();
  moveMenuFocus(view, direction, ctx.views, ctx.firstButton);
}

/** A/D on sliders, toggles and segmented radios adjusts the value instead of moving focus. */
export function adjustMenuControl(event: KeyboardEvent, view: MenuView, direction: NavDirection): boolean {
  if (direction !== 'left' && direction !== 'right') return false;
  const target = event.target;
  if (view === 'challenges') {
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      event.preventDefault();
      setCheckbox(target, direction === 'right');
      return true;
    }
    return false;
  }
  if (view !== 'settings' || !(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement && target.type === 'range') {
    event.preventDefault();
    nudgeSlider(target, direction === 'right' ? 5 : -5);
    return true;
  }
  if (target instanceof HTMLInputElement && target.type === 'checkbox') {
    event.preventDefault();
    setCheckbox(target, direction === 'right');
    return true;
  }
  const group = target.closest<HTMLElement>('[role="radiogroup"]');
  const radio = target.closest<HTMLButtonElement>('[role="radio"]');
  if (group && radio) {
    event.preventDefault();
    if (!event.repeat) stepRadioGroup(group, radio, direction === 'right' ? 1 : -1);
    return true;
  }
  return false;
}

export function setCheckbox(input: HTMLInputElement, checked: boolean) {
  if (input.checked !== checked) input.click();
}

export function nudgeSlider(input: HTMLInputElement, deltaPct: number) {
  const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(input.value);
  const next = Math.min(100, Math.max(0, Math.round(current) + deltaPct));
  if (next === current) return;
  input.value = String(next);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function stepRadioGroup(group: HTMLElement, current: HTMLButtonElement, step: number) {
  const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
    .filter((radio) => !radio.hidden && !radio.disabled);
  if (!radios.length) return;
  const index = radios.indexOf(current);
  if (index < 0) return;
  const next = radios[(index + step + radios.length) % radios.length];
  next.click();
  next.focus();
}

export function moveMenuFocus(
  view: MenuView,
  direction: NavDirection,
  views: Record<MenuView, HTMLElement>,
  firstButton: Record<MenuView, HTMLButtonElement>,
) {
  let root = views[view];
  let fallback: HTMLElement = firstButton[view];
  if (view === 'community') {
    const drawer = root.querySelector<HTMLElement>('.comm-drawer-host:not([hidden])');
    if (drawer) {
      root = drawer;
      fallback = drawer.querySelector<HTMLElement>('button, [tabindex="0"]') ?? fallback;
    }
  }
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !root.contains(active)) {
    fallback.focus();
    return;
  }
  focusInDirection(root, direction, fallback);
}

export type NavDirection = 'up' | 'down' | 'left' | 'right';

export interface NavBox {
  id: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const AXIS_EPSILON = 1;

/** Maps WASD and arrow keys to a menu movement direction. */
export function directionForKey(rawKey: string): NavDirection | null {
  switch (rawKey === ' ' ? ' ' : rawKey.toLowerCase()) {
    case 'w':
    case 'arrowup':
      return 'up';
    case 's':
    case 'arrowdown':
      return 'down';
    case 'a':
    case 'arrowleft':
      return 'left';
    case 'd':
    case 'arrowright':
      return 'right';
    default:
      return null;
  }
}

/**
 * Picks the nearest focusable box in the requested direction using screen geometry.
 * Boxes already on the same row or column win over diagonal candidates.
 */
export function pickNavTarget(
  boxes: readonly NavBox[],
  current: NavBox,
  direction: NavDirection,
): number | null {
  const cx = (current.left + current.right) / 2;
  const cy = (current.top + current.bottom) / 2;
  let bestId: number | null = null;
  let bestScore = Infinity;

  for (const box of boxes) {
    if (box.id === current.id) continue;
    const bx = (box.left + box.right) / 2;
    const by = (box.top + box.bottom) / 2;
    let primary: number;
    let cross: number;
    let aligned: boolean;
    if (direction === 'left' || direction === 'right') {
      // Keep horizontal movement on the current row instead of hopping up to a distant control.
      if (box.top >= current.bottom || box.bottom <= current.top) continue;
      primary = direction === 'right' ? bx - cx : cx - bx;
      cross = Math.abs(by - cy);
      aligned = box.top <= cy && box.bottom >= cy;
    } else {
      primary = direction === 'down' ? by - cy : cy - by;
      cross = Math.abs(bx - cx);
      aligned = box.left <= cx && box.right >= cx;
    }
    if (primary <= AXIS_EPSILON) continue;

    // Vertical rows can sit far to the right of a tab, so distance down/up matters more than x alignment.
    const score = primary + cross * (aligned ? 0.3 : 0.5);
    if (score < bestScore - 0.001 || (Math.abs(score - bestScore) <= 0.001 && (bestId === null || box.id < bestId))) {
      bestScore = score;
      bestId = box.id;
    }
  }
  return bestId;
}

export const FOCUSABLE_SELECTOR = [
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'a[href]',
  '[tabindex]',
].join(',');

/** Returns true when a key event originates from a form control or editable region. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as {
    tagName?: string;
    isContentEditable?: boolean;
    matches?: (selector: string) => boolean;
  };
  if (node.isContentEditable) return true;
  const tag = node.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) return true;
  if (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement) return true;
  if (typeof HTMLSelectElement !== 'undefined' && target instanceof HTMLSelectElement) return true;
  if (typeof node.matches === 'function') {
    try {
      if (node.matches('input, textarea, select, [contenteditable="true"]')) return true;
    } catch {
      // Ignore selector errors from unusual fake/browser nodes.
    }
  }
  return false;
}

function isHiddenOrInert(el: HTMLElement): boolean {
  if (el.closest?.('[hidden], [inert]')) return true;
  // Walk .hidden / .inert properties as well so fake DOM elements without attribute matching behave identically.
  for (let current: { hidden?: boolean; inert?: boolean; parentNode?: unknown } | null = el;
    current;
    current = (current.parentNode as { hidden?: boolean; inert?: boolean; parentNode?: unknown } | null) ?? null) {
    if (current.hidden || current.inert) return true;
  }
  return false;
}

function isTabFocusable(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  if (el.tabIndex < 0) return false;
  if (isHiddenOrInert(el)) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function isVisibleFocusable(el: HTMLElement): boolean {
  if (el.matches('[data-nav-skip]')) return false;
  return isTabFocusable(el);
}

/**
 * Traps Tab / Shift+Tab focus within `container` using FOCUSABLE_SELECTOR.
 * Returns true if the event was handled.
 */
export function trapTabKey(event: KeyboardEvent, container: HTMLElement): boolean {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return false;
  const focusable = [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
    .filter((el) => isTabFocusable(el));
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const inside = active !== null && container.contains(active);
  const idx = inside ? focusable.indexOf(active) : -1;
  if (event.shiftKey) {
    if (!inside || idx <= 0) {
      event.preventDefault();
      focusable[focusable.length - 1].focus();
      return true;
    }
  } else if (!inside || idx < 0 || idx === focusable.length - 1) {
    event.preventDefault();
    focusable[0].focus();
    return true;
  }
  return false;
}

/**
 * Moves focus inside root to the nearest visible control in direction.
 * If focus is not on a control in root, focuses the fallback (or first control) instead.
 */
export function focusInDirection(root: HTMLElement, direction: NavDirection, fallback?: HTMLElement): boolean {
  const candidates: Array<{ el: HTMLElement; box: NavBox }> = [];
  for (const el of root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) {
    if (!isVisibleFocusable(el)) continue;
    const rect = el.getBoundingClientRect();
    candidates.push({
      el,
      box: {
        id: candidates.length,
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      },
    });
  }
  if (!candidates.length) return false;

  const active = document.activeElement;
  let current = candidates.find((candidate) => candidate.el === active);
  if (!current && active instanceof HTMLElement && root.contains(active) && active.matches('[data-nav-skip]')) {
    // Pointer-only extras like carousel arrows can still be the starting point for W/S.
    const rect = active.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      current = {
        el: active,
        box: { id: -1, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
      };
    }
  }
  if (!current) {
    const target = fallback && root.contains(fallback) && isVisibleFocusable(fallback) ? fallback : candidates[0].el;
    target.focus();
    return true;
  }

  const nextId = pickNavTarget(candidates.map((candidate) => candidate.box), current.box, direction);
  if (nextId === null) return false;
  const next = candidates.find((candidate) => candidate.box.id === nextId);
  if (!next) return false;
  next.el.focus();
  return true;
}

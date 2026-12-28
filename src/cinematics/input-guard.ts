/**
 * Input release guard across presentation boundaries (film → ceremony → results → gameplay).
 * Prevents a single held key or pointer click/press used to skip or dismiss one overlay from
 * immediately activating the next screen, dismissing a second sequence, or casting a power.
 */
export class InputReleaseGuard {
  private readonly heldKeys = new Set<string>();
  private readonly heldPointers = new Set<number>();
  private keyFallbackUntil = 0;
  private pointerFallbackUntil = 0;
  private attached = false;

  private readonly onKeyUp = (event: KeyboardEvent) => {
    const key = normalizeGuardKey(event.key);
    this.heldKeys.delete(key);
    if (this.heldKeys.size === 0) this.keyFallbackUntil = 0;
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    this.heldPointers.delete(event.pointerId);
    if (this.heldPointers.size === 0) this.pointerFallbackUntil = 0;
  };

  private readonly onBlur = () => {
    this.reset();
  };

  /** Begin guarding the currently pressed key or pointer until its matching release event. */
  arm(event?: { type?: string; key?: string; pointerId?: number }, now = performance.now()) {
    const ttlMs = 650;
    if (event?.key) {
      this.heldKeys.add(normalizeGuardKey(event.key));
      this.keyFallbackUntil = Math.max(this.keyFallbackUntil, now + ttlMs);
    } else if (event && typeof event.pointerId === 'number') {
      this.heldPointers.add(event.pointerId);
      this.pointerFallbackUntil = Math.max(this.pointerFallbackUntil, now + ttlMs);
    } else {
      // No specific event supplied (e.g. programmatic skip): block immediate boundary double-hits briefly.
      this.keyFallbackUntil = Math.max(this.keyFallbackUntil, now + 180);
      this.pointerFallbackUntil = Math.max(this.pointerFallbackUntil, now + 180);
    }
  }

  /** Also guard common confirm/skip keys without waiting on an event object. */
  armKeys(keys: readonly string[], now = performance.now()) {
    for (const k of keys) this.heldKeys.add(normalizeGuardKey(k));
    this.keyFallbackUntil = Math.max(this.keyFallbackUntil, now + 650);
  }

  shouldBlockKey(event: { key?: string; repeat?: boolean }, now = performance.now()): boolean {
    if (this.keyFallbackUntil > 0 && now >= this.keyFallbackUntil) {
      this.heldKeys.clear();
      this.keyFallbackUntil = 0;
      return false;
    }
    const key = normalizeGuardKey(event.key ?? '');
    if (this.heldKeys.has(key)) return true;
    return this.heldKeys.size === 0 && now < this.keyFallbackUntil;
  }

  shouldBlockPointer(event: { pointerId?: number }, now = performance.now()): boolean {
    if (this.pointerFallbackUntil > 0 && now >= this.pointerFallbackUntil) {
      this.heldPointers.clear();
      this.pointerFallbackUntil = 0;
      return false;
    }
    if (typeof event.pointerId === 'number' && this.heldPointers.has(event.pointerId)) return true;
    return this.heldPointers.size === 0 && now < this.pointerFallbackUntil;
  }

  get isGuarding(): boolean {
    const now = performance.now();
    return (
      (this.keyFallbackUntil > 0 && now < this.keyFallbackUntil) ||
      (this.pointerFallbackUntil > 0 && now < this.pointerFallbackUntil)
    );
  }

  reset() {
    this.heldKeys.clear();
    this.heldPointers.clear();
    this.keyFallbackUntil = 0;
    this.pointerFallbackUntil = 0;
  }

  attach() {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('pointerup', this.onPointerUp, true);
    window.addEventListener('pointercancel', this.onPointerUp, true);
    window.addEventListener('blur', this.onBlur);
  }

  detach() {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('pointerup', this.onPointerUp, true);
    window.removeEventListener('pointercancel', this.onPointerUp, true);
    window.removeEventListener('blur', this.onBlur);
    this.reset();
  }
}

function normalizeGuardKey(raw: string): string {
  return raw === ' ' ? ' ' : raw.toLowerCase();
}

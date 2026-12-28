import { BANK_TICK_MS, ISSUED_STAMP_MS, el, type WardrobeHooks } from './types';

/** Matches the Locker's reduced-motion check, allowing tests/callers to override it. */
export function prefersReducedMotion(hooks: WardrobeHooks): boolean {
  return hooks.prefersReducedMotion?.() ??
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** Owns the Locker's purchase stamp, Star Bank count-up, spark burst and cleanup timers. */
export class WardrobeFx {
  private bankPopTimer: number | undefined;
  private bankBurstTimer: number | undefined;
  private bankRafId: number | undefined;
  private issuedKey: string | null = null;
  private issuedTimer: number | undefined;
  private issuedStampEl: HTMLElement | null = null;
  private issuedCardBtn: HTMLElement | null = null;

  constructor(
    private readonly starBank: HTMLElement,
    private readonly starBurst: HTMLElement,
    private readonly hooks: WardrobeHooks,
    private readonly isOpen: () => boolean,
  ) {}

  get currentIssuedKey(): string | null {
    return this.issuedKey;
  }

  get isBankAnimating(): boolean {
    return this.bankRafId !== undefined;
  }

  setIssuedStampEl(stamp: HTMLElement | null) {
    this.issuedStampEl = stamp;
  }

  markIssuedCard(button: HTMLElement) {
    this.issuedCardBtn = button;
  }

  triggerIssuedStamp(key: string) {
    this.issuedKey = key;
    if (this.issuedTimer !== undefined) window.clearTimeout(this.issuedTimer);
    this.issuedTimer = window.setTimeout(() => {
      this.issuedKey = null;
      this.issuedTimer = undefined;
      this.issuedStampEl?.remove();
      this.issuedStampEl = null;
      this.issuedCardBtn?.classList.remove('is-issued');
      this.issuedCardBtn = null;
    }, ISSUED_STAMP_MS);
  }

  animateStarPurchase(fromStars: number, toStars: number) {
    if (this.bankRafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.bankRafId);
      this.bankRafId = undefined;
    }
    const reduced = prefersReducedMotion(this.hooks);
    if (reduced || typeof requestAnimationFrame !== 'function' || fromStars === toStars) {
      this.starBank.textContent = `★ ${toStars}`;
      return;
    }

    this.starBank.textContent = `★ ${fromStars}`;
    this.popStarBank();
    this.spawnStarBurst();
    const startAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const step = (now: number) => {
      const elapsed = Math.max(0, now - startAt);
      const u = Math.min(1, elapsed / BANK_TICK_MS);
      const eased = 1 - (1 - u) * (1 - u);
      const value = Math.round(fromStars + (toStars - fromStars) * eased);
      this.starBank.textContent = `★ ${value}`;
      if (u < 1 && this.isOpen()) {
        this.bankRafId = requestAnimationFrame(step);
      } else {
        this.starBank.textContent = `★ ${toStars}`;
        this.bankRafId = undefined;
      }
    };
    this.bankRafId = requestAnimationFrame(step);
  }

  popStarBank() {
    if (prefersReducedMotion(this.hooks)) return;
    this.starBank.classList.remove('is-pop');
    void this.starBank.offsetWidth;
    this.starBank.classList.add('is-pop');
    if (this.bankPopTimer !== undefined) window.clearTimeout(this.bankPopTimer);
    this.bankPopTimer = window.setTimeout(() => {
      this.starBank.classList.remove('is-pop');
      this.bankPopTimer = undefined;
    }, 340);
  }

  spawnStarBurst() {
    if (prefersReducedMotion(this.hooks)) return;
    this.starBurst.replaceChildren();
    const vectors: readonly [number, number][] = [
      [-32, -16],
      [-20, -28],
      [0, -30],
      [22, -26],
      [34, -12],
      [-24, 16],
      [24, 16],
    ];
    for (let i = 0; i < vectors.length; i++) {
      const [dx, dy] = vectors[i];
      const spark = el('span', 'locker-star-spark', this.starBurst);
      spark.textContent = '★';
      spark.style.setProperty('--dx', `${dx}px`);
      spark.style.setProperty('--dy', `${dy}px`);
      spark.style.setProperty('--delay', `${i * 18}ms`);
    }
    if (this.bankBurstTimer !== undefined) window.clearTimeout(this.bankBurstTimer);
    this.bankBurstTimer = window.setTimeout(() => {
      this.starBurst.replaceChildren();
      this.bankBurstTimer = undefined;
    }, 480);
  }

  clear() {
    if (this.bankPopTimer !== undefined) {
      window.clearTimeout(this.bankPopTimer);
      this.bankPopTimer = undefined;
    }
    if (this.bankBurstTimer !== undefined) {
      window.clearTimeout(this.bankBurstTimer);
      this.bankBurstTimer = undefined;
    }
    if (this.bankRafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.bankRafId);
      this.bankRafId = undefined;
    }
    if (this.issuedTimer !== undefined) {
      window.clearTimeout(this.issuedTimer);
      this.issuedTimer = undefined;
    }
    this.issuedKey = null;
    this.issuedStampEl?.remove();
    this.issuedStampEl = null;
    this.issuedCardBtn?.classList.remove('is-issued');
    this.issuedCardBtn = null;
    this.starBank.classList.remove('is-pop');
    this.starBurst.replaceChildren();
  }
}

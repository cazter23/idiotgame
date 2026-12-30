import { SKILL, SPRINT } from '../sim/config';
import { getLevel, type LevelEntry } from '../sim/level';
import { sprintMedalIcon } from './run-summary/helpers';
import { formatSprintTime } from './run-records';

export const SPRINT_GUIDE_SEEN_KEY = 'keep-gary-alive.sprint-guide-seen';

export interface SprintGuideOptions {
  /** Optional mountain currently selected, used to display its real medal targets. */
  levelId?: string;
  /** Optional SFX callback for open/close paper cues. */
  onCue?: (cue: 'paper' | 'stamp') => void;
  /** Optional element to return focus to when closed (defaults to document.activeElement). */
  returnFocus?: HTMLElement | null;
}

export interface SprintGuideHandle {
  readonly root: HTMLElement;
  close: () => void;
}

export function hasSeenSprintGuide(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(SPRINT_GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSprintGuideSeen(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SPRINT_GUIDE_SEEN_KEY, '1');
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

let activeGuide: SprintGuideHandle | null = null;

export function isSprintGuideOpen(): boolean {
  if (!activeGuide) return false;
  const root = activeGuide.root;
  return root.isConnected !== undefined ? root.isConnected : root.parentNode !== null;
}

export function closeSprintGuideIfOpen(): boolean {
  if (!isSprintGuideOpen()) return false;
  activeGuide?.close();
  return true;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function sprintHeroSvg(): string {
  return `<svg class="sg-hero-svg" viewBox="0 0 112 72" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="sgSun" x1="56" y1="6" x2="56" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fff4b0"/>
        <stop offset="55%" stop-color="#ffaa32"/>
        <stop offset="100%" stop-color="#e84b2c"/>
      </linearGradient>
    </defs>
    <!-- Sunburst rays -->
    <g stroke="#ffe07a" stroke-width="2.2" stroke-linecap="round" opacity="0.65">
      <line x1="56" y1="4" x2="56" y2="11"/>
      <line x1="30" y1="12" x2="35" y2="18"/>
      <line x1="82" y1="12" x2="77" y2="18"/>
      <line x1="16" y1="30" x2="24" y2="32"/>
      <line x1="96" y1="30" x2="88" y2="32"/>
    </g>
    <!-- Setting sun disc -->
    <circle cx="56" cy="38" r="21" fill="url(#sgSun)" stroke="#151930" stroke-width="2.8"/>
    <path d="M37 44h38M40 50h32" stroke="#151930" stroke-width="1.6" stroke-linecap="round" opacity="0.32"/>
    <!-- Mountain ridge silhouette -->
    <path d="M8 66 L36 42 L52 52 L74 34 L104 66 Z" fill="#2c2444" stroke="#151930" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M74 34 L82 44 L73 43 L66 48 Z" fill="#fff1d6" opacity="0.9"/>
    <!-- Speed lines + dashing Gary -->
    <g stroke="#ffe57a" stroke-width="2.4" stroke-linecap="round">
      <line x1="14" y1="46" x2="30" y2="46"/>
      <line x1="20" y1="53" x2="33" y2="53"/>
      <line x1="11" y1="60" x2="26" y2="60"/>
    </g>
    <!-- Tiny stopwatch badge -->
    <circle cx="88" cy="24" r="11" fill="#fff8e3" stroke="#151930" stroke-width="2.5"/>
    <path d="M84 11h8M88 11v2.5" stroke="#151930" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M88 24v-5.5M88 24l4.5 2.5" stroke="#d9382e" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}

function rulesCardArt(): string {
  return `<svg class="sg-card-art" viewBox="0 0 64 40" fill="none" aria-hidden="true">
    <path d="M18 6 L31 11 V22 C31 29.5 25.2 34.4 18 37 C10.8 34.4 5 29.5 5 22 V11 Z" fill="#ffcf54" stroke="#151930" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M18 13 C21.5 16.5 22.8 19.6 22.2 23.2 C21.7 26.2 19.8 27.8 18 28.5 C16.2 27.8 14.3 26.2 13.8 23.2 C13.2 19.6 14.5 16.5 18 13 Z" fill="#e84b2c" stroke="#151930" stroke-width="1.8"/>
    <line x1="42" y1="7" x2="42" y2="35" stroke="#151930" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M42 9 L59 14 L42 20 Z" fill="#6bc4ff" stroke="#151930" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="42" cy="35" rx="7" ry="2.4" fill="#b9e0ff" stroke="#151930" stroke-width="1.6"/>
  </svg>`;
}

function zealCardArt(): string {
  return `<svg class="sg-card-art" viewBox="0 0 64 40" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="sgFlame" x1="32" y1="4" x2="32" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fff49c"/>
        <stop offset="50%" stop-color="#ff9924"/>
        <stop offset="100%" stop-color="#df362d"/>
      </linearGradient>
    </defs>
    <path d="M10 14h14M6 21h15M12 28h12" stroke="#ff9924" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M40 5 C48 12 52 19 49 27 C47 32.5 42 36 36 36 C29 36 25 31 26 24 C26.8 18.5 31 15 33 11 C34 14 36.2 15.5 38 15 C37 11 38 7.5 40 5 Z" fill="url(#sgFlame)" stroke="#151930" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M37 20 C40 23 41 26 39.5 29 C38.5 31 36.5 32 34.5 31.5 C32.8 31 32 29 32.5 26.5 C33 24 35 22 37 20 Z" fill="#fff6bd"/>
  </svg>`;
}

function medalCardArt(): string {
  return `<svg class="sg-card-art" viewBox="0 0 64 40" fill="none" aria-hidden="true">
    <path d="M23 5 L28 18 H20 L15 5 Z" fill="#d9382e" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>
    <path d="M41 5 L36 18 H44 L49 5 Z" fill="#2f9e95" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="32" cy="24" r="12" fill="#ffc532" stroke="#151930" stroke-width="2.5"/>
    <path d="M32 16.5 L34.2 21.1 L39.2 21.8 L35.6 25.3 L36.4 30.2 L32 27.9 L27.6 30.2 L28.4 25.3 L24.8 21.8 L29.8 21.1 Z" fill="#fff8d6" stroke="#151930" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`;
}

function medalTargetsMarkup(entry: LevelEntry | undefined): string {
  const sprint = entry?.sprint;
  const tiers: ReadonlyArray<{ id: 'bronze' | 'silver' | 'gold' | 'deity'; label: string; seconds?: number }> = [
    { id: 'bronze', label: 'Bronze', seconds: sprint?.bronzeSeconds },
    { id: 'silver', label: 'Silver', seconds: sprint?.silverSeconds },
    { id: 'gold', label: 'Gold', seconds: sprint?.goldSeconds },
    { id: 'deity', label: 'Deity', seconds: sprint?.deitySeconds },
  ];
  const caption = entry && sprint
    ? `${escapeHtml(entry.name)} targets`
    : '4 medal tiers per mountain';
  return `
    <div class="sg-medals-caption">${caption}</div>
    <div class="sg-medal-strip" role="list" aria-label="Sunset Sprint medal tiers">
      ${tiers
        .map(
          (tier) => `
        <div class="sg-medal-chip is-${tier.id}" role="listitem">
          <span class="sg-medal-icon" aria-hidden="true">${sprintMedalIcon(tier.id)}</span>
          <span class="sg-medal-name">${tier.label}</span>
          ${tier.seconds !== undefined ? `<b class="sg-medal-time">${formatSprintTime(tier.seconds * 1000)}</b>` : ''}
        </div>`,
        )
        .join('')}
    </div>`;
}

/**
 * Opens the stylized Heaven HR Sunset Sprint Field Guide modal.
 * Verified dynamically against `SPRINT` and `SKILL` tuning constants.
 */
export function openSprintGuide(opts: SprintGuideOptions = {}): SprintGuideHandle {
  closeSprintGuideIfOpen();
  markSprintGuideSeen();

  const origin = opts.returnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const level = opts.levelId ? getLevel(opts.levelId) : undefined;

  const baseSpeed = SPRINT.baseSpeedFactor.toFixed(2);
  const maxSpeed = SPRINT.maxSpeedFactor.toFixed(1);
  const faithPct = Math.round(SPRINT.zealFaithBonus * 100);
  const tailwindPct = Math.round(SPRINT.tailwindZealBonus * 100);
  const clutchPct = Math.round(SKILL.clutchZealBonus * 100);
  const miraclePct = Math.round(SPRINT.miracleZealBoost * 100);
  const stallSec = (SPRINT.stallResetMs / 1000).toFixed(2);
  const resetSec = (SPRINT.officialDeathMs / 1000).toFixed(1);

  const backdrop = document.createElement('div');
  backdrop.className = 'sprint-guide-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'sprint-guide-title');

  backdrop.innerHTML = `
    <article class="sprint-guide-sheet">
      <header class="sg-masthead">
        <div class="sg-masthead-copy">
          <div class="sg-kicker-row">
            <span class="sg-form-tag">FORM S-1 · FIELD BULLETIN</span>
            <span class="sg-rubber-stamp" aria-hidden="true">RACE THE SUN</span>
          </div>
          <h2 id="sprint-guide-title" class="sg-title">Sunset Sprint Guide</h2>
          <p class="sg-lead">Same fixed-seed mountain. Faster Gary. Keep his momentum roaring all the way to the summit.</p>
        </div>
        ${sprintHeroSvg()}
        <button type="button" class="sg-close-x" aria-label="Close Sunset Sprint Guide">×</button>
      </header>

      <div class="sg-cards">
        <section class="sg-card is-rules">
          <div class="sg-card-head">
            ${rulesCardArt()}
            <div>
              <span class="sg-step-num">01 · THE RULES</span>
              <h3>Official vs. Practice</h3>
            </div>
          </div>
          <div class="sg-rule-box is-official">
            <div class="sg-rule-title"><span>🔥 Official</span><b>1 Life · Ranked</b></div>
            <p>Fixed seed, no bonus modifiers. One death auto-resets in ${resetSec}s — earns <strong>Medals, Official PBs, PB Ghost</strong> &amp; <strong>Leaderboards</strong>.</p>
          </div>
          <div class="sg-rule-box is-practice">
            <div class="sg-rule-title"><span>🚩 Practice</span><b>Checkpoints · Unranked</b></div>
            <p>Respawn freely and test bonus modifiers. Shows <strong>medal pace</strong> only so you can rehearse tough sections first.</p>
          </div>
        </section>

        <section class="sg-card is-zeal">
          <div class="sg-card-head">
            ${zealCardArt()}
            <div>
              <span class="sg-step-num">02 · MOMENTUM</span>
              <h3>Build &amp; Keep Zeal</h3>
            </div>
          </div>
          <div class="sg-zeal-demo" aria-label="Zeal speed and Faith meter">
            <div class="sg-zeal-bar-head">
              <span>ZEAL METER</span>
              <strong>${baseSpeed}× → ${maxSpeed}× SPEED · +${faithPct}% FAITH</strong>
            </div>
            <div class="sg-zeal-track" aria-hidden="true">
              <div class="sg-zeal-fill"></div>
              <span class="sg-zeal-pip is-mid">HOT</span>
              <span class="sg-zeal-pip is-max">MAX</span>
            </div>
          </div>
          <div class="sg-boost-grid">
            <div class="sg-boost-pill"><span>💨 Tailwind Gust</span><b>+${tailwindPct}%</b></div>
            <div class="sg-boost-pill"><span>⚡ Clutch Save</span><b>+${clutchPct}%</b></div>
            <div class="sg-boost-pill"><span>✨ In-Stride Miracle</span><b>+${miraclePct}% + Surge</b></div>
          </div>
          <p class="sg-warning"><strong>Watch out:</strong> Wading, lingering on hazards, or stalling for ~${stallSec}s drains or resets Zeal to zero.</p>
        </section>

        <section class="sg-card is-scoring">
          <div class="sg-card-head">
            ${medalCardArt()}
            <div>
              <span class="sg-step-num">03 · SCORING</span>
              <h3>Splits, Ghost &amp; Medals</h3>
            </div>
          </div>
          ${medalTargetsMarkup(level)}
          <div class="sg-split-sample">
            <span class="sg-split-gold">★ GOLD SPLIT −0.84s</span>
            <p>Split gates flash live deltas against your PB. <strong>Gold</strong> marks your fastest-ever segment.</p>
          </div>
          <p class="sg-ghost-note">👻 Beat your own saved <strong>PB Ghost</strong> racing alongside Gary on Official runs.</p>
        </section>
      </div>

      <footer class="sg-footer">
        <div class="sg-gary-quote">
          <span class="sg-gary-tag">GARY:</span>
          <span>“the sun is leaving!! hurry!!”</span>
        </div>
        <button type="button" class="sg-cta-btn">Got it · Let’s Sprint!</button>
      </footer>
    </article>`;

  document.body.appendChild(backdrop);

  const sheet = backdrop.querySelector<HTMLElement>('.sprint-guide-sheet');
  const closeX = backdrop.querySelector<HTMLButtonElement>('.sg-close-x');
  const ctaBtn = backdrop.querySelector<HTMLButtonElement>('.sg-cta-btn');

  let closed = false;
  const onKeyDown = (event: KeyboardEvent) => {
    if (closed) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === ' ' || event.key === 'Enter') {
      const target = event.target;
      if (target instanceof HTMLButtonElement && backdrop.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    if (activeGuide === handle) activeGuide = null;
    opts.onCue?.('paper');
    if (origin && (origin.isConnected !== undefined ? origin.isConnected : origin.parentNode !== null)) {
      origin.focus({ preventScroll: true });
    }
  };

  const handle: SprintGuideHandle = { root: backdrop, close };
  activeGuide = handle;

  sheet?.addEventListener('click', (event) => event.stopPropagation());
  backdrop.addEventListener('click', () => close());
  closeX?.addEventListener('click', () => close());
  ctaBtn?.addEventListener('click', () => close());
  window.addEventListener('keydown', onKeyDown, true);

  opts.onCue?.('paper');
  ctaBtn?.focus({ preventScroll: true });
  return handle;
}

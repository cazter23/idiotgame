// Lazy-loaded Community Board UI ("Heaven HR Community Board").
// Lets players browse, search, filter, like, remix, report, and launch community courses
// backed by either LocalCommunityService (sandbox) or HttpCommunityService (Cloudflare Pages + D1).

import { getCommunityService } from './api';
import { computeCourseDifficulty, DIFFICULTY_META, DIFFICULTY_ORDER } from './difficulty';
import { getCommunityIdentity, resolveShareBaseUrl, setLocalHandle } from './host-bridge';
import {
  buildCourseShareUrl,
  COMMUNITY_LIMITS,
  COMMUNITY_PHYSICS_VERSION,
  formatClearRate,
  formatCourseTime,
  type CommunityCourseDetail,
  type CommunityCourseSummary,
  type CourseDifficulty,
  type CourseSortTab,
  type ReportReason,
} from './types';
import { CUSTOM_THEMES, type LevelVisualTheme } from '../sim/custom-theme-contract';
import './community.css';

export interface CommunityViewHooks {
  onBack: () => void;
  onPlayCourse: (course: CommunityCourseDetail) => Promise<void>;
  onRemixCourse: (course: CommunityCourseDetail) => void;
  onCreateCourse: () => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp') => void;
}

const TABS: ReadonlyArray<{ id: CourseSortTab; label: string }> = [
  { id: 'featured', label: 'Featured' },
  { id: 'trending', label: 'Trending' },
  { id: 'top', label: 'Top Liked' },
  { id: 'recent', label: 'Recent' },
  { id: 'mine', label: 'My Uploads' },
];

const THEME_LABELS: Record<LevelVisualTheme, { label: string; color: string }> = {
  sunny: { label: 'Sunny', color: '#78b85a' },
  'autumn-storm': { label: 'Storm', color: '#d47a3e' },
  'glacier-aurora': { label: 'Glacier', color: '#4ea7c7' },
  'volcanic-jungle': { label: 'Volcanic', color: '#e05b3a' },
  'desert-mirage': { label: 'Mirage', color: '#e2a84b' },
  celestial: { label: 'Celestial', color: '#7378d6' },
};

async function copyShareText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export class CommunityView {
  readonly backButton: HTMLButtonElement;
  isOpen = false;

  private readonly modePill: HTMLElement;
  private readonly handleBtn: HTMLButtonElement;
  private readonly handleForm: HTMLFormElement;
  private readonly handleInput: HTMLInputElement;
  private readonly searchInput: HTMLInputElement;
  private readonly themeSelect: HTMLSelectElement;
  private readonly diffSelect: HTMLSelectElement;
  private readonly tabButtons = new Map<CourseSortTab, HTMLButtonElement>();
  private readonly grid: HTMLElement;
  private readonly statusBar: HTMLElement;
  private readonly loadMoreWrap: HTMLElement;
  private readonly loadMoreBtn: HTMLButtonElement;
  private readonly drawerHost: HTMLElement;

  private tab: CourseSortTab = 'featured';
  private searchText = '';
  private themeFilter: LevelVisualTheme | 'all' = 'all';
  private diffFilter: CourseDifficulty | 'all' = 'all';
  private items: CommunityCourseSummary[] = [];
  private nextCursor: string | null = null;
  private loading = false;
  private loadSeq = 0;
  private searchTimer: number | null = null;

  constructor(private readonly root: HTMLElement, private readonly hooks: CommunityViewHooks) {
    this.root.replaceChildren();

    // Header
    const head = makeEl('div', 'comm-head');
    this.backButton = makeEl('button', 'pause-action comm-back', 'Back');
    this.backButton.type = 'button';
    this.backButton.addEventListener('click', () => this.hooks.onBack());

    const titleWrap = makeEl('div', 'comm-title-wrap');
    this.modePill = makeEl('span', 'comm-mode-pill', 'LOCAL BOARD');
    this.handleBtn = makeEl('button', 'comm-handle-btn');
    this.handleBtn.type = 'button';
    this.handleBtn.addEventListener('click', () => this.openHandleEditor());

    this.handleForm = makeEl('form', 'comm-handle-form');
    this.handleForm.hidden = true;
    this.handleForm.setAttribute('aria-label', 'Edit creator handle');
    this.handleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.saveHandleEdit();
    });
    this.handleForm.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.cancelHandleEdit();
    });

    this.handleInput = makeEl('input', 'comm-handle-input');
    this.handleInput.type = 'text';
    this.handleInput.maxLength = COMMUNITY_LIMITS.maxHandleLength;
    this.handleInput.placeholder = 'Handle (2–24 chars)';
    this.handleInput.setAttribute('aria-label', 'Creator handle');
    this.handleInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        this.saveHandleEdit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.cancelHandleEdit();
      }
    });

    const handleSave = makeEl('button', 'comm-btn comm-btn-gold comm-handle-save', 'Save');
    handleSave.type = 'button';
    handleSave.addEventListener('click', () => this.saveHandleEdit());
    const handleCancel = makeEl('button', 'comm-btn comm-btn-secondary comm-handle-cancel', 'Cancel');
    handleCancel.type = 'button';
    handleCancel.addEventListener('click', () => this.cancelHandleEdit());
    this.handleForm.append(this.handleInput, handleSave, handleCancel);

    titleWrap.append(this.modePill, this.handleBtn, this.handleForm);

    const createBtn = makeEl('button', 'comm-btn comm-btn-gold', '+ Create');
    createBtn.type = 'button';
    createBtn.addEventListener('click', () => {
      this.hooks.onCue?.('paper');
      this.hooks.onCreateCourse();
    });

    head.append(this.backButton, titleWrap, createBtn);

    // Tab strip
    const tabBar = makeEl('div', 'comm-tabs');
    tabBar.setAttribute('role', 'tablist');
    tabBar.setAttribute('aria-label', 'Community course categories');
    for (const spec of TABS) {
      const btn = makeEl('button', 'comm-tab', spec.label);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.dataset.tab = spec.id;
      btn.addEventListener('click', () => {
        if (this.tab === spec.id) return;
        this.tab = spec.id;
        this.hooks.onCue?.('paper');
        this.syncTabs();
        void this.refresh(true);
      });
      this.tabButtons.set(spec.id, btn);
      tabBar.appendChild(btn);
    }

    // Search & Filters
    const filters = makeEl('div', 'comm-filters');
    this.searchInput = makeEl('input', 'comm-search');
    this.searchInput.type = 'search';
    this.searchInput.placeholder = 'Search title, creator, or #ID…';
    this.searchInput.setAttribute('aria-label', 'Search community courses');
    this.searchInput.addEventListener('input', () => {
      this.searchText = this.searchInput.value;
      if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => {
        this.searchTimer = null;
        void this.refresh(true);
      }, 200);
    });

    this.themeSelect = makeEl('select', 'comm-select');
    this.themeSelect.setAttribute('aria-label', 'Filter by theme');
    this.addOption(this.themeSelect, 'all', 'All Themes');
    for (const theme of CUSTOM_THEMES) {
      this.addOption(this.themeSelect, theme, THEME_LABELS[theme].label);
    }
    this.themeSelect.addEventListener('change', () => {
      this.themeFilter = this.themeSelect.value as LevelVisualTheme | 'all';
      this.hooks.onCue?.('paper');
      void this.refresh(true);
    });

    this.diffSelect = makeEl('select', 'comm-select');
    this.diffSelect.setAttribute('aria-label', 'Filter by difficulty');
    this.addOption(this.diffSelect, 'all', 'All Difficulty');
    for (const diff of DIFFICULTY_ORDER) {
      this.addOption(this.diffSelect, diff, DIFFICULTY_META[diff].label);
    }
    this.diffSelect.addEventListener('change', () => {
      this.diffFilter = this.diffSelect.value as CourseDifficulty | 'all';
      this.hooks.onCue?.('paper');
      void this.refresh(true);
    });

    filters.append(this.searchInput, this.themeSelect, this.diffSelect);

    this.statusBar = makeEl('div', 'comm-status');
    this.statusBar.hidden = true;

    const scroll = makeEl('div', 'comm-scroll');
    this.grid = makeEl('div', 'comm-grid');
    this.loadMoreWrap = makeEl('div', 'comm-more-wrap');
    this.loadMoreWrap.hidden = true;
    this.loadMoreBtn = makeEl('button', 'comm-btn comm-btn-secondary', 'Load More Courses');
    this.loadMoreBtn.type = 'button';
    this.loadMoreBtn.addEventListener('click', () => {
      if (this.nextCursor && !this.loading) void this.refresh(false);
    });
    this.loadMoreWrap.appendChild(this.loadMoreBtn);
    scroll.append(this.statusBar, this.grid, this.loadMoreWrap);

    this.drawerHost = makeEl('div', 'comm-drawer-host');
    this.drawerHost.hidden = true;

    this.root.append(head, tabBar, filters, scroll, this.drawerHost);
    this.syncTabs();
    this.syncHeaderMeta();
  }

  private addOption(select: HTMLSelectElement, value: string, label: string): void {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    select.appendChild(opt);
  }

  private syncTabs(): void {
    for (const [id, btn] of this.tabButtons) {
      const active = id === this.tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  private syncHeaderMeta(): void {
    const service = getCommunityService();
    const isRemote = service.mode === 'remote';
    this.modePill.textContent = isRemote ? 'ONLINE' : 'LOCAL BOARD';
    this.modePill.classList.toggle('is-remote', isRemote);
    this.modePill.title = isRemote
      ? 'Connected to live Community Board API'
      : 'Offline sandbox mode (ready to connect to Cloudflare Pages + D1)';

    const identity = getCommunityIdentity();
    if (identity.isHostedAccount && !this.handleForm.hidden) {
      this.closeHandleEditor(false);
    }
    this.handleBtn.textContent = identity.isHostedAccount
      ? `@${identity.handle}`
      : `@${identity.handle} ✎`;
    this.handleBtn.title = identity.isHostedAccount
      ? 'Signed in with your portal account'
      : 'Click to change your creator handle';
  }

  private openHandleEditor(): void {
    const identity = getCommunityIdentity();
    if (identity.isHostedAccount) return;
    this.handleBtn.hidden = true;
    this.handleForm.hidden = false;
    this.handleInput.value = identity.handle;
    this.handleInput.removeAttribute('aria-invalid');
    this.handleInput.focus();
    if (typeof this.handleInput.select === 'function') this.handleInput.select();
  }

  private cancelHandleEdit(): void {
    this.closeHandleEditor(true);
  }

  private closeHandleEditor(returnFocus: boolean): void {
    this.handleInput.value = '';
    this.handleInput.removeAttribute('aria-invalid');
    this.handleForm.hidden = true;
    this.handleBtn.hidden = false;
    if (returnFocus) this.handleBtn.focus();
  }

  private saveHandleEdit(): void {
    const identity = getCommunityIdentity();
    if (identity.isHostedAccount) {
      this.closeHandleEditor(false);
      return;
    }
    const next = this.handleInput.value;
    const saved = setLocalHandle(next);
    if (saved === identity.handle && next.trim() !== identity.handle) {
      this.flashStatus('Handle must be at least 2 characters.', true);
      this.handleInput.setAttribute('aria-invalid', 'true');
      this.handleInput.focus();
      return;
    }
    this.closeHandleEditor(true);
    this.syncHeaderMeta();
    this.flashStatus(`Creator handle updated to @${saved}.`);
    if (this.tab === 'mine') void this.refresh(true);
  }

  private flashStatus(message: string, isError = false): void {
    this.statusBar.hidden = false;
    this.statusBar.classList.toggle('is-error', isError);
    this.statusBar.textContent = message;
  }

  show(): void {
    this.isOpen = true;
    this.closeDrawer();
    this.closeHandleEditor(false);
    this.syncHeaderMeta();
    void this.refresh(true);
  }

  close(): void {
    this.isOpen = false;
    this.closeDrawer();
    this.closeHandleEditor(false);
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  }

  async refresh(reset: boolean): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading = true;
    if (reset) {
      this.nextCursor = null;
      this.items = [];
      this.statusBar.hidden = true;
      this.grid.replaceChildren(makeEl('div', 'comm-empty', 'Loading courses…'));
      this.loadMoreWrap.hidden = true;
    } else {
      this.loadMoreBtn.disabled = true;
      this.loadMoreBtn.textContent = 'Loading…';
    }

    try {
      const page = await getCommunityService().listCourses({
        tab: this.tab,
        q: this.searchText,
        theme: this.themeFilter,
        difficulty: this.diffFilter,
        cursor: reset ? null : this.nextCursor,
        limit: COMMUNITY_LIMITS.defaultPageSize,
      });
      if (seq !== this.loadSeq) return;
      this.items = reset ? page.items : [...this.items, ...page.items];
      this.nextCursor = page.nextCursor;
      this.renderGrid();
    } catch (err) {
      if (seq !== this.loadSeq) return;
      const msg = err instanceof Error ? err.message : 'Could not load community courses.';
      this.grid.replaceChildren();
      const box = makeEl('div', 'comm-empty is-error');
      const p = makeEl('p', '', msg);
      const retry = makeEl('button', 'comm-btn comm-btn-secondary', 'Retry');
      retry.type = 'button';
      retry.addEventListener('click', () => void this.refresh(true));
      box.append(p, retry);
      this.grid.appendChild(box);
      this.loadMoreWrap.hidden = true;
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false;
        this.loadMoreBtn.disabled = false;
        this.loadMoreBtn.textContent = 'Load More Courses';
      }
    }
  }

  private renderGrid(): void {
    this.grid.replaceChildren();
    if (this.items.length === 0) {
      const msg = this.tab === 'mine'
        ? 'You haven’t published any courses yet. Build one in Field Architect, pass HR Clear Check, and hit Publish!'
        : 'No courses match those filters. Try another tab or clear your search.';
      const empty = makeEl('div', 'comm-empty');
      empty.appendChild(makeEl('p', '', msg));
      if (this.tab === 'mine') {
        const btn = makeEl('button', 'comm-btn comm-btn-gold', 'Open Field Architect');
        btn.type = 'button';
        btn.addEventListener('click', () => this.hooks.onCreateCourse());
        empty.appendChild(btn);
      }
      this.grid.appendChild(empty);
      this.loadMoreWrap.hidden = true;
      return;
    }

    for (const course of this.items) {
      this.grid.appendChild(this.buildCard(course));
    }
    this.loadMoreWrap.hidden = !this.nextCursor;
  }

  private buildCard(course: CommunityCourseSummary): HTMLElement {
    const theme = THEME_LABELS[course.theme] ?? { label: course.theme, color: '#64748b' };
    const diff = DIFFICULTY_META[computeCourseDifficulty(course.plays, course.clears, course.creatorClearMs)];
    const identity = getCommunityIdentity();
    const isOwner = course.authorId === identity.id || course.authorId === identity.deviceId;

    const card = makeEl('article', 'comm-card');
    card.style.setProperty('--comm-accent', theme.color);

    // Accent top bar with badges
    const top = makeEl('div', 'comm-card-top');
    const idBtn = makeEl('button', 'comm-id-pill', `#${course.shortCode}`);
    idBtn.type = 'button';
    idBtn.title = 'Copy shareable ?course= link';
    idBtn.addEventListener('click', () => {
      const url = buildCourseShareUrl(course.shortCode, resolveShareBaseUrl());
      void copyShareText(url).then((ok) => {
        if (ok) this.flashStatus(`Copied link for #${course.shortCode}!`);
      });
    });

    const badges = makeEl('div', 'comm-card-badges');
    if (course.featured) {
      badges.appendChild(makeEl('span', 'comm-badge is-featured', '★ Featured'));
    }
    if (course.clearedByMe) {
      const label = course.myBestTimeMs ? `✓ ${formatCourseTime(course.myBestTimeMs)}` : '✓ Cleared';
      badges.appendChild(makeEl('span', 'comm-badge is-cleared', label));
    }
    const diffBadge = makeEl('span', 'comm-badge comm-diff', diff.shortLabel);
    diffBadge.style.background = diff.bg;
    diffBadge.style.color = diff.ink;
    diffBadge.style.borderColor = diff.color;
    badges.appendChild(diffBadge);

    top.append(idBtn, badges);

    // Title & author
    const title = makeEl('h3', 'comm-card-title', course.title);
    const meta = makeEl('div', 'comm-card-meta');
    meta.append(
      makeEl('span', 'comm-author', `by ${course.author}`),
      makeEl('span', 'comm-theme-chip', theme.label),
    );
    if (course.lockedLoadout) {
      meta.appendChild(makeEl('span', 'comm-lock-chip', 'Locked Kit'));
    }
    if (course.physicsVersion !== COMMUNITY_PHYSICS_VERSION) {
      meta.appendChild(makeEl('span', 'comm-warn-chip', `v${course.physicsVersion} physics`));
    }

    const desc = makeEl(
      'p',
      'comm-card-desc',
      course.description || 'No description provided.',
    );

    // Stats strip
    const stats = makeEl('div', 'comm-card-stats');
    stats.append(
      this.statCell('Plays', String(course.plays)),
      this.statCell('Clear', formatClearRate(course.plays, course.clears)),
      this.statCell('Check', formatCourseTime(course.creatorClearMs)),
      this.statCell('Length', `${Math.round(course.lengthPx / 20)}m`),
    );

    // Actions
    const actions = makeEl('div', 'comm-card-actions');
    const playBtn = makeEl('button', 'comm-btn comm-btn-teal comm-play-btn', 'Play');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      playBtn.disabled = true;
      playBtn.textContent = 'Loading…';
      this.hooks.onCue?.('start');
      void getCommunityService()
        .getCourse(course.id)
        .then((detail) => this.hooks.onPlayCourse(detail))
        .catch((err) => {
          this.flashStatus(err instanceof Error ? err.message : 'Could not start course.', true);
        })
        .finally(() => {
          playBtn.disabled = false;
          playBtn.textContent = 'Play';
        });
    });

    const likeBtn = makeEl('button', `comm-btn comm-btn-like${course.likedByMe ? ' is-liked' : ''}`, `${course.likedByMe ? '♥' : '♡'} ${course.likes}`);
    likeBtn.type = 'button';
    likeBtn.setAttribute('aria-pressed', String(Boolean(course.likedByMe)));
    likeBtn.addEventListener('click', () => {
      likeBtn.disabled = true;
      void getCommunityService()
        .toggleLike(course.id)
        .then((res) => {
          course.likedByMe = res.liked;
          course.likes = res.likes;
          likeBtn.classList.toggle('is-liked', res.liked);
          likeBtn.setAttribute('aria-pressed', String(res.liked));
          likeBtn.textContent = `${res.liked ? '♥' : '♡'} ${res.likes}`;
          this.hooks.onCue?.('paper');
        })
        .catch((err) => {
          this.flashStatus(err instanceof Error ? err.message : 'Could not update like.', true);
        })
        .finally(() => {
          likeBtn.disabled = false;
        });
    });

    const infoBtn = makeEl('button', 'comm-btn comm-btn-secondary', 'Info');
    infoBtn.type = 'button';
    infoBtn.title = 'Top times, remix & report';
    infoBtn.addEventListener('click', () => {
      this.hooks.onCue?.('paper');
      void this.openDrawer(course.id, isOwner);
    });

    actions.append(playBtn, likeBtn);
    if (course.allowRemix) {
      const remixBtn = makeEl('button', 'comm-btn comm-btn-secondary', 'Remix');
      remixBtn.type = 'button';
      remixBtn.title = 'Open a copy in Field Architect';
      remixBtn.addEventListener('click', () => {
        remixBtn.disabled = true;
        this.hooks.onCue?.('paper');
        void getCommunityService()
          .getCourse(course.id)
          .then((detail) => this.hooks.onRemixCourse(detail))
          .catch((err) => {
            this.flashStatus(err instanceof Error ? err.message : 'Could not load course to remix.', true);
          })
          .finally(() => {
            remixBtn.disabled = false;
          });
      });
      actions.appendChild(remixBtn);
    }
    actions.appendChild(infoBtn);

    card.append(top, title, meta, desc, stats, actions);
    return card;
  }

  private statCell(label: string, value: string): HTMLElement {
    const cell = makeEl('div', 'comm-stat');
    cell.append(makeEl('span', 'comm-stat-label', label), makeEl('b', 'comm-stat-value', value));
    return cell;
  }

  private closeDrawer(): void {
    this.drawerHost.hidden = true;
    this.drawerHost.replaceChildren();
  }

  private async openDrawer(courseId: string, isOwner: boolean): Promise<void> {
    this.drawerHost.hidden = false;
    this.drawerHost.replaceChildren(makeEl('div', 'comm-drawer-card', 'Loading course details…'));

    let detail: CommunityCourseDetail;
    try {
      detail = await getCommunityService().getCourse(courseId);
    } catch (err) {
      const card = makeEl('div', 'comm-drawer-card');
      card.append(
        makeEl('p', '', err instanceof Error ? err.message : 'Could not load course details.'),
        this.makeCloseDrawerBtn(),
      );
      this.drawerHost.replaceChildren(card);
      return;
    }

    const card = makeEl('div', 'comm-drawer-card');
    card.addEventListener('click', (e) => e.stopPropagation());
    this.drawerHost.onclick = () => this.closeDrawer();

    const head = makeEl('div', 'comm-drawer-head');
    const titleWrap = makeEl('div', '');
    titleWrap.append(
      makeEl('div', 'comm-drawer-kicker', `COURSE #${detail.shortCode} · BY ${detail.author.toUpperCase()}`),
      makeEl('h3', 'comm-drawer-title', detail.title),
    );
    head.append(titleWrap, this.makeCloseDrawerBtn());

    const desc = makeEl('p', 'comm-drawer-desc', detail.description || 'No description provided.');

    const lbTitle = makeEl('h4', 'comm-drawer-sec', 'Top Clears');
    const lb = makeEl('ol', 'comm-leaderboard');
    const rows = detail.topClears ?? [];
    if (rows.length === 0) {
      lb.appendChild(makeEl('li', 'comm-lb-empty', 'No clears recorded yet. Be the first!'));
    } else {
      for (const row of rows) {
        const li = makeEl('li', 'comm-lb-row');
        li.append(
          makeEl('span', 'comm-lb-rank', `#${row.rank}`),
          makeEl('span', 'comm-lb-name', row.handle),
          makeEl('span', 'comm-lb-meta', `${row.deaths} death${row.deaths === 1 ? '' : 's'}`),
          makeEl('b', 'comm-lb-time', formatCourseTime(row.timeMs)),
        );
        lb.appendChild(li);
      }
    }

    const foot = makeEl('div', 'comm-drawer-actions');
    const copyBtn = makeEl('button', 'comm-btn comm-btn-teal', 'Copy Link');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => {
      const url = buildCourseShareUrl(detail.shortCode, resolveShareBaseUrl());
      void copyShareText(url).then((ok) => {
        copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
        window.setTimeout(() => { copyBtn.textContent = 'Copy Link'; }, 1500);
      });
    });

    const reportBtn = makeEl('button', 'comm-btn comm-btn-secondary', 'Report');
    reportBtn.type = 'button';
    reportBtn.addEventListener('click', () => {
      const reason: ReportReason = 'impossible';
      void getCommunityService()
        .reportCourse(detail.id, reason, 'Flagged from Community Board')
        .then(() => {
          this.hooks.onCue?.('stamp');
          this.closeDrawer();
          this.flashStatus(`Reported #${detail.shortCode}. Thanks for keeping the board clean.`);
          void this.refresh(true);
        });
    });

    foot.append(copyBtn);
    if (isOwner) {
      const delBtn = makeEl('button', 'comm-btn comm-btn-danger', 'Delete');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        if (!window.confirm(`Delete "${detail.title}" (#${detail.shortCode})?`)) return;
        void getCommunityService()
          .deleteCourse(detail.id)
          .then(() => {
            this.closeDrawer();
            this.flashStatus(`Deleted #${detail.shortCode}.`);
            void this.refresh(true);
          })
          .catch((err) => {
            this.flashStatus(err instanceof Error ? err.message : 'Could not delete course.', true);
          });
      });
      foot.appendChild(delBtn);
    } else {
      foot.appendChild(reportBtn);
    }

    card.append(head, desc, lbTitle, lb, foot);
    this.drawerHost.replaceChildren(card);
  }

  private makeCloseDrawerBtn(): HTMLButtonElement {
    const btn = makeEl('button', 'comm-btn comm-btn-secondary', 'Close');
    btn.type = 'button';
    btn.addEventListener('click', () => this.closeDrawer());
    return btn;
  }
}

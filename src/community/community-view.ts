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
  /** Optional page size override (defaults to COMMUNITY_LIMITS.defaultPageSize). */
  pageSize?: number;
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
  private readonly scrollEl: HTMLElement;
  private readonly statusBar: HTMLElement;
  private readonly countLabel: HTMLElement;
  private readonly resetFiltersBtn: HTMLButtonElement;
  private readonly densityBtn: HTMLButtonElement;
  private readonly pagerWrap: HTMLElement;
  private readonly prevPageBtn: HTMLButtonElement;
  private readonly pageLabel: HTMLElement;
  private readonly nextPageBtn: HTMLButtonElement;
  private readonly drawerHost: HTMLElement;

  private readonly pageSize: number;
  private tab: CourseSortTab = 'featured';
  private searchText = '';
  private themeFilter: LevelVisualTheme | 'all' = 'all';
  private diffFilter: CourseDifficulty | 'all' = 'all';
  private compact = false;
  private items: CommunityCourseSummary[] = [];
  private pageCursors: Array<string | null> = [null];
  private pageIndex = 0;
  private pageTotal: number | undefined = undefined;
  private nextCursor: string | null = null;
  private loading = false;
  private loadSeq = 0;
  private searchTimer: number | null = null;
  private drawerReturnFocus: HTMLElement | null = null;
  private drawerSeq = 0;

  constructor(private readonly root: HTMLElement, private readonly hooks: CommunityViewHooks) {
    this.root.replaceChildren();
    this.pageSize = Math.max(
      1,
      Math.min(COMMUNITY_LIMITS.maxPageSize, hooks.pageSize ?? COMMUNITY_LIMITS.defaultPageSize),
    );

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
      btn.addEventListener('keydown', (event) => this.onTabKey(event, spec.id));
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
      this.syncToolbar();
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
      this.syncToolbar();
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
      this.syncToolbar();
      void this.refresh(true);
    });

    filters.append(this.searchInput, this.themeSelect, this.diffSelect);

    // Compact results count, reset-filters chip, and view density toggle
    const toolbar = makeEl('div', 'comm-toolbar');
    this.countLabel = makeEl('span', 'comm-count', '');
    this.countLabel.setAttribute('aria-live', 'polite');

    const toolbarActions = makeEl('div', 'comm-toolbar-actions');
    this.resetFiltersBtn = makeEl('button', 'comm-chip-btn comm-reset-btn', 'Reset filters');
    this.resetFiltersBtn.type = 'button';
    this.resetFiltersBtn.hidden = true;
    this.resetFiltersBtn.addEventListener('click', () => this.resetFilters());

    this.densityBtn = makeEl('button', 'comm-chip-btn comm-density-btn', 'Compact view');
    this.densityBtn.type = 'button';
    this.densityBtn.setAttribute('aria-pressed', 'false');
    this.densityBtn.title = 'Toggle compact course list';
    this.densityBtn.addEventListener('click', () => {
      this.compact = !this.compact;
      this.grid.classList.toggle('is-compact', this.compact);
      this.densityBtn.setAttribute('aria-pressed', String(this.compact));
      this.densityBtn.classList.toggle('is-active', this.compact);
      this.densityBtn.textContent = this.compact ? 'Card view' : 'Compact view';
      this.hooks.onCue?.('paper');
    });
    toolbarActions.append(this.resetFiltersBtn, this.densityBtn);
    toolbar.append(this.countLabel, toolbarActions);

    this.statusBar = makeEl('div', 'comm-status');
    this.statusBar.hidden = true;

    const scroll = makeEl('div', 'comm-scroll');
    this.scrollEl = scroll;
    this.grid = makeEl('div', 'comm-grid');
    scroll.append(this.statusBar, this.grid);

    // Pinned page-by-page navigation bar
    this.pagerWrap = makeEl('nav', 'comm-pager');
    this.pagerWrap.setAttribute('aria-label', 'Course pages');
    this.pagerWrap.hidden = true;

    this.prevPageBtn = makeEl('button', 'comm-btn comm-btn-secondary comm-prev-btn', '← Prev');
    this.prevPageBtn.type = 'button';
    this.prevPageBtn.disabled = true;
    this.prevPageBtn.addEventListener('click', () => {
      if (this.pageIndex > 0 && !this.loading) {
        this.hooks.onCue?.('paper');
        void this.loadPage(this.pageIndex - 1, 'pager-prev');
      }
    });

    this.pageLabel = makeEl('span', 'comm-page-label', 'Page 1');
    this.pageLabel.setAttribute('aria-live', 'polite');

    this.nextPageBtn = makeEl('button', 'comm-btn comm-btn-secondary comm-next-btn', 'Next →');
    this.nextPageBtn.type = 'button';
    this.nextPageBtn.disabled = true;
    this.nextPageBtn.addEventListener('click', () => {
      if (this.nextCursor && !this.loading) {
        this.hooks.onCue?.('paper');
        void this.loadPage(this.pageIndex + 1, 'pager-next');
      }
    });

    this.pagerWrap.append(this.prevPageBtn, this.pageLabel, this.nextPageBtn);

    this.drawerHost = makeEl('div', 'comm-drawer-host');
    this.drawerHost.hidden = true;

    this.root.addEventListener('keydown', (event) => this.onBoardKey(event));
    this.root.append(head, tabBar, filters, toolbar, scroll, this.pagerWrap, this.drawerHost);
    this.syncTabs();
    this.syncHeaderMeta();
    this.syncToolbar();
  }

  private addOption(select: HTMLSelectElement, value: string, label: string): void {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    select.appendChild(opt);
  }

  private onTabKey(event: KeyboardEvent, current: CourseSortTab): void {
    const key = event.key.toLowerCase();
    const order = TABS.map((spec) => spec.id);
    const idx = order.indexOf(current);
    if (idx < 0) return;
    let nextIdx = -1;
    if (key === 'arrowright' || key === 'd') nextIdx = (idx + 1) % order.length;
    else if (key === 'arrowleft' || key === 'a') nextIdx = (idx - 1 + order.length) % order.length;
    else if (key === 'home') nextIdx = 0;
    else if (key === 'end') nextIdx = order.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const next = order[nextIdx];
    this.tabButtons.get(next)?.focus();
    if (this.tab !== next) {
      this.tab = next;
      this.hooks.onCue?.('paper');
      this.syncTabs();
      void this.refresh(true);
    }
  }

  private onBoardKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && this.dismissSubModal()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!this.drawerHost.hidden) return;
    const tag = (event.target as { tagName?: string } | null)?.tagName?.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === 'PageDown' && this.nextCursor && !this.loading) {
      event.preventDefault();
      this.hooks.onCue?.('paper');
      void this.loadPage(this.pageIndex + 1, 'first-card');
    } else if (event.key === 'PageUp' && this.pageIndex > 0 && !this.loading) {
      event.preventDefault();
      this.hooks.onCue?.('paper');
      void this.loadPage(this.pageIndex - 1, 'first-card');
    }
  }

  /** Close an open course detail drawer or inline handle editor before leaving the board. */
  dismissSubModal(): boolean {
    if (!this.drawerHost.hidden) {
      this.closeDrawer(true);
      return true;
    }
    if (!this.handleForm.hidden) {
      this.cancelHandleEdit();
      return true;
    }
    return false;
  }

  private hasActiveFilters(): boolean {
    return this.searchText.trim().length > 0 || this.themeFilter !== 'all' || this.diffFilter !== 'all';
  }

  private resetFilters(): void {
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchText = '';
    this.searchInput.value = '';
    this.themeFilter = 'all';
    this.themeSelect.value = 'all';
    this.diffFilter = 'all';
    this.diffSelect.value = 'all';
    this.hooks.onCue?.('paper');
    this.syncToolbar();
    void this.refresh(true);
  }

  private syncTabs(): void {
    for (const [id, btn] of this.tabButtons) {
      const active = id === this.tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    }
  }

  private syncToolbar(): void {
    this.resetFiltersBtn.hidden = !this.hasActiveFilters();
    if (this.loading && this.items.length === 0) {
      this.countLabel.textContent = 'Loading…';
      return;
    }
    if (this.items.length === 0) {
      this.countLabel.textContent = '0 courses';
      return;
    }
    const start = this.pageIndex * this.pageSize + 1;
    const end = start + this.items.length - 1;
    if (typeof this.pageTotal === 'number' && this.pageTotal >= end) {
      this.countLabel.textContent = `Showing ${start}–${end} of ${this.pageTotal}`;
    } else {
      this.countLabel.textContent = `Showing ${start}–${end}`;
    }
  }

  private syncPager(): void {
    const hasMultiplePages = this.pageIndex > 0 || Boolean(this.nextCursor);
    this.pagerWrap.hidden = !hasMultiplePages;
    this.prevPageBtn.disabled = this.loading || this.pageIndex <= 0;
    this.nextPageBtn.disabled = this.loading || !this.nextCursor;
    const totalPages = typeof this.pageTotal === 'number' && this.pageTotal > 0
      ? Math.max(this.pageIndex + 1, Math.ceil(this.pageTotal / this.pageSize))
      : null;
    this.pageLabel.textContent = totalPages
      ? `Page ${this.pageIndex + 1} of ${totalPages}`
      : `Page ${this.pageIndex + 1}`;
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
    if (reset) {
      this.pageCursors = [null];
      this.pageIndex = 0;
      this.pageTotal = undefined;
      this.nextCursor = null;
      await this.loadPage(0);
    } else if (this.nextCursor) {
      await this.loadPage(this.pageIndex + 1);
    }
  }

  private async loadPage(
    targetIndex: number,
    focusAfter?: 'first-card' | 'pager-prev' | 'pager-next',
  ): Promise<void> {
    if (targetIndex < 0 || targetIndex >= this.pageCursors.length) return;
    const seq = ++this.loadSeq;
    this.loading = true;
    this.pageIndex = targetIndex;
    const cursor = this.pageCursors[targetIndex] ?? null;

    if (targetIndex === 0 && this.items.length === 0) {
      this.statusBar.hidden = true;
      this.grid.replaceChildren(makeEl('div', 'comm-empty', 'Loading courses…'));
    }
    this.syncToolbar();
    this.syncPager();

    try {
      const page = await getCommunityService().listCourses({
        tab: this.tab,
        q: this.searchText,
        theme: this.themeFilter,
        difficulty: this.diffFilter,
        cursor,
        limit: this.pageSize,
      });
      if (seq !== this.loadSeq) return;
      this.items = page.items;
      this.nextCursor = page.nextCursor;
      this.pageTotal = page.total;
      if (page.nextCursor) {
        this.pageCursors[targetIndex + 1] = page.nextCursor;
      } else {
        this.pageCursors.length = targetIndex + 1;
      }
      this.loading = false;
      this.renderGrid();
      this.scrollEl.scrollTop = 0;
      this.syncToolbar();
      this.syncPager();
      this.restoreFocusAfterPageTurn(focusAfter);
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.loading = false;
      const msg = err instanceof Error ? err.message : 'Could not load community courses.';
      this.items = [];
      this.nextCursor = null;
      this.grid.replaceChildren();
      const box = makeEl('div', 'comm-empty is-error');
      const p = makeEl('p', '', msg);
      const retry = makeEl('button', 'comm-btn comm-btn-secondary', 'Retry');
      retry.type = 'button';
      retry.addEventListener('click', () => void this.loadPage(this.pageIndex));
      box.append(p, retry);
      this.grid.appendChild(box);
      this.syncToolbar();
      this.syncPager();
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false;
        this.syncPager();
      }
    }
  }

  private restoreFocusAfterPageTurn(mode?: 'first-card' | 'pager-prev' | 'pager-next'): void {
    if (!mode) return;
    if (mode === 'first-card') {
      const firstPlay = this.grid.querySelector<HTMLButtonElement>('.comm-play-btn');
      (firstPlay ?? this.backButton).focus();
      return;
    }
    if (mode === 'pager-next') {
      if (!this.nextPageBtn.disabled) this.nextPageBtn.focus();
      else if (!this.prevPageBtn.disabled) this.prevPageBtn.focus();
      else this.grid.querySelector<HTMLButtonElement>('.comm-play-btn')?.focus();
      return;
    }
    if (mode === 'pager-prev') {
      if (!this.prevPageBtn.disabled) this.prevPageBtn.focus();
      else if (!this.nextPageBtn.disabled) this.nextPageBtn.focus();
      else this.grid.querySelector<HTMLButtonElement>('.comm-play-btn')?.focus();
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
      } else if (this.hasActiveFilters()) {
        const reset = makeEl('button', 'comm-btn comm-btn-secondary', 'Reset Filters');
        reset.type = 'button';
        reset.addEventListener('click', () => this.resetFilters());
        empty.appendChild(reset);
      }
      this.grid.appendChild(empty);
      return;
    }

    for (const course of this.items) {
      this.grid.appendChild(this.buildCard(course));
    }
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
      void this.openDrawer(course.id, isOwner, infoBtn);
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

  private closeDrawer(restoreFocus = false): void {
    this.drawerSeq++;
    this.drawerHost.hidden = true;
    this.drawerHost.replaceChildren();
    const target = this.drawerReturnFocus;
    this.drawerReturnFocus = null;
    if (restoreFocus && target && target.isConnected) {
      target.focus();
    }
  }

  private async openDrawer(courseId: string, isOwner: boolean, trigger?: HTMLElement): Promise<void> {
    const seq = ++this.drawerSeq;
    this.drawerReturnFocus = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    this.drawerHost.hidden = false;
    this.drawerHost.replaceChildren(makeEl('div', 'comm-drawer-card', 'Loading course details…'));

    let detail: CommunityCourseDetail;
    try {
      detail = await getCommunityService().getCourse(courseId);
    } catch (err) {
      if (seq !== this.drawerSeq || !this.isOpen || this.drawerHost.hidden) return;
      const card = makeEl('div', 'comm-drawer-card');
      const closeBtn = this.makeCloseDrawerBtn();
      card.append(
        makeEl('p', '', err instanceof Error ? err.message : 'Could not load course details.'),
        closeBtn,
      );
      this.drawerHost.replaceChildren(card);
      closeBtn.focus();
      return;
    }

    if (seq !== this.drawerSeq || !this.isOpen || this.drawerHost.hidden) return;

    const card = makeEl('div', 'comm-drawer-card');
    card.addEventListener('click', (e) => e.stopPropagation());
    this.drawerHost.onclick = () => this.closeDrawer(true);

    const head = makeEl('div', 'comm-drawer-head');
    const titleWrap = makeEl('div', '');
    titleWrap.append(
      makeEl('div', 'comm-drawer-kicker', `COURSE #${detail.shortCode} · BY ${detail.author.toUpperCase()}`),
      makeEl('h3', 'comm-drawer-title', detail.title),
    );
    const closeBtn = this.makeCloseDrawerBtn();
    head.append(titleWrap, closeBtn);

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
        })
        .catch((err) => {
          this.flashStatus(err instanceof Error ? err.message : 'Could not report course.', true);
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
    closeBtn.focus();
  }

  private makeCloseDrawerBtn(): HTMLButtonElement {
    const btn = makeEl('button', 'comm-btn comm-btn-secondary', 'Close');
    btn.type = 'button';
    btn.addEventListener('click', () => this.closeDrawer(true));
    return btn;
  }
}

import type { CustomItemKind, CustomPropKind } from '../sim/custom-level';
import {
  CATALOG,
  getCatalogEntry,
  getPropKindOption,
  PALETTE_CATEGORIES,
  PROP_KIND_OPTIONS,
  type CatalogEntry,
  type PaletteCategory,
  type PropKindOption,
} from './catalog';
import { uiIcon, type EditorIconName } from './editor-icons';
import { objectArtSvg } from './object-art';
import { PALETTE_OBJECT_INFO, type PaletteDanger } from './palette-info';
import {
  clampPaletteHeight,
  DEFAULT_PALETTE_HEIGHT,
  loadPalettePrefs,
  MAX_PALETTE_HEIGHT,
  MIN_PALETTE_HEIGHT,
  recordRecentKind,
  savePalettePrefs,
  toggleFavoriteKind,
  type PalettePrefs,
} from './palette-prefs';
import type { PrefabDef } from './prefabs';
import type { EditorSelection } from './selection';
import type { EditorTool } from './types';
import type { EditorMinimap } from './ui-minimap';
import { escapeHtml } from './utils';

export type PaletteFilter = 'all' | 'favorites' | 'recent' | PaletteCategory;

export interface PaletteSyncSnapshot {
  tool: EditorTool;
  placeKind: CustomItemKind;
  placePropKind?: CustomPropKind;
  activePrefabId?: string | null;
  prefabs?: readonly PrefabDef[];
  selection: EditorSelection;
}

export interface PalettePanelHost {
  readonly root: HTMLDivElement;
  readonly minimap: EditorMinimap;
  isCompact: () => boolean;
  isDrawerOpen: () => boolean;
  setDrawerOpen: (open: boolean) => void;
  isEditVisible: () => boolean;
  onPlaceKindChange: (kind: CustomItemKind, propKind?: CustomPropKind) => void;
  onToolChange: (tool: EditorTool) => void;
  onDropPlace: (kind: CustomItemKind, clientX: number, clientY: number, propKind?: CustomPropKind) => void;
  onPrefabPlace?: (id: string) => void;
  onDeletePrefab?: (id: string) => void;
  onOpenSavePrefab: () => void;
  onOpenRenamePrefab: (prefab: PrefabDef) => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
}

interface DragState {
  kind: CustomItemKind;
  propKind?: CustomPropKind;
  pointerId: number;
  startX: number;
  startY: number;
  started: boolean;
}

const DANGER_COPY: Record<PaletteDanger, string> = {
  lethal: 'Lethal hazard',
  tricky: 'Timing hazard',
  helpful: 'Helpful tool',
  neutral: 'Marker / decor',
};

export class EditorPalettePanel {
  readonly element: HTMLDivElement;
  readonly grid: HTMLDivElement;
  readonly dragGhost: HTMLDivElement;

  private readonly collapseBtn: HTMLButtonElement;
  private readonly resizeHandle: HTMLDivElement;
  private readonly searchInput: HTMLInputElement;
  private readonly searchWrap: HTMLDivElement;
  private readonly searchClearBtn: HTMLButtonElement;
  private readonly quickFavoritesBtn: HTMLButtonElement;
  private readonly quickRecentBtn: HTMLButtonElement;
  private readonly favoriteCountEl: HTMLSpanElement;
  private readonly recentCountEl: HTMLSpanElement;
  private readonly tabsEl: HTMLDivElement;
  private readonly emptyEl: HTMLDivElement;
  private readonly infoEl: HTMLElement;
  private readonly countEl: HTMLSpanElement;
  private readonly dragGhostArt: HTMLSpanElement;
  private readonly dragGhostLabel: HTMLSpanElement;

  private prefs: PalettePrefs;
  private filter: PaletteFilter = 'all';
  private query = '';
  private infoKind: CustomItemKind | null = null;
  private infoPropKind: CustomPropKind | null = null;
  private lastKey = '';
  private lastSnapshot: PaletteSyncSnapshot | null = null;
  private dragState: DragState | null = null;
  private suppressClickUntil = 0;
  private resizing = false;

  private readonly handleDragMove: (e: PointerEvent) => void;
  private readonly handleDragEnd: (e: PointerEvent) => void;
  private readonly handleDragCancel: () => void;

  constructor(private readonly host: PalettePanelHost) {
    this.prefs = loadPalettePrefs();

    this.element = document.createElement('div');
    this.element.className = 'ed-palette';
    this.element.dataset.tour = 'palette';

    this.resizeHandle = document.createElement('div');
    this.resizeHandle.className = 'ed-palette-resize';
    this.resizeHandle.setAttribute('role', 'separator');
    this.resizeHandle.setAttribute('aria-orientation', 'horizontal');
    this.resizeHandle.setAttribute('aria-label', 'Drag to resize object palette');
    this.resizeHandle.tabIndex = 0;
    this.resizeHandle.title = 'Drag up or down to resize the palette · double-click to reset';
    this.resizeHandle.innerHTML = '<span class="ed-resize-grip"></span>';
    this.resizeHandle.addEventListener('pointerdown', (e) => this.startResize(e));
    this.resizeHandle.addEventListener('dblclick', () => {
      this.prefs = { ...this.prefs, paletteHeight: DEFAULT_PALETTE_HEIGHT, paletteCollapsed: false };
      savePalettePrefs(this.prefs);
      this.applyPrefs();
    });
    this.resizeHandle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? 24 : -24;
        this.prefs = { ...this.prefs, paletteHeight: clampPaletteHeight(this.prefs.paletteHeight + delta) };
        savePalettePrefs(this.prefs);
        this.applyPrefs();
      } else if (e.key === 'Home') {
        e.preventDefault();
        this.prefs = { ...this.prefs, paletteHeight: DEFAULT_PALETTE_HEIGHT };
        savePalettePrefs(this.prefs);
        this.applyPrefs();
      }
    });

    const minimapRow = document.createElement('div');
    minimapRow.className = 'ed-minimap-row';
    const minimapLabel = document.createElement('span');
    minimapLabel.className = 'ed-minimap-label';
    minimapLabel.textContent = 'Profile';

    this.collapseBtn = document.createElement('button');
    this.collapseBtn.type = 'button';
    this.collapseBtn.className = 'ed-palette-collapse';
    this.collapseBtn.innerHTML = uiIcon('chevronDown');
    this.collapseBtn.addEventListener('click', () => {
      this.host.onCue?.('paper');
      this.handleCollapse();
    });

    minimapRow.append(minimapLabel, host.minimap.track, host.minimap.readout, this.collapseBtn);

    const paletteBody = document.createElement('div');
    paletteBody.className = 'ed-palette-body';

    const paletteHeader = document.createElement('div');
    paletteHeader.className = 'ed-palette-header';

    const paletteTitleWrap = document.createElement('div');
    paletteTitleWrap.className = 'ed-palette-title-wrap';
    const paletteTitle = document.createElement('span');
    paletteTitle.className = 'ed-palette-title';
    paletteTitle.textContent = 'Objects';
    this.countEl = document.createElement('span');
    this.countEl.className = 'ed-palette-count';
    paletteTitleWrap.append(paletteTitle, this.countEl);

    this.searchWrap = document.createElement('div');
    this.searchWrap.className = 'ed-palette-search';
    this.searchWrap.innerHTML = uiIcon('search');
    this.searchInput = document.createElement('input');
    this.searchInput.type = 'text';
    this.searchInput.className = 'ed-search-input';
    this.searchInput.placeholder = 'Search objects, hazards, props…';
    this.searchInput.setAttribute('aria-label', 'Search all objects');
    this.searchInput.addEventListener('input', () => {
      this.query = this.searchInput.value;
      this.updateSearchClearButton();
      this.render();
    });
    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (this.query) {
          this.query = '';
          this.searchInput.value = '';
          this.updateSearchClearButton();
          this.render();
        } else {
          this.searchInput.blur();
        }
      }
    });
    this.searchClearBtn = document.createElement('button');
    this.searchClearBtn.type = 'button';
    this.searchClearBtn.className = 'ed-search-clear';
    this.searchClearBtn.innerHTML = uiIcon('close');
    this.searchClearBtn.title = 'Clear search';
    this.searchClearBtn.setAttribute('aria-label', 'Clear search');
    this.searchClearBtn.hidden = true;
    this.searchClearBtn.addEventListener('click', () => {
      this.query = '';
      this.searchInput.value = '';
      this.updateSearchClearButton();
      this.render();
      this.searchInput.focus();
    });
    this.searchWrap.append(this.searchInput, this.searchClearBtn);

    const quickFilters = document.createElement('div');
    quickFilters.className = 'ed-palette-filters';
    this.quickFavoritesBtn = document.createElement('button');
    this.quickFavoritesBtn.type = 'button';
    this.quickFavoritesBtn.className = 'ed-filter-chip';
    const favIcon = document.createElement('span');
    favIcon.innerHTML = uiIcon('star');
    const favText = document.createElement('span');
    favText.textContent = 'Favorites';
    this.favoriteCountEl = document.createElement('span');
    this.favoriteCountEl.className = 'ed-filter-count';
    this.quickFavoritesBtn.append(favIcon, favText, this.favoriteCountEl);
    this.quickFavoritesBtn.title = 'Show pinned favorite objects';
    this.quickFavoritesBtn.addEventListener('click', () => this.toggleQuickFilter('favorites'));

    this.quickRecentBtn = document.createElement('button');
    this.quickRecentBtn.type = 'button';
    this.quickRecentBtn.className = 'ed-filter-chip';
    const recentIcon = document.createElement('span');
    recentIcon.innerHTML = uiIcon('clock');
    const recentText = document.createElement('span');
    recentText.textContent = 'Recent';
    this.recentCountEl = document.createElement('span');
    this.recentCountEl.className = 'ed-filter-count';
    this.quickRecentBtn.append(recentIcon, recentText, this.recentCountEl);
    this.quickRecentBtn.title = 'Show recently placed objects';
    this.quickRecentBtn.addEventListener('click', () => this.toggleQuickFilter('recent'));
    quickFilters.append(this.quickFavoritesBtn, this.quickRecentBtn);

    paletteHeader.append(paletteTitleWrap, this.searchWrap, quickFilters);

    this.tabsEl = document.createElement('div');
    this.tabsEl.className = 'ed-cat-tabs';
    this.tabsEl.setAttribute('role', 'tablist');
    this.tabsEl.setAttribute('aria-label', 'Object categories');

    const paletteContent = document.createElement('div');
    paletteContent.className = 'ed-palette-content';
    const paletteScroll = document.createElement('div');
    paletteScroll.className = 'ed-palette-scroll';

    this.grid = document.createElement('div');
    this.grid.className = 'ed-object-grid';

    this.emptyEl = document.createElement('div');
    this.emptyEl.className = 'ed-palette-empty';
    this.emptyEl.hidden = true;

    paletteScroll.append(this.grid, this.emptyEl);

    this.infoEl = document.createElement('aside');
    this.infoEl.className = 'ed-palette-info';
    this.infoEl.setAttribute('aria-live', 'polite');

    paletteContent.append(paletteScroll, this.infoEl);
    paletteBody.append(paletteHeader, this.tabsEl, paletteContent);
    this.element.append(this.resizeHandle, minimapRow, paletteBody);

    this.dragGhost = document.createElement('div');
    this.dragGhost.className = 'ed-drag-ghost';
    this.dragGhost.hidden = true;
    this.dragGhostArt = document.createElement('span');
    this.dragGhostArt.className = 'ed-drag-ghost-art';
    const dragCopy = document.createElement('span');
    dragCopy.className = 'ed-drag-ghost-copy';
    this.dragGhostLabel = document.createElement('strong');
    const dragSub = document.createElement('small');
    dragSub.textContent = 'Drop on the mountain to place';
    dragCopy.append(this.dragGhostLabel, dragSub);
    this.dragGhost.append(this.dragGhostArt, dragCopy);

    this.handleDragMove = (e) => this.onDragMove(e);
    this.handleDragEnd = (e) => this.onDragEnd(e);
    this.handleDragCancel = () => this.cancelDrag();
    window.addEventListener('pointermove', this.handleDragMove);
    window.addEventListener('pointerup', this.handleDragEnd);
    window.addEventListener('pointercancel', this.handleDragCancel);

    this.applyPrefs();
  }

  get isCollapsed(): boolean {
    return this.prefs.paletteCollapsed;
  }

  isSearchEscapeConsumed(target: EventTarget | null): boolean {
    return target === this.searchInput && this.query.length > 0;
  }

  syncCategoryForExternalPlace(kind: CustomItemKind, changedKind: boolean): void {
    const entry = getCatalogEntry(kind);
    if (
      this.filter !== 'all' &&
      this.filter !== 'favorites' &&
      this.filter !== 'recent' &&
      this.filter !== entry.category
    ) {
      this.filter = entry.category;
      this.query = '';
      this.searchInput.value = '';
      this.updateSearchClearButton();
    }
    if (changedKind) {
      this.infoKind = kind;
    }
  }

  sync(snapshot: PaletteSyncSnapshot): void {
    this.lastSnapshot = snapshot;
    const key = this.buildKey(snapshot);
    if (key !== this.lastKey) {
      this.render();
    }
  }

  ensureExpanded(): void {
    if (!this.host.isCompact() && this.prefs.paletteCollapsed) {
      this.prefs = { ...this.prefs, paletteCollapsed: false };
      savePalettePrefs(this.prefs);
      this.applyPrefs();
    }
  }

  selectCategoryFilter(filter: PaletteFilter): void {
    this.filter = filter;
    this.query = '';
    this.searchInput.value = '';
    this.updateSearchClearButton();
    this.render();
  }

  noteRecentKind(kind: CustomItemKind): void {
    if (this.prefs.recent[0] === kind) return;
    this.prefs = { ...this.prefs, recent: recordRecentKind(this.prefs.recent, kind) };
    savePalettePrefs(this.prefs);
    this.updateQuickFilters();
  }

  showInfo(kind: CustomItemKind, propKind?: CustomPropKind): void {
    const nextProp = kind === 'prop' ? propKind ?? null : null;
    if (
      this.infoKind === kind &&
      this.infoPropKind === nextProp &&
      this.infoEl.dataset.kind === kind &&
      (this.infoEl.dataset.propKind ?? '') === (nextProp ?? '')
    ) {
      return;
    }
    this.infoKind = kind;
    this.infoPropKind = nextProp;
    this.infoEl.dataset.prefabId = '';
    this.renderInfo(kind, nextProp);
  }

  focusSearch(): void {
    if (!this.host.isEditVisible()) return;
    if (this.host.isCompact()) {
      if (!this.host.isDrawerOpen()) this.host.setDrawerOpen(true);
    } else {
      this.ensureExpanded();
    }
    window.requestAnimationFrame(() => {
      this.searchInput.focus();
      this.searchInput.select();
    });
  }

  updateCollapseUi(): void {
    const compact = this.host.isCompact();
    const drawerOpen = this.host.isDrawerOpen();
    const collapsed = compact ? !drawerOpen : this.prefs.paletteCollapsed;
    this.element.classList.toggle('is-collapsed', !compact && this.prefs.paletteCollapsed);
    this.collapseBtn.innerHTML = uiIcon(collapsed ? 'chevronUp' : 'chevronDown');
    const label = compact
      ? drawerOpen
        ? 'Close object palette'
        : 'Open object palette'
      : this.prefs.paletteCollapsed
        ? 'Expand object palette'
        : 'Collapse object palette';
    this.collapseBtn.title = label;
    this.collapseBtn.setAttribute('aria-label', label);
    this.collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  destroy(): void {
    window.removeEventListener('pointermove', this.handleDragMove);
    window.removeEventListener('pointerup', this.handleDragEnd);
    window.removeEventListener('pointercancel', this.handleDragCancel);
  }

  private buildKey(state: PaletteSyncSnapshot | null): string {
    const isPlacing = state?.tool === 'place' || state?.tool === 'repeat';
    const active =
      isPlacing && state
        ? `${state.tool}:${state.tool === 'place' && state.activePrefabId ? state.activePrefabId : `${state.placeKind}:${state.placePropKind ?? ''}`}`
        : '';
    const activePrefab = state?.activePrefabId ?? '';
    const prefabSig = (state?.prefabs ?? [])
      .map((p) => `${p.id}:${p.name}:${p.items.length}:${p.terrain ? 't' : ''}:${p.updatedAt ?? ''}`)
      .join(',');
    const recentSig = this.filter === 'recent' ? this.prefs.recent.join(',') : '';
    return [
      active,
      activePrefab,
      prefabSig,
      state?.selection.kind ?? '',
      this.filter,
      this.query,
      this.prefs.favorites.join(','),
      recentSig,
    ].join('|');
  }

  private applyPrefs(): void {
    const height = clampPaletteHeight(this.prefs.paletteHeight);
    this.host.root.style.setProperty('--ed-palette-h', `${height}px`);
    this.resizeHandle.setAttribute('aria-valuenow', String(height));
    this.resizeHandle.setAttribute('aria-valuemin', String(MIN_PALETTE_HEIGHT));
    this.resizeHandle.setAttribute('aria-valuemax', String(MAX_PALETTE_HEIGHT));
    this.updateCollapseUi();
  }

  private handleCollapse(): void {
    if (this.host.isCompact()) {
      this.host.setDrawerOpen(!this.host.isDrawerOpen());
      return;
    }
    this.prefs = { ...this.prefs, paletteCollapsed: !this.prefs.paletteCollapsed };
    savePalettePrefs(this.prefs);
    this.applyPrefs();
  }

  private updateSearchClearButton(): void {
    this.searchClearBtn.hidden = this.query.length === 0;
    this.searchWrap.classList.toggle('has-query', this.query.length > 0);
  }

  private toggleQuickFilter(filter: 'favorites' | 'recent'): void {
    this.filter = this.filter === filter && !this.query ? 'all' : filter;
    if (this.query) {
      this.query = '';
      this.searchInput.value = '';
      this.updateSearchClearButton();
    }
    this.host.onCue?.('paper');
    this.render();
  }

  private visibleEntries(hideGenericProp = false): CatalogEntry[] {
    const q = this.query.trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      return CATALOG.filter((entry) => {
        if (entry.kind === 'prop' && (this.filter === 'scenery' || hideGenericProp)) return false;
        const info = PALETTE_OBJECT_INFO[entry.kind];
        const categoryLabel = PALETTE_CATEGORIES.find((c) => c.id === entry.category)?.label ?? '';
        const haystack =
          `${entry.label} ${entry.shortLabel} ${entry.blurb} ${entry.kind} ${categoryLabel} ${info.role} ${info.garyReacts} ${info.tip}`.toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      });
    }
    if (this.filter === 'all') return [...CATALOG];
    if (this.filter === 'favorites') return this.prefs.favorites.map((kind) => getCatalogEntry(kind));
    if (this.filter === 'recent') return this.prefs.recent.map((kind) => getCatalogEntry(kind));
    if (this.filter === 'prefabs') return [];
    if (this.filter === 'scenery') return [];
    return CATALOG.filter((entry) => entry.category === this.filter);
  }

  private matchingPropVariants(): readonly PropKindOption[] {
    const q = this.query.trim().toLowerCase();
    if (!q) {
      return this.filter === 'scenery' ? PROP_KIND_OPTIONS : [];
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return PROP_KIND_OPTIONS.filter((option) => {
      const haystack = `prop scenery ${option.propKind} ${option.label} ${option.shortLabel}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }

  private matchingPrefabs(): PrefabDef[] {
    const prefabs = this.lastSnapshot?.prefabs ?? [];
    const q = this.query.trim().toLowerCase();
    if (!q) {
      return this.filter === 'prefabs' ? [...prefabs] : [];
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return prefabs.filter((prefab) => {
      const kinds = prefab.items.map((it) => `${it.kind} ${getCatalogEntry(it.kind).label}`).join(' ');
      const haystack = `${prefab.name} ${prefab.description ?? ''} ${kinds} prefab prefabs`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }

  render(): void {
    this.lastKey = this.buildKey(this.lastSnapshot);
    const hasQuery = this.query.trim().length > 0;
    const showingPrefabs = !hasQuery && this.filter === 'prefabs';
    const propVariants = this.matchingPropVariants();
    const entries = this.visibleEntries(propVariants.length > 0);
    const prefabs = this.matchingPrefabs();
    const total = entries.length + prefabs.length + propVariants.length;
    const isPlacingOrRepeating = this.lastSnapshot?.tool === 'place' || this.lastSnapshot?.tool === 'repeat';
    const isRepeating = this.lastSnapshot?.tool === 'repeat';
    const activeKind = isPlacingOrRepeating ? this.lastSnapshot!.placeKind : null;
    const activePropKind = isPlacingOrRepeating ? this.lastSnapshot!.placePropKind ?? null : null;
    const activePrefabId =
      this.lastSnapshot?.tool === 'place' ? this.lastSnapshot.activePrefabId ?? null : null;

    this.renderTabs();
    this.updateQuickFilters();

    if (hasQuery) {
      this.countEl.textContent = `${total} match${total === 1 ? '' : 'es'} across all objects & prefabs`;
    } else if (showingPrefabs) {
      this.countEl.textContent = `${prefabs.length} prefab${prefabs.length === 1 ? '' : 's'}`;
    } else if (this.filter === 'all') {
      this.countEl.textContent = `${CATALOG.length} objects`;
    } else if (this.filter === 'favorites') {
      this.countEl.textContent = `${entries.length} favorite${entries.length === 1 ? '' : 's'}`;
    } else if (this.filter === 'recent') {
      this.countEl.textContent = `${entries.length} recently used`;
    } else {
      const cat = PALETTE_CATEGORIES.find((c) => c.id === this.filter);
      this.countEl.textContent = `${cat?.label ?? ''} · ${entries.length + propVariants.length}`;
    }

    this.grid.textContent = '';
    this.grid.hidden = total === 0;
    this.emptyEl.hidden = total > 0;
    if (total === 0) {
      this.renderEmpty();
    } else {
      if (showingPrefabs) {
        const saveCard = document.createElement('button');
        saveCard.type = 'button';
        saveCard.className = 'ed-prefab-save-card';
        saveCard.innerHTML = `${uiIcon('plus')}<span><strong>Save Selection as Prefab</strong><small>Reuse selected objects + optional terrain</small></span>`;
        saveCard.addEventListener('click', () => {
          this.host.onCue?.('paper');
          this.host.onOpenSavePrefab();
        });
        this.grid.appendChild(saveCard);
      }
      for (const prefab of prefabs) {
        this.grid.appendChild(this.buildPrefabCard(prefab, activePrefabId === prefab.id));
      }
      for (const entry of entries) {
        this.grid.appendChild(this.buildPaletteCard(entry, activeKind === entry.kind, isRepeating));
      }
      for (const option of propVariants) {
        this.grid.appendChild(
          this.buildPropVariantCard(
            option,
            activeKind === 'prop' && activePropKind === option.propKind,
            isRepeating,
          ),
        );
      }
    }

    if (showingPrefabs && prefabs.length > 0 && this.infoEl.dataset.prefabId !== prefabs[0].id) {
      this.renderPrefabInfo(prefabs[0]);
      return;
    }
    const preferredKind = this.infoKind && CATALOG.some((e) => e.kind === this.infoKind) ? this.infoKind : null;
    const infoTarget =
      preferredKind ?? activeKind ?? entries[0]?.kind ?? (propVariants.length > 0 ? 'prop' : 'pond');
    if (entries.length > 0 || propVariants.length > 0 || !showingPrefabs) {
      this.infoKind = infoTarget;
      const infoProp =
        infoTarget === 'prop'
          ? this.infoPropKind ?? (activeKind === 'prop' ? activePropKind : propVariants[0]?.propKind) ?? null
          : null;
      this.infoPropKind = infoProp;
      this.renderInfo(infoTarget, infoProp);
    }
  }

  private updateQuickFilters(): void {
    const q = this.query.trim();
    const favActive = this.filter === 'favorites' && !q;
    const recentActive = this.filter === 'recent' && !q;
    this.quickFavoritesBtn.classList.toggle('is-active', favActive);
    this.quickFavoritesBtn.setAttribute('aria-pressed', String(favActive));
    this.favoriteCountEl.textContent = String(this.prefs.favorites.length);
    this.quickRecentBtn.classList.toggle('is-active', recentActive);
    this.quickRecentBtn.setAttribute('aria-pressed', String(recentActive));
    this.recentCountEl.textContent = String(this.prefs.recent.length);
  }

  private renderEmpty(): void {
    this.emptyEl.textContent = '';
    const q = this.query.trim();
    const icon = document.createElement('span');
    icon.className = 'ed-palette-empty-icon';
    icon.innerHTML = uiIcon(q ? 'search' : this.filter === 'favorites' ? 'star' : 'clock');
    const msg = document.createElement('p');
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'ed-mini-btn';
    if (q) {
      msg.textContent = `No objects match “${q}”.`;
      action.textContent = 'Clear Search';
      action.addEventListener('click', () => {
        this.query = '';
        this.searchInput.value = '';
        this.updateSearchClearButton();
        this.render();
      });
    } else if (this.filter === 'favorites') {
      msg.textContent = 'No favorites pinned yet. Tap the star on any object card to keep it handier.';
      action.textContent = 'Browse All Objects';
      action.addEventListener('click', () => {
        this.filter = 'all';
        this.render();
      });
    } else {
      msg.textContent = 'No objects placed yet. Pick one from the palette and drop it onto the mountain.';
      action.textContent = 'Browse All Objects';
      action.addEventListener('click', () => {
        this.filter = 'all';
        this.render();
      });
    }
    this.emptyEl.append(icon, msg, action);
  }

  private renderTabs(): void {
    this.tabsEl.textContent = '';
    const q = this.query.trim();
    const addTab = (filter: PaletteFilter, label: string, icon?: EditorIconName, dotColor?: string, count?: number) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-cat-tab';
      btn.setAttribute('role', 'tab');
      const active = !q && this.filter === filter && filter !== 'favorites' && filter !== 'recent';
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
      if (icon) {
        const ic = document.createElement('span');
        ic.className = 'ed-cat-icon';
        ic.innerHTML = uiIcon(icon);
        btn.appendChild(ic);
      }
      if (dotColor) {
        const dot = document.createElement('span');
        dot.className = 'ed-cat-dot';
        dot.style.background = dotColor;
        btn.appendChild(dot);
      }
      const text = document.createElement('span');
      text.textContent = label;
      btn.appendChild(text);
      if (count !== undefined) {
        const countEl = document.createElement('span');
        countEl.className = 'ed-cat-count';
        countEl.textContent = String(count);
        btn.appendChild(countEl);
      }
      btn.addEventListener('click', () => {
        this.filter = filter;
        if (this.query) {
          this.query = '';
          this.searchInput.value = '';
          this.updateSearchClearButton();
        }
        this.host.onCue?.('paper');
        this.render();
      });
      this.tabsEl.appendChild(btn);
    };

    addTab('all', 'All', 'grid', undefined, CATALOG.length);
    for (const cat of PALETTE_CATEGORIES) {
      const count =
        cat.id === 'prefabs'
          ? (this.lastSnapshot?.prefabs?.length ?? 0)
          : cat.id === 'scenery'
            ? PROP_KIND_OPTIONS.length
            : CATALOG.filter((entry) => entry.category === cat.id).length;
      addTab(cat.id, cat.label, undefined, cat.color, count);
    }
  }

  private buildPaletteCard(entry: CatalogEntry, active: boolean, repeating = false): HTMLElement {
    const isFav = this.prefs.favorites.includes(entry.kind);
    const category = PALETTE_CATEGORIES.find((c) => c.id === entry.category);
    const card = document.createElement('div');
    card.className = 'ed-object-card';
    card.classList.toggle('is-active', active);
    card.classList.toggle('is-favorite', isFav);
    card.dataset.kind = entry.kind;
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.setAttribute('aria-pressed', String(active));
    card.setAttribute('aria-label', `${entry.label} — ${entry.blurb}`);
    card.style.setProperty('--ed-object-accent', entry.color);

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `ed-card-fav${isFav ? ' is-fav' : ''}`;
    favBtn.innerHTML = uiIcon(isFav ? 'starFill' : 'star');
    favBtn.title = isFav ? `Remove ${entry.label} from favorites` : `Add ${entry.label} to favorites`;
    favBtn.setAttribute('aria-label', favBtn.title);
    favBtn.setAttribute('aria-pressed', String(isFav));
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFavorite(entry.kind);
    });

    const art = document.createElement('span');
    art.className = 'ed-card-art';
    art.innerHTML = objectArtSvg(entry.kind);

    const label = document.createElement('span');
    label.className = 'ed-card-label';
    label.textContent = entry.label;

    const metaRow = document.createElement('span');
    metaRow.className = 'ed-card-meta';
    const catDot = document.createElement('span');
    catDot.className = 'ed-card-dot';
    catDot.style.background = entry.color;
    const catLabel = document.createElement('span');
    catLabel.className = 'ed-card-cat';
    catLabel.textContent = category?.label ?? entry.category;
    metaRow.append(catDot, catLabel);

    card.append(favBtn, art, label, metaRow);
    if (active) {
      const stateBadge = document.createElement('span');
      stateBadge.className = 'ed-card-state';
      stateBadge.innerHTML = repeating
        ? `${uiIcon('duplicate')}<span>Repeating</span>`
        : `${uiIcon('pin')}<span>Placing</span>`;
      card.appendChild(stateBadge);
    }

    card.addEventListener('mouseenter', () => this.showInfo(entry.kind));
    card.addEventListener('focus', () => this.showInfo(entry.kind));
    card.addEventListener('click', (e) => {
      if (e.target instanceof HTMLElement && e.target.closest('.ed-card-fav')) return;
      if (performance.now() < this.suppressClickUntil) return;
      this.chooseObject(entry.kind);
    });
    card.addEventListener('keydown', (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.chooseObject(entry.kind);
      }
    });
    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      if (e.target instanceof HTMLElement && e.target.closest('.ed-card-fav')) return;
      this.dragState = {
        kind: entry.kind,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        started: false,
      };
    });
    card.addEventListener('dragstart', (e) => e.preventDefault());
    return card;
  }

  private buildPropVariantCard(option: PropKindOption, active: boolean, repeating = false): HTMLElement {
    const entry = getCatalogEntry('prop');
    const isFav = this.prefs.favorites.includes('prop');
    const category = PALETTE_CATEGORIES.find((c) => c.id === entry.category);
    const card = document.createElement('div');
    card.className = 'ed-object-card ed-prop-variant-card';
    card.classList.toggle('is-active', active);
    card.classList.toggle('is-favorite', isFav);
    card.dataset.kind = 'prop';
    card.dataset.propKind = option.propKind;
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.setAttribute('aria-pressed', String(active));
    card.setAttribute('aria-label', `${option.label} — ${entry.blurb}`);
    card.style.setProperty('--ed-object-accent', entry.color);

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `ed-card-fav${isFav ? ' is-fav' : ''}`;
    favBtn.innerHTML = uiIcon(isFav ? 'starFill' : 'star');
    favBtn.title = isFav ? `Remove ${entry.label} from favorites` : `Add ${entry.label} to favorites`;
    favBtn.setAttribute('aria-label', favBtn.title);
    favBtn.setAttribute('aria-pressed', String(isFav));
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFavorite('prop');
    });

    const art = document.createElement('span');
    art.className = 'ed-card-art';
    art.innerHTML = objectArtSvg('prop');

    const label = document.createElement('span');
    label.className = 'ed-card-label';
    label.textContent = option.label;

    const metaRow = document.createElement('span');
    metaRow.className = 'ed-card-meta';
    const catDot = document.createElement('span');
    catDot.className = 'ed-card-dot';
    catDot.style.background = entry.color;
    const catLabel = document.createElement('span');
    catLabel.className = 'ed-card-cat';
    catLabel.textContent = category?.label ?? entry.category;
    metaRow.append(catDot, catLabel);

    card.append(favBtn, art, label, metaRow);
    if (active) {
      const stateBadge = document.createElement('span');
      stateBadge.className = 'ed-card-state';
      stateBadge.innerHTML = repeating
        ? `${uiIcon('duplicate')}<span>Repeating</span>`
        : `${uiIcon('pin')}<span>Placing</span>`;
      card.appendChild(stateBadge);
    }

    card.addEventListener('mouseenter', () => this.showInfo('prop', option.propKind));
    card.addEventListener('focus', () => this.showInfo('prop', option.propKind));
    card.addEventListener('click', (e) => {
      if (e.target instanceof HTMLElement && e.target.closest('.ed-card-fav')) return;
      if (performance.now() < this.suppressClickUntil) return;
      this.chooseObject('prop', option.propKind);
    });
    card.addEventListener('keydown', (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.chooseObject('prop', option.propKind);
      }
    });
    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      if (e.target instanceof HTMLElement && e.target.closest('.ed-card-fav')) return;
      this.dragState = {
        kind: 'prop',
        propKind: option.propKind,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        started: false,
      };
    });
    card.addEventListener('dragstart', (e) => e.preventDefault());
    return card;
  }

  private buildPrefabCard(prefab: PrefabDef, active: boolean): HTMLElement {
    const card = document.createElement('div');
    card.className = 'ed-object-card ed-prefab-card';
    card.classList.toggle('is-active', active);
    card.dataset.prefabId = prefab.id;
    card.dataset.kind = prefab.items[0]?.kind ?? '';
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.setAttribute('aria-pressed', String(active));
    card.setAttribute('aria-label', `Place prefab ${prefab.name}`);
    card.style.setProperty('--ed-object-accent', '#8b5cf6');
    card.title = prefab.description ?? `${prefab.items.length} objects`;

    const art = document.createElement('span');
    art.className = 'ed-card-art';
    art.innerHTML = objectArtSvg(prefab.items[0]?.kind ?? 'prop');

    const label = document.createElement('span');
    label.className = 'ed-card-label';
    label.textContent = prefab.name;

    const metaRow = document.createElement('span');
    metaRow.className = 'ed-card-meta';
    const catDot = document.createElement('span');
    catDot.className = 'ed-card-dot';
    catDot.style.background = '#8b5cf6';
    const catLabel = document.createElement('span');
    catLabel.className = 'ed-card-cat';
    catLabel.textContent = `${prefab.items.length} obj${prefab.items.length === 1 ? '' : 's'}${prefab.terrain ? ' · terrain' : ''}${prefab.builtin ? ' · built-in' : ''}`;
    metaRow.append(catDot, catLabel);

    card.append(art, label, metaRow);
    if (!prefab.builtin) {
      const actions = document.createElement('span');
      actions.className = 'ed-prefab-actions';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'ed-prefab-action';
      editBtn.title = `Rename ${prefab.name}`;
      editBtn.setAttribute('aria-label', `Rename ${prefab.name}`);
      editBtn.innerHTML = uiIcon('sliders');
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.host.onOpenRenamePrefab(prefab);
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ed-prefab-action is-danger';
      delBtn.title = `Delete ${prefab.name}`;
      delBtn.setAttribute('aria-label', `Delete ${prefab.name}`);
      delBtn.innerHTML = uiIcon('trash');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.host.onCue?.('paper');
        this.host.onDeletePrefab?.(prefab.id);
      });
      actions.append(editBtn, delBtn);
      card.appendChild(actions);
    }
    if (active) {
      const stateBadge = document.createElement('span');
      stateBadge.className = 'ed-card-state';
      stateBadge.innerHTML = `${uiIcon('pin')}<span>Placing</span>`;
      card.appendChild(stateBadge);
    }

    card.addEventListener('mouseenter', () => this.renderPrefabInfo(prefab));
    card.addEventListener('focus', () => this.renderPrefabInfo(prefab));
    card.addEventListener('click', (e) => {
      if (e.target instanceof HTMLElement && e.target.closest('.ed-prefab-action')) return;
      if (performance.now() < this.suppressClickUntil) return;
      this.host.onCue?.('paper');
      this.renderPrefabInfo(prefab);
      this.host.onPrefabPlace?.(prefab.id);
      if (this.host.isCompact()) {
        this.host.setDrawerOpen(false);
      }
    });
    card.addEventListener('keydown', (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.host.onCue?.('paper');
        this.host.onPrefabPlace?.(prefab.id);
      }
    });
    return card;
  }

  private renderPrefabInfo(prefab: PrefabDef): void {
    this.infoEl.dataset.kind = '';
    this.infoEl.dataset.prefabId = prefab.id;
    const kinds = [...new Set(prefab.items.map((it) => getCatalogEntry(it.kind).label))].join(', ');
    this.infoEl.innerHTML = `
      <div class="ed-info-head">
        <span class="ed-info-art" style="--ed-info-accent:#8b5cf6">${objectArtSvg(prefab.items[0]?.kind ?? 'prop')}</span>
        <div class="ed-info-heading">
          <span class="ed-info-role">Prefab · ${prefab.builtin ? 'Built-in' : 'Local'}</span>
          <strong class="ed-info-name">${escapeHtml(prefab.name)}</strong>
          <span class="ed-info-cat">${prefab.items.length} object${prefab.items.length === 1 ? '' : 's'}${prefab.terrain ? ' + terrain section' : ''}</span>
        </div>
      </div>
      <p class="ed-info-blurb">${escapeHtml(prefab.description ?? 'Reusable prefab group. Click to place on the mountain with live preview.')}</p>
      <div class="ed-info-block">
        <span class="ed-info-kicker">CONTAINS</span>
        <p>${escapeHtml(kinds || 'No objects')}</p>
      </div>
      <p class="ed-info-hint">${uiIcon('pin')} Click to place · trigger links stay wired inside the group</p>`;
  }

  private renderInfo(kind: CustomItemKind, propKind: CustomPropKind | null = null): void {
    const entry = getCatalogEntry(kind);
    const info = PALETTE_OBJECT_INFO[kind];
    const category = PALETTE_CATEGORIES.find((c) => c.id === entry.category);
    const variant = kind === 'prop' && propKind ? getPropKindOption(propKind) : undefined;
    const displayLabel = variant?.label ?? entry.label;
    const isFav = this.prefs.favorites.includes(kind);
    this.infoEl.dataset.kind = kind;
    this.infoEl.dataset.propKind = variant ? variant.propKind : '';
    this.infoEl.innerHTML = `
      <div class="ed-info-head">
        <span class="ed-info-art" style="--ed-info-accent:${entry.color}">${objectArtSvg(kind)}</span>
        <div class="ed-info-heading">
          <span class="ed-info-role is-${info.danger}">${escapeHtml(info.role)} · ${escapeHtml(DANGER_COPY[info.danger])}</span>
          <strong class="ed-info-name">${escapeHtml(displayLabel)}</strong>
          <span class="ed-info-cat">${escapeHtml(category?.label ?? entry.category)}${variant ? ' · Prop Variant' : ''}</span>
        </div>
        <button type="button" class="ed-info-fav${isFav ? ' is-fav' : ''}" aria-pressed="${isFav}" title="${isFav ? 'Remove from favorites' : 'Add to favorites'}">
          ${uiIcon(isFav ? 'starFill' : 'star')}<span>${isFav ? 'Pinned' : 'Pin'}</span>
        </button>
      </div>
      <p class="ed-info-blurb">${escapeHtml(entry.blurb)}</p>
      <div class="ed-info-block">
        <span class="ed-info-kicker">HOW GARY REACTS</span>
        <p>${escapeHtml(info.garyReacts)}</p>
      </div>
      <div class="ed-info-tip">
        <span class="ed-info-kicker">BUILDER TIP</span>
        <p>${escapeHtml(info.tip)}</p>
      </div>
      <p class="ed-info-hint">${uiIcon('pin')} Click to place · drag card onto the mountain</p>`;
    this.infoEl.querySelector<HTMLButtonElement>('.ed-info-fav')?.addEventListener('click', () => {
      this.toggleFavorite(kind);
    });
  }

  private chooseObject(kind: CustomItemKind, propKind?: CustomPropKind): void {
    if (performance.now() < this.suppressClickUntil) return;
    this.infoKind = kind;
    this.infoPropKind = kind === 'prop' ? propKind ?? null : null;
    this.host.onCue?.('paper');
    this.noteRecentKind(kind);
    this.host.onPlaceKindChange(kind, kind === 'prop' ? propKind : undefined);
    if (this.lastSnapshot?.tool !== 'repeat') {
      this.host.onToolChange('place');
    }
    if (this.host.isCompact()) {
      this.host.setDrawerOpen(false);
    }
    this.showInfo(kind, propKind);
  }

  private toggleFavorite(kind: CustomItemKind): void {
    const next = toggleFavoriteKind(this.prefs.favorites, kind);
    this.prefs = { ...this.prefs, favorites: next };
    savePalettePrefs(this.prefs);
    this.host.onCue?.('paper');
    this.infoKind = kind;
    this.render();
  }

  private startResize(e: PointerEvent): void {
    if (this.host.isCompact() || e.button !== 0) return;
    e.preventDefault();
    this.resizing = true;
    this.element.classList.add('is-resizing');
    const startY = e.clientY;
    const startH = clampPaletteHeight(
      this.prefs.paletteCollapsed ? this.prefs.paletteHeight : this.element.getBoundingClientRect().height,
    );
    const onMove = (ev: PointerEvent) => {
      if (!this.resizing) return;
      const next = clampPaletteHeight(startH + (startY - ev.clientY));
      this.prefs = { ...this.prefs, paletteHeight: next, paletteCollapsed: false };
      this.applyPrefs();
    };
    const onEnd = () => {
      this.resizing = false;
      this.element.classList.remove('is-resizing');
      savePalettePrefs(this.prefs);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }

  private onDragMove(e: PointerEvent): void {
    const drag = this.dragState;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 8) return;
      drag.started = true;
      const entry = getCatalogEntry(drag.kind);
      const variant = drag.kind === 'prop' && drag.propKind ? getPropKindOption(drag.propKind) : undefined;
      this.infoKind = drag.kind;
      this.infoPropKind = variant ? variant.propKind : null;
      this.renderInfo(drag.kind, this.infoPropKind);
      this.dragGhostArt.innerHTML = objectArtSvg(drag.kind);
      this.dragGhostLabel.textContent = variant?.label ?? entry.label;
      this.dragGhost.hidden = false;
      this.dragGhost.classList.add('is-visible');
      this.host.root.classList.add('is-dragging-object');
      document.getSelection?.()?.removeAllRanges();
    }
    e.preventDefault();
    this.positionDragGhost(e.clientX, e.clientY);
    this.dragGhost.classList.toggle('is-over-world', this.isOverWorld(e.clientX, e.clientY));
  }

  private positionDragGhost(clientX: number, clientY: number): void {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const width = this.dragGhost.offsetWidth || 190;
    const height = this.dragGhost.offsetHeight || 58;
    const left = Math.max(8, Math.min(vw - width - 8, clientX + 16));
    const top = Math.max(8, Math.min(vh - height - 8, clientY + 16));
    this.dragGhost.style.left = `${Math.round(left)}px`;
    this.dragGhost.style.top = `${Math.round(top)}px`;
  }

  private onDragEnd(e: PointerEvent): void {
    const drag = this.dragState;
    if (!drag || e.pointerId !== drag.pointerId) return;
    this.dragState = null;
    if (!drag.started) return;
    this.suppressClickUntil = performance.now() + 200;
    this.host.root.classList.remove('is-dragging-object');
    this.dragGhost.hidden = true;
    this.dragGhost.classList.remove('is-visible', 'is-over-world');
    if (!this.isOverWorld(e.clientX, e.clientY)) return;
    const kind = drag.kind;
    this.infoKind = kind;
    this.infoPropKind = kind === 'prop' && drag.propKind ? drag.propKind : null;
    this.noteRecentKind(kind);
    this.showInfo(kind, kind === 'prop' ? drag.propKind : undefined);
    this.host.onCue?.('paper');
    if (this.host.isCompact()) {
      this.host.setDrawerOpen(false);
    }
    this.host.onDropPlace(kind, e.clientX, e.clientY, kind === 'prop' ? drag.propKind : undefined);
  }

  private cancelDrag(): void {
    this.dragState = null;
    this.host.root.classList.remove('is-dragging-object');
    this.dragGhost.hidden = true;
    this.dragGhost.classList.remove('is-visible', 'is-over-world');
  }

  private isOverWorld(clientX: number, clientY: number): boolean {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    if (clientX < 0 || clientY < 0 || clientX > vw || clientY > vh) {
      return false;
    }
    const target =
      typeof document.elementFromPoint === 'function' ? document.elementFromPoint(clientX, clientY) : null;
    if (!target) return false;
    if (target.closest('.ed-root')) return false;
    if (target.closest('.ed-modal-overlay')) return false;
    return true;
  }
}

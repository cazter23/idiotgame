import {
  CITATIONS,
  GARY_SKINS,
  citationProgress,
  skinUnlockSource,
  type CareerState,
  type CitationDef,
  type CitationId,
  type CitationPillar,
  type CitationProgress,
  type GarySkinDef,
  type GarySkinId,
  type SprintRecordsSnapshot,
} from '../sim/citations';
import { SKIN_RECIPES, getSkinSwatch, type SkinSwatch } from '../render/gary-skins';
import type { CareerStore } from './career-store';
import { renderSkinTileIcon } from './wardrobe-icons';

export interface WardrobeHooks {
  onPreview: (skinId: GarySkinId) => void;
  onBack: () => void;
  getSprintRecords: () => SprintRecordsSnapshot;
  onCue?: (cue: 'paper' | 'stamp') => void;
  /** Optional catalogs so future/extra skins can scale-test the Wardrobe without editing the registry. */
  skins?: readonly GarySkinDef[];
  citations?: readonly CitationDef[];
  prefersReducedMotion?: () => boolean;
}

type WardrobeFilter = 'all' | 'unlocked' | 'locked';
type WardrobeSort = 'default' | 'closest';

const PILLAR_LABELS: Record<CitationPillar, string> = {
  progression: 'Progression',
  comedy: 'Comedy',
  physics: 'Physics',
  guardian: 'Guardian',
  flow: 'Flow',
  loadout: 'Loadout',
  waiver: 'Waiver',
  sprint: 'Sprint',
};

const FALLBACK_SWATCH: SkinSwatch = {
  hat: '#f2b134',
  shirt: '#f2b134',
  shorts: '#3b6bb5',
  accent: '#d9952a',
};

const FILTER_ORDER: readonly WardrobeFilter[] = ['all', 'unlocked', 'locked'];
const SORT_ORDER: readonly WardrobeSort[] = ['default', 'closest'];

interface SkinCardUi {
  button: HTMLButtonElement;
  pip: HTMLElement;
  progress: HTMLElement;
  progressFill: HTMLElement;
}

/** Outfit picker and Citation inspector; the caller owns the live Gary preview. */
export class WardrobeView {
  readonly backButton: HTMLButtonElement;
  private readonly skins: readonly GarySkinDef[];
  private readonly citations: readonly CitationDef[];
  private readonly count: HTMLElement;
  private readonly equipped: HTMLElement;
  private readonly shuffleBtn: HTMLButtonElement;
  private readonly filterButtons = new Map<WardrobeFilter, HTMLButtonElement>();
  private readonly sortButtons = new Map<WardrobeSort, HTMLButtonElement>();
  private readonly scroll: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly equipButton: HTMLButtonElement;
  private readonly cards = new Map<GarySkinId, SkinCardUi>();
  private selected: GarySkinId;
  private filter: WardrobeFilter = 'all';
  private sort: WardrobeSort = 'default';
  private open = false;
  private renderedOrderKey = '';
  private sessionUnseen = new Set<GarySkinId>();

  constructor(root: HTMLElement, private readonly career: CareerStore, private readonly hooks: WardrobeHooks) {
    this.skins = hooks.skins ?? GARY_SKINS;
    this.citations = hooks.citations ?? CITATIONS;
    this.selected = this.resolveSelected(career.equippedSkin);

    const top = el('div', 'wardrobe-top', root);
    const header = el('div', 'wardrobe-header', top);
    this.count = el('span', 'wardrobe-count', header);
    this.equipped = el('span', 'wardrobe-equipped-pill', header);
    this.shuffleBtn = el('button', 'wardrobe-shuffle-btn', header);
    this.shuffleBtn.type = 'button';
    this.shuffleBtn.dataset.shuffle = '';
    this.shuffleBtn.setAttribute('aria-pressed', 'false');
    this.shuffleBtn.addEventListener('click', () => this.toggleShuffle());

    const controls = el('div', 'wardrobe-controls', top);
    const tablist = el('div', 'wardrobe-filter-tabs', controls);
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Filter outfits');
    for (const filter of FILTER_ORDER) {
      const tab = el('button', 'wardrobe-filter-tab', tablist);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(filter === 'all'));
      tab.dataset.filter = filter;
      tab.tabIndex = filter === 'all' ? 0 : -1;
      tab.addEventListener('click', () => this.setFilter(filter));
      tab.addEventListener('keydown', (event) => this.onFilterTabKey(event, filter));
      this.filterButtons.set(filter, tab);
    }

    const sortGroup = el('div', 'wardrobe-sort', controls);
    sortGroup.setAttribute('role', 'group');
    sortGroup.setAttribute('aria-label', 'Sort outfits');
    for (const sort of SORT_ORDER) {
      const button = el('button', 'wardrobe-sort-btn', sortGroup);
      button.type = 'button';
      button.dataset.sort = sort;
      button.textContent = sort === 'default' ? 'Default' : 'Closest';
      button.setAttribute('aria-pressed', String(sort === 'default'));
      button.addEventListener('click', () => this.setSort(sort));
      this.sortButtons.set(sort, button);
    }

    this.scroll = el('div', 'wardrobe-grid-scroll', root);
    this.scroll.addEventListener('scroll', () => this.updateScrollShadows());
    this.grid = el('div', 'wardrobe-grid', this.scroll);
    this.grid.setAttribute('role', 'list');
    this.grid.setAttribute('aria-label', 'Gary skins');
    this.empty = el('div', 'wardrobe-empty', this.scroll);
    this.empty.hidden = true;

    for (const skin of this.skins) {
      const button = el('button', 'wardrobe-skin-card', this.grid);
      button.type = 'button';
      button.dataset.skinId = skin.id;
      button.setAttribute('role', 'listitem');
      button.setAttribute('aria-label', `Preview ${skin.name}`);
      const recipe = SKIN_RECIPES[skin.id as GarySkinId];
      const swatch = recipe ? getSkinSwatch(skin.id) : FALLBACK_SWATCH;
      const icon = el('span', 'wardrobe-tile-icon', button);
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = renderSkinTileIcon(recipe?.hatIcon ?? 'beanie', swatch);
      const name = el('span', 'wardrobe-skin-name', button);
      name.textContent = skin.name;
      const pip = el('span', 'wardrobe-tile-pip', button);
      pip.setAttribute('aria-hidden', 'true');
      pip.hidden = true;
      const progress = el('span', 'wardrobe-tile-progress', button);
      progress.setAttribute('aria-hidden', 'true');
      progress.hidden = true;
      const progressFill = el('span', 'wardrobe-tile-progress-fill', progress);
      button.addEventListener('click', () => this.select(skin.id));
      // The scrollable locker grid owns focus tracking so keyboard navigation glides through long lists.
      button.addEventListener('focus', () => this.revealCard(button));
      this.cards.set(skin.id, { button, pip, progress, progressFill });
    }

    const footer = el('div', 'wardrobe-footer', root);
    this.detail = el('div', 'wardrobe-detail', footer);
    this.detail.setAttribute('aria-live', 'polite');
    const actions = el('div', 'pause-buttons wardrobe-actions', footer);
    this.backButton = el('button', 'pause-action wardrobe-back-btn', actions);
    this.backButton.type = 'button';
    this.backButton.textContent = 'Back';
    this.backButton.addEventListener('click', () => this.hooks.onBack());
    this.equipButton = el('button', 'pause-action primary wardrobe-equip-btn', actions);
    this.equipButton.type = 'button';
    this.equipButton.addEventListener('click', () => {
      if (this.equipButton.disabled) return;
      this.select(this.selected);
    });

    career.subscribe(() => this.render());
    this.render();
  }

  get isOpen() {
    return this.open;
  }

  get selectedSkin() {
    return this.selected;
  }

  show() {
    this.open = true;
    this.selected = this.resolveSelected(this.career.equippedSkin);
    this.sessionUnseen = new Set(this.career.value.unseenSkins);
    this.career.markSkinsSeen();
    this.hooks.onPreview(this.selected);
    this.render();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (this.open) this.updateScrollShadows();
      });
    }
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.sessionUnseen.clear();
    // Locked previews never escape the Wardrobe or leak into the next run.
    this.hooks.onPreview(this.career.equippedSkin);
  }

  private resolveSelected(preferred: GarySkinId): GarySkinId {
    if (this.skins.some((skin) => skin.id === preferred)) return preferred;
    return this.skins[0]?.id ?? preferred;
  }

  private select(skinId: GarySkinId) {
    if (!this.skins.some((skin) => skin.id === skinId)) return;
    this.selected = skinId;
    this.sessionUnseen.delete(skinId);
    const unlocked = this.isSkinUnlocked(this.skinById(skinId));
    const wasEquipped = this.career.equippedSkin === skinId;
    const equipped = unlocked && this.career.equipSkin(skinId);
    this.hooks.onCue?.(equipped && !wasEquipped ? 'stamp' : 'paper');
    this.hooks.onPreview(skinId);
    this.render();
  }

  private toggleShuffle() {
    const unlockedCount = this.skins.filter((skin) => this.isSkinUnlocked(skin)).length;
    if (unlockedCount < 2) return;
    const next = !this.career.value.shuffleUnlocked;
    const applied = this.career.setShuffleUnlocked(next);
    this.hooks.onCue?.(applied ? 'stamp' : 'paper');
    this.render();
  }

  private setFilter(filter: WardrobeFilter) {
    if (this.filter === filter) return;
    this.filter = filter;
    this.syncSelectionToVisible();
    this.hooks.onCue?.('paper');
    this.render();
  }

  private setSort(sort: WardrobeSort) {
    if (this.sort === sort) return;
    this.sort = sort;
    this.syncSelectionToVisible();
    this.hooks.onCue?.('paper');
    this.render();
  }

  private onFilterTabKey(event: KeyboardEvent, current: WardrobeFilter) {
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (key !== 'arrowleft' && key !== 'arrowright' && key !== 'a' && key !== 'd') return;
    event.preventDefault();
    const forward = key === 'arrowright' || key === 'd';
    const idx = FILTER_ORDER.indexOf(current);
    const next = FILTER_ORDER[(idx + (forward ? 1 : FILTER_ORDER.length - 1)) % FILTER_ORDER.length];
    this.filterButtons.get(next)?.focus();
    this.setFilter(next);
  }

  private syncSelectionToVisible() {
    const visible = this.visibleSkins();
    if (!visible.length) return;
    if (visible.some((skin) => skin.id === this.selected)) return;
    this.selected = visible[0].id;
    if (this.open) this.hooks.onPreview(this.selected);
  }

  private visibleSkins(): GarySkinDef[] {
    const state = this.career.value;
    let list = this.skins.filter((skin) => {
      if (this.filter === 'all') return true;
      const unlocked = this.isSkinUnlocked(skin);
      return this.filter === 'unlocked' ? unlocked : !unlocked;
    });
    if (this.sort === 'closest') {
      const rows = list.map((skin, index) => {
        const unlocked = this.isSkinUnlocked(skin);
        const progress = unlocked ? null : this.progressFor(skin, state);
        return {
          skin,
          index,
          unlocked,
          ratio: progress && progress.target > 0 ? progress.current / progress.target : 0,
        };
      });
      rows.sort((a, b) => {
        if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
        if (!a.unlocked && Math.abs(b.ratio - a.ratio) > 1e-9) return b.ratio - a.ratio;
        return a.index - b.index;
      });
      list = rows.map((row) => row.skin);
    }
    return list;
  }

  private isSkinUnlocked(skin: GarySkinDef | undefined): boolean {
    if (!skin) return false;
    if (skinUnlockSource(skin) === 'default') return true;
    const citationId = skin.citationId;
    return Boolean(citationId && this.career.value.unlockedCitations.includes(citationId));
  }

  private skinById(skinId: GarySkinId): GarySkinDef | undefined {
    return this.skins.find((skin) => skin.id === skinId);
  }

  private citationFor(skin: GarySkinDef): CitationDef | undefined {
    if (!skin.citationId) return undefined;
    return this.citations.find((citation) => citation.id === skin.citationId);
  }

  private progressFor(skin: GarySkinDef, state: CareerState = this.career.value): CitationProgress | null {
    const citation = this.citationFor(skin);
    if (!citation) return null;
    if (CITATIONS.some((entry) => entry.id === citation.id)) {
      return citationProgress(state, citation.id, this.hooks.getSprintRecords());
    }
    const unlocked = this.isSkinUnlocked(skin);
    const target = Math.max(1, citation.targetCount);
    const current = unlocked ? target : 0;
    return { current, target, done: unlocked, label: `${current} / ${target}` };
  }

  private revealCard(card: HTMLElement) {
    if (typeof card.scrollIntoView !== 'function') return;
    const reduced = this.hooks.prefersReducedMotion?.() ??
      (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    card.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }

  private updateScrollShadows() {
    const top = this.scroll.scrollTop > 1;
    const contentHeight = this.scroll.scrollHeight ?? 0;
    const viewportHeight = this.scroll.clientHeight ?? 0;
    const bottom = contentHeight - viewportHeight - this.scroll.scrollTop > 1;
    this.scroll.classList.toggle('has-scroll-top', top);
    this.scroll.classList.toggle('has-scroll-bottom', bottom);
  }

  private render() {
    const state = this.career.value;
    const unlockedCount = this.skins.filter((skin) => this.isSkinUnlocked(skin)).length;
    const total = this.skins.length;
    const lockedCount = Math.max(0, total - unlockedCount);
    this.count.textContent = `Unlocked ${unlockedCount} / ${total}`;
    const equippedName = this.skinById(state.equippedSkin)?.name ?? 'Classic Gary';
    this.equipped.textContent = `Equipped: ${equippedName}`;

    const canShuffle = unlockedCount >= 2;
    const shuffleOn = state.shuffleUnlocked && canShuffle;
    this.shuffleBtn.disabled = !canShuffle;
    this.shuffleBtn.textContent = '🎲 Shuffle';
    this.shuffleBtn.classList.toggle('is-on', shuffleOn);
    this.shuffleBtn.setAttribute('aria-pressed', String(shuffleOn));
    this.shuffleBtn.title = canShuffle
      ? 'Shuffle a random unlocked outfit each climb'
      : 'Unlock 2+ skins to shuffle';

    const filterCounts: Record<WardrobeFilter, number> = {
      all: total,
      unlocked: unlockedCount,
      locked: lockedCount,
    };
    for (const [filter, tab] of this.filterButtons) {
      const active = filter === this.filter;
      tab.textContent = `${filter === 'all' ? 'All' : filter === 'unlocked' ? 'Unlocked' : 'Locked'} (${filterCounts[filter]})`;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    for (const [sort, button] of this.sortButtons) {
      const active = sort === this.sort;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }

    const visible = this.visibleSkins();
    if (visible.length && !visible.some((skin) => skin.id === this.selected)) {
      this.selected = visible[0].id;
      if (this.open) this.hooks.onPreview(this.selected);
    }
    const selected = this.skinById(this.selected) ?? this.skins[0];
    if (selected) this.selected = selected.id;

    const orderKey = visible.map((skin) => skin.id).join('|');
    if (orderKey !== this.renderedOrderKey) {
      this.renderedOrderKey = orderKey;
      const visibleIds = new Set(visible.map((skin) => skin.id));
      for (const [skinId, card] of this.cards) {
        if (!visibleIds.has(skinId) && card.button.parentNode === this.grid) card.button.remove();
      }
      for (const skin of visible) {
        const ui = this.cards.get(skin.id);
        if (ui) this.grid.appendChild(ui.button);
      }
    }
    for (const skin of visible) {
      const ui = this.cards.get(skin.id);
      if (!ui) continue;
      const unlocked = this.isSkinUnlocked(skin);
      const equipped = state.equippedSkin === skin.id;
      const isSelected = this.selected === skin.id;
      const unseen = unlocked && !equipped && (state.unseenSkins.includes(skin.id) || this.sessionUnseen.has(skin.id));
      ui.button.classList.toggle('is-equipped', equipped);
      ui.button.classList.toggle('is-selected', isSelected);
      ui.button.classList.toggle('is-locked', !unlocked);
      ui.button.classList.toggle('is-unseen', unseen);
      ui.button.setAttribute('aria-pressed', String(isSelected));
      const status = equipped ? 'equipped' : !unlocked ? 'locked' : unseen ? 'unseen' : 'none';
      ui.pip.dataset.status = status;
      ui.pip.className = `wardrobe-tile-pip${status === 'none' ? '' : ` is-${status}`}`;
      ui.pip.textContent = equipped ? '✓' : !unlocked ? '🔒' : '';
      ui.pip.hidden = status === 'none';

      const progress = unlocked ? null : this.progressFor(skin, state);
      const showProgress = Boolean(progress && progress.target > 1);
      ui.progress.hidden = !showProgress;
      if (showProgress && progress) {
        ui.progressFill.style.width = `${Math.min(100, (progress.current / progress.target) * 100)}%`;
      }
    }
    this.grid.hidden = visible.length === 0;
    this.empty.hidden = visible.length > 0;
    if (visible.length === 0) {
      this.empty.textContent = this.filter === 'locked'
        ? 'All outfits unlocked — Heaven HR is officially out of hats.'
        : 'No outfits match this filter.';
    }
    this.renderDetail(selected);
    this.updateScrollShadows();
  }

  private renderDetail(skin: GarySkinDef | undefined) {
    if (!skin) return;
    const unlocked = this.isSkinUnlocked(skin);
    const equipped = this.career.equippedSkin === skin.id;
    const citation = this.citationFor(skin);
    this.detail.replaceChildren();

    const heading = el('div', 'wardrobe-detail-heading', this.detail);
    const names = el('div', 'wardrobe-detail-names', heading);
    el('h2', '', names).textContent = skin.name;
    el('p', 'wardrobe-tagline', names).textContent = skin.tagline;
    const badges = el('div', 'wardrobe-detail-badges', heading);
    if (citation) {
      const pillar = el('span', `wardrobe-pillar is-${citation.pillar}`, badges);
      pillar.textContent = PILLAR_LABELS[citation.pillar] ?? citation.pillar;
    }
    if (!unlocked) {
      const preview = el('span', 'wardrobe-preview-banner', badges);
      preview.textContent = 'Previewing locked skin';
    }

    if (citation) {
      const progress = this.progressFor(skin) ?? { current: 0, target: 1, done: false, label: '0 / 1' };
      const card = el('div', 'wardrobe-citation', this.detail);
      card.dataset.citationId = citation.id;
      const top = el('div', 'wardrobe-citation-top', card);
      el('b', '', top).textContent = citation.title;
      el('p', 'wardrobe-requirement', card).textContent = citation.description;
      const row = el('div', 'wardrobe-progress-row', card);
      const meter = el('div', 'wardrobe-progress', row);
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-label', `${citation.title} progress`);
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(progress.target));
      meter.setAttribute('aria-valuenow', String(progress.current));
      const fill = el('span', 'wardrobe-progress-fill', meter);
      fill.style.width = `${Math.min(100, (progress.current / progress.target) * 100)}%`;
      el('span', 'wardrobe-progress-label', row).textContent = progress.label;
    } else {
      const note = skin.secretText ??
        (skin.id === 'classic'
          ? 'Standard-issue mountainwear. No Citation required.'
          : 'Unlocked outfit — no Citation required.');
      el('p', 'wardrobe-requirement', this.detail).textContent = note;
    }

    this.equipButton.dataset.equipSkin = skin.id;
    if (!unlocked) {
      this.equipButton.textContent = 'Citation required';
      this.equipButton.disabled = true;
    } else if (equipped) {
      this.equipButton.textContent = 'Equipped ✓';
      this.equipButton.disabled = true;
    } else {
      this.equipButton.textContent = 'Equip Skin';
      this.equipButton.disabled = false;
    }
  }
}

export function citationSkinName(id: CitationId): string {
  const citation = CITATIONS.find((entry) => entry.id === id);
  return GARY_SKINS.find((skin) => skin.id === citation?.skinId)?.name ?? 'Gary skin';
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

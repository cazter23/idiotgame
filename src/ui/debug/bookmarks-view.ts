import type { Sim } from '../../sim/sim';
import { buildLevelBookmarks, stepBookmark, type DebugBookmark } from '../debug-bookmarks';
import { button } from './dom-helpers';

export interface BookmarkViewRefs {
  bookmarkList: HTMLElement;
  trailFill: HTMLElement;
  trailGary: HTMLElement;
  trailTicks: HTMLElement;
}

export class DebugBookmarksView {
  private bookmarks: DebugBookmark[] = [];
  private bookmarkButtons: HTMLButtonElement[] = [];
  private bookmarkHereIndex = -1;
  private trailPctText = '';
  levelId = '';

  constructor(
    private readonly refs: BookmarkViewRefs,
    private readonly onWarpTo: (x: number) => void,
  ) {}

  rebuild(sim: Sim): void {
    this.levelId = sim.level.id;
    this.bookmarks = buildLevelBookmarks(sim.level);
    this.bookmarkButtons = [];
    this.bookmarkHereIndex = -1;
    this.trailPctText = '';
    this.refs.bookmarkList.replaceChildren();
    this.refs.trailTicks.replaceChildren();
    const startX = sim.level.start.x;
    const span = Math.max(1, sim.level.summitX - startX);
    for (const bookmark of this.bookmarks) {
      const btn = button(this.refs.bookmarkList, 'debug-bookmark', bookmark.label);
      btn.dataset.category = bookmark.category;
      btn.dataset.x = String(Math.round(bookmark.x));
      btn.title = `Warp to x = ${Math.round(bookmark.x)}`;
      btn.addEventListener('click', () => this.onWarpTo(bookmark.x));
      this.bookmarkButtons.push(btn);

      const pct = Math.max(0, Math.min(100, ((bookmark.x - startX) / span) * 100));
      const tick = button(
        this.refs.trailTicks,
        'debug-trail-tick',
        '',
        `${bookmark.label} (x = ${Math.round(bookmark.x)})`,
      );
      tick.dataset.category = bookmark.category;
      tick.style.left = `${pct.toFixed(1)}%`;
      tick.setAttribute('aria-label', `Warp to ${bookmark.label}`);
      tick.addEventListener('click', () => this.onWarpTo(bookmark.x));
    }
    this.refs.trailTicks.appendChild(this.refs.trailGary);
    this.syncHere(sim);
  }

  syncHere(sim: Sim): void {
    const startX = sim.level.start.x;
    const span = Math.max(1, sim.level.summitX - startX);
    const pct = Math.max(0, Math.min(100, ((sim.gary.x - startX) / span) * 100));
    const pctText = `${pct.toFixed(1)}%`;
    if (pctText !== this.trailPctText) {
      this.trailPctText = pctText;
      this.refs.trailFill.style.width = pctText;
      this.refs.trailGary.style.left = pctText;
    }
    if (!this.bookmarkButtons.length) return;
    let here = 0;
    for (let i = 0; i < this.bookmarks.length; i++) {
      if (this.bookmarks[i].x <= sim.gary.x + 24) here = i;
    }
    if (here === this.bookmarkHereIndex) return;
    this.bookmarkHereIndex = here;
    for (let i = 0; i < this.bookmarkButtons.length; i++) {
      const active = i === here;
      if (this.bookmarkButtons[i].classList.contains('is-here') !== active) {
        this.bookmarkButtons[i].classList.toggle('is-here', active);
      }
    }
  }

  step(sim: Sim, dir: -1 | 1): DebugBookmark {
    const list = this.bookmarks.length ? this.bookmarks : buildLevelBookmarks(sim.level);
    return stepBookmark(list, sim.gary.x, dir);
  }
}

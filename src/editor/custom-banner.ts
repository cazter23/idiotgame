import { computeCourseDifficulty, DIFFICULTY_META } from '../community/difficulty';
import type { CommunityCourseSummary } from '../community/types';
import type { CustomLevelDoc } from '../sim/custom-level';

export interface CustomBannerCommunityOptions {
  course: CommunityCourseSummary;
  onToggleLike: () => Promise<{ liked: boolean; likes: number }>;
  onOpenBoard: () => void;
}

export interface CustomBannerOptions {
  container: HTMLElement;
  doc: CustomLevelDoc;
  onOpenInArchitect?: () => void;
  community?: CustomBannerCommunityOptions;
}

const STYLE_ID = 'kga-custom-banner-style';

function ensureBannerStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.custom-course-banner {
  position: absolute;
  top: 78px;
  right: 16px;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(56vw, 480px);
  padding: 5px 8px 5px 11px;
  background: #fff7e6;
  color: #151930;
  border: 2.5px solid #151930;
  border-radius: 14px;
  box-shadow: 1px 3px 0 #151930;
  font-family: Nunito, system-ui, sans-serif;
  pointer-events: auto;
  user-select: none;
}
.custom-course-banner[hidden],
.menu-open .custom-course-banner {
  display: none !important;
}
.custom-course-badge {
  flex: none;
  padding: 2px 7px;
  border: 2px solid #151930;
  border-radius: 999px;
  font: 900 10px/1.15 Nunito, system-ui, sans-serif;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}
.custom-course-badge.is-certified {
  background: linear-gradient(180deg, #ffe57a, #f2b84b);
  color: #3d2104;
}
.custom-course-badge.is-draft {
  background: #dfe7ef;
  color: #324156;
}
.custom-course-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}
.custom-course-title {
  font: 15px/1.15 Lilita, system-ui, sans-serif;
  color: #151930;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.custom-course-author {
  font: 800 11px/1.15 Nunito, system-ui, sans-serif;
  color: #546175;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.custom-course-remix {
  flex: none;
  cursor: pointer;
  padding: 4px 10px;
  background: #2f9e95;
  color: #fffaf0;
  border: 2px solid #151930;
  border-radius: 999px;
  box-shadow: 0 2px 0 #151930;
  font: 800 12px/1.15 Nunito, system-ui, sans-serif;
  white-space: nowrap;
  transition: transform 0.12s ease, background 0.12s ease;
}
.custom-course-remix:hover {
  background: #37b3a9;
  transform: translateY(-1px);
}
.custom-course-remix:active {
  transform: translateY(1px);
  box-shadow: 0 1px 0 #151930;
}
.custom-course-like {
  flex: none;
  cursor: pointer;
  padding: 4px 9px;
  background: #fffaf0;
  color: #151930;
  border: 2px solid #151930;
  border-radius: 999px;
  box-shadow: 0 2px 0 #151930;
  font: 800 12px/1.15 Nunito, system-ui, sans-serif;
  white-space: nowrap;
}
.custom-course-like.is-liked {
  background: #ffe4e6;
  color: #be123c;
  border-color: #be123c;
}
.custom-course-board {
  flex: none;
  cursor: pointer;
  padding: 4px 9px;
  background: #fffaf0;
  color: #151930;
  border: 2px solid #151930;
  border-radius: 999px;
  box-shadow: 0 2px 0 #151930;
  font: 800 12px/1.15 Nunito, system-ui, sans-serif;
  white-space: nowrap;
}
.custom-course-error {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  background: #fff2eb;
  color: #6b1d14;
  border: 2.5px solid #151930;
  border-radius: 12px;
  box-shadow: 2px 4px 0 #151930;
  font: 800 13px/1.3 Nunito, system-ui, sans-serif;
}
.custom-course-error button {
  cursor: pointer;
  padding: 3px 9px;
  background: #fff7e6;
  color: #151930;
  border: 2px solid #151930;
  border-radius: 8px;
  font: 800 12px Nunito, system-ui, sans-serif;
}
`;
  document.head.appendChild(style);
}

/**
 * Compact Heaven HR Field Blueprint badge shown while playing a shared `?custom=` course.
 * Shows course name, author, HR CERTIFIED / DRAFT tag, and an "Open in Architect" remix button.
 */
export class CustomCourseBanner {
  readonly root: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly authorEl: HTMLElement;
  private readonly remixBtn: HTMLButtonElement | null;
  private readonly likeBtn: HTMLButtonElement | null = null;
  private readonly community?: CustomBannerCommunityOptions;

  constructor(opts: CustomBannerOptions) {
    ensureBannerStyles();
    this.community = opts.community;
    this.root = document.createElement('aside');
    this.root.className = 'custom-course-banner';
    this.root.setAttribute('aria-label', opts.community ? 'Community Course' : 'Field Blueprint');

    this.badge = document.createElement('span');
    this.badge.className = 'custom-course-badge';

    const meta = document.createElement('div');
    meta.className = 'custom-course-meta';
    this.titleEl = document.createElement('span');
    this.titleEl.className = 'custom-course-title';
    this.authorEl = document.createElement('span');
    this.authorEl.className = 'custom-course-author';
    meta.append(this.titleEl, this.authorEl);

    this.root.append(this.badge, meta);

    if (opts.community) {
      const comm = opts.community;
      const likeBtn = document.createElement('button');
      likeBtn.type = 'button';
      likeBtn.className = `custom-course-like${comm.course.likedByMe ? ' is-liked' : ''}`;
      likeBtn.textContent = `${comm.course.likedByMe ? '♥' : '♡'} ${comm.course.likes}`;
      likeBtn.title = 'Like this course';
      likeBtn.addEventListener('click', () => {
        likeBtn.disabled = true;
        void comm.onToggleLike()
          .then((res) => {
            comm.course.likedByMe = res.liked;
            comm.course.likes = res.likes;
            likeBtn.classList.toggle('is-liked', res.liked);
            likeBtn.textContent = `${res.liked ? '♥' : '♡'} ${res.likes}`;
          })
          .finally(() => { likeBtn.disabled = false; });
      });
      this.likeBtn = likeBtn;
      this.root.appendChild(likeBtn);

      const boardBtn = document.createElement('button');
      boardBtn.type = 'button';
      boardBtn.className = 'custom-course-board';
      boardBtn.textContent = 'Board';
      boardBtn.title = 'Back to Community Board';
      boardBtn.addEventListener('click', () => comm.onOpenBoard());
      this.root.appendChild(boardBtn);
    }

    const canRemix = Boolean(opts.onOpenInArchitect) && (!opts.community || opts.community.course.allowRemix);
    if (canRemix && opts.onOpenInArchitect) {
      const remixCb = opts.onOpenInArchitect;
      this.remixBtn = document.createElement('button');
      this.remixBtn.type = 'button';
      this.remixBtn.className = 'custom-course-remix';
      this.remixBtn.textContent = opts.community ? 'Remix' : 'Open in Architect';
      this.remixBtn.title = 'Remix this blueprint in Heaven HR Field Architect';
      this.remixBtn.addEventListener('click', () => remixCb());
      this.root.appendChild(this.remixBtn);
    } else {
      this.remixBtn = null;
    }

    opts.container.appendChild(this.root);
    this.update(opts.doc);
  }

  update(doc: CustomLevelDoc): void {
    if (this.community) {
      const c = this.community.course;
      const diff = DIFFICULTY_META[computeCourseDifficulty(c.plays, c.clears, c.creatorClearMs)];
      this.badge.className = 'custom-course-badge';
      this.badge.style.background = diff.bg;
      this.badge.style.color = diff.ink;
      this.badge.style.borderColor = diff.color;
      this.badge.textContent = `#${c.shortCode} · ${diff.shortLabel}`;
      this.titleEl.textContent = c.title || doc.name || 'Untitled Course';
      this.authorEl.textContent = `by ${c.author}`;
      if (this.likeBtn) {
        this.likeBtn.classList.toggle('is-liked', Boolean(c.likedByMe));
        this.likeBtn.textContent = `${c.likedByMe ? '♥' : '♡'} ${c.likes}`;
      }
      return;
    }
    const certified = Boolean(doc.verified);
    this.badge.className = `custom-course-badge ${certified ? 'is-certified' : 'is-draft'}`;
    if (certified && typeof doc.clearTimeMs === 'number' && doc.clearTimeMs > 0) {
      const secs = (doc.clearTimeMs / 1000).toFixed(1);
      this.badge.textContent = `HR Certified · ${secs}s`;
    } else if (certified) {
      this.badge.textContent = 'HR Certified';
    } else {
      this.badge.textContent = 'Draft';
    }
    this.titleEl.textContent = doc.name || 'Untitled Blueprint';
    const author = doc.author?.trim();
    this.authorEl.textContent = author ? `by ${author}` : 'Field Blueprint';
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  destroy(): void {
    this.root.remove();
  }
}

/** Transient banner when a shared `?custom=` code is invalid or corrupted. */
export function showCustomDecodeError(container: HTMLElement, message: string): void {
  ensureBannerStyles();
  const el = document.createElement('div');
  el.className = 'custom-course-error';
  el.setAttribute('role', 'alert');
  const text = document.createElement('span');
  text.textContent = `Field Blueprint invalid: ${message}`;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Dismiss';
  close.addEventListener('click', () => el.remove());
  el.append(text, close);
  container.appendChild(el);
  window.setTimeout(() => {
    if (el.isConnected) el.remove();
  }, 8000);
}

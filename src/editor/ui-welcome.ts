import './editor-welcome.css';
import { uiIcon, type EditorIconName } from './editor-icons';
import type { EditorWelcomeState } from './types';
import { formatSnapshotTime } from './utils';
import { welcomeHeroSvg } from './welcome-art';

export interface WelcomeViewCallbacks {
  onNewMountain: () => void;
  onContinueEditing: () => void;
  onOpenBlueprints: () => void;
  onOpenTemplates: () => void;
  onOpenImport: () => void;
  onStartOrientation: () => void;
  onExit: () => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
}

export class EditorWelcomeView {
  readonly element: HTMLDivElement;
  private readonly kicker: HTMLDivElement;
  private readonly title: HTMLHeadingElement;
  private readonly userTag: HTMLSpanElement;
  private readonly resumeBtn: HTMLButtonElement;
  private readonly resumeSub: HTMLSpanElement;
  private readonly bpSub: HTMLSpanElement;
  private readonly orientSub: HTMLSpanElement;
  private readonly storageNote: HTMLParagraphElement;
  private welcomeSig = '';

  constructor(private readonly cb: WelcomeViewCallbacks) {
    const overlay = document.createElement('div');
    overlay.className = 'ed-welcome';
    overlay.hidden = true;
    this.element = overlay;

    const scroll = document.createElement('div');
    scroll.className = 'ed-welcome-scroll';

    const card = document.createElement('div');
    card.className = 'ed-welcome-card';

    const top = document.createElement('div');
    top.className = 'ed-welcome-top';
    const brand = document.createElement('div');
    brand.className = 'ed-welcome-brand';
    brand.innerHTML = `<span class="ed-brand-icon">${uiIcon('mountain')}</span><span>HEAVEN HR · FIELD ARCHITECT</span>`;
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'ed-btn ed-btn-secondary ed-welcome-exit';
    exitBtn.innerHTML = `${uiIcon('exit')}<span class="ed-btn-label">Back to Title</span>`;
    exitBtn.title = 'Leave Field Architect and return to the title screen';
    exitBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.cb.onExit();
    });
    top.append(brand, exitBtn);

    const layout = document.createElement('div');
    layout.className = 'ed-welcome-layout';

    const copy = document.createElement('div');
    copy.className = 'ed-welcome-copy';

    this.kicker = document.createElement('div');
    this.kicker.className = 'ed-welcome-kicker';
    this.title = document.createElement('h1');
    this.title.className = 'ed-welcome-title';
    const subtitle = document.createElement('p');
    subtitle.className = 'ed-welcome-subtitle';
    subtitle.textContent =
      'Build a mountain. Fill it with questionable hazards. Save Gary — or file the paperwork when he hugs the bear.';

    const actions = document.createElement('div');
    actions.className = 'ed-welcome-actions';

    const makeAction = (
      icon: EditorIconName,
      label: string,
      subtitleText: string,
      onClick: () => void,
      variant = '',
    ): { btn: HTMLButtonElement; sub: HTMLSpanElement } => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ed-welcome-action${variant ? ` ${variant}` : ''}`;
      const ic = document.createElement('span');
      ic.className = 'ed-welcome-action-icon';
      ic.innerHTML = uiIcon(icon);
      const text = document.createElement('span');
      text.className = 'ed-welcome-action-copy';
      const strong = document.createElement('strong');
      strong.textContent = label;
      const sub = document.createElement('span');
      sub.className = 'ed-welcome-action-sub';
      sub.textContent = subtitleText;
      text.append(strong, sub);
      const arrow = document.createElement('span');
      arrow.className = 'ed-welcome-action-arrow';
      arrow.innerHTML = uiIcon('chevronRight');
      btn.append(ic, text, arrow);
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        this.cb.onCue?.('paper');
        onClick();
      });
      return { btn, sub };
    };

    const newBtn = makeAction(
      'mountain',
      'New Mountain',
      'Start fresh with a clean slope',
      () => this.cb.onNewMountain(),
      'is-primary',
    );
    const resume = makeAction(
      'play',
      'Continue Editing',
      'No saved draft waiting yet',
      () => this.cb.onContinueEditing(),
      'is-continue',
    );
    const blueprints = makeAction(
      'archive',
      'My Blueprints',
      'Starter templates, saved blueprints & import',
      () => this.cb.onOpenBlueprints(),
    );
    const templates = makeAction(
      'templates',
      'Templates',
      'Start from a handcrafted Heaven HR course',
      () => this.cb.onOpenTemplates(),
    );
    const importBtn = makeAction(
      'importFile',
      'Import',
      'Paste a code or link, or open a .kga.json file',
      () => this.cb.onOpenImport(),
    );
    const orientation = makeAction(
      'compass',
      'Field Architect Orientation',
      'Guided 7-step tour · replay anytime',
      () => this.cb.onStartOrientation(),
      'is-orientation',
    );

    this.resumeBtn = resume.btn;
    this.resumeSub = resume.sub;
    this.bpSub = blueprints.sub;
    this.orientSub = orientation.sub;

    actions.append(newBtn.btn, resume.btn, blueprints.btn, templates.btn, importBtn.btn, orientation.btn);

    const footnote = document.createElement('p');
    footnote.className = 'ed-welcome-footnote';
    footnote.textContent =
      'Your work stays in this browser. Autosave keeps a draft, and you can export a portable .kga.json file anytime.';
    this.storageNote = document.createElement('p');
    this.storageNote.className = 'ed-welcome-storage-note';
    this.storageNote.hidden = true;
    this.storageNote.textContent =
      'Browser storage is unavailable — use Export to keep a file copy of your mountain.';

    copy.append(this.kicker, this.title, subtitle, actions, footnote, this.storageNote);

    const artPanel = document.createElement('aside');
    artPanel.className = 'ed-welcome-art-panel';
    const artFrame = document.createElement('div');
    artFrame.className = 'ed-welcome-art';
    artFrame.innerHTML = welcomeHeroSvg();
    this.userTag = document.createElement('span');
    this.userTag.className = 'ed-welcome-user-tag';
    this.userTag.textContent = 'NEW ARCHITECT';
    artFrame.appendChild(this.userTag);
    const tip = document.createElement('div');
    tip.className = 'ed-welcome-gary-tip';
    tip.innerHTML = `<span class="ed-welcome-tip-badge">GARY ALERT</span><p>He will hug, catch, or dive into anything dangerous. That is your job security.</p>`;
    const quickFacts = document.createElement('div');
    quickFacts.className = 'ed-welcome-facts';
    quickFacts.innerHTML = `
      <span><strong>V</strong> Select</span>
      <span><strong>T</strong> Sculpt</span>
      <span><strong>P</strong> Place</span>
      <span><strong>Ctrl+Enter</strong> Test</span>`;
    artPanel.append(artFrame, tip, quickFacts);

    layout.append(copy, artPanel);
    card.append(top, layout);
    scroll.appendChild(card);
    overlay.appendChild(scroll);
  }

  update(w?: EditorWelcomeState): void {
    if (!w) {
      this.element.hidden = true;
      this.welcomeSig = '';
      return;
    }
    this.element.hidden = !w.visible;
    if (!w.visible) return;
    const sig = [
      w.firstTime,
      w.resumeName ?? '',
      w.resumeUpdatedAt ?? '',
      w.orientationStatus,
      w.blueprintCount,
      w.storageAvailable ?? true,
    ].join('|');
    if (sig === this.welcomeSig) return;
    this.welcomeSig = sig;

    this.kicker.textContent = w.firstTime
      ? 'HEAVEN HR · NEW ARCHITECT CHECK-IN'
      : 'HEAVEN HR · WELCOME BACK';
    this.title.textContent = w.firstTime ? 'Welcome, Junior God.' : 'Welcome back, Architect.';
    this.userTag.textContent = w.firstTime ? 'NEW ARCHITECT' : 'RETURNING ARCHITECT';
    if (w.resumeName) {
      this.resumeBtn.disabled = false;
      const time = w.resumeUpdatedAt ? ` · ${formatSnapshotTime(w.resumeUpdatedAt)}` : '';
      this.resumeSub.textContent = `Continue "${w.resumeName}"${time}`;
    } else {
      this.resumeBtn.disabled = true;
      this.resumeSub.textContent = 'No saved draft waiting yet';
    }
    this.bpSub.textContent =
      w.blueprintCount === 0
        ? 'Starter templates, saved blueprints & import'
        : `${w.blueprintCount} local blueprint${w.blueprintCount === 1 ? '' : 's'} · manage, export, delete`;
    this.orientSub.textContent = w.firstTime
      ? 'Recommended · guided 7-step tour'
      : w.orientationStatus === 'done'
        ? 'Replay the guided tour anytime'
        : 'Take the guided 7-step tour';
    this.storageNote.hidden = w.storageAvailable !== false;
  }
}

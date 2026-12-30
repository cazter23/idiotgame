import type { AudioMode } from '../../audio/game-audio';
import type { CommunityCourseDetail } from '../../community/types';
import type {
  BoulderSkinId,
  ChronoSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  TetherSkinId,
} from '../../sim/citations';
import type { CosmeticPreviewPayload } from '../../sim/cosmetic-slots';
import { LEVELS, getLevel, nextLevel, type GameMode } from '../../sim/level';
import type { PowerKind } from '../../sim/powers';
import { powerOwner, type PlayerSlot } from '../../sim/coop';
import {
  actorFriendHints,
  actorPowerHints,
  type CoopInputConfig,
  type CoopLaunchSetup,
} from '../coop-input';
import type { Modifiers, Sim } from '../../sim/sim';
import { CAMPAIGN_ORDER } from '../../sim/progression';
import { activeBonusChallenges, activeChallenges } from '../challenges';
import type { LockerFocusTarget } from '../campaign-cta';
import type { CareerStore } from '../career-store';
import { fieldGary } from '../posters/field-gary';
import {
  loadoutMeta,
  loadoutSpotPowers,
  POWER_META,
  powerKeyHint,
  powerMousePrefix,
  touchShortcutHelp,
} from '../power-meta';
import { formatSprintTime, nextSprintMedal, type SprintMedal } from '../run-records';
import { RunSummary } from '../run-summary';
import { formatKeyLabel, type GameSettings, type SettingsStore } from '../settings';
import { SettingsPanel } from '../settings-panel';
import { gear, sunTrail } from '../title-art';
import { modeIcon, mountainPoster } from '../art';
import type { PowerSkinSubtab } from '../wardrobe-view';

export type PauseState = 'running' | 'paused' | 'menu' | 'title' | 'levels' | 'challenges' | 'loading' | 'settings' | 'summary' | 'wardrobe' | 'community' | 'leaderboard' | 'coop';
export type MenuView = 'menu' | 'title' | 'levels' | 'challenges' | 'settings' | 'summary' | 'wardrobe' | 'community' | 'leaderboard' | 'coop';

export interface PauseChrome {
  button: HTMLButtonElement;
  pill: HTMLButtonElement;
  menu: HTMLElement;
  panel: HTMLElement;
  heading: HTMLElement;
  muteBtn: HTMLButtonElement;
}

export interface PauseViewUi {
  view: HTMLElement;
  resume: HTMLButtonElement;
  restart: HTMLButtonElement;
  switchOfficial: HTMLButtonElement;
  sprintGuide: HTMLButtonElement;
  meta: HTMLElement;
  trail: HTMLElement;
  trailReadout: HTMLElement;
  trailTrack: HTMLElement;
  stats: HTMLElement;
  pauseHelp: HTMLElement;
}

export interface SummaryViewUi {
  view: HTMLElement;
  summary: RunSummary;
  nextLevelBtn: HTMLButtonElement;
  replayEndingBtn: HTMLButtonElement;
  againBtn: HTMLButtonElement;
  titleBtn: HTMLButtonElement;
  communityBar: HTMLElement;
  coopLobbyBtn: HTMLButtonElement;
  auditorNextRoundBtn: HTMLButtonElement;
  fitSummary: () => void;
}

export interface TitleViewUi {
  view: HTMLElement;
  start: HTMLButtonElement;
  arrivalNote: HTMLElement;
  wardrobe: HTMLButtonElement;
  rankBadge: HTMLButtonElement;
  souvenirButtons: HTMLButtonElement[];
}

export interface PauseHooks {
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onChange: (paused: boolean, audioMode: AudioMode) => void;
  tuning: boolean;
  onStart?: (
    selected: Modifiers,
    levelId: string,
    mode: GameMode,
    loadout?: readonly PowerKind[],
    coop?: CoopLaunchSetup,
  ) => void;
  onPrepareLevel?: (
    selected: Modifiers,
    levelId: string,
    onProgress: (pct: number, stage: number) => void,
    mode: GameMode,
    loadout?: readonly PowerKind[],
    isCancelled?: () => boolean,
    coop?: CoopLaunchSetup,
  ) => Promise<void>;
  onDeploy?: (
    selected: Modifiers,
    levelId: string,
    mode: GameMode,
    loadout?: readonly PowerKind[],
    coop?: CoopLaunchSetup,
  ) => void;
  /** Configure multi-player input routing when a Local MP climb deploys (null restores solo). */
  onCoopInput?: (input: CoopLaunchSetup['input'] | null) => void;
  /** Advance from Round 1 Shift Change handoff into Round 2 (swapped roles) of The Auditor's Shift. */
  onStartAuditorRound2?: () => void;
  onRestart: () => void;
  onSwitchOfficial?: () => void;
  onNextLevel: (levelId: string) => void;
  onArrival?: (ids: readonly string[]) => void;
  onSouvenir?: (index: number, activate: boolean) => void;
  onArchives?: () => void;
  onReplayEnding?: () => void;
  onTitle: () => void;
  canRecordStory?: () => boolean;
  onOpenEditor?: () => void;
  onPlayCommunityCourse?: (course: CommunityCourseDetail) => Promise<void>;
  onRemixCommunityCourse?: (course: CommunityCourseDetail) => void;
  onOutfit?: (poor: boolean) => void;
  onShowcase?: (yaw: number, tint: string) => void;
  onPreviewCosmetic?: (preview: CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean }) => void;
  /** @deprecated Use onPreviewCosmetic (kept as a compatibility adapter for older callers/tests). */
  onPreviewSkin?: (skinId: GarySkinId, active: boolean) => void;
  onCelebrateLocker?: (kind: 'equip' | 'buy') => void;
  onPoseGary?: () => void;
  onTestPowerFx?: (fxId: PowerFxId) => void;
  onTestPowerSkin?: (
    subtab: Exclude<PowerSkinSubtab, 'gust'>,
    skinId: EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId,
  ) => void;
  onPrestigeHighlight?: (active: boolean) => void;
  onCaptureGamepad?: (cb: ((buttonIndex: number) => void) | null) => void;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

export function action(parent: HTMLElement, label: string, run: () => void, primary = false) {
  const button = el('button', primary ? 'pause-action primary' : 'pause-action', parent);
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

export function muteIcon(muted: boolean) {
  const waves = muted
    ? '<path d="M4.5 4.5 19.5 19.5" stroke="#b82920" stroke-width="3"/>'
    : '<path d="M14.5 9.2a3.8 3.8 0 0 1 0 5.6"/><path d="M17.2 6.6a7.4 7.4 0 0 1 0 10.8"/>';
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--ink)" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `<path d="M4 9.5h3.6L12 5.7v12.6L7.6 14.5H4z"/>${waves}</svg>`;
}

export const HALO_ICON =
  `<svg viewBox="0 0 24 24" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">` +
  `<ellipse cx="12" cy="10.5" rx="8" ry="3.4" fill="#ffe680"/>` +
  `<path d="M12 15.2v3.2M9 20.2h6"/></svg>`;

export const SUN_ICON =
  `<svg viewBox="0 0 24 24" fill="none" stroke="#151930" stroke-width="2" stroke-linecap="round">` +
  `<circle cx="12" cy="12" r="4.5" fill="#ffc532"/>` +
  `<path d="M12 2.5v2.4M12 19.1v2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>` +
  `</svg>`;

export const COMMUNITY_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="currentColor" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<circle cx="24" cy="24" r="16" fill="#ffdf75"/>` +
  `<ellipse cx="24" cy="24" rx="7" ry="16" stroke="#151930" stroke-width="2.4"/>` +
  `<path d="M9 19h30M9 29h30" stroke="#151930" stroke-width="2.4"/>` +
  `</svg>`;

export const LEADERBOARD_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#151930" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<path d="M14 10h20v10a10 10 0 0 1-20 0V10Z" fill="#ffd859"/>` +
  `<path d="M14 13H8v4a6 6 0 0 0 6 6M34 13h6v4a6 6 0 0 1-6 6"/>` +
  `<path d="M24 30v7M16 37h16"/>` +
  `<path d="M19 15v5" stroke="#fff9db" stroke-width="2.4"/>` +
  `</svg>`;

export const ARCHITECT_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="currentColor" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<rect x="6" y="10" width="36" height="28" rx="5" fill="#56c5b6"/>` +
  `<path d="M12 31 20 21l7 5 9-10" stroke="#fff6df" stroke-width="3"/>` +
  `<circle cx="20" cy="21" r="2.6" fill="#ffdb67"/><circle cx="36" cy="16" r="2.6" fill="#ffdb67"/>` +
  `<path d="M13 15h8M13 35h22" stroke="#b3f5d9" stroke-width="2"/>` +
  `</svg>`;

export const COOP_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#151930" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<ellipse cx="17" cy="15" rx="10.5" ry="4.4" fill="#ffd859"/>` +
  `<ellipse cx="31" cy="19" rx="10.5" ry="4.4" fill="#70d0ff"/>` +
  `<circle cx="17" cy="31" r="6.5" fill="#ffe1c4"/>` +
  `<circle cx="31" cy="34" r="6.5" fill="#ffe1c4"/>` +
  `</svg>`;

export const ARCHIVES_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#151930" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<path d="M7 14a4 4 0 0 1 4-4h10l4 5h12a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V14Z" fill="#ffd966"/>` +
  `<path d="M7 20h34" stroke="#fff5c4" stroke-width="2.4"/>` +
  `<path d="M14 28h14M14 33h9" stroke="#8a4b22" stroke-width="2.4"/>` +
  `</svg>`;

export function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function keycapsHtml(text: string) {
  return text
    .split(' / ')
    .filter(Boolean)
    .map((part) => `<kbd class="kbd-cap">${part}</kbd>`)
    .join('<span class="kbd-sep">/</span>');
}

export function statTileHtml(stat: string, label: string, value: string, sub = '', tone = '') {
  return (
    `<div class="pause-stat${tone ? ` is-${tone}` : ''}" data-stat="${stat}">` +
    `<span class="pause-stat-label">${label}</span>` +
    `<span class="pause-stat-right">` +
    `<b class="pause-stat-value">${value}</b>` +
    (sub ? `<small class="pause-stat-sub">${sub}</small>` : '') +
    `</span>` +
    `</div>`
  );
}

export function medalName(medal: SprintMedal) {
  return medal[0].toUpperCase() + medal.slice(1);
}

export interface ChromeActions {
  onPause: () => void;
  onResume: () => void;
  onToggleMute: () => void;
}

export function buildChrome(container: HTMLElement, isTouch: boolean, actions: ChromeActions): PauseChrome {
  const button = el('button', 'pause-btn', container);
  button.type = 'button';
  button.title = isTouch ? 'Pause' : 'Pause (Esc)';
  button.setAttribute('aria-label', 'Pause');
  button.textContent = '❚❚';
  button.addEventListener('click', actions.onPause);

  const pill = el('button', 'pause-pill', container);
  pill.type = 'button';
  pill.addEventListener('click', actions.onResume);

  const menu = el('div', 'pause-menu', container);
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-modal', 'true');
  menu.setAttribute('aria-labelledby', 'game-menu-heading');
  const panel = el('div', 'pause-panel', menu);
  const heading = el('h1', 'pause-title', panel);
  heading.id = 'game-menu-heading';
  const clip = el('div', 'panel-clip', panel);
  clip.setAttribute('aria-hidden', 'true');
  // Direct child of the menu so the title view's left-aligned panel never confines it.
  const muteBtn = el('button', 'title-mute-btn', menu);
  muteBtn.type = 'button';
  muteBtn.addEventListener('click', actions.onToggleMute);
  return { button, pill, menu, panel, heading, muteBtn };
}

export interface PauseViewActions {
  resume: () => void;
  restart: () => void;
  switchOfficial: () => void;
  openSprintGuide: () => void;
  openLevels: () => void;
  openSettings: () => void;
  toTitle: () => void;
}

export function buildPauseView(
  panel: HTMLElement,
  isTouch: boolean,
  hooks: PauseHooks,
  actions: PauseViewActions,
): PauseViewUi {
  const view = el('div', 'pause-view', panel);
  const layout = el('div', 'pause-layout', view);

  const buttons = el('div', 'pause-buttons pause-menu-actions', layout);
  const resume = action(buttons, 'Resume', () => actions.resume(), true);
  resume.classList.add('pause-resume');
  if (!isTouch) resume.dataset.key = 'Esc';
  const restart = action(buttons, 'Restart climb', () => actions.restart());
  const switchOfficial = action(buttons, 'Try Official', () => actions.switchOfficial());
  switchOfficial.classList.add('pause-official-cta');
  switchOfficial.hidden = true;
  const sprintGuide = action(buttons, 'Sprint Guide', () => actions.openSprintGuide());
  sprintGuide.classList.add('pause-sprint-guide-btn');
  sprintGuide.hidden = true;
  const mountains = action(buttons, 'Mountains', () => actions.openLevels());
  mountains.hidden = LEVELS.length <= 1;
  action(buttons, 'Settings', () => actions.openSettings());
  if (hooks.onOpenEditor) {
    action(buttons, 'Field Architect', () => hooks.onOpenEditor?.()).classList.add('kit-editor');
  }
  action(buttons, 'Title screen', () => actions.toTitle());

  const dossier = el('div', 'pause-dossier', layout);
  const meta = el('div', 'pause-meta-bar', dossier);
  const trail = el('div', 'pause-trail', dossier);
  const trailTrack = el('div', 'pause-trail-track', trail);
  trailTrack.setAttribute('role', 'progressbar');
  trailTrack.setAttribute('aria-valuemin', '0');
  trailTrack.setAttribute('aria-valuemax', '100');
  const trailReadout = el('span', 'pause-trail-readout', trail);
  const stats = el('div', 'pause-stats pause-stats-grid', dossier);
  const pauseHelp = el('div', 'pause-help', dossier);
  return { view, resume, restart, switchOfficial, sprintGuide, meta, trail, trailReadout, trailTrack, stats, pauseHelp };
}

export interface TitleViewActions {
  openStartFlow: () => void;
  openCoop: () => void;
  openCommunity: () => void;
  openLocker: () => void;
  openLeaderboard: () => void;
  openSettings: () => void;
  openCareer: () => void;
  loadCommunityModule: () => Promise<unknown>;
  loadWardrobeModule: () => Promise<unknown>;
  loadLeaderboardModule: () => Promise<unknown>;
}

export function buildTitleView(panel: HTMLElement, hooks: PauseHooks, actions: TitleViewActions): TitleViewUi {
  const view = el('div', 'title-view', panel);
  el('div', 'title-trail', view).innerHTML = sunTrail;
  const topDock = el('div', 'title-top-dock', view);
  if (hooks.onArchives) {
    const archiveButton = action(topDock, 'Case Archives', hooks.onArchives);
    archiveButton.className = 'case-ticket';
    archiveButton.innerHTML = ARCHIVES_ICON + '<span>Case Archives</span>';
  }
  const leaderboard = action(topDock, 'Sprints', () => actions.openLeaderboard());
  leaderboard.className = 'title-dock-btn title-leaderboard-btn';
  leaderboard.innerHTML = LEADERBOARD_ICON + '<span>Sprints</span>';
  leaderboard.title = 'Official Sunset Sprint Leaderboards';
  const prefetchLeaderboard = () => {
    void actions.loadLeaderboardModule().catch(() => {});
  };
  leaderboard.addEventListener('pointerenter', prefetchLeaderboard, { once: true });
  leaderboard.addEventListener('focus', prefetchLeaderboard, { once: true });
  const settings = action(topDock, 'Settings', () => actions.openSettings());
  settings.className = 'title-dock-btn title-settings-btn';
  settings.innerHTML = gear;
  settings.setAttribute('aria-label', 'Settings');
  settings.title = 'Settings';

  const arrivalNote = el('div', 'title-arrival-note sr-only', view);
  arrivalNote.hidden = true;
  arrivalNote.setAttribute('role', 'status');
  arrivalNote.setAttribute('aria-live', 'polite');

  const buttons = el('div', 'pause-buttons', view);
  const start = action(buttons, 'Start climb', () => actions.openStartFlow(), true);
  const coop = action(buttons, 'Local MP', () => actions.openCoop());
  coop.classList.add('title-coop-btn');
  coop.innerHTML = COOP_ICON + 'Local MP';
  if (hooks.onPlayCommunityCourse || hooks.onOpenEditor) {
    const community = action(buttons, 'Community', () => actions.openCommunity());
    community.classList.add('title-community-btn');
    community.innerHTML = COMMUNITY_ICON + 'Community';
    const prefetchCommunity = () => {
      void actions.loadCommunityModule().catch(() => {});
    };
    community.addEventListener('pointerenter', prefetchCommunity, { once: true });
    community.addEventListener('focus', prefetchCommunity, { once: true });
  }
  if (hooks.onOpenEditor) {
    const architect = action(buttons, 'Field Architect', () => hooks.onOpenEditor?.());
    architect.classList.add('title-architect-btn');
    architect.innerHTML = ARCHITECT_ICON + 'Field Architect';
  }
  const wardrobe = action(buttons, 'Locker', () => actions.openLocker());
  wardrobe.classList.add('title-wardrobe-btn');
  const prefetchWardrobe = () => {
    void actions.loadWardrobeModule().catch(() => {});
  };
  wardrobe.addEventListener('pointerenter', prefetchWardrobe, { once: true });
  wardrobe.addEventListener('focus', prefetchWardrobe, { once: true });
  const rankBadge = action(buttons, 'Career', () => actions.openCareer());
  rankBadge.classList.add('title-rank-badge');
  rankBadge.dataset.titleRankBadge = '';
  rankBadge.addEventListener('pointerenter', prefetchWardrobe, { once: true });
  rankBadge.addEventListener('focus', prefetchWardrobe, { once: true });
  let souvenirButtons: HTMLButtonElement[] = [];
  if (hooks.onSouvenir) {
    const tray = el('div', 'desk-tray', view);
    tray.setAttribute('role', 'group');
    tray.setAttribute('aria-label', 'Assignment souvenirs');
    const caption = el('div', 'desk-caption', tray);
    caption.setAttribute('role', 'status');
    const names = ['First day • Wave to Gary', 'Blunder honey • One live sample', 'Wipeout • Localised blizzard',
      'Sizzle Spa • Gary takes a dip', 'Mirage • Borrow an afternoon', 'Permanent tenure • Turn over'];
    let timer = 0;
    souvenirButtons = CAMPAIGN_ORDER.map((id, index) => {
      const show = (activate: boolean) => {
        window.clearTimeout(timer);
        hooks.onSouvenir?.(index, activate);
        caption.textContent = activate && index === 5 ? 'RETIREMENT DENIED' : names[index];
        timer = window.setTimeout(() => { caption.textContent = ''; }, 2900);
      };
      const button = action(tray, '', () => show(true));
      button.className = 'desk-toy';
      button.setAttribute('aria-label', getLevel(id)?.name + ' • ' + names[index]);
      button.style.gridColumn = String(index + 1);
      for (const event of ['focus', 'pointerenter']) button.addEventListener(event, () => show(false));
      for (const event of ['blur', 'pointerleave']) button.addEventListener(event, () => hooks.onSouvenir?.(-1, false));
      return button;
    });
  }
  return { view, start, arrivalNote, wardrobe, rankBadge, souvenirButtons };
}

export interface SummaryViewActions {
  openWardrobe: (focus?: LockerFocusTarget) => void;
  openCareer: (focus?: LockerFocusTarget) => void;
  takeAssignment: (targetLevelId: string) => void;
  openLeaderboard: (levelId?: string) => void;
  restart: () => void;
  title: () => void;
  openCoop: () => void;
  startAuditorRound2: () => void;
}

export function buildSummaryView(
  panel: HTMLElement,
  career: CareerStore,
  hooks: PauseHooks,
  actions: SummaryViewActions,
  getSim: () => Sim,
): SummaryViewUi {
  const view = el('div', 'summary-view case-folder', panel);
  const nav = el('div', 'review-pages', view);
  const paper = el('div', 'review-paper', view);
  const report = el('div', 'run-summary', paper);
  // Keep results readable on small screens. Longer reward and report pages scroll.
  const fitSummary = () => {
    report.style.zoom = '1';
  };
  const summary = new RunSummary(report, {
    onEquipSkin: (skinId) => {
      const equipped = career.equipSkin(skinId);
      if (equipped) hooks.onCue('stamp');
      return equipped;
    },
    getEquippedChrono: () => career.equippedChronoSkin,
    onEquipChrono: (id) => {
      const equipped = career.equipChronoSkin(id);
      if (equipped) hooks.onCue('stamp');
      return equipped;
    },
    onEquipShrine: (shrineId) => {
      const equipped = career.equipShrine(shrineId);
      if (equipped) hooks.onCue('stamp');
      return equipped;
    },
    onOpenWardrobe: (focus) => actions.openWardrobe(focus),
    onOpenCareer: (focus) => actions.openCareer(focus),
    onTakeAssignment: (targetLevelId) => actions.takeAssignment(targetLevelId),
    onViewSprintLeaderboard: (levelId) => actions.openLeaderboard(levelId),
    getProgress: () => ({ rank: career.getRank(), next: career.nextRankProgress() }),
    onCue: (cue) => hooks.onCue(cue),
    onLayoutChange: fitSummary,
    getEquippedSkin: () => career.equippedSkin,
    getEquippedShrine: () => career.equippedShrine,
  });
  summary.attachPages(nav);
  view.addEventListener('click', () => report.classList.add('skip-reveal'), true);
  // Observe only the outer viewport container so mutating report.style.zoom cannot loop.
  if (typeof ResizeObserver !== 'undefined') {
    const fit = new ResizeObserver(fitSummary);
    fit.observe(paper);
  }
  const communityBar = el('div', 'summary-community-bar', view);
  communityBar.hidden = true;
  const buttons = el('div', 'pause-buttons menu-actions', view);
  const titleBtn = action(buttons, 'Main menu', () => actions.title(), true);
  titleBtn.classList.add('summary-title-btn');
  const againBtn = action(buttons, 'Climb again', () => actions.restart());
  againBtn.classList.add('summary-again');
  const nextLevelBtn = action(buttons, 'Next mountain', () => {
    const next = nextLevel(getSim().level.id);
    if (!next || !career.isLevelUnlocked(next.id)) return;
    actions.takeAssignment(next.id);
  });
  nextLevelBtn.classList.add('travel-ticket');
  nextLevelBtn.hidden = true;
  const replayEndingBtn = action(buttons, 'Replay Ending', () => hooks.onReplayEnding?.());
  replayEndingBtn.classList.add('summary-replay-ending-btn');
  replayEndingBtn.hidden = true;
  const coopLobbyBtn = action(buttons, '2P Lobby', () => actions.openCoop());
  coopLobbyBtn.classList.add('summary-coop-btn');
  coopLobbyBtn.hidden = true;
  const auditorNextRoundBtn = action(buttons, 'Start Round 2 (Swap Roles)', () => actions.startAuditorRound2(), true);
  auditorNextRoundBtn.classList.add('summary-auditor-next-btn');
  auditorNextRoundBtn.hidden = true;
  return { view, summary, nextLevelBtn, replayEndingBtn, againBtn, titleBtn, communityBar, coopLobbyBtn, auditorNextRoundBtn, fitSummary };
}

export interface SettingsViewActions {
  back: () => void;
  clearBests: () => void;
  resetCareer: () => void;
}

export function buildSettingsView(
  panel: HTMLElement,
  isTouch: boolean,
  settings: SettingsStore,
  hooks: PauseHooks,
  actions: SettingsViewActions,
) {
  const view = el('div', 'settings-view', panel);
  const settingsPanel = new SettingsPanel({
    parent: view,
    store: settings,
    isTouch,
    onBack: () => actions.back(),
    onClearBests: () => actions.clearBests(),
    onResetCareer: () => actions.resetCareer(),
    onCaptureGamepad: hooks.onCaptureGamepad,
    onCue: () => hooks.onCue('paper'),
  });
  return { view, panel: settingsPanel };
}

export interface PauseMenuUi {
  menu: HTMLElement;
  pauseMeta: HTMLElement;
  trailReadout: HTMLElement;
  trailTrack: HTMLElement;
  stats: HTMLElement;
  restartBtn: HTMLButtonElement;
  switchOfficialBtn: HTMLButtonElement;
  sprintGuideBtn?: HTMLButtonElement;
  pauseHelp: HTMLElement;
}

export interface PauseMenuContext {
  sim: Sim;
  settings: Readonly<GameSettings>;
  career: CareerStore;
  hooks: PauseHooks;
  isTouch: boolean;
  coopInput?: CoopInputConfig | null;
  ui: PauseMenuUi;
}

export function renderPauseMenu(ctx: PauseMenuContext) {
  const sim = ctx.sim;
  const s = ctx.settings;
  const ui = ctx.ui;
  const sprint = sim.mode === 'sprint';
  const mods = sprint ? activeBonusChallenges(sim.modifiers) : activeChallenges(sim.modifiers);
  let modeLabel = sprint
    ? `Sunset Sprint (${sim.officialSprint ? 'Official' : 'Practice'})`
    : 'Casual Stroll';
  if (sim.coop) {
    modeLabel = `Committee · ${sim.coop.ruleset === 'split' ? 'Split Powers' : 'Shared Custody'}`;
  } else if (sim.auditorShift) {
    modeLabel = `Auditor's Shift · Rd ${sim.auditorShift.round}/2`;
  } else if (sim.friendMode) {
    modeLabel = `Keep Your Friend Alive · Rd ${sim.friendMode.round}/2`;
  } else if (sim.doubleBooking) {
    modeLabel = `Double Booking · ${sim.doubleBooking.config.shiftLength === 'quick' ? 'Quick' : 'Full'}`;
  }
  const mountain = getLevel(sim.level.id);
  const falling = sim.gary.body.velocity.y > 6;
  const note = falling ? 'am i flying' : sim.gary.target?.kind === 'bear' ? 'i can still see the bear' :
    sim.gary.x > sim.level.sun.x - 500 ? 'i can taste the sun' :
    sim.deaths ? 'pretty easy so far' : 'are we there yet';
  ui.menu.dataset.stationery = mountain?.posterTheme ?? 'sunny';
  ui.pauseMeta.innerHTML =
    (mountain ? `<div class="pause-postcard" aria-hidden="true">${mountainPoster({ ...mountain, id: 'pause-' + mountain.id })}<div class="kit-note">${note}</div>${fieldGary(ctx.career.equippedSkin, falling)}</div>` : '') +
    `<span class="pause-mountain-pill">${sim.level.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</span> ` +
    `<span class="pause-meta-sep" aria-hidden="true">·</span> ` +
    `<span class="pause-mode-pill ${sprint ? 'is-sprint' : 'is-casual'}">${modeIcon(sim.mode)}` +
    `<span>${modeLabel}</span></span>` +
    (mods.length
      ? ` <span class="pause-mod-tags">${mods.map((name) => `<span class="mod-pill">${name}</span>`).join('')}</span>`
      : '');

  const levelWithX = sim.level as typeof sim.level & {
    sunX?: number;
    checkpoints?: readonly { x: number }[];
  };
  const startX = sim.level.start.x;
  const targetX = sim.auditor?.goalX ?? sim.friend?.goalX ?? sim.doubleBooking?.goalX ?? levelWithX.sunX ?? sim.level.sun.x;
  const leadX = sim.doubleBooking ? Math.max(sim.gary.x, sim.gary2?.x ?? sim.gary.x) : sim.gary.x;
  const span = Math.max(1, targetX - startX);
  const frac = clamp01((leadX - startX) / span);
  const pct = Math.round(frac * 100);
  const rawCheckpoints = levelWithX.checkpoints?.length
    ? levelWithX.checkpoints
    : (sim.level.signs ?? []).map((sign) => ({ x: sign.x }));
  const checkpoints = rawCheckpoints.filter((cp) => cp.x <= targetX + 20);
  const ticks = checkpoints
    .map((cp) => {
      const lit = sim.doubleBooking
        ? sim.doubleBooking.leaderCheckpoint.x >= cp.x
        : sim.checkpoint.x >= cp.x;
      const left = clamp01((cp.x - startX) / span) * 100;
      return `<span class="pause-trail-tick${lit ? ' is-lit' : ''}" style="left:${left.toFixed(1)}%" aria-hidden="true"></span>`;
    })
    .join('');
  let bestMarker = '';
  if (!sprint && sim.bestAlt > sim.altitude + 0.5) {
    const ratio = sim.altitude > 0.01 ? sim.bestAlt / sim.altitude : 1;
    const bestFrac = clamp01(frac * ratio);
    bestMarker =
      `<span class="pause-trail-best" style="left:${(bestFrac * 100).toFixed(1)}%" ` +
      `title="Run best ${Math.round(sim.bestAlt)} m"></span>`;
  }
  ui.trailReadout.textContent = `${pct}%`;
  ui.trailTrack.setAttribute('aria-valuenow', String(pct));
  ui.trailTrack.setAttribute('aria-label', `Summit trail progress ${pct}%`);
  ui.trailTrack.innerHTML =
    `<span class="pause-trail-fill" style="width:${(frac * 100).toFixed(1)}%"></span>` +
    ticks +
    bestMarker +
    `<span class="pause-trail-gary" style="left:${(frac * 100).toFixed(1)}%" aria-hidden="true"></span>` +
    `<span class="pause-trail-sun" aria-hidden="true">${SUN_ICON}</span>`;

  const clockMs = Math.round(sim.runTimeMs ?? sim.now);
  if (sprint) {
    const targets = sim.level.sprint;
    const next = targets ? nextSprintMedal(clockMs, targets) : null;
    const zeal = sim.gary.zeal;
    const factor = sim.gary.zealSpeedFactor(sim.now);
    const zealValue = zeal >= 1 ? 'MAX' : `${factor.toFixed(1)}×`;
    let nextValue = '—';
    let nextSub = '';
    if (targets) {
      if (next) {
        nextValue = medalName(next.medal);
        const targetSeconds = next.medal === 'deity'
          ? targets.deitySeconds
          : next.medal === 'gold'
            ? targets.goldSeconds
            : next.medal === 'silver'
              ? targets.silverSeconds
              : targets.bronzeSeconds;
        nextSub = formatSprintTime(targetSeconds * 1000);
      } else {
        nextValue = 'Deity!';
        nextSub = `< ${formatSprintTime(targets.deitySeconds * 1000)}`;
      }
    }
    ui.stats.innerHTML =
      statTileHtml('clock', 'Clock', formatSprintTime(clockMs)) +
      statTileHtml('zeal', 'Zeal', zealValue, '', zeal > 0 ? 'warm' : '') +
      statTileHtml('medal', 'Next medal', nextValue, nextSub) +
      statTileHtml('shrines', 'Shrines', String(sim.shrines.length));
  } else {
    const sec = Math.floor(clockMs / 1000);
    const bestSub = sim.bestAlt > sim.altitude + 0.01 ? `best ${Math.round(sim.bestAlt)} m` : '';
    ui.stats.innerHTML =
      statTileHtml('altitude', 'Altitude', `${Math.round(sim.altitude)} m`, bestSub) +
      statTileHtml('time', 'Time', `${Math.floor(sec / 60)}m ${sec % 60}s`) +
      statTileHtml('deaths', 'Deaths', String(sim.deaths)) +
      statTileHtml('shrines', 'Shrines', String(sim.shrines.length));
  }

  ui.restartBtn.textContent = sim.auditorShift || sim.friendMode
    ? 'Restart match'
    : sim.doubleBooking
      ? 'Restart race'
      : sprint
        ? 'Restart sprint'
        : 'Restart climb';
  if (!ctx.isTouch) ui.restartBtn.dataset.key = formatKeyLabel(s.keybinds.restart);
  ui.switchOfficialBtn.hidden = !(sprint && !sim.officialSprint && ctx.hooks.onSwitchOfficial);
  if (ui.sprintGuideBtn) ui.sprintGuideBtn.hidden = !sprint;
  renderPauseHelp(sim, s, ctx.isTouch, ui.pauseHelp, ctx.coopInput);
}

export function renderPauseHelp(
  sim: Sim,
  s: Readonly<GameSettings>,
  isTouch: boolean,
  pauseHelp: HTMLElement,
  coopInput?: CoopInputConfig | null,
) {
  const loadout = sim.loadout && sim.loadout.length ? sim.loadout : POWER_META.map((meta) => meta.kind);
  if (sim.isLocalMp && coopInput) {
    const spots = loadoutSpotPowers(loadout);
    const spot1Name = spots[0]?.label ?? 'Earth';
    const spot2Name = spots[1]?.label ?? 'Boulder';
    const hintSettings = {
      keybinds: s.keybinds,
      gamepadScheme: s.gamepadScheme,
      gamepadBindings: s.gamepadBindings,
      swapMousePowers: s.swapMousePowers,
    };
    const chip = (label: string, key: string) =>
      `<span class="pause-mp-item"><b>${label}</b> <kbd class="kbd-cap">${key}</kbd></span>`;
    const rows = ([1, 2] as const satisfies readonly PlayerSlot[]).map((actor) => {
      if (sim.friendMode && actor === sim.friendMode.garyActor) {
        const f = actorFriendHints(coopInput, actor);
        return (
          `<div class="pause-mp-row">` +
          `<span class="pause-mp-badge is-gary">P${actor} · Gary</span>` +
          `<span class="pause-mp-keys">${chip('Move', f.move)}${chip('Jump', f.jump)}${chip('Dive', f.dive)}</span>` +
          `</div>`
        );
      }
      const p = actorPowerHints(coopInput, actor, hintSettings);
      const aimHtml = (p.aim ? chip('Aim', p.aim) : '') + (p.snap ? chip('Snap', p.snap) : '');
      if (sim.auditorShift && actor === sim.auditorShift.auditorActor) {
        return (
          `<div class="pause-mp-row">` +
          `<span class="pause-mp-badge is-auditor">P${actor} · Auditor</span>` +
          `<span class="pause-mp-keys">${aimHtml}${chip('Wind', p.drag)}${chip('Lure', p.spot1)}${chip('27B', p.spot2)}</span>` +
          `</div>`
        );
      }
      if (sim.coop?.ruleset === 'split') {
        const ownsGust = powerOwner(sim.coop, 'gust') === actor;
        const badgeLabel = ownsGust ? `P${actor} · Wind` : `P${actor} · Spots`;
        const keysHtml = ownsGust
          ? `${aimHtml}${chip('Gust', p.drag)}`
          : `${aimHtml}${chip(spot1Name, p.spot1)}${chip(spot2Name, p.spot2)}`;
        return (
          `<div class="pause-mp-row">` +
          `<span class="pause-mp-badge is-p${actor}">${badgeLabel}</span>` +
          `<span class="pause-mp-keys">${keysHtml}</span>` +
          `</div>`
        );
      }
      const roleLabel = sim.auditorShift || sim.friendMode
        ? `P${actor} · Guardian`
        : sim.doubleBooking
          ? actor === 1 ? 'P1 · Gold Gary' : 'P2 · Blue Gary'
          : `P${actor}`;
      const tone = sim.auditorShift || sim.friendMode ? 'is-p1' : `is-p${actor}`;
      return (
        `<div class="pause-mp-row">` +
        `<span class="pause-mp-badge ${tone}">${roleLabel}</span>` +
        `<span class="pause-mp-keys">${aimHtml}${chip('Gust', p.drag)}${chip(spot1Name, p.spot1)}${chip(spot2Name, p.spot2)}</span>` +
        `</div>`
      );
    });
    pauseHelp.innerHTML = `<div class="pause-mp-controls">${rows.join('')}</div>`;
    return;
  }
  if (isTouch) {
    pauseHelp.innerHTML =
      `<div class="pause-controls-card is-touch"><div class="pause-touch-help">${touchShortcutHelp(loadout)}</div></div>`;
    return;
  }
  const metas = loadoutMeta(loadout);
  const powers = metas
    .map((meta) => {
      const gesture = meta.gesture === 'drag'
        ? 'Drag'
        : `${powerMousePrefix(meta, s.swapMousePowers, loadout)}${powerKeyHint(meta, s.keybinds, loadout)}`;
      return (
        `<div class="pause-power-chip">` +
        `<span class="pause-power-icon">${meta.icon()}</span>` +
        `<span class="pause-power-copy"><b>${meta.label}</b>` +
        `<span class="pause-power-keys">${keycapsHtml(gesture)}</span></span>` +
        `</div>`
      );
    })
    .join('');
  pauseHelp.innerHTML = `<div class="pause-power-row">${powers}</div>`;
}

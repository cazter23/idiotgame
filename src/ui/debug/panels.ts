import type { StoryDirector } from '../../cinematics/director';
import type { Renderer } from '../../render/renderer';
import { GARY_SKINS, type GarySkinId } from '../../sim/citations';
import { LEVELS, type GameMode } from '../../sim/level';
import type { Sim } from '../../sim/sim';
import type { CareerStore } from '../career-store';
import type { CeremonyPreviewPreset } from '../promotion-ceremony';
import { addIcon, button, el, iconButton } from './dom-helpers';
import {
  CLOCK_OPTIONS,
  DEATH_KINDS,
  HOTKEYS,
  TIME_SCALES,
  modeKey,
  type ClockKey,
  type TimeScale,
} from './snapshot';
import { buildPromotionSection, buildStorySection, type StoryPreviewFn } from './story-panel';

export type DebugShelfId = 'warp' | 'test' | 'story' | 'tools';

export interface DebugPanelDeps {
  drawer: HTMLElement;
  shelfBody: HTMLElement;
  getSim: () => Sim;
  getRenderer: () => Renderer;
  career?: CareerStore;
  storyDirector?: StoryDirector;
  previewStory?: StoryPreviewFn;
  previewPromotion?: (preset: CeremonyPreviewPreset, reducedMotion: boolean) => void;
  taint: () => void;
  status: (text: string) => void;
  selectLevel: (levelId: string) => void;
  selectMode: (mode: GameMode, official: boolean) => void;
  onWarpBookmark: (dir: -1 | 1) => void;
  onTeleportCustomX: () => void;
  onSetZeal: (value: number) => void;
  onSetClock: (key: ClockKey) => void;
  onSetTimeScale: (scale: TimeScale) => void;
  onToggleFreeze: () => void;
  onStepTick: () => void;
  onToggleInvincible: () => void;
  onToggleInfiniteFaith: () => void;
  onToggleIgnoreLures: () => void;
  onToggleOverlay: () => void;
  onDropFeather: () => void;
  onSpawnBoulder: () => void;
  onElectrifyPillar: () => void;
  onTriggerMiracle: () => void;
  onInstantWin: () => void;
  onKillSelected: () => void;
  onOpenTune: () => void;
  onCopySnapshot: () => void;
  onClearRecords: () => void;
}

export interface DebugPanelRefs {
  shelfPanes: Map<DebugShelfId, HTMLElement>;
  levelSelect: HTMLSelectElement;
  modeButtons: Map<string, HTMLButtonElement>;
  scaleButtons: Map<TimeScale, HTMLButtonElement>;
  zealButtons: HTMLButtonElement[];
  clockButtons: HTMLButtonElement[];
  bookmarkList: HTMLElement;
  trailFill: HTMLElement;
  trailGary: HTMLElement;
  trailTicks: HTMLElement;
  customXInput: HTMLInputElement;
  sprintBlock: HTMLElement;
  freezeBtn: HTMLButtonElement;
  invBtn: HTMLButtonElement;
  infBtn: HTMLButtonElement;
  lureBtn: HTMLButtonElement;
  overlayBtn: HTMLButtonElement;
  killSelect: HTMLSelectElement;
  unsubscribeStory?: () => void;
  unsubscribeCareer?: () => void;
}

export function buildDebugPanels(deps: DebugPanelDeps): DebugPanelRefs {
  const shelfPanes = new Map<DebugShelfId, HTMLElement>();
  const warpPane = el('div', 'debug-shelf-pane', deps.shelfBody);
  warpPane.dataset.pane = 'warp';
  shelfPanes.set('warp', warpPane);

  const testPane = el('div', 'debug-shelf-pane', deps.shelfBody);
  testPane.dataset.pane = 'test';
  shelfPanes.set('test', testPane);

  const storyPane = el('div', 'debug-shelf-pane', deps.shelfBody);
  storyPane.dataset.pane = 'story';
  shelfPanes.set('story', storyPane);

  const toolsPane = el('div', 'debug-shelf-pane', deps.shelfBody);
  toolsPane.dataset.pane = 'tools';
  shelfPanes.set('tools', toolsPane);

  // 1) WARP shelf
  const warpCard = el('div', 'debug-card', warpPane);
  const levelRow = el('div', 'debug-row', warpCard);
  el('span', 'debug-label', levelRow).textContent = 'Mountain';
  const levelSelect = el('select', 'debug-select', levelRow);
  for (const entry of LEVELS) {
    const option = el('option', '', levelSelect);
    option.value = entry.id;
    option.textContent = entry.name;
  }
  levelSelect.addEventListener('change', () => {
    const sim = deps.getSim();
    const next = levelSelect.value;
    if (!next || next === sim.level.id) return;
    deps.taint();
    deps.selectLevel(next);
  });

  const modeButtons = new Map<string, HTMLButtonElement>();
  const modePills = el('div', 'debug-pills debug-mode-grid', warpCard);
  for (const [key, icon, label] of [
    ['casual', 'cloud', 'Casual'],
    ['sprint-official', 'trophy', 'Sprint Off.'],
    ['sprint-practice', 'clock', 'Practice'],
  ] as const) {
    const btn = iconButton(modePills, 'debug-pill debug-mode-pill', icon, label);
    btn.dataset.mode = key;
    btn.addEventListener('click', () => {
      const sim = deps.getSim();
      const current = modeKey(sim);
      if (current === key) return;
      deps.taint();
      if (key === 'casual') deps.selectMode('casual', false);
      else if (key === 'sprint-official') deps.selectMode('sprint', true);
      else deps.selectMode('sprint', false);
    });
    modeButtons.set(key, btn);
  }

  const trailCard = el('div', 'debug-card', warpPane);
  const bookmarkHead = el('div', 'debug-row debug-row-split', trailCard);
  el('span', 'debug-label', bookmarkHead).textContent = 'Trail Bookmarks';
  const stepBtns = el('div', 'debug-mini-btns', bookmarkHead);
  const prevBookmark = button(stepBtns, 'debug-mini debug-step-btn', '[', 'Previous bookmark ([)');
  prevBookmark.addEventListener('click', () => deps.onWarpBookmark(-1));
  const nextBookmark = button(stepBtns, 'debug-mini debug-step-btn', ']', 'Next bookmark (])');
  nextBookmark.addEventListener('click', () => deps.onWarpBookmark(1));
  const trailMap = el('div', 'debug-trail-map', trailCard);
  trailMap.setAttribute('aria-label', 'Mountain bookmark overview');
  const trailFill = el('div', 'debug-trail-fill', trailMap);
  const trailTicks = el('div', 'debug-trail-ticks', trailMap);
  const trailGary = el('span', 'debug-trail-gary', trailTicks);
  trailGary.setAttribute('aria-hidden', 'true');
  const bookmarkList = el('div', 'debug-bookmarks', trailCard);

  const customRow = el('div', 'debug-row', trailCard);
  el('span', 'debug-label', customRow).textContent = 'Custom X';
  const customXInput = el('input', 'debug-input', customRow);
  customXInput.type = 'number';
  customXInput.step = '10';
  customXInput.placeholder = 'x px';
  const go = iconButton(customRow, 'debug-btn', 'target', 'Go', 'Teleport to X');
  go.addEventListener('click', () => deps.onTeleportCustomX());
  customXInput.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    deps.onTeleportCustomX();
  });
  const teleportNote = el('div', 'debug-note', trailCard);
  addIcon(teleportNote, 'target');
  el('span', '', teleportNote).textContent = 'Alt+Click canvas to teleport there.';

  const sprintBlock = el('div', 'debug-card debug-sprint', warpPane);
  const sprintHead = el('div', 'debug-sprint-head', sprintBlock);
  addIcon(sprintHead, 'sunset');
  el('div', 'debug-subhead', sprintHead).textContent = 'Sunset Sprint';
  const zealButtons: HTMLButtonElement[] = [];
  const zealRow = el('div', 'debug-row debug-row-col', sprintBlock);
  el('span', 'debug-label', zealRow).textContent = 'Zeal';
  const zealPills = el('div', 'debug-mini-btns', zealRow);
  for (const [value, label] of [
    [0, '0%'],
    [0.5, '50%'],
    [1, '100%'],
  ] as const) {
    const btn = button(zealPills, 'debug-mini', label);
    btn.dataset.zeal = String(value);
    btn.addEventListener('click', () => deps.onSetZeal(value));
    zealButtons.push(btn);
  }
  const clockButtons: HTMLButtonElement[] = [];
  const clockRow = el('div', 'debug-row debug-row-col', sprintBlock);
  el('span', 'debug-label', clockRow).textContent = 'Set Clock';
  const clockPills = el('div', 'debug-mini-btns debug-clock-btns', clockRow);
  for (const [key, label] of CLOCK_OPTIONS) {
    const btn = button(clockPills, 'debug-mini', label);
    btn.dataset.clock = key;
    btn.addEventListener('click', () => deps.onSetClock(key));
    clockButtons.push(btn);
  }

  // 2) TEST shelf (Time + Cheats + Actions + Career, single Unlock All)
  const timeCard = el('div', 'debug-card', testPane);
  el('div', 'debug-subhead', timeCard).textContent = 'Time Scale';
  const scaleButtons = new Map<TimeScale, HTMLButtonElement>();
  const scaleRow = el('div', 'debug-seg', timeCard);
  for (const scale of TIME_SCALES) {
    const btn = button(scaleRow, 'debug-seg-btn', `${scale}×`);
    btn.dataset.scale = String(scale);
    btn.addEventListener('click', () => deps.onSetTimeScale(scale));
    scaleButtons.set(scale, btn);
  }
  const freezeRow = el('div', 'debug-pills debug-time-row', timeCard);
  const freezeBtn = iconButton(freezeRow, 'debug-pill', 'snowflake', 'Freeze (\\)');
  freezeBtn.dataset.cheat = 'frozen';
  freezeBtn.addEventListener('click', () => deps.onToggleFreeze());
  const stepBtn = iconButton(freezeRow, 'debug-pill', 'step', 'Step +1 Tick');
  stepBtn.addEventListener('click', () => deps.onStepTick());

  const cheatCard = el('div', 'debug-card', testPane);
  el('div', 'debug-subhead', cheatCard).textContent = 'Toggles';
  const cheatPills = el('div', 'debug-pills debug-pill-grid', cheatCard);
  const invBtn = iconButton(cheatPills, 'debug-pill', 'shield', 'Invincible (G)');
  invBtn.dataset.cheat = 'inv';
  invBtn.addEventListener('click', () => deps.onToggleInvincible());
  const infBtn = iconButton(cheatPills, 'debug-pill', 'infinity', 'Infinite Faith (I)');
  infBtn.dataset.cheat = 'inf';
  infBtn.addEventListener('click', () => deps.onToggleInfiniteFaith());
  const lureBtn = iconButton(cheatPills, 'debug-pill', 'eye-off', 'Ignore Lures (H)');
  lureBtn.dataset.cheat = 'ghost';
  lureBtn.addEventListener('click', () => deps.onToggleIgnoreLures());
  const overlayBtn = iconButton(cheatPills, 'debug-pill', 'layers', 'Overlay (V)');
  overlayBtn.dataset.cheat = 'overlay';
  overlayBtn.addEventListener('click', () => deps.onToggleOverlay());

  const actionCard = el('div', 'debug-card', testPane);
  el('div', 'debug-subhead', actionCard).textContent = 'Actions & Spawners';
  const actionPills = el('div', 'debug-pills debug-action-grid', actionCard);
  const action = (parent: HTMLElement, icon: string, text: string, fn: () => void) => {
    const b = iconButton(parent, 'debug-btn', icon, text);
    b.addEventListener('click', fn);
    return b;
  };
  action(actionPills, 'feather', 'Drop (L)', () => deps.onDropFeather());
  action(actionPills, 'rock', 'Boulder (B)', () => deps.onSpawnBoulder());
  action(actionPills, 'bolt', 'Electrify (E)', () => deps.onElectrifyPillar());
  action(actionPills, 'sparkles', 'Miracle (T)', () => deps.onTriggerMiracle());
  action(actionPills, 'trophy', 'Instant Win (0)', () => deps.onInstantWin());

  const killRow = el('div', 'debug-row', actionCard);
  el('span', 'debug-label', killRow).textContent = 'Kill as';
  const killSelect = el('select', 'debug-select', killRow);
  for (const kind of DEATH_KINDS) {
    const option = el('option', '', killSelect);
    option.value = kind;
    option.textContent = kind;
  }
  killSelect.value = 'splat';
  const killBtn = iconButton(killRow, 'debug-btn debug-btn-danger', 'skull', 'Kill (K)');
  killBtn.addEventListener('click', () => deps.onKillSelected());

  let careerSkinSelect: HTMLSelectElement | undefined;
  let unsubscribeCareer: (() => void) | undefined;
  if (deps.career) {
    const career = deps.career;
    const careerCard = el('div', 'debug-card', testPane);
    el('div', 'debug-subhead', careerCard).textContent = 'Career & Locker';
    const skinRow = el('div', 'debug-row', careerCard);
    el('span', 'debug-label', skinRow).textContent = 'Gary skin';
    const skinSelect = el('select', 'debug-select', skinRow);
    careerSkinSelect = skinSelect;
    skinSelect.setAttribute('aria-label', 'Preview Gary skin');
    for (const skin of GARY_SKINS) {
      const option = el('option', '', skinSelect);
      option.value = skin.id;
      option.textContent = skin.name;
    }
    skinSelect.value = career.equippedSkin;
    unsubscribeCareer = career.subscribe((state) => {
      skinSelect.value = state.equippedSkin;
    });
    skinSelect.addEventListener('change', () => {
      const skinId = skinSelect.value as GarySkinId;
      deps.getRenderer().setGarySkin(skinId);
      deps.status(`Previewing ${GARY_SKINS.find((skin) => skin.id === skinId)?.name ?? skinId}`);
    });
    const careerButtons = el('div', 'debug-pills debug-util-row', careerCard);
    const grant = iconButton(careerButtons, 'debug-btn', 'sparkles', '+250 ★');
    grant.addEventListener('click', () => {
      career.grantStars(250);
      deps.status(`Granted +250 ★ (Total: ★ ${career.goldStars})`);
    });
    const unlock = iconButton(careerButtons, 'debug-btn', 'trophy', 'Unlock All');
    unlock.addEventListener('click', () => {
      career.unlockAll();
      deps.status('All mountains, powers, Sprint, R8 & Locker unlocked');
    });
  }

  // 3) STORY shelf (shared reduced-motion toggle for Story + Promotion previews)
  let reducedPreviewToggle: HTMLInputElement | undefined;
  if (deps.previewPromotion || (deps.storyDirector && deps.previewStory)) {
    const sharedCard = el('div', 'debug-card', storyPane);
    const reducedLabel = el('label', 'debug-row debug-story-check', sharedCard);
    const reducedToggle = document.createElement('input');
    reducedToggle.type = 'checkbox';
    reducedToggle.dataset.storyReduced = 'true';
    reducedToggle.dataset.promoReduced = 'true';
    reducedLabel.append(reducedToggle, document.createTextNode(' Reduced motion (Story & Promo)'));
    reducedPreviewToggle = reducedToggle;
  }

  const isReducedMotion = () => Boolean(reducedPreviewToggle?.checked);
  let unsubscribeStory: (() => void) | undefined;
  if (deps.storyDirector && deps.previewStory) {
    unsubscribeStory = buildStorySection(
      storyPane,
      deps.drawer,
      deps.storyDirector,
      deps.previewStory,
      isReducedMotion,
      deps.status,
    );
  }
  if (deps.previewPromotion) {
    buildPromotionSection(storyPane, deps.previewPromotion, isReducedMotion, deps.status);
  }

  // 4) TOOLS shelf (Utilities, Hotkeys, Danger Zone)
  const utilCard = el('div', 'debug-card', toolsPane);
  el('div', 'debug-subhead', utilCard).textContent = 'Utilities';
  const utilRow = el('div', 'debug-pills debug-util-row', utilCard);
  action(utilRow, 'sliders', 'Open Tuning', () => deps.onOpenTune());
  action(utilRow, 'camera', 'Copy Snapshot', () => deps.onCopySnapshot());

  const hotkeyCard = el('div', 'debug-card', toolsPane);
  el('div', 'debug-subhead', hotkeyCard).textContent = 'Hotkeys Reference';
  const grid = el('div', 'debug-hotkeys', hotkeyCard);
  for (const [keys, desc] of HOTKEYS) {
    const row = el('div', 'debug-hotkey', grid);
    el('kbd', 'debug-key', row).textContent = keys;
    el('span', 'debug-desc', row).textContent = desc;
  }

  const dangerCard = el('div', 'debug-card debug-danger-zone', toolsPane);
  el('div', 'debug-subhead', dangerCard).textContent = 'Danger Zone';
  const dangerRow = el('div', 'debug-pills debug-util-row', dangerCard);
  action(dangerRow, 'trash', 'Clear Records', () => deps.onClearRecords());
  if (deps.career) {
    const career = deps.career;
    const reset = iconButton(dangerRow, 'debug-btn debug-btn-danger', 'trash', 'Reset Career');
    reset.addEventListener('click', () => {
      career.reset();
      if (careerSkinSelect) careerSkinSelect.value = 'classic';
      deps.status('Career, progression & Locker reset');
    });
  }

  return {
    shelfPanes,
    levelSelect,
    modeButtons,
    scaleButtons,
    zealButtons,
    clockButtons,
    bookmarkList,
    trailFill,
    trailGary,
    trailTicks,
    customXInput,
    sprintBlock,
    freezeBtn,
    invBtn,
    infBtn,
    lureBtn,
    overlayBtn,
    killSelect,
    unsubscribeStory,
    unsubscribeCareer,
  };
}

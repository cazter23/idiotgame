// Collapsible developer/debug suite (loaded lazily via ?debug or in DEV with ` / F2).
// Never participates in production bundles unless explicitly requested, and every action taints the run so
// practice/test climbs can never overwrite Casual or Sprint PBs/Medals.

import Matter from 'matter-js';
import { BEAR, GARY, GOAT, SYNERGY, WIND } from '../sim/config';
import type { DeathKind } from '../sim/gary';
import { Bear, Beehive, Goat, Pond } from '../sim/hazards';
import { LEVELS, type GameMode } from '../sim/level';
import { GARY_SKINS, type GarySkinId } from '../sim/citations';
import type { Sim } from '../sim/sim';
import type { CareerStore } from './career-store';
import type { Renderer } from '../render/renderer';
import { buildLevelBookmarks, stepBookmark, type DebugBookmark } from './debug-bookmarks';
import type { CeremonyPreviewPreset } from './promotion-ceremony';
import type { StoryDirector } from '../cinematics/director';
import type { CinematicDefinition, CinematicFrameState } from '../cinematics/types';
import './debug-tools.css';

export type TimeScale = 0.25 | 0.5 | 1 | 2 | 4;
export const TIME_SCALES: readonly TimeScale[] = [0.25, 0.5, 1, 2, 4];

export const DEATH_KINDS: readonly DeathKind[] = [
  'splat',
  'drowned',
  'mauled',
  'spiked',
  'flattened',
  'smitten',
  'flung',
  'zapped',
  'stung',
  'toasted',
  'chomped',
  'quicksunk',
  'scorched',
  'gonged',
  'stamped',
  'flared',
  'returned',
];

type ClockKey = 'zero' | 'deity' | 'gold' | 'silver' | 'bronze' | 'dusk';
const CLOCK_OPTIONS: readonly [ClockKey, string][] = [
  ['zero', '0:00'],
  ['deity', 'Deity'],
  ['gold', 'Gold'],
  ['silver', 'Silver'],
  ['bronze', 'Bronze'],
  ['dusk', 'Dusk'],
];

const HOTKEYS: readonly [string, string][] = [
  ['` / F2', 'Toggle debug drawer'],
  ['Alt+Click', 'Teleport Gary to canvas point'],
  ['[ / ]', 'Previous / next set-piece bookmark'],
  ['- / =', 'Decrease / increase time scale'],
  ['\\', 'Freeze / unfreeze simulation'],
  ['Shift+\\ / .', 'Single-step one 60 Hz tick while frozen'],
  ['G', 'Toggle Invincible Gary'],
  ['I', 'Toggle Infinite Faith'],
  ['H', 'Toggle Ignore Hazard Lures'],
  ['Z', 'Cycle Zeal 0% → 50% → 100% (Sprint)'],
  ['B', 'Spawn rolling boulder uphill'],
  ['E', 'Electrify nearest / raise pillar'],
  ['L', 'Drop Gary from height (+260 px)'],
  ['T', 'Trigger miracle / build shrine'],
  ['K', 'Kill Gary with selected DeathKind'],
  ['0', 'Instant summit win'],
  ['V', 'Toggle physics & radii overlay'],
];

const HAZARD_COLORS: Record<string, string> = {
  pond: '#6fe4ff',
  bear: '#ffb25c',
  goat: '#d6a4ff',
  beehive: '#ffd84a',
  chasm: '#ff6b6b',
  boulder: '#ffc84a',
  storm: '#c69cff',
};

export interface DebugSnapshot {
  levelId: string;
  mode: GameMode;
  seed: number;
  nowMs: number;
  x: number;
  y: number;
  altitude: number;
  state: string;
  zeal: number;
  modifiers: Readonly<Record<string, boolean | undefined>>;
  debug: { invincible: boolean; infiniteFaith: boolean; ignoreLures: boolean };
}

export function buildDebugSnapshot(sim: Sim): DebugSnapshot {
  return {
    levelId: sim.level.id,
    mode: sim.mode,
    seed: sim.seed,
    nowMs: Math.round(sim.now),
    x: Math.round(sim.gary.x * 10) / 10,
    y: Math.round(sim.gary.y * 10) / 10,
    altitude: Math.round(sim.altitude * 10) / 10,
    state: sim.gary.state,
    zeal: Math.round(sim.zeal * 1000) / 1000,
    modifiers: { ...sim.modifiers },
    debug: {
      invincible: sim.debug.invincible,
      infiniteFaith: sim.debug.infiniteFaith,
      ignoreLures: sim.debug.ignoreLures,
    },
  };
}

export interface DebugToolsOptions {
  container: HTMLElement;
  getSim: () => Sim;
  getRenderer: () => Renderer;
  /** Called on every cheat/action/clock/time/warp change so the run record is tainted. */
  taint: () => void;
  isKeybindCapturing: () => boolean;
  canDrawOverlay?: () => boolean;
  getTimeScale: () => TimeScale;
  setTimeScale: (scale: TimeScale) => void;
  isFrozen: () => boolean;
  setFrozen: (frozen: boolean) => void;
  stepOneTick: () => void;
  selectLevel: (levelId: string) => void;
  selectMode: (mode: GameMode, official: boolean) => void;
  openTune: () => void;
  clearRecords: () => void;
  career?: CareerStore;
  previewPromotion?: (preset: CeremonyPreviewPreset, reducedMotion: boolean) => void;
  storyDirector?: StoryDirector;
  previewStory?: (opts: {
    filmId: string;
    skinOverride: GarySkinId | null;
    reducedMotion: boolean;
    startScene?: number;
  }) => Promise<boolean> | boolean;
}

/** The debug drawer, telemetry bar and 2D physics/radii overlay. */
export class DebugTools {
  private readonly opts: DebugToolsOptions;
  private readonly drawer: HTMLElement;
  private readonly shelf: HTMLElement;
  private readonly shelfTitle: HTMLElement;
  private readonly shelfPanes = new Map<'warp' | 'test' | 'story' | 'tools', HTMLElement>();
  private readonly railShelfBtns = new Map<'warp' | 'test' | 'story' | 'tools', HTMLButtonElement>();
  private readonly railFreezeBtn: HTMLButtonElement;
  private readonly railInvBtn: HTMLButtonElement;
  private readonly railOverlayBtn: HTMLButtonElement;
  private readonly tab: HTMLButtonElement;
  private readonly telemetry: HTMLElement;
  private readonly telemetryData: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly taintBadge: HTMLElement;
  private readonly chipFrozen: HTMLElement;
  private readonly chipScale: HTMLElement;
  private readonly chipInv: HTMLElement;
  private readonly chipInf: HTMLElement;
  private readonly chipGhost: HTMLElement;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D | null;
  private readonly bookmarkList: HTMLElement;
  private readonly trailFill: HTMLElement;
  private readonly trailGary: HTMLElement;
  private readonly trailTicks: HTMLElement;
  private readonly levelSelect: HTMLSelectElement;
  private readonly modeButtons = new Map<string, HTMLButtonElement>();
  private readonly scaleButtons = new Map<TimeScale, HTMLButtonElement>();
  private readonly zealButtons: HTMLButtonElement[] = [];
  private readonly clockButtons: HTMLButtonElement[] = [];
  private readonly invBtn: HTMLButtonElement;
  private readonly infBtn: HTMLButtonElement;
  private readonly lureBtn: HTMLButtonElement;
  private readonly overlayBtn: HTMLButtonElement;
  private readonly freezeBtn: HTMLButtonElement;
  private readonly killSelect: HTMLSelectElement;
  private readonly customXInput: HTMLInputElement;
  private readonly statusEl: HTMLElement;
  private readonly sprintBlock: HTMLElement;

  private invincible: boolean;
  private infiniteFaith: boolean;
  private ignoreLures: boolean;
  private overlayEnabled = false;
  private timeScale: TimeScale;
  private frozen: boolean;
  private drawerOpen = true;
  private activeShelf: 'warp' | 'test' | 'story' | 'tools' | null = 'warp';
  private taintedFlag = false;
  private reducedPreviewToggle?: HTMLInputElement;

  private bookmarks: DebugBookmark[] = [];
  private bookmarkButtons: HTMLButtonElement[] = [];
  private bookmarkHereIndex = -1;
  private bookmarkLevelId = '';
  private trailPctText = '';
  private telemetryText = '';
  private sprintUiKey = '';

  private readonly onKeyDown: (event: KeyboardEvent) => void;
  private readonly onCanvasPointerDown: (event: PointerEvent) => void;
  private unsubscribeStory?: () => void;

  constructor(opts: DebugToolsOptions) {
    this.opts = opts;
    const initialSim = opts.getSim();
    this.invincible = initialSim.debug.invincible;
    this.infiniteFaith = initialSim.debug.infiniteFaith;
    this.ignoreLures = initialSim.debug.ignoreLures;
    this.timeScale = opts.getTimeScale();
    this.frozen = opts.isFrozen();

    const { container } = opts;

    // --- Overlay canvas (below the HUD when possible) ---
    const canvas = document.createElement('canvas');
    canvas.className = 'debug-overlay';
    container.appendChild(canvas);
    const hud = typeof container.querySelector === 'function' ? container.querySelector('.hud') : null;
    if (hud && hud.parentNode === container) container.insertBefore(canvas, hud);
    this.overlayCanvas = canvas;
    this.overlayCtx = canvas.getContext('2d');

    // --- Telemetry (always visible while active) ---
    this.telemetry = el('div', 'debug-telemetry', container);
    el('span', 'debug-badge', this.telemetry).textContent = 'DEBUG';
    this.chipFrozen = chip(this.telemetry);
    this.chipFrozen.dataset.chip = 'frozen';
    this.chipScale = chip(this.telemetry);
    this.chipScale.dataset.chip = 'scale';
    this.chipInv = chip(this.telemetry);
    this.chipInv.dataset.chip = 'inv';
    this.chipInf = chip(this.telemetry);
    this.chipInf.dataset.chip = 'inf';
    this.chipGhost = chip(this.telemetry);
    this.chipGhost.dataset.chip = 'ghost';
    this.telemetryData = el('span', 'debug-telemetry-data', this.telemetry);

    // --- Overlay key (shown while the physics/radii overlay is on) ---
    this.legend = el('div', 'debug-legend', container);
    this.legend.setAttribute('aria-hidden', 'true');
    el('div', 'debug-legend-title', this.legend).textContent = 'OVERLAY KEY';
    const legendGrid = el('div', 'debug-legend-grid', this.legend);
    for (const [swatch, text] of [
      ['gary', 'Gary'],
      ['lure', 'Lure radius'],
      ['zap', 'Zap / splash'],
      ['grace', 'Grace / halo'],
      ['zone', 'Ice / wind zone'],
    ] as const) {
      const item = el('div', 'debug-legend-item', legendGrid);
      const dot = el('span', 'debug-swatch', item);
      dot.dataset.swatch = swatch;
      el('span', '', item).textContent = text;
    }
    this.legend.style.display = 'none';

    // --- Option C: Slim Vertical Icon Rail + Focused Popover Shelf ---
    this.drawer = el('aside', 'debug-drawer', container);
    this.drawer.setAttribute('aria-label', 'Sky console debug tools');

    // Popover shelf (sits left of the rail; hidden when collapsed to rail-only)
    this.shelf = el('div', 'debug-shelf', this.drawer);
    const shelfHead = el('div', 'debug-shelf-head', this.shelf);
    this.shelfTitle = el('span', 'debug-shelf-title', shelfHead);
    this.shelfTitle.textContent = 'Warp & Map';
    this.taintBadge = el('span', 'debug-taint', shelfHead);
    this.taintBadge.textContent = 'TAINTED';
    if (this.invincible || this.infiniteFaith || this.ignoreLures) {
      this.taintBadge.classList.add('is-on');
    }
    const closeShelfBtn = button(shelfHead, 'debug-shelf-x', '×', 'Collapse shelf to rail');
    closeShelfBtn.addEventListener('click', () => this.setActiveShelf(null));

    const shelfBody = el('div', 'debug-shelf-body', this.shelf);
    const warpPane = el('div', 'debug-shelf-pane', shelfBody);
    warpPane.dataset.pane = 'warp';
    this.shelfPanes.set('warp', warpPane);

    const testPane = el('div', 'debug-shelf-pane', shelfBody);
    testPane.dataset.pane = 'test';
    this.shelfPanes.set('test', testPane);

    const storyPane = el('div', 'debug-shelf-pane', shelfBody);
    storyPane.dataset.pane = 'story';
    this.shelfPanes.set('story', storyPane);

    const toolsPane = el('div', 'debug-shelf-pane', shelfBody);
    toolsPane.dataset.pane = 'tools';
    this.shelfPanes.set('tools', toolsPane);

    // 1) WARP shelf
    const warpCard = el('div', 'debug-card', warpPane);
    const levelRow = el('div', 'debug-row', warpCard);
    el('span', 'debug-label', levelRow).textContent = 'Mountain';
    this.levelSelect = el('select', 'debug-select', levelRow);
    for (const entry of LEVELS) {
      const option = el('option', '', this.levelSelect);
      option.value = entry.id;
      option.textContent = entry.name;
    }
    this.levelSelect.addEventListener('change', () => {
      const sim = opts.getSim();
      const next = this.levelSelect.value;
      if (!next || next === sim.level.id) return;
      this.taint();
      opts.selectLevel(next);
    });

    const modePills = el('div', 'debug-pills debug-mode-grid', warpCard);
    for (const [key, icon, label] of [
      ['casual', 'cloud', 'Casual'],
      ['sprint-official', 'trophy', 'Sprint Off.'],
      ['sprint-practice', 'clock', 'Practice'],
    ] as const) {
      const btn = iconButton(modePills, 'debug-pill debug-mode-pill', icon, label);
      btn.dataset.mode = key;
      btn.addEventListener('click', () => {
        const sim = opts.getSim();
        const current = modeKey(sim);
        if (current === key) return;
        this.taint();
        if (key === 'casual') opts.selectMode('casual', false);
        else if (key === 'sprint-official') opts.selectMode('sprint', true);
        else opts.selectMode('sprint', false);
      });
      this.modeButtons.set(key, btn);
    }

    const trailCard = el('div', 'debug-card', warpPane);
    const bookmarkHead = el('div', 'debug-row debug-row-split', trailCard);
    el('span', 'debug-label', bookmarkHead).textContent = 'Trail Bookmarks';
    const stepBtns = el('div', 'debug-mini-btns', bookmarkHead);
    const prevBookmark = button(stepBtns, 'debug-mini debug-step-btn', '[', 'Previous bookmark ([)');
    prevBookmark.addEventListener('click', () => this.warpBookmark(-1));
    const nextBookmark = button(stepBtns, 'debug-mini debug-step-btn', ']', 'Next bookmark (])');
    nextBookmark.addEventListener('click', () => this.warpBookmark(1));
    const trailMap = el('div', 'debug-trail-map', trailCard);
    trailMap.setAttribute('aria-label', 'Mountain bookmark overview');
    this.trailFill = el('div', 'debug-trail-fill', trailMap);
    this.trailTicks = el('div', 'debug-trail-ticks', trailMap);
    this.trailGary = el('span', 'debug-trail-gary', this.trailTicks);
    this.trailGary.setAttribute('aria-hidden', 'true');
    this.bookmarkList = el('div', 'debug-bookmarks', trailCard);

    const customRow = el('div', 'debug-row', trailCard);
    el('span', 'debug-label', customRow).textContent = 'Custom X';
    this.customXInput = el('input', 'debug-input', customRow);
    this.customXInput.type = 'number';
    this.customXInput.step = '10';
    this.customXInput.placeholder = 'x px';
    const go = iconButton(customRow, 'debug-btn', 'target', 'Go', 'Teleport to X');
    go.addEventListener('click', () => this.teleportToCustomX());
    this.customXInput.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      this.teleportToCustomX();
    });
    const teleportNote = el('div', 'debug-note', trailCard);
    addIcon(teleportNote, 'target');
    el('span', '', teleportNote).textContent = 'Alt+Click canvas to teleport there.';

    this.sprintBlock = el('div', 'debug-card debug-sprint', warpPane);
    const sprintHead = el('div', 'debug-sprint-head', this.sprintBlock);
    addIcon(sprintHead, 'sunset');
    el('div', 'debug-subhead', sprintHead).textContent = 'Sunset Sprint';
    const zealRow = el('div', 'debug-row debug-row-col', this.sprintBlock);
    el('span', 'debug-label', zealRow).textContent = 'Zeal';
    const zealPills = el('div', 'debug-mini-btns', zealRow);
    for (const [value, label] of [
      [0, '0%'],
      [0.5, '50%'],
      [1, '100%'],
    ] as const) {
      const btn = button(zealPills, 'debug-mini', label);
      btn.dataset.zeal = String(value);
      btn.addEventListener('click', () => this.setZeal(value));
      this.zealButtons.push(btn);
    }
    const clockRow = el('div', 'debug-row debug-row-col', this.sprintBlock);
    el('span', 'debug-label', clockRow).textContent = 'Set Clock';
    const clockPills = el('div', 'debug-mini-btns debug-clock-btns', clockRow);
    for (const [key, label] of CLOCK_OPTIONS) {
      const btn = button(clockPills, 'debug-mini', label);
      btn.dataset.clock = key;
      btn.addEventListener('click', () => this.setClock(key));
      this.clockButtons.push(btn);
    }

    // 2) TEST shelf (Time + Cheats + Actions + Career, single Unlock All)
    const timeCard = el('div', 'debug-card', testPane);
    el('div', 'debug-subhead', timeCard).textContent = 'Time Scale';
    const scaleRow = el('div', 'debug-seg', timeCard);
    for (const scale of TIME_SCALES) {
      const btn = button(scaleRow, 'debug-seg-btn', `${scale}×`);
      btn.dataset.scale = String(scale);
      btn.addEventListener('click', () => this.setTimeScale(scale));
      this.scaleButtons.set(scale, btn);
    }
    const freezeRow = el('div', 'debug-pills debug-time-row', timeCard);
    this.freezeBtn = iconButton(freezeRow, 'debug-pill', 'snowflake', 'Freeze (\\)');
    this.freezeBtn.dataset.cheat = 'frozen';
    this.freezeBtn.addEventListener('click', () => this.toggleFreeze());
    const stepBtn = iconButton(freezeRow, 'debug-pill', 'step', 'Step +1 Tick');
    stepBtn.addEventListener('click', () => this.stepTick());

    const cheatCard = el('div', 'debug-card', testPane);
    el('div', 'debug-subhead', cheatCard).textContent = 'Toggles';
    const cheatPills = el('div', 'debug-pills debug-pill-grid', cheatCard);
    this.invBtn = iconButton(cheatPills, 'debug-pill', 'shield', 'Invincible (G)');
    this.invBtn.dataset.cheat = 'inv';
    this.invBtn.addEventListener('click', () => this.toggleInvincible());
    this.infBtn = iconButton(cheatPills, 'debug-pill', 'infinity', 'Infinite Faith (I)');
    this.infBtn.dataset.cheat = 'inf';
    this.infBtn.addEventListener('click', () => this.toggleInfiniteFaith());
    this.lureBtn = iconButton(cheatPills, 'debug-pill', 'eye-off', 'Ignore Lures (H)');
    this.lureBtn.dataset.cheat = 'ghost';
    this.lureBtn.addEventListener('click', () => this.toggleIgnoreLures());
    this.overlayBtn = iconButton(cheatPills, 'debug-pill', 'layers', 'Overlay (V)');
    this.overlayBtn.dataset.cheat = 'overlay';
    this.overlayBtn.addEventListener('click', () => this.toggleOverlay());

    const actionCard = el('div', 'debug-card', testPane);
    el('div', 'debug-subhead', actionCard).textContent = 'Actions & Spawners';
    const actionPills = el('div', 'debug-pills debug-action-grid', actionCard);
    const action = (parent: HTMLElement, icon: string, text: string, fn: () => void) => {
      const b = iconButton(parent, 'debug-btn', icon, text);
      b.addEventListener('click', fn);
      return b;
    };
    action(actionPills, 'feather', 'Drop (L)', () => this.dropFeather());
    action(actionPills, 'rock', 'Boulder (B)', () => this.spawnBoulder());
    action(actionPills, 'bolt', 'Electrify (E)', () => this.electrifyPillar());
    action(actionPills, 'sparkles', 'Miracle (T)', () => this.triggerMiracle());
    action(actionPills, 'trophy', 'Instant Win (0)', () => this.instantWin());

    const killRow = el('div', 'debug-row', actionCard);
    el('span', 'debug-label', killRow).textContent = 'Kill as';
    this.killSelect = el('select', 'debug-select', killRow);
    for (const kind of DEATH_KINDS) {
      const option = el('option', '', this.killSelect);
      option.value = kind;
      option.textContent = kind;
    }
    this.killSelect.value = 'splat';
    const killBtn = iconButton(killRow, 'debug-btn debug-btn-danger', 'skull', 'Kill (K)');
    killBtn.addEventListener('click', () => this.killSelected());

    let careerSkinSelect: HTMLSelectElement | undefined;
    if (opts.career) {
      const career = opts.career;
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
      career.subscribe((state) => {
        skinSelect.value = state.equippedSkin;
      });
      skinSelect.addEventListener('change', () => {
        const skinId = skinSelect.value as GarySkinId;
        opts.getRenderer().setGarySkin(skinId);
        this.status(`Previewing ${GARY_SKINS.find((skin) => skin.id === skinId)?.name ?? skinId}`);
      });
      const careerButtons = el('div', 'debug-pills debug-util-row', careerCard);
      const grant = iconButton(careerButtons, 'debug-btn', 'sparkles', '+250 ★');
      grant.addEventListener('click', () => {
        career.grantStars(250);
        this.status(`Granted +250 ★ (Total: ★ ${career.goldStars})`);
      });
      const unlock = iconButton(careerButtons, 'debug-btn', 'trophy', 'Unlock All');
      unlock.addEventListener('click', () => {
        career.unlockAll();
        this.status('All mountains, powers, Sprint, R8 & Locker unlocked');
      });
    }

    // 3) STORY shelf (shared reduced-motion toggle for Story + Promotion previews)
    if (opts.previewPromotion || (opts.storyDirector && opts.previewStory)) {
      const sharedCard = el('div', 'debug-card', storyPane);
      const reducedLabel = el('label', 'debug-row debug-story-check', sharedCard);
      const reducedToggle = document.createElement('input');
      reducedToggle.type = 'checkbox';
      reducedToggle.dataset.storyReduced = 'true';
      reducedToggle.dataset.promoReduced = 'true';
      reducedLabel.append(reducedToggle, document.createTextNode(' Reduced motion (Story & Promo)'));
      this.reducedPreviewToggle = reducedToggle;
    }

    if (opts.storyDirector && opts.previewStory) {
      this.unsubscribeStory = this.buildStorySection(storyPane, opts.storyDirector, opts.previewStory);
    }

    if (opts.previewPromotion) {
      const promoCard = el('div', 'debug-card', storyPane);
      el('div', 'debug-subhead', promoCard).textContent = 'Promotion Ceremony';
      const promoBtns = el('div', 'debug-pills debug-util-row', promoCard);
      const presets: ReadonlyArray<[CeremonyPreviewPreset, string]> = [
        ['blunder', 'Blunder (only)'],
        ['wipeout', 'Wipeout + Nimbus'],
        ['sizzle', 'Sizzle + Tether'],
        ['mirage', 'Mirage + Chrono'],
        ['audacity', 'Mt. Audacity Finale'],
        ['multi', 'Multi-Promotion'],
      ];
      for (const [preset, label] of presets) {
        const btn = iconButton(promoBtns, 'debug-btn', 'sparkles', label);
        btn.dataset.previewPromotion = preset;
        btn.addEventListener('click', () => {
          opts.previewPromotion?.(preset, Boolean(this.reducedPreviewToggle?.checked));
          this.status(`Previewing promotion: ${label}`);
        });
      }
    }

    // 4) TOOLS shelf (Utilities, Hotkeys, Danger Zone)
    const utilCard = el('div', 'debug-card', toolsPane);
    el('div', 'debug-subhead', utilCard).textContent = 'Utilities';
    const utilRow = el('div', 'debug-pills debug-util-row', utilCard);
    action(utilRow, 'sliders', 'Open Tuning', () => this.openTune());
    action(utilRow, 'camera', 'Copy Snapshot', () => this.copySnapshot());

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
    action(dangerRow, 'trash', 'Clear Records', () => this.clearRecords());
    if (opts.career) {
      const career = opts.career;
      const reset = iconButton(dangerRow, 'debug-btn debug-btn-danger', 'trash', 'Reset Career');
      reset.addEventListener('click', () => {
        career.reset();
        if (careerSkinSelect) careerSkinSelect.value = 'classic';
        this.status('Career, progression & Locker reset');
      });
    }

    // Pinned status strip at bottom of shelf (always visible regardless of active shelf)
    this.statusEl = el('div', 'debug-status debug-shelf-status', this.shelf);
    this.statusEl.textContent = 'Sky console ready';

    // Slim 54px vertical icon rail
    const rail = el('nav', 'debug-rail', this.drawer);
    rail.setAttribute('aria-label', 'Sky console rail');
    this.railFreezeBtn = railButton(rail, 'snowflake', 'Frz', 'Freeze / unfreeze (\\)');
    this.railFreezeBtn.addEventListener('click', () => this.toggleFreeze());
    this.railInvBtn = railButton(rail, 'shield', 'Inv', 'Toggle Invincible (G)');
    this.railInvBtn.addEventListener('click', () => this.toggleInvincible());
    this.railOverlayBtn = railButton(rail, 'layers', 'Box', 'Toggle Physics Overlay (V)');
    this.railOverlayBtn.addEventListener('click', () => this.toggleOverlay());

    el('div', 'debug-rail-sep', rail);

    for (const [key, icon, label, title] of [
      ['warp', 'mountain', 'Warp', 'Warp & Map'],
      ['test', 'bolt', 'Test', 'Test & Career'],
      ['story', 'camera', 'Story', 'Story & Promo'],
      ['tools', 'sliders', 'Tools', 'Tools & Keys'],
    ] as const) {
      const b = railButton(rail, icon, label, title);
      b.dataset.railShelf = key;
      b.addEventListener('click', () => this.setActiveShelf(this.activeShelf === key ? null : key));
      this.railShelfBtns.set(key, b);
    }

    const collapseRail = railButton(rail, 'chevron', 'Hide', 'Hide Sky Console (` or F2)');
    collapseRail.classList.add('debug-rail-hide');
    collapseRail.addEventListener('click', () => this.setDrawerOpen(false));

    // Collapsed tab to reopen the rail.
    this.tab = iconButton(container, 'debug-tab', 'sun', 'SKY', 'Open Sky Console (` or F2)');
    this.tab.addEventListener('click', () => this.setDrawerOpen(true));

    this.onKeyDown = (event) => this.handleKeyDown(event);
    this.onCanvasPointerDown = (event) => this.handleCanvasPointerDown(event);
    window.addEventListener('keydown', this.onKeyDown);
    opts.getRenderer().canvas.addEventListener('pointerdown', this.onCanvasPointerDown, true);

    this.rebuildBookmarks();
    this.syncLevelSelect();
    this.syncCheatPills();
    this.syncTimeControls();
    this.syncModeButtons(initialSim);
    this.syncSprintControls(initialSim);
    this.syncOverlayButton();
    this.setActiveShelf('warp');
    this.setDrawerOpen(true);
  }

  /** Persisted debug cheat flags applied to freshly created sims (restarts/mode switches). */
  bindSim(sim: Sim) {
    sim.debug.invincible = this.invincible;
    sim.debug.infiniteFaith = this.infiniteFaith;
    sim.debug.ignoreLures = this.ignoreLures;
  }

  get tainted() {
    return this.taintedFlag;
  }

  openDrawer() {
    this.setDrawerOpen(true);
  }

  closeDrawer() {
    this.setDrawerOpen(false);
  }

  toggleDrawer() {
    this.setDrawerOpen(!this.drawerOpen);
  }

  dispose() {
    this.unsubscribeStory?.();
    this.unsubscribeStory = undefined;
    window.removeEventListener('keydown', this.onKeyDown);
    this.opts.getRenderer().canvas.removeEventListener('pointerdown', this.onCanvasPointerDown, true);
    this.drawer.remove();
    this.tab.remove();
    this.telemetry.remove();
    this.legend.remove();
    this.overlayCanvas.remove();
    this.opts.container.classList.remove('debug-drawer-open', 'debug-shelf-open');
  }

  private buildStorySection(
    parent: HTMLElement,
    director: StoryDirector,
    previewStory: NonNullable<DebugToolsOptions['previewStory']>,
  ): () => void {
    const films = director.registry.listMeta();
    const storySec = el('div', 'debug-card', parent);
    el('div', 'debug-subhead', storySec).textContent = 'Story Preview';
    const filmRow = el('div', 'debug-row', storySec);
    el('span', 'debug-label', filmRow).textContent = 'Cinematic';
    const filmSelect = el('select', 'debug-select', filmRow);
    filmSelect.dataset.storySelect = 'true';
    filmSelect.setAttribute('aria-label', 'Select cinematic to preview');
    for (const meta of films) {
      const opt = el('option', '', filmSelect);
      opt.value = meta.id;
      opt.textContent = `${meta.id} · ${meta.title}`;
    }

    const skinRow = el('div', 'debug-row', storySec);
    el('span', 'debug-label', skinRow).textContent = 'Outfit';
    const skinSelect = el('select', 'debug-select', skinRow);
    skinSelect.dataset.storySkin = 'true';
    skinSelect.setAttribute('aria-label', 'Override Gary skin for preview');
    const defaultOpt = el('option', '', skinSelect);
    defaultOpt.value = '';
    defaultOpt.textContent = 'Default (Equipped)';
    for (const skin of GARY_SKINS) {
      const opt = el('option', '', skinSelect);
      opt.value = skin.id;
      opt.textContent = skin.name;
    }

    const actionRow = el('div', 'debug-pills debug-util-row', storySec);
    const launchBtn = iconButton(actionRow, 'debug-btn', 'camera', 'Preview');
    launchBtn.dataset.storyLaunch = 'true';
    const exitBtn = iconButton(actionRow, 'debug-btn debug-btn-danger', 'trash', 'Exit');
    exitBtn.dataset.storyExit = 'true';
    exitBtn.disabled = true;

    const readout = el('div', 'debug-status debug-story-readout', storySec);
    readout.textContent = 'Idle · Select a cinematic';

    const scrubber = el('input', 'debug-story-scrubber', storySec);
    scrubber.type = 'range';
    scrubber.min = '0';
    scrubber.max = String(films[0]?.duration ?? 1);
    scrubber.step = '0.05';
    scrubber.value = '0';
    scrubber.disabled = true;
    scrubber.setAttribute('aria-label', 'Cinematic timeline scrubber');

    const transportRow = el('div', 'debug-pills debug-util-row', storySec);
    const pauseBtn = button(transportRow, 'debug-mini', 'Pause', 'Pause / resume cinematic');
    pauseBtn.dataset.storyPause = 'true';
    pauseBtn.disabled = true;
    const restartBtn = button(transportRow, 'debug-mini', 'Restart', 'Restart from 0.0s');
    restartBtn.dataset.storyRestart = 'true';
    restartBtn.disabled = true;
    const stepBackBtn = button(transportRow, 'debug-mini', '-1f', 'Step back 1 frame (60 Hz)');
    stepBackBtn.dataset.storyStepBack = 'true';
    stepBackBtn.disabled = true;
    const stepFwdBtn = button(transportRow, 'debug-mini', '+1f', 'Step forward 1 frame (60 Hz)');
    stepFwdBtn.dataset.storyStepFwd = 'true';
    stepFwdBtn.disabled = true;

    const speedRow = el('div', 'debug-seg debug-story-speeds', storySec);
    const speedBtns: HTMLButtonElement[] = [];
    for (const rate of [0.25, 0.5, 1, 2] as const) {
      const btn = button(speedRow, 'debug-seg-btn', `${rate}×`);
      btn.dataset.storySpeed = String(rate);
      if (rate === 1) syncActive(btn, true);
      btn.addEventListener('click', () => {
        director.player.setSpeed(rate);
        for (const other of speedBtns) syncActive(other, Number(other.dataset.storySpeed) === rate);
      });
      speedBtns.push(btn);
    }

    const chapterList = el('div', 'debug-bookmarks debug-story-chapters', storySec);
    let chapterBtns: HTMLButtonElement[] = [];
    let builtChaptersFor = '';

    const populateChapters = (def: CinematicDefinition) => {
      chapterList.replaceChildren();
      chapterBtns = [];
      scrubber.max = String(def.duration);
      def.chapters.forEach((ch, idx) => {
        const b = button(chapterList, 'debug-bookmark', `${idx + 1}. ${ch.name}`, `Jump to ${ch.start}s`);
        b.dataset.storyChapter = String(idx);
        b.addEventListener('click', () => {
          if (director.isFilmOpen && director.currentFilmId === def.id) {
            director.player.goToScene(idx);
          } else {
            void launch(idx);
          }
        });
        chapterBtns.push(b);
      });
    };

    const rebuildChapterBtns = (filmId: string) => {
      if (builtChaptersFor === filmId) return;
      builtChaptersFor = filmId;
      chapterList.replaceChildren();
      chapterBtns = [];
      const def = director.registry.get(filmId);
      if (def) {
        populateChapters(def);
        return;
      }
      const meta = director.registry.getMeta(filmId);
      if (meta) scrubber.max = String(meta.duration);
      void director.registry
        .resolve(filmId)
        .then((loaded) => {
          if (loaded && builtChaptersFor === filmId) populateChapters(loaded);
        })
        .catch(() => {
          if (builtChaptersFor === filmId) builtChaptersFor = '';
        });
    };

    const launch = (startScene = 0) => {
      const filmId = filmSelect.value;
      if (!filmId) return;
      const skinOverride = (skinSelect.value || null) as GarySkinId | null;
      this.status(`Previewing cinematic: ${filmId}`);
      return previewStory({
        filmId,
        skinOverride,
        reducedMotion: Boolean(this.reducedPreviewToggle?.checked),
        startScene,
      });
    };

    launchBtn.addEventListener('click', () => {
      void launch(0);
    });
    exitBtn.addEventListener('click', () => {
      director.cancelAll();
      this.status('Exited story preview');
    });
    pauseBtn.addEventListener('click', () => {
      director.player.togglePause();
    });
    restartBtn.addEventListener('click', () => {
      director.player.seekTime(0);
    });
    stepBackBtn.addEventListener('click', () => {
      director.player.pause();
      director.player.stepFrames(-1);
    });
    stepFwdBtn.addEventListener('click', () => {
      director.player.pause();
      director.player.stepFrames(1);
    });
    scrubber.addEventListener('input', () => {
      if (!director.isFilmOpen) return;
      director.player.seekTime(Number(scrubber.value));
    });
    filmSelect.addEventListener('change', () => rebuildChapterBtns(filmSelect.value));

    const syncStory = (state: CinematicFrameState | null) => {
      const active = Boolean(state && director.isFilmOpen);
      this.drawer.classList.toggle('is-story-preview', active);
      exitBtn.disabled = !active;
      scrubber.disabled = !active;
      pauseBtn.disabled = !active;
      restartBtn.disabled = !active;
      stepBackBtn.disabled = !active;
      stepFwdBtn.disabled = !active;
      if (!active || !state) {
        readout.textContent = 'Idle · Select a cinematic';
        pauseBtn.textContent = 'Pause';
        chapterBtns.forEach((b) => b.classList.remove('is-here'));
        return;
      }
      if (director.currentFilmId && filmSelect.value !== director.currentFilmId) {
        filmSelect.value = director.currentFilmId;
        rebuildChapterBtns(director.currentFilmId);
      }
      scrubber.max = String(state.duration);
      scrubber.value = state.time.toFixed(2);
      pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
      readout.textContent =
        `${state.time.toFixed(1)}s / ${state.duration.toFixed(1)}s · Ch ${state.chapter + 1}/${chapterBtns.length || 1} (${state.chapterDef.name})` +
        (state.paused ? ' · PAUSED' : '');
      chapterBtns.forEach((b, i) => b.classList.toggle('is-here', i === state.chapter));
    };

    if (films[0]) rebuildChapterBtns(films[0].id);
    const unsub = director.subscribeState(syncStory);
    syncStory(director.player.frameState);
    return () => {
      unsub();
      this.drawer.classList.remove('is-story-preview');
    };
  }

  /** Called every animation frame by main.ts: updates telemetry/overlay without DOM churn. */
  frame() {
    const sim = this.opts.getSim();
    if (sim.level.id !== this.bookmarkLevelId) {
      this.rebuildBookmarks();
      this.syncLevelSelect();
    }
    if (this.sprintUiKey !== `${sim.level.id}|${modeKey(sim)}`) {
      this.syncModeButtons(sim);
      this.syncSprintControls(sim);
    }
    this.syncCheatPills();
    this.updateTelemetry(sim);
    if (this.drawerOpen) this.syncBookmarkHere(sim);
    const canDraw = this.opts.canDrawOverlay ? this.opts.canDrawOverlay() : true;
    if (this.overlayEnabled && canDraw) {
      if (this.overlayCanvas.style.display === 'none') this.overlayCanvas.style.display = '';
      if (this.legend.style.display === 'none') this.legend.style.display = '';
      this.drawOverlay(sim);
    } else {
      if (this.overlayCanvas.style.display !== 'none') this.overlayCanvas.style.display = 'none';
      if (this.legend.style.display !== 'none') this.legend.style.display = 'none';
    }
  }

  // ------------------------------------------------------------------ actions

  private taint() {
    this.taintedFlag = true;
    this.taintBadge.classList.add('is-on');
    this.opts.taint();
  }

  private status(text: string) {
    this.statusEl.textContent = text;
  }

  private setActiveShelf(shelf: 'warp' | 'test' | 'story' | 'tools' | null) {
    this.activeShelf = shelf;
    const titles: Record<'warp' | 'test' | 'story' | 'tools', string> = {
      warp: 'Warp & Map',
      test: 'Test & Career',
      story: 'Story & Promo',
      tools: 'Tools & Keys',
    };
    this.shelf.hidden = shelf === null;
    if (shelf) this.shelfTitle.textContent = titles[shelf];
    for (const [key, pane] of this.shelfPanes) pane.hidden = key !== shelf;
    for (const [key, b] of this.railShelfBtns) syncActive(b, key === shelf);
    this.opts.container.classList.toggle('debug-shelf-open', this.drawerOpen && shelf !== null);
  }

  private setDrawerOpen(open: boolean) {
    this.drawerOpen = open;
    this.drawer.classList.toggle('is-collapsed', !open);
    this.tab.classList.toggle('is-showing', !open);
    this.opts.container.classList.toggle('debug-drawer-open', open);
    this.opts.container.classList.toggle('debug-shelf-open', open && this.activeShelf !== null);
  }

  private rebuildBookmarks() {
    const sim = this.opts.getSim();
    this.bookmarkLevelId = sim.level.id;
    this.bookmarks = buildLevelBookmarks(sim.level);
    this.bookmarkButtons = [];
    this.bookmarkHereIndex = -1;
    this.trailPctText = '';
    this.bookmarkList.replaceChildren();
    this.trailTicks.replaceChildren();
    const startX = sim.level.start.x;
    const span = Math.max(1, sim.level.summitX - startX);
    for (const bookmark of this.bookmarks) {
      const btn = button(this.bookmarkList, 'debug-bookmark', bookmark.label);
      btn.dataset.category = bookmark.category;
      btn.dataset.x = String(Math.round(bookmark.x));
      btn.title = `Warp to x = ${Math.round(bookmark.x)}`;
      btn.addEventListener('click', () => this.warpTo(bookmark.x));
      this.bookmarkButtons.push(btn);

      const pct = Math.max(0, Math.min(100, ((bookmark.x - startX) / span) * 100));
      const tick = button(this.trailTicks, 'debug-trail-tick', '', `${bookmark.label} (x = ${Math.round(bookmark.x)})`);
      tick.dataset.category = bookmark.category;
      tick.style.left = `${pct.toFixed(1)}%`;
      tick.setAttribute('aria-label', `Warp to ${bookmark.label}`);
      tick.addEventListener('click', () => this.warpTo(bookmark.x));
    }
    this.trailTicks.appendChild(this.trailGary);
    this.syncBookmarkHere(sim);
  }

  private syncBookmarkHere(sim: Sim) {
    const startX = sim.level.start.x;
    const span = Math.max(1, sim.level.summitX - startX);
    const pct = Math.max(0, Math.min(100, ((sim.gary.x - startX) / span) * 100));
    const pctText = `${pct.toFixed(1)}%`;
    if (pctText !== this.trailPctText) {
      this.trailPctText = pctText;
      this.trailFill.style.width = pctText;
      this.trailGary.style.left = pctText;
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

  private syncLevelSelect() {
    const sim = this.opts.getSim();
    if (this.levelSelect.value !== sim.level.id) this.levelSelect.value = sim.level.id;
  }

  private syncCheatPills() {
    syncActive(this.invBtn, this.invincible);
    syncActive(this.infBtn, this.infiniteFaith);
    syncActive(this.lureBtn, this.ignoreLures);
    syncActive(this.overlayBtn, this.overlayEnabled);
    syncActive(this.railInvBtn, this.invincible);
    syncActive(this.railOverlayBtn, this.overlayEnabled);
  }

  private syncTimeControls() {
    for (const [scale, btn] of this.scaleButtons) syncActive(btn, scale === this.timeScale);
    syncActive(this.freezeBtn, this.frozen);
    syncActive(this.railFreezeBtn, this.frozen);
    setButtonLabel(this.freezeBtn, this.frozen ? 'Frozen (unfreeze \\)' : 'Freeze (\\)');
    setButtonLabel(this.railFreezeBtn, this.frozen ? 'Run' : 'Frz');
  }

  private syncOverlayButton() {
    syncActive(this.overlayBtn, this.overlayEnabled);
    syncActive(this.railOverlayBtn, this.overlayEnabled);
    if (this.overlayEnabled) {
      this.overlayCanvas.style.display = '';
      this.legend.style.display = '';
    } else {
      this.overlayCanvas.style.display = 'none';
      this.legend.style.display = 'none';
    }
  }

  private syncModeButtons(sim: Sim) {
    const current = modeKey(sim);
    for (const [key, btn] of this.modeButtons) syncActive(btn, key === current);
  }

  private syncSprintControls(sim: Sim) {
    const active = sim.mode === 'sprint';
    this.sprintUiKey = `${sim.level.id}|${modeKey(sim)}`;
    for (const btn of this.zealButtons) btn.disabled = !active;
    const targets = sim.level.sprint;
    const clockEnabled = active && Boolean(targets);
    for (const btn of this.clockButtons) {
      btn.disabled = !clockEnabled;
      const key = btn.dataset.clock as ClockKey | undefined;
      if (key && targets) btn.title = clockTitle(key, targets);
    }
    this.sprintBlock.classList.toggle('is-disabled', !active);
  }

  private warpTo(x: number) {
    this.taint();
    const sim = this.opts.getSim();
    sim.teleportGary(x);
    this.opts.getRenderer().snapCameraToSim();
  }

  private warpBookmark(dir: -1 | 1) {
    const sim = this.opts.getSim();
    const bookmarks = this.bookmarks.length ? this.bookmarks : buildLevelBookmarks(sim.level);
    const target = stepBookmark(bookmarks, sim.gary.x, dir);
    this.warpTo(target.x);
    this.status(`Warped: ${target.label}`);
  }

  private teleportToCustomX() {
    const x = Number(this.customXInput.value);
    if (!Number.isFinite(x)) {
      this.status('Enter a numeric X first');
      return;
    }
    this.warpTo(x);
    this.status(`Teleported to x = ${Math.round(x)}`);
  }

  private toggleInvincible() {
    this.invincible = !this.invincible;
    this.taint();
    this.opts.getSim().debug.invincible = this.invincible;
    this.syncCheatPills();
    this.status(this.invincible ? 'Invincible ON' : 'Invincible OFF');
  }

  private toggleInfiniteFaith() {
    this.infiniteFaith = !this.infiniteFaith;
    this.taint();
    this.opts.getSim().debug.infiniteFaith = this.infiniteFaith;
    this.syncCheatPills();
    this.status(this.infiniteFaith ? 'Infinite Faith ON' : 'Infinite Faith OFF');
  }

  private toggleIgnoreLures() {
    this.ignoreLures = !this.ignoreLures;
    this.taint();
    this.opts.getSim().debug.ignoreLures = this.ignoreLures;
    this.syncCheatPills();
    this.status(this.ignoreLures ? 'Ignore Lures ON' : 'Ignore Lures OFF');
  }

  private toggleOverlay() {
    this.overlayEnabled = !this.overlayEnabled;
    this.taint();
    this.syncOverlayButton();
    this.status(this.overlayEnabled ? 'Physics overlay ON' : 'Physics overlay OFF');
  }

  private setTimeScale(scale: TimeScale) {
    if (scale === this.timeScale) return;
    this.taint();
    this.timeScale = scale;
    this.opts.setTimeScale(scale);
    this.syncTimeControls();
    this.status(`Time scale ${scale}×`);
  }

  private adjustTimeScale(direction: -1 | 1) {
    const idx = TIME_SCALES.indexOf(this.timeScale);
    const next = TIME_SCALES[Math.max(0, Math.min(TIME_SCALES.length - 1, idx + direction))];
    if (next !== undefined) this.setTimeScale(next);
  }

  private toggleFreeze() {
    this.taint();
    this.frozen = !this.frozen;
    this.opts.setFrozen(this.frozen);
    this.syncTimeControls();
    this.status(this.frozen ? 'Simulation frozen' : 'Simulation running');
  }

  private stepTick() {
    this.taint();
    this.opts.stepOneTick();
    this.status('Stepped 1 tick');
  }

  private spawnBoulder() {
    this.taint();
    this.opts.getSim().debugSpawnBoulder();
    this.status('Spawned rolling boulder');
  }

  private electrifyPillar() {
    this.taint();
    const ok = this.opts.getSim().debugElectrifyNearestPillar();
    this.status(ok ? 'Pillar electrified' : 'No pillar available');
  }

  private triggerMiracle() {
    this.taint();
    this.opts.getSim().debugTriggerMiracle();
    this.status('Miracle triggered');
  }

  private instantWin() {
    this.taint();
    this.opts.getSim().debugForceWin();
    this.opts.getRenderer().snapCameraToSim();
    this.status('Instant summit win');
  }

  private dropFeather() {
    this.taint();
    const sim = this.opts.getSim();
    const x = sim.gary.x;
    const y = sim.terrain.heightAt(x) - GARY.radius - 4 - 260;
    sim.teleportGary(x, y);
    this.opts.getRenderer().snapCameraToSim();
    this.status('Dropped Gary from +260 px');
  }

  private killSelected() {
    const kind = (this.killSelect.value || 'splat') as DeathKind;
    this.taint();
    this.opts.getSim().debugKill(DEATH_KINDS.includes(kind) ? kind : 'splat');
    this.status(`Killed as ${kind}`);
  }

  private setZeal(value: number) {
    const sim = this.opts.getSim();
    if (sim.mode !== 'sprint') return;
    this.taint();
    const zeal = Math.max(0, Math.min(1, value));
    sim.gary.zeal = zeal;
    sim.peakZeal = Math.max(sim.peakZeal, zeal);
    this.status(`Zeal set to ${Math.round(zeal * 100)}%`);
  }

  private cycleZeal() {
    const sim = this.opts.getSim();
    if (sim.mode !== 'sprint') return;
    const next = sim.zeal < 0.25 ? 0.5 : sim.zeal < 0.75 ? 1 : 0;
    this.setZeal(next);
  }

  private setClock(key: ClockKey) {
    const sim = this.opts.getSim();
    const targets = sim.level.sprint;
    if (sim.mode !== 'sprint' || !targets) return;
    this.taint();
    let ms = 0;
    switch (key) {
      case 'zero':
        ms = 0;
        break;
      case 'deity':
        ms = targets.deitySeconds * 1000;
        break;
      case 'gold':
        ms = targets.goldSeconds * 1000;
        break;
      case 'silver':
        ms = targets.silverSeconds * 1000;
        break;
      case 'bronze':
        ms = targets.bronzeSeconds * 1000;
        break;
      case 'dusk':
        ms = (targets.bronzeSeconds + 20) * 1000;
        break;
    }
    sim.debugSetClock(ms);
    this.status(`Clock set to ${formatSeconds(ms)}`);
  }

  private openTune() {
    this.taint();
    this.setDrawerOpen(false);
    this.opts.openTune();
    this.status('Opened tuning panel');
  }

  private clearRecords() {
    this.taint();
    this.opts.clearRecords();
    this.status('Records cleared');
  }

  private copySnapshot() {
    this.taint();
    const sim = this.opts.getSim();
    const snapshot = buildDebugSnapshot(sim);
    const text = JSON.stringify(snapshot, null, 2);
    let clip: Clipboard | undefined;
    try {
      clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    } catch {
      clip = undefined;
    }
    if (clip?.writeText) {
      void clip.writeText(text).then(
        () => this.status('Snapshot copied to clipboard'),
        () => this.status('Clipboard unavailable'),
      );
    } else {
      this.status('Clipboard unavailable');
    }
  }

  // ------------------------------------------------------------------ input

  private handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.opts.isKeybindCapturing()) return;
    if (isTypingTarget(event.target)) return;

    const key = event.key ?? '';
    const lower = key.length === 1 ? key.toLowerCase() : key;
    const code = event.code ?? '';

    if (key === 'F2' || code === 'F2' || key === '`' || code === 'Backquote') {
      event.preventDefault();
      this.toggleDrawer();
      return;
    }
    if (lower === 'v') {
      event.preventDefault();
      this.toggleOverlay();
      return;
    }
    if (this.opts.canDrawOverlay && !this.opts.canDrawOverlay()) return;
    if (code === 'Backslash' || key === '\\' || key === '|') {
      event.preventDefault();
      if (event.shiftKey || key === '|') this.stepTick();
      else this.toggleFreeze();
      return;
    }

    const action = (() => {
      switch (lower) {
        case '[':
          return () => this.warpBookmark(-1);
        case ']':
          return () => this.warpBookmark(1);
        case '-':
          return () => this.adjustTimeScale(-1);
        case '=':
        case '+':
          return () => this.adjustTimeScale(1);
        case '.':
          return this.frozen ? () => this.stepTick() : undefined;
        case 'g':
          return () => this.toggleInvincible();
        case 'i':
          return () => this.toggleInfiniteFaith();
        case 'h':
          return () => this.toggleIgnoreLures();
        case 'z':
          return () => this.cycleZeal();
        case 'b':
          return () => this.spawnBoulder();
        case 'e':
          return () => this.electrifyPillar();
        case 'l':
          return () => this.dropFeather();
        case 't':
          return () => this.triggerMiracle();
        case 'k':
          return () => this.killSelected();
        case '0':
          return () => this.instantWin();
        case 'v':
          return () => this.toggleOverlay();
        default:
          return undefined;
      }
    })();
    if (!action) return;
    event.preventDefault();
    action();
  }

  private handleCanvasPointerDown(event: PointerEvent) {
    if (!event.altKey) return;
    if (event.button !== undefined && event.button !== 0) return;
    if (this.opts.canDrawOverlay && !this.opts.canDrawOverlay()) return;
    event.preventDefault();
    event.stopPropagation();
    const renderer = this.opts.getRenderer();
    const world = renderer.screenToWorld(event.clientX, event.clientY);
    this.warpTo(world.x);
    this.status(`Teleported to x = ${Math.round(world.x)}`);
  }

  // ------------------------------------------------------------------ telemetry

  private updateTelemetry(sim: Sim) {
    this.setChip(this.chipFrozen, 'FROZEN', this.frozen);
    this.setChip(this.chipScale, `${this.timeScale}×`, this.timeScale !== 1);
    this.setChip(this.chipInv, 'INVINCIBLE', sim.debug.invincible);
    this.setChip(this.chipInf, '∞ FAITH', sim.debug.infiniteFaith);
    this.setChip(this.chipGhost, 'NO LURES', sim.debug.ignoreLures);

    const g = sim.gary;
    const v = g.body.velocity;
    const parts = [
      `x: ${Math.round(g.x)} y: ${Math.round(g.y)} alt: ${Math.round(sim.altitude)}m`,
      `v: (${v.x.toFixed(1)}, ${v.y.toFixed(1)}) imp: ${g.impactSinceLastTick().toFixed(1)}`,
      `state: ${g.state} target: ${g.target?.kind ?? '—'}`,
    ];
    if (sim.mode === 'sprint') parts.push(`zeal: ${Math.round(sim.zeal * 100)}%`);
    if (sim.terrain.isIceAt(g.x)) parts.push('ice');
    if (g.inWater) parts.push('water');
    if (sim.wind.phase !== 'calm') {
      parts.push(`wind: ${sim.wind.phase}${sim.wind.sheltered ? ' (sheltered)' : ''}`);
    }
    parts.push(`seed: ${sim.seed}`);
    const line = parts.join('  ·  ');
    if (line !== this.telemetryText) {
      this.telemetryText = line;
      this.telemetryData.textContent = line;
    }
  }

  private setChip(chipEl: HTMLElement, text: string, on: boolean) {
    if (chipEl.textContent !== text) chipEl.textContent = text;
    if (chipEl.classList.contains('on') !== on) chipEl.classList.toggle('on', on);
  }

  // ------------------------------------------------------------------ overlay

  private drawOverlay(sim: Sim) {
    const ctx = this.overlayCtx;
    if (!ctx) return;
    const container = this.opts.container;
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const pixelW = Math.round(cssW * dpr);
    const pixelH = Math.round(cssH * dpr);
    if (this.overlayCanvas.width !== pixelW || this.overlayCanvas.height !== pixelH) {
      this.overlayCanvas.width = pixelW;
      this.overlayCanvas.height = pixelH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const renderer = this.opts.getRenderer();
    const project = (x: number, y: number) => {
      const p = renderer.worldToScreen(x, y);
      return { x: p.x - rect.left, y: p.y - rect.top };
    };

    const outline = (body: Matter.Body, color: string, dashed = false) => {
      const verts = body.vertices;
      if (!verts?.length) return;
      ctx.beginPath();
      for (let i = 0; i < verts.length; i++) {
        const p = project(verts[i].x, verts[i].y);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.setLineDash(dashed ? [3, 3] : []);
      ctx.strokeStyle = 'rgba(21, 25, 48, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.7;
      ctx.stroke();
    };

    const circle = (wx: number, wy: number, wr: number, color: string, dash: number[] = [4, 4], width = 1.25) => {
      if (!(wr > 0)) return;
      const c = project(wx, wy);
      const edge = project(wx + wr, wy);
      const r = Math.hypot(edge.x - c.x, edge.y - c.y);
      if (!(r > 0.5)) return;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    };

    const segment = (pts: { x: number; y: number }[], color: string, dash: number[] = [], width = 1.5) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    };

    const pillTag = (text: string, x: number, y: number, color: string, align: 'left' | 'center' = 'left') => {
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const padX = 5;
      const h = 16;
      const w = ctx.measureText(text).width + padX * 2;
      const bx = align === 'center' ? x - w / 2 : x;
      const by = y - h + 3;
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(21, 25, 48, 0.84)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, w, h, 4);
      else ctx.rect(bx, by, w, h);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + padX, y - 1);
    };

    const label = (text: string, wx: number, wy: number, color: string) => {
      const p = project(wx, wy);
      pillTag(text, p.x + 6, p.y - 6, color, 'left');
    };

    // Zone bands: ice (cyan) and wind (violet with phase + arrow).
    const bracket = (x1: number, x2: number, color: string, text: string, fillAlpha: number) => {
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      if (right - left < 4) return;
      const y = 76;
      ctx.fillStyle = color;
      ctx.globalAlpha = fillAlpha;
      ctx.fillRect(left, y, right - left, 8);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(left, y + 8);
      ctx.lineTo(left, y);
      ctx.lineTo(right, y);
      ctx.lineTo(right, y + 8);
      ctx.strokeStyle = 'rgba(21, 25, 48, 0.65)';
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      pillTag(text, (left + right) / 2, y - 4, color, 'center');
    };

    for (const zone of sim.level.iceZones ?? []) {
      const a = project(zone.x1, sim.terrain.heightAt(zone.x1));
      const b = project(zone.x2, sim.terrain.heightAt(zone.x2));
      bracket(a.x, b.x, '#56e6ff', 'ICE', 0.08);
    }
    for (const zone of sim.level.windZones ?? []) {
      const dir = zone.dir ?? sim.wind.dir;
      const a = project(zone.x1, sim.terrain.heightAt(zone.x1));
      const b = project(zone.x2, sim.terrain.heightAt(zone.x2));
      const arrow = dir > 0 ? '→' : '←';
      const phase = sim.wind.phase === 'calm' ? 'calm' : sim.wind.phase;
      const shelter = sim.wind.sheltered ? ' · SHELTER' : '';
      bracket(a.x, b.x, '#c39cff', `WIND ${phase} ${arrow}${shelter}`, 0.06);
    }

    // Matter.js dynamic bodies + ragdoll parts.
    const ragdollBodies = new Set<Matter.Body>(sim.ragdoll?.bodies ?? []);
    for (const body of Matter.Composite.allBodies(sim.world)) {
      if (body.isStatic) continue;
      let color = '#a6ff8f';
      if (body === sim.gary.body || body.label === 'gary') color = '#7ef9ff';
      else if (ragdollBodies.has(body)) color = '#ff7a7a';
      else if (body.label === 'bear') color = HAZARD_COLORS.bear;
      else if (body.label === 'goat') color = HAZARD_COLORS.goat;
      else if (body.label === 'boulder' || body.label === 'godBoulder') color = HAZARD_COLORS.boulder;
      else if (body.label === 'souvenir') color = 'rgba(255,255,255,0.35)';
      outline(body, color);
    }

    // Earth pillars + electrified zap radius.
    for (const pillar of sim.powers.pillars) {
      const electrified = pillar.electrifiedUntil !== undefined && sim.now < pillar.electrifiedUntil;
      const color = electrified ? '#22e6ff' : pillar.phase === 'rise' ? '#ffd84a' : '#d7d9e8';
      outline(pillar.body, color, pillar.phase === 'windup' || pillar.phase === 'sink');
      if (electrified) {
        circle(pillar.x, pillar.baseY - pillar.h / 2, SYNERGY.pillarZapRadius, '#22e6ff', [2, 5], 1.5);
        label('ZAP', pillar.x, pillar.baseY - pillar.h, '#22e6ff');
      }
    }

    // Alpine windbreak range behind pillars inside wind zones.
    for (const zone of sim.level.windZones ?? []) {
      const dir = zone.dir ?? -1;
      for (const pillar of sim.powers.pillars) {
        if (pillar.phase === 'windup' || pillar.h <= 0) continue;
        if (pillar.x < zone.x1 || pillar.x > zone.x2) continue;
        const y = pillar.baseY - pillar.h / 2;
        const a = project(pillar.x, y);
        const b = project(pillar.x + dir * WIND.windbreakRange, y);
        segment([a, b], '#c39cff', [2, 5], 1.1);
      }
    }

    // Hazard lure radii and special ranges.
    for (const hazard of sim.hazards) {
      if (hazard.removed) continue;
      const color = HAZARD_COLORS[hazard.kind] ?? '#ffffff';
      const lp = hazard.lurePoint();
      ctx.globalAlpha = hazard.passed ? 0.2 : 0.5;
      circle(lp.x, lp.y, hazard.lureRadius, color, [5, 5], 1.1);
      ctx.globalAlpha = 1;

      if (hazard instanceof Bear) {
        circle(hazard.x, hazard.body.position.y, BEAR.shockRadius, '#ffb25c', [2, 4], 1.1);
      } else if (hazard instanceof Goat) {
        circle(hazard.x, hazard.body.position.y, GOAT.shockRadius, '#d6a4ff', [2, 4], 1.1);
      } else if (hazard instanceof Beehive) {
        const groundY = sim.terrain.heightAt(hazard.def.x);
        circle(hazard.def.x, groundY, SYNERGY.hiveSabotageRadius, '#ffd84a', [3, 5], 1.2);
        label('SABOTAGE', hazard.def.x, groundY, '#ffd84a');
      } else if (hazard instanceof Pond) {
        const def = hazard.def;
        const range = SYNERGY.splashChainRange;
        const y = def.surfaceY;
        const l = project(def.x1 - range, y);
        const r = project(def.x2 + range, y);
        segment([l, r], '#6fe4ff', [3, 5], 1.2);
        segment([{ x: l.x, y: l.y - 5 }, { x: l.x, y: l.y + 5 }], '#6fe4ff', [], 1.2);
        segment([{ x: r.x, y: r.y - 5 }, { x: r.x, y: r.y + 5 }], '#6fe4ff', [], 1.2);
        label('SPLASH', (def.x1 + def.x2) / 2, y, '#6fe4ff');
      }
    }

    // Gary's velocity arrow, danger windows and impact warning.
    const g = sim.gary;
    const center = project(g.x, g.y);
    const ringEdge = project(g.x + GARY.radius, g.y);
    const garyR = Math.hypot(ringEdge.x - center.x, ringEdge.y - center.y);
    if (sim.now < g.ignoreImpactUntil || sim.now < g.featherReadyUntil) {
      ctx.beginPath();
      ctx.arc(center.x, center.y, garyR + 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#7dff8a';
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.stroke();
      if (sim.now < g.featherReadyUntil) label('FEATHER', g.x, g.y - GARY.radius, '#7dff8a');
    }
    const v = g.body.velocity;
    if (Math.hypot(v.x, v.y) > 0.05) {
      const tip = project(g.x + v.x * 14, g.y + v.y * 14);
      segment([center, tip], '#7ef9ff', [], 2);
      const angle = Math.atan2(tip.y - center.y, tip.x - center.x);
      const head = 6;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x - Math.cos(angle - 0.5) * head, tip.y - Math.sin(angle - 0.5) * head);
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x - Math.cos(angle + 0.5) * head, tip.y - Math.sin(angle + 0.5) * head);
      ctx.strokeStyle = '#7ef9ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.stroke();
    }
    const impact = g.impactSinceLastTick();
    if (impact > GARY.lethalImpact * 0.7) {
      pillTag(`! IMP ${impact.toFixed(1)}`, center.x + 14, center.y - 22, '#ff6b6b', 'left');
    }
    ctx.setLineDash([]);
  }
}

// ------------------------------------------------------------------ helpers

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}

function button(parent: HTMLElement, cls: string, text: string, title?: string): HTMLButtonElement {
  const b = el('button', cls, parent);
  b.type = 'button';
  b.textContent = text;
  if (title) b.title = title;
  return b;
}

function addIcon(parent: HTMLElement, name: string): HTMLElement {
  const icon = el('span', 'debug-icon', parent);
  icon.dataset.icon = name;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function iconButton(
  parent: HTMLElement,
  cls: string,
  icon: string,
  text: string,
  title?: string,
): HTMLButtonElement {
  const b = button(parent, cls, '', title);
  addIcon(b, icon);
  el('span', 'debug-btn-label', b).textContent = text;
  return b;
}

function setButtonLabel(btn: HTMLElement, text: string) {
  for (let i = 0; i < btn.children.length; i++) {
    const child = btn.children[i];
    if (child.classList.contains('debug-btn-label')) {
      child.textContent = text;
      return;
    }
  }
  btn.textContent = text;
}

function railButton(parent: HTMLElement, icon: string, label: string, title: string): HTMLButtonElement {
  const b = button(parent, 'debug-rail-btn', '', title);
  addIcon(b, icon);
  el('span', 'debug-btn-label', b).textContent = label;
  return b;
}

function chip(parent: HTMLElement): HTMLElement {
  return el('span', 'debug-chip', parent);
}

function syncActive(btn: HTMLElement, on: boolean) {
  if (btn.classList.contains('is-active') !== on) btn.classList.toggle('is-active', on);
  const pressed = String(on);
  if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
}

function modeKey(sim: Sim): 'casual' | 'sprint-official' | 'sprint-practice' {
  if (sim.mode !== 'sprint') return 'casual';
  return sim.modifiers.ironGary ? 'sprint-official' : 'sprint-practice';
}

function clockTitle(key: ClockKey, targets: { deitySeconds: number; goldSeconds: number; silverSeconds: number; bronzeSeconds: number }): string {
  switch (key) {
    case 'zero':
      return 'Jump to 0:00.00';
    case 'deity':
      return `Deity threshold · ${targets.deitySeconds}s`;
    case 'gold':
      return `Gold threshold · ${targets.goldSeconds}s`;
    case 'silver':
      return `Silver threshold · ${targets.silverSeconds}s`;
    case 'bronze':
      return `Bronze threshold · ${targets.bronzeSeconds}s`;
    case 'dusk':
      return `Full dusk · ${targets.bronzeSeconds + 20}s`;
  }
}

function formatSeconds(ms: number) {
  return `${(ms / 1000).toFixed(2)}s`;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as {
    tagName?: string;
    isContentEditable?: boolean;
    matches?: (selector: string) => boolean;
  };
  if (node.isContentEditable) return true;
  const tag = node.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) return true;
  if (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement) return true;
  if (typeof node.matches === 'function') {
    try {
      if (node.matches('input, textarea, select, [contenteditable="true"]')) return true;
    } catch {
      // Ignore selector errors from unusual fake/browser nodes.
    }
  }
  return false;
}

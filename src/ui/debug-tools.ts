// Collapsible developer/debug suite (loaded lazily via ?debug or in DEV with ` / F2).
// Never participates in production bundles unless explicitly requested, and every action taints the run so
// practice/test climbs can never overwrite Casual or Sprint PBs/Medals.

import { GARY } from '../sim/config';
import type { DeathKind } from '../sim/gary';
import type { Sim } from '../sim/sim';
import { DebugBookmarksView } from './debug/bookmarks-view';
import { button, el, iconButton, railButton, setButtonLabel, syncActive } from './debug/dom-helpers';
import { handleDebugKeyDown } from './debug/hotkeys';
import { buildDebugPanels, type DebugPanelRefs, type DebugShelfId } from './debug/panels';
import { DebugPhysicsOverlay } from './debug/physics-overlay';
import {
  buildDebugSnapshot,
  clockTitle,
  copyDebugSnapshot,
  DEATH_KINDS,
  formatSeconds,
  modeKey,
  TIME_SCALES,
  type ClockKey,
  type DebugSnapshot,
  type DebugToolsOptions,
  type TimeScale,
} from './debug/snapshot';
import { DebugTelemetryBar } from './debug/telemetry';
import './debug-tools.css';

export {
  buildDebugSnapshot,
  DEATH_KINDS,
  TIME_SCALES,
  type DebugSnapshot,
  type DebugToolsOptions,
  type TimeScale,
};

/** The debug drawer, telemetry bar and 2D physics/radii overlay. */
export class DebugTools {
  private readonly opts: DebugToolsOptions;
  private readonly drawer: HTMLElement;
  private readonly shelf: HTMLElement;
  private readonly shelfTitle: HTMLElement;
  private readonly panels: DebugPanelRefs;
  private readonly bookmarksView: DebugBookmarksView;
  private readonly telemetryBar: DebugTelemetryBar;
  private readonly railShelfBtns = new Map<DebugShelfId, HTMLButtonElement>();
  private readonly railFreezeBtn: HTMLButtonElement;
  private readonly railInvBtn: HTMLButtonElement;
  private readonly railOverlayBtn: HTMLButtonElement;
  private readonly tab: HTMLButtonElement;
  private readonly taintBadge: HTMLElement;
  private readonly overlay: DebugPhysicsOverlay;
  private readonly statusEl: HTMLElement;

  private invincible: boolean;
  private infiniteFaith: boolean;
  private ignoreLures: boolean;
  private overlayEnabled = false;
  private timeScale: TimeScale;
  private frozen: boolean;
  private drawerOpen = true;
  private activeShelf: DebugShelfId | null = 'warp';
  private taintedFlag = false;
  private sprintUiKey = '';

  private readonly onKeyDown: (event: KeyboardEvent) => void;
  private readonly onCanvasPointerDown: (event: PointerEvent) => void;
  private unsubscribeStory?: () => void;
  private unsubscribeCareer?: () => void;

  constructor(opts: DebugToolsOptions) {
    this.opts = opts;
    const initialSim = opts.getSim();
    this.invincible = initialSim.debug.invincible;
    this.infiniteFaith = initialSim.debug.infiniteFaith;
    this.ignoreLures = initialSim.debug.ignoreLures;
    this.timeScale = opts.getTimeScale();
    this.frozen = opts.isFrozen();

    const { container } = opts;
    this.overlay = new DebugPhysicsOverlay(container);
    this.telemetryBar = new DebugTelemetryBar(container);

    // --- Option C: Slim Vertical Icon Rail + Focused Popover Shelf ---
    this.drawer = el('aside', 'debug-drawer', container);
    this.drawer.setAttribute('aria-label', 'Sky console debug tools');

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
    this.panels = buildDebugPanels({
      drawer: this.drawer,
      shelfBody,
      getSim: opts.getSim,
      getRenderer: opts.getRenderer,
      career: opts.career,
      storyDirector: opts.storyDirector,
      previewStory: opts.previewStory,
      previewPromotion: opts.previewPromotion,
      taint: () => this.taint(),
      status: (text) => this.status(text),
      selectLevel: opts.selectLevel,
      selectMode: opts.selectMode,
      onWarpBookmark: (dir) => this.warpBookmark(dir),
      onTeleportCustomX: () => this.teleportToCustomX(),
      onSetZeal: (value) => this.setZeal(value),
      onSetClock: (key) => this.setClock(key),
      onSetTimeScale: (scale) => this.setTimeScale(scale),
      onToggleFreeze: () => this.toggleFreeze(),
      onStepTick: () => this.stepTick(),
      onToggleInvincible: () => this.toggleInvincible(),
      onToggleInfiniteFaith: () => this.toggleInfiniteFaith(),
      onToggleIgnoreLures: () => this.toggleIgnoreLures(),
      onToggleOverlay: () => this.toggleOverlay(),
      onDropFeather: () => this.dropFeather(),
      onSpawnBoulder: () => this.spawnBoulder(),
      onElectrifyPillar: () => this.electrifyPillar(),
      onTriggerMiracle: () => this.triggerMiracle(),
      onInstantWin: () => this.instantWin(),
      onKillSelected: () => this.killSelected(),
      onOpenTune: () => this.openTune(),
      onCopySnapshot: () => this.copySnapshot(),
      onClearRecords: () => this.clearRecords(),
    });
    this.unsubscribeStory = this.panels.unsubscribeStory;
    this.unsubscribeCareer = this.panels.unsubscribeCareer;
    this.bookmarksView = new DebugBookmarksView(
      {
        bookmarkList: this.panels.bookmarkList,
        trailFill: this.panels.trailFill,
        trailGary: this.panels.trailGary,
        trailTicks: this.panels.trailTicks,
      },
      (x) => this.warpTo(x),
    );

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

    this.tab = iconButton(container, 'debug-tab', 'sun', 'SKY', 'Open Sky Console (` or F2)');
    this.tab.addEventListener('click', () => this.setDrawerOpen(true));

    this.onKeyDown = (event) =>
      handleDebugKeyDown(event, {
        isKeybindCapturing: () => this.opts.isKeybindCapturing(),
        canDrawOverlay: this.opts.canDrawOverlay,
        isFrozen: () => this.frozen,
        toggleDrawer: () => this.toggleDrawer(),
        toggleOverlay: () => this.toggleOverlay(),
        toggleFreeze: () => this.toggleFreeze(),
        stepTick: () => this.stepTick(),
        warpBookmark: (dir) => this.warpBookmark(dir),
        adjustTimeScale: (dir) => this.adjustTimeScale(dir),
        toggleInvincible: () => this.toggleInvincible(),
        toggleInfiniteFaith: () => this.toggleInfiniteFaith(),
        toggleIgnoreLures: () => this.toggleIgnoreLures(),
        cycleZeal: () => this.cycleZeal(),
        spawnBoulder: () => this.spawnBoulder(),
        electrifyPillar: () => this.electrifyPillar(),
        dropFeather: () => this.dropFeather(),
        triggerMiracle: () => this.triggerMiracle(),
        killSelected: () => this.killSelected(),
        instantWin: () => this.instantWin(),
      });
    this.onCanvasPointerDown = (event) => this.handleCanvasPointerDown(event);
    window.addEventListener('keydown', this.onKeyDown);
    opts.getRenderer().canvas.addEventListener('pointerdown', this.onCanvasPointerDown, true);

    this.bookmarksView.rebuild(initialSim);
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
    this.unsubscribeCareer?.();
    this.unsubscribeCareer = undefined;
    window.removeEventListener('keydown', this.onKeyDown);
    this.opts.getRenderer().canvas.removeEventListener('pointerdown', this.onCanvasPointerDown, true);
    this.drawer.remove();
    this.tab.remove();
    this.telemetryBar.destroy();
    this.overlay.destroy();
    this.opts.container.classList.remove('debug-drawer-open', 'debug-shelf-open');
  }

  /** Called every animation frame by main.ts: updates telemetry/overlay without DOM churn. */
  frame() {
    const sim = this.opts.getSim();
    if (sim.level.id !== this.bookmarksView.levelId) {
      this.bookmarksView.rebuild(sim);
      this.syncLevelSelect();
    }
    if (this.sprintUiKey !== `${sim.level.id}|${modeKey(sim)}`) {
      this.syncModeButtons(sim);
      this.syncSprintControls(sim);
    }
    this.syncCheatPills();
    this.telemetryBar.update(sim, this.frozen, this.timeScale);
    if (this.drawerOpen) this.bookmarksView.syncHere(sim);
    const canDraw = this.opts.canDrawOverlay ? this.opts.canDrawOverlay() : true;
    const showOverlay = this.overlayEnabled && canDraw;
    this.overlay.setVisible(showOverlay);
    this.telemetryBar.setLegendVisible(showOverlay);
    if (showOverlay) this.overlay.draw(sim, this.opts.getRenderer());
  }

  private taint() {
    this.taintedFlag = true;
    this.taintBadge.classList.add('is-on');
    this.opts.taint();
  }

  private status(text: string) {
    this.statusEl.textContent = text;
  }

  private setActiveShelf(shelf: DebugShelfId | null) {
    this.activeShelf = shelf;
    const titles: Record<DebugShelfId, string> = {
      warp: 'Warp & Map',
      test: 'Test & Career',
      story: 'Story & Promo',
      tools: 'Tools & Keys',
    };
    this.shelf.hidden = shelf === null;
    if (shelf) this.shelfTitle.textContent = titles[shelf];
    for (const [key, pane] of this.panels.shelfPanes) pane.hidden = key !== shelf;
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

  private syncLevelSelect() {
    const sim = this.opts.getSim();
    if (this.panels.levelSelect.value !== sim.level.id) this.panels.levelSelect.value = sim.level.id;
  }

  private syncCheatPills() {
    syncActive(this.panels.invBtn, this.invincible);
    syncActive(this.panels.infBtn, this.infiniteFaith);
    syncActive(this.panels.lureBtn, this.ignoreLures);
    syncActive(this.panels.overlayBtn, this.overlayEnabled);
    syncActive(this.railInvBtn, this.invincible);
    syncActive(this.railOverlayBtn, this.overlayEnabled);
  }

  private syncTimeControls() {
    for (const [scale, btn] of this.panels.scaleButtons) syncActive(btn, scale === this.timeScale);
    syncActive(this.panels.freezeBtn, this.frozen);
    syncActive(this.railFreezeBtn, this.frozen);
    setButtonLabel(this.panels.freezeBtn, this.frozen ? 'Frozen (unfreeze \\)' : 'Freeze (\\)');
    setButtonLabel(this.railFreezeBtn, this.frozen ? 'Run' : 'Frz');
  }

  private syncOverlayButton() {
    syncActive(this.panels.overlayBtn, this.overlayEnabled);
    syncActive(this.railOverlayBtn, this.overlayEnabled);
    this.overlay.setVisible(this.overlayEnabled);
    this.telemetryBar.setLegendVisible(this.overlayEnabled);
  }

  private syncModeButtons(sim: Sim) {
    const current = modeKey(sim);
    for (const [key, btn] of this.panels.modeButtons) syncActive(btn, key === current);
  }

  private syncSprintControls(sim: Sim) {
    const active = sim.mode === 'sprint';
    this.sprintUiKey = `${sim.level.id}|${modeKey(sim)}`;
    for (const btn of this.panels.zealButtons) btn.disabled = !active;
    const targets = sim.level.sprint;
    const clockEnabled = active && Boolean(targets);
    for (const btn of this.panels.clockButtons) {
      btn.disabled = !clockEnabled;
      const key = btn.dataset.clock as ClockKey | undefined;
      if (key && targets) btn.title = clockTitle(key, targets);
    }
    this.panels.sprintBlock.classList.toggle('is-disabled', !active);
  }

  private warpTo(x: number) {
    this.taint();
    this.opts.getSim().teleportGary(x);
    this.opts.getRenderer().snapCameraToSim();
  }

  private warpBookmark(dir: -1 | 1) {
    const target = this.bookmarksView.step(this.opts.getSim(), dir);
    this.warpTo(target.x);
    this.status(`Warped: ${target.label}`);
  }

  private teleportToCustomX() {
    const x = Number(this.panels.customXInput.value);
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
    this.status(this.opts.getSim().debugElectrifyNearestPillar() ? 'Pillar electrified' : 'No pillar available');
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
    sim.teleportGary(x, sim.terrain.heightAt(x) - GARY.radius - 4 - 260);
    this.opts.getRenderer().snapCameraToSim();
    this.status('Dropped Gary from +260 px');
  }

  private killSelected() {
    const kind = (this.panels.killSelect.value || 'splat') as DeathKind;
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
    this.setZeal(sim.zeal < 0.25 ? 0.5 : sim.zeal < 0.75 ? 1 : 0);
  }

  private setClock(key: ClockKey) {
    const sim = this.opts.getSim();
    const targets = sim.level.sprint;
    if (sim.mode !== 'sprint' || !targets) return;
    this.taint();
    const msByKey: Record<ClockKey, number> = {
      zero: 0,
      deity: targets.deitySeconds * 1000,
      gold: targets.goldSeconds * 1000,
      silver: targets.silverSeconds * 1000,
      bronze: targets.bronzeSeconds * 1000,
      dusk: (targets.bronzeSeconds + 20) * 1000,
    };
    const ms = msByKey[key];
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
    copyDebugSnapshot(this.opts.getSim(), (text) => this.status(text));
  }

  private handleCanvasPointerDown(event: PointerEvent) {
    if (!event.altKey) return;
    if (event.button !== undefined && event.button !== 0) return;
    if (this.opts.canDrawOverlay && !this.opts.canDrawOverlay()) return;
    event.preventDefault();
    event.stopPropagation();
    const world = this.opts.getRenderer().screenToWorld(event.clientX, event.clientY);
    this.warpTo(world.x);
    this.status(`Teleported to x = ${Math.round(world.x)}`);
  }
}

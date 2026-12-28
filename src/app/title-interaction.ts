import type { GameAudio } from '../audio/game-audio';
import type { Renderer } from '../render/renderer';
import type { RunCallback, TitleVisitMemory } from '../render/title-antics';
import { TitleScene } from '../render/title-scene';
import type {
  BoulderSkinId,
  ChronoSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  ShrineMonumentId,
  TetherSkinId,
} from '../sim/citations';
import type { CareerStore } from '../ui/career-store';
import { TitleQuipPicker } from '../ui/title-quips';
import type { PowerSkinSubtab } from '../ui/wardrobe-view';

export interface TitleControllerDeps {
  container: HTMLElement;
  career: CareerStore;
  audio: GameAudio;
  reducedMotion: () => boolean;
  onRequestRedraw: () => void;
  getRenderer: () => Renderer;
  isOnTitleScreen: () => boolean;
  isStoryBusy: () => boolean;
}

interface TitleDragState {
  kind: 'cloud' | 'pack' | 'gust';
  pulling: boolean;
  id: number;
  x: number;
  y: number;
}

interface WardrobePreviewState {
  skin: GarySkinId | null;
  fx: PowerFxId | null;
  earth: EarthSkinId | null;
  boulder: BoulderSkinId | null;
  nimbus: NimbusSkinId | null;
  tether: TetherSkinId | null;
  chrono: ChronoSkinId | null;
  shrine: ShrineMonumentId | null;
  prestige: boolean;
  active: boolean;
}

function ndcFromClient(container: HTMLElement, clientX: number, clientY: number) {
  const rect = container.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: 1 - ((clientY - rect.top) / rect.height) * 2,
  };
}

/** Coordinates the title-screen 3D diorama, pointer/drag/quip interactions, and Locker 3D previews. */
export class TitleController {
  readonly titleMemory: TitleVisitMemory = {};

  private title: TitleScene | undefined;
  private titleFrame = -Infinity;
  private deskCareer = '';
  private stillTimer = 0;
  private readonly quipPicker = new TitleQuipPicker();
  private activeQuip: HTMLElement | null = null;
  private quipTimer: number | undefined;
  private titleDrag: TitleDragState | null = null;
  private pauseMenu: HTMLElement | null = null;

  private readonly preview: WardrobePreviewState = {
    skin: null,
    fx: null,
    earth: null,
    boulder: null,
    nimbus: null,
    tether: null,
    chrono: null,
    shrine: null,
    prestige: false,
    active: false,
  };

  constructor(private readonly deps: TitleControllerDeps) {}

  ensureTitle(): TitleScene {
    const { career, audio, reducedMotion } = this.deps;
    const key = career.value.campaignClears.join(',');
    if (this.title && key !== this.deskCareer) this.disposeTitle();
    if (!this.title) {
      this.deskCareer = key;
      const scene = new TitleScene(career.value.campaignClears, (cue) => audio.menu.play(cue), this.titleMemory);
      const p = this.preview;
      const outfit = p.skin ?? career.equippedSkin;
      scene.setSkin(outfit, false, outfit === career.equippedSkin ? career.collection?.color : undefined);
      scene.previewPowerFx(p.fx ?? career.equippedPowerFx, false);
      scene.previewEarthSkin(p.earth, false);
      scene.previewBoulderSkin(p.boulder, false);
      scene.previewNimbusSkin(p.nimbus, false);
      scene.previewTetherSkin(p.tether, false);
      scene.previewChronoSkin(p.chrono, false);
      scene.previewShrine(p.shrine);
      scene.setPrestigeHighlight(p.prestige);
      scene.setWardrobePreview(p.active);
      scene.setReducedMotion(reducedMotion());
      this.title = scene;
    }
    return this.title;
  }

  disposeTitle(): void {
    window.clearTimeout(this.stillTimer);
    this.title?.dispose();
    this.title = undefined;
    this.titleFrame = -Infinity;
  }

  disposeIfLoaded(): void {
    if (this.title) this.disposeTitle();
    this.titleFrame = -Infinity;
  }

  invalidateFrame(): void {
    this.titleFrame = -Infinity;
  }

  setRunCallback(cb: RunCallback | undefined): void {
    if (cb) this.titleMemory.runCallback = cb;
  }

  clearRunCallback(): void {
    delete this.titleMemory.runCallback;
  }

  clearTitleQuip(): void {
    if (this.quipTimer !== undefined) {
      window.clearTimeout(this.quipTimer);
      this.quipTimer = undefined;
    }
    this.activeQuip?.remove();
    this.activeQuip = null;
  }

  showTitleQuip(line: string, screenX: number, screenY: number): void {
    this.clearTitleQuip();
    const bubble = document.createElement('div');
    bubble.className = 'title-quip';
    bubble.textContent = line;
    // Keep the tail anchor inset so the pill and its tail never clip off-edge.
    const x = Math.min(82, Math.max(18, screenX * 100));
    const y = Math.min(90, Math.max(16, screenY * 100));
    bubble.style.left = `${x}%`;
    bubble.style.top = `${y}%`;
    this.deps.container.appendChild(bubble);
    this.activeQuip = bubble;
    this.quipTimer = window.setTimeout(() => {
      if (this.activeQuip === bubble) {
        bubble.remove();
        this.activeQuip = null;
        this.quipTimer = undefined;
      }
    }, 1400);
  }

  cancelTitleDrag(): void {
    const drag = this.titleDrag;
    this.titleDrag = null;
    this.title?.releaseCloud();
    this.title?.releasePack(true);
    if (drag && this.pauseMenu?.hasPointerCapture(drag.id)) {
      this.pauseMenu.releasePointerCapture(drag.id);
    }
  }

  titleLikeMenu(): boolean {
    const menu = this.pauseMenu;
    return menu?.dataset.view === 'title' || Boolean(menu?.classList.contains('is-title-wardrobe'));
  }

  titleIsActive(): boolean {
    return (
      this.deps.isOnTitleScreen() &&
      this.titleLikeMenu() &&
      !this.deps.isStoryBusy() &&
      !document.querySelector('dialog[open]')
    );
  }

  syncReducedMotion(rm: boolean): void {
    if (rm) this.title?.resetPointer(true);
    this.title?.setReducedMotion(rm);
  }

  syncCareerCosmetics(state: { equippedSkin: GarySkinId; equippedPowerFx: PowerFxId }): void {
    if (!this.preview.active) {
      this.title?.setSkin(state.equippedSkin, false, this.deps.career.collection?.color);
      this.title?.previewPowerFx(state.equippedPowerFx, false);
    }
  }

  /** Pause menu hook callbacks owned by the title diorama and Locker 3D preview stage. */
  pauseHooks() {
    const { career, reducedMotion, onRequestRedraw: redraw } = this.deps;
    const p = this.preview;
    return {
      onArrival: (ids: readonly string[]) => {
        if (!reducedMotion()) this.ensureTitle().desk?.welcome(ids);
        redraw();
      },
      onSouvenir: (index: number, activate: boolean) => {
        const scene = this.ensureTitle();
        if (activate) {
          scene.antics.wake();
          window.clearTimeout(this.stillTimer);
          if (reducedMotion()) {
            this.stillTimer = window.setTimeout(() => {
              scene.desk?.resetToy();
              redraw();
            }, 2850);
          }
        }
        scene.desk?.inspect(index, activate);
        redraw();
      },
      onOutfit: (poor: boolean) => {
        if (!reducedMotion() && p.active) this.ensureTitle().antics.outfit(poor);
      },
      onShowcase: (yaw: number, tint: string) => {
        this.ensureTitle().setShowcase(yaw, tint);
        redraw();
      },
      onPreviewSkin: (skinId: GarySkinId, active: boolean) => {
        p.active = active;
        p.skin = active ? skinId : null;
        this.title?.setWardrobePreview(active);
        this.title?.setSkin(skinId, false, skinId === career.equippedSkin ? career.collection?.color : undefined);
        redraw();
      },
      onPreviewPowerFx: (fxId: PowerFxId, fireDemo: boolean, active: boolean) => {
        p.fx = active ? fxId : null;
        this.title?.previewPowerFx(fxId, fireDemo && active);
        redraw();
      },
      onPreviewEarthSkin: (skinId: EarthSkinId | null, triggerAnim: boolean, active: boolean) => {
        p.earth = active ? skinId : null;
        this.title?.previewEarthSkin(active ? skinId : null, triggerAnim && active);
        redraw();
      },
      onPreviewBoulderSkin: (skinId: BoulderSkinId | null, triggerAnim: boolean, active: boolean) => {
        p.boulder = active ? skinId : null;
        this.title?.previewBoulderSkin(active ? skinId : null, triggerAnim && active);
        redraw();
      },
      onPreviewNimbusSkin: (skinId: NimbusSkinId | null, triggerAnim: boolean, active: boolean) => {
        p.nimbus = active ? skinId : null;
        this.title?.previewNimbusSkin(active ? skinId : null, triggerAnim && active);
        redraw();
      },
      onPreviewTetherSkin: (skinId: TetherSkinId | null, triggerAnim: boolean, active: boolean) => {
        p.tether = active ? skinId : null;
        this.title?.previewTetherSkin(active ? skinId : null, triggerAnim && active);
        redraw();
      },
      onPreviewChronoSkin: (skinId: ChronoSkinId | null, triggerAnim: boolean, active: boolean) => {
        p.chrono = active ? skinId : null;
        this.title?.previewChronoSkin(active ? skinId : null, triggerAnim && active);
        redraw();
      },
      onPreviewShrine: (shrineId: ShrineMonumentId | null, active: boolean) => {
        p.shrine = active ? shrineId : null;
        this.title?.previewShrine(active ? shrineId : null);
        redraw();
      },
      onCelebrateLocker: (kind: 'equip' | 'buy') => {
        const anchor = this.ensureTitle().celebrateLocker(kind);
        this.showTitleQuip(this.quipPicker.nextLocker(), anchor.screenX, anchor.screenY);
        redraw();
      },
      onPoseGary: () => {
        const anchor = this.ensureTitle().poseGary();
        this.showTitleQuip(this.quipPicker.next('gary'), anchor.screenX, anchor.screenY);
        redraw();
      },
      onTestPowerFx: (fxId: PowerFxId) => {
        this.ensureTitle().previewPowerFx(fxId, true);
        redraw();
      },
      onTestPowerSkin: (
        subtab: Exclude<PowerSkinSubtab, 'gust'>,
        skinId: EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId,
      ) => {
        const t = this.ensureTitle();
        if (subtab === 'earth') t.previewEarthSkin(skinId as EarthSkinId, true);
        else if (subtab === 'boulder') t.previewBoulderSkin(skinId as BoulderSkinId, true);
        else if (subtab === 'nimbus') t.previewNimbusSkin(skinId as NimbusSkinId, true);
        else if (subtab === 'chrono') t.previewChronoSkin(skinId as ChronoSkinId, true);
        else t.testTetherSkin(skinId as TetherSkinId);
        redraw();
      },
      onPrestigeHighlight: (active: boolean) => {
        p.prestige = active;
        this.title?.setPrestigeHighlight(active);
        redraw();
      },
    };
  }

  /** Bind title-menu observer and pointer/drag/blur listeners once Pause has mounted `.pause-menu`. */
  attachMenu(pauseMenu: HTMLElement | null): void {
    this.pauseMenu = pauseMenu;
    const { container, audio, reducedMotion, onRequestRedraw } = this.deps;

    if (pauseMenu) {
      let wasOnTitle = this.titleLikeMenu();
      const syncTitleMenu = () => {
        const onTitle = this.titleLikeMenu();
        if (pauseMenu.dataset.view !== 'title') {
          this.title?.desk?.settle();
          this.title?.desk?.resetToy();
        }
        const leftTitle = wasOnTitle && !onTitle;
        wasOnTitle = onTitle;
        // Let touch drags blow gusts across the title backdrop without scrolling or pull-to-refresh.
        pauseMenu.style.touchAction = onTitle ? 'none' : '';
        if (!onTitle) {
          this.cancelTitleDrag();
          this.title?.antics.switchMenu();
          this.clearTitleQuip();
        }
        if (leftTitle) {
          // Hide the cursor sparkle and aim pose instead of leaving them frozen behind the menu.
          this.title?.resetPointer(true);
          onRequestRedraw();
        }
      };
      syncTitleMenu();
      new MutationObserver(syncTitleMenu).observe(pauseMenu, {
        attributes: true,
        attributeFilter: ['data-view', 'class'],
      });
    }

    const wakeTitle = () => {
      if (this.titleIsActive()) this.title?.antics.wake();
    };
    container.addEventListener('pointerdown', wakeTitle, true);
    pauseMenu?.addEventListener('click', () => this.title?.desk?.settle(), true);
    container.addEventListener('pointermove', wakeTitle);
    container.addEventListener('focusin', wakeTitle);
    window.addEventListener('keydown', wakeTitle);

    container.addEventListener('pointermove', (event) => {
      const drag = this.titleDrag;
      if (drag?.kind === 'cloud' && drag.id === event.pointerId) {
        const point = ndcFromClient(container, event.clientX, event.clientY);
        if (point) this.title?.moveCloud(point.x, point.y);
        return;
      }
      if (drag?.kind === 'pack' && drag.id === event.pointerId) {
        if (!this.titleIsActive() || reducedMotion()) {
          this.cancelTitleDrag();
          return;
        }
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (drag.pulling || Math.hypot(dx, dy) >= 14) {
          if (!drag.pulling) {
            drag.pulling = true;
            pauseMenu?.setPointerCapture(event.pointerId);
            this.clearTitleQuip();
            this.title?.resetPointer();
          }
          const from = ndcFromClient(container, drag.x, drag.y);
          const to = ndcFromClient(container, event.clientX, event.clientY);
          if (from && to) this.title?.pullPack(to.x - from.x, to.y - from.y);
          return;
        }
      }
      if (event.pointerType !== 'mouse' || !this.titleIsActive() || reducedMotion()) return;
      if (event.target !== pauseMenu) {
        this.title?.resetPointer();
        return;
      }
      const ndc = ndcFromClient(container, event.clientX, event.clientY);
      if (ndc) this.ensureTitle().setPointer(ndc.x, ndc.y);
    });
    container.addEventListener('pointerleave', () => this.title?.resetPointer());

    pauseMenu?.addEventListener('pointerdown', (event) => {
      if (
        event.target !== pauseMenu ||
        !this.titleIsActive() ||
        !event.isPrimary ||
        event.button !== 0 ||
        this.titleDrag
      ) {
        return;
      }
      const point = ndcFromClient(container, event.clientX, event.clientY);
      if (!point) return;
      const scene = this.ensureTitle();
      const kind = scene.canGrabPack(point.x, point.y)
        ? 'pack'
        : scene.beginCloudDrag(point.x, point.y)
          ? 'cloud'
          : 'gust';
      if (kind === 'cloud') pauseMenu.setPointerCapture(event.pointerId);
      this.titleDrag = { kind, pulling: false, id: event.pointerId, x: event.clientX, y: event.clientY };
    });

    pauseMenu?.addEventListener('pointerup', (event) => {
      const drag = this.titleDrag;
      if (!drag || drag.id !== event.pointerId) return;
      this.titleDrag = null;
      if (drag.kind === 'cloud') {
        const point = ndcFromClient(container, event.clientX, event.clientY);
        if (point) this.title?.moveCloud(point.x, point.y);
        this.title?.releaseCloud();
        return;
      }
      if (drag.pulling) {
        this.title?.releasePack();
        return;
      }
      if (
        !this.titleIsActive() ||
        event.target !== pauseMenu ||
        document.elementFromPoint(event.clientX, event.clientY) !== pauseMenu
      ) {
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      const dist = Math.hypot(dx, dy);
      const startNdc = ndcFromClient(container, drag.x, drag.y);
      if (!startNdc) return;
      if (dist < 14) {
        const endNdc = ndcFromClient(container, event.clientX, event.clientY) ?? startNdc;
        const logo = pauseMenu.querySelector('.title-logo')?.getBoundingClientRect();
        if (
          logo &&
          pauseMenu.dataset.view === 'title' &&
          !reducedMotion() &&
          event.clientX >= logo.left &&
          event.clientX <= logo.right &&
          event.clientY >= logo.top &&
          event.clientY <= logo.bottom
        ) {
          this.ensureTitle().antics.logo();
          audio.menu.play('paper');
          return;
        }
        const hit = this.ensureTitle().poke(endNdc.x, endNdc.y);
        if (!hit) return;
        if (!hit.quiet && !this.activeQuip) {
          audio.menu.play('paper');
          this.showTitleQuip(this.quipPicker.next(hit.target, hit.garyReaction), hit.screenX, hit.screenY);
        }
        return;
      }
      if (reducedMotion()) return;
      const dirX = dx / dist;
      const dirY = -dy / dist;
      const strength = Math.min(1, dist / 220);
      const anchor = this.ensureTitle().gust(startNdc.x, startNdc.y, dirX, dirY, strength);
      if (strength > 0.6 && !this.activeQuip) {
        audio.menu.play('paper');
        this.showTitleQuip(this.quipPicker.nextGust(), anchor.screenX, anchor.screenY);
      }
    });

    const cancelCapturedDrag = (event: PointerEvent) => {
      if (event.pointerId === this.titleDrag?.id) this.cancelTitleDrag();
    };
    pauseMenu?.addEventListener('pointercancel', cancelCapturedDrag);
    pauseMenu?.addEventListener('lostpointercapture', cancelCapturedDrag);
    window.addEventListener('pointerup', cancelCapturedDrag);
    window.addEventListener('blur', () => this.cancelTitleDrag());
  }

  renderTitle(t: number): void {
    const { getRenderer, reducedMotion, career } = this.deps;
    const renderer = getRenderer();
    if (renderer.isContextLost) return;
    const view = this.pauseMenu?.dataset.view;
    const covered = view === 'levels' || view === 'challenges' || view === 'settings' || view === 'community';
    if (covered && Number.isFinite(this.titleFrame)) {
      // Keep the frozen title frame behind dimmed modals (redrawing once on resize) without burning 30 fps.
      return;
    }
    const elapsed = t - this.titleFrame;
    const reduced = reducedMotion();
    if (
      document.hidden ||
      (reduced && Number.isFinite(this.titleFrame)) ||
      (Number.isFinite(this.titleFrame) && elapsed < 33)
    ) {
      return;
    }
    const scene = this.ensureTitle();
    const seconds = Number.isFinite(this.titleFrame) ? elapsed / 1000 : 0;
    const active = this.titleIsActive();
    if (!active && (this.titleDrag || scene.antics.trick || scene.antics.story || scene.antics.callback)) {
      this.cancelTitleDrag();
      scene.antics.switchMenu();
      scene.resetPointer(true);
      this.clearTitleQuip();
    }
    const dt = Math.min(0.1, seconds);
    scene.render(renderer.renderer, dt, active ? dt : 0, active);
    for (const id of scene.antics.discoveries) {
      if (career.recordIncident(id)) scene.antics.line = 'marmot suit unlocked!!';
    }
    scene.antics.discoveries.clear();
    const quip = scene.takeQuip();
    if (quip && active) this.showTitleQuip(quip.line, quip.screenX, quip.screenY);
    renderer.recordFrame();
    this.titleFrame = t;
  }
}

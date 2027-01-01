import type { GameAudio } from '../audio/game-audio';
import type { Renderer } from '../render/renderer';
import type { RunCallback, TitleVisitMemory } from '../render/title-antics';
import type { TitleScene } from '../render/title-scene';
import type {
  BoulderSkinId,
  ChronoSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  TetherSkinId,
} from '../sim/citations';
import {
  COSMETIC_SLOTS,
  type CosmeticIdBySlot,
  type CosmeticPreviewPayload,
  type CosmeticSlot,
} from '../sim/cosmetic-slots';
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

let titleSceneModule: Promise<typeof import('../render/title-scene')> | undefined;
function loadTitleScene() {
  if (!titleSceneModule) {
    titleSceneModule = import('../render/title-scene').catch((err) => {
      titleSceneModule = undefined;
      throw err;
    });
  }
  return titleSceneModule;
}

function ndcFromRect(rect: DOMRect | null, clientX: number, clientY: number) {
  if (!rect || !rect.width || !rect.height) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: 1 - ((clientY - rect.top) / rect.height) * 2,
  };
}

/** Coordinates the title-screen 3D diorama, pointer/drag/quip interactions, and Locker 3D previews. */
export class TitleController {
  readonly titleMemory: TitleVisitMemory = {};

  private title: TitleScene | undefined;
  private titleCtor: (new (...args: ConstructorParameters<typeof TitleScene>) => TitleScene) | undefined;
  private loadingTitle = false;
  private wantTitle = false;
  private pendingArrival: readonly string[] | undefined;
  private pendingSouvenir: { index: number; activate: boolean } | undefined;
  private pendingOutfit: boolean | undefined;
  private pendingShowcase: { yaw: number; tint: string } | undefined;
  private pendingCelebrate: 'equip' | 'buy' | undefined;
  private pendingPose = false;
  private pendingTestPowerFx: PowerFxId | undefined;
  private pendingTestPowerSkin:
    | {
        subtab: Exclude<PowerSkinSubtab, 'gust'>;
        skinId: EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId;
      }
    | undefined;
  private containerRect: DOMRect | null = null;
  private titleFrame = -Infinity;
  private deskCareer = '';
  private stillTimer = 0;
  private readonly quipPicker = new TitleQuipPicker();
  private activeQuip: HTMLElement | null = null;
  private quipTimer: number | undefined;
  private titleDrag: TitleDragState | null = null;
  private pauseMenu: HTMLElement | null = null;

  private readonly preview: Partial<CosmeticIdBySlot> = {};
  private previewActive = false;
  private previewPrestige = false;

  constructor(private readonly deps: TitleControllerDeps) {}

  private setPreviewState(preview: CosmeticPreviewPayload & { active: boolean }): void {
    const slots = this.preview as Partial<Record<CosmeticSlot, string>>;
    if (preview.active && preview.id !== null) slots[preview.slot] = preview.id;
    else delete slots[preview.slot];
  }

  private restorePreview(scene: TitleScene): void {
    const { career } = this.deps;
    const outfit = this.preview.gary ?? career.equippedSkin;
    scene.previewCosmetic({
      slot: 'gary',
      id: outfit,
      active: true,
      pennant: outfit === career.equippedSkin ? career.collection?.color : undefined,
    });
    scene.previewCosmetic({ slot: 'gust', id: this.preview.gust ?? career.equippedPowerFx, active: true });
    for (const slot of COSMETIC_SLOTS) {
      if (slot === 'gary' || slot === 'gust') continue;
      scene.previewCosmetic({
        slot,
        id: this.preview[slot] ?? null,
        active: true,
      } as CosmeticPreviewPayload);
    }
  }

  private ndcFromClient(clientX: number, clientY: number) {
    if (!this.containerRect) this.containerRect = this.deps.container.getBoundingClientRect();
    return ndcFromRect(this.containerRect, clientX, clientY);
  }

  private invalidateContainerRect(): void {
    this.containerRect = null;
  }

  private flushPending(scene: TitleScene): void {
    const { reducedMotion, onRequestRedraw: redraw } = this.deps;
    if (this.pendingArrival) {
      const ids = this.pendingArrival;
      this.pendingArrival = undefined;
      if (!reducedMotion()) scene.desk?.welcome(ids);
    }
    if (this.pendingSouvenir) {
      const { index, activate } = this.pendingSouvenir;
      this.pendingSouvenir = undefined;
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
    }
    if (this.pendingOutfit !== undefined) {
      const poor = this.pendingOutfit;
      this.pendingOutfit = undefined;
      if (!reducedMotion() && this.previewActive) scene.antics.outfit(poor);
    }
    if (this.pendingShowcase) {
      const { yaw, tint } = this.pendingShowcase;
      this.pendingShowcase = undefined;
      scene.setShowcase(yaw, tint);
    }
    if (this.pendingCelebrate) {
      const kind = this.pendingCelebrate;
      this.pendingCelebrate = undefined;
      const anchor = scene.celebrateLocker(kind);
      this.showTitleQuip(this.quipPicker.nextLocker(), anchor.screenX, anchor.screenY);
    }
    if (this.pendingPose) {
      this.pendingPose = false;
      const anchor = scene.poseGary();
      this.showTitleQuip(this.quipPicker.next('gary'), anchor.screenX, anchor.screenY);
    }
    if (this.pendingTestPowerFx) {
      const fxId = this.pendingTestPowerFx;
      this.pendingTestPowerFx = undefined;
      scene.previewCosmetic({ slot: 'gust', id: fxId, active: true, triggerAnim: true });
    }
    if (this.pendingTestPowerSkin) {
      const { subtab, skinId } = this.pendingTestPowerSkin;
      this.pendingTestPowerSkin = undefined;
      scene.previewCosmetic({
        slot: subtab,
        id: skinId,
        active: true,
        triggerAnim: true,
      } as CosmeticPreviewPayload & { active: boolean; triggerAnim: boolean });
    }
  }

  ensureTitle(): TitleScene | undefined {
    const { career, audio, reducedMotion, onRequestRedraw: redraw } = this.deps;
    const key = career.value.campaignClears.join(',');
    if (this.title && key !== this.deskCareer) this.disposeTitle();
    this.wantTitle = true;
    if (this.title) return this.title;
    if (!this.titleCtor) {
      if (!this.loadingTitle) {
        this.loadingTitle = true;
        loadTitleScene()
          .then((mod) => {
            this.loadingTitle = false;
            this.titleCtor = mod.TitleScene;
            if (!this.wantTitle) return;
            const scene = this.ensureTitle();
            if (scene) this.flushPending(scene);
            redraw();
          })
          .catch(() => {
            this.loadingTitle = false;
          });
      }
      return undefined;
    }
    this.deskCareer = key;
    const scene = new this.titleCtor(career.value.campaignClears, (cue) => audio.menu.play(cue), this.titleMemory);
    this.restorePreview(scene);
    scene.setPrestigeHighlight(this.previewPrestige);
    scene.setWardrobePreview(this.previewActive);
    scene.setReducedMotion(reducedMotion());
    this.title = scene;
    return scene;
  }

  disposeTitle(): void {
    window.clearTimeout(this.stillTimer);
    this.wantTitle = false;
    this.pendingArrival = undefined;
    this.pendingSouvenir = undefined;
    this.pendingOutfit = undefined;
    this.pendingShowcase = undefined;
    this.pendingCelebrate = undefined;
    this.pendingPose = false;
    this.pendingTestPowerFx = undefined;
    this.pendingTestPowerSkin = undefined;
    this.title?.dispose();
    this.title = undefined;
    this.titleFrame = -Infinity;
  }

  disposeIfLoaded(): void {
    if (this.title) this.disposeTitle();
    else this.wantTitle = false;
    this.titleFrame = -Infinity;
  }

  invalidateFrame(): void {
    this.invalidateContainerRect();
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
    if (!this.previewActive) {
      this.title?.previewCosmetic({
        slot: 'gary',
        id: state.equippedSkin,
        active: true,
        pennant: this.deps.career.collection?.color,
      });
      this.title?.previewCosmetic({ slot: 'gust', id: state.equippedPowerFx, active: true });
    }
  }

  /** Pause menu hook callbacks owned by the title diorama and Locker 3D preview stage. */
  pauseHooks() {
    const { career, reducedMotion, onRequestRedraw: redraw } = this.deps;
    return {
      onArrival: (ids: readonly string[]) => {
        if (!reducedMotion()) {
          const scene = this.ensureTitle();
          if (scene) scene.desk?.welcome(ids);
          else this.pendingArrival = ids;
        }
        redraw();
      },
      onSouvenir: (index: number, activate: boolean) => {
        const scene = this.ensureTitle();
        if (!scene) {
          this.pendingSouvenir = { index, activate };
          redraw();
          return;
        }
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
        if (!reducedMotion() && this.previewActive) {
          const scene = this.ensureTitle();
          if (scene) scene.antics.outfit(poor);
          else this.pendingOutfit = poor;
        }
      },
      onShowcase: (yaw: number, tint: string) => {
        const scene = this.ensureTitle();
        if (scene) scene.setShowcase(yaw, tint);
        else this.pendingShowcase = { yaw, tint };
        redraw();
      },
      onPreviewCosmetic: (preview: CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean }) => {
        if (preview.slot === 'gary') {
          this.previewActive = preview.active;
          this.title?.setWardrobePreview(preview.active);
        }
        this.setPreviewState(preview);
        if (preview.slot === 'gary') {
          this.title?.previewCosmetic({
            ...preview,
            pennant: preview.id === career.equippedSkin ? career.collection?.color : undefined,
          });
        } else {
          this.title?.previewCosmetic(preview);
        }
        redraw();
      },
      onCelebrateLocker: (kind: 'equip' | 'buy') => {
        const scene = this.ensureTitle();
        if (scene) {
          const anchor = scene.celebrateLocker(kind);
          this.showTitleQuip(this.quipPicker.nextLocker(), anchor.screenX, anchor.screenY);
        } else {
          this.pendingCelebrate = kind;
        }
        redraw();
      },
      onPoseGary: () => {
        const scene = this.ensureTitle();
        if (scene) {
          const anchor = scene.poseGary();
          this.showTitleQuip(this.quipPicker.next('gary'), anchor.screenX, anchor.screenY);
        } else {
          this.pendingPose = true;
        }
        redraw();
      },
      onTestPowerFx: (fxId: PowerFxId) => {
        const scene = this.ensureTitle();
        if (scene) scene.previewCosmetic({ slot: 'gust', id: fxId, active: true, triggerAnim: true });
        else this.pendingTestPowerFx = fxId;
        redraw();
      },
      onTestPowerSkin: (
        subtab: Exclude<PowerSkinSubtab, 'gust'>,
        skinId: EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId,
      ) => {
        const scene = this.ensureTitle();
        if (scene) {
          scene.previewCosmetic({
            slot: subtab,
            id: skinId,
            active: true,
            triggerAnim: true,
          } as CosmeticPreviewPayload & { active: boolean; triggerAnim: boolean });
        } else {
          this.pendingTestPowerSkin = { subtab, skinId };
        }
        redraw();
      },
      onPrestigeHighlight: (active: boolean) => {
        this.previewPrestige = active;
        this.title?.setPrestigeHighlight(active);
        redraw();
      },
    };
  }

  /** Bind title-menu observer and pointer/drag/blur listeners once Pause has mounted `.pause-menu`. */
  attachMenu(pauseMenu: HTMLElement | null): void {
    this.pauseMenu = pauseMenu;
    const { container, audio, reducedMotion, onRequestRedraw } = this.deps;

    const refreshRect = () => this.invalidateContainerRect();
    window.addEventListener('resize', refreshRect);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(refreshRect).observe(container);
    }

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
        const point = this.ndcFromClient(event.clientX, event.clientY);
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
          const from = this.ndcFromClient(drag.x, drag.y);
          const to = this.ndcFromClient(event.clientX, event.clientY);
          if (from && to) this.title?.pullPack(to.x - from.x, to.y - from.y);
          return;
        }
      }
      if (event.pointerType !== 'mouse' || !this.titleIsActive() || reducedMotion()) return;
      if (event.target !== pauseMenu) {
        this.title?.resetPointer();
        return;
      }
      const ndc = this.ndcFromClient(event.clientX, event.clientY);
      if (ndc) this.ensureTitle()?.setPointer(ndc.x, ndc.y);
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
      const point = this.ndcFromClient(event.clientX, event.clientY);
      if (!point) return;
      const scene = this.ensureTitle();
      if (!scene) return;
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
        const point = this.ndcFromClient(event.clientX, event.clientY);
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
      const startNdc = this.ndcFromClient(drag.x, drag.y);
      if (!startNdc) return;
      if (dist < 14) {
        const endNdc = this.ndcFromClient(event.clientX, event.clientY) ?? startNdc;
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
          this.ensureTitle()?.antics.logo();
          audio.menu.play('paper');
          return;
        }
        const hit = this.ensureTitle()?.poke(endNdc.x, endNdc.y);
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
      const scene = this.ensureTitle();
      if (!scene) return;
      const anchor = scene.gust(startNdc.x, startNdc.y, dirX, dirY, strength);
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
    const covered =
      view === 'levels' ||
      view === 'challenges' ||
      view === 'settings' ||
      view === 'community' ||
      view === 'leaderboard' ||
      view === 'coop' ||
      view === 'archives' ||
      Boolean(document.querySelector('dialog[open]'));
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
    if (!scene) return;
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

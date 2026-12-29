import { ClimbSession } from './app/climb-session';
import type { ClimbSessionCeremony } from './app/climb-session-types';
import { EditorHost } from './app/editor-host';
import { FocusModeController } from './app/focus-mode';
import { TitleController } from './app/title-interaction';
import { GameAudio } from './audio/game-audio';
import { StoryDirector } from './cinematics/director';
import { initHostMessageBridge } from './community/host-bridge';
import type { DocumentLoadRequest } from './editor/ui';
import type { CutsceneCue } from './ending-timeline';
import { preloadAssets } from './render/assets';
import { setScreenShake } from './render/fx';
import { Renderer } from './render/renderer';
import { TICK_MS } from './sim/config';
import type { CustomLevelDoc } from './sim/custom-level';
import { resolveLevelId, type GameMode } from './sim/level';
import { normalizeLoadout, type PowerKind } from './sim/powers';
import type { Modifiers } from './sim/sim';
import { CareerStore } from './ui/career-store';
import type { DebugTools } from './ui/debug-tools';
import './ui/ending-cutscene.css';
import { Hud } from './ui/hud';
import { GamepadController } from './ui/gamepad';
import { HapticsController } from './ui/haptics';
import { Input } from './ui/input';
import {
  LAST_MODE_STORAGE_KEY,
  LAST_SPRINT_OFFICIAL_STORAGE_KEY,
  defaultSelectedMode,
  defaultSprintOfficial,
  parseSavedMode,
  parseSavedSprintOfficial,
} from './ui/level-select';
import { isTypingTarget } from './ui/menu-nav';
import { Pause } from './ui/pause';
import type { CeremonyPreviewPreset, PromotionCeremony } from './ui/promotion-ceremony';
import { buildCeremonyPayload } from './ui/promotion-payload';
import { RestartWipe } from './ui/restart-wipe';
import { formatGamepadButton, formatKeyLabel, SettingsStore } from './ui/settings';
import type { TunePanel } from './ui/tune';

// Dev shortcuts: ?level=<id> picks a mountain; ?at=2400 starts Gary further up; ?tune opens the tuning panel;
// ?debug opens the debug suite (never eligible for records); ?seed=<num> fixes the seed; ?official sets Sprint Iron Gary.
const params = new URLSearchParams(location.search);
const explicitLevelId = params.get('level');
const initialLevelId = resolveLevelId(explicitLevelId);
const modeParam = params.get('mode');
const explicitMode: GameMode | null = modeParam === 'sprint' || modeParam === 'casual' ? modeParam : null;
const explicitSprintOfficial: boolean | null = params.has('official')
  ? params.get('official') !== 'false' && params.get('official') !== '0'
  : null;
const startX = Number(params.get('at')) || undefined;
const tuning = params.has('tune');
const debugRequested = params.has('debug');
const invincibleParam = params.has('invincible');
const infFaithParam = params.has('infFaith');
const requestedSeedRaw = params.get('seed');
const requestedSeed =
  requestedSeedRaw !== null && requestedSeedRaw.trim() !== '' && Number.isFinite(Number(requestedSeedRaw))
    ? Number(requestedSeedRaw)
    : undefined;
const editorRequested = params.has('editor');
const endingRequested = params.has('ending');
const promotionParam = debugRequested ? params.get('promotion') : null;
const VALID_PROMOTION_PRESETS: readonly CeremonyPreviewPreset[] = ['blunder', 'wipeout', 'sizzle', 'mirage', 'audacity', 'multi'];
const promotionPreviewPreset: CeremonyPreviewPreset | null =
  promotionParam && (VALID_PROMOTION_PRESETS as readonly string[]).includes(promotionParam)
    ? (promotionParam as CeremonyPreviewPreset)
    : null;
const customParam = params.get('custom');
const courseParam = params.get('course');
const skipTitleBase =
  params.has('at') || params.has('level') || params.has('mode') ||
  tuning || editorRequested || endingRequested || (debugRequested && !params.has('title'));

const container = document.getElementById('game')!;
const BOOT_FALLBACK_LINE = 'Locating Gary…';
const BOOT_BAR_START = 8;

interface BootScreen {
  root: HTMLElement;
  status: HTMLElement | null;
  fill: HTMLElement | null;
  bar: HTMLElement | null;
}

function adoptBootScreen(): BootScreen {
  let root = document.getElementById('boot-loading');
  if (!root) {
    root = document.createElement('div');
    root.id = 'boot-loading';
    root.textContent = 'Loading…';
    Object.assign(root.style, {
      position: 'absolute', inset: '0', display: 'grid', placeItems: 'center',
      font: '800 24px/1 "Trebuchet MS", system-ui, sans-serif', color: '#fff8e8',
      textShadow: '0 2px 6px rgba(20, 26, 40, 0.55)',
      background: 'linear-gradient(180deg, #58bafa 0%, #fffce1 100%)', zIndex: '50',
    });
    container.appendChild(root);
  }
  return {
    root,
    status: root.querySelector<HTMLElement>('.boot-status'),
    fill: root.querySelector<HTMLElement>('.boot-bar-fill'),
    bar: root.querySelector<HTMLElement>('.boot-bar'),
  };
}

function dismissBootScreen(boot: BootScreen, reduced: boolean) {
  const { root } = boot;
  if (reduced) { root.remove(); return; }
  let removed = false;
  let timer = 0;
  const finish = () => {
    if (removed) return;
    removed = true;
    window.clearTimeout(timer);
    root.remove();
  };
  timer = window.setTimeout(finish, 380);
  root.addEventListener('transitionend', (event) => {
    if (event.target === root && event.propertyName === 'opacity') finish();
  });
  root.classList.add('is-leaving');
}

async function loadFonts(onProgress?: (loaded: number, total: number) => void) {
  const displayFont = new FontFace('Lilita', `url("${import.meta.env.BASE_URL}assets/google-fonts/LilitaOne-Regular.ttf")`, { display: 'swap' });
  const bodyFont = new FontFace('Nunito', `url("${import.meta.env.BASE_URL}assets/heaven/nunito-latin-800-normal.woff2")`, { weight: '800', display: 'swap' });
  document.fonts.add(displayFont);
  document.fonts.add(bodyFont);
  let loaded = 0;
  const track = (font: FontFace) => font.load().catch(() => undefined).finally(() => onProgress?.(++loaded, 2));
  await Promise.all([track(displayFont), track(bodyFont)]);
}

async function boot() {
  const bootScreen = adoptBootScreen();
  if (bootScreen.status) {
    if (!bootScreen.status.textContent?.trim()) bootScreen.status.textContent = BOOT_FALLBACK_LINE;
  } else {
    bootScreen.root.textContent = BOOT_FALLBACK_LINE;
  }
  const setBootBar = (pct: number) => {
    const clamped = Math.max(BOOT_BAR_START, Math.min(100, Math.round(pct)));
    if (bootScreen.fill) bootScreen.fill.style.width = `${clamped}%`;
    bootScreen.bar?.setAttribute('aria-valuenow', String(clamped));
  };
  let assetLoaded = 0, assetTotal = 0, fontLoaded = 0, fontTotal = 2;
  const syncBootProgress = () => {
    if (!assetTotal) return;
    setBootBar(BOOT_BAR_START + ((100 - BOOT_BAR_START) * (assetLoaded + fontLoaded)) / (assetTotal + fontTotal));
  };

  initHostMessageBridge();
  // Tune/debug/custom-level code (and their CSS) is only downloaded when requested.
  const tunePromise = tuning ? import('./ui/tune') : Promise.resolve(undefined);
  const debugPromise = debugRequested ? import('./ui/debug-tools') : Promise.resolve(undefined);
  const customBannerPromise = (customParam || courseParam) ? import('./editor/custom-banner') : Promise.resolve(undefined);
  const bootCoursePromise = courseParam
    ? import('./community/api')
        .then(({ getCommunityService }) => getCommunityService().getCourse(courseParam))
        .then(
          (course) => ({ ok: true as const, course }),
          (err) => ({ ok: false as const, error: err instanceof Error ? err.message : 'Could not load course.' }),
        )
    : Promise.resolve(undefined);
  await Promise.all([
    preloadAssets((loaded, total) => { assetLoaded = loaded; assetTotal = total; syncBootProgress(); }),
    loadFonts((loaded, total) => { fontLoaded = loaded; fontTotal = total; syncBootProgress(); }),
  ]);
  const [tune, debugModule, customBannerMod, bootCourseResult] = await Promise.all([
    tunePromise, debugPromise, customBannerPromise, bootCoursePromise,
  ]);
  tune?.applySavedTuning(); // before the first Sim, so saved sizes apply too

  const editorHost = new EditorHost(container);
  await editorHost.resolveBootCourse({ customParam, courseParam, bootCourseResult });
  const skipTitle = skipTitleBase || Boolean(editorHost.customLevelDef);
  setBootBar(100);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const settings = new SettingsStore(reduce.matches);
  const reducedMotion = () => reduce.matches || settings.value.reducedMotion;
  const restartWipe = new RestartWipe(container, reducedMotion);
  const career = new CareerStore();
  const audio = new GameAudio();
  const previewScore = endingRequested && !editorRequested ? audio.prepareEnding() : undefined;

  let savedModeRaw: string | null = null, savedOfficialRaw: string | null = null;
  try {
    savedModeRaw = localStorage.getItem(LAST_MODE_STORAGE_KEY);
    savedOfficialRaw = localStorage.getItem(LAST_SPRINT_OFFICIAL_STORAGE_KEY);
  } catch { /* Ignore storage errors when storage is unavailable. */ }
  const initialMode = defaultSelectedMode(parseSavedMode(savedModeRaw), explicitMode, career.isSprintUnlocked(initialLevelId));
  const initialSprintOfficial = defaultSprintOfficial(parseSavedSprintOfficial(savedOfficialRaw), explicitSprintOfficial);
  const initialModifiers: Modifiers = initialMode === 'sprint' && initialSprintOfficial ? { ironGary: true } : {};
  const loadoutParam = params.get('loadout');
  const initialLoadout: readonly PowerKind[] | undefined = loadoutParam
    ? normalizeLoadout(loadoutParam.split(',').map((s) => s.trim()) as PowerKind[])
    : undefined;
  const canRecordClean =
    !startX && !tuning && !debugRequested && !invincibleParam && !infFaithParam && requestedSeed === undefined;

  let last = performance.now(), pausedBackdropFresh = false, pausedBackdropViewRev = -1;
  let debugTools: DebugTools | undefined, debugLoading = false, tunePanel: TunePanel | undefined;

  const session = new ClimbSession({
    container, career, audio, settings, restartWipe, reducedMotion,
    editor: editorHost,
    resetClock: () => { last = performance.now(); },
    getDebugTools: () => debugTools,
    canRecordClean, initialLevelId, startX, requestedSeed,
    invincibleParam, infFaithParam, initialMode, initialModifiers, initialLoadout,
    skipTitle, editorRequested,
  });

  const redraw = () => { titleController.invalidateFrame(); pausedBackdropFresh = false; };
  const titleController: TitleController = new TitleController({
    container, career, audio, reducedMotion,
    onRequestRedraw: redraw,
    getRenderer: () => renderer,
    isOnTitleScreen: () => pause.onTitleScreen,
    isStoryBusy: () => storyDirector.isBusy,
  });

  const renderer = new Renderer(container, session.sim, {
    careerFiles: () => ({ totalDeaths: career.value.totalDeaths, totalShrines: career.value.totalShrines }),
    deferWorld: !skipTitle || editorRequested,
    onBirdFlush: (x) => audio.birdFlutter(x),
    onContextLost: () => { input.reset(); titleController.cancelTitleDrag(); },
    onContextRestored: () => {
      last = performance.now();
      pausedBackdropFresh = false;
      if (pause.onTitleScreen) { titleController.disposeTitle(); redraw(); }
    },
  });
  renderer.setGarySkin(
    session.activeClimbSkin,
    session.activeClimbSkin === career.equippedSkin ? career.collection?.color : undefined,
  );
  renderer.applyPowerCosmetics(career.value);

  const hud = new Hud(
    container,
    () => audio.menu.play('stamp'),
    () => session.openRequisitionDesk(),
    () => session.skipAudacityFinale(),
  );
  const storyDirector = new StoryDirector(container, {
    player: {
      canvas: renderer.canvas,
      onMusic: (offset) => audio.playEndingCutsceneMusic(offset),
      onStopMusic: () => audio.stopEndingCutsceneMusic(),
      onCue: (event) => audio.playCutsceneCue(event.cue as CutsceneCue),
    },
    getFilmMode: () => settings.value.filmMode,
    getHandledFilms: () => career.story.handledFilms,
    onFilmHandled: (filmId, skipped) => {
      if (session.canRecordStory()) {
        career.markFilmHandled(filmId);
        if (filmId === '006B' && skipped) career.markFilmHandled('006C');
        if (filmId === '001A') career.markFilmHandled('001B');
      }
    },
    setCutsceneActive: (active) => pause.setCutsceneActive(active),
    suspendGameplay: () => { hud.setCinemascope(false); input.paused = true; input.reset(session.sim); },
    resumeGameplay: () => {
      last = performance.now();
      input.paused = pause.paused || restartWipe.covering || session.isRequisitionOpen;
    },
  });

  let ceremonyInstance: PromotionCeremony | null = null;
  let ceremonyLoading: Promise<PromotionCeremony> | null = null;
  let ceremonyPending = false;
  let ceremonyEpoch = 0;
  const loadPromotionCeremony = (): Promise<PromotionCeremony> => {
    if (ceremonyInstance) return Promise.resolve(ceremonyInstance);
    if (!ceremonyLoading) {
      ceremonyLoading = import('./ui/promotion-ceremony')
        .then(({ PromotionCeremony: Ctor }) => {
          ceremonyInstance = new Ctor(container, {
            isReducedMotion: reducedMotion,
            isScreenShakeEnabled: () => settings.value.screenShake,
            isTouch: () => matchMedia('(pointer: coarse)').matches,
            getSettings: () => settings.value,
            onAudioCue: (cue) => audio.playPromotionCue(cue),
            onDuckMusic: (active) => audio.duckForPromotion(active),
            onCancelAudio: () => audio.cancelPromotionAudio(),
          });
          return ceremonyInstance;
        })
        .catch((err) => {
          ceremonyLoading = null;
          throw err;
        });
    }
    return ceremonyLoading;
  };
  const promotionCeremony: ClimbSessionCeremony = {
    get isOpen() { return ceremonyInstance?.isOpen ?? ceremonyPending; },
    destroy() {
      ceremonyEpoch++;
      ceremonyPending = false;
      ceremonyInstance?.destroy();
    },
    play(promotions, onComplete, opts) {
      if (ceremonyInstance) return ceremonyInstance.play(promotions, onComplete, opts);
      if (ceremonyPending || !buildCeremonyPayload(promotions, opts)) return false;
      ceremonyPending = true;
      const epoch = ceremonyEpoch;
      void loadPromotionCeremony().then(
        (instance) => {
          if (epoch !== ceremonyEpoch) return;
          ceremonyPending = false;
          if (!instance.play(promotions, onComplete, opts)) onComplete();
        },
        () => {
          if (epoch !== ceremonyEpoch) return;
          ceremonyPending = false;
          onComplete();
        },
      );
      return true;
    },
  };

  const input = new Input(renderer, () => session.sim, () => {
    if (editorHost.isEditing) return;
    if (editorHost.isPlaytesting) { editorHost.restartPlaytest(); return; }
    if (pause.canRestart) session.triggerRestart({ cue: 'paper' });
  });
  input.shouldBlockInput = (event) =>
    (event instanceof PointerEvent
      ? storyDirector.inputGuard.shouldBlockPointer(event)
      : storyDirector.inputGuard.shouldBlockKey(event)) ||
    session.isRequisitionOpen ||
    renderer.isContextLost;
  input.reset(session.sim);
  if (tune) tunePanel = new tune.TunePanel(container, () => session.restart());

  const haptics = new HapticsController();
  haptics.setMobileAllowed(matchMedia('(pointer: coarse)').matches);
  let gamepad: GamepadController | undefined;

  const pause: Pause = new Pause(container, () => session.sim, settings, {
    onCue: (cue) => audio.menu.play(cue),
    onChange: (paused, audioMode) => {
      if (editorHost.isEditing) { input.paused = true; return; }
      input.paused =
        paused ||
        restartWipe.covering ||
        storyDirector.isBusy ||
        session.isRequisitionOpen ||
        promotionCeremony.isOpen;
      if (paused) {
        input.reset(); // drop a half-finished gust drag
        gamepad?.reset();
        haptics.stop();
      }
      audio.setMode(audioMode);
    },
    tuning,
    onRestart: () => {
      if (editorHost.isPlaytesting) { pause.resume(true); editorHost.restartPlaytest(); return; }
      session.triggerRestart({ cue: 'start' });
    },
    onSwitchOfficial: () => session.onSwitchOfficial(),
    onNextLevel: (nextId) => session.setLevel(nextId),
    onArchives: () => session.openArchives(redraw),
    onReplayEnding: () => session.playEndingCutscene({ isReplay: true }),
    onOpenEditor: () => editorHost.openFromPause(),
    onPlayCommunityCourse: (course) => editorHost.startCommunityCourse(course),
    onRemixCommunityCourse: (course) => { void editorHost.remixCommunityCourse(course); },
    onPrepareLevel: (...args) => session.onPrepareLevel(...args),
    onDeploy: (...args) => session.onDeploy(...args),
    onCoopInput: (config) => {
      input.setCoopInput(config);
      gamepad?.setCoopInput(config);
      hud.setCoopInput(config);
      pause.setCoopInput(config);
    },
    onStartAuditorRound2: () => session.startAuditorRound2(),
    canRecordStory: () => session.canRecordStory(),
    onTitle: () => session.onTitle(),
    onCaptureGamepad: (cb) => gamepad?.setCaptureCallback(cb),
    ...titleController.pauseHooks(),
  }, !skipTitle, explicitLevelId, career, explicitMode, explicitSprintOfficial);

  career.reconcile(pause.getAllBests(), pause.getAllSprintBests());
  session.attach({
    renderer, hud, input, pause, storyDirector, promotionCeremony, title: titleController,
    onSimEvents: (events) => haptics.onSimEvents(events),
  });
  session.registerStoryChapters();
  editorHost.attach({
    renderer, audio, pause, input, hud, restartWipe,
    clearTitle: () => { titleController.clearTitleQuip(); titleController.disposeTitle(); },
    onBeforeOpenEditor: () => session.prepareForEditor(),
    onPlaytestPreviewSim: (previewSim) => session.setPreviewSim(previewSim),
    onStartPlaytest: (opts) => session.startEditorPlaytest(opts),
    onStopPlaytest: (previewSim) => session.stopEditorPlaytest(previewSim),
    onStartCommunityClimb: ({ doc, levelDef }) => session.startCommunityClimb({ doc, levelDef }),
  });
  titleController.attachMenu(container.querySelector<HTMLElement>('.pause-menu'));

  career.subscribe((state) => {
    session.syncCareerSkinChange(state);
    renderer.applyPowerCosmetics(state);
    titleController.syncCareerCosmetics(state);
  });
  audio.setMode(pause.audioMode);

  async function openTunePanel() {
    if (tunePanel) { tunePanel.toggle(); return; }
    const mod = await import('./ui/tune');
    tunePanel = new mod.TunePanel(container, () => session.restart());
  }

  function mountDebugTools(mod: typeof import('./ui/debug-tools')): DebugTools {
    storyDirector.registry.registerLazy(
      { id: 'DEV', title: 'Production showcase', duration: 194 },
      async () => (await import('./cinematics/showcase')).productionShowcase(renderer.renderer),
    );
    return (debugTools = new mod.DebugTools({
      container,
      getRenderer: () => renderer,
      isKeybindCapturing: () => pause.capturingKeybind,
      canDrawOverlay: () => !pause.onTitleScreen && !pause.isLoading,
      openTune: () => { void openTunePanel(); },
      clearRecords: () => pause.clearRecords(),
      career,
      storyDirector,
      ...session.debugHooks(() => editorHost.markVerifyTainted()),
    }));
  }

  if (debugModule) mountDebugTools(debugModule);
  if (import.meta.env.DEV) {
    window.addEventListener('keydown', (event) => {
      if (debugTools || debugLoading) return;
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== '`' && event.key !== 'F2' && event.code !== 'Backquote') return;
      if (isTypingTarget(event.target) || pause.capturingKeybind) return;
      event.preventDefault();
      debugLoading = true;
      void import('./ui/debug-tools')
        .then((mod) => { if (!debugTools) mountDebugTools(mod); else debugTools.openDrawer(); })
        .finally(() => { debugLoading = false; });
    });
  }

  function syncDisplayAndHud() {
    const s = settings.value;
    const rm = reducedMotion();
    container.classList.toggle('reduced-motion', rm);
    container.classList.toggle('reduce-flashes', s.reduceFlashes);
    container.classList.toggle('high-contrast', s.highContrast);
    container.classList.toggle('colorblind-safe', s.colorblindSafe);
    container.classList.toggle('large-text', s.largeText);
    renderer.applyDisplaySettings({
      graphicsQuality: s.graphicsQuality, cartoonSplats: s.cartoonSplats, dangerLines: s.dangerLines,
      aimReticle: s.aimReticle, performanceOverlay: s.performanceOverlay, reducedMotion: rm,
      reduceFlashes: s.reduceFlashes, highContrast: s.highContrast, colorblindSafe: s.colorblindSafe,
    });
    const usingPad = Boolean(gamepad?.isActive);
    const gustLabel = usingPad
      ? (s.gamepadScheme === 'trigger' ? 'RT' : s.gamepadScheme === 'southpaw' ? 'LS' : 'RS')
      : 'Drag';
    const earthLabel = usingPad
      ? formatGamepadButton(s.gamepadBindings.spot1)
      : formatKeyLabel(s.keybinds.earth);
    const boulderLabel = usingPad
      ? formatGamepadButton(s.gamepadBindings.spot2)
      : (s.keybinds.boulder === 'f' && !Object.values(s.keybinds).includes(' ')
        ? 'Space'
        : formatKeyLabel(s.keybinds.boulder));
    hud.applySettings({
      hudControls: s.hudControls, reducedMotion: rm,
      gustLabel, earthLabel, boulderLabel, swapMousePowers: s.swapMousePowers,
      keybinds: s.keybinds, gamepadScheme: s.gamepadScheme, gamepadBindings: s.gamepadBindings,
      soundCaptions: s.soundCaptions, reduceFlashes: s.reduceFlashes,
      highContrast: s.highContrast, colorblindSafe: s.colorblindSafe, largeText: s.largeText,
    });
    titleController.syncReducedMotion(rm);
  }

  let rafId: number | null = null;
  let sleepPadTimer: number | undefined;
  function scheduleFrame() {
    if (rafId !== null || focusMode.isActive) return;
    rafId = requestAnimationFrame(frame);
  }

  const focusMode = new FocusModeController({
    container,
    canEnter: () =>
      storyDirector.currentOwner !== 'film' &&
      !pause.isLoading &&
      !promotionCeremony.isOpen &&
      !restartWipe.covering,
    onEnter: () => {
      pause.pauseForFocus();
      audio.sharedContext.setSleepHold(true);
      haptics.stop();
      gamepad?.reset();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      // Low-frequency wake check so a gamepad press wakes Focus Mode too.
      window.clearInterval(sleepPadTimer);
      sleepPadTimer = window.setInterval(() => gamepad?.poll(0.25), 250);
    },
    onWake: () => {
      window.clearInterval(sleepPadTimer);
      sleepPadTimer = undefined;
      audio.sharedContext.setSleepHold(false);
      pausedBackdropFresh = false;
      last = performance.now();
      scheduleFrame();
    },
  });

  gamepad = new GamepadController({
    renderer,
    input,
    haptics,
    getSim: () => session.sim,
    isGameplayActive: () =>
      !editorHost.isEditing &&
      storyDirector.currentOwner !== 'film' &&
      !pause.paused &&
      !restartWipe.covering &&
      !session.isRequisitionOpen &&
      !promotionCeremony.isOpen &&
      !renderer.isContextLost &&
      !focusMode.isActive,
    isMenuActive: () =>
      !editorHost.isEditing &&
      storyDirector.currentOwner !== 'film' &&
      !focusMode.isActive &&
      (pause.paused || session.isRequisitionOpen),
    onPause: () => pause.pauseForFocus(),
    onRestart: () => {
      if (editorHost.isPlaytesting) { pause.resume(true); editorHost.restartPlaytest(); return; }
      session.triggerRestart({ cue: 'start' });
    },
    onRequisition: () => session.openRequisitionDesk(),
    onActivity: () => focusMode.notifyActivity(),
    onActiveChange: () => syncDisplayAndHud(),
    onAnyGamepadButton: (padIndex) => pause.notifyGamepadButton(padIndex),
  });
  input.onKeyboardOrMouse = () => gamepad?.notifyKeyboardOrMouse();

  settings.subscribe((s) => {
    audio.setMix({ master: s.muted ? 0 : s.masterVolume, music: s.musicVolume, sfx: s.sfxVolume, voice: s.voiceVolume });
    setScreenShake(s.screenShake);
    haptics.setLevel(s.haptics);
    gamepad?.applySettings({
      scheme: s.gamepadScheme,
      bindings: s.gamepadBindings,
      cursorSpeed: s.gamepadCursorSpeed,
      aimAssist: s.gamepadAimAssist,
    });
    syncDisplayAndHud();
    input.applySettings({ keybinds: s.keybinds, swapMousePowers: s.swapMousePowers, touchHandedness: s.touchHandedness });
    focusMode.configure(s.focusMode, s.focusModeSeconds);
    session.syncSprintAssist();
    redraw();
  });
  window.addEventListener('resize', redraw);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) haptics.stop();
    redraw();
  });
  reduce.addEventListener('change', () => { syncDisplayAndHud(); redraw(); });

  function frame(t: number) {
    rafId = null;
    if (focusMode.isActive) return;
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
    pause.tickCoopLobby();
    gamepad?.poll(dt);
    input.update(dt);
    if (editorHost.isEditing) {
      titleController.disposeIfLoaded();
      if (!document.hidden) {
        renderer.render(dt, input, true, 1);
        editorHost.frame();
      }
      debugTools?.frame();
      scheduleFrame();
      return;
    }
    if (storyDirector.currentOwner === 'film') {
      debugTools?.frame();
      scheduleFrame();
      return;
    }
    const blocked =
      pause.paused || restartWipe.covering || session.isRequisitionOpen ||
      promotionCeremony.isOpen || renderer.isContextLost;
    const review = blocked ? false : session.advanceFrame(dt);
    if (pause.onTitleScreen) {
      pausedBackdropFresh = false;
      titleController.renderTitle(t);
    } else if (pause.isLoading) {
      pausedBackdropFresh = false;
      titleController.disposeIfLoaded();
    } else {
      titleController.disposeIfLoaded();
      const staticPause = blocked && !restartWipe.covering && !review && !debugTools;
      const viewRev = renderer.viewRevision;
      if (!staticPause || !pausedBackdropFresh || pausedBackdropViewRev !== viewRev) {
        renderer.render(blocked ? 0 : dt, input, false, session.acc / TICK_MS);
        hud.update(session.sim, renderer, input);
        pausedBackdropFresh = staticPause;
        pausedBackdropViewRev = viewRev;
      }
      if (!blocked) session.handlePostRenderFrame();
      if (review) session.finishSummitReview();
    }
    debugTools?.frame();
    scheduleFrame();
  }

  await editorHost.initBootView({ editorRequested, customBannerMod });
  if (skipTitle && !editorRequested) await renderer.ensureMountainView(session.sim);
  if (previewScore) await previewScore;
  last = performance.now();
  scheduleFrame();

  // Paint the first title/gameplay WebGL frame underneath before crossing over from the boot card.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  dismissBootScreen(bootScreen, reducedMotion());

  if (endingRequested && !editorRequested) {
    session.playEndingCutscene({ isPreview: true });
  } else if (promotionPreviewPreset && !editorRequested) {
    session.playPromotionPreview(promotionPreviewPreset, params.has('reduced'));
  }

  // Handle for automated playtests and debugging from the console.
  (window as unknown as { __game: unknown }).__game = {
    get sim() { return session.sim; },
    get debug() { return debugTools; },
    get editor() { return editorHost.editor; },
    storyDirector,
    endingCutscene: session.createEndingCutsceneHandle(),
    playEndingCutscene: (opts?: Parameters<ClimbSession['playEndingCutscene']>[0]) => session.playEndingCutscene(opts),
    promotionCeremony,
    playPromotionPreview: (preset: CeremonyPreviewPreset, forceReducedMotion = false) => session.playPromotionPreview(preset, forceReducedMotion),
    openEditor: (doc?: CustomLevelDoc, req?: DocumentLoadRequest) => editorHost.openEditor(doc, req),
    renderer, pause, settings, career,
    setLevel: (nextId: string) => session.setLevel(nextId),
    worldToScreen: (x: number, y: number) => renderer.worldToScreen(x, y),
  };
}

void boot();

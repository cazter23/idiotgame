import { GameAudio } from './audio/game-audio';
import { LEVELS, resolveLevelId, type GameMode } from './sim/level';
import { normalizeLoadout, type PowerKind } from './sim/powers';
import { CITATIONS, GARY_SKINS, pickShuffleSkin, type CitationId, type GarySkinId } from './sim/citations';
import { Sim, type Modifiers, type SimEvent } from './sim/sim';
import { TICK_MS } from './sim/config';
import { preloadAssets } from './render/assets';
import { setScreenShake } from './render/fx';
import { TitleScene } from './render/title-scene';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { Input } from './ui/input';
import { Pause } from './ui/pause';
import { CareerStore } from './ui/career-store';
import { formatKeyLabel, SettingsStore } from './ui/settings';
import { TitleQuipPicker } from './ui/title-quips';
import { loadSprintGhost } from './ui/sprint-ghost';
import type { DebugTools, TimeScale } from './ui/debug-tools';
import type { TunePanel } from './ui/tune';

// Dev shortcuts: ?level=<id> picks a mountain; ?at=2400 starts Gary further up; ?tune opens the tuning panel;
// ?debug opens the debug suite (never eligible for records); ?seed=<num> fixes the seed; ?official sets Sprint Iron Gary.
const params = new URLSearchParams(location.search);
const explicitLevelId = params.get('level');
const initialLevelId = resolveLevelId(explicitLevelId);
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
const skipTitle = params.has('at') || params.has('level') || params.has('mode') || tuning || (debugRequested && !params.has('title'));
/** How long Gary celebrates at the sun before the summary comes up. */
const SUMMIT_CELEBRATION_MS = 2500;

const container = document.getElementById('game')!;
const BOOT_LINES = [
  'Locating Gary…',
  'Briefing junior god…',
  'Telling Gary not to hug bears…',
  'Inflating clouds…',
  'Polishing the sun…',
  'Filing hazard paperwork…',
  'Bribing the marmot…',
  'Calibrating the halo…',
  'Sorting the shrines…',
  'Stretching the chasm…',
  'Awaiting a miracle…',
];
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
      position: 'absolute',
      inset: '0',
      display: 'grid',
      placeItems: 'center',
      font: '800 24px/1 "Trebuchet MS", system-ui, sans-serif',
      color: '#fff8e8',
      textShadow: '0 2px 6px rgba(20, 26, 40, 0.55)',
      background: 'linear-gradient(180deg, #58bafa 0%, #fffce1 100%)',
      zIndex: '50',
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
  if (reduced) {
    root.remove();
    return;
  }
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
  const total = 2;
  let loaded = 0;
  const track = (font: FontFace) =>
    font.load().catch(() => undefined).finally(() => onProgress?.(++loaded, total));
  await Promise.all([track(displayFont), track(bodyFont)]);
}

async function boot() {
  const bootScreen = adoptBootScreen();
  if (bootScreen.status) {
    bootScreen.status.textContent = BOOT_LINES[Math.floor(Math.random() * BOOT_LINES.length)];
  } else {
    bootScreen.root.textContent = BOOT_LINES[0];
  }
  const setBootBar = (pct: number) => {
    const clamped = Math.max(BOOT_BAR_START, Math.min(100, Math.round(pct)));
    if (bootScreen.fill) bootScreen.fill.style.width = `${clamped}%`;
    bootScreen.bar?.setAttribute('aria-valuenow', String(clamped));
  };
  let assetLoaded = 0;
  let assetTotal = 0;
  let fontLoaded = 0;
  let fontTotal = 2;
  const syncBootProgress = () => {
    if (!assetTotal) return;
    const total = assetTotal + fontTotal;
    setBootBar(BOOT_BAR_START + ((100 - BOOT_BAR_START) * (assetLoaded + fontLoaded)) / total);
  };

  // Tune/debug code (and their CSS) is only downloaded when requested.
  const tunePromise = tuning ? import('./ui/tune') : Promise.resolve(undefined);
  const debugPromise = debugRequested ? import('./ui/debug-tools') : Promise.resolve(undefined);
  await Promise.all([
    preloadAssets((loaded, total) => {
      assetLoaded = loaded;
      assetTotal = total;
      syncBootProgress();
    }),
    loadFonts((loaded, total) => {
      fontLoaded = loaded;
      fontTotal = total;
      syncBootProgress();
    }),
  ]);
  const [tune, debugModule] = await Promise.all([tunePromise, debugPromise]);
  tune?.applySavedTuning(); // before the first Sim, so saved sizes apply too
  setBootBar(100);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const settings = new SettingsStore(reduce.matches);
  const career = new CareerStore();
  let activeClimbSkin: GarySkinId = career.equippedSkin;
  if (skipTitle && career.value.shuffleUnlocked) {
    activeClimbSkin = pickShuffleSkin(career.value, Math.random);
  }
  const audio = new GameAudio();
  let levelId = initialLevelId;
  let climbStart = startX;
  let mode: GameMode = params.get('mode') === 'sprint' ? 'sprint' : 'casual';
  let modifiers: Modifiers = mode === 'sprint' && params.has('official') ? { ironGary: true } : {};
  const loadoutParam = params.get('loadout');
  let loadout: readonly PowerKind[] | undefined = loadoutParam
    ? normalizeLoadout(loadoutParam.split(',').map((s) => s.trim()) as PowerKind[])
    : undefined;
  const canRecordClean =
    !startX && !tuning && !debugRequested && !invincibleParam && !infFaithParam && requestedSeed === undefined;
  let recordEligible = canRecordClean;
  // Waivers and Practice Sprint still earn non-medal Citations; only dev/cheat runs are excluded.
  let careerEligible = canRecordClean;
  let debugTimeScale: TimeScale = 1;
  let debugFrozen = false;
  let debugTools: DebugTools | undefined;
  let debugLoading = false;
  let tunePanel: TunePanel | undefined;

  function makeSim() {
    const next = new Sim({ levelId, startX: climbStart, seed: requestedSeed, modifiers, mode, loadout });
    if (invincibleParam) next.debug.invincible = true;
    if (infFaithParam) next.debug.infiniteFaith = true;
    debugTools?.bindSim(next);
    return next;
  }

  function freshEligible() {
    return canRecordClean && !debugTools?.tainted;
  }

  let sim = makeSim();
  const renderer = new Renderer(container, sim, {
    deferWorld: !skipTitle,
    onBirdFlush: (x) => audio.birdFlutter(x),
  });
  renderer.setGarySkin(activeClimbSkin);

  /** Prepares the outfit for a fresh climb, honouring Shuffle when it is enabled. */
  function syncClimbSkin() {
    const state = career.value;
    activeClimbSkin = state.shuffleUnlocked
      ? pickShuffleSkin(career.value, Math.random, activeClimbSkin)
      : state.equippedSkin;
    renderer.setGarySkin(activeClimbSkin);
  }
  const hud = new Hud(container, () => audio.menu.play('stamp'));
  hud.reset(sim);

  /** When Gary reached the sun (sim time), while he celebrates before the summary comes up. */
  let summitAt: number | null = null;
  // Fixed-timestep simulation, rendered every animation frame.
  let last = performance.now();
  let acc = 0;
  let title: TitleScene | undefined;
  let titleFrame = -Infinity;
  let wardrobePreviewSkin: GarySkinId | null = null;
  let wardrobePreviewActive = false;
  let climbUnlocked: CitationId[] = [];
  const redraw = () => { titleFrame = -Infinity; };

  function ensureTitle() {
    if (!title) {
      title = new TitleScene();
      title.setSkin(wardrobePreviewSkin ?? career.equippedSkin);
      title.setWardrobePreview(wardrobePreviewActive);
      title.setReducedMotion(reducedMotion());
    }
    return title;
  }

  function disposeTitle() {
    title?.dispose();
    title = undefined;
    titleFrame = -Infinity;
  }

  const quipPicker = new TitleQuipPicker();
  let activeQuip: HTMLElement | null = null;
  let quipTimer: number | undefined;

  function clearTitleQuip() {
    if (quipTimer !== undefined) {
      window.clearTimeout(quipTimer);
      quipTimer = undefined;
    }
    activeQuip?.remove();
    activeQuip = null;
  }

  function showTitleQuip(line: string, screenX: number, screenY: number) {
    clearTitleQuip();
    const bubble = document.createElement('div');
    bubble.className = 'title-quip';
    bubble.textContent = line;
    // Keep the tail anchor inset so the pill and its tail never clip off-edge.
    const x = Math.min(82, Math.max(18, screenX * 100));
    const y = Math.min(90, Math.max(16, screenY * 100));
    bubble.style.left = `${x}%`;
    bubble.style.top = `${y}%`;
    container.appendChild(bubble);
    activeQuip = bubble;
    quipTimer = window.setTimeout(() => {
      if (activeQuip === bubble) {
        bubble.remove();
        activeQuip = null;
        quipTimer = undefined;
      }
    }, 1400);
  }

  function resetClimb(keepTutorialDismissed = false) {
    summitAt = null;
    climbUnlocked = [];
    acc = 0;
    last = performance.now();
    sim = makeSim();
    renderer.setSim(sim);
    hud.reset(sim, keepTutorialDismissed);
    input.reset(sim);
    syncSprintAssist();
  }

  function setLevel(nextId: string) {
    levelId = resolveLevelId(nextId);
    climbStart = undefined;
    loadout = pause.getLoadout(levelId);
    recordEligible = freshEligible();
    careerEligible = recordEligible;
    pause.selectLevel(levelId);
    syncClimbSkin();
    resetClimb();
  }

  function restart() {
    syncClimbSkin();
    resetClimb(true);
    pause.resume();
  }

  function setDebugRun(nextLevelId: string, nextMode: GameMode, official: boolean) {
    clearTitleQuip();
    disposeTitle();
    const prevLevelId = levelId;
    levelId = resolveLevelId(nextLevelId);
    climbStart = undefined;
    mode = nextMode;
    modifiers = nextMode === 'sprint' && official ? { ironGary: true } : {};
    if (levelId !== prevLevelId) loadout = pause.getLoadout(levelId);
    recordEligible = false;
    careerEligible = false;
    summitAt = null;
    acc = 0;
    pause.selectLevel(levelId);
    resetClimb();
    pause.resume();
  }

  const input = new Input(renderer, () => sim, () => {
    if (pause.canRestart) restart();
  });
  input.reset(sim);
  if (tune) tunePanel = new tune.TunePanel(container, restart);

  const pause = new Pause(container, () => sim, settings, {
    onCue: cue => audio.menu.play(cue),
    onChange: (paused, audioMode) => {
      input.paused = paused;
      if (paused) input.reset(); // drop a half-finished gust drag
      audio.setMode(audioMode);
    },
    tuning,
    onRestart: restart,
    onSwitchOfficial: () => {
      mode = 'sprint';
      modifiers = { ironGary: true };
      recordEligible = freshEligible();
      careerEligible = recordEligible;
      syncClimbSkin();
      resetClimb(true);
      pause.resume();
    },
    onNextLevel: setLevel,
    onPrepareLevel: async (selected, chosenLevelId, onProgress, selectedMode, selectedLoadout) => {
      clearTitleQuip();
      // Free the title diorama before allocating the new mountain's meshes.
      disposeTitle();
      levelId = resolveLevelId(chosenLevelId);
      climbStart = undefined;
      modifiers = selected;
      mode = selectedMode ?? 'casual';
      loadout = selectedLoadout ? normalizeLoadout(selectedLoadout) : pause.getLoadout(levelId);
      recordEligible = freshEligible();
      careerEligible = recordEligible;
      summitAt = null;
      climbUnlocked = [];
      acc = 0;
      sim = makeSim();
      onProgress(10, 0);
      await renderer.prepareSim(sim, onProgress);
      hud.reset(sim);
      input.reset(sim);
      syncSprintAssist();
    },
    onDeploy: (selected, deployedLevelId, deployedMode, deployedLoadout) => {
      if (selected && deployedLevelId && deployedMode) {
        // Casual and Sprint share terrain + 3D world, so re-init only the lightweight Sim/HUD/atmosphere.
        modifiers = { ...selected };
        levelId = resolveLevelId(deployedLevelId);
        mode = deployedMode;
        if (deployedLoadout) loadout = normalizeLoadout(deployedLoadout);
        recordEligible = freshEligible();
        careerEligible = recordEligible;
        summitAt = null;
        climbUnlocked = [];
        acc = 0;
        syncClimbSkin();
        sim = makeSim();
        renderer.setSim(sim);
        hud.reset(sim);
        input.reset(sim);
        syncSprintAssist();
      }
      last = performance.now();
    },
    onTitle: () => {
      clearTitleQuip();
      disposeTitle();
      climbStart = undefined;
      modifiers = {};
      mode = 'casual';
      loadout = undefined;
      recordEligible = freshEligible();
      careerEligible = recordEligible;
      summitAt = null;
      climbUnlocked = [];
      acc = 0;
      sim = makeSim();
      hud.reset(sim);
      input.reset(sim);
      syncSprintAssist();
    },
    onPreviewSkin: (skinId, active) => {
      wardrobePreviewActive = active;
      wardrobePreviewSkin = active ? skinId : null;
      title?.setWardrobePreview(active);
      title?.setSkin(skinId, active);
      redraw();
    },
  }, !skipTitle, explicitLevelId, career);
  career.reconcile(pause.getAllBests(), pause.getAllSprintBests());
  let lastEquippedSkin: GarySkinId = career.equippedSkin;
  career.subscribe((state) => {
    if (!state.shuffleUnlocked || state.equippedSkin !== lastEquippedSkin) {
      activeClimbSkin = state.equippedSkin;
    }
    lastEquippedSkin = state.equippedSkin;
    renderer.setGarySkin(activeClimbSkin);
    if (!wardrobePreviewActive) title?.setSkin(state.equippedSkin);
  });
  audio.setMode(pause.audioMode);

  /** Load the saved PB ghost (if enabled) and HUD split reference for the active climb. */
  function syncSprintAssist() {
    const sprint = sim.mode === 'sprint';
    renderer.setSprintGhost(sprint ? loadSprintGhost(sim.level.id) : null, settings.value.sprintGhost);
    hud.setSprintReference(sprint ? pause.getSprintBest(sim.level.id) : null);
  }
  syncSprintAssist();

  async function openTunePanel() {
    if (tunePanel) {
      tunePanel.toggle();
      return;
    }
    const mod = await import('./ui/tune');
    tunePanel = new mod.TunePanel(container, restart);
  }

  function mountDebugTools(mod: typeof import('./ui/debug-tools')): DebugTools {
    const tools = new mod.DebugTools({
      container,
      getSim: () => sim,
      getRenderer: () => renderer,
      taint: () => {
        recordEligible = false;
        careerEligible = false;
      },
      isKeybindCapturing: () => pause.capturingKeybind,
      canDrawOverlay: () => !pause.onTitleScreen && !pause.isLoading,
      getTimeScale: () => debugTimeScale,
      setTimeScale: (scale) => {
        debugTimeScale = scale;
      },
      isFrozen: () => debugFrozen,
      setFrozen: (frozen) => {
        debugFrozen = frozen;
        if (frozen) acc = 0;
      },
      stepOneTick: () => stepOneTick(),
      selectLevel: (nextLevelId) => setDebugRun(nextLevelId, mode, Boolean(modifiers.ironGary)),
      selectMode: (nextMode, official) => setDebugRun(sim.level.id, nextMode, official),
      openTune: () => {
        void openTunePanel();
      },
      clearRecords: () => pause.clearRecords(),
      career,
    });
    debugTools = tools;
    return tools;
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
        .then((mod) => {
          if (!debugTools) mountDebugTools(mod);
          else debugTools.openDrawer();
        })
        .finally(() => {
          debugLoading = false;
        });
    });
  }

  const pauseMenu = container.querySelector<HTMLElement>('.pause-menu');
  const titleLikeMenu = () =>
    pauseMenu?.dataset.view === 'title' || Boolean(pauseMenu?.classList.contains('is-title-wardrobe'));
  const titleIsActive = () => pause.onTitleScreen && titleLikeMenu();
  const reducedMotion = () => reduce.matches || settings.value.reducedMotion;
  const ndcFromClient = (clientX: number, clientY: number) => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((clientY - rect.top) / rect.height) * 2,
    };
  };
  let titleDrag: { id: number; x: number; y: number } | null = null;

  if (pauseMenu) {
    let wasOnTitle = titleLikeMenu();
    const syncTitleMenu = () => {
      const onTitle = titleLikeMenu();
      const leftTitle = wasOnTitle && !onTitle;
      wasOnTitle = onTitle;
      // Let touch drags blow gusts across the title backdrop without scrolling or pull-to-refresh.
      pauseMenu.style.touchAction = onTitle ? 'none' : '';
      if (!onTitle) {
        titleDrag = null;
        clearTitleQuip();
      }
      if (leftTitle) {
        // Hide the cursor sparkle and aim pose instead of leaving them frozen behind the menu.
        title?.resetPointer(true);
        redraw();
      }
    };
    syncTitleMenu();
    new MutationObserver(syncTitleMenu).observe(pauseMenu, { attributes: true, attributeFilter: ['data-view', 'class'] });
  }

  container.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !titleIsActive() || reducedMotion()) return;
    if (pauseMenu?.classList.contains('is-title-wardrobe') && event.target !== pauseMenu) {
      title?.resetPointer();
      return;
    }
    const ndc = ndcFromClient(event.clientX, event.clientY);
    if (ndc) ensureTitle().setPointer(ndc.x, ndc.y);
  });
  container.addEventListener('pointerleave', () => title?.resetPointer());

  pauseMenu?.addEventListener('pointerdown', (event) => {
    if (event.target !== pauseMenu || !titleIsActive()) return;
    titleDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  pauseMenu?.addEventListener('pointerup', (event) => {
    const drag = titleDrag;
    if (!drag || drag.id !== event.pointerId) return;
    titleDrag = null;
    if (!titleIsActive()) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const dist = Math.hypot(dx, dy);
    const startNdc = ndcFromClient(drag.x, drag.y);
    if (!startNdc) return;
    if (dist < 14) {
      const endNdc = ndcFromClient(event.clientX, event.clientY) ?? startNdc;
      const hit = ensureTitle().poke(endNdc.x, endNdc.y);
      if (!hit) return;
      audio.menu.play('paper');
      showTitleQuip(quipPicker.next(hit.target, hit.garyReaction), hit.screenX, hit.screenY);
      return;
    }
    if (reducedMotion()) return;
    const dirX = dx / dist;
    const dirY = -dy / dist;
    const strength = Math.min(1, dist / 220);
    const anchor = ensureTitle().gust(startNdc.x, startNdc.y, dirX, dirY, strength);
    audio.menu.play('paper');
    if (strength > 0.6) {
      showTitleQuip(quipPicker.nextGust(), anchor.screenX, anchor.screenY);
    }
  });
  pauseMenu?.addEventListener('pointercancel', () => {
    titleDrag = null;
  });

  const titleCoveredByOpaqueMenu = () => {
    const view = pauseMenu?.dataset.view;
    return view === 'levels' || view === 'challenges' || view === 'settings';
  };

  settings.subscribe((s) => {
    audio.setMix({
      master: s.muted ? 0 : s.masterVolume,
      music: s.musicVolume,
      sfx: s.sfxVolume,
      voice: s.voiceVolume,
    });
    setScreenShake(s.screenShake);
    container.classList.toggle('reduced-motion', reduce.matches || s.reducedMotion);
    renderer.applyDisplaySettings({
      graphicsQuality: s.graphicsQuality,
      cartoonSplats: s.cartoonSplats,
      dangerLines: s.dangerLines,
      aimReticle: s.aimReticle,
      performanceOverlay: s.performanceOverlay,
      reducedMotion: reduce.matches || s.reducedMotion,
    });
    const boulderLabel = s.keybinds.boulder === 'f' && !Object.values(s.keybinds).includes(' ')
      ? 'Space'
      : formatKeyLabel(s.keybinds.boulder);
    hud.applySettings({
      hudControls: s.hudControls,
      reducedMotion: reducedMotion(),
      earthLabel: formatKeyLabel(s.keybinds.earth),
      boulderLabel,
      swapMousePowers: s.swapMousePowers,
    });
    input.applySettings({
      keybinds: s.keybinds,
      swapMousePowers: s.swapMousePowers,
      touchHandedness: s.touchHandedness,
    });
    if (reducedMotion()) title?.resetPointer(true);
    title?.setReducedMotion(reducedMotion());
    syncSprintAssist();
    redraw();
  });
  window.addEventListener('resize', redraw);
  document.addEventListener('visibilitychange', redraw);
  reduce.addEventListener('change', () => {
    const rm = reducedMotion();
    container.classList.toggle('reduced-motion', rm);
    renderer.applyDisplaySettings({
      graphicsQuality: settings.value.graphicsQuality,
      cartoonSplats: settings.value.cartoonSplats,
      dangerLines: settings.value.dangerLines,
      aimReticle: settings.value.aimReticle,
      performanceOverlay: settings.value.performanceOverlay,
      reducedMotion: rm,
    });
    if (rm) title?.resetPointer(true);
    title?.setReducedMotion(rm);
    redraw();
  });

  function showCitationUnlocks(ids: readonly CitationId[]) {
    for (const id of ids) {
      const citation = CITATIONS.find((entry) => entry.id === id);
      if (!citation) continue;
      const skinName = GARY_SKINS.find((skin) => skin.id === citation.skinId)?.name ?? citation.skinId;
      hud.showCitationToast(citation, skinName);
    }
  }

  function handleSimEvents(events: SimEvent[]) {
    const eligible = careerEligible;
    if (eligible) {
      const midUnlocked = career.recordSimEvents(events);
      if (midUnlocked.length) {
        climbUnlocked = [...new Set([...climbUnlocked, ...midUnlocked])];
        showCitationUnlocks(midUnlocked);
      }
    }
    if (events.some((event) => event.type === 'sprintReset')) {
      restart();
      return;
    }
    // Keep the death animation, then give Iron Gary a clean clock, world and review. Reset before replaying
    // events so setSim's fx.clear() doesn't immediately wipe the corpse-poof and resurrection-beam VFX.
    if (modifiers.ironGary && events.some((event) => event.type === 'respawn')) resetClimb();
    renderer.onEvents(events);
    hud.onEvents(events, sim.now, sim);
    audio.update(sim, events);
    if (events.some((event) => event.type === 'win')) {
      // Official Sprint medals must be persisted before Sunset Legend reads the records.
      pause.recordClimb(recordEligible);
      let winUnlocked: CitationId[] = [];
      if (eligible) {
        winUnlocked = career.recordWin({
          levelId: sim.level.id,
          deaths: sim.deaths,
          loadout: sim.loadout,
          modifiers: sim.modifiers,
          bestDevotionStreak: sim.bestDevotionStreak,
          sprintRecords: pause.getAllSprintBests(),
          allLevelIds: LEVELS.map((level) => level.id),
        });
      }
      const allClimbUnlocks = [...new Set([...climbUnlocked, ...winUnlocked])];
      pause.setLatestUnlocks(allClimbUnlocks);
      showCitationUnlocks(winUnlocked);
      summitAt = sim.now;
    }
  }

  function stepOneTick() {
    sim.tick();
    handleSimEvents(sim.drainEvents());
  }

  function tickSimulation(dt: number) {
    if (debugFrozen) {
      const events = sim.drainEvents();
      if (events.length) handleSimEvents(events);
      return;
    }
    acc += dt * 1000 * debugTimeScale;
    let ticks = 0;
    const maxTicks = Math.ceil(6 * debugTimeScale);
    const wasWon = sim.won;
    while (acc >= TICK_MS && ticks < maxTicks) {
      sim.tick();
      acc -= TICK_MS;
      ticks++;
      if (sim.won && !wasWon) break; // stop on the winning tick, so the climb time is exact
    }
    if (acc >= TICK_MS) acc %= TICK_MS; // Keep the fractional tick even after a slow frame.
    handleSimEvents(sim.drainEvents());
  }

  function renderTitle(t: number) {
    if (titleCoveredByOpaqueMenu() && Number.isFinite(titleFrame)) {
      // Keep the frozen title frame behind dimmed modals (redrawing once on resize) without burning 30 fps.
      return;
    }
    const elapsed = t - titleFrame;
    const reduced = reduce.matches || settings.value.reducedMotion;
    if (document.hidden || (reduced && Number.isFinite(titleFrame)) || (Number.isFinite(titleFrame) && elapsed < 33)) {
      return;
    }
    ensureTitle().render(renderer.renderer, Number.isFinite(titleFrame) ? Math.min(.1, elapsed / 1000) : 0);
    renderer.recordFrame();
    titleFrame = t;
  }

  function frame(t: number) {
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
    let review = false;
    if (!pause.paused) {
      tickSimulation(dt);
      // Let him have his moment at the sun (arms up, "hi sun!!!") before the summary covers it.
      // Sim time, so pausing during it waits too.
      if (summitAt !== null && sim.now - summitAt >= SUMMIT_CELEBRATION_MS) {
        summitAt = null;
        review = true;
      }
    }
    if (pause.onTitleScreen) {
      renderTitle(t);
    } else if (pause.isLoading) {
      if (title) disposeTitle();
      titleFrame = -Infinity;
    } else {
      if (title) disposeTitle();
      titleFrame = -Infinity;
      renderer.render(pause.paused ? 0 : dt, input, false, acc / TICK_MS);
      hud.update(sim, renderer, input);
      if (review) pause.showSummary(renderer.canvas, renderer.garyHeadScreen());
    }
    debugTools?.frame();
    requestAnimationFrame(frame);
  }
  last = performance.now();
  requestAnimationFrame(frame);

  // Paint the first title/gameplay WebGL frame underneath before crossing over from the boot card.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  dismissBootScreen(bootScreen, reducedMotion());

  // Handle for automated playtests and debugging from the console.
  (window as unknown as { __game: unknown }).__game = {
    get sim() {
      return sim;
    },
    get debug() {
      return debugTools;
    },
    renderer,
    pause,
    settings,
    career,
    setLevel,
    worldToScreen: (x: number, y: number) => renderer.worldToScreen(x, y),
  };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as { tagName?: string; isContentEditable?: boolean; matches?: (selector: string) => boolean };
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

void boot();

import { isStoryCaseId } from './sim/story-state';
import { GameAudio } from './audio/game-audio';
import { trackForLevel } from './audio/samples';
import { LEVELS, resolveLevelId, type GameMode, type LevelDef } from './sim/level';
import { compileCustomLevel, type CustomLevelDoc } from './sim/custom-level';
import { decodeCustomLevel, extractCustomParam } from './sim/custom-codec';
import { drawing as gardenDrawing, leaflet as gardenLeaflet, snapshot as gardenSnapshot } from './render/story/garden-set';
import type { LevelEditorController } from './editor/editor';
import type { DocumentLoadRequest } from './editor/ui';
import type { CustomCourseBanner } from './editor/custom-banner';
import { getCommunityService } from './community/api';
import { initHostMessageBridge } from './community/host-bridge';
import type { CommunityCourseDetail } from './community/types';
import { ALL_POWERS, normalizeLoadout, type PowerKind } from './sim/powers';
import {
  CITATIONS,
  citationTrophyLabel,
  pickShuffleSkin,
  type BoulderSkinId,
  type CitationId,
  type ClimbStarPayout,
  type EarthSkinId,
  type GarySkinId,
  type NimbusSkinId,
  type PowerFxId,
  type PromotionEvent,
  type ShrineMonumentId,
  type TetherSkinId,
  type ChronoSkinId,
} from './sim/citations';
import { Sim, type Modifiers, type SimEvent } from './sim/sim';
import { SKILL, SUMMIT, TICK_MS } from './sim/config';
import { preloadAssets } from './render/assets';
import { setScreenShake } from './render/fx';
import { TitleScene } from './render/title-scene';
import type { RunCallback, TitleVisitMemory } from './render/title-antics';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import type { CutsceneCue } from './ending-timeline';
import { StoryDirector } from './cinematics/director';
import type { CinematicContext, CinematicDefinition } from './cinematics/types';
import './ui/ending-cutscene.css';
import { Input } from './ui/input';
import { Pause } from './ui/pause';
import { isTypingTarget } from './ui/menu-nav';
import { RequisitionModal } from './ui/requisition';
import {
  LAST_MODE_STORAGE_KEY,
  LAST_SPRINT_OFFICIAL_STORAGE_KEY,
  defaultSelectedMode,
  defaultSprintOfficial,
  parseSavedMode,
  parseSavedSprintOfficial,
} from './ui/level-select';
import { RestartWipe } from './ui/restart-wipe';
import { collectAffordableItems } from './ui/campaign-cta';
import { CareerStore } from './ui/career-store';
import { performanceReview } from './ui/run-records';
import { formatKeyLabel, SettingsStore } from './ui/settings';
import { pickUnseenEquipmentHint } from './ui/tutorial-state';
import {
  PromotionCeremony,
  buildCeremonyPayload,
  buildPreviewPromotions,
  type CeremonyPreviewPreset,
} from './ui/promotion-ceremony';
import { castPowersFromEvents } from './ui/unlock-indicators';
import { TitleQuipPicker } from './ui/title-quips';
import { loadSprintGhost } from './ui/sprint-ghost';
import type { DebugTools, TimeScale } from './ui/debug-tools';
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
  params.has('at') ||
  params.has('level') ||
  params.has('mode') ||
  tuning ||
  editorRequested ||
  endingRequested ||
  (debugRequested && !params.has('title'));

const container = document.getElementById('game')!;
const ENDING_CINEMATIC_ID = '006C';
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
    if (!bootScreen.status.textContent?.trim()) {
      bootScreen.status.textContent = BOOT_FALLBACK_LINE;
    }
  } else {
    bootScreen.root.textContent = BOOT_FALLBACK_LINE;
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

  initHostMessageBridge();
  // Tune/debug/custom-level code (and their CSS) is only downloaded when requested.
  const tunePromise = tuning ? import('./ui/tune') : Promise.resolve(undefined);
  const debugPromise = debugRequested ? import('./ui/debug-tools') : Promise.resolve(undefined);
  const customBannerPromise = (customParam || courseParam)
    ? import('./editor/custom-banner')
    : Promise.resolve(undefined);
  const bootCoursePromise = courseParam
    ? getCommunityService().getCourse(courseParam).then(
        (course) => ({ ok: true as const, course }),
        (err) => ({ ok: false as const, error: err instanceof Error ? err.message : 'Could not load course.' }),
      )
    : Promise.resolve(undefined);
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
  const [tune, debugModule, customBannerMod, bootCourseResult] = await Promise.all([
    tunePromise,
    debugPromise,
    customBannerPromise,
    bootCoursePromise,
  ]);
  tune?.applySavedTuning(); // before the first Sim, so saved sizes apply too

  let activeCustomDoc: CustomLevelDoc | null = null;
  let activeCommunityCourse: CommunityCourseDetail | null = null;
  let customLevelDef: LevelDef | null = null;
  let customCourseInstance = 0;
  let customBanner: CustomCourseBanner | null = null;
  let customDecodeError: string | null = null;
  const tagCustomLevel = (compiled: LevelDef, suffix: string): LevelDef => ({
    ...compiled,
    id: `${compiled.id}#${suffix}:${++customCourseInstance}`,
  });
  if (courseParam && bootCourseResult) {
    if (bootCourseResult.ok) {
      const decoded = decodeCustomLevel(bootCourseResult.course.code);
      if (decoded.ok) {
        activeCustomDoc = decoded.doc;
        activeCommunityCourse = bootCourseResult.course;
        customLevelDef = tagCustomLevel(
          compileCustomLevel(decoded.doc),
          `c:${bootCourseResult.course.id}:${bootCourseResult.course.updatedAt}`,
        );
      } else {
        customDecodeError = decoded.error;
      }
    } else {
      customDecodeError = bootCourseResult.error;
    }
  } else if (customParam) {
    const decoded = decodeCustomLevel(extractCustomParam(customParam));
    if (decoded.ok) {
      activeCustomDoc = decoded.doc;
      customLevelDef = tagCustomLevel(compileCustomLevel(decoded.doc), 'u');
    } else {
      customDecodeError = decoded.error;
    }
  }
  const skipTitle = skipTitleBase || Boolean(customLevelDef);
  setBootBar(100);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const settings = new SettingsStore(reduce.matches);
  const reducedMotion = () => reduce.matches || settings.value.reducedMotion;
  const restartWipe = new RestartWipe(container, reducedMotion);
  const career = new CareerStore();
  let activeClimbSkin: GarySkinId = career.equippedSkin;
  if (skipTitle && career.value.shuffleUnlocked) {
    activeClimbSkin = pickShuffleSkin(career.value, Math.random);
  }
  const audio = new GameAudio();
  const previewScore = endingRequested && !editorRequested ? audio.prepareEnding() : undefined;
  let levelId = initialLevelId;
  let climbStart = startX;
  let savedModeRaw: string | null = null;
  let savedOfficialRaw: string | null = null;
  try {
    savedModeRaw = localStorage.getItem(LAST_MODE_STORAGE_KEY);
    savedOfficialRaw = localStorage.getItem(LAST_SPRINT_OFFICIAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors when storage is unavailable.
  }
  const initialMode = defaultSelectedMode(
    parseSavedMode(savedModeRaw),
    explicitMode,
    career.isSprintUnlocked(initialLevelId),
  );
  const initialSprintOfficial = defaultSprintOfficial(parseSavedSprintOfficial(savedOfficialRaw), explicitSprintOfficial);
  let mode: GameMode = initialMode;
  let modifiers: Modifiers = mode === 'sprint' && initialSprintOfficial ? { ironGary: true } : {};
  const loadoutParam = params.get('loadout');
  let loadout: readonly PowerKind[] | undefined = loadoutParam
    ? normalizeLoadout(loadoutParam.split(',').map((s) => s.trim()) as PowerKind[])
    : undefined;
  const canRecordClean =
    !startX && !tuning && !debugRequested && !invincibleParam && !infFaithParam && requestedSeed === undefined;
  let recordEligible = canRecordClean && !customLevelDef && !editorRequested;
  // Waivers and Practice Sprint still earn non-medal Citations; only dev/cheat/custom runs are excluded.
  let careerEligible = recordEligible;
  let debugTimeScale: TimeScale = 1;
  let debugFrozen = false;
  let debugTools: DebugTools | undefined;
  let debugLoading = false;
  let tunePanel: TunePanel | undefined;
  let editor: LevelEditorController | null = null;
  let editorLoading = false;

  function clearCustomCourse() {
    activeCustomDoc = null;
    activeCommunityCourse = null;
    customLevelDef = null;
    customBanner?.destroy();
    customBanner = null;
    pause.setActiveCommunityCourse(null);
  }

  async function mountCommunityBanner(doc: CustomLevelDoc, course: CommunityCourseDetail) {
    const bannerMod = await import('./editor/custom-banner');
    customBanner?.destroy();
    customBanner = new bannerMod.CustomCourseBanner({
      container,
      doc,
      community: {
        course,
        onToggleLike: () => getCommunityService().toggleLike(course.id),
        onOpenBoard: () => pause.openCommunity('title'),
      },
      onOpenInArchitect: course.allowRemix
        ? () => {
            void openEditor(doc, {
              source: 'remix',
              origin: {
                courseId: course.id,
                shortCode: course.shortCode,
                title: course.title,
                author: course.author,
              },
            });
          }
        : undefined,
    });
  }

  async function startCommunityCourse(course: CommunityCourseDetail) {
    const decoded = decodeCustomLevel(course.code);
    if (!decoded.ok) {
      throw new Error(decoded.error || 'Could not decode community course.');
    }
    closeEditorIfOpen();
    promotionCeremony.destroy();
    pendingPromotions = [];
    restartWipe.cancel();
    clearTitleQuip();
    disposeTitle();
    activeCustomDoc = decoded.doc;
    activeCommunityCourse = course;
    customLevelDef = tagCustomLevel(compileCustomLevel(decoded.doc), `c:${course.id}:${course.updatedAt}`);
    climbStart = undefined;
    mode = 'casual';
    modifiers = decoded.doc.rules?.ironGary ? { ironGary: true } : {};
    loadout = customLevelDef.defaultLoadout ? [...customLevelDef.defaultLoadout] : [...decoded.doc.loadout];
    recordEligible = false;
    careerEligible = false;
    summitAt = null;
    skipSummitSummary = false;
    summitHitstopMs = 0;
    acc = 0;
    pause.setActiveCommunityCourse(course);
    resetClimb();
    await mountCommunityBanner(decoded.doc, course);
    void getCommunityService().recordAttempt(course.id).catch(() => {});
    pause.resume();
  }

  async function remixCommunityCourse(course: CommunityCourseDetail) {
    if (!course.allowRemix) return;
    const decoded = decodeCustomLevel(course.code);
    if (!decoded.ok) return;
    await openEditor(decoded.doc, {
      source: 'remix',
      origin: {
        courseId: course.id,
        shortCode: course.shortCode,
        title: course.title,
        author: course.author,
      },
    });
  }

  function closeEditorIfOpen() {
    if (!editor) return;
    editor.destroy();
    editor = null;
    if (import.meta.env.DEV) {
      (window as unknown as { __editor?: unknown }).__editor = null;
    }
  }

  function requisitionPoolForCareer(): readonly PowerKind[] {
    // Mt. Audacity is the all-powers finale (unlocked after Case #005); also keep all 6 powers available on direct ?level=mt-audacity playtests.
    if (customLevelDef || levelId === 'mt-audacity') return [...ALL_POWERS];
    return ALL_POWERS.filter((p) => p === 'gust' || career.isPowerUnlocked(p));
  }

  function makeSim() {
    const allowedPool = customLevelDef?.rules?.allowedPowers;
    const customModifiers: Modifiers = customLevelDef?.rules?.ironGary ? { ironGary: true } : {};
    const next = new Sim({
      ...(customLevelDef ? { level: customLevelDef } : { levelId }),
      startX: climbStart,
      seed: customLevelDef ? (activeCustomDoc?.seed ?? requestedSeed) : requestedSeed,
      modifiers: customLevelDef ? customModifiers : modifiers,
      mode: customLevelDef ? 'casual' : mode,
      loadout: customLevelDef
        ? (activeCustomDoc?.lockedLoadout ? customLevelDef.defaultLoadout : (loadout ?? customLevelDef.defaultLoadout))
        : loadout,
      requisitionPool: allowedPool && allowedPool.length > 0 ? [...allowedPool] : requisitionPoolForCareer(),
    });
    if (!customLevelDef && mode === 'casual' && isStoryCaseId(next.level.id)) {
      const cleared = career.value.campaignClears;
      next.gary.awareness =
        cleared.includes('mt-audacity') ? 6
        : next.level.id === 'mt-audacity' || cleared.includes('mt-mirage') ? 5
        : next.level.id === 'mt-mirage' || cleared.includes('mt-sizzle') ? 4
        : next.level.id === 'mt-sizzle' || cleared.includes('mt-wipeout') ? 3
        : next.level.id === 'mt-wipeout' || cleared.includes('mt-blunder') ? 2
        : next.level.id === 'mt-blunder' || cleared.includes('tutorial') ? 1 : 0;
    }
    if (invincibleParam) next.debug.invincible = true;
    if (infFaithParam) next.debug.infiniteFaith = true;
    debugTools?.bindSim(next);
    return next;
  }

  function freshEligible() {
    return canRecordClean && !debugTools?.tainted && !customLevelDef && !editor;
  }

  let sim = makeSim();
  const renderer = new Renderer(container, sim, {
    careerFiles: () => ({ totalDeaths: career.value.totalDeaths, totalShrines: career.value.totalShrines }),
    deferWorld: !skipTitle || editorRequested,
    onBirdFlush: (x) => audio.birdFlutter(x),
    onContextLost: () => {
      input.reset();
      cancelTitleDrag();
    },
    onContextRestored: () => {
      last = performance.now();
      pausedBackdropFresh = false;
      if (pause.onTitleScreen) {
        disposeTitle();
        redraw();
      }
    },
  });
  renderer.setGarySkin(activeClimbSkin, activeClimbSkin === career.equippedSkin ? career.collection?.color : undefined);
  renderer.setPowerFxTheme(career.equippedPowerFx);
  renderer.setEarthSkin(career.equippedEarthSkin);
  renderer.setBoulderSkin(career.equippedBoulderSkin);
  renderer.setNimbusSkin(career.equippedNimbusSkin);
  renderer.setTetherSkin(career.equippedTetherSkin);
  renderer.setChronoSkin(career.equippedChronoSkin);
  renderer.setShrineMonument(career.equippedShrine);

  /** Prepares the outfit for a fresh climb, honouring Shuffle when it is enabled. */
  function syncClimbSkin() {
    const state = career.value;
    activeClimbSkin = state.shuffleUnlocked
      ? pickShuffleSkin(career.value, Math.random, activeClimbSkin)
      : state.equippedSkin;
    renderer.setGarySkin(activeClimbSkin, activeClimbSkin === career.equippedSkin ? career.collection?.color : undefined);
  }
  let requisition: RequisitionModal | undefined;
  function openRequisitionDesk() {
    const desk = sim.audacity?.deskInRange;
    if (!desk || pause.paused || pause.onTitleScreen || pause.isLoading || restartWipe.covering || requisition?.open) return;
    input.paused = true;
    input.reset(sim);
    requisition?.show(desk.label, sim.loadout, sim.requisitionPool);
  }
  function skipAudacityFinale() {
    if (summitAt === null || pause.paused || pause.onTitleScreen || pause.isLoading || restartWipe.covering || endingCutscene.isOpen) {
      return;
    }
    summitAt = null;
    skipSummitSummary = true;
    skipped3DFinale = true;
  }
  const hud = new Hud(container, () => audio.menu.play('stamp'), openRequisitionDesk, skipAudacityFinale);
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
      if (freshEligible() && !editor?.isPlaytesting && !activeCustomDoc && !activeCommunityCourse) {
        career.markFilmHandled(filmId);
        if (filmId === '006B' && skipped) career.markFilmHandled('006C');
        if (filmId === '001A') career.markFilmHandled('001B');
      }
    },
    setCutsceneActive: (active) => pause.setCutsceneActive(active),
    suspendGameplay: () => {
      hud.setCinemascope(false);
      input.paused = true;
      input.reset(sim);
    },
    resumeGameplay: () => {
      last = performance.now();
      input.paused = pause.paused || restartWipe.covering || Boolean(requisition?.open);
    },
  });
  const prepTrack = (track: Parameters<typeof audio.prepareTrack>[0]) => audio.prepareTrack(track);
  function eligibleCampaignClimb() {
    return isStoryCaseId(sim.level.id) && sim.mode === 'casual' && careerEligible &&
      freshEligible() && !activeCommunityCourse && !activeCustomDoc && !editor;
  }
  const registerLazyChapters = () => {
    const foothillsReels = [
      ['001A', 'First Day at Heaven HR', 15],
      ['001B', 'Gary’s Big Idea', 20],
      ['001C', 'Almost There', 15],
    ] as const;
    for (const [id, title, duration] of foothillsReels) {
      storyDirector.registry.registerLazy({ id, title, duration }, async () => {
        const { foothills } = await import('./cinematics/foothills');
        return foothills(renderer.renderer, id, undefined, prepTrack);
      });
    }
    const reserveReels = [
      ['002A', 'Closed for a Reason', 12],
      ['002B', 'Divine Intervention', 20],
      ['003A', 'Proper Equipment', 15],
      ['003B', 'Someone There?', 25],
    ] as const;
    for (const [id, title, duration] of reserveReels) {
      storyDirector.registry.registerLazy({ id, title, duration }, async () => {
        const { reserve } = await import('./cinematics/reserve');
        return reserve(renderer.renderer, id, prepTrack);
      });
    }
    const escalationReels = [
      ['004A', 'Luxury Accommodation', 18],
      ['004B', 'Performance Review', 25],
      ['005A', 'The Way Upstairs', 20],
      ['005B', 'The Door', 35],
    ] as const;
    for (const [id, title, duration] of escalationReels) {
      storyDirector.registry.registerLazy({ id, title, duration }, async () => {
        const { escalation } = await import('./cinematics/escalation');
        return escalation(renderer.renderer, id, prepTrack);
      });
    }
    const finaleReels = [
      ['006A', 'Please Take a Number', 30],
      ['006B', 'The Sun’s Front Porch', 18],
    ] as const;
    for (const [id, title, duration] of finaleReels) {
      storyDirector.registry.registerLazy({ id, title, duration }, async () => {
        const { finale } = await import('./cinematics/finale');
        return finale(renderer.renderer, id, prepTrack);
      });
    }
    storyDirector.registry.registerLazy(
      { id: ENDING_CINEMATIC_ID, title: 'One last miracle (Mt. Audacity)', duration: 62 },
      async () => {
        const { createEndingDefinition } = await import('./cinematics/ending-definition');
        return createEndingDefinition(() => renderer.renderer, () => audio.prepareEnding());
      },
    );
  };
  registerLazyChapters();
  function chapter() {
    if (!eligibleCampaignClimb()) return;
    switch (sim.level.id) {
      case 'tutorial': return { intro: '001A', ending: '001C', handoff: 14.66 };
      case 'mt-blunder': return { intro: '002A', ending: '002B', handoff: 18.72 };
      case 'mt-wipeout': return { intro: '003A', ending: '003B', handoff: 24.36 };
      case 'mt-sizzle': return { intro: '004A', ending: '004B', handoff: 22.8 };
      case 'mt-audacity': return { intro: '006A', ending: '006B', handoff: 18 };
      case 'mt-mirage': return { intro: '005A', ending: '005B', handoff: 33.4 };
    }
  }

  const endingCutscene = {
    get isOpen() { return storyDirector.isFilmOpen; },
    get currentScene() { return storyDirector.player.currentScene; },
    get currentTime() { return storyDirector.player.currentTime; },
    goToScene: (index: number) => storyDirector.player.goToScene(index),
    seekTime: (seconds: number) => storyDirector.player.seekTime(seconds),
    togglePause: () => storyDirector.player.togglePause(),
    advance: () => storyDirector.player.advance(),
    skip: () => storyDirector.player.skip(),
    destroy: () => storyDirector.cancelAll(),
  };

  let releaseCeremonyOwner: (() => void) | null = null;
  const promotionCeremony = new PromotionCeremony(container, {
    isReducedMotion: reducedMotion,
    isScreenShakeEnabled: () => settings.value.screenShake,
    isTouch: () => matchMedia('(pointer: coarse)').matches,
    getSettings: () => settings.value,
    onAudioCue: (cue) => audio.playPromotionCue(cue),
    onDuckMusic: (active) => audio.duckForPromotion(active),
    onCancelAudio: () => audio.cancelPromotionAudio(),
  });
  function releaseCeremony() {
    if (!releaseCeremonyOwner) return;
    const release = releaseCeremonyOwner;
    releaseCeremonyOwner = null;
    release();
  }
  function playPromotionPreview(preset: CeremonyPreviewPreset, forceReducedMotion = false) {
    releaseCeremony();
    promotionCeremony.destroy();
    const wasPaused = pause.paused;
    const fakePromotions = buildPreviewPromotions(preset);
    releaseCeremonyOwner = storyDirector.beginCeremony(() => promotionCeremony.destroy());
    promotionCeremony.play(
      fakePromotions,
      () => {
        releaseCeremony();
        last = performance.now();
        input.paused = wasPaused || pause.paused || restartWipe.covering || Boolean(requisition?.open);
      },
      { preview: true, forceReducedMotion },
    );
  }
  requisition = new RequisitionModal(container, {
    onApply: (nextLoadout) => {
      sim.requisition(nextLoadout);
      hud.setLoadout(sim.loadout);
      input.reset(sim);
      input.paused = pause.paused || restartWipe.covering;
      last = performance.now();
    },
    onClose: () => {
      input.paused = pause.paused || restartWipe.covering;
      last = performance.now();
    },
    onAudio: (cue) => audio.menu.play(cue === 'stamp' ? 'stamp' : 'paper'),
  });
  function resetHud(keepTutorialDismissed = false) {
    const equipmentHint = pickUnseenEquipmentHint(
      sim.loadout,
      (power) => career.isPowerUnlocked(power),
      career.value.seenPowerHints,
      sim.mode,
      careerEligible,
    );
    hud.reset(sim, keepTutorialDismissed, {
      equipmentHint,
      onEquipmentHintDone: (power) => career.markPowerHintSeen(power),
    });
  }
  resetHud();

  /** When Gary reached the sun (sim time), while he celebrates before the summary comes up. */
  let summitAt: number | null = null;
  /** Set when the player skips the summit victory lap with Space/Enter so the next rAF paints before Polaroid capture. */
  let skipSummitSummary = false;
  /** Tracks whether the player explicitly skipped the 3D finale (used for fast-skip in Sprint mode). */
  let skipped3DFinale = false;
  let liveTail = false;
  /** Brief apex hitstop freeze-frame (ms) on Cosmic Dunk / 3x Super-Boop (never affects frozen Sprint time). */
  let summitHitstopMs = 0;
  /** Brief Casual-only theatrical hitstop & eased slow-mo triggered by Mt. Wipeout resortBeat cues. */
  let beatHitstopMs = 0;
  let beatSlowMoMs = 0;
  let beatSlowMoTotalMs = 0;
  // Fixed-timestep simulation, rendered every animation frame.
  let last = performance.now();
  let acc = 0;
  let title: TitleScene | undefined;
  let titleFrame = -Infinity;
  let pausedBackdropFresh = false;
  let pausedBackdropViewRev = -1;
  let wardrobePreviewSkin: GarySkinId | null = null;
  let wardrobePreviewPowerFx: PowerFxId | null = null;
  let wardrobePreviewEarth: EarthSkinId | null = null;
  let wardrobePreviewBoulder: BoulderSkinId | null = null;
  let wardrobePreviewNimbus: NimbusSkinId | null = null;
  let wardrobePreviewTether: TetherSkinId | null = null;
  let wardrobePreviewChrono: ChronoSkinId | null = null;
  let wardrobePreviewShrine: ShrineMonumentId | null = null;
  let wardrobePrestigeActive = false;
  let wardrobePreviewActive = false;
  let climbUnlocked: CitationId[] = [];
  let pendingPromotions: PromotionEvent[] = [];
  let synergiesThisClimb = 0;
  let clutchSavesThisClimb = 0;
  let divineFlowThisClimb = 0;
  const redraw = () => { titleFrame = -Infinity; pausedBackdropFresh = false; };

  let deskCareer = '';
  let stillTimer = 0;
  let climbCallback: RunCallback | undefined;
  const titleMemory: TitleVisitMemory = {};
  function ensureTitle() {
    const key = career.value.campaignClears.join(',');
    if (title && key !== deskCareer) disposeTitle();
    if (!title) {
      deskCareer = key;
      title = new TitleScene(career.value.campaignClears, cue => audio.menu.play(cue), titleMemory);
      const outfit = wardrobePreviewSkin ?? career.equippedSkin;
      title.setSkin(outfit, false, outfit === career.equippedSkin ? career.collection?.color : undefined);
      title.previewPowerFx(wardrobePreviewPowerFx ?? career.equippedPowerFx, false);
      title.previewEarthSkin(wardrobePreviewEarth, false);
      title.previewBoulderSkin(wardrobePreviewBoulder, false);
      title.previewNimbusSkin(wardrobePreviewNimbus, false);
      title.previewTetherSkin(wardrobePreviewTether, false);
      title.previewChronoSkin(wardrobePreviewChrono, false);
      title.previewShrine(wardrobePreviewShrine);
      title.setPrestigeHighlight(wardrobePrestigeActive);
      title.setWardrobePreview(wardrobePreviewActive);
      title.setReducedMotion(reducedMotion());
    }
    return title;
  }

  function disposeTitle() {
    window.clearTimeout(stillTimer);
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

  function buildCinematicContext(opts?: {
    isPreview?: boolean;
    isManualReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  }): CinematicContext {
    const careerState = career.value;
    const replay = Boolean(opts?.isManualReplay);

    const skinId = opts?.skinOverride ?? (replay ? careerState.equippedSkin : activeClimbSkin);
    return {
      skinId,
      pennant: !opts?.skinOverride && skinId === career.equippedSkin ? career.collection?.color : undefined,
      mountainsCleared: careerState.campaignClears.length,
      citations: careerState.unlockedCitations.slice(-4),
      totalMountains: LEVELS.length,
      totalShrines: careerState.totalShrines,
      totalDeaths: careerState.totalDeaths,
      totalSaves: careerState.totalClutchSaves,
      reducedMotion: opts?.forceReducedMotion || reducedMotion(),
      isPreview: Boolean(opts?.isPreview),
      isManualReplay: Boolean(opts?.isManualReplay),
    };
  }

  function playEndingCutscene(opts?: {
    onDone?: () => void;
    scene?: number;
    isPreview?: boolean;
    isReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  }) {
    const isCasualCampaign = sim.mode === 'casual' && !editor?.isPlaytesting && !activeCustomDoc && !activeCommunityCourse;
    const kind = opts?.isPreview ? 'preview' : opts?.isReplay ? 'replay' : 'closing';
    void storyDirector.playById(ENDING_CINEMATIC_ID, {
      kind,
      context: buildCinematicContext({
        isPreview: opts?.isPreview,
        isManualReplay: opts?.isReplay,
        skinOverride: opts?.skinOverride,
        forceReducedMotion: opts?.forceReducedMotion,
      }),
      startScene: opts?.scene ?? 0,
      restoreFocus: kind !== 'closing',
      isCasualCampaign,
      isEligible: careerEligible,
      onDone: () => {
        opts?.onDone?.();
      },
    });
  }

  let firstClearPhotoId: string | undefined;
  let preparedOpening: { levelId: string; mode: GameMode; def: CinematicDefinition } | null = null;

  function resetClimb(keepTutorialDismissed = false) {
    climbCallback = undefined;
    firstClearPhotoId = undefined;
    preparedOpening = null;
    requisition?.close();
    releaseCeremony();
    storyDirector.cancelAll();
    promotionCeremony.destroy();
    pendingPromotions = [];
    pause.setCutsceneActive(false);
    summitAt = null;
    skipSummitSummary = false;
    skipped3DFinale = false;
    summitHitstopMs = 0;
    climbUnlocked = [];
    synergiesThisClimb = 0;
    clutchSavesThisClimb = 0;
    divineFlowThisClimb = 0;
    acc = 0;
    last = performance.now();
    sim = makeSim();
    audio.prepareLevel(sim);
    renderer.setSim(sim);
    resetHud(keepTutorialDismissed);
    input.reset(sim);
    syncSprintAssist();
  }

  function setLevel(nextId: string) {
    closeEditorIfOpen();
    clearCustomCourse();
    restartWipe.cancel();
    input.paused = pause.paused;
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
    restartWipe.cancel();
    syncClimbSkin();
    resetClimb(true);
    pause.resume();
    input.paused = pause.paused;
  }

  function triggerRestart(opts?: {
    keepTutorialDismissed?: boolean;
    cue?: 'paper' | 'start';
    beforeReset?: () => void;
  }) {
    const wasPaused = pause.paused;
    audio.menu.play(opts?.cue ?? 'paper');
    input.reset();
    input.paused = true;
    restartWipe.run(() => {
      if (!pause.canRestart) {
        input.paused = pause.paused;
        return;
      }
      opts?.beforeReset?.();
      if (activeCommunityCourse) {
        void getCommunityService().recordAttempt(activeCommunityCourse.id).catch(() => {});
      }
      syncClimbSkin();
      resetClimb(opts?.keepTutorialDismissed ?? true);
      renderer.playRestartArrival();
      const awayPaused = settings.value.autoPause && (document.hidden || !document.hasFocus());
      if (wasPaused && !awayPaused) pause.resume(true);
      input.paused = pause.paused;
    });
  }

  function setDebugRun(nextLevelId: string, nextMode: GameMode, official: boolean) {
    closeEditorIfOpen();
    clearCustomCourse();
    restartWipe.cancel();
    input.paused = pause.paused;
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
    skipSummitSummary = false;
    acc = 0;
    pause.selectLevel(levelId);
    resetClimb();
    pause.resume();
  }

  const input = new Input(renderer, () => sim, () => {
    if (editor?.isEditing) return;
    if (editor?.isPlaytesting) {
      editor.restartPlaytest();
      return;
    }
    if (pause.canRestart) triggerRestart({ cue: 'paper' });
  });
  input.shouldBlockInput = (event) =>
    (event instanceof PointerEvent
      ? storyDirector.inputGuard.shouldBlockPointer(event)
      : storyDirector.inputGuard.shouldBlockKey(event)) ||
    Boolean(requisition?.open) ||
    renderer.isContextLost;
  input.reset(sim);
  if (tune) tunePanel = new tune.TunePanel(container, restart);

  async function openEditor(initialDoc?: CustomLevelDoc, initialRequest?: DocumentLoadRequest) {
    if (editor) {
      if (initialDoc) editor.loadDoc(initialDoc, initialRequest);
      return;
    }
    if (editorLoading) return;
    editorLoading = true;
    try {
      const { LevelEditorController } = await import('./editor/editor');
      releaseCeremony();
      storyDirector.cancelAll();
      promotionCeremony.destroy();
      pendingPromotions = [];
      pause.setCutsceneActive(false);
      hud.setCinemascope(false);
      restartWipe.cancel();
      clearTitleQuip();
      disposeTitle();
      clearCustomCourse();
      summitAt = null;
      skipSummitSummary = false;
      summitHitstopMs = 0;
      beatHitstopMs = beatSlowMoMs = beatSlowMoTotalMs = 0;
      recordEligible = false;
      careerEligible = false;
      pause.setEditorActive(true);
      input.reset();
      input.paused = true;
      audio.setMode('menu');
      editor = new LevelEditorController(
        {
          container,
          renderer,
          setPreviewSim: (previewSim) => {
            sim = previewSim;
            renderer.setSim(previewSim);
            debugTools?.bindSim(previewSim);
          },
          startPlaytest: ({ level, startX: testStartX, verify }) => {
            summitAt = null;
            skipSummitSummary = false;
            summitHitstopMs = 0;
            beatHitstopMs = beatSlowMoMs = beatSlowMoTotalMs = 0;
            acc = 0;
            last = performance.now();
            recordEligible = false;
            careerEligible = false;
            if (verify) {
              debugTimeScale = 1;
              debugFrozen = false;
            }
            const testSim = new Sim({
              level,
              startX: testStartX,
              seed: level.sprint?.seed ?? 1337,
              modifiers: level.rules?.ironGary ? { ironGary: true } : {},
              mode: 'casual',
              loadout: level.defaultLoadout,
              requisitionPool: level.rules?.allowedPowers && level.rules.allowedPowers.length > 0
                ? [...level.rules.allowedPowers]
                : [...ALL_POWERS],
            });
            if (!verify) {
              if (invincibleParam) testSim.debug.invincible = true;
              if (infFaithParam) testSim.debug.infiniteFaith = true;
            } else {
              testSim.debug.invincible = false;
              testSim.debug.infiniteFaith = false;
              testSim.debug.ignoreLures = false;
            }
            sim = testSim;
            renderer.setSim(sim);
            debugTools?.bindSim(sim);
            resetHud(true);
            input.reset(sim);
            pause.setEditorActive(false);
            pause.resume(true);
            input.paused = false;
            audio.setMode('climb');
          },
          stopPlaytest: (previewSim) => {
            summitAt = null;
            skipSummitSummary = false;
            summitHitstopMs = 0;
            beatHitstopMs = beatSlowMoMs = beatSlowMoTotalMs = 0;
            acc = 0;
            sim = previewSim;
            renderer.setSim(previewSim);
            debugTools?.bindSim(previewSim);
            pause.setEditorActive(true);
            input.reset();
            input.paused = true;
            audio.setMode('menu');
          },
          onExit: () => {
            editor = null;
            if (import.meta.env.DEV) {
              (window as unknown as { __editor?: unknown }).__editor = null;
            }
            pause.returnToTitle();
          },
          onCue: (cue) => audio.menu.play(cue),
        },
        initialDoc,
        initialRequest,
      );
      if (import.meta.env.DEV) {
        (window as unknown as { __editor?: unknown }).__editor = editor;
      }
    } catch (err) {
      console.error('Failed to open Field Architect:', err);
      pause.setEditorActive(false);
    } finally {
      editorLoading = false;
    }
  }

  const pause = new Pause(container, () => sim, settings, {
    onCue: cue => audio.menu.play(cue),
    onChange: (paused, audioMode) => {
      if (editor?.isEditing) {
        input.paused = true;
        return;
      }
      input.paused = paused || restartWipe.covering || storyDirector.isBusy;
      if (paused) input.reset(); // drop a half-finished gust drag
      audio.setMode(audioMode);
    },
    tuning,
    onRestart: () => {
      if (editor?.isPlaytesting) {
        pause.resume(true);
        editor.restartPlaytest();
        return;
      }
      triggerRestart({ cue: 'start' });
    },
    onSwitchOfficial: () => {
      mode = 'sprint';
      modifiers = { ironGary: true };
      recordEligible = freshEligible();
      careerEligible = recordEligible;
      triggerRestart({ cue: 'start' });
    },
    onNextLevel: setLevel,
    onArrival: ids => {
      if (!reducedMotion()) ensureTitle().desk?.welcome(ids);
      redraw();
    },
    onSouvenir: (index, activate) => {
      const scene = ensureTitle();
      if (activate) {
        scene.antics.wake();
        window.clearTimeout(stillTimer);
        if (reducedMotion()) stillTimer = window.setTimeout(() => {
          scene.desk?.resetToy();
          redraw();
        }, 2850);
      }
      scene.desk?.inspect(index, activate);
      redraw();
    },
    onArchives: async () => {
      const { openArchives } = await import('./ui/first-case');
      if (!titleIsActive() || storyDirector.isBusy || document.querySelector('dialog.first-case')) return;
      openArchives(career, storyDirector.registry, pause.getAllBests(), pause.getAllSprintBests(), (ids, done) => {
        const context = buildCinematicContext({ isManualReplay: true });
        const finish = (failed = false) => { redraw(); done(failed); };
        function play(index: number) {
          const id = ids[index];
          if (!id) { finish(); return; }
          void storyDirector.playById(id, {
            kind: 'replay', context: { ...context, fromPorch: ids[index - 1] === '006B' }, restoreFocus: false,
            hasNextFilm: index < ids.length - 1,
            onDone: () => play(index + 1),
            onSkip: () => finish(),
            onError: () => finish(true),
          });
        }
        play(0);
      }, () => audio.menu.play('paper'), { drawing: gardenDrawing, leaflet: gardenLeaflet, snapshot: gardenSnapshot });
    },
    onReplayEnding: () => {
      playEndingCutscene({ isReplay: true });
    },
    onOpenEditor: () => {
      if (activeCommunityCourse && !activeCommunityCourse.allowRemix) {
        void openEditor(undefined);
        return;
      }
      if (activeCustomDoc && activeCommunityCourse) {
        void openEditor(activeCustomDoc, {
          source: 'remix',
          origin: {
            courseId: activeCommunityCourse.id,
            shortCode: activeCommunityCourse.shortCode,
            title: activeCommunityCourse.title,
            author: activeCommunityCourse.author,
          },
        });
        return;
      }
      if (activeCustomDoc) {
        void openEditor(activeCustomDoc, { source: 'import' });
        return;
      }
      void openEditor(undefined);
    },
    onPlayCommunityCourse: (course) => startCommunityCourse(course),
    onRemixCommunityCourse: (course) => {
      void remixCommunityCourse(course);
    },
    onPrepareLevel: async (selected, chosenLevelId, onProgress, selectedMode, selectedLoadout, isCancelled) => {
      climbCallback = undefined;
      delete titleMemory.runCallback;
      preparedOpening = null;
      closeEditorIfOpen();
      clearCustomCourse();
      restartWipe.cancel();
      input.paused = pause.paused;
      clearTitleQuip();
      // Free the title diorama before allocating the new mountain's meshes.
      disposeTitle();
      levelId = resolveLevelId(chosenLevelId);
      climbStart = undefined;
      modifiers = selected;
      mode = selectedMode ?? 'casual';
      loadout = selectedLoadout
        ? career.sanitizeLoadout(selectedLoadout, levelId)
        : pause.getLoadout(levelId);
      recordEligible = freshEligible();
      careerEligible = recordEligible;
      summitAt = null;
      skipSummitSummary = false;
      summitHitstopMs = 0;
      climbUnlocked = [];
      pendingPromotions = [];
      synergiesThisClimb = 0;
      clutchSavesThisClimb = 0;
      divineFlowThisClimb = 0;
      acc = 0;
      syncClimbSkin();
      sim = makeSim();
      audio.prepareLevel(sim);
      onProgress(10, 0);
      await renderer.prepareSim(sim, onProgress, isCancelled);
      if (isCancelled?.()) return;
      const film = chapter();
      const willPlayOpening = Boolean(
        film && storyDirector.checkEligibility(film.intro, { isCasualCampaign: true, isEligible: true }).play,
      );
      if (willPlayOpening && film) {
        try {
          const openingDef = film.intro === '001A'
            ? (await import('./cinematics/foothills')).foothills(
                renderer.renderer,
                '001A',
                () => renderer.render(0, input, false, 1),
                prepTrack,
              )
            : await storyDirector.registry.resolve(film.intro);
          if (isCancelled?.()) return;
          if (openingDef) {
            if (openingDef.prepare) {
              await openingDef.prepare(buildCinematicContext(), new AbortController().signal);
            }
            if (isCancelled?.()) return;
            preparedOpening = { levelId: sim.level.id, mode: sim.mode, def: openingDef };
          }
        } catch {
          // Fall back to StoryDirector's normal async prepare + error recovery on Deploy.
        }
      } else {
        const climbTrack = trackForLevel(sim.level);
        if (climbTrack) void audio.prepareTrack(climbTrack);
      }
      resetHud();
      input.reset(sim);
      syncSprintAssist();
    },
    onDeploy: (selected, deployedLevelId, deployedMode, deployedLoadout) => {
      firstClearPhotoId = undefined;
      if (selected && deployedLevelId && deployedMode) {
        // Casual and Sprint share terrain + 3D world, so re-init only the lightweight Sim/HUD/atmosphere.
        modifiers = { ...selected };
        levelId = resolveLevelId(deployedLevelId);
        mode = deployedMode;
        if (deployedLoadout) loadout = career.sanitizeLoadout(deployedLoadout, levelId);
        recordEligible = freshEligible();
        careerEligible = recordEligible;
        summitAt = null;
        skipSummitSummary = false;
        summitHitstopMs = 0;
        climbUnlocked = [];
        synergiesThisClimb = 0;
        clutchSavesThisClimb = 0;
        divineFlowThisClimb = 0;
        acc = 0;
        syncClimbSkin();
        sim = makeSim();
        renderer.setSim(sim);
        resetHud();
        input.reset(sim);
        syncSprintAssist();
      }
      audio.prepareLevel(sim);
      last = performance.now();
      const film = chapter();
      const ready = film && preparedOpening &&
        preparedOpening.levelId === sim.level.id &&
        preparedOpening.mode === sim.mode &&
        preparedOpening.def.id === film.intro
        ? preparedOpening.def
        : null;
      preparedOpening = null;
      if (film) {
        const willPlay = storyDirector.checkEligibility(film.intro, { isCasualCampaign: true, isEligible: true }).play;
        if (willPlay && ready) {
          // Mount frame 0 synchronously under the fading loading overlay and lock endingPlaying before running.
          void storyDirector.playDefinition(
            { ...ready, prepare: undefined },
            { kind: 'opening', context: buildCinematicContext() },
          );
        } else if (willPlay) {
          audio.playEndingCutsceneMusic(null);
          if (film.intro !== '001A') {
            void storyDirector.playById(film.intro, { kind: 'opening', context: buildCinematicContext() });
          } else {
            void storyDirector.playLazy(
              '001A',
              async () => (await import('./cinematics/foothills')).foothills(
                renderer.renderer,
                '001A',
                () => renderer.render(0, input, false, 1),
                prepTrack,
              ),
              { kind: 'opening', context: buildCinematicContext() },
            );
          }
        }
      }
    },
    canRecordStory: () => freshEligible() && !editor?.isPlaytesting && !activeCustomDoc && !activeCommunityCourse,
    onTitle: () => {
      if (climbCallback) titleMemory.runCallback = climbCallback;
      climbCallback = undefined;
      firstClearPhotoId = undefined;
      preparedOpening = null;
      requisition?.close();
      releaseCeremony();
      storyDirector.cancelAll();
      promotionCeremony.destroy();
      pendingPromotions = [];
      pause.setCutsceneActive(false);
      closeEditorIfOpen();
      clearCustomCourse();
      restartWipe.cancel();
      input.paused = pause.paused;
      clearTitleQuip();
      disposeTitle();
      climbStart = undefined;
      modifiers = {};
      mode = 'casual';
      loadout = undefined;
      recordEligible = freshEligible();
      careerEligible = recordEligible;
      summitAt = null;
      skipSummitSummary = false;
      summitHitstopMs = 0;
      climbUnlocked = [];
      synergiesThisClimb = 0;
      clutchSavesThisClimb = 0;
      divineFlowThisClimb = 0;
      acc = 0;
      sim = makeSim();
      audio.prepareLevel(sim);
      resetHud();
      input.reset(sim);
      syncSprintAssist();
    },
    onOutfit: (poor) => {
      if (!reducedMotion() && wardrobePreviewActive) ensureTitle().antics.outfit(poor);
    },
    onShowcase: (yaw, tint) => {
      ensureTitle().setShowcase(yaw, tint);
      redraw();
    },
    onPreviewSkin: (skinId, active) => {
      wardrobePreviewActive = active;
      wardrobePreviewSkin = active ? skinId : null;
      title?.setWardrobePreview(active);
      title?.setSkin(skinId, false, skinId === career.equippedSkin ? career.collection?.color : undefined);
      redraw();
    },
    onPreviewPowerFx: (fxId, fireDemo, active) => {
      wardrobePreviewPowerFx = active ? fxId : null;
      title?.previewPowerFx(fxId, fireDemo && active);
      redraw();
    },
    onPreviewEarthSkin: (skinId, triggerAnim, active) => {
      wardrobePreviewEarth = active ? skinId : null;
      title?.previewEarthSkin(active ? skinId : null, triggerAnim && active);
      redraw();
    },
    onPreviewBoulderSkin: (skinId, triggerAnim, active) => {
      wardrobePreviewBoulder = active ? skinId : null;
      title?.previewBoulderSkin(active ? skinId : null, triggerAnim && active);
      redraw();
    },
    onPreviewNimbusSkin: (skinId, triggerAnim, active) => {
      wardrobePreviewNimbus = active ? skinId : null;
      title?.previewNimbusSkin(active ? skinId : null, triggerAnim && active);
      redraw();
    },
    onPreviewTetherSkin: (skinId, triggerAnim, active) => {
      wardrobePreviewTether = active ? skinId : null;
      title?.previewTetherSkin(active ? skinId : null, triggerAnim && active);
      redraw();
    },
    onPreviewChronoSkin: (skinId, triggerAnim, active) => {
      wardrobePreviewChrono = active ? skinId : null;
      title?.previewChronoSkin(active ? skinId : null, triggerAnim && active);
      redraw();
    },
    onPreviewShrine: (shrineId, active) => {
      wardrobePreviewShrine = active ? shrineId : null;
      title?.previewShrine(active ? shrineId : null);
      redraw();
    },
    onCelebrateLocker: (kind) => {
      const anchor = ensureTitle().celebrateLocker(kind);
      showTitleQuip(quipPicker.nextLocker(), anchor.screenX, anchor.screenY);
      redraw();
    },
    onPoseGary: () => {
      const anchor = ensureTitle().poseGary();
      showTitleQuip(quipPicker.next('gary'), anchor.screenX, anchor.screenY);
      redraw();
    },
    onTestPowerFx: (fxId) => {
      ensureTitle().previewPowerFx(fxId, true);
      redraw();
    },
    onTestPowerSkin: (subtab, skinId) => {
      const t = ensureTitle();
      if (subtab === 'earth') t.previewEarthSkin(skinId as EarthSkinId, true);
      else if (subtab === 'boulder') t.previewBoulderSkin(skinId as BoulderSkinId, true);
      else if (subtab === 'nimbus') t.previewNimbusSkin(skinId as NimbusSkinId, true);
      else if (subtab === 'chrono') t.previewChronoSkin(skinId as ChronoSkinId, true);
      else t.testTetherSkin(skinId as TetherSkinId);
      redraw();
    },
    onPrestigeHighlight: (active) => {
      wardrobePrestigeActive = active;
      title?.setPrestigeHighlight(active);
      redraw();
    },
  }, !skipTitle, explicitLevelId, career, explicitMode, explicitSprintOfficial);
  career.reconcile(pause.getAllBests(), pause.getAllSprintBests());
  let lastEquippedSkin: GarySkinId = career.equippedSkin;
  career.subscribe((state) => {
    if (!state.shuffleUnlocked || state.equippedSkin !== lastEquippedSkin) {
      activeClimbSkin = state.equippedSkin;
    }
    lastEquippedSkin = state.equippedSkin;
    renderer.setGarySkin(activeClimbSkin, activeClimbSkin === career.equippedSkin ? career.collection?.color : undefined);
    renderer.setPowerFxTheme(state.equippedPowerFx);
    renderer.setEarthSkin(state.equippedEarthSkin);
    renderer.setBoulderSkin(state.equippedBoulderSkin);
    renderer.setNimbusSkin(state.equippedNimbusSkin);
    renderer.setTetherSkin(state.equippedTetherSkin);
    renderer.setChronoSkin(state.equippedChronoSkin);
    renderer.setShrineMonument(state.equippedShrine);
    if (!wardrobePreviewActive) {
      title?.setSkin(state.equippedSkin, false, career.collection?.color);
      title?.previewPowerFx(state.equippedPowerFx, false);
    }
  });
  audio.setMode(pause.audioMode);

  // Speedrunners can skip the summit victory lap and open the summary on the next rendered frame (preserving Polaroid capture).
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (
        event.code === 'KeyE' &&
        !pause.paused &&
        !pause.onTitleScreen &&
        !pause.isLoading &&
        !restartWipe.covering &&
        !requisition?.open &&
        sim.audacity?.deskInRange
      ) {
        event.preventDefault();
        openRequisitionDesk();
        return;
      }
      if (
        summitAt !== null &&
        !endingCutscene.isOpen &&
        !promotionCeremony.isOpen &&
        !pause.paused &&
        !pause.onTitleScreen &&
        !pause.isLoading &&
        !restartWipe.covering &&
        (event.code === 'Space' || event.code === 'Enter')
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        skipAudacityFinale();
      }
    },
    true,
  );

  // A deliberate live skip dismisses the whole finale, including both closing reels.
  container.addEventListener('click', (event) => {
    if (
      summitAt === null ||
      !sim.won ||
      !sim.audacity ||
      endingCutscene.isOpen ||
      pause.paused ||
      pause.onTitleScreen ||
      pause.isLoading ||
      restartWipe.covering
    ) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, .debug-drawer, .tune-panel')) return;
    if (sim.now - summitAt >= 450) {
      skipAudacityFinale();
    }
  });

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
    storyDirector.registry.registerLazy(
      { id: 'DEV', title: 'Production showcase', duration: 194 },
      async () => (await import('./cinematics/showcase')).productionShowcase(renderer.renderer),
    );
    const tools = new mod.DebugTools({
      container,
      getSim: () => sim,
      getRenderer: () => renderer,
      taint: () => {
        recordEligible = false;
        careerEligible = false;
        editor?.markVerifyTainted();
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
      previewPromotion: (preset, forceReduced) => {
        recordEligible = false;
        careerEligible = false;
        playPromotionPreview(preset, forceReduced);
      },
      storyDirector,
      previewStory: ({ filmId, skinOverride, reducedMotion: forceReduced, startScene }) => {
        recordEligible = false;
        careerEligible = false;
        return storyDirector.playById(filmId, {
          kind: 'preview',
          context: buildCinematicContext({
            isPreview: true,
            skinOverride,
            forceReducedMotion: forceReduced,
          }),
          startScene: startScene ?? 0,
          restoreFocus: true,
        });
      },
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
  const titleIsActive = () => pause.onTitleScreen && titleLikeMenu() && !storyDirector.isBusy &&
    !document.querySelector('dialog[open]');
  const ndcFromClient = (clientX: number, clientY: number) => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((clientY - rect.top) / rect.height) * 2,
    };
  };
  let titleDrag: { kind: 'cloud' | 'pack' | 'gust'; pulling: boolean; id: number; x: number; y: number } | null = null;
  function cancelTitleDrag() {
    const drag = titleDrag;
    titleDrag = null;
    title?.releaseCloud();
    title?.releasePack(true);
    if (drag && pauseMenu?.hasPointerCapture(drag.id)) pauseMenu.releasePointerCapture(drag.id);
  }

  if (pauseMenu) {
    let wasOnTitle = titleLikeMenu();
    const syncTitleMenu = () => {
      const onTitle = titleLikeMenu();
      if (pauseMenu.dataset.view !== 'title') {
        title?.desk?.settle();
        title?.desk?.resetToy();
      }
      const leftTitle = wasOnTitle && !onTitle;
      wasOnTitle = onTitle;
      // Let touch drags blow gusts across the title backdrop without scrolling or pull-to-refresh.
      pauseMenu.style.touchAction = onTitle ? 'none' : '';
      if (!onTitle) {
        cancelTitleDrag();
        title?.antics.switchMenu();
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

  const wakeTitle = () => {
    if (titleIsActive()) title?.antics.wake();
  };
  container.addEventListener('pointerdown', wakeTitle, true);
  pauseMenu?.addEventListener('click', () => title?.desk?.settle(), true);
  container.addEventListener('pointermove', wakeTitle);
  container.addEventListener('focusin', wakeTitle);
  window.addEventListener('keydown', wakeTitle);

  container.addEventListener('pointermove', (event) => {
    if (titleDrag?.kind === 'cloud' && titleDrag.id === event.pointerId) {
      const point = ndcFromClient(event.clientX, event.clientY);
      if (point) title?.moveCloud(point.x, point.y);
      return;
    }
    if (titleDrag?.kind === 'pack' && titleDrag.id === event.pointerId) {
      if (!titleIsActive() || reducedMotion()) {
        cancelTitleDrag();
        return;
      }
      const dx = event.clientX - titleDrag.x;
      const dy = event.clientY - titleDrag.y;
      if (titleDrag.pulling || Math.hypot(dx, dy) >= 14) {
        if (!titleDrag.pulling) {
          titleDrag.pulling = true;
          pauseMenu?.setPointerCapture(event.pointerId);
          clearTitleQuip();
          title?.resetPointer();
        }
        const from = ndcFromClient(titleDrag.x, titleDrag.y);
        const to = ndcFromClient(event.clientX, event.clientY);
        if (from && to) title?.pullPack(to.x - from.x, to.y - from.y);
        return;
      }
    }
    if (event.pointerType !== 'mouse' || !titleIsActive() || reducedMotion()) return;
    if (event.target !== pauseMenu) {
      title?.resetPointer();
      return;
    }
    const ndc = ndcFromClient(event.clientX, event.clientY);
    if (ndc) ensureTitle().setPointer(ndc.x, ndc.y);
  });
  container.addEventListener('pointerleave', () => title?.resetPointer());

  pauseMenu?.addEventListener('pointerdown', (event) => {
    if (event.target !== pauseMenu || !titleIsActive() || !event.isPrimary || event.button !== 0 || titleDrag) return;
    const point = ndcFromClient(event.clientX, event.clientY);
    if (!point) return;
    const scene = ensureTitle();
    const kind = scene.canGrabPack(point.x, point.y) ? 'pack' :
      scene.beginCloudDrag(point.x, point.y) ? 'cloud' : 'gust';
    if (kind === 'cloud') pauseMenu.setPointerCapture(event.pointerId);
    titleDrag = { kind, pulling: false, id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  pauseMenu?.addEventListener('pointerup', (event) => {
    const drag = titleDrag;
    if (!drag || drag.id !== event.pointerId) return;
    titleDrag = null;
    if (drag.kind === 'cloud') {
      const point = ndcFromClient(event.clientX, event.clientY);
      if (point) title?.moveCloud(point.x, point.y);
      title?.releaseCloud();
      return;
    }
    if (drag.pulling) {
      title?.releasePack();
      return;
    }
    if (!titleIsActive() || event.target !== pauseMenu ||
        document.elementFromPoint(event.clientX,event.clientY) !== pauseMenu) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const dist = Math.hypot(dx, dy);
    const startNdc = ndcFromClient(drag.x, drag.y);
    if (!startNdc) return;
    if (dist < 14) {
      const endNdc = ndcFromClient(event.clientX, event.clientY) ?? startNdc;
      const logo = pauseMenu.querySelector('.title-logo')?.getBoundingClientRect();
      if (logo && pauseMenu.dataset.view === 'title' && !reducedMotion() &&
          event.clientX >= logo.left && event.clientX <= logo.right &&
          event.clientY >= logo.top && event.clientY <= logo.bottom) {
        ensureTitle().antics.logo();
        audio.menu.play('paper');
        return;
      }
      const hit = ensureTitle().poke(endNdc.x, endNdc.y);
      if (!hit) return;
      if (!hit.quiet && !activeQuip) {
        audio.menu.play('paper');
        showTitleQuip(quipPicker.next(hit.target, hit.garyReaction), hit.screenX, hit.screenY);
      }
      return;
    }
    if (reducedMotion()) return;
    const dirX = dx / dist;
    const dirY = -dy / dist;
    const strength = Math.min(1, dist / 220);
    const anchor = ensureTitle().gust(startNdc.x, startNdc.y, dirX, dirY, strength);
    if (strength > 0.6 && !activeQuip) {
      audio.menu.play('paper');
      showTitleQuip(quipPicker.nextGust(), anchor.screenX, anchor.screenY);
    }
  });
  const cancelCapturedDrag = (event: PointerEvent) => {
    if (event.pointerId === titleDrag?.id) cancelTitleDrag();
  };
  pauseMenu?.addEventListener('pointercancel', cancelCapturedDrag);
  pauseMenu?.addEventListener('lostpointercapture', cancelCapturedDrag);
  window.addEventListener('pointerup', cancelCapturedDrag);
  window.addEventListener('blur', cancelTitleDrag);

  const titleCoveredByOpaqueMenu = () => {
    const view = pauseMenu?.dataset.view;
    return view === 'levels' || view === 'challenges' || view === 'settings' || view === 'community';
  };

  function syncDisplayAndHud() {
    const s = settings.value;
    const rm = reducedMotion();
    container.classList.toggle('reduced-motion', rm);
    renderer.applyDisplaySettings({
      graphicsQuality: s.graphicsQuality,
      cartoonSplats: s.cartoonSplats,
      dangerLines: s.dangerLines,
      aimReticle: s.aimReticle,
      performanceOverlay: s.performanceOverlay,
      reducedMotion: rm,
    });
    const boulderLabel = s.keybinds.boulder === 'f' && !Object.values(s.keybinds).includes(' ')
      ? 'Space'
      : formatKeyLabel(s.keybinds.boulder);
    hud.applySettings({
      hudControls: s.hudControls,
      reducedMotion: rm,
      earthLabel: formatKeyLabel(s.keybinds.earth),
      boulderLabel,
      swapMousePowers: s.swapMousePowers,
    });
    if (rm) title?.resetPointer(true);
    title?.setReducedMotion(rm);
  }

  settings.subscribe((s) => {
    audio.setMix({
      master: s.muted ? 0 : s.masterVolume,
      music: s.musicVolume,
      sfx: s.sfxVolume,
      voice: s.voiceVolume,
    });
    setScreenShake(s.screenShake);
    syncDisplayAndHud();
    input.applySettings({
      keybinds: s.keybinds,
      swapMousePowers: s.swapMousePowers,
      touchHandedness: s.touchHandedness,
    });
    syncSprintAssist();
    redraw();
  });
  window.addEventListener('resize', redraw);
  document.addEventListener('visibilitychange', redraw);
  reduce.addEventListener('change', () => {
    syncDisplayAndHud();
    redraw();
  });

  function showCitationUnlocks(ids: readonly CitationId[]) {
    for (const id of ids) {
      const citation = CITATIONS.find((entry) => entry.id === id);
      if (!citation) continue;
      hud.showCitationToast(citation, citationTrophyLabel(citation));
    }
  }

  function handleSimEvents(events: SimEvent[]) {
    for (const event of events) {
      if (event.type === 'synergy') synergiesThisClimb++;
      else if (event.type === 'clutchSave') clutchSavesThisClimb++;
      else if (event.type === 'devotion' && event.tier === 3 && event.streak === SKILL.devotionTier3) {
        divineFlowThisClimb++;
      }
    }
    const eligible = careerEligible;
    if (eligible) {
      for (const event of events) {
        if (event.type === 'win') climbCallback = undefined;
        else if (event.type === 'death') {
          if (event.kind === 'mauled') climbCallback = 'bear';
          else if (event.kind === 'scorched' || event.kind === 'toasted') climbCallback = 'heat';
          else if (event.kind === 'smitten' || event.kind === 'flattened' || event.kind === 'stamped') climbCallback = 'sky';
          else if (event.kind === 'snowballed') climbCallback = 'snow';
          else climbCallback = undefined;
        }
      }
      const midUnlocked = career.recordSimEvents(events, sim.level.id);
      if (midUnlocked.length) {
        climbUnlocked = [...new Set([...climbUnlocked, ...midUnlocked])];
        showCitationUnlocks(midUnlocked);
      }
      for (const usedPower of castPowersFromEvents(events)) {
        career.markPowerUsed(usedPower);
      }
    }
    if (events.some((event) => event.type === 'sprintReset')) {
      triggerRestart({ cue: 'paper' });
      return;
    }
    // Keep the death animation, then give Iron Gary a clean clock, world and review. Reset before replaying
    // events so setSim's fx.clear() doesn't immediately wipe the corpse-poof and resurrection-beam VFX.
    if ((modifiers.ironGary || sim.modifiers.ironGary) && events.some((event) => event.type === 'respawn')) {
      if (editor?.isPlaytesting) {
        editor.restartPlaytest();
        return;
      }
      resetClimb();
    }
    renderer.onEvents(events);
    hud.onEvents(events, sim.now, sim);
    audio.update(sim, events);
    audio.onEvents(events, sim);
    if (!reducedMotion()) {
      for (const event of events) {
        if (event.type === 'sunBoop' && (event.style === 'superBoop' || event.style === 'cosmicDunk')) {
          summitHitstopMs = Math.max(
            summitHitstopMs,
            event.style === 'superBoop' ? SUMMIT.superBoopHitstopMs : SUMMIT.superBoopHitstopMs * 0.65,
          );
        } else if (event.type === 'resortBeat' && sim.mode === 'casual') {
          if (event.kind === 'chairSnap') {
            beatHitstopMs = Math.max(beatHitstopMs, 65);
            beatSlowMoMs = beatSlowMoTotalMs = 360;
          } else if (event.kind === 'flipLaunch' && (event.intensity ?? 0) >= 1) {
            beatSlowMoMs = beatSlowMoTotalMs = 320;
          } else if (event.kind === 'avalancheStart') {
            beatHitstopMs = Math.max(beatHitstopMs, 45);
          } else if (event.kind === 'finishGate') {
            beatHitstopMs = Math.max(beatHitstopMs, 50);
          }
        }
      }
    }
    if (events.some((event) => event.type === 'win')) {
      if (editor?.isPlaytesting) {
        editor.onSimEvents(events, sim);
        return;
      }
      if (activeCommunityCourse && !debugTools?.tainted) {
        const courseRef = activeCommunityCourse;
        const timeMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
        void getCommunityService()
          .recordClear(courseRef.id, { timeMs, deaths: sim.deaths, loadout: sim.loadout })
          .then((res) => {
            if (activeCommunityCourse?.id === courseRef.id) {
              activeCommunityCourse.plays = res.plays;
              activeCommunityCourse.clears = res.clears;
              activeCommunityCourse.clearedByMe = true;
              activeCommunityCourse.myBestTimeMs = res.bestTimeMs;
              pause.setActiveCommunityCourse(activeCommunityCourse);
            }
          })
          .catch(() => {});
      }
      // Official Sprint medals must be persisted before Sprint prestige Citations read the records.
      pause.recordClimb(recordEligible);
      let winUnlocked: CitationId[] = [];
      let winPayout: ClimbStarPayout | null = null;
      let winPromotions: PromotionEvent[] = [];
      let isFirstCampaignClear = false;
      const preWinGoldStars = career.goldStars;
      if (eligible) {
        const elapsedMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
        const shiftReview = sim.mode === 'casual'
          ? performanceReview(
              {
                elapsedMs,
                deaths: sim.deaths,
                friendlyFireDeaths: sim.friendlyFireDeaths,
                shrines: sim.shrines.length,
              },
              sim.level.review,
            )
          : null;
        const result = career.recordWin({
          levelId: sim.level.id,
          deaths: sim.deaths,
          loadout: sim.loadout,
          modifiers: sim.modifiers,
          bestDevotionStreak: sim.bestDevotionStreak,
          sprintRecords: pause.getAllSprintBests(),
          allLevelIds: LEVELS.map((level) => level.id),
          shrinesBuilt: sim.shrines.length,
          synergiesCount: synergiesThisClimb,
          clutchSavesCount: clutchSavesThisClimb,
          mode: sim.mode,
          officialSprint: sim.officialSprint && recordEligible,
          shiftReviewStars: shiftReview?.shiftBonusStars,
          shiftReviewLabel: shiftReview?.verdict,
          divineFlowRecordedMidRun: divineFlowThisClimb > 0,
        });
        winUnlocked = result.newlyUnlocked;
        winPayout = result.payout;
        winPromotions = result.promotions;
        isFirstCampaignClear = result.isFirstCampaignClear;
        firstClearPhotoId = isFirstCampaignClear ? sim.level.id : undefined;
      }
      const newlyAffordable = eligible ? collectAffordableItems(career.value, preWinGoldStars) : [];
      const allClimbUnlocks = [...new Set([...climbUnlocked, ...winUnlocked])];
      pendingPromotions = winPromotions;
      pause.setLatestUnlocks(allClimbUnlocks, winPayout, winPromotions, {
        isFirstCampaignClear,
        newlyAffordable,
      });
      showCitationUnlocks(winUnlocked);
      liveTail = false;
      renderer.holdPorch = eligibleCampaignClimb() && !!sim.audacity &&
        storyDirector.checkEligibility('006B', { isCasualCampaign: true, isEligible: true }).play;
      // Pre-fetch the closing cinematic module during the summit victory lap so the transition is hitch-free.
      const winFilm = chapter();
      if (winFilm && storyDirector.checkEligibility(winFilm.ending, { isCasualCampaign: true, isEligible: true }).play) {
        void storyDirector.registry.resolve(winFilm.ending).catch(() => {});
      }
      if (sim.audacity) {
        void audio.prepareEnding();
        if (storyDirector.checkEligibility(ENDING_CINEMATIC_ID, { isCasualCampaign: true, isEligible: true }).play) {
          void storyDirector.registry.resolve(ENDING_CINEMATIC_ID).catch(() => {});
        }
      }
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
    let simScale = debugTimeScale;
    if (beatSlowMoMs > 0 && beatSlowMoTotalMs > 0) {
      const progress = 1 - beatSlowMoMs / beatSlowMoTotalMs;
      simScale *= 0.42 + 0.58 * progress;
      beatSlowMoMs = Math.max(0, beatSlowMoMs - dt * 1000);
    }
    acc += dt * 1000 * simScale;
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
    if (renderer.isContextLost) return;
    if (titleCoveredByOpaqueMenu() && Number.isFinite(titleFrame)) {
      // Keep the frozen title frame behind dimmed modals (redrawing once on resize) without burning 30 fps.
      return;
    }
    const elapsed = t - titleFrame;
    const reduced = reduce.matches || settings.value.reducedMotion;
    if (document.hidden || (reduced && Number.isFinite(titleFrame)) || (Number.isFinite(titleFrame) && elapsed < 33)) {
      return;
    }
    const scene = ensureTitle();
    const seconds = Number.isFinite(titleFrame) ? elapsed / 1000 : 0;
    const active = titleIsActive();
    if (!active && (titleDrag || scene.antics.trick || scene.antics.story || scene.antics.callback)) {
      cancelTitleDrag();
      scene.antics.switchMenu();
      scene.resetPointer(true);
      clearTitleQuip();
    }
    const dt = Math.min(0.1, seconds);
    scene.render(renderer.renderer, dt, active ? dt : 0, active);
    for (const id of scene.antics.discoveries) {
      if (career.recordIncident(id)) scene.antics.line = 'marmot suit unlocked!!';
    }
    scene.antics.discoveries.clear();
    const quip = scene.takeQuip();
    if (quip && active) showTitleQuip(quip.line, quip.screenX, quip.screenY);
    renderer.recordFrame();
    titleFrame = t;
  }

  function frame(t: number) {
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
    if (editor?.isEditing) {
      if (title) disposeTitle();
      titleFrame = -Infinity;
      renderer.render(dt, input, true, 1);
      editor.frame();
      debugTools?.frame();
      requestAnimationFrame(frame);
      return;
    }
    if (storyDirector.currentOwner === 'film') {
      debugTools?.frame();
      requestAnimationFrame(frame);
      return;
    }
    let review = false;
    const blocked =
      pause.paused ||
      restartWipe.covering ||
      Boolean(requisition?.open) ||
      promotionCeremony.isOpen ||
      renderer.isContextLost;
    if (!blocked) {
      if (summitHitstopMs > 0 || beatHitstopMs > 0) {
        summitHitstopMs = Math.max(0, summitHitstopMs - dt * 1000);
        beatHitstopMs = Math.max(0, beatHitstopMs - dt * 1000);
      } else {
        tickSimulation(dt);
      }
      // Let him have his moment at the sun before the summary covers it.
      // Sim time, so pausing during it waits too.
      if (skipSummitSummary) {
        skipSummitSummary = false;
        summitHitstopMs = 0;
        beatHitstopMs = beatSlowMoMs = beatSlowMoTotalMs = 0;
        review = true;
      } else if (summitAt !== null && (sim.summitReadyForSummary ||
          // Keep the photo at the star shower. Only the short live fallback continues to the Moon.
          (!liveTail && sim.audacity?.sun.porchPhase === 'beaming' && sim.now - sim.audacity.sun.porchPhaseAt >= 1200) ||
          (liveTail && sim.audacity?.sun.porchPhase === 'moonSpot' && sim.now - sim.audacity.sun.porchPhaseAt >= 1450))) {
        summitAt = null;
        summitHitstopMs = 0;
        beatHitstopMs = beatSlowMoMs = beatSlowMoTotalMs = 0;
        review = true;
      }
    }
    if (pause.onTitleScreen) {
      pausedBackdropFresh = false;
      renderTitle(t);
    } else if (pause.isLoading) {
      pausedBackdropFresh = false;
      if (title) disposeTitle();
      titleFrame = -Infinity;
    } else {
      if (title) disposeTitle();
      titleFrame = -Infinity;
      const staticPause = blocked && !restartWipe.covering && !review && !debugTools;
      const viewRev = renderer.viewRevision;
      if (!staticPause || !pausedBackdropFresh || pausedBackdropViewRev !== viewRev) {
        renderer.render(blocked ? 0 : dt, input, false, acc / TICK_MS);
        hud.update(sim, renderer, input);
        pausedBackdropFresh = staticPause;
        pausedBackdropViewRev = viewRev;
      }
      if (!blocked && eligibleCampaignClimb() && sim.gary.alive && !sim.won) {
        let discovered = false;
        for (const { id } of renderer.visibleDiscoveries()) {
          if (career.recordDiscovery(id)) discovered = true;
        }
        if (discovered && !sim.inPeril) audio.playCutsceneCue('shutter');
      }
      if (!blocked && renderer.footContact) audio.footstep(sim, renderer.footContact.x);
      if (review) {
        const isAudacityFinale = sim.level.id === 'mt-audacity' && !editor?.isPlaytesting;
        const skipFinale = skipped3DFinale;
        skipped3DFinale = false;
        const photoId = firstClearPhotoId === sim.level.id && career.value.campaignClears.includes(firstClearPhotoId)
          ? firstClearPhotoId : undefined;
        firstClearPhotoId = undefined;
        const ceremonyPromotions = pendingPromotions;
        pendingPromotions = [];
        if (isAudacityFinale) {
          if (!liveTail) pause.captureSummaryPhoto(renderer.canvas, renderer.garyHeadScreen(), photoId);
          const fromPorch = renderer.holdPorch;
          renderer.holdPorch = false;
          const finish = () => {
            audio.setMode('summary');
            pause.openSummary();
          };
          const fallback = () => {
            if (!sim.audacity || sim.summitReadyForSummary) return finish();
            liveTail = true;
            summitAt = sim.now;
          };
          if (liveTail || skipFinale || !eligibleCampaignClimb()) {
            finish();
          } else {
            const context = buildCinematicContext();
            void storyDirector.playById('006B', {
              kind: 'closing', context, onSkip: fallback, onError: fallback,
              onDone: () => {
                const showEnding = storyDirector.checkEligibility('006C', { isCasualCampaign: true, isEligible: true }).play;
                void storyDirector.playById('006C', {
                  kind: 'closing', context: { ...context, fromPorch },
                  onDone: showEnding || fromPorch ? finish : fallback,
                  onError: fallback,
                });
              },
            });
          }
        } else if (chapter() || buildCeremonyPayload(ceremonyPromotions)) {
          hud.setCinemascope(false);
          pause.captureSummaryPhoto(renderer.canvas, renderer.garyHeadScreen(), photoId);
          audio.setMode('summary');
          function finishClimb(skipIntroAct = false) {
            if (!buildCeremonyPayload(ceremonyPromotions)) {
              pause.openSummary();
              return;
            }
            releaseCeremonyOwner = storyDirector.beginCeremony(() => promotionCeremony.destroy());
            const done = () => {
              releaseCeremony();
              last = performance.now();
              pause.openSummary();
            };
            if (!promotionCeremony.play(ceremonyPromotions, done, { skipIntroAct })) done();
          }
          const film = chapter();
          if (film) {
            let stamped = false;
            const unsubscribe = storyDirector.subscribeState(state => {
              if (state) stamped = state.time >= film.handoff;
              else unsubscribe();
            });
            void storyDirector.playById(film.ending, {
              kind: 'closing', context: buildCinematicContext(),
              onDone: () => { unsubscribe(); finishClimb(stamped); },
              onError: () => { unsubscribe(); finishClimb(); },
            });
          } else finishClimb();
        } else {
          hud.setCinemascope(false);
          pause.showSummary(renderer.canvas, renderer.garyHeadScreen(), photoId);
        }
      }
    }
    debugTools?.frame();
    requestAnimationFrame(frame);
  }
  if (editorRequested) {
    const editorRequest: DocumentLoadRequest | undefined = activeCustomDoc
      ? activeCommunityCourse
        ? {
            source: 'remix',
            origin: {
              courseId: activeCommunityCourse.id,
              shortCode: activeCommunityCourse.shortCode,
              title: activeCommunityCourse.title,
              author: activeCommunityCourse.author,
            },
          }
        : { source: 'import' }
      : undefined;
    await openEditor(activeCustomDoc ?? undefined, editorRequest);
  } else if (activeCustomDoc && activeCommunityCourse && customBannerMod) {
    pause.setActiveCommunityCourse(activeCommunityCourse);
    await mountCommunityBanner(activeCustomDoc, activeCommunityCourse);
    void getCommunityService().recordAttempt(activeCommunityCourse.id).catch(() => {});
  } else if (activeCustomDoc && customBannerMod) {
    const docForBanner = activeCustomDoc;
    customBanner = new customBannerMod.CustomCourseBanner({
      container,
      doc: docForBanner,
      onOpenInArchitect: () => {
        void openEditor(docForBanner, { source: 'import' });
      },
    });
  } else if (customDecodeError && customBannerMod) {
    customBannerMod.showCustomDecodeError(container, customDecodeError);
  }

  if (skipTitle && !editorRequested) await renderer.ensureMountainView(sim);
  if (previewScore) await previewScore;
  last = performance.now();
  requestAnimationFrame(frame);

  // Paint the first title/gameplay WebGL frame underneath before crossing over from the boot card.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  dismissBootScreen(bootScreen, reducedMotion());

  if (endingRequested && !editorRequested) {
    playEndingCutscene({ isPreview: true });
  } else if (promotionPreviewPreset && !editorRequested) {
    playPromotionPreview(promotionPreviewPreset, params.has('reduced'));
  }

  // Handle for automated playtests and debugging from the console.
  (window as unknown as { __game: unknown }).__game = {
    get sim() {
      return sim;
    },
    get debug() {
      return debugTools;
    },
    get editor() {
      return editor;
    },
    storyDirector,
    endingCutscene,
    playEndingCutscene,
    promotionCeremony,
    playPromotionPreview,
    openEditor,
    renderer,
    pause,
    settings,
    career,
    setLevel,
    worldToScreen: (x: number, y: number) => renderer.worldToScreen(x, y),
  };
}

void boot();

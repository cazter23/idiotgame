import { GameAudio } from './audio/game-audio';
import { resolveLevelId } from './sim/level';
import { Sim, type Modifiers } from './sim/sim';
import { TICK_MS } from './sim/config';
import { preloadAssets } from './render/assets';
import { setScreenShake } from './render/fx';
import { TitleScene } from './render/title-scene';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { Input } from './ui/input';
import { Pause } from './ui/pause';
import { formatKeyLabel, SettingsStore } from './ui/settings';
import { applySavedTuning, TunePanel } from './ui/tune';

// Dev shortcuts: ?level=<id> picks a mountain; ?at=2400 starts Gary further up; ?tune opens the tuning panel.
const params = new URLSearchParams(location.search);
const explicitLevelId = params.get('level');
const initialLevelId = resolveLevelId(explicitLevelId);
const startX = Number(params.get('at')) || undefined;
const tuning = params.has('tune');
const skipTitle = params.has('at') || params.has('level') || tuning;
/** How long Gary celebrates at the sun before the summary comes up. */
const SUMMIT_CELEBRATION_MS = 2500;
if (tuning) applySavedTuning(); // before the first Sim, so saved sizes apply too

const container = document.getElementById('game')!;

async function boot() {
  const loading = document.createElement('div');
  loading.textContent = 'Loading…';
  Object.assign(loading.style, {
    position: 'absolute',
    inset: '0',
    display: 'grid',
    placeItems: 'center',
    font: '800 24px/1 "Trebuchet MS", system-ui, sans-serif',
    color: '#fff8e8',
    textShadow: '0 2px 6px rgba(20, 26, 40, 0.55)',
    background: 'linear-gradient(#79bde8, #bfe6ff)',
    zIndex: '50',
  });
  container.appendChild(loading);

  const displayFont = new FontFace('Lilita', `url("${import.meta.env.BASE_URL}assets/google-fonts/LilitaOne-Regular.ttf")`, { display: 'swap' });
  const bodyFont = new FontFace('Nunito', `url("${import.meta.env.BASE_URL}assets/heaven/nunito-latin-800-normal.woff2")`, { weight: '800', display: 'swap' });
  document.fonts.add(displayFont);
  document.fonts.add(bodyFont);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const settings = new SettingsStore(reduce.matches);
  const audio = new GameAudio();
  await Promise.all([
    preloadAssets(),
    displayFont.load().catch(() => undefined),
    bodyFont.load().catch(() => undefined),
  ]);
  loading.remove();

  let levelId = initialLevelId;
  let climbStart = startX;
  let recordEligible = !startX && !tuning;
  let modifiers: Modifiers = {};
  let sim = new Sim({ levelId, startX: climbStart, modifiers });
  const renderer = new Renderer(container, sim);
  const hud = new Hud(container);
  hud.reset(sim);

  /** When Gary reached the sun (sim time), while he celebrates before the summary comes up. */
  let summitAt: number | null = null;
  function resetClimb(keepTutorialDismissed = false) {
    summitAt = null;
    acc = 0;
    sim = new Sim({ levelId, startX: climbStart, modifiers });
    renderer.setSim(sim);
    hud.reset(sim, keepTutorialDismissed);
    input.reset();
  }
  function setLevel(nextId: string) {
    levelId = resolveLevelId(nextId);
    climbStart = undefined;
    recordEligible = !tuning;
    pause.selectLevel(levelId);
    resetClimb();
  }
  function restart() {
    resetClimb(true);
    pause.resume();
  }
  const input = new Input(renderer, () => sim, () => {
    if (pause.canRestart) restart();
  });
  if (tuning) new TunePanel(container, restart);

  // Fixed-timestep simulation, rendered every animation frame.
  let last = performance.now();
  let acc = 0;

  let title: TitleScene | undefined;
  const pause = new Pause(container, () => sim, settings, {
    onCue: cue => audio.menu.play(cue),
    onChange: (paused, audioMode) => {
      input.paused = paused;
      if (paused) input.reset(); // drop a half-finished gust drag
      audio.setMode(audioMode);
    },
    tuning,
    onRestart: restart,
    onNextLevel: setLevel,
    onStart: (selected, chosenLevelId, still) => {
      if (still) {
        // Copy in the same turn as the draw. WebGL discards the buffer after compositing.
        title ??= new TitleScene();
        title.render(renderer.renderer, 0);
        still.width = renderer.canvas.width;
        still.height = renderer.canvas.height;
        still.getContext('2d')?.drawImage(renderer.canvas, 0, 0);
      }
      levelId = resolveLevelId(chosenLevelId);
      climbStart = undefined;
      modifiers = selected;
      recordEligible = !tuning;
      resetClimb();
    },
    onTitle: () => {
      climbStart = undefined;
      modifiers = {};
      recordEligible = !tuning;
      resetClimb();
    },
  }, !skipTitle, explicitLevelId);
  audio.setMode(pause.audioMode);

  let titleFrame = -Infinity;
  const redraw = () => { titleFrame = -Infinity; };
  settings.subscribe((s) => {
    audio.setMix({
      master: s.muted ? 0 : s.masterVolume,
      music: s.musicVolume,
      sfx: s.sfxVolume,
      voice: s.voiceVolume,
    });
    setScreenShake(s.screenShake);
    container.classList.toggle('reduced-motion', s.reducedMotion);
    renderer.applyDisplaySettings({
      graphicsQuality: s.graphicsQuality,
      cartoonSplats: s.cartoonSplats,
      dangerLines: s.dangerLines,
      aimReticle: s.aimReticle,
      performanceOverlay: s.performanceOverlay,
    });
    const boulderLabel = s.keybinds.boulder === 'f' && !Object.values(s.keybinds).includes(' ')
      ? 'Space'
      : formatKeyLabel(s.keybinds.boulder);
    hud.applySettings({
      hudControls: s.hudControls,
      reducedMotion: s.reducedMotion,
      earthLabel: formatKeyLabel(s.keybinds.earth),
      boulderLabel,
      swapMousePowers: s.swapMousePowers,
    });
    input.applySettings({
      keybinds: s.keybinds,
      swapMousePowers: s.swapMousePowers,
      touchHandedness: s.touchHandedness,
    });
    redraw();
  });
  window.addEventListener('resize', redraw);
  document.addEventListener('visibilitychange', redraw);
  reduce.addEventListener('change', redraw);

  function frame(t: number) {
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
    let review = false;
    if (!pause.paused) {
      acc += dt * 1000;
      let ticks = 0;
      const wasWon = sim.won;
      while (acc >= TICK_MS && ticks < 6) {
        sim.tick();
        acc -= TICK_MS;
        ticks++;
        if (sim.won && !wasWon) break; // stop on the winning tick, so the climb time is exact
      }
      if (acc >= TICK_MS) acc %= TICK_MS; // Keep the fractional tick even after a slow frame.
      const events = sim.drainEvents();
      renderer.onEvents(events);
      hud.onEvents(events, sim.now);
      audio.update(sim, events);
      if (events.some((event) => event.type === 'win')) {
        pause.recordClimb(recordEligible);
        summitAt = sim.now;
      }
      // Keep the death animation, then give Iron Gary a clean clock, world and review.
      if (modifiers.ironGary && events.some((event) => event.type === 'respawn')) resetClimb();
      // Let him have his moment at the sun (arms up, "hi sun!!!") before the summary covers it.
      // Sim time, so pausing during it waits too.
      if (summitAt !== null && sim.now - summitAt >= SUMMIT_CELEBRATION_MS) {
        summitAt = null;
        review = true;
      }
    }
    if (pause.onTitleScreen) {
      const elapsed = t - titleFrame;
      const reduced = reduce.matches || settings.value.reducedMotion;
      if (!document.hidden && (!Number.isFinite(titleFrame) || (!reduced && elapsed >= 33))) {
        title ??= new TitleScene();
        title.render(renderer.renderer, Number.isFinite(titleFrame) ? Math.min(.1, elapsed / 1000) : 0);
        renderer.recordFrame();
        titleFrame = t;
      }
    } else {
      titleFrame = -Infinity;
      renderer.render(pause.paused ? 0 : dt, input, false, acc / TICK_MS);
      hud.update(sim, renderer, input);
      if (review) pause.showSummary(renderer.canvas, renderer.garyHeadScreen());
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Handle for automated playtests and debugging from the console.
  (window as unknown as { __game: unknown }).__game = {
    get sim() {
      return sim;
    },
    renderer,
    pause,
    settings,
    setLevel,
    worldToScreen: (x: number, y: number) => renderer.worldToScreen(x, y),
  };
}

void boot();

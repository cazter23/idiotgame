import { GameAudio } from './audio/game-audio';
import { Sim, type Modifiers } from './sim/sim';
import { TICK_MS } from './sim/config';
import { preloadAssets } from './render/assets';
import { setScreenShake } from './render/fx';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { Input } from './ui/input';
import { Pause } from './ui/pause';
import { applySavedTuning, TunePanel } from './ui/tune';

// Dev shortcuts: ?at=2400 starts Gary further up the mountain; ?tune opens the tuning panel.
const params = new URLSearchParams(location.search);
const startX = Number(params.get('at')) || undefined;
const tuning = params.has('tune');
const skipTitle = params.has('at') || tuning;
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

  const displayFont = new FontFace('Lilita', `url("${import.meta.env.BASE_URL}assets/google-fonts/LilitaOne-Regular.ttf")`, {display: 'swap'});
  document.fonts.add(displayFont);
  const audio = new GameAudio(container);
  await preloadAssets();
  loading.remove();

  let climbStart = startX;
  let recordEligible = !skipTitle;
  let modifiers: Modifiers = {};
  let sim = new Sim({ startX: climbStart, modifiers });
  const renderer = new Renderer(container, sim);
  const hud = new Hud(container);

  /** When Gary reached the sun (sim time), while he celebrates before the summary comes up. */
  let summitAt: number | null = null;
  function resetClimb() {
    summitAt = null;
    sim = new Sim({ startX: climbStart, modifiers });
    renderer.setSim(sim);
    hud.reset();
    input.reset();
  }
  function restart() {
    resetClimb();
    pause.resume();
  }
  const input = new Input(renderer, () => sim, () => {
    if (pause.canRestart) restart();
  });
  if (tuning) new TunePanel(container, restart);

  // Fixed-timestep simulation, rendered every animation frame.
  let last = performance.now();
  let acc = 0;

  const pause = new Pause(container, () => sim, {
    onChange: (paused) => {
      input.paused = paused;
      if (paused) input.reset(); // drop a half-finished gust drag
      audio.setPaused(paused);
      acc = 0; // pick up exactly where we stopped
    },
    tuning,
    onRestart: restart,
    onStart: (selected) => {
      modifiers = selected;
      resetClimb();
    },
    onTitle: () => {
      climbStart = undefined;
      modifiers = {};
      recordEligible = !tuning;
      resetClimb();
    },
    onScreenShake: setScreenShake,
  }, !skipTitle);

  function frame(t: number) {
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
    last = t;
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
      if (ticks === 6) acc = 0; // way behind (tab was hidden): don't spiral
      const events = sim.drainEvents();
      renderer.onEvents(events);
      hud.onEvents(events);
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
        pause.showSummary();
      }
    }
    // Animate the title diorama while the simulation waits for Start. Other menus freeze the scene.
    renderer.render(pause.paused && !pause.onTitleScreen ? 0 : dt, input, pause.onTitleScreen);
    hud.update(sim, renderer, input);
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
    worldToScreen: (x: number, y: number) => renderer.worldToScreen(x, y),
  };
}

void boot();

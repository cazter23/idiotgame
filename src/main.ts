import { Sim } from './sim/sim';
import { TICK_MS } from './sim/config';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { Input } from './ui/input';
import { applySavedTuning, TunePanel } from './ui/tune';

// Dev shortcuts: ?at=2400 starts Gary further up the mountain; ?tune opens the tuning panel.
const params = new URLSearchParams(location.search);
const startX = Number(params.get('at')) || undefined;
const tuning = params.has('tune');
if (tuning) applySavedTuning(); // before the first Sim, so saved sizes apply too

const container = document.getElementById('game')!;
let sim = new Sim({ startX });
const renderer = new Renderer(container, sim);
const hud = new Hud(container);

function restart() {
  sim = new Sim({ startX });
  renderer.setSim(sim);
  hud.reset();
  input.reset();
}
const input = new Input(renderer, () => sim, restart);
if (tuning) new TunePanel(container, restart);

// Fixed-timestep simulation, rendered every animation frame.
let last = performance.now();
let acc = 0;
function frame(t: number) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  acc += dt * 1000;
  let ticks = 0;
  while (acc >= TICK_MS && ticks < 6) {
    sim.tick();
    acc -= TICK_MS;
    ticks++;
  }
  if (ticks === 6) acc = 0; // way behind (tab was hidden): don't spiral
  const events = sim.drainEvents();
  renderer.onEvents(events);
  hud.onEvents(events, sim);
  renderer.render(dt, input);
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
  worldToScreen: (x: number, y: number) => renderer.worldToScreen(x, y),
};

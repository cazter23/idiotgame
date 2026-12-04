# Keep Gary Alive

You are a junior god. Your one mortal, Gary, wants to climb a mountain and touch the sun.
Gary is very, very dumb. Everything on the way up is something Gary wants to hug, catch,
dive into or jump after. Keep him alive.

**Play it: https://cazter23.github.io/idiotgame/** (tuning panel: https://cazter23.github.io/idiotgame/?tune).
It updates by itself a minute or two after anything is merged into `main`.

A frantic, real-time, physics-driven babysitting game with slapstick cartoon deaths. 2.5D: a 3D toon diorama
seen from a fixed side-on camera, played on a 2D plane. Prototype stage.

## Play

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), then choose **Start**. Enter and Space also start a climb.

| Input | Action |
| --- | --- |
| Left-drag | Gust of wind. Drag length = strength. Overdo it and you'll fling him to his death. |
| Right-click / Q | Raise a pillar of earth up to the cursor. Rumbles for a moment first. |
| F / Space | Drop a boulder from the heavens at the cursor. Gary will probably try to catch it. |
| R | Restart from the bottom. |
| P | Pause on the spot (P again to resume). |
| Esc / ❚❚ button | Pause menu: resume, restart, your stats for this climb, controls, and Settings. |

On a phone or tablet: drag for a gust, tap **Raise earth** or **Drop boulder** and then a spot, tap **Restart** for a fresh climb, and tap ❚❚ to pause. The game
also pauses itself when you switch tabs, click away, or turn your phone upright.

All powers cost **Faith** (the yellow bar), which regenerates. Use **Settings** from the title or pause menu to
adjust sound and screen shake. **M** toggles mute on a keyboard. The browser remembers your settings, fastest
full climb, and fewest deaths. At the summit you can review what happened and choose **Climb again** or
**Title screen**.

Dev shortcuts skip the title screen. `?at=2400` starts Gary at that x position (pond ≈ 900, bear ≈ 1850, chasm ≈ 2650, storm cloud ≈ 6400, summit ≈ 6550).
`?tune` opens the tuning panel: every gameplay number as a slider, live, with "Copy changes" to hand them to an agent.

## How it works (design)

- **Readable idiocy.** Gary never dies at random. When he spots something, he stops, shows `?`,
  then `! BEAR!! HUG!!`, and a dotted line shows what he's going for. You always get a beat to react.
- **Obsession and boredom.** Once obsessed, Gary goes for it. If you keep him from reaching it for
  ~4 seconds (wall him off, stand him on a pillar), he gets bored and moves on, and ignores it for a while.
  A big gust scrambles his brain and resets the obsession. He only looks forward, so throwing him
  *past* a hazard is a full save.
- **Your powers can kill him too.** Big gusts, falling boulders, and pillars launching him all count.
  The death screen tells you when it was your fault.
- **Shrines are checkpoints you earn.** If Gary is in real danger, you intervene, and he survives,
  he witnesses a miracle and builds a shrine to whatever he thinks saved him ("a rock that stood up").
  That shrine is where he respawns. Quiet, safe play earns no checkpoints.
- **Losing height.** Gary chasing a boulder downhill or getting blown back down the slope
  costs progress without killing him.

### The mountain (current)

Base camp → meadow → pond (fish) → bear plateau → chasm with a shiny coin on spikes →
boulder slope → pond + bear combo → final boulder climb → a storm cloud full of sparkles on the ridge →
summit and the sun.

## Code and contributing

The game is split into a pure simulation (`src/sim/`: Matter.js physics and Gary's brain, runs headless in Node),
a Three.js view (`src/render/`) and a DOM overlay (`src/ui/`). Several AI agents work on this repo in parallel:
**`AGENTS.md`** has the architecture, ground rules and checks, and **`TASKS.md`** is the task board.

Tech: TypeScript, Vite, Three.js (rendering), Matter.js (physics). Everything is built from primitives in code
for now; real CC0 art is on the task board.

```bash
npm test              # the test suite: hazards, powers, shrines, ragdoll, house rules
npm run sim -- 60     # run the mountain headless for 60 s and watch Gary die unattended
```

## Build

```bash
npm run build
```

Outputs a static site in `dist/` that works from any folder (e.g. GitHub Pages).

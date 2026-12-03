# Keep Gary Alive

You are a junior god. Your one mortal, Gary, wants to climb a mountain and touch the sun.
Gary is very, very dumb. Everything on the way up is something Gary wants to hug, catch,
dive into or jump after. Keep him alive.

A frantic, real-time, physics-driven babysitting game. Prototype stage.

## Play

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

| Input | Power |
| --- | --- |
| Left-drag | Gust of wind. Drag length = strength. Overdo it and you'll fling him to his death. |
| Right-click / Q | Raise a pillar of earth up to the cursor. Rumbles for a moment first. |
| F / Space | Drop a boulder from the heavens at the cursor. Gary will probably try to catch it. |
| R | Restart from the bottom. |

All powers cost **Faith** (the yellow bar), which regenerates.

Dev shortcuts: `?at=2400` starts Gary at that x position, `?debug` shows physics bodies.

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
boulder slope → pond + bear combo → final boulder climb → summit and the sun.

## Code map

| File | What lives there |
| --- | --- |
| `src/config.ts` | All tuning numbers: Gary's speeds and timings, power costs, lethal impact speed. |
| `src/level.ts` | The mountain's shape and where every hazard goes. Edit this to change the level. |
| `src/terrain.ts` | Turns the surface polyline into physics slabs; `heightAt(x)`. |
| `src/gary.ts` | Gary's brain (state machine: wander → notice → obsess → bored/dazed/pray/dead) and drawing. |
| `src/hazards.ts` | `Hazard` interface plus Pond, Bear, Chasm, RollingBoulder, BoulderZone. |
| `src/powers.ts` | The player's god powers, input handling, Faith. |
| `src/GameScene.ts` | Wires it all together: collisions, deaths, shrines/checkpoints, camera, HUD. |

Adding a hazard = implement `Hazard` in `src/hazards.ts`, place it in `src/level.ts`,
construct it in `GameScene.create()`. Gary picks up anything in `scene.hazards` automatically.

Tech: Phaser 3 + Matter.js physics, TypeScript, Vite. All graphics are drawn in code for now
(no art assets yet).

## Build

```bash
npm run build
```

Outputs a static site in `dist/` that works from any folder (e.g. GitHub Pages).

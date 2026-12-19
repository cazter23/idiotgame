# AGENTS.md

Quick guide for working on *Keep Gary Alive*. See `README.md` for controls and gameplay overview.

## The vibe

*Keep Gary Alive.* You are an invisible junior god. Gary, a very dumb human, is climbing a mountain to touch
the sun, and he tries to hug, catch, dive into or jump after every lethal thing on the way. You save him in
real time with gusts of wind, pillars of earth and boulders from the sky — all of which can also kill him.

- **Readable idiocy:** Gary always telegraphs (`?` → `! BEAR!! HUG!!` + dotted danger line) so you get a beat to react.
- **Slapstick cartoon violence with a little splat:** ragdolls, pancakes, red splotches, piling bandages, lost beanies/boots, shrines named after whatever he thinks saved him. **Not** gore.
- **2.5D diorama:** 3D toon scene with a fixed side-on camera; all gameplay happens on one 2D plane (`z = 0`).

## Workflow

- Work on a branch from `main` and open a PR (don't push directly to `main`). Merge only when the human asks.
- Before opening a PR, run `npm run typecheck`, `npm test`, and `npm run build` (CI checks these, and merges to `main` auto-deploy to https://cazter23.github.io/idiotgame/).
- For anything visual, look at it in the browser (`npm run dev`, `?at=<x>`) and drop a quick note or screenshot in the PR.

## Useful commands & shortcuts

```bash
npm run dev              # live game (add ?at=2400 to jump ahead, ?tune for live sliders)
npm run typecheck        # game, tests and scripts
npm test                 # headless test suite (~1 s)
npm run build            # production build
npm run sim -- 60 [x]    # watch headless 60 s run with no god helping (check no RAGDOLL BROKE)
npm run bot              # plays 10 full climbs (--wind, --smash, -v, KEY=value overrides)
```

- `?at=<x>` landmarks: pond ≈ 900, bear ≈ 1850, chasm ≈ 2650, boulder slope ≈ 3000, storm ≈ 6400, summit ≈ 6550.
- Headless browser testing: `window.__game = { sim, renderer, worldToScreen(x, y) }`. Wait on `__game.sim.now` rather than wall-clock time. For software WebGL Chromium: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.

## House rules (tests check most of these)

- **Hard rule: `src/sim/**` never imports `three` or touches `window`/`document`.** Keep the sim pure and deterministic; expose state or emit a `SimEvent` for the renderer/audio/UI.
- **No `Math.random()` in `src/sim/`.** Use `sim.random()` / `ctx.random()` (and `chatter()` for dialogue) so seeded tests stay deterministic.
- **Tuning numbers live in `src/sim/config.ts`**, each with a `/** plain-English comment */` (and optional `[min, max]`) for the `?tune` panel. Read them at use time, not once at startup.
- **Fairness:** every hazard gives ≥ 1.2 s from Gary's `?` to his death (`tests/fairness.test.ts`).
- **Dialogue style (`src/sim/lines.ts`, checked by `tests/dialogue.test.ts`):**
  - Gary's lines: lowercase, earnest, dumb, ≤ 30 chars (`SHOUTING` ok, no Capitalised Words).
  - Death causes: dry deadpan sentences; end with `(That was you.)` if and only if a player power caused it.
- **Assets:** CC0 / permissive licences only, placed in `public/assets/<source>/` and credited in `public/assets/CREDITS.md`. Load via `` `${import.meta.env.BASE_URL}assets/...` `` — never a leading `/`, since GitHub Pages serves from `/idiotgame/`.
- **TypeScript strict mode:** no unused locals or parameters. Comments explain *why*, not what.

## Architecture quick map

```
src/
  sim/       Pure Matter.js 2D sim (60 Hz). config, level, terrain, gary, ragdoll, powers, lines, sim, hazards/
  render/    Three.js view (reads sim state, never mutates it). renderer, coords, world, models, gary-model, gary-view, fx, hazards/
  audio/     Web Audio SFX + adaptive score driven by SimEvents and sim state.
  ui/        DOM overlay (HUD, speech bubbles, pause/title/summary, ?tune panel) and mouse/keyboard/touch input.
  main.ts    Fixed-timestep loop wiring sim → events → renderer/audio/HUD.
```

- **Coordinates:** sim is pixels with **y down**; renderer is Three.js units with **y up** (`1 unit = 40 px`, see `src/render/coords.ts`). Moving things live near `z = 0`; stationary props (shrines, graves, spooked bears, decor) use the depth lanes in `src/render/coords.ts`.
- **Adding a hazard:**
  1. Sim class in `src/sim/hazards/<name>.ts` implementing `Hazard` + `HazardType`, registered in `src/sim/hazards/index.ts`.
  2. View in `src/render/hazards/<name>-view.ts` implementing `HazardView`, registered in `src/render/hazards/index.ts`.
  3. Place in `src/sim/level.ts`, add lines (`lines.ts`) and tuning (`config.ts`), teach `scripts/bot.ts`, and add tests.
  4. If adding a new `DeathKind`, also wire `src/sim/gary.ts`, `src/ui/run-records.ts`, `src/render/fx.ts`, and `src/audio/`.
- **Art note:** Gary's rig (`src/render/gary-model.ts`) uses stylized toy primitives — realistic CC0 human bodies clashed with his cartoon head, so keep his stylized look and match `SKELETON` in `src/sim/ragdoll.ts` if proportions change.

## Known loose ends (carried over)

- **Bug:** clamp negative first-frame `dt` in `src/main.ts` (`Math.max(0, Math.min(0.1, ...))` so slow machines don't blow up Gary's face scales on frame 1).
- **Visual polish:** summit red flag sits right on Gary at the win moment; reddish tree stumps read like critters from afar.
- **Performance:** scene is ~245k triangles after the environment art pass; worth instancing trees/rocks, checking shadow map / mobile perf, and adding `?fps`.
- **Big ideas still open:** altitude/time-of-day lighting + growing sun, snow/ice/crosswinds + summit climax, compound hazards & power synergies, new hazards (beehive, cliff viewpoint, mushrooms, mountain goat, avalanche).

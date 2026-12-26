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

- This is a local workflow: work directly in the working tree (no feature branches, pushes or PRs unless the human asks).
- Don't commit or push unless the human asks. Leave changes uncommitted for review by default.
- Before wrapping up, run `npm run typecheck`, `npm test`, and `npm run build` (CI still runs these on pushes to `main`, which auto-deploy to https://cazter23.github.io/idiotgame/ when pushed).
- For anything visual, look at it in the browser (`npm run dev`, `?at=<x>`, `?fps`) and mention what you checked (or include a screenshot) in your reply.

## Useful commands & shortcuts

```bash
npm run dev              # live game (?level=<id>, ?mode=sprint, ?at=<x>, ?tune, ?debug, ?fps)
npm run typecheck        # game, tests and scripts
npm test                 # headless test suite (~2 s)
npm run build            # production build
npm run sim -- 60 [x]    # watch headless 60 s run with no god helping (check no RAGDOLL BROKE)
npm run bot              # plays full climbs (--wind, --smash, -v, KEY=value overrides)
```

- `?level=<id>` (`tutorial`, `mt-blunder`, `mt-wipeout`, `mt-sizzle`, `mt-mirage`) + `?mode=sprint` jumps straight into a mountain/mode; `?at=<x>` jumps to an x coordinate (Sunny Foothills summit = 5140, storm = 4580; Mt. Blunder summit ≈ 10760).
- `?debug` (or `` ` `` / `F2` in dev) opens the lazy-loaded **Sky Console** (`src/ui/debug-tools.ts`) with bookmarks, teleport, time scale, invincible/infinite Faith, and physics overlay (every action taints records).
- `?fps` shows frames per second, draw calls, triangles, and GPU geometries/textures (geometries should stay flat across restarts).
- Headless browser testing: `window.__game = { sim, renderer, pause, settings, setLevel, worldToScreen(x, y) }`. Wait on `__game.sim.now` rather than wall-clock time. For software WebGL Chromium: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.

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
- **Lean, durable tests:**
  - Prefer data-driven invariants over `LEVELS` (e.g. `tests/fairness.test.ts`, `tests/levels.test.ts`, `tests/audio.test.ts`) so new mountains get coverage automatically with zero hardcoded coordinate tables.
  - Test isolated hazard/power mechanics on `makeTestLevel()` from `tests/helpers.ts` instead of campaign coordinates.
  - Use the shared `tests/fake-dom.ts` (`withFakeDom` / `installFakeDom`) for DOM tests — never duplicate a fake DOM.
  - Assert behavior and invariants, not CSS strings, exact UI copy, private fields, or static count mirrors; rely on `npm run bot` for per-mountain integration coverage.

## Architecture quick map

```
src/
  sim/       Pure Matter.js 2D sim (60 Hz). config, level, levels/, terrain, gary, ragdoll, powers, lines, sim, hazards/
  render/    Three.js view (reads sim state, never mutates it). renderer, atmosphere, sun-view, biomes, fps-meter,
             coords, world, world-terrain, world-scenery, models/, gary-model, gary-view, gary-animation, ghost-view,
             title-scene, fx, hazards/
  audio/     Event-driven Web Audio SFX, voice, footsteps, ambient beds + adaptive score driven by SimEvents and sim state.
  ui/        DOM overlay (HUD, speech bubbles, pause/title/briefing/summary, challenges, level-loading, level-posters,
             sprint-ghost, menu-nav, ?tune panel, ?debug Sky Console) and input.
  main.ts    Fixed-timestep loop wiring sim → events → renderer/audio/HUD.
```

- **Coordinates:** sim is pixels with **y down**; renderer is Three.js units with **y up** (`1 unit = 40 px`, see `src/render/coords.ts`). Moving things live near `z = 0`; stationary props (shrines, graves, spooked bears, decor) use the depth lanes in `src/render/coords.ts`.
- **Adding a hazard:**
  1. Sim class in `src/sim/hazards/<name>.ts` implementing `Hazard` + `HazardType`, registered in `src/sim/hazards/index.ts`.
  2. View in `src/render/hazards/<name>-view.ts` implementing `HazardView`, registered in `src/render/hazards/index.ts`.
  3. Place in `src/sim/level.ts`, add lines (`lines.ts`) and tuning (`config.ts`), teach `scripts/bot.ts`, and add tests.
  4. If adding a new `DeathKind`, also wire `src/sim/gary.ts`, `src/ui/run-records.ts`, `src/render/fx.ts`, and `src/audio/`.
- **Art note:** Gary's rig (`src/render/gary-model.ts`) uses stylized toy primitives — realistic CC0 human bodies clashed with his cartoon head, so keep his stylized look and match `SKELETON` in `src/sim/ragdoll.ts` if proportions change.

## Open ideas & loose ends

See `docs/ideas.md` for the active roadmap (Online Leaderboards & Verified Replays, Level Creator / *"Heaven HR Field Architect"*, and post-v1.0 expansions).

- **Performance:** monitor draw calls, shadow map & mobile perf with `?fps` as new mountains/hazards are added.
- **Open content ideas:** Daily Shift / Weekly Heaven HR Dispatch, Level Creator (`?custom=...` shareable courses), Mountain #6 (all-powers mastery finale), and server-verified Sunset Sprint leaderboards/ghosts.

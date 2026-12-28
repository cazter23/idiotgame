Searched "Gemini Neon" OR "Helium" AI model Google 2026
Searched "GPT 6.2 Sol" OR "GPT 6.1 Terra" OR "GPT 6.3 Astra" OpenAI 2026
Searched "DeepSeek v4.1 Flash 1214" OR "DeepSeek v4.1" 2026
Analyzed package.json:L1-28
Analyzed index.html:L1-153
Ran inventory files and check cycles
Ran run typecheck, tests, and build
Ran run headless sim and bot
Analyzed output.txt:L1-450
Analyzed output.txt:L451-770
Ran check runtime import cycles and asset sizes
Analyzed level.ts:L1-250
Analyzed main.ts:L1-250
Analyzed bot.ts:L1-150
Analyzed main.ts:L251-1000
Analyzed main.ts:L1001-1750
Analyzed main.ts:L1751-2198
Analyzed sfx.ts:L1-120
Analyzed voice.ts:L1-120
Analyzed themes.ts:L1-120
Analyzed custom-theme.ts:L1-120
Ran run bot across all 6 mountains
Analyzed vite.config.ts:L1-18
Analyzed sim.ts:L1-450
Analyzed sim.ts:L451-900
Analyzed sim.ts:L901-1350
Analyzed sim.ts:L1351-1828
Analyzed renderer.ts:L1-800
Analyzed renderer.ts:L801-1181
Analyzed game-audio.ts:L1-347
Analyzed score.ts:L1-218
Analyzed context.ts:L1-97
Analyzed powers.ts:L1-800
Analyzed gary.ts:L1-800
Ran trace verbose bot death stories
Analyzed sun-pendulum.ts:L1-350
Analyzed sizzle.ts:L1-250
Analyzed mirage.ts:L1-250
Analyzed mt-mirage.ts:L1-250
Analyzed mt-sizzle.ts:L1-250
Analyzed mt-mirage.ts:L251-531
Analyzed mt-sizzle.ts:L251-446
Analyzed mirage.ts:L800-1089
Analyzed sizzle.ts:L800-1057
Analyzed bot.ts:L1100-1616
Analyzed bot.ts:L750-1100
Ran check unsafeCheckpoint and Mirage deaths
Analyzed input.ts:L1-257
Analyzed hud.ts:L1-600
Analyzed director.ts:L1-346
Analyzed player.ts:L1-500
Analyzed host-bridge.ts:L1-252
Analyzed http-service.ts:L1-144
Ran scan context loss, innerHTML, CSS reduced-motion, and test coverage
Analyzed world.ts:L1-350
Analyzed fx.ts:L1-400
Analyzed career-store.ts:L1-500
Analyzed settings.ts:L1-270
Analyzed touch-controls.ts:L1-149
Analyzed menu-nav.ts:L1-142
Ran inspect custom IDs, GPU disposal, and Mirage Pendulum 2 fairness
Analyzed eligibility.ts:L1-64
Analyzed settings-panel.ts:L1-320
Analyzed world.ts:L349-520
Analyzed custom-codec.ts:L1-350
Analyzed editor.ts:L1-400
Analyzed pause.ts:L1-450
Ran verify custom IDs, view disposal, filmMode, and Mirage/Sizzle traces
Analyzed sunny-view.ts:L1-120
Analyzed blunder-view.ts:L1-150
Analyzed winter-view.ts:L1-150
Analyzed editor.ts:L1850-2082
Analyzed pause.ts:L1450-1891
Analyzed progression.ts:L1-350
Ran verify GPU leaks, editor preview, economy math, and Mirage/Sizzle geometry
Analyzed community-view.ts:L1-450
Analyzed local-service.ts:L1-350
Analyzed pause.ts:L580-780
Analyzed wardrobe-view.ts:L1-450
Analyzed title-scene.ts:L1-250
Analyzed output.txt:L140-310
Analyzed editor.ts:L1610-1680
Analyzed resort-detail.ts:L1-120
Analyzed fairness.test.ts:L1-200
Ran verify listener leaks, Blunder/Winter GPU allocations, CSS, and Mirage upper deck
Analyzed ui.ts:L1620-1715
Analyzed requisition.ts:L1-178
Analyzed output.txt:L75-260
Analyzed title-scene.ts:L2550-2652

# *Keep Gary Alive* (`idiotgame`) — Pre-1.0.0 Read-Only Codebase Audit

## Diagnostic & Grounding Snapshot

- **Codebase Footprint:** 170,489 lines across `src/` (319 `.ts` + 21 `.css` files), 27,506 lines in `tests/`, and 39 MB in `public/` (37 MB in `public/assets/audio/`).
- **Automated Checks:**
  - `npm run typecheck`: **PASS** (0 errors)
  - `npm test`: **PASS** (759 / 759 passed in 6.74 s)
  - `npm run build`: **PASS**, with **Vite chunk-size warning** — `dist/assets/index-*.js` is **2,256.82 kB** (696.17 kB gzip), exceeding the 2,000 kB limit (plus `three` 673.83 kB, `editor` 418.55 kB, `index.css` 183.54 kB).
  - `npm run sim -- 60`: **PASS** (3 drowned deaths on pond, `joint gap 0.0px`, no ragdoll breaks).
  - `npm run bot` (600 ms reaction, 3 runs per mountain):
    - `tutorial`: **3/3 wins**, 0.0 deaths, 71.93 s median
    - `mt-blunder`: **3/3 wins**, 1.0 death/run (`goat 2` splat), 169.48 s median, worst stall 13.03 s @ slope 1
    - `mt-wipeout`: **3/3 wins**, 0.0 deaths, 65.28 s median
    - `mt-sizzle`: **0/3 wins (TIMEOUT 480 s)**, 16.0 deaths/run (`lava 4`), 0 shrines, 64 denied casts/run
    - `mt-mirage`: **0/3 wins (TIMEOUT 480 s)**, 93.0 deaths/run (`pendulum 2`, dying 0.20 s after lock)
    - `mt-audacity`: **3/3 wins**, 6.3 deaths/run (seed 2: 15 deaths / 355.33 s vs 2 deaths / 125.8 s on seeds 1 & 3)
  - **Circular Imports:** 2 live runtime cycles (`src/audio/sfx.ts <-> src/audio/voice.ts`, `src/render/themes.ts <-> src/render/custom-theme.ts`), plus ~88 type-only cycles inside `src/sim/`.
- **Model Capabilities Grounding (Late 2026):** All 6 models have verified public specs used for the assignments below — **Gemini Neon** (`gemini-4-neon`, deep reasoning, 1M context, strong multi-file debugging), **Helium** (`gemini-helium`, ~half Neon's cost, fast well-scoped coding/tests), **GPT 6.2 Sol** (cost-efficient workhorse for everyday multi-step coding & UI edits), **GPT 6.1 Terra** (visual reasoning, screenshot/CSS/UI ergonomics & computer use), **GPT 6.3 Astra** (flagship for heavy long-horizon architecture & multi-system refactors), and **DeepSeek v4.1 Flash 1214** (high-throughput MoE with strong parallel tool calling for multi-file mechanical sweeps).

---

## 1. Bugs, Edge Cases & Correctness

### 1.1 Pressing Pause (`P`) in Mountain Select or Challenges from Title drops into an unbuilt void
- **Priority:** `P0 (Ship Blocker)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Small, localized state-guard fix with a direct regression test.
- **Where:** [src/ui/pause.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/pause.ts#L1677-L1696), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L465)
- **Issue (plain English):** When you start on the Title Screen, the 3D world is intentionally deferred (`deferWorld: !skipTitle`). If you click **Start climb** (opening `levels`) or open `challenges` from there and press the pause key (`P`), `Pause.onKey()` unconditionally calls `this.set('running')`. Because no climb was prepared or deployed, the title disappears and the player is dumped into a live simulation with no built 3D terrain or scenery (`renderer.world.hasLevel === false`).
- **Suggested Fix:** In `Pause.onKey()`, only allow the pause key in `levels` and `challenges` to call `this.set('running')` when `this.returnFromLevels === 'menu'` (i.e., opened mid-climb); when opened from `'title'`, either return to `'title'` or ignore the pause key. Add a unit test in `tests/menus.test.ts`.

### 1.2 Unvalidated `postMessage` origin lets any embedding iframe hijack Community API & share URLs
- **Priority:** `P0 (Ship Blocker)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Gemini Neon` + `Medium` — Security boundary requires careful origin allow-list and fallback design.
- **Where:** [src/community/host-bridge.ts](file:///home/aathiran23/Projects/idiotgame/src/community/host-bridge.ts#L216-L244)
- **Issue (plain English):** `initHostMessageBridge()` accepts `{ type: 'kga:host-init', payload }` from `window.parent` without checking `event.origin`, and sends `kga:host-hello` to targetOrigin `'*'`. If any third-party site embeds the game in an `<iframe>`, it can inject an arbitrary `apiBaseUrl`, `shareOrigin`, and spoofed `user` object — redirecting Community Board requests (including the player's `X-KGA-Device` ID) and generated share links to an attacker-controlled server.
- **Suggested Fix:** Require `event.origin` to match either `window.location.origin` or an explicit build-time allowlist (e.g., `VITE_ALLOWED_HOST_ORIGINS`), and use a restricted origin (or skip `postMessage` entirely when no allowed host origins are configured) instead of `'*'`.

### 1.3 Rank 9 ("Chief Miracle Officer") promotion omits its advertised "incl. 2+ Sprint" Citation check
- **Priority:** `P1 (High)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Straightforward logic mismatch in one pure function plus a test case.
- **Where:** [src/sim/progression.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/progression.ts#L199-L210), [src/sim/progression.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/progression.ts#L312-L316)
- **Issue (plain English):** Rank 9 tells players the requirement is `"Deity Sprint on all 6 peaks or 25 Citations (incl. 2+ Sprint)"`, but `isRankRequirementMet()` only checks `(state.unlockedCitations?.length ?? 0) >= 25` and never checks how many of those citations are in the `sprint` pillar. Players can hit max HR rank without touching Sprint citations, contradicting the Career Ladder copy.
- **Suggested Fix:** Either add `requiredSprintCitations?: number` to `HrRankDef` and enforce it in `isRankRequirementMet()` (filtering unlocked citation IDs against `CITATIONS` with `pillar === 'sprint'`), or update the copy if pure 25-citation unlocks are intended.

### 1.4 Restarting (`R`) with the Requisition Desk open freezes the new climb, and `Enter` hijacks Cancel/power buttons
- **Priority:** `P1 (High)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `GPT 6.2 Sol` + `Low` — Clean two-file modal lifecycle and keyboard fix.
- **Where:** [src/ui/requisition.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/requisition.ts#L101-L172), [src/ui/input.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/input.ts#L141-L145), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L793-L818), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L1980)
- **Issue (plain English):** Two glitches hit Mt. Audacity's mid-climb Requisition Desk:
  1. `Input` allows `R` (restart) even while `this.paused === true`, and `resetClimb()` in `src/main.ts` never closes `requisition`. Pressing `R` while the desk is open resets the climb underneath the still-open modal, leaving `blocked = ... || Boolean(requisition?.open)` stuck true.
  2. `RequisitionModal.onKeyDown` intercepts `Enter` globally on `window` and calls `this.confirm()`, even if the player tabbed onto **Keep Current (Esc)** or a power toggle button.
- **Suggested Fix:** Call `requisition?.close()` inside `resetClimb()` (and `onTitle()`), block `R` in `Input` while `requisition?.open` is true, and in `RequisitionModal.onKeyDown` only treat `Enter` as Confirm when focus is not on a `<button>` (letting focused buttons handle `Enter` natively).

### 1.5 Loading two custom/community courses with the same `doc.id` keeps the previous course's 3D terrain
- **Priority:** `P1 (High)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Single-line unique revision/instance key fix in `startCommunityCourse` / `WorldView`.
- **Where:** [src/render/world.ts](file:///home/aathiran23/Projects/idiotgame/src/render/world.ts#L294-L331), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L378-L392), [src/sim/custom-level.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/custom-level.ts#L2790-L2795)
- **Issue (plain English):** `WorldView.setSim()` skips `disposeStatic()`/`buildStatic()` whenever `sim.level.id === this.levelId` (an optimization for same-mountain restarts). The Field Architect avoids collisions by appending `#r${docRevision}` ([src/editor/editor.ts](file:///home/aathiran23/Projects/idiotgame/src/editor/editor.ts#L1645)), but `startCommunityCourse()` compiles `decoded.doc` directly using `norm.id`. If a player launches two different community courses whose underlying blueprint docs share the same `id` (e.g., both started from the same template or un-rekeyed import), the physics swaps to Course B while the 3D terrain and scenery stay frozen as Course A.
- **Suggested Fix:** Stamp a unique instance suffix on compiled community/custom levels (e.g., `${compiled.id}#c:${course.id}:${course.updatedAt}` in `startCommunityCourse()`), or let `WorldView.setSim()` compare the `LevelDef` reference/hash for custom levels.

### 1.6 Touch input is completely dead on hybrid mouse+touch devices (Surface, Chromebooks, iPad + trackpad)
- **Priority:** `P1 (High)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `GPT 6.2 Sol` + `Medium` — Needs lazy `TouchControls` creation on first touch event without regressing desktop tests.
- **Where:** [src/ui/input.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/input.ts#L48-L62), [src/ui/input.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/input.ts#L177-L190)
- **Issue (plain English):** `Input` only instantiates `TouchControls` if `matchMedia('(pointer: coarse)').matches` is true at startup. On 2-in-1 laptops or tablets with an attached keyboard/trackpad, primary pointer is `fine`, so `this.touch` is `undefined`. When the player touches the screen, `pointerdown` routes `e.pointerType === 'touch'` to `this.touchDown(e)`, which immediately exits (`if (!this.touch ...) return;`), silently ignoring all touch drags and taps.
- **Suggested Fix:** Lazily instantiate `TouchControls` on the first `pointerType === 'touch'` event (or check `(any-pointer: coarse)`), syncing handedness and current loadout immediately so hybrid devices work seamlessly with both mouse and touch.

### 1.7 Keyboard shortcuts fire while `<select>`/`contenteditable` is focused, and mouse Gust drag sticks on window blur
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Small input hygiene fix reusing the existing `isTypingTarget` pattern.
- **Where:** [src/ui/input.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/input.ts#L117-L128), [src/ui/pause.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/pause.ts#L1631-L1636), [src/ui/pause.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/pause.ts#L1705)
- **Issue (plain English):** `Input`'s keydown handler only skips `HTMLInputElement` and `HTMLTextAreaElement` (missing `HTMLSelectElement` and `isContentEditable`), and `Pause.onKey()` has the same omission on line 1705. Additionally, `Input` hooks `lostpointercapture` only to `cancelTouch(e)` and never listens for `window` `blur`, so alt-tabbing mid-Gust-drag leaves the aim arrow stuck on screen until the next click.
- **Suggested Fix:** Share one `isTypingTarget()` helper across `main.ts`, `input.ts`, and `pause.ts`, and clear `this.dragStart = null` on `lostpointercapture` and `window` `blur` in `Input`.

### 1.8 `HttpCommunityService.request()` throws raw `SyntaxError` on non-JSON 2xx responses
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Tiny try/catch wrap around `res.json()`.
- **Where:** [src/community/http-service.ts](file:///home/aathiran23/Projects/idiotgame/src/community/http-service.ts#L82-L84)
- **Issue (plain English):** If a proxy, captive portal, or misconfigured Cloudflare Pages route returns HTTP 200 with HTML or empty text, `return (await res.json()) as T` throws a raw browser `SyntaxError` ("Unexpected token '<'") straight into the UI status bar instead of a clean `CommunityError('server', ...)`.
- **Suggested Fix:** Wrap `await res.json()` in `try/catch` and throw `new CommunityError('server', 'Unexpected response from Community Board.', res.status)`.

### 1.9 `scripts/bot.ts` mid-air Nimbus catch is dead code (`!g.grounded` checks the method, not a boolean)
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — One-line bug fix (`!g.grounded(now)`).
- **Where:** [scripts/bot.ts](file:///home/aathiran23/Projects/idiotgame/scripts/bot.ts#L913-L925)
- **Issue (plain English):** Line 915 writes `!g.grounded` instead of `!g.grounded(now)`. Because `g.grounded` is a function, `!g.grounded` is always `false`, disabling the bot's emergency mid-air Nimbus rescue across all playtest runs.
- **Suggested Fix:** Change `!g.grounded` to `!g.grounded(now)`.

### 1.10 `Renderer.resize()` produces `NaN`/`Infinity` aspect ratio at zero height, and `onPrepareLevel` skips `syncClimbSkin()`
- **Priority:** `P3 (Nice-to-Have)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Two one-line guards.
- **Where:** [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L494-L501), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L1120-L1205)
- **Issue (plain English):** If `resize()` fires while the container is collapsed (`h === 0`), `w / h` sets `camera.aspect` to `Infinity`/`NaN`, breaking projection matrices until the next resize. Separately, `onPrepareLevel()` never calls `syncClimbSkin()`, so Shuffle-skin players who deploy straight after loading without changing mode/modifiers in `onDeploy()` repeat the previous climb's skin.
- **Suggested Fix:** Return early in `Renderer.resize()` if `w <= 0 || h <= 0`, and call `syncClimbSkin()` inside `onPrepareLevel()`.

---

## 2. Modularity, God Files & Extensibility

### 2.1 `src/main.ts` is a 2,198-line monolithic coordinator holding ~40 mutable closure variables
- **Priority:** `P1 (High)`
- **Difficulty:** `Hard`
- **Recommended Model + Effort:** `GPT 6.3 Astra` + `High` — Coordinating lifecycle state across sim, renderer, audio, cinematics, editor, and pause requires strong long-horizon architectural reasoning.
- **Where:** [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L200-L2178)
- **Issue (plain English):** Almost the entire application sits inside a single 2,000-line `boot()` function with ~40 interleaved `let` flags (`summitAt`, `skipSummitSummary`, `skipped3DFinale`, `liveTail`, `summitHitstopMs`, `beatHitstopMs`, `beatSlowMoMs`, `wardrobePreview*`, `titleDrag`, `preparedOpening`, etc.). As seen in bugs 1.4 and 1.10, reset logic is duplicated across 6 separate callbacks (`resetClimb`, `setLevel`, `startCommunityCourse`, `onPrepareLevel`, `onDeploy`, `onTitle`), so adding any new climb-scoped state almost guarantees a missed reset path.
- **Suggested Fix:** Extract focused coordinators with explicit `resetClimbState()`: (1) `src/app/climb-session.ts` (climb state, sim/event dispatch, summit/finale state machine), (2) `src/app/title-interaction.ts` (pointer drag/poke/quip/wardrobe preview bindings), and (3) `src/app/editor-host.ts` (editor/community course bridge). Keep `src/main.ts` as thin <300-line wiring.

### 2.2 Nine 2,000–2,900-line "god files" mix authored data, procedural geometry/SVG, and runtime behavior
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `DeepSeek v4.1 Flash 1214` + `Medium` — Mechanical file splits with parallel imports/exports play directly to its parallel tool-calling strength.
- **Where:**
  - [src/render/world-scenery.ts](file:///home/aathiran23/Projects/idiotgame/src/render/world-scenery.ts) (2,926 lines)
  - [src/sim/custom-level.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/custom-level.ts) (2,876 lines)
  - [src/ui/level-posters.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/level-posters.ts) (2,684 lines)
  - [src/render/title-scene.ts](file:///home/aathiran23/Projects/idiotgame/src/render/title-scene.ts) (2,652 lines)
  - [src/ui/wardrobe-view.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/wardrobe-view.ts) (2,621 lines)
  - [src/render/vignettes.ts](file:///home/aathiran23/Projects/idiotgame/src/render/vignettes.ts) (2,388 lines)
  - [src/editor/gizmo-render.ts](file:///home/aathiran23/Projects/idiotgame/src/editor/gizmo-render.ts) (2,214 lines)
  - [src/render/fx.ts](file:///home/aathiran23/Projects/idiotgame/src/render/fx.ts) (2,102 lines)
  - [src/editor/editor.ts](file:///home/aathiran23/Projects/idiotgame/src/editor/editor.ts) (2,082 lines)
- **Issue (plain English):** Each of these files bundles multiple independent concerns — e.g., `custom-level.ts` holds schema types, bounds, procedural terrain generators, validators, and the full level compiler; `title-scene.ts` mixes diorama construction, Locker 3D cosmetic previews, and per-frame animation; `wardrobe-view.ts` mixes the Locker shop grid and the 4-page Career personnel dossier. Every edit carries high merge-conflict risk and inflates context cost for future changes.
- **Suggested Fix:** Split cleanly by vertical seam post-1.0.0 without changing public exports: e.g., `custom-level/` (`types.ts`, `validate.ts`, `terrain-gen.ts`, `compile.ts`), `wardrobe/` (`locker-view.ts`, `career-view.ts`), `title-scene/` (`diorama.ts`, `locker-stage.ts`, `title-scene.ts`).

### 2.3 Two live runtime circular imports (`sfx <-> voice` and `themes <-> custom-theme`)
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Clean, mechanical leaf-module extraction with zero behavior change.
- **Where:** [src/audio/sfx.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/sfx.ts#L8-L24), [src/audio/voice.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/voice.ts#L6), [src/render/themes.ts](file:///home/aathiran23/Projects/idiotgame/src/render/themes.ts#L1393), [src/render/custom-theme.ts](file:///home/aathiran23/Projects/idiotgame/src/render/custom-theme.ts#L16-L23)
- **Issue (plain English):** `sfx.ts` imports voice clip arrays/priorities from `voice.ts`, while `voice.ts` imports `playBuffer`, `stopSources`, and `VariantPicker` from `sfx.ts`. Similarly, `themes.ts` re-exports `resolveTheme` from `custom-theme.ts`, which imports `THEMES` and `getTheme` from `themes.ts`. While ES module hoisting happens to tolerate both today, runtime cycles are brittle under bundler refactoring and code-splitting.
- **Suggested Fix:** Move `playBuffer`, `stopSources`, and `VariantPicker` into `src/audio/playback.ts`; move `resolveTheme` callers to import from `custom-theme.ts` (or move `THEMES` data into `src/render/theme-presets.ts` so `themes.ts` is a pure facade).

### 2.4 Adding a new campaign mountain requires hardcoded branches in 8+ places
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `Gemini Neon` + `Medium` — Designing a clean `MountainDirector` / `MountainView` plugin interface across `Sim` and `Renderer`.
- **Where:** [src/sim/sim.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/sim.ts#L320-L325), [src/sim/sim.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/sim.ts#L490-L523), [src/sim/sim.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/sim.ts#L942-L947), [src/sim/sim.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/sim.ts#L1424-L1428), [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L102-L108), [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L738-L743), [src/render/world.ts](file:///home/aathiran23/Projects/idiotgame/src/render/world.ts#L295), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L444-L450), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L546-L556)
- **Issue (plain English):** Unlike hazards (which cleanly use the `HAZARD_TYPES` registry), mountain set-piece directors (`sunny`, `blunder`, `winter`, `sizzle`, `mirage`, `audacity`) and their 3D views are wired via 6 parallel optional fields and manual `if`/array checks across `Sim`, `Renderer`, `WorldView`, and `main.ts`. This also blocks lazy-loading mountain views per level (see Finding 4.1).
- **Suggested Fix:** Introduce a small `MountainDirector` interface (`tick`, `gust`, `onEvent`, `reset`, `unsafeCheckpoint`) and `MountainView` registry keyed by mountain ID, plus put film chapter metadata (`intro`, `ending`, `handoff`) directly on `LevelEntry`.

### 2.5 Cosmetic slots are copy-pasted across 7+ plumbing layers
- **Priority:** `P3 (Nice-to-Have)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `DeepSeek v4.1 Flash 1214` + `Low` — Repetitive multi-file consolidation into a typed cosmetic map.
- **Where:** [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L468-L475), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L1279-L1320), [src/ui/career-store.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/career-store.ts#L113-L143), [src/ui/career-store.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/career-store.ts#L348-L475), [src/ui/pause.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/pause.ts#L139-L153), [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L340-L377)
- **Issue (plain English):** Each of the 8 cosmetic categories (`skin`, `powerFx`, `earthSkin`, `boulderSkin`, `nimbusSkin`, `tetherSkin`, `chronoSkin`, `shrine`) has its own getter, `equip*`, `buy*`, `onPreview*`, `set*`, and closure variable in `main.ts`, `Pause`, `WardrobeView`, `CareerStore`, and `Renderer`.
- **Suggested Fix:** Post-1.0.0, replace the 8 parallel callback/setter sets with a single discriminated `CosmeticEquipMap` / `setCosmetic(slot, id)` API so adding a new power skin is a 1-file data addition.

### 2.6 Targeted test coverage gaps on network/bridge, input edge cases, and fairness probes
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Medium` — Focused, durable unit tests matching the repo's fake-DOM conventions.
- **Where:** [tests/fairness.test.ts](file:///home/aathiran23/Projects/idiotgame/tests/fairness.test.ts#L84-L162), [tests/community.test.ts](file:///home/aathiran23/Projects/idiotgame/tests/community.test.ts), [src/ui/input.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/input.ts)
- **Issue (plain English):** While the 759-test suite is impressively strong on sim invariants and menus, three high-risk areas have no automated coverage: (1) `HttpCommunityService` error/non-JSON paths and `host-bridge.ts` iframe origin validation, (2) `Input` hybrid mouse+touch / `<select>` focus / `blur` drag cancellation, and (3) `tests/fairness.test.ts` `deriveProbes()` does not automatically probe `sunPendulums` or `solarPrisms` for the ≥ 1.2 s notice-to-death window from live campaign approaches.
- **Suggested Fix:** Add focused unit tests for `host-bridge.ts`/`http-service.ts` (mock `fetch` + `MessageEvent`) and `input.ts` (via `tests/fake-dom.ts`), and extend `tests/fairness.test.ts` to cover Pendulum approaches.

---

## 3. Gameplay & Balance

### 3.1 Mt. Mirage Pendulum #2 can gong Gary 0.20 s after notice when approached from the prior deck/checkpoint
- **Priority:** `P1 (High)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `Gemini Neon` + `High` — Requires analyzing pendulum phase, lure radius, high-road drop distance, and checkpoint spacing together.
- **Where:** [src/sim/levels/mt-mirage.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/levels/mt-mirage.ts#L401-L416), [src/sim/hazards/sun-pendulum.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/hazards/sun-pendulum.ts#L215-L237), [src/sim/hazards/sun-pendulum.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/hazards/sun-pendulum.ts#L346-L352), [src/sim/mirage.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/mirage.ts#L314-L315)
- **Issue (plain English):** In the `mt-mirage` bot run (600 ms human-like reaction time), Gary gets trapped in a **93-death infinite loop** at Pendulum #2 (`pivotX = 9540`, `armLength = 265`, `periodMs = 4200`), dying every 4.2 s at `x = 9652` just **0.20 s** after locking onto `sunPendulum`. Why: the sandstone High-Road platform (`x = 8980..9380`, `y = 3630`) drops Gary off at `x = 9380` with High-Road speed boost (`vx ≈ 4.6`) straight into Pendulum #2's active swing arc (`9323..9757`), leaving far less than the 1.2 s fairness window before the swinging bob hits his capsule (`bobY = 3555`, ground `y = 3621`–`3671`, plus `+10 px` spike pad). Even if a player tries to Chrono-freeze it, there is barely a fifth of a second to react after landing.
- **Suggested Fix:** Either shift Pendulum #2 uphill by ~140–180 px (e.g., `pivotX = 9700`, extending `unsafeCheckpoint` accordingly) so Gary lands from the `x = 9380` platform with clean sightline and ≥ 1.2 s notice time, or raise `SunPendulum.lureRadius` (currently 290 px) so Gary notices it well before stepping off the ledge. Also verify `bot.ts`'s Pendulum #2 handling once geometry is fair.

### 3.2 Mt. Sizzle Lava Pit #4 (Caldera Spa Bay B) + Counterweight Bridge drains Faith and causes death loops
- **Priority:** `P1 (High)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `Gemini Neon` + `High` — Involves tuning Bay B's lava-lure / counterweight-bridge timing and Faith economy under default `gust+tether+boulder` kit.
- **Where:** [src/sim/levels/mt-sizzle.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/levels/mt-sizzle.ts#L265-L282), [src/sim/sizzle.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/sizzle.ts#L800-L884), [scripts/bot.ts](file:///home/aathiran23/Projects/idiotgame/scripts/bot.ts#L1175-L1194)
- **Issue (plain English):** On `mt-sizzle` with its default loadout (`gust+tether+boulder`), the baseline bot scored **0/3 clears (TIMEOUT 480 s)** with **16 deaths/run** on `lava 4` (`x ≈ 5852`, Bay B, `5220..6120`), **0 shrines**, **64 denied casts (out of Faith)**, and **58 repeat notices** (`lava:36, chomper:22`). Unlike Bays A and C (`quietLure: true`), Bay B (`lavaPits[3]`) has `quietLure: undefined`, so Gary repeatedly locks onto the lava right beside the hoisted Counterweight Bridge (`5212..5820`) and Mortar Vent #1 (`6280`), forcing back-to-back emergency Gust/Tether spends that drain Faith to zero before reaching Raft #3 (`5990`). Note: part of this is also the bot not dropping the counterweight rock cleanly before Bay B, so verify both level lure gating and `bot.ts`.
- **Suggested Fix:** Set `quietLure: true` on Bay B while the Counterweight Bridge is hoisted (or suppress `lavaPit` lure when Gary is standing on the hoisted bridge / raft), verify Faith regen/shrine placement in Zone 1–2 so players aren't starved entering Bay B, and update `scripts/bot.ts` to trigger the Counterweight Crane reliably so `npm run bot -- --level=mt-sizzle` serves as a real regression guard.

### 3.3 Mt. Blunder Act 2 `goat 2` splat death & 13 s boulder-slope stall
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Gemini Neon` + `Medium` — Targeted physics/spacing check on Goat #2 knockback and Slope 1 boulder cadence.
- **Where:** [src/sim/levels/mt-blunder.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/levels/mt-blunder.ts), [scripts/bot.ts](file:///home/aathiran23/Projects/idiotgame/scripts/bot.ts#L1102-L1118)
- **Issue (plain English):** Every `mt-blunder` bot run died once at `goat 2` (`x = 4848`, `splat` — "Discovered gravity", locked `-` 24.4 s ago), and Seed 3 stalled for **13.03 s** at `x = 9031` (`slope 1`). A non-lethal goat headbutt punting Gary into a lethal fall impact with no active hazard lock feels unfair to casual players, and a 13-second boulder stalemate breaks momentum.
- **Suggested Fix:** Inspect Goat #2's position relative to the drop/slope at `x = 4848` (either give goat-butt brief landing impact grace or move Goat #2 slightly back from the lip), and review Slope 1's `maxSpawns`/`minGapMs` so rolling boulders open a cleaner passage window.

### 3.4 Mt. Audacity Act 3–4 sky voids create high-variance `returned` death loops
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `Gemini Neon` + `Medium` — Tuning Gravity Office / Act 4 void widths and zero-G drift recovery.
- **Where:** [src/sim/audacity.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/audacity.ts), [src/sim/levels/mt-audacity.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/levels/mt-audacity.ts)
- **Issue (plain English):** While `mt-audacity` achieves 3/3 bot clears, Seed 2 suffered **15 deaths (14 `returned`)** and took **355 s** (vs 2 deaths / 125 s on Seeds 1 & 3), clustered around `x = 9198` and `x = 9726` in the Gravity Office voids. Nearly every death was flagged `(That was you.)`, meaning small timing shifts in zero-G gust/nimbus recovery send Gary sailing straight into a return void.
- **Suggested Fix:** Check the landing lip forgiveness and horizontal air-control/ceiling bounds around `x = 9150..9800` in `mt-audacity.ts`/`audacity.ts` so moderate gusts over the office holes don't overshoot into the next void.

### 3.5 Locker economy gap: 4,920 ★ shop total vs 3,040 ★ one-time rewards
- **Priority:** `P3 (Nice-to-Have)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `GPT 6.2 Sol` + `Low` — Pure balancing spreadsheet pass over prices/payouts in `citations.ts`.
- **Where:** [src/sim/citations.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/citations.ts), [src/sim/progression.ts](file:///home/aathiran23/Projects/idiotgame/src/sim/progression.ts#L88-L211)
- **Issue (plain English):** Purchasing every cosmetic in the Locker costs **4,920 Gold Stars** (Gary skins 1,210 + Shrines 770 + FX 615 + Boulder 585 + Tether 560 + Earth 430 + Nimbus 425 + Chrono 325), while completing all 27 Citations (2,265 ★) and all 9 HR Rank promotions (775 ★) yields **3,040 ★** in one-time payouts — leaving ~1,880 ★ to be earned purely from repeatable climb payouts. That's fine if long-tail replay grind is intended, but worth double-checking before 1.0.0 so completionists don't feel stuck after earning 100% of Citations and Ranks.
- **Suggested Fix:** Confirm desired completionist target (e.g., whether 100% Citations + Ranks + ~10–15 climbs should clear the shop) and adjust top-tier cosmetic prices or repeat shift-review payouts in `src/sim/citations.ts` accordingly.

---

## 4. Presentation, Graphics & Audio

### 4.1 Main JS chunk is 2,256.82 kB (696 kB gzip) and triggers Vite's >2,000 kB warning
- **Priority:** `P1 (High)`
- **Difficulty:** `Hard`
- **Recommended Model + Effort:** `GPT 6.3 Astra` + `High` — Lazy-loading per-mountain views/cinematics while keeping `prepareSim()` and `StoryDirector` preload transitions hitch-free.
- **Where:** [vite.config.ts](file:///home/aathiran23/Projects/idiotgame/vite.config.ts#L6-L16), [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L1-L7), [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L102-L108), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L1-L47)
- **Issue (plain English):** First-time players download **~900 kB gzipped JS** (`index` 696 kB + `three` 169 kB + `matter-js` 26 kB) before even reaching the Title Screen. `Renderer` statically imports and instantiates all 6 mountain set-piece views (`SunnyView`, `BlunderView`, `WinterView`, `SizzleView`, `MirageView`, `AudacityView` — ~9,000+ lines of procedural 3D code combined) alongside all 4 cutscene factories (`foothills`, `reserve`, `escalation`, `finale`) in `src/main.ts`.
- **Suggested Fix:** Dynamically `import()` each mountain's set-piece view inside `Renderer.prepareSim()` (and `setSim()` fallback) and dynamically import each chapter's cinematic module inside `StoryDirector` / `onPrepareLevel()`. That alone should cut initial boot JS by ~40–50% and eliminate Vite's >2,000 kB chunk warning.

### 4.2 Zero `webglcontextlost` / `webglcontextrestored` handling in `Renderer`
- **Priority:** `P1 (High)`
- **Difficulty:** `Medium`
- **Recommended Model + Effort:** `Gemini Neon` + `Medium` — WebGL recovery requires pausing cleanly, calling `event.preventDefault()`, and rebuilding GPU resources on restore.
- **Where:** [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L164-L171)
- **Issue (plain English):** There is no `webglcontextlost` listener anywhere in `src/`. On mobile browsers, sleep/wake cycles, or GPU driver resets, WebGL drops the context and the canvas stays permanently black/frozen while the simulation and audio keep running blindly underneath.
- **Suggested Fix:** Attach `webglcontextlost` (`event.preventDefault()`, pause sim/show a brief "Graphics context interrupted — restoring…" notice) and `webglcontextrestored` (rebuild static world/textures/shadow map or offer a clean reload fallback) on `this.renderer.domElement`.

### 4.3 `public/assets/audio/` is 37 MB due to uncompressed `.wav` voice/SFX files
- **Priority:** `P1 (High)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `DeepSeek v4.1 Flash 1214` + `Low` — Batch transcoding/updating `src/audio/samples.ts` and verifying `tests/audio.test.ts` is straightforward and mechanical.
- **Where:** [public/assets/audio/](file:///home/aathiran23/Projects/idiotgame/public/assets/audio), [src/audio/samples.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/samples.ts)
- **Issue (plain English):** The deployed static bundle ships **37 MB of audio** on GitHub Pages, including 80+ Gary voice lines stored as uncompressed `.wav` files up to **221 KB each** (e.g., `obsess-dome.wav`, `death-gonged.wav`, `tube-whee.wav`, `obsess-geyser.wav`) plus ~27 MB of 192+ kbps music/cutscene MP3s. Even with tiered lazy loading, mobile players on cellular connections download megabytes of raw WAVs during climbs.
- **Suggested Fix:** Transcode the `.wav` voice/SFX clips (especially the >50 KB Gary lines) to mono 96–128 kbps `.mp3` or `.ogg`/`.m4a` (typically an 80–85% size reduction with no audible loss on cartoon voice lines) and verify music MP3 bitrates (128 kbps stereo is ideal for web games). Keep short UI pops under 15 KB if MP3 padding causes latency, or trim via `AudioBuffer`.

### 4.4 Disabling "Screen Shake" in Settings does not stop Mt. Wipeout's avalanche camera rumble
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Pass `screenShake` into `Renderer` and gate `rumble` on it.
- **Where:** [src/render/renderer.ts](file:///home/aathiran23/Projects/idiotgame/src/render/renderer.ts#L894-L905), [src/render/fx.ts](file:///home/aathiran23/Projects/idiotgame/src/render/fx.ts#L61), [src/render/fx.ts](file:///home/aathiran23/Projects/idiotgame/src/render/fx.ts#L139-L141)
- **Issue (plain English):** Toggling **Screen shake** OFF in Settings calls `setScreenShake(false)` in `fx.ts`, zeroing `this.fx.shake`. However, `Renderer.render()` computes an independent sinusoidal `rumble` during Mt. Wipeout's avalanche telegraph and chase that checks `!this.reducedMotion` but **never checks `screenShakeEnabled`**, so players who turned off Screen Shake still get continuous camera shaking during the avalanche.
- **Suggested Fix:** Export `isScreenShakeEnabled()` from `fx.ts` (or include `screenShake` in `DisplaySettings`) and gate `rumble` on it alongside `!this.reducedMotion`.

### 4.5 `Score` fallback synth only runs on `'climb'`, and `trimLoopBounds()` rescans full MP3s uncached
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Cache loop bounds in a `WeakMap<AudioBuffer, ...>` and broaden the synth fallback check.
- **Where:** [src/audio/score.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/score.ts#L91-L92), [src/audio/score.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/score.ts#L132-L137), [src/audio/score.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/score.ts#L203-L218)
- **Issue (plain English):**
  1. `Score.update()` checks `if (this.desired !== 'climb' || !this.failed.has('climb')) return;`, so if network/offline decode fails on Mountains 2–6 (`blunder`, `wipeout`, `sizzle`, `mirage`, `audacity`), gameplay falls completely silent instead of using the built-in fallback synth.
  2. `trimLoopBounds()` scans channel samples from scratch on every `startTrack()` call (every menu ↔ climb ↔ summary transition) instead of caching `{ start, end }` per `AudioBuffer`.
- **Suggested Fix:** Cache `trimLoopBounds` results in a `WeakMap<AudioBuffer, { start: number; end: number }>`, and allow `Score.update()` to fall back to the synth loop whenever `this.desired` is any failed climb track (`this.desired && this.failed.has(this.desired)`).

### 4.6 Dynamic OS `prefers-reduced-motion` changes fail to update `Hud`
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Mirror the existing `hud.applySettings` call inside the `reduce` change listener.
- **Where:** [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L1729-L1743), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L1710-L1716)
- **Issue (plain English):** When the user toggles their OS Reduced Motion setting while the game is open, `reduce.addEventListener('change', ...)` updates `#game.reduced-motion`, `Renderer`, and `TitleScene`, but never calls `hud.applySettings(...)`, leaving `hud.reducedMotion` and `.citation-toast-layer.reduced-motion` out of sync until a setting is changed manually.
- **Suggested Fix:** Extract a small `syncDisplayAndHud()` helper called by both `settings.subscribe(...)` and `reduce.addEventListener('change', ...)`.

### 4.7 Cutscene foley cues are silently muted when previewed from a paused climb, and `Fx` material pools are unbounded
- **Priority:** `P3 (Nice-to-Have)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Tiny guard adjustment in `AudioMixer` and a pool cap in `Fx`.
- **Where:** [src/audio/game-audio.ts](file:///home/aathiran23/Projects/idiotgame/src/audio/game-audio.ts#L263-L264), [src/render/fx.ts](file:///home/aathiran23/Projects/idiotgame/src/render/fx.ts#L189-L219), [src/render/fx.ts](file:///home/aathiran23/Projects/idiotgame/src/render/fx.ts#L245-L253)
- **Issue (plain English):** `AudioMixer.playCutsceneCue()` returns early if `this.mode === 'paused'`, so previewing a story film while paused mid-climb drops all foley cues (`notice`, `stamp`, `thud`, etc.). In `Fx`, `puffMatPool` and `basicMatPool` grow to peak concurrent particles (e.g., summit fireworks + avalanche) and never trim excess pooled materials on `clear()`.
- **Suggested Fix:** Allow `playCutsceneCue()` when `this.endingPlaying` is true (even if gameplay mode underneath is `'paused'`), and cap `puffMatPool`/`basicMatPool` (e.g., 128 entries, disposing overflow materials).

---

## 5. UI/UX & Polish

### 5.1 Story cutscenes (`filmMode`) default to `'skip'` for brand-new players
- **Priority:** `P1 (High)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `GPT 6.2 Sol` + `Low` — One-line default change plus updating `tests/cinematics.test.ts` (if `'once'` is desired for 1.0.0).
- **Where:** [src/ui/settings.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/settings.ts#L73), [src/cinematics/eligibility.ts](file:///home/aathiran23/Projects/idiotgame/src/cinematics/eligibility.ts#L54-L56), [src/ui/settings-panel.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/settings-panel.ts#L305-L306)
- **Issue (plain English):** `defaultSettings().filmMode` is hardcoded to `'skip'`. As a result, a brand-new 1.0.0 player will **never see any of the 14 authored 3D story films** (`001A`–`006C`, including the Grand Ending cutscene after beating Mt. Audacity!) unless they dig into **Settings → Gameplay → Cutscenes** before playing — and worse, `evaluateFilmEligibility()` returns `markHandledOnSkip: true`, permanently marking skipped films as handled in their save file so even turning Cutscenes ON later won't replay earlier chapters automatically. (And the `'always'` mode supported by the engine has no UI option.)
- **Suggested Fix:** Decide explicitly before 1.0.0: if story films are meant to be part of the first-time experience, flip `defaultSettings().filmMode` to `'once'` (and update `tests/cinematics.test.ts:160`). Also consider offering a 3-way segmented control (`Once / Always / Off`) in Settings to match `FilmPlaybackMode`.

### 5.2 Touch power buttons ignore Mt. Audacity's FORM 27B suspension and show stale Faith costs
- **Priority:** `P1 (High)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `GPT 6.1 Terra` + `Low` — Touch HUD state sync plus quick visual styling for suspended buttons.
- **Where:** [src/ui/touch-controls.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/touch-controls.ts#L86-L95), [src/ui/touch-controls.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/touch-controls.ts#L140-L148)
- **Issue (plain English):** On Mt. Audacity, when the Auditor's FORM 27B suspends a Spot power, desktop HUD badges show the red `SUSPENDED` stamp (`hud.css:836`), but `TouchControls.update()` only checks `powers.energy < effectiveCost(meta.cost())` and never calls `powers.isSuspended(meta.kind)`. On phones/tablets, a suspended power button remains active, arms the tap reticle, and silently fails when tapped. Additionally, `syncCosts()` always prints raw `meta.cost()` instead of `effectiveCost` (missing Devotion Tier 3 discounts and 0-cost summit sandbox).
- **Suggested Fix:** Disable and style suspended buttons (`powers.isSuspended(meta.kind)`) with a `"Suspended"` indicator in `TouchControls.update()`, and pass `powers` into `syncCosts(powers)` so displayed costs reflect `effectiveCost()`.

### 5.3 `CommunityView.editHandle()` uses blocking `window.prompt()` (breaks in sandboxed iframes)
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `GPT 6.1 Terra` + `Low` — Replace with a tiny inline popover/input matching the Community Board's styling.
- **Where:** [src/community/community-view.ts](file:///home/aathiran23/Projects/idiotgame/src/community/community-view.ts#L251-L264)
- **Issue (plain English):** Clicking the creator handle pill calls `window.prompt(...)`. Besides clashing visually with the Heaven HR UI, Chrome/Safari/Firefox silently return `null` from `window.prompt()` inside cross-origin or sandboxed iframes — which directly conflicts with the Cloudflare Pages portal iframe deployment `host-bridge.ts` is built for.
- **Suggested Fix:** Swap `window.prompt()` for an inline `<input>` + Save/Cancel micro-form right inside the Community Board header or drawer.

### 5.4 `Pause` and `RequisitionModal` lack keyboard focus traps (`aria-modal="true"`)
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `GPT 6.2 Sol` + `Low` — Standard Tab/Shift+Tab wrap handler matching `CinematicPlayer`'s existing pattern.
- **Where:** [src/ui/pause.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/pause.ts#L676-L679), [src/ui/requisition.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/requisition.ts#L41-L46), [src/ui/requisition.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/requisition.ts#L163-L172)
- **Issue (plain English):** Both overlays declare `role="dialog"` and `aria-modal="true"`, and `CinematicPlayer` properly traps `Tab` ([src/cinematics/player.ts](file:///home/aathiran23/Projects/idiotgame/src/cinematics/player.ts#L411-L420)), but neither `Pause` nor `RequisitionModal` wraps `Tab`/`Shift+Tab`. Keyboard-only players can tab out of the modal onto the hidden pause button or browser chrome behind the backdrop.
- **Suggested Fix:** Extract a tiny `trapTabKey(event, container)` helper (reusing `FOCUSABLE_SELECTOR` from `src/ui/menu-nav.ts`) and wire it into `Pause` and `RequisitionModal`.

### 5.5 Settings Gameplay copy hardcodes "Earth & Boulder" for the aiming reticle
- **Priority:** `P2 (Medium)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — One-line copy polish.
- **Where:** [src/ui/settings-panel.ts](file:///home/aathiran23/Projects/idiotgame/src/ui/settings-panel.ts#L295)
- **Issue (plain English):** The **Aiming reticle** setting reads `"Ground guide for Earth & Boulder"`, even though the reticle tracks all 5 Spot powers (`Earth`, `Boulder`, `Nimbus`, `Tether`, `Chrono`), and on mountains without Earth (`mt-sizzle`, `mt-mirage`, `mt-audacity`) it shows the free-spot cursor crosshair.
- **Suggested Fix:** Update the subtitle to `"Cursor crosshair & ground guide for spot powers"`.

### 5.6 Two competing random boot-line lists overwrite each other mid-load
- **Priority:** `P3 (Nice-to-Have)`
- **Difficulty:** `Easy`
- **Recommended Model + Effort:** `Helium` + `Low` — Delete the redundant `BOOT_LINES` overwrite in `src/main.ts`.
- **Where:** [index.html](file:///home/aathiran23/Projects/idiotgame/index.html#L107-L148), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L118-L130), [src/main.ts](file:///home/aathiran23/Projects/idiotgame/src/main.ts#L202-L206)
- **Issue (plain English):** `index.html` immediately picks a line from its 28-line array and rotates it every 1,450 ms, then `src/main.ts` overwrites `.boot-status` with a different 11-line `BOOT_LINES` array a moment later, causing an abrupt text flash before `index.html`'s timer overwrites it back.
- **Suggested Fix:** Remove the duplicate `BOOT_LINES` overwrite in `src/main.ts` when `bootScreen.status` already has text from `index.html` (keeping `BOOT_LINES[0]` only as the fallback if `#boot-loading` was created dynamically).

---

## 1.0.0 Ship Readiness Summary

### Overall Verdict: **Fix P0/P1 First**

The core game is remarkably cohesive and well-tested (759/759 green tests, strict sim/render separation, deterministic physics, flat GPU geometry across restarts), **but it is not quite ready to tag 1.0.0** until the two P0 blockers and key P1 gameplay/delivery issues are resolved.

**Top 3 Takeaways:**
1. **Two quick P0 ship blockers:** Pressing `P` in Mountain Select/Challenges from Title drops into an unbuilt void (`src/ui/pause.ts:1681-1695`), and `host-bridge.ts` accepts `postMessage` config from any iframe parent without checking `event.origin`. Both are easy fixes.
2. **Real gameplay & default-experience hazards on later mountains:** Mt. Mirage's Pendulum #2 creates a 0.20 s notice-to-death trap off the preceding high-road deck, Mt. Sizzle's Bay B lava lure + Faith drain breaks baseline play (`0/3` bot wins), and `filmMode: 'skip'` currently hides all 14 authored story films (including the ending) from new 1.0.0 players by default.
3. **Web delivery weight & resilience:** A **2.26 MB** main JS chunk, **37 MB** of audio (largely uncompressed `.wav` voice clips), missing `webglcontextlost` recovery, and broken touch input on hybrid mouse+touch laptops will disproportionately hurt real-world 1.0.0 players on GitHub Pages / mobile.

---

### Action Plan Table

#### Must Fix Before 1.0.0
| # | Item | Priority | Difficulty | Recommended Model + Effort |
|---|---|---|---|---|
| 1.1 | Guard `P` key on `levels`/`challenges` when opened from Title (`pause.ts`) | `P0` | `Easy` | `Helium` (Low) |
| 1.2 | Enforce `event.origin` allowlist on `kga:host-init` (`host-bridge.ts`) | `P0` | `Easy` | `Gemini Neon` (Medium) |
| 1.3 | Fix Rank 9 `"incl. 2+ Sprint"` citation check (`progression.ts`) | `P1` | `Easy` | `Helium` (Low) |
| 1.4 | Close Requisition Desk on `R`/reset & fix `Enter` handling (`requisition.ts`, `main.ts`) | `P1` | `Easy` | `GPT 6.2 Sol` (Low) |
| 1.5 | Ensure distinct custom/community courses always rebuild 3D world (`main.ts` / `world.ts`) | `P1` | `Easy` | `Helium` (Low) |
| 1.6 | Lazily enable touch controls on first touch for hybrid laptops (`input.ts`) | `P1` | `Medium` | `GPT 6.2 Sol` (Medium) |
| 3.1 | Fix Mt. Mirage Pendulum #2 0.20 s death trap & add Pendulum fairness probe | `P1` | `Medium` | `Gemini Neon` (High) |
| 3.2 | Fix Mt. Sizzle Bay B lava-lure / Faith drain & bot counterweight flow | `P1` | `Medium` | `Gemini Neon` (High) |
| 4.1 | Code-split per-mountain views & cinematics to bring `index.js` under 2 MB | `P1` | `Hard` | `GPT 6.3 Astra` (High) |
| 4.2 | Add `webglcontextlost` / `webglcontextrestored` recovery (`renderer.ts`) | `P1` | `Medium` | `Gemini Neon` (Medium) |
| 4.3 | Transcode uncompressed `.wav` Gary voice/SFX assets in `public/assets/audio/` | `P1` | `Easy` | `DeepSeek v4.1 Flash 1214` (Low) |
| 5.1 | Confirm & fix `filmMode` default (`'once'` vs `'skip'`) so 1.0.0 players see story films | `P1` | `Easy` | `GPT 6.2 Sol` (Low) |
| 5.2 | Reflect FORM 27B suspension & `effectiveCost` on touch buttons (`touch-controls.ts`) | `P1` | `Easy` | `GPT 6.1 Terra` (Low) |

#### High-Value Quick Wins
| # | Item | Priority | Difficulty | Recommended Model + Effort |
|---|---|---|---|---|
| 1.7 | Ignore `<select>`/`contenteditable` in `Input`/`Pause` & clear drag on `blur` | `P2` | `Easy` | `Helium` (Low) |
| 1.8 | Catch non-JSON 2xx responses cleanly in `HttpCommunityService` | `P2` | `Easy` | `Helium` (Low) |
| 1.9 | Fix `!g.grounded` → `!g.grounded(now)` in `scripts/bot.ts` | `P2` | `Easy` | `Helium` (Low) |
| 2.3 | Break runtime circular imports (`sfx <-> voice`, `themes <-> custom-theme`) | `P2` | `Easy` | `Helium` (Low) |
| 2.6 | Add unit tests for `host-bridge`, `http-service`, and `Input` edge cases | `P2` | `Easy` | `Helium` (Medium) |
| 3.3 | Tune Mt. Blunder `goat 2` splat lip & Slope 1 boulder stalemate | `P2` | `Easy` | `Gemini Neon` (Medium) |
| 4.4 | Respect `screenShake` setting on Mt. Wipeout avalanche rumble (`renderer.ts`) | `P2` | `Easy` | `Helium` (Low) |
| 4.5 | Cache `trimLoopBounds()` & enable synth fallback for all climb tracks (`score.ts`) | `P2` | `Easy` | `Helium` (Low) |
| 4.6 | Sync `Hud` on dynamic OS `prefers-reduced-motion` changes (`main.ts`) | `P2` | `Easy` | `Helium` (Low) |
| 5.3 | Replace `window.prompt()` handle edit with inline form (`community-view.ts`) | `P2` | `Easy` | `GPT 6.1 Terra` (Low) |
| 5.4 | Add `Tab` focus trap to `Pause` and `RequisitionModal` | `P2` | `Easy` | `GPT 6.2 Sol` (Low) |
| 5.5 | Update Aiming Reticle description copy (`settings-panel.ts`) | `P2` | `Easy` | `Helium` (Low) |
| 1.10 / 4.7 / 5.6 | Zero-height `resize()` guard, `syncClimbSkin` on prep, cutscene cue while paused, deduplicate boot lines | `P3` | `Easy` | `Helium` (Low) |

#### Post-1.0.0 Refactors
| # | Item | Priority | Difficulty | Recommended Model + Effort |
|---|---|---|---|---|
| 2.1 | Decompose `src/main.ts` (2,198 L) into `climb-session`, `title-interaction`, `editor-host` | `P1` | `Hard` | `GPT 6.3 Astra` (High) |
| 2.2 | Split 2,000+ line god files (`world-scenery`, `custom-level`, `title-scene`, `wardrobe-view`, `fx`, `editor`) | `P2` | `Medium` | `DeepSeek v4.1 Flash 1214` (Medium) |
| 2.4 | Unify mountain directors & views behind a `MountainDirector`/`MountainView` registry | `P2` | `Medium` | `Gemini Neon` (Medium) |
| 3.4 | Smooth Mt. Audacity Act 3–4 zero-G void landing variance | `P2` | `Medium` | `Gemini Neon` (Medium) |
| 2.5 | Consolidate 8 duplicated cosmetic slot setters/hooks into a typed cosmetic map | `P3` | `Medium` | `DeepSeek v4.1 Flash 1214` (Low) |
| 3.5 | Review Gold Star completionist pacing (4,920 ★ shop vs 3,040 ★ one-time rewards) | `P3` | `Easy` | `GPT 6.2 Sol` (Low) |

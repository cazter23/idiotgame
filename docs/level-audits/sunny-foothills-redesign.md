# Sunny Foothills — Redesign Implementation Results

Implemented 2026-12-26 from [Sunny Foothills audit](sunny-foothills-audit.md) (baseline) and [Sunny Foothills specification](sunny-foothills-spec.md) (work packages SF-01 through SF-05).

## Summary of Changes

### SF-01: Authored Rock Encounters, Recovery Shelves & Catch Pockets
- **Pond recovery shelf (`x1205–1365`)**: Added a 160 px forgiving dry landing (`y2844–2834`, −3.5°) followed by a −13.4° tuck swell (`x1465–1625`) into the Bear takeoff patch (`x1720–1820`), preserving fast momentum flow while giving defensive pond rescues a clean shrine shelf.
- **Chasm exit shelf (`x2945–3160`)**: Added a 215 px near-level shelf (`y2694–2688`, −1.6°) so chasm saves and shrine prayers resolve before Tier 1 activates (`fromX: 3200`).
- **Two distinct boulder tiers (`maxSpawns: 2` each)**:
  - **Tier 1 (Block & Pass)**: `fromX: 3200, toX: 3560, spawn: { x: 3620, y: 2500 }` (`minGapMs: 4400, maxGapMs: 5600`). Verified that a low 60–62 px Earth wall blocks and shatters the full natural boulder radius range (`r = 18..30`) while allowing a short forward/up gust exit.
  - **Middle shelf (`x3640–3845`)**: 205 px level pause with a shallow physical catch saddle (`x3695–3785`), separating Tier 1 from Tier 2 and serving as the optional Quarry Trestle staging area.
  - **Tier 2 (Visible Interception)**: `fromX: 3860, toX: 4240, spawn: { x: 4260, y: 2344 }` (`minGapMs: 4400, maxGapMs: 5600`), giving clear sightline and lead-aiming space before Storm Knoll.
- **Explicitly simulated gravel catch pockets (`boulderCatches` + `BOULDERS.catchDrag = 0.88`)**: Placed at the foot of Tier 1 (`x3140–3215`), middle shelf (`x3665–3815`), and upper runout before Storm Knoll (`x4285–4395`). Rolling rocks entering a gravel pocket visibly decelerate to rest and crumble via `BOULDERS.crumbleMs` instead of rolling back through earlier encounters or into the Storm teaching stance. Rendered with matching gravel beds and rear timber crib bumpers (`src/render/world-terrain.ts`).

### SF-02: Truthful Outcome-Aware Teaching & Phone-Safe Framing
- **Semantic `hazardCounter` event (`src/sim/sim.ts`)**: Emitted directly by `RollingBoulder` (`block`, `ricochet`, `smash`, `bullseye`) and `StormCloud` (`rod`, `scatter`) with hazard ID, power kind, and outcome—zero display-text parsing.
- **Outcome-aware `TutorialState` (`src/ui/tutorial-state.ts`, `src/sim/level.ts`)**:
  - Added `{ kind: 'counter', ... }` completion condition for `earth-wall` (`3180–3650`) and `boulder-smash` (`3670–4280`, `bypassAfterX: 3670`).
  - Casting Earth or Boulder in empty space now displays a brief neutral cast acknowledgement (`kind: 'ack'`, styled `.is-ack`) rather than a false `"Nice save! Heaven HR approves."` celebration.
  - Passing a zone via another power or upper route cleanly retires the step into `alternateIds` separately from `learnedIds`.
  - Enforced **death precedence**: any same-tick `death` cancels completion celebrations so a cast contributing to a death never flashes a rescue celebration.
  - Updated Storm copy to natural power wording with separate key badge: `Plant a tall **Earth** (**{earth}**) pillar beside Gary...`.
- **Phone & desktop framing (`src/ui/hud.css`, `src/render/renderer.ts`, `src/sim/sim.ts`)**:
  - Gated the initial `"Gary wants to touch the sun..."` banner to base camp (`gary.x < start.x + 300`, 3400 ms) and compacted `.msg` on short viewports (`max-height: 450px`).
  - Tucked `.tutorial-memo` into the open top-left sky below `FAITH` / `Deaths` on short landscape viewports (`max-height: 450px`), eliminating overlaps over Gary, the chasm coin/spikes, and the storm rod zone.
  - Added gesture-stable hazard-aware vertical framing in `Renderer.desiredLookAheadY()` near storm clouds (`+1.2`) and chasms (`-0.95`).

### SF-03: Connected Upper Routes & Starter-Kit Combinations
- **Bear Picnic Lookout (`x1850–2290, y2604`, `role: 'lookout'`)**: Extended `x2` from `2230` to `2290` and raised deck slightly (`y2604`) after simulation testing revealed Gary could re-aggro the bear upon dropping off at `x2230`. Now connects takeoff patch `x1720–1820` via **Earth springboard → Gust** directly onto the deck and out to the dry reconnection (`x2280–2380`), saving **6.70 s** (`3.25 s` vs `9.95 s` lower trail). Styled with an entry chevron post, rear picnic bench, and exit apron.
- **Quarry Loading Trestle (`x3790–4180, y2280`, `role: 'quarry'`)**: Connects the middle shelf staging area (`x3745–3810`) over Tier 2 to the upper landing (`x4260–4340`) with ≥ 78 px lower headroom. Earth springboard → Gust clears the section in **4.33 s** vs **9.65 s** lower trail (**5.32 s faster**), while missed attempts drop recoverably onto the lower Tier 2 slope. Styled with an entry marker and timber hoist A-frame.
- **Sky-rock preview alignment (`src/render/sky-rock-markers.ts`)**: Updated `firstSkyRockSurfaceY()` to check `solid: true` platforms while matching one-way pass-through behavior (`CAT.oneWay`).

### SF-04: Bridge Dive & Storm Knoll Clarity
- **Localized Chasm Drop-Board Panel (`dropPanelWidth: 64`)**: **Full localized collision implemented** in `src/sim/hazards/chasm.ts` and `src/render/hazards/chasm-view.ts` (opt-in via `ChasmDef.dropPanelWidth`, leaving later mountains untouched). Bridge splits into 3 static bodies (solid left/right flanks + 64 px center panel). On dive commit, only the center panel opens (`collisionFilter.mask = 0`, no whole-span `phaseBridgeUntil`), driving hinged twin trap-planks in `ChasmView`. Airborne passes never force the panel open; resets close it cleanly.
- **Storm Knoll (`x = 4580`, `rodHintX = 4648`)**: Near-level stance (`x4525–4670`, `y2300–2292`) with `StormCloud.recommendedRodHeight(rodX)` derived directly from `strike()`'s `GARY.radius` and `STORM.handReach` rules. `StormView` renders a subtle pulsing golden rod placement & height guide in Casual until a tall pillar is raised or the cloud is resolved.

### SF-05: Scenery, Splits, Finish Alignment, Audio & Records
- **Rock chute scars & catch basins**: Added static rocky chute outcrops behind each `boulderZones` spawn point and gravel catch-bed + timber bumper visuals for `boulderCatches` in `src/render/world-terrain.ts`.
- **Finish alignment**: Reduced `SUMMIT_FLAG_BACK_PX` from `125` to `42` in `src/render/world-scenery.ts` so the summit flag pole aligns with the actual `summitX = 5140` finish threshold.
- **Sprint splits updated**: `Pond Crossing (1280)`, `Bear Ridge (2300)`, `Boulder Shelf (3740)`, `Storm Knoll (4720)`. Existing Sprint medal targets (`45 / 36 / 28 / 22 s`) remain well-calibrated against measured routes (18 s optimized gust Sprint, 28.2 s Official seed-1001 combo route, 36 s reactive Sprint).
- **Record & ghost compatibility**: `COURSE_REVISION = 2` (`src/ui/run-records.ts`, `src/ui/sprint-ghost.ts`) already archives legacy rev-1 Casual/Sprint PBs non-destructively and rejects rev-1 ghosts without erasing career progress or medals. No further revision bump was required within the uncommitted rev-2 working tree.
- **Audio (`music-climb.mp3`) triage**: Verified `public/assets/audio/music-climb.mp3` (2.17 MB) exists on disk and loads **HTTP 200 OK** via `fetch` after user gesture (`Resume`) on Vite dev server with zero console errors. The baseline audit's warning was a transient navigation-abort artifact, not a shipped asset-path defect.
- **Docs**: Updated Sunny Foothills `?at=` shortcuts in `README.md` and `AGENTS.md`.

## Final Encounter Layout & Key Deviations from Proposal

| Section | Final Coordinates | Deviation / Note |
| --- | --- | --- |
| Base camp & meadow | `x0–900` (`y3000 → 2850`) | Unchanged. |
| Pond & recovery shelf | Water `x900–1160`; dry shelf `x1205–1365` (`y2844–2834`) | Added −13.4° swell (`x1465–1625`) after recovery shelf so momentum routes retain ski-tuck carry into the Bear takeoff patch. |
| Bear Plateau & Lookout | Trail `x1820–2380` (`y2750–2738`); Lookout `x1850–2290, y2604` | Extended deck right edge +60 px (`2230 → 2290`) and raised 8 px so Gary exits cleanly past bear aggro onto the dry reconnection. |
| Chasm & Exit Shelf | Chasm `x2650–2900` (`dropPanelWidth: 64`); Exit shelf `x2945–3160` (`y2694–2688`) | Widened center panel to 64 px with slight center-centering `diveVx` so Gary never clips the left plank lip on commit. |
| Tier 1 (Earth Wall) | Trigger `x3200–3560`; spawn `x3620, y2500`; `maxSpawns: 2`; foot catch `x3140–3215` | Slope kept at ~21.8° (`y2688 → 2496`) for natural boulder speed; middle shelf sits at `y2496–2514` (~90 px lower than draft `y2400` to keep comfortable slopes). |
| Middle Shelf & Catch | `x3640–3845` (`y2492–2514`); catch pocket `x3665–3815` | Added explicit `boulderCatches` gravel drag (`0.88`) so Tier 2 rocks settle and crumble around `x3736` instead of rolling down Tier 1. |
| Tier 2 & Quarry Trestle | Trigger `x3860–4240`; spawn `x4260, y2344`; `maxSpawns: 2`; Trestle `x3790–4180, y2280` | Gentle 19.6° slope (`y2492 → 2342`) ensures ≥ 78 px lower headroom under the trestle while keeping Earth→Gust launch comfortably reachable. |
| Upper Catch & Storm Knoll | Catch `x4285–4395`; stance `x4525–4670` (`y2300–2292`); cloud `x4580`, `rodHintX: 4648` | Keeps residual Tier 2 rocks out of the Storm stance. |
| Summit & Sun | `summitX: 5140` (`y2092`); `sun: { x: 5310, y: 1718 }` | Preserved exact 370 px sun elevation offset above summit floor; flag pole aligned at `summitX`. |

## Before / After Route Measurements

All baseline bot rows use the unmodified `scripts/bot.ts` strategies (`--level=tutorial --report`, default `gust,earth,boulder` kit).

| Strategy | Mode / seeds | Before (Audit) | After (Redesign) |
| --- | --- | --- | --- |
| Reactive walls, 600 ms | Casual / 1–10 | 10/10, **87 s**, 0.0 deaths, stall 9.85 s | 10/10, **80 s**, **0.0 deaths**, 0.0 denials, stall 10.78 s (130 px bot wall) |
| Reactive walls, 900 ms | Casual / 1–10 | 10/10, **84 s**, 0.7 deaths, stall 14.12 s | 10/10, **72 s**, **0.1 deaths**, 0.0 denials, stall 11.55 s |
| Gust rocks uphill, 600 ms | Casual / 1–10 | 10/10, **103 s**, 0.2 deaths, stall **47.47 s** (1000 px rollback) | 10/10, **76 s**, **0.0 deaths**, 0.0 denials, stall **14.25 s** (no rollback) |
| Sky-boulder strategy, 600 ms | Casual / 1–10 | 10/10, **88 s**, 0.7 deaths, stall **42.55 s** | 10/10, **70 s**, **0.0 deaths**, 0.0 denials, stall **12.05 s** |
| Proactive momentum, 600 ms | Casual / 1–10 | 10/10, **42 s**, 0.1 deaths, stall 16.88 s | 10/10, **46 s**, 0.4 deaths (Tier 1), stall 11.62 s |
| Reactive walls, 600 ms | Sprint practice / 1–5 | 5/5, **70 s**, 2.8 deaths, stall 16.48 s | 5/5, **36 s**, **0.0 deaths**, 0.0 denials, stall 7.80 s |
| Proactive momentum, 600 ms | Sprint practice / 1–5 | 5/5, **21 s**, 0.0 deaths, stall 0.70 s | 5/5, **18 s**, **0.0 deaths**, 0.0 denials, stall 0.80 s |

### Authored Route & Edge-Case Demonstrations
- **Official Sprint seed 1001 (`ironGary: true`, 1 life, Bear Lookout Earth→Gust combo)**: **WIN in 28.20 s**, 0 deaths, 0 Faith denials, `bearLookoutLanded: true`, 24 gusts + 2 earth casts.
- **Bear Lookout section (`x1700 → 2340`, Casual seed 1)**: Earth springboard → Gust combo **3.25 s** (`landedDeck: true`, 0 deaths, 2 casts) vs lower-trail bear spook **9.95 s** (0 deaths, 1 cast) — **6.70 s faster**.
- **Quarry Trestle section (`x3700 → 4280`, Casual seed 1)**: Earth springboard → Gust combo **4.33 s** (0 deaths, 2 casts, skips Tier 2 boulders) vs lower-trail interception **9.65 s** (0 deaths, 1 cast) — **5.32 s faster**.
- **Missed upper-route recovery + Feather Landing**: Weak/missed Quarry launch drops safely onto lower Tier 2 trail (`alive: true, endX: 3991`); high-arc drop off Quarry Trestle caught cleanly with upward gust (`featherCaught: true, alive: true`).
- **Sky Boulder friendly fire**: Dropping directly on Gary kills him with `kind: 'smitten'`, `"Struck by divine geology. (That was you.)"`.

## Verification Results

- **Commands**: `npm run typecheck` (pass), `npm test` (**599/599 passing**, including new isolated tests for `boulderCatches`, `hazardCounter`, outcome-aware `TutorialState` ack/counter/alternate/death-precedence, localized chasm drop-panel collision/airborne-pass/reset, and storm `recommendedRodHeight`), `npm run build` (pass).
- **Browser inspection (`http://localhost:4173/?level=tutorial`)**:
  - **1280×720 desktop**: Verified Bear Lookout, hinged Chasm drop-panel opening with coin & spikes, Tier 1 low-wall block & truthful tutorial progression, Middle Shelf gravel catch pocket & Quarry Trestle hoist frame, Storm Knoll cloud + subtle golden rod height guide, and aligned Summit flag + sun celebration.
  - **844×390 landscape**: Verified Chasm (tutorial card tucked in top-left sky; Gary, open center panel, coin, and spikes completely unobstructed) and Storm Knoll (cloud, sparkles, Gary, and rod placement zone clear of top banner and bottom bar).
  - **GPU / restart check (`?fps`)**: Textures remained flat (`21t`) across restarts; geometries stayed flat (`258g → 258g`) between consecutive `1280×720` restarts, with `307–384` draw calls and `77k–133k` triangles across sections.

## Remaining Limitations & Human Playtesting Questions

- **Physical touch device & drag comfort**: Phone framing was verified in `844×390` viewport emulation; physical-device thumb reach, drag calibration at base camp, and touch target feel still need human playtesting.
- **844×390 Storm Knoll minor corner overlap**: On `844×390`, the bottom-right corner of the top-left `Summit Storm` tutorial card can graze the far-left ~35% edge of the storm cloud while Gary approaches, though the cloud body, sparkles, Gary, and rod patch remain readable.
- **Dev `?fps` panel overlap**: On desktop with `?fps` enabled, the bottom-left FPS debug panel overlaps the bottom-left tutorial card (normal gameplay without `?fps` is unaffected).
- **Human playtesting questions**:
  1. Do first-time players naturally discover the short gust exit over a low Earth wall after blocking Tier 1, or do they still wait for the wall to sink?
  2. Does the visual contrast between the Bear Picnic Lookout and Quarry Trestle clearly invite an Earth springboard → Gust attempt without extra UI text?
  3. Does the subtle golden storm-rod height guide read as an optional aiming hint rather than a mandatory target box?

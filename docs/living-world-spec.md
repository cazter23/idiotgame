# Living World & Environmental Storytelling Spec

Implementation brief for enriching *Keep Gary Alive* levels with stronger environmental storytelling, reactive wildlife, foreground/midground depth, and persistent run traces — while preserving crisp 2D gameplay readability and tight WebGL performance.

Read `AGENTS.md` first for repo rules, commands, and architecture.

---

## 1. Goals & Non-Negotiable Constraints

### Tone
- **Heaven HR / Junior God slapstick:** visual gags about earlier failed climbs, overly earnest warning signs, and unbothered mountain wildlife witnessing Gary's idiocy. Never gore; keep the chunky stylized toon diorama look (`toon()`, `part()`, ink outlines).
- **Readability first:** Gary (`z = 0`), active hazards, dotted danger lines, and telegraphs must remain immediately readable at a glance. Environmental detail frames the trail — it never competes with silhouettes on `z = 0`.

### Hard Technical Rules
1. **Pure simulation (`src/sim/**`):** Never import `three` or touch `window`/`document`. Only pure-data level descriptors (`SceneryPropDef`, `MidgroundDef`, etc.) may be added to `src/sim/level.ts` and `src/sim/levels/*.ts`. Zero gameplay physics changes.
2. **Depth-lane discipline (`src/render/coords.ts`):**
   - Gameplay (`z = 0`), shrines (`SHRINE_Z = -1.3`), graves (`GRAVE_Z = -1.95`), spooked bears (`BEAR_SCARED_Z = -2.65`), and summit flag (`SUMMIT_FLAG_Z = -3.35`) are reserved.
   - Background storytelling props live at **`z ≤ -3.7`** (`DECOR_FRONT_Z` to `DECOR_BACK_Z`) and must register clear zones in `vignetteClearZones(level)` so random trees never overlap them.
   - Foreground parallax framing lives at **`z = +1.55 .. +2.35`** (`FRONT_Z = 2.6`) and must stay **strictly below the walkable surface** (max top height ≤ `terrainY - 0.1` or tucked into the cliff lip) so it never occludes Gary's feet, hazards, or touch targets.
3. **Draw-call & GPU-memory budget:**
   - Static props go into `decor` or `clutterDecor` in `WorldView` so `bakeStatic(..., 34)` merges them into chunked meshes (minimal extra draw calls).
   - Repeated animated elements (scatter birds, foreground tufts, shrine ribbons, run-scar decals) must use `THREE.InstancedMesh` or fixed-size pools with **zero per-frame allocations**.
   - Every new geometry/material/texture/CanvasTexture must be registered in `staticDisposables` (or disposed in `dispose()` / `setSim()`). Verify with `?fps` that GPU **geometries and textures stay flat** across restarts and mountain switches.
4. **Quality presets (`low` / `medium` / `high`):**
   - `low`: hide `clutterDecor` (including foreground parallax tufts), scatter birds, run-scar decals, breath puffs, and non-essential ambient particles; keep storytelling props/signs and core silhouettes intact.
   - `medium`: keep storytelling props, scatter birds, and run scars; disable shadows on clutter/foreground.
   - `high`: full effect set.

---

## 2. Phased Workstreams

Implement in order (or split Phases 1–4 across parallel tracks if needed; each phase is independently shippable and testable).

### Phase 1 — Environmental Storytelling Vignettes & Base Camp Incident Board

**What to build:**
1. **Extend `SceneryPropDef` (`src/sim/level.ts`):**
   Add pure-data storytelling prop kinds (alongside existing `picnic`, `crate`, `snappedTrunk`, `cairn`):
   - `incidentBoard`: Heaven HR wooden sign near Base Camp displaying `"DAYS SINCE LAST INCIDENT"` with a hinged number tile (`0` — flips/drops with a little wobble on `death` events, or shows `1` until Gary's first death of the climb, then drops to `0`).
   - `clawedPost`: gouged tree trunk / signpost with a shredded red beanie + sticky honey pawprints leading back toward the woods (bear foreshadowing).
   - `singedGear`: inside-out scorched umbrella or smoking charred boot perched on a rock/stump (storm cloud foreshadowing).
   - `flattenedCamp`: small explorer tent squashed flat under a boulder with a dented hard hat beside it (boulder chute foreshadowing).
   - `bentSign`: metal trail marker bent into a V-shape with horn scuffs (mountain goat foreshadowing).
   - `oldShrine`: mossy, lopsided stone pillar or tiny overgrown shrine from a "previous junior god" (e.g. crooked plaque `"BIG WHOOSH '98"`).
   - `closedBarrier`: wooden `"TRAIL CLOSED"` sawhorse smashed/tilted near frost zones (Mt. Blunder Ice Luge / Frost Gorge).
2. **Build props in `src/render/vignettes.ts`:**
   - Place static meshes into `decor` (baked via `bakeStatic`) and keep any animated/CanvasTexture pieces (like the flipping incident counter tile) tracked in `vignettes` with proper `update(t)` / `onEvents(events)` / `dispose()`.
   - Update `vignetteClearZones(level)` so every new prop kind reserves a clear radius (`75–95 px`).
3. **Curate mountain narratives (`src/sim/levels/tutorial.ts` & `src/sim/levels/mt-blunder.ts`):**
   - **Sunny Foothills (`tutorial.ts`):** Place `incidentBoard` near Base Camp (`x ≈ 140`), `clawedPost` ahead of Bear Ridge, `flattenedCamp` near the boulder slope approach, `oldShrine` tucked along the alpine climb, and `singedGear` before the summit storm.
   - **Mt. Blunder (`mt-blunder.ts`):** Build a subtle 3-act "doomed rescue expedition" thread — `incidentBoard` at Base Camp, `bentSign` before Goat Gorge, `closedBarrier` entering the Downhill Ice Luge (`x ≈ 4160`), `singedGear` before Thunder-Bear Terrace (`x ≈ 5400`), `oldShrine` in Act 2/3, and `flattenedCamp` before Quarry Chute.

**Touchpoints:** `src/sim/level.ts`, `src/sim/levels/tutorial.ts`, `src/sim/levels/mt-blunder.ts`, `src/render/vignettes.ts`, `src/render/world.ts`.

---

### Phase 2 — Reactive Scenery & Living Critters

Build on the existing `WorldView.onEvents(events)` pipeline (which already drives grass gust bending and `m.gustReact` on marmots):

1. **Marmot Greek Chorus Upgrades (`src/render/world.ts`, `src/render/world-scenery.ts`, `src/render/models/`):**
   - React to nearby `SimEvent`s (within ~420 px of a marmot):
     - `death`: nearby marmot pops up a tiny wooden **scorecard paddle** (deterministic score from `sim.deaths` / impact, e.g., `9.4`, `2.1`, `10!`, rendered on a small shared CanvasTexture atlas) for ~2.5 s, or covers its eyes on `splat`/`flattened`.
     - `shrine`: marmot cheers / does a little bow toward the new shrine (extra enthusiastic for Tier 3 gilded shrines).
     - `boulderLanded` / `lightning`: marmot briefly ducks down behind its rock/burrow (`duckTimer`), then peeks back up.
   - Keep existing `MARMOT_GAGS` (`sketch`, `practiceHop`, `miniShrine`, `honeyHeist`, `sled`, `staticSummit`) working seamlessly.
2. **Perched Scatter Birds (Instanced, ≤ 2 draw calls) (`src/render/ambient.ts` or new `src/render/wildlife.ts`):**
   - Place 6–10 perched toon crows / alpine choughs on trail signs, dead trees, and ridge rocks (seeded deterministically from level geometry, hidden on `low` quality).
   - Idle: occasional head-bob / wing-tuck.
   - Reactive: when `gust`, `boulderLanded`, `lightning`, `boulderSmash`, or `goatHit` fires within ~320 px, nearby perched birds flush upward and glide away in an arc across the background (`z = -3.8..-5.5`), respawning cleanly on `setSim()` / reset.
3. **Reactive Prayer Flags, Trail Ribbons & Impact Shakes (`src/render/vignettes.ts`, `src/render/fx.ts`):**
   - Pass `onEvents(events)` into `vignettes`:
     - Summit prayer flags (and any new trail-sign cloth ribbons) whip dramatically when a `gust` passes nearby or when `sim.wind.phase === 'blow'` in alpine crosswind zones.
     - On `boulderLanded` near meadow/alpine trees, emit a quick stylized burst of leaves (or snow puffs in ridge biome) from `FX` (`src/render/fx.ts`).
4. **Cold-Air Breath Puffs (`src/render/fx.ts`):**
   - When Gary (alive) or a nearby bear/goat is inside a `ridge` biome or `iceZone`, emit tiny rising white breath puffs every ~1.8 s on `medium`/`high` quality (pooled particles, zero allocations).

**Touchpoints:** `src/render/world.ts`, `src/render/world-scenery.ts`, `src/render/vignettes.ts`, `src/render/ambient.ts` (or `src/render/wildlife.ts`), `src/render/fx.ts`.

---

### Phase 3 — Foreground Parallax Framing & Midground Life

1. **Low Foreground Silhouette Layer (`src/render/world-scenery.ts`):**
   - Scatter sparse, biome-appropriate low-profile props along the front lip (`z = +1.55 .. +2.30`) inside `clutterDecor` (so they auto-bake into static chunks and automatically hide on `low` quality!):
     - Meadow: short grass blades, tiny fern tips, smooth pebbles.
     - Alpine / autumn-storm: fallen golden/rust leaves, small slate chips, dry twigs.
     - Ridge: low rounded snow mounds, frost pebbles.
   - **Strict occlusion guard:** top of every foreground mesh must sit at or below `terrainY(sx) - 0.08` (tucked against the front cliff edge) and skip pond/chasm X spans so foreground silhouettes never poke into the playable strip.
2. **Distant Midground Life (`src/render/midground.ts` & `src/sim/level.ts`):**
   - Extend `MidgroundDef` with optional landmarks:
     - `cableCar?: { x1: number; x2: number }`: a tiny silhouetted cable car gliding slowly along a distant wire across a valley gap (`z ≈ -18`, Mt. Blunder Act 2/3).
     - `cabinX?: number`: a tiny distant valley cabin tucked on the near ridge spur with a slow rising smoke wisp (reusing instanced/pooled smoke spheres).
   - Keep both un-outlined, `castShadow = false`, and hidden on `low` quality (`decorGroup`).
3. **Biome-Adaptive Wind Particles (`src/render/ambient.ts`):**
   - In `autumn-storm` theme (`mt-blunder`), tint meadow/alpine drift motes with warm fallen-leaf hues and give them a slight tumbling flutter.
   - When `sim.wind.strength > 0.1` (crosswind telegraph/blow), stretch/accelerate ridge spindrift particles horizontally in `sim.wind.dir` so wind gusts feel dramatic and readable in the air.

**Touchpoints:** `src/sim/level.ts`, `src/sim/levels/mt-blunder.ts`, `src/render/world-scenery.ts`, `src/render/midground.ts`, `src/render/ambient.ts`.

---

### Phase 4 — Persistent Run Scars & Livelier Shrines

1. **Pooled Run-Scar Decals (`src/render/fx.ts` or `src/render/scars.ts`):**
   - Fixed-size instanced/pooled ground decals laid flat on the terrain slope (just behind/on the trail surface, `y = terrainY + 0.03`, `z = -0.35..+0.35`, cleared on `setSim()` / restart, disabled on `low` quality):
     - **Lightning scorch ring** on `lightning` events (dark soot ring + faint fading ember ring).
     - **Boulder impact scuff** on `boulderLanded` (`god: true`) / `boulderSmash` (cracked stone ring).
     - **Frost skid marks** along the ground while Gary is actively Ice Surfing (`g.isSurfing(sim.now)`).
   - Ring-buffer cap (e.g. max 24 decals per type) so memory & draw calls stay bounded forever.
2. **Livelier Shrines (`src/render/models/landmarks.ts`, `src/render/world.ts`):**
   - Add a tiny fluttering cloth ribbon / pennant to planted shrines (animated alongside existing `flames` / `shrineAccents` in `WorldView.update`).
   - Increase warm lantern/flame glow smoothly as Sunset Sprint twilight deepens (`Atmosphere` dusk factor).

**Touchpoints:** `src/render/fx.ts` (or `src/render/scars.ts`), `src/render/models/landmarks.ts`, `src/render/world.ts`.

---

### Phase 5 — Optional Landmark Audio Pockets (Stretch / Follow-up)

If time/scope allows, wire lightweight positional ambience in `src/audio/` driven strictly by `sim.gary.x` proximity to existing `LevelDef` landmarks (never touching `src/sim/**`):
- Gentle waterfall/creek bed swelling near `level.midground?.waterfallX` and ponds.
- Subtle wooden creak / flapping cloth accent near `summitX` prayer flags and windy ridges.
- Soft bird-flutter cue when perched scatter birds flush (respecting `sfxVolume` and `muted`).

---

## 3. Verification & Acceptance Criteria

### Automated Tests (`tests/`)
Add lean, durable invariant tests (avoid asserting CSS strings or brittle coordinate tables):
1. **Pure sim & level invariants:** Existing `tests/levels.test.ts` and `tests/arch.test.ts` pass; every new `SceneryPropDef` kind produces a clear zone in `vignetteClearZones(level)`.
2. **Visual lifecycle & disposal:** Building `WorldView` / `MidgroundView` / `AmbientLife` across both `tutorial` and `mt-blunder`, firing `gust`, `death`, `shrine`, `boulderLanded`, `lightning`, and `iceSurf` events, toggling `setQuality('low' | 'medium' | 'high')`, and calling `setSim()` across restarts + mountain switches leaves **zero leaked listeners/objects** and respects `low` quality visibility rules.
3. **Occlusion guard:** Test that foreground `FRONT_Z` props never exceed the terrain surface height and never spawn inside `ponds` or `chasms`.
4. **Full suite:** `npm run typecheck`, `npm test`, and `npm run build` all pass cleanly.

### Visual & Performance Check (Required before wrap-up)
Open in the browser (`npm run dev`):
- Inspect Sunny Foothills (`?level=tutorial&fps`) and Mt. Blunder (`?level=mt-blunder&fps`, plus `?at=4150` Ice Luge, `?at=5400` Thunder-Bear, `?at=8600` Bees on Ice, `?at=11100` Summit) and Sunset Sprint (`?level=mt-blunder&mode=sprint&fps`).
- Confirm:
  - Foreground parallax never obscures Gary, danger lines, or hazards.
  - Incident board flips on death; marmots react to deaths/shrines/boulders; perched birds scatter cleanly on gusts/impacts.
  - Run scars appear on lightning/boulders/ice surf and clear cleanly on restart (`R`).
  - `?fps` draw calls stay modest (target ≤ +10–15 draw calls vs baseline) and GPU **geometries/textures stay completely flat** across 3+ restarts and mountain switches.
  - Low quality preset cleanly strips clutter/foreground/scars without breaking gameplay clarity.

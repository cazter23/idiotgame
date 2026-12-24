# Mountain #3 (`Mt. Wipeout`), Power #4 (`Nimbus Cloud`), & Loadout Picker Spec

Implementation brief for the next major gameplay milestone of *Keep Gary Alive*:
1. **Power #4 — Nimbus Cloud (`nimbus`)**: a springy, mid-air-placeable cloud bounce pad in the Spot slot.
2. **2-of-3 Spot Power Loadout Picker**: pick any 2 Spot powers (`Earth`, `Boulder`, `Nimbus`) alongside always-equipped `Gust`, seamlessly integrated with **Sunset Sprint** PBs, ghosts, and skill-gap tech.
3. **Mountain #3 — `Mt. Wipeout` (`mt-wipeout`, `CASE #003 · OVERTIME MANDATORY`)**: a glacier-and-aurora roller-coaster mountain with 2 new signature hazards (**Growing Snowball** and **Hot-Spring Geyser**), a brand-new `glacier-aurora` visual theme, custom travel poster, retro ski-resort environmental storytelling, and multi-route set pieces designed around loadout trade-offs.

Read `AGENTS.md` first for all repo rules, commands, and architecture invariants.

---

## 1. Non-Negotiable Architecture & Design Rules

1. **Pure simulation (`src/sim/**`):** Never import `three`, never touch `window`/`document`, never use `Math.random()` (use `sim.random()` / `ctx.random()` / `chatter()`).
2. **Fairness (`tests/fairness.test.ts`):** Every new hazard (`Snowball`, `Geyser`) must give **≥ 1.2 s** from Gary's `?` telegraph to death across every placement.
3. **Dialogue rules (`src/sim/lines.ts`, `tests/dialogue.test.ts`):**
   - Gary's lines: lowercase, earnest, dumb, ≤ 30 chars (`SHOUTING` ok, no Capitalised Words).
   - Death causes: dry deadpan sentences; end with `(That was you.)` **if and only if** a player power caused it.
4. **Tuning in `src/sim/config.ts`:** Every new gameplay number lives in `config.ts` with a `/** plain-English comment */` and `[min, max]` range, exposed in `TUNING`, and read at use time.
5. **All 3 loadouts viable everywhere:** `Sunny Foothills`, `Mt. Blunder`, and `Mt. Wipeout` must each be 100% beatable with **every** valid 2-of-3 Spot loadout (`['gust','earth','boulder']`, `['gust','nimbus','earth']`, `['gust','nimbus','boulder']`). Teach `scripts/bot.ts` how to use `nimbus` and counter `snowball` & `geyser`.
6. **Performance & GPU hygiene:** Keep draw calls lean, pool/share geometries & materials, dispose everything on mountain switch, and verify flat GPU geometry/texture counts across restarts with `?fps`.

---

## 2. Phase 1 — Power #4: Nimbus Cloud (`nimbus`)

### Core Mechanic & Feel
- **Slot & Gesture:** Spot power (`gesture: 'spot'`). Click/tap **anywhere** — on the ground, mid-air, or over a chasm/pond — to conjure a chunky, golden-rimmed springy cloud cushion (`NIMBUS` config group in `src/sim/config.ts`).
- **Lifecycle (`src/sim/powers.ts`):**
  - Short poof-in windup (`~90 ms`) so frantic last-frame spam still requires anticipation, then active hold (`~4.5 s`), then gentle dissolve (`~350 ms`).
  - **Max active:** `2` (casting a 3rd dissolves the oldest).
  - **Faith cost:** `~20` (sits between Gust's `8–28` and Earth/Boulder's `26–30`, rewarding chaining & Divine Flow discounts).
  - **One-way spring platform (or soft bounce collider):** Does **not** act as a brick wall blocking Gary from below or the side; anything descending/moving onto the cushion **boings** upward with a slight forward bias (`upVel`, `forwardBias`, configurable in `POWERS.nimbus`).
- **Slapstick Backfire (`(That was you.)`):**
  - Sets `g.lastGodTouchAt = now; g.lastGodTouchKind = 'nimbus';` on bounce, with brief `ignoreImpactUntil` (`~300 ms`) so the bounce itself never hurts Gary — **but** bouncing him into a storm cloud, spike floor, cliff wall, or fatal fall credits you:
    - e.g. `"Trusted a cloud with his spine. (That was you.)"`, `"Boinged straight into the afterlife. (That was you.)"`, `"Took a miraculous shortcut into a cliff. (That was you.)"`.
- **Gary's Shrine Names (`SHRINE_NAMES.nimbus`):**
  - e.g. `'the squishy sky'`, `'the big marshmallow'`, `'boing god'`, `'the fluffy trampoline'`.

### Sunset Sprint & Skill-Gap Integration
- **Alley-Oop (`alleyOop` synergy or Sprint tech):** Gusting Gary forward shortly after a Nimbus bounce (`< 650 ms`) grants a bonus forward speed surge + Sprint Zeal burst + `"ALLEY-OOP! +ZEAL"` HUD callout.
- **Surf Launch:** Ice Surfing off an ice edge onto a Nimbus preserves horizontal momentum and launches a high-speed crevasse jump.
- **Clutch Save:** Catching a fast-falling Gary (or a Gary dropping past `clutchChasmDrop` in a chasm) on a Nimbus counts as a **Clutch Save** (`CLUTCH! +18`, Hyped!, +Zeal).
- **Cross-Power & Hazard Synergies (`SynergyKind` additions in `src/sim/sim.ts`):**
  1. **`skyPunt` (Nimbus + Rolling Boulder / Growing Snowball):** A rolling boulder or snowball hitting a Nimbus vaults cleanly *over* Gary (refunds Faith, `"SKY PUNT! +16"`). If the vaulted rock lands on a bear, goat, or beehive, trigger its normal spook/daze/knock!
  2. **`superBoing` (Nimbus + Sky Boulder):** Dropping a Sky Boulder onto an active Nimbus bounces it uphill/forward in a high arc like a cannonball (refunds Faith, `"SUPER BOING! +18"`), smashing anything it lands on.
  3. **`staticCushion` (Nimbus + Storm Cloud):** A Nimbus placed beneath a storm cloud absorbs one lightning bolt, briefly crackling as a charged cushion (`~3.5 s`) that zaps nearby bears/goats (and non-lethally bumps/startles Gary if he bounces on it).

### Visual & Audio Design
- **Renderer (`src/render/nimbus-view.ts`, wired in `WorldView`):**
  - Puffy stylized 3-lobe toon cloud (`0xfffbf0`) with a subtle golden halo rim (`0xffd966`) and soft underside shadow; squashes flat (`scale.set(1.38, 0.55, 1.25)`) and rebounds elastically on every bounce; gently pulses/fades in its final 0.8 s; crackles with gold/blue arcs when electrified (`staticCushion`).
  - Shared module-level geometries/materials (zero per-cast GPU allocations).
- **FX (`src/render/fx.ts`):** White/gold puff ring on spawn and bounce; upbeat star/feather pop on Alley-Oop.
- **Audio (`src/audio/sfx.ts`):** Playful pitched spring/boing + soft cloud poof using existing audio bank clips (or CC0 clip credited in `CREDITS.md` if added; check `tests/audio.test.ts`!).
- **HUD Icon (`src/ui/art.ts` & `src/ui/power-meta.ts`):** Crisp chunky cloud-with-up-arrow SVG icon matching `gust`, `earth`, `boulder`.

---

## 3. Phase 2 — 2-of-3 Spot Power Loadout Picker & Sprint Meta

### Plumbing Fix First (`src/ui/power-meta.ts`, `src/ui/input.ts`, `src/ui/hud.ts`, `src/ui/touch-controls.ts`)
- **Decouple Spot Slots from hardcoded power names:**
  - Currently `loadoutSpotPowers()` filters on `meta.keybindAction !== undefined`, and `slotForPower()` hardcodes `earth → 0`, `boulder → 1`.
  - Update `loadoutSpotPowers(loadout)` to return all `meta.gesture === 'spot'` powers in loadout order (Slot 0 = Right-click / `Q` / primary touch spot button; Slot 1 = Middle-click / `F` / `Space` / secondary touch spot button).
  - `Input`, `Hud`, `TouchControls`, `Pause` shortcut help, and `Settings` keybind labels (`Spot Power 1` / `Spot Power 2`, keeping backwards-compatible `keybinds.earth` & `keybinds.boulder` storage keys so existing saved settings never break!) should read dynamically from `sim.loadout`.
  - Add a tiny helper `normalizeLoadout(loadout?: readonly PowerKind[]): readonly PowerKind[]` ensuring `gust` is always Drag slot 0 + exactly 2 distinct Spot powers.

### Loadout Picker UI (`src/ui/pause.ts`, `src/ui/pause.css`)
- **Placement:** Compact inline strip inside **Pick a Mountain** (right beside or below the Casual / Sunset Sprint mode toggle — **not** an extra blocking modal screen!).
- **Interaction:**
  - Shows locked `Gust` chip (`Drag`) + 3 selectable Spot chips: **Earth**, **Boulder**, **Nimbus** (2 active at a time).
  - Clicking an inactive Spot chip swaps it cleanly (or clicking an active chip deselects and highlights the remaining pick — simplest zero-friction UX: keep 2 active; clicking the 3rd replaces the oldest-selected slot, or clicking an active slot marks it ready to swap, with clear `SLOT 1 (Q / RMB)` and `SLOT 2 (Space)` sub-badges so the player always knows which button casts which!).
  - Persists last chosen loadout **per mountain** in `localStorage` (`keep-gary-alive:loadouts`), defaulting to `level.defaultLoadout` (Sunny Foothills: `['gust','earth','boulder']`, Mt. Blunder: `['gust','earth','boulder']`, Mt. Wipeout: `['gust','nimbus','earth']`).
  - Respects `menu-nav.ts` keyboard navigation and touch accessibility.
  - On **Sunny Foothills** (Tutorial), if the player swaps off `Earth + Boulder`, tutorial memos referencing an unequipped power auto-skip gracefully (verify in `tests/tutorial.test.ts`!).

### Sunset Sprint Integration (`src/ui/run-records.ts`, `src/ui/run-summary.ts`, `src/ui/level-select.ts`, `src/ui/level-loading.ts`)
- **One unified Official Sprint PB per mountain** (never fragment leaderboards by loadout!), **tagged with the winning loadout:**
  - Add optional `loadout?: PowerKind[]` to `SprintRecord` (backwards-compatible parser in `parseAllSprintRecords`: legacy records without `loadout` remain valid and display cleanly).
  - Display the PB's winning kit as compact mini-icons/pills on the mountain card (`Sprint PB 0:31.84 · Deity · Gust + Nimbus + Boulder`) and in the Sprint Run Summary.
  - **Cross-loadout Ghost Racing:** Your saved Official PB Ghost loads regardless of which loadout you currently equip, so players can race `Nimbus + Boulder` directly against their own `Earth + Boulder` ghost and see split-by-split deltas!
  - Show the active loadout chips on the travel-poster loading slip (`level-loading.ts`).

---

## 4. Phase 3 — Mountain #3: `Mt. Wipeout` (`mt-wipeout`)

### Distinct Identity vs. Sunny Foothills & Mt. Blunder

| Dimension | Sunny Foothills (#1) | Mt. Blunder (#2) | **Mt. Wipeout (#3)** |
|---|---|---|---|
| **Case Code** | `CASE #001 · ORIENTATION` | `CASE #002 · PROBATION EXTENDED` | **`CASE #003 · OVERTIME MANDATORY`** |
| **Visual Theme** | `sunny` (spring meadow → golden hour) | `autumn-storm` (rust autumn → purple storm) | **`glacier-aurora` (snow-covered ski timberline → steaming turquoise thermal crevasse → indigo aurora-borealis polar twilight + blazing rose-gold summit sun)** |
| **Travel Poster** | `sunny` (pointing uphill) | `storm` (leaning into gale) | **`glacier` (Gary airborne off a cloud/sled over a steaming geyser beneath swirling green/violet aurora ribbons)** |
| **Pacing / Rhythm** | Gentle single-hazard lessons | Grueling uphill 3-act storm gauntlet with Act 3 headwinds | **Momentum roller-coaster:** downhill ski chutes, wide snowball bowls, vertical thermal geyser terraces, and crevasse launch gaps (high-road Nimbus/Geyser skips vs low-road Earth/Boulder control) |
| **Signature Hazards** | Pond, Bear, Chasm, Boulders, Storm | Bees, Goats, Ice, Gales, Storm | **Growing Snowball (`snowball`) + Hot-Spring Geyser (`geyser`)**, remixed with Ice, Chasms, Bears, Goats, Storms |
| **Default Loadout** | `gust`, `earth`, `boulder` | `gust`, `earth`, `boulder` | **`gust`, `nimbus`, `earth`** (all 3 combos viable!) |

### Visual Theme: `glacier-aurora` (`src/render/atmosphere.ts`, `src/render/biomes.ts`, `src/render/world-terrain.ts`, `src/render/panorama.ts`, `src/render/midground.ts`, `src/render/ambient.ts`)
Make `glacier-aurora` unmistakably its own world from the very first frame:
- **Terrain & Biomes:**
  - *Act 1 (Timberline Ski Slope):* Deep crisp snow cover from `x = 0` (NO green summer meadow!), glacier-slate cliff strata (`#47627d` / `#2e4259`), heavy snow-capped teal pines, red & cyan slalom poles.
  - *Act 2 (Thermal Crevasse):* Faceted translucent-looking glacial ice walls (`#7ed6eb` / `#4da9c9`), warm mineral-orange crusts around geyser vents (`#d98a4a`), drifting steam pockets.
  - *Act 3 (Aurora Spire):* Deep indigo twilight sky (`#1b2754` → `#2d587c` → `#7fd1c7` horizon), **animated undulating Aurora Borealis curtain ribbon** in `Panorama` (single custom `ShaderMaterial` ribbon mesh, emerald `#4cf5b5` + violet `#9a6bff`, hidden on `low` quality), culminating in a dramatic rose-gold alpenglow sun at the summit!
- **Environmental Storytelling (`src/sim/level.ts`, `src/render/vignettes.ts`):**
  - Retro abandoned ski-resort theme paying off Mt. Blunder's sled epilogue:
    - Base Camp `incidentBoard` + a **snapped wooden sled** prop (`brokenSled`).
    - Slalom gate poles (`slalomGate`) along Act 1's downhill chutes.
    - `"DO NOT BOIL EGGS IN GEYSER"` / `"SNOWBALLS GROW — DO NOT HUG"` / `"SKI LIFT OUT OF ORDER SINCE '96"` trail signs.
    - A **snowman wearing a previous hiker's boots & dented hard hat** (`hikerSnowman`) in the snowball bowl.
    - **Marmot cameos (`MARMOT_GAGS` additions):**
      - `snowboard` (Act 1 ski slope — marmot carving on a tiny plank)
      - `marshmallow` (Act 2 thermal crevasse — marmot roasting a marshmallow on a stick over a mini steam vent!)
      - `auroraCheer` (Summit — bundled-up marmot holding a tiny glowing lantern under the aurora).
- **Midground (`MidgroundDef`):**
  - Glacial icefall / frozen cascade (`waterfallX`), abandoned summit chalet (`cabinX`), and a distant **broken/swaying ski-lift line** (`cableCar`).
- **Travel Poster (`src/ui/level-posters.ts`):**
  - Add `'glacier'` to `MOUNTAIN_POSTER_THEMES`: vibrant vintage alpine ski-poster composition with aurora arcs, jagged cyan glacier peaks, a steaming geyser plume, and Gary beaming mid-air in a tiny wooden sled!

### 2 New Signature Hazards

#### 1. Growing Snowball (`src/sim/hazards/snowball.ts` + `src/render/hazards/snowball-view.ts`)
- **Sim behavior:**
  - Spawns from `snowballZones` (like `boulderZones`, with `fromX`, `toX`, `spawn`, `minGapMs`, `maxGapMs`) at a small initial radius (`~16 px`).
  - As it rolls downhill over snow, its radius **grows smoothly** proportional to distance rolled (up to `~44 px`, scaling Matter.js mass & visual mesh scale — either via `Matter.Body.scale` clamped in small steps or a clean fixed-step scale update so physics stays rock-solid and deterministic!).
  - **Gary's telegraph (`≥ 1.2 s` fairness):** `?` → `"! GIANT SNOWMAN!!"` — stands/jogs toward it with open arms to give it a hug.
  - **Lethality:** Small snowballs (`radius < lethalRadius`, e.g. `24 px`) only **bonk/daze** Gary playfully (`"aww chilly"`). Once grown past `lethalRadius` and moving fast enough, it flattens/snowballs him (`DeathKind`: `'flattened'` or new `'snowballed'` — if adding `'snowballed'`, wire `gary.ts`, `run-records.ts`, `fx.ts`, `models/landmarks.ts` snowman grave!, and `audio/`).
  - **Multi-Loadout Counters:**
    - *Gust:* Easily blows small snowballs back uphill (`gustPush` scales inversely with size — rewards early gusts!).
    - *Boulder:* Smashes at any size (**Bullseye** synergy when intercepted mid-roll!).
    - *Earth:* Stops or **Ricochets** it uphill off a rising pillar.
    - *Nimbus:* **Sky Punt** vaults the snowball cleanly *over* Gary's head!
- **Visual:** Chunky faceted toon snowball that picks up tiny embedded twigs/pebbles (a couple of nested meshes revealed as it grows past 50% / 80% size!) and leaves a bright snow-dust spray (`FX`).

#### 2. Hot-Spring Geyser (`src/sim/hazards/geyser.ts` + `src/render/hazards/geyser-view.ts`)
- **Sim behavior:**
  - Placed via `geysers?: GeyserDef[]` (`x`, `periodMs`, `telegraphMs`, `eruptMs`, `phaseOffsetMs?`). Deterministic cycle driven strictly by `sim.now` (zero randomness!).
  - **Phases:**
    1. `idle`: gentle wisps of warm steam.
    2. `rumble` (`telegraphMs ≥ 1500 ms` — guarantees ≥ 1.2 s fairness!): vent bubbles loudly, steam column thickens, ground shakes slightly.
    3. `erupt` (`eruptMs ≈ 1100 ms`): tall vertical jet (`~260 px` high) blasts any dynamic body above the vent strongly skyward!
  - **Gary's telegraph:** During `rumble` (or near an active vent), Gary spots it: `?` → `"! WARM BUBBLES!!"` and trots over to warm his hands right above the hole!
  - **Lethality:** The jet itself launches Gary high enough that an un-arrested landing is a fatal `splat` (or knocks him into an overhead storm cloud / chasm).
  - **Multi-Loadout Counters & Sprint Tech:**
    - *Earth:* Raising a pillar directly on the vent **caps** it for the pillar's duration (pillar trembles slightly with escaping steam; Gary walks straight across safely!).
    - *Boulder:* Dropping a Sky Boulder onto the vent plugs it briefly, then triggers **`corkPop` synergy** (`"CORK POP! +18"`) — the eruption launches the sky boulder in a high arc uphill/forward, scattering nearby bears/goats/snowballs!
    - *Gust:* Pull Gary past the vent before eruption, OR **Sprint Tech**: let the eruption launch Gary skyward, hit him with a forward **Tailwind Gust** at apex + **Feather Landing** to sail clear over the next hazard!
    - *Nimbus:* Place a Nimbus at the landing spot to safely catch the drop (or chain into a massive double-height **Geyser → Nimbus** skip!).
- **Visual:** Warm mineral rock crater rim (`z = 0` flush with terrain), pulsing glowing turquoise pool inside, pooled steam/water jet particles + animated translucent geyser column during `erupt`.

### Level Layout — `Mt. Wipeout` (`src/sim/levels/mt-wipeout.ts`, ~12,600 px, 280 m climb)

Three distinct Acts, **4 curated Sunset Sprint splits**, canonical `seed: 3003`, `review: { speedSeconds: 180, miracleShrines: 6, maxDeaths: 4 }`, Sprint medals calibrated via `npm run bot` (target ballpark: Bronze `205 s`, Silver `168 s`, Gold `140 s`, Deity `118 s`):

1. **Act 1 — Ski-Lodge Slopes (`x = 0 .. 3800`):**
   - *Set Piece 1 — Bunny-Slope Roller (`x = 700..1550`):* Steep frosted ice downhill launching across a short crevasse into a snow terrace — introduces **Nimbus Cloud** (or Gust/Earth) cleanly with an intro HR memo (`mtw-nimbus`).
   - *Set Piece 2 — Snowball Bowl (`x = 1800..2850`):* Wide snowy slope with our first **Growing Snowball** (`mtw-snowball` intro memo) rolling toward a patrolling bear at the bottom (can be Bullseyed, Ricocheted, Sky-Punted onto the bear, or blown back early!).
   - *Set Piece 3 — Slalom Crevasse (`x = 3050..3750`):* Iced approach + deep glacial chasm with a Goat guarding the landing apron.
   - *Split 1:* `Act 1 · Slalom Crevasse` (`x = 3800`).

2. **Act 2 — Thermal Crevasse (`x = 3800 .. 8200`):**
   - *Set Piece 4 — Boiling Terrace (`x = 4150..5050`):* Introduces **Hot-Spring Geyser** (`mtw-geyser` intro memo) ahead of a glacial pond — cap with Earth, Cork-Pop with Boulder, or ride the Geyser + Gust/Nimbus straight across the pond!
   - *Set Piece 5 — Double Geyser Canyon (`x = 5400..6500`):* Two staggered geysers flanking a wide crevasse with a perched storm cloud above the far rim (huge risk/reward Sprint skip if you weave under/past the storm!).
   - *Set Piece 6 — Honey & Snowballs (`x = 6850..8050`):* Hanging beehive at the foot of a downhill snowball chute + Goat patrol — classic chaos showcase where every loadout solves it differently.
   - *Split 2:* `Act 2 · Thermal Canyon` (`x = 6650`).
   - *Split 3:* `Act 3 · Aurora Spire` (`x = 8250`).

3. **Act 3 — Aurora Spire (`x = 8200 .. 12600`):**
   - *Set Piece 7 — Glacier Luge Launch (`x = 8550..9750`):* High-speed downhill ice chute with a mid-slope Geyser + wide crevasse jump (prime **Ice Surf → Nimbus / Geyser** Sunset Sprint showcase, with a safe Earth-brake + bridge line).
   - *Set Piece 8 — Avalanche Gauntlet (`x = 10050..11150`):* Steep brisk **Growing Snowball** chute with short localized wind gusts (`windZones` covering only `10050..11300`, NOT the entire act!).
   - *Set Piece 9 — Polar Summit Climax (`x = 11400..12450`):* Icy aurora terrace combining a **Hot-Spring Geyser**, a patrolling **Bear**, and a **Storm Cloud** beneath the blazing alpenglow sun (`summitX = 12600`).
   - *Split 4:* `Summit Spire` (`x = 11400`).

---

## 5. Architecture Touchpoints Checklist

- **Sim (`src/sim/`):**
  - `config.ts`: Add `POWERS.nimbus`, `SNOWBALL`, `GEYSER`, and new `SYNERGY` entries (`skyPunt`, `superBoing`, `corkPop`, `staticCushion`) with plain-English comments and `[min, max]` ranges; register in `TUNING`.
  - `powers.ts`: Add `'nimbus'` to `PowerKind`, implement `NimbusPad` lifecycle (`summonNimbus`, bounce handling, `maxActive`, `electrifyNimbus`), wire into `cast()`.
  - `sim.ts`: Wire Nimbus bounces (Gary, boulders, snowballs, goats, bears), `alleyOop` / `skyPunt` / `superBoing` / `corkPop` / `staticCushion` synergies, Clutch Save hook for Nimbus fall catches, and `SimEvent`s (`nimbusSpawn`, `nimbusBounce`, `geyserErupt`, etc.).
  - `hazards/snowball.ts` & `hazards/geyser.ts` + register in `hazards/index.ts`.
  - `level.ts`: Extend `LevelVisualTheme` (`'glacier-aurora'`), `MountainPosterTheme` (`'glacier'`), `SceneryPropDef` (`'brokenSled' | 'slalomGate' | 'hikerSnowman'`), `MARMOT_GAGS` (`'snowboard' | 'marshmallow' | 'auroraCheer'`), `LevelDef` (`snowballZones`, `geysers`), and register `MT_WIPEOUT_LEVEL` in `LEVELS`.
  - `levels/mt-wipeout.ts`: New mountain definition.
  - `lines.ts`: Gary lines, Nimbus backfire death causes, Snowball & Geyser death causes, `SHRINE_NAMES.nimbus` (strictly checked by `tests/dialogue.test.ts`).
- **Render (`src/render/`):**
  - `nimbus-view.ts`, `hazards/snowball-view.ts`, `hazards/geyser-view.ts` (registered in `hazards/index.ts` and `world.ts`).
  - `biomes.ts`, `atmosphere.ts`, `world-terrain.ts`, `world-scenery.ts`, `panorama.ts` (Aurora Borealis ribbon), `midground.ts`, `vignettes.ts`, `fx.ts`.
- **Audio (`src/audio/`):**
  - `sfx.ts`, `ambient-beds.ts`, `config.ts`: Nimbus poof/boing, geyser rumble/eruption, snowball roll/crunch, synergy chimes.
- **UI (`src/ui/`):**
  - `art.ts`, `power-meta.ts`: Nimbus icon + slot-agnostic `loadoutSpotPowers`.
  - `input.ts`, `hud.ts`, `touch-controls.ts`, `settings-panel.ts`, `tutorial-state.ts`: Dynamic 2-slot dispatch & copy.
  - `pause.ts` & `pause.css`: Inline 2-of-3 Loadout Picker in Pick a Mountain + per-mountain persistence.
  - `level-posters.ts`: Custom `'glacier'` travel poster SVG.
  - `run-records.ts`, `run-summary.ts`, `level-select.ts`, `level-loading.ts`: Optional `loadout` tag on `SprintRecord` + display.
- **Bot (`scripts/bot.ts`):**
  - Support `--loadout=gust,nimbus,earth` (or iterating loadouts), teach bot to use Nimbus and counter Snowballs & Geysers.

---

## 6. Verification & Acceptance Criteria

1. **Automated Tests (`tests/`):**
   - Existing data-driven suites (`tests/fairness.test.ts`, `tests/levels.test.ts`, `tests/dialogue.test.ts`, `tests/audio.test.ts`, `tests/arch.test.ts`) automatically cover `mt-wipeout`, `Snowball`, `Geyser`, and `Nimbus` lines/fairness.
   - New focused test file `tests/nimbus-loadout.test.ts`:
     - Nimbus bounce physics, fall-catch Clutch Save, `(That was you.)` backfire death, Alley-Oop Zeal boost, Sky Punt, Super Boing, and Static Cushion synergies.
     - Growing Snowball radius/mass growth, non-lethal small bonk vs lethal grown hit, all 4 power counters.
     - Hot-Spring Geyser deterministic cycle, `>= 1.2 s` rumble telegraph, Earth capping, Boulder Cork Pop synergy, and aerial Sprint ride.
     - Loadout Picker UI (picking 2 of 3 Spot powers, persistence per mountain, dynamic HUD/Input slot binding, `SprintRecord` loadout tagging + backwards compatibility with legacy records).
   - Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run bot` on `mt-wipeout` (plus verify `tutorial` and `mt-blunder` with Nimbus loadouts).
2. **Visual & Performance Verification (`npm run dev`):**
   - Check Pick a Mountain carousel & Loadout Picker across all 3 mountains (`Sunny Foothills`, `Mt. Blunder`, `Mt. Wipeout`), confirming the new `'glacier'` travel poster and instant loadout switching.
   - Playtest `?level=mt-wipeout&fps` and `?level=mt-wipeout&mode=sprint&fps` across all 3 Acts (`?at=800`, `?at=2100`, `?at=4300`, `?at=8700`, `?at=11600`):
     - Confirm `glacier-aurora` looks visually worlds apart from Sunny Foothills & Mt. Blunder (snow from step 1, warm thermal contrast in Act 2, emerald/violet aurora ribbons in Act 3).
     - Confirm Nimbus bounce feel, Growing Snowball readability, and Geyser steam telegraphs.
     - Confirm `?fps` GPU geometry & texture counts stay flat across restarts and mountain switches, and `low` quality cleanly hides the aurora ribbon & non-essential clutter.

# Future Gameplay Ideas

Saved notes for upcoming progression, powers, mountains, and modes.

## Shipped Recently
- **Local Multiplayer Suite, Gamepad & Accessibility (`v1.2.0`):** Added the 4-mode **2P Assignment Lobby** (**Committee of Gods** Co-Op, **The Auditor's Shift** 1v1 sabotage, **Keep Your Friend Alive** 1v1 Guardian vs. Playable Gary, and **Double Booking** 1v1 dual-Gary mountain race with full multi-Gary mountain set-pieces and rides across all 6 mountains), KB/M + Controller, 2 Controllers, and Shared Keyboard support, plus **Gamepad** navigation/aim assist/haptics, **Focus Mode**, performance optimizations, and **Accessibility** settings (High-Contrast HUD, Colorblind-Safe indicators, Large Text, Reduced Motion/Flashes, Sound Captions).
- **5-Mountain Campaign & Hazard Overhaul (`COURSE_REVISION = 2`):** Separated Gary's attention from movement (moving notices, airborne pass-by glances, downhill ski tuck, momentum carry & dissipation, finite projectile spawners, upright capsule collision & swept anti-tunneling) and rebuilt all 5 mountains around distinct course identities with 6 new hazards (**Snowball Patch**, **Avalanche**, **Cornice**, **Falling Tree**, **Volcanic Blowhole**, **Rotating Slab**), enhanced wildlife/Chomper/Pendulum/Solar Prism interactions, grounded 3D architecture, and non-destructive revisioned PB/ghost migration.
- **Mt. Sizzle (#4), Mt. Mirage (#5), Halo Tether (#5), Chrono Bubble (#6) & Heaven HR Career:** Added volcanic aerial and desert-temple mountains, **Halo Tether** swing/slingshot/trapeze power, **Chrono Bubble** stasis/kinetic-bank/slipstream power, interactive Summit Climax, illustrated Expedition Map, 9-rank **Heaven HR Career Ladder**, and shift performance reviews.
- **Heaven HR Supply Locker, Gold Star Economy, 3D Divine FX & Shrine Monuments:** Expanded Wardrobe into a 4-tab **Supply Locker** (`Gary` · `Powers` · `Shrines` · `Citations`) with `★ Gold Stars` currency, 21 sticky Citations/bounties (plus **Next Payout** pinboard spotlight & Run Summary **HR Stipend** receipt), `Silver Deity Gary` + all-peaks `Golden Deity Gary`, 5 full **3D Divine FX Themes** (`Classic`, `Sakura Breeze`, `Aurora Borealis`, `Volcanic Ember`, `Ink & Pop`) across gusts/pillars/Nimbus/god boulders, 6 **3D Shrine Monuments** (`Classic Cairn`, `Campfire & Marshmallows`, `Snowman Altar`, `HR Water Cooler`, `Neon Halo Sign`, `Golden Gary Statue`), Active Kit strip, `ISSUED!` purchase ceremony, and a **Live 3D Title Preview Stage** (`Pose!`, `Test FX`, live 3D shrine drop-in, Prestige rim glow, & celebration quips).
- **Combo Juice, Varied SVG Posters & Flow Polish:** Buffed Earth & cross-power synergy refunds + Zeal bonuses with all-9 world callouts, Faith refund flashes, combo-chain pitch escalation, dynamic speed camera & win burst; bespoke multi-variant hand-crafted SVG loading posters with skin-matched hats & balanced 55/45 dispatch card; warm-dusk storybook restart fade, loading-screen `← Back` / `Esc` exit, and persistent Pick a Mountain mode/rule/mountain selection.
- **Gary Skins, Heaven HR Citations & Scalable Wardrobe:** 10 varied Citations across 8 pillars unlocking 11 procedural Gary skins (`SKIN_RECIPES` + cached primitives, matching lost-hat/boot souvenirs, ragdoll/injury/summit-photo parity), a scalable 3-zone Wardrobe UI with live Title diorama preview, hat-silhouette SVG tiles, `All / Unlocked / Locked` filters, `Closest` sort, `🎲 Shuffle`, mid-run HR stamp toasts, Run Summary unlock strip, retroactive record migration, and a full codebase extensibility refactor (`themes.ts`, `synergies.ts`, `ghost.ts`, `LevelsView`/`ChallengesView`, modular CSS, and exhaustive vignette/power registries).
- **Mountain #3 (`Mt. Wipeout`), Power #4 (`Nimbus Cloud`) & 2-of-3 Spot Loadout Picker:** Glacier-aurora roller-coaster mountain (`CASE #003 · OVERTIME MANDATORY`) with **Growing Snowballs**, **Hot-Spring Geysers**, Aurora Borealis sky shader, glacier travel poster, retro ski-resort vignettes, **Nimbus Cloud** bounce pads (`Alley-Oop`, `Sky Punt`, `Super Boing`, `Static Cushion`, `Cork Pop`), inline 2-of-3 Spot Loadout Picker (`Earth` / `Boulder` / `Nimbus` alongside locked `Gust`), and loadout-tagged Official Sprint PBs.
- **Sunset Sprint (Phases 1 & 2):** Zeal momentum, canonical seeds, Official 1-Life / Practice, 4-tier Medals, Tailwind Boost, Feather Landing, live split deltas & Gold Splits, translucent golden **PB Ghost**, and exact summit/Official-death clock freeze.
- **Skill-Gap Mechanics:** 9 Cross-Power/Hazard Synergies, **Clutch Save** bonus + Hyped! burst, **Devotion Streak** (`×1`→`×3` *Divine Flow* + gilded shrines), and **Ice Surfing** + safe counter-gust/pillar braking.
- **Living World & Environmental Storytelling:** Heaven HR Base Camp incident board, hazard-foreshadowing vignettes, marmot scorecard/cheer/duck chorus, instanced perched scatter birds, foreground parallax framing, distant cable car & valley cabin smoke, pooled run scars, shrine ribbons & dusk lantern glow, and landmark ambient audio pockets.

---

## 1. Online Leaderboards & Verified Replays (Host-Ready, Waiting on Site Launch)
- **Wired in-game (`v1.0+`):** Pure deterministic `SprintReplayPayload` + headless `verifySprintReplay()`, dual-mode `LocalSprintLeaderboardService` / `HttpSprintLeaderboardService` sharing `src/community/host-bridge.ts`, `docs/community-api.md` + `docs/cloudflare-d1-schema.sql`, and the Heaven HR Timeclock Leaderboard UI.
- **Next step once the Cloudflare Pages site is live:** Deploy the Worker + D1 endpoints (`GET /sprints/:levelId/leaderboard`, `POST /sprints/:levelId/submit`), run `verifySprintReplay()` server-side (~20 ms headless), and optionally serve downloadable top-run Ghosts.

---

## 2. Level Creator ("Heaven HR Field Architect" — Shipped, Ongoing Polish)
- **Shipped:** Full 2.5D terrain sculptor, 41+ placeable hazards/structures/zones/props/checkpoints/trigger pads, freeform 6-color palette + non-campaign materials/sky FX/weathers/backdrops, 8 Mood Presets + Randomize Look, Built-in & Custom Prefabs, Course Rules (gravity, speed, Faith, wind, Iron Gary, allowed powers), custom story brief/epilogue/Gary quotes, instant playtest, clear-check verification, and compact `KGA2_` share codes + Community Browser.
- **Next customization upgrades:** Multi-target Trigger Wiring (1 pad → many targets, delay/invert/toggle modes, trigger zones), more generous limits (`maxItems` / `maxNodes`), custom Sky/Surface/Gravity zones (including the Night Shift Gravity Tide toggle once wired), visual "Simple vs. Advanced" inspector modes so power-users can go wild without overwhelming newcomers.

---

## 3. Expansion Pack ("Night Shift" — Groundwork In Progress)
- **Core Premise:** Gary touched the sun, became a minor celebrity in Heaven, and promptly looked up at night and spotted *"the sun's cooler cousin."* Heaven HR reassigns you to the **Night Shift** under a sleepy crescent-moon middle manager. Keep Gary alive as he climbs from Earth all the way to the Moon (wearing a goldfish-bowl space helmet with an actual competent goldfish inside) to bite/plant a `"GARY"` flag on it.
- **Defining Gameplay Shift — Player-Controlled Gravity Tide (`Heavy ↔ Floaty`):**
  - One dedicated toggle (`Space` / HUD Moon lever, ~0.9 s cooldown) flips global gravity between **Heavy (~1.45×)** and **Floaty (~0.42×)** relative to the level's base gravity.
  - Both poles are active plays: **Floaty** launches Gary over chasms, slows falls, and lifts debris/bears; **Heavy** slams Gary straight down out of danger, pins rolling/floating hazards, and supercharges boulders, seesaws, and crumbling bridges.
  - Scales naturally from Earth (`1.45× / 0.42×`) to Moon surface (`lighter base × pole`), and individual boss/finale hazards can temporarily override the tide for setpieces.
  - Recorded deterministically in Sunset Sprint replays so Night Shift Sprints are fully verifiable.
- **New Expansion Powers:** Introduce brand-new god powers tuned around variable gravity & space (e.g., **Tractor/Magnet**, **Mini-Sun Decoy Flare**, or **Meteor**), plugging into the unified `POWER_DEFS` registry.
- **Planned Earth-to-Space 6-Stage Arc (subject to tuning):**
  1. **Moonlit Marsh** (Earth, night) — teaches the Gravity Tide toggle; Gary dives at the moon's reflection in a lake.
  2. **Cape Blunderal** (Earth launchpad) — gantry climb, fuel spills, crawler treads; Gary straps himself to a giant firework at the summit.
  3. **The Beanstalk** (space elevator ribbon) — still standard terrain walking so zero movement-system rewrite; gravity thins as you climb past drifting satellites.
  4. **Orbital Junkyard** (debris belt on rails) — floating decks & dead satellites; Gary tries to hug a solar panel.
  5. **Sea of Tranquility** (Moon surface) — low-G craters, runaway rovers, cheese geysers, giant moon-hops.
  6. **The Dark Side** (Mt. Audacity-scale finale) — the Moon is asleep and you must not wake it; finale boop plants the `"GARY"` flag and the Moon files an HR complaint.
- **Groundwork Wiring (Track 2 — In Progress, Zero Visible UI Changes Yet):**
  - `src/sim/campaigns.ts` — multi-campaign registry (`day-shift`, future `night-shift`), campaign-scoped progression/unlocks/case numbers, and campaign-keyed expedition maps.
  - `src/sim/world-rules.ts` — composable `WorldRule` system (`createGravityTideRule`, temporary overrides, `WorldAction` dispatch + `worldRuleChanged` event + Sprint replay recording) and `SummitTargetKind` (`'sun' | 'moon'`).
  - Unified `POWER_DEFS` registry in `src/sim/powers.ts` feeding `progression.ts` and `ui/power-meta.ts`.
  - Extensibility invariant tests in `tests/extensibility.test.ts`.

# Future Gameplay Ideas

Saved notes for upcoming progression, powers, mountains, and modes.

## Shipped Recently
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

## 1. Online Leaderboards & Verified Replays (Post-Site Launch)
- Hold off until the personal site is live and mountain physics/tuning stabilize so boards aren't constantly invalidated by balance tweaks.
- **Server-side replay verification:** Because `src/sim/**` is pure deterministic TypeScript with zero DOM/Three.js dependencies and Official Sunset Sprint uses fixed canonical seeds, clients can submit a tiny input log (`{ levelId, boardVersion, loadout, handle, inputs[] }`, `< 2 KB` JSON) to a lightweight serverless endpoint (e.g. Cloudflare Worker + D1 or Supabase).
- The server re-simulates the run headless in ~20 ms to verify Gary reached the sun in the exact reported time — giving near-bulletproof anti-cheat *and* storing replay data that can later power downloadable top-run Ghosts.
- **Keep UX frictionless:** No accounts/login — arcade handles (3–12 chars or auto-generated Heaven HR callsign like `JR-GOD #409`), rate limiting, profanity filter, and a `boardVersion` key so major physics/level patches start clean seasons.

---

## 2. Level Creator ("Heaven HR Field Architect" — Post-v1.0)
- **Why it fits the architecture so cleanly:** Every mountain in `src/sim/level.ts` is already a pure, serializable `LevelDef` (terrain control points, biome/visual theme, hazard placement lists, trail signs, default loadout, and Sunset Sprint seed/splits/medal targets), and the entire 3D world + terrain + hazards + audio builds procedurally from that definition.
- **Core editor loop:**
  - **Terrain sculpting:** Drag/add/delete control points along the mountain profile with live slope readability, automatic ground/pond/chasm/lava-pit cutouts, and visual theme picker (`Sunny`, `Autumn Storm`, `Glacier Aurora`, `Volcanic Jungle`, etc.).
  - **Hazard & set-piece palette:** Drop in any of the game's hazards (Bears, Goats, Beehives, Ponds, Chasms, Boulder/Snowball zones, Storms, Ice/Wind zones, Geysers, Chompers, Lava Pits/Vents, Crumble Bridges) plus custom Trail Signs and Sprint Split gates.
  - **Instant Playtest (`Ctrl+Enter` / Play button):** Zero-reload switch between editing and dropping Gary right at the cursor or Base Camp to test Gust/Nimbus/Tether chains on the spot.
  - **Optional kit / rule rules:** Set recommended or locked power loadouts (e.g., Nimbus + Tether Kaizo courses!) and custom Sunset Sprint medal targets.
- **Sharing & "Clear Check":**
  - **Mario Maker-style verification:** Require the creator to beat their own mountain once (non-tainted) before stamping it `"HR CERTIFIED"` and generating a share code (plus their winning time can auto-seed the Gold/Deity target!).
  - **Zero-backend sharing first:** Compress the custom `LevelDef` JSON into a compact copy-paste code or shareable URL (`?custom=...`) so players can immediately send chaotic Gary gauntlets to friends — then optionally plug into a lightweight community browser / custom leaderboards alongside Idea #1.

---

## 3. Sequel Expansion Pack ("The Night Shift" — Way Later)
- **Hook:** Picks up straight after **Mt. Audacity**'s ending — the Nervous Sun is on mandatory stress leave, the Crescent Moon rises sweating bullets, and Gary spots it (`"ooh shiny moon!!"` / `"NEXT MOUNTAIN??"`). Heaven HR reassigns you to the graveyard shift.
- **New gameplay mechanics:**
  - **Variable gravity zones:** Earth-normal (launchpad) → floaty low-G (`0.3×` g lunar arcs) → zero-G orbital pockets → heavy pull.
  - **Comic oxygen meter:** In vacuum sections Gary keeps lifting his colander space-helmet to sniff shiny things; Gust air bubbles/tanks or bounce him into breathable domes before he turns blue.
  - **Orbital pull & slingshots:** Big rocks, satellites, and mini-moons exert radial gravity for pinball-style Gust/Tether slingshots.
  - **Shadow & eclipse play:** Lit ground is safe/warm; shadows are icy, dark, and hide sleepy nocturnal hazards.
- **Potential new god powers:**
  - **Tractor Beam / Magnet:** Crisp arc tug on loose junk, satellites, O₂ tanks, or Gary (safer control in zero-G).
  - **Mini-Sun Lamp (Flare):** Warm decoy star that distracts Gary, melts shadow ice, lights dark craters, and spooks nocturnal critters.
- **Rough 5-stage lineup:**
  1. **Cape Blunder** (twilight cardboard-and-duct-tape launchpad)
  2. **Mare of Mistakes** (dusty low-G crater flats & runaway rovers)
  3. **Junkyard Orbit** (zero-G satellite graveyard & slingshots)
  4. **The Dark Side** (eclipse canyon, frost cracks & shadow-yaks)
  5. **Cheese-Core Summit** (giant nervous Crescent Moon boss finale; booping it flips up a tiny sweating **Mars** → `"ooh red ball!!"`)
- **Tone & audio:** Indigo/silver/chalk palette, retro 1960s space-lounge Lyria soundtrack (theremin, surf-synth, celesta, upright bass), new shrines (*Lord Crater*, *Saint Rover*, *Mr. Orbital Whoosh*), and subtle helmet-radio echo on Gary's Rabbid voice in vacuum sections.

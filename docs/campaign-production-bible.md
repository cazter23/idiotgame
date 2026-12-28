# Keep Gary Alive — Campaign Production Bible

**Project:** *Keep Gary Alive* — *The First Shift* (Phases 0–10)
**Status:** Phase 0 deliverable (finalised continuity, creative direction & production design)
**Master Brief:** [`docs/campaign-story-spec.md`](campaign-story-spec.md)
**Supporting Specs:** [`AGENTS.md`](../AGENTS.md) · [`docs/heaven-hr.md`](heaven-hr.md) · [`docs/art-direction.md`](art-direction.md) · [`docs/ending-music.md`](ending-music.md)

> **Purpose:** This bible translates the campaign story spec into concrete, unambiguous, codebase-grounded creative and technical blueprints so Phases 1–10 can be built without inventing missing lore, guessing camera positions, conflicting with live mechanics, or duplicating existing systems. Every coordinate, file path, rig joint, power rule, and audio hook references the working tree directly.

---

## Table of Contents

1. [Finalised Universe Lore & Narrative Continuity](#1-finalised-universe-lore--narrative-continuity)
2. [Character Design Sheets](#2-character-design-sheets)
3. [Shot-by-Shot Storyboards](#3-shot-by-shot-storyboards)
4. [Reusable Asset Inventory](#4-reusable-asset-inventory)
5. [Environmental Storytelling — All Six Mountains](#5-environmental-storytelling--all-six-mountains)
6. [Master Continuity Table](#6-master-continuity-table)
7. [Technical Dependencies & Phase Handoff Plan](#7-technical-dependencies--phase-handoff-plan)
8. [Cinematic Production Quality Standard](#8-cinematic-production-quality-standard)

---

## 1. Finalised Universe Lore & Narrative Continuity

### 1.1 The Celestial Bureaucracy (Heaven HR)

Heaven is not a cloud choir. It is a sunlit, Art-Deco celestial civil service that administers physical reality through overlapping departments that share one pneumatic mail network and never speak to each other:

| Department | Mandate | Representative Visual / Prop | Recurring Comedic Friction |
|---|---|---|---|
| **Mortal Protection** | Assigns invisible junior gods to keep designated mortals upright until natural retirement. | Manila Case Files, yellow sticky notes, Janet's crooked halo & headset. | Assigned Gary on a Friday afternoon with an optimistic "15 minutes" estimate. |
| **Weather Affairs** | Issues gusts, fog, snow clouds, and emergency Nimbus cushions. | Blue requisition slips, swirling wind-curl stamp, cloud repair hatch. | Credits breezes to *"local barometric enthusiasm"* unless audited. |
| **Geological Affairs** | Lends earth pillars, sky boulders, and tectonic liability waivers. | Granite stamp, amber safety ribbon, surveyor tripod. | Frequently bills Mortal Protection when pillars create accidental shrines. |
| **Temporal Administration** | Regulates hourglasses, Chrono domes, and clockwork pyramid permits. | Cyan clockwork seal, pocket watch, Form 27T. | Still hasn't processed the ancient desert builders' transit permit. |
| **Gravity Division** | Treats gravity as a revocable workplace benefit (`G CTRL`). | Brass wall dial, red breaker box (`src/sim/levels/mt-audacity.ts:130`). | Regularly revokes gravity in Act 3 cubicles to save on carpet cleaning. |
| **Solar Relations** | Protects celestial bodies from overly affectionate mortals. | Cream `SUN` cottage, `PLEASE DON'T` doormat, sunglasses. | Keeps issuing polite "stay behind clouds" advisories the Sun actually ignores. |
| **Afterlife Processing** | Runs Emergency Mortal Reinstatement and the infinite intake queue. | Take-a-number dispenser, `NOW SERVING 0003`, swivel chair, desk bell. | Keeps a permanent mug and chair for repeat customers. |
| **Internal Compliance** | Audits unpermitted miracles, mortal awareness, and campus breaches. | Navy coat, round brass spectacles, red `VOID` / `DENIED` stamps, Form 27B. | The only department whose paperwork is always neatly stacked — and they have a fair point. |

**Canonical Contradictions:** Departments routinely issue contradictory memos on the same day. In **004B**, Internal Compliance stamps `FORMAL INVESTIGATION` while Mortal Protection simultaneously sends `PROMOTION APPROVED` down the adjacent pneumatic tube. Neither cancels the other. In **005B**, Janet receives a termination order and responds by sliding open the six-power executive drawer.

### 1.2 Core Metaphysical Rules

1. **The Incident of 1347 (Unexplained Rule):** Direct communication between guardians and mortals has been strictly prohibited since 1347. Nobody in Heaven HR explains what happened — footnotes merely read *"See Annex 1347 (Missing; eaten by goat or lost in move)."* Miracles must look accidental. A **gentle breeze** is the closest legal approximation to a voice.
2. **Faith & Accidental Deities:** Faith allows intervention. Because Gary cannot see the player, his earnest gratitude lands on whatever object sits nearest after a rescue — rocks, standing stone pillars, trees, clouds, or marmots. By Heaven HR charter, sincere mortal worship creates a *legally binding divinity registration claim*. This explains the tiny shrines, the rock-deity dispute form in **002B**, and the framed rock in the Sky Campus **Shrine Office** (**Case 006**). *(Gameplay rules remain untouched: Faith cost, generation, and shrine checkpoints behave identically.)*
3. **Emergency Mortal Reinstatement:** When Gary dies, Afterlife Processing processes a micro-second reinstatement at the most recent shrine checkpoint. Gary keeps only hazy deja-vu fragments (*"i've been here before"*, *"why do i have a bandage"*). The Afterlife Receptionist remembers **every single visit**.
4. **The Sun & Gary (Mutual Kindness):** Gary thinks the Sun is his friend because it wakes him up, keeps him warm, and follows him across the sky. He starts out wanting to hug it (**001B**), then worries it looks cold behind snow clouds (**003A**), packs a blanket for it (**003A**), carries it through a volcano (**004B**), and finally arrives at its porch (**006B**). The Sun isn't malicious — it is *terrified of accidentally burning Gary*. It hides behind clouds, braces on the porch, and flinches at his high-five until it realizes Gary brought it a blanket because he was worried about *it*.
5. **Why Janet Turns & Why the Auditor Has a Case:**
   - **Janet** begins exhausted and procedural. Over six cases she watches a human who shares blankets with a star and leaves heart-signed thank-you notes for the wind. When upper management orders Gary's guardian terminated (**005B**), she looks at Gary's mid-blink intake photo, her cold coffee mug, and the towering stack of reports, and decides *"one human returned in serviceable condition"* matters more than *"proper forms."*
   - **The Auditor** is not a villain. A mortal literally bypassed the Pearly Gates queue, entered an active Gravity Office, and triggered a decommissioned transit mural that broke containment. Every stamp the Auditor drops is procedurally defensible. By the finale, even the Auditor drinks his coffee on the Sun's porch and stamps `PERMANENT TENURE` (followed immediately by `RETIREMENT DENIED`, because the Moon just started sweating).
6. **Nobody Arranged It:** There is no secret prophecy, evil deity, or hidden puppeteer. Everything happens because Gary saw a shiny circle, wanted to hug it, and refused to stop walking uphill.

### 1.3 Intentional Unsolved Mysteries (Show Evidence, Never Explain)

| Mystery | Clues Planted | Hard Canon Boundary |
|---|---|---|
| **The Ancient Builders' Pending Application** | `005A` temple mural (builders align mirrors, hourglass, climb golden stairs), `005B` transit panel (`Decommissioned`), `006` ancient queue ticket marked *PENDING — EST. 4,000 YRS*. | Never reveal who built the temple or why they left. Keep their application perpetually *under review*. |
| **The Marmot's Seniority** | Appears in every mountain via existing `MARMOT_GAGS` (`sketch` → `cloudClipboard` → `finalePanel`); slips through the wipeout repair hatch (`003`); receives pneumatic mail (`004`); badges into the Sky Campus staff door (`006`). Archive personnel file reads: *"Start date — Before time. Reports to — Nobody."* | Never speaks a clarifying line. Only squeaks, holds eye contact one beat too long, and owns a lanyard nobody remembers issuing. |
| **The Missing Ladder** | Appears progressively higher in every case: leaning against Gary's garden fence (`001`), propped on a pine (`002`), sticking out of clouds (`003`), half-melted by lava (`004`), carved as a temple glyph (`005`), and finally as a corkboard `MISSING: ONE (1) WOODEN LADDER` poster in Sky Campus (`006`). | Never reveal who owns it or how it keeps travelling ahead of Gary. |
| **The Earlier Guardian** | Old shrines (`oldShrine` prop in `tutorial.ts:264`, `mt-blunder.ts:407`, `mt-sizzle.ts:415`), abandoned redacted badge in snow (`003`), unsigned sticky note in the drawer (`005B`), framed wind-curl sketch inside Sky Campus (`006`). | Imply *someone* else once watched over a mortal and maybe got too close — never name them or confirm a sequel. |

### 1.4 Reconciliations with Existing Codebase

| Existing Code Artifact | Current Behaviour | Phase 0 Canon Resolution |
|---|---|---|
| `src/render/ending-film.ts` (Ch. 0, 0–7 s) | Gary drops onto a generic wooden deck (`y + 1.7`), waves, sits, says `"wow."` | Keep **006C**'s exact 62 s clock and `music-ending-v2.wav` sync. In Phase 9, swap the generic deck in Ch. 0 for the real **3D Sun's Front Porch cottage** (`src/render/audacity/porch.ts`) and bridge from **006B**'s ray-hug directly into the seated wide shot — **eliminating the sky drop** on full campaign viewings (keep a soft pose settle when launched standalone via `?ending`). |
| `src/sim/audacity.ts:1417–1505` + `src/main.ts:1639` | Live porch runs `brace → blush → beaming (1.2 s) →` cut to `EndingCutscene`. Live `caseClosed` & `moonSpot` only appear if delayed/skipped. | **One hug, one stamp, one Moon.** Full casual clear hands off during `blush → beaming` (1.0 s star burst) straight into **006B** (blanket burns, ray hug) → **006C** (62 s film owning the `PERMANENT TENURE` stamp and Moon reveal). If films are `Skip` or `006B` is skipped, fall back cleanly to the live `caseClosed` (1.5 s) → `moonSpot` beat so skipped players still get a punchline without seeing it twice. |
| `src/ui/promotion-ceremony.ts` | Standalone ~6.05 s ceremony with Act I (folder + stamp), Act II (poster + padlock), Act III (crate + Gary demo), plus Audacity 6-power ring. | **Reuse completely — do not rebuild.** Add an optional `skipIntroAct?: boolean` flag so when a chapter outro (`001C`–`005B`) *already* performs the folder & stamp beat in 3D, the handoff dives directly into Act II (poster padlock reveal) → Act III (equipment crate & demo). Keep full Act I–III intact for `?debug&promotion=*` previews and film-disabled (`Skip`) runs. |
| `src/render/ending-sets.ts:170` | Variable named `clerk` renders `auditor()` for `006C` 34–43 s and 58.6–62 s. | Canonically **the Auditor** in both scenes. Rename nothing in Phase 0; in Phase 9, optionally dress the desk corner with Janet's cold mug and `FORM 27B` stack. |
| `src/sim/levels/tutorial.ts:33` & `mt-mirage.ts:254` | `epilogue` mentions *"small practice sun"* & *"bigger mountain"*; Mirage `garyQuote` is `'ooh giant sun clock!!'`. | 100% aligned with `001C` and `005A`. Keep all existing `CaseFileDef` quotes intact. |
| `src/ui/promotion-art.ts:65–76` | `RANK_PROMOTION_REMARKS` already has all 10 rank lines (`probationary-intern` → `chief-miracle-officer`). | **Single source of truth.** Never duplicate rank remarks in new film files. |
| `src/audio/samples.ts:168–181` | Pre-recorded vocal clips exist: `garyPowerNimbus`, `garyPowerTether`, `garyPowerChrono`, `garyAuditorUhOh`, `garyFinaleStars`, `garyFinaleMoon`, `garyFinaleNext`, plus `voice-a..u` babble syllables. | Reuse these exact vocal stings inside cinematics — **zero new full spoken dialogue**! |

---

## 2. Character Design Sheets

All character silhouettes obey the storybook cel-shaded ink aesthetic from [`docs/art-direction.md`](art-direction.md): primary ink `#1D1E30` (3D outline shells) / `#151930` (UI/paperwork SVG), 3-step `NearestFilter` toon ramp, warm bounce hemisphere shadows, zero photoreal grime.

### 2.1 Gary — *The Unsupervised Optimist*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | Existing `makeGary(skinId, pennant)` in `src/render/gary-model.ts` (`GaryRig`). Always honours the player's **equipped skin, pennant, and boot/hat swaps** snapshotted before playback. |
| **Core Silhouette** | Classic default triad: coral-red knit beanie (`#e0473c`), marigold tee (`#f2b134`), cobalt shorts (`#3b6bb5`), oversized round head (`1.2×` scaler on `body`), brown hair tufts, stubby hiking pack & bedroll. High contrast pops in < 100 ms against snow, lava, sand, and marble. |
| **Personality** | Zero malice, zero survival instinct, infinite warmth. Treats cosmic entities like friendly golden retrievers. Never complains about dying — only confused about why his socks feel toasted. |
| **Acting Rules** | • **Head tilt before realisation:** `head.rotation.z = ±0.22 rad`, hold 0.35 s, then snap upright with `mouth.scale.y` pop.<br>• **Lead with hands when offering:** both `shoulderL/R.rotation.x` reach forward before the torso leans in.<br>• **Lower shoulders when listening:** drop `torso.rotation.x` slightly, relax `shoulderL/R.rotation.z` outward, tilt head `0.15 rad` toward the wind source.<br>• **Blink cadence:** `t % 3.1 > 3.0` (`scale.y = 0.1`), suppressed during gasps and beaming smiles. |
| **Required New Pose Presets** (in Phase 3 helper `src/render/cinematic-poses.ts`, driving existing `GaryRig` joints) | `idleBreath`, `headTiltCurious`, `waveBig`, `offerBlanket` (two-handed forward cup), `listenWind` (shoulders down, ear turned, hat lifts on gust), `sitDangle` (reuses `ending-film.ts:31`), `hugGentle` (arms softly folded around one ray, eyes closed), `jumpShort` (anticipation crouch → tiny hop → flat land), `thumbsUpMuddy` (faceplant recovery), `knockDoor`, `stepOverRope`, `holdSled`. |
| **Expressions** | Default cheerful (`mouth.scale.y = 0.45`), Gasp/Awe (`1.15` + `pupil` scale `1.4`), Happy Crescent Smile (reuse `smile` torus from `ending-film.ts:62`), Dead/Dizzy (`deadFace` / X-eyes reserved strictly for slapstick impacts like 004B's faceplant). |
| **Wardrobe Clipping Rules** | Test every new cinematic pose against **3 stress-test skins**: `classic` (baseline), `wizard` (tall pointed hat), `beekeeper` (wide veil), `explorer` (pith helmet) and `marmot` (ears/tail). **Loose-hat fallback rule (002B):** Only blow off `hat` if `skinId` is in the removable-hat allowlist (`classic`, `tourist`, `explorer`, `skipro`, `executive`); otherwise flutter a loose **trail leaflet** instead of ripping off a veil/helmet. |
| **Guardian Awareness Arc** | Advances strictly from the **highest cleared campaign case** (replays never regress it). See Section 2.8. |

### 2.2 Janet — *Mortal Protection Supervisor*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | **New Phase 3 modular rig** `makeJanet()` built with `Studio` / toon primitives reusing `buildClerk3D` (`src/render/audacity/admissions.ts:5`) base proportions scaled `1.15×` for close-ups. |
| **Silhouette & Palette** | • Warm peach skin (`#ffc699`), slate-teal blazer (`#3d6c78`) with cream collar (`#fff4db`) & brass lanyard badge.<br>• **Crooked golden halo** (`#ffd559`, tilted `-0.22 rad`, nudges straighter only when startled, then slips crooked again).<br>• **Round wire glasses** (`#1d1e30` rims, opaque white glint flash on dry jokes).<br>• **One-ear operator headset** (`#2a3345` headband, brass mic boom).<br>• **Small, overworked ivory wings** (`#fff4dd`, droop progressively lower each chapter).<br>• **Oversized chipped coral mug** (`#e06543`, printed *"WORLD'S OKAYEST GUARDIAN"*, steam curls vanish after Case 003 as coffee turns cold).<br>• **Hair bun** (`#4a3245`) with 1 loose strand in Case 001 → 3 strands in Case 004 → half-unraveled bob in Case 006. |
| **Personality** | Deadpan, under-caffeinated, fiercely protective beneath six layers of civil-service irony. The audience's emotional proxy for "I can't believe this idiot lived." |
| **Acting Rules** | • **Still face while the office falls apart** — micro-twitches only: one brow raises, glasses glint, tiny sigh lowering shoulders `0.06`.<br>• **Economical hand motion:** palm tap on printer, slow mug lift, single crisp pen-sign flick, two-finger slide of folders across desk.<br>• **Emotional tell:** Whenever she makes a genuine choice (005B), she looks **mug → intake photo → stack of reports**, lets her shoulders drop, and *removes* the headset for one quiet beat. |
| **Visual Evolution Across Campaign** | • `001`: Crisp bun, steaming mug, straight posture, halo tilted `-0.18 rad`.<br>• `002–003`: 1 loose hair strand, faint under-eye line, sticky notes multiplying on monitor.<br>• `004`: 2–3 loose strands, mug cold (no steam), blazer collar unbuttoned, halo `-0.28 rad`.<br>• `005`: Half-unraveled bun, desk piled in 3 stacks, soft warm rim light during termination beat.<br>• `006`: Unraveled hair tucked behind one ear, holding exit door open with one foot & mug in hand; tiny proud smile in postgame. |
| **Audio Signature** | Soft operator headset click, rhythmic printer chug/jam-thump, muted porcelain mug clink, crisp fountain-pen tick. |

### 2.3 The Auditor — *Internal Compliance Officer*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | **Existing `auditor()`** in `src/render/audacity/cast.ts:6` — reuse directly! Extend with pluggable prop sockets for **binoculars**, **broadsheet newspaper**, **swappable stamp plates**, and **swivel-chair mount**. |
| **Silhouette & Palette** | Deep navy double-breasted coat (`#22365b`), crimson tie (`#d94239`), brass buttons, ink-dark coiffed hair (`#171933`), perfectly horizontal golden halo (`#ffc046`), brass spectacles (`#e9ab45`), neat wide ivory wings, clipboard + red-handled mega-stamp. |
| **Personality** | Meticulous, humourless, fair-minded. Views chaos as a filing error. Not cruel — genuinely bewildered by how one mortal keeps breaking three separate department budgets before lunch. |
| **Acting Rules** | • **Always straightens paperwork before reacting** (two crisp edge-taps on desk before looking up or snapping).<br>• **Clipped mechanical timing:** linear-out snaps with brief 3-frame holds; contrast against Gary's bouncy overshoot.<br>• **Stamp anticipation:** raise high (`+1.25 u`) → 2-frame hold → slam down with 0.08 s micro-hitstop + paper dust ring. |
| **Escalation Props** | • `002B`: Off-screen hand + red `UNDER REVIEW` stamp; binoculars in background lookout.<br>• `003B`: Freeze-frame glass slide & loupe/magnifier.<br>• `004A–B`: Thick overflowing burgundy ledger, laser pointer toward lava, `FORMAL INVESTIGATION` stamp.<br>• `005A`: Swivel chair that keeps spinning 360° after he bolts up.<br>• `006A`: Folded broadsheet newspaper (`HEAVEN CHRONICLE`) lowered slowly + spilling coffee mug.<br>• `006C`: Existing `VOID` stamp swapped for `PERMANENT TENURE` & `RETIREMENT DENIED` plates. |
| **Audio Signature** | Heavy mechanical rubber-stamp clunk (`stampImpact` in `src/audio/promotion.ts`), crisp paper snap, taut briefcase latch, squeaky swivel chair. |

### 2.4 The Sun — *Solar Relations (Very Nervous)*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | **Existing `buildNervousSunHero()`** in `src/render/audacity/cast.ts:240` for all 3D close-ups and finale scenes (reuses tracking pupils, `openEyes` / `happyEyes` / `dazedEyes`, pivoting brows, dynamic blush cheeks, `nervousMouth` / `panicMouth` / `happyMouth`, glossy sweat drop, sunglasses, and floating golden mitten hands). Reuse `TitleScene`'s compact sun only inside the title diorama. |
| **New Rig Controls (Phase 3)** | • `rayRetract: 0..1` — pulls outer & inner ray petals inward (`1.0 → 0.52`) when startled or scared.<br>• `extendHugRay: 0..1` — stretches one soft rounded warm ray petal forward toward Gary's hands in **006B**.<br>• `coldShiver: 0..1` — subtle pale blue rim tint + gentle shiver when viewed behind snow clouds in **003A**. |
| **Personality** | Shy, polite, easily flustered, desperately trying not to melt its only human fan. |
| **Emotional Arc** | Amused (`001B` gentle glow + small wave) → Curious (`001C` sideways look straight at camera) → Worried/Cold-looking (`003A` tucked behind storm cloud) → Alarmed (`004B` starts to wave, spots volcano below, retracts rays) → Fleeing/Panicked (`006A` & Act 4 live chase) → Bracing (`006B` hands up by cheeks, trembling) → Touched & Relieved (`006B` ash gag → gentle ray hug → beaming blush & sunglasses). |
| **Audio Signature** | Warm soft harmonic shimmer/celesta bell chime; pitch dips softly on shy flinch, blooms into warm major chord on beaming smile. |

### 2.5 The Receptionist — *Afterlife Processing*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | **New Phase 3 modular rig** `makeReceptionist()` reusing `buildClerk3D` base geometry + swivel chair, lavender cardigan (`#7a6b9e`), half-moon reading glasses on a chain, **brass service bell**, and **endless paper take-a-number roll** (`#ffefdc` spiraling into the floor). |
| **Personality** | Seen everything twice since the Bronze Age. Unshakeably polite, mildly fond of Gary purely because he's consistent. |
| **Acting Rules** | Economical single gestures: taps bell with one finger, spins `90°` on chair to tear ticket, pushes spectacles down nose. Zero panic even when Gary cuts the line. |
| **Career-Aware Greetings (`006A`)** | • `totalDeaths === 0`: *"Please take a number."* (raises ticket `8,472,991` without looking up).<br>• `totalDeaths >= 1 && < 100`: *"Afternoon, Gary."* (tiny knowing nod, bell tap).<br>• `totalDeaths >= 100`: *"I've kept your chair."* (pats tiny cushioned stool beside desk with a single sticky note reading `GARY`). |
| **Audio Signature** | Crisp brass desk bell (`ding!`), dry zipper-tear of paper ticket roll, muted chair caster roll. |

### 2.6 The Marmot — *Unexplained Senior Staff*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | **Existing `makeMarmot({ beanie, gag })`** in `src/render/models/creatures.ts:859` — already supports **18 bespoke gags** (`MARMOT_GAGS` in `src/sim/level.ts:622`). |
| **New Cameo Prop Attachments (Phase 3)** | Tiny hanging **HR Security Lanyard** (blue ribbon + gold star card), tiny **courier envelope** (for `004` pneumatic tube gag), tiny **door keycard**. |
| **Personality** | Silent, unhurried, ominously competent. Knows where every staff shortcut is. |
| **Acting Rules** | **Rule of the Extra Beat:** Whenever the marmot appears in a film or background event, it pauses and **holds a flat deadpan stare directly at the camera for 0.65 s** (one comedic beat too long) before returning to its task. Never speaks English; only tiny squeaks or paper rustles. |
| **Archive Record (Locked until Case 006)** | *"Start date — Before time. Reports to — Nobody. Security clearance — Yes."* |

### 2.7 The Moon — *Case 007 Tease*

| Attribute | Specification |
|---|---|
| **Asset / Rig** | **Existing `buildFinaleMoonHero()`** in `src/render/audacity/cast.ts:713` (pearlescent crescent, craters, sleepy eye → wide-open anxious eye + worried brow + glossy 3D sweat drop, 9 orbiting 4-point diamond stars). |
| **Foreshadowing Rule** | Appears **calmly & silently** once or twice in earlier campaign backgrounds (e.g. pale crescent peeking at twilight on `mt-wipeout` summit ridge and `mt-mirage` dusk horizon) with its *sleepy* eye closed — **never** chased or sweating until **006C**. |

### 2.8 The Seven-Stage Guardian Awareness Ladder

Gary's relationship with the invisible player evolves cleanly across campaign clears (`max` story milestone reached; **never regresses on replay**). Lines obey `tests/dialogue.test.ts` strictly (**lowercase or SHOUTING, no Capitalised Words, ≤ 30 chars**).

| Highest Clear | Gary's Mental Model | Safe-Start / Save Bark Pool | Gesture / Animation Cue |
|---|---|---|---|
| **None** (in Foothills) | Everything is just quirky nature. | `"helpful floor"`, `"whoa nice breeze"`, `"mountain is nice"` | Looks at ground/rocks, never sky/camera. |
| **Sunny Foothills** | Weirdly lucky day! | `"lucky me"`, `"good wind today"`, `"i'm so balanced"` | Pat-pats own beanie, shrugs cheerfully. |
| **Mt. Blunder** | Notices patterns repeating. | `"that wind again"`, `"déjà vu breeze"`, `"hi again air"` | Pauses half-beat looking sideways at air. |
| **Mt. Wipeout** | Tests a quiet suspicion. | `"was that you"`, `"hello? breeze?"`, `"i felt that"` | Holds one palm out experimentally. |
| **Mt. Sizzle** | Trusts the unseen helper. | `"knew you'd catch me"`, `"thanks up there"`, `"good save buddy"` | Quick grinning look upward after a clutch save. |
| **Mt. Mirage** | Expects company before moving. | `"ready?"`, `"let's go"`, `"you got me?"` | Little double-tap nod toward upper edge before walking. |
| **Mt. Audacity** (Postgame) | Knows his best friend is watching. | `"we're back!!"`, `"hi friend!!"`, `"round two!!"` | Brief friendly wave toward camera during safe start & title idle. |

*Safety rules:* Max **1 awareness reaction per quiet stretch**, max **2 per climb**. Only fires on a matching real event (e.g. safe start, real clutch save, gentle gust). Immediately dropped on hazard telegraph (`?`/`!`), death, restart, tutorial card, or scene change. Never delays physics or consumes `sim.random()`.

---

## 3. Shot-by-Shot Storyboards

**Conventions:**
- **Aspect / Safe Area:** Compose primary action inside central `4:3` / `16:9` safe box; keep captions anchored cleanly at bottom `12–18%` so narrow landscape (`740×360`) and portrait phones never crop heads, props, or text.
- **Camera Coordinates:** Listed in local set units (`1 unit = 40 px`, matching `src/render/coords.ts`) with `FOV` (`PerspectiveCamera`). Subtle sinusoidal drift (`≤ 0.04 u`) keeps held shots alive while keeping captions crisp — frozen to `0` under **Reduced Motion**.
- **Music & Ducking:** Films duck background music to `0.16×` smoothly during short dialogue/gesture beats (reusing `PromotionAudio.duckMusic` curve). All Gary lines validated lowercase ≤ 30 chars.
- **Transition Rule:** Every film ends on a deliberate **match-cut or camera align** into the next gameplay frame, ceremony, or UI object.

---

### Episode 001 · Sunny Foothills — *First Day*

**Opening Film = `001A` + `001B` (35 s combined, single seamless playback on first casual entry to Sunny Foothills).**

#### `001A` · First Day at Heaven HR (`15 s`)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–3.0 s` | Rise swiftly through sunlit cumulus clouds (`#fff8e6`) into the **Heaven HR Office Set** (warm mahogany desk, arched window overlooking cloud blimps). A chunky beige dot-matrix printer violently jams and spits crumpled paper. Without looking up from her screen, **Janet** delivers one deadpan open-palm *whack* to the top. It prints cleanly. | `(0, 0.2, 8.2) → (0, 0.9, 5.6)`, `FOV 32°`, smooth rise-and-settle. | Caption card: `HEAVEN HR · ORIENTATION` | Soft rising cloud shimmer; loud printer grind → *thwack!* → clean paper *zzzt*. |
| **2** | `3.0–8.0 s` | Cross-wipe to an **ivory laminated training card** flat on Janet's desk (*"Welcome, Probationary Intern!"*). Animated ink-line doodle on the card: a wobbly potted vase tips off a shelf; a playful **cyan curl of wind** zips past and nudges it neatly back onto the doily. A tiny checkmark ticks itself. | Top-down flat-lay `(0, 3.6, 0.6)`, slight `3°` skew. | Card copy: `Rule 1: Never be seen.` · `Rule 2: Make it look accidental.` | Paper flip; gentle wood-block wobble; soft airy *whoosh* + tiny bell *ting!*. |
| **3** | `8.0–12.0 s` | A pneumatic brass tube overhead *thoomps* a fresh manila folder onto the desk. It slides open. **Gary's ID photograph** pops out — caught hilariously **mid-blink, mouth half-open, wearing a tilted red beanie**. Janet's pen rests over the risk checkbox. | Tight push-in on folder `(−0.4, 2.3, 1.4) → (−0.35, 1.8, 1.1)`. | Form label: `MORTAL: GARY` · `Risk assessment — Negligible.` | Pneumatic *fwoomp-THUNK*; dry paper slide; deadpan rubber stamp *tick*. |
| **4** | `12.0–15.0 s` | Janet casually draws a neat **red circle** around `"Expected duration — 15 minutes."` Hold half a beat as her mug steams beside it. **Match-cut:** the exact circular red line morphs seamlessly into the **ceramic rim of Gary's breakfast plate**. | Centered lock on circled text, `zoom 1.0 → 1.35` into match-cut. | Form label: `Expected duration — 15 minutes.` | Crisp felt-tip pen squeak; warm acoustic guitar chord blooms on cut. |

*Reduced motion:* 4 static cuts (`0, 3, 8, 12 s`), circle fades in place, no camera drift or printer shake.
*Fallback on skip:* Release straight to `001B` end / playable Base Camp (`x = 0`).

---

#### `001B` · Gary's Big Idea (`20 s`)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–5.0 s` | **Gary's Garden Set** (modest cottage, picket fence, wooden garden table, breakfast plate with toast crumbs, distant leaning **Wooden Ladder** behind fence). Gary sits barefooted in pajamas/classic shirt, squinting happily as a warm **Sun** beam lands across his face. He lifts his toast like a salute. | 3/4 establishing `(−0.4, 1.3, 6.2)`, `FOV 34°`. | Gary: `"hi sun"` | Morning birdsong bed; soft warm celesta chime as Sun brightens; tiny toast crunch. |
| **2** | `5.0–10.0 s` | Gary gives an enormous two-arm wave. Up in the sky, the **Sun** blinks, smiles shyly, and brightens one notch (`emissiveIntensity +0.2`). Gary pulls out a **crayon drawing** taped beside his plate: a stick-figure Gary holding hands with a spiky yellow Sun labeled `FRENDS`. (Notice a tiny curled blue doodle wind-swirl in the corner — **Wind Curl #1**!) | Gentle pan from Gary waving → sky → tight tilt down to crayon drawing. | Drawing caption (no VO): `me + sun` | Happy Gary babble (`voice-a`); bright solar twinkle; soft paper rustle. |
| **3** | `10.0–14.0 s` | A cartoon `?` pops above Gary's head. His head tilts `0.25 rad`. Hold 0.4 s. Then `!` flashes — arms fling wide! He dashes inside the cottage door (door slams shut, rapid muffled packing thumps, a rubber duck squeaks, wrong hat flies out and lands on the fence), then bursts back out **wearing his equipped loadout skin & pennant**, pack bouncing wildly. | Quick whip-zoom to cottage door, holds steady for slam-gags. | Gary: `"?"` → `"! SUN!! HUG!!"` | `noticePop` → `obsessAlert` → door slam → slapstick tumble/squeak → zipper *ziiip!*. |
| **4** | `14.0–18.0 s` | Quick cutaway back to **Heaven HR Office**. Janet's computer prints a **route-prediction ticker paper** that spills off the front of the desk in an endless accordion fold, burying her ankles. Her crooked halo drops one notch lower. She stares flatly. | Medium desk shot `(0, 1.0, 5.2)`. | Janet: `"Oh."` | Rapid frantic dot-matrix *brrrrr-rip-rip-rip* → total silence → tiny ceramic mug clink. |
| **5** | `18.0–20.0 s` | **Match to Live Camera:** Seamless pull-back into side-on `z = 0` diorama view of **Sunny Foothills Base Camp (`x = 0`)** as Gary marches out the garden gate onto the playable trail. **First-use marmot** sits at `x = 240, z = −2.0` holding its `sketch` clipboard, glancing briefly at camera. Release controls only when the path and first slope are cleanly readable. | Smoothly interpolate to exact live gameplay ortho/perspective framing at `x = 0`. | None (fade directly into live HUD). | Music transitions cleanly to Sunny Foothills trail bed (`trackForLevel`). |

*Reduced motion:* Static wide shot → crayon drawing → equipped-Gary doorway pose → Janet ticker pile → instant cut to live trail.
*Fallback:* If garden set fails to load, fade directly into playable `x = 0` with one speech bubble `"! SUN!! HUG!!"`.

---

#### `001C` · Almost There (`15 s` — Sunny Foothills Outro)

*Triggers:* First casual clear of `tutorial` (`x = 4980`, `sun: {5150, 1916}`), right after summit photo capture.

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–5.0 s` | Sunny Foothills summit ridge. Gary stands beaming beneath the summit flag. He crouches **deep** in heroic slow anticipation, then springs straight upward toward the practice Sun — rising roughly 1.2 Gary-heights — and plops flat **on the exact same spot** with a soft dust puff. He stands up instantly, proud as ever. | Side-on summit framing `(−0.2, 1.1, 5.8)`, slight vertical track on jump. | Gary: `"almost!!"` | Spring anticipation *boing!* → tiny air *whiff* → dull grass *thump* → cheerful babble. |
| **2** | `5.0–9.0 s` | Camera cranes **up and right** past the floating practice Sun, parting a bank of cotton clouds to reveal **Mt. Blunder** towering dramatically in warm autumn orange/amber above the sea of clouds (tiny silhouette of a fire lookout tower & swirling storm crown). Gary points both hands at it. Without looking back, he marches off the right edge of the frame. | Dramatic reveal crane up-right `(−0.2, 1.1, 5.8) → (2.2, 2.5, 9.5)`. | Gary: `"bigger hill"` | Warm sweeping brass/woodwind reveal chord; crunching footsteps walking offscreen. |
| **3** | `9.0–12.0 s` | **Hold on the empty summit ridge.** Wind rustles the flag. In the corner, the **practice Sun** slowly rotates its pupils straight **toward the player's camera**, holds a deadpan *"is this really happening?"* blink, and sweats a single tiny cartoon drop. | Hold wide, tiny slow push on Sun. | None (let the comedic silence breathe). | Soft breeze whistle; single comedic *bloop* on blink. |
| **4** | `12.0–15.0 s` | Hard cut to **Heaven HR Office**. Janet reaches underneath her desk and hauls up a **considerably thicker manila folder** labeled `CASE #002` (twice as thick as #001, tied with string), dropping it with a heavy thud. She grabs a red stamp labeled `JUNIOR WATCHMAN` and **slams it straight toward the lens**! **Match-cut:** the stamp impact triggers **`PromotionCeremony` (with `skipIntroAct: true`)** opening straight into the **Mt. Blunder** mountain poster & padlock reveal! | Medium desk `(0, 0.9, 5.2)`, stamp rushes straight to `z = 4.6` fullscreen wipe. | Janet: `"He's leaving the designated training area."` | Heavy folder *THUD* → stamp slam (`stampImpact`) seamlessly carrying into `padlockOpen`! |

---

### Episode 002 · Mt. Blunder — *Occupational Hazards*

#### `002A` · Closed for a Reason (`12 s` — Intro)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–4.0 s` | Low lateral dolly across a splintered, **CONDEMNED TRAIL** timber barrier strung with peeling yellow caution tape at Mt. Blunder's base (`x = 145` near `incidentBoard`). Autumn leaves swirl lazily. **Gary** walks up, stops nose-to-wood with the warning sign. | Low dolly `(−2.2, 0.8, 4.6) → (0.2, 0.8, 4.6)`. | Sign graphic: `CONDEMNED · WILDLIFE` | Autumn wind bed; dry leaf rustle; distant tiny bear grunt. |
| **2** | `4.0–8.0 s` | Tight over-shoulder on Gary's hand tracing a **crudely drawn adorable cartoon bear** on the posted notice. His eyes go huge and starry. He smiles, gives the sign a polite pat, and clumsily **steps straight over the barrier rope** (catching one boot momentarily, hopping upright). | Tight shoulder `(−0.2, 1.15, 2.8)` → pull back as he climbs over. | Gary: `"bears live here?!"` | Cute squeak on finger trace; delighted gasp; rope *twang!* on boot snag. |
| **3** | `8.0–12.0 s` | Hard cut to **Heaven HR Office**. Janet unlocks a squat grey steel **Standard Equipment Cabinet** labeled `STARTER KIT`. Inside sit three neat miniature dioramas: **Gust**, **Raise Earth**, **Sky Boulder** *(do NOT show Nimbus yet)*. She lifts the cabinet door open toward camera. **Match-cut:** cabinet shelves align with the three starter power HUD slots at `x = 0`. | Straight-on medium `(0, 1.1, 4.4)`. | Janet: `"Try to be sensible with this."` | Metallic key jingle; steel locker *clunk*; soft marimba starter sting. |

---

#### `002B` · Divine Intervention (`20 s` — Outro)

*Triggers:* First casual clear of `mt-blunder` (`x = 13400`).

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–6.0 s` | Windy autumn ridge of Mt. Blunder. A strong natural crosswind yanks Gary's **hat** (or, for non-removable headwear skins like `beekeeper`/`wizard`/`tinfoil`, a **loose folded trail leaflet** clipped to his pack) tumbling off into the empty air! Gary reaches out in despair — then a **tiny playful curl of cyan counter-gust** catches it, loops it once around a pine tip, and drops it neatly back on his head/hand. | Tracking mid-shot `(0, 1.2, 5.4)` following hat/leaflet arc. | Gary: `"hey!!"` → happy relief chirp. | Howling ridge gust → airy counter-whoosh curl → soft *plop!* on landing. |
| **2** | `6.0–11.0 s` | Gary slowly turns his head, peering intently into the **empty air** where the wind came from (`listenWind` pose, beat 0.7 s). He blinks, turns slightly down, and spots an **ordinary mossy boulder** sitting beside his boot. Face lights up completely! In a 3-beat speed-gag, he places two twigs, a pinecone, and a tiny paper thank-you note on the rock — **a miniature shrine pops up** *(staged prop only; zero stat/checkpoint effect)*. | Slow push-in on Gary → tilt down to deadpan ordinary rock. | Gary: `"thank u rock"` | Quiet breeze tail; bright sincere babble; 3 tiny wooden *tock-tock-tock* + soft chime. |
| **3** | `11.0–16.0 s` | Cut to **Heaven HR Office**. A printed form pops out of the intake printer: `DIVINITY DISPUTE #002-R · CLAIMANT: ROCK (MOSSY)`. Janet rubs the bridge of her nose, slides a **blue Weather Affairs authorisation slip** (featuring a tiny **cloud icon**) across the desk, and signs the bottom with one tired flick. | Medium desk `(0, 1.0, 5.0)`, brief close on dispute form. | Form copy: `Claimant: A Rock. Status: Approved.` | Printer *chug*; weary pen *scratch-scratch*; pneumatic tube chime. |
| **4** | `16.0–20.0 s` | **The Auditor's First Escalation.** From offscreen left, a crisp navy sleeve wearing white gloves reaches smoothly into frame and **pulls Gary's manila folder away** from under Janet's pen. A **heavy red stamp** slams onto the empty desk blotter: **`UNDER REVIEW`**. The blue **Weather Authorisation** slip slides cleanly forward out of frame — **match-cut straight into `PromotionCeremony` Act II (`Mt. Wipeout` poster + padlock) → Act III (`Nimbus Cloud` crate & Gary demo)**! | Hold steady on desk blotter; dramatic whip-zoom onto `UNDER REVIEW` stamp. | Stamp: `UNDER REVIEW` | Crisp glove rustle; ominous bass *boom*; massive `stampImpact` leading into `padlockOpen`. |

---

### Episode 003 · Mt. Wipeout — *A Cold Reception*

#### `003A` · Proper Equipment (`15 s` — Intro)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–5.0 s` | Snow-dusted wooden ski lodge deck at the base of Mt. Wipeout (`x = 180`). A bright vintage ski resort poster flaps loudly in the wind (`"LAST CHAIR! NO REFUNDS!"`). Gary stands before a rack of cozy knit scarves: he tries on a gigantic orange scarf (immediately trips over it), then a striped green one (too itchy — flings it onto a passing snowdrift). | Medium establishing `(0, 1.1, 5.6)` framing lodge wall & scarf rack. | Poster: `MT. WIPEOUT RESORT` | Crisp alpine wind; loud flapping poster; two comical fabric *fwoosh!* throws. |
| **2** | `5.0–11.0 s` | Gary pauses and squints up past grey snow clouds. High above, the **Sun** peeks between clouds looking slightly chilly (`coldShiver` pale-blue rim). Gary gasps softly in concern. From his wooden footlocker he pulls **the HERO PROP: a folded sky-blue fleece blanket with ONE stitched yellow sun (`#ffd84d`) in the center**. He hugs it proudly, folds it neatly, and straps it safely under his pack bedroll. | Crane tilt to Sun → intimate close-up on the stitched blue blanket (`FOV 28°`). | Gary: `"sun looks cold"` → `"i'll bring this"` | Soft tender wind chime (new blanket motif!); warm fabric fold rustle. |
| **3** | `11.0–15.0 s` | Gary hops enthusiastically onto a **bright red wooden toboggan** right beside a giant tilted warning sign: **`BRAKES: SOLD SEPARATELY`**. The moment his feet leave the deck, the sled shoots off the lip! **Cut on the first downhill slide** straight into live playable `x = 0` sled launch (`resort.ts`). | Dynamic tracking whip right matching live sled speed vector. | Sign: `NO BRAKES` | Cheerful `"wheee!"` babble; sharp wooden sled *screeech-WHOOSH!* into live play. |

---

#### `003B` · Someone There? (`25 s` — Outro & First Interactive Breeze Beat)

*Triggers:* First casual clear of `mt-wipeout` (`x = 19000`). **Core emotional turning point of Act 1–3.**

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–6.0 s` | Quiet snowy summit of Mt. Wipeout. The howling alpine blizzard slowly recedes; remaining snowflakes drift sideways and settle. Gary sits hugging his knees at the ridge edge beside the summit flag. He looks tired, cold, and small. (Subtle background cameo: pale sleepy **Moon crescent** far off in the lavender twilight sky.) | Wide tranquil shot `(−0.4, 1.3, 7.2)`, drifting down gently to quiet intimacy. | None (let the quiet arrive). | Blizzard bed smoothly filters down to crisp high-altitude silence; sparse felt piano note. |
| **2** | `6.0–12.0 s` | Gary pulls out the **blue blanket with the stitched yellow sun**. A gust nearly tugs it away, then softens and **drapes it gently around his shoulders** like a cape. Gary pauses. He slowly lowers his shoulders (`listenWind`) and **extends one bare hand out into the empty air**, palm up. | Slow intimate push-in `(−0.3, 1.15, 4.6) → (−0.5, 1.2, 3.8)`. | None. | Soft fleece flutter; delicate high piano harmonic. |
| **3** | `12.0–16.0 s` | **OPTIONAL INTERACTIVE BREEZE** (4.0 s window). Display accessible non-blocking prompt: `Send a gentle breeze` (`Space` / click / tap). **On player input** — OR naturally after 4.0 s if untouched — a delicate curling **cyan wind ribbon** sweeps across frame, ruffling the blue blanket's yellow corner, lifting a loose scarf/flag edge, and making Gary's beanie pom bob once. | Gentle drift following wind curl past Gary's fingertips. | Prompt: `Send a gentle breeze` `[Space]` | **Signature Wipeout Breeze Motif** — airy harmonic whistle + delicate wind chimes *(reprises in 006C!)*. |
| **4** | `16.0–20.0 s` | Gary looks slowly left at a mossy **rock**. Nothing moves. Looks right at a **frosted pine**. Nothing moves. Then — **slowly, deliberately** — he turns his eyes **straight into the player's camera**, tilts his head, and lets out the smallest, warmest smile in the game. | Reverse close-up on Gary's face `(−0.5, 1.25, 3.0)`. | Gary: `"hello?"` | Total silence behind breeze tail; soft sincere whispered chime. |
| **5** | `20.0–25.0 s` | **Hard record-scratch freeze** on that exact frame! Monochrome glass-slide vignette snaps around Gary's smiling face. **The Auditor's hand** slides a magnifier over it, then pins a crimson memo onto it. **Janet** quietly steps behind him and paper-clips a glowing **gold Retrieval Order** (featuring a tiny **Halo Tether** sketch) onto the corner before the Auditor notices. **Match-cut into `PromotionCeremony` Act II (`Mt. Sizzle` poster) → Act III (`Halo Tether` crate & demo).** | Freeze-frame pull-out onto lightbox desk `(0, 1.1, 6.0)`. | Auditor: `"Potential breach of mortal awareness regulations."` | Sharp shutter *SNAP* + vinyl stop → muffled fluorescent hum → metallic paper-clip *snick!* → `padlockOpen`. |

---

### Episode 004 · Mt. Sizzle — *Excessive Intervention*

#### `004A` · Luxury Accommodation (`18 s` — Intro)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–6.0 s` | Crisp close-up of a glossy **trifold resort brochure**: bright pastel hibiscus flowers, tiny palm hammock, sparkling cyan pool, stamped **`TIKI SPA — OPEN FOREVER`**. Lower the brochure straight out of frame — revealing **Mt. Sizzle**, actively belching molten orange bombs over bamboo bridges! Gary drops his jaw in pure bliss and raises both hands. | Flat close-up → rapid comical tilt-up revealing erupting volcano. | Gary: `"hot tub!!"` | Cheesy ukulele resort chord → *RECORD SCRATCH* → deep volcanic *BOOM-bubble*. |
| **2** | `6.0–13.0 s` | Hard cut to **Heaven HR Briefing Room**. Janet stands beside a tall easel presenting a **Miracle Expenditure Line Graph** — the thick red bar climbs off the chart, **punches right through the easel's wooden frame**, and keeps climbing out the window behind her (dust falls on her head). **The Auditor** doesn't blink; he simply extends a rigid brass pointer directly at a live looping feed of Gary roasting over lava. | Medium briefing room `(0.2, 1.2, 6.4)`. | Chart header: `MIRACLE BUDGET` *(bar exits frame)* | Squeaky whiteboard marker → wooden *CRACK!* → crisp brass pointer *clack*. |
| **3** | `13.0–18.0 s` | Janet smoothly lowers her pointer, slides the bright yellow **Halo Tether Operations Manual** across the table without saying a word. **Match-cut:** the golden circular halo loop printed on the manual cover expands straight into the arched bamboo **Tiki Spa Welcome Gate** at `mt-sizzle` (`x = 0` / playable entrance). | Push-in straight through circular halo graphic into gameplay. | Manual cover: `HALO TETHER · FIELD USE` | Smooth paper slide → elastic golden *twang!* chime → tropical volcano ambient bed. |

---

#### `004B` · Performance Review (`25 s` — Outro)

*Triggers:* First casual clear of `mt-sizzle` (`x = 12200`).

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–5.0 s` | Crater rim of Mt. Sizzle (`x = 12200`). Gary launches out of the thermal plume, arcs high, and **lands completely face-first** in the volcanic gravel (`bodyRotZ`, muffled *puff* of ash). Beat 0.6 s. Slowly, one soot-covered arm pops vertically upward giving a pristine **thumbs-up**. | Low wide rim shot `(−0.4, 1.1, 6.0)`. | Gary: `"nice spa"` | Thermal *WHOOSH* → cartoon slapstick *THUD-crunch* → muffled cheerful chirp. |
| **2** | `5.0–11.0 s` | The volcanic steam plume parts cleanly. Gary dusts himself off, pulls out the **slightly singed blue blanket with the yellow sun**, and holds it proudly skyward toward the Sun! Up above, **the Sun** lights up, begins a delighted double-hand wave — then glances straight *down* past Gary into the roaring glowing magma crater, **freezes mid-wave, and rapidly retracts its rays**. | Low-angle hero shot on Gary → quick cut up to Sun reacting. | Gary: `"got u something!!"` | Gentle blanket motif chime → happy solar chord → comical shrinking slide-whistle! |
| **3** | `11.0–18.0 s` | Cut to **Heaven HR Office**. **The Auditor** drops a **monolithic leather-bound dossier** onto Janet's desk — so heavy it launches her cold coral mug `0.5 u` into the air (she catches it effortlessly without spilling a drop or shifting her expression). The Auditor straightens the dossier edges twice with crisp taps. | Two-shot across desk `(0, 1.1, 5.4)`. | Auditor: `"This mortal has exceeded his projected survival."` · Janet: `"Isn't that the point?"` | Colossal desk *WHUMP* → cup *tink* catch → deadpan office silence. |
| **4** | `18.0–25.0 s` | **The Double-Tube Comedy Beat:** The Auditor slams a thunderous crimson stamp **`FORMAL INVESTIGATION`** across the front of the file. Half a second later, the pneumatic tube **directly above his shoulder** *fwoomps* open and drops a sparkling gold ribbon scroll reading **`PROMOTION APPROVED`**. Janet looks slowly left at the red stamp, right at the gold scroll, then straight at camera. **Match-cut:** gold cyan-rimmed **Chrono Authorisation** seal unfolds into **`PromotionCeremony` Act II (`Mt. Mirage` poster) → Act III (`Chrono Bubble` crate & demo).** | Tight two-shot pulling slightly back to frame both stamp & falling tube scroll. | Stamp: `FORMAL INVESTIGATION` · Scroll: `PROMOTION APPROVED` · Janet: `"Congratulations, apparently."` | Huge `stampImpact` → comic *THOOMP-ding!* pneumatic arrival → twinkling cyan clockwork chime into `padlockOpen`. |

---

### Episode 005 · Mt. Mirage — *The Wrong Side of Heaven*

#### `005A` · The Way Upstairs (`20 s` — Intro)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–5.0 s` | Sun-bleached desert dunes at the approach to Mt. Mirage. **Three shimmering duplicate Suns** bob along the golden horizon. Gary bounces joyfully left-to-right pointing at each one, sprints eagerly straight toward the lowest fake Sun — and **runs right through it** in a sparkly puff of mirage sand, tumbling out the other side wearing a brief look of betrayal. | Wide mirage desert `(0, 1.2, 7.2)`, shimmering heat wave distortion (off in Reduced Motion). | Gary: `"friends!!"` | Shimmering glassy harp wobble → cheerful dash → hollow mirage *POP!* → sand *poof*. |
| **2** | `5.0–13.0 s` | Gary brushes sand from his beanie and wanders against a weathered **Sun-Clock Temple sandstone wall**. His curious finger presses a glowing **wind-curl glyph** (**Wind Curl #3**). Instantly, golden dust falls away and the **Ancient Builders' Mural animates sequentially** across three carved panels:<br>1. Builders tilting giant **bronze mirrors** into a crystal.<br>2. Builders clamping a colossal **hourglass** with time energy.<br>3. Builders happily **climbing a gleaming golden staircase straight up into Heaven** (with a tiny carved **wooden ladder** glyph tucked in the corner and one mysterious **marmot icon** supervising!). | Smooth horizontal dolly along mural panels `(−2.8, 1.2, 4.2) → (2.8, 1.2, 4.2)`. | Gary: `"oh"` → `"there's stairs"` | Ancient stone *rumble-grind*; 3 crystalline chimes as each panel lights up; wind-curl hum. |
| **3** | `13.0–20.0 s` | Cut to **Heaven HR Control Room** (dim, dusty back corner). A cobweb-covered **brass indicator panel** flickers crimson-and-gold: **`DECOMMISSIONED TRANSIT SYSTEM — ACTIVE`**. Across the room, **The Auditor** bolts upright out of his swivel chair **so fast the chair spins frantically for the entire remaining 4 seconds** while he marches rigidly offscreen. **Match-cut:** spinning chair dissolves into **live Rotating Temple Gear** at Mt. Mirage entrance. | Medium shot holding on glowing panel & absurdly fast spinning empty chair. | Panel: `TRANSIT SYSTEM ACTIVE` | Dusty relay *CLACK* → urgent low klaxon *bwoop* → comical chair caster *whirrrrrrr*. |

---

#### `005B` · The Door (`35 s` — Outro & Emotional Pivot)

*Triggers:* First casual clear of `mt-mirage` (`x = 11800`).

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–9.0 s` | Summit **Sun-Dial Crown** of Mt. Mirage (`x = 11800`). The final aligned golden beam strikes the central capstone crystal. Slowly, step by glowing step, a **magnificent golden marble staircase** unfolds straight upward through parted twilight clouds — terminating not in a throne, not in a blazing temple, but at a **completely ordinary beige office staff door** with a brass push-handle and frosted glass pane reading `SUITE 4B · NO SOLICITING`. | Sweeping upward hero tilt from crown → soaring staircase → comedic flat halt on mundane beige door. | Gary: `"ooh golden stairs!!"` *(matches `mt-mirage.ts:254`)* | Majestic orchestral swell rising higher & higher → abrupt deadpan *fluorescent buzz* when door reveals. |
| **2** | `9.0–15.0 s` | Gary climbs the last two steps, stands politely before the ordinary staff door. He **knocks three polite times** (`knockDoor`). Waits 1.2 s. Checks left, checks right. Tries the unlocked brass handle. **It clicks open smoothly.** He peeks his red beanie around the edge. | Medium close on door frame `(0.2, 1.2, 4.2)`. | None (let the ordinary quiet hit). | 3 gentle wooden *knock-knock-knock* → tiny brass handle *click!* → soft hinge *creak*. |
| **3** | `15.0–21.0 s` | **Crisis Upstairs.** Red beacon strobes softly *(no rapid flashing! Smooth 1.0 Hz pulse; static warm red border in Reduced Motion)* inside Heaven HR. Overhead speaker chimes. A bright crimson tear-off slip drops straight into Janet's inbox: **`ORDER #994 — TERMINATE GUARDIAN ASSIGNMENT IMMEDIATELY`**. | Tight push on Janet receiving order at cluttered desk. | Order copy: `TERMINATE ASSIGNMENT IMMEDIATELY` | Soft dignified alarm *boop… boop…* (ducked gently); pneumatic snap. |
| **4** | `21.0–27.0 s` | **The Quiet Emotional Heart of the Campaign.** The alarm fades to complete silence. Hold slowly on three objects on Janet's desk, one by one:<br>• **21–23 s:** Gary's **mid-blink ID photo** from 001A (now pinned lovingly with a little gold star sticker on the frame corner).<br>• **23–25 s:** Her **chipped, stone-cold mug**.<br>• **25–27 s:** The **towering stack of reports** from Sunny Foothills, Blunder, Wipeout, Sizzle, and Mirage. Janet reaches up, **slowly takes off her headset**, and sets it gently down beside the mug. Her hair hangs loose. | Three slow contemplative close-ups, warm amber desk-lamp light (no cool alarm wash). | None. | Silence, then one single warm felt piano chord echoing gently. |
| **5** | `27.0–35.0 s` | Janet pulls open her **bottom locked desk drawer** — gleaming inside are **all six executive golden power authorisations** (`Gust`, `Earth`, `Boulder`, `Nimbus`, `Tether`, `Chrono`) alongside one tiny unsigned sticky note (*"good luck — prev."* — **Previous Guardian clue!**). She slides them forward across the mahogany toward camera. **Match-cut:** the six glowing seals expand directly into **`PromotionCeremony` Mt. Audacity Finale** (six-power ring awakening → **Mt. Audacity** poster reveal!). | Low-angle reverence push into drawer → top-down geometric ring alignment matching `audacity` ceremony. | Janet: `"I suppose you'll be needing these."` (1 s beat) `"Do try to bring him home."` | Heavy mahogany drawer glide → 6 ascending warm harp chords → deep majestic swell into `audacityFinale`. |

---

### Episode 006 · Mt. Audacity — *Gross Misconduct*

#### `006A` · Please Take a Number (`30 s` — Intro)

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–7.0 s` | **Pearly Gates Intake Hall** (reuse actual 3D Architecture from `src/render/audacity/admissions.ts` — vaulted arches, crimson velvet ropes, `NOW SERVING 0003`, `WAIT TIME ETERNAL`). An endless line of polite translucent queue-cutouts snakes backward into mist. Behind the mahogany counter sits **The Receptionist** on her swivel chair. Gary strolls right up, cheerful as ever. **Career-aware greeting fires here** (Section 2.5). | Sweeping establishing glide across marble hall to intake counter `(0, 1.3, 6.2)`. | Receptionist: *0 deaths:* `"Please take a number."` · *1–99:* `"Afternoon, Gary."` · *100+:* `"I've kept your chair."` | Gentle elevator muzak hum; swivel chair roll; crisp brass desk bell *DING!*. |
| **2** | `7.0–13.0 s` | The red-handled dispenser curls out a crisp paper ticket: **`8,472,991`**. Cut to the overhead brass display board ticking slowly: **`NOW SERVING: 12`**. Cut back to Gary staring solemnly at the ticket for **three full deadpan comedic seconds** (only his eyes shift left-right; one tiny cough in the distance). | Rapid 3-shot comic montage: ticket → overhead `12` → deadpan static close-up on Gary. | Ticket: `8,472,991` · Display: `NOW SERVING 12` | Crisp paper tear *zzip*; single dusty relay *clack* on `12`; dead silence for 3 full beats. |
| **3** | `13.0–19.0 s` | Gary spots a gilded brass corridor placard over the velvet rope: **`SOLAR RELATIONS →`**. His eyes sparkle! He smiles politely at the stunned cutout behind him and **casually lifts the crimson velvet rope to step right past the entire infinite queue** *(marmot with tiny lanyard nods subtly in background, holds gaze at camera 0.65 s, badges through a side staff door)*. | Medium shot framing sign, queue rope, and sneaky marmot background beat. | Gary: `"oh there he is"` | Cheerful babble; velvet rope *swoosh*; tiny card-reader *beep!* on marmot door. |
| **4** | `19.0–25.0 s` | Upstairs office balcony overlooking Admissions. **The Auditor** sits calmly behind a folded broadsheet newspaper (`HEAVEN CHRONICLE`). Slowly, menacingly, the paper lowers two inches to reveal a screaming front-page headline flash inside his glasses — **`MORTAL ON PREMISES`**. His untouched coffee mug tips cleanly over the railing, splashing down offscreen. | Tight comic reveal push on Auditor's spectacles `(0, 1.2, 3.6)`. | Auditor: `"MORTAL ON PREMISES"` | Crisp newspaper fold → dramatic brass *BWAAAAM!* sting → tiny porcelain *clink-splash*. |
| **5** | `25.0–30.0 s` | Down the sunlit corridor, **the Sun** turns mid-coffee-break, locks wide panicked eyes directly on Gary, drops its sunglasses, and bolts upward down the golden campus halls! Gary yells in pure joy, arms outstretched, and breaks into a sprint. **Match-cut straight into playable `mt-audacity` Act 1 (`x = 0`, Pearly Gates intake queue).** | Dynamic tracking whip right matching live camera framing & Gary facing `+x`. | Gary: `"! SUN!! HUG!!"` | `obsessAlert` → frantic panicked solar shimmer → lively Sky Campus opening score! |

---

#### `006B` · The Sun's Front Porch (`18 s` target — Reconciled Live-to-Film Sequence)

> **Critical Continuity Resolution (Live vs Film):**
> - **Live porch win (`src/sim/audacity.ts:1417`):** Keep Gary's playable Sun boop win trigger, Summit Photo capture, Sprint fast-skip, and celebratory star-fountain burst **100% intact**.
> - **When films play (`Once` / `Always`):** Transition out of the live porch **`1.0 s` into `beaming`** (skipping live `caseClosed` and `moonSpot` so there is **no double stamp and no double Moon!**).
> - **When films are `Skip` (or player skips `006B`):** Fall back cleanly to the live porch's `caseClosed` badge + short Moon hop (`~3 s`) → Results Folder so skipped runs remain punchy and complete.

| Shot | Time | Visual & Physical Action | Camera | Dialogue / On-Screen Copy | Audio & Cue |
|---|---|---|---|---|---|
| **1** | `0.0–4.5 s` | **The Real 3D Front Porch Cottage** (`src/render/audacity/porch.ts`: warm clapboard, scalloped navy roof, round teal Hobbit door, `PLEASE DON'T` doormat, red `SUN` mailbox, rocking chair with steaming mug). Gary steps gently onto the porch stoop toward **the Nervous Sun**. As Gary lifts both hands, **the Sun braces hard** (`rayRetract = 0.65`, floating hands shielding cheeks, rapid micro-shiver, giant sweat drop). | Warm twilight medium two-shot `(0, 1.3, 6.2)`. | None — let the brace read physically. | Warm gentle porch strings; nervous soft tremble hum. |
| **2** | `4.5–9.0 s` | **Gary notices.** His excited arms halt mid-air. His smile drops into genuine quiet surprise (`headTilt`). He sees the Sun shaking — scared of *burning* him, scared of *him*. Slowly, softly, Gary lowers both arms to his sides and steps back half a boot-length. The Sun opens one peeking eye. | Gentle slow push-in on Gary's expression → quick reverse check on peeking Sun. | Gary: `"oh"` → (1 s beat) `"sorry"` | Music softens to solo felt piano; soft empathetic drop chime. |
| **3** | `9.0–13.5 s` | Remembering why he climbed six mountains, Gary beams softly, reaches behind his pack, and **pulls out the blue blanket with the stitched yellow sun** (`offerBlanket` pose). He steps politely close and holds it out carefully toward the Sun. One golden tip brushes the fabric — **WHOOSH!** The blanket instantly **poofs into a tiny harmless cartoon curl of warm ash** floating between them (leaving just one glowing golden stitch star drifting down). Both freeze deadpan. | Medium two-shot centered on blanket between Gary & Sun. | Gary: `"oops"` | Tender blanket motif chord → hilarious crisp cartoon *POOF!* → delicate tinkling ash silence. |
| **4** | `13.5–18.0 s` | **The Emotional Payoff.** The Sun glances at the floating stitch star, looks at Gary's sheepish grin, and **bursts into a deep rosy blush** (`happyEyes`, `happyMouth`, `rayRetract → 0`, warm golden rim). Slowly, carefully, it extends **one single soft glowing ray petal** (`extendHugRay = 1.0`). Gary wraps both arms softly around the warm ray (`hugGentle`, eyes closed, genuine smile). **Camera pulls gently back as both settle seated side-by-side on the porch stoop — matching the EXACT first seated frame of `006C` (Chapter 0)!** | Smooth pull-back `(0, 1.2, 4.4) → (0.1, 0.76, 7.65)` matching `006C` `t = 4.2 s` composition. | None. | Warm swelling string/horn reprise (blending seamlessly into `music-ending-v2.wav`!). |

---

#### `006C` · One Last Miracle (Existing `62 s` Film — Preserved & Harmonised)

Keep [`src/ending-timeline.ts`](../src/ending-timeline.ts) and [`public/assets/audio/music-ending-v2.wav`](../docs/ending-music.md) **locked to the exact 62 s chapter clock**!

| Chapter | Time | Preserved Existing Beat | Phase 9 Polish Enhancements (Non-Breaking) |
|---|---|---|---|
| **0 · The porch** | `0–7 s` | Sunset porch, `"wow."` at `4.4 s`, warm seated wide shot. | Replace generic wooden deck (`ending-sets.ts:114`) with real **Sun's Front Porch cottage** set. When chained from `006B`, **skip the sky-drop** (`y + 1.7`) and start Gary already seated gently hugging the fading ray! *(Standalone `?ending` keeps gentle settle.)* |
| **1 · Six mountains** | `7–19 s` | 6 slapstick memories (`2 s` each @ 120 BPM, shutter cues at `7, 9, 11, 13, 15, 17`): Bear → Plank bridge → Snowball → Volcano marshmallow → Mirage mirror → Audacity flight. | **Optional photo-montage hook:** If the IndexedDB 6-key first-clear photo prototype ships in Phase 6 (and passes mobile perf), display subtle corner polaroid pins alongside the 3D slapstick memories; otherwise keep existing staged memories untouched. |
| **2 · One last miracle** | `19–34 s` | Gary builds handmade **wind-curl shrine** (`"TO WHOEVER KEEPS SAVING ME ♥ gary"`), asks `"are you still there?"` (`24 s`), **explicit breeze wait (`26–29 s`, Space/tap, natural timeout at `29 s`)**, `"i knew it!!"` (`windAt + 0.54 s`), `"thank u."` (`31.2 s`). | **Audio reprise:** Layer the quiet **Mt. Wipeout 003B breeze motif** on `windAt`! Add a subtle **golden floating stitch-spark** beside the shrine sign (callback to burned blanket). Ensure **accessible breeze button** works on touch & keyboard alongside `Space`. |
| **3 · Heaven HR** | `34–43 s` | Auditor's office incident report (`mountainsCleared`, `totalDeaths`, `totalSaves`, `totalShrines`), `PERMANENT TENURE` (`39 s`), `RETIREMENT DENIED` (`41.2 s`). | **Personalisation:** Vary stacked file thickness by `totalDeaths` (`1`, `10`, `100+`, capped at two filing cabinets). Display a compact **Shrine Registry** count & up to 4 real earned **Citation emblems** on the desk blotter. Set **Janet's cold coral mug** neatly at desk edge. Double as the **closing promotion beat** (no duplicate stamp ceremony afterward!). |
| **4 · Credits** | `43–53 s` | Twilight credits (`Gary`, `Nervous Sun`, `Nobody`, `Heaven HR`, `Also Gary`, `You`), sandwich gag, title card (`51–53 s`), music ends cleanly at `53 s`. | Keep exact credit timing and music decay. Add subtle `"Senior Consultant — Marmot"` easter-egg footnote only if space allows without changing credit cadence. |
| **5 · One more mountain** | `53–62 s` | No music (SFX only). **Crescent Moon** rises calmly, Gary spots it (`"?"` → `"! MOON!! HUG!!"`), Moon snaps awake & sweats (`56 s`), Gary sprints right (`56.9 s`), Auditor slams head onto desk, **`CASE 007 · Mt. Lunacy · 384,400 km`**. | Keep exact existing gag and **never append a second Moon clip** in any playlist or summary. |

---

### Homecoming · The Guardian's Desk Arrival (`≤ 3.0 s` Interruptible)

Plays **once** on returning to the interactive Title Diorama after a genuine first campaign clear (if multiple clears were deferred via direct continuation, **consolidate into ONE arrival** featuring the newest case + placing every newly earned souvenir).

| Window | Action | Details |
|---|---|---|
| `0.0–0.7 s` | **File & Stamp** | Outgoing Case File slides across the ivory desk edge; red `CLOSED` stamp drops lightly onto its corner. |
| `0.7–1.4 s` | **Place Souvenir** | The newly earned desk souvenir (Framed First Photo / Honey Jar / Snow Globe / Lava Lamp / Sundial / Certificate) pops onto its permanent desk slot with a tiny bounce & sparkle. *(All prior souvenirs stay placed!)* |
| `1.4–2.2 s` | **Deliver Next File** | Next unlocked Case File folder slides cleanly beside the Clipboard button (e.g. `CASE #002 · MT. BLUNDER`). |
| `2.2–3.0 s` | **Gary Reacts** | Gary switches seamlessly into the new **chapter-appropriate idle activity** on the diorama (see Section 6.2). Start button remains **immediately clickable from frame 0** — interacting skips straight to final settled state! |

*Reduced motion:* Skip animation completely and render the final settled desk state immediately.

---

## 4. Reusable Asset Inventory

Every asset maps directly to existing repo owners. No speculative mega-dependencies or duplicate rigs.

### 4.1 Existing Assets — Reuse As-Is

| Asset | File Path | Used In |
|---|---|---|
| `GaryRig` (`makeGary`) | `src/render/gary-model.ts` | All episodes (`001B–006C`), Title Desk, Power Demos. |
| `buildNervousSunHero()` | `src/render/audacity/cast.ts:240` | `001B`, `001C`, `003A`, `004B`, `006A`, `006B`, `006C`. |
| `buildFinaleMoonHero()` | `src/render/audacity/cast.ts:713` | `003B` twilight cameo, `005` subtle sky cameo, `006C`, Postgame Desk. |
| `auditor()` | `src/render/audacity/cast.ts:6` | `002B–006C` (plus live Act 1–4 chase). |
| `buildClerk3D()` | `src/render/audacity/admissions.ts:5` | Base mesh silhouette for Janet, Receptionist, background HR staff. |
| `makeMarmot()` + 18 `MARMOT_GAGS` | `src/render/models/creatures.ts:859` | All 6 mountains + office cameos + Title Desk. |
| `makeBear()`, `makeGoat()`, `makeBeehive()` | `src/render/models/creatures.ts` / `hazards.ts` | `002A` signage art, `006C` memories. |
| `makeShrine()`, `makeSign()`, `makeSummitFlag()` | `src/render/models/landmarks.ts` | `001C`, `002B`, `003B`, `006C` wind-curl shrine. |
| `makeCampTent()`, `makeCampfire()`, `makeFlowers()`, `makeTree()`, `makePalmTree()` | `src/render/models/props.ts` | `001B` garden, `002–005` environmental sets, `006B` porch. |
| Real 3D **Sun's Front Porch cottage** | `src/render/audacity/porch.ts` | `006B` & `006C` Ch. 0 (replacing generic deck). |
| Real 3D **Pearly Gates & Admissions Hall** | `src/render/audacity/admissions.ts` | `006A`. |
| Real 3D **Archive Spire & Gravity Office** | `src/render/audacity/archive.ts`, `office.ts` | `006A` background vistas & `006` discoveries. |
| Interactive Title Diorama (`TitleScene`, `TitleAntics`, `TitleProps`) | `src/render/title-scene.ts`, `title-antics.ts`, `title-props.ts` | **The Guardian's Desk** (Phase 5). |
| `PromotionCeremony`, `promotion-art.ts`, `power-demonstration.ts` | `src/ui/promotion-ceremony.ts` | All post-outro mountain/power/Audacity reveals. |
| `EndingCutscene`, `EndingTimeline`, `ending-film.ts` | `src/ui/ending-cutscene.ts`, `src/ending-timeline.ts` | Reference film adapter & `006C` finale. |
| `renderLevelPoster()` (`16:9` SVGs) | `src/ui/level-posters.ts` | Archives Case Files, Promotion reveals, Results assignment card. |
| `PromotionAudio`, `AudioMixer`, `samples.ts` | `src/audio/promotion.ts`, `game-audio.ts`, `samples.ts` | Ceremony SFX, music ducking, Gary vocal stings & `music-ending-v2.wav`. |

### 4.2 Existing Assets — Targeted Modifications Needed

| Asset | File Path | Modification | Phase |
|---|---|---|---|
| `buildNervousSunHero()` | `src/render/audacity/cast.ts` | Add optional `rayRetract (0..1)`, `extendHugRay (0..1)`, and `coldShiver (0..1)` parameters. Default `0` so live boss visuals remain identical. | Phase 3 / 9 |
| `auditor()` | `src/render/audacity/cast.ts` | Add optional prop attachments: `binoculars`, `newspaper`, `magnifier`, and configurable stamp label plate (`VOID`, `UNDER REVIEW`, `FORMAL INVESTIGATION`, `PERMANENT TENURE`, `RETIREMENT DENIED`). | Phase 3 |
| `makeMarmot()` | `src/render/models/creatures.ts` | Optional tiny `lanyard?: boolean` & `mail?: boolean` prop flags for Heaven HR / courier cameos. | Phase 3 |
| `ending-film.ts` | `src/render/ending-film.ts` | Support `fromPorchHandOff` (skip Ch. 0 sky drop), mount real `porch.ts` cottage in Ch. 0, add variable file stacks (`1/10/100+` deaths), Shrine Registry count & Citation emblem blotter in Ch. 3, and optional Wipeout breeze audio layer. | Phase 9 |
| `PromotionCeremony` | `src/ui/promotion-ceremony.ts` | Accept `skipIntroAct?: boolean` so `001C`–`005B` outros hand directly into Act II padlock reveal without repeating the folder stamp. | Phase 4 |
| `TitleScene` | `src/render/title-scene.ts` | Add ivory desktop perimeter frame, 6 focusable souvenir prop anchors, subtle lighting change hook (Sundial), and chapter-driven idle pose selector for Gary. | Phase 5 |
| `RunSummary` | `src/ui/run-summary.ts` | Add priority-ordered **Janet Run Commentary** line, primary **Return to Heaven HR** CTA, quieter direct **Start [next mountain]** CTA, direct Locker/Citation deep-link callbacks with Back context. | Phase 1 |
| `CareerState` & `parseCareerState()` | `src/sim/citations.ts` | Add versioned `story` subset (`enteredCases`, `handledFilms`, `discoveries`, `readDocuments`, `pendingArrivals`) with strict validation & zero retroactive unread spam. | Phase 1 |

### 4.3 New Assets to Build (Phase 3+ Only)

| New Asset | Type | Target File | Purpose |
|---|---|---|---|
| **Heaven HR Office Set** | 3D modular scene | `src/render/story/office-set.ts` | Shared sunlit room for `001A`, `001B` cut, `001C`, `002A`, `002B`, `004A`, `004B`, `005A`, `005B` — desk, printer, arched cloud window, pneumatic tubes, corkboard, equipment cabinet, bottom drawer. |
| **Janet Character Rig** | 3D toon rig | `src/render/story/cast-janet.ts` | Crooked halo, glasses, headset, hair-bun progressive unravel states (`0..4`), coral mug (`steam` toggle). |
| **Receptionist Character Rig** | 3D toon rig | `src/render/story/cast-receptionist.ts` | Swivel chair, half-moon glasses, brass bell, endless ticket roll dispenser. |
| **Gary's Garden Set** | 3D diorama vignette | `src/render/story/garden-set.ts` | Cottage facade, picket fence, table, breakfast plate, crayon drawing easel, distant wooden ladder. |
| **Hero Prop: Blue Sun Blanket** | 3D cloth-folded + draped mesh | `src/render/story/props-story.ts` | Sky-blue (`#5da9e8`) fleece blanket with single stitched yellow sun (`#ffd84d`), states: `folded`, `draped`, `singed`, `ashPoof`. Independent of wardrobe slots! |
| **Cinematic Pose Library** | Pure pose functions | `src/render/story/gary-poses.ts` | `headTiltCurious`, `waveBig`, `offerBlanket`, `listenWind`, `hugGentle`, `jumpShort`, `thumbsUpMuddy`, `knockDoor`, `stepOverRope`, `holdSled`. |
| **Paperwork & SVG Templates** | HTML/SVG UI kit | `src/ui/story-paperwork.ts` | Shared visual templates for 24 Incident Documents, laminated training card, ski brochure, Tiki Spa trifold, dispute form, ticket `8,472,991`, red stamps, sticky notes. |
| **6 Desk Souvenir Props** | Compact 3D props | `src/render/story/desk-souvenirs.ts` | Framed first photo, Honey jar + escaping bee, Snow globe + blizzard particles, Lava lamp + rising tiny Gary, Sundial, Turnover Certificate (`RETIREMENT DENIED`). |
| **Animated Temple Mural Panel** | 2D-canvas texture + 3D sandstone wall | `src/render/story/mural-set.ts` | 3-panel sequential illumination for `005A` (mirrors, hourglass, golden staircase + ladder glyph + marmot). |
| **Original Film Audio Cues** | Web Audio synth + optional loops | `src/audio/story-audio.ts` | Printer jam/whack, headset click, cold mug clink, brass desk bell, ticket roll tear, swivel chair spin, **Wipeout Breeze Motif** (reused in `003B` and `006C`), soft alarm pulse, pneumatic *fwoomp*. |

---

## 5. Environmental Storytelling — All Six Mountains

**Placement Rules (strict):**
1. All new storytelling props stay behind gameplay silhouettes in `src/render/coords.ts` depth lanes: **`DECOR_FRONT_Z` (`−3.7`) to `DECOR_BACK_Z` (`−6.5`)**, or `GRAVE_Z` (`−1.95`) for tiny low ground clues. **Never** overlap `clearSpans`, hazards, or `z = 0`.
2. **Never** use hazard danger colors (saturated warning red `#ff3b30` / laser orange / dotted arc lines).
3. Zero collision, zero physics cost, zero gameplay randomness, zero resource rewards.
4. **Discoveries** register once when the active **casual** camera frames the landmark's X anchor (`|cameraX − discoveryX| < 360 px` and within viewport), accompanied by a soft shutter cue only during safe windows (deferred quietly to Summary if Gary is in danger).
5. **Reduced Motion:** Background events render as readable **static poses** preserving every clue.

---

### 5.1 Case #001 · Sunny Foothills (`tutorial.ts`, `summitX: 4980`)

*Existing anchors:* `incidentBoard` `185`, pond `~760`, `crate` `1410`, `clawedPost` `1560`, bear `~1690`, `oldShrine` `2500`, `flattenedCamp` `3340`, `snappedTrunk` `3785`, `singedGear` `4418`, marmots `240` (`sketch`), `2560` (`practiceHop`), `4950` (`miniShrine`).

| Category | Item | Exact Placement (`x`, `z`) | Visual Detail & Lore Purpose |
|---|---|---|---|
| **Prop 1** | Gary's Cottage & Garden | `x = −180, z = −4.8` | Modest sunlit cottage seen behind spawn (`x = 0`), smoke curl, picket fence tying live start directly to `001B`. |
| **Prop 2** | Breakfast Plate & Mug | `x = −95, z = −3.8` | Left abandoned on wooden garden stool with half a toast slice & butter knife. |
| **Prop 3** | Window Crayon Drawing *(Discovery #1)* | `x = 70, z = −4.4` | Taped proudly inside cottage window: stick-figure Gary + smiling Sun + **tiny cyan wind curl**. Unlocks Doc `001-D1` (*Gary's Drawing*). |
| **Prop 4** | Lost HR Orientation Leaflet *(Discovery #2)* | `x = 1280, z = −3.9` | Fluttering laminated page snagged on meadow fence past pond crossing: *"DO NOT DISCLOSE IN 1347."* Unlocks Doc `001-D2` (*Non-Disclosure Leaflet*). |
| **Prop 5** | Distant Wooden Ladder #1 | `x = 2940, z = −5.8` | Tall rustic ladder leaning absurdly against nothing behind the chasm ridge — first **Missing Ladder** sighting. |
| **Prop 6** | Old Practice Cairn Sign | `x = 2500, z = −4.2` | Beside existing `oldShrine`; faint faded chalk arrow pointing up (`"GOOD LUCK — ???"`). |
| **Background Event A** | Marmot Observes Departure | `x = 240, z = −2.0` | Existing `sketch` marmot pauses its pencil tick to hold a deadpan stare toward Gary (and camera) for 0.65 s as he passes `x = 160`. |
| **Background Event B** | Lost Courier Paper | `x = 3920, z = −5.6` | A single tiny winged mail courier glides high behind Boulder Shelf, accidentally dropping a swirling memo sheet into the valley. |

---

### 5.2 Case #002 · Mt. Blunder (`mt-blunder.ts`, `summitX: 13400`)

*Existing anchors:* `incidentBoard` `145`, apiary `760..1380`, `cairn` `2720`, `bentSign` `3640`, bridge `3820..5020`, mill `5400`, flume `6535`, `oldShrine` `8480`, lookout `9515..9920`, marmots `520` (`honeyHeist`), `6560` (`sled`), `13480` (`staticSummit`).

| Category | Item | Exact Placement (`x`, `z`) | Visual Detail & Lore Purpose |
|---|---|---|---|
| **Prop 1** | Ranger Station Shack | `x = 310, z = −4.8` | Timber shed beside Apiary yard (`clearSpan` begins at `760`), warm lamp inside, bee warning chart on door. |
| **Prop 2** | Condemned Trail Barrier | `x = 460, z = −3.8` | Splintered barrier with dangling caution tape matching `002A` intro directly! |
| **Prop 3** | Bear Picnic Furniture | `x = 1040, z = −4.6` | Oversized splintered chair + tiny floral tablecloth behind Apiary Yard (outside hazard path). |
| **Prop 4** | Certified Honey Barrel Stack | `x = 1480, z = −4.3` | Wooden cider/honey kegs stamped `OSB APPROVED (EXPIRED 1998)`. |
| **Prop 5** | Old Waterwheel Mill Remnant | `x = 5620, z = −5.6` | Slowly creaking timber paddlewheel framed behind `TIMBER MILL`. |
| **Prop 6** | Wooden Ladder Against Pine #2 | `x = 7680, z = −5.2` | Same rustic wooden ladder propped inexplicably high against a cliff pine above the cedar flume. |
| **Prop 7** | Ranger Log Desk *(Discovery #1)* | `x = 3520, z = −4.0` | Weathered metal lockbox open on stump before rope bridge, soggy notebook pages flapping. Unlocks Doc `002-D1` (*Ranger's Last Entry*). |
| **Prop 8** | Disputed Rock Shrine *(Discovery #2)* | `x = 8520, z = −4.0` | Beside existing `oldShrine` — a mossy boulder crowned with a tiny gold HR registration tag: **`CLAIM #002-R`**. Unlocks Doc `002-D2` (*Rock Deity Registration*). |
| **Background Event A** | Ranger Slams Shutters | `x = 310, z = −4.8` | As Gary crosses `x = 260`, a silhouette inside the ranger shack peeks out, sighs, and firmly latches both wooden shutters shut. |
| **Background Event B** | Auditor With Binoculars | `x = 9640, z = −6.1` | High atop the distant ridge silhouette past Fire Lookout, the tiny navy outline of **the Auditor** raises brass binoculars, scribbles one note, and steps behind a cloud. |

---

### 5.3 Case #003 · Mt. Wipeout (`resort.ts`, `summitX: 19000`)

*Existing anchors:* `incidentBoard` `180`, sled `220..5660`, `hikerSnowman` `2380`, chairlift `7350..9100`, `cairn` `9160`, board `9200..12280`, `brokenSled` `12320`, sled `12440..16850`, `hikerSnowman` `18940`, marmots `520` (`snowboard`), `9140` (`marshmallow`), `19100` (`auroraCheer`).

| Category | Item | Exact Placement (`x`, `z`) | Visual Detail & Lore Purpose |
|---|---|---|---|
| **Prop 1** | Frozen Expedition Tent | `x = 640, z = −4.6` | Torn vintage canvas tent buried halfway in snowdrift, thermos & tiny flag sticking out. |
| **Prop 2** | Resort Weather Station & Hatch | `x = 6950, z = −5.0` | Striped wind-vane tower & bolted brass ground hatch (`WEATHER DEPT · STAFF ONLY`). |
| **Prop 3** | Tiny Dropped Goggles | `x = 9280, z = −3.8` | Child-sized yellow ski goggles resting neatly atop a fencepost near the `marshmallow` marmot. |
| **Prop 4** | Ladder Rising Into Clouds #3 | `x = 14600, z = −6.0` | The wooden ladder now leans vertically straight into the overcast cloud ceiling with zero visible top! |
| **Prop 5** | Weather Schematic Board *(Discovery #1)* | `x = 7160, z = −4.2` | Glass-cased blueprint diagram showing a smiling snow-cloud being hand-cranked with wind curls. Unlocks Doc `003-D1` (*Snow Maintenance Schedule*). |
| **Prop 6** | Redacted Old Guardian Badge *(Discovery #2)* | `x = 12360, z = −4.0` | Beside `brokenSled` — gleaming tarnished brass lapel pin half-buried in frost (`NAME: [REDACTED] · DEPT: MP`). Unlocks Doc `003-D2` (*Redacted Guardian Pass*). |
| **Prop 7** | Pale Moon Horizon Cameo | `x = 18600..19100, z = −6.4` | Faint sleepy **crescent Moon** resting peacefully behind aurora wisps on the far summit twilight horizon. |
| **Background Event A** | Cloud Technician Repair | `x = 6950, z = −5.7` | High behind the weather station, a tiny angel technician in hard-hat taps a puffing snow-cloud with a giant brass wrench; snowflakes briefly puff evenly. |
| **Background Event B** | Marmot Slips Through Hatch | `x = 7020, z = −4.8` | The tiny `STAFF ONLY` brass hatch pops open, a marmot carrying a folded clipboard peeks left-right, stares at camera 0.65 s, and pulls the lid shut. |

---

### 5.4 Case #004 · Mt. Sizzle (`mt-sizzle.ts`, `summitX: 12200`)

*Existing anchors:* `incidentBoard` `205`, `tikiTotem` `380`, `crate` `480`, welcome gate `3440`, spa crane `5190`, `seismograph` `3520`/`6380`/`9220`, `oldShrine` `7620`/`9285`, `obsidianSpire` `7420`/`10680`/`11620`, marmots `540` (`sunbathe`), `5060` (`lavaSmore`), `12320` (`palmFan`).

| Category | Item | Exact Placement (`x`, `z`) | Visual Detail & Lore Purpose |
|---|---|---|---|
| **Prop 1** | Tiki Spa Reception Desk | `x = 3420, z = −4.8` | Thatched bamboo kiosk beside welcome gate, tiny brass bell, stack of folded fluffy towels (`FREE TOWEL`). |
| **Prop 2** | Bent Giant Thermometer | `x = 3600, z = −4.5` | Painted resort thermometer whose red mercury bulb burst through the top and droops gently sideways. |
| **Prop 3** | Half-Melted Wooden Ladder #4 | `x = 6560, z = −5.5` | Same wooden ladder leaning against basalt arch — bottom two rungs singed cleanly to glowing charcoal stubs! |
| **Prop 4** | Stone Guest Reviews Wall *(Discovery #1)* | `x = 4680, z = −4.1` | Carved basalt plaque covered in five-star reviews: `"5/5 VERY WARM — BOOTS GONE."` Unlocks Doc `004-D1` (*Five-Star Spa Review*). |
| **Prop 5** | Emergency Geothermal Valve *(Discovery #2)* | `x = 9260, z = −4.2` | Huge rusted red-handled steam wheel tagged `OVERDUE INSPECTION — 2019` beside `seismograph`. Unlocks Doc `004-D2` (*Overdue Valve Inspection*). |
| **Prop 6** | Folded Resort Towel Rack | `x = 12120, z = −4.1` | Scorched wooden rack near summit rim holding one pristine untouched hibiscus towel. |
| **Background Event A** | Clerk Swaps Evacuation Poster | `x = 3460, z = −4.7` | As Gary nears the Spa Gate, a tiny angel clerk peeks behind the thatched desk, whips down a red `EVACUATE` sign, and flips up `20% OFF COUPLES STEAM`. |
| **Background Event B** | Pneumatic Mail Tube to Marmot | `x = 5060, z = −4.5` | A curved brass tube juts out of volcanic rock behind the `lavaSmore` marmot; *fwoomps* out a tiny envelope; marmot stamps it and tucks it under its arm. |

---

### 5.5 Case #005 · Mt. Mirage (`mt-mirage.ts`, `summitX: 11800`)

*Existing anchors:* dune tailwinds `640`, oasis `2160`, temple entry `3540`, hourglass `5145`, pendulum `6790`, temple exit `7660`, pyramid `7870`, fakeSun `9380`, sundial crown `10140..11800`, marmots `560` (`sunHat`), `6460` (`sandCastle`), `11855` (`obeliskCheer`).

| Category | Item | Exact Placement (`x`, `z`) | Visual Detail & Lore Purpose |
|---|---|---|---|
| **Prop 1** | Carved Temple Mural Wall | `x = 4180, z = −5.2` | Sweeping sandstone frieze depicting ancient builders tilting bronze mirrors & hourglasses skyward. |
| **Prop 2** | Six Power Carvings | `x = 5980, z = −5.1` | Six recessed lapis medallions matching the six power silhouettes (`Gust` through `Chrono`) glowing faintly as Gary passes. |
| **Prop 3** | Sundial Seal Medallion | `x = 10220, z = −4.8` | Massive circular gold inlay stamped identically to Heaven HR's crest. |
| **Prop 4** | Carved Ladder Glyph | `x = 8120, z = −4.7` | Hieroglyph tablet on pyramid wall showing **one stick-figure climbing a wooden ladder** into clouds (#5!). |
| **Prop 5** | Ancient Marmot Portrait | `x = 9640, z = −4.9` | Royal gilded stone relief of a chubby marmot wearing a pharaoh beard and holding a tiny **clipboard**. |
| **Prop 6** | Wind Guardian Mural *(Discovery #1)* | `x = 4280, z = −4.6` | Highlighted mural alcove showing a human bowing to a giant carved **curl of wind** (**Wind Curl #4**). Unlocks Doc `005-D1` (*Ancient Wind Diagram*). |
| **Prop 7** | Rejected Builders' Tablet *(Discovery #2)* | `x = 7620, z = −4.2` | Cracked sandstone tablet at Temple Exit stamped across the face in faded ochre: **`APPLICATION PENDING`**. Unlocks Doc `005-D2` (*Incomplete Transit Form*). |
| **Background Event A** | Sequential Mural Illumination | `x = 4180..4520, z = −5.2` | Dust motes sparkle; the 3 mural panels softly illuminate left-to-right in warm gold as Gary crosses beneath them. |
| **Background Event B** | Hieroglyph Office Reveal | `x = 6120, z = −5.0` | A shifting sand beam slides over ancient carvings, revealing they are literally just modern office icons: `EXIT →`, `RESTROOMS`, `TAKE NUMBER`. |

---

### 5.6 Case #006 · Mt. Audacity (`mt-audacity.ts`, `summitX: 14600`)

*Existing anchors:* walkway `820..1860`, Pearly Gates `2560`, Auditor intro `2860`, Archive Spire `3420..6320`, Gravity Office `6560..9980`, Sun chase `10200..14600`, Porch `14440..15100`, marmots `420` (`cloudClipboard`), `6260` (`zeroGFloat`), `14760` (`finalePanel`).

| Category | Item | Exact Placement (`x`, `z`) | Visual Detail & Lore Purpose |
|---|---|---|---|
| **Prop 1** | Ordinary Staff Door & Plaque | `x = 120, z = −4.6` | Exact beige `SUITE 4B` staff door from `005B`, now propped slightly open behind spawn with a golden stair lip below. |
| **Prop 2** | Weather Affairs Desk | `x = 3260, z = −4.5` | Cluttered cloud-desk next to Requisition #0; tiny spinning anemometer & bowl of spare wind curls. |
| **Prop 3** | Death Filing Cabinet *(Personalised)* | `x = 4180, z = −5.0` | Archive Spire bay labeled `MORTAL: GARY`. Drawer thickness visually scales at **`1`**, **`10`**, and **`100+`** recorded `totalDeaths` (capped cleanly at two full steel cabinets). |
| **Prop 4** | Shrine Office & Framed Rock | `x = 5820, z = −4.9` | Glass display case housing **the mossy boulder from `002B`** wearing a velvet cushion & gold nameplate: `REGISTERED DEITY #002-R`. Real `totalShrines` plaque ticks underneath. |
| **Prop 5** | Missing Ladder Corkboard Poster | `x = 7380, z = −4.8` | Pinned neatly inside Gravity Office bay 2: **`MISSING: ONE (1) WOODEN LADDER. LAST SEEN: EVERYWHERE.`** — **Missing Ladder Payoff!** |
| **Prop 6** | Staff Directory Board *(Discovery #1)* | `x = 2740, z = −4.3` | Brass framed board just past Pearly Gates listing departments — bottom line reads `MARMOT — BEFORE TIME — REPORTS TO: NOBODY`. Unlocks Doc `006-D1` (*Employee Directory*). |
| **Prop 7** | Ancient Builders' Queue Ticket *(Discovery #2)* | `x = 1820, z = −4.1` | Dust-covered bronze stanchion holding yellowed ticket **`#0001 — TRANSIT APPEAL — EST. 4,000 YRS`**. Unlocks Doc `006-D2` (*Pending Appeal Ticket*). |
| **Background Event A** | Marmot Badges In | `x = 2480, z = −4.5` | A side brass employee door ticks green; a marmot with tiny lanyard strolls in, stares at camera 0.65 s, door clicks shut behind it. |
| **Background Event B** | Janet Holds Exit Open | `x = 10040, z = −4.6` | At the Gravity Office exit threshold toward the Sun chase, **Janet** briefly appears propping the heavy brass double-door open with one foot while clutching her cold coral mug and nodding once toward the porch. |

---

## 6. Master Continuity Table

### 6.1 Running Props, Motifs & Payoffs Across Episodes

| Thread / Motif | 001 (Foothills) | 002 (Blunder) | 003 (Wipeout) | 004 (Sizzle) | 005 (Mirage) | 006 (Audacity) | Postgame / Desk |
|---|---|---|---|---|---|---|---|
| **Blue Blanket w/ Yellow Sun** *(hero prop, independent of wardrobe)* | — | — | **Introduced `003A`** (`"sun looks cold"` → packed under bedroll) | **Returns `004B`** (slightly singed, shown to Sun from crater rim) | *(packed safely in trail diorama memories)* | **Payoff `006B`** (offered on porch → harmless ash poof → 1 golden stitch spark floats down) | Spark icon echoes beside `006C` shrine sign |
| **Curl of Wind** | `001A` training card + `001B` crayon drawing + Window discovery | `002B` counter-gust returning hat/leaflet | `003B` **first interactive breeze** (`Space`/tap) | Background mail gust motif | `005A` ancient **Wind Guardian mural** | `006C` **final shrine icon + explicit `"thank u."`** | Title diorama drag-to-gust curls |
| **Red Stamp Escalation** | `001C` `JUNIOR WATCHMAN` (cheerful HR) | `002B` `UNDER REVIEW` (first warning) | `003B` `BREACH` pin on freeze-frame | `004B` `FORMAL INVESTIGATION` vs `PROMOTION APPROVED` | `005B` `TERMINATE ASSIGNMENT` order | `006C` `PERMANENT TENURE` + `RETIREMENT DENIED` | Certificate flips to `RETIREMENT DENIED` |
| **Janet's Hair & Coffee Mug** | Neat bun, steaming mug | 1 loose strand, mug cooling | 2 strands, sticky notes multiply | 3 strands, **mug stone cold**, collar undone | Bun half-unraveled, **takes headset off** | Hair tucked loose, **propping exit door open** | Mug sits on desk in `006C` |
| **The Auditor's Escalation** | Offscreen (paperwork only) | Hand removes file; **binoculars** on ridge | **Freeze-frame** loupe & breach memo | Drops giant dossier; points at lava | Bolts up from **spinning chair** | Drops newspaper (`MORTAL ON PREMISES`); **chases Gary** → coffee break on porch | Head slumped on desk (`CASE 007`) |
| **Missing Wooden Ladder** | Garden fence (`x=2940`) | Propped on pine (`x=7680`) | Rising into clouds (`x=14600`) | Half-melted stubs (`x=6560`) | Carved temple glyph (`x=8120`) | **`MISSING: ONE LADDER`** poster (`x=7380`) | *(Unsolved!)* |
| **Marmot Seniority** | `sketch` clipboard (`x=240`) | `honeyHeist` + `sled` | Slips through `STAFF ONLY` hatch | Gets pneumatic mail envelope | Pharaoh portrait w/ clipboard | **Badges into staff door**; file says *Before time* | Title companion & `army` secret |
| **Earlier Guardian Hints** | `oldShrine` (`x=2500`) | `oldShrine` (`x=8480`) | **Redacted badge** (`x=12360`) | `oldShrine` (`x=7620`/`9285`) | Unsigned note in drawer (`"good luck — prev."`) | Framed wind sketch in Shrine Office | *(Unsolved!)* |
| **Moon Foreshadowing** | — | — | Pale **sleepy crescent** behind summit aurora | — | Distant dusk horizon cameo (tiny, quiet) | **Payoff `006C`:** snaps awake & sweats (`CASE 007`) | Gary eyes Moon on completed Desk! |
| **Gary's Awareness** | Natural luck (`"helpful floor"`) | Lucky day (`"lucky me"`) | Repeats (`"that wind again"`) | Tests (`"was that you"`) → `003B` `"hello?"` | Trusts (`"knew you'd catch me"`) | Expects (`"ready?"`) → **`006C` `"i knew it!!"`** | Friend (`"we're back!!"`, waves) |

### 6.2 Progression, Ceremony, Desk Souvenirs & Idle Activities

*(Aligned strictly to `HR_RANKS` in `src/sim/progression.ts` and the campaign spec table.)*

| Clear | Rank Earned | Next Case | Power Reveal (`PromotionCeremony`) | Desk Souvenir | Souvenir Click/Focus Action | Gary's Desk Idle Activity |
|---|---|---|---|---|---|---|
| Sunny Foothills | Junior Watchman (R1) | Mt. Blunder | Mountain only (`skipIntroAct: true`) | **Framed First Photo** | Gary waves inside frame (posed fallback if no cached photo) | Packs a map upside down |
| Mt. Blunder | Field Guardian (R2) | Mt. Wipeout | Nimbus Cloud (`skipIntroAct: true`) | **Honey Jar** | One tiny bee escapes, loops once, zips back in | Shares honey with marmot |
| Mt. Wipeout | Senior Guardian (R3) | Mt. Sizzle | Halo Tether (`skipIntroAct: true`) | **Snow Globe** | Miniature swirling blizzard shakes up inside dome | Builds a tiny lopsided snowman |
| Mt. Sizzle | Field Director (R4) | Mt. Mirage | Chrono Bubble (`skipIntroAct: true`) | **Lava Lamp** | Tiny floating Gary rises serenely up inside | Cools a gently smoking boot |
| Mt. Mirage | Temporal Auditor (R5) | Mt. Audacity | Existing 6-power ring (`audacity`) | **Sundial** | Brief local warm-shift lighting sweep across desk | Studies an inverted wooden puzzle |
| Mt. Audacity | Celestial Executive (R6) | Campaign complete | `006C` report (NO duplicate ceremony) | **Tenure Certificate** | Flips over revealing red stamp: **`RETIREMENT DENIED`** | Sits with Sun, occasionally eyes Moon |

### 6.3 Complete 24 Incident Documents Index (Archives Section 4)

| Case | Clear Reward #1 | Clear Reward #2 | Discovery #1 (Landmark) | Discovery #2 (Landmark) |
|---|---|---|---|---|
| **001** | `doc-001-c1` Intern Contract | `doc-001-c2` Negligible-Risk Assessment | `doc-001-d1` Gary's Drawing | `doc-001-d2` Non-Disclosure Leaflet |
| **002** | `doc-002-c1` Geological Liability Waiver | `doc-002-c2` First Compliance Notice | `doc-002-d1` Ranger's Last Entry | `doc-002-d2` Rock Deity Registration |
| **003** | `doc-003-c1` Reinstatement Receipt | `doc-003-c2` Retrieval Authorisation | `doc-003-d1` Snow Maintenance Schedule | `doc-003-d2` Redacted Guardian Pass |
| **004** | `doc-004-c1` Formal Investigation | `doc-004-c2` Temporal Exception | `doc-004-d1` Five-Star Spa Review | `doc-004-d2` Overdue Valve Inspection |
| **005** | `doc-005-c1` Termination Order | `doc-005-c2` Janet's Unsigned Recommendation | `doc-005-d1` Ancient Wind Diagram | `doc-005-d2` Incomplete Transit Form |
| **006** | `doc-006-c1` Permanent Contract | `doc-006-c2` Retirement Denial | `doc-006-d1` Employee Directory | `doc-006-d2` Pending Appeal Ticket |

*Note:* Every document uses a compact single-view template in `src/ui/story-paperwork.ts` with stable IDs, accessible live text, unlock predicates, and zero purchase requirements.

### 6.4 Janet's Priority-Ordered Results Screen Commentary

*(Evaluated in exact top-to-bottom order against the completed run snapshot.)*

1. **Zero deaths (`run.deaths === 0`):** `"I've checked twice. Apparently this is correct."`
2. **Player-caused deaths ≥ 3 (`run.friendlyFire >= 3`):** `"You have read the job description, yes?"`
3. **Total run deaths ≥ 10 (`run.deaths >= 10`):** `"Afterlife Processing would like a word."`
4. **Shrines built ≥ 5 (`run.shrines >= 5`):** `"We've had to register another religion."`
5. **Clutch saves ≥ 3 (`run.clutchSaves >= 3`):** `"I have developed a nervous twitch."`
6. **Fallback:** `"One human returned in serviceable condition."`

---

## 7. Technical Dependencies & Phase Handoff Plan

### 7.1 Architectural Hard Boundaries

- **`src/sim/**` stays 100% pure.** Zero `three`, zero `window`/`document`, zero `localStorage`/`IndexedDB`, zero cinematic timing, zero `Math.random()`. Story films read immutable snapshots captured at win time and `CareerState`.
- **Single source of truth:** Progression, unlock requirements, Faith costs, rank titles, and `RANK_PROMOTION_REMARKS` come strictly from `src/sim/progression.ts`, `src/sim/config.ts`, and `src/ui/promotion-art.ts`.
- **One Owner Coordinator:** A single `StoryDirector` (built in Phase 2) owns **canvas borrow/restore**, **input suppression**, **focus trap/restore**, **audio mode/ducking**, and a **per-session cancellation token** across: Assignment Opening → Summit → Outro Film → Promotion Ceremony → Results Folder → Desk Arrival. Late callbacks from skipped/aborted sessions are ignored cleanly.
- **Film Preference (`Once` / `Always` / `Skip`):** Stored in `settings.ts` (NOT `CareerState`). Default `Once`. Manual Archive replay always plays regardless of preference. Quick restarts and deaths **never** replay intros.
- **Input Release Guard:** Consuming `keydown`/`pointerdown` across film → ceremony → gameplay boundaries requires tracking held keys/pointers until `keyup`/`pointerup` so one `Space` or `Esc` never dismisses two layers or casts a power.

### 7.2 Save Extension (Phase 1 — `src/sim/citations.ts`)

Add a versioned, defensive `story` object to `CareerState`:

```ts
export interface CareerStoryState {
  enteredCases: string[];     // legitimate casual entries (grants opening film access)
  handledFilms: string[];     // stable film IDs completed, skipped, or suppressed by preference
  discoveries: string[];      // registered landmark discovery IDs (max 12)
  readDocuments: string[];    // opened document IDs (independent of unlocks)
  pendingArrivals: string[];  // first-clear case IDs awaiting one consolidated desk return
}
```

- **Legacy save migration (`parseCareerState`):** Treat already-cleared `campaignClears` as `enteredCases` and their films as `handledFilms` so established players get **no surprise film queue and no unread flood**, while keeping Archives open for earned chapters. Never invent `discoveries`.
- **Tainted / non-casual exclusion:** Sprint, practice, community, editor, and `?debug` runs **never** write `enteredCases`, `handledFilms`, `discoveries`, `pendingArrivals`, or trigger story films.
- **Reset:** Career reset wipes `story` (and clears IndexedDB cached photos if shipped); settings (`filmMode`, audio, reduced motion) stay untouched.

### 7.3 Phase Dependency Graph

```text
Phase 0 (THIS DOC — DONE)
   └─▶ Phase 1: Completion, Save Foundation, Results Folder & Janet Lines
          └─▶ Phase 2: Playback Infrastructure (StoryDirector + FilmAdapter + EndingCutscene ref)
                 └─▶ Phase 3: Reusable Production Assets (Office, Janet, Receptionist, Garden, Blanket, Poses)
                        └─▶ Phase 4: Sunny Foothills Vertical Slice (001A–C + Promotion handoff + minimal viewer)
                               ├─▶ Phase 5: The Guardian's Desk (6 souvenirs, arrivals, idle states, tray)
                               └─▶ Phase 6: Case Archives & Discoveries (4 sections, 12 landmarks, IDB photo spike)
                                      ├─▶ Phase 7: Blunder & Wipeout (002A–003B, Awareness Ladder, breeze beat)
                                      ├─▶ Phase 8: Sizzle & Mirage (004A–005B, blanket continuity, mural)
                                      └─▶ Phase 9: Audacity & Postgame (006A–C, real porch, personalised office)
                                             └─▶ Phase 10: Integration, 24 Docs, Audio Polish & Release Matrix
```

### 7.4 Concrete Technical Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **Canvas/WebGL memory leaks across 10 replays** | Borrow the existing `WebGLRenderer` canvas (same comment-marker swap pattern as `src/ui/ending-cutscene.ts:120`). Dispose owned materials/textures/listeners inside `dispose()` while interning shared geometries. Measure GPU geometries & textures via `?fps` across 10 cycles in Phases 2 & 10. |
| **Double hug / stamp / Moon on Mt. Audacity** | Route `mt-audacity` casual completion through ONE transition flag: `useFilmFinale = !fastSprintSkip && filmPref !== 'skip'`. Live porch halts at `beaming` (`1.0 s`) and never fires live `caseClosed` / `moonSpot` when `useFilmFinale` is true. |
| **Redundant folder stamp between Outro & PromotionCeremony** | Pass `skipIntroAct: true` into `promotionCeremony.play()` when an outro (`001C–005B`) ends on a stamp/seal wipe. Keep full Act I–III active for direct previews (`?debug&promotion=*`) and `Skip`-film runs. |
| **IndexedDB first-clear photo storage reliability** | Prototype in Phase 6 as a strictly optional 6-key async blob cache (never inside career JSON, zero network, capped dimensions `≤ 480×270` JPEG/WebP). Auto-fallback to staged 3D memories on any quota, decode, privacy, or mobile frame-time failure. |
| **Bulky wardrobe clipping during close-ups** | Run Phase 3 automated/manual turntable preview across `classic`, `wizard`, `beekeeper`, `explorer`, and `marmot`. Enforce the removable-hat allowlist for `002B`. |
| **Audio overlap & `game-audio.ts` line budget** | Keep `src/audio/game-audio.ts ≤ 350` lines (`tests/audio.test.ts:663`). Put all new synthesis cues inside a dedicated `src/audio/story-audio.ts` module tracking active sources for instant `cancelAll()` on skip. |
| **Developer preview isolation** | Add a **Story** section to Sky Console (`src/ui/debug-tools.ts`) allowing shot scrubbing, reduced-motion toggle, wardrobe override, synthetic desk states, and dialogue testing — **all 100% isolated from saved career & records**. |

### 7.5 Estimated Film Durations (Editorial Target Sheet)

| Film | Target Duration | Interactive Wait? | Exit Target |
|---|---|---|---|
| `001A` + `001B` | `35 s` (`15 + 20`) | No | Playable Sunny Foothills (`x = 0`) |
| `001C` | `15 s` | No | `PromotionCeremony` Act II (`Mt. Blunder`, mountain-only) |
| `002A` | `12 s` | No | Playable Mt. Blunder (`x = 0`) |
| `002B` | `20 s` | No | `PromotionCeremony` Act II (`Mt. Wipeout` + Nimbus) |
| `003A` | `15 s` | No | Playable Mt. Wipeout sled launch (`x = 0`) |
| `003B` | `25 s` | Optional breeze (`12–16 s`, 4 s auto-timeout) | `PromotionCeremony` Act II (`Mt. Sizzle` + Tether) |
| `004A` | `18 s` | No | Playable Mt. Sizzle (`x = 0`) |
| `004B` | `25 s` | No | `PromotionCeremony` Act II (`Mt. Mirage` + Chrono) |
| `005A` | `20 s` | No | Playable Mt. Mirage (`x = 0`) |
| `005B` | `35 s` | No | `PromotionCeremony` Audacity Finale (6-power ring) |
| `006A` | `30 s` | No | Playable Mt. Audacity (`x = 0`) |
| `006B` | `18 s` (incl. transition) | No | Seamless into `006C` (`t = 4.2 s` seated porch) |
| `006C` | `62 s` *(existing)* | Explicit breeze (`26–29 s`, timeout at `29 s`) | Enhanced Results Folder (no duplicate ceremony) |
| Desk Arrival | `≤ 3.0 s` | Immediately interruptible | Interactive Guardian's Desk |

---

## 8. Cinematic Production Quality Standard

Every future agent producing shots, props, UI, or audio in Phases 1–10 must uphold these 8 craft gates:

1. **Readability Before Decoration:** Any frame frozen at a random second must immediately communicate **who is acting, what they want, and what's funny or tender about it** — even with sound muted and captions hidden.
2. **Silhouette & Color Hierarchy:** Foreground cast uses crisp dark ink outlines (`#1D1E30`) and high-value primary accents (Gary's coral/marigold/cobalt triad, Janet's teal/gold, Auditor's navy/crimson). Background sets drop contrast and saturation cleanly behind them; **never** reuse gameplay warning colors (`#ff3b30` dotted danger lines) on non-lethal scenery.
3. **Physical Comedy Timing:**
   - Use **anticipation (3–6 frames) → snap action → overshoot → settle**.
   - Contrast **Gary's bouncy squash-and-stretch** against **the Auditor's rigid mechanical snaps** and **Janet's deadpan stillness**.
   - **Hold reactions 1 beat longer than instinct** (marmot stare: `0.65 s`; deadpan ticket wait: `3.0 s`; silent emotional beats in `003B`, `005B`, `006B`: `≥ 1.0 s`).
4. **Dialogue Discipline (`tests/dialogue.test.ts`):**
   - Gary: lowercase (or `SHOUTING` for excitement), earnest, dumb, **no Capitalised Words**, **`≤ 30` chars** per bubble.
   - Heaven HR / Janet / Auditor / Receptionist: dry, precise, funny without winking, short enough to read comfortably on a phone screen in `< 2.5 s`. **No narrator ever explains the joke.**
5. **Caption & Contrast Standard:** Live text captions with subtle translucent dark scrims (`≥ 7:1` contrast ratio), speaker labels only when off-screen or ambiguous, zero duplicate ARIA announcements, and subtle sound captions for plot-critical cues (e.g. `[stamp slams]`, `[gentle breeze]`).
6. **Reduced Motion Is a First-Class Cut:** Never merely delete animations and leave broken poses. Replace camera pans, shakes, flashing alarms, and heat shimmer with **intentional still compositions, clean cross-fades, static posed silhouettes, and clear icons/text** conveying every joke, emotional shift, and interaction.
7. **Responsive Framing Across All Viewports:** Verify **1920×1080**, **1280×720**, **960×540**, **740×360** (touch landscape), and **390×844** (portrait). Keep heads, stamps, key props, and Skip/Next/Breeze buttons cleanly inside safe insets with **zero clipped text, zero horizontal overflow, and `≥ 44px` touch targets**.
8. **Pre-Ship Visual Sign-Off Checklist** (for every phase touching visuals):
   - [ ] Inspected live in browser via `npm run dev` (not just unit tests).
   - [ ] Checked silent comprehension (muted audio).
   - [ ] Checked bulky hats/skins (`classic`, `wizard`, `beekeeper`, `explorer`, `marmot`).
   - [ ] Checked Reduced Motion mode & narrow viewport (`740×360` + `390×844`).
   - [ ] Checked rapid `Skip`, `Esc`, held key across boundary, and mid-film tab-hide.
   - [ ] Verified `?fps` draw calls, GPU geometries, and textures remain flat across repeated playback.
   - [ ] Zero console errors or uncaught promise rejections.

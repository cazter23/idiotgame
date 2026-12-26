# Sunny Foothills — layout, hazards, and playstyle audit

Audited 2026-12-26. Implementation handoff: [Sunny Foothills specification](sunny-foothills-spec.md).

## Verdict

Sunny Foothills is a charming, functional introduction with the right five foundational hazards. Its main weakness is how it connects those lessons. The first half teaches wind repeatedly; the second half compresses earth and sky-boulder instruction into a long, obstructive rock climb. Defensive play is survivable but can spend too much time recovering lost ground or waiting behind its own successful wall. Fast play is viable, including in Casual, but the clearest demonstrated expert route is repeated gusts rather than combinations of powers.

Keep the meadow, fish pond, huggable bear, coin bridge, storm, and celebratory summit. Substantially rebuild the boulder encounter layouts and the connections into and out of the elevated routes. Fix tutorial success detection and mobile hazard visibility before adding more decoration or additional hazard types.

The intended identity should be **a small mountain where Gary turns an ordinary picnic trail into a divine rescue obstacle course**. Its replay depth should come from better use of the same terrain and starter powers, rather than from importing later mountains' mechanics.

## Scope and evidence

This audits the current working tree, including its uncommitted Foothills revisions. There were already extensive uncommitted changes across the project when this review began. No gameplay code was changed for the audit.

Examined:

- [Level data and tutorial sequence](../../src/sim/levels/tutorial.ts), including every surface point, hazard placement, platform, sign, prop, split, and finish coordinate.
- Pond, bear, chasm, rolling-boulder and storm simulation and views; Gary's attention, movement, boredom, and injury logic; earth springboards, Feather Landing, shrine eligibility, and Sprint behavior.
- Tutorial state and relevant tests, terrain/platform collision setup, scenery, power markers, and summit behavior.
- Chromium views at 1280×720 across base camp, pond, bear, chasm, both boulder tiers, storm approach, and summit; touch views at 844×390 for pond, chasm, and storm.
- A scripted defensive browser climb through victory, and a scripted Sprint route. These replay power calls, with accelerated simulation, rather than representing an unaided human playtest. Desktop/phone composition is directly observed; subjective difficulty and input comfort still need human validation. Phone inspection uses emulation, not a physical device. Audio implementation was inspected through events; listening quality was not audited.
- Seeded bot comparisons using normal Faith and the starter kit. Browser shortcuts and inspection hooks are development tools, not record-eligible runs. Software WebGL performance is not evidence of real-device frame rate.

### Measured baseline

Commands use `node --import tsx scripts/bot.ts …`, equivalent to the bot npm script without its sandbox-sensitive CLI IPC wrapper. All rows use `--level=tutorial --report` and the default `gust, earth, boulder` kit.

| Strategy | Mode / seeds | Completion | Reported median | Deaths/run | Worst progress stall |
| --- | --- | --- | --- | --- | --- |
| Reactive walls, 600 ms | Casual / 1–10 | 10/10 | 87 s | 0.0 | 9.85 s near x4056 |
| Reactive walls, 900 ms | Casual / 1–10 | 10/10 | 84 s | 0.7 | 14.12 s near x4003 |
| Gust rocks uphill, 600 ms | Casual / 1–10 | 10/10 | 103 s | 0.2 | 47.47 s near x4062 |
| Sky-boulder strategy, 600 ms | Casual / 1–10 | 10/10 | 88 s | 0.7 | 42.55 s near x4067 |
| Proactive momentum, 600 ms | Casual / 1–10 | 10/10 | 42 s | 0.1 | 16.88 s near x3299 |
| Reactive walls, 600 ms | Sprint practice / 1–5 | 5/5 | 70 s | 2.8 | 16.48 s near x3371 |
| Proactive momentum, 600 ms | Sprint practice / 1–5 | 5/5 | 21 s | 0.0 | 0.70 s near x1840 |

Add `600 10`, `900 10`, `--wind`, `--smash`, `--momentum`, or `--mode=sprint` to reproduce the appropriate strategy. The existing bot explicitly supplies seeds 1 onward; its Sprint rows are not Official attempts and do not use the canonical seed automatically. A separate seed-1001 momentum check also won in approximately 21 seconds without deaths.

These are comparisons of canned strategies, not estimated human success rates. The bot has exact aim, and its sky-boulder strategy falls back to gusts. Its stall metric measures time without advancing another 35 px beyond an anchor, excluding prayer ticks; a stall can include being pushed backward and recovering, rather than standing still throughout. A shorter run after deaths can result from changed encounter state, so the 900 ms median does not establish easier play.

Two particularly useful traces:

1. **Wall save becomes obstruction.** In seed 1, a pillar around x3235 leaves Gary around x3198 with effectively zero horizontal velocity across several samples. Similar blockage recurs around x4033 behind a pillar at x4071. The browser shows him safely thanking the player while standing against the wall. This is successful defense with an awkward exit, not simply a missed reaction.
2. **Gust return becomes lost progress.** In seed 1's wind strategy, rocks crowd Gary downhill from roughly x4050 at 66 seconds to x2932 at 86 seconds. He is alive, mostly wandering, but has lost more than a thousand pixels. The strategy eventually succeeds after the rocks clear.

In the traced seed-1 Sprint momentum run, all recorded power casts are gusts. Neither boulder zone spawns a rock: Gary passes each active trigger interval before its first delay expires. This is a legitimate fast skip, but it does not demonstrate power chaining, high-road mastery, or rock interception. The canonical-seed check has the same 21-second outcome.

## Current course, in order

Coordinates are sim pixels; y increases downward. The actual victory threshold is **x5140**, followed by a separate sun interaction. Some README/AGENTS shortcut guidance still describes a summit around x4750; that is now the storm exit, not the finish.

| Section | Current layout | What it does well | Main weakness |
| --- | --- | --- | --- |
| Base camp and meadow, x0–900 | Flat start to x260, crest x540, dip x700, pond lip x900 | Safe place to try wind; readable campsite and incident-board joke; gentle downhill acceleration | The opening hint teaches strength but gives little practical calibration for a useful, safe drag. The dips share very similar shapes later. |
| Pond, x900–1160; recovery beyond | 260 px pond, about 90 px deep, far-bank climb | Water cutaway clearly sells the fish temptation; forgiving drowning window; first rescue has an obvious direction | The default lesson is reactive extraction, and offers little encouragement to compare a controlled early crossing with a late save. |
| Bear approach and plateau, x1380–2300 | Second dip, broad plateau, bear patrol x1870–2200; timber deck x1850–2230 at y2608 | The bear changes the target of the player's action: affect the hazard instead of Gary. Picnic and claw marks make this a real place. | The deck has no authored entry/exit connection or route cue. It is traversable by powers, but looks more like a giant roof than a clear alternate trail. |
| Chasm, x2650–2900 | Third dip/lip, full rope bridge, deep spikes, visible coin | Strong silhouette, obvious stakes, funny lure; bridge supports a calm approach | The taught save repeats the pond's upward-forward gust. Gary's deliberate fall uses temporary bridge phasing, whose physical explanation is weak. |
| First rock tier, active from x3060 | Uphill to x3700; spawn x3540; maximum three rocks | Earth visibly changes an incoming threat, and ricochets are satisfying | A tall wall also blocks Gary; a returning gusted rock remains a physical obstruction. The first tier begins close to the chasm's shrine/landing sequence. |
| Transition and second tier, x3700–4260 | Only a 100 px gentler slope before the next steep rise; second spawn x4220; maximum three rocks; deck x3740–4060 at y2210 | Finite volleys are better than endless spawning; a second tier could distinguish interception from blocking | The supposed breather is still uphill and short. Both tiers largely ask the same question. The upper deck ends before the second source and provides no clearly authored reconnection. |
| Storm Knoll, cloud x4580 | Exposed ridge, singed gear, reaching pose, rod-or-gust answer | Strong capstone concept: a pillar can protect Gary or make his position more dangerous; the cloud has a readable charge state | Rod placement/height is underspecified by “beside Gary.” On phone approach the objective banner hides much of the cloud. Fast gust traversal can avoid the intended decision. |
| Summit approach, x4720–5140 | Clear uphill crest, flag, bunting, marmot, friendly sun | Earned relief and a strong warm-color payoff; free post-win power sandbox | The route needs an unmistakable distinction between storm clearance, race finish, and the later sun boop. Do not add another lethal test here. |

## Playstyle assessment

### Slow and defensive

The core rescue windows and separate hazard introductions work. Pond extraction has room for correction; the bear is safely neutralized once spooked; finite rock counts and shrines prevent a completely unforgiving climb. A 600 ms wall bot winning every seed without deaths is useful evidence that a careful route exists.

The problem is **resolution after success**. A 130 px wall is much taller than Gary's ordinary hop can clear. It stays up for five seconds after rising. Multiple walls create a staircase of temporary roadblocks, without the tutorial teaching how to turn that defense into forward movement. Deflecting a rock uphill can be physically correct and still leave it rolling back into Gary's space. Disabling another fascination does not remove that physical pressure.

Shrines add a valuable risk/reward layer, but they also kneel Gary for 1.8 seconds in Casual. A chasm save can produce a shrine around the beginning of the first rock trigger. A real recovery shelf should let that celebration resolve before a fresh lesson starts. A fast route should not be forced to land or pray to receive permission to continue.

### Momentum and combinations

There is already a real speed advantage: proactive Casual play is much faster than the defensive baseline, and Sprint can be continuous. Preserve that. The game also already supports earth springboards and upward-gust fall catches; Foothills can use those mechanics without issuing advanced equipment.

What is missing is an authored **sequence of decisions**: an approach that suggests a launch, a useful landing, a visible next target, and a recoverable lower route. Two separate timber rectangles do not yet provide that sequence. The fast baseline mostly repeats the same max-strength shallow gust, then answers pond/chasm with a stronger upward-forward rescue and spooks the bear.

Do not solve this by requiring every runner to wait for a rock, forcing power variety, raising all hazards into the air, or making gusts feel worse. A clean gust route should remain valid. Instead, make an earth-to-gust route competitive, easier to read as a deliberate route, and more reliable through the rock section. Skipping an individual hazard is a reward; bypassing both new-power lessons without ever engaging them should not be the only clearly demonstrated high-skill line.

## Are the hazards distinct and fun?

| Hazard | Distinct experience | What to preserve | Recommended change |
| --- | --- | --- | --- |
| Pond | Persistent drag and deliberate drowning; rescue Gary from a medium | See-through water, fish, doggy-paddle versus dive behavior, generous extraction window | Preserve as the first wind rescue. Improve safe landing and give an optional clean-crossing suggestion after basic success. Rock splash is an existing alternate interaction worth preserving, not another mandatory opening lesson. |
| Bear | Directional creature, patrol, hug commitment; scare the hazard | Hug pose, spook/flee/cower response, safe overflight, picnic story | Preserve one bear. Give the overhead route a clear takeoff and return; demonstrate hazard-targeted gusts without declaring traversal alternatives wrong. |
| Chasm | Voluntary jump toward a coin, dangerous vertical space, bridge | Coin sparkle, depth, bridge, marmot practice hop | Give the dive a visible physical opening, and use the bank-to-bank geometry to offer an optional earth-plus-gust crossing. Its required beginner response can remain familiar. |
| Rolling boulders | Moving external danger, lead aiming, physics interactions and ricochets | Finite volleys, smash/Bullseye, meaningful return trajectories, head/torso contact checks | Rebuild the two encounters as different spatial problems: a block-and-pass lesson and an exposed interception lesson, with a safe transition and a connected upper line. |
| Storm | Spatial height competition plus timed charge; modify the environment | Tallest-rod logic, scattering, reaching pose, charged pillar feedback | Make the valid rod region and height readable, provide a reliable standing location, and fix phone framing. Keep as the final hazard. |

The five hazard implementations are not mere reskins. The larger repetition comes from encounter layout and the tutorial prescribing similar answers. Foothills does not need a sixth hazard.

### Tutorial correctness

Earth completes on any `pillar` event while its lesson is active. The boulder lesson completes on any player `boulderLanded`, whether or not it hits a rolling rock. Both can show “Nice save” for an ineffective cast. Those are useful “input worked” signals, but poor evidence of understanding.

Conversely, range-based steps already retire when Gary speeds past, prerequisite bypass exists, alternate loadouts are considered, and Sprint suppresses normal lessons. Preserve those safeguards. Outcome-based guidance must not become a progress gate or punish a valid alternate save.

## Visuals, environment, and polish

The game already looks deliberately dressed. Base camp establishes the HR comedy. The pond's volume, reeds, fish, and waterfall are a strong introductory scene. The bear picnic tells a local story. Claw marks, abandoned camp remains, old shrine, and singed equipment foreshadow hazards. The color shift to a warm summit is effective. Keep the small marmot gags and the clear gameplay plane.

The biggest visual additions should explain play:

- Turn the repeated large timber decks into distinct structures: a picnic lookout over the bear, then a compact quarry/loading trestle associated with the rock sources. Show where Gary can get on and off.
- Give boulder sources a recognizable scar/chute, small non-colliding rumble debris, and a visible catch/runout area. Existing low wooden forms beside the trail do not by themselves explain the rock source or safe space.
- At 844×390, the chasm coin sits beside/partly behind the tutorial card, while the storm cloud is largely behind the permanent objective banner. This is a composition problem, not a request for more particles. Keep hazard telegraphs, Gary, and intended aim points inside the usable viewport.
- The storm against the large golden sun is appealing, but its dark silhouette and charge feedback need space from both the HUD and sun rays. The active desktop rod encounter is substantially clearer than the phone approach.
- The high-road planks are one-way collision platforms by default; the timber braces are background supports. Do not “fix” them as if they were solid overhead roofs. Improve visual route affordance and side-entry/landing behavior instead.

Captured evidence:

| View | Evidence |
| --- | --- |
| [Base camp](sunny-foothills/base-camp.png) | Strong opening identity; room for a practical gust lesson. |
| [Bear overlook](sunny-foothills/bear-overlook.png) | Attractive campsite, but a large isolated deck without an obvious route onto it. |
| [Successful wall save](sunny-foothills/boulder-wall.png) | Gary is protected, but his wall occupies the onward path; second-power instruction is already visible. |
| [Phone chasm](sunny-foothills/chasm-phone.png) | Coin competes with the tutorial panel; spike floor reaches the bottom of the screen. |
| [Phone storm](sunny-foothills/storm-phone.png) | Cloud is substantially covered by the objective banner. |
| [Summit](sunny-foothills/summit.png) | Keep the warm payoff, flag, friendly sun, and clear hazard-free finish. |

## Priorities

1. **P0 — Repair the rock lessons and recovery rhythm.** Separate blocking from interception spatially, provide a genuine shelf after the chasm and between tiers, and prove a satisfying onward action after each successful defense.
2. **P0 — Make instructional feedback truthful and hazards visible on phone.** Separate cast acknowledgement from rescue success; fix cloud/coin/HUD composition.
3. **P1 — Connect the upper routes and author one starter-kit combination.** Give earth springboard → gust → landing a clear purpose, while keeping lower saves and pure-gust traversal valid.
4. **P1 — Explain the chasm dive physically and make the storm a legible height puzzle.** These are clarity improvements to existing hazards, not additional hazard introductions.
5. **P2 — Reconcile finish/splits/docs and dress the rebuilt encounters.** Recalibrate records only after routes are stable; prioritize source/runout storytelling over prop density.

## Validation and limits

The current working tree passes `npm run typecheck`, `npm test` (593 passing), and `npm run build`. Existing fairness and architecture checks pass. Those checks establish correctness of the existing rules, not that waiting behind walls is enjoyable or that a handcrafted upper route is useful.

The development server also logged a failed fetch for the `climb` soundtrack during browser work. This was not isolated to a specific capture or reproduced as a listening failure, so treat it as an untriaged asset-loading observation rather than a confirmed production audio defect. Check it during the implementation's runtime polish pass.

The implementation spec sets measurable route and readability checks and identifies tuning experiments. Fresh-player observation is still needed for drag calibration, recognition of the bridge dive, learning transfer from the first rock tier to the second, and enjoyment of the slow route. No recommendation here assumes that a bot completion proves fun.

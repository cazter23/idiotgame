# Sunny Foothills — implementation specification

Status: proposed design for a separate implementation agent. Audit baseline: [Sunny Foothills audit](sunny-foothills-audit.md), 2026-12-26. No changes in this document have been implemented.

## Brief and design contract

Make Sunny Foothills a deliberately connected introductory mountain with two satisfying ways through it:

- **Defensive:** read a temptation, intervene with a well-placed power, get a short recovery window, then move forward. Success must not routinely become a long collision blockage or a downhill replay of the preceding section.
- **Momentum:** choose an early intervention or an upper line, carry speed into the next useful surface, and combine a starter-kit earth launch with a gust when advantageous. Timing and route choice should earn the gain.

Retain the five existing hazard families and default gust/earth/boulder kit. Keep the pond → bear → chasm → rocks → storm teaching order, earned shrines, cartoon tone, fixed gameplay plane, and hazard-free summit celebration. Every level remains completable without taking a high road. Every Foothills route must work in Casual; Sprint can reward it further through its existing systems.

Pure gust traversal remains valid. No waiting for a scripted spawn, mandatory use of all powers, or invisible anti-skip gate. Expert equipment can remain available according to existing progression; it is not necessary for this level's authored advanced route.

The coordinate plan below is the first implementation target, **not a claim of physics validation**. Keep the footprint near x0–5140 and tune launch/landing heights through measured trajectories. If a proposed position fails, adjust local geometry to meet the behavior contract and record the final values. Do not change global power strength, injury thresholds, Faith economy, or movement to make one Foothills route work.

## Work packages and order

| Package | Priority | Deliverable |
| --- | --- | --- |
| SF-01 | P0 | Two distinct rock lessons, actual recovery shelves, and a clean defensive exit. |
| SF-02 | P0 | Outcome-aware teaching and phone-safe framing. |
| SF-03 | P1 | Connected bear/lookout and quarry high roads with a useful earth → gust line. |
| SF-04 | P1 | Legible chasm dive and reliable storm rod lesson. |
| SF-05 | P2 | Encounter-specific dressing, split/finish reconciliation, final route measurements. |

Build SF-01 before polishing its scenery. Implement SF-02 alongside the rebuilt encounter events. Complete SF-03/SF-04 before recalibrating time targets. These packages are recommendations for the full Foothills pass; they are independently reviewable, not an instruction to stop after P0.

## SF-01: authored rock encounters and recovery

### Local course plan

| Region | First-pass geometry/placement | Required experience |
| --- | --- | --- |
| Pond recovery | Retain water x900–1160; shape x1200–1360 as a forgiving dry landing | A reasonable extraction lands on trail, permits a shrine, and lets Gary resume without another rescue. |
| Bear plateau | Retain a broad lower trail around x1760–2300 | Spooking the bear remains a straightforward save; lower trail stays readable under the lookout. |
| Chasm exit shelf | Retain chasm x2650–2900; provide about 180–220 px of near-level dry landing around x2940–3160 | Chasm rescue and any resulting prayer resolve before the first new rock lesson. Blend the last bank segment into this shelf; avoid an abrupt lip. |
| Earth lesson | Start first rock trigger around x3200; source around x3610–3650; low defensive placement area around x3330–3380 | One readable incoming rock teaches block/ricochet, followed by a visible way past the defense. |
| Middle shelf | Provide 160–200 px of near-level trail around x3660–3840 | Distinct pause in slope, no new spawn while Gary stands here, space to see the next source and read its hint. |
| Sky-boulder lesson | Start second trigger around x3860; source around x4250–4290; interception space around x4040–4140 | See a rock's path, lead a drop away from Gary, clear it, then continue without a pile-up. |
| Storm approach | End rolling-rock pressure before the cloud's lure area around x4260–4300 | The storm lesson introduces one new decision at a time. Route escaping rocks into a clearly authored capture pocket or make them physically unable to return through the storm teaching stance. |

Ground heights should remain close to the current climb: chasm exit around y2680–2706, middle shelf around y2400, storm approach around y2200. Make the shelves genuinely close to level, roughly within ±3°, with blended approaches. The present x3700–3800 segment is about 11° uphill and only 100 px wide; relabeling it a shelf does not satisfy this requirement.

Use local saddles/rock-catching recesses and finite encounters. They must be simulated geometry or explicitly simulated capture behavior, with corresponding visible terrain. Do not make a decorative pile silently delete live boulders. Do not add a new lethal pit as the tutorial runout.

### First tier: block, then pass

1. Show a recognizable source uphill and a broad placement patch before the incoming trajectory reaches Gary.
2. First-pass tuning: cap this tier at **two** natural rocks rather than three. Keep at least the current multi-second spacing while testing. The second is reinforcement, not a synchronized extra threat during first input instruction.
3. Suggest a modest wall, initially test **50–65 px** high, far enough ahead to be safe and low enough for an ordinary assisted passage. Confirm it actually blocks the full current rock radius/speed range; do not assume the low wall works.
4. Teach the onward action after a successful block: short forward/up gust over the low wall, or an earth launch chosen by the player. If a tall wall is chosen, a short hold is acceptable; make sinking readable and give the player a clear alternative to waiting.
5. Prevent the successful response from seeding a slow rock queue that repeatedly pushes Gary back to the chasm. Let rejected rocks reach a physical capture recess or visibly settle outside his onward line.

If the low-wall experiment cannot both protect Gary and allow a satisfying exit, prefer a compact authored bypass/stepping landing. Do not auto-destroy every raised pillar on contact, make all rocks harmless after a save, or change earth's lifetime globally. A narrowly scoped tutorial encounter option is acceptable only when ordinary geometry cannot deliver the result; explain and test it as an explicit rule.

### Second tier: visible interception

1. Separate its approach from the first tier with the middle shelf. Keep its source and a reasonable aiming area on screen before the player must drop a rock.
2. First-pass tuning: one introductory rock plus at most one spaced reinforcement. Select timing by actual arrival and player decision time, not solely by spawn interval. Preserve at least 1.2 seconds from `?` to possible death, and target about 2.5 seconds of readable approach for the first taught interception at ordinary speed.
3. Put the likely intercept at least roughly 150–200 px ahead of Gary when the hint asks for the cast. Validate that separation against actual falling-rock arrival time and Gary's movement; the baseline sky rock takes about 0.53 seconds to land.
4. Successful midair/rolling-rock destruction should leave a usable passage. Use existing smash/Bullseye behavior and refunds. Keep a missed sky boulder dangerous and clearly marked.
5. A wall or hazard-directed gust is a valid alternate answer. Preserve its feedback. Do not withhold progression or repeat the instruction indefinitely because the player solved it differently.

The two tiers should now differ in spatial reasoning: first “place protection and move past it,” then “aim ahead to remove an approaching object.” Merely changing spawn spacing on two uninterrupted slopes is insufficient.

### Checkpoint rhythm and defenses against repetition

- Make the first shelf long enough that a normal chasm rescue can settle and pray before crossing the rock trigger. Do not freeze the world or force a shrine.
- After a correctly solved first tier, provide natural ground on which an already-earned pending shrine can resolve. Preserve earned-checkpoint logic: early prevention may legitimately earn less peril credit.
- Verify resuming from each plausible shrine. Do not spawn a rock directly onto Gary after a checkpoint, and do not exploit spawn-budget state to skip a lesson after every death accidentally.
- Preserve existing finite budgets across ordinary in-zone movement. Inspect re-entry behavior explicitly: the current spawner restarts its delay when re-entered, but its count is not simply replenished by crossing a boundary.
- Returning deflected rocks can stay dangerous. The authored geometry should make them understandable and manageable, not turn them into 30-second physical traffic.

## SF-02: truthful teaching and usable screen space

### Separate input acknowledgement from encounter success

The generic gust introduction may acknowledge any cast because it teaches the gesture itself. Earth-wall and sky-boulder encounter lessons must distinguish **cast detected**, **effective response**, and **passed by another method**.

- An earth cast in empty space can receive brief neutral acknowledgement, but must not show a rescue celebration. Confirm success from an actual relevant rock/pillar resolution or a valid traversal outcome while Gary survives.
- A sky rock landing on empty ground must not complete the “smash an incoming rock” objective as successful interception. Confirm using an actual god/natural-rock interaction. Existing Bullseye synergy is useful for the midair case; ordinary valid smash cases must also be representable.
- A player who safely clears the region by gust, wall, upper route, or a different equipped kit may retire the step as an alternate completion. Never require returning to the hazard to perform the prescribed action.
- Mark passed/skipped instructions separately from learned success internally if needed. Only give “saved him” feedback after an appropriate surviving result.
- A cast that contributes to a death must not flash a rescue celebration just before the death tip. Keep death/respawn guidance and range retirement working.
- Ensure the earth explanation has its own encounter. Do not immediately replace it with “Drop Boulder” while Gary is still blocked behind his first wall. Transition after resolution or a safe range exit; never gate simulation progress.

Prefer a small reusable extension to tutorial completion conditions and semantic sim events. For interactions that lack evidence today, include the hazard/source IDs and power kind so UI can match the correct encounter without parsing display messages. Avoid hardcoded Foothills coordinate checks in shared tutorial code. The sim must stay independent of tutorial DOM and camera.

### Guidance hierarchy

Primary first-pass hints are short: rescue from water, affect the bear, cross the bridge, block an incoming rock, lead an interception, place a rod. After basic success, an optional one-line cue may suggest using earth to launch and gust to carry. Do not display a second long instruction while an immediate hazard needs attention.

For the storm, use the power name plus current input binding. The existing desktop wording can read “Plant a tall Q pillar,” which treats a key as a material. Prefer a natural power name with a separate key badge.

### Phone and desktop composition

Required inspection sizes: 1280×720 desktop and 844×390 landscape touch. Also spot-check 960×540 and a narrower landscape viewport after the primary sizes pass.

- The storm cloud's actionable body and meaningful charge cues must remain visible on the approach and while reaching. Do not leave them beneath the permanent objective banner as in the baseline phone screenshot.
- The coin lure, Gary's committed dive, and enough of the pit to recognize spikes must be visible during the chasm lesson. Keep the tutorial card and touch buttons out of the essential target region.
- Use actual UI safe bounds when choosing camera framing/telegraph placement. A blanket camera zoom-out that makes Gary and touch targeting tiny does not satisfy readability.
- Once the initial goal has been established, collapse or retire the persistent objective banner if it obstructs a hazard. Preserve critical temporary messages and accessibility. Reposition a tutorial card contextually only where necessary, with stable placement during the player's gesture.
- Avoid full scene shifts as soon as the player starts dragging. Telegraphs and aim targets must not slide unexpectedly under their finger.
- Keep `?fps` from hiding the primary instruction during development capture where practical, but prioritize normal gameplay layout.

Use the existing reticles and gust feedback as foundations. Do not add a permanent prediction HUD. A subtle recommended wall-height/placement preview during the first earth lesson and a clearly located sky-rock marker are enough if playtests confirm understanding.

## SF-03: connected upper routes and starter-power combinations

### Bear picnic lookout

Retain one upper timber structure over the bear, but make it read as a trail lookout rather than an isolated roof.

- Keep the main deck roughly x1850–2230, y2608 as the starting point. Establish a takeoff patch before it, approximately x1720–1810, and a dry reconnection around x2280–2380.
- Use the existing earth springboard to gain height and a forward gust to reach or carry along the deck. Geometry must work with ordinary tuned power ranges; do not grant a special hidden jump boost here.
- Provide enough deck length/exit slope to land, recognize success, and choose the next action. The return joins the chasm approach without throwing Gary directly into the middle of its pit.
- A missed deck should usually return to the lower trail where the bear can still be spooked, subject to normal injury rules. It need not be risk-free. Avoid a narrow collision seam or visual support masquerading as playable terrain.
- Use a small route cue or connected ramp/edge silhouette. Keep braces in the established background lane and preserve one-way platform behavior unless a specific grounded structure requires solid collision.

The lower route's reward is reliable safety with one hazard-directed action. The upper route's reward is avoiding the bear's deliberate hug hesitation and arriving at a useful next launch position. No separate score multiplier is required.

### Quarry/loading trestle

Replace the isolated x3740–4060 upper deck with a connected bypass that has a meaningful endpoint. Use the middle shelf as an optional staging area.

- First-pass upper span: approximately x3790–4200, above the second tier, with a landing/reconnection around x4260–4340 before the storm stance. Adjust height so its underside stays clear of Gary and natural rocks on the lower trail.
- Provide a visible earth launch point at the shelf, a reachable first landing, then a gust carry or controlled catch to the far trail. Avoid ending the deck immediately before the incoming source with nowhere useful to land.
- Confirm that natural rocks and a missed player sky rock hit the same surfaces their graphics depict. An upper platform can change falling-rock interception; do not assume an aim marker on terrain shows the first collision surface correctly. Update previews if needed.
- Failure should return Gary to the lower interception encounter where recovery remains possible. Avoid a vertical pocket trapping him under the deck.
- Preserve a direct gust line and the lower rock solutions. The upper line should provide competitive speed, reliable separation from rocks, or a more forgiving trajectory at comparable cost. Record which advantage it actually provides.

### Required route demonstrations

Demonstrate all of these with normal Faith, normal damage, and no teleports after run start:

1. Lower defensive route: water extraction, bear spook, chasm rescue, block-and-pass, interception or another valid second-tier answer, storm rod.
2. Wind-focused traversal: early crossings and sensible hazard gusts. It may be slower or riskier in some sections but must remain viable.
3. A deliberate **earth springboard → forward/up gust → useful landing** on at least one high road, followed by continued progress into the next encounter. A launch that lands back at its starting point does not count.
4. A complete momentum climb that uses the authored combination and has a concrete advantage over the same player's otherwise similar no-combination line through that section. It does not have to beat every possible optimized gust route globally.
5. One recoverable missed upper-route attempt, plus a successful late upward-gust fall catch where the existing Feather Landing thresholds permit it.

Keep the 21-second gust baseline as a reference, not a required new medal or speed cap. This pass should create interesting choices, not guarantee earth/boulder usage wins every race.

## SF-04: hazard clarity at the bridge and storm

### Bridge dive

Preserve the coin and rope bridge. The required beginner rescue can remain an upward-forward gust; familiarity at a higher-stakes crossing is appropriate. Improve its physical explanation.

Recommended implementation: a small center board panel gives way or visibly opens when Gary commits to the coin dive. Introduce this as an opt-in level definition for Foothills while later mountains await their own audits.

- Sim owns panel state and timing. Split bridge collision into permanent sides and a narrow central panel, initially test 48–64 px wide. When the dive commits, open only that section; do not let Gary ghost through every plank across the entire span.
- Render the panel motion from sim state. Keep its first motion synchronized with the committed jump/dive cue so the danger reads as deliberate Gary behavior, not a random collapsing bridge.
- The panel provides the same or a longer rescue window than the current phasing behavior. Do not shorten `?` → possible death below 1.2 seconds, including high-speed approaches and respawns.
- Close/reset it coherently on encounter reset and when the state requires it. Keep old body ownership, terrain contacts, and ragdoll interactions correct when replacing a single bridge body with multiple pieces.
- If Gary is already airborne across the bridge, do not force a dive or erase momentum solely to exhibit the panel animation.
- The action belongs to the existing chasm hazard, not a sixth new hazard/tutorial chapter. Keep other chasms unchanged until their level design is considered.

If this localized collision change proves disproportionately fragile, an explicit Gary-caused center-panel visual synchronized to the existing commitment can be an interim clarity pass, but report the remaining collision mismatch. Do not claim a fully physical solution while retaining whole-span phasing.

### Storm Knoll

- Retain cloud around x4580 and the clear exit toward x4720. Shape a reliable near-level lower stance beneath/just before it.
- Author one obvious rod placement patch approximately 55–85 px to the right of the stance, within the actual cloud strike range. Do not put it where the player must raise Gary himself into the tallest position.
- Recommend enough height to exceed Gary's raised hands; start testing around 120–150 px above local ground. Determine the exact preview height from the same sim rules used for target selection, especially on slopes or while Gary is on a platform.
- Use a temporary, subtle target/height preview while learning. Show the redirected bolt, pillar charge, and Gary's safe response clearly. The result should explain why it worked without requiring the player to read a log.
- Gusting the cloud remains equally valid. Early running/flying across can avoid the full charge if the trajectory is sound. Do not make the cloud chase runners or zap them outside its established rules.
- Keep residual rock traffic out of this first rod lesson. Do not move the bear here to manufacture a Lightning Rod combo; that belongs to the next mountain's stronger interaction focus.
- After success, preserve the hazard-free summit approach and free power celebration.

## SF-05: environment, finish, records, and documentation

### Environmental pass

Retain current pond reeds/lilypads/fish, waterfall, clawed picnic, old shrine, marmot gags, incident board, singed gear, flag, bunting, and warm summit treatment. Reposition only to support revised geometry and sightlines.

Add encounter-specific structure rather than uniform decoration:

- A clear picnic lookout entrance/exit and a restrained visual cue toward its takeoff.
- Distinct natural source scars for each rock tier; source rumble/debris must be non-lethal and not resemble an untelegraphed third rock.
- A visibly different capture/runout pocket explaining where rejected rocks go.
- A small quarry/loading identity for the second trestle, using existing materials and props where possible.
- Sparse weather damage around the storm stance/rod patch. Keep charged pillar effects readable against the sun.

No foreground props may conceal Gary, a rock's contact edge, the bridge opening, or the intended casting area. Avoid adding a full new art pipeline or downloaded assets to solve these layout issues. Any added assets still require permissive licensing and normal project credits.

Reproduce and triage the audit's development-server `climb` soundtrack fetch warning using the existing local assets and loading paths. Verify the expected soundtrack and hazard cues actually play; record an environment-only failure separately from a shipped asset-path/loading defect. Do not replace or generate music as part of this layout task.

### Finish and split contract

Keep storm clearance, competitive finish, and post-win sun interaction distinct.

- Victory remains a safe summit arrival near x5140 unless the geometry work justifies a documented move. Preserve existing win conditions and post-win protections.
- Place a visible finish cue at the actual winning location. The current flag is approached before the actual threshold; align the staging so a player is not left wondering whether reaching the flag completed the climb.
- Move the pond split from x1150 to a confirmed safe crossing/landing gate, initially around x1260–1300. Revisit bear and rock split gates to match the rebuilt encounter exits. Keep “Storm Knoll” near the storm exit; a final summit segment is acceptable and should be identifiable.
- Run the canonical Sprint seed **1001** explicitly, including Official one-life behavior. Existing bot Sprint mode uses practice unless modifiers are separately supplied, and the ordinary seed loop starts at 1.
- Re-measure Bronze/Silver/Gold/Deity targets only after geometry settles. Current targets are 45/36/28/22 seconds; do not blindly preserve or automatically replace them using a single bot time. Record the reference routes, normal-Faith costs, and observed timing spread.
- Follow the project's existing replay/record-version policy. If none covers course changes, identify the compatibility problem and propose a level/course revision before invalidating stored data. Do not silently compare old course ghosts against the new route or erase unrelated career progress.
- Update Foothills coordinate shortcuts in README and AGENTS guidance to the final finish and sections. Avoid editing unrelated mountain guidance.

## Implementation boundaries and likely files

| Area | Files / purpose |
| --- | --- |
| Layout | `src/sim/levels/tutorial.ts`: surfaces, source/trigger placements, finite budgets, platforms, props, tutorial steps and split gates. |
| Authoring options | `src/sim/level.ts`: only the minimal reusable encounter/panel data needed; avoid a large route framework. |
| Hazard behavior | `src/sim/hazards/boulder.ts`, `chasm.ts`, `storm.ts`: semantic interaction evidence, optional bridge panel, targeted clarity/capture support if geometry alone is insufficient. |
| Power preview | `src/render/sky-rock-markers.ts`, pillar/input preview code: first collision surface and valid tutorial placement when needed. |
| Tutorial | `src/ui/tutorial-state.ts`, `tutorial.ts`, relevant CSS: outcome conditions, alternate completion, stable hint priority and screen placement. |
| Rendering | `src/render/world-terrain.ts`, `world-scenery.ts`, affected hazard views, renderer/camera framing: route structures, source/readability details, panel state and HUD-safe composition. |
| Integration | `scripts/bot.ts`: keep baseline canned strategies and add an explicit authored combo-route strategy/seed selection only if needed for reproducible checks. Do not retune bots solely to conceal a broken encounter. |
| Validation | Relevant existing mechanics/tutorial/fairness tests and isolated fixtures from `makeTestLevel()`; campaign integration primarily through bots/browser. |

Keep `src/sim/**` deterministic and free of Three.js/DOM imports. New tunable numbers belong in `src/sim/config.ts` with plain-English documentation and must be read at use time. Keep display text out of interaction matching. Preserve death attribution, restart cleanup, one-way platform support, and no per-frame geometry allocation. Do not commit, push, deploy, or open a PR for this local task unless the human later requests it.

## Acceptance and review evidence

### Functional and fairness checks

- Required commands pass: `npm run typecheck`, `npm test`, `npm run build`.
- Every revised hazard/combination retains at least 1.2 seconds from Gary's `?` to possible death under the existing fairness contract. Check ordinary approaches, faster approaches, and checkpoint starts; do not solve failures by suppressing warnings in tests.
- Isolated mechanics tests cover the actual added behavior: a relevant rock/pillar result, real interception versus empty landing, tutorial alternate completion and death precedence, and bridge panel collision/state/reset if implemented. Use shared fake DOM where required.
- Existing alternate-loadout and skipped-hint tests still pass. Keep dialogue style and player-caused death attribution intact.
- Restart several times and confirm new panel/platform/scenery GPU resources and sim bodies do not accumulate.

### Route and pacing checks

Rerun the baseline 600/900 ms wall, wind, smash, and momentum bot matrix over seeds 1–10. Also run canonical seed 1001 in Sprint with the authored combination strategy, and confirm an Official attempt can finish without debug aids. Report completions, deaths, elapsed times, casts by power, Faith denials, rock spawns, and prolonged progress stalls.

The old bot places 130 px walls and uses fixed action templates. Its results are a regression signal, not the only route that must look good. Preserve its raw measurements alongside a clearly named new route demonstration; never hide old slow results by changing their definitions.

Behavioral gates:

- Recommended defensive solutions should produce onward progress within about **four seconds** of resolution, excluding a deliberate shrine prayer. Longer pauses require an explicit player decision or clearly shown chosen tall-wall wait, not a silent collision trap. Treat four seconds as a design acceptance target to validate, not an already-proven timing constant.
- After a successful wind answer, a returning rock must not repeatedly push Gary through the previous completed encounter. A single readable return is acceptable. The baseline 20-second, 1000-px rollback is a failure to fix.
- At least one full defensive climb finishes with no deaths and no Faith denials using ordinary accurate inputs. Compare the same seeds before/after; do not claim broad human accessibility from that alone.
- First-tier and second-tier introductory rocks are separately readable and solvable. Gary's previous rescue prayer does not consume the new-power teaching window.
- The earth → gust route lands on its intended surface, continues into the next useful section, and offers a measured advantage identified in SF-03. It works in Casual as well as Sprint.
- Fast gusts remain responsive, individual hazards can still be skipped, and no player must wait for a rock to spawn to progress.
- A missed upper route has a demonstrated lower-route recovery. A rock created by the player can still kill Gary when aimed badly; demonstrate that its warning and death cause are clear.

### Browser review

Run `npm run dev`. Inspect a complete lower climb and complete momentum climb, then use final `?at=` bookmarks for edge cases. At desktop and landscape-phone sizes capture:

1. Pond rescue landing and first shrine.
2. Bear lower save and upper takeoff/landing.
3. Chasm commitment with the coin, opening, and spikes readable.
4. First rock blocked and Gary continuing past the defense.
5. Second-tier interception and one failed/recovered upper-route attempt.
6. Storm approach, charging state, successful rod, successful cloud gust.
7. Actual summit finish and sun celebration.

No required target or primary charge cue should be materially covered by UI at these states. Check touch hit regions and gesture stability through actual touch emulation, then request physical-device/human playtesting as a remaining validation step if unavailable. Compare `?fps` draw calls/triangles and geometries across restarts on the same renderer/settings; software Chromium FPS is not a mobile performance guarantee.

### Final handoff from the implementation agent

Provide the final coordinate/encounter map, implemented behavioral changes, before/after bot table, exact reference inputs or reproducible route recordings, screenshots at both primary sizes, command results, and any remaining experiments. State explicitly whether the bridge has localized collision or only an interim visual treatment, and whether record compatibility changed. Leave changes uncommitted for review.

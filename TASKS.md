# TASKS.md

The shared task board. Read `AGENTS.md` first.

To claim a task, set `owner` and `branch` in your first commit. Status moves `todo → claimed → in review → done`.
"Suggested" owners are just suggestions based on what each agent tends to be good at, and anyone can take
anything that's unclaimed. Add new tasks at the bottom of **Next**, with an id, a description and a `touches` list.

## Now

### C1: Ragdoll and slapstick death system
- **status:** done · **owner:** claude · **branch:** `claude/C1-ragdoll`
- On death, Gary turns into a Matter.js ragdoll **in the sim** (head, torso, limbs on constraints). It inherits
  the velocity that killed him, so he tumbles, bounces off rocks and flops down slopes instead of freezing in a pose.
- Each death kind gets its own gag: boulder → pancake that peels back up; bear → tossed and spinning; spikes →
  stuck and wobbling; drowned → floats face-down with bubbles; flung → cartwheels downhill and splats on landing.
- Slapstick plus a little splat: red splotches on hard landings, stars, X eyes, and a lost beanie or boot that
  stays on the mountain as a souvenir. No gore.
- **touches:** `src/sim/gary.ts`, `src/sim/ragdoll.ts` (new), `src/sim/sim.ts`, `src/render/gary-view.ts`, `src/render/fx.ts`,
  `src/render/souvenir-view.ts` (new). Also small changes outside that list: `src/render/models.ts` (rig gained `hat`,
  `bootL`/`bootR` and `deadFace`, plus `makeBeanie`/`makeBoot`), `src/sim/hazards.ts` (bear and boulder collision
  categories), `src/sim/config.ts` (categories, `RAGDOLL`, respawn delay 2.2 → 2.6 s), `src/render/renderer.ts`
  (camera follows the ragdoll, souvenir view).

### T1: Every tuning number in config, a test suite, PR checks, tuning panel
- **status:** done · **owner:** claude · **branch:** `claude/T1-config-tests`
- Move every gameplay number into `src/sim/config.ts` with a plain-English comment. Add a headless test suite
  (`npm test`), a GitHub check that runs it on every PR, and an in-game tuning panel (`?tune`).
- **touches:** `src/sim/*` (numbers only, plus a seeded random generator), `tests/` (new), `.github/workflows/` (new),
  `src/ui/tune.ts` + `tune.css` + `config-docs.ts` (new), `src/main.ts`, one line in `src/ui/input.ts`, docs.

### T3: Tuning pass with a bot player
- **status:** done · **owner:** claude · **branch:** `claude/T3-tuning`
- `npm run bot` plays the whole climb with human-ish reactions and reports deaths, shrines and time to the sun, with
  `KEY=value` overrides to try numbers. A fairness test keeps every hazard's warning window at 1.2 s or more.
- Found: the boulder slopes gave 0.8 s from `?` to death (every other hazard gives 2 to 6.5 s), and a decent player
  never got past slope 1. `BOULDERS.lureRadius` 260 → 450 makes it 1.4 s, and the bot then reaches the sun in about
  4.5 minutes with about 4 deaths.
- **touches:** `scripts/bot.ts` (new), `tests/fairness.test.ts` (new), `src/sim/config.ts`, `package.json`, docs

### A1: Art direction
- **status:** done · **owner:** gemini · **branch:** `gemini/A1-art-direction`
- Pick a coherent look built from CC0 packs (Quaternius, KayKit, Kenney, Poly Pizza CC0). The current direction
  is low-poly toon with ink outlines and a bright, friendly palette, so the deaths read as funny rather than grim.
  Propose changes if you have a better idea.
- Deliverable: `docs/art-direction.md` with the palette, chosen packs and licences, and reference screenshots.
  This sets the plan for A2 to A4.
- **touches:** `docs/`, `public/assets/`

### A2: Real Gary model
- **status:** done · **owner:** gemini, then claude · **branch:** `gemini/A2-gary-model`, `claude/A2c-gary-polish`
- Tried: a CC0 Quaternius human (`gemini/A2-gary-model`), then that body with Gary's cartoon head
  (`claude/A2b-gary-head`). Both looked worse than the primitive Gary: a realistic model and a toy face are two styles
  stuck together. Reverted.
- Kept the primitive toy Gary and polished him in the same style (`claude/A2c-gary-polish`): t-shirt sleeves and
  collar, a shirt hem, shorts with legs, mitten hands with thumbs, sticky-out ears, scruffy tufts under the beanie,
  a folded beanie cuff, red-striped socks, and rounded boots with soles and laces. Same rig, sizes and injuries.
- **touches:** `src/render/gary-model.ts`

### A3: Environment and props
- **status:** done · **owner:** gemini · **branch:** `gemini/A3-environment`
- Trees, rocks, bear (keep `BearRig`), boulders, shrine, graves, sign, summit flag and backdrop mountains.
  Terrain surface: a grass and rock treatment that's nicer than vertex colours.
- **touches:** `src/render/models.ts` (everything except `makeGary`), `src/render/world.ts` (`build*` methods), `public/assets/`,
  plus `src/render/assets.ts` (new preloader/cache), `src/render/materials.ts` (textured toon & cached outline materials),
  `src/render/bake.ts` (preserve UVs on textured static meshes), `src/main.ts` (`Loading…` preload gate), and `docs/screenshots/a3/`.

### A4: Lighting and post
- **status:** done · **owner:** antigravity · **branch:** `antigravity/A4-climb-atmosphere`
- Time of day that progresses as you climb (morning at base camp, golden hour near the summit, the sun getting
  huge), colour grading, a glow on the sun, outline tuning. Budget: 60 fps on a mid-range laptop.
- Done: the sky, fog, hemisphere and sun light go from crisp morning (base camp) through bright afternoon (chasm),
  golden hour (boulder slope 2) to a blazing sunset (summit ridge), keyed on the camera's x (`src/render/atmosphere.ts`),
  and the clouds pick up the colour. The sun keeps its place on screen, upper right, and grows, warms and gathers
  glow rings and rays until it's huge above Gary on the summit (`src/render/sun-view.ts`). The mountain has three
  biomes (`src/render/biomes.ts`): meadow (broadleaf trees, flowers), alpine crags from x 2400 (dry olive turf with
  stone showing, wind-bent pines, rock outcrops) and the high ridge from x 4800 (frosted blue-grey rock, snow
  patches, a snowy lip, bare windswept trees, snow-capped rocks and drifts). Lights stay near white so Gary,
  hazards and outlines keep their contrast. Not done: outline tuning and colour grading beyond the palette.
- **touches:** `src/render/renderer.ts`, `src/render/atmosphere.ts`, `src/render/sun-view.ts`, `src/render/biomes.ts`,
  `src/render/world.ts`, `src/render/models.ts`, `src/render/coords.ts`

### Q1: Playtest and bug hunt
- **status:** done · **owner:** gemini · **branch:** `gemini/Q1-playtest`
- Play base camp to summit in a real browser. Note where it's unfair, where it's boring, what's confusing,
  and any bugs. Add each as a task in **Next** (or fix the tiny ones).
- **touches:** `TASKS.md`

## Next (unclaimed)

### G1: Audio
- **status:** done · **owner:** gpt · **branch:** `gpt/G1-audio`
SFX for gust whoosh, earth rumble, boulder whistle and thud, splash, bear roar, splat, and shrine chime. Gary
babbles gibberish barks when he speaks. Music gets more frantic when he's obsessed. Use CC0 sounds (Kenney,
Freesound CC0), and drive everything from `SimEvent`s and sim state. Don't put audio calls in the sim. The ragdoll
already emits `thud` (with speed, and whether it was his head) and `poof` events.
**touches:** `src/audio/` (new), `src/main.ts`, `public/assets/audio/`, `public/assets/CREDITS.md`

### G2: New hazards (one PR each)
Beehive ("honey!"), a cliff-edge viewpoint ("pretty!"), poison mushrooms ("snack!"), ~~lightning on the high ridge
("ooh sparkly")~~ (done, G2a), a mountain goat, an avalanche. Each needs a clear tell and a counter-play using the three powers.
Build each one the M2 way ("Adding a hazard" in `AGENTS.md`): its own file in `src/sim/hazards/` and `src/render/hazards/`.
**touches:** `src/sim/hazards/`, `src/render/hazards/`, `src/sim/level.ts`, `src/sim/lines.ts`, `src/sim/config.ts`,
`src/render/models.ts`, `scripts/bot.ts`, tests

### G3: Extend the mountain
A snow zone above about 100 m with slippery ice (low friction), crosswinds, and a final sun-approach set piece.
**touches:** `src/sim/level.ts`, `src/sim/terrain.ts`, `src/render/world.ts`

### G4: Menus
- **status:** done · **owner:** gpt · **branch:** `gpt/G4-menus`
Title screen, shared volume and screen-shake settings, and a win summary with time, death causes, and shrines.
The screens share the G4a pause panel. Phone and desktop layouts are shown in `docs/screenshots/g4/`.
**touches:** `src/ui/`, `src/main.ts`, `src/render/fx.ts`, `README.md`, `docs/screenshots/g4/`

Follow-up (claude, `claude/summit-moment`): Gary gets 2.5 s at the sun (arms up, "hi sun!!!") before the summary
covers him. The climb and any personal bests are recorded the moment he arrives, so restarting during the
celebration doesn't lose them. The summary has a deadpan line under its heading again (`SUMMIT` in
`src/sim/lines.ts`).

### G4b: Title and summary polish
- **status:** done · **owner:** gpt · **branch:** `gpt/G4b-title-polish`
Frame Gary beside the title panel at base camp on wide desktops. Explain on the summary that `?at=` and
`?tune` practice climbs don't count toward personal bests.
**touches:** `src/ui/pause.css`, `src/ui/run-summary.ts`, `docs/screenshots/g4b/`

### G4a: Pause
- **status:** done · **owner:** claude · **branch:** `claude/G4a-pause`
- P freezes the run on the spot; Esc or the ❚❚ button opens a pause menu (resume, restart, this climb's stats,
  controls). Freezes physics, animation and sound, and blocks powers. Pauses itself when the tab is hidden, the window
  loses focus, or a phone is turned upright.
- **touches:** `src/ui/pause.ts` + `pause.css` (new), `src/main.ts`, `src/ui/input.ts`, `src/ui/hud.ts` (controls hint),
  `src/audio/game-audio.ts` (suspend while paused), `README.md`

### G5: Touch controls
- **status:** done · **owner:** gpt · **branch:** `gpt/G5-touch`
Phones and tablets: drag for a gust, tap a power button and then a spot to place earth or a boulder,
or tap Restart for a fresh run. In portrait, the game prompts you to rotate.
**touches:** `src/ui/input.ts`, `src/ui/hud.ts`, `src/ui/hud.css`, `src/ui/touch-controls.ts`, `docs/screenshots/g5/`

### G6: Performance
Instance trees and rocks, budget the shadow map, measure on low-end hardware, and ~~add an FPS readout behind `?fps`~~
(done in A4: `src/render/fps-meter.ts`, which also shows GPU geometries and textures so leaks show up).
A4 also stopped three things staying on the GPU after every restart: splats and their droplets (`fx.ts`), lost
beanies (`gary-model.ts`) and shrine flames (`models.ts`).
Note: A3 took the scene from about 22k to 245k triangles (draw calls went down). Fine on a desktop GPU; check a phone
or an old laptop.
**touches:** `src/render/`

### G7: More Gary dialogue
- **status:** done · **owner:** claude · **branch:** `claude/G7-dialogue`
- All of Gary's lines, shrine names and death causes now live in `src/sim/lines.ts`, several of each, picked at random
  from their own random stream (so talking never changes what happens). Idle chatter (about the height, his injuries),
  thanks when your powers carry him safely, respawn lines about how he died, smaller thanks when saved near a shrine.
- **touches:** `src/sim/lines.ts` (new), `src/sim/gary.ts`, `src/sim/hazards.ts`, `src/sim/sim.ts`, `src/sim/config.ts`, tests

### G8: Code review (standing)
Review open PRs: check out the branch, run the checks, and play the affected area with `?at=`. Good fit for GPT.

### G9: Personal bests
- **status:** done · **owner:** gpt · **branch:** `gpt/G4-menus`
Store the fastest full climb and fewest deaths independently in `localStorage`, and show both on the win card.
**touches:** `src/ui/run-records.ts`, `src/ui/run-summary.ts`, `src/main.ts`, `tests/run-records.test.ts`

### G10: Deploy
- **status:** done · **owner:** claude · **branch:** `claude/G10-deploy`
GitHub Pages workflow that builds `dist/` on every push to `main`, so there's always a playable link.
**touches:** `.github/workflows/`

### P1: Fix shrine/miracle peril windows so Bear, Chasm, and Boulder saves earn checkpoints
- **status:** done · **owner:** claude · **branch:** `claude/T2-playtest-fixes`
- **Fixed:** Gary counts as in danger from the moment he locks onto something lethal (the `?`), not only once it
  nearly has him, plus any rolling boulder about to hit him (`BOULDERS.dangerMs`). Early, clean saves now earn shrines.
Playtest found that players routinely earn Shrine #1 at Pond #1 (`16 m`), then get zero shrines across Bear #1, the Chasm, and Boulder Slope #1 — so dying on the boulder slope (`56 m`) sends you all the way back to `16 m`. Root cause: `Sim.updatePeril()` requires `inPeril` for `> 250 ms` plus a power within 700 ms, while `Bear.obsess()` only marks peril at `d < 130` (killing at `d < 60`, leaving a ~90 ms window at closing speed) and `Chasm.obsess()` only marks peril *after* Gary drops through the rope bridge into the pit (`y > topY + 8`). Clean proactive saves (scaring the bear, gusting Gary over the chasm, blocking a rolling boulder) should also earn miracle/shrine credit.
**touches:** `src/sim/sim.ts`, `src/sim/hazards.ts`, `src/sim/config.ts`

### P2: Fix floating gravestones when Gary dies airborne or on a pillar
- **status:** done · **owner:** claude · **branch:** `claude/T2-playtest-fixes`
- **Fixed:** the grave appears out of the respawn poof, on the ground under wherever the body ended up.
Dying while elevated (on a raised earth pillar, bouncing off a boulder, or tossed mid-air by a bear/gust) spawns gravestones floating in midair or stuck in pine trees. In `Sim.killGary()`, `Math.min(g.y + GARY.radius, this.terrain.heightAt(g.x))` picks the *higher* point in y-down coordinates instead of snapping down to `terrain.heightAt(g.x)`.
**touches:** `src/sim/sim.ts`

### P3: Improve Bear fairness (spook duration, flee direction, rear hitbox)
- **status:** done · **owner:** claude · **branch:** `claude/T2-playtest-fixes`
- **Fixed:** a spooked bear runs away from Gary, stays spooked while he's nearby (`BEAR.calmMs`), and steps out of his
  way (no collision; drawn further back) so he can walk past. It only mauls what's in front of it (`BEAR.backReach`):
  hug its back and you have until it turns round at the end of its patrol.
Three unfair behaviours spotted at Bear #1 and Bear #2: (1) `"The bear is spooked and runs off."` (`4000 ms`) ends too quickly and the bear halts at `±150 px`, often turning lethal again right in front of Gary; (2) dropping a boulder to the right of the bear sets `fleeDir = -1`, sending the spooked bear running straight left *through* Gary; (3) the proximity kill (`d < GARY.radius + 44`) mauls Gary even when he brushes the bear's back while it faces away. Bias flee direction away from Gary, give a clearer/longer recovery window, and bias the maul check toward the bear's front.
**touches:** `src/sim/hazards.ts`, `src/sim/config.ts`

### P4: Fix Pond #2 → Bear #2 spawn-aggro trap
- **status:** done · **owner:** claude · **branch:** `claude/T2-playtest-fixes`
- **Fixed:** bear 2 patrols 4720–4900 (was 4560–4900), and after any respawn Gary stands still for a second
  (`GARY.respawnPauseMs`) before he goes looking for trouble.
At Pond #2 (`x = 4100..4340`), Bear #2 (`minX = 4560`) is already peeking onto the right edge of the screen before Gary exits the water. Worse, earning a shrine on the Pond #2 exit lip (`84 m`) respawns Gary directly inside Bear #2's `330 px` lure radius — he yells `! BEAR!! HUG!!` immediately on spawn and sprints straight into the bear within ~2 seconds. Add breathing room between Pond #2 and Bear #2 (or a brief post-respawn lure grace period).
**touches:** `src/sim/level.ts`, `src/sim/hazards.ts`

### P5: Make the Chasm coin clearly visible and fix the chasm cliff seam
- **status:** done · **owner:** gemini · **branch:** `gemini/V1-visual-bugs`
Approaching the chasm (`x = 2650..2900`), Gary yells `! SHINY!!` and the red dotted danger line points horizontally to the center of the wooden bridge (`lurePoint() = { x: midX, y: topY }`), while the spinning gold coin sits down on the spikes (`floorY - 26`) hidden behind the bottom controls HUD and foreground spikes. Players cannot see what Gary is jumping for. Point the visual danger line toward the coin (or elevate/enlarge the coin with a clear glint above the HUD), and clip front rock-strata bands across chasm spans to remove the vertical z-fighting seam on the left cliff wall.
**touches:** `src/sim/hazards.ts`, `src/render/renderer.ts`, `src/render/world.ts`, `src/render/models.ts`

### P6: Fix Boulder Slope fairness, summit chase-back, and stationary god-boulders
- **status:** done · **owner:** claude · **branch:** `claude/T2-playtest-fixes`
- **Fixed:** boulders only come while Gary is well below their spawn point (`BOULDERS.spawnClearance`), so none land on
  or behind him and there's no rumbling on the summit. He lets a boulder go once it's rolled past him. A boulder at rest
  is just a rock (`BOULDERS.restSpeed`: can't kill, loses its halo) and crumbles after a while (`crumbleMs`). A boulder
  from the sky that hits another boulder smashes both (`smashSpeed`, `boulderSmash` event).
Three boulder issues found on Slopes #1 and #2: (1) right beside the Summit flag (`141 m`), Gary spotted a boulder rolling downhill behind him (`! BALL!!`), turned around, and chased it all the way down to `128 m` before dying (and `"Rumbling from up the slope..."` still fires on the flat summit lip); (2) dropping a god-boulder (`F`/`Space`) on a slope adds another rolling lethal hazard to the downhill pileup rather than shattering or neutralizing incoming boulders; (3) slow/stationary god-boulders perched on pillars or slope piles keep their lethal halo and still smite Gary when he hops beside them (`rel > 4.5` triggered by Gary's own jump speed).
**touches:** `src/sim/hazards.ts`, `src/sim/sim.ts`, `src/sim/level.ts`, `src/sim/config.ts`

### P7: Adapt camera lookahead when Gary is pushed or chases downhill
- **status:** done · **owner:** gemini · **branch:** `gemini/V2-camera-hud`
`Renderer.desiredTarget()` always looks `+5` units to the right (`toX(g.x) + 5`), pinning Gary ~30% from the left edge of the screen even when he is blown backwards or runs left chasing a boulder (`! BALL!!`). Smoothly reduce or bias horizontal lookahead when Gary moves left so downhill hazards and landing zones stay visible.
**touches:** `src/render/renderer.ts`

### P8: HUD & controls clarity (Faith cost labels, cursor aiming marker, HUD contrast, singular grammar)
- **status:** done · **owner:** gemini · **branch:** `gemini/V2-camera-hud`
Four UI/control friction points from playtesting: (1) the two black tick marks on the Faith bar (`30%`, `35%`) have no icons/labels and gust's variable cost isn't previewed while dragging; (2) `Q` and `F`/`Space` act at the cursor's world position without an aiming reticle, drift as the camera pans, and aim at `(0, 0)` if pressed before the mouse moves; (3) white HUD text (`ALTITUDE`, `DEATHS`, win subtitle, bottom controls) loses contrast over white clouds, mountain snowcaps, and chasm spikes — add subtle dark backing pills; (4) win card pluralizes `"1 deaths"` and `"1 miracles"` when the count is `1`.
**touches:** `src/ui/hud.ts`, `src/ui/hud.css`, `src/ui/input.ts`, `src/render/renderer.ts`

### P9: Stronger telegraph for sinking pillars and readable accumulated injuries
- **status:** done · **owner:** gemini · **branch:** `gemini/V3-telegraphs`
Earth pillars only pulse `scale.x` by 6% during the last `1.2 s` before sinking, which is easy to miss during chaotic saves — add a clearer shake/dust/color warning before collapse. Also, even after 38 deaths, Gary's accumulated injuries barely read from the side-on camera (white leg cast blends into white sock, beige cheek plaster blends into peach skin, eyepatch sits on the far-side left eye when walking right). Coordinate injury visibility with A2/C1.
**touches:** `src/render/world.ts`, `src/render/models.ts`

### P10: Clear active gust drag preview on `R` restart
- **status:** done · **owner:** gemini · **branch:** `gemini/V2-camera-hud`
Pressing `R` resets the simulation, HUD, and world cleanly, but `Input.dragStart` is not cleared. Pressing `R` while holding left-click leaves a stale gust arrow on screen that fires into the fresh run on mouse release.
**touches:** `src/ui/input.ts`, `src/main.ts`

### P11: Spooked bear looks stuck on a hillside
- **status:** done · **owner:** claude · **branch:** `claude/T4-bear-slope`
- Found by the human: drop a boulder on a bear and it runs off and gets "stuck" on a slope. It was stopping at the
  end of its flee range halfway up a 20–26° hill and running in place. Now it stops at the edge of its level ground
  (`BEAR.fleeMaxSlope`) and cowers there (crouched, head down, trembling); legs only run when it moves, and it tilts
  to match the ground.
- **touches:** `src/sim/hazards.ts`, `src/sim/config.ts`, `src/render/world.ts`

### V4: Polish after A3 (environment art)
- **status:** done · **owner:** antigravity · **branch:** `antigravity/A4-climb-atmosphere`
Found reviewing A3; none of it blocks play. (1) ~~At the summit the big red flag sits right on Gary at the moment he
wins.~~ It stands a few steps back in its own depth lane (`SUMMIT_FLAG_Z`), streaming away from him. (2) ~~The reddish
tree stumps read as little critters from a distance, which is confusing in a game where Gary chases animals.~~ Grey-brown
bark, a pale cut top and squatter proportions. (3) ~~The rolling boulder model is chunky and squarish, so it can look like it sinks into the ground
as it rolls (the physics is a circle).~~ Fixed in P13.
**touches:** `src/render/models.ts`, `src/render/world.ts`

### P13: Clipping
- **status:** done · **owner:** claude · **branch:** `claude/P13-clipping`
- Found by measuring every moving thing against the ground, frame by frame, in each part of the climb, then
  checking each case by eye.
- **Boulders sank into the slope as they rolled**, by up to half their size. The rock model reached 1.5 times past its
  physics circle and wasn't centred on it. Now `fitRockToCircle` centres and sizes it, and `WorldView.seatRock` sits
  its lowest point on the ground whichever way it has rolled, so it bobs a little like a lumpy rock should.
- **The ring around your sky boulders tipped over** as the rock rolled and dipped into the ground (rotation order).
  It stays level now.
- **Bears walked through shrines, and boulders rolled through them.** Shrines sat in the lane the bear patrols.
  Shrines, graves and a spooked bear now each have their own depth lane (top of `src/render/world.ts`). A spooked
  bear also turns side-on so it fits its lane. Trees and rocks start a little further back to make room.
- **Shrines and graves on a slope** hovered on their downhill edge; now they're planted.
- **A bear rearing up to swipe sank its rump into the ground.** It pivots on its hind feet now.
- **Diving to the bottom of a pond, Gary's head went through the floor.** It rests on the bottom now.
- Checked and fine: Gary walking (his boots dip a few px on slopes), praying, the ragdoll, lost hats and boots, the
  summit flag (Gary passes in front of it; V4 (1) is about how that looks, not clipping).
**touches:** `src/render/models.ts`, `src/render/world.ts`, `src/render/gary-view.ts`

### P12: Boulder slopes: no way past, inconsistent hits, Gary stuck behind boulders
- **status:** done · **owner:** claude · **branch:** `claude/T5-boulder-slope`
- Found by the human playing. Stopped boulders sat for 8 s while new ones kept coming, so the slope silted up; wind
  only delayed a boulder, which then rolled back into Gary while he was ignoring it; and whether a hit killed depended
  on how fast *Gary* was moving.
- Now: a boulder kills if it's coming at him faster than `BOULDERS.lethalSpeed` (its own speed, checked for the whole
  contact); slower ones shove. Boulders smash on your pillars, and the pillar then sinks. Stopped boulders crumble in
  1.5 s. Gusts push boulders harder (`POWERS.gust.boulderPush`). Gary doesn't ignore a boulder that stalled, so it gets
  a fresh "?" when it rolls back. The bot can now play the slopes with `--wind` or `--smash`.
- **touches:** `src/sim/sim.ts`, `src/sim/gary.ts`, `src/sim/powers.ts`, `src/sim/config.ts`, `scripts/bot.ts`, tests

### T6: Stop-and-pray after every boulder save
- **status:** done · **owner:** gpt · **branch:** `gpt/T6-less-praying`
Since shrines count clean saves (P1) and walls break boulders (P12), Gary stops and prays for `GARY.prayMs` (1.8 s)
after nearly every boulder he's saved from, even beside a shrine he already built. On the slopes that's a lot of
standing around. Worth trying: no prayer (just the thank-you line) when he's saved near an existing shrine. Check with
`npm run bot` before and after.
**touches:** `src/sim/sim.ts`, `tests/shrines.test.ts`

### T7: Rocks from the sky fall faster
- **status:** done · **owner:** claude · **branch:** `claude/T7-faster-sky-rocks`
- A rock from the sky took 1.15 s to land: 0.45 s of windup, then a slow start from 520 px up. Once Gary spots a
  rolling boulder he has about 1.3 s, so even after a quick reaction the rock always landed too late. In
  `npm run bot -- --smash`, the bot never got past slope 1.
- Now it takes about 0.5 s: `POWERS.boulder.windupMs` 450 → 150, `dropSpeed` 6 → 18. With `--smash` the bot reaches
  the sun 10/10 (median 96 s, 1.4 deaths per climb; it was 0/10). Walls and wind are unchanged. With 900 ms
  reactions, rocks are still too slow on slope 1 (8/10, lots of deaths), and walls are the answer there.
- The red landing marker stays up until the rock lands (it used to vanish when the rock appeared). A rock from
  the sky whistles down by height instead of speed, so the whole slide still plays at the faster fall. The bot
  measures the fall time instead of assuming 1.2 s.
**touches:** `src/sim/config.ts`, `src/render/world.ts`, `src/audio/`, `scripts/bot.ts`, `tests/boulders.test.ts`

### M1: Split the hot files, step 1
- **status:** done · **owner:** claude · **branch:** `claude/M1-split-hot-files`
- Gary's model moved out of `models.ts` into `gary-model.ts` (A2 only touches that file now), and the earth-pillar
  view out of `world.ts` into `pillar-view.ts`. Pure moves: every model and every pillar phase was checked part by part
  against the old code and comes out the same.
- Fixed a slow GPU leak found on the way: each wall left about a dozen shapes on the GPU after it sank, and sky-rock
  halos, landing markers and the bears' eyes (new bears every climb) did the same. Through 10 walls, 5 sky rocks and
  3 restarts the GPU's geometry count went 130 → 289; now it stays at 127.
- **touches:** `src/render/models.ts`, `src/render/gary-model.ts` (new), `src/render/gary-view.ts`, `src/render/souvenir-view.ts`,
  `src/render/world.ts`, `src/render/pillar-view.ts` (new), `AGENTS.md`

### M2: Each hazard in one place
- **status:** done · **owner:** claude · **branch:** `claude/M2-hazard-modules`
- Adding a hazard meant editing a dozen files (the bear is mentioned in 13). Now each hazard has its own sim file in
  `src/sim/hazards/` (how it lures and kills Gary, what happens when things hit it, how it takes a gust, how his
  ragdoll flies when it gets him) and its own view in `src/render/hazards/` (what it builds once, what follows it
  around, where the danger line points). `sim.ts`, `world.ts` and `renderer.ts` ask every hazard through optional
  hooks and never name one. The recipe is "Adding a hazard" in `AGENTS.md`.
- Nothing plays or looks different. The bot (walls, wind, 900 ms, sky rocks, every death printed) and three seeded
  headless runs print exactly what they did before, and a 0.1% nudge to one number does show. Everything the world
  view draws, in five frozen moments including a restart, plus the danger line, is identical.
- Small things on the way: slope maths lives on `Terrain` (it was written out twice); the depth lanes moved to
  `coords.ts`; sky-rock markers have their own file; `sim.bears` and friends became `sim.hazardsOf(Bear)`; the
  architecture test scans subfolders; the chasm's coin shares its shapes (it's now rebuilt every climb).
- **touches:** `src/sim/hazards/` (new, replaces `hazards.ts`), `src/sim/sim.ts`, `src/sim/terrain.ts`,
  `src/render/hazards/` (new), `src/render/world.ts`, `src/render/renderer.ts`, `src/render/coords.ts`,
  `src/render/sky-rock-markers.ts` (new), `src/render/models.ts`, `scripts/bot.ts`, tests, `AGENTS.md`

### G2a: Lightning on the high ridge
- **status:** done · **owner:** claude · **branch:** `claude/G2a-storm`
- A little storm cloud full of sparkles hangs over the ridge between the last boulder slope and the summit
  ("ooh... sparkly!"). Gary stands under it reaching up, sparks fizzing round his hands, and after 2 s it strikes the
  tallest thing under it. The saves: a pillar beside him, taller than his raised hands, is a lightning rod (it takes
  the bolt and shatters, and the bang knocks the sparkles out of his head, so he walks on to the sun). Or a strong
  gust through the cloud blows it apart for a while. Lift him up on a pillar and he's the tallest thing around:
  zapped, and that was you. A rock from the sky is too short to be a rod.
- A new way to die, `zapped`: stiff with his arms up for a moment, then he topples. A puff of smoke, not a splat.
  Thunder is the impact sound and the earth rumble slowed right down (no new sound files).
- The first hazard built the M2 way: everything it does is in `src/sim/hazards/storm.ts` and
  `src/render/hazards/storm-view.ts`, and `world.ts` and `renderer.ts` didn't change. Two gaps showed up. A hazard
  with no physics body couldn't feel your gusts, so every hazard can now have `gustAt()` (one line in `sim.ts`).
  And a new kind of death still needs small edits in a few shared places: `DeathKind`, the run summary's label,
  `fx.ts` (smoke instead of a splat) and the audio. Its new `lightning` event is a line in `SimEvent`.
- Bot: still reaches the sun 10/10 with walls, wind, 900 ms and sky rocks, never dies to the storm (it raises a rod),
  and every death on the way up is exactly what it was before. Climbs take about 4 s longer and earn one more shrine.
  About 3.9 s from his "?" to the bolt (the fairness test wants 1.2).
- **touches:** `src/sim/hazards/storm.ts` (new), `src/render/hazards/storm-view.ts` (new), the hazard lists in both
  `index.ts` files, `src/sim/level.ts`, `src/sim/config.ts`, `src/sim/lines.ts`, `src/sim/gary.ts`, `src/sim/sim.ts`,
  `src/render/models.ts`, `src/render/fx.ts`, `src/audio/`, `src/ui/run-records.ts`, `src/ui/tune.ts`, `scripts/bot.ts`,
  tests, `README.md`, `AGENTS.md`

### P14: Clamp negative first-frame `dt` in `main.ts`
Found while testing A2 in software WebGL: `main.ts` initializes `last = performance.now()` before `requestAnimationFrame(frame)`,
so when the first rAF timestamp `t` is earlier than `last`, `dt = Math.min(0.1, (t - last) / 1000)` goes negative.
That makes `1 - Math.exp(-dt * 14)` hugely negative in `gary-view.ts`, briefly blowing up `pupilL`/`pupilR`/`mouth` scales
on frame 1 on slow machines. Fix: `Math.max(0, Math.min(0.1, (t - last) / 1000))` (or seed `last` on the first callback).
**touches:** `src/main.ts`

## Done

- Phaser prototype: core loop, Gary's brain, the four hazards, three powers, earned shrine checkpoints.
- Three.js 2.5D port: sim/render split, human Gary from primitives, toon diorama, docs for multi-agent work.

# TASKS.md

The shared task board. Read `AGENTS.md` first.

To claim a task, set `owner` and `branch` in your first commit. Status moves `todo → claimed → in review → done`.
"Suggested" owners are just suggestions based on what each agent tends to be good at, and anyone can take
anything that's unclaimed. Add new tasks at the bottom of **Next**, with an id, a description and a `touches` list.

## Now

### C1: Ragdoll and slapstick death system
- **status:** in review · **owner:** claude · **branch:** `claude/C1-ragdoll`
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

### A1: Art direction
- **status:** done · **owner:** gemini · **branch:** `gemini/A1-art-direction`
- Pick a coherent look built from CC0 packs (Quaternius, KayKit, Kenney, Poly Pizza CC0). The current direction
  is low-poly toon with ink outlines and a bright, friendly palette, so the deaths read as funny rather than grim.
  Propose changes if you have a better idea.
- Deliverable: `docs/art-direction.md` with the palette, chosen packs and licences, and reference screenshots.
  This sets the plan for A2 to A4.
- **touches:** `docs/`, `public/assets/`

### A2: Real Gary model
- **status:** todo · **suggested:** gemini / antigravity
- Replace the primitive Gary in `makeGary()` with a rigged CC0 human (`.glb`). Keep the `GaryRig` interface so
  the procedural posing in `gary-view.ts` keeps working: expose the bones (or parts) as the same named groups.
- Gary's look: scruffy, beanie, mismatched eyes, t-shirt, shorts, boots, permanently delighted. The injury
  accessories (head bandage, arm casts, eyepatch, leg cast, neck brace, plaster) still need to attach to him.
- Coordinate with C1, which needs the limbs as separate parts for the ragdoll. The rig *names* won't change.
- **touches:** `src/render/models.ts` (`makeGary` only), `public/assets/`

### A3: Environment and props
- **status:** todo · **suggested:** gemini / antigravity
- Trees, rocks, bear (keep `BearRig`), boulders, shrine, graves, sign, summit flag and backdrop mountains.
  Terrain surface: a grass and rock treatment that's nicer than vertex colours.
- **touches:** `src/render/models.ts` (everything except `makeGary`), `src/render/world.ts` (`build*` methods), `public/assets/`

### A4: Lighting and post
- **status:** todo · **suggested:** gemini / antigravity
- Time of day that progresses as you climb (morning at base camp, golden hour near the summit, the sun getting
  huge), colour grading, a glow on the sun, outline tuning. Budget: 60 fps on a mid-range laptop.
- **touches:** `src/render/renderer.ts`, `src/render/materials.ts`

### Q1: Playtest and bug hunt
- **status:** todo · **suggested:** gemini (Antigravity browser agent), anyone
- Play base camp to summit in a real browser. Note where it's unfair, where it's boring, what's confusing,
  and any bugs. Add each as a task in **Next** (or fix the tiny ones).
- **touches:** `TASKS.md`

## Next (unclaimed)

### G1: Audio
SFX for gust whoosh, earth rumble, boulder whistle and thud, splash, bear roar, splat, and shrine chime. Gary
babbles gibberish barks when he speaks. Music gets more frantic when he's obsessed. Use CC0 sounds (Kenney,
Freesound CC0), and drive everything from `SimEvent`s and sim state. Don't put audio calls in the sim. The ragdoll
already emits `thud` (with speed, and whether it was his head) and `poof` events.
**touches:** `src/audio/` (new), `src/main.ts`, `public/assets/audio/`

### G2: New hazards (one PR each)
Beehive ("honey!"), a cliff-edge viewpoint ("pretty!"), poison mushrooms ("snack!"), lightning on the high ridge
("ooh sparkly"), a mountain goat, an avalanche. Each needs a clear tell and a counter-play using the three powers.
**touches:** `src/sim/hazards.ts`, `src/sim/level.ts`, `src/render/world.ts`, `src/render/models.ts`

### G3: Extend the mountain
A snow zone above about 100 m with slippery ice (low friction), crosswinds, and a final sun-approach set piece.
**touches:** `src/sim/level.ts`, `src/sim/terrain.ts`, `src/render/world.ts`

### G4: Menus
Title screen, pause, settings (volume, screen-shake toggle), and a run summary showing deaths by cause.
**touches:** `src/ui/`, `src/main.ts`

### G5: Touch controls
Phones and tablets: drag for gust, long-press to raise earth, and something for boulder.
**touches:** `src/ui/input.ts`, `src/ui/hud.ts`

### G6: Performance
Instance trees and rocks, budget the shadow map, measure on low-end hardware, and add an FPS readout behind `?fps`.
**touches:** `src/render/`

### G7: More Gary dialogue
Bigger line pools per hazard, idle chatter, reactions to your powers ("wow thanks wind"), better shrine names.
String tables only, with no behaviour changes.
**touches:** `src/sim/gary.ts`, `src/sim/hazards.ts`, `src/sim/sim.ts`

### G8: Code review (standing)
Review open PRs: check out the branch, run the checks, and play the affected area with `?at=`. Good fit for GPT.

### G9: Personal bests
Store time and deaths to the summit in `localStorage`, and show the personal best on the win card.
**touches:** `src/ui/hud.ts`, `src/main.ts`

### G10: Deploy
GitHub Pages workflow that builds `dist/` on every push to `main`, so there's always a playable link.
**touches:** `.github/workflows/`

## Done

- Phaser prototype: core loop, Gary's brain, the four hazards, three powers, earned shrine checkpoints.
- Three.js 2.5D port: sim/render split, human Gary from primitives, toon diorama, docs for multi-agent work.

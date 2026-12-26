# Keep Gary Alive

You are a junior god. Your one mortal, Gary, wants to climb a mountain and touch the sun.
Gary is very, very dumb. Everything on the way up is something Gary wants to hug, catch,
dive into or jump after. Keep him alive.

**Play it: https://cazter23.github.io/idiotgame/** (tuning panel: https://cazter23.github.io/idiotgame/?tune).
It updates by itself a minute or two after anything is merged into `main`.

A frantic, real-time, physics-driven babysitting game with slapstick cartoon deaths. 2.5D: a 3D toon diorama
seen from a fixed side-on camera, played on a 2D plane.

## Play

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), then choose **Start climb**. Enter and Space activate the focused button; **W/A/S/D** (or the arrow keys) move between menu controls, and A/D adjusts sliders, toggles and options.

| Input | Action |
| --- | --- |
| Left-drag | Gust of wind. Drag length = strength. Overdo it and you'll fling him to his death. |
| Right-click / Q | Raise a pillar of earth up to the cursor. Rumbles for a moment first. |
| F / Space | Drop a boulder from the heavens at the cursor. Gary will probably try to catch it. |
| R | Restart from the bottom. |
| P | Pause on the spot (P again to resume). |
| Esc / ❚❚ button | Pause menu: resume, restart, your stats for this climb, controls, and Settings. |

On a phone or tablet: drag for a gust, tap **Raise earth** or **Drop boulder** and then a spot, tap **Restart** for a fresh climb, and tap ❚❚ to pause. The game
also pauses itself when you switch tabs, click away, or turn your phone upright.

All powers cost **Faith** (the yellow bar), which regenerates. Use **Settings** from the title or pause menu to
adjust audio mix, graphics quality, screen shake, PB Ghost, and keybinds. **M** toggles mute on a keyboard. The browser remembers your settings, per-mountain personal bests, Sunset Sprint medals, splits, and PB ghosts. At the summit, expand **Badges, records & incident log** (or **Sprint details & incident log**) for the full breakdown and choose **Next mountain**, **Climb again**, or **Title screen**.

Dev shortcuts skip the title screen:
- `?level=<id>` (`tutorial`, `mt-blunder`, `mt-wipeout`, `mt-sizzle`, `mt-mirage`) jumps straight to a mountain (`?mode=sprint` launches Sunset Sprint).
- `?at=<x>` starts Gary at that x position (on Sunny Foothills: pond ≈ 900, bear ≈ 1800, chasm ≈ 2500, boulder tier 1 ≈ 3160, middle shelf ≈ 3740, storm ≈ 4580, summit = 5140; on Mt. Blunder: summit ≈ 10760).
- `?tune` opens the live tuning panel (every gameplay number as a slider, with "Copy changes" to hand them to an agent).
- `?debug` (or `` ` `` / `F2` in dev) opens the **Sky Console** developer suite (bookmarks, teleport, time scale, invincible/infinite Faith, physics overlay).
- `?fps` shows live frame rate, draw calls, triangles, and GPU geometry/texture counts.

## How it works (design)

- **Readable idiocy with momentum.** Gary never dies at random. When he spots something, he shows `?`,
  then `! BEAR!! HUG!!`, and a dotted line shows what he's going for — while keeping momentum through most
  encounters instead of stopping dead at every glance. You always get >= 1.2 s to react.
- **Obsession and boredom.** Once obsessed, Gary goes for it. If you keep him from reaching it for
  ~4 seconds (wall him off, stand him on a pillar), he gets bored and moves on, and ignores it for a while.
  A big gust scrambles his brain and resets the obsession. He only looks forward, so throwing him
  *past* a hazard is a full save.
- **Your powers can kill him too.** Big gusts, falling boulders, and pillars launching him all count.
  The death screen tells you when it was your fault.
- **Shrines are checkpoints you earn.** If Gary is in real danger, you intervene, and he survives,
  he witnesses a miracle and builds a shrine to whatever he thinks saved him ("a rock that stood up").
  That shrine is where he respawns. Quiet, safe play earns no checkpoints.
- **Cross-power synergies & Feather Landing.** Creative combos refund bonus Faith: **Bullseye** (sky boulder intercepting a rolling boulder), **Lightning Rod** (storm-electrified Earth pillar zapping bears/goats or felling weakened trees), **Bee Sabotage** (diverting hives/swarms onto creatures), **Boulder Ricochet** / **Timber Clear** (knocking hazards into each other), and **Pond Splash Chain** (splashing a pond to startle nearby hazards). Catching a fast-falling Gary with an upward gust triggers a **Feather Landing** that absorbs splat damage.
- **Sunset Sprint (Speedrun Mode).** Race a warming-to-dusk sky on fixed canonical seeds with **Zeal** momentum, in-stride miracles, Tailwind boosts, live split deltas, Gold Splits, 4-tier Medals (Bronze / Silver / Gold / Deity), and a translucent golden **PB Ghost**. Toggle **Practice** for checkpoints or go **Official** (1-life auto-reset) for medals and PBs.
- **Challenges.** Stack optional Heaven HR hazard waivers (**Iron Gary**, **Extra Dumb**, **Clumsy God**) before climbing.

### The mountains

- **Sunny Foothills** *(Case #001 · Tutorial)* — Guided meadow-to-ridge climb introducing gusts, pillars, sky boulders, shrines, ponds, bears, chasms, rolling boulders, and storm clouds.
- **Mt. Blunder** *(Case #002 · 3 Acts)* — An autumn-storm causal sandbox of beehives, bears, redirectable mountain goats, weakened falling trees, timber shelters, local squalls, and lightning-rod chains.
- **Mt. Wipeout** *(Case #003 · Flow Course)* — A high-lodge ski-resort descent into concave ice bowls, growing snowball rides, cracking snow cornices, a world-space avalanche, and angled steam plumes launching to the aurora crown.
- **Mt. Sizzle** *(Case #004 · Volcanic Aerial)* — A jungle-to-volcano aerial playground of bouncy mushrooms, elastic Chomper vines, a surging multi-bay caldera, finite magma mortars, and tall volcanic blowholes built for Halo Tether chains.
- **Mt. Mirage** *(Case #005 · Sands of Overtime)* — A desert-temple precision course of dune tailwinds, dust devils, rotating stone slabs casting dynamic and Chrono-frozen shade over sweeping solar prisms, enlarged sun-dial pendulums, and a climbable diagonal Great Pyramid.

## Code and contributing

The game is split into a pure simulation (`src/sim/`: Matter.js physics and Gary's brain, runs headless in Node),
a Three.js view (`src/render/`) and a DOM overlay (`src/ui/`). See **`AGENTS.md`** for the architecture,
ground rules and dev checks.

Tech: TypeScript, Vite, Three.js (rendering), Matter.js (physics).

```bash
npm test              # the test suite: hazards, powers, shrines, ragdoll, house rules
npm run sim -- 60     # run the mountain headless for 60 s and watch Gary die unattended
```

## Build

```bash
npm run build
```

Outputs a static site in `dist/` that works from any folder (e.g. GitHub Pages).

# Art Direction — *Keep Gary Alive*

This document defines the visual target, color palette, CC0 asset plan, terrain treatment, and altitude-driven lighting plan for **Keep Gary Alive**. It is the blueprint for tasks **A2** (Gary model), **A3** (environment & props), and **A4** (lighting & post).

---

## 1. Target Look: Storybook Slapstick Diorama

**Core direction:** Keep and elevate the current **2.5D low-poly cel-shaded toon diorama** (fixed side-on perspective, cutaway terrain slab, 3-step toon ramp, and crisp inverted-hull ink outlines), upgrading placeholder primitives into cohesive, charming low-poly CC0 art with rich biome and time-of-day progression.

Think of the visual sweet spot between ***A Short Hike***, ***Tunic*** (diorama readability), ***Wobbly Life*** / ***Human: Fall Flat*** (slapstick physical comedy), and classic **Sunday-morning / Looney Tunes** cartoons.

### Why this look fits the comedy

1. **Deaths read as funny, never grim.** Bright daylight colors, rounded low-poly silhouettes, and flat 3-step cel shading frame every boulder pancake, bear maul, and spike-pit faceplant as Wile E. Coyote cartoon physics. Photorealistic textures, dark desaturated palettes, or gritty PBR grime would instantly turn Gary's deaths morbid.
2. **Instant figure–ground readability during frantic saves.** The game gives you ~0.9 s (`GARY.noticeMs`) to read a crisis and react with wind, earth, or boulders. Gary wears a high-contrast primary triad (coral-red beanie, marigold shirt, cobalt shorts) outlined in dark ink, so your eye locks onto him in under 100 ms even mid-air or behind particles.
3. **Chunky, appealing hazards sell Gary's idiocy.** The bear *should* look chunky, round, and vaguely huggable; the pond fish *should* look bright and goofy; the chasm coin *should* sparkle irresistibly. The joke lands harder when you can almost understand why an idiot would dive after it.
4. **"A little splat, not gore."** Because the world is crisp ink-and-cel illustration, red impact splotches, orbiting stars, X-eyes, flying boots/beanies, and piling-up bandages/casts read cleanly as slapstick iconography.

---

## 2. Current Build Audit ("Before")

Captured from `main` at `1280×712` across all five key zones:

| Base Camp (`x = 0`) | Pond (`?at=750`) |
| :---: | :---: |
| ![Base Camp before](art-direction/before-base-camp.png) | ![Pond before](art-direction/before-pond.png) |

| Bear Plateau (`?at=1850`) | Chasm (`?at=2550`) |
| :---: | :---: |
| ![Bear Plateau before](art-direction/before-bear.png) | ![Chasm before](art-direction/before-chasm.png) |

| Summit (`?at=6400`) |
| :---: |
| ![Summit before](art-direction/before-summit.png) |

### What already works well
- **Diorama framing & silhouette:** The cutaway earth cross-section, fixed side-on camera, and dark ink outlines immediately read as a playful 2.5D tabletop mountain.
- **Gary's color coding & telegraphing:** His red beanie + yellow shirt + blue shorts, comic speech bubbles (`! BEAR!! HUG!!`), and arms-up run pose are super legible.
- **Translucent pond cutout:** Seeing the pond cross-section from the side is charming and makes Gary's underwater diving readable.

### Specific visual gaps for A2–A4 to fix
1. **Uniform placeholder primitives:** Every pine tree is the same 3-cone mesh; the bear is a brown ellipsoid with 4 capsules; background mountains are sharp uniform cones with flat horizontal snowlines.
2. **Flat grass & submerged-turf bug:** The hillside top is completely smooth solid green with no tufts, flowers, or variation. Worse, `up = nor.getY(i) > 0.55` paints the **pond floor** and **chasm spike floor** bright meadow-green, and the green front grass lip wraps right around the submerged pond cutout (`before-pond.png`).
3. **Chasm readability & strata tear:** In `before-chasm.png`, the shiny gold coin sits down at the bottom of the pit where the spikes and bottom controls HUD obscure it, while a vertical z-fighting seam appears on the left chasm rock wall.
4. **Pond fish contrast:** The orange fish (`#FF9B42`) turns muddy greyish-tan behind the 55%-opaque blue water (`before-pond.png`).
5. **Gary's beanie shadow artifact:** A dark shadow/hull-clipping patch appears on top of Gary's red beanie in 3/4 view (`before-pond.png`, `before-bear.png`).
6. **Zero altitude/time-of-day progression:** The summit at `142 m` (`before-summit.png`) has the exact same midday blue sky, lowland pine trees, and lighting as Base Camp (`0 m`), and the sun is half-clipped off the top edge of the viewport.
7. **HUD contrast over white clouds & snowcaps:** Top-left `ALTITUDE` / `DEATHS` text and the win card subtitle lose legibility whenever bright white clouds or snowcaps pass behind them.

---

## 3. Target-Look Concept Mockups ("After")

These mockups illustrate the intended jump from primitives to stylized low-poly CC0 art + altitude lighting, while preserving the exact fixed 2.5D diorama camera, cel shading, and ink outlines:

### Mid-Mountain: Bear Plateau (Morning / Midday Light)

| Before (`main`) | After (Target Look — A2 + A3) |
| :---: | :---: |
| ![Bear Plateau before](art-direction/before-bear.png) | ![Bear Plateau target mockup](art-direction/after-bear-mockup.jpg) |

*Key upgrades shown:* varied stylized conifers & alpine spruces, tufted overhanging grass lip, wildflowers & mossy faceted boulders, sculpted warm-earth cutaway strata, expressive scruffy Gary with readable comic pose, chunky storybook bear, and layered atmospheric peaks.

### Climax: Summit & The Sun (Golden Hour — A3 + A4)

| Before (`main`) | After (Target Look — A2 + A3 + A4) |
| :---: | :---: |
| ![Summit before](art-direction/before-summit.png) | ![Summit target mockup](art-direction/after-summit-mockup.jpg) |

*Key upgrades shown:* warm golden-hour sky gradient (indigo → apricot → butter gold), huge fully-framed sun with stylized glow rings and sunbeams, wind-bent high-altitude alpine trees and granite cliff rock, bandaged Gary celebrating at the summit flag beside a glowing cairn shrine, and warm violet-amber distant ridges.

---

## 4. Color Palette

All hex values are chosen to keep high value-contrast between **playable foreground** (saturated, crisp ink outlines) and **background diorama** (softer saturation, atmospheric tint, no dark outlines).

### 4.1 Ink & Cel Shading Ramp
| Role | Hex | Usage |
| --- | --- | --- |
| Primary Ink Outline | `#1D1E30` | Warm deep navy-plum ink (softer and richer than `#000000`) |
| Shadow Tint (Hemisphere ground) | `#5E4D45` | Warm earthy bounce so cel shadows never go muddy grey |
| Toon Ramp Steps | `120 / 195 / 255` | 3-step `NearestFilter` ramp — slightly lifted shadow band (`120` vs current `110`) to keep characters bright and cheerful |

### 4.2 Sky & Atmosphere (Altitude Progression)
| Stop | Altitude | Zenith | Mid Sky | Horizon | Distance Fog | Far Mountains | Snow Cap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1. Crisp Morning** | `0–35 m` | `#56A3EC` | `#99D4FA` | `#E3F5FF` | `#C7E7FC` | `#7FA4C8` | `#F4F9FD` |
| **2. Bright Midday** | `35–85 m` | `#4A98E8` | `#8CCBF7` | `#D9F1FF` | `#BCE2FB` | `#7299C2` | `#F2F7FC` |
| **3. Late Afternoon** | `85–120 m` | `#4E7DC2` | `#D9A78B` | `#FFE0A8` | `#F0C9A4` | `#8C7E9E` | `#FFF1DC` |
| **4. Golden Summit** | `120–145 m` | `#3B5F9C` | `#F39B6D` | `#FFE494` | `#F7C48B` | `#7B698A` | `#FFEBD0` |

- **Clouds:** `#FFFFFF` lit face, `#D7E8F7` shadow in morning/midday → `#FFE7C4` lit, `#D9A58C` shadow at golden hour.
- **The Sun:** Core `#FFE066`, inner corona `#FFF3B0`, outer rays `#FFD166` (additive glow).

### 4.3 Terrain: Grass, Soil & Rock
| Role | Hex | Usage |
| --- | --- | --- |
| Meadow Grass (Lit) | `#6CC44A` | Base camp, meadow, bear plateau |
| Meadow Grass (Accent / Shade) | `#56AA3D` | Checker/patch variation & grass tufts |
| Alpine Grass (High Altitude) | `#7DAA42` | Slightly drier, sunlit olive-green above ~90 m |
| Grass Overhang Lip | `#4A9434` | Crisp front rim along non-cutout grassy slopes |
| Topsoil / Warm Terracotta | `#9E7558` | Upper cutaway band right under the grass |
| Mid Cliff Rock | `#7E6352` | Primary cutaway cliff face |
| Deep Cliff Slate | `#4B3B35` | Lower cutaway depth & deep shadows |
| High-Altitude Granite | `#8A7F78` | Exposed rock faces near boulder slopes & summit |
| Pond Bed / River Mud | `#6D6653` | Submerged pond floor & walls (replaces current green grass) |
| Chasm Pit Rock & Back Wall | `#281E1A` / `#3D2F29` | Deep chasm interior so silver spikes & gold coin pop |

### 4.4 Water, Hazards & God Powers
| Role | Hex | Usage |
| --- | --- | --- |
| Pond Water Volume | `#3498DB` | Translucent (`opacity: 0.52`), bright turquoise-blue |
| Water Surface Foam / Shimmer | `#BCEBFF` | Thin bright rim along waterline + gentle animated ripples |
| Pond Fish (Boosted Coral) | `#FF6E2E` | Vivid tangerine-coral with `#FFE27A` fin accent so it stays bright underwater |
| Chasm Spikes | `#E1E5EC` | Cool light metallic silver with `#1D1E30` ink outline |
| Chasm Shiny Coin | `#FFD43B` | High-emissive gold (`emissive: #8C5A00`) + white sparkle cross |
| Natural Rolling Boulder | `#8E8377` | Faceted warm grey-brown with `#6B6258` crevices & optional moss `#5B9E44` |
| God-Dropped Boulder | `#98A3C7` | Celestial slate-lavender with `#FFD84A` glowing halo ring |
| Raised Earth Pillar | `#8E725C` / `#6CC44A` | Matches terrain cliff + turf cap; windup ghost wireframe `#FFF3A0` |

### 4.5 Characters: Gary & The Bear
| Character | Part | Hex | Notes |
| --- | --- | --- | --- |
| **Gary** | Beanie | `#E6483E` | Signature coral-red focal point |
| **Gary** | Beanie Pom-Pom & Socks | `#FAF8F2` | Warm off-white (reads better than pure `#FFFFFF` under toon lighting) |
| **Gary** | T-Shirt | `#F6B93B` | Warm marigold yellow |
| **Gary** | Shorts | `#3B6FD4` | Saturated cobalt blue |
| **Gary** | Skin | `#FFD3AB` | Warm peach; nose tint `#F7B183` |
| **Gary** | Hair / Stubble | `#5C3B22` | Scruffy peek beneath beanie |
| **Gary** | Hiking Boots | `#6E4526` | Chunky dark leather |
| **Gary** | Bandages & Casts | `#F5EFE2` | Slightly warm gauze; adhesive plaster `#E8BC8E` |
| **Bear** | Main Fur | `#7D4E2D` | Rich warm chestnut |
| **Bear** | Fur Shade / Paws | `#59351E` | Ears interior, claws, paw pads |
| **Bear** | Muzzle & Belly | `#DBB284` | Friendly honey-cream contrast |
| **Bear** | Nose & Pupils | `#1D1E30` | Shared ink color |

### 4.6 Props & Landmarks
| Role | Hex | Usage |
| --- | --- | --- |
| Meadow Pine Foliage | `#4EA852` / `#3F8E59` | Varied warm meadow-green & cool spruce-teal needles |
| Deciduous / Bush Accents | `#78C24E` / `#9AD154` | Lower-altitude meadow bushes & saplings |
| Tree Trunks & Bridge Wood | `#7D4F2A` / `#9E6B3C` | Warm cedar bark & weathered planks |
| Rope & Sign Text | `#DFB984` / `#FFF4DA` | Bridge ropes, warm cream sign lettering |
| Shrine Cairn Stones | `#9B9186` / `#7E756C` | Stacked flat stones |
| Shrine Flame | `#FF9F24` (emissive `#FF6B00`) | Flickering warm beacon |
| Gravestones | `#B0B2BA` | Light cool stone so graves read clearly against green grass |
| Summit Flag | `#E63946` | Crisp crimson pennant matching Gary's beanie |

### 4.7 UI & Gameplay Signifiers
| Role | Hex / RGBA | Usage |
| --- | --- | --- |
| HUD Text & Ink Stroke | `#FFFFFF` / `#1D1E30` | Crisp comic lettering |
| HUD Backing Pill (New) | `rgba(29, 30, 48, 0.42)` | Subtle rounded frosted/dark pill behind top-left stats & bottom controls bar so white text never vanishes over clouds, snowcaps, or spikes |
| Faith Bar Fill | `#FFE57A` → `#FFC93C` | Divine gold gradient |
| Faith Denied Flash | `#FF4D4D` | Clear feedback when out of Faith |
| Speech Bubble | `#FFFDF7` fill / `#1D1E30` border | Warm paper white with bold 3 px comic border |
| Danger Sight Line | `#FF4747` | Thicker/higher-contrast dashed line (or dashed 3D tube/ribbon) |
| Gust Aim Widget | `#8CE6FF` → `#FF4747` | Safe gentle breeze cyan → lethal fling red |
| Death Card Title | `#FF6363` | Bold punchy coral-red (cartoon, not blood-crimson) |
| Win Card Title | `#FFE054` | Radiant summit gold |

---

## 5. Recommended CC0 Asset Packs & Models

> **Licence rule:** Every pack below is **CC0 1.0 Universal (Public Domain)**. Keep `public/assets/` lean (**target < 4 MB total** for fast web loading) by cherry-picking only the specific `.glb` files needed — never commit whole unedited zips. Document every imported file in `public/assets/CREDITS.md`.
>
> **Material pipeline rule:** On `.glb` load, traverse meshes and convert `MeshStandardMaterial` → our shared 3-step `MeshToonMaterial` (preserving `map` and `color`), enable `castShadow`/`receiveShadow`, and attach inverted-hull `outline()` so models from different CC0 packs look 100% unified!

### Summary Table

| Game Asset | Primary Recommendation | Licence | Format | Backup / Alternative |
| --- | --- | --- | --- | --- |
| **Gary** (`makeGary`) | [KayKit — Character Pack: Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) ([GitHub](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0)) | CC0 1.0 | `.gltf` / `.glb` | [Quaternius — Universal Base Characters](https://quaternius.itch.io/universal-base-characters) (CC0) or [Kenney — Mini Characters](https://kenney.nl/assets/mini-characters) (CC0) |
| **Bear** (`makeBear`) | [kernelCAD — Low-Poly Bear](https://kernelcad.com/catalog/characters/bear/) | CC0 1.0 | `.glb` | [Grab3D — Low Poly Bear](https://grab3d.com/models/animals/) (CC0, split limbs in Blender) |
| **Trees, Bushes, Grass, Rocks** | [KayKit — Forest Nature Pack (Free)](https://kaylousberg.itch.io/kaykit-forest) | CC0 1.0 | `.gltf` / `.glb` | [Quaternius — Stylized Nature MegaKit](https://quaternius.itch.io/stylized-nature-megakit) (CC0) & [Kenney — Nature Kit](https://kenney.nl/assets/nature-kit) (CC0) |
| **Boulders** | KayKit Forest Nature Pack (`Rock_*` rounded variants) | CC0 1.0 | `.gltf` / `.glb` | Quaternius Stylized Nature MegaKit (`Rock_Medium_*`) |
| **Shrine (Cairn)** | Stacked flat rocks from KayKit Forest Nature Pack / [KayKit — Resource Bits](https://kaylousberg.itch.io/resource-bits) + procedural flame | CC0 1.0 | `.gltf` / `.glb` | [Kenney — Survival Kit](https://kenney-assets.itch.io/survival-kit) campfire ring + stones (CC0) |
| **Graves** | [Kenney — Graveyard Kit](https://kenney-assets.itch.io/graveyard-kit) (simple rounded stones) | CC0 1.0 | `.gltf` / `.glb` | [KayKit — Halloween Bits](https://poly.pizza/bundle/Halloween-Bits-5J1jHdy21M) (CC0) |
| **Base Camp Props (Tent, Campfire, Sign)** | [Quaternius — Survival Pack (Poly Pizza)](https://poly.pizza/bundle/Survival-Pack-XzvQPP0yWB) & [Kenney — Survival Kit](https://kenney-assets.itch.io/survival-kit) | CC0 1.0 | `.glb` / `.gltf` | [Kenney — Campfire (Poly Pizza)](https://poly.pizza/m/i6UFAevfcu) (CC0) |
| **Pond Fish** | [Quaternius — Salmon (Poly Pizza)](https://poly.pizza/m/2BeZAlQ73h) (recolored `#FF6E2E`) | CC0 1.0 | `.glb` | Procedural toon fish upgrade in `models.ts` |

---

### 5.1 Gary (`makeGary` — Guidance for A2)

**Primary choice: KayKit — Character Pack: Adventurers (`Rig_Medium` base, e.g., Rogue or Ranger body stripped of armor/weapons, or retextured civilian hiker)**
- **Links:** https://kaylousberg.itch.io/kaykit-adventurers · https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
- **Licence:** CC0 1.0 Universal
- **Why it wins:**
  - Chunky, expressive storybook proportions (slightly oversized head and hands, stout torso, sturdy boots) that read brilliantly from our side-on camera at `z = 25` (`FOV = 32`).
  - Uses a single tiny palette atlas (`1024×1024`, downsamplable to `128×128`), making it effortless to recolor clothes to Gary's exact marigold shirt (`#F6B93B`), cobalt shorts (`#3B6FD4`), warm skin (`#FFD3AB`), and brown boots (`#6E4526`).
  - Matches **KayKit Forest Nature Pack** seamlessly — zero style clash between character and world.
  - Clean humanoid bone hierarchy (`hips`, `spine`/`chest`, `head`, `upperarm.l/r`, `lowerarm.l/r`, `thigh.l/r`, `shin.l/r`) and low triangle count (~1.5k–3k tris), so inverted-hull outlines stay smooth and fast.

**Alternative: Quaternius — Universal Base Characters**
- **Links:** https://quaternius.itch.io/universal-base-characters · https://quaternius.com/packs/universalbasecharacters.html
- **Licence:** CC0 1.0 Universal
- Good backup if A2 prefers slightly lankier "Teen" proportions with hair options. Caveat: ~13k tris per character, so test outline-mesh vertex merging (`mergeVertices`) and frame time before committing.

**Mapping onto `GaryRig` (`src/render/models.ts`) & Coordinating with C1 (Ragdoll):**
`src/render/gary-view.ts` drives `GaryRig` procedurally every frame by writing `.rotation` on named groups:
```ts
root, body, hips, torso, head,
shoulderL, shoulderR, elbowL, elbowR,
hipL, hipR, kneeL, kneeR,
pupilL, pupilR, mouth, injuries[]
```
- **Sync return vs. async glTF load:** `makeGary()` is currently synchronous. A2 should either preload `.glb` assets at boot in `main.ts` before constructing `Renderer` (recommended — avoids pop-in and keeps `makeGary()` synchronous!) or return a `GaryRig` whose groups get populated when the promise resolves.
- **Bone axis calibration:** glTF humanoid bones often have non-zero rest rotations/orientations (e.g., arms in T-pose rather than hanging down like `models.ts`'s capsule limbs). Either:
  1. Export Gary from Blender with limbs separated cleanly as rigid low-poly parts parented to zero-rotation pivot `Group`s matching `GaryRig` (easiest for **C1's ragdoll** too, since C1 wants separate limb parts!), **or**
  2. Expose thin pivot wrapper `Group`s / apply rest-pose quaternion offsets when driving the `THREE.Bone`s.
- **Keep Gary's face & beanie signature:** Regardless of the base body `.glb`, attach our **procedural oversized mismatched eyes (`pupilL`, `pupilR`), expressive openable `mouth`, red knit beanie with white pom-pom**, and all **7 progressive `injuries[]`** (head bandage, right arm cast, eyepatch, left leg cast, neck brace, cheek cross-plaster, left arm cast) directly onto the corresponding rig pivots (`head`, `elbowR`, `kneeL`, `shoulderL`).
- **Fix beanie shadow artifact:** Make the beanie a closed mesh (or set `beanie.castShadow = false`) and raise `shadow.normalBias` in A4 so no dark cap patch appears on Gary's forehead.

### 5.2 The Bear (`makeBear` — Guidance for A3)

**Primary choice: kernelCAD — Low-Poly Bear (CC0)**
- **Link:** https://kernelcad.com/catalog/characters/bear/
- **Licence:** CC0 1.0 Universal
- **Why it wins:**
  - Chunky, flat-shaded low-poly silhouette with shoulder hump, round ears, pale muzzle, and thick legs — reads immediately as a warm, huggable cartoon bear.
  - Ships as `.glb` with **explicit node pivots** (neck, ears, tail, hips, knees) so A3 can bind `BearRig` (`root`, `body`, `head`, `legs[4]`, `eyes[2]`) directly without fighting skinned-mesh retargeting.
  - Configurable colors before export, or recolor material in Three.js to `#7D4E2D` / `#DBB284`.

**Backup choice: Grab3D — Low Poly Bear**
- **Link:** https://grab3d.com/models/animals/ (select the *Lightweight / Low Poly Bear* `.glb`)
- **Licence:** CC0 1.0 Universal
- Clean faceted low-poly mesh with small palette texture. If static, separate head + 4 legs into pivot nodes in Blender so `updateBear()`'s leg swing, bounce, and rear-up maul animation work identically.

> **Heads-up for A3:** Quaternius's *Ultimate Animated Animal Pack* (`bull, fox, horse, donkey, wolf, cow, deer, stag, llama, alpaca, husky, shiba inu`) and *Farm Animal Pack* do **not** contain a bear. Don't spend time digging through them for one!

### 5.3 Trees, Rocks, Boulders & Environment Props (Guidance for A3)

**Primary Nature Pack: KayKit — Forest Nature Pack (Free Tier)**
- **Link:** https://kaylousberg.itch.io/kaykit-forest
- **Licence:** CC0 1.0 Universal (`100+` free `.gltf`/`.glb` models, `6.1 MB` total zip)
- **What to cherry-pick (~12–16 models, < 1 MB total):**
  - 3–4 stylized pine/conifer variants (varying height & fullness) for lowland meadow & mid-slope
  - 1–2 sparse / crooked / bare alpine conifers for above `95 m`
  - 2–3 leafy bushes & 2 grass tuft clusters to break up the flat green hillside
  - 3–4 faceted rocks & rounded boulders (used for both scenery decor and `makeBoulder`)
- **Why it wins:** Single shared gradient texture atlas = minimal draw calls (pairs great with `bakeStatic` and future instancing in G6).

**Secondary Nature / Prop Packs (Cherry-pick for variety):**
- **[Quaternius — Stylized Nature MegaKit](https://quaternius.itch.io/stylized-nature-megakit)** (CC0, `.gltf`/`.glb`): Wildflowers, mossy rocks, lily pads/reeds for pond edges.
- **[Kenney — Nature Kit](https://kenney.nl/assets/nature-kit)** (CC0, `.glb`/`.gltf`): Stumps, fallen logs, wooden bridges/fences, camp stones.
- **[Kenney — Graveyard Kit](https://kenney-assets.itch.io/graveyard-kit)** (CC0, `.gltf`/`.glb`): Simple rounded stone headstones for `makeGrave()` (avoid gothic/skull gravestones to keep the lighthearted tone).
- **[Quaternius — Survival Pack (Poly Pizza)](https://poly.pizza/bundle/Survival-Pack-XzvQPP0yWB)** & **[Kenney — Survival Kit](https://kenney-assets.itch.io/survival-kit)** (CC0, `.glb`/`.gltf`): Tent, campfire, backpack, and wooden signpost to make Base Camp (`x = 0`) feel like an actual cheerful expedition launchpad!
- **[KayKit — Resource Bits](https://kaylousberg.itch.io/resource-bits)** (CC0, `.gltf`/`.glb`): Stylized stone stacks and logs useful for Gary's miracle cairn shrines (`makeShrine`).

### 5.4 Terrain & Diorama Polish (Guidance for A3)

1. **Grass & Cliff Surface Treatment:**
   - Replace flat uniform vertex color on the top surface with a subtle procedural canvas texture (soft painterly patches + tiny grass-blade speckles in `#6CC44A` / `#56AA3D`, shifting subtly toward alpine olive `#7DAA42` and granite `#8A7F78` above `90 m`).
   - Add an irregular, scalloped **tufted grass lip** along the front edge (varied vertical notches instead of a flat 0.22-unit rectangle) and scatter small instanced/baked grass tufts & flowers just behind and ahead of the gameplay lane (`z = -1.2` to `-4.5`, plus sparse tufts at `z = +1.4`).
   - Sculpt/vary the cutaway cliff strata slightly (gentle organic wave + faceted bevel feel) so the cross-section reads like hand-painted diorama cardboard/clay rather than ruler-straight stripes.
2. **Fix Pond & Chasm Cutouts:**
   - Do **not** paint submerged pond walls/floors or the chasm spike floor green. Check `x` against `sim.level.ponds` and `sim.level.chasms` when assigning terrain vertex colors so pond beds use `#6D6653` and chasm floors use `#3D2F29`.
   - Break the green front grass lip across pond and chasm spans so no green strip floats underwater or at the bottom of the pit.
   - Fix the chasm wall strata z-fighting seam (`band()` in `world.ts`) by clipping strata bands against chasm `[x1, x2]` spans.
3. **Pond & Chasm Readability Boost:**
   - Add a crisp pale-cyan waterline foam strip (`#BCEBFF`) on top of ponds, plus 2–3 reeds/lily pads on the banks.
   - Make the chasm gold coin larger or slightly higher above the spikes with an animated rotating star-glint sprite so players immediately spot what Gary is yelling `SHINY!!` at.
4. **Distant Backdrop Mountains:**
   - Replace identical 6-sided cones (`makeMountain`) with 2–3 layered silhouette ridge profiles (multi-peak jagged low-poly ranges with irregular snow ridges, no dark outlines) that parallax softly behind the diorama.
5. **Biome Vegetation Progression by Altitude:**
   - **0–40 m (Base Camp → Pond → Bear):** Lush meadow pines, bushes, wildflowers, wooden camp tent & campfire at start.
   - **40–95 m (Chasm → Boulder Slope #1 → Pond/Bear #2):** Denser spruce-teal conifers, larger rocky outcrops, fewer flowers.
   - **95–150 m (Final Climb → Summit):** Treeline thins out into hardy wind-bent pines, alpine granite boulders, pebbles, and stone cairns.

---

## 6. Lighting, Time-of-Day Progression & Post-Processing (Guidance for A4)

Gary's whole motivation is **"climb the mountain to touch the sun."** The lighting should make that climb *feel* like a journey upward into the light — starting in crisp alpine morning and peaking in warm, radiant golden hour.

### 6.1 Altitude-Driven Progression Curve

Drive all environment lighting from a smoothed progress factor:
```ts
const climbT = THREE.MathUtils.clamp(sim.altitude / 142, 0, 1);
```
Lerp smoothly (using a damped display value so respawning or bouncing on a gust doesn't flicker the sky) across the 4 palette stops in **Section 4.2**:

| Parameter | Base Camp (`climbT = 0`) | Mid-Slope (`climbT = 0.4`) | High Ridge (`climbT = 0.75`) | Summit (`climbT = 1.0`) |
| --- | --- | --- | --- | --- |
| **Directional Sun Color** | `#FFF5E0` (crisp warm white) | `#FFF0D1` (bright noon) | `#FFD299` (warm amber) | `#FFB86C` (golden hour) |
| **Directional Intensity** | `2.1` | `2.3` | `2.4` | `2.6` |
| **Sun Light Offset (`x, y, z`)** | `(-14, +22, +18)` | `(-6, +26, +18)` | `(+8, +18, +16)` | `(+16, +11, +14)` — casts dramatic long golden shadows! |
| **Hemisphere Sky / Ground** | `#DFF2FF` / `#6B5A48` (`1.35`) | `#D4EEFF` / `#6E5B48` (`1.40`) | `#FFD9B3` / `#664D4A` (`1.30`) | `#FFC48C` / `#593E47` (`1.25`) |
| **Scene Fog Color** | `#C7E7FC` | `#BCE2FB` | `#F0C9A4` | `#F7C48B` |
| **Fog Near / Far** | `90 / 420` | `85 / 400` | `75 / 360` | `65 / 320` (richer golden haze) |

### 6.2 The Sun: Getting Bigger & Better Framed
- **Framing fix:** In `before-summit.png`, the sun (`y = toY(sun.y) + 8`, `z = -70`) is half-clipped by the top edge of the viewport. Lower its vertical offset slightly (`+3` to `+4` instead of `+8`) or subtly tilt/ease camera look-target slightly upward as `climbT > 0.85` so the entire glowing sun disc sits triumphantly behind the summit flag.
- **Apparent growth:** Scale the sun group from `0.75×` at base camp up to `1.45×` at the summit so Gary genuinely feels like he's getting closer to touching it.
- **Stylized Sun Glow (Zero-cost alternative to heavy bloom):**
  - Core disc (`MeshBasicMaterial`, `#FFE066`)
  - 2–3 layered additive/transparent radial gradient sprites (`#FFF3B0`, `#FFD166`) gently pulsing with `sin(t)`
  - 6–8 slow-rotating flat stylized toon sunbeam rays radiating behind the disc (matches the target summit mockup and stays crisp at 60 fps).

### 6.3 Outlines, Shadows & Color Grading
- **Outline tuning (`src/render/materials.ts`):**
  - Switch outline color from `#1B1D2B` to `#1D1E30` (subtle warm shift) and consider tinting outline slightly warmer (`#2D1F2B`) at `climbT > 0.7` so silhouettes harmonize with golden hour.
  - Tier outline thickness by importance:
    - Gary & Bear: `0.025–0.035` (bold readable hero silhouettes)
    - Interactive props (boulders, pillars, shrines, coin, spikes): `0.025–0.03`
    - Static background trees/rocks: thinner `0.018–0.022` so they never visually compete with Gary
    - Distant mountains, clouds, water: **no outline** (`outline: false`).
- **Shadow acne fix:** Set `sun.shadow.normalBias = 0.04` alongside `bias = -0.0005` (fixes the dark shadow smear on curved toon meshes like Gary's beanie).
- **Color grading & Tone Mapping:**
  - Enable `THREE.ACESFilmicToneMapping` (or `THREE.AgXToneMapping`) with `toneMappingExposure = 1.05` so the golden summit glow feels rich without clipping highlights into neon yellow.
  - Update the dynamic sky gradient via a small custom sky-dome / fullscreen background shader (3-stop vertical gradient uniform updated each frame from `climbT` — faster and smoother than recreating a `CanvasTexture` every frame!).

### 6.4 Performance Budget (60 fps on Mid-Range Laptop)
- **No heavy full-screen multi-pass post-processing required.** A dynamic 3-stop sky shader + additive billboard sun halo + ACES tone mapping achieves 95% of the golden-hour magic at **< 0.3 ms/frame** GPU cost.
- If a subtle bloom pass is experimented with in A4, keep it half-resolution and benchmark on software/integrated GPU; drop it if frame time exceeds `12 ms`.
- Keep shadow map at `2048×2048` (or `1024×1024` with tight frustum `left/right ±22, top/bottom ±14`) and `PCFShadowMap`.
- Keep `bakeStatic()` merging static props by material (already in `world.ts`), which pairs naturally with KayKit's single shared palette atlas.

---

## 7. Implementation Checklist for A2, A3, A4

- **A2 (`src/render/models.ts` `makeGary`, `public/assets/`):**
  - [ ] Preload KayKit Adventurers hiker `.glb` (or Quaternius Teen backup), recolor to Gary's palette, convert to 3-step toon + `#1D1E30` outline.
  - [ ] Map all `GaryRig` pivots (`hips`, `torso`, `head`, `shoulderL/R`, `elbowL/R`, `hipL/R`, `kneeL/R`) and verify limb separation compatibility with C1's ragdoll.
  - [ ] Attach oversized mismatched eyes (`pupilL/R`), expressive `mouth`, red beanie + pom-pom (fixing shadow acne), and all 7 `injuries[]` props.
  - [ ] Log asset provenance in `public/assets/CREDITS.md`.
- **A3 (`src/render/models.ts` non-Gary, `src/render/world.ts`, `public/assets/`):**
  - [ ] Swap in CC0 bear (`BearRig`), KayKit Forest Nature Pack trees/bushes/rocks/boulders, Kenney Graveyard headstones, Survival Pack base-camp props, and cairn shrine.
  - [ ] Add grass surface variation, scalloped grass lip, wildflowers/tufts, and altitude-based vegetation zones (meadow → alpine spruce → bare summit).
  - [ ] Fix submerged pond/chasm floor colors, remove underwater grass lip, fix chasm rock-strata z-fighting, boost fish & coin visibility, and upgrade distant mountain silhouettes.
- **A4 (`src/render/renderer.ts`, `src/render/materials.ts`):**
  - [ ] Implement altitude-driven 4-stop time-of-day sky shader, directional sun color/angle, hemisphere bounce, and distance fog.
  - [ ] Scale and re-frame the summit sun with layered additive glow rings and stylized rotating rays.
  - [ ] Tune toon ramp (`120/195/255`), outline thickness tiers, `shadow.normalBias`, and ACES/AgX tone mapping within the 60 fps budget.

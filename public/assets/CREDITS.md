# Asset Credits

Every 3D model in `public/assets/` is licensed under **CC0 1.0 Universal (Public Domain Dedication)**.

## Quaternius (`public/assets/quaternius/`)

- **Author:** Quaternius (Tomás Laulhé)
- **Licence:** CC0 1.0 Universal (Public Domain)
- **Links:**
  - Ultimate Nature Pack: https://quaternius.com/packs/ultimatenature.html
  - Survival Pack: https://quaternius.com/packs/survival.html · https://poly.pizza/bundle/Survival-Pack-XzvQPP0yWB
  - Cute Fish Pack: https://quaternius.com/packs/animatedfish.html
  - Platformer Game Pack: https://quaternius.com/packs/platformergamepack.html
  - Ultimate Modular Men (Characters): https://quaternius.com/packs/ultimatemodularcharacters.html
  - GLB distribution mirror: https://github.com/trebeljahr/quaternius-showcase
- **Files used:**
  - Character: `gary.glb` — articulated rig assembled from Quaternius's `modular_men` (`Adventurer.glb` short-sleeve T-shirt/arms/hands, `Casual.glb` shorts/legs/head/scruffy hair, `Farmer.glb` hiking boots), split along the skeleton joints into rigid zero-rotation limbs (`hips`, `torso`, `head`, `upperArmL/R`, `foreArmL/R`, `thighL/R`, `shinL/R`, `bootL/R`) to drive `GaryRig` and the C1 ragdoll.
  - Trees: `PineTree_1.glb`, `PineTree_2.glb`, `PineTree_3.glb`, `BirchTree_1.glb`, `BirchTree_Dead_1.glb`
  - Foliage & pond props: `Bush_1.glb`, `BushBerries_1.glb`, `Grass.glb`, `Flowers.glb`, `Lilypad.glb`, `TreeStump.glb`
  - Rocks & boulders: `Rock_1.glb`, `Rock_3.glb`, `Rock_Moss_1.glb`, `Rock_Moss_4.glb`
  - Base camp props: `Tent.glb`, `Bonfire_Fire.glb`, `Backpack.glb`
  - Pond fish: `Goldfish.glb`
  - Backdrop clouds: `Cloud_1.glb`, `Cloud_2.glb`

## KayKit (`public/assets/kaykit/`)

- **Author:** Kay Lousberg (KayKit)
- **Licence:** CC0 1.0 Universal (Public Domain)
- **Links:**
  - KayKit Halloween Bits 1.0: https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 · https://kaylousberg.itch.io/halloween-bits
  - KayKit Medieval Hexagon Pack 1.0: https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0 · https://kaylousberg.itch.io/kaykit-medieval-hexagon
- **Files used** (packed from the official `.gltf` + `.bin` + `.png` sources into standalone `.glb` files):
  - `gravestone.glb`, `shrine.glb`, `plaque.glb` (Halloween Bits 1.0)
  - `flag_red.glb` (Medieval Hexagon Pack 1.0)

## Grab3D (`public/assets/grab3d/`)

- **Author:** Grab3D
- **Licence:** CC0 1.0 Universal (Public Domain)
- **Links:**
  - Low Poly Bear: https://grab3d.com/models/animals/low-poly-bear/
  - Source licence file: https://grab3d.com/dl/low-poly-bear/LICENSE.txt
- **Files used:**
  - `bear.glb` — split from Grab3D's `low-poly-bear.glb` into articulated nodes (`torso`, `head`, `legFL`, `legFR`, `legBL`, `legBR`) oriented to `+x` to drive `BearRig`.
- **Origin note (from upstream `LICENSE.txt`):** AI-assisted (base mesh generated via image-to-3D and reduced to low-poly with a palette texture in Blender; dedicated under CC0 1.0 by Grab3D).

## Keep Gary Alive audio (`public/assets/audio/`)

- **Author:** GPT for Keep Gary Alive
- **Licence:** [CC0 1.0 Universal (Public Domain Dedication)](https://creativecommons.org/publicdomain/zero/1.0/)
- **Source:** Original Web Audio synthesis. The WAVs contain the gust, earth, impact, splash, roar, splat,
  thud, bonk, poof, shrine chime, gravel crunch, and five vowel sounds. The score and falling-rock whistle are synthesized
  during play. All sounds and the score are dedicated under CC0. No third-party recordings are used.

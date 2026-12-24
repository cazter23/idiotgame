# Halo Tether Cosmetics & Mt. Sizzle Supply Locker Spec — *Keep Gary Alive*

## Goal & Scope
Bring **Power #5 (`Halo Tether`)** and **Mountain #4 (`Mt. Sizzle`)** up to full cosmetic parity in the Heaven HR Supply Locker before the upcoming UI overhaul:
1. **5 Mix-and-Match `Halo Tether` 3D Skins** (`Classic Halo`, `Jungle Vine Lasso`, `Rodeo Rope Lasso`, `Cyber Laser Chain`, `Rainbow Candy Ribbon`) with live 3D Locker preview, custom beam/sparkle styling, and `Test Tether` stage demo.
2. **2 `Mt. Sizzle`-Themed Procedural Gary Skins** (`Volcano Explorer` & `Lava Luau Gary`) with full parity across 3D rigs, lost-hat souvenirs, loading screen posters, and Locker silhouette cards.
3. **2 `Mt. Sizzle` 3D Shrine Monuments** (`Tiki Torch Shrine` & `Retro Lava Lamp`) with live 3D Locker drop-in preview and in-game shrine parity.
4. **2 New `Mt. Sizzle` / `Halo Tether` Citations** (`Slingshot Ace` & `Thermal Hazard Specialist`) so players earn Gold Stars for mastering the new power and hazards.

### Hard Guardrails
- **Zero CSS layout redesigns:** Do NOT redesign menu/Locker CSS layouts (reserved for the upcoming UI pass). Only reuse the existing Locker tab/sub-pill/card/inspector DOM hooks cleanly (adding `'tether'` as the 5th sub-pill in the existing `.wardrobe-power-subtabs` flex row).
- **Pure `src/sim/**` (`AGENTS.md`):** No `three`, DOM, `localStorage`, or `Math.random()`.
- **No `src/ui/**` imports from `src/render/**`.**
- **GPU hygiene:** Reuse module-level geometries/materials (`geo(...)` / shared constants), guard `.toNonIndexed()` with `g.index ? g.toNonIndexed() : g`, and dispose per-anchor materials cleanly in `TetherView` and `TitleScene`.
- **Save backward compatibility:** Existing `CareerState` saved in `localStorage` without `ownedTetherSkins` / `equippedTetherSkin` MUST parse cleanly and default to `ownedTetherSkins: ['classic']`, `equippedTetherSkin: 'classic'`.

---

## 1. Data & Economy (`src/sim/citations.ts`, `src/ui/career-store.ts`)

### 1A. New Types & Catalogs (`src/sim/citations.ts`)
1. Add `TetherSkinId` and `TetherSkinDef`:
   ```ts
   export type TetherSkinId = 'classic' | 'vine' | 'lasso' | 'plasma' | 'candy';
   export interface TetherSkinDef {
     id: TetherSkinId;
     name: string;
     tagline: string;
     price: number;
     swatch: CosmeticSwatch;
   }
   ```
   Define `TETHER_SKINS: readonly TetherSkinDef[]`:
   - `classic` — **Classic Halo** (`0 ★`): Celestial golden halo ring and elastic beam. Inherits equipped Divine FX theme. (`#ffe066`, `#fff6c2`, `#ffb833`)
   - `vine` — **Jungle Vine Lasso** (`85 ★`): Braided emerald jungle vine with hibiscus blossoms and snappy vine whip. (`#2da85c`, `#ff5e7e`, `#ffd24a`)
   - `lasso` — **Rodeo Rope Lasso** (`100 ★`): Braided hemp cowboy lariat with brass cinch knot and taut trail rope. (`#d8a45c`, `#8f5c2a`, `#ffd44a`)
   - `plasma` — **Cyber Laser Chain** (`125 ★`): Octagonal neon energy emitter firing a crackling cyan-magenta plasma beam. (`#38f2ff`, `#ff3ec8`, `#23263d`)
   - `candy` — **Rainbow Candy Ribbon** (`140 ★`): Glossy peppermint candy halo streaming a pastel carnival ribbon and sprinkles. (`#ff6ba8`, `#ffe052`, `#6ee8ff`)

2. Extend `GarySkinId` with `'explorer' | 'tiki'` (14 total skins in `GARY_SKINS`):
   - `explorer` — **Volcano Explorer** (`95 ★`, `unlockSource: 'stars'`): *"Pith helmet rated for mild lava and severe overconfidence."*
   - `tiki` — **Lava Luau Gary** (`115 ★`, `unlockSource: 'stars'`): *"Tiki headband, hibiscus shirt, zero fear of active calderas."*

3. Extend `ShrineMonumentId` with `'tikiAltar' | 'magmaLamp'` (8 total shrines in `SHRINE_MONUMENTS`):
   - `tikiAltar` — **Tiki Torch Shrine** (`90 ★`): *"Carved basalt tiki totem crowned with a crackling jungle fire bowl."* (`#4e434a`, `#ff8229`, `#2ea85e`)
   - `magmaLamp` — **Retro Lava Lamp** (`125 ★`): *"Groovy 1970s molten wax monument. OSHA has questions."* (`#ff6224`, `#ffd24a`, `#c8d2de`)

4. Extend `CitationId` with 2 new bounties (24 total in `CITATIONS`, 23 paid/progress cards):
   - `slingshot-ace` — **Airborne HR Policy** (`pillar: 'combo'`, `targetCount: 10`, `rewardStars: 55`): *"Land 10 Slingshot or Trapeze synergies with Halo Tether."*
   - `thermal-specialist` — **Thermal Hazard Specialist** (`pillar: 'combo'`, `targetCount: 6`, `rewardStars: 65`): *"Trigger 6 Meteor Catch or Jawbreaker synergies on volcanic climbs."*
   - Wire both into `CareerCounters` (`tetherSynergies`, `volcanicSynergies`) and `applySimEventsToCareer()` in `src/sim/citations.ts` when `e.type === 'synergy'` matches `'slingshot' | 'trapeze'` or `'meteorCatch' | 'jawbreaker'`.

5. Add `ownedTetherSkins: TetherSkinId[]` and `equippedTetherSkin: TetherSkinId` to `CareerState`, `DEFAULT_CAREER`, `parseCareerState()`, `isTetherSkinUnlocked()`, `buyTetherSkin()`, and `equipTetherSkin()` (exact parity with `NimbusSkinId`).

6. Update `src/ui/career-store.ts`:
   - Expose `equippedTetherSkin`, `buyTetherSkin(id)`, `equipTetherSkin(id)`, and `isTetherSkinOwned(id)` (mirroring `NimbusSkinId`).

---

## 2. 3D Cosmetics & Models (`src/render/`)

### 2A. Halo Tether 3D Cosmetics (`src/render/models/power-cosmetics.ts`, `src/render/tether-view.ts`, `src/render/fx.ts`)
1. In `src/render/models/power-cosmetics.ts`:
   - Add `TETHER_SKIN_FX: Record<TetherSkinId, SkinFxPalette>` and `TETHER_SKIN_SPARKLES: Record<TetherSkinId, readonly number[]>`.
   - Add `TETHER_SKIN_BEAM: Record<TetherSkinId, { beam: number; core: number; hot: number; ripple: number; knot: number; spark: number }>` so each skin has a distinctive beam, tension-hot shift, knot, and latch ripple palette (`classic` defers to equipped `PowerFxId`).
   - Add `makeTetherAnchorModel(skinId: TetherSkinId, powerFxId: PowerFxId): { root: THREE.Group; spinParts: THREE.Object3D[]; auraMesh?: THREE.Mesh }` reusing module-level shared geometries:
     - **`classic`**: Existing spinning golden halo torus + glowing inner aura disc (tinted by `powerFxId`).
     - **`vine`**: Twisted emerald vine torus (`#2da85c`) studded with 4 tilted leaf wedges (`#38bf6a`) and 2 bright coral-pink hibiscus blossoms (`#ff5e7e` + `#ffd24a` centers).
     - **`lasso`**: Warm braided rope ring (`#d8a45c`) with stacked rope wraps and a chunky brass cinch knot + short trailing rope tail.
     - **`plasma`**: Sleek dark-metallic octagonal emitter ring (`#23263d`) with 4 glowing cyan/magenta emitter pylons (`#38f2ff` / `#ff3ec8`) and a translucent cyan plasma core disc.
     - **`candy`**: Glossy alternating pink/white/mint peppermint torus segments (`#ff6ba8`, `#fffbf4`, `#6ee8ff`) with tiny floating candy star sprinkles.
2. In `src/render/tether-view.ts`:
   - Add `setTetherSkin(id: TetherSkinId)` (rebuilding active anchors cleanly if swapped live).
   - Build each anchor's visual head via `makeTetherAnchorModel(this.tetherSkinId, this.powerFxId)` while keeping all existing tension glow, high-stretch elastic vibration, orbiting sparkles, and expanding anchor/target latch ripple rings working identically across all 5 skins!
   - When `this.tetherSkinId !== 'classic'`, tint the beam, core, knot, orbiting sparks, and ripples using `TETHER_SKIN_BEAM[this.tetherSkinId]`.
   - Ensure `disposeAnchor()` disposes any per-anchor materials without disposing shared module-level geometries or cached `toon()` materials.
3. In `src/render/fx.ts`:
   - Add `setTetherSkin(id: TetherSkinId)`.
   - On `tetherSpawn`, `tetherLatch`, and peak-tension crackle sparks, use `TETHER_SKIN_FX[this.tetherSkinId]` when non-classic (falling back to `PowerFxId` when `'classic'`).

### 2B. New Gary Skins (`src/render/gary-skins.ts`)
Add `'explorer'` and `'tiki'` to `SKIN_RECIPES` (reusing `geo(...)`, `cloth(...)`, `thin(...)`, and never occluding eyes/brows!):
- **`explorer` (Volcano Explorer):**
  - Palette: khaki-olive field shirt (`#8c9b56`), dark cargo shorts (`#5e5342`), tan leather hiking pack with rolled map/bedroll (`#a87444` / `#efe4c8`), dark muddy trail boots (`#4c3728`).
  - Hat: Chunky domed safari pith helmet (`#e2d2a8`) with dark olive hatband (`#4f5e34`) and a glowing brass front headlamp (`#ffd966` lens, `emissive: 0xffb830`) positioned cleanly *above* the brow line!
  - Extras: Small brass compass badge on chest + tiny dangling explorer canteen on hip.
- **`tiki` (Lava Luau Gary):**
  - Palette: vibrant coral-red hibiscus tropical shirt (`#e8524a` with yellow/mint collar trim), warm sandy shorts (`#d4b483`), dark woven pack (`#6b482f`), volcanic-sand boots (`#5c4333`).
  - Hat: Playful miniature carved wooden tiki mask (`#8c5630` with bright painted teal `#45d6c2` & gold `#ffd24a` markings + 3 upright emerald palm feathers on top) resting high on his forehead like a festival headband so Gary's own eyes and eyebrows stay 100% visible!
  - Extras: Colorful ring of tropical lei blossoms (`#ff6fa1`, `#ffd94a`, `#5ce6a0`) circling his neck collar!

### 2C. New 3D Shrine Monuments (`src/render/models/shrine-monuments.ts`)
Add `'tikiAltar'` and `'magmaLamp'` to `makeShrineMonument()`:
- **`tikiAltar` (Tiki Torch Shrine):**
  - Stacked dark carved basalt tiki column (`#4a4048` / `#5e5058`) with expressive geometric glowing ember eyes (`#ff9c38`, `emissive: 0xd94814`), leafy hibiscus collar around the base, and a stone fire-bowl crowning the top holding the animated `'flame'` mesh + `'lanternMount'` + `'ribbonMount'`.
- **`magmaLamp` (Retro Lava Lamp):**
  - Tapered brushed-chrome base & top cap (`#c8d2de` / `#9aa6b8`) sandwiching a translucent warm-tinted glass cone (`#ff944d`, `transparent: true, opacity: 0.42`, `depthWrite: false`) containing 3 bright glowing molten wax blobs (`#ff5a14` / `#ffd24a`) plus `'lanternMount'` and `'ribbonMount'` (mark the wax blobs as `'spinner'` or gentle bobbing accent if supported so the lamp feels alive!).

### 2D. Wiring (`src/render/world.ts`, `src/render/renderer.ts`, `src/render/title-scene.ts`, `src/main.ts`)
- Forward `setTetherSkin(id: TetherSkinId)` from `main.ts` → `Renderer` → `WorldView` (`tetherView.setTetherSkin(id)`) & `Fx` (`fx.setTetherSkin(id)`).
- In `TitleScene` (`src/render/title-scene.ts`):
  - Add `previewTetherSkin(skinId: TetherSkinId | null, triggerAnim?: boolean)` and `testTetherSkin(skinId: TetherSkinId)` mirroring `previewNimbusSkin` / `testNimbusSkin`: displays the live 3D Tether anchor model floating cleanly above/beside Gary with a shimmering animated beam arcing down toward Gary + orbiting sparkles on `Test Tether`!
  - Ensure `previewShrine()` supports `'tikiAltar'` and `'magmaLamp'`, and `setSkin()` supports `'explorer'` and `'tiki'`.

---

## 3. Minimal UI Data Hooks & SVG Art (`src/ui/`) — Zero CSS Layout Changes
1. **`src/ui/wardrobe-icons.ts`:**
   - Add `renderTetherSkinIcon(id: TetherSkinId, swatch: CosmeticSwatch): string` (5 crisp hand-crafted custom SVGs matching Earth/Boulder/Nimbus icon style).
   - Add hat silhouettes for `'explorer'` (pith helmet + headlamp) and `'tiki'` (carved tiki headband + palm feathers) in `renderSkinHatIcon()`.
   - Add monument icons for `'tikiAltar'` and `'magmaLamp'` in `renderShrineIcon()`.
2. **`src/ui/level-posters.ts`:**
   - Add poster hat overlays for `'explorer'` (safari pith helmet + headlamp) and `'tiki'` (tiki headband + hibiscus flower) so loading posters match Gary's equipped skin cleanly!
3. **`src/ui/wardrobe-view.ts`:**
   - Extend `PowerSkinSubtab` to `'gust' | 'earth' | 'boulder' | 'nimbus' | 'tether'`.
   - Add `'tether'` to `POWER_SUBTAB_ORDER`, `POWER_SUBTAB_LABELS` (`'Tether'`), and test CTA labels (`'Test Tether'`).
   - Add `tetherSkins`, `tetherCards`, `selectedTetherSkinId`, `onPreviewTetherSkin`, buy/equip/revert handling, and Active Kit strip support (exact mirror of `nimbus`).
   - Do **NOT** touch `wardrobe.css` or redesign Locker layout.

---

## 4. Verification & Regression Tests
1. Update existing count assertions cleanly in `tests/citations.test.ts`, `tests/wardrobe-ui.test.ts`, and `tests/posters.test.ts` (`14 skins`, `8 shrines`, `24 citations`, `5 power sub-pills`, `5 tether skins`).
2. Add focused tests in `tests/tether-sizzle-locker.test.ts`:
   - `parseCareerState()` migrates legacy saves cleanly with `ownedTetherSkins: ['classic']` and `equippedTetherSkin: 'classic'`.
   - Buying & equipping each of the 5 Tether skins, 2 new Gary skins, and 2 new Shrine monuments deducts exact Gold Stars and persists cleanly.
   - New Citations (`slingshot-ace`, `thermal-specialist`) track `slingshot`/`trapeze` and `meteorCatch`/`jawbreaker` synergies accurately and pay out once.
   - All 5 `makeTetherAnchorModel()` skins, `TetherView.setTetherSkin()`, `'explorer'` & `'tiki'` `makeGary()` rigs, `'tikiAltar'` & `'magmaLamp'` shrines, and `TitleScene.previewTetherSkin()` build/update/dispose cleanly without errors.
   - `WardrobeView` renders 5 Power sub-pills (`Gust`, `Earth`, `Boulder`, `Nimbus`, `Tether`), previews & reverts Tether skins cleanly on tab switch and Locker close, and renders custom SVGs for all new items.
3. Run full verification:
   - `npm run typecheck`
   - `npm test`
   - `npm run build`

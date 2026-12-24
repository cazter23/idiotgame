# Future Gameplay Ideas

Saved notes for upcoming progression, powers, mountains, and modes.

## Shipped Recently
- **Mountain #3 (`Mt. Wipeout`), Power #4 (`Nimbus Cloud`) & 2-of-3 Spot Loadout Picker:** Glacier-aurora roller-coaster mountain (`CASE #003 · OVERTIME MANDATORY`) with **Growing Snowballs**, **Hot-Spring Geysers**, Aurora Borealis sky shader, glacier travel poster, retro ski-resort vignettes, **Nimbus Cloud** bounce pads (`Alley-Oop`, `Sky Punt`, `Super Boing`, `Static Cushion`, `Cork Pop`), inline 2-of-3 Spot Loadout Picker (`Earth` / `Boulder` / `Nimbus` alongside locked `Gust`), and loadout-tagged Official Sprint PBs.
- **Sunset Sprint (Phases 1 & 2):** Zeal momentum, canonical seeds, Official 1-Life / Practice, 4-tier Medals, Tailwind Boost, Feather Landing, live split deltas & Gold Splits, translucent golden **PB Ghost**, and exact summit/Official-death clock freeze.
- **Skill-Gap Mechanics:** 9 Cross-Power/Hazard Synergies, **Clutch Save** bonus + Hyped! burst, **Devotion Streak** (`×1`→`×3` *Divine Flow* + gilded shrines), and **Ice Surfing** + safe counter-gust/pillar braking.
- **Living World & Environmental Storytelling:** Heaven HR Base Camp incident board, hazard-foreshadowing vignettes, marmot scorecard/cheer/duck chorus, instanced perched scatter birds, foreground parallax framing, distant cable car & valley cabin smoke, pooled run scars, shrine ribbons & dusk lantern glow, and landmark ambient audio pockets.

---

## 1. Gary Skins & Challenges ("Heaven HR Citations & Wardrobe") (Next Up)
- One unified progression & replayability loop spanning all 3 mountains, loadouts, and Sunset Sprint:
- **Heaven HR Citations (Challenges):** Specific one-off feats & optional hazard waivers alongside `Iron Gary`, `Extra Dumb`, and `Clumsy God` (e.g., *Clear Mt. Blunder on Iron Gary*, *Earn any Sprint Gold/Deity*, *Reach Divine Flow ×3*, *Trigger 3 synergies in one climb*, *Complete a climb with Nimbus + Boulder*, *Zero-death Sunny Foothills*).
- **Gary's Wardrobe (Unlockable Skins):** Completing citations unlocks procedural stylized skins built directly on `gary-model.ts` primitives (palette swaps + simple hat/prop swaps — e.g. *Golden Deity Gary*, *High-Vis HR Intern*, *Tin-Foil Storm Hat*, *Sunscreen Tourist*, *Mt. Wipeout Ski-Pro*, *Beehive Keeper*) that carry through gameplay, ragdolls, lost souvenirs, summit photos, and the Title Screen diorama.

## 2. Online Leaderboards & Verified Replays (Post-Site Launch)
- Hold off until the personal site is live and mountain physics/tuning stabilize so boards aren't constantly invalidated by balance tweaks.
- **Server-side replay verification:** Because `src/sim/**` is pure deterministic TypeScript with zero DOM/Three.js dependencies and Official Sunset Sprint uses fixed canonical seeds, clients can submit a tiny input log (`{ levelId, boardVersion, loadout, handle, inputs[] }`, `< 2 KB` JSON) to a lightweight serverless endpoint (e.g. Cloudflare Worker + D1 or Supabase).
- The server re-simulates the run headless in ~20 ms to verify Gary reached the sun in the exact reported time — giving near-bulletproof anti-cheat *and* storing replay data that can later power downloadable top-run Ghosts.
- **Keep UX frictionless:** No accounts/login — arcade handles (3–12 chars or auto-generated Heaven HR callsign like `JR-GOD #409`), rate limiting, profanity filter, and a `boardVersion` key so major physics/level patches start clean seasons.

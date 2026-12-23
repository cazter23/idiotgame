# Future Gameplay Ideas

Saved notes for upcoming mountains, powers, progression, and modes.

## Shipped Recently
- **Sunset Sprint (Phases 1 & 2):** Zeal momentum, canonical seeds, Official 1-Life / Practice, 4-tier Medals, Tailwind Boost, Feather Landing, live split deltas & Gold Splits, translucent golden **PB Ghost**, and exact summit/Official-death clock freeze.
- **Skill-Gap Mechanics:** 5 Cross-Power/Hazard Synergies (Bullseye, Lightning Rod, Bee Sabotage, Boulder Ricochet, Pond Splash Chain), **Clutch Save** bonus + Hyped! burst, **Devotion Streak** (`×1`→`×3` *Divine Flow* + gilded shrines), and **Ice Surfing** + safe counter-gust/pillar braking.
- **Living World & Environmental Storytelling:** Heaven HR Base Camp incident board, hazard-foreshadowing vignettes, marmot scorecard/cheer/duck chorus, instanced perched scatter birds, foreground parallax framing, distant cable car & valley cabin smoke, pooled run scars, shrine ribbons & dusk lantern glow, and landmark ambient audio pockets.

---

## 1. Mountain Power Loadouts + Mountain #3 + Power #4 (Next Up)
- Later mountains introduce **new hazards** alongside **new god powers**.
- Instead of piling every power onto the HUD at once, players **pick a loadout** of powers before starting a climb (e.g. choosing which powers to slot into their active kit).
- Each power has its own **Faith cost**, feel, and **cross-power interactions**, encouraging players to tailor loadouts to each mountain's hazards and discover multiple distinct ways to clear the same set pieces.
- *(Status: slot-based loadout plumbing is in place; Loadout Picker UI + Mountain #3 + Power #4 are up next.)*

## 2. Gary Skins & Challenges ("Heaven HR Citations & Wardrobe")
- Best tackled right **after** Mountain #3 + Power #4 + Loadout Picker so rewards span the full 3-mountain campaign and loadouts in one cohesive pass.
- **Heaven HR Citations (Challenges):** Specific one-off feats & 2–3 additional hazard waivers alongside `Iron Gary`, `Extra Dumb`, and `Clumsy God` (e.g., *Clear Mt. Blunder on Iron Gary*, *Earn any Sprint Gold/Deity*, *Reach Divine Flow ×3*, *Trigger 3 synergies in one climb*, *No Drop Boulder run*).
- **Gary's Wardrobe (Unlockable Skins):** Completing citations unlocks procedural stylized skins built directly on `gary-model.ts` primitives (palette swaps + simple hat/prop swaps — e.g. *Golden Deity Gary*, *High-Vis HR Intern*, *Tin-Foil Storm Hat*, *Sunscreen Tourist*, *Mt. Blunder Parka*, *Beehive Keeper*) that carry through gameplay, ragdolls, summit photos, and the Title Screen diorama.

## 3. Online Leaderboards & Verified Replays (Post-Site Launch)
- Hold off until the personal site is live and mountain physics/tuning stabilize so boards aren't constantly invalidated by balance tweaks.
- **Server-side replay verification:** Because `src/sim/**` is pure deterministic TypeScript with zero DOM/Three.js dependencies and Official Sunset Sprint uses fixed canonical seeds, clients can submit a tiny input log (`{ levelId, boardVersion, handle, inputs[] }`, `< 2 KB` JSON) to a lightweight serverless endpoint (e.g. Cloudflare Worker + D1 or Supabase).
- The server re-simulates the run headless in ~20 ms to verify Gary reached the sun in the exact reported time — giving near-bulletproof anti-cheat *and* storing replay data that can later power downloadable top-run Ghosts.
- **Keep UX frictionless:** No accounts/login — arcade handles (3–12 chars or auto-generated Heaven HR callsign like `JR-GOD #409`), rate limiting, profanity filter, and a `boardVersion` key so major physics/level patches start clean seasons.

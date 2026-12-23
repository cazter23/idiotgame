# Future Gameplay Ideas

Saved notes for upcoming mountains, powers, and modes.

## 1. Mountain Power Loadouts (Preventing Power Bloat)
- Later mountains introduce **new hazards** alongside **new god powers**.
- Instead of piling every power onto the HUD at once, players **pick a loadout** of powers before starting a climb (e.g. choosing which powers to slot into their active kit).
- Each power has its own **Faith cost**, feel, and **cross-power interactions**, encouraging players to tailor loadouts to each mountain's hazards and discover multiple distinct ways to clear the same set pieces.
- *(Status: slot-based loadout plumbing is in place; Loadout Picker UI + Mountain #3 + Power #4 are up next.)*

## 2. Speedrun Mode (Phase 2 Polish)
- *(Shipped: **Sunset Sprint** core mode with Zeal momentum, fixed canonical seeds, Official 1-Life / Practice, Medals, Tailwind Boost, and Feather Landing.)*
- **Phase 2 ideas:**
  - Live Act/Checkpoint splits with `±` PB deltas.
  - Translucent golden **PB Ghost** silhouette racing alongside Gary on the trail.

## 3. Dynamism & Skill-Gap Mechanics (Remaining Ideas)
- *(Shipped: Feather Landing + 5 Cross-Power/Hazard Synergies — Bullseye, Lightning Rod, Bee Sabotage, Boulder Ricochet, Pond Splash Chain.)*
- **Still to explore:**
  - **Clutch Save Bonus:** Tight-window saves (~0.6 s before doom) trigger a golden chime, refund extra Faith, and give Gary a brief "Hyped!" speed burst.
  - **Devotion Streak:** Consecutive saves without Gary dying build a streak (`x1 -> x2 -> x3`) that modestly boosts Faith regen and upgrades shrine visuals; resets on death.
  - **Ice Surfing:** Shallow forward gusts on ice let Gary surf at high speed (rewarding crisp braking with Earth or counter-gusts).

## 4. Online Leaderboards & Verified Replays (Post-Site Launch)
- Hold off until the personal site is live and mountain physics/tuning stabilize so boards aren't constantly invalidated by balance tweaks.
- **Server-side replay verification:** Because `src/sim/**` is pure deterministic TypeScript with zero DOM/Three.js dependencies and Official Sunset Sprint uses fixed canonical seeds, clients can submit a tiny input log (`{ levelId, boardVersion, handle, inputs[] }`, `< 2 KB` JSON) to a lightweight serverless endpoint (e.g. Cloudflare Worker + D1 or Supabase).
- The server re-simulates the run headless in ~20 ms to verify Gary reached the sun in the exact reported time — giving near-bulletproof anti-cheat *and* storing replay data that can later power downloadable top-run Ghosts.
- **Keep UX frictionless:** No accounts/login — arcade handles (3–12 chars or auto-generated Heaven HR callsign like `JR-GOD #409`), rate limiting, profanity filter, and a `boardVersion` key so major physics/level patches start clean seasons.

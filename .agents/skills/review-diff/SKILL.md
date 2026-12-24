---
name: review-diff
description: >-
  Adversarial review and hardening pass for uncommitted diffs in Keep Gary Alive.
  Use when the user says a diff is done and asks to review it, fix bugs, edge cases,
  and weak implementations, clean up completed specs, and report back.
---

# Review Diff & Fix Pass

Run a thorough, adversarial review of the current working-tree diff, fix every real bug, edge case, or weak implementation directly, add regression tests, clean up finished specs, and verify the build.

## Workflow

1. **Inspect the diff & active spec:**
   - Run `git status` and `git diff` (plus read any untracked implementation files).
   - If a matching `docs/*-spec.md` exists, read it to check every constraint, non-negotiable invariant, and edge case against the actual diff.
   - Read surrounding context in modified files — never judge a hunk in isolation.

2. **Audit for bugs, edge cases & weak implementations:**
   Check every layer touched by the diff against this repo's high-signal failure modes:
   - **Architecture & Purity (`AGENTS.md`):** `src/sim/**` must never import `three`, touch DOM/`localStorage`, or call `Math.random()`. `src/render/**` must never import `src/ui/**` or hardcode theme switches outside `src/render/themes.ts`. Every tunable in `src/sim/config.ts` needs a `/** plain-English comment */`.
   - **CSS & Layout Traps:**
     - Any panel/view using `display: flex` or `display: grid` must respect `[hidden] { display: none; }` so it never leaks onto other menus.
     - `#game.reduced-motion *` and `@media (prefers-reduced-motion: reduce)` in `src/ui/pause.css` enforce `animation: none !important; transition: none !important;` — check that reduced-motion fallbacks don't freeze at `opacity: 0` or break state transitions.
     - Check responsive breakpoints: desktop, compact desktop (`960×540`), mobile landscape (`740×360`), and narrow portrait (`≤680px`). Check skewed/clipped geometry on tall aspect ratios.
   - **Timing, Re-entrancy & Race Conditions:**
     - Rapid repeated inputs (`R` spam, double-clicks, Esc/blur/alt-tab mid-transition) must never leak timers, leave overlays stuck visible, or desync `input.paused` / `pause.paused`.
     - Check `try/catch` cleanup on callbacks that hide overlays or unlock input.
     - Check Sprint clock exactness: never tick `sim` while covered or distort `sim.now`.
   - **Audio & UI Polish:**
     - Watch for stacked/duplicate menu audio cues (e.g., caller plays `'start'` AND `pause.resume()` fires `'paper'`/`'start'` again).
     - Avoid `FakeElement`-only hacks like writing both `textContent` and `innerHTML` on the same node when real child spans work cleanly in both real DOM and `FakeElement`.
   - **3D Rendering & GPU Hygiene:**
     - Reuse module-level geometries/materials or pooled `Fx` helpers — no per-call allocations that leak GPU resources, and never mutate shared cached materials.
     - Check visual alignment/clipping (e.g., hats vs eyes/brows, capes behind torso, sunglasses in front of pupils).
   - **Dead Code & Exhaustiveness:**
     - Remove unused CSS rules, dead draft fields, or stale comments left behind by the diff.

3. **Fix & Add Regression Tests:**
   - Fix all real bugs, edge cases, and weak implementations cleanly.
   - Add targeted unit/regression tests covering each non-trivial fix (using `tests/fake-dom.ts` for UI/CSS invariants where appropriate).

4. **Clean Up Completed Specs:**
   - Remove any `docs/*-spec.md` whose implementation is now verified (leave specs that haven't been implemented yet).

5. **Verify:**
   - Run `npm run typecheck`, `npm test`, and `npm run build`.
   - If `src/sim/**` physics, hazards, or level tuning changed, also run `npx tsx scripts/bot.ts`.
   - Never `git commit` or `git push` unless the user explicitly asks.

6. **Report Back Concisely:**
   - List each bug/weakness fixed with clickable `file://` links, note any deleted specs, and report verification results.

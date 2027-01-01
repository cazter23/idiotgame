# Cinematic Authoring Guide

Concise developer guide for building and integrating campaign cinematics (Phases 3–9) on top of the Phase 2 playback infrastructure.

## Architecture Overview

| Module | Responsibility | Pure (no DOM/Three)? |
|---|---|---|
| [`src/cinematics/types.ts`](../src/cinematics/types.ts) | Typed contracts (`CinematicDefinition`, `CinematicChapter`, `CinematicCueDef`, `CinematicWaitBeat`, `CinematicContext`, `CinematicFrameState`). | Yes |
| [`src/cinematics/timeline.ts`](../src/cinematics/timeline.ts) | Frame-rate independent clock (`CinematicTimeline`): play/pause/resume, speed scaling, chapter/time seeking, ±1-frame stepping, one-shot cue dispatch, interactive wait beats & timeouts. | Yes |
| [`src/cinematics/registry.ts`](../src/cinematics/registry.ts) | `CinematicRegistry` storing implemented films by stable ID. Registering here automatically populates the Sky Console **Story Preview** panel. | Yes |
| [`src/cinematics/eligibility.ts`](../src/cinematics/eligibility.ts) | Pure `evaluateFilmEligibility()` enforcing `Once` / `Always` / `Skip`, manual replays, previews, unimplemented film safety, and quick-restart/mode exclusions. | Yes |
| [`src/cinematics/input-guard.ts`](../src/cinematics/input-guard.ts) | `InputReleaseGuard` preventing held keys or pointers used to dismiss one overlay from activating the next screen or casting a power. | DOM listener helper |
| [`src/cinematics/player.ts`](../src/cinematics/player.ts) | Reusable DOM overlay (`CinematicPlayer`) that borrows the shared WebGL canvas via comment-marker swap, renders Skip/Pause/Prev/Dots/Next/Wait controls, traps/restores focus, pauses music cleanly on pause/hidden-tab, and recovers from errors. | Browser UI |
| [`src/cinematics/director.ts`](../src/cinematics/director.ts) | Central `StoryDirector` coordinator owning exclusive presentation state (`none` \| `film` \| `ceremony`), per-session cancellation tokens, async `prepare()` aborts, handled-film persistence hook, and failure fallbacks. | Browser coordinator |
| [`src/cinematics/ending-definition.ts`](../src/cinematics/ending-definition.ts) | Reference `CinematicDefinition` for Mt. Audacity's existing ending (`006C`). | Browser + Three |

## Hard Boundaries

- Never import `three`, `window`, `document`, or `src/cinematics/*` inside `src/sim/**`.
- Keep career rewards, promotions, Gold Stars, and first-clear transactions inside `src/app/climb-session.ts` (`ClimbSession`) / `CareerStore` — **never** inside cinematic completion callbacks.
- Only mark films handled through `StoryDirector`'s `onFilmHandled` hook (already gated to genuine eligible casual campaign runs). Previews and manual replays never mutate `handledFilms`.
- Keep `src/audio/game-audio.ts` ≤ 350 lines (enforced by `tests/audio.test.ts`). Put new Phase 3+ film synthesis cues in `src/audio/story-audio.ts`.
- Keep main menu primary play button label as **`Start climb`** unless explicitly instructed otherwise.

## Minimal Authoring Example

```ts
import type * as T from 'three';
import type { CinematicContext, CinematicDefinition } from '../cinematics/types';

export function createSampleOpening(
  getRenderer: () => T.WebGLRenderer,
): CinematicDefinition<CinematicContext> {
  return {
    id: '001A',
    title: 'First Day at Heaven HR',
    ariaLabel: 'First Day at Heaven HR',
    duration: 15,
    musicEnd: 15,
    chapters: [
      { id: '001A-ch0', name: 'Arrival', start: 0, end: 8 },
      { id: '001A-ch1', name: 'The file', start: 8, end: 15 },
    ],
    cues: [
      { at: 1.2, cue: 'paper', kind: 'sfx' },
      { at: 9.0, cue: 'stamp', kind: 'sfx' },
    ],
    waits: [
      // Optional interactive beat (auto-resolves at timeoutAt if untouched)
      // { id: 'breeze', start: 10, timeoutAt: 14, prompt: 'Send a gentle breeze', keyLabel: 'Space', actionCue: 'breeze' },
    ],
    // Optional async lazy loader (receives AbortSignal for cancellation during navigation)
    async prepare(_ctx, signal) {
      if (signal.aborted) return;
      // await loadFilmAssets();
    },
    audioOffset: (time) => time,
    createScene(ctx) {
      const gl = getRenderer();
      // Build isolated Three.js scene/group reusing shared geometries & ctx.skinId / ctx.pennant
      return {
        draw(state) {
          // Pure function of state.time, state.reducedMotion, state.waitResponses
          // Never accumulate dt deltas — seeking must reconstruct exact poses!
          void gl;
          void state;
        },
        dispose() {
          // Dispose every texture, material, and InstancedMesh created by this film.
          // Do NOT dispose module-level shared geometries or live game assets.
        },
      };
    },
    caption(state) {
      if (state.time < 3) return '<div class="ec-place"><small>HEAVEN HR</small>Orientation</div>';
      return { html: '<div class="ec-say">welcome!</div>', ariaLive: 'polite' };
    },
    veilOpacity: ({ time }) => Math.max(0, 1 - time * 3, (time - 14.5) * 2),
  };
}
```

## Registering & Previewing a New Cinematic

1. Create your film module (e.g. `src/cinematics/case001-opening.ts`) exporting a factory returning `CinematicDefinition`.
2. Register it lazily in `registerStoryChapters()` in `src/app/story-runner.ts` so Vite keeps the film in its own chunk:
   ```ts
   rt.storyDirector.registry.registerLazy(
     { id: '001A', title: 'First Day at Heaven HR', duration: 15 },
     async () => {
       const { createSampleOpening } = await import('../cinematics/case001-opening');
       return createSampleOpening(() => rt.renderer.renderer);
     },
   );
   ```
   Campaign story flow (opening/closing playback, archive replays, and ceremony handoff) is orchestrated by `ClimbSession` in `src/app/climb-session.ts`, which calls `registerStoryChapters()` during startup; `src/main.ts` only wires the session and the dev-only Sky Console showcase registration.
3. It immediately appears in the **Sky Console → Story Preview** section (`?debug` or `` ` `` / `F2` in dev), with live timeline scrubber, chapter buttons, Pause/Resume, ±1-frame stepping, speed selector (`0.25×`–`2×`), Gary skin override, and reduced-motion toggle.

## Authoring Rules for Reliable Seeking & Reduced Motion

- **Stateless `draw(state)`:** Compute every camera pose, character joint, and particle position purely from `state.time` and `state.waitResponses[id]`. Never advance internal physics counters per call, so scrubbing forward/backward and ±1-frame stepping always match exactly.
- **One-shot cues vs persistent state:** Sound effects go in `cues` (dispatched strictly on forward `tick()`, skipped on `seek`). Visual state (like a stamp visible on the desk) checks `state.time >= 39` inside `draw()`/`caption()`.
- **Reduced motion:** When `state.reducedMotion` is true, snap camera transitions to stable compositions, skip rapid flashes/shakes, and preserve readable poses & captions.
- **Resource safety:** Always borrow the shared `WebGLRenderer` canvas via `CinematicPlayer` (zero extra WebGL contexts). Dispose all film-owned materials, textures, and `InstancedMesh`es inside `dispose()`, and keep reusable primitives cached at module scope. Verify 10+ preview/exit cycles with `?fps` stay flat after warm-up.

## Connecting to Campaign Flow

- **Opening film:** Call `storyDirector.playById('001A', { kind: 'opening', context, isCasualCampaign, isEligible, isQuickRestart, onDone })`. On failure, `StoryDirector` automatically releases ownership and resumes gameplay.
- **Closing film:** Call `storyDirector.playById('001C', { kind: 'closing', context, isCasualCampaign, isEligible, onDone })`. On failure, `StoryDirector` still calls `onDone()` so the promotion ceremony or results screen always opens.
- **Manual replay:** Pass `kind: 'replay'` so `filmMode: 'skip'` never blocks user-requested replays and `handledFilms` stays untouched.
- **Ceremony handoff:** Wrap `promotionCeremony.play(...)` with `const release = storyDirector.beginCeremony(() => promotionCeremony.destroy())` and call `release()` in its completion callback so films and ceremonies never overlap.

## Phase 3 assets

Import from `src/render/story/` inside a lazy scene module. Create one `Kit` per film, add each rig's `root` to the scene, and call `kit.dispose()` at teardown. Actors face +Z. Time is local seconds, sampled from the timeline.

- `officeSet(kit)` and `makeJanet(kit)` share an origin at desktop height. Call `office.setStage(stage, t, reduced)` and `janet.act('sip', t, stage, reduced)` with stage 0–5. Use `office.printer.feed(pageCount, reduced)` with fractional counts. Hide the typewriter for flat paperwork.
- `staff.ts` also exports `makeReceptionist`. In `visitors.ts`, use `makeAuditor(kit, plate)`, `makeCourier(kit, { lanyard, mail })` or `makeSun(kit)`. Each takes `act(action, t, reduced)`. The Sun accepts a fourth controls object including `extendHugRay` and `hug`, and exposes the ray tip.
- `makeActor(kit, ctx.skinId, ctx.pennant)` in `gary-poses.ts` provides Gary's palms and midpoint grip. Blend with `actor.act({pose:'reach', time:t}, reduced, {pose:'offerBlanket', time:t, intensity:1}, mix)` where mix is 0–1. Position the actor via a parent group.
- `props-story.ts` exports blanket variants, paperwork, stamps, coffee and desk props. Files stand upright with their pivot at the bottom edge. Rotate X by −π/2 to lay flat.

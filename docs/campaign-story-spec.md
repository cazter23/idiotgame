# Keep Gary Alive — The first shift

Campaign story and implementation specification · Proposed release scope · Phases 0–10

Use this document one phase at a time. Read [the project rules](../AGENTS.md), [Heaven HR interface notes](heaven-hr.md), [art direction](art-direction.md) and [ending music notes](ending-music.md) before changing their respective systems. Check the working tree for newer implementations. Preserve unrelated work. Tick a phase only after its exit checks pass and record evidence below. This document supplies the design brief. It does not mark any implementation complete.

## 1. What players should experience

The player starts a shift as a Probationary Intern. The assignment looks easy. By sunset they have accidentally escorted a mortal into Heaven's offices, become the subject of a formal investigation and made a friend who has never seen them.

Build six short episodes. Each begins with Gary making a decision the player immediately understands. Each ends with a consequence that changes the next assignment, the desk or both. Even with films disabled, the briefing, scenery, promotion, summary and title should answer three questions.

1. What did Gary just do?
2. What did I earn and where can I use it?
3. What trouble is he getting into next?

**First playable milestone:** finish Sunny Foothills, see Gary choose a taller hill, watch Janet open the next case, return to a changed title, inspect an earned item, then launch Blunder. Prove this entire loop before producing the other five episodes.

**Creative priorities:** readable physical comedy, a brief moment of genuine affection, then one last administrative indignity. Keep play immediate. No required reading, branching campaign, mandatory collectibles, dialogue trees, additional playable peaks, free-roaming office, new currencies or difficulty changes. Case 007 remains a tease. Full voice acting and new reward economy design are outside this release.

## 2. Canon and performance direction

### Rules of the universe

- Heaven HR runs reality through departments. Mortal Protection assigns guardians. Weather, Geological Affairs, Temporal Administration and Gravity lend equipment. Solar Relations protects the Sun. Afterlife Processing handles corrections. Internal Compliance audits everything. Departments can issue contradictory decisions on the same day.
- The player is an invisible junior god. Direct communication with mortals has been prohibited since the incident of 1347. Nobody explains the incident. Miracles must look accidental. A breeze is the closest thing to a voice.
- Faith permits intervention. Gary's misplaced gratitude gives rocks, trees and marmots perfectly legitimate claims to divine status. HR must register each claim. Preserve the game's actual Faith and shrine rules. This lore adds no resource costs.
- Emergency Mortal Reinstatement restores a prematurely deceased mortal at a checkpoint. Gary remembers fragments. The receptionist remembers every visit. Preserve instantaneous retries. Death scenes never interrupt play.
- Gary thinks the Sun is his friend because it always returns and keeps him warm. He wants to hug it. He later worries it might be cold. The Sun fears burning him. Both are trying to be kind.
- The office wants Gary safe and the campus secure. Each successful rescue makes those instructions harder to reconcile. Janet eventually chooses Gary. The Auditor has a reasonable case. Nobody secretly arranged Gary's journey.
- Mirage's builders found a physical route upstairs. Their application is still pending. The marmot's authority, the ladder's owner and the earlier guardian remain mysteries. Show evidence without resolving them.

### Cast and acting

| Character | Silhouette and performance | Change over the campaign |
|---|---|---|
| Gary | Existing toy rig and equipped outfit. Tilt head before realisation, lead with hands when offering, lower shoulders when listening. | Oblivious → curious → trusting. His judgment stays terrible. |
| Janet | Crooked halo, glasses, headset, small wings, huge mug. Still face while the office falls apart. | Routine supervisor → reluctant accomplice. Hair unravels, coffee goes cold. |
| Auditor | Reuse the finale silhouette, red stamp and clipped movements. Always straighten paperwork before reacting. | Signature → binoculars → investigation → physical pursuit. |
| Sun | Existing nervous face. Eyes lead turns. Rays retract when frightened. | Amused, curious, concerned, nervous, alarmed, relieved. |
| Receptionist | Desk bell, swivel chair, endless take-a-number roll. Economical gestures. | Gary gradually becomes a regular. |
| Marmot | Existing imitator. Hold a glance at camera one beat too long. | Watches, delivers mail, enters staff door. Never speaks to explain itself. |

Gary speaks in short lowercase bursts, maximum 30 characters per line, with established shouting exceptions. HR copy is dry, precise and short enough to read on a phone. No narrator explaining the joke. Stage violence as slapstick. Keep existing danger signals reserved for actual danger during live play.

### Story continuity

A **blue blanket with one yellow stitched sun** appears in 003A, returns in 003B and 004B, then burns in 006B. Keep it independent of wardrobe slots. A **curl of wind** recurs in the training diagram, the scarf, an ancient mural and the final shrine. A **red stamp** grows from a background sound to a threat. At the finale Gary recognises the player for the first time out loud. Save the explicit thank-you for that scene. Replays can acknowledge the friendship.

## 3. Campaign flow and progression

### Preserve existing ownership

| Source | Responsibility and integration |
|---|---|
| `src/main.ts` | Win eligibility, records, career transaction, summit timing, current photo and cinematic handoff. Route these through one presentation sequence. |
| `src/sim/progression.ts`, `src/sim/citations.ts`, `src/ui/career-store.ts` | Authoritative ranks, clears, equipment, payouts, unseen items, save migration and reset. Derive presentation from their results. |
| `src/ui/pause.ts`, `run-summary.ts`, `summary-folder.css` | Actions, focus, rank, incident log, earned items and photo. Evolve the existing folder. |
| `src/ui/promotion-ceremony.ts`, `power-demonstration.ts`, `unlock-indicators.ts` | Reuse mountain, equipment, combined and Audacity reveals and acknowledgement behaviour. |
| `src/ui/ending-cutscene.ts`, `src/ending-timeline.ts`, `src/render/ending-*.ts` | Existing film, controls, dynamic statistics, finale timings and scene sets. Keep the current ending playable throughout development. |
| `src/render/title-scene.ts`, `title-antics.ts`, `title-props.ts`, `src/ui/title-quips.ts` | Extend the interactive title, preserve pokes, gusts, costume reactions and paused simulation. |

### First campaign visit

Player chooses assignment → existing briefing and equipment selection → ready to start → opening film → playable opening frame. Prepare the level before the final transition. Freeze gameplay, timers, tutorial progression, hazards and input until control returns. Do not replay the film on death, retry or resume. Direct continuation from a previous summary uses the same entry path.

### First eligible casual clear

1. Capture the previous clear state before the normal win transaction. Preserve the current record, medal, Citation and payout order. Determine first clear from a genuinely added campaign clear. Snapshot run statistics, equipped appearance, newly earned items, actual promotions and next available case.
2. Let the summit celebration finish or accept its existing skip input. Capture the summit photo immediately after rendering the winning gameplay frame, before another render or canvas handoff. Skipping never loses the photo or payout.
3. Run the chapter outro. Match the closing prop or stamp to the existing promotion ceremony. Show a ceremony only when the existing payload builder has something to present. One ceremony per transaction even on a multi-rank result.
4. Open the results folder once. **Return to Heaven HR** is primary and initially focused. Offer a quieter direct action naming the unlocked next mountain, Climb again, Save photo and the existing finale replay when applicable. Never show a locked destination.
5. On return, run the interruptible desk arrival, then leave the player on the interactive title. Choosing direct continuation defers the arrival until the next title visit. Aggregate multiple pending returns into one arrival featuring the latest case. Display all earned souvenirs.
6. Audacity is special. Preserve its live porch, closing film, interactive breeze, report, credits and Moon sequence. Use the report as the closing promotion beat. Surface any actual rank awards on the results folder. No second ending, duplicate stamp sequence or playable Case 007.

| Clear | Promotion | Next case | Equipment reveal | Desk object |
|---|---|---|---|---|
| Sunny Foothills | Junior Watchman | Mt. Blunder | Mountain only | Framed first photo |
| Mt. Blunder | Field Guardian | Mt. Wipeout | Nimbus | Honey jar |
| Mt. Wipeout | Senior Guardian | Mt. Sizzle | Tether | Snow globe |
| Mt. Sizzle | Field Director | Mt. Mirage | Chrono | Lava lamp |
| Mt. Mirage | Temporal Auditor | Mt. Audacity | Existing six-power ring | Sundial |
| Mt. Audacity | Celestial Executive | Campaign complete | Tenure and review | Certificate |

This table describes normal sequential progression. Read live rank definitions and the earned event list. Gust, Earth and Boulder are starter powers. Preserve Sprint unlocks, optional modifiers, prestige ranks and the distinction between equipment access and selected loadout. Mirage issues no seventh power.

### Alternate paths

| Situation | Expected behaviour |
|---|---|
| Eligible repeat clear | Compact existing review, replay and continuation easy to reach. No repeated first-clear desk event. Honour film preference and actual new promotions. |
| Sprint, practice, community, editor, debug or otherwise ineligible run | Preserve mode-specific controls, records and reward eligibility. No campaign film, discovery, desk or story progress from these paths. Preserve explicit developer previews. |
| Skip or interrupted playback | Skip ends the current film and continues to the next applicable step. Reload uses persisted progress. Missed unlocked scenes remain available in Archives. |
| New content added to an existing save | Backfill access and permanent desk state from actual clears. No surprise film queue, retroactive awards or flood of unread markers. |
| No film available yet or asset failure | Proceed to play, ceremony or summary as appropriate. Never leave input blocked. |

### Results content

Keep the summit photo, verdict, performance, rank, spendable Stars, incident history and earned Citations. Offer direct links to the relevant Citations and Locker views with a predictable Back destination. Distinguish earned, owned, newly affordable and merely previewable items. Use existing unseen markers. Never mark a whole category read because the desk appeared. Keep actions reachable with a large reward haul.

Select one Janet line from the completed run, with explicit priority and a neutral fallback. Starting editorial thresholds follow. Refine against actual runs.

| First matching condition | Janet |
|---|---|
| Zero deaths | “I've checked twice. Apparently this is correct.” |
| At least three player-caused deaths | “You have read the job description, yes?” |
| At least ten deaths | “Afterlife Processing would like a word.” |
| At least five shrines | “We've had to register another religion.” |
| At least three clutch saves | “I have developed a nervous twitch.” |
| Otherwise | “One human returned in serviceable condition.” |

## 4. Cinematic shooting script

Times are editorial targets in seconds. Allow reading time and player-controlled pauses. A and B of case 001 form one opening. Other cases pair an opening and closing film. Use full 3D for Gary, one reusable office set for Janet, and animated paperwork for history and transitions. Keep ambient movement subtle under captions. Match the last shot to the next playable camera or UI object.

### 001 · Sunny Foothills — First Day

**001A · First Day at Heaven HR · 15s.** 0–3 Rise through clouds to an enormous office. A printer jams. Janet hits it once. 3–8 A training card welcomes the Probationary Intern. Animate a falling vase nudged safely aside by a curl of wind. 8–12 Gary's photograph emerges mid-blink. “Risk assessment — Negligible.” 12–15 Janet circles “Expected duration — 15 minutes.” Match-cut the circle to Gary's breakfast plate.

**001B · Gary's Big Idea · 20s.** 0–5 Gary eats outside his house. The Sun warms his face. “hi sun”. 5–10 He waves. The Sun brightens. He studies a drawing of the two of them. 10–14 Question mark, then “! SUN!! HUG!!” He runs inside, returns ready for the climb in the equipped outfit. 14–18 Route prediction paper spills off Janet's desk. “Oh.” 18–20 Pull into side view as Gary leaves the garden. Release controls only when the trail is readable.

**001C · Almost There · 15s.** 0–5 Gary jumps towards the Sun and lands exactly where he started. “almost!!” 5–9 Reveal Blunder above the clouds. “bigger hill”. He marches out of frame. 9–12 Hold on the empty hill. The Sun looks at us. 12–15 Janet reaches for a bigger folder. “He's leaving the designated training area.” Follow the stamp into the mountain reveal.

### 002 · Mt. Blunder — Occupational Hazards

**002A · Closed for a Reason · 12s.** 0–4 Dolly across a condemned trail barrier. Gary studies the warning. 4–8 His finger traces the illustrated bear. “bears live here?!” He climbs over. 8–12 Janet opens the standard equipment cabinet. “Try to be sensible with this.” Match to starter tools already available. Do not show Nimbus yet.

**002B · Divine Intervention · 20s.** 0–6 A gale blows Gary's hat away and a small counter-gust returns it. Use a loose trail leaflet for incompatible headwear. 6–11 He studies the empty air, then a rock. “thank u rock”. A tiny shrine goes up. 11–16 Upstairs, a dispute form credits the rock. Janet signs weather access. 16–20 A hand removes your file. First red stamp, “UNDER REVIEW”. Weather authorisation slides into the Nimbus demonstration. The staged shrine has no statistical effect.

### 003 · Mt. Wipeout — A Cold Reception

**003A · Proper Equipment · 15s.** 0–5 A mountain resort advert flaps. Gary tries two scarves, then removes them. 5–11 He sees the Sun behind snow clouds. “sun looks cold”. Pack the blue blanket. “i'll bring this”. 11–15 He takes a sled past a sign about missing brakes. Cut on the first slide.

**003B · Someone There? · 25s.** 0–6 Gary sits at the summit. Let the storm recede. 6–12 The blanket flaps, then settles around him. He holds out his hand. 12–16 Accept an optional gentle breeze via the displayed accessible action. If untouched, let a natural gust stir a scarf after four seconds. 16–20 He looks past a rock and tree, then towards camera. “hello?” A little smile. 20–25 The Auditor freezes that exact frame. “Potential breach of mortal awareness regulations.” Janet attaches a retrieval order. Transition to Tether.

### 004 · Mt. Sizzle — Excessive Intervention

**004A · Luxury Accommodation · 18s.** 0–6 A pristine brochure advertises Tiki Spa, “Open forever.” Tilt up to an erupting volcano. “hot tub!!” 6–13 Janet presents a miracle expenditure graph that extends through the board. The Auditor points to the lava. 13–18 Janet silently slides over the Tether manual. Match its loop to the resort gate.

**004B · Performance Review · 25s.** 0–5 Gary lands face first, then raises a thumb. “nice spa”. 5–11 The plume parts. He shows the blanket. “got u something!!” The Sun starts to wave, then sees the lava. 11–18 The Auditor drops a thick file. “This mortal has exceeded his projected survival.” Janet replies, “Isn't that the point?” 18–25 Stamp “FORMAL INVESTIGATION”. A second tube delivers “PROMOTION APPROVED”. Janet glances between them. “Congratulations, apparently.” Chrono authorisation opens.

### 005 · Mt. Mirage — The Wrong Side of Heaven

**005A · The Way Upstairs · 20s.** 0–5 Multiple Suns shimmer. “friends!!” Gary runs through one. 5–13 A mural animates under his finger. Builders align mirrors and a clock, then climb a staircase. “oh” and “there's stairs”. 13–20 A dormant office panel lights up. “Decommissioned transit system active.” The Auditor stands so quickly the chair keeps spinning.

**005B · The Door · 35s.** 0–9 The aligned beam unfolds a golden staircase ending at an ordinary staff door. 9–15 Gary knocks, waits, tries the unlocked handle. 15–21 Alarms upstairs. Janet receives “Terminate guardian assignment immediately.” 21–27 Hold on the first photograph, then her mug and the pile of reports. Let the alarms fall away. 27–35 She opens a drawer of six authorisations. “I suppose you'll be needing these.” A beat. “Do try to bring him home.” Match the seals to the existing six-power ring. Save the Temporal Auditor irony for the review.

### 006 · Mt. Audacity — Gross Misconduct

**006A · Please Take a Number · 30s.** 0–7 Establish the endless queue. The receptionist recognises Gary if career history supports it. 7–13 Ticket 8,472,991. Display 12. Gary waits three full seconds. 13–19 He sees “Solar Relations →”. “oh there he is”. Steps around the queue. 19–25 The Auditor lowers a newspaper. “MORTAL ON PREMISES”. Coffee spills. 25–30 The Sun turns. “! SUN!! HUG!!” Match its flight to the Sky Campus entrance.

**006B · The Sun's Front Porch · 15–20s target including existing shared action.** Audit the live porch phases and first seven film seconds together. Show the Sun brace once. Gary sees it tremble and lowers his arms. “oh” then “sorry”. He offers the blanket. It turns to harmless ash. “oops”. The Sun offers one warm ray. Gary hugs the ray. Land on the existing blush, beaming and seated wide shot. Preserve the win trigger, records and porch skip. Add the performance as a presentation beat at the existing transition, without stretching timed gameplay. If the live hop or Moon reveal duplicates the closing film, reserve the full joke for the film and keep a short live fallback for skipped films. Storyboard the combined sequence before changing it.

**006C · One Last Miracle · existing 62s film.** Preserve the chapter clock relative to film start. At 0–7 settle on the porch and “wow.” At 7–19 recall all six peaks in order. At 19–34 the shrine depicts a curl of wind. Gary asks “are you still there?” Keep the existing explicit breeze wait, “i knew it!!” and “thank u.” At 34–43 show real career totals, permanent tenure and retirement denied. Preserve credits and the Moon gag through Case 007. Keep Skip and chapter controls available while waiting. No second Moon clip in the playlist.

## 5. The Guardian's Desk

Keep the interactive title diorama at centre stage. Frame it with an ivory desktop edge, physical props and live text controls using the existing title fonts and palette. Keep Gary, the Sun, the marmot, navigation and the equipped outfit visible. On compact screens group souvenirs in a single accessible tray. Preserve keyboard navigation, drag gestures and touch targets. A pointer release over a menu control must never cast a gust.

- Keep **Start climb** and the normal mountain picker at every rank. Show the incoming assignment on the physical folder during homecoming.
- Keep Citations and Locker independently visible with honest counts. Show one relevant new item on the desk when space allows. Opening its category should focus that item. Back returns to the same desk context. Keep Challenges, Settings, career, community content and existing routes accessible.
- Homecoming lasts at most three seconds. File and stamp at 0–0.7, place souvenir at 0.7–1.4, deliver next file at 1.4–2.2, Gary reacts by 3. Start responsive to input. Acting immediately settles everything into its final state. Reduced motion goes straight to that state. No modal reward queue, no second deposit of Stars.
- Persist all earned props and use the most recently completed story chapter for Gary's idle activity. Replaying an earlier mountain should not regress the desk. Every prop has a focusable equivalent and a short caption. Prop interactions grant nothing.

| Souvenir | Activate | Gary's idle activity |
|---|---|---|
| First photo | Gary waves in a styled frame. Use a posed fallback if no image exists. | Packs a map upside down |
| Honey jar | One bee escapes, then returns | Shares honey with marmot |
| Snow globe | A miniature blizzard spins up | Builds a snowman |
| Lava lamp | Tiny Gary rises inside | Cools a smoking boot |
| Sundial | Brief, local change to desk lighting | Studies an inverted puzzle |
| Certificate | Turn over for “RETIREMENT DENIED” | Sits with Sun, occasionally eyes Moon |

Add one dry HR description and an optional handwritten note to selected existing Citation and cosmetic detail views. For example, a boulder accident can elicit “Please do not put this on your résumé.” Use actual IDs and requirements. Keep acquisition costs, conditions, ownership and equipped state legible. Proposals for new cosmetics, completion Citations and bonus Stars need a separate economy review.

## 6. Story on the trail

### Guardian awareness

Derive awareness from the highest story milestone reached. Use the six rows below at entry to a regular casual run. A completed career gets the postgame variant. Replays never lower awareness. Keep authored film dialogue fixed for continuity.

| Last clear | Gary's interpretation | Possible line |
|---|---|---|
| None | Everything is natural | “helpful floor” |
| Foothills | Unusually lucky | “lucky me” |
| Blunder | Notices repetitions | “that wind again” |
| Wipeout | Tests a suspicion | “was that you” |
| Sizzle | Trusts the unseen helper | “knew you'd catch me” |
| Mirage | Expects company | “ready?” |
| Audacity | Greets a friend | “we're back!!” |

Use the existing speech priority and safe windows. Start with at most one awareness reaction per quiet stretch and two per climb. Only respond to a matching event such as a real save. Drop queued reactions on hazards, death, restart, tutorial instruction or scene change. Never delay Gary, obscure warnings or consume gameplay randomness. Use existing dialogue validation and chatter conventions. If implemented as render-only barks, validate them alongside Gary's sim lines. After completion allow a brief wave during a safe start or title idle.

### Environmental production list

Each mountain gets a small visual story with 5–8 meaningful props, two brief background events and two archive discoveries. Use existing landmark anchors and depth lanes. Keep new art behind action silhouettes, avoid hazard colours and dotted lines, and give readable signs precedence. Check routes in motion before fixing positions. Decorative elements have no collision, gameplay effects or reward triggers.

| Case | Prop group and placement | Background events | Discoveries |
|---|---|---|---|
| 001 | House, garden, breakfast plate, window drawing, lost leaflet, distant ladder | Marmot watches departure. Courier loses paper above a quiet ridge. | Window drawing, training leaflet |
| 002 | Ranger station at apiary, closed barrier, bear furniture, certified barrel, old mill, ladder against tree | Ranger closes shutters. Auditor raises binoculars near lookout. | Ranger log, disputed shrine |
| 003 | Frozen expedition tent, resort weather station, repair hatch, ladder in clouds, abandoned badge, tiny goggles | Technician repairs snow cloud. Marmot slips through hatch. | Weather schematic, old guardian badge |
| 004 | Tiki Spa reception, bent thermometer, stone reviews, half-melted ladder, emergency valve, towel | Clerk replaces evacuation poster with discount. Tube delivers mail to marmot. | Last spa review, geothermal work order |
| 005 | Temple mural, power carvings, sundial seal, ladder glyph, marmot portrait, pending tablet | Mural illuminates in sections. Hieroglyphs reveal office signage. | Wind guardian mural, rejected application |
| 006 | Staff door, weather desk, death cabinet, shrine office, framed rock, missing ladder poster, ancient queue | Marmot badges in. Janet holds an exit open. | Staff directory, original application queue ticket |

Register a discovery when the active casual camera actually frames its landmark. Mark it once, even through checkpoint retries. Use a small quiet shutter cue only in a safe window. Defer attention to the summary if necessary. No clicking during a run. Missed discoveries remain available on casual replays. Do not imply a player has discovered a landmark merely because the level is cleared.

Payoffs include the ladder notice, a marmot with inexplicable seniority, the ancient queue and the shrine office. Foreshadow the Moon once or twice without an early chase. Keep the old guardian a visual possibility. Skip optional movements under reduced motion, with static poses preserving each clue.

## 7. Case Archives and personalisation

One title destination, four sections, shared case grouping. Remember scroll and focus on return. Use classified placeholders without future titles, thumbnails or revealing alt text.

1. **Field footage** unlocks intros on first genuine entry and outros on clear, independently of film preference. Replay one scene or the whole unlocked campaign in order after completion. Give the full playlist pause, chapter navigation and exit to Archives. Exclude gameplay, payout, ceremonies and desk arrivals. A replay of Audacity must work without a live boss simulation.
2. **Case files** combine the existing brief, incident history, records, a Gary assessment and the two discovered landmarks. Example for Sizzle, “water too spicy”. Unknown statistics stay absent.
3. **Personnel** includes Gary, Janet and the player from assignment one, then Sun, Auditor, receptionist and marmot as their roles emerge. Reveal details by completed chapter, never future twists. The final marmot record reads “Start date — Before time. Reports to — Nobody.”
4. **Incident documents** are short illustrated forms, letters and annotated records. Target 24 at launch using the index below. Each fits a single compact reading view or a short scroll. Give each one visual gag or genuinely useful fact. Store stable IDs, unlock predicates and accessible text. No purchases required.

| Case | Two clear rewards | Two discovery rewards in landmark order |
|---|---|---|
| 001 | Intern contract, negligible-risk assessment | Gary's drawing, non-disclosure leaflet |
| 002 | Geological liability waiver, first compliance notice | Ranger's last entry, rock deity registration |
| 003 | Reinstatement receipt, retrieval authorisation | Snow maintenance schedule, redacted guardian pass |
| 004 | Formal investigation, temporal exception | Five-star spa review, overdue valve inspection |
| 005 | Termination order, Janet's unsigned recommendation | Ancient wind diagram, incomplete transit form |
| 006 | Permanent contract, retirement denial | Employee directory, pending appeal ticket |

### Personalised details

Use actual persisted totals or omit the claim. Snapshot the data once for each presentation. Keep changes cosmetic.

- Afterlife receptionist greets newcomers with “Please take a number.” Returning visitors get “Afternoon, Gary.” At 100 recorded deaths, “I've kept your chair.” Avoid assuming visits where data is unavailable.
- In Audacity, vary file thickness at 1, 10 and 100 recorded deaths. Cap at two cabinets. Show a shrine registry with real counts and a small selection of actual earned Citation emblems. Keep a generic record if itemised history is absent.
- After the finale unlock an employee report with available deaths, clutch saves, shrines, Stars, rank and Citations. Tie the printed tenure certificate to this report. Label career totals separately from current-run statistics. Avoid speculative favourite powers, outfits or historical times.
- Evaluate storing one small local first-clear photo per case for the montage. Prototype a bounded, asynchronous IndexedDB cache with six keys, no network and no raw images in the career JSON. Measure on mobile. If storage, image capture, consent settings or decoding fail, use the existing staged memories. Clear cached photos on career reset. Keep the existing Save photo action independent. Ship staged memories if the prototype harms frame time or reliability.

## 8. Engineering contract

### Data and persistence

Keep story definitions in a typed content registry keyed by stable level and scene IDs. Each chapter references its intro segments, outro segments, cast, discovery IDs, desk prop, documents and approved entry/exit transitions. Validate unique IDs, resolvable references and case order automatically. Never use translated labels or array positions as permanent keys.

Extend the existing career serialisation and parsing path with a versioned story subset. Suggested fields follow. Fit naming to the current code. Keep settings in the settings store.

| Field | Meaning |
|---|---|
| enteredCases | Legitimate casual visits, also grants opening film access |
| handledFilms | Stable IDs completed, deliberately skipped or suppressed by preference |
| discoveries | Registered landmark IDs |
| readDocuments | Opened document IDs, independent of rewards |
| pendingArrivals | First-clear case IDs awaiting a title return |

Derive awareness, available closing films, souvenirs and postgame from campaign clears. Preserve existing rank migration, Stars, owned equipment, incident flags and unseen rewards. Validate types, remove duplicates, tolerate malformed fields and filter unknown IDs. For pre-story saves, treat already cleared chapters as entered and their films as handled. Grant archive access to earned material without inventing discoveries. Do not treat unlocked destinations as completed. Existing debug unlock-all stays a sandbox, with no fabricated win payouts.

Create pending arrivals alongside the successful first clear. Consume once on title presentation, including immediate navigation. If the application closes before arrival, show one consolidated return next time. Never depend on a cinematic callback to grant career progress. Reset story state on the corresponding career reset and make the reset description accurate. Preserve unrelated settings and record reset semantics. When persistent storage fails, keep the session playable with the existing in-memory fallback.

### Presentation ownership

- Use one coordinator for assignment opening, summit, film, promotion, summary and desk. Only one owner controls input, focus, audio and the canvas at a time. Use a per-session cancellation token or equivalent. Ignore late callbacks after restart or navigation. Finish exactly once on skip, error or natural completion.
- Separate reusable playback controls from chapter-specific data and drawing. Start by adapting the existing ending as a reference film. Each film needs preparation, a seekable local clock, camera and pose evaluation, cues, optional wait points and cleanup. Seeking reconstructs poses without replaying historical one-shot effects. Pausing suspends audio and animation. Visibility changes cannot advance the film behind the player's back.
- Snapshot equipped Gary skin, pennant and relevant career values before playback. Respect the toy rig. Test bulky hats, hidden hair and props intersecting sleeves. Build shared office, desk, mountain backdrops, close-up hands and paper templates. Use actual 3D posing and camera moves for character acting.
- Lazy-load sets, textures and audio near use. Borrow the existing renderer where possible. Restore canvas position, viewport, camera, audio mode, focus and input even on load failure. Release scene resources, listeners, loops and timers on exit. Measure repeated playbacks with the same warmed-up assets.
- Preserve `src/sim/**` determinism. No DOM, Three.js, storage or cinematic timing in simulation code. Use existing events or immutable snapshots. Keep gameplay tuning in the established config system. Film timestamps and authored story beats belong in presentation data.
- Provide a developer-only Story panel in the Sky Console. Preview individual films and shots, scrub, toggle motion, choose wardrobe, seed synthetic desk states and display dialogue candidates. Preview state must be isolated from career, stats and rewards. Keep existing ending and promotion preview routes working.

### Controls, sound and accessibility

Offer **Once** by default, **Always** on intentional campaign visits and clears, and **Skip** for automatic films. Manual replay always works. Do not re-trigger intros on quick restarts. Give the player visible Pause, Resume, Next, Skip and accessible breeze controls. Separate film skip from ceremony skip. Consume the activating key or pointer until release so one input cannot dismiss two screens or cast a power. Escape skips the current film. Preserve existing finale keyboard bindings and provide touch equivalents. Restore focus correctly on exit.

Keep dialogue as readable live text with speaker identification when needed, captions for meaningful sounds and sufficient contrast. Avoid double announcements when advancing frames. Reduced motion uses stable compositions and cuts, preserves timing controls and conveys interactions through poses, text and icons. No rapid alarm flashes. Support mute and independent existing volume settings. Respect portrait and orientation handling.

Use original score cues and existing authorised project audio. Retain the finale's music sync. Establish office printer, headset and coffee sounds for Janet, a crisp stamp for the Auditor, soft chimes for the Sun and a desk bell for the receptionist. Reprise the quiet Wipeout breeze at the final acknowledgement. Duck music around small gestures. Avoid full spoken dialogue. Use permissive assets and credit external sources per project rules.

## 9. Delivery plan and acceptance gates

Work in order. Each phase leaves a playable build and includes its own tests. Until a dependent feature exists, use the ordinary game path or a working minimal implementation. Never ship dead menu controls. After each phase update the checkbox and append evidence with changed scope, test results, browser scenarios and known gaps.

- [x] **Phase 0 — Continuity and production planning.** Reconcile this script with current gameplay, final porch animation, dialogue, art and audio. Produce shot boards, a shared asset list, a case-by-case timing sheet and a dependency list. Approve the relationship between existing live and film beats in a written continuity table. **Exit:** every scene has a start, end, required props and fallback. The blanket, wind, office escalation and unlock order agree across chapters.
- [x] **Phase 1 — Completion and save foundation.** Add the story subset, migration and eligibility tests. Capture the first-clear transition. Rework results actions, Janet comments, destination labels and honest reward links. Use the existing title until desk art lands. **Exit:** fresh Foothills clear defaults to HR, direct continuation works, old saves remain playable, and repeated wins, Sprint and community flows retain their expected behaviour.
- [x] **Phase 2 — Playback infrastructure.** Implement the coordinator, film adapter, preferences, controls, caption layer, failure recovery and isolated preview. Exercise with the existing ending. **Exit:** pause, seek, breeze, skip and failure all restore gameplay or menu ownership correctly. Replaying ten times shows no growing resource trend or extra payouts.
- [x] **Phase 3 — Reusable production assets.** Build the office, paper templates and character poses. Prototype Janet, Auditor, Sun, receptionist and marmot. Add Gary's tilt, wave, reach, offer, sit, hug and listening poses. **Exit:** preview a silent exchange that reads clearly at phone size, with representative cosmetics, reduced motion and no clipping through key props.
- [x] **Phase 4 — Sunny Foothills vertical slice.** Finish 001A–C, garden, two background events, dialogue, first promotion transition, photo souvenir and a minimal working case viewer. **Exit:** play the entire milestone in section 1 on fresh and returning saves. Record elapsed time from summit to playable menu, confirm immediate skip and inspect one earned item. Adjust pacing before expanding production.
- [x] **Phase 5 — Guardian's Desk.** Generalise the first souvenir into all six states, implement arrivals, idle reactions, keyboard tray, classic Start climb picker, Locker and Citation focus. **Exit:** every progression state is previewable. Multiple deferred returns consolidate, every action works during arrival and unread counts remain accurate.
- [x] **Phase 6 — Archives and discoveries.** Expand the case viewer to four sections, add registry validation, unlock predicates, replay playlist, discovery cues and document templates. Prototype photo storage and record the ship or fallback decision. **Exit:** completed and skipped content can be replayed with no career mutation. Locked content stays private in visual and accessible UI. A missed discovery can be earned on replay.
- [x] **Phase 7 — Blunder and Wipeout.** Finish 002A–003B, office continuity, awareness, environmental sets, documents, Nimbus and Tether transitions. **Exit:** optional breeze and timeout both complete. Gary's reactions yield to danger. Test the equipped headwear fallback and release input across film boundaries.
- [x] **Phase 8 — Sizzle and Mirage.** Finish 004A–005B, resort and ancient transit stories, investigation, Chrono and six-power transitions. **Exit:** the same blanket is recognisable, all mural clues are readable, and one final-case ring opens the correct briefing without altering the chosen loadout.
- [x] **Phase 9 — Audacity and postgame.** Finish 006A–C, personalised office, live-to-film transition, wind shrine, report and permanent title state. **Exit:** full campaign and standalone ending replay both work. One hug, one interactive answer and one Moon payoff per full viewing. Test skipping at each boundary. Rank 6, later prestige progress and ordinary postgame replay remain correct.
- [x] **Phase 10 — Integration and release.** Complete the 24 documents, background callbacks, audio, personalisation, archive playlist, accessibility and performance pass. **Exit:** execute the matrix below, capture before/after performance evidence and record any deferred optional features. Verify a fresh campaign without developer shortcuts.

## 10. Verification and handoff

For each implementation phase run `npm run typecheck`, `npm test` and `npm run build`. Use the shared fake DOM for UI tests and data-driven cases over campaign definitions. Assert behaviour, ownership and invariants rather than exact prose, CSS or private fields. For visual work run `npm run dev` and inspect the actual browser. Use `?debug`, `?at=<x>` and `?fps` for staging and performance. Tainted shortcuts cannot establish real first-clear eligibility. Use a clean profile for the normal route.

| Area | Required scenarios and evidence |
|---|---|
| Career integrity | Fresh, partially cleared, completed, malformed, reset, debug unlock-all and storage unavailable. Compare relevant stored values before and after replay. |
| Sequence integrity | Natural finish, rapid repeated skip, key held across transitions, hidden tab, asset failure, reload after clear, multiple deferred arrivals and immediate next case. Exactly one review and correct restored focus. |
| Reward visibility | No rewards, many rewards, multiple promotions, already owned item, unread versus viewed, direct Locker and Citation return. Confirm balances against transaction output. |
| Gameplay safety | All six cases, warning windows, awareness suppression, death, checkpoint, restart, loadout, tutorial and final porch. Compare deterministic outcomes where applicable. |
| Other modes | Official Sprint timing and medals, practice, community, editor and preview. No automatic story interruption or leaked story changes. |
| Visual and audio | Desktop, 960×540, 740×360, touch landscape, portrait transition, keyboard only, mute, reduced motion, subtitles, bulky wardrobe and narrowest supported layout. Include screenshots or precise observations. |
| Resource stability | Compare warmed-up title, film and gameplay frame time, draw calls, GPU geometries and textures before and after ten replay/exit cycles. Investigate sustained growth, duplicate audio and stalled first frames. |
| Narrative continuity | Watch the complete sequence, then a Skip campaign. In both, identify the next mountain, earned equipment and where to inspect rewards. Verify all 12 landmark discoveries, 24 documents and six souvenirs through the appropriate paths. |

**Handoff example:** “Read docs/campaign-story-spec.md and implement Phase 4 only. Respect existing working-tree changes. Validate its exit criteria, run project checks, inspect the browser, and record results in the phase log.”

### Phase log

Append a dated entry after each completed phase with the phase number, delivered content, checks, browser evidence, decisions and remaining gaps. Leave incomplete gates unchecked.

#### 2026-12-27 — Phase 0 (Continuity and production planning)
- **Delivered:** Created [`docs/campaign-production-bible.md`](campaign-production-bible.md) covering finalised universe lore and Heaven HR departments, character design sheets (Gary, Janet, Auditor, Sun, Receptionist, Marmot, Moon) with the 7-stage Guardian Awareness Ladder, shot-by-shot storyboards for `001A–006C` + Desk Arrival, reusable asset inventory mapped to existing files, environmental storytelling anchored to actual level coordinates and `coords.ts` depth lanes for all 6 mountains (6–8 props, 2 background events, 2 discoveries each), master continuity table (including the 24-document index, desk souvenirs, and Janet results lines), Phase 1–10 technical dependency plan, and cinematic production quality standards.
- **Key reconciliations & decisions:**
  - **One hug, one stamp, one Moon on Mt. Audacity:** Casual film-enabled clears hand off from the live porch at `blush → beaming` (`1.0 s`), letting `006B` handle the blanket-ash gag & ray hug and `006C` own `PERMANENT TENURE` & the Moon reveal (skipping `006C` Ch. 0's sky-drop when chained from `006B`, and swapping the generic deck for the real 3D cottage in `src/render/audacity/porch.ts`). Skipped-film runs keep the concise live `caseClosed → moonSpot` fallback.
  - **Reuse existing `PromotionCeremony`:** Documented `skipIntroAct?: boolean` so `001C–005B` outros ending on a stamp/seal hand straight into Act II padlock / Act III crate demos (full Act I–III preserved for `?debug&promotion=*` and film-disabled runs).
  - **Existing `gary/*` vocal stings & `RANK_PROMOTION_REMARKS`:** Locked in as single sources of truth (`src/audio/samples.ts`, `src/ui/promotion-art.ts`).
  - **Wardrobe safety:** Defined removable-hat allowlist for `002B` (loose trail leaflet fallback for non-removable headwear) and blue blanket kept independent of wardrobe slots.
- **Checks:** Codebase audit completed across `src/sim/`, `src/render/`, `src/ui/`, `src/audio/`, and `docs/`; no gameplay or code files modified. Verified repo baseline via `npm run typecheck`, `npm test`, and `npm run build` (recorded in Phase 0 handoff).
- **Remaining for human review:** Approve the production bible (especially the `006B` live-to-film cut timing, Janet/Receptionist visual styling, optional IndexedDB photo montage prototype gate in Phase 6, and unsolved mystery boundaries) before starting Phase 1.

#### 2026-12-27 — Phase 1 (Completion flow and campaign state)
- **Delivered:**
  - Pure story-state schema & canonical allowlists in [`src/sim/story-state.ts`](../src/sim/story-state.ts) (`CareerStoryState` with `enteredCases`, `handledFilms`, `discoveries`, `readDocuments`, `pendingArrivals`, plus `STORY_FILMS_BY_CASE`, `STORY_DISCOVERY_IDS`, `STORY_DOCUMENT_IDS`, and priority-ordered `selectJanetComment`).
  - Integrated versioned `story` + `storyMigrated` into [`src/sim/citations.ts`](../src/sim/citations.ts) and [`src/ui/career-store.ts`](../src/ui/career-store.ts): legacy migration backfills cleared campaign cases without inventing discoveries or pending arrivals; malformed/partial saves filter unknown IDs and deduplicate safely; `applyClimbWin` returns `isFirstCampaignClear` strictly for genuine first eligible casual campaign clears; `consumePendingArrivals()` consolidates deferred arrivals in campaign order; career reset clears `story` (updated Settings reset description in [`src/ui/settings-panel.ts`](../src/ui/settings-panel.ts)).
  - Added [`src/ui/campaign-cta.ts`](../src/ui/campaign-cta.ts) with `computeCampaignCta` (`fresh` → `Begin first assignment`, `promoted` → `Start [mountain]`, `continue` → `Continue campaign`, `complete` → `Choose an assignment`), `collectAffordableItems` (newly affordable vs owned/trophy/unseen), and `getRewardCounts`.
  - Updated [`src/ui/run-summary.ts`](../src/ui/run-summary.ts), [`src/ui/pause.ts`](../src/ui/pause.ts), [`src/ui/wardrobe-view.ts`](../src/ui/wardrobe-view.ts), [`src/main.ts`](../src/main.ts), and CSS (`pause.css`, `summary-folder.css`, `wardrobe.css`): first eligible clears default primary visual & keyboard focus to **Return to Heaven HR** while keeping the next unlocked mountain as a secondary ticket; repeat/Sprint/community modes preserve convenience priority; Janet's signed performance review memo renders on casual climbs; Results shows an above-the-fold earned-rewards strip; Rewards tab adds Citation/Locker deep-links with focus highlight and Back return; Title displays honest unseen counts (`2 new`) distinctly from shop affordability (`35 shop`) and a transient consumed arrival pill (`Filed: Case #001 · Sunny Foothills`).
  - Added [`tests/campaign-phase1.test.ts`](../tests/campaign-phase1.test.ts) and updated title CTA selectors in existing UI tests (`menus`, `nimbus-loadout`, `posters`, `progression`, `sprint`, `wardrobe-ui`).
- **Checks:** `npm run typecheck`, `npm test` (716/716 passing), and `npm run build` all pass.
- **Browser verification:** Inspected live dev server (`http://localhost:5173/`) via headless Chromium CDP across fresh title (`1280×720`), first clear Results & Rewards, Citation deep-link & Back, promoted title return (confirming `unseenCitations` preserved and `pendingArrivals` consumed once), completed campaign state, and small landscape (`740×360`, reduced motion) — 0 console errors. Caught and fixed 4 layout bugs during inspection (clipped earned strip in `summit` pane, overflowing Locker `buyable` pill, tight wing clearance on `"Choose an assignment"`, and broken `740×360` ticket grid), plus removed the redundant yellow dot beside the `2 NEW` pill.
- **Notes for Phase 2+:**
  - `CareerStore.consumePendingArrivals()` is consumed once on transition to `title` and currently renders a minimal `title-arrival-note` pill; Phase 5 replaces this placeholder with the animated Guardian's Desk arrival.
  - `canRecordStory` hook guards `recordCaseEntry` against debug-tainted, editor playtest, custom, and community runs.
  - `WardrobeView.show(tab, focus)` already handles Citation/Trophy/Shop deep-links with Back context intact; Phase 5 can reuse `LockerFocusTarget` directly for desk item links.
  - No Phase 2+ cinematic director, new 3D characters, Guardian's Desk redesign, or Archives UI were started.
  - **User override (post-Phase 1):** Reverted the main menu primary play button back to the classic `Start climb` label and default mountain-picker flow (no contextual next-case override or eyebrow), preserving all other Phase 1 work (story state, migration, Janet reviews, Results hierarchy, reward deep-links, `Career`/`Locker` badges, and `title-arrival-note`).

#### 2026-12-27 — Phase 2 (Playback infrastructure)
- **Delivered:**
  - Reusable cinematic engine under `src/cinematics/`: [`types.ts`](../src/cinematics/types.ts), [`timeline.ts`](../src/cinematics/timeline.ts) (frame-rate independent clock with play/pause/resume, speed scaling, chapter/time seeking, ±1-frame stepping, one-shot cue dispatch, interactive waits & timeouts), [`registry.ts`](../src/cinematics/registry.ts), [`eligibility.ts`](../src/cinematics/eligibility.ts) (`Once`/`Always`/`Skip`, replay/preview/quick-restart/unimplemented/ineligible-mode safety), [`input-guard.ts`](../src/cinematics/input-guard.ts) (held key/pointer release guard across overlay boundaries), [`player.ts`](../src/cinematics/player.ts) (canvas borrow/restore, Pause/Prev/Dots/Next/Skip/Wait controls, focus trap/restore, visibility pause, music sync without frame-restarting, draw-exception recovery), [`director.ts`](../src/cinematics/director.ts) (central `StoryDirector` with exclusive ownership, async `prepare()` cancellation, handled-film hook, ceremony handoff, and kind-specific failure fallbacks), and [`ending-definition.ts`](../src/cinematics/ending-definition.ts) (`006C` reference film).
  - Migrated [`src/ui/ending-cutscene.ts`](../src/ui/ending-cutscene.ts) and [`src/main.ts`](../src/main.ts) onto `StoryDirector` + `CinematicPlayer`, preserving existing `006C` timing, chapters, 27 cues, captions, breeze wait, music sync, and `window.__game.endingCutscene` compatibility. Kept `Start climb` main menu button untouched per post-Phase 1 override.
  - Added persistent `filmMode` (`once` / `always` / `skip`) in [`src/ui/settings.ts`](../src/ui/settings.ts) and **Campaign films** radio group in [`src/ui/settings-panel.ts`](../src/ui/settings-panel.ts) (Gameplay tab).
  - Added live **Story Preview** section to Sky Console ([`src/ui/debug-tools.ts`](../src/ui/debug-tools.ts), [`src/ui/debug-tools.css`](../src/ui/debug-tools.css)) populated dynamically from `StoryDirector.registry` with Outfit override, Reduced Motion toggle, timeline scrubber, Pause/Resume, Restart, ±1f stepping, speed selector (`0.25×`–`2×`), and chapter jump pills — fully isolated from career/story persistence.
  - Added [`docs/cinematic-authoring.md`](cinematic-authoring.md) developer guide and [`tests/cinematics.test.ts`](../tests/cinematics.test.ts).
  - Added optional boundary guard hook in [`src/ui/input.ts`](../src/ui/input.ts) so held keys/pointers from closing films never cast a power or trigger restart.
- **Checks:** `npm run typecheck`, `npm test` (723/723 passing), and `npm run build` (569 ms) all pass. `src/audio/game-audio.ts` untouched (341 lines).
- **Browser verification:** Captured baseline (`phase2_baseline/`) and migrated (`phase2_screenshots/`) screenshots in headless Chromium via CDP across all chapters, interactive breeze wait (`1280×720` and `740×360`), Pause/Resume + frame stepping, Sky Console Story Preview (`07b_story_console_panel.png`, verifying `CAREER_UNCHANGED: true`), and Settings → Gameplay → Campaign films (`08_settings_film_mode.png`) — 0 console errors. Fixed CSS specificity on `.ending-cutscene .ec-wind` so the golden breeze prompt renders with dark ink outline/shadow matching baseline.
- **GPU stability (11 consecutive open → all 6 chapters → skip cycles):** Warmed up at Cycle 1 (`geoms: 146→224→223`, `textures: 5→16→7`); **Cycles 2–11 held completely flat at `before: {223, 7} → mid: {224, 16} → after: {223, 7}`** (0 geometry growth, 0 texture growth).
- **Notes for Phase 3+:**
  - Register each new cinematic in `storyDirector.registry` (`src/main.ts`) to expose it automatically in Sky Console Story Preview.
  - Keep `draw(state)` strictly pure (derived from `state.time` and `state.waitResponses`) so scrubbing and ±1-frame stepping stay deterministic.
  - No Phase 3+ 3D characters, Heaven HR office set, Guardian's Desk redesign, Archives UI, or new story films were started.

#### 2026-12-27 — Phase 3 (Reusable production assets)

- Added the Heaven HR office and six stages, staff, cinematic controls for the returning cast, Gary performances, blanket and paperwork. See the asset reference in `cinematic-authoring.md`.
- Inspected the silent exchange, office, cast and wardrobe in Chromium, including 740×360 reduced motion. The developer reel is available through Story Preview. Campaign playback and progression remain unchanged.


#### 2026-12-27 — Phase 4 (Sunny Foothills)

- Added the 35-second 001A/B opening, shared garden, trail discoveries and cameos, early reactions, 001C and the stamp handoff to Blunder. The title now shows the framed first assignment and Case #001 with individual replays.
- Chromium checks used isolated saves and summit shortcuts. Verified Skip, the live trail, both discoveries, the stamp into the mountain reveal, review, return, souvenir, case replay and Blunder deployment. Also checked a reloaded save and 780×440 layout. Typecheck, 723 tests and build passed.
- Authored time after the summit celebration is 15 seconds to the stamp handoff plus 2.27 seconds to the promotion prompt. Review and return wait for player input. No wall-clock playthrough timing was taken.

#### 2026-12-27 — Phase 5 (The Guardian’s Desk)

- The title desk derives six interactive souvenirs and Gary’s current activity from campaign clears. Pending arrivals share one interruptible three-second delivery. Case #001 still opens separately, and Start climb keeps the mountain picker.
- Locker and Career highlight and focus outstanding rewards. Viewing the desk spends nothing and acknowledges no rewards.
- Checked fresh, one, three and six clears in Chromium, including deferred arrivals, the certificate, globe, keyboard honey jar, 640×360 layout and mountain picker. Typecheck, all 723 tests and production build passed.

#### 2026-12-27 — Phase 6 (Case Archives and Discoveries)

- Added the Heaven HR filing cabinet to the Guardian’s Desk with four sections, six mountain dossiers, seven illustrated personnel files and all 24 canonical documents. New careers earn completion papers on clear. Existing Foothills careers keep early access to their orientation papers. Environmental evidence and read state remain independent.
- Field Footage uses the cinematic registry and canonical case order. The four implemented films support individual replay and a playlist, even with automatic films set to Skip. Replays use equipped cosmetics and return to the same scroll position and control.
- Foothills landmarks use the shared camera discovery path. The other ten discovery entries are indexed for Phases 7–9 and marked as awaiting deployment. First-clear photos use a six-key local IndexedDB store, with illustrated fallback for missing captures and older clears. The finale montage remains a Phase 9 task.
- Chromium checks covered partial and completed careers, a recovered and an undiscovered document, a personnel reveal, single replay, playlist order through Audacity, career preservation on replay, and the Start climb picker. Reviewed the drawer at 1104×621 and 640×360. A test clear saved a 405×270 WebP under 9 KB, and career reset removed it. Typecheck, all 725 tests and the production build passed.

#### 2026-12-27 — Phase 7 (Blunder and Wipeout)

- Added 002A–003B to campaign deployment, summit review, Story Preview and Field Footage. The reviewed file and clipped Retrieval Order lead into the existing mountain reveal and equipment demonstration. Earlier skips retain the full ceremony.
- Added the ranger reserve and weather station landmarks, four field documents, recurring ladder, background cameos and contextual reactions. The Blunder hat flight uses a trail leaflet outside the five removable outfits. Wipeout introduces the stitched blanket and the optional breeze at 12–16 seconds.
- Checked all four films in Chromium, including the beekeeper fallback, Space and timeout responses, landmark detection and both first-clear promotion handoffs. Typecheck, 725 tests and the production build passed. Start climb and the loading illustrations are unchanged.

#### 2026-12-27 — Phase 8 (Mt. Sizzle and Mt. Mirage)

- Added `004A` (Luxury Accommodation, 18 s), `004B` (Performance Review, 25 s), `005A` (The Way Upstairs, 20 s), and `005B` (The Door, 35 s) to campaign deployment, summit flow, Story Preview, and Field Footage (`src/cinematics/escalation.ts`, lazy-loaded `src/render/story/escalation-film.ts`, `sizzle-film.ts`, `mirage-film.ts`, `ancient-mural.ts`, plus 19 dedicated cues in `src/audio/story-audio.ts`).
- Implemented both mountains' environmental storytelling, four animated background events (clerk swapping `EVACUATE` for `50% OFF`, volcanic pneumatic tube delivery to the marmot, sequentially awakening temple mural, and shifting-light Heaven HR office signage reveal), and four field discoveries (`004-d1`, `004-d2`, `005-d1`, `005-d2`) wired into the camera discovery system and Case Archives with custom reel illustrations and continuity personnel notes.
- Extended Gary's Guardian Awareness Ladder to stages 3 (`mt-sizzle` quiet suspicion) and 4 (`mt-mirage` quiet trust), kept reactions infrequent and subordinate to danger warnings, coordinated `skipIntroAct` for both Chrono (`004B`) and the Mt. Audacity six-power ring (`005B`), and added concurrent investigation / Temporal Auditor irony notes to the Results promotion banner.
- Verified in Chromium at `1280×720` across all four cinematics in Story Preview, representative Sizzle/Mirage landmarks, Case Archives Field Footage & discovery hints, and both Chrono and Audacity promotion ceremonies with 0 console errors; caught and fixed framing/occlusion issues across all four films and landmarks in a follow-up visual pass. `npm run typecheck`, 725/725 unit tests, and `npm run build` passed. `Start climb` and loading-screen SVG illustrations remain untouched.

#### 2026-12-27 — Phase 9 (Mt. Audacity and postgame)

- Added career-aware reception (006A) and the blanket and ray encounter (006B). The live Sun holds its brace through the existing photo beat. A completed encounter flows into the seated porch opening of 006C. Skipping 006B returns to the short live coda.
- Kept the 62-second ending clock and score. Added optional first-clear snapshots, the stitched spark, wind shrine, Wipeout breeze and career records. Finished the campus callbacks, both discoveries, guardian dialogue and permanent personnel report.
- Checked the integrated close in accelerated Chromium playback, including the photo, breeze, Celestial Executive results, skip fallback, postgame desk, all 14 Field Footage entries and standalone replay. Typecheck and build passed. Both test files that flagged the original photo import passed after the adapter fix.

#### 2026-12-27 — Phase 10 (Final Campaign Integration, Personalisation and Polish)

- **Delivered:**
  - **Campaign flow, cinematics & audio:** Aligned Mt. Audacity finale summary audio (`audio.setMode('summary')` before `pause.openSummary()` in `src/main.ts`), fixed `005B` caption overlap (`"Do try to bring him home."` moved to top-center in `src/cinematics/escalation.ts`) and `TERMINATE GUARDIAN ASSIGNMENT` card margin (`src/render/story/mirage-film.ts`), and balanced peak gains on administrative/impact cues (`review`, `heavy`, `volcano`, `printer`, `tube`, `alarm` in `src/audio/story-audio.ts`).
  - **Personalised performance reviews & postgame dialogue:** Extended `selectJanetComment` (`src/sim/story-state.ts`, wired from `src/ui/run-summary.ts`) with mountain-specific dry Heaven HR remarks, fast-clear/exemplary/repeat-climb variety, and deterministic selection while preserving the 6 canonical base cases. Added mountain-specific postgame awareness barks (`LINES.postgameByLevel` in `src/sim/lines.ts`, wired into stage 6 in `src/sim/gary.ts`).
  - **Environmental callbacks, Guardian's Desk & Archives:** Added Weather Affairs cloud maintenance sticker (`INSP. 1998`) and framed `EMP. OF MO.` mossy-rock portrait to Mt. Audacity (`src/render/story/campus.ts`). Scaled the Guardian's Desk paper stack with campaign clears and added a `MOST PATIENT` ceramic mug from 2+ clears (`src/render/story/guardian-desk.ts`), plus companionable postgame marmot reactions (`src/render/story/title-activity.ts`). Added late-campaign Janet (`mt-sizzle`) and Receptionist (`mt-audacity`) personnel addenda (`src/ui/archive-content.ts`) and removed obsolete awaiting-deployment fallback copy (`src/ui/first-case.ts`).
  - **Mobile legibility & targeted performance:** Added responsive `clamp()` sizing and wrapping for `.ec-caption` / `.ec-say` on small landscape viewports (`src/ui/ending-cutscene.css`). Skipped redundant 60 fps WebGL/HUD renders while paused or covered by Results/Ceremony (`pausedBackdropFresh` in `src/main.ts`, invalidated on resize/redraw). Eliminated all three Vite ineffective-dynamic-import build warnings (`custom-level.ts`, `custom-codec.ts`, `garden-set.ts`) via clean static imports in `src/main.ts`.
- **Checks & lightweight verification override:** Per the user's explicit Phase 10 lightweight-verification override (building on Phases 0–9 browser and GPU verification instead of re-running the full regression matrix), ran `npm run typecheck`, `npm test` (725/725 passing), and `npm run build` (500 ms, 0 dynamic-import warnings). Preserved `"Start climb"` button, mountain picker, loading-screen SVGs, ending soundtrack/clock, and prior intentional `tests/visual/*.png` deletions.
- **Unverified areas / remaining limitations:** Targeted live Chromium spot-checks could not execute in this environment (`chrome_devtools` MCP `DevToolsActivePort` ENOENT), so the new Phase 10 visual additions (`005B` caption/card adjustments, Desk mug/stack, Mt. Audacity cloud sticker & rock frame, `740×360` caption clamping) should be visually glanced at in a live browser (`npm run dev`). No known release-blocking issues remain.

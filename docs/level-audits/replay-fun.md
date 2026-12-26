# Where did Gary go on fast runs?

Playtest notes, 2026-12-26. Headless simulation of the working tree, including the local mountain revisions. These runs measure what a strategy rewards. Only players can tell us whether it feels good.

## The trade a returning player makes

The joke has three beats. Gary spots something, reveals his spectacularly bad plan, and gives you a reason to intervene. A skilled player can spend much of a climb pushing him along before he gets to the second beat. That saves a lot of time even in Casual.

| Mountain | Reactive → momentum time | Gary's lure shouts | Momentum gusts / all casts | Of those gusts, open-ground boosts |
|---|---:|---:|---:|---:|
| Foothills | 81 → 52 s | 8 → 5 | 35 / 37 | 32 |
| Blunder | 106 → 75 s | 14 → 9 | 40 / 49 | 38 |
| Wipeout | 113 → 76 s | 10 → 8 | 39 / 44 | 37 |
| Sizzle | 75 → 43 s | 9 → 6 | 21 / 32 | 10 |
| Mirage | 119 → 72 s | 9 → 3 | 48 / 53 | 40 |
| Audacity | 114 → 56 s | 15 → 5 | 49 / 50 | 41 |

Single matched Casual runs, seed 1, default kits. Reproduce the routes with `npm run bot -- 600 1 --level=mt-blunder --report` and add `--momentum`. Temporary instrumentation counted changes to Sim.lastPower, entries to the grounded upLift cast branch, and garySpeak events with cue 'lure'. These count utterances, including repeats, without measuring how long they remain readable. Open-ground means the bot saw no imminent threat by its own rules. A boost can still help clear the next obstacle. Foothills momentum incurred two deaths and Mirage one. All other table runs finished cleanly.

Sizzle is an interesting comparison. The bot beats its reactive time by 32 seconds while still using 11 non-gust powers. With Blunder it saves almost exactly as much time but spends 38 gestures just boosting. And taking it slow has costs too. Across seeds 1–5 the worst reactive stretches without gaining another 35 px reached 10.85 s on Blunder and 12.97 s on Wipeout. That includes recovering lost ground and excludes prayer.

## Could a metronome play?

I tried a deliberately oblivious strategy on 5f54e0f (before the momentum overhaul), 9aef0dd and the working tree. Tick a fresh Sim for up to 180 s. Starting after tick one, every 90 ticks while alive with at least 24.8 Faith, gust from (Gary.x − 45, Gary.y + 10) by (+220, −lift). Hold lift constant for the entire climb. No hazard targeting, other powers or recovery logic. Sprint uses each version's default Sprint seed. Casual uses seed 1.

| Wipeout Sprint | Lift 55 | Lift 100 | Lift 145 |
|---|---:|---:|---:|
| 5f54e0f | timeout | timeout | 61 s, 1 death |
| 9aef0dd | 39 s, clean | 37 s, clean | 36 s, clean |
| Working tree | 41 s, clean | 36 s, clean | 38 s, clean |

On current Audacity, lift 145 finished Casual in 58 s and Sprint in 47 s without dying. On current Blunder, Sizzle and Mirage none of the three angles finished Sprint within the cap. The problem varies by mountain. This small sample doesn't measure optimal routes or human difficulty.

The Wipeout change was already present at 9aef0dd. Layout and physics changed together. The working tree also lets a non-dazing gust above the scramble threshold cancel notice or obsession (src/sim/synergies.ts), with 2.5 seconds of disinterest. That makes one gesture do two jobs, but cannot explain the earlier result on its own.

Waiting longer between pushes isn't a reliable fix. Changing only the bot's ground boost threshold from 5.6 to 3 px/tick took Foothills from 52 to 26 seconds clean, but Wipeout went from 76 to 143 seconds and needed 99 ground boosts. Timing alters which encounters you run into.

## First experiment

Use Wipeout for a small alternate route test. Keep the fast ice approach. Put a clearly visible geyser landing ahead where one timed launch can carry Gary through the next stretch faster than repeated forward swipes. Give the low route a short, recoverable Gary mistake and a funny reaction. Preserve the ability to improvise a gust save. Watch whether players start looking ahead to aim for the landing, and whether they can recall what Gary tried to do.

Compare with Sizzle in short, counterbalanced sessions with returning and fresh players. Try a timed climb and a rescue-only climb on each. Ask which moment they'd replay and when they felt they were just waiting or swiping. If returning players enjoy the rescue runs again, prioritize the fast route. If both groups tire at the same stretch, inspect that encounter. If only veterans feel flat across all variants, familiarity is a stronger candidate. Avoid a global gust cooldown while slow sections still drag.

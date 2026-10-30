# Gate scoring (D25)

Fill this in once, after all three stranger sessions, from the observation sheets and recordings. Copy it to `docs/playtest/sessions/gate.md`.

## The rule

From [13-prototype-brief.md](../../planning/game-design/13-prototype-brief.md) and D25:

| Outcome | Condition | Next |
|---|---|---|
| **Go** | 2 of 3 strangers dash-smash unprompted **and** start a second run to see what changed | Build the M2 slice (village + forest) |
| **Pivot** | Only one of the two happens | Fix the weak half (feel, or how visible the change is), then re-test with **new** strangers |
| **Stop** | Neither happens | Rethink the core before building more |

How to read it (Adam's call, fixed before session 1): **score each half on its own.** A half passes when at least 2 of the 3 strangers show it; they don't have to be the same two strangers for both halves.

- **Go:** both halves pass.
- **Pivot:** one half passes. The half that failed is the weak half.
- **Stop:** neither half passes.

## Definitions

**A. Dash-smash unprompted.** At least one bout of dashing or smashing that nothing in the game required, before any hint from you. Signs: dashing around open space, smashing pots that aren't in the way, going back to smash something already passed, doing it again and again, laughing while doing it.
- Doesn't count: smashing only what blocks the path, attacking only when an enemy is there, anything after you hinted at it.
- One clear bout is enough. Volume doesn't matter; intent does.

**B. Starts a second run to see what changed.** Two parts, both needed:
1. **Starts run 2.** After death and the generation card, the game shows a **"Continue as <heir>"** prompt and waits. Run 2 starts only when the stranger presses it (Adam's call). Pressing Continue is a yes; sitting at the prompt, closing the tab or saying they're done is a no. The export records the press and the time from death to it (`gate.continuePressed`, `gate.deathToContinueMs`; see [telemetry.md](telemetry.md)). If the file and the recording disagree, trust the recording.
2. **To see what changed.** Evidence that the change drew them: they went into a changed room on purpose (walked to its door tell, or went straight there after reading the inherited note), **or** they named a change, live or in answer to question 1 or 2.

**M2 (#34): B across runs 2 and 3.** Score B the same way, once for run 2 and once for run 3, and count a stranger for B when both runs show it (or run 2 does and they stopped before run 3). Cross-check with the export: `gate.runsThatLooked` against `gate.runsWithChanges`, and `gate.changedRoomsEnteredAfterTell` for entries that followed a tell. The M2 target is that every heir with changes enters one. Questions 4 and 5 count as evidence for part 2 when the answer names a change.

Pressing Continue but then ignoring every change, and saying something like "I just wanted to fight more", is a yes for 1 and a no for 2, so a **no** for B. Note it: that's strong evidence for half A instead.

## Worksheet

| | S1 | S2 | S3 |
|---|---|---|---|
| Valid stranger (roguelite player, doesn't know Adam, no hint about A or B) | | | |
| A. Dash-smash unprompted (yes / no) | | | |
| A. First time (mm:ss) and what | | | |
| B1. Pressed "Continue as <heir>" (yes / no) | | | |
| Death to Continue (s, `gate.deathToContinueMs`) | | | |
| B2. Went to look at a changed room, or named a change (yes / no) | | | |
| B2. Evidence (time, room, quote) | | | |
| **B. Run 2 to see what changed (yes / no)** | | | |

| Half | Count (of 3) | Passes (2+)? |
|---|---|---|
| A. Dash-smash | | |
| B. Run 2 for the change | | |

**Outcome:** go / pivot (weak half: A feel / B change visibility) / stop

**One-line evidence for the decision:** e.g. "A 3/3, B 1/3: two strangers died, kept playing, but walked past every door tell."

Designer run (doesn't count; for the record): A __ B __

## Worked examples

**1. Clear go.**
S1 dashes round the village square at 00:40 and smashes every pot, A yes. Dies at 07:10, reads the note, walks to the caved-in corridor: "oh, that's where I died!" B yes.
S2 smashes pots on the way, then goes back for the ones by the house, A yes. Dies, plays on, ignores the tells, says "I wanted to get further." B no.
S3 dashes for fun in the first corridor, A yes. After dying goes straight to the flooded room, B yes.
A 3/3 passes, B 2/3 passes: **go**.

**2. Pivot on change visibility.**
All three dash-smash for fun, A 3/3. All three press Continue, but only S2 goes into a changed room; S1 and S3, asked what changed, say "nothing, I think?" B 1/3 fails. **Pivot**, weak half B: make the change louder (door tells, the note, the camera), then re-test with three new strangers.

**3. Different strangers for each half.**
S1 A yes, B no. S2 A no, B yes. S3 A yes, B yes. Only S3 shows both, but each half is scored on its own: A 2/3, B 2/3, **go**.

**4. Stop.**
Nobody plays with the dash or pots beyond what's needed (A 0/3). S1 never presses Continue; S2 and S3 press it but never look at a change (B 0/3). **Stop**: rethink the core before building more.

## Edge cases

| Situation | Score | Why |
|---|---|---|
| Dash-smashes only after an enemy appears, then keeps doing it after the enemy is dead | A yes, timestamp the after-enemy part | The enemy taught it; what counts is that they chose to keep doing it with no goal |
| Dash-smashes only while enemies are present | A no | Combat required it. Note it as a combat-feel positive |
| Smashes every pot because pots drop coins | A only if they smash some that aren't on the way or go back for them | Coins are a goal. Look for detours, repeats and play |
| You gave a hint ("try the other buttons") | Anything after the hint doesn't count for what the hint covered | It's no longer unprompted |
| Never dies in 30 min | B no; note it | The gate needs run 2. Difficulty problem for O12; consider it a tuning bug, not a verdict on the hook |
| Dies, sees the Continue prompt, says "I'm done" or waits it out | B no | They chose not to start run 2 |
| Presses Continue by accident (mashing through the card) and stops at once | B1 yes, B2 almost certainly no | Score what the rule says; note it so the prompt's timing can be checked |
| A bug blocks run 2 or wipes the save | Don't score B; run a replacement session | It's a test of the design, not of the bug |
| Names a change only after a follow-up prompt | B yes only if the follow-up was neutral (from the script) | A leading prompt contaminates it |
| Thinks something changed that didn't | B2 no, but quote it | Shows they were looking, which is useful for O8 |
| Turns out to know Adam, is a developer, or doesn't play roguelites | Don't score; recruit a replacement | D24 asks for strangers who play roguelites |
| A fourth or fifth session is run | Score the first three valid ones; extras go in notes | The rule is "2 of 3" |

## Also measure

These don't change the outcome, but record them with it.

### Agent leverage (O1)

Director hours in against features shipped and tested. Assumed ~100x (D1).

| | Value |
|---|---|
| Director hours on M1 (build direction, review, curation, this kit, recruiting, sessions) | |
| Features shipped and tested (issues closed with green CI; count M1 issues and Playwright tests) | |
| Agent hours (estimate from agent sessions) | |
| Leverage (agent hours / director hours) | |

Then re-run the throughput check in [03-macro-structure.md](../../planning/game-design/03-macro-structure.md): ~210 room-states at ~10 director minutes each, plus systems, feel, playtests and ~40% overhead, against 150-300 available hours. If leverage is well below 100x, the plan drops to the small tier.

### Decisions per run (O9, P10-07)

Does a run with no build choices feel decision-free? From each sheet:

| | S1 | S2 | S3 |
|---|---|---|---|
| Push-or-bank moments seen (went home to bank, or chose to push on with a full pouch) | | | |
| Other choices seen (route, which door, fight or avoid) | | | |
| Said anything like "nothing to choose", "samey", "what do I spend this on"? | | | |

If runs look decision-free, O9 (Hades-style boons) comes back for M2.

### Input latency

Target: under 50 ms from input to visible response. Screen shares add their own delay, so don't measure it from the session recordings. Telemetry doesn't record it. Use the player system's Playwright e2e check (asserts under 50 ms), or film the controller and screen together with a phone in slow motion (240 fps: 12 frames is 50 ms) on the itch.io build.

| Device | Input | Measured (ms) | Pass? |
|---|---|---|---|
| | | | |

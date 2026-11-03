# Observation sheet

Copy this file once per session to `docs/playtest/sessions/S<n>.md` (S1, S2, S3; D for the designer run). No names, handles or contact details in the repo.

Timestamps are minutes:seconds from `00:00`, the moment the page loaded. Write what they did, not what you think it means; interpretation goes in the last section.

## Session

| | |
|---|---|
| Session | S_ |
| Date | |
| Build (commit or itch.io version) | |
| Input | gamepad / keyboard and mouse |
| Browser and OS | |
| Recorded | yes / no (consent given at __:__) |
| Plays roguelites (which ones, in their words) | |
| Knows Adam? | no (if yes, the session doesn't score) |
| Stopped at | __:__ because: they chose to / 30 min / crash |
| Hints given | none / __:__ "…" |
| Director minutes (prep + call + notes) | |

## Gate check

Fill these in during play. The definitions are in [gate-scoring.md](gate-scoring.md).

### A. Dash-smash unprompted

| | |
|---|---|
| Happened? | yes / no / unclear |
| First time | __:__ |
| What it looked like | e.g. "dashed in circles round the square, then went back and smashed the pots by the house" |
| Was anything requiring it? (enemy present, blocked path, a hint) | |
| How many separate times | |

### B. Run 2

| | |
|---|---|
| Died (first death) at | __:__ |
| What they said about changes after death (live, before the questions) | |
| Pressed "Continue as <heir>"? | yes / no |
| Time from death to Continue | __ s (death __:__, Continue __:__) |
| What they did at the prompt (read the card, waited, pressed at once) | |
| Did they go and look at a changed room? | yes / no |
| Which room, and how did they get there | e.g. "saw the flooded tell at the door, went straight in" |
| Did they say it was changed, in their words? | |

### C. M2: the forest across generations

| | |
|---|---|
| Route at the woodcutter camp (run 1 / 2 / 3) | A (fallen oak) or B (hunters' blind) each time |
| Run 2: entered a changed forest room? | yes / no; which, and was the tell on screen first |
| Run 3: entered a changed forest room? | yes / no; which |
| Read the heir's note at the inherited chest? | run 2 yes / no, run 3 yes / no |
| Found and used the Ember spell (Cast) unprompted? | __:__, what they cast at first |
| Grandfather's chest (old shrine) | gen 1 kneel noticed? gen 3 opened? Their words at the moment |
| The Old Stag | reached? __:__; when it knelt: walked away (spared) / struck (slain) / unclear. Did it look deliberate? |
| Walked the woodcutter shortcut home (gen 2+)? | yes / no |

## Timeline

One row per moment worth noting. Use the tag column so the scoring pass is fast.

Tags: `DS` dash-smash for its own sake · `CONF` confusion · `JOY` delight · `DEATH` · `RUN` run started · `CHG` reacts to a changed room · `INH` opens the inherited chest or reads the note · `BANK` banks loot · `HINT` you helped · `BUG`

| Time | Tag | What happened | What they said |
|---|---|---|---|
| 00:00 | RUN | Page loaded | |
| | | | |
| | | | |
| | | | |

## Confusion points

Where they stopped, backtracked, asked a question or did something the game didn't expect.

| Time | Where | What they tried | How long until they got past it |
|---|---|---|---|
| | | | |

## Delight moments

Laughs, "oh nice", leaning in, repeating something on purpose.

| Time | What triggered it | Their reaction |
|---|---|---|
| | | |

## The three questions

Word for word, in order. Mark any follow-up you used.

1. What did you think changed after you died?
   >
2. Why did you (or didn't you) start another run?
   >
3. What was the most fun thing you did?
   >
4. (M2) Tell me about where you went in your later runs, and why.
   >
5. (M2) Was there anything you went back to see?
   >
6. (O9) During a run, did you feel you had choices to make, or not really?
   >

## Quotes

The best lines, word for word, with times. These are the evidence for O8 (does the hook land with strangers).

- __:__ "…"

## Telemetry export

The game logs each run locally (length, death spot, loot carried vs banked, rooms visited, whether run 2 started). The export steps and file format are in [telemetry.md](telemetry.md).

1. Before the three questions, read this out: "Press F8 (or Pause > Export telemetry). A file named `ana-telemetry-<date>.json` downloads; send it in the chat. If the download is blocked, Shift+F8 (or Pause > Copy telemetry) copies it so you can paste it instead." Details in [telemetry.md](telemetry.md).
2. Save it as `docs/playtest/sessions/S<n>-telemetry.json`. Open it and remove anything that identifies them, if anything does.
3. Cross-check against your notes and fill in from the file:

| From telemetry | Value |
|---|---|
| Runs started | |
| Run 1 length | |
| Death spot (room) | |
| Loot carried vs banked | |
| Rooms visited in run 2 | |
| Continue pressed (`gate.continuePressed`) | yes / no |
| Death to Continue (`gate.deathToContinueMs`) | |
| Stopped at the prompt (`gate.endedWithoutContinue`) | yes / no |
| Played into a room after Continue (`gate.secondRunEngaged`, supporting only) | yes / no |
| Changed rooms entered | |
| Banks and push-ons per run (`gate.decisionsPerRun`) | |
| Route picks per run (`gate.routePicksPerRun`) | |
| Fights skipped per run (`gate.fightsSkippedPerRun`) | |
| All choices per run (`gate.choicesPerRun`) | |

If your notes and the file disagree, trust the recording, and note the mismatch here for the telemetry owner ([#9](https://github.com/adamsilverstein/a-new-adventure/issues/9)).

## Notes and interpretation

Afterwards, within the hour. What do you think was going on, and what would you change? Keep this separate from what you saw.

-

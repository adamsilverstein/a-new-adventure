# Telemetry - owner #9

The game logs every run in the player's own browser (localStorage key `ana:telemetry`, the last 30 sessions). Nothing is sent anywhere. A player exports it as one JSON file and sends it to you. It holds no personal data: a random session id, the kingdom slot name, the seed, and game events.

Code and contract: [`src/systems/telemetry/`](../../src/systems/telemetry/README.md).

## Getting the export from a player

Ask them, before the post-session questions:

> Press **F8**. A file called `ana-telemetry-...json` downloads. Send it to me in the chat.

If the download is blocked: **Shift+F8** copies the same JSON to the clipboard; ask them to paste it into the chat. The pause menu also has an export item (hud/, [#8](https://github.com/adamsilverstein/a-new-adventure/issues/8)).

Save it as `docs/playtest/sessions/S<n>-telemetry.json`. The file has every session from that browser; the **last** session is the one you watched.

For yourself: `__game.telemetry` in the browser console is the same object, live.

## Reading it for the gate

Each session has a `gate` block computed from its runs. It's a cross-check for your notes, not the verdict: "unprompted" and "to see what changed" need the recording ([gate-scoring.md](gate-scoring.md)).

| Gate question | Field | Reads as |
|---|---|---|
| A. Dash-smashed? | `gate.dashSmashed`, `gate.firstDashSmash` | Something broke during a dash or a dash strike. `msIntoSession` gives the time to find in the recording; then judge whether it was unprompted |
| B1. Chose to start run 2? | `gate.continuePressed` | **The B1 signal** (Adam's decision): after run 1's death they pressed "Continue as <heir>" |
| | `gate.deathToContinueMs` | Run 1 death to that press. A long wait at the prompt is worth finding in the recording |
| | `gate.endedWithoutContinue` | The session's last death was never followed by Continue: they stopped at the prompt |
| | `gate.secondRunEngaged` | Supporting: after Continue they took control (moved, dashed, attacked or interacted) **and** played into at least one room past the start room |
| | `gate.secondRunRoomsEntered` | Rooms entered after the village in run 2. 0 with input means they played but stayed in the village |
| | `gate.deathToSecondRunInputMs` | Run 1 death to their first input as the new heir, so it includes the wait at the Continue prompt. Continue to first input is this minus `deathToContinueMs` |
| | `gate.secondRunStarted` | A second run record exists. Follows Continue, so not a signal on its own |
| B2. Went to look? | `gate.wentToLook`, `gate.firstChangedRoomVisit` | A later heir entered a room that changed for their generation, and when. Check the recording for whether it was on purpose |
| O9 decisions | `gate.decisionsPerRun` | Mean banks plus push-ons per run. Near 0 suggests runs feel decision-free |

### Filling the observation sheet

| Sheet row | Where in the file |
|---|---|
| Runs started | `runCount` |
| Run 1 length | `runs[0].activeMs` (ms, pauses excluded) |
| Death spot (room) | `runs[0].death.roomId`, `.position`, `.killer` |
| Loot carried vs banked | `runs[0].loot.carriedAtEnd` vs `.banked` (`.lostToRelic` is what the relic took) |
| Rooms visited in run 2 | `runs[1].rooms[].roomId` |
| Run 2 started (file says) | `gate.continuePressed` (death to press: `gate.deathToContinueMs`) |

## Fields

All times are **active milliseconds**: wall clock minus time in the pause menu or with the tab hidden. `...Ms` fields inside a run count from that run's start.

### Top level

| Field | Meaning |
|---|---|
| `schema`, `version` | Always `ana-telemetry`, `1` |
| `exportedAt` | ISO time of the export |
| `sessions[]` | One per page load, oldest first |

### Session

| Field | Meaning |
|---|---|
| `sessionId` | Random |
| `startedAt`, `lastActiveAt` | ISO wall times. A closed tab's session ends at `lastActiveAt` |
| `kingdomId`, `seed` | Save slot and world seed |
| `activeMs`, `pausedMs` | Time played and time paused or hidden |
| `runCount`, `totalRunMs` | Number of runs and their summed `activeMs` |
| `gate` | See above |
| `runs[]` | In order |

### Run

| Field | Meaning |
|---|---|
| `runId`, `sessionRun` | Game's id; 1-based index in this session (2 = "run 2") |
| `generation`, `heir` | Which heir played it |
| `startedAt`, `endedAt` | ISO wall times |
| `activeMs`, `pausedMs` | Length played (to `run:ended`, so it includes the 2 s handoff after a death), time paused |
| `gameMs` | Simulation time from the game (slower with the game-speed assist) |
| `cause`, `abandoned` | `died`, `banked` or `quit`. `abandoned: true` means the tab closed mid-run |
| `introMs` | When the generation card finished (null with `skipIntro` or before hud/ reports it) |
| `firstInputMs` | First move, dash, attack or interact. Null: the heir was never played |
| `continued`, `deathToContinueMs` | For a run that ended in a death: whether "Continue as <heir>" was pressed (`false` = never pressed), and death to the press. `null` when the run didn't end in a death |
| `sincePreviousDeathMs` | Previous heir's death to this run's start. Run 2 waits for Continue, so this is about `deathToContinueMs` |
| `sincePreviousDeathToInputMs` | Previous heir's death to this run's first input |
| `death` | `roomId`, `position` (x, y, z metres), `msIntoRun`, `sourceId`, `killer` (enemy kind such as `rusher`, or the raw id), `coinsCarried` |
| `loot.picked` | Coins collected |
| `loot.banked`, `loot.bankVisits` | Coins banked, and how many times |
| `loot.carriedAtEnd` | Pouch when the run ended (at death, before the relic took it) |
| `loot.lostToRelic` | Coins left in a relic |
| `loot.spilled` | Coins knocked out by hits (they can be picked up again) |
| `loot.relicsRecovered[]` | `relicId`, `coins`, `fromGeneration`, `roomId` |
| `counts.smashes`, `.smashesByKind` | Breakables destroyed (`pot`, `crate`, `cracked-wall`, ...) |
| `counts.dashSmashes` | Of those, during a dash or within 250 ms after one |
| `counts.kills`, `.killsByKind` | Enemies killed |
| `counts.dashes`, `.attacks`, `.interacts` | Verb uses |
| `counts.hitsTaken`, `.heartsLost` | Hits on the heir and hearts lost (fractional with the damage assist) |
| `counts.chestsOpened`, `.wallsBroken` | Chests (including the inherited one) and cracked walls |
| `counts.inheritedChestOpened`, `.itemsGranted`, `.notesShown` | Did they take the heirloom and see the note |
| `rooms[]` | Every room entry in order: `roomId`, `stateId`, `changed` (state isn't `base`), `enteredMs`, `durationMs`, `pouchOnEntry` |
| `changedRooms` | Rooms the game changed for this generation |
| `changedRoomsEntered[]` | First entry into each, with `msIntoRun` |
| `decisions.banked` | Times the pouch went into the bank |
| `decisions.pushedOn` | Times they left the bank's room carrying coins |
| `decisions.returnedWithCoins` | Times they came back into it carrying coins |
| `distanceM` | Metres moved (teleports excluded) |
| `timeline[]` | Up to 400 notable events: `ms`, `type`, optional `roomId` and `detail`. Includes `dash-smash` and `input:first` markers |

## Example: a Go session, abridged

```json
{
  "runCount": 2,
  "gate": {
    "dashSmashed": true,
    "firstDashSmash": { "sessionRun": 1, "msIntoRun": 41200, "msIntoSession": 41200 },
    "continuePressed": true,
    "deathToContinueMs": 4300,
    "endedWithoutContinue": false,
    "secondRunStarted": true,
    "secondRunEngaged": true,
    "secondRunRoomsEntered": 4,
    "deathToSecondRunInputMs": 6100,
    "wentToLook": true,
    "firstChangedRoomVisit": { "sessionRun": 2, "roomId": "pot-corridor", "msIntoRun": 9800 },
    "decisionsPerRun": 1.5
  }
}
```

Read it as: first dash-smash 41 s in (find it in the recording and judge "unprompted"); after dying they pressed Continue 4 s later and were moving 6 s after the death; within 10 s of run 2 they walked into the collapsed pot corridor. Both halves look like a yes, pending the recording.

## Tuning difficulty

Across sessions, look at `death.roomId` and `death.killer` (where and what kills), `activeMs` per run (run length), `loot.carriedAtEnd` vs `loot.banked` (whether the bank is used and how much is at risk), and `rooms[].durationMs` (where people linger or get stuck).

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
| B2. Went to look? | `gate.wentToLook`, `gate.firstChangedRoomVisit` | A later heir entered a room that changed for their generation, and when. `sawTell: true` means they saw that room's tell first: within 6 m of its tell-board arm, or of its door tell's icon at least 1.5 s before walking in (every walk to a door passes the icon, so a straight walk-in doesn't count). Check the recording for whether it was on purpose |
| | `gate.runsWithChanges`, `gate.runsThatLooked` | Heirs who had changed rooms (generation 2+) and how many of them entered at least one. The M2 target is all of them |
| | `gate.changedRoomsOffered`, `.changedRoomsEntered`, `.changedRoomsEnteredAfterTell` | Every changed room offered across those heirs, how many were entered, and how many of those after the heir saw the tell. Entered-after-tell is a strong "went to look" signal |
| | `gate.foundPrize` | Going to look paid: some heir opened the prize chest in a room changed for their generation |
| | `gate.prizesOpenedInChangedRooms`, `gate.runsThatOpenedAPrize` | Prize chests (#116) opened in rooms changed for that heir's generation, and how many heirs opened at least one. Every changed forest state hides one, so opening it is the clearest sign of a deliberate detour |
| O9 decisions | `gate.decisionsPerRun` | Mean banks plus push-ons per run. Kept as it was so it compares with the AI1-AI3 exports. Near 0 suggests runs feel decision-free |
| | `gate.routePicksPerRun` | Mean route picks per run: exits taken from a fork room (3+ doors: village, back alley, well yard, forest edge, woodcutter camp, thorn maze), not counting going back the way they came. A barricaded door still counts as a door, so a fork with one door shut is still a fork here (#16) |
| | `gate.fightsSkippedPerRun` | Mean rooms left (not by dying) with enemies still alive. A swarm counts as one enemy. Guardians aren't counted, spared or fled: guardian/ spawns them as enemies, but their spare-or-slay is in `guardian.outcomes`. An enemy the heir never got near still counts, so check the recording for whether it was a choice (#16) |
| | `gate.choicesPerRun` | Banks, push-ons, route picks and skipped fights per run: every choice telemetry sees. Read it next to question 6 on the sheet; it counts choices made, not whether they felt like choices |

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
| `schema`, `version` | Always `ana-telemetry`; version `2` since M2 (M1's version 1 data still loads, with the M2 fields empty). One meaning changed: from version 2 a swarm is one kill in `counts.kills` (M1 had no swarms) |
| `exportedAt` | ISO time of the export |
| `sessions[]` | One per page load, oldest first |
| `targets[]` | The brief's difficulty targets checked against every run in the file. See [Difficulty targets](#difficulty-targets) |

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
| `introMs` | How long this heir's generation card was up, `generation:started` to `intro:finished`, in active ms. After a death the card shows before the Continue prompt, so the prompt wait is not in it (#214). Null with `skipIntro` or before hud/ reports it. Exports before #214 measured run start to the next `intro:finished`, so runs after the first carry the next heir's card plus the whole run |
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
| `counts.kills`, `.killsByKind` | Enemies killed. A swarm counts once, when its last critter dies, so one swarm of eight doesn't read as eight kills |
| `counts.swarmCritterKills` | Swarm critters killed, one by one |
| `counts.dashes`, `.attacks`, `.interacts` | Verb uses |
| `counts.hitsTaken`, `.heartsLost` | Hits on the heir and hearts lost (fractional with the damage assist) |
| `counts.chestsOpened`, `.wallsBroken` | Chests (including the inherited one) and cracked walls |
| `counts.inheritedChestOpened`, `.itemsGranted`, `.notesShown` | Did they take the heirloom and see the note |
| `counts.hitsByKind`, `.swarmHits` | Hits taken by the enemy kind behind them; swarm hits on their own |
| `rooms[]` | Every room entry in order: `roomId`, `stateId`, `changed` (state isn't `base`), `enteredMs`, `durationMs`, `pouchOnEntry`, `hitsTaken` |
| `changedRooms` | Rooms the game changed for this generation. After a reload mid-generation these come from the save, so the metric doesn't go blank |
| `changedRoomsEntered[]` | First entry into each, with `msIntoRun` and `sawTell` (near its tell-board arm, or near its door tell at least 1.5 s before walking in) |
| `prizeChests[]`, `prizesInChangedRooms` | Every prize chest (id `prize-...`) opened: `chestId`, `roomId`, `msIntoRun`, `changedThisGeneration`; and the count of those in rooms changed for this generation |
| `tellsSeen[]` | First time this run the heir stood within 6 m of each tell for a changed room: `via: 'door'` (measured at the icon world/ draws over the door) or `'board'` (an arm of the village tell board). `roomId` is the room behind the tell, `fromRoomId` where the heir stood |
| `magic.casts`, `.castsRefused` | Casts that fired, and Cast presses that didn't (today the only reason is the cooldown) |
| `magic.spellBursts`, `.spellKills`, `.spellSmashes` | Bolt bursts, and enemies and breakables whose last hit was a spell |
| `magic.finds[]`, `.findsBySource` | Every item granted: `itemId`, `source` (`inherited-chest`, `chest`, `shrine`, `stash`), `stack` (copies owned, when the granting system knows it), `roomId`, `msIntoRun`; and a count per source |
| `story.barks` | `bark:show` by channel (`bark`, `chronicle`): lines the player saw |
| `story.npcTalks`, `.storylets` | NPC conversations, storylets fired |
| `guardian.attempts`, `.encounters[]` | Times the heir met a guardian, with its disposition (`wary`, `hostile`, `friendly`) |
| `guardian.yielded`, `.outcomes[]` | Times it knelt, and how each encounter ended (`spared`, `slain`, `passed`) |
| `guardian.sealBroken` | The seal broke this run |
| `decisions.banked` | Times the pouch went into the bank |
| `decisions.pushedOn` | Times they left the bank's room carrying coins |
| `decisions.returnedWithCoins` | Times they came back into it carrying coins |
| `decisions.routePicks`, `.routes[]` | Exits taken from a fork room by a door other than the way in: `roomId` (the fork), `toRoomId`, `msIntoRun`. Also logged as `route` on the timeline |
| `decisions.fightsSkipped`, `.skipped[]` | Rooms left with enemies alive: `roomId`, `enemiesLeft` (swarms as one), `msIntoRun`. Also logged as `fight:skipped` on the timeline |
| `distanceM` | Metres moved (teleports excluded) |
| `timeline[]` | Up to 400 notable events: `ms`, `type`, optional `roomId` and `detail`. Includes `dash-smash`, `spell-kill`, `tell:seen`, `prize`, `route`, `fight:skipped` and `input:first` markers, and the guardian, seal, stash, NPC and storylet events |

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
    "decisionsPerRun": 1.5,
    "routePicksPerRun": 2,
    "fightsSkippedPerRun": 0.5,
    "choicesPerRun": 4
  }
}
```

Read it as: first dash-smash 41 s in (find it in the recording and judge "unprompted"); after dying they pressed Continue 4 s later and were moving 6 s after the death; within 10 s of run 2 they walked into the collapsed pot corridor. Both halves look like a yes, pending the recording.

## Difficulty targets

`targets[]` checks the brief's targets ([14-m2-brief.md](../../planning/game-design/14-m2-brief.md)) against every run in the file, oldest first. Each entry has `id`, `measure`, `target`, `value`, `met` and `detail` (what was counted). `met: null` means no data yet, not a miss.

| `id` | Target | How it's counted |
|---|---|---|
| `run-length` | Median 10-15 min | `activeMs` of runs that ended |
| `first-run-length` | At least 4 min | The first run in the file |
| `deaths-before-guardian` | 2-4 | Runs that died before the first run with a `guardian:encountered` |
| `bank-rate` | 40-70% | Ended runs that banked at least one coin |
| `relic-to-bank` | 1:3 to 1:1 | Coins lost to relics divided by coins banked |
| `forest-hits-first-visit` | 0.5-1.5 | Mean `rooms[].hitsTaken` over the first visit to each forest room, per kingdom |
| `changed-rooms-entered` | Every heir with changes | Ended runs with changed rooms that entered at least one |
| `guardian-outcomes` | Both spared and slain | Outcomes seen. A tester usually sees one; pool several testers' exports for this one |

Targets read one record per heir: a reload closes the open run as abandoned and the next page load starts the same heir again, so an abandoned run is joined to the next run of the same kingdom and generation (`heirRuns()`). Bank rate counts runs that banked at least one coin.

One browser is usually one tester, so the per-tester targets read straight from one file. For the cross-tester ones (guardian outcomes, and medians across people), pool the `runs` from every tester's file and run `difficultyTargets()` (`src/systems/telemetry/report.ts`) over them.

**Note (QA P10):** with the damage-taken assist at 0%, the heir takes no hits at all: no `player:damaged`, so `hitsTaken`, `hitsByKind` and the forest hits target read 0. Check `settings` in the recording before reading a 0 as "too easy".

## Tuning difficulty

Across sessions, look at `death.roomId` and `death.killer` (where and what kills), `activeMs` per run (run length), `loot.carriedAtEnd` vs `loot.banked` (whether the bank is used and how much is at risk), and `rooms[].durationMs` (where people linger or get stuck).

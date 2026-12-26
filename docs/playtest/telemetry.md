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
| `schema`, `version` | Always `ana-telemetry`; version `3` since M3a (version 1 and 2 data still loads, with the newer fields empty). Two meanings changed: from version 2 a swarm is one kill in `counts.kills` (M1 had no swarms), and from version 3 `story.npcTalks` counts only talks the player started (version 2 also counted the lines now in `story.npcReplies`) |
| `exportedAt` | ISO time of the export |
| `sessions[]` | One per page load, oldest first |
| `river` | The M3a counters summed over every heir in the file. See [The river (M3a)](#the-river-m3a) |
| `targets[]` | The briefs' difficulty targets checked against every run in the file. See [Difficulty targets](#difficulty-targets) |

### Session

| Field | Meaning |
|---|---|
| `sessionId` | Random |
| `startedAt`, `lastActiveAt` | ISO wall times. A closed tab's session ends at `lastActiveAt` |
| `kingdomId`, `seed` | Save slot and world seed |
| `activeMs`, `pausedMs` | Time played and time paused or hidden |
| `quality` | The renderer's quality step (#460): `devicePixelRatio` of the screen; `level` (0 full, 1 pixel ratio 1.5, 2 pixel ratio 1, 3 pixel ratio 1 and no shadows), `pixelRatio` and `shadows` where the session ended; `changes`, each step with `msIntoSession`, `sessionRun` (null between runs), the new level and `frameMs`, the 75th percentile frame time that moved it (null when pinned with `?quality=`). No changes means it held full quality. Absent in sessions recorded before #460. For the device pass (#431), the last `level` is where that device settled |
| `musicFailures` | Each time the music's code failed to load (#485): `msIntoSession`, `attempt` (1 to 3), `final` and the browser's `message`. Empty when the music loaded. A `final: true` entry means the rest of that session had no music, so a player's "it was quiet" has an answer. Absent in sessions recorded before #485 |
| `runCount`, `totalRunMs` | Number of runs and their summed `activeMs` |
| `gate` | See above |
| `runs[]` | In order |

### Run

| Field | Meaning |
|---|---|
| `runId`, `sessionRun` | Game's id; 1-based index in this session (2 = "run 2") |
| `generation`, `heir` | Which heir played it |
| `danger` | `start` and `end`: the kingdom's danger level (0 to 3, #569) as the run started and ended. Broken seals and major items raise it, and rooms hold more enemies. Compare hits per room only between runs at the same level. Null in runs recorded before it |
| `startedAt`, `endedAt` | ISO wall times |
| `activeMs`, `pausedMs` | Length played (to `run:ended`, so it includes the 2 s handoff after a death), time paused |
| `gameMs` | Simulation time from the game (slower with the game-speed assist) |
| `cause`, `abandoned` | `died`, `banked` or `quit`. `abandoned: true` means the tab closed mid-run |
| `introMs` | How long this heir's generation card was up, `generation:started` to `intro:finished`, in active ms. After a death the card shows before the Continue prompt, so the prompt wait is not in it (#214). Null with `skipIntro` or before hud/ reports it. Exports before #214 measured run start to the next `intro:finished`, so runs after the first carry the next heir's card plus the whole run |
| `firstInputMs` | First move, dash, attack or interact. Null: the heir was never played |
| `home` | Coming home for good (#589): `offeredMs` (when the fire was lit for them, or `null`), `asked`, `wentOn` (chose one more room), `stayed` (`null`, or when, with how many coins and which shield, 1 to 3) and `blowsTurned` by the shield this heir was given. Absent in older files |
| `continued`, `deathToContinueMs` | For a run that ended in a death, or by staying home (counted from that choice): whether "Continue as <heir>" was pressed (`false` = never pressed), and death to the press. `null` when the run didn't end in a death |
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
| `magic.finds[]`, `.findsBySource` | Every item granted: `itemId`, `source` (`inherited-chest`, `chest`, `shrine`, `stash`, `relic`, `gift`), `stack` (copies owned, when the granting system knows it), `roomId`, `msIntoRun`; and a count per source |
| `story.barks` | `bark:show` by channel (`bark`, `chronicle`): lines the player saw |
| `story.npcTalks`, `.talksByNpc` | Talks the player started: Talk pressed on an NPC's own prompt, in total and per NPC id. The line has to come in the same step as the press; one that came a step later would count as a reply |
| `story.npcReplies` | Lines an NPC spoke with no Talk press behind them: the troll answering a short pouch at the toll post, a spare, or handing over its gift |
| `story.storylets` | Storylets fired |
| `guardian.attempts`, `.encounters[]` | Times the heir met a guardian: `guardianId`, `roomId`, its disposition (`wary`, `hostile`, `friendly`), and `pouch`, the coins carried on arrival (for the troll, the pouch at the toll post) |
| `guardian.yielded`, `.outcomes[]` | Times it knelt, and how each encounter ended (`spared`, `slain`, `passed`, `paid`) |
| `guardian.sealBroken` | The seal broke this run |
| `guardian.fights[]` | Every fight, from the guardian's first wind-up or the heir's first blow: `guardianId`, `roomId`, `startedMs`, `kneelMs` (start to the kneel; null if it never knelt), `end` (`spared`, `slain`, `fled` when the heir left the room, `died`; null while open, or when the tab closed on it), `hitsTaken` and `heartsLost` (what it took off the heir), `blows` (hits the heir landed), `heartsAtKneel` and `maxHearts`. For the troll, `moves` counts clubs that came down (`slam`), the ones that missed and stuck (`stuck`), boulders (`lob`) and sweeps, and `landed` the hits on the heir per move (a slam's shockwave counts as the slam). Moves stop counting at the kneel |
| `guardian.tolls[]` | Tolls paid: `guardianId`, `coins`, `msIntoRun` |
| `guardian.tollsRefused[]` | Pay presses the pouch couldn't cover: `coins` asked, `pouch` held, `msIntoRun` |
| `guardian.results` | One result per guardian met, written when the run ends: the outcome, else `died` (the heir fell in its room), else `fled` (they left it standing, whether or not they fought). Empty for a run the tab closed on; the report fills it in when that heir's next page load ends |
| `river.route` | Ways across in the order the heir first set foot on them: `south-bank` (reed-shallows to toll-house), `islands` (stepping-stones to otter-holt), `ford` (old-ford) |
| `river.turn` | The river's turn at this heir's handoff: `kind` (`flood`, `silt`), the `rooms` it changed and `roomsEntered`, those the heir went into. Null when the river didn't turn |
| `river.waystonesLit`, `.waystoneUses[]` | Waystones lit this run, and each trip between two (`from`, `to`, `msIntoRun`) |
| `river.deflects` | `swatted` (a swing reached a bolt too early or off-line, so it was only knocked down), `returned` (bolts sent back) and `landed` (returned bolts that hit an enemy). Deflects tried are `swatted + returned`. Before the river opens every swing at a bolt is a swat |
| `river.perchedRooms`, `.firstPerchedMs` | Rooms entered whose state posts a perched caster, each once, and when the first was |
| `decisions.banked` | Times the pouch went into the bank |
| `decisions.pushedOn` | Times they left the bank's room carrying coins |
| `decisions.returnedWithCoins` | Times they came back into it carrying coins |
| `decisions.routePicks`, `.routes[]` | Exits taken from a fork room by a door other than the way in: `roomId` (the fork), `toRoomId`, `msIntoRun`. Also logged as `route` on the timeline |
| `decisions.fightsSkipped`, `.skipped[]` | Rooms left with enemies alive: `roomId`, `enemiesLeft` (swarms as one), `msIntoRun`. Also logged as `fight:skipped` on the timeline |
| `distanceM` | Metres moved (teleports excluded) |
| `timeline[]` | Up to 400 notable events: `ms`, `type`, optional `roomId` and `detail`. Includes `dash-smash`, `spell-kill`, `tell:seen`, `prize`, `route`, `fight:skipped`, `fight:started`, `toll:refused`, `deflect:landed`, `river:turn` and `input:first` markers, and the guardian, toll, seal, stash, waystone, deflect, NPC and storylet events |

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

## The river (M3a)

`river` at the top of the file sums the M3a counters over every heir in it (a reload's halves joined, as for the targets). Pool several testers' files for the M3a check.

| Field | Meaning |
|---|---|
| `riverRuns` | Heirs who entered at least one river room |
| `troll[]` | One row per heir who met the troll, oldest first: `generation`, `heir`, `disposition`, `result` (`spared`, `slain`, `paid`, `passed`, `fled`, `died`; null while the run is open), `pouchAtPost` (coins on first arriving), `tollPaid`, and that heir's `fights[]` |
| `trollResults` | Heirs per result |
| `toll` | Tolls `paid`, the `coins` they came to, and pay presses `refused` for a short pouch |
| `deflects` | `swatted`, `returned`, `landed`, plus `runsWithPerched` (heirs who entered a room with a perched caster) and `runsThatDeflected` (those of them who sent a bolt back) |
| `routes` | Heirs who set foot on the south bank, the islands and the ford. One heir can count on more than one |
| `turns` | `offered`: handoffs the river turned at. `seen`: those whose heir entered a room it changed. `byKind`: floods and silts |
| `waystones` | Stones `lit`, trips taken (`uses`) and `runsThatTravelled` |
| `itemsByGeneration[]` | Items granted to each heir, oldest first (heirs who found none are left out) |
| `changedRooms` | The half-B counters for river rooms only: `runsWithChanges`, `runsThatLooked`, `offered`, `entered`, `enteredAfterTell`. The session `gate` block counts river and forest rooms together |
| `hitsPerRoom` | Per river room: `visits`, `hits`, `mean` hits per visit, and `firstVisitHits`, the hits on this kingdom's first visit |

A heir who fights the troll, leaves and comes back to pay has a `fled` fight and a `paid` result: the result is how the meeting ended, the fights are what happened on the way.

## Difficulty targets

`targets[]` checks the briefs' targets ([14-m2-brief.md](../../planning/game-design/14-m2-brief.md), then [15-m3-brief.md](../../planning/game-design/15-m3-brief.md#difficulty-targets-for-m3a)) against every run in the file, oldest first. Each entry has `id`, `measure`, `target`, `value`, `met` and `detail` (what was counted). `met: null` means no data yet, not a miss.

| `id` | Target | How it's counted |
|---|---|---|
| `run-length` | Median 10-15 min | `activeMs` of runs that ended |
| `first-run-length` | At least 4 min | The first run in the file |
| `deaths-before-guardian` | 2-4 | Runs that died before the first run with a `guardian:encountered` |
| `bank-rate` | 40-70% | Ended runs that banked at least one coin |
| `relic-to-bank` | 1:3 to 1:1 | Coins lost to relics divided by coins banked |
| `forest-hits-first-visit` | 0.5-1.5 | Mean `rooms[].hitsTaken` over the first visit to each forest room, per kingdom |
| `changed-rooms-entered` | Every heir with changes | Ended runs with changed rooms that entered at least one |
| `guardian-outcomes` | Both spared and slain | The forest guardian's outcomes seen (the troll has its own row). A tester usually sees one; pool several testers' exports for this one |
| `river-runs-before-troll` | 2-4 | Runs that entered a river room before the first run that met the troll |
| `river-hits-first-visit` | 0.8-2 | Mean `rooms[].hitsTaken` over the first visit to each river room, per kingdom |
| `troll-fight-length` | 25-45 s | Median `kneelMs` of troll fights that reached the kneel. The brief sets this for a heir who never dodges, at 100% damage with M2-level items, so `fight.test.ts` is the check; this row says what players got |
| `troll-fight-shape` | 2+ slams, 1+ stuck club, half the hearts left | Medians of `moves.slam`, `moves.stuck` and `heartsAtKneel / maxHearts` over the same fights |
| `troll-outcomes` | At least two of spared, slain, paid | Troll `results` seen. Pool several testers' exports |
| `deflects-per-run` | Every run that met a perched caster | Ended runs with `river.perchedRooms` above 0 that sent at least one bolt back |
| `river-changed-rooms-entered` | Every heir with river changes | Ended runs with changed river rooms that entered at least one |
| `toll-or-fight` | Neither above 80% | Heirs who paid the toll, of those who paid or fought the troll. Fought means at least one blow landed on it (`fights[].blows` above 0): stepping on to the deck and off again opens a fight but isn't a choice to fight. A heir who fought and then paid counts as paid |

Targets read one record per heir: a reload closes the open run as abandoned and the next page load starts the same heir again, so an abandoned run is joined to the next run of the same kingdom and generation (`heirRuns()`). Bank rate counts runs that banked at least one coin.

One browser is usually one tester, so the per-tester targets read straight from one file. For the cross-tester ones (guardian outcomes, and medians across people), pool the `runs` from every tester's file and run `difficultyTargets()` (`src/systems/telemetry/report.ts`) over them.

**Note (QA P10):** with the damage-taken assist at 0%, the heir takes no hits at all: no `player:damaged`, so `hitsTaken`, `hitsByKind`, both hits-per-room targets and a troll fight's `landed` and `heartsLost` read 0. The export has no settings field, so note the assist levels on the observation sheet (or check them in the recording) before reading a 0 as "too easy".

## Tuning difficulty

Across sessions, look at `death.roomId` and `death.killer` (where and what kills), `activeMs` per run (run length), `loot.carriedAtEnd` vs `loot.banked` (whether the bank is used and how much is at risk), and `rooms[].durationMs` (where people linger or get stuck).

# telemetry/ - owner #9

Per-run records for the M1 gate, the M2 playtest (#34) and difficulty tuning: length, death spot and cause, loot carried vs banked vs lost to relics, rooms in order with time in each, smash / dash-smash / kill / dash counts, time from death to the next heir's first input, which changed rooms that heir entered (and whether they saw the tell first), and from M2 (#74) casts and spell kills, finds by source, barks and NPC talks, guardian attempts and outcomes, swarm hits and hits per room, plus a check against the brief's difficulty targets. Kept in localStorage (`ana:telemetry`, last 30 sessions), never sent anywhere. Field reference and how to read an export: [docs/playtest/telemetry.md](../../../docs/playtest/telemetry.md).

| | |
|---|---|
| Emits | none |
| Consumes | `generation:started`, `run:started`, `run:ended`, `run:continue`, `intro:finished`, `room:entered`, `room:exited`, `player:dash`, `player:dash-ended`, `player:attack`, `player:interact`, `player:damaged`, `player:died`, `breakable:smashed`, `wall:broken`, `chest:opened`, `enemy:spawned`, `enemy:died`, `loot:picked`, `loot:dropped`, `loot:banked`, `relic:dropped`, `relic:recovered`, `item:granted`, `note:shown`, `player:cast`, `spell:cast`, `spell:attack`, `combat:hit`, `bark:show`, `npc:talked`, `storylet:fired`, `guardian:encountered`, `guardian:yielded`, `guardian:resolved`, `seal:broken`, `stash:opened`, `game:paused`, `game:resumed`, `telemetry:export` |
| Writes | its own storage key, one `.telemetry-toast` child of `ctx.overlay` |
| Reads | `ctx.run.pouch`, `ctx.entities.player` (`position`, `dashing`), `ctx.entities.interactables` (a `<roomId>:bank` in the current room), `ctx.entities.damageables` (enemy subkind), `ctx.input.move()`, `ctx.kingdom` (kingdom id, seed, rooms changed this generation and their states), `world/rooms` (doors and tell boards, forest rooms) |

## Export

| How | What |
|---|---|
| F8 | Downloads `ana-telemetry-<time>.json` (Blob + object URL) |
| Shift+F8 | Copies the same JSON to the clipboard |
| `ctx.bus.emit('telemetry:export', { format: 'download' \| 'clipboard' })` | The same, for hud/'s pause menu |
| `__game.telemetry` | The export object, live |

Both keys work in the release build so a playtester can send the file.

## Contract notes

- Listed early in `src/systems/index.ts` so it reads `ctx.run.pouch` on `player:died` before loot/ moves it into a relic.
- Times are **active ms**: wall clock minus pause-menu (`game:paused`/`game:resumed`) and hidden-tab time. `gameMs` is generation/'s simulation time from `run:ended`.
- **Dash-smash**: a `breakable:smashed` while `player:dash` is open, while `PlayerHandle.dashing`, or within 250 ms of `player:dash-ended` (a dash strike ends the dash before combat/ resolves it).
- **Continue**: `run:continue` (hud/'s "Continue as <heir>" prompt, via generation/) marks the latest death `continued: true` with `deathToContinueMs`; a death never followed by it stays `continued: false`. This is the gate's "started run 2" signal.
- **First input**: the move axis held, or `player:dash` / `player:attack` / `player:interact`.
- **Tells seen**: on each step the heir's feet within 6 m (`TELL_LOOK_M`) of a door tell's icon or a tell-board arm for a room not in its base state, once per tell per run. `tells.ts` mirrors where world/ draws the icon (door centre plus world/tells.ts `tellAnchors`, #94); `tests/telemetry-tells.test.ts` pins both. A door tell counts as seen before entering only if it was seen `TELL_LEAD_MS` (1.5 s) earlier, since every walk to a door passes its icon.
- **One heir, one record** in the targets: `heirRuns()` joins a run abandoned by a reload to the next run of the same kingdom and generation.
- **Spell credit**: `combat:hit` from an id in recent `spell:attack`s marks the target; a following `enemy:died` / `breakable:smashed` counts as a spell kill / smash. A refused cast is a `player:cast` with no `spell:cast` before the next step.
- **Swarm kills**: critters are `<roomId>:<spawnId>.<n>`. `kills` counts the spawn group once, when its last spawned critter dies (as generation/ scores deeds); `swarmCritterKills` counts each one.
- **Version 2** adds the M2 fields. Version 1 storage still loads (`normalizeRun` fills the gaps).
- **Killer**: `player:died.sourceId` mapped to the kind from `enemy:spawned` (projectile ids `room:spawn#n` map to their caster).
- **Decisions** (O9 proxy): `banked` per `loot:banked`, `pushedOn` when the heir leaves a room with a bank while carrying coins, `returnedWithCoins` when they come back into one. `routePicks` when they leave a room with `FORK_DOORS` (3) or more doors by a door other than the way in, read from the next `room:entered`'s `fromRoomId` (#16). `fightsSkipped` when they leave a room (not by dying) with enemies alive, from `enemy:spawned` and `enemy:died` since `room:entered`, a swarm as one, and guardians (ids from `guardian:encountered`) left out. `gate.decisionsPerRun` stays banks plus push-ons; `routePicksPerRun`, `fightsSkippedPerRun` and `choicesPerRun` sit next to it.
- Closing the tab marks the open run `cause: 'quit', abandoned: true` (on `pagehide`). Saves every 2 s while changed and when the tab hides.
- No personal data: random session id, kingdom slot id, seed and game events only.

## Debug

`__game.telemetry`, `__game.do('exportTelemetry')` (returns the file name), `__game.do('copyTelemetry')`, `__game.do('saveTelemetry')`, `__game.do('clearTelemetry')`.

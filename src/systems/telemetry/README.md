# telemetry/ - owner #9

Per-run records for the M1 gate, the M2 playtest (#34) and difficulty tuning: length, death spot and cause, loot carried vs banked vs lost to relics, rooms in order with time in each, smash / dash-smash / kill / dash counts, time from death to the next heir's first input, which changed rooms that heir entered (and whether they saw the tell first), and from M2 (#74) casts and spell kills, finds by source, barks and NPC talks, guardian attempts and outcomes, swarm hits and hits per room, plus a check against the brief's difficulty targets; and from M3a (#288) troll fights (length to the kneel, moves, the ones that landed) and one troll result per heir, tolls paid and refused with the pouch at the post, deflects tried, sent back and landed, the route across the river, the river's turns, waystone trips, and a `river` summary with the M3a targets. Kept in localStorage (`ana:telemetry`, last 30 sessions), never sent anywhere. Field reference and how to read an export: [docs/playtest/telemetry.md](../../../docs/playtest/telemetry.md).

| | |
|---|---|
| Emits | none |
| Consumes | `generation:started`, `run:started`, `run:ended`, `run:continue`, `intro:finished`, `room:entered`, `room:exited`, `player:dash`, `player:dash-ended`, `player:attack`, `player:interact`, `player:damaged`, `player:died`, `breakable:smashed`, `wall:broken`, `chest:opened`, `enemy:spawned`, `enemy:died`, `loot:picked`, `loot:dropped`, `loot:banked`, `relic:dropped`, `relic:recovered`, `item:granted`, `note:shown`, `player:cast`, `spell:cast`, `spell:attack`, `combat:hit`, `bark:show`, `npc:talked`, `storylet:fired`, `guardian:encountered`, `guardian:yielded`, `guardian:resolved`, `guardian:toll`, `pouch:refused` (reason `toll`), `seal:broken`, `region:event`, `waystone:lit`, `waystone:travel`, `projectile:deflected`, `projectile:swatted`, `enemy:telegraph` and `fx:sound` (a guardian's wind-ups and the troll's move cues), `stash:opened`, `game:paused`, `game:resumed`, `telemetry:export`, `quality:changed` (the renderer's quality step, #460), `audio:music-failed` (#485) |
| Writes | its own storage key, one `.telemetry-toast` child of `ctx.overlay` |
| Reads | `ctx.run.pouch`, `ctx.run.hearts` and `maxHearts`, `ctx.entities.player` (`position`, `dashing`), `ctx.entities.interactables` (a `<roomId>:bank` in the current room), `ctx.entities.damageables` (enemy subkind), `ctx.input.move()`, `ctx.kingdom` (kingdom id, seed, rooms changed this generation and their states), `ctx.kingdom` `regionEvents`, `world/rooms` (doors and tell boards, forest and river rooms, `RIVER_SETS`, perched caster spawns) |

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
- **Quality** (#460): each session starts at level 0 for its screen (`devicePixelRatio`, from `window`) and records every `quality:changed` in `session.quality.changes`, with active ms into the session, the run then, and the frame time that moved it. `session.quality.level` is where it is now, so in an export it is where the session ended. Sessions from before #460 have no `quality`.
- **Music failures** (#485): each `audio:music-failed` goes in `session.musicFailures` with active ms into the session, the try, whether it was the last, and the message (cut to 200 characters). One with `final: true` means the rest of the session had no music.
- **Dash-smash**: a `breakable:smashed` while `player:dash` is open, while `PlayerHandle.dashing`, or within 250 ms of `player:dash-ended` (a dash strike ends the dash before combat/ resolves it).
- **Continue**: `run:continue` (hud/'s "Continue as <heir>" prompt, via generation/) marks the latest death `continued: true` with `deathToContinueMs`; a death never followed by it stays `continued: false`. This is the gate's "started run 2" signal.
- **First input**: the move axis held, or `player:dash` / `player:attack` / `player:interact`.
- **Tells seen**: on each step the heir's feet within 6 m (`TELL_LOOK_M`) of a door tell's icon or a tell-board arm for a room not in its base state, once per tell per run. `tells.ts` mirrors where world/ draws the icon (door centre plus world/tells.ts `tellAnchors`, #94); `tests/telemetry-tells.test.ts` pins both. A door tell counts as seen before entering only if it was seen `TELL_LEAD_MS` (1.5 s) earlier, since every walk to a door passes its icon.
- **One heir, one record** in the targets: `heirRuns()` joins a run abandoned by a reload to the next run of the same kingdom and generation. Times, loot, rooms, changed rooms, prizes, items, `story`, the guardian lists and `river` are summed or joined across the halves; other `counts` and `decisions` come from the second half.
- **Spell credit**: `combat:hit` from an id in recent `spell:attack`s marks the target; a following `enemy:died` / `breakable:smashed` counts as a spell kill / smash. A refused cast is a `player:cast` with no `spell:cast` before the next step.
- **Swarm kills**: critters are `<roomId>:<spawnId>.<n>`. `kills` counts the spawn group once, when its last spawned critter dies (as generation/ scores deeds); `swarmCritterKills` counts each one.
- **Version 2** adds the M2 fields and **version 3** the M3a ones. Version 1 and 2 storage still loads (`normalizeRun` fills the gaps).
- **Talks**: `npc:talked` is a talk the player started only when the `player:interact` just before it, in the same step, targeted that NPC's Talk prompt (`<roomId>:npc:<npcId>`, the id story/'s witnesses and guardian/'s troll both use). Any other `npc:talked` is a reply: the troll answering a short pouch, a spare or its gift. The press is forgotten at the next step, so an NPC whose `npc:talked` arrives a step or more after the press (a delayed or queued line; none does today) would silently count as a reply, not a talk.
- **Guardian fights**: a fight opens on the first `enemy:telegraph` from a guardian's body (`<roomId>:<guardianId>`, from `guardian:encountered`) or the first `combat:hit` on it, and closes on `guardian:resolved`, the heir's death, or `room:exited` (`fled`; a kneeling guardian spared by leaving the room is put right when `guardian:resolved` follows). `kneelMs` runs to `guardian:yielded`.
- **Troll moves**: the bus doesn't name a guardian's attack, so the troll's moves are read from guardian/'s sound cues: `troll-heave`, `troll-grunt` and `troll-snort` are the slam, lob and sweep wind-ups (the move behind the next hit on the heir), `troll-slam` a club that came down and `troll-stuck` one that missed. Renaming those cues in guardian/ breaks the counts; `e2e/telemetry-m3a.spec.ts` runs the real fight.
- **Troll result**: one per heir and guardian at `run:ended`: the last `guardian:resolved` outcome, else `died` when the heir fell in the guardian's room, else `fled`.
- **Deflects**: `projectile:deflected` is a bolt sent back, `projectile:swatted` (enemies/) a swing that reached one too early, and a `combat:hit` on an enemy from `deflect:<bolt id>` a returned bolt that landed, once per bolt.
- **Route and perches**: `riverRoute()` reads `RIVER_SETS` (set A but willow-gate is the south bank, set B the islands, old-ford the ford); a room counts as met-a-perched-caster when its state's spawns include a caster with `perch`.
- **The river's turn**: `region:event` (area `river`) arrives between `generation:started` and the heir's `run:started` and is held for that run; after a reload it comes from `kingdom.regionEvents`.
- **Killer**: `player:died.sourceId` mapped to the kind from `enemy:spawned` (projectile ids `room:spawn#n` map to their caster). A `player:died` or `player:damaged` payload short of fields (a test emitting by hand) is recorded with `unknown` for the source, the room last entered and a zero position, never thrown on.
- **Decisions** (O9 proxy): `banked` per `loot:banked`, `pushedOn` when the heir leaves a room with a bank while carrying coins, `returnedWithCoins` when they come back into one. `routePicks` when they leave a room with `FORK_DOORS` (3) or more doors by a door other than the way in, read from the next `room:entered`'s `fromRoomId` (#16). `fightsSkipped` when they leave a room (not by dying) with enemies alive, from `enemy:spawned` and `enemy:died` since `room:entered`, a swarm as one, and guardians (ids from `guardian:encountered`) left out. `gate.decisionsPerRun` stays banks plus push-ons; `routePicksPerRun`, `fightsSkippedPerRun` and `choicesPerRun` sit next to it.
- Closing the tab marks the open run `cause: 'quit', abandoned: true` (on `pagehide`). Saves every 2 s while changed and when the tab hides.
- No personal data: random session id, kingdom slot id, seed and game events only.

## Debug

`__game.telemetry`, `__game.do('exportTelemetry')` (returns the file name), `__game.do('copyTelemetry')`, `__game.do('saveTelemetry')`, `__game.do('clearTelemetry')`.

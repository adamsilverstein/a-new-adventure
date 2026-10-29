# telemetry/ - owner #9

Per-run records for the M1 playtest gate and difficulty tuning: length, death spot and cause, loot carried vs banked vs lost to relics, rooms in order with time in each, smash / dash-smash / kill / dash counts, time from death to the next heir's first input, and which changed rooms that heir entered. Kept in localStorage (`ana:telemetry`, last 30 sessions), never sent anywhere. Field reference and how to read an export: [docs/playtest/telemetry.md](../../../docs/playtest/telemetry.md).

| | |
|---|---|
| Emits | none |
| Consumes | `generation:started`, `run:started`, `run:ended`, `run:continue`, `intro:finished`, `room:entered`, `room:exited`, `player:dash`, `player:dash-ended`, `player:attack`, `player:interact`, `player:damaged`, `player:died`, `breakable:smashed`, `wall:broken`, `chest:opened`, `enemy:spawned`, `enemy:died`, `loot:picked`, `loot:dropped`, `loot:banked`, `relic:dropped`, `relic:recovered`, `item:granted`, `note:shown`, `game:paused`, `game:resumed`, `telemetry:export` |
| Writes | its own storage key, one `.telemetry-toast` child of `ctx.overlay` |
| Reads | `ctx.run.pouch`, `ctx.entities.player` (`position`, `dashing`), `ctx.entities.interactables` (a `<roomId>:bank` in the current room), `ctx.entities.damageables` (enemy subkind), `ctx.input.move()`, `ctx.kingdom` (kingdom id, seed) |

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
- **Killer**: `player:died.sourceId` mapped to the kind from `enemy:spawned` (projectile ids `room:spawn#n` map to their caster).
- **Decisions** (O9 proxy): `banked` per `loot:banked`, `pushedOn` when the heir leaves a room with a bank while carrying coins, `returnedWithCoins` when they come back into one.
- Closing the tab marks the open run `cause: 'quit', abandoned: true` (on `pagehide`). Saves every 2 s while changed and when the tab hides.
- No personal data: random session id, kingdom slot id, seed and game events only.

## Debug

`__game.telemetry`, `__game.do('exportTelemetry')` (returns the file name), `__game.do('copyTelemetry')`, `__game.do('saveTelemetry')`, `__game.do('clearTelemetry')`.

# telemetry/ - owner #9

Per run: length, death spot, loot carried vs banked, rooms visited, whether run 2 started. Stored locally (its own localStorage key, `ana:telemetry`), exportable as JSON.

| | |
|---|---|
| Emits | none |
| Consumes | `run:started`, `run:ended`, `player:died`, `loot:picked`, `loot:banked`, `room:entered`; `ctx.bus.onAny` for a raw event log if useful |
| Writes | its own storage key only |
| Reads | `ctx.run` |

Notes
- Listed early in `src/systems/index.ts` so it sees `ctx.run.pouch` on `player:died` before loot/ moves it into a relic.
- Debug: `__game.telemetry`.

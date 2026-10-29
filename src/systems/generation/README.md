# generation/ - owner #7

Run lifecycle and the heir handoff: starts runs, ends them on death, advances the generation, picks 2-3 rooms to change state, fills the inherited chest (an ancestor's item that works immediately, plus a note).

| | |
|---|---|
| Emits | `generation:started`, `run:started`, `run:ended`, `item:granted`, `note:shown` |
| Consumes | `game:ready` (first run), `player:died` (schedule next heir), `chest:opened` with `kind: 'inherited'` |
| Writes | `kingdom.generation`, `.heir`, `.history`, `.inheritedChest`, `kingdom.room(id).stateId` / `.changedInGeneration` |
| Reads | `world/rooms` (`changeableRooms()`, state ids and tells) |

Notes
- You are the only writer of room `stateId`. world/ rebuilds rooms from it and shows tells.
- Persist with `ctx.kingdom.save()` at the handoff. Use `ctx.rng.fork('generation')` so `?seed=` replays the same changes.
- Debug: `__game.do('nextGeneration')`.

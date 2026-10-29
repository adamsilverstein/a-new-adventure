# story/ - owner #58 / #68

Storylet engine and content, village witness NPCs (interactables, visuals from `src/art/`), barks and chronicle lines.

Stub from [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50): registered and empty. The contract below is the plan from [14-m2-brief.md](../../../planning/game-design/14-m2-brief.md); update it as you build.

| | |
|---|---|
| Emits | `storylet:fired`, `bark:show`, `npc:talked` |
| Consumes | `room:entered`, `generation:started`, `room:changed`, `item:granted`, `guardian:resolved`, `seal:broken`, `player:interact` |
| Writes | slice `systems.story` (storylets fired) |
| Reads | the whole `ctx.kingdom` as world-state facts, `RoomStateDef.npcs` from `world/rooms` |

Notes
- Storylets match on world-state facts by salience: the most specific matching line wins.
- world/ only carries `NpcDef` data; story/ builds, places and owns the NPCs.
- Every line goes out as `bark:show` and is subtitled by hud/.

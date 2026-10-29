# guardian/ - owner #65 / #71

The forest seal guardian (the Old Stag in the brief's recommendation), its memory of the family, and the seal stone.

Stub from [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50): registered and empty. The contract below is the plan from [14-m2-brief.md](../../../planning/game-design/14-m2-brief.md); update it as you build.

| | |
|---|---|
| Emits | `guardian:encountered`, `guardian:yielded`, `guardian:resolved`, `seal:broken`, `cinematic:request` |
| Consumes | `room:entered`, `combat:hit` and `player:attack` on the guardian, `room:exited` |
| Writes | `kingdom.guardians`, `kingdom.seals` |
| Reads | `SpawnDef` with `kind: 'guardian'` and the `seal-stone` prop from `world/rooms` |

Notes
- Guardian and seal ids are data (the spawn and prop ids in the room files), so a different guardian is a content change, not a type change.
- Disposition follows memory: spared before means `friendly` (lets the heir pass), slain before means `hostile`, otherwise `wary`.

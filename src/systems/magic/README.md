# magic/ - owner #56 / #64

Item catalogue, stacking with diminishing returns, `HeirMods`, the shrine's offer and spell projectiles. Sole writer of `kingdom.items` and `kingdom.finds`.

Stub from [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50): registered and empty. The contract below is the plan from [14-m2-brief.md](../../../planning/game-design/14-m2-brief.md); update it as you build.

| | |
|---|---|
| Emits | `magic:changed` (on `run:started` and after every `item:granted`), `spell:cast`, `spell:attack`, `item:granted` with `source: 'shrine'` |
| Consumes | `run:started`, `item:granted`, `player:cast`, `chest:opened` with `kind: 'shrine'`, `room:entered` |
| Writes | `kingdom.items`, `kingdom.finds`, slice `systems.magic` (shrine offers) |
| Reads | `kingdom.seed`, `.generation`, `world/rooms` (shrine props) |

Notes
- Sits before world, player and combat in `systems/index.ts`, so the `magic:changed` it emits inside its `run:started` handler reaches combat before combat refills hearts.
- `kingdom.items` holds distinct item ids; copies are counted from `kingdom.finds`. M1 saves have `items` but no `finds`: on load, backfill one find (`source: 'inherited-chest'`, the item's generation unknown, so use 1) for each owned item that has none, so the founder's gauntlets count as a stack of 1.
- Stacking: the k-th copy of a bonus adds `base x 0.6^(k-1)`, so the total approaches 2.5x one copy. Pure rules go in `rules.ts`, unit-tested.
- Item ids are data in the catalogue, not types: the M2 list (`founders-gauntlets`, `ember-charm`, `fleet-feather`, `lodestone`, `heartwood-acorn`, `ancestor-blade`) is the brief's recommendation and may change.
- Systems that apply mods (player/, combat/, loot/) start from `noMods()` (`@core/types`) and replace it on every `magic:changed`.

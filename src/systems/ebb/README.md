# ebb/ - the river draws back (#588)

An event that isn't on the map. The water runs out of the river and leaves its bed bare, with fish flapping on it and a wreck with a chest. A few seconds later the river comes back as a wave.

It can happen at the willow gate (`EBB_ROOMS` in `rules.ts`), from the family's second visit, at most every fourth life, so it takes no more than its turn among the four surprises (`tests/surprise-turns.test.ts`), and never in a life that has met another surprise (`surprise:started`). It starts once the room is quiet: no enemies, no cutscene or card, the heir not on their way out of a door (`leaving` in [`world/rooms`](../world/rooms/index.ts)) nor near anything they could use, with the river in view. After the family's cape comes home it waits until the heir has walked into two more rooms (`afterCape`).

| Phase | Seconds | What happens |
|---|---|---|
| `hush` | 1.3 | "The river has gone quiet." |
| `draw` | 2.6 | The water runs off to the east. The wreck comes clear. The bed can be walked at once |
| `open` | up to 9.5 | Coins lie along the bed, a chest by the wreck. Opening it throws gold down the bed and brings the roar in 0.3 s |
| `roar` | 1.05 | "It is coming back. Get to the bank!", or only its first half to an heir on the lawn. Shaking, and spray from the east |
| `wave` | about 4 | The crest crosses the bed at 7.4 m/s (the heir runs at 7), last along the near bank |
| `settle` | 3.6 | The river as it was |

**Fairness.** The way out is the near bank, 4.5 m away at most. Holding on towards it always gets the heir out: whatever stands in the way, they climb over it (`climb.ts`), and the wave can't have them once they have begun. `tests/ebb-climb.test.ts` drives the real heir at the real colliders from every half metre of the bed, in every state of the room; `rules.test.ts` holds the time it takes. Before the roar a push takes half a second, and only onto the bank. With the roar the room's doors slam behind planks, as they do in an ambush (`doors:shut`), and open once the wave has passed: the way out of the bed is the bank, not the west door next to it. They open too when it is cut short. An heir who leaves before the roar, or gets out some other way, leaves the river's own gold on the bed to it; what they had picked up is theirs, and all other coins come along as in any room. The wave takes only that gold too (`gold` in `river:drained`: the trail, the wreck's chest and what it throws). Coins from anyone else, such as a beaten thief, a pot, a purse or the heir's own pouch, drop out of the spray on the bank (#717). The far bank is a wall of mud nobody can stand on. The wave's gold comes down by whoever is still on the bed, running or not. Being caught carries the heir to open ground on the bank and costs a heart, once, and never the last half. It is an `enemy:attack` from `ebb:wave`, so the shield, the assists and the spill of coins all work as they do in a fight. The hit lands on the bank, so spilled coins do too.

**Cut short.** Leaving or a new run puts the river back at once. When the heir dies it all stands still instead: they lie on the bare bed, in front of a wave that has stopped, until the next heir sets out. One who was in the wave already, or climbing out, comes down where that was taking them. What they carried waits on the bank (`entities.washed`), because the bed is the river's again by the time anyone can come for it. A reload with the heir on the bed leaves their pouch there too, with everyone's loose coins but the river's. The life it happened in is saved as it starts, so a reload doesn't bring a second one. It runs on game time, so pause and hit-stop hold it.

| | |
|---|---|
| Emits | `surprise:warned`, `surprise:started`, `surprise:ended` (`won`: never caught), `river:drained` (world/ makes gaps floor), `doors:ready`, `doors:shut`, `loot:strew`, `loot:wash`, `chest:opened` (`ebb-wreck`), `enemy:attack`, `bark:show`, `fx:*` |
| Consumes | `surprise:started` from others, `room:entered`, `room:exited`, `player:died`, `cinematic:*`, `quality:changed`, `chest:opened` and `item:granted` (time to read) |
| Writes | `ctx.entities.ground` (the bed's height) and `.washed` (where things left on it end up), `PlayerHandle.lift`, `controllable` while the heir is in the wave, `kingdom.systems.ebb` |
| Debug | `__game.ebb`; `__game.do('armEbb')` readies it in this room, `__game.do('startEbb')` starts it |

**Drawing** (`stage.ts`, `@art/kit/river/ebb`, loaded only when it may happen). `drawDown()` in the water shader lowers every surface in the room to one sloping plane, and `bedUnder()` tells it the bed's depth, so foam follows the true edge of the water as it falls. The wave is one sheet of under 1,200 points shaped on the CPU, so its shadow, its spray and the heir all follow one crest. The heir and coins stay on y 0 and are only drawn lower. The stage draws everything once, too small to see, when the room opens, so no shader is built during the event (`e2e/ebb.spec.ts`).

Reduced motion: no shaking, spray or flapping, and a lower, smooth wave. Lower quality steps thin the spray and the fish.

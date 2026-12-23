# 19 River difficulty: options for after the M3a check

*A design note on paper for [#291](https://github.com/adamsilverstein/a-new-adventure/issues/291). Nothing here is built, and nothing is tuned before the check (2026-12-22). Numbers come from [M3A-INTEGRATION.md](../../docs/M3A-INTEGRATION.md#hits-per-river-room-34-f3), the room files and [tuning.ts](../../src/systems/enemies/tuning.ts). The effects of the options are estimates; no option has been run.*

## Short answers

| If the check says | Do | Size |
|---|---|---|
| **Too easy** | **Option A: mix the threats.** Give the rusher rooms a caster and the caster room a rusher | Room data in 5 files |
| Too easy, and bolts feel harmless | A, then C (casters aim ahead) | Plus one rule in the enemy code |
| **Too hard, in one or two rooms** | **Ease those rooms**, otter-holt first | Room data |
| Too hard everywhere | Put the river back on the forest's enemy numbers | One line in `tuning.ts` |

**When to act.** Adam's read decides, not the hits number alone. The assumption here, not measured, is that Adam knows the game well enough to play closer to the script's practised heir (0.05 hits a room) than its new one (0.50). If so, a low number is expected even if the river is right for a new player.

## Why the river reads easy

Mean hits per visit, new heir, Assist off, 8 visits a room, as in the integration table.

| Room | Hits | Enemies now | Why |
|---|---|---|---|
| willow-gate | 0.00 | 1 rusher | A gentle first fight, on purpose |
| mill-race | 0.12 | 2 rushers | Stagger lock, below |
| toll-house | 0.25 | 2 rushers | Stagger lock |
| heron-island | 0.00 | 1 rusher, 1 weak rusher | The heir leaves before they arrive: no kills in 8 visits, and no wind-up near the heir |
| weir | 0.12 | 2 perched casters | Bolts miss a heir who keeps walking; across in 10 s |
| stepping-stones | 0.00 | 1 perched caster | Same as weir, with one caster |
| reed-shallows | 0.88 | 2 perched casters, 1 rusher | **Mixed** |
| ferry-landing | 1.00 | 1 caster, 1 rusher | **Mixed** |
| old-ford | 1.00 | 2 perched casters | A longer crossing: five bolts a visit |
| drowned-orchard | 1.62 | 7 midges | Swarm |
| otter-holt | 2.00 | 1 rusher, 1 weak rusher | They wait where the heir's dash lands |

fishers-hut, bridge-foot and river-seal have no enemies. All fourteen add up to 7.0 hits, a mean of 0.50. **Reaching 0.8 takes about 11.2, so 4.2 more.** The export's `river-hits-first-visit` also counts the troll's bridge, which the script skips.

- **Stagger lock.** A rusher needs 0.55 s of wind-up, and each hit staggers it for 0.35 s and cancels the wind-up. The new heir swings every 0.4 s, so a rusher that has been hit once never gets to strike. It dies on the third swing. *(Since the check: an enemy shrugs off hits after a stagger until it has answered, so the lock is gone. See [enemies/](../../src/systems/enemies/README.md).)*
- **Bolts don't lead.** A caster fires at where the heir is, at 6.5 m/s, while the heir runs at up to 7 m/s. Only a heir who stops to fight gets hit, which is why the mixed rooms work and weir doesn't.

## If it's too easy

### Option A: mix the threats (recommended)

Copy what already lands in reed-shallows, ferry-landing and otter-holt.

| Room | Change to `spawns` | Hits now | Estimate |
|---|---|---|---|
| mill-race | Add a perched caster in the miller's yard, (-6.5, 3), firing over the race. Reached by the footbridge. Leave it out of `cleared`, where the miller's family stands 1.6 m away | 0.12 | about 0.9 |
| toll-house | Add a perched caster behind the road fence, (0, 6.9) | 0.25 | about 1.0 |
| heron-island | Move `island-rusher` from (4.5, 4) to (-1, 3.5) and `island-weak` from (5, -0.5) to (0.5, 1), so they meet the dash on to the island. The same in `flooded`, which lists its own spawns | 0.00 | 1.0 to 1.5 |
| weir | Add a rusher on the landing, (3.5, 0) | 0.12 | about 0.9 |
| willow-gate | Add a weak rusher at (-1, -1). Or leave it: it is meant to be gentle | 0.00 | about 0.1 |

- **Expected effect:** about 10.7 hits over the fourteen rooms, a mean near **0.76**, from 0.50. Just under the target, and about 0.97 over the eleven rooms with enemies.
- **By bank:** the south bank (willow-gate to bridge-foot) goes from about 0.55 to 0.8 a room, the islands from about 0.3 to 0.6. If the islands still read easy, add a rusher on stepping-stones' east bank at (7, 6).
- **Risk:** low to medium. The rooms read more alike. Heron island stops being a calm place for the shrine. otter-holt shows that enemies at a landing can hit every time.
- **Checked on paper:** every position passes `validateRooms()` (6 m from doors for rushers, 9 m for casters) and is clear of blocks in every state of its room. Walking reach, sight lines and the changed states' prizes are not checked.

### Option B: raise the river's numbers

One table, `AREA_TUNING.river`. It would need `telegraph` and `cooldown` added as fields.

| Number | Now | Change to |
|---|---|---|
| Rusher wind-up | 0.55 s | 0.45 s |
| Caster cooldown | 2.4 s | 1.8 s |
| Midges in a swarm | 7 | 8, the most `swarm.ts` allows |

- **Expected effect:** a mean of about 0.6 to 0.7, mostly in rooms that already hit. When this was written the stagger lock held (0.35 + 0.45 s is longer than the 0.4 s between swings), so mill-race and toll-house gain only first strikes, and heron-island nothing.
- **Risk:** medium to high. otter-holt and drowned-orchard could pass 2, and a shorter red tell is harder to read, for every player.

### Option C: casters aim ahead

In river rooms, a caster aims partway to where the heir will be (say half the lead). A code change in `enemies/ai.ts`.

- **Rooms changed:** reed-shallows, ferry-landing, stepping-stones, weir, old-ford. The rusher rooms stay as they are.
- **Expected effect:** a mean of about 0.6. Only about one bolt a visit comes near the heir in weir today.
- **Upside:** only a bolt on its way to the heir can be sent back, so more would be worth a swing.
- **Risk:** medium. reed-shallows and old-ford could jump well past 1, and leading shots feel unfair if the lead is too sharp.

### Why A

It is the only option that touches the rooms that are actually easy, it uses pairings the river already proves, and it is room data that can be undone one room at a time. B makes the hard rooms harder. C fits as a second step if Adam says the bolts feel harmless.

## If it's too hard

"Too hard" is Adam's read, or a pooled first-visit mean above 2, or a median run well under 10 minutes with the deaths in river rooms. Look at `river.hitsPerRoom` and each run's `death.roomId` first.

| Option | Exact change | Expected effect | Risk |
|---|---|---|---|
| **1. Ease the hot rooms (recommended)** | otter-holt: drop `west-weak` in `base` and `flooded`. drowned-orchard: `count: 6` on the midges (`set-a.test.ts` pins the default, so it changes too). ferry-landing: `perch: true` on `hut-caster`, so it stops circling. Only the rooms the export names | otter-holt from 2.0 to about 1; the others slightly down | Low. The river's mean drops too, about 0.1 by the script |
| 2. The forest's numbers | `AREA_TUNING.river: {}`: rushers at 3 health, not 4, with 0.8 s recovery, not 0.72; casters at 2, not 3; swarms of 6 | A little less everywhere; fights a swing shorter | Goes against D19 (each region harder than the last). One returned bolt kills a caster again |
| 3. A calm at every river door | The village exits' 3 s calm (`HOME_EXIT_CALM`) in all river rooms | Fewer hits in the first seconds only: 5 of 31 visits with a hit had it by 3 s | Adam already said no to a pause at the door ([#341](https://github.com/adamsilverstein/a-new-adventure/issues/341)) |

The troll is separate: its fight has its own targets and simulation (`guardian/fight.test.ts`).

## How to measure any of these

1. **Baseline on the same commit,** then again with the change, into two folders:

   ```sh
   RIVER_HITS=1 RIVER_HITS_OUT=<folder> npx playwright test e2e/river-hits.spec.ts --workers=2
   ```
2. **Pass, too easy:** the new heir's mean over the fourteen rooms is 0.7 or more, no changed room is above 2, at most 4 of 112 visits end in a death (1 today), and the practised heir stays under 0.3. Treat a single room as plus or minus one hit; read the mean.
3. **Pass, too hard:** the eased room drops by half a hit or more, and the mean stays above 0.4.
4. **At the door:** `ARRIVAL=1 npx playwright test e2e/arrival.spec.ts --workers=2` still shows no hit in the first 2 s.
5. **Then a person.** Adam replays the changed rooms, and any stranger's export is read for `river-hits-first-visit`. A script can't say whether it's fun.

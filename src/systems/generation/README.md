# generation/ - owner #7

Run lifecycle and the heir handoff: starts runs, ends them on death, advances the generation, picks 2-3 rooms to change state, fills the inherited chest (an ancestor's item that works immediately, plus a note).

| | |
|---|---|
| Emits | `generation:started`, `run:started`, `run:ended`, `item:granted`, `note:shown` |
| Consumes | `game:ready` (first run), `run:continue` (start the next heir's run), `player:died` (decide the next heir), `chest:opened` with `kind: 'inherited'`, and deeds: `breakable:smashed`, `wall:broken`, `enemy:died`, `room:entered`, `loot:banked`, `kingdom:reset` |
| Writes | `kingdom.generation`, `.heir` (with `.look`), `.history` (with each heir's `look`), `.inheritedChest`, `.items`, `kingdom.room(id).stateId` / `.changedInGeneration`, slice `systems.generation` |
| Reads | `world/rooms` (`ROOMS`, `changeableRooms()`), `ctx.run.pouch` and `.roomsVisited` at death |

## Lifecycle

```mermaid
sequenceDiagram
    participant G as generation
    participant K as kingdom save
    Note over G: game:ready
    G->>G: generation:started, run:started (village)
    Note over G: player:died (relic dropped by loot/ on the same event)
    G->>K: history[] += death, slice.pending = next heir, changes, note (saved next step)
    Note over G: 2 s later
    G->>G: run:ended
    G->>K: generation++, heir, room stateIds, chest refilled, save
    G->>G: generation:started (changedRooms)
    participant H as hud
    Note over H: "Continue as <heir>"
    H->>G: run:continue { generation }
    G->>G: run:started (village)
```

`run:ended` fires at the handoff, with the run's length measured at death; if a reload lands mid-handoff, `game:ready` emits it before applying the pending heir. A broken cracked wall counts as one smash (`wall:broken`), not two. After a death the next run does not start on its own: hud/ shows "Continue as <heir>" and emits `run:continue { generation }`, and only then does generation/ emit `run:started`. That press is the prototype's "started run 2" signal (telemetry records death-to-continue time). A `run:continue` for any other generation, or a second one, is ignored. The first run at `game:ready`, including after a reload, starts without a prompt. The next heir is decided at death and saved, so a reload during the handoff lands on the same heir and changes (no rerolls); `game:ready` applies a pending handoff first.

## Which rooms change

Rules live in `rules.ts` (pure, unit-tested). For the next generation:

1. Candidates are rooms still in `base` with a non-base state allowed this generation (`minGeneration`, default 2). A changed room never changes back or rerolls.
2. Each candidate scores what the last heir did there: **died** 100, each smash or broken wall 3, each kill 3, visited 1.
3. Highest scores change first; ties break by `Rng(kingdom.seed).fork('generation:<n>')`, so the same deeds always give the same kingdom.
4. Count: one per room the heir left a mark on, at least 2 and at most 3.

**M1 limit:** only three rooms have variants and changes are permanent, so generation 2 changes 2 rooms, generation 3 at most 1, and generation 4 onwards nothing. The brief only asks for one generation change; more variants in `world/rooms/variants.ts` lift the limit.

The strongest deed is the change's `reason` (`died`, `smashed`, `fought`, `visited`, `time`), and it picks the note's wording. In M1 every variant is next to the village (pot corridor east, market street north, well yard west), so each change shows as a door tell on the first screen of the next run.

## Inherited chest

- **Each heir's look** (#59): `heir.look = lookFor(seed, generation, ageFor(generation))` from `src/art`, written at the handoff, so it is saved before the next heir is drawn and never rerolls. Ages run young, adult, old down the line, then round again (`ageFor` in `rules.ts`). `game:ready` backfills a missing look (M1 saves, fresh kingdoms). The fallen heir's look is copied into their `history` record for the family tree.
- Always holds the family heirloom, `founders-gauntlets`. Opening it (once per generation) emits `item:granted { itemId, source: 'inherited-chest' }` and adds the id to `kingdom.items` once. Found magic stays with the family (D11): `kingdom.items` persists across generations, and player/ applies every owned item on `run:started` (heavier smash), so later heirs keep it even if they skip the chest.
- Generation 1 finds the founder's note. Later heirs find a note from the one who fell: where they died and one line per changed room, e.g. *"I fell in the pot corridor. The corridor floor caved in where I fell. Dash across. The gauntlets are yours now."*
- hud/ (#43) renders `note:shown` as its parchment card and `item:granted` as a toast; generation/ registers the item name as `item.founders-gauntlets`.

## Adding a variant

Author it in `world/rooms/variants.ts` (see world/'s README), then add note lines in `notes.ts`: `note.change.<room>.<state>` and optionally `.died` / `.smashed` versions. Without them the note falls back to *"The {room} has changed since I passed."*

## Debug

`__game.do('nextGeneration')` (die where you stand and hand over now), `__game.do('continueRun')` (press continue), `__game.awaitingContinue` (generation waiting on continue, or null), `__game.generationChanges` (changes per generation), `__game.pendingHeir`, `__game.deeds` (this run, per room), `__game.history`, `__game.changeableRooms`.

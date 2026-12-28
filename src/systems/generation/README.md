# generation/ - owner #7

Run lifecycle and the heir handoff: starts runs, ends them on death or by the fire at home, advances the generation, picks 2-3 rooms to change state, fills the inherited chest (an ancestor's item that works immediately, plus a note).

| | |
|---|---|
| Emits | `generation:started`, `region:event` (the river's turn, right after `generation:started`), `room:changed` (one per change, after those), `run:started`, `run:ended`, `item:granted`, `note:shown`, and for the stash: `cinematic:request`, `chest:opened` (`kind: 'stash'`), `stash:opened`, `bark:show`; and for coming home: `home:offered`, `home:asked`, `home:answered`, `home:fire`, `home:telling`, `home:return`, `heal:request`, `bank:request`, `cinematic:started` / `cinematic:ended` (`home-ask`, `home-fire`, `home-telling`) |
| Consumes | `game:ready` (first run), `run:continue` (start the next heir's run), `player:died` (decide the next heir), `chest:opened` with `kind: 'inherited'`, `room:entered` / `room:exited` (stash chests), and deeds: `breakable:smashed`, `wall:broken`, `enemy:died`, `spell:attack`, `room:entered`, `guardian:resolved`, `loot:banked`, `grudge:beaten`, `kingdom:reset`; `gift:blocked` is combat/'s, which also writes `kingdom.gift.left` |
| Writes | `kingdom.generation`, `.heir` (with `.look`), `.history` (with each heir's `look` and `changes`), `.inheritedChest`, `kingdom.room(id).stateId` / `.changedInGeneration`, `.regionEvents`, slice `systems.generation` (with the flood clock, `riverReachedIn`, the living heir's `deeds` and their `run` so far), and `save()` after a guardian deed and on `pagehide` / `visibilitychange` while anything is unsaved, the time played included |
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

The death record's `coinsLost` is first the pouch, then the relic's coins when loot/ emits `relic:dropped` on the same event (loose coins at death go in the relic too). `relic:recovered` adds `{ coins, by }` to the fallen heir's record's `recovered` and saves, for the Family tab (#212).

`run:ended` fires at the handoff, with the run's length measured at death; if a reload lands mid-handoff, `game:ready` emits it before applying the pending heir. A broken cracked wall counts as one smash (`wall:broken`), not two. After a death the next run does not start on its own: hud/ shows "Continue as <heir>" and emits `run:continue { generation }`, and only then does generation/ emit `run:started`. That press is the prototype's "started run 2" signal (telemetry records death-to-continue time). A `run:continue` for any other generation, or a second one, is ignored. The first run at `game:ready`, including after a reload, starts without a prompt. The next heir is decided at death and saved, so a reload during the handoff lands on the same heir and changes (no rerolls); `game:ready` applies a pending handoff first.

**Deeds survive a reload (#373).** What the living heir did in each room is kept in the slice's `deeds`, not in memory, so a reload mid-run still scores, changes and tells it. A guardian deed is saved at once (guardian/ saves before it emits `guardian:resolved`). Smashes, fights, Ember hits and visits don't save on their own: they go out with the next save from any system, and generation/ saves on the way out of the page if any are unsaved. The deeds are emptied at the handoff and again at `run:continue`, so the next heir starts with none. Not kept: which swarm groups were already counted (the room respawns on a reload, and fighting it again is a second fight).

**A last blow counts (#659).** A bolt still in the air can slay a guardian after the heir has fallen. Until the handoff that plans the next generation again, so the rooms and the letter tell of it as if it had fallen first.

**Nothing counts behind the Continue card (#390).** From the handoff until `run:continue`, no deed is recorded and no bank is counted. The fallen heir's story is already told and the next heir has not set out, so a reload while the card is up starts that heir with nothing.

**The run survives a reload too (#392).** The slice's `run` holds the living heir's `banked` coins and `playedS`, the seconds of game time played so far. `ctx.time.elapsed` starts at zero on every load, so a start time can't be kept; the time played can, and the run picks up from it at `game:ready`. It is game time, not the wall clock: time with the page closed, or paused, is not part of the run. `playedS` is written every step but saves nothing by itself, so generation/ saves on the way out of the page if the run has stepped since the last save. A tab left hidden doesn't step, so closing it later writes nothing over a newer save from another tab (loot/'s own save on the way out, while a pouch is carried, still can). loot/ saves the bank before it emits `loot:banked`, so the banked count goes out the same way. `run` is dropped at the handoff and again at `run:continue`. A save without it reads as a run just begun, and so does a count that isn't a finite number above zero (a hand-edited save).

**A closed tab comes back to the same place (#830).** `systems.life` ([`core/life.ts`](../../core/life.ts)) holds what this heir has been through that no room keeps: hearts, the last door they came by, the rooms seen, the enemies beaten and the things smashed. Each system keeps its own part in memory as it happens, and any save writes all of it at once, so one save never mixes two moments. combat/ also saves at every hit and heal, so a reload never gives a hit back.

- **Coming back.** `resumePoint()` ([`world/rooms/resume.ts`](../world/rooms/resume.ts)) says where to, or null for the village. `run:started` and then `room:entered` carry `resumed`, and there is no `generation:started`: no card, no chronicle. story/ says one line ("Back at the weir, with one heart and a half."), and enemies still standing are at full health and hold off as they do by the village.
- **A fight that holds the heir starts over.** From `guardian:encountered` to `guardian:resolved`, and while an ambush has the doors shut, `at` is the room before. surprises/ then counts the ambush as still to come.
- **Nobody is locked in.** The heir starts in the village, and loot/ leaves the pouch where they were, if the save has no such record (one from before this, or a card not yet read), the room or door is gone, the spot is in something solid or over a gap, the room throws as it loads (`run:astray`), or it has closed the tab three times in a row before it had held for two seconds (`kingdom.tries`, kept beside the save).
- **Tests** start in the village after a reload, as most of them expect. `?resume=1` turns this on in the e2e build (`e2e/closed-tab.spec.ts`).

**A new kingdom is saved on the way out (#391).** `kingdom.reset()` wipes the stored save and leaves the fresh kingdom in memory. generation/ marks it unsaved, so the reload that follows a New kingdom writes it: generation 1, the new seed, no deeds. The player asked for that kingdom, so they get the same one back after the reload.

## Coming home (#589)

An heir can stop: at the family house's door they may stay by the fire, grow old, and leave the next heir a shield. Rules in `gift.ts`, the door, question and scene in `home.ts`, its DOM in `home-view.ts`, the light at the door in `home-glow.ts`.

```mermaid
flowchart LR
    A[away] -- "a seal broken, or 200 coins home:<br/>the door glows, one line, once a life" --> B[prompt at the door]
    B -- Use --> Q{One more room,<br/>or home now?}
    Q -- "One more room, Esc, pad B" --> A
    Q -- Stay by the fire --> S[life ends, saved at once] --> F[fireside scene] --> H[handoff:<br/>cause banked]
```

- **Offered** (`mayStay`) once this life has brought home `HOME_COINS` (200), or broken a seal. Said once a life, and not within 8 s (`QUIET_S`) of anyone else's line, so a newly lit waystone keeps its moment; the glow and the prompt don't wait.
- **Never by accident.** The question opens on "One more room", takes no answer for its first 500 ms, ignores a key or button held since before it, and Esc and pad B always mean go on, even when the browser closes the dialog by itself. A pad press that closes the pause menu over it must be let go before it can answer. From the stay until `run:started` the heir can't be moved or hurt (player/).
- **The gift** is one plain shield. `giftTier` reads what this life banked: under 300 coins it turns one blow, from 300 two, from 400 three. It turns whole blows of half a heart or more; smaller hits slip past and hurt as usual. The question says in words what it would be, never a price.
- **It never adds up.** `kingdom.gift` is one object: every handoff replaces or deletes it, so an unused shield goes with its owner.
- **A quiet life changes less.** The handoff changes 2 rooms (`PEACEFUL_CHANGES`) where a fall can change 3, none for a death there, and there is no relic.
- **The grudge (#638).** When a rusher or caster, or its bolt, fells an heir, `kingdom.grudge` records who: a name from a small pool per kind and place ([`grudge.ts`](grudge.ts)), none used twice until all are, the room, the spawn and the relic. The heir's letter names it. Critters, tanks, guardians, falls and the village don't count and leave an ordinary relic. A homecoming passes it on to the next heir. It ends when the enemy is beaten (the fallen heir's record gets `cape: { by, from }`, and a line says the cape comes home), when it fells a second heir, when another rusher or caster fells one (that one has the grudge now), or when its room can't hold it any more. An ambusher, a small rusher among them, is recorded as `danger-stayed` (#715): `spawnsIn` adds it to the room, on open floor away from the doors, wherever none of its kind lives. It keeps 3 m from a hurt traveller or their grave and 1.5 m from a chest that got away (`stayedSpot`).
- **Reloads.** The question is not saved: a reload forgets it. Staying is saved before the scene starts, so a reload mid-scene lands on the next heir with the shield.
- **The scene** is painted by `core/setpiece.ts` (`hearth`), 11 s, skippable after 0.8 s, one still under reduced motion. With `renderer=none` only its captions show.
- `tests/homecoming-balance.test.ts` plays ten generations of staying against dying. `SHOW_BALANCE=1` prints the table.

## Telling the family (#803)

The river seal is the last one there is, so breaking it has an ending: by the fire that evening the living heir tells the whole family's story, then stands before the house in the village and plays on. Words, order and timing in `tale.ts` (pure), the flow in `home.ts`, the picture is `buildTelling` in `art/look/hearth.ts`.

- **When.** On the step after the seal's shot ends or is skipped. If the heir fell first, the page was reloaded, or the seal was broken before this existed, the door glows and its prompt is "Tell the family", ahead of "Rest by the fire". Once per kingdom: `slice.told` is saved as the scene ends, so a reload in the middle asks at the door again.
- **What it says.** One deed an heir, oldest first, from what the save keeps anyway (`deedsOf`, best first): a seal, a guardian, a cape brought home, a find, a shield made, a room first seen, coins, how far they got. Two neighbours don't get the same kind if the second has another. Up to 10 heirs have a page each, up to 20 share by twos, up to 30 by threes; in a longer family the oldest are named only. Pages with more than one heir use the shorter `.short` lines.
- **How long.** 30 s for eight heirs, never over 45 s. One press goes to the last picture, a second ends it.
- **What it changes.** The heir is healed as it starts. The life goes on: pouch, rooms and everything else stay as they were. `home:return` asks world/ to set the heir down in the village.

## Which rooms change

Rules live in `rules.ts` (pure, unit-tested). For the next generation:

1. **Candidates** are rooms whose current state has a successor: a non-base state that lists the current state in `from` (default `['base']`) and is allowed this generation (`minGeneration`, default 2). So a room moves forward along its chain, e.g. base, then scorched, then regrown, and never goes back to base or rerolls. A **reserved** state, one whose `deeds` are all event deeds (`spared`, `slain`, `paid`, `flood`), is never a candidate by chance: only its guardian outcome, or the river's turn, reaches it (`reservedState` in `rules.ts`).
2. Each candidate scores what the last heir did there: **a guardian outcome** 200 (only where some successor answers it, see below), **died** 100, each smash or broken wall 3, every 3 brambles 3, each kill 3 (a swarm counts once per spawn group, not per critter), every 3 Ember hits (`spell:attack` in that room) 3, visited 1.
3. Highest scores change first, so a guardian's room and then the death room always lead when they can still change. Equal scores rank by **area** (M3a): rooms the family has entered (this run or before, `RoomRecord.visited`) first, and among them rooms in the area the last heir died in. Ties left break by `Rng(kingdom.seed).fork('generation:<n>')`, so the same deeds always give the same kingdom.
4. Count: one per room the heir left a mark on, at least 2 and at most 3.
5. **Which state:** the heir's deeds in that room, strongest first (a guardian outcome, `died`, `smashed`, `fought`, then `visited` and `time`, which stand in for each other), are matched against each successor's `deeds`. The first deed some successor lists wins; ties and no match at all fall to the seed.

So with thirty changeable rooms the quiet part of the 2-3 changes lands where players will look: an heir who dies on the islands changes the river rooms they walked through, while forest rooms they fought through on the way still change (a fight outscores a walk).

```mermaid
flowchart LR
    D[deeds this run] --> S[score rooms] --> C[top 2-3 with a successor]
    C --> M{successor lists the<br/>strongest deed?}
    M -- yes --> P[pick among those]
    M -- no --> N[try the next deed,<br/>else any successor]
    P & N --> A[apply at handoff:<br/>room:changed, history.changes]
```

The strongest deed is the change's `reason` (`died`, `smashed`, `fought`, `visited`, `time`), and it picks the note's wording. `reason` says why the room changed, not which deed chose the state: an heir who died and fought where no state lists `died` gives `reason: 'died'` and, say, the scorched state. story/ and telemetry should read it that way. At the handoff each change emits `room:changed { roomId, from, to, generation, reason }` after `generation:started`, and the fallen heir's `history` entry lists the same changes (`from` / `to`), so the family tree can say what each heir changed. A reload mid-handoff announces them once, from the session that applies them.

## Guardian deeds and the bridge chain (M3a)

`guardian:resolved { guardianId, roomId, outcome }` records a deed in that run's `roomId` and in `GUARDIAN_ROOMS[guardianId]` (`rules.ts`; the troll's is `['bridge-foot']`). `guardianDeed()` maps outcomes to `ChangeReason`s: `spared`, `slain` and `paid` are themselves; `passed` records nothing, so a friendly troll's bridge stays as it is. The deed scores 200 only in a room with a successor that lists it, so the stag, whose rooms answer no guardian deed, changes nothing it didn't in M2.

**For the bridge chain (W2-03, #277).** The mapping is plain `deeds` data, so the rooms need nothing else from generation/:

| Room | State | `deeds` | `from` |
|---|---|---|---|
| ruined-bridge | `mended` | `['spared', 'paid']` | `['base']` |
| ruined-bridge | `fallen` | `['slain']` | `['base', 'mended']` |
| bridge-foot | the garden | `['spared', 'paid']` | `['base']` |
| bridge-foot | the troll cairn | `['slain']` | `['base', '<garden>']` |

Keep those `deeds` to guardian reasons only, so the states stay reserved and chance never moves the bridge. Both rooms change at the next handoff (200 each, above the death room). A mended bridge has no successor for `paid` or `spared`, so later tolls leave it mended; `slain` still drops it. `region.test.ts` and `two-regions.test.ts` run this against stand-ins (`river-stand-ins.ts`) until the real states land.

## The river's turn (M3a, D37)

Rules in `region.ts`. The flood clock is `riverReachedIn` in the slice: the generation whose heir first entered a river room. At each handoff to generation `n` where `n - riverReachedIn` is a positive multiple of 3, generation/ also picks a turn:

- **Kind:** `flood` unless the last river turn was a flood, then `silt`. If no room can take that kind, the other; if none can, there is no turn.
- **Rooms:** up to five river rooms not already among this handoff's 2-3 changes, picked by `Rng(seed).fork('region:<n>')`, each moved to a successor listing `flood`. A successor whose tell is `silted` is a silt state (it follows a flooded one); any other `flood` state is a flood.
- Decided at the death with the heir and saved in `pending`, so a reload never rerolls it. At the handoff it is pushed to `kingdom.regionEvents`, and `region:event { area, kind, generation, rooms }` fires once after `generation:started`, before the `room:changed` lines (the turn's own changes come last, `reason: 'flood'`). `changedRooms` includes them. They are not in the heir's `history[].changes`, since they aren't the heir's deeds, but the note tells the turn after the heir's own changes, so the next heir learns what the river did (#310). One room gets its own line (`note.change.<room>.<state>`); two or more get one sentence that names a room the family has seen, if the turn moved one, and counts the rest (`note.turn.<flood|silt>.<two|more>`, #359). If the family has seen none of the rooms the turn moved, the line names none (`note.turn.<flood|silt>.unseen`, #212). The map and the door tells show each room.

**For hud/ (W3-02) and the family tree (W3-03).** The card's river line reads `region:event`, or after a reload `kingdom.regionEvents.find((e) => e.generation === generation)`. Each entry has the kind and the rooms. story/ (W2-07) announces it with one chronicle line and one village bark on the same event.

**Village chains (M2).** Each changed village room has a third state that follows its M1 one, with a different door tell so the second change reads as new:

| Room | M1 state (tell) | Then (tell) |
|---|---|---|
| pot-corridor | `collapsed` (collapsed-floor) | `bridged` (cleared): a causeway through the hole, a fresh wall of pots |
| well-yard | `flooded` (flooded) | `overgrown` (overgrown): a pond round the well, thickets, washed-up crate |
| market-street | `opened-wall` (opened-wall) | `barricaded` (barricaded): crates across the broken shop front, new stock behind |

With 15 forest rooms at two states each, the kingdom keeps changing well past the slice's three generations: the unit simulation checks 10 generations never run short before generation 8, and a second check runs against the real rooms once the forest states land (#61, #62). Chaining a room's second state from its first (`from: ['<first>']`) doubles that room's life; two states both from base are alternatives, and the room changes once.

## Inherited chest

- **Each heir's look** (#59): `heir.look = lookFor(seed, generation, ageFor(generation))` from `src/art`, written at the handoff, so it is saved before the next heir is drawn and never rerolls. Ages run young, adult, old down the line, then round again (`ageFor` in `rules.ts`). `game:ready` backfills a missing look (M1 saves, fresh kingdoms). The fallen heir's look is copied into their `history` record for the family tree.
- Always holds the family heirloom, `founders-gauntlets`. Opening it (once per generation) emits `item:granted { itemId, source: 'inherited-chest' }`; magic/ records it in `kingdom.items` and `.finds` (#56). Found magic stays with the family (D11): `kingdom.items` persists across generations, so later heirs keep it even if they skip the chest.
- Generation 1 finds the founder's note. Later heirs find a note from the one who fell: where they died, one line per room they changed and one for the river's turn, e.g. *"I fell in the pot corridor. The corridor floor caved in where I fell. Dash across. The gauntlets are yours now."* That whole letter is kept with the heir who wrote it (`history[].letter`) for the Family tab.
- **The short letter** ([`notes-short.ts`](notes-short.ts), #634) is what play shows: where they fell, then the one change that matters most to the next heir, in 20 words or fewer, e.g. *"I fell at the weir. In the pot corridor, the floor has caved in. Dash across."* A way opened comes before a danger, and a danger before the rest; an ancestor's chest that opens now and the forest seal count as ways opened. A river turn counts only by rooms the family has seen (#212). It is written with the whole one (`shortNote`, `inheritedChest.note.short`); a letter from an older save shows its opening sentences (`openingOf`).
- hud/ (#43) renders `note:shown` (the short letter) as its linen card and `item:granted` as a toast; generation/ registers the item name as `item.founders-gauntlets`.

## The grandfather's chest (#70)

D33: the first heir to reach a `stash-chest` prop leaves the family blade in it, and it opens for that heir's grandchild (generation + 2). Rules in `stash.ts`, timing and events in `stashes.ts`, set pieces in `stash-scene.ts`.

```mermaid
sequenceDiagram
    participant H as heir (gen N)
    participant G as generation
    participant C as camera / player
    H->>G: walks within 2.4 m of the chest
    G->>G: kingdom.stashes += { opensFrom: N + 2, hiddenBy: name, generation, look }
    G->>C: cinematic:request stash-hide:kneel (kneel, lid, blade laid down, crest lights)
    Note over G: gen N + 1: crest barred and dim; a press shudders it, bark "not yet"
    Note over G: gen N + 2: crest gold and turning
    H->>G: interact
    G->>G: stash.opened = true, pendingGrants += id, save
    G->>C: cinematic:request stash-open:kneel (900 ms push, 3.6 s hold)
    Note over G: 0.5-3 s the grandfather flickers in, lays the blade in, fades
    Note over G: 3-3.9 s the heir lifts it
    G->>G: 3.9 s flare: chest:opened (kind stash), stash:opened, item:granted { ancestor-blade, source: stash }
```

- **One stash per chest, once.** Nothing re-hides after it opens. The chest's interactable shows `prompt.stash.locked` until it may open, then `prompt.open`.
- **One chime.** audio/ chimes on both `chest:opened` (kind `stash`) and `stash:opened`, so both wait for the flare and fire together; its cue gap plays the chime once.
- **Skippable after 2 s** (`skipAfterMs`): a skip hands the blade over (with the flare's events) as the camera eases back.
- **No lost blades.** The grant waits for the flare, so the stash id sits in the slice's `pendingGrants` until then. Leaving the room mid-opening grants it at once. A reload mid-opening grants it at `game:ready`, quietly: `item:granted` only, no flare, chime or `chest:opened`.
- **The trigger** is walking within 2.4 m of the chest (`HIDE_RADIUS`), not entering the room, so an heir crossing old-shrine on the way north isn't stopped at the door; the chest sits on the path between the doors.
- **Notes.** The hiding heir's death note tells the child where the blade is and that it isn't theirs; the child's note tells the grandchild it should open now.
- **Staging** (`STAGE` in `stash.ts`, in the chest's own frame, so a turned chest turns the shot): the heir kneels beside the chest, the grandfather stands behind it to one side facing the camera, and the camera pushes in to 3.8 m at a 20 degree pitch. The art spike's 120 px heads need about 2.5 m; the greybox heir is too wide to share that frame, so pull in once #59 lands.
- **Placeholders for #59 / #51.** `buildAncestorFigure(look)` in `stash-scene.ts` is a translucent capsule with a cape and beard. Swap it for `buildHeir({ ...look, age: 'old' }).group` from src/art; the opacity driver works on any materials it returns. `hiddenBy.look` falls back to a seed-derived look when `kingdom.heir.look` is absent. The lid is a slab over world/'s greybox marker until the forest kit's chest replaces it.
- **Where.** Any room state with a `stash-chest` prop. In the slice that is old-shrine (#54, prop `stash-chest` at (0, -2.2), facing south).

## Adding a variant

Author it in `world/rooms/variants.ts` or the room's file (see world/'s README). Give it `deeds` (which `ChangeReason`s favour it) and, to follow another state, `from`. Then add note lines in `notes.ts`: `note.change.<room>.<state>` and optionally `.died` / `.smashed` / `.fought` versions. Without them the note falls back to *"The {room} has changed since I passed."* Every state also needs its rank and line in `notes-short.ts` (a test says which are missing). River states don't edit `notes.ts`: their notes sit in the room file's `content.notes` (see world/'s README, River room content) and arrive here as `RIVER_NOTES`. A guardian deed the room's own change doesn't tell (sparing a troll whose bridge is already mended, or the Old Stag, whose glade has no state for it) gets `note.deed.<room>.<deed>` as well, when that key exists (#340, #360). It shows unless the room moved to a state that lists the deed. `note.deed.<room>.<deed>.fawn` is for an heir who met the fawn (`guardianForms`).

## Debug

`__game.do('nextGeneration')` (die where you stand and hand over now), `__game.do('continueRun')` (press continue), `__game.do('homeAnswer', stay)` (answer the question), `__game.home` (`phase`, `open`, `seconds`, `untold`, `closeAt`), `__game.awaitingContinue` (generation waiting on continue, or null), `__game.generationChanges` (changes per generation), `__game.pendingHeir`, `__game.deeds` (the living heir's, per room, from the save), `__game.runSoFar` (their banked coins and time played, from the save), `__game.history`, `__game.changeableRooms`, `__game.regionEvents`, `__game.riverReachedIn` (the flood clock). Stashes are in `__game.kingdom.stashes`.

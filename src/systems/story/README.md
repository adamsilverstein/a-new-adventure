# story/ - owner #58 / #68

Salience storylets (D21): small authored lines that fire when the world-state matches them. The most specific match wins. Village witnesses ([#68](https://github.com/adamsilverstein/a-new-adventure/issues/68)) say them when the heir talks to them.

| | |
|---|---|
| Emits | `storylet:fired`, `bark:show`, `bark:hide` (a yield line, once the guardian is slain or spared), `npc:talked` |
| Consumes | `generation:started` (chronicle), `room:entered` (witnesses, place lines), `room:exited`, `kingdom:reset`, `npc:talked` (a talker another system owns: the troll) |
| Writes | slice `systems.story`: `fired` (count and last generation per storylet) and `chronicle` (this generation's line) |
| Reads | the whole `ctx.kingdom` and `ctx.run` as facts; room names, areas and `RoomStateDef.npcs` from `world/rooms` |
| Registers | one interactable per witness (`<roomId>:npc:<npcId>`, prompt `prompt.talk`), a static cylinder collider each |

| File | What |
|---|---|
| [`storylets.ts`](storylets.ts) | `Storylet` type, conditions, `pick()` (pure), `validateStorylets()` |
| [`facts.ts`](facts.ts) | `buildFacts(save, rooms, run)`: the flat facts snapshot |
| [`content/`](content/) | The storylets and their text: [`chronicle.ts`](content/chronicle.ts), [`places.ts`](content/places.ts), [`witnesses.ts`](content/witnesses.ts); [`index.ts`](content/index.ts) lists them |
| [`npcs.ts`](npcs.ts) | Where witnesses stand, their heights and their sway; the models are in `src/art/villagers` |
| [`index.ts`](index.ts) | The system: triggers, fired state, `bark:show` |

## How a line fires

1. A trigger asks a channel for a line: `generation:started` asks `chronicle`; `room:entered` asks `place` (adding `here`, `hereState`, `cameFrom`, `hereChangedNow`, `relicHere` for a fallen heir's pouch or `pouchHere` for the living heir's own after a reload, unless the heir lands on it and takes it up at once, and `hereIsLastRoom`); talking to a witness emits `npc:talked` and asks `bark` (adding `npc` (the role), `npcId` and `here`). An `npc:talked` from another system (guardian/'s troll) asks `bark` the same way, with `npc` set to its id (`troll`).
2. story/ builds the facts and drops storylets that are on another channel, `once` and already fired, still cooling down, or whose line has a placeholder the facts lack (a death with no room has no `{lastPlace}`), so a raw `{name}` never reaches the screen.
3. Of those whose every condition holds, the one with the **most conditions** wins. Ties are a weighted draw from an rng seeded by the kingdom seed, generation, channel and how many lines have fired, so a reload replays the same pick.
4. It emits `storylet:fired`, then `bark:show` with the line filled from the facts. `chronicle` lines go out on the `chronicle` channel; `place` and `bark` lines on `bark`.

The chronicle fires at most once per generation. A reload re-shows the same line without firing another. The chronicle's `bark:show` is emitted inside story/'s `generation:started` handler, so it reaches hud/ just before hud/ sees `generation:started`: hold it for the card.

## Witnesses

A room state's `npcs` (`NpcDef`) says who stands where. Room data is the only source: #55 places the elder and the child (village square), the shopkeeper (market street) and the widow (back alley, by the forest gate). Need another role? Ask world/ for a spot. In the forest, woodcutter-camp's `cleared` state (world/, #94) places two `woodcutter`s, who share their lines. A state's own `npcs` always wins.

On the river (M3a, #281) each room file exports its witnesses for the states to list: `FERRY_LANDING_WITNESSES` (the `ferryman`, once the ferry runs), `MILL_RACE_WITNESSES` (the `miller` and `miller-child`) and `FISHERS_HUT_WITNESSES` (the `fisher-child`, in base). A state shows only the witnesses in its own `npcs`; `deriveState` copies them from the state it derives from, so only a hand-written state needs to list them again. Each role has its model in `src/art/villagers` (see "Villagers" in [src/art](../../art/README.md)); a second witness of a role, with an id ending in `-2`, wears its other look where it has one.

Witness lines are written with `witness(role, lines)` in [`witnesses.ts`](content/witnesses.ts): each gets `npc: role` added to its conditions, the role's speaker name, and a one-generation cooldown, so a topical line is said once per heir. Lines with no other condition are small talk with no cooldown, so talking always gets an answer. Every role needs at least one.

The bark's `position` is above the witness's head, its `durationMs` scales with the text (2.5 to 7 s).

## The troll (#278)

guardian/ registers the troll's talk interactable as `<roomId>:npc:troll` at its head and emits `npc:talked { npcId: 'troll' }` when the heir talks to it, pays its toll (`guardian:troll:now` is `paid`), is short for the toll (`pouch` under 30, nothing recorded), spares it on the deck (`now` is `spared`) and when it hands over its gift (`guardian:troll:gifted` turns true; a `once` line fits). story/ answers on `bark` with `npc: 'troll'`, the line shown above it. The troll's lines are in [`troll.ts`](content/troll.ts) (#282).

Its fight has three more moments with a line, which story/ asks for itself, adding `moment`: `fight` on its first hit (`enemy:hit` of kind `troll`) or first wind-up (`fx:sound` `troll-heave`, `troll-grunt`, `troll-snort`), `stuck` on `troll-stuck`, and `yield` on `guardian:yielded`. The `fight` moment also carries `fightBy`: `swing` when the hit came first, `step` when the wind-up did, so "you swing at me?" answers only a swing (#334). Each is said once a visit, above the troll, and only from lines that match on `moment`, so a spent moment never falls back to small talk mid-fight.

## Writing a storylet

Add it to a file in `content/` and its text to that file's strings. `npm test` checks every line has text, uses only placeholders the facts provide, and stays short (110 characters).

| Field | |
|---|---|
| `id` | Unique, `<channel or cast>.<name>` |
| `channel` | `chronicle` (generation card), `place` (entering a room), `bark` (a speaker) |
| `when` | Fact name to condition. A bare value means equal; or `{ eq, ne, gt, gte, lt, lte, in, exists }`, all of which must hold. Each key adds one to salience |
| `line` | String key. `{name}` placeholders are filled from text and number facts with plain names |
| `weight` | Relative chance among equally specific matches (default 1). `chronicle.remembers` carries 0.5, so the family line (`chronicle.elders`) is drawn about twice as often against it (#323) |
| `once` | Fire at most once per kingdom |
| `cooldown` | Generations before it may fire again (default 0) |
| `speaker` | String key for who says it; absent for the narrator |

Write warm storybook lines: short, a little bittersweet, no gore. The forest guardian is the Old Stag (D32); lines that name it are data, so a different guardian is a text change. Give a general line a more specific sibling rather than a long one with branches.

### Example 1: the general chronicle line

```ts
{ id: 'chronicle.fell', channel: 'chronicle', when: { lastCause: 'died' }, line: 'story.chronicle.fell' },
// 'story.chronicle.fell': '{lastHeir} fell in the {lastPlace}. Now {heir} takes up the sword.'
```

Salience 1: it fires after any death unless something more specific matches.

### Example 2: a more specific sibling with a cooldown

```ts
{ id: 'chronicle.mercy', channel: 'chronicle', when: { lastCause: 'died', 'guardian:old-stag:spared': { gte: 1 }, sealsBroken: 0 }, line: 'story.chronicle.mercy', cooldown: 2 },
// 'story.chronicle.mercy': '{lastHeir} fell in the {lastPlace}. Deep in the forest, the Old Stag remembers a mercy.'
```

Salience 3 beats the general line once an heir has spared the Old Stag, then rests for two generations so the card doesn't repeat it.

### Example 3: a once-only place line

```ts
{ id: 'place.forest-edge.first-relic', channel: 'place', when: { here: 'forest-edge', 'relic:forest-edge': true }, line: 'story.place.first-relic', once: true },
// 'story.place.first-relic': 'Something of the family\'s glints in the grass.'
```

Fires the first time an heir walks into the forest edge while a relic lies there, never again for this kingdom.

## Facts

Built fresh for every trigger by `buildFacts()`. Absent facts are left out, so `{ exists: false }` tests for them. Plain camelCase names double as placeholders.

| Fact | |
|---|---|
| `generation`, `heir`, `bank`, `heirs` | Current generation and heir, banked coins, heirs before this one |
| `deaths`, `deaths:<roomId>` | Family deaths, in total and per room |
| `founder` | The first heir's name |
| `lastHeir`, `lastCause`, `lastRoom`, `lastPlace`, `lastArea`, `lastRoomDeaths`, `lastRoomDeathsWord`, `lastCoinsLost`, `lastCoinsBanked` | The heir before this one. `lastPlace` is the room's name, lower-cased for mid-sentence; `lastRoomDeathsWord` is the count spelled out to open a sentence ("Two", up to "Ten", then "More than ten") |
| `elderHeir`, `elderCause`, `elderRoom`, `elderPlace` | The heir before that |
| `heirLine` | Every heir before this one, oldest first: "Aldric, then Jory, then Osric". Past four, the middle is counted ("Aldric, then 4 more, then Wren"). Ends with `lastHeir`, so a line can put `{lastPlace}` right after it |
| `room:<id>`, `room:<id>:changed`, `visited:<id>` | A room's state, the generation it changed (non-base only), whether any heir has been |
| `changedRooms`, `changedThisGeneration`, `roomsVisited` | Counts of the above |
| `relics`, `relicCoins`, `relic:<roomId>`, `lastRelicWaiting` | Relics waiting where heirs fell; whether the last heir's is still there |
| `changedPlace`, `changedOthers`, `changedUnseen`, `changedElsewhere` | Name of one room an heir has seen that changed at this handoff (another room than `lastRoom` when there is one, since lines already name that), how many other seen rooms changed with it, and how many rooms no heir has entered changed too, and whether the named room is not `lastRoom`. Unseen rooms are never named, since the map can't show them (#212). Any chronicle line that doesn't use `{changedPlace}` gets a sentence naming it added on the card, plus one owning up to unseen changes (`chronicleChanges`, QA P6) |
| `lastFound` | The last item the last heir found |
| `items`, `finds`, `item:<id>` | Distinct items, every find, copies owned per item |
| `stashesHidden`, `stashesWaiting`, `stashesOpened`, `stashHider`, `stashPlace` | Ancestor chests; waiting means this heir may open one now, and who hid it where |
| `guardian:<id>:met`, `:spared`, `:slain`, `:disposition`, `:last`; `guardiansSpared`, `guardiansSlain` | Guardian memory. The totals count every guardian, so a line about the Old Stag matches `guardian:old-stag:*` |
| `guardian:<id>:paid`, `:gifted`, `:now` | Tolls paid, whether its gift was given, and this generation's ending with it (`paid`, `spared`, `slain`, `passed`; absent until it ends) |
| `trollPayer`, `trollSparer`, `trollSlayer` (and `oldStagSparer`, `oldStagSlayer`) | The latest heir who paid, spared or slew that guardian: `<guardian id in camelCase>Payer`, `Sparer`, `Slayer`. Absent until one has |
| `seal:<id>`, `sealsBroken` | Seals |
| `danger` | How dangerous the kingdom has grown, 0 to 3 (`@core/danger`, #569). `place.danger-1` to `-3` say so on the doorstep, once each. A family that jumps a level hears only the higher line, which is fine: each says how things stand now |
| `waystone:<id>` | A lit waystone (true; absent while dark). `place.waystone` points at the village one once (#334) |
| `lastAreaDeaths` | Family deaths in `lastArea`, so a line can mark the first fall on the river |
| `riverTurns`, `lastRiverTurn`, `riverTurn`, `riverTurnPlace` | The river's turns (`kingdom.regionEvents`, D37): how many, the last kind, this handoff's kind (absent unless the river turned now), and one room it moved that an heir has seen. generation/ saves the turn before `generation:started`, so the chronicle sees it |
| `pouch`, `runRooms` | This run |

## Debug

`window.__game.story` is `{ fired, chronicle, shown }` (`shown`: the last 20 lines). `__game.do('storyFacts')` returns the facts; `__game.do('tell', channel, extraFacts?)` fires a line and returns its id.

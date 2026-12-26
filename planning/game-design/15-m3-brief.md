# 15 M3 brief: the river, the castle and the sealed chamber

*The hand-off to the M3 build agents. Builds on D34 (M3 one region per step), [14-m2-brief.md](14-m2-brief.md), [03-macro-structure.md](03-macro-structure.md) and the merged M2 slice ([#106](https://github.com/adamsilverstein/a-new-adventure/pull/106), [docs/M2-INTEGRATION.md](../../docs/M2-INTEGRATION.md)). Planning issue: [#134](https://github.com/adamsilverstein/a-new-adventure/issues/134).*

## Status: M3a re-read against #34, issues filed

**Build starts after the M2 stranger playtest ([#34](https://github.com/adamsilverstein/a-new-adventure/issues/34)).** This brief is the plan on today's evidence. #34 is the first real test of the hook, and its findings can reshape M3a: change the room count, move budget from content to tells, or change the troll. [What #34 could change](#what-34-could-change-in-m3a) lists the findings that would. The lead re-reads this brief against the #34 report before filing any M3a issue.

### The #34 re-read (2026-11-08)

#34 ran as an AI proxy ([gate.md](../../docs/playtest/sessions/gate.md)): three AI players, a go on the rule, readability proven and fun not. Every finding has a merged fix ([#207](https://github.com/adamsilverstein/a-new-adventure/issues/207)-[#215](https://github.com/adamsilverstein/a-new-adventure/issues/215), [#204](https://github.com/adamsilverstein/a-new-adventure/issues/204)). Read against [What #34 could change](#what-34-could-change-in-m3a), **M3a goes ahead as written: 15 rooms, the troll, the river's turn.** None of the table's triggers fired: the tells reached all three players (11 of 11 changed rooms entered after their tell), runs had choices once they lasted, and the stag spare was the strongest moment in any session. The findings add these rules to the tasks:

| #34 finding | Fixed by | M3a rule | Task |
|---|---|---|---|
| Exits didn't read as exits; blocked exits gave no feedback (F1, F7) | #192, #204, #208, #209, #246 | River rooms get exit markers and barred-exit feedback from their first PR; the room tests cover river doors | W1-04, 05, 06 |
| Attack aim and controls weren't taught (F2, F5) | #211 | Deflect is a new verb, so it's taught the same way: a one-time hint at the first perched caster | W3-02 |
| Early runs short and harsh (F3, O12) | #213, #239 | River tuning stays harder (D19); integration measures hits per room with Assist off as well as on | W3-05 |
| Attack on the death card skipped the card (F4) | #207 | The toll is paid with interact only; attack near the post never pays or starts talk | W2-04 |
| Chests that couldn't be opened or reached (F8) | #215 | Every river chest and prize is reachable in every state, with its prompt from the side the heir arrives | W1-04, 05, 06, W2-01, 02, 03 |
| No "what now" after the seal; sparing showed nothing (F9) | #215 | The river seal reuses the where-next caption, pointing at the castle portcullis; sparing the troll confirms at once | W3-01, W2-04 |
| Family story text slips (F10) | #212 | The style-guide lint gains a check for multi-heir lines naming the wrong place | W1-02 |
| Changes in rooms the player couldn't find (F11) | #212 | Already in the brief: changes favour rooms the family entered; every river room has a map cell | W1-10, W3-03 |
| Art or audio reads as placeholder (the last row of the table) | - | Adam's listening notes on [#261](https://github.com/adamsilverstein/a-new-adventure/pull/261): the music still sounds synthesized; he wants real-sounding instruments, an ethereal guitar. The river sound builds on that refinement ([#262](https://github.com/adamsilverstein/a-new-adventure/issues/262)), which runs alongside wave 1 | W2-09 |

O8 and O11 stay open: only humans can say it's fun. The human stranger test ([#216](https://github.com/adamsilverstein/a-new-adventure/issues/216)) runs when testers are available, and the M3a check keeps its returning stranger if one is willing (D39).

## The question

M2 asks whether the kingdom remembering makes players want one more run. M3a asks the next question: **does the hook hold up in a second region, where a family's choices have bigger and longer consequences?**

1. Does a guardian's memory (the troll your father spared) change how a player approaches the bridge?
2. Do the river's changes read as the family's doing, and do players route by them?
3. Does the second region feel like more game, not more of the same?

## M3 in three steps (D34)

Each step ships to itch.io and gets a short check before the next starts.

| Step | Region | New | Rooms | Room-states | Status |
|---|---|---|---|---|---|
| **M3a** | River and ruined bridge | The troll guardian (spare, slay or pay), the ranged caster's role, the river's own generational change, waystones | 15 | 45 | This brief, in full |
| M3b | Castle dungeon | Keys and locks, the teleport network, the tank enemy, the castle guardian | ~15 | ~45 | Sketch below. **First on the cut list** |
| M3c | Sealed chamber | The last seal, the treasure (the family's history), the ending | ~2 | ~6 | Sketch below |

After M3c comes the free web launch (07, milestone M3). If M3b is cut, the chamber's door moves to the river seal and the game has three seals instead of four (P5-05).

```mermaid
flowchart LR
    P34[#34 M2 stranger playtest] --> R[Re-read this brief<br/>against the findings]
    R --> A[M3a river<br/>build, QA, itch]
    A --> CA{M3a check}
    CA -- go --> B[M3b castle]
    CA -- fix --> A
    CA -- cut castle --> C
    B --> CB{M3b check} -- go --> C[M3c chamber]
    C --> CC{M3c check} --> L[Free web launch]
```

## Lessons from M2 that shape M3a

| M2 finding | Source | M3a rule |
|---|---|---|
| Door tells were off screen on arrival in 4 of 5 forest rooms | QA H1, fixed by #114 | Every river room uses the tell pins from day one; `tell-pins.test.ts` covers river rooms |
| Going to look paid about 1.6 coins | QA H2, fixed by #116 | Every changed river state carries a prize from its first PR; `prizes.test.ts` covers river rooms |
| The stag kneeled in 2-5 s | QA H3, fixed by #119 | The troll's fight is tuned by a `fight.test.ts` simulation before any art, with a length target |
| Six guardian cues had no sound | QA H4, fixed by #115 | `audio/catalogue.test.ts` already fails on an unknown cue; the troll's cues are listed in this brief |
| Integration-only fixes where two PRs met (cast pose, the grandfather's heir) | M2-INTEGRATION | This brief names the cross-PR seams per task, so owners agree them before integration |
| M2 shipped about 135 text lines against a budget of 80 | Counted in `story/content/` and `generation/notes*` | Text is cheap; review is the cost. Hence the style guide and sampled batches below |
| CI was blocked by GitHub billing | M2-INTEGRATION | Integration keeps the local full-suite stand-in until CI runs again |
| Scorched rooms didn't look burned; floors and pits need contrast | Polish #143 | The river kit ships burnt variants from day one, and gaps over dark water keep a clear floor-to-pit value step (no colour alone) |
| A non-dodger died before the stag's kneel | Polish #132 | The troll carries the same survival target (above) |
| Chasers walk round long blocks, but not round a block flush with the room edge | Polish #139 | Islands and the weir leave an open end or a gap in every long block a chaser must pass; a full-width wall needs a gap or a door |
| Edge pins showed during cinematics | Polish #146 | The river seal and the troll's gift reuse the hidden-pins rule; their screencasts check it |
| `barricaded` on an open door read as shut | #95 | `barricaded` only on a door the state blocks, checked by `validateRooms()` |

## M3a goal

The river and ruined bridge from [03-macro-structure.md](03-macro-structure.md): "generational terrain at its strongest; the troll guardian; ranged caster; the spare-or-slay guardian." About 45-60 minutes of new play: three or four generations that reach the river. The troll at the ruined bridge is one of the three showcase moments (P5-15), so it gets the same care as the grandfather's chest.

## M3a scope: what's in

| Area | Contents |
|---|---|
| Level design | 15 river rooms beyond the forest seal, each with base plus two generational states (45 room-states). A route choice (south bank or the islands), a generational shortcut (the ferry), and the long way round (the old ford) |
| Guardian | The bridge troll, Old Tollan (name is a default, see the style guide): talk, pay the toll, fight, spare or slay. It remembers every heir by name. Its outcome changes the bridge itself |
| The river's own change | The river rises and falls across the region every third generation (D37), on top of the usual 2-3 deed-driven changes |
| Enemies | The ranged caster's river role: perched casters across water, deflecting bolts back, crossfire pairs. Rushers and swarms (midges) return, tuned harder by region (D19). The tank waits for M3b |
| Magic and progression | Seven new items (catalogue below), a river shrine, the troll's gift. Same stacking rules (0.6 curve) |
| Travel | A waystone pair lit by breaking the forest seal: the village square to the seal-stone (D35). Runs still start in the village |
| Story | River witnesses (the ferryman, the miller's family, a fisher child), the troll's lines, village witnesses who hear about the river, chronicle lines. About 250 lines, drafted by agents against the style guide and spot-checked by Adam |
| Art | A river kit in `src/art/kit/`: water surface, reeds, willows, the mill, bridge pieces in three conditions, the troll |
| Audio | A river ambience bed, a river exploration layer on the existing music director, the troll's cues |
| Screens | The map grows a river band; the family tree records troll deeds and the river's turns |
| Telemetry | M3a counters and difficulty targets (below), and a director-time log for O1 |

## M3a scope: what's out

The castle, keys, locks and the teleport network beyond one waystone pair · the tank enemy · a second spell or spell switching · side caves · runtime AI · voice · new dynasty · boons (O9 stays parked unless #34 says runs lack decisions) · a fourth village state · AI-generated meshes or downloaded audio.

## The river

Fifteen rooms through a new north door in seal-stone, sealed until the forest seal is broken (`sealedBy`). willow-gate splits into the south bank (set A, fights and witnesses) and the islands (set B, dash gaps and casters); they meet at bridge-foot. The ruined bridge is the troll's arena; the river seal is on the far bank. The old ford is the long way round to the seal, opened by low water or by the fallen bridge.

```mermaid
flowchart TB
    SS[seal-stone<br/>forest, north door sealed until the forest seal breaks] --> WG[willow-gate<br/>first sight of the river]
    WG --> RS[reed-shallows<br/>perched casters]
    RS --> MR[mill-race<br/>the miller's family] --> FL[ferry-landing<br/>the ferryman] --> DO[drowned-orchard<br/>midge swarm] --> TH[toll-house<br/>the troll's toll post]
    FL -. ferry shortcut, from gen 2 .-> WG
    WG --> ST[stepping-stones<br/>dash gaps over water]
    ST --> HI[heron-island<br/>river shrine] --> FH[fishers-hut<br/>fisher child, kingfisher feather] --> WE[weir<br/>crossfire] --> OH[otter-holt<br/>hidden chests]
    TH --> BF[bridge-foot<br/>calm before]
    OH --> BF
    BF --> RB[ruined-bridge<br/>the troll]
    RB --> RSL[river-seal<br/>the seal; castle portcullis beyond]
    TH -. old ford: low water, or the fallen bridge .-> OF[old-ford] -.-> RSL
```

| Set | Rooms | Base by | States by | Review batches |
|---|---|---|---|---|
| A, south bank | willow-gate, reed-shallows, mill-race, ferry-landing, drowned-orchard, toll-house | W1-04 | W2-01 | A1 (first three), A2 (last three) |
| B, islands | stepping-stones, heron-island, fishers-hut, weir, otter-holt | W1-05 | W2-02 | B1 (first three), B2 (last two) |
| C, the bridge | bridge-foot, ruined-bridge, old-ford, river-seal | W1-06 | W2-03 | C |

Map cells: the river runs west to east at map y -10 to -14, above the forest (seal-stone is at 1, -9). The castle teaser (a closed portcullis) stands on river-seal's north wall and is not a door in M3a.

### Generational states

Every river room has `base` plus two authored states, using M2's deed vocabulary plus four new reasons. A state may follow another (`from`), and every changed state carries a prize and a tell.

| Deed (`ChangeReason`) | Typical river state | Door tell |
|---|---|---|
| `died` | a cairn on the bank, a capsized boat, a broken jetty | `collapsed-floor` |
| `fought` | scorched reeds, a burned-out jetty opens a side path | `scorched` |
| `smashed` | the miller rebuilds, the ferryman returns, a path is cleared | `cleared` |
| `visited` / `time` | reeds close a channel, willows overgrow the path | `overgrown` |
| `flood` (new, the river's turn) | high water: low paths drown, the islands shrink, new channels open for dash routes | `flooded` |
| `flood` following `flooded` | silt: the water falls back and leaves sandbars and new ground | `silted` (new) |
| `spared`, `paid` (new) | the troll mends the bridge; its garden appears at bridge-foot | `mended` (new) |
| `slain` (new) | the bridge span falls into the river; a troll cairn at bridge-foot; the old ford's stones are passable | `collapsed-floor` |

**`barricaded` means barred (#95).** In the forest, a `barricaded` tell on a door that was still open read as a shut door on the only route to the guardian. On the river, `barricaded` is used only on a door the state really blocks, and `validateRooms()` (W1-01) fails any state whose `barricaded` tell sits on a door it leaves open.

**The bridge chain.** ruined-bridge's states are driven by the troll, not by chance: `base` (broken: missing planks, the troll lives under it), `mended` (deeds `spared`, `paid`), `fallen` (deed `slain`, blocks the north door). generation/ scores a guardian outcome in its room at 200, above a death's 100, so the bridge always answers the troll at the next handoff. Slaying is quicker today and costs the family the bridge for good: every later heir takes the old ford, which is longer and guarded by perched casters. That cost is the point of the choice.

**The river's turn (D37).** Every third generation after the family first reaches the river, generation/ fires one `region:event` (`flood`, then `silt` the next time) and moves up to five river rooms that have a `flood` state along their chains, on top of the usual 2-3 changes. One chronicle line and one village bark announce it. It is the region-wide change the macro chart promises, bounded so it stays testable: at most five rooms, always the same rooms for the same seed, never a reroll.

**Swarms count once.** generation/ already scores a swarm as one fight per spawn group, not one per critter (`swarmsFought`, since #97), so seven-midge swarms don't outweigh a death or a rusher fight. W1-10 adds a test with a seven-critter swarm to keep it that way.

**Changes across two regions.** With 30 changeable rooms, picking at random spreads changes thin. generation/ now fills the random part of the 2-3 changes from rooms the family has entered, favouring the area the last heir died in. Forest rooms keep changing when heirs pass through them.

**Pacing (heirs who have broken the forest seal).** The first river heir takes the waystone, reaches willow-gate, learns perched casters and deflection, and usually dies on the south bank or the islands. The next sees the first river changes and probably meets the troll. The third has met the troll's memory: friendly and a mended bridge, a cairn and the long way, or a wary troll who remembers who paid.

## The bridge troll

Old Tollan has kept the bridge for a thousand years and remembers the founder. It is gruff, fair and funny, never cruel (tone, 04). It is the game's "living memory" (P6-03) and the showcase moment "the troll your father spared still guards the bridge" (P5-15, P6-16).

### Meeting it

The troll stands at the south end of the bridge. Interact talks (D16): one line chosen by story/ from what it remembers. No dialogue trees: the choice is made by acting.

- **Pay the toll.** A toll post beside it (prompt "Pay 30") takes 30 coins from the pouch through `pouch:spend`. The troll steps aside: outcome `paid`. This is the first use of coins beyond banking, and it makes push-or-bank sharper: a full pouch buys a safe crossing (D36).
- **Fight.** Stepping onto the deck without paying, or striking it, starts the fight.
- **Walk away.** Nothing is recorded but `met`.

### The fight (W1-08, numbers in `guardian/tuning.ts`)

The arena is the bridge deck: long, narrow, with gaps where planks are missing (dash gaps, the existing toy).

| Move | Tell | Effect | Opening |
|---|---|---|---|
| Club slam | 1.0 s: club raised, shadow ring on the deck, `troll-heave` | Half a heart, a shockwave 3 m along the deck. A slam on a marked weak plank breaks it (`block:break`): the arena changes mid-fight | A missed slam sticks the club in the deck for 1.8 s |
| Boulder lob | 0.8 s: lifts a stone, landing ring, `troll-grunt` | Half a heart at range. Too heavy to deflect, so it answers an heir plinking with Ember from far away | Its recovery, 1.0 s |
| Sweep | 0.6 s: arm wound back, `troll-snort` | A wide hit in front with knockback towards the rail (the rail holds; a gap edge uses M1's single-fall rule) | None: the punish for crowding |

- **Guard and poise** as the stag (QA H3): outside an opening a hit chips 0.25; every 14 damage breaks its poise; it can't be stunlocked.
- **Health** 40 (stag 30). **Target length:** a plain chase-and-swing heir with M2-level items kneels it in 25-45 s at 100% damage, sees at least two slams and one stuck club, and a half-dodger reaches the yield with a heart left. **A heir who never dodges reaches the kneel with at least half their hearts** (no items, the gauntlets, or blade and gauntlets), the stag's rule from #132, so every stranger gets the spare-or-slay choice. `fight.test.ts` simulates all three before W2 art lands, with the same margin #132 kept for QA's real non-dodger taking more hits than the sim's.
- **Yield** at 20%: it sits down heavily and drops the club (`troll-sit`). Spare by walking off the deck at either end, which guardian/ detects as leaving the spawn's `arena` (below), not only on `room:exited` as for the stag; slay with one deliberate swing after the 0.8 s grace (`troll-fall`). Spells and deflected bolts never slay (the stag's contract).

### Memory (W2-04)

`kingdom.guardians.troll` with the new `paid` count and `gifted` flag.

| Last outcome | Next heir meets | Bridge next generation |
|---|---|---|
| none, or the heir fled or died | a wary troll; the toll is 30 | `base` (broken) |
| `paid` | a wary troll who names who paid ("Your mother paid. Will you?") | `mended` |
| `spared` | a friendly troll: no toll, lets them pass, chats | `mended` |
| `spared`, then a later heir `passed` | after two generations of friendship, the troll gives its gift once: `bridge-iron` (`item:granted`, source `gift`) | stays `mended` |
| `slain` | no troll, ever again. A cairn at bridge-foot; witnesses remember | `fallen`; the old ford opens |

The river seal's keeper is the troll (`SEAL_KEEPERS['river-seal'] = 'troll'`). Paid, passed, spared or slain all resolve it for the generation, so the seal is ready.

**Troll cues** (`fx:sound`, for audio W2-09 and the catalogue test): `troll-heave`, `troll-slam`, `troll-grunt`, `troll-snort`, `troll-stuck`, `troll-sit`, `troll-fall`, `troll-laugh`, `toll-coins`, `plank-break`, `river-seal-crack`.

## The caster's river role (W1-07)

The caster has existed since M1 but never had a place to shine. The river is built around it, so it becomes the region's signature enemy (03).

- **Perched** (`SpawnDef.perch`): casters on islands, the weir and the far bank hold their spot and never close. Water and gaps keep the heir from them; their bolts already fly over gaps.
- **Deflect:** a swing that meets a bolt within 0.18 s of contact (`mods.deflectWindowMs` adds to it) sends it back as `deflect:attack` (2 damage, staggers). A swing outside the window still swats the bolt, as in M1. This gives the dash-smash player an answer to range that isn't Ember.
- **Crossfire pairs:** two perched casters at right angles, authored in reed-shallows and weir. Old-ford had one until the tank took its far bank (#570); a single caster covers its crossing now.
- **River look:** the reed-caster, from the river kit. Same tells (red flash, growing orb), so it reads without colour.
- **Region tuning (D19):** river rushers +1 health and 10% shorter recovery; midge swarms 7 critters. A per-area table in `enemies/tuning.ts`.

## Magic and progression

Found, never bought (D11). Stacking unchanged: the k-th copy adds `base x 0.6^(k-1)`. Every new mod gets a cap test in `magic/rules.test.ts`.

| Item | Where | One copy grants | New `HeirMods` field |
|---|---|---|---|
| `kingfisher-feather` | fishers-hut chest (first find) | A second dash before the cooldown; more copies shorten the recharge | `dashCharges` |
| `skipping-stone` | River shrine | Ember bolts skip once to a second target | `spell.bounces` |
| `reed-whistle` | River shrine | A wider deflect window | `deflectWindowMs` |
| `willow-band` | River shrine | A quarter heart back when a room's enemies are all down | `healOnClear` |
| `ferrymans-coin` | The ferryman's gift, once the ferry runs (ferry-landing `cleared`) | Recovered relics pay 25% more | `relicBonus` |
| `lantern-moth` | otter-holt hidden chest | Hidden chests and prizes within 6 m glint through walls | `revealRadius` |
| `bridge-iron` | The troll's gift (above) | +1 smash damage and heavier knockback | none (`smashDamage`) |

The river shrine (heron-island) offers from the river pool first (skipping-stone, reed-whistle, willow-band), then the forest pool, favouring what the family has least of, seeded as in M2. M2's six items plus these seven make 13 of the game's ~25 (D40, see the throughput check).

## Text, items and the style guide (D34)

Agents draft every line and item. Adam spot-checks a sample of each batch.

### Line budget for M3a

| Asset | Lines |
|---|---|
| Place lines for river states (about 2 per changed state, 30 states) | 60 |
| Inherited-note lines for river changes (1 per state) | 30 |
| The troll: meetings by disposition, memory of named heirs, toll, fight barks, yield, spare, gift | 60 |
| River witnesses: the ferryman, the miller's family, the fisher child | 35 |
| Village witnesses who hear about the river, the bridge and the flood | 20 |
| Chronicle: the river's turns, the bridge mended or fallen, the river seal | 15 |
| Items: name, find line and family-tree line for seven items | 21 |
| Prompts and HUD | 10 |
| **Total** | **~250** |

### The style guide (W1-02)

`docs/STYLE-GUIDE.md`, written by story/ and approved by Adam before any content batch. It is the rubric Adam samples against, so a miss is a rule to add, not a rewrite to request.

- **Anchor lines:** ten M2 lines that QA quoted as working (Old Maren's "Aldric's coins still lie in the mossy bridge. Go and bring them home.", the woodcutters' lamp), as the target voice.
- **Voice:** warm, bright, a little bittersweet (04, D29). Plain words. Death is "fell", never gore. The troll is gruff and fond, never cruel.
- **Length:** a bark is at most 15 words and never more than 25, so it fits a bubble at 200% text. Notes are one sentence per change.
- **Facts only:** every line names a real fact (heir, place, deed, item) or is small talk. No line invents a place, creature or item that isn't in the data (the same rule as runtime AI, D4).
- **Tokens:** only the ones story/ defines (`{heir}`, `{lastHeir}`, `{lastPlace}`, `{founder}`, ...).
- **Characters:** one short card per speaker: who they are, what they want, three sample lines.
- **Items:** a name of 1-3 words naming a physical thing; a find line that says what it does in play terms in 12 words or fewer; a past-tense family-tree line.
- **House style:** British spelling (the code's "colour"), no em dashes, no exclamation marks outside children's lines.
- **Lint:** `story/content/content.test.ts` checks length, tokens, banned characters and duplicates, so the mechanical rules never reach Adam.

### Batches and sampling

Each content PR is one batch and carries a review sheet, `docs/review/<batch>.md`, generated by `scripts/review-sheet.ts` (W1-02): per room-state, its screenshot, prize and lines; per character, their lines; per item, its three lines. Adam reads every state's screenshot, every item name, a seeded third of the lines, and every line the agent marked unsure.

| Batch | From | Contents | Adam's time |
|---|---|---|---|
| A1 (calibration) | W2-01 | willow-gate, reed-shallows, mill-race: 9 room-states | ~1.5 h (reads all of it once) |
| A2 | W2-01 | ferry-landing, drowned-orchard, toll-house: 9 room-states | ~1.5 h |
| B1 | W2-02 | stepping-stones, heron-island, fishers-hut: 9 room-states | ~1.5 h |
| B2 | W2-02 | weir, otter-holt: 6 room-states | ~1 h |
| C | W2-03 | bridge-foot, ruined-bridge, old-ford, river-seal: 12 room-states | ~2 h |
| Troll | W2-08 | ~60 lines | ~30 min |
| Witnesses and chronicle | W2-07 | ~70 lines | ~30 min |
| Items | W1-09 | 7 items | ~20 min |
| **Total** | | 45 room-states, ~250 lines, 7 items | **~9 h** |

About 10 minutes per room-state (D34), with lines tied to a state counted in its state. Batches are sized to fit one of Adam's 2-hour sittings.

**Pass rule.** If more than 1 in 10 sampled lines miss the guide, the whole batch goes back to its owner, not just the sampled lines, and the miss becomes a new rule in the guide. Otherwise the sampled fixes go in and the batch merges.

**Director log (D38).** Each review sheet has a "Minutes" line. The lead copies it to `docs/director-log.md` (one row per review: date, batch, minutes, pass or return). That is the first real measurement of director time (O1).

## Systems in M3a

| System | Folder | Status | Changes |
|---|---|---|---|
| world | `src/systems/world/` | Changed | River rooms (`rooms/river/`), `block:break`, sealed doors, waystones, plank and toll-post props, the reveal glint |
| guardian | `src/systems/guardian/` | Changed | More than one guardian (forms per guardian id), the troll's brain and arena, memory with `paid` and the gift, the river seal |
| enemies, combat | | Changed | Perched casters, deflection, region tuning; combat resolves `deflect:attack` |
| generation | `src/systems/generation/` | Changed | Guardian deeds, area-weighted changes, `region:event`, river notes |
| magic | `src/systems/magic/` | Changed | Seven items, new mods, the river shrine pool |
| loot | `src/systems/loot/` | Changed | `pouch:spend` (the toll), `relicBonus` |
| player | `src/systems/player/` | Changed | Dash charges |
| story | `src/systems/story/` | Changed | River witnesses, troll lines, village river lines, chronicle; the style-guide lint |
| art | `src/art/kit/` | Changed | The river kit and the troll |
| audio | `src/systems/audio/` | Changed | River ambience, the river layer, troll cues |
| hud, settings, telemetry | | Changed | Troll bar and toll prompt, dash charges; map and family tree for two regions; M3a counters |

The system order in `src/systems/index.ts` is unchanged: no new systems.

## Contracts

W1-01 adds all of this in one PR, as in M2. Everything is additive; `KINGDOM_SAVE_VERSION` stays 1, and an M2 save on itch keeps working (a save-compat test loads one).

### Events (`src/core/events.ts`)

```ts
// World (owner: world/)
/** Request: remove a block by id for the rest of this visit (a plank the troll's slam breaks). */
'block:break': { roomId: RoomId; blockId: string; cause: string };
'block:broken': { roomId: RoomId; blockId: string; position: Vec3 };
/** A door kept shut by `sealedBy` is open, because its seal is broken. Fired on room entry and on seal:broken. */
'door:unsealed': { roomId: RoomId; doorId: string; sealId: string };
/** Request: travel between two lit waystones. world/ moves the heir as through a door. */
'waystone:travel': { from: string; to: string };
'waystone:lit': { waystoneId: string; roomId: RoomId; generation: number };

// Enemies (owner: enemies/)
/** A timed swing sent a caster's bolt back. */
'projectile:deflected': { id: string; position: Vec3 };
/**
 * The returned bolt touched something. A request: combat/ resolves it like spell:attack, team player,
 * with `attackerId` set to this payload's `id` (`deflect:<projectile id>`), never `'player'`: guardian/
 * slays a kneeling guardian only on a hit from `'player'`. `casterId` is the damageable that fired it.
 */
'deflect:attack': { id: string; casterId: string; origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number };

// Loot (owner: loot/)
/** Request: take coins from the pouch. loot/ answers with exactly one of pouch:spent or pouch:refused. */
'pouch:spend': { requestId: string; coins: number; reason: string };
'pouch:spent': { requestId: string; coins: number; reason: string; pouch: number };
'pouch:refused': { requestId: string; coins: number; reason: string; pouch: number };

// Guardian (owner: guardian/)
'guardian:toll': { guardianId: string; roomId: RoomId; coins: number; generation: number };

// Generation (owner: generation/)
/** The river's turn at this handoff. One event, after generation:started and before its room:changed lines. */
'region:event': { area: RoomArea; kind: 'flood' | 'silt'; generation: number; rooms: RoomId[] };
```

Changed payloads (additive): `item:granted.source` adds `'gift'`; `guardian:resolved.outcome` and `seal:broken.outcome` can be `'paid'`. The troll talks through `npc:talked { npcId: 'troll', roomId }` (guardian/ registers its interactable), so story/ picks its lines with no new event.

### Shared types (`src/core/types.ts`)

```ts
export type ChangeReason = 'died' | 'smashed' | 'fought' | 'visited' | 'time' | 'spared' | 'slain' | 'paid' | 'flood';
export type GuardianOutcome = 'spared' | 'slain' | 'passed' | 'paid';
export type RoomArea = 'village' | 'forest' | 'river' | 'castle';
export type ItemSource = 'inherited-chest' | 'chest' | 'shrine' | 'stash' | 'relic' | 'gift';
export interface HeirMods {
	// ...M2 fields unchanged
	dashCharges: number;      // added to the base 1
	deflectWindowMs: number;  // added to the base 180
	relicBonus: number;       // multiplier on recovered relic coins
	revealRadius: number;     // metres; 0 is off
	healOnClear: number;      // hearts back when a room's enemies are all down
	spell: { id: string; damage: number; radius: number; cooldownMs: number; bounces?: number } | null;
}
```

`noMods()` gets the matching defaults (0, 0, 1, 0, 0).

### Save (`KingdomSave`)

```ts
/** Keyed by waystone id. Written by world/. */
waystones: Record<string, { lit: boolean; generation: number | null }>;
/** The river's turns, in order. Written by generation/. Feeds the chronicle and the family tree. */
regionEvents: { area: RoomArea; kind: 'flood' | 'silt'; generation: number; rooms: RoomId[] }[];
// GuardianMemory adds (default on load): paid: number (0), gifted: boolean (false)
```

Private state (the flood clock, the shrine pool, troll lines said) goes in `ctx.kingdom.slice()`.

### Room data (`src/systems/world/rooms/types.ts`)

- `RoomDef.area` becomes `RoomArea` (adds `'river'`). River `map` cells at y -10 to -14.
- `DoorDef` adds `sealedBy?: string` (a seal id; world/ keeps the door shut until that seal is broken). seal-stone gains a north door to willow-gate, `sealedBy: 'seal-stone'`. W1-01 updates set B's seal-stone tests, which assume one door ("the end of the only aisle"), and re-shoots the seal-break kneel and montage to check the new door and its sealed look stay out of the framing (tell pins already hide during cinematics, #146).
- `DoorDef` adds `openedBy?: { roomId: RoomId; states: RoomStateId[] }`: the door is open while that room is in one of those states, even if neither joined room's state opens it. The old ford's door from toll-house opens on `ruined-bridge` in `fallen`; its low-water state opens it through M2's own rule. M2's `doorBlocked()` only sees the two joined rooms, so it gains a state lookup for any room (`stateOf(roomId)`), and world/, telemetry/ and the map screen pass the kingdom's.
- `SpawnDef` adds `arena?: { x: number; z: number; w: number; d: number }` for guardians: leaving it while the guardian kneels spares it. ruined-bridge's arena is the deck. A guardian with no arena keeps M2's rule (leaving the room).
- `BlockDef.kind` adds `'plank'`: walkable deck over a gap, with an id; `block:break` turns it into a gap for the visit.
- `PropKind` adds `'waystone'` and `'toll-post'`.
- `SpawnDef` adds `perch?: boolean` (casters only).
- `DoorTell.kind` adds `'mended'` and `'silted'`.
- `RoomStateDef.deeds` may use the new reasons.

### Stubs

W1-01 also creates the 15 river room files (`world/rooms/river/<id>.ts`) with id, size, `map` cell, doors per the graph and an empty `base`, plus `river/index.ts` with sets A, B and C, registered in `ROOMS`. Room teams then edit only their own room files.

## Difficulty targets for M3a

Design targets to tune against at integration and check at the M3a check. Region 2 is meant to be harder than the forest (D19).

| Measure | Target |
|---|---|
| Run length, including the waystone | 10-15 min median |
| River runs before the troll is first reached | 2-4 |
| Hits taken per river room on a first visit | 0.8-2 (forest: 0.5-1.5) |
| Troll fight, non-dodger at 100% damage, M2-level items | Kneels in 25-45 s, after 2+ slams and 1+ stuck club, with the heir on at least half their hearts (#132) |
| Troll outcomes across players | At least two of spare, slay and pay happen |
| Deflects | At least one per run once the heir has met a perched caster |
| Changed river rooms entered by the next heir | At least 1 of those changed, as in M2 |
| Toll paid | Some runs pay, some fight: neither above 80% |

## Telemetry (W3-04)

New counters, exported like M2's: troll outcome per generation (`spared`, `slain`, `paid`, `passed`, fled, died), troll fight length and moves landed, toll paid and pouch at the post, deflects attempted and landed, route taken (south bank, islands, ford), the river's turns seen, waystone uses, items found per generation, changed river rooms entered after a tell, and river hits per room. The half-B gate counters from M2 (`runsWithChanges`, `runsThatLooked`, `changedRoomsEnteredAfterTell`) cover river rooms. The director log (above) is not telemetry, but integration adds its totals to the M3a report.

## Wave order

Each issue is about a day of agent work. Every PR includes screenshots or a short screencast for visual changes, a unit or Playwright test, and goes through the review stage. Content PRs also carry their review sheet.

```mermaid
flowchart LR
    subgraph W1["Wave 1: foundations (11)"]
        C[01 Contracts] --> R1[04 Rooms A] & R2[05 Rooms B] & R3[06 Rooms C]
        SG[02 Style guide]
        K[03 River kit]
        CA[07 Caster role]
        TR[08 Troll fight]
        IT[09 Items rules]
        GE[10 Two-region changes]
        WM[11 Planks, seals, waystones]
    end
    subgraph W2["Wave 2: content and feel (10)"]
        S1[01 States A] 
        S2[02 States B]
        S3[03 Bridge chain]
        TM[04 Troll memory and toll]
        LO[05 Toll and relics in loot]
        IP[06 Items in play]
        WI[07 Witnesses]
        TL[08 Troll lines]
        SO[09 River sound]
        KR[10 Kit in rooms]
    end
    subgraph W3["Wave 3: moments, screens, integration (5)"]
        SB[01 River seal and gift]
        HU[02 HUD]
        MT[03 Map and tree]
        TE[04 Telemetry]
        IN[05 Integration]
    end
    W1 --> W2 --> W3 --> QA[W4-01 QA] --> CH[W4-02 M3a check]
```

**Wave 1.** W1-01 is small and goes first; review and merge it within a few hours. W1-02, 03, 07, 08, 09, 10 and 11 start alongside it against the contract text above and rebase when it merges. W1-04, 05 and 06 start when it merges, since they fill its stubs. W1-02 must merge before any content batch (W1-09 items, then all of wave 2's content).

| Task | Writes | Shared-file risk |
|---|---|---|
| W1-01 Contracts | `src/core/{events,types,kingdom}.ts`, `world/rooms/{types,index}.ts`, `world/rooms/forest/{seal-stone.ts,set-b.test.ts}` (north door), river stubs, and one-line `doorBlocked()` call-site changes in world/, telemetry/ and settings/ | The only W1 task in shared files; W1-11 rebases on its `build.ts` line |
| W1-02 Style guide | `docs/STYLE-GUIDE.md`, `docs/review/`, `docs/director-log.md`, `scripts/review-sheet.ts`, `story/content/content.test.ts` | none |
| W1-03 River kit | `src/art/kit/**`, `src/art/README.md` | none |
| W1-04/05/06 River rooms | their files in `world/rooms/river/` | none |
| W1-07 Caster role | `systems/enemies/**`, `systems/combat/**` (`deflect:attack`) | combat/: no one else in W1 |
| W1-08 Troll fight | `systems/guardian/**` | none |
| W1-09 Items rules | `systems/magic/**` | none |
| W1-10 Two-region changes | `systems/generation/**` | none |
| W1-11 Planks, seals, waystones | `systems/world/{index,build,materials,tells}.ts` | build.ts: no one else in W1 |

**Wave 2.** Known overlaps: W2-04 and W2-08 meet at the troll's `npc:talked` and story facts (agree the fact names in W2-04's PR); W2-06 touches `player/motor.ts` (dash charges) and `world/glint.ts` (reveal), so it merges after W2-10, which owns `world/build.ts` in wave 2; W2-01, 02 and 03 stay in room files. Cross-PR seams to agree early: the troll's slam and world's `block:break` (W1-08 and W1-11), the toll and loot (W2-04 and W2-05), the bridge chain and generation's guardian deeds (W2-03 and W1-10).

**Wave 3** needs most of wave 2. W3-05 integration merges everything, runs the river smoke test, tunes against the targets, checks the bundle against M2's 1.50 MB first load, and builds for itch. W4-01 is a fresh-eyes QA pass by a teammate who built none of it, then W4-02, the M3a check.

## Task list

Milestone M3a River, label `m3a`. Issues were filed after the #34 re-read, under the tracking issue ([#263](https://github.com/adamsilverstein/a-new-adventure/issues/263)). Suggested owners are role names; the lead maps them to the live roster.

| Id | Task | Suggested owner | Owner folder | Depends on |
|---|---|---|---|---|
| W1-01 | M3a contracts: events, save fields, room types (`openedBy`, `arena`, the `barricaded` check), river stubs, the sealed north door and its seal-stone tests | `scaffold` | `src/core/`, `src/systems/world/rooms/` | - |
| W1-02 | Style guide, review sheets and the director log | `story` | `docs/`, `scripts/`, `src/systems/story/content/` | - |
| W1-03 | River kit: water, reeds, willows, mill, bridge in three conditions, the troll | `art` | `src/art/kit/` | W1-01 (soft) |
| W1-04 | River rooms A: base layouts for willow-gate and the south bank | `world` | `src/systems/world/rooms/river/` | W1-01 |
| W1-05 | River rooms B: base layouts for the islands | `level` | `src/systems/world/rooms/river/` | W1-01 |
| W1-06 | River rooms C: bridge-foot, ruined-bridge, old-ford, river-seal | `village` | `src/systems/world/rooms/river/` | W1-01 |
| W1-07 | The caster's river role: perch, deflect, crossfire, region tuning | `combat` | `src/systems/enemies/`, `src/systems/combat/` | W1-01 (soft) |
| W1-08 | Troll fight: brain, arena and planks, and guardian/ for more than one guardian | `guardian` | `src/systems/guardian/` | W1-01 (soft) |
| W1-09 | M3a items: catalogue, new HeirMods, the river shrine pool (items batch) | `magic` | `src/systems/magic/` | W1-01 (soft), W1-02 for the batch |
| W1-10 | Changes across two regions: guardian deeds, area weighting, the river's turn | `generation` | `src/systems/generation/` | W1-01 (soft) |
| W1-11 | Planks that break, sealed doors and the waystone pair | `world-2` | `src/systems/world/` (not `rooms/`) | W1-01 |
| W2-01 | River states A: two states per room, prizes and tells (batches A1, A2) | `world` | `src/systems/world/rooms/river/` | W1-02, W1-04 |
| W2-02 | River states B: two states per room, prizes and tells (batches B1, B2) | `level` | `src/systems/world/rooms/river/` | W1-02, W1-05 |
| W2-03 | River states C: the bridge chain and the old ford (batch C) | `village` | `src/systems/world/rooms/river/` | W1-02, W1-06, W1-10 |
| W2-04 | Troll memory, talk, toll and the gift | `guardian` | `src/systems/guardian/` | W1-08, W1-11 |
| W2-05 | Toll and relic bonus in loot/: `pouch:spend`, `relicBonus` | `loot` | `src/systems/loot/` | W1-01 |
| W2-06 | M3a items in play: dash charges, skipping bolts, reveal, heal on clear | `magic` | `src/systems/magic/`, `src/systems/player/` | W1-09, W2-10 |
| W2-07 | River witnesses, village river lines and the chronicle (witness batch) | `story` | `src/systems/story/` | W1-02, W1-04, W1-05 |
| W2-08 | The troll's lines (troll batch) | `story` | `src/systems/story/content/` | W1-02, W2-04 |
| W2-09 | River sound: ambience bed, river music layer, troll cues | `audio` | `src/systems/audio/` | W1-08 |
| W2-10 | River kit in rooms: map block and prop kinds to kit pieces | `art` | `src/systems/world/build.ts`, `materials.ts` | W1-03, W1-04, W1-05, W1-06, W1-11 |
| W3-01 | River seal break and the troll's gift moment | `guardian` | `src/systems/guardian/` | W2-03, W2-04 |
| W3-02 | HUD for M3a: troll bar and toll prompt, deflect cue, dash charges, the river's turn on the card | `hud` | `src/systems/hud/` | W1-07, W2-04, W2-06 |
| W3-03 | Map and family tree for two regions | `settings` | `src/systems/settings/` | W1-01, W1-10, W2-04 |
| W3-04 | Telemetry for M3a and the difficulty targets | `telemetry` | `src/systems/telemetry/` | W1-07, W1-10, W2-04 |
| W3-05 | M3a integration: merge, river smoke test, tuning, bundle, itch build | `integration` | `docs/`, `e2e/` | all of W1-W3 |
| W4-01 | Fresh-eyes QA of M3a | `qa` | report only | W3-05 |
| W4-02 | The M3a check: Adam's session and the go, fix or cut call | Adam, kit by `playtest` | `docs/playtest/` | W4-01 |

28 tasks (M2 had 27).

## M3a risks

| Risk | Mitigation |
|---|---|
| #34 says the hook doesn't pull | M3a doesn't start as written; see the next section |
| Director review exceeds ~9 h | Batches sized to sittings; the pass rule returns whole batches instead of line-by-line fixes; the director log shows the real cost after batch A1, and the lead re-sizes the rest |
| World-state sprawl: guardian-driven states, region events, a second guardian, two regions of changes | Everything typed up front in W1-01; the bridge chain is a plain `deeds` match; the river's turn is capped at five rooms; a 20-generation simulation over real rooms in `generation/` tests |
| The troll fight is a reskinned stag | A different arena (the deck, breaking planks), a ranged move, the toll, and the bridge that answers the outcome. `fight.test.ts` targets first |
| Slaying feels free, or sparing always wins | Slaying costs the bridge for good; paying costs coins; telemetry checks no outcome dominates |
| The waystone skips the forest, so forest changes go unseen | Changes favour the area the heir was in; the forest still holds the shrine and stash |
| Runs run long even with the waystone | Run length is a target at integration; the waystone pair is D35 |
| Contract churn | W1-01 first; later changes are additive one-liners called out in the PR |
| CI still blocked | The local full-suite stand-in from M2 |

## What #34 could change in M3a

| If #34 finds | Then M3a |
|---|---|
| Strangers don't notice changes (half B fails) | Shrinks to about 10 rooms and spends the difference on tells and the river's turn; the M3a check becomes a stranger check |
| Strangers notice but don't go to look | Bigger prizes and earlier glints in changed states; fewer, larger changes per generation |
| The stag's spare-or-slay never felt like a choice (no pause, or always the same pick) | The troll talks first and its consequences are shown before the choice (the toll post, the bridge's condition from the door) |
| Runs feel decision-free, or magic makes heirs too strong | Fewer stat items and more verb items (deflect, dash charges); O9 boons reopened |
| Fights feel too easy or too hard | Region tuning and the troll's targets move before any art |
| The walk to the forest's end is dull, or runs run long | The waystone (D35) may light earlier, before the forest seal breaks |
| Lines are skipped or unread | The line budget falls to about 150, and the spend moves to environmental change |
| Art or audio still reads as placeholder | The river kit and sound move earlier in wave 1, and the kit gets its own review batch |

## M3a check (the gate)

A short check, not a full stranger playtest (D34). After W4-01 QA, the build ships to itch.io and Adam plays one session of about 45 minutes: two or three generations into the river, with one returning #34 stranger if one is willing (D39). Integration's report gives the telemetry and the director log.

- **Go to M3b:** the river is at least as fun as the forest on Adam's read; the troll choice made Adam (or the stranger) stop and think; at least two troll outcomes seen across sessions and the bot runs; at least one changed river room entered per heir; no Blocks from QA; M3a's director time at or under about 20 hours.
- **Fix, then go:** one of those misses. Fix that one thing in a short wave and re-check.
- **Cut the castle:** M3a's director time is well over 20 hours, or Adam judges the river not worth a second region of the same size. Go straight to M3c and the three-seal game.

## M3a definition of done

- Playable from the itch.io link: village, 15 forest rooms, 15 river rooms, two seals, the troll in all four memories.
- Playwright smoke test: a family that breaks the forest seal, takes the waystone, deflects a bolt, pays the troll in one kingdom, spares it in a second (the bridge mends, the gift arrives two generations later) and slays it in a third (the bridge falls, the ford opens), and breaks the river seal.
- First load no bigger than M2's 1.50 MB gzip; the river kit and river music load after the title card.
- 60 fps on the M1 test machine in the busiest river room and during the troll fight; input latency re-measured on a quiet machine.
- Every content batch reviewed, with its minutes in the director log.
- Telemetry exports the M3a counters.

## M3b sketch: the castle dungeon (first on the cut list)

About 15 rooms past the river seal's portcullis (`sealedBy: 'river-seal'`). New: **keys and locks** (keys found in the castle open doors there; whether a key is the heir's or the family's is a design call for the M3b brief), the **teleport network** (the M3a waystones grow into a network across all regions), the **tank** (the fourth enemy type: slow, armoured, broken by dash-smash), and the **castle guardian** and seal. About 45 room-states, ~250 lines and ~8 items, reviewed the same way. Written as its own brief after the M3a check, using M3a's measured director time to size it. If the castle is cut, its teleport network shrinks to the waystones M3a already has.

## M3c sketch: the sealed chamber

About two rooms behind the last seal. The finale: the fourth (or third) seal break, the treasure revealed as the family's history (every heir, what each changed and found, built from `history` and `regionEvents`), and the ending, then the kingdom keeps aging (02, after mastery). About six room-states, ~100-150 lines, a few items, and the last seal cinematic. New dynasty stays third on the cut list. Its own short brief after the M3b check (or after M3a if the castle is cut). M3c is the free web launch build.

## Throughput check, re-run with M2 as evidence (P5-10)

03 asked for this table to be re-run after the prototype with measured leverage. M2 is the first milestone with enough history to try.

### What M2 took

| Measure | M2 | Source |
|---|---|---|
| Wall-clock time | About 7 hours: the brief's PR opened 12:47 on 2026-10-29 (local), M2 merged to `main` at 19:40 the same day | PR #77 and #106 timestamps |
| Task PRs | 27 brief tasks, plus 6 QA-fix PRs and the integration PR | PR list #78-#123 |
| Commits | 344 non-merge commits (414 with merges) | `git rev-list 192533a..208570e` |
| Code | About 21,000 lines added under `src/` (25,500 in all, with tests, docs and media) | `git diff --shortstat` |
| Content | 15 rooms, ~45 forest room-states plus village third states (~60 room-states in the game), 1 enemy, 1 guardian, 6 items, ~135 text lines | Room files, `story/content/`, `generation/notes*` |
| Agents | About 25 named teammates | The session roster |
| Director hours | **Under 2 hours.** Adam's estimate after the fact, not a log | Adam, 2026-10-30 |

**Leverage.** If every agent worked the whole 7 hours, that's at most ~175 agent hours. Against under 2 director hours (Adam's estimate, not a log), that's about 90x or more, in line with the plan's assumed 100x. Idle agents lower it in proportion: if half the agent time was waiting, it's about 45x or more. Treat this as an estimate on both sides, not a measurement.

### Remaining work

| Item | Plan in 03 | Built after M2 | M3a | M3b | M3c | Corrected total |
|---|---|---|---|---|---|---|
| Rooms | ~70 | 23 (village 8, forest 15) | 15 | 15 | 2 | **~55**, plus 3-5 side caves. 03's 70 assumed four regions of 15; the macro chart has three regions plus the chamber |
| Room-states | ~210 | ~60 | 45 | 45 | 6 | ~155 |
| Enemy types | 4 | 3 | (caster's role) | 1 (tank) | 0 | 4 |
| Guardians | 4 | 1 | 1 | 1 | 1 | 4 (3 without the castle) |
| Magic items | ~40 (now ~25, D40) | 6 | 7 | ~8 | ~3 | **~25** (D40, down from ~40) |
| Text lines | ~1,500 | ~135 | ~250 | ~250 | ~150 | ~785. The 1,500 budget has room; review time is the limit |

### Director time for M3

| Step | Content review | Direction, PRs, merges | Play check | With 40% overhead | Weeks at 6 h |
|---|---|---|---|---|---|
| M3a | ~9 h | ~2 h | ~1.5 h | **~17 h** | ~3 |
| M3b | ~9 h | ~2 h | ~1.5 h | ~17 h | ~3 |
| M3c | ~2 h | ~2 h | ~2 h (finale and ending) | ~8 h | ~1.5 |
| Launch | - | ~2 h | ~4 h (a stranger round) | ~8 h | ~1.5 |
| **M3 total** | | | | **~50 h** | **~9** |

Against the 150-300 available hours, M3 fits with a lot of room, and the original 150-200 hour estimate looks high. **The bottleneck is director review, not agent build time:** M2's whole build ran in one day of agent time, while M3a's review alone is about 9 director hours.

### Where this estimate is weak

1. **Director hours weren't logged in M1 or M2.** The leverage figure (about 90x or more) rests on Adam's after-the-fact estimate of under 2 hours, not a log. The director log (D38) fixes that from batch A1 on.
2. **The 10-minutes-per-room-state review has never been done.** M2 had no per-batch content review; a QA agent stood in. The first batch is the real test, so the lead re-sizes the rest after A1.
3. **M2 isn't validated yet.** "Built and merged" is not "fun with strangers". If #34 sends M2 back for rework, that time comes out of the same hours.
4. **Agent hours are an upper bound.** 25 agents x 7 hours assumes everyone was busy the whole time; many waited on others.
5. **Tokens, not hours, may be the real limit** (P0-12: running out of tokens is the stop signal). Token use per milestone isn't measured. If the Max plan's limits bite, wall-clock time stretches even when director time doesn't.
6. **Integration and QA scale with seams, not rooms.** M2 needed a QA round with five Hurts and six fix PRs after integration. M3a has more cross-system seams (the toll, the bridge chain, a second guardian), so plan for at least one fix round.
7. **Content counts are approximate.** The 135 lines were counted by pattern in the content files, and room-states by room files, not by a script over `ROOMS`.

## Questions for Adam (answered)

**Answered 2026-10-30: Adam chose the recommended option (a) for all six.** Recorded as accepted decisions in [10-decision-log.md](10-decision-log.md), and the text above now reads as settled:

| # | Question | Answer | Decision |
|---|---|---|---|
| 1 | How do heirs get to the river? | Breaking the forest seal lights a waystone pair, the village square to the seal-stone; runs still start at home | D35 |
| 2 | Should the troll take a toll? | Yes: 30 coins from the pouch at the toll post buys safe passage (`paid`) | D36 |
| 3 | Should the river change on its own as well as by deeds? | Yes, bounded: every third generation it floods (then silts) up to five rooms, on top of the usual 2-3 changes | D37 |
| 4 | Will Adam log his minutes per review? | Yes: one "Minutes" line per review sheet, copied to `docs/director-log.md` | D38 |
| 5 | Who plays the M3a check? | Adam, plus one returning #34 stranger if one is willing | D39 |
| 6 | Should the item target drop from about 40 to about 25? | Yes | D40 |

Rejected alternatives are listed in each decision: walking the forest every run or starting at the last seal; no toll or an item toll; deed-only change or a region-wide water level; a weekly total or no log; Adam alone or 3-5 fresh strangers; keeping 40 items or deciding at M3b.

Adam also estimated his M2 director time at under 2 hours, which the throughput check above uses.

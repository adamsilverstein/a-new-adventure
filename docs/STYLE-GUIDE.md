# Style guide for lines and items

The rubric for every line and item an agent drafts (D34). Adam samples each content batch against it, so a miss becomes a new rule here, not a rewrite request. It describes the voice M2 already ships in `src/systems/story/content/`, `src/systems/generation/notes*.ts` and `src/systems/magic/`; where M3a needs something new, the rule says so.

The mechanical rules (marked **lint**) are checked by `src/systems/story/content/lint.ts`, which runs in `content.test.ts` over story/'s lines and in `scripts/review-sheet.ts` over every line on a batch's sheet. A lint miss never reaches Adam.

## Anchor lines

Ten shipped lines the M2 playtest quoted as working (#34). New lines should sit comfortably beside them.

| Line | Who | Why it works |
|---|---|---|
| "{lastHeir}'s coins still lie in the {lastPlace}. Go and bring them home." | Old Maren | A fact, a place and a job, in thirteen words |
| "We found {lastHeir}'s tracks heading for the {lastPlace}. We'll keep a lamp lit here." | A woodcutter | Kindness shown, not said |
| "I lit a lamp in the window for {lastHeir}. I'll light one for you too, {heir}." | Widow Rowena | "Ominous and warm at once" (AI2) |
| "{deaths} lamps burn in my window now. They make the alley warm at night." | Widow Rowena | Grief counted, then turned warm |
| "Someone has left flowers on the doorstep for {lastHeir}." | Narrator | "Cute, the village mourns" (AI1) |
| "This is where {lastHeir} fell. The place feels quieter for it." | Narrator | "It remembers my dead" (AI1). One of three, so it doesn't repeat (#212) |
| "Water laps over the well's lip. The yard has become a pond." | Narrator | The change, seen, in plain words |
| "North stands the forest gate. The trees beyond are older than the kingdom." | Narrator | Points the way and hints at history |
| "Mind the forest gate. The old tales say the seal lies somewhere past it." | Old Maren | A goal, given as small talk |
| "These gauntlets sealed the treasure. Smash whatever stands in your way, and bring the coins home." | The founder's note | The whole game in two sentences |

## Voice

Warm, bright, a little bittersweet (04, D29): Wind Waker with Hades' family warmth.

- **Plain words.** Short Anglo-Saxon words over long Latin ones: "fell", "home", "coins", "lamp".
- **Death is "fell".** Heirs fall; they never die, are never killed and are never dead on the page. No blood or bodies (**lint**: blood, gore, guts, corpse, killed, murder, died, dies, dead, slew). "Slain" and "felled" are for guardians, in the spare-or-slay sense, and only in lines whose key names one (`guardian`, `troll`, `stag`, `fawn`, `slain`, `slay`, `spared`, `mercy`) (**lint**).
- **Kind, not sad.** A death line ends on something someone does about it: a lamp, flowers, a bell, a job for the next heir.
- **Small talk is small.** A line with no fact is about the speaker's own life (the shop, the axe, the pots), never lore.
- **No "relic".** Players see coins and a pouch, not a relic (#34 F10) (**lint**).
- **The troll is gruff and fond, never cruel.** It grumbles, haggles and teases; it does not threaten the family.

## Length

| Kind (key prefix) | Most words (**lint**) | Aim | Notes |
|---|---|---|---|
| Bark: a witness line (`story.<role>.*`) | 25 | 15 | Fits a bubble at 200% text. At most 110 characters before tokens are filled (**lint**) |
| Place line (`story.place.*`) | 25 | 12 | Narrator, present tense, what the heir sees |
| Chronicle (`story.chronicle.*`) | 25 | 15 | One per generation card, 110 characters |
| Inherited note (`note.change.*`) | 25 | 12 | One change per line, first person past heir, at most 140 characters. Shipped notes use one to three short sentences. The river's turn takes one sentence however many rooms it moved, so a flood year's note reads as a letter, not a list (#359) |
| Short letter (`note.short.*`) | 10 for a room's line, 20 for the whole letter (**test**) | 8 | The letter as play shows it (#634): where they fell and one change. A room's line does not name the room: the letter puts it in front ("At the weir, ..."), so start with a word that can take a small letter |
| Item name (`item.<id>`) | 3 | 2 | |
| Item find line (`item.<id>.desc`) | 12 | 8 | |
| Item family-tree line (`item.<id>.tree`) | 15 | 8 | |
| Door tell caption (`tell.*`) | 5 | 3 | No full stop (**lint**) |
| Names, prompts (`room.*`, `story.npc.*`, `prompt.*`) | 4 | 2 | No full stop (**lint** on names) |

A `{token}` counts as one word. Sentences end with a full stop or a question mark (**lint**).

## Facts only

Every line names a real fact (an heir, a place, a deed, an item, a count) or is small talk. No line invents a place, creature, item or event that isn't in the data: the same rule as runtime AI (D4). "The river" is fine on the river; "the old mill fire" is not, unless a room state says the mill burned.

- A line that fires on a fact says it: a line matching `lastRoom` names `{lastPlace}`; a chronicle after a death says where (**test**).
- A line that names another heir (`{heirLine}`, `{deaths}`, `{elderHeir}`, `{founder}`, `{stashHider}`) gives `{lastPlace}` to `{lastHeir}` alone (#34 F10). "First Jory, then Osric in the market street" read as if both fell there. Write "First {heirLine}, who fell in the {lastPlace}" (or "who was lost"), or put `{lastHeir}` before the place with no other heir between them: "{lastHeir} fell in the {lastPlace}" (**lint**).
- Only rooms an heir has seen are named; the rest are owned up to without a name (#212).
- A line shown many times needs siblings, so it never reads word for word twice in a row (#212: three ways to say "fell here").

## Tokens

Story lines use only the facts story/ builds (`src/systems/story/facts.ts`) and the ones triggers add, listed in `STORY_TOKENS` in `lint.ts`. Notes and item lines use only `{room}` and `{name}` (and `{others}`, a count, in a note's river's turn line); tells and names use none; prompts use `{coins}` and `{toll}`. Any other token fails the lint. The common ones:

| Token | Fills with |
|---|---|
| `{heir}` | The current heir's name |
| `{lastHeir}` | The heir before, who fell or came home |
| `{lastPlace}` | Where `{lastHeir}` fell, lower case ("well yard"). Write "in the {lastPlace}" (or any place token, `{room}` too): t() makes it ("In the" at the start of a line too) "at the weir" or "on the ruined bridge" from `world/rooms/prepositions.ts` (#340). A room listed in `NO_ARTICLE_ROOMS` there loses "the" and takes its capital: "on Heron island", "on Market street" (#380). Write the name the same way in a line that spells it out. Write "the {lastPlace}" all the same |
| `{founder}` | The first heir's name |
| `{heirLine}` | Every past heir in order, "Aldric, then Jory, then Osric"; the middle is counted past five |
| `{elderHeir}` | The earliest past heir |
| `{deaths}` | How many heirs have fallen, as a number |
| `{lastRoomDeathsWord}` | How many fell in the last room, as a word ("Two") |
| `{lastCoinsLost}` | Coins `{lastHeir}` dropped |
| `{changedPlace}`, `{changedOthers}` | A changed room an heir has seen, and how many more changed |
| `{stashHider}`, `{stashPlace}` | Who hid a stash, and where |
| `{toll}` | The troll's toll in coins (30) for prompts. Not a story fact yet, so the troll's lines don't name the number |
| `{trollPayer}`, `{trollSparer}`, `{trollSlayer}` | The latest heir who paid, spared or slew the troll (`{oldStagSparer}` and the rest for the stag), from its memory (#278). Absent until one has |
| `{moment}` | The moment in a guardian's fight a line answers: `fight`, `stuck` or `yield`. For conditions |
| `{fightBy}` | How the heir started a guardian's fight, with `moment: fight`: `swing` (they struck first) or `step` (they walked on to its floor). For conditions |
| `{riverTurnPlace}` | A river room the river's turn moved at this handoff that an heir has seen (absent if none) |
| `{riverTurn}`, `{lastRiverTurn}`, `{riverTurns}` | This handoff's turn (`flood` or `silt`, absent most generations), the last one, and how many so far. Mostly for conditions |
| `{lastAreaDeaths}` | How many heirs have fallen in `{lastHeir}`'s area (village, forest or river). Mostly for conditions |
| `{danger}` | How dangerous the kingdom has grown, 0 to 3 (#569). For conditions |
| `{relicHere}`, `{pouchHere}` | A fallen heir's pouch lies in the room just entered, or only the living heir's own, set down by a reload and not under the heir's feet on arrival (#417). For conditions |
| `{room}`, `{item}`, `{coins}` | Inside notes, hud and family-tab strings, filled by their own system |

A PR that adds a fact for lines (the troll's payer, the river's turn) adds its token to this table and to `STORY_TOKENS` in the same PR.

## House style (**lint**)

- British spelling, as the code: colour, honour, favourite, harbour, behaviour, grey, centre, traveller, axe, cosy, plough, smoulder, practising, and -ise and -yse (organise, analyse). Size, prize, seize and capsize keep their z. Not "gotten".
- No em or en dashes, ellipsis characters or curly quotes. Use " - ", "..." and straight quotes.
- No exclamation marks outside children's lines: `story.child.*` and the river's fisher child, whose key is `story.fisher-child.*`. Four shipped M2 lines are grandfathered in `lint.ts`; none are added.
- No double spaces. No two lines with the same words.
- Key names: `story.<speaker>.<name>` for barks, `note.change.<room>.<state>[.<deed>]` for notes (`note.deed.<room>.<deed>[.<form>]` for a guardian deed its room's change doesn't tell, with `.fawn` when the heir met the fawn, `note.turn.<flood|silt>.<two|more|unseen>` for a river's turn that moved more than one room, or only rooms the family hasn't seen, `note.seal.<seal>` for a seal the heir broke, `note.short.<room>.<state>` for the letter in play), `item.<id>[.desc|.tree]` for items. The review sheet finds lines by these keys.

## Items

| Line | Rule | Example |
|---|---|---|
| Name | 1-3 words naming a physical thing, sentence case | "Fleet feather", "Lodestone" |
| Find line (`.desc`) | What it does in play terms, second person or imperative, 12 words or fewer | "Your dash carries further." |
| Family-tree line (`.tree`) | Past tense, names the deed, 15 words or fewer. New for M3a: M2 items show the generic "Found the {item}" | "Taken from the chest in the Fisher's hut." (draft, M3a) |

No digits in a find line ("+25%") (**lint**); say what changes ("Recovered coins pay more").

## Characters

One card per speaker. A new speaker gets a card in the PR that adds their first line. Witness names must never be heir names (`tests/names.test.ts`).

### Narrator (place lines, chronicle)
Who: the storybook voice. Wants: to show the heir what changed and who it remembers. Present tense for places, past for the chronicle.
- "Water laps over the well's lip. The yard has become a pond."
- "{lastHeir} fell under the old trees of the {lastPlace}. The forest will remember."
- "Twice now the {lastPlace} has taken one of the family. {heir} walks in carefully."

### Old Maren (`elder`)
Who: the oldest villager, under the oak; has known every heir. Wants: the family to bank its coins and come home. Speaks like a grandmother: fond, practical.
- "Bank your coins, child. A full pouch is a heavy thing to lose."
- "{lastHeir} fell in the {lastPlace}. We rang the bell for them at dusk."
- "I bounced {heirLine} on my knee. Now here you are, {heir}."

### Pip (`child`)
Who: a village child who counts things. Wants: adventure, and to hold the treasure. The only villager who exclaims.
- "When I grow up I'm going into the forest too!"
- "There's a shiny pouch in the {lastPlace}. I didn't touch it. Much."
- "The well flooded and now there are frogs! Hundreds! Well, six."

### Tobin the shopkeeper (`shopkeeper`)
Who: sells rope, lamps and loaves. Wants: trade, and a quiet life. Dry humour about money.
- "Rope, lamps, a good loaf. Some things the kingdom keeps the same."
- "Poor {lastHeir}. They always paid a coin over the price and said I had earned it."
- "The well flooded, so I'm selling buckets. Don't look at me like that."

### Widow Rowena (`widow`)
Who: a woodcutter's widow by the forest gate. Wants: the heirs to come home as her husband didn't. Lights a lamp for each.
- "I lit a lamp in the window for {lastHeir}. I'll light one for you too, {heir}."
- "{deaths} lamps burn in my window now. They make the alley warm at night."
- "Going into the forest? Keep to the paths my husband cut. They'll bring you home."

### The woodcutters (`woodcutter`)
Who: two cutters at the cleared camp, sharing one name. Wants: a safe path and a warm fire. Gentle, a little wry.
- "We heard about {lastHeir}. The forest is kinder near our fire. Rest a moment."
- "Mind the axe. It's sharper than it looks, and it looks very sharp."
- "No stag at dusk anymore. Only the fawn, watching us from the ferns."

### Old Tollan, the bridge troll (`troll`, M3a)
Who: has kept the bridge for a thousand years and remembers the founder, and every heir who paid, spared it or slew it. Wants: its toll, its bridge whole, and company it won't admit to. Gruff, fair and funny; never cruel, never threatens the family. Short sentences; haggles, grumbles, teases. When it's beaten it sits down and lets the heir choose; when it's spared it says so at once, and means it. Its lines follow what guardian/ tells story/: talk, the toll paid or short, the spare, the gift, and three moments in its fight (it starts, its club sticks, it yields).
- "You've {trollPayer}'s chin. They paid. Will you?" (someone in the family paid before)
- "You had me, and you walked away. I'll not forget that, {heir}." (on the step off the deck)
- "Hold on. It's stuck. Don't you dare." (its club stuck in the deck)

### Hobb the ferryman (`ferryman`, M3a)
Who: poles the ferry from his landing back to the willow gate, once he is back (ferry-landing `cleared`). Wants: a steady boat, the odd fare and a dry crossing. Slow, dry and practical, like Tobin with wet boots.
- "Mind the step. The boat is older than I am, and twice as steady."
- "{lastHeir}'s pouch still lies in the {lastPlace}. Go and fetch it. I'll hold the boat."
- "Your family spared the old troll, I hear. It never once spared me a toll."

### Agnes the miller (`miller`, M3a)
Who: runs the mill on the race with her boy Tam. Wants: the wheel turning, the race clear and everyone fed. Brisk and floury; calls the heir "love", as Maren calls them "child".
- "The wheel turns, the flour flies, and I sneeze. Same as every day."
- "{lastHeir} fell in our {lastPlace}. We stopped the wheel for a whole afternoon."
- "The river's over the {riverTurnPlace}, they say. Tam wants to go and look. He won't."

### Tam, the miller's boy (`miller-child`, M3a)
Who: Agnes's son, who counts the wheel's turns. Wants: to go past the race, and to see the troll. A quiet child: he wonders aloud but doesn't exclaim, so Pip and Minnow stay the loud ones.
- "Mum says I can't go past the race. I've been past it twice."
- "I waved to {lastHeir} from the wheel. Mum says they fell in the {lastPlace}. I'll wave to you too."
- "Is the troll really a thousand years old? Is it older than the mill?"

### Minnow (`fisher-child`, M3a)
Who: the child at the Fisher's hut, beside the footbridge to the sandbar. Wants: the biggest fish on the river, and to see what the family finds. The river's Pip: may exclaim, counts things, exaggerates and then owns up.
- "I caught three fish today! Well, one fish, three times."
- "There's a chest out on the sandbar! Cross my footbridge and see what's in it!"
- "{lastHeir} fell in the {lastPlace}? I'll catch a fish for them. A big one!"

## Batches and the review sheet

Each content PR is one batch with a sheet, `docs/review/<batch>.md`, built by `npm run review-sheet -- docs/review/<batch>.json --shots`. See [review/README.md](review/README.md) for the manifest. Adam reads every screenshot, every item name, a seeded third of the lines and every line marked unsure.

**Pass rule.** If more than 1 in 10 sampled lines miss this guide, the whole batch goes back to its owner, and each miss becomes a new rule below. Otherwise the sampled fixes go in and the batch merges. Adam's minutes go on the sheet's Minutes line, and the lead copies them to [director-log.md](director-log.md) (D38).

## Rules added from reviews

None yet. Each entry: date, batch, the miss, the rule, and whether the lint checks it.

# Review sheets

One sheet per content batch (D34): what Adam reads to pass or return it against the [style guide](../STYLE-GUIDE.md).

## The sheets

| Sheet | Contents |
|---|---|
| [A1](A1.md), [A2](A2.md), [B1](B1.md), [B2](B2.md), [C](C.md) | The river rooms, three or four to a sheet |
| [troll](troll.md) | Old Tollan's lines |
| [witnesses](witnesses.md) | River witnesses, village river lines, chronicle |
| [items](items.md) | The seven river items |
| [system](system.md) | Barred and sealed door lines, and the screen reader's line for each kind of item pickup |
| [notes](notes.md) | The inherited note's one-sentence lines for a river's turn (#359), and the Old Stag's and the fawn's deed lines (#360) |

For M3a these stay blank: Adam gives one overall estimate of director time at the [M3a check](../playtest/m3a-check.md) instead (2026-12-22).

## Making a sheet

1. Write the batch's manifest, `docs/review/<batch>.json`:

   ```json
   {
     "batch": "A1",
     "rooms": ["willow-gate", "reed-shallows", "mill-race"],
     "characters": ["miller"],
     "items": [],
     "keys": ["story.chronicle.river."],
     "unsure": ["story.miller.flood"]
   }
   ```

   | Field | What it adds |
   |---|---|
   | `rooms` | Every non-base state of each room: screenshot, label, tell, prize, deeds, its notes (`note.change.<room>.<state>*`) and the story lines that fire only there. `"base": true` adds base states too |
   | `characters` | Every `story.<role>.*` line and the speaker's name |
   | `items` | `item.<id>`, `item.<id>.desc` and `item.<id>.tree` |
   | `keys` | Any other key, or a prefix ending in `.` |
   | `screen` | Screen text the guide has no key rules for: templates such as the Family tab's `family.found` ("Found the {item}"), door lines (`door.*`) and HUD announcements (`hud.announce.*`). Listed under "Screen text"; the lint skips the key-kind check for them |
   | `context` | Where and when the player sees a line no storylet fires, by key: `{ "door.barred.ford": "The door between old-ford and toll-house, while the ford is flooded" }`. Shown in the "Fires on" column |
   | `unsure` | Keys the author isn't sure of. Adam reads all of them |

2. Run `npm run review-sheet -- docs/review/<batch>.json --shots`. It screenshots each room-state from the real game (headless, sound off) into `docs/review/<batch>/`, writes `docs/review/<batch>.md`, and exits 1 if any line fails the lint or a key is missing. Fix those before asking for review. Without `--shots` it rebuilds the sheet and keeps the screenshots it has.
3. Commit the manifest, the sheet and the screenshots with the batch's PR.

The sample is a seeded third of the lines, from the batch id, so rerunning the script never changes which lines Adam reads. Item names are always read.

A later change to a line that is on a sheet needs that sheet rebuilt, not edited by hand. CI runs `npm run review-sheet -- --check`, which names any sheet that no longer matches the game.

## After the review

Adam fills in the sheet's Minutes line. The lead copies it as one row to [director-log.md](../director-log.md), and adds any new rule to the style guide's "Rules added from reviews".

An example sheet built from two M2 rooms and the woodcutters is in [pr-media/265/sample.md](../pr-media/265/sample.md).

# Review sheets

One sheet per content batch (D34): what Adam reads to pass or return it against the [style guide](../STYLE-GUIDE.md).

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
   | `screen` | Screen templates that show the batch's text, such as the Family tab's `family.found` ("Found the {item}"). Listed under "Screen text"; the guide has no rules for their prefix, so the lint skips the key-kind check for them |
   | `unsure` | Keys the author isn't sure of. Adam reads all of them |

2. Run `npm run review-sheet -- docs/review/<batch>.json --shots`. It screenshots each room-state from the real game (headless, sound off) into `docs/review/<batch>/`, writes `docs/review/<batch>.md`, and exits 1 if any line fails the lint or a key is missing. Fix those before asking for review. Without `--shots` it rebuilds the sheet and keeps the screenshots it has.
3. Commit the manifest, the sheet and the screenshots with the batch's PR.

The sample is a seeded third of the lines, from the batch id, so rerunning the script never changes which lines Adam reads. Item names are always read.

## After the review

Adam fills in the sheet's Minutes line. The lead copies it as one row to [director-log.md](../director-log.md), and adds any new rule to the style guide's "Rules added from reviews".

An example sheet built from two M2 rooms and the woodcutters is in [pr-media/265/sample.md](../pr-media/265/sample.md).

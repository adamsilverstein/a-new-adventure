# Open on Adam's side before the M3a check

Checked against `main` at 980771e on 2026-11-15. Only Adam can close these. The check page is [m3a-check.md](m3a-check.md).

**Before the session (they change what you play), about 45 min:**

| Item | Why it's yours | Time |
|---|---|---|
| Listen to the guitar music, [#306](https://github.com/adamsilverstein/a-new-adventure/pull/306), and the river sound, [#312](https://github.com/adamsilverstein/a-new-adventure/pull/312). The packs are in `~/Downloads/a-new-adventure/audio-262/` and `audio-283/`; play each `after-` file first | Both wait on your ear. #312 is stacked on #306's branch (`audio-guitar`), so retarget #312 to `main` before #306 merges with its branch deleted. **Without them the check sounds like this:** today's marimba and mbira music, not the guitars, the river plays the forest's music layer (`audio/music/mix.ts`) and has no water ambience, and the troll uses the stag's cues pitched down (`audio/cues/troll.ts`). Judge the river's feel with that in mind, or merge first | ~20 min |
| Merge or hold [#338](https://github.com/adamsilverstein/a-new-adventure/pull/338) (QA Mediums: the map's description in view, two barred-door lines) | Reviewer-cleared, waiting on your merge. Merged, the map can show you what changed in the river; held, write that on the sheet | ~5 min |
| The QA Lows: [#339](https://github.com/adamsilverstein/a-new-adventure/issues/339) (bubble, coins label and minimap covering things), [#340](https://github.com/adamsilverstein/a-new-adventure/issues/340) with [#344](https://github.com/adamsilverstein/a-new-adventure/pull/344) (text: a repeated troll line, "in the" for every room, item sources, a spared troll in the note) | Merge before the check or play without them and say so on the sheet. None changes the numbers the check reads | ~5 min per PR once reviewed |
| [#341](https://github.com/adamsilverstein/a-new-adventure/issues/341), rushers on the heir about 1.5 s after the door, with [#345](https://github.com/adamsilverstein/a-new-adventure/pull/345) | #345 only measures it (tooling and data, no game code), and leaves open whether the game wants a "read the room" moment at the door. That is a call for the check: it moves exactly the hits per room the check reads, so feel for it in your first river rooms | ~5 min, at the check |
| **Every merge to `main` redeploys itch.** Merge what you want in before the session, then note the version (check page, section 1); don't merge during it | | |
| Is your itch kingdom past the forest seal? | If not, play the forest leg first (the check page says how) | 2 min to check, 20-40 min if not |

**Decide at or around the check, about 30 min:**

| Item | Where | Time |
|---|---|---|
| The first-load budget: 1.56 MB against M2's 1.50 MB. Accept about 1.57 MB as the new line, or file a task to load the pause menu, telemetry and river data after the title card | [M3A-INTEGRATION.md, Bundle size](../M3A-INTEGRATION.md#bundle-size) | ~5 min |
| River difficulty: the script read the river gentler than the forest (0.50 hits a room against 0.8-2). Your session's `river.hitsPerRoom` answers whether to add pressure to the rusher-only rooms and weir | [M3A-INTEGRATION.md, Hits per river room](../M3A-INTEGRATION.md#hits-per-river-room-34-f3) | 0, read off the check |
| A stranger for the check (D39). #34 ran as an AI proxy, so no human stranger can return; a new one is the [#216](https://github.com/adamsilverstein/a-new-adventure/issues/216) kind. Skip, or recruit one and budget 90 min | [m3a-check.md, Short variant](m3a-check.md#short-variant-with-a-stranger) | 0 to skip |
| Sample the new lines from QA fixes: four in [#337](https://github.com/adamsilverstein/a-new-adventure/pull/337) (merged; waystone prompts, the forest seal caption, the doorstep line). The two barred-door lines from [#338](https://github.com/adamsilverstein/a-new-adventure/pull/338) are on the [system sheet](../review/system.md) below | The "Lines to sample" table in #337 | ~5 min |
| Your estimate of M3a direction time outside reviews (PRs, merges, listening, this check) | Needed for criterion 6, director time at or under about 20 h | ~10 min |
| Wording and design calls carried over from the wave reviews ("bridge troll" or "Old Tollan" in the family tree, the castle-gate caption, and so on). None blocks the check | [M3A-INTEGRATION.md, Open items](../M3A-INTEGRATION.md#open-items-for-adam) | ~15 min, optional |

**Content reviews (D38), about 9 h:** none has its Minutes line filled in, and [director-log.md](../director-log.md) has no rows. They don't block playing, but criterion 6 and the definition of done ("every content batch reviewed, with its minutes in the director log") can't be read until they're done or estimated. Times for the room, troll and witness sheets are the brief's; the items, system and notes times are estimates, not the brief's.

| Sheet | Contents | Time |
|---|---|---|
| [A1](../review/A1.md) | willow-gate, reed-shallows, mill-race (calibration: read it all once; the lead re-sizes the rest after it) | ~1.5 h |
| [A2](../review/A2.md) | ferry-landing, drowned-orchard, toll-house | ~1.5 h |
| [B1](../review/B1.md) | stepping-stones, heron-island, fishers-hut | ~1.5 h |
| [B2](../review/B2.md) | weir, otter-holt | ~1 h |
| [C](../review/C.md) | bridge-foot, ruined-bridge, old-ford, river-seal | ~2 h |
| [troll](../review/troll.md) | Old Tollan's lines | ~30 min |
| [witnesses](../review/witnesses.md) | River witnesses, village river lines, chronicle | ~30 min |
| [items](../review/items.md) | The seven river items ([#294](https://github.com/adamsilverstein/a-new-adventure/pull/294), [#320](https://github.com/adamsilverstein/a-new-adventure/pull/320)) and the lines that name them | ~20 min |
| [system](../review/system.md) | The barred and sealed door lines and the screen reader's item-pickup lines (11 lines, 4 sampled) | ~10 min |
| [notes](../review/notes.md) | The inherited note's lines for a river's turn ([#368](https://github.com/adamsilverstein/a-new-adventure/pull/368)) and for the Old Stag's and the fawn's deeds ([#370](https://github.com/adamsilverstein/a-new-adventure/pull/370)): 10 lines, 4 sampled, 4 marked unsure | ~10 min |

**Needs your machine, not urgent for the check, about 15 min:** 60 fps in drowned-orchard and the troll fight, and input latency, on the M1 test machine and a quiet machine: `PERF=1 npx playwright test e2e/perf.spec --workers=1` and `npm run latency` ([M3A-INTEGRATION.md, Performance](../M3A-INTEGRATION.md#performance)).

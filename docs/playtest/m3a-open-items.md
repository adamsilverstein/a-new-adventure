# Open on Adam's side before the M3a check

Checked against `main` at bf4498e on 2026-12-22. The check page is [m3a-check.md](m3a-check.md). **Nothing here blocks playing.**

## Before you play

| Item | Time |
|---|---|
| Is your itch kingdom past the forest seal? If not, play the [forest leg](m3a-check.md#the-forest-leg) first | 2 min to check, 20-40 min if not |
| Every merge to `main` redeploys itch, docs included, so hold merges while you play | 0 |

**New since this page was last checked (2026-11-15).** All of it is merged and on itch:

- **Sound:** the river at peace plays the guitar, with the clarinet and violin on every other pass ([#509](https://github.com/adamsilverstein/a-new-adventure/pull/509)); the heirloom chime is a recorded santoor ([#508](https://github.com/adamsilverstein/a-new-adventure/pull/508)). River fights, the troll's fight and every other area still play the earlier code-built music, so judge the river's sound at peace.
- **Art:** detailed models for the heir, villagers, enemies, guardians, buildings, plants, rocks, props and the river ([#540](https://github.com/adamsilverstein/a-new-adventure/issues/540)).
- **From QA:** both Highs, the Mediums and the text and screen Lows ([#337](https://github.com/adamsilverstein/a-new-adventure/pull/337), [#338](https://github.com/adamsilverstein/a-new-adventure/pull/338), [#344](https://github.com/adamsilverstein/a-new-adventure/pull/344), [#350](https://github.com/adamsilverstein/a-new-adventure/pull/350)).

## Decide at the check

| Item | Where |
|---|---|
| **First load: accept about 1.66 MB, or trim it?** You accepted about 1.57 MB on 2026-11-16, against the 1.50 MB target. It has grown by about 89 KB since, all of it JavaScript, and that is not accepted yet. It doesn't affect the check | [Bundle size](../M3A-INTEGRATION.md#bundle-size) (1,658 KB at bf4498e, counted the same way) |
| Go, fix or cut | [Score](m3a-check.md#5-score-go-fix-or-cut) |
| One overall estimate of your M3a time | Criterion 6 |
| Is the river too easy, right or too hard? Nothing was tuned before the check. The rooms that read easiest to the script: willow-gate, mill-race, toll-house, heron-island, weir | Options for either answer: [19-river-difficulty.md](../../planning/game-design/19-river-difficulty.md) |

## Settled, so don't spend time on it

| Item | Decision |
|---|---|
| Review sheets in [docs/review](../review/README.md) | They stay blank for M3a; the one overall estimate replaces their minutes (2026-12-22) |
| A pause at the door before rushers come ([#341](https://github.com/adamsilverstein/a-new-adventure/issues/341)) | No (2026-11-16) |
| A waystone at the river seal ([#526](https://github.com/adamsilverstein/a-new-adventure/issues/526)) | Later, with the castle gate; it links to the village square (2026-12-22) |

## Not urgent

- **A human stranger** ([#216](https://github.com/adamsilverstein/a-new-adventure/issues/216)): optional for this check. [What it takes](m3a-check.md#with-a-stranger-if-you-find-one).
- **On the M1 test machine, about 15 min:** 60 fps in drowned-orchard and the troll fight, and input latency: `PERF=1 npx playwright test e2e/perf.spec.ts --workers=1` and `npm run latency` ([Performance](../M3A-INTEGRATION.md#performance)).
- **Wording calls** from the wave reviews: [M3A-INTEGRATION.md, Open items](../M3A-INTEGRATION.md#open-items-for-adam).

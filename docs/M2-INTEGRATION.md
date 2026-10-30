# M2 integration report

The `m2-integration` branch is `m2-contracts` (#78) plus every open M2 branch
merged with real merge commits, plus the slice smoke test, the bundle cut,
and the playtest kit update for the stranger playtest (#34). It answers one
question: do the parts play together as the slice in
[14-m2-brief.md](../planning/game-design/14-m2-brief.md)?

Short answer: yes. One kingdom plays three generations end to end through the
real rooms and props: the Ember charm from the ember-hollow chest in
generation 1, a changed forest room in generation 2, and the grandfather's
chest plus a spared Old Stag in generation 3, with no page errors. A second
kingdom slays the stag and meets the fawn. No behaviour-level seam bugs
turned up so far; every conflict was textual (two branches editing the same
README row, test block or table line).

Adam can merge either the stack, PR by PR, or this branch as one PR. The
conflict resolutions below are what each owner will meet when their branch
lands second.

## What was merged

Stacked branches are merged at their tip, which brings in everything below
them. Order is chosen so shared files grow one layer at a time.

| Order | Tip branch (PR) | Brings in | Conflicts and resolution |
|---|---|---|---|
| 1 | `m2-art` ([#87](https://github.com/adamsilverstein/a-new-adventure/pull/87)) | - | none |
| 2 | `m2-telemetry` ([#100](https://github.com/adamsilverstein/a-new-adventure/pull/100)) | `m2-ember` (#88), `m2-magic` (#79) | none |
| 3 | `m2-music-layers` ([#99](https://github.com/adamsilverstein/a-new-adventure/pull/99)) | `m2-chime` (#91), `m2-audio` (#81) | `juice/README.md`: audio's `fx:sound` emit plus magic's `spell:attack` and `settings:changed` consumes |
| 4 | `m2-swarm` ([#82](https://github.com/adamsilverstein/a-new-adventure/pull/82)) | - | `juice/index.ts`: swarm's per-kind hit and death recipes kept, plus Ember's scorch handler. `loot/index.test.ts`: both new tests kept (lodestone magnet, swarm coins) |
| 5 | `m2-screens` ([#93](https://github.com/adamsilverstein/a-new-adventure/pull/93)) | `m2-reset` (#83) | `loot/README.md`: magic's `magic:changed` consume plus reset's `pagehide` save |
| 6 | `m2-chest` ([#97](https://github.com/adamsilverstein/a-new-adventure/pull/97)) | `m2-generation` (#84) | `generation/README.md`: chest's stash events, minus `.items` (magic/ is the sole writer since #79). `generation/index.test.ts`: generation's heirloom-in-`kingdom.items` test dropped (magic/ owns it now), the chain, Ember and swarm deed tests kept. `player/README.md`: magic's `player:cast` and `HeirMods` plus chest's cinematic hold |
| 7 | `m2-hud-73` ([#101](https://github.com/adamsilverstein/a-new-adventure/pull/101)) | `m2-witnesses` (#85), `m2-story` (#80) | none |
| 8 | `m2-woodcutters` ([#96](https://github.com/adamsilverstein/a-new-adventure/pull/96)) | - | none |
| 9 | `m2-village` ([#89](https://github.com/adamsilverstein/a-new-adventure/pull/89)) | - | `world/materials.ts`: village's forest greybox materials, with art's `PALETTE.leafDark` for `vine` |
| 10 | `m2-forest-a-states` ([#94](https://github.com/adamsilverstein/a-new-adventure/pull/94)) | `m2-forest-a` (#86) | `world/build.ts`: village's cracked-wall constants plus world's `doorBlocked` import and the shared stash/seal markers. `generation/notes.ts`: generation's village third-state lines plus `...FOREST_A_NOTES`. `world/materials.ts`: as in 9 |
| 11 | `m2-forest-b-states` ([#95](https://github.com/adamsilverstein/a-new-adventure/pull/95)) | `m2-forest-b` (#90) | `generation/notes.ts`: `...FOREST_B_NOTES` beside set A's. `rooms.test.ts`: changeable rooms contain both forest sets. `world/build.ts`: as in 10 |
| 12 | `m2-guardian` ([#92](https://github.com/adamsilverstein/a-new-adventure/pull/92)) | - | `loot/tuning.ts`: one `ENEMY_LOOT` with swarm 1, `old-stag` and `fawn` 0. `loot/index.test.ts`: all three new tests kept |
| 13 | `m2-heir` ([#104](https://github.com/adamsilverstein/a-new-adventure/pull/104)) | - | `generation/index.ts`: chain and stash lines kept, plus the heir's `look` on `heir` and on each `history` record. `player/visual.ts`: #104's whole (it already kneels for cinematics). READMEs and tests: both sides |
| 14 | `m2-kit` ([#105](https://github.com/adamsilverstein/a-new-adventure/pull/105)) | - | `world/build.ts` and `world/materials.ts`: the kit's side (stash chest and seal stone from the kit) |
| 15 | `m2-seal-cinematic` ([#103](https://github.com/adamsilverstein/a-new-adventure/pull/103)) | - | none |
| 16 | `m2-slow-e2e` ([#102](https://github.com/adamsilverstein/a-new-adventure/pull/102)) | - | `e2e/world.spec.ts`: #89's split cracked-wall tests kept over #102's longer timeout on the old single test |
| - | Moved tips re-merged | #87, #100, #99, #82, #93, #94, #92 | `telemetry/*`: #100's swarm-as-one-kill lines added. `generation/notes.ts`, `rooms.test.ts`, `build.ts`: integration's side, which already holds both forest sets |

### Heads merged in the latest update

| PR | Branch | Head |
|---|---|---|
| #101 | `m2-hud-73` | de2bfb7 |
| #97 | `m2-chest` | 45df00d (with generation's stash.spec fix, beac729) |
| #100 | `m2-telemetry` | 64cba6b |
| #104 | `m2-heir` | b7786ec |
| #86 | `m2-forest-a` | 998a931 |
| #94 | `m2-forest-a-states` | 6af332b |
| #95 | `m2-forest-b-states` | 8e6159b (re-shot tell images) |
| #88 | `m2-ember` | 6d3035f |
| #99 | `m2-music-layers` | a2575fc (music loads as its own chunk) |
| #103 | `m2-seal-cinematic` | 3b8aa80 |
| #105 | `m2-kit` | 2390252 (piece cache) |
| #108 | `mute-playwright` | da1f088 (cherry-picked: every e2e browser runs with `--mute-audio`) |

### Post-QA fixes, the final round

| PR | Branch | Head |
|---|---|---|
| #114 (H1 tell pins) | `forest-tell-pins` | 9b876bc |
| #116 (H2 detour prizes) | `m2-detour-prizes` | 4922a56 |
| #123 (prize telemetry, on #116) | `m2-prize-telemetry` | 7af7cbf |
| #119 (H3 fight tuning) | `m2-h3-fight-tuning` | 0779623 |
| #115 (H4 guardian cues) | `m2-guardian-cues` | fe75378 |
| #122 (pad tabs) | `m2-padtabs` | f5a153a (its kingdom gamepad test, starting from Resume, replaces 9bccd4d's) |

`world/build.ts` keeps both #116's and #114's imports (`buildGlint`, then `buildTellPin`, `spreadPins`, `TellPin`).

Not merged: `m2-plan` (#77, docs only), `controls-docs` (#47) and `m1-gate`
(#49), which are M1 leftovers against `main`.

## Changes made on this branch

| Change | Why | Commit |
|---|---|---|
| #63's forest tests run unconditionally: the forest-edge death e2e and the real-rooms 10-generation simulation | With #94 and #95 both in, every forest room has its states, so the skips would hide a regression | 00ba3d8 |
| `e2e/smoke.spec.ts` "M2 slice" tests | The brief's definition of done, through the real props: ember-hollow chest, Cast, old-shrine stash, a death in hunter-blind and its tell from sunken-path, the grandfather's chest, the stag spared; a second kingdom slays it | 94f4e6f |
| Rapier's wasm loads as a file in release builds (`vite.config.ts`) | QA P8 and the bundle target, see below | 2bd6bed |
| Playtest kit: M2 half B section | #34 asks whether strangers go and look at changes in runs 2 and 3 | 5c7fe86 |
| One `cleared` tell in `world/tells.ts` | #94 and #105 both added it; the merge kept two identical cases and lint failed | 247deca |
| player/ poses the heir on `spell:cast` (`HeirVisual.onCast`) | #104 added the pose and #88 the cast, on different bases; nothing called it. On `spell:cast`, not `player:cast`, so a press in the cooldown doesn't swing | e3411ae |
| The grandfather is src/art's heir (`buildHeir(atAge(look, 'old'))`, `ownMaterial()` made translucent, 1.15x), and the chest close-up sits at 3 m looking 0.3 m higher | #97's placeholder waited for #59. At the art spike's 2.5 m his head left the frame with real heirs, so 3 m keeps both heads in | f74d447, bc4e346 |
| `tellBoardDoors()` in world/rooms: no board arm for a door within 6 m of the board; world/ and telemetry/ both use it | The doubled "Scorched" caption below. Agreed with world | dcf0314 |
| `tests/telemetry-tells.test.ts`: telemetry's door-tell spots equal world's door positions | telemetry/ repeats world's geometry rule (#100); drift would skew the went-to-look metric | dcf0314 |
| ARCHITECTURE: magic/ and generation/ also emit `chest:opened` | Contract note from #88 | 1b44e5c |

## Integration-only fixes

These commits exist only on `m2-integration`. Each one fixes or wires something that only exists where two or more PRs meet, so the merged game needs them. Merging #106 brings them all in; merging the stack PR by PR leaves them out, and the stack then fails lint (the doubled tell case) and three e2e tests, and misses the cross-PR wiring.

| Commit | What | Why it can't live on one feature branch |
|---|---|---|
| 247deca, 187ca9a | One `cleared` case in `buildTell` | Resolving #94's `cleared` next to #105's rewritten `barricaded` left the block twice, so lint failed (no-duplicate-case) |
| e3411ae | player/ poses the heir on `spell:cast` | #104 added `HeirVisual.onCast`; #88 added the cast. They're on different bases |
| f74d447, bc4e346 | The grandfather is src/art's heir, aged old and translucent; the chest close-up sits at 3 m | #97's stash scene and #104's heir aren't on one base |
| dcf0314 (and the `telemetry/tells.ts` lines in the 64cba6b merge) | `tellBoardDoors()` shared by world/ and telemetry/ | Needs world/'s board, telemetry/'s tell spots and the set B boards together |
| ab66723 | story/ reads NPCs from room data only | Needs #89's and #94's NPC spots under story/ |
| 23752c3 | telemetry-m2 e2e allows story/'s own storylets | Only fails with story/ merged (magic carried the same idea on #100 as 5b32d8d) |
| 108f76a | hud-m2 stack-count test grants real copies | Only fails with the real magic/ merged |
| 9bccd4d | `swarm.spec` clears swarm-hive's own swarm and tests in the open lane south of the hive | #82's arena assumed an empty swarm-hive; #86 authors a swarm there and a hive tree at its centre that stopped the dash |
| 9bccd4d | `kingdom.spec`'s pad test started D-pad up from the first tab | Superseded by #122, which fixes the tab navigation and starts the test from Resume again |
| 12903a5 | The guardian audio test brings the stag low in its openings | #119's guard turns plain swings into 0.25 chips, so #115's test never reached the kneel cue |
| 0893797 | M1 loop keeps its 10 s intro budget (reverts 00c4c67's 30 s) | Holds once #105's piece cache is in |
| 00ba3d8 | #63's forest tests run without skips | Needs #84, #94 and #95 together |
| 1b44e5c | ARCHITECTURE: magic/ and generation/ also emit `chest:opened` | Spans #88 and #97 |
| 94f4e6f | The M2 slice smoke test | Exercises every system together |
| 2bd6bed | Rapier's wasm as a file | Also in #110, off `main` |
| 2296e8c | Mute every test browser | A cherry-pick of #108's da1f088 |
| 5c7fe86, docs | Playtest kit for #34, this report, screenshots and screencast | Integration deliverables |

## Seam bugs

| Bug | Found by | Fixed by | Status |
|---|---|---|---|
| Polish: a tell board next to the door the heir arrives through repeats that door's tell (sunken-path in generation 2 showed "Scorched" twice) | smoke test screenshots | integration, rule agreed with world (dcf0314) | Fixed |
| `e2e/telemetry-m2.spec.ts` expected exactly one storylet in generation 1; with story/ merged it fires its own as well | targeted e2e on the merged build | integration (23752c3), sent to magic to carry on #100 | Fixed here |
| `e2e/hud-m2.spec.ts` "item toasts carry the stack count" faked `magic:changed` with 2 gauntlets; the real magic/ handles the inherited-chest grant first and re-sends its own count, 1 | reviewer on the merged build | integration only: the test grants two real copies (shrine, stash) before the chest grant. #101's branch has no magic/, so it keeps its version until both are in `main` | Fixed here |
| The cast pose and the ancestor swap only exist where #88, #97 and #104 meet | contract notes | integration (e3411ae, f74d447); generation told it can cherry-pick | Fixed here |

Re-merge as branches move; new rows go here with the owner and fix commit.

## Bundle size (QA P8)

Release build (`npm run build`), gzip sizes as Vite reports them.

| Build | JS | Wasm | First load total |
|---|---|---|---|
| M1 (`main`, 192533a) | 1,857 KB | inline | 1.86 MB |
| M2 merged, before | 1,911 KB | inline | 1.91 MB |
| M2 merged, after | 280 KB | 1,188 KB | **1.47 MB** |

Nearly all of the first load is Rapier: the compat build inlines its 3 MB
wasm as base64 (about 4.3 MB of the 5.2 MB bundle). The game's own code is
about 330 KB before gzip and three.js about 400 KB. Lazy-loading music or kits
would save tens of KB; serving the wasm as a file saves about 440 KB, so that
is the fix: a build-only Vite plugin swaps the inline bytes for the `.wasm`
file Rapier ships beside its JS. Dev is unchanged. The browser also compiles
the wasm while it streams. itch.io and GitHub Pages both serve `.wasm`; if a
host sends the wrong MIME type, wasm-bindgen falls back to a buffer and still
loads.

### Per-PR stack (art's measurement)

Without this branch's wasm change, the stack is over the target: first load is 1,859.6 KB gzipped on `m2-art`, 1,864.7 KB with the forest and village rooms, and 1,876.4 KB with the kit (the kit's own share is 11.7 KB). That's 16 KB over the brief's 1.86 MB. Serving Rapier's wasm as a file (#109, also here) wins it back with room to spare: the merged build's first load is now 307 KB of JS plus 1,188 KB of wasm, about 1.50 MB, with music in its own 2 KB chunk loaded after the first gesture.

## Performance

Headed Chromium at 1280x720, 4 s of frames per room after entering, damage
off, enemies live. Machine load average about 10.

| Room | FPS | p95 frame | Draw calls | Triangles | Enemies |
|---|---|---|---|---|---|
| village | 60.3 | 18.1 ms | 138 | 4.7k | 0 |
| bramble-path | 60.3 | 17.9 ms | 239 | 5.0k | 2 |
| swarm-hive | 60.3 | 18.2 ms | 193 | 7.1k | 6 |
| thorn-maze | 60.3 | 18.1 ms | 140 | 4.8k | 3 |
| hunter-blind | 60.0 | 18.1 ms | 141 | 5.5k | 3 |
| guardian-glade | 58.5 | 18.2 ms | 132 | 3.6k | stag |

60 fps everywhere. The glade had one 117 ms frame on entry (the stag's first
build); worth a pre-warm when the art kit lands.

**Reading triangle counts (QA P9).** `renderer.info.render.triangles` in play
reads 40k-65k, not the 4-7k above, because it adds up every draw in the frame,
and the sun's shadow map draws the shadow casters a second time. The table
counts the camera pass only. Compare like with like: camera pass against
camera pass, or both passes against both.

## Input latency

`LATENCY=1 npm run latency`, 25 presses per verb, headless Chromium, one
worker, load average about 10.

| Verb | Median | p95 | Max | Game-side median |
|---|---|---|---|---|
| Move | 37.9 ms | 50.2 ms | 173.1 ms | 0.8 ms |
| Dash | 39.5 ms | 60.0 ms | 69.5 ms | 1.0 ms |
| Attack | 49.1 ms | 64.1 ms | 64.5 ms | 1.1 ms |

Medians are under 50 ms; the p95s are over. These were software GL: headless
Chromium falls back to it without a GPU flag, so they overstate a player's
latency. Since #133 `npm run latency` runs headless and muted on the GPU (Metal
on macOS) and names the GL backend in its report. On an Apple M5, quiet machine:

| Verb | Median | p95 | Max | After the handler, median |
|---|---|---|---|---|
| Move | 8.9 ms | 15.8 ms | 185.2 ms | 8.8 ms |
| Dash | 7.2 ms | 15.3 ms | 15.6 ms | 7.0 ms |
| Attack | 7.7 ms | 14.2 ms | 16.2 ms | 7.6 ms |

The move max is a single outlier in 25. Nearly all the time is now after the
page's keydown handler, waiting for the next frame. **Open:** re-measure on the M1 test machine before #34. The game's own share is still
about 1 ms (M1: 0.6-0.8 ms), so the rise from M1's 31-33 ms medians is in
browser input delivery and frame pacing on a loaded machine, not the
simulation. Re-measure on the M1 test machine before the playtest.

## Playtest kit (#34)

[docs/playtest](playtest/README.md) gains an M2 section: 45 minutes of play
so three generations fit, section C on the observation sheet (route choice,
changed forest rooms in runs 2 and 3, the note, the first spell, the
grandfather's chest, the stag choice, the shortcut home), two half B
questions that don't name a change, and scoring that uses the went-to-look
telemetry from #100 (`gate.runsThatLooked` against `gate.runsWithChanges`,
`gate.changedRoomsEnteredAfterTell`).

## Review fixes on #106

| Finding | Cause | Fix |
|---|---|---|
| Stale tips | The local update was held during QA's first pass | Pushed (0fa7d76) with every review-fix tip, listed above |
| `e2e/stash.spec.ts:82`: the heir moved 2.2 m during the stash-open kneel | Test timing, not the hold. On a loaded machine the round trip from `cinematic:started` to the test's dash and attack presses could pass `skipAfterMs` (2 s), where those presses rightly skip the moment | generation's version from #97 (beac729) replaces mine: the press, the input-lock check and a deliberate skip run in one page task on stepped time, with the move released inside it |
| `smoke.spec.ts` "M1 loop": `intro:finished` not within 10 s | Software rendering, not one PR. Headless SwiftShader ran the merged build at 2-3 fps under load average ~50 (boot plus card 12-21 s); with a GPU at the same load it was 60 fps and 3.7-5 s. hud/ caps each frame's share of the card at 0.1 s, so below 10 fps the card stretches in wall time. Bisecting the merges at load ~25: #101's chronicle hold adds 1.5 s of card time (15 frames), and the kit takes software rendering from about 15 to 11 fps; m2-contracts alone runs 15-19 fps | #105's piece cache brought software rendering back to 19-20 fps; boot plus the card is now about 4.7 s headless, so the test keeps its 10 s budget (passes 2/2) |

## Local full-suite stand-in (CI is blocked by GitHub billing)

On 12575bb, headless and muted, one worker: typecheck and lint clean, 781 unit tests pass, release build 307 KB JS + 1,188 KB wasm gzipped, and 115 of 119 e2e tests pass (5 skipped by design). The four failures were all seams, fixed after that run: the hud-m2 stack count (108f76a), two swarm tests and the kingdom pad test (9bccd4d). Those specs (hud-m2, swarm, kingdom) pass on the current head.

## Still open

- Difficulty tuning against the brief's targets (hits per forest room 0.5-1.5
  on a first visit, changed rooms entered by the next heir) needs played runs
  with telemetry, after the branches settle.
- Re-merge as branches move. All of #79-#105 is in as of this update.
- From reviewer2 on #89, for whoever touches world/ next: the well is picked by `block.id === 'well'` on a wall or pillar (say so in world/README, or give it a kind with the kit), and once forest-edge changes, check the north-gate tell caption in back-alley sits clear of the arch's leaf crown (QA P9).
- CI is blocked: GitHub Actions won't start jobs until the account's billing or spending limit is fixed, so the full e2e suite hasn't run on this branch in CI.
- The screencast of the slice is `docs/pr-media/75/slice-three-generations.mp4` (and `.gif`).

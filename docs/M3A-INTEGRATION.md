# M3a integration report

Waves 1 to 3 of M3a (the river and the ruined bridge) are merged to `main`.
The `m3a-integration` branch ([#289](https://github.com/adamsilverstein/a-new-adventure/issues/289))
opens the river in release builds, adds the definition-of-done smoke test,
and records the measurements the brief asks integration for. It answers one
question: do the parts play together as the river in
[15-m3-brief.md](../planning/game-design/15-m3-brief.md)?

Short answer: yes, with two lines of the definition of done not met and two
that need Adam's machine. Three kingdoms play the river end to end through
the real rooms, doors and props with no page errors: one breaks the forest
seal, takes the waystone, deflects a bolt, pays the troll and breaks the
river seal; one spares the troll, finds the bridge mended and is handed the
bridge iron two generations later; one slays it, finds the bridge fallen and
reaches the seal by the old ford. No behaviour-level seam bug turned up in
that walk.

Not met: the first load is 1.57 MB against the 1.50 MB target (accepted for
M3a, see below), and no content
batch has its review minutes in the director log yet. Unmeasured here: 60 fps
and input latency on the M1 test machine. Details below.

**Merging this branch publishes the river on itch.io.** A push to `main`
deploys the release build ([DEPLOY.md](DEPLOY.md)), and from this branch on the
release build opens the river.

## What's in

Everything below is already in `main`; this branch is `main` at 0cc6913 plus
the changes in the next section.

| Wave | PRs | What |
|---|---|---|
| 1 | [#293](https://github.com/adamsilverstein/a-new-adventure/pull/293) | Contracts and the fifteen river room stubs |
| 1 | [#294](https://github.com/adamsilverstein/a-new-adventure/pull/294), [#295](https://github.com/adamsilverstein/a-new-adventure/pull/295), [#297](https://github.com/adamsilverstein/a-new-adventure/pull/297), [#299](https://github.com/adamsilverstein/a-new-adventure/pull/299), [#300](https://github.com/adamsilverstein/a-new-adventure/pull/300) | River items, two-region changes and the river's turn, perched casters and deflect, planks, seals and the waystone pair, the troll's fight |
| 1 | [#296](https://github.com/adamsilverstein/a-new-adventure/pull/296), [#298](https://github.com/adamsilverstein/a-new-adventure/pull/298) | The river kit; the style guide, review sheets and the director log |
| 1 | [#301](https://github.com/adamsilverstein/a-new-adventure/pull/301), [#302](https://github.com/adamsilverstein/a-new-adventure/pull/302), [#303](https://github.com/adamsilverstein/a-new-adventure/pull/303) | Base layouts: the islands (set B), the south bank (set A), the bridge chain (set C) |
| 2 | [#305](https://github.com/adamsilverstein/a-new-adventure/pull/305), [#318](https://github.com/adamsilverstein/a-new-adventure/pull/318), [#308](https://github.com/adamsilverstein/a-new-adventure/pull/308), [#311](https://github.com/adamsilverstein/a-new-adventure/pull/311), [#316](https://github.com/adamsilverstein/a-new-adventure/pull/316), [#307](https://github.com/adamsilverstein/a-new-adventure/pull/307) | Room states, prizes, notes and place lines: batches A1, A2, B1, B2 and C |
| 2 | [#317](https://github.com/adamsilverstein/a-new-adventure/pull/317) | River rooms built from the river kit |
| 2 | [#319](https://github.com/adamsilverstein/a-new-adventure/pull/319), [#304](https://github.com/adamsilverstein/a-new-adventure/pull/304), [#321](https://github.com/adamsilverstein/a-new-adventure/pull/321) | Troll memory, talk, toll and gift; `pouch:spend`; Old Tollan's lines |
| 2 | [#313](https://github.com/adamsilverstein/a-new-adventure/pull/313), [#315](https://github.com/adamsilverstein/a-new-adventure/pull/315), [#320](https://github.com/adamsilverstein/a-new-adventure/pull/320) | Witnesses and the river chronicle; the river's turn in the heir's note; the river items in play |
| 3 | [#326](https://github.com/adamsilverstein/a-new-adventure/pull/326), [#327](https://github.com/adamsilverstein/a-new-adventure/pull/327), [#328](https://github.com/adamsilverstein/a-new-adventure/pull/328), [#329](https://github.com/adamsilverstein/a-new-adventure/pull/329) | Map and family tree for two regions; telemetry v3; the M3a HUD; the river seal, the gift moment and the troll's kit body |
| 3 | [#324](https://github.com/adamsilverstein/a-new-adventure/pull/324), [#325](https://github.com/adamsilverstein/a-new-adventure/pull/325), [#330](https://github.com/adamsilverstein/a-new-adventure/pull/330), [#314](https://github.com/adamsilverstein/a-new-adventure/pull/314), [#331](https://github.com/adamsilverstein/a-new-adventure/pull/331) | Willow band heals at a yield; generation card weights; wave 2 follow-ups; two e2e fixes |

Not in this build (all three have since merged to `main`):

- **River sound** ([#306](https://github.com/adamsilverstein/a-new-adventure/pull/306), [#312](https://github.com/adamsilverstein/a-new-adventure/pull/312)): the guitar music, the river ambience and music layer, and the troll's own cues. Both merged to `main` on 2026-11-16 (#306 at ad858ec, #312 at e319205) without a prior listen, so the M3a check (#291) is Adam's first listen.
- **Integration fixes** ([#332](https://github.com/adamsilverstein/a-new-adventure/pull/332)): the river grid test timeouts, the set-piece card and the Map and Family panel at 200% text, the telemetry `player:died` payload, the bridge-foot cairn caption. A separate PR, so each could be reviewed on its own; merged to `main` on 2026-11-16 (f260f8a), just before this branch.

## Changes made on this branch

| Change | Why | Commit |
|---|---|---|
| `RIVER_OPEN` is true in every build (`world/rooms/river/index.ts`), with the READMEs and comments that said "until #289" | The river is whole, so itch players get it. Three things hang off the switch and nothing else: the river door in seal-stone unseals with the forest seal, the waystone pair is built and lights, and a timely swing deflects a bolt. Kept as a typed constant so one line shuts all three again if the live build needs it | 509944e |
| `e2e/smoke.spec.ts` "M3a river" tests | The definition of done, through the real rooms, doors and props, in three kingdoms | e415cf0 |
| `e2e/river-bot.ts`, `e2e/river-hits.spec.ts` (opt-in, `RIVER_HITS=1`) and `docs/pr-media/289/river-hits/` | Hits per river room, Assist off and on (#34 F3) | b169a55 |
| three.js as one chunk (`vite.config.ts`) | The lazy river kit and troll body made the bundler split three.js into two or three preloaded pieces | 2cb4026 |
| `e2e/first-load.spec.ts` | Fails if the river kit, the troll's kit body, the set-piece look or the music land in the first load | 2cb4026 |
| `scripts/release-river-check.mjs` | Plays the release build to the river; see below | aaa21cf |
| `e2e/perf.spec.ts` (opt-in, `PERF=1`) and `docs/pr-media/289/frame-times.json` | Frame times in the busiest river rooms and the troll fight | 2cb4026 |

Nothing else gates on a dev or test build: the only other uses of the build
flags are the URL test flags and one audio debug action.

## The release build

The Playwright build has always had the river open, so the smoke test alone
doesn't show that the build itch gets has it too.
`npm run build && node scripts/release-river-check.mjs` plays `dist/` served by
`vite preview` (headless, muted, on the GPU), with the test flags in the URL
on purpose, and exits 1 if any step fails:

- It ignored the flags: the run started in the village with the title card, not in the room the URL asked for.
- The river door in seal-stone was sealed; with the stag spared and the forest seal broken it unsealed, and both waystones lit.
- The heir walked through the door into willow-gate, built with the river kit.
- A timely swing in reed-shallows sent a perched caster's bolt back.
- No page errors.

![willow-gate in the release build](pr-media/289/release-build-willow-gate.png)

## The smoke test

`npx playwright test e2e/smoke.spec -g "M3a river"` (about 4 s each, stepped by
hand, no renderer):

| Kingdom | What it plays | What it checks |
|---|---|---|
| Pays | Stag brought low and spared, the forest seal broken at the real stone, the waystone to the village and back, on foot through the unsealed door to willow-gate, a perched caster's bolt deflected in reed-shallows, 45 coins picked up, the toll paid at the post, on foot over the deck, the river seal broken | River door sealed before and open after; both waystones lit in generation 1; the river kit loaded before the heir reached the river; the returned bolt hits its caster; the pouch is 15 after the toll (loot/ answers `pouch:spend`); the seal records `paid`; the where-next caption points at the castle gate |
| Spares | Generation 1 brings the troll low and steps off the deck. Generation 2 reads the note and walks over the mended bridge. Generation 3 walks up to the troll | `ruined-bridge` is `mended` in generation 2 with no gap or weak plank left; the note says "I spared the troll, and it mended its bridge."; the walk past records `passed` with no gift; generation 3 gets `bridge-iron` once, with `source: 'gift'` |
| Slays | Generation 1 brings it low and strikes again. Generation 2 goes to the bridge, then the toll house, the old ford and the seal | The ford door is shut while the bridge stands; `ruined-bridge` is `fallen` in generation 2, with no troll and its north door shut; the ford door is open and walks through to old-ford and on to river-seal; the seal breaks for a heir who never met the troll, recorded as `passed` |

No page errors in any of the three.

**What the smoke tests jump.** They check that the systems agree with each
other, not that a heir can walk the whole way. Three things are shortcuts:

- **Travel between rooms** is `enterRoom`, except where a door is the point: seal-stone to willow-gate, the bridge's north door, the toll house's ford door and the old ford's north door are walked through. Nothing walks the river from willow-gate to the bridge; the per-room specs (`river-a`, `river-b`, `river-c`) and the hits measurement below cover the rooms themselves.
- **The deflected bolt** comes from a perched caster placed with `spawnPerched` after `clearEnemies`, as in `deflect.spec.ts`, not from reed-shallows' own casters.
- **The stag and the troll are brought low with emitted 100-damage blows** in their openings while the heir is held in place and healed, as the guardian specs do. The fights themselves are covered by `troll.spec.ts`, `guardian.spec.ts` and the sims in `guardian/fight.test.ts`. The spare (a step off the deck), the slaying swing's rule, the toll (a real interact, paid by loot/) and both seals (a real interact at the real stone) are not shortcuts.

## Seam bugs

None found by the smoke test or the measurements. The ones the wave reviews
turned up are in [#332](https://github.com/adamsilverstein/a-new-adventure/pull/332).

## Bundle size

Release build (`npm run build`), gzip sizes as Vite reports them, counted the
way [M2-INTEGRATION.md](M2-INTEGRATION.md) did: the JavaScript the page fetches
before anything runs, plus Rapier's wasm.

| Build | First-load JS | Wasm | First load total |
|---|---|---|---|
| M2 merged (#106, 208570e) | 309.9 KB | 1,187.6 KB | 1.50 MB |
| `main` before M3a wave 1 (e20e99f) | 331.8 KB | 1,187.6 KB | 1.52 MB |
| `main` after #299 (177ba20) | 345.6 KB | 1,187.6 KB | 1.53 MB |
| `main` after #317, the river kit in rooms (16ec180) | 359.0 KB | 1,187.6 KB | 1.55 MB |
| `main`, waves 1 to 3 (0cc6913), before | 375.8 KB | 1,187.6 KB | 1,563.4 KB |
| This branch, after | 374.0 KB | 1,187.6 KB | 1,561.6 KB (1.56 MB) |
| `main` with the QA fixes, check kit, items sheet and audio merged (e319205) | 381.3 KB | 1,187.6 KB | 1,568.9 KB (1.57 MB) |
| `main` after #355 (cfe3809) | 381.4 KB | 1,187.6 KB | **1,569.0 KB (1.57 MB)** |

**The 1.50 MB target is not met.** The first load is 69 KB over, and it was
already 20 KB over before the river started (the set pieces, map and QA fixes
between M2 and M3a). At e319205 the entry chunk is 227.47 KB (7.3 KB more than
this branch's 220.20 KB, from the eight PRs that changed `src/` between this
branch and e319205, all merged on 2026-11-16: #332, #337, #338, #344, #350,
#352, #306 and #312), and 227.58 KB
at cfe3809 after #355; `three` is unchanged at 153.81 KB.

**Accepted for M3a.** Adam accepted the first-load overage for M3a on
2026-11-16. The 1.50 MB target stays, and the size is revisited at M3b.

What changed here: with two lazy chunks sharing parts of three.js with the
entry, the bundler was preloading three pieces (`three.core` 68.96 KB, `parts`
2.77 KB, `BufferGeometryUtils` 1.60 KB) beside the 302.46 KB entry. Naming one
`three` chunk gives two files, `index` 220.20 KB and `three` 153.81 KB, 1.8 KB
less in all and one request fewer. That is all a chunking change can win: the
split only decides which file a byte is in.

Where the 374 KB goes (estimated from each module's share of the chunk):

| Part | gzip |
|---|---|
| three.js | about 150 KB |
| Rapier's JS | about 33 KB |
| The game's own code | about 190 KB |

The game's own code, largest first: world/ 22, settings/ (with the map and
family tree) 15, guardian/ 19 (the troll 5 of it), enemies/ 12, telemetry/ 11,
hud/ 11, the river room data 10, the shared kit 9, generation/ 9, story lines 8,
audio/ 8, loot/ 7, the forest room data 7.

What already loads after the title card, once a run starts, and so stays out of
the first load (`e2e/first-load.spec.ts` now checks this on every run):

| Chunk | gzip | At e319205 |
|---|---|---|
| River kit (`river`) | 9.34 KB | 9.35 KB |
| Set-piece look (`look`) | 4.75 KB | 4.82 KB |
| Music (`music`) | 3.62 KB | 4.96 KB |
| The troll's kit body (`troll-kit-body`) | 1.21 KB | 1.21 KB |

So the second half of the line, "the river kit and river music load after the
title card", is met for the kit. The river music came in with #312 and, as
planned, sits in the `music` chunk, which is lazy: at e319205 it is 4.96 KB
and outside the first load.

Getting to 1.50 MB means moving about a third of the game's own code behind
the title card. Nothing on that list is a one-line change: the pause menu with
its map and family tree (15 KB) opens on a key press and would have to open
after a fetch, telemetry (11 KB) listens from the first event, and the river
room data (10 KB) is read by generation/, the map and telemetry at start. Also
tried: `wasm-opt -Oz` on Rapier's wasm saves about 9 KB gzip and takes minutes
per build. This is a decision for Adam, listed under open items.

## Performance

`PERF=1 npx playwright test e2e/perf.spec --workers=1`: headless Chromium on
the GPU (ANGLE Metal, Apple M5), 1280x720, frame intervals over 8 s per room
(15 s for the fight), enemies live and chasing, damage off. Machine load
average about 17.

| Where | FPS | Median frame | p95 frame | Worst frame | Frames over 20 ms | Draw calls | Triangles |
|---|---|---|---|---|---|---|---|
| drowned-orchard (the busiest room, #317) | 60.0 | 16.7 ms | 16.7 ms | 16.8 ms | 0 of 480 | 160 | 41.0k |
| reed-shallows | 60.0 | 16.7 ms | 16.7 ms | 16.8 ms | 0 of 480 | 136 | 39.0k |
| old-ford | 59.1 | 16.7 ms | 16.7 ms | 133.3 ms | 1 of 473 | 98 | 38.6k |
| The troll fight (2 slams, 2 stuck clubs) | 59.8 | 16.7 ms | 16.8 ms | 66.7 ms | 1 of 897 | 70 | 45.6k |

60 fps on this machine, with one long frame in old-ford and one in the fight
(a plank breaking or the first slam's effects; not chased further). Triangle
counts are both passes, camera and shadow, as `renderer.info` gives them (see
M2's note on QA P9).

**This is an M5, not the M1 test machine.** The definition of done's 60 fps
line is still open until it is measured there.

## Input latency

`npm run latency`, 25 presses per verb, headless on the GPU, one worker, in the
village as in M2. Load average about 11, so not a quiet machine.

| Verb | Median | p95 | Max | After the handler, median |
|---|---|---|---|---|
| Move | 7.4 ms | 17.1 ms | 29.8 ms | 7.2 ms |
| Dash | 10.8 ms | 14.4 ms | 17.4 ms | 10.7 ms |
| Attack | 9.2 ms | 16.4 ms | 17.6 ms | 8.8 ms |

In line with M2's GPU numbers (7 to 9 ms medians). **Still open:** the
definition of done asks for a re-measure on a quiet machine, and the M1 test
machine has never been measured.

## Hits per river room (#34 F3)

Target: 0.8 to 2 hits per river room on a first visit (the forest's is 0.5 to
1.5); the river is meant to be the harder region (D19).

Nobody has played the merged river yet, so these come from a scripted heir,
not from people. `RIVER_HITS=forest npx playwright test e2e/river-hits.spec --workers=4`
plays every river and forest room but the two guardian rooms in the real game,
stepped by hand so machine load changes nothing, eight times each per column.
The hit counts are telemetry's own (`rooms[].hitsTaken`, the number
`river.hitsPerRoom` and the `river-hits-first-visit` target are built from);
the script's own count agreed with it in all 896 visits.

**What the heir does.** It comes in by the door a first-time heir would, goes
round the room's pots, crates and barrels nearest first and smashes each, then
leaves by the door that leads on to the guardian. It fights every enemy on the
ground that comes within 9 m, and it never dodges. Two heirs bracket a first
visit:

| | New heir | Steady heir |
|---|---|---|
| On walking in | Stands and looks for 1 to 2 s | 0 to 0.4 s |
| Reaction to an enemy in reach | 0.45 to 0.75 s | 0.2 to 0.3 s |
| Swings | Every 0.4 s | Every 0.25 s |
| After a hit | No input for 0.5 s | Carries on |
| Walking pace | 60% stick | Full |
| Bolts | Ignores them | Swings at each, timed to within 150 ms either way |

**Assist** is the pause menu's two sliders. Off: game speed 100%, damage taken
100%. On: game speed 75%, damage taken 50%. The heir's times above are real
time, so with the game slowed it reacts and swings sooner in game time.

Each cell is mean hits, with mean hearts lost in brackets. The heir starts each
room on three full hearts; "died" is how many of the eight visits ended there.

River

| Room | New heir, Assist off | New heir, Assist on | Steady heir, Assist off | Steady heir, Assist on | Seconds in room (new, steady) |
|---|---|---|---|---|---|
| willow-gate | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 19, 11 |
| reed-shallows | 0.88 (0.88), 1 of 8 died | 0.88 (0.44) | 0.00 (0.00) | 0.00 (0.00) | 16, 10 |
| mill-race | 0.12 (0.12) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 23, 15 |
| ferry-landing | 1.00 (1.00) | 1.00 (0.50) | 0.00 (0.00) | 0.00 (0.00) | 20, 11 |
| drowned-orchard | 1.62 (0.41) | 1.83 (0.23), 2 stuck | 0.38 (0.09) | 0.38 (0.05) | 22, 14 |
| toll-house | 0.25 (0.25) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 24, 16 |
| stepping-stones | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 13, 8 |
| heron-island | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 18, 13 |
| fishers-hut (no enemies) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 21, 13 |
| weir | 0.12 (0.12) | 1.00 (0.50) | 0.00 (0.00) | 0.00 (0.00) | 10, 6 |
| otter-holt | 2.00 (2.00) | 1.00 (0.50) | 0.00 (0.00) | 0.00 (0.00) | 19, 14 |
| bridge-foot (no enemies) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 15, 9 |
| old-ford | 1.00 (1.00) | 2.00 (1.00) | 0.00 (0.00) | 0.00 (0.00) | 20, 12 |
| river-seal (no enemies) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 10, 5 |
| **Mean over rooms** | **0.50**, 1 of 112 died | **0.55**, 0 of 110 died | **0.03**, 0 of 112 died | **0.03**, 0 of 112 died | |

Forest, the same heirs, for comparison

| Room | New heir, Assist off | New heir, Assist on | Steady heir, Assist off | Steady heir, Assist on | Seconds in room (new, steady) |
|---|---|---|---|---|---|
| forest-edge | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 27, 18 |
| bramble-path | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 14, 9 |
| ember-hollow | 1.00 (1.00) | 1.00 (0.50) | 0.00 (0.00) | 0.00 (0.00) | 30, 21 |
| mossy-bridge | 3.00 (3.00), 8 of 8 died | 1.75 (0.88) | 0.38 (0.38) | 0.25 (0.12) | 14, 17 |
| woodcutter-camp | 0.25 (0.25) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 37, 24 |
| fallen-oak | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 29, 20 |
| swarm-hive | 1.50 (0.38) | 1.00 (0.12), 3 stuck | 0.88 (0.22) | 1.00 (0.12), 2 stuck | 43, 29 |
| mushroom-ring | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 20, 13 |
| hunter-blind | 3.00 (3.00), 8 of 8 died | 5.75 (2.88), 7 of 8 died | 1.62 (1.62), 2 of 8 died | 0.75 (0.38) | 11, 20 |
| sunken-path | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 20, 12 |
| old-shrine | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 16, 11 |
| thorn-maze | 0.88 (0.88) | 0.50 (0.25) | 1.38 (1.38), 1 of 8 died | 0.25 (0.12) | 33, 21 |
| stag-approach | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 19, 11 |
| seal-stone (no enemies) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 0.00 (0.00) | 3, 1 |
| **Mean over rooms** | **0.69**, 16 of 112 died | **0.71**, 7 of 109 died | **0.30**, 3 of 112 died | **0.16**, 0 of 110 died | |

"Stuck" is a visit where the script stopped making progress, all in the two
swarm rooms; those visits are left out of that cell's mean.

**Measured with the home-exit calm on.** The script entered every room
straight from the village, so every room got the calm from #213 (enemies wait
3 s unless the heir comes within 4 m). It now walks in from the room behind
its entry door. Re-measured that way, the new heir with Assist off takes 0.48
hits a room in the river (3 stuck drowned-orchard visits left out) and 0.57 in
the forest, where deaths go from 16 to 11 of 112; the steady heir takes 0.05
and 0.15. Entering by another room also changes what each seed plays out, so
these differences are mostly noise, within the plus or minus a hit per cell
noted below, not the size of the calm. The reading here holds
([#341](https://github.com/adamsilverstein/a-new-adventure/issues/341), data
in `docs/pr-media/341/`).

**How to read it.**

- **Against the target, the river reads low.** A new heir takes 0.50 hits a room with Assist off (0.64 over the eleven rooms that have enemies), under the 0.8 to 2 target; a steady one takes almost none. Six rooms sit inside or near the target for the new heir: reed-shallows, ferry-landing, drowned-orchard, otter-holt, old-ford and, with Assist on, weir.
- **Against the forest, the river is not the harder region for these heirs.** The same new heir takes 0.69 a room in the forest and dies in 16 of 112 visits there (hunter-blind and mossy-bridge, the two forest caster rooms), against 1 of 112 in the river.
- **Two patterns make the river gentle for a script.** A room with only rushers never lands a hit on a heir who turns and swings within three quarters of a second (willow-gate, mill-race, toll-house, heron-island; the forest's rusher rooms read 0 too). And a perched caster's bolts rarely find a heir who keeps walking: in weir, stepping-stones and old-ford the heir is across in 10 to 20 s and faces zero to five bolts.
- **Assist changes hearts, not hits.** With Assist on the hits are about the same (0.55 against 0.50), the hearts lost about half, and the one river death goes away. In the forest it takes the new heir's deaths from 16 to 7.
- **Treat a single cell as plus or minus a hit.** While the script was being written, small changes to how it walks moved reed-shallows between 0.5 and 2.0 and old-ford between 1.0 and 2.25. The means over rooms moved much less (0.50 to 0.67).

**Nothing was tuned.** The brief says to tune only where a room is clearly off
target. No river room is clearly too hard on this evidence, and the rooms that
read too easy read the same way in the forest, which shipped and was
playtested, so the low numbers say as much about a script that never
hesitates as about the rooms. The stranger playtest's telemetry is the real
measure: `river.hitsPerRoom` and the `river-hits-first-visit` target in the F8
export. If it agrees with the script, the places to add pressure are the
rusher-only rooms (willow-gate, mill-race, toll-house, heron-island) and weir.

The troll's own targets (kneels in 25 to 45 s for a heir who never dodges,
after two or more slams and a stuck club, on at least half their hearts) are
simulated and asserted in `src/systems/guardian/fight.test.ts`, bare, with the
gauntlets, and with the blade and gauntlets. They pass.

## Definition of done

| Line | Status |
|---|---|
| Playable from the itch.io link: village, 15 forest rooms, 15 river rooms, two seals, the troll in all four memories | **Met once this merges.** The release build opens the river from this branch on; the push to `main` deploys it |
| Playwright smoke test: forest seal, waystone, a deflected bolt, pay in one kingdom, spare in a second (the bridge mends, the gift two generations later), slay in a third (the bridge falls, the ford opens), the river seal | **Met.** `e2e/smoke.spec.ts`, three "M3a river" tests |
| First load no bigger than M2's 1.50 MB gzip | **Not met, accepted for M3a** (Adam, 2026-11-16; revisit at M3b). 1.57 MB (1,569.0 KB at cfe3809), 69 KB over |
| The river kit and river music load after the title card | **Met** for the kit (and the troll's body and the set-piece look), checked by `e2e/first-load.spec.ts`, and at e319205 for the river music too, which #312 put in the lazy `music` chunk |
| 60 fps on the M1 test machine in the busiest river room and during the troll fight | **Unmeasured on the M1.** 60 fps on an M5, headless on the GPU, in both |
| Input latency re-measured on a quiet machine | **Unmeasured on a quiet machine.** 7 to 11 ms medians on a loaded M5 |
| Every content batch reviewed, with its minutes in the director log | **Not met.** [director-log.md](director-log.md) has no rows; the seven sheets in [docs/review](review/README.md) (A1, A2, B1, B2, C, troll, witnesses) have empty Minutes lines |
| The river items reviewed (part of "every content batch") | **Not met.** The river items ([#294](https://github.com/adamsilverstein/a-new-adventure/pull/294), [#320](https://github.com/adamsilverstein/a-new-adventure/pull/320)) have no review sheet in `docs/review`, so there is nothing yet for Adam to put minutes on |
| Telemetry exports the M3a counters | **Met** ([#327](https://github.com/adamsilverstein/a-new-adventure/pull/327)); the hits measurement above reads them from the live export |

## Full suites

On 2cb4026, this machine under load (load average 18 to 55, two teammates and
other sessions running):

- `npm run typecheck` and `npm run lint`: clean.
- `npm test`: 2,009 tests in 114 files. All pass with a long timeout (`--testTimeout=120000`) except one walk-grid test with its own 20 s limit (`forest/set-b.test.ts`), which passes when the machine is quieter. At the default 5 s, the walk-grid tests (`river/set-b`, `river/states-b2`, `enemies/obstacles`, `tests/lint`) time out under this load; #332 raises the river ones.
- `npm run e2e -- --workers=4`: 273 passed, 43 skipped, none failed, in one run of all 56 specs. The skipped ones are the opt-in media and measurement specs (`PR_MEDIA`, `CAPTURE`, `LATENCY`, `RIVER_HITS`, `PERF`). An earlier run in three parts had eight timeouts in `aim.spec` and `art.spec` while the load average was above 40; both specs passed when run again.

### Load-sensitive tests

These fail only on their time limits when the machine is busy, and pass when
rerun alone or with two workers. Rerun one alone before chasing it.

| Where | Tests | Seen at |
|---|---|---|
| Unit, 5 s default | The walk-grid tests: `world/rooms/river/set-b.test.ts`, `river/states-b2.test.ts`, `enemies/obstacles.test.ts` ("reaches every heir it could walk to"), `tests/lint.test.ts` ("lets a system import src/art") | Load average 18 to 24 |
| Unit, its own 20 s | `world/rooms/forest/set-b.test.ts` "links every door in every state" | Load average 18 to 24 |
| e2e, 60 s | `aim.spec` (all three) and `art.spec` (the first five), the first tests to boot a renderer in a run | Load average above 40, this branch |
| e2e, 60 s | `forest-b.spec:66`, `forest.spec:33`, `loot.spec:93`, `magic.spec:29` and `:56`, `setpiece.spec:106` and `:117` | Load average about 37, the lead's run on `main` 0cc6913 (262 passed, 25 skipped, 7 failed; all seven pass alone) |

## Open items for Adam

Decisions:

- **The first-load budget.** Decided 2026-11-16: Adam accepted the overage for M3a (1.57 MB against 1.50 MB). The 1.50 MB target stays and is revisited at M3b.
- **River difficulty.** The script reads the river as gentler than the forest. Wait for the playtest's telemetry, or add pressure now to the rusher-only rooms and weir?
- **Sound.** #306 and #312 merged on 2026-11-16 without a prior listen: the river has its own ambience and music layer, and the troll its own cues. The M3a check (#291) is Adam's first listen.
- **`RIVER_OPEN`.** Left as a one-line switch in case the live build needs the river shut. It can go once M3a has been out a while.

Needs Adam's hands:

- **60 fps and input latency on the M1 test machine**, in drowned-orchard and the troll fight: `PERF=1 npx playwright test e2e/perf.spec --workers=1` and `npm run latency`, on a quiet machine.
- **Content reviews.** Seven sheets, none with minutes yet. The river items (#294, #320) have no sheet.
- **Play it from the itch link** after the deploy: the smoke test runs the build with the test flags on, and nothing here has played the published page.

Wording and design calls carried over from the wave reviews:

- #326: "bridge troll" or "Old Tollan" in the family tree; the river's turn shows on the previous heir's card.
- #328: the deflect hint shows at the first perched caster of up to three runs, not strictly once; the guardian bar is narrower at 200% text.
- #329: the caption after the river seal ("The castle gate stands ahead, still shut.") is a guess at the wording; the troll's tint could be more orange; the portcullis is a plain wall block.
- #321: `story.troll.again` ("keeps turning round") also plays for a family whose last heir fought the troll and died.
- #330: mill-race `cleared` keeps its two rushers and ferry-landing `cleared` keeps the path rusher, so the witnesses are home with enemies in the room; weir loses its west post in every flood.
- #316: the mended bridge's chest sits on the deck, behind a wary troll's toll (no south-bank spot passed the prize tests).
- #327: "saw the tell" is still within 6 m of the door icon, which may undercount in the larger river rooms.
- #328 review: guardian/ could emit a real fight-start event, and the toll interactable could carry its cost (hud/ reads "Pay 30" from the label).
- CI runs only with the `run-ci` label, so the full e2e suite above is a local run.

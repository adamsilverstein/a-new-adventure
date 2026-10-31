# M1 integration report

The `integration` branch is `scaffold` plus every M1 feature branch merged
with real merge commits, plus the cross-system smoke test, the latency
measurement and the deploy workflow. It answers one question: do the parts
work together as the prototype in
[13-prototype-brief.md](../planning/game-design/13-prototype-brief.md)?

Short answer: yes. One kingdom plays end to end from the first pot to the
second heir recovering the first heir's relic in a changed room, with no
page errors. One seam bug turned up (the inherited note shown twice); generation/
fixed it and the fix is merged here.

## What was merged

| Order | PR | Branch | Conflicts |
|---|---|---|---|
| 0 | [#35](https://github.com/adamsilverstein/a-new-adventure/pull/35) Scaffold | `scaffold` (base) | - |
| 1 | [#38](https://github.com/adamsilverstein/a-new-adventure/pull/38) World greybox | `world-greybox` | none |
| 2 | [#39](https://github.com/adamsilverstein/a-new-adventure/pull/39) Heir controller and camera | `player-heir` | none |
| 3 | [#36](https://github.com/adamsilverstein/a-new-adventure/pull/36) Combat and enemies | `combat-enemies` | none |
| 4 | [#42](https://github.com/adamsilverstein/a-new-adventure/pull/42) Loot | `loot` | none |
| 5 | [#40](https://github.com/adamsilverstein/a-new-adventure/pull/40) Generation | `generation` | none |
| 6 | [#37](https://github.com/adamsilverstein/a-new-adventure/pull/37) Juice | `juice` | none |
| 7 | [#41](https://github.com/adamsilverstein/a-new-adventure/pull/41) Art-pipeline spike | `art-spike` | none |
| 8 | [#43](https://github.com/adamsilverstein/a-new-adventure/pull/43) HUD and settings | `hud` | none |
| 9 | [#45](https://github.com/adamsilverstein/a-new-adventure/pull/45) Telemetry | `telemetry` | none |
| 10 | [#44](https://github.com/adamsilverstein/a-new-adventure/pull/44) Playtest kit | `playtest-kit` | none |

The folder-per-system layout paid off: no textual conflicts at all. The only
shared files touched by more than one branch (`src/core/events.ts`,
`package.json`) merged cleanly.

## What works end to end

Checked by `e2e/smoke.spec.ts` ("M1 loop" and "M1 persistence") on the merged
build, and by hand in the dev server:

- **Start a run.** The generation card names the heir; the HUD shows hearts,
  pouch, bank and generation.
- **Smash a pot** with a real key press: hit-stop, debris, coin spray, and the
  magnet pulls the coins into the pouch.
- **Inherited chest** grants the founder's gauntlets; player/ makes the
  finisher heavy at once, and the item is still there for the next heir and
  after a reload.
- **Walls block the heir** in the real village (the neighbour's house), and
  in the dash gap room walking in drops the heir back while a dash clears it.
- **Die** in the pot corridor carrying coins: the death veil says how much was
  left, a relic marks the spot, and a "Continue as <heir>" prompt offers the
  next heir in about 2 s (brief:
  under 10 s).
- **Run 2 starts only when the player chooses to.** generation/ holds
  `run:started` until `run:continue`; the smoke test checks nothing starts
  early, then presses E on hud/'s prompt, which names the new heir. Telemetry
  records whether and when Continue was pressed: the gate's run-2 signal.
- **Run 2 sees a changed kingdom.** 2-3 rooms change (the death room always
  among them), each village door to a changed room shows its tell, and walking
  in builds the new state (`roomState` is `collapsed`, not `base`).
- **Camera cutaway with door tells present.** The heir stands behind every tell
  and its caption sprite for several real frames; no errors. Player #39 and
  world #38 each fixed this alone; it holds with both merged.
- **Relic recovered** by the next heir, coins back in the pouch, and the relic
  removed from the save. A relic dropped where the corridor floor later
  collapses can still be reached from the lip (radius 1.3 m vs a 2 m gap).
- **Telemetry exports**: F8 downloads `ana-telemetry` JSON with both runs,
  death room and `secondRunStarted`.

Screenshots from the play-through are in `~/Downloads/ana-m1-*.png`
(01 start through 12 pause menu); they are not committed.

## Seam bugs

| Bug | Found by | Owner | Status |
|---|---|---|---|
| Inherited note shown twice: generation/'s stopgap `#inherited-note` and hud/'s `.hud-note` both render it (screenshot `ana-m1-04-inherited-chest.png`). The stopgap also lingers over the death veil and the next generation card. | smoke test "M1 loop", note count is 2 | generation (#40) | Fixed in `generation` (dd1e8d1, "Hand the inherited note over to hud's card"), re-merged; smoke test passes |
| Generation card could vanish unseen: its timer counted raw frame time, so slow boot frames ate the 2 s card | CI flake in hud.spec | hud (#43) | Fixed in 04093cd (card counts at most 0.1 s per frame), re-merged |
| With the Continue prompt, `?skipIntro=1` makes hud continue on the next frame, so e2e waiting to see generation's pending continue raced | smoke and generation specs timed out | generation (#40), integration | Helpers accept either a pending prompt or hud's auto-continue (f363f94 and the smoke test); the M1 loop boots without skipIntro and uses the real prompt |
| Specs that assumed run 2 auto-starts | combat, loot, telemetry specs after the Continue change | loot (98df891), telemetry (0936161); combat fixed on integration (combat teammate shut down) | Fixed, re-merged |
| QA H2/H3: door tells clipped or off screen at spawn; walking into a gap snapped back about 8 times a second with full shake; the dash only cleared the gap from close in | QA play-through | world (#38) | Fixed in db9c4c8, 384d64c, 4198bd9 (fall once, narrower gaps, tells readable from the first screen), re-merged |
| QA H1/P6: no interact prompt, card skip | QA | hud (#43) | Fixed in 257ef90, cc64820, re-merged |
| QA P7: favicon 404, the only console error | QA | scaffold (#35) | Fixed in 6ecd608 (SVG favicon), re-merged |
| Combat death e2e assumed run 2 auto-starts | integration | combat (#36) | Pushed 3dc5c3c to `combat-enemies`; passes with and without the prompt |
| Slow-runner timeouts: loot spray test, hud remap test, player's real-time latency test, the M1 loop | CI | loot (5b3fa4b), hud (d69203c), player (2fb520f, skipped on CI), integration (150 s budget; CI job limit 15 to 25 min) | Fixed |

Not bugs, but worth knowing:

- Entering the pot corridor puts the heir 1.5 m inside the west door. A relic
  dropped right by that door is recovered the instant the next heir walks in,
  before they see it. Fine for M1; a minimum distance from door spawns would
  make the moment readable.
- On this seed two rooms changed (pot corridor collapsed, well yard flooded).
  The market street "opened wall" variant needs a third change to show up.

## Input latency

`npm run latency` (`e2e/latency.spec.ts`): 25 real key presses per verb, from
the keydown event's timestamp to the end of the first `renderer.render()` that
shows the response (heir moved, or swing started). Headless Chromium, one
worker, machine load average about 10-15 from other agents.

| Verb | Median | p95 | Max | Game-side median (handler to rendered) |
|---|---|---|---|---|
| Move (D) | 30.8 ms | 39.5 ms | 120.7 ms | 0.6 ms |
| Dash (Space) | 31.4 ms | 38.5 ms | 50.6 ms | 0.8 ms |
| Attack (J) | 32.5 ms | 43.8 ms | 93.0 ms | 0.7 ms |

All under the 50 ms target at median and p95. Almost all of it is browser
input delivery: Chromium dispatches keydown at the start of the next frame,
and the game then simulates and renders the response in the same frame (under
1 ms). Display scan-out (one more frame on a 60 Hz screen) isn't measurable
from the page. The single slow outliers line up with load spikes from other
processes.

## Gaps against the brief's "what's in"

| Area | Status |
|---|---|
| Stack, deploy | Build is green. `deploy.yml` uploads the release build on every push; itch.io deploy waits on #17 (page, `BUTLER_API_KEY`, `ITCH_TARGET`). See [DEPLOY.md](DEPLOY.md). No public link yet, which the definition of done needs. |
| Camera | Done (follow, room clamp, cutaway). |
| Input | Keyboard, mouse and gamepad, remappable in the pause menu. Gamepad confirmed on a real controller. |
| Space | Village plus 8 rooms. |
| Verbs | Done. |
| Juice | Done. Sound is placeholder synth, as planned. |
| Enemies | Rusher and caster. |
| Loot | Done, including bank and relics. |
| Death | Done, about 2 s to the Continue prompt for the next heir. |
| Generation | Done. |
| Onboarding | Pots, pot corridor with a weak rusher, dash gap, cracked wall with a hidden chest. Wordless. |
| HUD | Done. |
| Accessibility | Remapping, colour-safe tells, text scale, damage and game speed sliders, shake and rumble. |
| Telemetry | Done, exports from the release build (F8). |
| Art spike | A separate page (`art-spike/`), deliberately not in the game. |

Outside the build: the three stranger sessions and the gate decision.

## Recommended merge order

Merge the stack in this order; each PR's base is `scaffold`, so once #35 is
in, retarget the next one to `main` before merging it.

**#40 and #43 go together, #43 straight after #40.** generation (#40) holds
run 2 until `run:continue`, and only hud's prompt (#43) sends it. Main with
#40 and without #43 soft-locks after the first death. The `run:continue` line
in `src/core/events.ts` is identical in #40, #43 and #45, so they merge
cleanly in any order after that.

```sh
# Merge #35 (scaffold) first, then for each PR in order: retarget, merge.
gh pr edit 38 --base main               # world
gh pr edit 39 --base main               # player
gh pr edit 36 --base main               # combat and enemies
gh pr edit 42 --base main               # loot
gh pr edit 37 --base main               # juice
gh pr edit 40 --base main               # generation - then immediately:
gh pr edit 43 --base main               # hud (the Continue prompt #40 needs)
gh pr edit 45 --base main               # telemetry
gh pr edit 44 --base main               # playtest kit
gh pr edit 41 --base main               # art spike (independent of the game)
```

If the repo deletes head branches on merge, GitHub retargets the open PRs to
`main` by itself when `scaffold` goes; the `gh pr edit` lines are then no-ops.

Every fix found here that belongs to a system lives on that system's branch
too (for example the combat death e2e continue step on #36, and the favicon
and CI time limit on #35), so the stack works without this PR. After the
stack, merge the integration PR: by then it only carries the smoke test,
latency measurement, deploy workflow and this report.

Or merge the integration PR alone instead of the stack: it contains every
branch above as real merge commits, so history keeps each system's commits.

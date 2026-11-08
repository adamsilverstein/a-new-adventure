# Working plan (v1.3, M2 gate AI proxy go, 2026-11-02)

The interview is finished: 152 questions answered and 27 decisions made, with 20 more since at the M2 and M3 briefs, the art reviews, the AI disclosure note, the M2 gate and the first audio listening pass (48 in all, D1-D48). The full plan is in documents 00-13. This page is the short version.

## Pitch (D26)
"An action roguelite where every death passes the sword to your heir, and the kingdom remembers everything your family did."

## Pillars (D6)
1. The kingdom remembers. 2. Every corner hides treasure (least certain). 3. Magic is found or earned, never bought.

## Player
A roguelite regular who owns Hades. Sittings of 3-4 chained 10-15 minute runs. Not for theorycrafters. ([00](00-overview.md))

## Loop ([01](01-core-loop.md))
Explore is the one verb; dash-smash is the toy. Rooms (30-90 s) sit inside runs (10-15 min), which sit inside generations. The repeated choice is push on or bank it. There are no build choices: growth is automatic, and found magic items stack across generations with diminishing returns.

## Challenge ([02](02-challenge-and-progression.md))
Death is cheap: unbanked loot stays where you fell as a relic. Seal guardians remember your family and can be fought or passed peacefully. Onboarding is wordless.

## Scope ([03](03-macro-structure.md))
Medium tier: village + forest + river and bridge + castle dungeon + sealed chamber, about 70 rooms and 210 room-states, 8-12 hours. Cut order: castle, runtime AI, new dynasty. The plan fits the 150-300 director hours only if agent leverage holds.

## Story ([04](04-narrative-and-world.md))
Warm storybook fantasy; the family line is the protagonist; the spine is the founder's oath. Told mostly by places changing, through salience storylets. About 1,500 text lines, no voice. One ending.

## Feel and art ([05](05-feel-art-audio.md))
Snappy, bouncy, crunchy, with a full juice stack. Fixed three-quarter camera, gamepad first. Medium-poly 3D from modular kits and a shared rig. The heirloom chime is the signature sound. The full accessibility baseline is in from the prototype.

## Production ([07](07-production-plan.md))
Solo director at about 6 h/week leading agent teams. Three.js + TypeScript + Vite + Rapier. GitHub Actions deploys to itch.io, and Playwright lets agents verify their work. Undated milestones: M1 prototype, M2 village + forest slice, M3 the full game, then a free web launch and a Steam port when it feels ready.

## M1 result (D27)
The prototype shipped to itch.io on 2026-10-29. The designer scored the gate alone, without stranger sessions: **go to M2**.
- **Half A (dash-smash):** passes. The basic mechanics feel good and are a solid foundation.
- **Half B (run 2 to see what changed):** not tested. The M2 stranger playtest ([#34](https://github.com/adamsilverstein/a-new-adventure/issues/34)) has to prove it.
- **Biggest gaps for M2:** art, audio, level design, magic and progression.

## M2 result
The village + forest slice ([14](14-m2-brief.md)) is built and merged ([#106](https://github.com/adamsilverstein/a-new-adventure/pull/106)): 15 forest rooms with three states each, the Ember charm, the swarm, the Old Stag, the grandfather's chest, family tree and map, art and audio passes. Fresh-eyes QA said it was ready for strangers. The hook has had an AI proxy test only (D45, below).

## M2 gate result (D45)
No human testers were available, so three AI players played a release build of main (fc7ac3d) blind in headless browsers, each as a stranger persona ([gate.md](../../docs/playtest/sessions/gate.md)). **AI proxy go:** proceed with M3 planning, fix the playtest findings first, and run a human stranger test when testers are available.
- **Half A (dash-smash):** 2 of 3. Two smashed pots off the path; the third only smashed what was in the way.
- **Half B (run 2 to see what changed, across runs 2 and 3):** 2 of 3. All three went into a changed room after its tell in run 2; in run 3 one did again, one avoided it, and one died 12 s in, scored like stopping before run 3. Counted as a no, B would be 1 of 3, a pivot.
- **Designer run (doesn't count):** Adam played the M2 build and found it "pretty fun", with lots to improve, and the room exits hard to find, especially south. That led to the exit markers in [#192](https://github.com/adamsilverstein/a-new-adventure/issues/192) and [#196](https://github.com/adamsilverstein/a-new-adventure/pull/196).
- **Forest (C):** barely reached. One player spared the Old Stag in its fourth generation; nobody found Ember.
- **Caveat:** AI players aren't strangers under D24. The run finds bugs and readability problems but can't prove fun, so O8 and O11 stay open.
- **Top findings:** exits that don't read as exits or don't fire, mouse aim and the controls never taught, attack on the death card skipping the generation card, stray tell labels, blocked exits with no feedback, and harsh early runs (median 1-3 min against a 10-15 min target, O12).

## Next: fix the findings, then M3a ([15](15-m3-brief.md), D34, D45)
1. **The #34 follow-up issues:** fix the merged findings from the AI playtest before M3a build work starts. A human stranger test of the slice runs when testers are available.
2. **M3a, the river and ruined bridge:** 15 rooms with three states each, the bridge troll (pay, fight, spare or slay; the bridge answers the outcome), the caster's river role, seven items, a waystone from the village. Agents draft text and items against a style guide; Adam spot-checks each batch (about 9 hours in all). Ships to itch.io, then a short check.
3. **M3b, the castle** (first on the cut list), then **M3c, the sealed chamber**, each shipped and checked before the next.

Adam answered the brief's six questions with the recommended options (D35-D40): the waystone pair, a 30-coin troll toll, bounded river floods, a director-minutes log, the M3a check with one returning stranger, and about 25 items in all.

After the look-dev spike ([#171](https://github.com/adamsilverstein/a-new-adventure/pull/171)) and the chest review ([#162](https://github.com/adamsilverstein/a-new-adventure/pull/162)), Adam chose the Defender of the Crown painted look for set-piece moments only, with play staying 3D (D41), and the chest-scene fixes F1 and F2 before the playtest, with F3 after it (D42).

On the AI disclosure note ([#161](https://github.com/adamsilverstein/a-new-adventure/pull/161)), Adam chose to disclose the code-built art and audio along with the text, without claiming every line is reviewed (D43), and to keep the opt-in in-browser model off Steam, so the Steam launch discloses Pre-Generated only (D44). Adam then picked an in-game render of the grandfather's-chest scene, in the painted set-piece look, as the capsule source (D46; the design itself is still O10), and ruled out image and audio models from now on, so everything stays code-built (D47). After the first audio listening pack ([#219](https://github.com/adamsilverstein/a-new-adventure/issues/219)), Adam kept the storybook waltz but asked for natural mbira and marimba-like instruments in place of the synth tone, fight fills, a score that varies deeper into the world, and music that carries each scene's mood instead of ambient beds; the stems can be pre-rendered from code (D48). The louder music and the death sting he asked for had already landed in [#227](https://github.com/adamsilverstein/a-new-adventure/pull/227).

Throughput re-run with M2's history: under 2 director hours (Adam's estimate) against at most ~175 agent hours puts leverage at about 90x or more, close to the assumed 100x. M3 needs about 50 director hours, so the plan fits; director review, not agent time, is the bottleneck. The figures are estimates until the M3a review log exists.

## Top risks ([09](09-risks-and-assumptions.md))
1. Not fun enough (the designer's pre-mortem). The M2 AI proxy says the change system reads, but only humans can say it's fun (D45).
2. The AI 3D art pipeline.
3. Agent leverage below the assumed 100x. Estimated at about 90x for M1 + M2; not measured in the M2 playtest.
4. World-state sprawl.
5. The design rests mostly on accepted recommendations, so evidence is low until the prototype.

## Open items ([11](11-open-questions.md))
O1 leverage · O5 family resemblance in 3D · O6 visual comparable · O7 play Rogue Legacy · O8 stranger-test the hook · O9 boons after the prototype · O10 capsule · O11 prove it's super fun · O12 difficulty telemetry

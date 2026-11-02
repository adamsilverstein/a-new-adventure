# Working plan (v1.2, M2 built, M3 planned, 2026-10-30)

The interview is finished: 152 questions answered and 27 decisions made, with 17 more since at the M2 and M3 briefs, the art reviews and the AI disclosure note (44 in all, D1-D44). The full plan is in documents 00-13. This page is the short version.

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
The village + forest slice ([14](14-m2-brief.md)) is built and merged ([#106](https://github.com/adamsilverstein/a-new-adventure/pull/106)): 15 forest rooms with three states each, the Ember charm, the swarm, the Old Stag, the grandfather's chest, family tree and map, art and audio passes. Fresh-eyes QA says it is ready for strangers. The hook is still untested.

## Next: the M2 stranger playtest, then M3a ([15](15-m3-brief.md), D34)
1. **[#34](https://github.com/adamsilverstein/a-new-adventure/issues/34):** 3-5 fresh strangers play the slice. Its findings can reshape M3a.
2. **M3a, the river and ruined bridge:** 15 rooms with three states each, the bridge troll (pay, fight, spare or slay; the bridge answers the outcome), the caster's river role, seven items, a waystone from the village. Agents draft text and items against a style guide; Adam spot-checks each batch (about 9 hours in all). Ships to itch.io, then a short check.
3. **M3b, the castle** (first on the cut list), then **M3c, the sealed chamber**, each shipped and checked before the next.

Adam answered the brief's six questions with the recommended options (D35-D40): the waystone pair, a 30-coin troll toll, bounded river floods, a director-minutes log, the M3a check with one returning stranger, and about 25 items in all.

After the look-dev spike ([#171](https://github.com/adamsilverstein/a-new-adventure/pull/171)) and the chest review ([#162](https://github.com/adamsilverstein/a-new-adventure/pull/162)), Adam chose the Defender of the Crown painted look for set-piece moments only, with play staying 3D (D41), and the chest-scene fixes F1 and F2 before the playtest, with F3 after it (D42).

On the AI disclosure note ([#161](https://github.com/adamsilverstein/a-new-adventure/pull/161)), Adam chose to disclose the code-built art and audio along with the text, without claiming every line is reviewed (D43), and to keep the opt-in in-browser model off Steam, so the Steam launch discloses Pre-Generated only (D44).

Throughput re-run with M2's history: under 2 director hours (Adam's estimate) against at most ~175 agent hours puts leverage at about 90x or more, close to the assumed 100x. M3 needs about 50 director hours, so the plan fits; director review, not agent time, is the bottleneck. The figures are estimates until the M3a review log exists.

## Top risks ([09](09-risks-and-assumptions.md))
1. Not fun enough (the designer's pre-mortem).
2. The AI 3D art pipeline.
3. Agent leverage below the assumed 100x.
4. World-state sprawl.
5. The design rests mostly on accepted recommendations, so evidence is low until the prototype.

## Open items ([11](11-open-questions.md))
O1 leverage · O5 family resemblance in 3D · O6 visual comparable · O7 play Rogue Legacy · O8 stranger-test the hook · O9 boons after the prototype · O10 capsule · O11 prove it's super fun · O12 difficulty telemetry

# 13 Prototype brief

*The hand-off to the build agents. Decisions D17, D23, D24 and D25.*

## The question

**Is it fun?** Specifically:

1. Do players dash and smash for the fun of it, with no goal pushing them?
2. Does seeing the kingdom change after a death make them start a second run?

Everything in this build exists to answer those two questions. Anything that doesn't is left out.

## Timebox

1-2 days of agent build time for the toy plus one generation (Söderström's rule), plus a parallel art-pipeline spike. The whole M1 milestone, including playtests, fits in two weeks.

## Build: what's in

| Area | Contents |
|---|---|
| Stack | Three.js, TypeScript, Vite, Rapier; deployed to itch.io or GitHub Pages by GitHub Actions |
| Camera | Fixed three-quarter overhead camera that follows the heir; cutaway walls |
| Input | Gamepad first, keyboard and mouse fallback; remappable |
| Space | Greybox village (family house, a few streets) plus ~8 linked rooms |
| Verbs | Move, dash, attack, smash, interact (chests, doors) |
| Juice | Hit-stop, shake, debris, coin spray with magnet pickup, crunch and jingle placeholders, rumble, persistent scuff marks |
| Enemies | 2 types: melee rusher and ranged caster |
| Loot | Breakables, chests, a carried-loot pouch, a "bank" at the family house |
| Death | Under 10 s to the next heir; unbanked loot left as a relic where the heir fell |
| Generation | Next heir opens the inherited chest (an ancestor's item that works immediately, plus a note); **2-3 rooms visibly changed**, each with a readable tell at the door (collapsed floor, flooded room, opened wall) |
| Onboarding | Wordless: pots, then a pot corridor with a weak enemy, then a dash gap, then a cracked wall with a hidden chest |
| HUD | Hearts, loot pouch, generation number |
| Accessibility | Remapping, colour-safe tells, text scaling, damage and speed sliders (basic) |
| Telemetry | Per run: length, death spot, loot carried vs banked, rooms visited, whether run 2 started; logged locally and exportable |

## Build: what's out

Spells and magic items beyond the inherited one · guardians · storylets and NPC lines · runtime AI · real art · real audio · map screen · family tree · side caves · save across browser sessions (optional) · more than one generation change.

## Art-pipeline spike (parallel, P9-03)

Produce **one heir in medium-poly 3D with three age variants** (young, adult, old) on one shared rig, with walk, dash and attack retargeted. Judge them at the prototype's camera distance:
- Do the three variants read as one family, at three ages?
- How many director minutes did curation take?

## Who plays

1. The designer.
2. **Three roguelite players who don't know the designer**, recruited from r/roguelites or a Hades/Rogue Legacy Discord, sent an itch.io link.

Method: watch a screen share in silence. Don't explain anything. Only afterwards, ask:
- What did you think changed after you died?
- Why did you (or didn't you) start another run?
- What was the most fun thing you did?

## Result

| Outcome | Condition | Next |
|---|---|---|
| **Go** | 2 of 3 strangers dash-smash unprompted **and** start a second run to see what changed | Build the M2 slice (village + forest) |
| **Pivot** | Only one of the two happens | Fix the weak half (feel, or how visible the change is), then re-test with new strangers |
| **Stop** | Neither happens | Rethink the core before building more |

## Also measure

- **Agent leverage (O1):** director hours spent vs features shipped and tested. Re-run the throughput table in [03-macro-structure.md](03-macro-structure.md).
- **Decisions per run (P10-07):** does a run without build choices feel decision-free? If so, O9 (Hades-style boons) comes back.
- **Input latency:** under 50 ms from input to visible response.

## Definition of done

- Playable in a browser from a public link.
- Playwright smoke test: start a run, smash a pot, die, start run 2, and assert a changed room.
- Telemetry exports.
- Three stranger sessions recorded, with written notes.
- Gate outcome recorded in the interview database as a decision.

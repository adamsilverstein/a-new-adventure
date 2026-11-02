# 03 Macro structure and scope

## Macro chart (P5-02)

| # | Space | What is new | Introduced |
|---|---|---|---|
| 0 | **Home village** (hub, ~8 rooms) | Family house, the inherited chest, first changed place | Move, dash, attack, smash, interact; wordless onboarding |
| 1 | **Forest** (~15 rooms) | First magic item and spells (~10% in, P5-03); first seal | Melee rusher, swarm; dash gaps |
| 2 | **River and ruined bridge** (~15 rooms) | Generational terrain at its strongest; the troll guardian | Ranged caster; the spare-or-slay guardian |
| 3 | **Castle dungeon** (~15 rooms) | Keys and teleport networks | Tank; locks and shortcuts |
| 4 | **Sealed chamber** (~2 rooms) | The treasure; the family's real inheritance | Seal-break finale |

Plus optional **side caves** (3-5 rooms) that regenerate each generation for loot runs, the only procedural layouts (P5-13).

Every verb is available from the village; spells arrive with the first magic item in the forest (P5-03).

## Space (P5-08)

Discrete 30-90 second rooms linked by doors into a persistent overworld graph. Teleport spots shortcut between regions. Each room has about three authored generational states.

## Length (P5-01)

- Typical player: 8-12 hours to the treasure, about 40-60 runs.
- Completionist: about 20 hours, seeing every generational state.
- Down from the original 20-30 hour vision (P1-06) to fit the medium tier.

## Modes (P5-06, P5-07)

One main mode, the family campaign, plus **new dynasty** after the win. No daily, versus or endless modes.

## First playable slice (P5-04)

Polished village and forest across three generations, one seal, and the grandfather's-chest moment (the five-second clip). About 45 minutes of play. It contains the clip, so it can seed a Steam page if a port happens (RC-5c).

## Throughput check (P5-10)

| Item | Count |
|---|---|
| Rooms | ~70 (village 8, four regions of ~15, chamber 2) |
| Room-states | ~210 (3 per room) |
| Enemy types | 4 |
| Guardians | 4 |
| Magic items | ~25 (D40; was ~40) |
| Text lines | ~1,500 (D21) |

Director time: ~10 minutes per room-state for batch spot-checks gives ~35 hours. Add systems, feel, playtests and ~40% overhead and it comes to **~150-200 director hours** against **150-300 available** (6 h/week for 6-12 months). It fits **only if** the assumed ~100x agent leverage holds (D1, O1). Research calibration: solo developers usually take 3-7 years (finding 15); this plan deliberately bets against that (P10-10).

**Re-run this table after the prototype with measured leverage.** If the figure is well below 100x, drop to the small tier.

**Re-run after M2** in [15-m3-brief.md](15-m3-brief.md#throughput-check-re-run-with-m2-as-evidence-p5-10): the real total is about 55 rooms and 155 room-states (the 70 above assumed four regions of 15), the item target is now about 25 (D40), M3 needs about 50 director hours, and director review is the bottleneck. M2's director time was under 2 hours by Adam's estimate (not a log), which puts leverage at about 90x or more, so the estimate is still weak.

## Scope tier (D20)

**Medium** (6-18 months of real capacity). The macro implies medium and the designer wants medium. Fallback small game: the village + forest slice.

## Cut list, in order (P5-05)

1. Castle dungeon (three seals instead of four)
2. Runtime AI opt-in (D5); the game is complete without it
3. New-dynasty mode

## Won't have at launch (P5-11)

Multiplayer · base building or decorating · shops · stat points · skill trees · procedural layouts outside side caves.

Late ideas go into a GitHub issue labelled `later`, not into the plan.

## Showcase (P5-15)

For streamers: the grandfather's chest in the village, the troll at the ruined bridge, and a seal break. Each shows the kingdom remembering.

# 09 Risks and assumptions

## Pre-mortem (P10-01, P10-02)

The designer named one cause. The interviewer added the other candidates offered, which the designer didn't pick, as risks to watch.

| # | Cause | Named by | Early warning | Mitigation |
|---|---|---|---|---|
| 1 | **Not fun enough.** Combat never matches the Hades bar, and the world change doesn't pull a second run | Designer | Prototype strangers don't dash-smash unprompted or don't start run 2 | Gate D25; polish dash-smash first (P9-06) |
| 2 | Art pipeline stalls. Medium-poly AI 3D isn't consistent, and curation eats the 6 hours | Interviewer | Spike can't produce 3 consistent age variants | Spike in M1; fallback to lower poly (D22) |
| 3 | Agent leverage is far below 100x, so 4 regions never finish | Interviewer | M1 measured leverage | Re-run throughput; drop to the small tier (D20) |
| 4 | World-state sprawl. ~210 room-states, relics and deeds turn into an untestable tangle | Interviewer | Bugs in state transitions in the slice | Data-driven states; automated Playwright tests per transition |

## Assumption map

| Assumption | Type | Evidence today | Cheapest test |
|---|---|---|---|
| **Seeing the kingdom change pulls players into one more run (killer, P10-03)** | Desirability | None from strangers (O8, P10-04) | Two-day prototype with 3 strangers |
| Dash-smash is fun with no goals | Desirability | None | Same prototype |
| Agents deliver ~100x leverage | Feasibility | None (O1) | Count director hours against features in M1 |
| AI can make consistent medium-poly heirs with family resemblance and age | Feasibility | None | M1 art spike (O5) |
| No build choices still gives enough decisions per run | Desirability | None (P10-07) | Watch whether prototype runs feel decision-free; O9 boons are the fallback |
| "Every corner hides treasure" stays meaningful over ~70 rooms | Desirability | None (P10-05) | Slice playtests: do finds feel routine? |
| A free browser game can find players without a studio anchor | Viability (non-critical) | None (P2-13) | Clip posts during the slice |

## Patterns deliberately broken (P10-10)

| Pattern (research 01) | The bet |
|---|---|
| #3 Solo developers take 3-7 years | Agent leverage compresses it to 6-12 months. Tested at M1 |
| #10 Stylised art is chosen for cheapness | AI generation makes medium-poly affordable. Tested in the art spike |
| #20 Hits follow prior failures; ship small first | This is the first game. O2 (a jam-scale project to exercise the ship pipeline) stays open |
| #7 Co-op games scale fastest | Single player on purpose |

## Open risks

1. Agent leverage is assumed, not measured (O1). Owner: designer at M1.
2. First game; the finishing tail is unknown territory (O2).
3. AI-generated store assets carry disclosure and backlash risk on Steam (O3).
4. Director time is the scarce resource: art curation, playtesting and direction share 6 hours a week.
5. Two place-change paths (rules and the optional LLM) must stay consistent, and both must be tested (D5).
6. The AI half of the hook only reaches players who opt in (D5, D10).
7. Crowded action-roguelike genre with Hades as the bar (D12).
8. No outside signal gates the Steam port, and the hook is untested on strangers (P2-15, O8).
9. Power stacking across generations could flatten challenge. Mitigated by diminishing returns and region-based difficulty (D19).
10. Medium-poly art costs more than the recommended low-poly (D22).
11. Milestones have no dates, so there's no deadline to cut against (P9-01, finding 17).
12. **Most phase 3-10 answers were the interviewer's recommendations**, accepted quickly (P10-06). The design is a coherent hypothesis with low evidence, and the prototype is its first test.

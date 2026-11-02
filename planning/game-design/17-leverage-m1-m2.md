# 17 Agent leverage in M1 and M2 (O1)

*Measures O1 ([#15](https://github.com/adamsilverstein/a-new-adventure/issues/15)) for M1 and M2 from the records, then re-runs the throughput table in [03-macro-structure.md](03-macro-structure.md). Builds on D1, D20, D25 and [D38](10-decision-log.md#d38-director-minutes-are-logged-per-review-sheet--accepted). Evidence gathered 2026-10-30.*

## The answer

- **Director hours, M1 + M2: 1.6 h (low) to 9.0 h (high).** No one logged them, so they are reconstructed from timestamps (method below).
- **Agent hours, M1 + M2: 49 h to 77 h** of active agent time across the lead, about 30 teammate runs and the review hooks.
- **Leverage in D1's units (agent hours per director hour): 5x to 48x.** Read literally, that is well below 100x.
- **But D1's unit measures the wrong thing.** An agent hour did far more work than the human hour D1 had in mind: M1 and M2 shipped about 40,000 lines of tested code in about 77 agent hours at most. What the 100x rule protects is whether the game fits the director's 150-300 hours. Projected from the measured M1 and M2 rate, it does: **the full game comes to about 52-91 director hours.** That is a projection from estimated inputs, not a measurement.
- **The evidence supports the medium tier (D20). Do not drop to small.** Two things could still change that. The #34 stranger playtest has not tested quality yet, and the director-hour figure is an estimate until Adam logs his time (see [What to log](#what-to-log-to-make-this-exact)).

## Records used

The numbers below can be rebuilt with the commands in [Reproduce](#reproduce).

| Record | What it shows |
|---|---|
| Git and PRs (`gh pr list --state all`) | 68 PRs: 38 merged (33 into main, 5 into `m2-integration`), 28 folded into the M2 integration PR [#106](https://github.com/adamsilverstein/a-new-adventure/pull/106) and closed, 2 open |
| Board (project 6) | 95 items. M1: 16 of 18 done (#15 and #16 open). M2: 44 of 51 done. The polish wave (#124) is done apart from #154 |
| `~/.claude/posts-log.md` | 326 posts on Adam's behalf for this repo: 105 PRs, 42 issues, 179 comments. Review status: 156 unreviewed, 129 short (no gate), 41 approved, **0 edited** |
| GitHub comments | 179 comments on issues and PRs, the same as the 179 logged comments: every one was posted by an agent. 0 PR reviews. Adam wrote nothing on GitHub himself |
| Merges | The lead ran every merge into main except [#140](https://github.com/adamsilverstein/a-new-adventure/pull/140), each on Adam's say-so in chat |
| Lead session transcript | Timestamps of Adam's own messages (46) and of his answers to the lead's multiple-choice questions. Message text was not used, only times |
| Agent transcripts | Timestamps of every agent's turns, to measure active agent time |

The approved posts are one sitting, not 41 moments: 39 went up between 19:37 and 19:42 UTC on 10-29, when Adam approved the M2 task breakdown ([#50](https://github.com/adamsilverstein/a-new-adventure/issues/50)-[#76](https://github.com/adamsilverstein/a-new-adventure/issues/76), [#25](https://github.com/adamsilverstein/a-new-adventure/issues/25)-[#34](https://github.com/adamsilverstein/a-new-adventure/issues/34)) as a batch. Of the other two, one was #98 and one was the M3 brief (#157).

## What shipped

| | M1 prototype | M2 village + forest slice |
|---|---|---|
| Wall clock | 15.4 h (kickoff 04:00 UTC 10-29 to the gate at 19:23) | 33 h (M2 brief questions at 19:49 UTC 10-29 to the last M2 doc merge). The build itself took 6.9 h, to the #106 merge at 02:40 UTC 10-30 |
| Features | 12 build issues (#1-#12) plus #18, all done | 9 epics (#25-#33), 27 wave tasks (#50-#76), 6 QA fixes, 12 polish fixes |
| Commits (non-merge) | 133 | 344 to the M2 merge, 33 in the polish wave |
| Code in `src/`, `e2e/`, `tests/` | +15,000 lines, 142 files | +23,945 / -877 lines, 261 files; polish +873 / -123 |
| Content | 8 greybox village rooms with changed states, 2 enemy types, the generation handoff | 15 forest rooms x 3 states (45 room-states), village rework, swarm enemy, the Old Stag guardian, 6 magic items, about 135 text lines (the count in [15](15-m3-brief.md), which includes generation notes), art and audio passes |
| Tested | Unit and e2e suites, a reviewer agent per PR, the designer's own play (D27) | About 700 unit and e2e cases on main now, a reviewer agent per PR, fresh-eyes QA (#76). **Not yet played by strangers (#34)** |

## Director hours: method and bounds

Nothing records Adam's time directly. Every moment he spent attention leaves a timestamp somewhere: a message to the lead, an answer to a question, an approved post, a merge. The estimate clusters those timestamps into sittings and puts a length on each.

```mermaid
flowchart LR
    A[Adam's messages] --> T[Touchpoints, UTC]
    B[Question answers] --> T
    C[Approved posts] --> T
    D[His own merge, #140] --> T
    T --> L["Low: gaps of 10 min or less join a sitting; span + 3 min each"]
    T --> H["High: gaps of 30 min or less join; span + 15 min each; up to 45 min to answer a question; plus unlogged work"]
```

- **Low bound.** Touchpoints less than 10 minutes apart form one sitting, and each sitting counts its span plus 3 minutes to read what the lead wrote. A question counts only its last 5 minutes before the answer.
- **High bound.** Touchpoints less than 30 minutes apart form one sitting, and each sitting gets 15 minutes of padding for reading PRs, screenshots and the itch build. A question counts up to 45 minutes before the answer. Then add work the records can't see: playing M1 before the gate (60 min), setting up itch.io for #17 (30 min), reviewing M2 screenshots and builds (60 min), and reading the M2 brief before it merged (30 min).

| | Sittings (low / high) | Low | High |
|---|---|---|---|
| M1 | 5 / 3 | 44 min | 142 min + 90 unlogged = 232 min |
| M2 | 11 / 8 | 52 min | 218 min + 90 unlogged = 308 min |
| **M1 + M2** | | **1.6 h** | **9.0 h** |
| M3 planning (not counted above) | 3 / 2 | 26 min | 88 min |

The design interview (2026-09-21 to 10-28) is not counted. It is design work done before M1 and needs its own accounting against the 150-300 hour budget.

One blind spot could push the high bound up: time Adam spent watching the terminal without typing leaves no trace. If he watched long build stretches, the real figure is above 9 h.

Adam's own after-the-fact estimate for M2, quoted in [15](15-m3-brief.md), was under 2 hours. That sits inside this doc's M2 range of 0.9-5.1 h.

## Agent hours

Active agent time is counted from transcript timestamps. The gap between consecutive turns counts as work if it is short; longer gaps count as idle (waiting for a message or a slow test run). Low counts gaps up to 5 minutes, high counts gaps up to 15.

| | Teammates | Lead | Review hooks | Total |
|---|---|---|---|---|
| M1 | 9.5-13.8 h | 2.9-3.9 h | 0.1 h | **12.5-17.8 h** |
| M2 | 29.3-50.7 h | 6.7-8.5 h | 0.2 h | **36.2-59.4 h** |
| **M1 + M2** | | | | **48.7-77.2 h** |

Agents ran in parallel: up to 15 at once in M2, so 33 wall-clock hours held about 36-59 agent hours.

## Leverage

| Measure | M1 | M2 | M1 + M2 |
|---|---|---|---|
| Agent hours per director hour (D1's unit) | 3x-24x | 7x-69x | **5x-48x** |
| Human-equivalent hours per director hour | | | **88x-1,240x** |
| Director minutes per room-state shipped (everything included) | | 1.2-6.8 min | 1.6-9.0 min |

- **D1's unit.** Low leverage pairs the low agent figure with the high director figure, and high leverage pairs the opposite ends.
- **Human-equivalent.** This is a rough order of magnitude, not a floor. It prices the ~39,800 gross added lines (code and tests together, deletions ignored) at 20-50 lines per human hour, which gives 800-2,000 human hours against 9.0 h (low) or 1.6 h (high). Line counts are a weak proxy for work, so read it only as "tens to hundreds of times".
- **Per room-state.** M1 + M2 shipped about 60 room-states (45 in the forest plus the village's states, as counted in [15](15-m3-brief.md)). Director time is divided by them, so the figure covers systems and feel as well as content.

D1 assumed an agent hour is worth about a human engineering hour, so "100 agent hours per director hour" was standing in for "100 hours of engineering per director hour." Agents turned out to be much faster than that assumption, so D1's own ratio comes out low, while the work done per director hour comes out, roughly, at or above the 100x the plan needed. **The figure that decides the tier is director hours against scope, so the throughput table below uses that.**

## Throughput table, re-run

### Content: shipped and left

The totals use the corrected scope from the merged M3 brief ([15](15-m3-brief.md#remaining-work)), not 03's first figures. 03's ~70 rooms assumed four regions of 15, but the macro chart has three regions plus the chamber. 03's older figures are kept as a more cautious check below.

| Item | Plan (03) | Corrected total (15) | Shipped in M1 + M2 | Left |
|---|---|---|---|---|
| Rooms | ~70 | ~55 | 23 (8 village, 15 forest) | ~32 |
| Room-states | ~210 | ~155 | ~60 | ~95 |
| Enemy types | 4 | 4 | 3 (rusher, caster, swarm) | 1 (tank) |
| Guardians | 4 | 4 | 1 (Old Stag) | 3 |
| Magic items | ~40 | ~25 ([D40](10-decision-log.md#d40-magic-item-target-drops-to-about-25--accepted)) | 6 | ~19 |
| Text lines | ~1,500 | ~785 | ~135 | ~650 |

### Director hours: plan against projection

| Line | Plan (03) | Projection from M1 + M2 |
|---|---|---|
| Content review | 35 h (210 room-states at ~10 min) | ~20 h: 15's batch plan for M3a (~9 h), M3b (~9 h) and M3c (~2 h), about 10 min per room-state with its lines and items (D34). M2 used none: 0 edited posts and no review comments |
| Direction of systems and builds | Inside the 150-200 h | 2.5-14.3 h: the 1.6-9.0 min per room-state measured, applied to the ~95 left |
| Playtests | Inside the 150-200 h | 8-15 h: #34 with 3-5 strangers, the M3a check (D39), a launch round |
| Briefs, gates and self-play | Inside the 150-200 h | 5.5-8.5 h: M3b, M3c and launch briefs at 0.5-1.5 h each (the M3 brief took 0.4-1.5 h), plus about 1 h of play per shipped step |
| Overhead | ~40% | 40%: 36-58 h becomes 50-81 h |
| Already spent | | 2.0-10.5 h (M1 + M2 + M3 planning) |
| **Total** | **~150-200 h** | **~52-91 h** |
| Available | 150-300 h | 150-300 h |

This agrees with 15's own estimate of about 50 h for M3, which leaves out playtests, the hours already spent and the spread in direction time.

Sensitivity:

- **Slower review.** If review takes 20 minutes per room-state instead of 10, the review line doubles to ~40 h and the high end rises to about 120 h.
- **03's older scope.** Using 03's ~210 room-states (~150 left, 25 h of review) gives about 60-110 h.
- **Rework.** A full M2-sized rework after #34 would add 2-9 director hours, going by M2's own cost.

All three still fit inside 150 h.

### Tier

**Medium (D20) holds.** The full game projects to about 52-91 director hours against the 150-300 available, with room for slower review, the older scope or a rework. The literal 100x test in D1 fails, but only because its unit counts agent hours. On the rough work-per-director-hour measure, and on director hours against scope, the leverage the plan bet on appears to be there. Both rest on estimated director hours.

What would change the call:

1. **#34 finds the slice isn't fun** (top risk 1). Then the problem is the design, not the tier, and the hours above don't matter until it's fixed.
2. **Real logs come in well above the high bound**, for example 20+ hours for M3a alone. Re-run this table from `docs/director-log.md` after M3a.
3. **Content review costs far more than 10 minutes a room-state.** D38's per-sheet minutes will show this from batch A1.

Suggested follow-up for Adam (a decision, not made here): restate D1's leverage figure as director minutes per shipped room-state, which can be measured directly, in place of agent hours per director hour.

## What to log to make this exact

D38 logs minutes per content review sheet. That covers one line of the table. To make every line exact, `docs/director-log.md` would also need:

| What | How | Who |
|---|---|---|
| Every sitting: date, start, minutes, and kind (direct, review, play, admin) | One line per sitting, typed by Adam or dictated to the lead at the end | Adam |
| Self-play sessions | Minutes and build, one line each | Adam |
| Out-of-band work: itch.io, GitHub settings and billing, reading PRs or screenshots on GitHub | Minutes, one line each | Adam |
| Whether watching the terminal counts | A one-time call, then log it or don't | Adam |
| Agent hours per wave | The transcript-timestamp count above, rerun by the lead at each milestone | Lead |

With those lines in place, the high and low bounds collapse to one number, and this table can be re-run in minutes at every gate.

## Reproduce

The inputs and scripts are in [17-leverage/](17-leverage/):

- `touchpoints.csv` holds Adam's touchpoint times (UTC) and nothing else. They come from the lead session transcript, `~/.claude/posts-log.md` and the #140 merge time.
- `python3 director.py` clusters them into sittings and prints the low and high minutes.
- `python3 agent_hours.py` reads the Claude Code transcripts under `~/.claude/projects` on Adam's machine and prints active agent hours by milestone, cap and kind.

Git counts, with M1 = `192533a` (the #46 merge), M2 = `208570e` (the #106 merge) and polish end = `a5c469d` (the #145 merge):

```sh
git rev-list --count --no-merges 25aeb84..192533a           # M1: 133
git rev-list --count --no-merges 192533a..208570e           # M2: 344
git rev-list --count --no-merges 208570e..a5c469d           # polish: 33
git diff --shortstat 25aeb84 192533a -- src e2e tests       # +15,000
git diff --shortstat 192533a 208570e -- src e2e tests       # +23,945 / -877
git diff --shortstat 208570e a5c469d -- src e2e tests       # +873 / -123
gh pr list --state all --limit 300 --json number,state,baseRefName
gh project item-list 6 --owner adamsilverstein --limit 300 --format json
grep a-new-adventure ~/.claude/posts-log.md | grep -o 'review: [a-z]*' | sort | uniq -c   # grows with new posts; 326 when gathered
```

`25aeb84` is the last commit before the M1 kickoff at 04:00 UTC on 10-29.

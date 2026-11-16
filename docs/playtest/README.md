# Playtest kit - owner #11

Everything needed to run the M1 gate sessions ([#13](https://github.com/adamsilverstein/a-new-adventure/issues/13)) and score the gate ([#14](https://github.com/adamsilverstein/a-new-adventure/issues/14)). The source is [13-prototype-brief.md](../../planning/game-design/13-prototype-brief.md) ("Who plays", "Result", "Also measure") and decisions D24 and D25.

## The question

Two things, both watched, never asked:

1. Do players **dash and smash for the fun of it**, with no goal pushing them?
2. Does seeing the kingdom change after a death make them **start a second run**?

## M2 (#34)

The same silent method with 3-5 new strangers, on the village plus forest slice (three generations, about 45 minutes of play). The question narrows to **half B**: when the kingdom changes after a death, do players **go and look**, in run 2 and again in run 3? Dash-smash (half A) is still watched, but M1 already passed it.

What's new for M2:

- **Play time** goes up to 45 minutes, so three generations fit ([session-script.md](session-script.md)).
- **Observation sheet** gains section C: changed forest rooms, the grandfather's chest, the guardian choice and the first spell ([observation-sheet.md](observation-sheet.md)).
- **Two half B questions** after the three M1 ones, worded so they don't name a change.
- **Telemetry** carries the measure directly: `gate.runsWithChanges`, `gate.runsThatLooked` and `gate.changedRoomsEnteredAfterTell` ([telemetry.md](telemetry.md), B2). The M2 target is that every heir with changes enters at least one. The recording still decides whether it was on purpose.

## Files

| File | Use it for |
|---|---|
| [recruitment-post.md](recruitment-post.md) | DRAFT post and DM to find three roguelite strangers. Adam edits and posts it himself |
| [session-script.md](session-script.md) | What to say (very little), what not to say, and the three questions at the end |
| [observation-sheet.md](observation-sheet.md) | Copy once per session. Timestamped notes plus the telemetry export |
| [gate-scoring.md](gate-scoring.md) | Turn three sheets into go / pivot / stop, plus the "also measure" items |
| [recording-the-gate.md](recording-the-gate.md) | Record the outcome as a decision in `interview.db` and update the working plan |
| [telemetry.md](telemetry.md) | What the game logs and how a player exports it (owned by [#9](https://github.com/adamsilverstein/a-new-adventure/issues/9)) |
| [m3a-check.md](m3a-check.md) | The M3a check ([#291](https://github.com/adamsilverstein/a-new-adventure/issues/291)): Adam's 45 minute river session, scoring and the result block |
| [m3a-open-items.md](m3a-open-items.md) | What only Adam can close before or at the M3a check, with times |
| `sessions/` | Created during the test: `D.md` (designer run), `S1.md`-`S3.md`, their `-telemetry.json` exports, and `gate.md` |

## The flow

```mermaid
flowchart LR
    B[Build on itch.io] --> D[Designer run]
    D --> R[Recruit 3 strangers]
    R --> S1[Session 1] & S2[Session 2] & S3[Session 3]
    S1 & S2 & S3 --> G[Score the gate]
    G --> Rec[Record decision D27+]
    Rec --> Go{go / pivot / stop}
```

### 1. Designer run (about 30 min)

Adam plays the itch.io build first, on a clean browser profile, as if he were a stranger.

- Fill in an observation sheet on yourself. It's practice for the real ones and finds the blockers.
- Check the stuff a stranger can't work around: the link loads, a gamepad is detected, the intro is wordless and still clear, the "Continue as <heir>" prompt appears within 10 s of death, at least one changed room is reachable early in run 2, the export works.
- Fix blockers before recruiting. Don't fix things that are just "I'd like it better if". That's what the strangers are for.
- The designer run doesn't count toward the gate. Note it in the scoring sheet anyway (D25 rejected "designer's fun alone").

### 2. Recruit three strangers (2-5 days)

- People who play roguelites (owns Hades, Rogue Legacy or Dead Cells is the persona) and **don't know Adam**. No friends, no other developers, no colleagues (research 02, section 10).
- Recruit four or five; somebody always cancels. Only the first three completed sessions count. Extra sessions are useful notes, not extra votes.
- Use [recruitment-post.md](recruitment-post.md). Check each venue's rules on the day you post.

### 3. Run each session (about 45 min)

- 5 min setup, 20-30 min of silent play, 10 min of questions. Follow [session-script.md](session-script.md) word for word.
- One [observation-sheet.md](observation-sheet.md) per session, filled in live, tidied within the hour.
- Get the telemetry export before the call ends.

### 4. Score the gate (30 min)

After session three, and not before. Fill in [gate-scoring.md](gate-scoring.md) from the sheets and the recordings, not from memory.

### 5. Record it (15 min)

Follow [recording-the-gate.md](recording-the-gate.md): one `decide` in the interview database, resolve O8 and O11, re-export, update `WORKING-PLAN.md`, commit.

## Timeline

M1, including playtests, fits in two weeks (13-prototype-brief.md, "Timebox").

| Day | Step |
|---|---|
| Build done | Designer run; fix blockers |
| +1 | Post the recruitment ask |
| +2 to +5 | Book sessions; send the itch.io link and a time |
| +3 to +9 | Three sessions, ideally on different days so you can fix a show-stopping bug between them (and note that you did) |
| +10 | Score, record, decide |

## Ground rules

- **Watch, don't ask.** Behaviour beats opinion. The three questions come only after play stops.
- **Don't change the build mid-test** unless it crashes or blocks progress. If you do, write down which session saw which build.
- **Store recordings privately** (not in this repo). The repo gets written notes and telemetry JSON with no names: call testers S1, S2, S3.
- **Director time counts.** Log every hour spent on this kit, recruiting and sessions; it feeds O1 (agent leverage).

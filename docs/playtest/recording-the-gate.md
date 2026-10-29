# Recording the gate

The brief's definition of done ends with: "Gate outcome recorded in the interview database as a decision." This is how, using the same recorder as the interview ([interview.py](../../planning/interview/tools/interview.py)). Run everything from the repo root, on a branch.

Commands checked against `interview.py -h` and each subcommand's `-h`. The whole sequence, including regenerating the docs, was dry-run on a copy of the database.

## 0. Rehearse on a copy (optional, recommended)

Every command takes `--db`. Point it at a copy to try the wording first:

```sh
cp planning/interview/interview.db /tmp/gate-test.db
python3 planning/interview/tools/interview.py --db /tmp/gate-test.db status
```

Drop `--db` (it defaults to `planning/interview/interview.db`) for the real run.

## 1. Open a session

```sh
python3 planning/interview/tools/interview.py session --notes "M1 gate: scoring three stranger sessions"
```

## 2. Record the decision

One `decide` call. It prints the new number (D27 if nothing else has been decided since D26). Fill the text from [gate-scoring.md](gate-scoring.md). `--from` uses the same source questions as D25.

Go, as an example:

```sh
python3 planning/interview/tools/interview.py decide \
  --area production \
  --title "M1 gate: go" \
  --decision "Go to M2 (village + forest slice). Dash-smash unprompted: 3 of 3 strangers. Run 2 to see what changed: 2 of 3." \
  --rationale "D25 gate, scored per half from three stranger sessions on <dates>, build <commit>. Evidence: <one line per stranger>. Notes in docs/playtest/sessions/." \
  --alternatives "Pivot on change visibility (S2 ignored the tells); run more sessions first" \
  --consequences "Start M2. Measured leverage <N>x; throughput table re-run: <fits / drop to small tier>. O9 boons: <back / stays parked>." \
  --status accepted \
  --from P9-01,P9-02,P3-20
```

For the other outcomes, change the title, decision and consequences:

| Outcome | `--title` | `--decision` starts | `--consequences` names |
|---|---|---|---|
| Go | `M1 gate: go` | "Go to M2 ..." | Start M2; leverage and throughput result |
| Pivot | `M1 gate: pivot on <feel / change visibility>` | "Pivot: <half> failed (<n> of 3) ..." | What to fix, and the re-test with three new strangers |
| Stop | `M1 gate: stop and rethink` | "Stop: neither half passed ..." | What gets rethought; no content production |

A re-test after a pivot is a new `decide` (`M1 gate re-test: go`, and so on) with `--supersedes <the pivot's number>`.

## 3. Close the open items the gate answers

Use the decision number from step 2 (D27 below).

```sh
# O8: the hook was stranger-tested and their words recorded
python3 planning/interview/tools/interview.py resolve 8 --decision 27
# O1: leverage measured (only if you filled in the O1 table)
python3 planning/interview/tools/interview.py resolve 1 --decision 27
# O12: run telemetry is in the prototype and was read
python3 planning/interview/tools/interview.py resolve 12 --decision 27
# O11 ("make sure it's SUPER FUN"): resolve only on a go; leave it open on pivot or stop
python3 planning/interview/tools/interview.py resolve 11 --decision 27
# O9 (boons): resolve on "stays parked" or "comes back"; leave open if unclear
python3 planning/interview/tools/interview.py resolve 9 --decision 27
```

Record anything new the sessions turned up, for example a pivot fix:

```sh
python3 planning/interview/tools/interview.py open "Changed rooms aren't noticed: louder door tells, re-test with 3 new strangers" --blocked-on P9-01
```

## 4. Close the session and export

```sh
python3 planning/interview/tools/interview.py session --close
python3 planning/interview/tools/interview.py export --out planning/interview/export
```

## 5. Regenerate the decision log, open questions and transcript

`10-decision-log.md`, `11-open-questions.md` and `12-interview-transcript.md` are the export with a one-line header. This reproduces the committed files exactly when nothing has changed:

```sh
H="<!-- Generated from interview.db by interview.py export on $(date +%F). Regenerate rather than edit. -->"
for pair in decisions.md:10-decision-log.md open-items.md:11-open-questions.md answers.md:12-interview-transcript.md; do
  { echo "$H"; echo; cat "planning/interview/export/${pair%%:*}"; } > "planning/game-design/${pair##*:}"
done
git diff --stat planning/
```

The diff should show only the new decision, resolved items and new open items.

## 6. Update the working plan and snapshot it

In [WORKING-PLAN.md](../../planning/game-design/WORKING-PLAN.md):

- Header: `# Working plan (v1.1, M1 gate <outcome>, <date>)`.
- Replace the "Next: the prototype" section with "M1 gate result (D27)": the outcome, the two counts, one line of evidence, and what's next (M2 slice, the fix and re-test, or the rethink).
- "Top risks": update risk 1 (not fun enough) and risk 3 (leverage) with what you measured.
- "Open items": drop the ones resolved in step 3; add any new ones.
- Also tick the result in [13-prototype-brief.md](../../planning/game-design/13-prototype-brief.md) ("Definition of done") and, if leverage changed the scope, the throughput note in [03-macro-structure.md](../../planning/game-design/03-macro-structure.md).

Then store the snapshot:

```sh
python3 planning/interview/tools/interview.py snapshot --version v1.1-m1-gate --file planning/game-design/WORKING-PLAN.md
python3 planning/interview/tools/interview.py export --out planning/interview/export
```

## 7. Commit

```sh
git add planning/interview/interview.db planning/interview/export planning/game-design docs/playtest/sessions
git commit -m "Record the M1 gate outcome" -m "<outcome and the two counts, and why>"
```

Then close [#14](https://github.com/adamsilverstein/a-new-adventure/issues/14) with a link to the commit.

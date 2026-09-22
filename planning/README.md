# Planning

Everything needed to take a new game idea from "I have a game in mind" to a build-ready plan.

```
planning/
  README.md                       this file
  research/                       what the interview is built on (cited)
    01-success-stories.md         32 indie post-mortems and 20 cross-cutting patterns
    02-design-methodology.md      loops, pillars, MDA, Schell's lenses, prototyping, hooks, scope, difficulty, narrative, art, playtesting
    03-production-realities.md    engines, timelines, budgets, Steam data, phases, marketing, business models, failure causes, legal
    04-elicitation-frameworks.md  GDD templates, designer question lists, pitch frameworks, narrative templates, personas, interview technique, AI interviewers
  interview/                      the interview system
    INTERVIEW-STRATEGY.md         the hand-off document: read this first
    question-bank.json            188 questions with rationale, follow-ups and branching conditions (seed file)
    question-bank.md              the same, rendered for reading (generated)
    tools/interview.py            SQLite recorder for answers, tags, decisions, contradictions, snapshots, export
    tools/render-bank.py          regenerates question-bank.md from the JSON
    interview.db                  created on `init`; the record of the interview
    export/                       created on `export`
  game-design/                    produced by the interview (see INTERVIEW-STRATEGY.md section 1)
    WORKING-PLAN.md               rewritten after each phase
    00-overview.md ... 13-prototype-brief.md
```

## How it works

```mermaid
flowchart LR
    R[Research<br/>4 digests] --> B[Question bank<br/>188 questions, 11 phases]
    B --> I[Interview<br/>one question at a time,<br/>tags open branches]
    I --> DB[(interview.db<br/>answers, decisions,<br/>contradictions, snapshots)]
    DB --> W[WORKING-PLAN.md<br/>rewritten each phase]
    W --> DB
    DB --> D[game-design/<br/>14 planning documents]
    D --> P[13-prototype-brief.md<br/>hand-off to the build agent]
```

1. The interviewer reads `interview/INTERVIEW-STRATEGY.md` and the four research files.
2. `interview.py init` and `seed` load the question bank into SQLite.
3. Questions are asked in phase order. Each answer is recorded with tags; tags open or close conditional questions. Follow-ups, decisions, open items and contradictions are recorded as they happen.
4. At the end of each phase the interviewer reads back a summary, rewrites `game-design/WORKING-PLAN.md`, snapshots it and commits.
5. Reality checks at fixed points put the research numbers on the table (genre odds, timelines, throughput, wishlists, pricing) and record the designer's choice either way.
6. After the closing readback, `interview.py export` dumps everything and the fourteen planning documents are written from it.

## Quick start for the interviewing agent

```
python3 planning/interview/tools/interview.py init --notes "Sitting 1"
python3 planning/interview/tools/interview.py seed planning/interview/question-bank.json
python3 planning/interview/tools/interview.py next -n 5 -v
python3 planning/interview/tools/interview.py -h
```

Then follow `interview/INTERVIEW-STRATEGY.md` section 5 onward.

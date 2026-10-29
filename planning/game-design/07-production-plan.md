# 07 Production plan

## Team and capacity (P0-01, P0-02, D1)

- **Solo director** with 40 years of shipping software and no shipped game (P0-04), working as a director-level engineer who leads about ten agent team leads, each with a lean agent team.
- **~6 director hours a week** (three 2-hour sessions) for 6-12 months: **150-300 director hours** in total.
- Assumed leverage: ~100 agent hours per director hour. **Unmeasured** (O1); the prototype measures it.
- Strengths: programming, UX, creative direction. Gaps: art and level design, covered by agent-generated art and agent-authored levels that the designer curates (P0-05, P0-14).
- Pace: running out of tokens is the stop signal (P0-12). Curation, playtesting and direction all draw on the same 6 hours.

## Budget (P0-03)

A Claude Max plan at $200/month (~$1,200-$2,400 over the runway), plus small cash incidentals. Steam fee ($100) only at the port.

## Engine and stack (D23)

| Layer | Choice |
|---|---|
| Renderer | Three.js |
| Language and build | TypeScript, Vite |
| Physics | Rapier (wasm) |
| Audio | Howler or WebAudio |
| Game systems | Custom room graph, world-state and storylet system |
| Optional runtime AI | In-browser WebGPU model, opt-in (D5) |
| Steam wrapper | Chosen at the port (Electron or Tauri; not covered by the research) |

Research (03, section 1): coding agents work best with plain-text, code-first stacks, and do better when they can close the loop by driving a browser. Three.js is MIT-licensed with no console path.

**Switch trigger:** collisions or animation retargeting costing more than about a week in month one. Alternatives: Babylon.js or Godot 4.

## Pipeline (P9-08)

- GitHub repo; issues as the task board, with a `later` label for out-of-plan ideas.
- GitHub Actions build and deploy every push to GitHub Pages or itch.io (butler).
- Playwright tests drive the browser so agents verify their own work, including feel metrics such as input latency.
- Run telemetry from the prototype: death spots, run length, banking rate (O12).

## Milestones (P9-01, undated by choice)

| # | Milestone | In someone's hands |
|---|---|---|
| M1 | Two-day prototype + art-pipeline spike ([13-prototype-brief.md](13-prototype-brief.md)) | Designer + 3 roguelite strangers via itch.io |
| M2 | Village + forest slice across 3 generations, one seal, the chest clip (~45 min) | 3-5 fresh strangers |
| M3 | All four regions and the sealed chamber | Public web launch |

The designer declined dates. The research favours a deadline to cut against (finding 17); the runway end (March-September 2027) is the implicit one.

## Gate (D25)

At M1:
- **Go:** 2 of 3 strangers dash-smash unprompted *and* start a second run to see what changed.
- **Pivot:** only one of those happens.
- **Stop and rethink:** neither.

Then re-run the throughput maths in [03-macro-structure.md](03-macro-structure.md) with measured leverage. No content production before the gate passes.

## Polish first (P9-06)

Dash-smash feel (movement, dash, attack, smash with the full juice stack) before any content.

## Riskiest pieces (P9-03, P9-04)

- **Technical:** the AI 3D asset pipeline. Spike in prototype week.
- **Design:** whether the generational change pulls players into one more run. Tested in the prototype.

## Playtests (D24)

- Prototype: the designer plus 3 roguelite strangers (r/roguelites, Discord) via an itch.io link.
- Each milestone after: 3-5 fresh strangers.
- Watch in silence; ask only afterwards. Avoid testing only with developers, experts or friends (research, Valve).

## Phases

```mermaid
flowchart LR
    P[M1 Prototype<br/>2 days + spike] --> G{Gate D25}
    G -- go --> S[M2 Slice<br/>village + forest]
    G -- pivot --> P
    G -- stop --> X[Rethink]
    S --> F[M3 Four regions<br/>+ chamber]
    F --> W[Free web launch]
    W --> St[Steam port<br/>when it feels ready]
```

## Legal basics (P9-09)

No company entity is needed for a free web launch. Before Steam: search the name for trademarks and existing Steam titles, check AI asset licences, and file Steam's generative-AI disclosure.

## Post-launch (P9-21)

Weekly fixes for two weeks, then one content update (a fifth region or the new dynasty).

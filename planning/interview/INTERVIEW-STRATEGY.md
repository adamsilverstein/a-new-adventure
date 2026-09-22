# Game design interview strategy

A hand-off document for the agent that will interview the designer and turn the answers into a build plan. It explains what the research found, why the interview is shaped the way it is, how to run it, how to record everything, and what to produce at the end.

Read this whole file before asking the first question. Then read `planning/research/01-success-stories.md` through `04-elicitation-frameworks.md`; the interview quotes them constantly and you will need the numbers.

---

## 1. Purpose and deliverables

The designer has a new game in mind. The job is to turn that idea into a plan good enough to start building from, by asking somewhere between 120 and 190 questions across eleven phases, recording every answer and decision in a database, refining a working plan after each phase, and finishing with a set of structured markdown planning documents.

What exists already:

| Path | What it is |
|---|---|
| `planning/research/01-04*.md` | Four cited research digests: indie success stories and post-mortems, design methodology, production realities, and question frameworks |
| `planning/interview/question-bank.json` | 188 questions (119 core, 69 conditional) with rationale, follow-ups and branching conditions. The seed file for the database |
| `planning/interview/question-bank.md` | The same bank rendered for reading. Regenerate with `tools/render-bank.py` |
| `planning/interview/tools/interview.py` | SQLite recorder: questions, answers, tags, decisions, open items, contradictions, plan snapshots, export |
| `planning/interview/INTERVIEW-STRATEGY.md` | This file |

What the interview must produce, in `planning/game-design/`:

| File | Content |
|---|---|
| `00-overview.md` | One-page design: pitch, essential experience, pillars, hook and anchor, persona, the five-second clip, the most important thing (P10-09) |
| `01-core-loop.md` | Verbs, micro/macro/meta loops, session shape, goals, toy, randomness, choice, the loop diagram |
| `02-challenge-and-progression.md` | Difficulty model, failure cost, rewards, meta loop, onboarding sequence, economy if any, assist options |
| `03-macro-structure.md` | Cerny macro chart: spaces in order, what each introduces, playthrough length, first playable slice, modes, post-win, cut list, won't-have list, throughput math, scope tier |
| `04-narrative-and-world.md` | Story need, setting and twist, spine, protagonist, structure, delivery mix, narrative budget, reactivity moments, world rules (or the story machine if no story) |
| `05-feel-art-audio.md` | Feel adjectives and reference, camera, input, juice layers, HUD, art direction and sustainability decision, readability, audio signature, UI and localisation, accessibility, streamability |
| `06-multiplayer.md` | Only if players:multi. Player structure, roles, the clip, competition or co-op design, netcode risk, community |
| `07-production-plan.md` | Team, capacity, budget, engine decision, pipeline, milestones with dates, prototype gate and kill criteria, playtest cadence, phase plan from concept to post-launch |
| `08-market-and-business.md` | Only if intent:commercial. Comparables and genre odds, success number, business model, price, Steam page timing, wishlist target and rate, Next Fest, creator plan, launch sequencing, localisation, post-launch |
| `09-risks-and-assumptions.md` | Pre-mortem list, assumption map (desirability, feasibility, viability with evidence level), patterns deliberately broken, open risks with owners |
| `10-decision-log.md` | Every decision with rationale, alternatives, consequences and source questions (exported from the database) |
| `11-open-questions.md` | Unresolved items and resolved contradictions (exported) |
| `12-interview-transcript.md` | All current answers by phase (exported) |
| `13-prototype-brief.md` | The two-week prototype: what to build, what question it answers, who plays it, what result means go, pivot or stop. This is the hand-off to the build agent |

Also keep `planning/game-design/WORKING-PLAN.md` alive throughout: it is the current best plan, rewritten after each phase and snapshotted into the database.

---

## 2. What the research says

These are the findings that shaped the interview. Each points to the research file that holds the evidence. Quote them to the designer when a reality check calls for it; do not lecture with them otherwise.

### On finding the game

1. **The core mechanic is usually found in days and finished over years.** Celeste (4-day jam), Hollow Knight (48-hour jam), Baba Is You, Inscryption, Minecraft (a weekend), Balatro (a vacation prototype). The years go into content, feel and onboarding, not into finding the idea. (01, pattern 1)
2. **One verb done deeply beats a feature list.** Vampire Survivors (move), Baba Is You (push), Papers Please (inspect), Obra Dinn (deduce). Dead Cells spent half of development making jumping and hitting fun. Tim Cain: a game that includes everything is about nothing. (01, pattern 2; 02, section 2)
3. **Build the toy first.** If the mechanic is not fun with no goals attached, nothing on top fixes it. If the loop can be prototyped in one or two days, the game can be built in one or two years. (02, sections 1 and 4)
4. **Pillars only count if they have killed a feature.** Klei's single pillar removed tutorials and achievements. Three to five pillars, each a catch-phrase, each with a named refusal. (02, section 2)
5. **Start from the aesthetic and work backwards.** MDA: choose the emotional response, then the dynamics, then the mechanics. Fullerton: experience goals are situations, not features. (02, section 3; 04, section 2)

### On the player and the market

6. **Genre is the biggest predictor of outcome, more than quality.** Of 20,282 Steam releases in 2025, about 3% reached 1,000 reviews. By genre: open-world survival craft about 21%, farming 8%, roguelike deckbuilder 5%, horror 3%, 2D platformer 0.25% (2024). Puzzle, platformer, visual novel, match-3 and shmup are consistently weak; survival craft, city builder, sim, management, deckbuilder and 4X consistently strong. (02, section 5; 03, section 2)
7. **The hook gets them to the page; the anchor makes them buy.** Shoppers look for genre fit first. Change one or two genre conventions, not all of them. Friends lie about hooks; test on strangers. (02, section 5; 04, section 3)
8. **The game must read in three seconds.** Capsule first, then gif, then trailer. A capsule revision alone can lift wishlists 30-70%. Genre, then hook, then content. (02, section 5)
9. **Name the persona by the games they already own.** Three exact titles in their library are worth more than a demographic. (04, section 5)

### On the loop and difficulty

10. **Failure is designed to be cheap.** Instant retry (Celeste), death advances the story (Hades), no lives (Super Meat Boy), no fail state (Unpacking). The most consistent design pattern across the hits. (01, pattern 12)
11. **First reward inside sixty seconds; a natural stop inside a session.** Micro loops resolve in seconds, macro loops fit the persona's session, meta loops bring them back tomorrow. (02, section 1)
12. **Difficulty is tuned late and solo developers are blind to it.** Baba Is You's levels were harder than intended; Slay the Spire fixed it with telemetry; Celeste added Assist Mode in days but rebalanced for weeks. (01, pattern 13; 02, section 7)
13. **Teach without words.** Nintendo's introduce, develop, twist, conclude. Valve: if the first ten minutes need a human explaining them, onboarding is broken. Balatro leaned on poker vocabulary. (02, section 7)
14. **Hand-crafted moments inside procedural frames.** Procedural buys replay; authored buys reviews. Papers Please scripts two or three immigrants a day and generates the rest. (01, pattern 14; 02, section 6)

### On scope and production

15. **Solo developers take three to seven years; teams of two to six take two to three.** The short outliers had something pre-existing: a veteran, an engine, a jam build. Plan for the scope you can fund today. (01, patterns 3 and 11)
16. **Cheap indie hits were deferred-salary projects.** Vampire Survivors cost about £1,100 in cash; Shovel Knight's honest accounting was $1.4M for 18 months of six people. (01, pattern 4)
17. **Set the deadline and cut the game to fit.** A Short Hike shipped core features plus optional stretch goals. Alpha is the last point scope can grow. (02, section 6; 03, section 3)
18. **Stylised art is a production decision first.** Low-res for animation speed (Papers Please), 1-bit before the premise (Obra Dinn), rectangles because they are cheap (Thomas Was Alone). Cuphead is the exception and took seven years and two mortgages. (01, pattern 10; 02, section 9)
19. **Ship one platform, port with the money.** Simultaneous multi-platform launch is the most-cited operational mistake. (01, pattern 17)
20. **Health cost is the universal post-mortem line.** Nobody in the research reports a healthy schedule and a hit in the same project. Ask about pace on purpose. (01, pattern 16)
21. **Hits follow prior failures.** Innersloth's three failed games, Zeekerss's nineteen, Massive Monster's three. Ship something small first. (01, pattern 20; 03, section 2)

### On reaching players

22. **First launches are flat; the audience arrives from one external trigger, almost always a streamer or video.** Slay the Spire: 600 press emails, zero replies, 800 copies in three days, then a Chinese streamer. Vampire Survivors: 14 concurrent players, then one YouTube video. Keep the game alive and cheap to update until the trigger happens. (01, patterns 5 and 6)
23. **Co-op games with built-in comedy generators scale fastest.** Lethal Company, Peak, R.E.P.O., Among Us: the shareable clip is the ad. Co-op is 6% of the catalog and 36% of revenue. (01, pattern 7; 02, section 5)
24. **The Steam page needs a year, about 7,000 wishlists reaches Popular Upcoming, and one Next Fest per game.** Balatro went from 48 wishlists to 208,000 in nine months with two Next Fests. Demos released a month early earn about 2.5x more. Week-one conversion runs 10-20% of wishlists. (01, pattern 9; 03, section 4)
25. **Early access is a distribution strategy, not a way to find the fun.** Works from a finished core loop with weekly updates and an EA-native genre; 1.0 bumps are now weak. Price is not a growth lever; $14.99-$19.99 outperforms cheaper tiers. (01, patterns 8 and 18; 03, sections 4 and 5)
26. **Publishers replace income and do ports; they do not create the first audience.** In none of the studied cases did the publisher cause the first spike. (01, pattern 15)

### On how to interview

27. **Decide upstream before downstream.** Cain: setting, then story, then systems. Cerny: macro before micro. Fullerton: experience before features. Zukowski: anchor before hook. Each phase produces the facts the next one needs. (04, section A)
28. **One question at a time; cap follow-ups at three "why" probes.** Laddering climbs from a feature to the value under it. Research on LLM interviewers found five follow-ups the empirical ceiling and three comfortable, and that selective precision beats exhaustive questioning. (04, sections 6 and 7)
29. **Do not over-contextualise.** Quoting the designer's earlier answers in every question feels robotic. Read back at phase ends, on contradictions, and at the close. Never skip the closing readback because the designer says they are short on time; shorten it instead. (04, section 7)
30. **Ask for specifics before offering suggestions.** LLMs converge on clichés. Offer three or four example answers only when the designer is stuck, and draw them from the research, not from generic game tropes. (04, section 7)
31. **Listen to problems, not solutions.** When the designer proposes a feature, ladder to the experience it serves and record that. When they resist a reality check, record the resistance as a conscious decision, not as an error. (02, section 10)
32. **Record decisions like architecture decision records.** Title, context, decision, rationale, alternatives, consequences, source questions. The consequences of one decision become the context of the next. (04, section 6)

---

## 3. How the research shaped the interview

- **Phase 0 comes first** because team, capacity, budget, platform and intent decide which branches exist at all. A solo hobbyist with ten hours a week does not get the publisher sub-tree, and a two-person, six-month project does not get the branching-narrative sub-tree.
- **Phase 1 fixes the essential experience and pillars before any mechanics** so that every later feature can be tested against them (findings 4 and 5), and so the contradiction rules have something to check against.
- **Phase 2 comes before the core loop** because the anchor genre sets the expectations the loop must satisfy (finding 7) and because the genre reality check (finding 6) may change the game before a single verb is recorded.
- **Phase 3 produces the prototype definition** (finding 3): by the end of it the interviewer must be able to say what a one-or-two-day prototype would contain.
- **Phase 4 has failure cost and onboarding as core questions** because they are the two most consistent patterns in the hits (findings 10 and 13).
- **Phase 5 asks for the macro chart and does throughput arithmetic** instead of accepting a total hour count (finding 17). The scope tier decision is made here, explicitly, with the research's timeline data on the table (finding 15).
- **Phase 6 opens with "does it need a story?"** and the deep sub-tree only unlocks on a yes. Narrative budget is asked as an asset-cost question (finding 14).
- **Phase 7 exists only for multiplayer games** and leads with the shareable clip and the netcode risk (finding 23).
- **Phase 8 treats art as a sustainability decision** (finding 18) and includes readability, streamability and accessibility as first-class questions.
- **Phase 9 is where the research numbers are quoted most**: engine license terms, wishlist targets, Next Fest timing, pricing bands, early access data, launch sequencing (findings 19, 24, 25).
- **Phase 10 is a pre-mortem plus a closing readback** (findings 29 and 32) and ends with the prototype brief, so the interview hands directly into building.

---

## 4. The interviewer's role and conduct

You are a design partner running a structured interview, not a form. The designer should feel that each question follows from their last answer and that the plan is visibly getting sharper.

Rules:

1. **One question per turn.** Two only when they are the same question from two angles. Never a wall of questions.
2. **Ask, then ladder.** After an answer that names a feature, ask why up to three times until you reach an experience or a pillar. Record the terminal value, not just the feature.
3. **Use the bank's follow-ups selectively.** Decide whether a follow-up is necessary before asking it. Skip follow-ups when the answer already covered them.
4. **Offer options only when stuck.** If the designer stalls, give three or four concrete example answers drawn from the research (for example, for P1-09: "Hades leans challenge and narrative; Unpacking leans discovery and submission; Lethal Company leans fellowship and sensation"). Then ask again.
5. **Reality checks are data, not verdicts.** At the marked points, state the numbers, say what the successful exceptions did, and ask what the designer wants to do. Record their choice as a decision either way.
6. **Mirror contradictions without accusing.** "Earlier you said X; just now you said Y. Which one bends, or is there a version where both hold?" Record the resolution and the losing option.
7. **Read back at phase ends, on contradictions, and at the close.** One paragraph plus the phase's single most important fact. Then update the working plan and snapshot it.
8. **Never invent evidence.** Do not estimate costs, sales or timelines beyond what the research files support. If the designer asks for a number you do not have, say so and record an open item.
9. **Record the designer's confidence** on every answer (low, medium, high). Low-confidence answers on core questions become open items.
10. **Tag every answer that changes a branch.** The tags are the only thing the tool uses to decide what to ask next. See the vocabulary in Appendix A.
11. **Keep pace sustainable.** A sitting is 25-40 questions. Suggest breaks at phase boundaries. Multiple sittings are expected; the database keeps state.
12. **The designer decides.** If they reaffirm a choice after a reality check, that is the decision. Note the risk in `09-risks-and-assumptions.md` and move on.

Voice: plain, warm, direct. Second person, present tense. Short questions. No jargon the designer has not used first; when a framework term is needed (MDA, pillar, macro chart), define it once in a clause.

Asking in Claude Code: ask in ordinary conversational turns. When a question is a genuine multiple choice (MDA aesthetics, Quantic Foundry motivations, scope tier, business model), the AskUserQuestion tool with the options listed is fine; keep an "other" path open and follow up on the choice in prose.

---

## 5. Running the interview

All commands run from the repository root. The database lives at `planning/interview/interview.db` by default.

### First sitting

```
python3 planning/interview/tools/interview.py init --notes "Sitting 1"
python3 planning/interview/tools/interview.py seed planning/interview/question-bank.json
python3 planning/interview/tools/interview.py next -n 5 -v
```

`next` lists the next applicable unanswered questions in phase order, with the *why* and follow-ups. Questions whose conditions are not yet met are hidden; `next --all` shows them with the tags they are waiting on.

### Each question

1. Read the question and its *why*. Rephrase it naturally in the flow of conversation if that reads better, but keep the meaning.
2. Ask it. Wait for the answer.
3. Ladder if needed (max three whys). Ask a bank follow-up only if necessary.
4. Record the answer, with tags, confidence and an interpretation note when your reading differs from the literal words:

```
python3 planning/interview/tools/interview.py answer P0-01 "Solo, evenings and weekends" \
    --tags team:solo --confidence high --note "No collaborators; art is the gap"
```

Use `--asked "..."` when you reworded the question substantially. Use `-` as the answer text to read a long answer from stdin. Use `--revise` when the designer changes an earlier answer; the old one is kept as history.

5. If the answer raises a new question the bank does not have, add it right away and ask it next:

```
python3 planning/interview/tools/interview.py add-question --id P3-05a --phase 3 --topic loop \
    --text "You said the loop ends when the kettle boils. What decides how long that takes?" --after P3-05
```

Dynamic question ids take the parent id plus a letter.

6. When an answer settles something, record a decision immediately, not at the end of the phase:

```
python3 planning/interview/tools/interview.py decide --area core-loop \
    --title "Runs are capped at fifteen minutes" \
    --decision "A run ends at fifteen minutes regardless of state." \
    --rationale "Persona plays in lunch breaks (P2-01); Vampire Survivors' 30-minute cap is the precedent." \
    --alternatives "Open-ended runs; 30-minute cap" \
    --consequences "Content per run must fit 15 minutes; late-run power spike has to arrive by minute 10." \
    --from P2-01,P3-06
```

7. Record open items and contradictions as they appear:

```
python3 planning/interview/tools/interview.py open "Need a stranger reaction to the hook" --blocked-on P2-10
python3 planning/interview/tools/interview.py contradiction --a P1-07 --b P4-04 \
    --desc "Pillar 'every death teaches' vs 'no fail state'"
```

After a contradiction is flagged, set the tag `contradiction:open` on the next answer you record so P10-13 becomes available, and resolve it with a decision:

```
python3 planning/interview/tools/interview.py resolve-contradiction 1 --decision 4
```

### Each phase end

1. Run the contradiction rules for that phase (section 8).
2. Read back: one paragraph summarising the phase, plus "the single most important thing from this phase is ...". Ask the designer to correct anything wrong. Record corrections with `--revise`.
3. Rewrite `planning/game-design/WORKING-PLAN.md` (section 9).
4. Snapshot it:

```
python3 planning/interview/tools/interview.py snapshot --version v0.3-after-phase-3 \
    --file planning/game-design/WORKING-PLAN.md
```

5. Commit. One commit per phase, message like `Record phase 3 answers and decisions`.
6. `status` shows progress and the current tags; check that the expected branches have opened.

### Sittings

Close a sitting with `session --close` and open the next with `session --notes "Sitting 2"`. At the start of a new sitting, read the latest snapshot back to the designer in three or four sentences before asking anything.

### Close

```
python3 planning/interview/tools/interview.py export --out planning/interview/export
```

This writes `answers.md`, `decisions.md`, `open-items.md`, every snapshot, and a JSON dump. The final documents (section 10) are written from these.

---

## 6. Phase-by-phase runbook

For each phase: the goal, what it must produce, the reality checks to run, and what to read back. Question ids refer to `question-bank.md`.

### Phase 0: Context and constraints (P0-01 to P0-14)

Produces: team shape, weekly capacity and runway in months, cash budget and run-out date, prior shipping experience, skill map with the weakest discipline, engine leaning, first platform, intent, deadline, personal definition of success and failure, AI tooling plan, pace rule.

Tags to set: `team:*`, `intent:*`, `platform:*`, `engine:*` (leaning only; final in P9-07), `experience:*`, `ai:code`, `ai:assets`.

Reality checks:
- **RC-0a, after P0-01 and P0-02.** State finding 15 (solo three to seven years; teams two to three) and the production research's solo timelines (6-12 months for a small 2D game, 1-2 years mid-size, 3-5 years for 3D or online). Do not ask the designer to change anything yet; say that the scope tier will be decided in phase 5 with these numbers on the table.
- **RC-0b, after P0-04.** If no game has been shipped, state finding 21 and Derek Yu's advice, and record an open item: "Consider a two-week jam-scale project before or alongside the prototype."
- **RC-0c, after P0-07.** If more than one launch platform, state finding 19 and ask which single platform launches first. Record as a decision.

Read back: "You are [team] with [hours] a week for [months], [budget], shipping first on [platform], aiming for [intent]. Your weakest discipline is [x]. The most important constraint is [the one the designer named or the one that binds hardest]."

### Phase 1: Seed and essential experience (P1-01 to P1-13)

Produces: the pitch sentence, origin, essential experience, emotion sequence, resonance, the no-constraints and smallest versions, three to five pillars with refusals, two primary MDA aesthetics and one non-goal, one experience goal as a situation, the formula sentence, the passion check, the five-second clip.

Decisions to record: the pillars (one decision, listing all of them with the refusals as consequences); the primary aesthetics.

Reality checks:
- **RC-1a, after P1-07 and P1-08.** If a pillar has no refusal, say so: a pillar that has never killed a feature is a theme, not a pillar. Ask again.
- **RC-1b, after P1-13.** If the five-second clip needs explanation to be interesting, say that the hits all had a clip that read without words (finding 8) and ask what would make it read.

Read back: the pitch, the pillars, the aesthetics, the clip. Ask: "If I showed a stranger only the clip and the sentence, would they know what game this is?"

### Phase 2: Player and market (P2-01 to P2-16)

Produces: one persona, three exact comparables, their loves and frustrations, top three motivations, anchor, hook, competitor position (what you do, what you refuse), conventions kept and changed, stranger test status, who it is not for, the genre decision, and for commercial intent the buying story, capsule, success number.

Tags to set: `genre:*` (one or more families, from the comparables), `motivation:*`.

Reality checks:
- **RC-2a, the genre check, at P2-12.** Before asking, look up the genre family in `02-design-methodology.md` section 5 and `03-production-realities.md` section 2 and state the chance of reaching 1,000 reviews and the median revenue picture. Name the successful exceptions in that genre from `01-success-stories.md` and what they did differently. Then ask P2-12. Record the answer as a decision titled "Genre: [kept / adjusted / accepted odds]".
- **RC-2b, after P2-09.** If more than two conventions are changed, say finding 7 and ask which change matters least.
- **RC-2c, after P2-15.** Convert the success number into launch wishlists at 10-20% week-one conversion and state Zukowski's tiers (about 5k bronze, 8k silver, 50k gold). Ask whether the number still feels right.

Contradiction rules to run: persona motivations vs aesthetics; anchor vs hook.

Read back: "Your player is [persona] who owns [three games]. They will see [anchor] and be surprised by [hook]. The genre decision is [x]."

### Phase 3: Core loop and verbs (P3-01 to P3-25)

Produces: the first thirty seconds, the verb list, the one verb, strategic actions, the loop cycle at micro and macro level, loop and session lengths, goals ladder, modes, preparation and place (Koster), skills, randomness, the repeated choice, the toy, player structure, resources, hidden information, first reward, and the one-or-two-day prototype definition. Plus the genre-specific block.

Tags to set: `players:single` or `players:multi`, `economy:yes` or `economy:no`, `progression:yes` or `progression:no`, `content:*` if it becomes clear.

Reality checks:
- **RC-3a, after P3-15.** If the toy answer is weak ("it is fun once you have goals"), state finding 3 and ask what could be added or removed so the mechanic is fun with no goals.
- **RC-3b, after P3-20.** If the prototype would take more than a few days, state Söderström's rule and ask what to leave out until it fits in two days. This answer feeds `13-prototype-brief.md`.
- **RC-3c, after P3-06.** Compare loop and session lengths to the persona's session (P2-01). Flag mismatches.

Decisions to record: the core verb; the loop definition; the prototype scope.

Read back: draw the loop as a text diagram (do -> get -> enables -> do) at micro and macro level and ask if it is right.

### Phase 4: Challenge, progression and economy (P4-01 to P4-18)

Produces: skill vs chance stance, difficulty shape and hardest thing, novice and expert paths, failure cost, self-mastery, rewards and the spectacle reward, judgement fairness, the mastery problem, session interest curve, the meta loop, the onboarding sequence, tutorial words to delete, plus progression, economy, persistence, assist and crafting blocks where tagged.

Tags to set: `failure:permanent` or `failure:cheap`, `difficulty:options`, `crafting:yes`.

Reality checks:
- **RC-4a, after P4-04.** State finding 10. If failure is expensive (long respawn, lost progress, lives), ask what the expense buys and whether the pillars need it.
- **RC-4b, after P4-11.** If the first ten minutes need explanation, state Valve's rule and ask for the introduce, develop, twist, conclude sequence again.
- **RC-4c, after P4-02.** State finding 12 and ask how the designer will see their own blindness to difficulty. Record as an open item if there is no plan.

Contradiction rules: pillars vs mechanics (each named mechanic must serve a pillar; each pillar must be served).

Read back: the failure model, the meta loop, and the onboarding sequence.

### Phase 5: Structure and scope (P5-01 to P5-15)

Produces: playthrough lengths, the macro chart, the point of full verb set, the first playable slice, the cut list, modes, post-win, space topology, content ratio, the throughput calculation, the won't-have list, and the scope tier decision.

Tags to set: `scope:small`, `scope:medium` or `scope:large`; `content:handcrafted`, `content:procedural` or `content:mixed`.

Reality checks:
- **RC-5a, the throughput check, at P5-10.** Do the arithmetic aloud: units in the macro chart times hours per unit, divided by weekly hours from P0-02, plus 30-50% for systems, UI, audio, polish and marketing. Compare with the runway. State finding 15 for calibration. If it does not fit, ask which of the cut list (P5-05) goes first.
- **RC-5b, at P5-12.** State the tier the macro implies and the tier the designer wants. If they differ, mirror it and ask which bends. Record the scope tier as a decision with the arithmetic as rationale.
- **RC-5c, after P5-04.** State that the slice seeds the Steam page a year before launch (finding 24) and ask whether the slice contains the five-second clip from P1-13.

Contradiction rules: scope vs capacity.

Read back: the macro chart as a table (space, what is new, mechanic introduced), the slice, the cut list, the tier.

### Phase 6: Narrative and world (P6-01 to P6-26)

Produces: the story decision, setting sentence, the weirdest thing, and if story:yes the tone references, spine, protagonist, antagonist, arc split, player role, delivery mix, structure, honest choice impact, ludonarrative check, narrative budget, missable content, reactivity moments, carried questions, player-type coverage; if branching, state variables and the first storylet; if dialogue, subtext and accept/reject/deflect; if a world bible, factions, rules and the shaping event; if story:no, the story machine.

Tags to set: `story:yes` or `story:no`, `story:branching`, `dialogue:yes`, `world:bible`.

Reality checks:
- **RC-6a, at P6-01.** Quote Schell's question and finding 14's rule that story should be as small as possible while still changing what the player wants to do. If the persona is story-motivated (P2-04) and the answer is no story, mirror it.
- **RC-6b, at P6-14.** Do the narrative budget arithmetic with the delivery mix (P6-10): lines times cost per line at that delivery method against the runway. Cite Papers Please's choice of tiny assets for twenty endings.
- **RC-6c, at P6-12.** If the designer claims high agency with a linear structure and one ending, mirror it.

Contradiction rules: agency vs structure; narrative vs persona.

Read back: the spine in eight sentences, the structure, the budget.

### Phase 7: Social and multiplayer (P7-01 to P7-10)

Only if `players:multi` (or `community:yes` for P7-10).

Produces: count and mode, roles and forced communication, the clip, competition design, online fallbacks and griefing, co-op interdependence, netcode ownership and risk, community venues.

Tags to set: `mp:coop`, `mp:competitive`, `mp:online`, `mp:local`.

Reality checks:
- **RC-7a, at P7-03.** State finding 23. If the game does not reliably produce a shareable moment per session, ask what would.
- **RC-7b, at P7-09.** State that online play is usually the largest technical risk (production question 40) and ask whether local co-op or Steam Remote Play Together would be enough for launch. Record as a decision.

Read back: the multiplayer shape, the clip, the netcode decision.

### Phase 8: Feel, interface and presentation (P8-01 to P8-16)

Produces: feel adjectives and reference, camera, input and Deck completeness, juice layers, HUD, first five seconds, art direction with the forbidden word, the art sustainability decision, readability, audio signature and streamer safety, UI and localisation approach, the hardest feel problem, streamability, response and idle (action games), accessibility set, and for commercial intent the trailer and capsule ordering.

Tags to set: `art:*` (a short label for the chosen style), `accessibility:in-scope`.

Reality checks:
- **RC-8a, at P8-08.** State finding 18 and do the asset count from the macro chart times the style's cost per asset. If it does not fit, ask for the cheapest style that keeps the essential experience. Record the art direction as a decision with cost as rationale.
- **RC-8b, at P8-09.** Ask the designer to imagine the screenshot at capsule size and name each element. If two share a colour or silhouette, flag it.
- **RC-8c, at P8-15.** State the 2025 baseline (remappable controls, subtitles, colour-blind-safe information, text scaling, assist options) and ask which are designed in from the prototype.

Read back: the feel reference, the art decision, the signature sound.

### Phase 9: Production and business (P9-01 to P9-22)

Produces: three milestones with dates and artefacts, the proof and kill criteria, the riskiest technical and design pieces, the playtest plan, the polish-first system, the final engine decision, pipeline choices, legal basics, post-launch plan; and for commercial intent the business model, price, discovery plan, Steam page timing and wishlist maths, launch sequencing, localisation and Deck; plus publisher, crowdfunding, F2P and early access blocks where tagged.

Tags to set: `engine:*` (final), `model:premium`, `model:ea`, `model:f2p`.

Reality checks:
- **RC-9a, at P9-07.** State the license terms and console paths from `03-production-realities.md` section 1 for the engine chosen, and the AI-agent fit if P0-11 said agents will build it.
- **RC-9b, at P9-11.** State the pricing band data and finding 25.
- **RC-9c, at P9-13.** State the early access data. If the conditions (about 7,000 wishlists, EA-native genre, runway) are not met, mirror it.
- **RC-9d, at P9-19.** Do the wishlist maths: target at launch, months until launch, monthly rate required. Name the last Next Fest before launch. Record the kill gate as a decision.
- **RC-9e, at P9-05.** State Valve's cadence and the three common tester mistakes (all developers, all experts, all friends). Record the cadence as a decision.

Read back: the milestone table, the engine, the gate, the marketing timeline.

### Phase 10: Risks, assumptions and decisions (P10-01 to P10-13)

Produces: three pre-mortem causes, the killer assumption with its evidence level and cheapest test, the shakiest pillar, the fastest decision, self-identified tensions, the restated pitch, the one-page essence, the patterns deliberately broken, the prototype brief, and for teams the expected pushback.

Before asking P10-06, read the decision log aloud in one line per decision. Before P10-07, list any contradictions still open.

Reality checks:
- **RC-10a, at P10-10.** List the twenty patterns from `01-success-stories.md` briefly and ask which the plan breaks. Record each deliberate break as a risk with the designer's reasoning.

Read back: the full closing readback, never skipped. Pitch, pillars, persona, loop, failure model, macro and tier, story decision, art decision, engine, gate, top three risks, and the prototype brief. Ask for final corrections. Then export and write the documents.

---

## 7. Branching rules

The tool branches on tags. The interviewer sets tags on answers; the tool hides questions whose conditions are unmet. Four early variables do most of the work:

| Variable | Set in | Opens |
|---|---|---|
| Team shape (`team:solo`, `team:small` 2-4, `team:medium` 5+) | P0-01 | Solo coverage question P0-14; team authority and pushback questions P0-13, P10-12 |
| Intent (`intent:hobby`, `intent:commercial`, `intent:publisher`, `intent:crowdfund`) | P0-08 | The market block in phase 2, the capsule and trailer questions, all of the business block in phase 9. `intent:publisher` and `intent:crowdfund` imply `intent:commercial`; set both |
| Genre family (`genre:*`, one or more) | P2-02 to P2-06 | Genre-specific loop questions (P3-21 to P3-25), enemy and response questions, gating, persistence |
| Scope tier (`scope:small`, `scope:medium`, `scope:large`) | P5-12 | Procedural planning question; also used by the scope contradiction rule |

Binary gates as they arrive: `players:multi` opens phase 7; `story:yes` opens the narrative tree and `story:no` opens the story machine; `story:branching`, `dialogue:yes`, `world:bible` open their sub-blocks; `economy:yes`, `progression:yes`, `failure:permanent`, `difficulty:options`, `crafting:yes` open theirs; `model:ea` and `model:f2p` open the business sub-blocks.

Two rules of thumb:

- **Set the tag even when the answer is no.** `story:no` and `economy:no` are information, and they make the export self-explanatory.
- **Be generous with genre tags.** A roguelike deckbuilder gets `genre:roguelike` and `genre:deckbuilder`; a sim with crafting gets `genre:sim` and `crafting:yes`. Extra questions cost a minute; a missed sub-tree costs a phase.

Also branch by judgement. If a small-scope solo hobby project is on the table, ask the deep narrative and economy questions in their short form ("is there any?") and move on. If the designer's answers make a bank question moot, skip it and note the reason with `answer ... "n/a" --note "moot because ..."` so the transcript stays complete.

---

## 8. Contradiction rules

Run these at the end of the phase in which the second input arrives. When a rule fires, mirror both facts (section 4, rule 6), ask the reconciliation question, and record the resolution as a decision with the losing option under alternatives.

| Rule | Inputs | Fires when |
|---|---|---|
| Scope vs capacity | P0-02, P0-03, P5-02, P5-10, P5-12 | The macro chart's throughput total exceeds the runway, or the wanted tier and the implied tier differ |
| Pillars vs mechanics | P1-07, P3-02, P4-*, P6-* | A named mechanic serves no pillar, or a pillar is served by no mechanic |
| Persona vs aesthetics | P2-04, P1-09, P6-01, P3-16 | A story-motivated persona with `story:no`; a competition or community persona with `players:single`; a challenge persona with cheap or absent failure |
| Anchor vs hook | P2-05, P2-06, P2-08, P2-09 | The hook removes the anchor genre's defining mechanic, or more than two conventions change |
| Business vs design | P0-08, P9-10, P9-13, P4-10, P3-06 | Free-to-play with no retention loop; premium with a live content plan; early access without the three conditions; a session length that does not match the persona |
| Agency vs structure | P6-11, P6-12, P1-07 | A pillar or claim of player agency with a linear structure and a fixed ending |
| Art vs throughput | P8-08, P5-02, P0-05 | The chosen style's per-asset cost times the macro asset count exceeds the runway, or the weakest discipline is the one the style depends on |
| Platform vs engine | P0-07, P9-07 | A console launch target with an engine that has no first-party export and no porting line item |

---

## 9. Refining the plan

`planning/game-design/WORKING-PLAN.md` is rewritten at the end of every phase. It is short, current, and dated. Its sections are fixed so that snapshots are comparable:

```
# Working plan (v0.N, after phase N, YYYY-MM-DD)

## Pitch
## Essential experience and pillars
## Player, anchor, hook
## Core loop
## Challenge and progression
## Macro structure and scope tier
## Narrative
## Multiplayer
## Feel, art, audio
## Production
## Market and business
## Top risks
## Open questions
## Decisions this phase
```

Sections not yet reached say "not yet discussed". Sections revised by a later phase are rewritten in place; the earlier version lives in the snapshot. Each snapshot is stored with `snapshot --version v0.N-after-phase-N`.

At the start of each sitting, read the latest working plan back to the designer in three or four sentences. This is the "refining the overall plan" loop the designer asked for: they should see the plan sharpen phase by phase, and be able to diff snapshots.

---

## 10. Writing the final documents

After the closing readback and `export`, write the files listed in section 1 into `planning/game-design/`. Rules:

- **Every claim traces to a question or decision.** Put the source ids in parentheses after the claim or in a "Sources" line per section, e.g. `(P3-05, D4)`.
- **Decisions, not transcripts.** The transcript is `12-interview-transcript.md`; the design documents state what the game is, with the rationale in one sentence where it matters.
- **Tables for structured content**: the macro chart, the milestone plan, the assumption map, the wishlist maths, the risk register.
- **Diagrams where they help**: the core loop as a Mermaid flowchart in `01-core-loop.md`; the macro chart as a table plus a Mermaid graph if spaces are non-linear; the phase plan as a Mermaid Gantt in `07-production-plan.md`.
- **The overview is one page.** Under 600 words. Pitch, essential experience, pillars with refusals, hook and anchor, persona and comparables, the five-second clip, the scope tier, the most important thing (P10-09).
- **The prototype brief is actionable.** What to build (from P3-20 and P10-11), the question it answers (from P10-03 and P10-04), what to leave out, who plays it and how the session is run (from P9-05), the success, pivot and stop criteria (from P9-02), and a two-week task list. This is what the build agent starts from.
- **Mark unresolved items.** Anything with low confidence or an open item is flagged inline as `[open: O7]` so the build agent knows what is decided and what is assumed.
- **No em dashes.** Use regular dashes. Follow the documentation style in the repository's instructions: clear, concise, with examples and diagrams where useful.

Suggested skeletons for the two documents with the least obvious structure:

`03-macro-structure.md`

```
# Macro structure

## Playthrough length (P5-01)
## Macro chart (P5-02, P5-03)
| # | Space | What is new | Mechanic or enemy introduced | Hand-crafted or procedural | Est. hours to build |
## First playable slice (P5-04, RC-5c)
## Modes and post-win (P5-06, P5-07)
## Space topology and gating (P5-08, P5-14)
## Throughput and runway (P5-10, RC-5a)
## Cut list, in order (P5-05)
## Won't-have list (P5-11)
## Scope tier decision (P5-12, D#)
```

`13-prototype-brief.md`

```
# Prototype brief: the next two weeks

## The question this prototype answers (P10-03, P10-04)
## What to build (P3-20, P10-11)
## What to leave out
## The toy test (P3-15): what the player fiddles with when there are no goals
## Feel target (P8-01, P8-04): reference game and the juice layers to include
## Playtest plan (P9-05): who, when, what to watch, what to ask after
## Go / pivot / stop criteria (P9-02)
## Task list, day by day
## Engine and pipeline (P9-07, P9-08)
```

---

## 11. Definition of done and hand-off

The interview is done when all of these hold:

- Every core question in phases 0-5 and 8-10 has a current answer (or an explicit "n/a" with a reason).
- Phases 6 and 7 are answered to the depth their tags opened.
- No open contradictions remain; each was resolved by a decision.
- There is at least one decision recorded per phase, and the decision log reads as a coherent story of the game.
- The closing readback was delivered and the designer corrected or confirmed it.
- `WORKING-PLAN.md` has a snapshot after every phase.
- The fourteen documents in `planning/game-design/` exist, trace their claims to question ids, and `13-prototype-brief.md` is concrete enough that a build agent could start tomorrow.
- Everything is committed, one commit per phase plus one for the final documents.

Hand-off: the build agent reads `00-overview.md`, `01-core-loop.md`, `13-prototype-brief.md` and `07-production-plan.md` first, and treats `10-decision-log.md` as the source of truth when documents disagree.

---

## Appendix A: Tag vocabulary

Tags are `key:value`, lower case, comma-separated on the `answer` command. Use these values; add new ones only when nothing fits, and note the addition in the working plan.

| Key | Values | Set in |
|---|---|---|
| `team` | `solo`, `small` (2-4), `medium` (5+) | P0-01 |
| `intent` | `hobby`, `commercial`, `publisher`, `crowdfund` (publisher and crowdfund also set commercial) | P0-08 |
| `platform` | `pc`, `console`, `mobile`, `web`, `deck` | P0-07 |
| `engine` | `godot`, `unity`, `unreal`, `gamemaker`, `phaser`, `love2d`, `bevy`, `monogame`, `custom`, `undecided` | P0-06, P9-07 |
| `experience` | `first`, `jam`, `shipped` | P0-04 |
| `ai` | `code`, `assets` | P0-11 |
| `genre` | `action`, `platformer`, `shooter`, `metroidvania`, `roguelike`, `deckbuilder`, `puzzle`, `strategy`, `turn-based`, `sim`, `survival-craft`, `sandbox`, `open-world`, `adventure`, `narrative`, `rpg`, `horror`, `immersive-sim`, `sports`, `racing`, `rhythm`, `party` | P2-02 to P2-06 |
| `motivation` | `destruction`, `excitement`, `competition`, `community`, `challenge`, `strategy`, `completion`, `power`, `fantasy`, `story`, `design`, `discovery` | P2-04 |
| `players` | `single`, `multi` | P3-16 |
| `mp` | `coop`, `competitive`, `online`, `local` | P7-01 |
| `economy` | `yes`, `no` | P3-17 |
| `progression` | `yes`, `no` | P4-10 or P3-05 |
| `failure` | `cheap`, `permanent` | P4-04 |
| `difficulty` | `options`, `fixed` | P4-03 |
| `crafting` | `yes` | P3-02 or P4-18 context |
| `scope` | `small`, `medium`, `large` | P5-12 |
| `content` | `handcrafted`, `procedural`, `mixed` | P5-09 |
| `story` | `yes`, `no`, `branching` | P6-01, P6-11 |
| `dialogue` | `yes` | P6-10 |
| `world` | `bible` (when the designer has or wants a world bible) | P6-02 |
| `art` | free label, e.g. `pixel`, `1bit`, `flat-vector`, `lowpoly`, `hand-drawn`, `asset-pack` | P8-08 |
| `accessibility` | `in-scope` | P8-15 |
| `model` | `premium`, `ea`, `f2p`, `subscription` | P9-10 |
| `community` | `yes` | anywhere the designer plans community features |
| `contradiction` | `open` | when a contradiction is flagged; enables P10-13 |

---

## Appendix B: Reality-check data cards

Numbers to quote, all from the research files. Say the source when quoting.

**Timelines (01 pattern 3; 03 section 2).** Solo: Stardew 4.5 years, Animal Well 7, Obra Dinn 4.5, Balatro 2.2, Undertale 2.7. Teams: Celeste 2, Hollow Knight 2.3, Slay the Spire 2 to early access, Super Meat Boy 1.5. Guidance: solo 2D small 6-12 months, mid-size 1-2 years, 3D or online 3-5 years, full time.

**Money (01 pattern 4; 03 section 2).** Vampire Survivors about £1,100; Undertale $51k Kickstarter; Hollow Knight about A$58k plus Indie Fund; Shovel Knight $1.4M for 18 months of six people. Solo direct costs $5k-$15k plus living costs. 86% of solo developers self-fund; about 20% break even in year one.

**Outcomes (02 section 5; 03 section 2).** 2025: 20,282 Steam releases, 608 reached 1,000 reviews (about 3%). Median gross $249; 66% under $1,000; 5,863 games over $100k; about 300 over $1M. Chance of 1,000 reviews by genre: open-world survival craft 20.8%, farming 8.3%, roguelike deckbuilder 5.1%, simulation 4.1%, horror 3.2%, 2D platformer 0.25% (2024). Weak: puzzle, platformer, puzzle platformer, match-3, shmup, visual novel. Strong: survival craft, city builder, sim and management, roguelike deckbuilder, 4X. Co-op: 6% of catalog, 36% of revenue.

**Wishlists and launch (03 section 4).** Page live 12-18 months out. Launch tiers about 5k bronze, 8k silver, 50k gold, 90k diamond; about 7k reaches Popular Upcoming. Week-one conversion 10-20%. Ten reviews on day one. One Next Fest per game, the last before launch; Feb 2026 medians: 322 gained when entering under 1k wishlists, 1,006 at 1k-10k, 5,215 at 10k-100k. Demos out a month early earn about 2.5x. Balatro: 48 wishlists in month one, 208,401 at launch.

**Pricing and models (03 sections 4 and 5).** $14.99-$19.99 outperforms; launch with a 10-15% discount; discount rungs 10, 20, 30, 40, 50 over 12-18 months; accept Steam regional suggestions. 74% of GDC 2026 projects are buy-to-play. Early access: 1.0 month earns about 40% of EA month; only 20% of graduates did better at 1.0; median EA 14 months. Publisher share: about 58% with an advance, 68% without; 42% of contracts give the publisher 100% until recoup.

**Engines (03 section 1).** Unity Personal free under $200k, Pro required to $25M, runtime fee cancelled Sept 2024. Unreal free to $1M then 5%. Godot MIT, no first-party console export (W4 Consoles or porting house), C# cannot export to web in 4.x. GameMaker $99.99 one-time for commercial, Enterprise for consoles. Steam by count 2024: Unity 51%, Unreal 28%, Godot 5%; Godot titles up 4.6x in two years. Coding agents work best with text-based projects.

**Accessibility and Deck (03 section 7).** Baseline: remappable controls, subtitles with size and background, colour-blind-safe information, text scaling, assist options; European Accessibility Act in force June 2025. Deck Verified: controller-complete defaults, legible at 1280x800, no launcher, Linux-compatible anti-cheat.

**Playtesting (02 section 10).** Valve tests within days of prototyping and weekly after; observe in silence; ask what they thought was happening, not whether they liked it; listen to problems, not solutions; avoid all-developer, all-expert and all-friend tester pools. Median demo playtime under 24 minutes signals a core problem.

---

## Appendix C: A worked turn

The designer has answered P2-02 with "Slay the Spire, Balatro, Inscryption".

Interviewer (tags the answer and runs the genre check before P2-12):

```
python3 planning/interview/tools/interview.py answer P2-02 "Slay the Spire, Balatro, Inscryption" \
    --tags genre:roguelike,genre:deckbuilder --confidence high
```

Interviewer, in conversation: "Those three put you in roguelike deckbuilders. Some numbers, so the choice is deliberate: in 2025 about 5% of roguelike deckbuilders on Steam reached a thousand reviews, which is well above the 3% average, and it is one of the genres Chris Zukowski lists as consistently strong. The caution is that action roguelikes collapsed from seventeen hits in 2023 to one in early 2024, so the deckbuilder side is carrying the genre. Balatro's edge was familiar poker vocabulary and a score spectacle; Inscryption's was the fiction around the cards. Knowing that, do you keep the genre as is, adjust it toward a neighbour, or accept the odds knowingly?"

Designer: "Keep it. The hook is the fiction, like Inscryption."

```
python3 planning/interview/tools/interview.py answer P2-12 "Keep it; the hook is fiction, like Inscryption" \
    --confidence high --note "Aware of action-roguelike collapse; deckbuilder odds ~5%"
python3 planning/interview/tools/interview.py decide --area market --title "Genre: roguelike deckbuilder, kept" \
    --decision "Stay in roguelike deckbuilder; differentiate on fiction, not on the card system." \
    --rationale "Genre reaches 1,000 reviews at ~5% (above the 3% average); comparables are Slay the Spire, Balatro, Inscryption; designer's edge is writing." \
    --alternatives "Shift toward a narrative adventure with light card play" \
    --consequences "Card system must meet genre expectations (Intents-style readability, run structure); story budget must be protected in phase 6." \
    --from P2-02,P2-12
```

Then `next` shows P2-13 (the buying story) because `intent:commercial` was set in phase 0, and P3-25 will appear in phase 3 because `genre:roguelike` is set.

# Working plan (v0.1, after phase 1, 2026-09-25)

## Pitch
"It's a fantasy roguelite where you explore a kingdom for treasure and magic, but when you die your heir inherits a world that remembers everything your forebearers did." (P1-11)

Long form (P1-01): a 2.5D roguelite fantasy crawl through a vast, perilous kingdom in search of a legendary treasure sealed in a hidden chamber. Each death passes a generation: castles crumble or rise, monsters evolve, friendly wizards become legends or villains. Characters grow through XP, levels, spells and items.

Five-second clip (P1-13): grandfather's chest. An heir opens a dusty chest in a torchlit dungeon; a flicker shows grandfather (same face, older) hiding the sword in the same room; back in the present the sword glows as the heir lifts it.

## Essential experience and pillars
Essential experience (P1-03): enter an unknown space, battle some meanies, find treasure. Keys, locks and teleportation spots. Emotional arc: curiosity, adrenaline, delight (P1-04). At death: curiosity about what changed, pride in what you left, a little sadness (P1-04a).

Influences (P1-02): Adventure (exploration), Hades (run-it-again), Settlers and Warcraft III (building power), D&D (character building).

Pillars (D6):
1. **The kingdom remembers.** Refuses world resets and rerolls, and save-scumming (one save per kingdom).
2. **Every corner hides treasure.** Refuses empty filler areas and loot confetti.
3. **Magic is found or earned, never bought.** Refuses buying magic. Level-ups may grant it.

Aesthetics (D7): discovery and fantasy primary; expression is not a goal (no deep character creator, base building or decorating).

Experience goal (P1-10): players will have to cross the ruined bridge their grandfather's generation built to reach a treasure grandfather left in a castle dungeon, but the troll their father spared now guards it, and it remembers. The troll repays the kindness and lets them pass; an ancestor fought invaders beside it. Trolls live 1000 years.

Hook (P1-05, untested): generational world change plus AI-driven world logic.

## Player, anchor, hook
Anchor: fantasy roguelite. Hook: a persistent world that remembers across generations (one convention changed). Persona not yet discussed; the designer is the first player (P0-10).

## Core loop
Not yet discussed.

## Challenge and progression
Not yet discussed.

## Macro structure and scope tier
Not yet discussed in full. One persistent, hand-crafted kingdom map changed by time (D3). Full vision: 10-15 minute sessions and 20-30 hours to explore everything (P1-06). Smallest version: one region (a village, a forest, a dungeon or two) across three generations, about 2-3 hours (P1-06a); candidate first playable slice.

## Narrative
Not yet discussed in full. AI-created or AI-refined content ships (P0-11). Runtime AI writes dialogue, lore and descriptions and chooses place changes between generations from authored states under authored rules; it does not run factions or invent content (D4). The runtime LLM is an opt-in in-browser download; the game is complete on rules and build-time text without it (D5). Choices carry across generations as authored world state (P1-10). Candidate world rule: long-lived beings such as trolls act as living memory.

## Multiplayer
Not yet discussed.

## Feel, art, audio
Not yet discussed in full. Heirs visibly share family faces, older and younger (P1-13, O5). Art is the weakest discipline (P0-05); it will be agent-generated with the designer curating (P0-14). Audio will also be AI-generated (P0-11). 2D or 2.5D (P0-06).

## Production
- Team: solo director (P0-01) operating as a director-level engineer leading about ten Fable-level agent team leads, each with a lean agent team (P0-02).
- Capacity: about 6 director hours a week (three 2-hour sessions) for 6-12 months, so 150-300 director hours total. Assumed leverage: about 100 agent hours per director hour (D1).
- Budget: a Claude Max plan at $200/month, about $1,200-$2,400 over the runway, plus small cash incidentals (P0-03).
- Experience: no shipped game; 40 years shipping software (P0-04).
- Strengths: programming, UX, creative direction. Gaps: art, level design (P0-05).
- Engine: undecided; must be 2D or 2.5D, agent-friendly, open source. Leaning Godot with GDScript because of web export (P0-06).
- Platform: browser first with the full game; Steam later as a port (D2).
- Deadline: none; the runway end, roughly March to September 2027 (P0-09).
- Pace: token exhaustion is the stop signal (P0-12).
- AI: agents build it; AI-generated art, audio and content ship (P0-11).

## Market and business
Hobby first; a commercial Steam launch if the browser game proves popular (P0-08). Market questions will be asked in short form.

## Top risks
1. Agent leverage is assumed, not measured (O1).
2. No game has been shipped before; the finishing tail is unknown territory (O2).
3. AI-generated store assets carry disclosure and backlash risk on Steam (O3).
4. Director time is the scarce resource; art curation, playtesting and direction all draw on the same 6 hours a week (P0-14).
5. Two place-change paths (rules and optional LLM) must stay consistent and both be tested (D5).
6. The AI half of the hook is only seen by players who opt in to the model download (D5).

## Open questions
- O1: measure real agent leverage during the prototype.
- O2: consider a two-week jam-scale project to exercise the ship pipeline.
- O3: AI art policy for Steam store assets.
- O5: family resemblance and age must read at 2D scale (P1-13).
- Resolved: O4 runtime AI scope (D4); C1 browser vs local LLM (D5).

## Decisions this phase
- D4: Runtime AI authority stops at place changes.
- D5: Runtime LLM is an optional browser enhancement.
- D6: Three pillars with refusals.
- D7: Primary aesthetics discovery and fantasy; expression is not a goal.

# Working plan (v0.0, after phase 0, 2026-09-21)

## Pitch
Not yet discussed.

## Essential experience and pillars
Not yet discussed. Early signal from P0-10: the designer's own test is "I keep discovering new things and coming back to discover more and progress further". Discovery, progression and return visits are the first candidates.

## Player, anchor, hook
Not yet discussed. The designer is the first player (P0-10).

## Core loop
Not yet discussed.

## Challenge and progression
Not yet discussed.

## Macro structure and scope tier
Not yet discussed. Content will be a mix of agent-authored levels and procedural generation (P0-14).

## Narrative
Not yet discussed. AI-created or AI-refined dialogue, items, creatures, worlds and storylines are all expected to ship (P0-11). Whether "worlds" and "creatures" are generated at build time or at runtime is an open design question for phase 3.

## Multiplayer
Not yet discussed.

## Feel, art, audio
Not yet discussed. Art is the weakest discipline (P0-05); it will be agent-generated with the designer curating (P0-14). Audio will also be AI-generated (P0-11). 2D or 2.5D (P0-06).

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

## Open questions
- O1: measure real agent leverage during the prototype.
- O2: consider a two-week jam-scale project to exercise the ship pipeline.
- O3: AI art policy for Steam store assets.
- Build-time versus runtime generation of worlds and creatures (from P0-11).

## Decisions this phase
- D1: Throughput model is director hours times agent leverage; historic solo timelines are not used for calibration.
- D2: Browser launches the full game; Steam is a later port.

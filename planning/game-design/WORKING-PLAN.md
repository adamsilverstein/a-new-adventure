# Working plan (v0.2, after phase 2, 2026-10-28)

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
- Persona (P2-01): roguelite regular, 25-40, owns Hades, Rogue Legacy and Dead Cells, follows streamers. 30-60 minute sittings of 3-4 chained 10-15 minute runs (D8), 6-10 hours a week. Motivations: challenge, power, discovery (P2-04); challenge serves discovery (D9).
- Comparables: Hades for gameplay feel (P2-02); visual comparable deferred to phase 8 (O6). Loves Hades' combat rhythm; tires of a world that never changes, since Hades tells its story in dialogue, not the world (P2-03).
- Closest competitor: Rogue Legacy, accepted on suggestion, not well known to the designer (P2-07, O7). Refused from it: the side-on platformer view and the forgetful castle (P2-08).
- Anchor (P2-05): roguelite combat in a fantasy dungeon; tags Roguelite, Action RPG.
- Hook (P2-06): "the kingdom remembers". Runtime AI is transformative only for opted-in players (D10). Untested on strangers (P2-10, O8).
- Conventions (P2-09): kept death ends the run, angled Hades-rhythm combat, XP/levels/spells/items, meta progression, fantasy dungeon crawl. Changed two: a persistent world that remembers, and continuity through the family line.
- Not for (P2-11): the player who wants to hand-tune builds. Growth is automatic; power comes from found magic items that stack across runs and generations (D11). Hades-style boon picks deferred (O9).
- Genre (D12): kept, odds accepted. Action roguelikes are crowded (17 hits in 2023, 1 in H1 2024); Hades is the bar.
- Buying story (P2-13): bought Hades 2 on Steam as a sequel; liked that it ran on Mac. A first game has no studio anchor; discovery must come from streamers or clips.
- Capsule deferred to phase 8 (O10).
- Success (P2-15): the designer enjoys it and keeps coming back; port to Steam when it feels ready; any Steam sales count. No wishlist target.

## Core loop
Not yet discussed (phase 3 next). Constraint from D11: the per-run decisions come from movement, combat and exploration, not build choices.

## Challenge and progression
Not yet discussed in full. Automatic growth plus found magic items that stack across runs and generations (D11); stacking power needs a counterweight in phase 4.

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
- Engine: leaning Three.js, rendered from an angle (pseudo-3D), revised at P2-08. It is a renderer, not an engine: physics, audio, UI, level tooling and the Steam wrapper are still to choose. Final at P9-07.
- Platform: browser first with the full game; Steam later as a port (D2).
- Deadline: none; the runway end, roughly March to September 2027 (P0-09).
- Pace: token exhaustion is the stop signal (P0-12).
- AI: agents build it; AI-generated art, audio and content ship (P0-11).

## Market and business
Hobby first; port to Steam when the designer feels it is ready, any sales count (P0-08, P2-15). Detailed business questions (model, price, early access, wishlists, localisation, trailer) are skipped until the port (D13).

## Top risks
1. Agent leverage is assumed, not measured (O1).
2. No game has been shipped before; the finishing tail is unknown territory (O2).
3. AI-generated store assets carry disclosure and backlash risk on Steam (O3).
4. Director time is the scarce resource; art curation, playtesting and direction all draw on the same 6 hours a week (P0-14).
5. Two place-change paths (rules and optional LLM) must stay consistent and both be tested (D5).
6. The AI half of the hook is only seen by players who opt in to the model download (D5, D10).
7. Crowded action-roguelike genre with Hades as the bar (D12).
8. No outside signal gates the Steam port; the hook is untested on strangers (P2-15, O8).
9. Power stacking across generations could flatten challenge (D11).

## Open questions
- O1: measure real agent leverage during the prototype.
- O2: consider a two-week jam-scale project to exercise the ship pipeline.
- O3: AI art policy for Steam store assets.
- O5: family resemblance and age must read at 2D scale (P1-13).
- O6: name the visual/setting comparable.
- O7: play or watch Rogue Legacy; look up its sales.
- O8: stranger-test the hook with three roguelite players.
- O9: revisit offered-power choices after the prototype.
- O10: design the Steam capsule (phase 8).
- Resolved: O4 runtime AI scope (D4); C1 browser vs local LLM (D5); C2 AI hook vs D4/D5 scope (D10).

## Decisions this phase
- D8: Runs are 10-15 minutes, chained 3-4 per sitting.
- D9: Challenge serves discovery.
- D10: Transformative AI is the opt-in layer, not the baseline.
- D11: Automatic growth; power comes from found items that stack across runs.
- D12: Genre kept, odds accepted.
- D13: Trim the business questions; prioritise the prototype.

# Working plan (v0.3, after phase 3, 2026-10-28)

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
Designer directive: the game must be SUPER FUN, proven by play, not asserted (O11).

- Single player against the world (P3-16). Core verb: **explore** (D14). Verbs: move and dash, attack and cast found spells, interact (chests, doors, keys, levers, teleport spots, and talking, D16) (P3-02).
- Toy (P3-15): dash and smash. Dashing through rooms, pots and crates bursting into loot, kicking doors open.
- First 30 seconds (P3-01): a 3-second generation card, then the heir walks out of the family house with control at once. First reward (P3-19): the inherited chest, opened within 30 seconds, holding an ancestor's item that works immediately.
- The loop (D15):

```
Room (30-90 s):   enter -> fight or solve -> loot -> open the way on -> next room
Run (10-15 min):  leave home -> read what changed -> push deeper -> push on or bank? -> die (or bank home)
Generation:       death -> heir inherits banked items and deeds -> kingdom shifts state -> next run
Goal:             gather key pieces from each region -> break the seals -> the sealed treasure
```

- Run shape (P3-25): 0-3 min home and village, 3-10 min a region, 10-15 min push-or-bank climax near a guardian or seal. Sitting: 3-4 runs (P3-06).
- Repeated choice (P3-14): push on or bank it. Strategic action (P3-04): route for the bank. Preparation (P3-10): read what changed and route; knowledge, not loadout.
- Scarce resources (P3-17): health and carried, unbanked loot. No managed economy.
- Dominant skill (P3-12): memory of the persistent map and reading what changed; combat timing second.
- Place (P3-11): generational terrain changes tactics (collapsed bridge, flooded hall, rebuilt wall).
- Randomness (P3-13): fills, not layout. Enemy mixes, drops and which authored state a place moves to.
- Hidden (P3-18): changes are unseen until visited; the player remembers what NPCs forgot, except long-lived witnesses.
- Enemies, first region (P3-22): melee rusher, ranged caster, tank, swarm, and one remembering guardian.
- Modes (P3-09): about 95% play; a map that remembers each generation's finds; a family tree or chronicle between runs.

## Prototype (D17)
Two days, Three.js angled greybox: village plus about 8 rooms; move, dash, attack, smash; 2 enemy types; chests. On death, the heir opens the inherited chest and 2-3 rooms have changed. Out: spells, the guardian, runtime AI, art, audio, map and tree screens.
- Go: players dash-smash for fun unprompted and start a second run to see what changed.
- Pivot: only one of the two lands.
- Stop: neither does.
- Also the first measure of agent leverage (O1).

## Challenge and progression
Not yet discussed in full (phase 4 next). Push-or-bank needs a death rule for carried loot. Automatic growth plus found magic items that stack across runs and generations (D11); stacking power needs a counterweight in phase 4.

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
- O11: prove the game is super fun through play, with strangers, before building content.
- Resolved: O4 runtime AI scope (D4); C1 browser vs local LLM (D5); C2 AI hook vs D4/D5 scope (D10); C3 no talk verb vs the remembering troll (D16).

## Decisions in phases 2 and 3
- D8: Runs are 10-15 minutes, chained 3-4 per sitting.
- D9: Challenge serves discovery.
- D10: Transformative AI is the opt-in layer, not the baseline.
- D11: Automatic growth; power comes from found items that stack across runs.
- D12: Genre kept, odds accepted.
- D13: Trim the business questions; prioritise the prototype.
- D14: Core verb: explore.
- D15: Loop: rooms inside runs inside generations.
- D16: Talking is an interaction, not a verb.
- D17: Prototype: the toy plus one generation.

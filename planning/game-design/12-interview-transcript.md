<!-- Generated from interview.db by interview.py export on 2026-10-28. Regenerate rather than edit. -->

# Interview transcript (current answers)


## Phase 0: Context and constraints

_Who is building this, with what time, money, skills, tools and intent. Sets the scope tier and the branches for everything after._


### P0-01 (team)

**Q:** Who is making this game: just you, or a team? If a team, who does what?

**A** _(confidence: high)_: Just me, solo.

Tags: `team:solo`


### P0-02 (capacity)

**Q:** How many hours per week can the project realistically get, and for how many months? Count the hours you actually have, not the ones you wish you had.

**A** _(confidence: high)_: Six hours a week of director time (three 2-hour sessions) for 6-12 months. Operating model: director-level engineer leading ~10 Fable-level agent team leads, each with a lean team of 4-10 agent engineers, designers, QA and UX. Two director hours yield 200+ agent engineering hours. Historic solo timelines are not a fair comparison.

Tags: `ai:code`

> Interviewer note: Runway: 6-12 months, so roughly 150-300 director hours total. No hard kill date given yet; will revisit at P0-09.


### P0-03 (budget)

**Q:** What cash budget exists, if any, and what must it cover: living costs, assets, contractors, tools, the Steam fee, marketing?

**A** _(confidence: high)_: Nearly full use of a Claude Max plan at $200/month (about $1,200-$2,400 over 6-12 months) plus small cash items as needed: Steam fee, asset packs, fonts, small audio commissions. No living costs to cover.

> Interviewer note: Budget: tokens plus low hundreds of dollars in incidentals. No run-out date; a day job funds it.


### P0-04 (experience)

**Q:** Have you shipped a game before, of any size, including jam games? What was it, and what did finishing it teach you?

**A** _(confidence: high)_: Has worked on games and written full games that never shipped, long ago; designer considers the reasons not relevant now. Has shipped and not shipped other software products over a 40-year career.

Tags: `experience:first`

> Interviewer note: Declined to discuss why earlier games did not ship. Not pressed.


### P0-05 (skills)

**Q:** Which of these can you do yourself today: programming, 2D art, 3D art, animation, audio, writing, level design, UI? Which is weakest?

**A** _(confidence: high)_: Strongest: programming, UX and creative direction. Wants help with art and level design. Animation and audio not mentioned.

> Interviewer note: Weakest discipline: art (with level design second). Source of help not yet chosen: AI generation, asset packs, commission, or a style that minimises art. Feeds RC-8a art sustainability decision.


### P0-06 (engine)

**Q:** Do you already have an engine or toolset in mind, and how experienced are you with it? If undecided, what matters most: 2D or 3D, web export, console path, license risk, or AI-agent friendliness?

**A** _(confidence: medium)_: Leaning Three.js: web-native, rendered from an angle (pseudo-3D / 2.5D). Requirements unchanged: 2D or 2.5D, agent-friendly, open source.

Tags: `engine:threejs`

> Interviewer note: Revised from undecided (Godot leaning) at P2-08. Three.js is MIT and text-only, which suits agents and browser-first (D2). It is a renderer, not an engine: physics, audio, UI, scene tooling and the Steam wrapper must be chosen or built. Final at P9-07.


### P0-07 (platform)

**Q:** What is the first platform you will ship on, and is any other platform a must-have at launch rather than a later port?

**A** _(confidence: high)_: Browser is the launch platform and carries the full game. Steam is a later port.

Tags: `platform:web`, `platform:pc`

> Interviewer note: Web first. Constrains engine (Godot GDScript or a JS engine like Phaser), asset sizes, load time, save storage, and the business model (browser games are usually free or itch-hosted; Steam port is where premium pricing would apply).


### P0-08 (intent)

**Q:** Is this a hobby project, a commercial release, a publisher pitch, or a crowdfunding campaign? What would make you change that answer?

**A** _(confidence: high)_: A hobby first; then maybe a commercial launch (the Steam port) if the browser game proves popular.

Tags: `intent:hobby`, `intent:commercial`

> Interviewer note: Primary intent hobby. Commercial tag set as well so the market and business questions stay available; they will be asked in short form and the Steam port is the commercial trigger.


### P0-09 (deadline)

**Q:** Is there a hard deadline, external or self-imposed? What actually happens if you miss it?

**A** _(confidence: high)_: No hard deadline; the runway end (6-12 months from start) is the deadline.

> Interviewer note: Soft deadline: about March to September 2027 given a late September 2026 start. Milestones in phase 9 will need self-imposed dates.


### P0-10 (success)

**Q:** Write down, now, what success looks like for you personally and what failure looks like. Not only sales: skills, reputation, fun, a second game.

**A** _(confidence: high)_: Success: the game is fun to play and I want to play it myself. I keep discovering new things and keep coming back to discover more and progress further.

> Interviewer note: Failure, by implication: the designer stops coming back. First signal of the essential experience: discovery plus progression plus return visits. Persona may be the designer. Minimum outcome for a second game not stated.


### P0-11 (ai)

**Q:** How much of the building will be done with AI coding agents, and will anything AI-generated ship inside the game (art, audio, text)? Steam requires disclosure of shipped generative content, not of coding tools.

**A** _(confidence: high)_: Yes. AI-generated art and audio will ship, as will AI-created or AI-refined dialogue, items, creatures, worlds and storylines. Every content type includes some element of AI creation or refinement.

Tags: `ai:code`, `ai:assets`

> Interviewer note: Full AI content pipeline. Steam disclosure required for the port. Store-asset (capsule) policy not separately stated; backlash risk to log in 09-risks. Possibly generative content at runtime too (worlds, creatures), which would be a design feature, not only a pipeline; clarify in phase 3 or 5.


### P0-12 (health)

**Q:** What is your rule for a sustainable pace: maximum hours, mandatory breaks, and the signal that tells you to stop for a while?

**A** _(confidence: medium)_: The stop signal is running out of tokens; the plan's usage cap is the natural pace limiter.

> Interviewer note: No explicit rule on director hours; the 6 hours/week from P0-02 is the implicit cap. Token exhaustion is an external limit, not a health rule; low risk given day-job structure.


### P0-14 (skills)

**Q:** Which disciplines will you not do yourself, and how will each be covered: contractors, asset packs, a collaborator, generated assets, or a style that avoids the need?

**A** _(confidence: high)_: Art: agent-generated with the designer curating. Level design: agent-authored levels mixed with procedural generation.

Tags: `content:mixed`

> Interviewer note: Cost is tokens, already in budget. Curation time comes out of the 6 director hours a week; art review will compete with playtesting. Hand-crafted-inside-procedural matches research 01 pattern 14.


## Phase 1: Seed and essential experience

_The one-sentence game, the essential experience, three to five pillars and the primary aesthetics. Everything later is tested against these._


### P1-01 (pitch)

**Q:** In one or two sentences, what is the game? Aim for something easy to explain, plus a twist.

**A** _(confidence: high)_: A 2.5D roguelite fantasy crawl through a vast, perilous kingdom in search of a legendary treasure sealed in a hidden chamber. Twist: every time you die, a generation passes. Castles crumble or rise, monsters evolve, friendly wizards become legends or villains, and the world you return to is shaped by what your last life left behind. Your character improves over time with experience points, levels, spells and items.

Tags: `genre:roguelike`, `genre:rpg`, `progression:yes`

> Interviewer note: Hook is generational world persistence: death advances the world state and the next life inherits it. Character progression via XP, levels, spells, items. 'Crawl' plus 'kingdom' suggests dungeon crawl inside an overworld; clarify topology in phase 5.


### P1-02 (origin)

**Q:** Where did this idea come from: a game you played, something from your life, a 'what if', a mechanic, a picture in your head?

**A** _(confidence: high)_: Drawn from past favorites: Hades (run-it-again fun), The Settlers / Warcraft 3 (build-your-power feel), the original Adventure (exploration), D&D (character building).

Tags: `origin:influences`, `ref:hades`, `ref:settlers`, `ref:warcraft3`, `ref:adventure`, `ref:dnd`

> Interviewer note: Four candidate pillars: replayable runs, growing power/holdings over time, exploration of a mysterious world, character building. Settlers/WC3 power is base/economy power, not just character stats; possible link to the generational world twist (building persists across deaths?). Probe in P1-03.


### P1-03 (experience)

**Q:** What experience do you want the player to have? What is essential to that experience, the part that must survive every cut?

**A** _(confidence: high)_: The adrenaline of entering an unknown space, battling some meanies, then finding a reward (treasure); or exploring a castle and finding treasure. Keys and locks. Teleportation spots.

Tags: `pillar:exploration`, `pillar:discovery-reward`, `loop:enter-fight-reward`

> Interviewer note: Essential experience = the Adventure-derived loop: unknown space -> tension/combat -> reward. Exploration is the surviving pillar; Hades/Settlers/D&D appear to be supporting layers. Keys/locks and teleporters point to Metroidvania-style gating and spatial secrets. Emotional arc implied: apprehension -> adrenaline -> relief/delight.


### P1-03a (world-persistence)

**Q:** When you start a new run, how familiar should the kingdom feel: same map changed by time, fresh procedural, or a mix?

**A** _(confidence: high)_: Same map, changed by time.

Tags: `world:handcrafted-persistent`, `structure:generational-map`


### P1-04 (emotion)

**Q:** Which emotions should the player feel most often, and in what order across a single session?

**A** _(confidence: high)_: Curiosity, then adrenaline, then delight at the treasure.

Tags: `emotion:curiosity`, `emotion:adrenaline`, `emotion:delight`

> Interviewer note: Emotional arc maps 1:1 onto the P1-03 loop (unknown space -> fight -> reward). Did not name the 'tell a friend' emotion. Death/generation-jump emotion not yet covered; asked as P1-04a.


### P1-04a (emotion)

**Q:** When your character dies and the kingdom jumps a generation, what should the player feel in that moment?

**A** _(confidence: high)_: Curiosity about what changed, and pride in what they left, plus a bit of sadness at ending the last run.

Tags: `emotion:legacy-pride`, `emotion:bittersweet`, `mechanic:legacy`

> Interviewer note: Pride in what they left implies the player's actions in a run must visibly persist into the next generation (a legacy mechanic). This is where the Settlers/WC3 build-your-power influence lands: power accumulates in the world, not only in the character. Sadness means characters should feel individual enough to miss (D&D influence).


### P1-05 (resonance)

**Q:** When you describe the game to people, which single idea gets them excited? Which idea makes their eyes glaze?

**A** _(confidence: medium)_: Not told anyone yet. Expected hook: the generational world change, plus AI-based world logic. Wants the story's evolution to be AI-driven at runtime, a novel feature, using local LLM models expected to be good enough by release.

Tags: `hook:generational-change`, `hook:ai-world-logic`, `tech:runtime-llm`, `tech:local-llm`

> Interviewer note: Untested hook (no audience yet). Runtime local-LLM story evolution is a major new technical pillar. Interacts with D2 (browser first): in-browser LLMs mean large model downloads and WebGPU requirements. Interacts with D3: AI could generate the per-generation world changes, cutting authored content cost, but also risks incoherence with keys/locks puzzles.


### P1-05a (resonance)

**Q:** Where does the runtime AI's authority end? (1) words only: dialogue, lore, descriptions; (2) also changes places within authored rules; (3) also drives factions and characters over generations; (4) invents new content: places, creatures, quests.

**A** _(confidence: medium)_: Level 2: the AI writes words (dialogue, lore, descriptions) and decides how places change between generations, but only by choosing from authored states and rules.

Tags: `ai-runtime:places`

> Interviewer note: Factions/characters and invented content are out of runtime AI scope. Keeps keys/locks/teleporters consistent because the AI selects among authored states.


### P1-06 (scope)

**Q:** If you had no constraints at all, what would this game be? Now: what is the smallest version that still feels like that?

**A** _(confidence: medium)_: Unsure how to frame it. Wants a fun 10-15 minute session whenever you sit down, and enough richness for 20-30 hours before you've explored all the parts.

Tags: `session:short`, `playtime:20-30h`

> Interviewer note: Gave the full-vision end (session length plus total content). Smallest version not yet named; asking as P1-06a. 20-30 hours of exploration content is a mid-size scope, to be checked against throughput in phase 5 (RC-5a).


### P1-06a (scope)

**Q:** What is the smallest version that still delivers a fun 10-15 minute session with the generational change and discovery?

**A** _(confidence: medium)_: One region of the kingdom (a village, a forest, a dungeon or two) across three generations; about 2-3 hours to see everything.

Tags: `scope-min:one-region`

> Interviewer note: Picked from offered options. Runtime LLM not part of the minimum; consistent with D5 (optional enhancement). Candidate for the first playable slice (P5-04).


### P1-07 (pillars)

**Q:** Name three to five pillars: the elements or feelings the game is about, each as a short catch-phrase (Subnautica: 'Thrill of the unknown'; Klei: 'Embrace punishing').

**A** _(confidence: medium)_: Pillars: 1 'The kingdom remembers'; 2 'Every corner hides treasure'; 3 'Magic is found or earned, never bought'.

Tags: `pillar:kingdom-remembers`, `pillar:corner-treasure`, `pillar:magic-found`

> Interviewer note: Pillar 3 reworded after P1-08: leveling up may grant magic; buying may not.


### P1-08 (pillars)

**Q:** For each pillar, name one thing you would refuse to add because it violates it.

**A** _(confidence: high)_: The kingdom remembers: no world reset or reroll, and no save-scumming (one save per kingdom). Every corner hides treasure: no empty filler areas and no loot confetti. Magic is found or earned, never bought: no buying magic.

Tags: `economy:no-magic-shop`, `failure:permanent`

> Interviewer note: RC-1a passes: every pillar has a named refusal. One save per kingdom makes generational outcomes permanent.


### P1-09 (aesthetics)

**Q:** Of the eight MDA aesthetics (sensation, fantasy, narrative, challenge, fellowship, discovery, expression, submission), which two are primary and which one is explicitly not a goal?

**A** _(confidence: high)_: Primary: discovery and fantasy. Not a goal: expression.

Tags: `aesthetic:discovery`, `aesthetic:fantasy`, `nongoal:expression`

> Interviewer note: Challenge and narrative are secondary, not excluded. Expression as non-goal cuts deep character customization, base building and decorating; watch the Settlers/Warcraft influences (P1-02) for building creep.


### P1-10 (experience)

**Q:** Write one player experience goal as a situation, not a feature: 'players will have to ... but ...'.

**A** _(confidence: high)_: Players will have to cross the ruined bridge their grandfather's generation built to reach a great treasure their grandfather left in a castle dungeon, but the troll their father spared now guards it, and it remembers. The troll remembers the kindness and lets you pass; perhaps an ancestor fought invaders alongside it. Trolls live 1000 years.

Tags: `reactivity:cross-generation`, `world:long-lived-witnesses`

> Interviewer note: Kindness is repaid, not punished. Long-lived beings (trolls at 1000 years) act as living memory across generations: a cheap, readable way to show 'the kingdom remembers'. Candidate world rule for phase 6.


### P1-11 (pitch)

**Q:** Finish this sentence: 'It's a [genre] where you [verb] but [twist].'

**A** _(confidence: high)_: It's a fantasy roguelite where you explore a kingdom for treasure and magic, but when you die your heir inherits a world that remembers everything your forebearers did.

Tags: `genre:roguelite`, `genre:fantasy`

> Interviewer note: Anchor: fantasy roguelite. Verb: explore. Twist is structural and changes one convention: roguelite worlds normally reset; this one persists. Within Zukowski's one-or-two-changes rule. Nearest precedent: Rogue Legacy (heirs) but with a persistent world.


### P1-12 (passion)

**Q:** Will you still want to work on this in eighteen months? Which part of it could you never get bored of, and which part already bores you?

**A** _(confidence: medium)_: Excited to build it and get the gameplay mechanics right. Doesn't know yet what will feel like a chore.

Tags: `passion:mechanics`

> Interviewer note: Energy sits in mechanics and feel. Likely chore candidates, from P0-05 gaps: art curation and level design. Abandonment follow-up skipped (designer declined to discuss unshipped past games in P0-04); the phase 10 pre-mortem will cover it.


### P1-13 (hook)

**Q:** Describe the five-second clip that would make a stranger stop scrolling. What is on screen, what moves, what is surprising?

**A** _(confidence: medium)_: Grandfather's chest: torchlit dungeon, heir pries open a dusty chest; a flicker shows grandfather (same face, older) in the same room hiding it; back to the present, the same sword now glowing; heir lifts it, magic flares; title card. The family link reads through the shared face, older and younger.

Tags: `clip:legacy-chest`, `art:family-resemblance`

> Interviewer note: RC-1b resolved with family resemblance. Consequence: heirs visibly inherit facial traits, and character art must show age and resemblance at gameplay or close-up scale. Phase 8 feasibility check with 2D art; may need a portrait or close-up shot.


## Phase 2: Player and market

_One concrete player, the games they already own, the anchor genre and the hook. Includes the genre reality check._


### P2-01 (persona)

**Q:** Describe one specific person who will love this game: age, what they do, how they find games, how much time they have for a session and per week.

**A** _(confidence: medium)_: Roguelite regular: 25-40, owns Hades, Rogue Legacy and Dead Cells, watches streamers and follows the genre, 30-60 minute sittings of 3-4 chained 10-15 minute runs, 6-10 hours a week.

Tags: `persona:roguelite-regular`, `motivation:genre-fan`, `session:short`, `session:chained`

> Interviewer note: Session mismatch resolved by D8: short runs chained per sitting.


### P2-02 (comparables)

**Q:** Which three games are already in that person's library that are closest to yours? Be exact about titles.

**A** _(confidence: medium)_: Hades is the gameplay comparable (combat feel, run rhythm). Graphics and setting are completely different from Hades; the visual/setting comparable is undecided and deferred to the art phase. Rogue Legacy offered as the heir-mechanic contrast, not confirmed.

Tags: `ref:hades`, `genre:action`, `genre:roguelike`

> Interviewer note: Only one of three comparables named. Visual comparable deferred to phase 8 (P8-08).


### P2-03 (comparables)

**Q:** What does that person love about those three games, and what frustrates them about each?

**A** _(confidence: high)_: Loves Hades' combat rhythm. Tires of the world never changing: Hades has an evolving storyline, but the story lives in dialogue, not the world. This game fixes that on purpose by making change environmental - the story is told through how the kingdom itself changes.

Tags: `story:yes`, `narrative:environmental`, `hook:generational-change`

> Interviewer note: Confirms the hook is a deliberate genre fix: Hades progresses story through conversation; here the world is the narrative. Keep combat rhythm as the anchor Hades inherits.


### P2-04 (motivations)

**Q:** Of the twelve Quantic Foundry motivations (destruction, excitement, competition, community, challenge, strategy, completion, power, fantasy, story, design, discovery), which three describe this player best?

**A** _(confidence: high)_: Challenge, power, discovery.

Tags: `motivation:challenge`, `motivation:power`, `motivation:discovery`

> Interviewer note: Overlaps D7 on discovery only. Fantasy (D7 primary) is not in the persona's top three; challenge (persona) is not a named aesthetic. Mirrored to designer.


### P2-05 (anchor)

**Q:** What is the anchor: what does a Steam shopper need to see in two seconds to say 'ah, it is that kind of game'?

**A** _(confidence: high)_: Two-second read: roguelite combat in a fantasy dungeon. First two store tags: Roguelite, Action RPG.

Tags: `genre:roguelite`, `genre:action`, `genre:rpg`, `genre:fantasy`

> Interviewer note: Anchor is fully conventional; the generational hook is not visible in the two-second read, which is correct per Zukowski (anchor sells, hook attracts).


### P2-06 (hook)

**Q:** What is the hook: in one sentence, what makes this different from the anchor games?

**A** _(confidence: high)_: The kingdom remembers. AI is not in the one-line hook. The designer considers the opt-in runtime AI transformative for players who enable it; baseline magic and encounters are authored and rule-based (D10).

Tags: `hook:generational-change`, `hook:ai-world-logic`

> Interviewer note: Revised after C2 resolution (D10).


### P2-07 (competitor)

**Q:** Which game is the closest existing competitor, and what will you do that it does not?

**A** _(confidence: low)_: Rogue Legacy, accepted as suggested. What this game does that it does not: the world persists and remembers across heirs; Rogue Legacy's castle regenerates each run.

Tags: `ref:rogue-legacy`

> Interviewer note: Designer does not know Rogue Legacy well; competitor positioning is untested. Sales figure not in the research; not estimated.


### P2-08 (competitor)

**Q:** Same competitor: what does it do that you will deliberately not do?

**A** _(confidence: medium)_: Similar concept to Rogue Legacy, but refuses its side-on 2D platformer view (rendered at an angle in Three.js, pseudo-3D, closer to Hades' camera) and its forgetful castle (much more continuity between runs: persistent world and family line).

Tags: `camera:angled`, `ref:rogue-legacy`

> Interviewer note: Gold-buys-power and gold tax not explicitly refused here, though pillar 3 already refuses buying magic. Engine signal: Three.js, recorded as a revised P0-06 leaning; final at P9-07.


### P2-09 (conventions)

**Q:** List the genre conventions you are keeping and the ones you are changing. If you are changing more than two, which change matters least?

**A** _(confidence: medium)_: Kept: death ends the run; angled Hades-rhythm action combat; character growth (XP, levels, spells, items); meta progression between runs; fantasy dungeon-crawl setting. Changed (two headline changes): a persistent world that remembers; continuity through the family line. No shop for magic stays as pillar 3 (D6) but is not a headline convention change.

Tags: `conventions:two-changed`

> Interviewer note: RC-2b satisfied: two conventions changed. Pillar 3 unchanged.


### P2-10 (hook)

**Q:** Have you told the hook to a stranger who plays this genre? What did they say back, in their words?

**A** _(confidence: high)_: Not yet; the hook has not been told to any stranger.

Tags: `hook:untested`


### P2-11 (audience)

**Q:** Who is this game not for? Name the player who would bounce off it in ten minutes and why.

**A** _(confidence: high)_: Not for the player who wants to fine-tune their character through manual tweaking and adjusting (stat allocation, build tuning). This game focuses on fun: growth is chosen mostly automatically, or comes through found magic items that grant specific new powers which accumulate and stack across time and runs.

Tags: `notfor:theorycrafter`, `progression:auto`, `progression:found-items`, `progression:cross-run-stacking`

> Interviewer note: Consistent with D7 (expression is not a goal) and pillar 3. Items that stack across runs (and generations) imply power growth across the family line; power-creep vs challenge to handle in phase 4. Need to clarify whether choosing between offered powers (Hades boons) counts as tweaking.


### P2-12 (genre-check)

**Q:** Reality check. The interviewer will state the genre's historical odds on Steam (research 02, section 5 and research 03, section 2). Knowing that data, do you keep the genre as is, adjust it toward a stronger neighbour, or accept the odds knowingly? Why?

**A** _(confidence: high)_: Keep the genre as is (action roguelite, fantasy RPG) and accept the odds knowingly.

Tags: `genre:kept`

> Interviewer note: RC-2a stated: ~3% of 2025 releases reached 1,000 reviews; roguelike 22 hits, RPG 28; action roguelikes fell from 17 hits (2023) to 1 (H1 2024). Hobby-first intent lowers the stakes.


### P2-13 (market)

**Q:** Recall the last time you personally bought a game in this genre: the first moment you heard of it, what pushed you toward it, what made you hesitate, and what finally made you buy.

**A** _(confidence: high)_: Hades 2. Saw it on Steam, already liked Hades 1, bought it without hesitation. Liked that it ran on Mac.

Tags: `channel:storefront`, `platform:mac-matters`

> Interviewer note: The anchor was the known developer and sequel (Zukowski), which a first game cannot reproduce. Reproducible force: runs on the player's machine with no friction; browser-first (D2) covers Mac. Discovery for a new title will need streamers or the storefront algorithm instead.


### P2-14 (capsule)

**Q:** Describe the Steam capsule: what single image, what colours, and what makes it readable as a YouTube thumbnail?

**A** _(confidence: low)_: Deferred to the art phase.

Tags: `capsule:deferred`

> Interviewer note: Candidate: a still from the five-second clip (heir lifting the glowing sword, ghostly grandfather behind).


### P2-15 (market)

**Q:** How many copies, players or dollars would count as success, and how did you arrive at that number? The interviewer will compare it with the genre's median and 75th percentile.

**A** _(confidence: high)_: Browser gate: the designer enjoys it and keeps coming back; port when it feels ready, no player number. Steam success: any sales; shipping is the win.

Tags: `success:intrinsic`, `market:trimmed`

> Interviewer note: RC-2c: no wishlist target. market:trimmed added to apply D13 skips.


## Phase 3: Core loop and verbs

_The verbs, the 30-second loop, the session, the goals and the toy test. Produces the prototype definition._


### P3-01 (first-minute)

**Q:** What is the player doing in the first thirty seconds after the title screen? Describe it as a sequence of inputs and what happens on screen.

**A** _(confidence: medium)_: Heir steps in: a 3-second generation card (name, lineage), then the heir walks out of the family house into the village with control at once. First door, chest or enemy visible within 10 seconds.

Tags: `start:heir-steps-in`


### P3-02 (verbs)

**Q:** List every basic action the player can take: the verbs. Include the boring ones (walk, open menu).

**A** _(confidence: medium)_: Move and dash; attack and cast spells from found items; interact (chests, doors, keys, levers, teleport spots). Talk not selected.

Tags: `verbs:move-dash-attack-cast-interact`

> Interviewer note: Talk omitted, yet D4 has the runtime AI writing dialogue and P1-10 has the troll that remembers. Mirroring.


### P3-03 (verbs)

**Q:** If you could keep only one verb, which one, and why is it the one?

**A** _(confidence: high)_: Explore: move into unknown space and open things. Combat serves it.

Tags: `verb:explore`


### P3-04 (verbs)

**Q:** What strategic actions are built out of the basic ones? Is the ratio of strategic to basic actions what you want?

**A** _(confidence: medium)_: Route for the bank: plan a way home or to a teleport spot before getting greedy.

Tags: `strategy:route-bank`


### P3-05 (loop)

**Q:** Describe the core loop as a cycle: what the player does, what they get for it, and what that lets them do next. Then say it again for the loop above it (the run, the level, the day).

**A** _(confidence: high)_: Room: enter, fight or solve, loot, open the way on. Run: leave the family house, push deeper, die; the heir inherits a changed kingdom with items and deeds carried forward.

Tags: `loop:room-run`


### P3-06 (loop)

**Q:** How long is one loop, how many loops make one session, and how long is a session for your persona?

**A** _(confidence: medium)_: Room loop 30-90 seconds; 10-20 rooms per 10-15 minute run; 3-4 runs per 30-60 minute sitting.

Tags: `loop:30-90s`

> Interviewer note: RC-3c: matches persona sitting (D8).


### P3-07 (goals)

**Q:** What is the player's ultimate goal, and how do they know it?

**A** _(confidence: high)_: Find the legendary treasure in the hidden chamber; the family line exists to get there; the kingdom keeps changing after it is found.

Tags: `goal:sealed-treasure`


### P3-08 (goals)

**Q:** What short-term goals ladder up to the ultimate goal? Can players set their own goals, and does the game notice when they do?

**A** _(confidence: medium)_: Keys and seals: the sealed chamber has several seals; each region hides a key piece; within a run the player chases the next door, chest or teleport spot.

Tags: `goals:keys-seals`

> Interviewer note: Accepted recommendation.


### P3-09 (modes)

**Q:** What is the primary gameplay mode, and what secondary modes exist (map, inventory, dialogue, shop, build)? What fraction of time is spent in each?

**A** _(confidence: medium)_: About 95% real-time play. Secondary: a map that remembers what each generation found, and a family tree or chronicle between runs showing what changed. No shop, no build screen.

Tags: `modes:map-tree`

> Interviewer note: Accepted recommendation.


### P3-10 (koster)

**Q:** What must the player prepare before a challenge, and can they prepare in more than one way and still succeed?

**A** _(confidence: medium)_: Read and route: read what changed, choose the route and when to bank. Preparation is knowledge, not loadout.

Tags: `prepare:read-route`


### P3-11 (koster)

**Q:** Does where the player is change the tactics? How does the environment affect risk and reward?

**A** _(confidence: medium)_: Generational terrain: the same room plays differently by generation (collapsed bridge detour, flooded hall, rebuilt wall chokepoint).

Tags: `place:generational-terrain`

> Interviewer note: Accepted recommendation. Makes 'the kingdom remembers' tactical, not only cosmetic.


### P3-12 (skills)

**Q:** What skills does the game require, physical (timing, aim) and mental (planning, pattern recognition, memory)? Which dominates, and can players improve at it with practice?

**A** _(confidence: medium)_: Memory and reading: remembering the persistent map and reading what changed dominate; combat timing is second. Improves with practice.

Tags: `skill:memory-reading`

> Interviewer note: Accepted recommendation.


### P3-13 (chance)

**Q:** What is truly random, what only feels random, and where can the player take an interesting risk?

**A** _(confidence: high)_: Fills, not layout: map authored and persistent; random enemy mixes, item drops, and which authored generational state each place moves to.

Tags: `random:fills`


### P3-14 (choice)

**Q:** What is the most meaningful choice the player makes over and over, and is there a dominant strategy that would flatten it?

**A** _(confidence: medium)_: Push on or bank it: go deeper with what you carry, or head back so finds pass safely to the heir. Risk against legacy every few rooms.

Tags: `choice:push-or-bank`

> Interviewer note: Implies a death penalty on carried items (unbanked finds lost or left in the world). Phase 4 must define it.


### P3-15 (toy)

**Q:** If the game had no goals and no score, would it still be fun to poke at for two minutes? What exactly would the player fiddle with?

**A** _(confidence: medium)_: Dash and smash: dashing through rooms, smashing pots and crates that burst into loot, kicking open doors.

Tags: `toy:dash-smash`, `contradiction:open`

> Interviewer note: RC-3a: toy answer is concrete, passes.


### P3-16 (players)

**Q:** Structurally, who plays: one player against the system, players against each other, a team against the system, or a mix?

**A** _(confidence: high)_: Single player against the world.

Tags: `players:single`


### P3-17 (resources)

**Q:** What resources does the player manage (health, time, money, ammo, attention, space)? Which are scarce, and which are only bookkeeping?

**A** _(confidence: medium)_: Health is the run clock; carried, unbanked loot is what's at risk. Gold and items are not managed.

Tags: `resources:health-carried`, `economy:no`

> Interviewer note: Accepted recommendation. No managed economy.


### P3-18 (information)

**Q:** What information is hidden from the player, and what does the player know that the game's characters or systems do not?

**A** _(confidence: medium)_: Unseen changes: how a place changed is unknown until seen. The player remembers what ancestors did; young NPCs forget, long-lived witnesses do not.

Tags: `hidden:unseen-changes`


### P3-19 (reward)

**Q:** What is the first reward the player receives, and does it arrive inside the first sixty seconds?

**A** _(confidence: high)_: Inherited chest: within 30 seconds the heir opens a family chest at home holding an ancestor's item that works immediately.

Tags: `reward:inherited-chest`


### P3-20 (prototype)

**Q:** Could you build a playable prototype of this loop in one or two days with placeholder art? What would it contain, and what would it leave out?

**A** _(confidence: medium)_: Toy plus one generation: Three.js greybox at an angle; village plus about 8 rooms; move, dash, attack, smash pots; 2 enemy types; chests. On death the heir starts with the inherited chest and 2-3 rooms visibly changed. Leaves out: spells, the guardian, the AI layer, art, audio, map and family tree screens.

Tags: `prototype:toy-plus-generation`

> Interviewer note: RC-3b: fits two days for an agent team. Answers: is dash-smash-explore fun, and does the change make you want one more run (O11).


### P3-22 (enemies)

**Q:** What are the enemy or obstacle types, and what unique problem does each pose to the player? Which two could be merged?

**A** _(confidence: medium)_: First region: four types (melee rusher, ranged caster, tank, swarm) plus one long-lived guardian that remembers (troll type).

Tags: `enemies:four-plus-guardian`

> Interviewer note: Accepted recommendation.


### P3-25 (run)

**Q:** Describe one full run: its length, its stages, the decision arc from start to end, and what makes the last third feel different from the first.

**A** _(confidence: medium)_: Out, deep, decide: 0-3 min home and village, see what changed, take the inheritance; 3-10 min push into a region; 10-15 min push-or-bank climax near a guardian or seal; usually death, sometimes a banked return.

Tags: `run:out-deep-decide`

> Interviewer note: Accepted recommendation.


## Phase 4: Challenge, progression and economy

_Difficulty, failure cost, rewards, the meta loop, onboarding, and any economy._


### P4-01 (difficulty)

**Q:** Is the player here to be judged on skill, or to take chances? Which should the game reward more?

**A** _(confidence: medium)_: Reward bold chances (pushing on, opening the unknown door) first, backed by combat skill.

Tags: `reward:chance-first`


### P4-02 (difficulty)

**Q:** How does difficulty rise as the player improves, where are the rests, and what is the hardest thing in the game?

**A** _(confidence: medium)_: Hardest: the seal guardians, long-lived beings that remember the family; fought or passed peacefully if earlier heirs were kind. Difficulty rises by region; rest at home between runs.

Tags: `difficulty:guardians`

> Interviewer note: RC-4c: solo developers are blind to difficulty; plan telemetry and stranger playtests (open item).


### P4-03 (difficulty)

**Q:** Can the game serve both a novice and an expert? What does each experience differently in the same level?

**A** _(confidence: medium)_: Depth of push: novices bank early and see change slowly; experts push deep for more loot and faster seals. Same rooms; risk is the dial.

Tags: `difficulty:risk-dial`


### P4-04 (failure)

**Q:** What happens when the player fails, what does failure cost them in time and progress, and how quickly are they playing again?

**A** _(confidence: medium)_: Unbanked loot stays at the death spot as a grave or relic the next heir can recover. New heir playing in under 10 seconds.

Tags: `failure:cheap`, `death:relic-left`

> Interviewer note: RC-4a: failure is cheap; the sting is a recoverable risk. Note: failure:permanent tag from phase 1 refers to permanent world consequences, not lost progress.


### P4-05 (mastery)

**Q:** What does the player get better at over ten hours, in themselves rather than in their character's numbers?

**A** _(confidence: medium)_: Over ten hours the player gets better at reading change and routing.

Tags: `mastery:reading-routing`


### P4-06 (rewards)

**Q:** What are the rewards, how often do they come, and are they too regular? Which reward is a spectacle?

**A** _(confidence: medium)_: Spectacle: seal breaks play a short cinematic of the kingdom shifting across generations. Regular loot every room; items every 2-3 minutes.

Tags: `spectacle:seal-break`


### P4-07 (judgement)

**Q:** What is the game judging about the player, and does the judgement feel fair? Where would a player say 'that was not my fault'?

**A** _(confidence: medium)_: Risk: dying to an unseen change such as a collapsed floor. Fix: every changed place shows a readable tell at the door before the player commits.

Tags: `fairness:door-tells`


### P4-08 (mastery)

**Q:** Once a player has mastered the game, what stops them farming trivial content? What is left to do?

**A** _(confidence: medium)_: After the treasure the kingdom keeps aging and unlocks new generational states; a 'new dynasty' restart gives a fresh kingdom seed with new authored state paths.

Tags: `postwin:new-dynasty`


### P4-09 (interest-curve)

**Q:** Sketch the interest curve of one session in words: where is the hook, where does it rest, where is the finale, and is the finale the most interesting part?

**A** _(confidence: medium)_: Hook: the changed-world reveal at each run start. Rest: home between runs. Finale: the run that reaches a guardian or recovers a relic; each run's climax beats the last.

Tags: `interest:rising-runs`


### P4-10 (meta-loop)

**Q:** Why does the player come back tomorrow? What changed or is waiting for them that was not there yesterday?

**A** _(confidence: medium)_: See what changed: the kingdom shifted after the last death; a rumour or chronicle line teases one changed place; the last heir's relic waits where they fell.

Tags: `meta:see-what-changed`


### P4-11 (onboarding)

**Q:** For the first mechanic, describe the introduce, develop, twist, conclude sequence. Could a player learn the first ten minutes with nobody explaining anything?

**A** _(confidence: medium)_: Introduce: pots in the family house burst into coins on dash. Develop: a pot corridor with a weak enemy. Twist: a gap crossable only by dash. Conclude: a cracked wall that dash-smash opens onto a hidden chest. No words needed.

Tags: `onboarding:wordless`


### P4-12 (onboarding)

**Q:** What does the player already know from other games that you can lean on, and which tutorial words can you delete because of it?

**A** _(confidence: medium)_: Lean on Hades controls: move, dash, attack, interact on approach, glowing chest equals loot. No control tutorial; only the generational change gets a one-time wordless reveal.

Tags: `onboarding:lean-hades`


### P4-13 (progression)

**Q:** What grows over the game: player skill, character stats, unlocked verbs, unlocked spaces, or story? Rank them from most to least important.

**A** _(confidence: medium)_: 1. Kingdom state (spaces open, guardians befriended); 2. stacked magic items; 3. player skill and map knowledge; 4. character levels (automatic background).

Tags: `growth:world-first`


### P4-16 (persistence)

**Q:** What persists between runs, and what must never persist to keep the runs meaningful?

**A** _(confidence: medium)_: Never persists: health and carried loot. Each heir starts at full health with only the inheritance; unbanked loot becomes a relic. Item power stacks with diminishing returns.

Tags: `persist:no-health-carry`, `stacking:diminishing`


## Phase 5: Structure and scope

_The macro chart of spaces, playthrough length, first playable slice, the cut list and the scope tier decision._


### P5-01 (length)

**Q:** How long is a full playthrough for a typical player, and for a completionist? Where did those numbers come from?

**A** _(confidence: medium)_: 8-12 hours to the treasure for a typical player (about 40-60 runs); about 20 hours for a completionist who sees every generational state.

Tags: `playtime:8-12h`

> Interviewer note: Down from the 20-30 hour vision (P1-06) to match the medium tier.


### P5-02 (macro)

**Q:** List the spaces in order: levels, areas, chapters, biomes or run stages. For each, say what is new there and which mechanic or enemy is introduced.

**A** _(confidence: medium)_: Launch macro: Home village (hub, onboarding) -> Forest (melee, swarm, dash gaps) -> River and ruined bridge (ranged, troll guardian, generational terrain) -> Castle dungeon (tank, keys, teleports) -> Sealed chamber. One seal per outer region.

Tags: `macro:four-regions`


### P5-03 (macro)

**Q:** In which space does the player first have every verb? What fraction of the game is left at that point?

**A** _(confidence: low)_: Every verb is available from the village (move, dash, attack, interact); spells arrive with the first found magic item in the forest, about 10% in.

Tags: `verbs:early`

> Interviewer note: Inferred by the interviewer from earlier answers (P4-08, D20); not asked directly. Flagged in the readback.


### P5-04 (first-playable)

**Q:** What is the first playable slice you will build: which space, which verbs, at what polish level, and how long does it take to play?

**A** _(confidence: medium)_: Slice: polished village and forest across three generations, one seal, and the grandfather's-chest moment (the five-second clip). About 45 minutes of play.

Tags: `slice:village-forest`

> Interviewer note: RC-5c: slice contains the clip; it seeds the Steam page if a port happens.


### P5-05 (cuts)

**Q:** If you lose a third of your time, what gets cut? Name the specific spaces, systems or modes.

**A** _(confidence: medium)_: Cut order: castle dungeon (three seals), then the runtime AI opt-in, then the new-dynasty mode.

Tags: `cuts:castle-ai-dynasty`


### P5-06 (modes)

**Q:** Does the game have modes (campaign, endless, versus, daily, sandbox)? Which is the main one, and would fewer modes be better?

**A** _(confidence: low)_: One main mode (the family campaign) plus new dynasty after the win. No daily, versus or endless.

Tags: `modes:campaign-dynasty`

> Interviewer note: Inferred by the interviewer from earlier answers (P4-08, D20); not asked directly. Flagged in the readback.


### P5-07 (post-win)

**Q:** What does the player do after they win: new game plus, endless, harder tiers, nothing? Is that in scope for launch?

**A** _(confidence: low)_: After the treasure the kingdom keeps aging; new-dynasty restart (fresh kingdom seed, new authored state paths). In launch scope but third in the cut order.

Tags: `postwin:new-dynasty`

> Interviewer note: Inferred by the interviewer from earlier answers (P4-08, D20); not asked directly. Flagged in the readback.


### P5-08 (space)

**Q:** Is the space discrete (rooms, screens, cards) or continuous (open map), and how are subspaces connected?

**A** _(confidence: high)_: Discrete 30-90 second rooms linked by doors into a persistent overworld graph; teleport spots shortcut between regions.

Tags: `space:linked-rooms`


### P5-09 (content)

**Q:** What is the ratio of hand-crafted to procedural or systemic content, and can you afford the hand-crafted part at your throughput?

**A** _(confidence: low)_: Mostly hand-crafted (authored rooms and generational states, AI-assisted at build time); procedural only in side caves and fills. Affordable only if agent leverage holds (P5-10).

Tags: `content:mixed`

> Interviewer note: Inferred by the interviewer from earlier answers (P4-08, D20); not asked directly. Flagged in the readback.


### P5-10 (throughput)

**Q:** Throughput check. How long does it take you to make one unit of content (a room, a level, a card, an enemy, a dialogue scene) to shipping quality? Multiply by the macro chart. Does the total fit the runway from P0-02?

**A** _(confidence: low)_: About 70 rooms x 3 generational states = ~210 room-states, plus 4 enemy types, 4 guardians, ~40 items. At ~10 director minutes per room-state (agents author, batch spot-checks) rooms take ~35 hours; with systems, feel, playtests and 40% overhead ~150-200 director hours. Fits the 150-300 hour runway.

Tags: `throughput:fits-if-leverage`

> Interviewer note: RC-5a done. Rests entirely on unmeasured agent leverage (O1); redo after the prototype and slice.


### P5-11 (cuts)

**Q:** What is on the 'won't have' list for launch, and where do late ideas go so they stop competing with the plan?

**A** _(confidence: high)_: Won't have at launch: multiplayer, base building, shops, stat points, skill trees. Procedural layouts limited to side caves.

Tags: `wonthave:mp-base-shops`

> Interviewer note: Clarified at P5-11b.


### P5-12 (scope-tier)

**Q:** Scope tier decision. Given everything so far, is this a small game (under six months of your real capacity), medium (six to eighteen months) or large (more)? Which tier do you want, and which tier does the macro chart imply?

**A** _(confidence: medium)_: Medium tier (6-18 months real capacity); the village + forest slice is the fallback small game.

Tags: `scope:medium`

> Interviewer note: RC-5b: macro implies medium, designer wants medium. Finding 15 stated.


### P5-13 (procedural)

**Q:** Which of the spaces could be procedurally generated, and which must be hand-authored to protect an authored moment?

**A** _(confidence: medium)_: Main map authored and persistent; small optional side caves (3-5 rooms) regenerate each generation for loot runs.

Tags: `content:mixed`, `procedural:side-caves`


### P5-15 (showcase)

**Q:** Which three spaces would you show a publisher or a streamer, and why those three?

**A** _(confidence: medium)_: Showcase: the grandfather's chest in the village, the troll at the ruined bridge, and a seal break.

Tags: `showcase:chest-troll-seal`


## Phase 6: Narrative and world

_Whether the game needs a story, and if so its spine, protagonist, structure, delivery and budget._


### P6-01 (story-need)

**Q:** Does this game need a story at all? Would your persona care if it had none? What does story add that the mechanics cannot?

**A** _(confidence: medium)_: Yes, story, but as small as possible and told through the world: it changes what the player wants (see what changed, reach the treasure). Already established at P2-03.

Tags: `story:yes`

> Interviewer note: RC-6a: persona motivations (challenge, power, discovery) are not story-led; environmental story fits. Inferred from P2-03 and D7; not re-asked.


### P6-02 (setting)

**Q:** In one sentence, what is the setting, and what is the twist on the familiar version of it?

**A** _(confidence: medium)_: A storybook fantasy kingdom where time passes visibly between lives; every deed is carved into the land and the oldest creatures remember the whole family.

Tags: `setting:kingdom-memory`


### P6-03 (setting)

**Q:** What is the weirdest thing in this world? Is there only one, and will it alienate anyone?

**A** _(confidence: medium)_: Places remember: walls keep scorch marks for 200 years, a room briefly echoes ancestors' footsteps. The only weird rule; gentle enough not to alienate.

Tags: `weird:places-remember`


### P6-04 (tone)

**Q:** What is the tone, and which two or three works (games, films, books) are the reference? What tone will you avoid even when it would be easy?

**A** _(confidence: medium)_: Warm, bright, a little bittersweet: Zelda Wind Waker meets Hades' family warmth, with Adventure's simplicity. Avoid grimdark and gore.

Tags: `tone:warm-adventure`


### P6-05 (spine)

**Q:** Tell the story as a story spine: once upon a time; every day; but one day; because of that; because of that; because of that; until finally; and ever since then.

**A** _(confidence: medium)_: The founder's oath: once a founder sealed the kingdom's greatest treasure to protect it. Every day the family tells the story. One day an heir sets out to find it. Because of that the kingdom starts to remember; because of that old creatures take sides; because of that each generation reshapes the land. Until finally an heir breaks the last seal and finds the founder's real treasure was the family's history. Ever since, the kingdom tells their story.

Tags: `spine:founders-oath`


### P6-06 (protagonist)

**Q:** Who is the protagonist, and why do they care about the goal? What do they want, and what do they need?

**A** _(confidence: medium)_: The protagonist is the bloodline. Each heir wants the treasure; the family needs to understand what it leaves behind.

Tags: `protagonist:family`


### P6-07 (antagonist)

**Q:** Who or what is the antagonist behind the obstacles, and do the obstacles escalate? Is the antagonist a person, a system, a place or the player's own limits?

**A** _(confidence: medium)_: Antagonist: time and the kingdom itself (decay, evolving monsters), plus seal guardians who test the family's worth. No villain.

Tags: `antagonist:time-seals`


### P6-08 (arc)

**Q:** Does the protagonist change? Map the story to Harmon's circle (you, need, go, search, find, take, return, change) and say which steps are gameplay and which are cutscenes.

**A** _(confidence: medium)_: The family changes, from treasure-seekers to keepers of the kingdom's memory. Harmon circle across generations: you (the heir at home), need (the founder's oath), go (leave the village), search (regions), find (seals), take (the treasure), return (the chronicle), change (the family becomes the kingdom's memory). All gameplay except seal cinematics.

Tags: `arc:family`


### P6-09 (player-role)

**Q:** Is the player the protagonist, or controlling one? How much does the player define them: name, look, values, voice?

**A** _(confidence: medium)_: Heirs are generated with family resemblance and a small trait; the player may rename them. No look editor.

Tags: `heirs:name-only`


### P6-10 (delivery)

**Q:** How is the story delivered: cutscenes, in-play dialogue, environmental storytelling, systemic events, text, audio logs? Give a rough percentage for each.

**A** _(confidence: medium)_: About 60% environmental (places change), 25% short in-play lines from NPCs and witnesses, 10% between-run chronicle, 5% seal-break cinematics. No long cutscenes.

Tags: `delivery:world-first`


### P6-11 (structure)

**Q:** Which narrative structure: linear, branching tree, hub and spoke, quality-based storylets, salience-based (the system picks the most relevant line), or waypoint? Why that one for this scope?

**A** _(confidence: medium)_: Salience-based storylets: small authored story bits fire when the world state matches, tied to places and generations; the optional AI may rewrite wording.

Tags: `structure:salience-storylets`


### P6-12 (choice)

**Q:** What does a player choice actually change: the ending, the path, the presentation, or only flavour? Be honest, and say whether players will be able to tell.

**A** _(confidence: medium)_: Deeds (spare or slay, open or break, where you died) change which authored states places move to and how guardians treat the family. One ending; the kingdom looks different at it. Players can see the effects.

Tags: `choice:path-world`, `ending:single`

> Interviewer note: RC-6c: claims visible world agency with one ending; consistent, since agency is in the world state, not the ending. 'Spare' needs a mechanic (e.g. guardians yield at low health; walk away or strike).


### P6-13 (harmony)

**Q:** Is the core verb also the theme? Where does the story argue against what the mechanics reward, and is that on purpose?

**A** _(confidence: medium)_: Explore is also the theme. Deliberate tension: the mechanics reward pushing on for loot; the story says what you leave matters more. Push-or-bank is that tension.

Tags: `harmony:greed-legacy`


### P6-14 (budget)

**Q:** What is the narrative budget: how many lines, scenes, endings or events can you afford given the asset cost per line (text only, portraits, animation, voice)?

**A** _(confidence: medium)_: About 1,500 short text lines (storylets, barks, chronicle), 4 seal-break cinematics from in-engine camera moves, no voice, no portraits.

Tags: `budget:text-barks`

> Interviewer note: RC-6b: Papers Please precedent. The 15-25 director-hour review figure is an interviewer estimate, not research data.


### P6-15 (discovery)

**Q:** What can the player miss entirely, so that finding it means something? What must nobody miss?

**A** _(confidence: medium)_: Nobody misses: the inherited chest, the first changed place, the seals. Missable: hidden ancestor stashes, guardian backstories, rare generational states that need unusual deeds.

Tags: `missable:secrets`


### P6-16 (reactivity)

**Q:** Where does the game visibly pay attention to what the player did? Give three moments.

**A** _(confidence: medium)_: 1. The troll the father spared lets the heir pass. 2. The last heir's grave holds their relic and an NPC mentions how they died. 3. The chest grandfather filled is waiting.

Tags: `reactivity:troll-grave-chest`


### P6-17 (curiosity)

**Q:** Which questions about the story will players carry between sessions? What is the first question the game plants?

**A** _(confidence: medium)_: First question, in the first 30 seconds: who left this? The inherited chest holds an item and a note in an ancestor's hand.

Tags: `curiosity:who-left-this`


### P6-25 (player-types)

**Q:** What does an explorer, a rusher and a completionist each see of the story? Does each still get the essential experience?

**A** _(confidence: medium)_: Rusher: seals, guardians, big changes. Explorer: stashes, witness stories, rare states. Completionist: full chronicle and new dynasty. Everyone sees the chest, a changed place and a seal.

Tags: `playertypes:all-core`


## Phase 7: Social and multiplayer

_Player count, cooperation or competition, the shareable moment, and the networking risk._


## Phase 8: Feel, interface and presentation

_Game feel, camera, input, juice, art direction that can be sustained, audio, readability and accessibility._


### P8-01 (feel)

**Q:** Describe the feel of the main verb in three adjectives, and name the existing game whose feel is closest.

**A** _(confidence: medium)_: Snappy, bouncy, crunchy: instant dash, a little bounce in movement, crunchy smashing with pieces flying. Closest: Hades' dash with Zelda's pot smashing.

Tags: `feel:snappy-crunchy`


### P8-02 (camera)

**Q:** What is the camera and perspective (side-on, top-down, isometric, first person, third person, fixed screens)? What does that choice make easy and what does it make hard?

**A** _(confidence: high)_: Fixed three-quarter overhead angle following the player and framing each room, like Hades. Needs cutaway walls.

Tags: `camera:fixed-three-quarter`


### P8-03 (input)

**Q:** What is the primary input device, and what is the player's hand doing most of the time? Will it be controller-complete for Steam Deck?

**A** _(confidence: high)_: Gamepad first, with keyboard and mouse as fallback (browser Gamepad API). Controller-complete for Steam Deck.

Tags: `input:gamepad-first`

> Interviewer note: Browser players often lack a pad; keyboard must still feel good.


### P8-04 (juice)

**Q:** When the player does the main verb, what happens on screen, in sound and in the world beyond the direct result? List the feedback layers.

**A** _(confidence: medium)_: Full juice stack: 2-4 frames hit-stop, small camera shake, debris physics, coin spray with magnet pickup, crunch plus pitch-varied coin jingle, pad rumble, and a scuff or scorch mark that persists in the world.

Tags: `juice:full`


### P8-05 (hud)

**Q:** What information does the player need that the world itself cannot show, and how will you show it? What can be removed from the HUD?

**A** _(confidence: medium)_: Minimal, diegetic HUD: hearts, a carried-loot pouch that visibly fills, a generation number. Map and family tree are separate screens.

Tags: `hud:minimal`


### P8-06 (first-impression)

**Q:** What does the player see in the first five seconds of play that tells them what kind of game this is? Is the same thing visible in a screenshot?

**A** _(confidence: medium)_: First five seconds: the heir, a pot, a door and the angled kingdom; reads as an action RPG roguelite in a screenshot.

Tags: `first5:heir-pot-door`


### P8-07 (art)

**Q:** Describe the art direction with one reference image and one word you would forbid the art from ever being.

**A** _(confidence: medium)_: Medium-poly 3D, not too chunky.

Tags: `art:medium-poly-3d`

> Interviewer note: Designer rejected the chunky low-poly recommendation. Reference image and forbidden word not given; recommended 'gritty' as the forbidden word to match the warm tone (P6-04).


### P8-08 (art)

**Q:** Sustainability check. Can you (or your budget) produce every asset in the macro chart at that style? What is the cheapest style that still delivers the essential experience?

**A** _(confidence: low)_: Medium-poly 3D, agent-generated and curated. Assets: ~70 rooms x 3 states of modular kit pieces, 4 enemy types, 4 guardians, a heir rig with age variants, ~40 items. Fits if built from modular kits per region plus one shared humanoid rig.

Tags: `art:sustainable-if-modular`

> Interviewer note: RC-8a: medium poly costs more per asset than low poly in generation, cleanup, rigging and consistency. Must be modular (region kits, shared rig, retargeted animations) to fit. Validate the AI 3D pipeline in the slice; fallback is lower poly.


### P8-09 (readability)

**Q:** Squint test: at thumbnail size, can you tell player from enemy from hazard from pickup from background? What makes each distinct?

**A** _(confidence: medium)_: Heir: warm rim light and family-colour cape. Enemies: cool outline, red tell flash before attacks. Pickups glow and bob. Hazards share one pattern. Background lower contrast. Shape and value, not hue alone.

Tags: `readability:rim-value`


### P8-10 (audio)

**Q:** What is the audio doing: music states, key sounds, voice? Which sound is the game's signature, the one players would recognise with their eyes closed?

**A** _(confidence: medium)_: Signature: the heirloom chime, a short music-box motif when something an ancestor left is found, changing key per generation. Music: village theme, exploration layer, combat layer, stems mixed by state. Streamer-safe, no licensed tracks.

Tags: `audio:heirloom-chime`


### P8-11 (ui)

**Q:** How much UI is there, and what style: menus and inventories, or diegetic and in-world? How text-heavy is it, and does it need localisation string tables from day one?

**A** _(confidence: medium)_: Light UI: map, family tree, settings. Text in string tables from day one for later localisation.

Tags: `ui:light-strings`


### P8-12 (feel)

**Q:** Which feel problem will take the longest to get right, and how will you know it is right?

**A** _(confidence: medium)_: Longest feel problem: dash, attack and smash chaining smoothly against enemies at the angled camera. Right when testers dash-smash for fun unprompted.

Tags: `feel-risk:dash-combat`


### P8-13 (streamability)

**Q:** If someone watches a stream of this game without playing, what do they understand and what do they enjoy? What would make it more watchable?

**A** _(confidence: medium)_: Watchable through visible family history: generation and ancestors on screen, graves viewers remember, chat tracks running family stories. Every run is a mini story.

Tags: `stream:family-history`


### P8-14 (response)

**Q:** What does the character do when the player does nothing, and how many frames or milliseconds pass between input and visible response?

**A** _(confidence: medium)_: Input to visible response under 50 ms (about 3 frames at 60 fps). Idle: the heir looks around and touches the family heirloom.

Tags: `response:50ms`


### P8-15 (accessibility)

**Q:** Which accessibility options are non-negotiable (remappable controls, subtitles, colour-blind-safe information, text scaling, assist options) and which would break a pillar?

**A** _(confidence: high)_: All four from the prototype: remappable controls, colour-blind-safe information, text scaling and subtitles, assist options (damage and speed sliders).

Tags: `accessibility:in-scope`

> Interviewer note: RC-8c: full 2025 baseline adopted.


## Phase 9: Production and business

_Milestones, prototype gate, engine, pipeline, business model, pricing, marketing timeline, launch sequencing and legal basics._


### P9-01 (milestones)

**Q:** What are the three milestones between now and the first playable, each with a date and a thing you can put in someone's hands?

**A** _(confidence: medium)_: Milestones without dates: M1 two-day prototype plus art spike, played by three strangers; M2 village + forest slice across three generations with the chest clip; M3 all four regions and the chamber on the web.

Tags: `milestones:undated`

> Interviewer note: Designer declined dates. Research (finding 17) favours a deadline to cut against; the runway end (Mar-Sep 2027) is the implicit one.


### P9-02 (proof)

**Q:** What will you show to prove the game works before building the rest? What result would make you stop or pivot?

**A** _(confidence: medium)_: Gate at M1: go if 2 of 3 strangers dash-smash unprompted and start a second run to see what changed; pivot if only one; stop and rethink if neither. Redo the scope maths with measured leverage.

Tags: `gate:d17`


### P9-03 (risk)

**Q:** What is the riskiest technical piece (networking, procedural generation, physics, performance, save system), and have you prototyped it?

**A** _(confidence: medium)_: Riskiest technical piece: the AI 3D asset pipeline (consistent medium-poly models, family resemblance, shared rig, retargeted animations). Spike in the prototype week with one heir and three age variants.

Tags: `risk:art-pipeline`


### P9-04 (risk)

**Q:** What is the riskiest design piece, the thing that might simply not be fun, and how will you test it with players before building around it?

**A** _(confidence: medium)_: Riskiest design piece: whether the generational change makes players want one more run. Tested in the prototype by watching whether strangers start a second run to see what changed.

Tags: `risk:hook-pull`

> Interviewer note: Inferred from the D17 gate.


### P9-05 (playtest)

**Q:** Who plays the prototype first, what will you watch for in silence, and what will you ask only afterwards? How often will blind tests happen from now to beta?

**A** _(confidence: medium)_: Prototype: the designer plus three roguelite strangers via an itch.io link; watch in silence, ask afterwards. Then 3-5 fresh players at each milestone, plus run telemetry.

Tags: `playtest:strangers`

> Interviewer note: RC-9e stated.


### P9-06 (polish-first)

**Q:** Which one system will you build to full polish before touching anything else?

**A** _(confidence: high)_: Polish first: dash-smash feel (movement, dash, attack, smash with the full juice stack) before any content.

Tags: `polish:dash-smash`


### P9-07 (engine)

**Q:** Engine decision. Given platform, team, AI tooling plans and license terms, what is the final engine, and what would make you switch in the first month?

**A** _(confidence: high)_: Three.js with TypeScript and Vite, Rapier (wasm) physics, Howler or WebAudio, and a custom room and world-state system. Switch in month one if collisions or animation retargeting cost more than about a week.

Tags: `engine:threejs`

> Interviewer note: RC-9a: MIT, plain text, agent-friendly, browser-native; no console path; Steam needs a desktop wrapper (Electron/Tauri, not in research).


### P9-08 (pipeline)

**Q:** What are the version control, build, task tracking and playtest distribution choices? Will builds be automated to itch or a Steam beta branch from day one?

**A** _(confidence: high)_: GitHub repo with issues as the task board; GitHub Actions build and deploy every push to GitHub Pages or itch.io (butler); Playwright tests drive the browser so agents verify their own work.

Tags: `pipeline:gh-actions-itch`


### P9-09 (legal)

**Q:** Legal basics: will there be a company entity before contracts, IP assignment for every contractor, licenses for fonts, music and SFX, and has the name been searched for trademarks and existing Steam titles?

**A** _(confidence: medium)_: Before Steam: name trademark and Steam title search; check AI asset licences; Steam AI disclosure. No company entity needed for a free web launch.

Tags: `legal:pre-steam`


### P9-18 (discovery)

**Q:** Where will the first thousand players hear about this game? Name the channels, the twenty creators whose audiences overlap, and who writes the two hundred personalised emails.

**A** _(confidence: medium)_: Short clips of family moments (troll, grave, chest) on r/roguelites, r/WebGames, r/indiegaming and TikTok/Shorts; itch.io front-page tags; then 20 small roguelite streamers. Agents draft, designer approves.

Tags: `discovery:clips-subreddits`


### P9-20 (platforms)

**Q:** Launch sequencing: which single platform launches first, and what triggers the ports? Who does the porting?

**A** _(confidence: medium)_: Launch free on the web (itch.io and own site); port to Steam when it feels ready, agents build the wrapper.

Tags: `launch:web-then-steam`


### P9-21 (post-launch)

**Q:** What is the plan after launch: patch cadence for the first two weeks, the first content update, DLC or nothing, and for how long?

**A** _(confidence: medium)_: Weekly fixes for two weeks after launch, then one content update (a fifth region or the new dynasty).

Tags: `postlaunch:one-update`


## Phase 10: Risks, assumptions and decisions

_Pre-mortem, killer assumptions, tensions between answers, the restated pitch, the one-page essence and the two-week prototype brief._


### P10-01 (pre-mortem)

**Q:** It is two years from now and the project failed. Tell me the most likely reason.

**A** _(confidence: medium)_: Most likely failure: not fun enough. Combat feel never matches the Hades bar and the world change does not pull players into one more run.

Tags: `premortem:not-fun`


### P10-02 (pre-mortem)

**Q:** Now the second and third most likely reasons.

**A** _(confidence: low)_: Designer picked only one cause. Interviewer-listed candidates not chosen: art pipeline stalls, agent leverage below assumption, world-state sprawl.

Tags: `premortem:single`

> Interviewer note: Unchosen causes stay in 09-risks as interviewer-identified risks.


### P10-03 (assumptions)

**Q:** Which assumption, if wrong, kills the game: that players want it (desirability), that you can build it (feasibility), or that it can pay for itself (viability)?

**A** _(confidence: medium)_: Desirability: that seeing the kingdom change pulls players into one more run.

Tags: `assumption:desirability`


### P10-04 (assumptions)

**Q:** What evidence do you have for that assumption today, and what is the cheapest test that could be run in two weeks?

**A** _(confidence: high)_: Evidence today: none from strangers (O8). Cheapest test: the two-day prototype with three roguelite strangers.

Tags: `evidence:none`

> Interviewer note: Inferred from P10-03 option text, accepted by designer.


### P10-05 (pillars)

**Q:** Which pillar are you least sure about, and what would convince you to drop it?

**A** _(confidence: medium)_: Least sure: every corner hides treasure. ~70 rooms each needing a real find risks loot confetti. Drop it if playtests show finds feel routine; concentrate treasure in fewer, better spots.

Tags: `pillar-shaky:corner-treasure`


### P10-06 (decisions)

**Q:** Looking at the decisions we recorded, which one did you make fastest, and should we revisit it now?

**A** _(confidence: medium)_: No decision revisited now; any decision that fails at the M1 gate gets revisited then.

Tags: `revisit:at-gate`

> Interviewer note: Most phase 3-6 answers were the interviewer's recommendation; low evidence until the prototype.


### P10-07 (tensions)

**Q:** Which two answers you gave feel in tension with each other? The interviewer will add any the contradiction rules flagged.

**A** _(confidence: medium)_: Biggest tension: 'super fun' with no build choices (D11) means push-or-bank and combat carry every decision.

Tags: `tension:fun-vs-no-choice`


### P10-08 (pitch)

**Q:** Read back the one-sentence pitch from P1-01. Does it still describe the game we ended up with? If not, restate it now.

**A** _(confidence: medium)_: Restated: 'An action roguelite where every death passes the sword to your heir, and the kingdom remembers everything your family did.'

Tags: `pitch:v2`


### P10-09 (one-page)

**Q:** What is the most important thing about this game that a new team member must understand in one page?

**A** _(confidence: low)_: The kingdom remembers: every system exists to show the player what their family changed. And dashing and smashing must be fun before anything else is built.

Tags: `onepage:remembers-and-fun`

> Interviewer note: Composed by the interviewer from P1-03, D14, D17 and O11; not asked directly.


### P10-10 (patterns)

**Q:** The research lists twenty patterns behind indie hits. Which ones do you intend to break deliberately, and why is your case different?

**A** _(confidence: medium)_: Deliberate breaks: #3 solo takes 3-7 years (betting on agent leverage, tested at M1); #10 cheap stylised art (betting AI generation makes medium-poly affordable); #20 fail small first (first game; O2 jam stays open); #7 co-op scales (single player on purpose).

Tags: `patterns:four-broken`

> Interviewer note: RC-10a. Each break is a risk in 09-risks.


### P10-11 (prototype-brief)

**Q:** The next two weeks: what exactly gets prototyped, what question does it answer, who plays it, and what result means go, pivot or stop?

**A** _(confidence: medium)_: Two weeks: build the D17 prototype (Three.js greybox, village plus ~8 rooms, move/dash/attack/smash, 2 enemy types, chests, one generation handoff with inherited chest and 2-3 changed rooms, telemetry) plus an art-pipeline spike (one heir, three age variants). Question: is dash-smash-explore fun, and does the change pull a second run? Players: the designer plus three roguelite strangers. Go/pivot/stop per D25.

Tags: `brief:d17`


### P10-13 (reconcile)

**Q:** Template for flagged contradictions: 'Earlier you said [X]; later you said [Y]. Which one bends, or is there a version where both hold?'

**A** _(confidence: high)_: C2 (P2-06 vs D4/D5): designer kept D4/D5; transformative AI is the opt-in layer (D10).

> Interviewer note: Template question used inline for C2.

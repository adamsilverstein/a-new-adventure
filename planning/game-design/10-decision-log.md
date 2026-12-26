<!-- Generated from interview.db by interview.py export on 2026-11-07. Regenerate rather than edit. -->

# Decision log


## D1: Throughput model: director plus agent teams  (accepted)

- **Area:** production
- **Date:** 2026-09-21T23:00:44
- **From questions:** P0-01, P0-02

**Decision:** Capacity is measured in director hours (about 6 per week) multiplied by agent engineering time, with an assumed leverage of roughly 100 agent hours per director hour. Historic solo-developer timelines are not used for calibration.

**Rationale:** Designer has 40 years of software experience and is leading agent teams structured like a medium-sized studio; the research's timelines assume human production hours.

**Alternatives considered:** Calibrate against research solo timelines (3-7 years); calibrate against small-team timelines (2-3 years)

**Consequences:** Scope decisions in phase 5 use director-hours plus agent leverage. The leverage figure is an assumption until the two-week prototype measures it; the prototype brief should record actual director hours in versus features out.


## D2: Launch platform: browser first, Steam later  (accepted)

- **Area:** production
- **Date:** 2026-09-21T23:45:40
- **From questions:** P0-07

**Decision:** The full game launches in the browser. A Steam build follows as a port.

**Rationale:** Designer's choice; avoids the multi-platform launch mistake (research 01, pattern 17) and a browser build doubles as a frictionless discovery channel.

**Alternatives considered:** Steam first with a browser demo; simultaneous launch

**Consequences:** Engine must have a first-class web export (Godot GDScript, Phaser, LÖVE via love.js). Asset budgets and load times must suit the browser. Save data lives in browser storage or a backend. Monetisation on the web is limited; premium revenue, if any, arrives with the Steam port. Steam page and wishlist timing in phase 9 apply to the port.


## D3: One persistent kingdom map, changed by time  (accepted)

- **Area:** world-structure
- **Date:** 2026-09-22T12:51:33
- **From questions:** P1-03, P1-03a

**Decision:** The kingdom is a single authored map that persists across runs; each death advances a generation and alters it (ruins, rebuilt castles, new inhabitants), rather than regenerating the layout.

**Rationale:** Essential experience (P1-03) is exploring unknown spaces with keys, locks and teleporters; that pleasure depends on learning a place. Generational change supplies the 'unknown' that roguelites usually get from procedural generation.

**Alternatives considered:** Fresh procedural map each run; fixed landmarks with procedural spaces between

**Consequences:** Hand-authored map plus per-generation state variants is the main content cost; needs a world-state model (which locations change, how). Knowledge carries across runs as a meta-progression layer. Keys/locks can span generations. Revisit scope in P5.


## D4: Runtime AI authority stops at place changes  (accepted)

- **Area:** technology
- **Date:** 2026-09-22T13:24:27
- **From questions:** P1-05, P1-05a

**Decision:** The runtime LLM writes dialogue, lore and descriptions, and chooses how places change between generations from authored states under authored rules. It does not run factions or invent places, creatures, items or quests.

**Rationale:** Keeps the persistent map (D3) coherent for keys, locks and teleporters while keeping the AI world logic in the hook (P1-05). Smaller scope means a smaller model, which helps browser-first (D2).

**Alternatives considered:** Words only; AI-driven factions and characters; AI invents new content at runtime

**Consequences:** Every place needs a set of authored generational states and transition rules. The AI output must be validated against those rules. Build-time AI can still author the states themselves.


## D5: Runtime LLM is an optional browser enhancement  (accepted)

- **Area:** technology
- **Date:** 2026-09-22T13:25:32
- **From questions:** P0-07, P1-05, P1-05a

**Decision:** The browser game runs fully on authored rules plus build-time AI text. A small in-browser model (WebGPU) is an opt-in download that adds live dialogue and live place-change choices.

**Rationale:** Keeps browser-first (D2) low-friction and playable on devices without WebGPU while keeping the AI world logic hook (P1-05) for players who opt in. D4's limited authority means the rule-based path is a full substitute, not a degraded game.

**Alternatives considered:** LLM required in browser; LLM only in the Steam version; hosted cloud model

**Consequences:** Two code paths for place changes (rules and LLM) that must produce states from the same authored set. The hook is only visible to opted-in players, so the opt-in must be easy to find and pitch. Test both paths.


## D6: Three design pillars  (accepted)

- **Area:** pillars
- **Date:** 2026-09-25T22:04:25
- **From questions:** P1-07, P1-08

**Decision:** 1 The kingdom remembers. 2 Every corner hides treasure. 3 Magic is found or earned, never bought.

**Rationale:** Pillar 1 carries the generational hook and legacy mechanic (D3, P1-04a). Pillar 2 is the exploration and discovery-reward loop named as the essential experience (P1-03). Pillar 3 keeps power tied to play.

**Alternatives considered:** 'Die proud' as a pillar; 'Curiosity, then danger'; 'Magic is found, not given' (excluded level-up magic)

**Consequences:** Refusals: no world reset or reroll; no save-scumming, one save per kingdom; no empty filler areas; no loot confetti; no buying magic, though shops may sell other goods. The runtime AI must respect world history.


## D7: Primary aesthetics: discovery and fantasy; expression is not a goal  (accepted)

- **Area:** aesthetics
- **Date:** 2026-09-25T22:05:18
- **From questions:** P1-09

**Decision:** Discovery and fantasy are the primary MDA aesthetics. Expression is explicitly not a goal.

**Rationale:** Discovery matches pillar 2 and the essential experience (P1-03); fantasy matches the magical kingdom and pillar 3. Excluding expression keeps scope off customization systems.

**Alternatives considered:** Challenge or narrative as primary; fellowship or submission as the non-goal

**Consequences:** No deep character creator, base building or decorating systems. Heirs can differ, but through play rather than a customization menu. Challenge and narrative support the primary two.


## D8: Runs are 10-15 minutes, chained 3-4 per sitting  (accepted)

- **Area:** structure
- **Date:** 2026-09-25T22:23:01
- **From questions:** P1-06, P2-01

**Decision:** A run (one heir's life) targets 10-15 minutes. The persona's 30-60 minute sitting holds 3-4 runs; the generational handoff is the one-more-run hook.

**Rationale:** Designer chose chained short runs (P1-06 session length vs P2-01 persona sitting). Hades and Dead Cells precedent.

**Alternatives considered:** 30-60 minute runs; short runs plus 15-minute stopping points

**Consequences:** Each run needs a complete arc in 15 minutes; the death-to-next-heir transition must be fast and show what changed immediately.


## D9: Challenge serves discovery  (accepted)

- **Area:** aesthetics
- **Date:** 2026-09-28T22:31:19
- **From questions:** P1-09, P2-04

**Decision:** Challenge is the persona's reason to show up but not a design aesthetic. Discovery and fantasy stay primary (D7); combat difficulty exists to make exploration and finds feel earned.

**Rationale:** Persona motivations (P2-04: challenge, power, discovery) overlapped D7 only on discovery. Designer chose to keep the game built around discovery and fantasy.

**Alternatives considered:** Add challenge as a third aesthetic; swap fantasy into the persona's top three

**Consequences:** Difficulty tuning (phase 4) judged by whether it makes finds feel earned, not by mastery for its own sake. Fantasy must be delivered even though the persona does not list it.


## D10: Transformative AI is the opt-in layer, not the baseline  (accepted)

- **Area:** technology
- **Date:** 2026-10-28T20:04:03
- **From questions:** P1-05a, P2-06

**Decision:** D4 and D5 stand unchanged. The runtime LLM stays limited to text and choosing place changes from authored states, and stays an optional download. 'More intelligent than any previous game' describes the experience of opted-in players, not the baseline game.

**Rationale:** Designer chose to keep the narrow, optional runtime AI (P2-06 vs D4/D5). Preserves browser-first low friction (D2) and a single validated set of authored states.

**Alternatives considered:** Widen runtime AI to encounters and magic (revise D4); make runtime AI required (revise D5); credit the intelligence to build-time authoring

**Consequences:** Marketing must not promise AI-driven magic or encounters at baseline. The opt-in must be easy to find and its payoff visible quickly, or the transformative claim reaches few players. Magic and encounters are fully authored or rule-based.


## D11: Automatic growth; power comes from found items that stack across runs  (accepted)

- **Area:** progression
- **Date:** 2026-10-28T20:13:28
- **From questions:** P2-11

**Decision:** No build choices for now: levels apply automatically and every magic item picked up just works. Items grant specific new powers that accumulate and stack across runs and generations. Offered-power picks (Hades-style boons) are deferred, to revisit after the prototype.

**Rationale:** The game is not for the manual-tuning player (P2-11); it focuses on fun over tinkering. Consistent with D7 (expression is not a goal) and pillar 3 (magic found or earned).

**Alternatives considered:** Pick one of two or three offered powers (deferred); limited item slots to equip; stat points or skill trees

**Consequences:** The per-run repeated choice must come from movement, combat and exploration (where to go, what to fight), not build decisions. Cross-generation stacking needs a counterweight (world or enemy growth) to keep challenge; handle in phase 4. Item powers must combine well automatically since players cannot opt out.


## D12: Genre: kept, odds accepted  (accepted)

- **Area:** market
- **Date:** 2026-10-28T20:14:27
- **From questions:** P2-05, P2-12

**Decision:** Stay an action roguelite with a fantasy RPG anchor; accept the genre's odds knowingly.

**Rationale:** The essential experience (enter, fight, find treasure, the world remembers) is an action roguelite. Intent is hobby first (P0-08), so market odds are context. Roguelike and RPG are consistently healthy genres.

**Alternatives considered:** Shift toward RPG/adventure (higher median revenue, less action); a stronger neighbour like roguelike deckbuilder

**Consequences:** Crowded action-roguelike space with Hades as the bar: combat feel must be strong and the hook must read fast. Watchability (Hades precedent) matters for discovery. Logged as a risk in 09-risks.


## D13: Trim the business questions; prioritise the prototype  (accepted)

- **Area:** process
- **Date:** 2026-10-28T20:17:26
- **From questions:** P0-08, P2-15

**Decision:** Skip the detailed Steam business questions (P8-16 trailer, P9-10 model, P9-11 price, P9-13 early access, P9-19 wishlist plan, P9-22 localisation) until the browser game earns a Steam port. Keep P2-15 (short form), P5-15, P9-18 and P9-20. Move to phase 3 next so the prototype can be defined and started.

**Rationale:** Intent is hobby first, Steam only if the browser game proves popular (P0-08). About 110-125 questions remained; the designer asked to shorten and to reach building sooner.

**Alternatives considered:** Ask the full bank; defer all of phase 9

**Consequences:** 08-market-and-business.md will be thin and marked provisional; revisit these questions at the Steam-port gate. Skipped via tag market:trimmed.


## D14: Core verb: explore  (accepted)

- **Area:** core-loop
- **Date:** 2026-10-28T20:19:37
- **From questions:** P3-03, P1-03

**Decision:** Explore (move into unknown space and open things) is the one verb. Fighting and inheriting serve it.

**Rationale:** Discovery is the primary aesthetic (D7); two of three pillars are about places and treasure (D6); challenge serves discovery (D9).

**Alternatives considered:** Fight (the Hades anchor); Inherit (the hook as a verb)

**Consequences:** Exploration feel (movement, opening, revealing) gets polished first, alongside combat. Every space needs something to uncover (pillar 2). Combat is tuned to make finds feel earned.


## D15: Loop: rooms inside runs inside generations  (accepted)

- **Area:** core-loop
- **Date:** 2026-10-28T20:20:33
- **From questions:** P3-05, P3-07, P3-14

**Decision:** Room loop: enter, fight or solve, loot, open the way on. Run loop: leave the family house, push deeper, die; the heir inherits a changed kingdom. The repeated choice is push on or bank it. Ultimate goal: the sealed treasure.

**Rationale:** Designer picks at P3-05, P3-07, P3-14; matches the essential experience (P1-03) and D8 run length.

**Alternatives considered:** Expedition runs with return as success; dungeon-only runs with a hub; endless chronicle with no goal

**Consequences:** Banking needs a safe route home or bank points; unbanked items need a death rule. The changed kingdom must show on the first screen of the next run (D8).


## D16: Talking is an interaction, not a verb  (accepted)

- **Area:** core-loop
- **Date:** 2026-10-28T20:21:07
- **From questions:** P3-02, P1-10

**Decision:** Conversation starts with the interact button, like opening a chest. No separate talk verb.

**Rationale:** Keeps the verb set small (P3-02) while supporting the remembering troll (P1-10) and runtime AI dialogue (D4).

**Alternatives considered:** Ambient barks only; a full dialogue verb with choices

**Consequences:** Dialogue has no choice trees by default; memory shows in what NPCs say and do. Interact prompts must distinguish people from objects.


## D17: Prototype: the toy plus one generation  (accepted)

- **Area:** prototype
- **Date:** 2026-10-28T20:23:07
- **From questions:** P3-15, P3-19, P3-20

**Decision:** Build in 1-2 days: Three.js angled greybox, village plus ~8 rooms, move/dash/attack/smash, 2 enemy types, chests; death passes to an heir who opens the inherited chest and finds 2-3 rooms changed. Out: spells, guardian, runtime AI, art, audio, map and tree screens.

**Rationale:** Söderström's rule (finding 3); the designer's directive that the game be super fun (O11) means fun must be proven before content. Tests the toy (P3-15) and the hook in one build.

**Alternatives considered:** Feel toy only; memory loop only

**Consequences:** Go if players dash-smash for fun unprompted and start a second run to see what changed; pivot if only one of the two lands; stop if neither does. Also the first real measure of agent leverage (O1).


## D18: Death leaves a relic; failure is cheap  (accepted)

- **Area:** challenge
- **Date:** 2026-10-28T20:25:26
- **From questions:** P4-04, P3-14, P4-02

**Decision:** On death, unbanked loot stays where the heir fell as a recoverable relic or grave. The next heir is playing in under 10 seconds. World changes from deeds are permanent.

**Rationale:** Finding 10 (failure designed to be cheap); keeps push-or-bank (P3-14) meaningful without harsh loss; reinforces 'the kingdom remembers' (pillar 1).

**Alternatives considered:** Lose unbanked loot forever; keep everything

**Consequences:** Death spots become world features that persist; relics need a cap or decay rule so the map does not fill. Guardians can be passed peacefully, so reputation state must persist per family.


## D19: Growth ranks world over items over skill; stacking has diminishing returns  (accepted)

- **Area:** progression
- **Date:** 2026-10-28T20:27:09
- **From questions:** P4-13, P4-16, P4-08, D11

**Decision:** The kingdom's state is the main growth axis, then stacked magic items (diminishing returns), then player skill; levels are automatic background. Health and carried loot never persist.

**Rationale:** Pillar 1 (the kingdom remembers); D11 cross-generation stacking needed a counterweight (risk 9).

**Alternatives considered:** Items first (genre default); skill first (Hades)

**Consequences:** Item stacking curve must flatten; guardians and regions scale by region, not by heir count. Amended 2026-12-23 (#569): ordinary rooms also grow more dangerous with broken seals and major items, old rooms included, up to a cap; still never with heir count. New-dynasty restart is the post-win mode.


## D20: Scope tier: medium, four regions  (accepted)

- **Area:** scope
- **Date:** 2026-10-28T20:30:18
- **From questions:** P5-02, P5-10, P5-12, P5-05

**Decision:** Launch with the village hub, four regions (forest, river and bridge, castle dungeon) and the sealed chamber: ~70 rooms, ~210 room-states. Fallback: the village + forest slice. Cut order: castle dungeon, runtime AI opt-in, new-dynasty mode.

**Rationale:** Throughput at ~10 director minutes per room-state gives ~150-200 director hours against 150-300 available (P5-10). Finding 15 says solo games take 3-7 years; leverage is unproven (O1).

**Alternatives considered:** Small: village + 2 regions; large: full 20-30 hour vision

**Consequences:** Re-run the throughput maths after the prototype with measured leverage. If the measured figure is well below the assumed 100x (D1), drop to the small tier.


## D21: Story told by the world through salience storylets  (accepted)

- **Area:** narrative
- **Date:** 2026-10-28T20:41:35
- **From questions:** P6-02, P6-04, P6-05, P6-10, P6-11, P6-14

**Decision:** Warm, bittersweet storybook fantasy. The protagonist is the family line. Spine: the founder's oath. Antagonist: time and the seal guardians. Delivery ~60% environmental, 25% short lines, 10% chronicle, 5% seal cinematics. Structure: salience-based storylets keyed to world state. Budget ~1,500 text lines, no voice, no portraits. One ending.

**Rationale:** P2-03 (story told by the world, not dialogue); D4 authored states feed the storylets; finding 14 (as small as possible while changing what players want); Papers Please small-asset precedent.

**Alternatives considered:** Linear spine; branching history; Hades-style dialogue-heavy delivery; voiced lines; multiple endings

**Consequences:** Every authored place state needs tagged storylets. Runtime AI (opt-in) may rewrite wording only. 'Spare' needs a combat mechanic. Tone rules out gore and grimdark.


## D22: Art: medium-poly 3D from modular kits  (accepted)

- **Area:** art
- **Date:** 2026-10-28T20:46:52
- **From questions:** P8-07, P8-08

**Decision:** Medium-poly 3D (not chunky), agent-generated and designer-curated, at a fixed three-quarter camera. Built from per-region modular kits and one shared humanoid rig with age variants and retargeted animations. Forbidden word: gritty (proposed).

**Rationale:** Designer's choice at P8-07. Finding 18: art style is a production decision; modular kits and a shared rig keep the ~210 room-states and heir variants affordable.

**Alternatives considered:** Chunky low-poly (recommended, cheaper); HD-2D sprites; voxel

**Consequences:** Higher per-asset cost and consistency risk than low-poly; the AI 3D pipeline (generation, cleanup, rigging) is a top technical risk to validate in the slice. Prototype stays greybox. Fallback: lower poly.


## D23: Engine: Three.js with a small TypeScript stack  (accepted)

- **Area:** technology
- **Date:** 2026-10-28T20:50:06
- **From questions:** P0-06, P2-08, P9-07

**Decision:** Three.js, TypeScript, Vite, Rapier (wasm) physics, Howler/WebAudio, custom room and world-state system. Desktop wrapper chosen at the Steam port.

**Rationale:** Browser-first (D2); plain-text, code-first stacks suit coding agents and let them close the loop by driving a browser (research 03 section 1); MIT license; designer's preference (P2-08).

**Alternatives considered:** Babylon.js (more built in); Godot 4 (editor, console via W4)

**Consequences:** Physics, animation, audio, UI and tooling are assembled, not given. No console path. Switch trigger: collisions or retargeting costing over a week in month one.


## D24: Playtest cadence: strangers from the prototype  (accepted)

- **Area:** production
- **Date:** 2026-10-28T20:50:06
- **From questions:** P9-05, P4-02

**Decision:** Prototype goes to the designer plus three roguelite strangers via itch.io; 3-5 fresh strangers per milestone; silent observation then questions; run telemetry from the prototype.

**Rationale:** Finding 12 (solo developers are blind to difficulty); Valve's cadence; O8, O11, O12.

**Alternatives considered:** Friends first; designer only

**Consequences:** Need an itch.io page and a recruiting channel by the end of week one. Telemetry is in the prototype scope.


## D25: Gate at M1: fun with strangers plus measured leverage  (accepted)

- **Area:** production
- **Date:** 2026-10-28T20:51:08
- **From questions:** P9-01, P9-02, P3-20

**Decision:** After the prototype: go if 2 of 3 strangers dash-smash unprompted and start a second run to see what changed; pivot if one; stop and rethink if neither. Re-run the P5-10 throughput maths with measured leverage. Milestones are undated.

**Rationale:** D17 prototype goals; O1 leverage unmeasured; O11 super-fun directive.

**Alternatives considered:** Designer's fun alone; stricter all-three gate; dated milestones

**Consequences:** No content production before the gate passes. Undated milestones remove a cut-to-fit deadline (finding 17); the runway end is the implicit one.


## D26: Pitch restated  (accepted)

- **Area:** pitch
- **Date:** 2026-10-28T20:54:04
- **From questions:** P1-11, P10-08

**Decision:** 'An action roguelite where every death passes the sword to your heir, and the kingdom remembers everything your family did.'

**Rationale:** Leads with the anchor (P2-05), then the hook (P2-06); shorter than P1-11.

**Alternatives considered:** Original P1-11 pitch

**Consequences:** Use on the itch.io page and in clips.


## D27: M1 gate: go to M2 on the designer's read  (accepted)

- **Area:** production
- **Date:** 2026-10-29T12:24:02
- **From questions:** P9-01, P9-02

**Decision:** Go to M2 (village + forest slice). Scored by the designer alone, no stranger sessions. Half A (dash-smash) passes: the basic mechanics feel good and are fun on their own. Half B (run 2 to see what changed) was not tested and stays unproven.

**Rationale:** The M1 build is too thin to judge the full game: greybox art, placeholder audio, eight rooms and no magic or progression. The core feel is a solid foundation, so more game is worth more than a stranger test of this one.

**Alternatives considered:** Run the three stranger sessions first (D24, D25); pivot to fix a weak half in M1

**Consequences:** Supersedes the stranger requirement of the D25 gate for M1 only. Half B moves into the M2 stranger playtest (#34), which must check that players notice and seek out generational change. M2 priorities from the designer: art and audio passes, level design, magic and progression. Agent leverage (O1) is still unmeasured.


## D28: M2 first magic item: the Ember charm  (accepted)

- **Area:** design
- **Date:** 2026-10-29T13:32:29

**Decision:** The first magic item is the Ember charm, a spell on a new Cast button: a short fire bolt that smashes pots, hurts enemies and burns brambles, leaving scorch marks the kingdom keeps. Later copies from the forest shrine add damage and radius with diminishing returns.

**Rationale:** Designer chose the recommended option in the M2 brief review

**Alternatives considered:** A passive item with no new button; a dash upgrade that leaves a fire trail

**Consequences:** Adds the cast action and spell:attack contract (14-m2-brief.md); tasks #56, #64.


## D29: M2 art look: warm storybook  (accepted)

- **Area:** art
- **Date:** 2026-10-29T13:32:29

**Decision:** The art pass aims for a warm storybook look: flat-shaded medium-poly with soft gradients, a warm low sun, saturated greens and terracotta, and a warm rim light on the heir.

**Rationale:** Designer chose the recommended option in the M2 brief review

**Alternatives considered:** Painterly textures generated in code; toon outlines with two-tone shading

**Consequences:** Answers O6 for M2. Sets the palette and lighting in src/art (#51) and the kits (#60).


## D30: M2 music: synthesised in the repo  (accepted)

- **Area:** audio
- **Date:** 2026-10-29T13:32:29

**Decision:** M2 music is synthesised in the repo with WebAudio: music-box and soft pad voices, a village theme with exploration and combat layers mixed by game state, and the heirloom chime in each generation's key. No downloaded assets.

**Rationale:** Designer chose the recommended option in the M2 brief review

**Alternatives considered:** Sound effects and chime only, music in M3; AI-generated tracks committed by the designer

**Consequences:** Tasks #52, #66, #67. An AI-music swap stays possible later through the same mixer.


## D31: M2 forest layout: two branches and a generational shortcut  (accepted)

- **Area:** design
- **Date:** 2026-10-29T13:32:29

**Decision:** The 15-room forest has two branches that rejoin at the thorn maze before the guardian, plus a shortcut home to the village that the woodcutters clear from generation 2.

**Rationale:** Designer chose the recommended option in the M2 brief review

**Alternatives considered:** One linear path of 15 rooms; an open hub with spokes

**Consequences:** Room graph in 14-m2-brief.md; tasks #50, #53, #54, #61, #62.


## D32: M2 seal guardian: the Old Stag  (accepted)

- **Area:** design
- **Date:** 2026-10-29T13:32:29

**Decision:** The forest seal guardian is the Old Stag, a centuries-old forest spirit. At low health it kneels; the heir spares it by walking away or slays it with one more strike. If an earlier heir spared it, later heirs find it friendly and it lets them pass to the seal; if one slew it, its fawn guards the glade, warier and harder.

**Rationale:** Designer chose the recommended option in the M2 brief review

**Alternatives considered:** A forest troll; fight-only in M2 with sparing deferred to the bridge troll in M3

**Consequences:** Guardian memory and seal records in KingdomSave; tasks #65, #71, #73.


## D33: Grandfather's chest: the stash opens two generations later  (accepted)

- **Area:** design
- **Date:** 2026-10-29T13:32:30

**Decision:** The first heir to walk into old-shrine leaves the family blade in a crest-locked chest; it opens only for that heir's grandchild (generation + 2), playing the push-in, the ancestor flicker and the blade's glow (ancestor-blade).

**Rationale:** Designer chose the recommended option in the M2 brief review

**Alternatives considered:** A player-chosen stash; an authored chest that always triggers in generation 2

**Consequences:** Stash records in KingdomSave; task #70. With three generations in the slice, generation 3 opens generation 1's chest.


## D34: M3 plan: one region per step, built after the M2 playtest  (accepted)

- **Area:** production
- **Date:** 2026-10-30T08:45:37
- **From questions:** P9-01, P5-05, P6-14

**Decision:** M3 goes one region per step. M3a: the river and ruined bridge (about 15 rooms, three generational states each, the troll guardian with spare or slay, and the ranged caster's role). M3b: the castle dungeon (keys, the teleport network, the tank enemy), still first on the cut list. M3c: the sealed chamber (about 2 rooms, the finale). Each step ships to itch.io and gets a short check before the next starts. M3 is planned now and built after the M2 stranger playtest (#34), whose findings may reshape M3a. Agents draft text lines and magic items against a style guide; the designer spot-checks a sample of each batch, about 10 minutes per room-state.

**Rationale:** Designer's call on 2026-10-30 (#134). One region at a time gives a playable, shippable build after each step and a cut point before the castle; building after #34 means the half-B evidence shapes the river instead of arriving after it; sampled review keeps text and item curation inside the 6 hours a week.

**Alternatives considered:** Build all of M3 in one wave like M2; start building M3a before #34 reports; the designer reviews every line and item

**Consequences:** 15-m3-brief.md details M3a and sketches M3b and M3c. The M3a gate is a short check, not a full stranger playtest. A style guide and per-batch review sheets are wave 1 work. Director minutes per batch are logged, so O1 (leverage) finally gets a measurement.


## D35: M3a travel: a waystone pair lit by the forest seal  (accepted)

- **Area:** design
- **Date:** 2026-10-30T09:34:55
- **From questions:** P5-08

**Decision:** Breaking the forest seal lights a waystone pair, the village square to the seal-stone. Runs still start in the village; the forest stays one step away for its shrine, stash and changes.

**Rationale:** Designer chose the recommended option in the M3 brief review (2026-10-30)

**Alternatives considered:** Walk through the forest every run; start runs at the last broken seal

**Consequences:** waystones in KingdomSave, waystone:travel and waystone:lit events; task W1-11. Changes favour the area the heir was in, so forest changes still get seen.


## D36: The bridge troll takes a 30-coin toll  (accepted)

- **Area:** design
- **Date:** 2026-10-30T09:34:55
- **From questions:** P1-10, P3-14

**Decision:** The troll's toll post takes 30 coins from the pouch for safe passage (outcome paid), alongside fight, spare and slay. Paying mends the bridge for the next heir; the troll names who paid.

**Rationale:** Designer chose the recommended option in the M3 brief review (2026-10-30)

**Alternatives considered:** No toll: fight, spare or slay like the stag; a toll paid in an item

**Consequences:** First use of coins beyond banking (02 Economy). GuardianOutcome adds paid, GuardianMemory adds paid; pouch:spend contract; tasks W2-04, W2-05.


## D37: The river changes on its own, bounded  (accepted)

- **Area:** design
- **Date:** 2026-10-30T09:34:55
- **From questions:** P5-08

**Decision:** Every third generation after the family first reaches the river, it floods (then silts the next time) up to five river rooms at once, on top of the usual 2-3 deed-driven changes. Same rooms for the same seed, never a reroll.

**Rationale:** Designer chose the recommended option in the M3 brief review (2026-10-30)

**Alternatives considered:** Deed-driven changes only, like the forest; a region-wide water level every river room follows

**Consequences:** region:event and regionEvents in the save; ChangeReason adds flood; task W1-10.


## D38: Director minutes are logged per review sheet  (accepted)

- **Area:** production
- **Date:** 2026-10-30T09:34:55
- **From questions:** P0-02

**Decision:** Each content review sheet carries one Minutes line, which the lead copies to docs/director-log.md (date, batch, minutes, pass or return).

**Rationale:** Designer chose the recommended option in the M3 brief review (2026-10-30); the only way to measure leverage (O1)

**Alternatives considered:** A rough weekly total; no logging, estimated from timestamps

**Consequences:** Task W1-02 creates the log. O1 gets its first measurement from batch A1.


## D39: The M3a check: Adam plus one returning stranger  (accepted)

- **Area:** production
- **Date:** 2026-10-30T09:34:55
- **From questions:** P9-01

**Decision:** The M3a check is one session of about 45 minutes played by the designer, plus one returning #34 stranger if one is willing, with telemetry.

**Rationale:** Designer chose the recommended option in the M3 brief review (2026-10-30); D34 asked for a short check

**Alternatives considered:** The designer alone; 3-5 fresh strangers

**Consequences:** Task W4-02. A full stranger round waits for the launch build.


## D40: Magic item target drops to about 25  (accepted)

- **Area:** progression
- **Date:** 2026-10-30T09:34:55
- **From questions:** P5-10

**Decision:** The game targets about 25 magic items instead of about 40: six in M2, seven in M3a, about eight in M3b and about three in M3c.

**Rationale:** Designer chose the recommended option in the M3 brief review (2026-10-30); 40 would mean stat items that blur together or unplanned side caves

**Alternatives considered:** Keep 40 with extras in side caves after launch; decide at the M3b brief

**Consequences:** Updates the throughput table in 03 and 15-m3-brief.md.


## D41: Defender of the Crown's painted look on set-piece moments only  (accepted)

- **Area:** art
- **Date:** 2026-11-01T20:48:43

**Decision:** The Amiga Defender of the Crown painted pixel look (option A from the #171 look-dev spike) goes on set-piece moments only: the generation card, the chest close-up, the family tree portraits and store art. Play keeps the current 3D look. The aim, in the designer's words: the high-quality pixel aesthetic of Amiga's Defender of the Crown, brought into the modern era with 3D or 2.5D rendering.

**Rationale:** Designer chose option A in the #171 look-dev review (2026-10-30). In play the 1 px outline turned the heir into a stick figure, faces shrank to 3-4 px and the 32-colour play palette cooled the warm light, so play lost the costume read the family relies on (#162). The painted moments carried the Defender of the Crown feel.

**Alternatives considered:** B: the full Amiga look in play, tuned after #34; C: a light pixel hint in play (640 wide, palette and dither, no outline)

**Consequences:** Play keeps D29's warm storybook look. The spike's portrait stage and painted pass move behind a setting instead of the ?look=amiga flag. #171 stays a draft until after #34. Pays off only with D42's F1 and F2.


## D42: Chest scene: build F1 and F2 now, F3 after #34  (accepted)

- **Area:** design
- **Date:** 2026-11-01T20:48:43

**Decision:** From the chest close-up review (16-art-readability.md, #162), build F1 (the ghost keeps the family colours) and F2 (both faces turned to the camera) now, before the stranger playtest. F3 (age order, so a young heir opens the chest) waits for the #34 report.

**Rationale:** Designer's choice (2026-10-30). F1 and F2 are pure staging, and the clip is the store-page moment; F3 changes which age each generation is played at, so it waits for evidence.

**Alternatives considered:** Build F1-F3 now; wait for #34 for all three

**Consequences:** F1 in stash-scene.ts (buildAncestorFigure), F2 in stash.ts (STAGE.kneel, STAGE.ancestor, STAGE.focus). Both change what a stranger sees in the chest scene. F3 (AGES order in rules.ts) is revisited with the #34 report.


## D43: AI disclosure covers the text, the code, and the code-built art and audio  (accepted)

- **Area:** market
- **Date:** 2026-11-02T08:50:39

**Decision:** Both stores disclose AI use, and the public statement covers the code-built art and audio as well as the text. Steam: Pre-Generated, with a statement that says AI coding assistants wrote the code that builds the 3D models, animation, music and sound, that no image, 3D or audio generation models were used, and that the in-game text was written with AI. itch.io: Generative AI disclosure Yes, ticking Code and Text & Dialog, with the same statement at the end of the page description to cover the art and audio. The statement makes no claim that the developer reviewed every shipped line.

**Rationale:** Designer's choice (2026-11-02) on open questions 1, 2 and 5 of the #161 note. Disclosing the art and audio costs one sentence and heads off a 'they hid it' thread. The designer does not review every shipped line, so the statement must not say so. itch's procedural exemption covers art and sound made at runtime, so the statement carries them instead of the Graphics and Sound tags.

**Alternatives considered:** Disclose only the text and treat procedural output as not generative AI; also tick itch's Graphics and Sound tags; say every line was reviewed and edited by the developer

**Consequences:** Final wording in planning/research/steam-ai-policy.md and docs/ITCH-PAGE.md. If an image, 3D or audio model ever makes shipped content or a store asset, both disclosures change before it ships. Resolves O3 with D44.


## D44: The opt-in in-browser model stays off Steam  (accepted)

- **Area:** technology
- **Date:** 2026-11-02T08:50:39

**Decision:** D5's opt-in in-browser model does not ship in the Steam version, so the Steam launch discloses Pre-Generated only, with no Live-Generated entry or guardrails description. The model may still exist as a browser-only extra.

**Rationale:** Designer's choice (2026-11-02) on open question 3 of the #161 note. Keeps the first Steam review to one disclosure, with no model licence or guardrails to describe.

**Alternatives considered:** Ship the model on Steam and disclose it as Live-Generated with guardrails; decide at the Steam port

**Consequences:** Adding the model to Steam later means a Steam Support ticket, because survey answers lock once the store page is approved. The Live-Generated drafts in steam-ai-policy.md stay as notes for that case. D5 is unchanged for the browser build.


## D45: M2 gate: AI proxy go, stranger test deferred  (accepted)

- **Area:** production
- **Date:** 2026-11-02T14:20:18
- **From questions:** P9-01, P9-02

**Decision:** Proceed with M3 planning on the AI-proxy result of the M2 playtest (#34). Fix the playtest findings first. A human stranger test runs when testers are available. Dash-smash unprompted: 2 of 3 AI players. Run 2 to see what changed, across runs 2 and 3 (the #34 rule): 2 of 3.

**Rationale:** Designer's call (2026-11-02): no human testers were available, so three AI players played a release build of fc7ac3d blind in headless browsers, each as a stranger persona. Scored per half in docs/playtest/sessions/gate.md, with half B on the #34 rule (runs 2 and 3 both). AI1 and AI2 smashed pots off the path; AI3 only smashed what was in the way. All three pressed Continue and walked into a changed room after its tell in run 2. In run 3 AI2 did again and AI1 avoided the changed room. AI3's run 3 lasted 12 s (0.24 active min), a driving artifact like the other early deaths, so it is scored like the 'stopped before run 3' clause, which makes B 2 of 3 and the outcome a rule-based go. Counted as a no instead, B would be 1 of 3: a pivot with weak half B. AI players aren't strangers under D24, so this is a proxy: it finds bugs, UI and readability problems but can't prove fun. The designer's own play of the M2 build ('pretty fun', 'lots to improve but going in the right direction', exits hard to find, especially south) doesn't count but points the same way.

**Alternatives considered:** Wait for human strangers before any M3 work (D24, D34); count AI3's 12 s run 3 as a no, making B 1 of 3 and a pivot on half B

**Consequences:** The merged findings in gate.md become follow-up issues, fixed before M3a build work: exits that don't read or fire, untaught mouse aim and controls, attack skipping the generation card, stray tell labels, blocked exits with no feedback, story text slips, early difficulty (O12) and telemetry gaps. O8 and O11 stay open until humans play; O12 stays open with tuning data from three runs. Leverage and input latency were not measured.


## D46: Steam capsule source: an in-game render of the grandfather's chest  (accepted)

- **Area:** market
- **Date:** 2026-11-02T14:20:25
- **From questions:** P8-08, P0-11

**Decision:** The Steam capsule starts from an in-game render: a still from the grandfather's-chest scene in the painted set-piece look (D41). No commissioned art and no image-model art.

**Rationale:** Designer's choice (2026-11-02) on open question 4 of planning/research/steam-ai-policy.md, the recommended option. A real render keeps the capsule truthful, needs no extra disclosure under D43, and avoids the documented backlash against AI capsules. The chest scene is already the store-page moment (D42), and D41 puts the painted look on store art.

**Alternatives considered:** A commissioned human artist; image-model art, disclosed

**Consequences:** Picks the source only. O10 stays open for the capsule design itself: framing, colours, title treatment and thumbnail readability at Steam's sizes.


## D47: No image or audio models; everything is code-built  (accepted; the code-built part superseded for audio by D49)

- **Area:** art
- **Date:** 2026-11-02T14:20:25
- **From questions:** P0-11

**Decision:** From now on no image or audio generation models make shipped content or store assets. Art, 3D models, animation, music and sound are all built in code, as they are today.

**Rationale:** Designer's choice (2026-11-02) on open question 7 of planning/research/steam-ai-policy.md. P0-11 expected AI-generated art and audio to ship; the M1 and M2 builds made all of it in code instead, and the D43 statement says no image, 3D or audio models were used.

**Alternatives considered:** Keep P0-11's plan for model-generated art and audio, and change both disclosures when it ships

**Consequences:** The 'no image, 3D or audio generation models' sentence in the D43 statement stays true and stays in. Updates P0-11's expectation. If a model is ever used for shipped content or a store asset, this decision is superseded first and both disclosures change before it ships (D43).


## D48: Audio direction: a natural mbira and marimba waltz that moves with play  (accepted)

- **Area:** audio
- **Date:** 2026-11-07T21:45:13

**Decision:** Keep the storybook waltz and the heirloom motif, but replace today's synth timbres with mbira and marimba-like struck tines and bars that sound natural rather than synthesised. Music may be rendered in advance and shipped as audio files, still built in code (D47 stands). The music carries the mood: it is highly dynamic and responsive to the scene, so there are no village or forest ambient beds for now (the M3 river bed stays planned). Adam's answers on the mix (raise the music about 6 dB, fix the quiet cues first) and on death (its own sting, the heirloom motif slowed and minor) match what #227 already shipped. Still to do: the new instruments; fight-layer fills and a lift when a fight starts; a B theme and variations that change as the player gets further into the world; more moods for the music director to react to; and, with fair levels in place, which cues grate.

**Rationale:** Designer's answers to the #219 listening pack (2026-11-07). The waltz ties to the heirloom chime, the game's signature, but today's tone reads as synthesised. Adam allowed AI-generated audio, then chose code-built, pre-rendered stems as the route, which needs no account and keeps the D43 and D47 disclosures true.

**Alternatives considered:** A darker folk palette (fiddle, lute, drone); AI-generated stems from an external music tool, which would supersede D47 and change both disclosures; quiet synthesised ambient beds for village and forest

**Consequences:** Pre-rendered stems add audio files to the build, so bundle size and loading need watching. Follow-up issues split the remaining work: the new instruments, fight fills, a longer score that varies with depth and mood, and the remaining cues. No reference soundtracks were named; the next listening pack is the check.


## D49: Audio direction: recorded samples, a guitar base with klezmer guests, dry woody effects, a cimbalom chime  (accepted)

- **Area:** audio
- **Date:** 2026-12-03

**Decision:** The sound moves from code-built synthesis to real recordings shared under CC0 or other unrestricted terms, each credited in the game. Music: a fingerpicked guitar base, with klezmer (clarinet, violin, D freygish) as a guest only at chosen moments: the river, the guardians and the death sting. Effects: family A from the #434 pack, dry and woody, with the guitar for the musical bits. The heirloom chime moves to the cimbalom. The waltz score in #412 is dropped and the score starts fresh on the blend, keeping #412's list (the A, B, A' form, depth players, the low-health mood, the director's inputs). Still no image or audio generation models.

**Rationale:** Designer's picks from the #434 listening pack (2026-12-03): sketch 03 for the music, family A for the effects, the cimbalom for the chime, and yes to recorded samples. Small synth timbre changes didn't register; real instruments did.

**Alternatives considered:** Ethereal guitar alone (sketch 01); the klezmer doina throughout (02); a slow ambient bed (04); today's waltz (05); effects families B (soft and rounded) and C (weighty, with a low thump); the guitar, vibraphone, piano or clarinet for the chime

**Consequences:** Supersedes D47's "everything is code-built" for audio; its "no image or audio models" part stands. The D43 statements on the itch and Steam pages now say some sound is cut from free-use recordings, credited in the game. Recordings are listed with their source, author and licence in `src/systems/audio/samples/sources.ts`, which the pause menu's credits read. Work is tracked in #474, in slices: the sample pipeline with credits and effects family A first, then the cimbalom chime, the blend score, the klezmer guest moments and the remaining cues.


## D50: An heir can come home, grow old, and leave one shield  (proposed)

- **Area:** progression
- **Date:** 2026-12-25

**Decision:** At the family house an heir who has broken a seal, or brought home 200 coins in this life, may choose to stay by the fire. The next heir gets one plain shield that turns one, two or three whole blows (from 0, 300 and 400 coins brought home), then splits. Hits under half a heart slip past it, so small bites can't wear it away. It is replaced or lost at every handoff, so it never adds up. A quiet life changes two rooms where a fall can change three, and leaves no relic. A short painted scene shows the old heir handing the shield on. Claude made these choices for #589, from captures and a simulation, under the limits in D11 and D19; Adam has not reviewed them.

**Rationale:** In scripted playtests, once everything new had been seen the only way on was to die on purpose, and coins had almost no use. A shield is earned and not magic, so D11 holds, and it turns blows rather than raising a number, so nothing grows. The coin marks come from the playtests: later lives brought home about 270 coins at the median, 17 of 32 reached 200, 10 reached 300 and 6 reached 400.

**Alternatives considered:** Extra hearts or a better sword (power that persists); coins handed on (a second bank); marks of 100, 250 and 500 (the first came too early, and later lives almost never reached the last); as many changed rooms as a fall (staying early would then move the kingdom on faster than living)

**Consequences:** Over ten generations in the simulation (300 families), always falling gives 30.0 changed rooms and no blows turned; staying as soon as offered gives 21.2 and 7.7; staying only for the best shield gives 26.2 and 10.2. No heir is more than three blows tougher than one whose family always falls. The simulation is a sketch of a life, a check on stacking and not on difficulty, so the marks need a look once people have played with them.

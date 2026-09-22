# How Great Games Are Designed: Methodology and Frameworks

A research digest of the design methods, frameworks and rules of thumb used by successful studios and indie designers. Every section cites its sources; the final section distills them into the questions a designer should be able to answer before building.

---

## 1. Core gameplay loop design

**What a core loop is.** The core loop is the smallest repeatable cycle of action, feedback and reward that a player performs over and over. The idea entered common use through Bungie's Jaime Griesemer, who said of Halo: "there was maybe 30 seconds of fun that happened over and over and over and over again. And so, if you can get 30 seconds of fun, you can pretty much stretch that out to be an entire game." Griesemer later noted people misread this as "30 seconds is enough"; his actual point was to focus the team on moment-to-moment play before anything else ([Engadget interview](https://www.engadget.com/2011-07-14-half-minute-halo-an-interview-with-jaime-griesemer.html), [Clarity Potion](https://claritypotion.com/2024/04/15/30-second-fun-focusing-principle/)).

**Micro, macro, meta.** Most practitioners layer three loops ([Cheng-Wei Hu, "Three Game Loops"](https://chengweihu.com/io/three-game-loops/), [Samuel Agudelo, "Micro, Macro & Meta Grouping"](https://medium.com/@HAMSOFT/game-design-using-micro-macro-meta-grouping-bff507b1c77e), [vsquad](https://vsquad.art/blog/what-gameplay-loop-types-core-loops-explained)):

- **Micro (seconds):** the verb itself. Jump, shoot, place a card, swap a tile. Should resolve in 1 to 5 seconds and produce a first reward within 30 to 60 seconds of play.
- **Macro (minutes to a session):** the run, the level, the day. Enter area, fight, loot, exit. In Hades this is one escape attempt; in Balatro one ante.
- **Meta (across sessions):** unlocks, story reveals, mastery, collection. Hades ties every death back to the House and a new conversation, so the meta loop advances even when the macro loop fails ([Game Developer on Hades' death loop](https://www.gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)).

**Indie examples.**
- *Balatro* began as a multiplayer card game prototype in December 2021 and had "the bones of Balatro" (the CHIP x MULT scoring mechanic) within weeks; Jokers arrived in February 2022 and boss blinds shortly after. LocalThunk deliberately avoided playing other deckbuilders to "naively explore" the space ([The Balatro Timeline](https://localthunk.com/blog/balatro-timeline-3aarh)).
- *Vampire Survivors* strips the micro loop to movement only, and lets the macro loop (weapon evolution over a 30 minute run) carry the game.
- *Spelunky*'s hook was procedural levels layered over a tight micro loop; Derek Yu's framing is that the loop must be repeatable enough to make "one more run" natural ([GameDiscoverCo](https://newsletter.gamediscover.co/p/how-spelunky-got-its-procedural-hook)).

**Evaluating 30 seconds vs 30 hours.**
- *30 seconds:* Kyle Gabler's rule is "build the toy first": the core mechanic with no goals or win state. If it is not fun to fiddle with, nothing on top will fix it ([Gabler, "How to Prototype a Game in Under 7 Days"](https://www.gamedeveloper.com/game-platforms/how-to-prototype-a-game-in-under-7-days)). Schell's Lens of the Toy asks the same: "If my game had no goals, would it still be fun? When people see my game, do they instantly want to interact with it?" ([Schell lens notes](https://notesbylex.com/the-art-of-game-design-a-book-of-lenses-2nd-edition-by-jesse-schell)).
- *30 hours:* Supergiant chose Hades' genre specifically because it was "extensible, and not just a one-and-done game", and valued "designs that let you experiment" so players "discover different successful playstyles as you go" ([Game Developer on Hades' process](https://www.gamedeveloper.com/design/supergiant-s-fourth-outing-i-hades-i-introduces-a-more-mature-organized-dev-process)). Schell's Lens of Emergence quantifies this: how many verbs, how many objects each verb acts on, how many ways to reach a goal. Zukowski's demo benchmark is a practical proxy: a median (not average) demo playtime under 24 minutes signals a fundamental problem ([Zukowski, wishlist diagnostic](https://howtomarketagame.com/2023/12/05/why-am-i-not-getting-wishlists-a-step-by-step-solution/)).

---

## 2. Design pillars

**What they are.** Pillars are three to seven short statements of what the game is for. They are written before production and used as a filter: any feature that does not serve a pillar is cut, and any two pillars in conflict force a decision ([A Short Guide to Game Design Pillars](https://ch0m5.github.io/Game-Design-Pillars/)).

**Real examples.**
- **Bungie, Destiny (seven pillars):** a world players want to be in; a bunch of fun things to do; rewards players care about; a new experience every night; shared with other people; enjoyable by all skill levels; enjoyable by the impatient and distracted. Jason Jones on the first: "Is this world cool? Do I want to stay here? Do I want to learn more about it?" ([Destinypedia](https://www.destinypedia.com/Seven_Pillars_of_Design)).
- **Supergiant, Hades:** the one-line premise was "a roguelike dungeon crawler where you defy the god of death." The implicit pillars: extensible and replayable rather than one-and-done; overlapping systems that reward experimentation; a story that unfolds serially; reactivity, "those moments where you feel the game is paying attention"; and an explicit early goal "to take the pain out of dying and having to restart" ([Game Developer, process](https://www.gamedeveloper.com/design/supergiant-s-fourth-outing-i-hades-i-introduces-a-more-mature-organized-dev-process), [Game Developer, narrative rewards](https://www.gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)).
- **Klei, Don't Starve:** a single pillar, "embrace the more punishing aspects of the design", which Kevin Forbes says "became a rallying point for the whole design, and led us to reject modern trappings like tutorials and achievements." On achievements: "If that wasn't fun or worthwhile while they were playing, no amount of digital trinketry will make it so" ([Road to the IGF: Don't Starve](https://www.gamedeveloper.com/design/road-to-the-igf-klei-entertainment-s-i-don-t-starve-i-)).
- **thatgamecompany, Journey:** Jenova Chen's studio-level "three A's" are abstract, artistic, accessible. Journey's specific goals were to make the player feel small, feel awe, and be uncertain, and to be "neither about achievements nor empowerment" ([Game Developer, Chen's goals](https://www.gamedeveloper.com/design/a-personal-journey-jenova-chen-s-goals-for-games), [GDC 2013 Designing Journey](https://archive.org/details/GDC2013Chen)).

**How many, and how they cut features.** Three to five is typical; Bungie's seven is a deliberate nod to their lucky number. Tim Cain's version of the cutting rule: "A game that includes everything is about nothing." He calls overstuffing a "design pothole" and insists "everything should be added for a reason, and that reason isn't 'because I think it's neat'" ([PC Gamer](https://www.pcgamer.com/gaming-industry/fallout-co-creator-tim-cain-says-less-is-often-more-in-game-design-as-a-very-wise-designer-once-said-to-me-a-game-that-includes-everything-is-about-nothing/)). Klei's pillar is the cleanest demonstration: it did not just add features, it removed tutorials, saves and achievements.

---

## 3. MDA and Schell's lenses

### MDA (Hunicke, LeBlanc, Zubek, 2004)

MDA splits a game into **Mechanics** (rules and code), **Dynamics** (behaviour that emerges when the rules are played) and **Aesthetics** (the emotional response). Designers build M to D to A; players experience A to D to M. The practical use: decide the aesthetic you want first, then work backwards to the mechanics that produce it, and check the dynamics that actually emerge in play. The eight aesthetics: Sensation, Fantasy, Narrative, Challenge, Fellowship, Discovery, Expression, Submission ([original paper, AAAI](https://aaai.org/papers/ws04-04-001-mda-a-formal-approach-to-game-design-and-game-research/), [Wikipedia](https://en.wikipedia.org/wiki/MDA_framework), [gamedesignskills](https://gamedesignskills.com/game-design/mda/)).

### Schell, The Art of Game Design: A Book of Lenses

Schell's book is over 100 "lenses", each a short set of questions to point at the design. Fun, in his definition, is "pleasure with surprises." The lenses most useful before and during early design, with the questions paraphrased closely from the book ([notes by Lex](https://notesbylex.com/the-art-of-game-design-a-book-of-lenses-2nd-edition-by-jesse-schell), [Schell Games, Eight Filters](https://schellgames.com/blog/lens-of-the-eight-filters), [Tester Thoughts, Lens 1](https://testerthoughts.com/2014/02/07/taogd-lenses-lens-1-the-lens-of-essential-experience/)):

1. **Essential Experience:** What experience do I want the player to have? What is essential to that experience? How can my game capture that essence?
2. **Emotion:** What emotions should players feel? What are they feeling now, and why? How do I bridge the gap?
3. **Surprise:** What will surprise players? Do the story, rules, art or technology contain surprises? Can players surprise each other, or themselves?
4. **Fun:** What parts of my game are fun? What parts need to be more fun?
5. **Curiosity:** What questions does my game put in the player's mind? Can I create more?
6. **Endogenous Value:** What do players find valuable inside the game? How can I make it more valuable?
7. **Problem Solving:** What problems does my game ask players to solve? Are there hidden problems that arise from play? How can the game generate new problems for replay?
8. **Elemental Tetrad:** Is my design using mechanics, story, aesthetics and technology? Are they reinforcing each other?
9. **Unification:** What is my theme? Am I using every possible means to reinforce it?
10. **Resonance:** What about my game feels powerful and special? What excites people when I describe it?
11. **Problem Statement:** What problem am I really trying to solve? What assumptions have I made? Is a game truly the best solution?
12. **Eight Filters:** Does it feel right to me and my team? Will the intended audience like it? Is it well designed? Is it novel enough? Will it sell? Is it technically feasible? Does it meet our social goals? Do playtesters enjoy it enough?
13. **Risk Mitigation:** What could keep this game from being great? How can we prevent that?
14. **The Toy:** If my game had no goals, would it still be fun? When people see it, do they instantly want to interact with it?
15. **The Player:** What do they like? Dislike? What do they expect in a game like this? What would they like or dislike about mine?
16. **Flow:** Are the goals clear? Are there distractions that make players forget the goal? Is the challenge level right, and do skills improve at the rate I hoped?
17. **Challenge:** What are the challenges? Too easy, hard or just right? How does challenge scale as the player succeeds? Enough variety?
18. **Meaningful Choices:** What choices am I asking players to make? Are they meaningful, and how? Are there dominant strategies?
19. **Skill vs Chance:** Are players here to be judged or to take risks? Are parts tedious, and would chance enliven them? Are parts too random?
20. **Emergence:** How many verbs do players have? How many objects can each act on? How many ways to achieve a goal?
21. **Elegance:** What are the elements, and what purposes does each serve? Can elements with only one purpose be cut, or made to do more?
22. **Feedback:** What do players need to know now, and want to know now? How can feedback create the feelings I want?
23. **Juiciness:** Does the interface give consistent, continuous feedback? Is there second-order motion? When rewarding, in how many ways at once?
24. **Interest Curve:** What is the shape of the curve? What is the hook? Is the finale the most interesting part?
25. **Story:** Does my game really need a story? Will players care? Does it support the rest of the design?
26. **Playtesting:** Why am I testing, who, where, what am I looking for, how will I get the information? (Schell's six playtest questions, [Terry Pearce summary](https://untoldplay.medium.com/jesse-schells-six-questions-for-playtesting-679a5fb9340b)).

---

## 4. "Find the fun": prototyping methods

**Gabler's 7-day rules.** From the Experimental Gameplay Project (four grad students, 50 games in one semester): each game made in under seven days, by one person, around a theme. Key rules ([full article](https://www.cs.hmc.edu/~markk/SWE_copies/gabler_prototyping.html), [GDC Vault](https://www.gdcvault.com/play/1013294/How-to-Prototype-a-Game)):
- Embrace the possibility of failure; enforce short cycles (more than a week yields diminishing returns); constrain creativity with a theme.
- "Formal brainstorming has a 0% success rate." Gather concept art and music instead; an emotional target "can basically write the entire game." Simulate in your head before coding.
- Build the toy first. If you can get away with it, fake it. Cut your losses. "Heavy theming won't salvage bad design." "Nobody cares about great engineering."
- Complexity isn't necessary; create a sense of ownership; build toward a well-defined goal; make it juicy.

**Paper and greybox.** Paper prototypes test rules and decisions before code; greybox (blockout) tests space and pacing with placeholder art. The Level Design Book's rule: playtest daily, and "don't wait for polish; unfinished levels with placeholder assets are fine" ([Level Design Book](https://book.leveldesignbook.com/process/blockout/playtesting)).

**The toy test.** Both Gabler and Schell use it; Mark Brown adds "toy appeal" ("I want to interact with this") as one of three kinds of appeal, alongside fantasy and exploration appeal ([GMTK, finding ideas](https://gmtk.substack.com/p/how-to-find-amazing-game-ideas)).

**Derek Yu on finishing.** "The hardest step for aspiring (commercial) indie game developers is learning to finish games consistently and efficiently." His rules: don't fall in love with tools ("successful indie games are often built with crude tools and/or messy code"); if feedback is tepid, finish faster and move on rather than extending development to fix "what is probably a core issue"; weight non-developer feedback over developer feedback; finish many small games to experience "the beginning, middle, and end of development lots of times" ([Game Developer](https://www.gamedeveloper.com/design/-i-spelunky-i-designer-want-to-be-an-indie-then-learn-how-to-finish-games-reliably), [GameMaker interview](https://gamemaker.io/en/blog/derek-yu-gm25)).

**Game feel and juice.** "Juice It or Lose It" (Jonasson and Purho, 2012) buried a grey Breakout clone in tweens, particles and screen shake until it became joyful; Vlambeer's Jan Willem Nijman followed with "The Art of Screenshake" (2013), roughly 30 tricks in 25 minutes: hit pause, muzzle flash, knockback, recoil, camera lean, screen shake, squash and stretch, chromatic aberration ([Russ Matney's notes](https://russmatney.com/posts/notes/juicy/), [valdemird](https://valdemird.com/blog/game-feel-on-the-web/)). Vlambeer describes "very short, very positive, very satisfying feedback loops" as "the heart of a Vlambeer game", and Rami Ismail adds: "Your game needs to be a constant tutorial for anyone who is watching" ([Game Developer](https://www.gamedeveloper.com/business/game-development-as-performance-making-i-nuclear-throne-i-on-twitch)).

**Mark Brown / GMTK.** Ideas come from four sources: existing games (change perspective, setting or medium), genre conventions (find a problem, as Crypt of the NecroDancer did with roguelike unfairness), mechanics and real life (Papers, Please from passport control), and player experience (start from the fantasy, then win state, obstacles, fail state, actions). Evaluate an idea with five questions: Can you make it (Jonas Söderström: "If you can make the gameplay prototype in one or two days, then you can make the game in one or two years")? Does it stand out (imagine the headline)? Does it have appeal? Can you market it (Lucas Pope: "can I imagine right now a cool trailer for this?")? Is it actually fun (only a prototype can tell you)? ([GMTK](https://gmtk.substack.com/p/how-to-find-amazing-game-ideas)). From his own Mind Over Magnet: "the one thing you need to finish your game" is a concrete plan; with one he could "bang out sometimes four or five levels in a single day" ([GMTK, Developing](https://gmtk.substack.com/p/developing-the-one-thing-you-need)).

**Tim Cain.** His channel (@CainOnGames) covers design pitfalls in roughly a dozen minutes each. Recurring advice: know when to stop; every feature must earn its place; and the Troika games were "flawed masterpieces" because "we had a lot of feature ideas, we did not edit ourselves at all" ([PC Gamer on Troika](https://www.pcgamer.com/games/rpg/fallout-designer-tim-cain-reckons-his-subsequent-3-projects-were-buggy-games-or-as-people-called-them-flawed-masterpieces-because-we-had-a-lot-of-feature-ideas-we-did-not-edit-ourselves-at-all-and-we-were-a-small-team/), [YouTube channel](https://www.youtube.com/@CainOnGames)).

**Stone Librande's one-page designs.** Premise: nobody reads a long GDD, and wikis break the relationships between elements. Each design is a single annotated diagram with white space, a strong central image and only the notes needed for context. SimCity used over 100 of them from concept through production ([GDC 2010](https://gdcvault.com/play/1012356/One-Page), [GDC 2013](https://archive.org/details/GDC2013Librande), [slides](https://minh.la/wp-content/uploads/2020/08/One-Page-Designs.pdf)).

---

## 5. The hook and the pitch (Chris Zukowski)

**Hook and anchor.** The hook is what makes the game unique (Superhot: "time moves when you move"; Untitled Goose Game: "you are a goose"). The anchor is what makes it feel safe to buy: genre familiarity, a known developer, friends, streamers. In his buyer interviews, "people rarely cite the hook as the reason why they bought the game." "The hook gets them to your store page but the anchor is what makes them push the buy button" ([Know your game's anchor](https://howtomarketagame.com/2019/12/23/know-your-games-anchor/)).

**Genre beats quality.** "Genre and quality are the most important things that will determine how well your game does." Marketing "cannot save a game people do not want." Consistently weak on Steam: puzzle games, platformers, puzzle platformers, match-3, shmups, visual novels. Consistently strong: open world survival craft, city builders, simulation and management, roguelike deckbuilders, 4X. His counter to "but that limits creativity": constraints breed originality, and players want "Most Advanced Yet Acceptable" (Raymond Loewy), so change one or two genre conventions, not all of them ([4 myths](https://howtomarketagame.com/2022/08/30/4-myths-about-looking-at-the-market-to-determine-what-type-of-game-to-make/), [cycle of a hit genre](https://howtomarketagame.com/2025/11/12/the-cycle-of-a-hit-genre/)).

**The data.**
- 2025: 20,282 games released; 608 reached 1,000 reviews (about 3%, his proxy for roughly $150k+ gross). Top genres by hits: Narrative (51), Simulation (43), Horror (39), RPG (28), Idle (27), Roguelike (22), Multiplayer Shooter (21), Shooter (21), Management (19). "9 out of the 10 genres at the top of the list in 2025 were exactly the same as the years previous." Chance of reaching 1,000 reviews by genre: Open World Survival Craft 20.8%, Farming 8.3%, Roguelike Deckbuilder 5.1%, Simulation 4.1%, Horror 3.2% ([What the hell happened in 2025](https://howtomarketagame.com/2026/01/27/what-the-hell-happened-in-2025/)).
- 2024: 2D platformers had a 0.25% chance of 1,000 reviews versus 24.47% for open world survival craft; co-op is 6% of the catalog but 36% of revenue; action roguelikes fell from 17 hits in 2023 to 1 in the first half of 2024 ([Q2 2024 report](https://howtomarketagame.com/2024/07/16/what-games-are-selling-q2-2024/), [Game World Observer](https://gameworldobserver.com/2024/07/18/top-game-genres-on-steam-first-half-2024-key-trends)).

**The 3-second test and visual identity.** Steam browsers decide in about three seconds, so show things in the order genre, then hook, then content. The capsule is the highest-leverage asset: "If you have a limited budget, I would spend money on a capsule before a trailer, ads, in-person conventions, or a PR company"; a capsule revision alone can lift wishlists 30 to 70% ([Game World Observer on capsules](https://gameworldobserver.com/2022/07/18/why-eye-catching-capsule-art-is-essential-for-games-marketing-and-its-youtube-coverage), [Zukowski's 60 Mistakes ebook](https://howtomarketagame.com/wp-content/uploads/2023/05/Zukowski_60MistakesEbookV1.pdf)). Diagnostic questions: does the short description name the genre and then pivot to the hook in two or three sentences? Does the capsule work as a YouTube thumbnail? Do screenshots show gameplay, not "in-editor beauty shots"? Can a single daily gif or clip generate 1,000 wishlists in a week? If a 30-day posting push never does, the game is not "social-media-friendly" and needs a different channel ([wishlist diagnostic](https://howtomarketagame.com/2023/12/05/why-am-i-not-getting-wishlists-a-step-by-step-solution/)).

---

## 6. Scope control

**Minimum viable game and vertical slice.** A vertical slice is a small, fully polished, representative chunk: one level, one loop, final quality. It exposes real per-unit costs and reveals the core is fun before content is mass produced ([Tono Game Consultants](https://tonogameconsultants.com/vertical-slice/)). Define the MVP early and keep it visible; use MoSCoW (must, should, could, won't) and log late ideas for post-launch ([Wayline on scope creep](https://www.wayline.io/blog/scope-creep-indie-games-avoiding-development-hell)).

**Cut, then cut again.** Every feature is more than code: UI, art, audio, tests, balance, tutorial, marketing and support ([Wayline](https://www.wayline.io/blog/scope-creep-indie-games-avoiding-development-hell)). Set the deadline and cut the project to fit, not the reverse ([Daniel Doan](https://medium.com/@doandaniel/gamedev-protips-how-to-kick-scope-creep-in-the-ass-and-ship-your-indie-game-8fa3051500d1)). Fewer moving parts: "it's easier to introduce and develop three ideas into a satisfying climax than it is ten ideas, or a hundred" ([Maurice Klimek](https://medium.com/wannabe-indie-game-developer/how-to-scope-your-game-small-bceeb16b36dc)). Thomas Was Alone stayed rectangles because "rectangles are really resource cheap and I'm a rubbish coder", and the mechanics were designed to require rectangles ([Game Developer](https://www.gamedeveloper.com/business/-i-thomas-was-alone-i-from-24-hour-prototype-to-fully-fledged-game)).

**Feature creep warning signs** (synthesised from Cain, Yu, Brown): features justified as "neat" rather than by a pillar; work that redoes content rather than adding it (Brown's biggest mistake was not understanding the production pipeline, so he "had to re-do loads of content"); more than two genre conventions changed at once (Zukowski); a prototype that takes more than a couple of days (Söderström); a demo with median playtime under 24 minutes that you plan to fix with more content.

**One mechanic explored deeply.** Blow's method for Braid: ask "What happens if I gave the player the chance to rewind time in an unlimited way?", then listen to the system, keep only puzzles that reveal something new, and act as curator of what the mechanic already contains. "Contemporary game design is so often about dictating, rather than listening" ([Game Developer, GDC Europe](https://www.gamedeveloper.com/design/gdc-europe-i-braid-i-s-blow-proposes-a-new-philosophy-of-game-design)). Portal (one gun, two portals) and Baba Is You (rules are pushable blocks) follow the same pattern: a single rule with combinatorial depth substitutes for content volume.

**Content vs systems rule of thumb.** Handcrafted content is expensive and linear in cost; systems are expensive to design but cheap to scale. Procedural content "is always lacking behind handcrafted content" in authored quality, so most successful indies layer a small amount of handcrafted content over strong systems and keep humans curating wherever narrative coherence matters ([Game Wisdom](https://game-wisdom.com/critical/procedural-game-design), [Pine devblog](https://pine-game.com/blog/procedural_vs_handcrafted)). Papers, Please is the extreme case: Pope kept assets minimal precisely so he could afford 20 endings and dozens of story branches: "If there were gobs of 3D assets or voice overs or exciting cutscenes, it'd be a lot harder to maintain these nuances" ([Game Developer](https://www.gamedeveloper.com/design/designing-the-bleak-genius-of-i-papers-please-i-)).

---

## 7. Progression, difficulty and onboarding

**Difficulty curves and flow.** Csikszentmihalyi's flow channel: challenge slightly above skill produces flow; too far above, anxiety; below, boredom. Because skill grows, difficulty must rise in steps with rest periods ([Game Developer on flow](https://www.gamedeveloper.com/design/the-flow-applied-to-game-design), [Ricardo Valério](https://ricardo-valerio.medium.com/make-it-difficult-not-punishing-7198334573b8)). Schell's Interest Curve lens adds shape: a hook up front, gradual rise with rests, finale as the peak, and fractal structure within levels.

**Celeste's Assist Mode.** Originally called "Cheat Mode", renamed because that felt "judgmental". Maddy Thorson was initially "the team member who was most against it. It felt like a betrayal of the precious experience I was designing," but came to see difficulty as "unique to everyone who plays a game, rather than something the designer is carving into stone." The most important options are "the in-between ones, like slowing the game down 20%, or getting a single extra dash", which let players fine-tune rather than trivialise ([Vice](https://www.vice.com/en/article/celeste-assist-mode-change-and-accessibility/), [Vice, difficulty](https://www.vice.com/en/article/celeste-difficulty-assist-mode/), [GMTK video](https://www.youtube.com/watch?v=NInNVEHj_G4)). Celeste also uses hundreds of short screens so failure is never expensive, and optional side rooms to re-teach a skill the main path assumes ([Designing Celeste, GDC](https://www.youtube.com/watch?v=4RlpMhBKNr0), [Primed Pixel](https://primedpixel.co.uk/posts/lessons-ive-learnt-from-celestes-level-design/)).

**Teaching without tutorials.**
- Nintendo's kishotenketsu four-step: introduce the mechanic in safety, develop it, twist it so the player sees it differently, conclude with a test that uses everything. Koichi Hayashida's example is Super Mario 3D World's flip panels: flat safe introduction, vertical staircase, shockwave bells that remove the safety net, then a vertical finale to the reward ([Game Developer](https://www.gamedeveloper.com/design/the-secret-to-i-mario-i-level-design), [Nintendo Life](https://www.nintendolife.com/news/2015/03/video_nintendos_four_step_stage_design_is_why_you_love_super_mario_games_so_much)).
- George Fan's Plants vs. Zombies rules ("How I Got My Mom to Play Through Plants vs. Zombies", GDC 2012): blend the tutorial into the game; let players experiment in a controlled space; use fewer words and lean on what players already know; hide the tutorial ("tutorial chameleon"); introduce one new thing per level ([GDC Vault](https://www.gdcvault.com/play/1015541/How-I-Got-My-Mom), [sketchnote](https://medium.com/game-design-fundamentals/sketchnote-how-i-got-my-mom-to-play-through-plants-vs-zombies-69a8e464530e)).
- Klei went the other way on purpose: Don't Starve rejects tutorials because obscurity is the pillar.

**Meaningful choice and agency.** Sid Meier: "a game is a series of interesting decisions", and decisions are interesting only when consequences are visible and matter to the game's progression ([GDC 2012](https://www.gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions), [Game Developer on designing interesting decisions](https://www.gamedeveloper.com/design/designing-interesting-decisions-in-games-and-when-not-to-)). Schell's Meaningful Choices lens checks for dominant strategies. On agency vs authorship, Hades is the template: the authors "have no idea, apart from a couple of moments, how things are going to be sequenced", so they write a large pool of conditional events and weight them, giving up sequence control to gain reactivity ([Game Developer](https://www.gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)).

---

## 8. Narrative design for indies

**Ludonarrative harmony.** Clint Hocking coined "ludonarrative dissonance" in 2007 to describe BioShock's gameplay rewarding self-interest while its story argued for selflessness ([Wikipedia](https://en.wikipedia.org/wiki/Ludonarrative_dissonance), [games.pitt.edu](https://www.games.pitt.edu/ludonarrative-dissonance-what-it-meant-and-what-it-means/)). The inverse, harmony, is when the verb is the theme:
- *Undertale*: mercy is a mechanic as deep as combat; the ACT and MERCY options (inspired by Shin Megami Tensei) turn "do I kill this" into the entire story ([Wikiversity](https://en.wikiversity.org/wiki/Digital_Media_Concepts/Toby_Fox)).
- *Papers, Please*: Pope started from "a list of universal immigration inspector encounters", and the inspection mechanic itself carries every moral dilemma. He "felt it wasn't until he introduced story elements that the game really took shape" ([Game Developer](https://www.gamedeveloper.com/design/designing-the-bleak-genius-of-i-papers-please-i-), [Road to the IGF](https://www.gamedeveloper.com/design/road-to-the-igf-lucas-pope-s-i-papers-please-i-)).
- *Outer Wilds*: the only progression is knowledge; "the 'new abilities' in Outer Wilds are knowledge and techniques that you, the player, learn from exploring" ([First Person Scholar](https://www.firstpersonscholar.com/outer-wilds-progress-and-purpose/)).
- *Celeste*: climbing a mountain is literally the anxiety metaphor; every screen is a tiny story of failure and recovery.
- *Hades*: death is a narrative beat, not a punishment.

**Environmental storytelling.** Harvey Smith and Matthias Worch's GDC 2010 talk "What Happened Here?" treats the space as a narrative device the player pulls meaning from, using props, lighting, composition and system reactions rather than exposition. Smith's rule: "It has to be possible to miss some things to make finding them meaningful" ([GDC Vault](https://gdcvault.com/play/1012647/What-Happened-Here-Environmental), [Nieman Storyboard](https://niemanstoryboard.org/2011/01/14/harvey-smith-on-environmental-storytelling-and-embedding-narrative/), [Worch's site](https://www.worch.com/2010/03/11/gdc-2010/)).

**How much story is enough.** Schell's Lens of Story starts with "Does my game really need a story?" Thomas Was Alone's answer was a narrator over rectangles because Bithell feared minimalism would "feel sterile" ([Wikipedia](https://en.wikipedia.org/wiki/Thomas_Was_Alone)). Supergiant's answer is a "narrative budget" of conditional lines spent per run. Papers, Please shows that tiny assets plus many branches beats big assets plus one path. The common rule: story should be as small as possible while still changing what the player wants to do.

---

## 9. Art direction on a budget

**Choose a style you can sustain.** Bithell tried "cartoon characters, space suits, mechs, and aliens" and kept returning to rectangles, both for cost and because "players perceive collision spaces rather than visual layers" ([Game Developer](https://www.gamedeveloper.com/business/-i-thomas-was-alone-i-from-24-hour-prototype-to-fully-fledged-game)). Balatro's CRT overlay, scanlines and vignette add perceived fidelity to low-resolution pixel art that one person could produce; the card art was LocalThunk's first attempt at proper pixel art ([ArtStation breakdown](https://www.artstation.com/blogs/retrostyle-games1/PQMKA/balatro-game-art-style-a-complete-visual-breakdown), [Balatro Timeline](https://localthunk.com/blog/balatro-timeline-3aarh)). Vampire Survivors shipped on a purchased Castlevania-style asset pack ([Wikipedia](https://en.wikipedia.org/wiki/Vampire_Survivors)). Cuphead is the counterexample that proves the rule: 50,000 hand-drawn frames using 1930s techniques, a style only sustainable because the whole studio was built around it ([Inverse](https://www.inverse.com/article/36647-xbox-one-cuphead-animation), [GamesRadar](https://www.gamesradar.com/the-making-of-cuphead/)).

**Consistency over fidelity, readability over detail.** Hollow Knight's environments are painterly and layered while characters are "almost laughably simple", flat with thick black lines; the contrast "makes the action crystal clear" and avoids foreground/background confusion ([Medium review](https://medium.com/@mattamenda/review-the-somber-beauty-of-hollow-knight-team-cherry-2e35ee3927b5)). Steam capsule guidance says the same at thumbnail scale: Vampire Survivors and Balatro are "immediately recognizable" because the palette is bold and "nothing else looks like it"; if you cannot illustrate, "lean into graphic design instead" with typography and colour blocks ([Steam Page Analyzer](https://www.steampageanalyzer.com/blog/steam-capsule-design-guide)).

**The readability test.** Shrink the screenshot to capsule size, or squint: can you still tell player from enemy from background from pickup? Can you name the genre in three seconds (Zukowski)? Does the game read as a "constant tutorial for anyone who is watching" (Ismail)?

---

## 10. Playtesting

**When to start.** Valve tests "sometimes within days of prototyping" and weekly thereafter; Portal was tested nearly every Friday with results discussed Monday. Gabe Newell calls playtesting "our secret weapon"; designs are hypotheses, tests are experiments ([GMTK, Valve's Secret Weapon](https://gmtk.substack.com/p/valves-secret-weapon), [GDC Vault, Valve's Approach to Playtesting](https://www.gdcvault.com/play/1566/Valve-s-Approach-to-Playtesting)).

**How to run a session** (Level Design Book, Valve):
1. Prepare: define scope, focus questions and how you will take notes.
2. Brief: concise. Content warnings, time expectation, what feedback you want. Do not explain the game; "if a player needs instructions from you to understand the first ten minutes, your onboarding is broken."
3. Observe in silence. No hints. Ken Birdwell: "Nothing is quite so humbling as being forced to watch in silence as some poor playtester stumbles around your level."
4. Debrief with comprehension questions, then opinions.
5. Analyse for patterns, not single complaints ([Level Design Book](https://book.leveldesignbook.com/process/blockout/playtesting)).

**Observe vs ask.** "Watching their behavior is more important than their feedback." Body language shows enjoyment better than the survey does. Ask "what did you think was happening" rather than "did you like it." Rami Ismail: "Listen to problems, not solutions." When a player says "reduce boss health", find the actual problem (ammo, unclear weak spots, damage feedback). "Acting on all feedback does not make your game better"; feedback is a list of candidate problems, and negative feedback from someone who keeps playing is a sign the design is working ([Ismail, Getting Feedback](https://ltpf.ramiismail.com/feedback/)). Designers should run their own tests rather than outsource them, and should filter results through the original vision rather than let them dictate it ([GMTK](https://gmtk.substack.com/p/valves-secret-weapon)).

**Common mistakes.** Over-briefing and apologising; interrupting; testing only with developers (Yu: their positivity "may mask fundamental problems") or only with experts (Ismail: Nuclear Throne's overly skilled community skewed balance); testing functionality instead of behaviour ("indies often test functionality while studios test behavior"); collecting surveys instead of watching; testing too late to change anything ([ClosedBeta](https://closedbeta.substack.com/p/how-indie-studios-should-think-about), [Wayline](https://www.wayline.io/blog/effective-playtesting-strategies-indie-games)). Balatro's late lesson: demo players "knew more about how to play the game properly" than the developer, and a small private server of exceptional testers did the final tuning ([Balatro Timeline](https://localthunk.com/blog/balatro-timeline-3aarh)).

---

## Design questions every game must answer

Grouped by theme. Sources are the frameworks above (Schell, MDA, Gabler, Zukowski, Bungie, Supergiant, Valve, Blow, Yu, Brown, Cain).

### Experience and pillars
1. What experience do I want the player to have, in one sentence? (Schell, Essential Experience)
2. What emotion should the player feel most often, and which of MDA's eight aesthetics is primary?
3. What are my three to five pillars, and can I name a feature each one has already killed?
4. What is the one-line premise a stranger can repeat? ("A roguelike where you defy the god of death.")
5. What is my theme, and is every element reinforcing it? (Schell, Unification)
6. Am I passionate enough about this to spend one or two years on it? (Schell, Passion; Brown)

### The core loop
7. What is the verb the player does every five seconds?
8. Is the toy fun with no goals attached? (Gabler, Schell)
9. What is the first reward, and does it arrive inside the first minute?
10. What is the macro loop (a run, a level, a day), and how long is it?
11. What is the meta loop that makes the player come back tomorrow?
12. How many verbs, how many objects, how many ways to reach a goal? (Schell, Emergence)
13. What is "30 seconds of fun" here, and what makes the 30-hour version different from the 30-minute version?
14. What happens when the player fails, and is failure cheap? (Celeste; Hades)

### Depth and scope
15. What one mechanic am I exploring deeply, and what has the system told me that I did not plan? (Blow)
16. Which genre conventions am I changing? If more than two, why? (Zukowski)
17. Can I build the gameplay prototype in one or two days? (Söderström via Brown)
18. What is the vertical slice, and what did it cost per unit of content?
19. What is on the "won't have" list, and where do late ideas go?
20. For each element: what purposes does it serve? Which serve only one and should be cut? (Schell, Elegance)
21. What is the ratio of handcrafted content to systemic content, and can I afford the handcrafted part?
22. What would make this game great, and what is most likely to stop that? (Schell, Risk Mitigation)
23. What is my deadline, and what will I cut to hit it rather than moving it?

### Choice, challenge and progression
24. What decisions am I asking players to make, and are the consequences visible? (Meier; Schell)
25. Is there a dominant strategy?
26. How does difficulty rise as skill grows, and where are the rests? (flow; Interest Curve)
27. What is the ideal difficulty curve shape, and what does the finale look like?
28. Which in-between assist options will I offer (speed, an extra resource), and how will I word them so they do not feel judgmental? (Thorson)
29. What does the game judge about the player, and is the judgment fair? (Schell, Judgment)
30. How much is skill, how much is chance, and does chance ever feel like skill? (Schell)

### Onboarding
31. What is the introduce, develop, twist, conclude sequence for my first mechanic? (Nintendo)
32. Can a player learn the first ten minutes with no one explaining anything? (Valve)
33. What does the player already know that I can lean on, and what words can I delete? (Fan)
34. What is introduced in level one, and what is deliberately withheld until later?

### Story
35. Does this game really need a story? (Schell, Story)
36. Is the core verb also the theme, or does the story argue against what the mechanics reward? (Hocking)
37. What is the narrative budget: how many lines, endings or events can I afford given my asset costs? (Pope; Supergiant)
38. What can the player miss, so that finding it means something? (Smith)
39. Where does the game visibly pay attention to what the player did? (Kasavin)
40. What is the weirdest thing in my story, and will it alienate anyone? (Schell)

### Art and identity
41. What art style can I sustain for the full content list, at my skill level?
42. Do players read player, enemy, hazard and pickup at a glance? Does it survive the squint test?
43. Does the capsule work as a YouTube thumbnail, and does it look like nothing else in the genre?
44. Is the style consistent across UI, world and characters, even where fidelity is low?

### Market and hook
45. What genre is this, in the words a Steam shopper would use?
46. What is the hook, stated as a headline? (Brown; Zukowski)
47. What is the anchor that makes the purchase feel safe? (Zukowski)
48. Can a stranger name the genre from a three-second gif?
49. Can I imagine the trailer right now? (Pope)
50. What is the genre's historical chance of reaching 1,000 reviews, and am I OK with it?
51. Which genre expectations must I satisfy, or reviewers will punish me? (Zukowski, Myth 4)

### Playtesting and finishing
52. What is my hypothesis for this playtest, and what behaviour would falsify it? (Valve)
53. Who are my testers, and are they too homogeneous, too expert or all developers? (Ismail; Yu)
54. What will I watch for, and what will I ask only afterwards?
55. What is the median demo playtime, and what happens at the first checkpoint most players quit?
56. If the response is tepid, will I finish faster and move on rather than add more? (Yu)
57. What is the plan for the next milestone, and does every dev session have a purpose? (Brown; Supergiant's monthly cadence)
58. Does it pass the eight filters: feels right, audience, design quality, novelty, market, tech, social goals, playtesters? (Schell)

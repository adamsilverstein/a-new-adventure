# Question-Based Frameworks for Eliciting a Game's Design

Research report to inform an adaptive design interview (100-150 questions). Compiled 2026-09-21 from web sources; each section cites its sources inline. Where a source could only be reached through secondary summaries, that is noted.

---

## 1. Game Design Document (GDD) templates

### 1.1 Classic long-form GDD

The Wikipedia entry on GDDs lists the topics a full document may cover: story, monetization, characters, level/environment design, gameplay, art, sound and music, user interface and game controls, accessibility, target audience, and development timeline. The concept portion specifically contains an introduction, optional background, description, key features, genre, platform(s), and optional concept art. The article frames GDDs as "living documents" updated continuously, sometimes daily ([Wikipedia: Game design document](https://en.wikipedia.org/wiki/Game_design_document)).

Mark Baldwin's widely copied 2005 outline opens with a Game Overview block containing Game Concept, Feature Set, Genre, and Target Audience, then proceeds through gameplay and mechanics, story/setting/characters, levels, interface, artificial intelligence, technical, game art, and management sections ([Baldwin GDD template](https://studylib.net/doc/7286626/baldwin-game-design-document-template)). Modern template guides converge on the same skeleton: overview, story, gameplay mechanics (controls, systems, UI), level design (layouts, environments, challenges, progression), art style and visuals, sound design (music, SFX, voice), and technical notes (platform limits, performance goals, dependencies) ([Kevuru Games GDD guide](https://kevurugames.com/blog/how-to-write-a-game-design-document-gdd/), [Wayline GDD templates](https://www.wayline.io/blog/game-design-documents-templates-and-best-practices)).

What this means for an interview: the classic GDD is a good checklist of *coverage* (has every area been touched?) but a poor *ordering*, since it starts with headings rather than decisions.

### 1.2 The one-page design (Stone Librande)

Librande's GDC 2010 talk "One-Page Designs" argues the traditional design bible and its wiki successor both fail because "no one" reads long documentation and wikis break the relationships between elements. His replacement is an annotated diagram that fits on one page: a clear central image with context notes, small visuals showing relationships, storyboards, flow charts, or matrices, and a lot of white space. His rules: force concision by asking "what is the most important thing that I really need to communicate in this document?", prioritize readability, date every document, make it something people want to pin on a wall, and accept that distilling to one page demands the designer truly understand the design. Examples came from Diablo III, The Simpsons Game, and Spore ([Game Developer: One-page designs](https://www.gamedeveloper.com/design/video-one-page-designs), [GDC Vault](https://gdcvault.com/play/1012356/One-Page), [slides](http://stonetronix.com/gdc-2010/OnePageDesigns.ppt)).

Interview takeaway: end every phase by asking the interviewee to state the single most important thing about that area; that answer is the one-page content.

### 1.3 The ten-page design document (Scott Rogers, Level Up!)

Rogers describes the ten-pager as "more like a set of guidelines than a strict policy," one page per topic, intended to be the foundation of both the full GDD and the pitch slides ([O'Reilly: Ten-Page Design Document Sample](https://www.oreilly.com/library/view/level-up-the/9780470688670/ch19.html)). The pages, per Rogers and a Pixonic worked example ([tech-in-japan summary](https://tech-in-japan.github.io/articles/469971/index.html)):

1. Cover/overview: title or logo, contact info, target platform, target audience, target rating, expected ship date, competitors, concept art.
2. Story and gameplay outline: beginning, middle, ending (or cliffhanger); setting, characters, conflict; how the player progresses through obstacles and rewards.
3. Main character and player control: who the player controls, their story, what unique things they can do, whether the player controls more than one character, and a control map.
4. Gameplay from a genre perspective: level/chapter structure, platform-specific features, multiplayer, controls.
5. Game world: locations, how they connect, mood/atmosphere per area, a map or transition diagram.
6. Game experience: gestalt, first impressions, emotional tone, audio, navigation.
7. Mechanics: interactive elements, hazards/traps, power-ups, collectibles, economy (shops, currency).
8. Enemies and bosses: where they are, how to beat them, what you get.
9. Story presentation: cutscenes, video, animation style, when they play.
10. Post-victory and long tail: new modes, New Game+, multiplayer, DLC, episodic content.

### 1.4 Game concept / pitch document

Concept docs typically hold: working title, concept statement, genre (primary and secondary), unique selling points ("What makes your game stand out? How is it different from all other games?"), target audience (age, gender), player experience, visual and audio style, world fiction, monetization, technical details, core loops, objectives and progression, key systems ([Game Design Concept and Pitch Template PDF](https://gamedesigning.org/wp-content/uploads/2025/07/GDD-template.pdf), [Scribd copy](https://www.scribd.com/document/403199525/Game-Concept-Document-Template-pdf)). David Mullich's pitch-deck template for student projects has ten slides: Title; Overview (genre, theme, play value, comparable games, differentiators, engine); Gameplay (goals, core mechanics, obstacles, mechanic diagrams); Gameplay continued (resources, production/consumption, win/loss/draw conditions); User Interface (controls, camera, HUD wireframes); Narrative (protagonist, antagonists, backstory, level count); Audio; Staff; Risks (three or more, with mitigations); Thank You ([Mullich pitch template](https://davidmullich.com/2018/02/19/a-template-for-game-pitch-powerpoints/)).

### 1.5 The game design macro (Mark Cerny's Method)

Presented at the first D.I.C.E. Summit in 2002, the Method splits development into a freeform pre-production and a disciplined production phase. Pre-production's deliverables are (a) a "publishable first playable," a level "that showed exactly the game you were trying to make, and once you had the level, then you make 30 of them," and (b) a macro design. Cerny holds that "it was impossible to put a timeline on the creative process," so pre-production is not scheduled like production, and projects whose first playable is not successful should be cancelled rather than pushed into production ([Giant Bomb: Mark Cerny](https://giantbomb.com/wiki/People/Mark_Cerny), [Cerny Method slides](https://www.slideshare.net/slideshow/cerny-method/4961584), [Janczewski summary](https://medium.com/@mateuszjanczewski/producers-diary-the-seven-deadly-sins-of-pre-production-81d58d0529c4)). The macro design is short (a few pages plus a chart) and "describes how big the game is": every level or area, the mechanics and enemies that appear in each, and where new abilities are introduced. Micro design (the details of each level) is deliberately deferred to production. Interview takeaway: scope questions should be asked as a macro chart (how many spaces, what each contains, when each mechanic is introduced), not as a total hour count alone.

### 1.6 Nintendo-style "game feel" documentation

No canonical public Nintendo "game feel" document exists. What is documented (via Iwata Asks) is the practice: before building levels, Miyamoto has Mario "running around and picking up objects in a small 'garden'" test space, and the team iterates on feel (for example, swimming) until it is fun rather than something to avoid ([Iwata Asks archive](https://iwataasks.nintendo.com/)). Steve Swink's *Game Feel* gives the vocabulary for interviewing about feel: three building blocks, "real-time control of virtual objects, simulated space providing context for motion through physical interactions, and polish effects that enhance interactions without changing the underlying simulation" ([Game Developer: Game Feel, the Secret Ingredient](https://www.gamedeveloper.com/design/game-feel-the-secret-ingredient), [Swink, Game Feel](https://www.routledge.com/Game-Feel-A-Game-Designers-Guide-to-Virtual-Sensation/Swink/p/book/9780123743282)). Jesse Schell's Lens of Juiciness adds the questions "Does the interface give consistent feedback for actions? Is there second-order motion created by player actions? When I give the player rewards, how many ways am I rewarding them?" ([Notes by Lex on Schell](https://notesbylex.com/the-art-of-game-design-a-book-of-lenses-2nd-edition-by-jesse-schell)).

### 1.7 Tim Cain's three-document sequence

Cain writes three documents in a fixed order: a Setting document ("one or two sentences," the elevator pitch, ideally "a thing that's very easy to explain, oh, but there's a twist," e.g. post-apocalypse plus 1950s aesthetic), a Story document (high-level overview of what every player experiences and the main quests, ensuring every player type finds content), and a Systems document (mechanics that reinforce the setting and story, with each mechanic's goals written down). His key rule: agree on mechanical *goals* before arguing about mechanics, because "if your fellow developers don't agree with your goals, that is a very different discussion than whether your individual design elements achieve those goals" ([Game World Observer on Cain](https://gameworldobserver.com/2023/06/07/design-documents-setting-story-systems-tim-cain)). Cain's related maxim: "a game that includes everything is about nothing" ([PC Gamer](https://www.pcgamer.com/gaming-industry/fallout-co-creator-tim-cain-says-less-is-often-more-in-game-design-as-a-very-wise-designer-once-said-to-me-a-game-that-includes-everything-is-about-nothing/)). A dedicated "questions to ask before making a game" video was not located; the design-document video above is the closest source.

---

## 2. Question lists for game designers

### 2.1 Jesse Schell's lenses

*The Art of Game Design* is explicitly "over 100 sets of questions to ask yourself" ([Routledge](https://www.routledge.com/The-Art-of-Game-Design-A-Book-of-Lenses-Third-Edition/Schell/p/book/9781138632059)). The lenses most useful at interview time, with their questions (from [Notes by Lex](https://notesbylex.com/the-art-of-game-design-a-book-of-lenses-2nd-edition-by-jesse-schell)):

- Essential Experience: "What experience should the player have? What's essential to it? How can I capture it?"
- Emotion: "What emotions should my players experience?"
- Resonance: "What is it about my game that feels powerful and special? When I describe my game to people, what ideas get them excited? If I had no constraints, what would the game be like?"
- Problem Statement: "What is the problem I'm really trying to solve? What assumptions have I made? Is the game truly the best solution?"
- The Players: "What do they like? What don't they like? What would they expect to see in a game?"
- Toy: "If my game had no goals, would it still be fun?"
- Emergence: "How many verbs do players have? How many objects can each verb act on? How many ways can players achieve goals?"
- Action: "What are the basic actions? What are the strategic actions? What actions do players want to do that they can't?"
- Goals: "What is the ultimate goal? Is it clear? Is there a series of goals? Balance of short and long term goals? Can players decide their own goals?"
- Rules: "What are the foundational rules? Are there different modes? Who enforces the rules?"
- Skills: "What skill does my game require? Can players improve with practice?"
- Chance / Skill vs Chance: "What is truly random? Do players have opportunity to take interesting risks? Are my players here to be judged (skill) or take risks (chance)?"
- Meaningful Choices: "What choices am I asking the player to make? Are there dominant strategies?"
- Challenges: "Can my challenges accommodate a variety of skill levels? How does challenge increase as the player succeeds?"
- Competition / Cooperation: "Do people want to win my game? Can novices compete? Do tasks force communication?"
- Rewards / Punishment: "What are the game's current rewards? Are they too regular? Why am I punishing players?"
- Economy: "How can players earn money? What can they buy? Is a universal currency the right idea?"
- Control / Feedback / Juiciness: "Does the interface do what players expect? What do players need to know now?"
- Interest Curve / Moments: "What's the hook? Is the grand finale the most interesting thing? What are the key moments?"
- Story / Obstacle / Weirdest Thing: "Does my game really need a story? Why does the main character care about their goal? What's the weirdest thing in my story?"
- Risk Management: "What could keep the game from being great and how can we stop that?"
- Elegance: "For elements with only one or two purposes, can they be cut?"

### 2.2 Raph Koster's fun checklist

Koster's "atomic theory of fun" lists nine required elements of a fun system and says "if any of the above answers is 'no,' then the game system is probably worth re-addressing": preparation is required and "different forms of preparation should be viable"; a sense of place where location affects tactics and risk/reward; "a solid core mechanic... a ruleset into which content can be poured"; a range of challenges where "each enemy provides a unique puzzle"; a range of abilities required; skill in using abilities so "bad choices lead to failure"; variable feedback that is not "completely predictable"; the mastery problem addressed (high-level players cannot farm trivial content); and failure has a cost ([Koster, An atomic theory of fun](https://www.raphkoster.com/2012/01/24/an-atomic-theory-of-fun-game-design/)). The book's version includes "Do you have to prepare before taking on the challenge? Can you prepare in different ways and still succeed? Does the environment in which the challenge takes place affect the challenge?" and the governing claim that a good game is "one that teaches everything it has to offer before the player stops playing" ([Goodreads quotes](https://www.goodreads.com/work/quotes/19639-a-theory-of-fun-for-game-design)).

### 2.3 MDA

Hunicke, LeBlanc and Zubek split a game into Mechanics (rules), Dynamics (run-time behavior), and Aesthetics (emotional responses), and note the designer builds bottom-up while the player experiences top-down. The eight aesthetics: Sensation, Fantasy, Narrative, Challenge, Fellowship, Discovery, Expression, Submission ([MDA paper](https://users.cs.northwestern.edu/~hunicke/MDA.pdf), [Wikipedia](https://en.wikipedia.org/wiki/MDA_framework)). As a question set: "Which two or three of the eight aesthetics are primary? What dynamics produce them? What mechanics produce those dynamics? What dynamics would undermine them?"

### 2.4 Tracy Fullerton, Game Design Workshop

Fullerton's playcentric method starts with *player experience goals*, which "are not features" but descriptions of interesting situations, e.g. "players will have to cooperate to win, but the game will be structured so they can never trust each other." She stresses "getting inside the heads of the players, not focusing on the features," and asks "What are they thinking as they make choices in your game? How are they feeling?" ([Game Developer excerpt](https://www.gamedeveloper.com/design/book-excerpt-game-design-workshop)). Her analytical vocabulary is the formal elements (players, objectives, procedures, rules, resources, conflict, boundaries, outcome) and dramatic elements (challenge, play, premise, character, story, world building, dramatic arc) ([Mechanics of Magic summary](https://mechanicsofmagic.com/2023/01/12/the-structure-of-games-and-formal-and-dramatic-elements-tracy-fullerton/)).

### 2.5 Ian Schreiber, Game Design Concepts

Schreiber's free 2009 course opens by making participants build a trivial race-to-the-end game (Brathwaite's "Easiest Game Design Exercise Ever") to get over the hump of making anything ([Level 1](https://gamedesignconcepts.wordpress.com/2009/06/29/level-1-overview-what-is-a-game/)). Level 3 defines the formal elements used for analysis and design: players (and their structural relationships), objectives, rules (operational, constitutive, implied), resources, game state, information (who knows what), sequencing, player interaction, and theme. Its constrained homeplay (design a WWI game whose objective cannot be territorial control, then whose dynamics cannot involve territory or death, then where conflict must be indirect) is a model for how constraints force design choices ([Level 3](https://gamedesignconcepts.wordpress.com/2009/07/06/level-3-formal-elements-of-games/)).

### 2.6 Ernest Adams, Fundamentals of Game Design

Adams's books include a Game Concept Worksheet with questions such as "What process is the player going to manage? What actions will the player take in managing that process? Who is the central character in the game, the player's avatar?" and chapter-end worksheets covering concept, gameplay modes, core mechanics, UI, storytelling and balancing ([Game Developer: Best of the Game Design Workshops](https://www.gamedeveloper.com/design/the-designer-s-notebook-the-best-of-the-game-design-workshops), [Fundamentals of Game Design](https://books.google.com/books/about/Fundamentals_of_Game_Design.html?id=L6pKAgAAQBAJ)). Adams's concept-stage core: what is the game about, what is the player's role, what is the primary gameplay mode, what genre, who is the audience.

### 2.7 Checklists and "N questions" lists

Generic viability checklists ask whether the core loop is "repeatable and whether players can understand what they are supposed to do," to estimate scope "on pen and paper" (length, characters, levels), to decide free vs commercial early, and to "not commit to an idea too soon" ([Wayline viability checklist](https://www.wayline.io/blog/game-concept-viability-checklist-vague-ideas-projects), [arimia checklist](https://arimiadev.com/game-development-checklist/)). Design pillars literature converges on "3-5 main elements/emotions your game is trying to explore and make the players feel," written by answering "What is the game?" and then used as a filter: "Does this mechanic serve our pillars?" ([Game Developer: Design Pillars](https://www.gamedeveloper.com/design/design-pillars-the-core-of-your-game)). Charlie Cleveland separates pillars (the "what," memorable catch-phrases like Subnautica's "Thrill of the Unknown") from values (the "how," e.g. "never dictate player actions; use breadcrumbs instead") ([Cleveland, Game Pillars and Values](https://www.charliecleveland.com/game-pillars/)).

---

## 3. Pitch and hook frameworks

**Elevator pitch formulas.** The dominant form is "X meets Y" ("Mario Kart meets Mario Party in an episode of The Amazing Race"). A fuller template: "[Game] is a [genre] that combines [Title A] and [Title B], with the unique twist of [twist] in [setting]." The elevator line is "the single most important line you'll write because it's the one people are most likely to repeat" ([Game Developer: How to pitch your project](https://www.gamedeveloper.com/business/how-to-pitch-your-project-to-publishers)). Tim Cain's setting sentence is the same shape: easy to explain, plus a twist.

**Chris Zukowski: hook and anchor.** A hook is "what distinguishes your game from the rest" (Superhot: "an FPS where time moves when you move"; Untitled Goose Game: "you are a goose"). The anchor is "what makes it relate-able": genre recognition, developer trust, friends, influencers, licensed IP. "The hook gets them to your store page but the anchor is what makes them push the buy button." Shoppers "look for genre fit rather than novelty," and "you can make a really good, fun game but if Steam players don't like the genre, they will not buy it." Test your hook on strangers, since "friends lie to you about hooks" ([Zukowski: Know your game's anchor](https://howtomarketagame.com/2019/12/23/know-your-games-anchor/), [GDC podcast](https://www.gamedeveloper.com/marketing/super-practical-indie-game-marketing-with-chris-zukowski---gdc-podcast-ep-24), [presskit.gg timeline](https://presskit.gg/field-guides/indie-game-marketing-timeline)).

**The capsule test.** Zukowski's Steam-page guidance is that the capsule (thumbnail) should "have subtle clues that signal players to the game's genre" so a shopper "at an instant... goes, 'Ah, it's that type of game, I'm gonna buy it,'" and that an amateur capsule turns away both shoppers and streamers ([Trends for Steam capsule design](https://howtomarketagame.com/2020/10/28/trends-for-steam-capsule-design/), [Get a better capsule](https://howtomarketagame.com/2022/07/18/how-do-you-get-streamers-to-cover-your-game-get-a-better-capsule/), [Steam page checklist PDF](https://howtomarketagame.com/wp-content/uploads/2020/03/SteamPageChecklistv1.pdf)). Derek Lieu's trailer ordering, "Genre.. Hook.. Content," is the same principle applied to time: establish the anchor in one or two shots, then show the hook, then the scope ([GameDiscoverCo](https://newsletter.gamediscover.co/p/how-to-get-to-your-games-hook-quick)).

**Publisher pitch decks.** Raw Fury's public template asks the deck to answer six questions: "What are you doing, Why are you doing it, Who are you, Where do you want to go, What do you need to get there, When will you be there," plus a playable PC build "that you feel conveys the essence of what you're trying to make," a budget in USD for one PC build, and optional GIFs, videos, GDD, concept art and story docs ([How to pitch to Raw Fury](https://rawfury.com/how-to-pitch-to-raw-fury/), [template](https://www.slideshare.net/JohanToresson/raw-fury-pitch-deck-template)). Devolver's open form asks for a gameplay video and deck link up front and only considers releases a year or more out ([Devolver pitch form](https://pitch.devolverdigital.com/)). Aggregated guidance says publishers check six things: game overview, target audience, market sizing, monetization, team credentials, and funding ask; "budget, staffing, milestone planning, and risk mitigation matter as much as the game itself"; the team section must show that "your team plus planned hires plus publisher help covers all bases" ([Fungies](https://fungies.io/the-perfect-pitch-deck-for-indie-game-developers/), [gamedesignskills](https://gamedesignskills.com/game-development/game-pitch/), [game-developers.org](https://game-developers.org/how-to-pitch-your-video-game-to-publishers)). Specific Annapurna and Humble submission forms were not located.

**Kickstarter page structure.** Stonemaier's anatomy: project image and video; a three-line description; what's in the box (infographic); "3-5 reasons your project is different"; third-party reviews; explanatory video; why pledge now; stretch goals; add-ons; risks and challenges (mandatory) ([Stonemaier Lesson 39](https://stonemaiergames.com/kickstarter-lesson-39-anatomy-of-a-greater-kickstarter-project-page/)). A video-game-specific order: intro, visual overview, what you get, how it plays, rewards, stretch goals, team and timeline, risks and FAQ, shipping; videos of 1-2 minutes convert best ([tcf.team template](https://www.tcf.team/blog/kickstarter-or-indiegogo-campaign-template), [Kickstarter guide](https://updates.kickstarter.com/kickstarter-lessons/guide-to-kickstarter-campaign-page/)).

---

## 4. Narrative design templates

**Story spine (Kenn Adams, 1991).** Eight sentence starters: "Once upon a time... Every day... But one day... Because of that... Because of that... Because of that... Until finally... And ever since then..." Often mislabelled the "Pixar structure" ([KALW interview](https://www.kalw.org/2026-06-23/meet-the-creator-of-the-story-spine-an-8-sentence-tool-to-create-and-analyze-stories), [Aerogramme](https://www.aerogrammestudio.com/2013/03/22/the-story-spine-pixars-4th-rule-of-storytelling/)). It is the fastest way to get a complete plot out of an interviewee in one answer.

**Story circle (Dan Harmon).** Eight steps: You, Need, Go, Search, Find, Take, Return, Change. One developer mapped them onto a game's three acts (introduction, main gameplay, epilogue) ([Studiobinder](https://www.studiobinder.com/blog/dan-harmon-story-circle/), [transition devlog](https://transitiongamedev.itch.io/transition/devlog/943271/narrative-design-general-overview)). Schell's Hero's Journey lens warns against matching "the form too closely so it feels hacky."

**Narrative pillars.** The pillar literature treats narrative as one pillar among several (The Last of Us: crafting, story, AI partner, stealth; Undertale: "the way it's told") and asks that story "give players a reason to care about what they do" ([gamedesignskills pillars](https://gamedesignskills.com/game-design/design-pillars/)).

**Character sheets and world bibles.** Rogers's page 3 covers appearance, background, personality, and how traits become abilities. World/game bibles cover geography (climate, terrain, resources, strategic importance), history and chronology, cultures (customs, language, religion, economy, hierarchy), factions and their power, rules of magic or technology "including limits and costs," and, for games, "narrative constraints" ([Talebuddy game bible](https://talebuddy.io/templates/game-bible), [Dabble worldbuilding bible](https://www.dabblewriter.com/articles/worldbuilding-bible)).

**Branching narrative planning.** Emily Short distinguishes branching (explicit choice points, combinatorial explosion), quality-based narrative (storylets "unlocked by qualities," numeric variables for inventory, skill or progress), salience-based narrative (the system "pick[s] a bit of content out of a large pool depending on which content element is judged to be most applicable," as in Left 4 Dead and Firewatch), and waypoint narrative (trigger topics advance the story while NPCs pursue goals). Choosing among them requires deciding player agency level, content reusability, state complexity, spine strength, and tooling ([Short: Beyond Branching](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/), [Storylets: You Want Them](https://emshort.blog/2019/11/29/storylets-you-want-them/)). Inkle's Jon Ingold designs scenes from subtext ("What is this scene actually about beneath surface dialogue? Why would these characters say this to each other right now? What information can remain unsaid?") and gives choices as Accept / Reject / Deflect; "your use of branching structure is a form of characterization." Heaven's Vault does not branch as a tree: "every piece of dialogue and interaction is available all the time but gated by the conditions needed for it to occur" ([Radiator notes on Sparkling Dialogue](https://www.blog.radiator.debacle.us/2018/11/notes-on-sparking-dialogue-great.html), [Game Developer on Heaven's Vault](https://www.gamedeveloper.com/design/knockin-on-i-heaven-s-vault-i-how-inkle-designed-its-first-3d-game)).

---

## 5. Player-experience and persona methods

**Bartle (1996).** "Hearts, Clubs, Diamonds, Spades" answers "What do players want out of a MUD?" with Achievers, Explorers, Socializers, Killers on two axes (players vs world; acting vs interacting) ([Wikipedia](https://en.wikipedia.org/wiki/Bartle_taxonomy_of_player_types)). Useful as a quick prompt; too coarse for single-player design.

**Quantic Foundry Gamer Motivation Model.** Built by factor analysis on 400,000+ respondents; twelve motivations in six pairs and three clusters: Action (Destruction: guns, explosives, chaos; Excitement: fast pace, thrills, surprises), Social (Competition: duels, rankings; Community: teams, chatting), Mastery (Challenge: practice, difficulty; Strategy: thinking ahead, planning), Achievement (Completion: all collectibles and missions; Power: powerful character and gear), Immersion (Fantasy: being someone else, somewhere else; Story: elaborate plot, interesting characters), Creativity (Design: expression, customization; Discovery: explore, tinker, experiment) ([Quantic Foundry model](https://quanticfoundry.com/gamer-motivation-model/), [GDC deep dive](https://www.gdcvault.com/play/1026464/A-Deep-Dive-into-the), [reference PDF](https://quanticfoundry.com/wp-content/uploads/2019/04/Gamer-Motivation-Model-Reference.pdf)). Persona templates increasingly embed this model rather than Bartle ([Solsten persona template](https://solsten.io/blog/the-player-personas-you-need-to-ensure-game-success)).

**Persona templates.** Typical fields: name, photo, age, occupation, "their motivations for playing games, their criteria for choosing a game, and what frustrates them about games," content habits (where they discover games), and competitor mapping (direct and indirect games they already play) ([GameAnalytics](https://www.gameanalytics.com/blog/how-to-create-user-personas-as-unique-as-your-audience), [IDEW target player persona](https://docs.idew.org/project-video-game/project-instructions/1-discover-and-define-problem/1.5-target-player-persona), [1word4pics guide](https://1word4pics.com/game-target-audience-example/)). Zukowski's version of the persona is blunt: name the games this player already has in their Steam library.

---

## 6. Requirements-elicitation practices that transfer

- **Laddering (Reynolds and Gutman, 1988).** Start from a concrete attribute and repeatedly ask "why is that important to you?" to climb attribute to consequence to value; "typically 3-7 'why' probes per attribute chain" until a terminal value is reached ([UXmatters](https://www.uxmatters.com/mt/archives/2009/07/laddering-a-research-interview-technique-for-uncovering-core-values.php), [Wikipedia](https://en.wikipedia.org/wiki/Ladder_interview)). In a design interview this turns "I want a crafting system" into the pillar underneath it.
- **Five Whys.** Same mechanism for problems; keep questions open-ended, use a neutral facilitator, and treat five as a guideline. Caveat: for products, "factual causes are rarely the root cause" ([IxDF](https://ixdf.org/literature/topics/5-whys), [ASQ](https://asq.org/quality-resources/five-whys)).
- **Jobs to be Done switch interview.** "A forensic, backward walk through a real purchase": first thought, passive looking, event, active looking, decision, purchase; ask "What happened next? Where were you? Who was with you?" and let the four forces (push, pull, anxiety, habit) emerge rather than asking for them ([JTBD switch interview](https://jobstobedone.org/switch-interview/), [Brian Rhea guide](https://brianrhea.com/jobs-to-be-done-interview-guide/)). Applied to games: ask the designer to reconstruct the last time *they* bought a game in this genre.
- **How Might We (IDEO).** Reframe an insight as "How might we..."; a good HMW is "narrow enough... to let you know where to start" but broad enough "to allow for a variety of solutions," and is grounded in a real insight ([NN/g](https://www.nngroup.com/articles/how-might-we-questions/), [IxDF](https://ixdf.org/literature/topics/how-might-we)).
- **Assumptions mapping (David Bland).** Make desirability, feasibility and viability hypotheses explicit, then plot each on importance vs evidence; the important-and-unknown corner is where to test first ([Strategyzer](https://www.strategyzer.com/library/how-assumptions-mapping-can-focus-your-teams-on-running-experiments-that-matter), [Mural](https://www.mural.co/blog/intro-assumptions-mapping)).
- **Pre-mortem (Gary Klein).** "Imagine that the proposed plan has failed" and write every reason in two or three minutes; prospective hindsight improves risk identification by about 30% and "gives everyone permission to be a critic" ([Klein](https://www.gary-klein.com/premortem), [Psychology Today](https://www.psychologytoday.com/us/blog/seeing-what-others-dont/202101/the-pre-mortem-method)). This is Schell's Risk Management lens as a procedure.
- **Architecture Decision Records (Michael Nygard, 2011).** Title, status, context, decision ("We will..."), consequences ("all consequences should be listed here, not just the positive ones"); "the consequences of one ADR are very likely to become the context for subsequent ADRs" ([Cognitect](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions), [adr.github.io](https://adr.github.io/adr-templates/)). Directly reusable as a Design Decision Record.
- **Requirements interview structure.** Explain you are gathering needs not pitching solutions, establish role and goals, have the interviewee narrate current workflow, probe friction with why-chains ([koji.so requirements interviews](https://www.koji.so/docs/requirements-gathering-interviews-guide)).

---

## 7. AI-assisted and chatbot-based design interviews

**LLMREI (2025)** built an LLM requirements interviewer with two prompts: a three-sentence zero-shot prompt ("one question at a time or only ask two questions if it is about one specific topic") and a long least-to-most prompt with role, a five-step process, and error handling derived from interview best practices. Mistakes were scored against Bano et al.'s taxonomy (question formulation, question omission, interview order, communication skills, customer interaction). Findings: the long prompt made mistakes at a rate "comparable to trained human interviewers"; 60.9% of requirements were fully and 12.8% partially elicited; about half of all questions were context-dependent; the short prompt produced more "context-enhancing" questions that introduced new ideas (15.3%) while the long prompt leaned on parameterized questions (28.9%). Failure modes: hallucinated cost estimates, asking for personal data, and abandoning the structured closing when the user said they were short on time ([LLMREI, arXiv 2507.02564](https://arxiv.org/html/2507.02564v1)). A companion paper found GPT-4o follow-ups "no worse than human-authored questions" and better when guided by common mistake types ([Follow-Up Question Generation, arXiv 2507.02858](https://arxiv.org/abs/2507.02858)).

**The AI Interviewer (Scientific Reports, 2026)** ran a four-node loop per answer (reason about completeness, route to follow-up or next question, emit follow-up, reflect into memory), with dual memory (recent dialogue plus reflection notes, summarized every ten responses) and a cap of five follow-ups per main question. Experts scored follow-ups on benevolence, necessity, context-awareness, openness, and justified skip. Lessons: "higher questioning intensity doesn't guarantee quality; selective precision often outperforms exhaustive approaches"; watch for "over-contextualization" (repeating earlier disclosures back too often); schema compliance matters for reliability; tone features (second person, present tense, intensifiers) correlate with perceived quality ([PMC13324750](https://pmc.ncbi.nlm.nih.gov/articles/PMC13324750/), [Nature](https://www.nature.com/articles/s41598-026-46517-7)).

**Game-specific tools.** GamePlot (14 designers) found high satisfaction and ownership but that "LLMs are limited in their ability to generate complex and truly innovative content," and that "diverse user populations have different expectations from AI assistants," so depth of assistance should be tunable ([arXiv 2411.02714](https://arxiv.org/abs/2411.02714)). AutoBG's BG-Ideator "guides designers via multi-turn dialogue to produce structured design drafts," then a critic loop accepts "only verified improvements"; users reported it "reduces blank-page anxiety [and] surfaces hidden design flaws" ([arXiv 2606.01976](https://arxiv.org/abs/2606.01976)). The Ink Splotch Effect study, which made ChatGPT the primary decision maker for a prototype, framed the LLM as an ambiguous stimulus that the human interprets, and documented the difficulty of "communicating creative intent to an AI chatbot" ([arXiv 2403.02454](https://arxiv.org/abs/2403.02454)). The LLMs-and-games survey notes designers mostly use LLMs for "brainstorming and concept development" ([arXiv 2402.18659](https://arxiv.org/pdf/2402.18659)). Commercial GDD chatbots ("GDD Maker," "GDD GPT," Wayline Blueprint) walk section by section through story, visuals, mechanics and pillars, i.e. they follow the GDD heading order rather than a decision order ([Wayline Blueprint](https://www.wayline.io/nextframe/blueprint), [GDD GPT](https://www.yeschat.ai/gpts-2OToO6KFTs-GDD-GPT)).

Transferable lessons: ask one question at a time; cap follow-up depth (five is the empirical ceiling, three is comfortable); decide explicitly whether a follow-up is *necessary* before asking it; keep a reflection memory and summarize on a fixed cadence; do not let a "we're short on time" signal skip the closing readback; and avoid the LLM's tendency to converge on clichés by asking the interviewee for specifics before offering suggestions.

---

## A) Recommended interview architecture

### Phases and ordering rationale

The ordering principle is "decide upstream before downstream": each phase produces facts that constrain the next, and a decision is only asked once its inputs exist. This follows Cain (setting, then story, then systems), Fullerton (experience goals before features), Cerny (macro before micro), and Zukowski (anchor before hook).

| Phase | Name | Approx. questions | Produces |
|---|---|---|---|
| 0 | Context and constraints | 8-10 | Team, time, budget, platform, skills, prior experience |
| 1 | Seed and essential experience | 10-12 | One-sentence setting/pitch, essential experience, 3-5 pillars, primary MDA aesthetics |
| 2 | Player and market | 10-14 | Persona (games they already play, motivations), anchor genre, hook, comparables |
| 3 | Core loop and verbs | 14-18 | Moment-to-moment verbs, core loop diagram, formal elements |
| 4 | Challenge, progression, economy | 10-14 | Difficulty model, reward and progression systems, resources |
| 5 | Structure and scope (macro) | 8-12 | Macro chart: spaces, mechanics per space, length, mode list |
| 6 | Narrative and world | 10-18 (heavily branched) | Story spine, protagonist, structure choice (linear/branching/QBN) |
| 7 | Social and multiplayer | 4-8 (branched) | Player count, interaction pattern, matchmaking needs |
| 8 | Feel, interface, presentation | 8-10 | Feel goals, camera/controls, art and audio direction, capsule test |
| 9 | Production and business | 8-12 | Milestones, first playable, monetization, marketing anchor |
| 10 | Risks, assumptions, decisions | 6-8 | Pre-mortem list, assumption map, decision log readback |

Why this order:

- Phase 0 first because scope, team and platform answers later change which questions are worth asking at all (a two-person, six-month project does not get the branching-narrative sub-tree).
- Phase 1 before 2 because the pillars are what the persona is tested against; but 2 must precede 3 because the anchor genre sets the expectations the core loop must satisfy (Zukowski: "if Steam players don't like the genre, they will not buy it").
- Phase 3 before 4, 5, 6 because Koster's checklist, Cerny's macro and Fullerton's experience goals all presume a known core mechanic.
- Phase 6 after 3 and 5 because Schell's first story question is "Does my game really need a story?" and the answer depends on the pillars and scope, and because Cain's Systems doc is written to serve Setting and Story only after both exist.
- Phases 9 and 10 last because they consume everything (budget vs macro chart, risk vs every prior decision).

### Branching rules

Branch on four early variables, all captured in phases 0-2:

1. **Genre family** (from the anchor answer). Action/platformer opens feel, controls, enemies and bosses; strategy/sim opens economy, information and sequencing; narrative/adventure opens the full narrative tree and structure choice; puzzle opens Schell's puzzle lenses (visible progress, parallelism, pyramid); roguelike opens run structure and meta-progression; multiplayer opens phase 7.
2. **Scope tier** (from team size, duration, budget, target length). Small-scope answers suppress deep sub-trees (branching narrative, economy, DLC) and instead ask cutting questions ("which pillar would you drop first?").
3. **Team composition** (solo vs team, skills present). Solo interviewees get "what will you not build yourself?"; teams get alignment questions ("who on the team would disagree with that?").
4. **Commercial intent** (hobby, commercial, publisher-funded, crowdfunded). Only commercial paths get monetization, capsule, publisher six-question, and Kickstarter sections.

Also branch on binary answers as they arrive: "Does the game have a story?" gates 6; "Is there an economy?" gates the economy block; "Is there permanent failure?" gates death/cost questions; "Is difficulty adjustable?" gates accessibility.

### Detecting and resolving contradictions

Maintain a typed design ledger (the "reflection memory" from the AI Interviewer paper), where each answer is stored as a fact with a tag, a confidence, and the question that produced it. Run consistency rules after each phase:

- Scope vs capacity: target play hours and macro chart size vs team-months (flag when the macro implies more content than a rule-of-thumb throughput allows).
- Pillars vs mechanics: every named mechanic must map to at least one pillar (Cleveland's filter); every pillar must be served by at least one mechanic.
- Persona vs aesthetics: the persona's stated Quantic Foundry motivations should overlap the chosen MDA aesthetics; flag "Story-motivated persona, no narrative" or "Competition-motivated persona, single-player only."
- Anchor vs hook: the hook must not remove the genre's anchor mechanic (e.g. a "metroidvania with no map or backtracking").
- Business vs design: free-to-play with no retention loop; premium with a live-ops content plan; Kickstarter with no visual asset.
- Narrative vs structure: high-agency claims with a linear structure and a fixed ending.

When a rule fires, do not accuse; mirror both facts and ask a reconciliation question: "Earlier you said X; just now you said Y. Which one bends, or is there a version where both hold?" Record the resolution as a decision with the losing option as a rejected alternative.

### Summarizing back

Read back at three points: (a) at the end of each phase, in one paragraph plus the phase's one-page essentials (Librande's "most important thing"); (b) whenever a contradiction rule fires; (c) at the close, as a full document skeleton in Rogers's ten-page order. The AI Interviewer paper's warning applies: over-contextualizing (quoting prior answers in every question) feels robotic, so reserve readbacks for these three moments and otherwise reference prior answers sparingly. Never skip the closing readback because the interviewee signals time pressure (the LLMREI failure mode); offer a shorter one instead.

### Recording decisions with rationale

Use a Design Decision Record per decision, adapted from Nygard: ID, title, status (proposed / accepted / superseded), context (the answers that raised it), decision ("We will..."), alternatives considered (including the contradictory earlier answer if any), consequences (positive and negative, and which later questions it gates), confidence (interviewee's own 1-5), evidence (none / intuition / comparable game / playtest), and the assumption map quadrant (importance x evidence). Append the open risks from the pre-mortem as "Consequences" of the relevant decision so "the consequences of one ADR become the context for subsequent ADRs."

---

## B) Master question pool

Tags: [core] always asked; [branch: condition] asked only when the condition holds. Phrasing is meant to be spoken as-is. Follow-up depth for any question should be capped at three laddering "why" probes.

### Phase 0: Context and constraints

1. [core] Who is making this game: just you, or a team? If a team, who does what?
2. [core] How much time per week can the project realistically get, and for how many months?
3. [core] What is the budget in money, if any, and what does it need to cover?
4. [core] Which engine or tools will you use, and how experienced are you with them?
5. [core] What is the first platform you will ship on, and is any other platform a must?
6. [core] Have you shipped a game before? What was it, and what did you learn?
7. [core] Is this a hobby project, a commercial release, a publisher pitch, or a crowdfunding campaign?
8. [core] What is the single hard deadline, if any, and what happens if you miss it?
9. [branch: team > 1] Who has final say on design disagreements?
10. [branch: solo] Which disciplines (art, audio, code, writing) will you not do yourself, and how will you cover them?

### Phase 1: Seed and essential experience

11. [core] In one or two sentences, what is the game? (Cain's setting sentence: easy to explain, plus a twist.)
12. [core] Where did this idea come from: a game you played, an experience you had, a "what if"? (Schell, Infinite Inspiration)
13. [core] What experience do you want the player to have? What is essential to that experience? (Schell, Essential Experience)
14. [core] What emotions should the player feel most often, and in what order across a session? (Schell, Emotion)
15. [core] When you describe the game to people, which idea gets them excited? (Schell, Resonance)
16. [core] If you had no constraints, what would this game be? Now, what is the smallest version that still feels like that?
17. [core] Name three to five pillars: the elements or emotions the game is about. Phrase each as a short catch-phrase. (Cleveland)
18. [core] For each pillar, what is one thing you would refuse to add because it violates it?
19. [core] Of the eight MDA aesthetics (sensation, fantasy, narrative, challenge, fellowship, discovery, expression, submission), which two are primary and which one is explicitly not a goal?
20. [core] Write one player experience goal as a situation, not a feature: "players will have to..." (Fullerton)
21. [core] What is the problem you are really trying to solve for the player, and is a game the best solution? (Schell, Problem Statement)
22. [core] Finish this: "It's a [genre] where you [verb] but [twist]."

### Phase 2: Player and market

23. [core] Describe one specific person who will love this game: age, how they find games, how much time they have.
24. [core] Which three games are already in that person's library that are closest to yours?
25. [core] What do they like about those games, and what frustrates them?
26. [core] Which of Quantic Foundry's twelve motivations describe them best: destruction, excitement, competition, community, challenge, strategy, completion, power, fantasy, story, design, discovery? Pick the top three.
27. [core] Which of Bartle's four (achiever, explorer, socializer, killer) is your player least like?
28. [core] What is the anchor: what does a shopper need to see in two seconds to say "ah, it's that kind of game"? (Zukowski)
29. [core] What is the hook: what makes it different from the anchor games, in one sentence?
30. [core] Which game is the closest existing competitor, and what will you do that it does not?
31. [core] Which game is the closest existing competitor, and what does it do that you will deliberately not do?
32. [core] Have you told the hook to a stranger who plays this genre? What did they say back?
33. [branch: commercial] Recall the last time you personally bought a game in this genre: what was the first moment you thought about it, what pushed you, what made you hesitate? (JTBD switch interview)
34. [branch: commercial] What would the Steam capsule show, and which two tags would it carry?
35. [branch: commercial] How many players do you need to reach for this to count as a success, and how did you get that number?
36. [branch: persona motivations include Story or Fantasy] What does the player get to be or do here that they cannot be or do in life? (Schell, Projection)

### Phase 3: Core loop and verbs

37. [core] What is the player doing in the first thirty seconds after the title screen?
38. [core] List the verbs: every basic action the player can take. (Schell, Action)
39. [core] Which of those verbs is the one you would keep if you could keep only one?
40. [core] What are the strategic actions built from the basic ones, and are you happy with the ratio?
41. [core] Describe the core loop as a cycle: what the player does, what they get, what that lets them do next.
42. [core] How long is one loop, and how many loops make one session?
43. [core] What is the player's ultimate goal, and how do they know it? (Schell, Goals)
44. [core] What are the short-term goals that ladder up to it, and can players set their own?
45. [core] What is the primary gameplay mode, and are there secondary modes (menus, map, inventory, dialogue)? (Adams)
46. [core] What does the player need to have prepared before a challenge, and can they prepare in more than one way? (Koster)
47. [core] Does location or environment change the tactics? (Koster, sense of place)
48. [core] What skills does the game require, physical and mental, and which dominates? (Schell, Skills)
49. [core] What is truly random, and what merely feels random? Where can the player take an interesting risk? (Schell, Chance)
50. [core] What is the most meaningful choice the player makes repeatedly, and is there a dominant strategy that would flatten it?
51. [core] If the game had no goals or scores, would it still be fun to poke at? (Schell, Toy)
52. [core] Who are the players structurally: one player against the system, players against each other, a team? (Schreiber, Fullerton)
53. [core] What resources does the player manage, and which are scarce?
54. [core] What information is hidden from the player, and what is hidden from the system? (Schell, Secrets)
55. [branch: turn-based or strategy] What is the sequencing: simultaneous, alternating, real-time with pauses? Why that one?
56. [branch: action or platformer] What are the enemy or obstacle types, and what unique puzzle does each pose? (Koster)
57. [branch: puzzle] How does the player know how to start solving a puzzle, and what is visible progress inside one? (Schell, Accessibility and Visible Progress)
58. [branch: sandbox or emergent] How many objects can each verb act on, and how many ways can a goal be reached? (Schell, Emergence)

### Phase 4: Challenge, progression, economy

59. [core] Is the player here to be judged on skill or to take chances? (Schell, Skill vs Chance)
60. [core] How does difficulty rise as the player improves, and what is the hardest thing in the game?
61. [core] Can the game serve both a novice and an expert? What does each experience differently?
62. [core] What happens on failure, and what does failure cost? (Koster)
63. [core] What does the player get better at over ten hours, in themselves, not their character?
64. [core] What are the rewards, how often do they come, and are they too regular? (Schell, Rewards)
65. [core] What is the game judging about the player, and does it feel fair? (Schell, Judgement)
66. [core] Do the mastery-level players still have a reason to avoid trivial content? (Koster, mastery problem)
67. [core] What is the interest curve of one session: where is the hook, where does it rest, where is the finale? (Schell)
68. [branch: has progression system] What grows: player skill, character stats, unlocked verbs, unlocked spaces, or story? Rank them.
69. [branch: has economy] How does the player earn currency, what do they buy, and is there more than one currency? Why? (Schell, Economy)
70. [branch: has economy] What is a purchase the player will regret, and what makes that regret interesting rather than punishing?
71. [branch: has permanent failure or roguelike] What persists between runs, and what must never persist?
72. [branch: has difficulty options] What can the player change about difficulty, and what must stay fixed to protect the pillars?
73. [branch: has crafting or building] What can the player make, and how does making relate to a pillar?

### Phase 5: Structure and scope (the macro)

74. [core] How long is a full playthrough for a typical player, and for a completionist?
75. [core] List the spaces (levels, areas, chapters, runs) in order. For each: what is new there and what mechanic is introduced? (Cerny macro chart)
76. [core] In which space does the player first have every verb? What fraction of the game is left at that point?
77. [core] What is the first playable slice you will build: which space, which verbs, at what polish? (Cerny, publishable first playable)
78. [core] What must be cut if you lose a third of your time? Name the specific spaces or systems.
79. [core] Does the game have modes (campaign, endless, versus, sandbox)? Which is the main one, and would fewer modes be better? (Schell, Modes)
80. [core] What does the player do after they "win": new game plus, endless, nothing? (Rogers page 10)
81. [core] Is the space discrete or continuous, and how are subspaces connected? (Schell, Functional Space)
82. [branch: scope tier large] Which of these spaces could be procedurally generated, and which must be hand-authored?
83. [branch: open world or metroidvania] What gates progress between spaces: abilities, keys, story flags, player skill?
84. [branch: levels count > 10] Which three levels would you show a publisher, and why those?

### Phase 6: Narrative and world (asked only if "Does the game need a story?" is yes, except 85-87)

85. [core] Does this game need a story at all? Would players care if it had none? (Schell, Story)
86. [core] In one sentence, what is the setting, and what is the twist on the familiar version of it? (Cain)
87. [core] What is the weirdest thing in this world, and is there only one? (Schell, Weirdest Thing)
88. [branch: has story] Tell the story as a story spine: once upon a time, every day, but one day, because of that (three times), until finally, ever since then.
89. [branch: has story] Who is the protagonist, and why do they care about the goal? (Schell, Obstacle)
90. [branch: has story] Who or what is the antagonist behind the obstacles, and do the obstacles escalate?
91. [branch: has story] Does the protagonist change? Map it to Harmon's circle: you, need, go, search, find, take, return, change. Which steps are gameplay and which are cutscenes?
92. [branch: has story] Is the player the protagonist, or controlling one? How much does the player define them (name, look, values)?
93. [branch: has story] How is story delivered: cutscenes, in-play dialogue, environmental, systemic, text? What percentage each?
94. [branch: has story] Which narrative structure: linear, branching tree, hub-and-spoke, quality-based storylets, salience-based, waypoint? Why that one for this scope? (Short)
95. [branch: has story] What does a player choice actually change: ending, path, presentation, or just flavor? Be honest.
96. [branch: branching or QBN] How many state variables drive the story, and who tracks them?
97. [branch: branching or QBN] What is the one storylet or branch you would author first to prove the system?
98. [branch: has dialogue] For a key scene, what is it actually about beneath the words, and what will remain unsaid? (Ingold)
99. [branch: has dialogue] Do the player's dialogue options let them accept, reject, and deflect? Which one is missing?
100. [branch: has story] Which of the story's questions will players carry between sessions? (Schell, Curiosity)
101. [branch: has world bible] List the factions, what each wants, and who they hate.
102. [branch: has world bible] What are the rules of magic or technology, including limits and costs?
103. [branch: has world bible] Which historical event shaped everything, and does the player ever learn it?
104. [branch: has story and multiple player types] What does an explorer, a rusher, and a completionist each see of the story? (Cain, story for all player types)
105. [branch: no story] What generates stories anyway: what rules make players tell each other what happened? (Schell, Story Machine)

### Phase 7: Social and multiplayer (asked only if player count > 1 or online features exist)

106. [branch: multiplayer] How many players, and are they cooperating, competing, or both?
107. [branch: multiplayer] Do players have the same role, or different ones? Do any tasks force communication? (Schell, Cooperation)
108. [branch: competitive] Can a novice compete meaningfully, and will an expert reliably beat them? Which matters more here? (Schell, Competition)
109. [branch: competitive] Is the game symmetrical or asymmetrical, and why?
110. [branch: online] What happens when nobody else is online?
111. [branch: online] What does one player do that ruins another's fun, and what stops them?
112. [branch: co-op] What can one player do to help another that they cannot do for themselves?
113. [branch: has community features] Who will players tell their stories to, and where? (Schell, Story Machine)

### Phase 8: Feel, interface, presentation

114. [core] Describe the feel of the main verb in three adjectives, and name a game whose feel is closest.
115. [core] What is the camera and perspective, and what does that choice make easy and hard?
116. [core] What is the input device, and what does the player's hand do most of the time? (Schell, Physical Interface)
117. [core] When the player does the main verb, what happens on screen, in sound, and in the world beyond the direct result? (Schell, Juiciness; Swink, polish)
118. [core] What information does the player need that the world itself cannot show, and how is it shown? (Schell, Virtual Interface)
119. [core] What does the player see in the first five seconds of play that tells them what kind of game this is?
120. [core] Describe the art direction in one reference image and one word you would forbid.
121. [core] What is the audio doing: music states, key sounds, voice? Which sound is the game's signature?
122. [core] Which feel problem will take the longest to get right, and how will you know it is right?
123. [branch: action or platformer] What does the character do when the player does nothing, and how quickly do they respond when the player acts?
124. [branch: accessibility in scope] Which accessibility options are non-negotiable, and which would break a pillar?
125. [branch: commercial] Describe the Steam capsule and the first three seconds of the trailer: genre first, then hook, then content. (Lieu)

### Phase 9: Production and business

126. [core] What are the three milestones between now and the first playable, with dates?
127. [core] What will you show to prove the game works before building the rest? (Cerny)
128. [core] What is the riskiest technical piece, and have you prototyped it?
129. [core] What is the riskiest design piece, and how will you test it with players?
130. [core] Who plays the prototype first, and what will you ask them?
131. [core] Which one system will you build to full polish before touching anything else?
132. [branch: commercial] What is the business model: premium, free-to-play, subscription, ads? Why does it fit the persona?
133. [branch: commercial] What is the price, and which comparable games justify it?
134. [branch: free-to-play] What do players pay for, and what must never be purchasable?
135. [branch: publisher pitch] Answer Raw Fury's six: what are you doing, why, who are you, where do you want to go, what do you need, when will you be there?
136. [branch: publisher pitch] What is the budget for one PC build in dollars, broken into people, tools, contractors, marketing?
137. [branch: publisher pitch] Which gaps in the team does the publisher have to fill?
138. [branch: crowdfunding] What are the three to five reasons the page will give for why this is unlike anything else? (Stonemaier)
139. [branch: crowdfunding] What are the risks and challenges you will state publicly, and what are the stretch goals?
140. [branch: commercial] Where will the first thousand players hear about this game?
141. [branch: live or post-launch content] What is the plan after launch: patches, DLC, seasons, nothing?

### Phase 10: Risks, assumptions, decisions

142. [core] It is two years from now and the project failed. Tell me the most likely reason. (Klein pre-mortem)
143. [core] Now tell me the second and third most likely reasons.
144. [core] Which assumption, if wrong, kills the game: that players want it, that you can build it, or that it can make money? (Bland: desirability, feasibility, viability)
145. [core] What evidence do you have for that assumption today, and what is the cheapest test?
146. [core] Which of your pillars are you least sure about, and what would convince you to drop it?
147. [core] Looking at the decisions we recorded, which one did you make fastest, and should we revisit it?
148. [core] Which two answers you gave today feel in tension with each other?
149. [core] Reading back the one-sentence pitch from the start: does it still describe the game we ended up with? If not, restate it.
150. [core] What is the most important thing about this game that a new team member must understand in one page? (Librande)
151. [branch: team > 1] Which decision would a teammate most likely push back on, and what is your answer to them?
152. [branch: any contradiction flagged] Earlier you said [X]; later you said [Y]. Which bends, or is there a version where both hold?

---

### Source index

Documents and templates: [Wikipedia GDD](https://en.wikipedia.org/wiki/Game_design_document); [Baldwin template](https://studylib.net/doc/7286626/baldwin-game-design-document-template); [Kevuru GDD guide](https://kevurugames.com/blog/how-to-write-a-game-design-document-gdd/); [Librande video](https://www.gamedeveloper.com/design/video-one-page-designs); [Librande GDC Vault](https://gdcvault.com/play/1012356/One-Page); [Rogers ten-pager](https://www.oreilly.com/library/view/level-up-the/9780470688670/ch19.html); [ten-pager worked example](https://tech-in-japan.github.io/articles/469971/index.html); [concept template PDF](https://gamedesigning.org/wp-content/uploads/2025/07/GDD-template.pdf); [Mullich pitch template](https://davidmullich.com/2018/02/19/a-template-for-game-pitch-powerpoints/); [Cerny Method slides](https://www.slideshare.net/slideshow/cerny-method/4961584); [Giant Bomb on Cerny](https://giantbomb.com/wiki/People/Mark_Cerny); [Cain design docs](https://gameworldobserver.com/2023/06/07/design-documents-setting-story-systems-tim-cain); [Cain on focus](https://www.pcgamer.com/gaming-industry/fallout-co-creator-tim-cain-says-less-is-often-more-in-game-design-as-a-very-wise-designer-once-said-to-me-a-game-that-includes-everything-is-about-nothing/); [Iwata Asks](https://iwataasks.nintendo.com/); [Swink Game Feel](https://www.gamedeveloper.com/design/game-feel-the-secret-ingredient).

Question lists: [Schell lenses notes](https://notesbylex.com/the-art-of-game-design-a-book-of-lenses-2nd-edition-by-jesse-schell); [Schell book](https://www.routledge.com/The-Art-of-Game-Design-A-Book-of-Lenses-Third-Edition/Schell/p/book/9781138632059); [Koster atomic theory](https://www.raphkoster.com/2012/01/24/an-atomic-theory-of-fun-game-design/); [Koster quotes](https://www.goodreads.com/work/quotes/19639-a-theory-of-fun-for-game-design); [MDA paper](https://users.cs.northwestern.edu/~hunicke/MDA.pdf); [Fullerton excerpt](https://www.gamedeveloper.com/design/book-excerpt-game-design-workshop); [Fullerton elements summary](https://mechanicsofmagic.com/2023/01/12/the-structure-of-games-and-formal-and-dramatic-elements-tracy-fullerton/); [Schreiber Level 1](https://gamedesignconcepts.wordpress.com/2009/06/29/level-1-overview-what-is-a-game/); [Schreiber Level 3](https://gamedesignconcepts.wordpress.com/2009/07/06/level-3-formal-elements-of-games/); [Adams workshops](https://www.gamedeveloper.com/design/the-designer-s-notebook-the-best-of-the-game-design-workshops); [design pillars](https://www.gamedeveloper.com/design/design-pillars-the-core-of-your-game); [Cleveland pillars](https://www.charliecleveland.com/game-pillars/); [viability checklist](https://www.wayline.io/blog/game-concept-viability-checklist-vague-ideas-projects).

Pitch and hook: [Game Developer pitching](https://www.gamedeveloper.com/business/how-to-pitch-your-project-to-publishers); [Zukowski anchor](https://howtomarketagame.com/2019/12/23/know-your-games-anchor/); [Zukowski capsule trends](https://howtomarketagame.com/2020/10/28/trends-for-steam-capsule-design/); [Zukowski Steam page checklist](https://howtomarketagame.com/wp-content/uploads/2020/03/SteamPageChecklistv1.pdf); [Zukowski GDC podcast](https://www.gamedeveloper.com/marketing/super-practical-indie-game-marketing-with-chris-zukowski---gdc-podcast-ep-24); [GameDiscoverCo hook](https://newsletter.gamediscover.co/p/how-to-get-to-your-games-hook-quick); [Raw Fury pitch](https://rawfury.com/how-to-pitch-to-raw-fury/); [Devolver form](https://pitch.devolverdigital.com/); [Fungies deck](https://fungies.io/the-perfect-pitch-deck-for-indie-game-developers/); [gamedesignskills pitch](https://gamedesignskills.com/game-development/game-pitch/); [Stonemaier Kickstarter](https://stonemaiergames.com/kickstarter-lesson-39-anatomy-of-a-greater-kickstarter-project-page/); [Kickstarter guide](https://updates.kickstarter.com/kickstarter-lessons/guide-to-kickstarter-campaign-page/).

Narrative: [Story Spine](https://www.kalw.org/2026-06-23/meet-the-creator-of-the-story-spine-an-8-sentence-tool-to-create-and-analyze-stories); [Harmon circle](https://www.studiobinder.com/blog/dan-harmon-story-circle/); [Short, Beyond Branching](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/); [Short, Storylets](https://emshort.blog/2019/11/29/storylets-you-want-them/); [Ingold Sparkling Dialogue notes](https://www.blog.radiator.debacle.us/2018/11/notes-on-sparking-dialogue-great.html); [Heaven's Vault design](https://www.gamedeveloper.com/design/knockin-on-i-heaven-s-vault-i-how-inkle-designed-its-first-3d-game); [game bible template](https://talebuddy.io/templates/game-bible); [worldbuilding bible](https://www.dabblewriter.com/articles/worldbuilding-bible).

Players: [Bartle](https://en.wikipedia.org/wiki/Bartle_taxonomy_of_player_types); [Quantic Foundry model](https://quanticfoundry.com/gamer-motivation-model/); [Quantic Foundry GDC](https://www.gdcvault.com/play/1026464/A-Deep-Dive-into-the); [Solsten personas](https://solsten.io/blog/the-player-personas-you-need-to-ensure-game-success); [GameAnalytics personas](https://www.gameanalytics.com/blog/how-to-create-user-personas-as-unique-as-your-audience).

Elicitation: [Laddering](https://www.uxmatters.com/mt/archives/2009/07/laddering-a-research-interview-technique-for-uncovering-core-values.php); [Five whys](https://ixdf.org/literature/topics/5-whys); [JTBD switch interview](https://jobstobedone.org/switch-interview/); [HMW, NN/g](https://www.nngroup.com/articles/how-might-we-questions/); [Assumptions mapping](https://www.strategyzer.com/library/how-assumptions-mapping-can-focus-your-teams-on-running-experiments-that-matter); [Pre-mortem](https://www.gary-klein.com/premortem); [ADRs, Nygard](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions); [ADR templates](https://adr.github.io/adr-templates/); [requirements interviews](https://www.koji.so/docs/requirements-gathering-interviews-guide).

AI interviewers: [LLMREI](https://arxiv.org/html/2507.02564v1); [Follow-up generation](https://arxiv.org/abs/2507.02858); [AI Interviewer, PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC13324750/); [GamePlot](https://arxiv.org/abs/2411.02714); [AutoBG](https://arxiv.org/abs/2606.01976); [Ink Splotch Effect](https://arxiv.org/abs/2403.02454); [LLMs and games survey](https://arxiv.org/pdf/2402.18659); [Wayline Blueprint](https://www.wayline.io/nextframe/blueprint).

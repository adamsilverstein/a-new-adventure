# Indie Game Production Research (2025-2026)

Research compiled September 2026. Covers the production side of shipping an indie game: engine and tooling, team/timeline/budget realities, phases, marketing and distribution, business models, failure modes, legal/logistics, and day-to-day production tooling. Ends with a checklist of questions every indie should answer before committing serious time.

---

## 1. Engine and tooling choice

### The landscape in 2025-2026

| Engine | Best fit | License (2026) | Console path | Web export | Notes |
|---|---|---|---|---|---|
| **Godot 4.x** | 2D of any kind, light/mid 3D, code-first teams, AI-assisted dev | MIT, free, no royalties | Via W4 Games (W4 Consoles) or porting partners; no first-party export | Yes (GDScript); C# web export not supported in Godot 4 | Fastest-growing engine on Steam; 4.6x growth in Steam titles 2023 to 2026 |
| **Unity 6** | Mobile-first, mid-fidelity 3D, large asset-store dependence, hiring pool | Personal free under $200k revenue/funding; Pro required $200k-$25M; Runtime Fee cancelled Sept 2024 | First-party exports, but need platform registration | Yes (WebGL) | Still ~half of Steam releases by count |
| **Unreal 5** | High-fidelity 3D, PC/console showpieces | Free until $1M gross per product, then 5% royalty (3.5% if launched on Epic Games Store day-and-date; EGS sales royalty-free) | First-party, best-in-class | Weak for indie web | Now the most common "primary engine" in the GDC survey |
| **GameMaker** | 2D pixel-art, first projects | Free non-commercial; $99.99 one-time Professional for commercial PC/mobile/web; $79.99/mo Enterprise for console export | Enterprise tier + platform registration | Yes | Losing share to Godot but still very productive for 2D |
| **Phaser / web (JS/TS)** | Browser games, portals (Poki, CrazyGames), prototypes | MIT | None native | Native | Phaser 4 shipped April 2026; Vampire Survivors started here then moved to Unity |
| **Love2D** | Tiny teams that like Lua and hand-rolled tooling | zlib, free | Third-party porting | No | Balatro was built in Love2D |
| **Bevy (Rust)** | Code-first ECS, simulation-heavy, memory safety | MIT/Apache, free | Manual | Yes via wasm | 0.18 in Jan 2026; no visual editor; API churn between minors; Tiny Glade used a custom Bevy fork |
| **MonoGame / custom** | Teams with an engine programmer, long-lived IP | Free/varies | Manual | Varies | Stardew (XNA then MonoGame), Celeste (MonoGame), Hades (Supergiant proprietary + The Forge) |

Sources: [dev.to Godot vs Unity 2026](https://dev.to/linou518/godot-vs-unity-in-2026-which-engine-should-indie-developers-choose-50g4), [Ocean View Games engine comparison](https://oceanviewgames.co.uk/blog/posts/what-game-engine-is-right), [Bugnet best engines 2026](https://bugnet.io/blog/best-game-engines), [Unreal EULA](https://www.unrealengine.com/eula/unreal), [Epic royalty cut news](https://www.cgchannel.com/2024/10/epic-games-to-cut-royalty-rate-on-unreal-engine-games/), [GameMaker pricing](https://gamemaker.io/en/get), [GameMaker one-time fee announcement](https://gameworldobserver.com/2023/11/22/gamemaker-new-pricing-free-non-commercial-use-one-time-pro-license), [Phaser Wikipedia](https://en.wikipedia.org/wiki/Phaser_(game_framework)), [Balatro made with Love2D](https://gamefromscratch.com/balatro-made-with-love-love2d-that-is/), [Bevy 0.18 in 2026](https://www.strayspark.studio/blog/bevy-rust-game-engine-2026-indie-guide), [Tiny Glade](https://en.wikipedia.org/wiki/Tiny_Glade), [Stardew engine](https://www.whatistheengine.com/games/stardew-valley), [Hades engine job post](https://www.supergiantgames.com/blog/engine-programmer-supergiant/), [Vampire Survivors engine switch](https://www.gamingonlinux.com/2023/07/vampire-survivors-switching-to-new-game-engine-on-august-17/), [Hollow Knight made with Unity](https://unity.com/made-with-unity/hollow-knight).

### The Unity Runtime Fee saga, and where terms stand now

- September 2023: Unity announced a per-install "Runtime Fee". Massive backlash; several studios (including the Vampire Survivors dev) publicly said they would not use Unity again.
- September 2024: Unity cancelled the Runtime Fee entirely and returned to seat-based subscriptions.
- Current terms: Unity Personal is free for entities under $200k trailing-12-month revenue/funding (raised from $100k). Pro is required from $200,001 to $24.99M; Enterprise above $25M. Pro pricing rose 8% and Enterprise 25% on Jan 1, 2025. Using Unity 6 requires accepting the October 2024 terms.
- The residual damage is trust: the episode is the main reason Godot's Steam share jumped and why many indies now weight "license risk" as a first-class criterion.

Sources: [Unity runtime fee cancellation](https://unity.com/blog/unity-is-canceling-the-runtime-fee), [Unity pricing updates](https://unity.com/products/pricing-updates), [Game Developer coverage](https://www.gamedeveloper.com/business/unity-is-killing-its-controversial-runtime-fee), [Vampire Survivors dev on Unity](https://www.gamesradar.com/vampire-survivors-dev-asked-if-hell-ever-use-unity-again-lol-no-thank-you/).

### Market share and who actually picks what

- By Steam release count (2024): Unity 51%, Unreal 28%, Godot 5%, GameMaker 4%, custom 13%. Godot titles on Steam went from 618 (2023-24) to 2,864 (2025-26). GameMaker lost roughly 2 points, mostly to Godot.
- By Steam revenue (2024): custom engines 41%, Unreal 31%, Unity 26%. Unreal out-earned Unity for the first time since 2018.
- GDC 2026 survey: Unreal 42% "primary engine", Unity 30%, proprietary 19%. Godot is under-represented in that survey because respondents skew AAA/AA.
- Interpretation for indies: Unity's count share is inflated by the long tail of low-revenue games. Godot's share is small but growing fastest among 2D indies. Unreal correlates with revenue partly because higher-budget teams pick it, not because the engine causes sales.

Sources: [GameDiscoverCo engine usage](https://newsletter.gamediscover.co/p/hows-pc-game-engine-usage-changing), [VG Insights Big Game Engine Report 2025](https://vginsights.com/assets/reports/The_Big_Game_Engines_Report_of_2025.pdf), [GameDev Reports GDC 2026 summary](https://gamedevreports.substack.com/p/gdc-the-state-of-the-game-industry-fcf).

### How the engine choice interacts with platform targets

- **PC/Steam only:** any engine works. Steam Deck (Linux/Proton) is fine with all four majors; test on a Deck early.
- **Switch/consoles:** Unity, Unreal, and GameMaker (Enterprise) have first-party exports, but you still need a platform developer account and a devkit. Godot has no official console export; W4 Games sells W4 Consoles (Xbox, Switch, PlayStation, early Switch 2 support) and porting houses exist. Brotato (Godot) shipped on Switch in 2023 and Switch 2 in Nov 2025. Budget for porting as a separate line item regardless of engine.
- **Mobile:** Unity is the strongest (profiling, ads/IAP SDKs, hiring). Godot works but the SDK ecosystem is thinner.
- **Web/browser:** Phaser or Godot (GDScript, single-threaded export since 4.3). Godot C# cannot export to web in 4.x. Threaded web builds require cross-origin isolation headers, which break third-party ads and APIs; keep web builds single-threaded unless you control the host.

Sources: [W4 Consoles announcement](https://www.w4games.com/blog/w4-games-news-1/w4-games-unveils-w4-consoles-a-practical-console-porting-solution-for-godot-game-developers-12), [W4 Consoles page](https://www.w4games.com/w4consoles), [Brotato](https://en.wikipedia.org/wiki/Brotato), [Godot web export docs](https://github.com/godotengine/godot-docs/blob/master/tutorials/export/exporting_for_web.rst), [Godot 4.3 web export report](https://godotengine.org/article/progress-report-web-export-in-4-3/), [itch.io on SharedArrayBuffer](https://itch.io/blog/456223/godot-cross-origin-isolation-and-sharedarraybuffers)).

### AI-assisted development for indies

- Coding agents (Claude Code, Codex, Cursor) work best with code-first engines whose project files are plain text: Godot (.tscn/.gd), Phaser/Three.js, Bevy, Love2D. They are weakest with binary-heavy editors (Unity scenes, Unreal blueprints), though MCP bridges for Unity/Godot/Unreal now exist.
- Agents that can close a verification loop (run the game, run a test runner, drive a browser for web games) outperform autocomplete-only setups.
- GDC 2026: 36% of developers actively use AI; 52% think it harms the industry; top uses are research/brainstorming (81%), coding (47%), prototyping (35%).
- Steam disclosure: since Jan 2024 you must disclose generative AI content that ships in the game (pre-generated art/audio/text, or live-generated content). The January 16, 2026 rewrite explicitly excludes development tools such as coding assistants. About 8,000 games filed disclosures in H1 2025, up from ~1,000 in all of 2024.
- Caveats: player backlash against AI art in store assets is real and shows up in reviews; asset-generation output often has licensing ambiguity; agents produce plausible but subtly wrong gameplay code, so keep automated tests and a human in the loop on game feel.

Sources: [AI coding tools for game dev analysis](https://chierhu.medium.com/ai-coding-tools-for-video-game-development-a-first-principles-analysis-of-what-actually-works-90dfa10edd13), [AI agents for game dev 2026](https://www.index.dev/blog/ai-agents-for-game-development), [GDC 2026 survey](https://gdconf.com/article/gdc-2026-state-of-the-game-industry-reveals-impact-of-layoffs-generative-ai-and-more/), [Valve AI disclosure rewrite Jan 2026](https://www.generationamiga.com/2026/01/17/valve-rewrites-steams-ai-disclosure-rules-for-developers/), [Steam AI policy legal guide](https://legalmoveslawfirm.com/steam-ai-policy/), [AI Trace on Valve policy](https://www.aitrace.org/company/valve/practice/e62f0dfa-ea81-47ca-98d5-ffbab5fd6814).

---

## 2. Team size, timeline and budget realities

### Timelines

- Solo 2D game: 6-12 months for something small; 1-2 years for a mid-size metroidvania, top-down shooter, or narrative adventure with original art. 3D, branching narrative, or online multiplayer: 3-5 years. These assume full-time work.
- Small teams of 2-4 compress calendar time less than expected; they mostly widen scope instead.
- Between Horizons (a 2-3 person studio's second game) overran both time and money and its post-mortem recommends "kill gates" (X wishlists in Y months) and routinely scrapping projects.

Sources: [Steam Page Analyzer timelines](https://www.steampageanalyzer.com/blog/how-long-does-it-take-to-make-an-indie-game), [Indie budgets 2026](https://vsquad.art/blog/indie-game-budgets-what-it-really-costs-to-build-a-game), [Between Horizons post-mortem](https://premortem.games/2025/09/24/post-mortem-of-between-horizons-by-digitales-interactive-the-curse-of-the-second-game/).

### Budgets

- Solo: budget living expenses for 1-2 years plus $5k-$15k direct costs (assets, tools, contractors, Steam fee, capsule art, trailer). Rough total $30k-$60k.
- Roughly 86% of solo devs self-fund; only about 20% break even in year one.
- Hidden costs that get missed: capsule art (professional key art runs $500-$3,000), trailer editing, localization, music licensing, porting, and a second year of living expenses when the game slips.

Sources: [Steam Page Analyzer dev costs](https://www.steampageanalyzer.com/blog/indie-game-development-costs), [Indie dev cost breakdown 2026](https://www.juegostudio.com/blog/indie-game-development-cost).

### What the Steam revenue distribution actually looks like

- 2025 (Gamalytic via multiple reports): median gross revenue for a game released on Steam was $249 (about $174 net). About 65.9% of releases earned under $1,000; over 5,000 games earned under $100. Valve said at GDC 2026 that 5,863 games earned over $100k in 2025; only around 300 earned over $1M.
- Gamalytic all-time buckets: under $5k 67%; $5k-$50k 17.2%; $50k-$200k 6.9%; over $200k 8.9%. For the last three years: under $5k 76.5%; over $200k 5.6%. Half of games in the last three years never passed $700.
- Price matters to the median: excluding games under $5 the median is ~$4k; excluding under $10 it is ~$17k. Cheap games drag the median down and are themselves usually low-effort.
- Genre matters: Simulation, RPG, and Adventure lead on median revenue per game. Factory/automation and colony sims show the highest indie medians (well-reviewed titles $200k-$500k+). Platformers and puzzle games sit at the bottom of the median table despite hits like Celeste.

Sources: [Ziva indie revenue](https://ziva.sh/blogs/indie-game-revenue), [2025 Steam revenue distribution](https://game-developers.org/2025-steam-game-revenue-distribution), [Gamalytic 67% under $5k](https://gamedevreports.substack.com/p/gamalytic-67-of-games-on-steam-earned), [Steam revenue by genre](https://games.gg/news/steam-revenue-distribution-by-genre/), [Steam Page Analyzer median revenue](https://www.steampageanalyzer.com/blog/indie-game-revenue-data), [Automaton genre study](https://automaton-media.com/en/news/study-of-best-selling-genres-on-steam-shows-sandbox-games-continue-to-stand-out-in-revenue/).

### "First game" advice

- Derek Yu (Spelunky): finish a game by any means; "release one sloppy, fun little game quickly and then make a game that's slightly bigger and slightly less sloppy." He suggests a bullet-heaven as a good first genre because it is small and teachable.
- Rami Ismail (Vlambeer): plan as if the game will make no money, because most do; "just make better games." His Control 2015 talk "You Don't Stand a Chance" sets expectations that most new studios do not survive their first release. He also argues you should still bring your ambition, but not your life savings.
- Jonathan Blow's oft-cited stance (Braid, The Witness) is that the game must have a real idea at its core, not just competent execution, and that you should prototype until the idea proves itself before scaling production.
- Practical synthesis: ship one or two jam-scale games first (weeks, not years), learn the full pipeline including a Steam or itch page, then pick a first commercial game you can finish in 6-12 months.

Sources: [Derek Yu GameMaker interview](https://gamemaker.io/en/blog/derek-yu-gm25), [Derek Yu on finishing a game](https://rampantgames.com/blog/?p=1288), [Rami Ismail 10 tips](https://80.lv/articles/rami-ismail-s-ten-essential-tips-for-thriving-in-the-indie-game-industry), [Rami Ismail "You Don't Stand a Chance"](https://www.gbgames.com/2016/02/29/rami-ismail-you-dont-stand-a-chance-in-indie-game-development/).

---

## 3. Development phases: what each must prove

Terms like alpha and beta only mean what your written criteria say they mean; a publisher or platform contract will attach specific exit criteria. The ratios below are typical for an 18-month indie project.

| Phase | Must prove | Typical share | Exit criteria |
|---|---|---|---|
| **Concept** (1-2 wks) | The hook can be stated in one sentence and looks distinct in a 10-second GIF | ~2% | One-page pitch, comparable titles with revenue estimates, a rough "why this genre at this budget" answer |
| **Prototype** (2-8 wks) | The core loop is fun with placeholder art; friends want "one more go" | ~10% | Blind playtests show unprompted replay; decision: continue, pivot, or kill |
| **Vertical slice** (1-3 mo) | One level/run at near-final quality across all disciplines; the production pipeline works | ~15% | Slice is 10-30 min, fully art/audio/UI dressed; used for the Steam page GIFs, trailer, and publisher pitch |
| **Production** (6-12 mo) | Content can be produced at the planned rate; scope fits the runway | ~45% | Feature-complete; all systems in, content may be placeholder |
| **Alpha** | Feature complete, playable start to finish | milestone | No new features after this; content-complete date committed |
| **Beta** | Content complete; external testers finish it | ~10% | Closed beta (50-200 testers) finds balance/bug issues; crash rate and completion rate meet targets |
| **Polish / RC** | Game feel, onboarding, performance, localization, accessibility | ~10% | Zero known blockers; Steam Deck pass; store assets final; press keys sent |
| **Launch** | Week-one momentum | ~3% | 10 reviews on day one; creators covering; discount and email timed |
| **Post-launch** | Retention of reviews, patch cadence, DLC decision | ~5%+ | Fix top crashes in 48 hours; plan the first big update/discount rung |

Key nuances:

- The prototype phase must be allowed to fail. Between Horizons, Crumbling World and many itch post-mortems trace failure to skipping the "is this fun" gate.
- The vertical slice doubles as the marketing seed: your Coming Soon page should go live with slice footage, not production footage, because wishlists need 12+ months to accumulate.
- Alpha should be the last point at which scope can grow; after alpha every feature request goes to a post-launch list.

Sources: [GameDevProducer alpha/beta/gold](https://gamedevproducer.com/posts/what-is-a-game-milestone-alpha-beta-gold/), [Game-Ace testing stages](https://game-ace.com/blog/video-game-testing-stages/), [Playable Business dev stages](https://gamingindustry247.com/game-development-stages/), [Crumbling World post-mortem](https://danimarti.itch.io/crumbling-world/devlog/160435/crumbling-world-post-mortem-the-story-of-a-failure).

---

## 4. Marketing and distribution

### Steam page timing and wishlist targets

- Put the Coming Soon page up as early as you have a representative GIF and capsule, typically 12-18 months before launch. Steam requires the page to be public at least two weeks before release and enforces a waiting period after paying the Steam Direct fee.
- Zukowski's benchmark for a "Diamond" page launch is 7,000 wishlists in the first two weeks; most indies get a few hundred.
- Launch-day wishlist tiers (Zukowski): ~5,000 Bronze, ~8,000 Silver, ~50,000 Gold, ~90,000+ Diamond. The commonly repeated "7k-10k before launch" target exists because ~7,000 wishlists is roughly where Steam's Popular Upcoming list picks you up.
- Conversion: plan for about 10-20% of launch wishlists converting in week one (2026 data trends toward 10-11 per 100), roughly 5% day one, ~60% over year one. Conversion improves with wishlist volume (15% under 5k; 20% at 5k-40k; 25% at 100k+).
- Get to 10 reviews as fast as possible; below that the page shows "No user reviews".

Sources: [Zukowski benchmarks page](https://howtomarketagame.com/benchmarks/), [Zukowski coming-soon page wishlists](https://howtomarketagame.com/2021/12/12/how-many-wishlists-can-you-expect-when-you-launch-your-games-coming-soon-steam-page/), [presskit.gg how many wishlists](https://presskit.gg/field-guides/how-many-wishlists-to-launch), [Steam Page Analyzer wishlist benchmarks](https://www.steampageanalyzer.com/blog/how-many-wishlists-before-launch), [GameDiscoverCo wishlist conversions](https://gamedevreports.substack.com/p/gamediscoverco-the-state-of-steam), [Immutable conversion rates](https://www.immutable.com/insights/steam-wishlist-conversion-rates), [Steam Direct fee docs](https://partner.steamgames.com/doc/gettingstarted/appfee).

### Steam Next Fest and demos

- One Next Fest per game, ever. Pick the last one before launch; it is a multiplier on existing wishlists, not a discovery engine.
- Feb 2026 Next Fest medians by pre-event wishlists: 0-999 entered, earned 322; 1,000-9,999, earned 1,006; 10,000-99,999, earned 5,215; 100k+, earned 12,882. Top 5% gained about 7,000 (down from ~10,000 a year earlier as demo count approaches 5,000 per fest).
- Games that released their demo well before the fest earned about 2.5x more than shadow-dropped demos. Enter with 2,000+ wishlists at minimum.
- 68-88% of Next Fest wishlists come from people who never played the demo; capsule, description, and the first GIF matter more than demo length.

Sources: [Zukowski Next Fest benchmarks](https://howtomarketagame.com/2025/03/26/benchmarks-how-many-wishlists-can-i-get-from-steam-next-fest/), [Zukowski Feb 2026 Next Fest](https://howtomarketagame.com/2026/04/13/making-sense-of-the-february-2026-steam-next-fest/), [Steamworks Next Fest Oct 2026](https://partner.steamgames.com/doc/marketing/upcoming_events/nextfest/2026october), [presskit.gg Next Fest guide](https://presskit.gg/field-guides/steam-next-fest-guide).

### Trailers, creators, press

- Trailer: gameplay in the first 5 seconds, hook by second 15, under 90 seconds; no logo intro. Cut a 15-30 second vertical variant for TikTok/Shorts.
- Creators are now the primary discovery channel for indies. Personalized cold emails referencing a specific video beat mass mailers. Keymailer (free tier) and Lurkit (indie discount) are inbound key platforms; they help broad passive coverage, not targeted big-creator pickup. Budget several hundred personalized emails, not dozens.
- Press coverage still helps wishlists but no longer moves sales on its own.

Sources: [How to actually get streamers](https://gamemarketing.substack.com/p/how-to-actually-get-streamers-to), [Creator outreach tools 2026](https://www.creatorscout.dev/compare/best-creator-outreach-tools-for-indie-games), [Playruo launch playbook](https://playruo.com/blog/game-launch-marketing-strategy-complete-playbook).

### Publishers vs self-publishing

- Publishers offer funding (advance), marketing, porting/QA, localization, platform relationships, and festival submissions. In exchange they take 30-50% of net after platform cut and recoup the advance first.
- Typical 2025-2026 terms: developer share ~58% with an advance vs ~68% without; deals with big advances can leave the dev at 50-55%. In 42% of surveyed contracts the publisher took 100% of revenue until the advance recouped. Some (Raw Fury) use "50/50 after costs".
- Red flags: IP assignment, perpetual sequel options, recoup of unspecified "marketing costs", no reversion clause, no audit rights.
- Publishers mostly sign games that already have a good page and early wishlist traction; they rarely rescue a game with no audience.

Sources: [2026 Publishing Agreement Market Report](https://indiegamepublishing.com/), [PC Gamer on publishing deals](https://www.pcgamer.com/what-a-good-and-bad-indie-game-publishing-deal-looks-like/), [GameDiscoverCo on contracts](https://newsletter.gamediscover.co/p/what-makes-for-a-good-game-publishing), [Rami Ismail on upfronts and recoups](https://ltpf.ramiismail.com/upfronts-guarantees-recoups/), [Promise Legal publisher guide](https://blog.promise.legal/game-publisher-agreements-indie-studios/).

### Kickstarter

- 2025: 443 successful video game projects (second-best year); about $26M raised, matching 2024. Overall success rate ~32% (Feb best at 35%, Dec worst at 28%). 68% of money came from campaigns with goals under $250k.
- Works as a marketing beat and audience-builder more than as a budget; most successful campaigns already had a Steam page and a following.

Sources: [ICO Partners Kickstarter 2025](https://medium.com/icopartners/kickstarter-and-video-games-in-2025-90f15c2fd7bd), [GameDev Reports Kickstarter 2025](https://gamedevreports.substack.com/p/kickstarter-in-2025-and-before).

### Early Access

- Data: EA graduates' median 30-day revenue at 1.0 was only ~40% of their EA-launch month in 2025 (down from ~70% in 2023); only 20% of 225 graduates did better at 1.0. Median EA duration ~14 months (437 days).
- Zukowski: "the EA launch is your launch." Only do EA with ~7,000 wishlists, a genre where players expect EA (survival, colony sim, factory, roguelite, sandbox), and runway to finish without EA revenue. Do not use EA to test viability or to gather feedback you should have gathered in beta.
- Pro: money and community earlier, genre fit. Con: reputation as a dumping ground, community management load, and the 1.0 is just "another notification".

Sources: [GameDiscoverCo EA graduates 2025](https://newsletter.gamediscover.co/p/the-state-of-steam-early-access-graduates), [Zukowski should you do Early Access](https://howtomarketagame.com/2023/07/27/should-you-do-early-access/), [Game World Observer EA pros/cons](https://gameworldobserver.com/2023/07/28/early-access-pros-and-cons-gamedev-steam).

### Pricing, discounts, launch week, regional pricing

- Sweet spot for a polished indie is $14.99-$19.99; the $15-25 band has outperformed both cheaper and pricier tiers on Steam for three years. Sub-$10 only for very short or viral co-op games.
- Pick the higher tier and launch with a 10-15% discount (Valve suggests, capped at 40% in the first launch window) rather than pricing low. Never skip discount rungs: 10 -> 20 -> 30 -> 40 -> 50 over the first 12-18 months. Steam enforces a 28-day cooldown between discounts and blocks discounts within 30 days of launch price changes.
- Launch week: Steam emails every wishlister on release; stack creators, press, community and your own posts on days 1-2. Momentum in the first 48 hours drives the algorithm.
- Regional: accept Steam's suggested regional prices for nearly every region (they are PPP-calibrated). Some devs shave Poland and a few others 20-25% but the gain is marginal.

Sources: [Steam Page Analyzer pricing](https://www.steampageanalyzer.com/blog/steam-pricing-strategy), [Steam discount rules 2026](https://www.steampageanalyzer.com/blog/steam-discount-rules-2026), [Datahumble pricing](https://datahumble.com/blog/steam-game-pricing-strategy), [Regional pricing guide](https://regionalpricecalculator.com/blog/steam-regional-pricing-guide.html), [Sebastian Cardoso pricing framework](https://gamestudiounlocked.substack.com/p/indie-game-pricing-strategy-steam-framework).

---

## 5. Business models

| Model | Fits indies when | Watch out |
|---|---|---|
| **Premium (buy-to-play)** | Almost always on PC/console; single-player, narrative, roguelite. 74% of GDC 2026 projects are B2P. | Needs wishlists; no recurring revenue unless DLC |
| **Premium + DLC/expansions** | Base game is complete and reviews are strong; expansions at 15-40% of base price every 6-12 months | Drip-fed cosmetics cheapen a premium game |
| **Early Access** | EA-native genres, 7k+ wishlists, runway to finish | 1.0 bump is now weak (see above) |
| **Free-to-play + IAP/ads** | Mobile, session-based, broad audience; rewarded ads over interstitials | Needs a live-ops content pipeline and UA budget most indies lack |
| **Subscription / battle pass** | Games with sustained content cadence | Rarely sustainable under 10 people |
| **Platform/portal deals** | Web games on Poki/CrazyGames (rev share on ads), Game Pass/PS Plus/Apple Arcade (upfront fee) | Portal deals are small; subscription deals are negotiated per title and unpredictable |

Takeaway: the model rarely decides the outcome. Audience-building does. Choose premium unless you have a specific reason not to.

Sources: [OVG monetisation guide 2026](https://oceanviewgames.co.uk/blog/posts/monetise-your-game), [dev.to indie monetization 2026](https://dev.to/linou518/indie-game-monetization-in-2026-premium-dlc-or-subscription-which-path-is-right-for-you-955), [GDC 2026 survey](https://gamedevreports.substack.com/p/gdc-the-state-of-the-game-industry-fcf), [Phaser web monetization](https://phaser.io/tutorials/game-web-monetization).

---

## 6. Common causes of indie failure

1. **Scope larger than runway.** Between Horizons overran on time and money on a second game after a disciplined first; the studio's fix is small concepts with kill gates. Crumbling World's post-mortem is the same story from a solo dev.
2. **No hook.** If the game cannot be sold in one GIF, the Steam page will not convert and creators will not click. "Steam rewards momentum, not quality."
3. **Wrong genre for the budget.** Platformers and puzzle games have the lowest median revenue; simulation, RPG, strategy, factory and colony sims have the highest. A $30k budget in a genre with a $1k median is a bet against the table.
4. **Launching without wishlists.** Most launches happen with under 1,000 wishlists; at 15% week-one conversion that is fewer than 150 sales and no reviews, so the algorithm never picks it up.
5. **Poor onboarding.** Demos and Next Fest data punish games that take 10 minutes to become fun; most players quit before then.
6. **Running out of money.** ~86% of solo devs self-fund; only ~20% break even in year one. Slipping six months usually means slipping to zero savings.
7. **Burnout and crunch.** Around 60% of developers report burnout/stress; 59% of GDC 2026 respondents work 40+ hours, 11% 50+; solo devs report a 70% failure rate.
8. **No playtesting.** Repeated post-mortem lesson: "polished visually but not mechanically" is the classic mistake; playtesting and iteration are underdeveloped in amateur dev. Blind playtests from the prototype phase onward are the cheapest insurance.
9. **Trusting the 1.0 or a publisher to rescue a weak EA/soft launch.** Data says neither reliably does.
10. **Marketing started at beta.** Wishlists compound; a page launched three months before release cannot catch up.

Sources: [Between Horizons post-mortem](https://premortem.games/2025/09/24/post-mortem-of-between-horizons-by-digitales-interactive-the-curse-of-the-second-game/), [Crumbling World post-mortem](https://danimarti.itch.io/crumbling-world/devlog/160435/crumbling-world-post-mortem-the-story-of-a-failure), [Why 90% of indie games fail](https://medium.com/@atnoforgamedev/why-90-of-indie-games-fail-and-the-5-things-successful-ones-do-differently-91922b4c09d3), [Metricus distribution painpoints](https://metricusapp.com/blog/indie-game-distribution-user-acquisition-painpoints-2025-2026/), [FRGMNTS How Not to Make a Game](https://frgmnts.blog/f/how-not-to-make-a-game.html), [Gitnux indie stats](https://gitnux.org/indie-game-industry-statistics/), [GDC 2025 survey](https://gdconf.com/article/gdc-2025-state-of-the-game-industry-devs-weigh-in-on-layoffs-ai-and-more/).

---

## 7. Legal and logistics

- **Company formation.** Form an LLC (or local equivalent) before signing anything with Steam, a publisher, or contractors; it separates liability, simplifies tax documentation for Steamworks, and is required by most publishers and console holders. Get contractor agreements that assign IP for every asset you commission, and written licenses for fonts, music, and SFX.
- **Steam Direct.** $100 per app, recoupable after $1,000 adjusted gross. Requires tax and banking verification, then a waiting period; the store page must be public two weeks before launch. Steam takes 30% (25% above $10M, 20% above $50M).
- **Age ratings.** Steam uses its own content questionnaire (mature content gating), not ESRB/PEGI. Consoles require IARC (free questionnaire that yields ESRB/PEGI/USK/etc. for digital). Physical releases need paid ESRB/PEGI certification (hundreds to thousands of dollars per platform). Watch COPPA if the game targets children.
- **Localization ROI.** Simplified Chinese overtook English as Steam's most used language in 2024. High-ROI set: Simplified Chinese, Japanese, Korean, German, French, Spanish (EU and LatAm), Brazilian Portuguese, Russian, Polish. Start with 2-3 languages chosen from your wishlist geography; expand from sales like Hollow Knight did. Text-light games localize for a few thousand dollars; text-heavy games should design string tables from day one.
- **Accessibility.** Baseline expectations in 2025: fully remappable controls, subtitles with background and size options, colorblind-safe design (do not encode information in color only), text scaling, and difficulty/assist options. The European Accessibility Act applies from June 2025. Xbox publishes accessibility feature tags that are a useful checklist.
- **Save systems and cloud saves.** Design saves as versioned, forward-compatible data from the prototype; Steam Cloud is free and expected. Test save corruption on quit and on Deck sleep/resume.
- **Steam Deck Verified.** Required: full controller support with a default config that reaches all content, legible text at 1280x800, no launcher, sane default graphics settings, on-screen keyboard where text entry is needed, anti-cheat that works on Linux. 28% of GDC 2026 projects target Deck; Valve's new Steam Machine Verified guidance shares the checklist.
- **Achievements.** Cheap to add, expected on Steam and consoles, and a Steam Deck/Steam feature that surfaces the game in activity feeds. Ship 20-40 with a sensible spread.

Sources: [Steam Direct fee docs](https://partner.steamgames.com/doc/gettingstarted/appfee), [Datahumble Steam Direct 2026](https://datahumble.com/blog/steam-direct-fee-requirements-roi-2026-guide), [Skala age ratings guide](https://www.skala.io/blog/age-ratings-for-games-a-practical-guide-for-game-development-startups), [Game Developer on PEGI costs](https://www.gamedeveloper.com/business/how-paying-for-content-ratings-is-hurting-devs-who-release-in-europe), [Promise Legal age ratings and COPPA](https://blog.promise.legal/age-ratings-coppa-indie-game-studios/), [Alconost Steam localization 2026](https://alconost.com/en/blog/steam-language-mix-indies), [UhiyamaLab language priority](https://uhiyama-lab.com/en/blog/gamedev/steam-game-localization-language/), [Steam Deck compatibility review](https://partner.steamgames.com/doc/steamhardware/compat), [Steam Deck Verified](https://www.steamdeck.com/en/verified), [Microsoft accessibility feature tags](https://learn.microsoft.com/en-us/xbox/accessibility/accessibility-feature-tags), [Game accessibility guidelines and law](https://www.abratabia.com/game-accessibility/accessibility-guidelines.php).

---

## 8. Production tools and practices small teams actually use

- **Task tracking.** Trello or Notion for 1-3 people; HacknPlan or Codecks once you need a design-doc-linked board, milestones, and Discord integration. Keep one backlog, one "next 2 weeks" list, and a written definition of done per milestone. Trello is not a bug tracker; add Sentry/Backtrace or a simple form-to-sheet for bugs.
- **Version control.** Git + Git LFS is the default for teams under ~10 and repos under ~50GB (GitHub LFS: $5 per 50GB storage, $0.50/GB bandwidth). Unity Version Control (Plastic) is the easiest option for small Unity-only teams and artists. Perforce is free for 5 users/20 workspaces and wins for large binary assets. Godot's text-based scenes merge well in Git; Unity scenes and prefabs need Unity's YAML merge tool and lock discipline.
- **Build automation.** GitHub Actions with GameCI (Unity) or a Godot Docker image; game-ci/steam-deploy pushes builds to Steam branches via SteamCMD; itch.io butler pushes web/PC builds. Nightly builds on a "beta" Steam branch let testers self-serve.
- **Analytics.** GameAnalytics (free), Unity Analytics, or a small self-hosted event endpoint. Track funnel events (tutorial complete, first death, level 3 reached, session length), not everything.
- **Crash reporting.** Sentry (Unity/Unreal/Godot SDKs) or Backtrace; Steam's own minidump upload for native crashes. Require a build ID in every report.
- **Playtesting.** Steam Playtest (free, gated, no store page impact), itch.io private builds, closed Discord tester channel, and in-person "watch them play silently" sessions. Record sessions; count where players get stuck or quit.
- **Community.** A Discord server from the Coming Soon page onward; use it for tester recruitment and launch-day activation, but do not let it dictate scope. Keep a mailing list as the channel you own.
- **QA before launch.** A written Steam launch checklist (Deck pass, controller pass, save/load pass, resolution/aspect pass, offline mode, achievements, cloud, store page in all languages).

Sources: [HacknPlan PM tools 2026](https://hacknplan.com/best-project-management-tools-for-game-developers), [Bugnet bug tracking tools](https://bugnet.io/blog/best-bug-tracking-tools-for-indie-game-developers), [Anchorpoint version control guide](https://www.anchorpoint.app/blog/version-control-for-game-development), [Assembla Git vs Perforce](https://get.assembla.com/blog/git-vs-perforce-game-development/), [game-ci/steam-deploy](https://github.com/game-ci/steam-deploy), [Godot CI/CD guide](https://medium.com/the-solo-dev-journal/build-your-first-ci-cd-pipeline-for-godot-and-why-you-wanna-do-it-a5efb94796ce), [butler + GitHub Actions](https://itch.io/t/5771703/automate-build-deploy-godot-web-games-to-itchio-using-butler-and-github-actions), [Bugnet Steam launch QA checklist](https://bugnet.io/blog/steam-launch-qa-checklist), [Infernozilla indie tools guide](https://www.infernozilla.com/blog/the-ultimate-guide-to-indie-game-developer-tools).

---

## Production questions every indie must answer early

### Platform
1. Is Steam the primary platform, and is anything else (Switch, Xbox, PlayStation, mobile, web) a launch target or a post-launch port?
2. If consoles are in scope, who ports (you, W4, a porting house) and what is that line item?
3. Will the game be Steam Deck Verified at launch? Have you tested on real Deck hardware?
4. Do you need a web/browser build for demos or portals, and does that constrain the engine (Godot C#, threading, ads)?
5. Which regions and languages matter based on comparable games' review languages?

### Engine and tooling
6. Does the engine's license fit the projected revenue and team size (Unity $200k Personal cap, Unreal 5% over $1M, GameMaker Enterprise for consoles)?
7. Is the project text-based enough for Git merges and AI coding agents, or will binary scenes force lock-based workflows?
8. Does the engine have a proven path to every platform on your list, including console middleware approval?
9. What are the two or three third-party systems (dialogue, save, localization, input) you will buy instead of build?
10. What ships in the game that is AI-generated and must be disclosed on Steam, and what is your policy on AI art in store assets?

### Team
11. Who owns each discipline (code, art, audio, design, marketing, business), and which one is uncovered?
12. What is each person's weekly hour commitment, and is the schedule built on that number rather than on wishes?
13. Who has final say on scope cuts?
14. What is the contract and IP assignment for every contractor and collaborator?
15. What is the burnout plan: sustainable hours, breaks, and a rule for when to pause?

### Budget
16. What is the total runway in months, including living costs, and what is the date the money runs out?
17. What is the direct budget for capsule art, trailer, localization, music, Steam fee, devkits, and porting?
18. What revenue do comparable games in this genre make at the median and at the 75th percentile (Gamalytic/VG Insights), and does the median cover the budget?
19. Is self-funding, a publisher advance, a grant, or Kickstarter the plan, and what is the fallback if the first choice fails?
20. What is the minimum revenue that makes a second game possible?

### Timeline
21. What is the one-sentence hook, and did a blind prototype test prove it is fun?
22. When does the prototype gate close, and what is the kill criterion?
23. When does the vertical slice exist, and is it good enough to seed the Steam page and trailer?
24. What is the alpha (feature freeze) date, and what goes on the post-launch list instead?
25. Which Next Fest is the last one before the planned launch, and is the demo released at least a month before it?
26. Which sale windows and competing releases sit near the launch date?

### Business model
27. Premium, Early Access, or F2P, and what specifically about the genre and audience justifies anything other than premium?
28. What is the launch price tier and discount ladder for the first 18 months?
29. Is DLC or an expansion planned, and does the base game stand alone without it?
30. If Early Access, do you have ~7,000 wishlists, an EA-native genre, and the runway to finish without EA revenue?
31. Are platform subscription deals (Game Pass, PS Plus) a possibility you would pursue, and at what price?

### Marketing
32. When does the Coming Soon page go live, and with what GIFs and capsule?
33. What is the wishlist target at launch (Bronze 5k, Silver 8k, Gold 50k), and what is the monthly wishlist rate needed to hit it?
34. What are the kill gates: X wishlists by month Y or the project is re-scoped?
35. Who are the 20 creators whose audiences overlap this game, and what is the outreach plan for 200+ personalized emails?
36. What is the trailer plan (15-second vertical, 60-90 second store trailer) and who makes it?
37. Are you self-publishing or pitching publishers, and what deal terms would you walk away from?
38. What is the launch-week plan for the first 48 hours, including getting to 10 reviews on day one?
39. Which festivals, showcases, and Steam events are on the calendar for the next 12 months?

### Risk
40. What is the single biggest technical risk (multiplayer, procedural generation, physics, performance on Deck) and when is it de-risked?
41. What happens if the game slips six months: which features get cut, and what money covers the slip?
42. What data proves the genre supports the budget, and what would make you change genre?
43. What is the playtesting cadence (weekly blind tests from prototype through beta) and who recruits testers?
44. What are the save-system, cloud, and version compatibility requirements, and are they designed now rather than patched later?
45. What legal exposure exists (music licensing, font licenses, trademark on the name, age rating, EAA accessibility)?
46. What is the post-launch support commitment (patches, DLC, community) and for how long?
47. What is the definition of success and the definition of failure, written down before launch?

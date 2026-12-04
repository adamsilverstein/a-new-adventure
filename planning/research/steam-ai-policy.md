# Steam and itch.io AI disclosure for A New Adventure (O3)

Compiled 2026-10-30 for [#20](https://github.com/adamsilverstein/a-new-adventure/issues/20). Every claim carries the date of its source and the date it was checked. Primary sources are Valve's Steamworks docs and announcements and itch.io's own posts and docs; press coverage is marked as secondary. Lines marked "Reading" are this note's interpretation, not something the platforms say.

## Decision-ready summary

- **Steam disclosure is needed, and it's light.** The game ships text written by Claude (storylets, captions, names), and Steam names "narrative" as in scope. That alone means ticking **Pre-Generated** in the content survey and writing a short public statement.
- **Coding agents don't count on Steam.** Since the 2026-01-16 rewrite, Valve says AI development tools and the "efficiency gains" they bring are "not the focus" of the section. Claude writing the TypeScript is not a disclosure item by itself.
- **Code-built art and audio are a grey zone. Recommendation: disclose them anyway**, worded so it's clear no image or audio models were used. Adam agreed on 2026-11-02 (D43). Claude chose the shapes, colours and melodies in that code, so the art was "created with the help of AI tools." Over-disclosing costs one sentence. Getting caught under-disclosing costs trust with the exact players who punish AI art.
- **The opt-in in-browser model (D5) is Live-Generated** if it ships on Steam. That needs a second tick plus a guardrails description in the survey, and players get an overlay button to report its output. D4's limits already make most of that description. Adam decided on 2026-11-02 that the model stays off Steam (D44), so the Steam launch discloses Pre-Generated only.
- **Capsule and screenshots: use real renders of the game.** Steam's capsule rules don't mention AI, but the disclosure covers store assets and marketing, and the documented backlash targets AI capsules. A procedural in-game render of the grandfather's chest (O10) keeps the capsule truthful and needs no extra disclosure. Adam chose that source on 2026-11-02 (D46). If an image model ever makes or touches the capsule, it has to be disclosed.
- **itch.io: answer "Yes" in the Generative AI disclosure** on the project page, with Code and Text & Dialog ticked at minimum. That adds the public "AI Generated" tag. Adam chose exactly those two, with the art and audio covered by the statement (D43). The page is still restricted, so nothing is public yet.
- **What Adam needed to decide:** the seven questions at the bottom, all answered on 2026-11-02 (D43, D44, D46, D47).

## 1. What Steam requires

### The content survey's AI section (current text)

Source: [Steamworks Documentation, Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey). The page has no date; text checked 2026-10-30. It matches the wording press reported for Valve's 2026-01-16 rewrite.

The section opens:

> We are aware that many modern game development environments have AI powered tools built into them. Efficiency gains through the use of these tools is not the focus of this section. Instead, it is concerned with the use of AI in creating content that ships with your game, and is consumed by players. This includes content such as artwork, sound, narrative, localization, etc.

It then splits AI use into two categories:

> **Pre-Generated:** Any kind of content that ships with your game and is consumed by players that is created with the help of AI tools during development. Under the Steam Distribution Agreement, you promise Valve that your game will not include illegal or infringing content, and that your game will be consistent with your marketing materials. In our prerelease review, we will evaluate the output of AI generated content in your game the same way we evaluate all non-AI content - including a check that your game meets those promises.

> **Live-Generated:** Any kind of content created with the help of AI tools while the game is running. In addition to following the same rules as Pre-Generated AI content, this comes with an additional requirement - in the Content Survey, you'll need to tell us what kind of guardrails you're putting on your AI to ensure it's not generating illegal content.

From the same page's FAQ (checked 2026-10-30):

- Once the build and store page are approved, some survey answers "cannot be edited without first contacting Steam Support." Adding the opt-in model after launch means a support ticket, so it's better to settle the disclosure before the first review.
- For a live AI service with per-call costs, the developer needs to "manage both access to that external service on behalf of your players and collecting payment from your player using a Steam-supported payment method." That doesn't apply to an on-device model.
- Live-Generated AI is banned only for Adult Only Sexual Content, which doesn't apply here.

### How it changed

- **2024-01-10**, [Valve, "AI Content on Steam"](https://store.steampowered.com/news/group/4145017/view/3862463747997849618) (primary, checked 2026-10-30). This introduced the two categories. The original Pre-Generated definition read "Any kind of content (art/code/sound/etc) created with the help of AI tools during development". **Code was named.** The same post says: "We will also include much of your disclosure on the Steam store page for your game," and it added the overlay report button for Live-Generated content.
- **2026-01-16**, the rewrite (secondary: [Game Developer, 2026-01-16](https://www.gamedeveloper.com/business/valve-tweaks-and-clarifies-ai-disclosure-rules-for-steam), [PC Gamer](https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/), [GamingOnLinux, 2026-01-17](https://www.gamingonlinux.com/2026/01/valve-tweak-steam-ai-disclosure-form-for-developers-to-clarify-its-for-content-consumed-by-players/)). Reading: comparing the 2024 definition above with the current survey text, the rewrite dropped "code" from the definition, added "consumed by players" and the efficiency-tools sentence, and listed artwork, sound, narrative and localization. None of the 2026 articles states the code removal; it's this note's side-by-side comparison. Game Developer reports that the form's wording is now "AI to generate content for the game" and "AI content generated during gameplay," and that the disclosure covers store page and marketing assets as well as the game.
- No later change was found in a search on 2026-10-30.

### Where this game's content lands

| What ships | How it's made | Steam category | Confidence |
|---|---|---|---|
| Game code (TypeScript) | Written mostly by Claude agents | Not in scope: a development tool | High. The 2026 text says so, and code was removed from the definition |
| In-game text: storylets, captions, item and place names, the itch and Steam page copy | Written by Claude, directed by Adam | **Pre-Generated** ("narrative") | High |
| 3D models, animation, lighting | Built at runtime by Three.js code that Claude wrote; no image, mesh or texture models | Grey zone. **Recommend Pre-Generated** | Medium |
| Music and sound effects | Synthesized at runtime by Web Audio code that Claude wrote, plus (from #474) real recordings shared under CC0 or free-use terms, credited in the game; no audio models | Grey zone. **Recommend Pre-Generated** | Medium |
| Translations, if made later with an LLM | Not planned yet | **Pre-Generated** ("localization") | High |
| Opt-in in-browser model (D5): dialogue, lore, descriptions, picks place changes from authored states | Runs on the player's device | **Live-Generated**, with guardrails described | High |
| Capsule, screenshots, trailer | Not made yet (O10) | In scope as store assets. A plain game render adds nothing new. Image-model art would have to be disclosed | Medium (secondary source for store-asset scope) |

Reading: the code-built art is the honest grey area. You can argue it isn't generative AI output at all: no model drew a picture, and itch.io's guidelines (below) exempt procedural generation. You can also argue that an LLM wrote the exact shapes, colours and tunes as code, which makes the result content "created with the help of AI tools." Valve judges the output in review "the same way" as any other content, so disclosing it doesn't risk rejection. The real cost is the public label. The game gets that label anyway because of the text, so adding art and audio to the statement costs nearly nothing, and it heads off a "they hid it" thread later.

### What players see on the store page

Checked 2026-10-30 on a live store page ([THE FINALS](https://store.steampowered.com/app/2073850/)). Under the game description there is a section headed **"AI Generated Content Disclosure"** that reads "The developers describe how their game uses AI Generated Content like this:" followed by the developer's own statement, word for word. Valve's 2024-01-10 post confirms that "much of your disclosure" is shown on the store page. Steam has no player-facing "no AI" filter as of 2026-10-30 (no source found). GamingOnLinux (2026-01-17) mentions a third-party browser extension that highlights games "with generative AI" on Steam.

Reading: the statement is the one piece of AI-use text a wary roguelite player will actually read, so it should be specific, short and plain.

### Rules for capsules and other store assets

- [Steamworks Graphical Asset Rules](https://partner.steamgames.com/doc/store/assets/rules) (in force since 2022-09-01, checked 2026-10-30). Capsules may contain only "game artwork, the game name, and any official subtitle." There's no review text, awards or calls to action, and all capsule art must be "PG-13 appropriate." **The page says nothing about AI.**
- The disclosure itself covers store and marketing assets (Game Developer, 2026-01-16, secondary). The Distribution Agreement promise that the game is "consistent with your marketing materials" (content survey, primary) means screenshots and trailer have to show the real game.
- Backlash against AI capsules and store art is documented in this repo's earlier research ([03-production-realities.md](03-production-realities.md), section 1, compiled 2026-09).

Reading: a capsule rendered from the game's own procedural scene is both "game artwork" and already covered by the disclosure. It's the lowest-risk option and fits the game's look.

## 2. itch.io (where M2 ships now)

- **November 2024**, [itch.io staff post, "Generative AI disclosure"](https://itch.io/post/11412333) (primary, checked 2026-10-30). The visible page shows only "1 year ago"; the 2024-11-20 date comes from the post's timestamp tooltip in the page HTML, and press coverage dates it to November 2024. A "Generative AI disclosure" field was added to every project's edit page. Answering yes adds the public **AI Generated** tag, plus sub-tags for whichever of **AI Generated Graphics**, **AI Generated Sound**, **AI Generated Text & Dialog** and **AI Generated Code** are ticked. Answering no adds **No AI**. Don't add these tags by hand. The field is mandatory for asset pages; untagged asset pages lose browse indexing.
- [itch.io Quality Guidelines, "Accurately tag your use of generative AI"](https://itch.io/docs/creators/quality-guidelines#ai-disclosure) (undated, checked 2026-10-30). Every project is asked to "accurately tag your project if it contains materials produced by generative AI." Disclosed projects appear on the "AI Assisted" browse page. "Projects using self-contained algorithms without external large datasets don't require the use of generative AI tags", for example "procedural level generation ... dynamic music." Strict enforcement applies to asset pages; games are asked, not forced.
- Scale on 2026-10-30: 139,449 games tagged [AI Generated](https://itch.io/games/tag-ai-generated) and 421,807 tagged [No AI](https://itch.io/games/tag-no-ai).
- The [game's itch page](https://adamsilverstein.itch.io/a-new-adventure) returned 404 to a logged-out visitor on 2026-10-30. It's still restricted, so no tag is public yet.

Reading: unlike Steam, itch has a Code sub-tag and no development-tools exemption, so Code should be ticked. Text & Dialog is clear-cut. Graphics and Sound fall under the procedural exemption at runtime, but the code that makes them was LLM-written. Ticking them keeps itch and Steam consistent; leaving them off is defensible under itch's own wording (open question 5).

## 3. Recommendation

1. Disclose on both stores: Steam Pre-Generated now, itch "Yes" now, and Steam Live-Generated only if the opt-in model ships there.
2. Describe the art and audio as AI-assisted code, and state plainly that no image, 3D or audio generation models were used. Keep that true: if a model ever makes a texture, voice or music cue (P0-11 left room for it), update both disclosures before it ships.
3. Make the capsule, screenshots and trailer from real game renders. Don't use image-model art in any store asset.
4. Reuse the same statement on the itch page description and in the game's credits so it reads the same everywhere.
5. Fill the survey before the first Steam review, since some answers lock once the game is approved.

## 4. Disclosure text (D43, D44)

Adam settled open questions 1, 2, 3, 5 and 6 on 2026-11-02. The statement names the tool: Claude, by Anthropic.

### Steam "AI Generated Content Disclosure" (public, Pre-Generated)

> A New Adventure is made by one developer directing AI coding assistants (Claude, by Anthropic). The assistants wrote the code that builds the game's 3D models, animation, music and sound effects while you play. Some of the sound is cut from real recordings that their makers shared for free use (CC0 or similar), and the game credits each one. No image, 3D or audio generation models were used, and no art or sound comes from other games. The in-game text (story moments, names and descriptions) was also written with AI.

Not used at launch: the opt-in model stays off Steam (D44). Kept for the support ticket if it's ever added. If it ships on Steam, add:

> Optional: you can choose to download a small AI language model that runs on your own device, with nothing sent online. When it's on, it rewrites dialogue and descriptions and chooses how places change between generations from options the developer wrote. It can't create new places, creatures, items or quests. It's off by default, and the full game plays without it.

### Steam survey, Live-Generated guardrails (seen by Valve; not used at launch, D44)

> The model is opt-in, off by default and runs on-device. It has two jobs: (1) rewording authored dialogue, lore and descriptions, and (2) choosing a place's next state from a fixed, authored list under authored rules. Every choice is validated against those rules, and invalid output falls back to the authored default. Text output is length-limited, filtered against a blocklist of slurs, sexual and violent terms, and replaced with the authored line if it fails. It cannot add places, creatures, items or quests, and players cannot send it free-form prompts. [Model name and licence.] Players can report output through the Steam overlay.

Reading: "players cannot send it free-form prompts" and the blocklist are not decided yet. They're the guardrails Valve's wording points toward, and they should become requirements on the opt-in model's design if it goes ahead.

### itch.io

- Generative AI disclosure: **Yes**. Tick **Code** and **Text & Dialog** only. Graphics and Sound fall under itch's procedural exemption, and the statement covers them in words (D43).
- The Steam statement's first paragraph ends the description in [docs/ITCH-PAGE.md](../../docs/ITCH-PAGE.md).

## 5. Open questions for Adam

All seven are answered: 1, 2, 3, 5 and 6 on 2026-11-02 (D43, D44), and 4 and 7 later the same day (D46, D47).

1. **Art and audio:** disclose the code-built art and sound as AI-assisted (recommended), or disclose only the text and treat procedural output as not generative AI? *Answered: disclose them (D43).*
2. **Text review:** is every shipped line reviewed and edited by you? The statement should only claim it if that's true. *Answered: no, so the statement doesn't claim it (D43).*
3. **Opt-in model on Steam:** will D5's in-browser model ship in the Steam version, and which model (its licence matters for the survey)? If it's unsure, launching without it and filing the change through Steam Support later works, but means a support ticket. *Answered: it stays off Steam; Pre-Generated only at launch (D44).*
4. **Capsule source (O10):** an in-game render (recommended), a commissioned human artist, or image-model art (needs disclosure and carries the documented backlash)? *Answered: an in-game render, a still from the grandfather's-chest scene in the painted set-piece look (D46). The capsule design itself is still O10.*
5. **itch sub-tags:** tick Graphics and Sound for consistency with Steam, or only Code and Text & Dialog under itch's procedural exemption? *Answered: only Code and Text & Dialog, with the art and audio in the statement (D43).*
6. **Naming the tool:** name Claude and Anthropic in the public statement, or say "AI coding assistants"? *Answered: name them, as "AI coding assistants (Claude, by Anthropic)" (2026-11-02).*
7. **Future models:** P0-11 expected AI-generated art and audio to ship. Is that still the plan, or is everything code-built from now on? The answer decides whether the "no image or audio models" sentence can stay. *Answered: everything is code-built from now on, with no image or audio models, so the sentence stays (D47). Since D49 (2026-12-03) the sound may also use real recordings under CC0 or free-use terms; still no audio models, so the sentence stays.*

## Sources

Primary:
- [Steamworks Documentation: Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) (undated; checked 2026-10-30)
- [Valve: AI Content on Steam](https://store.steampowered.com/news/group/4145017/view/3862463747997849618) (2024-01-10; checked 2026-10-30)
- [Steamworks Documentation: Graphical Asset Rules](https://partner.steamgames.com/doc/store/assets/rules) (effective 2022-09-01; checked 2026-10-30)
- [THE FINALS store page](https://store.steampowered.com/app/2073850/), an example of the public disclosure block (checked 2026-10-30)
- [itch.io: Generative AI disclosure](https://itch.io/post/11412333) (November 2024, timestamp tooltip 2024-11-20; checked 2026-10-30)
- [itch.io Quality Guidelines](https://itch.io/docs/creators/quality-guidelines#ai-disclosure) (undated; checked 2026-10-30)

Secondary:
- [Game Developer: Valve tweaks and clarifies AI disclosure rules for Steam](https://www.gamedeveloper.com/business/valve-tweaks-and-clarifies-ai-disclosure-rules-for-steam) (2026-01-16)
- [PC Gamer: Steam updates AI disclosure form](https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/) (2026-01)
- [GamingOnLinux: Valve tweak Steam AI disclosure form](https://www.gamingonlinux.com/2026/01/valve-tweak-steam-ai-disclosure-form-for-developers-to-clarify-its-for-content-consumed-by-players/) (2026-01-17)

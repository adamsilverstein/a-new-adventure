# Rogue Legacy 1 and 2 as the closest competitor (O7)

Compiled 2026-11-02 for [#22](https://github.com/adamsilverstein/a-new-adventure/issues/22). Every claim names its source and the date it was checked. "Primary" means the developer or the store page. "Secondary" means press, wikis and data trackers (SteamSpy, Raijin and the like); tracker numbers are models, not sales reports. Lines marked "Reading" are this note's interpretation. Nobody on the team has played either game for this note: mechanics come from the store pages, the community wiki and reviews, and Adam's own viewing (below) should check them.

## Decision-ready summary

- **Rogue Legacy is still the right closest competitor.** It owns "when you die, your child takes over" on Steam, and both games are well reviewed (91% positive on Steam each). A player who sees our pitch will think of it first.
- **Our differentiator holds up against both games.** In Rogue Legacy the *castle* forgets and the *manor* remembers: what carries over is a shop of stat upgrades, unlocked classes and (in 2) movement heirlooms. No heir changes the world for the next one. Our heirs inherit a kingdom changed by what the last heir did (D3, D6 pillar 1), plus a grave to recover (D18) and chests that open generations later (D33).
- **Rogue Legacy's heir pick is a choice; ours is a handoff.** Each death in Rogue Legacy offers three random children with a class, a spell and up to two traits, and choosing one is the main decision between runs. Ours generates one heir with family resemblance and a small trait (04-narrative-and-world.md) and continues. Reading: that's consistent with D7 and D11 (no build choices), but it gives up the moment of picking that the Rogue Legacy videos below are about. Worth a playtest question in #34, not a change now.
- **Rogue Legacy's traits are mostly jokes with a gold bonus.** Rogue Legacy 2 pays more gold for worse traits. ProJared's 2013 review of the first game says many are "one note gags." Our "small trait" is still undefined. If it ships, it should change how the kingdom reacts, not the screen effects, or it reads as borrowed.
- **The Architect is the one place Rogue Legacy lets the world persist, and it charges for it.** Locking the castle costs a share of all gold found (40% in Rogue Legacy 1 per the wiki; 20% in 2 per one secondary source). That's a useful contrast for store copy: they sell persistence as a tax, we make it the point.
- **Sales, roughly:** Rogue Legacy sold 100,000 copies in its first week in 2013 (developer, GDC 2014) on a $15,000 budget. On Steam alone, trackers put the first game at about 200,000-1,100,000 copies and the sequel at about 330,000-2,000,000. The ranges are wide because the trackers disagree, and neither counts consoles, Epic or GOG.

## 1. What the heir system does

### Rogue Legacy (2013)

- **Three heirs per death.** "Control will transfer over to one of three randomly generated heirs" ([Wikipedia, Rogue Legacy](https://en.wikipedia.org/wiki/Rogue_Legacy), secondary, checked 2026-11-02). Each has a class, a spell and traits. The selection screen is the lineage screen: the dead parent with the children to pick from (wiki references `LineageScreen` in the game's code; Adam's viewing should confirm the layout).
- **Traits: 0 to 2 per heir.** "There is a 94% chance that a hero will have at least 1 trait and 55% chance of 2 traits" ([Rogue Legacy wiki, Traits](https://roguelegacy.wiki.gg/wiki/Traits), secondary, checked 2026-11-02). Examples on the store page: colorblindness, vertigo, dyslexia ([Steam, Rogue Legacy](https://store.steampowered.com/app/241600/Rogue_Legacy/), primary, checked 2026-11-02). Some change the screen (colorblind renders in black and white), some change the body (dwarfism fits small gaps) ([Wikipedia](https://en.wikipedia.org/wiki/Rogue_Legacy)).
- **The manor is the progression.** Gold from the run buys stat upgrades and unlocks classes at the manor (Steam page; Wikipedia). Equipment from blueprints and runes also carry over ([TFGoose video](https://www.youtube.com/watch?v=pqpthIz6KHg), 2013-07-01, at 2:30).
- **Charon takes the rest.** Entering the castle costs "100% of your gold"; the Haggle upgrade cuts that by 10% a level to 50% ([Rogue Legacy wiki, Charon](https://roguelegacy.wiki.gg/wiki/Charon), secondary, checked 2026-11-02). So gold doesn't stay where the heir fell; it's spent or lost.
- **The castle regenerates every run** ("A procedurally generated adventure. Explore new castles with every life," Steam page), **unless you pay the Architect.** He locks the last castle's layout for "40% of allll the gold you earn," and gold pickups are worth 60% while it's locked. Opened chests stay open and beaten minibosses stay dead; enemies respawn. You can't lock at the start of New Game Plus ([Rogue Legacy wiki, Architect](https://roguelegacy.wiki.gg/wiki/Architect), secondary, checked 2026-11-02).

### Rogue Legacy 2 (early access 2020-08-18, 1.0 on 2022-04-28)

- **Same three-heir pick, more depth.** Each heir has a name, class, talent, spell and traits; 15 classes ([Digital Trends, 2022-05-06](https://www.digitaltrends.com/gaming/rogue-legacy-2-beginners-guide/), secondary).
- **Traits pay for themselves.** "The more debilitating the trait is (in-game), the bigger the reward" in gold ([Steam, Rogue Legacy 2](https://store.steampowered.com/app/1253920/Rogue_Legacy_2/), primary, checked 2026-11-02). A trait's effect is hidden until you've picked it once (Digital Trends).
- **What carries over:** manor upgrades bought with "your parents' inheritance," "persistent upgrades, and persistent dead heirs" (Steam page). Heirlooms are "permanent ability upgrades that are hidden in special rooms" ([Wikipedia, Rogue Legacy 2](https://en.wikipedia.org/wiki/Rogue_Legacy_2), citing Polygon, secondary). Reading: Metroidvania gating that stays with the family, the nearest thing in either game to our stacked items. Leftover gold "is lost to Charon upon starting the run" unless the Living Safe upgrade saves a share (Digital Trends).
- **The Architect returns.** He locks the world for the next run "in exchange for 20% of all the gold you find" ([Magnetic Magazine, 2022-06](https://magneticmag.com/2022/06/five-tips-for-rogue-legacy-2/), secondary, single source for the rate).
- **New Game Plus.** After the final boss, "you must choose how the game gets harder, from unique biome hazards, to special boss fights" (Steam page). Guides also describe a Soul Shop of later permanent upgrades; no fetched source confirmed its details, so it's left out here.
- **House Rules:** "Toggle contact damage, tweak global damage and health, and even give yourself flight" (Steam page). Reading: close to our game-speed and damage-taken assists.

### What neither game does

Reading, from the sources above:

- **No heir's deeds change the world.** The castle is rerolled or, at best, frozen as it was. A boss the last heir beat stays beaten, but no room becomes a ruin, a bridge or a rebuilt camp because of what someone did.
- **No relic where the heir fell.** Gold is spent at the manor or taken by Charon.
- **Heirs don't relate to each other.** Lineage is a list of names, classes and causes of death. There's no resemblance, no item left for a grandchild, and no story keyed to a particular ancestor.
- **The world is not one place you learn.** Except under the Architect, every run is a new map. Our D3 bets the other way: learning one place is the pleasure, and generational change supplies the unknown.

## 2. Side by side with our design

| | Rogue Legacy | Rogue Legacy 2 | A New Adventure |
| --- | --- | --- | --- |
| **Heir on death** | Pick 1 of 3 random children | Pick 1 of 3 | One heir is generated and continues (D18: playing again in under 10 s) |
| **What an heir is** | Class, spell, 0-2 traits | Class, talent, spell, traits | Family resemblance plus a small trait; renamable (04-narrative-and-world.md, O5) |
| **Traits** | Mostly gags; some help or hurt | Bad traits pay bonus gold | Not yet designed |
| **The map** | Regenerates each run | Regenerates each run | One authored kingdom that persists (D3); 2-3 rooms change each generation from deeds (D15, D37) |
| **Keeping the map** | Architect, for 40% of gold | Architect, for 20% of gold | Always; it's pillar 1 (D6) |
| **What carries over** | Manor stats, classes, gear, runes | Manor upgrades, heirlooms | Kingdom state first, stacked magic items second (D11, D19); banked coins |
| **What is lost** | All unspent gold to Charon (50% with upgrades) | Unspent gold to Charon (a share kept with the Living Safe) | Health and carried loot (D19); the loot waits as a relic where the heir fell (D18) |
| **Between runs** | Manor shop and heir pick | Manor and heir pick | No shop or build screen (interview P3-09); a family tree tab shows each heir, how they fell, and what they changed and found ([#31](https://github.com/adamsilverstein/a-new-adventure/issues/31)) |
| **Cross-generation set pieces** | None | None | Grandfather's chest opens for the grandchild (D33); the troll, the river (D36, D37) |
| **View** | Side-on 2D platformer | Side-on 2D platformer | Angled 3D, closer to Hades (P2-08) |

## 3. Sales and player counts

| Figure | Rogue Legacy | Rogue Legacy 2 | Source and type |
| --- | --- | --- | --- |
| First-week sales | 100,000+ (PC, 2013) | not found | Kenny Lee at GDC 2014, reported by [MCV, 2014-03](https://www.mcvuk.com/development-news/rogue-legacy-profitable-after-one-hour-on-sale/) (secondary, press) |
| Budget | about $15,000, earned back in an hour | not found | [Wikipedia](https://en.wikipedia.org/wiki/Rogue_Legacy), citing VG247 2014-03-17 (secondary) |
| Steam owners | 200,000-500,000 | 1,000,000-2,000,000 | SteamSpy API, [Rogue Legacy](https://steamspy.com/api.php?request=appdetails&appid=241600) and [Rogue Legacy 2](https://steamspy.com/api.php?request=appdetails&appid=1253920), checked 2026-11-02 (secondary, model) |
| Steam copies sold | about 363,000 | about 326,000 | [Raijin](https://raijin.gg/app/241600/Rogue_Legacy) and [Raijin](https://raijin.gg/app/1253920/Rogue_Legacy_2), data dated 2026-11-02 (secondary, model) |
| Steam gross revenue | about $3.3M | about $4.9M | Raijin, same pages, "medium confidence" (secondary, model) |
| Steam reviews (all languages) | 18,872, 92% positive | 15,182, 91% positive | Raijin, same pages (secondary, from Steam's API) |
| Steam reviews (English) | 10,110, 91% positive | 7,737, 91% positive | Steam store pages, checked 2026-11-02 (primary) |
| Reviews x 30-60 (Boxleiter rule of thumb) | about 570,000-1,130,000 | about 455,000-910,000 | This note's arithmetic on Raijin's review counts (Reading) |
| Concurrent players, one snapshot | 36 | 167 | SteamSpy API, checked 2026-11-02 (secondary) |
| Metacritic | not checked | 88 | Steam store page (primary) |

Notes:

- **The trackers disagree by up to six times on Rogue Legacy 2.** SteamSpy's owner bands include free weekends and bundles, and Raijin's estimate is low against its own review count. Reading: the review-count rule puts the sequel's Steam sales at roughly half a million to a million copies.
- **Steam is only part of it.** Rogue Legacy is on nine platforms, from PS3 to iOS ([Wikipedia](https://en.wikipedia.org/wiki/Rogue_Legacy)). Rogue Legacy 2 is on Steam, Epic, Xbox, Switch and PlayStation ([Wikipedia](https://en.wikipedia.org/wiki/Rogue_Legacy_2)). It launched outside Game Pass ([GG Recon](https://www.ggrecon.com/guides/rogue-legacy-2-game-pass/), secondary, 2022).
- **No developer total was found** for either game after the 2014 first-week figure, in searches on 2026-11-02. Gamalytic's API needs a paid key, and VG Insights now redirects to a Sensor Tower login, so neither is used here.
- Reading: by 08-market-and-business.md's yardstick (1,000 Steam reviews is about $150k gross), both games are far past it, about 15-19 times over. That's the scale of the competitor, not a forecast for us.

## 4. Videos for Adam

Short picks that show each game's heir-selection moment. The timestamps come from each video's chapter markers and auto-captions, not from watching them, so allow a few seconds either way.

**Rogue Legacy**

1. [10 Rogue Legacy Tips to Help You Survive](https://www.youtube.com/watch?v=tOVNUuGpcl4&t=136s), LootChaser, 2015-02-19, 8:14. The chapter "Choose Classes and Traits Wisely" runs **2:16-3:28**: picking a class and trait combination, and why random heirs mean you won't always get an ideal one. The chapter "Stop Paying Such a High Toll" (**4:38-5:55**) covers Charon.
2. [One Minute Review - Rogue Legacy](https://www.youtube.com/watch?v=vG6_zp7MN80&t=16s), ProJared, 2013-07-20, 1:09. **0:16-0:45**: "when you die, you become a descendant of yourself with different traits," and the critique that many traits "are just one note gags."
3. [Rogue Legacy: Basics, Tips, & More!](https://www.youtube.com/watch?v=pqpthIz6KHg&t=150s), TFGoose, 2013-07-01, 13:55. **2:30** is "the big gimmick," heirs taking over with your gold and gear; the chapter "Character classes and traits" runs **3:46-5:31**.

**Rogue Legacy 2**

1. [New Player Starter Guide: Rogue Legacy 2](https://www.youtube.com/watch?v=DA24sb4YwGo&t=40s), ShuffleFM, 2022-05-15, 10:36. **0:40-1:40**: back from a run, picking the next character from the unlocked classes, random traits that help or hurt, and bonus gold for bad ones. "Town Management" (**7:00-10:36**) is the manor.
2. [This Heir Breeding Game Hits Full Release 1.0](https://www.youtube.com/watch?v=3saEqVL19K0&t=105s), Yippee Ki Yay Mr Falcon, 2022-04-28, 22:11. **1:45-2:45**: choosing an heir in a save a few generations in. **15:40-16:20**: "a new successor chosen," a Valkyrie with an unknown trait. The video is sponsored by Cellar Door Games.

If only 20 minutes per game: RL1 picks 1 and 2 and the first half of 3; RL2 pick 1 whole and the two marked windows in pick 2, then play.

## 5. What to watch for

Questions for Adam's viewing, so the notes come back comparable:

- How long does the heir pick take, and does it feel like a reward or a chore? Ours skips it.
- Do any traits make you care about the heir as a person, or only as a modifier?
- When the castle rerolls, does anything about the last heir's run show? (Our answer is the whole kingdom.)
- Does the Architect's lock feel like a cheat or a relief?
- Would a stranger looking at our capsule and clips read us as "Rogue Legacy in 3D"? If yes, which beat says otherwise fastest: the grave, the chest, or a changed room?

## Sources

All checked 2026-11-02 unless dated.

- Primary: [Steam, Rogue Legacy](https://store.steampowered.com/app/241600/Rogue_Legacy/); [Steam, Rogue Legacy 2](https://store.steampowered.com/app/1253920/Rogue_Legacy_2/).
- Secondary, press and reference: [Wikipedia, Rogue Legacy](https://en.wikipedia.org/wiki/Rogue_Legacy); [Wikipedia, Rogue Legacy 2](https://en.wikipedia.org/wiki/Rogue_Legacy_2); [MCV, GDC 2014 talk](https://www.mcvuk.com/development-news/rogue-legacy-profitable-after-one-hour-on-sale/); [Digital Trends, 2022-05-06](https://www.digitaltrends.com/gaming/rogue-legacy-2-beginners-guide/); [Magnetic Magazine, 2022-06](https://magneticmag.com/2022/06/five-tips-for-rogue-legacy-2/); [GG Recon, Game Pass](https://www.ggrecon.com/guides/rogue-legacy-2-game-pass/).
- Secondary, community wiki: [Traits](https://roguelegacy.wiki.gg/wiki/Traits), [Charon](https://roguelegacy.wiki.gg/wiki/Charon), [Architect](https://roguelegacy.wiki.gg/wiki/Architect) (Rogue Legacy 1). The Rogue Legacy 2 wiki and the Fandom wikis refused automated fetches.
- Secondary, data trackers: [SteamSpy](https://steamspy.com/api.php?request=appdetails&appid=241600) (owners, reviews, concurrent players); [Raijin, Rogue Legacy](https://raijin.gg/app/241600/Rogue_Legacy); [Raijin, Rogue Legacy 2](https://raijin.gg/app/1253920/Rogue_Legacy_2).
